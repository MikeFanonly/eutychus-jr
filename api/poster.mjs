// Animated Community Poster, Winner Celebration & Contest Podium GIF Engine v2 for Eutychus Jr.
// Built on @napi-rs/canvas + gifenc: 6 templates, full label overrides, mobile-sized layouts,
// flexible artwork/mascot/decor positioning, background inheritance, and direct Buffer exports
// so Discord permanently hosts finished GIFs without bloating Supabase storage.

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

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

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
  'sakura-dusk':   { tag: 'SAKURA DUSK',   stops: ['#3b1230', '#1c0b1e', '#4a1d3d'], head: ['#831843', '#be185d', '#6b21a8'], accent: '#f9a8d4', tape: 'rgba(249, 168, 212, 0.80)' },
  'ocean-neon':    { tag: 'OCEAN NEON',    stops: ['#082f49', '#0b132b', '#0f766e'], head: ['#0c4a6e', '#0369a1', '#115e59'], accent: '#22d3ee', tape: 'rgba(34, 211, 238, 0.78)' },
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

function hexLuminance(hex) {
  const c = safeHex(hex, '#ffffff');
  const r = parseInt(c.slice(1, 3), 16) / 255;
  const g = parseInt(c.slice(3, 5), 16) / 255;
  const b = parseInt(c.slice(5, 7), 16) / 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function hexRgba(hex, a) {
  const c = safeHex(hex, '#ffb703');
  return `rgba(${parseInt(c.slice(1, 3), 16)},${parseInt(c.slice(3, 5), 16)},${parseInt(c.slice(5, 7), 16)},${a})`;
}

// Guarantees readable ink on Parchment Journal (fixes invisible white text on cream paper!)
function resolveTextColor(raw, template) {
  const c = safeHex(raw, template === 'journal' ? '#1c1205' : '#fff8eb');
  if (template === 'journal' && hexLuminance(c) > 0.72) return '#1c1205';
  if (template !== 'journal' && hexLuminance(c) < 0.18) return '#fff8eb';
  return c;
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

// ===== DRAWING HELPERS =====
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

function drawCover(ctx, img, x, y, w, h, focus = 'center') {
  const sc = Math.max(w / img.width, h / img.height);
  const dw = img.width * sc;
  const dh = img.height * sc;
  const fy = focus === 'top' ? 0.14 : focus === 'bottom' ? 0.86 : 0.5;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) * fy, dw, dh);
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

function drawDecorIcon(ctx, kind, cx, cy, size, accent, t) {
  if (!kind || kind === 'none') return;
  const phase = t * Math.PI * 2;
  const bob = Math.sin(phase * 2) * 3;
  ctx.save();
  if (kind === 'cheese') {
    const spinX = Math.cos(phase);
    ctx.translate(cx, cy + bob);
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
  } else if (kind === 'sparkles') {
    drawStar(ctx, cx, cy + bob, size * 0.42, '#ffe066', 0.95);
    drawStar(ctx, cx - size * 0.36, cy - size * 0.24 - bob * 0.6, size * 0.22, accent, 0.85);
    drawStar(ctx, cx + size * 0.34, cy + size * 0.22, size * 0.2, '#ffffff', 0.85);
  } else if (kind === 'crown') {
    ctx.translate(cx, cy + bob);
    const s = size / 56;
    ctx.scale(s, s);
    ctx.fillStyle = '#ffe066';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-22, 12); ctx.lineTo(-24, -10); ctx.lineTo(-10, 2); ctx.lineTo(0, -16);
    ctx.lineTo(10, 2); ctx.lineTo(24, -10); ctx.lineTo(22, 12); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f59e0b'; ctx.fillRect(-22, 11, 44, 7);
    ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.arc(0, 4, 3.6, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'star') {
    ctx.translate(cx, cy + bob);
    ctx.rotate(Math.sin(phase) * 0.16);
    ctx.fillStyle = '#ffe066';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? size * 0.48 : size * 0.22;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (kind === 'heart') {
    ctx.translate(cx, cy + bob);
    const sc = (size / 42) * (1 + Math.sin(phase * 2) * 0.08);
    ctx.scale(sc, sc);
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.bezierCurveTo(-20, 2, -22, -14, -9, -15);
    ctx.bezierCurveTo(-2, -16, 0, -9, 0, -9);
    ctx.bezierCurveTo(0, -9, 2, -16, 9, -15);
    ctx.bezierCurveTo(22, -14, 20, 2, 0, 14);
    ctx.closePath(); ctx.fill();
  } else if (kind === 'trophy') {
    ctx.translate(cx, cy + bob);
    const s = size / 56;
    ctx.scale(s, s);
    ctx.fillStyle = '#ffe066'; ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-16, -16); ctx.lineTo(16, -16); ctx.lineTo(14, 2);
    ctx.quadraticCurveTo(10, 12, 0, 12); ctx.quadraticCurveTo(-10, 12, -14, 2); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillRect(-4, 12, 8, 8);
    roundRect(ctx, -14, 19, 28, 6, 3); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawPattern(ctx, W, H, pattern, col, t) {
  if (!pattern || pattern === 'off') return;
  ctx.save();
  if (pattern === 'stripes') {
    const sp = 32, sh = t * sp;
    ctx.strokeStyle = hexRgba(col, 0.11);
    ctx.lineWidth = 2;
    for (let i = -H - sp; i < W + H + sp; i += sp) {
      ctx.beginPath(); ctx.moveTo(i + sh, 0); ctx.lineTo(i + sh - 170, H); ctx.stroke();
    }
  } else if (pattern === 'grid') {
    const st = 32, sh = t * st;
    ctx.strokeStyle = hexRgba(col, 0.11);
    ctx.lineWidth = 1;
    for (let gx = -st + sh; gx < W + st; gx += st) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
    for (let gy = -st + sh; gy < H + st; gy += st) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
  } else if (pattern === 'bubbles') {
    const pts = [[0.1, 0.22, 22], [0.88, 0.18, 18], [0.22, 0.8, 28], [0.76, 0.68, 20], [0.52, 0.42, 16], [0.92, 0.85, 24]];
    ctx.fillStyle = hexRgba(col, 0.10);
    ctx.strokeStyle = hexRgba(col, 0.20);
    ctx.lineWidth = 1.5;
    for (const [px, py, r] of pts) {
      const cy = ((py * H) - t * 36 + H) % H;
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
      ctx.beginPath(); ctx.arc(34 + i * 54, 58 + Math.sin(i * 1.1) * 4, 4, 0, Math.PI * 2); ctx.fill();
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
      ctx.beginPath(); ctx.arc(sx, sy, 2 + (i % 3), 0, Math.PI * 2); ctx.fill();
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
      drawStar(ctx, sx, sy, 3.8 + (i % 3), '#ffe066', 0.36);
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
  const holo = ctx.createLinearGradient(sweepX - 80, 0, sweepX + 80, H);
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

function drawOuterBorder(ctx, W, H, accent, foil, template, phase) {
  const rad = template === 'arcade' ? 30 : 24;
  roundRect(ctx, 4, 4, W - 8, H - 8, rad);
  ctx.lineWidth = foil === 'rainbow' ? 5.5 : template === 'minimal' ? 3 : 4.5;
  const fOff = Math.sin(phase) * 160;
  const bGrad = ctx.createLinearGradient(fOff, 0, W + fOff, H);
  if (foil === 'rainbow') {
    bGrad.addColorStop(0, '#ffe066');
    bGrad.addColorStop(0.35, '#f472b6');
    bGrad.addColorStop(0.7, '#38bdf8');
    bGrad.addColorStop(1, '#ffe066');
  } else if (template === 'minimal') {
    bGrad.addColorStop(0, hexRgba(accent, 0.85));
    bGrad.addColorStop(1, hexRgba(accent, 0.35));
  } else {
    bGrad.addColorStop(0, '#fb8500');
    bGrad.addColorStop(0.5, '#ffe066');
    bGrad.addColorStop(1, accent);
  }
  ctx.strokeStyle = bGrad;
  ctx.stroke();
}

function drawTemplateShell(ctx, W, H, { template, theme, accent, pattern, dim, bgImg, bgFocus, topTag, cornerTag, t, phase, font }) {
  if (template === 'journal') {
    const cover = ctx.createLinearGradient(0, 0, W, H);
    cover.addColorStop(0, theme.head[0]); cover.addColorStop(0.5, theme.head[1]); cover.addColorStop(1, theme.head[2]);
    ctx.fillStyle = cover; ctx.fillRect(0, 0, W, H);

    roundRect(ctx, 20, 14, W - 40, H - 28, 18);
    const paper = ctx.createLinearGradient(0, 14, 0, H - 14);
    paper.addColorStop(0, '#FFFDF5'); paper.addColorStop(1, '#FEF3C7');
    ctx.fillStyle = paper; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = accent; ctx.stroke();

    if (bgImg) {
      ctx.save();
      roundRect(ctx, 20, 14, W - 40, H - 28, 18);
      ctx.clip();
      ctx.globalAlpha = Math.max(0.08, Math.min(0.45, (100 - dim) / 170));
      drawCover(ctx, bgImg, 20, 14, W - 40, H - 28, bgFocus);
      ctx.restore();
    }

    ctx.strokeStyle = 'rgba(217, 155, 60, 0.24)'; ctx.lineWidth = 1.5;
    for (let y = 94; y < H - 30; y += 38) { ctx.beginPath(); ctx.moveTo(72, y); ctx.lineTo(W - 32, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.40)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(72, 16); ctx.lineTo(72, H - 16); ctx.stroke();

    for (let ry = 50; ry < H - 36; ry += 48) {
      ctx.fillStyle = '#92400E'; ctx.beginPath(); ctx.arc(46, ry, 7, 0, Math.PI * 2); ctx.fill();
      const ringG = ctx.createLinearGradient(12, ry - 4, 46, ry + 4);
      ringG.addColorStop(0, '#FBBF24'); ringG.addColorStop(0.5, '#FEF08A'); ringG.addColorStop(1, '#D97706');
      ctx.strokeStyle = ringG; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(12, ry); ctx.lineTo(44, ry); ctx.stroke();
    }

    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    if (topTag) {
      ctx.font = `700 13.5px "${font}"`;
      const pw = Math.min(340, ctx.measureText(topTag).width + 28);
      roundRect(ctx, 86, 30, pw, 30, 15);
      ctx.fillStyle = accent; ctx.fill();
      ctx.fillStyle = hexLuminance(accent) > 0.55 ? '#1c1005' : '#ffffff';
      ctx.fillText(topTag, 100, 45.5);
    }
    if (cornerTag) {
      ctx.font = `700 12px "${font}"`;
      const sw = ctx.measureText(cornerTag).width + 22;
      roundRect(ctx, W - sw - 34, 30, sw, 30, 15);
      ctx.fillStyle = 'rgba(120, 53, 15, 0.11)'; ctx.fill();
      ctx.lineWidth = 1.6; ctx.strokeStyle = accent; ctx.stroke();
      ctx.fillStyle = '#78350F';
      ctx.fillText(cornerTag, W - sw - 23, 45.5);
    }
    return { padL: 86, padR: 34, topY: 76, isLight: true };
  }

  // Dark base (foil, glass, arcade, wanted, minimal)
  const bg = ctx.createLinearGradient(0, 0, W, H);
  if (template === 'wanted') {
    bg.addColorStop(0, '#2a1b10'); bg.addColorStop(0.5, '#170f09'); bg.addColorStop(1, '#362111');
  } else if (template === 'arcade') {
    bg.addColorStop(0, '#090d1a'); bg.addColorStop(0.55, '#111827'); bg.addColorStop(1, '#1e1b4b');
  } else {
    bg.addColorStop(0, theme.stops[0]); bg.addColorStop(0.55, theme.stops[1]); bg.addColorStop(1, theme.stops[2]);
  }
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  if (bgImg) {
    ctx.save();
    ctx.globalAlpha = template === 'glass' ? 0.92 : 0.34;
    drawCover(ctx, bgImg, 0, 0, W, H, bgFocus);
    ctx.restore();
    const overlayAlpha = template === 'glass' ? Math.max(0.18, Math.min(0.75, dim / 115)) : Math.max(0.2, Math.min(0.85, dim / 100));
    ctx.fillStyle = `rgba(9, 6, 4, ${overlayAlpha.toFixed(2)})`;
    ctx.fillRect(0, 0, W, H);
  }

  drawPattern(ctx, W, H, template === 'minimal' && pattern === 'stripes' ? 'off' : pattern, accent, t);
  if (template !== 'minimal') drawParticles(ctx, W, H, theme, t);

  if (template === 'foil') {
    const headGrad = ctx.createLinearGradient(0, 0, W, 0);
    headGrad.addColorStop(0, theme.head[0]); headGrad.addColorStop(0.5, theme.head[1]); headGrad.addColorStop(1, theme.head[2]);
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 54);
    ctx.quadraticCurveTo(W * 0.85, 65, W * 0.72, 54);
    ctx.quadraticCurveTo(W * 0.56, 44, W * 0.42, 56);
    ctx.quadraticCurveTo(W * 0.25, 66, W * 0.12, 54);
    ctx.quadraticCurveTo(W * 0.05, 48, 0, 56);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = accent; ctx.lineWidth = 2.4; ctx.stroke();

    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    if (topTag) {
      ctx.fillStyle = '#fff8eb';
      ctx.font = `700 17px "${font}"`;
      ctx.fillText(topTag, 26, 27);
    }
    if (cornerTag) {
      ctx.font = `700 12.5px "${font}"`;
      const pw = ctx.measureText(cornerTag).width + 24;
      roundRect(ctx, W - pw - 22, 13, pw, 28, 14);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.52)'; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = accent; ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillStyle = '#ffe066';
      ctx.fillText(cornerTag, W - pw / 2 - 22, 27);
    }
    return { padL: 28, padR: 28, topY: 74, isLight: false };
  }

  if (template === 'arcade') {
    // Cyber Arcade HUD bezel
    roundRect(ctx, 14, 14, W - 28, H - 28, 22);
    ctx.lineWidth = 2; ctx.strokeStyle = hexRgba(accent, 0.55); ctx.stroke();
    ctx.fillStyle = Math.sin(phase) > -0.2 ? '#34d399' : '#065f46';
    ctx.beginPath(); ctx.arc(38, 38, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    if (topTag) {
      ctx.fillStyle = accent; ctx.font = `700 15.5px "${font}"`;
      ctx.fillText(topTag, 54, 38);
    }
    if (cornerTag) {
      ctx.textAlign = 'right'; ctx.fillStyle = '#ffe066'; ctx.font = `700 13px "${font}"`;
      ctx.fillText(`[ ${cornerTag} ]`, W - 30, 38);
    }
    ctx.strokeStyle = hexRgba(accent, 0.35); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(24, 58); ctx.lineTo(W - 24, 58); ctx.stroke();
    return { padL: 32, padR: 32, topY: 72, isLight: false };
  }

  if (template === 'wanted') {
    roundRect(ctx, 16, 16, W - 32, H - 32, 16);
    ctx.lineWidth = 2; ctx.strokeStyle = hexRgba(accent, 0.55); ctx.stroke();
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe066';
    ctx.font = `700 22px "${font}"`;
    ctx.fillText((topTag || 'WANTED').split('').join(' '), W / 2, 42);
    ctx.strokeStyle = hexRgba(accent, 0.45); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(40, 62); ctx.lineTo(W - 40, 62); ctx.stroke();
    return { padL: 34, padR: 34, topY: 74, isLight: false };
  }

  // glass or minimal
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  if (topTag) {
    ctx.font = `700 13.5px "${font}"`;
    const pw = Math.min(360, ctx.measureText(topTag).width + 28);
    roundRect(ctx, 28, 24, pw, 30, 15);
    ctx.fillStyle = template === 'glass' ? 'rgba(12, 10, 8, 0.72)' : hexRgba(accent, 0.22);
    ctx.fill();
    ctx.lineWidth = 1.6; ctx.strokeStyle = accent; ctx.stroke();
    ctx.fillStyle = '#ffe066';
    ctx.fillText(topTag, 42, 39.5);
  }
  if (cornerTag) {
    ctx.font = `700 12px "${font}"`;
    const cw = ctx.measureText(cornerTag).width + 24;
    roundRect(ctx, W - cw - 28, 24, cw, 30, 15);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)'; ctx.fill();
    ctx.lineWidth = 1.4; ctx.strokeStyle = hexRgba(accent, 0.65); ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff8eb';
    ctx.fillText(cornerTag, W - cw / 2 - 28, 39.5);
  }
  return { padL: 28, padR: 28, topY: 70, isLight: false };
}

function drawMascotAndDecor(ctx, W, H, { mascotImg, decor, decorPos, accent, topY, t, phase }) {
  if (decorPos === 'hidden' || (!mascotImg && (!decor || decor === 'none'))) return;
  const hop = Math.abs(Math.sin(phase)) * 6;
  let mx = W - 66, my = H - 86;
  let dx = W - 134, dy = H - 70;
  if (decorPos === 'bottom-left') {
    mx = 66; my = H - 86;
    dx = 134; dy = H - 70;
  } else if (decorPos === 'top-right') {
    mx = W - 66; my = topY + 46;
    dx = W - 130; dy = topY + 48;
  }
  if (mascotImg) {
    ctx.save();
    ctx.translate(mx, my - hop);
    ctx.rotate(Math.sin(phase * 2) * 0.1);
    ctx.drawImage(mascotImg, -38, -38, 76, 76);
    ctx.restore();
  } else {
    dx = mx; dy = my + 4;
  }
  if (decor && decor !== 'none') {
    drawDecorIcon(ctx, decor, dx, dy, 40, accent, t);
  }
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

function encodeGifBytes(rawFrames, W, H, delay = 115) {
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
  return Buffer.from(gif.bytes());
}

// ===== 1. MAIN POSTER ENGINE (6 Templates, Bigger Mobile Proportions, Full Label Overrides) =====
async function renderPosterBytes(cfg) {
  const font = await ensureFont();
  const d = cfg.design || {};
  const template = ['foil', 'journal', 'glass', 'arcade', 'wanted', 'minimal'].includes(d.template) ? d.template : 'foil';
  const theme = resolveTheme(d.theme || 'auto');
  const accent = safeHex(d.accent || cfg.accent, theme.accent);
  const textCol = resolveTextColor(d.text_color, template);
  const pattern = d.pattern || 'stripes';
  const foil = d.foil || (cfg.status === 'ended' ? 'rainbow' : 'gold');
  const dim = Math.max(0, Math.min(85, Number(d.dim ?? 42)));
  const mascotKey = d.mascot ?? 'mouse';
  const decor = d.decor ?? 'sparkles';
  const decorPos = d.decor_pos || 'bottom-right';
  const artLayout = d.art_layout || (template === 'glass' ? 'full' : (template === 'journal' || template === 'wanted') ? 'polaroid' : 'top');
  const artFocus = d.art_focus || 'center';
  const textAlign = d.text_align === 'center' ? 'center' : 'left';

  const topTag = (d.top_tag !== undefined && String(d.top_tag).trim() !== '')
    ? (String(d.top_tag).trim().toLowerCase() === 'off' ? '' : String(d.top_tag).trim().toUpperCase())
    : cfg.topTag;
  const cornerTag = (d.corner_tag !== undefined && String(d.corner_tag).trim() !== '')
    ? (String(d.corner_tag).trim().toLowerCase() === 'off' ? '' : String(d.corner_tag).trim().toUpperCase())
    : theme.tag;
  const boxLabel = (d.box_label && String(d.box_label).trim()) ? String(d.box_label).trim().toUpperCase() : cfg.boxLabel;
  const boxValue = (d.box_value && String(d.box_value).trim()) ? String(d.box_value).trim() : cfg.boxValue;
  const footerNote = (d.footer_note && String(d.footer_note).trim()) ? String(d.footer_note).trim().toUpperCase() : cfg.footerNote;
  const ctaText = d.cta_text !== undefined
    ? (String(d.cta_text).trim().toLowerCase() === 'off' ? '' : String(d.cta_text).trim().toUpperCase())
    : cfg.ctaText;
  const watermark = d.watermark !== undefined
    ? (String(d.watermark).trim().toLowerCase() === 'off' ? '' : String(d.watermark).trim().toUpperCase())
    : "MIKE'S FANCLUB";

  const [artImg, mascotImg] = await Promise.all([
    d.media_id ? loadMediaImage(d.media_id) : (cfg.artUrl ? fetchImageSafe(cfg.artUrl) : Promise.resolve(null)),
    mascotKey !== 'none' && MASCOTS[mascotKey] ? fetchImageSafe(MASCOTS[mascotKey]) : Promise.resolve(null),
  ]);

  const hasTopArt = Boolean(artImg && (artLayout === 'top' || artLayout === 'polaroid'));
  const hasSplitArt = Boolean(artImg && (artLayout === 'left' || artLayout === 'right'));
  const W = 640;
  const H = hasTopArt ? 600 : (template === 'journal' ? 540 : 480);

  const FRAMES = 8;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const rawFrames = [];

  for (let f = 0; f < FRAMES; f++) {
    const t = f / FRAMES;
    const phase = t * Math.PI * 2;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    roundRect(ctx, 4, 4, W - 8, H - 8, template === 'arcade' ? 30 : 24);
    ctx.clip();

    const bgImgForShell = artImg && (artLayout === 'full' || template === 'glass' || !hasSplitArt) ? artImg : null;
    const shell = drawTemplateShell(ctx, W, H, {
      template, theme, accent, pattern, dim,
      bgImg: bgImgForShell, bgFocus: artFocus,
      topTag, cornerTag, t, phase, font,
    });

    const isLight = shell.isLight;
    let contentX = shell.padL;
    let contentW = W - shell.padL - shell.padR;
    let curY = shell.topY;

    // 1. Render foreground artwork panel if top / polaroid / left / right
    if (artImg && artLayout === 'top') {
      const ah = 212;
      ctx.save();
      roundRect(ctx, contentX, curY, contentW, ah, 18);
      ctx.clip();
      drawCover(ctx, artImg, contentX, curY, contentW, ah, artFocus);
      ctx.restore();
      roundRect(ctx, contentX, curY, contentW, ah, 18);
      ctx.lineWidth = 2.6; ctx.strokeStyle = hexRgba(accent, 0.85); ctx.stroke();
      drawStar(ctx, contentX + 14, curY + 14, 7, '#ffe066', 0.4 + 0.6 * Math.abs(Math.sin(phase)));
      curY += ah + 20;
    } else if (artImg && artLayout === 'polaroid') {
      const ah = 200;
      const fx = contentX + 10, fw = contentW - 20, fy = curY + 8;
      ctx.save();
      ctx.translate(fx + fw / 2, fy + ah / 2);
      ctx.rotate(template === 'wanted' ? -0.025 : 0.015);
      roundRect(ctx, -fw / 2 - 8, -ah / 2 - 8, fw + 16, ah + 22, 12);
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.strokeStyle = '#d6c199'; ctx.lineWidth = 2; ctx.stroke();
      ctx.save();
      roundRect(ctx, -fw / 2, -ah / 2, fw, ah, 8);
      ctx.clip();
      drawCover(ctx, artImg, -fw / 2, -ah / 2, fw, ah, artFocus);
      ctx.restore();
      ctx.fillStyle = theme.tape || 'rgba(255,183,3,0.75)';
      ctx.fillRect(-44, -ah / 2 - 17, 88, 19);
      ctx.restore();
      curY += ah + 34;
    } else if (hasSplitArt) {
      const splitW = 224;
      const splitH = H - curY - 68;
      const ax = artLayout === 'left' ? contentX : (W - shell.padR - splitW);
      ctx.save();
      roundRect(ctx, ax, curY + 6, splitW, splitH, 18);
      ctx.clip();
      drawCover(ctx, artImg, ax, curY + 6, splitW, splitH, artFocus);
      ctx.restore();
      roundRect(ctx, ax, curY + 6, splitW, splitH, 18);
      ctx.lineWidth = 2.6; ctx.strokeStyle = hexRgba(accent, 0.85); ctx.stroke();
      if (artLayout === 'left') {
        contentX = ax + splitW + 18;
        contentW = W - shell.padR - contentX;
      } else {
        contentW = ax - contentX - 18;
      }
      curY += 16;
    } else if (template === 'glass') {
      curY += 22;
    } else {
      curY += 16;
    }

    // Optional frosted glass panel behind text for `glass` template
    let innerX = contentX;
    let innerW = contentW;
    if (template === 'glass' && !hasSplitArt) {
      const gH = H - curY - 46;
      roundRect(ctx, contentX, curY, contentW, gH, 22);
      ctx.fillStyle = 'rgba(12, 10, 8, 0.68)';
      ctx.fill();
      ctx.lineWidth = 1.8; ctx.strokeStyle = hexRgba(accent, 0.65); ctx.stroke();
      innerX = contentX + 22;
      innerW = contentW - 44;
      curY += 20;
    }

    // Reserve room if mascot/decor sits on the bottom-right or bottom-left
    const hasDecor = decorPos !== 'hidden' && (Boolean(mascotImg) || (decor && decor !== 'none'));
    const textAnchorX = textAlign === 'center' ? innerX + innerW / 2 : innerX;
    ctx.textAlign = textAlign;
    ctx.textBaseline = 'alphabetic';

    // Title (big, crisp, mobile-readable!)
    ctx.fillStyle = textCol;
    const tFontSz = hasSplitArt ? 28 : 36;
    ctx.font = `700 ${tFontSz}px "${font}"`;
    const tLines = wrapLines(ctx, String(cfg.title || 'GIVEAWAY').toUpperCase(), innerW, 2);
    tLines.forEach((ln, i) => ctx.fillText(ln, textAnchorX, curY + tFontSz - 4 + i * (tFontSz + 6)));
    curY += tLines.length * (tFontSz + 6) + 8;

    // Subtitle
    if (cfg.subtitle) {
      ctx.fillStyle = isLight ? '#6b3b12' : '#e6d5bf';
      ctx.font = `700 17px "${font}"`;
      const sLines = wrapLines(ctx, cfg.subtitle, innerW, 2);
      sLines.forEach((ln, i) => ctx.fillText(ln, textAnchorX, curY + 14 + i * 22));
      curY += sLines.length * 22 + 16;
    } else {
      curY += 10;
    }

    // Highlight Prize / Info Box
    const boxH = 114;
    const reserveRight = hasDecor && decorPos === 'bottom-right' && !hasSplitArt && template !== 'glass' ? 116 : 0;
    const reserveLeft = hasDecor && decorPos === 'bottom-left' && !hasSplitArt && template !== 'glass' ? 116 : 0;
    const bx = innerX + reserveLeft;
    const bw = Math.max(240, innerW - reserveRight - reserveLeft);

    roundRect(ctx, bx, curY, bw, boxH, 18);
    ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.88)' : 'rgba(0, 0, 0, 0.50)';
    ctx.fill();
    ctx.lineWidth = 2.2; ctx.strokeStyle = hexRgba(accent, 0.78); ctx.stroke();

    const boxAnchorX = textAlign === 'center' ? bx + bw / 2 : bx + 18;
    ctx.textAlign = textAlign;
    ctx.fillStyle = isLight ? '#b45309' : accent;
    ctx.font = `700 13px "${font}"`;
    ctx.fillText(boxLabel, boxAnchorX, curY + 28);

    ctx.fillStyle = isLight ? '#1c1205' : '#ffe066';
    const fittedVal = fitShrink(ctx, boxValue, bw - 36, 28, 16, font);
    ctx.fillText(fittedVal.text, boxAnchorX, curY + 68);

    ctx.fillStyle = isLight ? '#78350F' : '#cbb69d';
    ctx.font = `700 13.5px "${font}"`;
    const fittedFoot = fitShrink(ctx, footerNote, bw - 36, 13.5, 11, font);
    ctx.fillText(fittedFoot.text, boxAnchorX, curY + 96);

    // Mascot & optional Decor
    drawMascotAndDecor(ctx, W, H, { mascotImg, decor, decorPos, accent, topY: shell.topY, t, phase });

    // Bottom CTA & Watermark
    const botY = H - 28;
    if (ctaText) {
      ctx.textAlign = 'left';
      ctx.fillStyle = isLight ? '#92400E' : hexRgba(accent, 0.96);
      ctx.font = `700 14px "${font}"`;
      ctx.fillText(ctaText, shell.padL, botY);
    }
    if (watermark) {
      ctx.textAlign = 'right';
      ctx.fillStyle = isLight ? 'rgba(120, 53, 15, 0.65)' : 'rgba(255, 248, 235, 0.56)';
      ctx.font = `700 11.5px "${font}"`;
      ctx.fillText(watermark, W - shell.padR, botY);
    }

    drawFoilSweep(ctx, W, H, foil, accent, t);
    ctx.restore();
    drawOuterBorder(ctx, W, H, accent, foil, template, phase);
    rawFrames.push(new Uint8Array(ctx.getImageData(0, 0, W, H).data));
  }

  return encodeGifBytes(rawFrames, W, H, 115);
}

// ===== 2. SHARED WINNER CELEBRATION CARD ENGINE (Full Customization + Background Inheritance!) =====
async function renderWinnerBytes(gw) {
  const font = await ensureFont();
  const mainD = gw.design || {};
  const wd = (mainD.winner && typeof mainD.winner === 'object') ? mainD.winner : {};
  const template = ['foil', 'journal', 'glass', 'arcade', 'wanted', 'minimal'].includes(wd.template) ? wd.template : (mainD.template || 'foil');
  const theme = resolveTheme(wd.theme || mainD.theme || 'auto');
  const accent = safeHex(wd.accent || '#ffe066', '#ffe066');
  const textCol = resolveTextColor(wd.text_color, template);
  const pattern = wd.pattern || 'stripes';
  const foil = wd.foil || 'rainbow';
  const dim = Math.max(0, Math.min(85, Number(wd.dim ?? 46)));
  const mascotKey = wd.mascot ?? 'king';
  const decor = wd.decor ?? 'sparkles';
  const decorPos = wd.decor_pos || 'bottom-right';
  const inheritBg = wd.inherit_bg !== false;
  const mediaId = wd.media_id || (inheritBg ? mainD.media_id : '');

  const winnerIds = Array.isArray(gw.winners) ? gw.winners : [];
  const displayIds = winnerIds.slice(0, 6);
  const extraCount = Math.max(0, winnerIds.length - displayIds.length);

  const [profiles, bgImg, mascotImg] = await Promise.all([
    Promise.all(displayIds.map((uid) => fetchDiscordProfile(gw.guild_id, uid, 'Winner'))),
    mediaId ? loadMediaImage(mediaId) : Promise.resolve(null),
    mascotKey !== 'none' && MASCOTS[mascotKey] ? fetchImageSafe(MASCOTS[mascotKey]) : Promise.resolve(null),
  ]);

  const single = profiles.length <= 1;
  const W = 640;
  const H = single ? 430 : (profiles.length <= 3 ? 450 : 540);
  const FRAMES = 8;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const rawFrames = [];

  const headerTag = (wd.header_tag && String(wd.header_tag).trim())
    ? String(wd.header_tag).trim().toUpperCase()
    : (single ? 'GIVEAWAY WINNER!' : `GIVEAWAY WINNERS (${winnerIds.length})!`);
  const cornerTag = (wd.corner_tag !== undefined && String(wd.corner_tag).trim() !== '')
    ? (String(wd.corner_tag).trim().toLowerCase() === 'off' ? '' : String(wd.corner_tag).trim().toUpperCase())
    : 'CONGRATULATIONS';
  const subHeader = (wd.sub_header && String(wd.sub_header).trim()) ? String(wd.sub_header).trim().toUpperCase() : String(gw.title || 'GIVEAWAY').toUpperCase();
  const prizeLabel = (wd.prize_label && String(wd.prize_label).trim()) ? String(wd.prize_label).trim().toUpperCase() : 'PRIZE WON';
  const footerNote = (wd.footer_note && String(wd.footer_note).trim()) ? String(wd.footer_note).trim() : 'Claim your prize from the host!';
  const multiFooter = (wd.multi_footer && String(wd.multi_footer).trim())
    ? String(wd.multi_footer).trim().toUpperCase()
    : (extraCount > 0 ? `+${extraCount} MORE WINNERS  |  CONGRATS EVERYONE!` : 'CONGRATS TO ALL OUR WINNERS!');
  const watermark = wd.watermark !== undefined
    ? (String(wd.watermark).trim().toLowerCase() === 'off' ? '' : String(wd.watermark).trim().toUpperCase())
    : "MIKE'S FANCLUB";

  for (let f = 0; f < FRAMES; f++) {
    const t = f / FRAMES;
    const phase = t * Math.PI * 2;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    roundRect(ctx, 4, 4, W - 8, H - 8, template === 'arcade' ? 30 : 24);
    ctx.clip();

    const shell = drawTemplateShell(ctx, W, H, {
      template, theme, accent, pattern, dim,
      bgImg, bgFocus: mainD.art_focus || 'center',
      topTag: headerTag, cornerTag, t, phase, font,
    });
    const isLight = shell.isLight;

    // Subtle celebration confetti
    const confetti = ['#ffe066', '#f472b6', '#38bdf8', '#34d399', '#fb923c'];
    for (let i = 0; i < 16; i++) {
      const cx = ((i * 89 + Math.sin(phase + i) * 14) % W + W) % W;
      const cy = (i * 47 + t * H) % H;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(phase + i);
      ctx.fillStyle = confetti[i % confetti.length]; ctx.globalAlpha = 0.42;
      ctx.fillRect(-4, -2, 8, 4); ctx.restore();
    }

    if (single) {
      const p = profiles[0] || { name: 'Winner', avatarImg: null };
      const avS = 196;
      const avX = shell.padL + 4;
      const avY = shell.topY + 46;

      // Soft aura behind avatar
      const aura = ctx.createRadialGradient(avX + avS / 2, avY + avS / 2, 18, avX + avS / 2, avY + avS / 2, 128);
      aura.addColorStop(0, hexRgba(accent, 0.48)); aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura; ctx.fillRect(avX - 24, avY - 24, avS + 48, avS + 48);

      ctx.save();
      if (template === 'wanted') {
        ctx.translate(avX + avS / 2, avY + avS / 2);
        ctx.rotate(-0.04);
        roundRect(ctx, -avS / 2 - 8, -avS / 2 - 8, avS + 16, avS + 26, 12);
        ctx.fillStyle = '#fffdf5'; ctx.fill();
        roundRect(ctx, -avS / 2, -avS / 2, avS, avS, 8);
        ctx.clip();
        if (p.avatarImg) drawCover(ctx, p.avatarImg, -avS / 2, -avS / 2, avS, avS);
      } else {
        roundRect(ctx, avX, avY, avS, avS, 32);
        ctx.clip();
        if (p.avatarImg) drawCover(ctx, p.avatarImg, avX, avY, avS, avS);
        else { ctx.fillStyle = '#24190d'; ctx.fillRect(avX, avY, avS, avS); }
      }
      ctx.restore();

      if (template !== 'wanted') {
        roundRect(ctx, avX - 2, avY - 2, avS + 4, avS + 4, 34);
        ctx.lineWidth = 4.5;
        const avGrad = ctx.createLinearGradient(avX, avY, avX + avS, avY + avS);
        avGrad.addColorStop(0, '#ffe066'); avGrad.addColorStop(0.5, accent); avGrad.addColorStop(1, '#38bdf8');
        ctx.strokeStyle = avGrad; ctx.stroke();
      }
      drawStar(ctx, avX + 14, avY + 14, 8, '#ffe066', 0.4 + 0.6 * Math.abs(Math.sin(phase)));

      const rx = avX + avS + 24;
      const rw = W - rx - shell.padR;
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = isLight ? '#b45309' : accent;
      ctx.font = `700 14px "${font}"`;
      const fSub = fitShrink(ctx, subHeader, rw, 14, 11, font);
      ctx.fillText(fSub.text, rx, avY + 26);

      ctx.fillStyle = textCol;
      const fName = fitShrink(ctx, p.name, rw, 38, 22, font);
      ctx.fillText(fName.text, rx, avY + 72);

      const boxY = avY + 92;
      roundRect(ctx, rx, boxY, rw, 116, 18);
      ctx.fillStyle = isLight ? 'rgba(255,255,255,0.88)' : 'rgba(0,0,0,0.52)';
      ctx.fill();
      ctx.strokeStyle = hexRgba(accent, 0.72); ctx.lineWidth = 2; ctx.stroke();

      ctx.fillStyle = isLight ? '#b45309' : '#bfa98e';
      ctx.font = `700 12.5px "${font}"`;
      ctx.fillText(prizeLabel, rx + 16, boxY + 28);

      ctx.fillStyle = isLight ? '#1c1205' : '#ffe066';
      const fPrize = fitShrink(ctx, String(gw.reward || 'PRIZE'), rw - 32, 26, 15, font);
      ctx.fillText(fPrize.text, rx + 16, boxY + 68);

      ctx.fillStyle = isLight ? '#15803d' : '#a7f3d0';
      const fNote = fitShrink(ctx, footerNote, rw - 32, 13.5, 11, font);
      ctx.fillText(fNote.text, rx + 16, boxY + 98);
    } else {
      // Multi-winner shared celebration card (2 to 6 avatars!)
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = textCol;
      const ft = fitShrink(ctx, `${subHeader}  |  ${String(gw.reward || 'PRIZE')}`, W - shell.padL - shell.padR, 21, 14, font);
      ctx.fillText(ft.text, W / 2, shell.topY + 28);

      const cols = profiles.length <= 3 ? profiles.length : 3;
      const rowsCount = Math.ceil(profiles.length / cols);
      const cellW = Math.min(188, Math.floor((W - shell.padL - shell.padR) / cols));
      const avS = rowsCount === 1 ? 132 : 104;
      const rowH = rowsCount === 1 ? 196 : 154;
      const startY = shell.topY + (rowsCount === 1 ? 66 : 48);

      profiles.forEach((p, idx) => {
        const row = Math.floor(idx / cols);
        const itemsInRow = row === rowsCount - 1 ? (profiles.length - row * cols) : cols;
        const col = idx % cols;
        const rowStartX = (W - itemsInRow * cellW) / 2;
        const cx = rowStartX + col * cellW + cellW / 2;
        const ay = startY + row * rowH;

        ctx.save();
        roundRect(ctx, cx - avS / 2, ay, avS, avS, 24);
        ctx.clip();
        if (p.avatarImg) drawCover(ctx, p.avatarImg, cx - avS / 2, ay, avS, avS);
        else { ctx.fillStyle = '#24190d'; ctx.fillRect(cx - avS / 2, ay, avS, avS); }
        ctx.restore();

        roundRect(ctx, cx - avS / 2 - 2, ay - 2, avS + 4, avS + 4, 26);
        ctx.lineWidth = 3.8; ctx.strokeStyle = idx % 2 === 0 ? accent : '#38bdf8'; ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = textCol;
        const fn = fitShrink(ctx, p.name, cellW - 14, 17, 12, font);
        ctx.fillText(fn.text, cx, ay + avS + 26);
      });

      ctx.textAlign = 'center';
      ctx.fillStyle = isLight ? '#92400E' : '#ffe066';
      ctx.font = `700 15px "${font}"`;
      ctx.fillText(multiFooter, W / 2, H - 56);
    }

    drawMascotAndDecor(ctx, W, H, { mascotImg, decor, decorPos, accent, topY: shell.topY, t, phase });

    if (watermark) {
      ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = isLight ? 'rgba(120, 53, 15, 0.65)' : 'rgba(255, 248, 235, 0.56)';
      ctx.font = `700 11.5px "${font}"`;
      ctx.fillText(watermark, W - shell.padR, H - 24);
    }

    drawFoilSweep(ctx, W, H, foil, accent, t);
    ctx.restore();
    drawOuterBorder(ctx, W, H, accent, foil, template, phase);
    rawFrames.push(new Uint8Array(ctx.getImageData(0, 0, W, H).data));
  }

  return encodeGifBytes(rawFrames, W, H, 110);
}

// ===== 3. ADAPTIVE CONTEST RESULTS / PODIUM CARD (1, 2, or 3 Winners + Full Studio Customization!) =====
async function renderPodiumBytes(ev) {
  const font = await ensureFont();
  const mainD = ev.design || {};
  const pd = (mainD.podium && typeof mainD.podium === 'object') ? mainD.podium : {};
  const template = ['foil', 'journal', 'glass', 'arcade', 'wanted', 'minimal'].includes(pd.template) ? pd.template : (mainD.template || 'foil');
  const theme = resolveTheme(pd.theme || mainD.theme || 'auto');
  const accent = safeHex(pd.accent || '#ffe066', '#ffe066');
  const textCol = resolveTextColor(pd.text_color, template);
  const pattern = pd.pattern || 'stripes';
  const foil = pd.foil || 'rainbow';
  const dim = Math.max(0, Math.min(85, Number(pd.dim ?? 46)));
  const mascotKey = pd.mascot ?? 'king';
  const decor = pd.decor ?? 'trophy';
  const decorPos = pd.decor_pos || 'bottom-right';
  const inheritBg = pd.inherit_bg !== false;
  const mediaId = pd.media_id || (inheritBg ? mainD.media_id : '');

  const [entries, votes, bgImg, mascotImg] = await Promise.all([
    sb(`event_entries?event_id=eq.${encodeURIComponent(ev.id)}&status=eq.approved&select=*`),
    sb(`event_votes?event_id=eq.${encodeURIComponent(ev.id)}&select=entry_id`),
    mediaId ? loadMediaImage(mediaId) : Promise.resolve(null),
    mascotKey !== 'none' && MASCOTS[mascotKey] ? fetchImageSafe(MASCOTS[mascotKey]) : Promise.resolve(null),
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
  const kingImg = await fetchImageSafe(MASCOTS.king);

  const W = 640, H = 470, FRAMES = 8;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const rawFrames = [];

  const headerTag = (pd.header_tag && String(pd.header_tag).trim()) ? String(pd.header_tag).trim().toUpperCase() : 'CONTEST RESULTS';
  const cornerTag = (pd.corner_tag !== undefined && String(pd.corner_tag).trim() !== '')
    ? (String(pd.corner_tag).trim().toLowerCase() === 'off' ? '' : String(pd.corner_tag).trim().toUpperCase())
    : theme.tag;
  const titleTxt = (pd.title_override && String(pd.title_override).trim()) ? String(pd.title_override).trim().toUpperCase() : String(ev.title || 'CONTEST').toUpperCase();
  const subNote = (pd.subtitle_note && String(pd.subtitle_note).trim()) ? String(pd.subtitle_note).trim() : (ev.config?.prize ? `Prize: ${ev.config.prize}` : '');
  const watermark = pd.watermark !== undefined
    ? (String(pd.watermark).trim().toLowerCase() === 'off' ? '' : String(pd.watermark).trim().toUpperCase())
    : "MIKE'S FANCLUB";

  for (let f = 0; f < FRAMES; f++) {
    const t = f / FRAMES;
    const phase = t * Math.PI * 2;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    roundRect(ctx, 4, 4, W - 8, H - 8, template === 'arcade' ? 30 : 24);
    ctx.clip();

    const shell = drawTemplateShell(ctx, W, H, {
      template, theme, accent, pattern, dim,
      bgImg, bgFocus: mainD.art_focus || 'center',
      topTag: headerTag, cornerTag, t, phase, font,
    });
    const isLight = shell.isLight;

    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = textCol;
    const ft = fitShrink(ctx, titleTxt, W - shell.padL - shell.padR, 28, 17, font);
    ctx.fillText(ft.text, W / 2, shell.topY + 28);
    if (subNote) {
      ctx.fillStyle = isLight ? '#92400E' : '#ffe066';
      ctx.font = `700 14.5px "${font}"`;
      ctx.fillText(fitShrink(ctx, subNote, W - shell.padL - shell.padR, 14.5, 11, font).text, W / 2, shell.topY + 52);
    }

    if (scored.length === 1) {
      // Single Champion Spotlight (no empty 2ND / 3RD boxes!)
      const e = scored[0], pr = profiles[0];
      const avS = 148, cx = W / 2, ay = shell.topY + 86;
      ctx.save();
      roundRect(ctx, cx - avS / 2, ay, avS, avS, 28);
      ctx.clip();
      if (pr?.avatarImg) drawCover(ctx, pr.avatarImg, cx - avS / 2, ay, avS, avS);
      ctx.restore();
      roundRect(ctx, cx - avS / 2 - 2, ay - 2, avS + 4, avS + 4, 30);
      ctx.lineWidth = 4; ctx.strokeStyle = '#ffe066'; ctx.stroke();

      if (kingImg) {
        const hop = Math.abs(Math.sin(phase)) * 5;
        ctx.drawImage(kingImg, cx - 24, ay - 42 - hop, 48, 48);
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = textCol;
      ctx.fillText(fitShrink(ctx, pr?.name || e.username, W - 80, 28, 16, font).text, cx, ay + avS + 38);
      ctx.fillStyle = isLight ? '#b45309' : '#ffe066';
      ctx.font = `700 16px "${font}"`;
      ctx.fillText(fitShrink(ctx, `1ST PLACE  |  "${e.title}"  (${e.label})`, W - 80, 16, 12, font).text, cx, ay + avS + 66);
    } else if (scored.length === 2) {
      // 2-Winner Podium (cleanly centered!)
      const slots = [
        { idx: 0, x: 108, y: 292, w: 196, h: 132, rank: '1ST', col: '#ffe066' },
        { idx: 1, x: 336, y: 326, w: 196, h: 98, rank: '2ND', col: '#e2e8f0' },
      ];
      for (const sl of slots) {
        const e = scored[sl.idx], pr = profiles[sl.idx], cx = sl.x + sl.w / 2;
        roundRect(ctx, sl.x, sl.y, sl.w, sl.h, 16);
        ctx.fillStyle = isLight ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.52)'; ctx.fill();
        ctx.strokeStyle = sl.col; ctx.lineWidth = 2.8; ctx.stroke();
        ctx.fillStyle = isLight && sl.idx === 1 ? '#475569' : sl.col;
        ctx.font = `700 28px "${font}"`;
        ctx.fillText(sl.rank, cx, sl.y + sl.h / 2 + 10);

        const avS = sl.idx === 0 ? 96 : 82;
        const ay = sl.y - avS - 44;
        ctx.save(); roundRect(ctx, cx - avS / 2, ay, avS, avS, 22); ctx.clip();
        if (pr?.avatarImg) drawCover(ctx, pr.avatarImg, cx - avS / 2, ay, avS, avS);
        ctx.restore();
        roundRect(ctx, cx - avS / 2 - 2, ay - 2, avS + 4, avS + 4, 24);
        ctx.lineWidth = 3.5; ctx.strokeStyle = sl.col; ctx.stroke();
        if (sl.idx === 0 && kingImg) ctx.drawImage(kingImg, cx - 20, ay - 36 - Math.abs(Math.sin(phase)) * 4, 40, 40);
        ctx.fillStyle = textCol;
        ctx.fillText(fitShrink(ctx, pr?.name || e.username, sl.w - 10, 17, 12, font).text, cx, sl.y - 22);
        ctx.fillStyle = isLight ? '#92400E' : sl.col;
        ctx.font = `700 13px "${font}"`;
        ctx.fillText(e.label, cx, sl.y - 6);
      }
    } else if (scored.length >= 3) {
      const slots = [
        { idx: 1, x: 40, y: 318, w: 176, h: 108, rank: '2ND', col: '#e2e8f0' },
        { idx: 0, x: 232, y: 282, w: 176, h: 144, rank: '1ST', col: '#ffe066' },
        { idx: 2, x: 424, y: 338, w: 176, h: 88, rank: '3RD', col: '#fb923c' },
      ];
      for (const sl of slots) {
        const e = scored[sl.idx], pr = profiles[sl.idx], cx = sl.x + sl.w / 2;
        roundRect(ctx, sl.x, sl.y, sl.w, sl.h, 16);
        ctx.fillStyle = isLight ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.52)'; ctx.fill();
        ctx.strokeStyle = sl.col; ctx.lineWidth = 2.8; ctx.stroke();
        ctx.fillStyle = isLight && sl.idx === 1 ? '#475569' : sl.col;
        ctx.font = `700 28px "${font}"`;
        ctx.fillText(sl.rank, cx, sl.y + sl.h / 2 + 10);

        const avS = sl.idx === 0 ? 92 : 76;
        const ay = sl.y - avS - 42;
        ctx.save(); roundRect(ctx, cx - avS / 2, ay, avS, avS, 20); ctx.clip();
        if (pr?.avatarImg) drawCover(ctx, pr.avatarImg, cx - avS / 2, ay, avS, avS);
        ctx.restore();
        roundRect(ctx, cx - avS / 2 - 2, ay - 2, avS + 4, avS + 4, 22);
        ctx.lineWidth = 3.2; ctx.strokeStyle = sl.col; ctx.stroke();
        if (sl.idx === 0 && kingImg) ctx.drawImage(kingImg, cx - 20, ay - 34 - Math.abs(Math.sin(phase)) * 4, 40, 40);
        ctx.fillStyle = textCol;
        ctx.fillText(fitShrink(ctx, pr?.name || e.username, sl.w - 8, 16, 11, font).text, cx, sl.y - 22);
        ctx.fillStyle = isLight ? '#92400E' : sl.col;
        ctx.font = `700 12.5px "${font}"`;
        ctx.fillText(e.label, cx, sl.y - 6);
      }
    }

    if (scored.length === 1) {
      drawMascotAndDecor(ctx, W, H, { mascotImg, decor, decorPos, accent, topY: shell.topY, t, phase });
    }
    if (watermark) {
      ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = isLight ? 'rgba(120, 53, 15, 0.65)' : 'rgba(255, 248, 235, 0.56)';
      ctx.font = `700 11.5px "${font}"`;
      ctx.fillText(watermark, W - shell.padR, H - 20);
    }

    drawFoilSweep(ctx, W, H, foil, accent, t);
    ctx.restore();
    drawOuterBorder(ctx, W, H, accent, foil, template, phase);
    rawFrames.push(new Uint8Array(ctx.getImageData(0, 0, W, H).data));
  }

  return encodeGifBytes(rawFrames, W, H, 115);
}

// ===== DIRECT BUFFER EXPORTS (Used by lib/community.mjs to attach GIFs straight to Discord!) =====
export async function renderGiveawayGifBuffer(g) {
  const ended = g.status === 'ended';
  const cancelled = g.status === 'cancelled';
  const mystery = Boolean(g.mystery) && !ended && !cancelled;
  const winCount = ended ? (Array.isArray(g.winners) ? g.winners.length : 0) : Number(g.winner_count || 1);
  const topTag = ended ? 'GIVEAWAY COMPLETE' : cancelled ? 'GIVEAWAY CANCELLED' : mystery ? 'MYSTERY GIVEAWAY' : 'COMMUNITY GIVEAWAY';
  const accent = ended ? '#34d399' : cancelled ? '#f43f5e' : safeHex(g.design?.accent || (g.color ? `#${(Number(g.color) & 0xffffff).toString(16).padStart(6, '0')}` : '#ffb703'));
  return renderPosterBytes({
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

export async function renderWinnerGifBuffer(g) {
  return renderWinnerBytes(g);
}

export async function renderEventGifBuffer(ev) {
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
  return renderPosterBytes({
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

export async function renderPodiumGifBuffer(ev) {
  return renderPodiumBytes(ev);
}

// ===== HTTP ROUTES (CORS-enabled for staff.html live canvas + fallback links) =====
export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const type = (searchParams.get('type') || 'giveaway').toLowerCase();
    const id = (searchParams.get('id') || '').trim();

    if (type === 'media') {
      if (!id || !/^[a-z0-9_-]{4,40}$/i.test(id)) return new Response('not found', { status: 404, headers: CORS });
      const rows = await sb(`community_media?id=eq.${encodeURIComponent(id)}&select=image_b64,mime_type`);
      const row = rows && rows[0];
      if (!row?.image_b64) return new Response('not found', { status: 404, headers: CORS });
      return new Response(Buffer.from(row.image_b64, 'base64'), {
        status: 200,
        headers: { ...CORS, 'Content-Type': row.mime_type || 'image/jpeg', 'Cache-Control': 'public, max-age=86400, immutable' },
      });
    }

    if (type === 'giveaway') {
      const rows = id ? await sb(`giveaways?id=eq.${encodeURIComponent(id)}&select=*`) : [];
      const g = rows && rows[0];
      if (!g) return new Response('giveaway not found', { status: 404, headers: CORS });
      const buf = await renderGiveawayGifBuffer(g);
      return new Response(buf, { status: 200, headers: { ...CORS, 'Content-Type': 'image/gif', 'Cache-Control': 'public, max-age=180, s-maxage=180' } });
    }

    if (type === 'winner') {
      const rows = id ? await sb(`giveaways?id=eq.${encodeURIComponent(id)}&select=*`) : [];
      const g = rows && rows[0];
      if (!g) return new Response('giveaway not found', { status: 404, headers: CORS });
      const buf = await renderWinnerGifBuffer(g);
      return new Response(buf, { status: 200, headers: { ...CORS, 'Content-Type': 'image/gif', 'Cache-Control': 'public, max-age=300, s-maxage=300' } });
    }

    if (type === 'event') {
      const rows = id ? await sb(`server_events?id=eq.${encodeURIComponent(id)}&select=*`) : [];
      const ev = rows && rows[0];
      if (!ev) return new Response('event not found', { status: 404, headers: CORS });
      const buf = await renderEventGifBuffer(ev);
      return new Response(buf, { status: 200, headers: { ...CORS, 'Content-Type': 'image/gif', 'Cache-Control': 'public, max-age=180, s-maxage=180' } });
    }

    if (type === 'podium') {
      const rows = id ? await sb(`server_events?id=eq.${encodeURIComponent(id)}&select=*`) : [];
      const ev = rows && rows[0];
      if (!ev) return new Response('event not found', { status: 404, headers: CORS });
      const buf = await renderPodiumGifBuffer(ev);
      return new Response(buf, { status: 200, headers: { ...CORS, 'Content-Type': 'image/gif', 'Cache-Control': 'public, max-age=300, s-maxage=300' } });
    }

    return new Response('invalid type', { status: 400, headers: CORS });
  } catch (err) {
    return new Response(`Poster error: ${err?.message || String(err)}`, { status: 500, headers: CORS });
  }
}
