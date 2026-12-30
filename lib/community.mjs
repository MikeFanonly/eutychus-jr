// Community Pack for Eutychus Jr.: Giveaways, Events (Contest / Festival / Live), and Mod Reminders
// Runs 100% on Vercel Hobby + Supabase Free alongside api/jr.mjs & api/chips.mjs. Zero extra dependencies.

import { randomBytes } from 'node:crypto';

const APP_ID = (process.env.JR_APP_ID || '').trim();
const BOT_TOKEN = (process.env.JR_BOT_TOKEN || '').trim();
const SB_URL = (process.env.SUPABASE_URL || '').trim();
const SB_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || '').trim();
const ADMIN_ROLE_IDS = (process.env.ADMIN_ROLE_IDS || process.env.ADMIN_ROLE_ID || '').split(',').map((s) => s.trim()).filter(Boolean);
const MOD_ROLE_IDS = (process.env.MOD_ROLE_IDS || process.env.MOD_ROLE_ID || '').split(',').map((s) => s.trim()).filter(Boolean);

const V2_FLAG = 32768;
const IST_OFFSET_MS = 5.5 * 3600e3;

// Discord permission bitfields (BigInt)
const P_ADD_REACTIONS = 1n << 6n;
const P_VIEW = 1n << 10n;
const P_SEND = 1n << 11n;
const P_MANAGE_MSGS = 1n << 13n;
const P_EMBED = 1n << 14n;
const P_ATTACH = 1n << 15n;
const P_HISTORY = 1n << 16n;
const P_SLASH = 1n << 31n;
const P_BOT_FULL = P_VIEW | P_SEND | P_MANAGE_MSGS | P_EMBED | P_ATTACH | P_HISTORY | P_ADD_REACTIONS;

const sid = () => randomBytes(4).toString('hex');
const validUrl = (u) => /^https?:\/\/\S+$/i.test(String(u || '').trim());
const cleanId = (s) => {
  const m = String(s || '').match(/\d{15,22}/);
  return m ? m[0] : '';
};
const cleanIdList = (raw) => [...new Set(String(raw || '').split(/[\s,]+/).map(cleanId).filter(Boolean))];
const slugChannel = (raw, fallback) => {
  const s = String(raw || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return s || fallback;
};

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

function parseHexColor(raw, fallback = 0xffb703) {
  const clean = String(raw || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(clean)) return parseInt(clean, 16);
  return fallback;
}

function fmtHexColor(n) {
  return '#' + (Number(n || 0xffb703) & 0xffffff).toString(16).padStart(6, '0');
}

function parseDurationMs(raw) {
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

function parseWhenMs(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^\d{10}$/.test(s)) return Number(s) * 1000;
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

  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?)?$/i);
  if (m) {
    let [, da, mo, yr, hr = '12', mn = '0', ap] = m;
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

function fmtDurationShort(ms) {
  const mins = Math.max(1, Math.round(ms / 60000));
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remM = mins % 60;
  if (hrs < 24) return remM ? `${hrs}h ${remM}m` : `${hrs}h`;
  const days = Math.floor(hrs / 24);
  const remH = hrs % 24;
  return remH ? `${days}d ${remH}h` : `${days}d`;
}

function isStaff(ix, extraStaffRoleId = '') {
  try {
    const perms = BigInt(ix.member?.permissions || '0');
    if ((perms & 8n) !== 0n || (perms & 32n) !== 0n || (perms & 8192n) !== 0n) return true;
    const roles = Array.isArray(ix.member?.roles) ? ix.member.roles : [];
    if (ADMIN_ROLE_IDS.some((r) => roles.includes(r))) return true;
    if (MOD_ROLE_IDS.some((r) => roles.includes(r))) return true;
    if (extraStaffRoleId && roles.includes(extraStaffRoleId)) return true;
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

// Extracts uploaded image URL from either Components V2 (Media Gallery / Thumbnail) or classic message.attachments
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

function cardUrl(origin, paramsObj) {
  const p = new URLSearchParams(paramsObj);
  return `${origin}/api/chips?${p.toString()}`;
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
  fd.append('payload_json', JSON.stringify(payload));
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

async function ensureCommunityStorageChannel(guildId) {
  const listed = await discordApi(`/guilds/${guildId}/channels`);
  const found = (listed.data || []).find((c) => c.type === 0 && c.name === 'eutychus-jr-storage');
  if (found) return found.id;
  const staffRoles = [...new Set([...ADMIN_ROLE_IDS, ...MOD_ROLE_IDS])];
  const overwrites = [
    { id: guildId, type: 0, allow: '0', deny: String(P_VIEW | P_SEND) },
    ...staffRoles.map((id) => ({ id, type: 0, allow: String(P_VIEW | P_SEND | P_HISTORY | P_ATTACH), deny: '0' })),
  ];
  if (APP_ID) overwrites.push({ id: APP_ID, type: 1, allow: String(P_BOT_FULL), deny: '0' });
  const made = await discordApi(`/guilds/${guildId}/channels`, { method: 'POST', body: { name: 'eutychus-jr-storage', type: 0, topic: 'Private Eutychus Jr. media storage. Do not delete messages.', permission_overwrites: overwrites } });
  return made.ok ? made.data?.id : null;
}

function isCommunityUploadRef(value) { return /^discord-attachment:\/\/\d{15,22}\/\d{15,22}\/\d{15,22}$/.test(String(value || '')); }

async function downloadDiscordImageAttachment(attachment) {
  if (!attachment?.url || !(attachment.content_type || '').startsWith('image/')) return null;
  if (Number(attachment.size || 0) > 8_000_000) return null;
  let url;
  try { url = new URL(attachment.url); } catch { return null; }
  if (url.protocol !== 'https:' || !['cdn.discordapp.com', 'media.discordapp.net'].includes(url.hostname)) return null;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  const declaredLength = Number(res.headers.get('content-length') || 0);
  if (declaredLength > 8_000_000) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length || buf.length > 8_000_000) return null;
  const mime = (res.headers.get('content-type') || attachment.content_type || 'image/jpeg').split(';')[0];
  if (!mime.startsWith('image/')) return null;
  const filename = String(attachment.filename || `community_${Date.now()}.png`).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 90);
  return { buf, mime, filename };
}

async function persistCommunityUpload(guildId, attachment) {
  const upload = await downloadDiscordImageAttachment(attachment);
  if (!upload) return null;
  const storageId = await ensureCommunityStorageChannel(guildId);
  if (!storageId) return null;
  const posted = await discordSendMultipart(storageId, { content: 'Eutychus Jr. stored community artwork.' }, upload.buf, upload.filename, upload.mime);
  const saved = posted.data?.attachments?.[0];
  return posted.ok && saved?.id ? `discord-attachment://${storageId}/${posted.data.id}/${saved.id}` : null;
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

function showModal(customId, title, inputs) {
  return {
    type: 9,
    data: {
      custom_id: customId.slice(0, 100),
      title: title.slice(0, 45),
      components: inputs.slice(0, 5).map((inp) => {
        if (inp.kind === 'upload') return { type: 18, label: inp.label.slice(0, 45), ...(inp.description ? { description: inp.description.slice(0, 100) } : {}), component: { type: 19, custom_id: inp.id, min_values: inp.required === false ? 0 : 1, max_values: 1, required: inp.required !== false } };
        if (inp.kind === 'color') return { type: 18, label: inp.label.slice(0, 45), description: 'Enter a hex color such as #ffb703.', component: { type: 4, custom_id: inp.id, style: 1, required: inp.required !== false, ...(inp.value ? { value: String(inp.value).slice(0, 7) } : {}), placeholder: '#ffb703', max_length: 7 } };
        return { type: 18, label: inp.label.slice(0, 45), ...(inp.description ? { description: inp.description.slice(0, 100) } : {}), component: {
          type: 4, custom_id: inp.id, style: inp.long ? 2 : 1,
          required: inp.required !== false,
          ...(inp.value !== undefined && inp.value !== null && String(inp.value).length ? { value: String(inp.value).slice(0, inp.max || 1000) } : {}),
          ...(inp.placeholder ? { placeholder: inp.placeholder.slice(0, 100) } : {}),
          ...(inp.max ? { max_length: inp.max } : {}),
        } };
      }),
    },
  };
}


// =====================================================================
// AUTO-CREATE EVENT CATEGORY & CHANNELS (With Access & Staff Overwrites)
// =====================================================================
function buildOverwrites({ guildId, accessRoleId = '', extraStaffRoleId = '', kind = 'readonly' }) {
  const list = [];
  const staffRoles = [...new Set([...ADMIN_ROLE_IDS, ...MOD_ROLE_IDS, ...(extraStaffRoleId ? [extraStaffRoleId] : [])])];

  if (kind === 'staff_only') {
    list.push({ id: guildId, type: 0, allow: '0', deny: String(P_VIEW) });
    for (const r of staffRoles) {
      list.push({ id: r, type: 0, allow: String(P_VIEW | P_SEND | P_HISTORY | P_MANAGE_MSGS), deny: '0' });
    }
  } else if (kind === 'submit') {
    if (accessRoleId) {
      list.push({ id: guildId, type: 0, allow: '0', deny: String(P_VIEW | P_SEND) });
      list.push({ id: accessRoleId, type: 0, allow: String(P_VIEW | P_HISTORY | P_SLASH), deny: String(P_SEND) });
    } else {
      list.push({ id: guildId, type: 0, allow: String(P_VIEW | P_HISTORY | P_SLASH), deny: String(P_SEND) });
    }
    for (const r of staffRoles) {
      list.push({ id: r, type: 0, allow: String(P_VIEW | P_SEND | P_HISTORY | P_SLASH), deny: '0' });
    }
  } else if (kind === 'chat') {
    if (accessRoleId) {
      list.push({ id: guildId, type: 0, allow: '0', deny: String(P_VIEW) });
      list.push({ id: accessRoleId, type: 0, allow: String(P_VIEW | P_SEND | P_HISTORY | P_ADD_REACTIONS | P_ATTACH | P_SLASH), deny: '0' });
    } else {
      list.push({ id: guildId, type: 0, allow: String(P_VIEW | P_SEND | P_HISTORY | P_ADD_REACTIONS | P_ATTACH | P_SLASH), deny: '0' });
    }
  } else {
    if (accessRoleId) {
      list.push({ id: guildId, type: 0, allow: '0', deny: String(P_VIEW | P_SEND) });
      list.push({ id: accessRoleId, type: 0, allow: String(P_VIEW | P_HISTORY | P_ADD_REACTIONS), deny: String(P_SEND) });
    } else {
      list.push({ id: guildId, type: 0, allow: String(P_VIEW | P_HISTORY | P_ADD_REACTIONS), deny: String(P_SEND) });
    }
    for (const r of staffRoles) {
      list.push({ id: r, type: 0, allow: String(P_VIEW | P_SEND | P_HISTORY | P_MANAGE_MSGS), deny: '0' });
    }
  }

  if (APP_ID) {
    list.push({ id: APP_ID, type: 1, allow: String(P_BOT_FULL), deny: '0' });
  }
  return list;
}

async function positionCategoryBelowBurrow(guildId, categoryId) {
  const listed = await discordApi(`/guilds/${guildId}/channels`);
  if (!listed.ok || !Array.isArray(listed.data)) return false;
  const burrow = listed.data.find((c) => c.type === 4 && String(c.name || '').trim().toLowerCase() === 'the burrow');
  if (!burrow) return false;
  const moved = await discordApi(`/guilds/${guildId}/channels`, { method: 'PATCH', body: [{ id: categoryId, position: Number(burrow.position || 0) + 1 }] });
  return moved.ok;
}

async function createEventCategoryAndChannels(guildId, mode, title, cfg) {
  const accessRoleId = cfg.access_role_id || '';
  const extraStaffRoleId = cfg.extra_staff_role_id || '';
  const catName = String(title || 'Server Event').slice(0, 95);

  const catRes = await discordApi(`/guilds/${guildId}/channels`, {
    method: 'POST',
    body: {
      name: catName,
      type: 4,
      permission_overwrites: buildOverwrites({ guildId, accessRoleId, extraStaffRoleId, kind: 'readonly' }),
    },
  });
  if (!catRes.ok || !catRes.data?.id) {
    return { ok: false, error: `couldn't create category (Discord ${catRes.status} - make sure Eutychus Jr. has Manage Channels permission)` };
  }
  const catId = catRes.data.id;
  await positionCategoryBelowBurrow(guildId, catId).catch(() => false);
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
          permission_overwrites: buildOverwrites({ guildId, accessRoleId, extraStaffRoleId, kind: 'readonly' }),
        },
      }),
      discordApi(`/guilds/${guildId}/channels`, {
        method: 'POST',
        body: {
          name: `${slug.slice(0, 20)}-submit`,
          type: 0,
          parent_id: catId,
          topic: `Tap Submit Entry here to enter ${title}`,
          permission_overwrites: buildOverwrites({ guildId, accessRoleId, extraStaffRoleId, kind: 'submit' }),
        },
      }),
      discordApi(`/guilds/${guildId}/channels`, {
        method: 'POST',
        body: {
          name: `${slug.slice(0, 20)}-staff-review`,
          type: 0,
          parent_id: catId,
          topic: `Private staff approval queue for ${title}`,
          permission_overwrites: buildOverwrites({ guildId, accessRoleId, extraStaffRoleId, kind: 'staff_only' }),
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
        permission_overwrites: buildOverwrites({ guildId, accessRoleId, extraStaffRoleId, kind: 'readonly' }),
      },
    }),
    discordApi(`/guilds/${guildId}/channels`, {
      method: 'POST',
      body: {
        name: `${slug.slice(0, 20)}-chat`,
        type: 0,
        parent_id: catId,
        permission_overwrites: buildOverwrites({ guildId, accessRoleId, extraStaffRoleId, kind: 'chat' }),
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

// =====================================================================
// SLASH COMMAND DEFINITIONS (3 clean commands: /giveaway, /event, /remind)
// =====================================================================
export const COMMUNITY_COMMANDS = [
  {
    name: 'giveaway',
    description: 'create and manage server giveaways',
    default_member_permissions: '8192',
    options: [
      {
        name: 'create',
        description: 'open the giveaway builder',
        type: 1,
        options: [
          { name: 'reward', description: 'what the winner gets (e.g. 5,000 Cheese Chips)', type: 3, required: false },
          { name: 'duration', description: 'how long it runs (e.g. 2d, 12h, 30m)', type: 3, required: false },
          { name: 'winners', description: 'how many winners', type: 4, required: false, min_value: 1, max_value: 20 },
          { name: 'title', description: 'card title', type: 3, required: false },
          { name: 'channel', description: 'where to post it', type: 7, required: false, channel_types: [0, 5] },
          { name: 'preset', description: 'load a saved preset by name', type: 3, required: false },
        ],
      },
      {
        name: 'end',
        description: 'end a giveaway early and pick winners',
        type: 1,
        options: [{ name: 'id', description: 'giveaway id from /giveaway list', type: 3, required: true }],
      },
      {
        name: 'reroll',
        description: 'pick a replacement winner',
        type: 1,
        options: [
          { name: 'id', description: 'giveaway id', type: 3, required: true },
          { name: 'count', description: 'how many new winners (default 1)', type: 4, required: false, min_value: 1, max_value: 10 },
        ],
      },
      {
        name: 'list',
        description: 'see active and recent giveaways',
        type: 1,
      },
      {
        name: 'cancel',
        description: 'cancel an active giveaway without picking winners',
        type: 1,
        options: [{ name: 'id', description: 'giveaway id', type: 3, required: true }],
      },
    ],
  },
  {
    name: 'event',
    description: 'staff: run contests, festivals, and live server events',
    default_member_permissions: '8192',
    options: [
      {
        name: 'create',
        description: 'staff: open the event builder (contest, festival, or live)',
        type: 1,
        options: [
          {
            name: 'mode',
            description: 'what kind of event',
            type: 3,
            required: true,
            choices: [
              { name: 'contest (fanart, memes, writing)', value: 'contest' },
              { name: 'festival (multi-day hub + stamp card)', value: 'festival' },
              { name: 'live event (watch party, game night, vc)', value: 'live' },
            ],
          },
          { name: 'title', description: 'event name', type: 3, required: false },
          { name: 'channel', description: 'main channel (optional if using auto-category)', type: 7, required: false, channel_types: [0, 5] },
        ],
      },
      {
        name: 'advance',
        description: 'staff: move an event to the next stage (voting / end)',
        type: 1,
        options: [{ name: 'id', description: 'event id', type: 3, required: true }],
      },
      {
        name: 'list',
        description: 'see active contests, festivals, and upcoming events',
        type: 1,
      },
      {
        name: 'cancel',
        description: 'staff: cancel an event',
        type: 1,
        options: [{ name: 'id', description: 'event id', type: 3, required: true }],
      },
    ],
  },
  {
    name: 'remind',
    description: 'staff: schedule a note or announcement for a later date',
    default_member_permissions: '8192',
    options: [
      {
        name: 'add',
        description: 'save a reminder to post on a set date/time',
        type: 1,
        options: [
          { name: 'when', description: 'e.g. 2d 4h, 30m, or 2027-01-15 18:00 (IST)', type: 3, required: true },
          { name: 'message', description: 'what to post when it opens', type: 3, required: true },
          { name: 'title', description: 'optional heading', type: 3, required: false },
          { name: 'channel', description: 'where to post (default: here)', type: 7, required: false, channel_types: [0, 5] },
          { name: 'ping_role', description: 'optional role to ping outside the card', type: 8, required: false },
          { name: 'image_url', description: 'optional image url', type: 3, required: false },
        ],
      },
      {
        name: 'list',
        description: 'see pending scheduled reminders',
        type: 1,
      },
      {
        name: 'edit',
        description: 'edit a pending reminder before it fires',
        type: 1,
        options: [
          { name: 'id', description: 'reminder id from /remind list', type: 3, required: true },
          { name: 'when', description: 'new time (e.g. 2027-01-20 19:00 or 3d)', type: 3, required: false },
          { name: 'message', description: 'new message', type: 3, required: false },
          { name: 'title', description: 'new heading', type: 3, required: false },
        ],
      },
      {
        name: 'cancel',
        description: 'delete a pending reminder',
        type: 1,
        options: [{ name: 'id', description: 'reminder id', type: 3, required: true }],
      },
    ],
  },
];

// =====================================================================
// ROUTING & MODAL DETECTION HELPERS FOR api/jr.mjs
// =====================================================================
const COMMUNITY_CMDS = new Set(['giveaway', 'event', 'remind']);
const COMMUNITY_PREFIXES = new Set([
  'gwm', 'gws', 'gwc', 'gwb', 'gwmod', 'gwe', 'gwp', 'gwrr', 'gwpd', 'gwpr',
  'evm', 'evs', 'evc', 'evb', 'evmod', 'evsub', 'evrev', 'evvt', 'evjg', 'evjmod', 'evrsvp', 'evth', 'evfj', 'evfs',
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

const GW_MODAL_SELECTS = new Set(['outside', 'host', 'reqs', 'images', 'color', 'festival', 'save_preset']);
const EV_MODAL_SELECTS = new Set(['outside', 'images', 'voting', 'prize', 'festival', 'cap', 'access']);

export function isModalTrigger(ix) {
  if (ix.type !== 3) return false;
  const parts = String(ix.data?.custom_id || '').split(':');
  const p = parts[0];
  if (p === 'gwm' || p === 'evm' || p === 'evjg') return true;
  if (p === 'evb' && parts[2] === 'submit_entry') return true;
  if (p === 'gws') return GW_MODAL_SELECTS.has(ix.data?.values?.[0]);
  if (p === 'evs') return EV_MODAL_SELECTS.has(ix.data?.values?.[0]);
  return false;
}

// =====================================================================
// FESTIVAL STAMP HELPER
// =====================================================================
async function awardFestivalStamp(festivalId, userId, activityKey, label) {
  if (!festivalId || !userId) return null;
  try {
    const evRows = await sb(`server_events?id=eq.${encodeURIComponent(festivalId)}&mode=eq.festival&status=eq.active&select=*`);
    const fest = evRows && evRows[0];
    if (!fest) return null;

    const stRows = await sb(`event_stamps?festival_id=eq.${encodeURIComponent(festivalId)}&user_id=eq.${encodeURIComponent(userId)}&select=*`);
    const existing = stRows && stRows[0];
    const stamps = Array.isArray(existing?.stamps) ? [...existing.stamps] : [];
    if (stamps.some((s) => s.key === activityKey)) return null;

    stamps.push({ key: activityKey, label: label || activityKey, at: new Date().toISOString() });
    const needed = Math.max(1, Number(fest.config?.stamps_needed || 3));
    let rewarded = Boolean(existing?.rewarded);
    let justRewarded = false;

    if (!rewarded && stamps.length >= needed && fest.config?.reward_role_id) {
      const rr = await discordApi(`/guilds/${fest.guild_id}/members/${userId}/roles/${fest.config.reward_role_id}`, { method: 'PUT' });
      if (rr.ok) { rewarded = true; justRewarded = true; }
    }

    await sb('event_stamps', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates',
      body: { festival_id: festivalId, user_id: userId, stamps, rewarded, updated_at: new Date().toISOString() },
    });
    return { count: stamps.length, needed, justRewarded, festTitle: fest.title };
  } catch {
    return null;
  }
}

// =====================================================================
// GIVEAWAY CARD BUILDER & RENDERER (With Ratbellion Foil Auto-Banner)
// =====================================================================
function buildGiveawayCardComponents(g, origin, { preview = false, entryCount = 0 } = {}) {
  const ended = g.status === 'ended' || g.status === 'cancelled';

  const detailLines = [`**Host:** <@${g.host_id}>`];
  if (g.status === 'ended') {
    const winners = Array.isArray(g.winners) ? g.winners : [];
    if (winners.length) {
      detailLines.push(`**Winner${winners.length > 1 ? 's' : ''} (${winners.length}):**`);
      for (const wid of winners) detailLines.push(`- <@${wid}>`);
    } else {
      detailLines.push('**Winners:** nobody entered');
    }
    if (g.paid_by) detailLines.push(`*paid out (marked by <@${g.paid_by}>)*`);
  } else if (g.status === 'cancelled') {
    detailLines.push('*this giveaway was cancelled*');
  }

  const ruleBits = [];
  if (g.req_role_id) ruleBits.push(`needs <@&${g.req_role_id}>`);
  const exclIds = Array.isArray(g.excl_role_ids) ? g.excl_role_ids : [];
  if (exclIds.length) ruleBits.push(`excludes ${exclIds.map((r) => `<@&${r}>`).join(', ')}`);
  if (g.exclude_staff) ruleBits.push('no staff entries');
  const bonusMap = g.bonus_roles && typeof g.bonus_roles === 'object' ? g.bonus_roles : {};
  const bonusList = Object.entries(bonusMap).map(([rid, mult]) => `<@&${rid}> (${mult}x)`);
  if (bonusList.length) ruleBits.push(`bonus: ${bonusList.join(', ')}`);
  if (ruleBits.length) detailLines.push(`-# ${ruleBits.join(' | ')}`);

  let mainText = '';
  if (preview) {
    mainText = `-# Ends ${fmtDurationShort(Number(g.duration_ms || 2 * 86400e3))} after launch | Channel: <#${g.channel_id}>`;
  } else if (g.ends_at) {
    const unix = Math.floor(new Date(g.ends_at).getTime() / 1000);
    mainText = `-# ${ended ? 'Ended' : 'Ends'} <t:${unix}:R> (<t:${unix}:F>) | id: \`${g.id}\``;
  } else if (g.id) {
    mainText = `-# id: \`${g.id}\``;
  }

  const containerKids = [];
  const bannerMedia = origin
    ? cardUrl(origin, {
        anim: 'gwcard',
        t: (g.title || 'GIVEAWAY').slice(0, 44),
        r: (g.reward || 'PRIZE TBA').slice(0, 56),
        w: String(g.status === 'ended' ? (Array.isArray(g.winners) ? g.winners.length : 0) : (g.winner_count || 1)),
        d: String(g.description || 'A little something for the community').slice(0, 74),
        st: g.status === 'ended' ? 'ended' : g.status === 'cancelled' ? 'cancelled' : 'live',
        m: g.mystery ? '1' : '0',
        c: fmtHexColor(g.color).slice(1),
        ...(isCommunityUploadRef(g.banner_url) ? { art: g.banner_url } : {}),
      })
    : '';
  if (bannerMedia) containerKids.push({ type: 12, items: [{ media: { url: bannerMedia } }] });

  const giveawayDetails = detailLines.join('\n').slice(0, 3400);
  if (giveawayDetails) containerKids.push({ type: 10, content: giveawayDetails });

  const thumbMediaUrl = isCommunityUploadRef(g.thumb_url)
    ? (origin ? cardUrl(origin, { anim: 'communityart', art: g.thumb_url }) : '')
    : (validUrl(g.thumb_url) ? g.thumb_url.trim() : '');
  if (thumbMediaUrl && mainText) {
    containerKids.push({ type: 9, components: [{ type: 10, content: mainText }], accessory: { type: 11, media: { url: thumbMediaUrl } } });
  } else if (thumbMediaUrl) {
    containerKids.push({ type: 12, items: [{ media: { url: thumbMediaUrl } }] });
  } else if (mainText) {
    containerKids.push({ type: 10, content: mainText });
  }

  const top = [];
  if (g.outside_msg && String(g.outside_msg).trim()) {
    top.push({
      type: 10,
      content: preview
        ? `-# outside message preview:\n${String(g.outside_msg).trim()}`
        : String(g.outside_msg).trim(),
    });
  }

  top.push({
    type: 17,
    accent_color: Number(g.color || 0xffb703),
    components: containerKids,
  });

  if (!preview) {
    if (g.status === 'active') {
      const btns = [
        { type: 2, style: 1, label: entryCount > 0 ? `Enter (${entryCount})` : 'Enter', custom_id: `gwe:${g.id}` },
      ];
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
  }

  return top;
}

function buildGiveawayDraftView(draft, origin, { mode = 'main', presets = [], note = '' } = {}) {
  const d = draft.data || {};
  const previewComps = buildGiveawayCardComponents(
    { ...d, channel_id: draft.channel_id, host_id: d.host_id || draft.creator_id, status: 'active' },
    origin,
    { preview: true }
  );
  const out = [];
  if (note) out.push({ type: 10, content: `> ${note}` });
  out.push(...previewComps);

  if (mode === 'channel') {
    out.push({
      type: 1,
      components: [{
        type: 8,
        custom_id: `gwc:${draft.id}`,
        placeholder: 'Pick the channel to post this giveaway in...',
        channel_types: [0, 5],
      }],
    });
    out.push({
      type: 1,
      components: [{ type: 2, style: 2, label: 'Back', custom_id: `gwb:${draft.id}:back` }],
    });
    return out;
  }

  if (mode === 'load_preset') {
    if (presets.length) {
      out.push({
        type: 1,
        components: [{
          type: 3,
          custom_id: `gwpr:${draft.id}`,
          placeholder: 'Pick a saved preset...',
          options: presets.slice(0, 25).map((p) => ({
            label: p.name.slice(0, 80),
            value: p.name,
            description: `${p.data?.reward || 'template'} | ${fmtDurationShort(p.data?.duration_ms || 172800000)}`.slice(0, 95),
          })),
        }],
      });
    } else {
      out.push({ type: 10, content: 'no saved presets yet. pick "Save as preset" first.' });
    }
    out.push({
      type: 1,
      components: [{ type: 2, style: 2, label: 'Back', custom_id: `gwb:${draft.id}:back` }],
    });
    return out;
  }

  out.push({
    type: 1,
    components: [
      { type: 2, style: 2, label: 'Title & desc', custom_id: `gwm:${draft.id}:title` },
      { type: 2, style: 2, label: 'Duration', custom_id: `gwm:${draft.id}:duration` },
      { type: 2, style: 2, label: 'Reward', custom_id: `gwm:${draft.id}:reward` },
      { type: 2, style: 2, label: 'Winners', custom_id: `gwm:${draft.id}:winners` },
      { type: 2, style: 2, label: 'Channel', custom_id: `gwb:${draft.id}:channel` },
    ],
  });

  out.push({
    type: 1,
    components: [{
      type: 3,
      custom_id: `gws:${draft.id}`,
      placeholder: 'More options...',
      options: [
        { label: 'Outside ping & message', value: 'outside', description: 'role ping and text shown above the card' },
        { label: 'Host', value: 'host', description: 'change who is listed as host' },
        { label: 'Requirements & excluded roles', value: 'reqs', description: 'required role, excluded roles, or 2x bonus roles' },
        { label: d.exclude_staff ? 'Exclude staff (mods/admins): ON' : 'Exclude staff (mods/admins): OFF', value: 'exstaff', description: 'block moderators and admins from entering' },
        { label: 'Artwork (poster & thumbnail)', value: 'images', description: 'upload poster artwork or thumbnail from your phone gallery' },
        ...((d.banner_url || d.thumb_url) ? [{ label: 'Clear uploaded images', value: 'clear_images', description: 'revert back to the bright default poster' }] : []),
        { label: 'Card color', value: 'color', description: `current: ${fmtHexColor(d.color)}` },
        { label: d.mystery ? 'Mystery mode: ON' : 'Mystery mode: OFF', value: 'mystery', description: 'hide the prize until the timer ends' },
        { label: d.show_participants !== false ? 'Participants button: ON' : 'Participants button: OFF', value: 'participants', description: 'show or hide the entrants list button' },
        { label: 'Link to a festival', value: 'festival', description: 'give a festival stamp when members enter' },
        { label: 'Save as preset', value: 'save_preset', description: 'save these settings to reuse later' },
        { label: 'Load a preset', value: 'load_preset', description: 'apply a saved template' },
      ],
    }],
  });

  out.push({
    type: 1,
    components: [
      { type: 2, style: 1, label: 'Launch giveaway', custom_id: `gwb:${draft.id}:launch` },
      { type: 2, style: 4, label: 'Cancel', custom_id: `gwb:${draft.id}:cancel` },
    ],
  });

  return out;
}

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

async function finishGiveaway(g, origin) {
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

  if (fresh.message_id) {
    await discordApi(`/channels/${fresh.message_channel_id || fresh.channel_id}/messages/${fresh.message_id}`, {
      method: 'PATCH',
      body: {
        flags: V2_FLAG,
        components: buildGiveawayCardComponents(fresh, origin, { entryCount: (entryRows || []).length }),
        allowed_mentions: { parse: [] },
      },
    }).catch(() => {});
  }

  const winText = winners.length
    ? `gg ${winners.map((w) => `<@${w}>`).join(', ')}! you won **${fresh.reward}** (${fresh.title})`
    : `giveaway **${fresh.title}** ended, nobody entered.`;

  await discordApi(`/channels/${fresh.channel_id}/messages`, {
    method: 'POST',
    body: {
      flags: V2_FLAG,
      components: [{ type: 10, content: winText }],
      allowed_mentions: { users: winners },
      ...(fresh.message_id ? { message_reference: { message_id: fresh.message_id, fail_if_not_exists: false } } : {}),
    },
  }).catch(() => {});

  return fresh;
}

// =====================================================================
// EVENT CARD BUILDER & RENDERER (Contest / Festival / Live)
// =====================================================================
function buildEventCardComponents(ev, origin, { preview = false, stats = {} } = {}) {
  const cfg = ev.config || {};
  const detailLines = [];
  const announceCh = cfg.announcement_channel_id || ev.message_channel_id || ev.channel_id;

  if (ev.mode === 'contest') {
    detailLines.push(`**Judging:** ${cfg.voting_mode || 'community'}${cfg.anonymous !== false ? ' (anonymous)' : ''}`);
    if (preview) {
      detailLines.push(`**Submissions:** ${fmtDurationShort(Number(cfg.sub_ms || 3 * 86400e3))} | **Voting:** ${fmtDurationShort(Number(cfg.vote_ms || 2 * 86400e3))}`);
      if (cfg.auto_category) {
        detailLines.push(`-# Auto-creates category below THE BURROW | Announcement: <#${announceCh}>`);
      } else {
        detailLines.push(`-# Gallery: <#${ev.channel_id}> | Submit: ${ev.submit_channel_id ? `<#${ev.submit_channel_id}>` : 'via button'} | Review: ${ev.review_channel_id ? `<#${ev.review_channel_id}>` : 'auto-approve'}`);
      }
    } else {
      if (ev.submit_channel_id) {
        detailLines.push(`**Submit entries:** <#${ev.submit_channel_id}> | **Gallery:** <#${ev.channel_id}>`);
      } else {
        detailLines.push('**Submit entries:** tap **Submit Entry** below.');
      }
    }
  } else if (ev.mode === 'festival') {
    if (cfg.ping_role_id) detailLines.push(`**Festival role:** <@&${cfg.ping_role_id}>`);
    if (cfg.stamps_needed) {
      detailLines.push(`**Stamp card:** collect ${cfg.stamps_needed} stamps${cfg.reward_role_id ? ` for <@&${cfg.reward_role_id}>` : ''}`);
    }
    if (preview) {
      detailLines.push(`-# Runs for ${fmtDurationShort(Number(cfg.dur_ms || 7 * 86400e3))} | ${cfg.auto_category ? `Auto-category (hub + chat) | Announcement: <#${announceCh}>` : `Channel: <#${ev.channel_id}>`}`);
    }
  } else {
    const startMs = ev.starts_at ? new Date(ev.starts_at).getTime() : Date.now() + 3600e3;
    const u = Math.floor(startMs / 1000);
    detailLines.push(`**Starts:** <t:${u}:R> (<t:${u}:F>)`);
    if (cfg.location) detailLines.push(`**Where:** ${cfg.location}`);
    detailLines.push(`**Host:** <@${ev.host_id}>`);
    if (!preview) {
      const going = stats.going || [];
      const maybe = stats.maybe || [];
      const wait = stats.waitlist || [];
      const capStr = cfg.max_seats ? `/${cfg.max_seats}` : '';
      detailLines.push(`**Going (${going.length}${capStr}):** ${going.length ? going.slice(0, 12).map((x) => `<@${x.user_id}>`).join(', ') + (going.length > 12 ? ` +${going.length - 12} more` : '') : 'none yet'}`);
      if (maybe.length) detailLines.push(`**Maybe (${maybe.length}):** ${maybe.slice(0, 8).map((x) => `<@${x.user_id}>`).join(', ')}`);
      if (wait.length) detailLines.push(`**Waitlist (${wait.length}):** ${wait.slice(0, 6).map((x) => `<@${x.user_id}>`).join(', ')}`);
    } else {
      detailLines.push(`-# ${cfg.auto_category ? `Auto-category (info + chat) | Announcement: <#${announceCh}>` : `Channel: <#${ev.channel_id}>`}${cfg.max_seats ? ` | Cap: ${cfg.max_seats}` : ''}`);
    }
  }

  if (ev.mode !== 'live') detailLines.push(`**Host:** <@${ev.host_id}>`);

  const accessBits = [];
  if (cfg.access_role_id) accessBits.push(`access: <@&${cfg.access_role_id}>`);
  if (Array.isArray(cfg.excl_role_ids) && cfg.excl_role_ids.length) {
    accessBits.push(`excluded: ${cfg.excl_role_ids.map((r) => `<@&${r}>`).join(', ')}`);
  }
  if (cfg.exclude_staff) accessBits.push('staff excluded from entering');
  if (preview && cfg.sync_discord !== false) accessBits.push('syncs to Discord Events');
  if (accessBits.length) detailLines.push(`-# ${accessBits.join(' | ')}`);

  let timestampLine = '';
  if (preview) {
    timestampLine = `-# ${ev.mode.toUpperCase()} | ${ev.phase || ev.status}`;
  } else if (ev.mode === 'contest' && ev.phase === 'submissions' && ev.sub_ends_at) {
    const u = Math.floor(new Date(ev.sub_ends_at).getTime() / 1000);
    timestampLine = `-# Entries close <t:${u}:R> (<t:${u}:F>) | id: \`${ev.id}\``;
  } else if (ev.mode === 'contest' && ev.phase === 'voting' && ev.ends_at) {
    const u = Math.floor(new Date(ev.ends_at).getTime() / 1000);
    timestampLine = `-# Voting closes <t:${u}:R> (<t:${u}:F>) | id: \`${ev.id}\``;
  } else if (ev.ends_at) {
    const u = Math.floor(new Date(ev.ends_at).getTime() / 1000);
    timestampLine = `-# ${ev.status === 'ended' ? 'Ended' : 'Ends'} <t:${u}:R> (<t:${u}:F>) | id: \`${ev.id}\``;
  } else if (ev.id) {
    timestampLine = `-# id: \`${ev.id}\``;
  }

  const phaseTag = ev.mode === 'contest'
    ? (ev.phase === 'submissions' ? 'ENTRIES OPEN' : ev.phase === 'voting' ? 'VOTING OPEN' : 'ENDED')
    : (ev.status === 'ended' ? 'ENDED' : ev.mode === 'live' ? 'UPCOMING' : 'LIVE NOW');
  const bannerMedia = origin
    ? cardUrl(origin, {
        anim: 'evcard',
        m: ev.mode,
        t: (ev.title || 'SERVER EVENT').slice(0, 44),
        ph: phaseTag,
        c: fmtHexColor(ev.color).slice(1),
        ...(isCommunityUploadRef(ev.banner_url) ? { art: ev.banner_url } : {}),
        ...(ev.mode === 'contest' ? { s: (ev.description || 'Submit your entry and join the contest').slice(0, 74), pr: (cfg.prize || 'COMMUNITY ENTRIES WELCOME').slice(0, 56) } : {}),
        ...(ev.mode === 'festival' ? { g: `COLLECT ${cfg.stamps_needed || 3} STAMPS`, s: (ev.description || 'JOIN THE SERVER FESTIVAL').slice(0, 74) } : {}),
        ...(ev.mode === 'live' ? { loc: (cfg.location || 'DISCORD SERVER').slice(0, 56) } : {}),
      })
    : '';

  const kids = [];
  if (bannerMedia) kids.push({ type: 12, items: [{ media: { url: bannerMedia } }] });
  const eventDetails = detailLines.join('\n').slice(0, 3400);
  if (eventDetails) kids.push({ type: 10, content: eventDetails });
  if (timestampLine) kids.push({ type: 10, content: timestampLine });

  const top = [];
  if (ev.outside_msg && String(ev.outside_msg).trim()) {
    top.push({
      type: 10,
      content: preview ? `-# outside message preview:\n${String(ev.outside_msg).trim()}` : String(ev.outside_msg).trim(),
    });
  }
  top.push({ type: 17, accent_color: Number(ev.color || 0xffb703), components: kids });

  if (!preview && ev.status === 'active') {
    if (ev.mode === 'contest' && ev.phase === 'submissions') {
      top.push({
        type: 1,
        components: [{ type: 2, style: 1, label: 'Submit Entry', custom_id: `evb:${ev.id}:submit_entry` }],
      });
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

function buildEventDraftView(draft, origin, { subview = 'main', note = '' } = {}) {
  const d = draft.data || {};
  const evLike = {
    id: draft.id,
    mode: draft.mode,
    channel_id: draft.channel_id,
    submit_channel_id: d.submit_channel_id || '',
    review_channel_id: d.review_channel_id || '',
    host_id: draft.creator_id,
    title: d.title || (draft.mode === 'contest' ? 'Fanart Contest' : draft.mode === 'festival' ? 'Server Festival' : 'Community Event'),
    description: d.description || '',
    outside_msg: d.outside_msg || '',
    color: d.color || (draft.mode === 'contest' ? 0xc084fc : draft.mode === 'live' ? 0x38bdf8 : 0xffb703),
    banner_url: d.banner_url || '',
    phase: draft.mode === 'contest' ? 'submissions' : 'active',
    status: 'active',
    starts_at: d.starts_at || new Date(Date.now() + 2 * 3600e3).toISOString(),
    config: d,
  };

  const out = [];
  if (note) out.push({ type: 10, content: `> ${note}` });
  out.push(...buildEventCardComponents(evLike, origin, { preview: true }));

  if (subview === 'channel' || subview === 'submit_channel' || subview === 'review_channel' || subview === 'announcement_channel') {
    const key = subview === 'review_channel' ? 'review' : subview === 'submit_channel' ? 'submit' : subview === 'announcement_channel' ? 'announcement' : 'main';
    const ph = key === 'review'
      ? 'Pick private staff review channel...'
      : key === 'submit'
        ? 'Pick channel where members submit entries...'
        : key === 'announcement'
          ? 'Pick the public event announcement channel...'
          : 'Pick gallery / main event channel...';
    out.push({
      type: 1,
      components: [{
        type: 8,
        custom_id: `evc:${draft.id}:${key}`,
        placeholder: ph,
        channel_types: [0, 5],
      }],
    });
    out.push({
      type: 1,
      components: [{ type: 2, style: 2, label: 'Back', custom_id: `evb:${draft.id}:back` }],
    });
    return out;
  }

  const row1 = [
    { type: 2, style: 2, label: 'Title & details', custom_id: `evm:${draft.id}:title` },
    { type: 2, style: 2, label: draft.mode === 'live' ? 'Date & place' : 'Timing', custom_id: `evm:${draft.id}:time` },
    { type: 2, style: d.auto_category ? 3 : 2, label: d.auto_category ? 'Auto-category: ON' : 'Auto-category: OFF', custom_id: `evb:${draft.id}:autocat` },
  ];
  if (d.auto_category) {
    row1.push({ type: 2, style: 2, label: 'Announcement ch', custom_id: `evb:${draft.id}:announcement_channel` });
  }
  if (!d.auto_category) {
    row1.push({ type: 2, style: 2, label: draft.mode === 'contest' ? 'Gallery ch' : 'Main ch', custom_id: `evb:${draft.id}:channel` });
    if (draft.mode === 'contest') {
      row1.push({ type: 2, style: 2, label: 'Submit ch', custom_id: `evb:${draft.id}:submit_channel` });
    }
  }
  out.push({ type: 1, components: row1 });

  const opts = [
    { label: 'Outside ping & message', value: 'outside', description: 'role ping and text shown above the card' },
    { label: 'Channel access & excluded roles', value: 'access', description: 'who can view channels, excluded roles, extra staff role' },
    { label: d.exclude_staff ? 'Exclude staff from entering: ON' : 'Exclude staff from entering: OFF', value: 'exstaff', description: 'stop mods/admins from entering (they can still judge)' },
    { label: d.sync_discord !== false ? 'Sync to Discord Events: ON' : 'Sync to Discord Events: OFF', value: 'sync_toggle', description: 'also list this in Discord sidebar Server Events' },
    { label: 'Artwork & color', value: 'images', description: 'upload artwork from your phone gallery and choose an accent color' },
    ...(d.banner_url ? [{ label: 'Clear uploaded artwork', value: 'clear_images', description: 'revert back to the bright default poster' }] : []),
  ];
  if (draft.mode === 'contest') {
    if (!d.auto_category) {
      opts.push({ label: 'Pick staff review channel', value: 'pick_review', description: 'private channel where staff approve entries' });
    }
    opts.push(
      { label: 'Voting & judging rules', value: 'voting', description: 'community / judges / hybrid, max votes, anonymous' },
      { label: 'Prize & winner role', value: 'prize', description: 'prize text and optional winner role id' },
      { label: 'Link to a festival', value: 'festival', description: 'award a stamp to approved entries' },
    );
  } else if (draft.mode === 'festival') {
    opts.push(
      { label: 'Roles & stamp goal', value: 'prize', description: 'festival ping role, reward role, stamps needed' },
    );
  } else {
    opts.push(
      { label: 'Seat cap & waitlist', value: 'cap', description: 'optional attendee limit with auto-waitlist' },
      { label: 'Link to a festival', value: 'festival', description: 'award a stamp when members RSVP Going' },
    );
  }

  out.push({
    type: 1,
    components: [{
      type: 3,
      custom_id: `evs:${draft.id}`,
      placeholder: 'More event options...',
      options: opts,
    }],
  });

  out.push({
    type: 1,
    components: [
      { type: 2, style: 1, label: 'Publish event', custom_id: `evb:${draft.id}:launch` },
      { type: 2, style: 4, label: 'Cancel', custom_id: `evb:${draft.id}:cancel` },
    ],
  });

  return out;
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
    body: {
      flags: V2_FLAG,
      components: buildEntryCardComponents(ev, entry, opts),
      allowed_mentions: { parse: [] },
    },
  });
  if (firstTry.ok) return;

  const cur = await discordApi(`/channels/${ev.channel_id}/messages/${entry.gallery_msg_id}`);
  const liveUrl = cur.ok ? extractMediaUrl(cur.data) : '';
  if (!liveUrl) return;
  await discordApi(`/channels/${ev.channel_id}/messages/${entry.gallery_msg_id}`, {
    method: 'PATCH',
    body: {
      flags: V2_FLAG,
      components: buildEntryCardComponents(ev, entry, { ...opts, mediaUrl: liveUrl }),
      allowed_mentions: { parse: [] },
    },
  }).catch(() => {});
}

async function advanceEventPhase(ev, origin) {
  if (ev.status !== 'active') return { msg: 'event is already finished.' };

  if (ev.mode === 'contest' && ev.phase === 'submissions') {
    const locked = await sb(`server_events?id=eq.${encodeURIComponent(ev.id)}&phase=eq.submissions`, {
      method: 'PATCH',
      prefer: 'return=representation',
      body: { phase: 'voting' },
    });
    if (!locked || !locked.length) return { msg: 'already moved to voting.' };
    const fresh = locked[0];

    if (fresh.submit_channel_id && fresh.category_id) {
      const targetOverwriteId = fresh.config?.access_role_id || fresh.guild_id;
      await discordApi(`/channels/${fresh.submit_channel_id}/permissions/${targetOverwriteId}`, {
        method: 'PUT',
        body: { type: 0, allow: String(P_VIEW | P_HISTORY), deny: String(P_SEND | P_SLASH) },
      }).catch(() => {});
    }

    const approvedEntries = await sb(`event_entries?event_id=eq.${encodeURIComponent(fresh.id)}&status=eq.approved&order=entry_num.asc&select=*`);
    for (const entry of (approvedEntries || [])) {
      await patchGalleryEntryMessage(fresh, entry, { voteCount: 0, showButtons: true });
    }

    if (fresh.message_id) {
      await discordApi(`/channels/${fresh.message_channel_id || fresh.channel_id}/messages/${fresh.message_id}`, {
        method: 'PATCH',
        body: { flags: V2_FLAG, components: buildEventCardComponents(fresh, origin), allowed_mentions: { parse: [] } },
      }).catch(() => {});
    }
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
    return { msg: `moved **${fresh.title}** to voting.` };
  }

  const locked = await sb(`server_events?id=eq.${encodeURIComponent(ev.id)}&status=eq.active`, {
    method: 'PATCH',
    prefer: 'return=representation',
    body: { status: 'ended', phase: 'ended' },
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

    const podiumKids = [{ type: 10, content: pLines.join('\n') }];
    if (podium.length && origin) {
      const pUrl = cardUrl(origin, {
        anim: 'podium',
        t: fresh.title.slice(0, 30),
        ...(podium[0] ? { p1: `${podium[0].username}|${fmtScore(podium[0])}` } : {}),
        ...(podium[1] ? { p2: `${podium[1].username}|${fmtScore(podium[1])}` } : {}),
        ...(podium[2] ? { p3: `${podium[2].username}|${fmtScore(podium[2])}` } : {}),
      });
      podiumKids.push({ type: 12, items: [{ media: { url: pUrl } }] });
    }

    await discordApi(`/channels/${fresh.channel_id}/messages`, {
      method: 'POST',
      body: {
        flags: V2_FLAG,
        components: [{ type: 17, accent_color: Number(fresh.color || 0xffb703), components: podiumKids }],
        allowed_mentions: { users: podium.map((p) => p.user_id) },
      },
    }).catch(() => {});
  }

  if (fresh.message_id) {
    let stats = {};
    if (fresh.mode === 'live') {
      const rsvps = await sb(`event_rsvps?event_id=eq.${encodeURIComponent(fresh.id)}&select=*`);
      stats = {
        going: (rsvps || []).filter((r) => r.choice === 'going'),
        maybe: (rsvps || []).filter((r) => r.choice === 'maybe'),
        waitlist: (rsvps || []).filter((r) => r.choice === 'waitlist'),
      };
    }
    await discordApi(`/channels/${fresh.message_channel_id || fresh.channel_id}/messages/${fresh.message_id}`, {
      method: 'PATCH',
      body: { flags: V2_FLAG, components: buildEventCardComponents(fresh, origin, { stats }), allowed_mentions: { parse: [] } },
    }).catch(() => {});
  }

  return { msg: `ended **${fresh.title}**.` };
}

// =====================================================================
// BACKGROUND TICK (Called by existing 5-min ?spawn= cron!)
// =====================================================================
export async function runCommunityTick(origin) {
  const nowIso = new Date().toISOString();
  const report = { giveawaysEnded: 0, eventsUpdated: 0, remindersSent: 0 };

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
      const locked = await sb(`mod_reminders?id=eq.${encodeURIComponent(r.id)}&status=eq.pending`, {
        method: 'PATCH',
        prefer: 'return=representation',
        body: { status: 'sent' },
      });
      if (!locked || !locked.length) continue;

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
      report.remindersSent++;
    }
  } catch {}

  return report;
}

// =====================================================================
// MAIN INTERACTION HANDLER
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

      if (sub === 'create') {
        const draftId = sid();
        let data = {
          title: opts.title || opts.reward || 'Giveaway',
          description: '',
          reward: opts.reward || 'TBA',
          duration_ms: parseDurationMs(opts.duration || '2d') || 2 * 86400e3,
          winner_count: Number(opts.winners || 1),
          host_id: uid,
          outside_msg: '',
          color: 0xffb703,
          thumb_url: '',
          banner_url: '',
          mystery: false,
          show_participants: true,
          exclude_staff: false,
          req_role_id: '',
          excl_role_ids: [],
          bonus_roles: {},
          festival_id: '',
        };
        let note = '';
        if (opts.preset) {
          const pRows = await sb(`giveaway_presets?guild_id=eq.${encodeURIComponent(guildId)}&name=eq.${encodeURIComponent(opts.preset.trim().toLowerCase())}&select=*`);
          if (pRows && pRows[0]?.data) {
            data = { ...data, ...pRows[0].data };
            if (opts.reward) data.reward = opts.reward;
            if (opts.title) data.title = opts.title;
            if (opts.winners) data.winner_count = Number(opts.winners);
            if (opts.duration && parseDurationMs(opts.duration)) data.duration_ms = parseDurationMs(opts.duration);
            note = `loaded preset "${opts.preset.trim().toLowerCase()}"`;
          } else {
            note = `couldn't find preset "${opts.preset}"`;
          }
        }
        const draft = { id: draftId, guild_id: guildId, creator_id: uid, channel_id: opts.channel || ix.channel_id, data };
        await sb('giveaway_drafts', { method: 'POST', body: draft });
        return v2Reply(buildGiveawayDraftView(draft, origin, { note }), { ephemeral: true, allowedMentions: { parse: [] } });
      }

      if (sub === 'list') {
        const rows = await sb(`giveaways?guild_id=eq.${encodeURIComponent(guildId)}&order=created_at.desc&limit=10`);
        if (!rows || !rows.length) return textReply('no giveaways yet.');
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
        return textReply(`ended **${g.title}** and posted the winners.`);
      }

      if (sub === 'reroll') {
        const rows = await sb(`giveaways?id=eq.${encodeURIComponent(opts.id.trim())}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'ended') return textReply('only ended giveaways can be rerolled.');
        const entryRows = await sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(g.id)}&select=user_id,weight`);
        const past = new Set(Array.isArray(g.past_winners) ? g.past_winners : []);
        const freshW = pickWeightedWinners(entryRows || [], Number(opts.count || 1), past);
        if (!freshW.length) return textReply('no other eligible entrants left to reroll.');
        const nextPast = [...past, ...freshW];
        await sb(`giveaways?id=eq.${encodeURIComponent(g.id)}`, { method: 'PATCH', body: { winners: freshW, past_winners: nextPast, paid_by: null, paid_at: null } });
        g.winners = freshW;
        g.paid_by = null;
        if (g.message_id) {
          await discordApi(`/channels/${g.channel_id}/messages/${g.message_id}`, {
            method: 'PATCH',
            body: { flags: V2_FLAG, components: buildGiveawayCardComponents(g, origin, { entryCount: (entryRows || []).length }), allowed_mentions: { parse: [] } },
          }).catch(() => {});
        }
        await discordApi(`/channels/${g.channel_id}/messages`, {
          method: 'POST',
          body: {
            flags: V2_FLAG,
            components: [{ type: 10, content: `rerolled! new winner${freshW.length > 1 ? 's' : ''}: ${freshW.map((w) => `<@${w}>`).join(', ')} for **${g.reward}**` }],
            allowed_mentions: { users: freshW },
            ...(g.message_id ? { message_reference: { message_id: g.message_id, fail_if_not_exists: false } } : {}),
          },
        });
        return textReply(`rerolled: ${freshW.map((w) => `<@${w}>`).join(', ')}`);
      }

      if (sub === 'cancel') {
        const rows = await sb(`giveaways?id=eq.${encodeURIComponent(opts.id.trim())}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') return textReply('active giveaway not found.');
        await sb(`giveaways?id=eq.${encodeURIComponent(g.id)}`, { method: 'PATCH', body: { status: 'cancelled' } });
        g.status = 'cancelled';
        if (g.message_id) {
          await discordApi(`/channels/${g.channel_id}/messages/${g.message_id}`, {
            method: 'PATCH',
            body: { flags: V2_FLAG, components: buildGiveawayCardComponents(g, origin), allowed_mentions: { parse: [] } },
          }).catch(() => {});
        }
        return textReply(`cancelled **${g.title}**.`);
      }
    }

    if (cmd === 'event') {
      if (!isStaff(ix)) return textReply('mods and admins only.');
      if (sub === 'list') {
        const rows = await sb(`server_events?guild_id=eq.${encodeURIComponent(guildId)}&status=eq.active&order=created_at.desc&limit=12`);
        if (!rows || !rows.length) return textReply('no active events right now.');
        const lines = rows.map((e) => {
          const t = e.mode === 'live' && e.starts_at
            ? `starts <t:${Math.floor(new Date(e.starts_at).getTime() / 1000)}:R>`
            : e.ends_at ? `ends <t:${Math.floor(new Date(e.ends_at).getTime() / 1000)}:R>` : '';
          return `\`${e.id}\` **${e.title}** (${e.mode} - ${e.phase}) in <#${e.channel_id}> ${t}`;
        });
        return textReply(`### Active events\n${lines.join('\n')}`);
      }

      if (sub === 'create') {
        const draftId = sid();
        const mode = opts.mode || 'contest';
        const data = {
          title: opts.title || (mode === 'contest' ? 'Fanart Contest' : mode === 'festival' ? 'Server Festival' : 'Community Night'),
          description: '',
          outside_msg: '',
          color: mode === 'contest' ? 0xc084fc : mode === 'live' ? 0x38bdf8 : 0xffb703,
          banner_url: '',
          auto_category: mode === 'contest' && !opts.channel,
          submit_channel_id: '',
          review_channel_id: '',
          access_role_id: '',
          excl_role_ids: [],
          extra_staff_role_id: '',
          exclude_staff: mode === 'contest',
          sub_ms: 3 * 86400e3,
          vote_ms: 2 * 86400e3,
          dur_ms: 7 * 86400e3,
          starts_at: new Date(Date.now() + 2 * 3600e3).toISOString(),
          live_dur_ms: 2 * 3600e3,
          location: '',
          voting_mode: 'community',
          max_votes: 3,
          anonymous: true,
          hide_counts: false,
          prize: '',
          winner_role_id: '',
          ping_role_id: '',
          reward_role_id: '',
          stamps_needed: 3,
          max_seats: 0,
          sync_discord: true,
          festival_id: '',
        };
        const draft = { id: draftId, guild_id: guildId, creator_id: uid, channel_id: opts.channel || ix.channel_id, mode, data };
        await sb('event_drafts', { method: 'POST', body: draft });
        return v2Reply(buildEventDraftView(draft, origin), { ephemeral: true, allowedMentions: { parse: [] } });
      }

      if (sub === 'advance') {
        const rows = await sb(`server_events?id=eq.${encodeURIComponent(opts.id.trim())}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`);
        const ev = rows && rows[0];
        if (!ev) return textReply('event not found.');
        const res = await advanceEventPhase(ev, origin);
        return textReply(res.msg);
      }

      if (sub === 'cancel') {
        const rows = await sb(`server_events?id=eq.${encodeURIComponent(opts.id.trim())}&guild_id=eq.${encodeURIComponent(guildId)}&select=*`);
        const ev = rows && rows[0];
        if (!ev || ev.status !== 'active') return textReply('active event not found.');
        await sb(`server_events?id=eq.${encodeURIComponent(ev.id)}`, { method: 'PATCH', body: { status: 'cancelled', phase: 'ended' } });
        if (ev.discord_event_id) {
          await discordApi(`/guilds/${guildId}/scheduled-events/${ev.discord_event_id}`, { method: 'DELETE' }).catch(() => {});
        }
        return textReply(`cancelled **${ev.title}**.`);
      }
    }

    if (cmd === 'remind') {
      if (!isStaff(ix)) return textReply('mods and admins only.');

      if (sub === 'add') {
        const fireMs = parseWhenMs(opts.when);
        if (!fireMs || fireMs < Date.now() + 30_000) {
          return textReply('couldn\'t read that time (needs to be in the future). try something like `2d 4h`, `45m`, or `2027-01-15 18:00` (IST).');
        }
        const remId = sid();
        const chId = opts.channel || ix.channel_id;
        await sb('mod_reminders', {
          method: 'POST',
          body: {
            id: remId,
            guild_id: guildId,
            channel_id: chId,
            creator_id: uid,
            title: String(opts.title || '').slice(0, 120),
            message: String(opts.message || '').slice(0, 3000),
            ping_role_id: opts.ping_role || null,
            image_url: validUrl(opts.image_url) ? opts.image_url.trim() : null,
            fire_at: new Date(fireMs).toISOString(),
            status: 'pending',
          },
        });
        const u = Math.floor(fireMs / 1000);
        return textReply(`saved reminder \`${remId}\` for <t:${u}:F> (<t:${u}:R>) in <#${chId}>.`);
      }

      if (sub === 'list') {
        const rows = await sb(`mod_reminders?guild_id=eq.${encodeURIComponent(guildId)}&status=eq.pending&order=fire_at.asc&limit=15`);
        if (!rows || !rows.length) return textReply('no pending reminders.');
        const lines = rows.map((r) => {
          const u = Math.floor(new Date(r.fire_at).getTime() / 1000);
          return `\`${r.id}\` <t:${u}:R> (<t:${u}:f>) in <#${r.channel_id}> - **${r.title || r.message.slice(0, 40)}**`;
        });
        return textReply(`### Scheduled reminders\n${lines.join('\n')}`);
      }

      if (sub === 'edit') {
        const rows = await sb(`mod_reminders?id=eq.${encodeURIComponent(opts.id.trim())}&guild_id=eq.${encodeURIComponent(guildId)}&status=eq.pending&select=*`);
        const r = rows && rows[0];
        if (!r) return textReply('pending reminder not found.');
        const patch = {};
        if (opts.when) {
          const ms = parseWhenMs(opts.when);
          if (!ms || ms < Date.now() + 30_000) return textReply('invalid future date/time.');
          patch.fire_at = new Date(ms).toISOString();
        }
        if (opts.message) patch.message = String(opts.message).slice(0, 3000);
        if (opts.title !== undefined) patch.title = String(opts.title).slice(0, 120);
        if (!Object.keys(patch).length) return textReply('pass at least one field to change (`when`, `message`, or `title`).');
        await sb(`mod_reminders?id=eq.${encodeURIComponent(r.id)}`, { method: 'PATCH', body: patch });
        return textReply(`updated reminder \`${r.id}\`.`);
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

  // ======================== BUTTONS & SELECT MENUS ========================
  if (ix.type === 3) {
    const parts = String(ix.data.custom_id || '').split(':');
    const p = parts[0];

    if (p === 'gwm') {
      const [, draftId, field] = parts;
      const rows = await sb(`giveaway_drafts?id=eq.${encodeURIComponent(draftId)}&select=*`);
      const draft = rows && rows[0];
      if (!draft || draft.creator_id !== uid) return textReply('this builder expired.');
      const d = draft.data || {};
      if (field === 'title') {
        return showModal(`gwmod:${draftId}:title`, 'Title & description', [
          { id: 'title', label: 'Title', value: d.title || '', max: 120 },
          { id: 'desc', label: 'Description (optional)', value: d.description || '', long: true, required: false, max: 1000 },
        ]);
      }
      if (field === 'duration') {
        return showModal(`gwmod:${draftId}:duration`, 'Giveaway duration', [
          { id: 'dur', label: 'How long? (e.g. 2d, 12h, 45m)', value: fmtDurationShort(d.duration_ms || 172800000), max: 40 },
        ]);
      }
      if (field === 'reward') {
        return showModal(`gwmod:${draftId}:reward`, 'Prize / reward', [
          { id: 'reward', label: 'What does the winner get?', value: d.reward || '', long: true, max: 250 },
        ]);
      }
      if (field === 'winners') {
        return showModal(`gwmod:${draftId}:winners`, 'Number of winners', [
          { id: 'winners', label: 'Winners (1 to 20)', value: String(d.winner_count || 1), max: 4 },
        ]);
      }
    }

    if (p === 'gws') {
      const draftId = parts[1];
      const val = ix.data?.values?.[0];
      const rows = await sb(`giveaway_drafts?id=eq.${encodeURIComponent(draftId)}&select=*`);
      const draft = rows && rows[0];
      if (!draft || draft.creator_id !== uid) return textReply('this builder expired.');
      const d = draft.data || {};

      if (val === 'outside') {
        return showModal(`gwmod:${draftId}:outside`, 'Outside ping & message', [
          { id: 'outside', label: 'Text & role pings above the card', value: d.outside_msg || '', long: true, required: false, placeholder: 'e.g. <@&ROLE_ID> new giveaway!', max: 600 },
        ]);
      }
      if (val === 'host') {
        return showModal(`gwmod:${draftId}:host`, 'Giveaway host', [
          { id: 'host', label: 'Host user ID (leave empty for yourself)', value: d.host_id || uid, required: false, max: 30 },
        ]);
      }
      if (val === 'reqs') {
        const bonusStr = Object.entries(d.bonus_roles || {}).map(([r, m]) => `${r}:${m}`).join(', ');
        const exclStr = Array.isArray(d.excl_role_ids) ? d.excl_role_ids.join(', ') : '';
        return showModal(`gwmod:${draftId}:reqs`, 'Requirements & excluded roles', [
          { id: 'req', label: 'Required role ID (optional)', value: d.req_role_id || '', required: false, max: 30 },
          { id: 'excl', label: 'Excluded role IDs (comma separated)', value: exclStr, required: false, placeholder: 'ROLE_ID_1, ROLE_ID_2', max: 200 },
          { id: 'bonus', label: 'Bonus roles (ROLE_ID:2, comma separated)', value: bonusStr, required: false, placeholder: '123456789:2', max: 200 },
        ]);
      }
      if (val === 'images') {
        return showModal(`gwmod:${draftId}:images`, 'Card artwork', [
          { id: 'banner_file', label: 'Custom poster artwork (optional)', description: 'Choose an image from your phone gallery.', kind: 'upload', required: false },
          { id: 'thumb_file', label: 'Small thumbnail (optional)', description: 'Choose a second image from your phone gallery.', kind: 'upload', required: false },
        ]);
      }
      if (val === 'color') {
        return showModal(`gwmod:${draftId}:color`, 'Card accent color', [
          { id: 'color', label: 'Choose an accent color', kind: 'color', value: fmtHexColor(d.color) },
        ]);
      }
      if (val === 'festival') {
        return showModal(`gwmod:${draftId}:festival`, 'Link to a festival', [
          { id: 'fest', label: 'Festival ID from /event list (blank=none)', value: d.festival_id || '', required: false, max: 20 },
        ]);
      }
      if (val === 'save_preset') {
        return showModal(`gwmod:${draftId}:save_preset`, 'Save giveaway preset', [
          { id: 'name', label: 'Preset name (e.g. holiday, nitro)', placeholder: 'holiday', max: 30 },
        ]);
      }
      if (val === 'exstaff') {
        d.exclude_staff = !d.exclude_staff;
        await sb(`giveaway_drafts?id=eq.${encodeURIComponent(draftId)}`, { method: 'PATCH', body: { data: d } });
        return v2Update(buildGiveawayDraftView(draft, origin, { note: `exclude staff ${d.exclude_staff ? 'on' : 'off'}` }), { allowedMentions: { parse: [] } });
      }
      if (val === 'mystery') {
        d.mystery = !d.mystery;
        await sb(`giveaway_drafts?id=eq.${encodeURIComponent(draftId)}`, { method: 'PATCH', body: { data: d } });
        return v2Update(buildGiveawayDraftView(draft, origin, { note: `mystery mode ${d.mystery ? 'on' : 'off'}` }), { allowedMentions: { parse: [] } });
      }
      if (val === 'participants') {
        d.show_participants = d.show_participants === false;
        await sb(`giveaway_drafts?id=eq.${encodeURIComponent(draftId)}`, { method: 'PATCH', body: { data: d } });
        return v2Update(buildGiveawayDraftView(draft, origin, { note: `participants button ${d.show_participants ? 'shown' : 'hidden'}` }), { allowedMentions: { parse: [] } });
      }
      if (val === 'clear_images') {
        d.banner_url = '';
        d.thumb_url = '';
        await sb(`giveaway_drafts?id=eq.${encodeURIComponent(draftId)}`, { method: 'PATCH', body: { data: d } });
        return v2Update(buildGiveawayDraftView(draft, origin, { note: 'cleared uploaded images (using default poster)' }), { allowedMentions: { parse: [] } });
      }
      if (val === 'load_preset') {
        const presets = await sb(`giveaway_presets?guild_id=eq.${encodeURIComponent(guildId)}&select=*&order=name.asc`);
        return v2Update(buildGiveawayDraftView(draft, origin, { mode: 'load_preset', presets: presets || [] }), { allowedMentions: { parse: [] } });
      }
    }

    if (p === 'gwc') {
      const draftId = parts[1];
      const chId = ix.data?.values?.[0];
      const rows = await sb(`giveaway_drafts?id=eq.${encodeURIComponent(draftId)}&select=*`);
      const draft = rows && rows[0];
      if (!draft || draft.creator_id !== uid) return textReply('this builder expired.');
      draft.channel_id = chId || draft.channel_id;
      await sb(`giveaway_drafts?id=eq.${encodeURIComponent(draftId)}`, { method: 'PATCH', body: { channel_id: draft.channel_id } });
      return v2Update(buildGiveawayDraftView(draft, origin, { note: `channel set to <#${draft.channel_id}>` }), { allowedMentions: { parse: [] } });
    }

    if (p === 'gwpr') {
      const draftId = parts[1];
      const presetName = ix.data?.values?.[0];
      const [dRows, pRows] = await Promise.all([
        sb(`giveaway_drafts?id=eq.${encodeURIComponent(draftId)}&select=*`),
        sb(`giveaway_presets?guild_id=eq.${encodeURIComponent(guildId)}&name=eq.${encodeURIComponent(presetName)}&select=*`),
      ]);
      const draft = dRows && dRows[0];
      if (!draft || draft.creator_id !== uid) return textReply('this builder expired.');
      if (pRows && pRows[0]?.data) {
        draft.data = { ...draft.data, ...pRows[0].data };
        await sb(`giveaway_drafts?id=eq.${encodeURIComponent(draftId)}`, { method: 'PATCH', body: { data: draft.data } });
      }
      return v2Update(buildGiveawayDraftView(draft, origin, { note: `loaded preset "${presetName}"` }), { allowedMentions: { parse: [] } });
    }

    if (p === 'gwb') {
      const [, draftId, act] = parts;
      if (act === 'launch') {
        const claimed = await sb(`giveaway_drafts?id=eq.${encodeURIComponent(draftId)}&creator_id=eq.${encodeURIComponent(uid)}`, {
          method: 'DELETE',
          prefer: 'return=representation',
        });
        const draft = claimed && claimed[0];
        if (!draft) return textReply('already launched or expired.');

        const d = draft.data || {};
        const gwId = sid();
        const endsAt = new Date(Date.now() + Math.max(60_000, Number(d.duration_ms || 2 * 86400e3))).toISOString();
        const gw = {
          id: gwId,
          guild_id: guildId,
          channel_id: draft.channel_id,
          host_id: d.host_id || uid,
          creator_id: uid,
          title: d.title || d.reward || 'Giveaway',
          description: d.description || '',
          reward: d.reward || 'TBA',
          winner_count: Math.max(1, Math.min(20, Number(d.winner_count || 1))),
          outside_msg: d.outside_msg || '',
          color: Number(d.color || 0xffb703),
          thumb_url: (isCommunityUploadRef(d.thumb_url) || validUrl(d.thumb_url)) ? String(d.thumb_url).trim() : null,
          banner_url: (isCommunityUploadRef(d.banner_url) || validUrl(d.banner_url)) ? String(d.banner_url).trim() : null,
          mystery: Boolean(d.mystery),
          show_participants: d.show_participants !== false,
          exclude_staff: Boolean(d.exclude_staff),
          req_role_id: d.req_role_id || null,
          excl_role_ids: Array.isArray(d.excl_role_ids) ? d.excl_role_ids : [],
          bonus_roles: d.bonus_roles || {},
          festival_id: d.festival_id || null,
          winners: [],
          past_winners: [],
          ends_at: endsAt,
          status: 'active',
        };
        const posted = await discordApi(`/channels/${gw.channel_id}/messages`, {
          method: 'POST',
          body: {
            flags: V2_FLAG,
            components: buildGiveawayCardComponents(gw, origin, { entryCount: 0 }),
            allowed_mentions: buildAllowedMentions(gw.outside_msg),
          },
        });
        if (!posted.ok) {
          await sb('giveaway_drafts', { method: 'POST', body: draft }).catch(() => {});
          return v2Update(buildGiveawayDraftView(draft, origin, { note: `couldn't post in <#${gw.channel_id}> (Discord ${posted.status}). check permissions or image urls.` }), { allowedMentions: { parse: [] } });
        }
        gw.message_id = posted.data.id;
        await sb('giveaways', { method: 'POST', body: gw });
        return v2Update([{ type: 10, content: `launched giveaway \`${gwId}\` in <#${gw.channel_id}>!` }], { allowedMentions: { parse: [] } });
      }

      const rows = await sb(`giveaway_drafts?id=eq.${encodeURIComponent(draftId)}&select=*`);
      const draft = rows && rows[0];
      if (!draft || draft.creator_id !== uid) return textReply('this builder expired.');
      if (act === 'back') return v2Update(buildGiveawayDraftView(draft, origin), { allowedMentions: { parse: [] } });
      if (act === 'channel') return v2Update(buildGiveawayDraftView(draft, origin, { mode: 'channel' }), { allowedMentions: { parse: [] } });
      if (act === 'cancel') {
        await sb(`giveaway_drafts?id=eq.${encodeURIComponent(draftId)}`, { method: 'DELETE' }).catch(() => {});
        return v2Update([{ type: 10, content: 'cancelled.' }], { allowedMentions: { parse: [] } });
      }
    }

    if (p === 'gwe') {
      const gwId = parts[1];
      const rows = await sb(`giveaways?id=eq.${encodeURIComponent(gwId)}&select=*`);
      const g = rows && rows[0];
      if (!g || g.status !== 'active') return textReply('that giveaway already ended.');
      if (new Date(g.ends_at).getTime() <= Date.now()) {
        await finishGiveaway(g, origin);
        return textReply('that giveaway just ended!');
      }
      if (g.exclude_staff && isStaff(ix)) return textReply('staff are excluded from entering this giveaway.');
      const exclIds = Array.isArray(g.excl_role_ids) ? g.excl_role_ids : [];
      if (exclIds.some((r) => memberRoles.includes(r))) return textReply('your role is excluded from this giveaway.');
      if (g.req_role_id && !memberRoles.includes(g.req_role_id)) return textReply(`you need <@&${g.req_role_id}> to enter this one.`);

      let weight = 1;
      for (const [rid, mult] of Object.entries(g.bonus_roles || {})) {
        if (memberRoles.includes(rid)) weight = Math.max(weight, Number(mult || 1));
      }

      const existing = await sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(gwId)}&user_id=eq.${encodeURIComponent(uid)}&select=user_id`);
      let replyTxt = '';
      if (existing && existing.length) {
        await sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(gwId)}&user_id=eq.${encodeURIComponent(uid)}`, { method: 'DELETE' });
        replyTxt = 'removed your entry from this giveaway.';
      } else {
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
        await discordApi(`/channels/${g.channel_id}/messages/${g.message_id}`, {
          method: 'PATCH',
          body: { flags: V2_FLAG, components: buildGiveawayCardComponents(g, origin, { entryCount: count }), allowed_mentions: { parse: [] } },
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
      const [gRows, entRows] = await Promise.all([
        sb(`giveaways?id=eq.${encodeURIComponent(gwId)}&select=*`),
        sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(gwId)}&select=user_id,weight`),
      ]);
      const g = gRows && gRows[0];
      if (!g || g.status !== 'ended') return textReply('giveaway must be ended first.');
      const past = new Set(Array.isArray(g.past_winners) ? g.past_winners : []);
      const freshW = pickWeightedWinners(entRows || [], 1, past);
      if (!freshW.length) return textReply('no other entrants left to pick.');
      const nextPast = [...past, ...freshW];
      await sb(`giveaways?id=eq.${encodeURIComponent(gwId)}`, { method: 'PATCH', body: { winners: freshW, past_winners: nextPast, paid_by: null, paid_at: null } });
      g.winners = freshW;
      g.paid_by = null;
      await discordApi(`/channels/${g.channel_id}/messages`, {
        method: 'POST',
        body: {
          flags: V2_FLAG,
          components: [{ type: 10, content: `rerolled! new winner: <@${freshW[0]}> for **${g.reward}**` }],
          allowed_mentions: { users: freshW },
          ...(g.message_id ? { message_reference: { message_id: g.message_id, fail_if_not_exists: false } } : {}),
        },
      });
      return v2Update(buildGiveawayCardComponents(g, origin, { entryCount: (entRows || []).length }), { allowedMentions: { parse: [] } });
    }

    if (p === 'gwpd') {
      if (!isStaff(ix)) return textReply('mods and admins only.');
      const gwId = parts[1];
      const [gRows, entRows] = await Promise.all([
        sb(`giveaways?id=eq.${encodeURIComponent(gwId)}&select=*`),
        sb(`giveaway_entries?giveaway_id=eq.${encodeURIComponent(gwId)}&select=user_id`),
      ]);
      const g = gRows && gRows[0];
      if (!g) return textReply('giveaway not found.');
      await sb(`giveaways?id=eq.${encodeURIComponent(gwId)}`, { method: 'PATCH', body: { paid_by: uid, paid_at: new Date().toISOString() } });
      g.paid_by = uid;
      return v2Update(buildGiveawayCardComponents(g, origin, { entryCount: (entRows || []).length }), { allowedMentions: { parse: [] } });
    }

    if (p === 'evm') {
      const [, draftId, field] = parts;
      const rows = await sb(`event_drafts?id=eq.${encodeURIComponent(draftId)}&select=*`);
      const draft = rows && rows[0];
      if (!draft || draft.creator_id !== uid) return textReply('this builder expired.');
      const d = draft.data || {};
      if (field === 'title') {
        return showModal(`evmod:${draftId}:title`, 'Event title & details', [
          { id: 'title', label: 'Event name', value: d.title || '', max: 100 },
          { id: 'desc', label: 'Details / rules / schedule', value: d.description || '', long: true, required: false, max: 1500 },
        ]);
      }
      if (field === 'time') {
        if (draft.mode === 'contest') {
          return showModal(`evmod:${draftId}:time`, 'Contest timing', [
            { id: 'sub', label: 'Submissions open for (e.g. 3d, 48h)', value: fmtDurationShort(d.sub_ms || 3 * 86400e3), max: 30 },
            { id: 'vote', label: 'Voting open for (e.g. 2d, 24h)', value: fmtDurationShort(d.vote_ms || 2 * 86400e3), max: 30 },
          ]);
        }
        if (draft.mode === 'festival') {
          return showModal(`evmod:${draftId}:time`, 'Festival length', [
            { id: 'dur', label: 'Runs for (e.g. 7d, 3d 12h)', value: fmtDurationShort(d.dur_ms || 7 * 86400e3), max: 30 },
          ]);
        }
        return showModal(`evmod:${draftId}:time`, 'Date, duration & place', [
          { id: 'start', label: 'Start time (IST: 2027-01-15 20:00 or 4h)', placeholder: '2027-01-15 20:00 or 4h', max: 40 },
          { id: 'dur', label: 'Duration (e.g. 2h)', value: fmtDurationShort(d.live_dur_ms || 2 * 3600e3), max: 20 },
          { id: 'loc', label: 'Where? (e.g. #the-nest or VC name)', value: d.location || '', required: false, max: 100 },
        ]);
      }
    }

    if (p === 'evs') {
      const draftId = parts[1];
      const val = ix.data?.values?.[0];
      const rows = await sb(`event_drafts?id=eq.${encodeURIComponent(draftId)}&select=*`);
      const draft = rows && rows[0];
      if (!draft || draft.creator_id !== uid) return textReply('this builder expired.');
      const d = draft.data || {};

      if (val === 'outside') {
        return showModal(`evmod:${draftId}:outside`, 'Outside ping & message', [
          { id: 'outside', label: 'Pings & text above the card', value: d.outside_msg || '', long: true, required: false, placeholder: '<@&ROLE_ID> new event!', max: 600 },
        ]);
      }
      if (val === 'access') {
        return showModal(`evmod:${draftId}:access`, 'Channel access & exclusions', [
          { id: 'acc', label: 'Who can access? Role ID (blank=@everyone)', value: d.access_role_id || '', required: false, max: 30 },
          { id: 'excl', label: 'Excluded role IDs (comma separated)', value: (d.excl_role_ids || []).join(', '), required: false, placeholder: 'ROLE_ID_1, ROLE_ID_2', max: 200 },
          { id: 'staff', label: 'Extra staff role ID for review channel', value: d.extra_staff_role_id || '', required: false, max: 30 },
        ]);
      }
      if (val === 'images') {
        return showModal(`evmod:${draftId}:images`, 'Poster artwork & color', [
          { id: 'banner_file', label: 'Custom poster artwork (optional)', description: 'Choose an image from your phone gallery.', kind: 'upload', required: false },
          { id: 'color', label: 'Choose an accent color', kind: 'color', value: fmtHexColor(d.color) },
        ]);
      }
      if (val === 'voting') {
        return showModal(`evmod:${draftId}:voting`, 'Contest voting setup', [
          { id: 'mode', label: 'Mode: community, judges, or hybrid', value: d.voting_mode || 'community', max: 20 },
          { id: 'maxv', label: 'Max votes per member (e.g. 3)', value: String(d.max_votes || 3), max: 4 },
          { id: 'anon', label: 'Hide artist names until end? (yes/no)', value: d.anonymous === false ? 'no' : 'yes', max: 5 },
          { id: 'hide', label: 'Hide live vote counts? (yes/no)', value: d.hide_counts ? 'yes' : 'no', max: 5 },
        ]);
      }
      if (val === 'prize') {
        if (draft.mode === 'festival') {
          return showModal(`evmod:${draftId}:prize`, 'Festival roles & stamps', [
            { id: 'ping_role', label: 'Festival ping role ID (optional)', value: d.ping_role_id || '', required: false, max: 30 },
            { id: 'rew_role', label: 'Stamp reward role ID (optional)', value: d.reward_role_id || '', required: false, max: 30 },
            { id: 'stamps', label: 'Stamps needed for reward (e.g. 3)', value: String(d.stamps_needed || 3), max: 4 },
          ]);
        }
        return showModal(`evmod:${draftId}:prize`, 'Prize & winner role', [
          { id: 'prize', label: 'Prize description (optional)', value: d.prize || '', required: false, max: 200 },
          { id: 'wrole', label: 'Winner role ID (optional)', value: d.winner_role_id || '', required: false, max: 30 },
        ]);
      }
      if (val === 'festival') {
        return showModal(`evmod:${draftId}:festival`, 'Link to a festival', [
          { id: 'fest', label: 'Festival ID from /event list (blank=none)', value: d.festival_id || '', required: false, max: 20 },
        ]);
      }
      if (val === 'cap') {
        return showModal(`evmod:${draftId}:cap`, 'Seat cap & waitlist', [
          { id: 'seats', label: 'Max seats (0 = unlimited)', value: String(d.max_seats || 0), max: 5 },
        ]);
      }
      if (val === 'exstaff') {
        d.exclude_staff = !d.exclude_staff;
        await sb(`event_drafts?id=eq.${encodeURIComponent(draftId)}`, { method: 'PATCH', body: { data: d } });
        return v2Update(buildEventDraftView(draft, origin, { note: `exclude staff ${d.exclude_staff ? 'on' : 'off'}` }), { allowedMentions: { parse: [] } });
      }
      if (val === 'clear_images') {
        d.banner_url = '';
        await sb(`event_drafts?id=eq.${encodeURIComponent(draftId)}`, { method: 'PATCH', body: { data: d } });
        return v2Update(buildEventDraftView(draft, origin, { note: 'cleared uploaded artwork (using default poster)' }), { allowedMentions: { parse: [] } });
      }
      if (val === 'sync_toggle') {
        d.sync_discord = d.sync_discord === false;
        await sb(`event_drafts?id=eq.${encodeURIComponent(draftId)}`, { method: 'PATCH', body: { data: d } });
        return v2Update(buildEventDraftView(draft, origin, { note: `Discord Events sync ${d.sync_discord ? 'on' : 'off'}` }), { allowedMentions: { parse: [] } });
      }
      if (val === 'pick_review') {
        return v2Update(buildEventDraftView(draft, origin, { subview: 'review_channel' }), { allowedMentions: { parse: [] } });
      }
    }

    if (p === 'evc') {
      const [, draftId, which] = parts;
      const chId = ix.data?.values?.[0];
      const rows = await sb(`event_drafts?id=eq.${encodeURIComponent(draftId)}&select=*`);
      const draft = rows && rows[0];
      if (!draft || draft.creator_id !== uid) return textReply('this builder expired.');
      if (which === 'announcement') {
        draft.data.announcement_channel_id = chId || '';
        await sb(`event_drafts?id=eq.${encodeURIComponent(draftId)}`, { method: 'PATCH', body: { data: draft.data } });
        return v2Update(buildEventDraftView(draft, origin, { note: `announcement channel set to <#${chId}>` }), { allowedMentions: { parse: [] } });
      }
      if (which === 'review') {
        draft.data.review_channel_id = chId || '';
        await sb(`event_drafts?id=eq.${encodeURIComponent(draftId)}`, { method: 'PATCH', body: { data: draft.data } });
        return v2Update(buildEventDraftView(draft, origin, { note: `staff review channel set to <#${chId}>` }), { allowedMentions: { parse: [] } });
      }
      if (which === 'submit') {
        draft.data.submit_channel_id = chId || '';
        await sb(`event_drafts?id=eq.${encodeURIComponent(draftId)}`, { method: 'PATCH', body: { data: draft.data } });
        return v2Update(buildEventDraftView(draft, origin, { note: `submit channel set to <#${chId}>` }), { allowedMentions: { parse: [] } });
      }
      draft.channel_id = chId || draft.channel_id;
      await sb(`event_drafts?id=eq.${encodeURIComponent(draftId)}`, { method: 'PATCH', body: { channel_id: draft.channel_id } });
      return v2Update(buildEventDraftView(draft, origin, { note: `main channel set to <#${draft.channel_id}>` }), { allowedMentions: { parse: [] } });
    }

    if (p === 'evb') {
      const [, targetId, act] = parts;
      if (act === 'submit_entry') {
        const eRows = await sb(`server_events?id=eq.${encodeURIComponent(targetId)}&select=*`);
        const ev = eRows && eRows[0];
        if (!ev || ev.mode !== 'contest' || ev.status !== 'active' || ev.phase !== 'submissions') return textReply('submissions are closed for this contest.');
        const cfg = ev.config || {};
        const roles = (ix.member?.roles || []);
        if (cfg.exclude_staff && isStaff(ix, cfg.extra_staff_role_id)) return textReply('staff are excluded from entering this contest.');
        if (cfg.access_role_id && !roles.includes(cfg.access_role_id)) return textReply(`you need <@&${cfg.access_role_id}> to enter this contest.`);
        if (Array.isArray(cfg.excl_role_ids) && cfg.excl_role_ids.some((r) => roles.includes(r))) return textReply('one of your roles is excluded from entering this contest.');
        const existing = await sb(`event_entries?event_id=eq.${encodeURIComponent(targetId)}&user_id=eq.${encodeURIComponent(uid)}&status=neq.rejected&select=id`);
        if ((existing || []).length >= Number(cfg.max_entries || 1)) return textReply('you already submitted an entry for this contest.');
        return {
          type: 9,
          data: {
            custom_id: `evsub:${targetId}`,
            title: 'Submit contest entry',
            components: [
              { type: 18, label: 'Entry title', component: { type: 4, custom_id: 'title', style: 1, required: true, max_length: 100, placeholder: 'Give your entry a title' } },
              { type: 18, label: 'Caption (optional)', component: { type: 4, custom_id: 'caption', style: 2, required: false, max_length: 500, placeholder: 'Add a short caption' } },
              { type: 18, label: 'Artwork upload', description: 'Choose an image from your phone gallery.', component: { type: 19, custom_id: 'entry_file', min_values: 1, max_values: 1, required: true } },
            ],
          },
        };
      }

      if (act === 'launch') {
        const claimed = await sb(`event_drafts?id=eq.${encodeURIComponent(targetId)}&creator_id=eq.${encodeURIComponent(uid)}`, {
          method: 'DELETE',
          prefer: 'return=representation',
        });
        const draft = claimed && claimed[0];
        if (!draft) return textReply('already published or expired.');

        const d = draft.data || {};
        const evId = sid();
        const now = Date.now();
        let startsAt = null, subEndsAt = null, endsAt = null, phase = 'active';
        if (draft.mode === 'contest') {
          phase = 'submissions';
          const subMs = Math.max(60_000, Number(d.sub_ms || 3 * 86400e3));
          const voteMs = Math.max(60_000, Number(d.vote_ms || 2 * 86400e3));
          startsAt = new Date(now + 60_000).toISOString();
          subEndsAt = new Date(now + subMs).toISOString();
          endsAt = new Date(now + subMs + voteMs).toISOString();
        } else if (draft.mode === 'festival') {
          startsAt = new Date(now + 60_000).toISOString();
          endsAt = new Date(now + Math.max(60_000, Number(d.dur_ms || 7 * 86400e3))).toISOString();
        } else {
          phase = 'scheduled';
          const sMs = d.starts_at ? Math.max(now + 60_000, new Date(d.starts_at).getTime()) : now + 2 * 3600e3;
          startsAt = new Date(sMs).toISOString();
          endsAt = new Date(sMs + Math.max(15 * 60e3, Number(d.live_dur_ms || 2 * 3600e3))).toISOString();
        }

        let categoryId = null;
        let mainChannelId = draft.channel_id;
        let announcementChannelId = d.announcement_channel_id || draft.channel_id;
        let submitChannelId = d.submit_channel_id || null;
        let reviewChannelId = d.review_channel_id || null;

        if (d.auto_category) {
          const made = await createEventCategoryAndChannels(guildId, draft.mode, d.title || 'Server Event', d);
          if (!made.ok) {
            await sb('event_drafts', { method: 'POST', body: draft }).catch(() => {});
            return v2Update(buildEventDraftView(draft, origin, { note: made.error }), { allowedMentions: { parse: [] } });
          }
          categoryId = made.category_id;
          mainChannelId = made.channel_id;
          announcementChannelId = d.announcement_channel_id || draft.channel_id;
          submitChannelId = made.submit_channel_id;
          reviewChannelId = made.review_channel_id;
        }

        const ev = {
          id: evId,
          guild_id: guildId,
          mode: draft.mode,
          title: d.title || 'Server Event',
          description: d.description || '',
          category_id: categoryId,
          channel_id: mainChannelId,
          message_channel_id: announcementChannelId,
          submit_channel_id: submitChannelId,
          review_channel_id: reviewChannelId,
          host_id: uid,
          outside_msg: d.outside_msg || '',
          color: Number(d.color || 0xffb703),
          banner_url: (isCommunityUploadRef(d.banner_url) || validUrl(d.banner_url)) ? String(d.banner_url).trim() : null,
          status: 'active',
          phase,
          config: d,
          starts_at: startsAt,
          sub_ends_at: subEndsAt,
          ends_at: endsAt,
        };

        const posted = await discordApi(`/channels/${ev.message_channel_id || ev.channel_id}/messages`, {
          method: 'POST',
          body: {
            flags: V2_FLAG,
            components: buildEventCardComponents(ev, origin),
            allowed_mentions: buildAllowedMentions(ev.outside_msg),
          },
        });
        if (!posted.ok) {
          await sb('event_drafts', { method: 'POST', body: draft }).catch(() => {});
          return v2Update(buildEventDraftView(draft, origin, { note: `couldn't post in <#${ev.message_channel_id || ev.channel_id}> (Discord ${posted.status}). check permissions or artwork.` }), { allowedMentions: { parse: [] } });
        }
        ev.message_id = posted.data.id;

        if (ev.mode === 'contest' && ev.submit_channel_id && ev.submit_channel_id !== ev.channel_id) {
          await discordApi(`/channels/${ev.submit_channel_id}/messages`, {
            method: 'POST',
            body: {
              flags: V2_FLAG,
              allowed_mentions: { parse: [] },
              components: [
                { type: 17, accent_color: Number(ev.color || 0xc084fc), components: [{ type: 10, content: `### Submit for ${ev.title}\nTap the button below to upload your entry.` }] },
                { type: 1, components: [{ type: 2, style: 1, label: 'Submit Entry', custom_id: `evb:${ev.id}:submit_entry` }] },
              ],
            },
          }).catch(() => {});
        }

        let syncNote = '';
        if (d.sync_discord !== false) {
          const loc = ev.mode === 'live' ? (d.location || 'Discord Server') : `#${slugChannel(ev.title, ev.mode)}`;
          const seRes = await discordApi(`/guilds/${guildId}/scheduled-events`, {
            method: 'POST',
            body: {
              name: ev.title.slice(0, 100),
              description: (ev.description || `hosted by ${uname}`).slice(0, 1000),
              privacy_level: 2,
              entity_type: 3,
              entity_metadata: { location: loc.slice(0, 100) },
              scheduled_start_time: startsAt,
              scheduled_end_time: endsAt,
            },
          });
          if (seRes.ok && seRes.data?.id) ev.discord_event_id = seRes.data.id;
          else syncNote = ' (give Eutychus Jr. Manage Events permission to list in Discord sidebar Events)';
        }

        await sb('server_events', { method: 'POST', body: ev });
        const chSummary = ev.mode === 'contest' && ev.submit_channel_id
          ? `gallery: <#${ev.channel_id}> | submit: <#${ev.submit_channel_id}>${ev.review_channel_id ? ` | review: <#${ev.review_channel_id}>` : ''}`
          : `<#${ev.channel_id}>`;
        return v2Update([{ type: 10, content: `published **${ev.title}** (\`${evId}\`) -> ${chSummary}${syncNote}` }], { allowedMentions: { parse: [] } });
      }

      const rows = await sb(`event_drafts?id=eq.${encodeURIComponent(targetId)}&select=*`);
      const draft = rows && rows[0];
      if (!draft || draft.creator_id !== uid) return textReply('this builder expired.');
      if (act === 'back') return v2Update(buildEventDraftView(draft, origin), { allowedMentions: { parse: [] } });
      if (act === 'channel') return v2Update(buildEventDraftView(draft, origin, { subview: 'channel' }), { allowedMentions: { parse: [] } });
      if (act === 'submit_channel') return v2Update(buildEventDraftView(draft, origin, { subview: 'submit_channel' }), { allowedMentions: { parse: [] } });
      if (act === 'review_channel') return v2Update(buildEventDraftView(draft, origin, { subview: 'review_channel' }), { allowedMentions: { parse: [] } });
      if (act === 'announcement_channel') return v2Update(buildEventDraftView(draft, origin, { subview: 'announcement_channel' }), { allowedMentions: { parse: [] } });
      if (act === 'autocat') {
        draft.data.auto_category = !draft.data.auto_category;
        await sb(`event_drafts?id=eq.${encodeURIComponent(targetId)}`, { method: 'PATCH', body: { data: draft.data } });
        return v2Update(buildEventDraftView(draft, origin, { note: draft.data.auto_category ? 'bot will auto-create the category & channels on publish' : 'using manual channels instead' }), { allowedMentions: { parse: [] } });
      }
      if (act === 'cancel') {
        await sb(`event_drafts?id=eq.${encodeURIComponent(targetId)}`, { method: 'DELETE' }).catch(() => {});
        return v2Update([{ type: 10, content: 'cancelled.' }], { allowedMentions: { parse: [] } });
      }
    }

    if (p === 'evrev') {
      const [, entryId, decision] = parts;
      const preRows = await sb(`event_entries?id=eq.${encodeURIComponent(entryId)}&select=event_id`);
      const preEvId = preRows && preRows[0]?.event_id;
      const evRowsPre = preEvId ? await sb(`server_events?id=eq.${encodeURIComponent(preEvId)}&select=*`) : [];
      const ev = evRowsPre && evRowsPre[0];
      if (!isStaff(ix, ev?.config?.extra_staff_role_id)) return textReply('mods and admins only.');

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
      if (ev.phase === 'submissions') return textReply('voting hasn\'t started yet (still taking entries).');
      if (entry.user_id === uid) return textReply('you can\'t vote for your own entry.');
      if (Array.isArray(ev.config?.excl_role_ids) && ev.config.excl_role_ids.some((r) => memberRoles.includes(r))) {
        return textReply('your role is excluded from voting in this contest.');
      }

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
      if (!isStaff(ix, evRows?.[0]?.config?.extra_staff_role_id)) return textReply('staff judges only.');
      return showModal(`evjmod:${entryId}`, 'Judge score (1-10)', [
        { id: 'score', label: 'Score from 1 to 10 (e.g. 8.5)', placeholder: '8', max: 4 },
      ]);
    }

    if (p === 'evfj') {
      const festId = parts[1];
      const evRows = await sb(`server_events?id=eq.${encodeURIComponent(festId)}&select=*`);
      const fest = evRows && evRows[0];
      if (!fest || fest.status !== 'active') return textReply('that festival already ended.');

      let roleNote = '';
      if (fest.config?.ping_role_id) {
        const has = memberRoles.includes(fest.config.ping_role_id);
        const r = await discordApi(`/guilds/${guildId}/members/${uid}/roles/${fest.config.ping_role_id}`, { method: has ? 'DELETE' : 'PUT' });
        if (r.ok) roleNote = has ? `removed <@&${fest.config.ping_role_id}>.` : `gave you <@&${fest.config.ping_role_id}>!`;
      }
      await sb('event_stamps', {
        method: 'POST',
        prefer: 'resolution=ignore-duplicates',
        body: { festival_id: festId, user_id: uid, stamps: [] },
      }).catch(() => {});
      return textReply(roleNote ? `you're in for **${fest.title}** - ${roleNote}` : `joined **${fest.title}**! your stamp card is ready.`);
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
      const lines = [
        stamps.length ? stamps.map((s, i) => `${i + 1}. ${s.label}`).join('\n') : 'no stamps yet - join linked festival giveaways, contests, or live events!',
      ];
      if (st?.rewarded) lines.push('\n*completed! reward role unlocked*');

      const img = origin
        ? cardUrl(origin, { anim: 'stamps', t: fest.title.slice(0, 28), u: uname.slice(0, 18), c: String(stamps.length), n: String(needed) })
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
      if (ev.config?.access_role_id && !memberRoles.includes(ev.config.access_role_id)) {
        return textReply(`you need <@&${ev.config.access_role_id}> to RSVP for this event.`);
      }
      if (Array.isArray(ev.config?.excl_role_ids) && ev.config.excl_role_ids.some((r) => memberRoles.includes(r))) {
        return textReply('your role is excluded from this event.');
      }

      const rsvps = await sb(`event_rsvps?event_id=eq.${encodeURIComponent(evId)}&select=*`);
      const going = (rsvps || []).filter((r) => r.choice === 'going');
      const cap = Number(ev.config?.max_seats || 0);
      const alreadyGoing = going.some((r) => r.user_id === uid);
      let finalChoice = choice;
      if (choice === 'going' && cap > 0 && !alreadyGoing && going.length >= cap) {
        finalChoice = 'waitlist';
      }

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
      return v2Update(buildEventCardComponents(ev, origin, { stats }), { allowedMentions: { parse: [] } });
    }

    if (p === 'evth') {
      const evId = parts[1];
      const evRows = await sb(`server_events?id=eq.${encodeURIComponent(evId)}&select=*`);
      const ev = evRows && evRows[0];
      if (!ev) return textReply('event not found.');
      if (ev.thread_id) return textReply(`thread is already open: <#${ev.thread_id}>`);
      if (!ev.message_id) return textReply('couldn\'t attach a thread to this message.');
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
      const roles = ix.member?.roles || [];
      if (cfg.exclude_staff && isStaff(ix, cfg.extra_staff_role_id)) return textReply('staff are excluded from entering this contest.');
      if (cfg.access_role_id && !roles.includes(cfg.access_role_id)) return textReply(`you need <@&${cfg.access_role_id}> to enter this contest.`);
      if (Array.isArray(cfg.excl_role_ids) && cfg.excl_role_ids.some((r) => roles.includes(r))) return textReply('one of your roles is excluded from entering this contest.');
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
      // Contest entries are posted as real Discord message attachments. The private
      // discord-attachment:// reference is only for poster artwork and must never
      // be sent to Discord as a media URL or passed to fetch().
      const upload = await downloadDiscordImageAttachment(att);
      if (!upload) return textReply('could not read that image upload. Please choose a valid image under 8 MB and try again.');
      const entryId = sid();
      if (ev.review_channel_id) {
        const entry = { id: entryId, event_id: eventId, entry_num: null, user_id: uid, username: uname, title, caption, filename: upload.filename || `entry_${entryId}.png`, status: 'pending', review_channel_id: ev.review_channel_id };
        await sb('event_entries', { method: 'POST', body: entry });
        const reviewComponents = [{ type: 17, accent_color: Number(ev.color || 0xc084fc), components: [
          { type: 10, content: `### Entry submission\n**${title}**${caption ? `\n${caption}` : ''}\n-# Submitted by <@${uid}>` },
          { type: 12, items: [{ media: { url: `attachment://${entry.filename}` } }] },
        ] }];
        reviewComponents.push({ type: 1, components: [
          { type: 2, style: 3, label: 'Approve', custom_id: `evrev:${entryId}:approve` },
          { type: 2, style: 4, label: 'Reject', custom_id: `evrev:${entryId}:reject` },
        ] });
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
        if (!gallery.ok) {
          return textReply('the upload could not be posted to the gallery. Please try again.');
        }
        entry.gallery_msg_id = gallery.data.id;
        await sb('event_entries', { method: 'POST', body: entry });
        const st = cfg.festival_id ? await awardFestivalStamp(cfg.festival_id, uid, `contest:${eventId}`, ev.title) : null;
        const stNote = st ? `\n+1 festival stamp (${st.count}/${st.needed})${st.justRewarded ? ' - you finished the stamp card!' : ''}` : '';
        return textReply(`Entry received! Posted as **Entry #${entryNum}** in <#${ev.channel_id}>.${stNote}`);
      }
    }

    if (p === 'gwmod') {
      const [, draftId, field] = parts;
      const rows = await sb(`giveaway_drafts?id=eq.${encodeURIComponent(draftId)}&select=*`);
      const draft = rows && rows[0];
      if (!draft || draft.creator_id !== uid) return textReply('this builder expired.');
      const d = draft.data || {};
      let note = 'updated.';

      if (field === 'title') {
        d.title = f.title || d.title || 'Giveaway';
        d.description = f.desc || '';
      } else if (field === 'duration') {
        const ms = parseDurationMs(f.dur);
        if (ms < 60_000) return v2Update(buildGiveawayDraftView(draft, origin, { note: 'duration needs to be at least 1m (try 30m, 12h, or 2d)' }), { allowedMentions: { parse: [] } });
        d.duration_ms = ms;
      } else if (field === 'reward') {
        d.reward = f.reward || 'TBA';
      } else if (field === 'winners') {
        const w = Math.max(1, Math.min(20, parseInt(f.winners, 10) || 1));
        d.winner_count = w;
      } else if (field === 'outside') {
        d.outside_msg = f.outside || '';
      } else if (field === 'host') {
        d.host_id = cleanId(f.host) || uid;
      } else if (field === 'reqs') {
        d.req_role_id = cleanId(f.req);
        d.excl_role_ids = cleanIdList(f.excl);
        const bonus = {};
        for (const pair of (f.bonus || '').split(',')) {
          const [rawR, rawM] = pair.split(':').map((x) => (x || '').trim());
          const rid = cleanId(rawR);
          const mult = Math.max(2, Math.min(10, parseInt(rawM, 10) || 2));
          if (rid) bonus[rid] = mult;
        }
        d.bonus_roles = bonus;
      } else if (field === 'images') {
        const uploads = ix.data?.resolved?.attachments || {};
        const bannerId = f.banner_file;
        const thumbId = f.thumb_file;
        if (bannerId && uploads[bannerId]) d.banner_url = await persistCommunityUpload(guildId, uploads[bannerId]) || d.banner_url || '';
        if (thumbId && uploads[thumbId]) d.thumb_url = await persistCommunityUpload(guildId, uploads[thumbId]) || d.thumb_url || '';
        if ((bannerId && !d.banner_url) || (thumbId && !d.thumb_url)) note = 'could not save one of the images. Check the file size and bot channel permissions.';
      } else if (field === 'color') {
        d.color = parseHexColor(f.color, d.color || 0xffb703);
      } else if (field === 'festival') {
        d.festival_id = (f.fest || '').trim();
      } else if (field === 'save_preset') {
        const pname = (f.name || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
        if (!pname) return v2Update(buildGiveawayDraftView(draft, origin, { note: 'preset name needs letters or numbers' }), { allowedMentions: { parse: [] } });
        await sb('giveaway_presets', {
          method: 'POST',
          prefer: 'resolution=merge-duplicates',
          body: { guild_id: guildId, name: pname, data: d, created_by: uid, updated_at: new Date().toISOString() },
        });
        return v2Update(buildGiveawayDraftView(draft, origin, { note: `saved preset "${pname}"` }), { allowedMentions: { parse: [] } });
      }

      await sb(`giveaway_drafts?id=eq.${encodeURIComponent(draftId)}`, { method: 'PATCH', body: { data: d, updated_at: new Date().toISOString() } });
      return v2Update(buildGiveawayDraftView(draft, origin, { note }), { allowedMentions: { parse: [] } });
    }

    if (p === 'evmod') {
      const [, draftId, field] = parts;
      const rows = await sb(`event_drafts?id=eq.${encodeURIComponent(draftId)}&select=*`);
      const draft = rows && rows[0];
      if (!draft || draft.creator_id !== uid) return textReply('this builder expired.');
      const d = draft.data || {};
      let note = 'updated.';

      if (field === 'title') {
        d.title = f.title || d.title;
        d.description = f.desc || '';
      } else if (field === 'time') {
        if (draft.mode === 'contest') {
          const sMs = parseDurationMs(f.sub);
          const vMs = parseDurationMs(f.vote);
          if (sMs >= 60_000) d.sub_ms = sMs;
          if (vMs >= 60_000) d.vote_ms = vMs;
        } else if (draft.mode === 'festival') {
          const dur = parseDurationMs(f.dur);
          if (dur >= 60_000) d.dur_ms = dur;
        } else {
          const startMs = parseWhenMs(f.start);
          if (startMs && startMs > Date.now()) d.starts_at = new Date(startMs).toISOString();
          else note = 'kept old start time (try 2027-01-15 20:00 or 4h)';
          const lDur = parseDurationMs(f.dur);
          if (lDur >= 15 * 60e3) d.live_dur_ms = lDur;
          d.location = f.loc || '';
        }
      } else if (field === 'outside') {
        d.outside_msg = f.outside || '';
      } else if (field === 'access') {
        d.access_role_id = cleanId(f.acc);
        d.excl_role_ids = cleanIdList(f.excl);
        d.extra_staff_role_id = cleanId(f.staff);
      } else if (field === 'images') {
        const uploads = ix.data?.resolved?.attachments || {};
        if (f.banner_file && uploads[f.banner_file]) {
          const saved = await persistCommunityUpload(guildId, uploads[f.banner_file]);
          if (saved) d.banner_url = saved;
          else note = 'could not save the image. Check file size and bot channel permissions.';
        }
        d.color = parseHexColor(f.color, d.color || 0xffb703);
      } else if (field === 'voting') {
        const m = (f.mode || '').toLowerCase();
        d.voting_mode = ['community', 'judges', 'hybrid'].includes(m) ? m : 'community';
        d.max_votes = Math.max(1, Math.min(20, parseInt(f.maxv, 10) || 3));
        d.anonymous = !/^n/i.test(f.anon || 'yes');
        d.hide_counts = /^y/i.test(f.hide || 'no');
      } else if (field === 'prize') {
        if (draft.mode === 'festival') {
          d.ping_role_id = cleanId(f.ping_role);
          d.reward_role_id = cleanId(f.rew_role);
          d.stamps_needed = Math.max(1, Math.min(20, parseInt(f.stamps, 10) || 3));
        } else {
          d.prize = f.prize || '';
          d.winner_role_id = cleanId(f.wrole);
        }
      } else if (field === 'festival') {
        d.festival_id = (f.fest || '').trim();
      } else if (field === 'cap') {
        d.max_seats = Math.max(0, Math.min(500, parseInt(f.seats, 10) || 0));
      }

      await sb(`event_drafts?id=eq.${encodeURIComponent(draftId)}`, { method: 'PATCH', body: { data: d, updated_at: new Date().toISOString() } });
      return v2Update(buildEventDraftView(draft, origin, { note }), { allowedMentions: { parse: [] } });
    }

    if (p === 'evjmod') {
      const entryId = parts[1];
      const rows = await sb(`event_entries?id=eq.${encodeURIComponent(entryId)}&select=*`);
      const entry = rows && rows[0];
      if (!entry) return textReply('entry not found.');
      const evRows = await sb(`server_events?id=eq.${encodeURIComponent(entry.event_id)}&select=*`);
      const ev = evRows && evRows[0];
      if (!isStaff(ix, ev?.config?.extra_staff_role_id)) return textReply('staff judges only.');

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
