// Web Control Panel API for Eutychus Jr. v4
// Separate Mod (MOD_DASH_KEY) and Admin (ADMIN_DASH_KEY or JR_SETUP_SECRET) roles.

const BOT_TOKEN = process.env.JR_BOT_TOKEN;
const SETUP_SECRET = process.env.JR_SETUP_SECRET || '';
const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;
const ADMIN_KEY = process.env.ADMIN_DASH_KEY || SETUP_SECRET;
const MOD_KEY = process.env.MOD_DASH_KEY || '';
const DEFAULT_GUILD = process.env.GUILD_ID || '1576840159599665154';

const ALL_GAMES = [
  'daily', 'burrow', 'work', 'forage', 'dig', 'haggle', 'kitchen', 'unscramble', 'math', 'trivia',
  'crime', 'rob', 'heist', 'blackjack', 'cups', 'safecrack', 'coinflip', 'dice', 'slots', 'mousetrap', 'duel',
];

function getRole(req) {
  const key = (req.headers.get('x-dash-key') || '').trim();
  if (!key) return null;
  if (ADMIN_KEY && key === ADMIN_KEY) return 'admin';
  if (MOD_KEY && key === MOD_KEY) return 'mod';
  return null;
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

export async function GET(request) {
  const role = getRole(request);
  if (!role) return Response.json({ ok: false, error: 'invalid access key' }, { status: 401 });

  try {
    const [users, cases, settings, crown, shopItems, species, spawns] = await Promise.all([
      sb('economy_users?select=user_id,username,wallet,vault,vault_cap,karma,bounty,burrow_level,total_catches,fastest_catch_ms,frozen,frozen_reason,updated_at&order=wallet.desc&limit=100'),
      sb('mod_cases?select=*&order=created_at.desc&limit=40'),
      getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {}, catch_channel_id: '', spawn_chance: 45, ai_rares: true }),
      getMeta('crown', { holder_id: null, holder_name: null, price: 2000, steals: 0 }),
      sb('shop_items?select=*&order=category.asc,sort_order.asc,price.asc'),
      sb('rodent_species?select=*&order=power.desc'),
      sb('rodent_spawns?select=*&order=spawned_at.desc&limit=20'),
    ]);

    const list = users || [];
    const totalChips = list.reduce((s, u) => s + Number(u.wallet || 0) + Number(u.vault || 0), 0);
    const totalCatches = list.reduce((s, u) => s + Number(u.total_catches || 0), 0);

    return Response.json({
      ok: true,
      role,
      guildId: DEFAULT_GUILD,
      stats: { members: list.length, totalChips, totalCatches, frozenCount: list.filter((u) => u.frozen).length },
      users: list,
      cases: cases || [],
      settings,
      crown,
      shopItems: shopItems || [],
      species: species || [],
      spawns: spawns || [],
      allGames: ALL_GAMES,
    });
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  const role = getRole(request);
  if (!role) return Response.json({ ok: false, error: 'invalid access key' }, { status: 401 });

  try {
    const body = await request.json();
    const { action } = body;
    const guildId = body.guildId || DEFAULT_GUILD;
    const actorName = (body.actorName || role).slice(0, 40);
    const origin = new URL(request.url).origin;

    // ===== MOD & ADMIN ACTIONS =====
    if (action === 'warn') {
      const { userId, username, reason } = body;
      if (!userId) return Response.json({ ok: false, error: 'userId required' }, { status: 400 });
      await logMod({ guild_id: guildId, target_id: userId, target_name: username || userId, actor_id: 'web', actor_name: actorName, actor_role: role, action: 'warn', reason: reason || 'web warning' });
      return Response.json({ ok: true, msg: 'warning logged' });
    }

    if (action === 'clearwarns') {
      const { userId } = body;
      if (!userId) return Response.json({ ok: false, error: 'userId required' }, { status: 400 });
      await sb(`mod_cases?target_id=eq.${encodeURIComponent(userId)}&action=eq.warn&active=eq.true`, { method: 'PATCH', body: { active: false } });
      return Response.json({ ok: true, msg: 'warnings cleared' });
    }

    if (action === 'freeze' || action === 'unfreeze') {
      const { userId, username, reason } = body;
      if (!userId) return Response.json({ ok: false, error: 'userId required' }, { status: 400 });
      await sb(`economy_users?user_id=eq.${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        body: { frozen: action === 'freeze', frozen_reason: action === 'freeze' ? (reason || 'mod freeze') : null, updated_at: new Date().toISOString() },
      });
      await logMod({ guild_id: guildId, target_id: userId, target_name: username || userId, actor_id: 'web', actor_name: actorName, actor_role: role, action, reason: reason || '' });
      return Response.json({ ok: true, msg: action === 'freeze' ? 'account frozen' : 'account unfrozen' });
    }

    if (action === 'timeout' || action === 'untimeout') {
      const { userId, username, minutes, reason } = body;
      if (!userId) return Response.json({ ok: false, error: 'userId required' }, { status: 400 });
      const mins = Math.max(1, Math.min(40320, Number(minutes || 10)));
      const until = action === 'timeout' ? new Date(Date.now() + mins * 60000).toISOString() : null;
      const r = await fetch(`https://discord.com/api/v10/guilds/${guildId}/members/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json', 'X-Audit-Log-Reason': encodeURIComponent(reason || 'web mod') },
        body: JSON.stringify({ communication_disabled_until: until }),
      });
      if (!r.ok) return Response.json({ ok: false, error: `discord ${r.status}: check bot role & Moderate Members perm` }, { status: 400 });
      await logMod({ guild_id: guildId, target_id: userId, target_name: username || userId, actor_id: 'web', actor_name: actorName, actor_role: role, action, reason: reason || '', duration_mins: action === 'timeout' ? mins : null });
      return Response.json({ ok: true, msg: action === 'timeout' ? `timed out for ${mins}m` : 'timeout removed' });
    }

    if (action === 'kick') {
      const { userId, username, reason } = body;
      if (!userId) return Response.json({ ok: false, error: 'userId required' }, { status: 400 });
      const r = await fetch(`https://discord.com/api/v10/guilds/${guildId}/members/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bot ${BOT_TOKEN}`, 'X-Audit-Log-Reason': encodeURIComponent(reason || 'web kick') },
      });
      if (!r.ok) return Response.json({ ok: false, error: `discord ${r.status}: check Kick Members perm` }, { status: 400 });
      await logMod({ guild_id: guildId, target_id: userId, target_name: username || userId, actor_id: 'web', actor_name: actorName, actor_role: role, action: 'kick', reason: reason || '' });
      return Response.json({ ok: true, msg: 'member kicked' });
    }

    // ===== ADMIN-ONLY GUARD =====
    if (role !== 'admin') return Response.json({ ok: false, error: 'admin access required' }, { status: 403 });

    if (action === 'edit_user') {
      const { userId, wallet, vault, bounty, burrow_level } = body;
      const patch = { updated_at: new Date().toISOString() };
      if (wallet !== undefined && wallet !== '') patch.wallet = Math.max(0, Number(wallet));
      if (vault !== undefined && vault !== '') patch.vault = Math.max(0, Number(vault));
      if (bounty !== undefined && bounty !== '') patch.bounty = Math.max(0, Number(bounty));
      if (burrow_level !== undefined && burrow_level !== '') patch.burrow_level = Math.max(0, Math.min(3, Number(burrow_level)));
      await sb(`economy_users?user_id=eq.${encodeURIComponent(userId)}`, { method: 'PATCH', body: patch });
      return Response.json({ ok: true, msg: 'player updated' });
    }

    if (action === 'reset_cd') {
      const { userId } = body;
      await sb(`economy_users?user_id=eq.${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        body: { cd_daily: null, cd_burrow: null, cd_work: null, cd_forage: null, cd_skill: null, cd_fun: null, cd_expedition: null, cd_crime: null, cd_rob: null, cd_heist: null, cd_casino: null, cd_dark: null, updated_at: new Date().toISOString() },
      });
      return Response.json({ ok: true, msg: 'cooldowns cleared' });
    }

    if (action === 'ban' || action === 'unban') {
      const { userId, username, reason } = body;
      const r = await fetch(`https://discord.com/api/v10/guilds/${guildId}/bans/${encodeURIComponent(userId)}`, {
        method: action === 'ban' ? 'PUT' : 'DELETE',
        headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json', 'X-Audit-Log-Reason': encodeURIComponent(reason || 'web admin') },
        body: action === 'ban' ? JSON.stringify({ delete_message_seconds: 0 }) : undefined,
      });
      if (!r.ok) return Response.json({ ok: false, error: `discord ${r.status}` }, { status: 400 });
      await logMod({ guild_id: guildId, target_id: userId, target_name: username || userId, actor_id: 'web', actor_name: actorName, actor_role: 'admin', action, reason: reason || '' });
      return Response.json({ ok: true, msg: action === 'ban' ? 'banned' : 'unbanned' });
    }

    if (action === 'maintenance') {
      const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
      settings.maintenance = Boolean(body.enabled);
      await setMeta('settings', settings);
      return Response.json({ ok: true, settings });
    }

    if (action === 'toggle_game') {
      const game = String(body.game || '').toLowerCase();
      const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
      const cur = Array.isArray(settings.disabled_games) ? settings.disabled_games : [];
      settings.disabled_games = cur.includes(game) ? cur.filter((x) => x !== game) : [...cur, game];
      await setMeta('settings', settings);
      return Response.json({ ok: true, settings });
    }

    if (action === 'market_shock') {
      const stock = String(body.stock || '').toLowerCase();
      const pct = Math.max(-50, Math.min(80, Number(body.pct || 0)));
      const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
      settings.market_bias = settings.market_bias || {};
      settings.market_bias[stock] = { hr: Math.floor(Date.now() / 3600000), pct };
      await setMeta('settings', settings);
      return Response.json({ ok: true, msg: `${stock} shifted ${pct >= 0 ? '+' : ''}${pct}%`, settings });
    }

    if (action === 'reset_crown') {
      await setMeta('crown', { holder_id: null, holder_name: null, price: 2000, steals: 0 });
      return Response.json({ ok: true, msg: 'crown reset' });
    }

    // ===== RODENT CATCHER ADMIN CONTROLS =====
    if (action === 'save_catch_settings') {
      const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
      if (body.catch_channel_id !== undefined) settings.catch_channel_id = String(body.catch_channel_id).trim();
      if (body.spawn_chance !== undefined) settings.spawn_chance = Math.max(5, Math.min(100, Number(body.spawn_chance)));
      if (body.ai_rares !== undefined) settings.ai_rares = Boolean(body.ai_rares);
      await setMeta('settings', settings);
      return Response.json({ ok: true, msg: 'catch settings saved', settings });
    }

    if (action === 'force_spawn') {
      const params = new URLSearchParams({ spawn: SETUP_SECRET, force: '1' });
      if (body.channelId) params.set('channel', String(body.channelId).trim());
      if (body.tier) params.set('tier', String(body.tier).trim());
      if (body.species) params.set('species', String(body.species).trim());
      const r = await fetch(`${origin}/api/jr?${params.toString()}`);
      const j = await r.json();
      if (!r.ok || !j.ok) return Response.json({ ok: false, error: j.error || 'spawn failed' }, { status: 400 });
      return Response.json({ ok: true, msg: `spawned ${j.spawned} (${j.tier})` });
    }

    if (action === 'upsert_species') {
      const id = String(body.id || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
      if (!id || !body.name) return Response.json({ ok: false, error: 'id and name required' }, { status: 400 });
      await sb('rodent_species', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: {
          id,
          name: String(body.name).trim(),
          tier: String(body.tier || 'common').toLowerCase(),
          power: Math.max(1, Number(body.power || 15)),
          sell_value: Math.max(10, Number(body.sell_value || 50)),
          wiki_category: body.wiki_category ? String(body.wiki_category).trim() : 'Category:Pet_rats',
          image_url: body.image_url ? String(body.image_url).trim() : null,
          ai_prompt: body.ai_prompt ? String(body.ai_prompt).trim() : null,
          caption: String(body.caption || '').trim(),
          enabled: body.enabled !== false,
        },
      });
      return Response.json({ ok: true, msg: `saved species ${id}` });
    }

    if (action === 'delete_species') {
      const id = String(body.id || '').trim();
      await sb(`rodent_species?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
      return Response.json({ ok: true, msg: `deleted ${id}` });
    }

    // ===== SHOP MANAGER (UNLIMITED ITEMS & STOCK) =====
    if (action === 'upsert_shop_item') {
      const id = String(body.id || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
      if (!id || !body.name) return Response.json({ ok: false, error: 'id and name required' }, { status: 400 });
      await sb('shop_items', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: {
          id,
          name: String(body.name).trim(),
          category: String(body.category || 'gear').toLowerCase(),
          price: Math.max(1, Number(body.price || 500)),
          stock: body.stock === '' || body.stock === undefined ? -1 : Number(body.stock),
          description: String(body.description || '').trim(),
          effect_key: String(body.effect_key || 'role').trim(),
          role_id: body.role_id ? String(body.role_id).trim() : null,
          enabled: body.enabled !== false,
          sort_order: Number(body.sort_order || 50),
        },
      });
      return Response.json({ ok: true, msg: `saved shop item ${id}` });
    }

    if (action === 'delete_shop_item') {
      const id = String(body.id || '').trim();
      await sb(`shop_items?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
      return Response.json({ ok: true, msg: `deleted ${id}` });
    }

    if (action === 'announce') {
      const { channelId, title, message, color } = body;
      if (!channelId || !message) return Response.json({ ok: false, error: 'channelId and message required' }, { status: 400 });
      const embed = { description: message.slice(0, 3500), color: parseInt(String(color || 'eab308').replace('#', ''), 16) || 0xeab308 };
      if (title) embed.title = title.slice(0, 200);
      const r = await fetch(`https://discord.com/api/v10/channels/${encodeURIComponent(channelId)}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ embeds: [embed] }),
      });
      if (!r.ok) return Response.json({ ok: false, error: `discord ${r.status}` }, { status: 400 });
      return Response.json({ ok: true, msg: 'sent to channel' });
    }

    return Response.json({ ok: false, error: 'unknown action' }, { status: 400 });
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 500 });
  }
}
