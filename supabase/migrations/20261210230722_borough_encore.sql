-- Borough Encore: the crown screen replays how this game's map was won.
-- Purely cosmetic: nothing here writes to arena.game, arena.teams or arena.players.
--
-- Public API (signed-in users, anonymous sign-ins included):
--   encore_history(p_round text)
--     p_round is a roundId from arena_state ('g<game>-r<round>').
--   -> [{ round, winner, loser }, ...] in battle order, for that game only and
--      no later than that round. Read only: it doesn't advance the game or
--      renew a seat.
--
--   A malformed p_round raises 22023. A game that is over, or one this
--   migration never saw, returns [].
--
-- Records are written only when a battle really ends (phase battle -> break or
-- crown), in the same transaction and under the same lock as finish_battle.
-- Battles that ended before this migration ran are never filled in, so the
-- game in progress at rollout has a partial history. The client must check
-- that rounds run 1..n without gaps before treating a history as complete.
--
-- Storage: one row per finished battle of the current game only (at most five
-- for six boroughs), emptied when a new game starts.

create table arena.encore (
  game_no   bigint      not null,
  round     integer     not null,
  winner    text        not null,
  loser     text        not null,
  ended_at  timestamptz not null,
  primary key (game_no, round)
);

alter table arena.encore enable row level security;

-- Runs inside whichever transaction moves the game. It must never fail, or it
-- would roll back the battle it records: a duplicate is ignored, and a missing
-- winner or loser is skipped rather than guessed.
create function arena.encore_on_game_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.game_no <> old.game_no then
    delete from arena.encore where game_no <> new.game_no;
  end if;

  if old.phase = 'battle' and new.phase <> 'battle'
     and new.winner is not null and new.loser is not null then
    insert into arena.encore (game_no, round, winner, loser, ended_at)
    values (new.game_no, new.round, new.winner, new.loser, old.ends_at)
    on conflict (game_no, round) do nothing;
    -- Belt and braces: only the current game is ever kept.
    delete from arena.encore where game_no <> new.game_no;
  end if;

  return null;
end
$$;

create trigger encore_on_game_change
after update of game_no, phase on arena.game
for each row execute function arena.encore_on_game_change();

create function arena.api_encore(p_round text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_parts text[];
begin
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;

  v_parts := regexp_match(coalesce(p_round, ''), '^g([0-9]{1,18})-r([0-9]{1,9})$');
  if v_parts is null then
    raise exception 'unknown round' using errcode = '22023';
  end if;

  return coalesce(
    (select jsonb_agg(jsonb_build_object('round', e.round, 'winner', e.winner, 'loser', e.loser)
                      order by e.round)
       from arena.encore e
      where e.game_no = v_parts[1]::bigint
        and e.round <= v_parts[2]::integer),
    '[]'::jsonb
  );
end
$$;

create function public.encore_history(p_round text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select arena.api_encore(p_round)
$$;

revoke all on table arena.encore                      from public, anon, authenticated;
revoke all on function arena.encore_on_game_change()  from public, anon, authenticated;
revoke all on function arena.api_encore(text)         from public, anon, authenticated;
revoke all on function public.encore_history(text)    from public, anon;

grant execute on function arena.api_encore(text)      to authenticated;
grant execute on function public.encore_history(text) to authenticated;

notify pgrst, 'reload schema';

-- Rollback (run by hand; removes only what this file adds):
--   drop function if exists public.encore_history(text);
--   drop function if exists arena.api_encore(text);
--   drop trigger if exists encore_on_game_change on arena.game;
--   drop function if exists arena.encore_on_game_change();
--   drop table if exists arena.encore;
--   notify pgrst, 'reload schema';
