-- Slow the bots so a real person tapping steadily can beat them.
--
-- Old rate: 3.4 to 4.0 taps/s per bot, 17 to 20 for a borough of five bots.
-- With one seat taken, four bots still make 13.6 to 16, so that person needs
-- about 4 to 6.4 taps/s just to match an all-bot borough.
--
-- New rate: 0.85 to 1.0 taps/s per bot.
--   fastest all-bot borough:             5 x 1.00     = 5.0 taps/s
--   slowest 4 bots + a person at 2/s:    4 x 0.85 + 2 = 5.4 taps/s
-- So someone tapping twice a second for the whole battle outscores any all-bot
-- borough.
--
-- No mid-battle change: bot points not yet banked are recomputed from
-- arena.bot_rate on every read, so a plain swap would rewrite the live
-- scoreboard. The round that is current when this runs (battle, or the break or
-- crown after it) keeps the old rate. Every later round uses the new one.
-- Round ids never repeat, so the old branch goes unused after that round.
--
-- One DO block, so it applies atomically however it is run. CREATE OR REPLACE
-- keeps the function's owner and grants.

do $migration$
declare
  v_current text;
begin
  -- Every game RPC takes this lock first, so the round can't change under us.
  perform 1 from arena.game for update;
  v_current := arena.round_id();

  -- Running this twice would put a slow-rate round back on the old rate.
  if exists (
    select 1 from pg_catalog.pg_proc
     where oid = 'arena.bot_rate(text, text)'::regprocedure
       and prosrc like '%0.85 + 0.15%'
  ) then
    raise exception 'slow bot rate is already applied';
  end if;

  execute format($ddl$
    create or replace function arena.bot_rate(p_round_id text, p_team text) returns double precision
    language sql immutable set search_path = '' as $fn$
      -- Taps per second for one bot, re-drawn per borough per battle.
      select case when p_round_id = %L
               then 3.4  + 0.6  * r   -- the round in progress at rollout
               else 0.85 + 0.15 * r
             end
      from (
        select ('x' || substr(md5(p_round_id || ':' || p_team), 1, 4))::bit(16)::integer / 65535.0 as r
      ) draw
    $fn$
  $ddl$, v_current);

  raise notice 'slow bot rate starts after round %', v_current;
end
$migration$;
