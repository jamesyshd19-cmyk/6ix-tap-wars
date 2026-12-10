import './map-camera.css';
import { bindMapFullscreen } from './fullscreen.js';

// Zoom and pan for the SVG map by moving its viewBox. The camera lives outside
// #map, so it carries over when the game replaces the SVG.

const MAX_ZOOM = 4;
const STEP = 1.5;
const PAN = 0.2; // share of the visible view moved by one arrow key press
const DRAG_PX = 8; // movement below this is still a tap
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
// Names grow far slower than the map, so they stay legible without covering the streets:
// on screen a name is zoom ** LABEL_GROWTH times its full-map size (1.19x at 2x, 1.41x at 4x).
const LABEL_GROWTH = 0.25;
const LABEL_MIN_PX = 11; // smallest name text on screen once zoomed, for narrow phones
const LABEL_FONT = 10; // font-size of a borough name in map units, as map.js draws it

const bound = new WeakSet();

/** Call once after #map is mounted inside .map-wrap. Safe to call again. */
export function bindMapCamera() {
  const map = document.getElementById('map');
  const wrap = map?.closest('.map-wrap');
  if (!wrap || bound.has(wrap)) return;
  bound.add(wrap);

  // Centre is a fraction of the full map, so it does not depend on viewBox units.
  let zoom = 1;
  let cx = 0.5;
  let cy = 0.5;
  let inlineCamera = null;
  let usedPortrait = false;
  let viewWidth = 1;
  let viewHeight = 1;
  let drag = null;
  let dragged = false;
  const fullViews = new WeakMap();
  const portrait = window.matchMedia('(orientation: portrait)');

  const controls = document.createElement('div');
  controls.className = 'map-camera';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Map zoom. Arrow keys move the zoomed map.');
  controls.innerHTML = [
    ['in', 'Zoom in', 'M10 4v12M4 10h12'],
    ['out', 'Zoom out', 'M4 10h12'],
    ['reset', 'Reset map zoom', 'M4 8a6 6 0 1 1 0 5M3 3v5h5'],
    ['fullscreen', 'Full-screen map', 'M4 8V4h4M12 4h4v4M16 12v4h-4M8 16H4v-4'],
  ].map(([action, label, d]) => `<button type="button" data-camera="${action}" aria-label="${label}" title="${label}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d}"/></svg></button>`).join('');
  wrap.append(controls);
  bindMapFullscreen(wrap, controls.querySelector('[data-camera=fullscreen]'), apply);

  // The SVG's own viewBox, remembered before the first change to it.
  function fullView(svg) {
    if (!fullViews.has(svg)) {
      const values = (svg.getAttribute('viewBox') ?? '0 0 640 360').trim().split(/[\s,]+/).map(Number);
      fullViews.set(svg, values);
    }
    return fullViews.get(svg);
  }

  // Share of its full size that each label is drawn at. Never larger than the full map draws it.
  function labelScale(apparentZoom, pixelsPerUnit) {
    if (apparentZoom === 1) return 1;
    let scale = apparentZoom ** (LABEL_GROWTH - 1);
    if (pixelsPerUnit > 0) scale = Math.max(scale, LABEL_MIN_PX / (LABEL_FONT * pixelsPerUnit));
    return Math.min(1, scale);
  }

  function apply() {
    const expanded = wrap.classList.contains('map-expanded');
    const fill = expanded && portrait.matches;
    if (expanded) {
      inlineCamera ??= { zoom, cx, cy };
      usedPortrait ||= fill;
    } else if (inlineCamera) {
      if (usedPortrait) ({ zoom, cx, cy } = inlineCamera);
      inlineCamera = null;
      usedPortrait = false;
    }

    const svg = map.querySelector(':scope > svg');
    let apparentZoom = zoom;
    if (svg) {
      const [x, y, w, h] = fullView(svg);
      const box = svg.getBoundingClientRect();
      const fit = Math.min(box.width / w, box.height / h);
      const cover = Math.max(box.width / w, box.height / h);
      const pixelsPerUnit = (fill ? cover : fit) * zoom;
      // A portrait view sees the whole map height at 1x and a movable slice of its width.
      viewWidth = (fill && cover > 0 ? Math.min(1, box.width / (cover * w)) : 1) / zoom;
      viewHeight = (fill && cover > 0 ? Math.min(1, box.height / (cover * h)) : 1) / zoom;
      const halfWidth = viewWidth / 2;
      const halfHeight = viewHeight / 2;
      cx = Math.min(1 - halfWidth, Math.max(halfWidth, cx));
      cy = Math.min(1 - halfHeight, Math.max(halfHeight, cy));
      svg.setAttribute('viewBox', [x + (cx - halfWidth) * w, y + (cy - halfHeight) * h, viewWidth * w, viewHeight * h].join(' '));
      if (fill && fit > 0) apparentZoom = pixelsPerUnit / fit;
      // Each .map-label is drawn around 0 0, its territory anchor, so it shrinks in place.
      // An attribute, not CSS, so every browser scales it about that same point.
      const scale = `scale(${labelScale(apparentZoom, pixelsPerUnit).toFixed(3)})`;
      for (const label of svg.querySelectorAll('.map-label')) label.setAttribute('transform', scale);
    }

    wrap.classList.toggle('is-zoomed', fill || zoom > 1);
    wrap.classList.toggle('map-detail', apparentZoom >= 2);
    // aria-disabled, unlike disabled, keeps keyboard focus on the button.
    for (const button of controls.children) {
      if (button.dataset.camera === 'fullscreen') continue;
      const atCenter = cx === 0.5 && cy === 0.5;
      const off = button.dataset.camera === 'in' ? zoom >= MAX_ZOOM
        : zoom <= 1 && (button.dataset.camera === 'out' || atCenter);
      button.setAttribute('aria-disabled', String(off));
    }
  }

  function setZoom(next) {
    zoom = Math.min(MAX_ZOOM, Math.max(1, next));
    if (zoom < 1.01) zoom = 1;
    apply();
  }

  function act(action) {
    if (action === 'in') setZoom(zoom * STEP);
    else if (action === 'out') setZoom(zoom / STEP);
    else {
      cx = cy = 0.5;
      setZoom(1);
    }
  }

  controls.addEventListener('click', (e) => {
    const button = e.target.closest('[data-camera]');
    if (button && button.dataset.camera !== 'fullscreen') act(button.dataset.camera);
  });

  wrap.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === '+' || e.key === '=') act('in');
    else if (e.key === '-') act('out');
    else if (e.key === '0' || (e.key === 'Escape' && zoom > 1 && !wrap.classList.contains('map-expanded'))) act('reset');
    else if (ARROWS[e.key] && wrap.classList.contains('is-zoomed')) {
      cx += ARROWS[e.key][0] * PAN * viewWidth;
      cy += ARROWS[e.key][1] * PAN * viewHeight;
      apply();
    } else return;
    e.preventDefault();
  });

  map.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    dragged = false;
    if (wrap.classList.contains('is-zoomed') && e.button === 0) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moving: false };
  });

  // Listen on window: the pressed borough may be replaced in the middle of a drag.
  window.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    if (!(e.buttons & 1)) {
      endDrag(e);
      return;
    }
    if (!drag.moving) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_PX) return;
      drag.moving = dragged = true;
      // Captured only now, so that a plain tap still clicks the borough.
      map.setPointerCapture?.(e.pointerId);
      wrap.classList.add('is-dragging');
    }
    const svg = map.querySelector(':scope > svg');
    const box = svg?.getBoundingClientRect();
    if (!box?.width || !box.height) return;
    const [, , w, h] = fullView(svg);
    const pixelsPerUnit = Math.min(box.width / (w * viewWidth), box.height / (h * viewHeight));
    cx -= (e.clientX - drag.x) / (pixelsPerUnit * w);
    cy -= (e.clientY - drag.y) / (pixelsPerUnit * h);
    drag.x = e.clientX;
    drag.y = e.clientY;
    apply();
  });

  function endDrag(e) {
    if (drag?.id !== e.pointerId) return;
    drag = null;
    wrap.classList.remove('is-dragging');
  }
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  // Capture phase on the wrapper runs before the game's borough click handler.
  // Keyboard clicks (detail 0) are never the tail of a drag.
  wrap.addEventListener('click', (e) => {
    if (!dragged || !e.detail || controls.contains(e.target)) return;
    dragged = false;
    e.stopPropagation();
    e.preventDefault();
  }, true);

  // A rerender drops in a fresh full-map SVG; this restores the view before paint.
  new MutationObserver(apply).observe(map, { childList: true });
  // Label size depends on how large the map is drawn on screen.
  new ResizeObserver(() => apply()).observe(map);
  apply();
}
