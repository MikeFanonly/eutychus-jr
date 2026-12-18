import { createPublicKey, verify } from 'node:crypto';

const APP_ID = process.env.JR_APP_ID;
const PUBLIC_KEY = process.env.JR_PUBLIC_KEY;
const BOT_TOKEN = process.env.JR_BOT_TOKEN;
const SETUP_SECRET = process.env.JR_SETUP_SECRET;
const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;

// Want to sell Discord roles? Add lines here and revisit the ?register= link.
// Example: { id: 'role_vip', name: 'Cheddar Baron', price: 5000, roleId: '123456789012345678' }
const SHOP_ROLES = [];

const ITEMS = {
  padlock: { name: 'Padlock', price: 400 },
  lucky_crumb: { name: 'Lucky Crumb', price: 500 },
  fake_alibi: { name: 'Fake Alibi', price: 600 },
  vault_upgrade: { name: 'Vault Upgrade (+2,500 cap)', price: 1500 },
};

const COOLDOWNS = {
  cd_daily: 24 * 3600e3,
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
    description: 'play safe games to earn cheese chips',
    options: [{
      name: 'game',
      description: 'what do you want to play',
      type: 3,
      required: true,
      choices: [
        { name: 'daily (24h)', value: 'daily' },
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
    description: 'rob people, run heists, or gamble your chips',
    options: [
      {
        name: 'game',
        description: 'pick what you are doing',
        type: 3,
        required: true,
        choices: [
          { name: 'crime (6h)', value: 'crime' },
          { name: 'rob someone (12h)', value: 'rob' },
          { name: 'vault heist (12h)', value: 'heist' },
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
    name: 'buy',
    description: 'buy items or roles from the shop',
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
        ...SHOP_ROLES.map((r) => ({ name: `${r.name} (${r.price.toLocaleString()} chips)`, value: r.id })),
      ],
    }],
  },
  {
    name: 'pay',
    description: 'send cheese chips to someone (5% tax)',
    options: [
      { name: 'member', description: 'who gets the chips', type: 6, required: true },
      { name: 'amount', description: 'how many chips (min 10)', type: 4, required: true, min_value: 10 },
    ],
  },
  {
    name: 'bag',
    description: 'check your chips, items, and top players',
  },
];

const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const num = (n) => Number(n).toLocaleString();
const chips = (n) => `${num(n)} chips`;
const karmaLabel = (k) => (k >= 5 ? `honest (${k})` : k <= -5 ? `outlaw (${k})` : `neutral (${k})`);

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

function reply(text, { title, color = 0xeab308, components = [], ephemeral = false } = {}) {
  const embed = { description: text, color };
  if (title) embed.title = title;
  return Response.json({
    type: 4,
    data: {
      flags: ephemeral ? 64 : 0,
      embeds: [embed],
      components,
    },
  });
}

const stashBtn = (uid) => [{
  type: 1,
  components: [{ type: 2, style: 2, label: 'stash in vault', custom_id: `dep:${uid}` }],
}];

// Register slash commands by visiting:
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
    // Button clicks
    if (ix.type === 3) {
      const [action, ownerId, arg1, arg2] = ix.data.custom_id.split(':');
      if (ownerId !== uid) {
        return reply('that button is not yours, run the command yourself.', { color: 0xef4444, ephemeral: true });
      }
      const user = await getUser(uid, uname);
      const wallet = Number(user.wallet);
      const vault = Number(user.vault);
      const cap = Number(user.vault_cap);

      if (action === 'dep') {
        const room = Math.max(0, cap - vault);
        const amt = Math.min(wallet, room);
        if (amt <= 0) {
          return reply(`nothing moved. vault is at **${num(vault)} / ${num(cap)}** chips.`, { color: 0x71717a, ephemeral: true });
        }
        await saveUser(uid, { wallet: wallet - amt, vault: vault + amt });
        return reply(`stashed **${chips(amt)}** in your vault (${num(vault + amt)} / ${num(cap)}).`, { color: 0x22c55e, ephemeral: true });
      }

      if (action === 'sk') {
        const wait = cdLeft(user, 'cd_skill');
        if (wait > 0) {
          return reply(`you already did a challenge, wait **${fmtWait(wait)}**.`, { color: 0xf59e0b, ephemeral: true });
        }
        const ok = arg1 === '1';
        const base = Number(arg2) || 240;
        const patch = { cd_skill: new Date().toISOString() };
        if (ok) {
          const pay = Number(user.karma) >= 5 ? Math.round(base * 1.1) : base;
          patch.wallet = wallet + pay;
          patch.karma = Number(user.karma) + 2;
          await saveUser(uid, patch);
          return Response.json({
            type: 7,
            data: {
              embeds: [{ description: `nice, **+${chips(pay)}**.\nwallet: **${chips(patch.wallet)}**`, color: 0x22c55e }],
              components: stashBtn(uid),
            },
          });
        } else {
          await saveUser(uid, patch);
          return Response.json({
            type: 7,
            data: {
              embeds: [{ description: 'nah that was wrong. try again in **6h**.', color: 0xef4444 }],
              components: [],
            },
          });
        }
      }
    }

    // Slash commands
    if (ix.type === 2) {
      const cmd = ix.data.name;
      const opts = Object.fromEntries((ix.data.options || []).map((o) => [o.name, o.value]));
      const user = await getUser(uid, uname);
      const wallet = Number(user.wallet);
      const vault = Number(user.vault);
      const cap = Number(user.vault_cap);
      const karma = Number(user.karma);

      if (cmd === 'bag') {
        const all = await sb('economy_users?select=username,wallet,vault&limit=50');
        const ranked = (all || [])
          .map((r) => ({ name: r.username || 'member', total: Number(r.wallet) + Number(r.vault) }))
          .sort((a, b) => b.total - a.total)
          .slice(0, 5);
        const board = ranked.map((r, i) => `${i + 1}. **${r.name}** - ${chips(r.total)}`).join('\n') || 'nobody yet';

        return reply(
          `wallet: **${chips(wallet)}**\n` +
          `vault: **${num(vault)} / ${num(cap)}** chips\n` +
          `karma: **${karmaLabel(karma)}**\n` +
          `items: ${user.padlocks} padlock, ${user.lucky_crumbs} lucky crumb, ${user.fake_alibis} alibi\n` +
          `last letter streak: **${user.word_clean_streak}/10**\n\n` +
          `**top 5**\n${board}`,
          { title: `${uname}`, color: 0xeab308, components: wallet > 0 ? stashBtn(uid) : [] }
        );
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

        const tax = Math.max(1, Math.floor(amt * 0.05));
        const sent = amt - tax;
        const target = await getUser(targetId, ix.data.resolved?.users?.[targetId]?.global_name || ix.data.resolved?.users?.[targetId]?.username);
        await saveUser(uid, { wallet: wallet - amt });
        await saveUser(targetId, { wallet: Number(target.wallet) + sent });
        return reply(`sent **${chips(sent)}** to <@${targetId}> (5% tax took ${tax}).\nwallet left: **${chips(wallet - amt)}**`, { color: 0x22c55e });
      }

      if (cmd === 'buy') {
        const key = opts.item;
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
          answer = p.word;
          wrongs = p.wrong;
          reward = 240;
        } else if (game === 'math') {
          const a = rand(12, 48), b = rand(7, 29), c = rand(2, 5);
          const ans = a + b * c;
          prompt = `quick math: **\`${a} + ${b} x ${c}\`**`;
          answer = String(ans);
          wrongs = [String(ans + rand(2, 9)), String(ans - rand(2, 9)), String((a + b) * c)];
          reward = 220;
        } else {
          const t = pick(TRIVIA);
          prompt = t.q;
          answer = t.a;
          wrongs = t.wrong;
          reward = 280;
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
                type: 2,
                style: 2,
                label: c.label,
                custom_id: `sk:${uid}:${c.ok}:${reward}:${idx}`,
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
          if (vWallet < 200) return reply(`<@${targetId}> barely has 200 chips on them, not worth it.`, { color: 0x71717a, ephemeral: true });
          if (victim.rob_shield_until && new Date(victim.rob_shield_until).getTime() > Date.now()) {
            return reply(`<@${targetId}> just got robbed recently, give them a break.`, { color: 0x71717a, ephemeral: true });
          }

          if (Number(victim.padlocks) > 0) {
            const fine = Math.min(wallet, 180);
            await saveUser(targetId, { padlocks: Number(victim.padlocks) - 1 });
            await saveUser(uid, { wallet: wallet - fine, karma: karma - 2, cd_rob: new Date().toISOString() });
            return reply(`<@${targetId}> had a padlock on. snapped shut and cost you **-${chips(fine)}**.`, { color: 0xef4444 });
          }

          if (Math.random() < 0.4) {
            const stolen = Math.max(40, Math.floor(vWallet * (rand(15, 35) / 100)));
            const shield = new Date(Date.now() + 12 * 3600e3).toISOString();
            await saveUser(targetId, { wallet: vWallet - stolen, rob_shield_until: shield });
            await saveUser(uid, { wallet: wallet + stolen, karma: karma - 3, cd_rob: new Date().toISOString() });
            return reply(`clean hit. took **+${chips(stolen)}** straight out of <@${targetId}>'s wallet.\nwallet: **${chips(wallet + stolen)}**`, { color: 0xa855f7, components: stashBtn(uid) });
          } else {
            const alibi = Number(user.fake_alibis) > 0;
            const rawFine = rand(150, 260);
            const fine = Math.min(wallet, alibi ? Math.floor(rawFine / 2) : rawFine);
            await saveUser(uid, {
              wallet: wallet - fine,
              karma: karma - 2,
              cd_rob: new Date().toISOString(),
              ...(alibi ? { fake_alibis: Number(user.fake_alibis) - 1 } : {}),
            });
            const note = alibi ? ' (alibi cut it in half)' : '';
            return reply(`busted trying to rob <@${targetId}>. paid **-${chips(fine)}** in bail${note}.`, { color: 0xef4444 });
          }
        }

        if (game === 'heist') {
          const wait = cdLeft(user, 'cd_heist');
          if (wait > 0) return reply(`vault security is still tight, try again in **${fmtWait(wait)}**.`, { color: 0xf59e0b, ephemeral: true });
          const crumb = Number(user.lucky_crumbs) > 0;
          const chance = crumb ? 0.55 : 0.35;
          if (Math.random() < chance) {
            const loot = Math.round(rand(600, 1100) * outlawMult);
            await saveUser(uid, {
              wallet: wallet + loot,
              karma: karma - 4,
              cd_heist: new Date().toISOString(),
              ...(crumb ? { lucky_crumbs: Number(user.lucky_crumbs) - 1 } : {}),
            });
            const note = crumb ? ' (lucky crumb came in clutch)' : '';
            return reply(`you actually pulled off the vault job${note}. walked out with **+${chips(loot)}**.\nwallet: **${chips(wallet + loot)}**`, { color: 0xa855f7, components: stashBtn(uid) });
          } else {
            const alibi = Number(user.fake_alibis) > 0;
            const rawFine = Math.round(rand(250, 450) * outlawMult);
            const fine = Math.min(wallet, alibi ? Math.floor(rawFine / 2) : rawFine);
            await saveUser(uid, {
              wallet: wallet - fine,
              karma: karma - 3,
              cd_heist: new Date().toISOString(),
              ...(crumb ? { lucky_crumbs: Number(user.lucky_crumbs) - 1 } : {}),
              ...(alibi ? { fake_alibis: Number(user.fake_alibis) - 1 } : {}),
            });
            const note = alibi ? ' (alibi saved half your fine)' : '';
            return reply(`alarms went off halfway through. cost you **-${chips(fine)}** in bail${note}.\nwallet: **${chips(wallet - fine)}**`, { color: 0xef4444 });
          }
        }

        // Casino
        const wait = cdLeft(user, 'cd_casino');
        if (wait > 0) return reply(`take a breather, next bet in **${fmtWait(wait)}**.`, { color: 0xf59e0b, ephemeral: true });
        const bet = opts.bet || 100;
        if (wallet < bet) return reply(`you only have **${chips(wallet)}** in your wallet.`, { color: 0xef4444, ephemeral: true });

        let won = false;
        let payout = 0;
        let line = '';

        if (game === 'coinflip') {
          const guess = opts.pick === 'tails' ? 'tails' : 'heads';
          const res = Math.random() < 0.5 ? 'heads' : 'tails';
          won = guess === res;
          payout = won ? bet * 2 : 0;
          line = `coin landed **${res}** (you picked ${guess}).`;
        } else if (game === 'dice') {
          const guess = ['low', 'high', '7'].includes(opts.pick) ? opts.pick : 'high';
          const d1 = rand(1, 6), d2 = rand(1, 6), sum = d1 + d2;
          if (guess === 'low' && sum <= 6) { won = true; payout = Math.floor(bet * 1.9); }
          else if (guess === 'high' && sum >= 8) { won = true; payout = Math.floor(bet * 1.9); }
          else if (guess === '7' && sum === 7) { won = true; payout = Math.floor(bet * 4.5); }
          line = `rolled **${d1} + ${d2} = ${sum}** (picked ${guess}).`;
        } else if (game === 'slots') {
          const syms = ['🧀', '🐀', '💎', '👑', '💣'];
          const r = [pick(syms), pick(syms), pick(syms)];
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
          won = Math.random() < (0.92 / m);
          payout = won ? Math.floor(bet * m) : 0;
          line = won ? `cashed out at **${guess}** right before the snap.` : `snap. trap went off before **${guess}**.`;
        }

        const newWallet = wallet - bet + payout;
        const diff = payout - bet;
        await saveUser(uid, { wallet: newWallet, karma: karma - 1, cd_casino: new Date().toISOString() });
        const resultText = diff >= 0 ? `won **+${chips(diff)}**` : `lost **-${chips(Math.abs(diff))}**`;
        return reply(`${line}\n${resultText}. wallet: **${chips(newWallet)}**`, {
          color: won ? 0x22c55e : 0xef4444,
          components: won ? stashBtn(uid) : [],
        });
      }
    }
  } catch (err) {
    return reply(`hit a snag: \`${err.message.slice(0, 120)}\``, { color: 0xef4444, ephemeral: true });
  }

  return new Response('bad request', { status: 400 });
}
