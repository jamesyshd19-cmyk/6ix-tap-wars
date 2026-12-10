// Ambient life on the water: one Toronto Island ferry crossing the inner harbour and
// three quiet ripple clusters out on Lake Ontario. All motion is CSS in city-motion.css.
// Insert cityMotion() inside the map's 640 × 360 SVG, above the terrain and below labels.
import { project } from './geography.js';

// Both ends of the crossing, and everywhere between them, keep the whole hull on water.
// The harbour is small at this scale, so the route has about one map unit to spare.
const ISLAND_END = project(-79.37861, 43.63002);
const CITY_END = project(-79.36729, 43.63365);
const RIPPLES = [
  project(-79.2869, 43.6191), // off the Eastern Gap
  project(-79.1913, 43.6636), // open lake below Scarborough
  project(-79.4276, 43.5882), // south-west of the islands
];
const lakeMask = new URL('./art/lake-mask.svg', import.meta.url).href;
const CYCLE_MS = 24000; // one return trip; the ripple periods divide into it

const rects = list => list.map(([fill, x, y, w, h]) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`).join('');

const INK = '#233b49';
const WHITE = '#fff7dd';
const RED = '#d9534f';
const FOAM = '#effaf0';

// Side view on the detail art's pixel grid (1.5 pixels per map unit). Island ferries
// are double-ended, with a wheelhouse at each end, so it never needs to turn around.
// 0 0 is amidships at the waterline.
const FERRY = rects([
  // funnel
  [INK, -2, -7, 4, 4], [RED, -1, -6, 2, 3],
  // wheelhouses
  [INK, -7, -6, 5, 3], [WHITE, -6, -5, 3, 2], [INK, -5, -5, 1, 1],
  [INK, 2, -6, 5, 3], [WHITE, 3, -5, 3, 2], [INK, 4, -5, 1, 1],
  // passenger deck and its windows
  [INK, -8, -4, 16, 4], [WHITE, -7, -3, 14, 3],
  ...[-6, -3, 0, 3, 5].map(x => ['#3f7f93', x, -2, 1, 1]),
  // hull with a red rubbing strake
  [INK, -9, 0, 18, 1], [RED, -8, 1, 16, 1], [INK, -7, 2, 14, 1],
]);

// Foam trailing off one end: side is -1 for west of the boat, 1 for east.
const wake = (side, name) => `<g class="cm-wake ${name}" transform="scale(${side} 1)">${rects([
  [FOAM, 8, 2, 3, 1], [FOAM, 12, 1, 2, 1], [FOAM, 11, 3, 2, 1],
])}</g>`;

// Three short broken wave crests, in map units.
const RIPPLE = rects([
  [FOAM, -7, -3, 4, 1], [FOAM, -3, -4, 3, 1], [FOAM, 0, -3, 3, 1],
  [FOAM, 2, 2, 3, 1], [FOAM, 5, 1, 3, 1], [FOAM, 8, 2, 2, 1],
  [FOAM, -10, 4, 3, 1], [FOAM, -7, 3, 2, 1],
]);

const at = ([x, y]) => `translate(${x.toFixed(2)} ${y.toFixed(2)})`;

export function cityMotion() {
  // The map SVG is replaced on every takeover. Timing from the wall clock lets the
  // new copy carry on where the old one was, so the ferry never jumps back to dock.
  const clock = -(Date.now() % CYCLE_MS) / 1000;
  const dx = (CITY_END[0] - ISLAND_END[0]).toFixed(2);
  const dy = (CITY_END[1] - ISLAND_END[1]).toFixed(2);
  const ripples = RIPPLES.map((point, i) =>
    `<g transform="${at(point)}"><g class="cm-ripple cm-ripple-${i + 1}">${RIPPLE}</g></g>`).join('');
  return `<g class="city-motion" aria-hidden="true" pointer-events="none" shape-rendering="crispEdges" style="--cm-clock:${clock}s;--cm-dx:${dx}px;--cm-dy:${dy}px">
    <defs>
      <mask id="cm-water-only" maskUnits="userSpaceOnUse" x="0" y="0" width="640" height="360"><image href="${lakeMask}" width="640" height="360"/></mask>
      <pattern id="cm-swell" width="83" height="31" patternUnits="userSpaceOnUse"><path fill="#def7ec" d="M4 9h5V8h6v1h4v1H4zm47 15h3v-1h5v1h4v1H51z"/></pattern>
      <pattern id="cm-glint" width="67" height="47" patternUnits="userSpaceOnUse"><path fill="#318da6" d="M23 22h4v-1h7v1h3v1H23z"/></pattern>
    </defs>
    <g mask="url(#cm-water-only)"><rect class="cm-swell" x="-90" y="-40" width="820" height="440" fill="url(#cm-swell)"/><rect class="cm-glint" x="-80" y="-50" width="800" height="460" fill="url(#cm-glint)"/></g>
    ${ripples}<g transform="${at(ISLAND_END)}"><g class="cm-ferry"><g transform="scale(.6667)">${wake(-1, 'cm-wake-west')}${wake(1, 'cm-wake-east')}${FERRY}</g></g></g></g>`;
}
