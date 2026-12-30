// Animated Community Poster, Winner Celebration & Podium GIF Engine for Eutychus Jr.
// Built on @napi-rs/canvas + gifenc, matching Mike's Fanclub's Ratbellion Foil & Parchment Journal aesthetics.

import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import * as gifencNS from 'gifenc';
import { writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const { GIFEncoder, quantize, applyPalette } = gifencNS.default?.GIFEncoder ? gifencNS.default : gifencNS;

const SB_URL = (process.env.SUPABASE_URL || '').trim();
const SB_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || '').trim();
const BOT_TOKEN = (process.env.JR_BOT_TOKEN || '').trim();
const SITE_BASE = 'https://mikefanonly.github.io/mikes-fanclub';

const FONT_PATH = '/tmp/poppins-bold.ttf';
const FONT_URLS = [
  'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/poppins/Poppins-Bold.ttf',
  'https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-Bold.ttf',
];

const MASCOTS = {
  mouse: `${SITE_BASE}/emojis/232305-mouse.png`,
  king: `${SITE_BASE}/emojis/ratking29.PNG`,
  dorime: `${SITE_BASE}/emojis/mousedorime.PNG`,
  melon: `${SITE_BASE}/emojis/ratmelon.png`,
  yeehaw: `${SITE_BASE}/emojis/yeehawrat.PNG`,
  cool: `${SITE_BASE}/emojis/rat81.PNG`,
};

const DARK_THEMES = {
  'cheese-cave':   { tag: 'CHEESE CAVE',   stops: ['#2e1e0e', '#140d07', '#42270b'], head: ['#451a03', '#78350f', '#422006'], accent: '#ffb703', tape: 'rgba(255, 183, 3, 0.78)' },
  'midnight-rat':  { tag: 'MIDNIGHT RAT',  stops: ['#0f172a', '#1e1b4b', '#090d16'], head: ['#1e293b', '#312e81', '#1e1b4b'], accent: '#38bdf8', tape: 'rgba(56, 189, 248, 0.75)' },
  'golden-vault':  { tag: 'GOLDEN VAULT',  stops: ['#451a03', '#271204', '#78350f'], head: ['#78350f', '#b45309', '#78350f'], accent: '#ffe066', tape: 'rgba(251, 191, 36, 0.78)' },
  'toxic-cheese':  { tag: 'TOXIC CHEESE',  stops: ['#052e16', '#0a1912', '#064e3b'], head: ['#064e3b', '#047857', '#065f46'], accent: '#34d399', tape: 'rgba(52, 211, 153, 0.75)' },
  'crimson-chaos': { tag: 'CRIMSON CHAOS', stops: ['#450a0a', '#1f0914', '#2e1065'], head: ['#7f1d1d', '#991b1b', '#581c87'], accent: '#f43f5e', tape: 'rgba(244, 63, 94, 0.75)' },
  'royal-dorime':  { tag: 'ROYAL DORIME',  stops: ['#2e1065', '#170b2e', '#422006'], head: ['#4c1d95', '#6b21a8', '#78350f'], accent: '#c084fc', tape: 'rgba(192, 132, 252, 0.75)' },
};

const FESTIVALS = {
  newyear:      { key: 'newyear',      tag: 'NEW YEAR',       stops: ['#0b1126', '#161d3d', '#2c220c'], head: ['#1e293b', '#312e81', '#422006'], accent: '#fde047', tape: 'rgba(56, 189, 248, 0.75)' },
  lunar:        { key: 'lunar',        tag: 'LUNAR NEW YEAR', stops: ['#2b0b0b', '#170707', '#451a03'], head: ['#7f1d1d', '#991b1b', '#78350f'], accent: '#facc15', tape: 'rgba(239, 68, 68, 0.75)' },
  valentine:    { key: 'valentine',    tag: "VALENTINE'S",    stops: ['#2b0e1e', '#170912', '#3b1224'], head: ['#831843', '#9d174d', '#500724'], accent: '#f472b6', tape: 'rgba(244, 114, 182, 0.78)' },
  holi:         { key: 'holi',         tag: 'HOLI',           stops: ['#241033', '#120c1f', '#0c2733'], head: ['#831843', '#6b21a8', '#155e75'], accent: '#22d3ee', tape: 'rgba(34, 211, 238, 0.75)' },
  halloween:    { key: 'halloween',    tag: 'HALLOWEEN',      stops: ['#24102e', '#140a1c', '#381808'], head: ['#4c1d95', '#581c87', '#7c2d12'], accent: '#fb923c', tape: 'rgba(249, 115, 22, 0.75)' },
  diwali:       { key: 'diwali',       tag: 'DIWALI',         stops: ['#2b1608', '#170c06', '#381223'], head: ['#78350f', '#92400e', '#831843'], accent: '#fbbf24', tape: 'rgba(251, 191, 36, 0.78)' },
  christmas:    { key: 'christmas',    tag: 'CHRISTMAS',      stops: ['#0b2419', '#0a1711', '#330e0e'], head: ['#7f1d1d', '#14532d', '#7f1d1d'], accent: '#fde047', tape: 'rgba(220, 38, 38, 0.75)' },
};

const SEASONS = {
  winter: { key: 'winter', tag: 'WINTER', stops: ['#0f1b33', '#0d1324', '#261a0e'], head: ['#1e3a5f', '#1e293b', '#451a03'], accent: '#7dd3fc', tape: 'rgba(125, 211, 252, 0.78)' },
  spring: { key: 'spring', tag: 'SPRING', stops: ['#24142b', '#150e1a', '#2e1d0d'], head: ['#6b2149', '#4a1d3d', '#6b3a0e'], accent: '#f9a8d4', tape: 'rgba(249, 168, 212, 0.80)' },
  summer: { key: 'summer', tag: 'SUMMER', stops: ['#2e1e0e', '#140d07', '#42270b'], head: ['#451a03', '#78350f', '#422006'], accent: '#ffb703', tape: 'rgba(255, 183, 3, 0.78)' },
  autumn: { key: 'autumn', tag: 'AUTUMN', stops: ['#2b150b', '#160d09', '#3b1d0b'], head: ['#7c2d12', '#6b280e', '#451a03'], accent: '#fb923c', tape: 'rgba(251, 146, 60, 0.78)' },
};

let fontNameCache = null;
async function ensureFont() {
  if (fontNameCache) return fontNameCache;
  try {
    if (!existsSync(FONT_PATH)) {
      for (const url of FONT_URLS) {
        try {
          const r = await fetch(url, { signal: AbortSignal.timeout(3000) });
          if (r.ok) {
            writeFileSync(FONT_PATH, Buffer.from(await r.arrayBuffer()));
            break;
          }
        } catch {}
      }
    }
    if (existsSync(FONT_PATH)) {
      GlobalFonts.registerFromPath(FONT_PATH, 'Poppins');
      fontNameCache = 'Poppins';
      return fontNameCache;
    }
  } catch {}
  try {
    const req = createRequire(import.meta.url);
    const p = req.resolve('@fontsource/outfit/files/outfit-latin-800-normal.woff');
    GlobalFonts.registerFromPath(p, 'Outfit');
    fontNameCache = 'Outfit';
    return fontNameCache;
  } catch {}
  fontNameCache = 'sans-serif';
  return fontNameCache;
}

function detectAutoWorld() {
  const d = new Date(Date.now() + 5.5 * 3600e3);
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const isWeekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;
  let festival = null;
  if ((m === 12 && day >= 30) || (m === 1 && day <= 2)) festival = FESTIVALS.newyear;
  else if (m === 2 && day >= 13 && day <= 14) festival = FESTIVALS.valentine;
  else if ((m === 10 && day >= 30) || (m === 11 && day === 1)) festival = FESTIVALS.halloween;
  else if (m === 12 && day >= 24 && day <= 26) festival = FESTIVALS.christmas;
  let season = SEASONS.summer;
  if (m === 12 || m <= 2) season = SEASONS.winter;
  else if (m <= 5) season = SEASONS.spring;
  else if (m >= 9 && m <= 11) season = SEASONS.autumn;
  return { festival, season, isWeekend };
}

function resolveTheme(themeKey) {
  const k = String(themeKey || 'auto').toLowerCase().trim();
  const auto = detectAutoWorld();
  if (k === 'auto' || !k) {
    const base = auto.festival || auto.season;
    return { ...base, festivalKey: auto.festival?.key || null, seasonKey: auto.season.key, isWeekend: auto.isWeekend };
  }
  if (FESTIVALS[k]) return { ...FESTIVALS[k], festivalKey: k, seasonKey: auto.season.key, isWeekend: false };
  if (SEASONS[k]) return { ...SEASONS[k], festivalKey: null, seasonKey: k, isWeekend: false };
  if (DARK_THEMES[k]) return { ...DARK_THEMES[k], key: k, festivalKey: null, seasonKey: auto.season.key, isWeekend: false };
  return { ...DARK_THEMES['cheese-cave'], key: 'cheese-cave', festivalKey: null, seasonKey: auto.season.key, isWeekend: false };
}

function safeHex(raw, fb = '#ffb703') {
  const s = String(raw || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  if (/^[0-9a-f]{6}$/i.test(s)) return `#${s}`;
  return fb;
}

function hexRgba(hex, a) {
  const c = safeHex(hex, '#ffb703');
  return `rgba(${parseInt(c.slice(1, 3), 16)},${parseInt(c.slice(3, 5), 16)},${parseInt(c.slice(5, 7), 16)},${a})`;
}

async function sb(path) {
  if (!SB_URL || !SB_KEY) return [];
  try {
    const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

async function loadMediaImage(mediaId) {
  if (!mediaId || !/^[a-z0-9_-]{4,40}$/i.test(String(mediaId))) return null;
  try {
    const rows = await sb(`community_media?id=eq.${encodeURIComponent(mediaId)}&select=image_b64,mime_type`);
    const row = rows && rows[0];
    if (!row?.image_b64) return null;
    return await loadImage(Buffer.from(row.image_b64, 'base64'));
  } catch {
    return null;
  }
}

async function fetchImageSafe(url) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > 4_000_000) return null;
    return await loadImage(buf);
  } catch {
    return null;
  }
}

async function fetchDiscordProfile(guildId, userId, fallbackName = 'Member') {
  if (!userId || !BOT_TOKEN) return { id: userId, name: fallbackName, avatarImg: null };
  let name = fallbackName;
  let avatarUrl = '';
  try {
    const r = await fetch(`https://discord.com/api/v10/guilds/${encodeURIComponent(guildId)}/members/${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bot ${BOT_TOKEN}` },
      signal: AbortSignal.timeout(2500),
    });
    if (r.ok) {
      const m = await r.json();
      name = m.nick || m.user?.global_name || m.user?.username || fallbackName;
      if (m.avatar) avatarUrl = `https://cdn.discordapp.com/guilds/${guildId}/users/${userId}/avatars/${m.avatar}.png?size=256`;
      else if (m.user?.avatar) avatarUrl = `https://cdn.discordapp.com/avatars/${userId}/${m.user.avatar}.png?size=256`;
    } else {
      const uRes = await fetch(`https://discord.com/api/v10/users/${encodeURIComponent(userId)}`, {
        headers: { Authorization: `Bot ${BOT_TOKEN}` },
        signal: AbortSignal.timeout(2500),
      });
      if (uRes.ok) {
        const u = await uRes.json();
        name = u.global_name || u.username || fallbackName;
        if (u.avatar) avatarUrl = `https://cdn.discordapp.com/avatars/${userId}/${u.avatar}.png?size=256`;
      }
    }
  } catch {}
  if (!avatarUrl) {
    const defIdx = Number((BigInt(userId || '0') >> 22n) % 6n);
    avatarUrl = `https://cdn.discordapp.com/embed/avatars/${defIdx}.png`;
  }
  const avatarImg = await fetchImageSafe(avatarUrl) || await fetchImageSafe(`${SITE_BASE}/pfp.jpg`);
  return { id: userId, name, avatarImg };
}

// ===== CANVAS DRAWING PRIMITIVES =====
function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawCover(ctx, img, x, y, w, h) {
  const sc = Math.max(w / img.width, h / img.height);
  const dw = img.width * sc;
  const dh = img.height * sc;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function drawStar(ctx, cx, cy, r, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.lineTo(Math.cos(a + Math.PI / 4) * (r * 0.28), Math.sin(a + Math.PI / 4) * (r * 0.28));
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSpinningCheese(ctx, cx, cy, size, t) {
  const phase = t * Math.PI * 2;
  const spinX = Math.cos(phase);
  ctx.save();
  ctx.translate(cx, cy + Math.sin(phase * 2) * 3);
  const sx = Math.abs(spinX) < 0.16 ? (spinX >= 0 ? 0.16 : -0.16) : spinX;
  const s = size / 64;
  ctx.scale(s * sx, s);
  ctx.translate(-32, -32);
  ctx.beginPath();
  ctx.moveTo(6, 34); ctx.lineTo(48, 11); ctx.lineTo(58, 28); ctx.lineTo(58, 49);
  ctx.quadraticCurveTo(58, 54, 52, 54); ctx.lineTo(10, 54); ctx.quadraticCurveTo(6, 54, 6, 49);
  ctx.closePath();
  ctx.fillStyle = '#FFB703'; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(6, 34); ctx.lineTo(48, 11); ctx.lineTo(58, 28); ctx.lineTo(10, 36);
  ctx.closePath();
  ctx.fillStyle = '#FFE066'; ctx.fill();
  ctx.fillStyle = '#D97706';
  ctx.beginPath(); ctx.arc(22, 43, 4.8, 0, Math.PI * 2); ctx.arc(40, 41, 6.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawPattern(ctx, W, H, pattern, col, t) {
  if (!pattern || pattern === 'off') return;
  ctx.save();
  if (pattern === 'stripes') {
    const sp = 30, sh = t * sp;
    ctx.strokeStyle = hexRgba(col, 0.11);
    ctx.lineWidth = 2;
    for (let i = -H - sp; i < W + H + sp; i += sp) {
      ctx.beginPath(); ctx.moveTo(i + sh, 0); ctx.lineTo(i + sh - 150, H); ctx.stroke();
    }
  } else if (pattern === 'grid') {
    const st = 30, sh = t * st;
    ctx.strokeStyle = hexRgba(col, 0.11);
    ctx.lineWidth = 1;
    for (let gx = -st + sh; gx < W + st; gx += st) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
    for (let gy = -st + sh; gy < H + st; gy += st) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
  } else if (pattern === 'bubbles') {
    const pts = [[0.1, 0.22, 20], [0.88, 0.18, 16], [0.22, 0.8, 26], [0.76, 0.68, 18], [0.52, 0.42, 14], [0.92, 0.85, 22]];
    ctx.fillStyle = hexRgba(col, 0.10);
    ctx.strokeStyle = hexRgba(col, 0.20);
    ctx.lineWidth = 1.5;
    for (const [px, py, r] of pts) {
      const cy = ((py * H) - t * 34 + H) % H;
      const cx = px * W + Math.sin(t * Math.PI * 2 + r) * 6;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  } else if (pattern === 'scanlines') {
    const gap = 8, sh = Math.floor(t * gap);
    ctx.fillStyle = hexRgba(col, 0.14);
    for (let sy = sh; sy < H; sy += gap) ctx.fillRect(0, sy, W, 2);
  }
  ctx.restore();
}

function drawParticles(ctx, W, H, theme, t) {
  const fk = theme.festivalKey;
  const sk = theme.seasonKey;
  const phase = t * Math.PI * 2;
  ctx.save();
  if (fk === 'christmas') {
    const bulbs = ['#ef4444', '#22c55e', '#facc15', '#38bdf8'];
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = bulbs[i % 4];
      ctx.globalAlpha = 0.45 + 0.5 * Math.abs(Math.sin(phase + i));
      ctx.beginPath(); ctx.arc(34 + i * 56, 56 + Math.sin(i * 1.1) * 4, 3.8, 0, Math.PI * 2); ctx.fill();
    }
  } else if (fk === 'valentine') {
    for (let i = 0; i < 10; i++) {
      const hx = ((i * 93 + Math.sin(phase + i) * 12) % W + W) % W;
      const hy = H - ((i * 61 + t * H) % H);
      ctx.save(); ctx.translate(hx, hy); ctx.globalAlpha = 0.34;
      ctx.fillStyle = i % 2 === 0 ? '#f472b6' : '#fb7185';
      ctx.beginPath(); ctx.arc(-3, -1.5, 3.2, 0, Math.PI * 2); ctx.arc(3, -1.5, 3.2, 0, Math.PI * 2);
      ctx.moveTo(-6, -1); ctx.lineTo(0, 6.5); ctx.lineTo(6, -1); ctx.fill();
      ctx.restore();
    }
  } else if (sk === 'winter') {
    for (let i = 0; i < 18; i++) {
      const sx = ((i * 97 + Math.sin(phase + i) * 12) % W + W) % W;
      const sy = (i * 53 + t * H) % H;
      ctx.fillStyle = 'rgba(224,242,254,0.42)';
      ctx.beginPath(); ctx.arc(sx, sy, 1.8 + (i % 3), 0, Math.PI * 2); ctx.fill();
    }
  } else if (sk === 'spring') {
    for (let i = 0; i < 12; i++) {
      const px = ((i * 93 + Math.sin(phase + i) * 16) % W + W) % W;
      const py = (i * 57 + t * H) % H;
      ctx.save(); ctx.translate(px, py); ctx.rotate(phase + i);
      ctx.fillStyle = 'rgba(249,168,212,0.40)'; ctx.beginPath(); ctx.ellipse(0, 0, 5.5, 2.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  } else if (sk === 'autumn') {
    const cols = ['rgba(249,115,22,0.38)', 'rgba(239,68,68,0.32)', 'rgba(245,158,11,0.38)'];
    for (let i = 0; i < 12; i++) {
      const lx = ((i * 101 + Math.sin(phase + i) * 16) % W + W) % W;
      const ly = (i * 61 + t * H) % H;
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(phase + i);
      ctx.fillStyle = cols[i % 3]; ctx.beginPath(); ctx.ellipse(0, 0, 6.5, 3.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  } else {
    for (let i = 0; i < 10; i++) {
      const sx = ((i * 107 + Math.sin(phase + i) * 10) % W + W) % W;
      const sy = (i * 61 + t * H) % H;
      drawStar(ctx, sx, sy, 3.5 + (i % 3), '#ffe066', 0.36);
    }
  }
  ctx.restore();
}

function drawFoilSweep(ctx, W, H, foil, accent, t) {
  if (!foil || foil === 'off') return;
  if (foil === 'laser') {
    const sy = -40 + t * (H + 80);
    const g = ctx.createLinearGradient(0, sy - 38, 0, sy + 4);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, hexRgba(accent, 0.30));
    ctx.fillStyle = g; ctx.fillRect(0, sy - 38, W, 42);
    ctx.fillStyle = hexRgba(accent, 0.85); ctx.fillRect(0, sy, W, 2.5);
    return;
  }
  const sweepX = -160 + t * (W + 320);
  const holo = ctx.createLinearGradient(sweepX - 75, 0, sweepX + 75, H);
  if (foil === 'rainbow') {
    holo.addColorStop(0, 'rgba(255,255,255,0)');
    holo.addColorStop(0.28, 'rgba(244,114,182,0.20)');
    holo.addColorStop(0.5, 'rgba(255,240,140,0.34)');
    holo.addColorStop(0.72, 'rgba(56,189,248,0.20)');
    holo.addColorStop(1, 'rgba(255,255,255,0)');
  } else {
    holo.addColorStop(0, 'rgba(255,255,255,0)');
    holo.addColorStop(0.5, 'rgba(255, 232, 140, 0.24)');
    holo.addColorStop(1, 'rgba(255,255,255,0)');
  }
  ctx.fillStyle = holo;
  ctx.fillRect(0, 0, W, H);
}

function drawOuterBorder(ctx, W, H, accent, foil, phase) {
  roundRect(ctx, 4, 4, W - 8, H - 8, 24);
  ctx.lineWidth = foil === 'rainbow' ? 5 : 4.2;
  const fOff = Math.sin(phase) * 160;
  const bGrad = ctx.createLinearGradient(fOff, 0, W + fOff, H);
  if (foil === 'rainbow') {
    bGrad.addColorStop(0, '#ffe066');
    bGrad.addColorStop(0.35, '#f472b6');
    bGrad.addColorStop(0.7, '#38bdf8');
    bGrad.addColorStop(1, '#ffe066');
  } else {
    bGrad.addColorStop(0, '#fb8500');
    bGrad.addColorStop(0.5, '#ffe066');
    bGrad.addColorStop(1, accent);
  }
  ctx.strokeStyle = bGrad;
  ctx.stroke();
}

function wrapLines(ctx, text, maxW, maxLines) {
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) lines.length = maxLines;
  const last = lines[lines.length - 1] || '';
  if (ctx.measureText(last).width > maxW) {
    let tr = last;
    while (tr.length > 3 && ctx.measureText(`${tr}...`).width > maxW) tr = tr.slice(0, -1);
    lines[lines.length - 1] = `${tr}...`;
  }
  return lines;
}

function fitShrink(ctx, text, maxW, startSize, minSize, font) {
  let size = startSize;
  const str = String(text || '');
  ctx.font = `700 ${size}px "${font}"`;
  while (size > minSize && ctx.measureText(str).width > maxW) {
    size -= 1;
    ctx.font = `700 ${size}px "${font}"`;
  }
  let out = str;
  while (out.length > 3 && ctx.measureText(out).width > maxW) out = `${out.slice(0, -2)}...`;
  return { text: out, size };
}

function encodeGifResponse(rawFrames, W, H, delay = 115, maxAge = 180) {
  const sampleFrames = [rawFrames[0], rawFrames[Math.min(4, rawFrames.length - 1)]];
  const step = 32;
  const sampleLen = sampleFrames.reduce((acc, f) => acc + Math.ceil(f.length / step) * 4, 0);
  const sample = new Uint8Array(sampleLen);
  let ptr = 0;
  for (const f of sampleFrames) {
    for (let p = 0; p < f.length; p += step) {
      sample[ptr++] = f[p]; sample[ptr++] = f[p + 1]; sample[ptr++] = f[p + 2]; sample[ptr++] = f[p + 3];
    }
  }
  const palette = quantize(sample, 144, { format: 'rgba4444', oneBitAlpha: true });
  const transparentIndex = palette.findIndex((c) => c[3] === 0);
  const gif = GIFEncoder();
  for (let i = 0; i < rawFrames.length; i++) {
    const index = applyPalette(rawFrames[i], palette, 'rgba4444');
    gif.writeFrame(index, W, H, {
      palette: i === 0 ? palette : undefined,
      delay,
      repeat: 0,
      transparent: transparentIndex !== -1,
      transparentIndex: transparentIndex !== -1 ? transparentIndex : 0,
    });
  }
  gif.finish();
  return new Response(gif.bytes(), {
    status: 200,
    headers: {
      'Content-Type': 'image/gif',
      'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge}`,
    },
  });
}

// ===== 1. GIVEAWAY & EVENT POSTER RENDERER (Foil + Parchment Journal Templates!) =====
async function renderPosterGif(cfg) {
  const font = await ensureFont();
  const design = cfg.design || {};
  const template = design.template === 'journal' ? 'journal' : 'foil';
  const theme = resolveTheme(design.theme || 'auto');
  const accent = safeHex(design.accent || cfg.accent, theme.accent);
  const textCol = safeHex(design.text_color, template === 'journal' ? '#1c1205' : '#fff8eb');
  const pattern = design.pattern || 'stripes';
  const foil = design.foil || (cfg.status === 'ended' ? 'rainbow' : 'gold');
  const dim = Math.max(0, Math.min(85, Number(design.dim ?? 42)));
  const mascotKey = design.mascot || 'mouse';

  const [artImg, mascotImg] = await Promise.all([
    design.media_id ? loadMediaImage(design.media_id) : (cfg.artUrl ? fetchImageSafe(cfg.artUrl) : Promise.resolve(null)),
    mascotKey !== 'none' && MASCOTS[mascotKey] ? fetchImageSafe(MASCOTS[mascotKey]) : Promise.resolve(null),
  ]);

  const FRAMES = 8;
  const rawFrames = [];

  if (template === 'journal') {
    // BRIGHT PARCHMENT JOURNAL STYLE (inspired by intro-gif.js!)
    const W = 580;
    const H = artImg ? 640 : 540;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');

    for (let f = 0; f < FRAMES; f++) {
      const t = f / FRAMES;
      const phase = t * Math.PI * 2;
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      roundRect(ctx, 4, 4, W - 8, H - 8, 24);
      ctx.clip();

      const cover = ctx.createLinearGradient(0, 0, W, H);
      cover.addColorStop(0, theme.head[0]);
      cover.addColorStop(0.5, theme.head[1]);
      cover.addColorStop(1, theme.head[2]);
      ctx.fillStyle = cover;
      ctx.fillRect(0, 0, W, H);

      roundRect(ctx, 20, 14, W - 40, H - 28, 18);
      const paper = ctx.createLinearGradient(0, 14, 0, H - 14);
      paper.addColorStop(0, '#FFFDF5');
      paper.addColorStop(1, '#FEF3C7');
      ctx.fillStyle = paper;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = accent;
      ctx.stroke();

      // Ruled lines & coral margin
      ctx.strokeStyle = 'rgba(217, 155, 60, 0.25)';
      ctx.lineWidth = 1.5;
      for (let y = 96; y < H - 30; y += 38) {
        ctx.beginPath(); ctx.moveTo(72, y); ctx.lineTo(W - 32, y); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.42)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(72, 16); ctx.lineTo(72, H - 16); ctx.stroke();

      // Brass spiral rings
      for (let ry = 52; ry < H - 36; ry += 48) {
        ctx.fillStyle = '#92400E';
        ctx.beginPath(); ctx.arc(46, ry, 7, 0, Math.PI * 2); ctx.fill();
        const ringG = ctx.createLinearGradient(12, ry - 4, 46, ry + 4);
        ringG.addColorStop(0, '#FBBF24'); ringG.addColorStop(0.5, '#FEF08A'); ringG.addColorStop(1, '#D97706');
        ctx.strokeStyle = ringG; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(12, ry); ctx.lineTo(44, ry); ctx.stroke();
      }

      // Header pills
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `700 12.5px "${font}"`;
      const pillW = Math.min(280, ctx.measureText(cfg.topTag).width + 26);
      roundRect(ctx, 88, 32, pillW, 28, 14);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.fillStyle = '#1c1005';
      ctx.fillText(cfg.topTag, 101, 46.5);

      ctx.font = `700 11.5px "${font}"`;
      const sPillW = ctx.measureText(theme.tag).width + 22;
      roundRect(ctx, W - sPillW - 36, 32, sPillW, 28, 14);
      ctx.fillStyle = 'rgba(120, 53, 15, 0.10)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = accent;
      ctx.stroke();
      ctx.fillStyle = '#78350F';
      ctx.fillText(theme.tag, W - sPillW - 25, 46.5);

      let curY = 82;
      if (artImg) {
        // Washi-taped polaroid artwork frame!
        const fw = W - 134, fh = 176, fx = 88, fy = curY + 8;
        ctx.save();
        roundRect(ctx, fx - 6, fy - 6, fw + 12, fh + 16, 12);
        ctx.fillStyle = '#ffffff'; ctx.fill();
        ctx.strokeStyle = '#E7C98F'; ctx.lineWidth = 2; ctx.stroke();
        ctx.save();
        roundRect(ctx, fx, fy, fw, fh, 8);
        ctx.clip();
        drawCover(ctx, artImg, fx, fy, fw, fh);
        ctx.restore();
        // Tape strips
        ctx.fillStyle = theme.tape || 'rgba(255,183,3,0.75)';
        ctx.fillRect(fx + fw / 2 - 42, fy - 15, 84, 18);
        ctx.restore();
        curY += fh + 36;
      } else {
        curY += 16;
      }

      // Title
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = textCol;
      ctx.font = `700 30px "${font}"`;
      const tLines = wrapLines(ctx, cfg.title.toUpperCase(), W - 130, 2);
      tLines.forEach((ln, i) => ctx.fillText(ln, 88, curY + 26 + i * 36));
      curY += tLines.length * 36 + 14;

      // Subtitle / description
      if (cfg.subtitle) {
        ctx.fillStyle = '#78350F';
        ctx.font = `700 15.5px "${font}"`;
        const dLines = wrapLines(ctx, cfg.subtitle, W - 130, 2);
        dLines.forEach((ln, i) => ctx.fillText(ln, 88, curY + 14 + i * 22));
        curY += dLines.length * 22 + 18;
      }

      // Highlight Box (Prize / Details)
      const boxH = 104;
      roundRect(ctx, 88, curY, W - 126, boxH, 16);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = accent;
      ctx.stroke();

      ctx.fillStyle = '#B45309';
      ctx.font = `700 12.5px "${font}"`;
      ctx.fillText(cfg.boxLabel, 106, curY + 28);

      ctx.fillStyle = '#1c1205';
      const fittedBox = fitShrink(ctx, cfg.boxValue, W - 162, 24, 15, font);
      ctx.fillText(fittedBox.text, 106, curY + 64);

      ctx.fillStyle = '#78350F';
      ctx.font = `700 13px "${font}"`;
      ctx.fillText(cfg.footerNote, 106, curY + 90);

      // Bottom bouncing mascot + spinning cheese + callout
      const botY = H - 56;
      ctx.fillStyle = '#92400E';
      ctx.font = `700 14px "${font}"`;
      ctx.fillText(cfg.ctaText, 88, botY + 8);

      const hop = Math.abs(Math.sin(phase)) * 6;
      if (mascotImg) {
        ctx.save();
        ctx.translate(W - 76, botY - 8 - hop);
        ctx.rotate(Math.sin(phase * 2) * 0.1);
        ctx.drawImage(mascotImg, -34, -34, 68, 68);
        ctx.restore();
      }
      drawSpinningCheese(ctx, W - 146, botY - 2, 36, t);

      drawFoilSweep(ctx, W, H, foil, accent, t);
      ctx.restore();
      drawOuterBorder(ctx, W, H, accent, foil, phase);
      rawFrames.push(new Uint8Array(ctx.getImageData(0, 0, W, H).data));
    }
    return encodeGifResponse(rawFrames, W, H, 120, 180);
  }

  // DARK RATBELLION FOIL STYLE (inspired by welcome-card.js & Rank Card Studio!)
  const W = 680;
  const H = artImg ? 450 : 350;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  for (let f = 0; f < FRAMES; f++) {
    const t = f / FRAMES;
    const phase = t * Math.PI * 2;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    roundRect(ctx, 4, 4, W - 8, H - 8, 24);
    ctx.clip();

    // Base gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, theme.stops[0]);
    bg.addColorStop(0.55, theme.stops[1]);
    bg.addColorStop(1, theme.stops[2]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Optional full-bleed blurred/dimmed background art OR crisp framed art banner
    if (artImg) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      drawCover(ctx, artImg, 0, 0, W, H);
      ctx.restore();
      ctx.fillStyle = `rgba(10, 7, 4, ${(dim / 100).toFixed(2)})`;
      ctx.fillRect(0, 0, W, H);
    }

    drawPattern(ctx, W, H, pattern, accent, t);
    drawParticles(ctx, W, H, theme, t);

    // Melted cheddar drip header bar (exact welcome-card.js signature!)
    const headGrad = ctx.createLinearGradient(0, 0, W, 0);
    headGrad.addColorStop(0, theme.head[0]);
    headGrad.addColorStop(0.5, theme.head[1]);
    headGrad.addColorStop(1, theme.head[2]);
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 47);
    ctx.quadraticCurveTo(W * 0.85, 57, W * 0.72, 47);
    ctx.quadraticCurveTo(W * 0.56, 38, W * 0.42, 49);
    ctx.quadraticCurveTo(W * 0.25, 58, W * 0.12, 47);
    ctx.quadraticCurveTo(W * 0.05, 42, 0, 49);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff8eb';
    ctx.font = `700 15.5px "${font}"`;
    ctx.fillText(cfg.topTag, 24, 24);

    ctx.font = `700 11.5px "${font}"`;
    const pillW = ctx.measureText(theme.tag).width + 22;
    roundRect(ctx, W - pillW - 20, 11, pillW, 25, 12.5);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = accent;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe066';
    ctx.fillText(theme.tag, W - pillW / 2 - 20, 24);

    let curY = 74;
    if (artImg) {
      // Crisp rounded artwork panel with foil border
      const ax = 28, ay = 68, aw = W - 56, ah = 152;
      ctx.save();
      roundRect(ctx, ax, ay, aw, ah, 18);
      ctx.clip();
      drawCover(ctx, artImg, ax, ay, aw, ah);
      ctx.restore();
      roundRect(ctx, ax, ay, aw, ah, 18);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = hexRgba(accent, 0.78);
      ctx.stroke();
      drawStar(ctx, ax + 14, ay + 14, 6.5, '#ffe066', 0.4 + 0.6 * Math.abs(Math.sin(phase)));
      drawStar(ctx, ax + aw - 14, ay + ah - 14, 5.5, '#ffffff', 0.4 + 0.6 * Math.abs(Math.cos(phase)));
      curY = ay + ah + 20;
    }

    // Main Title + Subtitle
    const textMaxW = W - (mascotImg ? 156 : 64);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = textCol;
    const fittedTitle = fitShrink(ctx, cfg.title.toUpperCase(), textMaxW, 30, 19, font);
    ctx.fillText(fittedTitle.text, 28, curY + 24);

    if (cfg.subtitle) {
      ctx.fillStyle = '#e6d5bf';
      ctx.font = `700 14px "${font}"`;
      const sLine = wrapLines(ctx, cfg.subtitle, textMaxW, 1)[0] || '';
      ctx.fillText(sLine, 28, curY + 48);
    }

    // Glass Prize / Info Box
    const boxY = curY + (cfg.subtitle ? 64 : 42);
    const boxW = W - (mascotImg ? 156 : 56);
    const boxH = 92;
    roundRect(ctx, 28, boxY, boxW, boxH, 16);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = hexRgba(accent, 0.65);
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = `700 11.5px "${font}"`;
    ctx.fillText(cfg.boxLabel, 44, boxY + 24);

    ctx.fillStyle = '#ffe066';
    const fittedVal = fitShrink(ctx, cfg.boxValue, boxW - 32, 23, 14, font);
    ctx.fillText(fittedVal.text, 44, boxY + 56);

    ctx.fillStyle = '#bfa98e';
    ctx.font = `700 12px "${font}"`;
    ctx.fillText(cfg.footerNote, 44, boxY + 79);

    // Right side bouncing mascot + spinning cheese
    if (mascotImg) {
      const mx = W - 76;
      const hop = Math.abs(Math.sin(phase)) * 6;
      ctx.save();
      ctx.translate(mx, boxY + 24 - hop);
      ctx.rotate(Math.sin(phase * 2) * 0.11);
      ctx.drawImage(mascotImg, -36, -36, 72, 72);
      ctx.restore();
      drawSpinningCheese(ctx, mx, boxY + 84, 34, t);
    }

    // Bottom CTA pill
    const ctaY = H - 36;
    ctx.fillStyle = hexRgba(accent, 0.92);
    ctx.font = `700 12.5px "${font}"`;
    ctx.fillText(cfg.ctaText, 28, ctaY);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255, 248, 235, 0.52)';
    ctx.font = `700 10.5px "${font}"`;
    ctx.fillText("MIKE'S FANCLUB", W - 24, ctaY);

    drawFoilSweep(ctx, W, H, foil, accent, t);
    ctx.restore();
    drawOuterBorder(ctx, W, H, accent, foil, phase);
    rawFrames.push(new Uint8Array(ctx.getImageData(0, 0, W, H).data));
  }

  return encodeGifResponse(rawFrames, W, H, 115, 180);
}

// ===== 2. ONE SHARED WINNER CELEBRATION CARD FOR EVERYONE (1 winner spotlight OR multi-winner avatar grid!) =====
async function renderWinnerCardGif(gw) {
  const font = await ensureFont();
  const winnerIds = Array.isArray(gw.winners) ? gw.winners : [];
  const theme = resolveTheme(gw.design?.theme || 'auto');
  const accent = '#ffe066';

  const displayIds = winnerIds.slice(0, 6);
  const extraCount = Math.max(0, winnerIds.length - displayIds.length);
  const [profiles, kingImg] = await Promise.all([
    Promise.all(displayIds.map((uid) => fetchDiscordProfile(gw.guild_id, uid, 'Winner'))),
    fetchImageSafe(MASCOTS.king),
  ]);

  const single = profiles.length <= 1;
  const W = 680;
  const H = single ? 320 : (profiles.length <= 3 ? 350 : 440);
  const FRAMES = 8;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const rawFrames = [];

  for (let f = 0; f < FRAMES; f++) {
    const t = f / FRAMES;
    const phase = t * Math.PI * 2;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    roundRect(ctx, 4, 4, W - 8, H - 8, 24);
    ctx.clip();

    // Rich celebratory dark gold gradient (like welcome-card.js boost mode!)
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#382108');
    bg.addColorStop(0.5, '#140d07');
    bg.addColorStop(1, '#4a2706');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    drawPattern(ctx, W, H, 'stripes', '#ffe066', t);

    // Floating confetti dots & stars
    const confetti = ['#ffe066', '#f472b6', '#38bdf8', '#34d399', '#fb923c'];
    for (let i = 0; i < 18; i++) {
      const cx = ((i * 89 + Math.sin(phase + i) * 14) % W + W) % W;
      const cy = (i * 47 + t * H) % H;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(phase + i);
      ctx.fillStyle = confetti[i % confetti.length];
      ctx.globalAlpha = 0.45;
      ctx.fillRect(-4, -2, 8, 4);
      ctx.restore();
    }

    // Melted cheddar drip header
    const headGrad = ctx.createLinearGradient(0, 0, W, 0);
    headGrad.addColorStop(0, '#78350f');
    headGrad.addColorStop(0.5, '#b45309');
    headGrad.addColorStop(1, '#78350f');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 47);
    ctx.quadraticCurveTo(W * 0.85, 57, W * 0.72, 47);
    ctx.quadraticCurveTo(W * 0.56, 38, W * 0.42, 49);
    ctx.quadraticCurveTo(W * 0.25, 58, W * 0.12, 47);
    ctx.quadraticCurveTo(W * 0.05, 42, 0, 49);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffe066';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff3b0';
    ctx.font = `700 16px "${font}"`;
    ctx.fillText(single ? 'GIVEAWAY WINNER!' : `GIVEAWAY WINNERS (${winnerIds.length})!`, 24, 24);

    const badgeTxt = 'CONGRATULATIONS';
    ctx.font = `700 11.5px "${font}"`;
    const bw = ctx.measureText(badgeTxt).width + 22;
    roundRect(ctx, W - bw - 20, 11, bw, 25, 12.5);
    ctx.fillStyle = 'rgba(0,0,0,0.48)'; ctx.fill();
    ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe066';
    ctx.fillText(badgeTxt, W - bw / 2 - 20, 24);

    if (single) {
      const p = profiles[0] || { name: 'Winner', avatarImg: null };
      const avX = 34, avY = 86, avS = 176;
      const aura = ctx.createRadialGradient(avX + avS / 2, avY + avS / 2, 16, avX + avS / 2, avY + avS / 2, 116);
      aura.addColorStop(0, 'rgba(255,224,102,0.55)'); aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura; ctx.fillRect(avX - 24, avY - 24, avS + 48, avS + 48);

      ctx.save();
      roundRect(ctx, avX, avY, avS, avS, 30);
      ctx.clip();
      if (p.avatarImg) drawCover(ctx, p.avatarImg, avX, avY, avS, avS);
      else { ctx.fillStyle = '#24190d'; ctx.fillRect(avX, avY, avS, avS); }
      ctx.restore();

      roundRect(ctx, avX - 2, avY - 2, avS + 4, avS + 4, 32);
      ctx.lineWidth = 4.5;
      const avGrad = ctx.createLinearGradient(avX, avY, avX + avS, avY + avS);
      avGrad.addColorStop(0, '#ffe066'); avGrad.addColorStop(0.5, '#f472b6'); avGrad.addColorStop(1, '#38bdf8');
      ctx.strokeStyle = avGrad; ctx.stroke();
      drawStar(ctx, avX + 12, avY + 12, 8, '#ffe066', 0.4 + 0.6 * Math.abs(Math.sin(phase)));
      drawStar(ctx, avX + avS - 12, avY + avS - 12, 6.5, '#ffffff', 0.4 + 0.6 * Math.abs(Math.cos(phase)));

      const rx = 236, rw = W - rx - 28;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#ffe066';
      ctx.font = `700 12.5px "${font}"`;
      ctx.fillText(String(gw.title || 'GIVEAWAY').toUpperCase().slice(0, 34), rx, 108);

      ctx.fillStyle = '#fff8eb';
      const fittedName = fitShrink(ctx, p.name, rw, 34, 20, font);
      ctx.fillText(fittedName.text, rx, 150);

      roundRect(ctx, rx, 168, rw, 98, 16);
      ctx.fillStyle = 'rgba(0,0,0,0.46)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,224,102,0.52)'; ctx.lineWidth = 1.6; ctx.stroke();

      ctx.fillStyle = '#bfa98e';
      ctx.font = `700 11.5px "${font}"`;
      ctx.fillText('PRIZE WON', rx + 16, 192);
      ctx.fillStyle = '#ffe066';
      const fittedPrize = fitShrink(ctx, String(gw.reward || 'PRIZE'), rw - 86, 22, 14, font);
      ctx.fillText(fittedPrize.text, rx + 16, 226);
      ctx.fillStyle = '#a7f3d0';
      ctx.font = `700 12px "${font}"`;
      ctx.fillText('Claim your prize from the host!', rx + 16, 250);

      if (kingImg) {
        const hop = Math.abs(Math.sin(phase)) * 5;
        ctx.save();
        ctx.translate(rx + rw - 34, 214 - hop);
        ctx.rotate(Math.sin(phase * 2) * 0.12);
        ctx.drawImage(kingImg, -24, -24, 48, 48);
        ctx.restore();
      }
      drawSpinningCheese(ctx, 122, 286, 30, t);
    } else {
      // Multi-winner shared celebration card (2 to 6 avatars cleanly arranged in 1 or 2 rows!)
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#fff8eb';
      const fittedTitle = fitShrink(ctx, `${String(gw.title || 'GIVEAWAY').toUpperCase()}  |  ${String(gw.reward || 'PRIZE')}`, W - 56, 19, 13, font);
      ctx.fillText(fittedTitle.text, W / 2, 86);

      const cols = profiles.length <= 3 ? profiles.length : 3;
      const rowsCount = Math.ceil(profiles.length / cols);
      const cellW = Math.min(200, Math.floor((W - 60) / cols));
      const avS = rowsCount === 1 ? 112 : 84;
      const rowH = rowsCount === 1 ? 168 : 132;
      const startY = rowsCount === 1 ? 114 : 108;

      profiles.forEach((p, idx) => {
        const row = Math.floor(idx / cols);
        const itemsInRow = row === rowsCount - 1 ? (profiles.length - row * cols) : cols;
        const col = idx % cols;
        const rowStartX = (W - itemsInRow * cellW) / 2;
        const cx = rowStartX + col * cellW + cellW / 2;
        const ay = startY + row * rowH;

        ctx.save();
        roundRect(ctx, cx - avS / 2, ay, avS, avS, 22);
        ctx.clip();
        if (p.avatarImg) drawCover(ctx, p.avatarImg, cx - avS / 2, ay, avS, avS);
        else { ctx.fillStyle = '#24190d'; ctx.fillRect(cx - avS / 2, ay, avS, avS); }
        ctx.restore();

        roundRect(ctx, cx - avS / 2 - 2, ay - 2, avS + 4, avS + 4, 24);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = idx % 2 === 0 ? '#ffe066' : '#38bdf8';
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff8eb';
        const fn = fitShrink(ctx, p.name, cellW - 16, 15, 11, font);
        ctx.fillText(fn.text, cx, ay + avS + 22);
      });

      const botY = H - 30;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe066';
      ctx.font = `700 13.5px "${font}"`;
      ctx.fillText(extraCount > 0 ? `+${extraCount} MORE WINNERS  |  CONGRATS EVERYONE!` : 'CONGRATS TO ALL OUR WINNERS!', W / 2, botY);

      if (kingImg) {
        const hop = Math.abs(Math.sin(phase)) * 4;
        ctx.drawImage(kingImg, 22, H - 68 - hop, 44, 44);
      }
      drawSpinningCheese(ctx, W - 44, H - 42, 32, t);
    }

    drawFoilSweep(ctx, W, H, 'rainbow', accent, t);
    ctx.restore();
    drawOuterBorder(ctx, W, H, accent, 'rainbow', phase);
    rawFrames.push(new Uint8Array(ctx.getImageData(0, 0, W, H).data));
  }

  return encodeGifResponse(rawFrames, W, H, 110, 300);
}

// ===== 3. ANIMATED CONTEST PODIUM CARD WITH REAL WINNER AVATARS =====
async function renderPodiumGif(ev) {
  const font = await ensureFont();
  const [entries, votes, kingImg] = await Promise.all([
    sb(`event_entries?event_id=eq.${encodeURIComponent(ev.id)}&status=eq.approved&select=*`),
    sb(`event_votes?event_id=eq.${encodeURIComponent(ev.id)}&select=entry_id`),
    fetchImageSafe(MASCOTS.king),
  ]);
  const vMap = {};
  for (const v of (votes || [])) vMap[v.entry_id] = (vMap[v.entry_id] || 0) + 1;
  const mode = ev.config?.voting_mode || 'community';
  const list = entries || [];
  const maxV = Math.max(1, ...list.map((e) => vMap[e.id] || 0));
  const scored = list.map((e) => {
    const vc = vMap[e.id] || 0;
    const jv = e.judge_scores && typeof e.judge_scores === 'object' ? Object.values(e.judge_scores).map(Number) : [];
    const ja = jv.length ? jv.reduce((a, b) => a + b, 0) / jv.length : 0;
    const sc = mode === 'judges' ? ja : mode === 'hybrid' ? ((vc / maxV) * 5 + ja * 0.5) : vc;
    const label = mode === 'judges' ? `${ja.toFixed(1)}/10` : mode === 'hybrid' ? `${vc}v | ${ja.toFixed(1)}` : `${vc} vote${vc === 1 ? '' : 's'}`;
    return { ...e, sc, label };
  }).sort((a, b) => b.sc - a.sc).slice(0, 3);

  const profiles = await Promise.all(scored.map((e) => fetchDiscordProfile(ev.guild_id, e.user_id, e.username)));

  const W = 680, H = 360, FRAMES = 8;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const rawFrames = [];

  for (let f = 0; f < FRAMES; f++) {
    const t = f / FRAMES;
    const phase = t * Math.PI * 2;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    roundRect(ctx, 4, 4, W - 8, H - 8, 24);
    ctx.clip();

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#24150c'); bg.addColorStop(0.55, '#120c08'); bg.addColorStop(1, '#311b08');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    drawPattern(ctx, W, H, 'stripes', '#ffe066', t);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffe066';
    ctx.font = `700 13px "${font}"`;
    ctx.fillText('CONTEST RESULTS PODIUM', W / 2, 34);
    ctx.fillStyle = '#fff8eb';
    const ft = fitShrink(ctx, String(ev.title || 'CONTEST').toUpperCase(), W - 64, 24, 15, font);
    ctx.fillText(ft.text, W / 2, 62);

    const slots = [
      { idx: 1, x: 46, y: 238, w: 180, h: 96, rank: '2ND', col: '#e2e8f0' },
      { idx: 0, x: 250, y: 204, w: 180, h: 130, rank: '1ST', col: '#ffe066' },
      { idx: 2, x: 454, y: 258, w: 180, h: 76, rank: '3RD', col: '#fb923c' },
    ];

    for (const sl of slots) {
      const e = scored[sl.idx];
      const pr = profiles[sl.idx];
      const cx = sl.x + sl.w / 2;
      roundRect(ctx, sl.x, sl.y, sl.w, sl.h, 14);
      ctx.fillStyle = 'rgba(0,0,0,0.48)'; ctx.fill();
      ctx.strokeStyle = sl.col; ctx.lineWidth = 2.5; ctx.stroke();

      ctx.fillStyle = sl.col;
      ctx.font = `700 26px "${font}"`;
      ctx.fillText(sl.rank, cx, sl.y + sl.h / 2 + 10);

      if (e && pr) {
        const avS = sl.idx === 0 ? 74 : 62;
        const ay = sl.y - avS - 34;
        ctx.save();
        roundRect(ctx, cx - avS / 2, ay, avS, avS, 18);
        ctx.clip();
        if (pr.avatarImg) drawCover(ctx, pr.avatarImg, cx - avS / 2, ay, avS, avS);
        ctx.restore();
        roundRect(ctx, cx - avS / 2 - 2, ay - 2, avS + 4, avS + 4, 20);
        ctx.lineWidth = 3; ctx.strokeStyle = sl.col; ctx.stroke();

        if (sl.idx === 0 && kingImg) {
          const hop = Math.abs(Math.sin(phase)) * 4;
          ctx.drawImage(kingImg, cx - 18, ay - 30 - hop, 36, 36);
        }
        ctx.fillStyle = '#fff8eb';
        const fn = fitShrink(ctx, pr.name, sl.w - 10, 14, 11, font);
        ctx.fillText(fn.text, cx, sl.y - 18);
        ctx.fillStyle = sl.col;
        ctx.font = `700 11.5px "${font}"`;
        ctx.fillText(e.label, cx, sl.y - 4);
      }
    }

    drawFoilSweep(ctx, W, H, 'rainbow', '#ffe066', t);
    ctx.restore();
    drawOuterBorder(ctx, W, H, '#ffe066', 'rainbow', phase);
    rawFrames.push(new Uint8Array(ctx.getImageData(0, 0, W, H).data));
  }
  return encodeGifResponse(rawFrames, W, H, 115, 300);
}

// ===== MAIN HTTP GET ROUTE =====
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const type = (searchParams.get('type') || 'giveaway').toLowerCase();
    const id = (searchParams.get('id') || '').trim();

    if (type === 'media') {
      if (!id || !/^[a-z0-9_-]{4,40}$/i.test(id)) return new Response('not found', { status: 404 });
      const rows = await sb(`community_media?id=eq.${encodeURIComponent(id)}&select=image_b64,mime_type`);
      const row = rows && rows[0];
      if (!row?.image_b64) return new Response('not found', { status: 404 });
      return new Response(Buffer.from(row.image_b64, 'base64'), {
        status: 200,
        headers: { 'Content-Type': row.mime_type || 'image/jpeg', 'Cache-Control': 'public, max-age=86400, immutable' },
      });
    }

    if (type === 'giveaway') {
      const rows = id ? await sb(`giveaways?id=eq.${encodeURIComponent(id)}&select=*`) : [];
      const g = rows && rows[0];
      if (!g) return new Response('giveaway not found', { status: 404 });
      const ended = g.status === 'ended';
      const cancelled = g.status === 'cancelled';
      const mystery = Boolean(g.mystery) && !ended && !cancelled;
      const winCount = ended ? (Array.isArray(g.winners) ? g.winners.length : 0) : Number(g.winner_count || 1);
      const topTag = ended ? 'GIVEAWAY COMPLETE' : cancelled ? 'GIVEAWAY CANCELLED' : mystery ? 'MYSTERY GIVEAWAY' : 'COMMUNITY GIVEAWAY';
      const accent = ended ? '#34d399' : cancelled ? '#f43f5e' : safeHex(g.design?.accent || (g.color ? `#${(Number(g.color) & 0xffffff).toString(16).padStart(6, '0')}` : '#ffb703'));
      return await renderPosterGif({
        topTag,
        title: g.title || 'Giveaway',
        subtitle: g.description || '',
        boxLabel: mystery ? 'MYSTERY REWARD' : 'THE PRIZE',
        boxValue: mystery ? 'HIDDEN UNTIL TIMER ENDS' : String(g.reward || 'PRIZE TBA'),
        footerNote: ended ? `${winCount} WINNER${winCount === 1 ? '' : 'S'} DRAWN` : `${winCount} WINNER SLOT${winCount === 1 ? '' : 'S'}`,
        ctaText: ended ? 'RESULTS POSTED BELOW' : cancelled ? 'GIVEAWAY CLOSED' : 'TAP ENTER BELOW TO JOIN',
        status: g.status,
        accent,
        design: g.design || {},
        artUrl: /^https?:\/\//i.test(String(g.banner_url || '')) ? g.banner_url : '',
      });
    }

    if (type === 'winner') {
      const rows = id ? await sb(`giveaways?id=eq.${encodeURIComponent(id)}&select=*`) : [];
      const g = rows && rows[0];
      if (!g) return new Response('giveaway not found', { status: 404 });
      return await renderWinnerCardGif(g);
    }

    if (type === 'event') {
      const rows = id ? await sb(`server_events?id=eq.${encodeURIComponent(id)}&select=*`) : [];
      const ev = rows && rows[0];
      if (!ev) return new Response('event not found', { status: 404 });
      const cfg = ev.config || {};
      const phaseTag = ev.mode === 'contest'
        ? (ev.phase === 'submissions' ? 'ENTRIES OPEN' : ev.phase === 'voting' ? 'VOTING OPEN' : 'ENDED')
        : (ev.status === 'ended' ? 'ENDED' : ev.mode === 'live' ? 'UPCOMING' : 'LIVE NOW');
      const topTag = ev.mode === 'festival' ? `FESTIVAL  |  ${phaseTag}` : ev.mode === 'live' ? `LIVE EVENT  |  ${phaseTag}` : `CONTEST  |  ${phaseTag}`;
      const boxLabel = ev.mode === 'contest' ? 'CONTEST PRIZE' : ev.mode === 'festival' ? 'FESTIVAL GOAL' : 'EVENT LOCATION';
      const boxValue = ev.mode === 'contest'
        ? (cfg.prize || 'COMMUNITY ENTRIES WELCOME')
        : ev.mode === 'festival'
          ? `COLLECT ${cfg.stamps_needed || 3} STAMPS`
          : (cfg.location || 'DISCORD SERVER');
      const ctaText = ev.mode === 'live'
        ? 'TAP GOING OR MAYBE BELOW TO RSVP'
        : ev.mode === 'festival'
          ? 'JOIN THE FESTIVAL & COLLECT STAMPS'
          : ev.phase === 'voting'
            ? 'VOTE FOR YOUR FAVORITES IN THE GALLERY'
            : ev.status === 'ended'
              ? 'CONTEST COMPLETE'
              : 'TAP SUBMIT ENTRY BELOW TO COMPETE';
      const accent = safeHex(ev.design?.accent || (ev.color ? `#${(Number(ev.color) & 0xffffff).toString(16).padStart(6, '0')}` : '#c084fc'));
      return await renderPosterGif({
        topTag,
        title: ev.title || 'Server Event',
        subtitle: ev.description || '',
        boxLabel,
        boxValue,
        footerNote: ev.mode === 'contest' ? `${String(cfg.voting_mode || 'community').toUpperCase()} JUDGING` : ev.mode === 'festival' ? 'SERVER-WIDE FESTIVAL' : 'COMMUNITY HANGOUT',
        ctaText,
        status: ev.status,
        accent,
        design: ev.design || {},
        artUrl: /^https?:\/\//i.test(String(ev.banner_url || '')) ? ev.banner_url : '',
      });
    }

    if (type === 'podium') {
      const rows = id ? await sb(`server_events?id=eq.${encodeURIComponent(id)}&select=*`) : [];
      const ev = rows && rows[0];
      if (!ev) return new Response('event not found', { status: 404 });
      return await renderPodiumGif(ev);
    }

    return new Response('invalid type', { status: 400 });
  } catch (err) {
    return new Response(`Poster error: ${err?.message || String(err)}`, { status: 500 });
  }
}
