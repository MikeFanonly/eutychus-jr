// Visual Card & Animated GIF Engine for Eutychus Jr. v5 (Mike's Fanclub Edition)
// Bright warm creamy-cheddar theme for /earn (positive side) & honest players;
// Deep espresso + cheddar/neon theme for /shady (negative side) & outlaw players.
// Zero left stripes, full-res wide canvases for Discord Components V2 Media Gallery, built-in vector font.

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;

const BURROWS = [
  { name: 'Cardboard Box', accent: '#b45309' },
  { name: 'Sewer Pipe', accent: '#0284c7' },
  { name: 'Pantry Loft', accent: '#d97706' },
  { name: 'Cheese Penthouse', accent: '#ffb703' },
];

const STOCKS = [
  { id: 'crumb', name: 'Crumb Coin', base: 120, vol: 0.24, color: '#38bdf8' },
  { id: 'gouda', name: 'Aged Gouda', base: 260, vol: 0.16, color: '#ffb703' },
  { id: 'cheddar', name: 'Lab Cheddar', base: 420, vol: 0.12, color: '#fb923c' },
  { id: 'gold', name: 'Sewer Gold', base: 750, vol: 0.18, color: '#c084fc' },
];

const TIER_COLORS = {
  common: '#78716c',
  uncommon: '#16a34a',
  rare: '#0284c7',
  epic: '#9333ea',
  mythic: '#e11d48',
  legendary: '#ffb703',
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
function iconCheese(cx, cy, s = 1, fill = '#ffb703', stroke = '#92400e') {
  return `<g transform="translate(${cx},${cy}) scale(${s})">
    <polygon points="-24,14 26,14 22,-14 -24,2" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="-24,2 22,-14 6,-22 -24,-6" fill="#ffe066" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>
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
    <polygon points="-22,14 -24,-10 -10,2 0,-16 10,2 24,-10 22,14" fill="#ffe066" stroke="#b45309" stroke-width="2" stroke-linejoin="round"/>
    <rect x="-22" y="14" width="44" height="6" rx="2" fill="#ffb703" stroke="#b45309" stroke-width="1.5"/>
    <circle cx="0" cy="-18" r="3" fill="#fff8eb"/>
  </g>`;
}

function iconRat(cx, cy, s = 1) {
  return `<g transform="translate(${cx},${cy}) scale(${s})">
    <circle cx="-13" cy="-12" r="9" fill="#a1a1aa" stroke="#52525b" stroke-width="2"/>
    <circle cx="13" cy="-12" r="9" fill="#a1a1aa" stroke="#52525b" stroke-width="2"/>
    <circle cx="-13" cy="-12" r="4.5" fill="#fda4af"/>
    <circle cx="13" cy="-12" r="4.5" fill="#fda4af"/>
    <ellipse cx="0" cy="4" rx="18" ry="15" fill="#e4e4e7" stroke="#52525b" stroke-width="2"/>
    <circle cx="-6" cy="1" r="2.4" fill="#18181b"/>
    <circle cx="6" cy="1" r="2.4" fill="#18181b"/>
    <circle cx="0" cy="11" r="3.2" fill="#fb7185"/>
  </g>`;
}

function iconBomb(cx, cy, s = 1) {
  return `<g transform="translate(${cx},${cy}) scale(${s})">
    <circle cx="-2" cy="5" r="16" fill="#27272a" stroke="#f43f5e" stroke-width="2"/>
    <rect x="-6" y="-14" width="8" height="6" rx="1.5" fill="#52525b"/>
    <path d="M 0,-14 C 6,-22 14,-20 16,-14" fill="none" stroke="#ffb703" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="17" cy="-13" r="4" fill="#fb7185"/>
    <circle cx="-7" cy="1" r="3.5" fill="#52525b"/>
  </g>`;
}

function iconTopHat(cx, cy, s = 1) {
  return `<g transform="translate(${cx},${cy}) scale(${s})">
    <rect x="-15" y="-18" width="30" height="22" rx="4" fill="#1c1208" stroke="#ffb703" stroke-width="2"/>
    <rect x="-15" y="-2" width="30" height="5" fill="#ffb703"/>
    <rect x="-23" y="4" width="46" height="6" rx="3" fill="#1c1208" stroke="#ffb703" stroke-width="2"/>
  </g>`;
}

function slotIcon(code, cx, cy) {
  if (code === 'C') return iconCheese(cx, cy, 1.0);
  if (code === 'R') return iconRat(cx, cy, 1.0);
  if (code === 'D') return iconDiamond(cx, cy, 1.0);
  if (code === 'K') return iconCrown(cx, cy, 1.0);
  return iconBomb(cx, cy, 1.0);
}

function drawDie(cx, cy, val, angle = 0, accent = '#f43f5e') {
  const pipsMap = {
    1: [[0, 0]],
    2: [[-15, -15], [15, 15]],
    3: [[-15, -15], [0, 0], [15, 15]],
    4: [[-15, -15], [15, -15], [-15, 15], [15, 15]],
    5: [[-15, -15], [15, -15], [0, 0], [-15, 15], [15, 15]],
    6: [[-15, -16], [15, -16], [-15, 0], [15, 0], [-15, 16], [15, 16]],
  };
  const pips = (pipsMap[clamp(val, 1, 6)] || pipsMap[1])
    .map(([px, py]) => `<circle cx="${px}" cy="${py}" r="5.2" fill="${val === 1 ? accent : '#1c1208'}"/>`)
    .join('');
  return `<g transform="translate(${cx},${cy}) rotate(${angle})">
    <rect x="-34" y="-34" width="68" height="68" rx="12" fill="#fff8eb" stroke="#2b1e10" stroke-width="2.5"/>
    ${pips}
  </g>`;
}

function drawPlayingCard(x, y, code) {
  if (!code || code === '??') {
    return `<g transform="translate(${x},${y})">
      <rect width="74" height="104" rx="9" fill="#201811" stroke="#ffb703" stroke-width="2"/>
      <rect x="8" y="8" width="58" height="88" rx="5" fill="none" stroke="#92400e" stroke-dasharray="4 3"/>
      <line x1="20" y1="24" x2="54" y2="80" stroke="#ffb703" stroke-width="2" opacity="0.5"/>
      <line x1="54" y1="24" x2="20" y2="80" stroke="#ffb703" stroke-width="2" opacity="0.5"/>
    </g>`;
  }
  const suit = code.slice(-1);
  const rank = code.slice(0, -1);
  const isRed = suit === 'H' || suit === 'D';
  const col = isRed ? '#dc2626' : '#1c1208';
  let suitShape = '';
  if (suit === 'D') suitShape = `<polygon points="37,40 49,58 37,76 25,58" fill="${col}"/>`;
  else if (suit === 'H') suitShape = `<path d="M37,74 C24,62 20,52 26,45 C30,41 36,44 37,48 C38,44 44,41 48,45 C54,52 50,62 37,74 Z" fill="${col}"/>`;
  else if (suit === 'S') suitShape = `<path d="M37,40 C50,52 52,62 45,65 C41,66 38,64 37,62 C36,64 33,66 29,65 C22,62 24,52 37,40 Z" fill="${col}"/><polygon points="37,61 42,74 32,74" fill="${col}"/>`;
  else suitShape = `<circle cx="37" cy="48" r="7.5" fill="${col}"/><circle cx="28" cy="60" r="7.5" fill="${col}"/><circle cx="46" cy="60" r="7.5" fill="${col}"/><polygon points="37,58 42,74 32,74" fill="${col}"/>`;

  return `<g transform="translate(${x},${y})">
    <rect width="74" height="104" rx="9" fill="#fffaf0" stroke="#e2d5be" stroke-width="1.5"/>
    <text x="10" y="25" fill="${col}" font-size="19" font-weight="800" font-family="sans-serif">${esc(rank)}</text>
    ${suitShape}
    <text x="64" y="95" text-anchor="end" fill="${col}" font-size="15" font-weight="800" font-family="sans-serif">${esc(rank)}</text>
  </g>`;
}

// ===== BUILT-IN CRISP VECTOR FONT (Zero missing-font tofu boxes on Vercel!) =====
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
  '<': [5.4, 'M4.6 1.5 L0.8 5.0 L4.6 8.5'],
  '>': [5.4, 'M0.8 1.5 L4.6 5.0 L0.8 8.5'],
};

function decodeEntities(str) {
  return str.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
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
    const fill = getAttr('fill', '#fff8eb');
    const size = parseFloat(getAttr('font-size', '14')) || 14;
    const weight = parseInt(getAttr('font-weight', '600'), 10) || 600;
    const anchor = getAttr('text-anchor', 'start');
    const ls = parseFloat(getAttr('letter-spacing', '0')) || 0;

    const scale = (size * 0.72) / 10;
    const gap = 1.35 + (ls / Math.max(0.1, scale));
    const chars = [...clean.toUpperCase()];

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
      if (g[1]) parts.push(`<g transform="translate(${cursor.toFixed(2)},0)"><path d="${g[1]}"/></g>`);
      cursor += g[0] + gap;
    }

    return `<g transform="translate(${startX.toFixed(2)},${topY.toFixed(2)}) scale(${scale.toFixed(4)})" fill="none" stroke="${fill}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round">${parts.join('')}</g>`;
  });
}

// ===== ENCODERS =====
async function renderGif(frames, width, height, { repeat = 0 } = {}) {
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
        return { data, delay: f.delay || 140 };
      })
    );

    const gif = GIFEncoder();
    for (let i = 0; i < rawFrames.length; i++) {
      const { data, delay } = rawFrames[i];
      const palette = quantize(data, 128, { format: 'rgb565' });
      const index = applyPalette(data, palette, 'rgb565');
      gif.writeFrame(index, width, height, { palette, delay, repeat: i === 0 ? repeat : undefined });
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

// ===== MIKE'S FANCLUB FRAMES (NO LEFT STRIPE! Full rounded border + Swiss cheese dots + subtle shimmer!) =====
function swissBackdrop(W, H, dark, shift = 0) {
  const c1 = dark ? '#ffb703' : '#f59e0b';
  const c2 = dark ? '#fb8500' : '#d97706';
  const op1 = dark ? '0.06' : '0.11';
  const op2 = dark ? '0.045' : '0.08';
  const sx = shift * 18;
  return `
    <circle cx="${W - 48 - (sx % 24)}" cy="38" r="22" fill="${c1}" opacity="${op1}"/>
    <circle cx="${W - 118}" cy="${H - 42}" r="30" fill="${c2}" opacity="${op2}"/>
    <circle cx="58" cy="${H - 36}" r="16" fill="${c1}" opacity="${op1}"/>
    <circle cx="${Math.round(W * 0.52)}" cy="28" r="11" fill="${c2}" opacity="${op2}"/>
    <circle cx="${W - 34}" cy="${Math.round(H * 0.55)}" r="13" fill="${c1}" opacity="${op2}"/>
    <g opacity="${dark ? '0.07' : '0.10'}" transform="translate(${W - 92},${H - 58}) scale(0.85)">${iconCheese(0, 0, 1, c1, c2)}</g>
  `;
}

function shimmerSweep(W, H, f, accent) {
  if (f < 0) return '';
  const x = -120 + f * Math.round((W + 240) / 4);
  return `<polygon points="${x},8 ${x + 76},8 ${x + 20},${H - 8} ${x - 56},${H - 8}" fill="${accent}" opacity="0.06"/>`;
}

// BRIGHT CREAMY CHEDDAR FRAME (Positive / Earn / Honest / Gear)
function brightFrame(W, H, tag, accent, body, shimmerFrame = -1) {
  return `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
    <defs>
      <linearGradient id="bgB" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fff8e7"/>
        <stop offset="55%" stop-color="#fdeed0"/>
        <stop offset="100%" stop-color="#f9e1b3"/>
      </linearGradient>
    </defs>
    <rect width="${W}" height="${H}" rx="20" fill="url(#bgB)"/>
    <rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="17" fill="none" stroke="${accent}" stroke-width="3"/>
    ${swissBackdrop(W, H, false, shimmerFrame > 0 ? shimmerFrame : 0)}
    ${shimmerSweep(W, H, shimmerFrame, '#ffffff')}
    <rect x="20" y="16" width="${Math.min(W - 140, Math.max(120, tag.length * 8.2 + 28))}" height="24" rx="12" fill="#241608"/>
    <text x="34" y="32" fill="#ffe066" font-size="11" font-weight="800" letter-spacing="1.2" font-family="sans-serif">${esc(tag)}</text>
    <text x="${W - 22}" y="${H - 14}" text-anchor="end" fill="#6b340a" font-size="10" font-weight="800" font-family="sans-serif">MIKES FANCLUB</text>
    ${body}
  </svg>`;
}

// DARK ESPRESSO & CHEDDAR FRAME (Shady / Casino / Duel / Outlaw / Market)
function darkFrame(W, H, tag, accent, body, shimmerFrame = -1) {
  return `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
    <defs>
      <linearGradient id="bgD" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#1a130c"/>
        <stop offset="55%" stop-color="#120d09"/>
        <stop offset="100%" stop-color="#1f150d"/>
      </linearGradient>
    </defs>
    <rect width="${W}" height="${H}" rx="20" fill="url(#bgD)"/>
    <rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="17" fill="none" stroke="${accent}" stroke-opacity="0.72" stroke-width="2.8"/>
    ${swissBackdrop(W, H, true, shimmerFrame > 0 ? shimmerFrame : 0)}
    ${shimmerSweep(W, H, shimmerFrame, '#ffe066')}
    <rect x="20" y="16" width="${Math.min(W - 140, Math.max(120, tag.length * 8.2 + 28))}" height="24" rx="12" fill="#261b11" stroke="${accent}" stroke-opacity="0.5"/>
    <text x="34" y="32" fill="#ffe066" font-size="11" font-weight="800" letter-spacing="1.2" font-family="sans-serif">${esc(tag)}</text>
    <text x="${W - 22}" y="${H - 14}" text-anchor="end" fill="#bfa98e" font-size="9.5" font-weight="700" font-family="sans-serif">MIKES FANCLUB</text>
    ${body}
  </svg>`;
}

// ===== ACTION GAME ANIMATIONS (High-Res 640x280, Calm 6s Final Hold) =====
function buildSlotsFrames(sp) {
  const W = 640, H = 276;
  const finalR = (sp.get('r') || 'C,R,C').split(',').slice(0, 3);
  const won = sp.get('w') === '1';
  const diff = Number(sp.get('d') || 0);
  const syms = ['C', 'R', 'D', 'K', 'B'];
  const frames = [];
  for (let f = 0; f < 7; f++) {
    const lock0 = f >= 3, lock1 = f >= 5, lock2 = f >= 6;
    const r0 = lock0 ? finalR[0] : syms[(f * 2 + 1) % 5];
    const r1 = lock1 ? finalR[1] : syms[(f * 3 + 2) % 5];
    const r2 = lock2 ? finalR[2] : syms[(f * 4 + 3) % 5];
    const done = f === 6;
    const accent = done ? (won ? '#34d399' : '#f43f5e') : '#c084fc';
    const foot = done ? (won ? `WIN  +${num(diff)} CHEESE CHIPS` : `LOSS  -${num(Math.abs(diff))} CHEESE CHIPS`) : 'REELS SPINNING...';
    const boxes = [r0, r1, r2].map((code, i) => {
      const locked = (i === 0 && lock0) || (i === 1 && lock1) || (i === 2 && lock2);
      const bx = 86 + i * 162;
      const stroke = locked ? (done && won ? '#34d399' : '#ffb703') : '#3d2d1f';
      return `<rect x="${bx}" y="62" width="142" height="132" rx="14" fill="#120c08" stroke="${stroke}" stroke-width="${locked ? 3 : 1.5}"/>${slotIcon(code, bx + 71, 128)}`;
    }).join('');
    frames.push({
      delay: done ? 6000 : 140,
      svg: darkFrame(W, H, 'ALLEY SLOTS', accent, `${boxes}<text x="${W / 2}" y="238" text-anchor="middle" fill="${done ? accent : '#bfa98e'}" font-size="21" font-weight="800" font-family="sans-serif">${esc(foot)}</text>`),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildCoinFrames(sp) {
  const W = 640, H = 276;
  const res = (sp.get('res') || 'heads').toUpperCase();
  const pick = (sp.get('p') || 'heads').toUpperCase();
  const won = sp.get('w') === '1';
  const diff = Number(sp.get('d') || 0);
  const widths = [60, 26, 8, 30, 60, 24, 60];
  const heights = [138, 110, 92, 98, 116, 132, 138];
  const frames = [];
  for (let f = 0; f < 7; f++) {
    const done = f === 6;
    const rx = widths[f], cy = heights[f];
    const face = done ? res : (f % 2 === 0 ? 'HEADS' : 'TAILS');
    const accent = done ? (won ? '#34d399' : '#f43f5e') : '#ffb703';
    const label = done ? (won ? `+${num(diff)} CHEESE CHIPS` : `-${num(Math.abs(diff))} CHEESE CHIPS`) : `PICKED ${pick}`;
    frames.push({
      delay: done ? 6000 : 130,
      svg: darkFrame(W, H, 'COIN TOSS', accent, `
        <ellipse cx="176" cy="218" rx="${Math.max(16, rx * 0.72)}" ry="8" fill="#000" opacity="0.45"/>
        <ellipse cx="176" cy="${cy}" rx="${rx}" ry="60" fill="#ffb703" stroke="#ffe066" stroke-width="3.5"/>
        ${rx > 20 ? `<ellipse cx="176" cy="${cy}" rx="${rx - 9}" ry="49" fill="none" stroke="#92400e" stroke-width="2"/><text x="176" y="${cy + 7}" text-anchor="middle" fill="#241608" font-size="16" font-weight="800" font-family="sans-serif">${esc(face)}</text>` : ''}
        <text x="298" y="114" fill="#bfa98e" font-size="14" font-weight="700" font-family="sans-serif">${done ? 'LANDED ON' : 'IN THE AIR'}</text>
        <text x="298" y="158" fill="#fff8eb" font-size="38" font-weight="800" font-family="sans-serif">${done ? esc(res) : '...'}</text>
        <text x="298" y="198" fill="${accent}" font-size="20" font-weight="800" font-family="sans-serif">${esc(label)}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildDiceFrames(sp) {
  const W = 640, H = 276;
  const d1 = clamp(Number(sp.get('d1') || 3), 1, 6);
  const d2 = clamp(Number(sp.get('d2') || 4), 1, 6);
  const pick = (sp.get('p') || 'high').toUpperCase();
  const won = sp.get('w') === '1';
  const diff = Number(sp.get('d') || 0);
  const frames = [];
  for (let f = 0; f < 6; f++) {
    const done = f === 5;
    const v1 = done ? d1 : ((f * 2 + d1) % 6) + 1;
    const v2 = done ? d2 : ((f * 3 + d2 + 2) % 6) + 1;
    const a1 = done ? 0 : (f % 2 === 0 ? -18 : 16);
    const a2 = done ? 0 : (f % 2 === 0 ? 15 : -19);
    const accent = done ? (won ? '#34d399' : '#f43f5e') : '#c084fc';
    const sub = done ? (won ? `WIN  +${num(diff)} CHEESE CHIPS` : `LOSS  -${num(Math.abs(diff))} CHEESE CHIPS`) : `BET: ${pick}`;
    frames.push({
      delay: done ? 6000 : 140,
      svg: darkFrame(W, H, 'BACK-ALLEY DICE', accent, `
        ${drawDie(done ? 132 : 114 + f * 4, 142, v1, a1, accent)}
        ${drawDie(done ? 236 : 254 - f * 4, 142, v2, a2, accent)}
        <text x="336" y="114" fill="#bfa98e" font-size="14" font-weight="700" font-family="sans-serif">${done ? 'TOTAL' : 'ROLLING'}</text>
        <text x="336" y="160" fill="#fff8eb" font-size="40" font-weight="800" font-family="sans-serif">${done ? `${d1} + ${d2} = ${d1 + d2}` : '...'}</text>
        <text x="336" y="198" fill="${accent}" font-size="19" font-weight="800" font-family="sans-serif">${esc(sub)}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildTrapFrames(sp) {
  const W = 640, H = 276;
  const target = sp.get('m') || '2x';
  const won = sp.get('w') === '1';
  const diff = Number(sp.get('d') || 0);
  const tNum = parseFloat(target) || 2;
  const frames = [];
  for (let f = 0; f < 7; f++) {
    const done = f === 6;
    const prog = (f + 1) / 7;
    const curM = done ? (won ? tNum : Math.max(1.0, tNum * 0.85)) : (1 + (tNum - 1) * prog);
    const snapped = done && !won;
    const accent = done ? (won ? '#34d399' : '#f43f5e') : '#ffb703';
    const barW = Math.round(560 * (snapped ? 0.78 : prog));
    frames.push({
      delay: done ? 6000 : 140,
      svg: darkFrame(W, H, 'MOUSETRAP CRASH', accent, `
        <g transform="translate(${snapped ? 5 : 0},0)">
          <rect x="44" y="72" width="166" height="92" rx="12" fill="#271d14" stroke="#6b4e31" stroke-width="2.5"/>
          <line x1="74" y1="118" x2="180" y2="118" stroke="#71717a" stroke-width="3.5"/>
          ${snapped
            ? `<rect x="56" y="102" width="142" height="32" rx="6" fill="#f43f5e"/><text x="127" y="124" text-anchor="middle" fill="#fff" font-size="18" font-weight="800" font-family="sans-serif">SNAP!</text>`
            : `${iconCheese(127, 118, 0.92)}<path d="M66,86 L188,86" stroke="${accent}" stroke-width="3" stroke-dasharray="6 4"/>`}
        </g>
        <text x="246" y="108" fill="#bfa98e" font-size="14" font-weight="700" font-family="sans-serif">TARGET ${esc(target)}</text>
        <text x="246" y="156" fill="${accent}" font-size="44" font-weight="800" font-family="sans-serif">${snapped ? 'SNAPPED' : `${curM.toFixed(2)}X`}</text>
        <rect x="40" y="192" width="560" height="16" rx="8" fill="#2a2016"/>
        <rect x="40" y="192" width="${barW}" height="16" rx="8" fill="${accent}"/>
        <text x="600" y="238" text-anchor="end" fill="${done ? accent : '#bfa98e'}" font-size="17" font-weight="800" font-family="sans-serif">${done ? (won ? `CASHED  +${num(diff)} CHEESE CHIPS` : `LOST  -${num(Math.abs(diff))} CHEESE CHIPS`) : 'HOLDING NERVE...'}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildCupsFrames(sp) {
  const W = 640, H = 286;
  const st = sp.get('st') || 'shuffle';
  const startIdx = clamp(Number(sp.get('s') || 0), 0, 2);
  const endIdx = clamp(Number(sp.get('e') || 0), 0, 2);
  const pickedIdx = clamp(Number(sp.get('p') ?? -1), -1, 2);
  const moves = (sp.get('m') || '01,12,02').split(',').map((m) => [clamp(Number(m[0]), 0, 2), clamp(Number(m[1]), 0, 2)]).slice(0, 3);
  const xs = [150, 320, 490];

  function drawCup(x, y, idxLabel, highlight = null) {
    const stroke = highlight || '#6b5239';
    const fill = highlight === '#34d399' ? '#0d2b20' : highlight === '#f43f5e' ? '#3d101b' : '#2a1f15';
    return `<g transform="translate(${x},${y})">
      <polygon points="-44,40 -30,-40 30,-40 44,40" fill="${fill}" stroke="${stroke}" stroke-width="3" stroke-linejoin="round"/>
      <rect x="-48" y="36" width="96" height="9" rx="4.5" fill="#4a3623"/>
      <text x="0" y="10" text-anchor="middle" fill="#fff8eb" font-size="24" font-weight="800" font-family="sans-serif">${idxLabel}</text>
    </g>`;
  }

  if (st === 'reveal') {
    const won = pickedIdx === endIdx;
    const diff = Number(sp.get('d') || 0);
    const accent = won ? '#34d399' : '#f43f5e';
    const frames = [];
    for (let f = 0; f < 4; f++) {
      const lift = f * 20;
      const cupsSvg = [0, 1, 2].map((i) => drawCup(xs[i], 160 - lift, i + 1, i === endIdx ? '#34d399' : (i === pickedIdx ? '#f43f5e' : null))).join('');
      frames.push({
        delay: f === 3 ? 6000 : 140,
        svg: darkFrame(W, H, 'SHELL GAME', accent, `${iconCheese(xs[endIdx], 182, 0.95)}${cupsSvg}<text x="${W / 2}" y="248" text-anchor="middle" fill="${accent}" font-size="20" font-weight="800" font-family="sans-serif">${won ? `FOUND IT  +${num(diff)} CHEESE CHIPS` : `UNDER CUP ${endIdx + 1}  -${num(Math.abs(diff))} CHEESE CHIPS`}</text>`),
      });
    }
    return { frames, W, H, repeat: -1 };
  }

  const frames = [
    {
      delay: 600,
      svg: darkFrame(W, H, 'SHELL GAME  -  WATCH CLOSELY', '#ffb703', `${iconCheese(xs[startIdx], 180, 0.95)}${[0, 1, 2].map((s) => drawCup(xs[s], s === startIdx ? 104 : 160, '')).join('')}<text x="${W / 2}" y="248" text-anchor="middle" fill="#ffe066" font-size="18" font-weight="800" font-family="sans-serif">CHEESE CHIP STARTS UNDER CUP ${startIdx + 1}</text>`),
    },
    {
      delay: 260,
      svg: darkFrame(W, H, 'SHELL GAME  -  SHUFFLING', '#c084fc', `${[0, 1, 2].map((s) => drawCup(xs[s], 160, '')).join('')}<text x="${W / 2}" y="248" text-anchor="middle" fill="#bfa98e" font-size="16" font-weight="700" font-family="sans-serif">SHUFFLING...</text>`),
    },
  ];
  for (const [a, b] of moves) {
    for (const t of [0.35, 0.7, 1.0]) {
      const cupsSvg = [0, 1, 2].map((slot) => {
        let cx = xs[slot], cy = 160;
        if (slot === a) { cx = xs[a] + (xs[b] - xs[a]) * t; cy = 160 - Math.sin(t * Math.PI) * 32; }
        else if (slot === b) { cx = xs[b] + (xs[a] - xs[b]) * t; cy = 160 + Math.sin(t * Math.PI) * 26; }
        return drawCup(cx, cy, '');
      }).join('');
      frames.push({
        delay: 145,
        svg: darkFrame(W, H, 'SHELL GAME  -  SHUFFLING', '#c084fc', `${cupsSvg}<text x="${W / 2}" y="248" text-anchor="middle" fill="#bfa98e" font-size="16" font-weight="700" font-family="sans-serif">KEEP YOUR EYES ON IT...</text>`),
      });
    }
  }
  frames.push({
    delay: 6000,
    svg: darkFrame(W, H, 'SHELL GAME  -  PICK A CUP', '#ffb703', `${[0, 1, 2].map((s) => drawCup(xs[s], 160, s + 1, '#ffb703')).join('')}<text x="${W / 2}" y="248" text-anchor="middle" fill="#ffe066" font-size="18" font-weight="800" font-family="sans-serif">WHERE DID THE CHIP LAND? TAP BELOW</text>`),
  });
  return { frames, W, H, repeat: -1 };
}

function buildHeistFrames(sp) {
  const W = 640, H = 270;
  const kind = (sp.get('k') || 'crime').toUpperCase();
  const won = sp.get('w') === '1';
  const diff = Number(sp.get('d') || 0);
  const sub = sp.get('sub') || '';
  const frames = [];
  for (let f = 0; f < 6; f++) {
    const done = f === 5;
    const rot = f * 60;
    const sweepX = 40 + (f / 5) * 560;
    const accent = done ? (won ? '#34d399' : '#f43f5e') : '#c084fc';
    const title = done ? (won ? `CLEAN HIT  +${num(diff)} CHEESE CHIPS` : `BUSTED  -${num(Math.abs(diff))} CHEESE CHIPS`) : 'BYPASSING SECURITY...';
    frames.push({
      delay: done ? 6000 : 140,
      svg: darkFrame(W, H, kind, accent, `
        <g transform="translate(124,142)">
          <circle r="54" fill="#120c08" stroke="${accent}" stroke-width="3.5"/>
          <circle r="38" fill="none" stroke="#4a3623" stroke-width="2" stroke-dasharray="7 5"/>
          <g transform="rotate(${rot})"><line x1="0" y1="-46" x2="0" y2="46" stroke="${accent}" stroke-width="3.5"/><line x1="-46" y1="0" x2="46" y2="0" stroke="${accent}" stroke-width="3.5"/></g>
          <circle r="12" fill="${accent}"/>
        </g>
        ${!done ? `<line x1="${sweepX}" y1="48" x2="${sweepX}" y2="232" stroke="#f43f5e" stroke-width="2.5" opacity="0.6"/>` : ''}
        <text x="216" y="118" fill="#bfa98e" font-size="14" font-weight="700" font-family="sans-serif">${done ? (won ? 'STATUS: CLEAR' : 'STATUS: ALARM TRIPPED') : 'CRACKING LOCK TUMBLERS'}</text>
        <text x="216" y="160" fill="${done ? accent : '#fff8eb'}" font-size="24" font-weight="800" font-family="sans-serif">${esc(title)}</text>
        <text x="216" y="196" fill="#bfa98e" font-size="15" font-family="sans-serif">${esc(sub.slice(0, 46))}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildBlackjackSvg(sp) {
  const W = 640, H = 330;
  const pCards = (sp.get('p') || 'AS,9H').split(',').filter(Boolean);
  const dCards = (sp.get('d') || 'KH,??').split(',').filter(Boolean);
  const pVal = sp.get('pv') || '?';
  const dVal = sp.get('dv') || '?';
  const st = sp.get('st') || 'play';
  const bet = Number(sp.get('b') || 100);
  const accent = st === 'win' || st === 'bj' ? '#34d399' : st === 'lose' || st === 'bust' ? '#f43f5e' : st === 'push' ? '#ffb703' : '#c084fc';
  const banner = st === 'bj' ? `BLACKJACK  +${num(Math.floor(bet * 1.5))}` : st === 'win' ? `YOU WIN  +${num(bet)}` : st === 'push' ? 'PUSH  (REFUNDED)' : st === 'bust' ? `BUST  -${num(bet)}` : st === 'lose' ? `DEALER WINS  -${num(bet)}` : `BET ${num(bet)} CHEESE CHIPS`;
  return darkFrame(W, H, 'ALLEY 21  -  BLACKJACK', accent, `
    <text x="30" y="68" fill="#bfa98e" font-size="13" font-weight="800" font-family="sans-serif">DEALER (${esc(dVal)})</text>
    ${dCards.slice(0, 6).map((c, i) => drawPlayingCard(30 + i * 84, 78, c)).join('')}
    <text x="30" y="206" fill="#bfa98e" font-size="13" font-weight="800" font-family="sans-serif">YOU (${esc(pVal)})</text>
    ${pCards.slice(0, 6).map((c, i) => drawPlayingCard(30 + i * 84, 214, c)).join('')}
    <rect x="378" y="16" width="236" height="30" rx="8" fill="#120c08" stroke="${accent}" stroke-width="1.8"/>
    <text x="496" y="36" text-anchor="middle" fill="${accent}" font-size="12" font-weight="800" font-family="sans-serif">${esc(banner)}</text>
  `);
}

// ===== POSITIVE / BRIGHT /EARN GAMES (Warm Creamy Cheddar Theme!) =====
function buildDailyFrames(sp) {
  const W = 640, H = 266;
  const streak = clamp(Number(sp.get('s') || 1), 1, 7);
  const pay = Number(sp.get('p') || 150);
  const frames = [];
  for (let f = 0; f < 6; f++) {
    const done = f === 5;
    const lit = Math.min(streak, Math.ceil(((f + 1) / 5) * streak));
    const boxes = [1, 2, 3, 4, 5, 6, 7].map((day, idx) => {
      const bx = 30 + idx * 84;
      const isLit = day <= lit, isToday = day === streak && done;
      const fill = isToday ? '#ffb703' : isLit ? '#fffdf8' : '#f3e3c3';
      const stroke = isToday ? '#92400e' : isLit ? '#f59e0b' : '#dfc79b';
      const fg = isToday ? '#1c1205' : isLit ? '#92400e' : '#a88c65';
      return `<rect x="${bx}" y="72" width="74" height="86" rx="13" fill="${fill}" stroke="${stroke}" stroke-width="${isToday ? 3 : 2}"/>
        <text x="${bx + 37}" y="102" text-anchor="middle" fill="${fg}" font-size="12" font-weight="800" font-family="sans-serif">DAY</text>
        <text x="${bx + 37}" y="138" text-anchor="middle" fill="${fg}" font-size="28" font-weight="800" font-family="sans-serif">${day}</text>`;
    }).join('');
    frames.push({
      delay: done ? 6000 : 125,
      svg: brightFrame(W, H, `DAILY STREAK  ${streak}/7`, '#f59e0b', `${boxes}<text x="30" y="216" fill="#241608" font-size="26" font-weight="800" font-family="sans-serif">${done ? `+${num(pay)} CHEESE CHIPS CLAIMED` : 'CHECKING STREAK...'}</text>`),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildWorkFrames(sp) {
  const W = 640, H = 266;
  const pay = Number(sp.get('p') || 160);
  const sub = sp.get('sub') || 'shift finished';
  const frames = [];
  for (let f = 0; f < 6; f++) {
    const done = f === 5;
    const pct = Math.round(((f + 1) / 6) * 100);
    const wheels = [0, 1, 2].map((i) => iconCheese(((80 + i * 185 + f * 58) % 560) + 40, 108, 0.9)).join('');
    frames.push({
      delay: done ? 6000 : 125,
      svg: brightFrame(W, H, 'BURROW SHIFT', '#16a34a', `
        <rect x="30" y="138" width="580" height="16" rx="8" fill="#ebd6ad"/>
        <rect x="30" y="138" width="${Math.round(580 * (pct / 100))}" height="16" rx="8" fill="#16a34a"/>
        ${wheels}
        <text x="30" y="200" fill="#241608" font-size="28" font-weight="800" font-family="sans-serif">${done ? `+${num(pay)} CHEESE CHIPS PAID` : `SHIFT ${pct}%`}</text>
        <text x="30" y="230" fill="#785630" font-size="15" font-weight="700" font-family="sans-serif">${esc(sub.slice(0, 56))}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildForageFrames(sp) {
  const W = 640, H = 266;
  const tier = (sp.get('t') || 'common').toLowerCase();
  const pay = Number(sp.get('p') || 120);
  const accent = tier === 'legend' ? '#d97706' : tier === 'rare' ? '#0284c7' : '#16a34a';
  const label = tier === 'legend' ? 'GOLDEN CHEDDAR' : tier === 'rare' ? 'AGED GOUDA' : 'FRESH CRUMBS';
  const frames = [];
  for (let f = 0; f < 6; f++) {
    const done = f === 5;
    frames.push({
      delay: done ? 6000 : 125,
      svg: brightFrame(W, H, 'BURROW FORAGE', accent, `
        <circle cx="136" cy="144" r="64" fill="#fffdf8" stroke="${accent}" stroke-width="3"/>
        ${!done ? `<circle cx="136" cy="144" r="${16 + f * 9}" fill="none" stroke="${accent}" stroke-width="3" opacity="${(1 - f / 6).toFixed(2)}"/>` : iconCheese(136, 146, tier === 'legend' ? 1.4 : 1.15, tier === 'rare' ? '#38bdf8' : '#ffb703', '#92400e')}
        <text x="234" y="114" fill="#785630" font-size="14" font-weight="800" font-family="sans-serif">${done ? 'FOUND IN THE FLOORBOARDS' : 'SEARCHING FLOORBOARDS...'}</text>
        <text x="234" y="156" fill="${done ? accent : '#241608'}" font-size="32" font-weight="800" font-family="sans-serif">${done ? label : '...'}</text>
        <text x="234" y="196" fill="#241608" font-size="22" font-weight="800" font-family="sans-serif">${done ? `+${num(pay)} CHEESE CHIPS` : ''}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildVaultSvg(sp) {
  const W = 640, H = 250;
  const isDep = sp.get('a') !== 'withdraw';
  const amt = Number(sp.get('amt') || 0);
  const toV = Number(sp.get('to') || 0);
  const cap = Math.max(1, Number(sp.get('cap') || 2500));
  const accent = isDep ? '#16a34a' : '#0284c7';
  const barW = Math.round(370 * clamp(toV / cap, 0, 1));
  return brightFrame(W, H, isDep ? 'VAULT DEPOSIT' : 'VAULT WITHDRAW', accent, `
    <g transform="translate(116,136)">
      <circle r="52" fill="#fffdf8" stroke="${accent}" stroke-width="3.5"/>
      <line x1="-28" y1="0" x2="28" y2="0" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>
      <line x1="0" y1="-28" x2="0" y2="28" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>
      <circle r="11" fill="${accent}"/>
    </g>
    <text x="204" y="98" fill="#785630" font-size="13" font-weight="800" font-family="sans-serif">${isDep ? 'STASHED SAFELY IN VAULT' : 'MOVED BACK TO WALLET'}</text>
    <text x="204" y="140" fill="${accent}" font-size="28" font-weight="800" font-family="sans-serif">+${num(amt)} CHEESE CHIPS</text>
    <rect x="204" y="160" width="370" height="16" rx="8" fill="#ebd6ad"/>
    <rect x="204" y="160" width="${barW}" height="16" rx="8" fill="${accent}"/>
    <text x="204" y="204" fill="#241608" font-size="15" font-weight="800" font-family="sans-serif">VAULT NOW: ${num(toV)} / ${num(cap)}</text>
  `);
}

function buildRodentFallbackSvg(sp) {
  const W = 640, H = 290;
  const name = sp.get('name') || 'Wild Rat';
  const tier = (sp.get('tier') || 'common').toLowerCase();
  const cap = sp.get('cap') || 'spotted in the burrow';
  const accent = TIER_COLORS[tier] || '#ffb703';
  const body = `
    <circle cx="144" cy="154" r="76" fill="#fffdf8" stroke="${accent}" stroke-width="4"/>
    ${iconRat(144, 156, 2.2)}
    <rect x="254" y="72" width="${tier.length * 11 + 28}" height="28" rx="14" fill="${accent}"/>
    <text x="${254 + (tier.length * 11 + 28) / 2}" y="91" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="800" font-family="sans-serif">${esc(tier.toUpperCase())}</text>
    <text x="254" y="146" fill="#241608" font-size="32" font-weight="800" font-family="sans-serif">${esc(name.slice(0, 20))}</text>
    <text x="254" y="182" fill="#785630" font-size="15" font-weight="700" font-family="sans-serif">${esc(cap.slice(0, 42))}</text>
    <text x="254" y="226" fill="${accent}" font-size="15" font-weight="800" font-family="sans-serif">TAP THE REAL GRAB BUTTON BELOW</text>
  `;
  return brightFrame(W, H, 'WILD RODENT ENCOUNTER', accent, body);
}

// ===== LIVE ANIMATED CHEESE MARKET (680x420) =====
function buildMarketGifFrames(biasMap) {
  const W = 680, H = 420;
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
    const pulseR = f === 0 ? 5 : f === 1 ? 7.5 : f === 2 ? 9.5 : 6;
    const cards = series.map((s, idx) => {
      const x = 24 + (idx % 2) * 322, y = 74 + Math.floor(idx / 2) * 156;
      const span = Math.max(1, s.maxP - s.minP);
      const pctCol = s.pct >= 0 ? '#34d399' : '#fb7185';
      const pctBg = s.pct >= 0 ? '#0d2b20' : '#3d101b';
      const coords = s.hist.map((p, i) => [x + 16 + (i / 11) * 276, y + 128 - ((p - s.minP) / span) * 58]);
      const ptsStr = coords.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
      const [lastX, lastY] = coords[coords.length - 1];
      return `
        <rect x="${x}" y="${y}" width="308" height="142" rx="14" fill="#201811" stroke="#ffb703" stroke-opacity="0.32" stroke-width="1.5"/>
        <line x1="${x + 16}" y1="${y + 78}" x2="${x + 292}" y2="${y + 78}" stroke="#33261a" stroke-dasharray="4 4"/>
        <line x1="${x + 16}" y1="${y + 106}" x2="${x + 292}" y2="${y + 106}" stroke="#33261a" stroke-dasharray="4 4"/>
        <text x="${x + 16}" y="${y + 28}" fill="#fff8eb" font-size="16" font-weight="800" font-family="sans-serif">${esc(s.name)}</text>
        <text x="${x + 16}" y="${y + 54}" fill="${s.color}" font-size="22" font-weight="800" font-family="sans-serif">${num(s.cur)} CC</text>
        <rect x="${x + 230}" y="${y + 13}" width="62" height="24" rx="8" fill="${pctBg}"/>
        <text x="${x + 261}" y="${y + 30}" text-anchor="middle" fill="${pctCol}" font-size="13" font-weight="800" font-family="sans-serif">${s.pct >= 0 ? '+' : ''}${s.pct}%</text>
        <text x="${x + 292}" y="${y + 54}" text-anchor="end" fill="#bfa98e" font-size="11" font-family="sans-serif">RANGE ${s.minP}-${s.maxP}</text>
        <polyline fill="none" stroke="${s.color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${ptsStr}"/>
        <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="${pulseR}" fill="${s.color}" opacity="${f === 2 ? 0.24 : 0.45}"/>
        <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="4" fill="#fff8eb"/>
      `;
    }).join('');
    frames.push({
      delay: 750,
      svg: darkFrame(W, H, `CHEESE MARKET  |  NEXT TICK ${minsLeft}M`, '#ffb703', `
        <circle cx="${W - 38}" cy="28" r="6" fill="${f % 2 === 0 ? '#34d399' : '#15803d'}"/>
        ${cards}
        <text x="24" y="${H - 14}" fill="#bfa98e" font-size="10.5" font-weight="700" font-family="sans-serif">TRADE WITH /MARKET BUY OR /MARKET SELL</text>
      `, f),
    });
  }
  return { frames, W, H, repeat: 0 };
}

// ===== ANIMATED LEADERBOARD (760px wide, Mike's Fanclub shimmer + Highlighted Selected Member Position!) =====
function buildBoardGifFrames(data) {
  const W = 760;
  const leaders = data.leaders || [];
  const crown = data.crown || {};
  const targetUid = data.uid || '';
  const top7 = leaders.slice(0, 7);
  const selectedIdx = targetUid ? leaders.findIndex((r) => String(r.id) === String(targetUid)) : -1;
  const showPinnedFooter = selectedIdx >= 7;
  const H = 136 + Math.max(1, top7.length) * 54 + (showPinnedFooter ? 74 : 0);

  const frames = [];
  for (let f = 0; f < 4; f++) {
    const crownBob = f % 2 === 0 ? -2 : 2;
    const rows = top7.map((r, i) => {
      const y = 78 + i * 54;
      const isSelected = targetUid && String(r.id) === String(targetUid);
      const rankCol = i === 0 ? '#ffe066' : i === 1 ? '#e2e8f0' : i === 2 ? '#fb923c' : '#bfa98e';
      const rowFill = isSelected ? '#2e2112' : i === 0 ? '#271c0e' : '#1a130c';
      const rowStroke = isSelected ? '#38bdf8' : i === 0 ? '#ffb703' : '#3d2d1f';
      const tags = [];
      if (crown.holder_id && crown.holder_id === r.id) tags.push('CROWN');
      if (r.total >= 50000) tags.push('BILLIONAIRE');
      if (r.bounty > 0) tags.push(`BOUNTY ${num(r.bounty)}`);
      if (isSelected) tags.push('SELECTED');
      const tagStr = tags.length ? `  [${tags.join(' | ')}]` : '';
      return `
        <rect x="26" y="${y}" width="${W - 52}" height="46" rx="12" fill="${rowFill}" stroke="${rowStroke}" stroke-width="${isSelected || i === 0 ? 2.2 : 1.3}"/>
        ${i === 0 ? iconCrown(56, y + 23 + crownBob, 0.55) : `<text x="56" y="${y + 29}" text-anchor="middle" fill="${rankCol}" font-size="16" font-weight="800" font-family="sans-serif">#${i + 1}</text>`}
        <text x="92" y="${y + 29}" fill="#fff8eb" font-size="15.5" font-weight="800" font-family="sans-serif">${esc(r.name.slice(0, 18))}${esc(tagStr)}</text>
        <text x="${W - 42}" y="${y + 29}" text-anchor="end" fill="#ffe066" font-size="16" font-weight="800" font-family="sans-serif">${num(r.total)} CHEESE CHIPS</text>
      `;
    }).join('');

    let pinnedBlock = '';
    if (showPinnedFooter) {
      const sel = leaders[selectedIdx];
      const py = 78 + top7.length * 54 + 14;
      pinnedBlock = `
        <line x1="26" y1="${py - 8}" x2="${W - 26}" y2="${py - 8}" stroke="#ffb703" stroke-opacity="0.35" stroke-dasharray="5 5"/>
        <rect x="26" y="${py}" width="${W - 52}" height="48" rx="12" fill="#2b2013" stroke="#38bdf8" stroke-width="2.2"/>
        <text x="58" y="${py + 30}" text-anchor="middle" fill="#38bdf8" font-size="16" font-weight="800" font-family="sans-serif">#${selectedIdx + 1}</text>
        <text x="92" y="${py + 30}" fill="#fff8eb" font-size="15.5" font-weight="800" font-family="sans-serif">${esc(sel.name.slice(0, 18))}  [POSITION #${selectedIdx + 1} OF ${leaders.length}]</text>
        <text x="${W - 42}" y="${py + 30}" text-anchor="end" fill="#ffe066" font-size="16" font-weight="800" font-family="sans-serif">${num(sel.total)} CHEESE CHIPS</text>
      `;
    }

    frames.push({
      delay: 780,
      svg: darkFrame(W, H, `RICHEST RATS  |  ${leaders.length} RANKED`, '#ffb703', `
        <text x="${W - 26}" y="32" text-anchor="end" fill="#bfa98e" font-size="12" font-weight="800" font-family="sans-serif">WALLET + VAULT</text>
        ${rows || '<text x="36" y="128" fill="#bfa98e" font-size="16" font-family="sans-serif">NOBODY HAS CHEESE CHIPS YET</text>'}
        ${pinnedBlock}
      `, f),
    });
  }
  return { frames, W, H, repeat: 0 };
}

// ===== ANIMATED WALLET CARD (760x430, Bright Creamy Cheddar if Honest/Neutral, Deep Espresso+Violet if Outlaw) =====
function buildWalletGifFrames(data) {
  const W = 760, H = 430;
  const u = data.user;
  const crown = data.crown || {};
  const wallet = Number(u.wallet || 0), vault = Number(u.vault || 0), cap = Math.max(1, Number(u.vault_cap || 2500));
  const barW = Math.round(660 * clamp(vault / cap, 0, 1));
  const karma = Number(u.karma || 0), bounty = Number(u.bounty || 0);
  const isOutlaw = karma <= -5;
  const isCrown = Boolean(crown.holder_id && u.user_id && crown.holder_id === u.user_id);
  const isStinky = Boolean(u.stinky_until && new Date(u.stinky_until).getTime() > Date.now());
  const burrow = BURROWS[Math.min(BURROWS.length - 1, Number(u.burrow_level || 0))];
  const displayName = (data.name || u.username || 'member').slice(0, 18);

  const hr = Math.floor(Date.now() / 3600000);
  const portfolio = u.portfolio && typeof u.portfolio === 'object' ? u.portfolio : {};
  let stockVal = 0;
  for (const s of STOCKS) {
    const q = Number(portfolio[s.id] || 0);
    if (q > 0) stockVal += q * getStockPriceAt(s, hr, data.biasMap);
  }

  const cardBg = isOutlaw ? '#201811' : '#fffcf5';
  const cardStroke = isOutlaw ? '#573f29' : '#c9a66b';
  const ink = isOutlaw ? '#fff8eb' : '#1f1307';
  const muted = isOutlaw ? '#c8b39a' : '#5e4120';
  const accent = karma >= 5 ? '#15803d' : isOutlaw ? '#c084fc' : '#d97706';
  const karmaStr = karma >= 5 ? `HONEST (${karma})` : isOutlaw ? `OUTLAW (${karma})` : `NEUTRAL (${karma})`;

  const avatarBlock = data.avatarUri
    ? `<defs><clipPath id="av"><circle cx="66" cy="88" r="32"/></clipPath></defs>
       <circle cx="66" cy="88" r="35" fill="${accent}"/>
       <image href="${data.avatarUri}" xlink:href="${data.avatarUri}" x="34" y="56" width="64" height="64" clip-path="url(#av)" preserveAspectRatio="xMidYMid slice"/>`
    : `<circle cx="66" cy="88" r="32" fill="${cardBg}" stroke="${accent}" stroke-width="3"/>
       <text x="66" y="97" text-anchor="middle" fill="${ink}" font-size="26" font-weight="800" font-family="sans-serif">${esc(displayName.charAt(0).toUpperCase())}</text>`;

  const badges = [];
  if (isCrown) badges.push({ text: 'CROWN', bg: '#ffb703', fg: '#1c1205' });
  if (u.top_hat) badges.push({ text: 'TOP HAT', bg: '#241608', fg: '#ffe066' });
  if (isStinky) badges.push({ text: 'STINKY', bg: '#15803d', fg: '#fff8eb' });
  if (u.bypass_cooldowns) badges.push({ text: 'NO CD', bg: '#0284c7', fg: '#ffffff' });
  if (bounty > 0) badges.push({ text: `BOUNTY ${num(bounty)}`, bg: '#e11d48', fg: '#ffffff' });
  badges.push({ text: burrow.name.toUpperCase(), bg: cardBg, fg: accent });

  let bx = W - 26;
  const badgeSvg = badges.slice(0, 4).map((b) => {
    const bw = b.text.length * 8 + 20;
    bx -= bw;
    const out = `<rect x="${bx}" y="64" width="${bw}" height="26" rx="13" fill="${b.bg}" stroke="${b.fg}" stroke-opacity="0.45"/>
      <text x="${bx + bw / 2}" y="81" text-anchor="middle" fill="${b.fg}" font-size="11" font-weight="800" font-family="sans-serif">${esc(b.text)}</text>`;
    bx -= 8;
    return out;
  }).join('');

  const body = `
    ${avatarBlock}
    ${u.top_hat ? iconTopHat(66, 48, 0.72) : ''}
    <text x="114" y="84" fill="${ink}" font-size="26" font-weight="800" font-family="sans-serif">${esc(displayName)}</text>
    <text x="114" y="108" fill="${accent}" font-size="13.5" font-weight="800" font-family="sans-serif">${esc(karmaStr)}  |  ${u.total_catches || 0} RODENTS CAUGHT</text>
    ${badgeSvg}

    <rect x="28" y="138" width="224" height="90" rx="14" fill="${cardBg}" stroke="${cardStroke}" stroke-width="1.5"/>
    <text x="44" y="162" fill="${muted}" font-size="11" font-weight="800" font-family="sans-serif">WALLET (CHEESE CHIPS)</text>
    <text x="44" y="208" fill="${isOutlaw ? '#ffe066' : '#b45309'}" font-size="30" font-weight="800" font-family="sans-serif">${num(wallet)}</text>

    <rect x="268" y="138" width="224" height="90" rx="14" fill="${cardBg}" stroke="${cardStroke}" stroke-width="1.5"/>
    <text x="284" y="162" fill="${muted}" font-size="11" font-weight="800" font-family="sans-serif">VAULT</text>
    <text x="284" y="208" fill="${ink}" font-size="30" font-weight="800" font-family="sans-serif">${num(vault)}</text>

    <rect x="508" y="138" width="224" height="90" rx="14" fill="${cardBg}" stroke="${cardStroke}" stroke-width="1.5"/>
    <text x="524" y="162" fill="${muted}" font-size="11" font-weight="800" font-family="sans-serif">STOCKS VALUE</text>
    <text x="524" y="208" fill="${isOutlaw ? '#38bdf8' : '#0284c7'}" font-size="30" font-weight="800" font-family="sans-serif">${num(stockVal)}</text>

    <rect x="28" y="242" width="704" height="66" rx="14" fill="${cardBg}" stroke="${cardStroke}" stroke-width="1.5"/>
    <text x="44" y="266" fill="${muted}" font-size="12" font-weight="800" font-family="sans-serif">VAULT CAPACITY</text>
    <text x="714" y="266" text-anchor="end" fill="${ink}" font-size="12.5" font-weight="800" font-family="sans-serif">${num(vault)} / ${num(cap)}</text>
    <rect x="44" y="280" width="660" height="12" rx="6" fill="${isOutlaw ? '#2e2217' : '#ebd6ad'}"/>
    <rect x="44" y="280" width="${barW}" height="12" rx="6" fill="${accent}"/>

    <rect x="28" y="322" width="704" height="76" rx="14" fill="${cardBg}" stroke="${cardStroke}" stroke-width="1.5"/>
    <text x="44" y="352" fill="${ink}" font-size="13.5" font-weight="700" font-family="sans-serif">PADLOCKS: ${u.padlocks || 0}  |  CRUMBS: ${u.lucky_crumbs || 0}  |  ALIBIS: ${u.fake_alibis || 0}</text>
    <text x="714" y="352" text-anchor="end" fill="${muted}" font-size="12.5" font-weight="700" font-family="sans-serif">WORD ${u.word_clean_streak || 0}/10  |  COUNT ${u.count_clean_streak || 0}/15</text>
    <text x="44" y="382" fill="${isOutlaw ? '#c084fc' : '#7e22ce'}" font-size="12.5" font-weight="700" font-family="sans-serif">BLACK MARKET: ${u.bolt_cutters || 0} CUTTERS  |  ${u.loaded_dice || 0} LOADED DICE  |  ${u.tax_dodges || 0} TAX DODGE</text>
  `;

  const frames = [0, 1, 2, 3].map((f) => ({
    delay: 820,
    svg: isOutlaw
      ? darkFrame(W, H, 'CHEESE CHIPS CARD', accent, body, f)
      : brightFrame(W, H, 'CHEESE CHIPS CARD', accent, body, f),
  }));
  return { frames, W, H, repeat: 0 };
}

// ===== INVENTORY / SHOP BANNER / INTERACTIVE BOARDS (Wide 640px, Bright for Positive, Dark for Shady!) =====
function buildInvFrames(sp) {
  const W = 640, H = 248;
  const tab = (sp.get('tab') || 'items').toLowerCase();
  const name = (sp.get('n') || 'member').slice(0, 18);
  const dark = sp.get('dark') === '1';
  const fwrap = (tag, accent, body, sf) => (dark ? darkFrame(W, H, tag, accent, body, sf) : brightFrame(W, H, tag, accent, body, sf));
  const ink = dark ? '#fff8eb' : '#1f1307';
  const muted = dark ? '#c8b39a' : '#5e4120';
  const boxBg = dark ? '#201811' : '#fffcf5';
  const boxStroke = dark ? '#523c27' : '#c9a66b';

  if (tab === 'zoo') {
    const disc = Number(sp.get('disc') || 0), tot = Math.max(1, Number(sp.get('tot') || 24));
    const cat = Number(sp.get('cat') || 0), val = Number(sp.get('val') || 0);
    const fast = sp.get('fast') || '-';
    const barW = Math.round(396 * clamp(disc / tot, 0, 1));
    const body = `
      <circle cx="104" cy="136" r="54" fill="${boxBg}" stroke="#0284c7" stroke-width="3"/>
      ${iconRat(104, 138, 1.65)}
      <text x="192" y="78" fill="${muted}" font-size="12" font-weight="800" font-family="sans-serif">RODENT DEX PROGRESS</text>
      <text x="588" y="78" text-anchor="end" fill="#0284c7" font-size="13.5" font-weight="800" font-family="sans-serif">${disc} / ${tot} SPECIES</text>
      <rect x="192" y="90" width="396" height="14" rx="7" fill="${boxStroke}"/>
      <rect x="192" y="90" width="${barW}" height="14" rx="7" fill="#0284c7"/>
      <rect x="192" y="122" width="124" height="80" rx="12" fill="${boxBg}" stroke="${boxStroke}" stroke-width="1.5"/>
      <text x="206" y="146" fill="${muted}" font-size="11" font-weight="800" font-family="sans-serif">CAUGHT</text>
      <text x="206" y="182" fill="${ink}" font-size="25" font-weight="800" font-family="sans-serif">${num(cat)}</text>
      <rect x="328" y="122" width="124" height="80" rx="12" fill="${boxBg}" stroke="${boxStroke}" stroke-width="1.5"/>
      <text x="342" y="146" fill="${muted}" font-size="11" font-weight="800" font-family="sans-serif">ZOO VALUE</text>
      <text x="342" y="182" fill="#d97706" font-size="22" font-weight="800" font-family="sans-serif">${num(val)}</text>
      <rect x="464" y="122" width="124" height="80" rx="12" fill="${boxBg}" stroke="${boxStroke}" stroke-width="1.5"/>
      <text x="478" y="146" fill="${muted}" font-size="11" font-weight="800" font-family="sans-serif">FASTEST</text>
      <text x="478" y="182" fill="#15803d" font-size="20" font-weight="800" font-family="sans-serif">${esc(fast)}</text>
    `;
    return { W, H, repeat: 0, frames: [0, 1, 2, 3].map((f) => ({ delay: 780, svg: fwrap(`${name}  |  RODENT ZOO`, '#0284c7', body, f) })) };
  }

  if (tab === 'pass') {
    const lvl = Number(sp.get('lvl') || 0);
    const xp = Number(sp.get('xp') || 0), maxXp = Math.max(1, Number(sp.get('max') || 550));
    const uncl = Number(sp.get('uncl') || 0);
    const nxt = (sp.get('nxt') || 'Crate + Cheese Chips').slice(0, 34);
    const accent = uncl > 0 ? '#ffb703' : '#38bdf8';
    const frames = [0, 1, 2, 3].map((f) => {
      const bob = f % 2 === 0 ? -2 : 2;
      const barW = Math.round(396 * clamp(xp / maxXp, 0, 1));
      return {
        delay: 780,
        svg: darkFrame(W, H, `RAT PASS  |  LEVEL ${lvl}`, accent, `
          <circle cx="102" cy="${134 + bob}" r="52" fill="#24190e" stroke="${accent}" stroke-width="3"/>
          ${iconCheese(102, 136 + bob, 1.25)}
          <text x="188" y="84" fill="#ffe066" font-size="24" font-weight="800" font-family="sans-serif">LEVEL ${lvl}${uncl > 0 ? `  (${uncl} READY!)` : ''}</text>
          <rect x="188" y="102" width="396" height="20" rx="10" fill="#2c2117"/>
          <rect x="188" y="102" width="${barW}" height="20" rx="10" fill="${accent}"/>
          <text x="188" y="148" fill="#fff8eb" font-size="16" font-weight="800" font-family="sans-serif">${num(xp)} / ${num(maxXp)} XP</text>
          <text x="188" y="184" fill="#c8b39a" font-size="13" font-weight="700" font-family="sans-serif">NEXT REWARD: ${esc(nxt)}</text>
        `, f),
      };
    });
    return { W, H, repeat: 0, frames };
  }

  if (tab === 'ach') {
    const unlocked = Number(sp.get('u') || 0), total = Math.max(1, Number(sp.get('t2') || 20));
    const hid = Number(sp.get('h') || 0);
    const barW = Math.round(576 * clamp(unlocked / total, 0, 1));
    const badges = Array.from({ length: 8 }, (_, i) => {
      const bx = 32 + i * 74;
      const on = i < Math.round((unlocked / total) * 8);
      return `<rect x="${bx}" y="70" width="64" height="66" rx="12" fill="${on ? (dark ? '#332414' : '#fef3c7') : boxBg}" stroke="${on ? '#d97706' : boxStroke}" stroke-width="${on ? 2.5 : 1.5}"/>
        ${on ? iconCrown(bx + 32, 103, 0.72) : `<circle cx="${bx + 32}" cy="103" r="9" fill="${boxStroke}"/>`}`;
    }).join('');
    const body = `
      ${badges}
      <rect x="32" y="156" width="576" height="14" rx="7" fill="${boxStroke}"/>
      <rect x="32" y="156" width="${barW}" height="14" rx="7" fill="#16a34a"/>
      <text x="32" y="206" fill="${ink}" font-size="22" font-weight="800" font-family="sans-serif">${unlocked} / ${total} BADGES UNLOCKED</text>
      <text x="608" y="206" text-anchor="end" fill="#9333ea" font-size="14" font-weight="800" font-family="sans-serif">SECRETS: ${hid} / 6</text>
    `;
    return { W, H, repeat: 0, frames: [0, 1, 2, 3].map((f) => ({ delay: 800, svg: fwrap(`${name}  |  BADGES`, '#16a34a', body, f) })) };
  }

  if (tab === 'stats') {
    const today = Number(sp.get('td') || 0);
    const earnT = Number(sp.get('et') || 0), shadyT = Number(sp.get('st') || 0), catchT = Number(sp.get('ct') || 0), otherT = Number(sp.get('ot') || 0);
    const maxV = Math.max(1, earnT, shadyT, catchT, otherT);
    const bars = [
      { lbl: 'EARN', val: earnT, col: '#16a34a' },
      { lbl: 'SHADY', val: shadyT, col: '#c084fc' },
      { lbl: 'CATCH', val: catchT, col: '#0284c7' },
      { lbl: 'OTHER', val: otherT, col: '#d97706' },
    ];
    const barRows = bars.map((b, i) => {
      const y = 104 + i * 30;
      const bw = Math.round(280 * (b.val / maxV));
      return `
        <text x="34" y="${y + 13}" fill="${muted}" font-size="12" font-weight="800" font-family="sans-serif">${b.lbl}</text>
        <rect x="114" y="${y}" width="280" height="16" rx="8" fill="${boxStroke}"/>
        <rect x="114" y="${y}" width="${Math.max(b.val > 0 ? 12 : 0, bw)}" height="16" rx="8" fill="${b.col}"/>
        <text x="408" y="${y + 13}" fill="${ink}" font-size="13" font-weight="800" font-family="sans-serif">+${num(b.val)} CC</text>
      `;
    }).join('');
    const body = `
      <text x="34" y="80" fill="${ink}" font-size="22" font-weight="800" font-family="sans-serif">TODAY EARNED: +${num(today)} CHEESE CHIPS</text>
      ${barRows}
    `;
    return { W, H, repeat: 0, frames: [0, 1, 2, 3].map((f) => ({ delay: 800, svg: fwrap(`${name}  |  DAILY ANALYSIS`, '#d97706', body, f) })) };
  }

  const wallet = Number(sp.get('w') || 0), vault = Number(sp.get('v') || 0);
  const crates = Number(sp.get('cr') || 0), lures = Number(sp.get('lu') || 0), gear = Number(sp.get('gr') || 0);
  const body = `
    <g transform="translate(104,134)">
      <rect x="-44" y="-36" width="88" height="72" rx="14" fill="${dark ? '#2b1e10' : '#fef3c7'}" stroke="#d97706" stroke-width="3"/>
      <line x1="-44" y1="-8" x2="44" y2="-8" stroke="#d97706" stroke-width="3"/>
      <rect x="-12" y="-16" width="24" height="16" rx="4" fill="#ffb703"/>
    </g>
    <rect x="192" y="54" width="200" height="72" rx="12" fill="${boxBg}" stroke="${boxStroke}" stroke-width="1.5"/>
    <text x="208" y="76" fill="${muted}" font-size="11" font-weight="800" font-family="sans-serif">WALLET (CHEESE CHIPS)</text>
    <text x="208" y="110" fill="#b45309" font-size="25" font-weight="800" font-family="sans-serif">${num(wallet)}</text>
    <rect x="406" y="54" width="200" height="72" rx="12" fill="${boxBg}" stroke="${boxStroke}" stroke-width="1.5"/>
    <text x="422" y="76" fill="${muted}" font-size="11" font-weight="800" font-family="sans-serif">VAULT</text>
    <text x="422" y="110" fill="${ink}" font-size="25" font-weight="800" font-family="sans-serif">${num(vault)}</text>
    <rect x="192" y="138" width="130" height="72" rx="12" fill="${boxBg}" stroke="${boxStroke}" stroke-width="1.5"/>
    <text x="206" y="160" fill="${muted}" font-size="11" font-weight="800" font-family="sans-serif">GEAR</text>
    <text x="206" y="196" fill="${ink}" font-size="23" font-weight="800" font-family="sans-serif">${gear}</text>
    <rect x="334" y="138" width="130" height="72" rx="12" fill="${boxBg}" stroke="${boxStroke}" stroke-width="1.5"/>
    <text x="348" y="160" fill="${muted}" font-size="11" font-weight="800" font-family="sans-serif">PACKS</text>
    <text x="348" y="196" fill="#9333ea" font-size="23" font-weight="800" font-family="sans-serif">${crates}</text>
    <rect x="476" y="138" width="130" height="72" rx="12" fill="${boxBg}" stroke="${boxStroke}" stroke-width="1.5"/>
    <text x="490" y="160" fill="${muted}" font-size="11" font-weight="800" font-family="sans-serif">LURES</text>
    <text x="490" y="196" fill="#15803d" font-size="23" font-weight="800" font-family="sans-serif">${lures}</text>
  `;
  return { W, H, repeat: 0, frames: [0, 1, 2, 3].map((f) => ({ delay: 800, svg: fwrap(`${name}  |  INVENTORY`, '#d97706', body, f) })) };
}

function buildShopViewFrames(sp) {
  const W = 640, H = 224;
  const cat = (sp.get('cat') || 'gear').toLowerCase();
  const wallet = Number(sp.get('w') || 0);
  const page = Number(sp.get('pg') || 1), maxP = Number(sp.get('mp') || 1);
  const dark = cat === 'blackmarket';
  const titles = { gear: 'GEAR & UPGRADES', rodent: 'BAIT & CRATES', silly: 'SILLY & CHAOS', blackmarket: 'BLACK MARKET', roles: 'PREMIUM ROLES' };
  const accent = dark ? '#c084fc' : cat === 'rodent' ? '#0284c7' : cat === 'silly' ? '#ec4899' : '#f59e0b';
  const ink = dark ? '#fff8eb' : '#241608';
  const muted = dark ? '#bfa98e' : '#785630';
  const icon = dark ? iconDiamond(104, 122, 1.45) : cat === 'rodent' ? iconRat(104, 124, 1.55) : cat === 'roles' ? iconCrown(104, 122, 1.45) : cat === 'silly' ? iconTopHat(104, 122, 1.45) : iconCheese(104, 122, 1.45);
  const body = `
    <circle cx="104" cy="124" r="54" fill="${dark ? '#201811' : '#fffdf8'}" stroke="${accent}" stroke-width="3"/>
    ${icon}
    <text x="190" y="96" fill="${ink}" font-size="30" font-weight="800" font-family="sans-serif">${esc(titles[cat] || 'CHEESE SHOP')}</text>
    <text x="190" y="134" fill="${dark ? '#ffe066' : '#d97706'}" font-size="21" font-weight="800" font-family="sans-serif">WALLET: ${num(wallet)} CHEESE CHIPS</text>
    <text x="190" y="170" fill="${muted}" font-size="14" font-weight="800" font-family="sans-serif">PAGE ${page} / ${maxP}  |  TAP BUY #1-#4 BELOW</text>
  `;
  return {
    W, H, repeat: 0,
    frames: [0, 1, 2, 3].map((f) => ({
      delay: 820,
      svg: dark ? darkFrame(W, H, 'BURROW STORE', accent, body, f) : brightFrame(W, H, 'BURROW STORE', accent, body, f),
    })),
  };
}

function buildDigSvg(sp) {
  const W = 640, H = 290;
  const opened = (sp.get('o') || '').split(',').filter(Boolean).map(Number);
  const rocks = (sp.get('r') || '').split(',').filter(Boolean).map(Number);
  const done = sp.get('done') === '1';
  const hitRock = done && opened.some((i) => rocks.includes(i));
  const pot = Number(sp.get('pot') || 0);
  const accent = hitRock ? '#e11d48' : done ? '#16a34a' : '#f59e0b';
  const cells = [];
  for (let i = 0; i < 9; i++) {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 36 + col * 74, y = 58 + row * 68;
    const isOpen = opened.includes(i), isRock = rocks.includes(i);
    let fill = '#fffdf8', stroke = '#dfc79b', inner = `<text x="${x + 32}" y="${y + 38}" text-anchor="middle" fill="#a88c65" font-size="18" font-weight="800" font-family="sans-serif">${i + 1}</text>`;
    if (isOpen && isRock) {
      fill = '#fee2e2'; stroke = '#e11d48';
      inner = `<polygon points="${x + 14},${y + 46} ${x + 32},${y + 14} ${x + 50},${y + 46}" fill="#57534e" stroke="#292524" stroke-width="2.5"/>`;
    } else if (isOpen) {
      fill = '#dcfce7'; stroke = '#16a34a';
      inner = iconCheese(x + 32, y + 32, 0.7);
    } else if (done && isRock) {
      fill = '#f5e8cc'; stroke = '#e11d48';
      inner = `<circle cx="${x + 32}" cy="${y + 30}" r="11" fill="#78716c"/>`;
    }
    cells.push(`<rect x="${x}" y="${y}" width="64" height="58" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="2.2"/>${inner}`);
  }
  const statusTxt = hitRock ? 'HIT A ROCK!' : done ? `CASHED +${num(pot)}` : `BASKET: ${num(pot)} CC`;
  return brightFrame(W, H, 'GARDEN DIG  -  3X3', accent, `
    ${cells.join('')}
    <text x="292" y="106" fill="#785630" font-size="14" font-weight="800" font-family="sans-serif">7 CHEESE PLOTS  |  2 ROCKS</text>
    <text x="292" y="156" fill="${accent}" font-size="32" font-weight="800" font-family="sans-serif">${esc(statusTxt)}</text>
    <text x="292" y="198" fill="#241608" font-size="15" font-weight="700" font-family="sans-serif">${done ? 'ROUND COMPLETE' : 'DIG ANOTHER PLOT OR CASH OUT'}</text>
  `);
}

function buildHaggleSvg(sp) {
  const W = 640, H = 260;
  const offer = Number(sp.get('o') || 140), pat = clamp(Number(sp.get('p') ?? 3), 0, 3);
  const rd = Number(sp.get('r') || 1), st = sp.get('st') || 'play';
  const accent = st === 'win' ? '#16a34a' : st === 'lose' ? '#e11d48' : '#f59e0b';
  const bars = [0, 1, 2].map((i) => `<rect x="${296 + i * 96}" y="164" width="82" height="16" rx="8" fill="${i < pat ? '#16a34a' : '#ebd6ad'}"/>`).join('');
  return brightFrame(W, H, `MARKET STALL  -  ROUND ${rd}/3`, accent, `
    <rect x="38" y="64" width="218" height="148" rx="16" fill="#fffdf8" stroke="#f59e0b" stroke-width="2.5"/>
    ${iconCheese(147, 138, 1.65)}
    <text x="296" y="96" fill="#785630" font-size="14" font-weight="800" font-family="sans-serif">${st === 'win' ? 'DEAL CLOSED' : st === 'lose' ? 'BUYER WALKED' : 'BUYER OFFER'}</text>
    <text x="296" y="142" fill="${accent}" font-size="36" font-weight="800" font-family="sans-serif">${num(offer)} CC</text>
    ${bars}
    <text x="296" y="210" fill="#241608" font-size="14" font-weight="800" font-family="sans-serif">PATIENCE: ${pat} / 3</text>
  `);
}

function buildKitchenSvg(sp) {
  const W = 640, H = 260;
  const ord = (sp.get('ord') || 'Fresh,Toasted,Herbs').split(',');
  const pk = (sp.get('pk') || '').split(',').filter(Boolean);
  const pay = Number(sp.get('pay') || 0);
  const done = pk.length >= 3;
  const accent = done ? (pay >= 300 ? '#16a34a' : pay >= 150 ? '#f59e0b' : '#e11d48') : '#f59e0b';
  const slots = [0, 1, 2].map((i) => {
    const bx = 34 + i * 194;
    const got = pk[i];
    const match = got && got === ord[i];
    const fill = !got ? '#fffdf8' : match ? '#dcfce7' : '#fee2e2';
    const stroke = !got ? '#dfc79b' : match ? '#16a34a' : '#e11d48';
    return `<rect x="${bx}" y="96" width="180" height="90" rx="13" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>
      <text x="${bx + 90}" y="124" text-anchor="middle" fill="#785630" font-size="12" font-weight="800" font-family="sans-serif">WANT: ${esc(ord[i] || '')}</text>
      <text x="${bx + 90}" y="164" text-anchor="middle" fill="#241608" font-size="22" font-weight="800" font-family="sans-serif">${esc(got || '?')}</text>`;
  }).join('');
  return brightFrame(W, H, 'CHEESE KITCHEN', accent, `
    <text x="34" y="76" fill="#241608" font-size="19" font-weight="800" font-family="sans-serif">TICKET: ${esc(ord.join(' + '))}</text>
    ${slots}
    <text x="34" y="226" fill="${accent}" font-size="20" font-weight="800" font-family="sans-serif">${done ? `SERVED  +${num(pay)} CHEESE CHIPS` : `STEP ${pk.length + 1} OF 3`}</text>
  `);
}

function buildSafeSvg(sp) {
  const W = 640, H = 260;
  const cur = (sp.get('cur') || '').split(',').filter(Boolean);
  const left = Number(sp.get('left') ?? 4);
  const ex = Number(sp.get('ex') || 0), nr = Number(sp.get('nr') || 0);
  const st = sp.get('st') || 'play';
  const accent = st === 'win' ? '#34d399' : st === 'lose' ? '#f43f5e' : '#c084fc';
  const boxes = [0, 1, 2].map((i) => {
    const bx = 42 + i * 116;
    const d = cur[i] || '_';
    return `<rect x="${bx}" y="72" width="98" height="106" rx="14" fill="#110d09" stroke="${accent}" stroke-width="2.5"/>
      <text x="${bx + 49}" y="138" text-anchor="middle" fill="#fff8eb" font-size="42" font-weight="800" font-family="sans-serif">${esc(d)}</text>`;
  }).join('');
  return darkFrame(W, H, 'VAULT SAFECRACK', accent, `
    ${boxes}
    <text x="418" y="98" fill="#bfa98e" font-size="13" font-weight="800" font-family="sans-serif">TRIES LEFT: ${left}</text>
    <circle cx="430" cy="134" r="8" fill="#34d399"/><text x="448" y="140" fill="#fff8eb" font-size="17" font-weight="800" font-family="sans-serif">${ex} EXACT</text>
    <circle cx="430" cy="168" r="8" fill="#ffb703"/><text x="448" y="174" fill="#fff8eb" font-size="17" font-weight="800" font-family="sans-serif">${nr} NEAR</text>
    <text x="42" y="220" fill="${accent}" font-size="16" font-weight="800" font-family="sans-serif">${st === 'lose' ? 'SAFE LOCKED OUT' : 'ENTER 3 UNIQUE DIGITS (1-4)'}</text>
  `);
}

function buildDuelSvg(sp) {
  const W = 640, H = 276;
  const opened = (sp.get('o') || '').split(',').filter(Boolean).map(Number);
  const trap = Number(sp.get('tr') ?? -1);
  const pot = Number(sp.get('pot') || 200);
  const turn = (sp.get('tn') || 'player').slice(0, 16);
  const done = sp.get('done') === '1';
  const accent = done ? '#34d399' : '#ffb703';
  const boxes = [0, 1, 2, 3, 4, 5].map((i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 38 + col * 192, y = 60 + row * 78;
    const isOpen = opened.includes(i), isTrap = done && i === trap;
    const fill = isTrap ? '#3d101b' : isOpen ? '#0d2b20' : '#201811';
    const stroke = isTrap ? '#f43f5e' : isOpen ? '#34d399' : '#4a3623';
    const lbl = isTrap ? 'SNAP!' : isOpen ? 'CLEAR' : `BOX ${i + 1}`;
    return `<rect x="${x}" y="${y}" width="176" height="64" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>
      <text x="${x + 88}" y="${y + 40}" text-anchor="middle" fill="${isTrap ? '#fda4af' : isOpen ? '#86efac' : '#fff8eb'}" font-size="18" font-weight="800" font-family="sans-serif">${lbl}</text>`;
  }).join('');
  return darkFrame(W, H, `MOUSETRAP DUEL  |  POT ${num(pot)} CHEESE CHIPS`, accent, `
    ${boxes}
    <text x="${W / 2}" y="242" text-anchor="middle" fill="${accent}" font-size="18" font-weight="800" font-family="sans-serif">${done ? `WINNER: ${esc(turn.toUpperCase())}` : `TURN: ${esc(turn.toUpperCase())}`}</text>
  `);
}

function buildSquadFrames(sp) {
  const W = 640, H = 266;
  const mode = sp.get('m') || 'exp';
  const p1 = (sp.get('n1') || 'Squad').slice(0, 16), p2 = (sp.get('n2') || 'Rival').slice(0, 16);
  const r1 = Number(sp.get('r1') || 100), r2 = Number(sp.get('r2') || 80);
  const pay = Number(sp.get('pay') || 0);
  const won = r1 >= r2;
  const frames = [];

  if (mode === 'battle') {
    const maxR = Math.max(1, r1, r2);
    for (let f = 0; f < 5; f++) {
      const prog = (f + 1) / 5;
      const w1 = Math.round(440 * (r1 / maxR) * prog), w2 = Math.round(440 * (r2 / maxR) * prog);
      const accent = f === 4 ? (won ? '#34d399' : '#f43f5e') : '#ffb703';
      frames.push({
        delay: f === 4 ? 6000 : 140,
        svg: darkFrame(W, H, 'RODENT SQUAD CLASH', accent, `
          <text x="38" y="84" fill="#fff8eb" font-size="16" font-weight="800" font-family="sans-serif">${esc(p1)} (${r1})</text>
          <rect x="38" y="94" width="440" height="20" rx="10" fill="#2b2016"/><rect x="38" y="94" width="${w1}" height="20" rx="10" fill="#34d399"/>
          <text x="38" y="152" fill="#fff8eb" font-size="16" font-weight="800" font-family="sans-serif">${esc(p2)} (${r2})</text>
          <rect x="38" y="162" width="440" height="20" rx="10" fill="#2b2016"/><rect x="38" y="162" width="${w2}" height="20" rx="10" fill="#f43f5e"/>
          <text x="38" y="226" fill="${accent}" font-size="22" font-weight="800" font-family="sans-serif">${f === 4 ? (won ? `${esc(p1.toUpperCase())} WINS +${num(pay)} CC` : `${esc(p2.toUpperCase())} WINS +${num(pay)} CC`) : 'CLASHING...'}</text>
        `),
      });
    }
    return { frames, W, H, repeat: -1 };
  }

  for (let f = 0; f < 5; f++) {
    const xPos = 82 + f * 96;
    const done = f === 4;
    frames.push({
      delay: done ? 6000 : 140,
      svg: brightFrame(W, H, 'SQUAD EXPEDITION', '#16a34a', `
        <rect x="36" y="138" width="568" height="14" rx="7" fill="#ebd6ad"/>
        <rect x="36" y="138" width="${Math.round(568 * ((f + 1) / 5))}" height="14" rx="7" fill="#16a34a"/>
        ${iconRat(xPos, 114, 1.15)}
        <text x="36" y="200" fill="#241608" font-size="26" font-weight="800" font-family="sans-serif">${done ? `RETURNED  +${num(pay)} CHEESE CHIPS` : 'EXPLORING TUNNELS...'}</text>
        <text x="36" y="230" fill="#785630" font-size="15" font-weight="700" font-family="sans-serif">SQUAD POWER: ${num(r1)}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}


// ===== SHADY ROULETTE ANIMATION (Dark Espresso & Gold Wheel, 640x276) =====
function buildRouletteFrames(sp) {
  const W = 640, H = 276;
  const landedNum = clamp(Number(sp.get('n') ?? 17), 0, 36);
  const landedCol = (sp.get('c') || 'red').toLowerCase();
  const pickCol = (sp.get('p') || 'red').toUpperCase();
  const won = sp.get('w') === '1';
  const diff = Number(sp.get('d') || 0);
  const colHex = (c) => (c === 'green' ? '#16a34a' : c === 'red' ? '#dc2626' : '#1f1914');

  const frames = [];
  for (let f = 0; f < 7; f++) {
    const done = f === 6;
    const rot = f * 52;
    const showNum = done ? landedNum : ((landedNum + (6 - f) * 7) % 37);
    const showCol = done ? landedCol : (showNum === 0 ? 'green' : showNum % 2 === 0 ? 'black' : 'red');
    const accent = done ? (won ? '#34d399' : '#f43f5e') : '#ffb703';

    // 12 decorative wheel spokes
    const spokes = Array.from({ length: 12 }, (_, i) => {
      const ang = (i * 30 + rot) * (Math.PI / 180);
      const x2 = (Math.cos(ang) * 70).toFixed(1), y2 = (Math.sin(ang) * 70).toFixed(1);
      const dotCol = i === 0 ? '#16a34a' : i % 2 === 0 ? '#dc2626' : '#26201a';
      const dx = (Math.cos(ang) * 56).toFixed(1), dy = (Math.sin(ang) * 56).toFixed(1);
      return `<line x1="0" y1="0" x2="${x2}" y2="${y2}" stroke="#4a3623" stroke-width="1.5"/>
        <circle cx="${dx}" cy="${dy}" r="6.5" fill="${dotCol}" stroke="#ffb703" stroke-opacity="0.45" stroke-width="1"/>`;
    }).join('');

    const ballAng = (-f * 68) * (Math.PI / 180);
    const bx = (Math.cos(ballAng) * (done ? 56 : 66)).toFixed(1);
    const by = (Math.sin(ballAng) * (done ? 56 : 66)).toFixed(1);

    frames.push({
      delay: done ? 6000 : 135,
      svg: darkFrame(W, H, 'ALLEY ROULETTE', accent, `
        <g transform="translate(148,144)">
          <circle r="76" fill="#24190e" stroke="#ffb703" stroke-width="3.5"/>
          <circle r="66" fill="#140e09" stroke="#6b4e31" stroke-width="2"/>
          ${spokes}
          <circle r="30" fill="${colHex(showCol)}" stroke="#ffe066" stroke-width="2.5"/>
          <text x="0" y="9" text-anchor="middle" fill="#fff8eb" font-size="24" font-weight="800" font-family="sans-serif">${showNum}</text>
          <circle cx="${bx}" cy="${by}" r="5.5" fill="#fff8eb"/>
        </g>
        <text x="276" y="102" fill="#bfa98e" font-size="13" font-weight="800" font-family="sans-serif">${done ? 'BALL LANDED ON' : `BET ON ${pickCol} - SPINNING...`}</text>
        <text x="276" y="150" fill="#fff8eb" font-size="36" font-weight="800" font-family="sans-serif">${done ? `${landedNum} ${landedCol.toUpperCase()}` : `${showNum} ...`}</text>
        <text x="276" y="196" fill="${accent}" font-size="20" font-weight="800" font-family="sans-serif">${done ? (won ? `WIN  +${num(diff)} CHEESE CHIPS` : `LOSS  -${num(Math.abs(diff))} CHEESE CHIPS`) : 'NO MORE BETS'}</text>
      `),
    });
  }
  return { frames, W, H, repeat: -1 };
}

// ===== LUCKY SCRATCH PACK CARD (Bright Mike's Fanclub Card, 640x270) =====
function buildScratchSvg(sp) {
  const W = 640, H = 270;
  const rev = (sp.get('r') || '').split(',').filter(Boolean).map(Number);
  const prizes = (sp.get('pr') || '?,?,?, ?,?,?').split(',');
  const done = sp.get('done') === '1';
  const msg = sp.get('msg') || 'TAP 3 TILES TO SCRATCH';
  const accent = done ? '#16a34a' : '#f59e0b';

  const tiles = Array.from({ length: 6 }, (_, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 34 + col * 194, y = 60 + row * 78;
    const isRev = rev.includes(i) || done;
    const val = (prizes[i] || '?').trim();
    const fill = !isRev ? '#ffe8b6' : val.includes('RODENT') ? '#dbeafe' : val.includes('CRATE') ? '#f3e8ff' : '#dcfce7';
    const stroke = !isRev ? '#d97706' : val.includes('RODENT') ? '#0284c7' : val.includes('CRATE') ? '#9333ea' : '#16a34a';
    const fg = !isRev ? '#92400e' : '#241608';
    return `<rect x="${x}" y="${y}" width="178" height="64" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>
      <text x="${x + 89}" y="${y + 40}" text-anchor="middle" fill="${fg}" font-size="${isRev ? 15 : 18}" font-weight="800" font-family="sans-serif">${esc(isRev ? val : `TILE ${i + 1}`)}</text>`;
  }).join('');

  return brightFrame(W, H, 'LUCKY SCRATCH PACK', accent, `
    ${tiles}
    <text x="${W / 2}" y="242" text-anchor="middle" fill="#241608" font-size="16" font-weight="800" font-family="sans-serif">${esc(msg.slice(0, 48))}</text>
  `);
}


// ===== UNIQUE MIKE'S FANCLUB ACHIEVEMENT POPUP GIF (640x210) =====
function buildAchCardFrames(sp) {
  const W = 640, H = 210;
  const name = (sp.get('n') || 'Achievement').slice(0, 26);
  const desc = (sp.get('d') || '').slice(0, 48);
  const user = (sp.get('u') || 'member').slice(0, 20);
  const secret = sp.get('sec') === '1';
  const accent = secret ? '#c084fc' : '#34d399';
  const frames = [];
  for (let f = 0; f < 4; f++) {
    const bob = f % 2 === 0 ? -3 : 2;
    frames.push({
      delay: 750,
      svg: darkFrame(W, H, secret ? 'SECRET UNLOCKED' : 'ACHIEVEMENT UNLOCKED', accent, `
        <circle cx="96" cy="${114 + bob}" r="46" fill="#24190e" stroke="${accent}" stroke-width="3"/>
        ${iconCrown(96, 114 + bob, 1.05)}
        <text x="170" y="92" fill="#ffe066" font-size="24" font-weight="800" font-family="sans-serif">${esc(name)}</text>
        <text x="170" y="128" fill="#fff8eb" font-size="14" font-weight="700" font-family="sans-serif">${esc(desc)}</text>
        <text x="170" y="164" fill="#bfa98e" font-size="12" font-weight="700" font-family="sans-serif">UNLOCKED BY ${esc(user.toUpperCase())}</text>
      `, f),
    });
  }
  return { frames, W, H, repeat: 0 };
}

// ===== UNIQUE MIKE'S FANCLUB RAT PASS XP GIF (640x200) =====
function buildPassCardFrames(sp) {
  const W = 640, H = 200;
  const lvl = Number(sp.get('lvl') || 0);
  const xp = Number(sp.get('xp') || 0);
  const maxXp = Math.max(1, Number(sp.get('max') || 550));
  const add = Number(sp.get('add') || 0);
  const reason = (sp.get('r') || 'Progress').slice(0, 38);
  const lvlUp = sp.get('up') === '1';
  const accent = lvlUp ? '#ffe066' : '#38bdf8';
  const frames = [];
  for (let f = 0; f < 4; f++) {
    const prog = clamp((xp / maxXp) * (f < 2 ? 0.85 : 1), 0, 1);
    const barW = Math.round(410 * prog);
    frames.push({
      delay: 750,
      svg: darkFrame(W, H, lvlUp ? `RAT PASS LEVEL UP  ->  LVL ${lvl}` : `RAT PASS  |  LVL ${lvl}`, accent, `
        <circle cx="88" cy="112" r="40" fill="#201811" stroke="${accent}" stroke-width="3"/>
        ${iconCheese(88, 114, 0.92)}
        <text x="156" y="88" fill="#fff8eb" font-size="20" font-weight="800" font-family="sans-serif">${esc(reason)}</text>
        <rect x="156" y="106" width="410" height="18" rx="9" fill="#2c2117"/>
        <rect x="156" y="106" width="${barW}" height="18" rx="9" fill="${accent}"/>
        <text x="156" y="152" fill="${accent}" font-size="15" font-weight="800" font-family="sans-serif">${num(xp)} / ${num(maxXp)} XP  (+${num(add)})${lvlUp ? '   CLAIM IN /PASS!' : ''}</text>
      `, f),
    });
  }
  return { frames, W, H, repeat: 0 };
}


// ===== 3-SLOT RODENT SQUAD CARD (640x250, Animated Shimmer) =====
function buildSquadViewFrames(sp) {
  const W = 640, H = 250;
  const owner = (sp.get('n') || 'member').slice(0, 18);
  const totalPwr = Number(sp.get('pwr') || 0);
  const slots = [0, 1, 2].map((i) => {
    const raw = sp.get(`s${i}`) || '';
    const [nm, tier, pwr] = raw.split('|');
    return { name: nm || 'EMPTY SLOT', tier: (tier || '').toLowerCase(), pwr: Number(pwr || 0), empty: !nm };
  });

  const cards = slots.map((s, i) => {
    const bx = 28 + i * 198;
    const col = s.empty ? '#4a3623' : (TIER_COLORS[s.tier] || '#ffb703');
    return `
      <rect x="${bx}" y="66" width="186" height="122" rx="14" fill="#201811" stroke="${col}" stroke-width="2.5"/>
      <text x="${bx + 93}" y="90" text-anchor="middle" fill="${col}" font-size="11" font-weight="800" font-family="sans-serif">${s.empty ? `SLOT ${i + 1}` : esc(s.tier.toUpperCase())}</text>
      ${s.empty ? `<circle cx="${bx + 93}" cy="126" r="16" fill="#2e2217"/>` : iconRat(bx + 93, 126, 0.95)}
      <text x="${bx + 93}" y="164" text-anchor="middle" fill="#fff8eb" font-size="12.5" font-weight="800" font-family="sans-serif">${esc(s.name.slice(0, 14))}</text>
      <text x="${bx + 93}" y="181" text-anchor="middle" fill="#ffe066" font-size="11" font-weight="800" font-family="sans-serif">${s.empty ? '-' : `PWR ${s.pwr}`}</text>
    `;
  }).join('');

  return {
    W, H, repeat: 0,
    frames: [0, 1, 2, 3].map((f) => ({
      delay: 800,
      svg: darkFrame(W, H, `${owner}  |  RODENT SQUAD`, '#ffb703', `
        ${cards}
        <text x="28" y="222" fill="#ffe066" font-size="18" font-weight="800" font-family="sans-serif">TOTAL SQUAD POWER: ${num(totalPwr)}</text>
      `, f),
    })),
  };
}

// ===== /LAST SPAWN STATUS CARD (640x210, Pulsing Alert or Last Catch) =====
function buildLastCardFrames(sp) {
  const W = 640, H = 210;
  const waiting = sp.get('w') === '1';
  const name = (sp.get('n') || 'Wild Rodent').slice(0, 22);
  const tier = (sp.get('t') || 'common').toUpperCase();
  const by = (sp.get('by') || 'member').slice(0, 18);
  const ms = sp.get('ms') || '-';
  const ago = sp.get('ago') || 'just now';
  const win = sp.get('win') || '12-15M';

  if (waiting) {
    return {
      W, H, repeat: 0,
      frames: [0, 1, 2, 3].map((f) => {
        const ring = 44 + (f % 2) * 8;
        return {
          delay: 620,
          svg: darkFrame(W, H, 'WILD RODENT WAITING NOW!', '#ffb703', `
            <circle cx="96" cy="116" r="${ring}" fill="none" stroke="#ffb703" stroke-width="3" opacity="${f % 2 === 0 ? 0.8 : 0.35}"/>
            <circle cx="96" cy="116" r="40" fill="#24190e" stroke="#ffe066" stroke-width="2.5"/>
            ${iconRat(96, 118, 1.25)}
            <text x="168" y="96" fill="#ffe066" font-size="25" font-weight="800" font-family="sans-serif">${esc(name)}</text>
            <text x="168" y="130" fill="#fff8eb" font-size="15" font-weight="700" font-family="sans-serif">SPAWNED ${esc(ago.toUpperCase())}  |  STILL UNCAUGHT!</text>
            <text x="168" y="162" fill="#34d399" font-size="13.5" font-weight="800" font-family="sans-serif">GO GRAB IT IN THE CATCH CHANNEL</text>
          `, f),
        };
      }),
    };
  }

  return {
    W, H, repeat: 0,
    frames: [0, 1, 2, 3].map((f) => ({
      delay: 820,
      svg: brightFrame(W, H, `LAST CATCH  |  WINDOW ${win}`, '#16a34a', `
        <circle cx="96" cy="116" r="44" fill="#fffcf5" stroke="#16a34a" stroke-width="3"/>
        ${iconRat(96, 118, 1.3)}
        <text x="168" y="92" fill="#1f1307" font-size="24" font-weight="800" font-family="sans-serif">${esc(name)} (${esc(tier)})</text>
        <text x="168" y="128" fill="#5e4120" font-size="15" font-weight="800" font-family="sans-serif">CAUGHT BY ${esc(by.toUpperCase())} IN ${esc(ms.toUpperCase())}</text>
        <text x="168" y="162" fill="#15803d" font-size="13.5" font-weight="800" font-family="sans-serif">${esc(ago.toUpperCase())}  |  NO RODENT WAITING RIGHT NOW</text>
      `, f),
    })),
  };
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const anim = (searchParams.get('anim') || '').toLowerCase();

  if (anim === 'roulette') { const g = buildRouletteFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'scratch') return renderPng(buildScratchSvg(searchParams));
  if (anim === 'slots') { const g = buildSlotsFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'coin') { const g = buildCoinFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'dice') { const g = buildDiceFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'trap') { const g = buildTrapFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'cups') { const g = buildCupsFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'heist') { const g = buildHeistFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'daily') { const g = buildDailyFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'work') { const g = buildWorkFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'forage') { const g = buildForageFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'vault') return renderPng(buildVaultSvg(searchParams));
  if (anim === 'bj') return renderPng(buildBlackjackSvg(searchParams));
  if (anim === 'rodent') return renderPng(buildRodentFallbackSvg(searchParams));
  if (anim === 'achcard') { const g = buildAchCardFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'passcard') { const g = buildPassCardFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'squadview') { const g = buildSquadViewFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'lastcard') { const g = buildLastCardFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'inv') { const g = buildInvFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'shopview') { const g = buildShopViewFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
  if (anim === 'dig') return renderPng(buildDigSvg(searchParams));
  if (anim === 'haggle') return renderPng(buildHaggleSvg(searchParams));
  if (anim === 'kitchen') return renderPng(buildKitchenSvg(searchParams));
  if (anim === 'safe') return renderPng(buildSafeSvg(searchParams));
  if (anim === 'duel') return renderPng(buildDuelSvg(searchParams));
  if (anim === 'squad') { const g = buildSquadFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }

  const rawView = (searchParams.get('view') || 'wallet').toLowerCase();
  const view = ['wallet', 'board', 'market'].includes(rawView) ? rawView : 'wallet';
  const settingsRows = await sb('economy_meta?key=eq.settings&select=val');
  const biasMap = (settingsRows && settingsRows[0] && settingsRows[0].val && settingsRows[0].val.market_bias) || {};

  if (view === 'market' || anim === 'market') {
    const g = buildMarketGifFrames(biasMap);
    return renderGif(g.frames, g.W, g.H, { repeat: g.repeat });
  }

  const uid = searchParams.get('uid') || '';
  const name = searchParams.get('name') || '';
  let avatarUrl = searchParams.get('avatar') || '';

  const data = {
    uid,
    name,
    avatarUri: null,
    biasMap,
    crown: { holder_id: null, holder_name: null, price: 2000 },
    user: { user_id: uid, wallet: 100, vault: 0, vault_cap: 2500, karma: 0, padlocks: 0, lucky_crumbs: 0, fake_alibis: 0, word_clean_streak: 0, count_clean_streak: 0, burrow_level: 0, bounty: 0, portfolio: {}, total_catches: 0, top_hat: false, bypass_cooldowns: false },
    leaders: [],
  };

  const crownRows = await sb('economy_meta?key=eq.crown&select=val');
  if (crownRows && crownRows[0] && crownRows[0].val) data.crown = crownRows[0].val;

  if (view === 'board') {
    const rows = await sb('economy_users?select=user_id,username,wallet,vault,bounty&limit=200');
    data.leaders = (rows || [])
      .map((r) => ({ id: r.user_id, name: r.username || 'member', total: Number(r.wallet || 0) + Number(r.vault || 0), bounty: Number(r.bounty || 0) }))
      .sort((a, b) => b.total - a.total);
    const g = buildBoardGifFrames(data);
    return renderGif(g.frames, g.W, g.H, { repeat: g.repeat });
  }

  const rows = uid ? await sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}&select=*`) : [];
  if (rows && rows[0]) {
    data.user = rows[0];
    if (!avatarUrl && rows[0].avatar_hash && rows[0].avatar_hash !== '0') {
      avatarUrl = `https://cdn.discordapp.com/avatars/${uid}/${rows[0].avatar_hash}.png?size=128`;
    }
  }
  data.avatarUri = await fetchAvatarDataUri(avatarUrl);
  const g = buildWalletGifFrames(data);
  return renderGif(g.frames, g.W, g.H, { repeat: g.repeat });
}
