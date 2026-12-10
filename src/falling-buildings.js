// Defeated boroughs lie in rubble. Each building that stands on an eliminated borough's
// original land is cut out of the baked buildings PNG (crop rectangles come from
// scripts/bake-landmarks.mjs) and left as a jagged broken stump at its own base, under a
// heap of chunks in its own colours. The standing layer is masked so the original never shows through.
//
// Only the latest loser's buildings fall, and only when the game says the defeat was just
// seen live (animateDefeat). Every other eliminated borough, a first load mid-break, a
// reconnect or a later re-render shows the same rubble without motion. All motion is one
// CSS animation per building, in falling-buildings.css; nothing runs per frame in JS.
import baked from './art/falling-buildings.json' with { type: 'json' };

const round = n => Math.round(n * 1000) / 1000;
// Small deterministic noise, so every client draws the same rubble.
const noise = (seed, i) => {
  const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

// A pile of the building's own colours heaped along its base, on the layer's pixel grid.
function debris(site, seed, unit, [x, , w]) {
  const colors = site.palette.length ? site.palette : ['#8f8584'];
  const spill = unit * 2;
  const columns = Math.max(4, Math.round((w + spill * 2) / unit));
  const peak = Math.min(5, Math.max(2.5, w * .2)); // map units
  let rects = '';
  for (let c = 0; c < columns; c++) {
    // Highest in the middle of the footprint, broken and spilling at the edges.
    const middle = 1 - Math.abs((c + .5) / columns * 2 - 1);
    const rows = Math.round(middle * middle * peak / unit + noise(seed, c) * 1.4);
    for (let r = 0; r < rows; r++) {
      if (r && noise(seed, c * 7 + r) < .18) continue;
      const fill = colors[Math.floor(noise(seed, c * 3 + r * 5) * colors.length)];
      rects += `<rect x="${round(x - spill + c * unit)}" y="${round(site.base[1] - (r + 1) * unit)}" width="${round(unit)}" height="${round(unit)}" fill="${fill}"/>`;
    }
  }
  return rects;
}

// Dust that bursts from the base as the building lands. Only drawn for a fresh fall.
function dust(site, seed, unit, [x, , w]) {
  let rects = '';
  for (let i = 0; i < 8; i++) {
    const px = x - unit * 2 + noise(seed + 9, i) * (w + unit * 4);
    const py = site.base[1] - unit * (1 + Math.floor(noise(seed + 4, i) * 5));
    rects += `<rect x="${round(px)}" y="${round(py)}" width="${round(unit * 2)}" height="${round(unit * 2)}"/>`;
  }
  return `<g class="fb-dust" fill="#efe4cc">${rects}</g>`;
}

// The broken top of the stump left standing at the base: uneven steps on the pixel grid.
function stumpOutline(seed, unit, [x, y, w, h], base) {
  const tall = Math.min(9, Math.max(3, h * .26));
  const step = unit * 2;
  const snap = v => Math.round(v / unit) * unit;
  let d = `M${round(x)} ${round(base + unit)}`;
  for (let px = x, i = 0; px < x + w; px += step, i++) {
    const top = round(Math.max(y, snap(base - tall * (.4 + noise(seed + 2, i) * .6))));
    d += `L${round(px)} ${top}L${round(Math.min(px + step, x + w))} ${top}`;
  }
  return d + `L${round(x + w)} ${round(base + unit)}Z`;
}

function ruin(site, index, layer, href, fresh, order) {
  const crop = site[layer.name];
  if (!crop) return { defs: '', svg: '' };
  const unit = 640 / layer.width;
  const [x, y, w, h] = crop;
  const [bx, by] = site.base;
  const view = `x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}"`;
  const seed = index + 1;
  const image = `<image class="pixel-layer" width="640" height="360" href="${href}"/>`;
  const clip = `fb-stump-${layer.name}-${index}`;
  // The ground patch the building stood on, redrawn where the crop removed it.
  const ground = site.ground
    ? `<svg ${view} overflow="hidden"><ellipse cx="${site.ground[0]}" cy="${site.ground[1]}" rx="${site.ground[2]}" ry="${site.ground[3]}" fill="${site.ground[4]}"/></svg>`
    : '';
  const stump = `<g clip-path="url(#${clip})"><svg ${view} overflow="hidden">${image}</svg></g>`;
  let body = '';
  let style = '';
  if (fresh) {
    // Alternate the direction each building leans before it gives way.
    const tilt = (noise(seed, 99) < .5 ? -1 : 1) * (6 + Math.round(noise(seed, 98) * 6));
    style = ` style="--fb-delay:${order * 160 + Math.round(noise(seed, 97) * 120)}ms;--fb-tilt:${tilt}deg"`;
    body = `<g transform="translate(${bx} ${by})"><g class="fb-body"><g transform="translate(${-bx} ${-by})">`
      + `<svg ${view} overflow="hidden">${image}</svg></g></g></g>`;
  }
  return {
    defs: `<clipPath id="${clip}" clipPathUnits="userSpaceOnUse"><path d="${stumpOutline(seed, unit, crop, by)}"/></clipPath>`,
    svg: `<g class="fb-site fb-${layer.name}${fresh ? ' fb-fresh' : ''}" data-fallen="${site.borough}"${style}>`
      + `${ground}<g class="fb-rubble">${stump}<g class="fb-debris">${debris(site, seed, unit, crop)}</g></g>`
      + `${body}${fresh ? dust(site, seed, unit, crop) : ''}</g>`,
  };
}

/**
 * fallen: original borough ids that have been eliminated. fresh: the borough whose
 * buildings should topple now (only when the game says the defeat was just seen), or null.
 * hrefs: { overview, detail } URLs of the baked buildings PNGs.
 * Returns { masks, defs, layer }: masks.overview / masks.detail are attributes for the
 * standing <image> of each zoom layer, defs holds the masks, layer goes above the
 * buildings. All empty when nothing has fallen.
 */
export function fallenBuildings(fallen, fresh, hrefs) {
  const sites = baked.sites.map((site, index) => ({ site, index })).filter(({ site }) => fallen.has(site.borough));
  if (!sites.length) return { masks: { overview: '', detail: '' }, defs: '', layer: '' };
  let defs = '';
  const masks = {};
  let layer = '';
  for (const zoom of baked.layers) {
    const holes = sites.map(({ site }) => site[zoom.name]).filter(Boolean)
      .map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h${-w}z`).join('');
    const id = `fb-standing-${zoom.name}`;
    defs += `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="640" height="360"><rect width="640" height="360" fill="#fff"/><path fill="#000" d="${holes}"/></mask>`;
    masks[zoom.name] = ` mask="url(#${id})"`;
    let order = 0;
    // West to east, so the fresh collapse rolls across the borough instead of all at once.
    const sequence = new Map(sites.filter(({ site }) => site.borough === fresh)
      .sort((a, b) => a.site.base[0] - b.site.base[0]).map(({ index }) => [index, order++]));
    for (const { site, index } of sites) {
      const piece = ruin(site, index, zoom, hrefs[zoom.name], sequence.has(index), sequence.get(index));
      defs += piece.defs;
      layer += piece.svg;
    }
  }
  return { masks, defs, layer: `<g class="fallen-buildings" aria-hidden="true" pointer-events="none">${layer}</g>` };
}
