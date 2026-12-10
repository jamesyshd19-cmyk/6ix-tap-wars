// Pixel-art buildings for the 640×360 north-up Toronto map.
// Every building is a ground footprint (u = east, v = north) extruded upward (z)
// and drawn in an oblique view that shows its roof, south front and east side.
// Anchors are real coordinates; downtown landmarks are nudged a few pixels apart
// because at this scale they would otherwise sit on top of one another.

const INK = '#3a2434';
const SKEW = .5;  // screen x per unit north
const RISE = .6;  // screen y per unit north
const LIT = '#ffe39a';
const GLASS = '#5b8fa8';

const num = n => Math.round(n * 10) / 10;
const at = (u, v, z = 0) => [num(u + v * SKEW), num(-v * RISE - z)];
const line = points => 'M' + points.map(p => at(...p).join(' ')).join(' ').replace(/ -/g, '-');
const face = (points, fill, extra = '') => `<path fill="${fill}"${extra} d="${line(points)}Z"/>`;
const detail = (d, fill) => d ? `<path fill="${fill}" stroke="none" d="${d}"/>` : '';
const stroke = (d, color, width = .7) => d ? `<path fill="none" stroke="${color}" stroke-width="${width}" d="${d}"/>` : '';
const box = (u, v, w, d) => [[u, v], [u + w, v], [u + w, v + d], [u, v + d]];
const ring = (u, v, r, sides = 16, depth = r) => Array.from({ length: sides }, (_, i) => {
  const a = i / sides * Math.PI * 2;
  return [u + Math.cos(a) * r, v + Math.sin(a) * depth];
});

// A rectangle lying on a wall: t runs along the edge a→b (0–1), z is height.
function panel(a, b, t0, t1, z0, z1) {
  const p = (t, z) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z];
  return line([p(t0, z0), p(t1, z0), p(t1, z1), p(t0, z1)]) + 'Z';
}

// Extrude a counter-clockwise footprint. Only walls facing the camera are drawn,
// farthest first, so curved and concave footprints overlap correctly.
function extrude(foot, z, height, { front, side, light = front, roof, windows, glass = GLASS, brick, bands }) {
  const walls = foot.map((a, i) => {
    const b = foot[(i + 1) % foot.length];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nu = (b[1] - a[1]) / length;
    const nv = (a[0] - b[0]) / length;
    return { a, b, length, nu, seen: nu * SKEW - nv, depth: (a[0] + b[0]) * SKEW / 2 - (a[1] + b[1]) / 2 };
  }).filter(w => w.seen > .01).sort((p, q) => p.depth - q.depth);

  const body = walls.map(({ a, b, length, nu }) => {
    const color = nu > .55 ? side : nu < -.35 ? light : front;
    let svg = face([[...a, z], [...b, z], [...b, z + height], [...a, z + height]], color);
    if (brick) {
      let courses = '';
      for (let h = 2.5; h < height - 1; h += 2.5) courses += line([[...a, z + h], [...b, z + h]]);
      svg += stroke(courses, brick, .5);
    }
    if (bands) {
      let floors = '';
      for (let h = 3; h < height - 1; h += 4) floors += panel(a, b, 0, 1, z + h, z + h + 1.3);
      svg += detail(floors, bands);
    }
    if (windows) {
      const { gap = 4, floor = 5, w = 2, h = 2.4, lit = 3 } = windows;
      const columns = Math.max(length >= w + 1 ? 1 : 0, Math.floor(length / gap));
      let dark = '', warm = '', n = 0;
      for (let c = 0; c < columns; c++) {
        const mid = (c + .5) / columns, half = w / length / 2;
        for (let y = 2; y + h < height; y += floor) {
          const pane = panel(a, b, mid - half, mid + half, z + y, z + y + h);
          if ((n++ * 7 + c) % lit === 0) warm += pane; else dark += pane;
        }
      }
      svg += detail(dark, glass) + detail(warm, LIT);
    }
    return svg;
  }).join('');
  return body + (roof ? face(foot.map(p => [...p, z + height]), roof) : '');
}

// Flat-roofed block with a raised parapet edge and optional rooftop plant.
function block(w, d, h, style, { u = 0, v = 0, z = 0, plant = true } = {}) {
  let svg = extrude(box(u, v, w, d), z, h, style);
  svg += face(box(u + 1.2, v + 1.2, w - 2.4, d - 2.4).map(p => [...p, z + h]), style.deck || style.side, ' stroke="none"');
  if (plant) svg += extrude(box(u + w * .25, v + d * .35, w * .4, d * .35), z + h, 2.5,
    { front: '#d9cbb4', side: '#a8978a', roof: '#efe3cc' });
  return svg;
}

const chimney = (u, v, z) => extrude(box(u, v, 2, 2), z, 4, { front: '#a64d3c', side: '#7a352f', roof: '#4a2e34' });

// Window with a pale frame on the south face (plane v).
function pane(u, z, w = 2.4, h = 2.8, v = 0, fill = LIT) {
  return face([[u - .6, v, z - .6], [u + w + .6, v, z - .6], [u + w + .6, v, z + h + .6], [u - .6, v, z + h + .6]], '#fff1d2', ' stroke="none"')
    + face([[u, v, z], [u + w, v, z], [u + w, v, z + h], [u, v, z + h]], fill, ' stroke="none"');
}
const door = (u, v = 0, fill = '#5a3329', h = 4.5) =>
  face([[u, v, 0], [u + 2.6, v, 0], [u + 2.6, v, h], [u, v, h]], fill);

// Gable facing the street: the shape of Toronto's old brick houses.
function frontGable(w, d, h, r, c) {
  const m = w / 2;
  return extrude(box(0, 0, w, d), 0, h, { front: c.front, side: c.side, brick: c.mortar, windows: { gap: 4.5, floor: 5, w: 1.6, h: 2.2, lit: 4 } })
    + face([[0, 0, h], [w, 0, h], [m, 0, h + r]], c.front)
    + face([[-1, -1, h - .5], [m, -1, h + r + .8], [m, d, h + r + .8], [-1, d, h - .5]], c.roofLit)
    + face([[m, -1, h + r + .8], [w + 1, -1, h - .5], [w + 1, d, h - .5], [m, d, h + r + .8]], c.roof)
    + stroke(line([[-1, -1, h - .5], [m, -1, h + r + .8], [w + 1, -1, h - .5]]), '#fff1d2', 1);
}

// Ridge running east–west.
function sideGable(w, d, h, r, c, inset = 0) {
  const m = d / 2;
  return extrude(box(0, 0, w, d), 0, h, { front: c.front, side: c.side, brick: c.mortar })
    + face([[w, 0, h], [w, d, h], [w - inset, m, h + r]], inset ? c.roof : c.side)
    + face([[-1, -1, h], [w + 1, -1, h], [w - inset + (inset ? 0 : 1), m, h + r], [inset - (inset ? 0 : 1), m, h + r]], c.roofLit)
    + stroke(line([[inset, m, h + r], [w - inset, m, h + r]]), '#fff1d2', .6);
}

const redBrick = { front: '#c4604a', side: '#8f3d38', mortar: '#e39a77', roof: '#4d5270', roofLit: '#6b7192' };
const buffBrick = { front: '#e8bd72', side: '#b4854f', mortar: '#f8dca4', roof: '#a8443c', roofLit: '#d0624a' };
const roseBrick = { front: '#d98068', side: '#a3544b', mortar: '#efab8c', roof: '#3f6d62', roofLit: '#5c9680' };

function victorian(c) {
  return frontGable(11, 9, 11, 7, c)
    + extrude(box(.8, -2, 5.2, 2), 0, 7, { front: c.front, side: c.side, roof: c.roofLit })
    + pane(2.2, 2.2, 2.4, 3, -2) + door(7.4) + pane(4.3, 11.5, 2.4, 2.6) + chimney(8.5, 5, 13);
}
function rowHouses() {
  return [redBrick, buffBrick, roseBrick].map((c, i) =>
    `<g transform="translate(${i * 8} 0)">${frontGable(8, 8, 9, 5, c)}${door(4.4, 0, '#3f4a60', 4)}${pane(1.4, 1.8, 1.8, 2.4)}${pane(2.8, 9, 2.2, 2)}</g>`).join('');
}
function bungalow(c) {
  return sideGable(14, 10, 6, 5, c, 4) + chimney(9.5, 4.5, 8)
    + pane(2, 2) + pane(10, 2) + door(6, 0, '#6a3d30', 4.2);
}
function suburban(c) {
  return sideGable(11, 9, 10, 5, c) + chimney(2, 4.5, 12)
    + pane(1.6, 6) + pane(7, 6) + pane(1.6, 1.6) + door(6.8)
    + `<g transform="translate(12 0)">${sideGable(7, 7, 5, 3, c)}${face([[1, 0, 0], [6, 0, 0], [6, 0, 3.8], [1, 0, 3.8]], '#f1dfbd')}</g>`;
}
function tudor() {
  const c = { front: '#f3dfb4', side: '#c9ae86', roof: '#6d3f36', roofLit: '#8e5443' };
  return frontGable(13, 9, 9, 8, c)
    + stroke(line([[0, 0, 5], [13, 0, 5]]) + line([[0, 0, 9], [13, 0, 9]]) + line([[3, 0, 9], [6.5, 0, 15], [10, 0, 9]]) + line([[6.5, 0, 5], [6.5, 0, 9]]), '#6d3f36', 1)
    + pane(1.8, 1.4) + door(8.6, 0, '#7a3a2c') + pane(2.4, 5.8, 2, 2.2) + pane(8.6, 5.8, 2, 2.2) + chimney(10, 5, 13);
}
function shops() {
  const awning = (u, w, color) => face([[u, 0, 6], [u + w, 0, 6], [u + w, -3, 4], [u, -3, 4]], color);
  return block(11, 9, 13, { ...redBrick, brick: redBrick.mortar, roof: '#e6c99c', deck: '#9a7763', windows: { gap: 4, floor: 5 } }, { plant: false })
    + block(10, 9, 10, { front: '#efd093', side: '#bb955f', roof: '#f7e4bd', deck: '#8d7566', windows: { gap: 4.5, floor: 5 } }, { u: 11 })
    + awning(.5, 10, '#3f8f7d') + awning(11.5, 9, '#e2654f');
}
function walkup() {
  return block(17, 10, 17, { front: '#b95a45', side: '#833a34', brick: '#d98a69', roof: '#f0d6a8', deck: '#8b6c62', windows: { gap: 4.2, floor: 5, w: 2.2, h: 2.8 } })
    + door(7, 0, '#f0d6a8', 4);
}
function slab(front, side, trim) {
  return block(19, 8, 25, { front, side, roof: '#f6e8ca', deck: '#a49086', bands: trim, windows: { gap: 3.8, floor: 4, w: 1.8, h: 2, lit: 5 } });
}
function condo(front, side, glass, h) {
  return block(12, 10, 5, { front: '#e7cfa6', side: '#b39878', roof: '#f6e2bb', deck: '#a58d78', windows: { gap: 3, floor: 4 } }, { plant: false })
    + block(9, 7, h, { front, side, glass, roof: '#f3ead6', windows: { gap: 3, floor: 3.5, w: 2, h: 1.8, lit: 5 } }, { u: 1.5, v: 1.5, z: 5 });
}
function office(w, d, h, front, side, glass, cap = '#f4ead2') {
  return block(w, d, h, { front, side, glass, roof: cap, deck: side, windows: { gap: 3, floor: 3.6, w: 1.8, h: 2.1, lit: 6 } });
}
function warehouse() {
  const style = { front: '#a94f3d', side: '#74332f', brick: '#c9785a', roof: '#59607a', windows: { gap: 4.5, floor: 5, w: 2.2, h: 2.8, lit: 4 } };
  return extrude(box(0, 0, 22, 9), 0, 10, style)
    + [0, 7.4, 14.8].map(u => `<g transform="translate(${u} -10)">${sideGable(7.2, 9, 0, 4, { ...redBrick, roof: '#4d5270', roofLit: '#7a819f' })}</g>`).join('')
    + extrude(box(23, 3, 3, 3), 0, 24, { front: '#c4604a', side: '#8f3d38', brick: '#e39a77', roof: '#3a2434' });
}

function cityHall() {
  // Two curved towers cupping the saucer-shaped council chamber.
  const arc = (from, to) => {
    const point = (r, i) => {
      const a = (from + (to - from) * i / 7) * Math.PI / 180;
      return [Math.cos(a) * r, Math.sin(a) * r * .9];
    };
    return [...Array.from({ length: 8 }, (_, i) => point(18, i)), ...Array.from({ length: 8 }, (_, i) => point(12.5, 7 - i))];
  };
  const tower = (foot, h) => extrude(foot, 6, h, { front: '#eee0c2', side: '#bca98f', light: '#fff0d0', roof: '#fff6df', bands: '#52788e' });
  return extrude(box(-23, -15, 46, 31), 0, 6, { front: '#d8c3a0', side: '#a58e76', roof: '#ead8b4', windows: { gap: 4, floor: 5, w: 2.4, h: 2.4 } })
    + tower(arc(35, 150), 37) // north-east, the taller one
    + tower(arc(150, 235), 28) // west
    + extrude(ring(1, 0, 3.5, 10), 6, 5, { front: '#c9b595', side: '#98836f' })
    + extrude(ring(1, 0, 8.5), 11, 3, { front: '#f4ead2', side: '#b9aa94', roof: '#fff8e4', windows: { gap: 2, floor: 3, w: 1, h: 1, lit: 2 } })
    + extrude(ring(1, 0, 4.5, 12), 14, 1.5, { front: '#d7ccb6', side: '#a79a88', roof: '#e9dfc8' });
}

function rogersCentre() {
  let svg = extrude(ring(0, 0, 18, 20, 14), 0, 9, { front: '#d8c6a6', side: '#a28c77', light: '#ecdcbc', roof: '#b7aaa0', windows: { gap: 3.6, floor: 5, w: 2, h: 3.4, lit: 2 } });
  // The retractable roof: stacked, shrinking rings make the dome.
  const dome = [[17, 13.2, 9, '#c9d3d6'], [15.6, 12, 11, '#d9e1e1'], [13, 10, 13, '#e8eeea'], [9.5, 7.4, 15, '#f5f7ef'], [5, 4, 16, '#fffdf2']]
    .map(([r, depth, z, fill]) => extrude(ring(0, 0, r, 20, depth), z, 1.6, { front: fill, side: '#b9c6ca', roof: fill })).join('');
  svg += `<g stroke="#8199a5" stroke-width=".4">${dome}</g>`;
  return svg + stroke(line([[-15, 0, 11], [-9, 0, 15], [0, 0, 17.6], [9, 0, 15], [15, 0, 11]])
    + line([[-8, -9, 11], [-5, -5, 15], [0, 0, 17.6]]) + line([[8, -9, 11], [5, -5, 15], [0, 0, 17.6]]), '#7f98a6', .8);
}

function cnTower() {
  const lit = '#f2dfb8', shade = '#b2987e';
  const poly = (d, fill) => `<path fill="${fill}" d="${d}"/>`;
  const pod = (y, rx, h, fill, under) => poly(`M${-rx} ${y}v${h}l3 3h${rx * 2 - 6}l3-3v${-h}z`, under)
    + poly(`M${-rx} ${y}l3-3h${rx * 2 - 6}l3 3-3 2h${6 - rx * 2}z`, fill);
  return extrude(ring(0, 0, 10, 6, 7), 0, 5, { front: '#d9c3a0', side: '#9d8570', roof: '#ecdab6', windows: { gap: 3, floor: 4 } })
    // tapering tripod shaft
    + poly('M-8-4L-3-24-2-70H0V-4Z', lit) + poly('M8-4L3-24 2-70H0V-4Z', shade) + poly('M-1-5L0-62 1.5-5Z', '#856d62')
    // main pod: red band, lit windows, white radome
    + pod(-69, 9, 5, '#fff3d6', '#c9503f')
    + `<path fill="#3d5d78" stroke="none" d="M-8-68h16v3H-8z"/><path fill="${LIT}" stroke="none" d="M-7-68h2v2h-2zm4 0h2v2h-2zm4 0h2v2H1zm4 0h2v2H5z"/>`
    + pod(-75, 7, 3, '#fffaf0', '#e6dccb')
    // upper shaft, SkyPod and antenna
    + poly('M-2-77l.6-13H0v13z', lit) + poly('M2-77l-.6-13H0v13z', shade)
    + pod(-91, 4, 2, '#fff3d6', '#8f7d75')
    + poly('M-1-93h2v-9h-2z', '#e8e1d4') + poly('M-1-102h2v-4h-2zm0-8h2v-3h-2z', '#d4483b') + poly('M-.6-106h1.2v-4H-.6zm.1-7h1v-5h-1z', '#e8e1d4');
}

function casaLoma() {
  const stone = { front: '#d6bd94', side: '#a38a6d', brick: '#ecd7b0', roof: '#b84f40', windows: { gap: 4, floor: 5, w: 1.6, h: 2.6 } };
  const turret = (u, h) => {
    const m = u + .5;
    return extrude(ring(u, 0, 4, 8), 0, h, stone)
      + face([[m - 5, -1, h], [m + 4, -1, h], [m, 0, h + 10]], '#c9503f') + face([[m + 4, -1, h], [m + 3, 3, h], [m, 0, h + 10]], '#8f3431');
  };
  return `<g transform="translate(2 -1)">${sideGable(18, 9, 11, 6, { front: stone.front, side: stone.side, mortar: stone.brick, roof: '#8f3431', roofLit: '#c9503f' })}${pane(4, 3)}${door(9)}${pane(14, 3)}</g>`
    + turret(0, 17) + turret(22, 14);
}

// [id, art, footprint width, footprint height] — the last two reserve map space.
const art = {
  vr: [victorian(redBrick), 15, 15], vb: [victorian(buffBrick), 15, 15], vg: [victorian(roseBrick), 15, 15],
  row: [rowHouses(), 28, 13],
  br: [bungalow(redBrick), 19, 11], bb: [bungalow(buffBrick), 19, 11], bg: [bungalow(roseBrick), 19, 11],
  sa: [suburban({ front: '#f1d9a9', side: '#bf9f77', roof: '#a8443c', roofLit: '#d0624a' }), 23, 13],
  sb: [suburban({ front: '#a9c7c0', side: '#759691', roof: '#5b4350', roofLit: '#7e5d68' }), 23, 13],
  tu: [tudor(), 17, 15],
  shop: [shops(), 25, 15], walk: [walkup(), 22, 20],
  slabA: [slab('#ead5ae', '#b59b7c', '#c26b50'), 23, 25], slabB: [slab('#d99472', '#a56352', '#f3dcb4'), 23, 25],
  condoA: [condo('#8fc3cb', '#568896', '#386579', 25), 17, 25], condoB: [condo('#e6d3b4', '#aa9783', '#527f97', 32), 17, 30],
  condoC: [condo('#c9765d', '#914b43', '#4d6e86', 19), 17, 20],
  mill: [warehouse(), 31, 17],
  // Financial District: white First Canadian Place, black TD Centre, red Scotia
  // Plaza, gold Royal Bank Plaza and silver Commerce Court.
  fcp: [office(11, 9, 57, '#f6efdc', '#bbb3a8', '#5d7f92'), 15, 30],
  tdA: [office(12, 7, 45, '#4a4652', '#2c2937', '#8f8a86', '#6d6873'), 16, 28],
  tdB: [office(11, 6, 31, '#4a4652', '#2c2937', '#8f8a86', '#6d6873'), 14, 22],
  scotia: [office(10, 9, 49, '#c9604f', '#8e3a3a', '#4b5870') + extrude(box(2.5, 2, 5, 5), 49, 5, { front: '#c9604f', side: '#8e3a3a', roof: '#e79279' }), 15, 28],
  rbc: [office(11, 9, 33, '#eab64e', '#b27c36', '#8a5d34', '#ffdf8a'), 15, 25],
  cc: [office(9, 8, 40, '#a9cbd6', '#6b93a6', '#40657d') + stroke(line([[4.5, 4, 40], [4.5, 4, 49]]), '#fff1d2', 1.2), 13, 24],
  hall: [cityHall(), 50, 38], dome: [rogersCentre(), 42, 28], cn: [cnTower(), 18, 20], loma: [casaLoma(), 32, 22],
};

// Low-rise art is drawn a size down so streets and neighbourhoods have room.
const scales = { vr: .72, vb: .72, vg: .72, row: .72, br: .72, bb: .72, bg: .72, sa: .72, sb: .72, tu: .72, shop: .72, walk: .78, hall: .8, loma: .8, mill: .85 };
for (const [id, k] of Object.entries(scales)) {
  const [svg, w, h] = art[id];
  art[id] = [`<g transform="scale(${k})">${svg}</g>`, Math.round(w * k), Math.round(h * k)];
}

// [art, lon, lat, dx, dy] — landmarks and centres, always drawn.
const landmarks = [
  ['cn', -79.3871, 43.6426, 0, 0],
  ['dome', -79.3894, 43.6414, -29, 3],
  ['hall', -79.3839, 43.6535, -29, -7],
  ['loma', -79.4094, 43.6780, -20, -14],
  // Financial District
  ['tdB', -79.3815, 43.6470, 7, -13], ['fcp', -79.3815, 43.6488, 19, -13], ['cc', -79.3790, 43.6485, 31, -13],
  ['tdA', -79.3815, 43.6465, 9, -1], ['scotia', -79.3795, 43.6490, 25, -2], ['rbc', -79.3795, 43.6460, 37, 1],
  // Distillery District
  ['mill', -79.3596, 43.6503, 29, 1],
  // North York Centre, up Yonge from Sheppard to Finch
  ['condoB', -79.4150, 43.7800, -14, -2], ['condoA', -79.4140, 43.7765, 4, -1],
  ['slabA', -79.4130, 43.7690, -23, 2], ['condoB', -79.4125, 43.7675, 1, 6],
  ['condoC', -79.4110, 43.7615, -12, 11], ['condoA', -79.4100, 43.7610, 8, 13],
  // Yonge and Eglinton
  ['condoA', -79.3990, 43.7065, -10, 0], ['condoC', -79.3975, 43.7060, 5, 5],
  // Scarborough City Centre
  ['condoA', -79.2600, 43.7755, -15, 0], ['slabA', -79.2560, 43.7740, 0, 5], ['condoC', -79.2520, 43.7765, 19, -1],
  // Humber Bay shore and Etobicoke centre
  ['condoA', -79.4810, 43.6260, -9, 3],
  ['condoC', -79.5290, 43.6460, -7, 3],
  // Tower-in-the-park apartments
  ['slabB', -79.5180, 43.7570, 0, 0], ['slabA', -79.5070, 43.7530, 7, 5],
  ['slabB', -79.3450, 43.7060, 0, 0], ['slabA', -79.5850, 43.7390, 5, 0],
];

// Neighbourhoods: [lon, lat, house types], laid out as staggered little blocks.
const clusters = [
  // Etobicoke
  [-79.5720, 43.7200, ['sa', 'br', 'sb', 'bb']], [-79.5630, 43.6670, ['sb', 'bg', 'sa']],
  [-79.5140, 43.6640, ['tu', 'vb', 'tu']], [-79.5230, 43.6180, ['br', 'bg', 'walk']],
  [-79.5530, 43.6970, ['bb', 'sa', 'br']],
  // York
  [-79.4950, 43.6880, ['vr', 'bb', 'walk']], [-79.4520, 43.6870, ['br', 'vg', 'bg', 'vb']],
  // North York
  [-79.4650, 43.7430, ['bg', 'br', 'sa', 'bb']], [-79.5450, 43.7380, ['sb', 'br']],
  [-79.3550, 43.7500, ['sb', 'walk', 'sa', 'bg']], [-79.3720, 43.7830, ['sa', 'tu', 'sb']],
  [-79.4700, 43.7720, ['bb', 'sb', 'br']],
  // East York
  [-79.3230, 43.6990, ['br', 'bb', 'bg', 'br']],
  // Old Toronto
  [-79.4330, 43.6610, ['row', 'vr', 'vb', 'row']], [-79.3480, 43.6685, ['vg', 'row', 'vr']],
  [-79.4090, 43.6970, ['tu', 'vr', 'tu']], [-79.4520, 43.6465, ['vb', 'vg']],
  // Scarborough
  [-79.3000, 43.7920, ['sa', 'sb', 'br']], [-79.2300, 43.7980, ['sb', 'bb', 'sa', 'bg']],
  [-79.2850, 43.7380, ['br', 'bg', 'walk', 'bb']], [-79.1880, 43.7810, ['bg', 'sa', 'br']],
  [-79.2150, 43.7550, ['bb', 'sb']], [-79.1750, 43.8100, ['sa', 'bg']],
];

// Old main streets: houses and storefronts line the road at its real position.
const streets = [
  { types: ['vr', 'shop', 'vb', 'row', 'vg'], path: [[-79.4490, 43.6405], [-79.4200, 43.6450], [-79.4020, 43.6485]] }, // Queen West
  { types: ['row', 'shop', 'vb', 'vr'], path: [[-79.3520, 43.6590], [-79.3300, 43.6630], [-79.2950, 43.6710]] }, // Queen East
  { types: ['shop', 'vr', 'row', 'vg', 'vb'], path: [[-79.4800, 43.6510], [-79.4500, 43.6570], [-79.4000, 43.6665], [-79.3700, 43.6720]] }, // Bloor
  { types: ['shop', 'vb', 'br', 'vr'], path: [[-79.3500, 43.6770], [-79.3200, 43.6840], [-79.2850, 43.6915]] }, // Danforth
  { types: ['vr', 'shop', 'bb'], path: [[-79.4750, 43.6740], [-79.5000, 43.6900], [-79.5180, 43.7010]] }, // Weston Road
  { types: ['bg', 'shop', 'br', 'vb'], path: [[-79.2630, 43.7000], [-79.2350, 43.7260], [-79.2050, 43.7500], [-79.1700, 43.7700]] }, // Kingston Road
  { types: ['vg', 'shop', 'vb'], path: [[-79.3880, 43.6750], [-79.3970, 43.7000], [-79.4040, 43.7300], [-79.4080, 43.7480]] }, // Yonge
];

// Overview: a few oversized-on-purpose vignettes with plenty of open ground, for
// the zoomed-out map. Pastel paint, a softer outline and the same oblique camera.
// Each drawing is centred on x = 0 and stands on y = 0.
const SOFT = '#715d74';
const mint = { front: '#bfe0cb', side: '#8fbaa8', roof: '#8d7fa8', roofLit: '#ada0c6' };
const peach = { front: '#f5c4a8', side: '#cf9787', roof: '#6f9d9a', roofLit: '#93bdb5' };
const butter = { front: '#f8e1a6', side: '#d0b484', roof: '#c9787a', roofLit: '#e49a94' };
const move = (x, svg, y = 0) => `<g transform="translate(${x} ${y})">${svg}</g>`;
const tree = (x, y = 0) => move(x,
  '<path fill="#a98873" d="M-1-4h2v4h-2z"/><path fill="#94c799" d="M-2-12h4v2h2v5h-2v2h-4v-2h-2v-5h2z"/><path fill="#c3e5b6" stroke="none" d="M-2-10h3v2h-3z"/>', y);
const flag = (u, v, z) => stroke(line([[u, v, z], [u, v, z + 9]]), SOFT, .8)
  + face([[u, v, z + 9], [u + 6, v, z + 8], [u, v, z + 5.5]], '#e8827c');
const awning = (u, w, z, a, b) => Array.from({ length: Math.round(w / 3) }, (_, i) =>
  face([[u + i * 3, 0, z], [u + i * 3 + 3, 0, z], [u + i * 3 + 3, -3, z - 2.5], [u + i * 3, -3, z - 2.5]], i % 2 ? b : a)).join('');
const pastelTower = (w, h, front, side, glass) =>
  move(-(w + 4) / 2, office(w, 8, h, front, side, glass, '#fff4dc'));

function cottage(c) {
  return move(-8, frontGable(11, 9, 9, 7, c) + pane(1.8, 2.2) + door(6.8, 0, '#8a6272') + pane(4.3, 10, 2.4, 2.4) + chimney(8, 5, 11));
}
function lowHouse(c) {
  return move(-10, bungalow({ ...c, mortar: c.front }));
}
// Montgomery's Inn: the symmetrical stone inn on Dundas West.
function inn() {
  const stone = { front: '#f3e2c4', side: '#ccb497', mortar: '#fff0d6', roof: '#7e8fb0', roofLit: '#a0b0cc' };
  return move(-12, chimney(1.5, 3, 14) + sideGable(20, 8, 11, 5, stone) + chimney(16.5, 3, 14)
    + [2, 8.8, 15.6].map(u => pane(u, 6.5)).join('') + pane(2, 1.6) + pane(15.6, 1.6) + door(8.7, 0, '#a85f63'));
}
function cornerShop(wall, shade, stripe) {
  return move(-11, block(18, 8, 12, { front: wall, side: shade, roof: '#fff0d4', deck: shade }, { plant: false })
    + pane(2, 7.5, 3, 2.4) + pane(7.5, 7.5, 3, 2.4) + pane(13, 7.5, 3, 2.4)
    + pane(2, 1, 7, 3, 0, '#a9d3da') + door(12, 0, '#8a6272', 4.2) + awning(0, 18, 6.2, stripe, '#fff4dc'));
}
// North York Civic Centre: a broad colonnade around a raised council block.
function northCivic() {
  const stone = { front: '#f4e9d8', side: '#c9b8ab', roof: '#fff7e6', deck: '#d9cbbd' };
  return move(-15, block(26, 9, 8, stone, { plant: false })
    + [2, 6.5, 17, 21.5].map(u => face([[u, 0, 0], [u + 2.2, 0, 0], [u + 2.2, 0, 6], [u, 0, 6]], '#8fb8c4')).join('')
    + door(11.7, 0, '#a85f63', 5)
    + block(12, 6, 7, { ...stone, bands: '#8fb8c4' }, { u: 7, v: 2, z: 8, plant: false })
    + flag(13, 5, 15));
}
// Scarborough Civic Centre: white terraces stepping up to a round glass atrium.
function eastCivic() {
  const white = { front: '#f7f0e3', side: '#c7bcb6', light: '#fffaf0', roof: '#fff8ea', bands: '#8fb8c4' };
  return extrude(ring(0, 0, 17, 16, 9), 0, 6, white)
    + extrude(ring(-1, 1, 12, 16, 7), 6, 5, white)
    + extrude(ring(-1, 1, 6, 12, 4), 11, 4, { front: '#a9d3da', side: '#7ba9b8', roof: '#d6eeee' })
    + flag(0, 0, 15);
}

// [drawing, half-width of its patch of ground]
const vignettes = {
  cn: [`<g transform="scale(.44)">${cnTower()}</g>`, 8],
  dome: [`<g transform="scale(.64)">${rogersCentre()}</g>`, 13],
  towerCream: [pastelTower(9, 31, '#fbefd8', '#cbbbac', '#7fa9bd'), 8],
  towerBlue: [pastelTower(9, 23, '#b9d4e6', '#8aa9c4', '#5f84a6'), 8],
  northCivic: [northCivic(), 18],
  northTower: [pastelTower(9, 24, '#d5c8ea', '#a899c4', '#6f7fa8'), 8],
  northCondo: [pastelTower(9, 17, '#f5c4a8', '#cf9787', '#6f8fa8'), 8],
  eastCivic: [eastCivic(), 20],
  eastHouse: [tree(-14) + lowHouse(peach), 17],
  inn: [inn() + tree(18), 17],
  westHouse: [lowHouse(mint) + tree(14), 15],
  yorkShop: [cornerShop('#f6cf9f', '#cca27f', '#e8827c'), 13],
  yorkHouse: [cottage(butter) + tree(11), 13],
  leasideHouse: [cottage(peach) + tree(-12), 13],
  diner: [cornerShop('#c9e6d6', '#98c0b0', '#6faeb4'), 13],
};

// [drawing, lon, lat] — placed beside the borough names, never under them.
const overviewSites = [
  // Toronto: the downtown skyline, just east of the borough name
  ['towerCream', -79.3434, 43.6600], ['towerBlue', -79.3258, 43.6600],
  ['cn', -79.3623, 43.6455], ['dome', -79.3384, 43.6446],
  // North York Centre
  ['northTower', -79.4535, 43.7640], ['northCivic', -79.4210, 43.7590], ['northCondo', -79.3890, 43.7630],
  // Scarborough
  ['eastCivic', -79.2580, 43.7480], ['eastHouse', -79.1950, 43.7937],
  // Etobicoke
  ['westHouse', -79.5640, 43.7050], ['inn', -79.5280, 43.6440],
  // York
  ['yorkHouse', -79.4850, 43.6920], ['yorkShop', -79.4340, 43.6873],
  // East York
  ['leasideHouse', -79.3560, 43.7110], ['diner', -79.3182, 43.7091],
];

function overviewScene(screen) {
  const placed = overviewSites
    .map(([id, lon, lat]) => [id, ...screen(lon, lat).map(Math.round)])
    .sort((a, b) => a[2] - b[2] || a[1] - b[1]); // south draws over north
  return `<g class="city-buildings city-overview" pointer-events="none" aria-hidden="true" shape-rendering="crispEdges">`
    + placed.map(([id, x, y]) => `<ellipse cx="${x + 1}" cy="${y}" rx="${vignettes[id][1]}" ry="4" fill="#f6ebc6" fill-opacity=".85"/>`).join('')
    + placed.map(([id, x, y]) => `<g class="vignette" data-vignette="${id}" transform="translate(${x} ${y})" stroke="${SOFT}" stroke-width=".65" stroke-linejoin="round">${vignettes[id][0]}</g>`).join('')
    + '</g>';
}

export function cityBuildings(project, { overview = false } = {}) {
  const screen = (lon, lat) => {
    const p = project(lon, lat);
    return Array.isArray(p) ? p : [p.x, p.y];
  };
  if (overview) return overviewScene(screen);
  const placed = [];
  const taken = [];
  const area = (id, x, y) => {
    const [, w, h] = art[id];
    const left = ['cn', 'dome', 'hall'].includes(id) ? x - w / 2 : x - 1;
    return [left, y - h * .85, left + w, y + 1];
  };
  const place = (id, x, y, optional) => {
    const a = area(id, x, y);
    if (optional && taken.some(b => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1])) return;
    taken.push(a);
    placed.push([id, Math.round(x), Math.round(y)]);
  };

  for (const [id, lon, lat, dx, dy] of landmarks) {
    const [x, y] = screen(lon, lat);
    place(id, x + dx, y + dy);
  }
  for (const { types, path } of streets) {
    const points = path.map(p => screen(...p));
    let next = 0, count = 0, travelled = 0;
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1], [bx, by] = points[i];
      const length = Math.hypot(bx - ax, by - ay);
      for (; next <= travelled + length && length; next += 4) {
        const t = (next - travelled) / length;
        const id = types[count % types.length];
        const before = placed.length;
        place(id, ax + (bx - ax) * t - art[id][1] / 2, ay + (by - ay) * t - 2, true);
        if (placed.length > before) { count++; next += art[id][1] + 2; }
      }
      travelled += length;
    }
  }

  for (const [lon, lat, types] of clusters) {
    const [x, y] = screen(lon, lat);
    types.forEach((id, i) => {
      // two staggered rows, centred on the neighbourhood
      const col = i % 2, row = Math.floor(i / 2);
      place(id, x - 15 + col * 19 + row * 6, y - 5 + row * 13 + col * 3, true);
    });
  }

  // South draws over north.
  placed.sort((a, b) => a[2] - b[2] || a[1] - b[1]);
  const used = [...new Set(placed.map(p => p[0]))];
  const shadows = placed.map(([id, x, y]) => {
    const [x0, , x1] = area(id, x, y);
    const w = Math.round(x1 - x0), reach = id === 'cn' ? 20 : Math.min(9, Math.round(art[id][2] / 3));
    return `M${Math.round(x0)} ${y + 1}l3-4h${w - 2}l${reach} 3-4 4h${3 - w}z`;
  }).join('');

  return `<g class="city-buildings" pointer-events="none" aria-hidden="true" shape-rendering="crispEdges">`
    + `<defs>${used.map(id => `<g id="cb-${id}" stroke="${INK}" stroke-width=".7" stroke-linejoin="round">${art[id][0]}</g>`).join('')}</defs>`
    + `<path fill="#241a30" fill-opacity=".3" d="${shadows}"/>`
    + placed.map(([id, x, y]) => `<use href="#cb-${id}" x="${x}" y="${y}"/>`).join('')
    + '</g>';
}
