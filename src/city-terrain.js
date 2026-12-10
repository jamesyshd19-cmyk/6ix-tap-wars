// Generalized WGS84 control points, west to east along the Lake Ontario shore.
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

const islands = [
  [[-79.411,43.627],[-79.403,43.631],[-79.393,43.628],[-79.388,43.621],[-79.398,43.614],[-79.405,43.616]],
  [[-79.397,43.613],[-79.389,43.62],[-79.384,43.617],[-79.377,43.622],[-79.368,43.621],[-79.36,43.63],[-79.35,43.633],[-79.357,43.622],[-79.372,43.615],[-79.387,43.612]],
  [[-79.385,43.623],[-79.378,43.626],[-79.375,43.623],[-79.381,43.62]],
];

// Humber, West Don, East Don and Rouge, ordered upstream to downstream.
const rivers = [
  [[-79.64,43.88],[-79.602,43.822],[-79.597,43.798],[-79.584,43.777],[-79.575,43.763],[-79.558,43.752],[-79.548,43.736],[-79.536,43.736],[-79.539,43.724],[-79.528,43.718],[-79.531,43.71],[-79.518,43.696],[-79.508,43.69],[-79.51,43.68],[-79.493,43.672],[-79.5,43.663],[-79.491,43.655],[-79.49,43.647],[-79.477,43.65],[-79.473,43.641],[-79.472,43.635],[-79.469,43.631]],
  [[-79.492,43.92],[-79.47,43.865],[-79.447,43.816],[-79.437,43.804],[-79.44,43.79],[-79.428,43.783],[-79.425,43.77],[-79.416,43.763],[-79.42,43.75],[-79.405,43.745],[-79.404,43.732],[-79.386,43.725],[-79.381,43.718],[-79.369,43.717],[-79.363,43.708],[-79.342,43.699],[-79.332,43.688],[-79.346,43.686],[-79.351,43.679],[-79.365,43.682],[-79.369,43.675],[-79.359,43.669],[-79.355,43.661],[-79.353,43.651],[-79.347,43.646],[-79.355,43.642],[-79.359,43.644]],
  [[-79.425,43.925],[-79.392,43.864],[-79.381,43.842],[-79.375,43.818],[-79.364,43.803],[-79.368,43.789],[-79.359,43.779],[-79.363,43.769],[-79.349,43.757],[-79.345,43.746],[-79.333,43.74],[-79.329,43.725],[-79.321,43.716],[-79.33,43.708],[-79.332,43.688]],
  [[-79.277,43.948],[-79.239,43.906],[-79.218,43.882],[-79.207,43.868],[-79.199,43.861],[-79.185,43.862],[-79.178,43.848],[-79.166,43.845],[-79.172,43.835],[-79.161,43.824],[-79.158,43.816],[-79.146,43.81],[-79.15,43.803],[-79.135,43.802],[-79.132,43.796],[-79.124,43.798],[-79.119,43.789],[-79.111,43.791],[-79.108,43.784]],
];

const routes = [
  // 401, QEW/Gardiner, DVP/404, 427, and Yonge.
  [[-79.78,43.61],[-79.638,43.663],[-79.601,43.686],[-79.581,43.7],[-79.556,43.713],[-79.515,43.711],[-79.488,43.718],[-79.458,43.728],[-79.433,43.75],[-79.408,43.753],[-79.363,43.761],[-79.336,43.769],[-79.295,43.777],[-79.255,43.782],[-79.22,43.793],[-79.179,43.803],[-79.146,43.813],[-79.107,43.805],[-78.97,43.843]],
  [[-79.75,43.515],[-79.582,43.608],[-79.549,43.615],[-79.514,43.62],[-79.484,43.628],[-79.466,43.637],[-79.446,43.639],[-79.419,43.633],[-79.399,43.638],[-79.373,43.644],[-79.351,43.651]],
  [[-79.351,43.651],[-79.354,43.661],[-79.364,43.672],[-79.36,43.682],[-79.337,43.691],[-79.328,43.706],[-79.323,43.732],[-79.335,43.755],[-79.338,43.772],[-79.359,43.831],[-79.386,43.918]],
  [[-79.545,43.615],[-79.555,43.64],[-79.57,43.666],[-79.586,43.685],[-79.597,43.698],[-79.608,43.721],[-79.626,43.75],[-79.644,43.8]],
  [[-79.375,43.643],[-79.387,43.666],[-79.399,43.697],[-79.403,43.708],[-79.416,43.739],[-79.427,43.76],[-79.441,43.792],[-79.454,43.819],[-79.48,43.875]],
];

const defs = `
  <linearGradient id="ct-lake" x2=".3" y2="1"><stop stop-color="#bde9d1"/><stop offset=".52" stop-color="#8fd6ce"/><stop offset="1" stop-color="#67b9c4"/></linearGradient>
  <linearGradient id="ct-turf" x2=".65" y2="1"><stop stop-color="#a9c87f"/><stop offset=".54" stop-color="#c6d991"/><stop offset="1" stop-color="#e2dba1"/></linearGradient>
  <pattern id="ct-wave" width="57" height="33" patternUnits="userSpaceOnUse"><path d="M4 9q3 1.6 6 0t6 0m2 0h2M31 25q2 1.2 5 0t5 0" fill="none" stroke="#e4f6df" stroke-width=".95" opacity=".78"/><path d="M9 12h5m24 15h2" stroke="#639fa8" opacity=".36"/></pattern>
  <pattern id="ct-meadow" width="39" height="31" patternUnits="userSpaceOnUse"><path d="m7 9-1-2m2 2 1-3m16 17 1-2m1 2 2-1" stroke="#829e62" stroke-width=".85" opacity=".65"/><path d="M20 5h2M2 25h2m25-12h1" stroke="#f1e8a9" stroke-width="1.4"/></pattern>
  <pattern id="ct-block" width="27" height="19" patternUnits="userSpaceOnUse" patternTransform="rotate(-16)"><path d="M1 1h13v7H1zm15 0h9v7h-9zM1 10h8v7H1zm10 0h14v7H11z" fill="#d4c09b"/><path d="M2 2h8m7 0h4M2 11h4m6 0h9" stroke="#f6e9bc" stroke-width="1.2"/><path d="M1 7h12m3 0h7m-10 9h9" stroke="#bba781" stroke-width=".7"/></pattern>
  <g id="ct-oak"><ellipse cx="2" cy="-.5" rx="5.8" ry="1.9" fill="#547951" opacity=".33"/><path d="M-1.4 0v-5l-2-2 1-1 2 2 2-3 1 1-1.7 3.8V0Z" fill="#785f45"/><path d="M-5-5q-3-2-1-5-.6-3 2.3-4 .8-3.4 4-3 3.1-1 4.4 2.3 3.4.7 3 4.3 2 2.8-.4 5-2.6 2.5-5.1 1.3-4.3 2.1-7.2-.9Z" fill="#487b55"/><path d="M-5-6.5q-2.6-2-1-4.2-.2-2.8 2.8-3.2 1.1-3.1 4.3-2.4 3.2.4 3.1 3.3 3.1 1.4 1.6 4.3-2.5 1.7-4 .5-2.7 3.5-6.8 1.7Z" fill="#83ae64"/><path d="M-4.7-11q0-2.5 2.8-2.3.9-2.4 3.4-1.8M-3-8.5l2-.7" stroke="#bdd586" stroke-width="1.2" fill="none" stroke-linecap="round"/></g>
  <g id="ct-fir"><ellipse cx="2" cy="-.4" rx="5" ry="1.6" fill="#547951" opacity=".33"/><path d="M-1.1 0v-5h2.2v5z" fill="#806746"/><path d="m0-18 4.2 7.6-1.5-.3 3.2 5-1.8-.1 2 2.7q-5.4 3-12 0l2.8-4-1.9.3 3.4-5-1.6.4Z" fill="#477c60"/><path d="m-.3-16.3 1 4.8-2.5 1.3 1.7-.3-.1 2.1-3.8 1.5 2.6-.3-.9 2-3 .8 2-3.2-1.4.2 3.1-4.8-1.1.2Z" fill="#8bbc79"/></g>`;

export function cityTerrain(project) {
  const xy = ([lon, lat]) => {
    const p = project(lon, lat);
    return [Number((p.x ?? p[0]).toFixed(2)), Number((p.y ?? p[1]).toFixed(2))];
  };
  const point = coords => xy(coords).join(' ');
  const line = coords => 'M' + coords.map(point).join('L');
  const smooth = coords => {
    const points = coords.map(xy);
    let d = 'M' + points[0].join(' ');
    for (let i = 1; i < points.length - 1; i++) {
      const [x, y] = points[i], [nx, ny] = points[i+1];
      d += `Q${x} ${y} ${((x+nx)/2).toFixed(2)} ${((y+ny)/2).toFixed(2)}`;
    }
    return d + 'L' + points.at(-1).join(' ');
  };
  const shore = line(coast);
  const land = shore + 'L' + point([-78.8,44.5]) + 'L' + point([-80,44.5]) + 'Z';
  const channels = rivers.map(smooth).join('');
  const roads = routes.map(smooth).join('');
  // The street texture fades into pasture around the urban core.
  const urban = smooth([[-79.65,43.57],[-79.61,43.7],[-79.53,43.73],[-79.47,43.77],
    [-79.39,43.80],[-79.32,43.78],[-79.25,43.83],[-79.17,43.81],[-79.13,43.75],
    [-79.32,43.62],[-79.53,43.56]]) + 'Z';
  // Park groves use a repeatable seed so trees stay put when ownership changes.
  let seed = 2718;
  const random = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296);
  const trees = [];
  const copses = [];
  const groves = [
    [-79.586,43.79,27,13],[-79.555,43.75,15,8],[-79.514,43.686,12,8],
    [-79.46,43.652,13,9],[-79.468,43.846,24,12],[-79.414,43.758,17,8],
    [-79.376,43.716,12,8],[-79.361,43.79,13,8],[-79.323,43.72,15,8],
    [-79.237,43.765,13,7],[-79.178,43.837,29,16],[-79.151,43.812,22,13],
    [-79.204,43.728,11,7],[-79.61,43.627,14,8],[-79.288,43.858,20,9],
  ];
  for (const [lon,lat,radius,count] of groves) {
    const [cx,cy] = xy([lon,lat]);
    copses.push(`<ellipse cx="${cx}" cy="${cy}" rx="${radius}" ry="${radius*.54}" fill="#94b778" opacity=".65"/>`);
    for (let i=0; i<count; i++) {
      const angle = random()*Math.PI*2, distance = Math.sqrt(random())*radius;
      const x = cx+Math.cos(angle)*distance, y = cy+Math.sin(angle)*distance*.55;
      const kind = random() < .33 ? 'fir' : 'oak';
      const scale = (.4+random()*.42).toFixed(2);
      trees.push({y, tag:`<use href="#ct-${kind}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale})"/>`});
    }
  }
  const neighbors = [['Mississauga',-79.642,43.60],['Vaughan',-79.53,43.838],
    ['Markham',-79.293,43.874],['Pickering',-79.076,43.839]];
  const labels = neighbors.map(([name,lon,lat]) => {
    const [x,y] = xy([lon,lat]);
    const margin = name.length*2.8+5;
    return `<text x="${Math.min(640-margin,Math.max(margin,x))}" y="${Math.min(350,Math.max(13,y))}">${name}</text>`;
  }).join('');
  return `<g class="city-terrain" aria-hidden="true" pointer-events="none">
    <defs>${defs}<clipPath id="ct-frame"><rect width="640" height="360"/></clipPath><path id="ct-land" d="${land}"/><clipPath id="ct-landclip"><use href="#ct-land"/></clipPath><path id="ct-rivers" d="${channels}"/><path id="ct-roads" d="${roads}"/></defs>
    <g clip-path="url(#ct-frame)"><rect width="640" height="360" fill="url(#ct-lake)"/><rect width="640" height="360" fill="url(#ct-wave)"/>
    <path d="${shore}" fill="none" stroke="#ccebd1" stroke-width="9"/><use href="#ct-land" fill="url(#ct-turf)" stroke="#e7d19b" stroke-width="3"/>
    ${islands.map(coords => `<path d="${line(coords)}Z" fill="#a6c581" stroke="#efd9a4" stroke-width="1.4" stroke-linejoin="round"/>`).join('')}
    <g clip-path="url(#ct-landclip)"><rect width="640" height="360" fill="url(#ct-meadow)"/><path d="${urban}" fill="url(#ct-block)" opacity=".54"/>
    <g fill="none" stroke-linejoin="round" stroke-linecap="round"><use href="#ct-rivers" stroke="#94b978" stroke-width="9"/><use href="#ct-rivers" stroke="#719f77" stroke-width="4.4"/><use href="#ct-rivers" stroke="#90cccc" stroke-width="2.8"/><use href="#ct-rivers" stroke="#c2e3d0" stroke-width=".75"/></g>
    ${copses.join('')}${trees.sort((a,b)=>a.y-b.y).map(tree=>tree.tag).join('')}
    <g fill="none" stroke-linecap="round" stroke-linejoin="round"><use href="#ct-roads" stroke="#a39172" stroke-width="2.7"/><use href="#ct-roads" stroke="#f6e4b1" stroke-width="1.7"/></g></g>
    <g text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.2" font-weight="650" letter-spacing=".45" fill="#546748" stroke="#e3e9ba" stroke-width="2.5" paint-order="stroke">${labels}</g></g></g>`;
}
