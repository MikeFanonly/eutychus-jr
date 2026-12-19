// Visual Card & Animated GIF Engine for Eutychus Jr. v4
// Bright cream theme for good/earn/honest views; dark carbon theme for shady/evil/outlaw views.
// Uses sharp + gifenc (all icons drawn as crisp vector SVG).

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;

const BURROWS = [
  { name: 'Cardboard Box', accent: '#78716c' },
  { name: 'Sewer Pipe', accent: '#0284c7' },
  { name: 'Pantry Loft', accent: '#d97706' },
  { name: 'Cheese Penthouse', accent: '#b45309' },
];

const STOCKS = [
  { id: 'crumb', name: 'Crumb Coin', base: 120, vol: 0.24, color: '#38bdf8' },
  { id: 'gouda', name: 'Aged Gouda', base: 260, vol: 0.16, color: '#eab308' },
  { id: 'cheddar', name: 'Lab Cheddar', base: 420, vol: 0.12, color: '#fb923c' },
  { id: 'gold', name: 'Sewer Gold', base: 750, vol: 0.18, color: '#c084fc' },
];

const TIER_COLORS = {
  common: '#78716c',
  uncommon: '#16a34a',
  rare: '#0284c7',
  epic: '#9333ea',
  mythic: '#e11d48',
  legendary: '#d97706',
  secret: '#06b6d4',
};

const esc = (s) => String(s || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const num = (n) => Number(n || 0).toLocaleString();
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function hash32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function getStockPriceAt(stock, hourBucket, biasMap = {}) {
  let p = stock.base;
  const start = hourBucket - 16;
  for (let h = start; h <= hourBucket; h++) {
    const r = hash32(`${stock.id}:${h}`);
    const shock = hash32(`ev:${stock.id}:${h}`);
    let delta = (r - 0.5) * 2 * stock.vol;
    if (shock < 0.08) delta -= 0.20;
    else if (shock > 0.92) delta += 0.24;
    const pull = ((stock.base - p) / stock.base) * 0.22;
    p = Math.max(Math.round(stock.base * 0.45), Math.min(Math.round(stock.base * 2.2), Math.round(p * (1 + delta + pull))));
  }
  const curHr = Math.floor(Date.now() / 3600000);
  const b = biasMap && biasMap[stock.id];
  if (b && Number(b.hr) === hourBucket && hourBucket === curHr) {
    p = Math.max(20, Math.round(p * (1 + Number(b.pct || 0) / 100)));
  }
  return p;
}

async function sb(path) {
  try {
    const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
    });
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

async function fetchAvatarDataUri(url) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return null;
    const ctype = res.headers.get('content-type') || 'image/png';
    if (!ctype.startsWith('image/')) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 500_000) return null;
    return `data:${ctype.split(';')[0]};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

// ===== VECTOR ICONS =====
function iconCheese(cx, cy, s = 1, fill = '#f59e0b', stroke = '#92400e') {
  return `<g transform="translate(${cx},${cy}) scale(${s})">
    <polygon points="-24,14 26,14 22,-14 -24,2" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="-24,2 22,-14 6,-22 -24,-6" fill="#fcd34d" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="-8" cy="6" r="4" fill="${stroke}" opacity="0.45"/>
    <circle cx="8" cy="4" r="5" fill="${stroke}" opacity="0.45"/>
    <circle cx="15" cy="-5" r="2.6" fill="${stroke}" opacity="0.45"/>
  </g>`;
}

function iconDiamond(cx, cy, s = 1) {
  return `<g transform="translate(${cx},${cy}) scale(${s})">
    <polygon points="0,-22 20,-4 0,22 -20,-4" fill="#38bdf8" stroke="#bae6fd" stroke-width="2" stroke-linejoin="round"/>
    <polyline points="-20,-4 20,-4" stroke="#e0f2fe" stroke-width="1.6"/>
    <polyline points="-8,-4 0,-22 8,-4 0,22 -8,-4" fill="none" stroke="#e0f2fe" stroke-width="1.3" opacity="0.7"/>
  </g>`;
}

function iconCrown(cx, cy, s = 1) {
  return `<g transform="translate(${cx},${cy}) scale(${s})">
    <polygon points="-22,14 -24,-10 -10,2 0,-16 10,2 24,-10 22,14" fill="#facc15" stroke="#a16207" stroke-width="2" stroke-linejoin="round"/>
    <rect x="-22" y="14" width="44" height="6" rx="2" fill="#eab308" stroke="#a16207" stroke-width="1.5"/>
    <circle cx="0" cy="-18" r="3" fill="#fef08a"/>
  </g>`;
}

function iconRat(cx, cy, s = 1) {
  return `<g transform="translate(${cx},${cy}) scale(${s})">
    <circle cx="-13" cy="-12" r="9" fill="#a1a1aa" stroke="#52525b" stroke-width="2"/>
    <circle cx="13" cy="-12" r="9" fill="#a1a1aa" stroke="#52525b" stroke-width="2"/>
    <circle cx="-13" cy="-12" r="4.5" fill="#fda4af"/>
    <circle cx="13" cy="-12" r="4.5" fill="#fda4af"/>
    <ellipse cx="0" cy="4" rx="18" ry="15" fill="#d4d4d8" stroke="#52525b" stroke-width="2"/>
    <circle cx="-6" cy="1" r="2.4" fill="#18181b"/>
    <circle cx="6" cy="1" r="2.4" fill="#18181b"/>
    <circle cx="0" cy="11" r="3.2" fill="#fb7185"/>
  </g>`;
}

function iconBomb(cx, cy, s = 1) {
  return `<g transform="translate(${cx},${cy}) scale(${s})">
    <circle cx="-2" cy="5" r="16" fill="#27272a" stroke="#e11d48" stroke-width="2"/>
    <rect x="-6" y="-14" width="8" height="6" rx="1.5" fill="#52525b"/>
    <path d="M 0,-14 C 6,-22 14,-20 16,-14" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="17" cy="-13" r="4" fill="#fb7185"/>
    <circle cx="-7" cy="1" r="3.5" fill="#52525b"/>
  </g>`;
}

function slotIcon(code, cx, cy) {
  if (code === 'C') return iconCheese(cx, cy, 0.9);
  if (code === 'R') return iconRat(cx, cy, 0.9);
  if (code === 'D') return iconDiamond(cx, cy, 0.9);
  if (code === 'K') return iconCrown(cx, cy, 0.9);
  return iconBomb(cx, cy, 0.9);
}

function drawDie(cx, cy, val, angle = 0, accent = '#e11d48') {
  const pipsMap = {
    1: [[0, 0]],
    2: [[-15, -15], [15, 15]],
    3: [[-15, -15], [0, 0], [15, 15]],
    4: [[-15, -15], [15, -15], [-15, 15], [15, 15]],
    5: [[-15, -15], [15, -15], [0, 0], [-15, 15], [15, 15]],
    6: [[-15, -16], [15, -16], [-15, 0], [15, 0], [-15, 16], [15, 16]],
  };
  const pips = (pipsMap[clamp(val, 1, 6)] || pipsMap[1])
    .map(([px, py]) => `<circle cx="${px}" cy="${py}" r="5" fill="${val === 1 ? accent : '#18181b'}"/>`)
    .join('');
  return `<g transform="translate(${cx},${cy}) rotate(${angle})">
    <rect x="-32" y="-32" width="64" height="64" rx="11" fill="#f5f3ef" stroke="#27272a" stroke-width="2.5"/>
    ${pips}
  </g>`;
}

function drawPlayingCard(x, y, code) {
  if (!code || code === '??') {
    return `<g transform="translate(${x},${y})">
      <rect width="68" height="96" rx="8" fill="#1e1b29" stroke="#a855f7" stroke-width="2"/>
      <rect x="7" y="7" width="54" height="82" rx="4" fill="none" stroke="#6b21a8" stroke-dasharray="4 3"/>
      <line x1="18" y1="22" x2="50" y2="74" stroke="#7e22ce" stroke-width="2"/>
      <line x1="50" y1="22" x2="18" y2="74" stroke="#7e22ce" stroke-width="2"/>
    </g>`;
  }
  const suit = code.slice(-1);
  const rank = code.slice(0, -1);
  const isRed = suit === 'H' || suit === 'D';
  const col = isRed ? '#dc2626' : '#18181b';
  let suitShape = '';
  if (suit === 'D') suitShape = `<polygon points="34,38 45,54 34,70 23,54" fill="${col}"/>`;
  else if (suit === 'H') suitShape = `<path d="M34,68 C22,57 18,48 24,42 C28,38 33,41 34,45 C35,41 40,38 44,42 C50,48 46,57 34,68 Z" fill="${col}"/>`;
  else if (suit === 'S') suitShape = `<path d="M34,38 C46,49 48,58 41,61 C37,62 35,60 34,58 C33,60 31,62 27,61 C20,58 22,49 34,38 Z" fill="${col}"/><polygon points="34,57 39,69 29,69" fill="${col}"/>`;
  else suitShape = `<circle cx="34" cy="45" r="7" fill="${col}"/><circle cx="26" cy="56" r="7" fill="${col}"/><circle cx="42" cy="56" r="7" fill="${col}"/><polygon points="34,54 39,69 29,69" fill="${col}"/>`;

  return `<g transform="translate(${x},${y})">
    <rect width="68" height="96" rx="8" fill="#faf7f2" stroke="#d6d3d1" stroke-width="1.5"/>
    <text x="9" y="23" fill="${col}" font-size="18" font-weight="800" font-family="sans-serif">${esc(rank)}</text>
    ${suitShape}
    <text x="59" y="88" text-anchor="end" fill="${col}" font-size="14" font-weight="800" font-family="sans-serif">${esc(rank)}</text>
  </g>`;
}


// ===== BUILT-IN VECTOR FONT (0 system font dependencies -> never renders □ tofu boxes on Vercel!) =====
const GLYPHS = {
  A: [7.2, 'M0.5 10 L3.6 0 L6.7 10 M1.6 6.8 L5.6 6.8'],
  B: [6.8, 'M0.8 10 L0.8 0 L4.2 0 C6.1 0 6.1 4.6 4.1 4.8 L0.8 4.8 M4.1 4.8 C6.5 4.9 6.5 10 4.3 10 L0.8 10'],
  C: [6.8, 'M6.0 2.0 C5.3 0.5 4.2 0 3.2 0 C1.2 0 0.6 2.0 0.6 5 C0.6 8.0 1.2 10 3.2 10 C4.4 10 5.4 9.3 6.0 8.0'],
  D: [7.0, 'M0.8 10 L0.8 0 L3.4 0 C5.8 0 6.4 2.0 6.4 5 C6.4 8.0 5.8 10 3.4 10 Z'],
  E: [6.2, 'M5.6 0 L0.8 0 L0.8 10 L5.6 10 M0.8 4.9 L4.8 4.9'],
  F: [5.8, 'M5.3 0 L0.8 0 L0.8 10 M0.8 4.9 L4.6 4.9'],
  G: [7.2, 'M6.3 2.0 C5.6 0.5 4.6 0 3.5 0 C1.4 0 0.6 2.0 0.6 5 C0.6 8.0 1.4 10 3.6 10 C5.4 10 6.4 8.8 6.4 6.6 L6.4 5.2 L3.8 5.2'],
  H: [7.0, 'M0.8 0 L0.8 10 M6.2 0 L6.2 10 M0.8 4.9 L6.2 4.9'],
  I: [3.2, 'M1.6 0 L1.6 10'],
  J: [5.8, 'M5.0 0 L5.0 7.2 C5.0 9.2 4.0 10 2.6 10 C1.4 10 0.7 9.2 0.5 8.0'],
  K: [6.8, 'M0.8 0 L0.8 10 M6.0 0 L1.2 5.2 L6.2 10'],
  L: [5.8, 'M0.8 0 L0.8 10 L5.4 10'],
  M: [8.6, 'M0.8 10 L0.8 0 L4.3 6.5 L7.8 0 L7.8 10'],
  N: [7.2, 'M0.8 10 L0.8 0 L6.4 10 L6.4 0'],
  O: [7.4, 'M3.7 0 C1.4 0 0.6 2.0 0.6 5 C0.6 8.0 1.4 10 3.7 10 C6.0 10 6.8 8.0 6.8 5 C6.8 2.0 6.0 0 3.7 0 Z'],
  P: [6.6, 'M0.8 10 L0.8 0 L4.1 0 C6.1 0 6.1 5.4 4.1 5.4 L0.8 5.4'],
  Q: [7.6, 'M3.7 0 C1.4 0 0.6 2.0 0.6 5 C0.6 8.0 1.4 10 3.7 10 C6.0 10 6.8 8.0 6.8 5 C6.8 2.0 6.0 0 3.7 0 Z M4.6 7.4 L7.0 10.4'],
  R: [6.8, 'M0.8 10 L0.8 0 L4.1 0 C6.1 0 6.1 5.2 4.1 5.2 L0.8 5.2 M3.8 5.2 L6.2 10'],
  S: [6.6, 'M5.8 1.9 C5.4 0.5 4.4 0 3.2 0 C1.6 0 0.7 1.0 0.7 2.4 C0.7 4.2 2.2 4.6 3.5 5.0 C5.0 5.4 6.0 6.0 6.0 7.6 C6.0 9.1 4.8 10 3.2 10 C1.7 10 0.8 9.2 0.5 7.9'],
  T: [6.6, 'M0.4 0 L6.2 0 M3.3 0 L3.3 10'],
  U: [7.0, 'M0.8 0 L0.8 6.8 C0.8 9.0 1.8 10 3.5 10 C5.2 10 6.2 9.0 6.2 6.8 L6.2 0'],
  V: [7.0, 'M0.5 0 L3.5 10 L6.5 0'],
  W: [9.2, 'M0.5 0 L2.4 10 L4.6 3.2 L6.8 10 L8.7 0'],
  X: [6.8, 'M0.7 0 L6.1 10 M6.1 0 L0.7 10'],
  Y: [6.8, 'M0.6 0 L3.4 5.2 L6.2 0 M3.4 5.2 L3.4 10'],
  Z: [6.6, 'M0.7 0 L5.9 0 L0.7 10 L5.9 10'],
  '0': [6.8, 'M3.4 0 C1.4 0 0.7 2.0 0.7 5 C0.7 8.0 1.4 10 3.4 10 C5.4 10 6.1 8.0 6.1 5 C6.1 2.0 5.4 0 3.4 0 Z'],
  '1': [5.0, 'M1.2 2.0 L2.9 0 L2.9 10 M1.1 10 L4.5 10'],
  '2': [6.4, 'M0.8 2.4 C1.0 0.8 2.0 0 3.3 0 C4.8 0 5.7 1.0 5.7 2.5 C5.7 4.2 4.4 5.3 0.7 10 L5.9 10'],
  '3': [6.4, 'M0.9 1.6 C1.4 0.4 2.3 0 3.3 0 C4.8 0 5.6 0.9 5.6 2.3 C5.6 3.7 4.7 4.6 3.2 4.7 C4.9 4.9 5.8 5.9 5.8 7.5 C5.8 9.1 4.7 10 3.2 10 C1.9 10 1.1 9.4 0.7 8.3'],
  '4': [6.8, 'M4.9 10 L4.9 0 L0.6 6.8 L6.3 6.8'],
  '5': [6.4, 'M5.5 0 L1.2 0 L0.9 4.6 C1.6 3.9 2.4 3.6 3.3 3.6 C4.9 3.6 5.8 4.8 5.8 6.8 C5.8 8.9 4.7 10 3.1 10 C1.8 10 1.0 9.3 0.7 8.2'],
  '6': [6.6, 'M5.4 1.4 C4.8 0.4 4.0 0 3.2 0 C1.5 0 0.7 1.9 0.7 5.2 C0.7 8.4 1.6 10 3.4 10 C5.0 10 5.9 8.8 5.9 7.0 C5.9 5.1 4.9 4.0 3.4 4.0 C2.1 4.0 1.2 4.7 0.8 5.7'],
  '7': [6.2, 'M0.6 0 L5.8 0 L2.2 10'],
  '8': [6.6, 'M3.3 4.7 C1.8 4.7 1.0 3.7 1.0 2.3 C1.0 0.9 1.9 0 3.3 0 C4.7 0 5.6 0.9 5.6 2.3 C5.6 3.7 4.8 4.7 3.3 4.7 Z M3.3 4.7 C1.6 4.7 0.7 5.8 0.7 7.4 C0.7 9.0 1.7 10 3.3 10 C4.9 10 5.9 9.0 5.9 7.4 C5.9 5.8 5.0 4.7 3.3 4.7 Z'],
  '9': [6.6, 'M1.2 8.6 C1.8 9.6 2.6 10 3.4 10 C5.1 10 5.9 8.1 5.9 4.8 C5.9 1.6 5.0 0 3.2 0 C1.6 0 0.7 1.2 0.7 3.0 C0.7 4.9 1.7 6.0 3.2 6.0 C4.5 6.0 5.4 5.3 5.8 4.3'],
  ' ': [3.8, ''],
  '.': [2.6, 'M1.3 9.2 L1.3 10.0'],
  ',': [2.8, 'M1.5 9.2 L1.0 11.4'],
  ':': [2.6, 'M1.3 3.2 L1.3 3.8 M1.3 8.2 L1.3 8.8'],
  '-': [4.8, 'M0.8 5.4 L4.0 5.4'],
  '+': [6.0, 'M3.0 2.0 L3.0 8.4 M0.6 5.2 L5.4 5.2'],
  '=': [6.0, 'M0.7 3.8 L5.3 3.8 M0.7 6.8 L5.3 6.8'],
  '/': [4.8, 'M4.0 0 L0.8 10'],
  '|': [2.8, 'M1.4 -0.4 L1.4 10.4'],
  '%': [7.8, 'M6.6 0.4 L1.2 9.6 M1.9 1.3 A1.1 1.1 0 1 0 1.9 3.5 A1.1 1.1 0 1 0 1.9 1.3 M5.9 6.5 A1.1 1.1 0 1 0 5.9 8.7 A1.1 1.1 0 1 0 5.9 6.5'],
  '!': [2.8, 'M1.4 0 L1.4 6.8 M1.4 9.2 L1.4 10.0'],
  '?': [6.0, 'M0.9 2.3 C1.1 0.8 2.0 0 3.2 0 C4.6 0 5.4 0.9 5.4 2.2 C5.4 3.7 4.0 4.3 3.1 5.2 L3.1 6.7 M3.1 9.2 L3.1 10.0'],
  '#': [7.0, 'M2.3 0.5 L1.5 9.5 M5.5 0.5 L4.7 9.5 M0.6 3.5 L6.4 3.5 M0.4 6.8 L6.2 6.8'],
  '(': [3.6, 'M2.8 -0.4 C1.0 1.6 1.0 8.4 2.8 10.4'],
  ')': [3.6, 'M0.8 -0.4 C2.6 1.6 2.6 8.4 0.8 10.4'],
  '[': [3.6, 'M2.9 -0.4 L1.0 -0.4 L1.0 10.4 L2.9 10.4'],
  ']': [3.6, 'M0.7 -0.4 L2.6 -0.4 L2.6 10.4 L0.7 10.4'],
  '_': [6.0, 'M0.5 10.2 L5.5 10.2'],
  "'": [2.4, 'M1.2 0 L1.2 2.4'],
  '&': [7.2, 'M6.2 10 L1.5 3.6 C0.8 2.6 1.0 0 2.9 0 C4.3 0 4.8 1.2 4.2 2.4 L1.2 6.0 C0.4 7.2 0.8 10 3.0 10 C4.5 10 5.6 8.8 6.4 6.5'],
  '$': [6.6, 'M3.3 -0.8 L3.3 10.8 M5.5 2.0 C5.0 0.8 4.2 0.4 3.2 0.4 C1.7 0.4 0.9 1.3 0.9 2.5 C0.9 4.2 2.3 4.6 3.5 5.0 C5.0 5.4 5.8 6.0 5.8 7.5 C5.8 8.9 4.8 9.6 3.3 9.6 C1.9 9.6 1.1 9.0 0.7 7.8'],
};

function decodeEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function replaceTextWithPaths(svg) {
  return svg.replace(/<text\b([^>]*)>([\s\S]*?)<\/text>/g, (_, attrs, rawInner) => {
    const clean = decodeEntities(rawInner.replace(/<[^>]+>/g, '')).trim();
    if (!clean) return '';
    const getAttr = (k, def) => {
      const m = attrs.match(new RegExp(`${k}="([^"]+)"`));
      return m ? m[1] : def;
    };
    const x = parseFloat(getAttr('x', '0')) || 0;
    const y = parseFloat(getAttr('y', '0')) || 0;
    const fill = getAttr('fill', '#ffffff');
    const size = parseFloat(getAttr('font-size', '14')) || 14;
    const weight = parseInt(getAttr('font-weight', '600'), 10) || 600;
    const anchor = getAttr('text-anchor', 'start');
    const ls = parseFloat(getAttr('letter-spacing', '0')) || 0;

    const scale = (size * 0.72) / 10;
    const gap = 1.35 + (ls / Math.max(0.1, scale));
    const upper = clean.toUpperCase();
    const chars = [...upper];

    let totalUnits = 0;
    for (let i = 0; i < chars.length; i++) {
      const g = GLYPHS[chars[i]] || GLYPHS[' '];
      totalUnits += g[0] + (i < chars.length - 1 ? gap : 0);
    }
    const totalPx = totalUnits * scale;
    let startX = x;
    if (anchor === 'middle') startX = x - totalPx / 2;
    else if (anchor === 'end') startX = x - totalPx;
    const topY = y - 10 * scale;
    const strokeW = weight >= 800 ? 1.55 : weight >= 700 ? 1.32 : 1.08;

    let cursor = 0;
    const parts = [];
    for (let i = 0; i < chars.length; i++) {
      const g = GLYPHS[chars[i]] || GLYPHS[' '];
      if (g[1]) {
        parts.push(`<g transform="translate(${cursor.toFixed(2)},0)"><path d="${g[1]}"/></g>`);
      }
      cursor += g[0] + gap;
    }

    return `<g transform="translate(${startX.toFixed(2)},${topY.toFixed(2)}) scale(${scale.toFixed(4)})" fill="none" stroke="${fill}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round">${parts.join('')}</g>`;
  });
}

// ===== ENCODERS =====
async function renderGif(frames, width, height, { repeat = -1 } = {}) {
  const sharpMod = await import('sharp');
  const sharp = sharpMod.default || sharpMod;
  try {
    const gifMod = await import('gifenc');
    const gifenc = gifMod.default || gifMod;
    const { GIFEncoder, quantize, applyPalette } = gifenc;

    const rawFrames = await Promise.all(
      frames.map(async (f) => {
        const { data } = await sharp(Buffer.from(replaceTextWithPaths(f.svg)))
          .resize(width, height)
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        return { data, delay: f.delay || 120 };
      })
    );

    const gif = GIFEncoder();
    for (let i = 0; i < rawFrames.length; i++) {
      const { data, delay } = rawFrames[i];
      const palette = quantize(data, 128, { format: 'rgb565' });
      const index = applyPalette(data, palette, 'rgb565');
      gif.writeFrame(index, width, height, {
        palette,
        delay,
        repeat: i === 0 ? repeat : undefined,
      });
    }
    gif.finish();
    return new Response(Buffer.from(gif.bytes()), {
      status: 200,
      headers: { 'Content-Type': 'image/gif', 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    });
  } catch {
    const last = frames[frames.length - 1];
    const png = await sharp(Buffer.from(replaceTextWithPaths(last.svg))).png().toBuffer();
    return new Response(png, { status: 200, headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' } });
  }
}

async function renderPng(svg) {
  try {
    const sharpMod = await import('sharp');
    const sharp = sharpMod.default || sharpMod;
    const png = await sharp(Buffer.from(replaceTextWithPaths(svg))).png().toBuffer();
    return new Response(png, {
      status: 200,
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    });
  } catch {
    return new Response(svg, { status: 200, headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' } });
  }
}

function darkFrame(W, H, tag, accent, body) {
  return `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${W}" height="${H}" rx="14" fill="#101014"/>
    <rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="10" fill="#15151b" stroke="#292935" stroke-width="1.5"/>
    <rect x="6" y="6" width="5" height="${H - 12}" rx="2" fill="${accent}"/>
    <text x="24" y="30" fill="#9ca3af" font-size="11" font-weight="700" letter-spacing="1.5" font-family="sans-serif">${esc(tag)}</text>
    ${body}
  </svg>`;
}

function brightFrame(W, H, tag, accent, body) {
  return `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${W}" height="${H}" rx="14" fill="#f7f2e8"/>
    <rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="10" fill="#fffdf9" stroke="#e2d8c5" stroke-width="1.5"/>
    <rect x="6" y="6" width="5" height="${H - 12}" rx="2" fill="${accent}"/>
    <text x="24" y="30" fill="#78716c" font-size="11" font-weight="700" letter-spacing="1.5" font-family="sans-serif">${esc(tag)}</text>
    ${body}
  </svg>`;
}

function buildSlotsFrames(sp) {
  const W = 500, H = 220;
  const finalR = (sp.get('r') || 'C,R,C').split(',').slice(0, 3);
  const won = sp.get('w') === '1';
  const diff = Number(sp.get('d') || 0);
  const syms = ['C', 'R', 'D', 'K', 'B'];
  const frames = [];
  for (let f = 0; f < 9; f++) {
    const lock0 = f >= 4, lock1 = f >= 6, lock2 = f >= 8;
    const r0 = lock0 ? finalR[0] : syms[(f * 2 + 1) % 5];
    const r1 = lock1 ? finalR[1] : syms[(f * 3 + 2) % 5];
    const r2 = lock2 ? finalR[2] : syms[(f * 4 + 3) % 5];
    const done = f === 8;
    const accent = done ? (won ? '#22c55e' : '#e11d48') : '#a855f7';
    const foot = done ? (won ? `WIN  +${num(diff)} CHIPS` : `LOSS  -${num(Math.abs(diff))} CHIPS`) : 'REELS SPINNING...';
    const boxes = [r0, r1, r2].map((code, i) => {
      const locked = (i === 0 && lock0) || (i === 1 && lock1) || (i === 2 && lock2);
      const bx = 56 + i * 134;
      const stroke = locked ? (done && won ? '#22c55e' : '#eab308') : '#323242';
      return `<rect x="${bx}" y="48" width="114" height="104" rx="10" fill="#0d0d11" stroke="${stroke}" stroke-width="${locked ? 2.5 : 1.5}"/>${slotIcon(code, bx + 57, 100)}`;
    }).join('');
    frames.push({
      delay: done ? 4500 : 130,
      svg: darkFrame(W, H, 'ALLEY SLOTS', accent, `${boxes}<text x="${W / 2}" y="188" text-anchor="middle" fill="${done ? accent : '#a1a1aa'}" font-size="18" font-weight="800" font-family="sans-serif">${esc(foot)}</text>`),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildCoinFrames(sp) {
  const W = 500, H = 220;
  const res = (sp.get('res') || 'heads').toUpperCase();
  const pick = (sp.get('p') || 'heads').toUpperCase();
  const won = sp.get('w') === '1';
  const diff = Number(sp.get('d') || 0);
  const widths = [52, 24, 6, 26, 52, 22, 6, 30, 52];
  const heights = [106, 84, 70, 66, 76, 92, 104, 110, 108];
  const frames = [];
  for (let f = 0; f < 9; f++) {
    const done = f === 8;
    const rx = widths[f], cy = heights[f];
    const face = done ? res : (f % 4 < 2 ? 'HEADS' : 'TAILS');
    const accent = done ? (won ? '#22c55e' : '#e11d48') : '#eab308';
    const label = done ? (won ? `+${num(diff)} CHIPS` : `-${num(Math.abs(diff))} CHIPS`) : `PICKED ${pick}`;
    frames.push({
      delay: done ? 4500 : 115,
      svg: darkFrame(W, H, 'COIN TOSS', accent, `
        <ellipse cx="148" cy="176" rx="${Math.max(14, rx * 0.7)}" ry="6" fill="#000" opacity="0.45"/>
        <ellipse cx="148" cy="${cy}" rx="${rx}" ry="52" fill="#eab308" stroke="#fef08a" stroke-width="3"/>
        ${rx > 18 ? `<ellipse cx="148" cy="${cy}" rx="${rx - 8}" ry="42" fill="none" stroke="#a16207" stroke-width="1.5"/><text x="148" y="${cy + 6}" text-anchor="middle" fill="#422006" font-size="14" font-weight="800" font-family="sans-serif">${esc(face)}</text>` : ''}
        <text x="255" y="92" fill="#9ca3af" font-size="13" font-weight="700" font-family="sans-serif">${done ? 'LANDED ON' : 'IN THE AIR'}</text>
        <text x="255" y="128" fill="#f4f4f5" font-size="30" font-weight="800" font-family="sans-serif">${done ? esc(res) : '...'}</text>
        <text x="255" y="160" fill="${accent}" font-size="17" font-weight="800" font-family="sans-serif">${esc(label)}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildDiceFrames(sp) {
  const W = 500, H = 220;
  const d1 = clamp(Number(sp.get('d1') || 3), 1, 6);
  const d2 = clamp(Number(sp.get('d2') || 4), 1, 6);
  const pick = (sp.get('p') || 'high').toUpperCase();
  const won = sp.get('w') === '1';
  const diff = Number(sp.get('d') || 0);
  const frames = [];
  for (let f = 0; f < 8; f++) {
    const done = f === 7;
    const v1 = done ? d1 : ((f * 2 + d1) % 6) + 1;
    const v2 = done ? d2 : ((f * 3 + d2 + 2) % 6) + 1;
    const a1 = done ? 0 : (f % 2 === 0 ? -18 : 16);
    const a2 = done ? 0 : (f % 2 === 0 ? 15 : -19);
    const accent = done ? (won ? '#22c55e' : '#e11d48') : '#a855f7';
    const sub = done ? (won ? `WIN  +${num(diff)} CHIPS` : `LOSS  -${num(Math.abs(diff))} CHIPS`) : `BET: ${pick}`;
    frames.push({
      delay: done ? 4500 : 130,
      svg: darkFrame(W, H, 'BACK-ALLEY DICE', accent, `
        ${drawDie(done ? 114 : 96 + f * 3, 114, v1, a1, accent)}
        ${drawDie(done ? 202 : 220 - f * 3, 114, v2, a2, accent)}
        <text x="292" y="92" fill="#9ca3af" font-size="13" font-weight="700" font-family="sans-serif">${done ? 'TOTAL' : 'ROLLING'}</text>
        <text x="292" y="132" fill="#f4f4f5" font-size="34" font-weight="800" font-family="sans-serif">${done ? `${d1} + ${d2} = ${d1 + d2}` : '...'}</text>
        <text x="292" y="164" fill="${accent}" font-size="16" font-weight="800" font-family="sans-serif">${esc(sub)}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildTrapFrames(sp) {
  const W = 500, H = 220;
  const target = sp.get('m') || '2x';
  const won = sp.get('w') === '1';
  const diff = Number(sp.get('d') || 0);
  const tNum = parseFloat(target) || 2;
  const frames = [];
  for (let f = 0; f < 9; f++) {
    const done = f === 8;
    const prog = (f + 1) / 9;
    const curM = done ? (won ? tNum : Math.max(1.0, tNum * 0.85)) : (1 + (tNum - 1) * prog);
    const snapped = done && !won;
    const accent = done ? (won ? '#22c55e' : '#e11d48') : '#f59e0b';
    const barW = Math.round(420 * (snapped ? 0.78 : prog));
    frames.push({
      delay: done ? 4500 : 130,
      svg: darkFrame(W, H, 'MOUSETRAP CRASH', accent, `
        <g transform="translate(${snapped ? 5 : 0},0)">
          <rect x="40" y="64" width="130" height="72" rx="8" fill="#27201a" stroke="#574738" stroke-width="2"/>
          <line x1="65" y1="100" x2="145" y2="100" stroke="#71717a" stroke-width="3"/>
          ${snapped
            ? `<rect x="48" y="88" width="114" height="24" rx="4" fill="#e11d48" opacity="0.9"/><text x="105" y="105" text-anchor="middle" fill="#fff" font-size="14" font-weight="800" font-family="sans-serif">SNAP!</text>`
            : `${iconCheese(105, 100, 0.72)}<path d="M58,76 L152,76" stroke="${accent}" stroke-width="2.5" stroke-dasharray="5 4"/>`}
        </g>
        <text x="200" y="92" fill="#9ca3af" font-size="12" font-weight="700" font-family="sans-serif">TARGET ${esc(target)}</text>
        <text x="200" y="128" fill="${accent}" font-size="34" font-weight="800" font-family="sans-serif">${snapped ? 'SNAPPED' : `${curM.toFixed(2)}x`}</text>
        <rect x="40" y="156" width="420" height="14" rx="7" fill="#242430"/>
        <rect x="40" y="156" width="${barW}" height="14" rx="7" fill="${accent}"/>
        <text x="460" y="196" text-anchor="end" fill="${done ? accent : '#a1a1aa'}" font-size="15" font-weight="800" font-family="sans-serif">${done ? (won ? `CASHED  +${num(diff)} CHIPS` : `LOST  -${num(Math.abs(diff))} CHIPS`) : 'HOLDING NERVE...'}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildCupsFrames(sp) {
  const W = 500, H = 230;
  const st = sp.get('st') || 'shuffle';
  const startIdx = clamp(Number(sp.get('s') || 0), 0, 2);
  const endIdx = clamp(Number(sp.get('e') || 0), 0, 2);
  const pickedIdx = clamp(Number(sp.get('p') ?? -1), -1, 2);
  const moves = (sp.get('m') || '01,12,02').split(',').map((m) => [clamp(Number(m[0]), 0, 2), clamp(Number(m[1]), 0, 2)]).slice(0, 3);
  const xs = [115, 250, 385];

  function drawCup(x, y, idxLabel, highlight = null) {
    const stroke = highlight || '#52525b';
    const fill = highlight === '#22c55e' ? '#14532d' : highlight === '#e11d48' ? '#4c0519' : '#272732';
    return `<g transform="translate(${x},${y})">
      <polygon points="-36,34 -24,-34 24,-34 36,34" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="-40" y="30" width="80" height="8" rx="4" fill="#3f3f4e"/>
      <text x="0" y="8" text-anchor="middle" fill="#f4f4f5" font-size="20" font-weight="800" font-family="sans-serif">${idxLabel}</text>
    </g>`;
  }

  if (st === 'reveal') {
    const won = pickedIdx === endIdx;
    const diff = Number(sp.get('d') || 0);
    const accent = won ? '#22c55e' : '#e11d48';
    const frames = [];
    for (let f = 0; f < 4; f++) {
      const lift = f * 18;
      const cupsSvg = [0, 1, 2].map((i) => drawCup(xs[i], 130 - lift, i + 1, i === endIdx ? '#22c55e' : (i === pickedIdx ? '#e11d48' : null))).join('');
      frames.push({
        delay: f === 3 ? 4500 : 140,
        svg: darkFrame(W, H, 'SHELL GAME', accent, `${iconCheese(xs[endIdx], 150, 0.8)}${cupsSvg}<text x="${W / 2}" y="206" text-anchor="middle" fill="${accent}" font-size="17" font-weight="800" font-family="sans-serif">${won ? `FOUND IT  +${num(diff)} CHIPS` : `UNDER CUP ${endIdx + 1}  -${num(Math.abs(diff))} CHIPS`}</text>`),
      });
    }
    return { frames, W, H, repeat: -1 };
  }

  const frames = [
    {
      delay: 550,
      svg: darkFrame(W, H, 'SHELL GAME  -  WATCH CLOSELY', '#eab308', `${iconCheese(xs[startIdx], 148, 0.8)}${[0, 1, 2].map((s) => drawCup(xs[s], s === startIdx ? 84 : 130, '')).join('')}<text x="${W / 2}" y="206" text-anchor="middle" fill="#eab308" font-size="15" font-weight="700" font-family="sans-serif">CHIP STARTS UNDER CUP ${startIdx + 1}</text>`),
    },
    {
      delay: 260,
      svg: darkFrame(W, H, 'SHELL GAME  -  SHUFFLING', '#a855f7', `${[0, 1, 2].map((s) => drawCup(xs[s], 130, '')).join('')}<text x="${W / 2}" y="206" text-anchor="middle" fill="#a1a1aa" font-size="14" font-weight="700" font-family="sans-serif">SHUFFLING...</text>`),
    },
  ];
  for (const [a, b] of moves) {
    for (const t of [0.3, 0.65, 1.0]) {
      const cupsSvg = [0, 1, 2].map((slot) => {
        let cx = xs[slot], cy = 130;
        if (slot === a) { cx = xs[a] + (xs[b] - xs[a]) * t; cy = 130 - Math.sin(t * Math.PI) * 28; }
        else if (slot === b) { cx = xs[b] + (xs[a] - xs[b]) * t; cy = 130 + Math.sin(t * Math.PI) * 22; }
        return drawCup(cx, cy, '');
      }).join('');
      frames.push({
        delay: 140,
        svg: darkFrame(W, H, 'SHELL GAME  -  SHUFFLING', '#a855f7', `${cupsSvg}<text x="${W / 2}" y="206" text-anchor="middle" fill="#a1a1aa" font-size="14" font-weight="700" font-family="sans-serif">KEEP YOUR EYES ON IT...</text>`),
      });
    }
  }
  frames.push({
    delay: 4500,
    svg: darkFrame(W, H, 'SHELL GAME  -  PICK A CUP', '#eab308', `${[0, 1, 2].map((s) => drawCup(xs[s], 130, s + 1, '#eab308')).join('')}<text x="${W / 2}" y="206" text-anchor="middle" fill="#f4f4f5" font-size="15" font-weight="800" font-family="sans-serif">WHERE DID THE CHIP LAND? TAP BELOW</text>`),
  });
  return { frames, W, H, repeat: -1 };
}

function buildHeistFrames(sp) {
  const W = 500, H = 220;
  const kind = (sp.get('k') || 'crime').toUpperCase();
  const won = sp.get('w') === '1';
  const diff = Number(sp.get('d') || 0);
  const sub = sp.get('sub') || '';
  const frames = [];
  for (let f = 0; f < 8; f++) {
    const done = f === 7;
    const rot = f * 45;
    const sweepX = 36 + (f / 7) * 428;
    const accent = done ? (won ? '#22c55e' : '#e11d48') : '#a855f7';
    const title = done ? (won ? `CLEAN HIT  +${num(diff)} CHIPS` : `BUSTED  -${num(Math.abs(diff))} CHIPS`) : 'BYPASSING SECURITY...';
    frames.push({
      delay: done ? 4500 : 130,
      svg: darkFrame(W, H, kind, accent, `
        <g transform="translate(106,112)">
          <circle r="44" fill="#101014" stroke="${accent}" stroke-width="3"/>
          <circle r="30" fill="none" stroke="#3f3f4e" stroke-width="2" stroke-dasharray="6 4"/>
          <g transform="rotate(${rot})"><line x1="0" y1="-38" x2="0" y2="38" stroke="${accent}" stroke-width="3"/><line x1="-38" y1="0" x2="38" y2="0" stroke="${accent}" stroke-width="3"/></g>
          <circle r="10" fill="${accent}"/>
        </g>
        ${!done ? `<line x1="${sweepX}" y1="42" x2="${sweepX}" y2="180" stroke="#e11d48" stroke-width="2" opacity="0.65"/>` : ''}
        <text x="178" y="96" fill="#9ca3af" font-size="12" font-weight="700" font-family="sans-serif">${done ? (won ? 'STATUS: CLEAR' : 'STATUS: ALARM TRIPPED') : 'LOCK TUMBLERS'}</text>
        <text x="178" y="130" fill="${done ? accent : '#f4f4f5'}" font-size="22" font-weight="800" font-family="sans-serif">${esc(title)}</text>
        <text x="178" y="158" fill="#a1a1aa" font-size="13" font-family="sans-serif">${esc(sub.slice(0, 42))}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildBlackjackSvg(sp) {
  const W = 540, H = 290;
  const pCards = (sp.get('p') || 'AS,9H').split(',').filter(Boolean);
  const dCards = (sp.get('d') || 'KH,??').split(',').filter(Boolean);
  const pVal = sp.get('pv') || '?';
  const dVal = sp.get('dv') || '?';
  const st = sp.get('st') || 'play';
  const bet = Number(sp.get('b') || 100);
  const accent = st === 'win' || st === 'bj' ? '#22c55e' : st === 'lose' || st === 'bust' ? '#e11d48' : st === 'push' ? '#eab308' : '#a855f7';
  const banner = st === 'bj' ? `BLACKJACK  +${num(Math.floor(bet * 1.5))}` : st === 'win' ? `YOU WIN  +${num(bet)}` : st === 'push' ? 'PUSH  (REFUNDED)' : st === 'bust' ? `BUST  -${num(bet)}` : st === 'lose' ? `DEALER WINS  -${num(bet)}` : `BET ${num(bet)} CHIPS  -  YOUR MOVE`;
  return darkFrame(W, H, 'ALLEY 21  -  BLACKJACK', accent, `
    <text x="26" y="56" fill="#9ca3af" font-size="12" font-weight="700" font-family="sans-serif">DEALER (${esc(dVal)})</text>
    ${dCards.slice(0, 6).map((c, i) => drawPlayingCard(26 + i * 76, 64, c)).join('')}
    <text x="26" y="182" fill="#9ca3af" font-size="12" font-weight="700" font-family="sans-serif">YOU (${esc(pVal)})</text>
    ${pCards.slice(0, 6).map((c, i) => drawPlayingCard(26 + i * 76, 190, c)).join('')}
    <rect x="334" y="16" width="186" height="28" rx="6" fill="#0d0d11" stroke="${accent}" stroke-width="1.5"/>
    <text x="427" y="34" text-anchor="middle" fill="${accent}" font-size="11" font-weight="800" font-family="sans-serif">${esc(banner)}</text>
  `);
}

function buildDailyFrames(sp) {
  const W = 500, H = 220;
  const streak = clamp(Number(sp.get('s') || 1), 1, 7);
  const pay = Number(sp.get('p') || 150);
  const frames = [];
  for (let f = 0; f < 8; f++) {
    const done = f === 7;
    const lit = Math.min(streak, Math.ceil(((f + 1) / 7) * streak));
    const boxes = [1, 2, 3, 4, 5, 6, 7].map((day, idx) => {
      const bx = 26 + idx * 65;
      const isLit = day <= lit, isToday = day === streak && done;
      const fill = isToday ? '#d97706' : isLit ? '#fef3c7' : '#f5f0e6';
      const stroke = isToday ? '#92400e' : isLit ? '#f59e0b' : '#d6cbb8';
      const fg = isToday ? '#ffffff' : isLit ? '#92400e' : '#a8a29e';
      return `<rect x="${bx}" y="68" width="56" height="68" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="${isToday ? 2.5 : 1.5}"/>
        <text x="${bx + 28}" y="94" text-anchor="middle" fill="${fg}" font-size="11" font-weight="700" font-family="sans-serif">DAY</text>
        <text x="${bx + 28}" y="120" text-anchor="middle" fill="${fg}" font-size="22" font-weight="800" font-family="sans-serif">${day}</text>`;
    }).join('');
    frames.push({
      delay: done ? 4500 : 130,
      svg: brightFrame(W, H, `DAILY STREAK  ${streak}/7`, '#d97706', `${boxes}<text x="26" y="182" fill="#1c1917" font-size="22" font-weight="800" font-family="sans-serif">${done ? `+${num(pay)} CHIPS CLAIMED` : 'CHECKING STREAK...'}</text>`),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildWorkFrames(sp) {
  const W = 500, H = 220;
  const pay = Number(sp.get('p') || 160);
  const sub = sp.get('sub') || 'shift finished';
  const frames = [];
  for (let f = 0; f < 8; f++) {
    const done = f === 7;
    const pct = Math.round(((f + 1) / 8) * 100);
    const wheels = [0, 1, 2].map((i) => iconCheese(((70 + i * 150 + f * 38) % 440) + 30, 94, 0.72)).join('');
    frames.push({
      delay: done ? 4500 : 130,
      svg: brightFrame(W, H, 'BURROW SHIFT', '#15803d', `
        <rect x="26" y="114" width="448" height="12" rx="6" fill="#e7decb"/>
        <rect x="26" y="114" width="${Math.round(448 * (pct / 100))}" height="12" rx="6" fill="#16a34a"/>
        ${wheels}
        <text x="26" y="166" fill="#1c1917" font-size="22" font-weight="800" font-family="sans-serif">${done ? `+${num(pay)} CHIPS PAID` : `SHIFT ${pct}%`}</text>
        <text x="26" y="190" fill="#57534e" font-size="13" font-family="sans-serif">${esc(sub.slice(0, 56))}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildForageFrames(sp) {
  const W = 500, H = 220;
  const tier = (sp.get('t') || 'common').toLowerCase();
  const pay = Number(sp.get('p') || 120);
  const accent = tier === 'legend' ? '#d97706' : tier === 'rare' ? '#0284c7' : '#15803d';
  const label = tier === 'legend' ? 'GOLDEN CHEDDAR' : tier === 'rare' ? 'AGED GOUDA' : 'FRESH CRUMBS';
  const frames = [];
  for (let f = 0; f < 8; f++) {
    const done = f === 7;
    frames.push({
      delay: done ? 4500 : 125,
      svg: brightFrame(W, H, 'BURROW FORAGE', accent, `
        <circle cx="112" cy="116" r="52" fill="#f5efe2" stroke="#dfd4be" stroke-width="2"/>
        ${!done ? `<circle cx="112" cy="116" r="${14 + f * 6}" fill="none" stroke="${accent}" stroke-width="2.5" opacity="${(1 - f / 8).toFixed(2)}"/>` : iconCheese(112, 118, tier === 'legend' ? 1.15 : 0.95, tier === 'rare' ? '#38bdf8' : '#f59e0b', accent)}
        <text x="190" y="96" fill="#78716c" font-size="12" font-weight="700" font-family="sans-serif">${done ? 'FOUND' : 'SEARCHING FLOORBOARDS...'}</text>
        <text x="190" y="128" fill="${done ? accent : '#1c1917'}" font-size="24" font-weight="800" font-family="sans-serif">${done ? label : '...'}</text>
        <text x="190" y="160" fill="#1c1917" font-size="18" font-weight="800" font-family="sans-serif">${done ? `+${num(pay)} CHIPS` : ''}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildVaultFrames(sp) {
  const W = 500, H = 220;
  const isDep = sp.get('a') !== 'withdraw';
  const amt = Number(sp.get('amt') || 0);
  const fromV = Number(sp.get('from') || 0);
  const toV = Number(sp.get('to') || 0);
  const cap = Math.max(1, Number(sp.get('cap') || 2500));
  const accent = isDep ? '#15803d' : '#38bdf8';
  const frames = [];
  for (let f = 0; f < 8; f++) {
    const curV = Math.round(fromV + (toV - fromV) * (f / 7));
    const barW = Math.round(280 * clamp(curV / cap, 0, 1));
    const rot = isDep ? f * 26 : -f * 26;
    const body = `
      <g transform="translate(96,114)">
        <circle r="42" fill="${isDep ? '#f5efe2' : '#0d0d11'}" stroke="${accent}" stroke-width="3"/>
        <g transform="rotate(${rot})"><line x1="-26" y1="0" x2="26" y2="0" stroke="${accent}" stroke-width="4" stroke-linecap="round"/><line x1="0" y1="-26" x2="0" y2="26" stroke="${accent}" stroke-width="4" stroke-linecap="round"/></g>
        <circle r="9" fill="${accent}"/>
      </g>
      <text x="166" y="88" fill="${isDep ? '#78716c' : '#9ca3af'}" font-size="12" font-weight="700" font-family="sans-serif">${isDep ? 'LOCKED IN VAULT' : 'PULLED TO WALLET'}</text>
      <text x="166" y="122" fill="${isDep ? '#1c1917' : '#f4f4f5'}" font-size="26" font-weight="800" font-family="sans-serif">${isDep ? '+' : '-'}${num(amt)} CHIPS</text>
      <rect x="166" y="142" width="280" height="14" rx="7" fill="${isDep ? '#e7decb' : '#262633'}"/>
      <rect x="166" y="142" width="${barW}" height="14" rx="7" fill="${accent}"/>
      <text x="166" y="178" fill="${isDep ? '#57534e' : '#a1a1aa'}" font-size="13" font-weight="700" font-family="sans-serif">VAULT: ${num(curV)} / ${num(cap)}</text>
    `;
    frames.push({
      delay: f === 7 ? 4500 : 125,
      svg: isDep ? brightFrame(W, H, 'VAULT DEPOSIT', accent, body) : darkFrame(W, H, 'VAULT WITHDRAW', accent, body),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildRodentFallbackSvg(sp) {
  const W = 520, H = 260;
  const name = sp.get('name') || 'Wild Rat';
  const tier = (sp.get('tier') || 'common').toLowerCase();
  const cap = sp.get('cap') || 'spotted in the burrow';
  const accent = TIER_COLORS[tier] || '#78716c';
  const dark = ['epic', 'mythic', 'legendary', 'secret'].includes(tier);
  const body = `
    <circle cx="118" cy="136" r="64" fill="${dark ? '#1d1d26' : '#f3ece0'}" stroke="${accent}" stroke-width="3"/>
    ${iconRat(118, 138, 1.85)}
    <rect x="208" y="64" width="${tier.length * 10 + 24}" height="24" rx="12" fill="${accent}"/>
    <text x="${208 + (tier.length * 10 + 24) / 2}" y="80" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="800" font-family="sans-serif">${esc(tier.toUpperCase())}</text>
    <text x="208" y="128" fill="${dark ? '#f4f4f5' : '#1c1917'}" font-size="28" font-weight="800" font-family="sans-serif">${esc(name.slice(0, 22))}</text>
    <text x="208" y="158" fill="${dark ? '#a1a1aa' : '#57534e'}" font-size="14" font-family="sans-serif">${esc(cap.slice(0, 42))}</text>
    <text x="208" y="196" fill="${accent}" font-size="13" font-weight="700" font-family="sans-serif">TAP THE REAL GRAB BUTTON BELOW</text>
  `;
  return dark ? darkFrame(W, H, 'WILD ENCOUNTER', accent, body) : brightFrame(W, H, 'WILD ENCOUNTER', accent, body);
}

function buildMarketGifFrames(biasMap) {
  const W = 580, H = 370;
  const hr = Math.floor(Date.now() / 3600000);
  const minsLeft = 60 - Math.floor((Date.now() % 3600000) / 60000);
  const series = STOCKS.map((s) => {
    const hist = [];
    for (let i = 11; i >= 0; i--) hist.push(getStockPriceAt(s, hr - i, biasMap));
    const cur = hist[hist.length - 1], prev = hist[hist.length - 2];
    const pct = prev > 0 ? Math.round(((cur - prev) / prev) * 100) : 0;
    return { ...s, hist, cur, pct, minP: Math.min(...hist), maxP: Math.max(...hist) };
  });

  const frames = [];
  for (let f = 0; f < 4; f++) {
    const visiblePts = 12;
    const pulseR = f === 0 ? 4.5 : f === 1 ? 6.5 : f === 2 ? 8 : 5.5;
    const cards = series.map((s, idx) => {
      const x = 22 + (idx % 2) * 274, y = 74 + Math.floor(idx / 2) * 136;
      const span = Math.max(1, s.maxP - s.minP);
      const pctCol = s.pct >= 0 ? '#22c55e' : '#f43f5e';
      const pctBg = s.pct >= 0 ? '#052e16' : '#4c0519';
      const coords = s.hist.slice(0, visiblePts).map((p, i) => [x + 14 + (i / 11) * 234, y + 108 - ((p - s.minP) / span) * 48]);
      const ptsStr = coords.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
      const [lastX, lastY] = coords[coords.length - 1];
      return `
        <rect x="${x}" y="${y}" width="262" height="124" rx="10" fill="#17171f" stroke="#2a2a38"/>
        <line x1="${x + 14}" y1="${y + 66}" x2="${x + 248}" y2="${y + 66}" stroke="#242432" stroke-dasharray="3 3"/>
        <line x1="${x + 14}" y1="${y + 90}" x2="${x + 248}" y2="${y + 90}" stroke="#242432" stroke-dasharray="3 3"/>
        <text x="${x + 14}" y="${y + 24}" fill="#e4e4e7" font-size="14" font-weight="700" font-family="sans-serif">${esc(s.name)}</text>
        <text x="${x + 14}" y="${y + 46}" fill="${s.color}" font-size="20" font-weight="800" font-family="sans-serif">${num(s.cur)} chips</text>
        <rect x="${x + 194}" y="${y + 11}" width="54" height="22" rx="6" fill="${pctBg}"/>
        <text x="${x + 221}" y="${y + 26}" text-anchor="middle" fill="${pctCol}" font-size="12" font-weight="800" font-family="sans-serif">${s.pct >= 0 ? '+' : ''}${s.pct}%</text>
        <text x="${x + 248}" y="${y + 46}" text-anchor="end" fill="#71717a" font-size="10" font-family="sans-serif">${s.minP}-${s.maxP}</text>
        <polyline fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${ptsStr}"/>
        <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="${pulseR}" fill="${s.color}" opacity="${f === 2 ? 0.25 : 0.45}"/>
        <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="3.5" fill="#ffffff"/>
      `;
    }).join('');
    frames.push({
      delay: 650,
      svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
        <rect width="${W}" height="${H}" rx="16" fill="#0f0f13"/>
        <rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="12" fill="none" stroke="#262634" stroke-width="1.5"/>
        <circle cx="30" cy="36" r="5" fill="${f % 2 === 0 ? '#22c55e' : '#15803d'}"/>
        <text x="44" y="42" fill="#f4f4f5" font-size="20" font-weight="800" font-family="sans-serif">Cheese Market</text>
        <text x="556" y="40" text-anchor="end" fill="#a1a1aa" font-size="12" font-weight="700" font-family="sans-serif">12H LIVE  |  NEXT TICK ${minsLeft}M</text>
        ${cards}
        <text x="24" y="356" fill="#71717a" font-size="11" font-family="sans-serif">trade anytime with /market buy or /market sell</text>
      </svg>`,
    });
  }
  return { frames, W, H, repeat: 0 };
}

function buildStaticSvg(view, data) {
  const W = 720;

  if (view === 'shop') {
    const items = (data.shopItems || []).slice(0, 6);
    const H = 120 + Math.max(1, items.length) * 52;
    const rows = items.map((it, i) => {
      const y = 84 + i * 50;
      const stockTxt = Number(it.stock) < 0 ? 'in stock' : `${it.stock} left`;
      return `
        <rect x="28" y="${y}" width="664" height="42" rx="8" fill="#ffffff" stroke="#e4dac8"/>
        <text x="46" y="${y + 18}" fill="#1c1917" font-size="14" font-weight="700" font-family="sans-serif">${esc(it.name)} [${esc(stockTxt)}]</text>
        <text x="46" y="${y + 34}" fill="#78716c" font-size="11" font-family="sans-serif">${esc(String(it.description || '').slice(0, 66))}</text>
        <text x="676" y="${y + 26}" text-anchor="end" fill="#b45309" font-size="14" font-weight="800" font-family="sans-serif">${num(it.price)} chips</text>
      `;
    }).join('');
    return `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${W}" height="${H}" rx="16" fill="#f7f2e8"/>
      <rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="12" fill="none" stroke="#e2d8c5" stroke-width="1.5"/>
      <text x="28" y="48" fill="#1c1917" font-size="24" font-weight="800" font-family="sans-serif">Cheese Shop</text>
      <text x="692" y="46" text-anchor="end" fill="#78716c" font-size="12" font-weight="700" font-family="sans-serif">RUN /SHOP TO BROWSE ALL</text>
      ${rows || '<text x="28" y="110" fill="#78716c" font-size="14" font-family="sans-serif">open /shop to browse</text>'}
    </svg>`;
  }

  if (view === 'board') {
    const H = 440;
    const crown = data.crown || {};
    const rows = (data.leaders || []).slice(0, 7).map((r, i) => {
      const y = 84 + i * 47;
      const rankCol = i === 0 ? '#b45309' : i === 1 ? '#57534e' : i === 2 ? '#c2410c' : '#a8a29e';
      const tags = [];
      if (crown.holder_id && crown.holder_id === r.id) tags.push('CROWN');
      if (r.bounty > 0) tags.push(`BOUNTY ${num(r.bounty)}`);
      const tagStr = tags.length ? `  [${tags.join(' | ')}]` : '';
      return `
        <rect x="28" y="${y}" width="664" height="39" rx="8" fill="#ffffff" stroke="#e4dac8"/>
        <text x="46" y="${y + 25}" fill="${rankCol}" font-size="15" font-weight="800" font-family="sans-serif">#${i + 1}</text>
        <text x="86" y="${y + 25}" fill="#1c1917" font-size="14" font-weight="700" font-family="sans-serif">${esc(r.name.slice(0, 20))}${esc(tagStr)}</text>
        <text x="676" y="${y + 25}" text-anchor="end" fill="#b45309" font-size="15" font-weight="800" font-family="sans-serif">${num(r.total)} chips</text>
      `;
    }).join('');
    return `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${W}" height="${H}" rx="16" fill="#f7f2e8"/>
      <rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="12" fill="none" stroke="#e2d8c5" stroke-width="1.5"/>
      <text x="28" y="48" fill="#1c1917" font-size="24" font-weight="800" font-family="sans-serif">Richest Rats</text>
      <text x="692" y="46" text-anchor="end" fill="#78716c" font-size="12" font-weight="700" font-family="sans-serif">WALLET + VAULT</text>
      ${rows || '<text x="28" y="130" fill="#78716c" font-size="15" font-family="sans-serif">nobody has chips yet</text>'}
    </svg>`;
  }

  // Wallet view: Bright cream if honest/neutral, dark carbon if outlaw
  const H = 390;
  const u = data.user;
  const crown = data.crown || {};
  const wallet = Number(u.wallet || 0), vault = Number(u.vault || 0), cap = Math.max(1, Number(u.vault_cap || 2500));
  const barW = Math.round(628 * clamp(vault / cap, 0, 1));
  const karma = Number(u.karma || 0), bounty = Number(u.bounty || 0);
  const isOutlaw = karma <= -5;
  const isCrown = Boolean(crown.holder_id && u.user_id && crown.holder_id === u.user_id);
  const burrow = BURROWS[Math.min(BURROWS.length - 1, Number(u.burrow_level || 0))];

  const bg = isOutlaw ? '#101014' : '#f7f2e8';
  const card = isOutlaw ? '#18181f' : '#ffffff';
  const stroke = isOutlaw ? '#2b2b38' : '#e2d8c5';
  const ink = isOutlaw ? '#f4f4f5' : '#1c1917';
  const muted = isOutlaw ? '#9ca3af' : '#78716c';
  const accent = karma >= 5 ? '#15803d' : isOutlaw ? '#a855f7' : '#d97706';
  const karmaStr = karma >= 5 ? `honest (${karma})` : isOutlaw ? `outlaw (${karma})` : `neutral (${karma})`;
  const displayName = (data.name || u.username || 'member').slice(0, 20);

  const hr = Math.floor(Date.now() / 3600000);
  const portfolio = u.portfolio && typeof u.portfolio === 'object' ? u.portfolio : {};
  let stockVal = 0;
  for (const s of STOCKS) {
    const q = Number(portfolio[s.id] || 0);
    if (q > 0) stockVal += q * getStockPriceAt(s, hr, data.biasMap);
  }

  const avatarBlock = data.avatarUri
    ? `<defs><clipPath id="av"><circle cx="62" cy="58" r="28"/></clipPath></defs>
       <circle cx="62" cy="58" r="30" fill="${accent}"/>
       <image href="${data.avatarUri}" xlink:href="${data.avatarUri}" x="34" y="30" width="56" height="56" clip-path="url(#av)" preserveAspectRatio="xMidYMid slice"/>`
    : `<circle cx="62" cy="58" r="28" fill="${card}" stroke="${accent}" stroke-width="2.5"/>
       <text x="62" y="66" text-anchor="middle" fill="${ink}" font-size="22" font-weight="800" font-family="sans-serif">${esc(displayName.charAt(0).toUpperCase())}</text>`;

  const badges = [];
  if (isCrown) badges.push({ text: 'CROWN', bg: isOutlaw ? '#422006' : '#fef3c7', fg: '#b45309' });
  if (bounty > 0) badges.push({ text: `BOUNTY ${num(bounty)}`, bg: isOutlaw ? '#4c0519' : '#fee2e2', fg: '#dc2626' });
  badges.push({ text: burrow.name.toUpperCase(), bg: card, fg: isOutlaw ? '#d4d4d8' : burrow.accent });

  let bx = 690;
  const badgeSvg = badges.map((b) => {
    const bw = b.text.length * 7.6 + 18;
    bx -= bw;
    const out = `<rect x="${bx}" y="36" width="${bw}" height="24" rx="12" fill="${b.bg}" stroke="${b.fg}" stroke-opacity="0.45"/>
      <text x="${bx + bw / 2}" y="52" text-anchor="middle" fill="${b.fg}" font-size="11" font-weight="700" font-family="sans-serif">${esc(b.text)}</text>`;
    bx -= 8;
    return out;
  }).join('');

  return `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
    <rect width="${W}" height="${H}" rx="18" fill="${bg}"/>
    <rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="14" fill="none" stroke="${stroke}" stroke-width="1.5"/>
    ${avatarBlock}
    <text x="106" y="55" fill="${ink}" font-size="24" font-weight="800" font-family="sans-serif">${esc(displayName)}</text>
    <text x="106" y="76" fill="${accent}" font-size="13" font-weight="700" font-family="sans-serif">${esc(karmaStr)}  |  ${u.total_catches || 0} caught</text>
    ${badgeSvg}

    <rect x="30" y="102" width="210" height="86" rx="10" fill="${card}" stroke="${stroke}"/>
    <text x="46" y="126" fill="${muted}" font-size="11" font-weight="700" font-family="sans-serif">WALLET</text>
    <text x="46" y="168" fill="${isOutlaw ? '#eab308' : '#b45309'}" font-size="27" font-weight="800" font-family="sans-serif">${num(wallet)}</text>

    <rect x="255" y="102" width="210" height="86" rx="10" fill="${card}" stroke="${stroke}"/>
    <text x="271" y="126" fill="${muted}" font-size="11" font-weight="700" font-family="sans-serif">VAULT</text>
    <text x="271" y="168" fill="${ink}" font-size="27" font-weight="800" font-family="sans-serif">${num(vault)}</text>

    <rect x="480" y="102" width="210" height="86" rx="10" fill="${card}" stroke="${stroke}"/>
    <text x="496" y="126" fill="${muted}" font-size="11" font-weight="700" font-family="sans-serif">STOCKS</text>
    <text x="496" y="168" fill="${isOutlaw ? '#38bdf8' : '#0284c7'}" font-size="27" font-weight="800" font-family="sans-serif">${num(stockVal)}</text>

    <rect x="30" y="204" width="660" height="62" rx="10" fill="${card}" stroke="${stroke}"/>
    <text x="46" y="226" fill="${muted}" font-size="12" font-weight="700" font-family="sans-serif">VAULT SPACE</text>
    <text x="674" y="226" text-anchor="end" fill="${ink}" font-size="12" font-weight="700" font-family="sans-serif">${num(vault)} / ${num(cap)}</text>
    <rect x="46" y="240" width="628" height="11" rx="5.5" fill="${isOutlaw ? '#262634' : '#e7decb'}"/>
    <rect x="46" y="240" width="${barW}" height="11" rx="5.5" fill="${accent}"/>

    <rect x="30" y="282" width="660" height="78" rx="10" fill="${card}" stroke="${stroke}"/>
    <text x="46" y="310" fill="${ink}" font-size="13" font-weight="600" font-family="sans-serif">padlocks: ${u.padlocks || 0}  |  crumbs: ${u.lucky_crumbs || 0}  |  alibis: ${u.fake_alibis || 0}</text>
    <text x="674" y="310" text-anchor="end" fill="${muted}" font-size="12" font-family="sans-serif">word ${u.word_clean_streak || 0}/10  |  count ${u.count_clean_streak || 0}/15</text>
    <text x="46" y="340" fill="${isOutlaw ? '#c084fc' : '#7e22ce'}" font-size="12" font-weight="600" font-family="sans-serif">black market: ${u.bolt_cutters || 0} cutters  |  ${u.loaded_dice || 0} loaded dice  |  ${u.tax_dodges || 0} tax dodge</text>
  </svg>`;
}


// ===== NEW ANIMATED RENDERERS (INV, SHOP, DIG, HAGGLE, KITCHEN, SAFE, DUEL, SQUAD) =====
function buildInvFrames(sp) {
  const W = 540, H = 230;
  const tab = (sp.get('tab') || 'items').toLowerCase();
  const name = (sp.get('n') || 'member').slice(0, 18);
  const dark = sp.get('dark') === '1';
  const fwrap = (tag, accent, body) => (dark ? darkFrame(W, H, tag, accent, body) : brightFrame(W, H, tag, accent, body));
  const ink = dark ? '#f4f4f5' : '#1c1917';
  const muted = dark ? '#9ca3af' : '#78716c';
  const boxBg = dark ? '#1a1a23' : '#f7f2e8';
  const boxStroke = dark ? '#2e2e3d' : '#e2d8c5';

  if (tab === 'zoo') {
    const disc = Number(sp.get('disc') || 0), tot = Math.max(1, Number(sp.get('tot') || 20));
    const cat = Number(sp.get('cat') || 0), score = Number(sp.get('sc') || 0);
    const fast = sp.get('fast') || '-';
    const frames = [];
    for (let f = 0; f < 6; f++) {
      const pct = clamp((disc / tot) * ((f + 1) / 6), 0, 1);
      const barW = Math.round(320 * pct);
      const bob = f % 2 === 0 ? -3 : 2;
      frames.push({
        delay: f === 5 ? 1600 : 120,
        svg: fwrap(`${name.toUpperCase()}  -  RODENT ZOO`, '#0284c7', `
          <circle cx="96" cy="118" r="48" fill="${boxBg}" stroke="#0284c7" stroke-width="2.5"/>
          ${iconRat(96, 120 + bob, 1.45)}
          <text x="172" y="74" fill="${muted}" font-size="11" font-weight="700" font-family="sans-serif">DEX PROGRESS</text>
          <text x="492" y="74" text-anchor="end" fill="#0284c7" font-size="13" font-weight="800" font-family="sans-serif">${disc} / ${tot} SPECIES</text>
          <rect x="172" y="84" width="320" height="12" rx="6" fill="${boxStroke}"/>
          <rect x="172" y="84" width="${barW}" height="12" rx="6" fill="#0284c7"/>
          <rect x="172" y="114" width="100" height="68" rx="9" fill="${boxBg}" stroke="${boxStroke}"/>
          <text x="184" y="135" fill="${muted}" font-size="10" font-weight="700" font-family="sans-serif">CAUGHT</text>
          <text x="184" y="166" fill="${ink}" font-size="22" font-weight="800" font-family="sans-serif">${num(cat)}</text>
          <rect x="282" y="114" width="100" height="68" rx="9" fill="${boxBg}" stroke="${boxStroke}"/>
          <text x="294" y="135" fill="${muted}" font-size="10" font-weight="700" font-family="sans-serif">SCORE</text>
          <text x="294" y="166" fill="#d97706" font-size="20" font-weight="800" font-family="sans-serif">${num(score)}</text>
          <rect x="392" y="114" width="100" height="68" rx="9" fill="${boxBg}" stroke="${boxStroke}"/>
          <text x="404" y="135" fill="${muted}" font-size="10" font-weight="700" font-family="sans-serif">FASTEST</text>
          <text x="404" y="166" fill="#16a34a" font-size="18" font-weight="800" font-family="sans-serif">${esc(fast)}</text>
        `),
      });
    }
    return { frames, W, H, repeat: -1 };
  }

  if (tab === 'ach') {
    const unlocked = Number(sp.get('u') || 0), total = Math.max(1, Number(sp.get('t2') || 7));
    const frames = [];
    for (let f = 0; f < 6; f++) {
      const lit = Math.min(unlocked, Math.ceil(((f + 1) / 6) * unlocked));
      const badges = Array.from({ length: total }, (_, i) => {
        const bx = 34 + i * 68;
        const on = i < lit;
        return `<rect x="${bx}" y="82" width="56" height="64" rx="10" fill="${on ? '#fef3c7' : boxBg}" stroke="${on ? '#d97706' : boxStroke}" stroke-width="${on ? 2 : 1.5}"/>
          ${on ? iconCrown(bx + 28, 114, 0.62) : `<circle cx="${bx + 28}" cy="114" r="10" fill="${boxStroke}"/>`}`;
      }).join('');
      frames.push({
        delay: f === 5 ? 1600 : 120,
        svg: fwrap(`${name.toUpperCase()}  -  ACHIEVEMENTS`, '#15803d', `
          ${badges}
          <text x="34" y="186" fill="${ink}" font-size="20" font-weight="800" font-family="sans-serif">${unlocked} / ${total} UNLOCKED</text>
        `),
      });
    }
    return { frames, W, H, repeat: -1 };
  }

  const wallet = Number(sp.get('w') || 0), vault = Number(sp.get('v') || 0);
  const crates = Number(sp.get('cr') || 0), lures = Number(sp.get('lu') || 0), gear = Number(sp.get('gr') || 0);
  const frames = [];
  for (let f = 0; f < 6; f++) {
    const pulse = 0.4 + 0.55 * Math.abs(Math.sin((f / 5) * Math.PI));
    const bob = f % 2 === 0 ? -3 : 2;
    frames.push({
      delay: f === 5 ? 1500 : 140,
      svg: fwrap(`${name.toUpperCase()}  -  INVENTORY`, '#d97706', `
        <g transform="translate(88,${118 + bob})">
          <rect x="-36" y="-30" width="72" height="60" rx="10" fill="${dark ? '#231e18' : '#fef3c7'}" stroke="#d97706" stroke-width="2.5"/>
          <line x1="-36" y1="-6" x2="36" y2="-6" stroke="#d97706" stroke-width="2.5"/>
          <rect x="-10" y="-13" width="20" height="14" rx="3" fill="#d97706"/>
          <circle cx="0" cy="-42" r="5" fill="#f59e0b" opacity="${pulse.toFixed(2)}"/>
        </g>
        <rect x="162" y="54" width="168" height="66" rx="9" fill="${boxBg}" stroke="${boxStroke}"/>
        <text x="176" y="75" fill="${muted}" font-size="10" font-weight="700" font-family="sans-serif">WALLET</text>
        <text x="176" y="106" fill="#d97706" font-size="22" font-weight="800" font-family="sans-serif">${num(wallet)}</text>
        <rect x="342" y="54" width="168" height="66" rx="9" fill="${boxBg}" stroke="${boxStroke}"/>
        <text x="356" y="75" fill="${muted}" font-size="10" font-weight="700" font-family="sans-serif">VAULT</text>
        <text x="356" y="106" fill="${ink}" font-size="22" font-weight="800" font-family="sans-serif">${num(vault)}</text>
        <rect x="162" y="132" width="108" height="64" rx="9" fill="${boxBg}" stroke="${boxStroke}"/>
        <text x="174" y="152" fill="${muted}" font-size="10" font-weight="700" font-family="sans-serif">GEAR</text>
        <text x="174" y="182" fill="${ink}" font-size="20" font-weight="800" font-family="sans-serif">${gear}</text>
        <rect x="282" y="132" width="108" height="64" rx="9" fill="${boxBg}" stroke="${boxStroke}"/>
        <text x="294" y="152" fill="${muted}" font-size="10" font-weight="700" font-family="sans-serif">CRATES</text>
        <text x="294" y="182" fill="#9333ea" font-size="20" font-weight="800" font-family="sans-serif">${crates}</text>
        <rect x="402" y="132" width="108" height="64" rx="9" fill="${boxBg}" stroke="${boxStroke}"/>
        <text x="414" y="152" fill="${muted}" font-size="10" font-weight="700" font-family="sans-serif">LURES</text>
        <text x="414" y="182" fill="#16a34a" font-size="20" font-weight="800" font-family="sans-serif">${lures}</text>
      `),
    });
  }
  return { frames, W, H, repeat: 0 };
}

function buildShopViewFrames(sp) {
  const W = 540, H = 200;
  const cat = (sp.get('cat') || 'gear').toLowerCase();
  const wallet = Number(sp.get('w') || 0);
  const page = Number(sp.get('pg') || 1), maxP = Number(sp.get('mp') || 1);
  const dark = cat === 'blackmarket';
  const titles = { gear: 'GEAR & UPGRADES', rodent: 'BAIT & CRATES', blackmarket: 'BLACK MARKET', roles: 'SERVER ROLES' };
  const accent = dark ? '#a855f7' : cat === 'rodent' ? '#0284c7' : '#d97706';
  const ink = dark ? '#f4f4f5' : '#1c1917';
  const muted = dark ? '#9ca3af' : '#78716c';
  const frames = [];

  for (let f = 0; f < 6; f++) {
    const scanX = 28 + f * 96;
    const bob = f % 2 === 0 ? -3 : 2;
    const icon = dark ? iconDiamond(88, 106 + bob, 1.25) : cat === 'rodent' ? iconRat(88, 108 + bob, 1.35) : cat === 'roles' ? iconCrown(88, 106 + bob, 1.25) : iconCheese(88, 106 + bob, 1.25);
    const body = `
      <circle cx="88" cy="108" r="46" fill="${dark ? '#1c1824' : '#f5efe2'}" stroke="${accent}" stroke-width="2.5"/>
      ${icon}
      <text x="162" y="84" fill="${ink}" font-size="26" font-weight="800" font-family="sans-serif">${esc(titles[cat] || 'CHEESE SHOP')}</text>
      <text x="162" y="114" fill="${accent}" font-size="18" font-weight="800" font-family="sans-serif">WALLET: ${num(wallet)} CHIPS</text>
      <text x="162" y="144" fill="${muted}" font-size="13" font-weight="700" font-family="sans-serif">PAGE ${page} / ${maxP}  |  TAP BUY #1-#4 BELOW</text>
      <rect x="${clamp(scanX, 24, 430)}" y="170" width="84" height="5" rx="2.5" fill="${accent}" opacity="0.8"/>
    `;
    frames.push({
      delay: 180,
      svg: dark ? darkFrame(W, H, 'BURROW STORE', accent, body) : brightFrame(W, H, 'BURROW STORE', accent, body),
    });
  }
  return { frames, W, H, repeat: 0 };
}

function buildDigFrames(sp) {
  const W = 500, H = 250;
  const opened = (sp.get('o') || '').split(',').filter(Boolean).map(Number);
  const rocks = (sp.get('r') || '').split(',').filter(Boolean).map(Number);
  const done = sp.get('done') === '1';
  const hitRock = done && opened.some((i) => rocks.includes(i));
  const pot = Number(sp.get('pot') || 0);
  const accent = hitRock ? '#e11d48' : done ? '#15803d' : '#d97706';
  const frames = [];

  for (let f = 0; f < 5; f++) {
    const lastIdx = opened.length ? opened[opened.length - 1] : -1;
    const cells = [];
    for (let i = 0; i < 9; i++) {
      const col = i % 3, row = Math.floor(i / 3);
      const x = 32 + col * 62, y = 52 + row * 58;
      const isOpen = opened.includes(i), isRock = rocks.includes(i);
      const pulse = i === lastIdx && f < 3 ? 2 : 0;
      let fill = '#efe7d6', stroke = '#d6c8ad', inner = `<text x="${x + 26}" y="${y + 32}" text-anchor="middle" fill="#a8a29e" font-size="15" font-weight="800" font-family="sans-serif">${i + 1}</text>`;
      if (isOpen && isRock) {
        fill = '#fee2e2'; stroke = '#e11d48';
        inner = `<polygon points="${x + 12},${y + 38} ${x + 26},${y + 12} ${x + 40},${y + 38}" fill="#57534e" stroke="#292524" stroke-width="2"/>`;
      } else if (isOpen) {
        fill = '#dcfce7'; stroke = '#16a34a';
        inner = iconCheese(x + 26, y + 28, 0.56);
      } else if (done && isRock) {
        fill = '#f5f0e6'; stroke = '#e11d48';
        inner = `<circle cx="${x + 26}" cy="${y + 26}" r="9" fill="#78716c"/>`;
      }
      cells.push(`<rect x="${x - pulse}" y="${y - pulse}" width="${52 + pulse * 2}" height="${48 + pulse * 2}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="2"/>${inner}`);
    }
    const statusTxt = hitRock ? 'HIT A ROCK!' : done ? `CASHED +${num(pot)}` : `BASKET: ${num(pot)} CHIPS`;
    frames.push({
      delay: f === 4 ? 1500 : 120,
      svg: brightFrame(W, H, 'GARDEN DIG  -  3X3', accent, `
        ${cells.join('')}
        <text x="236" y="92" fill="#78716c" font-size="12" font-weight="700" font-family="sans-serif">7 CHEESE  |  2 ROCKS</text>
        <text x="236" y="132" fill="${accent}" font-size="25" font-weight="800" font-family="sans-serif">${esc(statusTxt)}</text>
        <text x="236" y="166" fill="#57534e" font-size="13" font-family="sans-serif">${done ? 'round complete' : 'dig another plot or cash out'}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildHaggleFrames(sp) {
  const W = 500, H = 220;
  const offer = Number(sp.get('o') || 140), pat = clamp(Number(sp.get('p') ?? 3), 0, 3);
  const rd = Number(sp.get('r') || 1), st = sp.get('st') || 'play';
  const accent = st === 'win' ? '#15803d' : st === 'lose' ? '#e11d48' : '#d97706';
  const frames = [];
  for (let f = 0; f < 5; f++) {
    const shownOffer = st === 'play' ? Math.round(offer * (0.85 + 0.15 * ((f + 1) / 5))) : offer;
    const bars = [0, 1, 2].map((i) => {
      const on = i < pat;
      return `<rect x="${248 + i * 72}" y="138" width="62" height="14" rx="7" fill="${on ? '#16a34a' : '#e7decb'}"/>`;
    }).join('');
    frames.push({
      delay: f === 4 ? 1500 : 110,
      svg: brightFrame(W, H, `MARKET STALL  -  ROUND ${rd}/3`, accent, `
        <rect x="34" y="62" width="184" height="118" rx="12" fill="#fef3c7" stroke="#d97706" stroke-width="2"/>
        ${iconCheese(126, 122, 1.35)}
        <text x="248" y="80" fill="#78716c" font-size="12" font-weight="700" font-family="sans-serif">${st === 'win' ? 'DEAL CLOSED' : st === 'lose' ? 'BUYER WALKED' : 'BUYER OFFER'}</text>
        <text x="248" y="116" fill="${accent}" font-size="30" font-weight="800" font-family="sans-serif">${num(shownOffer)} CHIPS</text>
        ${bars}
        <text x="248" y="176" fill="#57534e" font-size="12" font-weight="700" font-family="sans-serif">PATIENCE: ${pat} / 3</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildKitchenFrames(sp) {
  const W = 500, H = 220;
  const ord = (sp.get('ord') || 'Fresh,Toasted,Herbs').split(',');
  const pk = (sp.get('pk') || '').split(',').filter(Boolean);
  const pay = Number(sp.get('pay') || 0);
  const done = pk.length >= 3;
  const accent = done ? (pay >= 300 ? '#15803d' : pay >= 150 ? '#d97706' : '#e11d48') : '#d97706';
  const frames = [];
  for (let f = 0; f < 5; f++) {
    const slots = [0, 1, 2].map((i) => {
      const bx = 32 + i * 150;
      const got = pk[i];
      const match = got && got === ord[i];
      const fill = !got ? '#f5f0e6' : match ? '#dcfce7' : '#fee2e2';
      const stroke = !got ? '#d6c8ad' : match ? '#16a34a' : '#e11d48';
      return `<rect x="${bx}" y="86" width="138" height="74" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="2"/>
        <text x="${bx + 69}" y="110" text-anchor="middle" fill="#78716c" font-size="10" font-weight="700" font-family="sans-serif">WANT: ${esc(ord[i] || '')}</text>
        <text x="${bx + 69}" y="142" text-anchor="middle" fill="#1c1917" font-size="18" font-weight="800" font-family="sans-serif">${esc(got || (i === pk.length && f % 2 === 0 ? '...' : '?'))}</text>`;
    }).join('');
    frames.push({
      delay: f === 4 ? 1500 : 130,
      svg: brightFrame(W, H, 'CHEESE KITCHEN', accent, `
        <text x="32" y="66" fill="#1c1917" font-size="16" font-weight="800" font-family="sans-serif">ORDER: ${esc(ord.join(' + '))}</text>
        ${slots}
        <text x="32" y="192" fill="${accent}" font-size="16" font-weight="800" font-family="sans-serif">${done ? `SERVED  +${num(pay)} CHIPS` : `STEP ${pk.length + 1} OF 3`}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildSafeFrames(sp) {
  const W = 500, H = 220;
  const cur = (sp.get('cur') || '').split(',').filter(Boolean);
  const left = Number(sp.get('left') ?? 4);
  const ex = Number(sp.get('ex') || 0), nr = Number(sp.get('nr') || 0);
  const st = sp.get('st') || 'play';
  const accent = st === 'win' ? '#22c55e' : st === 'lose' ? '#e11d48' : '#a855f7';
  const frames = [];
  for (let f = 0; f < 5; f++) {
    const boxes = [0, 1, 2].map((i) => {
      const bx = 40 + i * 96;
      const d = cur[i] || '_';
      const active = i === cur.length && st === 'play' && f % 2 === 0;
      return `<rect x="${bx}" y="68" width="80" height="84" rx="10" fill="#0d0d11" stroke="${active ? '#eab308' : accent}" stroke-width="${active ? 2.5 : 2}"/>
        <text x="${bx + 40}" y="122" text-anchor="middle" fill="#f4f4f5" font-size="34" font-weight="800" font-family="sans-serif">${esc(d)}</text>`;
    }).join('');
    frames.push({
      delay: f === 4 ? 1500 : 140,
      svg: darkFrame(W, H, 'VAULT SAFECRACK', accent, `
        ${boxes}
        <text x="348" y="88" fill="#9ca3af" font-size="11" font-weight="700" font-family="sans-serif">TRIES LEFT: ${left}</text>
        <circle cx="360" cy="116" r="7" fill="#22c55e"/><text x="376" y="121" fill="#e4e4e7" font-size="14" font-weight="700" font-family="sans-serif">${ex} EXACT</text>
        <circle cx="360" cy="144" r="7" fill="#eab308"/><text x="376" y="149" fill="#e4e4e7" font-size="14" font-weight="700" font-family="sans-serif">${nr} NEAR</text>
        <text x="40" y="186" fill="${accent}" font-size="14" font-weight="800" font-family="sans-serif">${st === 'lose' ? 'LOCKED OUT' : 'ENTER 3 UNIQUE DIGITS (1-4)'}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildDuelFrames(sp) {
  const W = 500, H = 230;
  const opened = (sp.get('o') || '').split(',').filter(Boolean).map(Number);
  const trap = Number(sp.get('tr') ?? -1);
  const pot = Number(sp.get('pot') || 200);
  const turn = (sp.get('tn') || 'player').slice(0, 16);
  const done = sp.get('done') === '1';
  const accent = done ? '#22c55e' : '#f59e0b';
  const frames = [];
  for (let f = 0; f < 5; f++) {
    const boxes = [0, 1, 2, 3, 4, 5].map((i) => {
      const col = i % 3, row = Math.floor(i / 3);
      const x = 36 + col * 146, y = 54 + row * 66;
      const isOpen = opened.includes(i), isTrap = done && i === trap;
      const fill = isTrap ? '#4c0519' : isOpen ? '#052e16' : '#1b1b24';
      const stroke = isTrap ? '#e11d48' : isOpen ? '#22c55e' : '#353548';
      const lbl = isTrap ? 'SNAP!' : isOpen ? 'CLEAR' : `BOX ${i + 1}`;
      return `<rect x="${x}" y="${y}" width="132" height="54" rx="9" fill="${fill}" stroke="${stroke}" stroke-width="2"/>
        <text x="${x + 66}" y="${y + 33}" text-anchor="middle" fill="${isTrap ? '#fda4af' : isOpen ? '#86efac' : '#f4f4f5'}" font-size="15" font-weight="800" font-family="sans-serif">${lbl}</text>`;
    }).join('');
    frames.push({
      delay: f === 4 ? 1500 : 120,
      svg: darkFrame(W, H, `MOUSETRAP DUEL  -  POT ${num(pot)} CHIPS`, accent, `
        ${boxes}
        <text x="${W / 2}" y="206" text-anchor="middle" fill="${accent}" font-size="15" font-weight="800" font-family="sans-serif">${done ? `WINNER: ${esc(turn.toUpperCase())}` : `TURN: ${esc(turn.toUpperCase())}`}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildSquadFrames(sp) {
  const W = 500, H = 220;
  const mode = sp.get('m') || 'exp';
  const p1 = (sp.get('n1') || 'Squad').slice(0, 16), p2 = (sp.get('n2') || 'Rival').slice(0, 16);
  const r1 = Number(sp.get('r1') || 100), r2 = Number(sp.get('r2') || 80);
  const pay = Number(sp.get('pay') || 0);
  const won = r1 >= r2;
  const frames = [];

  if (mode === 'battle') {
    const maxR = Math.max(1, r1, r2);
    for (let f = 0; f < 6; f++) {
      const prog = (f + 1) / 6;
      const w1 = Math.round(320 * (r1 / maxR) * prog), w2 = Math.round(320 * (r2 / maxR) * prog);
      const accent = f === 5 ? (won ? '#22c55e' : '#e11d48') : '#f59e0b';
      frames.push({
        delay: f === 5 ? 4500 : 135,
        svg: darkFrame(W, H, 'RODENT SQUAD CLASH', accent, `
          <text x="34" y="76" fill="#f4f4f5" font-size="14" font-weight="800" font-family="sans-serif">${esc(p1)} (${r1})</text>
          <rect x="34" y="84" width="320" height="16" rx="8" fill="#242430"/><rect x="34" y="84" width="${w1}" height="16" rx="8" fill="#22c55e"/>
          <text x="34" y="132" fill="#f4f4f5" font-size="14" font-weight="800" font-family="sans-serif">${esc(p2)} (${r2})</text>
          <rect x="34" y="140" width="320" height="16" rx="8" fill="#242430"/><rect x="34" y="140" width="${w2}" height="16" rx="8" fill="#e11d48"/>
          <text x="34" y="192" fill="${accent}" font-size="18" font-weight="800" font-family="sans-serif">${f === 5 ? (won ? `${esc(p1.toUpperCase())} WINS +${num(pay)}` : `${esc(p2.toUpperCase())} WINS +${num(pay)}`) : 'CLASHING...'}</text>
        `),
      });
    }
    return { frames, W, H, repeat: -1 };
  }

  for (let f = 0; f < 6; f++) {
    const xPos = 64 + f * 58;
    const done = f === 5;
    frames.push({
      delay: done ? 4500 : 130,
      svg: brightFrame(W, H, 'SQUAD EXPEDITION', '#15803d', `
        <rect x="32" y="114" width="436" height="10" rx="5" fill="#e7decb"/>
        <rect x="32" y="114" width="${Math.round(436 * ((f + 1) / 6))}" height="10" rx="5" fill="#16a34a"/>
        ${iconRat(xPos, 96, 0.9)}
        <text x="32" y="166" fill="#1c1917" font-size="22" font-weight="800" font-family="sans-serif">${done ? `RETURNED  +${num(pay)} CHIPS` : 'EXPLORING TUNNELS...'}</text>
        <text x="32" y="190" fill="#57534e" font-size="13" font-family="sans-serif">SQUAD POWER: ${num(r1)}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const anim = (searchParams.get('anim') || '').toLowerCase();

  if (anim === 'slots') { const g = buildSlotsFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'coin') { const g = buildCoinFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'dice') { const g = buildDiceFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'trap') { const g = buildTrapFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'cups') { const g = buildCupsFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'heist') { const g = buildHeistFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'daily') { const g = buildDailyFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'work') { const g = buildWorkFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'forage') { const g = buildForageFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'vault') { const g = buildVaultFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'bj') return renderPng(buildBlackjackSvg(searchParams));
  if (anim === 'rodent') return renderPng(buildRodentFallbackSvg(searchParams));
  if (anim === 'inv') { const g = buildInvFrames(searchParams); return renderPng(g.frames[g.frames.length - 1].svg); }
  if (anim === 'shopview') { const g = buildShopViewFrames(searchParams); return renderPng(g.frames[0].svg); }
  if (anim === 'dig') { const g = buildDigFrames(searchParams); return renderPng(g.frames[g.frames.length - 1].svg); }
  if (anim === 'haggle') { const g = buildHaggleFrames(searchParams); return renderPng(g.frames[g.frames.length - 1].svg); }
  if (anim === 'kitchen') { const g = buildKitchenFrames(searchParams); return renderPng(g.frames[g.frames.length - 1].svg); }
  if (anim === 'safe') { const g = buildSafeFrames(searchParams); return renderPng(g.frames[g.frames.length - 1].svg); }
  if (anim === 'duel') { const g = buildDuelFrames(searchParams); return renderPng(g.frames[g.frames.length - 1].svg); }
  if (anim === 'squad') { const g = buildSquadFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }

  const rawView = (searchParams.get('view') || 'wallet').toLowerCase();
  const view = ['wallet', 'board', 'shop', 'market'].includes(rawView) ? rawView : 'wallet';
  const settingsRows = await sb('economy_meta?key=eq.settings&select=val');
  const biasMap = (settingsRows && settingsRows[0] && settingsRows[0].val && settingsRows[0].val.market_bias) || {};

  if (view === 'market' || anim === 'market') {
    const g = buildMarketGifFrames(biasMap);
    return renderGif(g.frames, g.W, g.H, { repeat: g.repeat });
  }

  const uid = searchParams.get('uid') || '';
  const name = searchParams.get('name') || '';
  const avatarUrl = searchParams.get('avatar') || '';

  const data = {
    name,
    avatarUri: null,
    biasMap,
    crown: { holder_id: null, holder_name: null, price: 2000 },
    shopItems: [],
    user: { user_id: uid, wallet: 100, vault: 0, vault_cap: 2500, karma: 0, padlocks: 0, lucky_crumbs: 0, fake_alibis: 0, word_clean_streak: 0, count_clean_streak: 0, burrow_level: 0, bounty: 0, portfolio: {}, total_catches: 0 },
    leaders: [],
  };

  const crownRows = await sb('economy_meta?key=eq.crown&select=val');
  if (crownRows && crownRows[0] && crownRows[0].val) data.crown = crownRows[0].val;

  if (view === 'board') {
    const rows = await sb('economy_users?select=user_id,username,wallet,vault,bounty&limit=50');
    data.leaders = (rows || [])
      .map((r) => ({ id: r.user_id, name: r.username || 'member', total: Number(r.wallet || 0) + Number(r.vault || 0), bounty: Number(r.bounty || 0) }))
      .sort((a, b) => b.total - a.total);
  } else if (view === 'shop') {
    data.shopItems = await sb('shop_items?enabled=eq.true&order=sort_order.asc&limit=6');
  } else if (view === 'wallet') {
    const [rows, avUri] = await Promise.all([
      uid ? sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}&select=*`) : Promise.resolve([]),
      fetchAvatarDataUri(avatarUrl),
    ]);
    if (rows && rows[0]) data.user = rows[0];
    data.avatarUri = avUri;
  }

  return renderPng(buildStaticSvg(view, data));
}
