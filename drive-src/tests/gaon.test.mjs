// Tests for Apna Gaon's rules (src/gaon/logic.js): node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/gaon/logic.js';
import { QUESTS, BUILDINGS, CROPS, PEN_SIZE } from '../src/gaon/data.js';

const T0 = 1_000_000;
test('a new game starts on the first quest with positive money', () => {
  const s = L.newGame(5); assert.equal(L.quest(s).id, 'q1'); assert.ok(s.coins > 0); assert.equal(s.plots.length, L.PLOTS);
});
test('economy: no negative balances, failed actions change nothing', () => {
  const s = L.newGame(5); s.coins = 5;
  const before = JSON.stringify(s);
  assert.equal(L.buy(s, 'wood', 1).ok, false); assert.equal(L.sell(s, 'wheat', 1).ok, false); assert.equal(L.sell(s, 'wood', 99).ok, false);
  assert.equal(L.sell(s, 'wood', -3).ok, false); assert.equal(L.buy(s, 'wood', 0).ok, false);
  assert.equal(JSON.stringify(s), before);
  s.coins = 100; assert.ok(L.buy(s, 'wood', 2).ok); assert.equal(s.coins, 84); assert.equal(L.count(s, 'wood'), 4);
  const r = L.sell(s, 'wood', 4); assert.ok(r.ok); assert.equal(L.count(s, 'wood'), 0); assert.equal(s.coins, 84 + 16);
});
test('the kirana shop pays 10% more', () => {
  const s = L.newGame(5); s.inv.mustard = 1; assert.equal(L.sellPrice(s, 'mustard'), 24); s.buildings.push({ uid: 99, id: 'kirana', x: 0, z: 0, rot: 0 }); assert.equal(L.sellPrice(s, 'mustard'), 26);
});
test('farming: clear, plant, water, grow, harvest (and growing goes on while closed)', () => {
  const s = L.newGame(5);
  assert.equal(L.plant(s, 0, 'wheat', T0).ok, false, 'cannot plant in weeds');
  assert.ok(L.clearPlot(s, 0).ok); assert.equal(L.clearPlot(s, 0).ok, false);
  const coins = s.coins; assert.ok(L.plant(s, 0, 'wheat', T0).ok); assert.equal(s.coins, coins - CROPS.wheat.seed);
  assert.equal(L.plotAction(s.plots[0], T0), 'water'); assert.equal(L.cropProgress(s.plots[0], T0 + 1e9), 0, 'no growth without water');
  assert.equal(L.harvest(s, 0, T0).ok, false);
  assert.ok(L.water(s, 0, T0).ok); assert.equal(L.water(s, 0, T0).ok, false, 'watered once');
  assert.equal(L.cropStage(s.plots[0], T0), 0); assert.equal(L.cropStage(s.plots[0], T0 + 40000), 2);
  assert.equal(L.harvest(s, 0, T0 + 30000).ok, false, 'not ready');
  const saved = L.deserialize(L.serialize(s));   // closing and reopening the game keeps the crop
  const r = L.harvest(saved, 0, T0 + 61000); assert.ok(r.ok); assert.equal(L.count(saved, 'wheat'), 3); assert.equal(saved.plots[0].st, 'empty');
  assert.equal(L.harvest(saved, 0, T0 + 61000).ok, false, 'no double harvest');
});
test('locked crops and animals need the right level', () => {
  const s = L.newGame(5); L.clearPlot(s, 1); s.coins = 9999;
  assert.equal(L.plant(s, 1, 'veg', T0).ok, false); assert.equal(L.buyAnimal(s, 'cow', T0).ok, false);
  s.xp = 10000; assert.ok(L.plant(s, 1, 'veg', T0).ok); assert.ok(L.buyAnimal(s, 'cow', T0).ok);
});
test('animals: feed, wait, collect; the pen has a size', () => {
  const s = L.newGame(5); s.xp = 10000; s.coins = 99999; s.inv.fodder = 10;
  assert.ok(L.buyAnimal(s, 'cow', T0).ok); const a = s.animals[0];
  assert.equal(L.collect(s, a.uid, T0).ok, false); assert.ok(L.feed(s, a.uid, T0).ok); assert.equal(L.feed(s, a.uid, T0).ok, false);
  assert.equal(L.collect(s, a.uid, T0 + 1000).ok, false); assert.ok(L.collect(s, a.uid, T0 + 91000).ok); assert.equal(L.count(s, 'milk'), 1);
  for (let i = 0; i < 20; i++) L.buyAnimal(s, 'chicken', T0); assert.equal(s.animals.length, PEN_SIZE);
});
test('placement: grid snap, inside the village, no overlaps, rotation swaps the footprint, cost only on success', () => {
  const s = L.newGame(5); s.xp = 10000; s.coins = 5000; s.inv.wood = 100; s.inv.stone = 100;
  const [x, z] = L.snap('school', 10.7, 3.1, 0); assert.equal((x - 5) % 2, 0); assert.deepEqual(L.footprint('school', 1), [BUILDINGS.school.d, BUILDINGS.school.w]);
  assert.equal(L.canPlace(s, 'school', 500, 0, 0).ok, false);
  const road = [{ x0: -3, x1: 3, z0: -60, z1: 60, why: 'On the road' }];
  assert.equal(L.canPlace(s, 'kirana', 0, 10, 0, road).why, 'On the road');
  const coins = s.coins, r = L.build(s, 'kirana', 10, 10, 0, road); assert.ok(r.ok); assert.equal(s.coins, coins - BUILDINGS.kirana.cost.coins);
  const c2 = s.coins, bad = L.build(s, 'mud_house', 11, 11, 0, road); assert.equal(bad.ok, false); assert.equal(s.coins, c2, 'no charge for a failed placement');
  assert.ok(L.build(s, 'mud_house', 20, 10, 1, road).ok);
  s.coins = 0; assert.equal(L.build(s, 'school', -30, -30, 0).ok, false);
});
test('quests: progress from real events, rewards paid once, chain continues', () => {
  const s = L.newGame(5);
  assert.equal(L.event(s, 'reach', 'well').events.length, 0); const c = s.coins;
  const r = L.event(s, 'reach', 'house'); assert.equal(r.events[0].t, 'quest'); assert.equal(s.coins, c + QUESTS[0].reward.coins); assert.equal(L.quest(s).id, 'q2');
  L.event(s, 'reach', 'house'); assert.equal(s.coins, c + QUESTS[0].reward.coins, 'no second reward');
  s.inv.wood = 10; s.inv.stone = 5; assert.ok(L.repair(s, 'house').ok); assert.equal(L.quest(s).id, 'd1'); assert.equal(L.repair(s, 'house').ok, false); assert.ok(L.restyle(s, 0, { wall: '#f7d36b' }, 0).ok); assert.equal(L.quest(s).id, 'q3');
  L.clearPlot(s, 0); assert.equal(L.quest(s).id, 'q4'); L.plant(s, 0, 'wheat', T0); assert.equal(L.quest(s).id, 'q5');
  L.water(s, 0, T0); L.harvest(s, 0, T0 + 60000); assert.equal(L.quest(s).id, 's1');
  L.event(s, 'tractor'); assert.equal(L.quest(s).id, 'b1'); L.event(s, 'bike'); assert.equal(L.quest(s).id, 'q6');
});
test('fun: fish, mangoes, cricket runs count for their missions', () => {
  const s = L.newGame(5), fi = QUESTS.findIndex(q => q.id === 'f1'); s.done = QUESTS.slice(0, fi).map(q => q.id); s.q = { i: fi, n: 0, id: 'f1' };
  L.event(s, 'pet'); assert.equal(L.quest(s).id, 'f2'); L.found(s, 'fish', { fish: 1 }); L.found(s, 'fish', { fish: 1 }); assert.equal(L.count(s, 'fish'), 2); assert.equal(L.quest(s).id, 'f3');
  L.found(s, 'mango', { mango: 3 }); assert.equal(s.q.n, 3); L.found(s, 'mango', { mango: 2 }); assert.equal(L.quest(s).id, 'q11');
  const c = s.coins; L.cricket(s, 4); assert.equal(s.coins, c + 12);
});
test('a save from before new missions were added lands on the right mission', () => {
  const old = { v: 1, done: QUESTS.slice(0, QUESTS.findIndex(q => q.id === 'f1')).map(q => q.id), q: { i: 12, n: 0 } }; const s = L.deserialize(old); assert.equal(L.quest(s).id, 'f1');
});
test('orders: appear after the kirana quest, need the goods, pay once', () => {
  const s = L.newGame(5); assert.equal(L.refreshOrders(s, T0), 0);
  const k9 = QUESTS.findIndex(q => q.id === 'q9'); s.q.i = k9; s.q.id = 'q9'; s.xp = 10000; assert.equal(L.refreshOrders(s, T0), 1); L.refreshOrders(s, T0 + 30000); L.refreshOrders(s, T0 + 60000); L.refreshOrders(s, T0 + 90000); assert.equal(s.orders.length, L.MAX_ORDERS);
  const o = s.orders[0]; assert.equal(L.fulfil(s, o.uid, T0).ok, false); s.inv[o.item] = o.n; const c = s.coins;
  assert.ok(L.fulfil(s, o.uid, T0).ok); assert.equal(s.coins, c + o.reward + QUESTS[k9].reward.coins); assert.equal(L.fulfil(s, o.uid, T0).ok, false);
});
test('saves: round trip, damaged and hostile saves are repaired', () => {
  const s = L.newGame(5); s.coins = 777; s.inv.wheat = 4; s.buildings.push({ uid: 3, id: 'school', x: 10, z: 10, rot: 1 }); s.uid = 4;
  assert.deepEqual(L.deserialize(L.serialize(s)), s);
  assert.equal(L.deserialize('{oops').coins, L.newGame().coins); assert.equal(L.deserialize(null).q.i, 0);
  const evil = L.deserialize({ v: 1, coins: -50, inv: { wheat: -3, gold: 9, wood: 'x' }, buildings: [{ id: 'castle', x: 1, z: 1 }, { id: 'kirana', x: NaN, z: 0 }], plots: [{ st: 'planted', crop: 'banana' }], q: { i: 999 } });
  assert.equal(evil.coins, 0); assert.equal(evil.inv.wheat, undefined); assert.equal(evil.inv.gold, undefined); assert.equal(evil.buildings.length, 0); assert.equal(evil.plots[0].st, 'weeds'); assert.equal(evil.q.i, 0, 'the first mission not done');
  assert.equal(L.deserialize({ v: 99, coins: 5 }).coins, L.newGame().coins, 'unknown newer version starts safely');
});
test('styles: kept in the save, cleaned, paid for; shops earn coins to collect', () => {
  const s = L.newGame(5); s.xp = 10000; s.coins = 5000; s.inv.wood = 100; s.inv.stone = 100;
  const r = L.build(s, 'dhaba', 20, 20, 0); assert.ok(r.ok); const b = r.building;
  assert.ok(L.restyle(s, b.uid, { wall: '#f7d36b', roof: 'flat', extras: ['tank', 'lights'], evil: 'x' }, 100).ok); assert.equal(s.coins, 5000 - BUILDINGS.dhaba.cost.coins - 100);
  assert.equal(L.restyle(s, b.uid, { wall: '#fff' }, 999999).ok, false);
  const back = L.deserialize(L.serialize(s)); assert.deepEqual(back.buildings[0].style.extras, ['tank', 'lights']); assert.equal(back.buildings[0].style.evil, undefined);
  assert.equal(L.collectShop(s, b.uid, b.paidAt + 30000).ok, false); const c = s.coins; assert.ok(L.collectShop(s, b.uid, b.paidAt + 5 * 60000).ok); assert.equal(s.coins, c + 5 * BUILDINGS.dhaba.income);
  assert.ok(L.restyle(s, 0, { wall: '#9ed3f0' }, 0).ok); assert.equal(L.deserialize(L.serialize(s)).homeStyle.wall, '#9ed3f0');
});
test('khaad: gobar on a growing field halves the wait, only when growing', () => {
  const s = L.newGame(5); s.plots[0] = { st: 'empty' }; s.coins = 500; assert.ok(L.plant(s, 0, 'wheat', T0).ok); assert.equal(L.fertilize(s, 0, T0).ok, false);
  L.water(s, 0, T0); assert.equal(L.fertilize(s, 0, T0).ok, false, 'no gobar yet'); s.inv.gobar = 3;
  const before = L.cropProgress(s.plots[0], T0); assert.ok(L.fertilize(s, 0, T0).ok); assert.ok(L.cropProgress(s.plots[0], T0) >= before + 0.49); assert.equal(L.count(s, 'gobar'), 1);
});
test('furniture: saved, cleaned, paid', () => {
  const s = L.newGame(5); s.coins = 300; assert.ok(L.furnish(s, { bed: 'double', tv: 'led', '<b>': 'x' }, 200).ok); assert.equal(s.coins, 100);
  assert.equal(L.furnish(s, { bed: 'charpai' }, 500).ok, false); const b = L.deserialize(L.serialize(s)); assert.deepEqual(b.furn, { bed: 'double', tv: 'led' });
});
