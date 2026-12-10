import { TEAMS } from './copy.js';

const BATTLE_MS = 14_000;
const BREAK_MS = 5_000;
const SCORE_INTERVAL_MS = 1_000;
const BOTS_PER_TEAM = 5;

// This arena runs entirely in memory and emits the same state shape as the live arena.
export function startPitch(onState, onStatus) {
  const teams = TEAMS.map(({ id, name }) => ({ id, name, owner: id }));
  let round = 1;
  let roundId = 0;
  let phase;
  let endsAt;
  let nextScoreAt;
  let winner;
  let loser;

  function startBattle(now) {
    roundId += 1;
    phase = 'battle';
    endsAt = now + BATTLE_MS;
    nextScoreAt = now + SCORE_INTERVAL_MS;
    winner = null;
    loser = null;
    for (const team of teams) {
      team.score = 0;
      team.tieBreak = Math.random();
    }
  }

  function emit() {
    onState({
      roundId: `demo-${roundId}`,
      round,
      phase,
      endsAt: new Date(endsAt).toISOString(),
      teams: teams.map(({ id, name, owner, score }) => ({
        id, name, owner, score, humans: 0, bots: id === owner ? BOTS_PER_TEAM : 0,
      })),
      me: { team: null, name: '', taps: 0 },
      winner,
      loser,
      leaders: [],
    });
  }

  function tick() {
    const now = Date.now();
    if (phase === 'battle') {
      const active = teams.filter(({ id, owner }) => id === owner);
      while (nextScoreAt <= Math.min(now, endsAt)) {
        for (const team of active) {
          for (let bot = 0; bot < BOTS_PER_TEAM; bot += 1) {
            team.score += Math.floor(Math.random() * 4);
          }
        }
        nextScoreAt += SCORE_INTERVAL_MS;
      }
      if (now >= endsAt) {
        active.sort((a, b) => b.score - a.score || b.tieBreak - a.tieBreak);
        winner = active[0].id;
        loser = active.at(-1).id;
        for (const team of teams) {
          if (team.owner === loser) team.owner = winner;
        }
        phase = active.length === 2 ? 'crown' : 'break';
        endsAt = now + BREAK_MS;
      }
    } else if (now >= endsAt) {
      if (phase === 'crown') {
        for (const team of teams) team.owner = team.id;
        round = 1;
      } else {
        round += 1;
      }
      startBattle(now);
    } else {
      return;
    }
    emit();
  }

  startBattle(Date.now());
  onStatus('Bots-only demo');
  emit();
  const timer = setInterval(tick, SCORE_INTERVAL_MS);
  return () => clearInterval(timer);
}
