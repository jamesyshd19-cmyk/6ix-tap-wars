// One land/water grid for the whole map. The baked terrain, the borough paint and the
// border lines all come from it, so paint ends exactly where the shore begins.
//
// Each cell is one pixel of the detail art (960 × 540 over the 640 × 360 canvas).
// Borough cells are sampled from the City's former municipality polygons; land outside
// the city comes from the generalized coast below. Cleanup removes features too small
// to draw at that pixel size: harbour slips, dead-end piers, specks of land and tiny
// ponds. Channels between larger bodies of water, such as the harbour gaps, stay open.
import { GEO, project } from './geography.js';

const COLS = 960;
const ROWS = 540;
const CELL = 640 / COLS;

// Generalized WGS84 control points, west to east along the Lake Ontario shore.
// Only the parts outside the city are used; the city's own shoreline comes from GEO.
// Waterfront reference: https://trca.ca/conservation/watershed-management/lake-ontario-waterfront/
const coast = [
  [-80,43.35],[-79.73,43.47],[-79.64,43.543],[-79.585,43.567],[-79.545,43.581],
  [-79.536,43.584],[-79.52,43.589],[-79.511,43.586],[-79.509,43.593],
  [-79.494,43.598],[-79.489,43.613],[-79.479,43.618],[-79.474,43.613],
  [-79.471,43.619],[-79.469,43.617],[-79.466,43.63],[-79.459,43.636],
  [-79.447,43.638],[-79.431,43.634],[-79.42,43.631],[-79.418,43.627],
  [-79.406,43.631],[-79.398,43.634],[-79.395,43.633],[-79.391,43.636],
  [-79.381,43.638],[-79.375,43.64],[-79.366,43.643],[-79.359,43.644],
  [-79.357,43.639],[-79.345,43.636],[-79.348,43.629],[-79.343,43.628],
  [-79.35,43.622],[-79.346,43.62],[-79.352,43.616],[-79.344,43.617],
  [-79.327,43.632],[-79.322,43.643],[-79.312,43.651],[-79.308,43.658],
  [-79.299,43.661],[-79.293,43.668],[-79.28,43.671],[-79.266,43.679],
  [-79.249,43.688],[-79.233,43.701],[-79.225,43.704],[-79.22,43.705],
  [-79.219,43.711],[-79.203,43.72],[-79.193,43.735],[-79.169,43.747],
  [-79.148,43.756],[-79.14,43.762],[-79.123,43.772],[-79.108,43.784],
  [-79.079,43.805],[-79.061,43.809],[-79.045,43.812],[-78.8,43.847],
];

const WATER = 0;
const FOREIGN = 7; // land outside the city
const SPECK = 6; // smallest island or borough fragment kept, in cells
const POND = 16; // smallest enclosed water body kept, in cells (about 7 square canvas units)

const rings = path => path.split('M').filter(s => s.trim()).map(s =>
  s.replace(/Z/g, '').trim().split('L').map(p => p.trim().split(/\s+/).map(Number)));

// Even-odd scanline fill, sampling each cell at its centre. Polygons that share
// vertices on a border give each centre to exactly one side.
function paint(grid, polygon, value) {
  const rows = Array.from({ length: ROWS }, () => []);
  for (const ring of polygon) {
    for (let i = 0; i < ring.length; i++) {
      const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
      if (y1 === y2) continue;
      const lo = Math.max(0, Math.ceil(Math.min(y1, y2) / CELL - .5));
      const hi = Math.min(ROWS - 1, Math.ceil(Math.max(y1, y2) / CELL - .5) - 1);
      for (let r = lo; r <= hi; r++) {
        const y = (r + .5) * CELL;
        rows[r].push(x1 + (y - y1) * (x2 - x1) / (y2 - y1));
      }
    }
  }
  rows.forEach((xs, r) => {
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const from = Math.max(0, Math.ceil(xs[i] / CELL - .5));
      const to = Math.min(COLS, Math.ceil(xs[i + 1] / CELL - .5));
      for (let c = from; c < to; c++) if (grid[r * COLS + c] === WATER) grid[r * COLS + c] = value;
    }
  });
}

const neighbours = (i, visit) => {
  const c = i % COLS;
  if (c > 0) visit(i - 1);
  if (c < COLS - 1) visit(i + 1);
  if (i >= COLS) visit(i - COLS);
  if (i < COLS * (ROWS - 1)) visit(i + COLS);
};

// 4-connected components of cells that satisfy same(a, b).
function components(grid, include, same) {
  const seen = new Uint8Array(grid.length);
  const found = [];
  for (let start = 0; start < grid.length; start++) {
    if (seen[start] || !include(grid[start])) continue;
    const label = grid[start];
    const cells = [start];
    const join = n => {
      if (!seen[n] && include(grid[n]) && same(grid[n], label)) {
        seen[n] = 1;
        cells.push(n);
      }
    };
    seen[start] = 1;
    for (let k = 0; k < cells.length; k++) neighbours(cells[k], join);
    found.push(cells);
  }
  return found;
}

// The most common land label around a group of cells, or water.
function surrounding(grid, cells) {
  const inGroup = new Set(cells);
  const counts = new Map();
  for (const i of cells) neighbours(i, n => {
    if (!inGroup.has(n)) counts.set(grid[n], (counts.get(grid[n]) ?? 0) + 1);
  });
  let best = WATER, most = 0;
  for (const [label, count] of counts) if (label !== WATER && count > most) [best, most] = [label, count];
  return best;
}

// Morphological closing by a disc of the given radius in cells: joins land broken at a
// corner and fills slips, notches and ponds up to about twice that across. Where that would seal a channel between
// two large bodies of water, such as the Western and Eastern Gaps, the channel reopens.
function close(grid, radius) {
  const disc = [];
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
    if (dx * dx + dy * dy <= radius * radius + 1) disc.push([dx, dy]);
  }
  // Stamps the disc around every cell of value on the edge of mask, to dilate or erode it.
  const spread = (mask, value) => {
    const out = mask.slice();
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] !== value) continue;
      const c = i % COLS;
      if ((c === 0 || mask[i - 1] === value) && (c === COLS - 1 || mask[i + 1] === value) &&
        (i < COLS || mask[i - COLS] === value) && (i >= mask.length - COLS || mask[i + COLS] === value)) continue;
      for (const [dx, dy] of disc) {
        const j = i + dy * COLS + dx;
        if (c + dx >= 0 && c + dx < COLS && j >= 0 && j < mask.length) out[j] = value;
      }
    }
    return out;
  };
  const before = grid.map(v => (v === WATER ? 0 : 1));
  const closed = spread(spread(before, 1), 0);
  const filled = [];
  for (let i = 0; i < grid.length; i++) if (!before[i] && closed[i]) filled.push(i);
  const isFilled = new Uint8Array(grid.length);
  for (const i of filled) isFilled[i] = 1;

  const big = 40;
  const water = new Int32Array(grid.length).fill(-1);
  const sizes = [];
  for (const cells of components(closed, v => v === 0, () => true)) {
    for (const i of cells) water[i] = cells.length >= big ? sizes.length : -2;
    sizes.push(cells.length);
  }
  const plugs = components(isFilled, v => v === 1, () => true);
  for (const cells of plugs) {
    const sides = new Set();
    for (const i of cells) neighbours(i, n => { if (water[n] >= 0) sides.add(water[n]); });
    if (sides.size > 1) for (const i of cells) isFilled[i] = 0;
  }
  // Give each filled cell the land label most common around it, working inward.
  let pending = filled.filter(i => isFilled[i]);
  while (pending.length) {
    const next = [];
    const labels = pending.map(i => surrounding(grid, [i]));
    pending.forEach((i, k) => (labels[k] ? (grid[i] = labels[k]) : next.push(i)));
    if (next.length === pending.length) break;
    pending = next;
  }
}

function build() {
  const grid = new Uint8Array(COLS * ROWS);
  const boroughs = GEO.map(({ path }) => rings(path));
  boroughs.forEach((polygon, i) => paint(grid, polygon, i + 1));

  // Splice the generalized coast onto the city's shoreline at Etobicoke Creek and the Rouge,
  // the southernmost and easternmost points of the city outline.
  const outline = boroughs.flat(2);
  const west = outline.reduce((a, b) => (b[1] > a[1] ? b : a));
  const east = outline.reduce((a, b) => (b[0] > a[0] ? b : a));
  const shore = coast.map(([lon, lat]) => project(lon, lat));
  const beyond = [
    ...shore.filter(([x]) => x < west[0] - 1), west, east,
    ...shore.filter(([x]) => x > east[0] + 10),
  ];
  const far = [beyond.at(-1)[0], -10], start = [beyond[0][0], -10];
  paint(grid, [[...beyond, far, start]], FOREIGN);
  // Land north of that line counts only where it reaches the map edge; the rest is
  // harbour, lagoon or bay water enclosed by the city.
  for (const cells of components(grid, v => v === FOREIGN, () => true)) {
    if (!cells.some(i => i < COLS || i % COLS === 0 || i % COLS === COLS - 1)) {
      for (const i of cells) grid[i] = WATER;
    }
  }

  const land = v => v !== WATER;
  close(grid, 2);

  // Remove dead ends one cell wide: piers and jagged single-cell spurs.
  const queue = [];
  const queued = new Uint8Array(grid.length);
  for (let i = 0; i < grid.length; i++) {
    neighbours(i, n => { if (!queued[i] && land(grid[n]) !== land(grid[i])) { queued[i] = 1; queue.push(i); } });
  }
  while (queue.length) {
    const i = queue.pop();
    queued[i] = 0;
    let same = 0;
    neighbours(i, n => { if (land(grid[n]) === land(grid[i])) same++; });
    if (same > 1) continue;
    grid[i] = land(grid[i]) ? WATER : surrounding(grid, [i]) || FOREIGN;
    neighbours(i, n => { if (!queued[n]) { queued[n] = 1; queue.push(n); } });
  }

  // Drop specks of land and borough fragments, then fill small enclosed ponds.
  for (const cells of components(grid, land, (a, b) => a === b)) {
    if (cells.length < SPECK) {
      const label = surrounding(grid, cells);
      for (const i of cells) grid[i] = label;
    }
  }
  const water = components(grid, v => v === WATER, () => true);
  const lake = water.reduce((a, b) => (b.length > a.length ? b : a));
  for (const cells of water) {
    if (cells !== lake && cells.length < POND) {
      const label = surrounding(grid, cells) || FOREIGN;
      for (const i of cells) grid[i] = label;
    }
  }
  return grid;
}

let cached;
export const landGrid = () => (cached ??= build());

const at = n => +(n * CELL).toFixed(2);

// Closed outlines around every cell where inside(label) is true, for fill-rule evenodd.
export function cellOutline(inside, grid = landGrid()) {
  const W = COLS + 1;
  const out = new Uint8Array(W * (ROWS + 1)); // bit d: an edge leaves this corner heading d
  const step = [1, W, -1, -W]; // east, south, west, north
  const mask = new Uint8Array(COLS * ROWS);
  for (let i = 0; i < mask.length; i++) mask[i] = inside(grid[i]) ? 1 : 0;
  const yes = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && mask[r * COLS + c] === 1;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (!mask[r * COLS + c]) continue;
    const v = r * W + c;
    if (!yes(c, r - 1)) out[v] |= 1;
    if (!yes(c + 1, r)) out[v + 1] |= 2;
    if (!yes(c, r + 1)) out[v + W + 1] |= 4;
    if (!yes(c - 1, r)) out[v + W] |= 8;
  }
  let d = '';
  for (let s = 0; s < out.length; s++) {
    while (out[s]) {
      let v = s, dir = Math.log2(out[s] & -out[s]);
      d += `M${at(v % W)} ${at(Math.floor(v / W))}`;
      do {
        out[v] &= ~(1 << dir);
        let u = v + step[dir];
        while (out[u] & (1 << dir)) { out[u] &= ~(1 << dir); u += step[dir]; }
        v = u;
        d += dir % 2 ? `V${at(Math.floor(v / W))}` : `H${at(v % W)}`;
        // Turn right first so cells touching only at a corner stay separate.
        const right = (dir + 1) % 4, left = (dir + 3) % 4;
        dir = out[v] & (1 << right) ? right : out[v] & (1 << left) ? left : undefined;
      } while (dir !== undefined);
      d = d.replace(/[HV][\d.]+$/, '') + 'Z';
    }
  }
  return d;
}

// Open lines along every cell edge where between(a, b) holds for the cells on either side.
export function cellEdges(between, grid = landGrid()) {
  const W = COLS + 1;
  const links = new Uint8Array(W * (ROWS + 1));
  const step = [1, W, -1, -W];
  const link = (v, dir) => { links[v] |= 1 << dir; links[v + step[dir]] |= 1 << ((dir + 2) % 4); };
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const here = grid[r * COLS + c];
    if (c + 1 < COLS && between(here, grid[r * COLS + c + 1])) link(r * W + c + 1, 1);
    if (r + 1 < ROWS && between(here, grid[(r + 1) * COLS + c])) link((r + 1) * W + c, 0);
  }
  const degree = v => (links[v] & 1) + (links[v] >> 1 & 1) + (links[v] >> 2 & 1) + (links[v] >> 3);
  let d = '';
  const walk = s => {
    let v = s, dir = [0, 1, 2, 3].find(t => links[v] & (1 << t));
    d += `M${at(v % W)} ${at(Math.floor(v / W))}`;
    while (dir !== undefined) {
      do {
        links[v] &= ~(1 << dir);
        v += step[dir];
        links[v] &= ~(1 << ((dir + 2) % 4));
      } while (links[v] & (1 << dir));
      d += dir % 2 ? `V${at(Math.floor(v / W))}` : `H${at(v % W)}`;
      const right = (dir + 1) % 4, left = (dir + 3) % 4;
      dir = links[v] & (1 << right) ? right : links[v] & (1 << left) ? left : undefined;
    }
  };
  for (let v = 0; v < links.length; v++) if (links[v] && degree(v) % 2) while (links[v]) walk(v);
  for (let v = 0; v < links.length; v++) while (links[v]) walk(v);
  return d;
}

// Cells within radius of any cell matching from(label), restricted to cells matching on(label).
export function band(on, from, radius, grid = landGrid()) {
  const near = new Uint8Array(grid.length);
  const r = Math.ceil(radius);
  for (let i = 0; i < grid.length; i++) {
    if (!from(grid[i])) continue;
    const c0 = i % COLS, r0 = (i - c0) / COLS;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > radius * radius) continue;
      const c = c0 + dx, row = r0 + dy;
      if (c >= 0 && row >= 0 && c < COLS && row < ROWS) near[row * COLS + c] = 1;
    }
  }
  return grid.map((v, i) => (near[i] && on(v) ? 1 : 0));
}

const isCity = v => v > WATER && v < FOREIGN;
export const isLand = v => v !== WATER;
export const isWater = v => v === WATER;

// Paths for the live map, keyed by GEO id, plus the shared lines between them.
// Production builds inline this result (scripts/precompute-map.js), so the app can
// import only boroughLines from this file.
let lines;
export function boroughLines() {
  if (lines) return lines;
  const outlines = Object.fromEntries(GEO.map(({ id }, i) => [id, cellOutline(v => v === i + 1)]));
  const borders = cellEdges((a, b) => a !== b && a && b && a !== FOREIGN && b !== FOREIGN);
  const limits = cellEdges((a, b) => a !== b && (a === FOREIGN ? isCity(b) : b === FOREIGN && isCity(a)));
  return (lines = { outlines, borders, limits });
}
