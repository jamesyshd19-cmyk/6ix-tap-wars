const SOUND_KEY = '6ix-tap-wars:sound';
const MIN_CUE_GAP_MS = 700;

let enabled = true;
let audio;
let output;
let resumePending;
let pendingTapAt = -Infinity;
let edge;
let edgePulse;
let reducedMotion;
let activeRound;
let lastSecond = Infinity;
let lastCueAt = -Infinity;

function unlockAudio() {
  if (!enabled) return;
  if (!audio) {
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    try {
      audio = new AudioContext();
      output = audio.createGain();
      output.connect(audio.destination);
    } catch {
      return;
    }
  }
  if (audio.state === 'running') {
    flushPendingTap();
  } else if (!resumePending) {
    // Keep resume in the gesture handler, before yielding to the browser.
    resumePending = audio.resume().then(flushPendingTap, () => {}).finally(() => {
      resumePending = undefined;
    });
  }
}

function playTone(from, to, duration, volume) {
  if (!enabled || audio?.state !== 'running') return;
  const oscillator = audio.createOscillator();
  const envelope = audio.createGain();
  const now = audio.currentTime;
  oscillator.type = 'square';
  oscillator.frequency.setValueAtTime(from, now);
  oscillator.frequency.setValueAtTime(to, now + duration / 2);
  envelope.gain.setValueAtTime(0.0001, now);
  envelope.gain.exponentialRampToValueAtTime(volume, now + 0.004);
  envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.connect(envelope);
  envelope.connect(output);
  oscillator.onended = () => {
    oscillator.disconnect();
    envelope.disconnect();
  };
  oscillator.start(now);
  oscillator.stop(now + duration);
}

export function setupSound() {
  const top = document.querySelector('.top');
  if (!top || top.querySelector('[data-arcade-sound]')) return;

  edge = document.createElement('div');
  edge.setAttribute('aria-hidden', 'true');
  Object.assign(edge.style, {
    position: 'fixed',
    inset: '0',
    border: '3px solid rgba(245, 203, 81, 0.42)',
    opacity: '0',
    pointerEvents: 'none',
    zIndex: '20',
  });
  document.body.append(edge);
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  reducedMotion.addEventListener?.('change', () => edgePulse?.cancel());

  if (!window.AudioContext && !window.webkitAudioContext) return;
  try {
    enabled = window.localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    // The toggle remains usable when storage is restricted.
  }

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.dataset.arcadeSound = '';
  toggle.setAttribute('aria-label', 'Game sound');
  Object.assign(toggle.style, {
    display: 'block',
    margin: '4px 0 0 auto',
    padding: '4px 6px',
    border: '1px solid var(--line, #313853)',
    borderRadius: '4px',
    background: 'transparent',
    color: 'var(--muted, #a9aec6)',
    fontSize: '0.75rem',
    whiteSpace: 'nowrap',
  });

  function updateToggle() {
    toggle.textContent = enabled ? 'Sound on' : 'Sound off';
    toggle.setAttribute('aria-pressed', String(enabled));
    if (output) output.gain.value = enabled ? 1 : 0;
  }

  toggle.addEventListener('click', () => {
    enabled = !enabled;
    if (enabled) unlockAudio();
    else pendingTapAt = -Infinity;
    updateToggle();
    try {
      window.localStorage.setItem(SOUND_KEY, enabled ? 'on' : 'off');
    } catch {
      // The setting still applies for this page.
    }
  });
  updateToggle();
  (top.querySelector('.clock') ?? top).append(toggle);

  // Touch activation may arrive on pointerup rather than the game's pointerdown.
  document.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') unlockAudio();
  }, { passive: true, capture: true });
  document.addEventListener('pointerup', unlockAudio, { passive: true });
  document.addEventListener('keydown', unlockAudio);
  document.addEventListener('click', unlockAudio);
}

export function tapSound() {
  if (!enabled) return;
  if (audio?.state === 'running') {
    playTone(620, 410, 0.05, 0.033);
    return;
  }
  pendingTapAt = performance.now();
}

function flushPendingTap() {
  if (performance.now() - pendingTapAt < 500) playTone(620, 410, 0.05, 0.033);
  pendingTapAt = -Infinity;
}

export function countdownSound(roundId, phase, seconds) {
  if (activeRound !== roundId) {
    activeRound = roundId;
    lastSecond = Infinity;
    edgePulse?.cancel();
  }
  if (phase !== 'battle') {
    edgePulse?.cancel();
    return;
  }
  const second = Math.ceil(seconds);
  if (!Number.isFinite(second) || second < 1 || second > 10 || second >= lastSecond) return;
  lastSecond = second;

  const now = performance.now();
  if (document.hidden || now - lastCueAt < MIN_CUE_GAP_MS) return;
  lastCueAt = now;
  playTone(880, 880, 0.085, 0.043);
  if (edge && !reducedMotion.matches) {
    edgePulse = edge.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 210, easing: 'ease-out' });
  }
}
