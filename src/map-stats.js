import { TEAMS } from './copy.js';
import { TEAM_COLORS } from './team-colors.js';
import './map-stats.css';

const ABBREVIATIONS = ['ETOB', 'YORK', 'N YORK', 'TOR', 'E YORK', 'SCAR'];
const format = new Intl.NumberFormat('en-CA');

export function bindMapStats(mapWrap, { onTap } = {}) {
  const rail = document.createElement('aside');
  rail.className = 'map-stats';
  rail.setAttribute('aria-label', 'Fullscreen map scoreboard');
  rail.innerHTML = `
    <div class="map-stats-clock"><span data-phase>Connecting</span><strong role="timer">–:––</strong></div>
    <div class="map-stats-player">
      <strong data-player>Spectating</strong>
      <span data-nickname hidden></span>
      <span data-personal hidden><b data-taps>0</b> counted taps</span>
    </div>
    <ul aria-label="Borough taps this battle">${TEAMS.map(({ id, name }, index) => `
      <li style="--swatch:${TEAM_COLORS[id]}">
        <span class="map-stats-swatch" aria-hidden="true"></span>
        <span class="map-stats-name">
          <span class="map-stats-spoken">${name}</span>
          <span class="map-stats-full" aria-hidden="true">${name}</span>
          <span class="map-stats-short" aria-hidden="true">${ABBREVIATIONS[index]}</span>
        </span>
        <strong>–</strong>
      </li>`).join('')}</ul>
    <button type="button" hidden>TAP</button>`;
  mapWrap.append(rail);

  const phase = rail.querySelector('[data-phase]');
  const timer = rail.querySelector('[role="timer"]');
  const player = rail.querySelector('[data-player]');
  const nicknameLabel = rail.querySelector('[data-nickname]');
  const personal = rail.querySelector('[data-personal]');
  const personalTaps = rail.querySelector('[data-taps]');
  const button = rail.querySelector('button');
  const rows = Array.from(rail.querySelectorAll('li'));
  let deadline = NaN;
  let timeout;

  function tick() {
    clearTimeout(timeout);
    const remaining = deadline - Date.now();
    const seconds = Math.max(0, Math.ceil(remaining / 1000));
    const label = Number.isFinite(seconds)
      ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
      : '–:––';
    if (timer.textContent !== label) timer.textContent = label;
    if (remaining > 0) timeout = setTimeout(tick, remaining % 1000 || 1000);
  }

  // Keep the overlay separate from territory picking and camera interactions.
  for (const type of ['pointerdown', 'click', 'dblclick']) {
    rail.addEventListener(type, event => event.stopPropagation());
  }
  button.addEventListener('click', event => onTap?.(event));
  button.addEventListener('keydown', event => {
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
  });

  function render(snapshot, isPitch) {
    const pitch = isPitch || snapshot?.pitch;
    const teams = new Map(snapshot?.teams.map(team => [team.id, team]));
    const seat = pitch ? null : teams.get(snapshot?.me?.team);
    const owner = seat && teams.get(seat.owner);
    const mine = owner?.id ?? seat?.id;
    const nameOf = id => teams.get(id)?.name ?? TEAMS.find(team => team.id === id)?.name ?? id;
    const live = snapshot?.phase === 'battle';
    phase.textContent = !snapshot ? 'Connecting' : live ? 'Battle ends'
      : snapshot.phase === 'break' ? 'Next battle' : pitch ? 'Pitch complete' : 'New game';
    deadline = pitch && snapshot?.phase === 'crown' ? NaN : Date.parse(snapshot?.endsAt);
    tick();

    const nickname = mine ? snapshot.me.name : '';
    player.textContent = mine ? nameOf(mine) : pitch ? 'Bots-only pitch' : 'Spectating';
    nicknameLabel.textContent = nickname ?? '';
    nicknameLabel.title = nickname ?? '';
    nicknameLabel.hidden = !nickname;
    personal.hidden = !mine;
    personalTaps.textContent = format.format(snapshot?.me?.taps ?? 0);
    button.hidden = !mine || !onTap;
    button.disabled = !live;

    rows.forEach((row, index) => {
      const { id, name } = TEAMS[index];
      const team = teams.get(id);
      const merged = team && team.owner !== id;
      const score = row.lastElementChild;
      const nameLabel = merged ? `${name}, merged into ${nameOf(team.owner)}` : name;
      const spoken = row.querySelector('.map-stats-spoken');
      spoken.textContent = mine === id ? `${nameLabel}, your borough` : nameLabel;
      row.title = nameLabel;
      row.classList.toggle('is-merged', Boolean(merged));
      row.classList.toggle('is-mine', mine === id);
      score.textContent = !team ? '–' : merged && !team.score ? 'Out' : format.format(team.score ?? 0);
    });
  }

  let latest = null;
  let pitchMode = false;
  let visible = mapWrap.classList.contains('map-expanded');
  new MutationObserver(() => {
    const expanded = mapWrap.classList.contains('map-expanded');
    if (expanded === visible) return;
    visible = expanded;
    if (visible) render(latest, pitchMode);
    else clearTimeout(timeout);
  }).observe(mapWrap, {attributes: true, attributeFilter: ['class']});

  return (snapshot, isPitch = false) => {
    latest = snapshot;
    pitchMode = isPitch;
    if (visible) render(snapshot, isPitch);
  };
}
