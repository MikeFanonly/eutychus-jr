import { createPublicKey, verify, randomBytes } from 'node:crypto';

const APP_ID = process.env.JR_APP_ID;
const PUBLIC_KEY = process.env.JR_PUBLIC_KEY;
const BOT_TOKEN = process.env.JR_BOT_TOKEN;
const SETUP_SECRET = process.env.JR_SETUP_SECRET;
const CROWN_ROLE_ID = process.env.CROWN_ROLE_ID || '';
const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;

// Want to sell extra Discord roles? Add lines here and revisit the ?register= link.
// Example: { id: 'role_vip', name: 'Cheddar Baron', price: 5000, roleId: '123456789012345678' }
const SHOP_ROLES = [];

const ITEMS = {
  padlock: { name: 'Padlock', price: 400 },
  lucky_crumb: { name: 'Lucky Crumb', price: 500 },
  fake_alibi: { name: 'Fake Alibi', price: 600 },
  vault_upgrade: { name: 'Vault Upgrade (+2,500 cap)', price: 1500 },
};

const BURROWS = [
  { level: 0, name: 'Cardboard Box', price: 0, daily: 0 },
  { level: 1, name: 'Sewer Pipe', price: 3000, daily: 140 },
  { level: 2, name: 'Pantry Loft', price: 9000, daily: 300 },
  { level: 3, name: 'Cheese Penthouse', price: 22000, daily: 580 },
];

const BLACK_MARKET_POOL = {
  bolt_cutters: { id: 'bolt_cutters', name: 'Bolt Cutters', basePrice: 700, stock: 3, note: 'snaps right through a padlock on your next rob' },
  loaded_dice: { id: 'loaded_dice', name: 'Loaded Dice', basePrice: 650, stock: 3, note: 'tilts the odds on your next casino bet' },
  ghost_cloak: { id: 'ghost_cloak', name: 'Ghost Cloak', basePrice: 800, stock: 2, note: 'keeps robbers off you for 24h' },
  tax_dodge: { id: 'tax_dodge', name: 'Tax Dodge', basePrice: 350, stock: 3, note: '0% tax on your next /pay transfer' },
};

const STOCKS = [
  { id: 'crumb', name: 'Crumb Coin', base: 120, vol: 0.24 },
  { id: 'gouda', name: 'Aged Gouda', base: 260, vol: 0.16 },
  { id: 'cheddar', name: 'Lab Cheddar', base: 420, vol: 0.12 },
  { id: 'gold', name: 'Sewer Gold', base: 750, vol: 0.18 },
];

const MARKET_NEWS_UP = [
  'someone left the pantry unlocked overnight',
  'rat king bought the dip and panicked everyone into buying',
  'fresh wheel shipment rolled into the burrow early',
  'back-alley tasting went viral, buyers scrambling',
];

const MARKET_NEWS_DOWN = [
  'health inspector walked through the kitchen',
  'cat camped outside the storage vent all morning',
  'big holder dumped half their stash for vault upgrades',
  'mold rumor tanked half the street',
];

const COOLDOWNS = {
  cd_daily: 24 * 3600e3,
  cd_burrow: 24 * 3600e3,
  cd_work: 6 * 3600e3,
  cd_forage: 4 * 3600e3,
  cd_skill: 6 * 3600e3,
  cd_crime: 6 * 3600e3,
  cd_rob: 12 * 3600e3,
  cd_heist: 12 * 3600e3,
  cd_casino: 2 * 3600e3,
};

const WORK_LINES = [
  'swept the burrow floors and got paid',
  'stacked cheese wheels for a few hours and made',
  'ran errands in the lab, easy',
  'watched the door while everyone else slacked off. earned',
  'sorted out the crumb stash and pocketed',
  'cleaned up the sewer pipes and walked away with',
];

const FORAGE_COMMON = [
  'dug around behind the fridge and found',
  'checked under the floorboards and grabbed',
  'poked around the burrow and scraped together',
  'found a forgotten wrapper with',
];

const FORAGE_RARE = [
  'nice find, pulled a wedge of aged gouda worth',
  'spotted a hidden stash behind the pipes worth',
  'lucky spot, grabbed a rare crumb pouch worth',
];

const FORAGE_LEGEND = [
  'no way, you actually found a block of golden cheddar worth',
  'huge find, stumbled onto a sealed reserve stash worth',
];

const CRIME_WIN = [
  'snuck a tray out the back kitchen and made',
  'picked a loose locker in the sewer and walked off with',
  'swiped a stash while nobody was looking. got',
  'slipped past the cat and grabbed',
];

const CRIME_FAIL = [
  'got caught red handed. paid',
  'tripped a wire and had to drop',
  'ran straight into a guard. cost you',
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
  { q: 'what is the chemical symbol for gold?', a: 'Au', wrong: ['Ag', 'Gd', 'Go'] },
  { q: 'which cheese usually goes on a margherita pizza?', a: 'Mozzarella', wrong: ['Cheddar', 'Gouda', 'Brie'] },
  { q: 'what is the biggest ocean on earth?', a: 'Pacific', wrong: ['Atlantic', 'Indian', 'Arctic'] },
  { q: 'how many legs does a spider have?', a: '8', wrong: ['6', '10', '12'] },
  { q: 'what gas do plants take in from the air?', a: 'CO2', wrong: ['Oxygen', 'Nitrogen', 'Helium'] },
];

const COMMANDS = [
  {
    name: 'earn',
    description: 'play safe games or claim your burrow stash',
    options: [{
      name: 'game',
      description: 'what do you want to do',
      type: 3,
      required: true,
      choices: [
        { name: 'daily (24h)', value: 'daily' },
        { name: 'burrow stash (24h passive)', value: 'burrow' },
        { name: 'work (6h)', value: 'work' },
        { name: 'forage (4h)', value: 'forage' },
        { name: 'unscramble (6h shared)', value: 'unscramble' },
        { name: 'quick math (6h shared)', value: 'math' },
        { name: 'trivia (6h shared)', value: 'trivia' },
      ],
    }],
  },
  {
    name: 'shady',
    description: 'crime, rob, co-op vault heist, or gamble',
    options: [
      {
        name: 'game',
        description: 'pick what you are doing',
        type: 3,
        required: true,
        choices: [
          { name: 'crime (6h)', value: 'crime' },
          { name: 'rob someone (12h)', value: 'rob' },
          { name: 'vault heist lobby (1-4 players, 12h)', value: 'heist' },
          { name: 'coinflip (2h shared)', value: 'coinflip' },
          { name: 'dice (2h shared)', value: 'dice' },
          { name: 'slots (2h shared)', value: 'slots' },
          { name: 'mousetrap (2h shared)', value: 'mousetrap' },
        ],
      },
      { name: 'target', description: 'who you are robbing', type: 6, required: false },
      { name: 'bet', description: 'how many chips to bet (20 to 1000)', type: 4, required: false, min_value: 20, max_value: 1000 },
      {
        name: 'pick',
        description: 'your guess for coinflip, dice, or mousetrap',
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
    description: 'challenge someone to live mousetrap roulette',
    options: [
      { name: 'member', description: 'who are you challenging', type: 6, required: true },
      { name: 'bet', description: 'chips each player puts in (50 to 2500)', type: 4, required: true, min_value: 50, max_value: 2500 },
    ],
  },
  {
    name: 'bounty',
    description: 'view wanted players or put a bounty on someone',
    options: [
      { name: 'target', description: 'leave blank to view the bounty board', type: 6, required: false },
      { name: 'amount', description: 'chips to add to their head (min 100)', type: 4, required: false, min_value: 100, max_value: 10000 },
    ],
  },
  {
    name: 'market',
    description: 'check hourly cheese stocks, trade shares, or see black market drops',
    options: [
      {
        name: 'action',
        description: 'what do you want to do',
        type: 3,
        required: true,
        choices: [
          { name: 'view stock prices & news', value: 'view' },
          { name: 'buy shares', value: 'buy' },
          { name: 'sell shares', value: 'sell' },
          { name: 'black market flash drop (4h)', value: 'blackmarket' },
        ],
      },
      {
        name: 'stock',
        description: 'which stock to buy or sell',
        type: 3,
        required: false,
        choices: STOCKS.map((s) => ({ name: s.name, value: s.id })),
      },
      { name: 'shares', description: 'how many shares (default 1)', type: 4, required: false, min_value: 1, max_value: 500 },
    ],
  },
  {
    name: 'buy',
    description: 'buy shop items, burrow upgrades, crown, or black market gear',
    options: [{
      name: 'item',
      description: 'what are you buying',
      type: 3,
      required: true,
      choices: [
        { name: 'Padlock (400 chips)', value: 'padlock' },
        { name: 'Lucky Crumb (500 chips)', value: 'lucky_crumb' },
        { name: 'Fake Alibi (600 chips)', value: 'fake_alibi' },
        { name: 'Vault Upgrade +2,500 cap (1,500 chips)', value: 'vault_upgrade' },
        { name: 'Burrow Upgrade (next tier)', value: 'burrow_upgrade' },
        { name: 'Stealable Crown (steal from current holder)', value: 'crown' },
        { name: 'Black Market: Bolt Cutters', value: 'bolt_cutters' },
        { name: 'Black Market: Loaded Dice', value: 'loaded_dice' },
        { name: 'Black Market: Ghost Cloak', value: 'ghost_cloak' },
        { name: 'Black Market: Tax Dodge', value: 'tax_dodge' },
        ...SHOP_ROLES.map((r) => ({ name: `${r.name} (${r.price.toLocaleString()} chips)`, value: r.id })),
      ],
    }],
  },
  {
    name: 'vault',
    description: 'put chips in your vault or take them out',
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
      { name: 'amount', description: 'leave blank to move as much as possible', type: 4, required: false, min_value: 1 },
    ],
  },
  {
    name: 'pay',
    description: 'send cheese chips to someone (5% tax, 0% with Tax Dodge)',
    options: [
      { name: 'member', description: 'who gets the chips', type: 6, required: true },
      { name: 'amount', description: 'how many chips (min 10)', type: 4, required: true, min_value: 10 },
    ],
  },
  {
    name: 'bag',
    description: 'check your chips, burrow, stocks, items, and top players',
  },
];

const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const num = (n) => Number(n || 0).toLocaleString();
const chips = (n) => `${num(n)} chips`;
const shortId = () => randomBytes(4).toString('hex');
const karmaLabel = (k) => (k >= 5 ? `honest (${k})` : k <= -5 ? `outlaw (${k})` : `neutral (${k})`);

// Deterministic hourly price engine (identical in jr.mjs and chips.mjs, zero cron needed)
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

function getStockPriceAt(stock, hourBucket) {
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
  return p;
}

function getMarketSnapshot(now = Date.now()) {
  const hr = Math.floor(now / 3600000);
  const items = STOCKS.map((s) => {
    const price = getStockPriceAt(s, hr);
    const prev = getStockPriceAt(s, hr - 1);
    const pct = prev > 0 ? Math.round(((price - prev) / prev) * 100) : 0;
    return { ...s, price, prev, pct };
  });
  const biggest = [...items].sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))[0];
  const newsArr = biggest.pct >= 0 ? MARKET_NEWS_UP : MARKET_NEWS_DOWN;
  const headline = `${biggest.name}: ${newsArr[Math.floor(hash32(`news:${hr}`) * newsArr.length)]} (${biggest.pct >= 0 ? '+' : ''}${biggest.pct}%)`;
  const minsLeft = 60 - Math.floor((now % 3600000) / 60000);
  return { hr, items, headline, minsLeft };
}

function getBlackMarketWindow(now = Date.now()) {
  const win = Math.floor(now / (4 * 3600000));
  const keys = Object.keys(BLACK_MARKET_POOL);
  const firstIdx = Math.floor(hash32(`bm1:${win}`) * keys.length);
  let secondIdx = Math.floor(hash32(`bm2:${win}`) * keys.length);
  if (secondIdx === firstIdx) secondIdx = (firstIdx + 1) % keys.length;
  const picked = [keys[firstIdx], keys[secondIdx]].map((k) => {
    const it = BLACK_MARKET_POOL[k];
    const mult = 0.85 + hash32(`bmp:${win}:${k}`) * 0.3;
    return { ...it, price: Math.round((it.basePrice * mult) / 10) * 10 };
  });
  const msLeft = (win + 1) * 4 * 3600000 - now;
  return { win, key: `bm_${win}`, items: picked, msLeft };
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

function reply(text, { title, color = 0xeab308, components = [], ephemeral = false, content } = {}) {
  const embed = { description: text, color };
  if (title) embed.title = title;
  const data = { flags: ephemeral ? 64 : 0, embeds: [embed], components };
  if (content) data.content = content;
  return Response.json({ type: 4, data });
}

function updateMsg(text, { title, color = 0xeab308, components = [], content } = {}) {
  const embed = { description: text, color };
  if (title) embed.title = title;
  const data = { embeds: [embed], components };
  if (content !== undefined) data.content = content;
  return Response.json({ type: 7, data });
}

const stashBtn = (uid) => [{
  type: 1,
  components: [{ type: 2, style: 2, label: 'stash in vault', custom_id: `dep:${uid}` }],
}];

function duelBoardComponents(duel, done = false) {
  const opened = Array.isArray(duel.opened) ? duel.opened : [];
  const makeBtn = (i) => {
    const isOpen = opened.includes(i);
    const isTrap = i === Number(duel.trap_idx);
    let label = `box ${i + 1}`;
    let style = 2;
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

async function resolveHeistSplit(heist) {
  const members = Array.isArray(heist.members) ? heist.members : [];
  const choices = heist.choices || {};
  const pot = Number(heist.pot);
  const snitches = members.filter((m) => choices[m.id] === 'snitch');
  const honest = members.filter((m) => choices[m.id] !== 'snitch');

  await sb(`economy_heists?id=eq.${encodeURIComponent(heist.id)}`, {
    method: 'PATCH',
    body: { status: 'done' },
  });

  const nowIso = new Date().toISOString();

  if (snitches.length === 0) {
    const share = Math.floor(pot / members.length);
    await Promise.all(members.map(async (m) => {
      const u = await getUser(m.id, m.name);
      const mult = Number(u.karma) <= -5 ? 1.15 : 1.0;
      const cut = Math.round(share * mult);
      await saveUser(m.id, {
        wallet: Number(u.wallet) + cut,
        karma: Number(u.karma) - 2,
        cd_heist: nowIso,
        ...(m.crumb && Number(u.lucky_crumbs) > 0 ? { lucky_crumbs: Number(u.lucky_crumbs) - 1 } : {}),
      });
    }));
    const names = members.map((m) => `<@${m.id}>`).join(', ');
    return updateMsg(
      `clean split. nobody snitched.\n${names} each walked away with **+${chips(share)}** (outlaw bonus applied if eligible).`,
      { title: 'vault job done', color: 0x22c55e, components: [] }
    );
  }

  if (snitches.length === 1) {
    const rat = snitches[0];
    const stolen = Math.round(pot * 0.75);
    const ratUser = await getUser(rat.id, rat.name);
    await saveUser(rat.id, {
      wallet: Number(ratUser.wallet) + stolen,
      karma: Number(ratUser.karma) - 8,
      cd_heist: nowIso,
      ...(rat.crumb && Number(ratUser.lucky_crumbs) > 0 ? { lucky_crumbs: Number(ratUser.lucky_crumbs) - 1 } : {}),
    });

    await Promise.all(honest.map(async (m) => {
      const u = await getUser(m.id, m.name);
      const alibi = Number(u.fake_alibis) > 0;
      const fine = Math.min(Number(u.wallet), alibi ? 60 : 120);
      await saveUser(m.id, {
        wallet: Number(u.wallet) - fine,
        karma: Number(u.karma) - 1,
        cd_heist: nowIso,
        ...(alibi ? { fake_alibis: Number(u.fake_alibis) - 1 } : {}),
        ...(m.crumb && Number(u.lucky_crumbs) > 0 ? { lucky_crumbs: Number(u.lucky_crumbs) - 1 } : {}),
      });
    }));

    const victims = honest.map((m) => `<@${m.id}>`).join(', ');
    return updateMsg(
      `<@${rat.id}> snitched and bolted with **+${chips(stolen)}**.\n${victims} got left holding the bag and paid bail.`,
      {
        title: 'betrayal in the vault',
        color: 0xa855f7,
        components: [{
          type: 1,
          components: [{ type: 2, style: 4, label: 'put 200 bounty on snitch', custom_id: `bty:any:${rat.id}` }],
        }],
      }
    );
  }

  // 2+ snitches
  await Promise.all(members.map(async (m) => {
    const u = await getUser(m.id, m.name);
    const alibi = Number(u.fake_alibis) > 0;
    const fine = Math.min(Number(u.wallet), alibi ? 110 : 220);
    await saveUser(m.id, {
      wallet: Number(u.wallet) - fine,
      karma: Number(u.karma) - 4,
      cd_heist: nowIso,
      ...(alibi ? { fake_alibis: Number(u.fake_alibis) - 1 } : {}),
      ...(m.crumb && Number(u.lucky_crumbs) > 0 ? { lucky_crumbs: Number(u.lucky_crumbs) - 1 } : {}),
    });
  }));
  const snitchList = snitches.map((m) => `<@${m.id}>`).join(' and ');
  return updateMsg(
    `${snitchList} all tried to snitch at the same time. alarms went off, nobody got a dime, and everyone paid bail.`,
    { title: 'whole crew busted', color: 0xef4444, components: [] }
  );
}

// Register slash commands:
// https://YOUR-DOMAIN.vercel.app/api/jr?register=YOUR_SECRET&guild=YOUR_SERVER_ID
export async function GET(request) {
  const { searchParams } = new URL(request.url);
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

export async function POST(request) {
  const rawBuf = Buffer.from(await request.arrayBuffer());
  const sig = request.headers.get('x-signature-ed25519');
  const ts = request.headers.get('x-signature-timestamp');

  if (!verifySig(rawBuf, sig, ts)) {
    return new Response('bad signature', { status: 401 });
  }

  const ix = JSON.parse(rawBuf.toString('utf8'));
  if (ix.type === 1) return Response.json({ type: 1 });

  const dUser = ix.member?.user || ix.user;
  const uid = dUser.id;
  const uname = dUser.global_name || dUser.username;

  try {
    // ================= BUTTON CLICKS =================
    if (ix.type === 3) {
      const parts = ix.data.custom_id.split(':');
      const action = parts[0];

      // Quick stash button
      if (action === 'dep') {
        if (parts[1] !== uid) return reply('that button is not yours, run the command yourself.', { color: 0xef4444, ephemeral: true });
        const user = await getUser(uid, uname);
        const wallet = Number(user.wallet), vault = Number(user.vault), cap = Number(user.vault_cap);
        const amt = Math.min(wallet, Math.max(0, cap - vault));
        if (amt <= 0) return reply(`nothing moved. vault is at **${num(vault)} / ${num(cap)}** chips.`, { color: 0x71717a, ephemeral: true });
        await saveUser(uid, { wallet: wallet - amt, vault: vault + amt });
        return reply(`stashed **${chips(amt)}** in your vault (${num(vault + amt)} / ${num(cap)}).`, { color: 0x22c55e, ephemeral: true });
      }

      // Skill answer button
      if (action === 'sk') {
        if (parts[1] !== uid) return reply('that question is not yours.', { color: 0xef4444, ephemeral: true });
        const user = await getUser(uid, uname);
        const wait = cdLeft(user, 'cd_skill');
        if (wait > 0) return reply(`you already did a challenge, wait **${fmtWait(wait)}**.`, { color: 0xf59e0b, ephemeral: true });
        const ok = parts[2] === '1';
        const base = Number(parts[3]) || 240;
        const patch = { cd_skill: new Date().toISOString() };
        if (ok) {
          const pay = Number(user.karma) >= 5 ? Math.round(base * 1.1) : base;
          patch.wallet = Number(user.wallet) + pay;
          patch.karma = Number(user.karma) + 2;
          await saveUser(uid, patch);
          return updateMsg(`nice, **+${chips(pay)}**.\nwallet: **${chips(patch.wallet)}**`, { color: 0x22c55e, components: stashBtn(uid) });
        }
        await saveUser(uid, patch);
        return updateMsg('nah that was wrong. try again in **6h**.', { color: 0xef4444, components: [] });
      }

      // Quick revenge bounty button (200 chips)
      if (action === 'bty') {
        const [, allowedVictim, targetId] = parts;
        if (allowedVictim !== 'any' && allowedVictim !== uid) {
          return reply('only the person who got robbed can hit the quick revenge button (anyone can use `/bounty`).', { color: 0xef4444, ephemeral: true });
        }
        if (targetId === uid) return reply('you cant put a bounty on yourself.', { color: 0xef4444, ephemeral: true });
        const [me, target] = await Promise.all([getUser(uid, uname), getUser(targetId)]);
        if (Number(me.wallet) < 200) return reply('you need **200 chips** in your wallet to post a bounty.', { color: 0xef4444, ephemeral: true });
        const newBounty = Number(target.bounty || 0) + 200;
        await Promise.all([
          saveUser(uid, { wallet: Number(me.wallet) - 200 }),
          saveUser(targetId, { bounty: newBounty }),
        ]);
        return reply(`<@${uid}> slapped a **200 chip** bounty on <@${targetId}>. total bounty: **${chips(newBounty)}** (next robber collects it).`, { color: 0xf59e0b });
      }

      // Co-op Heist: Join Crew
      if (action === 'hjoin') {
        const heistId = parts[1];
        const rows = await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}&select=*`);
        const heist = rows && rows[0];
        if (!heist || heist.status !== 'lobby') return reply('that heist lobby already closed.', { color: 0x71717a, ephemeral: true });

        const members = Array.isArray(heist.members) ? heist.members : [];
        if (members.some((m) => m.id === uid)) return reply('you are already in this crew.', { color: 0x71717a, ephemeral: true });
        if (members.length >= 4) return reply('crew is already full (4/4).', { color: 0xef4444, ephemeral: true });

        const user = await getUser(uid, uname);
        const wait = cdLeft(user, 'cd_heist');
        if (wait > 0) return reply(`your heist cooldown still has **${fmtWait(wait)}** left.`, { color: 0xf59e0b, ephemeral: true });
        if (Number(user.wallet) < 150) return reply('you need at least **150 chips** in your wallet to cover bail.', { color: 0xef4444, ephemeral: true });

        members.push({ id: uid, name: uname, crumb: Number(user.lucky_crumbs) > 0 });
        await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}`, { method: 'PATCH', body: { members } });

        const list = members.map((m) => `- <@${m.id}>${m.crumb ? ' (lucky crumb)' : ''}`).join('\n');
        return updateMsg(
          `crew (${members.length}/4):\n${list}\n\nleader (<@${heist.leader_id}>) hits **start job** when ready.`,
          {
            title: 'vault heist lobby',
            color: 0xa855f7,
            components: [{
              type: 1,
              components: [
                { type: 2, style: 3, label: `join crew (${members.length}/4)`, custom_id: `hjoin:${heistId}`, disabled: members.length >= 4 },
                { type: 2, style: 1, label: 'start job', custom_id: `hgo:${heistId}` },
              ],
            }],
          }
        );
      }

      // Co-op Heist: Start Job
      if (action === 'hgo') {
        const heistId = parts[1];
        const rows = await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}&select=*`);
        const heist = rows && rows[0];
        if (!heist || heist.status !== 'lobby') return reply('that heist already started or finished.', { color: 0x71717a, ephemeral: true });
        if (heist.leader_id !== uid) return reply('only the crew leader can start the job.', { color: 0xef4444, ephemeral: true });

        const members = Array.isArray(heist.members) ? heist.members : [];
        const hasCrumb = members.some((m) => m.crumb);

        // Solo run
        if (members.length === 1) {
          const user = await getUser(uid, uname);
          const wallet = Number(user.wallet), karma = Number(user.karma);
          const outlawMult = karma <= -5 ? 1.15 : 1.0;
          const chance = hasCrumb ? 0.55 : 0.35;
          await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}`, { method: 'PATCH', body: { status: 'done' } });
          if (Math.random() < chance) {
            const loot = Math.round(rand(600, 1100) * outlawMult);
            await saveUser(uid, {
              wallet: wallet + loot,
              karma: karma - 4,
              cd_heist: new Date().toISOString(),
              ...(hasCrumb ? { lucky_crumbs: Math.max(0, Number(user.lucky_crumbs) - 1) } : {}),
            });
            return updateMsg(`went in solo and pulled it off${hasCrumb ? ' (lucky crumb came in clutch)' : ''}. walked out with **+${chips(loot)}**.\nwallet: **${chips(wallet + loot)}**`, {
              title: 'solo vault job',
              color: 0xa855f7,
              components: stashBtn(uid),
            });
          } else {
            const alibi = Number(user.fake_alibis) > 0;
            const rawFine = Math.round(rand(250, 450) * outlawMult);
            const fine = Math.min(wallet, alibi ? Math.floor(rawFine / 2) : rawFine);
            await saveUser(uid, {
              wallet: wallet - fine,
              karma: karma - 3,
              cd_heist: new Date().toISOString(),
              ...(hasCrumb ? { lucky_crumbs: Math.max(0, Number(user.lucky_crumbs) - 1) } : {}),
              ...(alibi ? { fake_alibis: Number(user.fake_alibis) - 1 } : {}),
            });
            return updateMsg(`alarms went off halfway through. paid **-${chips(fine)}** in bail${alibi ? ' (alibi cut it in half)' : ''}.\nwallet: **${chips(wallet - fine)}**`, {
              title: 'busted',
              color: 0xef4444,
              components: [],
            });
          }
        }

        // Co-op breach roll (2-4 players)
        const chance = Math.min(0.85, 0.45 + members.length * 0.1 + (hasCrumb ? 0.15 : 0));
        if (Math.random() >= chance) {
          await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}`, { method: 'PATCH', body: { status: 'done' } });
          const nowIso = new Date().toISOString();
          await Promise.all(members.map(async (m) => {
            const u = await getUser(m.id, m.name);
            const alibi = Number(u.fake_alibis) > 0;
            const rawFine = rand(180, 300);
            const fine = Math.min(Number(u.wallet), alibi ? Math.floor(rawFine / 2) : rawFine);
            await saveUser(m.id, {
              wallet: Number(u.wallet) - fine,
              karma: Number(u.karma) - 2,
              cd_heist: nowIso,
              ...(alibi ? { fake_alibis: Number(u.fake_alibis) - 1 } : {}),
              ...(m.crumb && Number(u.lucky_crumbs) > 0 ? { lucky_crumbs: Number(u.lucky_crumbs) - 1 } : {}),
            });
          }));
          return updateMsg(`laser tripped at the door. whole crew got caught and paid bail.`, { title: 'heist failed', color: 0xef4444, components: [] });
        }

        // Breach succeeded -> Prisoner's Dilemma split phase!
        const pot = members.length * rand(460, 720);
        await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}`, {
          method: 'PATCH',
          body: { status: 'split', pot, choices: {}, split_at: new Date().toISOString() },
        });
        const list = members.map((m) => `<@${m.id}>`).join(', ');
        return updateMsg(
          `you cracked the vault for **${chips(pot)}**.\ncrew: ${list}\n\nnow pick quietly: **split clean** with everyone, or **snitch & run** for 75% (if 2+ people snitch, nobody gets anything).\nlocked in: **0/${members.length}**`,
          {
            title: 'split or snitch',
            color: 0xf59e0b,
            components: [{
              type: 1,
              components: [
                { type: 2, style: 3, label: 'split clean', custom_id: `hpick:${heistId}:split` },
                { type: 2, style: 4, label: 'snitch & run', custom_id: `hpick:${heistId}:snitch` },
                { type: 2, style: 2, label: 'force payout', custom_id: `hfin:${heistId}` },
              ],
            }],
          }
        );
      }

      // Co-op Heist: Split / Snitch Choice
      if (action === 'hpick') {
        const [, heistId, choice] = parts;
        const rows = await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}&select=*`);
        const heist = rows && rows[0];
        if (!heist || heist.status !== 'split') return reply('that split is already over.', { color: 0x71717a, ephemeral: true });

        const members = Array.isArray(heist.members) ? heist.members : [];
        if (!members.some((m) => m.id === uid)) return reply('you are not in this heist crew.', { color: 0xef4444, ephemeral: true });

        const choices = heist.choices || {};
        if (choices[uid]) return reply(`you already locked in **${choices[uid]}**.`, { color: 0x71717a, ephemeral: true });

        choices[uid] = choice;
        await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}`, { method: 'PATCH', body: { choices } });
        heist.choices = choices;

        const lockedIds = Object.keys(choices);
        if (lockedIds.length >= members.length) {
          return await resolveHeistSplit(heist);
        }

        const list = members.map((m) => `<@${m.id}>`).join(', ');
        const waiting = members.filter((m) => !choices[m.id]).map((m) => `<@${m.id}>`).join(', ');
        return updateMsg(
          `you cracked the vault for **${chips(heist.pot)}**.\ncrew: ${list}\n\nnow pick quietly: **split clean** with everyone, or **snitch & run** for 75% (if 2+ people snitch, nobody gets anything).\nlocked in: **${lockedIds.length}/${members.length}** (waiting on ${waiting})`,
          {
            title: 'split or snitch',
            color: 0xf59e0b,
            components: [{
              type: 1,
              components: [
                { type: 2, style: 3, label: 'split clean', custom_id: `hpick:${heistId}:split` },
                { type: 2, style: 4, label: 'snitch & run', custom_id: `hpick:${heistId}:snitch` },
                { type: 2, style: 2, label: 'force payout', custom_id: `hfin:${heistId}` },
              ],
            }],
          }
        );
      }

      // Co-op Heist: Force Payout (if someone AFKs > 25s)
      if (action === 'hfin') {
        const heistId = parts[1];
        const rows = await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}&select=*`);
        const heist = rows && rows[0];
        if (!heist || heist.status !== 'split') return reply('already finished.', { color: 0x71717a, ephemeral: true });
        const elapsed = Date.now() - new Date(heist.split_at || heist.created_at).getTime();
        if (elapsed < 25000) {
          return reply(`give everyone at least 25s to pick (${Math.ceil((25000 - elapsed) / 1000)}s left).`, { color: 0xf59e0b, ephemeral: true });
        }
        return await resolveHeistSplit(heist);
      }

      // Live Duel: Accept / Dodge
      if (action === 'dacc' || action === 'ddec') {
        const duelId = parts[1];
        const rows = await sb(`economy_duels?id=eq.${encodeURIComponent(duelId)}&select=*`);
        const duel = rows && rows[0];
        if (!duel || duel.status !== 'pending') return reply('that duel is no longer open.', { color: 0x71717a, ephemeral: true });

        if (action === 'ddec') {
          if (uid !== duel.p1_id && uid !== duel.p2_id) return reply('not your duel.', { color: 0xef4444, ephemeral: true });
          await sb(`economy_duels?id=eq.${encodeURIComponent(duelId)}`, { method: 'PATCH', body: { status: 'done' } });
          return updateMsg(uid === duel.p2_id ? `<@${duel.p2_id}> dodged the duel.` : `<@${duel.p1_id}> called it off.`, {
            title: 'duel cancelled',
            color: 0x71717a,
            components: [],
          });
        }

        if (uid !== duel.p2_id) return reply(`only <@${duel.p2_id}> can accept this duel.`, { color: 0xef4444, ephemeral: true });

        const [p1, p2] = await Promise.all([getUser(duel.p1_id, duel.p1_name), getUser(duel.p2_id, duel.p2_name)]);
        const bet = Number(duel.bet);
        if (Number(p1.wallet) < bet) return reply(`<@${duel.p1_id}> no longer has **${chips(bet)}** in their wallet.`, { color: 0xef4444, ephemeral: true });
        if (Number(p2.wallet) < bet) return reply(`you need **${chips(bet)}** in your wallet to accept.`, { color: 0xef4444, ephemeral: true });

        await Promise.all([
          saveUser(duel.p1_id, { wallet: Number(p1.wallet) - bet }),
          saveUser(duel.p2_id, { wallet: Number(p2.wallet) - bet }),
          sb(`economy_duels?id=eq.${encodeURIComponent(duelId)}`, { method: 'PATCH', body: { status: 'active', turn_id: duel.p2_id } }),
        ]);
        duel.status = 'active';
        duel.turn_id = duel.p2_id;
        return updateMsg(
          `pot: **${chips(bet * 2)}** (5 safe boxes, 1 mousetrap).\n<@${duel.turn_id}> goes first — pick a box:`,
          { title: 'mousetrap roulette', color: 0xf59e0b, components: duelBoardComponents(duel, false) }
        );
      }

      // Live Duel: Pick a Box
      if (action === 'dbox') {
        const duelId = parts[1];
        const idx = Number(parts[2]);
        const rows = await sb(`economy_duels?id=eq.${encodeURIComponent(duelId)}&select=*`);
        const duel = rows && rows[0];
        if (!duel || duel.status !== 'active') return reply('that duel is already over.', { color: 0x71717a, ephemeral: true });
        if (uid !== duel.turn_id) return reply(`wait your turn — it is <@${duel.turn_id}>'s pick.`, { color: 0xf59e0b, ephemeral: true });

        const opened = Array.isArray(duel.opened) ? [...duel.opened] : [];
        if (opened.includes(idx)) return reply('that box is already open.', { color: 0x71717a, ephemeral: true });
        opened.push(idx);

        const bet = Number(duel.bet);
        const otherId = uid === duel.p1_id ? duel.p2_id : duel.p1_id;

        if (idx === Number(duel.trap_idx)) {
          const winner = await getUser(otherId);
          await Promise.all([
            saveUser(otherId, { wallet: Number(winner.wallet) + bet * 2 }),
            sb(`economy_duels?id=eq.${encodeURIComponent(duelId)}`, { method: 'PATCH', body: { opened, status: 'done' } }),
          ]);
          duel.opened = opened;
          return updateMsg(
            `SNAP. <@${uid}> hit the mousetrap on box ${idx + 1}.\n<@${otherId}> takes the whole **${chips(bet * 2)}** pot.`,
            { title: 'mousetrap roulette', color: 0x22c55e, components: duelBoardComponents(duel, true) }
          );
        }

        await sb(`economy_duels?id=eq.${encodeURIComponent(duelId)}`, {
          method: 'PATCH',
          body: { opened, turn_id: otherId },
        });
        duel.opened = opened;
        duel.turn_id = otherId;
        return updateMsg(
          `box ${idx + 1} was clear. pot: **${chips(bet * 2)}**.\n<@${otherId}>'s turn:`,
          { title: 'mousetrap roulette', color: 0xf59e0b, components: duelBoardComponents(duel, false) }
        );
      }
    }

    // ================= SLASH COMMANDS =================
    if (ix.type === 2) {
      const cmd = ix.data.name;
      const opts = Object.fromEntries((ix.data.options || []).map((o) => [o.name, o.value]));
      const user = await getUser(uid, uname);
      const wallet = Number(user.wallet);
      const vault = Number(user.vault);
      const cap = Number(user.vault_cap);
      const karma = Number(user.karma);
      const portfolio = user.portfolio && typeof user.portfolio === 'object' ? user.portfolio : {};

      if (cmd === 'bag') {
        const [all, crown] = await Promise.all([
          sb('economy_users?select=user_id,username,wallet,vault,bounty&limit=50'),
          getMeta('crown', { holder_id: null, price: 2000 }),
        ]);
        const market = getMarketSnapshot();
        const priceMap = Object.fromEntries(market.items.map((m) => [m.id, m.price]));
        let stockVal = 0;
        const stockParts = [];
        for (const [sid, qty] of Object.entries(portfolio)) {
          if (Number(qty) > 0 && priceMap[sid]) {
            stockVal += Number(qty) * priceMap[sid];
            stockParts.push(`${qty} ${sid}`);
          }
        }

        const burrow = BURROWS[Math.min(BURROWS.length - 1, Number(user.burrow_level || 0))];
        const ranked = (all || [])
          .map((r) => ({
            id: r.user_id,
            name: r.username || 'member',
            total: Number(r.wallet) + Number(r.vault),
            bounty: Number(r.bounty || 0),
          }))
          .sort((a, b) => b.total - a.total)
          .slice(0, 5);
        const board = ranked
          .map((r, i) => `${i + 1}. **${r.name}**${crown.holder_id === r.id ? ' [crown]' : ''} - ${chips(r.total)}${r.bounty > 0 ? ` (${num(r.bounty)} bounty)` : ''}`)
          .join('\n') || 'nobody yet';

        const bmList = [];
        if (Number(user.bolt_cutters) > 0) bmList.push(`${user.bolt_cutters} bolt cutters`);
        if (Number(user.loaded_dice) > 0) bmList.push(`${user.loaded_dice} loaded dice`);
        if (Number(user.tax_dodges) > 0) bmList.push(`${user.tax_dodges} tax dodge`);
        if (user.ghost_cloak_until && new Date(user.ghost_cloak_until).getTime() > Date.now()) {
          bmList.push(`ghost cloak (${fmtWait(new Date(user.ghost_cloak_until).getTime() - Date.now())})`);
        }

        const crownLine = crown.holder_id === uid ? '\ncrown: **current holder**' : '';
        const bountyLine = Number(user.bounty || 0) > 0 ? `\nbounty on your head: **${chips(user.bounty)}**` : '';
        const stockLine = stockParts.length ? `\nstocks: ${stockParts.join(', ')} (~${chips(stockVal)})` : '';
        const bmLine = bmList.length ? `\nblack market: ${bmList.join(', ')}` : '';

        return reply(
          `wallet: **${chips(wallet)}**\n` +
          `vault: **${num(vault)} / ${num(cap)}** chips\n` +
          `burrow: **${burrow.name}**${burrow.daily ? ` (+${burrow.daily}/day)` : ''}\n` +
          `karma: **${karmaLabel(karma)}**${crownLine}${bountyLine}${stockLine}\n` +
          `items: ${user.padlocks} padlock, ${user.lucky_crumbs} lucky crumb, ${user.fake_alibis} alibi${bmLine}\n` +
          `streaks: word **${user.word_clean_streak}/10** | count **${user.count_clean_streak}/15**\n\n` +
          `**top 5**\n${board}`,
          { title: `${uname}`, color: 0xeab308, components: wallet > 0 ? stashBtn(uid) : [] }
        );
      }

      if (cmd === 'duel') {
        const targetId = opts.member;
        const bet = opts.bet;
        if (targetId === uid) return reply('you cant duel yourself.', { color: 0xef4444, ephemeral: true });
        if (ix.data.resolved?.users?.[targetId]?.bot) return reply('bots dont gamble.', { color: 0xef4444, ephemeral: true });
        if (wallet < bet) return reply(`you only have **${chips(wallet)}** in your wallet.`, { color: 0xef4444, ephemeral: true });

        const targetName = ix.data.resolved?.users?.[targetId]?.global_name || ix.data.resolved?.users?.[targetId]?.username || 'member';
        const target = await getUser(targetId, targetName);
        if (Number(target.wallet) < bet) {
          return reply(`<@${targetId}> only has **${chips(target.wallet)}** in their wallet right now.`, { color: 0xef4444, ephemeral: true });
        }

        const duelId = shortId();
        await sb('economy_duels', {
          method: 'POST',
          body: {
            id: duelId,
            p1_id: uid,
            p1_name: uname,
            p2_id: targetId,
            p2_name: targetName,
            bet,
            trap_idx: rand(0, 5),
            opened: [],
            turn_id: targetId,
            status: 'pending',
          },
        });

        return reply(
          `<@${targetId}>, <@${uid}> wants to run mousetrap roulette for **${chips(bet)}** each (winner takes **${chips(bet * 2)}**).\n5 safe boxes, 1 snap trap.`,
          {
            title: 'duel invite',
            color: 0xf59e0b,
            content: `<@${targetId}>`,
            components: [{
              type: 1,
              components: [
                { type: 2, style: 3, label: `accept (${num(bet)})`, custom_id: `dacc:${duelId}` },
                { type: 2, style: 2, label: 'dodge', custom_id: `ddec:${duelId}` },
              ],
            }],
          }
        );
      }

      if (cmd === 'bounty') {
        if (!opts.target) {
          const wanted = await sb('economy_users?bounty=gt.0&select=user_id,username,bounty&order=bounty.desc&limit=10');
          if (!wanted || wanted.length === 0) {
            return reply('no bounties right now. run `/bounty target:@someone amount:200` to start one.', { title: 'bounty board', color: 0x71717a });
          }
          const lines = wanted.map((w, i) => `${i + 1}. **${w.username || 'member'}** (<@${w.user_id}>) — **${chips(w.bounty)}**`).join('\n');
          return reply(`${lines}\n\nsuccessfully rob them with \`/shady rob\` to claim the bounty on top of their wallet.`, { title: 'wanted board', color: 0xef4444 });
        }

        const targetId = opts.target;
        const amt = opts.amount || 200;
        if (targetId === uid) return reply('you cant put a bounty on yourself.', { color: 0xef4444, ephemeral: true });
        if (ix.data.resolved?.users?.[targetId]?.bot) return reply('nobody is robbing a bot.', { color: 0xef4444, ephemeral: true });
        if (wallet < amt) return reply(`you only have **${chips(wallet)}** in your wallet.`, { color: 0xef4444, ephemeral: true });

        const targetName = ix.data.resolved?.users?.[targetId]?.global_name || ix.data.resolved?.users?.[targetId]?.username;
        const target = await getUser(targetId, targetName);
        const newBounty = Number(target.bounty || 0) + amt;
        await Promise.all([
          saveUser(uid, { wallet: wallet - amt }),
          saveUser(targetId, { bounty: newBounty }),
        ]);
        return reply(`put **${chips(amt)}** on <@${targetId}>'s head. total bounty: **${chips(newBounty)}**.`, { title: 'bounty posted', color: 0xef4444 });
      }

      if (cmd === 'market') {
        const action = opts.action;

        if (action === 'blackmarket') {
          const bm = getBlackMarketWindow();
          const sold = await getMeta(bm.key, {});
          const lines = bm.items.map((it) => {
            const left = Math.max(0, it.stock - Number(sold[it.id] || 0));
            return `**${it.name}** — **${chips(it.price)}** (${left}/${it.stock} left)\n${it.note}`;
          }).join('\n\n');
          return reply(
            `${lines}\n\nrefreshes in **${fmtWait(bm.msLeft)}**. use \`/buy\` to grab one before they sell out.`,
            { title: 'black market drop', color: 0x18181b }
          );
        }

        const market = getMarketSnapshot();

        if (action === 'view') {
          const lines = market.items.map((m) => {
            const sign = m.pct >= 0 ? `+${m.pct}%` : `${m.pct}%`;
            const owned = Number(portfolio[m.id] || 0);
            return `**${m.name}** (\`${m.id}\`) — **${chips(m.price)}** (${sign})${owned > 0 ? ` | you hold ${owned}` : ''}`;
          }).join('\n');
          return reply(
            `${lines}\n\n**word on the street:** ${market.headline}\nnext price shift in **${market.minsLeft}m**.`,
            { title: 'cheese market', color: 0x3b82f6 }
          );
        }

        const stockId = opts.stock;
        const qty = opts.shares || 1;
        const stock = market.items.find((m) => m.id === stockId);
        if (!stock) return reply('pick a stock in the `stock` option.', { color: 0xef4444, ephemeral: true });

        if (action === 'buy') {
          const cost = stock.price * qty;
          if (wallet < cost) return reply(`that costs **${chips(cost)}** (${qty} x ${stock.price}), you have **${chips(wallet)}**.`, { color: 0xef4444, ephemeral: true });
          const nextPort = { ...portfolio, [stockId]: Number(portfolio[stockId] || 0) + qty };
          await saveUser(uid, { wallet: wallet - cost, portfolio: nextPort });
          return reply(`bought **${qty} ${stock.name}** at **${stock.price}** each (**-${chips(cost)}**).\nyou now hold **${nextPort[stockId]}** | wallet: **${chips(wallet - cost)}**`, { color: 0x22c55e });
        }

        if (action === 'sell') {
          const owned = Number(portfolio[stockId] || 0);
          if (owned < qty) return reply(`you only hold **${owned} ${stock.name}**.`, { color: 0xef4444, ephemeral: true });
          const gain = stock.price * qty;
          const nextPort = { ...portfolio, [stockId]: owned - qty };
          if (nextPort[stockId] <= 0) delete nextPort[stockId];
          await saveUser(uid, { wallet: wallet + gain, portfolio: nextPort });
          return reply(`sold **${qty} ${stock.name}** at **${stock.price}** each (**+${chips(gain)}**).\nwallet: **${chips(wallet + gain)}**`, { color: 0x22c55e, components: stashBtn(uid) });
        }
      }

      if (cmd === 'vault') {
        if (opts.action === 'deposit') {
          const room = Math.max(0, cap - vault);
          const amt = opts.amount ? Math.min(opts.amount, wallet, room) : Math.min(wallet, room);
          if (amt <= 0) {
            return reply(`cant deposit right now. wallet: **${chips(wallet)}**, vault: **${num(vault)} / ${num(cap)}**.`, { color: 0xef4444, ephemeral: true });
          }
          await saveUser(uid, { wallet: wallet - amt, vault: vault + amt });
          return reply(`put **${chips(amt)}** in your vault.\nwallet: **${chips(wallet - amt)}** | vault: **${num(vault + amt)} / ${num(cap)}**`, { color: 0x22c55e });
        } else {
          const amt = opts.amount ? Math.min(opts.amount, vault) : vault;
          if (amt <= 0) return reply('your vault is empty.', { color: 0xef4444, ephemeral: true });
          await saveUser(uid, { wallet: wallet + amt, vault: vault - amt });
          return reply(`took **${chips(amt)}** out of your vault.\nwallet: **${chips(wallet + amt)}** | vault: **${num(vault - amt)} / ${num(cap)}**`, { color: 0x3b82f6 });
        }
      }

      if (cmd === 'pay') {
        const targetId = opts.member;
        const amt = opts.amount;
        if (targetId === uid) return reply('you cant pay yourself.', { color: 0xef4444, ephemeral: true });
        if (ix.data.resolved?.users?.[targetId]?.bot) return reply('bots dont need cheese chips.', { color: 0xef4444, ephemeral: true });
        if (wallet < amt) return reply(`you only have **${chips(wallet)}** in your wallet.`, { color: 0xef4444, ephemeral: true });

        const hasDodge = Number(user.tax_dodges || 0) > 0;
        const tax = hasDodge ? 0 : Math.max(1, Math.floor(amt * 0.05));
        const sent = amt - tax;
        const target = await getUser(targetId, ix.data.resolved?.users?.[targetId]?.global_name || ix.data.resolved?.users?.[targetId]?.username);
        await Promise.all([
          saveUser(uid, { wallet: wallet - amt, ...(hasDodge ? { tax_dodges: Number(user.tax_dodges) - 1 } : {}) }),
          saveUser(targetId, { wallet: Number(target.wallet) + sent }),
        ]);
        const taxNote = hasDodge ? ' (tax dodge used, 0% tax)' : ` (5% tax took ${tax})`;
        return reply(`sent **${chips(sent)}** to <@${targetId}>${taxNote}.\nwallet left: **${chips(wallet - amt)}**`, { color: 0x22c55e });
      }

      if (cmd === 'buy') {
        const key = opts.item;

        // Burrow upgrade
        if (key === 'burrow_upgrade') {
          const curLvl = Number(user.burrow_level || 0);
          const next = BURROWS[curLvl + 1];
          if (!next) return reply('your burrow is already maxed out at **Cheese Penthouse**.', { color: 0x71717a, ephemeral: true });
          if (wallet < next.price) return reply(`**${next.name}** costs **${chips(next.price)}** (you have **${chips(wallet)}**).`, { color: 0xef4444, ephemeral: true });
          await saveUser(uid, { wallet: wallet - next.price, burrow_level: next.level });
          return reply(`upgraded your burrow to **${next.name}** for **${chips(next.price)}**.\nyou can now claim **+${chips(next.daily)}** daily with \`/earn burrow\`.`, { color: 0x22c55e });
        }

        // Stealable Crown
        if (key === 'crown') {
          const crown = await getMeta('crown', { holder_id: null, holder_name: null, price: 2000, steals: 0 });
          if (crown.holder_id === uid) return reply('you already hold the crown.', { color: 0x71717a, ephemeral: true });
          const price = Number(crown.price || 2000);
          if (wallet < price) return reply(`the crown is **${chips(price)}** right now (you have **${chips(wallet)}**).`, { color: 0xef4444, ephemeral: true });

          const oldHolder = crown.holder_id;
          if (CROWN_ROLE_ID && ix.guild_id) {
            if (oldHolder) {
              await fetch(`https://discord.com/api/v10/guilds/${ix.guild_id}/members/${oldHolder}/roles/${CROWN_ROLE_ID}`, {
                method: 'DELETE',
                headers: { Authorization: `Bot ${BOT_TOKEN}` },
              }).catch(() => {});
            }
            await fetch(`https://discord.com/api/v10/guilds/${ix.guild_id}/members/${uid}/roles/${CROWN_ROLE_ID}`, {
              method: 'PUT',
              headers: { Authorization: `Bot ${BOT_TOKEN}` },
            }).catch(() => {});
          }

          const nextPrice = price + 500;
          await Promise.all([
            saveUser(uid, { wallet: wallet - price }),
            setMeta('crown', { holder_id: uid, holder_name: uname, price: nextPrice, steals: Number(crown.steals || 0) + 1 }),
          ]);
          const stoleLine = oldHolder ? `<@${uid}> snatched the crown straight off <@${oldHolder}>'s head` : `<@${uid}> claimed the crown`;
          return reply(`${stoleLine} for **${chips(price)}**.\nnext steal costs **${chips(nextPrice)}**.`, {
            title: 'new crown holder',
            color: 0xeab308,
            content: oldHolder ? `<@${oldHolder}>` : undefined,
          });
        }

        // Black Market items
        if (BLACK_MARKET_POOL[key]) {
          const bm = getBlackMarketWindow();
          const drop = bm.items.find((i) => i.id === key);
          if (!drop) {
            const avail = bm.items.map((i) => `**${i.name}**`).join(' and ');
            return reply(`not in stock this rotation. dealer only has ${avail} right now (check \`/market blackmarket\`).`, { color: 0x71717a, ephemeral: true });
          }
          const sold = await getMeta(bm.key, {});
          const used = Number(sold[key] || 0);
          if (used >= drop.stock) return reply(`**${drop.name}** already sold out for this window. check back in **${fmtWait(bm.msLeft)}**.`, { color: 0xef4444, ephemeral: true });
          if (wallet < drop.price) return reply(`**${drop.name}** is **${chips(drop.price)}** (you have **${chips(wallet)}**).`, { color: 0xef4444, ephemeral: true });

          const patch = { wallet: wallet - drop.price };
          if (key === 'bolt_cutters') patch.bolt_cutters = Number(user.bolt_cutters || 0) + 1;
          else if (key === 'loaded_dice') patch.loaded_dice = Number(user.loaded_dice || 0) + 1;
          else if (key === 'tax_dodge') patch.tax_dodges = Number(user.tax_dodges || 0) + 1;
          else if (key === 'ghost_cloak') patch.ghost_cloak_until = new Date(Date.now() + 24 * 3600e3).toISOString();

          sold[key] = used + 1;
          await Promise.all([saveUser(uid, patch), setMeta(bm.key, sold)]);
          return reply(`picked up **${drop.name}** from the black market for **${chips(drop.price)}** (${drop.stock - used - 1} left).\n${drop.note}.`, { color: 0x18181b });
        }

        // Normal shop items & custom roles
        const item = ITEMS[key];
        const roleItem = SHOP_ROLES.find((r) => r.id === key);
        if (!item && !roleItem) return reply('pick something from the list.', { color: 0xef4444, ephemeral: true });

        const price = item ? item.price : roleItem.price;
        if (wallet < price) return reply(`you need **${chips(price)}** in your wallet (you have **${chips(wallet)}**).`, { color: 0xef4444, ephemeral: true });

        const patch = { wallet: wallet - price };
        if (key === 'padlock') patch.padlocks = Number(user.padlocks) + 1;
        else if (key === 'lucky_crumb') patch.lucky_crumbs = Number(user.lucky_crumbs) + 1;
        else if (key === 'fake_alibi') patch.fake_alibis = Number(user.fake_alibis) + 1;
        else if (key === 'vault_upgrade') patch.vault_cap = cap + 2500;
        else if (roleItem) {
          const rRes = await fetch(`https://discord.com/api/v10/guilds/${ix.guild_id}/members/${uid}/roles/${roleItem.roleId}`, {
            method: 'PUT',
            headers: { Authorization: `Bot ${BOT_TOKEN}` },
          });
          if (!rRes.ok) return reply('couldnt give that role, make sure my role is above it with Manage Roles.', { color: 0xef4444, ephemeral: true });
        }

        await saveUser(uid, patch);
        return reply(`bought **${(item || roleItem).name}** for **${chips(price)}**.\nwallet left: **${chips(wallet - price)}**`, { color: 0x22c55e });
      }

      if (cmd === 'earn') {
        const game = opts.game;
        const mult = karma >= 5 ? 1.1 : 1.0;

        if (game === 'burrow') {
          const burrow = BURROWS[Math.min(BURROWS.length - 1, Number(user.burrow_level || 0))];
          if (burrow.daily <= 0) return reply('you are still living in a Cardboard Box. upgrade your burrow with `/buy burrow_upgrade` (3,000 chips) first.', { color: 0x71717a, ephemeral: true });
          const wait = cdLeft(user, 'cd_burrow');
          if (wait > 0) return reply(`burrow stash refills in **${fmtWait(wait)}**.`, { color: 0xf59e0b, ephemeral: true });
          const pay = Math.round(burrow.daily * mult);
          await saveUser(uid, { wallet: wallet + pay, cd_burrow: new Date().toISOString() });
          return reply(`collected **+${chips(pay)}** from your **${burrow.name}**.\nwallet: **${chips(wallet + pay)}**`, { color: 0x22c55e, components: stashBtn(uid) });
        }

        if (game === 'daily') {
          const wait = cdLeft(user, 'cd_daily');
          if (wait > 0) return reply(`already claimed daily, come back in **${fmtWait(wait)}**.`, { color: 0xf59e0b, ephemeral: true });
          const last = user.cd_daily ? new Date(user.cd_daily).getTime() : 0;
          const streak = (last > 0 && Date.now() - last < 48 * 3600e3) ? Math.min(7, Number(user.daily_streak) + 1) : 1;
          const pay = Math.round((150 + (streak - 1) * 50) * mult);
          await saveUser(uid, { wallet: wallet + pay, daily_streak: streak, karma: karma + 2, cd_daily: new Date().toISOString() });
          return reply(`day **${streak}/7** streak. grabbed **+${chips(pay)}**.\nwallet: **${chips(wallet + pay)}**`, { color: 0x22c55e, components: stashBtn(uid) });
        }

        if (game === 'work') {
          const wait = cdLeft(user, 'cd_work');
          if (wait > 0) return reply(`chill for a bit, next shift in **${fmtWait(wait)}**.`, { color: 0xf59e0b, ephemeral: true });
          const pay = Math.round(rand(120, 220) * mult);
          await saveUser(uid, { wallet: wallet + pay, karma: karma + 1, cd_work: new Date().toISOString() });
          return reply(`${pick(WORK_LINES)} **+${chips(pay)}**.\nwallet: **${chips(wallet + pay)}**`, { color: 0x22c55e, components: stashBtn(uid) });
        }

        if (game === 'forage') {
          const wait = cdLeft(user, 'cd_forage');
          if (wait > 0) return reply(`nothing left to dig up yet, wait **${fmtWait(wait)}**.`, { color: 0xf59e0b, ephemeral: true });
          const roll = Math.random();
          let line, base;
          if (roll < 0.05) { line = pick(FORAGE_LEGEND); base = rand(420, 550); }
          else if (roll < 0.25) { line = pick(FORAGE_RARE); base = rand(210, 320); }
          else { line = pick(FORAGE_COMMON); base = rand(80, 160); }
          const pay = Math.round(base * mult);
          await saveUser(uid, { wallet: wallet + pay, karma: karma + 1, cd_forage: new Date().toISOString() });
          return reply(`${line} **+${chips(pay)}**.\nwallet: **${chips(wallet + pay)}**`, { color: 0x22c55e, components: stashBtn(uid) });
        }

        const wait = cdLeft(user, 'cd_skill');
        if (wait > 0) return reply(`next skill challenge in **${fmtWait(wait)}**.`, { color: 0xf59e0b, ephemeral: true });

        let prompt, answer, wrongs, reward;
        if (game === 'unscramble') {
          const p = pick(UNSCRAMBLE);
          prompt = `unscramble this: **\`${p.jumbled}\`**`;
          answer = p.word; wrongs = p.wrong; reward = 240;
        } else if (game === 'math') {
          const a = rand(12, 48), b = rand(7, 29), c = rand(2, 5);
          const ans = a + b * c;
          prompt = `quick math: **\`${a} + ${b} x ${c}\`**`;
          answer = String(ans);
          wrongs = [String(ans + rand(2, 9)), String(ans - rand(2, 9)), String((a + b) * c)];
          reward = 220;
        } else {
          const t = pick(TRIVIA);
          prompt = t.q; answer = t.a; wrongs = t.wrong; reward = 280;
        }

        const choices = [{ label: answer, ok: 1 }, ...wrongs.map((w) => ({ label: w, ok: 0 }))]
          .sort(() => Math.random() - 0.5);

        return reply(
          `${prompt}\npick the right one for **+${chips(reward)}**:`,
          {
            color: 0x3b82f6,
            components: [{
              type: 1,
              components: choices.map((c, idx) => ({
                type: 2, style: 2, label: c.label, custom_id: `sk:${uid}:${c.ok}:${reward}:${idx}`,
              })),
            }],
          }
        );
      }

      if (cmd === 'shady') {
        const game = opts.game;
        const outlawMult = karma <= -5 ? 1.15 : 1.0;

        if (game === 'crime') {
          const wait = cdLeft(user, 'cd_crime');
          if (wait > 0) return reply(`heat is still on you, wait **${fmtWait(wait)}**.`, { color: 0xf59e0b, ephemeral: true });
          if (Math.random() < 0.6) {
            const win = Math.round(rand(220, 380) * outlawMult);
            await saveUser(uid, { wallet: wallet + win, karma: karma - 2, cd_crime: new Date().toISOString() });
            return reply(`${pick(CRIME_WIN)} **+${chips(win)}**.\nwallet: **${chips(wallet + win)}**`, { color: 0xa855f7, components: stashBtn(uid) });
          } else {
            const alibi = Number(user.fake_alibis) > 0;
            const rawFine = Math.round(rand(120, 220) * outlawMult);
            const fine = Math.min(wallet, alibi ? Math.floor(rawFine / 2) : rawFine);
            await saveUser(uid, {
              wallet: wallet - fine,
              karma: karma - 1,
              cd_crime: new Date().toISOString(),
              ...(alibi ? { fake_alibis: Number(user.fake_alibis) - 1 } : {}),
            });
            const note = alibi ? ' (your fake alibi cut the fine in half)' : '';
            return reply(`${pick(CRIME_FAIL)} **-${chips(fine)}**${note}.\nwallet: **${chips(wallet - fine)}**`, { color: 0xef4444 });
          }
        }

        if (game === 'rob') {
          const wait = cdLeft(user, 'cd_rob');
          if (wait > 0) return reply(`wait **${fmtWait(wait)}** before robbing someone again.`, { color: 0xf59e0b, ephemeral: true });
          const targetId = opts.target;
          if (!targetId || targetId === uid) return reply('pick someone else in the target box.', { color: 0xef4444, ephemeral: true });
          if (ix.data.resolved?.users?.[targetId]?.bot) return reply('you cant rob a bot.', { color: 0xef4444, ephemeral: true });
          if (wallet < 200) return reply('you need at least **200 chips** in your wallet to cover bail.', { color: 0xef4444, ephemeral: true });

          const victim = await getUser(targetId);
          const vWallet = Number(victim.wallet);
          if (victim.ghost_cloak_until && new Date(victim.ghost_cloak_until).getTime() > Date.now()) {
            return reply(`<@${targetId}> is running a ghost cloak right now, couldnt find them.`, { color: 0x71717a, ephemeral: true });
          }
          if (vWallet < 200) return reply(`<@${targetId}> barely has 200 chips on them, not worth it.`, { color: 0x71717a, ephemeral: true });
          if (victim.rob_shield_until && new Date(victim.rob_shield_until).getTime() > Date.now()) {
            return reply(`<@${targetId}> just got robbed recently, give them a break.`, { color: 0x71717a, ephemeral: true });
          }

          let cutterNote = '';
          let usedCutters = false;
          if (Number(victim.padlocks) > 0) {
            if (Number(user.bolt_cutters || 0) > 0) {
              usedCutters = true;
              cutterNote = ' (bolt cutters snapped right through their padlock)';
              await saveUser(targetId, { padlocks: Number(victim.padlocks) - 1 });
            } else {
              const fine = Math.min(wallet, 180);
              await Promise.all([
                saveUser(targetId, { padlocks: Number(victim.padlocks) - 1 }),
                saveUser(uid, { wallet: wallet - fine, karma: karma - 2, cd_rob: new Date().toISOString() }),
              ]);
              return reply(`<@${targetId}> had a padlock on. snapped shut and cost you **-${chips(fine)}**.`, { color: 0xef4444 });
            }
          }

          if (Math.random() < 0.44) {
            const stolen = Math.max(40, Math.floor(vWallet * (rand(15, 35) / 100)));
            const bountyClaim = Number(victim.bounty || 0);
            const totalGain = stolen + bountyClaim;
            const shield = new Date(Date.now() + 12 * 3600e3).toISOString();
            await Promise.all([
              saveUser(targetId, { wallet: vWallet - stolen, rob_shield_until: shield, bounty: 0 }),
              saveUser(uid, {
                wallet: wallet + totalGain,
                karma: karma - 3,
                cd_rob: new Date().toISOString(),
                ...(usedCutters ? { bolt_cutters: Number(user.bolt_cutters) - 1 } : {}),
              }),
            ]);
            const bountyText = bountyClaim > 0 ? `\nclaimed their **+${chips(bountyClaim)}** bounty too.` : '';
            return reply(
              `clean hit${cutterNote}. took **+${chips(stolen)}** straight out of <@${targetId}>'s wallet.${bountyText}\nwallet: **${chips(wallet + totalGain)}**`,
              {
                color: 0xa855f7,
                components: [{
                  type: 1,
                  components: [
                    { type: 2, style: 2, label: 'stash in vault', custom_id: `dep:${uid}` },
                    { type: 2, style: 4, label: 'revenge: 200 bounty', custom_id: `bty:${targetId}:${uid}` },
                  ],
                }],
              }
            );
          } else {
            const alibi = Number(user.fake_alibis) > 0;
            const rawFine = rand(150, 260);
            const fine = Math.min(wallet, alibi ? Math.floor(rawFine / 2) : rawFine);
            await saveUser(uid, {
              wallet: wallet - fine,
              karma: karma - 2,
              cd_rob: new Date().toISOString(),
              ...(alibi ? { fake_alibis: Number(user.fake_alibis) - 1 } : {}),
              ...(usedCutters ? { bolt_cutters: Number(user.bolt_cutters) - 1 } : {}),
            });
            const note = alibi ? ' (alibi cut it in half)' : '';
            return reply(`busted trying to rob <@${targetId}>${cutterNote}. paid **-${chips(fine)}** in bail${note}.`, { color: 0xef4444 });
          }
        }

        // Co-op Vault Heist Lobby (1-4 players)
        if (game === 'heist') {
          const wait = cdLeft(user, 'cd_heist');
          if (wait > 0) return reply(`vault security is still tight, try again in **${fmtWait(wait)}**.`, { color: 0xf59e0b, ephemeral: true });
          if (wallet < 150) return reply('you need at least **150 chips** in your wallet to cover bail.', { color: 0xef4444, ephemeral: true });

          const heistId = shortId();
          const hasCrumb = Number(user.lucky_crumbs) > 0;
          await sb('economy_heists', {
            method: 'POST',
            body: {
              id: heistId,
              leader_id: uid,
              status: 'lobby',
              pot: 0,
              members: [{ id: uid, name: uname, crumb: hasCrumb }],
              choices: {},
            },
          });

          return reply(
            `crew (1/4):\n- <@${uid}>${hasCrumb ? ' (lucky crumb)' : ''}\n\nothers can jump in for better odds and a bigger pot — or hit **start job** now to go solo.`,
            {
              title: 'vault heist lobby',
              color: 0xa855f7,
              components: [{
                type: 1,
                components: [
                  { type: 2, style: 3, label: 'join crew (1/4)', custom_id: `hjoin:${heistId}` },
                  { type: 2, style: 1, label: 'start job', custom_id: `hgo:${heistId}` },
                ],
              }],
            }
          );
        }

        // Casino (auto-uses Loaded Dice if owned)
        const wait = cdLeft(user, 'cd_casino');
        if (wait > 0) return reply(`take a breather, next bet in **${fmtWait(wait)}**.`, { color: 0xf59e0b, ephemeral: true });
        const bet = opts.bet || 100;
        if (wallet < bet) return reply(`you only have **${chips(wallet)}** in your wallet.`, { color: 0xef4444, ephemeral: true });

        const hasLoaded = Number(user.loaded_dice || 0) > 0;
        let won = false, payout = 0, line = '';

        if (game === 'coinflip') {
          const guess = opts.pick === 'tails' ? 'tails' : 'heads';
          const winRoll = Math.random() < (hasLoaded ? 0.65 : 0.5);
          const res = winRoll ? guess : (guess === 'heads' ? 'tails' : 'heads');
          won = guess === res;
          payout = won ? bet * 2 : 0;
          line = `coin landed **${res}** (you picked ${guess}).`;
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
          line = `rolled **${d1} + ${d2} = ${sum}** (picked ${guess}).`;
        } else if (game === 'slots') {
          const syms = ['🧀', '🐀', '💎', '👑', '💣'];
          let r = [pick(syms), pick(syms), pick(syms)];
          if (hasLoaded && r[0] !== r[1] && r[1] !== r[2] && r[0] !== r[2] && Math.random() < 0.45) {
            r[1] = r[0] === '💣' ? '🧀' : r[0];
          }
          if (r[0] === r[1] && r[1] === r[2] && r[0] !== '💣') {
            won = true;
            payout = bet * (r[0] === '👑' || r[0] === '💎' ? 8 : 5);
          } else if ((r[0] === r[1] && r[0] !== '💣') || (r[1] === r[2] && r[1] !== '💣') || (r[0] === r[2] && r[0] !== '💣')) {
            won = true;
            payout = Math.floor(bet * 1.5);
          }
          line = `[ ${r.join(' | ')} ]`;
        } else {
          const mults = { '1.5x': 1.5, '2x': 2, '3x': 3, '5x': 5 };
          const guess = mults[opts.pick] ? opts.pick : '2x';
          const m = mults[guess];
          won = Math.random() < Math.min(0.92, (0.92 / m) + (hasLoaded ? 0.14 : 0));
          payout = won ? Math.floor(bet * m) : 0;
          line = won ? `cashed out at **${guess}** right before the snap.` : `snap. trap went off before **${guess}**.`;
        }

        const newWallet = wallet - bet + payout;
        const diff = payout - bet;
        await saveUser(uid, {
          wallet: newWallet,
          karma: karma - 1,
          cd_casino: new Date().toISOString(),
          ...(hasLoaded ? { loaded_dice: Number(user.loaded_dice) - 1 } : {}),
        });
        const diceNote = hasLoaded ? ' (loaded dice used)' : '';
        const resultText = diff >= 0 ? `won **+${chips(diff)}**` : `lost **-${chips(Math.abs(diff))}**`;
        return reply(`${line}${diceNote}\n${resultText}. wallet: **${chips(newWallet)}**`, {
          color: won ? 0x22c55e : 0xef4444,
          components: won ? stashBtn(uid) : [],
        });
      }
    }
  } catch (err) {
    return reply(`hit a snag: \`${err.message.slice(0, 140)}\``, { color: 0xef4444, ephemeral: true });
  }

  return new Response('bad request', { status: 400 });
}
