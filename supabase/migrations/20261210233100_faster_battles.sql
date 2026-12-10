-- New phases use the shorter cadence. The current deadline stays in place.
create or replace function arena.start_battle(p_at timestamptz, p_game_no bigint, p_round integer) returns void
language plpgsql set search_path = '' as $$
begin
  update arena.game
     set game_no = p_game_no, round = p_round, phase = 'battle',
         ends_at = p_at + interval '30 seconds', accrued_at = p_at,
         winner = null, loser = null
   where id;
  update arena.teams set human_taps = 0, bot_points = 0 where true;
  update arena.players set taps = 0, budget = 15, budget_at = p_at where true;
end
$$;

create or replace function arena.finish_battle(p_at timestamptz) returns void
language plpgsql set search_path = '' as $$
declare
  v_round_id text := arena.round_id();
  v_winner   text;
  v_loser    text;
  v_phase    text;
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

  select case when count(*) > 1 then 'break' else 'crown' end
    into v_phase from arena.teams where owner = id;
  update arena.game
     set phase = v_phase,
         ends_at = p_at + case when v_phase = 'break' then interval '15 seconds'
                              else interval '30 seconds' end,
         winner = v_winner,
         loser = v_loser
   where id;
end
$$;
