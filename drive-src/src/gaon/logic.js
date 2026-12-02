// APNA GAON – the rules of the game, with no 3D and no screen: state, economy, farming, animals, building placement,
// orders, quests, levels and the saved game. Every action checks what it needs first and changes nothing when it fails,
// so coins and items can never go negative and no reward is paid twice. Time is passed in (ms), so crops and animals
// keep growing while the game is closed, and the tests can run in Node.
import { ITEMS, CROPS, ANIMALS, BUILDINGS, REPAIRS, QUESTS, ORDER_POOL, CELL, PEN_SIZE, levelOf } from './data.js';

export const SAVE_VERSION = 1;
export const PLOTS = 6;
export const MAX_ORDERS = 3;
// the area where buildings may be placed (world metres) and the start of the game
export const WORLD = { x0: -127, x1: 127, z0: -115, z1: 83 };

export function newGame(seed = (Date.now() % 100000) + 1) {
  return {
    v: SAVE_VERSION, seed, coins: 120, xp: 0, earned: 0, inv: { wood: 2, water: 4, fodder: 2 },
    house: 0, well: 0, plots: Array.from({ length: PLOTS }, () => ({ st: 'weeds' })), animals: [], buildings: [], orders: [], nextOrderAt: 0,
    q: { i: 0, n: 0, id: 'q1' }, done: [], uid: 1, stats: { harvests: 0, orders: 0, sold: 0, built: 0 },
    player: { x: 0, z: 58, ry: Math.PI }, name: 'Apna Gaon', avatar: { fem: 0, tint: 0xe8402a }, clock: 8 * 60, tutorial: 1,
  };
}
// ---------------- small helpers ----------------
const R = s => { s.seed = (s.seed * 16807) % 2147483647; return (s.seed - 1) / 2147483646; };
const okInt = (v, d = 0) => (Number.isFinite(v) ? Math.max(0, Math.floor(v)) : d);
export const count = (s, item) => s.inv[item] || 0;
export const level = s => levelOf(s.xp);
export const isHome = id => BUILDINGS[id] && BUILDINGS[id].cat === 'Homes';
export const has = (s, id) => s.buildings.some(b => b.id === id);
export function population(s) { return 8 + (s.house ? 2 : 0) + s.buildings.reduce((a, b) => a + (BUILDINGS[b.id].pop || 0), 0); }
export function happiness(s) { return Math.min(100, 35 + (s.house ? 5 : 0) + (s.well ? 10 : 0) + s.buildings.reduce((a, b) => a + (BUILDINGS[b.id].happy || 0), 0)); }
// can the player pay this cost? (coins and any items)
export function canPay(s, cost) { for (const k in cost) { if (k === 'coins') { if (s.coins < cost.coins) return false; } else if (count(s, k) < cost[k]) return false; } return true; }
export function missing(s, cost) { const out = []; for (const k in cost) { const have = k === 'coins' ? s.coins : count(s, k); if (have < cost[k]) out.push(`${cost[k] - have} ${k === 'coins' ? 'coins' : ITEMS[k].name.toLowerCase()}`); } return out; }
function pay(s, cost) { for (const k in cost) { if (k === 'coins') s.coins -= cost.coins; else s.inv[k] = count(s, k) - cost[k]; } }
function give(s, k, n, out) { if (!n) return; if (k === 'coins') { s.coins += n; s.earned += n; emit(s, 'earn', null, 0, out); } else if (k === 'xp') addXp(s, n, out); else s.inv[k] = count(s, k) + n; }
function addXp(s, n, out) { const a = level(s); s.xp += n; const b = level(s); if (b > a) out.events.push({ t: 'levelup', level: b }); }
const res = () => ({ ok: true, events: [] });
const fail = msg => ({ ok: false, msg, events: [] });

// ---------------- quests ----------------
export const quest = s => QUESTS[s.q.i] || null;
// a game event (ev, id, n): moves the current quest on; finishing it pays the reward once and starts the next one
export function emit(s, ev, id, n, out) {
  const Q = quest(s); if (!Q || s.done.includes(Q.id)) return;
  const g = Q.goal; if (g.ev !== ev) return;
  if (g.id && g.id !== id) return;
  if (ev === 'population') s.q.n = population(s); else if (ev === 'earn') s.q.n = s.earned; else s.q.n += n || 1;
  if (s.q.n >= g.n) {
    s.done.push(Q.id); s.q = { i: s.q.i + 1, n: 0, id: (QUESTS[s.q.i + 1] || {}).id || '' };
    out.events.push({ t: 'quest', quest: Q });
    for (const k in Q.reward) give(s, k, Q.reward[k], out);
    const N = quest(s); if (N) { if (N.goal.ev === 'population' || N.goal.ev === 'earn') emit(s, N.goal.ev, null, 0, out); if (N.goal.ev === 'build' && N.goal.id && (s.buildings.some(b => b.id === N.goal.id) || (N.goal.id === 'house' && s.buildings.some(b => isHome(b.id))))) emit(s, 'build', N.goal.id, 1, out); }
  }
}
export function event(s, ev, id, n = 1) { const out = res(); emit(s, ev, id, n, out); return out; }

// ---------------- gathering ----------------
export function gather(s, item, n) { if (!ITEMS[item] || n <= 0) return fail('Nothing here'); const out = res(); give(s, item, n, out); addXp(s, 2, out); return out; }
// something found or caught (fish, mangoes, treasure, the runaway chicken): items and/or coins, and its quest event
export function found(s, ev, items = {}, xp = 5) { const out = res(); for (const k in items) if ((k === 'coins' || ITEMS[k]) && items[k] > 0) give(s, k, Math.floor(items[k]), out); addXp(s, xp, out); emit(s, ev, null, ev === 'mango' ? (items.mango || 1) : ev === 'fish' ? 1 : 1, out); return out; }
export function cricket(s, runs) { const out = res(); runs = okInt(runs); if (runs) give(s, 'coins', runs * 3, out); addXp(s, 4 + runs, out); emit(s, 'cricket', null, runs, out); return out; }

// ---------------- repairs ----------------
export function repair(s, what) {
  const P = REPAIRS[what]; if (!P) return fail('Nothing to repair');
  if (s[what]) return fail('Already repaired');
  if (!canPay(s, P.cost)) return fail('Need ' + missing(s, P.cost).join(', '));
  const out = res(); pay(s, P.cost); s[what] = 1; addXp(s, P.xp, out); emit(s, 'repair', what, 1, out); return out;
}

// ---------------- farming ----------------
export function cropProgress(p, now) { if (p.st !== 'planted' || !p.wateredAt) return 0; return Math.min(1, Math.max(0, (now - p.wateredAt) / (CROPS[p.crop].grow * 1000))); }
export function cropStage(p, now) { if (p.st !== 'planted') return -1; const k = cropProgress(p, now); return k >= 1 ? 3 : k >= 0.6 ? 2 : k >= 0.25 ? 1 : 0; }   // 0 seedling … 3 ready
export function plotAction(p, now) { if (p.st === 'weeds') return 'clear'; if (p.st === 'empty') return 'plant'; if (!p.wateredAt) return 'water'; return cropProgress(p, now) >= 1 ? 'harvest' : 'growing'; }
// khaad: 2 gobar on a growing field brings the harvest half-way closer
export function fertilize(s, i, now) {
  const p = s.plots[i]; if (!p || plotAction(p, now) !== 'growing') return fail('Only a growing field needs khaad'); if (count(s, 'gobar') < 2) return fail('Need 2 💩 gobar');
  const left = CROPS[p.crop].grow * 1000 - (now - p.wateredAt); s.inv.gobar -= 2; p.wateredAt -= Math.round(left / 2); const out = res(); addXp(s, 4, out); emit(s, 'khaad', null, 1, out); return out;
}
export function clearPlot(s, i) {
  const p = s.plots[i]; if (!p || p.st !== 'weeds') return fail('This plot is already clear');
  const out = res(); s.plots[i] = { st: 'empty' }; give(s, 'wood', 1, out); give(s, 'stone', 1, out); addXp(s, 8, out); emit(s, 'clear', null, 1, out); return out;
}
export function plant(s, i, crop, now) {
  const p = s.plots[i], C = CROPS[crop]; if (!p || !C) return fail('Cannot plant here');
  if (p.st !== 'empty') return fail(p.st === 'weeds' ? 'Clear the weeds first' : 'Something is already growing here');
  if (level(s) < C.level) return fail(`${C.name} unlocks at level ${C.level}`);
  if (s.coins < C.seed) return fail(`Seeds cost ${C.seed} coins`);
  const out = res(); s.coins -= C.seed; s.plots[i] = { st: 'planted', crop, plantedAt: now, wateredAt: 0 }; addXp(s, 4, out); emit(s, 'plant', crop, 1, out); return out;
}
export function water(s, i, now) {
  const p = s.plots[i]; if (!p || p.st !== 'planted') return fail('Nothing planted here');
  if (p.wateredAt) return fail('Already watered');
  const need = CROPS[p.crop].water; if (count(s, 'water') < need) return fail(`Need ${need} water: fill up at the pond or the well`);
  const out = res(); s.inv.water -= need; p.wateredAt = now; addXp(s, 2, out); emit(s, 'water', p.crop, 1, out); return out;
}
export function harvest(s, i, now) {
  const p = s.plots[i]; if (!p || p.st !== 'planted') return fail('Nothing to harvest');
  if (cropProgress(p, now) < 1) return fail('Not ready yet');
  const C = CROPS[p.crop], out = res(); give(s, C.item, C.yield, out); give(s, 'fodder', 1, out); s.plots[i] = { st: 'empty' }; s.stats.harvests++; addXp(s, 10, out); out.got = { item: C.item, n: C.yield };
  emit(s, 'harvest', p.crop, 1, out); return out;
}

// ---------------- animals ----------------
export function buyAnimal(s, kind, now) {
  const A = ANIMALS[kind]; if (!A) return fail('Unknown animal');
  if (level(s) < A.level) return fail(`${A.name} unlocks at level ${A.level}`);
  if (s.animals.length >= PEN_SIZE) return fail('The animal pen is full');
  if (s.coins < A.cost) return fail(`A ${A.name.toLowerCase()} costs ${A.cost} coins`);
  const out = res(); s.coins -= A.cost; s.animals.push({ uid: s.uid++, kind, fedAt: 0 }); addXp(s, 15, out); emit(s, 'buyAnimal', kind, 1, out); void now; return out;
}
export function animalState(a, now) { if (!a.fedAt) return 'hungry'; return now - a.fedAt >= ANIMALS[a.kind].cooldown * 1000 ? 'ready' : 'busy'; }
export function feed(s, uid, now) {
  const a = s.animals.find(q => q.uid === uid); if (!a) return fail('No animal');
  if (a.fedAt) return fail(animalState(a, now) === 'ready' ? 'Collect first' : 'Already fed');
  const A = ANIMALS[a.kind]; if (count(s, 'fodder') < A.food) return fail(`Need ${A.food} fodder`);
  const out = res(); s.inv.fodder -= A.food; a.fedAt = now; addXp(s, 3, out); return out;
}
export function collect(s, uid, now) {
  const a = s.animals.find(q => q.uid === uid); if (!a) return fail('No animal');
  if (animalState(a, now) !== 'ready') return fail('Not ready yet');
  const A = ANIMALS[a.kind], out = res(); give(s, A.product, A.qty, out); a.fedAt = 0; addXp(s, 6, out); out.got = { item: A.product, n: A.qty }; emit(s, 'collect', A.product, A.qty, out); return out;
}

// ---------------- market ----------------
export const sellPrice = (s, item) => Math.floor((ITEMS[item].sell || 0) * (has(s, 'kirana') ? 1.1 : 1));
// bonus: the mandi pays a little more when you bring a full trolley or cart (at most +25%)
export function sell(s, item, n = 1, bonus = 1) {
  const I = ITEMS[item]; if (!I || !I.sell) return fail('Mohan does not buy that');
  n = okInt(n); if (n < 1 || count(s, item) < n) return fail('Not enough ' + (I ? I.name.toLowerCase() : 'items'));
  const out = res(), price = Math.floor(sellPrice(s, item) * n * Math.min(1.25, Math.max(1, +bonus || 1))); s.inv[item] -= n; give(s, 'coins', price, out); s.stats.sold += n; addXp(s, Math.max(1, Math.round(n / 2)), out); out.price = price; emit(s, 'sell', item, n, out); return out;
}
export function buy(s, item, n = 1) {
  const I = ITEMS[item]; if (!I || !I.buy) return fail('Not for sale');
  n = okInt(n); if (n < 1) return fail('How many?'); const cost = I.buy * n; if (s.coins < cost) return fail(`Need ${cost} coins`);
  const out = res(); s.coins -= cost; s.inv[item] = count(s, item) + n; out.price = cost; return out;
}
export function makePaneer(s) {
  if (!has(s, 'dairy')) return fail('Build a Dairy first');
  if (count(s, 'milk') < 2) return fail('Need 2 milk');
  const out = res(); s.inv.milk -= 2; give(s, 'paneer', 1, out); addXp(s, 8, out); emit(s, 'make', 'paneer', 1, out); return out;
}

// ---------------- villager orders ----------------
export function refreshOrders(s, now) {
  let added = 0; const qi = QUESTS.findIndex(q => q.id === 'q8'); if (!s.done.includes('q8') && s.q.i < qi) return added;   // orders start once the kirana quest is reached
  while (s.orders.length < MAX_ORDERS && now >= s.nextOrderAt) {
    const busy = new Set(s.orders.map(o => o.npc)), pool = ORDER_POOL.filter(o => !busy.has(o.npc) && (o.item !== 'fish' || s.done.includes('f2')) && (o.item !== 'mango' || s.done.includes('f3')) && (o.item !== 'milk' || s.animals.some(a => a.kind !== 'chicken')) && (o.item !== 'eggs' || s.animals.some(a => a.kind === 'chicken')) && (!CROPS[o.item] || CROPS[o.item].level <= level(s)));
    if (!pool.length) break;
    const P = pool[Math.floor(R(s) * pool.length)], n = P.min + Math.floor(R(s) * (P.max - P.min + 1));
    s.orders.push({ uid: s.uid++, npc: P.npc, item: P.item, n, reward: Math.ceil(n * (ITEMS[P.item].sell || 5) * 1.6) + 10, text: P.text });
    s.nextOrderAt = now + 20000; added++;
  }
  return added;
}
export function fulfil(s, uid, now) {
  const k = s.orders.findIndex(o => o.uid === uid); if (k < 0) return fail('That order is gone');
  const o = s.orders[k]; if (count(s, o.item) < o.n) return fail(`Need ${o.n} ${ITEMS[o.item].name.toLowerCase()} (you have ${count(s, o.item)})`);
  const out = res(); s.inv[o.item] -= o.n; s.orders.splice(k, 1); give(s, 'coins', o.reward, out); addXp(s, 15, out); s.stats.orders++; s.nextOrderAt = Math.max(s.nextOrderAt, now + 15000); out.reward = o.reward; emit(s, 'order', o.npc, 1, out); return out;
}

// ---------------- building ----------------
export function footprint(id, rot) { const B = BUILDINGS[id]; return rot % 2 ? [B.d, B.w] : [B.w, B.d]; }
// snap a building's centre so its edges sit on the 2 m grid
export function snap(id, x, z, rot) { const [w, d] = footprint(id, rot), sx = v => w % 2 ? Math.floor(v / CELL) * CELL + CELL / 2 : Math.round(v / CELL) * CELL, sz = v => d % 2 ? Math.floor(v / CELL) * CELL + CELL / 2 : Math.round(v / CELL) * CELL; return [sx(x), sz(z)]; }
export function rectOf(id, x, z, rot) { const [w, d] = footprint(id, rot), hw = w * CELL / 2, hd = d * CELL / 2; return { x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd }; }
const overlap = (a, b) => a.x0 < b.x1 - 0.01 && a.x1 > b.x0 + 0.01 && a.z0 < b.z1 - 0.01 && a.z1 > b.z0 + 0.01;
// a place is valid when it is inside the village, clear of roads, fields, the pond and fixed places, and of other buildings
export function canPlace(s, id, x, z, rot, blocked = [], ignoreUid = 0) {
  if (!BUILDINGS[id]) return { ok: false, why: 'Unknown building' };
  const r = rectOf(id, x, z, rot);
  if (r.x0 < WORLD.x0 || r.x1 > WORLD.x1 || r.z0 < WORLD.z0 || r.z1 > WORLD.z1) return { ok: false, why: 'Outside the village' };
  for (const b of blocked) if (overlap(r, b)) return { ok: false, why: b.why || 'Blocked' };
  for (const b of s.buildings) if (b.uid !== ignoreUid && overlap(r, rectOf(b.id, b.x, b.z, b.rot))) return { ok: false, why: 'Too close to ' + BUILDINGS[b.id].name };
  return { ok: true };
}
export function build(s, id, x, z, rot, blocked = []) {
  const B = BUILDINGS[id]; if (!B) return fail('Unknown building');
  if (level(s) < B.level) return fail(`${B.name} unlocks at level ${B.level}`);
  rot = ((okInt(rot) % 4) + 4) % 4; const c = canPlace(s, id, x, z, rot, blocked); if (!c.ok) return fail(c.why);
  if (!canPay(s, B.cost)) return fail('Need ' + missing(s, B.cost).join(', '));
  const out = res(); pay(s, B.cost); const b = { uid: s.uid++, id, x, z, rot }; if (B.income) b.paidAt = Date.now(); s.buildings.push(b); s.stats.built++; addXp(s, 20 + Math.round((B.cost.coins || 0) / 20), out); out.building = b;
  emit(s, 'build', id, 1, out); if (isHome(id)) emit(s, 'build', 'house', 1, out); emit(s, 'population', null, 0, out); return out;
}
// move or turn a building you already own (free)
export function moveBuilding(s, uid, x, z, rot, blocked = []) { const b = s.buildings.find(q => q.uid === uid); if (!b) return fail('Not found'); const c = canPlace(s, b.id, x, z, rot, blocked, uid); if (!c.ok) return fail(c.why); Object.assign(b, { x, z, rot }); return res(); }

// ---------------- saving ----------------
export const serialize = s => JSON.stringify(s);
// load a saved game: anything missing, unknown or broken is repaired from a new game, so a damaged save never crashes the game
// a building's look (houses.js checks the values again when it draws); here only the shape is checked
export function cleanStyle(st) {
  if (!st || typeof st !== 'object') return null; const o = {};
  for (const k of ['wall', 'trim', 'winCol', 'doorCol', 'pattern', 'win', 'door', 'roof']) if (typeof st[k] === 'string' && st[k].length <= 12) o[k] = st[k];
  o.extras = Array.isArray(st.extras) ? st.extras.filter(e => typeof e === 'string' && e.length <= 12).slice(0, 10) : [];
  return o;
}
// paint or decorate a building (uid 0 = your own home); pays only when there is enough
// shops earn while you play: each shop's income every minute, up to 30 minutes waiting; tap the shop to collect
export function shopCoins(s, b, now) { const B = BUILDINGS[b.id]; if (!B || !B.income) return 0; const t0 = okInt(b.paidAt) || now; return Math.min(30, Math.floor((now - t0) / 60000)) * B.income; }
export function collectShop(s, uid, now) { const b = s.buildings.find(q => q.uid === uid); if (!b) return fail('No such shop'); const n = shopCoins(s, b, now); if (!b.paidAt) { b.paidAt = now; return fail('Just opened. Come back in a minute!'); } if (n <= 0) return fail('Nothing to collect yet ⏳'); b.paidAt = now; const out = res(); give(s, 'coins', n, out); addXp(s, 2, out); out.got = n; emit(s, 'shopcoins', null, 1, out); return out; }
// furniture inside your home: { slot: choice } (only short strings); pays only when there is enough
export function cleanFurn(f) { if (!f || typeof f !== 'object') return null; const o = {}; for (const k of Object.keys(f).slice(0, 16)) if (/^[a-z]{1,10}$/.test(k) && typeof f[k] === 'string' && f[k].length <= 12) o[k] = f[k]; return o; }
export function furnish(s, furn, cost) { cost = okInt(cost); if (s.coins < cost) return fail(`Need 🪙${cost}`); const f = cleanFurn(furn); if (!f) return fail('Nothing to change'); s.furn = f; s.coins -= cost; const out = res(); addXp(s, Math.max(2, Math.round(cost / 20)), out); emit(s, 'decorate', null, 1, out); return out; }
export function restyle(s, uid, style, cost) {
  cost = okInt(cost); if (s.coins < cost) return fail(`Need 🪙${cost}`); const st = cleanStyle(style); if (!st) return fail('Nothing to change');
  if (uid) { const b = s.buildings.find(q => q.uid === uid); if (!b) return fail('No such building'); b.style = st; } else s.homeStyle = st;
  s.coins -= cost; const out = res(); addXp(s, Math.max(2, Math.round(cost / 20)), out); emit(s, 'decorate', null, 1, out); return out;
}
export function deserialize(json) {
  let d; try { d = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return newGame(); }
  if (!d || typeof d !== 'object' || !Number.isFinite(d.v)) return newGame();
  const s = newGame(okInt(d.seed, 7) || 7);
  if (d.v > SAVE_VERSION) return s;   // a save from a newer version: start safely
  s.coins = okInt(d.coins, s.coins); s.xp = okInt(d.xp); s.earned = okInt(d.earned);
  s.inv = {}; for (const k in ITEMS) { const n = okInt(d.inv && d.inv[k]); if (n) s.inv[k] = n; }
  s.house = d.house ? 1 : 0; s.well = d.well ? 1 : 0;
  if (Array.isArray(d.plots)) s.plots = s.plots.map((p, i) => { const q = d.plots[i]; if (!q || typeof q !== 'object') return p; if (q.st === 'empty') return { st: 'empty' }; if (q.st === 'planted' && CROPS[q.crop]) return { st: 'planted', crop: q.crop, plantedAt: okInt(q.plantedAt), wateredAt: okInt(q.wateredAt) }; return { st: 'weeds' }; });
  if (Array.isArray(d.animals)) s.animals = d.animals.filter(a => a && ANIMALS[a.kind]).slice(0, PEN_SIZE).map(a => ({ uid: okInt(a.uid, 1), kind: a.kind, fedAt: okInt(a.fedAt) }));
  if (Array.isArray(d.buildings)) s.buildings = d.buildings.filter(b => b && BUILDINGS[b.id] && Number.isFinite(b.x) && Number.isFinite(b.z)).map(b => { const o = { uid: okInt(b.uid, 1), id: b.id, x: b.x, z: b.z, rot: okInt(b.rot) % 4 }; if (okInt(b.paidAt)) o.paidAt = okInt(b.paidAt); const st = cleanStyle(b.style); if (st) o.style = st; return o; });
  { const st = cleanStyle(d.homeStyle); if (st) s.homeStyle = st; const f = cleanFurn(d.furn); if (f) s.furn = f; }
  if (Array.isArray(d.orders)) s.orders = d.orders.filter(o => o && ITEMS[o.item] && o.npc).slice(0, MAX_ORDERS).map(o => ({ uid: okInt(o.uid, 1), npc: String(o.npc), item: o.item, n: Math.max(1, okInt(o.n, 1)), reward: okInt(o.reward, 10), text: String(o.text || '') }));
  s.nextOrderAt = okInt(d.nextOrderAt);
  if (Array.isArray(d.done)) s.done = d.done.filter(id => QUESTS.some(q => q.id === id));
  // the current mission is the first one not done (missions added in an update slot in by themselves); its progress is
  // kept when the save was on that same mission
  { const i = QUESTS.findIndex(q => !s.done.includes(q.id)), idx = i < 0 ? QUESTS.length : i, cur = QUESTS[idx], was = d.q && (d.q.id || (QUESTS[okInt(d.q.i)] || {}).id); s.q = { i: idx, n: cur && was === cur.id ? okInt(d.q.n) : 0, id: cur ? cur.id : '' }; }
  const maxUid = Math.max(0, ...s.animals.map(a => a.uid), ...s.buildings.map(b => b.uid), ...s.orders.map(o => o.uid)); s.uid = Math.max(okInt(d.uid, 1), maxUid + 1);
  if (d.stats) for (const k in s.stats) s.stats[k] = okInt(d.stats[k]);
  if (d.player && Number.isFinite(d.player.x) && Number.isFinite(d.player.z)) s.player = { x: Math.max(-90, Math.min(90, d.player.x)), z: Math.max(-90, Math.min(90, d.player.z)), ry: Number.isFinite(d.player.ry) ? d.player.ry : 0 };
  if (typeof d.name === 'string' && d.name.trim()) s.name = d.name.trim().slice(0, 20);
  if (d.avatar) s.avatar = { fem: d.avatar.fem ? 1 : 0, tint: okInt(d.avatar.tint, 0xe8402a) & 0xffffff };
  s.clock = Number.isFinite(d.clock) ? ((d.clock % 1440) + 1440) % 1440 : s.clock; s.tutorial = d.tutorial ? 1 : 0;
  return s;
}
