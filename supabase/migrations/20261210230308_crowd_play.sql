-- Crowd play: spectators call which borough falls next, and anyone can cheer.
-- Purely cosmetic: nothing here writes to arena.game, arena.teams or arena.players.
--
-- Public API (signed-in users, anonymous sign-ins included):
--   crowd_play(p_action text, p_team text, p_round text)
--     'state'  read only (p_team and p_round are ignored)
--     'pick'   no seat: call the borough that falls this battle. Can be changed
--              until the last 10 s, then it is frozen.
--     'cheer'  one cheer per round, any phase. Choosing again moves it.
--   -> { roundId, pick, cheer, lit, correct, total, calledIt }
--
--   Late, stale-round, seated or fallen-borough choices are ignored, like late
--   taps; the reply carries the current state. Unknown actions and teams raise.
--   correct/total are the caller's scored calls in this game. calledIt is how
--   many people called this round's loser (0 during the battle).
--
-- Storage: at most one row per user and 2000 rows, emptied when a new game starts.

create table arena.crowd (
  user_id     uuid primary key,
  pick_round  text,
  pick        text references arena.teams (id),
  cheer_round text,
  cheer       text references arena.teams (id),
  correct     integer not null default 0,
  total       integer not null default 0
);

alter table arena.crowd enable row level security;

-- Runs inside whichever transaction moves the game, under its lock on
-- arena.game. A battle ends exactly once, so each frozen pick is scored once,
-- even if its owner never calls again until later rounds.
create function arena.crowd_on_game_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.game_no <> old.game_no then
    delete from arena.crowd where true;
  elsif old.phase = 'battle' and new.phase <> 'battle' then
    update arena.crowd
       set total = total + 1,
           correct = correct + case when pick = new.loser then 1 else 0 end
     where pick_round = 'g' || new.game_no || '-r' || new.round;
  end if;
  return null;
end
$$;

create trigger crowd_on_game_change
after update of game_no, phase on arena.game
for each row execute function arena.crowd_on_game_change();

create function arena.api_crowd(p_action text, p_team text, p_round text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_now   timestamptz;
  g       arena.game;
  me      arena.crowd;
  v_round text;
begin
  if v_uid is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('state', 'pick', 'cheer') then
    raise exception 'unknown action' using errcode = '22023';
  end if;
  if p_action <> 'state'
     and not exists (select 1 from arena.teams where id = p_team) then
    raise exception 'unknown team' using errcode = '22023';
  end if;

  -- Same lock as every game call. Not arena.enter(): watching must not renew a seat.
  perform 1 from arena.game for update;
  v_now := clock_timestamp();
  perform arena.advance(v_now);
  select * into g from arena.game;
  v_round := arena.round_id();

  if p_action <> 'state'
     and p_round = v_round
     and exists (select 1 from arena.teams where id = p_team and owner = id)
     and (p_action = 'cheer' or (
           g.phase = 'battle'
           and v_now < g.ends_at - interval '10 seconds'
           and not exists (select 1 from arena.players
                            where user_id = v_uid and team is not null)))
     and (exists (select 1 from arena.crowd where user_id = v_uid)
          or (select count(*) from arena.crowd) < 2000)
  then
    insert into arena.crowd (user_id) values (v_uid) on conflict (user_id) do nothing;
    if p_action = 'pick' then
      update arena.crowd set pick_round = v_round, pick = p_team where user_id = v_uid;
    else
      update arena.crowd set cheer_round = v_round, cheer = p_team where user_id = v_uid;
    end if;
  end if;

  select * into me from arena.crowd where user_id = v_uid;

  return jsonb_build_object(
    'roundId', v_round,
    'pick',    case when me.pick_round = v_round then me.pick end,
    'cheer',   case when me.cheer_round = v_round then me.cheer end,
    -- The one surviving borough with the most cheers; null on a tie or silence.
    'lit', (
      select case when count(*) = 1 then min(r.cheer) end
      from (
        select c.cheer, rank() over (order by count(*) desc) as place
          from arena.crowd c
          join arena.teams t on t.id = c.cheer and t.owner = t.id
         where c.cheer_round = v_round
         group by c.cheer
      ) r
      where r.place = 1
    ),
    'correct', coalesce(me.correct, 0),
    'total',   coalesce(me.total, 0),
    'calledIt', case when g.phase = 'battle' then 0 else (
      select count(*) from arena.crowd where pick_round = v_round and pick = g.loser
    ) end
  );
end
$$;

create function public.crowd_play(p_action text, p_team text, p_round text) returns jsonb
language sql volatile security invoker set search_path = '' as $$
  select arena.api_crowd(p_action, p_team, p_round)
$$;

revoke all on table arena.crowd                          from public, anon, authenticated;
revoke all on function arena.crowd_on_game_change()      from public, anon, authenticated;
revoke all on function arena.api_crowd(text, text, text) from public, anon, authenticated;
revoke all on function public.crowd_play(text, text, text) from public, anon;

grant execute on function arena.api_crowd(text, text, text)    to authenticated;
grant execute on function public.crowd_play(text, text, text) to authenticated;

notify pgrst, 'reload schema';
