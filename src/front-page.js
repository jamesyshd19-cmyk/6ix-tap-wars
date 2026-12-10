// Front Page: after a real (live) crown, offer a shareable pixel newspaper PNG.
// The page is drawn on a canvas with a built-in bitmap font: no fonts, images or network.
// Sharing only ever starts from a button press. Nothing is shared automatically.
import './front-page.css';

// Matches the team palette in game.js.
const COLORS = {
  etobicoke: '#ff9254',
  york: '#f5cb51',
  'north-york': '#a689ff',
  toronto: '#39dcc5',
  'east-york': '#ef719d',
  scarborough: '#64abff',
};

// Logical page is 216 x 270 pixels, scaled 5x to a 1080 x 1350 (4:5) PNG.
export const PAGE = { width: 216, height: 270, scale: 5 };

const PAPER = '#f2e8cf';
const SHADE = '#ddd0ad';
const INK = '#16151f';
const MUTED = '#5d5869';
const RED = '#c23a2e';
const GOLD = '#f5cb51';
const NIGHT = '#10121d';

// 5 x 7 bitmap glyphs, rows top to bottom.
const GLYPHS = {
  A: '01110 10001 10001 11111 10001 10001 10001',
  B: '11110 10001 10001 11110 10001 10001 11110',
  C: '01110 10001 10000 10000 10000 10001 01110',
  D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111',
  F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01110 10001 10000 10111 10001 10001 01111',
  H: '10001 10001 10001 11111 10001 10001 10001',
  I: '01110 00100 00100 00100 00100 00100 01110',
  J: '00111 00010 00010 00010 00010 10010 01100',
  K: '10001 10010 10100 11000 10100 10010 10001',
  L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001',
  N: '10001 10001 11001 10101 10011 10001 10001',
  O: '01110 10001 10001 10001 10001 10001 01110',
  P: '11110 10001 10001 11110 10000 10000 10000',
  Q: '01110 10001 10001 10001 10101 10010 01101',
  R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110',
  T: '11111 00100 00100 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 10001 10001 01110',
  V: '10001 10001 10001 10001 10001 01010 00100',
  W: '10001 10001 10001 10101 10101 10101 01010',
  X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100',
  Z: '11111 00001 00010 00100 01000 10000 11111',
  0: '01110 10001 10011 10101 11001 10001 01110',
  1: '00100 01100 00100 00100 00100 00100 01110',
  2: '01110 10001 00001 00010 00100 01000 11111',
  3: '11111 00010 00100 00010 00001 10001 01110',
  4: '00010 00110 01010 10010 11111 00010 00010',
  5: '11111 10000 11110 00001 00001 10001 01110',
  6: '00110 01000 10000 11110 10001 10001 01110',
  7: '11111 00001 00010 00100 01000 01000 01000',
  8: '01110 10001 10001 01110 10001 10001 01110',
  9: '01110 10001 10001 01111 00001 00010 01100',
  ' ': '00000 00000 00000 00000 00000 00000 00000',
  '.': '00000 00000 00000 00000 00000 01100 01100',
  ',': '00000 00000 00000 00000 01100 00100 01000',
  '!': '00100 00100 00100 00100 00100 00000 00100',
  '?': '01110 10001 00001 00010 00100 00000 00100',
  "'": '00100 00100 01000 00000 00000 00000 00000',
  '-': '00000 00000 00000 01110 00000 00000 00000',
  ':': '00000 01100 01100 00000 01100 01100 00000',
  '·': '00000 00000 00000 01100 01100 00000 00000',
  '&': '01100 10010 10100 01000 10101 10010 01101',
  '/': '00001 00001 00010 00100 01000 10000 10000',
  '#': '01010 01010 11111 01010 11111 01010 01010',
  '(': '00010 00100 01000 01000 01000 00100 00010',
  ')': '01000 00100 00010 00010 00010 00100 01000',
};
const BITS = Object.fromEntries(Object.entries(GLYPHS).map(([ch, rows]) => [ch, rows.split(' ')]));

const CROWN = ['10000100001', '11000100011', '11101110111', '11111111111', '11111111111', '11111111111', '00000000000', '11111111111'];
const MINI_CROWN = ['1001001', '1101011', '1111111', '1111111', '0000000', '1111111'];

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const clean = (text) => String(text ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[’‘`]/g, "'").replace(/[–—]/g, '-')
  .toUpperCase();
const textWidth = (text, size = 1) => Math.max(0, clean(text).length * 6 - 1) * size;
const score = (value) => Math.round(Number(value) || 0).toLocaleString('en-CA');

function seeded(seed) {
  let h = 1779033703;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 3432918353), h = (h << 13) | (h >>> 19);
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

// The real crown's champion (snapshot.winner) and runner-up (snapshot.loser), or null.
export function frontPageResult(snapshot, now = new Date()) {
  if (!snapshot || snapshot.pitch || snapshot.phase !== 'crown') return null;
  const { winner, loser, teams } = snapshot;
  if (!winner || !loser || winner === loser || !Array.isArray(teams)) return null;
  const pick = (id) => {
    const team = teams.find((t) => t?.id === id);
    if (!team || !Number.isFinite(Number(team.score))) return null;
    return { id, name: String(team.name || id), score: Number(team.score), color: COLORS[id] ?? GOLD };
  };
  const champion = pick(winner);
  const runnerUp = pick(loser);
  if (!champion || !runnerUp) return null;
  return {
    key: `${snapshot.roundId}:${winner}:${loser}`,
    roundId: String(snapshot.roundId ?? ''),
    battles: Number.isSafeInteger(snapshot.round) && snapshot.round > 0 ? snapshot.round : null,
    champion,
    runnerUp,
    date: new Date(now.getTime()),
  };
}

export function frontPageFilename(result) {
  const d = result.date;
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `6ix-front-page-${result.champion.id}-${day}.png`;
}

export function frontPageSummary(result) {
  const { champion: c, runnerUp: r } = result;
  return `${c.name} is the 6ix! Final battle: ${c.name} ${score(c.score)}, ${r.name} ${score(r.score)}.`;
}

// Draws the newspaper onto a new canvas sized PAGE.width*scale x PAGE.height*scale.
export function drawFrontPage(result, doc = document) {
  const { width: W, height: H, scale: S } = PAGE;
  const canvas = doc.createElement('canvas');
  canvas.width = W * S;
  canvas.height = H * S;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const rect = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x * S, y * S, w * S, h * S);
  };
  const bitmap = (rows, x, y, size, color) => {
    ctx.fillStyle = color;
    rows.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx += 1) {
        if (row[rx] === '1') ctx.fillRect((x + rx * size) * S, (y + ry * size) * S, size * S, size * S);
      }
    });
  };
  const text = (value, x, y, size, color) => {
    let cx = x;
    for (const ch of clean(value)) {
      bitmap(BITS[ch] ?? BITS['?'], cx, y, size, color);
      cx += 6 * size;
    }
  };
  const center = (value, y, size, color) => text(value, Math.round((W - textWidth(value, size)) / 2), y, size, color);
  const wrap = (value, size, max) => {
    const lines = [];
    let line = '';
    for (const word of clean(value).split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && textWidth(next, size) > max) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  };

  const { champion, runnerUp, date } = result;
  const random = seeded(result.key);
  const M = 8;
  const CW = W - M * 2;

  // Newsprint with a little speckle.
  rect(0, 0, W, H, PAPER);
  for (let i = 0; i < 520; i += 1) rect(Math.floor(random() * W), Math.floor(random() * H), 1, 1, SHADE);

  // Dateline.
  const dateline = `${DAYS[date.getDay()]} ${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
  text('TORONTO EDITION', M, 5, 1, MUTED);
  text(dateline, W - M - textWidth(dateline), 5, 1, MUTED);
  rect(M, 14, CW, 1, INK);
  rect(M, 16, CW, 1, INK);

  // Masthead.
  const mast = 'THE 6IX DISPATCH';
  const mastX = Math.round((W - textWidth(mast, 2)) / 2);
  text(mast, mastX + 1, 20, 2, SHADE);
  text(mast, mastX, 19, 2, INK);
  center('FINAL EDITION · PRICE: 1 TAP', 36, 1, MUTED);
  rect(M, 46, CW, 2, INK);

  // Kicker band.
  rect(M, 50, CW, 11, RED);
  bitmap(MINI_CROWN, M + 4, 52, 1, GOLD);
  bitmap(MINI_CROWN, W - M - 11, 52, 1, GOLD);
  center('EXTRA! EXTRA! A CROWN IS WON', 52, 1, PAPER);

  // Headline: the champion's name, then the claim.
  const nameSize = textWidth(champion.name, 3) <= CW ? 3 : textWidth(champion.name, 2) <= CW ? 2 : 1;
  const nameY = nameSize === 3 ? 64 : nameSize === 2 ? 68 : 71;
  center(champion.name, nameY, nameSize, INK);
  center('IS THE 6IX!', 88, 3, INK);

  // Subhead.
  wrap(`${champion.name} takes ${runnerUp.name} in the final battle.`, 1, CW)
    .slice(0, 2)
    .forEach((line, i) => center(line, 113 + i * 9, 1, INK));
  rect(M, 133, CW, 1, INK);

  // Night skyline: the champion lights up the city.
  const AX = M, AY = 136, AW = CW, AH = 46;
  rect(AX, AY, AW, AH, NIGHT);
  for (let i = 0; i < 40; i += 1) {
    rect(AX + Math.floor(random() * AW), AY + Math.floor(random() * 26), 1, 1, i % 5 ? '#4b5275' : PAPER);
  }
  const burst = (cx, cy, r, color) => {
    for (let a = 0; a < 8; a += 1) {
      const dx = Math.round(Math.cos((a * Math.PI) / 4) * r);
      const dy = Math.round(Math.sin((a * Math.PI) / 4) * r);
      rect(cx + dx, cy + dy, 1, 1, color);
      rect(cx + Math.round(dx / 2), cy + Math.round(dy / 2), 1, 1, color);
    }
    rect(cx, cy, 1, 1, PAPER);
  };
  burst(AX + 26, AY + 10, 6, champion.color);
  burst(AX + 176, AY + 9, 5, GOLD);
  burst(AX + 112, AY + 7, 4, champion.color);

  const ground = AY + AH - 4;
  rect(AX, ground, AW, 4, '#1d2a4a');
  rect(AX, ground + 1, AW, 1, '#2d3d66');
  let bx = AX + 1;
  while (bx < AX + AW - 2) {
    const bw = 5 + Math.floor(random() * 9);
    const bh = 6 + Math.floor(random() * 18);
    const w = Math.min(bw, AX + AW - 1 - bx);
    rect(bx, ground - bh, w, bh, champion.color);
    rect(bx + w - 1, ground - bh, 1, bh, '#0006');
    for (let wy = ground - bh + 2; wy < ground - 2; wy += 3) {
      for (let wx = bx + 1; wx < bx + w - 2; wx += 2) if (random() < 0.45) rect(wx, wy, 1, 1, NIGHT);
    }
    bx += w + (random() < 0.3 ? 1 : 0);
  }
  // A tall needle tower with an observation pod.
  const tx = AX + 150;
  rect(tx, AY + 6, 1, 6, PAPER);
  rect(tx - 1, AY + 12, 3, ground - AY - 12, '#d9d2bd');
  rect(tx - 3, AY + 21, 7, 3, '#d9d2bd');
  rect(tx - 2, AY + 22, 5, 1, GOLD);
  rect(tx - 2, AY + 15, 5, 1, '#d9d2bd');
  // The crown floats over the champion's city.
  bitmap(CROWN, AX + 60, AY + 4, 2, GOLD);
  rect(AX + 64, AY + 14, 2, 2, RED);
  rect(AX + 70, AY + 14, 2, 2, champion.color);
  rect(AX + 76, AY + 14, 2, 2, RED);

  // Final score box.
  const BY = 185;
  rect(M, BY, CW, 50, INK);
  rect(M + 1, BY + 11, CW - 2, 38, PAPER);
  center('FINAL BATTLE · FINAL SCORE', BY + 2, 1, PAPER);
  const row = (team, y, label, crowned) => {
    rect(M + 4, y + 2, 10, 10, INK);
    rect(M + 5, y + 3, 8, 8, team.color);
    if (crowned) bitmap(MINI_CROWN, M + 6, y + 4, 1, INK);
    text(team.name, M + 18, y, 1, INK);
    text(label, M + 18, y + 8, 1, MUTED);
    const value = score(team.score);
    text(value, W - M - 4 - textWidth(value, 2), y, 2, INK);
  };
  row(champion, BY + 14, 'CHAMPION', true);
  rect(M + 4, BY + 31, CW - 8, 1, SHADE);
  row(runnerUp, BY + 33, 'RUNNER-UP', false);

  // Footer.
  center('ALL SIX BOROUGHS. ONE CROWN.', 239, 1, INK);
  center(result.battles ? `${result.battles} BATTLES · NO RECOUNTS` : 'NO RECOUNTS', 248, 1, MUTED);
  rect(M, 257, CW, 1, INK);
  center('6IX TAP WARS · MEGACITY ROYALE', 260, 1, INK);

  return canvas;
}

export function canvasToPng(canvas) {
  return new Promise((resolve, reject) => {
    const fromDataUrl = () => {
      try {
        const [, data] = canvas.toDataURL('image/png').split(',');
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        resolve(new Blob([bytes], { type: 'image/png' }));
      } catch (error) {
        reject(error);
      }
    };
    if (typeof canvas.toBlob !== 'function') return fromDataUrl();
    canvas.toBlob((blob) => (blob ? resolve(blob) : fromDataUrl()), 'image/png');
  });
}

function canShareFiles() {
  try {
    return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [new File([new Uint8Array(1)], 'front-page.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

export function bindFrontPage(root) {
  const section = document.createElement('section');
  section.className = 'front-page';
  section.hidden = true;
  section.setAttribute('aria-label', 'Front page');
  section.innerHTML = `
    <img class="front-page-thumb" alt="" width="216" height="270" hidden>
    <div class="front-page-body">
      <h3 class="front-page-title">Hot off the press</h3>
      <p class="front-page-copy"></p>
      <div class="front-page-actions">
        <button type="button" class="front-page-share" disabled>Printing…</button>
        <a class="front-page-download" hidden>Download PNG</a>
      </div>
      <p class="front-page-status" role="status"></p>
    </div>`;
  root.append(section);

  const $ = (selector) => section.querySelector(selector);
  const thumb = $('.front-page-thumb');
  const copy = $('.front-page-copy');
  const button = $('.front-page-share');
  const link = $('.front-page-download');
  const status = $('.front-page-status');

  let frozen = null; // { result, png: Promise<Blob>, blob, url }
  let busy = false;

  function say(message) {
    status.textContent = message;
  }

  function freeze(result) {
    const previous = frozen;
    const entry = { result, blob: null, url: '' };
    frozen = entry;
    entry.png = canvasToPng(drawFrontPage(result)).then((blob) => {
      entry.blob = blob;
      entry.url = URL.createObjectURL(blob);
      if (frozen === entry) render();
      return blob;
    });
    entry.png.catch(() => {
      if (frozen === entry) say('The press jammed. This front page could not be printed.');
    });
    // The previous page is a whole game old; nothing can still be using its URL.
    if (previous?.url) URL.revokeObjectURL(previous.url);
    say('');
    render();
  }

  function render() {
    if (!frozen) return;
    const { result, blob, url } = frozen;
    const sharing = canShareFiles();
    copy.textContent = `${frontPageSummary(result)} Save the front page.`;
    thumb.alt = `Newspaper front page: ${frontPageSummary(result)}`;
    thumb.hidden = !url;
    if (url) thumb.src = url;
    link.hidden = !url || !sharing;
    if (url) {
      link.href = url;
      link.download = frontPageFilename(result);
    }
    button.disabled = busy || !blob;
    button.textContent = !blob ? 'Printing…' : sharing ? 'Share front page' : 'Download front page';
    section.setAttribute('aria-busy', String(busy || !blob));
  }

  function download(entry) {
    const a = document.createElement('a');
    a.href = entry.url;
    a.download = frontPageFilename(entry.result);
    a.rel = 'noopener';
    document.body.append(a);
    a.click();
    a.remove();
  }

  async function onClick() {
    const entry = frozen;
    if (busy || !entry?.blob) return;
    busy = true;
    render();
    try {
      if (canShareFiles()) {
        const file = new File([entry.blob], frontPageFilename(entry.result), { type: 'image/png' });
        try {
          await navigator.share({ files: [file], title: 'The 6ix Dispatch', text: `${frontPageSummary(entry.result)} #6ixTapWars` });
          say('Front page shared.');
        } catch (error) {
          if (error?.name === 'AbortError') say('');
          else {
            say('Sharing didn’t work on this device. Use Download PNG instead.');
          }
        }
      } else {
        download(entry);
        say('Front page saved as a PNG. If nothing downloaded, press and hold the preview to save it.');
      }
    } finally {
      busy = false;
      if (frozen === entry) render();
    }
  }

  button.addEventListener('click', onClick);

  return function update(snapshot, isPitch) {
    if (isPitch || !snapshot || snapshot.pitch || snapshot.phase !== 'crown') {
      section.hidden = true;
      return;
    }
    const result = frontPageResult(snapshot);
    if (!result) {
      section.hidden = true;
      return;
    }
    // Results freeze at the first crown snapshot. Later snapshots never redraw it.
    if (frozen?.result.key !== result.key) freeze(result);
    section.hidden = false;
  };
}
