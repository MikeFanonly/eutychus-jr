// Mike's Fanclub — Public Lore Wiki, Starboard Archive, Zero-Storage Discord Proxy,
// Filtered Comments, Private Creator Studio (20s Sync) & #MiKE-LORE Forum Publisher.

import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';

const BOT_TOKEN = (process.env.JR_BOT_TOKEN || '').trim();
const SETUP_SECRET = (process.env.JR_SETUP_SECRET || '').trim();
const SB_URL = (process.env.SUPABASE_URL || '').trim();
const SB_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || '').trim();
const DEFAULT_GUILD = (process.env.GUILD_ID || '1576840159599665154').trim();
const LORE_FORUM_CH = (process.env.LORE_FORUM_CHANNEL_ID || '1579713375850467449').trim();
const PIXELMOUSE_ID = '1488893791774441613';
const ADMIN_ROLE_IDS = (process.env.ADMIN_ROLE_IDS || process.env.ADMIN_ROLE_ID || '').split(',').map((s) => s.trim()).filter(Boolean);
const MOD_ROLE_IDS = (process.env.MOD_ROLE_IDS || process.env.MOD_ROLE_ID || '').split(',').map((s) => s.trim()).filter(Boolean);
const SESSION_SECRET = process.env.SESSION_SECRET || SETUP_SECRET || BOT_TOKEN || 'fallback';

const ALLOWED_ORIGINS = [
  'https://mikefanonly.github.io',
  'https://eutychus-jr.vercel.app',
];

const _mem = new Map();
const memGet = (k) => { const h = _mem.get(k); return h && h.exp > Date.now() ? h.v : null; };
const memSet = (k, v, ttl) => { _mem.set(k, { v, exp: Date.now() + ttl }); return v; };

const cleanId = (s) => { const m = String(s || '').match(/\d{15,22}/); return m ? m[0] : ''; };
const cleanSlug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70);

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

function jsonRes(req, data, status = 200, extraHeaders = {}) {
  return Response.json(data, { status, headers: { ...corsHeaders(req), ...extraHeaders } });
}

export async function OPTIONS(request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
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

async function sb(path, { method = 'GET', body, prefer } = {}) {
  const headers = { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json' };
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`db ${res.status}: ${text.slice(0, 180)}`);
  return text ? JSON.parse(text) : null;
}

async function discordApi(path, { method = 'GET', body } = {}) {
  const res = await fetch(`https://discord.com/api/v10${path}`, {
    method,
    headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  return { ok: res.ok, status: res.status, data, raw: text };
}

async function discordMultipart(path, method, payload, files = []) {
  const fd = new FormData();
  const attachments = files.map((f, idx) => ({ id: idx, filename: f.filename }));
  const finalPayload = payload.message
    ? { ...payload, message: { ...payload.message, attachments } }
    : { ...payload, attachments };
  fd.append('payload_json', JSON.stringify(finalPayload));
  files.forEach((f, idx) => {
    fd.append(`files[${idx}]`, new Blob([f.buf], { type: f.mime }), f.filename);
  });
  const res = await fetch(`https://discord.com/api/v10${path}`, {
    method,
    headers: { Authorization: `Bot ${BOT_TOKEN}` },
    body: fd,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  return { ok: res.ok, status: res.status, data, raw: text };
}

async function getLoreAccessSettings(force = false) {
  if (!force) {
    const hit = memGet('lore_access');
    if (hit) return hit;
  }
  const def = {
    asset_channel_id: '',
    forum_channel_id: LORE_FORUM_CH,
    creator_user_ids: [PIXELMOUSE_ID],
    lore_editor_role_ids: [],
    site_designer_role_ids: [],
  };
  try {
    const rows = await sb('economy_meta?key=eq.lore_access_settings&select=val');
    const v = rows?.[0]?.val;
    if (v && typeof v === 'object') {
      const merged = {
        asset_channel_id: cleanId(v.asset_channel_id),
        forum_channel_id: cleanId(v.forum_channel_id) || LORE_FORUM_CH,
        creator_user_ids: [...new Set([PIXELMOUSE_ID, ...(Array.isArray(v.creator_user_ids) ? v.creator_user_ids.map(cleanId).filter(Boolean) : [])])],
        lore_editor_role_ids: Array.isArray(v.lore_editor_role_ids) ? [...new Set(v.lore_editor_role_ids.map(cleanId).filter(Boolean))] : [],
        site_designer_role_ids: Array.isArray(v.site_designer_role_ids) ? [...new Set(v.site_designer_role_ids.map(cleanId).filter(Boolean))] : [],
      };
      return memSet('lore_access', merged, 30_000);
    }
  } catch {}
  return memSet('lore_access', def, 30_000);
}

async function getGuildBasics() {
  const hit = memGet('guild_basics');
  if (hit) return hit;
  const res = await discordApi(`/guilds/${DEFAULT_GUILD}`);
  if (!res.ok || !res.data) return { ownerId: '', adminBitRoles: new Set() };
  const adminBitRoles = new Set((res.data.roles || []).filter((r) => {
    try { return (BigInt(r.permissions || '0') & 8n) !== 0n; } catch { return false; }
  }).map((r) => r.id));
  return memSet('guild_basics', { ownerId: res.data.owner_id, adminBitRoles }, 300_000);
}

// 5-Tier Live Role Resolution: creator (Pixelmouse) | admin | lore | designer | staff | member | guest
async function resolveWikiAuth(req) {
  const h = (req.headers.get('authorization') || '').trim();
  const tok = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  const sess = verifyToken(tok);
  if (!sess?.id) {
    return { loggedIn: false, inGuild: false, user: null, role: 'guest', label: 'Guest', perms: { lore: false, design: false, mod: false, logs: false, creatorStudio: false } };
  }

  const cacheKey = `wauth:${sess.id}`;
  const hit = memGet(cacheKey);
  if (hit) return { ...hit, user: sess };

  const [guild, memRes, access] = await Promise.all([
    getGuildBasics(),
    discordApi(`/guilds/${DEFAULT_GUILD}/members/${encodeURIComponent(sess.id)}`),
    getLoreAccessSettings(),
  ]);

  const inGuild = memRes.ok && Boolean(memRes.data);
  const roles = inGuild && Array.isArray(memRes.data.roles) ? memRes.data.roles : [];
  const isCreator = access.creator_user_ids.includes(sess.id);
  const isAdmin = inGuild && (
    sess.id === guild.ownerId ||
    roles.some((r) => ADMIN_ROLE_IDS.includes(r)) ||
    roles.some((r) => guild.adminBitRoles.has(r))
  );
  const isLoreEditor = inGuild && roles.some((r) => access.lore_editor_role_ids.includes(r));
  const isSiteDesigner = inGuild && roles.some((r) => access.site_designer_role_ids.includes(r));
  const isStaff = inGuild && roles.some((r) => MOD_ROLE_IDS.includes(r));

  let role = inGuild ? 'member' : 'guest';
  let label = inGuild ? 'Member' : 'Guest';
  if (isCreator) { role = 'creator'; label = 'Mike Creator'; }
  else if (isAdmin) { role = 'admin'; label = 'Admin'; }
  else if (isLoreEditor && isSiteDesigner) { role = 'lore_designer'; label = 'Lore & Design'; }
  else if (isLoreEditor) { role = 'lore'; label = 'Lore Editor'; }
  else if (isSiteDesigner) { role = 'designer'; label = 'Site Designer'; }
  else if (isStaff) { role = 'staff'; label = 'Staff'; }

  const perms = {
    lore: isCreator || isAdmin || isLoreEditor,
    design: isCreator || isAdmin || isSiteDesigner,
    mod: isCreator || isAdmin || isStaff,
    logs: isCreator || isAdmin || isLoreEditor || isSiteDesigner || isStaff,
    creatorStudio: isCreator || isAdmin,
  };

  const resolved = { loggedIn: true, inGuild, user: sess, role, label, perms };
  memSet(cacheKey, resolved, 45_000);
  return resolved;
}

// Default clean site config (no hardcoded personal names, no example lore)
const DEFAULT_SITE_CONFIG = {
  name: "Mike's Lore",
  navBadge: 'Wiki',
  heroTag: 'OFFICIAL LORE ARCHIVE',
  logoImg: 'https://mikefanonly.github.io/mikes-fanclub/pfp.jpg',
  logoPos: { x: 50, y: 50, z: 100 },
  heroBanner: 'https://mikefanonly.github.io/mikes-fanclub/banner.jpg',
  bannerPos: { x: 50, y: 40, z: 100 },
  intro: 'Characters, story chapters, locations, and notes from Mike\'s universe.',
  btn1: 'Start Reading',
  btn2: 'Search Lore',
  trendHeading: 'Featured Lore',
  catHeading: 'Categories',
  timelineHeading: 'Story Timeline',
  moreHeading: "More from Mike's Lore",
  statLabels: ['Pages', 'Characters', 'Chapters', 'Comments'],
  footer1: "Mike's Lore Wiki",
  footer2: 'Mike created by @Pixelmouse',
  drawerSub: 'Mike created by @Pixelmouse',
  defaultTheme: 'cheese',
  accentOverride: '',
  font: 'sans',
  radius: 18,
  bgUrl: '',
  bgPos: { x: 50, y: 50, z: 100 },
  bgDim: 72,
  bgBlur: 0,
  wavyTitle: true,
  showDrip: true,
  floatBg: true,
  scrollAnim: true,
  showMusic: true,
  showStats: true,
  popupOn: true,
  popupTxt: 'Check out the latest Lore pages and Starboard picks!',
  categories: [
    { id: 'Characters', emoji: '🐭', grad: 'linear-gradient(135deg,#78350f,#451a03)', img: '', pos: { x: 50, y: 50, z: 100 } },
    { id: 'Chapters', emoji: '📖', grad: 'linear-gradient(135deg,#1e3a5f,#0f172a)', img: '', pos: { x: 50, y: 50, z: 100 } },
    { id: 'Locations', emoji: '🗺️', grad: 'linear-gradient(135deg,#064e3b,#0f172a)', img: '', pos: { x: 50, y: 50, z: 100 } },
    { id: 'Items', emoji: '✨', grad: 'linear-gradient(135deg,#4c1d95,#1e1b4b)', img: '', pos: { x: 50, y: 50, z: 100 } },
  ],
  timeline: [],
  commentFilter: {
    maxRecent: 15,
    action: 'block',
    blockLinks: true,
    extraWords: '',
  },
};

async function getSiteConfig() {
  try {
    const rows = await sb('lore_site_config?id=eq.main&select=config');
    const saved = rows?.[0]?.config;
    if (saved && typeof saved === 'object') {
      return {
        ...DEFAULT_SITE_CONFIG,
        ...saved,
        commentFilter: { ...DEFAULT_SITE_CONFIG.commentFilter, ...(saved.commentFilter || {}) },
        categories: Array.isArray(saved.categories) && saved.categories.length ? saved.categories : DEFAULT_SITE_CONFIG.categories,
        timeline: Array.isArray(saved.timeline) ? saved.timeline : [],
      };
    }
  } catch {}
  return { ...DEFAULT_SITE_CONFIG };
}

// Server-side Explicit Language & Leetspeak Comment Filter
const BASE_BAD_WORDS = [
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'cunt', 'dick', 'cock', 'pussy', 'whore', 'slut',
  'faggot', 'nigger', 'nigga', 'retard', 'kys', 'kill yourself', 'porn', 'hentai', 'nude', 'sex',
  'motherfucker', 'bullshit', 'dumbass', 'jackass', 'twat', 'wanker', 'chutiya', 'madarchod', 'bhenchod', 'lund', 'gaand',
];

function normalizeText(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[@4]/g, 'a').replace(/[3]/g, 'e').replace(/[1!|]/g, 'i')
    .replace(/[0]/g, 'o').replace(/[$5]/g, 's').replace(/[7]/g, 't')
    .replace(/(.)\1{2,}/g, '$1$1');
}

function filterCommentServer(rawText, filterCfg) {
  const text = String(rawText || '').trim();
  if (!text) return { ok: false, error: 'Write a comment first.' };
  if (text.length > 400) return { ok: false, error: 'Comments must be under 400 characters.' };
  if (filterCfg.blockLinks && /(https?:\/\/|discord\.gg\/|discord\.com\/invite\/|www\.)/i.test(text)) {
    return { ok: false, error: 'Links and server invites are not allowed in comments.' };
  }
  const extras = String(filterCfg.extraWords || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const words = [...new Set([...BASE_BAD_WORDS, ...extras])];
  const norm = normalizeText(text);
  const squished = norm.replace(/[^a-z]/g, '');

  let hit = false;
  for (const w of words) {
    const cleanW = w.replace(/[^a-z ]/g, '');
    if (!cleanW) continue;
    const rx = new RegExp(`\\b${cleanW.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (rx.test(norm) || (cleanW.length >= 4 && !cleanW.includes(' ') && squished.includes(cleanW))) {
      hit = true;
      break;
    }
  }
  if (!hit) return { ok: true, text, censored: false };
  if (filterCfg.action !== 'censor') {
    return { ok: false, error: 'Comment blocked by the language filter. Keep it clean!' };
  }
  let out = text;
  for (const w of words) {
    const escW = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escW, 'gi'), '***');
  }
  return { ok: true, text: out, censored: true };
}

function decodeBase64Image(dataUrl) {
  const m = String(dataUrl || '').trim().match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  const mime = m[1] === 'image/jpg' ? 'image/jpeg' : m[1];
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > 6_000_000) return null;
  const ext = mime.includes('png') ? 'png' : mime.includes('gif') ? 'gif' : mime.includes('webp') ? 'webp' : 'jpg';
  return { buf, mime, ext };
}

async function addAuditLog({ auth, targetType, targetId, targetTitle, summary, snapshot = null }) {
  try {
    await sb('lore_audit_logs', {
      method: 'POST',
      body: {
        id: 'log_' + randomBytes(5).toString('hex'),
        actor_id: auth.user.id,
        actor_name: auth.user.username || 'staff',
        actor_role: auth.label,
        target_type: targetType,
        target_id: targetId,
        target_title: String(targetTitle || '').slice(0, 140),
        summary: String(summary || '').slice(0, 240),
        snapshot,
      },
    });
  } catch {}
}

async function getForumAvailableTags(forumChannelId) {
  const chId = cleanId(forumChannelId) || LORE_FORUM_CH;
  const cacheKey = `ftags:${chId}`;
  const hit = memGet(cacheKey);
  if (hit) return hit;
  const res = await discordApi(`/channels/${chId}`);
  if (!res.ok || !Array.isArray(res.data?.available_tags)) return [];
  const tags = res.data.available_tags.map((t) => ({
    id: t.id,
    name: t.name,
    emoji_name: t.emoji_name || '',
    emoji_id: t.emoji_id || '',
    moderated: Boolean(t.moderated),
  }));
  return memSet(cacheKey, tags, 60_000);
}

// =====================================================================
// GET ROUTES (Public Wiki, Starboard, What's New, Fresh Discord Proxy, Creator Workspace)
// =====================================================================
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const action = (searchParams.get('action') || 'public_wiki').trim();

  // 1. ZERO-STORAGE DISCORD FRESH-URL IMAGE PROXY
  if (action === 'img') {
    const ch = cleanId(searchParams.get('ch'));
    const msg = cleanId(searchParams.get('msg'));
    const idx = Math.max(0, Math.min(9, Number(searchParams.get('i') || 0)));
    if (!ch || !msg) return new Response('not found', { status: 404, headers: corsHeaders(request) });

    const cKey = `img:${ch}:${msg}:${idx}`;
    const cachedUrl = memGet(cKey);
    if (cachedUrl) {
      return new Response(null, {
        status: 302,
        headers: { ...corsHeaders(request), Location: cachedUrl, 'Cache-Control': 'public, max-age=1200' },
      });
    }

    // Allowlist check: only serve from Starboard posts, configured #lore-assets, or #MiKE-LORE forum threads!
    const access = await getLoreAccessSettings();
    let allowed = Boolean(access.asset_channel_id && ch === access.asset_channel_id) || ch === access.forum_channel_id;
    if (!allowed) {
      const sbRows = await sb(`starboard_posts?message_id=eq.${encodeURIComponent(msg)}&channel_id=eq.${encodeURIComponent(ch)}&hidden=eq.false&select=message_id`).catch(() => []);
      if (sbRows?.length) allowed = true;
    }
    if (!allowed) {
      const chInfo = await discordApi(`/channels/${ch}`);
      if (chInfo.ok && chInfo.data?.parent_id === access.forum_channel_id) allowed = true;
    }
    if (!allowed) return new Response('forbidden', { status: 403, headers: corsHeaders(request) });

    const mRes = await discordApi(`/channels/${ch}/messages/${msg}`);
    if (!mRes.ok || !mRes.data) return new Response('image not found', { status: 404, headers: corsHeaders(request) });
    const attUrl = mRes.data.attachments?.[idx]?.url || mRes.data.attachments?.[0]?.url || mRes.data.embeds?.[0]?.image?.url || '';
    if (!attUrl) return new Response('no attachment', { status: 404, headers: corsHeaders(request) });

    memSet(cKey, attUrl, 20 * 60_000);
    return new Response(null, {
      status: 302,
      headers: { ...corsHeaders(request), Location: attUrl, 'Cache-Control': 'public, max-age=1200' },
    });
  }

  try {
    // 2. LIGHTWEIGHT HOMEPAGE "WHAT'S NEW" POPUP FEED
    if (action === 'whats_new') {
      const [siteConfig, latestLore, latestStar] = await Promise.all([
        getSiteConfig(),
        sb("lore_pages?status=neq.Draft%20(Hidden)&select=slug,title,category,updated_at&order=updated_at.desc&limit=1").catch(() => []),
        sb('starboard_posts?hidden=eq.false&select=message_id,author_name,channel_name,star_count,has_media,staff_pick,msg_created_at&order=updated_at.desc&limit=1').catch(() => []),
      ]);
      const lore = latestLore?.[0] || null;
      const star = latestStar?.[0] || null;
      const latestKey = [lore?.slug || '', lore?.updated_at || '', star?.message_id || '', siteConfig.popupTxt || ''].join('|');
      return jsonRes(request, {
        ok: true,
        enabled: siteConfig.popupOn !== false,
        customText: siteConfig.popupTxt || '',
        latestLore: lore,
        latestStar: star,
        versionKey: latestKey,
      }, 200, { 'Cache-Control': 'public, max-age=30' });
    }

    // 3. PUBLIC STARBOARD ARCHIVE FEED
    if (action === 'starboard') {
      const [posts, cfgRows] = await Promise.all([
        sb(`starboard_posts?guild_id=eq.${encodeURIComponent(DEFAULT_GUILD)}&hidden=eq.false&order=msg_created_at.desc&limit=100`).catch(() => []),
        sb(`starboard_config?guild_id=eq.${encodeURIComponent(DEFAULT_GUILD)}&select=channel_id,threshold,emojis`).catch(() => []),
      ]);
      return jsonRes(request, {
        ok: true,
        config: cfgRows?.[0] || { channel_id: '1588038574664716319', threshold: 3, emojis: ['⭐'] },
        posts: posts || [],
      }, 200, { 'Cache-Control': 'public, max-age=20' });
    }

    // 4. PUBLIC WIKI + OPTIONAL AUTH CONTEXT FOR lore.html
    if (action === 'public_wiki') {
      const auth = await resolveWikiAuth(request);
      const siteConfig = await getSiteConfig();
      const pageQuery = auth.perms.lore
        ? 'lore_pages?order=updated_at.desc&limit=200'
        : 'lore_pages?status=neq.Draft%20(Hidden)&order=updated_at.desc&limit=200';
      const [pages, comments, logs] = await Promise.all([
        sb(pageQuery).catch(() => []),
        sb('lore_comments?order=created_at.desc&limit=300').catch(() => []),
        auth.perms.logs ? sb('lore_audit_logs?order=created_at.desc&limit=50').catch(() => []) : Promise.resolve([]),
      ]);

      // Group and cap comments per page to siteConfig.commentFilter.maxRecent
      const maxRecent = Math.max(5, Math.min(25, Number(siteConfig.commentFilter?.maxRecent || 15)));
      const commentMap = {};
      const commentTotals = {};
      for (const c of (comments || [])) {
        commentTotals[c.page_slug] = (commentTotals[c.page_slug] || 0) + 1;
        if (!commentMap[c.page_slug]) commentMap[c.page_slug] = [];
        if (commentMap[c.page_slug].length < maxRecent) commentMap[c.page_slug].push(c);
      }

      return jsonRes(request, {
        ok: true,
        auth,
        siteConfig,
        pages: (pages || []).map((p) => ({
          ...p,
          comments: commentMap[p.slug] || [],
          comment_total: commentTotals[p.slug] || 0,
        })),
        auditLogs: logs || [],
      });
    }

    // 5. PRIVATE CREATOR STUDIO LOAD (Strictly Pixelmouse + Admin ONLY!)
    if (action === 'creator_workspace') {
      const auth = await resolveWikiAuth(request);
      if (!auth.loggedIn) return jsonRes(request, { ok: false, error: 'Sign in with Discord first.' }, 401);
      if (!auth.perms.creatorStudio) return jsonRes(request, { ok: false, error: 'Private workspace: Creator and Admin only.' }, 403);

      const access = await getLoreAccessSettings();
      const [wsRows, forumTags, livePages] = await Promise.all([
        sb('creator_workspace?id=eq.main&select=data,updated_by,updated_at').catch(() => []),
        getForumAvailableTags(access.forum_channel_id),
        sb('lore_pages?select=slug,title,category,status,forum_thread_id&order=updated_at.desc&limit=100').catch(() => []),
      ]);
      return jsonRes(request, {
        ok: true,
        auth,
        workspace: wsRows?.[0]?.data || null,
        updatedBy: wsRows?.[0]?.updated_by || null,
        updatedAt: wsRows?.[0]?.updated_at || null,
        forumChannelId: access.forum_channel_id,
        forumTags,
        livePages: livePages || [],
      });
    }

    return jsonRes(request, { ok: false, error: 'unknown action' }, 400);
  } catch (err) {
    return jsonRes(request, { ok: false, error: err.message }, 500);
  }
}

// =====================================================================
// POST ROUTES (Uploads, Lore Editing, Site Design, Comments, 20s Autosave, Forum Publish)
// =====================================================================
export async function POST(request) {
  const { origin } = new URL(request.url);
  const auth = await resolveWikiAuth(request);
  if (!auth.loggedIn) return jsonRes(request, { ok: false, error: 'Sign in with Discord first.' }, 401);

  try {
    const body = await request.json();
    const action = String(body.action || '').trim();

    // 1. ZERO-STORAGE IMAGE UPLOAD TO PRIVATE DISCORD ASSET CHANNEL
    if (action === 'upload_asset') {
      if (!auth.perms.lore && !auth.perms.design && !auth.perms.creatorStudio) {
        return jsonRes(request, { ok: false, error: 'You do not have upload access.' }, 403);
      }
      const access = await getLoreAccessSettings();
      const assetCh = access.asset_channel_id;
      if (!assetCh) {
        return jsonRes(request, { ok: false, error: 'Set a private Lore Assets channel first in Staff Panel -> Lore & Roles.' }, 400);
      }
      const img = decodeBase64Image(body.image);
      if (!img) return jsonRes(request, { ok: false, error: 'Invalid image (PNG, JPG, WebP, or GIF under 6 MB).' }, 400);

      let finalBuf = img.buf;
      let finalMime = img.mime;
      let finalExt = img.ext;
      if (img.mime !== 'image/gif') {
        try {
          const sharpMod = await import('sharp');
          const sharp = sharpMod.default || sharpMod;
          finalBuf = await sharp(img.buf).rotate().resize(1280, 1280, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 84 }).toBuffer();
          finalMime = 'image/jpeg';
          finalExt = 'jpg';
        } catch {}
      }
      const filename = `asset_${Date.now()}_${randomBytes(3).toString('hex')}.${finalExt}`;
      const posted = await discordMultipart(
        `/channels/${assetCh}/messages`,
        'POST',
        { content: `Lore asset uploaded by ${auth.user.username}` },
        [{ buf: finalBuf, mime: finalMime, filename }],
      );
      if (!posted.ok || !posted.data?.id) {
        return jsonRes(request, { ok: false, error: `Discord asset upload failed (HTTP ${posted.status} - check bot permissions in asset channel).` }, 400);
      }
      const url = `${origin}/api/lore?action=img&ch=${encodeURIComponent(assetCh)}&msg=${encodeURIComponent(posted.data.id)}&i=0`;
      return jsonRes(request, { ok: true, asset: { ch: assetCh, msg: posted.data.id, i: 0 }, url });
    }

    // 2. SAVE / CREATE LORE PAGE (Creator / Admin / Lore Editor)
    if (action === 'save_page') {
      if (!auth.perms.lore) return jsonRes(request, { ok: false, error: 'Requires Creator, Admin, or Lore Editor role.' }, 403);
      const p = body.page || {};
      const title = String(p.title || '').trim().slice(0, 110);
      if (!title) return jsonRes(request, { ok: false, error: 'Page title is required.' }, 400);
      const slug = cleanSlug(p.slug || title) || ('page-' + randomBytes(3).toString('hex'));

      const existingRows = await sb(`lore_pages?slug=eq.${encodeURIComponent(slug)}&select=*`).catch(() => []);
      const prev = existingRows?.[0] || null;

      const row = {
        slug,
        title,
        subtitle: String(p.subtitle || '').trim().slice(0, 140),
        category: String(p.category || 'Characters').trim().slice(0, 40),
        status: String(p.status || 'Canon').trim().slice(0, 30),
        comments_on: p.comments_on !== false && p.commentsOn !== false,
        show_apps: p.show_apps !== false && p.showApps !== false,
        accent: /^#[0-9a-f]{6}$/i.test(p.accent || '') ? p.accent : '#ffb703',
        grad: String(p.grad || 'linear-gradient(135deg,#78350f,#1c1205)').slice(0, 120),
        bg_asset: p.bg_asset || (p.bgUrl ? { url: String(p.bgUrl).slice(0, 400) } : null),
        bg_pos: p.bg_pos || p.bgPos || { x: 50, y: 50, z: 100 },
        portraits: Array.isArray(p.portraits) ? p.portraits.slice(0, 12) : [],
        infobox: Array.isArray(p.infobox) ? p.infobox.slice(0, 30) : [],
        stats: Array.isArray(p.stats) ? p.stats.slice(0, 12) : [],
        appearances: Array.isArray(p.appearances) ? p.appearances.slice(0, 40) : [],
        relations: Array.isArray(p.relations) ? p.relations.slice(0, 30) : [],
        sections: Array.isArray(p.sections) ? p.sections.slice(0, 40) : [],
        forum_thread_id: p.forum_thread_id || prev?.forum_thread_id || null,
        created_by: prev?.created_by || auth.user.username,
        updated_by: auth.user.username,
        updated_at: new Date().toISOString(),
      };

      await sb('lore_pages', { method: 'POST', prefer: 'resolution=merge-duplicates', body: row });
      await addAuditLog({
        auth,
        targetType: 'page',
        targetId: slug,
        targetTitle: title,
        summary: String(body.summary || (prev ? 'Updated lore page' : 'Created new lore page')),
        snapshot: prev,
      });
      return jsonRes(request, { ok: true, page: row, msg: `Published "${title}"!` });
    }

    // 3. DELETE LORE PAGE
    if (action === 'delete_page') {
      if (!auth.perms.lore) return jsonRes(request, { ok: false, error: 'Requires Creator, Admin, or Lore Editor role.' }, 403);
      const slug = cleanSlug(body.slug);
      if (!slug) return jsonRes(request, { ok: false, error: 'Missing slug.' }, 400);
      const rows = await sb(`lore_pages?slug=eq.${encodeURIComponent(slug)}&select=*`).catch(() => []);
      const prev = rows?.[0];
      if (!prev) return jsonRes(request, { ok: false, error: 'Page not found.' }, 404);
      await sb(`lore_pages?slug=eq.${encodeURIComponent(slug)}`, { method: 'DELETE' });
      await addAuditLog({
        auth,
        targetType: 'page',
        targetId: slug,
        targetTitle: prev.title,
        summary: 'Deleted lore page',
        snapshot: prev,
      });
      return jsonRes(request, { ok: true, msg: `Deleted "${prev.title}" (recoverable from Audit Logs).` });
    }

    // 4. RESTORE PAGE FROM AUDIT LOG SNAPSHOT
    if (action === 'restore_log') {
      if (!auth.perms.lore) return jsonRes(request, { ok: false, error: 'Requires Creator, Admin, or Lore Editor role.' }, 403);
      const logId = String(body.logId || '').trim();
      const rows = await sb(`lore_audit_logs?id=eq.${encodeURIComponent(logId)}&select=*`);
      const log = rows?.[0];
      if (!log?.snapshot || log.target_type !== 'page') {
        return jsonRes(request, { ok: false, error: 'No restorable page snapshot on that log.' }, 400);
      }
      const snap = { ...log.snapshot, updated_by: auth.user.username, updated_at: new Date().toISOString() };
      await sb('lore_pages', { method: 'POST', prefer: 'resolution=merge-duplicates', body: snap });
      await addAuditLog({
        auth,
        targetType: 'page',
        targetId: snap.slug,
        targetTitle: snap.title,
        summary: `Restored from snapshot ${logId}`,
        snapshot: null,
      });
      return jsonRes(request, { ok: true, page: snap, msg: `Restored "${snap.title}"!` });
    }

    // 5. SAVE SITE DESIGN / ALL TEXT / COMMENT FILTER
    if (action === 'save_site_config') {
      const onlyFilter = Boolean(body.filterOnly);
      if (onlyFilter) {
        if (!auth.perms.mod) return jsonRes(request, { ok: false, error: 'Requires Staff, Admin, or Creator role.' }, 403);
      } else if (!auth.perms.design) {
        return jsonRes(request, { ok: false, error: 'Requires Creator, Admin, or Site Designer role.' }, 403);
      }
      const cur = await getSiteConfig();
      const next = onlyFilter
        ? { ...cur, commentFilter: { ...cur.commentFilter, ...(body.commentFilter || {}) } }
        : { ...cur, ...(body.config || {}) };
      await sb('lore_site_config', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: { id: 'main', config: next, updated_by: auth.user.username, updated_at: new Date().toISOString() },
      });
      await addAuditLog({
        auth,
        targetType: 'site',
        targetId: 'main',
        targetTitle: onlyFilter ? 'Comment Filter' : 'Site Design & Text',
        summary: String(body.summary || (onlyFilter ? 'Updated comment filter rules' : 'Updated website design and copy')),
        snapshot: null,
      });
      return jsonRes(request, { ok: true, siteConfig: next, msg: 'Saved website settings!' });
    }

    // 6. POST COMMENT (Any Server Member — Server-Side Explicit Filter + Anti-Spam!)
    if (action === 'post_comment') {
      if (!auth.inGuild) return jsonRes(request, { ok: false, error: "Join Mike's Fanclub on Discord to post comments." }, 403);
      const slug = cleanSlug(body.slug);
      if (!slug) return jsonRes(request, { ok: false, error: 'Missing page slug.' }, 400);

      const cdKey = `ccd:${auth.user.id}`;
      if (memGet(cdKey)) return jsonRes(request, { ok: false, error: 'Wait a few seconds before posting another comment.' }, 429);

      const siteConfig = await getSiteConfig();
      const filtered = filterCommentServer(body.content, siteConfig.commentFilter || {});
      if (!filtered.ok) return jsonRes(request, { ok: false, error: filtered.error }, 400);

      const pRows = await sb(`lore_pages?slug=eq.${encodeURIComponent(slug)}&select=slug,comments_on`);
      if (!pRows?.[0]) return jsonRes(request, { ok: false, error: 'Page not found.' }, 404);
      if (pRows[0].comments_on === false) return jsonRes(request, { ok: false, error: 'Comments are turned off on this page.' }, 403);

      const comment = {
        id: 'cmt_' + randomBytes(5).toString('hex'),
        page_slug: slug,
        user_id: auth.user.id,
        username: auth.user.username || 'member',
        user_avatar: auth.user.avatar || null,
        role_label: auth.label,
        content: filtered.text,
        created_at: new Date().toISOString(),
      };
      await sb('lore_comments', { method: 'POST', body: comment });
      memSet(cdKey, true, 5000);
      return jsonRes(request, { ok: true, comment, censored: filtered.censored, msg: filtered.censored ? 'Comment posted (filtered).' : 'Comment posted!' });
    }

    // 7. DELETE COMMENT (Staff / Admin / Creator)
    if (action === 'delete_comment') {
      if (!auth.perms.mod) return jsonRes(request, { ok: false, error: 'Requires Staff, Admin, or Creator role.' }, 403);
      const cid = String(body.id || '').trim();
      const rows = await sb(`lore_comments?id=eq.${encodeURIComponent(cid)}&select=*`).catch(() => []);
      const prev = rows?.[0];
      if (!prev) return jsonRes(request, { ok: false, error: 'Comment not found.' }, 404);
      await sb(`lore_comments?id=eq.${encodeURIComponent(cid)}`, { method: 'DELETE' });
      await addAuditLog({
        auth,
        targetType: 'comment',
        targetId: cid,
        targetTitle: `Comment by ${prev.username}`,
        summary: `Deleted comment on ${prev.page_slug}`,
        snapshot: null,
      });
      return jsonRes(request, { ok: true, msg: 'Deleted comment.' });
    }

    // 8. PRIVATE CREATOR STUDIO 20-SECOND AUTOSAVE (Pixelmouse + Admin ONLY!)
    if (action === 'creator_autosave') {
      if (!auth.perms.creatorStudio) return jsonRes(request, { ok: false, error: 'Creator & Admin only.' }, 403);
      const data = body.workspace;
      if (!data || typeof data !== 'object') return jsonRes(request, { ok: false, error: 'Invalid workspace payload.' }, 400);
      const rawSize = JSON.stringify(data).length;
      if (rawSize > 1_500_000) return jsonRes(request, { ok: false, error: 'Workspace JSON too large (upload images via Discord asset uploader, not raw base64).' }, 400);

      await sb('creator_workspace', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: { id: 'main', data, updated_by: auth.user.username, updated_at: new Date().toISOString() },
      });
      return jsonRes(request, { ok: true, savedAt: new Date().toISOString() });
    }

    // 9. PUBLISH / UPDATE DISCORD FORUM POST IN #MiKE-LORE (1579713375850467449)
    if (action === 'publish_forum_post') {
      if (!auth.perms.creatorStudio) return jsonRes(request, { ok: false, error: 'Creator & Admin only.' }, 403);
      const access = await getLoreAccessSettings();
      const forumCh = access.forum_channel_id || LORE_FORUM_CH;
      const fp = body.post || {};
      const title = String(fp.title || '').trim().slice(0, 100);
      if (!title) return jsonRes(request, { ok: false, error: 'Forum post title is required.' }, 400);

      // Build clean Discord markdown message matching the #MiKE-LORE forum format
      const chunks = [];
      if (fp.body && String(fp.body).trim()) chunks.push(String(fp.body).trim());
      for (const sec of (Array.isArray(fp.sections) ? fp.sections : [])) {
        const h = String(sec.heading || '').trim();
        const b = String(sec.body || '').trim();
        if (h || b) chunks.push(`${h ? `## ${h}\n` : ''}${b}`);
      }
      if (fp.moreTxt && fp.moreUrl && /^https?:\/\//i.test(fp.moreUrl)) {
        chunks.push(`[${String(fp.moreTxt).trim()}](<${String(fp.moreUrl).trim()}>)`);
      }
      const content = chunks.join('\n\n').slice(0, 1980) || title;

      // Resolve applied_tags (accept real tag IDs directly, or match by tag name against Discord's available_tags)
      const availTags = await getForumAvailableTags(forumCh);
      const appliedTags = [];
      for (const rawTag of (Array.isArray(fp.tags) ? fp.tags : [])) {
        const tStr = String(rawTag || '').trim();
        const byId = availTags.find((t) => t.id === tStr);
        const byName = availTags.find((t) => t.name.toLowerCase() === tStr.toLowerCase());
        const hit = byId || byName;
        if (hit && !appliedTags.includes(hit.id) && appliedTags.length < 5) appliedTags.push(hit.id);
      }

      // Prepare optional uploaded image files (either fresh base64 or re-fetched from asset URL)
      const files = [];
      const rawImgs = Array.isArray(fp.images) ? fp.images.slice(0, 4) : [];
      for (let i = 0; i < rawImgs.length; i++) {
        const src = String(rawImgs[i] || '').trim();
        if (src.startsWith('data:image/')) {
          const dec = decodeBase64Image(src);
          if (dec) files.push({ buf: dec.buf, mime: dec.mime, filename: `lore_${i}.${dec.ext}` });
        } else if (src.includes('/api/lore?action=img')) {
          try {
            const r = await fetch(src, { redirect: 'follow', signal: AbortSignal.timeout(7000) });
            if (r.ok) {
              const mime = (r.headers.get('content-type') || 'image/jpeg').split(';')[0];
              const ext = mime.includes('png') ? 'png' : mime.includes('gif') ? 'gif' : 'jpg';
              files.push({ buf: Buffer.from(await r.arrayBuffer()), mime, filename: `lore_${i}.${ext}` });
            }
          } catch {}
        }
      }

      let threadId = cleanId(fp.threadId);
      let relatedMsgId = cleanId(fp.relatedMsgId);
      let updatedExisting = false;

      if (threadId) {
        // Unarchive & unlock first so Discord allows editing the starter message and thread properties!
        await discordApi(`/channels/${threadId}`, { method: 'PATCH', body: { archived: false, locked: false } });
        const thPatch = await discordApi(`/channels/${threadId}`, {
          method: 'PATCH',
          body: { name: title, ...(appliedTags.length ? { applied_tags: appliedTags } : {}) },
        });
        if (thPatch.ok) {
          // In Discord forums, the starter message ID equals the thread ID!
          const msgRes = files.length
            ? await discordMultipart(`/channels/${threadId}/messages/${threadId}`, 'PATCH', { content, allowed_mentions: { parse: [] } }, files)
            : await discordApi(`/channels/${threadId}/messages/${threadId}`, { method: 'PATCH', body: { content, allowed_mentions: { parse: [] } } });
          if (msgRes.ok) updatedExisting = true;
        }
      }

      if (!updatedExisting) {
        const threadPayload = {
          name: title,
          ...(appliedTags.length ? { applied_tags: appliedTags } : {}),
          message: { content, allowed_mentions: { parse: [] } },
        };
        const created = files.length
          ? await discordMultipart(`/channels/${forumCh}/threads`, 'POST', threadPayload, files)
          : await discordApi(`/channels/${forumCh}/threads`, { method: 'POST', body: threadPayload });
        if (!created.ok || !created.data?.id) {
          return jsonRes(request, { ok: false, error: `Discord rejected forum post (HTTP ${created.status}: ${created.raw?.slice(0, 140) || 'check bot perms & required tags'})` }, 400);
        }
        threadId = created.data.id;
        relatedMsgId = '';
      }

      // Send or edit optional `Related:` reply
      const relItems = String(fp.relatedText || '').split(',').map((s) => s.trim()).filter(Boolean);
      if (fp.relatedOn && relItems.length) {
        // Link to existing live lore pages or other posted forum threads when names match!
        const pages = await sb('lore_pages?select=slug,title,forum_thread_id&limit=150').catch(() => []);
        const formatted = relItems.map((nm) => {
          const hit = (pages || []).find((x) => x.title.toLowerCase() === nm.toLowerCase());
          if (hit?.forum_thread_id) return `<#${hit.forum_thread_id}>`;
          if (hit?.slug) return `[${nm}](<https://mikefanonly.github.io/mikes-fanclub/lore.html?page=${encodeURIComponent(hit.slug)}>)`;
          return nm;
        });
        const relContent = `> **Related:** ${formatted.join(', ')}`;
        if (relatedMsgId) {
          const ed = await discordApi(`/channels/${threadId}/messages/${relatedMsgId}`, {
            method: 'PATCH',
            body: { content: relContent, allowed_mentions: { parse: [] } },
          });
          if (!ed.ok) relatedMsgId = '';
        }
        if (!relatedMsgId) {
          const sentRel = await discordApi(`/channels/${threadId}/messages`, {
            method: 'POST',
            body: { content: relContent, allowed_mentions: { parse: [] } },
          });
          if (sentRel.ok && sentRel.data?.id) relatedMsgId = sentRel.data.id;
        }
      }

      // Apply Pin & Lock/Close state if requested (Pin BEFORE locking/archiving!)
      if (fp.pinned) {
        await discordApi(`/channels/${threadId}`, { method: 'PATCH', body: { flags: 2 } }).catch(() => {});
      }
      if (fp.locked) {
        await discordApi(`/channels/${threadId}`, { method: 'PATCH', body: { locked: true, archived: true } }).catch(() => {});
      }

      await addAuditLog({
        auth,
        targetType: 'forum',
        targetId: threadId,
        targetTitle: title,
        summary: `${updatedExisting ? 'Updated' : 'Posted'} #MiKE-LORE forum thread`,
        snapshot: null,
      });

      return jsonRes(request, {
        ok: true,
        threadId,
        relatedMsgId,
        threadUrl: `https://discord.com/channels/${DEFAULT_GUILD}/${threadId}`,
        msg: updatedExisting ? `Updated "${title}" in #MiKE-LORE!` : `Posted "${title}" to #MiKE-LORE!`,
      });
    }

    return jsonRes(request, { ok: false, error: 'unknown action' }, 400);
  } catch (err) {
    return jsonRes(request, { ok: false, error: err.message }, 500);
  }
}
