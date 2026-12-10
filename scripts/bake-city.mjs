// Run: node scripts/bake-city.mjs
// With an existing Playwright install elsewhere, set PLAYWRIGHT_MODULE to its
// absolute package directory. Set PLAYWRIGHT_CHANNEL=chrome to use local Chrome
// instead of Playwright's installed Chromium. No dev server is required.
// Display these PNGs with image-rendering: pixelated when scaling above native size.
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { cityTerrain } from '../src/city-terrain.js';
import { cityBuildings } from '../src/city-buildings.js';
import { downtownFootprints } from '../src/downtown-footprints.js';
import { project } from '../src/geography.js';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = new URL('../src/art/', import.meta.url);

// Runs inside Chromium so decoding, rasterizing, and PNG encoding share one canvas.
async function renderLayer({ artwork, width, height }) {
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
  const histogram = new Map();
  const rgbAt = i => (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
  let transparent = false;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) {
      transparent = true;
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
  const limit = transparent ? 95 : 96;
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
      if (color) data.set(color, i);
      data[i + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  return canvas.toDataURL('image/png').split(',')[1];
}

const channel = process.env.PLAYWRIGHT_CHANNEL;
const browser = await chromium.launch(channel ? { channel } : {});
try {
  const page = await browser.newPage({ offline: true });
  const layers = [];
  for (const { name, width, height, overview } of [
    { name: 'overview', width: 480, height: 270, overview: true },
    { name: 'detail', width: 960, height: 540, overview: false },
  ]) {
    const footprints = overview ? '' : downtownFootprints(project);
    for (const [layer, artwork] of [
      ['terrain', cityTerrain(project, { overview })],
      ['buildings', footprints + cityBuildings(project, { overview })],
    ]) {
      const png = await page.evaluate(renderLayer, { artwork, width, height });
      layers.push({ filename: `${layer}-${name}.png`, png: Buffer.from(png, 'base64') });
    }
  }
  await mkdir(output, { recursive: true });
  for (const { filename, png } of layers) {
    await writeFile(new URL(filename, output), png);
    console.log(`src/art/${filename}`);
  }
} finally {
  await browser.close();
}
