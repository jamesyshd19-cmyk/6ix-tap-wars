import { TEAMS } from './copy.js';

const BATTLE_MS = 30_000;
const SCORE_INTERVAL_MS = 1_000;
const BOTS_PER_TEAM = 5;
let nextBattleId = 0;

// The pitch arena has its own scores and never reads or writes the live room.
export function startPitch(onState, onStatus) {
  const roundId = `pitch-${++nextBattleId}`;
  const teams = TEAMS.map(({ id, name }) => ({ id, name, owner: id, score: 0 }));
  const firstRally = Math.floor(Math.random() * teams.length);
  const startedAt = Date.now();
  const deadline = startedAt + BATTLE_MS;
  const endsAt = new Date(deadline).toISOString();
  let nextScoreAt = startedAt + SCORE_INTERVAL_MS;
  let timer;

  function emit(winner = null, loser = null) {
    onState({
      pitch: true,
      roundId,
      round: 1,
      phase: winner ? 'crown' : 'battle',
      endsAt,
      teams: teams.map((team) => ({ ...team, humans: 0, bots: BOTS_PER_TEAM })),
      me: { team: null, name: '', taps: 0 },
      winner: winner?.id ?? null,
      loser: loser?.id ?? null,
      leaders: [],
    });
  }

  function schedule() {
    timer = setTimeout(tick, Math.max(0, nextScoreAt - Date.now()));
  }

  function tick() {
    const now = Date.now();
    while (nextScoreAt <= Math.min(now, deadline)) {
      // Every borough gets a five-second rally. The last one lands in the final push.
      const rally = Math.floor((nextScoreAt - startedAt - 1) / 5_000);
      const rallyTeam = teams[(firstRally + rally) % teams.length];
      for (const team of teams) {
        for (let bot = 0; bot < BOTS_PER_TEAM; bot += 1) {
          team.score += Math.floor(Math.random() * 4) + Number(team === rallyTeam);
        }
      }
      nextScoreAt += SCORE_INTERVAL_MS;
    }

    if (now < deadline) {
      schedule();
      emit();
      return;
    }

    // Keep the arena's team order as the shared tiebreaker in the standings.
    const standings = [...teams].sort((a, b) => b.score - a.score);
    const winner = standings[0];
    const loser = standings.at(-1);
    loser.owner = winner.id;
    emit(winner, loser);
  }

  schedule();
  onStatus('Bots-only pitch battle · 30 seconds');
  emit();
  return () => clearTimeout(timer);
}
