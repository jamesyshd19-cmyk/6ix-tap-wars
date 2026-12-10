// Run after bake-city: node scripts/bake-landmarks.mjs
// Records where each building sits in the baked buildings PNGs so falling-buildings.js can
// topple a defeated borough's buildings one by one. Nothing here changes the PNGs.
//
// For each building (overview vignette or downtown footprint) it writes, per zoom layer:
// the crop rectangle in map units, snapped to that layer's pixel grid and tightened to the
// opaque pixels the PNG actually holds inside the source shape + shadow box. It also records
// the original borough under the building's base, its ground patch, and a few of its own
// colours for the rubble. Output: src/art/falling-buildings.json.
//
// Uses the same Playwright setup as bake-city (PLAYWRIGHT_MODULE, PLAYWRIGHT_CHANNEL).
// Keep the artwork below in step with bake-city.mjs: the run fails if any opaque pixel in a
// PNG is left outside every recorded rectangle, which is how drift between the two shows up.
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { cityBuildings } from '../src/city-buildings.js';
import { downtownFootprints } from '../src/downtown-footprints.js';
import { landGrid } from '../src/border-lines.js';
import { GEO, project } from '../src/geography.js';
import { TEAMS } from '../src/copy.js';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const art = new URL('../src/art/', import.meta.url);
const output = new URL('falling-buildings.json', art);
const LAYERS = [
  { name: 'overview', width: 480, height: 270 },
  { name: 'detail', width: 960, height: 540 },
];
const STROKE = .5; // half of the thickest outline drawn around a building, rounded up

// --- Same artwork as bake-city.mjs ------------------------------------------------------
function landmarkBoxes(artwork) {
  document.body.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"
    viewBox="0 0 640 360" style="position:absolute;left:0;top:0">${artwork}</svg>`;
  return [...document.querySelectorAll('.vignette, [data-vignette]')].map(element => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    return [left, top, right, bottom];
  });
}
const NAMES = new Map(TEAMS.map(team => [team.id, team.name]));
const labelBoxes = GEO.map(({ id, cx, cy }) => {
  const x = id === 'etobicoke' ? cx - 14 : cx;
  const y = id === 'york' ? cy - 5 : cy;
  const half = Math.round(NAMES.get(id).length * 6.15 + 11) / 2;
  return [x - half, y - 6, x + half, y + 14];
});
const GAP = 4;
function clearOf(zones) {
  const guarded = zones.map(([left, top, right, bottom]) =>
    [left - GAP - 8, top - GAP - 4, right + GAP, bottom + GAP + 13]);
  return (lon, lat) => {
    const point = project(lon, lat);
    if (!point) return point;
    const [x, y] = point;
    return guarded.some(([left, top, right, bottom]) => x > left && x < right && y > top && y < bottom)
      ? null
      : point;
  };
}
// ----------------------------------------------------------------------------------------

// Runs inside Chromium: each vignette's drawn box, its base point and its ground patch.
function vignetteSites(artwork) {
  document.body.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"
    viewBox="0 0 640 360" style="position:absolute;left:0;top:0">${artwork}</svg>`;
  const ellipses = [...document.querySelectorAll('ellipse')].map(e => ({
    cx: +e.getAttribute('cx'), cy: +e.getAttribute('cy'), rx: +e.getAttribute('rx'), ry: +e.getAttribute('ry'),
  }));
  return [...document.querySelectorAll('.vignette, [data-vignette]')].map(element => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    const [, x, y] = element.getAttribute('transform').match(/translate\(([-\d.]+)[ ,]+([-\d.]+)\)/).map(Number);
    const ground = ellipses.find(e => Math.abs(e.cx - 1 - x) < .01 && Math.abs(e.cy - y) < .01) ?? null;
    return { name: element.dataset.vignette, box: [left, top, right, bottom], base: [x, y], ground };
  });
}

// Downtown footprints: the i-th roof polygon and the i-th shadow sub-path belong to the
// same building (both are emitted in one depth order). Ground = roof lowered by its height.
function footprintSites(svg) {
  const polygons = d => d.split('Z').filter(Boolean).map(part =>
    part.replace(/^M/, '').split('L').map(pair => pair.trim().split(/\s+/).map(Number)));
  const shadowPath = svg.match(/<path fill="#4a3c55" opacity="\.32" d="([^"]*)"/);
  if (!shadowPath) return [];
  const shadows = polygons(shadowPath[1]);
  const roofs = [...svg.matchAll(/stroke-width="\.14" d="([^"]*)"/g)].map(m => polygons(m[1])[0]);
  if (roofs.length !== shadows.length) throw new Error(`footprints: ${roofs.length} roofs but ${shadows.length} shadows`);
  return roofs.map((roof, i) => {
    const shadow = shadows[i];
    // shadow = ground + (.62h, .29h) and roof = ground - (0, h)
    const height = (shadow[0][0] - roof[0][0]) / .62;
    const ground = roof.map(([x, y]) => [x, y + height]);
    const all = [...roof, ...ground, ...shadow];
    const xs = all.map(p => p[0]), ys = all.map(p => p[1]);
    const base = [
      ground.reduce((s, p) => s + p[0], 0) / ground.length,
      Math.max(...ground.map(p => p[1])),
    ];
    return { name: 'footprint', box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], base, ground: null };
  });
}

// Original borough under a point: GEO index + 1 in the land grid, 0 for water, 7 outside.
const grid = landGrid();
const COLS = 960, CELL = 640 / COLS;
function boroughAt([x, y]) {
  // The base sits on the ground line; look just above it first, then around it.
  for (const [dx, dy] of [[0, -1], [0, 0], [-1, -1], [1, -1], [0, -2], [-2, -2], [2, -2], [0, -4]]) {
    const c = Math.floor((x + dx) / CELL), r = Math.floor((y + dy) / CELL);
    const label = grid[r * COLS + c];
    if (label >= 1 && label <= GEO.length) return GEO[label - 1].id;
  }
  return null;
}

// Runs inside Chromium: tighten each source box to the PNG's opaque pixels, sample ground
// and rubble colours, and count opaque pixels no recorded box covers.
async function measure({ png, width, height, sites }) {
  const image = new Image();
  image.src = 'data:image/png;base64,' + png;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, width, height);
  const k = width / 640;
  const opaque = (px, py) => data[(py * width + px) * 4 + 3] >= 128;
  const hex = i => '#' + [data[i], data[i + 1], data[i + 2]].map(v => v.toString(16).padStart(2, '0')).join('');
  const covered = new Uint8Array(width * height);

  const results = sites.map(({ box: [l, t, r, b], ground }) => {
    let x0 = Math.max(0, Math.floor(l * k)), y0 = Math.max(0, Math.floor(t * k));
    let x1 = Math.min(width, Math.ceil(r * k)), y1 = Math.min(height, Math.ceil(b * k));
    let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
    for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) {
      if (!opaque(px, py)) continue;
      minX = Math.min(minX, px); maxX = Math.max(maxX, px);
      minY = Math.min(minY, py); maxY = Math.max(maxY, py);
    }
    if (maxX < 0) return null;
    const crop = [minX, minY, maxX + 1 - minX, maxY + 1 - minY];
    const counts = new Map();
    let groundColor = null;
    if (ground) {
      // Just below the base on the patch's centre line, clear of the building.
      const gx = Math.round((ground.cx) * k), gy = Math.min(height - 1, Math.round((ground.cy + ground.ry * .6) * k));
      if (opaque(gx, gy)) groundColor = hex((gy * width + gx) * 4);
    }
    for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
      if (!opaque(px, py)) continue;
      covered[py * width + px] = 1;
      const color = hex((py * width + px) * 4);
      if (color !== groundColor) counts.set(color, (counts.get(color) ?? 0) + 1);
    }
    const palette = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([color]) => color);
    return { crop, groundColor, palette };
  });

  // Ground patches are not buildings; their pixels outside every crop are expected.
  for (const { ground } of sites) {
    if (!ground) continue;
    for (let py = Math.floor((ground.cy - ground.ry - 1) * k); py <= Math.ceil((ground.cy + ground.ry + 1) * k); py++) {
      for (let px = Math.floor((ground.cx - ground.rx - 1) * k); px <= Math.ceil((ground.cx + ground.rx + 1) * k); px++) {
        if (px >= 0 && py >= 0 && px < width && py < height) covered[py * width + px] = 1;
      }
    }
  }
  let stray = 0;
  const strays = [];
  for (let py = 0; py < height; py++) for (let px = 0; px < width; px++) {
    if (opaque(px, py) && !covered[py * width + px]) {
      stray++;
      if (strays.length < 8) strays.push([px, py]);
    }
  }
  return { results, stray, strays };
}

const channel = process.env.PLAYWRIGHT_CHANNEL;
const browser = await chromium.launch(channel ? { channel } : {});
try {
  const page = await browser.newPage({ offline: true });
  const landmarks = cityBuildings(project, { overview: true });
  const zones = [...await page.evaluate(landmarkBoxes, landmarks), ...labelBoxes];
  const footprints = downtownFootprints(clearOf(zones));
  const vignettes = await page.evaluate(vignetteSites, landmarks);
  console.log(`${footprintSites(footprints).length} downtown footprints, ${vignettes.length} vignettes`);
  const pad = ({ box: [l, t, r, b], ...site }) => ({ ...site, box: [l - STROKE, t - STROKE, r + STROKE, b + STROKE] });
  // Detail draws footprints under the vignettes; overview has vignettes only.
  const sources = {
    overview: vignettes.map(pad),
    detail: [...footprintSites(footprints).map(site => ({ ...pad(site), footprint: true })), ...vignettes.map(pad)],
  };

  const sites = new Map(); // key -> record shared across zoom layers
  const key = s => `${s.name}@${s.base.map(n => n.toFixed(2)).join(',')}`;
  let failed = false;
  const groundColor = {};
  for (const { name, width, height } of LAYERS) {
    const png = (await readFile(new URL(`buildings-${name}.png`, art))).toString('base64');
    const list = sources[name];
    const { results, stray, strays } = await page.evaluate(measure, { png, width, height, sites: list });
    const unit = 640 / width;
    list.forEach((source, i) => {
      const result = results[i];
      if (!result) return;
      const id = key(source);
      if (!sites.has(id)) {
        const borough = boroughAt(source.base);
        if (!borough) throw new Error(`${id}: base is not inside any playable borough`);
        sites.set(id, {
          name: source.name, borough,
          base: source.base.map(n => Math.round(n * 100) / 100),
        });
      }
      const site = sites.get(id);
      site[name] = result.crop.map(n => Math.round(n * unit * 1000) / 1000);
      if (source.ground) site.ground = [source.ground.cx, source.ground.cy, source.ground.rx, source.ground.ry];
      if (name === 'detail' || !site.palette) site.palette = result.palette;
    });
    // Every patch is one paint; a sample can land on a window or wall that reaches past the
    // base, so take the colour most samples agree on.
    const votes = new Map();
    for (const r of results) if (r?.groundColor) votes.set(r.groundColor, (votes.get(r.groundColor) ?? 0) + 1);
    if (votes.size) groundColor[name] = [...votes].sort((a, b) => b[1] - a[1])[0][0];
    console.log(`${name}: ${results.filter(Boolean).length} buildings, ${stray} opaque pixels outside every crop`);
    if (stray) {
      console.error(`  first strays (pixel x,y): ${strays.map(p => p.join(',')).join('  ')}`);
      failed = true;
    }
  }

  // Order as drawn: north first, so south buildings overlap the ones behind them.
  const ground = groundColor.detail ?? groundColor.overview;
  for (const site of sites.values()) if (site.ground) site.ground.push(ground);
  const list = [...sites.values()].sort((a, b) => a.base[1] - b.base[1] || a.base[0] - b.base[0]);
  // Crops that reach into a building of another borough would cut a standing building.
  for (const layer of ['overview', 'detail']) {
    const boxes = list.filter(s => s[layer]);
    for (const a of boxes) for (const b of boxes) {
      if (a === b || a.borough === b.borough) continue;
      const [ax, ay, aw, ah] = a[layer], [bx, by, bw, bh] = b[layer];
      if (ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by && a.base[1] <= b.base[1]) {
        console.warn(`  ${layer}: ${a.name} (${a.borough}) overlaps ${b.name} (${b.borough})`);
      }
    }
  }
  const counts = Object.fromEntries(GEO.map(({ id }) => [id, list.filter(s => s.borough === id).length]));
  console.log('buildings per borough:', counts);
  if (failed && !process.env.ALLOW_STRAYS) {
    throw new Error('the PNGs hold building pixels no crop covers; re-run bake-city or bring this script in step');
  }
  await writeFile(output, JSON.stringify({ layers: LAYERS, sites: list }) + '\n');
  console.log(fileURLToPath(output));
} finally {
  await browser.close();
}
