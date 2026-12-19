// Upgraded visual cards for main Eutychus (/chips) - 1 Kite credit.
// Supports view=wallet | board | shop | market, plus optional &avatar=URL.

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;

const BURROWS = [
  { name: 'Cardboard Box', accent: '#a8a29e' },
  { name: 'Sewer Pipe', accent: '#38bdf8' },
  { name: 'Pantry Loft', accent: '#fb923c' },
  { name: 'Cheese Penthouse', accent: '#facc15' },
];

const SHOP_LIST = [
  { name: 'Padlock', price: 400, note: 'blocks the next rob and fines them' },
  { name: 'Lucky Crumb', price: 500, note: 'better odds on your next vault heist' },
  { name: 'Fake Alibi', price: 600, note: 'cuts your next bail fine in half' },
  { name: 'Vault Upgrade', price: 1500, note: 'adds +2,500 permanent vault space' },
];

const BLACK_MARKET_POOL = {
  bolt_cutters: { id: 'bolt_cutters', name: 'Bolt Cutters', basePrice: 700, stock: 3 },
  loaded_dice: { id: 'loaded_dice', name: 'Loaded Dice', basePrice: 650, stock: 3 },
  ghost_cloak: { id: 'ghost_cloak', name: 'Ghost Cloak', basePrice: 800, stock: 2 },
  tax_dodge: { id: 'tax_dodge', name: 'Tax Dodge', basePrice: 350, stock: 3 },
};

const STOCKS = [
  { id: 'crumb', name: 'Crumb Coin', base: 120, vol: 0.24, color: '#38bdf8' },
  { id: 'gouda', name: 'Aged Gouda', base: 260, vol: 0.16, color: '#facc15' },
  { id: 'cheddar', name: 'Lab Cheddar', base: 420, vol: 0.12, color: '#fb923c' },
  { id: 'gold', name: 'Sewer Gold', base: 750, vol: 0.18, color: '#c084fc' },
];

const esc = (s) => String(s || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const num = (n) => Number(n || 0).toLocaleString();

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

function getBlackMarketWindow(now = Date.now()) {
  const win = Math.floor(now / (4 * 3600000));
  const keys = Object.keys(BLACK_MARKET_POOL);
  const firstIdx = Math.floor(hash32(`bm1:${win}`) * keys.length);
  let secondIdx = Math.floor(hash32(`bm2:${win}`) * keys.length);
  if (secondIdx === firstIdx) secondIdx = (firstIdx + 1) % keys.length;
  const items = [keys[firstIdx], keys[secondIdx]].map((k) => {
    const it = BLACK_MARKET_POOL[k];
    const mult = 0.85 + hash32(`bmp:${win}:${k}`) * 0.3;
    return { ...it, price: Math.round((it.basePrice * mult) / 10) * 10 };
  });
  return { win, key: `bm_${win}`, items };
}

async function sb(path) {
  try {
    const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
    });
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

async function fetchAvatarDataUri(url) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return null;
    const ctype = res.headers.get('content-type') || 'image/png';
    if (!ctype.startsWith('image/')) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 500_000) return null;
    return `data:${ctype.split(';')[0]};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

function buildSvg(view, data) {
  const W = 760;

  if (view === 'market') {
    const H = 460;
    const hr = Math.floor(Date.now() / 3600000);
    const cards = STOCKS.map((s, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 34 + col * 356;
      const y = 104 + row * 168;

      const hist = [];
      for (let i = 11; i >= 0; i--) hist.push(getStockPriceAt(s, hr - i));
      const cur = hist[hist.length - 1];
      const prev = hist[hist.length - 2];
      const pct = prev > 0 ? Math.round(((cur - prev) / prev) * 100) : 0;
      const pctCol = pct >= 0 ? '#4ade80' : '#f87171';

      const minP = Math.min(...hist);
      const maxP = Math.max(...hist);
      const span = Math.max(1, maxP - minP);
      const pts = hist.map((p, i) => {
        const px = x + 18 + (i / 11) * 300;
        const py = y + 132 - ((p - minP) / span) * 56;
        return `${px.toFixed(1)},${py.toFixed(1)}`;
      }).join(' ');

      return `
        <rect x="${x}" y="${y}" width="336" height="150" rx="14" fill="#1b1815" stroke="#2f2a24"/>
        <text x="${x + 18}" y="${y + 30}" fill="#f5f1e8" font-size="17" font-weight="700" font-family="sans-serif">${esc(s.name)}</text>
        <text x="${x + 18}" y="${y + 54}" fill="${s.color}" font-size="22" font-weight="800" font-family="sans-serif">${num(cur)} chips</text>
        <text x="${x + 318}" y="${y + 32}" text-anchor="end" fill="${pctCol}" font-size="15" font-weight="700" font-family="sans-serif">${pct >= 0 ? '+' : ''}${pct}%</text>
        <text x="${x + 318}" y="${y + 52}" text-anchor="end" fill="#78716c" font-size="12" font-family="sans-serif">12h range ${minP}-${maxP}</text>
        <polyline fill="none" stroke="${s.color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/>
      `;
    }).join('');

    return `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${W}" height="${H}" rx="20" fill="#12100e"/>
      <rect x="10" y="10" width="${W - 20}" height="${H - 20}" rx="15" fill="none" stroke="#2c2620" stroke-width="2"/>
      <text x="36" y="54" fill="#eab308" font-size="26" font-weight="800" font-family="sans-serif">Cheese Market</text>
      <text x="36" y="78" fill="#9c9488" font-size="14" font-family="sans-serif">last 12 hours  |  trade with /market buy or /market sell</text>
      ${cards}
    </svg>`;
  }

  if (view === 'shop') {
    const H = 490;
    const crown = data.crown || { holder_name: null, price: 2000 };
    const bm = data.bm || { items: [], sold: {} };

    const rows = SHOP_LIST.map((it, i) => {
      const y = 104 + i * 54;
      return `
        <rect x="34" y="${y}" width="692" height="46" rx="10" fill="#1b1815" stroke="#2f2a24"/>
        <text x="52" y="${y + 20}" fill="#f5f1e8" font-size="15" font-weight="700" font-family="sans-serif">${esc(it.name)}</text>
        <text x="52" y="${y + 37}" fill="#9c9488" font-size="12" font-family="sans-serif">${esc(it.note)}</text>
        <text x="708" y="${y + 29}" text-anchor="end" fill="#eab308" font-size="15" font-weight="700" font-family="sans-serif">${num(it.price)} chips</text>
      `;
    }).join('');

    const bmBoxes = bm.items.map((it, i) => {
      const x = 34 + i * 354;
      const left = Math.max(0, it.stock - Number(bm.sold[it.id] || 0));
      return `
        <rect x="${x}" y="396" width="338" height="62" rx="10" fill="#171419" stroke="#3f2d4d"/>
        <text x="${x + 16}" y="421" fill="#e9d5ff" font-size="15" font-weight="700" font-family="sans-serif">${esc(it.name)}</text>
        <text x="${x + 16}" y="443" fill="#a8a29e" font-size="12" font-family="sans-serif">${left}/${it.stock} left in rotation</text>
        <text x="${x + 322}" y="432" text-anchor="end" fill="#c084fc" font-size="15" font-weight="700" font-family="sans-serif">${num(it.price)} chips</text>
      `;
    }).join('');

    const crownSub = crown.holder_name ? `held by ${crown.holder_name}` : 'unclaimed right now';
    return `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${W}" height="${H}" rx="20" fill="#12100e"/>
      <rect x="10" y="10" width="${W - 20}" height="${H - 20}" rx="15" fill="none" stroke="#2c2620" stroke-width="2"/>
      <text x="36" y="54" fill="#eab308" font-size="26" font-weight="800" font-family="sans-serif">Cheese Shop</text>
      <text x="36" y="78" fill="#9c9488" font-size="14" font-family="sans-serif">use /buy to grab items, burrow upgrades, or steal the crown</text>
      ${rows}
      <rect x="34" y="328" width="692" height="48" rx="10" fill="#211b10" stroke="#715312"/>
      <text x="52" y="350" fill="#facc15" font-size="15" font-weight="800" font-family="sans-serif">Stealable Crown</text>
      <text x="52" y="367" fill="#d6d3d1" font-size="12" font-family="sans-serif">${esc(crownSub)}  |  price jumps +500 each steal</text>
      <text x="708" y="358" text-anchor="end" fill="#facc15" font-size="16" font-weight="800" font-family="sans-serif">${num(crown.price)} chips</text>
      <text x="36" y="390" fill="#c084fc" font-size="12" font-weight="700" font-family="sans-serif">BLACK MARKET FLASH DROP</text>
      ${bmBoxes}
    </svg>`;
  }

  if (view === 'board') {
    const H = 470;
    const crown = data.crown || {};
    const rows = (data.leaders || []).slice(0, 7).map((r, i) => {
      const y = 104 + i * 48;
      const accent = i === 0 ? '#eab308' : i === 1 ? '#d4d4d8' : i === 2 ? '#d97706' : '#78716c';
      const tags = [];
      if (crown.holder_id && crown.holder_id === r.id) tags.push('CROWN');
      if (r.bounty > 0) tags.push(`WANTED ${num(r.bounty)}`);
      const tagStr = tags.length ? `  [${tags.join(' | ')}]` : '';
      return `
        <rect x="34" y="${y}" width="692" height="40" rx="9" fill="#1b1815"/>
        <text x="54" y="${y + 26}" fill="${accent}" font-size="16" font-weight="800" font-family="sans-serif">#${i + 1}</text>
        <text x="98" y="${y + 26}" fill="#f5f1e8" font-size="15" font-weight="600" font-family="sans-serif">${esc(r.name.slice(0, 20))}<tspan fill="#f87171" font-size="12">${esc(tagStr)}</tspan></text>
        <text x="706" y="${y + 26}" text-anchor="end" fill="#eab308" font-size="16" font-weight="700" font-family="sans-serif">${num(r.total)} chips</text>
      `;
    }).join('');

    return `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${W}" height="${H}" rx="20" fill="#12100e"/>
      <rect x="10" y="10" width="${W - 20}" height="${H - 20}" rx="15" fill="none" stroke="#2c2620" stroke-width="2"/>
      <text x="36" y="54" fill="#eab308" font-size="26" font-weight="800" font-family="sans-serif">Richest Rats</text>
      <text x="36" y="78" fill="#9c9488" font-size="14" font-family="sans-serif">wallet + vault combined</text>
      ${rows || '<text x="36" y="150" fill="#9c9488" font-size="16" font-family="sans-serif">nobody has chips yet</text>'}
    </svg>`;
  }

  // Wallet view (flex card)
  const H = 420;
  const u = data.user;
  const crown = data.crown || {};
  const wallet = Number(u.wallet || 0);
  const vault = Number(u.vault || 0);
  const cap = Math.max(1, Number(u.vault_cap || 2500));
  const barW = Math.round(652 * Math.min(1, vault / cap));
  const karma = Number(u.karma || 0);
  const bounty = Number(u.bounty || 0);
  const isCrown = Boolean(crown.holder_id && u.user_id && crown.holder_id === u.user_id);
  const burrow = BURROWS[Math.min(BURROWS.length - 1, Number(u.burrow_level || 0))];

  const auraCol = karma >= 5 ? '#22c55e' : karma <= -5 ? '#a855f7' : '#eab308';
  const karmaStr = karma >= 5 ? `honest (${karma})` : karma <= -5 ? `outlaw (${karma})` : `neutral (${karma})`;
  const displayName = (data.name || u.username || 'member').slice(0, 20);

  const hr = Math.floor(Date.now() / 3600000);
  const portfolio = u.portfolio && typeof u.portfolio === 'object' ? u.portfolio : {};
  let stockVal = 0;
  for (const s of STOCKS) {
    const q = Number(portfolio[s.id] || 0);
    if (q > 0) stockVal += q * getStockPriceAt(s, hr);
  }

  const avatarBlock = data.avatarUri
    ? `<defs><clipPath id="av"><circle cx="68" cy="64" r="30"/></clipPath></defs>
       <circle cx="68" cy="64" r="32" fill="${auraCol}"/>
       <image href="${data.avatarUri}" xlink:href="${data.avatarUri}" x="38" y="34" width="60" height="60" clip-path="url(#av)" preserveAspectRatio="xMidYMid slice"/>`
    : `<circle cx="68" cy="64" r="30" fill="#24201b" stroke="${auraCol}" stroke-width="2.5"/>
       <text x="68" y="73" text-anchor="middle" fill="#f5f1e8" font-size="24" font-weight="800" font-family="sans-serif">${esc(displayName.charAt(0).toUpperCase())}</text>`;

  const badges = [];
  if (isCrown) badges.push({ text: 'CROWN HOLDER', bg: '#422006', fg: '#facc15' });
  if (bounty > 0) badges.push({ text: `BOUNTY ${num(bounty)}`, bg: '#450a0a', fg: '#f87171' });
  badges.push({ text: burrow.name.toUpperCase(), bg: '#1e1b18', fg: burrow.accent });

  let bx = 724;
  const badgeSvg = badges.map((b) => {
    const bw = b.text.length * 7.8 + 20;
    bx -= bw;
    const out = `<rect x="${bx}" y="38" width="${bw}" height="24" rx="12" fill="${b.bg}" stroke="${b.fg}" stroke-opacity="0.45"/>
      <text x="${bx + bw / 2}" y="54" text-anchor="middle" fill="${b.fg}" font-size="11" font-weight="700" font-family="sans-serif">${esc(b.text)}</text>`;
    bx -= 8;
    return out;
  }).join('');

  return `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
    <rect width="${W}" height="${H}" rx="20" fill="#12100e"/>
    <rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="16" fill="none" stroke="${auraCol}" stroke-opacity="0.45" stroke-width="2"/>
    ${avatarBlock}
    <text x="114" y="60" fill="#f5f1e8" font-size="25" font-weight="800" font-family="sans-serif">${esc(displayName)}</text>
    <text x="114" y="82" fill="${auraCol}" font-size="14" font-weight="700" font-family="sans-serif">${esc(karmaStr)}</text>
    ${badgeSvg}

    <rect x="36" y="112" width="218" height="92" rx="12" fill="#1b1815" stroke="#2f2a24"/>
    <text x="54" y="138" fill="#9c9488" font-size="12" font-family="sans-serif">WALLET</text>
    <text x="54" y="180" fill="#eab308" font-size="28" font-weight="800" font-family="sans-serif">${num(wallet)}</text>

    <rect x="270" y="112" width="218" height="92" rx="12" fill="#1b1815" stroke="#2f2a24"/>
    <text x="288" y="138" fill="#9c9488" font-size="12" font-family="sans-serif">VAULT</text>
    <text x="288" y="180" fill="#f5f1e8" font-size="28" font-weight="800" font-family="sans-serif">${num(vault)}</text>

    <rect x="504" y="112" width="220" height="92" rx="12" fill="#1b1815" stroke="#2f2a24"/>
    <text x="522" y="138" fill="#9c9488" font-size="12" font-family="sans-serif">STOCKS</text>
    <text x="522" y="180" fill="#38bdf8" font-size="28" font-weight="800" font-family="sans-serif">${num(stockVal)}</text>

    <rect x="36" y="220" width="688" height="66" rx="12" fill="#1b1815"/>
    <text x="54" y="244" fill="#9c9488" font-size="13" font-family="sans-serif">vault space</text>
    <text x="706" y="244" text-anchor="end" fill="#d6d3d1" font-size="13" font-family="sans-serif">${num(vault)} / ${num(cap)}</text>
    <rect x="54" y="258" width="652" height="12" rx="6" fill="#2c2620"/>
    <rect x="54" y="258" width="${barW}" height="12" rx="6" fill="${auraCol}"/>

    <rect x="36" y="302" width="688" height="84" rx="12" fill="#1b1815"/>
    <text x="54" y="332" fill="#d6d3d1" font-size="14" font-family="sans-serif">padlocks: ${u.padlocks || 0}  |  lucky crumbs: ${u.lucky_crumbs || 0}  |  alibis: ${u.fake_alibis || 0}</text>
    <text x="706" y="332" text-anchor="end" fill="#9c9488" font-size="13" font-family="sans-serif">word ${u.word_clean_streak || 0}/10  |  count ${u.count_clean_streak || 0}/15</text>
    <text x="54" y="364" fill="#c084fc" font-size="13" font-family="sans-serif">black market: ${u.bolt_cutters || 0} bolt cutters  |  ${u.loaded_dice || 0} loaded dice  |  ${u.tax_dodges || 0} tax dodge</text>
  </svg>`;
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const rawView = (searchParams.get('view') || 'wallet').toLowerCase();
  const view = ['wallet', 'board', 'shop', 'market'].includes(rawView) ? rawView : 'wallet';
  const uid = searchParams.get('uid') || '';
  const name = searchParams.get('name') || '';
  const avatarUrl = searchParams.get('avatar') || '';

  const data = {
    name,
    avatarUri: null,
    crown: { holder_id: null, holder_name: null, price: 2000 },
    bm: { items: [], sold: {} },
    user: { user_id: uid, wallet: 100, vault: 0, vault_cap: 2500, karma: 0, padlocks: 0, lucky_crumbs: 0, fake_alibis: 0, word_clean_streak: 0, count_clean_streak: 0, burrow_level: 0, bounty: 0, portfolio: {} },
    leaders: [],
  };

  const crownRows = await sb('economy_meta?key=eq.crown&select=val');
  if (crownRows && crownRows[0] && crownRows[0].val) data.crown = crownRows[0].val;

  if (view === 'board') {
    const rows = await sb('economy_users?select=user_id,username,wallet,vault,bounty&limit=50');
    data.leaders = (rows || [])
      .map((r) => ({ id: r.user_id, name: r.username || 'member', total: Number(r.wallet || 0) + Number(r.vault || 0), bounty: Number(r.bounty || 0) }))
      .sort((a, b) => b.total - a.total);
  } else if (view === 'shop') {
    const bm = getBlackMarketWindow();
    const soldRows = await sb(`economy_meta?key=eq.${encodeURIComponent(bm.key)}&select=val`);
    data.bm = { items: bm.items, sold: (soldRows && soldRows[0] && soldRows[0].val) || {} };
  } else if (view === 'wallet') {
    const [rows, avUri] = await Promise.all([
      uid ? sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}&select=*`) : Promise.resolve([]),
      fetchAvatarDataUri(avatarUrl),
    ]);
    if (rows && rows[0]) data.user = rows[0];
    data.avatarUri = avUri;
  }

  const svg = buildSvg(view, data);
  try {
    const mod = await import('sharp');
    const sharp = mod.default || mod;
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    return new Response(png, {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    });
  } catch {
    return new Response(svg, {
      status: 200,
      headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' },
    });
  }
}
