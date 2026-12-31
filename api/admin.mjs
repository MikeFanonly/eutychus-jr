// Staff Control Panel API for Eutychus Jr. v14 (Audited)
// Discord OAuth2 + live role verification, CORS for mikes-fanclub GitHub Pages, and emoji sync.

import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
import {
  createGiveawayFromStudio,
  updateGiveawayFromStudio,
  finishGiveaway,
  rerollGiveaway,
  markGiveawayPaid,
  cancelGiveaway,
  createEventFromStudio,
  updateEventFromStudio,
  advanceEventPhase,
  cancelEvent,
  createReminderFromStudio,
  updateReminderFromStudio,
  fireReminderNow,
  deleteCommunityRecord,
  purgeOldCommunityStorage,
  getCommunitySettings,
  saveCommunitySettings,
  getGiveawayModDetails,
  moderateGiveaway,
  getEventModDetails,
  moderateEvent,
} from '../lib/community.mjs';

const APP_ID = process.env.JR_APP_ID || '';
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET || '';
const BOT_TOKEN = process.env.JR_BOT_TOKEN || '';
const SETUP_SECRET = process.env.JR_SETUP_SECRET || '';
const SB_URL = process.env.SUPABASE_URL || '';
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || '';
const DEFAULT_GUILD = process.env.GUILD_ID || '1576840159599665154';
const ADMIN_ROLE_IDS = (process.env.ADMIN_ROLE_IDS || process.env.ADMIN_ROLE_ID || '').split(',').map((s) => s.trim()).filter(Boolean);
const MOD_ROLE_IDS = (process.env.MOD_ROLE_IDS || process.env.MOD_ROLE_ID || '').split(',').map((s) => s.trim()).filter(Boolean);
const SESSION_SECRET = process.env.SESSION_SECRET || SETUP_SECRET || BOT_TOKEN || 'fallback';

const ALLOWED_ORIGINS = [
  'https://mikefanonly.github.io',
  'https://eutychus-jr.vercel.app',
];

const ALL_GAMES = [
  'daily', 'burrow', 'work', 'forage', 'dig', 'haggle', 'kitchen', 'unscramble', 'math', 'trivia',
  'crime', 'rob', 'heist', 'duel', 'blackjack', 'cups', 'safecrack', 'roulette', 'coinflip', 'dice', 'slots', 'mousetrap',
];

// Built-in Application Emoji pack: pulls your Mike's Fanclub sprites + clean SVG icons (auto-resized under 256 KiB!)
const SITE_BASE = 'https://mikefanonly.github.io/mikes-fanclub/';
const BOT_EMOJI_DEFS = [
  { name: 'mf_cheese', url: `${SITE_BASE}821186-cheeseface.gif`, animated: true },
  { name: 'mf_common', url: `${SITE_BASE}emojis/232305-mouse.png` },
  { name: 'mf_uncommon', url: `${SITE_BASE}emojis/ratmelon.png` },
  { name: 'mf_rare', url: `${SITE_BASE}emojis/rat81.PNG` },
  { name: 'mf_epic', url: `${SITE_BASE}emojis/darthsquirrle72.PNG` },
  { name: 'mf_mythic', url: `${SITE_BASE}emojis/mousedorime.PNG` },
  { name: 'mf_legend', url: `${SITE_BASE}emojis/ratking29.PNG` },
  { name: 'mf_secret', url: `${SITE_BASE}emojis/flashingeyerat.PNG` },
  { name: 'mf_crate', svg: '<svg width="96" height="96" xmlns="http://www.w3.org/2000/svg"><rect x="10" y="18" width="76" height="64" rx="14" fill="#d97706" stroke="#ffe066" stroke-width="5"/><line x1="10" y1="42" x2="86" y2="42" stroke="#451a03" stroke-width="5"/><rect x="38" y="34" width="20" height="18" rx="4" fill="#ffe066" stroke="#451a03" stroke-width="3"/></svg>' },
  { name: 'mf_pass', svg: '<svg width="96" height="96" xmlns="http://www.w3.org/2000/svg"><rect x="8" y="8" width="80" height="80" rx="20" fill="#0284c7" stroke="#bae6fd" stroke-width="5"/><polygon points="48,22 72,50 58,50 58,74 38,74 38,50 24,50" fill="#ffffff"/></svg>' },
  { name: 'mf_trophy', svg: '<svg width="96" height="96" xmlns="http://www.w3.org/2000/svg"><circle cx="48" cy="48" r="40" fill="#15803d" stroke="#86efac" stroke-width="5"/><path d="M30 28 H66 V44 C66 56 58 62 48 62 C38 62 30 56 30 44 Z" fill="#ffe066"/><rect x="43" y="62" width="10" height="10" fill="#ffb703"/><rect x="34" y="70" width="28" height="6" rx="3" fill="#ffe066"/></svg>' },
  { name: 'mf_rain', svg: '<svg width="96" height="96" xmlns="http://www.w3.org/2000/svg"><path d="M18 52 C18 32 34 22 48 22 C62 22 78 32 78 52 Z" fill="#a855f7" stroke="#e9d5ff" stroke-width="4"/><path d="M48 52 V74 C48 80 40 80 38 74" fill="none" stroke="#e9d5ff" stroke-width="5" stroke-linecap="round"/><circle cx="30" cy="24" r="4" fill="#38bdf8"/><circle cx="66" cy="26" r="4" fill="#38bdf8"/></svg>' },
  { name: 'mf_timer', svg: '<svg width="96" height="96" xmlns="http://www.w3.org/2000/svg"><circle cx="48" cy="52" r="34" fill="#201811" stroke="#ffe066" stroke-width="6"/><rect x="40" y="10" width="16" height="8" rx="3" fill="#ffb703"/><line x1="48" y1="52" x2="48" y2="30" stroke="#34d399" stroke-width="6" stroke-linecap="round"/><line x1="48" y1="52" x2="64" y2="52" stroke="#ffe066" stroke-width="5" stroke-linecap="round"/></svg>' },
  { name: 'mf_stats', svg: '<svg width="96" height="96" xmlns="http://www.w3.org/2000/svg"><rect x="10" y="10" width="76" height="76" rx="16" fill="#201811" stroke="#ffb703" stroke-width="5"/><rect x="24" y="50" width="12" height="24" rx="3" fill="#38bdf8"/><rect x="42" y="34" width="12" height="40" rx="3" fill="#ffb703"/><rect x="60" y="22" width="12" height="52" rx="3" fill="#34d399"/></svg>' },
];

const _mem = new Map();
const memGet = (k) => { const h = _mem.get(k); return h && h.exp > Date.now() ? h.v : null; };
const memSet = (k, v, ttl) => { _mem.set(k, { v, exp: Date.now() + ttl }); return v; };

function corsHeaders(req) {
  const origin = req.headers.get('origin') || '';
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin',
  };
}

function jsonRes(req, data, status = 200) {
  return Response.json(data, { status, headers: corsHeaders(req) });
}

export async function OPTIONS(request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

function safeReturnUrl(raw, fallbackOrigin) {
  if (!raw) return `${fallbackOrigin}/`;
  try {
    const u = new URL(raw);
    if (ALLOWED_ORIGINS.includes(u.origin)) return u.toString().split('#')[0];
  } catch {}
  return `${fallbackOrigin}/`;
}

function signToken(payload) {
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', SESSION_SECRET).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

function verifyToken(token) {
  try {
    if (!token || !token.includes('.')) return null;
    const [b64, sig] = token.split('.');
    const expected = createHmac('sha256', SESSION_SECRET).update(b64).digest('base64url');
    const a = Buffer.from(sig), b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const data = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    if (data.exp && Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

async function getGuildInfo() {
  const hit = memGet('guild_info');
  if (hit) return hit;
  const res = await fetch(`https://discord.com/api/v10/guilds/${DEFAULT_GUILD}`, {
    headers: { Authorization: `Bot ${BOT_TOKEN}` },
  });
  if (!res.ok) throw new Error('could not read guild info from Discord');
  const g = await res.json();
  const adminBitRoles = new Set((g.roles || []).filter((r) => {
    try { return (BigInt(r.permissions || '0') & 8n) !== 0n; } catch { return false; }
  }).map((r) => r.id));
  return memSet('guild_info', { ownerId: g.owner_id, adminBitRoles }, 300_000);
}

async function getGuildStructure() {
  const hit = memGet('guild_struct');
  if (hit) return hit;
  try {
    const [chRes, rRes] = await Promise.all([
      fetch(`https://discord.com/api/v10/guilds/${DEFAULT_GUILD}/channels`, { headers: { Authorization: `Bot ${BOT_TOKEN}` }, signal: AbortSignal.timeout(3500) }),
      fetch(`https://discord.com/api/v10/guilds/${DEFAULT_GUILD}/roles`, { headers: { Authorization: `Bot ${BOT_TOKEN}` }, signal: AbortSignal.timeout(3500) }),
    ]);
    const rawCh = chRes.ok ? await chRes.json() : [];
    const rawRoles = rRes.ok ? await rRes.json() : [];
    const categories = (Array.isArray(rawCh) ? rawCh : [])
      .filter((c) => c.type === 4)
      .sort((a, b) => Number(a.position || 0) - Number(b.position || 0))
      .map((c) => ({ id: c.id, name: c.name, position: Number(c.position || 0) }));
    const catMap = Object.fromEntries(categories.map((c) => [c.id, c.name]));
    const channels = (Array.isArray(rawCh) ? rawCh : [])
      .filter((c) => c.type === 0 || c.type === 5)
      .sort((a, b) => Number(a.position || 0) - Number(b.position || 0))
      .map((c) => ({ id: c.id, name: c.name, type: c.type, parent_id: c.parent_id || '', parent_name: catMap[c.parent_id] || '' }));
    const DANGER_BITS = (1n << 3n) | (1n << 5n) | (1n << 28n) | (1n << 1n) | (1n << 2n) | (1n << 4n) | (1n << 29n);
    const botMemRes = await fetch(`https://discord.com/api/v10/guilds/${DEFAULT_GUILD}/members/${encodeURIComponent(APP_ID)}`, {
      headers: { Authorization: `Bot ${BOT_TOKEN}` }, signal: AbortSignal.timeout(3000),
    }).catch(() => null);
    const botMem = botMemRes && botMemRes.ok ? await botMemRes.json() : null;
    const botRoleIds = new Set(Array.isArray(botMem?.roles) ? botMem.roles : []);
    let botMaxPos = 0;
    for (const r of (Array.isArray(rawRoles) ? rawRoles : [])) {
      if (botRoleIds.has(r.id)) botMaxPos = Math.max(botMaxPos, Number(r.position || 0));
    }
    const roles = (Array.isArray(rawRoles) ? rawRoles : [])
      .filter((r) => r.id !== DEFAULT_GUILD && !r.managed)
      .sort((a, b) => Number(b.position || 0) - Number(a.position || 0))
      .map((r) => {
        let perms = 0n;
        try { perms = BigInt(r.permissions || '0'); } catch {}
        const dangerous = (perms & DANGER_BITS) !== 0n || ADMIN_ROLE_IDS.includes(r.id) || MOD_ROLE_IDS.includes(r.id);
        return {
          id: r.id,
          name: r.name,
          position: Number(r.position || 0),
          dangerous,
          aboveBot: botMaxPos > 0 ? Number(r.position || 0) >= botMaxPos : false,
          color: r.color ? `#${(Number(r.color) & 0xffffff).toString(16).padStart(6, '0')}` : '#b8a389',
        };
      });
    return memSet('guild_struct', { categories, channels, roles, botMaxPos }, 45_000);
  } catch {
    return { categories: [], channels: [], roles: [] };
  }
}

async function resolveStaffRole(userId) {
  const cacheKey = `staff:${userId}`;
  const hit = memGet(cacheKey);
  if (hit !== null) return hit;

  const [guild, memRes] = await Promise.all([
    getGuildInfo(),
    fetch(`https://discord.com/api/v10/guilds/${DEFAULT_GUILD}/members/${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bot ${BOT_TOKEN}` },
    }),
  ]);
  if (!memRes.ok) return memSet(cacheKey, '', 30_000);
  const member = await memRes.json();
  const roles = Array.isArray(member.roles) ? member.roles : [];

  let role = '';
  if (
    userId === guild.ownerId ||
    roles.some((r) => ADMIN_ROLE_IDS.includes(r)) ||
    roles.some((r) => guild.adminBitRoles.has(r))
  ) {
    role = 'admin';
  } else if (roles.some((r) => MOD_ROLE_IDS.includes(r))) {
    role = 'mod';
  }
  return memSet(cacheKey, role, 60_000);
}

async function authenticate(req) {
  const authHeader = (req.headers.get('authorization') || '').trim();
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const sess = verifyToken(token);
  if (!sess || !sess.id) return null;
  const liveRole = await resolveStaffRole(sess.id);
  if (!liveRole) return null;
  return { role: liveRole, user: sess };
}

async function sb(path, { method = 'GET', body, prefer } = {}) {
  const headers = { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json' };
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`db ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

async function getMeta(key, fallback) {
  const rows = await sb(`economy_meta?key=eq.${encodeURIComponent(key)}&select=val`);
  return rows && rows[0] ? rows[0].val : fallback;
}

async function setMeta(key, val) {
  await sb('economy_meta', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates',
    body: { key, val, updated_at: new Date().toISOString() },
  });
}

async function logMod(row) {
  await sb('mod_cases', { method: 'POST', body: row }).catch(() => {});
}

async function syncBotApplicationEmojis() {
  const sharpMod = await import('sharp');
  const sharp = sharpMod.default || sharpMod;

  const listRes = await fetch(`https://discord.com/api/v10/applications/${APP_ID}/emojis`, {
    headers: { Authorization: `Bot ${BOT_TOKEN}` },
  });
  if (!listRes.ok) throw new Error(`Discord app emojis ${listRes.status}`);
  const listJson = await listRes.json();
  const existing = new Set((listJson.items || []).map((e) => e.name));

  let uploaded = 0, skipped = 0;
  for (const def of BOT_EMOJI_DEFS) {
    if (existing.has(def.name)) { skipped++; continue; }
    try {
      let dataUri = '';
      if (def.svg) {
        const png = await sharp(Buffer.from(def.svg)).resize(96, 96).png({ compressionLevel: 9 }).toBuffer();
        dataUri = `data:image/png;base64,${png.toString('base64')}`;
      } else if (def.url) {
        const r = await fetch(def.url, { signal: AbortSignal.timeout(4000) });
        if (!r.ok) continue;
        const raw = Buffer.from(await r.arrayBuffer());
        if (def.animated && raw.length < 245_000) {
          dataUri = `data:image/gif;base64,${raw.toString('base64')}`;
        } else {
          const png = await sharp(raw).resize(96, 96, { fit: 'inside' }).png({ compressionLevel: 9 }).toBuffer();
          dataUri = `data:image/png;base64,${png.toString('base64')}`;
        }
      }
      if (!dataUri) continue;
      const up = await fetch(`https://discord.com/api/v10/applications/${APP_ID}/emojis`, {
        method: 'POST',
        headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: def.name, image: dataUri }),
      });
      if (up.ok) uploaded++;
    } catch {}
  }
  // Fetch final emoji list and cache IDs in Supabase economy_meta so the bot never blocks on Discord API
  const finalRes = await fetch(`https://discord.com/api/v10/applications/${APP_ID}/emojis`, {
    headers: { Authorization: `Bot ${BOT_TOKEN}` },
  });
  if (finalRes.ok) {
    const finalJson = await finalRes.json();
    const map = {};
    for (const e of (finalJson.items || [])) {
      map[e.name] = { id: e.id, name: e.name, animated: Boolean(e.animated) };
    }
    await setMeta('app_emojis', map);
  }
  return { uploaded, skipped, total: BOT_EMOJI_DEFS.length };
}

export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);
  const act = searchParams.get('action');

  if (act === 'login') {
    const ret = safeReturnUrl(searchParams.get('return'), origin);
    const pub = searchParams.get('mode') === 'public';
    if (!APP_ID || !CLIENT_SECRET) {
      return Response.redirect(`${ret}#auth_error=missing_secret`, 302);
    }
    const redirectUri = `${origin}/api/admin?action=callback`;
    const state = signToken({ ret, pub, exp: Date.now() + 600_000 });
    const authUrl = `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(APP_ID)}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&scope=identify&state=${encodeURIComponent(state)}`;
    return Response.redirect(authUrl, 302);
  }

  if (act === 'callback') {
    const stateObj = verifyToken(searchParams.get('state') || '');
    const ret = safeReturnUrl(stateObj?.ret, origin);
    const code = searchParams.get('code');
    if (!code) return Response.redirect(`${ret}#auth_error=cancelled`, 302);
    try {
      const redirectUri = `${origin}/api/admin?action=callback`;
      const tokRes = await fetch('https://discord.com/api/v10/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: APP_ID,
          client_secret: CLIENT_SECRET,
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
        }),
      });
      const tokJson = await tokRes.json();
      if (!tokRes.ok || !tokJson.access_token) return Response.redirect(`${ret}#auth_error=token_failed`, 302);

      const meRes = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: `Bearer ${tokJson.access_token}` },
      });
      const me = await meRes.json();
      if (!meRes.ok || !me.id) return Response.redirect(`${ret}#auth_error=user_failed`, 302);

      if (!stateObj?.pub) {
        const role = await resolveStaffRole(me.id);
        if (!role) return Response.redirect(`${ret}#auth_error=not_staff`, 302);
      }

      const avatar = me.avatar
        ? `https://cdn.discordapp.com/avatars/${me.id}/${me.avatar}.png?size=128`
        : '';
      const token = signToken({
        id: me.id,
        username: me.global_name || me.username,
        avatar,
        exp: Date.now() + 7 * 24 * 3600e3,
      });
      return Response.redirect(`${ret}#token=${encodeURIComponent(token)}`, 302);
    } catch {
      return Response.redirect(`${ret}#auth_error=server_error`, 302);
    }
  }

  const auth = await authenticate(request);
  if (!auth) return jsonRes(request, { ok: false, error: 'not signed in or staff role removed' }, 401);

  try {
    const [users, cases, settings, crown, shopItems, species, spawns, submissions, visionDiag, guildStruct, giveaways, gwEntries, events, evEntries, reminders, studioPresets, mediaRows, communitySettings, sbCfgRows, sbPosts, roleMgrSettings, loreAccessSettings] = await Promise.all([
      sb('economy_users?select=user_id,username,wallet,vault,vault_cap,karma,bounty,burrow_level,total_catches,fastest_catch_ms,frozen,frozen_reason,bypass_cooldowns,pass_level,daily_earn_log,updated_at&order=wallet.desc&limit=100'),
      sb('mod_cases?select=*&order=created_at.desc&limit=40'),
      getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {}, catch_channel_id: '', spawn_min_mins: 12, spawn_max_mins: 15, next_spawn_at: null }),
      getMeta('crown', { holder_id: null, holder_name: null, price: 8000, steals: 0 }),
      sb('shop_items?select=*&order=category.asc,sort_order.asc,price.asc'),
      sb('rodent_species?select=*&order=power.desc'),
      sb('rodent_spawns?select=*&order=spawned_at.desc&limit=20'),
      sb('rodent_submissions?select=id,user_id,username,species_id,species_name,note,status,reward_chips,reviewed_by,created_at,reviewed_at&order=created_at.desc&limit=50').catch(() => []),
      getMeta('vision_diag', null).catch(() => null),
      getGuildStructure(),
      sb(`giveaways?guild_id=eq.${encodeURIComponent(DEFAULT_GUILD)}&order=created_at.desc&limit=30`).catch(() => []),
      sb('giveaway_entries?select=giveaway_id&limit=3000').catch(() => []),
      sb(`server_events?guild_id=eq.${encodeURIComponent(DEFAULT_GUILD)}&order=created_at.desc&limit=30`).catch(() => []),
      sb('event_entries?select=event_id,status&limit=2000').catch(() => []),
      sb(`mod_reminders?guild_id=eq.${encodeURIComponent(DEFAULT_GUILD)}&order=fire_at.asc&limit=40`).catch(() => []),
      getMeta('studio_presets', { giveaway: {}, event: {} }).catch(() => ({ giveaway: {}, event: {} })),
      sb('community_media?select=id,image_b64,created_at&limit=200').catch(() => []),
      getCommunitySettings(true),
      sb(`starboard_config?guild_id=eq.${encodeURIComponent(DEFAULT_GUILD)}&select=*`).catch(() => []),
      sb(`starboard_posts?guild_id=eq.${encodeURIComponent(DEFAULT_GUILD)}&order=updated_at.desc&limit=50`).catch(() => []),
      getMeta('role_manager_settings', { mod_safe_role_ids: [] }).catch(() => ({ mod_safe_role_ids: [] })),
      getMeta('lore_access_settings', { asset_channel_id: '', forum_channel_id: '1579713375850467449', creator_user_ids: ['1488893791774441613'], lore_editor_role_ids: [], site_designer_role_ids: [] }).catch(() => ({})),
    ]);

    const gwCounts = {};
    for (const e of (gwEntries || [])) gwCounts[e.giveaway_id] = (gwCounts[e.giveaway_id] || 0) + 1;
    const evCounts = {};
    for (const e of (evEntries || [])) {
      if (!evCounts[e.event_id]) evCounts[e.event_id] = { approved: 0, pending: 0 };
      if (e.status === 'approved') evCounts[e.event_id].approved++;
      else if (e.status === 'pending') evCounts[e.event_id].pending++;
    }

    const totalChips = (users || []).reduce((s, u) => s + Number(u.wallet || 0) + Number(u.vault || 0), 0);
    const totalCatches = (users || []).reduce((s, u) => s + Number(u.total_catches || 0), 0);
    const activeRich = (users || []).filter((u) => Number(u.wallet || 0) + Number(u.vault || 0) > 100);
    const avgWealth = activeRich.length ? Math.round(totalChips / activeRich.length) : 1000;
    const cpiTarget = Math.max(500, Number(settings.cpi_target_avg || 2500));
    const cpiMult = settings.cpi_enabled !== false && avgWealth > cpiTarget
      ? Math.round(Math.min(3.2, 1.0 + ((avgWealth - cpiTarget) / cpiTarget) * 0.45) * 100) / 100
      : 1.0;
    const todayKey = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
    const todayBySrc = { earn: 0, shady: 0, catch: 0, crates: 0, market: 0 };
    for (const u of (users || [])) {
      const d = u.daily_earn_log && u.daily_earn_log[todayKey];
      if (d && typeof d === 'object') {
        for (const k of Object.keys(todayBySrc)) todayBySrc[k] += Number(d[k] || 0);
      }
    }
    const todayTotal = Object.values(todayBySrc).reduce((a, b) => a + b, 0);
    const waitingSpawn = (spawns || []).find((s) => !s.caught_by) || null;

    return jsonRes(request, {
      ok: true,
      role: auth.role,
      staffUser: { id: auth.user.id, username: auth.user.username, avatar: auth.user.avatar },
      stats: { members: (users || []).length, totalChips, totalCatches, activeCases: (cases || []).length, todayTotal, todayBySrc, avgWealth, cpiMult },
      waitingSpawn,
      crown,
      settings,
      allGames: ALL_GAMES,
      users: users || [],
      cases: cases || [],
      shopItems: auth.role === 'admin' ? (shopItems || []) : [],
      species: auth.role === 'admin' ? (species || []) : [],
      spawns: auth.role === 'admin' ? (spawns || []) : [],
      submissions: submissions || [],
      channels: guildStruct.channels || [],
      categories: guildStruct.categories || [],
      roles: guildStruct.roles || [],
      giveaways: (giveaways || []).map((g) => ({ ...g, entry_count: gwCounts[g.id] || 0 })),
      events: (events || []).map((e) => ({ ...e, entry_count: evCounts[e.id]?.approved || 0, pending_count: evCounts[e.id]?.pending || 0 })),
      reminders: reminders || [],
      studioPresets: studioPresets || { giveaway: {}, event: {} },
      communitySettings: communitySettings || {},
      starboardConfig: (sbCfgRows && sbCfgRows[0]) || { guild_id: DEFAULT_GUILD, channel_id: '1588038574664716319', threshold: 3, emojis: ['⭐'], ignored_channel_ids: [], ignored_category_ids: [], allow_self_star: false, allow_bots: false },
      starboardPosts: sbPosts || [],
      roleManagerSettings: roleMgrSettings || { mod_safe_role_ids: [] },
      loreAccessSettings: loreAccessSettings || { asset_channel_id: '', forum_channel_id: '1579713375850467449', creator_user_ids: ['1488893791774441613'], lore_editor_role_ids: [], site_designer_role_ids: [] },
      storageStats: {
        mediaCount: (mediaRows || []).length,
        mediaKb: Math.round((mediaRows || []).reduce((s, m) => s + String(m.image_b64 || '').length * 0.75, 0) / 1024),
        finishedGiveaways: (giveaways || []).filter((g) => g.status !== 'active').length,
        finishedEvents: (events || []).filter((e) => e.status !== 'active').length,
        finishedReminders: (reminders || []).filter((r) => r.status !== 'pending').length,
      },
      photoSources: {
        vision: Boolean((process.env.GEMINI_API_KEY || '').trim()),
        visionModel: (settings.vision_model || process.env.GEMINI_VISION_MODEL || 'gemini-helium').trim(),
        visionDiag,
        reddit: Boolean((process.env.REDDIT_CLIENT_ID || '').trim() && (process.env.REDDIT_CLIENT_SECRET || '').trim()),
        unsplash: Boolean((process.env.UNSPLASH_ACCESS_KEY || '').trim()),
        pixabay: Boolean((process.env.PIXABAY_API_KEY || '').trim()),
        stock: Boolean((process.env.UNSPLASH_ACCESS_KEY || '').trim() || (process.env.PIXABAY_API_KEY || '').trim() || (process.env.PEXELS_API_KEY || '').trim()),
      },
    });
  } catch (err) {
    return jsonRes(request, { ok: false, error: err.message }, 500);
  }
}

export async function POST(request) {
  const auth = await authenticate(request);
  if (!auth) return jsonRes(request, { ok: false, error: 'not signed in or staff role removed' }, 401);

  const role = auth.role;
  const { origin } = new URL(request.url);

  try {
    const body = await request.json();
    const action = body.action;
    const actorId = auth.user.id;
    const actorName = auth.user.username || 'staff';
    const guildId = (body.guildId || DEFAULT_GUILD).trim();
    const uid = (body.userId || '').trim();
    const reason = (body.reason || 'staff action').slice(0, 200);

    // MOD + ADMIN
    if (action === 'freeze' || action === 'unfreeze') {
      if (!uid) return jsonRes(request, { ok: false, error: 'missing userId' }, 400);
      await sb('economy_users', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: { user_id: uid, username: body.targetName || 'member', frozen: action === 'freeze', frozen_reason: action === 'freeze' ? reason : null, updated_at: new Date().toISOString() },
      });
      await logMod({ guild_id: guildId, target_id: uid, target_name: body.targetName || uid, actor_id: actorId, actor_name: actorName, actor_role: role, action, reason });
      return jsonRes(request, { ok: true, msg: `${action === 'freeze' ? 'Froze' : 'Unfroze'} ${uid}` });
    }

    if (action === 'warn') {
      if (!uid) return jsonRes(request, { ok: false, error: 'missing userId' }, 400);
      await logMod({ guild_id: guildId, target_id: uid, target_name: body.targetName || uid, actor_id: actorId, actor_name: actorName, actor_role: role, action: 'warn', reason });
      return jsonRes(request, { ok: true, msg: `Warned ${uid}` });
    }

    if (action === 'clearwarns') {
      if (!uid) return jsonRes(request, { ok: false, error: 'missing userId' }, 400);
      await sb(`mod_cases?target_id=eq.${encodeURIComponent(uid)}&action=eq.warn&active=eq.true`, { method: 'PATCH', body: { active: false } });
      return jsonRes(request, { ok: true, msg: `Cleared warnings for ${uid}` });
    }

    if (action === 'timeout' || action === 'untimeout') {
      if (!uid) return jsonRes(request, { ok: false, error: 'missing userId' }, 400);
      const mins = Math.max(1, Math.min(40320, Number(body.minutes || 10)));
      const until = action === 'timeout' ? new Date(Date.now() + mins * 60000).toISOString() : null;
      const r = await fetch(`https://discord.com/api/v10/guilds/${guildId}/members/${encodeURIComponent(uid)}`, {
        method: 'PATCH',
        headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json', 'X-Audit-Log-Reason': encodeURIComponent(reason) },
        body: JSON.stringify({ communication_disabled_until: until }),
      });
      if (!r.ok) return jsonRes(request, { ok: false, error: `Discord ${r.status} (check bot role position and Moderate Members perm)` }, 400);
      await logMod({ guild_id: guildId, target_id: uid, target_name: body.targetName || uid, actor_id: actorId, actor_name: actorName, actor_role: role, action, reason, duration_mins: action === 'timeout' ? mins : null });
      return jsonRes(request, { ok: true, msg: action === 'timeout' ? `Timed out ${uid} for ${mins}m` : `Removed timeout on ${uid}` });
    }

    if (action === 'kick') {
      if (!uid) return jsonRes(request, { ok: false, error: 'missing userId' }, 400);
      const r = await fetch(`https://discord.com/api/v10/guilds/${guildId}/members/${encodeURIComponent(uid)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bot ${BOT_TOKEN}`, 'X-Audit-Log-Reason': encodeURIComponent(reason) },
      });
      if (!r.ok) return jsonRes(request, { ok: false, error: `Discord ${r.status} (check bot role position and Kick Members perm)` }, 400);
      await logMod({ guild_id: guildId, target_id: uid, target_name: body.targetName || uid, actor_id: actorId, actor_name: actorName, actor_role: role, action: 'kick', reason });
      return jsonRes(request, { ok: true, msg: `Kicked ${uid}` });
    }

    if (action === 'review_submission') {
      const subId = (body.id || '').trim();
      const decision = body.decision === 'approve' ? 'approved' : 'rejected';
      const reward = Math.max(0, Math.min(5000, Number(body.reward ?? 500)));
      if (!subId) return jsonRes(request, { ok: false, error: 'missing submission id' }, 400);

      const subRows = await sb(`rodent_submissions?id=eq.${encodeURIComponent(subId)}&select=id,user_id,username,species_id,species_name,status`);
      const sub = subRows && subRows[0];
      if (!sub) return jsonRes(request, { ok: false, error: 'submission not found' }, 404);
      if (sub.status !== 'pending') return jsonRes(request, { ok: false, error: `already ${sub.status}` }, 400);

      if (decision === 'rejected') {
        await sb(`rodent_submissions?id=eq.${encodeURIComponent(subId)}`, {
          method: 'PATCH',
          body: { status: 'rejected', image_b64: null, reviewed_by: actorName, reviewed_at: new Date().toISOString() },
        });
        return jsonRes(request, { ok: true, msg: `Rejected submission for ${sub.species_name}` });
      }

      // Approved! Add permanent /api/chips?sub=<id> URL to that species' image_url pool + pay submitter + 120 Rat Pass XP!
      const permUrl = `${origin}/api/chips?sub=${encodeURIComponent(subId)}`;
      const spRows = await sb(`rodent_species?id=eq.${encodeURIComponent(sub.species_id)}&select=id,image_url`);
      const sp = spRows && spRows[0];
      if (sp) {
        const existing = String(sp.image_url || '').split(/\r?\n/).map((s) => s.trim()).filter((s) => /^https?:\/\//i.test(s));
        if (!existing.includes(permUrl)) existing.push(permUrl);
        await sb(`rodent_species?id=eq.${encodeURIComponent(sub.species_id)}`, {
          method: 'PATCH',
          body: { image_url: existing.join('\n') },
        });
      }

      // Pay submitter cheese chips + Rat Pass XP
      const uRows = await sb(`economy_users?user_id=eq.${encodeURIComponent(sub.user_id)}&select=wallet,pass_xp`);
      if (uRows && uRows[0]) {
        const newWallet = Number(uRows[0].wallet || 0) + reward;
        const newXp = Number(uRows[0].pass_xp || 0) + 120;
        let rem = newXp, lvl = 0;
        while (rem >= 250 + lvl * 100 && lvl < 100) { rem -= 250 + lvl * 100; lvl++; }
        await sb(`economy_users?user_id=eq.${encodeURIComponent(sub.user_id)}`, {
          method: 'PATCH',
          body: { wallet: newWallet, pass_xp: newXp, pass_level: lvl, updated_at: new Date().toISOString() },
        });
      }

      await sb(`rodent_submissions?id=eq.${encodeURIComponent(subId)}`, {
        method: 'PATCH',
        body: { status: 'approved', reward_chips: reward, reviewed_by: actorName, reviewed_at: new Date().toISOString() },
      });
      return jsonRes(request, { ok: true, msg: `Approved for ${sub.species_name}! Paid ${sub.username} +${reward} CC + 120 XP.` });
    }

    // ===== COMMUNITY STUDIO (MOD + ADMIN) =====
    if (action === 'upload_community_media') {
      const dataUrl = String(body.image || '').trim();
      const m = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
      if (!m) return jsonRes(request, { ok: false, error: 'Invalid image format (PNG, JPG, WebP, or GIF only).' }, 400);
      const mime = m[1] === 'image/jpg' ? 'image/jpeg' : m[1];
      const rawBuf = Buffer.from(m[2], 'base64');
      if (!rawBuf.length || rawBuf.length > 2_500_000) {
        return jsonRes(request, { ok: false, error: 'Image too large after compression (max 2.5 MB).' }, 400);
      }
      let finalBuf = rawBuf;
      let finalMime = mime;
      if (mime !== 'image/gif') {
        try {
          const sharpMod = await import('sharp');
          const sharp = sharpMod.default || sharpMod;
          finalBuf = await sharp(rawBuf).rotate().resize(900, 900, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
          finalMime = 'image/jpeg';
        } catch {}
      }
      const mediaId = randomBytes(5).toString('hex');
      await sb('community_media', {
        method: 'POST',
        body: { id: mediaId, image_b64: finalBuf.toString('base64'), mime_type: finalMime, created_by: actorId },
      });
      return jsonRes(request, { ok: true, id: mediaId, url: `${origin}/api/poster?type=media&id=${mediaId}` });
    }

    if (action === 'studio_giveaway_create') {
      const gw = await createGiveawayFromStudio({ guildId, creatorId: actorId, origin, payload: body.payload || {} });
      return jsonRes(request, { ok: true, giveaway: gw, msg: `Launched giveaway "${gw.title}" (${gw.id})!` });
    }

    if (action === 'studio_giveaway_update') {
      const res = await updateGiveawayFromStudio({ guildId, id: String(body.id || '').trim(), origin, payload: body.payload || {} });
      const warnTxt = res.warning ? ` (${res.warning})` : '';
      return jsonRes(request, { ok: true, giveaway: res.giveaway, msg: `Updated live giveaway "${res.giveaway.title}"!${warnTxt}` });
    }

    if (action === 'studio_giveaway_end') {
      const rows = await sb(`giveaways?id=eq.${encodeURIComponent(String(body.id || '').trim())}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`);
      const g = rows && rows[0];
      if (!g) return jsonRes(request, { ok: false, error: 'Giveaway not found' }, 404);
      if (g.status !== 'active') return jsonRes(request, { ok: false, error: `Already ${g.status}` }, 400);
      await finishGiveaway(g, origin);
      return jsonRes(request, { ok: true, msg: `Ended "${g.title}" & posted Winner Celebration Card!` });
    }

    if (action === 'studio_giveaway_reroll') {
      const res = await rerollGiveaway(guildId, String(body.id || '').trim(), Number(body.count || 1), origin);
      return jsonRes(request, { ok: true, winners: res.winners, msg: `Rerolled ${res.winners.length} winner(s) & posted new Winner Card!` });
    }

    if (action === 'studio_giveaway_paid') {
      const g = await markGiveawayPaid(guildId, String(body.id || '').trim(), actorId, origin);
      return jsonRes(request, { ok: true, msg: `Marked "${g.title}" as paid!` });
    }

    if (action === 'studio_giveaway_cancel') {
      const g = await cancelGiveaway(guildId, String(body.id || '').trim(), origin);
      return jsonRes(request, { ok: true, msg: `Cancelled giveaway "${g.title}".` });
    }

    if (action === 'studio_event_create') {
      _mem.delete('guild_struct');
      const res = await createEventFromStudio({ guildId, creatorId: actorId, creatorName: actorName, origin, payload: body.payload || {} });
      const warnTxt = res.warnings?.length ? ` (note: ${res.warnings.join('; ')})` : '';
      return jsonRes(request, { ok: true, event: res.event, msg: `Published "${res.event.title}" (${res.event.id})!${warnTxt}` });
    }

    if (action === 'studio_event_update') {
      const res = await updateEventFromStudio({ guildId, id: String(body.id || '').trim(), origin, payload: body.payload || {} });
      const warnTxt = res.warnings?.length ? ` (note: ${res.warnings.join('; ')})` : '';
      return jsonRes(request, { ok: true, event: res.event, msg: `Updated live event "${res.event.title}" & synced Discord!${warnTxt}` });
    }

    if (action === 'studio_event_advance') {
      const rows = await sb(`server_events?id=eq.${encodeURIComponent(String(body.id || '').trim())}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`);
      const ev = rows && rows[0];
      if (!ev) return jsonRes(request, { ok: false, error: 'Event not found' }, 404);
      const res = await advanceEventPhase(ev, origin);
      return jsonRes(request, { ok: true, msg: res.msg });
    }

    if (action === 'studio_event_cancel') {
      _mem.delete('guild_struct');
      const res = await cancelEvent(guildId, String(body.id || '').trim(), { deleteChannels: body.deleteChannels !== false, origin });
      return jsonRes(request, {
        ok: true,
        msg: `Cancelled "${res.event.title}"${res.deletedCount ? ` & deleted ${res.deletedCount} channel(s)/category` : ''}.`,
      });
    }

    if (action === 'studio_reminder_create') {
      const rem = await createReminderFromStudio({ guildId, creatorId: actorId, payload: body.payload || {} });
      return jsonRes(request, { ok: true, reminder: rem, msg: `Scheduled reminder (${rem.id})!` });
    }

    if (action === 'studio_reminder_update') {
      const rem = await updateReminderFromStudio({ guildId, id: String(body.id || '').trim(), payload: body.payload || {} });
      return jsonRes(request, { ok: true, reminder: rem, msg: `Updated reminder (${rem.id})!` });
    }

    if (action === 'studio_reminder_cancel') {
      const id = String(body.id || '').trim();
      const locked = await sb(`mod_reminders?id=eq.${encodeURIComponent(id)}&guild_id=eq.${encodeURIComponent(guildId)}&status=eq.pending`, {
        method: 'PATCH',
        prefer: 'return=representation',
        body: { status: 'cancelled' },
      });
      if (!locked || !locked.length) return jsonRes(request, { ok: false, error: 'Pending reminder not found' }, 404);
      return jsonRes(request, { ok: true, msg: `Cancelled reminder (${id}).` });
    }

    if (action === 'studio_reminder_send_now') {
      const id = String(body.id || '').trim();
      const rows = await sb(`mod_reminders?id=eq.${encodeURIComponent(id)}&guild_id=eq.${encodeURIComponent(guildId)}&status=eq.pending&select=*`);
      const r = rows && rows[0];
      if (!r) return jsonRes(request, { ok: false, error: 'Pending reminder not found' }, 404);
      const ok = await fireReminderNow(r);
      return jsonRes(request, { ok, msg: ok ? 'Reminder posted to Discord!' : 'Failed to post reminder.' });
    }

    if (action === 'studio_delete_record') {
      const res = await deleteCommunityRecord(guildId, String(body.kind || ''), String(body.id || ''));
      return jsonRes(request, { ok: true, msg: res.msg });
    }

    if (action === 'studio_purge_storage') {
      const rep = await purgeOldCommunityStorage({
        maxAgeDays: Number(body.maxAgeDays ?? 7),
        purgeFinishedLogs: Boolean(body.purgeFinishedLogs),
      });
      return jsonRes(request, {
        ok: true,
        report: rep,
        msg: `Cleaned ${rep.mediaDeleted} image(s), ${rep.draftsDeleted} draft(s), ${rep.remindersDeleted} old reminder(s)${rep.logsDeleted ? `, ${rep.logsDeleted} finished log(s)` : ''}!`,
      });
    }

    if (action === 'studio_save_preset') {
      const kind = body.kind === 'event' ? 'event' : 'giveaway';
      const name = String(body.name || '').trim().slice(0, 32);
      if (!name) return jsonRes(request, { ok: false, error: 'Preset name required' }, 400);
      const presets = await getMeta('studio_presets', { giveaway: {}, event: {} });
      presets[kind] = presets[kind] && typeof presets[kind] === 'object' ? presets[kind] : {};
      // Store design without transient media_id so presets stay lightweight & reusable
      const cleanDesign = JSON.parse(JSON.stringify(body.design || {}));
      delete cleanDesign.media_id;
      delete cleanDesign.rules;
      if (cleanDesign.winner) delete cleanDesign.winner.media_id;
      if (cleanDesign.podium) delete cleanDesign.podium.media_id;
      presets[kind][name] = cleanDesign;
      await setMeta('studio_presets', presets);
      return jsonRes(request, { ok: true, presets, msg: `Saved preset "${name}"!` });
    }

    if (action === 'studio_delete_preset') {
      const kind = body.kind === 'event' ? 'event' : 'giveaway';
      const name = String(body.name || '').trim();
      const presets = await getMeta('studio_presets', { giveaway: {}, event: {} });
      if (presets[kind]) delete presets[kind][name];
      await setMeta('studio_presets', presets);
      return jsonRes(request, { ok: true, presets, msg: `Deleted preset "${name}".` });
    }

    if (action === 'studio_giveaway_mod_get') {
      const details = await getGiveawayModDetails(guildId, String(body.id || '').trim());
      return jsonRes(request, { ok: true, details });
    }

    if (action === 'studio_giveaway_mod_op') {
      const res = await moderateGiveaway({
        guildId,
        gwId: String(body.id || '').trim(),
        op: String(body.op || '').trim(),
        userId: String(body.userId || '').trim(),
        origin,
      });
      return jsonRes(request, { ok: true, msg: res.msg, details: res.details });
    }

    if (action === 'studio_event_mod_get') {
      const details = await getEventModDetails(guildId, String(body.id || '').trim());
      return jsonRes(request, { ok: true, details });
    }

    if (action === 'studio_event_mod_op') {
      const res = await moderateEvent({
        guildId,
        evId: String(body.id || '').trim(),
        op: String(body.op || '').trim(),
        userId: String(body.userId || '').trim(),
        entryId: String(body.entryId || '').trim(),
        actorId,
        origin,
      });
      return jsonRes(request, { ok: true, msg: res.msg, details: res.details });
    }

    if (action === 'studio_save_comm_settings') {
      const saved = await saveCommunitySettings(body.settings || {});
      return jsonRes(request, { ok: true, communitySettings: saved, msg: 'Saved server permissions & safety settings!' });
    }

    if (action === 'studio_global_ban') {
      const targetId = String(body.userId || '').match(/\d{15,22}/)?.[0] || '';
      if (!targetId) return jsonRes(request, { ok: false, error: 'Valid Discord User ID required.' }, 400);
      const cur = await getCommunitySettings(true);
      const bans = { ...(cur.global_bans || {}) };
      if (body.op === 'remove') {
        delete bans[targetId];
        const saved = await saveCommunitySettings({ global_bans: bans });
        return jsonRes(request, { ok: true, communitySettings: saved, msg: `Unbanned ${targetId} from Giveaways & Events.` });
      }
      const scope = ['giveaways', 'events', 'both'].includes(body.scope) ? body.scope : 'both';
      bans[targetId] = {
        scope,
        reason: String(body.reason || 'staff decision').trim().slice(0, 140),
        by: actorName,
        at: new Date().toISOString(),
      };
      const saved = await saveCommunitySettings({ global_bans: bans });
      return jsonRes(request, { ok: true, communitySettings: saved, msg: `Banned ${targetId} from ${scope === 'both' ? 'Giveaways & Events' : scope}.` });
    }

    // ===== STARBOARD & ROLES MANAGER (MOD + ADMIN, WITH STRICT SAFETY LOCKS) =====
    if (action === 'starboard_save_config') {
      const cfg = body.config || {};
      const chId = String(cfg.channel_id || '1588038574664716319').match(/\d{15,22}/)?.[0] || '1588038574664716319';
      const threshold = Math.max(1, Math.min(50, Number(cfg.threshold || 3)));
      const emojis = Array.isArray(cfg.emojis)
        ? cfg.emojis.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 6)
        : String(cfg.emojis || '⭐').split(/[\s,]+/).map((s) => s.trim()).filter(Boolean).slice(0, 6);
      const cleanArr = (arr) => [...new Set((Array.isArray(arr) ? arr : []).map((x) => String(x || '').match(/\d{15,22}/)?.[0]).filter(Boolean))];
      const next = {
        guild_id: guildId,
        channel_id: chId,
        threshold,
        emojis: emojis.length ? emojis : ['⭐'],
        ignored_channel_ids: cleanArr(cfg.ignored_channel_ids),
        ignored_category_ids: cleanArr(cfg.ignored_category_ids),
        allow_self_star: Boolean(cfg.allow_self_star),
        allow_bots: Boolean(cfg.allow_bots),
        updated_at: new Date().toISOString(),
      };
      await sb('starboard_config', { method: 'POST', prefer: 'resolution=merge-duplicates', body: next });
      return jsonRes(request, { ok: true, starboardConfig: next, msg: `Saved Starboard settings (${threshold} stars -> <#${chId}>)!` });
    }

    if (action === 'starboard_mod_post') {
      const msgId = String(body.messageId || '').match(/\d{15,22}/)?.[0] || '';
      const op = String(body.op || '').trim();
      if (!msgId) return jsonRes(request, { ok: false, error: 'Missing messageId.' }, 400);
      const rows = await sb(`starboard_posts?message_id=eq.${encodeURIComponent(msgId)}&select=*`);
      const post = rows?.[0];
      if (!post) return jsonRes(request, { ok: false, error: 'Starboard post not found.' }, 404);
      if (op === 'toggle_pick') {
        const nextPick = !post.staff_pick;
        await sb(`starboard_posts?message_id=eq.${encodeURIComponent(msgId)}`, {
          method: 'PATCH',
          body: { staff_pick: nextPick, staff_pick_by: nextPick ? actorName : null, updated_at: new Date().toISOString() },
        });
        return jsonRes(request, { ok: true, msg: nextPick ? 'Marked as Staff Pick!' : 'Removed Staff Pick badge.' });
      }
      if (op === 'toggle_hide') {
        const nextHide = !post.hidden;
        await sb(`starboard_posts?message_id=eq.${encodeURIComponent(msgId)}`, {
          method: 'PATCH',
          body: { hidden: nextHide, updated_at: new Date().toISOString() },
        });
        return jsonRes(request, { ok: true, msg: nextHide ? 'Hidden from website archive.' : 'Visible on website archive again.' });
      }
      if (op === 'delete') {
        const cfgRows = await sb(`starboard_config?guild_id=eq.${encodeURIComponent(guildId)}&select=channel_id`).catch(() => []);
        const sbCh = cfgRows?.[0]?.channel_id || '1588038574664716319';
        if (post.starboard_msg_id && sbCh) {
          await fetch(`https://discord.com/api/v10/channels/${encodeURIComponent(sbCh)}/messages/${encodeURIComponent(post.starboard_msg_id)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bot ${BOT_TOKEN}` },
          }).catch(() => {});
        }
        await sb(`starboard_posts?message_id=eq.${encodeURIComponent(msgId)}`, { method: 'DELETE' });
        return jsonRes(request, { ok: true, msg: 'Deleted post from Discord Starboard and website archive.' });
      }
      return jsonRes(request, { ok: false, error: 'Unknown starboard op.' }, 400);
    }

    if (action === 'roles_member_get') {
      const targetId = String(body.userId || '').match(/\d{15,22}/)?.[0] || '';
      if (!targetId) return jsonRes(request, { ok: false, error: 'Valid Discord User ID required.' }, 400);
      const r = await fetch(`https://discord.com/api/v10/guilds/${guildId}/members/${encodeURIComponent(targetId)}`, {
        headers: { Authorization: `Bot ${BOT_TOKEN}` },
      });
      if (!r.ok) return jsonRes(request, { ok: false, error: `Member not found in server (Discord ${r.status}).` }, 404);
      const m = await r.json();
      return jsonRes(request, {
        ok: true,
        member: {
          id: m.user?.id || targetId,
          username: m.nick || m.user?.global_name || m.user?.username || targetId,
          roles: Array.isArray(m.roles) ? m.roles : [],
        },
      });
    }

    if (action === 'roles_member_toggle') {
      const targetId = String(body.userId || '').match(/\d{15,22}/)?.[0] || '';
      const roleId = String(body.roleId || '').match(/\d{15,22}/)?.[0] || '';
      const give = Boolean(body.give);
      if (!targetId || !roleId) return jsonRes(request, { ok: false, error: 'Valid userId and roleId required.' }, 400);

      const [struct, rmCfg] = await Promise.all([
        getGuildStructure(),
        getMeta('role_manager_settings', { mod_safe_role_ids: [] }),
      ]);
      const targetRole = (struct.roles || []).find((r) => r.id === roleId);
      if (!targetRole) return jsonRes(request, { ok: false, error: 'Role not found or is bot-managed.' }, 404);
      if (targetRole.aboveBot) return jsonRes(request, { ok: false, error: `Cannot edit @${targetRole.name} because it sits above Eutychus Jr.'s highest role.` }, 403);

      // Strict Mod Lock: Mods can ONLY toggle roles on the Admin-approved safe allowlist, NEVER dangerous/staff/admin roles!
      if (role !== 'admin') {
        const allowList = Array.isArray(rmCfg?.mod_safe_role_ids) ? rmCfg.mod_safe_role_ids : [];
        if (targetRole.dangerous || !allowList.includes(roleId)) {
          return jsonRes(request, { ok: false, error: `Restricted: Mods are not allowed to toggle @${targetRole.name}.` }, 403);
        }
      }

      const dRes = await fetch(`https://discord.com/api/v10/guilds/${guildId}/members/${encodeURIComponent(targetId)}/roles/${encodeURIComponent(roleId)}`, {
        method: give ? 'PUT' : 'DELETE',
        headers: {
          Authorization: `Bot ${BOT_TOKEN}`,
          'X-Audit-Log-Reason': encodeURIComponent(`${give ? 'Assigned' : 'Removed'} by ${actorName} via Staff Panel`),
        },
      });
      if (!dRes.ok) return jsonRes(request, { ok: false, error: `Discord rejected role edit (HTTP ${dRes.status} - check Manage Roles perm & role hierarchy).` }, 400);

      await logMod({
        guild_id: guildId,
        target_id: targetId,
        target_name: body.targetName || targetId,
        actor_id: actorId,
        actor_name: actorName,
        actor_role: role,
        action: give ? 'role_add' : 'role_remove',
        reason: `${give ? '+' : '-'} @${targetRole.name}${body.reason ? ` (${String(body.reason).slice(0, 120)})` : ''}`,
      });
      return jsonRes(request, { ok: true, msg: `${give ? 'Assigned' : 'Removed'} @${targetRole.name} on ${body.targetName || targetId}!` });
    }

    // ADMIN ONLY
    if (role !== 'admin') return jsonRes(request, { ok: false, error: 'admin role required' }, 403);
    if (action === 'roles_save_allowlist') {
      const ids = [...new Set((Array.isArray(body.mod_safe_role_ids) ? body.mod_safe_role_ids : []).map((x) => String(x || '').match(/\d{15,22}/)?.[0]).filter(Boolean))];
      const struct = await getGuildStructure();
      const safeIds = ids.filter((id) => {
        const r = (struct.roles || []).find((x) => x.id === id);
        return r && !r.dangerous && !r.aboveBot;
      });
      const saved = { mod_safe_role_ids: safeIds };
      await setMeta('role_manager_settings', saved);
      return jsonRes(request, { ok: true, roleManagerSettings: saved, msg: `Saved Mod Safe Role Allowlist (${safeIds.length} safe role(s))!` });
    }

    if (action === 'lore_save_access') {
      const cfg = body.settings || {};
      const cleanArr = (arr) => [...new Set((Array.isArray(arr) ? arr : []).map((x) => String(x || '').match(/\d{15,22}/)?.[0]).filter(Boolean))];
      const saved = {
        asset_channel_id: String(cfg.asset_channel_id || '').match(/\d{15,22}/)?.[0] || '',
        forum_channel_id: String(cfg.forum_channel_id || '1579713375850467449').match(/\d{15,22}/)?.[0] || '1579713375850467449',
        creator_user_ids: [...new Set(['1488893791774441613', ...cleanArr(cfg.creator_user_ids)])],
        lore_editor_role_ids: cleanArr(cfg.lore_editor_role_ids),
        site_designer_role_ids: cleanArr(cfg.site_designer_role_ids),
      };
      await setMeta('lore_access_settings', saved);
      return jsonRes(request, { ok: true, loreAccessSettings: saved, msg: 'Saved Lore Studio roles & private asset channel!' });
    }

    if (action === 'sync_commands') {
      const r = await fetch(`${origin}/api/jr?register=${encodeURIComponent(SETUP_SECRET)}&guild=${encodeURIComponent(guildId)}`);
      const j = await r.json().catch(() => ({ ok: false }));
      if (!r.ok || !j.ok) return jsonRes(request, { ok: false, error: j.error || `Discord ${r.status}` }, 400);
      return jsonRes(request, { ok: true, msg: `Synced ${j.count} slash commands (duplicates cleared)!` });
    }

    if (action === 'toggle_bypass') {
      if (!uid) return jsonRes(request, { ok: false, error: 'missing userId' }, 400);
      await sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}`, {
        method: 'PATCH',
        body: { bypass_cooldowns: Boolean(body.enabled), updated_at: new Date().toISOString() },
      });
      return jsonRes(request, { ok: true, msg: `Cooldown bypass ${body.enabled ? 'ON' : 'OFF'} for ${uid}` });
    }

    if (action === 'sync_emojis') {
      const res = await syncBotApplicationEmojis();
      return jsonRes(request, { ok: true, msg: `Synced bot emojis: ${res.uploaded} added, ${res.skipped} already there` });
    }

    if (action === 'ban' || action === 'unban') {
      if (!uid) return jsonRes(request, { ok: false, error: 'missing userId' }, 400);
      const r = await fetch(`https://discord.com/api/v10/guilds/${guildId}/bans/${encodeURIComponent(uid)}`, {
        method: action === 'ban' ? 'PUT' : 'DELETE',
        headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json', 'X-Audit-Log-Reason': encodeURIComponent(reason) },
        body: action === 'ban' ? JSON.stringify({ delete_message_seconds: 0 }) : undefined,
      });
      if (!r.ok) return jsonRes(request, { ok: false, error: `Discord ${r.status} (check Ban Members perm)` }, 400);
      await logMod({ guild_id: guildId, target_id: uid, target_name: body.targetName || uid, actor_id: actorId, actor_name: actorName, actor_role: 'admin', action, reason });
      return jsonRes(request, { ok: true, msg: `${action === 'ban' ? 'Banned' : 'Unbanned'} ${uid}` });
    }

    if (action === 'edit_user') {
      if (!uid) return jsonRes(request, { ok: false, error: 'missing userId' }, 400);
      const patch = { updated_at: new Date().toISOString() };
      if (body.wallet !== undefined) patch.wallet = Math.max(0, Number(body.wallet));
      if (body.vault !== undefined) patch.vault = Math.max(0, Number(body.vault));
      if (body.bounty !== undefined) patch.bounty = Math.max(0, Number(body.bounty));
      if (body.burrow_level !== undefined) patch.burrow_level = Math.max(0, Math.min(3, Number(body.burrow_level)));
      await sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}`, { method: 'PATCH', body: patch });
      return jsonRes(request, { ok: true, msg: 'Saved player' });
    }

    if (action === 'clear_stuck_spawn') {
      const settings = await getMeta('settings', { catch_channel_id: '' });
      const chId = (body.channelId || settings.catch_channel_id || '').trim();
      const filter = chId ? `channel_id=eq.${encodeURIComponent(chId)}&caught_by=is.null` : 'caught_by=is.null';
      await sb(`rodent_spawns?${filter}`, {
        method: 'PATCH',
        body: { caught_by: 'cleared', caught_by_name: 'admin cleared', caught_at: new Date().toISOString() },
      });
      settings.next_spawn_at = null;
      await setMeta('settings', settings);
      return jsonRes(request, { ok: true, msg: 'Cleared stuck waiting spawn and reset timer' });
    }

    if (action === 'wipe_user') {
      if (!uid) return jsonRes(request, { ok: false, error: 'missing userId' }, 400);
      await Promise.all([
        sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}`, {
          method: 'PATCH',
          body: {
            wallet: 100, vault: 0, vault_cap: 2500, karma: 0, bounty: 0, burrow_level: 0,
            daily_streak: 0, padlocks: 0, lucky_crumbs: 0, fake_alibis: 0,
            decoy_traps: 0, bolt_cutters: 0, loaded_dice: 0, tax_dodges: 0, top_hat: false,
            stinky_until: null, magnet_until: null, ghost_cloak_until: null,
            portfolio: {}, items: {}, squad: [], achievements: [],
            pass_xp: 0, pass_level: 0, pass_claimed: 0,
            total_catches: 0, fastest_catch_ms: null, slowest_catch_ms: null,
            purchase_counts: {}, daily_earn_log: {}, daily_earn_count: {}, stats: {},
            updated_at: new Date().toISOString(),
          },
        }),
        sb(`user_rodents?user_id=eq.${encodeURIComponent(uid)}`, { method: 'DELETE' }),
      ]);
      return jsonRes(request, { ok: true, msg: `Fully wiped ${uid} (wallet, zoo, pass, badges, stats)` });
    }

    if (action === 'reset_cd') {
      if (!uid) return jsonRes(request, { ok: false, error: 'missing userId' }, 400);
      await sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}`, {
        method: 'PATCH',
        body: { cd_daily: null, cd_burrow: null, cd_work: null, cd_forage: null, cd_skill: null, cd_fun: null, cd_expedition: null, cd_crime: null, cd_rob: null, cd_heist: null, cd_casino: null, cd_dark: null },
      });
      return jsonRes(request, { ok: true, msg: 'Cooldowns cleared' });
    }

    if (action === 'save_rarity_settings') {
      const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
      const tw = body.tier_weights && typeof body.tier_weights === 'object' ? body.tier_weights : {};
      const tiers = ['common', 'uncommon', 'rare', 'epic', 'mythic', 'legendary', 'secret'];
      const cleaned = {};
      for (const t of tiers) {
        const v = Number(tw[t]);
        cleaned[t] = Number.isFinite(v) && v >= 0 && v <= 100 ? Math.round(v * 100) / 100 : 0;
      }
      const total = Object.values(cleaned).reduce((a, b) => a + b, 0);
      if (total <= 0) return jsonRes(request, { ok: false, error: 'at least one rarity must be > 0' }, 400);
      settings.tier_weights = cleaned;
      settings.catch_bonus_pct = Math.max(0, Math.min(50, Number(body.catch_bonus_pct ?? 12)));
      settings.bonus_puzzle_pct = Math.max(0, Math.min(100, Number(body.bonus_puzzle_pct ?? 12)));
      settings.payout_mult = Math.max(0.2, Math.min(2.0, Number(body.payout_mult ?? 0.75)));
      if (body.vision_model) settings.vision_model = String(body.vision_model).trim().slice(0, 60);
      await setMeta('settings', settings);
      return jsonRes(request, { ok: true, msg: `Saved rarity odds (total ${total.toFixed(1)}%), catch bonus ${settings.catch_bonus_pct}%, bonus puzzle ${settings.bonus_puzzle_pct}%` });
    }

    if (action === 'test_vision') {
      const p = new URLSearchParams({ visiontest: SETUP_SECRET });
      if (body.model) p.set('model', String(body.model).trim());
      const r = await fetch(`${origin}/api/jr?${p.toString()}`);
      const d = await r.json();
      if (!r.ok || !d.ok) return jsonRes(request, { ok: false, error: d.error || d.result?.error || 'vision test failed' }, 400);
      const res = d.result || {};
      const srcLbl = d.source ? ` via ${d.source}` : '';
      return jsonRes(request, { ok: true, msg: res.ok ? `Vision OK (${res.model}${srcLbl}, score ${res.score}/10: ${res.reason})` : `Vision active (${res.model}${srcLbl}) - rejected dirty batch (${res.reason})` });
    }

    if (action === 'save_catch_settings') {
      const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
      settings.catch_channel_id = (body.catch_channel_id || '').trim();
      const minM = Math.max(5, Math.min(120, Number(body.spawn_min_mins || 12)));
      const maxM = Math.max(minM, Math.min(180, Number(body.spawn_max_mins || 15)));
      settings.spawn_min_mins = minM;
      settings.spawn_max_mins = maxM;
      settings.next_spawn_at = null;
      settings.ai_rares = false;
      await setMeta('settings', settings);
      return jsonRes(request, { ok: true, msg: `Saved spawn window: ${minM}-${maxM} mins` });
    }

    if (action === 'force_spawn') {
      const p = new URLSearchParams({ spawn: SETUP_SECRET, force: '1' });
      if (body.channelId) p.set('channel', body.channelId.trim());
      if (body.tier) p.set('tier', body.tier.trim());
      if (body.species) p.set('species', body.species.trim());
      const r = await fetch(`${origin}/api/jr?${p.toString()}`);
      const d = await r.json();
      if (!r.ok || !d.ok) return jsonRes(request, { ok: false, error: d.error || 'spawn failed' }, 400);
      return jsonRes(request, { ok: true, msg: `Spawned ${d.spawned} (${d.tier})` });
    }

    if (action === 'upsert_species') {
      const id = (body.id || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
      if (!id || !body.name) return jsonRes(request, { ok: false, error: 'id and name required' }, 400);
      await sb('rodent_species', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: {
          id,
          name: body.name.trim(),
          tier: body.tier || 'common',
          power: Math.max(1, Number(body.power || 10)),
          sell_value: Math.max(10, Number(body.sell_value || 40)),
          wiki_category: (body.wiki_category || '').trim() || 'Category:Pet_rats',
          image_url: String(body.image_url || '').split(/\r?\n/).map((s) => s.trim()).filter((s) => /^https?:\/\//i.test(s)).join('\n') || null,
          ai_prompt: null,
          caption: (body.caption || '').trim(),
          action_script: (body.action_script || '').trim() || null,
          enabled: body.enabled !== false,
        },
      });
      return jsonRes(request, { ok: true, msg: `Saved species ${id}` });
    }

    if (action === 'delete_species') {
      if (!body.id) return jsonRes(request, { ok: false, error: 'missing id' }, 400);
      await sb(`rodent_species?id=eq.${encodeURIComponent(body.id)}`, { method: 'DELETE' });
      return jsonRes(request, { ok: true, msg: `Deleted ${body.id}` });
    }

    if (action === 'upsert_shop_item') {
      const id = (body.id || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
      if (!id || !body.name || !body.effect_key) return jsonRes(request, { ok: false, error: 'id, name, effect_key required' }, 400);
      await sb('shop_items', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: {
          id,
          name: body.name.trim(),
          category: body.category || 'gear',
          price: Math.max(1, Number(body.price || 500)),
          stock: body.stock === '' || body.stock === undefined ? -1 : Number(body.stock),
          description: (body.description || '').trim(),
          effect_key: body.effect_key.trim(),
          role_id: (body.role_id || '').trim() || null,
          action_script: (body.action_script || '').trim() || null,
          restock_qty: Math.max(0, Number(body.restock_qty || 0)),
          restock_hours: Math.max(0, Number(body.restock_hours || 0)),
          enabled: body.enabled !== false,
          sort_order: Number(body.sort_order || 50),
        },
      });
      return jsonRes(request, { ok: true, msg: `Saved item ${id}` });
    }

    if (action === 'restock_shop_item') {
      if (!body.id) return jsonRes(request, { ok: false, error: 'missing id' }, 400);
      const nextStock = body.stock === -1 ? -1 : Math.max(0, Number(body.stock || 10));
      await sb(`shop_items?id=eq.${encodeURIComponent(body.id)}`, {
        method: 'PATCH',
        body: { stock: nextStock, last_restock_at: new Date().toISOString() },
      });
      return jsonRes(request, { ok: true, msg: nextStock < 0 ? `Set ${body.id} to unlimited stock` : `Restocked ${body.id} to ${nextStock}` });
    }

    if (action === 'save_economy_settings') {
      const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
      settings.cpi_enabled = body.cpi_enabled !== false;
      settings.cpi_target_avg = Math.max(500, Math.min(50000, Number(body.cpi_target_avg || 2500)));
      await setMeta('settings', settings);
      return jsonRes(request, { ok: true, msg: `Saved CPI settings (target avg ${settings.cpi_target_avg})` });
    }

    if (action === 'delete_shop_item') {
      if (!body.id) return jsonRes(request, { ok: false, error: 'missing id' }, 400);
      await sb(`shop_items?id=eq.${encodeURIComponent(body.id)}`, { method: 'DELETE' });
      return jsonRes(request, { ok: true, msg: `Deleted ${body.id}` });
    }

    if (action === 'maintenance') {
      const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
      settings.maintenance = Boolean(body.enabled);
      await setMeta('settings', settings);
      return jsonRes(request, { ok: true, settings });
    }

    if (action === 'toggle_game') {
      const g = (body.game || '').toLowerCase();
      const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
      const list = Array.isArray(settings.disabled_games) ? settings.disabled_games : [];
      settings.disabled_games = list.includes(g) ? list.filter((x) => x !== g) : [...list, g];
      await setMeta('settings', settings);
      return jsonRes(request, { ok: true, settings });
    }

    if (action === 'market_shock') {
      const sid = (body.stock || '').toLowerCase();
      const pct = Math.max(-50, Math.min(80, Number(body.pct || 0)));
      const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
      settings.market_bias = settings.market_bias || {};
      settings.market_bias[sid] = { hr: Math.floor(Date.now() / 3600000), pct };
      await setMeta('settings', settings);
      return jsonRes(request, { ok: true, msg: `Shocked ${sid} by ${pct >= 0 ? '+' : ''}${pct}%` });
    }

    if (action === 'reset_crown') {
      await setMeta('crown', { holder_id: null, holder_name: null, price: 8000, steals: 0 });
      return jsonRes(request, { ok: true, msg: 'Crown reset to 8,000 cheese chips' });
    }

    if (action === 'announce') {
      const ch = (body.channelId || '').trim(), msg = (body.message || '').trim();
      if (!ch || !msg) return jsonRes(request, { ok: false, error: 'channelId and message required' }, 400);
      const title = (body.title || '').trim();
      const text = title ? `### ${title}\n${msg}` : msg;
      const r = await fetch(`https://discord.com/api/v10/channels/${encodeURIComponent(ch)}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ flags: 32768, components: [{ type: 10, content: text.slice(0, 3900) }] }),
      });
      if (!r.ok) return jsonRes(request, { ok: false, error: `Discord ${r.status} (check channel ID and bot perms)` }, 400);
      return jsonRes(request, { ok: true, msg: 'Posted announcement' });
    }

    return jsonRes(request, { ok: false, error: 'unknown action' }, 400);
  } catch (err) {
    return jsonRes(request, { ok: false, error: err.message }, 500);
  }
}
