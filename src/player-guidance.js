// Tells a phone player why their seat disappeared, inside the borough picker.
// It only reads the snapshots the coordinator already has. Joining, redirects from
// full or fallen boroughs and the waitlist stay with game.js and the server.
import './player-guidance.css';

// What just took this player's seat between two live snapshots, if anything.
// New players and watchers never had a seat, and a switch or automatic placement
// still has one, so none of those count.
export function seatLoss(next, prev) {
  const team = prev?.me?.team;
  if (!team || !next?.me || next.me.team || prev.pitch || next.pitch) return null;
  // The server forgets a lapsed player entirely, nickname included.
  if (!next.me.name) return { kind: 'expired', team, roundId: next.roundId };
  if (next.phase !== 'battle' && next.loser === team) return { kind: 'fell', team, roundId: next.roundId };
  return null;
}

const gameOf = (roundId) => String(roundId).split('-r')[0];

function stillApplies(shown, next) {
  if (next.me.team) return false;
  // A fallen player is told until the break ends; anyone still unseated then is on
  // the waitlist. A lapsed player is told until they pick again or the game resets.
  return shown.kind === 'fell'
    ? Boolean(next.me.name) && next.roundId === shown.roundId
    : !next.me.name && gameOf(next.roundId) === gameOf(shown.roundId);
}

function words({ kind, team }, next) {
  if (kind === 'expired') return ['Your seat timed out.', 'Pick a borough to rejoin.'];
  const nameOf = (id) => next.teams.find((t) => t.id === id)?.name ?? 'another borough';
  const owner = next.teams.find((t) => t.id === team)?.owner;
  return [
    `${nameOf(team)} fell to ${nameOf(owner)}.`,
    next.phase === 'crown' ? 'A new game starts soon.' : 'Pick a surviving borough.',
  ];
}

export function bindPlayerGuidance({ picker, dock } = {}) {
  // The projector has no controls.
  if (!picker) return () => {};

  const prompt = document.createElement('div');
  prompt.className = 'player-guidance';
  prompt.setAttribute('role', 'group');
  prompt.tabIndex = -1;
  prompt.hidden = true;
  const what = document.createElement('strong');
  const then = document.createElement('span');
  then.className = 'player-guidance-next';
  prompt.append(what, ' ', then);
  const heading = picker.querySelector('h2');
  if (heading) heading.after(prompt);
  else picker.prepend(prompt);

  // Speaks when taking focus would interrupt. It sits outside the picker so it
  // already exists, empty, before the picker opens.
  const announcer = document.createElement('p');
  announcer.className = 'player-guidance-announcer';
  announcer.setAttribute('role', 'status');
  picker.before(announcer);

  let shown = null;

  function clear(seated = false) {
    if (!shown) return;
    const hadFocus = document.activeElement === prompt;
    shown = null;
    prompt.hidden = true;
    announcer.textContent = '';
    delete picker.dataset.guidance;
    picker.querySelector('[data-guidance-last]')?.removeAttribute('data-guidance-last');
    // Seated automatically while the prompt had focus: hand it to the controls.
    if (hadFocus && seated) {
      (dock?.querySelector('.tap-pad:not(:disabled)') ?? dock?.querySelector('button:not(:disabled)'))
        ?.focus({ preventScroll: true });
    }
  }

  function show(loss, next) {
    clear();
    shown = loss;
    const [title, action] = words(loss, next);
    const message = `${title} ${action}`;
    what.textContent = title;
    then.textContent = action;
    prompt.setAttribute('aria-label', message);
    const last = picker.querySelector(`.borough[data-team="${loss.team}"]`);
    last?.setAttribute('data-guidance-last', '');
    prompt.style.setProperty('--team', last?.style.getPropertyValue('--team') ?? '');
    picker.dataset.guidance = loss.kind;
    prompt.hidden = false;
    // An error left over from an earlier pick no longer applies.
    const error = picker.querySelector('.join-error');
    if (error) error.hidden = true;

    // Take focus only when the player has nowhere else to be: the tap pad just
    // vanished, or nothing was focused. Typing a nickname is never interrupted.
    const active = document.activeElement;
    if (!active || active === document.body || dock?.contains(active)) {
      prompt.focus({ preventScroll: true });
      if (document.activeElement === prompt) return;
    }
    announcer.textContent = message;
  }

  // Call after the coordinator has rendered `next`, so the picker is already open.
  // Repeated polls of the same loss change nothing, so it is announced once.
  return function update(next, prev, isPitch) {
    if (isPitch || !next?.me || !next.teams) return clear();
    const loss = seatLoss(next, prev);
    if (loss) show(loss, next);
    else if (shown && !stillApplies(shown, next)) clear(Boolean(next.me.team));
  };
}
