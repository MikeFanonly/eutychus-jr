import { createPublicKey, verify, randomBytes } from 'node:crypto';
import { waitUntil } from '@vercel/functions';
import {
  COMMUNITY_COMMANDS,
  isCommunityInteraction,
  isModalTrigger,
  handleCommunityInteraction,
  runCommunityTick,
} from '../lib/community.mjs';

const APP_ID = (process.env.JR_APP_ID || '').trim();
const PUBLIC_KEY = (process.env.JR_PUBLIC_KEY || '').trim();
const BOT_TOKEN = (process.env.JR_BOT_TOKEN || '').trim();
const SETUP_SECRET = (process.env.JR_SETUP_SECRET || '').trim();
const CROWN_ROLE_ID = process.env.CROWN_ROLE_ID || '';
const ADMIN_ROLE_IDS = (process.env.ADMIN_ROLE_IDS || process.env.ADMIN_ROLE_ID || '').split(',').map((s) => s.trim()).filter(Boolean);
const ENV_CATCH_CHANNEL = process.env.CATCH_CHANNEL_ID || '';
const UNSPLASH_ACCESS_KEY = (process.env.UNSPLASH_ACCESS_KEY || '').trim();
const PIXABAY_API_KEY = (process.env.PIXABAY_API_KEY || '').trim();
const PEXELS_API_KEY = (process.env.PEXELS_API_KEY || '').trim();
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const GEMINI_VISION_MODEL = (process.env.GEMINI_VISION_MODEL || 'gemini-helium').trim();
const REDDIT_CLIENT_ID = (process.env.REDDIT_CLIENT_ID || '').trim();
const REDDIT_CLIENT_SECRET = (process.env.REDDIT_CLIENT_SECRET || '').trim();
const SB_URL = (process.env.SUPABASE_URL || '').trim();
const SB_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || '').trim();

const V2_FLAG = 32768; // IS_COMPONENTS_V2 (1 << 15)
const PASS_XP_PER_LVL = 550;

const BURROWS = [
  { level: 0, name: 'Cardboard Box', price: 0, daily: 0 },
  { level: 1, name: 'Sewer Pipe', price: 8500, daily: 220 },
  { level: 2, name: 'Pantry Loft', price: 24000, daily: 460 },
  { level: 3, name: 'Cheese Penthouse', price: 65000, daily: 900 },
];

const PASS_TITLES = [
  'Crumb Scavenger',
  'Tunnel Scout',
  'Pantry Runner',
  'Cheddar Smuggler',
  'Vault Breaker',
  'Burrow Baron',
  'Rat Kingpin',
];

function xpNeededForLevel(lvl) {
  return 250 + Math.max(0, Number(lvl || 0)) * 100;
}

function computePassState(totalXp) {
  let rem = Math.max(0, Math.floor(Number(totalXp || 0)));
  let level = 0;
  while (rem >= xpNeededForLevel(level)) {
    rem -= xpNeededForLevel(level);
    level++;
    if (level >= 100) break;
  }
  const need = xpNeededForLevel(level);
  const titleIdx = Math.min(PASS_TITLES.length - 1, Math.floor(level / 3));
  const passiveMult = 1 + Math.min(0.20, Math.floor(level / 3) * 0.02);
  return { level, inLvl: rem, need, title: PASS_TITLES[titleIdx], passiveMult };
}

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
  cd_skill: 4 * 3600e3,
  cd_fun: 3 * 3600e3,
  cd_expedition: 4 * 3600e3,
  cd_crime: 6 * 3600e3,
  cd_rob: 12 * 3600e3,
  cd_heist: 12 * 3600e3,
  cd_casino: 2 * 3600e3,
  cd_dark: 2 * 3600e3,
};

const TIER_WEIGHTS = [
  { tier: 'common', weight: 64.0, tag: 'COMMON', emojiKey: 'mf_common', fb: '🐭' },
  { tier: 'uncommon', weight: 24.0, tag: 'UNCOMMON', emojiKey: 'mf_uncommon', fb: '🐀' },
  { tier: 'rare', weight: 7.5, tag: 'RARE', emojiKey: 'mf_rare', fb: '🐹' },
  { tier: 'epic', weight: 2.8, tag: 'EPIC', emojiKey: 'mf_epic', fb: '🐿️' },
  { tier: 'mythic', weight: 1.0, tag: 'MYTHIC', emojiKey: 'mf_mythic', fb: '✨' },
  { tier: 'legendary', weight: 0.5, tag: 'LEGENDARY', emojiKey: 'mf_legend', fb: '👑' },
  { tier: 'secret', weight: 0.2, tag: 'SECRET', emojiKey: 'mf_secret', fb: '❓' },
];

function resolveTierWeights(settings) {
  const custom = settings && settings.tier_weights && typeof settings.tier_weights === 'object' ? settings.tier_weights : null;
  return TIER_WEIGHTS.map((t) => {
    const raw = custom && custom[t.tier] !== undefined ? Number(custom[t.tier]) : t.weight;
    return { ...t, weight: Number.isFinite(raw) && raw >= 0 ? raw : t.weight };
  });
}

const TIER_ORDER = ['secret', 'legendary', 'mythic', 'epic', 'rare', 'uncommon', 'common'];

const USABLE_ITEMS = {
  cheese_lure: { name: 'Cheese Lure', desc: 'drops 1 wild rodent right now' },
  rodent_rain: { name: 'Rodent Rain (x3)', desc: 'drops 3 wild rodents in a row' },
  mystery_crate: { name: 'Burrow Crate', desc: 'upgradable crate chain for Rare+ rodents or cheese chips' },
  golden_crate: { name: 'Golden Hamster Crate', desc: 'guaranteed Epic, Mythic, or Legendary rodent' },
  scratch_pack: { name: 'Lucky Scratch Pack', desc: '6-tile scratch card with rodents and cheese chips' },
  espresso_shot: { name: 'Burrow Espresso', desc: 'clears all your game cooldowns once' },
  moldy_sock: { name: 'Moldy Sock', desc: '2h STINKY badge + 50% chance robbers gag and flee' },
  rat_kazoo: { name: 'Golden Rat Kazoo', desc: '45% chance to attract a wild rodent, else startles +250-550 CC' },
  fake_wheel: { name: 'Cardboard Wheel', desc: 'arms a Decoy Trap: next robber steals cardboard instead of chips' },
};

const ACHIEVEMENTS = [
  // Visible (14)
  { id: 'first_catch', name: 'First Catch', desc: 'catch your first wild rodent', hidden: false },
  { id: 'fast_hands', name: 'Sub-1s Reflex', desc: 'catch a rodent in under 1.00s', hidden: false },
  { id: 'catch_25', name: 'Burrow Collector', desc: 'catch 25 rodents total', hidden: false },
  { id: 'epic_catch', name: 'Rare Eye', desc: 'catch an Epic or higher rodent', hidden: false },
  { id: 'legend_catch', name: 'Rat Royalty', desc: 'catch a Legendary or Secret rodent', hidden: false },
  { id: 'capy_club', name: 'Chill Club', desc: 'catch a Chill Capybara', hidden: false },
  { id: 'bonus_brain', name: 'Bonus Brain', desc: 'solve a catch bonus puzzle', hidden: false },
  { id: 'crate_opener', name: 'Pack Ripper', desc: 'open a crate or scratch pack', hidden: false },
  { id: 'rich_10k', name: 'Cheese Hoarder', desc: 'hold 10,000+ total cheese chips', hidden: false },
  { id: 'stock_shark', name: 'Cheese Shark', desc: 'buy shares on the Cheese Market', hidden: false },
  { id: 'gambler', name: 'LETS GO GAMBLING', desc: 'place a bet in /shady casino', hidden: false },
  { id: 'roulette_win', name: 'Roulette Winner', desc: 'win at the shady roulette table', hidden: false, reveals: 'Roulette Prodigy' },
  { id: 'duel_win', name: 'Nerves of Steel', desc: 'win a 1v1 mousetrap duel', hidden: false },
  { id: 'vault_cracker', name: 'Vault Cracker', desc: 'beat a heist or crack a safe', hidden: false },
  // Hidden (6)
  { id: 'roulette_prodigy', name: 'Roulette Prodigy', desc: 'hit Green 0 or win 3 roulette spins', hidden: true },
  { id: 'instant_rock', name: 'Instant Rock', desc: 'hit a rock on your very first dig plot', hidden: true },
  { id: 'zero_crumbs', name: 'Zero Crumbs', desc: 'land on exactly 0 cheese chips in your wallet', hidden: true },
  { id: 'betrayed', name: 'Et Tu, Rat?', desc: 'get snitched on during a co-op heist', hidden: true },
  { id: 'last_box', name: 'Last Box Standing', desc: 'win a 1v1 mousetrap duel on box 5 or 6', hidden: true },
  { id: 'timeline_glitch', name: 'Timeline Glitch', desc: 'catch the Secret Glitch Hamster', hidden: true },
  { id: 'fake_out', name: 'Fake Out', desc: 'fell for a fake wild rodent spawn', hidden: true },
];

const WORK_LINES = [
  'swept the burrow floors',
  'stacked cheese wheels for a shift',
  'ran crates across the lab',
  'held the back door watch',
  'sorted the crumb storage',
  'cleared the sewer intake',
];

const UNSCRAMBLE_WORDS = [
  'CHEDDAR','MOUSETRAP','PARMESAN','FLOORBOARD','WHISKERS','LABYRINTH','MOZZARELLA','CAPYBARA',
  'CHINCHILLA','HAMSTER','SQUIRREL','CHIPMUNK','DORMOUSE','BURROWING','CRUMBLING','PROVOLONE',
  'ROQUEFORT','CAMEMBERT','GORGONZOLA','CROISSANT','BLUEBERRY','STRAWBERRY','PINEAPPLE','WATERMELON',
  'CINNAMON','PANCAKES','CHOCOLATE','PISTACHIO','AVOCADO','BROCCOLI','MUSHROOM','SPAGHETTI',
  'DUMPLINGS','PEPPERONI','MARSHMALLOW','CARAMEL','HAZELNUT','RASPBERRY','TANGERINE','APRICOT',
  'ASTRONAUT','TELESCOPE','SATELLITE','NEBULA','ASTEROID','GALAXIES','GRAVITY','MOONLIGHT',
  'STARLIGHT','ECLIPSE','SUPERHERO','DETECTIVE','SORCERER','ALCHEMIST','KNIGHTHOOD','TREASURE',
  'COMPASSES','BACKPACK','CAMPFIRE','WATERFALL','MOUNTAIN','VOLCANO','HURRICANE','LIGHTNING',
  'RAINBOWS','SNOWFLAKE','BLIZZARD','GLACIERS','CANYONS','MEADOWS','RAINFOREST','SAVANNAH',
  'PENGUIN','DOLPHINS','OCTOPUS','PLATYPUS','FLAMINGO','HEDGEHOG','KANGAROO','ELEPHANT',
  'PANTHERS','CHEETAHS','BUTTERFLY','DRAGONFLY','FIREFLIES','TORTOISE','CHAMELEON','SCORPION',
  'KEYBOARD','MONITOR','HEADPHONES','BLUETOOTH','DATABASE','ALGORITHM','COMPILER','FIREWALL',
  'DOWNLOAD','PASSWORD','TERMINAL','GRAPHICS','JOYSTICK','SPEEDRUN','CHECKPOINT','INVENTORY',
  'STRATEGY','DUNGEONS','CRAFTING','POTIONS','ENCHANTED','CRITICAL','RESPAWN','VICTORIES',
  'SYMPHONY','MELODIES','ACOUSTIC','DRUMSTICK','SAXOPHONE','ACCORDION','XYLOPHONE','ORCHESTRA',
  'PAINTING','SKETCHBOOK','SCULPTURE','ORIGAMI','WATERCOLOR','PORTRAIT','CARNIVAL','FIREWORKS',
  'LANTERNS','FESTIVAL','UMBRELLA','SUITCASE','PASSPORT','RAILWAYS','SUBMARINE','AIRPLANE',
  'BICYCLES','SKATEBOARD','SCOOTERS','TRAMPOLINE','BASKETBALL','BADMINTON','VOLLEYBALL','MARATHON',
  'CHAMPION','TROPHIES','MEDALLION','SPOTLIGHT','CLOCKWORK','PENDULUM','HOURGLASS','CALENDAR',
  'DIAMONDS','EMERALDS','SAPPHIRE','AMETHYST','CRYSTALS','OBSIDIAN','PLATINUM','GOLDMINE',
  'WHISPERED','SHADOWED','SPARKLING','MIDNIGHT','TWILIGHT','DAYBREAK','HORIZONS','DAYDREAM',
  'NOTEBOOK','ENVELOPE','BOOKMARK','LIBRARY','CHAPTERS','RIDDLES','MYSTERIES','DISCOVERY',
  'ADVENTURE','EXPLORER','VOYAGER','NAVIGATOR','GUARDIAN','SENTINEL','PHANTOMS','ILLUSION',
];

const TRIVIA_LOCAL = [
  { id: 'loc1', q: 'Which planet is known as the Red Planet?', a: 'Mars', w: ['Venus', 'Jupiter', 'Saturn'] },
  { id: 'loc2', q: 'How many sides does a hexagon have?', a: '6', w: ['5', '7', '8'] },
  { id: 'loc3', q: 'What is the chemical symbol for gold?', a: 'Au', w: ['Ag', 'Gd', 'Go'] },
  { id: 'loc4', q: 'Which cheese is traditionally used on Margherita pizza?', a: 'Mozzarella', w: ['Cheddar', 'Gouda', 'Brie'] },
  { id: 'loc5', q: 'What is the largest ocean on Earth?', a: 'Pacific', w: ['Atlantic', 'Indian', 'Arctic'] },
  { id: 'loc6', q: 'How many legs does a spider have?', a: '8', w: ['6', '10', '12'] },
  { id: 'loc7', q: 'What gas do plants primarily absorb from the air?', a: 'CO2', w: ['Oxygen', 'Nitrogen', 'Helium'] },
  { id: 'loc8', q: 'Which continent is the Sahara Desert located on?', a: 'Africa', w: ['Asia', 'Australia', 'South America'] },
  { id: 'loc9', q: 'What is the hardest natural mineral on Earth?', a: 'Diamond', w: ['Quartz', 'Ruby', 'Topaz'] },
  { id: 'loc10', q: 'Which planet is famous for its prominent ring system?', a: 'Saturn', w: ['Mercury', 'Mars', 'Venus'] },
  { id: 'loc11', q: 'How many minutes are in three hours?', a: '180', w: ['120', '150', '210'] },
  { id: 'loc12', q: 'What is the capital city of Japan?', a: 'Tokyo', w: ['Kyoto', 'Osaka', 'Seoul'] },
  { id: 'loc13', q: 'Which animal is the largest living rodent on Earth?', a: 'Capybara', w: ['Beaver', 'Porcupine', 'Marmot'] },
  { id: 'loc14', q: 'How many colors appear in a classic rainbow?', a: '7', w: ['5', '6', '8'] },
  { id: 'loc15', q: 'What is the boiling point of water at sea level in Celsius?', a: '100', w: ['90', '110', '212'] },
  { id: 'loc16', q: 'Which country is home to the Great Barrier Reef?', a: 'Australia', w: ['Brazil', 'Indonesia', 'Mexico'] },
  { id: 'loc17', q: 'Which instrument has 88 standard keys?', a: 'Piano', w: ['Violin', 'Harp', 'Flute'] },
  { id: 'loc18', q: 'What is the chemical symbol for water?', a: 'H2O', w: ['HO2', 'CO2', 'O2H'] },
  { id: 'loc19', q: 'Which metal is liquid at room temperature?', a: 'Mercury', w: ['Silver', 'Copper', 'Zinc'] },
  { id: 'loc20', q: 'How many bones are in the adult human body?', a: '206', w: ['186', '226', '250'] },
  { id: 'loc21', q: 'What is the smallest prime number?', a: '2', w: ['1', '3', '0'] },
  { id: 'loc22', q: 'Which planet is closest to the Sun?', a: 'Mercury', w: ['Venus', 'Mars', 'Earth'] },
  { id: 'loc23', q: 'What is the capital city of France?', a: 'Paris', w: ['Lyon', 'Madrid', 'Brussels'] },
  { id: 'loc24', q: 'Which organ pumps blood through the human body?', a: 'Heart', w: ['Lungs', 'Liver', 'Kidney'] },
  { id: 'loc25', q: 'How many days are in a leap year?', a: '366', w: ['365', '364', '367'] },
  { id: 'loc26', q: 'Which fruit is traditionally used to make guacamole?', a: 'Avocado', w: ['Mango', 'Lime', 'Tomato'] },
  { id: 'loc27', q: 'What is the tallest mountain above sea level?', a: 'Mount Everest', w: ['K2', 'Kilimanjaro', 'Mont Blanc'] },
  { id: 'loc28', q: 'How many players are on a standard soccer team on the field?', a: '11', w: ['9', '10', '12'] },
  { id: 'loc29', q: 'Which language is primarily spoken in Brazil?', a: 'Portuguese', w: ['Spanish', 'French', 'Italian'] },
  { id: 'loc30', q: 'What is the main gas in Earth atmosphere?', a: 'Nitrogen', w: ['Oxygen', 'Argon', 'Carbon Dioxide'] },
  { id: 'loc31', q: 'Which ocean lies between Europe and North America?', a: 'Atlantic', w: ['Pacific', 'Indian', 'Arctic'] },
  { id: 'loc32', q: 'How many degrees are in a right angle?', a: '90', w: ['45', '180', '60'] },
  { id: 'loc33', q: 'Which chess piece can only move diagonally?', a: 'Bishop', w: ['Rook', 'Knight', 'Pawn'] },
  { id: 'loc34', q: 'What is the fastest land animal?', a: 'Cheetah', w: ['Lion', 'Gazelle', 'Greyhound'] },
  { id: 'loc35', q: 'Which planet is the largest in our Solar System?', a: 'Jupiter', w: ['Saturn', 'Neptune', 'Uranus'] },
  { id: 'loc36', q: 'What currency is used in Japan?', a: 'Yen', w: ['Won', 'Yuan', 'Baht'] },
  { id: 'loc37', q: 'How many strings does a standard guitar have?', a: '6', w: ['4', '5', '8'] },
  { id: 'loc38', q: 'Which scientist formulated the three laws of motion?', a: 'Isaac Newton', w: ['Albert Einstein', 'Galileo', 'Nikola Tesla'] },
  { id: 'loc39', q: 'What is the capital city of Italy?', a: 'Rome', w: ['Milan', 'Venice', 'Naples'] },
  { id: 'loc40', q: 'Which vitamin is mainly produced when sunlight hits skin?', a: 'Vitamin D', w: ['Vitamin C', 'Vitamin A', 'Vitamin K'] },
  { id: 'loc41', q: 'How many squares are on a standard chessboard?', a: '64', w: ['48', '56', '72'] },
  { id: 'loc42', q: 'Which element has the chemical symbol Fe?', a: 'Iron', w: ['Fluorine', 'Gold', 'Lead'] },
  { id: 'loc43', q: 'What is the longest river in South America?', a: 'Amazon', w: ['Nile', 'Mississippi', 'Danube'] },
  { id: 'loc44', q: 'Which part of a plant carries out most photosynthesis?', a: 'Leaf', w: ['Root', 'Stem', 'Bark'] },
  { id: 'loc45', q: 'How many bits make one byte?', a: '8', w: ['4', '16', '32'] },
];

const QUEST_POOL = [
  { id: 'fast_catch', label: 'Catch a wild rodent in under 10s', target: 1, xp: 200 },
  { id: 'catch_3', label: 'Catch 3 wild rodents', target: 3, xp: 220 },
  { id: 'solve_quiz', label: 'Solve a /earn quiz (Trivia, Math, or Unscramble)', target: 1, xp: 150 },
  { id: 'open_pack', label: 'Open a Burrow Crate or Scratch Pack', target: 1, xp: 150 },
  { id: 'casino_win', label: 'Win a /shady casino game', target: 1, xp: 160 },
  { id: 'expedition', label: 'Complete a /squad expedition', target: 1, xp: 160 },
];

function ensureUserQuests(stats) {
  const cur = Array.isArray(stats?.quests) ? stats.quests.filter((q) => q && q.id && q.target) : [];
  const have = new Set(cur.map((q) => q.id));
  while (cur.length < 3) {
    const avail = QUEST_POOL.filter((q) => !have.has(q.id));
    if (!avail.length) break;
    const picked = pick(avail);
    cur.push({ id: picked.id, label: picked.label, progress: 0, target: picked.target, xp: picked.xp });
    have.add(picked.id);
  }
  return cur;
}

function calcRodentPower(species, ownedCount = 1) {
  const base = Number(species?.power || 10);
  const dupes = Math.max(0, Number(ownedCount || 1) - 1);
  return Math.round(base * (1 + Math.min(0.30, dupes * 0.05)));
}

function scrambleWord(word) {
  const arr = word.split('');
  for (let tries = 0; tries < 10; tries++) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    const res = arr.join('');
    if (res !== word) return res;
  }
  return word.slice(1) + word[0];
}

function generateUnscrambleQuiz(seenList = []) {
  const seenSet = new Set(seenList || []);
  let avail = UNSCRAMBLE_WORDS.filter((w) => !seenSet.has(w));
  let resetSeen = false;
  if (!avail.length) { avail = UNSCRAMBLE_WORDS; resetSeen = true; }
  const answer = pick(avail);
  const jumbled = scrambleWord(answer);
  // Pick 3 realistic decoy words of similar length
  const similar = UNSCRAMBLE_WORDS.filter((w) => w !== answer && Math.abs(w.length - answer.length) <= 1)
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);
  while (similar.length < 3) {
    const w = pick(UNSCRAMBLE_WORDS);
    if (w !== answer && !similar.includes(w)) similar.push(w);
  }
  const choices = [answer, ...similar].sort(() => Math.random() - 0.5);
  const nextSeen = resetSeen ? [answer] : [...seenList, answer].slice(-160);
  return {
    q: jumbled,
    sub: `${answer.length} letters`,
    answer,
    choices,
    nextSeen,
  };
}

function generateMathQuiz() {
  const mode = rand(0, 5);
  let q = '', ans = 0, distractors = [];
  if (mode === 0) {
    const a = rand(11, 39), b = rand(3, 9), c = rand(2, 7);
    ans = a + b * c; q = `${a} + ${b} x ${c} = ?`;
    distractors = [(a + b) * c, ans + rand(2, 6), Math.max(1, ans - rand(2, 6))];
  } else if (mode === 1) {
    const a = rand(28, 85), b = rand(14, 49), c = rand(9, 32);
    ans = a + b - c; q = `${a} + ${b} - ${c} = ?`;
    distractors = [ans + 10, Math.max(1, ans - 10), ans + rand(2, 5)];
  } else if (mode === 2) {
    const pct = pick([10, 20, 25, 50]);
    const mult = pct === 25 ? 4 : pct === 20 ? 5 : pct === 10 ? 10 : 2;
    const base = rand(4, 18) * mult;
    ans = Math.round((pct / 100) * base); q = `${pct}% of ${base} = ?`;
    distractors = [ans + rand(2, 7), Math.max(1, ans - rand(2, 6)), ans * 2];
  } else if (mode === 3) {
    const a = rand(2, 7), x = rand(3, 12), b = rand(4, 19);
    const rhs = a * x + b; ans = x; q = `${a}x + ${b} = ${rhs}   (x = ?)`;
    distractors = [x + 1, Math.max(1, x - 1), x + 2];
  } else if (mode === 4) {
    const n = rand(4, 12), k = rand(5, 25);
    ans = n * n + k; q = `${n}^2 + ${k} = ?`;
    distractors = [n * 2 + k, ans + rand(3, 9), Math.max(1, ans - rand(3, 8))];
  } else {
    const b = rand(3, 9), qv = rand(4, 14), c = rand(5, 22);
    const a = b * qv; ans = qv + c; q = `${a} / ${b} + ${c} = ?`;
    distractors = [ans + rand(2, 6), Math.max(1, ans - rand(2, 5)), qv + c + b];
  }
  const set = new Set([String(ans)]);
  for (const d of distractors) { if (d > 0 && set.size < 4) set.add(String(d)); }
  let bump = 1;
  while (set.size < 4) set.add(String(ans + (bump++) * 3));
  return { q, sub: 'Mental math - no calculator!', answer: String(ans), choices: [...set].sort(() => Math.random() - 0.5) };
}

async function fetchLiveTrivia(seenList = []) {
  const seenSet = new Set(seenList || []);
  // 1. Try The Trivia API v2 (14,796+ questions, free, no API key!)
  try {
    const r = await fetch('https://the-trivia-api.com/v2/questions?limit=15&difficulties=easy,medium', {
      headers: { 'User-Agent': 'EutychusJrDiscordBot/4.0' },
      signal: AbortSignal.timeout(2400),
    });
    if (r.ok) {
      const list = await r.json();
      const usable = (Array.isArray(list) ? list : []).filter((item) => {
        const qTxt = item?.question?.text || '';
        const ans = item?.correctAnswer || '';
        const inc = Array.isArray(item?.incorrectAnswers) ? item.incorrectAnswers : [];
        if (!qTxt || qTxt.length > 125 || !ans || ans.length > 36 || inc.length < 3) return false;
        if (inc.some((x) => !x || x.length > 36)) return false;
        return !seenSet.has(String(item.id));
      });
      if (usable.length) {
        const item = pick(usable);
        const choices = [item.correctAnswer, ...item.incorrectAnswers.slice(0, 3)].sort(() => Math.random() - 0.5);
        return {
          id: String(item.id),
          q: item.question.text,
          sub: String(item.category || 'general').replace(/_/g, ' ').toUpperCase(),
          answer: item.correctAnswer,
          choices,
        };
      }
    }
  } catch {}

  // 2. Backup: Open Trivia DB (5,000+ questions, url3986 encoded, free, no key!)
  try {
    const r = await fetch('https://opentdb.com/api.php?amount=10&type=multiple&encode=url3986', {
      signal: AbortSignal.timeout(2400),
    });
    if (r.ok) {
      const j = await r.json();
      const usable = (j?.results || []).map((item) => {
        const q = decodeURIComponent(item.question || '');
        const a = decodeURIComponent(item.correct_answer || '');
        const w = (item.incorrect_answers || []).map((x) => decodeURIComponent(x || ''));
        const id = `otdb_${hash32(q).toFixed(6)}`;
        return { id, q, a, w, cat: decodeURIComponent(item.category || 'Trivia') };
      }).filter((x) => x.q && x.q.length <= 125 && x.a && x.a.length <= 36 && x.w.length === 3 && x.w.every((y) => y.length <= 36) && !seenSet.has(x.id));
      if (usable.length) {
        const item = pick(usable);
        return { id: item.id, q: item.q, sub: item.cat.slice(0, 34).toUpperCase(), answer: item.a, choices: [item.a, ...item.w].sort(() => Math.random() - 0.5) };
      }
    }
  } catch {}

  // 3. Local 45-question fallback (skipping seen)
  let pool = TRIVIA_LOCAL.filter((x) => !seenSet.has(x.id));
  if (!pool.length) pool = TRIVIA_LOCAL;
  const item = pick(pool);
  return { id: item.id, q: item.q, sub: 'GENERAL KNOWLEDGE', answer: item.a, choices: [item.a, ...item.w].sort(() => Math.random() - 0.5) };
}

const KITCHEN_STEPS = [
  { key: 'base', prompt: 'step 1/3: pick base', opts: ['Fresh', 'Aged', 'Creamy'] },
  { key: 'heat', prompt: 'step 2/3: pick finish', opts: ['Raw', 'Toasted', 'Smoked'] },
  { key: 'top', prompt: 'step 3/3: pick topping', opts: ['Plain', 'Herbs', 'Honey'] },
];

const DIG_REWARDS = [0, 70, 150, 240, 350, 480, 640, 850];
const BAD_WIKI_RE = /dead|death|roadkill|corpse|carcass|killed|trap|snake|surgery|anatomy|feces|faeces|poop|droppings|scat|dung|urine|dirty|filth|sex|pinky|skull|skeleton|diagram|plague|fetus|nude|hairless|specimen|museum|drawing|cartoon|silhouette|crotte|constrict|map|range|distribution|person|woman|man|girl|boy|child|people|holding|held|hand|hands|finger|palm|shoulder|selfie|owner|portrait|logo|icon|flag|coat_of_arms|stamp|coin|painting|engraving|illustration|sketch|statue|plush|toy|taxidermy|dissect|mummy|cage/i;

// ===== 17 SLASH COMMANDS =====
const COMMANDS = [
  {
    name: 'chips',
    description: 'open your cheese chips wallet card or the live cheese market graph',
    options: [
      {
        name: 'view',
        description: 'which card to open',
        type: 3,
        required: false,
        choices: [
          { name: 'wallet card', value: 'wallet' },
          { name: 'live market graph', value: 'market' },
        ],
      },
      { name: 'member', description: 'view someone else wallet card', type: 6, required: false },
    ],
  },
  {
    name: 'rankings',
    description: 'view the Burrow Rankings (richest, most rodents, fastest catch, top squads)',
    options: [
      {
        name: 'tab',
        description: 'which ranking board to open',
        type: 3,
        required: false,
        choices: [
          { name: 'richest (cheese chips)', value: 'chips' },
          { name: 'most rodents caught', value: 'rodents' },
          { name: 'fastest catch reflex', value: 'fastest' },
          { name: 'strongest squads', value: 'squads' },
        ],
      },
      { name: 'member', description: 'check a member exact rank on the board', type: 6, required: false },
    ],
  },
  {
    name: 'wrapped',
    description: 'open your personal Burrow Wrapped recap with percentiles and Rat Pass chart',
  },
  {
    name: 'fake',
    description: 'drop a fake wild rodent spawn to troll the channel (10m cooldown)',
    options: [
      { name: 'species', description: 'optional species name or id to fake', type: 3, required: false },
    ],
  },
  {
    name: 'luck',
    description: 'cheer a friend (+1 Lucky Charm) or playfully jinx someone (4h cooldown)',
    options: [
      {
        name: 'action',
        description: 'cheer or jinx',
        type: 3,
        required: true,
        choices: [
          { name: 'cheer (give +1 Lucky Charm)', value: 'cheer' },
          { name: 'jinx (playful cheese roast)', value: 'jinx' },
        ],
      },
      { name: 'member', description: 'who to target', type: 6, required: true },
    ],
  },
  {
    name: 'inventory',
    description: 'open your full profile hub (zoo, rat pass, achievements, stats, items)',
    options: [{
      name: 'tab',
      description: 'which tab to start on',
      type: 3,
      required: false,
      choices: [
        { name: 'rodent zoo', value: 'zoo' },
        { name: 'items and crates', value: 'items' },
        { name: 'rat pass', value: 'pass' },
        { name: 'achievements', value: 'ach' },
        { name: 'stats', value: 'stats' },
      ],
    }],
  },
  {
    name: 'zoo',
    description: 'view caught rodents, speeds, profile value, and sell duplicates',
    options: [{ name: 'member', description: 'inspect someone else zoo', type: 6, required: false }],
  },
  {
    name: 'pass',
    description: 'check your Rat Pass XP, level, and claim free cheese chip and crate rewards',
  },
  {
    name: 'stats',
    description: 'check your catch times, casino record, crates opened, and career numbers',
    options: [{ name: 'member', description: 'view someone else stats', type: 6, required: false }],
  },
  {
    name: 'catalogue',
    description: 'view all rodent spawn odds, cheese chip values, and live server counts',
  },
  {
    name: 'last',
    description: 'check if a wild rodent is waiting right now and who caught the last one',
  },
  {
    name: 'submit',
    description: 'submit a funny or spot-on rodent photo for a species (earn +500 cheese chips if approved!)',
    options: [
      { name: 'species', description: 'species name or id (e.g. cardboard_rat, The Rat King, wizard_rat)', type: 3, required: true },
      { name: 'photo', description: 'upload a rodent photo from your device', type: 11, required: false },
      { name: 'url', description: 'or paste a direct image URL (https://...)', type: 3, required: false },
      { name: 'note', description: 'short note for staff (optional)', type: 3, required: false },
    ],
  },
  {
    name: 'spawn',
    description: 'admin: drop a wild rodent right now and pick rarity or species',
    default_member_permissions: '8',
    options: [
      {
        name: 'tier',
        description: 'optional rarity tier to spawn',
        type: 3,
        required: false,
        choices: [
          { name: 'common', value: 'common' },
          { name: 'uncommon', value: 'uncommon' },
          { name: 'rare', value: 'rare' },
          { name: 'epic', value: 'epic' },
          { name: 'mythic', value: 'mythic' },
          { name: 'legendary', value: 'legendary' },
          { name: 'secret', value: 'secret' },
        ],
      },
      { name: 'species', description: 'optional exact species id (e.g. capy_lord, rat_king)', type: 3, required: false },
    ],
  },
  {
    name: 'help',
    description: 'full guide to every command, game, crate, stock, and rodent feature',
  },
  {
    name: 'shop',
    description: 'browse the cheese chip store (gear, bait, silly, black market)',
    options: [{
      name: 'category',
      description: 'jump straight to a shelf',
      type: 3,
      required: false,
      choices: [
        { name: 'gear and upgrades', value: 'gear' },
        { name: 'bait, packs, and crates', value: 'rodent' },
        { name: 'silly and chaos', value: 'silly' },
        { name: 'black market', value: 'blackmarket' },
      ],
    }],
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
          { name: 'view squad and power', value: 'view' },
          { name: 'equip rodent to slot (1-3)', value: 'equip' },
          { name: 'auto-equip strongest 3', value: 'auto' },
          { name: 'send on expedition (4h)', value: 'expedition' },
          { name: 'battle another member (2h cd)', value: 'battle' },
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
        { name: 'cheese kitchen memory rush (3h, 15s)', value: 'kitchen' },
        { name: 'unscramble word (4h shared, 12s)', value: 'unscramble' },
        { name: 'quick math (4h shared, 10s)', value: 'math' },
        { name: 'trivia (4h shared, 8s)', value: 'trivia' },
      ],
    }],
  },
  {
    name: 'shady',
    description: 'dark-side jobs, roulette, 1v1 mousetrap duel, blackjack, cups, safecrack, casino',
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
          { name: '1v1 mousetrap duel (target + bet)', value: 'duel' },
          { name: 'roulette wheel (2h shared)', value: 'roulette' },
          { name: 'blackjack 21 (2h shared)', value: 'blackjack' },
          { name: '3-cup shell game (2h shared)', value: 'cups' },
          { name: 'safecrack code puzzle (2h shared)', value: 'safecrack' },
          { name: 'coinflip (2h shared)', value: 'coinflip' },
          { name: 'dice table (2h shared)', value: 'dice' },
          { name: 'slots (2h shared)', value: 'slots' },
          { name: 'mousetrap crash (2h shared)', value: 'mousetrap' },
        ],
      },
      { name: 'target', description: 'who you are robbing or dueling', type: 6, required: false },
      { name: 'bet', description: 'cheese chips to bet (20 to 2500)', type: 4, required: false, min_value: 20, max_value: 2500 },
      {
        name: 'pick',
        description: 'pick for roulette, coinflip, dice, or mousetrap',
        type: 3,
        required: false,
        choices: [
          { name: 'roulette: red (2x)', value: 'red' },
          { name: 'roulette: black (2x)', value: 'black' },
          { name: 'roulette: green 0 (14x)', value: 'green' },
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
    name: 'bounty',
    description: 'check wanted list or post a cheese chip bounty',
    options: [
      { name: 'target', description: 'leave empty to view wanted board', type: 6, required: false },
      { name: 'amount', description: 'cheese chips to post (min 100)', type: 4, required: false, min_value: 100, max_value: 10000 },
    ],
  },
  {
    name: 'market',
    description: 'live cheese stock chart, buy or sell shares',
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
    description: 'stash cheese chips or pull them back out',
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
    description: 'send cheese chips to someone (5% tax)',
    options: [
      { name: 'member', description: 'recipient', type: 6, required: true },
      { name: 'amount', description: 'cheese chips to send (min 10)', type: 4, required: true, min_value: 10 },
    ],
  },
  {
    name: 'admin',
    description: 'admin tools (bypass cooldowns, force spawn, clear stuck spawn, wipe, cheese chips)',
    default_member_permissions: '8',
    options: [
      {
        name: 'action',
        description: 'admin action',
        type: 3,
        required: true,
        choices: [
          { name: 'toggle cooldown bypass for member', value: 'bypass' },
          { name: 'force spawn rodent', value: 'forcespawn' },
          { name: 'clear stuck waiting spawn', value: 'clearspawn' },
          { name: 'set rodent catch channel (current)', value: 'setcatch' },
          { name: 'give cheese chips', value: 'give' },
          { name: 'take cheese chips', value: 'take' },
          { name: 'set exact wallet', value: 'set' },
          { name: 'reset user cooldowns', value: 'resetcd' },
          { name: 'wipe user economy', value: 'wipe' },
          { name: 'toggle game on/off', value: 'togglegame' },
          { name: 'toggle maintenance mode', value: 'maintenance' },
          { name: 'market shock (pump/crash)', value: 'marketshock' },
        ],
      },
      { name: 'member', description: 'target member', type: 6, required: false },
      { name: 'amount', description: 'cheese chips or shock % (-50 to 80)', type: 4, required: false },
      { name: 'value', description: 'tier/species id, game name, or stock id', type: 3, required: false },
    ],
  },
];

const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const num = (n) => Number(n || 0).toLocaleString();
const chips = (n) => `${num(n)} cheese chips`;
const shortId = () => randomBytes(4).toString('hex');

function fmtMs(ms) {
  if (ms === null || ms === undefined) return '-';
  if (ms < 60000) return `${(ms / 1000).toFixed(2)}s`;
  const s = Math.floor(ms / 1000), m = Math.floor(s / 60);
  return m < 60 ? `${m}m ${s % 60}s` : `${(m / 60).toFixed(1)}h`;
}

function timeAgo(iso) {
  if (!iso) return 'never';
  const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (sec < 60) return `${sec}s ago`;
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return hrs < 24 ? `${hrs}h ${mins % 60}m ago` : `${Math.floor(hrs / 24)}d ago`;
}

function progressBar(cur, max, len = 10) {
  const filled = Math.max(0, Math.min(len, Math.round((cur / Math.max(1, max)) * len)));
  return '🟨'.repeat(filled) + '⬛'.repeat(len - filled);
}

function isAdminMember(ix) {
  try {
    const perms = BigInt(ix.member?.permissions || '0');
    if ((perms & 8n) !== 0n) return true;
    if (ADMIN_ROLE_IDS.length && Array.isArray(ix.member?.roles) && ix.member.roles.some((r) => ADMIN_ROLE_IDS.includes(r))) return true;
  } catch {}
  return false;
}

function hash32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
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
  const p = new URLSearchParams({ ...paramsObj, _ts: String(Date.now()) });
  return `${origin}/api/chips?${p.toString()}`;
}

// ===== APPLICATION EMOJIS CACHE (Auto-uses synced Mike's Fanclub emojis, falls back gracefully!) =====
const _cache = new Map();
const cacheGet = (k) => { const h = _cache.get(k); return h && h.exp > Date.now() ? h.v : null; };
const cacheSet = (k, v, ttlMs) => { _cache.set(k, { v, exp: Date.now() + ttlMs }); return v; };

async function getAppEmojis() { return await getMeta('app_emojis', {}, 300000); }

function emTxt(map, name, fallback = '') {
  const e = map && map[name];
  if (!e) return fallback;
  return `<${e.animated ? 'a' : ''}:${e.name}:${e.id}>`;
}

function emBtn(map, name) {
  const e = map && map[name];
  return e ? { id: e.id, name: e.name, animated: e.animated } : undefined;
}

// ===== COMPONENTS V2 BUILDERS (No embed box, no left stripe on regular cards!) =====
function makeAchPopupContainers(origin, uid, uname, unlockedList, passInfo) {
  const extras = [];
  for (const item of (unlockedList || []).slice(0, 1)) {
    const desc = item.reveals ? `${item.desc} | Next secret: ${item.reveals}` : item.desc;
    extras.push({
      type: 12,
      items: [{
        media: {
          url: animUrl(origin, { anim: 'achcard', n: item.name, d: desc, u: uname || 'member', sec: item.hidden ? '1' : '0' }),
        },
      }],
    });
  }
  // Only show the Rat Pass banner card on actual LEVEL UP (check /pass anytime for XP bar)
  if (passInfo && passInfo.leveledUp) {
    extras.push({
      type: 12,
      items: [{
        media: {
          url: animUrl(origin, {
            anim: 'passcard',
            lvl: String(passInfo.level),
            xp: String(passInfo.inLvl),
            max: String(passInfo.need),
            add: String(passInfo.gained),
            r: passInfo.reason,
            up: passInfo.leveledUp ? '1' : '0',
          }),
        },
      }],
    });
  }
  return extras;
}

function sanitizeV2Components(list) {
  const seen = new Set();
  const walk = (arr) => (arr || []).filter(Boolean).map((c) => {
    const out = { ...c };
    if (typeof out.custom_id === 'string') {
      let cid = out.custom_id.slice(0, 94);
      let n = 1;
      while (seen.has(cid)) { cid = `${out.custom_id.slice(0, 90)}:u${n++}`; }
      seen.add(cid);
      out.custom_id = cid;
    }
    if (typeof out.label === 'string' && out.label.length > 80) out.label = out.label.slice(0, 80);
    if (Array.isArray(out.components)) out.components = walk(out.components);
    return out;
  });
  return walk(list);
}

function buildV2Data({ text, title, image, components = [], extras = [], ephemeral = false }) {
  const v2 = [];
  if (image) v2.push({ type: 12, items: [{ media: { url: image } }] });
  const body = title ? (text ? `### ${title}\n${text}` : `### ${title}`) : (text || '');
  if (body) v2.push({ type: 10, content: body.slice(0, 3600) });
  for (const row of components) if (row) v2.push(row);
  for (const ex of extras) if (ex) v2.push(ex);
  if (!v2.length) v2.push({ type: 10, content: 'ok' });
  return { flags: V2_FLAG | (ephemeral ? 64 : 0), components: sanitizeV2Components(v2) };
}

function reply(text, opts = {}) {
  return { type: 4, data: buildV2Data({ text, ...opts }) };
}

function updateMsg(text, opts = {}) {
  return { type: 7, data: buildV2Data({ text, ...opts }) };
}

function buildCardMessage(origin, view, targetId, targetName, avatarHash) {
  const safeView = view === 'market' ? 'market' : 'wallet';
  const params = new URLSearchParams({ view: safeView, uid: targetId, _ts: String(Date.now()) });
  if (targetName) params.set('name', targetName);
  if (avatarHash && avatarHash !== '0') {
    params.set('avatar', `https://cdn.discordapp.com/avatars/${targetId}/${avatarHash}.png?size=128`);
  }
  const avTag = avatarHash && avatarHash.length <= 40 ? avatarHash : '0';
  const tabs = [
    { id: 'wallet', label: 'Wallet' },
    { id: 'market', label: 'Market' },
  ];
  return buildV2Data({
    image: `${origin}/api/chips?${params.toString()}`,
    components: [{
      type: 1,
      components: tabs.map((t) => ({ type: 2, style: t.id === safeView ? 1 : 2, label: t.label, custom_id: `cv:${t.id}:${targetId}:${avTag}` })),
    }],
  });
}

async function buildRankingsPayload(origin, tab, targetId) {
  await healDirtyNames();
  const safeTab = ['chips', 'rodents', 'fastest', 'squads'].includes(tab) ? tab : 'chips';
  const imgUrl = animUrl(origin, { view: 'rankings', tab: safeTab, uid: targetId || '' });

  let extraLine = '';
  if (safeTab === 'rodents') {
    const [allSp, allOwn] = await Promise.all([
      getSpeciesAll(),
      sb('user_rodents?select=user_id,species_id,count&limit=2000'),
    ]);
    const ownersBySp = {};
    for (const r of (allOwn || [])) {
      if (!ownersBySp[r.species_id]) ownersBySp[r.species_id] = new Set();
      ownersBySp[r.species_id].add(r.user_id);
    }
    const rarest = [...(allSp || [])]
      .filter((s) => ownersBySp[s.id] && ownersBySp[s.id].size > 0)
      .sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier) || b.sell_value - a.sell_value)[0];
    if (rarest) {
      const mentions = [...ownersBySp[rarest.id]].slice(0, 4).map((id) => `<@${id}>`).join(', ');
      extraLine = `Rarest rodent owned: **${rarest.name}** (${rarest.tier.toUpperCase()}) - ${mentions}`;
    }
  }

  const tabs = [
    { id: 'chips', label: 'Richest' },
    { id: 'rodents', label: 'Rodents' },
    { id: 'fastest', label: 'Fastest' },
    { id: 'squads', label: 'Squads' },
  ];

  return buildV2Data({
    image: imgUrl,
    text: extraLine || 'Switch categories below or open the Catalogue.',
    components: [{
      type: 1,
      components: [
        ...tabs.map((t) => ({ type: 2, style: t.id === safeTab ? 1 : 2, label: t.label, custom_id: `rk:${t.id}:${targetId || '0'}` })),
        { type: 2, style: 2, label: 'Catalogue', custom_id: `rkcat:${targetId || '0'}` },
      ],
    }],
  });
}

async function buildWrappedPayload(origin, uid, uname, page = 0) {
  const safePage = Math.max(0, Math.min(3, Number(page || 0)));
  const [user, allUsers, myRodents, allRodents, allSpecies] = await Promise.all([
    getUser(uid, uname),
    sb('economy_users?select=user_id,total_catches,pass_xp,stats&limit=200'),
    sb(`user_rodents?user_id=eq.${encodeURIComponent(uid)}&select=*`),
    sb('user_rodents?select=user_id,species_id,count&limit=2500'),
    getSpeciesAll(),
  ]);

  const stats = user.stats && typeof user.stats === 'object' ? user.stats : {};
  const spMap = Object.fromEntries((allSpecies || []).map((s) => [s.id, s]));
  const totalUsers = Math.max(1, (allUsers || []).length);
  const topPct = (myVal, arr) => {
    const above = arr.filter((v) => v > myVal).length;
    return Math.max(1, Math.min(100, Math.round(((above + 1) / Math.max(1, arr.length)) * 100)));
  };

  const myOwnedSum = (myRodents || []).reduce((s, r) => s + Number(r.count || 0), 0);
  const ownedByU = {};
  for (const r of (allRodents || [])) ownedByU[r.user_id] = (ownedByU[r.user_id] || 0) + Number(r.count || 0);
  const allOwnedCounts = (allUsers || []).map((u) => ownedByU[u.user_id] || 0);
  const allCatches = (allUsers || []).map((u) => Number(u.total_catches || 0));
  const allPacks = (allUsers || []).map((u) => Number(u.stats?.packs_opened || 0));
  const allFast = (allUsers || []).map((u) => Number(u.stats?.fast_catches || 0));

  const navBtns = [];
  if (safePage > 0) navBtns.push({ type: 2, style: 2, label: 'Back', custom_id: `wr:${uid}:${safePage - 1}` });
  if (safePage < 3) navBtns.push({ type: 2, style: 1, label: 'Continue', custom_id: `wr:${uid}:${safePage + 1}` });
  const navRow = navBtns.length ? [{ type: 1, components: navBtns }] : [];

  if (safePage === 0) {
    const myCatches = Number(user.total_catches || 0);
    const myPacks = Number(stats.packs_opened || 0);
    const myFast = Number(stats.fast_catches || 0);
    const body = [
      'Here is what you got up to in the Burrow:',
      '',
      `**${num(myOwnedSum)}** rodents in your zoo *(top ${topPct(myOwnedSum, allOwnedCounts)}%)*`,
      `**${num(myCatches)}** wild catches done *(top ${topPct(myCatches, allCatches)}%)*`,
      `**${num(myPacks)}** crates & packs opened *(top ${topPct(myPacks, allPacks)}%)*`,
      `**${num(myFast)}** sub-2s lightning catches *(top ${topPct(myFast, allFast)}%)*`,
      '',
      `Page 1 / 4  |  Server members ranked: ${totalUsers}`,
    ].join('\n');
    return buildV2Data({ title: `${uname}'s Burrow Wrapped`, text: body, components: navRow, ephemeral: true });
  }

  if (safePage === 1) {
    const pState = computePassState(user.pass_xp || 0);
    const monthly = stats.monthly_xp && typeof stats.monthly_xp === 'object' ? stats.monthly_xp : {};
    const curYr = new Date(Date.now() + 5.5 * 3600e3).getUTCFullYear();
    const curMo = new Date(Date.now() + 5.5 * 3600e3).getUTCMonth();
    const arr = Array.from({ length: 12 }, (_, m) => Number(monthly[`${curYr}-${String(m + 1).padStart(2, '0')}`] || 0));
    if (arr.every((v) => v === 0) && Number(user.pass_xp || 0) > 0) arr[curMo] = Number(user.pass_xp || 0);
    const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    let bestIdx = curMo, bestVal = -1;
    arr.forEach((v, i) => { if (v > bestVal) { bestVal = v; bestIdx = i; } });
    const img = animUrl(origin, { anim: 'wrappedxp', m: arr.join(','), tot: String(user.pass_xp || 0), lvl: String(pState.level), best: monthNames[bestIdx] });
    const body = [
      `**${num(user.pass_xp || 0)} XP** earned total`,
      `**${pState.level} levels** completed (title: **@${pState.title}**)`,
      `**${monthNames[bestIdx]}** was your biggest month (${num(bestVal)} XP)`,
      '',
      'Page 2 / 4',
    ].join('\n');
    return buildV2Data({ title: 'The Rat Pass', image: img, text: body, components: navRow, ephemeral: true });
  }

  if (safePage === 2) {
    const sorted = [...(myRodents || [])].sort((a, b) => Number(b.count || 0) - Number(a.count || 0));
    const fav = sorted[0];
    if (!fav) {
      return buildV2Data({ title: 'Your Fav Rodent', text: 'You have not caught a rodent yet - grab one in the catch channel first!\n\nPage 3 / 4', components: navRow, ephemeral: true });
    }
    const sp = spMap[fav.species_id] || { name: fav.species_id, tier: 'common' };
    const peerCounts = (allRodents || []).filter((r) => r.species_id === fav.species_id).map((r) => Number(r.count || 0));
    const pct = topPct(Number(fav.count || 0), peerCounts.length ? peerCounts : [Number(fav.count || 0)]);
    const body = [
      `## ${sp.name} (${String(sp.tier || 'common').toUpperCase()})`,
      `You caught **${num(fav.count)}** of them!`,
      `You are in the **top ${pct}%** of **${sp.name}** collectors in this server.`,
      '',
      'Page 3 / 4',
    ].join('\n');
    return buildV2Data({ title: 'Your Fav Rodent', image: fav.last_image_url || undefined, text: body, components: navRow, ephemeral: true });
  }

  const gifts = Number(stats.gifts_sent || 0);
  const upgrades = Number(stats.pack_upgrades || 0);
  const rains = Number(stats.rains_started || 0);
  const quizzes = Number(stats.quiz_wins || 0);
  const cheers = Number(stats.cheers_sent || 0);
  const body = [
    'Throwing a few more numbers at you:',
    '',
    `**${num(gifts)}** rodents gifted *(top ${topPct(gifts, (allUsers || []).map((u) => Number(u.stats?.gifts_sent || 0)))}%)*`,
    `**${num(upgrades)}** crate upgrades rolled *(top ${topPct(upgrades, (allUsers || []).map((u) => Number(u.stats?.pack_upgrades || 0)))}%)*`,
    `**${num(rains)}** lures & rains dropped *(top ${topPct(rains, (allUsers || []).map((u) => Number(u.stats?.rains_started || 0)))}%)*`,
    `**${num(quizzes)}** speed quizzes beat | **${num(cheers)}** friends cheered`,
    '',
    'Page 4 / 4  |  Thanks for playing in the Burrow!',
  ].join('\n');
  return buildV2Data({ title: 'More Stats', text: body, components: navRow, ephemeral: true });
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
  const headers = { apikey: SB_KEY, 'Content-Type': 'application/json' };
  if (SB_KEY && !SB_KEY.startsWith('sb_')) headers.Authorization = `Bearer ${SB_KEY}`;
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

function todayKey() {
  // IST date (UTC+5:30)
  const d = new Date(Date.now() + 5.5 * 3600e3);
  return d.toISOString().slice(0, 10);
}

function addDailyEarnPatch(user, source, amount) {
  const amt = Math.max(0, Math.round(Number(amount || 0)));
  if (amt <= 0) return {};
  const day = todayKey();
  const log = user.daily_earn_log && typeof user.daily_earn_log === 'object' ? { ...user.daily_earn_log } : {};
  const cur = log[day] && typeof log[day] === 'object' ? { ...log[day] } : {};
  cur[source] = Number(cur[source] || 0) + amt;
  log[day] = cur;
  const keys = Object.keys(log).sort();
  while (keys.length > 7) delete log[keys.shift()];
  user.daily_earn_log = log;
  return { daily_earn_log: log };
}

const AESTHETIC_CHAR_MAP = {
  '\uAA96': 'a', '\uAA80': 'k', '\uAA84': 'c', '\uAA8A': 's', '\uAA94': 't',
  '\u1D00': 'A', '\u0299': 'B', '\u1D04': 'C', '\u1D05': 'D', '\u1D07': 'E',
  '\uA730': 'F', '\u0262': 'G', '\u029C': 'H', '\u026A': 'I', '\u1D0A': 'J',
  '\u1D0B': 'K', '\u029F': 'L', '\u1D0D': 'M', '\u0274': 'N', '\u1D0F': 'O',
  '\u1D18': 'P', '\u0280': 'R', '\uA731': 'S', '\u1D1B': 'T', '\u1D1C': 'U',
  '\u1D20': 'V', '\u1D21': 'W', '\u028F': 'Y', '\u1D22': 'Z',
  '\u0251': 'a', '\u0261': 'g', '\u0131': 'i', '\u028A': 'u', '\u0142': 'l',
  '\u00D8': 'O', '\u00F8': 'o', '\u2113': 'l', '\u2122': 'TM',
};
const INVISIBLE_CHAR_RE = /^[\u0000-\u001F\u007F-\u009F\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFE00-\uFE0F\uFEFF\uFFF0-\uFFFF]$/;

function isEmojiCodePoint(cp) {
  return (cp >= 0x1F000 && cp <= 0x1FAFF) || (cp >= 0x1F1E6 && cp <= 0x1F1FF);
}

function isCardSupportedChar(ch) {
  const cp = ch.codePointAt(0);
  if (INVISIBLE_CHAR_RE.test(ch) || (cp >= 0xE0100 && cp <= 0xE01EF)) return true;
  if ((cp >= 0x0020 && cp <= 0x02AF) || (cp >= 0x0370 && cp <= 0x04FF) || (cp >= 0x1D00 && cp <= 0x1DBF) || (cp >= 0x2000 && cp <= 0x27BF)) {
    return true;
  }
  if (AESTHETIC_CHAR_MAP[ch]) return true;
  const nfkd = ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  if (nfkd && /^[\x20-\x7E]+$/.test(nfkd)) return true;
  return false;
}

function isDisplayableName(raw) {
  const s = String(raw || '').trim();
  if (!s || s.toLowerCase() === 'member') return false;
  let visibleAlnum = 0;
  let nonEmojiVisible = 0;
  let supportedNonEmoji = 0;
  for (const ch of Array.from(s.normalize('NFC'))) {
    const cp = ch.codePointAt(0);
    if (INVISIBLE_CHAR_RE.test(ch) || (cp >= 0xE0100 && cp <= 0xE01EF) || /\s/.test(ch)) continue;
    // Allow decorative emojis alongside readable text (chips.mjs skips unrenderable emoji cleanly without boxes)
    if (isEmojiCodePoint(cp)) continue;
    nonEmojiVisible++;
    if (isCardSupportedChar(ch)) {
      supportedNonEmoji++;
      const mapped = AESTHETIC_CHAR_MAP[ch] || ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
      if (/[A-Za-z0-9\u00C0-\u024F\u0370-\u04FF]/.test(mapped)) visibleAlnum++;
    }
  }
  if (visibleAlnum === 0 || nonEmojiVisible === 0) return false;
  return (supportedNonEmoji / nonEmojiVisible) >= 0.5;
}

function clipName(raw, max = 32) {
  return Array.from(String(raw || '').trim()).slice(0, max).join('');
}

function pickCleanName(userObj, memberObj = null, fallback = null) {
  const nick = String(memberObj?.nick || '').trim();
  if (isDisplayableName(nick)) return clipName(nick, 32);
  const gname = String(userObj?.global_name || '').trim();
  if (isDisplayableName(gname)) return clipName(gname, 32);
  const handle = String(userObj?.username || '').trim();
  if (handle && /^[\x20-\x7E]+$/.test(handle)) return clipName(handle, 32);
  return fallback ? clipName(fallback, 32) : null;
}

async function fetchDiscordCleanName(uid) {
  if (!BOT_TOKEN || !uid) return { name: null, avatar: null, notFound: false };
  try {
    const res = await fetch(`https://discord.com/api/v10/users/${encodeURIComponent(uid)}`, {
      headers: { Authorization: `Bot ${BOT_TOKEN}` },
      signal: AbortSignal.timeout(1800),
    });
    if (res.status === 404) return { name: null, avatar: null, notFound: true };
    if (!res.ok) return { name: null, avatar: null, notFound: false };
    const du = await res.json();
    return { name: pickCleanName(du), avatar: du?.avatar || null, notFound: false };
  } catch {
    return { name: null, avatar: null, notFound: false };
  }
}

let _lastNameHealAt = 0;
const _unhealableIds = new Set();
async function healDirtyNames(force = false) {
  if (!BOT_TOKEN) return { fixed: 0, remaining: 0 };
  if (!force && Date.now() - _lastNameHealAt < 60_000) return { fixed: 0, remaining: 0 };
  try {
    const rows = await sb('economy_users?select=user_id,username,avatar_hash&order=wallet.desc&limit=200');
    const bad = (rows || []).filter((r) => !isDisplayableName(r.username) && (force || !_unhealableIds.has(r.user_id)));
    _lastNameHealAt = Date.now();
    if (!bad.length) return { fixed: 0, remaining: 0 };
    const cap = force ? 25 : 10;
    const queue = bad.slice(0, cap);
    let fixed = 0;
    for (let i = 0; i < queue.length; i += 5) {
      await Promise.all(queue.slice(i, i + 5).map(async (r) => {
        const fetched = await fetchDiscordCleanName(r.user_id);
        if (!fetched.name) {
          if (fetched.notFound && _unhealableIds.size < 500) _unhealableIds.add(r.user_id);
          return;
        }
        const patch = {};
        if (fetched.name !== r.username) patch.username = fetched.name;
        if (fetched.avatar && !r.avatar_hash) patch.avatar_hash = fetched.avatar;
        if (Object.keys(patch).length) {
          await saveUser(r.user_id, patch).catch(() => {});
          fixed++;
        }
      }));
    }
    return { fixed, remaining: Math.max(0, bad.length - fixed) };
  } catch {
    return { fixed: 0, remaining: 0 };
  }
}

async function getUser(uid, uname, avHash = null) {
  const rows = await sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}&select=*`);
  const safeUname = isDisplayableName(uname) ? clipName(uname, 32) : (uname && /^[\x20-\x7E]+$/.test(String(uname).trim()) && String(uname).trim().toLowerCase() !== 'member' ? clipName(uname, 32) : null);
  if (rows && rows[0]) {
    const patch = {};
    let resolvedName = safeUname;
    let resolvedAv = avHash && avHash !== '0' ? avHash : null;
    const existingBad = !isDisplayableName(rows[0].username);
    if (!resolvedName && existingBad) {
      const fetched = await fetchDiscordCleanName(uid);
      if (fetched.name) resolvedName = fetched.name;
      if (!resolvedAv && fetched.avatar) resolvedAv = fetched.avatar;
    }
    if (resolvedName && rows[0].username !== resolvedName) patch.username = resolvedName;
    if (resolvedAv && rows[0].avatar_hash !== resolvedAv) patch.avatar_hash = resolvedAv;
    if (Object.keys(patch).length) {
      if (existingBad) {
        await sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}`, { method: 'PATCH', body: patch }).catch(() => {});
      } else {
        sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}`, { method: 'PATCH', body: patch }).catch(() => {});
      }
      Object.assign(rows[0], patch);
    }
    return rows[0];
  }
  let finalName = safeUname;
  let finalAv = avHash && avHash !== '0' ? avHash : null;
  if (!finalName) {
    const fetched = await fetchDiscordCleanName(uid);
    if (fetched.name) finalName = fetched.name;
    if (!finalAv && fetched.avatar) finalAv = fetched.avatar;
  }
  const body = { user_id: uid, username: finalName || 'member' };
  if (finalAv) body.avatar_hash = finalAv;
  const created = await sb('economy_users', {
    method: 'POST',
    prefer: 'return=representation',
    body,
  });
  return created[0];
}

async function saveUser(uid, patch) {
  patch.updated_at = new Date().toISOString();
  await sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}`, { method: 'PATCH', body: patch });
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

async function getShopRoleMap() {
  const hit = cacheGet('shop_role_map');
  if (hit) return hit;
  const rows = await sb('shop_items?category=eq.roles&select=id,role_id');
  const map = Object.fromEntries((rows || []).filter((r) => r.role_id).map((r) => [r.id, r.role_id]));
  return cacheSet('shop_role_map', map, 60000);
}

async function getRolePerks(ix) {
  const roles = Array.isArray(ix.member?.roles) ? ix.member.roles : [];
  if (!roles.length) return { earnBonus: 1, shadyBonus: 1, squadBonus: 1 };
  const map = await getShopRoleMap();
  return {
    earnBonus: map.role_tycoon && roles.includes(map.role_tycoon) ? 1.10 : 1.0,
    squadBonus: map.role_burrow_boss && roles.includes(map.role_burrow_boss) ? 1.15 : 1.0,
    shadyBonus: map.role_kingpin && roles.includes(map.role_kingpin) ? 1.15 : 1.0,
  };
}

// ===== REAL-WORLD MACROECONOMIC ENGINE (Server CPI + Luxury Bracket + Anti-Farm Fatigue) =====
async function getEconomyIndex() {
  const hit = cacheGet('econ_index');
  if (hit) return hit;
  try {
    const [settings, rows] = await Promise.all([
      getMeta('settings', { cpi_enabled: true, cpi_target_avg: 2500 }, 30000),
      sb('economy_users?select=wallet,vault&limit=200'),
    ]);
    const list = rows || [];
    const active = list.filter((r) => Number(r.wallet || 0) + Number(r.vault || 0) > 100);
    const totalM2 = list.reduce((s, r) => s + Number(r.wallet || 0) + Number(r.vault || 0), 0);
    const avgWealth = active.length ? Math.round(totalM2 / active.length) : 1000;
    const target = Math.max(500, Number(settings.cpi_target_avg || 2500));
    let cpi = 1.0;
    if (settings.cpi_enabled !== false && avgWealth > target) {
      cpi = Math.min(3.2, 1.0 + ((avgWealth - target) / target) * 0.45);
    }
    cpi = Math.round(cpi * 100) / 100;
    return cacheSet('econ_index', { cpi, totalM2, avgWealth, activeCount: active.length }, 60000);
  } catch {
    return { cpi: 1.0, totalM2: 0, avgWealth: 1000, activeCount: 1 };
  }
}

function calcDynamicPrice(basePrice, user, itemId, econ) {
  const base = Math.max(10, Number(basePrice || 0));
  const cpi = Number(econ?.cpi || 1.0);
  const netWorth = Number(user.wallet || 0) + Number(user.vault || 0);
  const luxury = netWorth > 15000 ? 1.35 : netWorth > 6000 ? 1.20 : netWorth > 2500 ? 1.10 : 1.0;
  const pCounts = user.purchase_counts && typeof user.purchase_counts === 'object' ? user.purchase_counts : {};
  const bought = Number(pCounts[itemId] || 0);
  const scarcity = Math.pow(1.22, Math.min(bought, 15));
  return Math.round(base * cpi * luxury * scarcity);
}

function fatigueInfo(user) {
  const day = todayKey();
  const map = user.daily_earn_count && typeof user.daily_earn_count === 'object' ? user.daily_earn_count : {};
  const count = Number(map[day] || 0);
  const mult = count < 4 ? 1.0 : count < 8 ? 0.78 : 0.55;
  return { count, mult };
}

function bumpFatiguePatch(user) {
  const day = todayKey();
  const map = user.daily_earn_count && typeof user.daily_earn_count === 'object' ? { ...user.daily_earn_count } : {};
  map[day] = Number(map[day] || 0) + 1;
  const keys = Object.keys(map).sort();
  while (keys.length > 5) delete map[keys.shift()];
  user.daily_earn_count = map;
  return { daily_earn_count: map };
}

// ===== BURROWSCRIPT: SAFE PROGRAMMABLE CODE SLOT ENGINE FOR SHOP ITEMS & RODENTS =====
// Supported commands (one per line):
//   give_chips 250          or  give_chips 200..500
//   take_chips 150
//   give_xp 120
//   give_item mystery_crate 1
//   add_buff magnet 6h      (magnet | stinky | cloak | decoy)
//   clear_cooldowns
//   spawn_rodent rare       (optional tier or random)
//   chance 40% -> <any command above>
//   say "{user} unleashed the golden cheddar!"
function parseDurationMs(str) {
  const m = String(str || '1h').trim().toLowerCase().match(/^(\d+)(m|h|d)$/);
  if (!m) return 3600e3;
  const v = Number(m[1]);
  return m[2] === 'm' ? v * 60e3 : m[2] === 'd' ? v * 86400e3 : v * 3600e3;
}

function parseRandNum(tok) {
  const s = String(tok || '0').trim();
  if (s.includes('..')) {
    const [a, b] = s.split('..').map((x) => parseInt(x, 10) || 0);
    return rand(Math.min(a, b), Math.max(a, b));
  }
  return parseInt(s, 10) || 0;
}

async function runBurrowScript(script, { origin, uid, uname, channelId }) {
  if (!script || !String(script).trim()) return { notes: [], spawned: false };
  const lines = String(script).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && !l.startsWith('//'));
  if (!lines.length) return { notes: [], spawned: false };

  const user = await getUser(uid, uname);
  const patch = {};
  let wallet = Number(user.wallet || 0);
  let xpAdd = 0;
  let spawned = false;
  const bag = user.items && typeof user.items === 'object' ? { ...user.items } : {};
  let bagDirty = false;
  const notes = [];

  for (const rawLine of lines.slice(0, 12)) {
    let line = rawLine;
    const chMatch = line.match(/^chance\s+(\d+(?:\.\d+)?)%\s*->\s*(.+)$/i);
    if (chMatch) {
      const pct = parseFloat(chMatch[1]);
      if (Math.random() * 100 > pct) continue;
      line = chMatch[2].trim();
    }

    const sayMatch = line.match(/^say\s+["']?(.+?)["']?$/i);
    if (sayMatch) {
      notes.push(sayMatch[1].replace(/\{user\}/gi, uname || 'member'));
      continue;
    }

    const tokens = line.split(/\s+/);
    const cmd = (tokens[0] || '').toLowerCase();

    if (cmd === 'give_chips') {
      const amt = Math.max(0, Math.min(50000, parseRandNum(tokens[1])));
      if (amt > 0) { wallet += amt; patch.wallet = wallet; notes.push(`+${chips(amt)}`); }
    } else if (cmd === 'take_chips') {
      const amt = Math.max(0, parseRandNum(tokens[1]));
      const taken = Math.min(wallet, amt);
      if (taken > 0) { wallet -= taken; patch.wallet = wallet; notes.push(`-${chips(taken)}`); }
    } else if (cmd === 'give_xp') {
      const amt = Math.max(0, Math.min(2000, parseRandNum(tokens[1])));
      if (amt > 0) { xpAdd += amt; notes.push(`+${amt} Rat Pass XP`); }
    } else if (cmd === 'give_item') {
      const ik = (tokens[1] || '').toLowerCase().replace(/[^a-z0-9_]/g, '');
      const qty = Math.max(1, Math.min(10, parseRandNum(tokens[2] || '1')));
      if (ik) { bag[ik] = Number(bag[ik] || 0) + qty; bagDirty = true; notes.push(`+${qty}x ${USABLE_ITEMS[ik]?.name || ik}`); }
    } else if (cmd === 'add_buff') {
      const b = (tokens[1] || '').toLowerCase();
      const dur = parseDurationMs(tokens[2] || '2h');
      const until = new Date(Date.now() + dur).toISOString();
      if (b === 'magnet') { patch.magnet_until = until; notes.push(`Cheese Magnet active (${tokens[2] || '2h'})`); }
      else if (b === 'stinky') { patch.stinky_until = until; notes.push(`Stinky Aura active (${tokens[2] || '2h'})`); }
      else if (b === 'cloak') { patch.ghost_cloak_until = until; notes.push(`Ghost Cloak active (${tokens[2] || '24h'})`); }
      else if (b === 'decoy') { patch.decoy_traps = Number(user.decoy_traps || 0) + Math.max(1, parseRandNum(tokens[2] || '1')); notes.push('Armed Decoy Trap'); }
    } else if (cmd === 'clear_cooldowns') {
      Object.assign(patch, { cd_daily: null, cd_burrow: null, cd_work: null, cd_forage: null, cd_skill: null, cd_fun: null, cd_expedition: null, cd_crime: null, cd_rob: null, cd_heist: null, cd_casino: null, cd_dark: null });
      notes.push('All cooldowns cleared');
    } else if (cmd === 'spawn_rodent') {
      const arg = (tokens[1] || '').toLowerCase();
      const settings = await getMeta('settings', { catch_channel_id: '' });
      const ch = settings.catch_channel_id || ENV_CATCH_CHANNEL || channelId;
      if (ch) {
        const isTier = TIER_WEIGHTS.some((t) => t.tier === arg);
        await spawnWildRodent(origin, ch, { forceTier: isTier ? arg : null, forceSpeciesId: arg && !isTier ? arg : null }).catch(() => {});
        spawned = true;
        notes.push(`Dropped a wild rodent in <#${ch}>!`);
      }
    }
  }

  if (bagDirty) patch.items = bag;
  if (Object.keys(patch).length) await saveUser(uid, patch);
  if (xpAdd > 0) await grantProgress(uid, null, { passXp: xpAdd, passReason: 'Custom Action Bonus' });
  return { notes, spawned };
}

// Award Achievements + Scaling Rat Pass XP atomically (always reads fresh user when needed so XP NEVER desyncs!)
async function grantProgress(uid, maybeUser, { achIds = [], passXp = 0, passReason = '', statBump = {}, questEvent = null, fresh = false } = {}) {
  const user = (!maybeUser || fresh) ? await getUser(uid) : maybeUser;
  const ach = new Set(Array.isArray(user.achievements) ? user.achievements : []);
  const unlocked = [];
  for (const id of achIds) {
    if (id && !ach.has(id)) {
      ach.add(id);
      const meta = ACHIEVEMENTS.find((a) => a.id === id);
      if (meta) unlocked.push(meta);
    }
  }
  const xpGain = passXp + (unlocked.length ? 200 * unlocked.length : 0);
  const oldXp = Number(user.pass_xp || 0);
  const oldState = computePassState(oldXp);
  const newXp = oldXp + xpGain;
  const newState = computePassState(newXp);

  const stats = user.stats && typeof user.stats === 'object' ? { ...user.stats } : {};
  for (const [k, v] of Object.entries(statBump)) stats[k] = Number(stats[k] || 0) + Number(v || 0);

  // Track monthly Rat Pass XP for /wrapped bar chart
  if (xpGain > 0) {
    const dIst = new Date(Date.now() + 5.5 * 3600e3);
    const mKey = `${dIst.getUTCFullYear()}-${String(dIst.getUTCMonth() + 1).padStart(2, '0')}`;
    const mMap = stats.monthly_xp && typeof stats.monthly_xp === 'object' ? { ...stats.monthly_xp } : {};
    mMap[mKey] = Number(mMap[mKey] || 0) + xpGain;
    stats.monthly_xp = mMap;
  }

  // Advance matching Rat Pass quests if questEvent passed
  const completedQuests = [];
  if (questEvent) {
    const qList = ensureUserQuests(stats);
    let qBonusXp = 0;
    for (let i = 0; i < qList.length; i++) {
      const q = qList[i];
      const hit =
        (questEvent === 'fast_catch' && q.id === 'fast_catch') ||
        ((questEvent === 'catch' || questEvent === 'fast_catch') && q.id === 'catch_3') ||
        (questEvent === 'solve_quiz' && q.id === 'solve_quiz') ||
        (questEvent === 'open_pack' && q.id === 'open_pack') ||
        (questEvent === 'casino_win' && q.id === 'casino_win') ||
        (questEvent === 'expedition' && q.id === 'expedition');
      if (hit) {
        q.progress = Number(q.progress || 0) + 1;
        if (q.progress >= Number(q.target || 1)) {
          completedQuests.push({ label: q.label, xp: Number(q.xp || 150) });
          qBonusXp += Number(q.xp || 150);
          const otherIds = new Set(qList.map((x) => x.id));
          const pool = QUEST_POOL.filter((x) => !otherIds.has(x.id));
          const nxt = pick(pool.length ? pool : QUEST_POOL);
          qList[i] = { id: nxt.id, label: nxt.label, progress: 0, target: nxt.target, xp: nxt.xp };
        }
      }
    }
    stats.quests = qList;
    if (qBonusXp > 0) {
      const finalXp = newXp + qBonusXp;
      const finalSt = computePassState(finalXp);
      const dIst = new Date(Date.now() + 5.5 * 3600e3);
      const mKey = `${dIst.getUTCFullYear()}-${String(dIst.getUTCMonth() + 1).padStart(2, '0')}`;
      stats.monthly_xp = { ...(stats.monthly_xp || {}), [mKey]: Number(stats.monthly_xp?.[mKey] || 0) + qBonusXp };
      await saveUser(uid, { achievements: [...ach], pass_xp: finalXp, pass_level: finalSt.level, stats });
      user.achievements = [...ach];
      user.pass_xp = finalXp;
      user.pass_level = finalSt.level;
      user.stats = stats;
      return {
        unlocked,
        completedQuests,
        passInfo: {
          xp: finalXp, level: finalSt.level, inLvl: finalSt.inLvl, need: finalSt.need,
          gained: xpGain + qBonusXp, leveledUp: finalSt.level > oldState.level,
          reason: completedQuests[0].label,
        },
      };
    }
  }

  if (unlocked.length || xpGain > 0 || Object.keys(statBump).length || completedQuests.length) {
    await saveUser(uid, { achievements: [...ach], pass_xp: newXp, pass_level: newState.level, stats });
    user.achievements = [...ach];
    user.pass_xp = newXp;
    user.pass_level = newState.level;
    user.stats = stats;
  }

  const passInfo = xpGain > 0
    ? {
        xp: newXp,
        level: newState.level,
        inLvl: newState.inLvl,
        need: newState.need,
        gained: xpGain,
        leveledUp: newState.level > oldState.level,
        reason: passReason || (unlocked.length ? 'Unlocked a new badge' : 'Quest progress'),
      }
    : null;
  return { unlocked, passInfo, completedQuests };
}

function cdLeft(user, key) {
  if (user.bypass_cooldowns) return 0;
  if (!user[key]) return 0;
  const left = new Date(user[key]).getTime() + COOLDOWNS[key] - Date.now();
  return left > 0 ? left : 0;
}

function fmtWait(ms) {
  const totalMins = Math.ceil(ms / 60000);
  const h = Math.floor(totalMins / 60), m = totalMins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}


async function ensureNoActiveGame(uid) {
  const rows = await sb(`economy_games?user_id=eq.${encodeURIComponent(uid)}&status=eq.active&select=id,kind,state,created_at&limit=5`);
  const now = Date.now();
  for (const r of (rows || [])) {
    if (r.kind === 'bonus' || r.kind === 'crate' || r.kind === 'scratch') continue;
    const exp = Number(r.state?.expires_at || 0);
    const created = r.created_at ? new Date(r.created_at).getTime() : 0;
    const stale = (exp > 0 && now > exp) || (created > 0 && now - created > 120_000);
    if (stale) {
      sb(`economy_games?id=eq.${encodeURIComponent(r.id)}`, { method: 'PATCH', body: { status: 'done' } }).catch(() => {});
    } else {
      return `you already have an active **${r.kind}** game running - finish it first!`;
    }
  }
  return null;
}

const stashBtn = (uid) => [{
  type: 1,
  components: [{ type: 2, style: 2, label: 'Stash in Vault', custom_id: `dep:${uid}` }],
}];

// ===== BONUS CATCH PUZZLE GENERATOR (Cat Bot Style!) =====
function makeBonusPuzzle(speciesId, speciesName, tier) {
  const kind = rand(0, 4);
  if (kind === 0) {
    const adjs = ['cheddar','sleepy','hungry','golden','tiny','sneaky','fluffy','swift','clever','crispy','fuzzy','royal'];
    const nouns = ['mice','rats','hamsters','gerbils','squirrels','dormice','capybaras','rodents'];
    const verbs = ['sneak through','stack crunchy','hide seeds in','sprint across','guard shiny','collect warm'];
    const places = ['cheese tunnels','wooden floorboards','secret pantries','cozy burrows','bakery vents','cellar vaults'];
    const s = `${pick(adjs)} ${pick(nouns)} ${pick(verbs)} ${pick(places)}`;
    const letters = [...new Set(s.replace(/[^a-z]/g, '').split(''))].filter((ch) => {
      const cnt = s.split(ch).length - 1;
      return cnt >= 2 && cnt <= 6;
    });
    const target = pick(letters.length ? letters : ['e']);
    const ans = s.split(target).length - 1;
    const opts = new Set([ans]);
    while (opts.size < 4) opts.add(Math.max(1, ans + rand(-2, 3)));
    return {
      speciesId, speciesName, tier,
      q: `How many times does the letter **${target.toUpperCase()}** appear in:\n\`${s}\``,
      answer: String(ans),
      choices: [...opts].map(String).sort(() => Math.random() - 0.5),
    };
  }
  if (kind === 1) {
    const exps = [
      { txt: `${rand(4, 9)} x ${rand(4, 9)}` },
      { txt: `${rand(14, 34)} + ${rand(15, 36)}` },
      { txt: `${rand(62, 98)} - ${rand(10, 32)}` },
      { txt: `${rand(5, 9)} x ${rand(5, 8)}` },
    ].map((e) => {
      const [a, op, b] = e.txt.split(' ');
      const val = op === 'x' ? Number(a) * Number(b) : op === '+' ? Number(a) + Number(b) : Number(a) - Number(b);
      return { txt: e.txt, val };
    });
    exps.sort((a, b) => b.val - a.val);
    if (exps[0].val === exps[1].val) { exps[0].txt = `${exps[0].val + 5} + 2`; exps[0].val += 7; }
    return {
      speciesId, speciesName, tier,
      q: 'Which expression gives the **BIGGEST** number?',
      answer: exps[0].txt,
      choices: exps.map((e) => e.txt).sort(() => Math.random() - 0.5),
    };
  }
  if (kind === 2) {
    const primes = [29,31,37,41,43,47,53,59,61,67,71,73,79,83,89,97,101,103,107,109,113,127,131,137,139,149,151,157,163,167,173,179];
    const comps = [27,33,39,45,49,51,57,63,69,77,81,87,91,93,99,105,111,117,119,121,123,129,133,141,143,147,153,159,161,169,171,177];
    const isP = Math.random() < 0.5;
    const n = pick(isP ? primes : comps);
    return {
      speciesId, speciesName, tier,
      q: `Is **${n}** a prime number?`,
      answer: isP ? 'Yes, prime' : 'No, not prime',
      choices: ['Yes, prime', 'No, not prime'],
    };
  }
  if (kind === 3) {
    // Number pattern sequence
    const start = rand(2, 9), step = rand(2, 6);
    const seq = [start];
    for (let i = 0; i < 4; i++) seq.push(seq[seq.length - 1] * 2 + step);
    const ans = seq.pop();
    const opts = new Set([ans, ans + step, Math.max(1, ans - step), ans + rand(2, 9)]);
    while (opts.size < 4) opts.add(ans + rand(10, 20));
    return {
      speciesId, speciesName, tier,
      q: `What number comes next?\n**\`${seq.join(', ')}, ?\`**`,
      answer: String(ans),
      choices: [...opts].map(String).sort(() => Math.random() - 0.5),
    };
  }
  const a = rand(3, 14), b = rand(2, 8), c = rand(2, 7);
  const ans = a + b * c;
  const opts = new Set([ans, (a + b) * c, ans + rand(1, 5), Math.max(1, ans - rand(1, 4))]);
  while (opts.size < 4) opts.add(ans + rand(6, 14));
  return {
    speciesId, speciesName, tier,
    q: `Solve carefully: **\`${a} + ${b} x ${c}\`**`,
    answer: String(ans),
    choices: [...opts].map(String).sort(() => Math.random() - 0.5),
  };
}

// ===== PHOTO-FIRST + VISION FILTER ENGINE (Community Pool -> iNaturalist + Reddit/Stock/Wikimedia -> Gemini Vision Filter!) =====
const SPECIES_INAT_TAXON = {
  alley_rat: 'Rattus norvegicus',
  pantry_mouse: 'Mus musculus',
  cardboard_rat: 'Rattus norvegicus',
  tiny_mouse: 'Micromys minutus',
  cheese_thief: 'Mus musculus',
  lab_mouse: 'Mus musculus',
  hooded_rat: 'Rattus norvegicus',
  sleepy_hamster: 'Mesocricetus auratus',
  guinea_potato: 'Cavia porcellus',
  dumbo_rat: 'Rattus norvegicus',
  albino_rat: 'Rattus norvegicus',
  dwarf_hamster: 'Phodopus',
  fancy_mouse: 'Mus musculus',
  chinchilla_fluff: 'Chinchilla lanigera',
  gerbil_jumper: 'Meriones unguiculatus',
  golden_hamster: 'Mesocricetus auratus',
  wizard_rat: 'Rattus norvegicus',
  detective_mouse: 'Apodemus sylvaticus',
  acorn_squirrel: 'Sciurus carolinensis',
  stripe_chipmunk: 'Tamias striatus',
  king_hamster: 'Mesocricetus auratus',
  shadow_rat: 'Rattus rattus',
  royal_dormouse: 'Muscardinus avellanarius',
  capy_lord: 'Hydrochoerus hydrochaeris',
  rat_king: 'Rattus norvegicus',
  glitch_hamster: 'Phodopus',
};

const SPECIES_SUBREDDIT = {
  alley_rat: { sub: 'RATS', q: 'rat' },
  cardboard_rat: { sub: 'RATS', q: 'box OR cardboard' },
  hooded_rat: { sub: 'RATS', q: 'hooded' },
  dumbo_rat: { sub: 'RATS', q: 'dumbo' },
  albino_rat: { sub: 'RATS', q: 'albino OR white' },
  wizard_rat: { sub: 'RATS', q: 'hat OR wizard OR costume' },
  rat_king: { sub: 'RATS', q: 'crown OR king OR chonky' },
  shadow_rat: { sub: 'RATS', q: 'black rat' },
  pantry_mouse: { sub: 'PetMice', q: 'snack OR eating' },
  tiny_mouse: { sub: 'PetMice', q: 'tiny OR baby' },
  cheese_thief: { sub: 'PetMice', q: 'cheese OR snack' },
  lab_mouse: { sub: 'PetMice', q: 'white OR albino' },
  fancy_mouse: { sub: 'PetMice', q: 'spotted OR cute' },
  detective_mouse: { sub: 'PetMice', q: 'curious OR peeking' },
  sleepy_hamster: { sub: 'hamsters', q: 'sleeping OR sleepy OR nap' },
  dwarf_hamster: { sub: 'hamsters', q: 'dwarf OR robo' },
  golden_hamster: { sub: 'hamsters', q: 'syrian OR golden' },
  king_hamster: { sub: 'hamsters', q: 'king OR crown OR cheeks' },
  glitch_hamster: { sub: 'hamsters', q: 'blurry OR chaos OR weird' },
  guinea_potato: { sub: 'guineapigs', q: 'potato OR lettuce' },
  chinchilla_fluff: { sub: 'chinchilla', q: 'fluffy OR dust' },
  gerbil_jumper: { sub: 'gerbil', q: 'gerbil' },
  acorn_squirrel: { sub: 'squirrels', q: 'acorn OR nut' },
  stripe_chipmunk: { sub: 'squirrels', q: 'chipmunk' },
  capy_lord: { sub: 'capybara', q: 'chill OR water OR yuzu' },
};

const SPECIES_SEARCH = {
  alley_rat: ['brown rat wild', 'Rattus norvegicus'],
  pantry_mouse: ['cute pet mouse', 'fancy mouse closeup'],
  cardboard_rat: ['rat cardboard box', 'pet rat'],
  tiny_mouse: ['harvest mouse', 'Micromys minutus'],
  cheese_thief: ['mouse cheese', 'mouse eating'],
  lab_mouse: ['white mouse', 'albino mouse'],
  hooded_rat: ['hooded rat', 'pet rat'],
  sleepy_hamster: ['sleeping hamster', 'hamster curled'],
  guinea_potato: ['guinea pig', 'Cavia porcellus'],
  dumbo_rat: ['dumbo rat', 'pet rat ears'],
  albino_rat: ['albino rat', 'white rat'],
  dwarf_hamster: ['roborovski dwarf hamster', 'winter white hamster'],
  fancy_mouse: ['fancy mouse', 'pet mouse'],
  chinchilla_fluff: ['chinchilla', 'Chinchilla lanigera'],
  gerbil_jumper: ['mongolian gerbil', 'Meriones unguiculatus'],
  golden_hamster: ['golden syrian hamster', 'Mesocricetus auratus'],
  wizard_rat: ['fancy rat closeup', 'pet rat'],
  detective_mouse: ['wood mouse curious', 'mouse peering'],
  acorn_squirrel: ['squirrel eating acorn', 'eastern gray squirrel'],
  stripe_chipmunk: ['eastern chipmunk', 'Tamias striatus'],
  king_hamster: ['syrian hamster closeup', 'hamster cheeks'],
  shadow_rat: ['black rat', 'Rattus rattus'],
  royal_dormouse: ['hazel dormouse sleeping', 'Muscardinus avellanarius'],
  capy_lord: ['capybara water', 'Hydrochoerus hydrochaeris'],
  rat_king: ['brown rat portrait', 'fancy rat'],
  glitch_hamster: ['dwarf hamster closeup', 'hamster portrait'],
};

const SPECIES_FX = {
  glitch_hamster: 'glitch',
  wizard_rat: 'wizard',
  rat_king: 'king',
  king_hamster: 'king',
  detective_mouse: 'detective',
  shadow_rat: 'shadow',
  golden_hamster: 'golden',
};

function filterFreshUrls(urls, recentUrls = []) {
  const uniq = [...new Set((urls || []).filter((u) => /^https?:\/\//i.test(String(u || ''))))];
  const recentSet = new Set(recentUrls || []);
  const fresh = uniq.filter((u) => !recentSet.has(u));
  return fresh.length ? fresh : uniq;
}

function pickFreshUrl(urls, recentUrls = []) {
  const pool = filterFreshUrls(urls, recentUrls);
  return pool.length ? pick(pool) : null;
}

// 1. iNaturalist Public API v1 (clean backup: filters Dead & Scat/Track/Bone annotations in JS so live unannotated photos are kept!)
async function fetchInatCandidates(taxonName, recentUrls = []) {
  if (!taxonName) return [];
  try {
    const url = `https://api.inaturalist.org/v1/observations?taxon_name=${encodeURIComponent(taxonName)}&photos=true&quality_grade=research&order_by=votes&per_page=30&page=1`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'EutychusJrDiscordBot/4.0 (https://mikefanonly.github.io/mikes-fanclub/)' },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const urls = [];
    for (const obs of (json.results || [])) {
      const anns = Array.isArray(obs.annotations) ? obs.annotations : [];
      // Reject explicitly Dead (17 -> 19), Cannot be determined (17 -> 20), or Scat/Tracks/Bones/Molts (22 -> not 24 Organism)
      const isDeadOrEvidence = anns.some((a) => {
        const attr = Number(a.controlled_attribute_id);
        const val = Number(a.controlled_value_id);
        if (attr === 17 && val !== 18) return true;
        if (attr === 22 && val !== 24) return true;
        return false;
      });
      if (isDeadOrEvidence) continue;
      if (BAD_WIKI_RE.test(String(obs.description || ''))) continue;

      const p = obs.photos && obs.photos[0];
      if (!p || !p.url) continue;
      const hi = String(p.url).replace(/\/square\./i, '/medium.');
      if (/^https?:\/\//i.test(hi)) urls.push(hi);
    }
    return filterFreshUrls(urls, recentUrls).sort(() => Math.random() - 0.5).slice(0, 6);
  } catch {
    return [];
  }
}

// 2. Optional Reddit OAuth (activates automatically if REDDIT_CLIENT_ID & REDDIT_CLIENT_SECRET are set!)
async function getRedditToken() {
  if (!REDDIT_CLIENT_ID || !REDDIT_CLIENT_SECRET) return null;
  const hit = cacheGet('reddit_tok');
  if (hit) return hit;
  try {
    const creds = Buffer.from(`${REDDIT_CLIENT_ID}:${REDDIT_CLIENT_SECRET}`).toString('base64');
    const res = await fetch('https://www.reddit.com/api/v1/access_token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${creds}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'EutychusJrDiscordBot/4.0 by MikeFanclub',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const j = await res.json();
    if (!j.access_token) return null;
    return cacheSet('reddit_tok', j.access_token, Math.max(60_000, (Number(j.expires_in || 3600) - 120) * 1000));
  } catch {
    return null;
  }
}

async function fetchRedditCandidates(subDef, recentUrls = []) {
  if (!subDef || !REDDIT_CLIENT_ID || !REDDIT_CLIENT_SECRET) return [];
  try {
    const tok = await getRedditToken();
    if (!tok) return [];
    const url = `https://oauth.reddit.com/r/${encodeURIComponent(subDef.sub)}/search?q=${encodeURIComponent(subDef.q)}&restrict_sr=1&sort=top&t=year&limit=25`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${tok}`, 'User-Agent': 'EutychusJrDiscordBot/4.0 by MikeFanclub' },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return [];
    const j = await res.json();
    const urls = [];
    for (const c of (j?.data?.children || [])) {
      const d = c.data;
      if (!d || d.over_18 || d.is_video) continue;
      if (BAD_WIKI_RE.test(String(d.title || ''))) continue;
      const u = String(d.url_overridden_by_dest || d.url || '');
      if (/^https?:\/\/i\.redd\.it\/.+\.(jpe?g|png|webp)$/i.test(u)) urls.push(u);
    }
    return filterFreshUrls(urls, recentUrls).sort(() => Math.random() - 0.5).slice(0, 6);
  } catch {
    return [];
  }
}

// 3. Best-in-Class Clean Photography: Unsplash + Pixabay in parallel (plus Pexels fallback if set)
async function fetchStockCandidates(query, recentUrls = []) {
  const tasks = [];

  if (UNSPLASH_ACCESS_KEY) {
    tasks.push((async () => {
      try {
        const r = await fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=18&orientation=landscape&content_filter=high`, {
          headers: {
            Authorization: `Client-ID ${UNSPLASH_ACCESS_KEY}`,
            'Accept-Version': 'v1',
          },
          signal: AbortSignal.timeout(3000),
        });
        if (!r.ok) return [];
        const j = await r.json();
        const hits = [];
        for (const p of (j.results || [])) {
          const desc = `${p.alt_description || ''} ${p.description || ''}`;
          if (BAD_WIKI_RE.test(desc)) continue;
          const u = p.urls?.regular || p.urls?.small;
          if (u) hits.push(u);
        }
        return hits;
      } catch {
        return [];
      }
    })());
  }

  if (PIXABAY_API_KEY) {
    tasks.push((async () => {
      try {
        const r = await fetch(`https://pixabay.com/api/?key=${encodeURIComponent(PIXABAY_API_KEY)}&q=${encodeURIComponent(query)}&image_type=photo&category=animals&safesearch=true&per_page=20`, {
          signal: AbortSignal.timeout(3000),
        });
        if (!r.ok) return [];
        const j = await r.json();
        const hits = [];
        for (const h of (j.hits || [])) {
          if (BAD_WIKI_RE.test(String(h.tags || ''))) continue;
          if (h.webformatURL) hits.push(h.webformatURL);
        }
        return hits;
      } catch {
        return [];
      }
    })());
  }

  if (PEXELS_API_KEY) {
    tasks.push((async () => {
      try {
        const r = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=15&orientation=landscape`, {
          headers: { Authorization: PEXELS_API_KEY },
          signal: AbortSignal.timeout(2800),
        });
        if (!r.ok) return [];
        const j = await r.json();
        const hits = [];
        for (const p of (j.photos || [])) {
          if (!BAD_WIKI_RE.test(String(p.alt || '')) && (p.src?.large || p.src?.medium)) {
            hits.push(p.src.large || p.src.medium);
          }
        }
        return hits;
      } catch {
        return [];
      }
    })());
  }

  if (!tasks.length) return [];
  const results = await Promise.all(tasks);
  const merged = results.flat();
  return filterFreshUrls(merged, recentUrls).sort(() => Math.random() - 0.5).slice(0, 8);
}

// 4. Wikimedia Commons Keyword & Category Fallback
async function fetchWikiCandidates(query, category, recentUrls = []) {
  try {
    const url = query
      ? `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=25&gsrsearch=${encodeURIComponent(`${query} filetype:bitmap`)}&prop=imageinfo&iiprop=url|size&iiurlwidth=720&format=json`
      : `https://commons.wikimedia.org/w/api.php?action=query&generator=categorymembers&gcmtitle=${encodeURIComponent(category || 'Category:Pet_rats')}&gcmtype=file&gcmlimit=40&prop=imageinfo&iiprop=url|size&iiurlwidth=720&format=json`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'EutychusJrDiscordBot/4.0 (https://mikefanonly.github.io/mikes-fanclub/)' },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const pages = Object.values(json?.query?.pages || {});
    const clean = pages
      .filter((p) => {
        const title = String(p.title || '');
        if (!/\.(jpe?g|png)$/i.test(title)) return false;
        if (BAD_WIKI_RE.test(title)) return false;
        const info = p.imageinfo && p.imageinfo[0];
        if (!info || !(info.thumburl || info.url)) return false;
        if (info.width && info.height) {
          if (info.width < 320 || info.height < 220) return false;
          const ar = info.width / info.height;
          if (ar < 0.55 || ar > 2.4) return false;
        }
        return true;
      })
      .map((p) => p.imageinfo[0].thumburl || p.imageinfo[0].url);
    return filterFreshUrls(clean, recentUrls).sort(() => Math.random() - 0.5).slice(0, 5);
  } catch {
    return [];
  }
}

// 5. Strict Cute & Clean Gemini Vision Filter (gemini-helium default + minimal thinking -> flash-lite fallback)
async function callGeminiVisionBatch(sampleUrls, allowedSpecies, lockedSpecies = null, customModel = null, minScore = 7) {
  if (!GEMINI_API_KEY || !sampleUrls.length) return { error: 'no GEMINI_API_KEY configured' };
  const fetched = await Promise.all(sampleUrls.slice(0, 5).map(async (u, idx) => {
    try {
      const r = await fetch(u, {
        headers: { 'User-Agent': 'EutychusJrDiscordBot/4.0' },
        signal: AbortSignal.timeout(4000),
      });
      if (!r.ok) return null;
      const ct = (r.headers.get('content-type') || 'image/jpeg').split(';')[0];
      if (!ct.startsWith('image/')) return null;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 4000 || buf.length > 3_000_000) return null;
      return { idx, url: u, mime: ct, b64: buf.toString('base64') };
    } catch {
      return null;
    }
  }));

  const valid = fetched.filter(Boolean);
  if (!valid.length) return { error: 'could not download candidate photos' };

  const speciesMenu = (lockedSpecies ? [lockedSpecies] : allowedSpecies)
    .map((s) => `${s.id} (${s.name}: ${s.caption || s.tier})`)
    .join('; ');

  const strictRules = [
    'STRICT DISQUALIFICATION RULES (reject immediately if ANY apply):',
    '1. Dead, injured, sick, lying limp on ground, roadkill, trapped, or distressed animal.',
    '2. ANY poop, feces, droppings, pellets, urine stains, dirty/soiled bedding, trash, mud, or filthy surroundings.',
    '3. Heavy wire cage bars across the animal, cluttered dirty room, or empty cage where the rodent is tiny.',
    '4. Human hands/fingers gripping or holding the rodent prominently.',
    '5. Blurry, dark, low-resolution, cartoon, drawing, plush toy, or wrong animal type.',
    'REQUIREMENTS: The rodent MUST look clearly ALIVE, healthy, clean, cute/charming, well-framed, and genuinely match the species name/vibe (for example, a "Sleepy" species must look sleepy/cozy/curled up, NOT awake on concrete; a "Cardboard" species should be near a box/cozy indoor spot, etc.). Score cuteness+cleanliness from 1 to 10; reject if best score < 7.',
  ].join('\n');

  const prompt = lockedSpecies
    ? `You are a strict photo curator for a cute rodent Discord game. Target species: ${lockedSpecies.id} (${lockedSpecies.name} - ${lockedSpecies.caption || ''}).\n${strictRules}\nInspect the ${valid.length} photos (indexed 0 to ${valid.length - 1}). Return ONLY JSON: {"ok": true|false, "best_index": 0, "species_id": "${lockedSpecies.id}", "score": 1-10, "reason": "short 5-word reason"}`
    : `You are a strict photo curator for a cute rodent Discord game.\n${strictRules}\nInspect the ${valid.length} photos (indexed 0 to ${valid.length - 1}). Pick the SINGLE cutest, cleanest photo (score >= 7) AND pick the ONE species_id from this list that genuinely matches what is in the photo: [${speciesMenu}]. If NO photo is clean, cute, alive, and poop-free, set "ok": false. Return ONLY JSON: {"ok": true|false, "best_index": 0, "species_id": "<exact id>", "score": 1-10, "reason": "short 5-word reason"}`;

  const parts = [{ text: prompt }];
  for (const item of valid) {
    parts.push({ text: `Photo ${item.idx}:` });
    parts.push({ inline_data: { mime_type: item.mime, data: item.b64 } });
  }

  const preferred = (customModel || GEMINI_VISION_MODEL || 'gemini-helium').trim();
  const modelsToTry = [preferred, 'gemini-helium', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']
    .filter((v, i, a) => v && a.indexOf(v) === i);

  let lastErr = 'no response';
  for (const model of modelsToTry) {
    try {
      const genCfg = { responseMimeType: 'application/json', maxOutputTokens: 1024 };
      if (model === 'gemini-helium' || model.includes('flash-lite')) {
        genCfg.thinkingConfig = { thinkingLevel: 'minimal' };
      } else if (model === 'gemini-3.8-flash') {
        genCfg.thinkingConfig = { thinkingLevel: 'low' };
      }
      const gRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts }], generationConfig: genCfg }),
        signal: AbortSignal.timeout(8500),
      });
      if (!gRes.ok) {
        const errTxt = await gRes.text().catch(() => '');
        lastErr = `${model} HTTP ${gRes.status}: ${errTxt.slice(0, 120)}`;
        continue;
      }
      const gj = await gRes.json();
      const rawTxt = gj?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      const cleanJson = rawTxt.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      const parsed = JSON.parse(cleanJson);
      const score = Number(parsed?.score ?? 8);
      if (!parsed || parsed.ok === false || score < minScore) {
        return { rejectedAll: true, model, score, reason: String(parsed?.reason || 'failed cleanliness/cute check') };
      }
      const chosenItem = valid.find((v) => v.idx === Number(parsed.best_index)) || valid[0];
      const matchedSp = lockedSpecies || allowedSpecies.find((s) => s.id === String(parsed.species_id || '').trim());
      return {
        ok: true,
        model,
        score,
        reason: String(parsed.reason || 'clean & cute'),
        url: chosenItem.url,
        species: matchedSp || allowedSpecies[0],
      };
    } catch (e) {
      lastErr = `${model}: ${String(e?.message || e).slice(0, 100)}`;
    }
  }
  return { error: lastErr };
}

function rollTier(minTier = null, settings = null) {
  const weights = resolveTierWeights(settings);
  const allowed = minTier
    ? weights.filter((t) => TIER_ORDER.indexOf(t.tier) <= TIER_ORDER.indexOf(minTier))
    : weights;
  const total = allowed.reduce((s, t) => s + t.weight, 0);
  if (total <= 0) return allowed[0] || TIER_WEIGHTS[0];
  let r = Math.random() * total;
  for (const t of allowed) {
    r -= t.weight;
    if (r <= 0) return t;
  }
  return allowed[0];
}

async function resolveRodentSpawn(origin, speciesAll, recentUrls, settings, { forceTier = null, forceSpeciesId = null } = {}) {
  const lockedSpecies = forceSpeciesId ? speciesAll.find((s) => s.id === forceSpeciesId) : null;
  const targetTier = lockedSpecies
    ? lockedSpecies.tier
    : (forceTier && TIER_WEIGHTS.some((t) => t.tier === forceTier) ? forceTier : rollTier(null, settings).tier);

  const tierPool = speciesAll.filter((s) => s.tier === targetTier);
  let chosen = lockedSpecies || (tierPool.length ? pick(tierPool) : pick(speciesAll));

  // 1. Check Custom / Community Approved URL Pool FIRST (100% curated & clean!)
  const customPool = String(chosen.image_url || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s));
  if (customPool.length) {
    const pickedCustom = pickFreshUrl(customPool, recentUrls);
    if (pickedCustom) return { species: chosen, displayUrl: pickedCustom, rawUrl: pickedCustom };
  }

  // 2. Gather candidate real rodent photos (Stock/Reddit first because cleaner, then Alive-only iNaturalist, then Wikimedia)
  const sid = String(chosen.id || '').toLowerCase();
  const rawWikiField = String(chosen.wiki_category || '').trim();
  const isWikiCat = /^Category:/i.test(rawWikiField);
  const query = (rawWikiField && !isWikiCat)
    ? rawWikiField
    : (SPECIES_SEARCH[sid]?.[0] || chosen.name);
  const taxon = SPECIES_INAT_TAXON[sid] || null;
  const subDef = SPECIES_SUBREDDIT[sid] || null;

  const [stockUrls, redditUrls] = await Promise.all([
    fetchStockCandidates(query, recentUrls),
    fetchRedditCandidates(subDef, recentUrls),
  ]);

  let candidates = filterFreshUrls([...stockUrls, ...redditUrls], recentUrls);
  // Only fall back to wildlife/encyclopedia feeds when clean stock pools have < 5 candidates
  if (candidates.length < 5) {
    const [inatUrls, wikiUrls] = await Promise.all([
      fetchInatCandidates(taxon, recentUrls),
      fetchWikiCandidates(query, isWikiCat ? rawWikiField : null, recentUrls),
    ]);
    candidates = filterFreshUrls([...candidates, ...inatUrls, ...wikiUrls], recentUrls);
  }

  // 3. Strict Gemini Vision QA Filter (2 passes max so we NEVER post a dead/poop/dirty photo!)
  let rawPhoto = null;
  if (GEMINI_API_KEY && candidates.length) {
    const allowedForMatch = lockedSpecies ? [lockedSpecies] : (tierPool.length ? tierPool : [chosen]);
    const customModel = settings?.vision_model || null;

    // Pass 1: inspect first 5 candidates (strict 7/10)
    let verdict = await callGeminiVisionBatch(candidates.slice(0, 5), allowedForMatch, lockedSpecies, customModel, 7);

    // Pass 2: if all 5 were rejected, scan next 5 with a slightly softer 6/10 bar
    if (verdict?.rejectedAll && candidates.length > 5) {
      verdict = await callGeminiVisionBatch(candidates.slice(5, 10), allowedForMatch, lockedSpecies, customModel, 6);
    }

    // Save live diagnostic status into settings so staff.html shows real AI status!
    const diag = verdict?.ok
      ? `OK via ${verdict.model} (score ${verdict.score}/10: ${verdict.reason})`
      : verdict?.rejectedAll
        ? `Rejected dirty/bad batch via ${verdict.model} (${verdict.reason})`
        : `Error: ${verdict?.error || 'unknown'}`;
    setMeta('vision_diag', { text: diag, at: new Date().toISOString() }).catch(() => {});

    if (verdict?.ok && verdict.url) {
      rawPhoto = verdict.url;
      if (!lockedSpecies && verdict.species) chosen = verdict.species;
    }
    // Note: if vision explicitly rejected ALL batches as dead/dirty, rawPhoto stays null so we use the clean vector card instead of posting a gross/dead pic!
  } else if (!GEMINI_API_KEY && candidates.length) {
    rawPhoto = candidates[0];
  }

  // 4. Clean fallback vector card if all candidates were rejected or failed
  if (!rawPhoto) {
    const fb = animUrl(origin, { anim: 'rodent', name: chosen.name, tier: chosen.tier, cap: chosen.caption || '' });
    return { species: chosen, displayUrl: fb, rawUrl: fb };
  }

  // 5. Apply clean border + color/glitch grade ONLY for special FX species
  const fx = SPECIES_FX[String(chosen.id || '').toLowerCase()];
  if (fx) {
    const fxUrl = animUrl(origin, {
      anim: 'fx',
      fx,
      src: rawPhoto,
      name: chosen.name,
      tier: chosen.tier,
    });
    return { species: chosen, displayUrl: fxUrl, rawUrl: rawPhoto };
  }

  return { species: chosen, displayUrl: rawPhoto, rawUrl: rawPhoto };
}

async function spawnWildRodent(origin, channelId, { forceTier = null, forceSpeciesId = null } = {}) {
  const [speciesAll, emMap, settings] = await Promise.all([
    getSpeciesAll(),
    getAppEmojis(),
    getMeta('settings', { catch_channel_id: '', spawn_min_mins: 12, spawn_max_mins: 15, recent_imgs: [] }),
  ]);
  if (!speciesAll || !speciesAll.length) throw new Error('no rodent_species in db');

  const recentImgs = Array.isArray(settings.recent_imgs) ? settings.recent_imgs : [];
  const { species: chosen, displayUrl: imgUrl, rawUrl } = await resolveRodentSpawn(origin, speciesAll, recentImgs, settings, { forceTier, forceSpeciesId });
  const tierMeta = TIER_WEIGHTS.find((t) => t.tier === chosen.tier) || TIER_WEIGHTS[0];
  const spawnId = shortId();
  const realIdx = rand(0, 2);
  const decoys = ['Shoo', 'Poke', 'Ignore', 'Sneeze'].sort(() => Math.random() - 0.5).slice(0, 2);
  const realLabel = pick(['Grab!', 'Catch!', 'Snatch!']);

  let decCursor = 0;
  const buttons = [0, 1, 2].map((i) => ({
    type: 2,
    style: 2,
    label: i === realIdx ? realLabel : decoys[decCursor++],
    custom_id: `rc:${spawnId}:${i}`,
  }));

  const icon = emTxt(emMap, tierMeta.emojiKey, tierMeta.fb);
  const payload = buildV2Data({
    title: `${icon} A wild ${chosen.name} appeared!`,
    text: `**${tierMeta.tag}** | ${chosen.caption || 'quick, grab it before someone else does'}\nworth **${chips(chosen.sell_value)}** | hit the real grab button`,
    image: imgUrl,
    components: [{ type: 1, components: buttons }],
  });

  const res = await fetch(`https://discord.com/api/v10/channels/${encodeURIComponent(channelId)}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const msg = await res.json();
  if (!res.ok) throw new Error(`discord ${res.status}: ${msg?.message || 'failed to post spawn'}`);

  const nextRecent = [rawUrl, ...recentImgs.filter((u) => u !== rawUrl)].slice(0, 12);
  const minM = Math.max(5, Number(settings.spawn_min_mins || 12));
  const maxM = Math.max(minM, Number(settings.spawn_max_mins || 15));
  settings.recent_imgs = nextRecent;
  settings.next_spawn_at = new Date(Date.now() + rand(minM, maxM) * 60000).toISOString();

  await Promise.all([
    sb('rodent_spawns', {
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
    }),
    setMeta('settings', settings).catch(() => {}),
  ]);

  return { spawnId, species: chosen, messageId: msg.id, imageUrl: imgUrl };
}

// Checks for a real, live uncaught spawn in channelId.
// Auto-cleans ghost rows whose Discord message was deleted (404) or left behind before a newer catch!
async function findLiveWaitingSpawn(channelId) {
  const [openRows, latestCaughtRows] = await Promise.all([
    sb(`rodent_spawns?channel_id=eq.${encodeURIComponent(channelId)}&caught_by=is.null&select=id,message_id,species_name,tier,spawned_at,channel_id&order=spawned_at.desc&limit=5`),
    sb(`rodent_spawns?channel_id=eq.${encodeURIComponent(channelId)}&caught_by=not.is.null&select=caught_at&order=caught_at.desc&limit=1`),
  ]);
  if (!openRows || !openRows.length) return null;

  const lastCatchTs = latestCaughtRows && latestCaughtRows[0]?.caught_at
    ? new Date(latestCaughtRows[0].caught_at).getTime()
    : 0;

  let liveRow = null;
  for (const row of openRows) {
    const spTs = row.spawned_at ? new Date(row.spawned_at).getTime() : 0;
    // If someone already caught a newer rodent after this row, or it has no message_id, clear it
    if (!row.message_id || (lastCatchTs > 0 && spTs < lastCatchTs)) {
      sb(`rodent_spawns?id=eq.${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        body: { caught_by: 'expired', caught_by_name: 'auto-cleared old spawn', caught_at: new Date().toISOString() },
      }).catch(() => {});
      continue;
    }

    // Verify the Discord message still exists (auto-clear if deleted!)
    let exists = true;
    try {
      const r = await fetch(`https://discord.com/api/v10/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(row.message_id)}`, {
        headers: { Authorization: `Bot ${BOT_TOKEN}` },
        signal: AbortSignal.timeout(2500),
      });
      if (r.status === 404) exists = false;
    } catch {}

    if (!exists) {
      sb(`rodent_spawns?id=eq.${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        body: { caught_by: 'deleted', caught_by_name: 'message deleted', caught_at: new Date().toISOString() },
      }).catch(() => {});
      continue;
    }

    if (!liveRow) liveRow = row;
  }
  return liveRow;
}

let _lastPassiveCheck = 0;
async function maybePassiveSpawn(origin) {
  if (Date.now() - _lastPassiveCheck < 60_000) return;
  _lastPassiveCheck = Date.now();
  try {
    const settings = await getMeta('settings', { catch_channel_id: '', spawn_min_mins: 12, spawn_max_mins: 15, next_spawn_at: null }, 15000);
    const chId = settings.catch_channel_id || ENV_CATCH_CHANNEL;
    if (!chId) return;
    if (settings.next_spawn_at && Date.now() < new Date(settings.next_spawn_at).getTime()) return;
    const live = await findLiveWaitingSpawn(chId);
    if (live) return;
    await spawnWildRodent(origin, chId);
  } catch {}
}

async function stripBonusButton(channelId, messageId) {
  if (!channelId || !messageId) return;
  try {
    const r = await fetch(`https://discord.com/api/v10/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(messageId)}`, {
      headers: { Authorization: `Bot ${BOT_TOKEN}` },
    });
    if (!r.ok) return;
    const msg = await r.json();
    const comps = Array.isArray(msg.components) ? msg.components.filter((c) => {
      if (c.type !== 1) return true;
      return !(c.components || []).some((b) => String(b.custom_id || '').startsWith('bc:'));
    }) : [];
    await fetch(`https://discord.com/api/v10/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(messageId)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ flags: V2_FLAG, components: comps }),
    });
  } catch {}
}

async function grantRodentToUser(uid, uname, species, { catchMs = null, imageUrl = null, qty = 1 } = {}) {
  const [user, existingRows] = await Promise.all([
    getUser(uid, uname),
    sb(`user_rodents?user_id=eq.${encodeURIComponent(uid)}&species_id=eq.${encodeURIComponent(species.id)}&select=*`),
  ]);
  const existing = existingRows && existingRows[0];
  const isNew = !existing;

  if (existing) {
    const best = catchMs !== null ? (existing.best_ms ? Math.min(Number(existing.best_ms), catchMs) : catchMs) : existing.best_ms;
    await sb(`user_rodents?user_id=eq.${encodeURIComponent(uid)}&species_id=eq.${encodeURIComponent(species.id)}`, {
      method: 'PATCH',
      body: { count: Number(existing.count || 1) + qty, best_ms: best, last_image_url: imageUrl || existing.last_image_url },
    });
  } else {
    await sb('user_rodents', {
      method: 'POST',
      body: { user_id: uid, species_id: species.id, count: qty, best_ms: catchMs, last_image_url: imageUrl },
    });
  }

  const cfg = await getMeta('settings', { catch_bonus_pct: 12 }, 30000);
  const bonusPct = Math.max(0, Math.min(50, Number(cfg.catch_bonus_pct ?? 12))) / 100;
  const perCatch = bonusPct <= 0 ? 0 : Math.min(350, Math.max(8, Math.floor(Number(species.sell_value || 40) * bonusPct)));
  const bonus = perCatch * qty;
  const totalCatches = Number(user.total_catches || 0) + qty;
  const fastest = catchMs !== null ? (user.fastest_catch_ms ? Math.min(Number(user.fastest_catch_ms), catchMs) : catchMs) : user.fastest_catch_ms;
  const slowest = catchMs !== null ? (user.slowest_catch_ms ? Math.max(Number(user.slowest_catch_ms), catchMs) : catchMs) : user.slowest_catch_ms;
  const newWallet = Number(user.wallet || 0) + bonus;

  await saveUser(uid, {
    wallet: newWallet,
    total_catches: totalCatches,
    fastest_catch_ms: fastest,
    slowest_catch_ms: slowest,
    ...addDailyEarnPatch(user, 'catch', bonus),
  });

  const achIds = ['first_catch'];
  if (catchMs !== null && catchMs < 1000) achIds.push('fast_hands');
  if (totalCatches >= 25) achIds.push('catch_25');
  if (['epic', 'mythic', 'legendary', 'secret'].includes(species.tier)) achIds.push('epic_catch');
  if (['legendary', 'secret'].includes(species.tier)) achIds.push('legend_catch');
  if (species.id === 'capy_lord') achIds.push('capy_club');
  if (species.id === 'glitch_hamster') achIds.push('timeline_glitch');
  if (newWallet + Number(user.vault || 0) >= 10000) achIds.push('rich_10k');

  const statBump = {};
  if (catchMs !== null && catchMs < 2000) statBump.fast_catches = 1;
  const qEv = catchMs !== null ? (catchMs < 10000 ? 'fast_catch' : 'catch') : null;
  const xpGain = ['legendary', 'secret'].includes(species.tier) ? 220 : ['epic', 'mythic'].includes(species.tier) ? 130 : 65;
  const prog = await grantProgress(uid, user, { achIds, passXp: xpGain, passReason: `Caught ${species.name}`, statBump, questEvent: qEv, fresh: true });
  let scriptNotes = [];
  if (species.action_script) {
    const sr = await runBurrowScript(species.action_script, { origin: 'https://eutychus-jr.vercel.app', uid, uname, channelId: null }).catch(() => ({ notes: [] }));
    scriptNotes = sr.notes || [];
  }

  return { isNew, bonus, totalCatches, newWallet, unlocked: prog.unlocked, passInfo: prog.passInfo, completedQuests: prog.completedQuests || [], scriptNotes };
}

// ===== CAT-BOT-STYLE UNIFIED PROFILE HUB (/inventory, /zoo, /pass, /stats) =====
async function renderHubPayload(origin, viewerId, targetId, tab = 'zoo', page = 0, notice = '', preUser = null) {
  const safeTab = ['zoo', 'items', 'pass', 'ach', 'stats'].includes(tab) ? tab : 'zoo';
  const [user, ownedRows, allSpecies, emMap] = await Promise.all([
    preUser ? Promise.resolve(preUser) : getUser(targetId),
    sb(`user_rodents?user_id=eq.${encodeURIComponent(targetId)}&select=*`),
    getSpeciesAll(),
    getAppEmojis(),
  ]);

  const isOwner = viewerId === targetId;
  const ownedMap = Object.fromEntries((ownedRows || []).map((r) => [r.species_id, r]));
  const bag = user.items && typeof user.items === 'object' ? user.items : {};
  const haveAch = new Set(Array.isArray(user.achievements) ? user.achievements : []);
  const stats = user.stats && typeof user.stats === 'object' ? user.stats : {};
  const darkFlag = Number(user.karma || 0) <= -5 ? '1' : '0';
  const avTag = user.avatar_hash && user.avatar_hash.length <= 40 ? user.avatar_hash : '0';

  let profileVal = 0, dupeCount = 0, dupeVal = 0, totalRodents = 0;
  for (const s of (allSpecies || [])) {
    const o = ownedMap[s.id];
    if (o) {
      totalRodents += Number(o.count || 0);
      profileVal += Number(s.sell_value || 40) * Number(o.count || 0);
      if (Number(o.count) > 1) {
        dupeCount += Number(o.count) - 1;
        dupeVal += (Number(o.count) - 1) * Number(s.sell_value || 40);
      }
    }
  }

  const crateCount = Number(bag.mystery_crate || 0) + Number(bag.golden_crate || 0) + Number(bag.scratch_pack || 0);
  const rainCount = Number(bag.cheese_lure || 0) + Number(bag.rodent_rain || 0);
  const passXp = Number(user.pass_xp || 0);
  const pState = computePassState(passXp);
  const passLvl = pState.level;
  const passClaimed = Number(user.pass_claimed || 0);
  const unclaimed = Math.max(0, passLvl - passClaimed);

  const mkBtn = (label, id, active, emojiName, styleOverride = null) => {
    const b = { type: 2, style: styleOverride || (active ? 1 : 2), label, custom_id: id };
    const em = emBtn(emMap, emojiName);
    if (em) b.emoji = em;
    return b;
  };

  // Clean 2-row 3x2 mobile grid so ZERO labels ever get cut off with "..."!
  const topRow1 = {
    type: 1,
    components: [
      mkBtn('Zoo', `iv:${viewerId}:${targetId}:zoo:0:tab`, safeTab === 'zoo', 'mf_common'),
      mkBtn('Pass', `iv:${viewerId}:${targetId}:pass:0:tab`, safeTab === 'pass', 'mf_pass'),
      mkBtn('Badges', `iv:${viewerId}:${targetId}:ach:0:tab`, safeTab === 'ach', 'mf_trophy'),
    ],
  };
  const topRow2 = {
    type: 1,
    components: [
      mkBtn('Items', `iv:${viewerId}:${targetId}:items:0:tab`, safeTab === 'items', 'mf_crate'),
      mkBtn('Stats', `iv:${viewerId}:${targetId}:stats:0:tab`, safeTab === 'stats', 'mf_stats'),
      { type: 2, style: 2, label: 'Refresh', custom_id: `iv:${viewerId}:${targetId}:${safeTab}:${page}:ref` },
    ],
  };

  let bannerUrl = '';
  const containerKids = [];
  if (notice) containerKids.push({ type: 10, content: `> ${notice}` });

  const bottomBtns = [];

  if (safeTab === 'zoo') {
    const ownedSpecies = [...(allSpecies || [])]
      .filter((s) => ownedMap[s.id])
      .sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier) || b.power - a.power);

    bannerUrl = animUrl(origin, {
      anim: 'inv', tab: 'zoo', n: user.username || 'member', dark: darkFlag,
      disc: String(ownedSpecies.length), tot: String((allSpecies || []).length),
      cat: String(user.total_catches || 0), val: String(profileVal), fast: fmtMs(user.fastest_catch_ms),
    });

    const perPage = 10;
    const maxPage = Math.max(0, Math.ceil(ownedSpecies.length / perPage) - 1);
    const p = Math.max(0, Math.min(maxPage, Number(page || 0)));
    const slice = ownedSpecies.slice(p * perPage, p * perPage + perPage);

    let gridText = 'no rodents caught yet. grab wild spawns in the catch channel or open crates from `/shop`!';
    if (slice.length) {
      const pairs = [];
      for (let i = 0; i < slice.length; i += 2) {
        const fmtOne = (s) => {
          const tm = TIER_WEIGHTS.find((t) => t.tier === s.tier) || TIER_WEIGHTS[0];
          return `${emTxt(emMap, tm.emojiKey, tm.fb)} **${s.name}** x${ownedMap[s.id].count}`;
        };
        const left = fmtOne(slice[i]);
        const right = slice[i + 1] ? `   |   ${fmtOne(slice[i + 1])}` : '';
        pairs.push(left + right);
      }
      gridText = pairs.join('\n');
    }

    containerKids.push({
      type: 10,
      content: `Slowest catch: **${fmtMs(user.slowest_catch_ms)}** | Wallet: **${chips(user.wallet)}** | Packs: **${crateCount}** | Lures: **${rainCount}**\n\n${gridText}`,
    });

    const innerBtns = [
      { type: 2, style: 2, label: 'Wallet', custom_id: `cv:wallet:${targetId}:${avTag}` },
      { type: 2, style: 2, label: 'Rankings', custom_id: `rk:rodents:${targetId}` },
    ];
    if (isOwner && dupeCount > 0) {
      innerBtns.push({ type: 2, style: 4, label: `Sell ${dupeCount} dupes (+${num(dupeVal)})`, custom_id: `zsell:${targetId}` });
    }
    containerKids.push({ type: 1, components: innerBtns });

    if (maxPage > 0) {
      bottomBtns.push(
        { type: 2, style: 2, label: '◀ Prev', custom_id: `iv:${viewerId}:${targetId}:zoo:${Math.max(0, p - 1)}:prev`, disabled: p <= 0 },
        { type: 2, style: 2, label: `${p + 1}/${maxPage + 1}`, custom_id: `iv:${viewerId}:${targetId}:zoo:${p}:noop`, disabled: true },
        { type: 2, style: 2, label: 'Next ▶', custom_id: `iv:${viewerId}:${targetId}:zoo:${Math.min(maxPage, p + 1)}:next`, disabled: p >= maxPage },
      );
    }
  } else if (safeTab === 'pass') {
    const nextLvl = passClaimed + 1;
    const rewardDesc = (lvl) => {
      if (lvl % 5 === 0) return 'Golden Crate + 500 CC';
      if (lvl % 3 === 0) return 'Scratch Pack + 300 CC';
      if (lvl % 2 === 0) return 'Burrow Crate + 250 CC';
      return 'Cheese Lure + 200 CC';
    };
    bannerUrl = animUrl(origin, {
      anim: 'inv', tab: 'pass', n: user.username || 'member',
      lvl: String(passLvl), xp: String(pState.inLvl), max: String(pState.need),
      uncl: String(unclaimed), ttl: pState.title, nxt: rewardDesc(nextLvl),
    });
    const activeQuests = ensureUserQuests(stats);
    const questLines = activeQuests.map((q) => `• ${q.label} (**${q.progress || 0}/${q.target}**) -> **+${q.xp} XP**`).join('\n');
    const passText = [
      `Passive skill: **@${pState.title}** (+${Math.round((pState.passiveMult - 1) * 100)}% passive bonus on /earn)`,
      unclaimed > 0
        ? `You have **${unclaimed} unclaimed Rat Pass reward${unclaimed > 1 ? 's' : ''}** ready!`
        : `Need **${num(pState.need - pState.inLvl)} more XP** to hit Level ${passLvl + 1}.`,
      '',
      '**Active Rat Pass Quests:**',
      questLines,
    ].join('\n');
    containerKids.push({ type: 10, content: passText });
    if (isOwner && unclaimed > 0) {
      containerKids.push({
        type: 1,
        components: [{ type: 2, style: 3, label: `Claim Lvl ${nextLvl}`, custom_id: `pclaim:${targetId}` }],
      });
    }
  } else if (safeTab === 'ach') {
    const hiddenFound = ACHIEVEMENTS.filter((a) => a.hidden && haveAch.has(a.id)).length;
    bannerUrl = animUrl(origin, {
      anim: 'inv', tab: 'ach', n: user.username || 'member', dark: darkFlag,
      u: String(haveAch.size), t2: String(ACHIEVEMENTS.length), h: String(hiddenFound),
    });
    const perPage = 10;
    const maxPage = Math.max(0, Math.ceil(ACHIEVEMENTS.length / perPage) - 1);
    const p = Math.max(0, Math.min(maxPage, Number(page || 0)));
    const slice = ACHIEVEMENTS.slice(p * perPage, p * perPage + perPage);
    const lines = slice.map((a) => {
      const got = haveAch.has(a.id);
      if (a.hidden && !got) return '`[SECRET]` **???** | *hidden badge*';
      return `${got ? '✅' : '⬜'} **${a.name}**${a.hidden ? ' *(secret)*' : ''} | ${a.desc}`;
    }).join('\n');

    containerKids.push({ type: 10, content: lines });
    bottomBtns.push(
      { type: 2, style: 2, label: '◀ Prev', custom_id: `iv:${viewerId}:${targetId}:ach:${Math.max(0, p - 1)}:prev`, disabled: p <= 0 },
      { type: 2, style: 2, label: `${p + 1}/${maxPage + 1}`, custom_id: `iv:${viewerId}:${targetId}:ach:${p}:noop`, disabled: true },
      { type: 2, style: 2, label: 'Next ▶', custom_id: `iv:${viewerId}:${targetId}:ach:${Math.min(maxPage, p + 1)}:next`, disabled: p >= maxPage },
    );
  } else if (safeTab === 'stats') {
    const discovered = (allSpecies || []).filter((s) => ownedMap[s.id]).length;
    const dayLog = (user.daily_earn_log && user.daily_earn_log[todayKey()]) || {};
    const earnT = Number(dayLog.earn || 0);
    const shadyT = Number(dayLog.shady || 0);
    const catchT = Number(dayLog.catch || 0);
    const otherT = Number(dayLog.crates || 0) + Number(dayLog.market || 0);
    const todayTotal = earnT + shadyT + catchT + otherT;

    const econ = await getEconomyIndex();
    const fat = fatigueInfo(user);
    bannerUrl = animUrl(origin, {
      anim: 'inv', tab: 'stats', n: user.username || 'member', dark: darkFlag,
      td: String(todayTotal), et: String(earnT), st: String(shadyT), ct: String(catchT), ot: String(otherT),
      cpi: `${econ.cpi.toFixed(2)}x`,
    });

    const stLines = [
      `**Career Stats**`,
      `• Rodents caught: **${num(user.total_catches || 0)}** (${discovered}/${(allSpecies || []).length} species)`,
      `• Fastest catch: **${fmtMs(user.fastest_catch_ms)}** | Slowest: **${fmtMs(user.slowest_catch_ms)}**`,
      `• Bonus puzzles solved: **${num(stats.bonus_wins || 0)}** | Packs opened: **${num(stats.packs_opened || 0)}**`,
      `• Roulette wins: **${num(stats.roulette_wins || 0)}** | Casino spins: **${num(stats.casino_plays || 0)}** | Duels won: **${num(stats.duel_wins || 0)}**`,
      `• Shop buys: **${num(stats.buys || 0)}** | Grind efficiency: **${Math.round(fat.mult * 100)}%** | Server CPI: **${econ.cpi.toFixed(2)}x**`,
      `• Word streak: **${user.word_clean_streak || 0}/10** | Count streak: **${user.count_clean_streak || 0}/15**`,
    ].join('\n');
    containerKids.push({ type: 10, content: stLines });
  } else {
    // ITEMS TAB
    const gearTotal = Number(user.padlocks || 0) + Number(user.lucky_crumbs || 0) + Number(user.fake_alibis || 0) + Number(user.bolt_cutters || 0) + Number(user.loaded_dice || 0) + Number(user.tax_dodges || 0);
    bannerUrl = animUrl(origin, {
      anim: 'inv', tab: 'items', n: user.username || 'member', dark: darkFlag,
      w: String(user.wallet || 0), v: String(user.vault || 0),
      gr: String(gearTotal), cr: String(crateCount), lu: String(rainCount),
    });

    const customShopItems = await sb('shop_items?select=id,name,description,effect_key,action_script&limit=60');
    const customMap = {};
    for (const si of (customShopItems || [])) {
      if (String(si.effect_key || '').startsWith('item:')) {
        customMap[si.effect_key.slice(5)] = { name: si.name, desc: si.description || 'custom item' };
      }
    }
    const usableList = Object.entries(bag)
      .filter(([, cnt]) => Number(cnt || 0) > 0)
      .map(([k, cnt]) => {
        const meta = USABLE_ITEMS[k] || customMap[k] || { name: k, desc: 'custom item' };
        return { key: k, count: Number(cnt), ...meta };
      });
    const gearLines = [
      `padlocks: **${user.padlocks || 0}** | decoys: **${user.decoy_traps || 0}** | crumbs: **${user.lucky_crumbs || 0}** | alibis: **${user.fake_alibis || 0}**`,
      `bolt cutters: **${user.bolt_cutters || 0}** | loaded dice: **${user.loaded_dice || 0}** | tax dodges: **${user.tax_dodges || 0}**`,
    ];
    if (user.magnet_until && new Date(user.magnet_until).getTime() > Date.now()) {
      gearLines.push(`cheese magnet (+15% /earn): **${fmtWait(new Date(user.magnet_until).getTime() - Date.now())}** left`);
    }
    if (user.ghost_cloak_until && new Date(user.ghost_cloak_until).getTime() > Date.now()) {
      gearLines.push(`ghost cloak active (**${fmtWait(new Date(user.ghost_cloak_until).getTime() - Date.now())}** left)`);
    }
    const usableTxt = usableList.length
      ? usableList.map((u) => `**${u.name}** x${u.count} | ${u.desc}`).join('\n')
      : 'no crates, packs, or silly items yet. grab some in `/shop`.';
    containerKids.push({
      type: 10,
      content: `**Passive Gear**\n${gearLines.join('\n')}\n\n**Usable Packs and Items**\n${usableTxt}`,
    });
    if (isOwner && usableList.length) {
      containerKids.push({
        type: 1,
        components: usableList.slice(0, 5).map((u) => ({
          type: 2,
          style: 3,
          label: `Use ${u.name.split(' ')[0]}`,
          custom_id: `ivu:${targetId}:${u.key}`,
        })),
      });
    }
  }

  const outComps = [topRow1, topRow2];
  if (bannerUrl) outComps.push({ type: 12, items: [{ media: { url: bannerUrl } }] });
  outComps.push({ type: 17, components: containerKids });
  if (bottomBtns.length) outComps.push({ type: 1, components: bottomBtns });

  return {
    flags: V2_FLAG,
    components: sanitizeV2Components(outComps),
  };
}

// ===== /HELP TABBED MEMBER GUIDE (Plain casual language, zero em dashes!) =====
function buildHelpPayload(viewerId, tab = 'start') {
  const safe = ['start', 'catch', 'games', 'shop', 'zoo'].includes(tab) ? tab : 'start';
  const bodies = {
    start: [
      '## Welcome to Eutychus Jr.',
      'Your currency here is **cheese chips**. Catch wild rodents, build a 3-rodent squad, play quick games, or trade cheese stocks.',
      '',
      '• `/chips` opens your animated wallet card or live cheese market graph',
      '• `/rankings` shows the **Burrow Rankings** (Richest, Most Rodents, Fastest Catch, Top Squads)',
      '• `/inventory` opens your full profile hub (Zoo, Rat Pass, Badges, Items, Stats)',
      '• `/wrapped` shows your private multi-page recap with server percentiles & Rat Pass chart',
      '• `/vault` keeps your cheese chips safe from robbers | `/pay` sends chips (5% tax)',
      '• `/luck` lets you cheer a friend (+1 Lucky Charm) or playfully jinx a rival (4h cd)',
    ].join('\n'),
    catch: [
      '## Wild Rodents, Quests & Community Photos',
      'Wild rodents drop in the catch channel and wait until someone grabs them.',
      '',
      '• Tap the **real grab button** fast! Catching gives bonus cheese chips, and sometimes triggers a **Lucky Double** (2 copies at once!)',
      '• Rare catches can drop a **20-second Bonus Puzzle** for extra copies, chips, and crate chances',
      '• `/catalogue` shows every species, live spawn %, value, and server count | `/last` checks the latest catch',
      '• `/pass` shows your **Rat Pass** level, **3 active quests** (+150..220 XP each), and claimable rewards',
      '• `/submit` lets you upload funny or clean rodent pics for any species (+500 cheese chips when staff approves!)',
      '• `/fake` drops a fake spawn to troll the channel (10m cd)',
    ].join('\n'),
    games: [
      '## Bright Side (`/earn`) vs Shady Side (`/shady`)',
      'Cooldowns start the moment you open a game (no rerolling), and speed quizzes render as non-copyable cards.',
      '',
      '**Bright Side (`/earn`):**',
      '• `daily` (24h), `burrow` (24h passive), `work` (6h), `forage` (4h)',
      '• `dig` (3x3 grid), `haggle` (stall), `kitchen` (**15s memory rush** - ticket hides after step 1!) *(3h shared)*',
      '• `trivia` (**8s**, 20,000+ non-repeating questions), `math` (**10s**, 6 styles), `unscramble` (**12s**, 160+ words) *(4h shared)*',
      '',
      '**Shady Side (`/shady`):**',
      '• `crime` (6h), `rob` (12h), `heist` (1-4p Split or Snitch, 12h), `duel` (1v1 Mousetrap bet, 5m cd)',
      '• `blackjack`, `cups`, `safecrack` (45s timer) *(2h shared)*',
      '• `roulette` (Red/Black 2x, Green 0 = 14x), `coinflip`, `dice`, `slots`, `mousetrap` *(2h shared)*',
    ].join('\n'),
    shop: [
      '## Shop, Interactive Crates & Cheese Stocks',
      '• `/shop` has **Gear**, **Bait & Packs**, **Silly**, and **Alley (Black Market)** (prices adjust with server CPI & repeat buys)',
      '• **Burrow Crates** open interactively in `/inventory` - tap to roll upgrades (**Wooden -> Bronze -> Silver -> Gold -> Golden Hamster**) for higher guaranteed rarity!',
      '• **Golden Hamster Crates** start at Gold tier (Epic+ guaranteed)',
      '• **Lucky Scratch Packs** give a 6-tile foil card for chips, rodents, and extra crates',
      '• `/market` trades 4 hourly Cheese Stocks (**Crumb Coin, Aged Gouda, Lab Cheddar, Sewer Gold**)',
    ].join('\n'),
    zoo: [
      '## Rodent Zoo, Duplicate Power & Squads',
      '• `/zoo` shows your caught rodents, reflex times, and a button to sell duplicates while keeping 1 of each',
      '• **Duplicate Power Boost:** Keeping extra copies of a species boosts its **Squad Power by +5% per dupe** (up to **+30%**)! Sell dupes for quick chips, or keep them to build a stronger team',
      '• `/squad auto` equips your 3 strongest rodents (or `/squad equip` for custom slots 1-3)',
      '• `/squad expedition` sends your squad out every **4h** for chips scaled to Squad Power + crate drops',
      '• `/squad battle member:@user` clashes squads every **2h** (+40 CC winner bonus)',
      '• `/gift member:@user species:id` gifts a duplicate rodent (2+ owned) to a friend',
    ].join('\n'),
  };

  const tabs = [
    { id: 'start', label: 'Start' },
    { id: 'catch', label: 'Catch & Pass' },
    { id: 'games', label: 'Games' },
    { id: 'shop', label: 'Shop & Stocks' },
    { id: 'zoo', label: 'Zoo & Squad' },
  ];

  return {
    flags: V2_FLAG,
    components: sanitizeV2Components([
      { type: 1, components: tabs.map((t) => ({ type: 2, style: t.id === safe ? 1 : 2, label: t.label, custom_id: `hlp:${viewerId}:${t.id}` })) },
      { type: 17, components: [{ type: 10, content: bodies[safe] }] },
    ]),
  };
}

// ===== PAGINATED /SHOP BUILDER =====
async function renderShopPayload(origin, uid, cat = 'gear', page = 0, notice = '', preUser = null) {
  const safeCat = ['gear', 'rodent', 'silly', 'blackmarket', 'roles'].includes(cat) ? cat : 'gear';
  const [items, user, crown, econ] = await Promise.all([
    sb(`shop_items?enabled=eq.true&category=eq.${encodeURIComponent(safeCat)}&order=sort_order.asc,price.asc`),
    preUser ? Promise.resolve(preUser) : getUser(uid),
    getMeta('crown', { holder_id: null, holder_name: null, price: 8000 }, 15000),
    getEconomyIndex(),
  ]);

  // Auto-restock any out-of-stock items whose restock timer has passed
  const list = items || [];
  for (const it of list) {
    if (Number(it.stock) === 0 && Number(it.restock_qty || 0) > 0 && Number(it.restock_hours || 0) > 0) {
      const last = it.last_restock_at ? new Date(it.last_restock_at).getTime() : 0;
      if (Date.now() - last >= Number(it.restock_hours) * 3600e3) {
        it.stock = Number(it.restock_qty);
        sb(`shop_items?id=eq.${encodeURIComponent(it.id)}`, {
          method: 'PATCH',
          body: { stock: it.stock, last_restock_at: new Date().toISOString() },
        }).catch(() => {});
      }
    }
  }

  const perPage = 4;
  const maxPage = Math.max(0, Math.ceil(list.length / perPage) - 1);
  const p = Math.max(0, Math.min(maxPage, Number(page || 0)));
  const slice = list.slice(p * perPage, p * perPage + perPage);

  const resolvePrice = (it) => {
    if (it.effect_key === 'crown') return Math.max(8000, Number(crown.price || 8000));
    if (it.effect_key === 'burrow_upgrade') {
      const next = BURROWS[Number(user.burrow_level || 0) + 1];
      return next ? next.price : 0;
    }
    return calcDynamicPrice(it.price, user, it.id, econ);
  };

  const lines = slice.length
    ? slice.map((it, i) => {
        const pr = resolvePrice(it);
        const stockStr = Number(it.stock) < 0 ? '' : Number(it.stock) === 0 ? ' [SOLD OUT]' : ` [${it.stock} left]`;
        const priceStr = it.effect_key === 'burrow_upgrade' && pr === 0 ? 'MAXED' : chips(pr);
        const extra = it.effect_key === 'crown' && crown.holder_name ? ` (held by ${crown.holder_name})` : '';
        const roleNote = it.effect_key === 'role' && !it.role_id ? ' *(role ID not set yet)*' : '';
        return `**${i + 1}. ${it.name}** | **${priceStr}**${stockStr}\n${it.description}${extra}${roleNote}`;
      }).join('\n\n')
    : 'nothing on this shelf yet. admins can add items from the staff page.';

  const roleRows = await sb('shop_items?enabled=eq.true&category=eq.roles&select=id&limit=1');
  const catTabs = [
    { id: 'gear', label: 'Gear' },
    { id: 'rodent', label: 'Bait' },
    { id: 'silly', label: 'Silly' },
    { id: 'blackmarket', label: 'Alley' },
    ...(roleRows && roleRows.length ? [{ id: 'roles', label: 'Roles' }] : []),
  ];

  const components = [{
    type: 1,
    components: catTabs.map((t) => ({ type: 2, style: t.id === safeCat ? 1 : 2, label: t.label, custom_id: `sh:${uid}:${t.id}:0:tab` })),
  }];

  if (slice.length) {
    components.push({
      type: 1,
      components: slice.map((it, i) => {
        const pr = resolvePrice(it);
        const soldOut = Number(it.stock) === 0 || (it.effect_key === 'burrow_upgrade' && pr === 0);
        return { type: 2, style: soldOut ? 2 : 3, label: `Buy #${i + 1}`, custom_id: `shb:${uid}:${it.id}:${safeCat}:${p}`, disabled: soldOut };
      }),
    });
  }

  components.push({
    type: 1,
    components: [
      { type: 2, style: 2, label: '◀ Prev', custom_id: `sh:${uid}:${safeCat}:${Math.max(0, p - 1)}:prev`, disabled: p <= 0 },
      { type: 2, style: 2, label: `${p + 1}/${maxPage + 1}`, custom_id: `sh:${uid}:${safeCat}:${p}:noop`, disabled: true },
      { type: 2, style: 2, label: 'Next ▶', custom_id: `sh:${uid}:${safeCat}:${Math.min(maxPage, p + 1)}:next`, disabled: p >= maxPage },
    ],
  });

  return buildV2Data({
    image: animUrl(origin, { anim: 'shopview', cat: safeCat, w: String(user.wallet || 0), pg: String(p + 1), mp: String(maxPage + 1), cpi: `${econ.cpi.toFixed(2)}x` }),
    text: `${notice ? `> ${notice}\n\n` : ''}${lines}`,
    components,
  });
}

// ===== GAME COMPONENT HELPERS =====
function drawDeck() {
  const suits = ['S', 'H', 'D', 'C'], ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const deck = [];
  for (const s of suits) for (const r of ranks) deck.push(`${r}${s}`);
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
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
      const idx = start + off, isOpen = opened.includes(idx), isRock = rocks.includes(idx);
      let label = `Plot ${idx + 1}`, style = 2;
      if (isOpen && isRock) { label = 'ROCK'; style = 4; }
      else if (isOpen) { label = 'Cheese'; style = 3; }
      else if (done && isRock) { label = 'Rock'; style = 4; }
      return { type: 2, style, label, custom_id: `dig:${gameId}:${idx}`, disabled: done || isOpen };
    }),
  });
  const pot = DIG_REWARDS[Math.min(DIG_REWARDS.length - 1, opened.filter((i) => !rocks.includes(i)).length)];
  const rows = [makeRow(0), makeRow(3), makeRow(6)];
  if (!done) rows.push({ type: 1, components: [{ type: 2, style: 1, label: pot > 0 ? `Cash Out (${pot} cheese chips)` : 'Dig a plot first', custom_id: `digc:${gameId}`, disabled: pot <= 0 }] });
  return rows;
}

function scratchComponents(gameId, state, done = false) {
  const rev = state.rev || [];
  const mk = (i) => ({
    type: 2,
    style: rev.includes(i) ? 3 : 2,
    label: rev.includes(i) || done ? (state.prizes[i] || 'Done').replace(' CC', '') : `Foil #${i + 1}`,
    custom_id: `scr:${gameId}:${i}`,
    disabled: done || rev.includes(i),
  });
  return [
    { type: 1, components: [mk(0), mk(1), mk(2)] },
    { type: 1, components: [mk(3), mk(4), mk(5)] },
  ];
}

function safeComponents(gameId, state, done = false) {
  if (done) return [];
  const cur = state.cur || [];
  return [
    { type: 1, components: [1, 2, 3, 4].map((d) => ({ type: 2, style: cur.includes(d) ? 1 : 2, label: String(d), custom_id: `sf:${gameId}:${d}`, disabled: cur.includes(d) })) },
    { type: 1, components: [{ type: 2, style: 4, label: 'Clear', custom_id: `sfc:${gameId}`, disabled: cur.length === 0 }] },
  ];
}

function duelBoardComponents(duel, done = false) {
  const opened = Array.isArray(duel.opened) ? duel.opened : [];
  const makeBtn = (i) => {
    const isOpen = opened.includes(i), isTrap = i === Number(duel.trap_idx);
    let label = `Box ${i + 1}`, style = 2;
    if (isOpen && isTrap) { label = 'SNAP'; style = 4; }
    else if (isOpen) { label = 'Safe'; style = 3; }
    else if (done && isTrap) { label = 'Trap'; style = 4; }
    return { type: 2, style, label, custom_id: `dbox:${duel.id}:${i}`, disabled: done || isOpen };
  };
  return [
    { type: 1, components: [makeBtn(0), makeBtn(1), makeBtn(2)] },
    { type: 1, components: [makeBtn(3), makeBtn(4), makeBtn(5)] },
  ];
}

async function playRouletteSpin(origin, uid, uname, user, bet, rawPick, emMap, isButton = false) {
  const wait = cdLeft(user, 'cd_casino');
  if (wait > 0) return reply(`next casino bet in **${fmtWait(wait)}**.`, { ephemeral: true });
  const wallet = Number(user.wallet), karma = Number(user.karma);
  if (wallet < bet) return reply(`only have **${chips(wallet)}**.`, { ephemeral: true });

  const guess = ['red', 'black', 'green'].includes(rawPick) ? rawPick : 'red';
  const hasLoaded = Number(user.loaded_dice || 0) > 0;
  let landedNum = rand(0, 36);
  const numColor = (n) => (n === 0 ? 'green' : n % 2 === 0 ? 'black' : 'red');
  if (hasLoaded && numColor(landedNum) !== guess && Math.random() < 0.25) {
    if (guess === 'green') landedNum = 0;
    else landedNum = guess === 'red' ? 17 : 20;
  }
  const landedCol = numColor(landedNum);
  const won = landedCol === guess;
  const payout = won ? (guess === 'green' ? bet * 14 : bet * 2) : 0;
  const diff = payout - bet;
  const newWallet = wallet - bet + payout;

  await saveUser(uid, {
    wallet: newWallet,
    karma: karma - 1,
    cd_casino: new Date().toISOString(),
    ...(hasLoaded ? { loaded_dice: Number(user.loaded_dice) - 1 } : {}),
    ...(diff > 0 ? addDailyEarnPatch(user, 'shady', diff) : {}),
  });

  const achIds = ['gambler'];
  const statBump = { casino_plays: 1 };
  if (won) {
    achIds.push('roulette_win');
    statBump.roulette_wins = 1;
    const prevWins = Number(user.stats?.roulette_wins || 0) + 1;
    if (guess === 'green' || prevWins >= 3) achIds.push('roulette_prodigy');
  }
  if (newWallet === 0) achIds.push('zero_crumbs');
  const prog = await grantProgress(uid, user, { achIds, passXp: won ? 65 : 20, passReason: won ? 'Won at the Roulette Table' : 'Spun the Roulette Wheel', statBump, questEvent: won ? 'casino_win' : null });

  const btns = [{
    type: 1,
    components: [
      { type: 2, style: 1, label: `Spin Again (${num(bet)} on ${guess})`, custom_id: `rl:${uid}:${guess}:${bet}` },
      ...(won ? [{ type: 2, style: 2, label: 'Stash in Vault', custom_id: `dep:${uid}` }] : []),
    ],
  }];
  const msg = `${hasLoaded ? '(loaded dice) ' : ''}ball landed on **${landedNum} ${landedCol.toUpperCase()}** | wallet: **${chips(newWallet)}**`;
  const opts = {
    image: animUrl(origin, { anim: 'roulette', n: String(landedNum), c: landedCol, p: guess, w: won ? '1' : '0', d: String(diff) }),
    components: btns,
    extras: makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo),
  };
  return isButton ? updateMsg(msg, opts) : reply(msg, opts);
}

async function resolveHeistSplit(origin, heist, emMap) {
  const members = Array.isArray(heist.members) ? heist.members : [];
  const choices = heist.choices || {}, pot = Number(heist.pot);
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
      await grantProgress(m.id, u, { achIds: ['vault_cracker'], passXp: 90, passReason: 'Clean Vault Heist' });
    }));
    return updateMsg(`clean split! ${members.map((m) => `<@${m.id}>`).join(', ')} each took **+${chips(share)}**.`, {
      image: animUrl(origin, { anim: 'heist', k: 'VAULT HEIST', w: '1', d: String(share), sub: 'clean crew split' }),
      components: [],
    });
  }

  if (snitches.length === 1) {
    const rat = snitches[0], stolen = Math.round(pot * 0.75);
    const ratUser = await getUser(rat.id, rat.name);
    await saveUser(rat.id, { wallet: Number(ratUser.wallet) + stolen, karma: Number(ratUser.karma) - 8, cd_heist: nowIso, ...(rat.crumb && Number(ratUser.lucky_crumbs) > 0 ? { lucky_crumbs: Number(ratUser.lucky_crumbs) - 1 } : {}) });
    await grantProgress(rat.id, ratUser, { achIds: ['vault_cracker'], passXp: 90, passReason: 'Vault Heist Snitch' });
    let betrayedExtras = [];
    await Promise.all(honest.map(async (m) => {
      const u = await getUser(m.id, m.name);
      const alibi = Number(u.fake_alibis) > 0;
      const fine = Math.min(Number(u.wallet), alibi ? 60 : 120);
      await saveUser(m.id, { wallet: Number(u.wallet) - fine, karma: Number(u.karma) - 1, cd_heist: nowIso, ...(alibi ? { fake_alibis: Number(u.fake_alibis) - 1 } : {}), ...(m.crumb && Number(u.lucky_crumbs) > 0 ? { lucky_crumbs: Number(u.lucky_crumbs) - 1 } : {}) });
      const pr = await grantProgress(m.id, u, { achIds: ['betrayed'] });
      if (pr.unlocked.length && !betrayedExtras.length) betrayedExtras = makeAchPopupContainers(origin, m.id, m.name || 'member', pr.unlocked, null);
    }));
    return updateMsg(`<@${rat.id}> snitched and bolted with **+${chips(stolen)}**! ${honest.map((m) => `<@${m.id}>`).join(', ')} paid bail.`, {
      image: animUrl(origin, { anim: 'heist', k: 'BETRAYAL', w: '1', d: String(stolen), sub: `${rat.name} took the bag` }),
      components: [{ type: 1, components: [{ type: 2, style: 4, label: 'Put 200 Bounty on Snitch', custom_id: `bty:any:${rat.id}` }] }],
      extras: betrayedExtras,
    });
  }

  await Promise.all(members.map(async (m) => {
    const u = await getUser(m.id, m.name);
    const alibi = Number(u.fake_alibis) > 0;
    const fine = Math.min(Number(u.wallet), alibi ? 110 : 220);
    await saveUser(m.id, { wallet: Number(u.wallet) - fine, karma: Number(u.karma) - 4, cd_heist: nowIso, ...(alibi ? { fake_alibis: Number(u.fake_alibis) - 1 } : {}), ...(m.crumb && Number(u.lucky_crumbs) > 0 ? { lucky_crumbs: Number(u.lucky_crumbs) - 1 } : {}) });
  }));
  return updateMsg(`${snitches.map((m) => `<@${m.id}>`).join(' & ')} all snitched at once. whole crew paid bail.`, {
    image: animUrl(origin, { anim: 'heist', k: 'VAULT HEIST', w: '0', d: '-220', sub: 'everyone snitched' }),
    components: [],
  });
}

// ===== GET HANDLER: Register Commands & Auto-Spawn Cron (NEVER EXPIRES WAITING SPAWN!) =====
const NO_CACHE = { 'Cache-Control': 'no-store, no-cache, must-revalidate' };

export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);

  if (searchParams.has('spawn')) {
    const provided = (searchParams.get('spawn') || '').trim();
    if (!SETUP_SECRET) {
      return Response.json({ ok: false, error: 'JR_SETUP_SECRET is not set in Vercel env vars' }, { status: 500, headers: NO_CACHE });
    }
    if (provided !== SETUP_SECRET) {
      return Response.json({ ok: false, error: 'wrong spawn secret in URL (must match JR_SETUP_SECRET in Vercel)' }, { status: 401, headers: NO_CACHE });
    }
    try {
      const community = await runCommunityTick(origin).catch((e) => ({ error: e.message }));
      const settings = await getMeta('settings', { catch_channel_id: '', spawn_min_mins: 12, spawn_max_mins: 15, next_spawn_at: null });
      const channelId = (searchParams.get('channel') || settings.catch_channel_id || ENV_CATCH_CHANNEL || '').trim();
      if (!channelId) {
        return Response.json({ ok: false, error: 'no catch_channel_id configured (run /admin setcatch or set on staff page)' }, { status: 400, headers: NO_CACHE });
      }

      const force = searchParams.get('force') === '1';
      if (!force) {
        const live = await findLiveWaitingSpawn(channelId);
        if (live) {
          return Response.json({
            ok: true,
            skipped: 'waiting rodent is still uncaught in channel',
            channel_id: channelId,
            waiting_species: live.species_name,
            waiting_message_id: live.message_id,
            spawned_at: live.spawned_at,
            community,
          }, { headers: NO_CACHE });
        }
        if (settings.next_spawn_at && Date.now() < new Date(settings.next_spawn_at).getTime()) {
          const minsLeft = Math.ceil((new Date(settings.next_spawn_at).getTime() - Date.now()) / 60000);
          return Response.json({
            ok: true,
            skipped: `next spawn in ${minsLeft}m`,
            channel_id: channelId,
            mins_left: minsLeft,
            next_spawn_at: settings.next_spawn_at,
            community,
          }, { headers: NO_CACHE });
        }
      }

      const spawned = await spawnWildRodent(origin, channelId, {
        forceTier: searchParams.get('tier') || null,
        forceSpeciesId: searchParams.get('species') || null,
      });
      const updatedSettings = await getMeta('settings', { spawn_min_mins: 12, spawn_max_mins: 15, next_spawn_at: null });
      return Response.json({
        ok: true,
        spawned: spawned.species.name,
        tier: spawned.species.tier,
        id: spawned.spawnId,
        channel_id: channelId,
        message_id: spawned.messageId,
        next_spawn_at: updatedSettings.next_spawn_at,
        community,
      }, { headers: NO_CACHE });
    } catch (err) {
      return Response.json({ ok: false, error: err.message }, { status: 500, headers: NO_CACHE });
    }
  }

  if (searchParams.has('visiontest')) {
    if (!SETUP_SECRET || (searchParams.get('visiontest') || '').trim() !== SETUP_SECRET) {
      return Response.json({ ok: false, error: 'unauthorized' }, { status: 401, headers: NO_CACHE });
    }
    if (!GEMINI_API_KEY) {
      return Response.json({ ok: false, error: 'GEMINI_API_KEY is NOT set in Vercel Environment Variables yet!' }, { status: 400, headers: NO_CACHE });
    }
    try {
      const settings = await getMeta('settings', {});
      const model = (searchParams.get('model') || settings.vision_model || GEMINI_VISION_MODEL || 'gemini-helium').trim();
      let sourceUsed = 'Unsplash/Pixabay';
      let testUrls = await fetchStockCandidates('cute hamster', []);
      if (!testUrls.length) {
        sourceUsed = 'iNaturalist (clean backup)';
        testUrls = await fetchInatCandidates('Sciurus carolinensis', []);
      }
      if (!testUrls.length) {
        sourceUsed = 'Wikimedia Commons';
        testUrls = await fetchWikiCandidates('golden hamster', null, []);
      }
      if (!testUrls.length) return Response.json({ ok: false, error: 'all photo feeds returned no sample photos' }, { status: 500, headers: NO_CACHE });
      const res = await callGeminiVisionBatch(testUrls.slice(0, 3), [{ id: 'golden_hamster', name: 'Cute Rodent', caption: 'cute clean rodent' }], null, model);
      return Response.json({ ok: Boolean(res?.ok || res?.rejectedAll), source: sourceUsed, result: res }, { headers: NO_CACHE });
    } catch (e) {
      return Response.json({ ok: false, error: e.message }, { status: 500, headers: NO_CACHE });
    }
  }

  if (searchParams.has('fixnames')) {
    if (!SETUP_SECRET || (searchParams.get('fixnames') || '').trim() !== SETUP_SECRET) {
      return Response.json({ ok: false, error: 'unauthorized' }, { status: 401, headers: NO_CACHE });
    }
    const res = await healDirtyNames(true);
    return Response.json({ ok: true, ...res }, { headers: NO_CACHE });
  }

  if (searchParams.has('register')) {
    if (!SETUP_SECRET || (searchParams.get('register') || '').trim() !== SETUP_SECRET) {
      return Response.json({ ok: false, error: 'wrong register secret' }, { status: 401, headers: NO_CACHE });
    }
  } else {
    return new Response('ok', { status: 200, headers: NO_CACHE });
  }
  const DEFAULT_GUILD = (process.env.GUILD_ID || '1576840159599665154').trim();
  const guildId = (searchParams.get('guild') || DEFAULT_GUILD).trim();
  const base = `https://discord.com/api/v10/applications/${APP_ID}`;
  const targetUrl = guildId ? `${base}/guilds/${guildId}/commands` : `${base}/commands`;
  const staleUrl = guildId ? `${base}/commands` : (DEFAULT_GUILD ? `${base}/guilds/${DEFAULT_GUILD}/commands` : null);
  const headers = { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json' };

  const deduped = new Map();
  for (const c of [...COMMANDS, ...COMMUNITY_COMMANDS]) {
    if (c && c.name) deduped.set(String(c.name).toLowerCase(), c);
  }
  const payload = [...deduped.values()];

  const registered = await fetch(targetUrl, { method: 'PUT', headers, body: JSON.stringify(payload) });
  const registeredText = await registered.text();
  let data = null;
  try { data = registeredText ? JSON.parse(registeredText) : null; } catch {}

  let cleared = null;
  if (registered.ok && staleUrl) {
    const cleanup = await fetch(staleUrl, { method: 'PUT', headers, body: '[]' });
    const cleanupText = await cleanup.text();
    let cleanupData = null;
    try { cleanupData = cleanupText ? JSON.parse(cleanupText) : null; } catch {}
    cleared = { ok: cleanup.ok, status: cleanup.status, data: cleanupData };
  }

  return Response.json(
    { ok: registered.ok && (!cleared || cleared.ok), scope: guildId ? 'guild' : 'global', count: Array.isArray(data) ? data.length : 0, data, stale_scope_cleared: cleared },
    { headers: NO_CACHE }
  );
}

// ===== MAIN INTERACTION ROUTER =====
async function handleInteraction(ix, origin) {
  const dUser = ix.member?.user || ix.user;
  const uid = dUser.id;
  const uname = pickCleanName(dUser, ix.member, dUser.username || 'member');

  try {
    if (isCommunityInteraction(ix)) {
      return await handleCommunityInteraction(ix, origin);
    }

    // ================= BUTTONS =================
    if (ix.type === 3) {
      const parts = ix.data.custom_id.split(':');
      const action = parts[0];

      // 1. HELP TABS
      if (action === 'hlp') {
        const [, ownerId, tab] = parts;
        if (ownerId !== uid) return reply('run `/help` to browse tabs yourself.', { ephemeral: true });
        return { type: 7, data: buildHelpPayload(uid, tab) };
      }


      // 1B. BURROW RANKINGS TABS & CATALOGUE SHORTCUT
      if (action === 'rk') {
        const [, rTab, rUid] = parts;
        return { type: 7, data: await buildRankingsPayload(origin, rTab, rUid && rUid !== '0' ? rUid : uid) };
      }

      if (action === 'rkcat') {
        const [allSpecies, allOwned, catSettings] = await Promise.all([
          getSpeciesAll(),
          sb('user_rodents?select=species_id,count&limit=2000'),
          getMeta('settings', {}, 15000),
        ]);
        const serverCounts = {};
        for (const r of (allOwned || [])) {
          const key = String(r.species_id || '').toLowerCase();
          serverCounts[key] = (serverCounts[key] || 0) + Number(r.count || 0);
        }
        const liveWeights = resolveTierWeights(catSettings);
        const totalWeight = Math.max(0.001, liveWeights.reduce((s, t) => s + t.weight, 0));
        const byTierCount = {};
        for (const s of (allSpecies || [])) byTierCount[s.tier] = (byTierCount[s.tier] || 0) + 1;
        const ordered = [...(allSpecies || [])].sort((a, b) => TIER_ORDER.indexOf(b.tier) - TIER_ORDER.indexOf(a.tier) || a.sell_value - b.sell_value);
        const lines = ordered.map((s) => {
          const tm = liveWeights.find((t) => t.tier === s.tier) || liveWeights[0];
          const odds = ((tm.weight / totalWeight) / Math.max(1, byTierCount[s.tier] || 1)) * 100;
          const sid = String(s.id || '').toLowerCase();
          const srv = serverCounts[sid] || 0;
          const hideName = s.tier === 'secret' && srv === 0;
          return `${tm.fb} **${hideName ? '???' : s.name}** (${odds.toFixed(2)}%, ${num(s.sell_value)} cc) - ${srv} in server`;
        });
        return reply(lines.join('\n'), { title: 'The Rodent Catalogue', ephemeral: true });
      }

      // 1C. /WRAPPED MULTI-PAGE NAVIGATION
      if (action === 'wr') {
        const [, ownerId, pgStr] = parts;
        if (ownerId !== uid) return reply('run `/wrapped` to view your own recap.', { ephemeral: true });
        return { type: 7, data: await buildWrappedPayload(origin, uid, uname, Number(pgStr || 0)) };
      }

      // 1D. /FAKE TROLL SPAWN CLICK -> REVEAL + SECRET `fake_out` BADGE
      if (action === 'fk') {
        const [, creatorId, spNameEnc] = parts;
        const fakeSp = decodeURIComponent(spNameEnc || 'Glitch Hamster').slice(0, 32);
        if (uid === creatorId) return reply('you planted this fake spawn yourself lol.', { ephemeral: true });
        const victim = await getUser(uid, uname, dUser.avatar);
        const prog = await grantProgress(uid, victim, { achIds: ['fake_out'], fresh: true });
        return reply(
          `Gotcha! That **${fakeSp}** was a fake spawn planted by <@${creatorId}>!`,
          {
            title: 'Fake Out!',
            extras: makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo),
            ephemeral: true,
          }
        );
      }

      // 1E. INTERACTIVE TAP-TO-UPGRADE CRATE (`crt:<gameId>`)
      if (action === 'crt') {
        const gameId = parts[1];
        const rows = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') return reply('crate already opened.', { ephemeral: true });
        if (g.user_id !== uid) return reply('not your crate.', { ephemeral: true });
        const st = g.state || { stage: 0, hops: 0, charm: false };
        const upChance = st.charm ? 0.54 : 0.42;

        // Roll upgrade if below Golden Hamster (stage 4)
        if (st.stage < 4 && Math.random() < upChance) {
          st.stage += 1;
          st.hops = Number(st.hops || 0) + 1;
          await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st } });
          const stageNames = ['Wooden', 'Bronze', 'Silver', 'Gold', 'Golden Hamster'];
          return updateMsg(
            `UPGRADED to **${stageNames[st.stage]}** (${st.hops} upgrade${st.hops > 1 ? 's' : ''})! Tap again to roll higher or burst it open!`,
            {
              image: animUrl(origin, { anim: 'crate', st: String(st.stage), done: '0', hops: String(st.hops) }),
              components: [{ type: 1, components: [{ type: 2, style: 3, label: st.stage >= 4 ? 'Open Golden Hamster Crate!' : 'Tap to Upgrade / Open', custom_id: `crt:${gameId}` }] }],
            }
          );
        }

        // Lock and open crate!
        const cLock = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&status=eq.active`, {
          method: 'PATCH',
          prefer: 'return=representation',
          body: { state: st, status: 'done' },
        });
        if (!cLock || !cLock.length) return reply('crate already opened.', { ephemeral: true });

        const [allSpecies, user, cfg] = await Promise.all([
          getSpeciesAll(),
          getUser(uid, uname),
          getMeta('settings', {}, 30000),
        ]);
        const minTier = st.stage >= 4 ? 'mythic' : st.stage === 3 ? 'epic' : st.stage === 2 ? 'rare' : 'uncommon';

        let resHeadline = '', detailMsg = '';
        let unlocked = [], passInfo = null, completedQuests = [];
        const statBump = { packs_opened: 1, pack_upgrades: Number(st.hops || 0) };

        if (st.stage <= 1 && Math.random() < 0.25) {
          const jackpot = rand(450, 900);
          await saveUser(uid, { wallet: Number(user.wallet) + jackpot, ...addDailyEarnPatch(user, 'crates', jackpot) });
          const pr = await grantProgress(uid, null, { achIds: ['crate_opener'], passXp: 90, passReason: 'Opened a Crate', statBump, questEvent: 'open_pack', fresh: true });
          unlocked = pr.unlocked; passInfo = pr.passInfo; completedQuests = pr.completedQuests || [];
          resHeadline = `JACKPOT +${num(jackpot)} CHEESE CHIPS!`;
          detailMsg = `Crate burst open with **+${chips(jackpot)}**!`;
        } else {
          const rolled = rollTier(minTier, cfg).tier;
          const pool = allSpecies.filter((s) => s.tier === rolled);
          const chosen = pool.length ? pick(pool) : pick(allSpecies);
          const res = await grantRodentToUser(uid, uname, chosen, {});
          const pr = await grantProgress(uid, null, { achIds: ['crate_opener'], passXp: 90, passReason: 'Opened a Crate', statBump, questEvent: 'open_pack', fresh: true });
          unlocked = [...(res.unlocked || []), ...(pr.unlocked || [])];
          passInfo = pr.passInfo || res.passInfo;
          completedQuests = pr.completedQuests || [];
          resHeadline = `${chosen.tier.toUpperCase()} | ${chosen.name}`;
          detailMsg = `Pulled **[${chosen.tier.toUpperCase()}] ${chosen.name}**${res.isNew ? ' **(NEW!)**' : ''} after **${st.hops || 0}** upgrade${st.hops === 1 ? '' : 's'}!`;
        }

        const qNote = completedQuests.length ? `\n✅ Rat Pass Quest Complete: **${completedQuests[0].label}** (+${completedQuests[0].xp} XP)` : '';
        return updateMsg(`${detailMsg}${qNote}`, {
          image: animUrl(origin, { anim: 'crate', st: String(st.stage), done: '1', hops: String(st.hops || 0), res: resHeadline }),
          components: [],
          extras: makeAchPopupContainers(origin, uid, uname, unlocked, passInfo),
        });
      }

      // 1F. ANTI-CHEAT TIMED QUIZ ANSWER (`qza:<gameId>:<choiceIdx>`)
      if (action === 'qza') {
        const [, gameId, idxStr] = parts;
        const pickIdx = Number(idxStr);
        const rows = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') return reply('that quiz already ended.', { ephemeral: true });
        if (g.user_id !== uid) return reply('not your quiz.', { ephemeral: true });

        const st = g.state || {};
        const qLock = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&status=eq.active`, {
          method: 'PATCH',
          prefer: 'return=representation',
          body: { status: 'done' },
        });
        if (!qLock || !qLock.length) return reply('that quiz already ended.', { ephemeral: true });

        if (st.expires_at && Date.now() > Number(st.expires_at)) {
          return updateMsg(`time is up! the answer was **${st.answer}**.`, { components: [] });
        }

        const chosen = st.choices?.[pickIdx];
        if (chosen !== st.answer) {
          return updateMsg(`wrong answer! it was **${st.answer}**. back in **4h**.`, { components: [] });
        }

        const user = await getUser(uid, uname);
        const pay = Math.round(Number(st.reward || 180) * (Number(user.karma) >= 5 ? 1.1 : 1.0) * (user.top_hat ? 1.08 : 1.0));
        const newWallet = Number(user.wallet) + pay;
        await saveUser(uid, { wallet: newWallet, karma: Number(user.karma) + 2, ...addDailyEarnPatch(user, 'earn', pay) });
        const prog = await grantProgress(uid, user, { passXp: 65, passReason: `Beat ${st.kind} quiz`, statBump: { quiz_wins: 1 }, questEvent: 'solve_quiz', fresh: true });
        const qNote = prog.completedQuests?.length ? `\n✅ Rat Pass Quest Complete: **${prog.completedQuests[0].label}** (+${prog.completedQuests[0].xp} XP)` : '';
        return updateMsg(`nailed it! **+${chips(pay)}** | wallet: **${chips(newWallet)}**${qNote}`, {
          components: stashBtn(uid),
          extras: makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo),
        });
      }

      // 2. RODENT CATCH BUTTON (+ Cat-Bot-style Bonus Challenge Puzzle!)
      if (action === 'rc') {
        const [, spawnId, idxStr] = parts;
        const idx = Number(idxStr);
        const rows = await sb(`rodent_spawns?id=eq.${encodeURIComponent(spawnId)}&select=*`);
        const sp = rows && rows[0];
        if (!sp) return reply('spawn not found.', { ephemeral: true });
        if (sp.caught_by) return reply(`too late, <@${sp.caught_by}> caught it in **${fmtMs(sp.catch_ms)}**.`, { ephemeral: true });
        if (idx !== Number(sp.real_btn)) return reply('missed! wrong button, hit the real grab button.', { ephemeral: true });

        const elapsedMs = Math.max(50, Date.now() - new Date(sp.spawned_at).getTime());
        const locked = await sb(`rodent_spawns?id=eq.${encodeURIComponent(spawnId)}&caught_by=is.null`, {
          method: 'PATCH',
          prefer: 'return=representation',
          body: { caught_by: uid, caught_by_name: uname, caught_at: new Date().toISOString(), catch_ms: elapsedMs },
        });
        if (!locked || !locked.length) return reply('too slow, someone grabbed it a split second earlier.', { ephemeral: true });

        const [allSp, emMap, catcherUser] = await Promise.all([getSpeciesAll(), getAppEmojis(), getUser(uid, uname, dUser.avatar)]);
        const species = allSp.find((s) => s.id === sp.species_id) || { id: sp.species_id, name: sp.species_name, tier: sp.tier, sell_value: 50, power: 15 };
        const hasCharm = Number(catcherUser.stats?.lucky_charms || 0) > 0;
        const doubleRoll = Math.random() < (hasCharm ? 0.14 : 0.08);
        if (hasCharm && doubleRoll) {
          const st2 = { ...(catcherUser.stats || {}), lucky_charms: Math.max(0, Number(catcherUser.stats.lucky_charms) - 1) };
          await saveUser(uid, { stats: st2 });
        }
        const res = await grantRodentToUser(uid, uname, species, { catchMs: elapsedMs, imageUrl: sp.image_url, qty: doubleRoll ? 2 : 1 });
        const tierMeta = TIER_WEIGHTS.find((t) => t.tier === species.tier) || TIER_WEIGHTS[0];

        // Schedule next 12-15m spawn window starting right from this catch!
        const spawnCfg = await getMeta('settings', { spawn_min_mins: 12, spawn_max_mins: 15 });
        const minM = Math.max(5, Number(spawnCfg.spawn_min_mins || 12));
        const maxM = Math.max(minM, Number(spawnCfg.spawn_max_mins || 15));
        spawnCfg.next_spawn_at = new Date(Date.now() + rand(minM, maxM) * 60000).toISOString();
        setMeta('settings', spawnCfg).catch(() => {});

        // Roll Bonus Challenge puzzle with strict 20-second anti-cheat timer!
        const baseBonusPct = Math.max(0, Math.min(100, Number(spawnCfg.bonus_puzzle_pct ?? 12))) / 100;
        const tierBump = ['mythic', 'legendary', 'secret'].includes(species.tier) ? 2.0 : ['rare', 'epic'].includes(species.tier) ? 1.4 : 1.0;
        const bonusChance = Math.min(0.65, baseBonusPct * tierBump);
        const comps = [];
        let bonusNote = '';
        if (Math.random() < bonusChance) {
          const bId = shortId();
          const expMs = Date.now() + 20_000;
          const puzzle = {
            ...makeBonusPuzzle(species.id, species.name, species.tier),
            expires_at: expMs,
            channel_id: ix.channel_id || sp.channel_id,
            message_id: ix.message?.id || sp.message_id,
          };
          await sb('economy_games', { method: 'POST', body: { id: bId, user_id: uid, kind: 'bonus', state: puzzle, status: 'active' } });
          comps.push({
            type: 1,
            components: [{ type: 2, style: 3, label: 'Bonus (20s)', custom_id: `bc:${bId}` }],
          });
          bonusNote = `\nBonus puzzle disappears <t:${Math.floor(expMs / 1000)}:R>`;
        }

        const doubleNote = doubleRoll ? `\n**Lucky Double!** A second **${species.name}** sneaked out of the burrow with it!` : '';
        const qNote = res.completedQuests?.length ? `\n✅ Rat Pass Quest Complete: **${res.completedQuests[0].label}** (+${res.completedQuests[0].xp} XP)` : '';

        return updateMsg(
          `<@${uid}> caught **${species.name}** (${tierMeta.tag}) in **${fmtMs(elapsedMs)}**${res.isNew ? ' | **NEW SPECIES!**' : ''}\n+**${chips(res.bonus)}** catch bonus | total caught: **${res.totalCatches}**${doubleNote}${qNote}${res.scriptNotes?.length ? `\nSpecial: **${res.scriptNotes.join(' | ')}**` : ''}${bonusNote}`,
          {
            title: `${emTxt(emMap, tierMeta.emojiKey, tierMeta.fb)} Caught: ${species.name}`,
            image: sp.image_url,
            components: comps,
            extras: makeAchPopupContainers(origin, uid, uname, res.unlocked, res.passInfo),
          }
        );
      }

      // 3. BONUS CATCH PUZZLE OPEN & ANSWER (90s expiry, strips button once expired or answered!)
      if (action === 'bc' || action === 'bca') {
        const gameId = parts[1];
        const rows = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') {
          if (g?.state?.channel_id && g?.state?.message_id) waitUntil(stripBonusButton(g.state.channel_id, g.state.message_id));
          return reply('that bonus puzzle already ended.', { ephemeral: true });
        }
        const st = g.state || {};
        if (st.expires_at && Date.now() > Number(st.expires_at)) {
          const bLock = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&status=eq.active`, { method: 'PATCH', prefer: 'return=representation', body: { status: 'done' } });
        if (!bLock || !bLock.length) return reply('that bonus puzzle was already answered.', { ephemeral: true });
          if (st.channel_id && st.message_id) waitUntil(stripBonusButton(st.channel_id, st.message_id));
          return reply('too slow, that bonus puzzle expired!', { ephemeral: true });
        }
        if (g.user_id !== uid) return reply('only the catcher can solve this bonus puzzle.', { ephemeral: true });

        if (action === 'bc') {
          return reply(`${st.q}\n\nExpires <t:${Math.floor(Number(st.expires_at || (Date.now() + 60000)) / 1000)}:R>`, {
            title: `Bonus Challenge for ${st.speciesName}`,
            ephemeral: true,
            components: [{
              type: 1,
              components: st.choices.map((ch, i) => ({ type: 2, style: 1, label: ch, custom_id: `bca:${gameId}:${i}` })),
            }],
          });
        }

        const pickIdx = Number(parts[2]);
        const chosen = st.choices[pickIdx];
        const aLock = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&status=eq.active`, { method: 'PATCH', prefer: 'return=representation', body: { status: 'done' } });
        if (!aLock || !aLock.length) return reply('that bonus puzzle was already answered.', { ephemeral: true });
        if (st.channel_id && st.message_id) waitUntil(stripBonusButton(st.channel_id, st.message_id));

        if (chosen !== st.answer) {
          return updateMsg(`wrong answer! it was **${st.answer}**. better luck next catch.`, { components: [], ephemeral: true });
        }

        const [allSp, user] = await Promise.all([getSpeciesAll(), getUser(uid, uname, dUser.avatar)]);
        const species = allSp.find((s) => s.id === st.speciesId) || { id: st.speciesId, name: st.speciesName, tier: st.tier, sell_value: 50, power: 15 };
        const extraQty = Math.random() < 0.18 ? 2 : 1;
        await grantRodentToUser(uid, uname, species, { qty: extraQty });

        const gotCrate = Math.random() < 0.18;
        const bag = user.items && typeof user.items === 'object' ? { ...user.items } : {};
        if (gotCrate) bag.mystery_crate = Number(bag.mystery_crate || 0) + 1;
        const bonusChips = 45;
        await saveUser(uid, { wallet: Number(user.wallet) + bonusChips, items: bag, ...addDailyEarnPatch(user, 'catch', bonusChips) });
        const prog = await grantProgress(uid, null, { achIds: ['bonus_brain'], passXp: 180, passReason: 'Solved a Catch Bonus Puzzle', statBump: { bonus_wins: 1 }, fresh: true });

        return updateMsg(
          `nailed it! **+${extraQty}x ${species.name}** + **+${chips(bonusChips)}**${gotCrate ? ' + **1 Burrow Crate** (open in `/inventory`)!' : '!'}`,
          { components: [], extras: makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo), ephemeral: true }
        );
      }

      // 4. CLAIM RAT PASS LEVEL REWARD
      if (action === 'pclaim') {
        const ownerId = parts[1];
        if (ownerId !== uid) return reply('not your Rat Pass.', { ephemeral: true });
        const user = await getUser(uid, uname);
        const lvl = computePassState(user.pass_xp).level;
        const claimed = Number(user.pass_claimed || 0);
        if (claimed >= lvl) return reply('no unclaimed Rat Pass rewards yet.', { ephemeral: true });

        const nextLvl = claimed + 1;
        const bag = user.items && typeof user.items === 'object' ? { ...user.items } : {};
        let chipAdd = 200, itemMsg = '1 Cheese Lure';
        if (nextLvl % 5 === 0) { chipAdd = 500; bag.golden_crate = Number(bag.golden_crate || 0) + 1; itemMsg = '1 Golden Hamster Crate'; }
        else if (nextLvl % 3 === 0) { chipAdd = 300; bag.scratch_pack = Number(bag.scratch_pack || 0) + 1; itemMsg = '1 Lucky Scratch Pack'; }
        else if (nextLvl % 2 === 0) { chipAdd = 250; bag.mystery_crate = Number(bag.mystery_crate || 0) + 1; itemMsg = '1 Burrow Crate'; }
        else { bag.cheese_lure = Number(bag.cheese_lure || 0) + 1; }

        const locked = await sb(`economy_users?user_id=eq.${encodeURIComponent(uid)}&pass_claimed=eq.${claimed}`, {
          method: 'PATCH',
          prefer: 'return=representation',
          body: { wallet: Number(user.wallet) + chipAdd, items: bag, pass_claimed: nextLvl, updated_at: new Date().toISOString(), ...addDailyEarnPatch(user, 'crates', chipAdd) },
        });
        if (!locked || !locked.length) return reply('already claimed that level.', { ephemeral: true });
        return { type: 7, data: await renderHubPayload(origin, uid, uid, 'pass', 0, `Claimed Rat Pass Level ${nextLvl}: +${chips(chipAdd)} + ${itemMsg}!`) };
      }

      // 5. LUCKY SCRATCH PACK TILE TAP
      if (action === 'scr') {
        const [, gameId, idxStr] = parts;
        const idx = Number(idxStr);
        const rows = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') return reply('scratch card finished.', { ephemeral: true });
        if (g.user_id !== uid) return reply('not your scratch card.', { ephemeral: true });

        const st = g.state;
        if (st.rev.includes(idx)) return reply('already scratched.', { ephemeral: true });
        st.rev.push(idx);
        const done = st.rev.length >= 3;
        await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st, status: done ? 'done' : 'active' } });

        if (!done) {
          return updateMsg(`scratched tile #${idx + 1}: **${st.prizes[idx]}** (${3 - st.rev.length} left)`, {
            image: animUrl(origin, { anim: 'scratch', r: st.rev.join(','), pr: st.prizes.join(','), done: '0', msg: `${3 - st.rev.length} SCRATCHES LEFT` }),
            components: scratchComponents(gameId, st, false),
          });
        }

        // Payout all 3 revealed prizes (re-fetches fresh user after rodent grants so XP never desyncs!)
        const allSpecies = await getSpeciesAll();
        let addChips = 0, addCrates = 0, rodentsWon = [];
        for (const rIdx of st.rev) {
          const pr = st.prizes[rIdx];
          if (pr.startsWith('+')) addChips += Number(pr.replace(/[^0-9]/g, '')) || 200;
          else if (pr.includes('CRATE')) addCrates += 1;
          else if (pr.includes('RAT')) {
            const tier = rollTier('uncommon', await getMeta('settings', {}, 30000)).tier;
            const pool = allSpecies.filter((s) => s.tier === tier);
            const sp = pool.length ? pick(pool) : pick(allSpecies);
            await grantRodentToUser(uid, uname, sp, {});
            rodentsWon.push(`${sp.name} (${sp.tier.toUpperCase()})`);
          }
        }
        const freshUser = await getUser(uid, uname);
        const bag = freshUser.items && typeof freshUser.items === 'object' ? { ...freshUser.items } : {};
        if (addCrates > 0) bag.mystery_crate = Number(bag.mystery_crate || 0) + addCrates;
        await saveUser(uid, { wallet: Number(freshUser.wallet) + addChips, items: bag, ...addDailyEarnPatch(freshUser, 'crates', addChips) });
        const prog = await grantProgress(uid, freshUser, { achIds: ['crate_opener'], passXp: 90, passReason: 'Scratched a Lucky Pack', statBump: { packs_opened: 1 }, questEvent: 'open_pack', fresh: true });

        const summary = [
          addChips > 0 ? `+${chips(addChips)}` : '',
          addCrates > 0 ? `+${addCrates} Burrow Crate` : '',
          rodentsWon.length ? `rodents: ${rodentsWon.join(', ')}` : '',
        ].filter(Boolean).join(' | ');

        return updateMsg(`scratch card complete! ${summary}`, {
          image: animUrl(origin, { anim: 'scratch', r: st.rev.join(','), pr: st.prizes.join(','), done: '1', msg: 'CARD COMPLETE!' }),
          components: scratchComponents(gameId, st, true),
          extras: makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo),
        });
      }

      // 6. ROULETTE SPIN AGAIN BUTTON
      if (action === 'rl') {
        const [, ownerId, guess, betStr] = parts;
        if (ownerId !== uid) return reply('run `/shady game:roulette` for your own table.', { ephemeral: true });
        const [user, emMap] = await Promise.all([getUser(uid, uname), getAppEmojis()]);
        return await playRouletteSpin(origin, uid, uname, user, Math.max(20, Math.min(1000, Number(betStr || 100))), guess, emMap, true);
      }

      // 7. SHOP NAVIGATION & BUY
      if (action === 'sh') {
        const [, ownerId, cat, page] = parts;
        if (ownerId !== uid) return reply('open your own `/shop` to browse.', { ephemeral: true });
        return { type: 7, data: await renderShopPayload(origin, uid, cat, Number(page || 0)) };
      }

      if (action === 'shb') {
        const [, ownerId, itemId, cat, page] = parts;
        if (ownerId !== uid) return reply('open your own `/shop` to buy.', { ephemeral: true });

        const [itemRows, user, crown, econ] = await Promise.all([
          sb(`shop_items?id=eq.${encodeURIComponent(itemId)}&enabled=eq.true&select=*`),
          getUser(uid, uname, dUser.avatar),
          getMeta('crown', { holder_id: null, holder_name: null, price: 8000, steals: 0 }),
          getEconomyIndex(),
        ]);
        const item = itemRows && itemRows[0];
        if (!item) return reply('item no longer available.', { ephemeral: true });
        if (Number(item.stock) === 0) return reply('sold out.', { ephemeral: true });

        const wallet = Number(user.wallet || 0), eff = item.effect_key;
        const pCounts = user.purchase_counts && typeof user.purchase_counts === 'object' ? { ...user.purchase_counts } : {};
        const boughtBefore = Number(pCounts[item.id] || 0);
        let price = calcDynamicPrice(item.price, user, item.id, econ), notice = '';
        pCounts[item.id] = boughtBefore + 1;

        if (eff === 'burrow_upgrade') {
          const next = BURROWS[Number(user.burrow_level || 0) + 1];
          if (!next) return reply('burrow already maxed.', { ephemeral: true });
          price = next.price;
          if (wallet < price) return reply(`need **${chips(price)}** (have **${chips(wallet)}**).`, { ephemeral: true });
          await saveUser(uid, { wallet: wallet - price, burrow_level: next.level });
          notice = `upgraded burrow to ${next.name} (+${next.daily} cheese chips/day)`;
        } else if (eff === 'crown') {
          if (crown.holder_id === uid) return reply('you already hold the crown.', { ephemeral: true });
          price = Math.max(8000, Number(crown.price || 8000));
          if (wallet < price) return reply(`crown is **${chips(price)}** right now.`, { ephemeral: true });
          if (CROWN_ROLE_ID && ix.guild_id) {
            if (crown.holder_id) await fetch(`https://discord.com/api/v10/guilds/${ix.guild_id}/members/${crown.holder_id}/roles/${CROWN_ROLE_ID}`, { method: 'DELETE', headers: { Authorization: `Bot ${BOT_TOKEN}` } }).catch(() => {});
            await fetch(`https://discord.com/api/v10/guilds/${ix.guild_id}/members/${uid}/roles/${CROWN_ROLE_ID}`, { method: 'PUT', headers: { Authorization: `Bot ${BOT_TOKEN}` } }).catch(() => {});
          }
          await Promise.all([
            saveUser(uid, { wallet: wallet - price }),
            setMeta('crown', { holder_id: uid, holder_name: uname, price: price + 1500, steals: Number(crown.steals || 0) + 1 }),
          ]);
          notice = `snatched the crown for ${chips(price)}! next steal: ${chips(price + 1500)}`;
        } else {
          if (wallet < price) return reply(`need **${chips(price)}** (have **${chips(wallet)}**).`, { ephemeral: true });
          if (Number(item.stock) > 0) {
            const dec = await sb(`shop_items?id=eq.${encodeURIComponent(itemId)}&stock=gt.0`, { method: 'PATCH', prefer: 'return=representation', body: { stock: Number(item.stock) - 1 } });
            if (!dec || !dec.length) return reply('just sold out.', { ephemeral: true });
          }

          const patch = { wallet: wallet - price, purchase_counts: pCounts };
          if (eff === 'padlock') patch.padlocks = Number(user.padlocks || 0) + 1;
          else if (eff === 'lucky_crumb') patch.lucky_crumbs = Number(user.lucky_crumbs || 0) + 1;
          else if (eff === 'fake_alibi') patch.fake_alibis = Number(user.fake_alibis || 0) + 1;
          else if (eff === 'vault_upgrade') patch.vault_cap = Number(user.vault_cap || 2500) + 2500;
          else if (eff === 'bolt_cutters') patch.bolt_cutters = Number(user.bolt_cutters || 0) + 1;
          else if (eff === 'loaded_dice') patch.loaded_dice = Number(user.loaded_dice || 0) + 1;
          else if (eff === 'tax_dodge') patch.tax_dodges = Number(user.tax_dodges || 0) + 1;
          else if (eff === 'ghost_cloak') patch.ghost_cloak_until = new Date(Date.now() + 24 * 3600e3).toISOString();
          else if (eff === 'cheese_magnet') patch.magnet_until = new Date(Date.now() + 6 * 3600e3).toISOString();
          else if (eff === 'top_hat') patch.top_hat = true;
          else if (eff.startsWith('item:')) {
            const ikey = eff.slice(5);
            const bag = user.items && typeof user.items === 'object' ? { ...user.items } : {};
            bag[ikey] = Number(bag[ikey] || 0) + 1;
            patch.items = bag;
          } else if (eff === 'role') {
            if (!item.role_id || !ix.guild_id) return reply('this role is not linked yet, ask an admin to add its Discord Role ID in staff.html -> Shop.', { ephemeral: true });
            const rRes = await fetch(`https://discord.com/api/v10/guilds/${ix.guild_id}/members/${uid}/roles/${item.role_id}`, {
              method: 'PUT',
              headers: { Authorization: `Bot ${BOT_TOKEN}` },
            });
            if (!rRes.ok) return reply('couldnt assign role (drag Eutychus Jr. role above shop roles in Server Settings).', { ephemeral: true });
          }
          await saveUser(uid, patch);
          notice = `bought ${item.name} (-${chips(price)})`;
          if (item.action_script && !eff.startsWith('item:')) {
            const sr = await runBurrowScript(item.action_script, { origin, uid, uname, channelId: ix.channel_id });
            if (sr.notes.length) notice += ` | ${sr.notes.join(' | ')}`;
          }
        }

        const extraAch = [];
        if (wallet - price === 0) extraAch.push('zero_crumbs');
        await grantProgress(uid, user, { achIds: extraAch, statBump: { buys: 1 } });

        return { type: 7, data: await renderShopPayload(origin, uid, cat, Number(page || 0), notice) };
      }

      // 8. PROFILE HUB TABS (/inventory, /zoo, /pass, /stats)
      if (action === 'iv') {
        const [, viewerId, targetId, tab, page] = parts;
        if (viewerId !== uid) return reply('run `/inventory` or `/zoo` yourself.', { ephemeral: true });
        return { type: 7, data: await renderHubPayload(origin, viewerId, targetId, tab, Number(page || 0)) };
      }

      // 9. USE INVENTORY ITEM (Upgrading Crate Chain + Lucky Scratch Pack + Lures + Silly!)
      if (action === 'ivu') {
        const [, ownerId, itemKey] = parts;
        if (ownerId !== uid) return reply('not your inventory.', { ephemeral: true });
        const user = await getUser(uid, uname);
        const bag = user.items && typeof user.items === 'object' ? { ...user.items } : {};
        if (Number(bag[itemKey] || 0) <= 0) return reply('you dont have any left.', { ephemeral: true });

        bag[itemKey] = Number(bag[itemKey]) - 1;
        if (bag[itemKey] <= 0) delete bag[itemKey];

        if (itemKey === 'cheese_lure' || itemKey === 'rodent_rain') {
          const settings = await getMeta('settings', { catch_channel_id: '' });
          const targetCh = settings.catch_channel_id || ENV_CATCH_CHANNEL || ix.channel_id;
          const nextSt = { ...(user.stats || {}), rains_started: Number(user.stats?.rains_started || 0) + 1 };
          await saveUser(uid, { items: bag, stats: nextSt });
          const count = itemKey === 'rodent_rain' ? 3 : 1;
          for (let i = 0; i < count; i++) await spawnWildRodent(origin, targetCh).catch(() => {});
          return { type: 7, data: await renderHubPayload(origin, uid, uid, 'items', 0, `dropped ${count} wild rodent${count > 1 ? 's' : ''} in <#${targetCh}>!`) };
        }

        if (itemKey === 'scratch_pack') {
          await saveUser(uid, { items: bag });
          const gameId = shortId();
          const pool = ['+250 CC', '+450 CC', '+750 CC', 'CRATE', 'RAT!', 'EMPTY'].sort(() => Math.random() - 0.5);
          const state = { prizes: pool, rev: [] };
          await sb('economy_games', { method: 'POST', body: { id: gameId, user_id: uid, kind: 'scratch', state, status: 'active' } });
          return reply('tap 3 tiles to scratch your pack:', {
            image: animUrl(origin, { anim: 'scratch', r: '', pr: pool.join(','), done: '0', msg: 'TAP 3 TILES TO SCRATCH' }),
            components: scratchComponents(gameId, state, false),
          });
        }

        if (itemKey === 'mystery_crate' || itemKey === 'golden_crate') {
          const hasCharm = Number(user.stats?.lucky_charms || 0) > 0;
          const nextStats = { ...(user.stats || {}) };
          if (hasCharm) nextStats.lucky_charms = Math.max(0, Number(nextStats.lucky_charms) - 1);
          await saveUser(uid, { items: bag, stats: nextStats });

          const gameId = shortId();
          const startStage = itemKey === 'golden_crate' ? 3 : 0;
          const state = { stage: startStage, hops: 0, charm: hasCharm };
          await sb('economy_games', { method: 'POST', body: { id: gameId, user_id: uid, kind: 'crate', state, status: 'active' } });
          return reply(
            `${hasCharm ? '(Lucky Charm active - higher upgrade odds!) ' : ''}Tap below to roll crate upgrades or burst it open!`,
            {
              image: animUrl(origin, { anim: 'crate', st: String(startStage), done: '0', hops: '0' }),
              components: [{ type: 1, components: [{ type: 2, style: 3, label: 'Tap to Upgrade / Open', custom_id: `crt:${gameId}` }] }],
            }
          );
        }

        if (itemKey === 'espresso_shot') {
          await saveUser(uid, { items: bag, cd_daily: null, cd_burrow: null, cd_work: null, cd_forage: null, cd_skill: null, cd_fun: null, cd_expedition: null, cd_crime: null, cd_rob: null, cd_heist: null, cd_casino: null, cd_dark: null });
          return { type: 7, data: await renderHubPayload(origin, uid, uid, 'items', 0, 'chugged Burrow Espresso! all your cooldowns are cleared.') };
        }

        if (itemKey === 'moldy_sock') {
          await saveUser(uid, { items: bag, stinky_until: new Date(Date.now() + 2 * 3600e3).toISOString() });
          return { type: 7, data: await renderHubPayload(origin, uid, uid, 'items', 0, 'unleashed a Moldy Sock! 2h STINKY aura active: robbers now have a 50% chance to gag and run away empty-handed.') };
        }

        if (itemKey === 'rat_kazoo') {
          await saveUser(uid, { items: bag });
          const attracted = Math.random() < 0.45;
          if (attracted) {
            const settings = await getMeta('settings', { catch_channel_id: '' });
            const chId = settings.catch_channel_id || ENV_CATCH_CHANNEL || ix.channel_id;
            await spawnWildRodent(origin, chId).catch(() => {});
            return reply(`honked the Golden Rat Kazoo and lured a wild rodent into <#${chId}>!`, {
              image: animUrl(origin, { anim: 'kazoo', m: 'BWAAAAAP!', s: 'LURED A WILD RODENT INTO CATCH CHANNEL!' }),
            });
          } else {
            const drop = rand(250, 550);
            await saveUser(uid, { wallet: Number(user.wallet) + drop, ...addDailyEarnPatch(user, 'crates', drop) });
            return reply(`honked the Golden Rat Kazoo! startled rats dropped **+${chips(drop)}** | wallet: **${chips(Number(user.wallet) + drop)}**`, {
              image: animUrl(origin, { anim: 'kazoo', m: 'BWAAAAAP!', s: `STARTLED RATS DROPPED +${drop} CHEESE CHIPS!` }),
            });
          }
        }

        if (itemKey === 'fake_wheel') {
          const traps = Number(user.decoy_traps || 0) + 1;
          await saveUser(uid, { items: bag, decoy_traps: traps });
          return { type: 7, data: await renderHubPayload(origin, uid, uid, 'items', 0, `armed a Cardboard Cheese Wheel Decoy (${traps} active)! next robber steals fake cardboard and pays a 200 CC fine.`) };
        }

        // Custom programmable BurrowScript item from /shop!
        await saveUser(uid, { items: bag });
        const customRows = await sb(`shop_items?effect_key=eq.${encodeURIComponent(`item:${itemKey}`)}&select=*&limit=1`);
        const customItem = customRows && customRows[0];
        if (customItem && customItem.action_script) {
          const sr = await runBurrowScript(customItem.action_script, { origin, uid, uname, channelId: ix.channel_id });
          return { type: 7, data: await renderHubPayload(origin, uid, uid, 'items', 0, `used ${customItem.name}: ${sr.notes.join(' | ') || 'done!'}`) };
        }
        return { type: 7, data: await renderHubPayload(origin, uid, uid, 'items', 0, `used ${customItem ? customItem.name : itemKey}.`) };
      }

      // 10. SELL DUPLICATES
      if (action === 'zsell') {
        const ownerId = parts[1];
        if (ownerId !== uid) return reply('not your zoo.', { ephemeral: true });
        const [ownedRows, allSpecies, user] = await Promise.all([
          sb(`user_rodents?user_id=eq.${encodeURIComponent(uid)}&count=gt.1&select=*`),
          getSpeciesAll(),
          getUser(uid, uname),
        ]);
        if (!ownedRows || !ownedRows.length) return reply('no duplicates to sell.', { ephemeral: true });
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
        return { type: 7, data: await renderHubPayload(origin, uid, uid, 'zoo', 0, `sold ${soldCount} dupes for +${chips(earned)} (kept 1 of each species)`) };
      }

      // 11. CARD TABS & MARKET REFRESH & STASH
      if (action === 'cv') {
        const [, view, targetId, avHash] = parts;
        return { type: 7, data: buildCardMessage(origin, view, targetId || uid, '', avHash || '0') };
      }

      if (action === 'mkt') {
        const settings = await getMeta('settings', { market_bias: {} });
        const market = getMarketSnapshot(settings.market_bias || {});
        return updateMsg(`**street:** ${market.headline}\nnext shift in **${market.minsLeft}m**`, {
          image: animUrl(origin, { view: 'market' }),
          components: [{ type: 1, components: [{ type: 2, style: 1, label: 'Refresh Chart', custom_id: 'mkt:view' }] }],
        });
      }

      if (action === 'dep') {
        if (parts[1] !== uid) return reply('not your button.', { ephemeral: true });
        const user = await getUser(uid, uname);
        const wallet = Number(user.wallet), vault = Number(user.vault), cap = Number(user.vault_cap);
        const amt = Math.min(wallet, Math.max(0, cap - vault));
        if (amt <= 0) return reply(`vault full (${num(vault)} / ${num(cap)}).`, { ephemeral: true });
        await saveUser(uid, { wallet: wallet - amt, vault: vault + amt });
        return reply(`stashed **${chips(amt)}** (${num(vault + amt)} / ${num(cap)}).`, { ephemeral: true });
      }

      // 12. SKILL PUZZLE BUTTON
      if (action === 'sk') {
        if (parts[1] !== uid) return reply('not your question.', { ephemeral: true });
        const user = await getUser(uid, uname);
        const wait = cdLeft(user, 'cd_skill');
        if (wait > 0) return reply(`wait **${fmtWait(wait)}**.`, { ephemeral: true });
        const ok = parts[2] === '1', base = Number(parts[3]) || 240;
        const patch = { cd_skill: new Date().toISOString() };
        if (ok) {
          const pay = Math.round(base * (Number(user.karma) >= 5 ? 1.1 : 1.0) * (user.top_hat ? 1.08 : 1.0));
          patch.wallet = Number(user.wallet) + pay;
          patch.karma = Number(user.karma) + 2;
          Object.assign(patch, addDailyEarnPatch(user, 'earn', pay));
          await saveUser(uid, patch);
          await grantProgress(uid, user, { passXp: 60, passReason: 'Solved a /earn puzzle' });
          return updateMsg(`right answer! **+${chips(pay)}** | wallet: **${chips(patch.wallet)}**`, { components: stashBtn(uid) });
        }
        await saveUser(uid, patch);
        return updateMsg('missed it. back in **6h**.', { components: [] });
      }

      // 13. GARDEN DIG
      if (action === 'dig' || action === 'digc') {
        const gameId = parts[1];
        const rows = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') return reply('dig finished.', { ephemeral: true });
        if (g.user_id !== uid) return reply('not your plot.', { ephemeral: true });
        const st = g.state || { rocks: [], opened: [] }, [user, emMap] = await Promise.all([getUser(uid, uname), getAppEmojis()]);
        if (action === 'digc') {
          const gLock = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&status=eq.active`, { method: 'PATCH', prefer: 'return=representation', body: { status: 'done' } });
          if (!gLock || !gLock.length) return reply('already cashed out.', { ephemeral: true });
          const cfg = await getMeta('settings', { payout_mult: 0.75 }, 30000);
          const pm = Math.max(0.2, Math.min(2.0, Number(cfg.payout_mult ?? 0.75)));
          const safeCount = (st.opened || []).filter((i) => !(st.rocks || []).includes(i)).length;
          const pay = Math.round(DIG_REWARDS[Math.min(7, safeCount)] * (Number(user.karma) >= 5 ? 1.1 : 1.0) * pm);
          await saveUser(uid, { wallet: Number(user.wallet) + pay, karma: Number(user.karma) + 1, cd_fun: new Date().toISOString(), ...addDailyEarnPatch(user, 'earn', pay) });
          const prog = await grantProgress(uid, user, { passXp: 55, passReason: 'Cashed out Garden Dig' });
          return updateMsg(`cashed out **+${chips(pay)}** | wallet: **${chips(Number(user.wallet) + pay)}**`, {
            image: animUrl(origin, { anim: 'dig', o: st.opened.join(','), r: st.rocks.join(','), done: '1', pot: String(pay) }),
            components: digComponents(gameId, st, true),
            extras: makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo),
          });
        }
        const idx = Number(parts[2]);
        if (st.opened.includes(idx)) return reply('already dug.', { ephemeral: true });
        st.opened.push(idx);
        if (st.rocks.includes(idx)) {
          await Promise.all([sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st, status: 'done' } }), saveUser(uid, { cd_fun: new Date().toISOString() })]);
          let extras = [];
          if (st.opened.length === 1) {
            const prog = await grantProgress(uid, user, { achIds: ['instant_rock'] });
            extras = makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo);
          }
          return updateMsg(`hit a rock on plot ${idx + 1}.`, { image: animUrl(origin, { anim: 'dig', o: st.opened.join(','), r: st.rocks.join(','), done: '1', pot: '0' }), components: digComponents(gameId, st, true), extras });
        }
        const safeCount = st.opened.length, pot = DIG_REWARDS[Math.min(7, safeCount)];
        if (safeCount >= 7) {
          const gLock = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&status=eq.active`, { method: 'PATCH', prefer: 'return=representation', body: { state: st, status: 'done' } });
          if (!gLock || !gLock.length) return reply('dig finished.', { ephemeral: true });
          const cfg = await getMeta('settings', { payout_mult: 0.75 }, 30000);
          const pm = Math.max(0.2, Math.min(2.0, Number(cfg.payout_mult ?? 0.75)));
          const pay = Math.round(pot * (Number(user.karma) >= 5 ? 1.1 : 1.0) * pm);
          await saveUser(uid, { wallet: Number(user.wallet) + pay, karma: Number(user.karma) + 2, cd_fun: new Date().toISOString(), ...addDailyEarnPatch(user, 'earn', pay) });
          const prog = await grantProgress(uid, user, { passXp: 90, passReason: 'Full Garden Dig Clear' });
          return updateMsg(`full clear! **+${chips(pay)}** | wallet: **${chips(Number(user.wallet) + pay)}**`, { image: animUrl(origin, { anim: 'dig', o: st.opened.join(','), r: st.rocks.join(','), done: '1', pot: String(pay) }), components: digComponents(gameId, st, true), extras: makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo) });
        }
        await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st } });
        return updateMsg(`basket: **${chips(pot)}** (${safeCount}/7 safe)`, { image: animUrl(origin, { anim: 'dig', o: st.opened.join(','), done: '0', pot: String(pot) }), components: digComponents(gameId, st, false) });
      }

      // 14. HAGGLE
      if (action === 'hag') {
        const [, gameId, move] = parts;
        const rows = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') return reply('deal closed.', { ephemeral: true });
        if (g.user_id !== uid) return reply('not your stall.', { ephemeral: true });
        const st = g.state, user = await getUser(uid, uname);
        if (move === 'take') {
          const gLock = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&status=eq.active`, { method: 'PATCH', prefer: 'return=representation', body: { status: 'done' } });
          if (!gLock || !gLock.length) return reply('deal already closed.', { ephemeral: true });
          const cfg = await getMeta('settings', { payout_mult: 0.75 }, 30000);
          const pm = Math.max(0.2, Math.min(2.0, Number(cfg.payout_mult ?? 0.75)));
          const pay = Math.round(st.offer * (Number(user.karma) >= 5 ? 1.1 : 1.0) * (user.top_hat ? 1.08 : 1.0) * pm);
          await saveUser(uid, { wallet: Number(user.wallet) + pay, karma: Number(user.karma) + 1, cd_fun: new Date().toISOString(), ...addDailyEarnPatch(user, 'earn', pay) });
          return updateMsg(`wallet: **${chips(Number(user.wallet) + pay)}**`, { image: animUrl(origin, { anim: 'haggle', o: String(pay), p: String(st.patience), r: String(st.round), st: 'win' }), components: stashBtn(uid) });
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
          return updateMsg('buyer walked, sold scraps for **+45 cheese chips**.', { image: animUrl(origin, { anim: 'haggle', o: '45', p: '0', r: String(st.round), st: 'lose' }), components: [] });
        }
        if (st.round >= 4) {
          const gLock = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&status=eq.active`, { method: 'PATCH', prefer: 'return=representation', body: { state: st, status: 'done' } });
          if (!gLock || !gLock.length) return reply('deal already closed.', { ephemeral: true });
          const cfg = await getMeta('settings', { payout_mult: 0.75 }, 30000);
          const pm = Math.max(0.2, Math.min(2.0, Number(cfg.payout_mult ?? 0.75)));
          const pay = Math.round(st.offer * (Number(user.karma) >= 5 ? 1.1 : 1.0) * (user.top_hat ? 1.08 : 1.0) * pm);
          await saveUser(uid, { wallet: Number(user.wallet) + pay, karma: Number(user.karma) + 2, cd_fun: new Date().toISOString(), ...addDailyEarnPatch(user, 'earn', pay) });
          return updateMsg(`buyer caved! wallet: **${chips(Number(user.wallet) + pay)}**`, { image: animUrl(origin, { anim: 'haggle', o: String(pay), p: String(st.patience), r: '3', st: 'win' }), components: stashBtn(uid) });
        }
        await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st } });
        return updateMsg(note, {
          image: animUrl(origin, { anim: 'haggle', o: String(st.offer), p: String(st.patience), r: String(st.round), st: 'play' }),
          components: [{ type: 1, components: [{ type: 2, style: 3, label: `Accept (${st.offer})`, custom_id: `hag:${gameId}:take` }, { type: 2, style: 1, label: 'Pitch Quality', custom_id: `hag:${gameId}:pitch` }, { type: 2, style: 4, label: 'Push Higher', custom_id: `hag:${gameId}:push` }] }],
        });
      }

      // 15. CHEESE KITCHEN (MEMORY + 15S SPEED RUSH)
      if (action === 'kit') {
        const [, gameId, choice] = parts;
        const rows = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') return reply('order served.', { ephemeral: true });
        if (g.user_id !== uid) return reply('not your ticket.', { ephemeral: true });
        const st = g.state;
        if (st.expires_at && Date.now() > Number(st.expires_at)) {
          await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { status: 'done' } });
          return updateMsg(`time is up! the ticket was **${st.order.join(' + ')}**.`, { components: [] });
        }
        st.picked.push(choice);
        if (st.picked.length < 3) {
          await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st } });
          const next = KITCHEN_STEPS[st.picked.length];
          return updateMsg(`${next.prompt} (ticket hidden! finishes <t:${Math.floor(Number(st.expires_at || (Date.now() + 10000)) / 1000)}:R>):`, {
            image: animUrl(origin, { anim: 'kitchen', ord: st.order.join(','), pk: st.picked.join(','), hide: '1' }),
            components: [{ type: 1, components: next.opts.map((o) => ({ type: 2, style: 2, label: o, custom_id: `kit:${gameId}:${o}` })) }],
          });
        }
        let hits = 0;
        for (let i = 0; i < 3; i++) if (st.picked[i] === st.order[i]) hits++;
        const gLock = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&status=eq.active`, { method: 'PATCH', prefer: 'return=representation', body: { state: st, status: 'done' } });
        if (!gLock || !gLock.length) return reply('order already served.', { ephemeral: true });
        const [user, cfg] = await Promise.all([getUser(uid, uname), getMeta('settings', { payout_mult: 0.75 }, 30000)]);
        const pm = Math.max(0.2, Math.min(2.0, Number(cfg.payout_mult ?? 0.75)));
        const base = hits === 3 ? 340 : hits === 2 ? 170 : 60;
        const pay = Math.round(base * (Number(user.karma) >= 5 ? 1.1 : 1.0) * (user.top_hat ? 1.08 : 1.0) * pm);
        await saveUser(uid, { wallet: Number(user.wallet) + pay, karma: Number(user.karma) + (hits === 3 ? 2 : 1), cd_fun: new Date().toISOString(), ...addDailyEarnPatch(user, 'earn', pay) });
        return updateMsg(`wallet: **${chips(Number(user.wallet) + pay)}**`, { image: animUrl(origin, { anim: 'kitchen', ord: st.order.join(','), pk: st.picked.join(','), pay: String(pay) }), components: stashBtn(uid) });
      }

      // 16. 3-CUP SHELL GAME
      if (action === 'cup') {
        const [, gameId, pickStr] = parts;
        const pickedIdx = Number(pickStr);
        const rows = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') return reply('round over.', { ephemeral: true });
        if (g.user_id !== uid) return reply('not your table.', { ephemeral: true });
        const st = g.state, won = pickedIdx === Number(st.endIdx), bet = Number(st.bet);
        const payout = won ? Math.floor(bet * 2.5) : 0, diff = payout - bet;
        const gLock = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&status=eq.active`, { method: 'PATCH', prefer: 'return=representation', body: { status: 'done' } });
        if (!gLock || !gLock.length) return reply('round already over.', { ephemeral: true });
        const [user, emMap] = await Promise.all([getUser(uid, uname), getAppEmojis()]);
        const newWallet = Number(user.wallet) + payout;
        await saveUser(uid, { wallet: newWallet, karma: Number(user.karma) - 1, cd_dark: new Date().toISOString(), ...(diff > 0 ? addDailyEarnPatch(user, 'shady', diff) : {}) });
        const prog = await grantProgress(uid, user, { achIds: newWallet === 0 ? ['zero_crumbs'] : [], passXp: won ? 60 : 15, passReason: 'Played 3-Cup Shell Game' });
        return updateMsg(won ? `sharp eyes! **+${chips(diff)}** | wallet: **${chips(newWallet)}**` : `wrong cup. **-${chips(bet)}** | wallet: **${chips(newWallet)}**`, {
          image: animUrl(origin, { anim: 'cups', st: 'reveal', e: String(st.endIdx), p: String(pickedIdx), d: String(diff) }),
          components: won ? stashBtn(uid) : [],
          extras: makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo),
        });
      }

      // 17. BLACKJACK
      if (action === 'bj') {
        const [, gameId, move] = parts;
        const rows = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') return reply('hand over.', { ephemeral: true });
        if (g.user_id !== uid) return reply('not your hand.', { ephemeral: true });
        const st = g.state, [user, emMap] = await Promise.all([getUser(uid, uname), getAppEmojis()]);
        let wallet = Number(user.wallet);
        if (move === 'dbl') {
          if (st.player.length !== 2) return reply('first move only.', { ephemeral: true });
          if (wallet < st.bet) return reply(`need **${chips(st.bet)}** more.`, { ephemeral: true });
          wallet -= st.bet; st.bet *= 2;
          await saveUser(uid, { wallet });
          st.player.push(st.deck.pop());
        } else if (move === 'hit') st.player.push(st.deck.pop());

        const pVal = handValue(st.player);
        if (!(move === 'stand' || move === 'dbl' || pVal >= 21)) {
          await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st } });
          return updateMsg(`bet: **${chips(st.bet)}** | hand: **${pVal}**`, {
            image: animUrl(origin, { anim: 'bj', p: st.player.join(','), d: `${st.dealer[0]},??`, pv: String(pVal), dv: `${handValue([st.dealer[0]])}+?`, st: 'play', b: String(st.bet) }),
            components: [{ type: 1, components: [{ type: 2, style: 3, label: 'Hit', custom_id: `bj:${gameId}:hit` }, { type: 2, style: 2, label: 'Stand', custom_id: `bj:${gameId}:stand` }] }],
          });
        }
        while (pVal <= 21 && handValue(st.dealer) < 17) st.dealer.push(st.deck.pop());
        const dVal = handValue(st.dealer);
        let outcome = 'lose', payout = 0;
        if (pVal > 21) outcome = 'bust';
        else if (dVal > 21 || pVal > dVal) { outcome = 'win'; payout = st.bet * 2; }
        else if (pVal === dVal) { outcome = 'push'; payout = st.bet; }
        const gLock = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&status=eq.active`, { method: 'PATCH', prefer: 'return=representation', body: { state: st, status: 'done' } });
        if (!gLock || !gLock.length) return reply('hand already over.', { ephemeral: true });
        const newWallet = wallet + payout;
        await saveUser(uid, { wallet: newWallet, karma: Number(user.karma) - 1, cd_dark: new Date().toISOString(), ...(payout > st.bet ? addDailyEarnPatch(user, 'shady', payout - st.bet) : {}) });
        const prog = await grantProgress(uid, user, { achIds: newWallet === 0 ? ['gambler', 'zero_crumbs'] : ['gambler'], passXp: outcome === 'win' ? 60 : 15, passReason: 'Played Alley 21' });
        const msg = outcome === 'win' ? `won **+${chips(payout - st.bet)}**` : outcome === 'push' ? 'push' : `lost **-${chips(st.bet)}**`;
        return updateMsg(`${msg} | wallet: **${chips(newWallet)}**`, {
          image: animUrl(origin, { anim: 'bj', p: st.player.join(','), d: st.dealer.join(','), pv: String(pVal), dv: String(dVal), st: outcome, b: String(st.bet) }),
          components: outcome === 'win' ? stashBtn(uid) : [],
          extras: makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo),
        });
      }

      // 18. SAFECRACK
      if (action === 'sf' || action === 'sfc') {
        const gameId = parts[1];
        const rows = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&select=*`);
        const g = rows && rows[0];
        if (!g || g.status !== 'active') return reply('lock closed.', { ephemeral: true });
        if (g.user_id !== uid) return reply('not your safe.', { ephemeral: true });
        const st = g.state;
        if (st.expires_at && Date.now() > Number(st.expires_at)) {
          await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { status: 'done' } });
          return updateMsg(`time is up! safe locked itself. code was **${st.code.join('-')}**.`, {
            image: animUrl(origin, { anim: 'safe', cur: st.code.join(','), left: '0', ex: '0', nr: '0', st: 'lose' }),
            components: [],
          });
        }
        if (action === 'sfc') st.cur = [];
        else { const d = Number(parts[2]); if (!st.cur.includes(d) && st.cur.length < 3) st.cur.push(d); }
        if (st.cur.length === 3) {
          let exact = 0, near = 0;
          for (let i = 0; i < 3; i++) { if (st.cur[i] === st.code[i]) exact++; else if (st.code.includes(st.cur[i])) near++; }
          st.tries.push({ guess: st.cur.join('-'), exact, near }); st.cur = [];
          const [user, emMap] = await Promise.all([getUser(uid, uname), getAppEmojis()]);
          if (exact === 3) {
            const gLock = await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}&status=eq.active`, { method: 'PATCH', prefer: 'return=representation', body: { state: st, status: 'done' } });
            if (!gLock || !gLock.length) return reply('safe already cracked.', { ephemeral: true });
            const cfg = await getMeta('settings', { payout_mult: 0.75 }, 30000);
            const pm = Math.max(0.2, Math.min(2.0, Number(cfg.payout_mult ?? 0.75)));
            const pay = Math.round((680 - (st.tries.length - 1) * 90) * (Number(user.karma) <= -5 ? 1.15 : 1.0) * pm);
            await saveUser(uid, { wallet: Number(user.wallet) + pay, karma: Number(user.karma) - 2, cd_dark: new Date().toISOString(), ...addDailyEarnPatch(user, 'shady', pay) });
            const prog = await grantProgress(uid, user, { achIds: ['vault_cracker'], passXp: 90, passReason: 'Cracked a Vault Safe' });
            return updateMsg(`cracked **${st.code.join('-')}**! **+${chips(pay)}** | wallet: **${chips(Number(user.wallet) + pay)}**`, {
              image: animUrl(origin, { anim: 'heist', k: 'SAFECRACK', w: '1', d: String(pay), sub: `code ${st.code.join('-')}` }),
              components: stashBtn(uid),
              extras: makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo),
            });
          }
          if (st.tries.length >= 4) {
            await Promise.all([sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st, status: 'done' } }), saveUser(uid, { karma: Number(user.karma) - 1, cd_dark: new Date().toISOString() })]);
            return updateMsg(`code was **${st.code.join('-')}**.`, { image: animUrl(origin, { anim: 'safe', cur: st.code.join(','), left: '0', ex: '0', nr: '0', st: 'lose' }), components: [] });
          }
        }
        await sb(`economy_games?id=eq.${encodeURIComponent(gameId)}`, { method: 'PATCH', body: { state: st } });
        const hist = st.tries.length ? st.tries.map((t, i) => `${i + 1}. \`${t.guess}\` -> **${t.exact}** exact, **${t.near}** wrong spot`).join('\n') : 'no attempts yet';
        const lastTry = st.tries[st.tries.length - 1] || { exact: 0, near: 0 };
        return updateMsg(hist, { image: animUrl(origin, { anim: 'safe', cur: st.cur.join(','), left: String(4 - st.tries.length), ex: String(lastTry.exact), nr: String(lastTry.near), st: 'play' }), components: safeComponents(gameId, st, false) });
      }

      // 19. QUICK BOUNTY
      if (action === 'bty') {
        const [, allowedVictim, targetId] = parts;
        if (allowedVictim !== 'any' && allowedVictim !== uid) return reply('only the victim can use the quick button.', { ephemeral: true });
        if (targetId === uid) return reply('cant bounty yourself.', { ephemeral: true });
        const [me, target] = await Promise.all([getUser(uid, uname), getUser(targetId)]);
        if (Number(me.wallet) < 200) return reply('need **200 cheese chips**.', { ephemeral: true });
        const newBounty = Number(target.bounty || 0) + 200;
        await Promise.all([saveUser(uid, { wallet: Number(me.wallet) - 200 }), saveUser(targetId, { bounty: newBounty })]);
        return reply(`<@${uid}> put **200 cheese chips** on <@${targetId}>. total: **${chips(newBounty)}**.`);
      }

      // 20. CO-OP HEIST
      if (action === 'hjoin' || action === 'hgo' || action === 'hpick' || action === 'hfin') {
        const heistId = parts[1];
        const [rows, emMap] = await Promise.all([sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}&select=*`), getAppEmojis()]);
        const heist = rows && rows[0];
        if (!heist) return reply('heist not found.', { ephemeral: true });

        if (action === 'hjoin') {
          if (heist.status !== 'lobby') return reply('lobby closed.', { ephemeral: true });
          const members = Array.isArray(heist.members) ? heist.members : [];
          if (members.some((m) => m.id === uid)) return reply('already in crew.', { ephemeral: true });
          if (members.length >= 4) return reply('crew full.', { ephemeral: true });
          const user = await getUser(uid, uname);
          if (user.frozen) return reply('account frozen.', { ephemeral: true });
          const wait = cdLeft(user, 'cd_heist');
          if (wait > 0) return reply(`wait **${fmtWait(wait)}**.`, { ephemeral: true });
          if (Number(user.wallet) < 150) return reply('need **150 cheese chips** for bail.', { ephemeral: true });
          members.push({ id: uid, name: uname, crumb: Number(user.lucky_crumbs) > 0 });
          await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}`, { method: 'PATCH', body: { members } });
          return updateMsg(`crew (${members.length}/4):\n${members.map((m) => `- <@${m.id}>`).join('\n')}\n\n<@${heist.leader_id}> hits **Start Job** when ready.`, {
            title: 'Vault Heist Lobby',
            components: [{ type: 1, components: [{ type: 2, style: 3, label: `Join Crew (${members.length}/4)`, custom_id: `hjoin:${heistId}`, disabled: members.length >= 4 }, { type: 2, style: 1, label: 'Start Job', custom_id: `hgo:${heistId}` }] }],
          });
        }

        if (action === 'hgo') {
          if (heist.status !== 'lobby') return reply('already ran.', { ephemeral: true });
          if (heist.leader_id !== uid) return reply('leader only.', { ephemeral: true });
          const members = Array.isArray(heist.members) ? heist.members : [], hasCrumb = members.some((m) => m.crumb);
          if (members.length === 1) {
            const user = await getUser(uid, uname), wallet = Number(user.wallet), karma = Number(user.karma);
            const outlawMult = karma <= -5 ? 1.15 : 1.0;
            await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}`, { method: 'PATCH', body: { status: 'done' } });
            if (Math.random() < (hasCrumb ? 0.55 : 0.35)) {
              const loot = Math.round(rand(600, 1100) * outlawMult);
              await saveUser(uid, { wallet: wallet + loot, karma: karma - 4, cd_heist: new Date().toISOString(), ...(hasCrumb ? { lucky_crumbs: Math.max(0, Number(user.lucky_crumbs) - 1) } : {}) });
              const prog = await grantProgress(uid, user, { achIds: ['vault_cracker'], passXp: 90, passReason: 'Cleared Solo Heist' });
              return updateMsg(`solo breach cleared! wallet: **${chips(wallet + loot)}**`, { image: animUrl(origin, { anim: 'heist', k: 'SOLO HEIST', w: '1', d: String(loot), sub: 'vault drained' }), components: stashBtn(uid), extras: makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo) });
            } else {
              const alibi = Number(user.fake_alibis) > 0, fine = Math.min(wallet, alibi ? Math.floor(rand(250, 450) / 2) : rand(250, 450));
              await saveUser(uid, { wallet: wallet - fine, karma: karma - 3, cd_heist: new Date().toISOString(), ...(hasCrumb ? { lucky_crumbs: Math.max(0, Number(user.lucky_crumbs) - 1) } : {}), ...(alibi ? { fake_alibis: Number(user.fake_alibis) - 1 } : {}) });
              return updateMsg(`busted! wallet: **${chips(wallet - fine)}**`, { image: animUrl(origin, { anim: 'heist', k: 'SOLO HEIST', w: '0', d: String(-fine), sub: alibi ? 'alibi cut bail' : 'caught inside' }), components: [] });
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
            return updateMsg('laser tripped! whole crew paid bail.', { image: animUrl(origin, { anim: 'heist', k: 'CO-OP HEIST', w: '0', d: '-220', sub: 'laser tripped' }), components: [] });
          }
          const pot = members.length * rand(460, 720);
          await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}`, { method: 'PATCH', body: { status: 'split', pot, choices: {}, split_at: new Date().toISOString() } });
          return updateMsg(`cracked **${chips(pot)}**!\n**Split Clean** or **Snitch & Run** (2+ snitches = busted).\nlocked in: **0/${members.length}**`, {
            title: 'Split or Snitch',
            components: [{ type: 1, components: [{ type: 2, style: 3, label: 'Split Clean', custom_id: `hpick:${heistId}:split` }, { type: 2, style: 4, label: 'Snitch & Run', custom_id: `hpick:${heistId}:snitch` }, { type: 2, style: 2, label: 'Force Payout', custom_id: `hfin:${heistId}` }] }],
          });
        }

        if (action === 'hpick') {
          if (heist.status !== 'split') return reply('split over.', { ephemeral: true });
          const members = Array.isArray(heist.members) ? heist.members : [];
          if (!members.some((m) => m.id === uid)) return reply('not in crew.', { ephemeral: true });
          const choices = heist.choices || {};
          if (choices[uid]) return reply(`already locked **${choices[uid]}**.`, { ephemeral: true });
          choices[uid] = parts[2];
          await sb(`economy_heists?id=eq.${encodeURIComponent(heistId)}`, { method: 'PATCH', body: { choices } });
          heist.choices = choices;
          if (Object.keys(choices).length >= members.length) return await resolveHeistSplit(origin, heist, emMap);
          const waiting = members.filter((m) => !choices[m.id]).map((m) => `<@${m.id}>`).join(', ');
          return updateMsg(`cracked **${chips(heist.pot)}**.\nlocked in: **${Object.keys(choices).length}/${members.length}** (waiting on ${waiting})`, {
            title: 'Split or Snitch',
            components: [{ type: 1, components: [{ type: 2, style: 3, label: 'Split Clean', custom_id: `hpick:${heistId}:split` }, { type: 2, style: 4, label: 'Snitch & Run', custom_id: `hpick:${heistId}:snitch` }, { type: 2, style: 2, label: 'Force Payout', custom_id: `hfin:${heistId}` }] }],
          });
        }

        if (action === 'hfin') {
          if (heist.status !== 'split') return reply('already done.', { ephemeral: true });
          const elapsed = Date.now() - new Date(heist.split_at || heist.created_at).getTime();
          if (elapsed < 25000) return reply(`wait ${Math.ceil((25000 - elapsed) / 1000)}s.`, { ephemeral: true });
          return await resolveHeistSplit(origin, heist, emMap);
        }
      }

      // 21. 1v1 MOUSETRAP DUEL
      if (action === 'dacc' || action === 'ddec' || action === 'dbox') {
        const duelId = parts[1];
        const [rows, emMap] = await Promise.all([sb(`economy_duels?id=eq.${encodeURIComponent(duelId)}&select=*`), getAppEmojis()]);
        const duel = rows && rows[0];
        if (!duel) return reply('duel expired.', { ephemeral: true });

        if (action === 'ddec') {
          if (duel.status !== 'pending') return reply('already started.', { ephemeral: true });
          if (uid !== duel.p1_id && uid !== duel.p2_id) return reply('not your duel.', { ephemeral: true });
          await sb(`economy_duels?id=eq.${encodeURIComponent(duelId)}`, { method: 'PATCH', body: { status: 'done' } });
          return updateMsg(uid === duel.p2_id ? `<@${duel.p2_id}> dodged.` : `<@${duel.p1_id}> cancelled.`, { components: [] });
        }

        if (action === 'dacc') {
          if (duel.status !== 'pending') return reply('expired.', { ephemeral: true });
          if (uid !== duel.p2_id) return reply(`waiting on <@${duel.p2_id}>.`, { ephemeral: true });
          const [p1, p2] = await Promise.all([getUser(duel.p1_id, duel.p1_name), getUser(duel.p2_id, duel.p2_name)]);
          const bet = Number(duel.bet);
          if (Number(p1.wallet) < bet || Number(p2.wallet) < bet) return reply('someone cant cover the bet anymore.', { ephemeral: true });
          await Promise.all([saveUser(duel.p1_id, { wallet: Number(p1.wallet) - bet }), saveUser(duel.p2_id, { wallet: Number(p2.wallet) - bet }), sb(`economy_duels?id=eq.${encodeURIComponent(duelId)}`, { method: 'PATCH', body: { status: 'active', turn_id: duel.p2_id } })]);
          duel.status = 'active'; duel.turn_id = duel.p2_id;
          return updateMsg(`<@${duel.turn_id}> picks first:`, { image: animUrl(origin, { anim: 'duel', o: '', pot: String(bet * 2), tn: duel.p2_name, done: '0' }), components: duelBoardComponents(duel, false) });
        }

        if (action === 'dbox') {
          if (duel.status !== 'active') return reply('duel ended.', { ephemeral: true });
          if (uid !== duel.turn_id) return reply(`it is <@${duel.turn_id}>'s turn.`, { ephemeral: true });
          const idx = Number(parts[2]), opened = Array.isArray(duel.opened) ? [...duel.opened] : [];
          if (opened.includes(idx)) return reply('already opened.', { ephemeral: true });
          opened.push(idx);
          const bet = Number(duel.bet), otherId = uid === duel.p1_id ? duel.p2_id : duel.p1_id;
          if (idx === Number(duel.trap_idx)) {
            const winner = await getUser(otherId);
            await Promise.all([saveUser(otherId, { wallet: Number(winner.wallet) + bet * 2 }), sb(`economy_duels?id=eq.${encodeURIComponent(duelId)}`, { method: 'PATCH', body: { opened, status: 'done' } })]);
            const achIds = ['duel_win'];
            if (opened.length >= 5) achIds.push('last_box');
            const prog = await grantProgress(otherId, winner, { achIds, passXp: 85, passReason: 'Won 1v1 Mousetrap Duel', statBump: { duel_wins: 1 } });
            duel.opened = opened;
            const winName = otherId === duel.p1_id ? duel.p1_name : duel.p2_name;
            return updateMsg(`SNAP on box ${idx + 1}! <@${otherId}> takes **${chips(bet * 2)}**.`, {
              image: animUrl(origin, { anim: 'duel', o: opened.join(','), tr: String(duel.trap_idx), pot: String(bet * 2), tn: winName, done: '1' }),
              components: duelBoardComponents(duel, true),
              extras: makeAchPopupContainers(origin, otherId, winName || 'member', prog.unlocked, prog.passInfo),
            });
          }
          await sb(`economy_duels?id=eq.${encodeURIComponent(duelId)}`, { method: 'PATCH', body: { opened, turn_id: otherId } });
          duel.opened = opened; duel.turn_id = otherId;
          const nextName = otherId === duel.p1_id ? duel.p1_name : duel.p2_name;
          return updateMsg(`box ${idx + 1} clear | <@${otherId}>'s turn:`, { image: animUrl(origin, { anim: 'duel', o: opened.join(','), pot: String(bet * 2), tn: nextName, done: '0' }), components: duelBoardComponents(duel, false) });
        }
      }
    }

    // ================= SLASH COMMANDS =================
    if (ix.type === 2) {
      const cmd = ix.data.name;
      const opts = Object.fromEntries((ix.data.options || []).map((o) => [o.name, o.value]));

      if (cmd === 'help') {
        return { type: 4, data: buildHelpPayload(uid, 'start') };
      }

      if (cmd === 'spawn') {
        if (!isAdminMember(ix)) return reply('admins only.', { ephemeral: true });
        const settings = await getMeta('settings', { catch_channel_id: '' });
        const chId = settings.catch_channel_id || ENV_CATCH_CHANNEL || ix.channel_id;
        const sp = await spawnWildRodent(origin, chId, {
          forceTier: opts.tier || null,
          forceSpeciesId: opts.species ? opts.species.trim().toLowerCase() : null,
        });
        return reply(`spawned **${sp.species.name}** (${sp.species.tier}) in <#${chId}>.`, { ephemeral: true });
      }

      if (cmd === 'submit') {
        const query = (opts.species || '').trim().toLowerCase();
        const attId = opts.photo;
        const attObj = attId ? ix.data.resolved?.attachments?.[attId] : null;
        const rawUrl = (attObj?.url || opts.url || '').trim();
        const note = (opts.note || '').trim().slice(0, 140);

        if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
          return reply('attach a `photo` or paste a direct image `url` (https://...).', { ephemeral: true });
        }

        const [allSp, existingPending] = await Promise.all([
          getSpeciesAll(),
          sb(`rodent_submissions?user_id=eq.${encodeURIComponent(uid)}&status=eq.pending&select=id`),
        ]);
        if ((existingPending || []).length >= 5) {
          return reply('you already have 5 pending submissions waiting for staff review!', { ephemeral: true });
        }

        const species = (allSp || []).find((s) => s.id.toLowerCase() === query || s.name.toLowerCase() === query)
          || (allSp || []).find((s) => s.id.toLowerCase().includes(query) || s.name.toLowerCase().includes(query));
        if (!species) {
          return reply(`could not find species \`${opts.species}\`. check exact names in \`/catalogue\`.`, { ephemeral: true });
        }

        const imgRes = await fetch(rawUrl, { signal: AbortSignal.timeout(4500) });
        if (!imgRes.ok) return reply('could not download that image URL.', { ephemeral: true });
        const ct = (imgRes.headers.get('content-type') || '').toLowerCase();
        if (!ct.startsWith('image/')) return reply('that link is not an image file (needs JPG, PNG, or WebP).', { ephemeral: true });
        const rawBuf = Buffer.from(await imgRes.arrayBuffer());
        if (rawBuf.length > 8_000_000) return reply('image is too large (max 8 MB).', { ephemeral: true });

        const sharpMod = await import('sharp');
        const sharp = sharpMod.default || sharpMod;
        const resized = await sharp(rawBuf)
          .rotate()
          .resize(720, 720, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 82 })
          .toBuffer();

        const subId = shortId();
        await sb('rodent_submissions', {
          method: 'POST',
          body: {
            id: subId,
            user_id: uid,
            username: uname,
            species_id: species.id,
            species_name: species.name,
            image_b64: resized.toString('base64'),
            mime_type: 'image/jpeg',
            note: note || null,
            status: 'pending',
            reward_chips: 500,
          },
        });

        const previewUrl = `${origin}/api/chips?sub=${subId}`;
        return reply(
          `Submitted your photo for **${species.name}** (${species.tier.toUpperCase()})! Staff can review it on the dashboard - if approved, it joins the live spawn pool and you automatically earn **+500 cheese chips + 120 Rat Pass XP**.`,
          { title: 'Photo Submitted for Review', image: previewUrl, ephemeral: true }
        );
      }

      if (cmd === 'catalogue') {
        const [allSpecies, allOwned, catSettings] = await Promise.all([
          getSpeciesAll(),
          sb('user_rodents?select=species_id,count&limit=2000'),
          getMeta('settings', {}, 15000),
        ]);
        const serverCounts = {};
        for (const r of (allOwned || [])) {
          const key = String(r.species_id || '').toLowerCase();
          serverCounts[key] = (serverCounts[key] || 0) + Number(r.count || 0);
        }

        const SP_ICON = {
          alley_rat: '🐀', pantry_mouse: '🐁', cardboard_rat: '📦', tiny_mouse: '🥜',
          cheese_thief: '🧀', lab_mouse: '🧪', hooded_rat: '🎭', sleepy_hamster: '😴',
          guinea_potato: '🥔', dumbo_rat: '👂', albino_rat: '🤍', dwarf_hamster: '💨',
          fancy_mouse: '🎀', chinchilla_fluff: '☁️', gerbil_jumper: '🦘',
          golden_hamster: '🌟', wizard_rat: '🧙', detective_mouse: '🕵️',
          acorn_squirrel: '🌰', stripe_chipmunk: '⚡', king_hamster: '👑',
          shadow_rat: '🌑', royal_dormouse: '💤', capy_lord: '🛁', rat_king: '💎', glitch_hamster: '👾',
        };

        const liveWeights = resolveTierWeights(catSettings);
        const totalWeight = Math.max(0.001, liveWeights.reduce((s, t) => s + t.weight, 0));
        const byTierCount = {};
        for (const s of (allSpecies || [])) byTierCount[s.tier] = (byTierCount[s.tier] || 0) + 1;

        const ordered = [...(allSpecies || [])].sort((a, b) => TIER_ORDER.indexOf(b.tier) - TIER_ORDER.indexOf(a.tier) || a.sell_value - b.sell_value);
        const lines = ordered.map((s) => {
          const tm = liveWeights.find((t) => t.tier === s.tier) || liveWeights[0];
          const odds = ((tm.weight / totalWeight) / Math.max(1, byTierCount[s.tier] || 1)) * 100;
          const sid = String(s.id || '').toLowerCase();
          const srv = serverCounts[sid] || 0;
          const hideName = s.tier === 'secret' && srv === 0;
          const ic = SP_ICON[sid] || tm.fb;
          return `${ic} **${hideName ? '???' : s.name}** (${odds.toFixed(2)}%, ${num(s.sell_value)} cc) - ${srv} in server`;
        });
        return {
          type: 4,
          data: {
            flags: V2_FLAG,
            components: [{
              type: 17,
              components: [{ type: 10, content: `## The Rodent Catalogue\n${lines.join('\n')}` }],
            }],
          },
        };
      }

      if (cmd === 'last') {
        const [settings, recent] = await Promise.all([
          getMeta('settings', { catch_channel_id: '', spawn_min_mins: 12, spawn_max_mins: 15, next_spawn_at: null }, 15000),
          sb('rodent_spawns?select=*&order=spawned_at.desc&limit=5'),
        ]);
        const chId = settings.catch_channel_id || ENV_CATCH_CHANNEL;
        const waiting = chId ? await findLiveWaitingSpawn(chId) : (recent || []).find((r) => !r.caught_by);
        const lastCaught = (recent || []).find((r) => r.caught_by && r.caught_by !== 'expired');
        const winStr = `${settings.spawn_min_mins || 12}-${settings.spawn_max_mins || 15}M`;

        if (waiting) {
          const img = animUrl(origin, { anim: 'lastcard', w: '1', n: waiting.species_name, ago: timeAgo(waiting.spawned_at), win: winStr });
          return reply(`Waiting in <#${waiting.channel_id}> (spawned ${timeAgo(waiting.spawned_at)}).`, { image: img });
        }

        const nextNote = settings.next_spawn_at && Date.now() < new Date(settings.next_spawn_at).getTime()
          ? `Next check <t:${Math.floor(new Date(settings.next_spawn_at).getTime() / 1000)}:R>`
          : `Due any minute now${chId ? ` in <#${chId}>` : ''}!`;
        if (lastCaught) {
          const img = animUrl(origin, {
            anim: 'lastcard', w: '0', n: lastCaught.species_name, t: lastCaught.tier,
            by: lastCaught.caught_by_name || lastCaught.caught_by, ms: fmtMs(lastCaught.catch_ms),
            ago: timeAgo(lastCaught.caught_at), win: winStr,
          });
          return reply(nextNote, { image: img });
        }
        return reply(`No rodents spawned yet${chId ? ` in <#${chId}>` : ''}. ${nextNote}`, { title: 'Last Rodent Check' });
      }

      // ===== ADMIN =====
      if (cmd === 'admin') {
        if (!isAdminMember(ix)) return reply('admins only.', { ephemeral: true });
        const act = opts.action, targetId = opts.member;
        const resolved = targetId ? ix.data.resolved?.users?.[targetId] : null;
        const targetName = pickCleanName(resolved, targetId ? ix.data.resolved?.members?.[targetId] : null);
        const amt = Number(opts.amount || 0), val = (opts.value || '').trim();

        if (act === 'bypass') {
          if (!targetId) return reply('pick a member.', { ephemeral: true });
          const tu = await getUser(targetId, targetName);
          const next = !tu.bypass_cooldowns;
          await saveUser(targetId, { bypass_cooldowns: next });
          return reply(`cooldown bypass for <@${targetId}> -> **${next ? 'ON (no cooldowns)' : 'OFF (normal)'}**.`, { ephemeral: true });
        }
        if (act === 'setcatch') {
          const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
          settings.catch_channel_id = ix.channel_id;
          settings.next_spawn_at = null;
          await setMeta('settings', settings);
          return reply(`wild rodents will now spawn in <#${ix.channel_id}> (timer reset).`, { ephemeral: true });
        }
        if (act === 'forcespawn') {
          const settings = await getMeta('settings', { catch_channel_id: '' });
          const chId = settings.catch_channel_id || ENV_CATCH_CHANNEL || ix.channel_id;
          const isTier = TIER_WEIGHTS.some((t) => t.tier === val.toLowerCase());
          const sp = await spawnWildRodent(origin, chId, { forceTier: isTier ? val.toLowerCase() : null, forceSpeciesId: val && !isTier ? val : null });
          return reply(`spawned **${sp.species.name}** (${sp.species.tier}) in <#${chId}>.`, { ephemeral: true });
        }
        if (act === 'give' || act === 'take' || act === 'set') {
          if (!targetId) return reply('pick a member.', { ephemeral: true });
          const tu = await getUser(targetId, targetName);
          const nextW = act === 'give' ? Number(tu.wallet) + Math.abs(amt) : act === 'take' ? Math.max(0, Number(tu.wallet) - Math.abs(amt)) : Math.max(0, amt);
          await saveUser(targetId, { wallet: nextW });
          return reply(`<@${targetId}> wallet -> **${chips(nextW)}**.`, { ephemeral: true });
        }
        if (act === 'resetcd') {
          if (!targetId) return reply('pick a member.', { ephemeral: true });
          await getUser(targetId, targetName);
          await saveUser(targetId, { cd_daily: null, cd_burrow: null, cd_work: null, cd_forage: null, cd_skill: null, cd_fun: null, cd_expedition: null, cd_crime: null, cd_rob: null, cd_heist: null, cd_casino: null, cd_dark: null });
          return reply(`reset cooldowns for <@${targetId}>.`, { ephemeral: true });
        }
        if (act === 'clearspawn') {
          const settings = await getMeta('settings', { catch_channel_id: '' });
          const chId = settings.catch_channel_id || ENV_CATCH_CHANNEL || ix.channel_id;
          await sb(`rodent_spawns?channel_id=eq.${encodeURIComponent(chId)}&caught_by=is.null`, {
            method: 'PATCH',
            body: { caught_by: 'cleared', caught_by_name: 'admin cleared', caught_at: new Date().toISOString() },
          });
          settings.next_spawn_at = null;
          await setMeta('settings', settings);
          return reply(`cleared any stuck uncaught spawn in <#${chId}>. next tick will drop a fresh rodent.`, { ephemeral: true });
        }
        if (act === 'wipe') {
          if (!targetId) return reply('pick a member.', { ephemeral: true });
          await Promise.all([
            saveUser(targetId, {
              wallet: 100, vault: 0, vault_cap: 2500, karma: 0, bounty: 0, burrow_level: 0,
              daily_streak: 0, padlocks: 0, lucky_crumbs: 0, fake_alibis: 0,
              decoy_traps: 0, bolt_cutters: 0, loaded_dice: 0, tax_dodges: 0, top_hat: false,
              stinky_until: null, magnet_until: null, ghost_cloak_until: null,
              portfolio: {}, items: {}, squad: [], achievements: [],
              pass_xp: 0, pass_level: 0, pass_claimed: 0,
              total_catches: 0, fastest_catch_ms: null, slowest_catch_ms: null,
              purchase_counts: {}, daily_earn_log: {}, daily_earn_count: {}, stats: {},
            }),
            sb(`user_rodents?user_id=eq.${encodeURIComponent(targetId)}`, { method: 'DELETE' }),
          ]);
          return reply(`fully wiped <@${targetId}> (wallet, zoo, pass, badges, stats).`, { ephemeral: true });
        }
        if (act === 'maintenance') {
          const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
          settings.maintenance = !settings.maintenance;
          await setMeta('settings', settings);
          return reply(`maintenance: **${settings.maintenance ? 'ON' : 'OFF'}**.`, { ephemeral: true });
        }
        if (act === 'togglegame') {
          const gk = val.toLowerCase();
          if (!gk) return reply('pass game name in `value`.', { ephemeral: true });
          const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
          const list = Array.isArray(settings.disabled_games) ? settings.disabled_games : [];
          const has = list.includes(gk);
          settings.disabled_games = has ? list.filter((x) => x !== gk) : [...list, gk];
          await setMeta('settings', settings);
          return reply(`\`${gk}\` -> **${has ? 'ENABLED' : 'DISABLED'}**.`, { ephemeral: true });
        }
        if (act === 'marketshock') {
          const sid = val.toLowerCase();
          if (!STOCKS.some((s) => s.id === sid)) return reply('stock must be crumb, gouda, cheddar, or gold.', { ephemeral: true });
          const pct = Math.max(-50, Math.min(80, amt || 25));
          const settings = await getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} });
          settings.market_bias = settings.market_bias || {};
          settings.market_bias[sid] = { hr: Math.floor(Date.now() / 3600000), pct };
          await setMeta('settings', settings);
          return reply(`shocked **${sid}** by **${pct >= 0 ? '+' : ''}${pct}%**.`, { ephemeral: true });
        }
      }

      // ===== ECONOMY GUARD =====
      const [settings, user, perks, emMap] = await Promise.all([
        getMeta('settings', { maintenance: false, disabled_games: [], market_bias: {} }, 15000),
        getUser(uid, uname, dUser.avatar),
        getRolePerks(ix),
        getAppEmojis(),
      ]);
      if (settings.maintenance && !isAdminMember(ix)) return reply('economy paused for maintenance.', { ephemeral: true });
      const disabledGames = Array.isArray(settings.disabled_games) ? settings.disabled_games : [];

      if (cmd === 'rankings') {
        const targetId = opts.member || uid;
        return { type: 4, data: await buildRankingsPayload(origin, opts.tab || 'chips', targetId) };
      }

      if (cmd === 'wrapped') {
        return { type: 4, data: await buildWrappedPayload(origin, uid, uname, 0) };
      }

      if (cmd === 'fake') {
        const lastFake = Number(user.stats?.cd_fake_ts || 0);
        if (!user.bypass_cooldowns && Date.now() - lastFake < 600_000) {
          return reply(`wait **${fmtWait(600_000 - (Date.now() - lastFake))}** before dropping another fake spawn.`, { ephemeral: true });
        }
        const allSp = await getSpeciesAll();
        const q = (opts.species || '').trim().toLowerCase();
        let sp = q ? (allSp || []).find((s) => s.id.toLowerCase() === q || s.name.toLowerCase().includes(q)) : null;
        if (!sp) {
          const juicy = (allSp || []).filter((s) => ['rare', 'epic', 'mythic', 'legendary', 'secret'].includes(s.tier));
          sp = pick(juicy.length ? juicy : (allSp || [{ id: 'glitch_hamster', name: 'Glitch Hamster', tier: 'secret', sell_value: 5000 }]));
        }
        const tierMeta = TIER_WEIGHTS.find((t) => t.tier === sp.tier) || TIER_WEIGHTS[0];
        const nextSt = { ...(user.stats || {}), cd_fake_ts: Date.now() };
        await saveUser(uid, { stats: nextSt });

        const imgUrl = animUrl(origin, { anim: 'rodent', name: sp.name, tier: sp.tier, cap: 'definitely 100% real trust me' });
        const encName = encodeURIComponent(sp.name).slice(0, 40);
        const btns = ['Grab!', 'Catch!', 'Snatch!'].map((lbl, i) => ({
          type: 2,
          style: 2,
          label: lbl,
          custom_id: `fk:${uid}:${encName}:${i}`,
        }));
        return reply(
          `**${tierMeta.tag}** | totally real spawn, definitely not a troll\nworth **${chips(sp.sell_value || 500)}** | hit grab to catch ratio!`,
          {
            title: `${emTxt(emMap, tierMeta.emojiKey, tierMeta.fb)} A wild ${sp.name} hasn't appeared!`,
            image: imgUrl,
            components: [{ type: 1, components: btns }],
          }
        );
      }

      if (cmd === 'luck') {
        const act = opts.action === 'jinx' ? 'jinx' : 'cheer';
        const targetId = opts.member;
        if (!targetId || targetId === uid || ix.data.resolved?.users?.[targetId]?.bot) {
          return reply('pick another real member (you cannot target yourself or a bot).', { ephemeral: true });
        }
        const lastLuck = Number(user.stats?.cd_luck_ts || 0);
        if (!user.bypass_cooldowns && Date.now() - lastLuck < 4 * 3600e3) {
          return reply(`wait **${fmtWait(4 * 3600e3 - (Date.now() - lastLuck))}** before using \`/luck\` again.`, { ephemeral: true });
        }
        const resolved = ix.data.resolved?.users?.[targetId];
        const tUser = await getUser(targetId, pickCleanName(resolved, ix.data.resolved?.members?.[targetId]));
        const mySt = { ...(user.stats || {}), cd_luck_ts: Date.now() };
        if (act === 'cheer') {
          mySt.cheers_sent = Number(mySt.cheers_sent || 0) + 1;
          const tSt = { ...(tUser.stats || {}), lucky_charms: Math.min(5, Number(tUser.stats?.lucky_charms || 0) + 1) };
          await Promise.all([saveUser(uid, { stats: mySt }), saveUser(targetId, { stats: tSt })]);
          return reply(
            `<@${uid}> cheered <@${targetId}>! They gained **+1 Lucky Charm** (${tSt.lucky_charms}/5) - boosts their next crate upgrade and Lucky Double catch chance!`,
            { title: 'Burrow Cheer!' }
          );
        } else {
          await saveUser(uid, { stats: mySt });
          const roasts = [
            `<@${uid}> playfully jinxed <@${targetId}> with a soggy cheese cracker. Watch your next roulette spin!`,
            `<@${uid}> hid a squeaky toy under <@${targetId}>'s floorboards.`,
            `<@${uid}> swapped <@${targetId}>'s aged cheddar for mild store-brand slices.`,
          ];
          return reply(pick(roasts), { title: 'Burrow Jinx!' });
        }
      }

      if (cmd === 'chips') {
        const view = opts.view || 'wallet';
        const targetId = opts.member || uid;
        const resolved = opts.member ? ix.data.resolved?.users?.[targetId] : dUser;
        let targetName = opts.member ? pickCleanName(resolved, ix.data.resolved?.members?.[targetId]) : uname;
        if (targetId !== uid) {
          const tu = await getUser(targetId, targetName, resolved?.avatar).catch(() => null);
          if (!targetName && tu?.username) targetName = tu.username;
        }
        return { type: 4, data: buildCardMessage(origin, view, targetId, targetName, resolved?.avatar || '0') };
      }

      if (cmd === 'inventory') {
        return { type: 4, data: await renderHubPayload(origin, uid, uid, opts.tab || 'items', 0, '', user) };
      }
      if (cmd === 'pass') {
        return { type: 4, data: await renderHubPayload(origin, uid, uid, 'pass', 0, '', user) };
      }
      if (cmd === 'zoo' || cmd === 'stats') {
        const targetId = opts.member || uid;
        const resolved = opts.member ? ix.data.resolved?.users?.[targetId] : dUser;
        const tUser = targetId === uid ? user : await getUser(targetId, pickCleanName(resolved, ix.data.resolved?.members?.[targetId]));
        return { type: 4, data: await renderHubPayload(origin, uid, targetId, cmd === 'stats' ? 'stats' : 'zoo', 0, '', tUser) };
      }

      if (user.frozen) {
        return reply(`economy account frozen.${user.frozen_reason ? ` reason: ${user.frozen_reason}` : ''}`, { ephemeral: true });
      }

      if (cmd === 'shop') {
        return { type: 4, data: await renderShopPayload(origin, uid, opts.category || 'gear', 0, '', user) };
      }

      if (cmd === 'gift') {
        const targetId = opts.member, sid = (opts.species || '').trim().toLowerCase();
        if (targetId === uid || ix.data.resolved?.users?.[targetId]?.bot) return reply('pick a real member.', { ephemeral: true });
        const owned = await sb(`user_rodents?user_id=eq.${encodeURIComponent(uid)}&species_id=eq.${encodeURIComponent(sid)}&select=*`);
        if (!owned || !owned[0] || Number(owned[0].count) < 2) return reply('need at least **2** of that species to gift a duplicate.', { ephemeral: true });
        const allSp = await getSpeciesAll();
        const species = allSp.find((s) => s.id === sid);
        if (!species) return reply('unknown species ID.', { ephemeral: true });

        const tName = pickCleanName(ix.data.resolved?.users?.[targetId], ix.data.resolved?.members?.[targetId]);
        await sb(`user_rodents?user_id=eq.${encodeURIComponent(uid)}&species_id=eq.${encodeURIComponent(sid)}`, { method: 'PATCH', body: { count: Number(owned[0].count) - 1 } });
        const tRows = await sb(`user_rodents?user_id=eq.${encodeURIComponent(targetId)}&species_id=eq.${encodeURIComponent(sid)}&select=*`);
        await getUser(targetId, tName);
        if (tRows && tRows[0]) await sb(`user_rodents?user_id=eq.${encodeURIComponent(targetId)}&species_id=eq.${encodeURIComponent(sid)}`, { method: 'PATCH', body: { count: Number(tRows[0].count) + 1 } });
        else await sb('user_rodents', { method: 'POST', body: { user_id: targetId, species_id: sid, count: 1 } });
        await saveUser(uid, { stats: { ...(user.stats || {}), gifts_sent: Number(user.stats?.gifts_sent || 0) + 1 } });
        return reply(`<@${uid}> gifted a **${species.name}** (${species.tier.toUpperCase()}) to <@${targetId}>.`);
      }

      if (cmd === 'squad') {
        const act = opts.action;
        const [ownedRows, allSpecies] = await Promise.all([sb(`user_rodents?user_id=eq.${encodeURIComponent(uid)}&select=*`), getSpeciesAll()]);
        const spMap = Object.fromEntries((allSpecies || []).map((s) => [s.id, s]));
        const countMap = Object.fromEntries((ownedRows || []).map((r) => [r.species_id, Number(r.count || 1)]));
        const ownedIds = new Set(Object.keys(countMap));
        let squad = Array.isArray(user.squad) ? [...user.squad].filter((id) => ownedIds.has(id)).slice(0, 3) : [];

        if (act === 'auto') {
          squad = [...ownedIds]
            .map((id) => ({ id, pwr: calcRodentPower(spMap[id], countMap[id]) }))
            .filter((x) => spMap[x.id])
            .sort((a, b) => b.pwr - a.pwr)
            .slice(0, 3)
            .map((x) => x.id);
          await saveUser(uid, { squad });
        } else if (act === 'equip') {
          const slot = (opts.slot || 1) - 1, sid = (opts.species || '').trim().toLowerCase();
          if (!ownedIds.has(sid)) return reply('you dont own that species (check IDs in `/zoo`).', { ephemeral: true });
          squad = squad.filter((x) => x !== sid); squad[slot] = sid; squad = squad.filter(Boolean).slice(0, 3);
          await saveUser(uid, { squad });
        }

        const totalPwr = squad.reduce((s, id) => s + calcRodentPower(spMap[id], countMap[id] || 1), 0);
        const squadLines = squad.length
          ? squad.map((id, i) => {
              const cnt = countMap[id] || 1;
              const boostPct = Math.min(30, Math.max(0, cnt - 1) * 5);
              return `${i + 1}. **${spMap[id]?.name || id}** [${(spMap[id]?.tier || '').toUpperCase()}] | pwr **${calcRodentPower(spMap[id], cnt)}**${boostPct > 0 ? ` *(+${boostPct}% dupe boost)*` : ''}`;
            }).join('\n')
          : 'empty. catch rodents first, then run `/squad auto`.';

        if (act === 'view' || act === 'auto' || act === 'equip') {
          const sqParams = { anim: 'squadview', n: uname, pwr: String(totalPwr) };
          squad.forEach((id, i) => {
            const sp = spMap[id];
            if (sp) sqParams[`s${i}`] = `${sp.name}|${sp.tier}|${calcRodentPower(sp, countMap[id] || 1)}`;
          });
          return reply(
            squad.length
              ? `${squadLines}\n\nKeep duplicates in \`/zoo\` for up to **+30% Squad Power** (+5% per extra copy)!`
              : 'Empty squad. Catch rodents first, then run `/squad auto`.',
            { image: animUrl(origin, sqParams) }
          );
        }
        if (!squad.length) return reply('equip a squad first with `/squad auto`.', { ephemeral: true });

        if (act === 'expedition') {
          const wait = cdLeft(user, 'cd_expedition');
          if (wait > 0) return reply(`squad resting, ready in **${fmtWait(wait)}**.`, { ephemeral: true });
          const payMult = Math.max(0.2, Math.min(2.0, Number(settings.payout_mult ?? 0.75)));
          const pay = Math.round((75 + totalPwr * (1.0 + Math.random() * 0.55)) * perks.squadBonus * payMult);
          const gotCrate = Math.random() < (perks.squadBonus > 1 ? 0.32 : 0.24);
          const bag = user.items && typeof user.items === 'object' ? { ...user.items } : {};
          if (gotCrate) bag.mystery_crate = Number(bag.mystery_crate || 0) + 1;
          await saveUser(uid, { wallet: Number(user.wallet) + pay, items: bag, cd_expedition: new Date().toISOString(), ...addDailyEarnPatch(user, 'earn', pay) });
          const prog = await grantProgress(uid, user, { passXp: 65, passReason: 'Completed Squad Expedition', questEvent: 'expedition', fresh: true });
          const qNote = prog.completedQuests?.length ? `\n✅ Rat Pass Quest Complete: **${prog.completedQuests[0].label}** (+${prog.completedQuests[0].xp} XP)` : '';
          return reply(
            `${squadLines}\n\nreturned with **+${chips(pay)}**${gotCrate ? ' + **1 Burrow Crate** (open in `/inventory`)!' : '.'}${qNote}\nwallet: **${chips(Number(user.wallet) + pay)}**`,
            { image: animUrl(origin, { anim: 'squad', m: 'exp', r1: String(totalPwr), pay: String(pay) }), components: stashBtn(uid), extras: makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo) }
          );
        }

        if (act === 'battle') {
          const oppId = opts.member;
          if (!oppId || oppId === uid) return reply('pick another member to battle.', { ephemeral: true });
          const lastBat = Number(user.stats?.cd_battle_ts || 0);
          if (!user.bypass_cooldowns && Date.now() - lastBat < 2 * 3600e3) {
            return reply(`squad catching its breath - next battle in **${fmtWait(2 * 3600e3 - (Date.now() - lastBat))}**.`, { ephemeral: true });
          }
          const [opp, oppOwned] = await Promise.all([
            getUser(oppId, pickCleanName(ix.data.resolved?.users?.[oppId], ix.data.resolved?.members?.[oppId])),
            sb(`user_rodents?user_id=eq.${encodeURIComponent(oppId)}&select=species_id,count`),
          ]);
          const oppCounts = Object.fromEntries((oppOwned || []).map((r) => [r.species_id, Number(r.count || 1)]));
          const oppOwnedSet = new Set(Object.keys(oppCounts));
          let oppSquad = Array.isArray(opp.squad) ? opp.squad.filter((id) => oppOwnedSet.has(id)).slice(0, 3) : [];
          if (!oppSquad.length) {
            oppSquad = [...oppOwnedSet]
              .map((id) => ({ id, pwr: calcRodentPower(spMap[id], oppCounts[id]) }))
              .filter((x) => spMap[x.id])
              .sort((a, b) => b.pwr - a.pwr)
              .slice(0, 3)
              .map((x) => x.id);
          }
          if (!oppSquad.length) return reply(`<@${oppId}> has no rodents yet.`, { ephemeral: true });

          const oppPwr = oppSquad.reduce((s, id) => s + calcRodentPower(spMap[id], oppCounts[id] || 1), 0);
          const myRoll = Math.round(totalPwr * (0.8 + Math.random() * 0.45));
          const oppRoll = Math.round(oppPwr * (0.8 + Math.random() * 0.45));
          const won = myRoll >= oppRoll, reward = 40;
          const nextMyStats = { ...(user.stats || {}), cd_battle_ts: Date.now() };
          if (won) await saveUser(uid, { wallet: Number(user.wallet) + reward, stats: nextMyStats });
          else await Promise.all([saveUser(uid, { stats: nextMyStats }), saveUser(oppId, { wallet: Number(opp.wallet) + reward })]);

          return reply(
            `<@${uid}> (${squad.map((id) => spMap[id]?.name).join(', ')}) | roll **${myRoll}**\n` +
            `<@${oppId}> (${oppSquad.map((id) => spMap[id]?.name).join(', ')}) | roll **${oppRoll}**\n\n` +
            `${won ? `<@${uid}>` : `<@${oppId}>`} wins the clash (**+${chips(reward)}**)!`,
            { image: animUrl(origin, { anim: 'squad', m: 'battle', n1: uname, n2: opp.username || 'Rival', r1: String(myRoll), r2: String(oppRoll), pay: String(reward) }) }
          );
        }
      }

      const wallet = Number(user.wallet), vault = Number(user.vault), cap = Number(user.vault_cap), karma = Number(user.karma);
      const portfolio = user.portfolio && typeof user.portfolio === 'object' ? user.portfolio : {};

      if (cmd === 'bounty') {
        if (!opts.target) {
          const wanted = await sb('economy_users?bounty=gt.0&select=user_id,username,bounty&order=bounty.desc&limit=10');
          if (!wanted || !wanted.length) return reply('wanted board is empty. `/bounty target:@member amount:200`.', { title: 'Wanted Board' });
          return reply(wanted.map((w, i) => `${i + 1}. **${w.username || 'member'}** (<@${w.user_id}>) | **${chips(w.bounty)}**`).join('\n'), { title: 'Wanted Board' });
        }
        const targetId = opts.target, amt = opts.amount || 200;
        if (targetId === uid || ix.data.resolved?.users?.[targetId]?.bot) return reply('pick a member.', { ephemeral: true });
        if (wallet < amt) return reply(`only have **${chips(wallet)}**.`, { ephemeral: true });
        const target = await getUser(targetId, pickCleanName(ix.data.resolved?.users?.[targetId], ix.data.resolved?.members?.[targetId]));
        const newBounty = Number(target.bounty || 0) + amt;
        await Promise.all([saveUser(uid, { wallet: wallet - amt }), saveUser(targetId, { bounty: newBounty })]);
        return reply(`posted **${chips(amt)}** on <@${targetId}>. total bounty: **${chips(newBounty)}**.`, { title: 'Bounty Posted' });
      }

      if (cmd === 'market') {
        const action = opts.action;
        const market = getMarketSnapshot(settings.market_bias || {});
        if (action === 'view') {
          const holdings = market.items.filter((m) => Number(portfolio[m.id] || 0) > 0).map((m) => `${portfolio[m.id]} ${m.id}`);
          return reply(`**street:** ${market.headline}${holdings.length ? `\nholdings: ${holdings.join(', ')}` : ''}`, {
            image: animUrl(origin, { view: 'market' }),
            components: [{ type: 1, components: [{ type: 2, style: 1, label: 'Refresh Chart', custom_id: 'mkt:view' }] }],
          });
        }
        const stockId = opts.stock, qty = opts.shares || 1, stock = market.items.find((m) => m.id === stockId);
        if (!stock) return reply('pick a stock.', { ephemeral: true });
        if (action === 'buy') {
          const cost = stock.price * qty;
          if (wallet < cost) return reply(`costs **${chips(cost)}**, wallet has **${chips(wallet)}**.`, { ephemeral: true });
          const nextPort = { ...portfolio, [stockId]: Number(portfolio[stockId] || 0) + qty };
          await saveUser(uid, { wallet: wallet - cost, portfolio: nextPort });
          const prog = await grantProgress(uid, user, { achIds: wallet - cost === 0 ? ['stock_shark', 'zero_crumbs'] : ['stock_shark'], passXp: 45, passReason: 'Traded on the Cheese Market' });
          return reply(`bought **${qty} ${stock.name}** @ ${stock.price} (**-${chips(cost)}**). holding **${nextPort[stockId]}**.`, {
            extras: makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo),
          });
        }
        if (action === 'sell') {
          const owned = Number(portfolio[stockId] || 0);
          if (owned < qty) return reply(`only hold **${owned} ${stock.name}**.`, { ephemeral: true });
          const gain = stock.price * qty, nextPort = { ...portfolio, [stockId]: owned - qty };
          if (nextPort[stockId] <= 0) delete nextPort[stockId];
          await saveUser(uid, { wallet: wallet + gain, portfolio: nextPort, ...addDailyEarnPatch(user, 'market', gain) });
          return reply(`sold **${qty} ${stock.name}** @ ${stock.price} (**+${chips(gain)}**). wallet: **${chips(wallet + gain)}**.`, { components: stashBtn(uid) });
        }
      }

      if (cmd === 'vault') {
        if (opts.action === 'deposit') {
          const amt = opts.amount ? Math.min(opts.amount, wallet, Math.max(0, cap - vault)) : Math.min(wallet, Math.max(0, cap - vault));
          if (amt <= 0) return reply(`wallet: **${chips(wallet)}** | vault: **${num(vault)} / ${num(cap)}**.`, { ephemeral: true });
          await saveUser(uid, { wallet: wallet - amt, vault: vault + amt });
          return reply(`wallet left: **${chips(wallet - amt)}**`, { image: animUrl(origin, { anim: 'vault', a: 'deposit', amt: String(amt), from: String(vault), to: String(vault + amt), cap: String(cap) }) });
        } else {
          const amt = opts.amount ? Math.min(opts.amount, vault) : vault;
          if (amt <= 0) return reply('vault empty.', { ephemeral: true });
          await saveUser(uid, { wallet: wallet + amt, vault: vault - amt });
          return reply(`wallet now: **${chips(wallet + amt)}**`, { image: animUrl(origin, { anim: 'vault', a: 'withdraw', amt: String(amt), from: String(vault), to: String(vault - amt), cap: String(cap) }) });
        }
      }

      if (cmd === 'pay') {
        const targetId = opts.member, amt = opts.amount;
        if (targetId === uid || ix.data.resolved?.users?.[targetId]?.bot) return reply('pick a member.', { ephemeral: true });
        if (wallet < amt) return reply(`only have **${chips(wallet)}**.`, { ephemeral: true });
        const hasDodge = Number(user.tax_dodges || 0) > 0, tax = hasDodge ? 0 : Math.max(1, Math.floor(amt * 0.05)), sent = amt - tax;
        const target = await getUser(targetId, pickCleanName(ix.data.resolved?.users?.[targetId], ix.data.resolved?.members?.[targetId]));
        await Promise.all([saveUser(uid, { wallet: wallet - amt, ...(hasDodge ? { tax_dodges: Number(user.tax_dodges) - 1 } : {}) }), saveUser(targetId, { wallet: Number(target.wallet) + sent })]);
        return reply(`sent **${chips(sent)}** to <@${targetId}>${hasDodge ? ' (tax dodge)' : ` (-${tax} tax)`}. wallet: **${chips(wallet - amt)}**.`);
      }

      // ===== BRIGHT / POSITIVE GAMES (/earn) =====
      if (cmd === 'earn') {
        const game = opts.game;
        if (disabledGames.includes(game)) return reply(`\`${game}\` is disabled.`, { ephemeral: true });
        const hasMagnet = Boolean(user.magnet_until && new Date(user.magnet_until).getTime() > Date.now());
        const pMult = computePassState(user.pass_xp).passiveMult;
        const fat = fatigueInfo(user);
        const payMult = Math.max(0.2, Math.min(2.0, Number(settings.payout_mult ?? 0.75)));
        const mult = (karma >= 5 ? 1.1 : 1.0) * perks.earnBonus * (hasMagnet ? 1.15 : 1.0) * pMult * fat.mult * payMult;

        if (game === 'burrow') {
          const burrow = BURROWS[Math.min(BURROWS.length - 1, Number(user.burrow_level || 0))];
          if (burrow.daily <= 0) return reply('upgrade burrow in `/shop` first.', { ephemeral: true });
          const wait = cdLeft(user, 'cd_burrow');
          if (wait > 0) return reply(`refills in **${fmtWait(wait)}**.`, { ephemeral: true });
          const pay = Math.round(burrow.daily * mult);
          await saveUser(uid, { wallet: wallet + pay, cd_burrow: new Date().toISOString(), ...addDailyEarnPatch(user, 'earn', pay), ...bumpFatiguePatch(user) });
          return reply(`wallet: **${chips(wallet + pay)}**`, { image: animUrl(origin, { anim: 'work', p: String(pay), sub: `${burrow.name} stash` }), components: stashBtn(uid) });
        }
        if (game === 'daily') {
          const wait = cdLeft(user, 'cd_daily');
          if (wait > 0) return reply(`daily resets in **${fmtWait(wait)}**.`, { ephemeral: true });
          const last = user.cd_daily ? new Date(user.cd_daily).getTime() : 0;
          const streak = (last > 0 && Date.now() - last < 48 * 3600e3) ? Math.min(7, Number(user.daily_streak) + 1) : 1;
          const pay = Math.round((150 + (streak - 1) * 50) * mult);
          await saveUser(uid, { wallet: wallet + pay, daily_streak: streak, karma: karma + 2, cd_daily: new Date().toISOString(), ...addDailyEarnPatch(user, 'earn', pay), ...bumpFatiguePatch(user) });
          const prog = await grantProgress(uid, user, { passXp: 80, passReason: `Claimed Daily Streak (${streak}/7)` });
          return reply(`wallet: **${chips(wallet + pay)}**`, { image: animUrl(origin, { anim: 'daily', s: String(streak), p: String(pay) }), components: stashBtn(uid), extras: makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo) });
        }
        if (game === 'work') {
          const wait = cdLeft(user, 'cd_work');
          if (wait > 0) return reply(`next shift in **${fmtWait(wait)}**.`, { ephemeral: true });
          const pay = Math.round(rand(120, 220) * mult);
          await saveUser(uid, { wallet: wallet + pay, karma: karma + 1, cd_work: new Date().toISOString(), ...addDailyEarnPatch(user, 'earn', pay), ...bumpFatiguePatch(user) });
          const prog = await grantProgress(uid, user, { passXp: 40, passReason: 'Finished a Burrow Shift' });
          return reply(`wallet: **${chips(wallet + pay)}**`, { image: animUrl(origin, { anim: 'work', p: String(pay), sub: pick(WORK_LINES) }), components: stashBtn(uid), extras: makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo) });
        }
        if (game === 'forage') {
          const wait = cdLeft(user, 'cd_forage');
          if (wait > 0) return reply(`wait **${fmtWait(wait)}**.`, { ephemeral: true });
          const roll = Math.random();
          let tier = 'common', base = rand(80, 160);
          if (roll < 0.06) { tier = 'legend'; base = rand(420, 560); }
          else if (roll < 0.28) { tier = 'rare'; base = rand(210, 320); }
          const pay = Math.round(base * mult);
          await saveUser(uid, { wallet: wallet + pay, karma: karma + 1, cd_forage: new Date().toISOString(), ...addDailyEarnPatch(user, 'earn', pay), ...bumpFatiguePatch(user) });
          return reply(`wallet: **${chips(wallet + pay)}**`, { image: animUrl(origin, { anim: 'forage', t: tier, p: String(pay) }), components: stashBtn(uid) });
        }
        if (['dig', 'haggle', 'kitchen'].includes(game)) {
          const wait = cdLeft(user, 'cd_fun');
          if (wait > 0) return reply(`next bright mini-game in **${fmtWait(wait)}**.`, { ephemeral: true });
          const busy = await ensureNoActiveGame(uid);
          if (busy) return reply(busy, { ephemeral: true });

          // Stamp cooldown ON START so players cannot open 5 tabs or reroll!
          await saveUser(uid, { cd_fun: new Date().toISOString() });
          const gameId = shortId();
          if (game === 'dig') {
            const state = { rocks: [0, 1, 2, 3, 4, 5, 6, 7, 8].sort(() => Math.random() - 0.5).slice(0, 2), opened: [], expires_at: Date.now() + 90_000 };
            await sb('economy_games', { method: 'POST', body: { id: gameId, user_id: uid, kind: 'dig', state, status: 'active' } });
            return reply('pick a plot below:', { image: animUrl(origin, { anim: 'dig', o: '', done: '0', pot: '0' }), components: digComponents(gameId, state, false) });
          }
          if (game === 'haggle') {
            const startOffer = rand(120, 165), state = { offer: startOffer, patience: 3, round: 1, expires_at: Date.now() + 90_000 };
            await sb('economy_games', { method: 'POST', body: { id: gameId, user_id: uid, kind: 'haggle', state, status: 'active' } });
            return reply('make your move:', {
              image: animUrl(origin, { anim: 'haggle', o: String(startOffer), p: '3', r: '1', st: 'play' }),
              components: [{ type: 1, components: [{ type: 2, style: 3, label: `Accept (${startOffer})`, custom_id: `hag:${gameId}:take` }, { type: 2, style: 1, label: 'Pitch Quality', custom_id: `hag:${gameId}:pitch` }, { type: 2, style: 4, label: 'Push Higher', custom_id: `hag:${gameId}:push` }] }],
            });
          }
          // Memory + 15s Speed Rush Cheese Kitchen!
          const order = KITCHEN_STEPS.map((s) => pick(s.opts));
          const expMs = Date.now() + 15_000;
          const state = { order, picked: [], expires_at: expMs };
          await sb('economy_games', { method: 'POST', body: { id: gameId, user_id: uid, kind: 'kitchen', state, status: 'active' } });
          return reply(`${KITCHEN_STEPS[0].prompt} (memorize the ticket - it hides after step 1! ends <t:${Math.floor(expMs / 1000)}:R>):`, {
            image: animUrl(origin, { anim: 'kitchen', ord: order.join(','), pk: '', hide: '0' }),
            components: [{ type: 1, components: KITCHEN_STEPS[0].opts.map((o) => ({ type: 2, style: 2, label: o, custom_id: `kit:${gameId}:${o}` })) }],
          });
        }

        // ANTI-CHEAT SPEED QUIZZES (Trivia 8s / Math 10s / Unscramble 12s) - Non-copyable image card + cooldown on start + non-repeating history!
        const wait = cdLeft(user, 'cd_skill');
        if (wait > 0) return reply(`next speed quiz in **${fmtWait(wait)}**.`, { ephemeral: true });
        const busy = await ensureNoActiveGame(uid);
        if (busy) return reply(busy, { ephemeral: true });

        const uStats = user.stats && typeof user.stats === 'object' ? { ...user.stats } : {};
        let quizKind = 'TRIVIA', qText = '', qSub = '', answer = '', choices = [], sec = 8, reward = Math.round(240 * payMult);

        if (game === 'unscramble') {
          quizKind = 'UNSCRAMBLE';
          sec = 12;
          reward = Math.round(210 * payMult);
          const uq = generateUnscrambleQuiz(uStats.seen_words || []);
          qText = uq.q; qSub = uq.sub; answer = uq.answer; choices = uq.choices;
          uStats.seen_words = uq.nextSeen;
        } else if (game === 'math') {
          quizKind = 'QUICK MATH';
          sec = 10;
          reward = Math.round(190 * payMult);
          const mq = generateMathQuiz();
          qText = mq.q; qSub = mq.sub; answer = mq.answer; choices = mq.choices;
        } else {
          quizKind = 'TRIVIA';
          sec = 8;
          reward = Math.round(240 * payMult);
          const tq = await fetchLiveTrivia(uStats.seen_trivia || []);
          qText = tq.q; qSub = tq.sub; answer = tq.answer; choices = tq.choices;
          uStats.seen_trivia = [...(uStats.seen_trivia || []), tq.id].slice(-200);
        }

        // Stamp cd_skill ON START + save seen history + create timed game row!
        const gameId = shortId();
        const expMs = Date.now() + sec * 1000 + 1500; // +1.5s Discord image render grace
        await Promise.all([
          saveUser(uid, { cd_skill: new Date().toISOString(), stats: uStats }),
          sb('economy_games', {
            method: 'POST',
            body: { id: gameId, user_id: uid, kind: 'quiz', state: { kind: quizKind, answer, choices, reward, expires_at: expMs }, status: 'active' },
          }),
        ]);

        return reply(`Timer ends <t:${Math.floor(expMs / 1000)}:R> - tap the answer fast!`, {
          image: animUrl(origin, { anim: 'quiz', k: quizKind, q: qText, sub: qSub, sec: String(sec), rew: String(reward) }),
          components: [{
            type: 1,
            components: choices.map((label, idx) => ({ type: 2, style: 2, label: String(label).slice(0, 75), custom_id: `qza:${gameId}:${idx}` })),
          }],
        });
      }

      // ===== DARK / SHADY GAMES (/shady: includes Roulette & 1v1 Mousetrap Duel!) =====
      if (cmd === 'shady') {
        const game = opts.game;
        if (disabledGames.includes(game)) return reply(`\`${game}\` is disabled.`, { ephemeral: true });
        const payMult = Math.max(0.2, Math.min(2.0, Number(settings.payout_mult ?? 0.75)));
        const outlawMult = (karma <= -5 ? 1.15 : 1.0) * perks.shadyBonus * payMult;

        if (game === 'roulette') {
          const bet = Math.min(1000, opts.bet || 100);
          return await playRouletteSpin(origin, uid, uname, user, bet, opts.pick || 'red', emMap, false);
        }

        if (game === 'duel') {
          const lastDuel = Number(user.stats?.cd_duel_ts || 0);
          if (!user.bypass_cooldowns && Date.now() - lastDuel < 300_000) {
            return reply(`wait **${fmtWait(300_000 - (Date.now() - lastDuel))}** before starting another duel.`, { ephemeral: true });
          }
          const targetId = opts.target, bet = Math.max(50, opts.bet || 100);
          if (!targetId || targetId === uid || ix.data.resolved?.users?.[targetId]?.bot) return reply('pick a real `target` to duel.', { ephemeral: true });
          if (wallet < bet) return reply(`only have **${chips(wallet)}**.`, { ephemeral: true });
          const target = await getUser(targetId, pickCleanName(ix.data.resolved?.users?.[targetId], ix.data.resolved?.members?.[targetId]));
          const targetName = target.username || 'member';
          if (Number(target.wallet) < bet) return reply(`<@${targetId}> only has **${chips(target.wallet)}**.`, { ephemeral: true });
          const duelId = shortId();
          await Promise.all([saveUser(uid, { stats: { ...(user.stats || {}), cd_duel_ts: Date.now() } }), sb('economy_duels', { method: 'POST', body: { id: duelId, p1_id: uid, p1_name: uname, p2_id: targetId, p2_name: targetName, bet, trap_idx: rand(0, 5), opened: [], turn_id: targetId, status: 'pending' } })]);
          return reply(`<@${targetId}>, <@${uid}> challenged you to 1v1 Mousetrap Roulette for **${chips(bet)}** each (pot **${chips(bet * 2)}**).`, {
            title: '1v1 Mousetrap Duel',
            components: [{ type: 1, components: [{ type: 2, style: 3, label: `Accept (${num(bet)})`, custom_id: `dacc:${duelId}` }, { type: 2, style: 2, label: 'Dodge', custom_id: `ddec:${duelId}` }] }],
          });
        }

        if (game === 'crime') {
          const wait = cdLeft(user, 'cd_crime');
          if (wait > 0) return reply(`wait **${fmtWait(wait)}**.`, { ephemeral: true });
          if (Math.random() < 0.5) {
            const win = Math.round(rand(220, 380) * outlawMult);
            await saveUser(uid, { wallet: wallet + win, karma: karma - 2, cd_crime: new Date().toISOString(), ...addDailyEarnPatch(user, 'shady', win) });
            return reply(`wallet: **${chips(wallet + win)}**`, { image: animUrl(origin, { anim: 'heist', k: 'ALLEY CRIME', w: '1', d: String(win), sub: 'clean getaway' }), components: stashBtn(uid) });
          } else {
            const alibi = Number(user.fake_alibis) > 0, fine = Math.min(wallet, alibi ? Math.floor(rand(120, 220) / 2) : rand(120, 220));
            await saveUser(uid, { wallet: wallet - fine, karma: karma - 1, cd_crime: new Date().toISOString(), ...(alibi ? { fake_alibis: Number(user.fake_alibis) - 1 } : {}) });
            return reply(`wallet: **${chips(wallet - fine)}**`, { image: animUrl(origin, { anim: 'heist', k: 'ALLEY CRIME', w: '0', d: String(-fine), sub: alibi ? 'alibi cut bail' : 'caught' }) });
          }
        }

        if (game === 'rob') {
          const wait = cdLeft(user, 'cd_rob');
          if (wait > 0) return reply(`wait **${fmtWait(wait)}**.`, { ephemeral: true });
          const targetId = opts.target;
          if (!targetId || targetId === uid || ix.data.resolved?.users?.[targetId]?.bot) return reply('pick a member.', { ephemeral: true });
          if (wallet < 200) return reply('need **200 cheese chips** for bail.', { ephemeral: true });
          const victim = await getUser(targetId, pickCleanName(ix.data.resolved?.users?.[targetId], ix.data.resolved?.members?.[targetId])), vWallet = Number(victim.wallet);
          if (victim.ghost_cloak_until && new Date(victim.ghost_cloak_until).getTime() > Date.now()) return reply(`<@${targetId}> is ghost cloaked.`, { ephemeral: true });
          if (vWallet < 200) return reply(`<@${targetId}> barely has 200 cheese chips.`, { ephemeral: true });
          if (victim.rob_shield_until && new Date(victim.rob_shield_until).getTime() > Date.now()) return reply(`<@${targetId}> was hit recently.`, { ephemeral: true });

          // Moldy Sock 2h Stinky Aura repels 50% of rob attempts!
          if (victim.stinky_until && new Date(victim.stinky_until).getTime() > Date.now() && Math.random() < 0.5) {
            await saveUser(uid, { cd_rob: new Date().toISOString() });
            return reply(`<@${targetId}> smells like a Moldy Sock! you gagged and ran away empty-handed.`, {
              image: animUrl(origin, { anim: 'heist', k: 'PICKPOCKET', w: '0', d: '0', sub: 'repelled by moldy sock!' }),
            });
          }

          // Cardboard Cheese Wheel Decoy Trap tricks robbers!
          if (Number(victim.decoy_traps || 0) > 0) {
            const fine = Math.min(wallet, 200);
            await Promise.all([
              saveUser(targetId, { decoy_traps: Number(victim.decoy_traps) - 1 }),
              saveUser(uid, { wallet: wallet - fine, karma: karma - 1, cd_rob: new Date().toISOString() }),
            ]);
            return reply(`you stole <@${targetId}>'s **Cardboard Cheese Wheel** decoy! fined **-${chips(fine)}** in embarrassment.`, {
              image: animUrl(origin, { anim: 'heist', k: 'DECOY TRAP!', w: '0', d: String(-fine), sub: 'stole cardboard cheddar' }),
            });
          }

          let usedCutters = false, subNote = 'pocket picked';
          if (Number(victim.padlocks) > 0) {
            if (Number(user.bolt_cutters || 0) > 0) {
              usedCutters = true; subNote = 'bolt cutters broke padlock';
              await saveUser(targetId, { padlocks: Number(victim.padlocks) - 1 });
            } else {
              const fine = Math.min(wallet, 180);
              await Promise.all([saveUser(targetId, { padlocks: Number(victim.padlocks) - 1 }), saveUser(uid, { wallet: wallet - fine, karma: karma - 2, cd_rob: new Date().toISOString() })]);
              return reply(`padlock snapped! wallet: **${chips(wallet - fine)}**`, { image: animUrl(origin, { anim: 'heist', k: 'PICKPOCKET', w: '0', d: String(-fine), sub: 'padlock blocked' }) });
            }
          }
          if (Math.random() < 0.5) {
            const stolen = Math.max(40, Math.floor(vWallet * (rand(15, 35) / 100))), bountyClaim = Number(victim.bounty || 0), totalGain = stolen + bountyClaim;
            await Promise.all([
              saveUser(targetId, { wallet: vWallet - stolen, rob_shield_until: new Date(Date.now() + 12 * 3600e3).toISOString(), bounty: 0 }),
              saveUser(uid, { wallet: wallet + totalGain, karma: karma - 3, cd_rob: new Date().toISOString(), ...(usedCutters ? { bolt_cutters: Number(user.bolt_cutters) - 1 } : {}) }),
            ]);
            return reply(`hit <@${targetId}> for **+${chips(stolen)}**${bountyClaim > 0 ? ` + **${chips(bountyClaim)}** bounty` : ''}. wallet: **${chips(wallet + totalGain)}**`, {
              image: animUrl(origin, { anim: 'heist', k: 'PICKPOCKET', w: '1', d: String(totalGain), sub: subNote }),
              components: [{ type: 1, components: [{ type: 2, style: 2, label: 'Stash in Vault', custom_id: `dep:${uid}` }, { type: 2, style: 4, label: 'Revenge: 200 Bounty', custom_id: `bty:${targetId}:${uid}` }] }],
            });
          } else {
            const alibi = Number(user.fake_alibis) > 0, fine = Math.min(wallet, alibi ? Math.floor(rand(150, 260) / 2) : rand(150, 260));
            await saveUser(uid, { wallet: wallet - fine, karma: karma - 2, cd_rob: new Date().toISOString(), ...(alibi ? { fake_alibis: Number(user.fake_alibis) - 1 } : {}), ...(usedCutters ? { bolt_cutters: Number(user.bolt_cutters) - 1 } : {}) });
            return reply(`caught robbing <@${targetId}>. wallet: **${chips(wallet - fine)}**`, { image: animUrl(origin, { anim: 'heist', k: 'PICKPOCKET', w: '0', d: String(-fine), sub: 'busted' }) });
          }
        }

        if (game === 'heist') {
          const wait = cdLeft(user, 'cd_heist');
          if (wait > 0) return reply(`wait **${fmtWait(wait)}**.`, { ephemeral: true });
          if (wallet < 150) return reply('need **150 cheese chips** for bail.', { ephemeral: true });
          const heistId = shortId();
          await sb('economy_heists', { method: 'POST', body: { id: heistId, leader_id: uid, status: 'lobby', pot: 0, members: [{ id: uid, name: uname, crumb: Number(user.lucky_crumbs) > 0 }], choices: {} } });
          return reply(`crew (1/4):\n- <@${uid}>\n\nothers can join, or hit **Start Job** to run solo.`, {
            title: 'Vault Heist Lobby',
            components: [{ type: 1, components: [{ type: 2, style: 3, label: 'Join Crew (1/4)', custom_id: `hjoin:${heistId}` }, { type: 2, style: 1, label: 'Start Job', custom_id: `hgo:${heistId}` }] }],
          });
        }

        if (['blackjack', 'cups', 'safecrack'].includes(game)) {
          const wait = cdLeft(user, 'cd_dark');
          if (wait > 0) return reply(`next back-alley game in **${fmtWait(wait)}**.`, { ephemeral: true });
          const busy = await ensureNoActiveGame(uid);
          if (busy) return reply(busy, { ephemeral: true });

          const gameId = shortId();
          if (game === 'safecrack') {
            const expMs = Date.now() + 45_000;
            const state = { code: [1, 2, 3, 4].sort(() => Math.random() - 0.5).slice(0, 3), cur: [], tries: [], expires_at: expMs };
            await Promise.all([
              saveUser(uid, { cd_dark: new Date().toISOString() }),
              sb('economy_games', { method: 'POST', body: { id: gameId, user_id: uid, kind: 'safecrack', state, status: 'active' } }),
            ]);
            return reply(`enter 3 unique digits (locks <t:${Math.floor(expMs / 1000)}:R>):`, { image: animUrl(origin, { anim: 'safe', cur: '', left: '4', ex: '0', nr: '0', st: 'play' }), components: safeComponents(gameId, state, false) });
          }
          const bet = Math.min(1000, opts.bet || 100);
          if (wallet < bet) return reply(`only have **${chips(wallet)}**.`, { ephemeral: true });
          if (game === 'cups') {
            const startIdx = rand(0, 2), pairs = [[0, 1], [1, 2], [0, 2]], moves = [pick(pairs), pick(pairs), pick(pairs)];
            let pos = startIdx;
            for (const [a, b] of moves) { if (pos === a) pos = b; else if (pos === b) pos = a; }
            await Promise.all([saveUser(uid, { wallet: wallet - bet, cd_dark: new Date().toISOString() }), sb('economy_games', { method: 'POST', body: { id: gameId, user_id: uid, kind: 'cups', state: { bet, startIdx, endIdx: pos, expires_at: Date.now() + 90_000 }, status: 'active' } })]);
            return reply(`bet: **${chips(bet)}** (2.5x). track the chip:`, {
              image: animUrl(origin, { anim: 'cups', st: 'shuffle', s: String(startIdx), m: moves.map(([a, b]) => `${a}${b}`).join(',') }),
              components: [{ type: 1, components: [0, 1, 2].map((i) => ({ type: 2, style: 2, label: `Cup ${i + 1}`, custom_id: `cup:${gameId}:${i}` })) }],
            });
          }
          const deck = drawDeck(), player = [deck.pop(), deck.pop()], dealer = [deck.pop(), deck.pop()], pVal = handValue(player), newWallet = wallet - bet;
          if (pVal === 21) {
            const payout = Math.floor(bet * 2.5);
            await saveUser(uid, { wallet: newWallet + payout, karma: karma - 1, cd_dark: new Date().toISOString() });
            return reply(`natural 21! **+${chips(payout - bet)}** | wallet: **${chips(newWallet + payout)}**`, { image: animUrl(origin, { anim: 'bj', p: player.join(','), d: dealer.join(','), pv: '21', dv: String(handValue(dealer)), st: 'bj', b: String(bet) }), components: stashBtn(uid) });
          }
          await Promise.all([saveUser(uid, { wallet: newWallet, cd_dark: new Date().toISOString() }), sb('economy_games', { method: 'POST', body: { id: gameId, user_id: uid, kind: 'bj', state: { deck, player, dealer, bet, expires_at: Date.now() + 90_000 }, status: 'active' } })]);
          return reply(`bet: **${chips(bet)}** | hand: **${pVal}**`, {
            image: animUrl(origin, { anim: 'bj', p: player.join(','), d: `${dealer[0]},??`, pv: String(pVal), dv: `${handValue([dealer[0]])}+?`, st: 'play', b: String(bet) }),
            components: [{ type: 1, components: [{ type: 2, style: 3, label: 'Hit', custom_id: `bj:${gameId}:hit` }, { type: 2, style: 2, label: 'Stand', custom_id: `bj:${gameId}:stand` }, { type: 2, style: 1, label: 'Double', custom_id: `bj:${gameId}:dbl`, disabled: newWallet < bet }] }],
          });
        }

        const wait = cdLeft(user, 'cd_casino');
        if (wait > 0) return reply(`next casino bet in **${fmtWait(wait)}**.`, { ephemeral: true });
        const bet = Math.min(1000, opts.bet || 100);
        if (wallet < bet) return reply(`only have **${chips(wallet)}**.`, { ephemeral: true });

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
        await saveUser(uid, { wallet: newWallet, karma: karma - 1, cd_casino: new Date().toISOString(), ...(hasLoaded ? { loaded_dice: Number(user.loaded_dice) - 1 } : {}), ...(payout > bet ? addDailyEarnPatch(user, 'shady', payout - bet) : {}) });
        const prog = await grantProgress(uid, user, { achIds: newWallet === 0 ? ['gambler', 'zero_crumbs'] : ['gambler'], passXp: won ? 55 : 15, passReason: `Played ${game}`, statBump: { casino_plays: 1 }, questEvent: won ? 'casino_win' : null });
        return reply(`${hasLoaded ? '(loaded dice) ' : ''}wallet: **${chips(newWallet)}**`, {
          image: imgUrl,
          components: won ? stashBtn(uid) : [],
          extras: makeAchPopupContainers(origin, uid, uname, prog.unlocked, prog.passInfo),
        });
      }
    }
  } catch (err) {
    return reply(`error: \`${err.message.slice(0, 140)}\``, { ephemeral: true });
  }

  return null;
}

// ===== RELIABLE AUTO-DEFER VIA @vercel/functions waitUntil =====
async function deliverDeferred(ix, result) {
  if (!result || !ix.token) return;
  const base = `https://discord.com/api/v10/webhooks/${APP_ID}/${ix.token}`;
  const isCompOrModal = ix.type === 3 || ix.type === 5;
  try {
    if (isCompOrModal && result.type === 4) {
      const followupBody = {
        flags: V2_FLAG | ((result.data?.flags || 0) & 64),
        components: sanitizeV2Components(result.data?.components || []),
        ...(result.data?.allowed_mentions ? { allowed_mentions: result.data.allowed_mentions } : {}),
      };
      const r = await fetch(`${base}?with_components=true`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(followupBody),
      });
      if (!r.ok) {
        const errTxt = await r.text().catch(() => '');
        await fetch(`${base}?with_components=true`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            flags: V2_FLAG | 64,
            components: [{ type: 10, content: `reply fallback (${r.status}): ${errTxt.slice(0, 220)}` }],
          }),
        }).catch(() => {});
      }
      return;
    }

    const payload = {
      flags: V2_FLAG,
      components: sanitizeV2Components(result.data?.components || []),
      ...(result.data?.allowed_mentions ? { allowed_mentions: result.data.allowed_mentions } : {}),
    };
    const r = await fetch(`${base}/messages/@original?with_components=true`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (r.ok) return;
    const errTxt = await r.text().catch(() => '');
    await fetch(`${base}?with_components=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        flags: V2_FLAG | 64,
        components: [{ type: 10, content: `reply fallback (${r.status}): ${errTxt.slice(0, 220)}` }],
      }),
    }).catch(() => {});
  } catch (e) {
    await fetch(`${base}?with_components=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        flags: V2_FLAG | 64,
        components: [{ type: 10, content: `deferred error: ${String(e?.message || e).slice(0, 220)}` }],
      }),
    }).catch(() => {});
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
  if (ix.type === 2) waitUntil(maybePassiveSpawn(origin));
  const work = handleInteraction(ix, origin).catch((err) =>
    reply(`error: \`${String(err?.message || err).slice(0, 140)}\``, { ephemeral: true })
  );

  if ((ix.type === 2 || ix.type === 3 || ix.type === 5) && !isModalTrigger(ix)) {
    const TIMEOUT = Symbol('defer');
    let timer;
    const raced = await Promise.race([
      work,
      new Promise((resolve) => { timer = setTimeout(() => resolve(TIMEOUT), 1900); }),
    ]);
    clearTimeout(timer);

    if (raced !== TIMEOUT) {
      return raced ? Response.json(raced) : new Response('bad request', { status: 400 });
    }

    waitUntil(work.then((res) => deliverDeferred(ix, res)).catch(() => {}));
    if (ix.type === 3 || (ix.type === 5 && ix.message)) return Response.json({ type: 6 });
    const deferEph = ix.type === 5
      || ['admin', 'spawn', 'submit', 'wrapped', 'giveaway', 'remind'].includes(ix.data?.name)
      || (ix.data?.name === 'event' && ix.data?.options?.[0]?.name !== 'list');
    return Response.json(deferEph ? { type: 5, data: { flags: 64 } } : { type: 5 });
  }

  const result = await work;
  return result ? Response.json(result) : new Response('bad request', { status: 400 });
}
