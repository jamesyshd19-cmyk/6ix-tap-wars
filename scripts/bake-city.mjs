// Run: node scripts/bake-city.mjs
// With an existing Playwright install elsewhere, set PLAYWRIGHT_MODULE to its
// absolute package directory. Set PLAYWRIGHT_CHANNEL=chrome to use local Chrome
// instead of Playwright's installed Chromium. No dev server is required.
// Display these PNGs with image-rendering: pixelated when scaling above native size.
// Set BAKE_OUT to a directory to write scratch renders there instead of src/art/.
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { cityTerrain } from '../src/city-terrain.js';
import { cityBuildings } from '../src/city-buildings.js';
import { downtownFootprints } from '../src/downtown-footprints.js';
import { cellOutline, isWater } from '../src/border-lines.js';
import { GEO, project } from '../src/geography.js';
import { TEAMS } from '../src/copy.js';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = process.env.BAKE_OUT
  ? pathToFileURL(resolve(process.env.BAKE_OUT) + '/')
  : new URL('../src/art/', import.meta.url);

// Runs inside Chromium so decoding, rasterizing, and PNG encoding share one canvas.
async function renderLayer({ artwork, width, height, colorPath }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"
    viewBox="0 0 640 360" shape-rendering="crispEdges">${artwork}</svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  const image = new Image();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.imageSmoothingEnabled = false;
  try {
    image.src = url;
    await image.decode();
    context.drawImage(image, 0, 0);
  } finally {
    URL.revokeObjectURL(url);
  }

  const pixels = context.getImageData(0, 0, width, height);
  const { data } = pixels;
  // Preserve the six playable districts and water. Neighbouring land uses a
  // separate grayscale ramp derived from the same grid as territory hit testing.
  const mask = document.createElement('canvas');
  mask.width = width;
  mask.height = height;
  const maskContext = mask.getContext('2d');
  maskContext.scale(width / 640, height / 360);
  maskContext.fill(new Path2D(colorPath), 'evenodd');
  const colorMask = maskContext.getImageData(0, 0, width, height).data;
  const histogram = new Map();
  const grayRamp = new Set();
  const rgbAt = i => (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
  let transparent = false;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) {
      transparent = true;
      continue;
    }
    if (colorMask[i + 3] < 128) {
      const luminance = .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2];
      const gray = 15 * Math.round((12 + .84 * luminance) / 15);
      data[i] = data[i + 1] = data[i + 2] = gray;
      grayRamp.add(gray);
      continue;
    }
    const rgb = rgbAt(i);
    histogram.set(rgb, (histogram.get(rgb) ?? 0) + 1);
  }

  // Weighted median cut keeps frequently used shades while retaining distinct hues.
  // Each entry contains RGB channels, pixel count, and the original packed color.
  function colorBox(colors) {
    const minimum = [255, 255, 255];
    const maximum = [0, 0, 0];
    let population = 0;
    for (const color of colors) {
      for (let axis = 0; axis < 3; axis++) {
        minimum[axis] = Math.min(minimum[axis], color[axis]);
        maximum[axis] = Math.max(maximum[axis], color[axis]);
      }
      population += color[3];
    }
    const ranges = maximum.map((value, axis) => value - minimum[axis]);
    const range = Math.max(...ranges);
    return { colors, population, axis: ranges.indexOf(range), score: range * Math.sqrt(population) };
  }

  const colors = Array.from(histogram, ([rgb, count]) => [
    rgb >>> 16, (rgb >>> 8) & 255, rgb & 255, count, rgb,
  ]);
  // Transparent black takes one slot in the image's 96-color budget.
  const limit = 96 - Number(transparent) - grayRamp.size;
  const replacements = new Map();
  if (colors.length > limit) {
    const boxes = [colorBox(colors)];
    while (boxes.length < limit) {
      boxes.sort((a, b) => b.score - a.score);
      const { colors: group, axis, population } = boxes.shift();
      group.sort((a, b) => a[axis] - b[axis] || a[4] - b[4]);
      let middle = 1;
      let count = group[0][3];
      while (middle < group.length - 1 && count < population / 2) {
        count += group[middle][3];
        middle++;
      }
      boxes.push(colorBox(group.slice(0, middle)), colorBox(group.slice(middle)));
    }
    for (const { colors: group, population } of boxes) {
      const mean = [0, 1, 2].map(axis => Math.round(
        group.reduce((sum, color) => sum + color[axis] * color[3], 0) / population,
      ));
      for (const color of group) replacements.set(color[4], mean);
    }
  }

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) {
      data.fill(0, i, i + 4);
    } else {
      const color = replacements.get(rgbAt(i));
      if (colorMask[i + 3] >= 128 && color) data.set(color, i);
      data[i + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  return canvas.toDataURL('image/png').split(',')[1];
}

// Runs inside Chromium: the map-unit box of each curated landmark drawing.
function landmarkBoxes(artwork) {
  document.body.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"
    viewBox="0 0 640 360" style="position:absolute;left:0;top:0">${artwork}</svg>`;
  return [...document.querySelectorAll('.vignette, [data-vignette]')].map(element => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    return [left, top, right, bottom];
  });
}

// Borough name plates as map.js draws them at full size (the camera only ever shrinks them),
// including the two-letter owner badge underneath.
const NAMES = new Map(TEAMS.map(team => [team.id, team.name]));
const labelBoxes = GEO.map(({ id, cx, cy }) => {
  const x = id === 'etobicoke' ? cx - 14 : cx;
  const y = id === 'york' ? cy - 5 : cy;
  const half = Math.round(NAMES.get(id).length * 6.15 + 11) / 2;
  return [x - half, y - 6, x + half, y + 14];
});

// Real downtown footprints are kept only where they stand clearly apart from every landmark
// and label: a footprint with any corner inside a guarded zone is dropped, because
// downtownFootprints skips buildings that do not project. Zones are padded by GAP, plus the
// tallest extrusion (13 units, rising from ground below a zone) and the shadow cast down-right.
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

const channel = process.env.PLAYWRIGHT_CHANNEL;
const browser = await chromium.launch(channel ? { channel } : {});
try {
  const page = await browser.newPage({ offline: true });
  // Both zoom levels share one sparse set of curated landmarks, so zooming in sharpens the
  // same city instead of swapping in a wall of towers. Detail is drawn at twice the density.
  const landmarks = cityBuildings(project, { overview: true });
  const zones = [...await page.evaluate(landmarkBoxes, landmarks), ...labelBoxes];
  const footprints = downtownFootprints(clearOf(zones));
  const kept = (footprints.match(/stroke-width="\.14"/g) ?? []).length;
  console.log(`detail: ${kept} downtown footprints clear of ${zones.length} landmarks and labels`);
  const layers = [];
  const colorPath = cellOutline(label => isWater(label) || (label >= 1 && label <= GEO.length));
  for (const { name, width, height, overview } of [
    { name: 'overview', width: 480, height: 270, overview: true },
    { name: 'detail', width: 960, height: 540, overview: false },
  ]) {
    for (const [layer, artwork] of [
      ['terrain', cityTerrain(project, { overview })],
      ['buildings', (overview ? '' : footprints) + landmarks],
    ]) {
      const png = await page.evaluate(renderLayer, { artwork, width, height, colorPath });
      layers.push({ filename: `${layer}-${name}.png`, png: Buffer.from(png, 'base64') });
    }
  }
  await mkdir(output, { recursive: true });
  // Ambient waves use the same water cells as the baked shoreline.
  const waterMask = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" shape-rendering="crispEdges"><path fill="white" fill-rule="evenodd" d="${cellOutline(isWater)}"/></svg>\n`;
  await writeFile(new URL('lake-mask.svg', output), waterMask);
  for (const { filename, png } of layers) {
    await writeFile(new URL(filename, output), png);
    console.log(fileURLToPath(new URL(filename, output)));
  }
} finally {
  await browser.close();
}
