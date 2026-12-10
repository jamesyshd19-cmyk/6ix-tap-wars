// Use native fullscreen when available. Mobile browsers without it can expand
// the game within their viewport and still expose an exit button.
export function bindFullscreen(button) {
  const root = document.documentElement;
  const active = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement || root.classList.contains('expanded-arena'));
  function update() {
    const on = active();
    button.textContent = on ? 'Exit full screen' : 'Full screen';
    button.setAttribute('aria-pressed', String(on));
  }
  function exitExpanded() {
    root.classList.remove('expanded-arena');
    update();
  }
  button.addEventListener('click', async () => {
    if (button.disabled) return;
    button.disabled = true;
    try {
      if (root.classList.contains('expanded-arena')) exitExpanded();
      else if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.webkitFullscreenElement) document.webkitExitFullscreen();
      else if (root.requestFullscreen && document.fullscreenEnabled) await root.requestFullscreen();
      else if (root.webkitRequestFullscreen && document.webkitFullscreenEnabled) root.webkitRequestFullscreen();
      else root.classList.add('expanded-arena');
    } catch {
      if (!active()) root.classList.add('expanded-arena');
    } finally {
      button.disabled = false;
      update();
    }
  });
  document.addEventListener('fullscreenchange', update);
  document.addEventListener('webkitfullscreenchange', update);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && root.classList.contains('expanded-arena')) exitExpanded();
  });
  update();
}
