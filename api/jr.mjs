import { createPublicKey, verify, randomBytes } from 'node:crypto';

const APP_ID = process.env.JR_APP_ID;
const PUBLIC_KEY = process.env.JR_PUBLIC_KEY;
const BOT_TOKEN = process.env.JR_BOT_TOKEN;
const SETUP_SECRET = process.env.JR_SETUP_SECRET;
const CROWN_ROLE_ID = process.env.CROWN_ROLE_ID || '';
const MOD_ROLE_ID = process.env.MOD_ROLE_ID || '';
const ADMIN_ROLE_ID = process.env.ADMIN_ROLE_ID || '';
const ENV_CATCH_CHANNEL = process.env.CATCH_CHANNEL_ID || '';
const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;

const BURROWS = [
  { level: 0, name: 'Cardboard Box', price: 0, daily: 0 },
  { level: 1, name: 'Sewer Pipe', price: 3000, daily: 140 },
  { level: 2, name: 'Pantry Loft', price: 9000, daily: 300 },
  { level: 3, name: 'Cheese Penthouse', price: 22000, daily: 580 },
];

const STOCKS = [
  { id: 'crumb', name: 'Crumb Coin', base: 120, vol: 0.24 },
  { id: 'gouda', name: 'Aged Gouda', base: 260, vol: 0.16 },
  { id: 'cheddar', name: 'Lab Cheddar', base: 420, vol: 0.12 },
  { id: 'gold', name: 'Sewer Gold', base: 750, vol: 0.18 },
];

const MARKET_NEWS_UP = [
  'pantry door was left unlocked overnight',
  'whale bought the dip and kicked off a rush',
  'early wheel shipment hit the burrow',
  'street tasting went viral, buyers piling in',
];

const MARKET_NEWS_DOWN = [
  'health inspector walked through the kitchen',
  'cat camped outside the storage vent all morning',
  'big holder dumped half their stash',
  'mold rumor spooked half the street',
];

const COOLDOWNS = {
  cd_daily: 24 * 3600e3,
  cd_burrow: 24 * 3600e3,
  cd_work: 6 * 3600e3,
  cd_forage: 4 * 3600e3,
  cd_skill: 6 * 3600e3,
  cd_fun: 3 * 3600e3,
  cd_expedition: 4 * 3600e3,
  cd_crime: 6 * 3600e3,
  cd_rob: 12 * 3600e3,
  cd_heist: 12 * 3600e3,
  cd_casino: 2 * 3600e3,
  cd_dark: 2 * 3600e3,
};

const TIER_WEIGHTS = [
  { tier: 'common', weight: 48, color: 0x78716c, tag: 'COMMON' },
  { tier: 'uncommon', weight: 26, color: 0x16a34a, tag: 'UNCOMMON' },
  { tier: 'rare', weight: 14, color: 0x0284c7, tag: 'RARE' },
  { tier: 'epic', weight: 6.5, color: 0x9333ea, tag: 'EPIC' },
  { tier: 'mythic', weight: 3.0, color: 0xe11d48, tag: 'MYTHIC' },
  { tier: 'legendary', weight: 2.0, color: 0xd97706, tag: 'LEGENDARY' },
  { tier: 'secret', weight: 0.5, color: 0x06b6d4, tag: 'SECRET' },
];

const TIER_ORDER = ['secret', 'legendary', 'mythic', 'epic', 'rare', 'uncommon', 'common'];

const USABLE_ITEMS = {
  cheese_lure: { name: 'Cheese Lure', desc: 'spawns 1 wild rodent right now' },
  rodent_rain: { name: 'Rodent Rain (x3)', desc: 'spawns 3 wild rodents in a row' },
  mystery_crate: { name: 'Burrow Crate', desc: 'open for a Rare+ rodent or chip stash' },
  golden_crate: { name: 'Golden Hamster Crate', desc: 'open for an Epic, Mythic, or Legendary rodent' },
};

const ACHIEVEMENTS = [
  { id: 'first_catch', name: 'First Catch', desc: 'catch your first rodent' },
  { id: 'fast_hands', name: 'Sub-1s Reflex', desc: 'catch a rodent in under 1.00s' },
  { id: 'catch_25', name: 'Burrow Collector', desc: 'catch 25 rodents total' },
  { id: 'epic_catch', name: 'Rare Eye', desc: 'catch an Epic or higher rodent' },
  { id: 'legend_catch', name: 'Rat Royalty', desc: 'catch a Legendary or Secret rodent' },
  { id: 'capy_club', name: 'Chill Club', desc: 'catch a Chill Capybara' },
  { id: 'rich_10k', name: 'Cheese Hoarder', desc: 'hold 10,000+ total chips' },
];

const WORK_LINES = [
  'swept the burrow floors',
  'stacked cheese wheels for a shift',
  'ran crates across the lab',
  'held the back door watch',
  'sorted the crumb storage',
  'cleared the sewer intake',
];

const UNSCRAMBLE = [
  { word: 'CHEDDAR', jumbled: 'RDHDAEC', wrong: ['CHOWDER', 'CRACKER', 'CHECKER'] },
  { word: 'MOUSETRAP', jumbled: 'TPUARSMOE', wrong: ['MOUNTAIN', 'MUSHROOM', 'MOUSYCAT'] },
  { word: 'PARMESAN', jumbled: 'RANPSEMA', wrong: ['PEASANT', 'PANCAKE', 'PASSPORT'] },
  { word: 'FLOORBOARD', jumbled: 'BDRLOORAOF', wrong: ['FOOTPRINT', 'FIREPLACE', 'FLATBREAD'] },
  { word: 'WHISKERS', jumbled: 'SRKEHSIW', wrong: ['WHISPERS', 'WRINKLES', 'WHISTLES'] },
  { word: 'LABYRINTH', jumbled: 'HTNRYBLIA', wrong: ['LANTERN', 'LAUNDRY', 'LIBRARY'] },
  { word: 'MOZZARELLA', jumbled: 'ZLRZAOEMAL', wrong: ['MARGARITA', 'MARSHMALLOW', 'MACARONI'] },
];

const TRIVIA = [
  { q: 'which planet is known as the red planet?', a: 'Mars', wrong: ['Venus', 'Jupiter', 'Saturn'] },
  { q: 'how many sides does a hexagon have?', a: '6', wrong: ['5', '7', '8'] },
  { q: 'chemical symbol for gold?', a: 'Au', wrong: ['Ag', 'Gd', 'Go'] },
  { q: 'cheese normally used on margherita pizza?', a: 'Mozzarella', wrong: ['Cheddar', 'Gouda', 'Brie'] },
  { q: 'largest ocean on earth?', a: 'Pacific', wrong: ['Atlantic', 'Indian', 'Arctic'] },
  { q: 'how many legs does a spider have?', a: '8', wrong: ['6', '10', '12'] },
  { q: 'what gas do plants absorb from the air?', a: 'CO2', wrong: ['Oxygen', 'Nitrogen', 'Helium'] },
];

const KITCHEN_STEPS = [
  { key: 'base', prompt: 'step 1/3 - pick base', opts: ['Fresh', 'Aged', 'Creamy'] },
  { key: 'heat', prompt: 'step 2/3 - pick finish', opts: ['Raw', 'Toasted', 'Smoked'] },
  { key: 'top', prompt: 'step 3/3 - pick topping', opts: ['Plain', 'Herbs', 'Honey'] },
];

const DIG_REWARDS = [0, 70, 150, 240, 350, 480, 640, 850];
const BAD_WIKI_RE = /dead|trap|snake|surgery|anatomy|feces|poop|sex|pinky|skull|skeleton|diagram|plague|fetus|nude|hairless|specimen|museum|drawing|cartoon|silhouette|crotte|constrict/i;

const COMMANDS = [
  {
    name: 'chips',
    description: 'open your card, leaderboard, shop card, or live market graph',
    options: [
      {
        name: 'view',
        description: 'which card to open',
        type: 3,
        required: false,
        choices: [
          { name: 'wallet card', value: 'wallet' },
          { name: 'leaderboard', value: 'board' },
          { name: 'shop overview', value: 'shop' },
          { name: 'live market graph', value: 'market' },
        ],
      },
      { name: 'member', description: 'inspect someone else card', type: 6, required: false },
    ],
  },
  {
    name: 'shop',
    description: 'browse the full store with pages, categories, and live stock',
    options: [{
      name: 'category',
      description: 'jump straight to a shelf',
      type: 3,
      required: false,
      choices: [
        { name: 'gear & upgrades', value: 'gear' },
        { name: 'bait & crates', value: 'rodent' },
        { name: 'black market', value: 'blackmarket' },
        { name: 'roles', value: 'roles' },
      ],
    }],
  },
  {
    name: 'inv',
    description: 'open your items, crates, rodent zoo, and achievements',
    options: [{
      name: 'tab',
      description: 'which tab to open',
      type: 3,
      required: false,
      choices: [
        { name: 'items & crates', value: 'items' },
        { name: 'rodent zoo', value: 'zoo' },
        { name: 'achievements', value: 'ach' },
      ],
    }],
  },
  {
    name: 'zoo',
    description: 'view your caught rats, mice, hamsters, speed records, and sell dupes',
    options: [{ name: 'member', description: 'inspect someone else zoo', type: 6, required: false }],
  },
  {
    name: 'squad',
    description: 'build a 3-rodent squad, run expeditions, or battle someone',
    options: [
      {
        name: 'action',
        description: 'what to do with your squad',
        type: 3,
        required: true,
        choices: [
          { name: 'view squad & power', value: 'view' },
          { name: 'equip rodent to slot (1-3)', value: 'equip' },
          { name: 'auto-equip strongest 3', value: 'auto' },
          { name: 'send on expedition (4h)', value: 'expedition' },
          { name: 'battle another member', value: 'battle' },
        ],
      },
      { name: 'slot', description: 'squad slot 1, 2, or 3 (for equip)', type: 4, required: false, min_value: 1, max_value: 3 },
      { name: 'species', description: 'species id from /zoo (e.g. capy_lord)', type: 3, required: false },
      { name: 'member', description: 'who to battle', type: 6, required: false },
    ],
  },
  {
    name: 'gift',
    description: 'gift a duplicate rodent from your zoo to another member',
    options: [
      { name: 'member', description: 'who gets the rodent', type: 6, required: true },
      { name: 'species', description: 'species id from /zoo (must own 2+)', type: 3, required: true },
    ],
  },
  {
    name: 'earn',
    description: 'bright-side games, puzzles, market stall, and daily claims',
    options: [{
      name: 'game',
      description: 'pick a bright-side game',
      type: 3,
      required: true,
      choices: [
        { name: 'daily streak (24h)', value: 'daily' },
        { name: 'burrow stash (24h passive)', value: 'burrow' },
        { name: 'work shift (6h)', value: 'work' },
        { name: 'forage scan (4h)', value: 'forage' },
        { name: 'garden dig grid (3h shared)', value: 'dig' },
        { name: 'stall haggle (3h shared)', value: 'haggle' },
        { name: 'cheese kitchen order (3h shared)', value: 'kitchen' },
        { name: 'unscramble word (6h shared)', value: 'unscramble' },
        { name: 'quick math (6h shared)', value: 'math' },
        { name: 'trivia (6h shared)', value: 'trivia' },
      ],
    }],
  },
  {
    name: 'shady',
    description: 'dark-side jobs, blackjack, shell game, safecrack, and casino',
    options: [
      {
        name: 'game',
        description: 'pick a dark-side game',
        type: 3,
        required: true,
        choices: [
          { name: 'alley crime (6h)', value: 'crime' },
          { name: 'rob someone (12h)', value: 'rob' },
          { name: 'co-op vault heist (1-4 players, 12h)', value: 'heist' },
          { name: 'blackjack 21 (2h shared)', value: 'blackjack' },
          { name: '3-cup shell game (2h shared)', value: 'cups' },
          { name: 'safecrack code puzzle (2h shared)', value: 'safecrack' },
          { name: 'coinflip (2h shared)', value: 'coinflip' },
          { name: 'dice table (2h shared)', value: 'dice' },
          { name: 'slots (2h shared)', value: 'slots' },
          { name: 'mousetrap crash (2h shared)', value: 'mousetrap' },
        ],
      },
      { name: 'target', description: 'who you are robbing', type: 6, required: false },
      { name: 'bet', description: 'chips to bet (20 to 1000)', type: 4, required: false, min_value: 20, max_value: 1000 },
      {
        name: 'pick',
        description: 'pick for coinflip, dice, or mousetrap',
        type: 3,
        required: false,
        choices: [
          { name: 'coinflip: heads', value: 'heads' },
          { name: 'coinflip: tails', value: 'tails' },
          { name: 'dice: low (2-6, 1.9x)', value: 'low' },
          { name: 'dice: high (8-12, 1.9x)', value: 'high' },
          { name: 'dice: 7 (4.5x)', value: '7' },
          { name: 'mousetrap: 1.5x', value: '1.5x' },
          { name: 'mousetrap: 2x', value: '2x' },
          { name: 'mousetrap: 3x', value: '3x' },
          { name: 'mousetrap: 5x', value: '5x' },
        ],
      },
    ],
  },
  {
    name: 'duel',
    description: '1v1 live mousetrap roulette',
    options: [
      { name: 'member', description: 'who you are challenging', type: 6, required: true },
      { name: 'bet', description: 'chips per player (50 to 2500)', type: 4, required: true, min_value: 50, max_value: 2500 },
    ],
  },
  {
    name: 'bounty',
    description: 'check wanted list or post a bounty',
    options: [
      { name: 'target', description: 'leave empty to view wanted board', type: 6, required: false },
      { name: 'amount', description: 'chips to post (min 100)', type: 4, required: false, min_value: 100, max_value: 10000 },
    ],
  },
  {
    name: 'market',
    description: 'live cheese stock chart, buy/sell shares, or black market shelf',
    options: [
      {
        name: 'action',
        description: 'what to do',
        type: 3,
        required: true,
        choices: [
          { name: 'live price chart', value: 'view' },
          { name: 'buy shares', value: 'buy' },
          { name: 'sell shares', value: 'sell' },
        ],
      },
      { name: 'stock', description: 'stock to trade', type: 3, required: false, choices: STOCKS.map((s) => ({ name: s.name, value: s.id })) },
      { name: 'shares', description: 'number of shares', type: 4, required: false, min_value: 1, max_value: 500 },
    ],
  },
  {
    name: 'vault',
    description: 'stash chips or pull them back out',
    options: [
      {
        name: 'action',
        description: 'deposit or withdraw',
        type: 3,
        required: true,
        choices: [
          { name: 'deposit (safe from robbers)', value: 'deposit' },
          { name: 'withdraw (back to wallet)', value: 'withdraw' },
        ],
      },
      { name: 'amount', description: 'leave empty for max', type: 4, required: false, min_value: 1 },
    ],
  },
  {
    name: 'pay',
    description: 'send chips to someone (5% tax)',
    options: [
      { name: 'member', description: 'recipient', type: 6, required: true },
      { name: 'amount', description: 'chips to send (min 10)', type: 4, required: true, min_value: 10 },
    ],
  },
  {
    name: 'mod',
    description: 'moderator actions (warn, timeout, freeze economy, kick)',
    default_member_permissions: '1099511627776',
    options: [
      {
        name: 'action',
        description: 'moderation action',
        type: 3,
        required: true,
        choices: [
          { name: 'warn member', value: 'warn' },
          { name: 'check warnings', value: 'warns' },
          { name: 'clear warnings', value: 'clearwarns' },
          { name: 'timeout member', value: 'timeout' },
          { name: 'remove timeout', value: 'untimeout' },
          { name: 'freeze economy access', value: 'freeze' },
          { name: 'unfreeze economy access', value: 'unfreeze' },
          { name: 'kick member', value: 'kick' },
        ],
      },
      { name: 'member', description: 'target member', type: 6, required: true },
      { name: 'reason', description: 'reason for log', type: 3, required: false },
      { name: 'minutes', description: 'timeout duration in minutes (default 10)', type: 4, required: false, min_value: 1, max_value: 40320 },
    ],
  },
  {
    name: 'admin',
    description: 'admin controls (force spawn, chips, bans, market shock, game toggles)',
    default_member_permissions: '8',
    options: [
      {
        name: 'action',
        description: 'admin action',
        type: 3,
        required: true,
        choices: [
          { name: 'force spawn rodent here/channel', value: 'forcespawn' },
          { name: 'set rodent catch channel (current)', value: 'setcatch' },
          { name: 'give chips', value: 'give' },
          { name: 'take chips', value: 'take' },
          { name: 'set exact wallet', value: 'set' },
          { name: 'reset user cooldowns', value: 'resetcd' },
          { name: 'wipe user economy', value: 'wipe' },
          { name: 'ban member', value: 'ban' },
          { name: 'unban user id', value: 'unban' },
          { name: 'toggle game on/off', value: 'togglegame' },
          { name: 'toggle maintenance mode', value: 'maintenance' },
          { name: 'market shock (pump/crash)', value: 'marketshock' },
        ],
      },
      { name: 'member', description: 'target member', type: 6, required: false },
      { name: 'amount', description: 'chips or shock % (-50 to 80)', type: 4, required: false },
      { name: 'value', description: 'tier/species id, game name, stock id, user id, or reason', type: 3, required: false },
    ],
  },
];

const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const num = (n) => Number(n || 0).toLocaleString();
const chips = (n) => `${num(n)} chips`;
const shortId = () => randomBytes(4).toString('hex');

function fmtMs(ms) {
  if (ms === null || ms === undefined) return '-';
  if (ms < 60000) return `${(ms / 1000).toFixed(2)}s`;
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function isAdminMember(ix) {
  try {
    const perms = BigInt(ix.member?.permissions || '0');
    if ((perms & 8n) !== 0n) return true;
    if (ADMIN_ROLE_ID && Array.isArray(ix.member?.roles) && ix.member.roles.includes(ADMIN_ROLE_ID)) return true;
  } catch {}
  return false;
}

function isModMember(ix) {
  if (isAdminMember(ix)) return true;
  try {
    const perms = BigInt(ix.member?.permissions || '0');
    const modMask = (1n << 40n) | (1n << 1n) | (1n << 2n);
    if ((perms & modMask) !== 0n) return true;
    if (MOD_ROLE_ID && Array.isArray(ix.member?.roles) && ix.member.roles.includes(MOD_ROLE_ID)) return true;
  } catch {}
  return false;
}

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

function getMarketSnapshot(biasMap = {}, now = Date.now()) {
  const hr = Math.floor(now / 3600000);
  const items = STOCKS.map((s) => {
    const price = getStockPriceAt(s, hr, biasMap);
    const prev = getStockPriceAt(s, hr - 1, biasMap);
    const pct = prev > 0 ? Math.round(((price - prev) / prev) * 100) : 0;
    return { ...s, price, prev, pct };
  });
  const biggest = [...items].sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))[0];
  const newsArr = biggest.pct >= 0 ? MARKET_NEWS_UP : MARKET_NEWS_DOWN;
  const headline = `${biggest.name}: ${newsArr[Math.floor(hash32(`news:${hr}`) * newsArr.length)]} (${biggest.pct >= 0 ? '+' : ''}${biggest.pct}%)`;
  const minsLeft = 60 - Math.floor((now % 3600000) / 60000);
  return { hr, items, headline, minsLeft };
}

function animUrl(origin, paramsObj) {
  const p = new URLSearchParams({ ...paramsObj, t: String(Date.now()) });
  return `${origin}/api/chips?${p.toString()}`;
}

function buildCardMessage(origin, view, targetId, targetName, avatarHash) {
  const safeView = ['wallet', 'board', 'shop', 'market'].includes(view) ? view : 'wallet';
  const params = new URLSearchParams({ view: safeView, uid: targetId, t: String(Date.now()) });
  if (targetName) params.set('name', targetName);
  if (avatarHash && avatarHash !== '0') {
    params.set('avatar', `https://cdn.discordapp.com/avatars/${targetId}/${avatarHash}.png?size=128`);
  }
  const avTag = avatarHash && avatarHash.length <= 40 ? avatarHash : '0';
  const tabs = [
    { id: 'wallet', label: 'wallet' },
    { id: 'board', label: 'board' },
    { id: 'shop', label: 'shop' },
    { id: 'market', label: 'market' },
  ];
  return {
    embeds: [{ color: safeView === 'market' ? 0x18181b : 0xd97706, image: { url: `${origin}/api/chips?${params.toString()}` } }],
    components: [{
      type: 1,
      components: tabs.map((t) => ({ type: 2, style: t.id === safeView ? 1 : 2, label: t.label, custom_id: `cv:${t.id}:${targetId}:${avTag}` })),
    }],
  };
}

function verifySig(rawBuf, sig, ts) {
  try {
    if (!sig || !ts || !PUBLIC_KEY) return false;
    const key = createPublicKey({
      key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(PUBLIC_KEY.trim(), 'hex').toString('base64url') },
      format: 'jwk',
    });
    return verify(null, Buffer.concat([Buffer.from(ts, 'utf8'), rawBuf]), key, Buffer.from(sig, 'hex'));
  } catch {
    return false;
  }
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

async function getUser(uid, uname) {
  const rows = await sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}&select=*`);
  if (rows && rows[0]) {
    if (uname && rows[0].username !== uname) {
      sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}`, { method: 'PATCH', body: { username: uname } }).catch(() => {});
    }
    return rows[0];
  }
  const created = await sb('economy_users', {
    method: 'POST',
    prefer: 'return=representation',
    body: { user_id: uid, username: uname || 'member' },
  });
  return created[0];
}

async function saveUser(uid, patch) {
  patch.updated_at = new Date().toISOString();
  await sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}`, { method: 'PATCH', body: patch });
}

const _cache = new Map();
function cacheGet(k) {
  const hit = _cache.get(k);
  if (hit && hit.exp > Date.now()) return hit.v;
  return null;
}
function cacheSet(k, v, ttlMs) {
  _cache.set(k, { v, exp: Date.now() + ttlMs });
  return v;
}

async function getMeta(key, fallback, ttlMs = 0) {
  if (ttlMs > 0) {
    const hit = cacheGet(`meta:${key}`);
    if (hit !== null) return hit;
  }
  const rows = await sb(`economy_meta?key=eq.${encodeURIComponent(key)}&select=val`);
  const val = rows && rows[0] ? rows[0].val : fallback;
  if (ttlMs > 0) cacheSet(`meta:${key}`, val, ttlMs);
  return val;
}

async function setMeta(key, val) {
  _cache.delete(`meta:${key}`);
  await sb('economy_meta', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates',
    body: { key, val, updated_at: new Date().toISOString() },
  });
}

async function getSpeciesAll() {
  const hit = cacheGet('rodent_species');
  if (hit) return hit;
  const rows = await sb('rodent_species?enabled=eq.true&select=*');
  return cacheSet('rodent_species', rows || [], 60000);
}

async function logModCase(row) {
  await sb('mod_cases', { method: 'POST', body: row }).catch(() => {});
}

function cdLeft(user, key) {
  if (!user[key]) return 0;
  const left = new Date(user[key]).getTime() + COOLDOWNS[key] - Date.now();
  return left > 0 ? left : 0;
}

function fmtWait(ms) {
  const totalMins = Math.ceil(ms / 60000);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function reply(text, { title, color = 0xd97706, components = [], ephemeral = false, content, image } = {}) {
  const embed = { color };
  if (text) embed.description = text;
  if (title) embed.title = title;
  if (image) embed.image = { url: image };
  const data = { flags: ephemeral ? 64 : 0, embeds: [embed], components };
  if (content) data.content = content;
  return { type: 4, data };
}

function updateMsg(text, { title, color = 0xd97706, components = [], content, image } = {}) {
  const embed = { color };
  if (text) embed.description = text;
  if (title) embed.title = title;
  if (image) embed.image = { url: image };
  const data = { embeds: [embed], components };
  if (content !== undefined) data.content = content;
  return { type: 7, data };
}

const stashBtn = (uid) => [{
  type: 1,
  components: [{ type: 2, style: 2, label: 'stash in vault', custom_id: `dep:${uid}` }],
}];

// ===== INFINITE RODENT PHOTO ENGINE (Wikimedia Real Photos + Optional AI Rares) =====
async function fetchWikiPhoto(category) {
  try {
    const cat = category || 'Category:Pet_rats';
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=categorymembers&gcmtitle=${encodeURIComponent(cat)}&gcmtype=file&gcmlimit=50&prop=imageinfo&iiprop=url&iiurlwidth=640&format=json`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'EutychusJrDiscordBot/1.0 (https://eutychus-jr.vercel.app)' },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const pages = Object.values(json?.query?.pages || {});
    const clean = pages
      .filter((p) => {
        const title = String(p.title || '');
        if (!/\.(jpe?g|png)$/i.test(title)) return false;
        if (BAD_WIKI_RE.test(title)) return false;
        const info = p.imageinfo && p.imageinfo[0];
        return Boolean(info && (info.thumburl || info.url));
      })
      .map((p) => p.imageinfo[0].thumburl || p.imageinfo[0].url);
    if (!clean.length) return null;
    return pick(clean);
  } catch {
    return null;
  }
}

function rollTier(minTier = null) {
  const allowed = minTier
    ? TIER_WEIGHTS.filter((t) => TIER_ORDER.indexOf(t.tier) <= TIER_ORDER.indexOf(minTier))
    : TIER_WEIGHTS;
  const total = allowed.reduce((s, t) => s + t.weight, 0);
  let r = Math.random() * total;
  for (const t of allowed) {
    r -= t.weight;
    if (r <= 0) return t;
  }
  return allowed[0];
}

async function resolveRodentImage(origin, species, aiRares = true) {
  if (species.image_url && /^https?:\/\//i.test(species.image_url)) return species.image_url;
  if (species.ai_prompt && aiRares) {
    const seed = rand(10000, 999999);
    return `https://image.pollinations.ai/prompt/${encodeURIComponent(species.ai_prompt)}?width=640&height=480&seed=${seed}&nologo=true`;
  }
  const wiki = await fetchWikiPhoto(species.wiki_category || 'Category:Pet_rats');
  if (wiki) return wiki;
  return animUrl(origin, { anim: 'rodent', name: species.name, tier: species.tier, cap: species.caption || '' });
}

async function spawnWildRodent(origin, channelId, { forceTier = null, forceSpeciesId = null } = {}) {
  const [speciesAll, settings] = await Promise.all([
    sb('rodent_species?enabled=eq.true&select=*'),
    getMeta('settings', { ai_rares: true }),
  ]);
  if (!speciesAll || !speciesAll.length) throw new Error('no rodent_species in db (run supabase_v4.sql)');

  let chosen = null;
  if (forceSpeciesId) {
    chosen = speciesAll.find((s) => s.id === forceSpeciesId);
  }
  if (!chosen) {
    const targetTier = forceTier && TIER_WEIGHTS.some((t) => t.tier === forceTier)
      ? forceTier
      : rollTier().tier;
    const pool = speciesAll.filter((s) => s.tier === targetTier);
    chosen = pool.length ? pick(pool) : pick(speciesAll);
  }

  const tierMeta = TIER_WEIGHTS.find((t) => t.tier === chosen.tier) || TIER_WEIGHTS[0];
  const imgUrl = await resolveRodentImage(origin, chosen, settings.ai_rares !== false);
  const spawnId = shortId();
  const realIdx = rand(0, 2);
  const decoys = ['Shoo', 'Poke', 'Ignore', 'Sneeze'].sort(() => Math.random() - 0.5).slice(0, 2);
  const realLabel = pick(['Grab it!', 'Catch!', 'Snatch!']);

  let decCursor = 0;
  const buttons = [0, 1, 2].map((i) => ({
    type: 2,
    style: 2,
    label: i === realIdx ? realLabel : decoys[decCursor++],
    custom_id: `rc:${spawnId}:${i}`,
  }));

  const res = await fetch(`https://discord.com/api/v10/channels/${encodeURIComponent(channelId)}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      embeds: [{
        title: `a wild ${chosen.name} appeared`,
        description: `**${tierMeta.tag}** — ${chosen.caption || 'quick, grab it before someone else does'}`,
        color: tierMeta.color,
        image: { url: imgUrl },
        footer: { text: `worth ${num(chosen.sell_value)} chips | hit the real grab button` },
      }],
      components: [{ type: 1, components: buttons }],
    }),
  });
  const msg = await res.json();
  if (!res.ok) throw new Error(`discord ${res.status}: ${msg?.message || 'failed to post spawn'}`);

  await sb('rodent_spawns', {
    method: 'POST',
    body: {
      id: spawnId,
      channel_id: channelId,
      message_id: msg.id,
      species_id: chosen.id,
      species_name: chosen.name,
      tier: chosen.tier,
      image_url: imgUrl,
      real_btn: realIdx,
    },
  });

  return { spawnId, species: chosen, messageId: msg.id, imageUrl: imgUrl };
}

async function grantRodentToUser(uid, uname, species, { catchMs = null, imageUrl = null } = {}) {
  const [user, existingRows] = await Promise.all([
    getUser(uid, uname),
    sb(`user_rodents?user_id=eq.${encodeURIComponent(uid)}&species_id=eq.${encodeURIComponent(species.id)}&select=*`),
  ]);
  const existing = existingRows && existingRows[0];
  const isNew = !existing;

  if (existing) {
    const best = catchMs !== null
      ? (existing.best_ms ? Math.min(Number(existing.best_ms), catchMs) : catchMs)
      : existing.best_ms;
    await sb(`user_rodents?user_id=eq.${encodeURIComponent(uid)}&species_id=eq.${encodeURIComponent(species.id)}`, {
      method: 'PATCH',
      body: { count: Number(existing.count || 1) + 1, best_ms: best, last_image_url: imageUrl || existing.last_image_url },
    });
  } else {
    await sb('user_rodents', {
      method: 'POST',
      body: { user_id: uid, species_id: species.id, count: 1, best_ms: catchMs, last_image_url: imageUrl },
    });
  }

  const bonus = Math.max(20, Math.floor(Number(species.sell_value || 40) * 0.4));
  const totalCatches = Number(user.total_catches || 0) + 1;
  const fastest = catchMs !== null ? (user.fastest_catch_ms ? Math.min(Number(user.fastest_catch_ms), catchMs) : catchMs) : user.fastest_catch_ms;
  const slowest = catchMs !== null ? (user.slowest_catch_ms ? Math.max(Number(user.slowest_catch_ms), catchMs) : catchMs) : user.slowest_catch_ms;
  const newWallet = Number(user.wallet || 0) + bonus;

  const ach = new Set(Array.isArray(user.achievements) ? user.achievements : []);
  const unlocked = [];
  const giveAch = (id) => { if (!ach.has(id)) { ach.add(id); unlocked.push(ACHIEVEMENTS.find((a) => a.id === id)?.name || id); } };
  giveAch('first_catch');
  if (catchMs !== null && catchMs < 1000) giveAch('fast_hands');
  if (totalCatches >= 25) giveAch('catch_25');
  if (['epic', 'mythic', 'legendary', 'secret'].includes(species.tier)) giveAch('epic_catch');
  if (['legendary', 'secret'].includes(species.tier)) giveAch('legend_catch');
  if (species.id === 'capy_lord') giveAch('capy_club');
  if (newWallet + Number(user.vault || 0) >= 10000) giveAch('rich_10k');

  await saveUser(uid, {
    wallet: newWallet,
    total_catches: totalCatches,
    fastest_catch_ms: fastest,
    slowest_catch_ms: slowest,
    achievements: [...ach],
  });

  return { isNew, bonus, totalCatches, newWallet, unlocked };
}

// ===== PAGINATED /SHOP BUILDER =====
async function renderShopPayload(origin, uid, cat = 'gear', page = 0, notice = '', preUser = null) {
  const safeCat = ['gear', 'rodent', 'blackmarket', 'roles'].includes(cat) ? cat : 'gear';
  const [items, user, crown] = await Promise.all([
    sb(`shop_items?enabled=eq.true&category=eq.${encodeURIComponent(safeCat)}&order=sort_order.asc,price.asc`),
    preUser ? Promise.resolve(preUser) : getUser(uid),
    getMeta('crown', { holder_id: null, holder_name: null, price: 2000 }, 15000),
  ]);

  const list = items || [];
  const perPage = 4;
  const maxPage = Math.max(0, Math.ceil(list.length / perPage) - 1);
  const p = Math.max(0, Math.min(maxPage, Number(page || 0)));
  const slice = list.slice(p * perPage, p * perPage + perPage);

  const resolvePrice = (it) => {
    if (it.effect_key === 'crown') return Number(crown.price || 2000);
    if (it.effect_key === 'burrow_upgrade') {
      const next = BURROWS[Number(user.burrow_level || 0) + 1];
      return next ? next.price : 0;
    }
    return Number(it.price || 0);
  };

  const lines = slice.length
    ? slice.map((it, i) => {
        const pr = resolvePrice(it);
        const stockStr = Number(it.stock) < 0 ? '' : Number(it.stock) === 0 ? ' [SOLD OUT]' : ` [${it.stock} left]`;
        const priceStr = it.effect_key === 'burrow_upgrade' && pr === 0 ? 'MAXED' : chips(pr);
        const extra = it.effect_key === 'crown' && crown.holder_name ? ` (held by ${crown.holder_name})` : '';
        return `**${i + 1}. ${it.name}** — **${priceStr}**${stockStr}\n${it.description}${extra}`;
      }).join('\n\n')
    : 'nothing on this shelf yet. admins can add items from the web panel.';

  const header = `wallet: **${chips(user.wallet)}** | page **${p + 1}/${maxPage + 1}**${notice ? `\n> ${notice}` : ''}\n\n`;
  const catTabs = [
    { id: 'gear', label: 'Gear' },
    { id: 'rodent', label: 'Bait & Crates' },
    { id: 'blackmarket', label: 'Black Market' },
    { id: 'roles', label: 'Roles' },
  ];

  const components = [
    {
      type: 1,
      components: catTabs.map((t) => ({
        type: 2,
        style: t.id === safeCat ? 1 : 2,
        label: t.label,
        custom_id: `sh:${uid}:${t.id}:0`,
      })),
    },
  ];

  if (slice.length) {
    components.push({
      type: 1,
      components: slice.map((it, i) => {
        const pr = resolvePrice(it);
        const soldOut = Number(it.stock) === 0 || (it.effect_key === 'burrow_upgrade' && pr === 0);
        return {
          type: 2,
          style: soldOut ? 2 : 3,
          label: `Buy #${i + 1}`,
          custom_id: `shb:${uid}:${it.id}:${safeCat}:${p}`,
          disabled: soldOut,
        };
      }),
    });
  }

  components.push({
    type: 1,
    components: [
      { type: 2, style: 2, label: '◀ Prev', custom_id: `sh:${uid}:${safeCat}:${Math.max(0, p - 1)}`, disabled: p <= 0 },
      { type: 2, style: 2, label: `Page ${p + 1}/${maxPage + 1}`, custom_id: `sh:${uid}:${safeCat}:${p}:noop`, disabled: true },
      { type: 2, style: 2, label: 'Next ▶', custom_id: `sh:${uid}:${safeCat}:${Math.min(maxPage, p + 1)}`, disabled: p >= maxPage },
    ],
  });

  return {
    embeds: [{
      title: `shop — ${catTabs.find((t) => t.id === safeCat).label.toLowerCase()}`,
      description: header + lines,
      color: safeCat === 'blackmarket' ? 0x18181b : 0xd97706,
      image: { url: animUrl(origin, { anim: 'shopview', cat: safeCat, w: String(user.wallet || 0), pg: String(p + 1), mp: String(maxPage + 1) }) },
    }],
    components,
  };
}

// ===== PAGINATED /INV & /ZOO BUILDER =====
async function renderInvPayload(origin, viewerId, targetId, tab = 'items', page = 0, notice = '', preUser = null) {
  const safeTab = ['items', 'zoo', 'ach'].includes(tab) ? tab : 'items';
  const [user, ownedRows, allSpecies] = await Promise.all([
    preUser ? Promise.resolve(preUser) : getUser(targetId),
    safeTab === 'zoo' ? sb(`user_rodents?user_id=eq.${encodeURIComponent(targetId)}&select=*`) : Promise.resolve([]),
    safeTab === 'zoo' ? getSpeciesAll() : Promise.resolve([]),
  ]);

  const isOwner = viewerId === targetId;
  const noticeLine = notice ? `> ${notice}\n\n` : '';
  const tabRow = {
    type: 1,
    components: [
      { type: 2, style: safeTab === 'items' ? 1 : 2, label: 'Items & Crates', custom_id: `iv:${viewerId}:${targetId}:items:0` },
      { type: 2, style: safeTab === 'zoo' ? 1 : 2, label: 'Rodent Zoo', custom_id: `iv:${viewerId}:${targetId}:zoo:0` },
      { type: 2, style: safeTab === 'ach' ? 1 : 2, label: 'Achievements', custom_id: `iv:${viewerId}:${targetId}:ach:0` },
    ],
  };

  if (safeTab === 'items') {
    const bag = user.items && typeof user.items === 'object' ? user.items : {};
    const usableList = Object.entries(USABLE_ITEMS)
      .filter(([k]) => Number(bag[k] || 0) > 0)
      .map(([k, meta]) => ({ key: k, count: Number(bag[k]), ...meta }));

    const gearLines = [
      `padlocks: **${user.padlocks || 0}** | lucky crumbs: **${user.lucky_crumbs || 0}** | alibis: **${user.fake_alibis || 0}**`,
      `bolt cutters: **${user.bolt_cutters || 0}** | loaded dice: **${user.loaded_dice || 0}** | tax dodges: **${user.tax_dodges || 0}**`,
    ];
    if (user.ghost_cloak_until && new Date(user.ghost_cloak_until).getTime() > Date.now()) {
      gearLines.push(`ghost cloak active (${fmtWait(new Date(user.ghost_cloak_until).getTime() - Date.now())} left)`);
    }

    const usableTxt = usableList.length
      ? usableList.map((u) => `**${u.name}** x${u.count} — ${u.desc}`).join('\n')
      : 'no crates or lures yet. grab some in `/shop`.';

    const components = [tabRow];
    if (isOwner && usableList.length) {
      components.push({
        type: 1,
        components: usableList.slice(0, 4).map((u) => ({
          type: 2,
          style: 3,
          label: `Use ${u.name.split(' ')[0]}`,
          custom_id: `ivu:${targetId}:${u.key}`,
        })),
      });
    }

    const gearTotal = Number(user.padlocks || 0) + Number(user.lucky_crumbs || 0) + Number(user.fake_alibis || 0) + Number(user.bolt_cutters || 0) + Number(user.loaded_dice || 0) + Number(user.tax_dodges || 0);
    const crateTotal = Number(bag.mystery_crate || 0) + Number(bag.golden_crate || 0);
    const lureTotal = Number(bag.cheese_lure || 0) + Number(bag.rodent_rain || 0);
    return {
      embeds: [{
        title: `${user.username || 'member'} — inventory`,
        description: `${noticeLine}**passive gear**\n${gearLines.join('\n')}\n\n**crates & lures**\n${usableTxt}`,
        color: Number(user.karma || 0) <= -5 ? 0xa855f7 : 0xd97706,
        image: { url: animUrl(origin, { anim: 'inv', tab: 'items', n: user.username || 'member', dark: Number(user.karma || 0) <= -5 ? '1' : '0', w: String(user.wallet || 0), v: String(user.vault || 0), gr: String(gearTotal), cr: String(crateTotal), lu: String(lureTotal) }) },
      }],
      components,
    };
  }

  if (safeTab === 'ach') {
    const have = new Set(Array.isArray(user.achievements) ? user.achievements : []);
    const lines = ACHIEVEMENTS.map((a) => `${have.has(a.id) ? '[UNLOCKED]' : '[locked]'} **${a.name}** — ${a.desc}`).join('\n');
    return {
      embeds: [{
        title: `${user.username || 'member'} — achievements (${have.size}/${ACHIEVEMENTS.length})`,
        description: `${noticeLine}${lines}`,
        color: 0x15803d,
        image: { url: animUrl(origin, { anim: 'inv', tab: 'ach', n: user.username || 'member', dark: Number(user.karma || 0) <= -5 ? '1' : '0', u: String(have.size), t2: String(ACHIEVEMENTS.length) }) },
      }],
      components: [tabRow],
    };
  }

  // ZOO TAB (paginated)
  const ownedMap = Object.fromEntries((ownedRows || []).map((r) => [r.species_id, r]));
  const sorted = (allSpecies || []).sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier) || b.power - a.power);
  const discoveredCount = sorted.filter((s) => ownedMap[s.id]).length;
  let dupeCount = 0, dupeVal = 0, zooScore = 0;
  for (const s of sorted) {
    const o = ownedMap[s.id];
    if (o) {
      zooScore += Number(s.power) * Number(o.count);
      if (Number(o.count) > 1) {
        dupeCount += Number(o.count) - 1;
        dupeVal += (Number(o.count) - 1) * Number(s.sell_value || 40);
      }
    }
  }

  const perPage = 6;
  const maxPage = Math.max(0, Math.ceil(sorted.length / perPage) - 1);
  const p = Math.max(0, Math.min(maxPage, Number(page || 0)));
  const slice = sorted.slice(p * perPage, p * perPage + perPage);

  const lines = slice.map((s) => {
    const o = ownedMap[s.id];
    const tag = s.tier.toUpperCase();
    if (!o) return `\`[${tag}]\` ??? *(undiscovered)*`;
    return `\`[${tag}]\` **${s.name}** (\`${s.id}\`) x${o.count} — pwr ${s.power} | ${num(s.sell_value)}c`;
  }).join('\n');

  const statsLine = `discovered: **${discoveredCount}/${sorted.length}** | catches: **${user.total_catches || 0}** | score: **${num(zooScore)}**\nfastest: **${fmtMs(user.fastest_catch_ms)}** | slowest: **${fmtMs(user.slowest_catch_ms)}**`;

  const navBtns = [
    { type: 2, style: 2, label: '◀ Prev', custom_id: `iv:${viewerId}:${targetId}:zoo:${Math.max(0, p - 1)}`, disabled: p <= 0 },
    { type: 2, style: 2, label: `${p + 1}/${maxPage + 1}`, custom_id: `iv:${viewerId}:${targetId}:zoo:${p}:noop`, disabled: true },
    { type: 2, style: 2, label: 'Next ▶', custom_id: `iv:${viewerId}:${targetId}:zoo:${Math.min(maxPage, p + 1)}`, disabled: p >= maxPage },
  ];
  if (isOwner && dupeCount > 0) {
    navBtns.push({ type: 2, style: 4, label: `Sell ${dupeCount} dupes (+${num(dupeVal)})`, custom_id: `zsell:${targetId}` });
  }

  return {
    embeds: [{
      title: `${user.username || 'member'} — rodent zoo`,
      description: `${noticeLine}${lines}`,
      color: 0x0284c7,
      image: { url: animUrl(origin, { anim: 'inv', tab: 'zoo', n: user.username || 'member', dark: Number(user.karma || 0) <= -5 ? '1' : '0', disc: String(discoveredCount), tot: String(sorted.length), cat: String(user.total_catches || 0), sc: String(zooScore), fast: fmtMs(user.fastest_catch_ms) }) },
    }],
    components: [tabRow, { type: 1, components: navBtns }],
  };
}

// ===== GAME COMPONENT HELPERS =====
function drawDeck() {
  const suits = ['S', 'H', 'D', 'C'];
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const deck = [];
  for (const s of suits) for (const r of ranks) deck.push(`${r}${s}`);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function handValue(cards) {
  let total = 0, aces = 0;
  for (const c of cards) {
    const r = c.slice(0, -1);
    if (r === 'A') { total += 11; aces++; }
    else if (['K', 'Q', 'J'].includes(r)) total += 10;
    else total += Number(r);
  }
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return total;
}

function digComponents(gameId, state, done = false) {
  const opened = state.opened || [], rocks = state.rocks || [];
  const makeRow = (start) => ({
    type: 1,
    components: [0, 1, 2].map((off) => {
      const idx = start + off;
      const isOpen = opened.includes(idx), isRock = rocks.includes(idx);
      let label = `plot ${idx + 1}`, style = 2;
      if (isOpen && isRock) { label = 'ROCK'; style = 4; }
      else if (isOpen) { label = 'cheese'; style = 3; }
      else if (done && isRock) { label = 'rock'; style = 4; }
      return { type: 2, style, label, custom_id: `dig:${gameId}:${idx}`, disabled: done || isOpen };
    }),
  });
  const pot = DIG_REWARDS[Math.min(DIG_REWARDS.length - 1, opened.filter((i) => !rocks.includes(i)).length)];
  const rows = [makeRow(0), makeRow(3), makeRow(6)];
  if (!done) rows.push({ type: 1, components: [{ type: 2, style: 1, label: pot > 0 ? `cash out (${pot} chips)` : 'dig a plot first', custom_id: `digc:${gameId}`, disabled: pot <= 0 }] });
  return rows;
}

function safeComponents(gameId, state, done = false) {
  if (done) return [];
  const cur = state.cur || [];
  return [
    { type: 1, components: [1, 2, 3, 4].map((d) => ({ type: 2, style: cur.includes(d) ? 1 : 2, label: String(d), custom_id: `sf:${gameId}:${d}`, disabled: cur.includes(d) })) },
    { type: 1, components: [{ type: 2, style: 4, label: 'clear', custom_id: `sfc:${gameId}`, disabled: cur.length === 0 }] },
  ];
}

function duelBoardComponents(duel, done = false) {
  const opened = Array.isArray(duel.opened) ? duel.opened : [];
  const makeBtn = (i) => {
    const isOpen = opened.includes(i), isTrap = i === Number(duel.trap_idx);
    let label = `box ${i + 1}`, style = 2;
    if (isOpen && isTrap) { label = 'SNAP'; style = 4; }
    else if (isOpen) { label = 'safe'; style = 3; }
    else if (done && isTrap) { label = 'trap'; style = 4; }
    return { type: 2, style, label, custom_id: `dbox:${duel.id}:${i}`, disabled: done || isOpen };
  };
  return [
    { type: 1, components: [makeBtn(0), makeBtn(1), makeBtn(2)] },
    { type: 1, components: [makeBtn(3), makeBtn(4), makeBtn(5)] },
  ];
}

async function resolveHeistSplit(origin, heist) {
  const members = Array.isArray(heist.members) ? heist.members : [];
  const choices = heist.choices || {};
  const pot = Number(heist.pot);
  const snitches = members.filter((m) => choices[m.id] === 'snitch');
  const honest = members.filter((m) => choices[m.id] !== 'snitch');

  await sb(`economy_heists?id=eq.${encodeURIComponent(heist.id)}`, { method: 'PATCH', body: { status: 'done' } });
  const nowIso = new Date().toISOString();

  if (snitches.length === 0) {
    const share = Math.floor(pot / members.length);
    await Promise.all(members.map(async (m) => {
      const u = await getUser(m.id, m.name);
      const cut = Math.round(share * (Number(u.karma) <= -5 ? 1.15 : 1.0));
      await saveUser(m.id, { wallet: Number(u.wallet) + cut, karma: Number(u.karma) - 2, cd_heist: nowIso, ...(m.crumb && Number(u.lucky_crumbs) > 0 ? { lucky_crumbs: Number(u.lucky_crumbs) - 1 } : {}) });
    }));
    return updateMsg(`clean split. ${members.map((m) => `<@${m.id}>`).join(', ')} each took **+${chips(share)}**.`, {
      color: 0x22c55e,
      image: animUrl(origin, { anim: 'heist', k: 'VAULT HEIST', w: '1', d: String(share), sub: 'clean crew split' }),
      components: [],
    });
  }

  if (snitches.length === 1) {
    const rat = snitches[0], stolen = Math.round(pot * 0.75);
    const ratUser = await getUser(rat.id, rat.name);
    await saveUser(rat.id, { wallet: Number(ratUser.wallet) + stolen, karma: Number(ratUser.karma) - 8, cd_heist: nowIso, ...(rat.crumb && Number(ratUser.lucky_crumbs) > 0 ? { lucky_crumbs: Number(ratUser.lucky_crumbs) - 1 } : {}) });
    await Promise.all(honest.map(async (m) => {
      const u = await getUser(m.id, m.name);
      const alibi = Number(u.fake_alibis) > 0;
      const fine = Math.min(Number(u.wallet), alibi ? 60 : 120);
      await saveUser(m.id, { wallet: Number(u.wallet) - fine, karma: Number(u.karma) - 1, cd_heist: nowIso, ...(alibi ? { fake_alibis: Number(u.fake_alibis) - 1 } : {}), ...(m.crumb && Number(u.lucky_crumbs) > 0 ? { lucky_crumbs: Number(u.lucky_crumbs) - 1 } : {}) });
    }));
    return updateMsg(`<@${rat.id}> snitched and bolted with **+${chips(stolen)}**. ${honest.map((m) => `<@${m.id}>`).join(', ')} paid bail.`, {
      color: 0xa855f7,
      image: animUrl(origin, { anim: 'heist', k: 'BETRAYAL', w: '1', d: String(stolen), sub: `${rat.name} took the bag` }),
      components: [{ type: 1, components: [{ type: 2, style: 4, label: 'put 200 bounty on snitch', custom_id: `bty:any:${rat.id}` }] }],
    });
  }

  await Promise.all(members.map(async (m) => {
    const u = await getUser(m.id, m.name);
    const alibi = Number(u.fake_alibis) > 0;
    const fine = Math.min(Number(u.wallet), alibi ? 110 : 220);
    await saveUser(m.id, { wallet: Number(u.wallet) - fine, karma: Number(u.karma) - 4, cd_heist: nowIso, ...(alibi ? { fake_alibis: Number(u.fake_alibis) - 1 } : {}), ...(m.crumb && Number(u.lucky_crumbs) > 0 ? { lucky_crumbs: Number(u.lucky_crumbs) - 1 } : {}) });
  }));
  return updateMsg(`${snitches.map((m) => `<@${m.id}>`).join(' & ')} all snitched at once. whole crew paid bail.`, {
    color: 0xe11d48,
    image: animUrl(origin, { anim: 'heist', k: 'VAULT HEIST', w: '0', d: '-220', sub: 'everyone snitched' }),
    components: [],
  });
}

// ===== GET HANDLER: Register Commands & Free Auto-Spawn Cron Endpoint =====
export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);

  // 1. Auto-spawn endpoint for cron-job.org:
  // https://eutychus-jr.vercel.app/api/jr?spawn=YOUR_SECRET
  if (SETUP_SECRET && searchParams.get('spawn') === SETUP_SECRET) {
    try {
      const settings = await getMeta('settings', { catch_channel_id: '', spawn_chance: 45 });
      const channelId = searchParams.get('channel') || settings.catch_channel_id || ENV_CATCH_CHANNEL;
      if (!channelId) return Response.json({ ok: false, error: 'no catch_channel_id configured (run /admin setcatch or set in web panel)' }, { status: 400 });

      const force = searchParams.get('force') === '1';
      if (!force) {
        const open = await sb(`rodent_spawns?channel_id=eq.${encodeURIComponent(channelId)}&caught_by=is.null&select=id,spawned_at&limit=1`);
        if (open && open.length > 0) {
          return Response.json({ ok: true, skipped: 'uncaught rodent already waiting in channel' });
        }
        const chance = Number(settings.spawn_chance ?? 45);
        if (Math.random() * 100 > chance) {
          return Response.json({ ok: true, skipped: 'rolled no spawn this tick' });
        }
      }

      const spawned = await spawnWildRodent(origin, channelId, {
        forceTier: searchParams.get('tier') || null,
        forceSpeciesId: searchParams.get('species') || null,
      });
      return Response.json({ ok: true, spawned: spawned.species.name, tier: spawned.species.tier, id: spawned.spawnId });
    } catch (err) {
      return Response.json({ ok: false, error: err.message }, { status: 500 });
    }
  }

  // 2. Slash command registration:
  // https://eutychus-jr.vercel.app/api/jr?register=YOUR_SECRET&guild=YOUR_SERVER_ID
  if (!SETUP_SECRET || searchParams.get('register') !== SETUP_SECRET) {
    return new Response('ok', { status: 200 });
  }
  const guildId = searchParams.get('guild');
  const url = guildId
    ? `https://discord.com/api/v10/applications/${APP_ID}/guilds/${guildId}/commands`
    : `https://discord.com/api/v10/applications/${APP_ID}/commands`;

  const res = await fetch(url, {
    method: 'PUT',
    headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(COMMANDS),
  });
  const data = await res.json();
  return Response.json({ ok: res.ok, count: Array.isArray(data) ? data.length : 0, data });
}

async function handleInteraction(ix, origin) {

  const dUser = ix.member?.user || ix.user;
  const uid = dUser.id;
  const uname = dUser.global_name || dUser.username;

  try {
    // ================= BUTTON INTERACTIONS =================
    if (ix.type === 3) {
      const parts = ix.data.custom_id.split(':');
      const action = parts[0];

      // 1. RODENT CATCH BUTTON (atomic lock + decoy trap!)
      if (action === 'rc') {
        const [, spawnId, idxStr] = parts;
        const idx = Number(idxStr);
        const rows = await sb(`rodent_spawns?id=eq.${encodeURIComponent(spawnId)}&select=*`);
        const sp = rows && rows[0];
        if (!sp) return reply('that rodent already vanished.', { color: 0x71717a, ephemeral: true });
        if (sp.caught_by) return reply(`too late — <@${sp.caught_by}> already caught it in **${fmtMs(sp.catch_ms)}**.`, { color: 0x71717a, ephemeral: true });

        if (idx !== Number(sp.real_btn)) {
          return reply('missed — wrong button! hit the real grab button.', { color: 0xe11d48, ephemeral: true });
        }

        const elapsedMs = Math.max(50, Date.now() - new Date(sp.spawned_at).getTime());
        const locked = await sb(`rodent_spawns?id=eq.${encodeURIComponent(spawnId)}&caught_by=is.null`, {
          method: 'PATCH',
          prefer: 'return=representation',
          body: { caught_by: uid, caught_by_name: uname, caught_at: new Date().toISOString(), catch_ms: elapsedMs },
        });

        if (!locked || !locked.length) {
          return reply('too slow — someone grabbed it a split second earlier.', { color: 0x71717a, ephemeral: true });
        }

        const spRows = await sb(`rodent_species?id=eq.${encodeURIComponent(sp.species_id)}&select=*`);
        const species = (spRows && spRows[0]) || { id: sp.species_id, name: sp.species_name, tier: sp.tier, sell_value: 50, power: 15 };
        const res = await grantRodentToUser(uid, uname, species, { catchMs: elapsedMs, imageUrl: sp.image_url });
        const tierMeta = TIER_WEIGHTS.find((t) => t.tier === species.tier) || TIER_WEIGHTS[0];
        const achLine = res.unlocked.length ? `\nunlocked: **${res.unlocked.join(', ')}**` : '';

        return updateMsg(
          `<@${uid}> caught **${species.name}** (${tierMeta.tag}) in **${fmtMs(elapsedMs)}**${res.isNew ? ' — **NEW SPECIES!**' : ''}\n+**${chips(res.bonus)}** catch bonus | total caught: **${res.totalCatches}**${achLine}`,
          {
            title: `caught: ${species.name}`,
            color: tierMeta.color,
            image: sp.image_url,
            components: [],
          }
        );
      }

      // 2. PAGINATED SHOP NAVIGATION
      if (action === 'sh') {
        const [, ownerId, cat, page] = parts;
        if (ownerId !== uid) return reply('open your own `/shop` to browse.', { color: 0xe11d48, ephemeral: true });
        return { type: 7, data: await renderShopPayload(origin, uid, cat, Number(page || 0)) };
      }

      // 3. PAGINATED SHOP BUY BUTTON
      if (action === 'shb') {
        const [, ownerId, itemId, cat, page] = parts;
        if (ownerId !== uid) return reply('open your own `/shop` to buy.', { color: 0xe11d48, ephemeral: true });

        const [itemRows, user, crown] = await Promise.all([
          sb(`shop_items?id=eq.${encodeURIComponent(itemId)}&enabled=eq.true&select=*`),
          getUser(uid, uname),
          getMeta('crown', { holder_id: null, holder_name: null, price: 2000, steals: 0 }),
        ]);
        const item = itemRows && itemRows[0];
        if (!item) return reply('item no longer available.', { color: 0xe11d48, ephemeral: true });
        if (Number(item.stock) === 0) return reply('sold out.', { color: 0xe11d48, ephemeral: true });

        const wallet = Number(user.wallet || 0);
        const eff = item.effect_key;
        let price = Number(item.price || 0);
        let notice = '';

        if (eff === 'burrow_upgrade') {
          const next = BURROWS[Number(user.burrow_level || 0) + 1];
          if (!next) return reply('burrow already maxed.', { color: 0x71717a, ephemeral: true });
          price = next.price;
          if (wallet < price) return reply(`need **${chips(price)}** (have **${chips(wallet)}**).`, { color: 0xe11d48, ephemeral: true });
          await saveUser(uid, { wallet: wallet - price, burrow_level: next.level });
          notice = `upgraded burrow to ${next.name} (+${next.daily}/day)`;
        } else if (eff === 'crown') {
          if (crown.holder_id === uid) return reply('you already hold the crown.', { color: 0x71717a, ephemeral: true });
          price = Number(crown.price || 2000);
          if (wallet < price) return reply(`crown is **${chips(price)}** right now.`, { color: 0xe11d48, ephemeral: true });
          const oldHolder = crown.holder_id;
          if (CROWN_ROLE_ID && ix.guild_id) {
            if (oldHolder) await fetch(`https://discord.com/api/v10/guilds/${ix.guild_id}/members/${oldHolder}/roles/${CROWN_ROLE_ID}`, { method: 'DELETE', headers: { Authorization: `Bot ${BOT_TOKEN}` } }).catch(() => {});
            await fetch(`https://discord.com/api/v10/guilds/${ix.guild_id}/members/${uid}/roles/${CROWN_ROLE_ID}`, { method: 'PUT', headers: { Authorization: `Bot ${BOT_TOKEN}` } }).catch(() => {});
          }
          await Promise.all([
            saveUser(uid, { wallet: wallet - price }),
            setMeta('crown', { holder_id: uid, holder_name: uname, price: price + 500, steals: Number(crown.steals || 0) + 1 }),
          ]);
          notice = `snatched the crown for ${chips(price)}! next steal: ${chips(price + 500)}`;
        } else {
          if (wallet < price) return reply(`need **${chips(price)}** (have **${chips(wallet)}**).`, { color: 0xe11d48, ephemeral: true });

          // Decrement finite stock atomically
          if (Number(item.stock) > 0) {
            const dec = await sb(`shop_items?id=eq.${encodeURIComponent(itemId)}&stock=gt.0`, {
              method: 'PATCH',
              prefer: 'return=representation',
              body: { stock: Number(item.stock) - 1 },
            });
            if (!dec || !dec.length) return reply('just sold out.', { color: 0xe11d48, ephemeral: true });
          }

          const patch = { wallet: wallet - price };
          if (eff === 'padlock') patch.padlocks = Number(user.padlocks || 0) + 1;
          else if (eff === 'lucky_crumb') patch.lucky_crumbs = Number(user.lucky_crumbs || 0) + 1;
          else if (eff === 'fake_alibi') patch.fake_alibis = Number(user.fake_alibis || 0) + 1;
          else if (eff === 'vault_upgrade') patch.vault_cap = Number(user.vault_cap || 2500) + 2500;
          else if (eff === 'bolt_cutters') patch.bolt_cutters = Number(user.bolt_cutters || 0) + 1;
          else if (eff === 'loaded_dice') patch.loaded_dice = Number(user.loaded_dice || 0) + 1;
          else if (eff === 'tax_dodge') patch.tax_dodges = Number(user.tax_dodges || 0) + 1;
          else if (eff === 'ghost_cloak') patch.ghost_cloak_until = new Date(Date.now() + 24 * 3600e3).toISOString();
          else if (eff.startsWith('item:')) {
            const ikey = eff.slice(5);
            const bag = user.items && typeof user.items === 'object' ? { ...user.items } : {};
            bag[ikey] = Number(bag[ikey] || 0) + 1;
            patch.items = bag;
          } else if (eff === 'role' && item.role_id && ix.guild_id) {
            const rRes = await fetch(`https://discord.com/api/v10/guilds/${ix.guild_id}/members/${uid}/roles/${item.role_id}`, {
              method: 'PUT',
              headers: { Authorization: `Bot ${BOT_TOKEN}` },
            });
            if (!rRes.ok) return reply('couldnt assign role (check Manage Roles & bot role position).', { color: 0xe11d48, ephemeral: true });
          }
          await saveUser(uid, patch);
          notice = `bought ${item.name} (-${chips(price)})`;
        }

        return { type: 7, data: await renderShopPayload(origin, uid, cat, Number(page || 0), notice) };
      }

      // 4. PAGINATED INVENTORY / ZOO / ACHIEVEMENTS
      if (action === 'iv') {
        const [, viewerId, targetId, tab, page] = parts;
        if (viewerId !== uid) return reply('run `/inv` or `/zoo` yourself.', { color: 0xe11d48, ephemeral: true });
        return { type: 7, data: await renderInvPayload(origin, viewerId, targetId, tab, Number(page || 0)) };
      }

      // 5. USE INVENTORY ITEM (Lure, Rain, Crates)
      if (action === 'ivu') {
        const [, ownerId, itemKey] = parts;
        if (ownerId !== uid) return reply('not your inventory.', { color: 0xe11d48, ephemeral: true });
        const user = await getUser(uid, uname);
        const bag = user.items && typeof user.items === 'object' ? { ...user.items } : {};
        if (Number(bag[itemKey] || 0) <= 0) return reply('you dont have any left.', { color: 0xe11d48, ephemeral: true });

        bag[itemKey] = Number(bag[itemKey]) - 1;
        if (bag[itemKey] <= 0) delete bag[itemKey];

        if (itemKey === 'cheese_lure' || itemKey === 'rodent_rain') {
          const settings = await getMeta('settings', { catch_channel_id: '' });
          const targetCh = settings.catch_channel_id || ENV_CATCH_CHANNEL || ix.channel_id;
          await saveUser(uid, { items: bag });
          const count = itemKey === 'rodent_rain' ? 3 : 1;
          for (let i = 0; i < count; i++) {
            await spawnWildRodent(origin, targetCh).catch(() => {});
          }
          return {
            type: 7,
            data: await renderInvPayload(origin, uid, uid, 'items', 0, `dropped ${count} wild rodent${count > 1 ? 's' : ''} in <#${targetCh}>!`),
          };
        }

        if (itemKey === 'mystery_crate' || itemKey === 'golden_crate') {
          await saveUser(uid, { items: bag });
          const allSpecies = await sb('rodent_species?enabled=eq.true&select=*');
          const minTier = itemKey === 'golden_crate' ? 'epic' : 'rare';
          if (itemKey === 'mystery_crate' && Math.random() < 0.25) {
            const jackpot = rand(750, 1400);
            await saveUser(uid, { wallet: Number(user.wallet) + jackpot });
            return {
              type: 7,
              data: await renderInvPayload(origin, uid, uid, 'items', 0, `opened Burrow Crate -> chip stash +${chips(jackpot)}!`),
            };
          }
          const rolled = rollTier(minTier).tier;
          const pool = (allSpecies || []).filter((s) => s.tier === rolled);
          const chosen = pool.length ? pick(pool) : pick(allSpecies || []);
          const res = await grantRodentToUser(uid, uname, chosen, {});
          return {
            type: 7,
            data: await renderInvPayload(origin, uid, uid, 'items', 0, `opened crate -> pulled [${chosen.tier.toUpperCase()}] ${chosen.name}${res.isNew ? ' (NEW!)' : ''}!`),
          };
        }
      }

      // 6. SELL DUPLICATE RODENTS
      if (action === 'zsell') {
        const ownerId = parts[1];
        if (ownerId !== uid) return reply('not your zoo.', { color: 0xe11d48, ephemeral: true });
        const [ownedRows, allSpecies, user] = await Promise.all([
          sb(`user_rodents?user_id=eq.${encodeURIComponent(uid)}&count=gt.1&select=*`),
          sb('rodent_species?select=id,sell_value'),
          getUser(uid, uname),
        ]);
        if (!ownedRows || !ownedRows.length) return reply('no duplicates to sell.', { color: 0x71717a, ephemeral: true });
        const valMap = Object.fromEntries((allSpecies || []).map((s) => [s.id, Number(s.sell_value || 40)]));
        let soldCount = 0, earned = 0;
        for (const r of ownedRows) {
          const dupes = Number(r.count) - 1;
          soldCount += dupes;
          earned += dupes * (valMap[r.species_id] || 40);
        }
        await Promise.all([
          sb(`user_rodents?user_id=eq.${encodeURIComponent(uid)}&count=gt.1`, { method: 'PATCH', body: { count: 1 } }),
          saveUser(uid, { wallet: Number(user.wallet) + earned }),
        ]);
        return {
          type: 7,
          data: await renderInvPayload(origin, uid, uid, 'zoo', 0, `sold ${soldCount} dupes for +${chips(earned)} (kept 1 of every species)`),
        };
      }

      // 7. EXISTING CARD & GAME BUTTONS
      if (action === 'cv') {
        const [, view, targetId, avHash] = parts;
        return { type: 7, data: buildCardMessage(origin, view, targetId || uid, '', avHash || '0') };
      }

      if (action === 'mkt') {
        const settings = await getMeta('settings', { market_bias: {} });
        const market = getMarketSnapshot(settings.market_bias || {});
        return updateMsg(`**street:** ${market.headline}\nnext shift in **${market.minsLeft}m**`, {
          color: 0x18181b,
          image: animUrl(origin, { view: 'market' }),
          components: [{ type: 1, components: [{ type: 2, style: 1, label: 'refresh chart', custom_id: 'mkt:view' }] }],
        });
      }

      if (action === 'dep') {
        if (parts[1] !== uid) return reply('not your button.', { color: 0xe11d48, ephemeral: true });
        const user = await getUser(uid, uname);
        const wallet = Number(user.wallet), vault = Number(user.vault), cap = Number(user.vault_cap);
        const amt = Math.min(wallet, Math.max(0, cap - vault));
        if (amt <= 0) return reply(`vault full (${num(vault)} / ${num(cap)}).`, { color: 0x71717a, ephemeral: true });
        await saveUser(uid, { wallet: wallet - amt, vault: vault + amt });
        return reply(`stashed **${chips(amt)}** (${num(vault + amt)} / ${num(cap)}).`, { color: 0x15803d, ephemeral: true });
      }

      if (action === 'sk') {
        if (parts[1] !== uid) return reply('not your question.', { color: 0xe11d48, ephemeral: true });
        const user = await getUser(uid, uname);
        const wait = cdLeft(user, 'cd_skill');
        if (wait > 0) return reply(`wait **${fmtWait(wait)}**.`, { color: 0xd97706, ephemeral: true });
        const ok = parts[2] === '1', base = Number(parts[3]) || 240;
        const patch = { cd_skill: new Date().toISOString() };
        if (ok) {
          const pay = Number(user.karma) >= 5 ? Math.round(base * 1.1) : base;
          patch.wallet = Number(user.wallet) + pay;
          patch.karma = Number(user.karma) + 2;
          await saveUser(uid, patch);
          return updateMsg(`right answer. **+${chips(pay)}** | wallet: **${chips(patch.wallet)}**`, { color: 0x15803d, components: stashBtn(uid) });
        }
        await saveUser(uid, patch);
        return updateMsg('missed it. back in **6h**.', { color: 0xe11d48, components: [] });
      }

      if (action === 'dig' || action === 'digc') {
        const gameId = parts[1];
        const rows = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') return reply('dig finished.', { color: 0x71717a, ephemeral: true });
        if (g.user_id !== uid) return reply('not your plot.', { color: 0xe11d48, ephemeral: true });
        const st = g.state || { rocks: [], opened: [] }, user = await getUser(uid, uname);
        if (action === 'digc') {
          const safeCount = (st.opened || []).filter((i) => !(st.rocks || []).includes(i)).length;
          const pay = Number(user.karma) >= 5 ? Math.round(DIG_REWARDS[Math.min(7, safeCount)] * 1.1) : DIG_REWARDS[Math.min(7, safeCount)];
          await Promise.all([
            sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { status: 'done' } }),
            saveUser(uid, { wallet: Number(user.wallet) + pay, karma: Number(user.karma) + 1, cd_fun: new Date().toISOString() }),
          ]);
          return updateMsg(`cashed out **+${chips(pay)}** | wallet: **${chips(Number(user.wallet) + pay)}**`, { color: 0x15803d, image: animUrl(origin, { anim: 'dig', o: st.opened.join(','), r: st.rocks.join(','), done: '1', pot: String(pay) }), components: digComponents(gameId, st, true) });
        }
        const idx = Number(parts[2]);
        if (st.opened.includes(idx)) return reply('already dug.', { color: 0x71717a, ephemeral: true });
        st.opened.push(idx);
        if (st.rocks.includes(idx)) {
          await Promise.all([sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st, status: 'done' } }), saveUser(uid, { cd_fun: new Date().toISOString() })]);
          return updateMsg(`hit a rock on plot ${idx + 1}.`, { color: 0xe11d48, image: animUrl(origin, { anim: 'dig', o: st.opened.join(','), r: st.rocks.join(','), done: '1', pot: '0' }), components: digComponents(gameId, st, true) });
        }
        const safeCount = st.opened.length, pot = DIG_REWARDS[Math.min(7, safeCount)];
        if (safeCount >= 7) {
          const pay = Number(user.karma) >= 5 ? Math.round(pot * 1.1) : pot;
          await Promise.all([sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st, status: 'done' } }), saveUser(uid, { wallet: Number(user.wallet) + pay, karma: Number(user.karma) + 2, cd_fun: new Date().toISOString() })]);
          return updateMsg(`full clear! **+${chips(pay)}** | wallet: **${chips(Number(user.wallet) + pay)}**`, { color: 0x15803d, image: animUrl(origin, { anim: 'dig', o: st.opened.join(','), r: st.rocks.join(','), done: '1', pot: String(pay) }), components: digComponents(gameId, st, true) });
        }
        await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st } });
        return updateMsg(`basket: **${chips(pot)}** (${safeCount}/7 safe)`, { color: 0xd97706, image: animUrl(origin, { anim: 'dig', o: st.opened.join(','), done: '0', pot: String(pot) }), components: digComponents(gameId, st, false) });
      }

      if (action === 'hag') {
        const [, gameId, move] = parts;
        const rows = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') return reply('deal closed.', { color: 0x71717a, ephemeral: true });
        if (g.user_id !== uid) return reply('not your stall.', { color: 0xe11d48, ephemeral: true });
        const st = g.state, user = await getUser(uid, uname);
        if (move === 'take') {
          const pay = Number(user.karma) >= 5 ? Math.round(st.offer * 1.1) : st.offer;
          await Promise.all([sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { status: 'done' } }), saveUser(uid, { wallet: Number(user.wallet) + pay, karma: Number(user.karma) + 1, cd_fun: new Date().toISOString() })]);
          return updateMsg(`wallet: **${chips(Number(user.wallet) + pay)}**`, { color: 0x15803d, image: animUrl(origin, { anim: 'haggle', o: String(pay), p: String(st.patience), r: String(st.round), st: 'win' }), components: stashBtn(uid) });
        }
        let note = '';
        if (move === 'push') {
          const bump = Math.round(st.offer * (0.28 + Math.random() * 0.14));
          st.patience -= Math.random() < 0.45 ? 2 : 1; st.offer += bump;
          note = `pushed hard (+${bump}).`;
        } else {
          const bump = Math.round(st.offer * (0.14 + Math.random() * 0.08));
          const drop = Math.random() < 0.65 ? 1 : 0;
          st.patience -= drop; st.offer += bump;
          note = drop === 0 ? `smooth pitch (+${bump}).` : `pitched quality (+${bump}).`;
        }
        st.round += 1;
        if (st.patience <= 0) {
          await Promise.all([sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st, status: 'done' } }), saveUser(uid, { wallet: Number(user.wallet) + 45, cd_fun: new Date().toISOString() })]);
          return updateMsg('buyer walked — scraps sold for **+45 chips**.', { color: 0xe11d48, image: animUrl(origin, { anim: 'haggle', o: '45', p: '0', r: String(st.round), st: 'lose' }), components: [] });
        }
        if (st.round >= 4) {
          const pay = Number(user.karma) >= 5 ? Math.round(st.offer * 1.1) : st.offer;
          await Promise.all([sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st, status: 'done' } }), saveUser(uid, { wallet: Number(user.wallet) + pay, karma: Number(user.karma) + 2, cd_fun: new Date().toISOString() })]);
          return updateMsg(`buyer caved! wallet: **${chips(Number(user.wallet) + pay)}**`, { color: 0x15803d, image: animUrl(origin, { anim: 'haggle', o: String(pay), p: String(st.patience), r: '3', st: 'win' }), components: stashBtn(uid) });
        }
        await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st } });
        return updateMsg(note, {
          color: 0xd97706,
          image: animUrl(origin, { anim: 'haggle', o: String(st.offer), p: String(st.patience), r: String(st.round), st: 'play' }),
          components: [{ type: 1, components: [{ type: 2, style: 3, label: `accept (${st.offer})`, custom_id: `hag:${gameId}:take` }, { type: 2, style: 1, label: 'pitch quality', custom_id: `hag:${gameId}:pitch` }, { type: 2, style: 4, label: 'push higher', custom_id: `hag:${gameId}:push` }] }],
        });
      }

      if (action === 'kit') {
        const [, gameId, choice] = parts;
        const rows = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') return reply('order served.', { color: 0x71717a, ephemeral: true });
        if (g.user_id !== uid) return reply('not your ticket.', { color: 0xe11d48, ephemeral: true });
        const st = g.state;
        st.picked.push(choice);
        if (st.picked.length < 3) {
          await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st } });
          const next = KITCHEN_STEPS[st.picked.length];
          return updateMsg(`${next.prompt}:`, {
            color: 0xd97706,
            image: animUrl(origin, { anim: 'kitchen', ord: st.order.join(','), pk: st.picked.join(',') }),
            components: [{ type: 1, components: next.opts.map((o) => ({ type: 2, style: 2, label: o, custom_id: `kit:${gameId}:${o}` })) }],
          });
        }
        let hits = 0;
        for (let i = 0; i < 3; i++) if (st.picked[i] === st.order[i]) hits++;
        const user = await getUser(uid, uname);
        const base = hits === 3 ? 340 : hits === 2 ? 170 : 60;
        const pay = Number(user.karma) >= 5 ? Math.round(base * 1.1) : base;
        await Promise.all([sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st, status: 'done' } }), saveUser(uid, { wallet: Number(user.wallet) + pay, karma: Number(user.karma) + (hits === 3 ? 2 : 1), cd_fun: new Date().toISOString() })]);
        return updateMsg(`wallet: **${chips(Number(user.wallet) + pay)}**`, { color: hits === 3 ? 0x15803d : 0xd97706, image: animUrl(origin, { anim: 'kitchen', ord: st.order.join(','), pk: st.picked.join(','), pay: String(pay) }), components: stashBtn(uid) });
      }

      if (action === 'cup') {
        const [, gameId, pickStr] = parts;
        const pickedIdx = Number(pickStr);
        const rows = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') return reply('round over.', { color: 0x71717a, ephemeral: true });
        if (g.user_id !== uid) return reply('not your table.', { color: 0xe11d48, ephemeral: true });
        const st = g.state, won = pickedIdx === Number(st.endIdx), bet = Number(st.bet);
        const payout = won ? Math.floor(bet * 2.5) : 0, diff = payout - bet;
        const user = await getUser(uid, uname), newWallet = Number(user.wallet) + payout;
        await Promise.all([sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { status: 'done' } }), saveUser(uid, { wallet: newWallet, karma: Number(user.karma) - 1, cd_dark: new Date().toISOString() })]);
        return updateMsg(won ? `sharp eyes. **+${chips(diff)}** | wallet: **${chips(newWallet)}**` : `wrong cup. **-${chips(bet)}** | wallet: **${chips(newWallet)}**`, {
          color: won ? 0x22c55e : 0xe11d48,
          image: animUrl(origin, { anim: 'cups', st: 'reveal', e: String(st.endIdx), p: String(pickedIdx), d: String(diff) }),
          components: won ? stashBtn(uid) : [],
        });
      }

      if (action === 'bj') {
        const [, gameId, move] = parts;
        const rows = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') return reply('hand over.', { color: 0x71717a, ephemeral: true });
        if (g.user_id !== uid) return reply('not your hand.', { color: 0xe11d48, ephemeral: true });
        const st = g.state, user = await getUser(uid, uname);
        let wallet = Number(user.wallet);
        if (move === 'dbl') {
          if (st.player.length !== 2) return reply('first move only.', { color: 0xe11d48, ephemeral: true });
          if (wallet < st.bet) return reply(`need **${chips(st.bet)}** more.`, { color: 0xe11d48, ephemeral: true });
          wallet -= st.bet; st.bet *= 2;
          await saveUser(uid, { wallet });
          st.player.push(st.deck.pop());
        } else if (move === 'hit') st.player.push(st.deck.pop());

        const pVal = handValue(st.player);
        if (!(move === 'stand' || move === 'dbl' || pVal >= 21)) {
          await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st } });
          return updateMsg(`bet: **${chips(st.bet)}** | hand: **${pVal}**`, {
            color: 0xa855f7,
            image: animUrl(origin, { anim: 'bj', p: st.player.join(','), d: `${st.dealer[0]},??`, pv: String(pVal), dv: `${handValue([st.dealer[0]])}+?`, st: 'play', b: String(st.bet) }),
            components: [{ type: 1, components: [{ type: 2, style: 3, label: 'hit', custom_id: `bj:${gameId}:hit` }, { type: 2, style: 2, label: 'stand', custom_id: `bj:${gameId}:stand` }] }],
          });
        }
        while (pVal <= 21 && handValue(st.dealer) < 17) st.dealer.push(st.deck.pop());
        const dVal = handValue(st.dealer);
        let outcome = 'lose', payout = 0;
        if (pVal > 21) outcome = 'bust';
        else if (dVal > 21 || pVal > dVal) { outcome = 'win'; payout = st.bet * 2; }
        else if (pVal === dVal) { outcome = 'push'; payout = st.bet; }
        const newWallet = wallet + payout;
        await Promise.all([sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st, status: 'done' } }), saveUser(uid, { wallet: newWallet, karma: Number(user.karma) - 1, cd_dark: new Date().toISOString() })]);
        const msg = outcome === 'win' ? `won **+${chips(payout - st.bet)}**` : outcome === 'push' ? 'push' : `lost **-${chips(st.bet)}**`;
        return updateMsg(`${msg} | wallet: **${chips(newWallet)}**`, {
          color: outcome === 'win' ? 0x22c55e : outcome === 'push' ? 0xeab308 : 0xe11d48,
          image: animUrl(origin, { anim: 'bj', p: st.player.join(','), d: st.dealer.join(','), pv: String(pVal), dv: String(dVal), st: outcome, b: String(st.bet) }),
          components: outcome === 'win' ? stashBtn(uid) : [],
        });
      }

      if (action === 'sf' || action === 'sfc') {
        const gameId = parts[1];
        const rows = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') return reply('lock closed.', { color: 0x71717a, ephemeral: true });
        if (g.user_id !== uid) return reply('not your safe.', { color: 0xe11d48, ephemeral: true });
        const st = g.state;
        if (action === 'sfc') st.cur = [];
        else { const d = Number(parts[2]); if (!st.cur.includes(d) && st.cur.length < 3) st.cur.push(d); }
        if (st.cur.length === 3) {
          let exact = 0, near = 0;
          for (let i = 0; i < 3; i++) { if (st.cur[i] === st.code[i]) exact++; else if (st.code.includes(st.cur[i])) near++; }
          st.tries.push({ guess: st.cur.join('-'), exact, near }); st.cur = [];
          const user = await getUser(uid, uname);
          if (exact === 3) {
            const pay = Math.round((680 - (st.tries.length - 1) * 90) * (Number(user.karma) <= -5 ? 1.15 : 1.0));
            await Promise.all([sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st, status: 'done' } }), saveUser(uid, { wallet: Number(user.wallet) + pay, karma: Number(user.karma) - 2, cd_dark: new Date().toISOString() })]);
            return updateMsg(`cracked **${st.code.join('-')}**. **+${chips(pay)}** | wallet: **${chips(Number(user.wallet) + pay)}**`, { title: 'safe open', color: 0x22c55e, image: animUrl(origin, { anim: 'heist', k: 'SAFECRACK', w: '1', d: String(pay), sub: `code ${st.code.join('-')}` }), components: stashBtn(uid) });
          }
          if (st.tries.length >= 4) {
            await Promise.all([sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st, status: 'done' } }), saveUser(uid, { karma: Number(user.karma) - 1, cd_dark: new Date().toISOString() })]);
            return updateMsg(`code was **${st.code.join('-')}**.`, { color: 0xe11d48, image: animUrl(origin, { anim: 'safe', cur: st.code.join(','), left: '0', ex: '0', nr: '0', st: 'lose' }), components: [] });
          }
        }
        await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st } });
        const hist = st.tries.length ? st.tries.map((t, i) => `${i + 1}. \`${t.guess}\` -> **${t.exact}** exact, **${t.near}** wrong spot`).join('\n') : 'no attempts yet';
        const slots = [0, 1, 2].map((i) => (st.cur[i] ? `[ ${st.cur[i]} ]` : '[ _ ]')).join(' ');
        const lastTry = st.tries[st.tries.length - 1] || { exact: 0, near: 0 };
        return updateMsg(hist, { color: 0xa855f7, image: animUrl(origin, { anim: 'safe', cur: st.cur.join(','), left: String(4 - st.tries.length), ex: String(lastTry.exact), nr: String(lastTry.near), st: 'play' }), components: safeComponents(gameId, st, false) });
      }

      if (action === 'bty') {
        const [, allowedVictim, targetId] = parts;
        if (allowedVictim !== 'any' && allowedVictim !== uid) return reply('only the victim can use the quick button.', { color: 0xe11d48, ephemeral: true });
        if (targetId === uid) return reply('cant bounty yourself.', { color: 0xe11d48, ephemeral: true });
        const [me, target] = await Promise.all([getUser(uid, uname), getUser(targetId)]);
        if (Number(me.wallet) < 200) return reply('need **200 chips**.', { color: 0xe11d48, ephemeral: true });
        const newBounty = Number(target.bounty || 0) + 200;
        await Promise.all([saveUser(uid, { wallet: Number(me.wallet) - 200 }), saveUser(targetId, { bounty: newBounty })]);
        return reply(`<@${uid}> put **200 chips** on <@${targetId}>. total: **${chips(newBounty)}**.`, { color: 0xe11d48 });
      }

      if (action === 'hjoin' || action === 'hgo' || action === 'hpick' || action === 'hfin') {
        const heistId = parts[1];
        const rows = await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}&select=*`);
        const heist = rows && rows[0];
        if (!heist) return reply('heist not found.', { color: 0x71717a, ephemeral: true });

        if (action === 'hjoin') {
          if (heist.status !== 'lobby') return reply('lobby closed.', { color: 0x71717a, ephemeral: true });
          const members = Array.isArray(heist.members) ? heist.members : [];
          if (members.some((m) => m.id === uid)) return reply('already in crew.', { color: 0x71717a, ephemeral: true });
          if (members.length >= 4) return reply('crew full.', { color: 0xe11d48, ephemeral: true });
          const user = await getUser(uid, uname);
          if (user.frozen) return reply('account frozen.', { color: 0xe11d48, ephemeral: true });
          const wait = cdLeft(user, 'cd_heist');
          if (wait > 0) return reply(`wait **${fmtWait(wait)}**.`, { color: 0xd97706, ephemeral: true });
          if (Number(user.wallet) < 150) return reply('need **150 chips** for bail.', { color: 0xe11d48, ephemeral: true });
          members.push({ id: uid, name: uname, crumb: Number(user.lucky_crumbs) > 0 });
          await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}`, { method: 'PATCH', body: { members } });
          return updateMsg(`crew (${members.length}/4):\n${members.map((m) => `- <@${m.id}>`).join('\n')}\n\n<@${heist.leader_id}> hits **start job** when ready.`, {
            title: 'vault heist lobby',
            color: 0xa855f7,
            components: [{ type: 1, components: [{ type: 2, style: 3, label: `join crew (${members.length}/4)`, custom_id: `hjoin:${heistId}`, disabled: members.length >= 4 }, { type: 2, style: 1, label: 'start job', custom_id: `hgo:${heistId}` }] }],
          });
        }

        if (action === 'hgo') {
          if (heist.status !== 'lobby') return reply('already ran.', { color: 0x71717a, ephemeral: true });
          if (heist.leader_id !== uid) return reply('leader only.', { color: 0xe11d48, ephemeral: true });
          const members = Array.isArray(heist.members) ? heist.members : [], hasCrumb = members.some((m) => m.crumb);
          if (members.length === 1) {
            const user = await getUser(uid, uname), wallet = Number(user.wallet), karma = Number(user.karma);
            const outlawMult = karma <= -5 ? 1.15 : 1.0;
            await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}`, { method: 'PATCH', body: { status: 'done' } });
            if (Math.random() < (hasCrumb ? 0.55 : 0.35)) {
              const loot = Math.round(rand(600, 1100) * outlawMult);
              await saveUser(uid, { wallet: wallet + loot, karma: karma - 4, cd_heist: new Date().toISOString(), ...(hasCrumb ? { lucky_crumbs: Math.max(0, Number(user.lucky_crumbs) - 1) } : {}) });
              return updateMsg(`solo breach cleared. wallet: **${chips(wallet + loot)}**`, { color: 0x22c55e, image: animUrl(origin, { anim: 'heist', k: 'SOLO HEIST', w: '1', d: String(loot), sub: 'vault drained' }), components: stashBtn(uid) });
            } else {
              const alibi = Number(user.fake_alibis) > 0, fine = Math.min(wallet, alibi ? Math.floor(rand(250, 450) / 2) : rand(250, 450));
              await saveUser(uid, { wallet: wallet - fine, karma: karma - 3, cd_heist: new Date().toISOString(), ...(hasCrumb ? { lucky_crumbs: Math.max(0, Number(user.lucky_crumbs) - 1) } : {}), ...(alibi ? { fake_alibis: Number(user.fake_alibis) - 1 } : {}) });
              return updateMsg(`busted. wallet: **${chips(wallet - fine)}**`, { color: 0xe11d48, image: animUrl(origin, { anim: 'heist', k: 'SOLO HEIST', w: '0', d: String(-fine), sub: alibi ? 'alibi cut bail' : 'caught inside' }), components: [] });
            }
          }
          if (Math.random() >= Math.min(0.85, 0.45 + members.length * 0.1 + (hasCrumb ? 0.15 : 0))) {
            await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}`, { method: 'PATCH', body: { status: 'done' } });
            const nowIso = new Date().toISOString();
            await Promise.all(members.map(async (m) => {
              const u = await getUser(m.id, m.name), alibi = Number(u.fake_alibis) > 0;
              const fine = Math.min(Number(u.wallet), alibi ? 110 : 220);
              await saveUser(m.id, { wallet: Number(u.wallet) - fine, karma: Number(u.karma) - 2, cd_heist: nowIso, ...(alibi ? { fake_alibis: Number(u.fake_alibis) - 1 } : {}), ...(m.crumb && Number(u.lucky_crumbs) > 0 ? { lucky_crumbs: Number(u.lucky_crumbs) - 1 } : {}) });
            }));
            return updateMsg('laser tripped. whole crew paid bail.', { color: 0xe11d48, image: animUrl(origin, { anim: 'heist', k: 'CO-OP HEIST', w: '0', d: '-220', sub: 'laser tripped' }), components: [] });
          }
          const pot = members.length * rand(460, 720);
          await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}`, { method: 'PATCH', body: { status: 'split', pot, choices: {}, split_at: new Date().toISOString() } });
          return updateMsg(`cracked **${chips(pot)}**.\n**split clean** or **snitch & run** (2+ snitches = busted).\nlocked in: **0/${members.length}**`, {
            title: 'split or snitch',
            color: 0xf59e0b,
            components: [{ type: 1, components: [{ type: 2, style: 3, label: 'split clean', custom_id: `hpick:${heistId}:split` }, { type: 2, style: 4, label: 'snitch & run', custom_id: `hpick:${heistId}:snitch` }, { type: 2, style: 2, label: 'force payout', custom_id: `hfin:${heistId}` }] }],
          });
        }

        if (action === 'hpick') {
          if (heist.status !== 'split') return reply('split over.', { color: 0x71717a, ephemeral: true });
          const members = Array.isArray(heist.members) ? heist.members : [];
          if (!members.some((m) => m.id === uid)) return reply('not in crew.', { color: 0xe11d48, ephemeral: true });
          const choices = heist.choices || {};
          if (choices[uid]) return reply(`already locked **${choices[uid]}**.`, { color: 0x71717a, ephemeral: true });
          choices[uid] = parts[2];
          await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}`, { method: 'PATCH', body: { choices } });
          heist.choices = choices;
          if (Object.keys(choices).length >= members.length) return await resolveHeistSplit(origin, heist);
          const waiting = members.filter((m) => !choices[m.id]).map((m) => `<@${m.id}>`).join(', ');
          return updateMsg(`cracked **${chips(heist.pot)}**.\nlocked in: **${Object.keys(choices).length}/${members.length}** (waiting on ${waiting})`, {
            title: 'split or snitch',
            color: 0xf59e0b,
            components: [{ type: 1, components: [{ type: 2, style: 3, label: 'split clean', custom_id: `hpick:${heistId}:split` }, { type: 2, style: 4, label: 'snitch & run', custom_id: `hpick:${heistId}:snitch` }, { type: 2, style: 2, label: 'force payout', custom_id: `hfin:${heistId}` }] }],
          });
        }

        if (action === 'hfin') {
          if (heist.status !== 'split') return reply('already done.', { color: 0x71717a, ephemeral: true });
          const elapsed = Date.now() - new Date(heist.split_at || heist.created_at).getTime();
          if (elapsed < 25000) return reply(`wait ${Math.ceil((25000 - elapsed) / 1000)}s.`, { color: 0xd97706, ephemeral: true });
          return await resolveHeistSplit(origin, heist);
        }
      }

      if (action === 'dacc' || action === 'ddec' || action === 'dbox') {
        const duelId = parts[1];
        const rows = await sb(`economy_duels?id=eq.${encodeURIComponent(duelId)}&select=*`);
        const duel = rows && rows[0];
        if (!duel) return reply('duel expired.', { color: 0x71717a, ephemeral: true });

        if (action === 'ddec') {
          if (duel.status !== 'pending') return reply('already started.', { color: 0x71717a, ephemeral: true });
          if (uid !== duel.p1_id && uid !== duel.p2_id) return reply('not your duel.', { color: 0xe11d48, ephemeral: true });
          await sb(`economy_duels?id=eq.${encodeURIComponent(duelId)}`, { method: 'PATCH', body: { status: 'done' } });
          return updateMsg(uid === duel.p2_id ? `<@${duel.p2_id}> dodged.` : `<@${duel.p1_id}> cancelled.`, { color: 0x71717a, components: [] });
        }

        if (action === 'dacc') {
          if (duel.status !== 'pending') return reply('expired.', { color: 0x71717a, ephemeral: true });
          if (uid !== duel.p2_id) return reply(`waiting on <@${duel.p2_id}>.`, { color: 0xe11d48, ephemeral: true });
          const [p1, p2] = await Promise.all([getUser(duel.p1_id, duel.p1_name), getUser(duel.p2_id, duel.p2_name)]);
          const bet = Number(duel.bet);
          if (Number(p1.wallet) < bet || Number(p2.wallet) < bet) return reply('someone cant cover the bet anymore.', { color: 0xe11d48, ephemeral: true });
          await Promise.all([saveUser(duel.p1_id, { wallet: Number(p1.wallet) - bet }), saveUser(duel.p2_id, { wallet: Number(p2.wallet) - bet }), sb(`economy_duels?id=eq.${encodeURIComponent(duelId)}`, { method: 'PATCH', body: { status: 'active', turn_id: duel.p2_id } })]);
          duel.status = 'active'; duel.turn_id = duel.p2_id;
          return updateMsg(`<@${duel.turn_id}> picks first:`, { color: 0xf59e0b, image: animUrl(origin, { anim: 'duel', o: '', pot: String(bet * 2), tn: duel.p2_name, done: '0' }), components: duelBoardComponents(duel, false) });
        }

        if (action === 'dbox') {
          if (duel.status !== 'active') return reply('duel ended.', { color: 0x71717a, ephemeral: true });
          if (uid !== duel.turn_id) return reply(`it is <@${duel.turn_id}>'s turn.`, { color: 0xd97706, ephemeral: true });
          const idx = Number(parts[2]), opened = Array.isArray(duel.opened) ? [...duel.opened] : [];
          if (opened.includes(idx)) return reply('already opened.', { color: 0x71717a, ephemeral: true });
          opened.push(idx);
          const bet = Number(duel.bet), otherId = uid === duel.p1_id ? duel.p2_id : duel.p1_id;
          if (idx === Number(duel.trap_idx)) {
            const winner = await getUser(otherId);
            await Promise.all([saveUser(otherId, { wallet: Number(winner.wallet) + bet * 2 }), sb(`economy_duels?id=eq.${encodeURIComponent(duelId)}`, { method: 'PATCH', body: { opened, status: 'done' } })]);
            duel.opened = opened;
            const winName = otherId === duel.p1_id ? duel.p1_name : duel.p2_name;
            return updateMsg(`SNAP on box ${idx + 1}. <@${otherId}> takes **${chips(bet * 2)}**.`, { color: 0x22c55e, image: animUrl(origin, { anim: 'duel', o: opened.join(','), tr: String(duel.trap_idx), pot: String(bet * 2), tn: winName, done: '1' }), components: duelBoardComponents(duel, true) });
          }
          await sb(`economy_duels?id=eq.${encodeURIComponent(duelId)}`, { method: 'PATCH', body: { opened, turn_id: otherId } });
          duel.opened = opened; duel.turn_id = otherId;
          const nextName = otherId === duel.p1_id ? duel.p1_name : duel.p2_name;
          return updateMsg(`box ${idx + 1} clear — <@${otherId}>'s turn:`, { color: 0xf59e0b, image: animUrl(origin, { anim: 'duel', o: opened.join(','), pot: String(bet * 2), tn: nextName, done: '0' }), components: duelBoardComponents(duel, false) });
        }
      }
    }

    // ================= SLASH COMMANDS =================
    if (ix.type === 2) {
      const cmd = ix.data.name;
      const opts = Object.fromEntries((ix.data.options || []).map((o) => [o.name, o.value]));

      // ===== MOD =====
      if (cmd === 'mod') {
        if (!isModMember(ix)) return reply('mods only.', { color: 0xe11d48, ephemeral: true });
        const act = opts.action, targetId = opts.member;
        const resolved = ix.data.resolved?.users?.[targetId];
        const targetName = resolved?.global_name || resolved?.username || targetId;
        const reason = (opts.reason || 'no reason').slice(0, 200);
        const mins = Number(opts.minutes || 10);

        if (act === 'warn') {
          await logModCase({ guild_id: ix.guild_id, target_id: targetId, target_name: targetName, actor_id: uid, actor_name: uname, actor_role: isAdminMember(ix) ? 'admin' : 'mod', action: 'warn', reason });
          const warns = await sb(`mod_cases?target_id=eq.${encodeURIComponent(targetId)}&action=eq.warn&active=eq.true&select=id`);
          return reply(`warned <@${targetId}> (#${(warns || []).length})\nreason: ${reason}`, { title: 'mod log', color: 0xf59e0b });
        }
        if (act === 'warns') {
          const cases = await sb(`mod_cases?target_id=eq.${encodeURIComponent(targetId)}&active=eq.true&order=created_at.desc&limit=10`);
          if (!cases || !cases.length) return reply(`<@${targetId}> has a clean record.`, { title: 'mod record', color: 0x15803d, ephemeral: true });
          return reply(cases.map((c) => `\`#${c.id}\` **${c.action}** by ${c.actor_name || c.actor_id} - ${c.reason || '-'}`).join('\n'), { title: `record: ${targetName}`, color: 0xf59e0b, ephemeral: true });
        }
        if (act === 'clearwarns') {
          await sb(`mod_cases?target_id=eq.${encodeURIComponent(targetId)}&action=eq.warn&active=eq.true`, { method: 'PATCH', body: { active: false } });
          return reply(`cleared warnings for <@${targetId}>.`, { color: 0x15803d, ephemeral: true });
        }
        if (act === 'timeout' || act === 'untimeout') {
          const until = act === 'timeout' ? new Date(Date.now() + mins * 60000).toISOString() : null;
          const r = await fetch(`https://discord.com/api/v10/guilds/${ix.guild_id}/members/${targetId}`, { method: 'PATCH', headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json', 'X-Audit-Log-Reason': encodeURIComponent(reason) }, body: JSON.stringify({ communication_disabled_until: until }) });
          if (!r.ok) return reply('discord rejected that (check role order & Moderate Members perm).', { color: 0xe11d48, ephemeral: true });
          await logModCase({ guild_id: ix.guild_id, target_id: targetId, target_name: targetName, actor_id: uid, actor_name: uname, actor_role: isAdminMember(ix) ? 'admin' : 'mod', action: act, reason, duration_mins: act === 'timeout' ? mins : null });
          return reply(act === 'timeout' ? `timed out <@${targetId}> for **${mins}m**.\nreason: ${reason}` : `removed timeout on <@${targetId}>.`, { title: 'mod log', color: act === 'timeout' ? 0xe11d48 : 0x15803d });
        }
        if (act === 'freeze' || act === 'unfreeze') {
          await getUser(targetId, targetName);
          await saveUser(targetId, { frozen: act === 'freeze', frozen_reason: act === 'freeze' ? reason : null });
          await logModCase({ guild_id: ix.guild_id, target_id: targetId, target_name: targetName, actor_id: uid, actor_name: uname, actor_role: isAdminMember(ix) ? 'admin' : 'mod', action: act, reason });
          return reply(act === 'freeze' ? `froze economy for <@${targetId}>.\nreason: ${reason}` : `unfroze <@${targetId}>.`, { title: 'mod log', color: act === 'freeze' ? 0xe11d48 : 0x15803d });
        }
        if (act === 'kick') {
          const r = await fetch(`https://discord.com/api/v10/guilds/${ix.guild_id}/members/${targetId}`, { method: 'DELETE', headers: { Authorization: `Bot ${BOT_TOKEN}`, 'X-Audit-Log-Reason': encodeURIComponent(reason) } });
          if (!r.ok) return reply('couldnt kick (check role order & Kick Members perm).', { color: 0xe11d48, ephemeral: true });
          await logModCase({ guild_id: ix.guild_id, target_id: targetId, target_name: targetName, actor_id: uid, actor_name: uname, actor_role: isAdminMember(ix) ? 'admin' : 'mod', action: 'kick', reason });
          return reply(`kicked **${targetName}**.\nreason: ${reason}`, { title: 'mod log', color: 0xe11d48 });
        }
      }

      // ===== ADMIN =====
      if (cmd === 'admin') {
        if (!isAdminMember(ix)) return reply('admins only.', { color: 0xe11d48, ephemeral: true });
        const act = opts.action, targetId = opts.member;
        const resolved = targetId ? ix.data.resolved?.users?.[targetId] : null;
        const targetName = resolved?.global_name || resolved?.username || targetId;
        const amt = Number(opts.amount || 0), val = (opts.value || '').trim();

        if (act === 'setcatch') {
          const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
          settings.catch_channel_id = ix.channel_id;
          await setMeta('settings', settings);
          return reply(`wild rodents will now spawn in <#${ix.channel_id}>.`, { color: 0x22c55e, ephemeral: true });
        }
        if (act === 'forcespawn') {
          const settings = await getMeta('settings', { catch_channel_id: '' });
          const chId = settings.catch_channel_id || ENV_CATCH_CHANNEL || ix.channel_id;
          const isTier = TIER_WEIGHTS.some((t) => t.tier === val.toLowerCase());
          const sp = await spawnWildRodent(origin, chId, { forceTier: isTier ? val.toLowerCase() : null, forceSpeciesId: val && !isTier ? val : null });
          return reply(`spawned **${sp.species.name}** (${sp.species.tier}) in <#${chId}>.`, { color: 0x22c55e, ephemeral: true });
        }
        if (act === 'give' || act === 'take' || act === 'set') {
          if (!targetId) return reply('pick a member.', { color: 0xe11d48, ephemeral: true });
          const tu = await getUser(targetId, targetName);
          const nextW = act === 'give' ? Number(tu.wallet) + Math.abs(amt) : act === 'take' ? Math.max(0, Number(tu.wallet) - Math.abs(amt)) : Math.max(0, amt);
          await saveUser(targetId, { wallet: nextW });
          return reply(`<@${targetId}> wallet -> **${chips(nextW)}**.`, { color: 0x22c55e, ephemeral: true });
        }
        if (act === 'resetcd') {
          if (!targetId) return reply('pick a member.', { color: 0xe11d48, ephemeral: true });
          await getUser(targetId, targetName);
          await saveUser(targetId, { cd_daily: null, cd_burrow: null, cd_work: null, cd_forage: null, cd_skill: null, cd_fun: null, cd_expedition: null, cd_crime: null, cd_rob: null, cd_heist: null, cd_casino: null, cd_dark: null });
          return reply(`reset cooldowns for <@${targetId}>.`, { color: 0x22c55e, ephemeral: true });
        }
        if (act === 'wipe') {
          if (!targetId) return reply('pick a member.', { color: 0xe11d48, ephemeral: true });
          await saveUser(targetId, { wallet: 100, vault: 0, vault_cap: 2500, karma: 0, bounty: 0, burrow_level: 0, padlocks: 0, lucky_crumbs: 0, fake_alibis: 0, bolt_cutters: 0, loaded_dice: 0, tax_dodges: 0, portfolio: {}, items: {}, squad: [] });
          return reply(`wiped <@${targetId}>.`, { color: 0xe11d48, ephemeral: true });
        }
        if (act === 'ban' || act === 'unban') {
          const id = act === 'ban' ? targetId : (val || targetId);
          if (!id) return reply('provide member or user ID.', { color: 0xe11d48, ephemeral: true });
          const reason = val || 'admin action';
          const r = await fetch(`https://discord.com/api/v10/guilds/${ix.guild_id}/bans/${encodeURIComponent(id)}`, {
            method: act === 'ban' ? 'PUT' : 'DELETE',
            headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json', 'X-Audit-Log-Reason': encodeURIComponent(reason) },
            body: act === 'ban' ? JSON.stringify({ delete_message_seconds: 0 }) : undefined,
          });
          if (!r.ok) return reply('discord rejected that (check Ban Members perm).', { color: 0xe11d48, ephemeral: true });
          await logModCase({ guild_id: ix.guild_id, target_id: id, target_name: targetName || id, actor_id: uid, actor_name: uname, actor_role: 'admin', action: act, reason });
          return reply(`${act === 'ban' ? 'banned' : 'unbanned'} \`${id}\`.`, { color: act === 'ban' ? 0xe11d48 : 0x15803d, ephemeral: true });
        }
        if (act === 'maintenance') {
          const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
          settings.maintenance = !settings.maintenance;
          await setMeta('settings', settings);
          return reply(`maintenance: **${settings.maintenance ? 'ON' : 'OFF'}**.`, { color: settings.maintenance ? 0xe11d48 : 0x22c55e, ephemeral: true });
        }
        if (act === 'togglegame') {
          const gk = val.toLowerCase();
          if (!gk) return reply('pass game name in `value`.', { color: 0xe11d48, ephemeral: true });
          const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
          const list = Array.isArray(settings.disabled_games) ? settings.disabled_games : [];
          const has = list.includes(gk);
          settings.disabled_games = has ? list.filter((x) => x !== gk) : [...list, gk];
          await setMeta('settings', settings);
          return reply(`\`${gk}\` -> **${has ? 'ENABLED' : 'DISABLED'}**.`, { color: 0x3b82f6, ephemeral: true });
        }
        if (act === 'marketshock') {
          const sid = val.toLowerCase();
          if (!STOCKS.some((s) => s.id === sid)) return reply('stock must be crumb, gouda, cheddar, or gold.', { color: 0xe11d48, ephemeral: true });
          const pct = Math.max(-50, Math.min(80, amt || 25));
          const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
          settings.market_bias = settings.market_bias || {};
          settings.market_bias[sid] = { hr: Math.floor(Date.now() / 3600000), pct };
          await setMeta('settings', settings);
          return reply(`shocked **${sid}** by **${pct >= 0 ? '+' : ''}${pct}%**.`, { color: 0xeab308, ephemeral: true });
        }
      }

      // ===== ECONOMY GUARD (parallel + cached) =====
      const [settings, user] = await Promise.all([
        getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} }, 15000),
        getUser(uid, uname),
      ]);
      if (settings.maintenance && !isAdminMember(ix)) return reply('economy paused for maintenance.', { color: 0x71717a, ephemeral: true });
      const disabledGames = Array.isArray(settings.disabled_games) ? settings.disabled_games : [];

      if (cmd === 'chips') {
        const view = opts.view || 'wallet';
        const targetId = opts.member || uid;
        const resolved = opts.member ? ix.data.resolved?.users?.[targetId] : dUser;
        const targetName = resolved?.global_name || resolved?.username || uname;
        if (targetId !== uid) await getUser(targetId, targetName).catch(() => {});
        return { type: 4, data: buildCardMessage(origin, view, targetId, targetName, resolved?.avatar || '0') };
      }

      if (user.frozen && !['inv', 'zoo'].includes(cmd)) {
        return reply(`economy account frozen.${user.frozen_reason ? ` reason: ${user.frozen_reason}` : ''}`, { color: 0xe11d48, ephemeral: true });
      }

      if (cmd === 'shop') {
        return { type: 4, data: await renderShopPayload(origin, uid, opts.category || 'gear', 0, '', user) };
      }

      if (cmd === 'inv') {
        return { type: 4, data: await renderInvPayload(origin, uid, uid, opts.tab || 'items', 0, '', user) };
      }

      if (cmd === 'zoo') {
        const targetId = opts.member || uid;
        const resolved = opts.member ? ix.data.resolved?.users?.[targetId] : dUser;
        await getUser(targetId, resolved?.global_name || resolved?.username).catch(() => {});
        return { type: 4, data: await renderInvPayload(origin, uid, targetId, 'zoo', 0) };
      }

      if (cmd === 'gift') {
        const targetId = opts.member, sid = (opts.species || '').trim().toLowerCase();
        if (targetId === uid) return reply('cant gift yourself.', { color: 0xe11d48, ephemeral: true });
        if (ix.data.resolved?.users?.[targetId]?.bot) return reply('bots dont collect rats.', { color: 0xe11d48, ephemeral: true });

        const owned = await sb(`user_rodents?user_id=eq.${encodeURIComponent(uid)}&species_id=eq.${encodeURIComponent(sid)}&select=*`);
        if (!owned || !owned[0] || Number(owned[0].count) < 2) {
          return reply('you need at least **2** of that species to gift a duplicate (check IDs in `/zoo`).', { color: 0xe11d48, ephemeral: true });
        }
        const spRows = await sb(`rodent_species?id=eq.${encodeURIComponent(sid)}&select=*`);
        const species = spRows && spRows[0];
        if (!species) return reply('unknown species ID.', { color: 0xe11d48, ephemeral: true });

        const tName = ix.data.resolved?.users?.[targetId]?.global_name || ix.data.resolved?.users?.[targetId]?.username;
        await sb(`user_rodents?user_id=eq.${encodeURIComponent(uid)}&species_id=eq.${encodeURIComponent(sid)}`, {
          method: 'PATCH',
          body: { count: Number(owned[0].count) - 1 },
        });
        const tRows = await sb(`user_rodents?user_id=eq.${encodeURIComponent(targetId)}&species_id=eq.${encodeURIComponent(sid)}&select=*`);
        await getUser(targetId, tName);
        if (tRows && tRows[0]) {
          await sb(`user_rodents?user_id=eq.${encodeURIComponent(targetId)}&species_id=eq.${encodeURIComponent(sid)}`, { method: 'PATCH', body: { count: Number(tRows[0].count) + 1 } });
        } else {
          await sb('user_rodents', { method: 'POST', body: { user_id: targetId, species_id: sid, count: 1 } });
        }
        return reply(`<@${uid}> gifted a **${species.name}** (${species.tier.toUpperCase()}) to <@${targetId}>.`, { color: 0x15803d });
      }

      if (cmd === 'squad') {
        const act = opts.action;
        const [ownedRows, allSpecies] = await Promise.all([
          sb(`user_rodents?user_id=eq.${encodeURIComponent(uid)}&select=*`),
          sb('rodent_species?select=*'),
        ]);
        const spMap = Object.fromEntries((allSpecies || []).map((s) => [s.id, s]));
        const ownedIds = new Set((ownedRows || []).map((r) => r.species_id));
        let squad = Array.isArray(user.squad) ? [...user.squad].filter((id) => ownedIds.has(id)).slice(0, 3) : [];

        if (act === 'auto') {
          squad = [...ownedIds]
            .map((id) => spMap[id])
            .filter(Boolean)
            .sort((a, b) => b.power - a.power)
            .slice(0, 3)
            .map((s) => s.id);
          await saveUser(uid, { squad });
        } else if (act === 'equip') {
          const slot = (opts.slot || 1) - 1, sid = (opts.species || '').trim().toLowerCase();
          if (!ownedIds.has(sid)) return reply('you dont own that species (check IDs in `/zoo`).', { color: 0xe11d48, ephemeral: true });
          squad = squad.filter((x) => x !== sid);
          squad[slot] = sid;
          squad = squad.filter(Boolean).slice(0, 3);
          await saveUser(uid, { squad });
        }

        const totalPwr = squad.reduce((s, id) => s + Number(spMap[id]?.power || 0), 0);
        const squadLines = squad.length
          ? squad.map((id, i) => `${i + 1}. **${spMap[id]?.name || id}** [${(spMap[id]?.tier || '').toUpperCase()}] — pwr **${spMap[id]?.power || 0}**`).join('\n')
          : 'empty — catch rodents first, then run `/squad auto`.';

        if (act === 'view' || act === 'auto' || act === 'equip') {
          return reply(`${squadLines}\n\ntotal squad power: **${totalPwr}**`, { title: `${uname}'s squad`, color: 0x0284c7 });
        }

        if (!squad.length) return reply('equip a squad first with `/squad auto`.', { color: 0xe11d48, ephemeral: true });

        if (act === 'expedition') {
          const wait = cdLeft(user, 'cd_expedition');
          if (wait > 0) return reply(`squad resting — ready in **${fmtWait(wait)}**.`, { color: 0xd97706, ephemeral: true });
          const pay = Math.round(90 + totalPwr * (1.2 + Math.random() * 0.7));
          const gotCrate = Math.random() < 0.28;
          const bag = user.items && typeof user.items === 'object' ? { ...user.items } : {};
          if (gotCrate) bag.mystery_crate = Number(bag.mystery_crate || 0) + 1;
          await saveUser(uid, { wallet: Number(user.wallet) + pay, items: bag, cd_expedition: new Date().toISOString() });
          return reply(
            `${squadLines}\n\nreturned with **+${chips(pay)}**${gotCrate ? ' + **1 Burrow Crate** (open in `/inv`)!' : '.'}\nwallet: **${chips(Number(user.wallet) + pay)}**`,
            { color: 0x15803d, image: animUrl(origin, { anim: 'squad', m: 'exp', r1: String(totalPwr), pay: String(pay) }), components: stashBtn(uid) }
          );
        }

        if (act === 'battle') {
          const oppId = opts.member;
          if (!oppId || oppId === uid) return reply('pick another member to battle.', { color: 0xe11d48, ephemeral: true });
          const [opp, oppOwned] = await Promise.all([
            getUser(oppId, ix.data.resolved?.users?.[oppId]?.global_name || ix.data.resolved?.users?.[oppId]?.username),
            sb(`user_rodents?user_id=eq.${encodeURIComponent(oppId)}&select=species_id`),
          ]);
          const oppOwnedSet = new Set((oppOwned || []).map((r) => r.species_id));
          let oppSquad = Array.isArray(opp.squad) ? opp.squad.filter((id) => oppOwnedSet.has(id)).slice(0, 3) : [];
          if (!oppSquad.length) {
            oppSquad = [...oppOwnedSet].map((id) => spMap[id]).filter(Boolean).sort((a, b) => b.power - a.power).slice(0, 3).map((s) => s.id);
          }
          if (!oppSquad.length) return reply(`<@${oppId}> has no rodents yet.`, { color: 0x71717a, ephemeral: true });

          const oppPwr = oppSquad.reduce((s, id) => s + Number(spMap[id]?.power || 0), 0);
          const myRoll = Math.round(totalPwr * (0.8 + Math.random() * 0.45));
          const oppRoll = Math.round(oppPwr * (0.8 + Math.random() * 0.45));
          const won = myRoll >= oppRoll;
          const reward = 120;
          if (won) await saveUser(uid, { wallet: Number(user.wallet) + reward });
          else await saveUser(oppId, { wallet: Number(opp.wallet) + reward });

          return reply(
            `<@${uid}> (${squad.map((id) => spMap[id]?.name).join(', ')}) — roll **${myRoll}**\n` +
            `<@${oppId}> (${oppSquad.map((id) => spMap[id]?.name).join(', ')}) — roll **${oppRoll}**\n\n` +
            `${won ? `<@${uid}>` : `<@${oppId}>`} wins the clash (**+${chips(reward)}**)!`,
            { color: won ? 0x22c55e : 0xe11d48, image: animUrl(origin, { anim: 'squad', m: 'battle', n1: uname, n2: opp.username || 'Rival', r1: String(myRoll), r2: String(oppRoll), pay: String(reward) }) }
          );
        }
      }

      const wallet = Number(user.wallet), vault = Number(user.vault), cap = Number(user.vault_cap), karma = Number(user.karma);
      const portfolio = user.portfolio && typeof user.portfolio === 'object' ? user.portfolio : {};

      if (cmd === 'duel') {
        if (disabledGames.includes('duel')) return reply('duels disabled.', { color: 0x71717a, ephemeral: true });
        const targetId = opts.member, bet = opts.bet;
        if (targetId === uid || ix.data.resolved?.users?.[targetId]?.bot) return reply('pick a real opponent.', { color: 0xe11d48, ephemeral: true });
        if (wallet < bet) return reply(`only have **${chips(wallet)}**.`, { color: 0xe11d48, ephemeral: true });
        const targetName = ix.data.resolved?.users?.[targetId]?.global_name || ix.data.resolved?.users?.[targetId]?.username || 'member';
        const target = await getUser(targetId, targetName);
        if (Number(target.wallet) < bet) return reply(`<@${targetId}> only has **${chips(target.wallet)}**.`, { color: 0xe11d48, ephemeral: true });
        const duelId = shortId();
        await sb('economy_duels', { method: 'POST', body: { id: duelId, p1_id: uid, p1_name: uname, p2_id: targetId, p2_name: targetName, bet, trap_idx: rand(0, 5), opened: [], turn_id: targetId, status: 'pending' } });
        return reply(`<@${targetId}>, <@${uid}> challenged you for **${chips(bet)}** each (pot **${chips(bet * 2)}**).`, {
          title: 'mousetrap duel',
          color: 0xf59e0b,
          content: `<@${targetId}>`,
          components: [{ type: 1, components: [{ type: 2, style: 3, label: `accept (${num(bet)})`, custom_id: `dacc:${duelId}` }, { type: 2, style: 2, label: 'dodge', custom_id: `ddec:${duelId}` }] }],
        });
      }

      if (cmd === 'bounty') {
        if (!opts.target) {
          const wanted = await sb('economy_users?bounty=gt.0&select=user_id,username,bounty&order=bounty.desc&limit=10');
          if (!wanted || !wanted.length) return reply('board empty. `/bounty target:@member amount:200`.', { title: 'wanted board', color: 0x71717a });
          return reply(wanted.map((w, i) => `${i + 1}. **${w.username || 'member'}** (<@${w.user_id}>) - **${chips(w.bounty)}**`).join('\n'), { title: 'wanted board', color: 0xe11d48 });
        }
        const targetId = opts.target, amt = opts.amount || 200;
        if (targetId === uid || ix.data.resolved?.users?.[targetId]?.bot) return reply('pick a member.', { color: 0xe11d48, ephemeral: true });
        if (wallet < amt) return reply(`only have **${chips(wallet)}**.`, { color: 0xe11d48, ephemeral: true });
        const target = await getUser(targetId, ix.data.resolved?.users?.[targetId]?.global_name || ix.data.resolved?.users?.[targetId]?.username);
        const newBounty = Number(target.bounty || 0) + amt;
        await Promise.all([saveUser(uid, { wallet: wallet - amt }), saveUser(targetId, { bounty: newBounty })]);
        return reply(`posted **${chips(amt)}** on <@${targetId}>. total: **${chips(newBounty)}**.`, { title: 'bounty posted', color: 0xe11d48 });
      }

      if (cmd === 'market') {
        const action = opts.action;
        const market = getMarketSnapshot(settings.market_bias || {});
        if (action === 'view') {
          const holdings = market.items.filter((m) => Number(portfolio[m.id] || 0) > 0).map((m) => `${portfolio[m.id]} ${m.id}`);
          return reply(`**street:** ${market.headline}${holdings.length ? `\nholdings: ${holdings.join(', ')}` : ''}`, {
            color: 0x18181b,
            image: animUrl(origin, { view: 'market' }),
            components: [{ type: 1, components: [{ type: 2, style: 1, label: 'refresh chart', custom_id: 'mkt:view' }] }],
          });
        }
        const stockId = opts.stock, qty = opts.shares || 1, stock = market.items.find((m) => m.id === stockId);
        if (!stock) return reply('pick a stock.', { color: 0xe11d48, ephemeral: true });
        if (action === 'buy') {
          const cost = stock.price * qty;
          if (wallet < cost) return reply(`costs **${chips(cost)}**, wallet has **${chips(wallet)}**.`, { color: 0xe11d48, ephemeral: true });
          const nextPort = { ...portfolio, [stockId]: Number(portfolio[stockId] || 0) + qty };
          await saveUser(uid, { wallet: wallet - cost, portfolio: nextPort });
          return reply(`bought **${qty} ${stock.name}** @ ${stock.price} (**-${chips(cost)}**). holding **${nextPort[stockId]}**.`, { color: 0x15803d });
        }
        if (action === 'sell') {
          const owned = Number(portfolio[stockId] || 0);
          if (owned < qty) return reply(`only hold **${owned} ${stock.name}**.`, { color: 0xe11d48, ephemeral: true });
          const gain = stock.price * qty, nextPort = { ...portfolio, [stockId]: owned - qty };
          if (nextPort[stockId] <= 0) delete nextPort[stockId];
          await saveUser(uid, { wallet: wallet + gain, portfolio: nextPort });
          return reply(`sold **${qty} ${stock.name}** @ ${stock.price} (**+${chips(gain)}**). wallet: **${chips(wallet + gain)}**.`, { color: 0x15803d, components: stashBtn(uid) });
        }
      }

      if (cmd === 'vault') {
        if (opts.action === 'deposit') {
          const amt = opts.amount ? Math.min(opts.amount, wallet, Math.max(0, cap - vault)) : Math.min(wallet, Math.max(0, cap - vault));
          if (amt <= 0) return reply(`wallet: **${chips(wallet)}** | vault: **${num(vault)} / ${num(cap)}**.`, { color: 0xe11d48, ephemeral: true });
          await saveUser(uid, { wallet: wallet - amt, vault: vault + amt });
          return reply(`wallet left: **${chips(wallet - amt)}**`, { color: 0x15803d, image: animUrl(origin, { anim: 'vault', a: 'deposit', amt: String(amt), from: String(vault), to: String(vault + amt), cap: String(cap) }) });
        } else {
          const amt = opts.amount ? Math.min(opts.amount, vault) : vault;
          if (amt <= 0) return reply('vault empty.', { color: 0xe11d48, ephemeral: true });
          await saveUser(uid, { wallet: wallet + amt, vault: vault - amt });
          return reply(`wallet now: **${chips(wallet + amt)}**`, { color: 0x38bdf8, image: animUrl(origin, { anim: 'vault', a: 'withdraw', amt: String(amt), from: String(vault), to: String(vault - amt), cap: String(cap) }) });
        }
      }

      if (cmd === 'pay') {
        const targetId = opts.member, amt = opts.amount;
        if (targetId === uid || ix.data.resolved?.users?.[targetId]?.bot) return reply('pick a member.', { color: 0xe11d48, ephemeral: true });
        if (wallet < amt) return reply(`only have **${chips(wallet)}**.`, { color: 0xe11d48, ephemeral: true });
        const hasDodge = Number(user.tax_dodges || 0) > 0, tax = hasDodge ? 0 : Math.max(1, Math.floor(amt * 0.05)), sent = amt - tax;
        const target = await getUser(targetId, ix.data.resolved?.users?.[targetId]?.global_name || ix.data.resolved?.users?.[targetId]?.username);
        await Promise.all([saveUser(uid, { wallet: wallet - amt, ...(hasDodge ? { tax_dodges: Number(user.tax_dodges) - 1 } : {}) }), saveUser(targetId, { wallet: Number(target.wallet) + sent })]);
        return reply(`sent **${chips(sent)}** to <@${targetId}>${hasDodge ? ' (tax dodge)' : ` (-${tax} tax)`}. wallet: **${chips(wallet - amt)}**.`, { color: 0x15803d });
      }

      // ===== BRIGHT / GOOD GAMES (/earn) =====
      if (cmd === 'earn') {
        const game = opts.game;
        if (disabledGames.includes(game)) return reply(`\`${game}\` is disabled.`, { color: 0x71717a, ephemeral: true });
        const mult = karma >= 5 ? 1.1 : 1.0;

        if (game === 'burrow') {
          const burrow = BURROWS[Math.min(BURROWS.length - 1, Number(user.burrow_level || 0))];
          if (burrow.daily <= 0) return reply('upgrade burrow in `/shop` first.', { color: 0x71717a, ephemeral: true });
          const wait = cdLeft(user, 'cd_burrow');
          if (wait > 0) return reply(`refills in **${fmtWait(wait)}**.`, { color: 0xd97706, ephemeral: true });
          const pay = Math.round(burrow.daily * mult);
          await saveUser(uid, { wallet: wallet + pay, cd_burrow: new Date().toISOString() });
          return reply(`wallet: **${chips(wallet + pay)}**`, { color: 0x15803d, image: animUrl(origin, { anim: 'work', p: String(pay), sub: `${burrow.name} stash` }), components: stashBtn(uid) });
        }
        if (game === 'daily') {
          const wait = cdLeft(user, 'cd_daily');
          if (wait > 0) return reply(`daily resets in **${fmtWait(wait)}**.`, { color: 0xd97706, ephemeral: true });
          const last = user.cd_daily ? new Date(user.cd_daily).getTime() : 0;
          const streak = (last > 0 && Date.now() - last < 48 * 3600e3) ? Math.min(7, Number(user.daily_streak) + 1) : 1;
          const pay = Math.round((150 + (streak - 1) * 50) * mult);
          await saveUser(uid, { wallet: wallet + pay, daily_streak: streak, karma: karma + 2, cd_daily: new Date().toISOString() });
          return reply(`wallet: **${chips(wallet + pay)}**`, { color: 0xd97706, image: animUrl(origin, { anim: 'daily', s: String(streak), p: String(pay) }), components: stashBtn(uid) });
        }
        if (game === 'work') {
          const wait = cdLeft(user, 'cd_work');
          if (wait > 0) return reply(`next shift in **${fmtWait(wait)}**.`, { color: 0xd97706, ephemeral: true });
          const pay = Math.round(rand(120, 220) * mult);
          await saveUser(uid, { wallet: wallet + pay, karma: karma + 1, cd_work: new Date().toISOString() });
          return reply(`wallet: **${chips(wallet + pay)}**`, { color: 0x15803d, image: animUrl(origin, { anim: 'work', p: String(pay), sub: pick(WORK_LINES) }), components: stashBtn(uid) });
        }
        if (game === 'forage') {
          const wait = cdLeft(user, 'cd_forage');
          if (wait > 0) return reply(`wait **${fmtWait(wait)}**.`, { color: 0xd97706, ephemeral: true });
          const roll = Math.random();
          let tier = 'common', base = rand(80, 160);
          if (roll < 0.06) { tier = 'legend'; base = rand(420, 560); }
          else if (roll < 0.28) { tier = 'rare'; base = rand(210, 320); }
          const pay = Math.round(base * mult);
          await saveUser(uid, { wallet: wallet + pay, karma: karma + 1, cd_forage: new Date().toISOString() });
          return reply(`wallet: **${chips(wallet + pay)}**`, { color: tier === 'legend' ? 0xd97706 : tier === 'rare' ? 0x0284c7 : 0x15803d, image: animUrl(origin, { anim: 'forage', t: tier, p: String(pay) }), components: stashBtn(uid) });
        }
        if (['dig', 'haggle', 'kitchen'].includes(game)) {
          const wait = cdLeft(user, 'cd_fun');
          if (wait > 0) return reply(`next bright mini-game in **${fmtWait(wait)}**.`, { color: 0xd97706, ephemeral: true });
          const gameId = shortId();
          if (game === 'dig') {
            const state = { rocks: [0, 1, 2, 3, 4, 5, 6, 7, 8].sort(() => Math.random() - 0.5).slice(0, 2), opened: [] };
            await sb('economy_games', { method: 'POST', body: { id: gameId, user_id: uid, kind: 'dig', state, status: 'active' } });
            return reply('pick a plot below:', { color: 0xd97706, image: animUrl(origin, { anim: 'dig', o: '', done: '0', pot: '0' }), components: digComponents(gameId, state, false) });
          }
          if (game === 'haggle') {
            const startOffer = rand(120, 165), state = { offer: startOffer, patience: 3, round: 1 };
            await sb('economy_games', { method: 'POST', body: { id: gameId, user_id: uid, kind: 'haggle', state, status: 'active' } });
            return reply('make your move:', {
              color: 0xd97706,
              image: animUrl(origin, { anim: 'haggle', o: String(startOffer), p: '3', r: '1', st: 'play' }),
              components: [{ type: 1, components: [{ type: 2, style: 3, label: `accept (${startOffer})`, custom_id: `hag:${gameId}:take` }, { type: 2, style: 1, label: 'pitch quality', custom_id: `hag:${gameId}:pitch` }, { type: 2, style: 4, label: 'push higher', custom_id: `hag:${gameId}:push` }] }],
            });
          }
          const order = KITCHEN_STEPS.map((s) => pick(s.opts)), state = { order, picked: [] };
          await sb('economy_games', { method: 'POST', body: { id: gameId, user_id: uid, kind: 'kitchen', state, status: 'active' } });
          return reply(`${KITCHEN_STEPS[0].prompt}:`, {
            color: 0xd97706,
            image: animUrl(origin, { anim: 'kitchen', ord: order.join(','), pk: '' }),
            components: [{ type: 1, components: KITCHEN_STEPS[0].opts.map((o) => ({ type: 2, style: 2, label: o, custom_id: `kit:${gameId}:${o}` })) }],
          });
        }

        const wait = cdLeft(user, 'cd_skill');
        if (wait > 0) return reply(`next puzzle in **${fmtWait(wait)}**.`, { color: 0xd97706, ephemeral: true });
        let prompt, answer, wrongs, reward;
        if (game === 'unscramble') { const p = pick(UNSCRAMBLE); prompt = `unscramble: **\`${p.jumbled}\`**`; answer = p.word; wrongs = p.wrong; reward = 240; }
        else if (game === 'math') { const a = rand(12, 48), b = rand(7, 29), c = rand(2, 5), ans = a + b * c; prompt = `solve: **\`${a} + ${b} x ${c}\`**`; answer = String(ans); wrongs = [String(ans + rand(2, 9)), String(ans - rand(2, 9)), String((a + b) * c)]; reward = 220; }
        else { const t = pick(TRIVIA); prompt = t.q; answer = t.a; wrongs = t.wrong; reward = 280; }
        const choices = [{ label: answer, ok: 1 }, ...wrongs.map((w) => ({ label: w, ok: 0 }))].sort(() => Math.random() - 0.5);
        return reply(`${prompt} (**+${chips(reward)}**)`, { color: 0x0284c7, components: [{ type: 1, components: choices.map((c, idx) => ({ type: 2, style: 2, label: c.label, custom_id: `sk:${uid}:${c.ok}:${reward}:${idx}` })) }] });
      }

      // ===== DARK / EVIL GAMES (/shady) =====
      if (cmd === 'shady') {
        const game = opts.game;
        if (disabledGames.includes(game)) return reply(`\`${game}\` is disabled.`, { color: 0x71717a, ephemeral: true });
        const outlawMult = karma <= -5 ? 1.15 : 1.0;

        if (game === 'crime') {
          const wait = cdLeft(user, 'cd_crime');
          if (wait > 0) return reply(`wait **${fmtWait(wait)}**.`, { color: 0xd97706, ephemeral: true });
          if (Math.random() < 0.6) {
            const win = Math.round(rand(220, 380) * outlawMult);
            await saveUser(uid, { wallet: wallet + win, karma: karma - 2, cd_crime: new Date().toISOString() });
            return reply(`wallet: **${chips(wallet + win)}**`, { color: 0xa855f7, image: animUrl(origin, { anim: 'heist', k: 'ALLEY CRIME', w: '1', d: String(win), sub: 'clean getaway' }), components: stashBtn(uid) });
          } else {
            const alibi = Number(user.fake_alibis) > 0, fine = Math.min(wallet, alibi ? Math.floor(rand(120, 220) / 2) : rand(120, 220));
            await saveUser(uid, { wallet: wallet - fine, karma: karma - 1, cd_crime: new Date().toISOString(), ...(alibi ? { fake_alibis: Number(user.fake_alibis) - 1 } : {}) });
            return reply(`wallet: **${chips(wallet - fine)}**`, { color: 0xe11d48, image: animUrl(origin, { anim: 'heist', k: 'ALLEY CRIME', w: '0', d: String(-fine), sub: alibi ? 'alibi cut bail' : 'caught' }) });
          }
        }

        if (game === 'rob') {
          const wait = cdLeft(user, 'cd_rob');
          if (wait > 0) return reply(`wait **${fmtWait(wait)}**.`, { color: 0xd97706, ephemeral: true });
          const targetId = opts.target;
          if (!targetId || targetId === uid || ix.data.resolved?.users?.[targetId]?.bot) return reply('pick a member.', { color: 0xe11d48, ephemeral: true });
          if (wallet < 200) return reply('need **200 chips** for bail.', { color: 0xe11d48, ephemeral: true });
          const victim = await getUser(targetId), vWallet = Number(victim.wallet);
          if (victim.ghost_cloak_until && new Date(victim.ghost_cloak_until).getTime() > Date.now()) return reply(`<@${targetId}> is ghost cloaked.`, { color: 0x71717a, ephemeral: true });
          if (vWallet < 200) return reply(`<@${targetId}> barely has 200 chips.`, { color: 0x71717a, ephemeral: true });
          if (victim.rob_shield_until && new Date(victim.rob_shield_until).getTime() > Date.now()) return reply(`<@${targetId}> was hit recently.`, { color: 0x71717a, ephemeral: true });

          let usedCutters = false, subNote = 'pocket picked';
          if (Number(victim.padlocks) > 0) {
            if (Number(user.bolt_cutters || 0) > 0) {
              usedCutters = true; subNote = 'bolt cutters broke padlock';
              await saveUser(targetId, { padlocks: Number(victim.padlocks) - 1 });
            } else {
              const fine = Math.min(wallet, 180);
              await Promise.all([saveUser(targetId, { padlocks: Number(victim.padlocks) - 1 }), saveUser(uid, { wallet: wallet - fine, karma: karma - 2, cd_rob: new Date().toISOString() })]);
              return reply(`padlock snapped. wallet: **${chips(wallet - fine)}**`, { color: 0xe11d48, image: animUrl(origin, { anim: 'heist', k: 'PICKPOCKET', w: '0', d: String(-fine), sub: 'padlock blocked' }) });
            }
          }
          if (Math.random() < 0.44) {
            const stolen = Math.max(40, Math.floor(vWallet * (rand(15, 35) / 100))), bountyClaim = Number(victim.bounty || 0), totalGain = stolen + bountyClaim;
            await Promise.all([
              saveUser(targetId, { wallet: vWallet - stolen, rob_shield_until: new Date(Date.now() + 12 * 3600e3).toISOString(), bounty: 0 }),
              saveUser(uid, { wallet: wallet + totalGain, karma: karma - 3, cd_rob: new Date().toISOString(), ...(usedCutters ? { bolt_cutters: Number(user.bolt_cutters) - 1 } : {}) }),
            ]);
            return reply(`hit <@${targetId}> for **+${chips(stolen)}**${bountyClaim > 0 ? ` + **${chips(bountyClaim)}** bounty` : ''}. wallet: **${chips(wallet + totalGain)}**`, {
              color: 0xa855f7,
              image: animUrl(origin, { anim: 'heist', k: 'PICKPOCKET', w: '1', d: String(totalGain), sub: subNote }),
              components: [{ type: 1, components: [{ type: 2, style: 2, label: 'stash in vault', custom_id: `dep:${uid}` }, { type: 2, style: 4, label: 'revenge: 200 bounty', custom_id: `bty:${targetId}:${uid}` }] }],
            });
          } else {
            const alibi = Number(user.fake_alibis) > 0, fine = Math.min(wallet, alibi ? Math.floor(rand(150, 260) / 2) : rand(150, 260));
            await saveUser(uid, { wallet: wallet - fine, karma: karma - 2, cd_rob: new Date().toISOString(), ...(alibi ? { fake_alibis: Number(user.fake_alibis) - 1 } : {}), ...(usedCutters ? { bolt_cutters: Number(user.bolt_cutters) - 1 } : {}) });
            return reply(`caught robbing <@${targetId}>. wallet: **${chips(wallet - fine)}**`, { color: 0xe11d48, image: animUrl(origin, { anim: 'heist', k: 'PICKPOCKET', w: '0', d: String(-fine), sub: 'busted' }) });
          }
        }

        if (game === 'heist') {
          const wait = cdLeft(user, 'cd_heist');
          if (wait > 0) return reply(`wait **${fmtWait(wait)}**.`, { color: 0xd97706, ephemeral: true });
          if (wallet < 150) return reply('need **150 chips** for bail.', { color: 0xe11d48, ephemeral: true });
          const heistId = shortId();
          await sb('economy_heists', { method: 'POST', body: { id: heistId, leader_id: uid, status: 'lobby', pot: 0, members: [{ id: uid, name: uname, crumb: Number(user.lucky_crumbs) > 0 }], choices: {} } });
          return reply(`crew (1/4):\n- <@${uid}>\n\nothers can join, or hit **start job** to run solo.`, {
            title: 'vault heist lobby',
            color: 0xa855f7,
            components: [{ type: 1, components: [{ type: 2, style: 3, label: 'join crew (1/4)', custom_id: `hjoin:${heistId}` }, { type: 2, style: 1, label: 'start job', custom_id: `hgo:${heistId}` }] }],
          });
        }

        if (['blackjack', 'cups', 'safecrack'].includes(game)) {
          const wait = cdLeft(user, 'cd_dark');
          if (wait > 0) return reply(`next back-alley game in **${fmtWait(wait)}**.`, { color: 0xd97706, ephemeral: true });
          const gameId = shortId();
          if (game === 'safecrack') {
            const state = { code: [1, 2, 3, 4].sort(() => Math.random() - 0.5).slice(0, 3), cur: [], tries: [] };
            await sb('economy_games', { method: 'POST', body: { id: gameId, user_id: uid, kind: 'safecrack', state, status: 'active' } });
            return reply('enter 3 digits:', { color: 0xa855f7, image: animUrl(origin, { anim: 'safe', cur: '', left: '4', ex: '0', nr: '0', st: 'play' }), components: safeComponents(gameId, state, false) });
          }
          const bet = opts.bet || 100;
          if (wallet < bet) return reply(`only have **${chips(wallet)}**.`, { color: 0xe11d48, ephemeral: true });
          if (game === 'cups') {
            const startIdx = rand(0, 2), pairs = [[0, 1], [1, 2], [0, 2]], moves = [pick(pairs), pick(pairs), pick(pairs)];
            let pos = startIdx;
            for (const [a, b] of moves) { if (pos === a) pos = b; else if (pos === b) pos = a; }
            await Promise.all([saveUser(uid, { wallet: wallet - bet }), sb('economy_games', { method: 'POST', body: { id: gameId, user_id: uid, kind: 'cups', state: { bet, startIdx, endIdx: pos }, status: 'active' } })]);
            return reply(`bet: **${chips(bet)}** (2.5x). track the chip:`, {
              color: 0xeab308,
              image: animUrl(origin, { anim: 'cups', st: 'shuffle', s: String(startIdx), m: moves.map(([a, b]) => `${a}${b}`).join(',') }),
              components: [{ type: 1, components: [0, 1, 2].map((i) => ({ type: 2, style: 2, label: `cup ${i + 1}`, custom_id: `cup:${gameId}:${i}` })) }],
            });
          }
          const deck = drawDeck(), player = [deck.pop(), deck.pop()], dealer = [deck.pop(), deck.pop()], pVal = handValue(player), newWallet = wallet - bet;
          if (pVal === 21) {
            const payout = Math.floor(bet * 2.5);
            await saveUser(uid, { wallet: newWallet + payout, karma: karma - 1, cd_dark: new Date().toISOString() });
            return reply(`natural 21. **+${chips(payout - bet)}** | wallet: **${chips(newWallet + payout)}**`, { color: 0x22c55e, image: animUrl(origin, { anim: 'bj', p: player.join(','), d: dealer.join(','), pv: '21', dv: String(handValue(dealer)), st: 'bj', b: String(bet) }), components: stashBtn(uid) });
          }
          await Promise.all([saveUser(uid, { wallet: newWallet }), sb('economy_games', { method: 'POST', body: { id: gameId, user_id: uid, kind: 'bj', state: { deck, player, dealer, bet }, status: 'active' } })]);
          return reply(`bet: **${chips(bet)}** | hand: **${pVal}**`, {
            color: 0xa855f7,
            image: animUrl(origin, { anim: 'bj', p: player.join(','), d: `${dealer[0]},??`, pv: String(pVal), dv: `${handValue([dealer[0]])}+?`, st: 'play', b: String(bet) }),
            components: [{ type: 1, components: [{ type: 2, style: 3, label: 'hit', custom_id: `bj:${gameId}:hit` }, { type: 2, style: 2, label: 'stand', custom_id: `bj:${gameId}:stand` }, { type: 2, style: 1, label: 'double', custom_id: `bj:${gameId}:dbl`, disabled: newWallet < bet }] }],
          });
        }

        const wait = cdLeft(user, 'cd_casino');
        if (wait > 0) return reply(`next casino bet in **${fmtWait(wait)}**.`, { color: 0xd97706, ephemeral: true });
        const bet = opts.bet || 100;
        if (wallet < bet) return reply(`only have **${chips(wallet)}**.`, { color: 0xe11d48, ephemeral: true });

        const hasLoaded = Number(user.loaded_dice || 0) > 0;
        let won = false, payout = 0, imgUrl = '';
        if (game === 'coinflip') {
          const guess = opts.pick === 'tails' ? 'tails' : 'heads';
          const res = Math.random() < (hasLoaded ? 0.65 : 0.5) ? guess : (guess === 'heads' ? 'tails' : 'heads');
          won = guess === res; payout = won ? bet * 2 : 0;
          imgUrl = animUrl(origin, { anim: 'coin', res, p: guess, w: won ? '1' : '0', d: String(payout - bet) });
        } else if (game === 'dice') {
          const guess = ['low', 'high', '7'].includes(opts.pick) ? opts.pick : 'high';
          let d1 = rand(1, 6), d2 = rand(1, 6), sum = d1 + d2;
          if (hasLoaded && Math.random() < 0.28) {
            if (guess === 'low' && sum > 6) { d1 = 2; d2 = 3; sum = 5; }
            else if (guess === 'high' && sum < 8) { d1 = 5; d2 = 4; sum = 9; }
            else if (guess === '7' && sum !== 7) { d1 = 3; d2 = 4; sum = 7; }
          }
          if (guess === 'low' && sum <= 6) { won = true; payout = Math.floor(bet * 1.9); }
          else if (guess === 'high' && sum >= 8) { won = true; payout = Math.floor(bet * 1.9); }
          else if (guess === '7' && sum === 7) { won = true; payout = Math.floor(bet * 4.5); }
          imgUrl = animUrl(origin, { anim: 'dice', d1: String(d1), d2: String(d2), p: guess, w: won ? '1' : '0', d: String(payout - bet) });
        } else if (game === 'slots') {
          const codes = ['C', 'R', 'D', 'K', 'B'], r = [pick(codes), pick(codes), pick(codes)];
          if (hasLoaded && r[0] !== r[1] && r[1] !== r[2] && r[0] !== r[2] && Math.random() < 0.45) r[1] = r[0] === 'B' ? 'C' : r[0];
          if (r[0] === r[1] && r[1] === r[2] && r[0] !== 'B') { won = true; payout = bet * (r[0] === 'K' || r[0] === 'D' ? 8 : 5); }
          else if ((r[0] === r[1] && r[0] !== 'B') || (r[1] === r[2] && r[1] !== 'B') || (r[0] === r[2] && r[0] !== 'B')) { won = true; payout = Math.floor(bet * 1.5); }
          imgUrl = animUrl(origin, { anim: 'slots', r: r.join(','), w: won ? '1' : '0', d: String(payout - bet) });
        } else {
          const mults = { '1.5x': 1.5, '2x': 2, '3x': 3, '5x': 5 }, guess = mults[opts.pick] ? opts.pick : '2x', m = mults[guess];
          won = Math.random() < Math.min(0.92, (0.92 / m) + (hasLoaded ? 0.14 : 0));
          payout = won ? Math.floor(bet * m) : 0;
          imgUrl = animUrl(origin, { anim: 'trap', m: guess, w: won ? '1' : '0', d: String(payout - bet) });
        }

        const newWallet = wallet - bet + payout;
        await saveUser(uid, { wallet: newWallet, karma: karma - 1, cd_casino: new Date().toISOString(), ...(hasLoaded ? { loaded_dice: Number(user.loaded_dice) - 1 } : {}) });
        return reply(`${hasLoaded ? '(loaded dice) ' : ''}wallet: **${chips(newWallet)}**`, { color: won ? 0x22c55e : 0xe11d48, image: imgUrl, components: won ? stashBtn(uid) : [] });
      }
    }
  } catch (err) {
    return reply(`error: \`${err.message.slice(0, 140)}\``, { color: 0xe11d48, ephemeral: true });
  }

  return null;
}


function getWaitUntil() {
  try {
    const ctx = globalThis[Symbol.for('@vercel/request-context')]?.get?.();
    if (ctx && typeof ctx.waitUntil === 'function') return ctx.waitUntil.bind(ctx);
  } catch {}
  return null;
}

async function deliverDeferred(ix, result) {
  if (!result || !ix.token) return;
  const base = `https://discord.com/api/v10/webhooks/${APP_ID}/${ix.token}`;
  const isButton = ix.type === 3;
  // For button clicks deferred with type 6: type 7 edits the original message, type 4 posts a follow-up (keeps ephemeral!)
  if (isButton && result.type === 4) {
    await fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result.data || {}),
    });
  } else {
    const { flags, ...rest } = result.data || {};
    await fetch(`${base}/messages/@original`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rest),
    });
  }
}

export async function POST(request) {
  const rawBuf = Buffer.from(await request.arrayBuffer());
  const sig = request.headers.get('x-signature-ed25519');
  const ts = request.headers.get('x-signature-timestamp');

  if (!verifySig(rawBuf, sig, ts)) return new Response('bad signature', { status: 401 });

  const ix = JSON.parse(rawBuf.toString('utf8'));
  if (ix.type === 1) return Response.json({ type: 1 });

  const origin = new URL(request.url).origin;
  const waitUntil = getWaitUntil();
  const work = handleInteraction(ix, origin).catch((err) =>
    reply(`error: \`${String(err?.message || err).slice(0, 140)}\``, { color: 0xe11d48, ephemeral: true })
  );

  // If Vercel waitUntil is available, auto-defer at 1.4s so Discord's 3s cutoff NEVER fails!
  if (waitUntil && (ix.type === 2 || ix.type === 3)) {
    const TIMEOUT = Symbol('defer');
    let timer;
    const raced = await Promise.race([
      work,
      new Promise((resolve) => { timer = setTimeout(() => resolve(TIMEOUT), 1400); }),
    ]);
    clearTimeout(timer);

    if (raced !== TIMEOUT) {
      return raced ? Response.json(raced) : new Response('bad request', { status: 400 });
    }

    waitUntil(work.then((res) => deliverDeferred(ix, res)).catch(() => {}));
    if (ix.type === 3) {
      return Response.json({ type: 6 }); // Silent button defer
    }
    const deferEph = ix.data?.name === 'admin';
    return Response.json(deferEph ? { type: 5, data: { flags: 64 } } : { type: 5 });
  }

  const result = await work;
  return result ? Response.json(result) : new Response('bad request', { status: 400 });
}
