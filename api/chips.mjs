// Visual card endpoint for main Eutychus (/chips) - costs just 1 Kite credit.
// Auto-detects whichever image package is already installed in your repo (sharp, @napi-rs/canvas, canvas, or @vercel/og).

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;

const SHOP_LIST = [
  { name: 'Padlock', price: 400, note: 'blocks the next rob and fines them' },
  { name: 'Lucky Crumb', price: 500, note: 'better odds on your next vault heist' },
  { name: 'Fake Alibi', price: 600, note: 'cuts your next bail fine in half' },
  { name: 'Vault Upgrade', price: 1500, note: 'adds +2,500 permanent vault space' },
];

const esc = (s) => String(s || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const num = (n) => Number(n || 0).toLocaleString();

async function sb(path) {
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
  });
  if (!res.ok) return [];
  return res.json();
}

function buildSvg(view, data) {
  const W = 720;
  const H = view === 'board' ? 460 : 380;

  if (view === 'shop') {
    const rows = SHOP_LIST.map((it, i) => {
      const y = 112 + i * 62;
      return `
        <rect x="34" y="${y}" width="652" height="50" rx="10" fill="#1e1b18" stroke="#2f2a24"/>
        <text x="54" y="${y + 22}" fill="#f5f1e8" font-size="17" font-weight="700" font-family="sans-serif">${esc(it.name)}</text>
        <text x="54" y="${y + 40}" fill="#9c9488" font-size="13" font-family="sans-serif">${esc(it.note)}</text>
        <text x="666" y="${y + 31}" text-anchor="end" fill="#eab308" font-size="17" font-weight="700" font-family="sans-serif">${num(it.price)} chips</text>
      `;
    }).join('');

    return {
      W, H,
      svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
        <rect width="${W}" height="${H}" rx="18" fill="#141210"/>
        <rect x="10" y="10" width="${W - 20}" height="${H - 20}" rx="14" fill="none" stroke="#2c2620" stroke-width="2"/>
        <text x="36" y="56" fill="#eab308" font-size="26" font-weight="800" font-family="sans-serif">Cheese Shop</text>
        <text x="36" y="80" fill="#9c9488" font-size="14" font-family="sans-serif">use /buy to pick up any item</text>
        ${rows}
      </svg>`,
    };
  }

  if (view === 'board') {
    const rows = (data.leaders || []).slice(0, 7).map((r, i) => {
      const y = 104 + i * 46;
      const accent = i === 0 ? '#eab308' : i === 1 ? '#d4d4d8' : i === 2 ? '#d97706' : '#78716c';
      return `
        <rect x="34" y="${y}" width="652" height="38" rx="9" fill="#1e1b18"/>
        <text x="54" y="${y + 25}" fill="${accent}" font-size="16" font-weight="800" font-family="sans-serif">#${i + 1}</text>
        <text x="98" y="${y + 25}" fill="#f5f1e8" font-size="16" font-weight="600" font-family="sans-serif">${esc(r.name.slice(0, 24))}</text>
        <text x="666" y="${y + 25}" text-anchor="end" fill="#eab308" font-size="16" font-weight="700" font-family="sans-serif">${num(r.total)} chips</text>
      `;
    }).join('');

    return {
      W, H,
      svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
        <rect width="${W}" height="${H}" rx="18" fill="#141210"/>
        <rect x="10" y="10" width="${W - 20}" height="${H - 20}" rx="14" fill="none" stroke="#2c2620" stroke-width="2"/>
        <text x="36" y="56" fill="#eab308" font-size="26" font-weight="800" font-family="sans-serif">Richest Rats</text>
        <text x="36" y="80" fill="#9c9488" font-size="14" font-family="sans-serif">wallet + vault combined</text>
        ${rows || '<text x="36" y="150" fill="#9c9488" font-size="16" font-family="sans-serif">nobody has chips yet</text>'}
      </svg>`,
    };
  }

  // Wallet view
  const u = data.user;
  const wallet = Number(u.wallet || 0);
  const vault = Number(u.vault || 0);
  const cap = Math.max(1, Number(u.vault_cap || 2500));
  const pct = Math.min(1, vault / cap);
  const barW = Math.round(612 * pct);
  const karma = Number(u.karma || 0);
  const karmaStr = karma >= 5 ? `honest (${karma})` : karma <= -5 ? `outlaw (${karma})` : `neutral (${karma})`;
  const karmaCol = karma >= 5 ? '#4ade80' : karma <= -5 ? '#f87171' : '#a8a29e';

  return {
    W, H,
    svg: `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${W}" height="${H}" rx="18" fill="#141210"/>
      <rect x="10" y="10" width="${W - 20}" height="${H - 20}" rx="14" fill="none" stroke="#2c2620" stroke-width="2"/>
      <text x="36" y="56" fill="#f5f1e8" font-size="26" font-weight="800" font-family="sans-serif">${esc((data.name || u.username || 'member').slice(0, 22))}</text>
      <text x="684" y="54" text-anchor="end" fill="${karmaCol}" font-size="15" font-weight="700" font-family="sans-serif">${esc(karmaStr)}</text>

      <rect x="36" y="84" width="310" height="96" rx="12" fill="#1e1b18" stroke="#2f2a24"/>
      <text x="56" y="114" fill="#9c9488" font-size="13" font-family="sans-serif">WALLET</text>
      <text x="56" y="156" fill="#eab308" font-size="30" font-weight="800" font-family="sans-serif">${num(wallet)}</text>

      <rect x="374" y="84" width="310" height="96" rx="12" fill="#1e1b18" stroke="#2f2a24"/>
      <text x="394" y="114" fill="#9c9488" font-size="13" font-family="sans-serif">VAULT</text>
      <text x="394" y="156" fill="#f5f1e8" font-size="30" font-weight="800" font-family="sans-serif">${num(vault)}</text>

      <rect x="36" y="200" width="648" height="66" rx="12" fill="#1e1b18"/>
      <text x="54" y="224" fill="#9c9488" font-size="13" font-family="sans-serif">vault space</text>
      <text x="666" y="224" text-anchor="end" fill="#d6d3d1" font-size="13" font-family="sans-serif">${num(vault)} / ${num(cap)}</text>
      <rect x="54" y="238" width="612" height="12" rx="6" fill="#2c2620"/>
      <rect x="54" y="238" width="${barW}" height="12" rx="6" fill="#eab308"/>

      <rect x="36" y="284" width="648" height="58" rx="12" fill="#1e1b18"/>
      <text x="54" y="319" fill="#d6d3d1" font-size="15" font-family="sans-serif">padlocks: ${u.padlocks || 0}   |   lucky crumbs: ${u.lucky_crumbs || 0}   |   alibis: ${u.fake_alibis || 0}</text>
      <text x="666" y="319" text-anchor="end" fill="#9c9488" font-size="14" font-family="sans-serif">word streak ${u.word_clean_streak || 0}/10</text>
    </svg>`,
  };
}

function drawCanvas(createCanvas, view, data) {
  const W = 720;
  const H = view === 'board' ? 460 : 380;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#141210';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#2c2620';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  if (view === 'shop') {
    ctx.fillStyle = '#eab308';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Cheese Shop', 36, 56);
    ctx.fillStyle = '#9c9488';
    ctx.font = '14px sans-serif';
    ctx.fillText('use /buy to pick up any item', 36, 80);

    SHOP_LIST.forEach((it, i) => {
      const y = 112 + i * 62;
      ctx.fillStyle = '#1e1b18';
      ctx.fillRect(34, y, 652, 50);
      ctx.fillStyle = '#f5f1e8';
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText(it.name, 54, y + 22);
      ctx.fillStyle = '#9c9488';
      ctx.font = '13px sans-serif';
      ctx.fillText(it.note, 54, y + 40);
      ctx.fillStyle = '#eab308';
      ctx.font = 'bold 17px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${num(it.price)} chips`, 666, y + 31);
      ctx.textAlign = 'left';
    });
    return canvas.toBuffer('image/png');
  }

  if (view === 'board') {
    ctx.fillStyle = '#eab308';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Richest Rats', 36, 56);
    ctx.fillStyle = '#9c9488';
    ctx.font = '14px sans-serif';
    ctx.fillText('wallet + vault combined', 36, 80);

    (data.leaders || []).slice(0, 7).forEach((r, i) => {
      const y = 104 + i * 46;
      ctx.fillStyle = '#1e1b18';
      ctx.fillRect(34, y, 652, 38);
      ctx.fillStyle = i === 0 ? '#eab308' : i === 1 ? '#d4d4d8' : i === 2 ? '#d97706' : '#78716c';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(`#${i + 1}`, 54, y + 25);
      ctx.fillStyle = '#f5f1e8';
      ctx.font = '16px sans-serif';
      ctx.fillText(r.name.slice(0, 24), 98, y + 25);
      ctx.fillStyle = '#eab308';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${num(r.total)} chips`, 666, y + 25);
      ctx.textAlign = 'left';
    });
    return canvas.toBuffer('image/png');
  }

  const u = data.user;
  const wallet = Number(u.wallet || 0);
  const vault = Number(u.vault || 0);
  const cap = Math.max(1, Number(u.vault_cap || 2500));
  const karma = Number(u.karma || 0);
  const karmaStr = karma >= 5 ? `honest (${karma})` : karma <= -5 ? `outlaw (${karma})` : `neutral (${karma})`;

  ctx.fillStyle = '#f5f1e8';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText((data.name || u.username || 'member').slice(0, 22), 36, 56);

  ctx.fillStyle = karma >= 5 ? '#4ade80' : karma <= -5 ? '#f87171' : '#a8a29e';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(karmaStr, 684, 54);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#1e1b18';
  ctx.fillRect(36, 84, 310, 96);
  ctx.fillRect(374, 84, 310, 96);

  ctx.fillStyle = '#9c9488';
  ctx.font = '13px sans-serif';
  ctx.fillText('WALLET', 56, 114);
  ctx.fillText('VAULT', 394, 114);

  ctx.fillStyle = '#eab308';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(num(wallet), 56, 156);
  ctx.fillStyle = '#f5f1e8';
  ctx.fillText(num(vault), 394, 156);

  ctx.fillStyle = '#1e1b18';
  ctx.fillRect(36, 200, 648, 66);
  ctx.fillStyle = '#9c9488';
  ctx.font = '13px sans-serif';
  ctx.fillText('vault space', 54, 224);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#d6d3d1';
  ctx.fillText(`${num(vault)} / ${num(cap)}`, 666, 224);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#2c2620';
  ctx.fillRect(54, 238, 612, 12);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(54, 238, Math.round(612 * Math.min(1, vault / cap)), 12);

  ctx.fillStyle = '#1e1b18';
  ctx.fillRect(36, 284, 648, 58);
  ctx.fillStyle = '#d6d3d1';
  ctx.font = '15px sans-serif';
  ctx.fillText(`padlocks: ${u.padlocks || 0}   |   lucky crumbs: ${u.lucky_crumbs || 0}   |   alibis: ${u.fake_alibis || 0}`, 54, 319);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9c9488';
  ctx.font = '14px sans-serif';
  ctx.fillText(`word streak ${u.word_clean_streak || 0}/10`, 666, 319);

  return canvas.toBuffer('image/png');
}

async function renderPng(view, data) {
  const { svg } = buildSvg(view, data);

  try {
    const mod = await import('sharp');
    const sharp = mod.default || mod;
    return await sharp(Buffer.from(svg)).png().toBuffer();
  } catch {}

  try {
    const { createCanvas } = await import('@napi-rs/canvas');
    return drawCanvas(createCanvas, view, data);
  } catch {}

  try {
    const mod = await import('canvas');
    const createCanvas = mod.createCanvas || mod.default?.createCanvas;
    if (createCanvas) return drawCanvas(createCanvas, view, data);
  } catch {}

  return null;
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const rawView = (searchParams.get('view') || 'wallet').toLowerCase();
  const view = ['wallet', 'board', 'shop'].includes(rawView) ? rawView : 'wallet';
  const uid = searchParams.get('uid') || '';
  const name = searchParams.get('name') || '';

  const data = { name, user: { wallet: 100, vault: 0, vault_cap: 2500, karma: 0, padlocks: 0, lucky_crumbs: 0, fake_alibis: 0, word_clean_streak: 0 }, leaders: [] };

  if (view === 'board') {
    const rows = await sb('economy_users?select=username,wallet,vault&limit=50');
    data.leaders = (rows || [])
      .map((r) => ({ name: r.username || 'member', total: Number(r.wallet || 0) + Number(r.vault || 0) }))
      .sort((a, b) => b.total - a.total);
  } else if (view === 'wallet' && uid) {
    const rows = await sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}&select=*`);
    if (rows && rows[0]) data.user = rows[0];
  }

  const png = await renderPng(view, data);
  if (png) {
    return new Response(png, {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    });
  }

  // Fallback if none of sharp / canvas are installed
  const { svg } = buildSvg(view, data);
  return new Response(svg, {
    status: 200,
    headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' },
  });
}
