-- 6ix Tap Wars · Megacity Royale
-- One global arena, server-authoritative. There is no cron job: every RPC call
-- first moves the game forward to the current server time ("lazy progression").
--
-- Public API (signed-in users, anonymous sign-ins included):
--   arena_state()                          read state, keep my seat alive
--   arena_join(p_team text, p_name text)   take or switch a seat
--   arena_tap(p_round text, p_count int)   add a capped batch of taps
--
-- Rules
--   * 60 s battle, 30 s break, 30 s crown, then a new game.
--   * Every surviving borough has 5 seats. Bots hold whatever humans don't.
--   * Last place is merged into first place. Last borough standing is crowned.
--   * A seat is a lease: 30 s without a call and a bot takes it back.

create schema arena;
revoke all on schema arena from public;

---------------------------------------------------------------------------
-- Tables (private schema: not reachable through the Data API)
---------------------------------------------------------------------------

create table arena.game (
  id          boolean primary key default true check (id),
  game_no     bigint      not null,
  round       integer     not null,
  phase       text        not null check (phase in ('battle', 'break', 'crown')),
  ends_at     timestamptz not null,
  accrued_at  timestamptz not null,  -- bot points are banked up to this instant
  winner      text,
  loser       text
);

create table arena.teams (
  id          text primary key,
  ord         integer not null unique,
  name        text    not null,
  owner       text    not null references arena.teams (id), -- self while surviving
  human_taps  integer not null default 0,
  bot_points  double precision not null default 0
);
create index teams_owner_idx on arena.teams (owner);

create table arena.players (
  user_id     uuid primary key,
  name        text        not null,
  pref        text        not null references arena.teams (id), -- last borough picked
  team        text        references arena.teams (id),          -- null = waiting for a seat
  joined_at   timestamptz not null,
  lease_until timestamptz not null,
  taps        integer     not null default 0,                   -- this battle
  budget      double precision not null,                        -- tap rate limiter
  budget_at   timestamptz not null
);
create index players_team_idx  on arena.players (team);
create index players_pref_idx  on arena.players (pref);
create index players_lease_idx on arena.players (lease_until);

alter table arena.game    enable row level security;
alter table arena.teams   enable row level security;
alter table arena.players enable row level security;

insert into arena.teams (id, ord, name, owner) values
  ('etobicoke',   1, 'Etobicoke',   'etobicoke'),
  ('york',        2, 'York',        'york'),
  ('north-york',  3, 'North York',  'north-york'),
  ('toronto',     4, 'Toronto',     'toronto'),
  ('east-york',   5, 'East York',   'east-york'),
  ('scarborough', 6, 'Scarborough', 'scarborough');

insert into arena.game (game_no, round, phase, ends_at, accrued_at)
values (1, 1, 'battle', clock_timestamp() + interval '60 seconds', clock_timestamp());

---------------------------------------------------------------------------
-- Internal helpers. Callers must already hold the lock on arena.game.
---------------------------------------------------------------------------

create function arena.round_id() returns text
language sql stable set search_path = '' as $$
  select 'g' || game_no || '-r' || round from arena.game
$$;

-- Taps per second for one bot: 3.4 to 4.0, re-drawn per borough per battle.
-- A person tapping steadily (5+/s) beats it.
create function arena.bot_rate(p_round_id text, p_team text) returns double precision
language sql immutable set search_path = '' as $$
  select 3.4 + 0.6 * (('x' || substr(md5(p_round_id || ':' || p_team), 1, 4))::bit(16)::integer / 65535.0)
$$;

-- Scores and seat counts as of p_at, including bot points not yet banked.
create function arena.standings(p_at timestamptz)
returns table (id text, ord integer, name text, owner text, human_taps integer,
               humans integer, bots integer, score integer)
language sql stable set search_path = '' as $$
  select t.id, t.ord, t.name, t.owner, t.human_taps,
         s.humans,
         case when t.owner = t.id then greatest(5 - s.humans, 0) else 0 end,
         t.human_taps + floor(
           t.bot_points
           + case when g.phase = 'battle' and t.owner = t.id then
               greatest(5 - s.humans, 0)
               * arena.bot_rate(arena.round_id(), t.id)
               * greatest(extract(epoch from (least(p_at, g.ends_at) - g.accrued_at))::double precision, 0)
             else 0 end
         )::integer
  from arena.teams t
  cross join arena.game g
  cross join lateral (
    select count(*)::integer as humans from arena.players p where p.team = t.id
  ) s
$$;

-- Bank bot points up to p_at. Must run before any seat changes hands.
create function arena.accrue(p_at timestamptz) returns void
language plpgsql set search_path = '' as $$
declare
  g    arena.game;
  v_to timestamptz;
begin
  select * into g from arena.game;
  v_to := least(p_at, g.ends_at);
  if g.phase <> 'battle' or v_to <= g.accrued_at then
    return;
  end if;

  update arena.teams t
     set bot_points = t.bot_points
       + greatest(5 - (select count(*) from arena.players p where p.team = t.id), 0)
       * arena.bot_rate(arena.round_id(), t.id)
       * extract(epoch from (v_to - g.accrued_at))::double precision
   where t.owner = t.id;

  update arena.game set accrued_at = v_to where id;
end
$$;

-- The preferred borough if it has room, otherwise the survivor with the fewest
-- people. Ties rotate every battle so no borough is always filled first.
create function arena.pick_team(p_pref text) returns text
language sql stable set search_path = '' as $$
  select t.id
  from arena.teams t
  cross join lateral (
    select count(*) as humans from arena.players p where p.team = t.id
  ) s
  where t.owner = t.id and s.humans < 5
  order by (t.id is not distinct from p_pref) desc,
           s.humans,
           md5(arena.round_id() || ':' || t.id)
  limit 1
$$;

-- Seat waiting players, longest-waiting first.
create function arena.seat_waiting(p_use_pref boolean) returns void
language plpgsql set search_path = '' as $$
declare
  r      record;
  v_team text;
begin
  for r in
    select user_id, pref from arena.players where team is null order by joined_at, user_id
  loop
    v_team := arena.pick_team(case when p_use_pref then r.pref end);
    exit when v_team is null;
    update arena.players set team = v_team where user_id = r.user_id;
  end loop;
end
$$;

create function arena.start_battle(p_at timestamptz, p_game_no bigint, p_round integer) returns void
language plpgsql set search_path = '' as $$
begin
  update arena.game
     set game_no = p_game_no, round = p_round, phase = 'battle',
         ends_at = p_at + interval '60 seconds', accrued_at = p_at,
         winner = null, loser = null
   where id;
  update arena.teams set human_taps = 0, bot_points = 0 where true;
  update arena.players set taps = 0, budget = 15, budget_at = p_at where true;
end
$$;

-- All six boroughs return; everyone goes back to the borough they last picked.
create function arena.new_game(p_at timestamptz) returns void
language plpgsql set search_path = '' as $$
begin
  update arena.teams set owner = id where true;
  update arena.players set team = null where true;
  perform arena.start_battle(p_at, (select game_no + 1 from arena.game), 1);
  perform arena.seat_waiting(true);
end
$$;

-- Merge last place into first place.
create function arena.finish_battle(p_at timestamptz) returns void
language plpgsql set search_path = '' as $$
declare
  v_round_id text := arena.round_id();
  v_winner   text;
  v_loser    text;
begin
  perform arena.accrue(p_at);

  -- Ties: more human taps ranks higher, then a per-battle coin flip.
  select s.id into v_winner
    from arena.standings(p_at) s
   where s.owner = s.id
   order by s.score desc, s.human_taps desc, md5(v_round_id || ':' || s.id)
   limit 1;

  select s.id into v_loser
    from arena.standings(p_at) s
   where s.owner = s.id and s.id <> v_winner
   order by s.score, s.human_taps, md5(v_round_id || ':' || s.id) desc
   limit 1;

  -- The loser's land, including anything it absorbed earlier, changes colour.
  update arena.teams set owner = v_winner where owner = v_loser;
  -- Its players are unseated: they pick a survivor during the break.
  update arena.players set team = null where team = v_loser;

  update arena.game
     set phase = case when (select count(*) from arena.teams where owner = id) > 1
                      then 'break' else 'crown' end,
         ends_at = p_at + interval '30 seconds',
         winner = v_winner,
         loser = v_loser
   where id;
end
$$;

-- Move the game forward to p_now, handling lease expiries in time order.
create function arena.advance(p_now timestamptz) returns void
language plpgsql set search_path = '' as $$
declare
  g    arena.game;
  r    record;
  v_to timestamptz;
begin
  select * into g from arena.game;

  -- Nobody has called for a while: don't replay empty battles, start fresh.
  if p_now > g.ends_at + interval '90 seconds' then
    delete from arena.players where lease_until <= p_now;
    perform arena.new_game(p_now);
    return;
  end if;

  loop
    select * into g from arena.game;
    v_to := least(p_now, g.ends_at);

    for r in
      select user_id, lease_until from arena.players
       where lease_until <= v_to
       order by lease_until
    loop
      perform arena.accrue(r.lease_until);
      delete from arena.players where user_id = r.user_id;
    end loop;

    exit when p_now < g.ends_at;

    if g.phase = 'battle' then
      perform arena.finish_battle(g.ends_at);
    elsif g.phase = 'break' then
      perform arena.start_battle(g.ends_at, g.game_no, g.round + 1);
      -- Anyone who didn't pick goes where there are the fewest people.
      perform arena.seat_waiting(false);
    else
      perform arena.new_game(g.ends_at);
    end if;
  end loop;
end
$$;

-- Lock the arena, renew the caller's lease and catch the game up.
-- Returns the server time every later step in this request should use.
create function arena.enter(p_uid uuid) returns timestamptz
language plpgsql set search_path = '' as $$
declare
  v_now timestamptz;
begin
  if p_uid is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  perform 1 from arena.game for update;
  v_now := clock_timestamp(); -- read after the lock so time never runs backwards
  update arena.players
     set lease_until = v_now + interval '30 seconds'
   where user_id = p_uid and lease_until > v_now;
  perform arena.advance(v_now);
  return v_now;
end
$$;

create function arena.snapshot(p_uid uuid, p_now timestamptz) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'roundId', arena.round_id(),
    'round',   g.round,
    'phase',   g.phase,
    'endsAt',  to_char(g.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'teams', (
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'name', s.name, 'owner', s.owner,
               'score', s.score, 'humans', s.humans, 'bots', s.bots
             ) order by s.ord)
      from arena.standings(p_now) s
    ),
    'me', coalesce(
      (select jsonb_build_object('team', p.team, 'name', p.name, 'taps', p.taps)
         from arena.players p where p.user_id = p_uid),
      jsonb_build_object('team', null, 'name', '', 'taps', 0)
    ),
    'winner', g.winner,
    'loser',  g.loser,
    'leaders', coalesce(
      (select jsonb_agg(jsonb_build_object('name', l.name, 'score', l.taps)
                        order by l.taps desc, l.joined_at)
         from (select name, taps, joined_at from arena.players
                where taps > 0
                order by taps desc, joined_at
                limit 5) l),
      '[]'::jsonb
    )
  )
  from arena.game g
$$;

---------------------------------------------------------------------------
-- Entry points. SECURITY DEFINER, kept out of the exposed schema; each one
-- identifies the caller only by the verified JWT (auth.uid()).
---------------------------------------------------------------------------

create function arena.api_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz;
begin
  v_now := arena.enter(v_uid);
  return arena.snapshot(v_uid, v_now);
end
$$;

create function arena.api_join(p_team text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_now   timestamptz;
  v_name  text;
  v_phase text;
  me      arena.players;
  v_ahead integer;
  v_free  integer;
begin
  v_now := arena.enter(v_uid);

  if p_team is null or not exists (select 1 from arena.teams where id = p_team) then
    raise exception 'unknown team' using errcode = '22023';
  end if;

  -- Optional nickname: no control or markup characters, 16 characters at most.
  v_name := left(coalesce(p_name, ''), 200);
  v_name := regexp_replace(v_name, '\s+', ' ', 'g');
  v_name := regexp_replace(v_name, '[[:cntrl:]<>&"''`​-‏‪-‮⁦-⁩]', '', 'g');
  v_name := btrim(left(btrim(v_name), 16));

  perform arena.accrue(v_now);
  select phase into v_phase from arena.game;

  insert into arena.players (user_id, name, pref, team, joined_at, lease_until, budget, budget_at)
  values (v_uid,
          coalesce(nullif(v_name, ''), 'Tapper ' || upper(substr(md5(v_uid::text), 1, 4))),
          p_team, null, v_now, v_now + interval '30 seconds', 15, v_now)
  on conflict (user_id) do update
    set name = coalesce(nullif(v_name, ''), arena.players.name),
        pref = excluded.pref;

  select * into me from arena.players where user_id = v_uid;

  if me.team is null then
    -- Seats go in arrival order: don't jump anyone who has waited longer.
    select count(*) into v_ahead from arena.players
     where team is null and (joined_at, user_id) < (me.joined_at, me.user_id);
    select coalesce(sum(bots), 0) into v_free from arena.standings(v_now);
    if v_free > v_ahead then
      -- A full or fallen borough sends you to the one with the fewest people.
      update arena.players set team = arena.pick_team(p_team) where user_id = v_uid;
    end if;
  elsif me.team <> p_team and (v_phase <> 'battle' or me.taps = 0) then
    -- Switching is open between battles, or before your first tap.
    if arena.pick_team(p_team) = p_team then
      update arena.players set team = p_team where user_id = v_uid;
    end if;
  end if;

  return arena.snapshot(v_uid, v_now);
end
$$;

create function arena.api_tap(p_round text, p_count integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_now     timestamptz;
  me        arena.players;
  v_budget  double precision;
  v_granted integer;
begin
  v_now := arena.enter(v_uid);

  select * into me from arena.players where user_id = v_uid;

  -- Late, early or spectator taps are ignored; the reply carries fresh state.
  if me.team is not null
     and p_round = arena.round_id()
     and (select phase from arena.game) = 'battle'
  then
    -- Token bucket: 15 taps per second sustained, bursts of up to 40.
    v_budget := least(40, me.budget
                + 15 * greatest(extract(epoch from (v_now - me.budget_at))::double precision, 0));
    v_granted := least(greatest(coalesce(p_count, 0), 0), floor(v_budget)::integer);

    update arena.players
       set taps = taps + v_granted, budget = v_budget - v_granted, budget_at = v_now
     where user_id = v_uid;
    update arena.teams set human_taps = human_taps + v_granted where id = me.team;
  end if;

  return arena.snapshot(v_uid, v_now);
end
$$;

---------------------------------------------------------------------------
-- Public RPC wrappers
---------------------------------------------------------------------------

create function public.arena_state() returns jsonb
language sql volatile security invoker set search_path = '' as $$
  select arena.api_state()
$$;

create function public.arena_join(p_team text, p_name text) returns jsonb
language sql volatile security invoker set search_path = '' as $$
  select arena.api_join(p_team, p_name)
$$;

create function public.arena_tap(p_round text, p_count integer) returns jsonb
language sql volatile security invoker set search_path = '' as $$
  select arena.api_tap(p_round, p_count)
$$;

---------------------------------------------------------------------------
-- Grants: signed-in users get exactly three calls and nothing else.
---------------------------------------------------------------------------

revoke all on all tables    in schema arena from public, anon, authenticated;
revoke all on all functions in schema arena from public, anon, authenticated;
revoke all on function public.arena_state()              from public, anon;
revoke all on function public.arena_join(text, text)     from public, anon;
revoke all on function public.arena_tap(text, integer)   from public, anon;

grant usage on schema arena to authenticated;
grant execute on function arena.api_state()              to authenticated;
grant execute on function arena.api_join(text, text)     to authenticated;
grant execute on function arena.api_tap(text, integer)   to authenticated;
grant execute on function public.arena_state()           to authenticated;
grant execute on function public.arena_join(text, text)  to authenticated;
grant execute on function public.arena_tap(text, integer) to authenticated;

notify pgrst, 'reload schema';
