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
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (root.classList.contains('map-viewport-open') || document.fullscreenElement || document.webkitFullscreenElement) return;
    if (root.classList.contains('expanded-arena')) exitExpanded();
  });
  update();
}

// The corners control expands the map itself, preserving its camera position.
export function bindMapFullscreen(map, button, onChange) {
  const nativeTarget = () => document.fullscreenElement || document.webkitFullscreenElement;
  let fallback = false;
  function sync() {
    const expanded = nativeTarget() === map || fallback;
    const changed = map.classList.contains('map-expanded') !== expanded;
    map.classList.toggle('map-expanded', expanded);
    button.setAttribute('aria-pressed', String(expanded));
    const label = expanded ? 'Exit full-screen map' : 'Full-screen map';
    button.setAttribute('aria-label', label);
    button.title = label;
    if (changed) onChange();
  }
  function exitFallback() {
    fallback = false;
    if (map.hasAttribute('popover')) {
      map.hidePopover?.();
      map.removeAttribute('popover');
    }
    document.documentElement.classList.remove('map-viewport-open');
    sync();
    button.focus({preventScroll:true});
  }
  function expandInViewport() {
    fallback = true;
    document.documentElement.classList.add('map-viewport-open');
    if (map.showPopover) {
      map.setAttribute('popover', 'manual');
      map.showPopover();
    }
  }
  button.addEventListener('click', async () => {
    if (button.disabled) return;
    button.disabled = true;
    try {
      if (fallback) exitFallback();
      else if (nativeTarget() === map) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else document.webkitExitFullscreen();
      } else {
        try {
          if (nativeTarget() || document.documentElement.classList.contains('expanded-arena')) expandInViewport();
          else if (document.fullscreenEnabled && map.requestFullscreen) await map.requestFullscreen();
          else if (document.webkitFullscreenEnabled && map.webkitRequestFullscreen) map.webkitRequestFullscreen();
          else expandInViewport();
        } catch {
          expandInViewport();
        }
      }
    } finally {
      sync();
      button.disabled = false;
    }
  });
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  document.addEventListener('keydown', e => {
    if (fallback && e.key === 'Escape') { e.preventDefault(); exitFallback(); }
  });
  sync();
}
