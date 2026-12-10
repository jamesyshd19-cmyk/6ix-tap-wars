import {cityMotion} from './city-motion.js';
import { fallenBuildings } from './falling-buildings.js';
import { GEO, project } from './geography.js';
import { TEAMS } from './copy.js';
import { boroughLines } from './border-lines.js';
import { TEAM_COLORS } from './team-colors.js';

const names = new Map(TEAMS.map(team => [team.id,team.name]));
const colors = new Map(Object.entries(TEAM_COLORS));
// How strongly land takes its owner's colour. Captured land is stronger so a takeover reads
// from across a room; both stay translucent so streets, trees and the beach show through.
const HOME_TINT = .46;
const HELD_TINT = .62;
const codes = {etobicoke:'ET',york:'YK','north-york':'NY',toronto:'TO','east-york':'EY',scarborough:'SC'};
const layers = {
  terrain: [
    new URL('./art/terrain-overview.png', import.meta.url).href,
    new URL('./art/terrain-detail.png', import.meta.url).href,
  ],
  buildings: [
    new URL('./art/buildings-overview.png', import.meta.url).href,
    new URL('./art/buildings-detail.png', import.meta.url).href,
  ],
};
const pixelLayer = ([overview,detail],masks = {overview:'',detail:''}) =>
  `<image class="pixel-layer pixel-overview" width="640" height="360" href="${overview}"${masks.overview}/>
   <image class="pixel-layer pixel-detail" width="640" height="360" href="${detail}"${masks.detail}/>`;
const terrain = pixelLayer(layers.terrain);
const buildingHrefs = {overview: layers.buildings[0], detail: layers.buildings[1]};

const iconPaths = {
  crown: '<path fill="#ffca57" d="M1 4h2v2h2v2h2V4h2v4h2V6h2V4h2v8H1zm1 9h12v2H2z"/><path fill="#fff0a6" d="M1 4h2v2H1zm6-2h2v2H7zm6 2h2v2h-2z"/>',
  human: '<path fill="#ffdbb1" d="M5 2h6v2h1v4h-2v2H6V8H4V4h1z"/><path fill="#c78d66" d="M4 2h2V1h4v1h2v3h-2V3H6v2H4z"/><path fill="#43d9c4" d="M4 10h2v2h4v-2h2v1h2v4H2v-4h2z"/>',
  bot: '<path fill="#98bcde" d="M7 2h2v3h4v2h2v5h-2v2H3v-2H1V7h2V5h4z"/><path fill="#26374f" d="M4 7h8v4H4z"/><path fill="#89ffe2" d="M5 8h2v2H5zm4 0h2v2H9z"/><path fill="#ffce61" d="M7 1h2v2H7z"/>',
};

export function sprite(kind) {
  const body = Object.hasOwn(iconPaths,kind) ? iconPaths[kind] : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
}


// animateDefeat: the game saw `loser` fall just now, so its buildings may topple once.
// Without it every eliminated borough is drawn as settled rubble.
export function renderMap(teams = [], {winner,loser,phase,previousOwners,animateDefeat = false} = {}) {
  const owners = new Map(teams.filter(team => colors.has(team.owner)).map(team => [team.id,team.owner]));
  // Buildings follow each borough's original land: once a borough is eliminated its
  // buildings stay down, whoever holds the land later, until a new game restores all six.
  const fallen = new Set([...owners].filter(([id,owner]) => owner !== id).map(([id]) => id));
  const ruins = fallenBuildings(fallen, animateDefeat && fallen.has(loser) ? loser : null, buildingHrefs);
  const buildings = pixelLayer(layers.buildings, ruins.masks) + ruins.layer;
  const labels = [];
  const summary = [];
  // Paint, tap targets and wipes share the shoreline baked into the terrain.
  const {outlines,borders,limits} = boroughLines();
  const land = GEO.map(({id,cx,cy}) => {
    const path = outlines[id];
    const owner = owners.get(id) ?? id;
    const name = names.get(id);
    const held = owner !== id;
    const paint = colors.get(owner);
    const changed = phase !== 'battle' && colors.has(loser) && owner === winner &&
      (id === loser || previousOwners?.[id] === loser);
    const text = name.toUpperCase();
    const width = Math.round(text.length*6.15 + 11);
    summary.push(name + ' held by ' + names.get(owner));
    labels.push(`<g transform="translate(${id === 'etobicoke' ? cx-14 : cx} ${id === 'york' ? cy-5 : cy})" pointer-events="none"><g class="map-label">
      <rect x="${-width/2}" y="-6" width="${width}" height="12" rx="1" fill="#263b39" fill-opacity=".93"/>
      <rect x="${-width/2}" y="-6" width="3" height="12" fill="${paint}"/>
      <text x="2" y="3" text-anchor="middle" font-family="monospace" font-size="10" font-weight="bold" fill="#fff7dd">${text}</text>${held ? `<g transform="translate(0 6)"><rect x="-7" width="14" height="8" fill="${paint}"/><text y="7" text-anchor="middle" font-family="monospace" font-size="7" font-weight="bold" fill="#10121d">${codes[owner]}</text></g>` : ''}</g></g>`);
    const wipe = changed ? `<path class="capture-wipe" d="${path}" fill-rule="evenodd" fill="${colors.get(loser)}" opacity=".72"/>` : '';
    return `<path id="land-${id}" d="${path}" data-borough="${id}" class="${held ? 'captured' : ''}" fill-rule="evenodd"
      fill="${paint}" fill-opacity="${held ? HELD_TINT : HOME_TINT}"><title>${name} · ${names.get(owner)}</title></path>${wipe}`;
  }).join('');
  // Each shared border is drawn once, on the art's pixel grid. The second copy of each
  // line keeps it one screen pixel wide when the map is zoomed out.
  const line = (d,opacity) => `<g fill="none" stroke="#33443a" opacity="${opacity}" pointer-events="none">
    <path d="${d}" stroke-width=".5"/><path d="${d}" stroke-width="1" vector-effect="non-scaling-stroke"/></g>`;
  const edges = line(borders,.72) + line(limits,.38);
  const lake = project(-79.34,43.598);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="100%" role="img" aria-label="Toronto territory map. ${summary.join('. ')}." shape-rendering="crispEdges">
    ${ruins.defs ? `<defs>${ruins.defs}</defs>` : ''}${terrain}${land}${edges}${cityMotion()}<g pointer-events="none">${buildings}${labels.join('')}
    <g transform="translate(${lake[0]} ${lake[1]})"><g class="map-label"><text text-anchor="middle" fill="#446a68" font-family="monospace" font-size="9" font-weight="bold" letter-spacing="2">LAKE ONTARIO</text></g></g></g></svg>`;
}
