import { GEO } from './geography.js';
import { TEAMS } from './copy.js';
import './encore.css';

// Borough Encore: at a real crown, replay this game's recorded takeovers.
//
//   const update = bindEncore({ root, load });
//   update(snapshot, isPitch);   // call with every arena snapshot
//
// root   an empty element the encore owns. It is hidden except at a live crown.
// load   async (roundId) => [{ round, winner, loser }, ...], e.g. the
//        encore_history RPC. Called once per crown; retried if it fails.
//
// Only what the database recorded is shown. A complete history (rounds 1..n
// that rebuild the crowned map exactly) replays on a mini-map, inherited land
// and all. Anything less is labelled partial and replays as a list, with no
// guessed map states. Reduced motion shows a static list. The encore never
// touches the live map, scores or game state.

const IDS = TEAMS.map((t) => t.id);
const NAMES = Object.fromEntries(TEAMS.map((t) => [t.id, t.name]));
const COLORS = {
  etobicoke: '#ff9254', york: '#f5cb51', 'north-york': '#a689ff',
  toronto: '#39dcc5', 'east-york': '#ef719d', scarborough: '#64abff',
};
const CODES = { etobicoke: 'ET', york: 'YK', 'north-york': 'NY', toronto: 'TO', 'east-york': 'EY', scarborough: 'SC' };

const REPLAY_MS = 10_000;
const INTRO_MS = 900;
const OUTRO_MS = 700;
const MAX_STEP_MS = 2_600;
const FLIP_AT = 0.45; // share of a step spent flashing the land before it changes colour
const RETRY_MS = [1_500, 3_000, 5_000, 8_000];

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Rounds named as a reader would: "1", "1 and 2", "1–3", "1, 3 and 4".
function roundList(rounds) {
  const runs = [];
  for (const r of rounds) {
    const last = runs.at(-1);
    if (last && r === last[1] + 1) last[1] = r;
    else runs.push([r, r]);
  }
  const parts = runs.flatMap(([a, b]) => (a === b ? [`${a}`] : b === a + 1 ? [`${a}`, `${b}`] : [`${a}–${b}`]));
  const label = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
  return `${rounds.length === 1 ? 'round' : 'rounds'} ${label}`;
}

/** Rejects anything that isn't a clean list of recorded takeovers. */
export function checkRecords(records) {
  if (!Array.isArray(records)) throw new Error('Encore history is not a list');
  const seen = new Set();
  const clean = records.map((r) => {
    if (!r || !Number.isSafeInteger(r.round) || r.round < 1 || seen.has(r.round) ||
        !IDS.includes(r.winner) || !IDS.includes(r.loser) || r.winner === r.loser) {
      throw new Error('Encore history has an invalid record');
    }
    seen.add(r.round);
    return { round: r.round, winner: r.winner, loser: r.loser };
  });
  return clean.sort((a, b) => a.round - b.round);
}

/**
 * Decides what can honestly be shown for this crown.
 * kind: 'full'    rounds 1..n, each a legal takeover, ending in the crowned map
 *       'partial' some records, but not enough to rebuild the map
 *       'empty'   nothing was recorded for this game
 */
export function planEncore(snapshot, records) {
  const lastRound = snapshot.round;
  const steps = checkRecords(records).filter((r) => r.round <= lastRound);
  const have = new Set(steps.map((r) => r.round));
  const missing = [];
  for (let r = 1; r <= lastRound; r += 1) if (!have.has(r)) missing.push(r);

  const finalOwners = Object.fromEntries(snapshot.teams.map((t) => [t.id, t.owner]));
  let kind = steps.length ? 'partial' : 'empty';
  let reason = steps.length ? 'missing' : 'none';

  if (steps.length && !missing.length) {
    const owners = Object.fromEntries(IDS.map((id) => [id, id]));
    const replay = [];
    let legal = true;
    for (const step of steps) {
      // Both sides must still be standing: a borough that owns itself.
      if (owners[step.winner] !== step.winner || owners[step.loser] !== step.loser) {
        legal = false;
        break;
      }
      const land = IDS.filter((id) => owners[id] === step.loser);
      for (const id of land) owners[id] = step.winner;
      replay.push({ ...step, land, owners: { ...owners } });
    }
    const last = steps.at(-1);
    const matches = legal && last.winner === snapshot.winner && last.loser === snapshot.loser &&
      IDS.every((id) => owners[id] === finalOwners[id]);
    if (matches) return { kind: 'full', steps: replay, missing, finalOwners };
    reason = 'mismatch';
  }

  return { kind, reason, steps: steps.map((s) => ({ ...s, land: null, owners: null })), missing, finalOwners };
}

// Bounds of the six boroughs on the 640 x 360 canvas, so the mini-map is all land.
let viewBox;
function miniViewBox() {
  if (viewBox) return viewBox;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { path } of GEO) {
    const n = path.match(/-?\d+(?:\.\d+)?/g).map(Number);
    for (let i = 0; i + 1 < n.length; i += 2) {
      x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]);
      y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]);
    }
  }
  const pad = 6;
  viewBox = [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad].map((v) => Math.round(v)).join(' ');
  return viewBox;
}

function miniMap(owners, label) {
  const land = GEO.map(({ id, path }) =>
    `<path data-encore="${id}" d="${path}" fill="${COLORS[owners[id]]}" fill-rule="evenodd"/>`).join('');
  const codes = GEO.map(({ id, cx, cy }) =>
    `<text x="${id === 'etobicoke' ? cx - 14 : cx}" y="${(id === 'york' ? cy - 5 : cy) + 4}">${CODES[id]}</text>`).join('');
  return `<svg class="encore-map" viewBox="${miniViewBox()}" shape-rendering="crispEdges" role="img" aria-label="${esc(label)}">
    <g class="encore-land">${land}</g><g class="encore-codes" aria-hidden="true">${codes}</g></svg>`;
}

const swatch = (id) => `<i class="encore-swatch" style="--c:${COLORS[id]}" aria-hidden="true"></i>`;

export function bindEncore({ root, load }) {
  if (!root || typeof load !== 'function') throw new Error('bindEncore needs a root element and a load(roundId) function');
  root.classList.add('encore');
  root.hidden = true;
  root.setAttribute('aria-label', 'Encore: how the crown was won');
  if (!root.hasAttribute('role')) root.setAttribute('role', 'region');

  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let current = null; // { key, snapshot, plan, attempt }
  let timers = [];

  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const stop = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };
  const name = (id) => current?.snapshot.teams.find((t) => t.id === id)?.name ?? NAMES[id] ?? id;

  function hide() {
    stop();
    current = null;
    root.hidden = true;
    root.replaceChildren();
    delete root.dataset.kind;
  }

  function frame(title, note, body = '') {
    root.innerHTML = `
      <div class="encore-head">
        <h3>Encore</h3>
        <p class="encore-title">${esc(title)}</p>
        <p class="encore-note" role="status">${esc(note)}</p>
      </div>${body}`;
  }

  function fetchHistory() {
    const run = current;
    Promise.resolve()
      .then(() => load(run.key))
      .then((records) => {
        if (current !== run) return;
        run.plan = planEncore(run.snapshot, records);
        render(true);
      })
      .catch(() => {
        if (current !== run) return;
        const wait = RETRY_MS[run.attempt++];
        if (wait === undefined) {
          frame(`${name(run.snapshot.winner)} took the 6ix`, 'The takeover history couldn’t be loaded, so there’s no replay this time.');
          return;
        }
        later(fetchHistory, wait);
      });
  }

  function stepText(step, plan) {
    const inherited = step.land ? step.land.filter((id) => id !== step.loser) : [];
    const extra = inherited.length
      ? ` and the land it had taken: ${inherited.map(name).join(', ')}`
      : '';
    return `<span class="encore-round">R${step.round}</span>
      <span class="encore-move">${swatch(step.winner)}<b>${esc(name(step.winner))}</b> took
      ${swatch(step.loser)}<b>${esc(name(step.loser))}</b>${esc(extra)}</span>
      ${plan.kind === 'full' ? `<span class="encore-tiles" aria-hidden="true">${step.land.map((id) => `<i style="--c:${COLORS[step.loser]}" title="${esc(name(id))}">${CODES[id]}</i>`).join('')}</span>` : ''}`;
  }

  function render(animate) {
    stop();
    const { plan, snapshot } = current;
    const winner = name(snapshot.winner);
    const title = `How ${winner} took the 6ix`;
    root.dataset.kind = plan.kind;

    if (plan.kind === 'empty') {
      frame(title, 'No takeovers were recorded for this game, so there’s nothing to replay.',
        `<figure class="encore-stage">${miniMap(plan.finalOwners, `Final map: ${winner} holds all six boroughs`)}<figcaption>Final map</figcaption></figure>`);
      return;
    }

    const count = plan.steps.length;
    const note = plan.kind === 'full'
      ? `All ${count} takeover${count === 1 ? '' : 's'}, replayed from the arena’s record.`
      : plan.reason === 'mismatch'
        ? `Partial history: the record doesn’t rebuild the final map, so only the ${count} recorded takeover${count === 1 ? ' is' : 's are'} listed.`
        : `Partial history: ${roundList(plan.missing)} ${plan.missing.length === 1 ? 'wasn’t' : 'weren’t'} recorded and ${plan.missing.length === 1 ? 'is' : 'are'} skipped.`;
    const still = !animate || reduceMotion?.matches;
    const startOwners = plan.kind === 'full' && !still ? Object.fromEntries(IDS.map((id) => [id, id])) : plan.finalOwners;
    const mapLabel = plan.kind === 'full' && !still ? 'Replay map: six boroughs before the first battle' : `Final map: ${winner} holds all six boroughs`;

    frame(title, note, `
      <div class="encore-body">
        <figure class="encore-stage">
          ${miniMap(startOwners, mapLabel)}
          <figcaption class="encore-caption" aria-hidden="true">${still ? 'Final map' : plan.kind === 'full' ? 'Before round 1' : 'Final map'}</figcaption>
        </figure>
        <ol class="encore-steps">
          ${plan.steps.map((step) => `<li class="${still ? 'is-done' : 'is-pending'}" data-round="${step.round}">${stepText(step, plan)}</li>`).join('')}
        </ol>
      </div>
      <button type="button" class="encore-again" hidden>Replay encore</button>`);

    const again = root.querySelector('.encore-again');
    again.addEventListener('click', () => render(true));
    if (still) return;

    const stepMs = Math.min(MAX_STEP_MS, (REPLAY_MS - INTRO_MS - OUTRO_MS) / count);
    const caption = root.querySelector('.encore-caption');
    const svg = root.querySelector('.encore-map');
    const items = [...root.querySelectorAll('.encore-steps li')];

    plan.steps.forEach((step, i) => {
      const at = INTRO_MS + i * stepMs;
      later(() => {
        items[i - 1]?.classList.replace('is-current', 'is-done');
        items[i].classList.replace('is-pending', 'is-current');
        caption.textContent = `Round ${step.round}: ${name(step.winner)} takes ${name(step.loser)}`;
        caption.style.setProperty('--c', COLORS[step.winner]);
        if (!step.land) return;
        for (const id of step.land) svg.querySelector(`[data-encore="${id}"]`)?.classList.add('is-taking');
      }, at);
      if (!step.land) return;
      later(() => {
        for (const id of step.land) {
          const land = svg.querySelector(`[data-encore="${id}"]`);
          if (!land) continue;
          land.classList.remove('is-taking');
          land.setAttribute('fill', COLORS[step.winner]);
          // Restart the arrival pulse even when the same land moves twice.
          land.classList.remove('is-taken');
          void land.getBoundingClientRect();
          land.classList.add('is-taken');
        }
        svg.setAttribute('aria-label', `Replay map after round ${step.round}`);
      }, at + stepMs * FLIP_AT);
    });

    later(() => {
      items.at(-1)?.classList.replace('is-current', 'is-done');
      caption.textContent = plan.kind === 'full' ? `${winner} holds all six` : 'Final map';
      caption.style.setProperty('--c', COLORS[snapshot.winner]);
      svg.setAttribute('aria-label', `Final map: ${winner} holds all six boroughs`);
      again.hidden = false;
    }, INTRO_MS + count * stepMs);
  }

  return function update(snapshot, isPitch = false) {
    // Pitch battles, ordinary rounds and malformed snapshots never show the encore.
    if (isPitch || snapshot?.pitch || snapshot?.phase !== 'crown' || typeof snapshot.roundId !== 'string' ||
        !Array.isArray(snapshot.teams) || !IDS.includes(snapshot.winner)) {
      if (current || !root.hidden) hide();
      return;
    }
    if (current?.key === snapshot.roundId) {
      current.snapshot = snapshot; // keep names fresh; the replay itself never restarts
      return;
    }
    hide();
    current = { key: snapshot.roundId, snapshot, plan: null, attempt: 0 };
    root.hidden = false;
    frame(`${name(snapshot.winner)} took the 6ix`, 'Loading the takeover history…');
    fetchHistory();
  };
}
