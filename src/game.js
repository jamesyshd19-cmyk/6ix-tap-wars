import {bindMapStats} from './map-stats.js';
import {bindFullscreen} from './fullscreen.js';
import './falling-buildings.css';
import './city-motion.css';
import {bindFrontPage} from './front-page.js';
import {setupSound,tapSound,countdownSound} from './arcade-sound.js';
import {bindPitch} from './pitch-controls.js';
import {bindMapCamera} from './map-camera.js';
import { AMALGAMATION_FACTS, TEAMS as BOROUGH_COPY } from './copy.js';
import './game.css';
import './effects.css';
import './arcade-polish.css';
import {bindPlayerGuidance} from './player-guidance.js';
import { renderMap, sprite } from './map.js';
import { TEAM_COLORS } from './team-colors.js';
import { start, join, tap, refreshCrowd, crowdPlay, loadEncore } from './live.js';

const TEAMS = [
  ['etobicoke', 'Etobicoke'],
  ['york', 'York'],
  ['north-york', 'North York'],
  ['toronto', 'Toronto'],
  ['east-york', 'East York'],
  ['scarborough', 'Scarborough'],
].map(([id, name]) => ({ id, name, color: TEAM_COLORS[id] }));
const BY_ID = Object.fromEntries(TEAMS.map((t) => [t.id, t]));
const CRIES = {
  etobicoke: 'Etobicoke rolls!',
  york: 'York stands tall!',
  'north-york': 'North York soars!',
  toronto: 'Toronto turns it up!',
  'east-york': 'East York roars!',
  scarborough: 'Scarborough rises!',
};
const JOKES = [
  'Amalgamation: the group project where six cities had to share one name.',
  'North York asked for a recount. Scarborough asked for faster thumbs.',
  'Your thumb has now done more cardio than you have today.',
];
const NOTE_MS = 6000;
// Optional extra: a glob keeps the game building and running without the panel.
const crowdModule = Object.values(import.meta.glob('./crowd.js', { eager: true }))[0];
const encoreModule = Object.values(import.meta.glob('./encore.js', { eager: true }))[0];

const params = new URLSearchParams(location.search);
const isDemo = params.get('demo') === '1';
const isScreen = isDemo || params.get('screen') === '1';
const joinUrl = location.origin + location.pathname;

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (value) => Number(value || 0).toLocaleString('en-CA');
const colorOf = (id) => BY_ID[id]?.color ?? '#faf6dc';

let state = null;
let pitching = false;
let liveSnapshot;
let liveStatus = 'Connecting…';
let joining = null;
let changingSide = false;
let tappedRound = null;
let crowdState = null;
let updateCrowd = null;
let updateEncore = null;
let mapKey = '';
let combo = 0;
let comboTimer;
let toastTimer;
let leader = { roundId: null, id: null };
const capturedUntil = new Map();
const rankRows = new Map();
let note = { key: '', at: 0, index: -1 };

// Sits in the stage on the projector (breaks only) and under the ranking on phones.
const intermission = `
  <div class="intermission" id="intermission">
    <div class="break-note" id="break-note" hidden>
      <h3 id="note-kind"></h3>
      <p id="note-text"></p>
    </div>
    <div class="mvp" id="mvp" hidden>
      <h3>Top five tappers</h3>
      <ol id="leaders"></ol>
      <p class="mvp-empty" id="mvp-empty">No human taps this battle. Join the next one!</p>
    </div>
  </div>`;

// Under the ranking on phones; in the head-count row on the projector, so it fits at 720p.
const crowdSlot = isDemo ? '' : '<div class="crowd-slot" id="crowd-slot" hidden><div id="crowd"></div></div>';

const app = document.querySelector('#app');
app.className = isScreen ? 'arena is-screen' : 'arena';
app.innerHTML = `
  <header class="top">
    <div class="brand">
      <h1><b>6IX</b> TAP WARS</h1>
      <p>${isDemo ? 'Megacity Royale · Bots-only demo' : 'Megacity Royale'}</p>
    </div>
    <button type="button" class="fullscreen-toggle" id="fullscreen-toggle" aria-pressed="false">Full screen</button>
    <div class="clock">
      <span id="phase-label">Connecting</span>
      <strong id="countdown" class="countdown" role="timer">-:--</strong>
    </div>
  </header>

  <section class="stage" aria-label="Battle map">
    <div class="banner" id="banner" aria-live="polite">
      <span id="banner-art" aria-hidden="true"></span>
      <div><h2 id="headline">Loading the arena…</h2><p id="subline">Toronto merged in 1998. Tonight it happens every battle.</p></div>
    </div>
    ${isScreen ? intermission : ''}
    <div class="map-wrap">
      <div class="map" id="map"></div>
      <div class="map-labels" id="map-labels" aria-hidden="true"></div>
      <div class="toast" id="toast" role="status" hidden></div>
    </div>
    <div class="census">
      <span class="census-item"><i id="icon-human" aria-hidden="true"></i><b id="humans">–</b> <span id="human-label">humans</span></span>
      <span class="census-item"><i id="icon-bot" aria-hidden="true"></i><b id="bots">–</b> <span id="bot-label">bots</span></span>
      ${isScreen ? crowdSlot : ''}
      <span class="status" id="status" role="status">Connecting…</span>
    </div>
    <p class="map-credit">Contains information licensed under the <a href="https://open.toronto.ca/open-data-licence/" target="_blank" rel="noopener">Open Government Licence – Toronto</a>.</p>
  </section>

  ${isScreen ? '' : `
  <section class="play" aria-label="Your controls">
    <form class="picker" id="picker">
      <h2>Pick your borough</h2>
      <p class="join-instructions">First place takes last place’s land.</p>
      <label class="nick">
        <span>Nickname <em>(optional)</em></span>
        <input id="nickname" maxlength="16" autocomplete="nickname" enterkeyhint="done" placeholder="Anonymous raccoon">
      </label>
      <div class="boroughs">
        ${TEAMS.map((t) => `
          <button type="button" class="borough" data-team="${t.id}" style="--team:${t.color}" aria-pressed="false" disabled>
            <span class="borough-name">${t.name}</span>
            <small>connecting</small>
          </button>`).join('')}
      </div>
      <p class="join-error" id="join-error" role="alert" hidden></p>
    </form>
    <div class="dock" id="dock" hidden>
      <div class="side">
        <span>Fighting for <b id="my-team"></b></span>
        <button type="button" class="link" id="change">Change side</button>
      </div>
      <button type="button" class="tap-pad" id="tap">
        <span class="tap-word" id="tap-word">TAP!</span>
        <span class="tap-count"><b id="my-taps">0</b> taps counted</span>
      </button>
      <div class="rally"><div class="meter" aria-hidden="true"><i id="meter"></i></div><span id="rally">Tap fast to start a rally</span></div>
    </div>
  </section>`}

  <section class="ranking" aria-label="Live ranking">
    <div id="encore" hidden></div>
    <h2><span id="ranking-label">Live ranking</span> <span id="round"></span></h2>
    <ol id="ranks"><li class="empty">Waiting for scores…</li></ol>
    ${isScreen ? '' : crowdSlot}
    ${isScreen ? '' : intermission}
  </section>

  <aside class="invite">
    <img id="qr" alt="QR code to join the game" width="240" height="240" hidden>
    <div>
      <h2>${isScreen ? 'Scan to fight' : 'Bring backup'}</h2>
      <p class="url">${esc(joinUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</p>
      ${isScreen ? (isDemo ? '<a class="link" href="?screen=1">Switch to live projector</a>' : '<a class="link" href="?demo=1">Watch bots-only demo</a>') : '<div class="invite-actions"><button type="button" class="link" id="share">Share link</button><a class="link" href="?screen=1">Projector view</a></div>'}
    </div>
  </aside>
  <footer class="history" id="history"></footer>
`;

const $ = (id) => document.getElementById(id);
const updateMapStats = bindMapStats(document.querySelector('.map-wrap'), {onTap: isScreen ? undefined : punch});
const updateGuidance = bindPlayerGuidance({picker: $('picker'), dock: $('dock')});
const updateFrontPage = bindFrontPage(document.querySelector('.ranking'));

$('map').innerHTML = renderMap([]);
bindMapCamera();
setupSound();
bindFullscreen($('fullscreen-toggle'));
$('icon-human').innerHTML = sprite('human');
$('icon-bot').innerHTML = sprite('bot');

import('qrcode')
  .then(({ default: QRCode }) => QRCode.toDataURL(joinUrl, { margin: 2, width: 480, color: { dark: '#10121d', light: '#faf6dc' } }))
  .then((src) => {
    $('qr').src = src;
    $('qr').hidden = false;
  })
  .catch(() => {}); // the printed URL still works

const nameOf = (id) => state?.teams.find((t) => t.id === id)?.name ?? BY_ID[id]?.name ?? 'Nobody';
const survivors = (teams) =>
  teams.filter((t) => t.owner === t.id).sort((a, b) => b.score - a.score);
const myTeamId = () => {
  const id = state?.me?.team;
  if (!id) return null;
  return state.teams.find((t) => t.id === id)?.owner ?? id;
};

function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2600);
}

function renderCountdown() {
  if (!state) return;
  const left = Math.max(0, Math.ceil((Date.parse(state.endsAt) - Date.now()) / 1000) || 0);
  countdownSound(state.roundId, state.phase, left);
  const el = $('countdown');
  el.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  el.classList.toggle('urgent', state.phase === 'battle' && left > 0 && left <= 10);
  $('phase-label').textContent =
    state.phase === 'battle' ? (left <= 10 ? 'Final push' : 'Battle ends')
      : state.phase === 'break' ? 'Next battle' : state.pitch ? 'Pitch complete' : 'New game';
}

function renderBanner() {
  const { phase, winner, loser } = state;
  const banner = $('banner');
  const key = `${state.roundId}:${phase}:${winner}:${loser}`;
  const alive = survivors(state.teams);
  let title;
  let sub;

  if (phase === 'crown' && state.pitch) {
    title = `${nameOf(winner)} wins the pitch battle!`;
    sub = `${nameOf(winner)} takes ${nameOf(loser)}. Press P to replay.`;
  } else if (phase === 'crown') {
    title = `${nameOf(winner)} is the 6ix!`;
    sub = 'All six boroughs, one crown. A new game starts soon.';
  } else if (phase === 'break') {
    title = winner && loser ? `${nameOf(loser)} has fallen!` : 'Battle over';
    sub = loser ? `${nameOf(winner)} takes the land. Pick a surviving borough during the break.` : 'Catch your breath.';
  } else {
    const [first, second] = alive;
    if (!first || !first.score) {
      title = `${alive.length} boroughs. Go!`;
      sub = 'The lowest score gets swallowed when the clock hits zero.';
    } else {
      const gap = first.score - (second?.score ?? 0);
      title = gap ? `${first.name} leads by ${num(gap)}` : 'Dead heat at the top!';
      const last = alive[alive.length - 1];
      sub = last && alive.at(-2)?.score > last.score ? `${last.name} is in the danger zone.` : 'Tap to break the tie.';
    }
  }

  $('headline').textContent = title;
  $('subline').textContent = sub;
  banner.style.setProperty('--team', phase === 'battle' ? colorOf(alive[0]?.id) : colorOf(winner));
  if (banner.dataset.key !== key) {
    banner.dataset.key = key;
    banner.classList.toggle('merger', phase === 'break');
    banner.classList.toggle('is-crown', phase === 'crown');
    $('banner-art').innerHTML = phase === 'crown' ? `<span class="crown">${sprite('crown')}</span>` : '';
  }
}

function renderMapArea(prev) {
  const { teams, winner, loser, phase } = state;
  const key = JSON.stringify([teams.map((t) => [t.id, t.owner]), winner, loser, phase]);
  if (key === mapKey) return;
  mapKey = key;
  const previousOwners = Object.fromEntries((prev?.teams ?? []).map(t => [t.id, t.owner]));
  const animateDefeat = !document.hidden && prev?.roundId === state.roundId &&
    prev.phase === 'battle' && phase !== 'battle' && previousOwners[loser] === loser &&
    teams.some(team => team.id === loser && team.owner === winner);
  $('map').innerHTML = renderMap(teams, { winner, loser, phase, previousOwners, animateDefeat });
  if (animateDefeat && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    app.animate?.([
      { transform: 'translate(0)' }, { transform: 'translate(-3px, 1px)' },
      { transform: 'translate(3px, -2px)' }, { transform: 'translate(-2px, 1px)' },
      { transform: 'translate(1px, 0)' }, { transform: 'translate(0)' },
    ], { id: 'borough-defeat', duration: 280, easing: 'ease-out' });
  }
  const now = Date.now();
  for (const [id, until] of capturedUntil) {
    if (until <= now) capturedUntil.delete(id);
    else $('map').querySelectorAll(`[data-borough="${id}"]`).forEach((el) => el.classList.add('captured'));
  }
  placeLabels();
}

// Names sit over each land mass, unless the map art already draws its own text.
function placeLabels() {
  const layer = $('map-labels');
  layer.innerHTML = '';
  if (!state || $('map').querySelector('svg text')) return;
  const box = layer.getBoundingClientRect();
  for (const team of state.teams) {
    const land = $('map').querySelector(`[data-borough="${team.id}"]`);
    const r = land?.getBoundingClientRect();
    if (!r?.width) continue;
    const label = document.createElement('span');
    label.textContent = team.name;
    label.style.left = `${r.left + r.width / 2 - box.left}px`;
    label.style.top = `${r.top + r.height / 2 - box.top}px`;
    layer.append(label);
  }
}
new ResizeObserver(() => placeLabels()).observe($('map'));

const crew = (kind, count) =>
  `<span>${sprite(kind)}<b>${num(count)}</b> ${kind}${count === 1 ? '' : 's'}</span>`;

// Rows are kept between polls so the score bars can slide instead of redrawing.
function rankRow(id) {
  let row = rankRows.get(id);
  if (!row) {
    row = document.createElement('li');
    row.innerHTML = '<span class="place"></span><span class="rank-name"></span><b class="score"></b><span class="crew"></span>';
    rankRows.set(id, row);
  }
  return row;
}

function renderRanking() {
  const alive = survivors(state.teams);
  const merged = state.teams.filter((t) => t.owner !== t.id);
  const top = Math.max(1, ...alive.map((t) => t.score));
  const mine = myTeamId();
  const list = $('ranks');
  list.querySelector('.empty')?.remove();
  $('round').textContent = `Round ${state.round}`;

  [...alive, ...merged].forEach((t, i) => {
    const out = t.owner !== t.id;
    // Only a strict last place is in danger; a tie at the bottom is not.
    const danger = !out && state.phase === 'battle' && alive.length > 1 && i === alive.length - 1 && alive[i - 1].score > t.score;
    const row = rankRow(t.id);
    row.className = [
      'rank',
      out && 'merged',
      danger && 'in-danger',
      !out && t.score > 0 && t.score === alive[0].score && 'leading',
      !out && t.id === mine && 'mine',
    ].filter(Boolean).join(' ');
    row.style.setProperty('--team', colorOf(t.owner));
    row.style.setProperty('--fill', out ? 1 : t.score / top);
    const [place, name, score, detail] = row.children;
    place.textContent = out ? '×' : i + 1;
    name.innerHTML = `${esc(t.name)}${!out && t.id === mine ? ' <em>you</em>' : ''}${danger ? ' <em class="danger">IN DANGER</em>' : ''}`;
    // A borough that just fell still carries its final score until the next battle.
    score.textContent = !out ? num(t.score) : t.score ? `Final ${num(t.score)}` : 'Out';
    const crewKey = out ? t.owner : `${t.humans}/${t.bots}`;
    if (detail.dataset.crew !== crewKey) {
      detail.innerHTML = out ? `Merged into ${esc(nameOf(t.owner))}` : crew('human', t.humans) + crew('bot', t.bots);
      detail.dataset.crew = crewKey;
    }
    // Move a row only when its position changes, so animations are not restarted.
    if (list.children[i] !== row) list.insertBefore(row, list.children[i] ?? null);
  });

  const resting = state.phase !== 'battle';
  const leaders = (state.leaders ?? []).slice(0, 5);
  app.classList.toggle('is-break', resting);
  $('intermission').hidden = isScreen && !resting;
  $('mvp').hidden = !resting && !leaders.length;
  $('mvp-empty').hidden = Boolean(leaders.length);
  $('leaders').innerHTML = leaders
    .map((l, i) => `<li><i>${i + 1}</i><span>${esc(l.name || 'Anonymous')}</span><b>${num(l.score)}</b></li>`)
    .join('');
  renderNote();
}

// Alternates facts and jokes: a new one each break, then every few seconds.
function renderNote() {
  if (!state) return;
  const resting = state.phase !== 'battle';
  $('break-note').hidden = !resting;
  if (!resting) return;
  const key = `${state.roundId}:${state.phase}`;
  if (key === note.key && Date.now() - note.at < NOTE_MS) return;
  const notes = AMALGAMATION_FACTS.flatMap((fact, i) => [['6ix fact', fact], ['Joke break', JOKES[i % JOKES.length]]]);
  note = { key, at: Date.now(), index: (note.index + 1) % notes.length };
  const [kind, text] = notes[note.index];
  $('note-kind').textContent = kind;
  $('note-text').textContent = text;
}

// A seated player is committed to their side from the first accepted tap until the break.
const sideLocked = () =>
  Boolean(state?.phase === 'battle' && myTeamId() && (state.me.taps > 0 || tappedRound === state.roundId));

function renderControls() {
  if (isScreen) return;
  const mine = myTeamId();
  if (sideLocked()) changingSide = false;
  document.querySelectorAll('.borough').forEach((button) => {
    const team = state.teams.find((t) => t.id === button.dataset.team);
    if (!team) return;
    const merged = team.owner !== team.id;
    button.disabled = Boolean(joining);
    button.classList.toggle('is-merged', merged);
    button.setAttribute('aria-pressed', String(mine === team.id));
    button.querySelector('small').textContent =
      joining === team.id ? 'joining…'
        : merged ? `now ${nameOf(team.owner)}`
          : `${num(team.humans)} human${team.humans === 1 ? '' : 's'} · ${num(team.bots)} bot${team.bots === 1 ? '' : 's'}`;
  });

  const showPicker = !mine || changingSide;
  $('picker').hidden = !showPicker;
  $('dock').hidden = !mine;
  app.classList.toggle('has-team', Boolean(mine) && !changingSide);
  if (!mine) return;

  const live = state.phase === 'battle';
  $('dock').style.setProperty('--team', colorOf(mine));
  $('my-team').textContent = nameOf(mine);
  const locked = sideLocked();
  $('change').disabled = locked;
  $('change').textContent = locked ? 'Switch at the break' : changingSide ? 'Keep my side' : 'Change side';
  $('tap').disabled = !live;
  $('tap-word').textContent = live ? 'TAP!' : state.phase === 'crown' ? (state.winner === mine ? 'CHAMPS!' : 'GG') : 'GET READY';
  $('my-taps').textContent = num(state.me.taps);
  if (!live) resetCombo();
}

function onState(next) {
  if (!next?.teams) return;
  const prev = state;
  state = next;

  if (prev) {
    if (!isScreen && !prev.me?.team && next.me?.team && prev.me?.name) {
      $('join-error').hidden = true;
      toast(`A seat opened. ${CRIES[next.me.team]}`);
    }
    for (const team of next.teams) {
      const before = prev.teams.find((t) => t.id === team.id);
      if (before && before.owner !== team.owner && team.owner !== team.id) {
        capturedUntil.set(team.id, Date.now() + 5000);
      }
    }
    if (prev.me?.team && next.me?.team && prev.me.team !== next.me.team) {
      toast(`You now fight for ${nameOf(next.me.team)}. ${CRIES[next.me.team]}`);
    }
    if (prev.roundId !== next.roundId) changingSide = false;
  }

  const [first, second] = survivors(next.teams);
  if (next.phase === 'battle' && first?.score > (second?.score ?? 0)) {
    if (leader.roundId === next.roundId && leader.id !== first.id) toast(`${first.name} just passed ${nameOf(leader.id)}!`);
    leader = { roundId: next.roundId, id: first.id };
  }

  const sum = (key) => next.teams.reduce((total, t) => total + (t[key] || 0), 0);
  for (const kind of ['human','bot']) {
    const count = sum(kind + 's');
    $(kind + 's').textContent = num(count);
    $(kind + '-label').textContent = count === 1 ? kind : kind + 's';
  }

  $('history').textContent = AMALGAMATION_FACTS[(next.round - 1) % AMALGAMATION_FACTS.length];
  renderCountdown();
  renderBanner();
  updateMapStats(next, pitching);
  updateFrontPage(next, pitching);
  renderMapArea(prev);
  renderRanking();
  renderControls();
  updateGuidance(next, prev, pitching);
}

function onStatus(message) {
  $('status').textContent = message;
}

async function pick(id) {
  if (pitching || !state || joining || sideLocked()) return;
  const seat = myTeamId();
  const team = state.teams.find((t) => t.id === id);
  if (!team) return;
  joining = team.owner;
  $('join-error').hidden = true;
  renderControls();
  try {
    const result = await join(team.owner, $('nickname').value.trim());
    changingSide = false;
    if (result?.me?.team && !isScreen) {
      const control = $('tap').disabled ? $('change') : $('tap');
      control.focus({preventScroll:true});
    }
    // The server can know about taps this page hasn't seen, and keeps the old side.
    if (seat && result?.me?.team === seat && seat !== team.owner && result.phase === 'battle' && result.me.taps > 0) toast('You can switch sides at the break.');
    else if (result?.me?.team && result.me.team !== team.owner) toast(`${team.name} is full. You joined ${nameOf(result.me.team)}. ${CRIES[result.me.team]}`);
    else if (result?.me?.team) toast(CRIES[result.me.team]);
    else if (result && !result.me.team) {
      $('join-error').textContent = 'You’re on the waitlist. Watch the battle and keep this page open for the next seat.';
      $('join-error').hidden = false;
    }
  } catch (error) {
    $('join-error').textContent = /full|capacity/i.test(error?.message)
      ? 'That room is full right now. Try another borough, or wait for a seat to open.'
      : `Couldn't join: ${error?.message || 'check your connection and try again.'}`;
    $('join-error').hidden = false;
  } finally {
    joining = null;
    renderControls();
  }
}

function resetCombo() {
  combo = 0;
  clearTimeout(comboTimer);
  if (isScreen) return;
  $('meter').style.transform = 'scaleX(0)';
  $('rally').textContent = BOROUGH_COPY.find(t => t.id === myTeamId())?.rally ?? 'Tap fast to start a rally';
}

function punch(event) {
  if (!state || state.phase !== 'battle' || !myTeamId()) return;
  if (pitching || !tap()) return;
  tapSound();
  if (tappedRound !== state.roundId) {
    tappedRound = state.roundId;
    renderControls();
  }
  combo += 1;
  clearTimeout(comboTimer);
  comboTimer = setTimeout(resetCombo, 900);
  $('meter').style.transform = `scaleX(${Math.min(1, combo / 40)})`;
  const heat = combo >= 40 ? 'MEGA! ' : combo >= 20 ? 'On fire! ' : '';
  $('rally').textContent = `${heat}${CRIES[myTeamId()]} ×${combo}`;
  navigator.vibrate?.(8);

  const pad = $('tap');
  if (pad.querySelectorAll('.pop').length > 8) return;
  const r = pad.getBoundingClientRect();
  const pop = document.createElement('i');
  pop.className = 'pop';
  pop.textContent = '+1';
  pop.setAttribute('aria-hidden', 'true');
  pop.style.left = `${event?.clientX ? event.clientX - r.left : r.width / 2}px`;
  pop.style.top = `${event?.clientY ? event.clientY - r.top : r.height / 2}px`;
  pad.append(pop);
  setTimeout(() => pop.remove(), 600);
}

if (!isScreen) {
  $('picker').addEventListener('submit', (e) => {
    e.preventDefault();
    $('nickname').blur();
  });
  document.querySelectorAll('.borough').forEach((b) => b.addEventListener('click', () => pick(b.dataset.team)));
  $('map').addEventListener('click', (e) => {
    const land = e.target.closest('[data-borough]');
    if (land && !$('picker').hidden) pick(land.dataset.borough);
  });
  $('change').addEventListener('click', () => {
    changingSide = !changingSide;
    renderControls();
  });
  // pointerdown keeps touch latency low; click with detail 0 covers keyboards.
  $('tap').addEventListener('pointerdown', (e) => {
    if (e.button === 0) punch(e);
  });
  $('tap').addEventListener('click', (e) => {
    if (e.detail === 0) punch();
  });
  $('tap').addEventListener('keydown', (e) => {
    if (e.repeat) e.preventDefault(); // holding a key is not tapping
  });
  $('tap').addEventListener('contextmenu', (e) => e.preventDefault());
  $('share').addEventListener('click', async () => {
    try {
      if (navigator.share) await navigator.share({ title: '6ix Tap Wars', url: joinUrl });
      else {
        await navigator.clipboard.writeText(joinUrl);
        $('share').textContent = 'Link copied';
      }
    } catch (error) {
      if (error?.name !== 'AbortError') $('share').textContent = 'Copy the address above';
    }
  });
}

// Crowd errors stay inside this function so they can't stop the game.
function renderCrowd() {
  const slot = $('crowd-slot');
  if (!slot) return;
  const current = crowdState && crowdState.roundId === liveSnapshot?.roundId ? crowdState : null;
  // Stays hidden until the backend has answered once, and for the whole pitch.
  slot.hidden = pitching || !updateCrowd || !crowdState;
  if (pitching || !updateCrowd || !liveSnapshot) return;
  try {
    updateCrowd(liveSnapshot, current);
  } catch (error) {
    console.warn('Crowd panel failed', error);
    updateCrowd = null;
    slot.hidden = true;
  }
}

// Only live snapshots reach the encore; it decides when a crown is replayed.
function renderEncore() {
  if (!updateEncore || !liveSnapshot) return;
  const root = $('encore');
  try {
    updateEncore(liveSnapshot, pitching);
  } catch (error) {
    console.warn('Encore failed', error);
    updateEncore = null;
    root.hidden = true;
  }
  app.classList.toggle('has-encore', !root.hidden);
}

if (!isDemo && encoreModule) {
  try {
    updateEncore = encoreModule.bindEncore({ root: $('encore'), load: loadEncore });
  } catch (error) {
    console.warn('Encore failed', error);
  }
}

if (!isDemo && crowdModule) {
  try {
    updateCrowd = crowdModule.bindCrowd({ root: $('crowd'), isScreen, play: crowdPlay });
  } catch (error) {
    console.warn('Crowd panel failed', error);
  }
}

setInterval(() => {
  renderCountdown();
  renderNote();
}, 250);
bindPitch({
  onState, onStatus,
  onMode(active) {
    pitching = active;
    updateMapStats(null, active);
    state = null;
    mapKey = '';
    capturedUntil.clear();
    app.classList.toggle('is-pitch', active);
    renderCrowd();
    renderEncore();
    $('ranking-label').textContent = active ? 'Pitch ranking' : 'Live ranking';
    if (!active) {
      if (liveSnapshot) onState(liveSnapshot);
      else {
        updateFrontPage(null, false);
        $('headline').textContent = 'Connecting to the live arena…';
        $('map').innerHTML = renderMap([]);
        $('ranks').replaceChildren();
        $('leaders').replaceChildren();
        $('mvp').hidden = true;
        $('break-note').hidden = true;
        $('round').textContent = '';
        $('phase-label').textContent = 'Connecting';
        $('subline').textContent = 'The pitch is available offline. Press P to play it again.';
        $('bots').textContent = '–';
        $('humans').textContent = '–';
        $('countdown').textContent = '–:––';
      }
      onStatus(liveStatus);
    }
  },
});
if (!isDemo) start(snapshot => {
  liveSnapshot = snapshot;
  if (pitching) return;
  onState(snapshot);
  renderCrowd();
  renderEncore();
  if (updateCrowd) refreshCrowd();
}, status => {
  liveStatus = status;
  if (!pitching) onStatus(status);
}, next => {
  crowdState = next;
  renderCrowd();
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
