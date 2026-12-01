// APNA GAON – Build Your Dream Village. By BajrangVerse Studios.
// You inherit your grandfather's land in a neglected village. Walk around (joystick), talk to the villagers, repair the
// old house and the well, clear the fields, grow wheat, rice, mustard and vegetables, keep cows, buffaloes and chickens,
// sell at Mohan's stall, fill villagers' orders, and build homes, a kirana shop, a dairy, a school and the panchayat.
// The rules live in logic.js (tested), the data in data.js, the models in models.js; this file is the living world.
import * as THREE from 'three';
import { renderer, scene, cam, hemi, sun, rim, E, $, Q, PI, clamp, damp, rnd, pick, puff, popText, banner, flash, startLoop, loadBin, setQuality } from '../common/engine.js';
import { flatBend, mergeStatic } from '../common/gfx.js';
import { setKits, nat, NT } from '../common/track.js';
import { loadPeople, Actor, EXPR } from '../common/people.js';
import { Audio } from '../common/audio.js';
import { Music } from '../common/music.js';
import { makeCar } from '../common/cars.js';
import { cloudTex } from '../common/sea.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { makePrefs, openModal, closeModal, modalOpen, onAdDone, adReady, rewardAd, vibrate, settingsPanel } from '../common/ui.js';
import * as L from './logic.js';
import { ITEMS, CROPS, ANIMALS, BUILDINGS, BUILD_CATS, REPAIRS, NPCS, QUESTS, CHAPTERS, PEN_SIZE, xpFor } from './data.js';
import * as M from './models.js';

flatBend();
const PF = makePrefs('apnagaon_v1', { game: null, set: { sound: true, music: true, vib: true, hi: true } });
let S = L.deserialize(PF.game);
setQuality(PF.set.hi ? 2 : 0); Audio.setMuted(!PF.set.sound);
Music.config({ title: 'bv_title', day: 'carefree', day2: 'riley', fair: 'merry_go', win: 'bv_win' }, { bv_title: 0.9, carefree: 0.6, riley: 0.55, merry_go: 0.6, bv_win: 0.9 });
const music = n => { if (!PF.set.music || !n) { Music.stop(); return; } Audio.resume(); Music.play(n); };
const sfx = (n, d, a) => { if (PF.set.sound) Audio.sfx(n, d, a); };
const vib = ms => vibrate(PF, ms);
const now = () => Date.now();
const _p = new THREE.Vector3(), _q = new THREE.Vector3();
let P = null, saveT = 0;
function save() { S.player.x = player.x; S.player.z = player.z; S.player.ry = player.ry; PF.game = JSON.parse(L.serialize(S)); PF.save(); }

// ---------------- the layout of the village (metres; +z is south, the gate) ----------------
const LAY = {
  house: { x: -20, z: 18, door: [-20, 25] }, well: { x: -6, z: 23 }, pen: { x: -20, z: 42, w: 14, d: 10, gate: [-20, 35.5] },
  stall: { x: 9.5, z: -24, at: [6.2, -24] }, banyan: { x: -7, z: -25 }, pond: { x: 34, z: 20, r: 9, ghat: [24.3, 20] },
  wood: { x: -60, z: -56, at: [-60, -52] }, quarry: { x: 58, z: -56, at: [58, -50] }, gate: { x: 0, z: 70 }, shrine: { x: 24, z: -26 },
  plots: [[-34, -31], [-45, -31], [-56, -31], [-34, -42], [-45, -42], [-56, -42]], plotSize: 9,
  homes: { ramu: { x: -46, z: 12, kind: 'mud' }, mohan: { x: 16, z: 8, kind: 'brick' }, masterji: { x: -24, z: -40, kind: 'brick' }, sarpanch: { x: 24, z: -42, kind: 'brick' }, shanti: { x: 46, z: -44, kind: 'mud' } },
  shed: { x: 46, z: -28 },
};
const ROADS = [[-2.5, -62, 2.5, 84], [-66, -16.5, 66, -11.5], [-52, 26, -2.5, 30], [2.5, 18, 24, 22], [-62, -52, -58.5, -16.5], [56.5, -50, 60, -16.5]];
const PLAZA = [-14, -32, 14, -16.5];
const rect = (x0, z0, x1, z1, why) => ({ x0, z0, x1, z1, why });
const around = (x, z, w, d, why) => rect(x - w / 2, z - d / 2, x + w / 2, z + d / 2, why);
// where nothing may be built
const BLOCKED = [
  ...ROADS.map(r => rect(r[0] - 0.5, r[1] - 0.5, r[2] + 0.5, r[3] + 0.5, 'On the road')), rect(...PLAZA, 'In the village square'),
  rect(-61, -47, -29, -26, 'On the fields'), around(LAY.pond.x, LAY.pond.z, 2 * LAY.pond.r + 4, 2 * LAY.pond.r + 4, 'In the pond'),
  around(LAY.house.x, LAY.house.z, 15, 12, 'Your house is here'), around(LAY.well.x, LAY.well.z, 5, 5, 'The well is here'), around(LAY.pen.x, LAY.pen.z, 15, 11, 'The animal pen is here'),
  around(LAY.wood.x, LAY.wood.z, 9, 8, 'The wood pile is here'), around(LAY.quarry.x, LAY.quarry.z, 12, 12, 'The quarry is here'), around(LAY.gate.x, LAY.gate.z, 12, 4, 'The village gate'),
  around(LAY.shrine.x, LAY.shrine.z, 4, 4, 'The shrine is here'), around(LAY.shed.x, LAY.shed.z, 15, 11, "Shanti's cowshed"),
  ...Object.values(LAY.homes).map(h => around(h.x, h.z, h.kind === 'mud' ? 6 : 9, h.kind === 'mud' ? 6 : 8, "A villager's home")),
];
const BOUND = { x0: -70, x1: 70, z0: -64, z1: 82 };

// ---------------- the static village ----------------
const world = new THREE.Group(); scene.add(world);
const dyn = new THREE.Group(); scene.add(dyn);   // things that change: the house, the well, buildings, crops
const colliders = [];   // { x0, z0, x1, z1 } boxes and { x, z, r } circles the player cannot walk through
const lamps = [], flags = [];
function addStatic(o, x, z, ry = 0, coll) { o.position.set(x, 0, z); o.rotation.y = ry; world.add(o); if (coll) colliders.push(coll); return o; }
function buildStatic() {
  M.setSeed(11);
  world.add(M.ground()); world.add(M.backdrop());
  for (const r of ROADS) world.add(M.road(...r)); world.add(M.plaza(...PLAZA));
  addStatic(M.banyan(), LAY.banyan.x, LAY.banyan.z, 0, { x: LAY.banyan.x, z: LAY.banyan.z, r: 1.8 });
  addStatic(M.stall(), LAY.stall.x, LAY.stall.z, -PI / 2, around(LAY.stall.x, LAY.stall.z, 1.8, 3.8));
  addStatic(M.animalPen(LAY.pen.w, LAY.pen.d), LAY.pen.x, LAY.pen.z, PI);
  { const { x, z, w, d } = LAY.pen; colliders.push(rect(x - w / 2 - 0.2, z + d / 2 - 0.2, x + w / 2 + 0.2, z + d / 2 + 0.2), rect(x - w / 2 - 0.2, z - d / 2, x - w / 2 + 0.2, z + d / 2), rect(x + w / 2 - 0.2, z - d / 2, x + w / 2 + 0.2, z + d / 2), rect(x - w / 2, z - d / 2 - 0.2, x - 1.6, z - d / 2 + 0.2), rect(x + 1.6, z - d / 2 - 0.2, x + w / 2, z - d / 2 + 0.2)); }
  addStatic(M.animalPen(14, 10), LAY.shed.x, LAY.shed.z, 0, around(LAY.shed.x, LAY.shed.z, 14, 10));
  const pd = addStatic(M.pond(LAY.pond.r), LAY.pond.x, LAY.pond.z, 0, { x: LAY.pond.x, z: LAY.pond.z, r: LAY.pond.r - 0.5 }); pondWater = pd.userData.water;
  addStatic(M.woodPile(), LAY.wood.x, LAY.wood.z, 0, around(LAY.wood.x, LAY.wood.z, 4, 2.4)); addStatic(M.quarry(), LAY.quarry.x, LAY.quarry.z, 0, around(LAY.quarry.x, LAY.quarry.z, 8, 6));
  gateObj = addStatic(M.gate(S.name), LAY.gate.x, LAY.gate.z); colliders.push(around(LAY.gate.x - 4.4, LAY.gate.z, 1.3, 1.3), around(LAY.gate.x + 4.4, LAY.gate.z, 1.3, 1.3));
  addStatic(M.shrine(), LAY.shrine.x, LAY.shrine.z, 0, around(LAY.shrine.x, LAY.shrine.z, 2.8, 2.8));
  for (const [id, h] of Object.entries(LAY.homes)) { const m = h.kind === 'mud' ? M.mudHouse() : M.brickHouse(); addStatic(m, h.x, h.z, 0, around(h.x, h.z, h.kind === 'mud' ? 4.8 : 7.2, h.kind === 'mud' ? 4.4 : 5.2)); void id; }
  // props: a hand pump, charpais, haystacks, the tractor, a bullock cart, a bicycle, pots
  addStatic(M.handPump(), 4.5, 31); addStatic(M.charpai(), -40, 16, 0.3); addStatic(M.charpai(), -4, -20, -0.2); addStatic(M.haystack(), -52, 8); addStatic(M.haystack(), -26, -22); addStatic(M.haystack(), 40, -20);
  { const t = makeCar('tractor', 0xc8202a); t.obj.position.set(-28, 0, -21); t.obj.rotation.y = PI / 2; world.add(t.obj); colliders.push(around(-28, -21, 5, 2.4)); }
  { const b = makeCar('bullcart', 0x8a5a2a); b.obj.position.set(-38, 0, 20); b.obj.rotation.y = 0.4; world.add(b.obj); colliders.push(around(-38, 20, 2, 3.5)); }
  { const c = makeCar('cycle', 0x2a6ab0, { rider: false }); c.obj.position.set(12, 0, 13); c.obj.rotation.y = 1.2; world.add(c.obj); }
  // streetlights along the main road, trees everywhere free, a forest to the north and west
  for (let z = -54; z <= 62; z += 18) { const l = M.streetLight(); l.position.set(3.6, 0, z); l.rotation.y = -PI / 2; world.add(l); lamps.push(l.userData.bulb); colliders.push({ x: 3.6, z, r: 0.25 }); }
  const free = (x, z, m = 2) => !BLOCKED.some(b => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m);
  let n = 0; for (let i = 0; i < 400 && n < 34; i++) { const x = rnd(-68, 68), z = rnd(-60, 78); if (!free(x, z, 3) || BLOCKED.length > 200) continue; const t = Math.random() < 0.75 ? M.neemTree() : M.palmTree(rnd(5, 7)); addStatic(t, x, z, rnd(0, 6), { x, z, r: 0.5 }); BLOCKED.push(around(x, z, 1.6, 1.6, 'A tree is here')); n++; }
  for (let i = 0; i < 120; i++) { const a = rnd(0, PI * 2), d = rnd(78, 120), x = Math.cos(a) * d * 1.05, z = Math.sin(a) * d; const t = Math.random() < 0.5 ? M.neemTree(rnd(6, 9)) : nat(NT, 2, 3); if (t) addStatic(t, x, z, rnd(0, 6)); }
  for (let i = 0; i < 60; i++) { const x = rnd(-68, 68), z = rnd(-60, 78); if (!free(x, z, 1)) continue; const b = nat(['Bush_Common_Flowers', 'Flower_3_Group', 'Flower_4_Group', 'Grass_Common_Tall', 'Fern_1'], 1.2, 2); if (b) addStatic(b, x, z, rnd(0, 6)); }
  world.traverse(o => { if (o.userData.flag) flags.push(o.userData.flag); });
  mergeStatic(world);
  // the sky: a gradient dome tinted with the time of day, soft clouds, stars at night
  const sg = new THREE.SphereGeometry(400, 24, 12), sp = sg.attributes.position, sc = new Float32Array(sp.count * 3);
  for (let i = 0; i < sp.count; i++) { const k = clamp(sp.getY(i) / 400, 0, 1); sc.set([0.75 + 0.25 * (1 - k), 0.85 + 0.15 * (1 - k), 1], i * 3); }
  sg.setAttribute('color', new THREE.BufferAttribute(sc, 3)); sky = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); sky.material.userData.flat = true; sky.renderOrder = -2; scene.add(sky);
  for (let i = 0; i < 18; i++) { const m = new THREE.SpriteMaterial({ map: cloudTex, fog: false, depthWrite: false, transparent: true, opacity: 0.9 }); m.userData.flat = true; const c = new THREE.Sprite(m), a = rnd(0, PI * 2), d = rnd(260, 330); c.position.set(Math.cos(a) * d, rnd(60, 130), Math.sin(a) * d); const w = rnd(120, 200); c.scale.set(w, w * 0.45, 1); c.renderOrder = -1; sky.add(c); clouds.push(c); }
  { const N = 300, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const a = rnd(0, PI * 2), e = rnd(0.15, 1.4); pos.set([Math.cos(a) * Math.cos(e) * 380, Math.sin(e) * 380, Math.sin(a) * Math.cos(e) * 380], i * 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const m = new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0 }); m.userData.flat = true; stars = new THREE.Points(g, m); sky.add(stars); }
  scene.fog = new THREE.Fog(0xcfe8f4, 90, 330);
}
let sky = null, stars = null, pondWater = null, gateObj = null; const clouds = [];

// ---------------- the parts that change: house, well, plots, placed buildings ----------------
const D = { house: null, well: null, plots: [], buildings: new Map(), shown: '' };
const cropGeo = {}; const geoOf = (c, s) => cropGeo[c + s] || (cropGeo[c + s] = M.cropPlant(c, s));
const cropMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
function iconSprite(text, size = 1.2, bg) { const c = document.createElement('canvas'); c.width = c.height = 96; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false }); m.userData.flat = true; const s = new THREE.Sprite(m); s.scale.setScalar(size); s.renderOrder = 9; s.userData.draw = (txt, b = bg) => { const x = c.getContext('2d'); x.clearRect(0, 0, 96, 96); if (b) { x.fillStyle = b; x.strokeStyle = '#3a2410'; x.lineWidth = 7; x.beginPath(); x.arc(48, 48, 40, 0, 7); x.fill(); x.stroke(); } x.font = (txt.length > 2 ? 34 : 52) + 'px Fredoka, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#3a2410'; x.fillText(txt, 48, 52); t.needsUpdate = true; }; s.userData.draw(text); return s; }
function syncWorld() {
  if (!D.house || D.house.userData.r !== S.house) { if (D.house) dyn.remove(D.house); D.house = M.ancestralHouse(!S.house); D.house.userData.r = S.house; D.house.position.set(LAY.house.x, 0, LAY.house.z); dyn.add(D.house); }
  if (!D.well || D.well.userData.r !== S.well) { if (D.well) dyn.remove(D.well); D.well = M.well(!S.well); D.well.userData.r = S.well; D.well.position.set(LAY.well.x, 0, LAY.well.z); dyn.add(D.well); }
  // plots
  if (!D.plots.length) LAY.plots.forEach(([x, z]) => { const g = new THREE.Group(); g.position.set(x, 0, z); const b = M.plotBase(LAY.plotSize); b.userData.soil.material = b.userData.soil.material.clone(); g.add(b); const w = M.weeds(LAY.plotSize); g.add(w); const ic = iconSprite('', 1.6, '#fff6e4'); ic.position.y = 3.2; g.add(ic); dyn.add(g); D.plots.push({ g, soil: b.userData.soil, weeds: w, im: null, key: '', ic, icT: '' }); });
  // placed buildings
  const keep = new Set();
  for (const b of S.buildings) { keep.add(b.uid); if (!D.buildings.has(b.uid)) { const m = M.BUILD_MODELS[b.id](); m.position.set(b.x, 0, b.z); m.rotation.y = -b.rot * PI / 2; m.traverse(q => { if (q.userData.flag) flags.push(q.userData.flag); if (q.userData.bulb) lamps.push(q.userData.bulb); }); if (m.userData.flag) flags.push(m.userData.flag); dyn.add(m); D.buildings.set(b.uid, m); } }
  for (const [uid, m] of D.buildings) if (!keep.has(uid)) { dyn.remove(m); D.buildings.delete(uid); }
  if (gateObj && gateObj.userData.name !== S.name) { const gpos = gateObj.position.clone(); world.remove(gateObj); gateObj = M.gate(S.name); gateObj.userData.name = S.name; gateObj.position.copy(gpos); world.add(gateObj); }
  syncAnimals(); updatePlots(true);
}
function buildingColliders() { return S.buildings.map(b => { const r = L.rectOf(b.id, b.x, b.z, b.rot), sm = BUILDINGS[b.id].cat === 'Decor' ? 0.5 : 0.35; return { x0: r.x0 + sm, z0: r.z0 + sm, x1: r.x1 - sm, z1: r.z1 - sm }; }); }
const _m4 = new THREE.Matrix4(), _qt = new THREE.Quaternion(), _sc = new THREE.Vector3(1, 1, 1);
function updatePlots(force) {
  const t = now();
  S.plots.forEach((p, i) => {
    const V = D.plots[i], st = L.cropStage(p, t), key = p.st + (p.crop || '') + st;
    V.weeds.visible = p.st === 'weeds';
    if (force || V.key !== key) {
      V.key = key; if (V.im) { V.g.remove(V.im); V.im = null; }
      if (p.st === 'planted') { const n = 9, im = new THREE.InstancedMesh(geoOf(p.crop, st), cropMat, n * n); let k = 0; _sc.setScalar(1.25); for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { _qt.setFromAxisAngle(_p.set(0, 1, 0), (a * 7 + b) * 1.7); im.setMatrixAt(k++, _m4.compose(_q.set(-3.8 + a * 0.95 + ((b * 13) % 5) * 0.05, 0.06, -3.8 + b * 0.95), _qt, _sc)); } _sc.setScalar(1); im.frustumCulled = false; V.g.add(im); V.im = im; }
    }
    V.soil.material.color.set(p.st === 'planted' && p.wateredAt ? 0x8a8a9a : p.st === 'weeds' ? 0xb0a890 : 0xffffff);
    const act = L.plotAction(p, t), txt = act === 'clear' ? '🌿' : act === 'plant' ? '🌱' : act === 'water' ? '💧' : act === 'harvest' ? (CROPS[p.crop].ico) : Math.floor(L.cropProgress(p, t) * 100) + '%';
    if (V.icT !== txt) { V.icT = txt; V.ic.userData.draw(txt, act === 'harvest' ? '#ffe066' : act === 'water' ? '#8ad8ff' : '#fff6e4'); }
    V.ic.position.y = 3.2 + (act === 'harvest' ? Math.abs(Math.sin(G.t * 4)) * 0.4 : 0);
    if (act === 'harvest' && Math.random() < 0.04) puff(_p.set(LAY.plots[i][0] + rnd(-4, 4), 1.2, LAY.plots[i][1] + rnd(-4, 4)), 1, 0xffe066, { star: true, add: true, size: 0.35, speed: 0.6, life: 0.7, grav: -1 });
  });
}

// ---------------- animals in your pen (and Shanti's cows) ----------------
let COW = null; const herd = new Map(), deco = [];
function cowModel(dark) {
  const o = SkeletonUtils.clone(COW.scene); o.traverse(q => { if (q.isMesh) { q.frustumCulled = false; q.castShadow = false; if (dark) { q.material = q.material.clone(); q.material.color.multiplyScalar(0.28); } } });
  const g = new THREE.Group(); g.add(o); o.scale.setScalar(COW.scale); if (dark) { o.scale.multiplyScalar(1.12); for (const sd of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 6, 10, PI * 0.8), new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.6 })); h.position.set(sd * 0.25, 1.62, -0.95); h.rotation.set(0, PI / 2, sd > 0 ? 0.6 : 2.5); g.add(h); } }
  const mixer = new THREE.AnimationMixer(o), clip = n => COW.anims.find(a => a.name.endsWith(n)); const A = { idle: mixer.clipAction(clip('Idle')), walk: mixer.clipAction(clip('WalkSlow')) }; A.idle.play(); A.idle.time = Math.random() * 3;
  g.userData = { mixer, A }; return g;
}
function syncAnimals() {
  const keep = new Set();
  S.animals.forEach((a, i) => { keep.add(a.uid); if (herd.has(a.uid)) return; const m = a.kind === 'chicken' ? M.chicken(pick([0xf4f0e8, 0xc8783a, 0x3a2a22])) : cowModel(a.kind === 'buffalo'); const { x, z } = LAY.pen; const px = x + (i % 3 - 1) * 4, pz = z + (Math.floor(i / 3) - 0.5) * 3.5; m.position.set(px, 0, pz); scene.add(m); const ic = iconSprite('', 1.1, '#fff6e4'); ic.position.y = a.kind === 'chicken' ? 1.2 : 2.4; m.add(ic); ic.visible = false; herd.set(a.uid, { m, a, tx: px, tz: pz, t: rnd(1, 4), ic, icT: null }); });
  for (const [uid, h] of herd) if (!keep.has(uid)) { scene.remove(h.m); herd.delete(uid); }
}
function updateAnimals(dt) {
  const t = now(), { x, z, w, d } = LAY.pen;
  for (const h of herd.values()) {
    const a = S.animals.find(q => q.uid === h.a.uid); if (!a) continue; h.a = a;
    h.t -= dt; if (h.t <= 0) { h.t = rnd(3, 7); h.tx = clamp(x + rnd(-w / 2 + 1.5, w / 2 - 1.5), x - w / 2 + 1.5, x + w / 2 - 1.5); h.tz = clamp(z + rnd(-d / 2 + 1.2, d / 2 - 1.2), z - d / 2 + 1.2, z + d / 2 - 1.2); }
    const dx = h.tx - h.m.position.x, dz = h.tz - h.m.position.z, dist = Math.hypot(dx, dz), sp = a.kind === 'chicken' ? 1.2 : 0.7, moving = dist > 0.3;
    if (moving) { h.m.position.x += dx / dist * sp * dt; h.m.position.z += dz / dist * sp * dt; h.m.rotation.y = damp(h.m.rotation.y, Math.atan2(dx, dz) + (a.kind === 'chicken' ? PI : 0), 4, dt); }
    const U = h.m.userData; if (U.mixer) { if (moving !== U.mv) { U.mv = moving; (moving ? U.A.walk : U.A.idle).reset().fadeIn(0.3).play(); (moving ? U.A.idle : U.A.walk).fadeOut(0.3); } U.mixer.update(dt); }
    else { h.m.children[0].position.y = moving ? Math.abs(Math.sin(G.t * 12)) * 0.08 : 0; h.m.children[0].rotation.x = !moving && Math.sin(G.t * 3 + a.uid) > 0.7 ? 0.5 : 0; }
    const st = L.animalState(a, t), txt = st === 'hungry' ? '🌾' : st === 'ready' ? ITEMS[ANIMALS[a.kind].product].ico : '';
    if (txt !== h.icT) { h.icT = txt; h.ic.visible = !!txt; if (txt) h.ic.userData.draw(txt, st === 'ready' ? '#ffe066' : '#fff6e4'); }
    if (txt) h.ic.position.y = (a.kind === 'chicken' ? 1.2 : 2.4) + Math.sin(G.t * 3) * 0.1;
  }
  for (const c of deco) { const U = c.userData; U.mixer.update(dt); }
}

// ---------------- the villagers ----------------
// a small road network: villagers walk along it between home, work and the chaupal
const NODES = [[0, 66], [0, 28], [-20, 28], [-46, 28], [0, -14], [-46, -14], [-60, -14], [30, -14], [58, -14], [-4, -24], [16, 20], [16, -14], [24, -14], [-24, -14], [46, -14]];
const EDGES = [[0, 1], [1, 2], [2, 3], [1, 4], [4, 13], [13, 5], [5, 6], [4, 11], [11, 12], [12, 7], [7, 14], [14, 8], [4, 9], [1, 10]];
const nearNode = (x, z) => { let b = 0, bd = 1e9; NODES.forEach(([nx, nz], i) => { const d = Math.hypot(nx - x, nz - z); if (d < bd) { bd = d; b = i; } }); return b; };
function route(fx, fz, tx, tz) {
  const a = nearNode(fx, fz), b = nearNode(tx, tz), prev = { [a]: -1 }, qq = [a];
  while (qq.length) { const n = qq.shift(); if (n === b) break; for (const [u, v] of EDGES) for (const [p, q] of [[u, v], [v, u]]) if (p === n && !(q in prev)) { prev[q] = n; qq.push(q); } }
  const path = []; for (let n = b; n !== -1 && n !== undefined; n = prev[n]) path.unshift(NODES[n]); path.push([tx, tz]); return path;
}
const SPOTS = {
  sarpanch: { work: [[-4.5, -22.5]], sit: 1, home: [24, -37] }, ramu: { work: [[-40, -36.5], [-51, -36.5], [-29, -36.5], [-45, -25]], home: [-46, 16] },
  shanti: { work: [[44, -21], [49, -22], [40, -24]], home: [46, -40] }, mohan: { work: [[12.2, -24]], home: [16, 12] }, masterji: { work: [[-10, -29.5], [-12, -27]], home: [-24, -35.5] },
};
const VOICE = { sarpanch: 115, ramu: 135, shanti: 255, mohan: 160, masterji: 145 };
const villagers = [];
function makeVillagers() {
  const fem = { shanti: 1 };
  for (const [id, N] of Object.entries(NPCS)) {
    const person = id === 'shanti' ? P.pedF : id === 'masterji' ? P.pedM : P[N.person];
    const a = new Actor(person, { tint: N.tint, skin: N.skin, hair: N.hair, expr: EXPR.happy }); a.play('idle'); scene.add(a);
    const sp = SPOTS[id], w = sp.work[0]; a.position.set(w[0], 0, w[1]);
    const mark = iconSprite('', 1.3, '#ffe066'); mark.position.y = 2.6; a.add(mark); mark.visible = false;
    villagers.push({ id, N, a, x: w[0], z: w[1], path: [], goal: '', wait: rnd(2, 6), mark, markT: '', fem: !!fem[id], face: 0 });
  }
}
function npcGoal(v) { const h = S.clock / 60; if (h >= 21 || h < 6) return 'home'; if (h >= 18) return 'chaupal'; return 'work'; }
function npcSpot(v, goal) {
  const sp = SPOTS[v.id]; if (goal === 'home') return sp.home;
  if (goal === 'chaupal') { const k = Object.keys(NPCS).indexOf(v.id), a = k / 5 * PI * 2; return [LAY.banyan.x + Math.cos(a) * 4.5, LAY.banyan.z + Math.sin(a) * 4.5]; }
  if (v.id === 'masterji') { const sc = S.buildings.find(b => b.id === 'school'); if (sc) { const r = L.rectOf('school', sc.x, sc.z, sc.rot); return [sc.x + rnd(-2, 2), r.z1 + 1.5]; } }
  if (v.id === 'mohan') { const k = S.buildings.find(b => b.id === 'kirana'); if (k && G.t % 120 > 60) { const r = L.rectOf('kirana', k.x, k.z, k.rot); return [k.x, r.z1 + 1.2]; } }
  return pick(sp.work);
}
function updateVillagers(dt) {
  for (const v of villagers) {
    const near = Math.hypot(v.x - player.x, v.z - player.z) < 45, goal = npcGoal(v);
    if (goal !== v.goal || (!v.path.length && (v.wait -= dt) <= 0)) { if (goal !== v.goal || goal === 'work') { const [tx, tz] = npcSpot(v, goal); v.path = Math.hypot(tx - v.x, tz - v.z) > 12 ? route(v.x, v.z, tx, tz) : [[tx, tz]]; } v.goal = goal; v.wait = rnd(5, 12); }
    const talking = talkTo === v;
    if (v.path.length && !talking) { const [tx, tz] = v.path[0], dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz), sp = 1.5; if (d < 0.3) v.path.shift(); else { v.x += dx / d * Math.min(d, sp * dt); v.z += dz / d * Math.min(d, sp * dt); v.a.rotation.y = damp(v.a.rotation.y, Math.atan2(dx, dz), 8, dt); if (v.a.clip !== 'walk') v.a.play('walk'); } }
    else { const want = talking ? 'wave' : v.goal === 'chaupal' || (v.id === 'sarpanch' && v.goal === 'work') ? 'sit' : v.goal === 'home' ? 'idle' : 'idle'; const clip = v.a.person.clips[want] ? want : 'idle'; if (v.a.clip !== clip) v.a.play(clip); if (talking) v.a.rotation.y = damp(v.a.rotation.y, Math.atan2(player.x - v.x, player.z - v.z), 8, dt); }
    v.a.position.set(v.x, 0, v.z); v.a.visible = !(v.goal === 'home' && !v.path.length && S.clock / 60 > 22 || S.clock / 60 < 5);
    if (near || (v.f = (v.f || 0) + 1) % 4 === 0) v.a.update(near ? dt : dt * 4);
    // the marker over the head: ❗ the next quest is theirs, 📦 they have an order for you
    const qq = L.quest(S), m = qq && qq.giver === v.id && !talkSeen[qq.id] ? '❗' : S.orders.some(o => o.npc === v.id) ? ITEMS[S.orders.find(o => o.npc === v.id).item].ico : '';
    if (m !== v.markT) { v.markT = m; v.mark.visible = !!m; if (m) v.mark.userData.draw(m, m === '❗' ? '#ffe066' : '#ffffff'); }
    if (m) v.mark.position.y = 2.5 + Math.abs(Math.sin(G.t * 3)) * 0.2;
  }
}
const talkSeen = {};
let talkTo = null;

// ---------------- the player ----------------
const player = { x: S.player.x, z: S.player.z, ry: S.player.ry, speed: 0, a: null };
function makePlayer() { if (player.a) scene.remove(player.a); player.a = new Actor(S.avatar.fem ? P.pedF : P.pedM, { tint: S.avatar.tint, skin: 0xb97a52, hair: 0x1a1210, expr: EXPR.happy }); player.a.play('idle'); scene.add(player.a); }
function collide() {
  const r = 0.45; player.x = clamp(player.x, BOUND.x0, BOUND.x1); player.z = clamp(player.z, BOUND.z0, BOUND.z1);
  for (const c of [...colliders, ...buildingColliders(), houseBox()]) {
    if (c.r !== undefined) { const dx = player.x - c.x, dz = player.z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-4) { player.x = c.x + dx / d * m; player.z = c.z + dz / d * m; } continue; }
    if (player.x > c.x0 - r && player.x < c.x1 + r && player.z > c.z0 - r && player.z < c.z1 + r) { const a = player.x - (c.x0 - r), b = c.x1 + r - player.x, e = player.z - (c.z0 - r), f = c.z1 + r - player.z, k = Math.min(a, b, e, f); if (k === a) player.x = c.x0 - r; else if (k === b) player.x = c.x1 + r; else if (k === e) player.z = c.z0 - r; else player.z = c.z1 + r; }
  }
}
const houseBox = () => around(LAY.house.x, LAY.house.z - 1, 13.6, 9.6);
// ---------------- input: joystick, keys, camera drag ----------------
const joy = { x: 0, y: 0, id: null }, keys = {};
let camYaw = 0, camDist = 11;
{
  const J = $('joy'), K = $('knob');
  const move = e => { const r = J.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } joy.x = dx; joy.y = dy; K.style.transform = `translate(${dx * 38}px,${dy * 38}px)`; };
  J.addEventListener('pointerdown', e => { joy.id = e.pointerId; J.setPointerCapture(e.pointerId); move(e); Audio.resume(); });
  J.addEventListener('pointermove', e => { if (e.pointerId === joy.id) move(e); });
  const up = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; K.style.transform = ''; }; J.addEventListener('pointerup', up); J.addEventListener('pointercancel', up);
  let drag = null; const gl = $('gl');
  gl.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw: camYaw, t: performance.now(), moved: false }; Audio.resume(); });
  addEventListener('pointermove', e => { if (!drag || e.pointerId === joy.id) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 6) drag.moved = true; camYaw = drag.yaw - dx * 0.008; });
  addEventListener('pointerup', e => { if (drag && !drag.moved && build) tapGround(e.clientX, e.clientY); drag = null; });
  addEventListener('keydown', e => { keys[e.key.toLowerCase()] = 1; if (e.key === 'e' || e.key === ' ') doAction(); if (e.key === 'b') openBuild(); if (e.key === 'r' && build) rotateGhost(); });
  addEventListener('keyup', e => { keys[e.key.toLowerCase()] = 0; });
}
function inputDir() { let x = joy.x, y = joy.y; if (keys.a || keys.arrowleft) x -= 1; if (keys.d || keys.arrowright) x += 1; if (keys.w || keys.arrowup) y -= 1; if (keys.s || keys.arrowdown) y += 1; const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l, 1] : [x, y, l]; }
function updatePlayer(dt) {
  const [jx, jy, l] = inputDir();
  if (build) { if (l > 0.1) { const s = 9 * dt; build.fx += (Math.cos(camYaw) * jx + Math.sin(camYaw) * jy) * s; build.fz += (-Math.sin(camYaw) * jx + Math.cos(camYaw) * jy) * s; placeGhost(); } return; }
  const run = l > 0.85 || keys.shift, sp = l > 0.12 ? (run ? 7.2 : 3.6 * Math.max(0.6, l)) : 0;
  player.speed = damp(player.speed, sp, 10, dt);
  if (l > 0.12) { const dx = Math.cos(camYaw) * jx + Math.sin(camYaw) * jy, dz = -Math.sin(camYaw) * jx + Math.cos(camYaw) * jy; player.ry = Math.atan2(dx, dz); }
  if (player.speed > 0.05) { player.x += Math.sin(player.ry) * player.speed * dt; player.z += Math.cos(player.ry) * player.speed * dt; collide(); }
  const clip = player.work > 0 ? 'wave' : player.speed > 5 ? 'run' : player.speed > 0.4 ? 'walk' : 'idle'; if (player.a.clip !== clip) player.a.play(clip); player.work = Math.max(0, (player.work || 0) - dt);
  player.a.update(dt, clip === 'walk' ? Math.max(0.7, player.speed / 3.2) : 1); player.a.position.set(player.x, 0, player.z); player.a.rotation.y = player.ry;
  if (player.speed > 2 && Math.random() < dt * 6) puff(_p.set(player.x, 0.15, player.z), 1, 0xd8c098, { size: 0.5, speed: 0.4, life: 0.5, grav: -0.5 });
  // arriving at the ancestral house for the first time
  const Qc = L.quest(S); if (Qc && Qc.goal.ev === 'reach' && Math.hypot(player.x - LAY.house.door[0], player.z - LAY.house.door[1]) < 7) after(L.event(S, 'reach', 'house'));
}

// ---------------- what the action button does here ----------------
const PLOT_R = LAY.plotSize / 2 + 0.6;
function nearest() {
  const t = now(), c = [], add = (d, o) => c.push({ d, ...o });
  const dist = (x, z) => Math.hypot(player.x - x, player.z - z);
  for (const v of villagers) if (v.a.visible) { const d = dist(v.x, v.z); if (d < 2.8) add(d - 1, { ico: '💬', label: 'Talk to ' + v.N.name, act: () => talk(v) }); }
  { const d = dist(...LAY.house.door); if (d < 4) add(d, S.house ? { ico: '🏠', label: S.clock / 60 >= 20 || S.clock / 60 < 5 ? 'Sleep till morning' : 'Your home', act: houseAct } : { ico: '🔨', label: 'Repair the house', act: () => doRepair('house') }); }
  { const d = dist(LAY.well.x, LAY.well.z); if (d < 3.4) add(d, S.well ? { ico: '💧', label: 'Fill water (+5)', act: () => fillWater(5, 'well') } : { ico: '🔨', label: 'Repair the well', act: () => doRepair('well') }); }
  { const d = dist(...LAY.pond.ghat); if (d < 4) add(d, { ico: '💧', label: 'Fill water (+3)', act: () => fillWater(3, 'pond') }); }
  { const d = dist(...LAY.wood.at); if (d < 4) add(d, { ico: '🪓', label: 'Chop wood', act: () => gatherAt('wood') }); }
  { const d = dist(...LAY.quarry.at); if (d < 4.5) add(d, { ico: '⛏️', label: 'Break stone', act: () => gatherAt('stone') }); }
  { const d = dist(...LAY.stall.at); if (d < 3.6) add(d, { ico: '🛒', label: "Mohan's market", act: () => openMarket() }); }
  { const d = dist(...LAY.pen.gate); const inPen = Math.abs(player.x - LAY.pen.x) < LAY.pen.w / 2 && Math.abs(player.z - LAY.pen.z) < LAY.pen.d / 2; if (d < 4 || inPen) add(inPen ? 0.5 : d, { ico: '🐄', label: 'Animal pen', act: openPen }); }
  LAY.plots.forEach(([x, z], i) => { if (Math.abs(player.x - x) < PLOT_R && Math.abs(player.z - z) < PLOT_R) { const a = L.plotAction(S.plots[i], t); const L2 = { clear: ['🌿', 'Clear the weeds'], plant: ['🌱', 'Plant seeds'], water: ['💧', 'Water the crop'], harvest: ['🧺', 'Harvest'], growing: ['⏳', `Growing ${Math.floor(L.cropProgress(S.plots[i], t) * 100)}%`] }[a]; add(dist(x, z) * 0.2, { ico: L2[0], label: L2[1], act: () => plotAct(i), off: a === 'growing' }); } });
  for (const b of S.buildings) { const B = BUILDINGS[b.id]; if (B.cat === 'Decor') continue; const r = L.rectOf(b.id, b.x, b.z, b.rot), dx = Math.max(r.x0 - player.x, 0, player.x - r.x1), dz = Math.max(r.z0 - player.z, 0, player.z - r.z1), d = Math.hypot(dx, dz); if (d < 2.2) add(d + 0.5, b.id === 'kirana' ? { ico: '🏪', label: 'Kirana Shop', act: () => openMarket(true) } : b.id === 'dairy' ? { ico: '🧀', label: 'Make paneer', act: openDairy } : { ico: B.ico, label: B.name, act: () => info(b) }); }
  c.sort((a, b) => a.d - b.d); return c[0] || null;
}
let curAct = null;
function updateActButton() { const n = nearest(); curAct = n; const B = $('actB'); const ico = n ? n.ico : '✋', lab = n ? n.label : ''; if (B._k !== ico + lab + !!(n && n.off)) { B._k = ico + lab + !!(n && n.off); B.innerHTML = `${ico}<small>${n ? (n.label.length > 16 ? n.label.split(' ').slice(0, 2).join(' ') : n.label) : 'LOOK'}</small>`; B.classList.toggle('off', !n || !!n.off); $('actL').textContent = lab; } }
function doAction() { if (build || modalOpen() || G.state !== 'play') return; curAct = nearest(); if (!curAct || curAct.off) { sfx('pop'); return; } curAct.act(); }
// results of the rules: messages, rewards, quests, level ups
function after(r, okMsg, at) {
  if (!r) return r;
  if (!r.ok) { if (r.msg) { popText(r.msg, at || _p.set(player.x, 2.6, player.z), '#ffb0a0', 20, 1.4); sfx('gateBad'); } return r; }
  if (okMsg) popText(okMsg, at || _p.set(player.x, 2.6, player.z), '#ffe066', 24, 1.1);
  for (const e of r.events) {
    if (e.t === 'quest') { setTimeout(() => { banner('✅ ' + e.quest.title, 'Reward: ' + rewardText(e.quest.reward), 2.2); sfx('fanfare'); vib(60); flash('#fff2b0', 0.25); }, 300); }
    if (e.t === 'levelup') setTimeout(() => { banner('⭐ LEVEL ' + e.level + '!', unlocksAt(e.level), 2.4); sfx('gateGood'); puff(_p.set(player.x, 2, player.z), 26, 0xffd23f, { star: true, add: true, cols: [0xffd23f, 0xff8a1a, 0xffffff], speed: 6, life: 1.2 }); }, 1600);
  }
  questCard(); hudRes(); saveSoon(); return r;
}
const saveSoon = () => { saveT = Math.min(saveT, 0.5); };
const rewardText = rw => Object.entries(rw).map(([k, v]) => k === 'coins' ? `🪙${v}` : k === 'xp' ? `⭐${v} XP` : `${ITEMS[k].ico}${v}`).join(' · ');
function unlocksAt(n) { const u = [...Object.values(CROPS).filter(c => c.level === n).map(c => c.name), ...Object.values(ANIMALS).filter(a => a.level === n).map(a => a.name), ...Object.values(BUILDINGS).filter(b => b.level === n).map(b => b.name)]; return u.length ? 'New: ' + u.join(', ') : 'Your village grows!'; }
function work(t = 0.6) { player.work = t; }
function gatherAt(item) { work(); const n = 2; after(L.gather(S, item, n), `+${n} ${ITEMS[item].ico} ${ITEMS[item].name}`); sfx(item === 'wood' ? 'wood' : 'brick'); puff(_p.set(player.x + Math.sin(player.ry), 1, player.z + Math.cos(player.ry)), 6, item === 'wood' ? 0xc8a070 : 0xa8a8a0, { size: 0.3, speed: 2.5, life: 0.5, grav: 6 }); vib(15); }
function fillWater(n, where) { work(0.5); after(L.gather(S, 'water', n), `+${n} 💧 Water`); sfx('splash'); puff(where === 'well' ? _p.set(LAY.well.x, 1.2, LAY.well.z) : _p.set(LAY.pond.ghat[0] + 1.5, 0.3, LAY.pond.ghat[1]), 8, 0xc8e8ff, { size: 0.4, speed: 2, life: 0.6, grav: 6 }); }
function doRepair(what) {
  const P2 = REPAIRS[what], r = L.repair(S, what);
  if (!r.ok) { openModal(`<h2>🔨 ${P2.name}</h2><p>To repair it you need:</p><div class="list">${Object.entries(P2.cost).map(([k, v]) => `<div class="item"><div class="ico">${k === 'coins' ? '🪙' : ITEMS[k].ico}</div><div class="txt"><b>${k === 'coins' ? 'Coins' : ITEMS[k].name}</b><span>${k === 'coins' ? S.coins : L.count(S, k)} / ${v}</span></div><b>${(k === 'coins' ? S.coins : L.count(S, k)) >= v ? '✅' : '❌'}</b></div>`).join('')}</div><p class="tip">🪵 Chop wood at the wood pile (north-west, past the fields) · 🪨 break stone at the quarry (north-east) · or buy them at Mohan's market.</p><div class="row"><button class="btn" id="cB">OK</button></div>`); $('cB').onclick = () => { sfx('pop'); closeModal(); }; sfx('gateBad'); return; }
  after(r, `${P2.name} repaired!`); syncWorld(); sfx('brick'); sfx('crowd', 0.3); work(1.2);
  const o = what === 'house' ? LAY.house : LAY.well; for (let i = 0; i < 5; i++) setTimeout(() => puff(_p.set(o.x + rnd(-5, 5), rnd(1, 4), o.z + rnd(-4, 4)), 10, 0xe8d8b8, { size: 1.2, speed: 2, life: 1, grav: -0.5 }), i * 120);
}
function houseAct() {
  const h = S.clock / 60;
  if (h >= 20 || h < 5) { $('sleepO').classList.add('show'); sfx('pop'); setTimeout(() => { S.clock = 6 * 60; $('sleepO').classList.remove('show'); banner('🌅 Good morning!', 'A new day in ' + S.name, 1.8); saveSoon(); }, 900); return; }
  openModal(`<h2>🏠 Your Home</h2><p>Your grandfather built this house. Now it is yours again.</p><div class="stat2"><span>👨‍👩‍👧 Village people</span><b>${L.population(S)}</b></div><div class="stat2"><span>😊 Happiness</span><b>${L.happiness(S)}%</b></div><div class="stat2"><span>🏗️ Buildings</span><b>${S.buildings.length}</b></div><p class="tip">At night (after 8 pm) you can sleep here until morning.</p><div class="row"><button class="btn" id="cB">OK</button></div>`); $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
function plotAct(i) {
  const p = S.plots[i], a = L.plotAction(p, now()), at = _p.set(LAY.plots[i][0], 2.5, LAY.plots[i][1]);
  if (a === 'clear') { work(1); after(L.clearPlot(S, i), 'Cleared! +1 🪵 +1 🪨', at); sfx('wood'); puff(at.clone().setY(0.5), 14, 0x7aa83a, { size: 0.4, speed: 3, life: 0.7, grav: 6 }); updatePlots(true); }
  else if (a === 'plant') openPlant(i);
  else if (a === 'water') { work(0.8); const r = after(L.water(S, i, now()), 'Watered 💧', at); if (r.ok) { sfx('splash'); for (let k = 0; k < 4; k++) puff(at.clone().set(LAY.plots[i][0] + rnd(-3, 3), 1.5, LAY.plots[i][1] + rnd(-3, 3)), 6, 0x8ad8ff, { size: 0.3, speed: 1.5, life: 0.6, grav: 8 }); } updatePlots(true); }
  else if (a === 'harvest') { work(1); const r = after(L.harvest(S, i, now()), null, at); if (r.ok) { popText(`+${r.got.n} ${ITEMS[r.got.item].ico} ${ITEMS[r.got.item].name}  +1 🌾 fodder`, at, '#ffe066', 22, 1.3); sfx('coins'); puff(at.clone().setY(1), 20, 0xffe066, { star: true, add: true, speed: 4, life: 1 }); vib(30); } updatePlots(true); }
}

// ---------------- panels ----------------
const cost = c => Object.entries(c).map(([k, v]) => `${k === 'coins' ? '🪙' : ITEMS[k].ico}${v}`).join(' ');
function openPlant(i) {
  const lv = L.level(S);
  openModal(`<h2>🌱 Plant</h2><p>Choose seeds for this field. Water it after planting.</p><div class="list">${Object.entries(CROPS).map(([id, C]) => { const lock = lv < C.level; return `<div class="card ${lock ? 'locked' : ''}"><div class="ico">${C.ico}</div><div class="txt"><b>${C.name}</b>${lock ? `🔒 Level ${C.level}` : `Seeds 🪙${C.seed} · 💧${C.water} · ⏱ ${Math.round(C.grow / 60 * 10) / 10} min<br>Harvest ${C.yield} × 🪙${ITEMS[C.item].sell} · ${C.season}`}</div><button class="btn small green" data-c="${id}" ${lock || S.coins < C.seed ? 'disabled' : ''}>PLANT</button></div>`; }).join('')}</div><div class="row"><button class="btn small" id="cB">CANCEL</button></div>`);
  document.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { closeModal(); work(0.8); const r = after(L.plant(S, i, b.dataset.c, now()), `Planted ${CROPS[b.dataset.c].name}! Now water it 💧`, _p.set(LAY.plots[i][0], 2.5, LAY.plots[i][1])); if (r.ok) { sfx('pop'); puff(_p.set(LAY.plots[i][0], 0.5, LAY.plots[i][1]), 14, 0x8a6040, { size: 0.5, speed: 2, life: 0.6, grav: 4 }); } updatePlots(true); });
  $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
function openMarket(kirana) {
  const sellable = Object.keys(ITEMS).filter(k => ITEMS[k].sell && L.count(S, k) > 0), buys = ['wood', 'stone', 'fodder', 'water'];
  const amt = (k, n, tag, dis) => `<button data-${tag}="${k}" data-n="${n}" ${dis ? 'disabled' : ''}>${n === 'all' ? 'ALL' : n}</button>`;
  openModal(`<h2>🛒 ${kirana ? 'Kirana Shop' : "Mohan's Market"}</h2><p>🪙 <b>${S.coins}</b>${L.has(S, 'kirana') ? ' · Kirana bonus: +10% on all sales' : ''}</p>
    <h3>SELL</h3><div class="list">${sellable.length ? sellable.map(k => `<div class="card"><div class="ico">${ITEMS[k].ico}</div><div class="txt"><b>${ITEMS[k].name} × ${L.count(S, k)}</b><span class="cost">🪙${L.sellPrice(S, k)} each</span></div><div class="amount">${amt(k, 1, 's')}${amt(k, 'all', 's')}</div></div>`).join('') : '<p class="tip">Nothing to sell yet. Harvest crops or collect milk and eggs!</p>'}</div>
    <h3>BUY</h3><div class="list">${buys.map(k => `<div class="card"><div class="ico">${ITEMS[k].ico}</div><div class="txt"><b>${ITEMS[k].name}</b><span class="cost">🪙${ITEMS[k].buy} each · you have ${L.count(S, k)}</span></div><div class="amount">${amt(k, 1, 'b', S.coins < ITEMS[k].buy)}${amt(k, 5, 'b', S.coins < ITEMS[k].buy * 5)}</div></div>`).join('')}</div>
    ${adReady() ? '<div class="row"><button class="btn blue small" id="adB">📺 WATCH AN AD: +60 🪙</button></div>' : ''}<div class="row"><button class="btn" id="cB">DONE</button></div>`);
  document.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { const k = b.dataset.s, n = b.dataset.n === 'all' ? L.count(S, k) : 1, r = after(L.sell(S, k, n)); if (r.ok) { sfx('coins'); popText(`+🪙${r.price}`, _p.set(player.x, 2.8, player.z), '#ffe066', 28, 1); } openMarket(kirana); });
  document.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { const r = after(L.buy(S, b.dataset.b, +b.dataset.n)); if (r.ok) sfx('kaching'); openMarket(kirana); });
  if ($('adB')) $('adB').onclick = () => { sfx('pop'); rewardAd('coins', ok => { if (!ok) return; S.coins += 60; hudRes(); save(); sfx('coins'); openMarket(kirana); }); };
  $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
function openPen() {
  const t = now(), lv = L.level(S);
  openModal(`<h2>🐄 Animal Pen</h2><p>Feed your animals with 🌾 fodder (you have ${L.count(S, 'fodder')}), then collect what they give.</p>
    <div class="list">${S.animals.length ? S.animals.map(a => { const A = ANIMALS[a.kind], st = L.animalState(a, t), left = Math.max(0, Math.ceil((A.cooldown * 1000 - (t - a.fedAt)) / 1000)); return `<div class="card"><div class="ico">${A.ico}</div><div class="txt"><b>${A.name}</b>${st === 'hungry' ? `Hungry · eats ${A.food} 🌾` : st === 'ready' ? `Ready: ${A.qty} ${ITEMS[A.product].ico}` : `Busy · ${left}s`}</div>${st === 'hungry' ? `<button class="btn small" data-f="${a.uid}" ${L.count(S, 'fodder') < A.food ? 'disabled' : ''}>FEED</button>` : st === 'ready' ? `<button class="btn small green" data-g="${a.uid}">COLLECT</button>` : ''}</div>`; }).join('') : '<p class="tip">No animals yet. Buy your first one below!</p>'}</div>
    <h3>BUY ANIMALS (${S.animals.length}/${PEN_SIZE})</h3><div class="list">${Object.entries(ANIMALS).map(([k, A]) => { const lock = lv < A.level; return `<div class="card ${lock ? 'locked' : ''}"><div class="ico">${A.ico}</div><div class="txt"><b>${A.name}</b>${lock ? `🔒 Level ${A.level}` : `Gives ${A.qty} ${ITEMS[A.product].ico} every ${A.cooldown}s · eats ${A.food} 🌾`}</div><button class="btn small green" data-a="${k}" ${lock || S.coins < A.cost || S.animals.length >= PEN_SIZE ? 'disabled' : ''}>🪙${A.cost}</button></div>`; }).join('')}</div><div class="row"><button class="btn" id="cB">DONE</button></div>`);
  document.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { const r = after(L.feed(S, +b.dataset.f, now())); if (r.ok) sfx('pop'); openPen(); });
  document.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { const a = S.animals.find(q => q.uid === +b.dataset.g), r = after(L.collect(S, +b.dataset.g, now())); if (r.ok) { sfx(a && a.kind === 'chicken' ? 'squawk' : 'moo'); popText(`+${r.got.n} ${ITEMS[r.got.item].ico}`, _p.set(player.x, 2.8, player.z), '#ffe066', 26, 1); } openPen(); });
  document.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { const r = after(L.buyAnimal(S, b.dataset.a, now())); if (r.ok) { sfx(b.dataset.a === 'chicken' ? 'squawk' : 'moo'); sfx('kaching', 0.2); syncAnimals(); } openPen(); });
  $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
function openDairy() {
  openModal(`<h2>🧀 Dairy</h2><p>2 🥛 milk → 1 🧀 paneer (sells for 🪙${L.sellPrice(S, 'paneer')})</p><div class="stat2"><span>🥛 Milk</span><b>${L.count(S, 'milk')}</b></div><div class="stat2"><span>🧀 Paneer</span><b>${L.count(S, 'paneer')}</b></div><div class="row"><button class="btn green" id="mkB" ${L.count(S, 'milk') < 2 ? 'disabled' : ''}>MAKE PANEER</button></div><div class="row"><button class="btn small" id="cB">DONE</button></div>`);
  $('mkB').onclick = () => { const r = after(L.makePaneer(S)); if (r.ok) sfx('kaching'); openDairy(); }; $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
function info(b) { const B = BUILDINGS[b.id]; openModal(`<h2>${B.ico} ${B.name}</h2><p>${B.fn}</p><div class="row"><button class="btn" id="cB">OK</button></div>`); $('cB').onclick = () => { sfx('pop'); closeModal(); }; }
// villagers talk: their quest, their order, or a friendly word
const LINES = { sarpanch: ['Our village is changing, thanks to you!', 'A good village is one where everyone helps each other.', 'Have you seen the fields? Ramu says this year will be good.'], ramu: ['Water the crops and they will give you gold!', 'Mustard fields in winter look like a yellow sea.', 'My back hurts, but the harvest makes me smile.'], shanti: ['My cows give the sweetest milk in the district!', 'A dairy would bring good money to the village.', 'Feed your animals every day, they remember who loves them.'], mohan: ['Fresh vegetables sell the fastest!', 'With a proper shop I could sell so much more.', 'Namaste! Come, come, have a look!'], masterji: ['Education is the light of the village.', 'The children deserve a real school building.', 'Did you know? India has more than 6 lakh villages!'] };
function talk(v) {
  talkTo = v; const Qc = L.quest(S), mine = Qc && Qc.giver === v.id, order = S.orders.find(o => o.npc === v.id);
  sfx('talk', 0, { w: pick(['namaste', 'haan ji', 'arre', 'beta']), f0: VOICE[v.id], fk: v.fem ? 1.12 : 0.95 }); v.a.play('wave');
  let body = '';
  if (mine) { talkSeen[Qc.id] = 1; body = `<p>${Qc.text}</p><p class="tip">👉 ${Qc.hint}</p>`; }
  else if (order) { const n = L.count(S, order.item); body = `<p>${order.text}</p><div class="card"><div class="ico">${ITEMS[order.item].ico}</div><div class="txt"><b>${order.n} × ${ITEMS[order.item].name}</b><span class="cost">You have ${n} · Reward 🪙${order.reward}</span></div><button class="btn small green" id="giveB" ${n < order.n ? 'disabled' : ''}>GIVE</button></div>`; }
  else body = `<p>${pick(LINES[v.id])}</p>`;
  openModal(`<div class="talk"><div class="face">${v.N.ico}</div><div><b>${v.N.name}</b> <span class="tip">${v.N.role}</span>${body}</div></div><div class="row"><button class="btn" id="cB">OK</button></div>`);
  if ($('giveB')) $('giveB').onclick = () => { const r = after(L.fulfil(S, order.uid, now())); if (r.ok) { sfx('coins'); sfx('talk', 0.2, { w: 'dhanyavaad', f0: VOICE[v.id], fk: v.fem ? 1.12 : 0.95 }); popText(`+🪙${r.reward} Thank you!`, _p.set(v.x, 2.8, v.z), '#ffe066', 26, 1.2); v.a.play('cheer'); } closeModal(); talkTo = null; };
  $('cB').onclick = () => { sfx('pop'); closeModal(); talkTo = null; questCard(); };
}
function openBag() {
  const items = Object.keys(ITEMS).filter(k => L.count(S, k) > 0);
  openModal(`<h2>🎒 Bag</h2><p>🪙 <b>${S.coins}</b> coins · ⭐ Level ${L.level(S)}</p><div class="list">${items.length ? items.map(k => `<div class="card"><div class="ico">${ITEMS[k].ico}</div><div class="txt"><b>${ITEMS[k].name} × ${L.count(S, k)}</b>${ITEMS[k].info}</div></div>`).join('') : '<p class="tip">Your bag is empty.</p>'}</div>
    <h3>${S.name.toUpperCase()}</h3><div class="stat2"><span>👨‍👩‍👧 People</span><b>${L.population(S)}</b></div><div class="stat2"><span>😊 Happiness</span><b>${L.happiness(S)}%</b></div><div class="stat2"><span>🌾 Harvests</span><b>${S.stats.harvests}</b></div><div class="stat2"><span>📦 Orders done</span><b>${S.stats.orders}</b></div><div class="stat2"><span>🪙 Earned in total</span><b>${S.earned}</b></div><div class="row"><button class="btn" id="cB">DONE</button></div>`);
  $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
function openMissions() {
  const cur = S.q.i;
  openModal(`<h2>📜 Missions</h2>${QUESTS.map((q, i) => `<div class="qrow ${i < cur ? 'done' : i === cur ? 'cur' : ''}">${i < cur ? '✅' : i === cur ? '👉' : '🔒'} <b>${q.title}</b>${i === cur ? `<br>${q.text}<br><i>${q.hint}</i> (${progressText()})<br>Reward: ${rewardText(q.reward)}` : ''}</div>`).join('')}
    <h3>THE ROAD TO A DREAM VILLAGE · 10 CHAPTERS, 50 LEVELS</h3>${CHAPTERS.map(c => `<div class="chap ${c.live ? 'live' : ''}"><b>${c.n}. ${c.title}</b> · Levels ${c.levels}${c.live ? '' : ' · <i>coming in an update</i>'}<br>${c.missions}</div>`).join('')}<div class="row"><button class="btn" id="cB">DONE</button></div>`);
  $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
function progressText() { const Qc = L.quest(S); if (!Qc) return ''; const g = Qc.goal; return g.ev === 'earn' ? `${Math.min(S.earned, g.n)}/${g.n}` : g.ev === 'population' ? `${L.population(S)}/${g.n}` : `${Math.min(S.q.n, g.n)}/${g.n}`; }
function openMenu() {
  openModal(`<h2>☰ Menu</h2><div class="list"><button class="btn" id="m1">📜 MISSIONS</button><button class="btn" id="m2">🧑 MY PROFILE</button><button class="btn" id="m3">⚙️ SETTINGS</button><button class="btn" id="m4">🏠 SAVE & GO HOME</button></div><div class="row"><button class="btn small" id="cB">BACK</button></div>`);
  $('m1').onclick = () => { sfx('pop'); openMissions(); }; $('m2').onclick = () => { sfx('pop'); openProfile(); }; $('m3').onclick = () => { sfx('pop'); settings(); }; $('m4').onclick = () => { sfx('pop'); save(); goHome(); }; $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
const TINTS = [0xe8402a, 0x2a8ad8, 0x3fcf6e, 0xffb21a, 0xe84a9a, 0xa05ad8, 0xf4f0e8, 0x1a1a1a];
function openProfile(back) {
  openModal(`<h2>🧑 My Profile</h2><h3>Village name</h3><div class="row"><input id="vn" maxlength="20" value="${S.name.replace(/"/g, '')}" style="font:inherit;font-size:18px;padding:8px;border:3px solid #3a2410;border-radius:10px;width:70%"></div>
    <h3>You are</h3><div class="row"><button class="btn small ${S.avatar.fem ? '' : 'blue'}" data-h="0">👦 BOY</button><button class="btn small ${S.avatar.fem ? 'blue' : ''}" data-h="1">👧 GIRL</button></div>
    <h3>Kurta colour</h3><div class="row wrap">${TINTS.map(c => `<button class="swatch ${S.avatar.tint === c ? 'on' : ''}" data-t="${c}" style="background:#${c.toString(16).padStart(6, '0')}"></button>`).join('')}</div>
    <div class="stat2"><span>⭐ Level</span><b>${L.level(S)}</b></div><div class="stat2"><span>XP</span><b>${S.xp}</b></div><div class="row"><button class="btn green" id="cB">SAVE</button></div>`);
  const keep = () => { const v = $('vn').value.trim(); if (v) S.name = v.slice(0, 20); };
  document.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { keep(); S.avatar.fem = +b.dataset.h; if (P) makePlayer(); sfx('pop'); save(); openProfile(back); });
  document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { keep(); S.avatar.tint = +b.dataset.t; if (P) makePlayer(); sfx('pop'); save(); openProfile(back); });
  $('cB').onclick = () => { keep(); save(); syncWorld(); sfx('pop'); closeModal(); refreshHome(); if (back) back(); };
}
function settings() { settingsPanel(PF, 'Apna Gaon', 'Characters, nature, cow: Quaternius (CC0) · Village, buildings, crops: BajrangVerse Studios<br>Music: "Carefree", "Life of Riley", "Merry Go" by Kevin MacLeod (incompetech.com), CC BY 4.0', k => { if (k === 'music') { if (PF.set.music) music(G.state === 'home' ? 'title' : 'day'); else Music.stop(); } if (k === 'hi') setQuality(PF.set.hi ? 2 : 0); }); }
function openMap() {
  openModal(`<h2>🗺️ ${S.name}</h2><canvas id="mapC" width="560" height="560"></canvas><p class="tip">🟡 you · ⭐ your mission · 🟢 villagers · tap DONE to close</p><div class="row"><button class="btn" id="cB">DONE</button></div>`);
  drawMap($('mapC'), 1); $('cB').onclick = () => { sfx('pop'); closeModal(); };
}

// ---------------- building mode ----------------
let build = null;
const GHOST_OK = new THREE.MeshBasicMaterial({ color: 0x6aff6a, transparent: true, opacity: 0.45, depthWrite: false }), GHOST_BAD = new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.45, depthWrite: false });
function openBuild(tab) {
  if (G.state !== 'play') return; const lv = L.level(S); tab = tab || BUILD_CATS[0];
  openModal(`<h2>🔨 Build</h2><p>🪙 ${S.coins} · 🪵 ${L.count(S, 'wood')} · 🪨 ${L.count(S, 'stone')}</p><div class="tabs">${BUILD_CATS.map(c => `<button class="${c === tab ? 'on' : ''}" data-tab="${c}">${c}</button>`).join('')}</div>
    <div class="list">${Object.entries(BUILDINGS).filter(([, B]) => B.cat === tab).map(([id, B]) => { const lock = lv < B.level, can = L.canPay(S, B.cost); return `<div class="card ${lock ? 'locked' : ''}"><div class="ico">${B.ico}</div><div class="txt"><b>${B.name}</b>${B.fn}<br><span class="cost">${lock ? '🔒 Level ' + B.level : cost(B.cost)} · ${B.w * 2}×${B.d * 2} m</span></div><button class="btn small green" data-bd="${id}" ${lock || !can ? 'disabled' : ''}>BUILD</button></div>`; }).join('')}</div><p class="tip">Earn more by farming and selling. Wood: 🪓 wood pile · Stone: ⛏️ quarry · or buy at the market.</p><div class="row"><button class="btn small" id="cB">CLOSE</button></div>`);
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { sfx('pop'); openBuild(b.dataset.tab); });
  document.querySelectorAll('[data-bd]').forEach(b => b.onclick = () => { sfx('pop'); closeModal(); startPlace(b.dataset.bd); });
  $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
function startPlace(id) {
  const m = M.BUILD_MODELS[id](); m.traverse(q => { if (q.isMesh) { q.material = GHOST_OK; q.renderOrder = 4; } }); scene.add(m);
  const foot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), GHOST_OK.clone()); foot.material.opacity = 0.35; foot.rotation.x = -PI / 2; foot.position.y = 0.1; scene.add(foot);
  build = { id, rot: 0, fx: player.x + Math.sin(player.ry) * 8, fz: player.z + Math.cos(player.ry) * 8, ghost: m, foot, ok: false };
  $('hud').classList.add('building'); placeGhost(); banner('🔨 ' + BUILDINGS[id].name, 'Move with the joystick or tap the ground', 1.8);
}
function placeGhost() {
  const B = build; [B.x, B.z] = L.snap(B.id, B.fx, B.fz, B.rot); const c = L.canPlace(S, B.id, B.x, B.z, B.rot, [...BLOCKED, around(player.x, player.z, 1.2, 1.2, 'You are standing there')]); B.ok = c.ok;
  B.ghost.position.set(B.x, 0.02, B.z); B.ghost.rotation.y = -B.rot * PI / 2; const mat = c.ok ? GHOST_OK : GHOST_BAD; B.ghost.traverse(q => { if (q.isMesh) q.material = mat; });
  const r = L.rectOf(B.id, B.x, B.z, B.rot); B.foot.scale.set(r.x1 - r.x0, r.z1 - r.z0, 1); B.foot.position.set(B.x, 0.1, B.z); B.foot.material.color.set(c.ok ? 0x6aff6a : 0xff5a4a);
  const Bd = BUILDINGS[B.id]; $('buildInfo').textContent = c.ok ? `${Bd.name} · ${cost(Bd.cost)}` : '❌ ' + c.why; $('buildInfo').classList.toggle('bad', !c.ok); $('okB').disabled = !c.ok;
}
function rotateGhost() { if (!build) return; build.rot = (build.rot + 1) % 4; sfx('pop'); placeGhost(); }
function endPlace() { if (!build) return; scene.remove(build.ghost); scene.remove(build.foot); build = null; $('hud').classList.remove('building'); }
function confirmPlace() {
  if (!build) return; const B = build, r = L.build(S, B.id, B.x, B.z, B.rot, [...BLOCKED, around(player.x, player.z, 1.2, 1.2, 'You are standing there')]);
  if (!r.ok) { after(r); return; }
  endPlace(); syncWorld(); after(r, `${BUILDINGS[B.id].name} built!`, _p.set(B.x, 4, B.z)); sfx('brick'); sfx('crowd', 0.2); vib(50);
  for (let i = 0; i < 6; i++) setTimeout(() => puff(_p.set(B.x + rnd(-3, 3), rnd(0.5, 3), B.z + rnd(-3, 3)), 10, 0xe8d8b8, { size: 1.1, speed: 2.5, life: 1, grav: -0.5 }), i * 90);
  const m = D.buildings.get(r.building.uid); if (m) { m.scale.setScalar(0.01); G.grow.push({ m, t: 0 }); }
}
const _ray = new THREE.Raycaster(), _ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function tapGround(cx, cy) { if (!build) return; _ray.setFromCamera(new THREE.Vector2(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1), cam); const hit = _ray.ray.intersectPlane(_ground, _q); if (hit) { build.fx = hit.x; build.fz = hit.z; placeGhost(); } }
$('rotB').onclick = () => rotateGhost(); $('okB').onclick = () => confirmPlace(); $('noB').onclick = () => { sfx('pop'); endPlace(); };

// ---------------- HUD ----------------
function hudRes() {
  const lv = L.level(S), a = xpFor(lv), b = xpFor(lv + 1);
  $('lvlB').innerHTML = `${lv}<small>LEVEL</small>`; $('xpBar').firstElementChild.style.width = clamp((S.xp - a) / Math.max(1, b - a), 0, 1) * 100 + '%';
  $('res').innerHTML = `<div class="pill">🪙 <b>${S.coins}</b></div><div class="pill">🪵 <b>${L.count(S, 'wood')}</b></div><div class="pill">🪨 <b>${L.count(S, 'stone')}</b></div><div class="pill">💧 <b>${L.count(S, 'water')}</b></div><div class="pill">🌾 <b>${L.count(S, 'fodder')}</b></div>`;
}
function questCard() {
  const Qc = L.quest(S), el = $('quest');
  if (!Qc) { el.innerHTML = `<b>🏆 All missions done!</b><span>Keep building your dream village. More chapters are coming.</span>`; return; }
  const g = Qc.goal, k = g.ev === 'earn' ? S.earned / g.n : g.ev === 'population' ? L.population(S) / g.n : S.q.n / g.n;
  const key = Qc.id + progressText(); if (el._k === key) return; const changed = el._k && el._k.split(/\d/)[0] !== key.split(/\d/)[0]; el._k = key;
  el.innerHTML = `<b>${NPCS[Qc.giver].ico} ${Qc.title} <small>(${progressText()})</small></b><span>${Qc.hint}</span><div class="bar"><i style="width:${clamp(k, 0, 1) * 100}%"></i></div>`;
  if (changed) { el.classList.remove('done'); void el.offsetWidth; el.classList.add('done'); }
}
$('quest').onclick = () => { sfx('pop'); openMissions(); };
$('lvlB').onclick = () => { sfx('pop'); openProfile(); };
$('buildB').onclick = () => { sfx('pop'); openBuild(); }; $('bagB').onclick = () => { sfx('pop'); openBag(); }; $('mapB').onclick = () => { sfx('pop'); openMap(); }; $('menuB').onclick = () => { sfx('pop'); openMenu(); };
$('actB').addEventListener('pointerdown', e => { e.stopPropagation(); doAction(); });
$('mini').onclick = () => { sfx('pop'); openMap(); };
// where the current mission wants you to go (the arrow, the map star)
function questTarget() {
  const Qc = L.quest(S); if (!Qc) return null; const t = now();
  const need = (c) => { for (const [k, v] of Object.entries(c)) { if (k === 'wood' && L.count(S, 'wood') < v) return LAY.wood.at; if (k === 'stone' && L.count(S, 'stone') < v) return LAY.quarry.at; } return null; };
  if (Qc.target === 'house') return Qc.id === 'q2' ? need(REPAIRS.house.cost) || LAY.house.door : LAY.house.door;
  if (Qc.target === 'well') return need(REPAIRS.well.cost) || [LAY.well.x, LAY.well.z + 2.5];
  if (Qc.target === 'stall') return LAY.stall.at;
  if (Qc.target === 'pen') return LAY.pen.gate;
  if (Qc.target === 'plot') { const want = Qc.id === 'q3' ? 'clear' : null; let best = null, bd = 1e9; LAY.plots.forEach(([x, z], i) => { const a = L.plotAction(S.plots[i], t); if (want ? a !== want : (a === 'growing' || (Qc.id === 'q4' && a !== 'plant' && a !== 'clear'))) return; const d = Math.hypot(x - player.x, z - player.z); if (d < bd) { bd = d; best = [x, z]; } }); if (Qc.id === 'q5' && !best) return null; if (best && (Qc.id === 'q5' || Qc.id === 'q12') && S.plots.every(p => L.plotAction(p, t) !== 'water' && L.plotAction(p, t) !== 'harvest' && L.plotAction(p, t) !== 'plant') && L.count(S, 'water') < 1) return LAY.pond.ghat; return best || LAY.plots[0]; }
  if (Qc.target === 'order') { const o = S.orders[0]; const v = o && villagers.find(q => q.id === o.npc); return v ? [v.x, v.z] : null; }
  if (!talkSeen[Qc.id]) { const v = villagers.find(q => q.id === Qc.giver); if (v && Qc.target !== null) return [v.x, v.z]; }
  return null;
}
let arrow = null, beacon = null;
function makeGuides() {
  const s = new THREE.Shape(); s.moveTo(0, 0.9); s.lineTo(0.55, 0); s.lineTo(0.2, 0); s.lineTo(0.2, -0.6); s.lineTo(-0.2, -0.6); s.lineTo(-0.2, 0); s.lineTo(-0.55, 0); s.lineTo(0, 0.9);
  const g = new THREE.ShapeGeometry(s); g.rotateX(-PI / 2); arrow = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.85, depthWrite: false })); arrow.renderOrder = 5; scene.add(arrow);
  const bg = new THREE.CylinderGeometry(0.3, 0.9, 14, 12, 1, true); bg.translate(0, 7, 0); beacon = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); scene.add(beacon);
}
function updateGuides() {
  const t = questTarget(); arrow.visible = beacon.visible = !!t && G.state === 'play' && !build;
  if (!t) return; const dx = t[0] - player.x, dz = t[1] - player.z, d = Math.hypot(dx, dz);
  arrow.visible = d > 5; arrow.position.set(player.x + dx / d * 1.8, 0.12, player.z + dz / d * 1.8); arrow.rotation.y = Math.atan2(dx, dz) + PI; arrow.scale.setScalar(1 + Math.sin(G.t * 6) * 0.08);
  beacon.position.set(t[0], 0, t[1]); beacon.material.opacity = 0.18 + Math.sin(G.t * 4) * 0.08;
}
// the minimap and the big map
function drawMap(cv, big) {
  const c = cv.getContext('2d'), W = cv.width, sc = W / 150, ox = 75, oz = 72, X = x => (x + ox) * sc, Z = z => (z + oz) * sc;
  c.fillStyle = '#6aa83a'; c.fillRect(0, 0, W, W);
  c.fillStyle = '#c8a878'; for (const r of ROADS) c.fillRect(X(r[0]), Z(r[1]), (r[2] - r[0]) * sc, (r[3] - r[1]) * sc); c.fillStyle = '#c8a890'; c.fillRect(X(PLAZA[0]), Z(PLAZA[1]), (PLAZA[2] - PLAZA[0]) * sc, (PLAZA[3] - PLAZA[1]) * sc);
  c.fillStyle = '#3a8ab0'; c.beginPath(); c.arc(X(LAY.pond.x), Z(LAY.pond.z), LAY.pond.r * sc, 0, 7); c.fill();
  LAY.plots.forEach(([x, z], i) => { const p = S.plots[i]; c.fillStyle = p.st === 'weeds' ? '#8a9a4a' : p.st === 'planted' ? '#4a8a2a' : '#7a5232'; c.fillRect(X(x - 4.5), Z(z - 4.5), 9 * sc, 9 * sc); });
  const box = (x, z, w, d, col) => { c.fillStyle = col; c.fillRect(X(x - w / 2), Z(z - d / 2), w * sc, d * sc); };
  box(LAY.house.x, LAY.house.z, 14, 11, S.house ? '#e8783a' : '#8a7a60'); box(LAY.pen.x, LAY.pen.z, 14, 10, '#c8b070'); for (const h of Object.values(LAY.homes)) box(h.x, h.z, h.kind === 'mud' ? 5 : 7, 5, '#d8a060'); box(LAY.shed.x, LAY.shed.z, 14, 10, '#c8b070');
  for (const b of S.buildings) { const r = L.rectOf(b.id, b.x, b.z, b.rot); c.fillStyle = BUILDINGS[b.id].cat === 'Decor' ? '#2a6a2a' : '#ffb84a'; c.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * sc, (r.z1 - r.z0) * sc); }
  c.fillStyle = '#4ad84a'; for (const v of villagers) { c.beginPath(); c.arc(X(v.x), Z(v.z), big ? 6 : 4, 0, 7); c.fill(); }
  const t = questTarget(); if (t) { c.font = `${big ? 34 : 26}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('⭐', X(t[0]), Z(t[1])); }
  c.save(); c.translate(X(player.x), Z(player.z)); c.rotate(-player.ry + PI); c.fillStyle = '#ffd23f'; c.strokeStyle = '#3a2410'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -(big ? 14 : 12)); c.lineTo(big ? 10 : 8, big ? 10 : 8); c.lineTo(-(big ? 10 : 8), big ? 10 : 8); c.closePath(); c.fill(); c.stroke(); c.restore();
  if (big) { c.font = '18px Fredoka, sans-serif'; c.fillStyle = '#3a2410'; c.textAlign = 'center'; for (const [t2, x, z] of [['Fields', -45, -48], ['Wood', -60, -60], ['Quarry', 58, -62], ['Pond', 34, 33], ['Square', 0, -35], ['Gate', 0, 76], ['Your House', -20, 9], ['Pen', -20, 50]]) c.fillText(t2, X(x), Z(z)); }
}
function updateClock() { const h = Math.floor(S.clock / 60), m = Math.floor(S.clock % 60); const night = h >= 19 || h < 6; $('clockP').textContent = `${night ? '🌙' : h < 8 ? '🌅' : '☀️'} ${(h % 12) || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }

// ---------------- day and night ----------------
const SKY = [[0, 0x0a1230, 0x101838], [5, 0x0a1230, 0x1a2448], [6, 0xff9a6a, 0xffc890], [7.5, 0x8ac8f0, 0xd8eef8], [17, 0x8ac8f0, 0xd8eef8], [18.5, 0xff8a5a, 0xffb878], [19.5, 0x2a2a5a, 0x4a3a6a], [21, 0x0a1230, 0x101838], [24, 0x0a1230, 0x101838]];
const _c1 = new THREE.Color(), _c2 = new THREE.Color(), _c3 = new THREE.Color();
function updateDay(dt) {
  if (G.state === 'play' && !modalOpen()) S.clock = (S.clock + dt * 4) % 1440;
  const h = S.clock / 60; let i = 0; while (i < SKY.length - 2 && h >= SKY[i + 1][0]) i++;
  const [h0, a0, b0] = SKY[i], [h1, a1, b1] = SKY[i + 1], k = clamp((h - h0) / (h1 - h0), 0, 1);
  _c1.setHex(a0).lerp(_c3.setHex(a1), k); _c2.setHex(b0).lerp(_c3.setHex(b1), k);
  sky.material.color.copy(_c1); scene.fog.color.copy(_c2); renderer.setClearColor(_c2);
  const day = clamp(Math.sin((h - 6) / 12 * PI) * 1.6, 0, 1), dusk = clamp(1 - Math.abs(h - 18.3) / 1.2, 0, 1) + clamp(1 - Math.abs(h - 6.3) / 1.0, 0, 1);
  hemi.intensity = 0.55 + day * 2.0; sun.intensity = 0.25 + day * 2.6; rim.intensity = 0.4 + day * 0.4;
  sun.color.setHex(0xffeccc).lerp(_c3.setHex(0xff9a5a), clamp(dusk, 0, 1)).lerp(_c3.setHex(0x8a9aff), 1 - clamp(day * 3, 0, 1)); hemi.color.setHex(0xe4f0ff).lerp(_c3.setHex(0x6a7aaa), 1 - day);
  const night = 1 - clamp(day * 4, 0, 1); stars.material.opacity = night; for (const b of lamps) b.visible = night > 0.3;
  const a = (h - 6) / 12 * PI; sun.position.set(player.x - Math.cos(a) * 30, 10 + Math.max(0, Math.sin(a)) * 30, player.z + 14); sun.target.position.set(player.x, 0, player.z);
  if (pondWater) pondWater.material.map.offset.set(G.t * 0.01, G.t * 0.007);
  for (const f of flags) { const p = f.geometry.attributes.position; if (!f.userData.base) f.userData.base = p.array.slice(); const b = f.userData.base; for (let j = 0; j < p.count; j++) p.setZ(j, Math.sin(G.t * 5 - b[j * 3] * 3) * 0.12 * b[j * 3]); p.needsUpdate = true; }
}

// ---------------- the game loop ----------------
const G = { state: 'load', t: 0, grow: [] };
function update(dt) {
  G.t += dt;
  if (G.state === 'play') { updatePlayer(dt); if ((G.f = (G.f || 0) + 1) % 6 === 0) updateActButton(); }
  updateVillagers(dt); updateAnimals(dt); updateDay(dt);
  if ((G.f2 = (G.f2 || 0) + 1) % 15 === 0) { updatePlots(false); if (L.refreshOrders(S, now())) { questCard(); sfx('bell'); } questCard(); updateClock(); }
  if (G.state === 'play') { if (G.f % 10 === 0) drawMap($('mini'), 0); updateGuides(); }
  for (const g of G.grow) { g.t += dt / 0.6; const k = Math.min(1, g.t); g.m.scale.setScalar(k < 1 ? 1 + Math.sin(k * PI) * 0.15 * (1 - k) : 1); g.m.scale.setScalar(Math.max(0.01, k < 0.7 ? k / 0.7 : 1 + Math.sin((k - 0.7) / 0.3 * PI) * 0.06)); if (k >= 1) g.done = true; }
  G.grow = G.grow.filter(g => !g.done);
  saveT -= dt; if (saveT <= 0 && G.state === 'play') { saveT = 8; save(); }
}
const camP = new THREE.Vector3(0, 30, 90), camL = new THREE.Vector3();
function camera(dt) {
  let tx, ty, tz, lx, ly, lz, k = 5;
  if (G.state === 'home') { const a = G.t * 0.05; tx = Math.sin(a) * 55; tz = Math.cos(a) * 55 - 5; ty = 26; lx = 0; ly = 0; lz = -5; k = 2; }
  else { const fx = build ? build.x : player.x, fz = build ? build.z : player.z, dd = build ? 18 : camDist; tx = fx + Math.sin(camYaw) * dd; tz = fz + Math.cos(camYaw) * dd; ty = build ? 16 : 7.5; lx = fx; ly = 1.2; lz = fz; }
  camP.lerp(_p.set(tx, ty, tz), 1 - Math.exp(-k * dt)); camL.lerp(_q.set(lx, ly, lz), 1 - Math.exp(-(k + 3) * dt));
  if (window.__cam) window.__cam(camP, camL);   // test pictures only
  cam.position.copy(camP); cam.lookAt(camL); sky.position.copy(cam.position);
}
// ---------------- screens ----------------
function setScreen(s) { $('home').classList.toggle('hidden', s !== 'home'); $('hud').classList.toggle('hidden', s !== 'hud'); }
function refreshHome() { $('homeCoins').textContent = S.coins.toLocaleString(); $('homeName').innerHTML = `${S.name.toUpperCase()}<small>Level ${L.level(S)} · ${L.population(S)} villagers · ${S.done.length}/${QUESTS.length} missions</small>`; }
function play() {
  closeModal(); setScreen('hud'); G.state = 'play'; player.x = S.player.x; player.z = S.player.z; player.ry = S.player.ry; camYaw = player.ry + PI; camP.set(player.x + Math.sin(camYaw) * 12, 9, player.z + Math.cos(camYaw) * 12);
  hudRes(); questCard(); updateClock(); music(pick(['day', 'day2']));
  if (S.tutorial) { S.tutorial = 0; save(); const v = villagers.find(q => q.id === 'sarpanch'); setTimeout(() => { openModal(`<div class="talk"><div class="face">👳</div><div><b>Sarpanch Ji</b> <span class="tip">Village Leader</span><p>Namaste, beta! Welcome to <b>${S.name}</b>. Your grandfather's house is still here, but it needs love. The fields are wild and the well is broken.</p><p>Together we will make this the best village in the district!</p><p class="tip">🕹️ Move with the joystick · drag the screen to look around · the big green button does things · follow the yellow arrow ⭐</p></div></div><div class="row"><button class="btn green" id="cB">LET'S GO!</button></div>`); $('cB').onclick = () => { sfx('pop'); closeModal(); }; sfx('talk', 0, { w: 'namaste', f0: VOICE.sarpanch, fk: 0.95 }); void v; }, 600); }
}
function goHome() { closeModal(); endPlace(); G.state = 'home'; setScreen('home'); refreshHome(); music('title'); }
$('playB').onclick = () => { Audio.resume(); sfx('pop'); play(); };
$('newB').onclick = () => { sfx('pop'); openModal(`<h2>🌱 New Village?</h2><p>This starts again from the very beginning. Your current village (level ${L.level(S)}, ${S.buildings.length} buildings) will be lost.</p><div class="row"><button class="btn green" id="yB">START AGAIN</button><button class="btn small" id="cB">KEEP MY VILLAGE</button></div>`); $('yB').onclick = () => { sfx('pop'); S = L.newGame(); player.x = S.player.x; player.z = S.player.z; for (const [, m] of D.buildings) dyn.remove(m); D.buildings.clear(); for (const [, h] of herd) scene.remove(h.m); herd.clear(); syncWorld(); save(); closeModal(); refreshHome(); }; $('cB').onclick = () => { sfx('pop'); closeModal(); }; };
$('profB').onclick = () => { sfx('pop'); openProfile(); };
$('setB').onclick = () => { sfx('pop'); settings(); };
onAdDone(() => { if (PF.set.music) music(G.state === 'home' ? 'title' : 'day'); });
window.onAppPause = () => { if (G.state === 'play') save(); Music.stop(); Audio.suspend(); };
window.onAppResume = () => { Audio.resume(); if (PF.set.music) music(G.state === 'home' ? 'title' : 'day'); };
window.onBack = () => { if (modalOpen()) { closeModal(); talkTo = null; return 'stay'; } if (build) { endPlace(); return 'stay'; } if (G.state === 'play') { save(); goHome(); return 'stay'; } return 'exit'; };
document.addEventListener('pointerdown', () => { Audio.resume(); if (G.state === 'home') music('title'); }, { once: true });

// ---------------- boot ----------------
const t0 = performance.now();
const FILES = ['people/pedM.bin.pak', 'people/pedF.bin.pak', 'people/groom.bin.pak', 'people/uncle.bin.pak', 'people/fan.bin.pak', 'nature.glb.pak', 'cow.glb.pak'];
const got = {}, tot = {};
Promise.all(FILES.map(f => loadBin(f, (a, b) => { got[f] = a; tot[f] = b || tot[f] || 0; const x = Object.values(got).reduce((p, q) => p + q, 0), y = Object.values(tot).reduce((p, q) => p + q, 0); if (y) $('loading').textContent = `🌾 Loading… ${Math.min(99, Math.round(x / y * 100))}%`; }))).then(async bufs => {
  P = {}; for (let i = 0; i < 5; i++) Object.assign(P, await loadPeople(bufs[i]));
  const gl = new GLTFLoader(), N = (await gl.parseAsync(bufs[5], '')).scene.getObjectByName('nature'), cow = await gl.parseAsync(bufs[6], '');
  setKits(new THREE.Group(), N);
  COW = { scene: cow.scene, anims: cow.animations, scale: 1 }; { const bb = new THREE.Box3().setFromObject(cow.scene); COW.scale = 1.5 / Math.max(0.01, bb.max.y - bb.min.y); }
  buildStatic(); syncWorld(); makeVillagers(); makePlayer(); makeGuides();
  for (let i = 0; i < 3; i++) { const c = cowModel(i === 2); c.position.set(LAY.shed.x - 4 + i * 4, 0, LAY.shed.z + rnd(-2, 2)); c.rotation.y = rnd(0, 6); scene.add(c); deco.push(c); }
  try { renderer.compile(scene, cam); } catch (e) { /* not needed */ }
  setScreen('home'); refreshHome(); $('loading').classList.add('hidden'); G.state = 'home';
  Music.warm(['title', 'day']);
  setTimeout(() => $('studio').classList.add('gone'), Q.get('fast') ? 0 : Math.max(1200, 2800 - (performance.now() - t0)));
  startLoop({ update, camera, active: () => G.state === 'play', frozen: () => G.state === 'load' });
  if (Q.get('play')) play();
}).catch(e => { $('loading').textContent = '⚠️ ' + e.message; console.error(e); });
window.__S = () => S; window.__G = G; window.__L = L; window.__player = player; window.__act = doAction; window.__place = (id, x, z, rot = 0) => { startPlace(id); build.fx = x; build.fz = z; build.rot = rot; placeGhost(); };
