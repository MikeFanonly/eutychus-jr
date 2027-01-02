// Visual Card & 3D-Shaded Animated GIF Engine for Eutychus Jr. v9 (Mike's Fanclub Edition)
// Real filled Outfit Bold/Medium typography via opentype.js + @fontsource/outfit.
// Inspired by the Ratbellion Foil rank card: dark obsidian + metallic gold foil + diagonal sheen
// + soft golden bokeh embers + 3D-shaded Mike Mouse riding glowing XP bars toward 3D cheese!

import fs from 'node:fs';
import { createRequire } from 'node:module';

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;
const JR_BOT_TOKEN = (process.env.JR_BOT_TOKEN || '').trim();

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
  common: '#9ca3af',
  uncommon: '#22c55e',
  rare: '#38bdf8',
  epic: '#a855f7',
  mythic: '#f43f5e',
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
const clipChars = (s, max) => Array.from(String(s || '')).slice(0, max).join('');

function hash32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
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
    const headers = { apikey: SB_KEY };
    if (SB_KEY && !SB_KEY.startsWith('sb_')) headers.Authorization = `Bearer ${SB_KEY}`;
    const res = await fetch(`${SB_URL}/rest/v1/${path}`, { headers });
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

async function fetchAvatarDataUri(url) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1800) });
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

// ===== REAL FILLED GEOMETRIC TYPOGRAPHY ENGINE (opentype.js + @fontsource/outfit + Unicode Fallbacks) =====
const AESTHETIC_CHAR_MAP = {
  '\uAA96': 'a', '\uAA80': 'k', '\uAA84': 'c', '\uAA8A': 's', '\uAA94': 't',
  '\u1D00': 'A', '\u0299': 'B', '\u1D04': 'C', '\u1D05': 'D', '\u1D07': 'E',
  '\uA730': 'F', '\u0262': 'G', '\u029C': 'H', '\u026A': 'I', '\u1D0A': 'J',
  '\u1D0B': 'K', '\u029F': 'L', '\u1D0D': 'M', '\u0274': 'N', '\u1D0F': 'O',
  '\u1D18': 'P', '\u0280': 'R', '\uA731': 'S', '\u1D1B': 'T', '\u1D1C': 'U',
  '\u1D20': 'V', '\u1D21': 'W', '\u028F': 'Y', '\u1D22': 'Z',
  '\u0251': 'a', '\u0261': 'g', '\u0131': 'i', '\u028A': 'u', '\u0142': 'l',
  '\u00D8': 'O', '\u00F8': 'o', '\u2113': 'l', '\u2122': 'TM',
};
const INVISIBLE_CHAR_RE = /^[\u0000-\u001F\u007F-\u009F\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFE00-\uFE0F\uFEFF\uFFF0-\uFFFF]$/;

function isValidFontBytes(buf) {
  if (!buf || buf.length < 1000) return false;
  const h = buf.subarray(0, 4).toString('latin1');
  return h === '\x00\x01\x00\x00' || h === 'OTTO' || h === 'true' || h === 'ttcf' || h === 'wOFF';
}

function firstRenderableInitial(raw) {
  for (const ch of Array.from(String(raw || '').normalize('NFC'))) {
    const mapped = AESTHETIC_CHAR_MAP[ch] || ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    if (/[A-Za-z0-9\u00C0-\u024F\u0370-\u04FF]/.test(mapped)) {
      return (Array.from(mapped)[0] || 'M').toUpperCase();
    }
  }
  return 'M';
}

let _fontsCache = null;
let _fontsRetryAfter = 0;
let _fontsInFlight = null;

async function loadFonts() {
  if (_fontsCache && (_fontsRetryAfter === 0 || Date.now() < _fontsRetryAfter)) return _fontsCache;
  if (_fontsInFlight) return _fontsInFlight;

  _fontsInFlight = (async () => {
    try {
      const otMod = await import('opentype.js');
      const opentype = otMod.default || otMod;
      const req = createRequire(import.meta.url);

      const loadOne = async (existing, pkgRel, cdnUrls, tmpPath = null) => {
        if (existing) return existing;
        if (pkgRel) {
          try {
            const p = req.resolve(pkgRel);
            const buf = fs.readFileSync(p);
            return opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
          } catch {}
        }
        if (tmpPath && fs.existsSync(tmpPath)) {
          try {
            const buf = fs.readFileSync(tmpPath);
            if (isValidFontBytes(buf)) {
              return opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
            }
            fs.unlinkSync(tmpPath);
          } catch {
            try { fs.unlinkSync(tmpPath); } catch {}
          }
        }
        const urls = Array.isArray(cdnUrls) ? cdnUrls : [cdnUrls];
        for (const u of urls) {
          if (!u) continue;
          try {
            const r = await fetch(u, { signal: AbortSignal.timeout(4500) });
            if (!r.ok) continue;
            const buf = Buffer.from(await r.arrayBuffer());
            if (!isValidFontBytes(buf)) continue;
            const parsed = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
            if (tmpPath) {
              try { fs.writeFileSync(tmpPath, buf); } catch {}
            }
            return parsed;
          } catch {}
        }
        return null;
      };

      const prev = _fontsCache || {};
      const [bold, regular, boldExt, regularExt, uniBold, symFont] = await Promise.all([
        loadOne(prev.bold, '@fontsource/outfit/files/outfit-latin-800-normal.woff', 'https://cdn.jsdelivr.net/npm/@fontsource/outfit/files/outfit-latin-800-normal.woff'),
        loadOne(prev.regular, '@fontsource/outfit/files/outfit-latin-600-normal.woff', 'https://cdn.jsdelivr.net/npm/@fontsource/outfit/files/outfit-latin-600-normal.woff'),
        loadOne(prev.boldExt, '@fontsource/outfit/files/outfit-latin-ext-800-normal.woff', 'https://cdn.jsdelivr.net/npm/@fontsource/outfit/files/outfit-latin-ext-800-normal.woff'),
        loadOne(prev.regularExt, '@fontsource/outfit/files/outfit-latin-ext-600-normal.woff', 'https://cdn.jsdelivr.net/npm/@fontsource/outfit/files/outfit-latin-ext-600-normal.woff'),
        loadOne(prev.uniBold, null, [
          'https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans-Bold.ttf',
          'https://cdn.jsdelivr.net/gh/notofonts/latin-greek-cyrillic@main/fonts/NotoSans/hinted/ttf/NotoSans-Bold.ttf',
        ], '/tmp/chips-dejavu-bold.ttf'),
        loadOne(prev.symFont, null, [
          'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/notosanssymbols2/NotoSansSymbols2-Regular.ttf',
          'https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssymbols2/NotoSansSymbols2-Regular.ttf',
        ], '/tmp/chips-noto-symbols2.ttf'),
      ]);

      const result = {
        bold: bold || regular,
        regular: regular || bold,
        boldExt: boldExt || regularExt,
        regularExt: regularExt || boldExt,
        uniBold,
        symFont,
      };
      _fontsCache = result;
      _fontsRetryAfter = (result.bold && result.uniBold && result.symFont) ? 0 : Date.now() + 60_000;
      return result;
    } catch {
      return _fontsCache || { bold: null, regular: null, boldExt: null, regularExt: null, uniBold: null, symFont: null };
    } finally {
      _fontsInFlight = null;
    }
  })();
  return _fontsInFlight;
}

function decodeEntities(str) {
  return str.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

function fontHasChar(font, ch) {
  if (!font || !ch) return false;
  try {
    return font.charToGlyphIndex(ch) > 0;
  } catch {
    return false;
  }
}

function buildGlyphTokens(text, chain) {
  const tokens = [];
  for (const rawCh of Array.from(text.normalize('NFC'))) {
    const cp = rawCh.codePointAt(0);
    if (INVISIBLE_CHAR_RE.test(rawCh) || (cp >= 0xE0100 && cp <= 0xE01EF)) continue;
    const ch = /^[\u00A0\u2000-\u200A\u202F\u205F\u3000]$/.test(rawCh) ? ' ' : rawCh;

    let matched = null;
    for (const f of chain) {
      if (fontHasChar(f, ch)) { matched = { font: f, ch }; break; }
    }
    if (matched) {
      tokens.push(matched);
      continue;
    }

    // Fallback for stylized/aesthetic Unicode letters not present in loaded fonts (never emit .notdef boxes)
    const mapped = AESTHETIC_CHAR_MAP[ch] || ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    if (mapped && mapped !== ch) {
      for (const nc of Array.from(mapped)) {
        if (INVISIBLE_CHAR_RE.test(nc)) continue;
        for (const f of chain) {
          if (fontHasChar(f, nc)) { tokens.push({ font: f, ch: nc }); break; }
        }
      }
    }
  }
  while (tokens.length && tokens[0].ch === ' ') tokens.shift();
  while (tokens.length && tokens[tokens.length - 1].ch === ' ') tokens.pop();
  return tokens;
}

function applyTypography(svg, fonts) {
  if (!fonts || (!fonts.bold && !fonts.regular)) return svg;
  return svg.replace(/<text\b([^>]*)>([\s\S]*?)<\/text>/g, (full, attrs, rawInner) => {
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
    const opacity = getAttr('opacity', '');
    const shadow = getAttr('data-shadow', '');

    const primary = (weight >= 700 ? fonts.bold : fonts.regular) || fonts.bold || fonts.regular;
    if (!primary) return full;

    const opts = { kerning: true, letterSpacing: ls > 0 ? ls / Math.max(8, size) : 0 };
    const chars = Array.from(clean);
    const allInPrimary = chars.every((ch) => !INVISIBLE_CHAR_RE.test(ch) && fontHasChar(primary, ch));

    let d = '';
    if (allInPrimary) {
      const adv = primary.getAdvanceWidth(clean, size, opts);
      let startX = x;
      if (anchor === 'middle') startX = x - adv / 2;
      else if (anchor === 'end') startX = x - adv;
      d = primary.getPath(clean, startX, y, size, opts).toPathData(2);
    } else {
      const extFont = weight >= 700 ? fonts.boldExt : fonts.regularExt;
      const chain = [primary, extFont, fonts.uniBold, fonts.symFont].filter(Boolean);
      const tokens = buildGlyphTokens(clean, chain);
      if (!tokens.length) return '';

      const extraPx = ls > 0 ? (ls / Math.max(8, size)) * size : 0;
      const advances = tokens.map((tok, idx) => {
        let w = tok.font.getAdvanceWidth(tok.ch, size);
        if (idx + 1 < tokens.length) {
          if (tokens[idx + 1].font === tok.font) {
            try {
              const g1 = tok.font.charToGlyph(tok.ch);
              const g2 = tok.font.charToGlyph(tokens[idx + 1].ch);
              w += tok.font.getKerningValue(g1, g2) * (size / tok.font.unitsPerEm);
            } catch {}
          }
          w += extraPx;
        }
        return w;
      });
      const totalAdv = advances.reduce((acc, v) => acc + v, 0);
      let curX = x;
      if (anchor === 'middle') curX = x - totalAdv / 2;
      else if (anchor === 'end') curX = x - totalAdv;

      const pathParts = [];
      for (let idx = 0; idx < tokens.length; idx++) {
        const tok = tokens[idx];
        const part = tok.font.getPath(tok.ch, curX, y, size).toPathData(2);
        if (part) pathParts.push(part);
        curX += advances[idx];
      }
      d = pathParts.join(' ');
    }

    if (!d) return '';
    const opAttr = opacity ? ` opacity="${opacity}"` : '';
    const shEl = shadow ? `<path d="${d}" transform="translate(0,1.6)" fill="#000000" opacity="0.48"/>` : '';
    return `${shEl}<path d="${d}" fill="${fill}"${opAttr}/>`;
  });
}

// ===== 3D-SHADED PROCEDURAL OBJECTS & MIKE'S FANCLUB SPRITES =====
function emberDot(cx, cy, r = 5, color = '#ffe066', op = 0.55) {
  return `<circle cx="${cx}" cy="${cy}" r="${(r * 1.45).toFixed(1)}" fill="${color}" opacity="${(op * 0.22).toFixed(2)}"/>
    <circle cx="${cx}" cy="${cy}" r="${Math.max(1.8, r * 0.52).toFixed(1)}" fill="${color}" opacity="${op.toFixed(2)}"/>`;
}

function cheese3D(cx, cy, s = 1) {
  return `<g transform="translate(${cx},${cy}) scale(${s})">
    <ellipse cx="2" cy="20" rx="28" ry="7" fill="#000000" opacity="0.35"/>
    <polygon points="-24,-6 6,-22 26,-11 -22,4" fill="url(#gChTop)" stroke="#92400e" stroke-width="1.3" stroke-linejoin="round"/>
    <polygon points="-24,-6 -22,4 -22,16 -24,10" fill="#b45309"/>
    <polygon points="-22,4 26,-11 26,12 -22,16" fill="url(#gChFront)" stroke="#92400e" stroke-width="1.3" stroke-linejoin="round"/>
    <ellipse cx="-8" cy="9" rx="5.2" ry="4.6" fill="#92400e" opacity="0.68"/>
    <ellipse cx="-7.2" cy="9.8" rx="4.2" ry="3.4" fill="#d97706" opacity="0.6"/>
    <ellipse cx="9" cy="5" rx="6.2" ry="5.4" fill="#92400e" opacity="0.68"/>
    <ellipse cx="9.8" cy="5.8" rx="4.9" ry="4.0" fill="#d97706" opacity="0.58"/>
    <circle cx="19" cy="-2" r="3.1" fill="#92400e" opacity="0.65"/>
    <circle cx="-1" cy="-9" r="3.2" fill="#d97706" opacity="0.55"/>
    <path d="M-20,-4 L6,-19 L22,-10" fill="none" stroke="#fffbeb" stroke-width="1.4" opacity="0.65" stroke-linecap="round"/>
  </g>`;
}

function mouse3D(cx, cy, s = 1, facingRight = true) {
  const sx = facingRight ? s : -s;
  return `<g transform="translate(${cx},${cy}) scale(${sx},${s})">
    <ellipse cx="0" cy="18" rx="22" ry="6" fill="#000000" opacity="0.38"/>
    <path d="M-16,12 C-28,14 -30,2 -22,-2" fill="none" stroke="#f9a8d4" stroke-width="3.2" stroke-linecap="round"/>
    <ellipse cx="-3" cy="5" rx="18" ry="13" fill="url(#gMouseBody)" stroke="#3f3f46" stroke-width="1.4"/>
    <circle cx="-5" cy="-9" r="8.5" fill="url(#gMouseEar)" stroke="#3f3f46" stroke-width="1.3"/>
    <circle cx="-5" cy="-9" r="4.6" fill="#fda4af"/>
    <circle cx="8" cy="-10" r="8.5" fill="url(#gMouseEar)" stroke="#3f3f46" stroke-width="1.3"/>
    <circle cx="8" cy="-10" r="4.6" fill="#fda4af"/>
    <ellipse cx="6" cy="2" rx="14" ry="11" fill="url(#gMouseFace)" stroke="#3f3f46" stroke-width="1.3"/>
    <ellipse cx="4" cy="-3" rx="6" ry="3.5" fill="#ffffff" opacity="0.22"/>
    <circle cx="11" cy="-1" r="2.7" fill="#111827"/>
    <circle cx="11.9" cy="-1.9" r="0.95" fill="#ffffff"/>
    <ellipse cx="20" cy="3" rx="3.4" ry="2.7" fill="#fb7185" stroke="#be123c" stroke-width="0.9"/>
    <circle cx="20.8" cy="2.2" r="0.9" fill="#ffe4e6"/>
    <line x1="15" y1="6" x2="25" y2="5" stroke="#d4d4d8" stroke-width="1" opacity="0.8"/>
    <line x1="15" y1="8" x2="24" y2="9.5" stroke="#d4d4d8" stroke-width="1" opacity="0.8"/>
  </g>`;
}

function crown3D(cx, cy, s = 1) {
  return `<g transform="translate(${cx},${cy}) scale(${s})">
    <ellipse cx="0" cy="22" rx="24" ry="5.5" fill="#000000" opacity="0.38"/>
    <polygon points="-22,12 -26,-12 -10,1 0,-18 10,1 26,-12 22,12" fill="url(#gGold)" stroke="#92400e" stroke-width="1.6" stroke-linejoin="round"/>
    <polygon points="0,-18 10,1 26,-12 22,12 0,12" fill="#f59e0b" opacity="0.25"/>
    <rect x="-22" y="11" width="44" height="7" rx="3" fill="url(#gGoldDark)" stroke="#78350f" stroke-width="1.4"/>
    <circle cx="0" cy="-19" r="3.4" fill="#fffbeb"/>
    <circle cx="-26" cy="-13" r="2.6" fill="#fde68a"/>
    <circle cx="26" cy="-13" r="2.6" fill="#fde68a"/>
    <circle cx="0" cy="5" r="3.2" fill="#f43f5e" stroke="#ffe4e6" stroke-width="1"/>
    <circle cx="-12" cy="7" r="2.2" fill="#38bdf8"/>
    <circle cx="12" cy="7" r="2.2" fill="#38bdf8"/>
  </g>`;
}

function diamond3D(cx, cy, s = 1) {
  return `<g transform="translate(${cx},${cy}) scale(${s})">
    <ellipse cx="0" cy="24" rx="18" ry="5" fill="#000000" opacity="0.35"/>
    <polygon points="0,-24 22,-5 0,22 -22,-5" fill="url(#gGem)" stroke="#e0f2fe" stroke-width="1.6" stroke-linejoin="round"/>
    <polygon points="0,-24 9,-5 0,22 -9,-5" fill="#bae6fd" opacity="0.35"/>
    <polygon points="-22,-5 -9,-5 0,-24" fill="#ffffff" opacity="0.45"/>
    <polyline points="-22,-5 22,-5" stroke="#e0f2fe" stroke-width="1.3"/>
  </g>`;
}

function bomb3D(cx, cy, s = 1) {
  return `<g transform="translate(${cx},${cy}) scale(${s})">
    <ellipse cx="0" cy="23" rx="18" ry="5" fill="#000000" opacity="0.42"/>
    <circle cx="-2" cy="5" r="17" fill="url(#gBomb)" stroke="#52525b" stroke-width="1.5"/>
    <ellipse cx="-8" cy="-1" rx="5.5" ry="3.5" transform="rotate(-30 -8 -1)" fill="#ffffff" opacity="0.24"/>
    <rect x="-7" y="-15" width="10" height="6" rx="2" fill="#71717a" stroke="#27272a"/>
    <path d="M-2,-15 C5,-24 14,-21 17,-14" fill="none" stroke="#d97706" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="18" cy="-13" r="6.2" fill="#fb7185" opacity="0.85"/>
    <circle cx="18" cy="-13" r="3.1" fill="#fef08a"/>
  </g>`;
}

function topHat3D(cx, cy, s = 1) {
  return `<g transform="translate(${cx},${cy}) scale(${s})">
    <ellipse cx="0" cy="8" rx="24" ry="5.5" fill="#000000" opacity="0.35"/>
    <rect x="-15" y="-20" width="30" height="24" rx="4" fill="url(#gBomb)" stroke="#ffb703" stroke-width="1.6"/>
    <rect x="-15" y="-3" width="30" height="5.5" fill="url(#gGold)"/>
    <ellipse cx="0" cy="5" rx="24" ry="5.5" fill="#18120c" stroke="#ffb703" stroke-width="1.8"/>
    <rect x="-10" y="-17" width="4" height="12" rx="2" fill="#ffffff" opacity="0.16"/>
  </g>`;
}

function slotIcon3D(code, cx, cy) {
  if (code === 'C') return cheese3D(cx, cy, 0.96);
  if (code === 'R') return mouse3D(cx, cy, 0.92, true);
  if (code === 'D') return diamond3D(cx, cy, 0.94);
  if (code === 'K') return crown3D(cx, cy, 0.94);
  return bomb3D(cx, cy, 0.94);
}

function die3D(cx, cy, val, angle = 0, accent = '#f43f5e') {
  const pipsMap = {
    1: [[0, 0]],
    2: [[-15, -15], [15, 15]],
    3: [[-15, -15], [0, 0], [15, 15]],
    4: [[-15, -15], [15, -15], [-15, 15], [15, 15]],
    5: [[-15, -15], [15, -15], [0, 0], [-15, 15], [15, 15]],
    6: [[-15, -16], [15, -16], [-15, 0], [15, 0], [-15, 16], [15, 16]],
  };
  const pips = (pipsMap[clamp(val, 1, 6)] || pipsMap[1]).map(([px, py]) => {
    const col = val === 1 ? accent : '#1f160f';
    return `<circle cx="${px}" cy="${py + 0.8}" r="5.3" fill="#ffffff" opacity="0.65"/>
      <circle cx="${px}" cy="${py}" r="5.1" fill="${col}"/>
      <circle cx="${px - 1.4}" cy="${py - 1.4}" r="1.4" fill="#ffffff" opacity="0.38"/>`;
  }).join('');
  return `<g transform="translate(${cx},${cy}) rotate(${angle})">
    <rect x="-32" y="-26" width="72" height="72" rx="14" fill="#000000" opacity="0.45"/>
    <rect x="-34" y="-34" width="68" height="72" rx="13" fill="#cdb899" stroke="#785630" stroke-width="1.5"/>
    <rect x="-34" y="-34" width="68" height="66" rx="13" fill="url(#gDieFace)" stroke="#fffdf7" stroke-width="1.4"/>
    ${pips}
  </g>`;
}

function playingCard3D(x, y, code) {
  if (!code || code === '??') {
    return `<g transform="translate(${x},${y})">
      <rect x="3" y="5" width="74" height="104" rx="10" fill="#000000" opacity="0.42"/>
      <rect width="74" height="104" rx="10" fill="url(#gObsidian)" stroke="url(#gGold)" stroke-width="2"/>
      <rect x="8" y="8" width="58" height="88" rx="6" fill="none" stroke="#ffb703" stroke-opacity="0.4" stroke-dasharray="4 3"/>
      ${cheese3D(37, 54, 0.55)}
    </g>`;
  }
  const suit = code.slice(-1), rank = code.slice(0, -1);
  const isRed = suit === 'H' || suit === 'D';
  const col = isRed ? '#dc2626' : '#18120c';
  let suitShape = '';
  if (suit === 'D') suitShape = `<polygon points="37,40 49,57 37,74 25,57" fill="${col}"/>`;
  else if (suit === 'H') suitShape = `<path d="M37,72 C24,60 20,50 26,43 C30,39 36,42 37,46 C38,42 44,39 48,43 C54,50 50,60 37,72 Z" fill="${col}"/>`;
  else if (suit === 'S') suitShape = `<path d="M37,39 C50,51 52,61 45,64 C41,65 38,63 37,61 C36,63 33,65 29,64 C22,61 24,51 37,39 Z" fill="${col}"/><polygon points="37,60 42,73 32,73" fill="${col}"/>`;
  else suitShape = `<circle cx="37" cy="47" r="7.5" fill="${col}"/><circle cx="28" cy="59" r="7.5" fill="${col}"/><circle cx="46" cy="59" r="7.5" fill="${col}"/><polygon points="37,57 42,73 32,73" fill="${col}"/>`;

  return `<g transform="translate(${x},${y})">
    <rect x="3" y="5" width="74" height="104" rx="10" fill="#000000" opacity="0.42"/>
    <rect width="74" height="104" rx="10" fill="url(#gDieFace)" stroke="#e6d4b5" stroke-width="1.5"/>
    <text x="10" y="25" fill="${col}" font-size="18" font-weight="800">${esc(rank)}</text>
    ${suitShape}
    <text x="64" y="95" text-anchor="end" fill="${col}" font-size="15" font-weight="800">${esc(rank)}</text>
  </g>`;
}

// ===== SHARED 3D GRADIENTS & FOIL DEFINITIONS =====
const SHARED_DEFS = `
  <linearGradient id="gGold" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#fff3b0"/>
    <stop offset="45%" stop-color="#ffb703"/>
    <stop offset="100%" stop-color="#fb8500"/>
  </linearGradient>
  <linearGradient id="gGoldDark" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#fb8500"/>
    <stop offset="100%" stop-color="#92400e"/>
  </linearGradient>
  <linearGradient id="gChTop" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#fff5b8"/>
    <stop offset="100%" stop-color="#ffd166"/>
  </linearGradient>
  <linearGradient id="gChFront" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#ffb703"/>
    <stop offset="100%" stop-color="#d97706"/>
  </linearGradient>
  <radialGradient id="gMouseBody" cx="35%" cy="30%" r="70%">
    <stop offset="0%" stop-color="#cbd5e1"/>
    <stop offset="55%" stop-color="#64748b"/>
    <stop offset="100%" stop-color="#334155"/>
  </radialGradient>
  <radialGradient id="gMouseFace" cx="40%" cy="30%" r="70%">
    <stop offset="0%" stop-color="#e2e8f0"/>
    <stop offset="65%" stop-color="#94a3b8"/>
    <stop offset="100%" stop-color="#475569"/>
  </radialGradient>
  <radialGradient id="gMouseEar" cx="35%" cy="30%" r="70%">
    <stop offset="0%" stop-color="#94a3b8"/>
    <stop offset="100%" stop-color="#475569"/>
  </radialGradient>
  <linearGradient id="gGem" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#e0f2fe"/>
    <stop offset="45%" stop-color="#38bdf8"/>
    <stop offset="100%" stop-color="#0369a1"/>
  </linearGradient>
  <radialGradient id="gBomb" cx="32%" cy="28%" r="70%">
    <stop offset="0%" stop-color="#52525b"/>
    <stop offset="60%" stop-color="#18181b"/>
    <stop offset="100%" stop-color="#09090b"/>
  </radialGradient>
  <linearGradient id="gDieFace" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#ffffff"/>
    <stop offset="70%" stop-color="#fef3dc"/>
    <stop offset="100%" stop-color="#e8d5b5"/>
  </linearGradient>
  <linearGradient id="gObsidian" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#211810"/>
    <stop offset="50%" stop-color="#140e09"/>
    <stop offset="100%" stop-color="#24180e"/>
  </linearGradient>
  <linearGradient id="gCream" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#fffaf0"/>
    <stop offset="55%" stop-color="#fae6c0"/>
    <stop offset="100%" stop-color="#f0cb88"/>
  </linearGradient>
  <linearGradient id="gBarGold" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0%" stop-color="#fb8500"/>
    <stop offset="55%" stop-color="#ffb703"/>
    <stop offset="100%" stop-color="#fff0a6"/>
  </linearGradient>
  <linearGradient id="gReelShade" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#000000" stop-opacity="0.62"/>
    <stop offset="22%" stop-color="#000000" stop-opacity="0"/>
    <stop offset="78%" stop-color="#000000" stop-opacity="0"/>
    <stop offset="100%" stop-color="#000000" stop-opacity="0.62"/>
  </linearGradient>
  <pattern id="foilStripes" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
    <rect width="10" height="24" fill="#ffb703" opacity="0.032"/>
  </pattern>
  <pattern id="foilStripesLight" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
    <rect width="10" height="24" fill="#b45309" opacity="0.045"/>
  </pattern>
`;

// ===== SIGNATURE RATBELLION FOIL FRAMES (Rich metallic gold rim + diagonal foil sheen + twinkling stars!) =====
function foilDarkFrame(W, H, tag, accent, body, frameIdx = 0, totalFrames = 8) {
  const t = totalFrames > 1 ? frameIdx / totalFrames : 0;
  const sweepX = -160 + t * (W + 320);
  const sp1 = 5 + Math.sin(t * Math.PI * 2) * 3.5;
  const sp2 = 6 + Math.cos(t * Math.PI * 2) * 3.5;
  const sp3 = 4.5 + Math.sin(t * Math.PI * 2 + 1.8) * 3;
  return `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
    <defs>
      ${SHARED_DEFS}
      <radialGradient id="glowTop" cx="18%" cy="0%" r="65%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="glowBot" cx="88%" cy="100%" r="55%">
        <stop offset="0%" stop-color="#ffb703" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="#ffb703" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${W}" height="${H}" rx="22" fill="url(#gObsidian)"/>
    <rect width="${W}" height="${H}" rx="22" fill="url(#foilStripes)"/>
    <rect width="${W}" height="${H}" rx="22" fill="url(#glowTop)"/>
    <rect width="${W}" height="${H}" rx="22" fill="url(#glowBot)"/>
    <polygon points="${sweepX.toFixed(0)},6 ${(sweepX + 86).toFixed(0)},6 ${(sweepX + 18).toFixed(0)},${H - 6} ${(sweepX - 68).toFixed(0)},${H - 6}" fill="#ffe066" opacity="0.055"/>
    <rect x="3" y="3" width="${W - 6}" height="${H - 6}" rx="19" fill="none" stroke="url(#gGold)" stroke-width="3.2"/>
    <rect x="9" y="9" width="${W - 18}" height="${H - 18}" rx="15" fill="none" stroke="${accent}" stroke-opacity="0.32" stroke-width="1"/>
    ${emberDot(W - 34, 34, sp1 * 0.65, '#ffe066', 0.52)}
    ${emberDot(40, H - 30, sp2 * 0.6, '#ffb703', 0.42)}
    ${emberDot(W - 74, H - 32, sp3 * 0.55, '#fff3b0', 0.35)}
    <rect x="22" y="18" width="${Math.min(W - 140, Math.max(118, tag.length * 8.4 + 30))}" height="26" rx="13" fill="#21170e" stroke="url(#gGold)" stroke-opacity="0.7" stroke-width="1.3"/>
    <text x="36" y="35" fill="#ffe066" font-size="11.5" font-weight="800" letter-spacing="1.1">${esc(tag)}</text>
    <text x="${W - 22}" y="${H - 15}" text-anchor="end" fill="#bfa98e" font-size="10" font-weight="700" opacity="0.85">MIKE'S FANCLUB</text>
    ${body}
  </svg>`;
}

function foilBrightFrame(W, H, tag, accent, body, frameIdx = 0, totalFrames = 8) {
  const t = totalFrames > 1 ? frameIdx / totalFrames : 0;
  const sweepX = -160 + t * (W + 320);
  const sp1 = 5 + Math.sin(t * Math.PI * 2) * 3;
  const sp2 = 6 + Math.cos(t * Math.PI * 2) * 3;
  return `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
    <defs>
      ${SHARED_DEFS}
      <radialGradient id="glowWarm" cx="85%" cy="15%" r="55%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.55"/>
        <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${W}" height="${H}" rx="22" fill="url(#gCream)"/>
    <rect width="${W}" height="${H}" rx="22" fill="url(#foilStripesLight)"/>
    <rect width="${W}" height="${H}" rx="22" fill="url(#glowWarm)"/>
    <circle cx="${W - 56}" cy="44" r="24" fill="#d97706" opacity="0.09"/>
    <circle cx="${W - 122}" cy="${H - 42}" r="32" fill="#f59e0b" opacity="0.08"/>
    <circle cx="52" cy="${H - 34}" r="18" fill="#d97706" opacity="0.08"/>
    <polygon points="${sweepX.toFixed(0)},6 ${(sweepX + 92).toFixed(0)},6 ${(sweepX + 24).toFixed(0)},${H - 6} ${(sweepX - 68).toFixed(0)},${H - 6}" fill="#ffffff" opacity="0.22"/>
    <rect x="3" y="3" width="${W - 6}" height="${H - 6}" rx="19" fill="none" stroke="${accent}" stroke-width="3.2"/>
    <rect x="9" y="9" width="${W - 18}" height="${H - 18}" rx="15" fill="none" stroke="#92400e" stroke-opacity="0.26" stroke-width="1"/>
    ${emberDot(W - 34, 34, sp1 * 0.65, '#d97706', 0.38)}
    ${emberDot(36, H - 28, sp2 * 0.6, '#b45309', 0.30)}
    <rect x="22" y="18" width="${Math.min(W - 140, Math.max(118, tag.length * 8.4 + 30))}" height="26" rx="13" fill="#23160a" stroke="url(#gGold)" stroke-width="1.2"/>
    <text x="36" y="35" fill="#ffe066" font-size="11.5" font-weight="800" letter-spacing="1.1">${esc(tag)}</text>
    <text x="${W - 22}" y="${H - 15}" text-anchor="end" fill="#6b340a" font-size="10" font-weight="800">MIKE'S FANCLUB</text>
    ${body}
  </svg>`;
}

// ===== 3D PROGRESS BAR WITH RIDING MIKE MOUSE CHASING 3D CHEESE (Richard Rank Card Inspired!) =====
function mouseProgressBar(x, y, width, pct, frameIdx = 0) {
  const p = clamp(pct, 0, 1);
  const fillW = Math.max(18, Math.round(width * p));
  const bob = Math.sin((frameIdx / 4) * Math.PI) * 2.5;
  const mx = x + fillW - 4;
  return `
    <rect x="${x}" y="${y}" width="${width}" height="22" rx="11" fill="#0d0906" stroke="#4a3623" stroke-width="1.5"/>
    <rect x="${x + 2}" y="${y + 2}" width="${Math.max(14, fillW - 4)}" height="18" rx="9" fill="url(#gBarGold)"/>
    <rect x="${x + 6}" y="${y + 4}" width="${Math.max(8, fillW - 12)}" height="5" rx="2.5" fill="#ffffff" opacity="0.35"/>
    ${mouse3D(mx, y + 6 + bob, 0.72, true)}
    ${cheese3D(x + width + 28, y + 9 - bob * 0.5, 0.62)}
  `;
}

// ===== ENCODERS =====
async function renderGif(frames, width, height, { repeat = 0 } = {}) {
  const [sharpMod, fonts] = await Promise.all([import('sharp'), loadFonts()]);
  const sharp = sharpMod.default || sharpMod;
  try {
    const gifMod = await import('gifenc');
    const gifenc = gifMod.default || gifMod;
    const { GIFEncoder, quantize, applyPalette } = gifenc;

    const rawFrames = await Promise.all(
      frames.map(async (f) => {
        const { data } = await sharp(Buffer.from(applyTypography(f.svg, fonts)))
          .resize(width, height)
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        return { data, delay: f.delay || 110 };
      })
    );

    const gif = GIFEncoder();
    for (let i = 0; i < rawFrames.length; i++) {
      const { data, delay } = rawFrames[i];
      const palette = quantize(data, 160, { format: 'rgb565' });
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
    const png = await sharp(Buffer.from(applyTypography(last.svg, fonts))).resize(width, height).png().toBuffer();
    return new Response(png, { status: 200, headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' } });
  }
}

async function renderPng(svg) {
  try {
    const [sharpMod, fonts] = await Promise.all([import('sharp'), loadFonts()]);
    const sharp = sharpMod.default || sharpMod;
    const png = await sharp(Buffer.from(applyTypography(svg, fonts))).png().toBuffer();
    return new Response(png, {
      status: 200,
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    });
  } catch {
    return new Response(svg, { status: 200, headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' } });
  }
}

// ===== 1. 3D CASINO ROULETTE (10-frame smooth mahogany & brass spinning wheel!) =====
function buildRouletteFrames(sp) {
  const W = 660, H = 286;
  const landedNum = clamp(Number(sp.get('n') ?? 17), 0, 36);
  const landedCol = (sp.get('c') || 'red').toLowerCase();
  const pickCol = (sp.get('p') || 'red').toUpperCase();
  const won = sp.get('w') === '1';
  const diff = Number(sp.get('d') || 0);
  const colHex = (c) => (c === 'green' ? '#16a34a' : c === 'red' ? '#dc2626' : '#181410');

  const frames = [];
  for (let f = 0; f < 10; f++) {
    const done = f === 9;
    const ease = 1 - Math.pow(1 - f / 9, 2);
    const rot = ease * 340;
    const showNum = done ? landedNum : ((landedNum + (9 - f) * 5) % 37);
    const showCol = done ? landedCol : (showNum === 0 ? 'green' : showNum % 2 === 0 ? 'black' : 'red');
    const accent = done ? (won ? '#34d399' : '#f43f5e') : '#ffb703';

    const pockets = Array.from({ length: 18 }, (_, i) => {
      const ang = (i * 20 + rot) * (Math.PI / 180);
      const x1 = (Math.cos(ang) * 44).toFixed(1), y1 = (Math.sin(ang) * 44).toFixed(1);
      const x2 = (Math.cos(ang) * 76).toFixed(1), y2 = (Math.sin(ang) * 76).toFixed(1);
      const px = (Math.cos(ang + 0.17) * 62).toFixed(1), py = (Math.sin(ang + 0.17) * 62).toFixed(1);
      const pCol = i === 0 ? '#16a34a' : i % 2 === 0 ? '#dc2626' : '#1c1713';
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ffb703" stroke-opacity="0.38" stroke-width="1.2"/>
        <circle cx="${px}" cy="${py}" r="6.2" fill="${pCol}" stroke="#fde68a" stroke-opacity="0.4" stroke-width="0.9"/>`;
    }).join('');

    const ballAng = (-f * 62) * (Math.PI / 180);
    const ballR = done ? 62 : 76 - f * 1.4;
    const bx = (Math.cos(ballAng) * ballR).toFixed(1);
    const by = (Math.sin(ballAng) * ballR).toFixed(1);

    frames.push({
      delay: done ? 6000 : 105,
      svg: foilDarkFrame(W, H, 'ALLEY ROULETTE', accent, `
        <g transform="translate(154,148)">
          <ellipse cx="4" cy="14" rx="88" ry="82" fill="#000000" opacity="0.5"/>
          <circle r="86" fill="#451a03" stroke="url(#gGold)" stroke-width="4"/>
          <circle r="77" fill="#18120c" stroke="#78350f" stroke-width="2"/>
          ${pockets}
          <circle r="40" fill="${colHex(showCol)}" stroke="url(#gGold)" stroke-width="3"/>
          <circle r="33" fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="1.2"/>
          <text x="0" y="9" text-anchor="middle" fill="#fff8eb" font-size="26" font-weight="800" data-shadow="1">${showNum}</text>
          <circle cx="${bx}" cy="${by}" r="5.5" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
        </g>
        <rect x="276" y="70" width="350" height="156" rx="16" fill="#17110b" stroke="url(#gGold)" stroke-opacity="0.35" stroke-width="1.4"/>
        <text x="298" y="106" fill="#c8b39a" font-size="13" font-weight="700">${done ? 'BALL SETTLED ON' : `BET ON ${pickCol}  |  WHEEL SPINNING`}</text>
        <text x="298" y="156" fill="#fff8eb" font-size="38" font-weight="800" data-shadow="1">${done ? `${landedNum} ${landedCol.toUpperCase()}` : `${showNum} ...`}</text>
        <text x="298" y="198" fill="${accent}" font-size="20" font-weight="800">${done ? (won ? `WIN  +${num(diff)} CHEESE CHIPS` : `LOSS  -${num(Math.abs(diff))} CHEESE CHIPS`) : 'NO MORE BETS'}</text>
      `, f, 10),
    });
  }
  return { frames, W, H, repeat: -1 };
}

// ===== 2. 3D CURVED SLOTS (10-frame smooth barrel reels + LED lights!) =====
function buildSlotsFrames(sp) {
  const W = 660, H = 286;
  const finalR = (sp.get('r') || 'C,R,C').split(',').slice(0, 3);
  const won = sp.get('w') === '1';
  const diff = Number(sp.get('d') || 0);
  const syms = ['C', 'R', 'D', 'K', 'B'];
  const frames = [];
  for (let f = 0; f < 10; f++) {
    const lock0 = f >= 4, lock1 = f >= 7, lock2 = f >= 9;
    const r0 = lock0 ? finalR[0] : syms[(f * 2 + 1) % 5];
    const r1 = lock1 ? finalR[1] : syms[(f * 3 + 2) % 5];
    const r2 = lock2 ? finalR[2] : syms[(f * 4 + 3) % 5];
    const done = f === 9;
    const accent = done ? (won ? '#34d399' : '#f43f5e') : '#c084fc';
    const foot = done ? (won ? `JACKPOT  +${num(diff)} CHEESE CHIPS` : `LOSS  -${num(Math.abs(diff))} CHEESE CHIPS`) : 'SPINNING 3D REELS...';

    const leds = Array.from({ length: 11 }, (_, i) => {
      const lx = 78 + i * 50;
      const lit = (i + f) % 2 === 0;
      return `<circle cx="${lx}" cy="54" r="4" fill="${lit ? '#ffe066' : '#573f29'}"/>`;
    }).join('');

    const boxes = [r0, r1, r2].map((code, i) => {
      const locked = (i === 0 && lock0) || (i === 1 && lock1) || (i === 2 && lock2);
      const bx = 76 + i * 174;
      const stroke = locked ? (done && won ? '#34d399' : '#ffb703') : '#4a3623';
      const yShift = locked ? 0 : ((f % 2 === 0 ? -9 : 9));
      return `
        <rect x="${bx}" y="68" width="156" height="134" rx="16" fill="#18120c" stroke="${stroke}" stroke-width="${locked ? 3 : 1.6}"/>
        <g transform="translate(0,${yShift})">${slotIcon3D(code, bx + 78, 134)}</g>
        <rect x="${bx + 2}" y="70" width="152" height="130" rx="14" fill="url(#gReelShade)"/>
      `;
    }).join('');

    frames.push({
      delay: done ? 6000 : 100,
      svg: foilDarkFrame(W, H, 'ALLEY SLOTS', accent, `
        ${leds}
        ${boxes}
        <text x="${W / 2}" y="244" text-anchor="middle" fill="${done ? accent : '#c8b39a'}" font-size="22" font-weight="800" data-shadow="1">${esc(foot)}</text>
      `, f, 10),
    });
  }
  return { frames, W, H, repeat: -1 };
}

// ===== 3. 3D METALLIC COIN TOSS (10 frames with 3D cylindrical rim + moving shine!) =====
function buildCoinFrames(sp) {
  const W = 660, H = 282;
  const res = (sp.get('res') || 'heads').toUpperCase();
  const pick = (sp.get('p') || 'heads').toUpperCase();
  const won = sp.get('w') === '1';
  const diff = Number(sp.get('d') || 0);
  const widths = [62, 42, 16, 8, 28, 60, 38, 14, 44, 62];
  const ys = [148, 118, 94, 84, 96, 118, 136, 146, 144, 148];
  const frames = [];
  for (let f = 0; f < 10; f++) {
    const done = f === 9;
    const rx = widths[f], cy = ys[f];
    const thick = Math.max(4, Math.round((64 - rx) * 0.22));
    const face = done ? res : (f % 2 === 0 ? 'HEADS' : 'TAILS');
    const accent = done ? (won ? '#34d399' : '#f43f5e') : '#ffb703';
    const label = done ? (won ? `WIN  +${num(diff)} CHEESE CHIPS` : `LOSS  -${num(Math.abs(diff))} CHEESE CHIPS`) : `CALLED ${pick}`;
    frames.push({
      delay: done ? 6000 : 95,
      svg: foilDarkFrame(W, H, 'GOLD COIN TOSS', accent, `
        <ellipse cx="176" cy="226" rx="${Math.max(18, rx * 0.85)}" ry="9" fill="#000000" opacity="0.48"/>
        <ellipse cx="${176 + thick}" cy="${cy + 2}" rx="${rx}" ry="62" fill="#92400e"/>
        <ellipse cx="176" cy="${cy}" rx="${rx}" ry="62" fill="url(#gGold)" stroke="#fff3b0" stroke-width="2.8"/>
        ${rx > 22 ? `<ellipse cx="176" cy="${cy}" rx="${rx - 10}" ry="50" fill="none" stroke="#92400e" stroke-width="1.8" stroke-dasharray="4 3"/>
          <text x="176" y="${cy + 7}" text-anchor="middle" fill="#2b1604" font-size="18" font-weight="800">${esc(face)}</text>` : ''}
        <rect x="282" y="72" width="346" height="150" rx="16" fill="#17110b" stroke="url(#gGold)" stroke-opacity="0.35" stroke-width="1.4"/>
        <text x="304" y="108" fill="#c8b39a" font-size="13.5" font-weight="700">${done ? 'LANDED FACE UP' : 'FLIPPING IN MID-AIR'}</text>
        <text x="304" y="156" fill="#fff8eb" font-size="40" font-weight="800" data-shadow="1">${done ? esc(res) : '...'}</text>
        <text x="304" y="196" fill="${accent}" font-size="20" font-weight="800">${esc(label)}</text>
      `, f, 10),
    });
  }
  return { frames, W, H, repeat: -1 };
}

// ===== 4. 3D BEVELED DICE (8 frames tumbling across felt table!) =====
function buildDiceFrames(sp) {
  const W = 660, H = 282;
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
    const a1 = done ? 0 : (-30 + f * 11) * (f % 2 === 0 ? 1 : -1);
    const a2 = done ? 0 : (28 - f * 9) * (f % 2 === 0 ? -1 : 1);
    const yOff = done ? 0 : -Math.abs(Math.sin(f * 1.1)) * 22;
    const accent = done ? (won ? '#34d399' : '#f43f5e') : '#c084fc';
    const sub = done ? (won ? `WIN  +${num(diff)} CHEESE CHIPS` : `LOSS  -${num(Math.abs(diff))} CHEESE CHIPS`) : `BET ON ${pick}`;
    frames.push({
      delay: done ? 6000 : 105,
      svg: foilDarkFrame(W, H, 'BACK-ALLEY DICE', accent, `
        <rect x="44" y="70" width="260" height="156" rx="16" fill="#0d2419" stroke="#166534" stroke-width="2"/>
        ${die3D(done ? 124 : 106 + f * 3, 148 + yOff, v1, a1, accent)}
        ${die3D(done ? 228 : 244 - f * 2, 148 - yOff * 0.6, v2, a2, accent)}
        <text x="334" y="108" fill="#c8b39a" font-size="13.5" font-weight="700">${done ? 'DICE TOTAL' : 'ROLLING ON FELT'}</text>
        <text x="334" y="158" fill="#fff8eb" font-size="42" font-weight="800" data-shadow="1">${done ? `${d1} + ${d2} = ${d1 + d2}` : '...'}</text>
        <text x="334" y="200" fill="${accent}" font-size="20" font-weight="800">${esc(sub)}</text>
      `, f, 8),
    });
  }
  return { frames, W, H, repeat: -1 };
}

// ===== 5. 3D MOUSETRAP CRASH (8 frames) =====
function buildTrapFrames(sp) {
  const W = 660, H = 282;
  const target = sp.get('m') || '2x';
  const won = sp.get('w') === '1';
  const diff = Number(sp.get('d') || 0);
  const tNum = parseFloat(target) || 2;
  const frames = [];
  for (let f = 0; f < 8; f++) {
    const done = f === 7;
    const prog = (f + 1) / 8;
    const curM = done ? (won ? tNum : Math.max(1.0, tNum * 0.85)) : (1 + (tNum - 1) * prog);
    const snapped = done && !won;
    const accent = done ? (won ? '#34d399' : '#f43f5e') : '#ffb703';
    const barW = Math.round(580 * (snapped ? 0.78 : prog));
    frames.push({
      delay: done ? 6000 : 110,
      svg: foilDarkFrame(W, H, 'MOUSETRAP CRASH', accent, `
        <g transform="translate(${snapped ? 6 : 0},0)">
          <rect x="44" y="72" width="176" height="98" rx="14" fill="#451a03" stroke="#92400e" stroke-width="2.5"/>
          <rect x="48" y="76" width="168" height="90" rx="11" fill="#78350f" opacity="0.55"/>
          <line x1="72" y1="121" x2="192" y2="121" stroke="#a1a1aa" stroke-width="4"/>
          ${snapped
            ? `<rect x="58" y="102" width="148" height="36" rx="8" fill="#f43f5e" stroke="#fecdd3" stroke-width="1.5"/><text x="132" y="127" text-anchor="middle" fill="#fff" font-size="20" font-weight="800">SNAP!</text>`
            : `${cheese3D(132, 121, 0.92)}<path d="M68,88 L196,88" stroke="${accent}" stroke-width="3" stroke-dasharray="6 4"/>`}
        </g>
        <text x="256" y="108" fill="#c8b39a" font-size="14" font-weight="700">TARGET ${esc(target)}</text>
        <text x="256" y="158" fill="${accent}" font-size="46" font-weight="800" data-shadow="1">${snapped ? 'SNAPPED' : `${curM.toFixed(2)}X`}</text>
        <rect x="40" y="196" width="580" height="16" rx="8" fill="#261b11"/>
        <rect x="40" y="196" width="${barW}" height="16" rx="8" fill="${accent}"/>
        <text x="620" y="244" text-anchor="end" fill="${done ? accent : '#c8b39a'}" font-size="18" font-weight="800">${done ? (won ? `CASHED  +${num(diff)} CHEESE CHIPS` : `LOST  -${num(Math.abs(diff))} CHEESE CHIPS`) : 'HOLDING NERVE...'}</text>
      `, f, 8),
    });
  }
  return { frames, W, H, repeat: -1 };
}

// ===== 6. 3-CUP SHELL GAME =====
function buildCupsFrames(sp) {
  const W = 660, H = 290;
  const st = sp.get('st') || 'shuffle';
  const startIdx = clamp(Number(sp.get('s') || 0), 0, 2);
  const endIdx = clamp(Number(sp.get('e') || 0), 0, 2);
  const pickedIdx = clamp(Number(sp.get('p') ?? -1), -1, 2);
  const moves = (sp.get('m') || '01,12,02').split(',').map((m) => [clamp(Number(m[0]), 0, 2), clamp(Number(m[1]), 0, 2)]).slice(0, 3);
  const xs = [156, 330, 504];

  function drawCup3D(x, y, idxLabel, highlight = null) {
    const stroke = highlight || '#b45309';
    const fill = highlight === '#34d399' ? '#0d3b29' : highlight === '#f43f5e' ? '#4c1121' : '#2e2015';
    return `<g transform="translate(${x},${y})">
      <ellipse cx="0" cy="46" rx="46" ry="9" fill="#000000" opacity="0.45"/>
      <polygon points="-44,40 -30,-40 30,-40 44,40" fill="${fill}" stroke="${stroke}" stroke-width="3" stroke-linejoin="round"/>
      <polygon points="-24,-38 -14,-38 -20,38 -34,38" fill="#ffffff" opacity="0.08"/>
      <rect x="-48" y="36" width="96" height="9" rx="4.5" fill="url(#gGoldDark)"/>
      <text x="0" y="10" text-anchor="middle" fill="#fff8eb" font-size="25" font-weight="800">${idxLabel}</text>
    </g>`;
  }

  if (st === 'reveal') {
    const won = pickedIdx === endIdx;
    const diff = Number(sp.get('d') || 0);
    const accent = won ? '#34d399' : '#f43f5e';
    const frames = [];
    for (let f = 0; f < 5; f++) {
      const lift = f * 18;
      const cupsSvg = [0, 1, 2].map((i) => drawCup3D(xs[i], 162 - lift, i + 1, i === endIdx ? '#34d399' : (i === pickedIdx ? '#f43f5e' : null))).join('');
      frames.push({
        delay: f === 4 ? 6000 : 115,
        svg: foilDarkFrame(W, H, 'SHELL GAME', accent, `${cheese3D(xs[endIdx], 184, 0.92)}${cupsSvg}<text x="${W / 2}" y="252" text-anchor="middle" fill="${accent}" font-size="21" font-weight="800" data-shadow="1">${won ? `FOUND IT  +${num(diff)} CHEESE CHIPS` : `UNDER CUP ${endIdx + 1}  -${num(Math.abs(diff))} CHEESE CHIPS`}</text>`, f, 5),
      });
    }
    return { frames, W, H, repeat: -1 };
  }

  const frames = [
    {
      delay: 650,
      svg: foilDarkFrame(W, H, 'SHELL GAME  |  WATCH CLOSELY', '#ffb703', `${cheese3D(xs[startIdx], 182, 0.92)}${[0, 1, 2].map((s) => drawCup3D(xs[s], s === startIdx ? 104 : 162, '')).join('')}<text x="${W / 2}" y="252" text-anchor="middle" fill="#ffe066" font-size="18" font-weight="800">CHEESE STARTS UNDER CUP ${startIdx + 1}</text>`, 0, 10),
    },
    {
      delay: 220,
      svg: foilDarkFrame(W, H, 'SHELL GAME  |  SHUFFLING', '#c084fc', `${[0, 1, 2].map((s) => drawCup3D(xs[s], 162, '')).join('')}<text x="${W / 2}" y="252" text-anchor="middle" fill="#c8b39a" font-size="17" font-weight="700">SHUFFLING...</text>`, 1, 10),
    },
  ];
  let fi = 2;
  for (const [a, b] of moves) {
    for (const t of [0.35, 0.7, 1.0]) {
      const cupsSvg = [0, 1, 2].map((slot) => {
        let cx = xs[slot], cy = 162;
        if (slot === a) { cx = xs[a] + (xs[b] - xs[a]) * t; cy = 162 - Math.sin(t * Math.PI) * 34; }
        else if (slot === b) { cx = xs[b] + (xs[a] - xs[b]) * t; cy = 162 + Math.sin(t * Math.PI) * 28; }
        return drawCup3D(cx, cy, '');
      }).join('');
      frames.push({
        delay: 120,
        svg: foilDarkFrame(W, H, 'SHELL GAME  |  SHUFFLING', '#c084fc', `${cupsSvg}<text x="${W / 2}" y="252" text-anchor="middle" fill="#c8b39a" font-size="16" font-weight="700">KEEP YOUR EYES ON IT...</text>`, fi++, 12),
      });
    }
  }
  frames.push({
    delay: 6000,
    svg: foilDarkFrame(W, H, 'SHELL GAME  |  PICK A CUP', '#ffb703', `${[0, 1, 2].map((s) => drawCup3D(xs[s], 162, s + 1, '#ffb703')).join('')}<text x="${W / 2}" y="252" text-anchor="middle" fill="#ffe066" font-size="18" font-weight="800">WHERE DID THE CHEESE LAND? TAP BELOW</text>`, 11, 12),
  });
  return { frames, W, H, repeat: -1 };
}

// ===== 7. 3D VAULT HEIST / CRIME / ROB =====
function buildHeistFrames(sp) {
  const W = 660, H = 276;
  const kind = (sp.get('k') || 'crime').toUpperCase();
  const won = sp.get('w') === '1';
  const diff = Number(sp.get('d') || 0);
  const sub = sp.get('sub') || '';
  const frames = [];
  for (let f = 0; f < 8; f++) {
    const done = f === 7;
    const rot = f * 48;
    const sweepX = 40 + (f / 7) * 580;
    const accent = done ? (won ? '#34d399' : '#f43f5e') : '#c084fc';
    const title = done ? (won ? `CLEAN HIT  +${num(diff)} CHEESE CHIPS` : `BUSTED  -${num(Math.abs(diff))} CHEESE CHIPS`) : 'CRACKING VAULT LOCK...';
    frames.push({
      delay: done ? 6000 : 110,
      svg: foilDarkFrame(W, H, kind, accent, `
        <g transform="translate(128,144)">
          <circle r="60" fill="#1b1510" stroke="url(#gGold)" stroke-width="3.5"/>
          <circle r="48" fill="#0f0b08" stroke="${accent}" stroke-width="2.5"/>
          <circle r="36" fill="none" stroke="#57402a" stroke-width="2" stroke-dasharray="6 6"/>
          <g transform="rotate(${rot})">
            <line x1="0" y1="-40" x2="0" y2="40" stroke="url(#gGold)" stroke-width="5" stroke-linecap="round"/>
            <line x1="-40" y1="0" x2="40" y2="0" stroke="url(#gGold)" stroke-width="5" stroke-linecap="round"/>
          </g>
          <circle r="13" fill="${accent}" stroke="#fff8eb" stroke-width="2"/>
        </g>
        ${!done ? `<line x1="${sweepX}" y1="48" x2="${sweepX}" y2="236" stroke="#f43f5e" stroke-width="2.5" opacity="0.65"/>` : ''}
        <text x="224" y="116" fill="#c8b39a" font-size="13.5" font-weight="700">${done ? (won ? 'STATUS: CLEAN ESCAPE' : 'STATUS: ALARM TRIPPED') : 'BYPASSING LASER GRID'}</text>
        <text x="224" y="160" fill="${done ? accent : '#fff8eb'}" font-size="25" font-weight="800" data-shadow="1">${esc(title)}</text>
        <text x="224" y="198" fill="#c8b39a" font-size="15.5" font-weight="600">${esc(sub.slice(0, 46))}</text>
      `, f, 8),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildBlackjackSvg(sp) {
  const W = 660, H = 338;
  const pCards = (sp.get('p') || 'AS,9H').split(',').filter(Boolean);
  const dCards = (sp.get('d') || 'KH,??').split(',').filter(Boolean);
  const pVal = sp.get('pv') || '?';
  const dVal = sp.get('dv') || '?';
  const st = sp.get('st') || 'play';
  const bet = Number(sp.get('b') || 100);
  const accent = st === 'win' || st === 'bj' ? '#34d399' : st === 'lose' || st === 'bust' ? '#f43f5e' : st === 'push' ? '#ffb703' : '#c084fc';
  const banner = st === 'bj' ? `BLACKJACK  +${num(Math.floor(bet * 1.5))}` : st === 'win' ? `YOU WIN  +${num(bet)}` : st === 'push' ? 'PUSH  (REFUNDED)' : st === 'bust' ? `BUST  -${num(bet)}` : st === 'lose' ? `DEALER WINS  -${num(bet)}` : `BET ${num(bet)} CHEESE CHIPS`;
  return foilDarkFrame(W, H, 'ALLEY 21  |  BLACKJACK', accent, `
    <text x="30" y="70" fill="#c8b39a" font-size="13" font-weight="800">DEALER (${esc(dVal)})</text>
    ${dCards.slice(0, 6).map((c, i) => playingCard3D(30 + i * 86, 80, c)).join('')}
    <text x="30" y="210" fill="#c8b39a" font-size="13" font-weight="800">YOU (${esc(pVal)})</text>
    ${pCards.slice(0, 6).map((c, i) => playingCard3D(30 + i * 86, 218, c)).join('')}
    <rect x="386" y="18" width="246" height="30" rx="10" fill="#17110b" stroke="${accent}" stroke-width="1.8"/>
    <text x="509" y="38" text-anchor="middle" fill="${accent}" font-size="12.5" font-weight="800">${esc(banner)}</text>
  `, 2, 8);
}

// ===== 8. BRIGHT /EARN GAMES (Warm Golden Foil + 3D Mouse & Cheese!) =====
function buildDailyFrames(sp) {
  const W = 660, H = 274;
  const streak = clamp(Number(sp.get('s') || 1), 1, 7);
  const pay = Number(sp.get('p') || 150);
  const frames = [];
  for (let f = 0; f < 8; f++) {
    const done = f === 7;
    const lit = Math.min(streak, Math.ceil(((f + 1) / 7) * streak));
    const boxes = [1, 2, 3, 4, 5, 6, 7].map((day, idx) => {
      const bx = 30 + idx * 86;
      const isLit = day <= lit, isToday = day === streak && done;
      const fill = isToday ? 'url(#gGold)' : isLit ? '#fffcf5' : '#efdcb6';
      const stroke = isToday ? '#78350f' : isLit ? '#d97706' : '#c9a66b';
      const fg = isToday ? '#1c1004' : isLit ? '#78350f' : '#8a6b43';
      return `<rect x="${bx}" y="72" width="76" height="88" rx="14" fill="${fill}" stroke="${stroke}" stroke-width="${isToday ? 3 : 1.8}"/>
        <text x="${bx + 38}" y="102" text-anchor="middle" fill="${fg}" font-size="12" font-weight="800">DAY</text>
        <text x="${bx + 38}" y="138" text-anchor="middle" fill="${fg}" font-size="28" font-weight="800">${day}</text>`;
    }).join('');
    frames.push({
      delay: done ? 6000 : 105,
      svg: foilBrightFrame(W, H, `DAILY STREAK  ${streak}/7`, '#d97706', `${boxes}<text x="30" y="218" fill="#1f1307" font-size="26" font-weight="800">${done ? `+${num(pay)} CHEESE CHIPS CLAIMED!` : 'CHECKING DAILY STREAK...'}</text>`, f, 8),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildWorkFrames(sp) {
  const W = 660, H = 270;
  const pay = Number(sp.get('p') || 160);
  const sub = sp.get('sub') || 'shift finished';
  const frames = [];
  for (let f = 0; f < 8; f++) {
    const done = f === 7;
    const pct = (f + 1) / 8;
    frames.push({
      delay: done ? 6000 : 105,
      svg: foilBrightFrame(W, H, 'BURROW SHIFT', '#15803d', `
        ${mouseProgressBar(34, 110, 534, pct, f)}
        <text x="34" y="198" fill="#1f1307" font-size="28" font-weight="800">${done ? `+${num(pay)} CHEESE CHIPS PAID` : `SHIFT ${Math.round(pct * 100)}%`}</text>
        <text x="34" y="230" fill="#5e4120" font-size="15.5" font-weight="700">${esc(sub.slice(0, 56))}</text>
      `, f, 8),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildForageFrames(sp) {
  const W = 660, H = 270;
  const tier = (sp.get('t') || 'common').toLowerCase();
  const pay = Number(sp.get('p') || 120);
  const accent = tier === 'legend' ? '#d97706' : tier === 'rare' ? '#0284c7' : '#15803d';
  const label = tier === 'legend' ? 'GOLDEN CHEDDAR!' : tier === 'rare' ? 'AGED GOUDA' : 'FRESH CRUMBS';
  const frames = [];
  for (let f = 0; f < 8; f++) {
    const done = f === 7;
    frames.push({
      delay: done ? 6000 : 105,
      svg: foilBrightFrame(W, H, 'BURROW FORAGE', accent, `
        <circle cx="136" cy="144" r="64" fill="#fffcf5" stroke="${accent}" stroke-width="3"/>
        ${!done ? `<circle cx="136" cy="144" r="${14 + f * 7}" fill="none" stroke="${accent}" stroke-width="3" opacity="${(1 - f / 8).toFixed(2)}"/>${mouse3D(136, 146, 1.15, true)}` : cheese3D(136, 146, tier === 'legend' ? 1.45 : 1.2)}
        <text x="236" y="114" fill="#5e4120" font-size="14" font-weight="800">${done ? 'FOUND UNDER THE FLOORBOARDS' : 'SNIFFING THE FLOORBOARDS...'}</text>
        <text x="236" y="158" fill="${done ? accent : '#1f1307'}" font-size="34" font-weight="800">${done ? label : '...'}</text>
        <text x="236" y="198" fill="#1f1307" font-size="22" font-weight="800">${done ? `+${num(pay)} CHEESE CHIPS` : ''}</text>
      `, f, 8),
    });
  }
  return { frames, W, H, repeat: -1 };
}

function buildKazooFrames(sp) {
  const W = 660, H = 220;
  const msg = (sp.get('m') || 'BWAAAAAP!').slice(0, 44);
  const sub = (sp.get('s') || 'startled rats dropped cheese chips!').slice(0, 52);
  const frames = [];
  for (let f = 0; f < 8; f++) {
    const shake = f % 2 === 0 ? -4 : 4;
    const ring = 24 + (f % 4) * 14;
    frames.push({
      delay: 110,
      svg: foilDarkFrame(W, H, 'GOLDEN RAT KAZOO', '#ffb703', `
        <circle cx="106" cy="118" r="${ring}" fill="none" stroke="#ffe066" stroke-width="3" opacity="${(1 - (f % 4) * 0.25).toFixed(2)}"/>
        <g transform="translate(${shake},0)">${mouse3D(102, 120, 1.35, true)}</g>
        <text x="192" y="106" fill="#ffe066" font-size="28" font-weight="800" data-shadow="1">${esc(msg)}</text>
        <text x="192" y="146" fill="#fff8eb" font-size="16" font-weight="700">${esc(sub)}</text>
      `, f, 8),
    });
  }
  return { frames, W, H, repeat: 0 };
}

function buildVaultSvg(sp) {
  const W = 660, H = 256;
  const isDep = sp.get('a') !== 'withdraw';
  const amt = Number(sp.get('amt') || 0);
  const toV = Number(sp.get('to') || 0);
  const cap = Math.max(1, Number(sp.get('cap') || 2500));
  const accent = isDep ? '#15803d' : '#0284c7';
  const barW = Math.round(380 * clamp(toV / cap, 0, 1));
  return foilBrightFrame(W, H, isDep ? 'VAULT DEPOSIT' : 'VAULT WITHDRAW', accent, `
    <g transform="translate(116,138)">
      <circle r="54" fill="#23160a" stroke="url(#gGold)" stroke-width="3.5"/>
      <circle r="40" fill="#171009" stroke="${accent}" stroke-width="2.5"/>
      <line x1="-26" y1="0" x2="26" y2="0" stroke="url(#gGold)" stroke-width="5" stroke-linecap="round"/>
      <line x1="0" y1="-26" x2="0" y2="26" stroke="url(#gGold)" stroke-width="5" stroke-linecap="round"/>
      <circle r="11" fill="${accent}"/>
    </g>
    <text x="206" y="98" fill="#5e4120" font-size="13.5" font-weight="800">${isDep ? 'LOCKED SAFELY IN VAULT' : 'MOVED BACK TO WALLET'}</text>
    <text x="206" y="142" fill="${accent}" font-size="30" font-weight="800">+${num(amt)} CHEESE CHIPS</text>
    <rect x="206" y="162" width="380" height="16" rx="8" fill="#dfc79b"/>
    <rect x="206" y="162" width="${barW}" height="16" rx="8" fill="${accent}"/>
    <text x="206" y="206" fill="#1f1307" font-size="15.5" font-weight="800">VAULT NOW: ${num(toV)} / ${num(cap)}</text>
  `, 2, 8);
}

function buildRodentFallbackSvg(sp) {
  const W = 660, H = 290;
  const name = sp.get('name') || 'Wild Rat';
  const tier = (sp.get('tier') || 'common').toLowerCase();
  const cap = sp.get('cap') || 'spotted in the burrow';
  const accent = TIER_COLORS[tier] || '#ffb703';
  return foilBrightFrame(W, H, 'WILD RODENT ENCOUNTER', accent, `
    <circle cx="144" cy="154" r="76" fill="#fffcf5" stroke="${accent}" stroke-width="4"/>
    ${mouse3D(144, 156, 2.1, true)}
    <rect x="254" y="72" width="${tier.length * 11 + 30}" height="28" rx="14" fill="${accent}"/>
    <text x="${254 + (tier.length * 11 + 30) / 2}" y="91" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="800">${esc(tier.toUpperCase())}</text>
    <text x="254" y="148" fill="#1f1307" font-size="32" font-weight="800">${esc(name.slice(0, 20))}</text>
    <text x="254" y="184" fill="#5e4120" font-size="15" font-weight="700">${esc(cap.slice(0, 42))}</text>
    <text x="254" y="226" fill="${accent}" font-size="15" font-weight="800">TAP THE REAL GRAB BUTTON BELOW</text>
  `, 2, 8);
}

// ===== 9. LIVE ANIMATED CHEESE MARKET (8 smooth foil frames!) =====
function buildMarketGifFrames(biasMap) {
  const W = 700, H = 432;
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
  for (let f = 0; f < 8; f++) {
    const pulseR = 5 + Math.sin((f / 8) * Math.PI * 2) * 4;
    const cards = series.map((s, idx) => {
      const x = 26 + (idx % 2) * 330, y = 74 + Math.floor(idx / 2) * 160;
      const span = Math.max(1, s.maxP - s.minP);
      const pctCol = s.pct >= 0 ? '#34d399' : '#fb7185';
      const pctBg = s.pct >= 0 ? '#0d2b20' : '#3d101b';
      const coords = s.hist.map((p, i) => [x + 16 + (i / 11) * 284, y + 132 - ((p - s.minP) / span) * 60]);
      const ptsStr = coords.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
      const areaStr = `${coords[0][0].toFixed(1)},${y + 136} ${ptsStr} ${coords[coords.length - 1][0].toFixed(1)},${y + 136}`;
      const [lastX, lastY] = coords[coords.length - 1];
      return `
        <rect x="${x}" y="${y}" width="316" height="146" rx="15" fill="#17110b" stroke="url(#gGold)" stroke-opacity="0.34" stroke-width="1.4"/>
        <line x1="${x + 16}" y1="${y + 82}" x2="${x + 300}" y2="${y + 82}" stroke="#33261a" stroke-dasharray="4 4"/>
        <line x1="${x + 16}" y1="${y + 110}" x2="${x + 300}" y2="${y + 110}" stroke="#33261a" stroke-dasharray="4 4"/>
        <text x="${x + 16}" y="${y + 29}" fill="#fff8eb" font-size="16" font-weight="800">${esc(s.name)}</text>
        <text x="${x + 16}" y="${y + 56}" fill="${s.color}" font-size="23" font-weight="800">${num(s.cur)} CC</text>
        <rect x="${x + 236}" y="${y + 13}" width="64" height="24" rx="9" fill="${pctBg}"/>
        <text x="${x + 268}" y="${y + 30}" text-anchor="middle" fill="${pctCol}" font-size="13" font-weight="800">${s.pct >= 0 ? '+' : ''}${s.pct}%</text>
        <text x="${x + 300}" y="${y + 55}" text-anchor="end" fill="#c8b39a" font-size="11" font-weight="700">RANGE ${s.minP}-${s.maxP}</text>
        <polygon points="${areaStr}" fill="${s.color}" opacity="0.12"/>
        <polyline fill="none" stroke="${s.color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${ptsStr}"/>
        <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="${pulseR.toFixed(1)}" fill="${s.color}" opacity="0.35"/>
        <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="4.2" fill="#fff8eb"/>
      `;
    }).join('');
    frames.push({
      delay: 140,
      svg: foilDarkFrame(W, H, `CHEESE MARKET  |  NEXT TICK ${minsLeft}M`, '#ffb703', `
        <circle cx="${W - 38}" cy="31" r="6" fill="${f % 4 < 2 ? '#34d399' : '#15803d'}"/>
        ${cards}
        <text x="26" y="${H - 15}" fill="#c8b39a" font-size="11" font-weight="700">TRADE WITH /MARKET BUY OR /MARKET SELL</text>
      `, f, 8),
    });
  }
  return { frames, W, H, repeat: 0 };
}

// ===== 10. ANIMATED LEADERBOARD (8-frame Foil + 3D Bobbing Crown!) =====
function buildBoardGifFrames(data) {
  const W = 760;
  const leaders = data.leaders || [];
  const crown = data.crown || {};
  const targetUid = data.uid || '';
  const top7 = leaders.slice(0, 7);
  const selectedIdx = targetUid ? leaders.findIndex((r) => String(r.id) === String(targetUid)) : -1;
  const showPinnedFooter = selectedIdx >= 7;
  const H = 140 + Math.max(1, top7.length) * 56 + (showPinnedFooter ? 74 : 0);

  const frames = [];
  for (let f = 0; f < 8; f++) {
    const crownBob = Math.sin((f / 8) * Math.PI * 2) * 3;
    const rows = top7.map((r, i) => {
      const y = 78 + i * 56;
      const isSelected = targetUid && String(r.id) === String(targetUid);
      const rankCol = i === 0 ? '#ffe066' : i === 1 ? '#e2e8f0' : i === 2 ? '#fb923c' : '#c8b39a';
      const rowFill = isSelected ? '#2e2112' : i === 0 ? '#271b0d' : '#17110b';
      const rowStroke = isSelected ? '#38bdf8' : i === 0 ? 'url(#gGold)' : '#3d2d1f';
      const tags = [];
      if (crown.holder_id && crown.holder_id === r.id) tags.push('CROWN');
      if (r.total >= 50000) tags.push('TYCOON');
      if (r.bounty > 0) tags.push(`BOUNTY ${num(r.bounty)}`);
      if (isSelected) tags.push('YOU');
      const tagStr = tags.length ? `  [${tags.join(' | ')}]` : '';
      return `
        <rect x="26" y="${y}" width="${W - 52}" height="48" rx="13" fill="${rowFill}" stroke="${rowStroke}" stroke-width="${isSelected || i === 0 ? 2.2 : 1.3}"/>
        ${i === 0 ? crown3D(58, y + 24 + crownBob, 0.56) : `<text x="58" y="${y + 30}" text-anchor="middle" fill="${rankCol}" font-size="16" font-weight="800">#${i + 1}</text>`}
        <text x="96" y="${y + 30}" fill="#fff8eb" font-size="16" font-weight="800">${esc(clipChars(r.name, 18))}${esc(tagStr)}</text>
        <text x="${W - 42}" y="${y + 30}" text-anchor="end" fill="#ffe066" font-size="16.5" font-weight="800">${num(r.total)} CHEESE CHIPS</text>
      `;
    }).join('');

    let pinnedBlock = '';
    if (showPinnedFooter) {
      const sel = leaders[selectedIdx];
      const py = 78 + top7.length * 56 + 14;
      pinnedBlock = `
        <line x1="26" y1="${py - 8}" x2="${W - 26}" y2="${py - 8}" stroke="#ffb703" stroke-opacity="0.35" stroke-dasharray="5 5"/>
        <rect x="26" y="${py}" width="${W - 52}" height="48" rx="13" fill="#2b2013" stroke="#38bdf8" stroke-width="2.2"/>
        <text x="58" y="${py + 30}" text-anchor="middle" fill="#38bdf8" font-size="16" font-weight="800">#${selectedIdx + 1}</text>
        <text x="96" y="${py + 30}" fill="#fff8eb" font-size="16" font-weight="800">${esc(clipChars(sel.name, 18))}  [RANK #${selectedIdx + 1} OF ${leaders.length}]</text>
        <text x="${W - 42}" y="${py + 30}" text-anchor="end" fill="#ffe066" font-size="16.5" font-weight="800">${num(sel.total)} CHEESE CHIPS</text>
      `;
    }

    frames.push({
      delay: 145,
      svg: foilDarkFrame(W, H, `RICHEST RATS  |  ${leaders.length} RANKED`, '#ffb703', `
        <text x="${W - 58}" y="35" text-anchor="end" fill="#c8b39a" font-size="12" font-weight="800">WALLET + VAULT</text>
        ${rows || '<text x="36" y="130" fill="#c8b39a" font-size="16" font-weight="700">NOBODY HAS CHEESE CHIPS YET</text>'}
        ${pinnedBlock}
      `, f, 8),
    });
  }
  return { frames, W, H, repeat: 0 };
}

// ===== 11. RATBELLION-FOIL-INSPIRED WALLET CARD (Glowing rounded-square PFP, 3D Top Hat, 3D Mouse Vault Bar!) =====
function buildWalletGifFrames(data) {
  const W = 760, H = 448;
  const u = data.user;
  const crown = data.crown || {};
  const wallet = Number(u.wallet || 0), vault = Number(u.vault || 0), cap = Math.max(1, Number(u.vault_cap || 2500));
  const karma = Number(u.karma || 0), bounty = Number(u.bounty || 0);
  const isOutlaw = karma <= -5;
  const isCrown = Boolean(crown.holder_id && u.user_id && crown.holder_id === u.user_id);
  const isStinky = Boolean(u.stinky_until && new Date(u.stinky_until).getTime() > Date.now());
  const burrow = BURROWS[Math.min(BURROWS.length - 1, Number(u.burrow_level || 0))];
  const displayName = clipChars(data.name || u.username || 'member', 18);

  const hr = Math.floor(Date.now() / 3600000);
  const portfolio = u.portfolio && typeof u.portfolio === 'object' ? u.portfolio : {};
  let stockVal = 0;
  for (const s of STOCKS) {
    const q = Number(portfolio[s.id] || 0);
    if (q > 0) stockVal += q * getStockPriceAt(s, hr, data.biasMap);
  }

  const cardBg = isOutlaw ? '#17110b' : '#fffcf5';
  const cardStroke = isOutlaw ? '#573f29' : '#c9a66b';
  const ink = isOutlaw ? '#fff8eb' : '#1a1006';
  const muted = isOutlaw ? '#c8b39a' : '#5c3d1e';
  const accent = karma >= 5 ? '#15803d' : isOutlaw ? '#c084fc' : '#d97706';
  const karmaStr = karma >= 5 ? `HONEST (${karma})` : isOutlaw ? `OUTLAW (${karma})` : `NEUTRAL (${karma})`;

  // Rounded-square portrait frame inspired by Richard's Rank Card!
  const avatarBlock = data.avatarUri
    ? `<defs><clipPath id="avSq"><rect x="30" y="60" width="70" height="70" rx="18"/></clipPath></defs>
       <rect x="27" y="57" width="76" height="76" rx="20" fill="url(#gGold)"/>
       <image href="${data.avatarUri}" xlink:href="${data.avatarUri}" x="30" y="60" width="70" height="70" clip-path="url(#avSq)" preserveAspectRatio="xMidYMid slice"/>`
    : `<rect x="28" y="58" width="74" height="74" rx="19" fill="${cardBg}" stroke="url(#gGold)" stroke-width="3"/>
       <text x="65" y="106" text-anchor="middle" fill="${ink}" font-size="30" font-weight="800">${esc(firstRenderableInitial(displayName))}</text>`;

  const badges = [];
  if (isCrown) badges.push({ text: 'CROWN', bg: '#ffb703', fg: '#1c1004' });
  if (u.top_hat) badges.push({ text: 'TOP HAT', bg: '#23160a', fg: '#ffe066' });
  if (isStinky) badges.push({ text: 'STINKY', bg: '#15803d', fg: '#fff8eb' });
  if (u.bypass_cooldowns) badges.push({ text: 'NO CD', bg: '#0284c7', fg: '#ffffff' });
  if (bounty > 0) badges.push({ text: `BOUNTY ${num(bounty)}`, bg: '#e11d48', fg: '#ffffff' });
  badges.push({ text: burrow.name.toUpperCase(), bg: cardBg, fg: accent });

  let bx = W - 26;
  const badgeSvg = badges.slice(0, 4).map((b) => {
    const bw = b.text.length * 8.2 + 22;
    bx -= bw;
    const out = `<rect x="${bx}" y="68" width="${bw}" height="26" rx="13" fill="${b.bg}" stroke="${b.fg}" stroke-opacity="0.5"/>
      <text x="${bx + bw / 2}" y="85" text-anchor="middle" fill="${b.fg}" font-size="11" font-weight="800">${esc(b.text)}</text>`;
    bx -= 8;
    return out;
  }).join('');

  const frames = [];
  for (let f = 0; f < 8; f++) {
    const body = `
      ${avatarBlock}
      ${u.top_hat ? topHat3D(65, 50, 0.76) : ''}
      <text x="120" y="92" fill="${ink}" font-size="28" font-weight="800">${esc(displayName)}</text>
      <text x="120" y="118" fill="${accent}" font-size="14" font-weight="800">${esc(karmaStr)}  |  PASS LVL ${u.pass_level || 0}  |  ${u.total_catches || 0} CAUGHT</text>
      ${badgeSvg}

      <rect x="28" y="148" width="224" height="92" rx="15" fill="${cardBg}" stroke="${cardStroke}" stroke-width="1.6"/>
      <text x="44" y="173" fill="${muted}" font-size="11.5" font-weight="800">WALLET (CHEESE CHIPS)</text>
      <text x="44" y="218" fill="${isOutlaw ? '#ffe066' : '#b45309'}" font-size="31" font-weight="800">${num(wallet)}</text>

      <rect x="268" y="148" width="224" height="92" rx="15" fill="${cardBg}" stroke="${cardStroke}" stroke-width="1.6"/>
      <text x="284" y="173" fill="${muted}" font-size="11.5" font-weight="800">VAULT STASH</text>
      <text x="284" y="218" fill="${ink}" font-size="31" font-weight="800">${num(vault)}</text>

      <rect x="508" y="148" width="224" height="92" rx="15" fill="${cardBg}" stroke="${cardStroke}" stroke-width="1.6"/>
      <text x="524" y="173" fill="${muted}" font-size="11.5" font-weight="800">STOCKS VALUE</text>
      <text x="524" y="218" fill="${isOutlaw ? '#38bdf8' : '#0284c7'}" font-size="31" font-weight="800">${num(stockVal)}</text>

      <rect x="28" y="254" width="704" height="76" rx="15" fill="${cardBg}" stroke="${cardStroke}" stroke-width="1.6"/>
      <text x="44" y="278" fill="${muted}" font-size="12" font-weight="800">VAULT CAPACITY (${Math.round(clamp(vault / cap, 0, 1) * 100)}%)</text>
      <text x="714" y="278" text-anchor="end" fill="${ink}" font-size="13" font-weight="800">${num(vault)} / ${num(cap)}</text>
      ${mouseProgressBar(44, 294, 620, vault / cap, f)}

      <rect x="28" y="344" width="704" height="72" rx="15" fill="${cardBg}" stroke="${cardStroke}" stroke-width="1.6"/>
      <text x="44" y="372" fill="${ink}" font-size="13.5" font-weight="700">PADLOCKS: ${u.padlocks || 0}  |  DECOYS: ${u.decoy_traps || 0}  |  CRUMBS: ${u.lucky_crumbs || 0}  |  ALIBIS: ${u.fake_alibis || 0}</text>
      <text x="714" y="372" text-anchor="end" fill="${muted}" font-size="12.5" font-weight="700">WORD ${u.word_clean_streak || 0}/10  |  COUNT ${u.count_clean_streak || 0}/15</text>
      <text x="44" y="400" fill="${isOutlaw ? '#c084fc' : '#7e22ce'}" font-size="13" font-weight="700">ALLEY GEAR: ${u.bolt_cutters || 0} CUTTERS  |  ${u.loaded_dice || 0} LOADED DICE  |  ${u.tax_dodges || 0} TAX DODGE</text>
    `;
    frames.push({
      delay: 140,
      svg: isOutlaw
        ? foilDarkFrame(W, H, 'OUTLAW FOIL CARD', accent, body, f, 8)
        : foilBrightFrame(W, H, 'CHEESE CHIPS CARD', accent, body, f, 8),
    });
  }
  return { frames, W, H, repeat: 0 };
}

// ===== 12. HUB BANNERS (ZOO, RAT PASS WITH 3D MOUSE BAR, BADGES, DAILY ANALYSIS, INVENTORY) =====
function buildInvFrames(sp) {
  const W = 660, H = 258;
  const tab = (sp.get('tab') || 'items').toLowerCase();
  const name = clipChars(sp.get('n') || 'member', 18);
  const dark = sp.get('dark') === '1';
  const fwrap = (tag, accent, body, f) => (dark ? foilDarkFrame(W, H, tag, accent, body, f, 8) : foilBrightFrame(W, H, tag, accent, body, f, 8));
  const ink = dark ? '#fff8eb' : '#1a1006';
  const muted = dark ? '#c8b39a' : '#5c3d1e';
  const boxBg = dark ? '#17110b' : '#fffcf5';
  const boxStroke = dark ? '#523c27' : '#c9a66b';

  if (tab === 'pass') {
    const lvl = Number(sp.get('lvl') || 0);
    const xp = Number(sp.get('xp') || 0), maxXp = Math.max(1, Number(sp.get('max') || 250));
    const uncl = Number(sp.get('uncl') || 0);
    const title = (sp.get('ttl') || 'Crumb Scavenger').slice(0, 26);
    const nxt = (sp.get('nxt') || 'Crate + Cheese Chips').slice(0, 34);
    const pct = clamp(xp / maxXp, 0, 1);
    const accent = uncl > 0 ? '#ffb703' : '#38bdf8';
    const frames = [];
    for (let f = 0; f < 8; f++) {
      frames.push({
        delay: 140,
        svg: foilDarkFrame(W, H, `RAT PASS FOIL  |  LEVEL ${lvl}`, accent, `
          <rect x="28" y="60" width="604" height="72" rx="14" fill="#17110b" stroke="url(#gGold)" stroke-opacity="0.38" stroke-width="1.4"/>
          <text x="46" y="84" fill="#c8b39a" font-size="11.5" font-weight="700">PASSIVE SKILL TITLE</text>
          <text x="46" y="114" fill="#ffe066" font-size="22" font-weight="800">@${esc(title)}</text>
          <text x="614" y="84" text-anchor="end" fill="#c8b39a" font-size="11.5" font-weight="700">${uncl > 0 ? `${uncl} REWARD READY!` : 'NEXT REWARD'}</text>
          <text x="614" y="114" text-anchor="end" fill="${uncl > 0 ? '#34d399' : '#fff8eb'}" font-size="15" font-weight="800">${esc(nxt)}</text>
          <text x="32" y="160" fill="#fff8eb" font-size="13.5" font-weight="800">XP PROGRESS (${Math.round(pct * 100)}%)</text>
          <text x="628" y="160" text-anchor="end" fill="#ffe066" font-size="14" font-weight="800">${num(xp)} / ${num(maxXp)} XP</text>
          ${mouseProgressBar(32, 174, 548, pct, f)}
        `, f, 8),
      });
    }
    return { W, H, repeat: 0, frames };
  }

  if (tab === 'zoo') {
    const disc = Number(sp.get('disc') || 0), tot = Math.max(1, Number(sp.get('tot') || 24));
    const cat = Number(sp.get('cat') || 0), val = Number(sp.get('val') || 0);
    const fast = sp.get('fast') || '-';
    const frames = [];
    for (let f = 0; f < 8; f++) {
      const bob = Math.sin((f / 8) * Math.PI * 2) * 3;
      const body = `
        <circle cx="106" cy="${142 + bob}" r="54" fill="${boxBg}" stroke="#0284c7" stroke-width="3"/>
        ${mouse3D(106, 144 + bob, 1.55, true)}
        <text x="196" y="80" fill="${muted}" font-size="12" font-weight="800">RODENT DEX PROGRESS</text>
        <text x="612" y="80" text-anchor="end" fill="#0284c7" font-size="14" font-weight="800">${disc} / ${tot} SPECIES</text>
        <rect x="196" y="92" width="416" height="14" rx="7" fill="${boxStroke}"/>
        <rect x="196" y="92" width="${Math.round(416 * clamp(disc / tot, 0, 1))}" height="14" rx="7" fill="#0284c7"/>
        <rect x="196" y="124" width="130" height="84" rx="13" fill="${boxBg}" stroke="${boxStroke}" stroke-width="1.5"/>
        <text x="210" y="148" fill="${muted}" font-size="11" font-weight="800">CAUGHT</text>
        <text x="210" y="186" fill="${ink}" font-size="26" font-weight="800">${num(cat)}</text>
        <rect x="338" y="124" width="130" height="84" rx="13" fill="${boxBg}" stroke="${boxStroke}" stroke-width="1.5"/>
        <text x="352" y="148" fill="${muted}" font-size="11" font-weight="800">ZOO VALUE</text>
        <text x="352" y="186" fill="#d97706" font-size="22" font-weight="800">${num(val)}</text>
        <rect x="480" y="124" width="132" height="84" rx="13" fill="${boxBg}" stroke="${boxStroke}" stroke-width="1.5"/>
        <text x="494" y="148" fill="${muted}" font-size="11" font-weight="800">FASTEST</text>
        <text x="494" y="186" fill="#15803d" font-size="21" font-weight="800">${esc(fast)}</text>
      `;
      frames.push({ delay: 145, svg: fwrap(`${name}  |  RODENT ZOO`, '#0284c7', body, f) });
    }
    return { W, H, repeat: 0, frames };
  }

  if (tab === 'ach') {
    const unlocked = Number(sp.get('u') || 0), total = Math.max(1, Number(sp.get('t2') || 20));
    const hid = Number(sp.get('h') || 0);
    const barW = Math.round(596 * clamp(unlocked / total, 0, 1));
    const frames = [];
    for (let f = 0; f < 8; f++) {
      const bob = Math.sin((f / 8) * Math.PI * 2) * 2.5;
      const badges = Array.from({ length: 8 }, (_, i) => {
        const bx = 32 + i * 76;
        const on = i < Math.round((unlocked / total) * 8);
        return `<rect x="${bx}" y="70" width="66" height="68" rx="13" fill="${on ? (dark ? '#2b1f12' : '#fef3c7') : boxBg}" stroke="${on ? '#ffb703' : boxStroke}" stroke-width="${on ? 2.4 : 1.5}"/>
          ${on ? crown3D(bx + 33, 105 + (i % 2 === 0 ? bob : -bob), 0.72) : `<circle cx="${bx + 33}" cy="105" r="9" fill="${boxStroke}"/>`}`;
      }).join('');
      const body = `
        ${badges}
        <rect x="32" y="158" width="596" height="15" rx="7.5" fill="${boxStroke}"/>
        <rect x="32" y="158" width="${barW}" height="15" rx="7.5" fill="#16a34a"/>
        <text x="32" y="212" fill="${ink}" font-size="23" font-weight="800">${unlocked} / ${total} BADGES UNLOCKED</text>
        <text x="628" y="212" text-anchor="end" fill="#9333ea" font-size="14.5" font-weight="800">SECRETS FOUND: ${hid} / 6</text>
      `;
      frames.push({ delay: 145, svg: fwrap(`${name}  |  BADGES`, '#16a34a', body, f) });
    }
    return { W, H, repeat: 0, frames };
  }

  if (tab === 'stats') {
    const today = Number(sp.get('td') || 0);
    const earnT = Number(sp.get('et') || 0), shadyT = Number(sp.get('st') || 0), catchT = Number(sp.get('ct') || 0), otherT = Number(sp.get('ot') || 0);
    const cpi = sp.get('cpi') || '1.00x';
    const maxV = Math.max(1, earnT, shadyT, catchT, otherT);
    const bars = [
      { lbl: 'EARN', val: earnT, col: '#16a34a' },
      { lbl: 'SHADY', val: shadyT, col: '#c084fc' },
      { lbl: 'CATCH', val: catchT, col: '#0284c7' },
      { lbl: 'OTHER', val: otherT, col: '#d97706' },
    ];
    const barRows = bars.map((b, i) => {
      const y = 108 + i * 31;
      const bw = Math.round(300 * (b.val / maxV));
      return `
        <text x="34" y="${y + 13}" fill="${muted}" font-size="12.5" font-weight="800">${b.lbl}</text>
        <rect x="116" y="${y}" width="300" height="17" rx="8.5" fill="${boxStroke}"/>
        <rect x="116" y="${y}" width="${Math.max(b.val > 0 ? 14 : 0, bw)}" height="17" rx="8.5" fill="${b.col}"/>
        <text x="430" y="${y + 14}" fill="${ink}" font-size="13.5" font-weight="800">+${num(b.val)} CC</text>
      `;
    }).join('');
    const body = `
      <text x="34" y="82" fill="${ink}" font-size="22" font-weight="800">TODAY: +${num(today)} CHEESE CHIPS</text>
      <text x="626" y="82" text-anchor="end" fill="#d97706" font-size="13.5" font-weight="800">SERVER CPI ${esc(cpi)}</text>
      ${barRows}
    `;
    return { W, H, repeat: 0, frames: Array.from({ length: 8 }, (_, f) => ({ delay: 145, svg: fwrap(`${name}  |  ECONOMY ANALYSIS`, '#d97706', body, f) })) };
  }

  const wallet = Number(sp.get('w') || 0), vault = Number(sp.get('v') || 0);
  const crates = Number(sp.get('cr') || 0), lures = Number(sp.get('lu') || 0), gear = Number(sp.get('gr') || 0);
  const frames = [];
  for (let f = 0; f < 8; f++) {
    const bob = Math.sin((f / 8) * Math.PI * 2) * 3;
    const body = `
      <g transform="translate(106,${142 + bob})">
        <ellipse cx="0" cy="40" rx="44" ry="8" fill="#000000" opacity="0.28"/>
        <rect x="-46" y="-36" width="92" height="72" rx="16" fill="url(#gGoldDark)" stroke="url(#gGold)" stroke-width="3"/>
        <rect x="-46" y="-36" width="92" height="28" rx="14" fill="url(#gGold)"/>
        <rect x="-13" y="-16" width="26" height="18" rx="5" fill="#23160a" stroke="#ffe066" stroke-width="2"/>
      </g>
      <rect x="196" y="56" width="206" height="76" rx="13" fill="${boxBg}" stroke="${boxStroke}" stroke-width="1.5"/>
      <text x="212" y="79" fill="${muted}" font-size="11.5" font-weight="800">WALLET (CHEESE CHIPS)</text>
      <text x="212" y="114" fill="${dark ? '#ffe066' : '#b45309'}" font-size="26" font-weight="800">${num(wallet)}</text>
      <rect x="416" y="56" width="206" height="76" rx="13" fill="${boxBg}" stroke="${boxStroke}" stroke-width="1.5"/>
      <text x="432" y="79" fill="${muted}" font-size="11.5" font-weight="800">VAULT</text>
      <text x="432" y="114" fill="${ink}" font-size="26" font-weight="800">${num(vault)}</text>
      <rect x="196" y="144" width="134" height="74" rx="13" fill="${boxBg}" stroke="${boxStroke}" stroke-width="1.5"/>
      <text x="210" y="167" fill="${muted}" font-size="11" font-weight="800">GEAR</text>
      <text x="210" y="203" fill="${ink}" font-size="24" font-weight="800">${gear}</text>
      <rect x="342" y="144" width="134" height="74" rx="13" fill="${boxBg}" stroke="${boxStroke}" stroke-width="1.5"/>
      <text x="356" y="167" fill="${muted}" font-size="11" font-weight="800">PACKS</text>
      <text x="356" y="203" fill="#9333ea" font-size="24" font-weight="800">${crates}</text>
      <rect x="488" y="144" width="134" height="74" rx="13" fill="${boxBg}" stroke="${boxStroke}" stroke-width="1.5"/>
      <text x="502" y="167" fill="${muted}" font-size="11" font-weight="800">LURES</text>
      <text x="502" y="203" fill="#15803d" font-size="24" font-weight="800">${lures}</text>
    `;
    frames.push({ delay: 145, svg: fwrap(`${name}  |  INVENTORY`, '#d97706', body, f) });
  }
  return { W, H, repeat: 0, frames };
}

function buildShopViewFrames(sp) {
  const W = 660, H = 232;
  const cat = (sp.get('cat') || 'gear').toLowerCase();
  const wallet = Number(sp.get('w') || 0);
  const page = Number(sp.get('pg') || 1), maxP = Number(sp.get('mp') || 1);
  const cpi = sp.get('cpi') || '1.00x';
  const dark = cat === 'blackmarket';
  const titles = { gear: 'GEAR & UPGRADES', rodent: 'BAIT & PACKS', silly: 'SILLY & CHAOS', blackmarket: 'BLACK MARKET', roles: 'CUSTOM ROLES' };
  const accent = dark ? '#c084fc' : cat === 'rodent' ? '#0284c7' : cat === 'silly' ? '#ec4899' : '#d97706';
  const ink = dark ? '#fff8eb' : '#1a1006';
  const muted = dark ? '#c8b39a' : '#5c3d1e';
  const frames = [];
  for (let f = 0; f < 8; f++) {
    const bob = Math.sin((f / 8) * Math.PI * 2) * 3;
    const icon = dark ? diamond3D(106, 128 + bob, 1.38) : cat === 'rodent' ? mouse3D(106, 130 + bob, 1.48, true) : cat === 'roles' ? crown3D(106, 128 + bob, 1.38) : cat === 'silly' ? topHat3D(106, 130 + bob, 1.45) : cheese3D(106, 128 + bob, 1.42);
    const body = `
      <circle cx="106" cy="128" r="56" fill="${dark ? '#17110b' : '#fffcf5'}" stroke="${accent}" stroke-width="3"/>
      ${icon}
      <text x="194" y="96" fill="${ink}" font-size="31" font-weight="800">${esc(titles[cat] || 'CHEESE SHOP')}</text>
      <text x="194" y="136" fill="${dark ? '#ffe066' : '#b45309'}" font-size="22" font-weight="800">WALLET: ${num(wallet)} CHEESE CHIPS</text>
      <text x="194" y="172" fill="${muted}" font-size="14" font-weight="800">PAGE ${page}/${maxP}  |  MARKET CPI: ${esc(cpi)}</text>
    `;
    frames.push({
      delay: 145,
      svg: dark ? foilDarkFrame(W, H, 'ALLEY STORE', accent, body, f, 8) : foilBrightFrame(W, H, 'BURROW STORE', accent, body, f, 8),
    });
  }
  return { W, H, repeat: 0, frames };
}

function buildScratchSvg(sp) {
  const W = 660, H = 280;
  const rev = (sp.get('r') || '').split(',').filter(Boolean).map(Number);
  const prizes = (sp.get('pr') || '?,?,?,?,?,?').split(',');
  const done = sp.get('done') === '1';
  const msg = sp.get('msg') || 'TAP 3 GOLD FOIL TILES';
  const accent = done ? '#34d399' : '#ffb703';

  const tiles = Array.from({ length: 6 }, (_, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 34 + col * 200, y = 62 + row * 80;
    const isRev = rev.includes(i) || done;
    const val = (prizes[i] || '?').trim();
    if (!isRev) {
      return `
        <rect x="${x}" y="${y}" width="186" height="68" rx="14" fill="url(#gGold)" stroke="#fff3b0" stroke-width="2"/>
        <rect x="${x}" y="${y}" width="186" height="68" rx="14" fill="url(#foilStripesLight)"/>
        <text x="${x + 93}" y="${y + 42}" text-anchor="middle" fill="#23160a" font-size="20" font-weight="800">FOIL #${i + 1}</text>
      `;
    }
    const isHit = rev.includes(i);
    const stroke = val.includes('RAT') ? '#38bdf8' : val.includes('CRATE') ? '#c084fc' : '#34d399';
    return `
      <rect x="${x}" y="${y}" width="186" height="68" rx="14" fill="${isHit ? '#1c150e' : '#120d09'}" stroke="${isHit ? stroke : '#3d2d1f'}" stroke-width="${isHit ? 2.8 : 1.4}" opacity="${isHit ? 1 : 0.6}"/>
      <text x="${x + 93}" y="${y + 42}" text-anchor="middle" fill="${isHit ? '#ffe066' : '#8a745d'}" font-size="18" font-weight="800">${esc(val)}</text>
    `;
  }).join('');

  return foilDarkFrame(W, H, 'GOLDEN FOIL SCRATCH PACK', accent, `
    ${tiles}
    <text x="${W / 2}" y="250" text-anchor="middle" fill="${accent}" font-size="17" font-weight="800">${esc(msg.slice(0, 48))}</text>
  `, 2, 8);
}

function buildDigSvg(sp) {
  const W = 660, H = 294;
  const opened = (sp.get('o') || '').split(',').filter(Boolean).map(Number);
  const rocks = (sp.get('r') || '').split(',').filter(Boolean).map(Number);
  const done = sp.get('done') === '1';
  const hitRock = done && opened.some((i) => rocks.includes(i));
  const pot = Number(sp.get('pot') || 0);
  const accent = hitRock ? '#e11d48' : done ? '#15803d' : '#d97706';
  const cells = [];
  for (let i = 0; i < 9; i++) {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 36 + col * 76, y = 60 + row * 70;
    const isOpen = opened.includes(i), isRock = rocks.includes(i);
    let fill = '#fffcf5', stroke = '#c9a66b', inner = `<text x="${x + 33}" y="${y + 39}" text-anchor="middle" fill="#8a6b43" font-size="18" font-weight="800">${i + 1}</text>`;
    if (isOpen && isRock) {
      fill = '#fee2e2'; stroke = '#e11d48';
      inner = `<polygon points="${x + 15},${y + 48} ${x + 33},${y + 14} ${x + 51},${y + 48}" fill="#57534e" stroke="#292524" stroke-width="2.2"/>`;
    } else if (isOpen) {
      fill = '#dcfce7'; stroke = '#16a34a';
      inner = cheese3D(x + 33, y + 32, 0.65);
    } else if (done && isRock) {
      fill = '#f3e3c3'; stroke = '#e11d48';
      inner = `<circle cx="${x + 33}" cy="${y + 31}" r="11" fill="#78716c"/>`;
    }
    cells.push(`<rect x="${x}" y="${y}" width="66" height="60" rx="11" fill="${fill}" stroke="${stroke}" stroke-width="2.2"/>${inner}`);
  }
  const statusTxt = hitRock ? 'HIT A ROCK!' : done ? `CASHED +${num(pot)}` : `BASKET: ${num(pot)} CC`;
  return foilBrightFrame(W, H, 'GARDEN DIG  |  3X3', accent, `
    ${cells.join('')}
    <text x="298" y="108" fill="#5c3d1e" font-size="14" font-weight="800">7 CHEESE PLOTS  |  2 ROCKS</text>
    <text x="298" y="158" fill="${accent}" font-size="33" font-weight="800">${esc(statusTxt)}</text>
    <text x="298" y="200" fill="#1a1006" font-size="15.5" font-weight="700">${done ? 'ROUND COMPLETE' : 'DIG ANOTHER PLOT OR CASH OUT'}</text>
  `, 2, 8);
}

function buildHaggleSvg(sp) {
  const W = 660, H = 264;
  const offer = Number(sp.get('o') || 140), pat = clamp(Number(sp.get('p') ?? 3), 0, 3);
  const rd = Number(sp.get('r') || 1), st = sp.get('st') || 'play';
  const accent = st === 'win' ? '#15803d' : st === 'lose' ? '#e11d48' : '#d97706';
  const bars = [0, 1, 2].map((i) => `<rect x="${300 + i * 100}" y="166" width="86" height="17" rx="8.5" fill="${i < pat ? '#16a34a' : '#dfc79b'}"/>`).join('');
  return foilBrightFrame(W, H, `MARKET STALL  |  ROUND ${rd}/3`, accent, `
    <rect x="38" y="64" width="222" height="150" rx="16" fill="#fffcf5" stroke="#d97706" stroke-width="2.5"/>
    ${cheese3D(149, 138, 1.65)}
    <text x="300" y="98" fill="#5c3d1e" font-size="14" font-weight="800">${st === 'win' ? 'DEAL CLOSED' : st === 'lose' ? 'BUYER WALKED' : 'BUYER OFFER'}</text>
    <text x="300" y="144" fill="${accent}" font-size="38" font-weight="800">${num(offer)} CC</text>
    ${bars}
    <text x="300" y="212" fill="#1a1006" font-size="14.5" font-weight="800">PATIENCE: ${pat} / 3</text>
  `, 2, 8);
}

function buildKitchenSvg(sp) {
  const W = 660, H = 264;
  const ord = (sp.get('ord') || 'Fresh,Toasted,Herbs').split(',');
  const pk = (sp.get('pk') || '').split(',').filter(Boolean);
  const pay = Number(sp.get('pay') || 0);
  const hide = sp.get('hide') === '1';
  const done = pk.length >= 3;
  const accent = done ? (pay >= 220 ? '#15803d' : pay >= 100 ? '#d97706' : '#e11d48') : '#d97706';
  const slots = [0, 1, 2].map((i) => {
    const bx = 34 + i * 200;
    const got = pk[i], match = got && got === ord[i];
    const fill = !got ? '#fffcf5' : (hide && !done) ? '#fef3c7' : match ? '#dcfce7' : '#fee2e2';
    const stroke = !got ? '#c9a66b' : (hide && !done) ? '#d97706' : match ? '#16a34a' : '#e11d48';
    const wantTxt = (hide && !done) ? 'MEMORY MODE' : `WANT: ${ord[i] || ''}`;
    return `<rect x="${bx}" y="96" width="186" height="92" rx="14" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>
      <text x="${bx + 93}" y="124" text-anchor="middle" fill="#5c3d1e" font-size="12" font-weight="800">${esc(wantTxt)}</text>
      <text x="${bx + 93}" y="165" text-anchor="middle" fill="#1a1006" font-size="23" font-weight="800">${esc(got || '?')}</text>`;
  }).join('');
  const topLine = (hide && !done)
    ? 'TICKET HIDDEN  |  RECALL THE ORDER! (15S)'
    : `TICKET: ${ord.join(' + ')}${!done ? '  (MEMORIZE FAST!)' : ''}`;
  return foilBrightFrame(W, H, 'CHEESE KITCHEN  |  MEMORY RUSH', accent, `
    <text x="34" y="76" fill="#1a1006" font-size="18.5" font-weight="800">${esc(topLine)}</text>
    ${slots}
    <text x="34" y="230" fill="${accent}" font-size="20" font-weight="800">${done ? `SERVED  +${num(pay)} CHEESE CHIPS` : `STEP ${pk.length + 1} OF 3`}</text>
  `, 2, 8);
}

function buildSafeSvg(sp) {
  const W = 660, H = 264;
  const cur = (sp.get('cur') || '').split(',').filter(Boolean);
  const left = Number(sp.get('left') ?? 4);
  const ex = Number(sp.get('ex') || 0), nr = Number(sp.get('nr') || 0);
  const st = sp.get('st') || 'play';
  const accent = st === 'win' ? '#34d399' : st === 'lose' ? '#f43f5e' : '#c084fc';
  const boxes = [0, 1, 2].map((i) => {
    const bx = 42 + i * 118;
    const d = cur[i] || '_';
    return `<rect x="${bx}" y="72" width="102" height="108" rx="15" fill="#120d09" stroke="${accent}" stroke-width="2.5"/>
      <text x="${bx + 51}" y="140" text-anchor="middle" fill="#fff8eb" font-size="44" font-weight="800">${esc(d)}</text>`;
  }).join('');
  return foilDarkFrame(W, H, 'VAULT SAFECRACK', accent, `
    ${boxes}
    <text x="424" y="100" fill="#c8b39a" font-size="13.5" font-weight="800">TRIES LEFT: ${left}</text>
    <circle cx="436" cy="136" r="8" fill="#34d399"/><text x="454" y="142" fill="#fff8eb" font-size="17" font-weight="800">${ex} EXACT</text>
    <circle cx="436" cy="170" r="8" fill="#ffb703"/><text x="454" y="176" fill="#fff8eb" font-size="17" font-weight="800">${nr} NEAR</text>
    <text x="42" y="224" fill="${accent}" font-size="16" font-weight="800">${st === 'lose' ? 'SAFE LOCKED OUT' : 'ENTER 3 UNIQUE DIGITS (1-4)'}</text>
  `, 2, 8);
}

function buildDuelSvg(sp) {
  const W = 660, H = 280;
  const opened = (sp.get('o') || '').split(',').filter(Boolean).map(Number);
  const trap = Number(sp.get('tr') ?? -1);
  const pot = Number(sp.get('pot') || 200);
  const turn = clipChars(sp.get('tn') || 'player', 16);
  const done = sp.get('done') === '1';
  const accent = done ? '#34d399' : '#ffb703';
  const boxes = [0, 1, 2, 3, 4, 5].map((i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 36 + col * 198, y = 62 + row * 80;
    const isOpen = opened.includes(i), isTrap = done && i === trap;
    const fill = isTrap ? '#450f1d' : isOpen ? '#0d3122' : '#1b140d';
    const stroke = isTrap ? '#f43f5e' : isOpen ? '#34d399' : '#57402a';
    const lbl = isTrap ? 'SNAP!' : isOpen ? 'CLEAR' : `BOX ${i + 1}`;
    return `<rect x="${x}" y="${y}" width="184" height="66" rx="13" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>
      <text x="${x + 92}" y="${y + 41}" text-anchor="middle" fill="${isTrap ? '#fda4af' : isOpen ? '#86efac' : '#fff8eb'}" font-size="19" font-weight="800">${lbl}</text>`;
  }).join('');
  return foilDarkFrame(W, H, `MOUSETRAP DUEL  |  POT ${num(pot)} CC`, accent, `
    ${boxes}
    <text x="${W / 2}" y="248" text-anchor="middle" fill="${accent}" font-size="19" font-weight="800">${done ? `WINNER: ${esc(turn.toUpperCase())}` : `TURN: ${esc(turn.toUpperCase())}`}</text>
  `, 2, 8);
}

function buildSquadFrames(sp) {
  const W = 660, H = 270;
  const mode = sp.get('m') || 'exp';
  const p1 = clipChars(sp.get('n1') || 'Squad', 16), p2 = clipChars(sp.get('n2') || 'Rival', 16);
  const r1 = Number(sp.get('r1') || 100), r2 = Number(sp.get('r2') || 80);
  const pay = Number(sp.get('pay') || 0);
  const won = r1 >= r2;
  const frames = [];

  if (mode === 'battle') {
    const maxR = Math.max(1, r1, r2);
    for (let f = 0; f < 8; f++) {
      const prog = (f + 1) / 8;
      const w1 = Math.round(470 * (r1 / maxR) * prog), w2 = Math.round(470 * (r2 / maxR) * prog);
      const accent = f === 7 ? (won ? '#34d399' : '#f43f5e') : '#ffb703';
      frames.push({
        delay: f === 7 ? 6000 : 105,
        svg: foilDarkFrame(W, H, 'RODENT SQUAD CLASH', accent, `
          <text x="38" y="86" fill="#fff8eb" font-size="16" font-weight="800">${esc(p1)} (${r1})</text>
          <rect x="38" y="96" width="470" height="22" rx="11" fill="#261b11"/><rect x="38" y="96" width="${w1}" height="22" rx="11" fill="#34d399"/>
          <text x="38" y="156" fill="#fff8eb" font-size="16" font-weight="800">${esc(p2)} (${r2})</text>
          <rect x="38" y="166" width="470" height="22" rx="11" fill="#261b11"/><rect x="38" y="166" width="${w2}" height="22" rx="11" fill="#f43f5e"/>
          <text x="38" y="232" fill="${accent}" font-size="23" font-weight="800" data-shadow="1">${f === 7 ? (won ? `${esc(p1.toUpperCase())} WINS +${num(pay)} CC` : `${esc(p2.toUpperCase())} WINS +${num(pay)} CC`) : 'CLASHING...'}</text>
        `, f, 8),
      });
    }
    return { frames, W, H, repeat: -1 };
  }

  for (let f = 0; f < 8; f++) {
    const done = f === 7;
    frames.push({
      delay: done ? 6000 : 105,
      svg: foilBrightFrame(W, H, 'SQUAD EXPEDITION', '#15803d', `
        ${mouseProgressBar(36, 114, 534, (f + 1) / 8, f)}
        <text x="36" y="200" fill="#1a1006" font-size="27" font-weight="800">${done ? `RETURNED  +${num(pay)} CHEESE CHIPS` : 'EXPLORING DEEP TUNNELS...'}</text>
        <text x="36" y="232" fill="#5c3d1e" font-size="15.5" font-weight="700">SQUAD POWER: ${num(r1)}</text>
      `, f, 8),
    });
  }
  return { frames, W, H, repeat: -1 };
}

// ===== 13. ACHIEVEMENT UNLOCKED + RAT PASS LEVEL UP POPUP GIFS (Richard-Inspired Foil + 3D Mouse!) =====
function buildAchCardFrames(sp) {
  const W = 660, H = 216;
  const name = (sp.get('n') || 'Achievement').slice(0, 26);
  const desc = (sp.get('d') || '').slice(0, 48);
  const user = clipChars(sp.get('u') || 'member', 20);
  const secret = sp.get('sec') === '1';
  const accent = secret ? '#c084fc' : '#34d399';
  const frames = [];
  for (let f = 0; f < 8; f++) {
    const bob = Math.sin((f / 8) * Math.PI * 2) * 3.5;
    frames.push({
      delay: 140,
      svg: foilDarkFrame(W, H, secret ? 'SECRET BADGE UNLOCKED' : 'BADGE UNLOCKED', accent, `
        <circle cx="102" cy="${118 + bob}" r="48" fill="#1f160e" stroke="url(#gGold)" stroke-width="3"/>
        ${crown3D(102, 118 + bob, 1.12)}
        <text x="176" y="96" fill="#ffe066" font-size="26" font-weight="800" data-shadow="1">${esc(name)}</text>
        <text x="176" y="132" fill="#fff8eb" font-size="15" font-weight="700">${esc(desc)}</text>
        <text x="176" y="168" fill="#c8b39a" font-size="12.5" font-weight="700">UNLOCKED BY ${esc(user.toUpperCase())}</text>
      `, f, 8),
    });
  }
  return { frames, W, H, repeat: 0 };
}

function buildPassCardFrames(sp) {
  const W = 660, H = 212;
  const lvl = Number(sp.get('lvl') || 0);
  const xp = Number(sp.get('xp') || 0);
  const maxXp = Math.max(1, Number(sp.get('max') || 250));
  const add = Number(sp.get('add') || 0);
  const reason = (sp.get('r') || 'Progress').slice(0, 38);
  const lvlUp = sp.get('up') === '1';
  const accent = lvlUp ? '#ffe066' : '#38bdf8';
  const pct = clamp(xp / maxXp, 0, 1);
  const frames = [];
  for (let f = 0; f < 8; f++) {
    const animPct = pct * (f < 3 ? 0.72 + f * 0.1 : 1);
    frames.push({
      delay: 130,
      svg: foilDarkFrame(W, H, lvlUp ? `RAT PASS LEVEL UP  ->  LVL ${lvl}` : `RAT PASS  |  LEVEL ${lvl}`, accent, `
        <text x="34" y="88" fill="#fff8eb" font-size="22" font-weight="800" data-shadow="1">${esc(reason)}</text>
        <text x="626" y="88" text-anchor="end" fill="${accent}" font-size="15" font-weight="800">+${num(add)} XP</text>
        ${mouseProgressBar(34, 108, 540, animPct, f)}
        <text x="34" y="168" fill="${accent}" font-size="15" font-weight="800">${num(xp)} / ${num(maxXp)} XP (${Math.round(pct * 100)}%)${lvlUp ? '   |   CLAIM IN /PASS!' : ''}</text>
      `, f, 8),
    });
  }
  return { frames, W, H, repeat: 0 };
}

function buildSquadViewFrames(sp) {
  const W = 660, H = 258;
  const owner = clipChars(sp.get('n') || 'member', 18);
  const totalPwr = Number(sp.get('pwr') || 0);
  const slots = [0, 1, 2].map((i) => {
    const raw = sp.get(`s${i}`) || '';
    const [nm, tier, pwr] = raw.split('|');
    return { name: nm || 'EMPTY SLOT', tier: (tier || '').toLowerCase(), pwr: Number(pwr || 0), empty: !nm };
  });

  const frames = [];
  for (let f = 0; f < 8; f++) {
    const bob = Math.sin((f / 8) * Math.PI * 2) * 2.5;
    const cards = slots.map((s, i) => {
      const bx = 28 + i * 204;
      const col = s.empty ? '#4a3623' : (TIER_COLORS[s.tier] || '#ffb703');
      return `
        <rect x="${bx}" y="66" width="192" height="126" rx="15" fill="#17110b" stroke="${col}" stroke-width="2.5"/>
        <text x="${bx + 96}" y="90" text-anchor="middle" fill="${col}" font-size="11.5" font-weight="800">${s.empty ? `SLOT ${i + 1}` : esc(s.tier.toUpperCase())}</text>
        ${s.empty ? `<circle cx="${bx + 96}" cy="126" r="16" fill="#2a1f15"/>` : mouse3D(bx + 96, 126 + (i === 1 ? -bob : bob), 0.96, true)}
        <text x="${bx + 96}" y="166" text-anchor="middle" fill="#fff8eb" font-size="13.5" font-weight="800">${esc(s.name.slice(0, 14))}</text>
        <text x="${bx + 96}" y="183" text-anchor="middle" fill="#ffe066" font-size="11.5" font-weight="800">${s.empty ? '-' : `PWR ${s.pwr}`}</text>
      `;
    }).join('');
    frames.push({
      delay: 145,
      svg: foilDarkFrame(W, H, `${owner}  |  RODENT SQUAD`, '#ffb703', `
        ${cards}
        <text x="28" y="228" fill="#ffe066" font-size="19" font-weight="800">TOTAL SQUAD POWER: ${num(totalPwr)}</text>
      `, f, 8),
    });
  }
  return { W, H, repeat: 0, frames };
}

function buildLastCardFrames(sp) {
  const W = 660, H = 216;
  const waiting = sp.get('w') === '1';
  const name = (sp.get('n') || 'Wild Rodent').slice(0, 22);
  const tier = (sp.get('t') || 'common').toUpperCase();
  const by = clipChars(sp.get('by') || 'member', 18);
  const ms = sp.get('ms') || '-';
  const ago = sp.get('ago') || 'just now';
  const win = sp.get('win') || '12-15M';

  if (waiting) {
    return {
      W, H, repeat: 0,
      frames: Array.from({ length: 8 }, (_, f) => {
        const ring = 44 + (f % 4) * 5;
        return {
          delay: 140,
          svg: foilDarkFrame(W, H, 'WILD RODENT WAITING NOW!', '#ffb703', `
            <circle cx="102" cy="118" r="${ring}" fill="none" stroke="#ffb703" stroke-width="3" opacity="${(0.85 - (f % 4) * 0.2).toFixed(2)}"/>
            <circle cx="102" cy="118" r="42" fill="#21170e" stroke="url(#gGold)" stroke-width="2.5"/>
            ${mouse3D(102, 120, 1.25, true)}
            <text x="174" y="98" fill="#ffe066" font-size="26" font-weight="800" data-shadow="1">${esc(name)}</text>
            <text x="174" y="132" fill="#fff8eb" font-size="15.5" font-weight="700">SPAWNED ${esc(ago.toUpperCase())}  |  STILL UNCAUGHT!</text>
            <text x="174" y="166" fill="#34d399" font-size="14" font-weight="800">GO GRAB IT IN THE CATCH CHANNEL</text>
          `, f, 8),
        };
      }),
    };
  }

  return {
    W, H, repeat: 0,
    frames: Array.from({ length: 8 }, (_, f) => ({
      delay: 150,
      svg: foilBrightFrame(W, H, `LAST CATCH  |  WINDOW ${win}`, '#15803d', `
        <circle cx="102" cy="118" r="46" fill="#fffcf5" stroke="#15803d" stroke-width="3"/>
        ${mouse3D(102, 120, 1.32, true)}
        <text x="174" y="96" fill="#1a1006" font-size="25" font-weight="800">${esc(name)} (${esc(tier)})</text>
        <text x="174" y="132" fill="#5c3d1e" font-size="15.5" font-weight="800">CAUGHT BY ${esc(by.toUpperCase())} IN ${esc(ms.toUpperCase())}</text>
        <text x="174" y="166" fill="#15803d" font-size="14" font-weight="800">${esc(ago.toUpperCase())}  |  NO RODENT WAITING RIGHT NOW</text>
      `, f, 8),
    })),
  };
}


// ===== 14. ANTI-CHEAT NON-COPYABLE QUIZ CARD (Trivia / Math / Unscramble) =====
function wrapLines(str, maxChars = 40, maxLines = 3) {
  const words = String(str || '').trim().split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) { cur = w; continue; }
    if ((cur.length + 1 + w.length) <= maxChars) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) lines.length = maxLines;
  return lines;
}

function buildQuizSvg(sp) {
  const W = 680, H = 256;
  const kind = (sp.get('k') || 'TRIVIA').toUpperCase().slice(0, 20);
  const q = (sp.get('q') || 'Solve quickly!').slice(0, 150);
  const sec = clamp(Number(sp.get('sec') || 10), 5, 60);
  const rew = Number(sp.get('rew') || 180);
  const sub = (sp.get('sub') || '').slice(0, 48);
  const isUnsc = kind.includes('UNSCRAMBLE');
  const isMath = kind.includes('MATH');
  const accent = isMath ? '#38bdf8' : isUnsc ? '#c084fc' : '#ffb703';

  const lines = wrapLines(q, isMath || isUnsc ? 28 : 42, 3);
  const fontSize = (isMath || isUnsc) ? 34 : (lines.length === 1 ? 23 : lines.length === 2 ? 20 : 18);
  const startY = lines.length === 1 ? 142 : lines.length === 2 ? 124 : 112;
  const lineGap = (isMath || isUnsc) ? 40 : 28;
  const textEls = lines.map((ln, i) =>
    `<text x="${W / 2}" y="${startY + i * lineGap}" text-anchor="middle" fill="#fff8eb" font-size="${fontSize}" font-weight="800" data-shadow="1">${esc(ln)}</text>`
  ).join('');

  return foilDarkFrame(W, H, `${kind}  |  ${sec}S TIMER`, accent, `
    <rect x="28" y="64" width="${W - 56}" height="132" rx="16" fill="#17110b" stroke="${accent}" stroke-opacity="0.55" stroke-width="1.8"/>
    ${textEls}
    ${sub ? `<text x="${W / 2}" y="182" text-anchor="middle" fill="#c8b39a" font-size="13" font-weight="700">${esc(sub)}</text>` : ''}
    <text x="32" y="232" fill="${accent}" font-size="15" font-weight="800">REWARD: +${num(rew)} CHEESE CHIPS</text>
    <text x="${W - 32}" y="232" text-anchor="end" fill="#fda4af" font-size="13.5" font-weight="800">ANSWER WITHIN ${sec} SECONDS</text>
  `, 2, 8);
}

// ===== 15. INTERACTIVE TAP-TO-UPGRADE CRATE CARD =====
function buildCrateSvg(sp) {
  const W = 660, H = 258;
  const stage = clamp(Number(sp.get('st') || 0), 0, 4);
  const done = sp.get('done') === '1';
  const res = (sp.get('res') || '').slice(0, 40);
  const hops = Number(sp.get('hops') || 0);
  const stages = [
    { name: 'WOODEN CRATE', col: '#b45309', min: 'UNCOMMON+' },
    { name: 'BRONZE CRATE', col: '#d97706', min: 'UNCOMMON+' },
    { name: 'SILVER CRATE', col: '#94a3b8', min: 'RARE+' },
    { name: 'GOLD CRATE', col: '#ffb703', min: 'EPIC+' },
    { name: 'GOLDEN HAMSTER', col: '#f43f5e', min: 'MYTHIC+' },
  ];
  const cur = stages[stage];
  const pills = stages.map((s, i) => {
    const bx = 30 + i * 122;
    const on = i <= stage;
    const isNow = i === stage;
    return `<rect x="${bx}" y="66" width="114" height="30" rx="10" fill="${isNow ? cur.col : on ? '#2b1f12' : '#140e09'}" stroke="${on ? s.col : '#3a2b1d'}" stroke-width="${isNow ? 2.4 : 1.3}"/>
      <text x="${bx + 57}" y="86" text-anchor="middle" fill="${isNow ? '#140e09' : on ? '#ffe066' : '#6e5b47'}" font-size="10.5" font-weight="800">${s.name.split(' ')[0]}</text>`;
  }).join('');

  return foilDarkFrame(W, H, done ? 'CRATE OPENED!' : 'TAP TO UPGRADE CRATE', cur.col, `
    ${pills}
    <g transform="translate(106,162)">
      <ellipse cx="0" cy="40" rx="44" ry="8" fill="#000000" opacity="0.38"/>
      <rect x="-44" y="-34" width="88" height="68" rx="14" fill="#21170e" stroke="${cur.col}" stroke-width="3.2"/>
      ${done ? crown3D(0, 0, 0.95) : cheese3D(0, 2, 0.92)}
    </g>
    <text x="182" y="142" fill="#c8b39a" font-size="13" font-weight="800">${done ? `FINAL TIER: ${cur.name} (${hops} UPGRADES)` : `CURRENT TIER: ${cur.name} (FLOOR: ${cur.min})`}</text>
    <text x="182" y="180" fill="${done ? '#34d399' : '#ffe066'}" font-size="24" font-weight="800" data-shadow="1">${esc(done ? (res || 'LOOT UNLOCKED!') : 'TAP BELOW TO ROLL UPGRADE!')}</text>
    <text x="182" y="212" fill="#c8b39a" font-size="13.5" font-weight="700">${done ? 'ADDED TO YOUR ZOO / WALLET' : 'EACH TAP EITHER UPGRADES TIER OR BURSTS OPEN'}</text>
  `, stage + 1, 8);
}

// ===== 16. /WRAPPED 12-MONTH RAT PASS BAR CHART =====
function buildWrappedXpSvg(sp) {
  const W = 660, H = 264;
  const months = (sp.get('m') || '0,0,0,0,0,0,0,0,0,0,0,0').split(',').slice(0, 12).map((v) => Math.max(0, Number(v) || 0));
  while (months.length < 12) months.push(0);
  const tot = Number(sp.get('tot') || 0);
  const lvl = Number(sp.get('lvl') || 0);
  const best = (sp.get('best') || 'December').slice(0, 14);
  const labels = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  const maxV = Math.max(100, ...months);

  const bars = months.map((val, i) => {
    const bx = 42 + i * 49;
    const bh = val > 0 ? Math.max(10, Math.round((val / maxV) * 102)) : 4;
    const by = 204 - bh;
    const isPeak = val > 0 && val === Math.max(...months);
    return `
      <rect x="${bx}" y="${by}" width="32" height="${bh}" rx="6" fill="${isPeak ? 'url(#gGold)' : val > 0 ? '#926630' : '#2a2016'}"/>
      <text x="${bx + 16}" y="226" text-anchor="middle" fill="${isPeak ? '#ffe066' : '#c8b39a'}" font-size="12" font-weight="800">${labels[i]}</text>
    `;
  }).join('');

  return foilDarkFrame(W, H, 'WRAPPED  |  THE RAT PASS', '#34d399', `
    <text x="34" y="76" fill="#fff8eb" font-size="22" font-weight="800" data-shadow="1">${num(tot)} XP GAINED  |  LEVEL ${lvl}</text>
    <text x="${W - 34}" y="76" text-anchor="end" fill="#ffe066" font-size="13.5" font-weight="800">BEST: ${esc(best.toUpperCase())}</text>
    <line x1="32" y1="205" x2="${W - 32}" y2="205" stroke="#4a3623" stroke-width="1.5"/>
    ${bars}
  `, 2, 8);
}

// ===== 17. /RANKINGS MULTI-TAB FOIL CARD (Richest / Rodents / Fastest / Squads) =====
function buildRankingsGifFrames(data) {
  const W = 760;
  const tab = data.tab || 'chips';
  const rowsAll = data.rows || [];
  const targetUid = data.uid || '';
  const top7 = rowsAll.slice(0, 7);
  const selectedIdx = targetUid ? rowsAll.findIndex((r) => String(r.id) === String(targetUid)) : -1;
  const showPinnedFooter = selectedIdx >= 7;
  const H = 140 + Math.max(1, top7.length) * 56 + (showPinnedFooter ? 74 : 0);

  const metaMap = {
    chips: { title: 'BURROW RANKINGS  |  RICHEST', sub: 'WALLET + VAULT', accent: '#ffb703' },
    rodents: { title: 'BURROW RANKINGS  |  MOST RODENTS', sub: 'TOTAL CAUGHT', accent: '#38bdf8' },
    fastest: { title: 'BURROW RANKINGS  |  FASTEST REFLEX', sub: 'BEST CATCH TIME', accent: '#34d399' },
    squads: { title: 'BURROW RANKINGS  |  TOP SQUADS', sub: '3-RODENT POWER', accent: '#c084fc' },
  };
  const meta = metaMap[tab] || metaMap.chips;

  const frames = [];
  for (let f = 0; f < 8; f++) {
    const crownBob = Math.sin((f / 8) * Math.PI * 2) * 3;
    const rows = top7.map((r, i) => {
      const y = 78 + i * 56;
      const isSelected = targetUid && String(r.id) === String(targetUid);
      const rankCol = i === 0 ? '#ffe066' : i === 1 ? '#e2e8f0' : i === 2 ? '#fb923c' : '#c8b39a';
      const rowFill = isSelected ? '#2e2112' : i === 0 ? '#271b0d' : '#17110b';
      const rowStroke = isSelected ? '#38bdf8' : i === 0 ? 'url(#gGold)' : '#3d2d1f';
      const tagStr = r.tag ? `  [${r.tag}]` : '';
      return `
        <rect x="26" y="${y}" width="${W - 52}" height="48" rx="13" fill="${rowFill}" stroke="${rowStroke}" stroke-width="${isSelected || i === 0 ? 2.2 : 1.3}"/>
        ${i === 0 ? crown3D(58, y + 24 + crownBob, 0.56) : `<text x="58" y="${y + 30}" text-anchor="middle" fill="${rankCol}" font-size="16" font-weight="800">#${i + 1}</text>`}
        <text x="96" y="${y + 30}" fill="#fff8eb" font-size="16" font-weight="800">${esc(clipChars(r.name, 19))}${esc(tagStr)}</text>
        <text x="${W - 42}" y="${y + 30}" text-anchor="end" fill="${meta.accent}" font-size="16.5" font-weight="800">${esc(r.valText)}</text>
      `;
    }).join('');

    let pinnedBlock = '';
    if (showPinnedFooter) {
      const sel = rowsAll[selectedIdx];
      const py = 78 + top7.length * 56 + 14;
      pinnedBlock = `
        <line x1="26" y1="${py - 8}" x2="${W - 26}" y2="${py - 8}" stroke="${meta.accent}" stroke-opacity="0.35" stroke-dasharray="5 5"/>
        <rect x="26" y="${py}" width="${W - 52}" height="48" rx="13" fill="#2b2013" stroke="#38bdf8" stroke-width="2.2"/>
        <text x="58" y="${py + 30}" text-anchor="middle" fill="#38bdf8" font-size="16" font-weight="800">#${selectedIdx + 1}</text>
        <text x="96" y="${py + 30}" fill="#fff8eb" font-size="16" font-weight="800">${esc(clipChars(sel.name, 18))}  [RANK #${selectedIdx + 1} OF ${rowsAll.length}]</text>
        <text x="${W - 42}" y="${py + 30}" text-anchor="end" fill="${meta.accent}" font-size="16.5" font-weight="800">${esc(sel.valText)}</text>
      `;
    }

    frames.push({
      delay: 145,
      svg: foilDarkFrame(W, H, meta.title, meta.accent, `
        <text x="${W - 58}" y="35" text-anchor="end" fill="#c8b39a" font-size="12" font-weight="800">${meta.sub}</text>
        ${rows || '<text x="36" y="130" fill="#c8b39a" font-size="16" font-weight="700">NO ENTRIES YET</text>'}
        ${pinnedBlock}
      `, f, 8),
    });
  }
  return { frames, W, H, repeat: 0 };
}

// ===== PERMANENT COMMUNITY PHOTO SERVER (?sub=<id>) =====
async function serveSubmittedPhoto(subId) {
  if (!subId) return new Response('not found', { status: 404 });
  try {
    const rows = await sb(`rodent_submissions?id=eq.${encodeURIComponent(subId)}&select=image_b64,mime_type,status`);
    const row = rows && rows[0];
    if (!row || !row.image_b64) return new Response('not found', { status: 404 });
    const buf = Buffer.from(row.image_b64, 'base64');
    return new Response(buf, {
      status: 200,
      headers: {
        'Content-Type': row.mime_type || 'image/jpeg',
        'Cache-Control': 'public, max-age=86400, immutable',
      },
    });
  } catch {
    return new Response('error', { status: 500 });
  }
}

// ===== CLEAN REAL-PHOTO FX ENGINE (No floating hats/crowns or 4-point stars!) =====
async function renderPhotoFx(sp) {
  const W = 720, H = 480;
  const src = (sp.get('src') || '').trim();
  const fx = (sp.get('fx') || 'golden').toLowerCase();
  const name = (sp.get('name') || 'Wild Rodent').slice(0, 26);
  const tier = (sp.get('tier') || 'rare').toUpperCase();

  if (!src || !/^https?:\/\//i.test(src)) {
    return renderPng(buildRodentFallbackSvg(sp));
  }

  try {
    const [sharpMod, fonts, imgRes] = await Promise.all([
      import('sharp'),
      loadFonts(),
      fetch(src, {
        headers: { 'User-Agent': 'EutychusJrDiscordBot/3.0 (https://mikefanonly.github.io/mikes-fanclub/)' },
        signal: AbortSignal.timeout(4000),
      }),
    ]);
    if (!imgRes.ok) return renderPng(buildRodentFallbackSvg(sp));
    const rawIn = Buffer.from(await imgRes.arrayBuffer());
    const sharp = sharpMod.default || sharpMod;

    let base = sharp(rawIn).resize(W, H, { fit: 'cover', position: 'attention' });

    if (fx === 'glitch') {
      // Pixel-level RGB chromatic aberration + horizontal glitch slices + CRT scanlines
      const { data } = await base.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const out = Buffer.from(data);
      const shift = 11;
      const slices = [
        { y0: 54, y1: 86, dx: 24 },
        { y0: 170, y1: 192, dx: -28 },
        { y0: 300, y1: 326, dx: 20 },
        { y0: 410, y1: 428, dx: -18 },
      ];
      for (let y = 0; y < H; y++) {
        let sliceDx = 0;
        for (const sl of slices) if (y >= sl.y0 && y < sl.y1) { sliceDx = sl.dx; break; }
        const scanDark = (y % 4 === 0) ? 0.78 : 1.0;
        for (let x = 0; x < W; x++) {
          const sx = clamp(x + sliceDx, 0, W - 1);
          const rx = clamp(sx + shift, 0, W - 1);
          const bx = clamp(sx - shift, 0, W - 1);
          const dst = (y * W + x) * 4;
          out[dst] = Math.round(data[(y * W + rx) * 4] * scanDark);
          out[dst + 1] = Math.round(data[(y * W + sx) * 4 + 1] * scanDark);
          out[dst + 2] = Math.round(data[(y * W + bx) * 4 + 2] * scanDark);
          out[dst + 3] = 255;
        }
      }
      base = sharp(out, { raw: { width: W, height: H, channels: 4 } });
    } else if (fx === 'detective') {
      base = base.modulate({ saturation: 0.35, brightness: 0.92 }).tint({ r: 224, g: 196, b: 152 });
    } else if (fx === 'shadow') {
      base = base.modulate({ saturation: 0.45, brightness: 0.72 }).linear(1.22, -16);
    } else if (fx === 'wizard') {
      base = base.modulate({ saturation: 1.15, brightness: 0.90 }).tint({ r: 215, g: 195, b: 255 });
    } else {
      base = base.modulate({ saturation: 1.16, brightness: 1.03 });
    }

    const borderMap = {
      glitch: '#06b6d4',
      king: '#ffb703',
      wizard: '#a855f7',
      detective: '#d97706',
      shadow: '#9333ea',
      golden: '#ffb703',
    };
    const borderCol = borderMap[fx] || '#ffb703';
    const vigColor = fx === 'wizard' ? '#1e1038' : fx === 'shadow' ? '#09040f' : '#140c06';

    let extraLayer = '';
    if (fx === 'glitch') {
      extraLayer = `
        <rect x="0" y="64" width="210" height="5" fill="#06b6d4" opacity="0.62"/>
        <rect x="490" y="182" width="230" height="4" fill="#f43f5e" opacity="0.62"/>
        <rect x="20" y="18" width="166" height="28" rx="8" fill="#090d16" fill-opacity="0.86" stroke="#06b6d4" stroke-width="2"/>
        <text x="34" y="37" fill="#22d3ee" font-size="13" font-weight="800" letter-spacing="1.2">SIGNAL CORRUPT</text>
      `;
    } else if (fx === 'detective') {
      extraLayer = `
        <rect x="20" y="18" width="154" height="28" rx="8" fill="#171009" fill-opacity="0.86" stroke="#d97706" stroke-width="1.8"/>
        <text x="34" y="37" fill="#fde68a" font-size="12.5" font-weight="800" letter-spacing="1.1">CASE FILE #007</text>
      `;
    }

    const overlaySvg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        ${SHARED_DEFS}
        <radialGradient id="fxVig" cx="50%" cy="50%" r="68%">
          <stop offset="56%" stop-color="#000000" stop-opacity="0"/>
          <stop offset="100%" stop-color="${vigColor}" stop-opacity="0.66"/>
        </radialGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#fxVig)"/>
      ${extraLayer}
      <rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="18" fill="none" stroke="${borderCol}" stroke-width="5"/>
      <rect x="18" y="${H - 46}" width="${Math.min(360, name.length * 10 + 104)}" height="30" rx="10" fill="#120d09" fill-opacity="0.84" stroke="${borderCol}" stroke-width="1.5"/>
      <text x="32" y="${H - 26}" fill="#ffe066" font-size="13.5" font-weight="800">${esc(name.toUpperCase())}  |  ${esc(tier)}</text>
    </svg>`;

    const overlayPng = await sharp(Buffer.from(applyTypography(overlaySvg, fonts))).png().toBuffer();
    const finalPng = await base.composite([{ input: overlayPng, top: 0, left: 0 }]).png({ compressionLevel: 7 }).toBuffer();

    return new Response(finalPng, {
      status: 200,
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' },
    });
  } catch {
    return renderPng(buildRodentFallbackSvg(sp));
  }
}


// ===== 18. COMMUNITY FOIL BANNERS (Giveaways, Events, Contest Podium, Festival Stamps) =====
async function resolveStoredCommunityArtwork(ref) {
  const match = String(ref || '').match(/^discord-attachment:\/\/(\d{15,22})\/(\d{15,22})\/(\d{15,22})$/);
  if (!match || !JR_BOT_TOKEN) return null;
  const [, channelId, messageId, attachmentId] = match;
  const channelRes = await fetch(`https://discord.com/api/v10/channels/${channelId}`, {
    headers: { Authorization: `Bot ${JR_BOT_TOKEN}` }, signal: AbortSignal.timeout(5000),
  });
  if (!channelRes.ok) return null;
  const channel = await channelRes.json();
  if (channel.name !== 'eutychus-jr-storage' || channel.type !== 0) return null;
  const messageRes = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages/${messageId}`, {
    headers: { Authorization: `Bot ${JR_BOT_TOKEN}` }, signal: AbortSignal.timeout(7000),
  });
  if (!messageRes.ok) return null;
  const message = await messageRes.json();
  const attachment = (message.attachments || []).find((item) => item.id === attachmentId);
  if (!attachment?.url || Number(attachment.size || 0) > 8_000_000) return null;
  const url = new URL(attachment.url);
  if (!['cdn.discordapp.com', 'media.discordapp.net'].includes(url.hostname)) return null;
  const imageRes = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!imageRes.ok) return null;
  const mime = (imageRes.headers.get('content-type') || attachment.content_type || '').split(';')[0].trim().toLowerCase();
  if (!mime.startsWith('image/')) return null;
  return { buf: Buffer.from(await imageRes.arrayBuffer()), mime };
}

async function renderCachedPng(svgOrBuilder, artworkRef = '') {
  const artwork = artworkRef ? await resolveStoredCommunityArtwork(artworkRef).catch(() => null) : null;
  const svg = typeof svgOrBuilder === 'function' ? svgOrBuilder(Boolean(artwork)) : svgOrBuilder;
  try {
    const [sharpMod, fonts] = await Promise.all([import('sharp'), loadFonts()]);
    const sharp = sharpMod.default || sharpMod;
    let png = await sharp(Buffer.from(applyTypography(svg, fonts))).png({ compressionLevel: 8 }).toBuffer();
    if (artwork?.buf) {
      const panelWidth = 588;
      const panelHeight = 180;
      const panel = await sharp(artwork.buf).rotate().resize(panelWidth, panelHeight, { fit: 'cover', position: 'attention' }).png().toBuffer();
      const maskSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${panelWidth}" height="${panelHeight}"><rect x="0.5" y="0.5" width="587" height="179" rx="20" fill="white" stroke="white" stroke-width="1"/></svg>`);
      const roundedPanel = await sharp(panel).ensureAlpha().composite([{ input: maskSvg, blend: 'dest-in' }]).png().toBuffer();
      png = await sharp(png).composite([{ input: roundedPanel, left: 86, top: 132 }]).png().toBuffer();
    }
    return new Response(png, { status: 200, headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } });
  } catch {
    return new Response(svg, { status: 200, headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=300' } });
  }
}

async function renderStoredCommunityArtwork(artworkRef) {
  try {
    const artwork = await resolveStoredCommunityArtwork(artworkRef);
    if (!artwork?.buf) return new Response('Artwork unavailable', { status: 404 });
    if (artwork.mime === 'image/gif') {
      return new Response(artwork.buf, { status: 200, headers: { 'Content-Type': 'image/gif', 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } });
    }
    const sharpMod = await import('sharp');
    const sharp = sharpMod.default || sharpMod;
    const png = await sharp(artwork.buf).rotate().resize(1200, 1200, { fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    return new Response(png, { status: 200, headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } });
  } catch {
    return new Response('Artwork unavailable', { status: 404 });
  }
}

function safeHex(raw, fallback = '#ffb703') {
  const s = String(raw || '').trim().replace(/^#/, '');
  return /^[0-9a-f]{6}$/i.test(s) ? `#${s}` : fallback;
}

function wrapPosterText(raw, maxChars, maxLines = 2) {
  const clean = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  if (clean.length <= maxChars || maxLines <= 1) return [clean.slice(0, maxChars)];
  const words = clean.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w.length > maxChars ? w.slice(0, maxChars) : w;
    } else if ((cur.length + 1 + w.length) <= maxChars) {
      cur += ' ' + w;
    } else {
      lines.push(cur);
      if (lines.length >= maxLines - 1) {
        const rest = clean.slice(lines.join(' ').length).trim();
        lines.push(rest.length > maxChars ? rest.slice(0, maxChars - 1) + '.' : rest);
        return lines;
      }
      cur = w.length > maxChars ? w.slice(0, maxChars) : w;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines);
}

function renderSvgLines(lines, { x = 380, y, lineGap, fill, size, weight = 800, ls = 0 }) {
  const arr = (lines || []).filter(Boolean);
  if (!arr.length) return '';
  const startY = arr.length === 1 ? y : y - Math.round(((arr.length - 1) * lineGap) / 2);
  const lsAttr = ls > 0 ? ` letter-spacing="${ls}"` : '';
  return arr.map((ln, idx) => (
    `<text x="${x}" y="${startY + idx * lineGap}" text-anchor="middle" fill="${fill}" font-family="Outfit,Arial,sans-serif" font-size="${size}" font-weight="${weight}"${lsAttr}>${esc(ln)}</text>`
  )).join('');
}

function buildGiveawayBannerSvg(sp, hasArt = false) {
  const W = 760, H = 760;
  const titleRaw = (sp.get('t') || 'GIVEAWAY').slice(0, 44).toUpperCase();
  const prizeRaw = (sp.get('r') || 'PRIZE TBA').slice(0, 56);
  const descRaw = (sp.get('d') || 'A little something for the community').slice(0, 74);
  const titleY = hasArt ? 366 : 262;
  const descY = hasArt ? 420 : 326;
  const prizeY = hasArt ? 454 : 368;
  const footerY = hasArt ? 610 : 540;
  const winners = Math.max(0, Number(sp.get('w') || 1));
  const status = (sp.get('st') || 'live').toLowerCase();
  const mystery = sp.get('m') === '1' && status === 'live';
  const accent = status === 'ended' ? '#0f9f6e' : status === 'cancelled' ? '#d9485f' : safeHex(sp.get('c'), '#ffb703');
  const tag = status === 'ended' ? 'GIVEAWAY COMPLETE' : status === 'cancelled' ? 'GIVEAWAY CANCELLED' : mystery ? 'MYSTERY GIVEAWAY' : 'COMMUNITY GIVEAWAY';
  const shownPrize = mystery ? 'THE PRIZE IS A SURPRISE' : prizeRaw.toUpperCase();
  const winnerLabel = status === 'ended' ? `${winners} WINNER${winners === 1 ? '' : 'S'} DRAWN` : `${winners} WINNER SLOT${winners === 1 ? '' : 'S'}`;

  const titleLines = titleRaw.length > 24 ? wrapPosterText(titleRaw, 22, 2) : [titleRaw];
  const titleSize = titleLines.length > 1 ? 30 : titleRaw.length > 18 ? 36 : 46;
  const descLines = descRaw.length > 44 ? wrapPosterText(descRaw, 42, 2) : [descRaw];
  const descSize = descLines.length > 1 ? 15.5 : 18;
  const prizeLines = shownPrize.length > 28 ? wrapPosterText(shownPrize, 28, 2) : [shownPrize];
  const prizeSize = prizeLines.length > 1 ? 19 : shownPrize.length > 22 ? 22 : 26;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff4c7"/><stop offset=".48" stop-color="#ffd68a"/><stop offset="1" stop-color="#ff9f6e"/></linearGradient>
      <linearGradient id="panel" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fffdf4"/><stop offset="1" stop-color="#fff0d4"/></linearGradient>
      <filter id="shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="9" stdDeviation="12" flood-color="#7c3218" flood-opacity=".22"/></filter>
    </defs>
    <rect width="760" height="760" rx="34" fill="url(#bg)"/>
    <circle cx="700" cy="70" r="120" fill="#fff" opacity=".18"/><circle cx="48" cy="550" r="145" fill="#fff" opacity=".15"/>
    <path d="M0 425 Q180 350 360 430 T760 405 V760 H0Z" fill="#f97355" opacity=".14"/>
    <rect x="34" y="34" width="692" height="692" rx="28" fill="url(#panel)" stroke="#fff" stroke-width="5" filter="url(#shadow)"/>
    <rect x="58" y="58" width="644" height="54" rx="27" fill="${accent}"/>
    <text x="380" y="93" text-anchor="middle" fill="#fff" font-family="Outfit,Arial,sans-serif" font-size="21" font-weight="800" letter-spacing="2.5">${esc(tag)}</text>
    ${renderSvgLines(titleLines, { x: 380, y: titleY, lineGap: 36, fill: '#35251d', size: titleSize, weight: 900 })}
    ${renderSvgLines(descLines, { x: 380, y: descY, lineGap: 21, fill: '#73523e', size: descSize, weight: 600 })}
    <rect x="86" y="${prizeY}" width="588" height="132" rx="22" fill="#fff" stroke="${accent}" stroke-width="3"/>
    <text x="380" y="${prizeY + 38}" text-anchor="middle" fill="#96745b" font-family="Outfit,Arial,sans-serif" font-size="16" font-weight="800" letter-spacing="3">${mystery ? 'MYSTERY REWARD' : 'THE PRIZE'}</text>
    ${renderSvgLines(prizeLines, { x: 380, y: prizeY + 90, lineGap: 25, fill: '#332318', size: prizeSize, weight: 900 })}
    <rect x="86" y="${footerY}" width="588" height="68" rx="16" fill="#fff0d4"/>
    <text x="380" y="${footerY + 26}" text-anchor="middle" fill="#a06b43" font-family="Outfit,Arial,sans-serif" font-size="13" font-weight="800" letter-spacing="1.5">${esc(winnerLabel)}</text>
    <text x="380" y="${footerY + 54}" text-anchor="middle" fill="#35251d" font-family="Outfit,Arial,sans-serif" font-size="20" font-weight="900">${status === 'ended' ? 'RESULTS POSTED' : status === 'cancelled' ? 'CLOSED' : 'ENTER BELOW'}</text>
  </svg>`;
}

function buildEventBannerSvg(sp, hasArt = false) {
  const W = 760, H = 760;
  const mode = (sp.get('m') || 'contest').toLowerCase();
  const titleRaw = (sp.get('t') || 'SERVER EVENT').slice(0, 44).toUpperCase();
  const sub = (sp.get('s') || '').slice(0, 90);
  const titleY = hasArt ? 366 : 262;
  const detailY = hasArt ? 422 : 328;
  const infoY = hasArt ? 462 : 374;
  const promptY = hasArt ? 604 : 532;
  const phase = (sp.get('ph') || 'open').toUpperCase().slice(0, 24);
  const accent = safeHex(sp.get('c'), mode === 'live' ? '#38bdf8' : mode === 'festival' ? '#f59e0b' : '#a78bfa');
  const tag = mode === 'festival' ? `FESTIVAL  |  ${phase}` : mode === 'live' ? `LIVE EVENT  |  ${phase}` : `COMMUNITY CONTEST  |  ${phase}`;
  const detailRaw = (mode === 'live' ? (sp.get('loc') || 'DISCORD SERVER') : mode === 'festival' ? (sp.get('g') || 'COLLECT FESTIVAL STAMPS') : (sub || 'SUBMIT YOUR ENTRY TO COMPETE')).slice(0, 74);
  const boxTextRaw = (mode === 'contest' ? (sp.get('pr') || 'COMMUNITY ENTRIES WELCOME') : detailRaw).slice(0, 56).toUpperCase();
  const prompt = mode === 'live' ? 'CHOOSE YOUR RSVP BELOW' : mode === 'festival' ? 'JOIN IN  |  COLLECT STAMPS  |  HAVE FUN' : (phase.includes('VOTING') ? 'VOTE FOR YOUR FAVOURITES BELOW' : 'SUBMIT YOUR ENTRY BELOW');

  const titleLines = titleRaw.length > 24 ? wrapPosterText(titleRaw, 22, 2) : [titleRaw];
  const titleSize = titleLines.length > 1 ? 30 : titleRaw.length > 18 ? 36 : 46;
  const detailLines = detailRaw.length > 42 ? wrapPosterText(detailRaw, 40, 2) : [detailRaw];
  const detailSize = detailLines.length > 1 ? 16 : detailRaw.length > 30 ? 18 : 21;
  const boxLines = boxTextRaw.length > 28 ? wrapPosterText(boxTextRaw, 28, 2) : [boxTextRaw];
  const boxSize = boxLines.length > 1 ? 18 : boxTextRaw.length > 22 ? 20 : 22;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff5d8"/><stop offset=".52" stop-color="#ffe0a3"/><stop offset="1" stop-color="#ffc2a1"/></linearGradient><linearGradient id="panel" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fffefa"/><stop offset="1" stop-color="#fff0d8"/></linearGradient><filter id="shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="9" stdDeviation="12" flood-color="#713b21" flood-opacity=".2"/></filter></defs>
    <rect width="760" height="760" rx="34" fill="url(#bg)"/><circle cx="690" cy="80" r="130" fill="#fff" opacity=".2"/><circle cx="60" cy="540" r="150" fill="#fff" opacity=".17"/>
    <rect x="34" y="34" width="692" height="692" rx="28" fill="url(#panel)" stroke="#fff" stroke-width="5" filter="url(#shadow)"/>
    <rect x="58" y="58" width="644" height="54" rx="27" fill="${accent}"/>
    <text x="380" y="93" text-anchor="middle" fill="#fff" font-family="Outfit,Arial,sans-serif" font-size="20" font-weight="900" letter-spacing="2">${esc(tag)}</text>
    ${renderSvgLines(titleLines, { x: 380, y: titleY, lineGap: 36, fill: '#33251d', size: titleSize, weight: 900 })}
    ${renderSvgLines(detailLines, { x: 380, y: detailY, lineGap: 22, fill: '#73523e', size: detailSize, weight: 700 })}
    <rect x="86" y="${infoY}" width="588" height="114" rx="22" fill="#fff" stroke="${accent}" stroke-width="3"/>
    <text x="380" y="${infoY + 36}" text-anchor="middle" fill="#98745b" font-family="Outfit,Arial,sans-serif" font-size="15" font-weight="800" letter-spacing="2">${mode === 'contest' ? 'CONTEST DETAILS' : mode === 'festival' ? 'FESTIVAL GOAL' : 'EVENT LOCATION'}</text>
    ${renderSvgLines(boxLines, { x: 380, y: infoY + 80, lineGap: 24, fill: '#33251d', size: boxSize, weight: 900 })}
    <rect x="110" y="${promptY}" width="540" height="54" rx="27" fill="${accent}"/>
    <text x="380" y="${promptY + 35}" text-anchor="middle" fill="#fff" font-family="Outfit,Arial,sans-serif" font-size="17" font-weight="900" letter-spacing="1">${esc(prompt)}</text>
  </svg>`;
}
function buildPodiumSvg(sp) {
  const W = 700, H = 310;
  const title = (sp.get('t') || 'CONTEST RESULTS').slice(0, 32);
  const parseSlot = (raw) => {
    const [nm = '', sc = ''] = String(raw || '').split('|');
    return { name: clipChars(nm, 15), score: clipChars(sc, 14) };
  };
  const p1 = parseSlot(sp.get('p1'));
  const p2 = parseSlot(sp.get('p2'));
  const p3 = parseSlot(sp.get('p3'));

  const drawStep = (x, y, w, h, rank, col, slot, hasCrown) => `
    ${hasCrown ? crown3D(x + w / 2, y - 52, 0.95) : ''}
    <text x="${x + w / 2}" y="${y - 24}" text-anchor="middle" fill="#fff8eb" font-size="16" font-weight="800" data-shadow="1">${esc(slot.name || '-')}</text>
    <text x="${x + w / 2}" y="${y - 7}" text-anchor="middle" fill="${col}" font-size="12" font-weight="800">${esc(slot.score)}</text>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#17110b" stroke="${col}" stroke-width="2.8"/>
    <rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="10" rx="5" fill="${col}" opacity="0.28"/>
    <text x="${x + w / 2}" y="${y + h / 2 + 12}" text-anchor="middle" fill="${col}" font-size="30" font-weight="800">${rank}</text>
  `;

  return foilDarkFrame(W, H, `PODIUM  |  ${title.toUpperCase()}`, '#ffb703', `
    ${drawStep(46, 178, 186, 102, '2ND', '#e2e8f0', p2, false)}
    ${drawStep(257, 140, 186, 140, '1ST', '#ffe066', p1, true)}
    ${drawStep(468, 198, 186, 82, '3RD', '#fb923c', p3, false)}
  `, 2, 8);
}

function buildStampCardSvg(sp) {
  const W = 680, H = 264;
  const title = (sp.get('t') || 'FESTIVAL PASS').slice(0, 28);
  const uname = clipChars(sp.get('u') || 'MEMBER', 18);
  const count = Math.max(0, Number(sp.get('c') || 0));
  const needed = Math.max(1, Math.min(10, Number(sp.get('n') || 3)));
  const done = count >= needed;
  const accent = done ? '#15803d' : '#d97706';

  const slots = Math.min(needed, 6);
  const gap = Math.min(92, Math.floor(580 / Math.max(1, slots)));
  const startX = Math.round((W - (slots - 1) * gap) / 2);
  const seals = Array.from({ length: slots }, (_, i) => {
    const cx = startX + i * gap;
    const got = i < count;
    return `
      <circle cx="${cx}" cy="112" r="30" fill="${got ? '#fffcf5' : '#efdcb6'}" stroke="${got ? '#d97706' : '#bfa06b'}" stroke-width="${got ? 3.2 : 2}" ${got ? '' : 'stroke-dasharray="5 4"'}/>
      ${got ? cheese3D(cx, 113, 0.78) : `<text x="${cx}" y="119" text-anchor="middle" fill="#8a6b43" font-size="18" font-weight="800">${i + 1}</text>`}
    `;
  }).join('');

  return foilBrightFrame(W, H, `${title.toUpperCase()}  |  ${uname.toUpperCase()}`, accent, `
    ${seals}
    <text x="36" y="176" fill="#1a1006" font-size="15.5" font-weight="800">STAMP PROGRESS (${count} / ${needed})${done ? '  -  COMPLETE!' : ''}</text>
    ${mouseProgressBar(36, 192, 552, count / needed, 2)}
  `, 2, 8);
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const anim = (searchParams.get('anim') || '').toLowerCase();
  const subId = (searchParams.get('sub') || '').trim();
  // Only serve community submitted photos when NOT rendering an animation (prevents collision with &sub= subtitle on work/burrow/crime/rob/heist/safecrack!)
  if (!anim && subId && /^[a-f0-9]{6,16}$/i.test(subId)) return serveSubmittedPhoto(subId);

  if (anim === 'fx') return renderPhotoFx(searchParams);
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
  if (anim === 'kazoo') { const g = buildKazooFrames(searchParams); return renderGif(g.frames, g.W, g.H, { repeat: g.repeat }); }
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
  if (anim === 'quiz') return renderPng(buildQuizSvg(searchParams));
  if (anim === 'crate') return renderPng(buildCrateSvg(searchParams));
  if (anim === 'wrappedxp') return renderPng(buildWrappedXpSvg(searchParams));
  if (anim === 'communityart') return renderStoredCommunityArtwork(searchParams.get('art') || '');
  if (anim === 'gwcard') return renderCachedPng((hasArt) => buildGiveawayBannerSvg(searchParams, hasArt), searchParams.get('art') || '');
  if (anim === 'evcard') return renderCachedPng((hasArt) => buildEventBannerSvg(searchParams, hasArt), searchParams.get('art') || '');
  if (anim === 'podium') return renderCachedPng(buildPodiumSvg(searchParams));
  if (anim === 'stamps') return renderCachedPng(buildStampCardSvg(searchParams));

  const rawView = (searchParams.get('view') || 'wallet').toLowerCase();
  const view = ['wallet', 'board', 'market', 'rankings'].includes(rawView) ? rawView : 'wallet';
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
    crown: { holder_id: null, holder_name: null, price: 8000 },
    user: { user_id: uid, wallet: 100, vault: 0, vault_cap: 2500, karma: 0, padlocks: 0, decoy_traps: 0, lucky_crumbs: 0, fake_alibis: 0, word_clean_streak: 0, count_clean_streak: 0, burrow_level: 0, bounty: 0, portfolio: {}, total_catches: 0, top_hat: false, bypass_cooldowns: false, pass_level: 0 },
    leaders: [],
  };

  const crownRows = await sb('economy_meta?key=eq.crown&select=val');
  if (crownRows && crownRows[0] && crownRows[0].val) data.crown = crownRows[0].val;

  if (view === 'board' || view === 'rankings') {
    const tab = (searchParams.get('tab') || 'chips').toLowerCase();
    const safeTab = ['chips', 'rodents', 'fastest', 'squads'].includes(tab) ? tab : 'chips';
    const [users, allSpecies, allOwned] = await Promise.all([
      sb('economy_users?select=user_id,username,wallet,vault,bounty,total_catches,fastest_catch_ms,squad&limit=200'),
      safeTab === 'squads' ? sb('rodent_species?select=id,power') : Promise.resolve([]),
      safeTab === 'squads' ? sb('user_rodents?select=user_id,species_id,count&limit=2000') : Promise.resolve([]),
    ]);
    let rows = [];
    if (safeTab === 'chips') {
      rows = (users || [])
        .map((r) => {
          const total = Number(r.wallet || 0) + Number(r.vault || 0);
          const tags = [];
          if (data.crown.holder_id && data.crown.holder_id === r.user_id) tags.push('CROWN');
          if (Number(r.bounty || 0) > 0) tags.push(`BOUNTY ${num(r.bounty)}`);
          if (uid && String(r.user_id) === String(uid)) tags.push('YOU');
          return { id: r.user_id, name: r.username || 'member', sort: total, valText: `${num(total)} CHEESE CHIPS`, tag: tags.join(' | ') };
        })
        .sort((a, b) => b.sort - a.sort);
    } else if (safeTab === 'rodents') {
      rows = (users || [])
        .filter((r) => Number(r.total_catches || 0) > 0)
        .map((r) => ({
          id: r.user_id,
          name: r.username || 'member',
          sort: Number(r.total_catches || 0),
          valText: `${num(r.total_catches || 0)} CAUGHT`,
          tag: uid && String(r.user_id) === String(uid) ? 'YOU' : '',
        }))
        .sort((a, b) => b.sort - a.sort);
    } else if (safeTab === 'fastest') {
      rows = (users || [])
        .filter((r) => r.fastest_catch_ms !== null && r.fastest_catch_ms !== undefined && Number(r.fastest_catch_ms) > 0)
        .map((r) => {
          const ms = Number(r.fastest_catch_ms);
          return {
            id: r.user_id,
            name: r.username || 'member',
            sort: ms,
            valText: ms < 60000 ? `${(ms / 1000).toFixed(2)}S` : `${Math.floor(ms / 60000)}M ${Math.floor((ms % 60000) / 1000)}S`,
            tag: uid && String(r.user_id) === String(uid) ? 'YOU' : '',
          };
        })
        .sort((a, b) => a.sort - b.sort);
    } else {
      const pwrMap = Object.fromEntries((allSpecies || []).map((s) => [s.id, Number(s.power || 10)]));
      const ownedByUser = {};
      for (const o of (allOwned || [])) {
        if (!ownedByUser[o.user_id]) ownedByUser[o.user_id] = {};
        ownedByUser[o.user_id][o.species_id] = Number(o.count || 1);
      }
      const calcPwr = (spId, cnt) => Math.round((pwrMap[spId] || 10) * (1 + Math.min(0.30, Math.max(0, cnt - 1) * 0.05)));
      rows = (users || [])
        .map((r) => {
          const own = ownedByUser[r.user_id] || {};
          let sq = Array.isArray(r.squad) ? r.squad.filter((id) => own[id] > 0).slice(0, 3) : [];
          if (!sq.length) {
            sq = Object.keys(own).sort((a, b) => calcPwr(b, own[b]) - calcPwr(a, own[a])).slice(0, 3);
          }
          const totalPwr = sq.reduce((s, id) => s + calcPwr(id, own[id] || 1), 0);
          return {
            id: r.user_id,
            name: r.username || 'member',
            sort: totalPwr,
            valText: `${num(totalPwr)} PWR`,
            tag: uid && String(r.user_id) === String(uid) ? 'YOU' : '',
          };
        })
        .filter((r) => r.sort > 0)
        .sort((a, b) => b.sort - a.sort);
    }
    const g = buildRankingsGifFrames({ tab: safeTab, rows, uid });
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
