// The former municipalities share these stepped edges so their borders stay joined.
const edges = {
  west: [[17,159],[17,126],[22,126],[22,100],[27,100],[27,74],[32,74],[32,61]],
  topWest: [[32,61],[51,61],[51,57],[74,57],[74,53],[99,53]],
  humberNorth: [[99,53],[99,68],[94,68],[94,77],[101,77],[101,92],[95,92],[95,108]],
  humberSouth: [[95,108],[95,120],[101,120],[101,132],[108,132],[108,146]],
  westBay: [[108,146],[102,146],[102,153],[90,153],[90,162],[74,162],[74,172],[56,172],[56,168],[39,168],[39,164],[17,164],[17,159]],
  north: [[99,53],[124,53],[124,49],[151,49],[151,45],[178,45],[178,41],[204,41],[204,37],[231,37],[231,33],[257,33],[257,29],[274,29]],
  victoriaNorth: [[274,29],[274,54],[279,54],[279,72],[284,72],[284,91]],
  don: [[284,91],[264,91],[264,95],[243,95],[243,100],[224,100],[224,105],[205,105]],
  innerNorth: [[205,105],[194,105],[194,99],[182,99],[182,93],[169,93]],
  yorkTop: [[169,93],[155,93],[155,98],[136,98],[136,102],[113,102],[113,108],[95,108]],
  yorkEast: [[169,93],[169,107],[176,107],[176,119],[182,119],[182,125]],
  yorkBase: [[182,125],[164,125],[164,129],[145,129],[145,135],[125,135],[125,141],[108,141],[108,146]],
  eastTop: [[274,29],[299,29],[299,25],[325,25],[325,21],[350,21],[350,17],[379,17],[379,13],[396,13]],
  east: [[396,13],[396,32],[402,32],[402,55],[397,55],[397,69],[387,69],[387,78],[373,78],[373,86],[354,86],[354,94],[335,94],[335,101],[320,101],[320,110],[301,110],[301,117],[290,117]],
  victoriaSouth: [[284,91],[284,103],[290,103],[290,117]],
  eastYorkBase: [[290,117],[270,117],[270,123],[252,123],[252,128],[232,128],[232,133],[217,133],[217,125],[211,125],[211,113],[205,113],[205,105]],
  harbour: [[290,117],[290,134],[278,134],[278,142],[259,142],[259,150],[244,150],[244,162],[232,162],[232,158],[220,158],[220,166],[202,166],[202,173],[187,173],[187,177],[173,177],[173,173],[155,173],[155,166],[140,166],[140,159],[124,159],[124,152],[108,152],[108,146]],
};

const districts = [
  ['etobicoke','Etobicoke','#ff9254',60,124,'west topWest humberNorth humberSouth westBay'],
  ['york','York','#f5cb51',137,119,'~yorkTop yorkEast yorkBase ~humberSouth'],
  ['north-york','North York','#a689ff',191,83,'north victoriaNorth don innerNorth yorkTop ~humberNorth'],
  ['toronto','Toronto','#39dcc5',192,151,'~yorkBase ~yorkEast ~innerNorth ~eastYorkBase harbour'],
  ['east-york','East York','#ef719d',249,114,'~don victoriaSouth eastYorkBase'],
  ['scarborough','Scarborough','#64abff',335,69,'eastTop east ~victoriaSouth ~victoriaNorth'],
];

function outline(sequence) {
  const points = sequence.split(' ').flatMap(edge =>
    edge.startsWith('~') ? [...edges[edge.slice(1)]].reverse() : edges[edge]);
  return 'M' + points.map(point => point.join(' ')).join('L') + 'Z';
}

const colors = new Map(districts.map(([id,,color]) => [id,color]));
const names = new Map(districts.map(([id,name]) => [id,name]));
const ownerCodes = { etobicoke: 'ET', york: 'YK', 'north-york': 'NY', toronto: 'TO', 'east-york': 'EY', scarborough: 'SC' };
const paths = districts.map(district => outline(district[5]));
const ink = '#162740';

function pine(x,y) {
  return `<g transform="translate(${x} ${y})"><path fill="#253e45" d="M0 0h3v3h2v3h2v3H4v3H1V9h-5V6h2V3h2z"/><path fill="#68a774" d="M0 1h2v3H0v3h-3V6h1V4h2z"/></g>`;
}

function building(x,y,w,h) {
  let windows = '';
  for (let row = 3; row < h-1; row += 5) {
    for (let col = 2; col < w-2; col += 4) windows += `M${col} ${row}h2v2h-2z`;
  }
  return `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" fill="#344762"/><path fill="#637488" d="M0 0h${w-3}v2H2v${h-2}H0z"/><path fill="#ffdfa1" d="${windows}"/></g>`;
}

const scenery = [
  ...[[43,80],[50,83],[69,67],[77,71],[120,62],[128,64],[232,49],[239,46],
    [305,39],[312,41],[370,31],[380,35],[348,78],[118,113],[149,104],[222,112],[48,143]].map(([x,y])=>pine(x,y)),
  building(160,62,11,11), building(173,55,10,18), building(186,59,8,14),
  building(131,142,9,14), building(141,137,8,22), building(151,147,7,14),
  // CN Tower's antenna, observation deck, tapered shaft and flared concrete foot.
  '<path fill="#273852" d="M163 106h2v12h2v4h4v5h-3v4h-2v20h2v7h3v4h-15v-4h3v-8h2v-20h-2v-3h-3v-5h5v-5h2z"/><path fill="#f9e5bb" d="M163 118h2v5h-2zm-5 6h11v2h-11zm5 7h1v22h-2v5h-2v-8h2z"/>',
  // The white retractable roof beside the tower.
  '<path fill="#344762" d="M175 160h3v-3h6v-2h10v2h5v3h3v5h-27z"/><path fill="#e1e5d4" d="M177 160h4v-2h6v-2h6v2h-4v2h-3v2h-9zm13 0h6v-2h-3v1h-3z"/>',
  // Pale limestone terraces above the eastern shore.
  '<path fill="#69667b" d="M332 89h12v-5h15v-5h10v5h-8v5h-14v5h-15z"/><path fill="#ffe1ac" d="M332 89h12v-5h15v-5h10v2h-8v5h-15v5h-14z"/>',
].join('');

const iconPaths = {
  crown: '<path fill="#ffca57" d="M1 4h2v2h2v2h2V4h2v4h2V6h2V4h2v8H1zm1 9h12v2H2z"/><path fill="#fff0a6" d="M1 4h2v2H1zm6-2h2v2H7zm6 2h2v2h-2z"/>',
  human: '<path fill="#ffdbb1" d="M5 2h6v2h1v4h-2v2H6V8H4V4h1z"/><path fill="#c78d66" d="M4 2h2V1h4v1h2v3h-2V3H6v2H4z"/><path fill="#43d9c4" d="M4 10h2v2h4v-2h2v1h2v4H2v-4h2z"/>',
  bot: '<path fill="#98bcde" d="M7 2h2v3h4v2h2v5h-2v2H3v-2H1V7h2V5h4z"/><path fill="#26374f" d="M4 7h8v4H4z"/><path fill="#89ffe2" d="M5 8h2v2H5zm4 0h2v2H9z"/><path fill="#ffce61" d="M7 1h2v2H7z"/>',
};

export function sprite(kind) {
  const body = Object.hasOwn(iconPaths,kind) ? iconPaths[kind] : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
}

export function renderMap(teams = [], {winner,loser,phase,previousOwners} = {}) {
  const owners = new Map(teams.filter(team => colors.has(team.owner)).map(team => [team.id,team.owner]));
  const summary = districts.map(([id,name]) => {
    const owner = owners.get(id) ?? id;
    return owner === id ? `${name} holds its home territory` : `${name} is held by ${names.get(owner)}`;
  }).join('. ');
  const crown = phase === 'crown' && names.has(winner) ? ` ${names.get(winner)} holds the crown.` : '';
  const land = districts.map(([id,name,color],i) => {
    const owner = owners.get(id) ?? id;
    const classes = [owner !== id && 'captured', phase !== 'battle' && winner === id && 'winner',
      phase !== 'battle' && loser === id && 'loser'].filter(Boolean).join(' ');
    const justCaptured = phase !== 'battle' && loser && owner === winner &&
      (id === loser || previousOwners?.[id] === loser);
    const overlay = justCaptured ? `<path class="capture-wipe" d="${paths[i]}" fill="${colors.get(loser)}" pointer-events="none"/>` : '';
    return `<path data-borough="${id}" class="${classes}" d="${paths[i]}" fill="${colors.get(owner) || color}" stroke="${ink}" stroke-width="2"><title>${name} · ${names.get(owner)}</title></path>${overlay}`;
  }).join('');
  const labels = districts.map(([id,name,,x,y]) => {
    const w = name.length * 5.5 + 8;
    const owner = owners.get(id) ?? id;
    // Keep the name and its owner on one line in the shallow central boroughs.
    const tagWidth = owner === id ? 0 : 26;
    const left = -Math.round((w + tagWidth) / 2);
    const tag = tagWidth ? `<g transform="translate(${left + w} -7)"><rect width="${tagWidth}" height="12" fill="#fff4db"/><path fill="${ink}" d="M2 2h7v4H4v4H2z"/><text x="17" y="10" text-anchor="middle" font-size="11" fill="${ink}">${ownerCodes[owner]}</text></g>` : '';
    return `<g transform="translate(${x} ${y})" font-family="monospace" font-weight="bold"><rect x="${left}" y="-7" width="${w}" height="12" fill="${ink}"/><text x="${left + w/2}" y="2" fill="#fff4db" text-anchor="middle" font-size="8.5">${name.toUpperCase()}</text>${tag}</g>`;
  }).join('');
  const ripples = Array.from({length:72},(_,i)=>{
    const x = (i*53)%410, y = 20+(i*31)%174;
    return `M${x} ${y}h7v1h-7z`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 201" width="100%" role="img" aria-label="Toronto territory map. ${summary}.${crown}" shape-rendering="crispEdges">
    <rect width="420" height="201" fill="#1a354b"/><path d="${ripples}" fill="#35576a"/>
    <path fill="#293e40" d="M0 0h420v48h-9v10h-14V54L300 66 180 101 64 148 18 162H8v7H0z"/><path fill="#39534e" d="M9 92h8v2H9zm90-55h8v2h-8zm58-6h8v2h-8zm63-13h8v2h-8zm74-7h8v2h-8z"/>
    <g transform="translate(0 5)" fill="#597484" stroke="${ink}" stroke-width="2">${paths.map(d=>`<path d="${d}"/>`).join('')}</g>
    ${land}<g pointer-events="none">${scenery}${labels}
    <path fill="#74927f" d="M181 184h12v-2h14v-4h7v-2h8v3h-6v3h-6v3h-15v2h-14z"/>
    <path fill="#f7e7bf" d="M263 168v-10h-1v2h-2v3h-2v3h-2v2z"/><path fill="#d77d62" d="M265 161v7h5v-2h-2v-3h-1v-2z"/><path fill="#98b8bb" d="M254 170h18v2h-3v2h-12v-2h-3z"/>
    <text x="315" y="159" fill="#a0c3c8" font-family="monospace" font-size="8" letter-spacing="1.4">LAKE ONTARIO</text></g></svg>`;
}
