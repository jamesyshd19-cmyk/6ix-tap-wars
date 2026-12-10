// Crowd mini-game: cheer to light the CN Tower, and (watchers only) call the next
// borough to fall. It never touches seats or scores. All text is set with
// textContent, and team names come from copy.js rather than the network.
import { TEAMS } from './copy.js';
import './crowd.css';

const LOCK_MS = 10_000;
const COLORS = {
  etobicoke: '#ff9254', york: '#f5cb51', 'north-york': '#a689ff',
  toronto: '#39dcc5', 'east-york': '#ef719d', scarborough: '#64abff',
};
const NAMES = Object.fromEntries(TEAMS.map((t) => [t.id, t.name]));

// Original pixel art, one rect per block: [x, y, width, height, class].
const RACCOON = [
  [2, 1, 3, 3, 'fur'], [11, 1, 3, 3, 'fur'], [3, 2, 1, 1, 'dark'], [12, 2, 1, 1, 'dark'],
  [3, 3, 10, 2, 'fur'], [2, 5, 12, 6, 'fur'], [7, 3, 2, 3, 'light'],
  [2, 6, 5, 3, 'dark'], [9, 6, 5, 3, 'dark'], [4, 7, 1, 1, 'light'], [11, 7, 1, 1, 'light'],
  [4, 10, 8, 2, 'light'], [6, 12, 4, 1, 'light'], [7, 10, 2, 1, 'dark'],
];
const TOWER = [
  [7, 0, 2, 5, 'concrete'], [6, 5, 4, 1, 'concrete'], [7, 6, 2, 2, 'glow'],
  [4, 8, 8, 1, 'concrete'], [3, 9, 10, 2, 'glow'], [4, 11, 8, 1, 'concrete'],
  [6, 12, 4, 7, 'concrete'], [7, 12, 2, 10, 'glow'], [5, 19, 2, 3, 'concrete'],
  [9, 19, 2, 3, 'concrete'], [3, 22, 10, 2, 'concrete'],
];
const pixels = (blocks, height, name) =>
  `<svg class="${name}" viewBox="0 0 16 ${height}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${
    blocks.map(([x, y, w, h, c]) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('')
  }</svg>`;

const count = (value) => (Number.isSafeInteger(value) && value > 0 ? value : 0);

// Everything the panel shows, worked out without a DOM so fixtures can check it.
// Returns null when the panel must not exist (pitch battle, or no arena yet).
export function crowdView(arena, crowd, now = Date.now()) {
  if (!arena || arena.pitch || !Array.isArray(arena.teams)) return null;
  const mine = crowd && crowd.roundId === arena.roundId ? crowd : null;
  const alive = arena.teams.filter((t) => t.owner === t.id && NAMES[t.id]).map((t) => t.id);
  const known = (id) => (NAMES[id] ? id : null);
  const pick = known(mine?.pick);
  const cheer = known(mine?.cheer);
  const lit = alive.includes(mine?.lit) ? mine.lit : null;
  const watcher = !arena.me?.team;
  const battle = arena.phase === 'battle';
  const msToLock = Date.parse(arena.endsAt) - LOCK_MS - now;
  const canPick = battle && watcher && alive.length > 1 && msToLock > 0;
  const loser = battle ? null : known(arena.loser);
  const total = count(mine?.total);
  const correct = Math.min(count(mine?.correct), total);
  const calledIt = count(mine?.calledIt);

  let outcome = '';
  let personal = '';
  if (loser && mine) {
    const watchers = calledIt === 1 ? '1 watcher' : `${calledIt} watchers`;
    outcome = `${NAMES[loser]} fell. ${calledIt ? `${watchers} called it.` : 'Nobody called it.'}`;
    if (pick) personal = pick === loser ? 'You called it!' : `You picked ${NAMES[pick]}.`;
  }
  const record = !battle && total ? `Your calls: ${correct} of ${total} correct` : '';

  let pickNote = '';
  if (battle && !watcher) pickNote = 'Predictions are for watchers without a seat.';
  else if (battle && !canPick) pickNote = pick ? `Calls locked. You picked ${NAMES[pick]}.` : 'Calls are locked for this battle.';
  else if (canPick && pick) pickNote = `Your call: ${NAMES[pick]} falls.`;
  else if (canPick) pickNote = 'Call it before the last 10 seconds.';

  const towerText = lit ? `Tower lit for ${NAMES[lit]}` : 'Tower is neutral';
  const summary = outcome ? (personal === 'You called it!' ? personal : outcome)
    : canPick && !pick ? 'Who falls next?'
      : towerText;

  return { roundId: arena.roundId, alive, pick, cheer, lit, canPick, msToLock, pickNote, outcome, personal, record, towerText, summary };
}

const chips = (action) => TEAMS.map(({ id, name }) =>
  `<button type="button" class="crowd-chip" data-action="${action}" data-team="${id}" style="--chip:${COLORS[id]}" aria-pressed="false">${name}</button>`).join('');

const panel = (isScreen) => {
  const head = `
    ${pixels(RACCOON, 14, 'crowd-raccoon')}
    <span class="crowd-heading"><b>${isScreen ? 'Crowd' : 'Join the crowd'}</b><span class="crowd-summary"></span></span>
    ${pixels(TOWER, 24, 'crowd-tower')}`;
  const result = `
    <div class="crowd-result" aria-live="polite" hidden>
      <p class="crowd-outcome"></p><p class="crowd-personal"></p><p class="crowd-record"></p>
    </div>`;
  if (isScreen) return `<div class="crowd-head">${head}</div>`;
  return `
    <details class="crowd-details">
      <summary class="crowd-head">${head}</summary>
      <div class="crowd-body">
        ${result}
        <fieldset class="crowd-cheer">
          <legend>Cheer: light the CN Tower</legend>
          <div class="crowd-chips">${chips('cheer')}</div>
        </fieldset>
        <p class="crowd-tower-text"></p>
        <fieldset class="crowd-pick">
          <legend>Predict: who falls next?</legend>
          <div class="crowd-chips">${chips('pick')}</div>
        </fieldset>
        <p class="crowd-pick-note"></p>
        <p class="crowd-error" role="status"></p>
      </div>
    </details>`;
};

// play(action, team, roundId) with action 'cheer' | 'pick'; resolves to crowd state.
// The returned update(arenaSnapshot, crowdState) is safe to call on every poll.
export function bindCrowd({ root, isScreen, play }) {
  root.classList.add('crowd');
  root.classList.toggle('crowd-screen', Boolean(isScreen));
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', 'Crowd game');
  root.hidden = true;
  root.innerHTML = panel(isScreen);

  const $ = (name) => root.querySelector(`.crowd-${name}`);
  let arena = null;
  let crowd = null;
  let seen = false; // stay hidden until the crowd backend has answered once
  let battleCrowd = null; // last state received during a battle; its totals are not final
  let sending = false;
  let lockTimer;

  const text = (name, value) => {
    const el = $(name);
    if (!el) return;
    if (el.textContent !== value) el.textContent = value;
    el.hidden = !value;
  };

  function render() {
    clearTimeout(lockTimer);
    const view = crowdView(arena, crowd);
    seen ||= Boolean(view && crowd);
    root.hidden = !view || !seen;
    if (root.hidden) return;

    // A cached battle-time answer cannot say how many called it.
    const counting = arena.phase !== 'battle' && crowd !== null && crowd === battleCrowd;
    if (arena.phase === 'battle') battleCrowd = crowd;
    const outcome = counting ? 'Counting the calls…' : view.outcome;
    const personal = counting ? '' : view.personal;

    root.style.setProperty('--lit', COLORS[view.lit] ?? '#c9cde0');
    root.classList.toggle('is-lit', Boolean(view.lit));

    if (isScreen) {
      // Glanceable: the result at a break, the tower's colour otherwise.
      text('summary', outcome || view.towerText);
      return;
    }

    text('summary', counting ? outcome : view.summary);
    text('outcome', outcome);
    text('personal', personal);
    text('record', counting ? '' : view.record);
    $('result').hidden = !outcome && !view.record;
    text('tower-text', view.summary === view.towerText ? '' : view.towerText);
    text('pick-note', view.pickNote);

    const focused = root.contains(document.activeElement) ? document.activeElement : null;
    $('pick').hidden = !view.canPick;
    for (const button of root.querySelectorAll('.crowd-chip')) {
      const { action, team } = button.dataset;
      button.hidden = !view.alive.includes(team);
      button.setAttribute('aria-pressed', String(view[action] === team));
      button.setAttribute('aria-disabled', String(sending));
    }
    // Don't drop keyboard focus when the picks close or a borough falls.
    if (focused?.closest('[hidden]')) root.querySelector('summary').focus({ preventScroll: true });

    if (view.canPick) lockTimer = setTimeout(render, Math.min(view.msToLock + 20, 2 ** 31 - 1));
  }

  async function send(action, team) {
    const view = crowdView(arena, crowd);
    if (sending || !view || !view.alive.includes(team) || (action === 'pick' && !view.canPick)) return render();
    sending = true;
    text('error', '');
    render();
    try {
      const next = await play(action, team, view.roundId);
      if (!next) throw new Error('No crowd state');
      // A reply that lands after the round moved on is ignored.
      if (next.roundId === arena?.roundId) crowd = next;
    } catch {
      if (view.roundId === arena?.roundId) text('error', 'That didn’t send. Try again.');
    } finally {
      sending = false;
      render();
    }
  }

  root.addEventListener('click', (event) => {
    const button = event.target.closest('.crowd-chip');
    if (button) send(button.dataset.action, button.dataset.team);
  });

  return function update(arenaSnapshot, crowdState = null) {
    if (arenaSnapshot?.roundId !== arena?.roundId) text('error', '');
    arena = arenaSnapshot;
    crowd = crowdState;
    render();
  };
}

// Fake-fixture checks for the rules above. Unused by the app, so the build drops it.
//   node --import 'data:text/javascript,import{registerHooks}from"node:module";registerHooks({load:(u,c,n)=>u.endsWith(".css")?{format:"module",source:"",shortCircuit:true}:n(u,c)})' -e 'import("./src/crowd.js").then(m=>console.log(m.checkCrowdFixtures()))'
export function checkCrowdFixtures() {
  const now = Date.parse('2026-12-10T23:00:00Z');
  const arena = (extra = {}) => ({
    roundId: 'g1-r1', phase: 'battle', endsAt: new Date(now + 40_000).toISOString(),
    teams: TEAMS.map(({ id }) => ({ id, owner: id === 'york' ? 'toronto' : id })),
    me: { team: null }, loser: null, ...extra,
  });
  const crowd = (extra = {}) => ({ roundId: 'g1-r1', pick: null, cheer: null, lit: null, correct: 0, total: 0, calledIt: 0, ...extra });
  const view = (a, c) => crowdView(arena(a), c === null ? null : crowd(c), now);
  let passed = 0;
  const check = (label, ok) => {
    if (!ok) throw new Error(`Crowd fixture failed: ${label}`);
    passed += 1;
  };

  check('pitch hides the crowd', view({ pitch: true }) === null);
  check('no arena, no panel', crowdView(null, null, now) === null);
  check('watcher can predict', view().canPick);
  check('seated player cannot predict', !view({ me: { team: 'toronto' } }).canPick);
  check('predictions open at 10.001 s', view({ endsAt: new Date(now + 10_001).toISOString() }).canPick);
  check('predictions lock at 10 s', !view({ endsAt: new Date(now + 10_000).toISOString() }).canPick);
  check('no predictions in a break', !view({ phase: 'break' }).canPick);
  check('fallen borough is not offered', !view().alive.includes('york') && view().alive.length === 5);
  check('no votes or a tie is neutral', view().lit === null && view().towerText === 'Tower is neutral');
  check('leader lights the tower', view({}, { lit: 'toronto' }).towerText === 'Tower lit for Toronto');
  check('fallen borough cannot light the tower', view({}, { lit: 'york' }).lit === null);
  check('stale round is ignored', view({ roundId: 'g1-r2' }, { pick: 'toronto', lit: 'toronto' }).pick === null);
  check('missing state is neutral', view({}, null).lit === null);
  check('totals stay hidden during battle', view({}, { total: 3, correct: 2, calledIt: 4 }).outcome === '' && view({}, { total: 3 }).record === '');
  const reveal = view({ phase: 'break', loser: 'york' }, { pick: 'york', correct: 2, total: 3, calledIt: 1 });
  check('break reveals the aggregate', reveal.outcome === 'York fell. 1 watcher called it.');
  check('break reveals my result', reveal.personal === 'You called it!' && reveal.record === 'Your calls: 2 of 3 correct');
  check('nobody called it', view({ phase: 'crown', loser: 'york' }).outcome === 'York fell. Nobody called it.');
  check('unknown ids are dropped', view({}, { pick: '<img>', cheer: '<img>' }).pick === null);
  return `${passed} crowd fixture checks passed`;
}
