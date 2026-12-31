// Community Pack + Studio v3 Engine for Eutychus Jr.
// Full Live Sync, Multi-Role Rules, Voxel-Custody Muted Role Support, Anti-Alt Gates,
// Per-Giveaway/Per-Event Moderation, Global Community Bans, and Full-Poster Submit Channel.

import { randomBytes } from 'node:crypto';
import {
  renderGiveawayGifBuffer,
  renderWinnerGifBuffer,
  renderEventGifBuffer,
  renderPodiumGifBuffer,
} from '../api/poster.mjs';

const APP_ID = (process.env.JR_APP_ID || '').trim();
const BOT_TOKEN = (process.env.JR_BOT_TOKEN || '').trim();
const SB_URL = (process.env.SUPABASE_URL || '').trim();
const SB_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || '').trim();
const ADMIN_ROLE_IDS = (process.env.ADMIN_ROLE_IDS || process.env.ADMIN_ROLE_ID || '').split(',').map((s) => s.trim()).filter(Boolean);
const MOD_ROLE_IDS = (process.env.MOD_ROLE_IDS || process.env.MOD_ROLE_ID || '').split(',').map((s) => s.trim()).filter(Boolean);
const STUDIO_URL = (process.env.STAFF_STUDIO_URL || 'https://mikefanonly.github.io/mikes-fanclub/staff.html').trim();

const V2_FLAG = 32768;
const IST_OFFSET_MS = 5.5 * 3600e3;
const DISCORD_EPOCH = 1420070400000n;

// Discord permission bitfields (BigInt)
const P_ADD_REACTIONS = 1n << 6n;
const P_VIEW = 1n << 10n;
const P_SEND = 1n << 11n;
const P_MANAGE_MSGS = 1n << 13n;
const P_EMBED = 1n << 14n;
const P_ATTACH = 1n << 15n;
const P_HISTORY = 1n << 16n;
const P_SLASH = 1n << 31n;
const P_BOT_FULL = P_VIEW | P_SEND | P_MANAGE_MSGS | P_EMBED | P_ATTACH | P_HISTORY | P_ADD_REACTIONS | P_SLASH;

const DEFAULT_COMM_SETTINGS = {
  muted_role_ids: [],
  default_member_role_ids: [],
  extra_staff_role_ids: [],
  block_frozen_users: true,
  block_muted_users: true,
  global_bans: {},
};

const _cache = { settings: null, settingsExp: 0 };

const sid = () => randomBytes(4).toString('hex');
const validUrl = (u) => /^https?:\/\/\S+$/i.test(String(u || '').trim());
const cleanId = (s) => {
  const m = String(s || '').match(/\d{15,22}/);
  return m ? m[0] : '';
};
const cleanIdList = (raw) => {
  if (Array.isArray(raw)) return [...new Set(raw.map(cleanId).filter(Boolean))];
  return [...new Set(String(raw || '').split(/[\s,]+/).map(cleanId).filter(Boolean))];
};
const FESTIVAL_REWARD_ITEMS = {
  mystery_crate: 'Burrow Crate',
  golden_crate: 'Golden Hamster Crate',
  scratch_pack: 'Lucky Scratch Pack',
  cheese_lure: 'Cheese Lure',
  rodent_rain: 'Rodent Rain (x3)',
  espresso_shot: 'Burrow Espresso',
};

const flatLine = (raw) => String(raw || '').replace(/\s+/g, ' ').trim();

function formatFestivalRewards(cfg = {}) {
  const parts = [];
  if (cfg.reward_role_id) parts.push(`<@&${cfg.reward_role_id}>`);
  const cc = Math.max(0, Number(cfg.reward_chips || 0));
  if (cc > 0) parts.push(`**${cc.toLocaleString()} cheese chips**`);
  if (cfg.reward_item && FESTIVAL_REWARD_ITEMS[cfg.reward_item]) parts.push(`**1x ${FESTIVAL_REWARD_ITEMS[cfg.reward_item]}**`);
  if (cfg.prize && String(cfg.prize).trim()) parts.push(String(cfg.prize).trim());
  return parts;
}

const slugChannel = (raw, fallback) => {
  const s = String(raw || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return s || fallback;
};

function snowflakeCreatedMs(userId) {
  try {
    const id = BigInt(cleanId(userId));
    if (id <= 0n) return 0;
    return Number((id >> 22n) + DISCORD_EPOCH);
  } catch {
    return 0;
  }
}

function extFromMime(mime, origName = '') {
  const m = String(mime || '').toLowerCase();
  if (m.includes('png')) return 'png';
  if (m.includes('gif')) return 'gif';
  if (m.includes('webp')) return 'webp';
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  const ext = String(origName || '').split('.').pop()?.toLowerCase() || '';
  if (['png', 'gif', 'webp', 'jpg', 'jpeg'].includes(ext)) return ext === 'jpeg' ? 'jpg' : ext;
  return 'jpg';
}

export function parseHexColor(raw, fallback = 0xffb703) {
  const clean = String(raw || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(clean)) return parseInt(clean, 16);
  return fallback;
}

export function parseDurationMs(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 0;
  let total = 0;
  const re = /(\d+)\s*(w|d|h|m|s)/g;
  let match;
  while ((match = re.exec(s)) !== null) {
    const v = Number(match[1]);
    const u = match[2];
    if (u === 'w') total += v * 7 * 86400e3;
    else if (u === 'd') total += v * 86400e3;
    else if (u === 'h') total += v * 3600e3;
    else if (u === 'm') total += v * 60e3;
    else if (u === 's') total += v * 1000;
  }
  return total;
}

export function parseWhenMs(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^\d{10}$/.test(s)) return Number(s) * 1000;
  if (/^\d{13}$/.test(s)) return Number(s);
  const rel = parseDurationMs(s.replace(/^in\s+/i, ''));
  if (rel > 0 && /^(in\s+)?(\d+\s*[wdhms]\s*)+$/i.test(s)) return Date.now() + rel;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2})(?::(\d{2}))?\s*(am|pm)?)?$/i);
  if (m) {
    let [, yr, mo, da, hr = '12', mn = '0', ap] = m;
    let h = Number(hr);
    if (ap) {
      const low = ap.toLowerCase();
      if (low === 'pm' && h < 12) h += 12;
      if (low === 'am' && h === 12) h = 0;
    }
    const utcMs = Date.UTC(Number(yr), Number(mo) - 1, Number(da), h, Number(mn)) - IST_OFFSET_MS;
    return Number.isFinite(utcMs) ? utcMs : null;
  }
  const parsed = Date.parse(s);
  return Number.isFinite(parsed) ? parsed : null;
}

function isStaff(ix, extraStaffRoleIds = []) {
  try {
    const perms = BigInt(ix.member?.permissions || '0');
    if ((perms & 8n) !== 0n || (perms & 32n) !== 0n || (perms & 8192n) !== 0n) return true;
    const roles = Array.isArray(ix.member?.roles) ? ix.member.roles : [];
    if (ADMIN_ROLE_IDS.some((r) => roles.includes(r))) return true;
    if (MOD_ROLE_IDS.some((r) => roles.includes(r))) return true;
    const extras = cleanIdList(extraStaffRoleIds);
    if (extras.some((r) => roles.includes(r))) return true;
  } catch {}
  return false;
}

function buildAllowedMentions(text) {
  const s = String(text || '');
  const roles = [...new Set([...s.matchAll(/<@&(\d+)>/g)].map((m) => m[1]))];
  const users = [...new Set([...s.matchAll(/<@!?(\d+)>/g)].map((m) => m[1]))];
  const parse = [];
  if (/@everyone|@here/.test(s)) parse.push('everyone');
  const out = { parse };
  if (roles.length) out.roles = roles;
  if (users.length) out.users = users;
  return out;
}

function extractMediaUrl(msgData) {
  if (!msgData) return '';
  const walk = (arr) => {
    for (const c of (arr || [])) {
      if (!c) continue;
      if (c.type === 12 && Array.isArray(c.items)) {
        for (const it of c.items) {
          if (it?.media?.url && validUrl(it.media.url)) return it.media.url;
        }
      }
      if (c.type === 11 && c.media?.url && validUrl(c.media.url)) return c.media.url;
      if (c.accessory?.media?.url && validUrl(c.accessory.media.url)) return c.accessory.media.url;
      if (Array.isArray(c.components)) {
        const hit = walk(c.components);
        if (hit) return hit;
      }
    }
    return '';
  };
  const fromComp = walk(msgData.components);
  if (fromComp) return fromComp;
  const fromAtt = msgData.attachments?.[0]?.url || '';
  return validUrl(fromAtt) ? fromAtt : '';
}

function posterUrl(origin, type, id) {
  return `${origin}/api/poster?type=${encodeURIComponent(type)}&id=${encodeURIComponent(id)}&v=${Date.now()}`;
}

function cardUrl(origin, paramsObj) {
  const p = new URLSearchParams(paramsObj);
  return `${origin}/api/chips?${p.toString()}`;
}

async function sb(path, { method = 'GET', body, prefer } = {}) {
  const headers = { apikey: SB_KEY, 'Content-Type': 'application/json' };
  if (SB_KEY && !SB_KEY.startsWith('sb_')) headers.Authorization = `Bearer ${SB_KEY}`;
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

export async function getCommunitySettings(force = false) {
  if (!force && _cache.settings && _cache.settingsExp > Date.now()) return _cache.settings;
  try {
    const rows = await sb('economy_meta?key=eq.community_settings&select=val');
    const raw = (rows && rows[0]?.val && typeof rows[0].val === 'object') ? rows[0].val : {};
    const merged = {
      muted_role_ids: cleanIdList(raw.muted_role_ids),
      default_member_role_ids: cleanIdList(raw.default_member_role_ids),
      extra_staff_role_ids: cleanIdList(raw.extra_staff_role_ids),
      block_frozen_users: raw.block_frozen_users !== false,
      block_muted_users: raw.block_muted_users !== false,
      global_bans: (raw.global_bans && typeof raw.global_bans === 'object') ? raw.global_bans : {},
    };
    _cache.settings = merged;
    _cache.settingsExp = Date.now() + 30_000;
    return merged;
  } catch {
    return { ...DEFAULT_COMM_SETTINGS };
  }
}

export async function saveCommunitySettings(patch) {
  const cur = await getCommunitySettings(true);
  const next = {
    muted_role_ids: patch.muted_role_ids !== undefined ? cleanIdList(patch.muted_role_ids) : cur.muted_role_ids,
    default_member_role_ids: patch.default_member_role_ids !== undefined ? cleanIdList(patch.default_member_role_ids) : cur.default_member_role_ids,
    extra_staff_role_ids: patch.extra_staff_role_ids !== undefined ? cleanIdList(patch.extra_staff_role_ids) : cur.extra_staff_role_ids,
    block_frozen_users: patch.block_frozen_users !== undefined ? Boolean(patch.block_frozen_users) : cur.block_frozen_users,
    block_muted_users: patch.block_muted_users !== undefined ? Boolean(patch.block_muted_users) : cur.block_muted_users,
    global_bans: patch.global_bans !== undefined && typeof patch.global_bans === 'object' ? patch.global_bans : cur.global_bans,
  };
  await sb('economy_meta', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates',
    body: { key: 'community_settings', val: next, updated_at: new Date().toISOString() },
  });
  _cache.settings = next;
  _cache.settingsExp = Date.now() + 30_000;
  return next;
}

async function discordApi(path, { method = 'GET', body, retry = true } = {}) {
  const res = await fetch(`https://discord.com/api/v10${path}`, {
    method,
    headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch {}
  if (res.status === 429 && retry) {
    const waitMs = Math.min(3500, Math.ceil(Number(json?.retry_after || 1) * 1000) + 120);
    await new Promise((r) => setTimeout(r, waitMs));
    return discordApi(path, { method, body, retry: false });
  }
  return { ok: res.ok, status: res.status, data: json, raw: text };
}

async function discordSendMultipart(channelId, payload, fileBuf, filename = 'entry.jpg', mime = 'image/jpeg') {
  const fd = new FormData();
  fd.append('payload_json', JSON.stringify({ ...payload, attachments: [{ id: 0, filename }] }));
  fd.append('files[0]', new Blob([fileBuf], { type: mime }), filename);
  const res = await fetch(`https://discord.com/api/v10/channels/${encodeURIComponent(channelId)}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bot ${BOT_TOKEN}` },
    body: fd,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch {}
  return { ok: res.ok, status: res.status, data: json, raw: text };
}

// FIXED: Must declare `attachments: [{ id: 0, filename }]` so Discord replaces the old attachment with files[0] cleanly!
async function discordPatchMultipart(channelId, messageId, payload, fileBuf, filename = 'poster.gif', mime = 'image/gif') {
  const fd = new FormData();
  fd.append('payload_json', JSON.stringify({ ...payload, attachments: [{ id: 0, filename }] }));
  fd.append('files[0]', new Blob([fileBuf], { type: mime }), filename);
  const res = await fetch(`https://discord.com/api/v10/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(messageId)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bot ${BOT_TOKEN}` },
    body: fd,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch {}
  return { ok: res.ok, status: res.status, data: json, raw: text };
}

function extractExistingPosterRef(msgData, fallbackUrl = '') {
  if (msgData) {
    const attName = msgData.attachments?.[0]?.filename;
    if (attName) return `attachment://${attName}`;
    const walk = (arr) => {
      for (const c of (arr || [])) {
        if (!c) continue;
        if (c.type === 12 && Array.isArray(c.items) && c.items[0]?.media?.url) {
          const u = String(c.items[0].media.url);
          const m = u.match(/\/([^/?#]+\.(?:gif|png|jpe?g|webp))(?:\?|$)/i);
          if (m && u.includes('discordapp.com/attachments/')) return `attachment://${m[1]}`;
          if (validUrl(u)) return u;
        }
        if (Array.isArray(c.components)) {
          const hit = walk(c.components);
          if (hit) return hit;
        }
      }
      return '';
    };
    const found = walk(msgData.components);
    if (found) return found;
  }
  return fallbackUrl;
}

async function safeDeleteUnusedMedia(mediaIds) {
  const ids = [...new Set((mediaIds || []).map((x) => String(x || '').trim()).filter((x) => /^[a-z0-9_-]{4,40}$/i.test(x)))];
  if (!ids.length) return 0;
  try {
    const [gws, evs] = await Promise.all([
      sb('giveaways?select=design&limit=200').catch(() => []),
      sb('server_events?select=design&limit=200').catch(() => []),
    ]);
    const inUse = new Set();
    for (const r of [...(gws || []), ...(evs || [])]) {
      const d = r?.design || {};
      if (d.media_id) inUse.add(d.media_id);
      if (d.winner?.media_id) inUse.add(d.winner.media_id);
      if (d.podium?.media_id) inUse.add(d.podium.media_id);
    }
    let deleted = 0;
    for (const id of ids) {
      if (!inUse.has(id)) {
        await sb(`community_media?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
        deleted++;
      }
    }
    return deleted;
  } catch {
    return 0;
  }
}

async function downloadDiscordImageAttachment(attachment) {
  if (!attachment?.url || !(attachment.content_type || '').startsWith('image/')) return null;
  if (Number(attachment.size || 0) > 8_000_000) return null;
  let url;
  try { url = new URL(attachment.url); } catch { return null; }
  if (url.protocol !== 'https:' || !['cdn.discordapp.com', 'media.discordapp.net'].includes(url.hostname)) return null;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length || buf.length > 8_000_000) return null;
  const mime = (res.headers.get('content-type') || attachment.content_type || 'image/jpeg').split(';')[0];
  if (!mime.startsWith('image/')) return null;
  const filename = String(attachment.filename || `entry_${Date.now()}.png`).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 90);
  return { buf, mime, filename };
}

// =====================================================================
// NORMALIZED RULE EXTRACTORS (Backward-compatible with old single-role rows!)
// =====================================================================
function getGiveawayRules(g) {
  const r = (g?.design?.rules && typeof g.design.rules === 'object') ? g.design.rules : {};
  const reqIds = cleanIdList(r.req_role_ids?.length ? r.req_role_ids : (g?.req_role_id ? [g.req_role_id] : []));
  return {
    req_role_ids: reqIds,
    req_role_mode: r.req_role_mode === 'all' ? 'all' : 'any',
    excl_role_ids: cleanIdList(g?.excl_role_ids),
    blocked_users: cleanIdList(r.blocked_users),
    allowed_users: cleanIdList(r.allowed_users),
    min_account_days: Math.max(0, Number(r.min_account_days || 0)),
    min_server_days: Math.max(0, Number(r.min_server_days || 0)),
  };
}

function getEventRules(ev) {
  const c = ev?.config || {};
  const accessIds = cleanIdList(c.access_role_ids?.length ? c.access_role_ids : (c.access_role_id ? [c.access_role_id] : []));
  const extraStaffIds = cleanIdList(c.extra_staff_role_ids?.length ? c.extra_staff_role_ids : (c.extra_staff_role_id ? [c.extra_staff_role_id] : []));
  return {
    access_role_ids: accessIds,
    excl_role_ids: cleanIdList(c.excl_role_ids),
    extra_staff_role_ids: extraStaffIds,
    hide_from_excluded: c.hide_from_excluded !== false,
    blocked_users: cleanIdList(c.blocked_users),
    allowed_users: cleanIdList(c.allowed_users),
    min_account_days: Math.max(0, Number(c.min_account_days || 0)),
    min_server_days: Math.max(0, Number(c.min_server_days || 0)),
    chat_locked: Boolean(c.chat_locked),
  };
}

// Unified eligibility check for Giveaways & Events (Global Bans, Muted Roles, Frozen Economy, Whitelist, Multi-Roles, Anti-Alt!)
async function checkCommunityEligibility({ ix, scope, uid, memberRoles, rules, excludeStaff = false, extraStaffIds = [] }) {
  const commCfg = await getCommunitySettings();

  // 1. Global Community Ban
  const gBan = commCfg.global_bans?.[uid];
  if (gBan && (gBan.scope === 'both' || gBan.scope === scope)) {
    return { ok: false, reason: `you are banned from ${scope === 'giveaways' ? 'giveaways' : 'server events'}${gBan.reason ? ` (${gBan.reason})` : ''}.` };
  }

  // 2. Per-item Block
  if (rules.blocked_users.includes(uid)) {
    return { ok: false, reason: `you have been restricted from participating in this ${scope === 'giveaways' ? 'giveaway' : 'event'}.` };
  }

  // 3. Muted / Voxel Custody Role Check
  if (commCfg.block_muted_users && commCfg.muted_role_ids.some((r) => memberRoles.includes(r))) {
    return { ok: false, reason: 'muted members cannot participate right now.' };
  }

  // 4. Frozen Economy Check
  if (commCfg.block_frozen_users) {
    try {
      const uRows = await sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}&select=frozen`);
      if (uRows && uRows[0]?.frozen) {
        return { ok: false, reason: 'your account is currently frozen by staff and cannot participate.' };
      }
    } catch {}
  }

  // 5. Explicit Staff Whitelist bypasses role & age gates (still respects bans/mutes/blocks above!)
  if (rules.allowed_users.includes(uid)) return { ok: true };

  // 6. Staff Exclusion
  const allExtraStaff = [...new Set([...commCfg.extra_staff_role_ids, ...extraStaffIds])];
  if (excludeStaff && isStaff(ix, allExtraStaff)) {
    return { ok: false, reason: `staff are excluded from entering this ${scope === 'giveaways' ? 'giveaway' : 'event'}.` };
  }

  // 7. Excluded Roles (Multi)
  if (rules.excl_role_ids.some((r) => memberRoles.includes(r))) {
    return { ok: false, reason: `one of your roles is excluded from this ${scope === 'giveaways' ? 'giveaway' : 'event'}.` };
  }

  // 8. Required / Access Roles (Multi)
  const reqIds = rules.req_role_ids || rules.access_role_ids || [];
  if (reqIds.length) {
    const mode = rules.req_role_mode || 'any';
    const has = mode === 'all'
      ? reqIds.every((r) => memberRoles.includes(r))
      : reqIds.some((r) => memberRoles.includes(r));
    if (!has) {
      const listTxt = reqIds.map((r) => `<@&${r}>`).join(mode === 'all' ? ' + ' : ' or ');
      return { ok: false, reason: `you need ${listTxt} to participate.` };
    }
  }

  // 9. Anti-Alt: Minimum Discord Account Age
  if (rules.min_account_days > 0) {
    const createdMs = snowflakeCreatedMs(uid);
    const ageDays = createdMs ? (Date.now() - createdMs) / 86400e3 : 9999;
    if (ageDays < rules.min_account_days) {
      return { ok: false, reason: `your Discord account must be at least **${rules.min_account_days} day${rules.min_account_days === 1 ? '' : 's'}** old to join.` };
    }
  }

  // 10. Anti-Alt: Minimum Server Membership Age
  if (rules.min_server_days > 0 && ix.member?.joined_at) {
    const joinedMs = Date.parse(ix.member.joined_at);
    if (Number.isFinite(joinedMs)) {
      const memDays = (Date.now() - joinedMs) / 86400e3;
      if (memDays < rules.min_server_days) {
        return { ok: false, reason: `you must be in this server for at least **${rules.min_server_days} day${rules.min_server_days === 1 ? '' : 's'}** to join.` };
      }
    }
  }

  return { ok: true };
}

function getSub(ix) {
  const first = ix.data?.options?.[0];
  if (first && first.type === 1) {
    const opts = Object.fromEntries((first.options || []).map((o) => [o.name, o.value]));
    return { sub: first.name, opts };
  }
  const opts = Object.fromEntries((ix.data?.options || []).map((o) => [o.name, o.value]));
  return { sub: '', opts };
}

function modalFields(ix) {
  const out = {};
  for (const row of (ix.data?.components || [])) {
    const nested = row.components || (row.component ? [row.component] : []);
    for (const c of nested) {
      if (c.custom_id) out[c.custom_id] = String(c.value ?? c.values?.[0] ?? '').trim();
    }
  }
  return out;
}

function v2Reply(components, { ephemeral = false, allowedMentions = null } = {}) {
  const data = { flags: V2_FLAG | (ephemeral ? 64 : 0), components };
  if (allowedMentions) data.allowed_mentions = allowedMentions;
  return { type: 4, data };
}

function v2Update(components, { allowedMentions = null } = {}) {
  const data = { flags: V2_FLAG, components };
  if (allowedMentions) data.allowed_mentions = allowedMentions;
  return { type: 7, data };
}

function textReply(msg, ephemeral = true) {
  return v2Reply([{ type: 10, content: String(msg).slice(0, 3800) }], { ephemeral, allowedMentions: { parse: [] } });
}

function studioLinkReply(tab, label) {
  const url = `${STUDIO_URL}#${tab}`;
  return v2Reply([
    { type: 10, content: `### ${label}\nOpen the staff page to set up posters, channels, roles, or edit live posts.` },
    { type: 1, components: [{ type: 2, style: 5, label: `Open ${label}`, url }] },
  ], { ephemeral: true, allowedMentions: { parse: [] } });
}

function showModal(customId, title, inputs) {
  return {
    type: 9,
    data: {
      custom_id: customId.slice(0, 100),
      title: title.slice(0, 45),
      components: inputs.slice(0, 5).map((inp) => {
        if (inp.kind === 'upload') {
          return {
            type: 18,
            label: inp.label.slice(0, 45),
            ...(inp.description ? { description: inp.description.slice(0, 100) } : {}),
            component: { type: 19, custom_id: inp.id, min_values: inp.required === false ? 0 : 1, max_values: 1, required: inp.required !== false },
          };
        }
        return {
          type: 18,
          label: inp.label.slice(0, 45),
          ...(inp.description ? { description: inp.description.slice(0, 100) } : {}),
          component: {
            type: 4,
            custom_id: inp.id,
            style: inp.long ? 2 : 1,
            required: inp.required !== false,
            ...(inp.value !== undefined && inp.value !== null && String(inp.value).length ? { value: String(inp.value).slice(0, inp.max || 1000) } : {}),
            ...(inp.placeholder ? { placeholder: inp.placeholder.slice(0, 100) } : {}),
            ...(inp.max ? { max_length: inp.max } : {}),
          },
        };
      }),
    },
  };
}

// =====================================================================
// DISCORD PERMISSION OVERWRITES (Burrow -> Lab & Voxel Custody Safe!)
// =====================================================================
function buildOverwrites({
  guildId,
  accessRoleIds = [],
  exclRoleIds = [],
  extraStaffRoleIds = [],
  mutedRoleIds = [],
  defaultMemberRoleIds = [],
  blockedUsers = [],
  allowedUsers = [],
  hideFromExcluded = true,
  chatLocked = false,
  kind = 'readonly',
}) {
  // Use a Map keyed by `${type}:${id}` so duplicate IDs can NEVER cause a Discord 400!
  // Later calls overwrite earlier ones -> Priority: Bot > Staff > User Overwrites > Muted > Excluded > Access/Default > @everyone
  const ow = new Map();
  const put = (id, type, allowBig, denyBig) => {
    const cid = cleanId(id);
    if (!cid) return;
    ow.set(`${type}:${cid}`, { id: cid, type, allow: String(allowBig), deny: String(denyBig) });
  };

  const acc = cleanIdList(accessRoleIds);
  const defMem = cleanIdList(defaultMemberRoleIds);
  const excl = cleanIdList(exclRoleIds);
  const muted = cleanIdList(mutedRoleIds);
  const staffRoles = [...new Set([...ADMIN_ROLE_IDS, ...MOD_ROLE_IDS, ...cleanIdList(extraStaffRoleIds)])];
  const visibleRoles = acc.length ? acc : defMem;

  if (kind === 'staff_only') {
    put(guildId, 0, 0n, P_VIEW);
    for (const r of staffRoles) {
      put(r, 0, P_VIEW | P_SEND | P_HISTORY | P_MANAGE_MSGS | P_ATTACH | P_EMBED | P_SLASH, 0n);
    }
    if (APP_ID) put(APP_ID, 1, P_BOT_FULL, 0n);
    return [...ow.values()];
  }

  if (kind === 'submit') {
    // Members can view & click buttons/slash, NEVER type raw chat messages
    if (visibleRoles.length) {
      put(guildId, 0, 0n, P_VIEW | P_SEND);
      for (const r of visibleRoles) put(r, 0, P_VIEW | P_HISTORY | P_SLASH, P_SEND);
    } else {
      // Leave View Channel NEUTRAL on @everyone so server-wide Burrow -> Lab visibility works automatically!
      put(guildId, 0, 0n, P_SEND);
    }
    for (const r of excl) {
      put(r, 0, 0n, hideFromExcluded ? (P_VIEW | P_SEND | P_ADD_REACTIONS | P_SLASH) : (P_SEND | P_SLASH));
    }
    for (const r of muted) put(r, 0, 0n, P_VIEW | P_SEND | P_ADD_REACTIONS | P_SLASH);
    for (const u of cleanIdList(allowedUsers)) put(u, 1, P_VIEW | P_HISTORY | P_SLASH, P_SEND);
    for (const u of cleanIdList(blockedUsers)) put(u, 1, 0n, P_VIEW | P_SEND | P_ADD_REACTIONS | P_SLASH);
    for (const r of staffRoles) put(r, 0, P_VIEW | P_SEND | P_HISTORY | P_MANAGE_MSGS | P_SLASH, 0n);
  } else if (kind === 'chat') {
    // Leave Send Messages NEUTRAL on regular roles when unlocked so Muted role DENY works cleanly!
    if (visibleRoles.length) {
      put(guildId, 0, 0n, chatLocked ? (P_VIEW | P_SEND) : P_VIEW);
      for (const r of visibleRoles) {
        put(r, 0, P_VIEW | P_HISTORY | P_ADD_REACTIONS | P_ATTACH | P_SLASH, chatLocked ? P_SEND : 0n);
      }
    } else if (chatLocked) {
      put(guildId, 0, 0n, P_SEND);
    }
    for (const r of excl) {
      put(r, 0, 0n, hideFromExcluded ? (P_VIEW | P_SEND | P_ADD_REACTIONS | P_SLASH) : P_SEND);
    }
    for (const r of muted) put(r, 0, 0n, P_VIEW | P_SEND | P_ADD_REACTIONS | P_SLASH);
    for (const u of cleanIdList(allowedUsers)) {
      put(u, 1, chatLocked ? (P_VIEW | P_HISTORY) : (P_VIEW | P_SEND | P_HISTORY | P_ADD_REACTIONS | P_ATTACH | P_SLASH), chatLocked ? P_SEND : 0n);
    }
    for (const u of cleanIdList(blockedUsers)) put(u, 1, 0n, P_VIEW | P_SEND | P_ADD_REACTIONS | P_SLASH);
    for (const r of staffRoles) put(r, 0, P_VIEW | P_SEND | P_HISTORY | P_MANAGE_MSGS | P_ATTACH | P_EMBED | P_SLASH, 0n);
  } else {
    // readonly (category, gallery, hub, info)
    if (visibleRoles.length) {
      put(guildId, 0, 0n, P_VIEW | P_SEND);
      for (const r of visibleRoles) put(r, 0, P_VIEW | P_HISTORY | P_ADD_REACTIONS, P_SEND);
    } else {
      // Leave View Channel NEUTRAL on @everyone!
      put(guildId, 0, 0n, P_SEND);
    }
    for (const r of excl) {
      put(r, 0, 0n, hideFromExcluded ? (P_VIEW | P_SEND | P_ADD_REACTIONS | P_SLASH) : P_SEND);
    }
    for (const r of muted) put(r, 0, 0n, P_VIEW | P_SEND | P_ADD_REACTIONS | P_SLASH);
    for (const u of cleanIdList(allowedUsers)) put(u, 1, P_VIEW | P_HISTORY | P_ADD_REACTIONS, P_SEND);
    for (const u of cleanIdList(blockedUsers)) put(u, 1, 0n, P_VIEW | P_SEND | P_ADD_REACTIONS | P_SLASH);
    for (const r of staffRoles) put(r, 0, P_VIEW | P_SEND | P_HISTORY | P_MANAGE_MSGS | P_ATTACH | P_EMBED | P_SLASH, 0n);
  }

  if (APP_ID) put(APP_ID, 1, P_BOT_FULL, 0n);
  return [...ow.values()];
}

async function syncEventChannelOverwrites(ev) {
  if (!ev.category_id) return;
  const commCfg = await getCommunitySettings();
  const r = getEventRules(ev);
  const base = {
    guildId: ev.guild_id,
    accessRoleIds: r.access_role_ids,
    exclRoleIds: r.excl_role_ids,
    extraStaffRoleIds: [...commCfg.extra_staff_role_ids, ...r.extra_staff_role_ids],
    mutedRoleIds: commCfg.muted_role_ids,
    defaultMemberRoleIds: commCfg.default_member_role_ids,
    blockedUsers: r.blocked_users,
    allowedUsers: r.allowed_users,
    hideFromExcluded: r.hide_from_excluded,
    chatLocked: r.chat_locked,
  };

  const patches = [
    discordApi(`/channels/${ev.category_id}`, {
      method: 'PATCH',
      body: { name: (flatLine(ev.title) || 'Server Event').slice(0, 95), permission_overwrites: buildOverwrites({ ...base, kind: 'readonly' }) },
    }).catch(() => {}),
  ];
  if (ev.channel_id) {
    patches.push(discordApi(`/channels/${ev.channel_id}`, {
      method: 'PATCH',
      body: { permission_overwrites: buildOverwrites({ ...base, kind: 'readonly' }) },
    }).catch(() => {}));
  }
  if (ev.submit_channel_id) {
    const subKind = ev.mode === 'contest' ? 'submit' : 'chat';
    patches.push(discordApi(`/channels/${ev.submit_channel_id}`, {
      method: 'PATCH',
      body: { permission_overwrites: buildOverwrites({ ...base, kind: subKind }) },
    }).catch(() => {}));
  }
  if (ev.review_channel_id) {
    patches.push(discordApi(`/channels/${ev.review_channel_id}`, {
      method: 'PATCH',
      body: { permission_overwrites: buildOverwrites({ ...base, kind: 'staff_only' }) },
    }).catch(() => {}));
  }
  await Promise.all(patches);
}

// Re-indexes ALL categories cleanly so Discord reliably places the new category directly below THE BURROW (or any chosen category)!
async function positionCategoryBelowTarget(guildId, categoryId, afterCategoryId = '') {
  const listed = await discordApi(`/guilds/${guildId}/channels`);
  if (!listed.ok || !Array.isArray(listed.data)) return false;
  const cats = listed.data
    .filter((c) => c.type === 4)
    .sort((a, b) => Number(a.position || 0) - Number(b.position || 0) || String(a.id).localeCompare(String(b.id)));

  let target = afterCategoryId ? cats.find((c) => c.id === afterCategoryId) : null;
  if (!target) {
    const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    target = cats.find((c) => norm(c.name) === 'the burrow') || cats.find((c) => norm(c.name).includes('burrow'));
  }
  if (!target) return false;

  const withoutNew = cats.filter((c) => c.id !== categoryId);
  const tIdx = withoutNew.findIndex((c) => c.id === target.id);
  if (tIdx === -1) return false;

  withoutNew.splice(tIdx + 1, 0, { id: categoryId });
  const payload = withoutNew.map((c, idx) => ({ id: c.id, position: idx }));
  const moved = await discordApi(`/guilds/${guildId}/channels`, { method: 'PATCH', body: payload });
  return moved.ok;
}

async function createEventCategoryAndChannels(guildId, mode, title, cfg) {
  const commCfg = await getCommunitySettings();
  const baseOw = {
    guildId,
    accessRoleIds: cfg.access_role_ids || [],
    exclRoleIds: cfg.excl_role_ids || [],
    extraStaffRoleIds: [...commCfg.extra_staff_role_ids, ...(cfg.extra_staff_role_ids || [])],
    mutedRoleIds: commCfg.muted_role_ids,
    defaultMemberRoleIds: commCfg.default_member_role_ids,
    blockedUsers: cfg.blocked_users || [],
    allowedUsers: cfg.allowed_users || [],
    hideFromExcluded: cfg.hide_from_excluded !== false,
    chatLocked: Boolean(cfg.chat_locked),
  };
  const catName = (flatLine(title) || 'Server Event').slice(0, 95);

  const catRes = await discordApi(`/guilds/${guildId}/channels`, {
    method: 'POST',
    body: {
      name: catName,
      type: 4,
      permission_overwrites: buildOverwrites({ ...baseOw, kind: 'readonly' }),
    },
  });
  if (!catRes.ok || !catRes.data?.id) {
    return { ok: false, error: `couldn't create category (Discord ${catRes.status} - make sure Eutychus Jr. has Manage Channels)` };
  }
  const catId = catRes.data.id;
  await positionCategoryBelowTarget(guildId, catId, cfg.after_category_id || '').catch(() => false);
  const slug = slugChannel(title, mode);

  if (mode === 'contest') {
    const [gal, sub, rev] = await Promise.all([
      discordApi(`/guilds/${guildId}/channels`, {
        method: 'POST',
        body: {
          name: `${slug.slice(0, 20)}-gallery`,
          type: 0,
          parent_id: catId,
          topic: `Approved entries and voting for ${title}`,
          permission_overwrites: buildOverwrites({ ...baseOw, kind: 'readonly' }),
        },
      }),
      discordApi(`/guilds/${guildId}/channels`, {
        method: 'POST',
        body: {
          name: `${slug.slice(0, 20)}-submit`,
          type: 0,
          parent_id: catId,
          topic: `Tap Submit Entry here to enter ${title}`,
          permission_overwrites: buildOverwrites({ ...baseOw, kind: 'submit' }),
        },
      }),
      discordApi(`/guilds/${guildId}/channels`, {
        method: 'POST',
        body: {
          name: `${slug.slice(0, 20)}-staff-review`,
          type: 0,
          parent_id: catId,
          topic: `Private staff approval queue for ${title}`,
          permission_overwrites: buildOverwrites({ ...baseOw, kind: 'staff_only' }),
        },
      }),
    ]);
    if (!gal.ok || !gal.data?.id) return { ok: false, error: `created category but failed to make gallery channel (Discord ${gal.status})` };
    return {
      ok: true,
      category_id: catId,
      channel_id: gal.data.id,
      submit_channel_id: sub.ok ? sub.data?.id : null,
      review_channel_id: rev.ok ? rev.data?.id : null,
    };
  }

  const [hub, chat] = await Promise.all([
    discordApi(`/guilds/${guildId}/channels`, {
      method: 'POST',
      body: {
        name: mode === 'festival' ? `${slug.slice(0, 20)}-hub` : `${slug.slice(0, 20)}-info`,
        type: 0,
        parent_id: catId,
        permission_overwrites: buildOverwrites({ ...baseOw, kind: 'readonly' }),
      },
    }),
    discordApi(`/guilds/${guildId}/channels`, {
      method: 'POST',
      body: {
        name: `${slug.slice(0, 20)}-chat`,
        type: 0,
        parent_id: catId,
        permission_overwrites: buildOverwrites({ ...baseOw, kind: 'chat' }),
      },
    }),
  ]);
  if (!hub.ok || !hub.data?.id) return { ok: false, error: `created category but failed to make event channel (Discord ${hub.status})` };
  return {
    ok: true,
    category_id: catId,
    channel_id: hub.data.id,
    submit_channel_id: chat.ok ? chat.data?.id : null,
    review_channel_id: null,
  };
}

async function deleteEventCategoryAndChannels(guildId, ev) {
  let deleted = 0;
  const toDelete = new Set();
  if (ev.category_id) {
    const listed = await discordApi(`/guilds/${guildId}/channels`);
    if (listed.ok && Array.isArray(listed.data)) {
      for (const ch of listed.data) {
        if (ch.parent_id === ev.category_id) toDelete.add(ch.id);
      }
    }
    if (ev.channel_id && ev.channel_id !== ev.message_channel_id) toDelete.add(ev.channel_id);
    if (ev.submit_channel_id) toDelete.add(ev.submit_channel_id);
    if (ev.review_channel_id) toDelete.add(ev.review_channel_id);
  }
  for (const chId of toDelete) {
    const r = await discordApi(`/channels/${chId}`, { method: 'DELETE' }).catch(() => ({ ok: false }));
    if (r.ok) deleted++;
  }
  if (ev.category_id) {
    const cr = await discordApi(`/channels/${ev.category_id}`, { method: 'DELETE' }).catch(() => ({ ok: false }));
    if (cr.ok) deleted++;
  }
  return deleted;
}

// =====================================================================
// SLASH COMMAND DEFINITIONS
// =====================================================================
export const COMMUNITY_COMMANDS = [
  {
    name: 'giveaway',
    description: 'staff: manage giveaways or open the Community Studio',
    default_member_permissions: '8192',
    options: [
      { name: 'studio', description: 'open the visual Giveaway Studio on the staff website', type: 1 },
      { name: 'list', description: 'see active and recent giveaways', type: 1 },
      {
        name: 'end',
        description: 'end a giveaway early and post the Winner Celebration Card',
        type: 1,
        options: [{ name: 'id', description: 'giveaway id', type: 3, required: true }],
      },
      {
        name: 'reroll',
        description: 'pick a replacement winner and post a new Winner Card',
        type: 1,
        options: [
          { name: 'id', description: 'giveaway id', type: 3, required: true },
          { name: 'count', description: 'how many new winners (default 1)', type: 4, required: false, min_value: 1, max_value: 10 },
        ],
      },
      {
        name: 'cancel',
        description: 'cancel an active giveaway',
        type: 1,
        options: [{ name: 'id', description: 'giveaway id', type: 3, required: true }],
      },
    ],
  },
  {
    name: 'event',
    description: 'staff: manage events or open the Community Studio',
    default_member_permissions: '8192',
    options: [
      { name: 'studio', description: 'open the visual Event Studio on the staff website', type: 1 },
      { name: 'list', description: 'see active contests, festivals, and live events', type: 1 },
      {
        name: 'advance',
        description: 'move an event to the next stage (voting / end + podium)',
        type: 1,
        options: [{ name: 'id', description: 'event id', type: 3, required: true }],
      },
      {
        name: 'stamp',
        description: 'give or remove a festival stamp for a member',
        type: 1,
        options: [
          { name: 'member', description: 'member to give or remove a stamp for', type: 6, required: true },
          { name: 'reason', description: 'what the stamp is for (e.g. won vc trivia)', type: 3, required: false },
          { name: 'id', description: 'festival id (leave blank for active festival)', type: 3, required: false },
          {
            name: 'action',
            description: 'give or remove a stamp',
            type: 3,
            required: false,
            choices: [
              { name: 'give (+1 stamp)', value: 'give' },
              { name: 'remove (-1 last stamp)', value: 'remove' },
            ],
          },
        ],
      },
      {
        name: 'cancel',
        description: 'cancel an event (optionally deleting its category & channels)',
        type: 1,
        options: [
          { name: 'id', description: 'event id', type: 3, required: true },
          { name: 'delete_channels', description: 'also delete auto-created category & channels? (default true)', type: 5, required: false },
        ],
      },
    ],
  },
  {
    name: 'remind',
    description: 'staff: manage scheduled reminders or open the Studio',
    default_member_permissions: '8192',
    options: [
      { name: 'studio', description: 'open the Reminders Studio on the staff website', type: 1 },
      { name: 'list', description: 'see pending scheduled reminders', type: 1 },
      {
        name: 'cancel',
        description: 'delete a pending reminder',
        type: 1,
        options: [{ name: 'id', description: 'reminder id', type: 3, required: true }],
      },
    ],
  },
];

const COMMUNITY_CMDS = new Set(['giveaway', 'event', 'remind']);
const COMMUNITY_PREFIXES = new Set([
  'gwe', 'gwp', 'gwrr', 'gwpd',
  'evb', 'evsub', 'evrev', 'evvt', 'evjg', 'evjmod', 'evrsvp', 'evth', 'evfj', 'evfs',
  'rmd',
]);

export function isCommunityInteraction(ix) {
  if (ix.type === 2) return COMMUNITY_CMDS.has(ix.data?.name);
  if (ix.type === 3 || ix.type === 5) {
    const p = String(ix.data?.custom_id || '').split(':')[0];
    return COMMUNITY_PREFIXES.has(p);
  }
  return false;
}

export function isModalTrigger(ix) {
  if (ix.type !== 3) return false;
  const parts = String(ix.data?.custom_id || '').split(':');
  const p = parts[0];
  if (p === 'evjg') return true;
  if (p === 'evb' && parts[2] === 'submit_entry') return true;
  return false;
}

// =====================================================================
// FESTIVAL STAMP & REWARDS HELPER (Role + Cheese Chips + Crate/Item)
// =====================================================================
async function grantFestivalCompletionRewards(fest, userId) {
  const cfg = fest.config || {};
  const granted = [];

  if (cfg.reward_role_id) {
    const rr = await discordApi(`/guilds/${fest.guild_id}/members/${userId}/roles/${cfg.reward_role_id}`, { method: 'PUT' }).catch(() => ({ ok: false }));
    if (rr.ok) granted.push(`<@&${cfg.reward_role_id}>`);
  }

  const rewardChips = Math.max(0, Math.min(100000, Number(cfg.reward_chips || 0)));
  const rewardItem = cfg.reward_item && FESTIVAL_REWARD_ITEMS[cfg.reward_item] ? cfg.reward_item : '';

  if (rewardChips > 0 || rewardItem) {
    try {
      const uRows = await sb(`economy_users?user_id=eq.${encodeURIComponent(userId)}&select=user_id,wallet,items`);
      const u = uRows && uRows[0];
      const bag = (u?.items && typeof u.items === 'object') ? { ...u.items } : {};
      if (rewardItem) bag[rewardItem] = Number(bag[rewardItem] || 0) + 1;

      if (u) {
        const patch = { updated_at: new Date().toISOString() };
        if (rewardChips > 0) patch.wallet = Number(u.wallet || 0) + rewardChips;
        if (rewardItem) patch.items = bag;
        await sb(`economy_users?user_id=eq.${encodeURIComponent(userId)}`, { method: 'PATCH', body: patch });
      } else {
        await sb('economy_users', {
          method: 'POST',
          body: {
            user_id: userId,
            username: 'member',
            wallet: 100 + rewardChips,
            items: bag,
            updated_at: new Date().toISOString(),
          },
        });
      }
      if (rewardChips > 0) granted.push(`+${rewardChips.toLocaleString()} cheese chips`);
      if (rewardItem) granted.push(`1x ${FESTIVAL_REWARD_ITEMS[rewardItem]}`);
    } catch {}
  }

  if (cfg.prize && String(cfg.prize).trim()) {
    granted.push(String(cfg.prize).trim());
  }

  return { granted };
}

async function awardFestivalStamp(festivalId, userId, activityKey, label, { allowDuplicateKey = false } = {}) {
  if (!festivalId || !userId) return null;
  try {
    const evRows = await sb(`server_events?id=eq.${encodeURIComponent(festivalId)}&mode=eq.festival&status=eq.active&select=*`);
    const fest = evRows && evRows[0];
    if (!fest) return null;

    const stRows = await sb(`event_stamps?festival_id=eq.${encodeURIComponent(festivalId)}&user_id=eq.${encodeURIComponent(userId)}&select=*`);
    const existing = stRows && stRows[0];
    const stamps = Array.isArray(existing?.stamps) ? [...existing.stamps] : [];
    if (!allowDuplicateKey && stamps.some((s) => s.key === activityKey)) return null;

    const safeLabel = String(label || activityKey || 'festival activity').trim().slice(0, 80);
    stamps.push({ key: activityKey, label: safeLabel, at: new Date().toISOString() });
    const needed = Math.max(1, Number(fest.config?.stamps_needed || 3));
    let rewarded = Boolean(existing?.rewarded);
    let justRewarded = false;
    let granted = [];

    if (!rewarded && stamps.length >= needed) {
      const res = await grantFestivalCompletionRewards(fest, userId);
      granted = res.granted;
      rewarded = true;
      justRewarded = true;
    }

    await sb('event_stamps', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates',
      body: { festival_id: festivalId, user_id: userId, stamps, rewarded, updated_at: new Date().toISOString() },
    });
    return { count: stamps.length, needed, justRewarded, granted, festTitle: fest.title };
  } catch {
    return null;
  }
}

async function removeFestivalStamp(festivalId, userId) {
  const stRows = await sb(`event_stamps?festival_id=eq.${encodeURIComponent(festivalId)}&user_id=eq.${encodeURIComponent(userId)}&select=*`);
  const existing = stRows && stRows[0];
  const stamps = Array.isArray(existing?.stamps) ? [...existing.stamps] : [];
  if (!stamps.length) return { removed: null, count: 0 };
  const removed = stamps.pop();
  await sb('event_stamps', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates',
    body: {
      festival_id: festivalId,
      user_id: userId,
      stamps,
      rewarded: Boolean(existing?.rewarded),
      updated_at: new Date().toISOString(),
    },
  });
  return { removed, count: stamps.length };
}

// =====================================================================
// CARD RENDERERS (Full-Width Top-Level GIF + Compact Info Card!)
// =====================================================================
export function buildGiveawayCardComponents(g, origin, { entryCount = 0, mediaRef = '' } = {}) {
  const ended = g.status === 'ended' || g.status === 'cancelled';
  const rules = getGiveawayRules(g);

  const detailLines = [`**Host:** <@${g.host_id}>`];
  if (g.status === 'ended') {
    const winners = Array.isArray(g.winners) ? g.winners : [];
    if (winners.length) {
      detailLines.push(`**Winner${winners.length > 1 ? 's' : ''} (${winners.length}):** ${winners.map((w) => `<@${w}>`).join(', ')}`);
    } else {
      detailLines.push('**Winners:** nobody entered');
    }
    if (g.paid_by) detailLines.push(`*paid out (marked by <@${g.paid_by}>)*`);
  } else if (g.status === 'cancelled') {
    detailLines.push('*this giveaway was cancelled*');
  }

  const ruleBits = [];
  if (rules.req_role_ids.length) {
    const sep = rules.req_role_mode === 'all' ? ' + ' : ' or ';
    ruleBits.push(`needs ${rules.req_role_ids.map((r) => `<@&${r}>`).join(sep)}`);
  }
  if (rules.excl_role_ids.length) ruleBits.push(`excludes ${rules.excl_role_ids.map((r) => `<@&${r}>`).join(', ')}`);
  if (g.exclude_staff) ruleBits.push('no staff entries');
  const bonusMap = g.bonus_roles && typeof g.bonus_roles === 'object' ? g.bonus_roles : {};
  const bonusList = Object.entries(bonusMap).map(([rid, mult]) => `<@&${rid}> (${mult}x)`);
  if (bonusList.length) ruleBits.push(`bonus: ${bonusList.join(', ')}`);
  if (rules.min_account_days > 0) ruleBits.push(`acct >= ${rules.min_account_days}d`);
  if (rules.min_server_days > 0) ruleBits.push(`in server >= ${rules.min_server_days}d`);
  if (ruleBits.length) detailLines.push(`-# ${ruleBits.join(' | ')}`);

  if (g.ends_at) {
    const unix = Math.floor(new Date(g.ends_at).getTime() / 1000);
    detailLines.push(`-# ${ended ? 'Ended' : 'Ends'} <t:${unix}:R> (<t:${unix}:F>) | id: \`${g.id}\``);
  } else if (g.id) {
    detailLines.push(`-# id: \`${g.id}\``);
  }

  const top = [];
  if (g.outside_msg && String(g.outside_msg).trim()) {
    top.push({ type: 10, content: String(g.outside_msg).trim() });
  }

  const imgUrl = mediaRef || (origin && g.id ? posterUrl(origin, 'giveaway', g.id) : '');
  if (imgUrl) top.push({ type: 12, items: [{ media: { url: imgUrl } }] });

  const body = detailLines.join('\n').slice(0, 3400);
  if (body) {
    top.push({
      type: 17,
      accent_color: Number(g.color || 0xffb703),
      components: [{ type: 10, content: body }],
    });
  }

  if (g.status === 'active') {
    const btns = [{ type: 2, style: 1, label: entryCount > 0 ? `Enter (${entryCount})` : 'Enter', custom_id: `gwe:${g.id}` }];
    if (g.show_participants !== false) {
      btns.push({ type: 2, style: 2, label: `Participants (${entryCount})`, custom_id: `gwp:${g.id}:0` });
    }
    top.push({ type: 1, components: btns });
  } else if (g.status === 'ended') {
    const btns = [];
    if (entryCount > 0) btns.push({ type: 2, style: 2, label: 'Reroll', custom_id: `gwrr:${g.id}` });
    if (!g.paid_by && Array.isArray(g.winners) && g.winners.length > 0) {
      btns.push({ type: 2, style: 3, label: 'Mark paid', custom_id: `gwpd:${g.id}` });
    }
    if (g.show_participants !== false && entryCount > 0) {
      btns.push({ type: 2, style: 2, label: `Participants (${entryCount})`, custom_id: `gwp:${g.id}:0` });
    }
    if (btns.length) top.push({ type: 1, components: btns });
  }
  return top;
}

export function buildEventCardComponents(ev, origin, { stats = {}, mediaRef = '', includeOutside = true } = {}) {
  const cfg = ev.config || {};
  const rules = getEventRules(ev);
  const detailLines = [];

  if (ev.mode === 'contest') {
    detailLines.push(`**Judging:** ${cfg.voting_mode || 'community'}${cfg.anonymous !== false ? ' (anonymous)' : ''}`);
    if (ev.submit_channel_id) {
      detailLines.push(`**Submit entries:** <#${ev.submit_channel_id}> | **Gallery:** <#${ev.channel_id}>`);
    } else {
      detailLines.push('**Submit entries:** tap **Submit Entry** below.');
    }
  } else if (ev.mode === 'festival') {
    if (cfg.ping_role_id) detailLines.push(`**Ping role:** <@&${cfg.ping_role_id}>`);
    if (cfg.stamps_needed) {
      const rewParts = formatFestivalRewards(cfg);
      detailLines.push(`**Stamp card:** collect ${cfg.stamps_needed} stamp${Number(cfg.stamps_needed) === 1 ? '' : 's'}${rewParts.length ? ` for ${rewParts.join(' + ')}` : ''}`);
    }
    if (ev.channel_id && ev.channel_id !== ev.message_channel_id) {
      detailLines.push(`**Hub:** <#${ev.channel_id}>${ev.submit_channel_id ? ` | **Chat:** <#${ev.submit_channel_id}>` : ''}`);
    }
  } else {
    const startMs = ev.starts_at ? new Date(ev.starts_at).getTime() : Date.now() + 3600e3;
    const u = Math.floor(startMs / 1000);
    detailLines.push(`**Starts:** <t:${u}:R> (<t:${u}:F>)`);
    if (cfg.location) detailLines.push(`**Where:** ${cfg.location}`);
    detailLines.push(`**Host:** <@${ev.host_id}>`);
    const going = stats.going || [];
    const maybe = stats.maybe || [];
    const wait = stats.waitlist || [];
    const capStr = cfg.max_seats ? `/${cfg.max_seats}` : '';
    detailLines.push(`**Going (${going.length}${capStr}):** ${going.length ? going.slice(0, 12).map((x) => `<@${x.user_id}>`).join(', ') + (going.length > 12 ? ` +${going.length - 12} more` : '') : 'none yet'}`);
    if (maybe.length) detailLines.push(`**Maybe (${maybe.length}):** ${maybe.slice(0, 8).map((x) => `<@${x.user_id}>`).join(', ')}`);
    if (wait.length) detailLines.push(`**Waitlist (${wait.length}):** ${wait.slice(0, 6).map((x) => `<@${x.user_id}>`).join(', ')}`);
  }

  if (ev.mode !== 'live') detailLines.push(`**Host:** <@${ev.host_id}>`);
  if (ev.status === 'cancelled') detailLines.push('*this event was cancelled*');

  const accessBits = [];
  if (rules.access_role_ids.length) accessBits.push(`access: ${rules.access_role_ids.map((r) => `<@&${r}>`).join(', ')}`);
  if (rules.excl_role_ids.length) accessBits.push(`excluded: ${rules.excl_role_ids.map((r) => `<@&${r}>`).join(', ')}`);
  if (cfg.exclude_staff) accessBits.push('staff excluded');
  if (rules.min_account_days > 0) accessBits.push(`acct >= ${rules.min_account_days}d`);
  if (rules.min_server_days > 0) accessBits.push(`in server >= ${rules.min_server_days}d`);
  if (accessBits.length) detailLines.push(`-# ${accessBits.join(' | ')}`);

  if (ev.mode === 'contest' && ev.phase === 'submissions' && ev.sub_ends_at) {
    const u = Math.floor(new Date(ev.sub_ends_at).getTime() / 1000);
    detailLines.push(`-# Entries close <t:${u}:R> (<t:${u}:F>) | id: \`${ev.id}\``);
  } else if (ev.mode === 'contest' && ev.phase === 'voting' && ev.ends_at) {
    const u = Math.floor(new Date(ev.ends_at).getTime() / 1000);
    detailLines.push(`-# Voting closes <t:${u}:R> (<t:${u}:F>) | id: \`${ev.id}\``);
  } else if (ev.ends_at) {
    const u = Math.floor(new Date(ev.ends_at).getTime() / 1000);
    detailLines.push(`-# ${ev.status === 'ended' ? 'Ended' : 'Ends'} <t:${u}:R> (<t:${u}:F>) | id: \`${ev.id}\``);
  } else if (ev.id) {
    detailLines.push(`-# id: \`${ev.id}\``);
  }

  const top = [];
  if (includeOutside && ev.outside_msg && String(ev.outside_msg).trim()) {
    top.push({ type: 10, content: String(ev.outside_msg).trim() });
  }

  const imgUrl = mediaRef || (origin && ev.id ? posterUrl(origin, 'event', ev.id) : '');
  if (imgUrl) top.push({ type: 12, items: [{ media: { url: imgUrl } }] });

  const details = detailLines.join('\n').slice(0, 3400);
  if (details) {
    top.push({
      type: 17,
      accent_color: Number(ev.color || 0xffb703),
      components: [{ type: 10, content: details }],
    });
  }

  if (ev.status === 'active') {
    if (ev.mode === 'contest' && ev.phase === 'submissions') {
      top.push({ type: 1, components: [{ type: 2, style: 1, label: 'Submit Entry', custom_id: `evb:${ev.id}:submit_entry` }] });
    } else if (ev.mode === 'festival') {
      top.push({
        type: 1,
        components: [
          { type: 2, style: 1, label: 'Join festival', custom_id: `evfj:${ev.id}` },
          { type: 2, style: 2, label: 'My stamps', custom_id: `evfs:${ev.id}` },
        ],
      });
    } else if (ev.mode === 'live') {
      top.push({
        type: 1,
        components: [
          { type: 2, style: 3, label: `Going (${(stats.going || []).length})`, custom_id: `evrsvp:${ev.id}:going` },
          { type: 2, style: 2, label: `Maybe (${(stats.maybe || []).length})`, custom_id: `evrsvp:${ev.id}:maybe` },
          { type: 2, style: 4, label: "Can't go", custom_id: `evrsvp:${ev.id}:cant` },
          { type: 2, style: 2, label: ev.thread_id ? 'Open thread' : 'Start thread', custom_id: `evth:${ev.id}` },
        ],
      });
    }
  }
  return top;
}

function buildEventRulesText(ev) {
  const cfg = ev.config || {};
  const titleLine = flatLine(ev.title) || 'Server Event';
  const desc = String(ev.description || '').trim();
  const lines = [];

  if (ev.mode === 'festival') {
    lines.push(`### ${titleLine} - Rules & Info`);
    if (desc) lines.push(desc);
    const needed = Math.max(1, Number(cfg.stamps_needed || 3));
    const rewParts = formatFestivalRewards(cfg);
    lines.push('');
    lines.push('**How this works:**');
    lines.push('- Hit **Join festival** on the post below to start your stamp card.');
    lines.push(`- You need **${needed} stamp${needed === 1 ? '' : 's'}** to finish it. You earn stamps from linked festival giveaways, contests, events, or straight from staff when you join in.`);
    if (rewParts.length) lines.push(`- **Reward:** ${rewParts.join(' + ')}`);
    lines.push('- Hit **My stamps** anytime to see how many you have.');
    if (ev.submit_channel_id) lines.push(`- Use <#${ev.submit_channel_id}> to chat about the festival.`);
  } else if (ev.mode === 'contest') {
    lines.push(`### ${titleLine} - Rules & Info`);
    if (desc) lines.push(desc);
    lines.push('');
    lines.push('**How this works:**');
    if (ev.submit_channel_id) lines.push(`- Submit your entry in <#${ev.submit_channel_id}> using the **Submit Entry** button.`);
    else lines.push('- Use the **Submit Entry** button on the post below to enter.');
    lines.push(`- Judging: **${cfg.voting_mode || 'community'}**${cfg.anonymous !== false ? ' (artist names stay hidden until results)' : ''}.`);
    if (cfg.prize) lines.push(`- **Prize:** ${cfg.prize}`);
    lines.push(`- Approved entries show up in <#${ev.channel_id}>.`);
  } else {
    lines.push(`### ${titleLine} - Info & Rules`);
    if (desc) lines.push(desc);
    lines.push('');
    const infoBits = [];
    if (ev.starts_at) infoBits.push(`Starts <t:${Math.floor(new Date(ev.starts_at).getTime() / 1000)}:F>`);
    if (cfg.location) infoBits.push(`Where: ${cfg.location}`);
    if (Number(cfg.max_seats || 0) > 0) infoBits.push(`Seat cap: ${cfg.max_seats}`);
    if (infoBits.length) lines.push(infoBits.join(' | '));
    lines.push("Tap **Going**, **Maybe**, or **Can't go** below so we know who is coming.");
    if (ev.submit_channel_id) lines.push(`Chat channel: <#${ev.submit_channel_id}>`);
  }

  return lines.join('\n').slice(0, 3500);
}

function buildEntryCardComponents(ev, entry, { voteCount = 0, reveal = false, showButtons = true, mediaUrl = '' } = {}) {
  const scores = entry.judge_scores && typeof entry.judge_scores === 'object' ? Object.values(entry.judge_scores).map(Number) : [];
  const avgJudge = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : null;
  const anon = ev.config?.anonymous !== false && !reveal;

  const lines = [
    `### Entry #${entry.entry_num || '?'} - ${entry.title}`,
    anon ? '-# artist hidden until voting ends' : `by <@${entry.user_id}>`,
  ];
  if (entry.caption) lines.push(entry.caption);
  if (reveal) {
    const bits = [`${voteCount} vote${voteCount === 1 ? '' : 's'}`];
    if (avgJudge !== null) bits.push(`judges: ${avgJudge}/10`);
    lines.push(`-# ${bits.join(' | ')}`);
  }

  const fname = entry.filename || `entry_${entry.id}.jpg`;
  const imgRef = validUrl(mediaUrl) ? mediaUrl : `attachment://${fname}`;

  const comps = [{
    type: 17,
    accent_color: Number(ev.color || 0xc084fc),
    components: [
      { type: 10, content: lines.join('\n').slice(0, 3000) },
      { type: 12, items: [{ media: { url: imgRef } }] },
    ],
  }];

  if (showButtons && !reveal && ev.status === 'active' && ev.phase === 'voting') {
    const mode = ev.config?.voting_mode || 'community';
    const btns = [];
    if (mode !== 'judges') {
      const showCount = ev.config?.hide_counts ? '' : (voteCount ? ` (${voteCount})` : '');
      btns.push({ type: 2, style: 1, label: `Vote${showCount}`, custom_id: `evvt:${entry.id}` });
    }
    if (mode === 'judges' || mode === 'hybrid') {
      btns.push({ type: 2, style: 2, label: `Judge score${avgJudge ? ` (${avgJudge})` : ''}`, custom_id: `evjg:${entry.id}` });
    }
    if (btns.length) comps.push({ type: 1, components: btns });
  }
  return comps;
}

async function patchGalleryEntryMessage(ev, entry, opts) {
  if (!entry.gallery_msg_id) return;
  const firstTry = await discordApi(`/channels/${ev.channel_id}/messages/${entry.gallery_msg_id}`, {
    method: 'PATCH',
    body: { flags: V2_FLAG, components: buildEntryCardComponents(ev, entry, opts), allowed_mentions: { parse: [] } },
  });
  if (firstTry.ok) return;
  const cur = await discordApi(`/channels/${ev.channel_id}/messages/${entry.gallery_msg_id}`);
  const liveUrl = cur.ok ? extractMediaUrl(cur.data) : '';
  if (!liveUrl) return;
  await discordApi(`/channels/${ev.channel_id}/messages/${entry.gallery_msg_id}`, {
    method: 'PATCH',
    body: { flags: V2_FLAG, components: buildEntryCardComponents(ev, entry, { ...opts, mediaUrl: liveUrl }), allowed_mentions: { parse: [] } },
  }).catch(() => {});
}

// =====================================================================
// GIVEAWAY LIFECYCLE
// =====================================================================
function pickWeightedWinners(entryRows, count, skipSet = new Set()) {
  const pool = (entryRows || [])
    .filter((r) => !skipSet.has(r.user_id))
    .map((r) => ({ uid: r.user_id, weight: Math.max(1, Number(r.weight || 1)) }));
  const picked = [];
  const want = Math.min(count, pool.length);
  for (let i = 0; i < want; i++) {
    const totalW = pool.reduce((s, x) => s + x.weight, 0);
    let r = Math.random() * totalW;
    let idx = 0;
    for (let j = 0; j < pool.length; j++) {
      r -= pool[j].weight;
      if (r <= 0) { idx = j; break; }
    }
    picked.push(pool[idx].uid);
    pool.splice(idx, 1);
  }
  return picked;
}

async function postGiveawayWithGif(g, origin, entryCount = 0) {
  const fname = `gw_${g.id}_${Date.now()}.gif`;
  let gifBuf = null;
  try { gifBuf = await renderGiveawayGifBuffer(g); } catch {}
  if (gifBuf) {
    return discordSendMultipart(g.channel_id, {
      flags: V2_FLAG,
      components: buildGiveawayCardComponents(g, origin, { entryCount, mediaRef: `attachment://${fname}` }),
      allowed_mentions: buildAllowedMentions(g.outside_msg),
    }, gifBuf, fname, 'image/gif');
  }
  return discordApi(`/channels/${g.channel_id}/messages`, {
    method: 'POST',
    body: {
      flags: V2_FLAG,
      components: buildGiveawayCardComponents(g, origin, { entryCount }),
      allowed_mentions: buildAllowedMentions(g.outside_msg),
    },
  });
}

async function patchGiveawayWithGif(g, origin, entryCount = 0) {
  if (!g.message_id) return { ok: true };
  const fname = `gw_${g.id}_${Date.now()}.gif`;
  let gifBuf = null;
  try { gifBuf = await renderGiveawayGifBuffer(g); } catch {}
  if (gifBuf) {
    const res = await discordPatchMultipart(g.channel_id, g.message_id, {
      flags: V2_FLAG,
      components: buildGiveawayCardComponents(g, origin, { entryCount, mediaRef: `attachment://${fname}` }),
      allowed_mentions: { parse: [] },
    }, gifBuf, fname, 'image/gif');
    if (res.ok) return { ok: true };
  }
  const fb = await discordApi(`/channels/${g.channel_id}/messages/${g.message_id}`, {
    method: 'PATCH',
    body: {
      flags: V2_FLAG,
      components: buildGiveawayCardComponents(g, origin, { entryCount }),
      allowed_mentions: { parse: [] },
    },
  });
  return { ok: fb.ok, status: fb.status };
}

async function postEventMessageWithGif(channelId, ev, origin, { stats = {}, includeOutside = true, gifBuf = null } = {}) {
  const fname = `ev_${ev.id}_${Date.now()}.gif`;
  const buf = gifBuf || await renderEventGifBuffer(ev).catch(() => null);
  if (buf) {
    return discordSendMultipart(channelId, {
      flags: V2_FLAG,
      components: buildEventCardComponents(ev, origin, { stats, mediaRef: `attachment://${fname}`, includeOutside }),
      allowed_mentions: includeOutside ? buildAllowedMentions(ev.outside_msg) : { parse: [] },
    }, buf, fname, 'image/gif');
  }
  return discordApi(`/channels/${channelId}/messages`, {
    method: 'POST',
    body: {
      flags: V2_FLAG,
      components: buildEventCardComponents(ev, origin, { stats, includeOutside }),
      allowed_mentions: includeOutside ? buildAllowedMentions(ev.outside_msg) : { parse: [] },
    },
  });
}

async function patchEventMessageWithGif(channelId, messageId, ev, origin, { stats = {}, includeOutside = true, gifBuf = null } = {}) {
  if (!channelId || !messageId) return { ok: true };
  const fname = `ev_${ev.id}_${Date.now()}.gif`;
  const buf = gifBuf || await renderEventGifBuffer(ev).catch(() => null);
  if (buf) {
    const res = await discordPatchMultipart(channelId, messageId, {
      flags: V2_FLAG,
      components: buildEventCardComponents(ev, origin, { stats, mediaRef: `attachment://${fname}`, includeOutside }),
      allowed_mentions: { parse: [] },
    }, buf, fname, 'image/gif');
    if (res.ok) return { ok: true };
  }
  const fb = await discordApi(`/channels/${channelId}/messages/${messageId}`, {
    method: 'PATCH',
    body: {
      flags: V2_FLAG,
      components: buildEventCardComponents(ev, origin, { stats, includeOutside }),
      allowed_mentions: { parse: [] },
    },
  });
  return { ok: fb.ok, status: fb.status };
}

// Updates announcement poster, hub/info poster, and submit-channel poster (reusing 1 rendered GIF buffer)
async function patchAllEventPosters(ev, origin, stats = {}) {
  const gifBuf = await renderEventGifBuffer(ev).catch(() => null);
  const warnings = [];
  const annCh = ev.message_channel_id || ev.channel_id;
  if (ev.message_id && annCh) {
    const r1 = await patchEventMessageWithGif(annCh, ev.message_id, ev, origin, { stats, includeOutside: true, gifBuf });
    if (!r1.ok) warnings.push(`announcement edit failed (HTTP ${r1.status})`);
  }
  const hubMsgId = ev.config?.hub_msg_id;
  if (hubMsgId && ev.channel_id && ev.channel_id !== annCh) {
    const rh = await patchEventMessageWithGif(ev.channel_id, hubMsgId, ev, origin, { stats, includeOutside: false, gifBuf });
    if (!rh.ok) warnings.push(`hub poster edit failed (HTTP ${rh.status})`);
  }
  const subMsgId = ev.config?.submit_msg_id;
  if (subMsgId && ev.submit_channel_id && ev.submit_channel_id !== annCh) {
    const r2 = await patchEventMessageWithGif(ev.submit_channel_id, subMsgId, ev, origin, { stats, includeOutside: false, gifBuf });
    if (!r2.ok) warnings.push(`submit-channel edit failed (HTTP ${r2.status})`);
  }
  return warnings;
}

async function postWinnerCelebration(g, winners, origin, isReroll = false) {
  if (!winners.length) {
    await discordApi(`/channels/${g.channel_id}/messages`, {
      method: 'POST',
      body: {
        flags: V2_FLAG,
        components: [{ type: 10, content: `giveaway **${g.title}** ended, nobody entered.` }],
        allowed_mentions: { parse: [] },
        ...(g.message_id ? { message_reference: { message_id: g.message_id, fail_if_not_exists: false } } : {}),
      },
    }).catch(() => {});
    return;
  }

  const mentions = winners.map((w) => `<@${w}>`).join(', ');
  const headline = isReroll
    ? `**Reroll winner${winners.length > 1 ? 's' : ''}:** ${mentions} won **${g.reward}** (${flatLine(g.title)})`
    : `**Winner${winners.length > 1 ? 's' : ''}:** ${mentions} won **${g.reward}** (${flatLine(g.title)})`;

  const fname = `winner_${g.id}_${Date.now()}.gif`;
  let gifBuf = null;
  try { gifBuf = await renderWinnerGifBuffer(g); } catch {}
  const mediaUrl = gifBuf ? `attachment://${fname}` : posterUrl(origin, 'winner', g.id);

  const comps = [
    { type: 10, content: headline },
    { type: 12, items: [{ media: { url: mediaUrl } }] },
    {
      type: 17,
      accent_color: parseHexColor(g.design?.winner?.accent, 0xffe066),
      components: [{ type: 10, content: `**Prize:** ${g.reward}  |  **Host:** <@${g.host_id}>` }],
    },
  ];
  const payload = {
    flags: V2_FLAG,
    components: comps,
    allowed_mentions: { users: winners },
    ...(g.message_id ? { message_reference: { message_id: g.message_id, fail_if_not_exists: false } } : {}),
  };

  if (gifBuf) await discordSendMultipart(g.channel_id, payload, gifBuf, fname, 'image/gif').catch(() => {});
  else await discordApi(`/channels/${g.channel_id}/messages`, { method: 'POST', body: payload }).catch(() => {});
}

function cleanBonusMap(rawBonus, singleRoleId, singleMult) {
  const out = {};
  if (rawBonus && typeof rawBonus === 'object') {
    for (const [k, v] of Object.entries(rawBonus)) {
      const cid = cleanId(k);
      const m = Math.max(2, Math.min(10, Number(v || 2)));
      if (cid) out[cid] = m;
    }
  }
  const sr = cleanId(singleRoleId);
  if (sr && !out[sr]) out[sr] = Math.max(2, Math.min(10, Number(singleMult || 2)));
  return out;
}

export async function createGiveawayFromStudio({ guildId, creatorId, origin, payload }) {
  const chId = cleanId(payload.channel_id);
  if (!chId) throw new Error('Pick a Discord channel first.');
  const title = String(payload.title || 'Giveaway').trim().slice(0, 100);
  const reward = String(payload.reward || 'TBA').trim().slice(0, 200);
  const durMs = Math.max(60_000, parseDurationMs(payload.duration) || Number(payload.duration_ms || 2 * 86400e3));

  const reqRoleIds = cleanIdList(payload.req_role_ids?.length ? payload.req_role_ids : (payload.req_role_id ? [payload.req_role_id] : []));
  const exclRoleIds = cleanIdList(payload.excl_role_ids);
  const bonusMap = cleanBonusMap(payload.bonus_roles, payload.bonus_role_id, payload.bonus_mult);

  const design = payload.design && typeof payload.design === 'object' ? { ...payload.design } : {};
  design.rules = {
    req_role_ids: reqRoleIds,
    req_role_mode: payload.req_role_mode === 'all' ? 'all' : 'any',
    blocked_users: cleanIdList(payload.blocked_users),
    allowed_users: cleanIdList(payload.allowed_users),
    min_account_days: Math.max(0, Math.min(3650, Number(payload.min_account_days || 0))),
    min_server_days: Math.max(0, Math.min(3650, Number(payload.min_server_days || 0))),
  };
  const color = parseHexColor(design.accent || payload.color, 0xffb703);

  const gwId = sid();
  const gw = {
    id: gwId,
    guild_id: guildId,
    channel_id: chId,
    host_id: cleanId(payload.host_id) || creatorId,
    creator_id: creatorId,
    title,
    description: String(payload.description || '').trim().slice(0, 1000),
    reward,
    winner_count: Math.max(1, Math.min(20, Number(payload.winner_count || 1))),
    outside_msg: String(payload.outside_msg || '').trim().slice(0, 600),
    color,
    thumb_url: null,
    banner_url: validUrl(payload.banner_url) ? payload.banner_url.trim() : null,
    design,
    mystery: Boolean(payload.mystery),
    show_participants: payload.show_participants !== false,
    exclude_staff: Boolean(payload.exclude_staff),
    req_role_id: reqRoleIds[0] || null,
    excl_role_ids: exclRoleIds,
    bonus_roles: bonusMap,
    festival_id: String(payload.festival_id || '').trim() || null,
    winners: [],
    past_winners: [],
    ends_at: new Date(Date.now() + durMs).toISOString(),
    status: 'active',
  };

  await sb('giveaways', { method: 'POST', body: gw });

  const posted = await postGiveawayWithGif(gw, origin, 0);
  if (!posted.ok) {
    await sb(`giveaways?id=eq.${encodeURIComponent(gwId)}`, { method: 'DELETE' }).catch(() => {});
    throw new Error(`Discord rejected post in <#${gw.channel_id}> (HTTP ${posted.status} - check bot permissions)`);
  }
  gw.message_id = posted.data.id;
  await sb(`giveaways?id=eq.${encodeURIComponent(gwId)}`, { method: 'PATCH', body: { message_id: gw.message_id } });
  return gw;
}

export async function updateGiveawayFromStudio({ guildId, id, origin, payload }) {
  const rows = await sb(`giveaways?id=eq.${encodeURIComponent(id)}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`);
  const g = rows && rows[0];
  if (!g) throw new Error('Giveaway not found.');

  const oldMedia = [g.design?.media_id, g.design?.winner?.media_id].filter(Boolean);
  const prevRules = getGiveawayRules(g);
  const reqRoleIds = payload.req_role_ids !== undefined
    ? cleanIdList(payload.req_role_ids)
    : (payload.req_role_id !== undefined ? cleanIdList([payload.req_role_id]) : prevRules.req_role_ids);
  const exclRoleIds = payload.excl_role_ids !== undefined ? cleanIdList(payload.excl_role_ids) : prevRules.excl_role_ids;
  const bonusMap = (payload.bonus_roles !== undefined || payload.bonus_role_id !== undefined)
    ? cleanBonusMap(payload.bonus_roles, payload.bonus_role_id, payload.bonus_mult)
    : g.bonus_roles;

  const design = payload.design && typeof payload.design === 'object' ? { ...payload.design } : { ...(g.design || {}) };
  design.rules = {
    req_role_ids: reqRoleIds,
    req_role_mode: payload.req_role_mode === 'all' ? 'all' : (payload.req_role_mode === 'any' ? 'any' : prevRules.req_role_mode),
    blocked_users: payload.blocked_users !== undefined ? cleanIdList(payload.blocked_users) : prevRules.blocked_users,
    allowed_users: payload.allowed_users !== undefined ? cleanIdList(payload.allowed_users) : prevRules.allowed_users,
    min_account_days: payload.min_account_days !== undefined ? Math.max(0, Math.min(3650, Number(payload.min_account_days || 0))) : prevRules.min_account_days,
    min_server_days: payload.min_server_days !== undefined ? Math.max(0, Math.min(3650, Number(payload.min_server_days || 0))) : prevRules.min_server_days,
  };

  const patch = {
    title: String(payload.title || g.title).trim().slice(0, 100),
    description: String(payload.description ?? g.description ?? '').trim().slice(0, 1000),
    reward: String(payload.reward || g.reward).trim().slice(0, 200),
    winner_count: Math.max(1, Math.min(20, Number(payload.winner_count || g.winner_count || 1))),
    outside_msg: String(payload.outside_msg ?? g.outside_msg ?? '').trim().slice(0, 600),
    color: parseHexColor(design.accent || payload.color, g.color || 0xffb703),
    design,
    mystery: payload.mystery !== undefined ? Boolean(payload.mystery) : g.mystery,
    show_participants: payload.show_participants !== undefined ? Boolean(payload.show_participants) : g.show_participants,
    exclude_staff: payload.exclude_staff !== undefined ? Boolean(payload.exclude_staff) : g.exclude_staff,
    req_role_id: reqRoleIds[0] || null,
    excl_role_ids: exclRoleIds,
    bonus_roles: bonusMap,
    ...(payload.festival_id !== undefined ? { festival_id: String(payload.festival_id || '').trim() || null } : {}),
  };
  if (payload.duration && parseDurationMs(payload.duration) >= 60_000 && g.status === 'active') {
    patch.ends_at = new Date(Date.now() + parseDurationMs(payload.duration)).toISOString();
  }

  await sb(`giveaways?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: patch });
  const updated = { ...g, ...patch };
  const entRows = await sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(id)}&select=user_id`);
  const patchRes = await patchGiveawayWithGif(updated, origin, (entRows || []).length);

  const newMedia = new Set([design.media_id, design.winner?.media_id].filter(Boolean));
  const removed = oldMedia.filter((m) => !newMedia.has(m));
  if (removed.length) await safeDeleteUnusedMedia(removed);

  return { giveaway: updated, warning: patchRes.ok ? '' : `saved in DB, Discord live edit returned HTTP ${patchRes.status}` };
}

export async function finishGiveaway(g, origin) {
  const locked = await sb(`giveaways?id=eq.${encodeURIComponent(g.id)}&status=eq.active`, {
    method: 'PATCH',
    prefer: 'return=representation',
    body: { status: 'ended', ends_at: new Date().toISOString() },
  });
  if (!locked || !locked.length) return null;
  const fresh = locked[0];
  const entryRows = await sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(g.id)}&select=user_id,weight`);
  const winners = pickWeightedWinners(entryRows || [], Number(fresh.winner_count || 1));

  await sb(`giveaways?id=eq.${encodeURIComponent(g.id)}`, {
    method: 'PATCH',
    body: { winners, past_winners: winners },
  });
  fresh.winners = winners;
  fresh.past_winners = winners;
  fresh.status = 'ended';

  await patchGiveawayWithGif(fresh, origin, (entryRows || []).length);
  await postWinnerCelebration(fresh, winners, origin, false);
  return fresh;
}

export async function rerollGiveaway(guildId, gwId, count, origin) {
  const rows = await sb(`giveaways?id=eq.${encodeURIComponent(gwId)}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`);
  const g = rows && rows[0];
  if (!g || g.status !== 'ended') throw new Error('Only ended giveaways can be rerolled.');
  const entryRows = await sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(gwId)}&select=user_id,weight`);
  const past = new Set(Array.isArray(g.past_winners) ? g.past_winners : []);
  const freshW = pickWeightedWinners(entryRows || [], Math.max(1, Math.min(10, Number(count || 1))), past);
  if (!freshW.length) throw new Error('No other eligible entrants left to reroll.');
  const nextPast = [...past, ...freshW];
  await sb(`giveaways?id=eq.${encodeURIComponent(gwId)}`, {
    method: 'PATCH',
    body: { winners: freshW, past_winners: nextPast, paid_by: null, paid_at: null },
  });
  g.winners = freshW;
  g.past_winners = nextPast;
  g.paid_by = null;
  await patchGiveawayWithGif(g, origin, (entryRows || []).length);
  await postWinnerCelebration(g, freshW, origin, true);
  return { giveaway: g, winners: freshW };
}

export async function markGiveawayPaid(guildId, gwId, actorId, origin, existingMsg = null) {
  const [gRows, entRows] = await Promise.all([
    sb(`giveaways?id=eq.${encodeURIComponent(gwId)}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`),
    sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(gwId)}&select=user_id`),
  ]);
  const g = gRows && gRows[0];
  if (!g) throw new Error('Giveaway not found.');
  await sb(`giveaways?id=eq.${encodeURIComponent(gwId)}`, { method: 'PATCH', body: { paid_by: actorId, paid_at: new Date().toISOString() } });
  g.paid_by = actorId;
  if (g.message_id) {
    let mediaRef = extractExistingPosterRef(existingMsg);
    if (!mediaRef) {
      const cur = await discordApi(`/channels/${g.channel_id}/messages/${g.message_id}`);
      mediaRef = cur.ok ? extractExistingPosterRef(cur.data) : '';
    }
    await discordApi(`/channels/${g.channel_id}/messages/${g.message_id}`, {
      method: 'PATCH',
      body: {
        flags: V2_FLAG,
        components: buildGiveawayCardComponents(g, origin, { entryCount: (entRows || []).length, mediaRef }),
        allowed_mentions: { parse: [] },
      },
    }).catch(() => {});
  }
  return g;
}

export async function cancelGiveaway(guildId, gwId, origin) {
  const rows = await sb(`giveaways?id=eq.${encodeURIComponent(gwId)}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`);
  const g = rows && rows[0];
  if (!g || g.status !== 'active') throw new Error('Active giveaway not found.');
  await sb(`giveaways?id=eq.${encodeURIComponent(gwId)}`, { method: 'PATCH', body: { status: 'cancelled', ends_at: new Date().toISOString() } });
  g.status = 'cancelled';
  g.ends_at = new Date().toISOString();
  await patchGiveawayWithGif(g, origin, 0);
  return g;
}

// =====================================================================
// EVENT LIFECYCLE (Full Poster in #slug-submit + Live Permission Sync!)
// =====================================================================
export async function createEventFromStudio({ guildId, creatorId, creatorName = 'Staff', origin, payload }) {
  const mode = ['contest', 'festival', 'live'].includes(payload.mode) ? payload.mode : 'contest';
  const title = String(payload.title || 'Server Event').trim().slice(0, 95);
  const autoCategory = Boolean(payload.auto_category);
  const announceCh = cleanId(payload.announcement_channel_id || payload.channel_id);
  const manualMainCh = cleanId(payload.channel_id || payload.announcement_channel_id);
  if (!autoCategory && !manualMainCh) throw new Error('Pick a main channel or enable Auto-Category.');
  if (autoCategory && !announceCh) throw new Error('Pick an announcement channel for this event.');

  const design = payload.design && typeof payload.design === 'object' ? payload.design : {};
  const color = parseHexColor(design.accent || payload.color, mode === 'contest' ? 0xc084fc : mode === 'live' ? 0x38bdf8 : 0xffb703);

  const accessIds = cleanIdList(payload.access_role_ids?.length ? payload.access_role_ids : (payload.access_role_id ? [payload.access_role_id] : []));
  const exclIds = cleanIdList(payload.excl_role_ids);
  const extraStaffIds = cleanIdList(payload.extra_staff_role_ids?.length ? payload.extra_staff_role_ids : (payload.extra_staff_role_id ? [payload.extra_staff_role_id] : []));

  const cfg = {
    auto_category: autoCategory,
    after_category_id: cleanId(payload.after_category_id) || '',
    announcement_channel_id: announceCh,
    access_role_id: accessIds[0] || '',
    access_role_ids: accessIds,
    excl_role_ids: exclIds,
    extra_staff_role_id: extraStaffIds[0] || '',
    extra_staff_role_ids: extraStaffIds,
    hide_from_excluded: payload.hide_from_excluded !== false,
    blocked_users: cleanIdList(payload.blocked_users),
    allowed_users: cleanIdList(payload.allowed_users),
    min_account_days: Math.max(0, Math.min(3650, Number(payload.min_account_days || 0))),
    min_server_days: Math.max(0, Math.min(3650, Number(payload.min_server_days || 0))),
    chat_locked: false,
    exclude_staff: Boolean(payload.exclude_staff),
    voting_mode: ['community', 'judges', 'hybrid'].includes(payload.voting_mode) ? payload.voting_mode : 'community',
    max_votes: Math.max(1, Math.min(20, Number(payload.max_votes || 3))),
    anonymous: payload.anonymous !== false,
    hide_counts: Boolean(payload.hide_counts),
    prize: String(payload.prize || '').trim().slice(0, 200),
    winner_role_id: cleanId(payload.winner_role_id) || '',
    ping_role_id: cleanId(payload.ping_role_id) || '',
    reward_role_id: cleanId(payload.reward_role_id) || '',
    reward_chips: Math.max(0, Math.min(100000, Number(payload.reward_chips || 0))),
    reward_item: FESTIVAL_REWARD_ITEMS[payload.reward_item] ? payload.reward_item : '',
    stamps_needed: Math.max(1, Math.min(20, Number(payload.stamps_needed || 3))),
    max_seats: Math.max(0, Math.min(500, Number(payload.max_seats || 0))),
    location: String(payload.location || '').trim().slice(0, 100),
    sync_discord: payload.sync_discord !== false,
    festival_id: String(payload.festival_id || '').trim(),
  };

  const now = Date.now();
  let startsAt = null, subEndsAt = null, endsAt = null, phase = 'active';
  if (mode === 'contest') {
    phase = 'submissions';
    const subMs = Math.max(60_000, parseDurationMs(payload.sub_duration) || 3 * 86400e3);
    const voteMs = Math.max(60_000, parseDurationMs(payload.vote_duration) || 2 * 86400e3);
    startsAt = new Date(now + 60_000).toISOString();
    subEndsAt = new Date(now + subMs).toISOString();
    endsAt = new Date(now + subMs + voteMs).toISOString();
  } else if (mode === 'festival') {
    const durMs = Math.max(60_000, parseDurationMs(payload.duration) || 7 * 86400e3);
    startsAt = new Date(now + 60_000).toISOString();
    endsAt = new Date(now + durMs).toISOString();
  } else {
    phase = 'scheduled';
    const sMs = parseWhenMs(payload.starts_at) || (now + 2 * 3600e3);
    const liveDur = Math.max(15 * 60e3, parseDurationMs(payload.duration) || 2 * 3600e3);
    startsAt = new Date(Math.max(now + 60_000, sMs)).toISOString();
    endsAt = new Date(Math.max(now + 60_000, sMs) + liveDur).toISOString();
  }

  let categoryId = null;
  let mainChannelId = manualMainCh;
  let announcementChannelId = announceCh || manualMainCh;
  let submitChannelId = cleanId(payload.submit_channel_id) || null;
  let reviewChannelId = cleanId(payload.review_channel_id) || null;

  if (autoCategory) {
    const made = await createEventCategoryAndChannels(guildId, mode, title, cfg);
    if (!made.ok) throw new Error(made.error);
    categoryId = made.category_id;
    mainChannelId = made.channel_id;
    submitChannelId = made.submit_channel_id;
    reviewChannelId = made.review_channel_id;
  }

  const evId = sid();
  const ev = {
    id: evId,
    guild_id: guildId,
    mode,
    title,
    description: String(payload.description || '').trim().slice(0, 1500),
    category_id: categoryId,
    channel_id: mainChannelId,
    message_channel_id: announcementChannelId,
    submit_channel_id: submitChannelId,
    review_channel_id: reviewChannelId,
    host_id: cleanId(payload.host_id) || creatorId,
    outside_msg: String(payload.outside_msg || '').trim().slice(0, 600),
    color,
    banner_url: validUrl(payload.banner_url) ? payload.banner_url.trim() : null,
    design,
    status: 'active',
    phase,
    config: cfg,
    starts_at: startsAt,
    sub_ends_at: subEndsAt,
    ends_at: endsAt,
  };

  await sb('server_events', { method: 'POST', body: ev });

  const warnings = [];
  const gifBuf = await renderEventGifBuffer(ev).catch(() => null);
  const posted = await postEventMessageWithGif(ev.message_channel_id, ev, origin, { includeOutside: true, gifBuf });
  if (!posted.ok) {
    await sb(`server_events?id=eq.${encodeURIComponent(evId)}`, { method: 'DELETE' }).catch(() => {});
    if (categoryId) await deleteEventCategoryAndChannels(guildId, ev).catch(() => {});
    throw new Error(`Discord rejected announcement in <#${ev.message_channel_id}> (HTTP ${posted.status} - check bot permissions)`);
  }
  ev.message_id = posted.data.id;

  // Post Rules/Info message first in the dedicated Hub / Info / Gallery channel
  if (ev.channel_id && ev.channel_id !== ev.message_channel_id) {
    const galCard = await discordApi(`/channels/${ev.channel_id}/messages`, {
      method: 'POST',
      body: {
        flags: V2_FLAG,
        allowed_mentions: { parse: [] },
        components: [{
          type: 17,
          accent_color: ev.color,
          components: [{ type: 10, content: buildEventRulesText(ev) }],
        }],
      },
    });
    if (galCard.ok && galCard.data?.id) ev.config.gallery_intro_msg_id = galCard.data.id;
    else warnings.push(`couldn't post rules/info in <#${ev.channel_id}> (${galCard.status})`);

    // For Festival and Live events, post the exact same full Event Poster + buttons right under the rules in the hub/info channel
    if (ev.mode === 'festival' || ev.mode === 'live') {
      const hubPost = await postEventMessageWithGif(ev.channel_id, ev, origin, { includeOutside: false, gifBuf });
      if (hubPost.ok && hubPost.data?.id) ev.config.hub_msg_id = hubPost.data.id;
      else warnings.push(`couldn't post hub poster in <#${ev.channel_id}> (Discord ${hubPost.status})`);
    }
  }

  // For Contests, post rules first then the exact same full Event Poster Card in #slug-submit (without double-pinging roles)
  if (ev.mode === 'contest' && ev.submit_channel_id && ev.submit_channel_id !== ev.message_channel_id) {
    const subRules = await discordApi(`/channels/${ev.submit_channel_id}/messages`, {
      method: 'POST',
      body: {
        flags: V2_FLAG,
        allowed_mentions: { parse: [] },
        components: [{
          type: 17,
          accent_color: ev.color,
          components: [{ type: 10, content: buildEventRulesText(ev) }],
        }],
      },
    });
    if (subRules.ok && subRules.data?.id) ev.config.submit_rules_msg_id = subRules.data.id;

    const subPost = await postEventMessageWithGif(ev.submit_channel_id, ev, origin, { includeOutside: false, gifBuf });
    if (subPost.ok && subPost.data?.id) ev.config.submit_msg_id = subPost.data.id;
    else warnings.push(`couldn't post Submit poster in <#${ev.submit_channel_id}> (Discord ${subPost.status})`);
  }

  if (cfg.sync_discord !== false) {
    const loc = ev.mode === 'live' ? (cfg.location || 'Discord Server') : `#${slugChannel(ev.title, ev.mode)}`;
    const seRes = await discordApi(`/guilds/${guildId}/scheduled-events`, {
      method: 'POST',
      body: {
        name: (flatLine(ev.title) || 'Server Event').slice(0, 100),
        description: (ev.description || `hosted by ${creatorName}`).slice(0, 1000),
        privacy_level: 2,
        entity_type: 3,
        entity_metadata: { location: loc.slice(0, 100) },
        scheduled_start_time: startsAt,
        scheduled_end_time: endsAt,
      },
    });
    if (seRes.ok && seRes.data?.id) ev.discord_event_id = seRes.data.id;
    else warnings.push('Discord Events sync skipped (grant Manage Events permission)');
  }

  await sb(`server_events?id=eq.${encodeURIComponent(evId)}`, {
    method: 'PATCH',
    body: { message_id: ev.message_id, discord_event_id: ev.discord_event_id || null, config: ev.config },
  });

  return { event: ev, warnings };
}

export async function updateEventFromStudio({ guildId, id, origin, payload }) {
  const rows = await sb(`server_events?id=eq.${encodeURIComponent(id)}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`);
  const ev = rows && rows[0];
  if (!ev) throw new Error('Event not found.');

  const oldMedia = [ev.design?.media_id, ev.design?.podium?.media_id].filter(Boolean);
  const design = payload.design && typeof payload.design === 'object' ? payload.design : (ev.design || {});
  const cfg = { ...(ev.config || {}) };
  const prevRules = getEventRules(ev);

  if (payload.prize !== undefined) cfg.prize = String(payload.prize || '').trim().slice(0, 200);
  if (payload.location !== undefined) cfg.location = String(payload.location || '').trim().slice(0, 100);
  if (payload.voting_mode) cfg.voting_mode = payload.voting_mode;
  if (payload.max_votes !== undefined) cfg.max_votes = Math.max(1, Math.min(20, Number(payload.max_votes || 3)));
  if (payload.stamps_needed !== undefined) cfg.stamps_needed = Math.max(1, Math.min(20, Number(payload.stamps_needed || 3)));
  if (payload.ping_role_id !== undefined) cfg.ping_role_id = cleanId(payload.ping_role_id) || '';
  if (payload.reward_role_id !== undefined) cfg.reward_role_id = cleanId(payload.reward_role_id) || '';
  if (payload.reward_chips !== undefined) cfg.reward_chips = Math.max(0, Math.min(100000, Number(payload.reward_chips || 0)));
  if (payload.reward_item !== undefined) cfg.reward_item = FESTIVAL_REWARD_ITEMS[payload.reward_item] ? payload.reward_item : '';
  if (payload.festival_id !== undefined) cfg.festival_id = String(payload.festival_id || '').trim();
  if (payload.max_seats !== undefined) cfg.max_seats = Math.max(0, Math.min(500, Number(payload.max_seats || 0)));
  if (payload.exclude_staff !== undefined) cfg.exclude_staff = Boolean(payload.exclude_staff);
  if (payload.anonymous !== undefined) cfg.anonymous = Boolean(payload.anonymous);
  if (payload.hide_from_excluded !== undefined) cfg.hide_from_excluded = Boolean(payload.hide_from_excluded);
  if (payload.min_account_days !== undefined) cfg.min_account_days = Math.max(0, Math.min(3650, Number(payload.min_account_days || 0)));
  if (payload.min_server_days !== undefined) cfg.min_server_days = Math.max(0, Math.min(3650, Number(payload.min_server_days || 0)));

  if (payload.access_role_ids !== undefined) {
    cfg.access_role_ids = cleanIdList(payload.access_role_ids);
    cfg.access_role_id = cfg.access_role_ids[0] || '';
  } else if (payload.access_role_id !== undefined) {
    cfg.access_role_ids = cleanIdList([payload.access_role_id]);
    cfg.access_role_id = cfg.access_role_ids[0] || '';
  } else {
    cfg.access_role_ids = prevRules.access_role_ids;
  }

  if (payload.excl_role_ids !== undefined) cfg.excl_role_ids = cleanIdList(payload.excl_role_ids);
  if (payload.extra_staff_role_ids !== undefined) {
    cfg.extra_staff_role_ids = cleanIdList(payload.extra_staff_role_ids);
    cfg.extra_staff_role_id = cfg.extra_staff_role_ids[0] || '';
  }

  const patch = {
    title: String(payload.title || ev.title).trim().slice(0, 95),
    description: String(payload.description ?? ev.description ?? '').trim().slice(0, 1500),
    outside_msg: String(payload.outside_msg ?? ev.outside_msg ?? '').trim().slice(0, 600),
    color: parseHexColor(design.accent || payload.color, ev.color || 0xc084fc),
    design,
    config: cfg,
  };

  // Allow live timer updates when still active
  if (ev.status === 'active') {
    const now = Date.now();
    if (ev.mode === 'contest') {
      const subMs = parseDurationMs(payload.sub_duration);
      const voteMs = parseDurationMs(payload.vote_duration);
      if (ev.phase === 'submissions' && subMs >= 60_000) {
        patch.sub_ends_at = new Date(now + subMs).toISOString();
        const vDur = voteMs >= 60_000 ? voteMs : Math.max(60_000, (ev.ends_at && ev.sub_ends_at) ? (new Date(ev.ends_at).getTime() - new Date(ev.sub_ends_at).getTime()) : 2 * 86400e3);
        patch.ends_at = new Date(now + subMs + vDur).toISOString();
      } else if (ev.phase === 'voting' && voteMs >= 60_000) {
        patch.ends_at = new Date(now + voteMs).toISOString();
      }
    } else if (ev.mode === 'festival') {
      const durMs = parseDurationMs(payload.duration);
      if (durMs >= 60_000) patch.ends_at = new Date(now + durMs).toISOString();
    } else if (ev.mode === 'live') {
      const sMs = payload.starts_at ? parseWhenMs(payload.starts_at) : null;
      const durMs = parseDurationMs(payload.duration);
      if (sMs && sMs > now + 60_000) {
        patch.starts_at = new Date(sMs).toISOString();
        const d = durMs >= 15 * 60e3 ? durMs : Math.max(15 * 60e3, (ev.ends_at && ev.starts_at) ? (new Date(ev.ends_at).getTime() - new Date(ev.starts_at).getTime()) : 2 * 3600e3);
        patch.ends_at = new Date(sMs + d).toISOString();
      }
    }
  }

  await sb(`server_events?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: patch });
  const updated = { ...ev, ...patch };

  // 1. Sync Discord channel permissions & category name live!
  if (updated.category_id && updated.status === 'active') {
    await syncEventChannelOverwrites(updated).catch(() => {});
  }

  // 2. Sync Discord Scheduled Event if linked
  if (updated.discord_event_id && updated.status === 'active') {
    await discordApi(`/guilds/${guildId}/scheduled-events/${updated.discord_event_id}`, {
      method: 'PATCH',
      body: {
        name: (flatLine(updated.title) || 'Server Event').slice(0, 100),
        description: (updated.description || 'Server Event').slice(0, 1000),
        ...(updated.ends_at ? { scheduled_end_time: updated.ends_at } : {}),
      },
    }).catch(() => {});
  }

  // 3. Patch BOTH Announcement Poster & #slug-submit Poster!
  let stats = {};
  if (updated.mode === 'live') {
    const rsvps = await sb(`event_rsvps?event_id=eq.${encodeURIComponent(id)}&select=*`);
    stats = {
      going: (rsvps || []).filter((r) => r.choice === 'going'),
      maybe: (rsvps || []).filter((r) => r.choice === 'maybe'),
      waitlist: (rsvps || []).filter((r) => r.choice === 'waitlist'),
    };
  }
  const warnings = await patchAllEventPosters(updated, origin, stats);

  // 4. Patch rules/info messages in hub/gallery and submit channel if they exist
  const rulesContent = buildEventRulesText(updated);
  if (updated.config?.gallery_intro_msg_id && updated.channel_id) {
    await discordApi(`/channels/${updated.channel_id}/messages/${updated.config.gallery_intro_msg_id}`, {
      method: 'PATCH',
      body: {
        flags: V2_FLAG,
        allowed_mentions: { parse: [] },
        components: [{
          type: 17,
          accent_color: updated.color,
          components: [{ type: 10, content: rulesContent }],
        }],
      },
    }).catch(() => {});
  }
  if (updated.config?.submit_rules_msg_id && updated.submit_channel_id) {
    await discordApi(`/channels/${updated.submit_channel_id}/messages/${updated.config.submit_rules_msg_id}`, {
      method: 'PATCH',
      body: {
        flags: V2_FLAG,
        allowed_mentions: { parse: [] },
        components: [{
          type: 17,
          accent_color: updated.color,
          components: [{ type: 10, content: rulesContent }],
        }],
      },
    }).catch(() => {});
  }

  const newMedia = new Set([design.media_id, design.podium?.media_id].filter(Boolean));
  const removed = oldMedia.filter((m) => !newMedia.has(m));
  if (removed.length) await safeDeleteUnusedMedia(removed);

  return { event: updated, warnings };
}

export async function advanceEventPhase(ev, origin) {
  if (ev.status !== 'active') return { msg: 'event is already finished.' };

  if (ev.mode === 'contest' && ev.phase === 'submissions') {
    const locked = await sb(`server_events?id=eq.${encodeURIComponent(ev.id)}&phase=eq.submissions`, {
      method: 'PATCH',
      prefer: 'return=representation',
      body: { phase: 'voting' },
    });
    if (!locked || !locked.length) return { msg: 'already moved to voting.' };
    const fresh = locked[0];

    const approvedEntries = await sb(`event_entries?event_id=eq.${encodeURIComponent(fresh.id)}&status=eq.approved&order=entry_num.asc&select=*`);
    for (const entry of (approvedEntries || [])) {
      await patchGalleryEntryMessage(fresh, entry, { voteCount: 0, showButtons: true });
    }

    await patchAllEventPosters(fresh, origin);
    const endUnix = fresh.ends_at ? Math.floor(new Date(fresh.ends_at).getTime() / 1000) : null;
    await discordApi(`/channels/${fresh.channel_id}/messages`, {
      method: 'POST',
      body: {
        flags: V2_FLAG,
        components: [{
          type: 10,
          content: `submissions are closed for **${fresh.title}**! voting is open now${endUnix ? ` until <t:${endUnix}:F>` : ''}. scroll up and tap **Vote** on your favorites.`,
        }],
        allowed_mentions: { parse: [] },
      },
    }).catch(() => {});
    return { msg: `moved **${fresh.title}** to voting (${(approvedEntries || []).length} entries unlocked).` };
  }

  const nowIso = new Date().toISOString();
  const locked = await sb(`server_events?id=eq.${encodeURIComponent(ev.id)}&status=eq.active`, {
    method: 'PATCH',
    prefer: 'return=representation',
    body: { status: 'ended', phase: 'ended', ends_at: nowIso },
  });
  if (!locked || !locked.length) return { msg: 'already ended.' };
  const fresh = locked[0];

  if (fresh.mode === 'contest') {
    const [entries, allVotes] = await Promise.all([
      sb(`event_entries?event_id=eq.${encodeURIComponent(fresh.id)}&status=eq.approved&order=entry_num.asc`),
      sb(`event_votes?event_id=eq.${encodeURIComponent(fresh.id)}&select=entry_id`),
    ]);
    const voteCounts = {};
    for (const v of (allVotes || [])) voteCounts[v.entry_id] = (voteCounts[v.entry_id] || 0) + 1;

    const list = entries || [];
    const mode = fresh.config?.voting_mode || 'community';
    const maxVotes = Math.max(1, ...list.map((e) => voteCounts[e.id] || 0));

    const scored = list.map((e) => {
      const vCount = voteCounts[e.id] || 0;
      const jVals = e.judge_scores && typeof e.judge_scores === 'object' ? Object.values(e.judge_scores).map(Number) : [];
      const jAvg = jVals.length ? jVals.reduce((a, b) => a + b, 0) / jVals.length : 0;
      let finalScore = vCount;
      if (mode === 'judges') finalScore = jAvg;
      else if (mode === 'hybrid') finalScore = ((vCount / maxVotes) * 5) + (jAvg * 0.5);
      return { ...e, vCount, jAvg, finalScore };
    }).sort((a, b) => b.finalScore - a.finalScore || b.vCount - a.vCount);

    for (const e of scored.slice(0, 20)) {
      await patchGalleryEntryMessage(fresh, e, { voteCount: e.vCount, reveal: true, showButtons: false });
    }

    const podium = scored.slice(0, 3);
    if (podium[0] && fresh.config?.winner_role_id) {
      await discordApi(`/guilds/${fresh.guild_id}/members/${podium[0].user_id}/roles/${fresh.config.winner_role_id}`, { method: 'PUT' }).catch(() => {});
    }

    const fmtScore = (e) => mode === 'judges'
      ? `${e.jAvg.toFixed(1)}/10`
      : mode === 'hybrid'
        ? `${e.vCount}v | ${e.jAvg.toFixed(1)}/10`
        : `${e.vCount} vote${e.vCount === 1 ? '' : 's'}`;

    const medals = ['1st', '2nd', '3rd'];
    const pLines = [`## ${fresh.title} - Results`, ''];
    if (podium.length) {
      podium.forEach((e, i) => {
        pLines.push(`**${medals[i]}:** Entry #${e.entry_num} **${e.title}** by <@${e.user_id}> (${fmtScore(e)})`);
      });
      if (fresh.config?.prize) pLines.push(`\n**Prize:** ${fresh.config.prize}`);
    } else {
      pLines.push('no approved entries this time.');
    }

    const targetCh = fresh.message_channel_id || fresh.channel_id;
    const fname = `podium_${fresh.id}_${Date.now()}.gif`;
    let podBuf = null;
    if (podium.length) {
      try { podBuf = await renderPodiumGifBuffer(fresh); } catch {}
    }

    const comps = [];
    if (podium.length) {
      comps.push({ type: 10, content: `**Contest winners:** ${podium.map((p) => `<@${p.user_id}>`).join(', ')}` });
      comps.push({ type: 12, items: [{ media: { url: podBuf ? `attachment://${fname}` : posterUrl(origin, 'podium', fresh.id) } }] });
    }
    comps.push({
      type: 17,
      accent_color: parseHexColor(fresh.design?.podium?.accent, Number(fresh.color || 0xffb703)),
      components: [{ type: 10, content: pLines.join('\n') }],
    });

    const payload = { flags: V2_FLAG, components: comps, allowed_mentions: { users: podium.map((p) => p.user_id) } };
    if (podBuf) await discordSendMultipart(targetCh, payload, podBuf, fname, 'image/gif').catch(() => {});
    else await discordApi(`/channels/${targetCh}/messages`, { method: 'POST', body: payload }).catch(() => {});
  }

  let stats = {};
  if (fresh.mode === 'live') {
    const rsvps = await sb(`event_rsvps?event_id=eq.${encodeURIComponent(fresh.id)}&select=*`);
    stats = {
      going: (rsvps || []).filter((r) => r.choice === 'going'),
      maybe: (rsvps || []).filter((r) => r.choice === 'maybe'),
      waitlist: (rsvps || []).filter((r) => r.choice === 'waitlist'),
    };
  }
  await patchAllEventPosters(fresh, origin, stats);
  return { msg: `ended **${fresh.title}**.` };
}

export async function cancelEvent(guildId, evId, { deleteChannels = true, origin = '' } = {}) {
  const rows = await sb(`server_events?id=eq.${encodeURIComponent(evId)}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`);
  const ev = rows && rows[0];
  if (!ev) throw new Error('Event not found.');

  const nowIso = new Date().toISOString();
  await sb(`server_events?id=eq.${encodeURIComponent(evId)}`, { method: 'PATCH', body: { status: 'cancelled', phase: 'ended', ends_at: nowIso } });
  ev.status = 'cancelled';
  ev.phase = 'ended';
  ev.ends_at = nowIso;

  if (ev.discord_event_id) {
    await discordApi(`/guilds/${guildId}/scheduled-events/${ev.discord_event_id}`, { method: 'DELETE' }).catch(() => {});
  }

  let deletedCount = 0;
  if (deleteChannels && ev.category_id) {
    deletedCount = await deleteEventCategoryAndChannels(guildId, ev);
  }

  if (ev.message_id && origin) {
    const annCh = ev.message_channel_id || ev.channel_id;
    if (!deleteChannels || annCh !== ev.channel_id || !ev.category_id) {
      await patchEventMessageWithGif(annCh, ev.message_id, ev, origin, { includeOutside: true });
    }
    if (!deleteChannels && ev.config?.hub_msg_id && ev.channel_id && ev.channel_id !== annCh) {
      await patchEventMessageWithGif(ev.channel_id, ev.config.hub_msg_id, ev, origin, { includeOutside: false });
    }
    if (!deleteChannels && ev.config?.submit_msg_id && ev.submit_channel_id && ev.submit_channel_id !== annCh) {
      await patchEventMessageWithGif(ev.submit_channel_id, ev.config.submit_msg_id, ev, origin, { includeOutside: false });
    }
  }
  return { event: ev, deletedCount };
}

// =====================================================================
// PER-GIVEAWAY & PER-EVENT MODERATION APIs (Used by staff.html!)
// =====================================================================
export async function getGiveawayModDetails(guildId, gwId) {
  const [gRows, entries] = await Promise.all([
    sb(`giveaways?id=eq.${encodeURIComponent(gwId)}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`),
    sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(gwId)}&order=created_at.desc&limit=120`),
  ]);
  const g = gRows && gRows[0];
  if (!g) throw new Error('Giveaway not found.');
  const rules = getGiveawayRules(g);
  return {
    id: g.id,
    title: g.title,
    status: g.status,
    entries: entries || [],
    blocked_users: rules.blocked_users,
    allowed_users: rules.allowed_users,
    winners: Array.isArray(g.winners) ? g.winners : [],
  };
}

export async function moderateGiveaway({ guildId, gwId, op, userId, origin }) {
  const uid = cleanId(userId);
  if (!uid) throw new Error('Valid Discord User ID required.');
  const rows = await sb(`giveaways?id=eq.${encodeURIComponent(gwId)}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`);
  const g = rows && rows[0];
  if (!g) throw new Error('Giveaway not found.');

  const design = g.design && typeof g.design === 'object' ? JSON.parse(JSON.stringify(g.design)) : {};
  const rules = getGiveawayRules(g);
  let blocked = new Set(rules.blocked_users);
  let allowed = new Set(rules.allowed_users);
  let msg = 'Updated giveaway moderation.';

  if (op === 'kick_entry' || op === 'block_user') {
    blocked.add(uid);
    allowed.delete(uid);
    await sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(gwId)}&user_id=eq.${encodeURIComponent(uid)}`, { method: 'DELETE' }).catch(() => {});
    msg = op === 'kick_entry' ? `Disqualified & blocked <@${uid}> from this giveaway.` : `Blocked ${uid} from entering this giveaway.`;
  } else if (op === 'unblock_user') {
    blocked.delete(uid);
    msg = `Unblocked ${uid} on this giveaway.`;
  } else if (op === 'allow_user') {
    allowed.add(uid);
    blocked.delete(uid);
    msg = `Whitelisted ${uid} for this giveaway.`;
  } else if (op === 'unallow_user') {
    allowed.delete(uid);
    msg = `Removed ${uid} from giveaway whitelist.`;
  } else {
    throw new Error('Unknown moderation op.');
  }

  design.rules = { ...rules, blocked_users: [...blocked], allowed_users: [...allowed] };
  await sb(`giveaways?id=eq.${encodeURIComponent(gwId)}`, { method: 'PATCH', body: { design } });
  g.design = design;

  if (op === 'kick_entry' || op === 'block_user') {
    const entRows = await sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(gwId)}&select=user_id`);
    if (g.message_id) {
      const cur = await discordApi(`/channels/${g.channel_id}/messages/${g.message_id}`);
      const mediaRef = cur.ok ? extractExistingPosterRef(cur.data) : '';
      await discordApi(`/channels/${g.channel_id}/messages/${g.message_id}`, {
        method: 'PATCH',
        body: { flags: V2_FLAG, components: buildGiveawayCardComponents(g, origin, { entryCount: (entRows || []).length, mediaRef }), allowed_mentions: { parse: [] } },
      }).catch(() => {});
    }
  }
  return { msg, details: await getGiveawayModDetails(guildId, gwId) };
}

export async function getEventModDetails(guildId, evId) {
  const [eRows, entries, votes, rsvps, stampRows] = await Promise.all([
    sb(`server_events?id=eq.${encodeURIComponent(evId)}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`),
    sb(`event_entries?event_id=eq.${encodeURIComponent(evId)}&order=created_at.desc&limit=100`).catch(() => []),
    sb(`event_votes?event_id=eq.${encodeURIComponent(evId)}&select=entry_id`).catch(() => []),
    sb(`event_rsvps?event_id=eq.${encodeURIComponent(evId)}&order=updated_at.asc&limit=120`).catch(() => []),
    sb(`event_stamps?festival_id=eq.${encodeURIComponent(evId)}&order=updated_at.desc&limit=150`).catch(() => []),
  ]);
  const ev = eRows && eRows[0];
  if (!ev) throw new Error('Event not found.');
  const vMap = {};
  for (const v of (votes || [])) vMap[v.entry_id] = (vMap[v.entry_id] || 0) + 1;
  const rules = getEventRules(ev);
  return {
    id: ev.id,
    title: ev.title,
    mode: ev.mode,
    status: ev.status,
    phase: ev.phase,
    has_chat: Boolean(ev.category_id && ev.mode !== 'contest' && ev.submit_channel_id),
    chat_locked: rules.chat_locked,
    blocked_users: rules.blocked_users,
    allowed_users: rules.allowed_users,
    stamps_needed: Math.max(1, Number(ev.config?.stamps_needed || 3)),
    reward_summary: formatFestivalRewards(ev.config || {}).join(' + '),
    stamps: (stampRows || []).map((s) => ({
      user_id: s.user_id,
      stamps: Array.isArray(s.stamps) ? s.stamps : [],
      rewarded: Boolean(s.rewarded),
    })),
    entries: (entries || []).map((e) => ({ ...e, votes: vMap[e.id] || 0 })),
    rsvps: rsvps || [],
  };
}

export async function moderateEvent({ guildId, evId, op, userId, entryId, label, actorId, origin }) {
  const rows = await sb(`server_events?id=eq.${encodeURIComponent(evId)}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`);
  const ev = rows && rows[0];
  if (!ev) throw new Error('Event not found.');
  const cfg = { ...(ev.config || {}) };
  const rules = getEventRules(ev);
  let msg = 'Updated event moderation.';

  if (op === 'give_stamp') {
    if (ev.mode !== 'festival') throw new Error('Stamps are only for festivals.');
    if (ev.status !== 'active') throw new Error('This festival has already ended.');
    const uid = cleanId(userId);
    if (!uid) throw new Error('Valid Discord User ID required.');
    const stampLabel = String(label || entryId || 'staff stamp').trim().slice(0, 80) || 'staff stamp';
    const res = await awardFestivalStamp(evId, uid, `staff:${Date.now()}:${sid()}`, stampLabel, { allowDuplicateKey: true });
    if (!res) throw new Error('Could not award stamp.');
    const rewTxt = res.justRewarded
      ? (res.granted.length ? ` Stamp card finished, gave: ${res.granted.join(', ')}.` : ' Stamp card finished.')
      : '';
    msg = `Gave stamp "${stampLabel}" to ${uid} (${res.count}/${res.needed}).${rewTxt}`;
    return { msg, details: await getEventModDetails(guildId, evId) };
  }

  if (op === 'remove_stamp') {
    if (ev.mode !== 'festival') throw new Error('Stamps are only for festivals.');
    const uid = cleanId(userId);
    if (!uid) throw new Error('Valid Discord User ID required.');
    const res = await removeFestivalStamp(evId, uid);
    if (!res.removed) throw new Error('That member has no stamps to remove.');
    msg = `Removed stamp "${res.removed.label || 'stamp'}" from ${uid} (${res.count} left).`;
    return { msg, details: await getEventModDetails(guildId, evId) };
  }

  if (op === 'toggle_chat_lock') {
    cfg.chat_locked = !rules.chat_locked;
    await sb(`server_events?id=eq.${encodeURIComponent(evId)}`, { method: 'PATCH', body: { config: cfg } });
    ev.config = cfg;
    await syncEventChannelOverwrites(ev);
    msg = cfg.chat_locked ? 'Locked event chat channel!' : 'Unlocked event chat channel!';
    return { msg, details: await getEventModDetails(guildId, evId) };
  }

  if (['block_user', 'unblock_user', 'allow_user', 'unallow_user'].includes(op)) {
    const uid = cleanId(userId);
    if (!uid) throw new Error('Valid Discord User ID required.');
    const blocked = new Set(rules.blocked_users);
    const allowed = new Set(rules.allowed_users);
    if (op === 'block_user') {
      blocked.add(uid); allowed.delete(uid);
      await sb(`event_rsvps?event_id=eq.${encodeURIComponent(evId)}&user_id=eq.${encodeURIComponent(uid)}`, { method: 'DELETE' }).catch(() => {});
      msg = `Blocked ${uid} from this event & synced Discord channel permissions!`;
    } else if (op === 'unblock_user') {
      blocked.delete(uid);
      msg = `Unblocked ${uid} from this event & synced Discord channel permissions!`;
    } else if (op === 'allow_user') {
      allowed.add(uid); blocked.delete(uid);
      msg = `Whitelisted ${uid} on this event & granted channel access!`;
    } else if (op === 'unallow_user') {
      allowed.delete(uid);
      msg = `Removed ${uid} from event whitelist & synced permissions.`;
    }
    cfg.blocked_users = [...blocked];
    cfg.allowed_users = [...allowed];
    await sb(`server_events?id=eq.${encodeURIComponent(evId)}`, { method: 'PATCH', body: { config: cfg } });
    ev.config = cfg;
    await syncEventChannelOverwrites(ev);
    return { msg, details: await getEventModDetails(guildId, evId) };
  }

  if (op === 'kick_rsvp') {
    const uid = cleanId(userId);
    if (!uid) throw new Error('Missing userId.');
    await sb(`event_rsvps?event_id=eq.${encodeURIComponent(evId)}&user_id=eq.${encodeURIComponent(uid)}`, { method: 'DELETE' });
    const rsvps = await sb(`event_rsvps?event_id=eq.${encodeURIComponent(evId)}&order=updated_at.asc`);
    const going = (rsvps || []).filter((r) => r.choice === 'going');
    const wait = (rsvps || []).filter((r) => r.choice === 'waitlist');
    const cap = Number(cfg.max_seats || 0);
    if (cap > 0 && going.length < cap && wait[0]) {
      await sb(`event_rsvps?event_id=eq.${encodeURIComponent(evId)}&user_id=eq.${encodeURIComponent(wait[0].user_id)}`, { method: 'PATCH', body: { choice: 'going' } });
      wait[0].choice = 'going';
    }
    const freshR = await sb(`event_rsvps?event_id=eq.${encodeURIComponent(evId)}&select=*`);
    const stats = {
      going: (freshR || []).filter((r) => r.choice === 'going'),
      maybe: (freshR || []).filter((r) => r.choice === 'maybe'),
      waitlist: (freshR || []).filter((r) => r.choice === 'waitlist'),
    };
    const annCh = ev.message_channel_id || ev.channel_id;
    if (ev.message_id && annCh) {
      const cur = await discordApi(`/channels/${annCh}/messages/${ev.message_id}`);
      const mediaRef = cur.ok ? extractExistingPosterRef(cur.data) : '';
      await discordApi(`/channels/${annCh}/messages/${ev.message_id}`, {
        method: 'PATCH',
        body: { flags: V2_FLAG, components: buildEventCardComponents(ev, origin, { stats, mediaRef }), allowed_mentions: { parse: [] } },
      }).catch(() => {});
    }
    msg = `Removed ${uid} from RSVP list.`;
    return { msg, details: await getEventModDetails(guildId, evId) };
  }

  if (op === 'delete_entry' || op === 'reject_entry' || op === 'approve_entry') {
    const eid = String(entryId || '').trim();
    const eRows = await sb(`event_entries?id=eq.${encodeURIComponent(eid)}&event_id=eq.${encodeURIComponent(evId)}&select=*`);
    const entry = eRows && eRows[0];
    if (!entry) throw new Error('Entry not found.');

    if (op === 'reject_entry') {
      await sb(`event_entries?id=eq.${encodeURIComponent(eid)}`, { method: 'PATCH', body: { status: 'rejected', reviewed_by: actorId } });
      if (entry.review_channel_id && entry.review_msg_id) {
        await discordApi(`/channels/${entry.review_channel_id}/messages/${entry.review_msg_id}`, {
          method: 'PATCH',
          body: { flags: V2_FLAG, components: [{ type: 10, content: `rejected entry **${entry.title}** by <@${entry.user_id}> (via Staff Panel)` }], allowed_mentions: { parse: [] } },
        }).catch(() => {});
      }
      msg = `Rejected entry "${entry.title}".`;
    } else if (op === 'delete_entry') {
      if (entry.gallery_msg_id && ev.channel_id) {
        await discordApi(`/channels/${ev.channel_id}/messages/${entry.gallery_msg_id}`, { method: 'DELETE' }).catch(() => {});
      }
      await sb(`event_entries?id=eq.${encodeURIComponent(eid)}`, { method: 'DELETE' });
      msg = `Disqualified & deleted entry "${entry.title}" (and its votes).`;
    } else if (op === 'approve_entry') {
      if (entry.status !== 'pending') throw new Error(`Entry is already ${entry.status}.`);
      const revMsg = await discordApi(`/channels/${entry.review_channel_id}/messages/${entry.review_msg_id}`);
      const imgUrl = revMsg.ok ? extractMediaUrl(revMsg.data) : '';
      if (!imgUrl) throw new Error('Could not read uploaded artwork from staff-review message.');
      const imgRes = await fetch(imgUrl, { signal: AbortSignal.timeout(6500) });
      if (!imgRes.ok) throw new Error('Could not download artwork.');
      const buf = Buffer.from(await imgRes.arrayBuffer());
      const mime = (imgRes.headers.get('content-type') || 'image/jpeg').split(';')[0];
      const filename = entry.filename || `entry_${entry.id}.${extFromMime(mime)}`;
      const appRows = await sb(`event_entries?event_id=eq.${encodeURIComponent(ev.id)}&status=eq.approved&select=entry_num`);
      const nextNum = (appRows || []).reduce((m, r) => Math.max(m, Number(r.entry_num || 0)), 0) + 1;
      entry.entry_num = nextNum; entry.status = 'approved'; entry.filename = filename;
      const posted = await discordSendMultipart(ev.channel_id, {
        flags: V2_FLAG,
        allowed_mentions: { parse: [] },
        components: buildEntryCardComponents(ev, entry, { voteCount: 0 }),
      }, buf, filename, mime);
      if (!posted.ok) throw new Error(`Discord rejected gallery post (HTTP ${posted.status}).`);
      await sb(`event_entries?id=eq.${encodeURIComponent(eid)}`, {
        method: 'PATCH',
        body: { status: 'approved', entry_num: nextNum, filename, gallery_msg_id: posted.data?.id || null, reviewed_by: actorId },
      });
      if (entry.review_channel_id && entry.review_msg_id) {
        await discordApi(`/channels/${entry.review_channel_id}/messages/${entry.review_msg_id}`, {
          method: 'PATCH',
          body: { flags: V2_FLAG, components: [{ type: 10, content: `approved **${entry.title}** by <@${entry.user_id}> -> posted as **Entry #${nextNum}** (via Staff Panel)` }], allowed_mentions: { parse: [] } },
        }).catch(() => {});
      }
      msg = `Approved "${entry.title}" -> posted as Entry #${nextNum}!`;
    }
    return { msg, details: await getEventModDetails(guildId, evId) };
  }

  throw new Error('Unknown event moderation op.');
}

// =====================================================================
// STORAGE AUDIT, RECORD DELETION & AUTOMATIC CLEANUP
// =====================================================================
export async function deleteCommunityRecord(guildId, kind, id) {
  const safeId = String(id || '').trim();
  if (!safeId) throw new Error('Missing id.');
  if (kind === 'giveaway') {
    const rows = await sb(`giveaways?id=eq.${encodeURIComponent(safeId)}&guild_id=eq.${encodeURIComponent(guildId)}&select=id,status,design`);
    const g = rows && rows[0];
    if (!g) throw new Error('Giveaway not found.');
    if (g.status === 'active') throw new Error('End or cancel the giveaway before deleting it.');
    await sb(`giveaways?id=eq.${encodeURIComponent(safeId)}`, { method: 'DELETE' });
    await safeDeleteUnusedMedia([g.design?.media_id, g.design?.winner?.media_id]);
    return { msg: `Deleted giveaway record (${safeId}) and freed its media.` };
  }
  if (kind === 'event') {
    const rows = await sb(`server_events?id=eq.${encodeURIComponent(safeId)}&guild_id=eq.${encodeURIComponent(guildId)}&select=id,status,design`);
    const ev = rows && rows[0];
    if (!ev) throw new Error('Event not found.');
    if (ev.status === 'active') throw new Error('End or cancel the event before deleting it.');
    await sb(`server_events?id=eq.${encodeURIComponent(safeId)}`, { method: 'DELETE' });
    await safeDeleteUnusedMedia([ev.design?.media_id, ev.design?.podium?.media_id]);
    return { msg: `Deleted event record (${safeId}) and freed its media.` };
  }
  if (kind === 'reminder') {
    await sb(`mod_reminders?id=eq.${encodeURIComponent(safeId)}&guild_id=eq.${encodeURIComponent(guildId)}`, { method: 'DELETE' });
    return { msg: `Deleted reminder (${safeId}).` };
  }
  throw new Error('Unknown record kind.');
}

export async function purgeOldCommunityStorage({ maxAgeDays = 7, purgeFinishedLogs = false } = {}) {
  const report = { mediaDeleted: 0, draftsDeleted: 0, remindersDeleted: 0, logsDeleted: 0 };
  const now = Date.now();
  const dayMs = 86400e3;
  const mediaCutoffMs = now - Math.max(0, maxAgeDays) * dayMs;
  const draftCutoffIso = new Date(now - dayMs).toISOString();
  const remCutoffIso = new Date(now - 14 * dayMs).toISOString();

  try {
    const [d1, d2] = await Promise.all([
      sb(`giveaway_drafts?updated_at=lt.${encodeURIComponent(draftCutoffIso)}`, { method: 'DELETE', prefer: 'return=representation' }).catch(() => []),
      sb(`event_drafts?updated_at=lt.${encodeURIComponent(draftCutoffIso)}`, { method: 'DELETE', prefer: 'return=representation' }).catch(() => []),
    ]);
    report.draftsDeleted = (d1?.length || 0) + (d2?.length || 0);

    const remQuery = purgeFinishedLogs
      ? 'mod_reminders?status=in.(done,cancelled,sent)'
      : `mod_reminders?status=in.(done,cancelled,sent)&created_at=lt.${encodeURIComponent(remCutoffIso)}`;
    const rd = await sb(remQuery, { method: 'DELETE', prefer: 'return=representation' }).catch(() => []);
    report.remindersDeleted = rd?.length || 0;

    if (purgeFinishedLogs) {
      const [gd, ed] = await Promise.all([
        sb('giveaways?status=in.(ended,cancelled)', { method: 'DELETE', prefer: 'return=representation' }).catch(() => []),
        sb('server_events?status=in.(ended,cancelled)', { method: 'DELETE', prefer: 'return=representation' }).catch(() => []),
      ]);
      report.logsDeleted = (gd?.length || 0) + (ed?.length || 0);
    }

    const [activeGws, activeEvs, pendRems, allMedia] = await Promise.all([
      sb('giveaways?status=eq.active&select=design').catch(() => []),
      sb('server_events?status=eq.active&select=design').catch(() => []),
      sb('mod_reminders?status=eq.pending&select=image_url').catch(() => []),
      sb('community_media?select=id,created_at&limit=300').catch(() => []),
    ]);
    const protectedIds = new Set();
    for (const g of (activeGws || [])) {
      if (g.design?.media_id) protectedIds.add(g.design.media_id);
      if (g.design?.winner?.media_id) protectedIds.add(g.design.winner.media_id);
    }
    for (const e of (activeEvs || [])) {
      if (e.design?.media_id) protectedIds.add(e.design.media_id);
      if (e.design?.podium?.media_id) protectedIds.add(e.design.podium.media_id);
    }
    for (const r of (pendRems || [])) {
      const m = String(r.image_url || '').match(/[?&]id=([a-z0-9_-]+)/i);
      if (m) protectedIds.add(m[1]);
    }

    for (const m of (allMedia || [])) {
      if (protectedIds.has(m.id)) continue;
      const createdMs = m.created_at ? new Date(m.created_at).getTime() : 0;
      if (purgeFinishedLogs || createdMs <= mediaCutoffMs) {
        await sb(`community_media?id=eq.${encodeURIComponent(m.id)}`, { method: 'DELETE' }).catch(() => {});
        report.mediaDeleted++;
      }
    }
  } catch {}
  return report;
}

// =====================================================================
// REMINDERS LIFECYCLE
// =====================================================================
export async function fireReminderNow(r) {
  const locked = await sb(`mod_reminders?id=eq.${encodeURIComponent(r.id)}&status=eq.pending`, {
    method: 'PATCH',
    prefer: 'return=representation',
    body: { status: 'sent' },
  });
  if (!locked || !locked.length) return false;

  const kids = [];
  const bodyTxt = `${r.title ? `### ${r.title}\n` : ''}${r.message}\n\n-# set by <@${r.creator_id}> | id: \`${r.id}\``;
  kids.push({ type: 10, content: bodyTxt.slice(0, 3500) });
  if (validUrl(r.image_url)) kids.push({ type: 12, items: [{ media: { url: r.image_url } }] });

  const comps = [];
  if (r.ping_role_id) comps.push({ type: 10, content: `<@&${r.ping_role_id}>` });
  comps.push({ type: 17, accent_color: 0x38bdf8, components: kids });
  comps.push({
    type: 1,
    components: [
      { type: 2, style: 3, label: 'Done', custom_id: `rmd:${r.id}:done` },
      { type: 2, style: 2, label: 'Snooze 1d', custom_id: `rmd:${r.id}:snooze` },
    ],
  });

  const posted = await discordApi(`/channels/${r.channel_id}/messages`, {
    method: 'POST',
    body: {
      flags: V2_FLAG,
      components: comps,
      allowed_mentions: r.ping_role_id ? { roles: [r.ping_role_id] } : { parse: [] },
    },
  });
  if (posted.ok && posted.data?.id) {
    await sb(`mod_reminders?id=eq.${encodeURIComponent(r.id)}`, { method: 'PATCH', body: { sent_message_id: posted.data.id } }).catch(() => {});
  }
  return posted.ok;
}

export async function createReminderFromStudio({ guildId, creatorId, payload }) {
  const chId = cleanId(payload.channel_id);
  if (!chId) throw new Error('Pick a channel first.');
  const fireMs = parseWhenMs(payload.fire_at || payload.when);
  if (!fireMs || fireMs < Date.now() + 30_000) throw new Error('Pick a date/time in the future.');
  const msg = String(payload.message || '').trim().slice(0, 3000);
  if (!msg) throw new Error('Reminder message is required.');

  const rem = {
    id: sid(),
    guild_id: guildId,
    channel_id: chId,
    creator_id: creatorId,
    title: String(payload.title || '').trim().slice(0, 120),
    message: msg,
    ping_role_id: cleanId(payload.ping_role_id) || null,
    image_url: validUrl(payload.image_url) ? payload.image_url.trim() : null,
    fire_at: new Date(fireMs).toISOString(),
    status: 'pending',
  };
  await sb('mod_reminders', { method: 'POST', body: rem });
  return rem;
}

export async function updateReminderFromStudio({ guildId, id, payload }) {
  const rows = await sb(`mod_reminders?id=eq.${encodeURIComponent(id)}&guild_id=eq.${encodeURIComponent(guildId)}&status=eq.pending&select=*`);
  const r = rows && rows[0];
  if (!r) throw new Error('Pending reminder not found.');
  const patch = {};
  if (payload.channel_id && cleanId(payload.channel_id)) patch.channel_id = cleanId(payload.channel_id);
  if (payload.title !== undefined) patch.title = String(payload.title || '').trim().slice(0, 120);
  if (payload.message !== undefined && String(payload.message).trim()) patch.message = String(payload.message).trim().slice(0, 3000);
  if (payload.ping_role_id !== undefined) patch.ping_role_id = cleanId(payload.ping_role_id) || null;
  if (payload.image_url !== undefined) patch.image_url = validUrl(payload.image_url) ? payload.image_url.trim() : null;
  if (payload.fire_at || payload.when) {
    const ms = parseWhenMs(payload.fire_at || payload.when);
    if (!ms || ms < Date.now() + 30_000) throw new Error('Pick a valid future date/time.');
    patch.fire_at = new Date(ms).toISOString();
  }
  await sb(`mod_reminders?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: patch });
  return { ...r, ...patch };
}

// =====================================================================
// BACKGROUND TICK (Called by existing 5-min ?spawn= cron)
// =====================================================================
export async function runCommunityTick(origin) {
  const nowIso = new Date().toISOString();
  const report = { giveawaysEnded: 0, eventsUpdated: 0, remindersSent: 0, cleaned: null };

  try {
    const dueGw = await sb(`giveaways?status=eq.active&ends_at=lte.${encodeURIComponent(nowIso)}&select=*&limit=5`);
    for (const g of (dueGw || [])) {
      const res = await finishGiveaway(g, origin);
      if (res) report.giveawaysEnded++;
    }
  } catch {}

  try {
    const activeEvs = await sb('server_events?status=eq.active&select=*&limit=15');
    const nowMs = Date.now();
    for (const ev of (activeEvs || [])) {
      if (ev.mode === 'contest') {
        if (ev.phase === 'submissions' && ev.sub_ends_at && new Date(ev.sub_ends_at).getTime() <= nowMs) {
          await advanceEventPhase(ev, origin);
          report.eventsUpdated++;
        } else if (ev.phase === 'voting' && ev.ends_at && new Date(ev.ends_at).getTime() <= nowMs) {
          await advanceEventPhase(ev, origin);
          report.eventsUpdated++;
        }
      } else if (ev.mode === 'festival') {
        if (ev.ends_at && new Date(ev.ends_at).getTime() <= nowMs) {
          await advanceEventPhase(ev, origin);
          report.eventsUpdated++;
        }
      } else if (ev.mode === 'live' && ev.starts_at) {
        const startMs = new Date(ev.starts_at).getTime();
        const endMs = ev.ends_at ? new Date(ev.ends_at).getTime() : startMs + 2 * 3600e3;
        if (!ev.reminded_1h && startMs - nowMs <= 3600e3 && startMs - nowMs > 5 * 60e3) {
          const rsvps = await sb(`event_rsvps?event_id=eq.${encodeURIComponent(ev.id)}&choice=in.(going,maybe)&select=user_id`);
          const pingIds = (rsvps || []).map((r) => r.user_id);
          await sb(`server_events?id=eq.${encodeURIComponent(ev.id)}`, { method: 'PATCH', body: { reminded_1h: true } });
          await discordApi(`/channels/${ev.thread_id || ev.submit_channel_id || ev.channel_id}/messages`, {
            method: 'POST',
            body: {
              flags: V2_FLAG,
              components: [{ type: 10, content: `heads up! **${ev.title}** starts <t:${Math.floor(startMs / 1000)}:R>${pingIds.length ? `\n${pingIds.map((u) => `<@${u}>`).join(' ')}` : ''}` }],
              allowed_mentions: { users: pingIds },
            },
          }).catch(() => {});
          report.eventsUpdated++;
        } else if (!ev.reminded_start && nowMs >= startMs) {
          const rsvps = await sb(`event_rsvps?event_id=eq.${encodeURIComponent(ev.id)}&choice=eq.going&select=user_id`);
          const pingIds = (rsvps || []).map((r) => r.user_id);
          await sb(`server_events?id=eq.${encodeURIComponent(ev.id)}`, { method: 'PATCH', body: { reminded_start: true } });
          await discordApi(`/channels/${ev.thread_id || ev.submit_channel_id || ev.channel_id}/messages`, {
            method: 'POST',
            body: {
              flags: V2_FLAG,
              components: [{ type: 10, content: `**${ev.title}** is starting now!${ev.config?.location ? ` (${ev.config.location})` : ''}${pingIds.length ? `\n${pingIds.map((u) => `<@${u}>`).join(' ')}` : ''}` }],
              allowed_mentions: { users: pingIds },
            },
          }).catch(() => {});
          report.eventsUpdated++;
        }
        if (nowMs >= endMs) {
          await advanceEventPhase(ev, origin);
          report.eventsUpdated++;
        }
      }
    }
  } catch {}

  try {
    const dueRems = await sb(`mod_reminders?status=eq.pending&fire_at=lte.${encodeURIComponent(nowIso)}&select=*&limit=8`);
    for (const r of (dueRems || [])) {
      const sent = await fireReminderNow(r);
      if (sent) report.remindersSent++;
    }
  } catch {}

  if (new Date().getUTCMinutes() < 6) {
    report.cleaned = await purgeOldCommunityStorage({ maxAgeDays: 7, purgeFinishedLogs: false }).catch(() => null);
  }

  return report;
}

// =====================================================================
// MAIN DISCORD INTERACTION HANDLER
// =====================================================================
export async function handleCommunityInteraction(ix, origin) {
  const dUser = ix.member?.user || ix.user;
  const uid = dUser.id;
  const uname = dUser.global_name || dUser.username || 'member';
  const guildId = ix.guild_id || '';
  const memberRoles = Array.isArray(ix.member?.roles) ? ix.member.roles : [];

  // ======================== SLASH COMMANDS ========================
  if (ix.type === 2) {
    const cmd = ix.data.name;
    const { sub, opts } = getSub(ix);

    if (cmd === 'giveaway') {
      if (!isStaff(ix)) return textReply('mods and admins only.');
      if (sub === 'studio' || sub === 'create') return studioLinkReply('giveaways', 'Giveaway Studio');
      if (sub === 'list') {
        const rows = await sb(`giveaways?guild_id=eq.${encodeURIComponent(guildId)}&order=created_at.desc&limit=10`);
        if (!rows || !rows.length) return textReply('no giveaways yet. Open the Giveaway Studio on the staff site to launch one!');
        const ids = rows.map((r) => r.id);
        const allEnt = await sb(`giveaway_entries?giveaway_id=in.(${ids.map(encodeURIComponent).join(',')})&select=giveaway_id`);
        const counts = {};
        for (const e of (allEnt || [])) counts[e.giveaway_id] = (counts[e.giveaway_id] || 0) + 1;
        const lines = rows.map((g) => {
          const u = Math.floor(new Date(g.ends_at).getTime() / 1000);
          return `\`${g.id}\` **${g.title}** (${g.status}) | ${counts[g.id] || 0} entered | ${g.status === 'active' ? `ends <t:${u}:R>` : `ended <t:${u}:R>`}`;
        });
        return textReply(`### Giveaways\n${lines.join('\n')}`);
      }
      if (sub === 'end') {
        const rows = await sb(`giveaways?id=eq.${encodeURIComponent(opts.id.trim())}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`);
        const g = rows && rows[0];
        if (!g) return textReply('giveaway not found.');
        if (g.status !== 'active') return textReply(`that giveaway is already ${g.status}.`);
        await finishGiveaway(g, origin);
        return textReply(`ended **${g.title}** and posted the Winner Celebration Card!`);
      }
      if (sub === 'reroll') {
        try {
          const res = await rerollGiveaway(guildId, opts.id.trim(), opts.count || 1, origin);
          return textReply(`rerolled: ${res.winners.map((w) => `<@${w}>`).join(', ')}`);
        } catch (err) { return textReply(err.message); }
      }
      if (sub === 'cancel') {
        try {
          const g = await cancelGiveaway(guildId, opts.id.trim(), origin);
          return textReply(`cancelled **${g.title}**.`);
        } catch (err) { return textReply(err.message); }
      }
    }

    if (cmd === 'event') {
      if (!isStaff(ix)) return textReply('mods and admins only.');
      if (sub === 'studio' || sub === 'create') return studioLinkReply('events', 'Event Studio');
      if (sub === 'list') {
        const rows = await sb(`server_events?guild_id=eq.${encodeURIComponent(guildId)}&status=eq.active&order=created_at.desc&limit=12`);
        if (!rows || !rows.length) return textReply('no active events right now.');
        const lines = rows.map((e) => {
          const t = e.mode === 'live' && e.starts_at
            ? `starts <t:${Math.floor(new Date(e.starts_at).getTime() / 1000)}:R>`
            : e.ends_at ? `ends <t:${Math.floor(new Date(e.ends_at).getTime() / 1000)}:R>` : '';
          return `\`${e.id}\` **${e.title}** (${e.mode} - ${e.phase}) in <#${e.message_channel_id || e.channel_id}> ${t}`;
        });
        return textReply(`### Active events\n${lines.join('\n')}`);
      }
      if (sub === 'advance') {
        const rows = await sb(`server_events?id=eq.${encodeURIComponent(opts.id.trim())}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`);
        const ev = rows && rows[0];
        if (!ev) return textReply('event not found.');
        const res = await advanceEventPhase(ev, origin);
        return textReply(res.msg);
      }
      if (sub === 'stamp') {
        const targetId = cleanId(opts.member);
        if (!targetId) return textReply('pick a member first.');
        let fest = null;
        if (opts.id && String(opts.id).trim()) {
          const rows = await sb(`server_events?id=eq.${encodeURIComponent(String(opts.id).trim())}&guild_id=eq.${encodeURIComponent(guildId)}&mode=eq.festival&select=*`);
          fest = rows && rows[0];
        } else {
          const rows = await sb(`server_events?guild_id=eq.${encodeURIComponent(guildId)}&mode=eq.festival&status=eq.active&order=created_at.desc&limit=1&select=*`);
          fest = rows && rows[0];
        }
        if (!fest) return textReply('no active festival found. pass the festival id if needed.');
        const act = opts.action === 'remove' ? 'remove' : 'give';
        if (act === 'remove') {
          const rem = await removeFestivalStamp(fest.id, targetId);
          if (!rem.removed) return textReply(`<@${targetId}> has no stamps on **${flatLine(fest.title)}**.`);
          return textReply(`removed stamp "${rem.removed.label || 'stamp'}" from <@${targetId}> (${rem.count} left).`);
        }
        const reason = String(opts.reason || 'staff stamp').trim().slice(0, 80) || 'staff stamp';
        const res = await awardFestivalStamp(fest.id, targetId, `staff:${Date.now()}:${sid()}`, reason, { allowDuplicateKey: true });
        if (!res) return textReply('could not give stamp (make sure the festival is still active).');
        const rewTxt = res.justRewarded
          ? (res.granted.length ? `\nstamp card complete, gave: ${res.granted.join(', ')}` : '\nstamp card complete.')
          : '';
        return textReply(`gave <@${targetId}> a stamp for **${reason}** (${res.count}/${res.needed} on ${flatLine(fest.title)}).${rewTxt}`);
      }
      if (sub === 'cancel') {
        try {
          const del = opts.delete_channels !== false;
          const res = await cancelEvent(guildId, opts.id.trim(), { deleteChannels: del, origin });
          return textReply(`cancelled **${flatLine(res.event.title)}**${res.deletedCount ? ` and deleted ${res.deletedCount} channel(s)/category` : ''}.`);
        } catch (err) { return textReply(err.message); }
      }
    }

    if (cmd === 'remind') {
      if (!isStaff(ix)) return textReply('mods and admins only.');
      if (sub === 'studio' || sub === 'add') return studioLinkReply('reminders', 'Reminders Studio');
      if (sub === 'list') {
        const rows = await sb(`mod_reminders?guild_id=eq.${encodeURIComponent(guildId)}&status=eq.pending&order=fire_at.asc&limit=15`);
        if (!rows || !rows.length) return textReply('no pending reminders.');
        const lines = rows.map((r) => {
          const u = Math.floor(new Date(r.fire_at).getTime() / 1000);
          return `\`${r.id}\` <t:${u}:R> (<t:${u}:f>) in <#${r.channel_id}> - **${r.title || r.message.slice(0, 40)}**`;
        });
        return textReply(`### Scheduled reminders\n${lines.join('\n')}`);
      }
      if (sub === 'cancel') {
        const locked = await sb(`mod_reminders?id=eq.${encodeURIComponent(opts.id.trim())}&guild_id=eq.${encodeURIComponent(guildId)}&status=eq.pending`, {
          method: 'PATCH',
          prefer: 'return=representation',
          body: { status: 'cancelled' },
        });
        if (!locked || !locked.length) return textReply('pending reminder not found.');
        return textReply(`deleted reminder \`${opts.id.trim()}\`.`);
      }
    }
  }

  // ======================== BUTTONS ========================
  if (ix.type === 3) {
    const parts = String(ix.data.custom_id || '').split(':');
    const p = parts[0];

    if (p === 'gwe') {
      const gwId = parts[1];
      const rows = await sb(`giveaways?id=eq.${encodeURIComponent(gwId)}&select=*`);
      const g = rows && rows[0];
      if (!g || g.status !== 'active') return textReply('that giveaway already ended.');
      if (new Date(g.ends_at).getTime() <= Date.now()) {
        await finishGiveaway(g, origin);
        return textReply('that giveaway just ended!');
      }

      const existing = await sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(gwId)}&user_id=eq.${encodeURIComponent(uid)}&select=user_id`);
      let replyTxt = '';
      if (existing && existing.length) {
        await sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(gwId)}&user_id=eq.${encodeURIComponent(uid)}`, { method: 'DELETE' });
        replyTxt = 'removed your entry from this giveaway.';
      } else {
        const rules = getGiveawayRules(g);
        const elig = await checkCommunityEligibility({ ix, scope: 'giveaways', uid, memberRoles, rules, excludeStaff: Boolean(g.exclude_staff) });
        if (!elig.ok) return textReply(elig.reason);

        let weight = 1;
        for (const [rid, mult] of Object.entries(g.bonus_roles || {})) {
          if (memberRoles.includes(rid)) weight = Math.max(weight, Number(mult || 1));
        }

        await sb('giveaway_entries', {
          method: 'POST',
          prefer: 'resolution=merge-duplicates',
          body: { giveaway_id: gwId, user_id: uid, username: uname, weight },
        });
        const st = g.festival_id ? await awardFestivalStamp(g.festival_id, uid, `gw:${g.id}`, g.title) : null;
        replyTxt = `you're in!${weight > 1 ? ` (${weight}x bonus odds)` : ''}${st ? `\n+1 festival stamp (${st.count}/${st.needed})${st.justRewarded ? ' - stamp card complete!' : ''}` : ''}`;
      }

      const allEnt = await sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(gwId)}&select=user_id`);
      const count = (allEnt || []).length;
      if (g.message_id) {
        const mediaRef = extractExistingPosterRef(ix.message);
        await discordApi(`/channels/${g.channel_id}/messages/${g.message_id}`, {
          method: 'PATCH',
          body: { flags: V2_FLAG, components: buildGiveawayCardComponents(g, origin, { entryCount: count, mediaRef }), allowed_mentions: { parse: [] } },
        }).catch(() => {});
      }
      return textReply(replyTxt);
    }

    if (p === 'gwp') {
      const [, gwId, pgStr] = parts;
      const page = Math.max(0, Number(pgStr || 0));
      const [gRows, entRows] = await Promise.all([
        sb(`giveaways?id=eq.${encodeURIComponent(gwId)}&select=title`),
        sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(gwId)}&select=user_id,weight&order=created_at.asc`),
      ]);
      const g = gRows && gRows[0];
      if (!g) return textReply('giveaway not found.');
      const list = entRows || [];
      if (!list.length) return textReply('nobody has entered yet.');
      const perPage = 10;
      const maxP = Math.max(0, Math.ceil(list.length / perPage) - 1);
      const curP = Math.min(page, maxP);
      const slice = list.slice(curP * perPage, curP * perPage + perPage);
      const lines = slice.map((r, i) => `${curP * perPage + i + 1}. <@${r.user_id}>${Number(r.weight || 1) > 1 ? ` (${r.weight}x)` : ''}`);
      const comps = [{ type: 10, content: `### Participants (${list.length})\n${lines.join('\n')}` }];
      if (maxP > 0) {
        comps.push({
          type: 1,
          components: [
            { type: 2, style: 2, label: 'Prev', custom_id: `gwp:${gwId}:${Math.max(0, curP - 1)}`, disabled: curP <= 0 },
            { type: 2, style: 2, label: `${curP + 1}/${maxP + 1}`, custom_id: `gwp:${gwId}:${curP}:x`, disabled: true },
            { type: 2, style: 2, label: 'Next', custom_id: `gwp:${gwId}:${Math.min(maxP, curP + 1)}`, disabled: curP >= maxP },
          ],
        });
      }
      const isEphMsg = ((ix.message?.flags || 0) & 64) !== 0;
      return isEphMsg
        ? v2Update(comps, { allowedMentions: { parse: [] } })
        : v2Reply(comps, { ephemeral: true, allowedMentions: { parse: [] } });
    }

    if (p === 'gwrr') {
      if (!isStaff(ix)) return textReply('mods and admins only.');
      const gwId = parts[1];
      try {
        const res = await rerollGiveaway(guildId, gwId, 1, origin);
        return textReply(`rerolled! new winner: ${res.winners.map((w) => `<@${w}>`).join(', ')}`);
      } catch (err) { return textReply(err.message); }
    }

    if (p === 'gwpd') {
      if (!isStaff(ix)) return textReply('mods and admins only.');
      const gwId = parts[1];
      try {
        const g = await markGiveawayPaid(guildId, gwId, uid, origin, ix.message);
        const entRows = await sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(gwId)}&select=user_id`);
        const mediaRef = extractExistingPosterRef(ix.message);
        return v2Update(buildGiveawayCardComponents(g, origin, { entryCount: (entRows || []).length, mediaRef }), { allowedMentions: { parse: [] } });
      } catch (err) { return textReply(err.message); }
    }

    if (p === 'evb') {
      const [, targetId, act] = parts;
      if (act === 'submit_entry') {
        const eRows = await sb(`server_events?id=eq.${encodeURIComponent(targetId)}&select=*`);
        const ev = eRows && eRows[0];
        if (!ev || ev.mode !== 'contest' || ev.status !== 'active' || ev.phase !== 'submissions') return textReply('submissions are closed for this contest.');
        const cfg = ev.config || {};
        const rules = getEventRules(ev);
        const elig = await checkCommunityEligibility({
          ix, scope: 'events', uid, memberRoles, rules,
          excludeStaff: Boolean(cfg.exclude_staff),
          extraStaffIds: rules.extra_staff_role_ids,
        });
        if (!elig.ok) return textReply(elig.reason);

        const existing = await sb(`event_entries?event_id=eq.${encodeURIComponent(targetId)}&user_id=eq.${encodeURIComponent(uid)}&status=neq.rejected&select=id`);
        if ((existing || []).length >= Number(cfg.max_entries || 1)) return textReply('you already submitted an entry for this contest.');
        return showModal(`evsub:${targetId}`, 'Submit contest entry', [
          { id: 'title', label: 'Entry title', placeholder: 'Give your entry a title', max: 100 },
          { id: 'caption', label: 'Caption (optional)', long: true, required: false, placeholder: 'Add a short caption', max: 500 },
          { id: 'entry_file', label: 'Artwork upload', description: 'Choose an image from your gallery.', kind: 'upload', required: true },
        ]);
      }
    }

    if (p === 'evrev') {
      const [, entryId, decision] = parts;
      const preRows = await sb(`event_entries?id=eq.${encodeURIComponent(entryId)}&select=event_id`);
      const preEvId = preRows && preRows[0]?.event_id;
      const evRowsPre = preEvId ? await sb(`server_events?id=eq.${encodeURIComponent(preEvId)}&select=*`) : [];
      const ev = evRowsPre && evRowsPre[0];
      const commCfg = await getCommunitySettings();
      const extraStaff = [...commCfg.extra_staff_role_ids, ...getEventRules(ev).extra_staff_role_ids];
      if (!isStaff(ix, extraStaff)) return textReply('mods and admins only.');

      if (decision === 'reject') {
        const locked = await sb(`event_entries?id=eq.${encodeURIComponent(entryId)}&status=eq.pending`, {
          method: 'PATCH',
          prefer: 'return=representation',
          body: { status: 'rejected', reviewed_by: uid },
        });
        const entry = locked && locked[0];
        if (!entry) return textReply('already reviewed.');
        return v2Update([{ type: 10, content: `rejected entry **${entry.title}** by <@${entry.user_id}> (by <@${uid}>)` }], { allowedMentions: { parse: [] } });
      }

      const locked = await sb(`event_entries?id=eq.${encodeURIComponent(entryId)}&status=eq.pending`, {
        method: 'PATCH',
        prefer: 'return=representation',
        body: { status: 'processing', reviewed_by: uid },
      });
      const entry = locked && locked[0];
      if (!entry) return textReply('already reviewed or being processed.');

      try {
        if (!ev) throw new Error('parent contest not found.');
        const revMsg = await discordApi(`/channels/${entry.review_channel_id}/messages/${entry.review_msg_id}`);
        const imgUrl = revMsg.ok ? extractMediaUrl(revMsg.data) : '';
        if (!imgUrl) throw new Error('could not read the uploaded image from this review message.');

        const imgRes = await fetch(imgUrl, { signal: AbortSignal.timeout(6500) });
        if (!imgRes.ok) throw new Error('could not download the image to move it to the gallery.');
        const buf = Buffer.from(await imgRes.arrayBuffer());
        const mime = (imgRes.headers.get('content-type') || 'image/jpeg').split(';')[0];
        const filename = entry.filename || `entry_${entry.id}.${extFromMime(mime)}`;

        const appRows = await sb(`event_entries?event_id=eq.${encodeURIComponent(ev.id)}&status=eq.approved&select=entry_num`);
        const nextNum = (appRows || []).reduce((m, r) => Math.max(m, Number(r.entry_num || 0)), 0) + 1;
        entry.entry_num = nextNum;
        entry.status = 'approved';
        entry.filename = filename;

        const posted = await discordSendMultipart(ev.channel_id, {
          flags: V2_FLAG,
          allowed_mentions: { parse: [] },
          components: buildEntryCardComponents(ev, entry, { voteCount: 0 }),
        }, buf, filename, mime);
        if (!posted.ok) throw new Error(`couldn't post to <#${ev.channel_id}> (Discord ${posted.status}).`);

        await sb(`event_entries?id=eq.${encodeURIComponent(entryId)}`, {
          method: 'PATCH',
          body: { status: 'approved', entry_num: nextNum, filename, gallery_msg_id: posted.data?.id || null, reviewed_by: uid },
        });
        if (ev.config?.festival_id) {
          await awardFestivalStamp(ev.config.festival_id, entry.user_id, `contest:${ev.id}`, ev.title);
        }
        return v2Update([{ type: 10, content: `approved **${entry.title}** by <@${entry.user_id}> -> posted as **Entry #${nextNum}** in <#${ev.channel_id}> (by <@${uid}>)` }], { allowedMentions: { parse: [] } });
      } catch (err) {
        await sb(`event_entries?id=eq.${encodeURIComponent(entryId)}`, { method: 'PATCH', body: { status: 'pending' } }).catch(() => {});
        return textReply(err.message || 'approval failed, try again.');
      }
    }

    if (p === 'evvt') {
      const entryId = parts[1];
      const eRows = await sb(`event_entries?id=eq.${encodeURIComponent(entryId)}&select=*`);
      const entry = eRows && eRows[0];
      if (!entry || entry.status !== 'approved') return textReply('entry not found.');
      const evRows = await sb(`server_events?id=eq.${encodeURIComponent(entry.event_id)}&select=*`);
      const ev = evRows && evRows[0];
      if (!ev || ev.status !== 'active') return textReply('voting is closed.');
      if ((ev.config?.voting_mode || 'community') === 'judges') return textReply('this contest uses staff judges only.');
      if (ev.phase === 'submissions') return textReply("voting hasn't started yet (still taking entries).");
      if (entry.user_id === uid) return textReply("you can't vote for your own entry.");

      const rules = getEventRules(ev);
      const elig = await checkCommunityEligibility({ ix, scope: 'events', uid, memberRoles, rules, excludeStaff: false });
      if (!elig.ok) return textReply(elig.reason);

      const existing = await sb(`event_votes?entry_id=eq.${encodeURIComponent(entryId)}&user_id=eq.${encodeURIComponent(uid)}&select=user_id`);
      let msg = '';
      if (existing && existing.length) {
        await sb(`event_votes?entry_id=eq.${encodeURIComponent(entryId)}&user_id=eq.${encodeURIComponent(uid)}`, { method: 'DELETE' });
        msg = `took back your vote on Entry #${entry.entry_num}.`;
      } else {
        const maxV = Math.max(1, Number(ev.config?.max_votes || 3));
        const userVotes = await sb(`event_votes?event_id=eq.${encodeURIComponent(ev.id)}&user_id=eq.${encodeURIComponent(uid)}&select=entry_id`);
        if ((userVotes || []).length >= maxV) {
          return textReply(`you already used all ${maxV} votes for this contest. tap a previous entry to unvote first.`);
        }
        await sb('event_votes', {
          method: 'POST',
          prefer: 'resolution=merge-duplicates',
          body: { entry_id: entryId, event_id: ev.id, user_id: uid },
        });
        msg = `voted for Entry #${entry.entry_num}! (${(userVotes || []).length + 1}/${maxV} votes used)`;
      }

      if (!ev.config?.hide_counts) {
        const entryVotes = await sb(`event_votes?entry_id=eq.${encodeURIComponent(entryId)}&select=user_id`);
        await patchGalleryEntryMessage(ev, entry, { voteCount: (entryVotes || []).length, reveal: false, showButtons: true });
      }
      return textReply(msg);
    }

    if (p === 'evjg') {
      const entryId = parts[1];
      const eRows = await sb(`event_entries?id=eq.${encodeURIComponent(entryId)}&select=event_id`);
      const evId = eRows && eRows[0]?.event_id;
      const evRows = evId ? await sb(`server_events?id=eq.${encodeURIComponent(evId)}&select=config`) : [];
      const commCfg = await getCommunitySettings();
      const extraStaff = [...commCfg.extra_staff_role_ids, ...getEventRules(evRows?.[0]).extra_staff_role_ids];
      if (!isStaff(ix, extraStaff)) return textReply('staff judges only.');
      return showModal(`evjmod:${entryId}`, 'Judge score (1-10)', [
        { id: 'score', label: 'Score from 1 to 10 (e.g. 8.5)', placeholder: '8', max: 4 },
      ]);
    }

    if (p === 'evfj') {
      const festId = parts[1];
      const evRows = await sb(`server_events?id=eq.${encodeURIComponent(festId)}&select=*`);
      const fest = evRows && evRows[0];
      if (!fest || fest.status !== 'active') return textReply('that festival already ended.');

      const rules = getEventRules(fest);
      const elig = await checkCommunityEligibility({ ix, scope: 'events', uid, memberRoles, rules, excludeStaff: false });
      if (!elig.ok) return textReply(elig.reason);

      let roleNote = '';
      if (fest.config?.ping_role_id && !memberRoles.includes(fest.config.ping_role_id)) {
        const r = await discordApi(`/guilds/${guildId}/members/${uid}/roles/${fest.config.ping_role_id}`, { method: 'PUT' });
        if (r.ok) roleNote = `added <@&${fest.config.ping_role_id}>.`;
      }
      await sb('event_stamps', {
        method: 'POST',
        prefer: 'resolution=ignore-duplicates',
        body: { festival_id: festId, user_id: uid, stamps: [] },
      }).catch(() => {});
      const titleClean = flatLine(fest.title);
      return textReply(roleNote ? `you're in for **${titleClean}** (${roleNote}) your stamp card is ready.` : `you're in for **${titleClean}**. your stamp card is ready.`);
    }

    if (p === 'evfs') {
      const festId = parts[1];
      const [evRows, stRows] = await Promise.all([
        sb(`server_events?id=eq.${encodeURIComponent(festId)}&select=*`),
        sb(`event_stamps?festival_id=eq.${encodeURIComponent(festId)}&user_id=eq.${encodeURIComponent(uid)}&select=*`),
      ]);
      const fest = evRows && evRows[0];
      if (!fest) return textReply('festival not found.');
      const st = stRows && stRows[0];
      const stamps = Array.isArray(st?.stamps) ? st.stamps : [];
      const needed = Math.max(1, Number(fest.config?.stamps_needed || 3));
      const rewParts = formatFestivalRewards(fest.config || {});
      const lines = [
        stamps.length
          ? stamps.map((s, i) => `${i + 1}. ${s.label}`).join('\n')
          : 'no stamps yet. join festival activities or grab them from staff during mini-events.',
      ];
      if (rewParts.length) lines.push(`\n**Reward at ${needed} stamps:** ${rewParts.join(' + ')}`);
      if (st?.rewarded) lines.push('*stamp card finished, reward claimed.*');

      const img = origin
        ? cardUrl(origin, { anim: 'stamps', t: flatLine(fest.title).slice(0, 28), u: uname.slice(0, 18), c: String(stamps.length), n: String(needed) })
        : '';
      const comps = [];
      if (img) comps.push({ type: 12, items: [{ media: { url: img } }] });
      comps.push({ type: 10, content: lines.join('\n') });
      return v2Reply(comps, { ephemeral: true, allowedMentions: { parse: [] } });
    }

    if (p === 'evrsvp') {
      const [, evId, choice] = parts;
      const evRows = await sb(`server_events?id=eq.${encodeURIComponent(evId)}&select=*`);
      const ev = evRows && evRows[0];
      if (!ev || ev.status !== 'active') return textReply('that event already ended.');

      if (choice !== 'cant') {
        const rules = getEventRules(ev);
        const elig = await checkCommunityEligibility({ ix, scope: 'events', uid, memberRoles, rules, excludeStaff: false });
        if (!elig.ok) return textReply(elig.reason);
      }

      const rsvps = await sb(`event_rsvps?event_id=eq.${encodeURIComponent(evId)}&select=*`);
      const going = (rsvps || []).filter((r) => r.choice === 'going');
      const cap = Number(ev.config?.max_seats || 0);
      const alreadyGoing = going.some((r) => r.user_id === uid);
      let finalChoice = choice;
      if (choice === 'going' && cap > 0 && !alreadyGoing && going.length >= cap) finalChoice = 'waitlist';

      await sb('event_rsvps', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: { event_id: evId, user_id: uid, username: uname, choice: finalChoice, updated_at: new Date().toISOString() },
      });

      if (alreadyGoing && finalChoice !== 'going' && cap > 0) {
        const wait = (rsvps || []).filter((r) => r.choice === 'waitlist').sort((a, b) => new Date(a.updated_at) - new Date(b.updated_at));
        if (wait[0]) {
          await sb(`event_rsvps?event_id=eq.${encodeURIComponent(evId)}&user_id=eq.${encodeURIComponent(wait[0].user_id)}`, {
            method: 'PATCH',
            body: { choice: 'going' },
          });
        }
      }

      if (finalChoice === 'going' && ev.config?.festival_id) {
        await awardFestivalStamp(ev.config.festival_id, uid, `live:${evId}`, ev.title);
      }

      const freshRsvps = await sb(`event_rsvps?event_id=eq.${encodeURIComponent(evId)}&select=*`);
      const stats = {
        going: (freshRsvps || []).filter((r) => r.choice === 'going'),
        maybe: (freshRsvps || []).filter((r) => r.choice === 'maybe'),
        waitlist: (freshRsvps || []).filter((r) => r.choice === 'waitlist'),
      };
      const clickedMsgId = ix.message?.id || '';
      const annCh = ev.message_channel_id || ev.channel_id;
      const includeOutside = !clickedMsgId || clickedMsgId === ev.message_id;
      const mediaRef = extractExistingPosterRef(ix.message);

      if (ev.config?.hub_msg_id && ev.channel_id && ev.channel_id !== annCh) {
        const twinCh = clickedMsgId === ev.config.hub_msg_id ? annCh : ev.channel_id;
        const twinMsgId = clickedMsgId === ev.config.hub_msg_id ? ev.message_id : ev.config.hub_msg_id;
        const twinOutside = twinMsgId === ev.message_id;
        if (twinCh && twinMsgId) {
          const curTwin = await discordApi(`/channels/${twinCh}/messages/${twinMsgId}`).catch(() => ({ ok: false }));
          const twinMedia = curTwin.ok ? extractExistingPosterRef(curTwin.data) : '';
          await discordApi(`/channels/${twinCh}/messages/${twinMsgId}`, {
            method: 'PATCH',
            body: {
              flags: V2_FLAG,
              components: buildEventCardComponents(ev, origin, { stats, mediaRef: twinMedia, includeOutside: twinOutside }),
              allowed_mentions: { parse: [] },
            },
          }).catch(() => {});
        }
      }

      return v2Update(buildEventCardComponents(ev, origin, { stats, mediaRef, includeOutside }), { allowedMentions: { parse: [] } });
    }

    if (p === 'evth') {
      const evId = parts[1];
      const evRows = await sb(`server_events?id=eq.${encodeURIComponent(evId)}&select=*`);
      const ev = evRows && evRows[0];
      if (!ev) return textReply('event not found.');
      if (ev.thread_id) return textReply(`thread is already open: <#${ev.thread_id}>`);
      if (!ev.message_id) return textReply("couldn't attach a thread to this message.");
      const th = await discordApi(`/channels/${ev.message_channel_id || ev.channel_id}/messages/${ev.message_id}/threads`, {
        method: 'POST',
        body: { name: ev.title.slice(0, 90), auto_archive_duration: 1440 },
      });
      if (!th.ok || !th.data?.id) return textReply(`couldn't create thread (Discord ${th.status}).`);
      await sb(`server_events?id=eq.${encodeURIComponent(evId)}`, { method: 'PATCH', body: { thread_id: th.data.id } });
      return textReply(`created thread <#${th.data.id}>!`);
    }

    if (p === 'rmd') {
      if (!isStaff(ix)) return textReply('mods and admins only.');
      const [, remId, act] = parts;
      const rows = await sb(`mod_reminders?id=eq.${encodeURIComponent(remId)}&select=*`);
      const r = rows && rows[0];
      if (!r) return textReply('reminder not found.');

      if (act === 'done') {
        await sb(`mod_reminders?id=eq.${encodeURIComponent(remId)}`, { method: 'PATCH', body: { status: 'done' } });
        const kids = [{ type: 10, content: `${r.title ? `### ${r.title}\n` : ''}${r.message}\n\n-# done (checked off by <@${uid}>)` }];
        if (validUrl(r.image_url)) kids.push({ type: 12, items: [{ media: { url: r.image_url } }] });
        return v2Update([{ type: 17, accent_color: 0x34d399, components: kids }], { allowedMentions: { parse: [] } });
      }
      if (act === 'snooze') {
        const nextId = sid();
        const nextAt = new Date(Date.now() + 86400e3).toISOString();
        await Promise.all([
          sb(`mod_reminders?id=eq.${encodeURIComponent(remId)}`, { method: 'PATCH', body: { status: 'done' } }),
          sb('mod_reminders', {
            method: 'POST',
            body: {
              id: nextId, guild_id: r.guild_id, channel_id: r.channel_id, creator_id: uid,
              title: r.title, message: r.message, ping_role_id: r.ping_role_id, image_url: r.image_url,
              fire_at: nextAt, status: 'pending',
            },
          }),
        ]);
        const u = Math.floor(new Date(nextAt).getTime() / 1000);
        return v2Update([{ type: 10, content: `snoozed **${r.title || 'reminder'}** to <t:${u}:F> (new id \`${nextId}\`)` }], { allowedMentions: { parse: [] } });
      }
    }
  }

  // ======================== MODAL SUBMISSIONS ========================
  if (ix.type === 5) {
    const parts = String(ix.data.custom_id || '').split(':');
    const p = parts[0];
    const f = modalFields(ix);

    if (p === 'evsub') {
      const eventId = parts[1];
      const evRows = await sb(`server_events?id=eq.${encodeURIComponent(eventId)}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`);
      const ev = evRows && evRows[0];
      if (!ev || ev.mode !== 'contest' || ev.status !== 'active' || ev.phase !== 'submissions') return textReply('submissions are closed for this contest.');
      const cfg = ev.config || {};
      const rules = getEventRules(ev);
      const elig = await checkCommunityEligibility({
        ix, scope: 'events', uid, memberRoles, rules,
        excludeStaff: Boolean(cfg.exclude_staff),
        extraStaffIds: rules.extra_staff_role_ids,
      });
      if (!elig.ok) return textReply(elig.reason);

      const existing = await sb(`event_entries?event_id=eq.${encodeURIComponent(eventId)}&user_id=eq.${encodeURIComponent(uid)}&status=neq.rejected&select=id`);
      if ((existing || []).length >= Number(cfg.max_entries || 1)) return textReply('you already submitted an entry for this contest.');

      const title = String(f.title || '').trim();
      const caption = String(f.caption || '').trim();
      const attachments = ix.data?.resolved?.attachments || {};
      const fileId = (ix.data?.components || []).flatMap((row) => row.components || [row.component].filter(Boolean)).find((c) => c.custom_id === 'entry_file')?.values?.[0];
      const att = fileId ? attachments[fileId] : Object.values(attachments)[0];
      if (!title) return textReply('please add a title for your entry.');
      if (!att?.url || !(att.content_type || '').startsWith('image/')) return textReply('please upload an image file.');
      if (Number(att.size || 0) > 8_000_000) return textReply('image is over 8 MB. Please choose a smaller file.');

      const upload = await downloadDiscordImageAttachment(att);
      if (!upload) return textReply('could not read that image upload. Please choose a valid image under 8 MB and try again.');

      const entryId = sid();
      if (ev.review_channel_id) {
        const entry = { id: entryId, event_id: eventId, entry_num: null, user_id: uid, username: uname, title, caption, filename: upload.filename || `entry_${entryId}.png`, status: 'pending', review_channel_id: ev.review_channel_id };
        await sb('event_entries', { method: 'POST', body: entry });
        const reviewComponents = [
          {
            type: 17,
            accent_color: Number(ev.color || 0xc084fc),
            components: [
              { type: 10, content: `### Entry submission\n**${title}**${caption ? `\n${caption}` : ''}\n-# Submitted by <@${uid}>` },
              { type: 12, items: [{ media: { url: `attachment://${entry.filename}` } }] },
            ],
          },
          {
            type: 1,
            components: [
              { type: 2, style: 3, label: 'Approve', custom_id: `evrev:${entryId}:approve` },
              { type: 2, style: 4, label: 'Reject', custom_id: `evrev:${entryId}:reject` },
            ],
          },
        ];
        const posted = await discordSendMultipart(ev.review_channel_id, { flags: V2_FLAG, components: reviewComponents, allowed_mentions: { users: [uid] } }, upload.buf, entry.filename, upload.mime);
        if (!posted.ok) {
          await sb(`event_entries?id=eq.${encodeURIComponent(entryId)}`, { method: 'DELETE' }).catch(() => {});
          return textReply('could not save that image. Please try again.');
        }
        await sb(`event_entries?id=eq.${encodeURIComponent(entryId)}`, { method: 'PATCH', body: { review_msg_id: posted.data.id } });
        return textReply('Entry received! It will show up in the gallery soon.');
      } else {
        const approvedRows = await sb(`event_entries?event_id=eq.${encodeURIComponent(eventId)}&status=eq.approved&select=entry_num`);
        const entryNum = (approvedRows || []).reduce((m, r) => Math.max(m, Number(r.entry_num || 0)), 0) + 1;
        const entry = { id: entryId, event_id: eventId, entry_num: entryNum, user_id: uid, username: uname, title, caption, filename: upload.filename || `entry_${entryNum}.png`, status: 'approved', review_channel_id: null, judge_scores: {} };
        const gallery = await discordSendMultipart(ev.channel_id, { flags: V2_FLAG, allowed_mentions: { parse: [] }, components: buildEntryCardComponents(ev, entry, { voteCount: 0 }) }, upload.buf, entry.filename, upload.mime);
        if (!gallery.ok) return textReply('the upload could not be posted to the gallery. Please try again.');
        entry.gallery_msg_id = gallery.data.id;
        await sb('event_entries', { method: 'POST', body: entry });
        const st = cfg.festival_id ? await awardFestivalStamp(cfg.festival_id, uid, `contest:${eventId}`, ev.title) : null;
        const stNote = st ? `\n+1 festival stamp (${st.count}/${st.needed})${st.justRewarded ? ' - you finished the stamp card!' : ''}` : '';
        return textReply(`Entry received! Posted as **Entry #${entryNum}** in <#${ev.channel_id}>.${stNote}`);
      }
    }

    if (p === 'evjmod') {
      const entryId = parts[1];
      const rows = await sb(`event_entries?id=eq.${encodeURIComponent(entryId)}&select=*`);
      const entry = rows && rows[0];
      if (!entry) return textReply('entry not found.');
      const evRows = await sb(`server_events?id=eq.${encodeURIComponent(entry.event_id)}&select=*`);
      const ev = evRows && evRows[0];
      const commCfg = await getCommunitySettings();
      const extraStaff = [...commCfg.extra_staff_role_ids, ...getEventRules(ev).extra_staff_role_ids];
      if (!isStaff(ix, extraStaff)) return textReply('staff judges only.');

      const raw = Number(f.score);
      if (!Number.isFinite(raw) || raw < 1 || raw > 10) return textReply('enter a number between 1 and 10 (e.g. 8 or 8.5).');
      const sc = Math.round(raw * 10) / 10;
      const scores = entry.judge_scores && typeof entry.judge_scores === 'object' ? { ...entry.judge_scores } : {};
      scores[uid] = sc;
      await sb(`event_entries?id=eq.${encodeURIComponent(entryId)}`, { method: 'PATCH', body: { judge_scores: scores } });
      entry.judge_scores = scores;

      if (ev) {
        const vRows = await sb(`event_votes?entry_id=eq.${encodeURIComponent(entryId)}&select=user_id`);
        await patchGalleryEntryMessage(ev, entry, { voteCount: (vRows || []).length, reveal: false, showButtons: true });
      }
      return textReply(`saved your score (${sc}/10) for Entry #${entry.entry_num}.`);
    }
  }

  return null;
}
