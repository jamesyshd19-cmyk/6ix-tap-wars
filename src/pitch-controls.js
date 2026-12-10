import { startPitch } from './pitch.js';

const EDITABLE = 'input, textarea, select, [role="textbox"], [role="combobox"], [role="searchbox"]';

export function bindPitch({ onState, onStatus, onMode }) {
  const dedicatedDemo = new URLSearchParams(location.search).get('demo') === '1';
  const invite = document.querySelector('.invite');
  const demoLink = invite?.querySelector('a[href="?demo=1"]');
  const controls = document.createElement('div');
  controls.className = 'invite-actions';
  controls.style.alignItems = 'center';

  const playButton = document.createElement('button');
  playButton.type = 'button';
  playButton.className = 'link';
  playButton.textContent = 'Start 30-second bot battle (P)';
  playButton.setAttribute('aria-keyshortcuts', 'P');
  playButton.style.minHeight = '44px';
  controls.append(playButton);

  const liveButton = document.createElement('button');
  liveButton.type = 'button';
  liveButton.className = 'link';
  liveButton.textContent = 'Return to live view';
  liveButton.style.minHeight = '44px';
  liveButton.hidden = true;
  if (!dedicatedDemo) controls.append(liveButton);

  if (demoLink) demoLink.replaceWith(controls);
  else (invite?.querySelector('div') ?? invite)?.append(controls);

  let stopBattle;

  function play() {
    if (stopBattle) stopBattle();
    else onMode(true);

    liveButton.hidden = false;
    playButton.textContent = 'Restart bot battle (P)';
    stopBattle = startPitch((state) => {
      if (state.phase === 'crown') {
        const winner = state.teams.find((team) => team.id === state.winner);
        onStatus(`Bots-only pitch · ${winner.name} wins with ${winner.score} taps`);
        playButton.textContent = 'Replay 30-second bot battle (P)';
      }
      onState(state);
    }, onStatus);
  }

  function returnToLive() {
    if (!stopBattle) return;
    stopBattle();
    stopBattle = undefined;
    liveButton.hidden = true;
    playButton.textContent = 'Start 30-second bot battle (P)';
    playButton.focus({ preventScroll: true });
    onMode(false);
  }

  function onKeyDown(event) {
    if (event.defaultPrevented || event.repeat || event.isComposing ||
        event.altKey || event.ctrlKey || event.metaKey || event.key.toLowerCase() !== 'p') return;
    if (document.designMode === 'on' || event.composedPath().some((target) =>
      target instanceof Element && (target.isContentEditable || target.closest(EDITABLE))
    )) return;

    event.preventDefault();
    play();
  }

  playButton.addEventListener('click', play);
  liveButton.addEventListener('click', returnToLive);
  document.addEventListener('keydown', onKeyDown);
  if (dedicatedDemo) play();

  return () => {
    document.removeEventListener('keydown', onKeyDown);
    if (demoLink) controls.replaceWith(demoLink);
    else controls.remove();
    if (stopBattle) {
      stopBattle();
      stopBattle = undefined;
      onMode(false);
    }
  };
}
