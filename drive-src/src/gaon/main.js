// APNA GAON – Build Your Dream Village. By BajrangVerse Studios.
// A cosy village builder you play by tapping: drag to look around, pinch to zoom, tap anything (a field, the wood pile,
// the well, a villager, Moti the dog, a naughty goat) and your character runs there and does the job with a real tool.
// Rules: logic.js (tested) · data: data.js · buildings: models.js · the cast: chars.js · the map: world.js.
import * as THREE from 'three';
import { renderer, scene, cam, hemi, sun, rim, E, $, Q, PI, clamp, damp, rnd, pick, puff, popText, banner, startLoop, loadBin, setQuality, project } from '../common/engine.js';
import { flatBend, mergeStatic, setVertexLit } from '../common/gfx.js';
import { setKits, nat } from '../common/track.js';
import { Audio } from '../common/audio.js';
import { Music } from '../common/music.js';
import { makeCar } from '../common/cars.js';
import { cloudTex } from '../common/sea.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { makePrefs, openModal, closeModal, modalOpen, onAdDone, adReady, rewardAd, vibrate, settingsPanel } from '../common/ui.js';
import * as L from './logic.js';
import { ITEMS, CROPS, ANIMALS, BUILDINGS, BUILD_CATS, REPAIRS, NPCS, QUESTS, CHAPTERS, PEN_SIZE, xpFor } from './data.js';
import * as M from './models.js';
import * as C from './chars.js';
import { LAY, ROADS, BLOCKED, BOUND, around, markGrid, findPath, walkable, ground, meadow } from './world.js';

flatBend(); setVertexLit(false);   // real per-pixel light and sun shadows for the close village view
const PF = makePrefs('apnagaon_v1', { game: null, set: { sound: true, music: true, vib: true, hi: true } });
let S = L.deserialize(PF.game);
setQuality(PF.set.hi ? 2 : 0); Audio.setMuted(!PF.set.sound);
Music.config({ title: 'gaon_jalandhar', day: 'gaon_vadodora', chill: 'gaon_lotus', chaos: 'gaon_chaos', duck: 'gaon_duck', parade: 'gaon_parade', win: 'bv_win' }, { gaon_jalandhar: 0.75, gaon_vadodora: 0.6, gaon_lotus: 0.6, gaon_chaos: 0.6, gaon_duck: 0.65, gaon_parade: 0.7, bv_win: 0.85 });
let curMusic = '', musicBase = 'day';
const music = n => { if (!PF.set.music || !n) { Music.stop(); curMusic = ''; return; } Audio.resume(); if (n === curMusic) return; curMusic = n; Music.play(n); };
const sfx = (n, d, a) => { if (PF.set.sound) Audio.sfx(n, d, a); };
const vib = ms => vibrate(PF, ms);
const now = () => Date.now();
const _p = new THREE.Vector3(), _q = new THREE.Vector3();
const dampA = (a, b, k, dt) => { const d = ((b - a + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI; return a + d * (1 - Math.exp(-k * dt)); };
let P = null, saveT = 0;
function save() { S.player.x = me.x; S.player.z = me.z; S.player.ry = me.ry; PF.game = JSON.parse(L.serialize(S)); PF.save(); }
const G = { state: 'load', t: 0, grow: [], mini: null, ev: null, evT: 50 };

// ---------------- light: a warm sunny afternoon with real soft shadows ----------------
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMappingExposure = 1.0;
hemi.color.set(0xdcecff); hemi.groundColor.set(0x7a8a4a); hemi.intensity = 1.25;
sun.color.set(0xfff0d8); sun.intensity = 2.7; sun.castShadow = true; rim.intensity = 0.35;
function shadowSize() { const s = PF.set.hi ? 2048 : 1024; sun.shadow.mapSize.set(s, s); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
shadowSize(); Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 120 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
// the shared village models are standard materials: swap them for cheaper Lambert (per pixel, with shadows)
const lamb = new Map();
function lambertize(root, cast = true, recv = true) {
  root.traverse(o => { if (!o.isMesh) return; o.castShadow = cast; o.receiveShadow = recv; const f = m => { if (!m || !m.isMeshStandardMaterial) return m; let n = lamb.get(m); if (!n) { n = new THREE.MeshLambertMaterial({ color: m.color, map: m.map, vertexColors: m.vertexColors, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, emissive: m.emissive, emissiveMap: m.emissiveMap }); n.userData = m.userData; lamb.set(m, n); } return n; }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); });
  return root;
}

// ---------------- the static village ----------------
const world = new THREE.Group(); scene.add(world);
const dyn = new THREE.Group(); scene.add(dyn);
const colliders = [];
const rect = (x0, z0, x1, z1) => ({ x0, z0, x1, z1 });
function put(o, x, z, ry = 0, coll, parent = world) { o.position.set(x, 0, z); o.rotation.y = ry; parent.add(o); if (coll) colliders.push(coll); return o; }
// trees in the village fade when they stand between the camera and the spot you are looking at
const fades = [];
function fadeable(o, r) { fades.push({ o, r, k: 1, tr: false }); return o; }
function updateFades(dt) {
  const cx = cam.position.x, cz = cam.position.z, tx = me.x, tz = me.z, dx = tx - cx, dz = tz - cz, L2 = dx * dx + dz * dz;
  for (const f of fades) {
    const ox = f.o.position.x, oz = f.o.position.z, t = ((ox - cx) * dx + (oz - cz) * dz) / L2, d = Math.hypot(ox - (cx + dx * t), oz - (cz + dz * t));
    const near = G.state === 'play' && ((t > -0.25 && t < 1.15 && d < f.r + 2) || Math.hypot(ox - me.x, oz - me.z) < f.r * 0.8 && oz > me.z), want = near ? 0.28 : 1;
    if (f.k === want) continue; f.k = damp(f.k, want, 8, dt); if (Math.abs(f.k - want) < 0.03) f.k = want;
    const tr = f.k < 1; f.o.traverse(q => { if (!q.isMesh) return; if (!q.userData.own) { q.material = Array.isArray(q.material) ? q.material.map(m => m.clone()) : q.material.clone(); q.userData.own = 1; } const ms = Array.isArray(q.material) ? q.material : [q.material]; for (const m of ms) { m.opacity = f.k; if (tr !== f.tr) { m.transparent = tr; m.depthWrite = !tr; m.needsUpdate = true; } } q.castShadow = !tr; }); f.tr = tr;
  }
}
let sky = null, pondWater = null, gateObj = null, mangoT = null, peacock = null; const clouds = [], flags = [];
function buildStatic() {
  M.setSeed(11);
  scene.add(ground()); world.add(M.backdrop());
  for (const r of ROADS) world.add(M.road(...r)); world.add(M.plaza(...LAY.plaza));
  fadeable(put(M.banyan(), LAY.banyan.x, LAY.banyan.z, 0, { x: LAY.banyan.x, z: LAY.banyan.z, r: 1.8 }, scene), 5);
  put(M.stall(), LAY.stall.x, LAY.stall.z, 0, around(LAY.stall.x, LAY.stall.z, 3.8, 1.8));
  { const { x, z, w, d } = LAY.pen; put(M.animalPen(w, d), x, z, PI, rect(x - w / 2 - 0.2, z - d / 2 - 0.2, x + w / 2 + 0.2, z + d / 2 + 0.2)); }
  const pd = put(M.pond(LAY.pond.r), LAY.pond.x, LAY.pond.z, 0, { x: LAY.pond.x, z: LAY.pond.z, r: LAY.pond.r - 0.3 }); pondWater = pd.userData.water;
  put(M.jetty(), LAY.jetty.x, LAY.jetty.z);
  put(M.woodPile(), LAY.wood.x, LAY.wood.z, 0, around(LAY.wood.x, LAY.wood.z, 4, 2.6)); put(M.quarry(), LAY.quarry.x, LAY.quarry.z, 0, around(LAY.quarry.x, LAY.quarry.z, 8, 5.5));
  gateObj = put(M.gate(S.name), LAY.gate.x, LAY.gate.z, 0, null, scene); gateObj.userData.name = S.name; colliders.push(around(LAY.gate.x - 4.4, LAY.gate.z, 1.3, 1.3), around(LAY.gate.x + 4.4, LAY.gate.z, 1.3, 1.3));
  put(M.shrine(), LAY.shrine.x, LAY.shrine.z, 0, around(LAY.shrine.x, LAY.shrine.z, 2.8, 2.8));
  for (const h of Object.values(LAY.homes)) put(h.kind === 'mud' ? M.mudHouse() : M.brickHouse(), h.x, h.z, 0, around(h.x, h.z, h.kind === 'mud' ? 4.8 : 7.2, h.kind === 'mud' ? 4.4 : 5.2));
  mangoT = M.mangoTree(); put(mangoT, LAY.mango.x, LAY.mango.z, 0, { x: LAY.mango.x, z: LAY.mango.z, r: 0.7 }, scene); fadeable(mangoT, 3.5);
  // the cricket pitch and stumps
  { const c = LAY.cricket, pitch = M.road(c.bat[0] - 1.5, c.z - 1.2, c.bowl[0] + 1, c.z + 1.2); pitch.position.y = 0.05; world.add(pitch); for (const x of [c.bat[0] - 1, c.bowl[0] + 0.6]) { const st = M.stumps(); st.position.set(x, 0, c.z); st.rotation.y = PI / 2; world.add(st); } }
  // props: charpais, haystacks, the tractor, a bullock cart, a hand pump, streetlights
  for (const [x, z] of LAY.charpai) put(M.charpai(), x, z, 0.1);
  put(M.handPump(), 3.6, 12); put(M.haystack(), -40, 14); put(M.haystack(), -9, -12); put(M.haystack(), 44, 13);
  { const t = makeCar('tractor', 0xc8202a); t.obj.position.set(-8, 0, -17); t.obj.rotation.y = PI / 2; world.add(t.obj); colliders.push(around(-8, -17, 5, 2.4)); }
  { const b = makeCar('bullcart', 0x8a5a2a); b.obj.position.set(-36, 0, 14); b.obj.rotation.y = 0.5; world.add(b.obj); colliders.push(around(-36, 14, 2.4, 3.8)); }
  for (const [x, z] of [[3.4, -16], [3.4, 26], [-3.4, 4], [9, -3.4]]) { const l = M.streetLight(); put(l, x, z, -PI / 2, { x, z, r: 0.25 }); }
  // trees: a forest all round, a few in the village (never on paths or places)
  let sd = 11; const sr = (a, b) => a + ((sd = (sd * 16807) % 2147483647) / 2147483647) * (b - a);
  const freeAt = (x, z, m) => !BLOCKED.some(b => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m);
  for (let i = 0, n = 0; i < 800 && n < 18; i++) { const x = sr(-45, 45), z = sr(-39, 20), palm = sr(0, 1) < 0.3; if (!freeAt(x, z, 3.5) || (Math.abs(x) < 38 && z > -32)) continue; fadeable(put(palm ? M.palmTree(sr(5, 7)) : M.neemTree(sr(5, 6.5)), x, z, sr(0, 6), { x, z, r: 0.5 }, scene), 3); BLOCKED.push(around(x, z, 3, 3, 'A tree is here')); n++; }
  for (let i = 0; i < 150; i++) { const a = sr(0, PI * 2), d = sr(1, 1.6), x = Math.cos(a) * 52 * d, z = Math.sin(a) * 46 * d - 2; if ((Math.abs(x) < 49 && z > -43 && z < 39) || (z > 28 && z < 66 && Math.abs(x) < 70)) continue; const t = sr(0, 1) < 0.25 ? M.palmTree(sr(6, 8)) : M.neemTree(sr(6, 9)); put(t, x, z, sr(0, 6)); }
  for (let i = 0; i < 40; i++) { const x = sr(-44, 44), z = sr(-38, 34); if (!freeAt(x, z, 1)) continue; const b = nat(['Bush_Common_Flowers', 'Bush_Common', 'Flower_3_Group', 'Flower_4_Group', 'Fern_1'], 1.1, 1.7); if (b) put(b, x, z, sr(0, 6)); }
  world.traverse(o => { if (o.userData.flag) flags.push(o.userData.flag); });
  lambertize(scene, true, true);
  mergeStatic(world); world.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(meadow((x, z) => !BLOCKED.some(b => x > b.x0 - 0.3 && x < b.x1 + 0.3 && z > b.z0 - 0.3 && z < b.z1 + 0.3) && !colliders.some(c => c.r !== undefined ? Math.hypot(x - c.x, z - c.z) < c.r + 0.8 : x > c.x0 - 0.5 && x < c.x1 + 0.5 && z > c.z0 - 0.5 && z < c.z1 + 0.5)));
  // the sky: gradient dome and soft clouds
  const sg = new THREE.SphereGeometry(400, 24, 12), sp = sg.attributes.position, sc = new Float32Array(sp.count * 3);
  for (let i = 0; i < sp.count; i++) { const k = clamp(sp.getY(i) / 400, 0, 1); const c = new THREE.Color(0xbfe4ff).lerp(new THREE.Color(0x4aa0e8), Math.pow(k, 0.6)); sc.set([c.r, c.g, c.b], i * 3); }
  sg.setAttribute('color', new THREE.BufferAttribute(sc, 3)); sky = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); sky.material.userData.flat = true; sky.renderOrder = -2; scene.add(sky);
  for (let i = 0; i < 16; i++) { const m = new THREE.SpriteMaterial({ map: cloudTex, fog: false, depthWrite: false, transparent: true, opacity: 0.95 }); m.userData.flat = true; const c = new THREE.Sprite(m), a = rnd(0, PI * 2), d = rnd(220, 300); c.position.set(Math.cos(a) * d, rnd(50, 110), Math.sin(a) * d); const w = rnd(110, 180); c.scale.set(w, w * 0.45, 1); c.renderOrder = -1; sky.add(c); clouds.push(c); }
  scene.fog = new THREE.Fog(0xcfe8f4, 110, 300); renderer.setClearColor(0xcfe8f4);
}

// ---------------- the parts that change: house, well, plots, placed buildings ----------------
const D = { house: null, well: null, plots: [], buildings: new Map() };
const cropGeo = {}; const geoOf = (c, s) => cropGeo[c + s] || (cropGeo[c + s] = M.cropPlant(c, s));
const cropMat = new THREE.MeshLambertMaterial({ vertexColors: true });
function buildModel(id) {
  const m = M.BUILD_MODELS[id](), B = BUILDINGS[id], fw = B.w * 2 - 0.4, fd = B.d * 2 - 0.4, bb = new THREE.Box3().setFromObject(m);
  const w = bb.max.x - bb.min.x, d = bb.max.z - bb.min.z, k = Math.min(1, fw / Math.max(0.1, w), fd / Math.max(0.1, d));
  const g = new THREE.Group(); m.scale.multiplyScalar(k); m.position.set(-(bb.min.x + bb.max.x) / 2 * k, 0, -(bb.min.z + bb.max.z) / 2 * k); g.add(m); return lambertize(g);
}
function syncWorld() {
  if (!D.house || D.house.userData.r !== S.house) { if (D.house) dyn.remove(D.house); D.house = lambertize(M.ancestralHouse(!S.house)); D.house.userData.r = S.house; D.house.position.set(LAY.house.x, 0, LAY.house.z); dyn.add(D.house); }
  if (!D.well || D.well.userData.r !== S.well) { if (D.well) dyn.remove(D.well); D.well = lambertize(M.well(!S.well)); D.well.userData.r = S.well; D.well.position.set(LAY.well.x, 0, LAY.well.z); dyn.add(D.well); }
  if (!D.plots.length) LAY.plots.forEach(([x, z]) => { const g = new THREE.Group(); g.position.set(x, 0, z); const b = lambertize(M.plotBase(LAY.plotSize), false, true); b.userData.soil.material = b.userData.soil.material.clone(); g.add(b); const w = lambertize(M.weeds(LAY.plotSize)); g.add(w); dyn.add(g); D.plots.push({ g, soil: b.userData.soil, weeds: w, im: null, key: '', pop: 1 }); });
  const keep = new Set();
  for (const b of S.buildings) { keep.add(b.uid); if (!D.buildings.has(b.uid)) { const m = buildModel(b.id); m.position.set(b.x, 0, b.z); m.rotation.y = -b.rot * PI / 2; m.traverse(q => { if (q.userData.flag) flags.push(q.userData.flag); }); dyn.add(m); D.buildings.set(b.uid, m); } }
  for (const [uid, m] of D.buildings) if (!keep.has(uid)) { dyn.remove(m); D.buildings.delete(uid); }
  if (gateObj && gateObj.userData.name !== S.name) { scene.remove(gateObj); gateObj = lambertize(M.gate(S.name)); gateObj.userData.name = S.name; gateObj.position.set(LAY.gate.x, 0, LAY.gate.z); scene.add(gateObj); }
  syncAnimals(); updatePlots(true); rebuildGrid();
}
const houseBox = () => around(LAY.house.x, LAY.house.z - 1, 13.6, 9.6);
function buildingRects() { return S.buildings.map(b => { const r = L.rectOf(b.id, b.x, b.z, b.rot), sm = BUILDINGS[b.id].cat === 'Decor' ? 0.5 : 0.3; return { x0: r.x0 + sm, z0: r.z0 + sm, x1: r.x1 - sm, z1: r.z1 - sm }; }); }
function rebuildGrid() { markGrid([...colliders, ...buildingRects(), houseBox(), around(LAY.well.x, LAY.well.z, 2.6, 2.6)]); }
const _m4 = new THREE.Matrix4(), _qt = new THREE.Quaternion(), _sc = new THREE.Vector3(1, 1, 1);
function updatePlots(force) {
  const t = now();
  S.plots.forEach((p, i) => {
    const V = D.plots[i], st = L.cropStage(p, t), key = p.st + (p.crop || '') + st;
    V.weeds.visible = p.st === 'weeds';
    if (force || V.key !== key) {
      V.key = key; if (V.im) { V.g.remove(V.im); V.im = null; }
      if (p.st === 'planted') { const n = 8, im = new THREE.InstancedMesh(geoOf(p.crop, st), cropMat, n * n); let k = 0; _sc.setScalar(1.3); for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { _qt.setFromAxisAngle(_p.set(0, 1, 0), (a * 7 + b) * 1.7); im.setMatrixAt(k++, _m4.compose(_q.set(-3.3 + a * 0.94 + ((b * 13) % 5) * 0.04, 0.06, -3.3 + b * 0.94), _qt, _sc)); } _sc.setScalar(1); im.castShadow = true; im.receiveShadow = true; V.g.add(im); V.im = im; V.pop = 0; }
    }
    if (V.im && V.pop < 1) { V.pop = Math.min(1, V.pop + 0.08); V.im.scale.set(1, 0.3 + V.pop * 0.7, 1); }
    V.soil.material.color.set(p.st === 'planted' && p.wateredAt ? 0x8a8a9a : p.st === 'weeds' ? 0xb0a890 : 0xffffff);
    if (L.plotAction(p, t) === 'harvest' && Math.random() < 0.05) puff(_p.set(LAY.plots[i][0] + rnd(-3.5, 3.5), 1.2, LAY.plots[i][1] + rnd(-3.5, 3.5)), 1, 0xffe066, { star: true, add: true, size: 0.4, speed: 0.6, life: 0.8, grav: -1 });
  });
}

// ---------------- characters that walk: the player, villagers, Moti, animals ----------------
class Mover {
  constructor(a, x, z, speed = 6) { this.a = a; this.x = x; this.z = z; this.ry = 0; this.path = []; this.speed = speed; this.cb = null; this.run = true; this.y = 0; scene.add(a.obj); }
  go(x, z, cb, run = true) { this.path = findPath(this.x, this.z, x, z); this.cb = cb || null; this.run = run; if (this.sprint) { let L2 = 0, px = this.x, pz = this.z; for (const [a, b] of this.path) { L2 += Math.hypot(a - px, b - pz); px = a; pz = b; } this.speed = clamp(L2 / 3.2, 7, 13); } }
  stop() { this.path = []; this.cb = null; }
  face(x, z, dt, k = 10) { this.ry = dampA(this.ry, Math.atan2(x - this.x, z - this.z), k, dt); }
  update(dt) {
    let mv = false;
    if (this.path.length) {
      const [tx, tz] = this.path[0], dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz), sp = this.run ? this.speed : this.speed * 0.42;
      if (d < 0.2) { this.path.shift(); if (!this.path.length) { const cb = this.cb; this.cb = null; if (cb) cb(); } }
      else { const st = Math.min(d, sp * dt); this.x += dx / d * st; this.z += dz / d * st; this.ry = dampA(this.ry, Math.atan2(dx, dz), 12, dt); mv = true; }
    }
    this.moving = mv; this.a.speed = mv ? 1 : 0;
    this.a.obj.position.set(this.x, this.y, this.z); this.a.obj.rotation.y = this.ry;
  }
}
let me = null, moti = null; const npcs = [], herd = new Map(), extras = [];
function hold(m, k) { if (m.toolK === k) return; m.toolK = k; m.a.hold(k ? C.tool(k) : null); }
function makePlayer() {
  const spec = Object.assign({}, S.avatar.fem ? C.CAST.me_girl : C.CAST.me_boy, { top: S.avatar.tint });
  const x = me ? me.x : S.player.x, z = me ? me.z : S.player.z; if (me) scene.remove(me.a.obj);
  me = new Mover(C.villager(spec), x, z, 7); me.sprint = true; me.ry = S.player.ry || 0; me.a.play('idle');
  if (!walkable(me.x, me.z) || Math.abs(me.x) > 44 || me.z > 34 || me.z < -38) { me.x = 0; me.z = 26; me.ry = PI; }
}

// ---------------- speech bubbles, progress rings, flying rewards ----------------
const says = [];
function say(m, text, dur = 2.6, icon) {
  if (!m) return; const old = says.find(s => s.m === m); if (old) { old.el.remove(); says.splice(says.indexOf(old), 1); }
  const el = document.createElement('div'); el.className = 'say' + (icon ? ' icon' : ''); el.textContent = text; $('says').appendChild(el);
  const kid = m.a && m.a.info && m.a.info.kid, h = m.a && m.a.info ? (kid ? 2.1 : 2.8) : m.a && m.a.kind === 'cow' ? 2.2 : m.a && m.a.kind === 'chicken' ? 1.1 : 1.5;
  says.push({ m, el, t: dur, h }); if (m.a && m.a.talk !== undefined && !icon) m.a.talk = Math.min(dur, 1.4);
}
function updateSays(dt) {
  for (let i = says.length - 1; i >= 0; i--) { const s = says[i]; s.t -= dt; const [x, y, ok] = project(_p.set(s.m.x, s.h + (s.m.y || 0), s.m.z)); s.el.style.left = x + 'px'; s.el.style.top = y + 'px'; s.el.style.display = ok && G.state === 'play' ? '' : 'none'; if (s.t <= 0) { s.el.remove(); says.splice(i, 1); } }
}
const ring = document.createElement('div'); ring.className = 'ring2'; ring.style.display = 'none';
function fly(ico, wx, wy, wz, key, n = 1) {
  const [x, y] = project(_p.set(wx, wy, wz)), pill = document.querySelector(`#res [data-k="${key}"]`), r = pill ? pill.getBoundingClientRect() : { left: 30, top: 20, width: 40, height: 20 };
  for (let i = 0; i < Math.min(6, Math.max(1, n)); i++) { const d = document.createElement('div'); d.className = 'fly'; d.textContent = ico; d.style.left = x + rnd(-24, 24) + 'px'; d.style.top = y + rnd(-24, 24) + 'px'; $('fly').appendChild(d);
    setTimeout(() => { d.style.transform = `translate(${r.left + r.width / 2 - x}px, ${r.top + r.height / 2 - y}px) scale(.6)`; d.style.opacity = '0'; }, 40 + i * 70);
    setTimeout(() => { d.remove(); if (pill) { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); } if (i === 0) hudRes(); }, 800 + i * 70); }
}
function rewardFly(items, wx, wz) { for (const [k, v] of Object.entries(items)) if (v > 0 && k !== 'xp') fly(k === 'coins' ? '🪙' : ITEMS[k] ? ITEMS[k].ico : '⭐', wx, 1.6, wz, k, v); }

// ---------------- jobs: walk there, do the work with the right tool, get the reward ----------------
const jobs = []; let job = null;
// j: { at:[x,z] stand here, look:[x,z], clip, tool, dur, ico, per (s between hits), hit(n), tick(dt,t), done(), start() }
function doJob(j) { if (G.mini || build) return; if (jobs.length >= 4) { say(me, 'Ek ek karke! 😅', 1.5); return; } jobs.push(j); if (!job) nextJob(); }
function nextJob() {
  job = jobs.shift() || null; if (!job) return; const j = job;
  me.go(j.at[0], j.at[1], () => { if (job !== j) return; j.go = true; j.t = 0; j.beat = 0; hold(me, j.tool || null); me.a.play(j.clip || 'idle'); if (j.dur > 0.3) { ring.style.display = ''; ring.dataset.i = j.ico || '⏳'; } if (j.start) j.start(); });
}
function updateJob(dt) {
  const j = job; if (!j || !j.go) return;
  j.t += dt; if (j.look) me.face(j.look[0], j.look[1], dt, 12); me.a.play(j.clip || 'idle');
  ring.style.setProperty('--k', Math.round(clamp(j.t / j.dur, 0, 1) * 100) + '%'); { const [x, y] = project(_p.set(me.x, 2.5, me.z)); ring.style.left = x + 'px'; ring.style.top = y + 'px'; }
  if (j.per && j.hit && j.t > (j.beat + 1) * j.per - j.per * 0.2) { j.beat++; j.hit(j.beat); }
  if (j.tick) j.tick(dt, j.t);
  if (j.t >= j.dur) { ring.style.display = 'none'; hold(me, null); me.a.play('idle'); job = null; if (j.done) j.done(); nextJob(); }
}
function cancelJobs() { jobs.length = 0; if (job) { job = null; ring.style.display = 'none'; hold(me, null); } }
const front = (d = 1) => _q.set(me.x + Math.sin(me.ry) * d, 0.4, me.z + Math.cos(me.ry) * d);
const chips = (col, n, at) => puff(at || front(1).setY(0.5), n, col, { size: 0.28, speed: 3, life: 0.6, grav: 9 });
// results of the rules: messages, rewards, quests, level ups
const rewardText = rw => Object.entries(rw).map(([k, v]) => k === 'coins' ? `🪙${v}` : k === 'xp' ? `⭐${v} XP` : `${ITEMS[k].ico}${v}`).join(' · ');
function unlocksAt(n) { const u = [...Object.values(CROPS).filter(c => c.level === n).map(c => c.name), ...Object.values(ANIMALS).filter(a => a.level === n).map(a => a.name), ...Object.values(BUILDINGS).filter(b => b.level === n).map(b => b.name)]; return u.length ? 'New: ' + u.join(', ') : 'Your village grows!'; }
function after(r, okMsg, at) {
  if (!r) return r;
  if (!r.ok) { if (r.msg) { say(me, r.msg + ' 😕', 2.4); sfx('gateBad'); } return r; }
  if (okMsg) popText(okMsg, at || _p.set(me.x, 2.8, me.z), '#ffe066', 24, 1.1);
  for (const e of r.events) {
    if (e.t === 'quest') setTimeout(() => { banner('✅ ' + e.quest.title, 'Reward: ' + rewardText(e.quest.reward), 2.4); sfx('fanfare'); vib(60); confetti(me.x, me.z); rewardFly(e.quest.reward, me.x, me.z); const g = npcs.find(v => v.id === e.quest.giver); if (g) { g.react = 2; say(g, pick(['Shabash! 👏', 'Wah beta, wah!', 'Ekdum first class! 👌', 'Kamaal kar diya!'])); } }, 300);
    if (e.t === 'levelup') setTimeout(() => { banner('⭐ LEVEL ' + e.level + '!', unlocksAt(e.level), 2.6); sfx('gateGood'); confetti(me.x, me.z, 50); me.cheer = 1.6; }, 1800);
  }
  questCard(); hudRes(); saveSoon(); return r;
}
const saveSoon = () => { saveT = Math.min(saveT, 0.5); };
function confetti(x, z, n = 34) { puff(_p.set(x, 2.5, z), n, 0xffd23f, { cols: [0xff3a6a, 0xffd23f, 0x3ad8ff, 0x8ae04a, 0xff8a1a, 0xffffff], size: 0.32, speed: 7, life: 1.6, grav: 5 }); }

// ---------------- the village jobs ----------------
function chopWood() { const W = LAY.wood; doJob({ at: W.at, look: [W.x, W.z], clip: 'chop', tool: 'axe', dur: 2.2, per: 0.75, ico: '🪓', hit: () => { sfx('axe'); chips(0xd8b080, 8, _p.set(W.x + rnd(-1, 1), 1, W.z + 1.2)); E.shake = 0.06; }, done: () => { const r = after(L.gather(S, 'wood', 2), '+2 🪵 Wood'); if (r.ok) { sfx('wood'); rewardFly({ wood: 2 }, W.x, W.z + 1); } } }); }
function breakStone() { const W = LAY.quarry; doJob({ at: W.at, look: [W.x, W.z], clip: 'chop', tool: 'pick', dur: 2.2, per: 0.75, ico: '⛏️', hit: () => { sfx('pick'); chips(0xb0b0a8, 8, _p.set(W.at[0] + rnd(-1, 1), 0.8, W.at[1] - 1.5)); E.shake = 0.06; }, done: () => { const r = after(L.gather(S, 'stone', 2), '+2 🪨 Stone'); if (r.ok) { sfx('brick'); rewardFly({ stone: 2 }, W.at[0], W.at[1] - 1); } } }); }
function fillWater(where) { const w = where === 'well', at = w ? LAY.well.at : LAY.pond.ghat, look = w ? [LAY.well.x, LAY.well.z] : [LAY.pond.x, LAY.pond.z], n = w ? 5 : 3;
  doJob({ at, look, clip: 'water', tool: 'bucket', dur: 1.6, ico: '🪣', start: () => sfx('pour'), tick: () => { if (Math.random() < 0.3) puff(w ? _p.set(LAY.well.x + rnd(-0.4, 0.4), 1.1, LAY.well.z + rnd(-0.4, 0.4)) : front(1.2).setY(0.3), 2, 0xc8e8ff, { size: 0.3, speed: 1.5, life: 0.5, grav: 6 }); }, done: () => { const r = after(L.gather(S, 'water', n), `+${n} 💧 Water`); if (r.ok) { sfx('splash'); rewardFly({ water: n }, at[0], at[1]); } } }); }
function repairJob(what) {
  const R = REPAIRS[what]; if (S[what]) return; if (!L.canPay(S, R.cost)) { after(L.repair(S, what)); return; }
  const o = what === 'house' ? LAY.house : LAY.well, at = what === 'house' ? [LAY.house.door[0] + 2, LAY.house.door[1]] : LAY.well.at, big = what === 'house'; let sc = null;
  doJob({ at, look: [o.x, o.z], clip: 'hammer', tool: 'hammer', dur: 3.2, per: 0.5, ico: '🔨', start: () => { sc = lambertize(big ? M.scaffold(14, 9, 6.5) : M.scaffold(3.4, 3.4, 3.4)); sc.position.set(o.x, 0, o.z - (big ? 1 : 0)); scene.add(sc); say(me, 'Thak thak thak! 🔨', 1.5); },
    hit: () => { sfx('hammer'); puff(_p.set(o.x + rnd(-4, 4) * (big ? 1 : 0.3), rnd(1, 4), o.z + rnd(-3, 3) * (big ? 1 : 0.3)), 4, 0xe8d8b8, { size: 0.7, speed: 1.5, life: 0.8, grav: -0.5 }); },
    done: () => { if (sc) scene.remove(sc); const r = after(L.repair(S, what), `${R.name} repaired! 🎉`); if (r.ok) { syncWorld(); sfx('crowd', 0.2); confetti(o.x, o.z, 60); for (let i = 0; i < 5; i++) setTimeout(() => puff(_p.set(o.x + rnd(-5, 5), rnd(1, 4), o.z + rnd(-4, 4)), 10, 0xe8d8b8, { size: 1.2, speed: 2, life: 1, grav: -0.5 }), i * 120); me.cheer = 1.5; for (const v of npcs) if (Math.hypot(v.x - o.x, v.z - o.z) < 25) { v.react = 2; say(v, pick(['Wah! Kya baat hai! 👏', 'Ekdum naya ho gaya!', 'Shabash!'])); } } } });
}
function plotStand(i) { const [x, z] = LAY.plots[i]; return [x, z + LAY.plotSize / 2 + 0.6]; }
function plotJob(i, kind, crop) {
  const [x, z] = LAY.plots[i], at = plotStand(i), look = [x, z], top = new THREE.Vector3(x, 2.5, z), spot = () => _q.set(x + rnd(-3, 3), 0.4, z + rnd(-3, 3) * 0.3 + 2.5);
  if (kind === 'clear') doJob({ at, look, clip: 'reap', tool: 'sickle', dur: 2.4, per: 0.9, ico: '🌿', hit: () => { sfx('dig'); chips(0x6a9a2a, 10, spot()); }, done: () => { const r = after(L.clearPlot(S, i), 'Cleared! +1 🪵 +1 🪨', top); if (r.ok) { sfx('wood'); puff(top.clone().setY(0.5), 18, 0x7aa83a, { size: 0.45, speed: 3, life: 0.8, grav: 6 }); rewardFly({ wood: 1, stone: 1 }, x, z); } updatePlots(true); } });
  if (kind === 'plant') doJob({ at, look, clip: 'sow', tool: 'seeds', dur: 1.8, per: 0.8, ico: CROPS[crop].ico, hit: () => puff(spot().setY(1), 6, 0xe8d8a0, { size: 0.12, speed: 2.5, life: 0.6, grav: 9 }), done: () => { const r = after(L.plant(S, i, crop, now()), `${CROPS[crop].name} planted! Now 💧 water it`, top); if (r.ok) { sfx('dig'); puff(top.clone().setY(0.5), 14, 0x8a6040, { size: 0.5, speed: 2, life: 0.6, grav: 4 }); } updatePlots(true); } });
  if (kind === 'water') { if (L.count(S, 'water') < CROPS[S.plots[i].crop].water) { after(L.water(S, i, now())); return; } doJob({ at, look, clip: 'water', tool: 'can', dur: 2, ico: '💧', start: () => sfx('pour'), tick: () => { if (Math.random() < 0.8) puff(front(0.9).setY(0.7), 1, 0x8ad8ff, { size: 0.18, speed: 0.4, life: 0.5, grav: 9 }); }, done: () => { const r = after(L.water(S, i, now()), 'Watered 💧', top); if (r.ok) { sfx('splash'); for (let k = 0; k < 4; k++) puff(spot().setY(1.4), 6, 0x8ad8ff, { size: 0.3, speed: 1.5, life: 0.6, grav: 8 }); } updatePlots(true); } }); }
  if (kind === 'harvest') doJob({ at, look, clip: 'reap', tool: 'sickle', dur: 2.4, per: 0.9, ico: '🧺', hit: () => { sfx('dig'); chips(0xe8c050, 10, spot()); }, done: () => { const r = after(L.harvest(S, i, now()), null, top); if (r.ok) { popText(`+${r.got.n} ${ITEMS[r.got.item].ico} ${ITEMS[r.got.item].name}`, top, '#ffe066', 26, 1.3); sfx('coins'); puff(top.clone().setY(1), 22, 0xffe066, { star: true, add: true, speed: 4, life: 1 }); rewardFly({ [r.got.item]: r.got.n, fodder: 1 }, x, z); vib(30); me.cheer = 1; } updatePlots(true); } });
}
const falling = [];
function shakeMango() {
  const ripe = mangoT.userData.mangoes.filter(m => m.visible); if (!ripe.length) { say(me, 'Abhi kachche hain… come back soon 🥭', 2); return; }
  doJob({ at: LAY.mango.at, look: [LAY.mango.x, LAY.mango.z], clip: 'push', dur: 1.6, ico: '🥭', per: 0.4, hit: () => { sfx('wood'); puff(_p.set(LAY.mango.x + rnd(-2, 2), rnd(4, 6), LAY.mango.z + rnd(-2, 2)), 3, 0x4a9a2a, { size: 0.3, speed: 1.5, life: 1.2, grav: 3 }); },
    tick: (dt, t) => mangoT.rotation.set(Math.sin(t * 31) * 0.03, 0, Math.sin(t * 27) * 0.035),
    done: () => { mangoT.rotation.set(0, 0, 0); const n = Math.min(ripe.length, 2 + Math.floor(Math.random() * 2)); for (let i = 0; i < n; i++) { const m = ripe[i]; m.visible = false; const p = m.getWorldPosition(new THREE.Vector3()), f = lambertize(M.mango()); f.position.copy(p); scene.add(f); falling.push({ f, vy: 0, t: 0, d: i * 0.15 }); }
      sfx('plop'); setTimeout(() => { if (Math.random() < 0.5) { say(me, 'Aaah! Sar pe gira! 🤕', 1.8); me.a.setFace('wow', 1.2); } }, 500); setTimeout(() => { after(L.found(S, 'mango', { mango: n }, 4), `+${n} 🥭`); sfx('coins'); rewardFly({ mango: n }, LAY.mango.x, LAY.mango.z); }, 1000); } });
}
function updateMango(dt) {
  if ((G.mangoT = (G.mangoT || 0) - dt) <= 0) { G.mangoT = 14; const h = mangoT.userData.mangoes.find(m => !m.visible); if (h) h.visible = true; }
  for (const q of falling) { q.t += dt; if (q.t < q.d) continue; q.vy -= 22 * dt; q.f.position.y += q.vy * dt; if (q.f.position.y < 0.16) { q.f.position.y = 0.16; q.vy = -q.vy * 0.35; } if (q.t > 0.9 + q.d) { q.f.position.lerp(_p.set(me.x, 1.2, me.z), 1 - Math.exp(-10 * dt)); q.f.scale.multiplyScalar(0.94); } if (q.t > 1.4 + q.d) { scene.remove(q.f); q.done = 1; } }
  for (let i = falling.length - 1; i >= 0; i--) if (falling[i].done) falling.splice(i, 1);
}

// ---------------- what you can tap, and the bubble of actions ----------------
// a target: { k, x, z, h (bubble height), r (tap size in metres), title(), acts() → [{ ico, label, fn, dis, hint }] }
const targets = [];
function addTarget(t) { targets.push(t); return t; }
const costTxt = c => Object.entries(c).map(([k, v]) => `${k === 'coins' ? '🪙' : ITEMS[k].ico}${v}`).join(' ');
function setupTargets() {
  addTarget({ k: 'house', x: LAY.house.x, z: LAY.house.z + 1, h: 6, r: 6, title: () => S.house ? 'Your Home 🏠' : 'Ancestral House (broken)', acts: () => S.house ? [{ ico: '🏠', label: 'VISIT', hint: 'reach', fn: () => doJob({ at: LAY.house.door, look: [LAY.house.x, LAY.house.z], dur: 0.2, done: () => { after(L.event(S, 'reach', 'house')); houseInfo(); } }) }] : [{ ico: '👀', label: 'LOOK', hint: 'reach', fn: () => doJob({ at: LAY.house.door, look: [LAY.house.x, LAY.house.z], dur: 0.6, done: () => { after(L.event(S, 'reach', 'house')); say(me, 'Dada ji ka ghar… it needs love! 🥺', 2.6); } }) }, { ico: '🔨', label: 'REPAIR', hint: 'repair', fn: () => repairJob('house') }] });
  addTarget({ k: 'well', x: LAY.well.x, z: LAY.well.z, h: 3.2, r: 2.6, title: () => S.well ? 'Village Well' : `Broken Well · ${costTxt(REPAIRS.well.cost)}`, acts: () => S.well ? [{ ico: '🪣', label: 'WATER +5', hint: 'water', fn: () => fillWater('well') }] : [{ ico: '🔨', label: 'REPAIR', hint: 'repair', fn: () => repairJob('well') }] });
  addTarget({ k: 'pond', x: LAY.pond.ghat[0] + 1.5, z: LAY.pond.ghat[1], h: 1.5, r: 2.5, title: () => 'Pond Ghat', acts: () => [{ ico: '🪣', label: 'WATER +3', hint: 'water', fn: () => fillWater('pond') }] });
  addTarget({ k: 'wood', x: LAY.wood.x, z: LAY.wood.z, h: 2.4, r: 3, title: () => 'Wood Pile', acts: () => [{ ico: '🪓', label: 'CHOP', hint: 'wood', fn: chopWood }] });
  addTarget({ k: 'quarry', x: LAY.quarry.x, z: LAY.quarry.z + 1, h: 4, r: 4, title: () => 'Stone Quarry', acts: () => [{ ico: '⛏️', label: 'BREAK', hint: 'stone', fn: breakStone }] });
  addTarget({ k: 'stall', x: LAY.stall.x, z: LAY.stall.z, h: 3.4, r: 2.6, title: () => "Mohan's Stall", acts: () => [{ ico: '🛒', label: 'MARKET', hint: 'stall', fn: () => doJob({ at: LAY.stall.at, look: [LAY.stall.x, LAY.stall.z], dur: 0.1, done: () => openMarket() }) }] });
  addTarget({ k: 'pen', x: LAY.pen.x, z: LAY.pen.z, h: 3, r: 5, title: () => `Animal Pen (${S.animals.length}/${PEN_SIZE})`, acts: penActs });
  addTarget({ k: 'mango', x: LAY.mango.x, z: LAY.mango.z, h: 6.5, r: 3, title: () => 'Mango Tree', acts: () => [{ ico: '🥭', label: 'SHAKE', hint: 'mango', fn: shakeMango }] });
  addTarget({ k: 'jetty', x: LAY.jetty.x, z: LAY.jetty.z, h: 1.6, r: 2.5, title: () => 'Fishing Jetty', acts: () => [{ ico: '🎣', label: 'FISH', hint: 'fish', fn: () => doJob({ at: [LAY.jetty.x, LAY.jetty.z + 3.4], look: [LAY.jetty.x, LAY.jetty.z - 8], dur: 0.1, done: startFishing }) }] });
  addTarget({ k: 'cricket', x: LAY.cricket.x, z: LAY.cricket.z, h: 2, r: 5, title: () => 'Gully Cricket', acts: () => [{ ico: '🏏', label: 'BAT', hint: 'cricket', fn: () => doJob({ at: [LAY.cricket.bat[0], LAY.cricket.bat[1] + 1.5], look: LAY.cricket.bowl, dur: 0.1, done: startCricket }) }] });
  LAY.plots.forEach(([x, z], i) => addTarget({ k: 'plot' + i, plot: i, x, z, h: 1.8, r: 4.2, title: () => { const p = S.plots[i]; return p.st === 'weeds' ? 'Weedy Field' : p.st === 'empty' ? 'Empty Field: plant a crop' : `${CROPS[p.crop].ico} ${CROPS[p.crop].name} ${L.plotAction(p, now()) === 'growing' ? Math.floor(L.cropProgress(p, now()) * 100) + '%' : ''}`; }, acts: () => plotActs(i) }));
}
function plotActs(i) {
  const p = S.plots[i], a = L.plotAction(p, now()), lv = L.level(S);
  if (a === 'clear') return [{ ico: '🌿', label: 'CLEAR', hint: 'clear', fn: () => plotJob(i, 'clear') }];
  if (a === 'plant') return Object.entries(CROPS).map(([id, c]) => ({ ico: c.ico, label: lv < c.level ? `LV ${c.level}` : `🪙${c.seed}`, dis: lv < c.level || S.coins < c.seed, hint: 'plant_' + id, fn: () => plotJob(i, 'plant', id) }));
  if (a === 'water') return [{ ico: '💧', label: 'WATER', hint: 'water_plot', fn: () => plotJob(i, 'water') }];
  if (a === 'harvest') return [{ ico: '🧺', label: 'HARVEST', hint: 'harvest', fn: () => plotJob(i, 'harvest') }];
  return [{ ico: '⏳', label: `${Math.floor(L.cropProgress(p, now()) * 100)}%`, dis: true, fn: () => {} }];
}
function penActs() {
  const t = now(), hungry = S.animals.filter(a => L.animalState(a, t) === 'hungry'), ready = S.animals.filter(a => L.animalState(a, t) === 'ready'), out = [];
  if (hungry.length) out.push({ ico: '🌾', label: 'FEED', hint: 'feed', fn: () => penWork('feed') });
  if (ready.length) out.push({ ico: '🧺', label: 'COLLECT', hint: 'collect', fn: () => penWork('collect') });
  out.push({ ico: '🐄', label: 'BUY', hint: 'buy', fn: () => doJob({ at: LAY.pen.gate, look: [LAY.pen.x, LAY.pen.z], dur: 0.1, done: openPen }) });
  return out;
}
function penWork(kind) {
  const list = S.animals.filter(a => L.animalState(a, now()) === (kind === 'feed' ? 'hungry' : 'ready')); if (!list.length) return;
  doJob({ at: LAY.pen.gate, look: [LAY.pen.x, LAY.pen.z], clip: kind === 'feed' ? 'chop' : 'milk', tool: kind === 'feed' ? 'fork' : 'bucket', dur: Math.min(3, 1.2 + list.length * 0.35), per: 0.75, ico: kind === 'feed' ? '🌾' : '🥛', hit: () => { if (kind === 'feed') { sfx('dig'); chips(0xe8c060, 6); } },
    done: () => { let got = 0; for (const a of list) { const r = kind === 'feed' ? L.feed(S, a.uid, now()) : L.collect(S, a.uid, now()), h = herd.get(a.uid); if (r.ok) { got++; after(r); if (h) { if (kind === 'feed') { puff(_p.set(h.x, 0.6, h.z), 8, 0xd8b058, { size: 0.3, speed: 2, life: 0.7, grav: 6 }); h.a.play('eat'); h.eat = 3; } else { rewardFly({ [r.got.item]: r.got.n }, h.x, h.z); h.a.play('jump'); h.eat = 0.8; } } } else if (kind === 'feed') { after(r); break; } }
      if (got) sfx(kind === 'feed' ? 'moo' : 'coins'); if (S.animals.some(a => a.kind === 'chicken')) sfx('squawk', 0.3); } });
}
// moving targets (villagers, Moti, a naughty goat…) and your buildings, found on every tap
function dynTargets() {
  const out = [];
  for (const v of npcs) if (v.a.obj.visible) out.push({ k: 'npc_' + v.id, x: v.x, z: v.z, h: 2.6, r: 1.2, mov: v, title: () => `${v.N.ico} ${v.N.name}`, acts: () => npcActs(v) });
  for (const v of extras) if (v.talk) out.push({ k: 'x_' + v.name, x: v.x, z: v.z, h: v.a.info && v.a.info.kid ? 2 : 2.6, r: 1.1, mov: v, title: () => v.name, acts: () => [{ ico: '💬', label: 'TALK', fn: () => chat(v) }] });
  if (moti) out.push({ k: 'dog', x: moti.x, z: moti.z, h: 1.5, r: 1.1, mov: moti, title: () => '🐶 Moti', acts: () => [{ ico: '❤️', label: 'PET', hint: 'pet', fn: petDog }, { ico: '🦴', label: 'FETCH', fn: fetchStick }] });
  if (trea.on) out.push({ k: 'treasure', x: trea.x, z: trea.z, h: 1, r: 1.6, title: () => '✨ Something shiny!', acts: () => [{ ico: '⛏️', label: 'DIG', hint: 'dig', fn: digTreasure }] });
  if (G.ev && G.ev.target) out.push(G.ev.target());
  for (const b of S.buildings) { const B = BUILDINGS[b.id]; if (B.cat === 'Decor') continue; const r = L.rectOf(b.id, b.x, b.z, b.rot), at = [b.x, r.z1 + 1]; out.push({ k: 'b' + b.uid, x: b.x, z: b.z, h: 5, r: Math.max(r.x1 - r.x0, r.z1 - r.z0) / 2, title: () => `${B.ico} ${B.name}`, acts: () => b.id === 'kirana' ? [{ ico: '🛒', label: 'SHOP', fn: () => doJob({ at, look: [b.x, b.z], dur: 0.1, done: () => openMarket(true) }) }] : b.id === 'dairy' ? [{ ico: '🧀', label: 'PANEER', fn: () => doJob({ at, look: [b.x, b.z], dur: 0.1, done: openDairy }) }] : [{ ico: 'ℹ️', label: 'INFO', fn: () => info(b) }] }); }
  return out;
}
let sel = null;
const allTargets = () => [...targets, ...dynTargets()];
function pickTarget(sx, sy) {
  let best = null, bd = 1e9;
  for (const t of allTargets()) for (const yy of [0.3, t.h * 0.5]) {
    const [x, y, ok] = project(_p.set(t.x, yy, t.z)); if (!ok) continue;
    const px = Math.hypot(x - sx, y - sy), scale = innerHeight / (2 * Math.tan(cam.fov * PI / 360) * cam.position.distanceTo(_p)), lim = Math.max(30, t.r * scale * 0.85) + (t.mov ? 16 : 0), v = px / lim - (t.mov ? 0.35 : 0);
    if (px < lim && v < bd) { bd = v; best = t; }
  }
  return best;
}
function openBubble(t) {
  sel = t; const acts = t.acts(), B = $('bubble');
  B.innerHTML = `<div class="t">${t.title()}</div><div class="row2">${acts.map((a, i) => `<button data-i="${i}" data-h="${a.hint || ''}" class="${a.dis ? '' : 'go'}" ${a.dis ? 'disabled' : ''}>${a.ico}<small>${a.label}</small></button>`).join('')}</div><div class="tail"></div>`;
  B.querySelectorAll('button').forEach(b => b.onclick = e => { e.stopPropagation(); const a = acts[+b.dataset.i]; if (!a || a.dis) return; closeBubble(); sfx('pop'); a.fn(); });
  B.classList.remove('show'); void B.offsetWidth; B.classList.add('show'); sfx('pop'); placeBubble();
  if (t.mov && t.mov !== me) t.mov.lookAtMe = 2.5;
  { const [, y] = project(_p.set(t.mov ? t.mov.x : t.x, t.h, t.mov ? t.mov.z : t.z)); if (y < 300 || y > innerHeight - 160) showSpot(t.mov ? t.mov.x : t.x, (t.mov ? t.mov.z : t.z) - 1.5); }
}
function closeBubble() { sel = null; $('bubble').classList.remove('show'); }
function placeBubble() { if (!sel) return; const x0 = sel.mov ? sel.mov.x : sel.x, z0 = sel.mov ? sel.mov.z : sel.z; const [x, y, ok] = project(_p.set(x0, sel.h, z0)); const B = $('bubble'); B.style.left = clamp(x, 120, innerWidth - 120) + 'px'; B.style.top = clamp(y, 170, innerHeight - 30) + 'px'; if (!ok) closeBubble(); }

// ---------------- the camera: from above, drag to look around, pinch to zoom; it follows you when you walk ----------------
const camS = { x: 0, z: 18, dist: 17, yaw: 0.42, pitch: 0.74, follow: 0, tx: null, tz: null };
const camP = new THREE.Vector3(0, 40, 60), camL = new THREE.Vector3();
function camera(dt) {
  let tx, ty, tz, lx, ly, lz, k = 6;
  if (G.state === 'home') { const a = G.t * 0.05; lx = 0; ly = 0; lz = 0; tx = Math.sin(a) * 46; tz = Math.cos(a) * 46; ty = 30; k = 2; }
  else if (G.mini && G.mini.cam) { G.mini.cam(_p, _q); tx = _p.x; ty = _p.y; tz = _p.z; lx = _q.x; ly = _q.y; lz = _q.z; k = 4; }
  else {
    if (camS.tx !== null) { camS.x = damp(camS.x, camS.tx, 4, dt); camS.z = damp(camS.z, camS.tz, 4, dt); if (Math.hypot(camS.x - camS.tx, camS.z - camS.tz) < 0.3) camS.tx = camS.tz = null; }
    else if (camS.follow <= 0 && (me.moving || job)) { camS.x = damp(camS.x, me.x, 2.2, dt); camS.z = damp(camS.z, me.z - 1, 2.2, dt); }
    camS.follow -= dt; camS.x = clamp(camS.x, BOUND.x0, BOUND.x1); camS.z = clamp(camS.z, BOUND.z0, BOUND.z1);
    const d = build ? Math.max(camS.dist, 34) : camS.dist, cp = Math.cos(camS.pitch), sp = Math.sin(camS.pitch);
    lx = camS.x; ly = 0.5; lz = camS.z; tx = lx + Math.sin(camS.yaw) * cp * d; ty = sp * d; tz = lz + Math.cos(camS.yaw) * cp * d; k = 12;
  }
  camP.lerp(_p.set(tx, ty, tz), 1 - Math.exp(-k * dt)); camL.lerp(_q.set(lx, ly, lz), 1 - Math.exp(-k * dt));
  if (window.__cam) window.__cam(camP, camL);
  cam.position.copy(camP); cam.lookAt(camL); sky.position.copy(cam.position); updateFades(dt);
  sun.position.set(camL.x - 22, 40, camL.z + 18); sun.target.position.set(camL.x, 0, camL.z); sun.target.updateMatrixWorld();
}
function showSpot(x, z) { camS.tx = clamp(x, BOUND.x0, BOUND.x1); camS.tz = clamp(z + 1, BOUND.z0, BOUND.z1); camS.follow = 3; }
// touch: one finger drags the view (or taps), two fingers pinch to zoom
{
  const gl = $('gl'), pts = new Map(); let drag = null, pinch = null;
  gl.addEventListener('pointerdown', e => { Audio.resume(); try { gl.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false }; else if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: camS.dist }; drag = null; } });
  gl.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; camS.dist = clamp(pinch.dist * pinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), 11, 45); return; }
    if (!drag || G.mini) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 10) drag.moved = true;
    if (drag.moved) { const k = 2 * Math.tan(cam.fov * PI / 360) * camS.dist / innerHeight, c = Math.cos(camS.yaw), s = Math.sin(camS.yaw), sp = Math.sin(camS.pitch); camS.x -= (c * dx + s * dy / sp) * k; camS.z -= (-s * dx + c * dy / sp) * k; camS.tx = camS.tz = null; camS.follow = 4; }
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const up = e => { const wasPinch = !!pinch; pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (drag && !drag.moved && !wasPinch && performance.now() - drag.t < 700) tap(e.clientX, e.clientY); if (pts.size === 0) drag = null; };
  gl.addEventListener('pointerup', up); gl.addEventListener('pointercancel', e => { pts.delete(e.pointerId); drag = null; pinch = null; });
  gl.addEventListener('wheel', e => { camS.dist = clamp(camS.dist + e.deltaY * 0.02, 11, 45); }, { passive: true });
}
const _ray = new THREE.Raycaster(), _ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function groundAt(cx, cy) { _ray.setFromCamera(new THREE.Vector2(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1), cam); return _ray.ray.intersectPlane(_ground, new THREE.Vector3()); }
const tapMark = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.62, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false })); tapMark.rotation.x = -PI / 2; tapMark.visible = false; tapMark.userData.t = 0; scene.add(tapMark);
function tap(cx, cy) {
  if (G.state !== 'play' || modalOpen()) return;
  if (G.mini) { G.mini.tap(); return; }
  if (build) { const h = groundAt(cx, cy); if (h) { build.fx = h.x; build.fz = h.z; placeGhost(); } return; }
  const t = pickTarget(cx, cy);
  if (t) { if (sel && sel.k === t.k) { closeBubble(); return; } openBubble(t); return; }
  closeBubble(); const h = groundAt(cx, cy); if (!h || Math.abs(h.x) > 50 || h.z < -45 || h.z > 40) return;
  cancelJobs(); if (G.ev && G.ev.chasing) G.ev.chasing = false;
  me.go(h.x, h.z); tapMark.position.set(h.x, 0.08, h.z); tapMark.visible = true; tapMark.userData.t = 0.8;
}

// ---------------- Moti the dog ----------------
const trea = { on: false, x: 0, z: 0, t: 40, life: 0, mound: null };
let stick = null;
function petDog() { doJob({ at: [moti.x + Math.sin(moti.ry) * 1.1, moti.z + Math.cos(moti.ry) * 1.1], look: [moti.x, moti.z], clip: 'pet', dur: 1.6, ico: '❤️', start: () => { moti.hold = 1.8; moti.stop(); moti.a.play('beg'); sfx('woof'); me.a.setFace('bliss', 1.6); }, per: 0.4, hit: () => popText('❤️', _p.set(moti.x + rnd(-0.3, 0.3), 1.3, moti.z), '#ff6a8a', 26, 0.9), done: () => { after(L.event(S, 'pet'), 'Moti loves you! 🐶'); moti.a.play('jump'); moti.hold = 1; vib(20); } }); }
function fetchStick() {
  doJob({ at: [me.x, me.z], look: [me.x + Math.sin(me.ry) * 5, me.z + Math.cos(me.ry) * 5], clip: 'bowl', tool: 'stick', dur: 0.6, ico: '🦴', done: () => {
    let tx = me.x + Math.sin(me.ry) * 10, tz = me.z + Math.cos(me.ry) * 10; for (let i = 0; i < 12 && !walkable(tx, tz); i++) { tx = me.x + rnd(-10, 10); tz = me.z + rnd(-10, 10); }
    if (!stick) { stick = lambertize(C.tool('stick')); scene.add(stick); } stick.visible = true; stick.userData = { t: 0, fx: me.x, fz: me.z, tx, tz }; stick.rotation.set(0, 0, PI / 2);
    say(moti, 'Woof woof! 🐕', 1.2); sfx('woof'); moti.fetch = 1;
  } });
}
function updateStick(dt) {
  if (!stick || !stick.visible) return; const U = stick.userData; U.t += dt;
  if (U.t < 0.8) { const k = U.t / 0.8; stick.position.set(U.fx + (U.tx - U.fx) * k, 1.4 + Math.sin(k * PI) * 3, U.fz + (U.tz - U.fz) * k); stick.rotation.y += dt * 12; return; }
  const carry = () => stick.position.set(moti.x + Math.sin(moti.ry) * 0.42, 0.5, moti.z + Math.cos(moti.ry) * 0.42);
  if (moti.fetch === 1) { stick.position.set(U.tx, 0.05, U.tz); moti.go(U.tx, U.tz, () => { moti.fetch = 2; sfx('woof'); }); moti.fetch = 1.5; }
  else if (moti.fetch === 2) { carry(); moti.go(me.x + 1, me.z + 1, () => { moti.fetch = 0; stick.visible = false; moti.a.play('jump'); moti.hold = 1.2; say(moti, '🦴❤️', 1.5, 1); after(L.found(S, 'fetch', { coins: 5 }, 3), '+🪙5 Good boy!'); rewardFly({ coins: 5 }, moti.x, moti.z); }); moti.fetch = 3; }
  else if (moti.fetch === 3) carry();
}
function updateMoti(dt) {
  const d = moti; d.hold = Math.max(0, (d.hold || 0) - dt);
  if (!d.fetch && d.hold <= 0) {
    let tx, tz, near = 2.5;
    if (trea.on) { tx = trea.x + 0.9; tz = trea.z + 0.5; near = 0.4; if ((d.barkT = (d.barkT || 0) - dt) <= 0 && Math.hypot(d.x - trea.x, d.z - trea.z) < 2) { d.barkT = 2.4; sfx('bark'); say(d, 'Bhow! Bhow! ✨', 1.2); d.a.play('dig'); d.hold = 1.2; } }
    else { tx = me.x - Math.sin(me.ry) * 1.6 + Math.cos(me.ry) * 1.2; tz = me.z - Math.cos(me.ry) * 1.6 - Math.sin(me.ry) * 1.2; }
    const far = Math.hypot(tx - d.x, tz - d.z);
    if (far > near + (d.moving ? 0 : 1.6) && (d.reT = (d.reT || 0) - dt) <= 0) { d.go(tx, tz); d.reT = 0.5; }
    if (!d.path.length && !d.moving) { d.face(me.x, me.z, dt, 3); if ((d.idleT = (d.idleT || rnd(3, 6)) - dt) <= 0) { d.idleT = rnd(4, 8); d.a.play(pick(['sit', 'idle', 'idle', 'beg'])); d.hold = 2; } }
  }
  d.speed = Math.hypot(me.x - d.x, me.z - d.z) > 6 ? Math.max(9, me.speed + 1) : 6.5; d.update(dt);
  if (d.moving) d.a.play(d.speed > 7 ? 'run' : 'walk'); else if (['run', 'walk'].includes(d.a.clip)) d.a.play('idle');
  d.a.update(dt);
  // treasure: Moti sniffs out a sparkle now and then (after you meet him)
  if (S.done.includes('f1') && G.state === 'play' && !G.mini) {
    if (!trea.on && (trea.t -= dt) <= 0) { for (let i = 0; i < 30; i++) { const a = rnd(0, PI * 2), r = rnd(7, 15), x = me.x + Math.cos(a) * r, z = me.z + Math.sin(a) * r; if (walkable(x, z) && !BLOCKED.some(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1)) { Object.assign(trea, { on: true, x, z, life: 70 }); trea.mound.position.set(x, 0, z); trea.mound.visible = true; sfx('bark'); break; } } const Qc = L.quest(S); trea.t = Qc && Qc.id === 'f5' ? rnd(5, 9) : rnd(50, 90); }
    if (trea.on) { if (Math.random() < dt * 5) puff(_p.set(trea.x + rnd(-0.5, 0.5), 0.4, trea.z + rnd(-0.5, 0.5)), 1, 0xffe066, { star: true, add: true, size: 0.45, speed: 1, life: 0.8, grav: -1.5 }); if ((trea.life -= dt) <= 0) { trea.on = false; trea.mound.visible = false; } }
  }
}
let chest = null;
function digTreasure() {
  const at = [trea.x, trea.z];
  doJob({ at: [at[0], at[1] + 1.1], look: at, clip: 'dig', tool: 'pick', dur: 2, per: 0.6, ico: '💰', hit: () => { sfx('dig'); chips(0x8a6a42, 8, _p.set(at[0], 0.3, at[1])); }, done: () => {
    if (!trea.on) return; trea.on = false; trea.mound.visible = false; const prize = pick([{ coins: 25 }, { coins: 40 }, { coins: 60 }, { wood: 4 }, { stone: 4 }, { coins: 100 }]);
    after(L.found(S, 'treasure', prize, 12), '💰 Treasure! ' + rewardText(prize), _p.set(at[0], 2.5, at[1])); rewardFly(prize, at[0], at[1]);
    sfx('coins'); sfx('fanfare', 0.2); vib(50); confetti(at[0], at[1]); me.cheer = 1.6; moti.a.play('jump'); moti.hold = 1.5;
    chest.position.set(at[0], -0.6, at[1]); chest.rotation.y = me.ry + PI; chest.visible = true; chest.userData.t = 0; trea.t = rnd(40, 80);
  } });
}
function makeChest() { const g = new THREE.Group(), wd = new THREE.MeshLambertMaterial({ color: 0x8a4a1a }), gd = new THREE.MeshLambertMaterial({ color: 0xffc21a, emissive: 0x5a3a00 }); const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.6), wd); b.position.y = 0.25; g.add(b); const band = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.1, 0.64), gd); band.position.y = 0.3; g.add(band); const lid = new THREE.Group(); lid.position.set(0, 0.5, -0.3); const lm = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 10, 1, false, 0, PI), wd); lm.rotation.z = PI / 2; lm.position.z = 0.3; lid.add(lm); g.add(lid); const gold = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 6), gd); gold.position.y = 0.45; gold.scale.set(1.4, 0.5, 0.9); g.add(gold); g.userData = { lid, t: 9 }; g.visible = false; scene.add(g); return g; }
function updateChest(dt) { if (!chest || !chest.visible) return; const U = chest.userData; U.t += dt; chest.position.y = Math.min(0, -0.6 + U.t * 2); U.lid.rotation.x = -Math.min(1.9, Math.max(0, U.t - 0.4) * 4); if (U.t > 3) { chest.scale.setScalar(Math.max(0.01, 1 - (U.t - 3) * 2)); if (U.t > 3.5) { chest.visible = false; chest.scale.setScalar(1); } } }

// ---------------- the villagers: daily life, funny lines, quests and orders ----------------
const LINES = {
  sarpanch: ['Chai peeyoge, beta? ☕', 'In my time we walked 10 km to school! Uphill! Both ways! 😤', 'A good village is one big family 🙏', 'Meri moonchh dekhi? 40 saal ki mehnat! 😎'],
  ramu: ['Paani do, fasal lo! 💧', 'My back hurts, but my heart is happy 🌾', 'That goat ate my chappal last week! 😤', 'Mustard fields look like gold in winter ✨'],
  shanti: ['My Gauri gives the sweetest milk! 🐄', 'Feed your animals with love 💛', 'These chickens never listen to me! 🐔', 'Come, have some lassi! 🥛'],
  mohan: ['Taaza sabzi! Taaza taaza! 🥕', 'Best prices in the district, guaranteed* 😉', 'Bhai, mangoes are SO in demand! 🥭', 'Bandar ne phir kela chura liya! 🐒'],
  masterji: ['Two plus two is… four! Very good! 📚', 'Education is the light of the village 🪔', 'Who broke my chalk?! 😠', 'India has six lakh villages! 🇮🇳'],
};
const SPOTS = {
  sarpanch: [{ at: [-8.5, 3.6], look: [-8.5, 9], clip: 'sleep', dur: [10, 18], zzz: 1 }, { at: [-6, 4.5], look: [-3, 8], clip: 'talk', dur: [5, 8] }, { at: [-2.5, 9], look: [2, 12], clip: 'idle', dur: [4, 7] }],
  ramu: [{ at: [-24, -8.2], look: [-24, -12], clip: 'reap', tool: 'sickle', dur: [6, 9] }, { at: [-33, -8.2], look: [-33, -12], clip: 'sow', tool: 'seeds', dur: [5, 8] }, { at: [-38, 10], look: [-36, 14], clip: 'idle', dur: [4, 6] }, { at: [-13, -8.2], look: [-13, -12], clip: 'water', tool: 'can', dur: [5, 7] }],
  shanti: [{ at: [37.2, 12.6], look: [37, 14.5], clip: 'milk', tool: 'bucket', dur: [6, 9] }, { at: [16, 5.4], look: [16, 10], clip: 'idle', dur: [4, 6] }, { at: [41, 11.6], look: [39, 14.5], clip: 'talk', dur: [4, 6] }],
  mohan: [{ at: [5, 0.6], look: [5, 6], clip: 'talk', dur: [6, 10], shout: 1 }, { at: [7.2, 0.8], look: [10, 6], clip: 'wave', dur: [3, 5] }, { at: [3, 0.7], look: [0, 4], clip: 'idle', dur: [4, 6] }],
  masterji: [{ at: [-4.5, 1.2], look: [-4.5, 6], clip: 'talk', dur: [8, 12], tool: 'stick' }, { at: [-9, -26.2], look: [-9, -20], clip: 'idle', dur: [4, 7], tool: 'stick' }, { at: [-1, -14], look: [0, -10], clip: 'idle', dur: [4, 6], tool: 'stick' }],
};
function makeVillagers() {
  for (const [id, N] of Object.entries(NPCS)) { const sp = SPOTS[id][0], v = new Mover(C.villager(C.CAST[id]), sp.at[0], sp.at[1], 2.6); v.id = id; v.N = N; v.spot = sp; v.t = rnd(1, 5); v.run = false; v.a.play('idle'); hold(v, sp.tool || null); npcs.push(v); }
  // more village life: Kamla with her pot, Dadi on the charpai, the kids at the cricket ground, Shanti's cows
  const kam = new Mover(C.villager(C.CAST.kamla), -4.5, 15.5, 2.4); kam.name = '👩 Kamla Bua'; kam.talk = 1; kam.kind = 'kamla'; kam.lines = ['Paani bharna hai… phir se! 😅', 'Khaana khaya, beta? 🍛', 'This village is getting so pretty! 🌸']; extras.push(kam);
  const dadi = new Mover(C.villager(C.CAST.dadi), -37, 11.6, 1.5); dadi.ry = 0.3; dadi.name = '👵 Dadi Maa'; dadi.talk = 1; dadi.kind = 'dadi'; dadi.lines = ['Aao beta, laddoo khao! 🍬', 'Your grandfather was a naughty boy 😂', 'Hehehe! 😂', 'Sab theek hai? 💛']; extras.push(dadi);
  const c = LAY.cricket, kids = [['pappu', c.bat[0] - 0.2, c.z, 'bat'], ['golu', c.bowl[0], c.z, 'bowl'], ['munni', c.x + 1, c.z + 4.2, 'field'], ['chotu', c.bat[0] - 2.4, c.z, 'keep']];
  for (const [k, x, z, role] of kids) { const m = new Mover(C.villager(C.CAST[k]), x, z, 4); m.name = { pappu: '👦 Pappu', golu: '👦 Golu', munni: '👧 Munni', chotu: '👦 Chotu' }[k]; m.kid = role; m.talk = 1; m.home = [x, z]; m.lines = ['Bhaiya, ek over khelo na! 🏏', 'I am the next Virat Kohli! 😎', 'Golu always gets out first! 😂', 'Moti ne ball le li! 🐕']; if (role === 'bat') hold(m, 'bat'); extras.push(m); }
  for (let i = 0; i < 2; i++) { const cw = new Mover(C.cow(i === 1), 37 + i * 4.5, 14.8, 1.2); cw.ry = rnd(-1, 1); cw.cow = 1; extras.push(cw); colliders.push({ x: cw.x, z: cw.z, r: 0.9 }); }
}
function npcActs(v) {
  const Qc = L.quest(S), order = S.orders.find(o => o.npc === v.id), out = [], near = () => [v.x + Math.sin(v.ry) * 1.6, v.z + Math.cos(v.ry) * 1.6];
  out.push({ ico: '💬', label: 'TALK', hint: 'talk', fn: () => doJob({ at: near(), look: [v.x, v.z], dur: 0.1, done: () => talk(v) }) });
  if (order) out.push({ ico: ITEMS[order.item].ico, label: `GIVE ${order.n}`, hint: 'give', dis: L.count(S, order.item) < order.n, fn: () => doJob({ at: near(), look: [v.x, v.z], dur: 0.1, done: () => giveOrder(v, order) }) });
  if (v.spot && v.spot.zzz && v.a.clip === 'sleep') out.push({ ico: '📢', label: 'WAKE UP', fn: () => doJob({ at: [v.x + 1.4, v.z + 1.4], look: [v.x, v.z], clip: 'wave', dur: 0.8, done: () => { v.a.setFace('wow', 1.4); v.react = 0; v.wake = 1.2; v.spot = SPOTS[v.id][1]; v.t = 5; say(v, 'Haan?! Kaun?! Main jaag raha tha! 😳', 2.6); sfx('gateBad'); setTimeout(() => { v.laugh = 2; v.a.setFace('laugh', 2); say(me, 'Hahaha! 😂', 1.5); me.laughT = 1.5; me.a.setFace('laugh', 1.5); }, 1300); after(L.found(S, 'wake', { coins: 5 }, 2)); } }) });
  return out;
}
const talkSeen = {};
function updateVillagers(dt) {
  for (const v of npcs) {
    v.t -= dt; const near = Math.hypot(v.x - me.x, v.z - me.z) < 40;
    if (v.talking) { v.face(me.x, me.z, dt, 8); v.a.play('talk'); }
    else if (v.wake > 0) { v.wake -= dt; v.a.play('wow'); }
    else if (v.laugh > 0) { v.laugh -= dt; v.a.play('laugh'); }
    else if (v.react > 0) { v.react -= dt; v.a.play('cheer'); v.face(me.x, me.z, dt, 6); }
    else if (v.blocked > 0) { v.blocked -= dt; v.a.play('angry'); v.a.setFace('angry', 0.2); }
    else if (v.path.length) v.a.play('walk');
    else if (v.t <= 0) { const sp = pick(SPOTS[v.id]); v.spot = sp; hold(v, null); v.t = 99; v.go(sp.at[0], sp.at[1], () => { v.t = rnd(...sp.dur); hold(v, sp.tool || null); }, false); }
    else { const sp = v.spot; if (sp) { if (v.lookAtMe > 0) { v.lookAtMe -= dt; v.face(me.x, me.z, dt, 8); v.a.play(sp.clip === 'sleep' ? 'sleep' : 'wave'); } else { v.face(sp.look[0], sp.look[1], dt, 5); v.a.play(sp.clip); } if (sp.clip === 'sleep') v.a.setFace('sleep', 0.3); if (sp.zzz && Math.random() < dt * 0.5) say(v, 'Zzz… 💤', 1.4, 1); if (sp.shout && Math.random() < dt * 0.12) say(v, pick(['Taaza sabzi! 🥕', 'Aam le lo, aam! 🥭', 'Sasta, sundar, tikau! 😄'])); } }
    if (!v.talking && Math.random() < dt * 0.02 && near && !says.some(s => s.m === v) && !(v.spot && v.spot.zzz)) say(v, pick(LINES[v.id]), 3);
    v.update(dt); if (near) v.a.update(dt);
    // their marker: ❗ a mission for you, 📦 an order
    const Qc = L.quest(S), m = Qc && Qc.giver === v.id && !talkSeen[Qc.id] && Qc.target !== null ? '❗' : S.orders.some(o => o.npc === v.id) ? '📦' : '';
    if (m && !says.some(s => s.m === v) && Math.random() < dt * 0.7) say(v, m, 1.6, 1);
  }
  for (const v of extras) {
    if (v.cow) { v.a.play(Math.sin(G.t * 0.3 + v.x) > 0.3 ? 'eat' : 'idle'); if (Math.random() < dt * 0.015) { sfx('moo'); v.a.play('moo'); } v.update(dt); v.a.update(dt); continue; }
    const near = Math.hypot(v.x - me.x, v.z - me.z) < 40;
    if (v.chat > 0) { v.chat -= dt; v.face(me.x, me.z, dt, 8); v.a.play('talk'); }
    else if (v.kind === 'kamla') { if (!v.path.length && (v.t = (v.t || 3) - dt) <= 0) { const stops = [[-4.5, 15.5], [-38, 9.5], [11, -7.5], [-2.5, 23], [16, 4.6]]; v.i = ((v.i || 0) + 1) % stops.length; v.go(...stops[v.i], null, false); v.t = rnd(3, 6); } hold(v, 'pot'); v.a.play(v.path.length ? 'carry' : 'idle'); }
    else if (v.kind === 'dadi') { v.ry = 0.3; const l = Math.sin(G.t * 0.25) > 0.75; v.a.play(l ? 'laugh' : 'sit'); if (l) v.a.setFace('laugh', 0.3); }
    else if (v.kid) kidLife(v, dt);
    if (near && Math.random() < dt * 0.015 && v.lines && !says.some(s => s.m === v)) say(v, pick(v.lines), 2.6);
    v.update(dt); if (near) v.a.update(dt);
  }
}
// the kids play cricket on their own (and cheer, and run about)
function kidLife(v, dt) {
  if (G.mini && G.mini.cricket) return;
  const c = LAY.cricket;
  if (v.kid === 'bowl') { v.ry = -PI / 2; v.a.play(Math.floor(G.t / 1.6) % 2 ? 'bowl' : 'idle'); }
  else if (v.kid === 'bat') { v.ry = PI / 2; v.a.swing = Math.max(0, Math.sin((G.t % 1.6) / 1.6 * PI * 2 - 1.2)); v.a.play('bat'); }
  else if (v.kid === 'keep') { v.ry = PI / 2; v.a.play('pet'); }
  else { if (!v.path.length && (v.t = (v.t || 2) - dt) <= 0) { v.t = rnd(2, 4); v.go(c.x + rnd(-6, 6), c.z + rnd(-4, 4), () => { v.a.play(pick(['cheer', 'idle', 'wave'])); }, true); } if (v.path.length) v.a.play('run'); }
  if (Math.random() < dt * 0.03 && Math.hypot(me.x - c.x, me.z - c.z) < 22) sfx('kids');
}
function chat(v) { doJob({ at: [v.x + Math.sin(v.ry) * 1.5, v.z + Math.cos(v.ry) * 1.5], look: [v.x, v.z], dur: 0.2, done: () => { v.chat = 2.6; say(v, pick(v.lines), 2.6); sfx('talk', 0, { w: pick(['arre', 'haan ji', 'beta']), f0: v.kid ? 300 : 230, fk: 1.1 }); } }); }
function talk(v) {
  v.talking = true; const Qc = L.quest(S), mine = Qc && Qc.giver === v.id, order = S.orders.find(o => o.npc === v.id);
  sfx('talk', 0, { w: pick(['namaste', 'haan ji', 'arre', 'beta']), f0: { sarpanch: 115, ramu: 135, shanti: 255, mohan: 160, masterji: 145 }[v.id], fk: v.id === 'shanti' ? 1.12 : 0.95 });
  let body = '';
  if (mine) { talkSeen[Qc.id] = 1; body = `<p>${Qc.text}</p><p class="tip">👉 ${Qc.hint}</p>`; }
  else if (order) { const n = L.count(S, order.item); body = `<p>${order.text}</p><div class="card"><div class="ico">${ITEMS[order.item].ico}</div><div class="txt"><b>${order.n} × ${ITEMS[order.item].name}</b><span class="cost">You have ${n} · Reward 🪙${order.reward}</span></div><button class="btn small green" id="giveB" ${n < order.n ? 'disabled' : ''}>GIVE</button></div>`; }
  else body = `<p>${pick(LINES[v.id])}</p>`;
  openModal(`<div class="talk"><div class="face">${v.N.ico}</div><div><b>${v.N.name}</b> <span class="tip">${v.N.role}</span>${body}</div></div><div class="row"><button class="btn" id="cB">OK</button></div>`);
  const end = () => { closeModal(); v.talking = false; questCard(); };
  if ($('giveB')) $('giveB').onclick = () => { end(); giveOrder(v, order); };
  $('cB').onclick = () => { sfx('pop'); end(); };
}
function giveOrder(v, order) { const r = after(L.fulfil(S, order.uid, now())); if (r.ok) { sfx('coins'); sfx('talk', 0.2, { w: 'dhanyavaad', f0: 200, fk: 1 }); say(v, pick(['Dhanyavaad beta! 🙏', 'Bahut badhiya! 😄', 'Jeete raho! 🙌']), 2.4); v.react = 2; rewardFly({ coins: r.reward }, v.x, v.z); } }

// ---------------- animals in your pen ----------------
function syncAnimals() {
  const keep = new Set();
  S.animals.forEach((a, i) => { keep.add(a.uid); if (herd.has(a.uid)) return; const cr = a.kind === 'chicken' ? C.chicken(pick([0xf4f0e8, 0xc8783a, 0x8a5a3a])) : C.cow(a.kind === 'buffalo'); const { x, z } = LAY.pen; const h = new Mover(cr, x + (i % 3 - 1) * 3.5, z + (Math.floor(i / 3) - 0.5) * 3, a.kind === 'chicken' ? 1.6 : 0.9); h.ad = a; h.t = rnd(1, 4); herd.set(a.uid, h); });
  for (const [uid, h] of herd) if (!keep.has(uid)) { scene.remove(h.a.obj); herd.delete(uid); }
}
function updateAnimals(dt) {
  const t = now(), { x, z, w, d } = LAY.pen;
  for (const h of herd.values()) {
    const a = S.animals.find(q => q.uid === h.ad.uid); if (!a) continue; h.ad = a;
    h.eat = Math.max(0, (h.eat || 0) - dt); h.t -= dt;
    if (h.t <= 0 && h.eat <= 0) { h.t = rnd(3, 7); h.path = [[x + rnd(-w / 2 + 1.2, w / 2 - 1.2), z + rnd(-d / 2 + 1, d / 2 - 1)]]; }
    if (h.path.length) { const [tx, tz] = h.path[0], dx = tx - h.x, dz = tz - h.z, dd = Math.hypot(dx, dz); if (dd < 0.2) h.path = []; else { h.x += dx / dd * h.speed * dt; h.z += dz / dd * h.speed * dt; h.ry = dampA(h.ry, Math.atan2(dx, dz), 5, dt); } }
    h.moving = h.path.length > 0; h.a.obj.position.set(h.x, 0, h.z); h.a.obj.rotation.y = h.ry;
    const st = L.animalState(a, t);
    if (h.eat <= 0) h.a.play(h.moving ? 'walk' : st === 'hungry' ? (Math.sin(G.t + a.uid) > 0.6 ? (a.kind === 'chicken' ? 'flap' : 'moo') : 'idle') : 'eat');
    h.a.update(dt);
    const ic = st === 'hungry' ? '🌾' : st === 'ready' ? ITEMS[ANIMALS[a.kind].product].ico : '';
    if (ic && Math.random() < dt * 0.3 && !says.some(s => s.m === h)) say(h, ic, 1.6, 1);
  }
}

// ---------------- funny village events ----------------
// every minute or so something happens: a goat raids your field, a monkey steals Mohan's bananas, a cow sits on the
// road and will not move, a wedding baraat dances through, a chicken escapes. Tap to deal with it, get a reward.
const EVENTS = ['goat', 'monkey', 'cow', 'baraat', 'chicken'];
function startEvent(kind) {
  if (kind === 'goat') {
    const g = new Mover(C.goat(), -45, rnd(-20, -6), 3.2); const plot = LAY.plots[Math.floor(Math.random() * 6)];
    const E2 = G.ev = { kind, g, phase: 'in', t: 0, target: () => ({ k: 'ev', x: g.x, z: g.z, h: 1.5, r: 1.2, mov: g, title: () => '🐐 Naughty Goat!', acts: () => [{ ico: '👋', label: 'SHOO!', hint: 'event', fn: () => chase(E2) }] }) };
    g.go(plot[0] + rnd(-2, 2), plot[1] + rnd(-2, 2), () => { E2.phase = 'eat'; g.a.play('eat'); }); g.a.play('run'); say(g, 'Meeeh! 🌾😋', 2); setTimeout(() => { const r = npcs.find(v => v.id === 'ramu'); if (r) { say(r, 'Arre! Bakri meri fasal kha rahi hai! 😱', 3); r.blocked = 3; } }, 1500); music('chaos');
  }
  if (kind === 'monkey') {
    const m = new Mover(C.monkey(), LAY.stall.x, LAY.stall.z + 0.2, 5.5); m.y = 1.1;
    const E2 = G.ev = { kind, g: m, phase: 'grab', t: 0, target: () => ({ k: 'ev', x: m.x, z: m.z, h: 1.6, r: 1.2, mov: m, title: () => '🐒 Banana Thief!', acts: () => [{ ico: '🏃', label: 'CATCH!', hint: 'event', fn: () => chase(E2) }] }) };
    m.a.play('jump'); const mo = npcs.find(v => v.id === 'mohan'); if (mo) { say(mo, 'Bandar! Mera kela! 🍌😡', 3); mo.blocked = 3; }
    const ban = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.05, 6, 10, PI), new THREE.MeshLambertMaterial({ color: 0xffd23f })); ban.position.set(0, 0.62, 0.22); m.a.obj.add(ban);
    setTimeout(() => { m.y = 0; m.go(LAY.banyan.x - 3, LAY.banyan.z - 3.5, () => { m.a.play('jump'); E2.phase = 'tease'; }); }, 900); music('chaos');
  }
  if (kind === 'cow') {
    const c = new Mover(C.cow(false), 0, 31, 1.4); const E2 = G.ev = { kind, g: c, phase: 'in', t: 0, target: () => ({ k: 'ev', x: c.x, z: c.z, h: 2.3, r: 1.6, mov: c, title: () => '🐄 A cow is blocking the road!', acts: () => [{ ico: '💪', label: 'PUSH', hint: 'event', fn: () => pushCow(E2) }, { ico: '🌾', label: 'FODDER', dis: L.count(S, 'fodder') < 1, fn: () => feedCow(E2) }] }) };
    c.go(0, 11, () => { E2.phase = 'sit'; c.a.play('sit'); say(c, 'Mooo… 😌', 2); }, true);
    setTimeout(() => { const k = extras.find(v => v.kind === 'kamla'); if (k) say(k, 'Arre, Gauri ne phir sadak rok di! 🐄🙄', 3); }, 5000);
  }
  if (kind === 'baraat') {
    const crowd = [['groom', 0], ['dhol', -1.4], ['kamla', 1.4], ['pappu', -1.1], ['munni', 1.1]].map(([k, dx], i) => { const m = new Mover(C.villager(C.CAST[k]), dx, 35 + i * 1.6, 1.3); if (k === 'dhol') hold(m, 'pot'); m.a.play('dance'); return m; });
    const E2 = G.ev = { kind, crowd, g: crowd[0], phase: 'walk', t: 0, target: () => ({ k: 'ev', x: crowd[0].x, z: crowd[0].z, h: 2.8, r: 3, mov: crowd[0], title: () => '🎉 Wedding Baraat!', acts: () => [{ ico: '💃', label: 'DANCE!', hint: 'event', fn: () => joinDance(E2) }] }) };
    crowd.forEach((m, i) => m.go(m.x, 8 + i * 1.6, null, false)); music('parade'); say(crowd[1], 'Dhol baaje! 🥁🎶', 3); setTimeout(() => say(crowd[0], 'Aao, naacho humare saath! 💃', 3), 2500);
  }
  if (kind === 'chicken') {
    const ch = new Mover(C.chicken(0xf4f0e8), LAY.pen.gate[0], LAY.pen.gate[1] - 1, 4.4); ch.a.obj.scale.setScalar(1.4);
    const E2 = G.ev = { kind, g: ch, phase: 'run', t: 0, target: () => ({ k: 'ev', x: ch.x, z: ch.z, h: 1.1, r: 1.3, mov: ch, title: () => '🐔 Runaway Chicken!', acts: () => [{ ico: '🙌', label: 'CATCH!', hint: 'chicken', fn: () => { E2.chasing = true; say(me, 'Ruk ja, murgi! 🏃', 1.4); } }] }) };
    sfx('squawk'); say(ch, 'Bawk bawk! 🐔💨', 2); const sh = npcs.find(v => v.id === 'shanti'); if (sh) say(sh, 'Meri murgi bhaag gayi! Pakdo! 😱', 3); music('duck');
  }
}
function endEvent(keep) { const e = G.ev; if (!e) return; G.ev = null; G.evT = rnd(55, 95); if (sel && sel.k === 'ev') closeBubble(); const gone = () => { if (e.g) scene.remove(e.g.a.obj); if (e.crowd) e.crowd.forEach(m => scene.remove(m.a.obj)); }; G.leaving.push({ e, t: keep ? 0 : 3, gone }); music(musicBase); }
function chase(E2) { cancelJobs(); E2.chasing = true; me.go(E2.g.x, E2.g.z); say(me, pick(['Bhaag yahan se! 😤', 'Ruk ja! 🏃', 'Shoo shoo shoo!']), 1.5); }
function pushCow(E2) { const c = E2.g; doJob({ at: [c.x, c.z + 1.6], look: [c.x, c.z], clip: 'push', dur: 3.2, per: 0.8, ico: '💪', hit: b => { sfx('moo'); say(c, pick(['Mooo! 😑', 'Nahi! 🙅', 'Mooo…?']), 0.8); if (b === 3) say(me, 'Uff! Kitni bhaari hai! 😫', 1.5); }, done: () => { E2.phase = 'go'; c.go(-20, 30, null, true); c.speed = 2; say(c, 'Mooo! 😤 (fine…)', 2); after(L.found(S, 'cow', { coins: 20 }, 8), '+🪙20 Road clear! 🛣️'); rewardFly({ coins: 20 }, c.x, c.z); me.cheer = 1.2; endEvent(); } }); }
function feedCow(E2) { const c = E2.g; doJob({ at: [c.x + 1.3, c.z + 1.3], look: [c.x, c.z], clip: 'pet', dur: 1.2, ico: '🌾', done: () => { S.inv.fodder = Math.max(0, L.count(S, 'fodder') - 1); E2.phase = 'go'; c.a.play('eat'); say(c, 'Mmm! 😋 Mooo!', 2); setTimeout(() => c.go(-20, 30, null, true), 1500); after(L.found(S, 'cow', { coins: 30 }, 10), '+🪙30 Happy cow! 🐄'); rewardFly({ coins: 30 }, c.x, c.z); endEvent(); } }); }
function joinDance(E2) { doJob({ at: [E2.crowd[0].x + 2.2, E2.crowd[0].z + 1], look: [E2.crowd[0].x, E2.crowd[0].z], clip: 'dance', dur: 5, ico: '💃', per: 1, hit: b => { confetti(me.x, me.z, 10); if (b === 1) say(me, 'Balle balle! 🕺', 1.6); if (b === 3) say(E2.crowd[0], 'Wah! Kya naach hai! 🤩', 2); }, done: () => { after(L.found(S, 'dance', { coins: 40 }, 15), '+🪙40 Mithai for you! 🍬'); rewardFly({ coins: 40 }, me.x, me.z); E2.phase = 'leave'; E2.crowd.forEach(m => m.go(m.x, -38, null, false)); } }); }
function updateEvent(dt) {
  for (const l of G.leaving) { l.t -= dt; if (l.e.g) { l.e.g.update(dt); l.e.g.a.update(dt); if (l.e.g.moving) l.e.g.a.play('run'); } if (l.e.crowd) for (const m of l.e.crowd) { m.update(dt); m.a.update(dt); } if (l.t <= 0) { l.gone(); l.done = 1; } }
  G.leaving = G.leaving.filter(l => !l.done);
  if (G.state !== 'play') return;
  if (!G.ev) { const Qc = L.quest(S); if (Qc && Qc.id === 'f4') G.evT = Math.min(G.evT, 3); if (!G.mini && S.done.includes('q3') && (G.evT -= dt) <= 0) startEvent(Qc && Qc.id === 'f4' ? 'chicken' : pick(EVENTS)); return; }
  const e = G.ev; e.t += dt;
  if (e.g && e.kind !== 'baraat') { e.g.update(dt); e.g.a.update(dt); }
  if (e.kind === 'goat' || e.kind === 'monkey') {
    const g = e.g, d = Math.hypot(me.x - g.x, me.z - g.z);
    if (g.moving && e.phase !== 'eat') g.a.play('run');
    if (e.chasing) { me.a.play('shoo'); if ((e.re = (e.re || 0) - dt) <= 0) { me.go(g.x, g.z); e.re = 0.4; } if (d < 3.2) { e.phase = 'flee'; g.speed = 7; g.y = 0; g.go(-45, g.z < 0 ? -30 : 30); say(g, e.kind === 'goat' ? 'MEEEEEH! 😱' : 'Eee eee! 🙈', 2); sfx('squawk'); e.chasing = false; me.stop(); me.laughT = 1.4; me.a.setFace('laugh', 1.4);
      const c = e.kind === 'goat' ? 15 : 25; after(L.found(S, e.kind, { coins: c }, 8), e.kind === 'goat' ? '+🪙15 Fields saved! 🌾' : '+🪙25 Bananas back! 🍌'); rewardFly({ coins: c }, g.x, g.z);
      const who = npcs.find(v => v.id === (e.kind === 'goat' ? 'ramu' : 'mohan')); if (who) { who.react = 2; who.blocked = 0; say(who, 'Shukriya beta! 😂👏', 2.4); } endEvent(); return; } }
    if (e.kind === 'monkey' && e.phase === 'tease') { if (!g.moving) g.a.play(Math.sin(G.t * 2) > 0 ? 'jump' : 'idle'); if (Math.random() < dt * 0.4) say(g, pick(['Hee hee! 🐒🍌', 'Catch me! 😜', 'Om nom nom 🍌']), 1.6); }
    if (e.kind === 'goat' && e.phase === 'eat') { g.a.play('eat'); if (Math.random() < dt * 0.3) say(g, pick(['Nom nom 😋', 'Meeh! 🌾', '*chomp chomp*']), 1.4); }
    if (!e.chasing && e.t > 45) { g.go(-45, 0); endEvent(); }
  }
  if (e.kind === 'cow') { if (e.phase === 'sit') e.g.a.play('sit'); else if (e.g.moving) e.g.a.play('walk'); if (e.t > 70) { e.g.go(-20, 30); endEvent(); } }
  if (e.kind === 'baraat') { for (const m of e.crowd) { m.update(dt); m.a.update(dt); m.a.play('dance'); } if (Math.random() < dt * 0.8) sfx('kids'); if (e.t > 45 && e.phase === 'walk') { e.phase = 'leave'; e.crowd.forEach(m => m.go(m.x, -38, null, false)); } if (e.phase === 'leave' && !e.crowd[0].path.length) endEvent(true); }
  if (e.kind === 'chicken') {
    const ch = e.g, dx = ch.x - me.x, dz = ch.z - me.z, d = Math.hypot(dx, dz);
    if (e.chasing) { if ((e.re = (e.re || 0) - dt) <= 0) { me.go(ch.x, ch.z); e.re = 0.3; } }
    if ((d < 7 && !ch.path.length) || (e.chasing && d < 7 && (e.fl = (e.fl || 0) - dt) <= 0)) { e.fl = 0.5; let a = Math.atan2(dx, dz) + rnd(-0.9, 0.9); for (let k = 0; k < 8; k++) { const tx = ch.x + Math.sin(a) * 5, tz = ch.z + Math.cos(a) * 5; if (walkable(tx, tz) && Math.abs(tx) < 40 && tz > -34 && tz < 32) { ch.path = [[tx, tz]]; break; } a += 0.8; } if (Math.random() < 0.3) sfx('squawk'); }
    ch.a.play(ch.moving ? 'run' : 'idle');
    if (d < 1.2) { puff(_p.set(ch.x, 0.6, ch.z), 18, 0xffffff, { size: 0.35, speed: 3, life: 1, grav: 2 }); sfx('squawk'); vib(40); me.stop(); me.cheer = 1.6; say(me, 'Pakad liya! 🐔🙌', 1.8); after(L.found(S, 'chicken', { coins: 15 }, 10), '+🪙15 Got it!'); rewardFly({ coins: 15 }, ch.x, ch.z); e.chasing = false; const sh = npcs.find(v => v.id === 'shanti'); if (sh) { sh.react = 2; say(sh, 'Shabash! Meri pyaari murgi! 🐔💛', 2.4); } endEvent(true); }
    else if (e.t > 80 && !e.chasing) endEvent(true);
  }
}
G.leaving = [];

// ---------------- mini-games: fishing on the jetty, gully cricket with the kids ----------------
const gameMsg = t => { $('gameMsg').innerHTML = t; };
function startMini(m) { G.mini = m; closeBubble(); cancelJobs(); $('hud').classList.add('mini'); $('bigB').textContent = m.label; $('bigB').classList.remove('hot'); }
function endMini() { if (!G.mini) return; const m = G.mini; G.mini = null; if (m.cleanup) m.cleanup(); hold(me, null); $('hud').classList.remove('mini'); music(musicBase); }
$('bigB').addEventListener('pointerdown', e => { e.stopPropagation(); Audio.resume(); if (G.mini) G.mini.tap(); });
$('quitB').onclick = () => { sfx('pop'); endMini(); };
let bobber = null, fline = null;
function startFishing() {
  const sx = LAY.jetty.x, sz = LAY.jetty.at[1]; me.x = sx; me.z = sz; me.ry = PI; me.stop(); me.y = 0.5; hold(me, 'rod'); me.a.play('fish');
  if (!bobber) { bobber = new THREE.Group(); bobber.add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshLambertMaterial({ color: 0xff2a2a })), new THREE.Mesh(new THREE.SphereGeometry(0.131, 10, 8, 0, PI * 2, PI / 2, PI / 2), new THREE.MeshLambertMaterial({ color: 0xffffff }))); scene.add(bobber); fline = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffffff })); fline.frustumCulled = false; scene.add(fline); }
  bobber.visible = fline.visible = false;
  const F = { st: 'idle', t: 0, fx: 0, fz: 0, caught: 0 }, tp = new THREE.Vector3();
  const cast = () => { F.st = 'cast'; F.t = 0; F.fx = sx + rnd(-1.5, 1.5); F.fz = sz - rnd(3.5, 5); F.wait = rnd(1.5, 4); bobber.visible = fline.visible = true; sfx('reel'); gameMsg('🎣 Wait for the float to <b>dip</b>…'); $('bigB').textContent = 'WAIT…'; };
  startMini({ label: 'CAST', cam(P2, Lk) { P2.set(sx + 4.5, 4.8, sz + 5.5); Lk.set(sx - 0.5, 0.4, sz - 3); },
    tap() {
      if (F.st === 'idle' || F.st === 'gone' || F.st === 'got') { cast(); return; }
      if (F.st === 'wait' || F.st === 'cast') { F.st = 'gone'; F.t = 0; gameMsg('Too early! 🐟💨 Tap CAST to try again'); me.a.pull = 1; sfx('splash'); $('bigB').textContent = 'CAST'; bobber.visible = fline.visible = false; return; }
      if (F.st === 'bite') { F.st = 'reel'; F.t = 0; me.a.pull = 1; sfx('reel'); vib(40); const f = lambertize(M.fish(pick([0xc8a050, 0x8a9aa8, 0xd87a3a, 0x6a8a4a]))); f.position.set(F.fx, 0.2, F.fz); scene.add(f); F.fish = f; puff(_p.set(F.fx, 0.2, F.fz), 16, 0xc8e8ff, { size: 0.35, speed: 3, life: 0.6, grav: 8 }); }
    },
    update(dt) {
      F.t += dt; me.a.pull = Math.max(0, (me.a.pull || 0) - dt * 2); me.a.play('fish'); me.a.update(dt);
      if (me.a.tool) { me.a.tool.updateWorldMatrix(true, true); tp.set(0, 2.3, 0); me.a.tool.localToWorld(tp); }
      if (F.st === 'cast') { const k = Math.min(1, F.t / 0.6); bobber.position.set(tp.x + (F.fx - tp.x) * k, tp.y + (0.12 - tp.y) * k + Math.sin(k * PI) * 2, tp.z + (F.fz - tp.z) * k); if (k >= 1) { F.st = 'wait'; F.t = 0; sfx('plop'); puff(_p.set(F.fx, 0.15, F.fz), 6, 0xc8e8ff, { size: 0.3, speed: 1.5, life: 0.5, grav: 6 }); } }
      else if (F.st === 'wait') { bobber.position.set(F.fx, 0.14 + Math.sin(F.t * 3) * 0.03, F.fz); if (F.t > F.wait) { F.st = 'bite'; F.t = 0; sfx('plop'); vib(25); gameMsg('❗ PULL NOW! ❗'); $('bigB').textContent = 'PULL!'; $('bigB').classList.add('hot'); } }
      else if (F.st === 'bite') { bobber.position.set(F.fx, 0.02 - Math.abs(Math.sin(F.t * 18)) * 0.14, F.fz); if (Math.random() < 0.3) puff(_p.set(F.fx, 0.15, F.fz), 1, 0xc8e8ff, { size: 0.25, speed: 1.5, life: 0.4, grav: 6 }); if (F.t > 1.0) { F.st = 'gone'; F.t = 0; gameMsg('It got away! 😅 Be quicker. Tap CAST'); $('bigB').textContent = 'CAST'; $('bigB').classList.remove('hot'); bobber.visible = fline.visible = false; } }
      else if (F.st === 'reel') { const k = Math.min(1, F.t / 0.8); F.fish.position.set(F.fx + (me.x - F.fx) * k, 0.2 + Math.sin(k * PI) * 2.6 + k, F.fz + (me.z - F.fz) * k); F.fish.rotation.x += dt * 12; bobber.position.copy(F.fish.position); $('bigB').classList.remove('hot'); if (k >= 1) { scene.remove(F.fish); F.fish = null; F.st = 'got'; F.caught++; after(L.found(S, 'fish', { fish: 1 }, 6), '+1 🐟 Fish!'); rewardFly({ fish: 1 }, me.x, me.z); sfx('coins'); me.a.setFace('big', 1.5); gameMsg(`🎉 Caught one! (${F.caught}) Tap CAST for more`); $('bigB').textContent = 'CAST'; bobber.visible = fline.visible = false; } }
      if (bobber.visible) { const a = fline.geometry.attributes.position; a.setXYZ(0, tp.x, tp.y, tp.z); a.setXYZ(1, bobber.position.x, bobber.position.y + 0.1, bobber.position.z); a.needsUpdate = true; }
    },
    cleanup() { bobber.visible = fline.visible = false; if (F.fish) scene.remove(F.fish); me.y = 0; me.x = sx; me.z = LAY.jetty.z + 3.6; },
  });
  gameMsg('🎣 Tap <b>CAST</b> to throw your line'); music('chill');
}
let ballM = null;
function startCricket() {
  const c = LAY.cricket, [bx, bz] = c.bat; me.x = bx; me.z = bz; me.ry = PI / 2; me.stop(); hold(me, 'bat');
  const bow = extras.find(v => v.kid === 'bowl'), bat0 = extras.find(v => v.kid === 'bat'); if (bat0) { bat0.x = c.x; bat0.z = c.z + 5; bat0.ry = PI; hold(bat0, null); bat0.a.play('cheer'); }
  if (!ballM) { ballM = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshLambertMaterial({ color: 0xd82a2a })); ballM.castShadow = true; scene.add(ballM); } ballM.visible = false;
  const R = { ball: 0, runs: 0, st: 'wait', t: 0, v: null, scored: [] }; let swingT = 0;
  const shot = runs => { R.runs += runs; R.scored.push(runs); if (runs >= 4) { sfx('kids'); sfx('fanfare', 0.15); for (const k of extras) if (k.kid) { k.a.play('cheer'); k.a.setFace('big', 1.5); } confetti(bx + 4, bz); } else if (runs) sfx('pop'); popText(runs === 6 ? 'SIX! 🎉' : runs === 4 ? 'FOUR! 🔥' : runs ? '+' + runs : 'MISSED 😅', _p.set(bx + 1, 3, bz), runs >= 4 ? '#ffe066' : '#ffffff', runs >= 4 ? 40 : 26, 1); };
  const next = () => { R.ball++; R.st = 'runup'; R.t = 0; R.bounced = 0; };
  startMini({ cricket: true, label: 'HIT!', cam(P2, Lk) { P2.set(bx - 5.5, 3.6, bz + 3.4); Lk.set(bx + 7, 0.9, bz - 0.6); },
    tap() { if (swingT > 0 || R.st === 'end') return; swingT = 0.45; sfx('pop'); if (R.st === 'ball') { const e = Math.abs(R.t - 1.0), runs = e < 0.09 ? 6 : e < 0.17 ? 4 : e < 0.26 ? 2 : e < 0.38 ? 1 : 0; if (runs) { R.st = 'hit'; R.t = 0; sfx('wood'); vib(30); const a = rnd(-0.9, 0.9), sp = 9 + runs * 3; R.v = new THREE.Vector3(Math.cos(a) * sp, runs === 6 ? 13 : runs === 4 ? 4 : 6, Math.sin(a) * sp); shot(runs); } } },
    update(dt) {
      R.t += dt; swingT = Math.max(0, swingT - dt); me.a.swing = swingT > 0 ? Math.sin((0.45 - swingT) / 0.45 * PI) : 0; me.a.play('bat'); me.a.update(dt);
      const rel = [c.bowl[0] - 2.4, 1.9, c.bowl[1]], arr = [bx + 0.3, 0.75, bz];
      if (bow) { bow.x = R.st === 'runup' ? c.bowl[0] + 1.5 - Math.min(1, R.t / 0.9) * 1.8 : c.bowl[0]; bow.ry = -PI / 2; bow.a.play(R.st === 'runup' ? 'run' : R.st === 'ball' && R.t < 0.5 ? 'bowl' : 'idle'); }
      if (R.st === 'wait' && R.t > 1.2) next();
      else if (R.st === 'runup' && R.t > 0.9) { R.st = 'ball'; R.t = 0; ballM.visible = true; $('bigB').classList.add('hot'); }
      else if (R.st === 'ball') { const k = R.t / 1.0, b = 0.62; ballM.position.set(rel[0] + (arr[0] - rel[0]) * k, k < b ? rel[1] + (0.07 - rel[1]) * (k / b) ** 1.4 : 0.07 + (arr[1] - 0.07) * Math.sin((k - b) / (1 - b) * PI / 2), rel[2]); if (k > b && !R.bounced) { R.bounced = 1; sfx('pop'); } if (k > 1.35) { R.st = 'after'; R.t = 0; sfx('wood'); shot(0); ballM.visible = false; $('bigB').classList.remove('hot'); } }
      else if (R.st === 'hit') { $('bigB').classList.remove('hot'); R.v.y -= 20 * dt; ballM.position.addScaledVector(R.v, dt); if (ballM.position.y < 0.12) { ballM.position.y = 0.12; R.v.y = Math.abs(R.v.y) * 0.4; R.v.x *= 0.7; R.v.z *= 0.7; } if (R.t > 1.6) { R.st = 'after'; R.t = 0; ballM.visible = false; } }
      else if (R.st === 'after' && R.t > 0.9) { if (R.ball >= 6) { R.st = 'end'; after(L.cricket(S, R.runs)); banner(`🏏 ${R.runs} runs!`, R.runs >= 18 ? 'What a knock! The kids love you!' : R.runs >= 8 ? 'Well played!' : 'Practice makes perfect!', 2.2); sfx(R.runs >= 8 ? 'fanfare' : 'pop'); if (R.runs) rewardFly({ coins: R.runs * 3 }, bx, bz); setTimeout(endMini, 1400); } else next(); }
      if (R.st !== 'end') gameMsg(`🏏 Runs: <b>${R.runs}</b> · Ball ${Math.max(1, Math.min(6, R.ball))}/6 &nbsp;${R.scored.map(x => x >= 4 ? '<b>' + x + '</b>' : x).join(' ')}`);
    },
    cleanup() { ballM.visible = false; if (bat0) { bat0.x = bat0.home[0]; bat0.z = bat0.home[1]; hold(bat0, 'bat'); } me.x = bx; me.z = bz + 2; },
  });
  gameMsg('🏏 Tap <b>HIT!</b> when the ball reaches you'); music('parade');
}

// ---------------- panels ----------------
function openMarket(kirana) {
  const sellable = Object.keys(ITEMS).filter(k => ITEMS[k].sell && L.count(S, k) > 0), buys = ['wood', 'stone', 'fodder', 'water'];
  const amt = (k, n, tag, dis) => `<button data-${tag}="${k}" data-n="${n}" ${dis ? 'disabled' : ''}>${n === 'all' ? 'ALL' : n}</button>`;
  openModal(`<h2>🛒 ${kirana ? 'Kirana Shop' : "Mohan's Market"}</h2><p>🪙 <b>${S.coins}</b>${L.has(S, 'kirana') ? ' · Kirana bonus: +10% on all sales' : ''}</p>
    <h3>SELL</h3><div class="list">${sellable.length ? sellable.map(k => `<div class="card"><div class="ico">${ITEMS[k].ico}</div><div class="txt"><b>${ITEMS[k].name} × ${L.count(S, k)}</b><span class="cost">🪙${L.sellPrice(S, k)} each</span></div><div class="amount">${amt(k, 1, 's')}${amt(k, 'all', 's')}</div></div>`).join('') : '<p class="tip">Nothing to sell yet. Harvest crops, catch fish, shake mangoes!</p>'}</div>
    <h3>BUY</h3><div class="list">${buys.map(k => `<div class="card"><div class="ico">${ITEMS[k].ico}</div><div class="txt"><b>${ITEMS[k].name}</b><span class="cost">🪙${ITEMS[k].buy} each · you have ${L.count(S, k)}</span></div><div class="amount">${amt(k, 1, 'b', S.coins < ITEMS[k].buy)}${amt(k, 5, 'b', S.coins < ITEMS[k].buy * 5)}</div></div>`).join('')}</div>
    ${adReady() ? '<div class="row"><button class="btn blue small" id="adB">📺 WATCH AN AD: +60 🪙</button></div>' : ''}<div class="row"><button class="btn" id="cB">DONE</button></div>`);
  document.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { const k = b.dataset.s, n = b.dataset.n === 'all' ? L.count(S, k) : 1, r = after(L.sell(S, k, n)); if (r.ok) sfx('coins'); openMarket(kirana); });
  document.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { const r = after(L.buy(S, b.dataset.b, +b.dataset.n)); if (r.ok) sfx('kaching'); openMarket(kirana); });
  if ($('adB')) $('adB').onclick = () => { sfx('pop'); rewardAd('coins', ok => { if (!ok) return; S.coins += 60; hudRes(); save(); sfx('coins'); openMarket(kirana); }); };
  $('cB').onclick = () => { sfx('pop'); closeModal(); const mo = npcs.find(v => v.id === 'mohan'); if (mo) say(mo, pick(['Phir aana! 😄', 'Dhanyavaad! 🙏', 'Best deal, na? 😉']), 2); };
}
function openPen() {
  const lv = L.level(S);
  openModal(`<h2>🐄 Buy Animals (${S.animals.length}/${PEN_SIZE})</h2><p>Animals eat 🌾 fodder (you have ${L.count(S, 'fodder')}) and give milk and eggs.</p><div class="list">${Object.entries(ANIMALS).map(([k, A]) => { const lock = lv < A.level; return `<div class="card ${lock ? 'locked' : ''}"><div class="ico">${A.ico}</div><div class="txt"><b>${A.name}</b>${lock ? `🔒 Level ${A.level}` : `Gives ${A.qty} ${ITEMS[A.product].ico} every ${A.cooldown}s · eats ${A.food} 🌾`}</div><button class="btn small green" data-a="${k}" ${lock || S.coins < A.cost || S.animals.length >= PEN_SIZE ? 'disabled' : ''}>🪙${A.cost}</button></div>`; }).join('')}</div><div class="row"><button class="btn" id="cB">DONE</button></div>`);
  document.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { const r = after(L.buyAnimal(S, b.dataset.a, now())); if (r.ok) { sfx(b.dataset.a === 'chicken' ? 'squawk' : 'moo'); sfx('kaching', 0.2); syncAnimals(); closeModal(); confetti(LAY.pen.x, LAY.pen.z, 20); return; } openPen(); });
  $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
function openDairy() {
  openModal(`<h2>🧀 Dairy</h2><p>2 🥛 milk → 1 🧀 paneer (sells for 🪙${L.sellPrice(S, 'paneer')})</p><div class="stat2"><span>🥛 Milk</span><b>${L.count(S, 'milk')}</b></div><div class="stat2"><span>🧀 Paneer</span><b>${L.count(S, 'paneer')}</b></div><div class="row"><button class="btn green" id="mkB" ${L.count(S, 'milk') < 2 ? 'disabled' : ''}>MAKE PANEER</button></div><div class="row"><button class="btn small" id="cB">DONE</button></div>`);
  $('mkB').onclick = () => { const r = after(L.makePaneer(S)); if (r.ok) sfx('kaching'); openDairy(); }; $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
function info(b) { const B = BUILDINGS[b.id]; openModal(`<h2>${B.ico} ${B.name}</h2><p>${B.fn}</p><div class="row"><button class="btn" id="cB">OK</button></div>`); $('cB').onclick = () => { sfx('pop'); closeModal(); }; }
function houseInfo() { openModal(`<h2>🏠 Your Home</h2><p>Your grandfather built this house. Now it is yours again.</p><div class="stat2"><span>👨‍👩‍👧 Village people</span><b>${L.population(S)}</b></div><div class="stat2"><span>😊 Happiness</span><b>${L.happiness(S)}%</b></div><div class="stat2"><span>🏗️ Buildings</span><b>${S.buildings.length}</b></div><div class="row"><button class="btn" id="cB">OK</button></div>`); $('cB').onclick = () => { sfx('pop'); closeModal(); }; }
function openBag() {
  const items = Object.keys(ITEMS).filter(k => L.count(S, k) > 0);
  openModal(`<h2>🎒 Bag</h2><p>🪙 <b>${S.coins}</b> coins · ⭐ Level ${L.level(S)}</p><div class="list">${items.length ? items.map(k => `<div class="card"><div class="ico">${ITEMS[k].ico}</div><div class="txt"><b>${ITEMS[k].name} × ${L.count(S, k)}</b>${ITEMS[k].info}</div></div>`).join('') : '<p class="tip">Your bag is empty.</p>'}</div>
    <h3>${S.name.toUpperCase()}</h3><div class="stat2"><span>👨‍👩‍👧 People</span><b>${L.population(S)}</b></div><div class="stat2"><span>😊 Happiness</span><b>${L.happiness(S)}%</b></div><div class="stat2"><span>🌾 Harvests</span><b>${S.stats.harvests}</b></div><div class="stat2"><span>📦 Orders done</span><b>${S.stats.orders}</b></div><div class="stat2"><span>🪙 Earned in total</span><b>${S.earned}</b></div><div class="row"><button class="btn" id="cB">DONE</button></div>`);
  $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
function progressText() { const Qc = L.quest(S); if (!Qc) return ''; const g = Qc.goal; return g.ev === 'earn' ? `${Math.min(S.earned, g.n)}/${g.n}` : g.ev === 'population' ? `${L.population(S)}/${g.n}` : `${Math.min(S.q.n, g.n)}/${g.n}`; }
function openMissions() {
  const done = new Set(S.done), Qc = L.quest(S);
  openModal(`<h2>📜 Missions</h2>${QUESTS.map(q => `<div class="qrow ${done.has(q.id) ? 'done' : Qc && q.id === Qc.id ? 'cur' : ''}">${done.has(q.id) ? '✅' : Qc && q.id === Qc.id ? '👉' : '🔒'} <b>${q.title}</b>${Qc && q.id === Qc.id ? `<br>${q.text}<br><i>${q.hint}</i> (${progressText()})<br>Reward: ${rewardText(q.reward)}` : ''}</div>`).join('')}
    <h3>THE ROAD TO A DREAM VILLAGE · 10 CHAPTERS, 50 LEVELS</h3>${CHAPTERS.map(c => `<div class="chap ${c.live ? 'live' : ''}"><b>${c.n}. ${c.title}</b> · Levels ${c.levels}${c.live ? '' : ' · <i>coming in an update</i>'}<br>${c.missions}</div>`).join('')}<div class="row"><button class="btn" id="cB">DONE</button></div>`);
  $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
function openMenu() {
  openModal(`<h2>☰ Menu</h2><div class="list"><button class="btn" id="m1">📜 MISSIONS</button><button class="btn" id="m2">🧑 MY PROFILE</button><button class="btn" id="m3">⚙️ SETTINGS</button><button class="btn" id="m4">🏠 SAVE & GO HOME</button></div><div class="row"><button class="btn small" id="cB">BACK</button></div>`);
  $('m1').onclick = () => { sfx('pop'); openMissions(); }; $('m2').onclick = () => { sfx('pop'); openProfile(); }; $('m3').onclick = () => { sfx('pop'); settings(); }; $('m4').onclick = () => { sfx('pop'); save(); goHome(); }; $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
const TINTS = [0xff6a2a, 0x2a8ad8, 0x3fcf6e, 0xffb21a, 0xff4a8a, 0xa05ad8, 0xf4f0e8, 0xe8302a];
function openProfile(back) {
  openModal(`<h2>🧑 My Profile</h2><h3>Village name</h3><div class="row"><input id="vn" maxlength="20" value="${S.name.replace(/"/g, '')}" style="font:inherit;font-size:18px;padding:8px;border:3px solid #3a2410;border-radius:10px;width:70%"></div>
    <h3>You are</h3><div class="row"><button class="btn small ${S.avatar.fem ? '' : 'blue'}" data-h="0">👦 BOY</button><button class="btn small ${S.avatar.fem ? 'blue' : ''}" data-h="1">👧 GIRL</button></div>
    <h3>Kurta colour</h3><div class="row wrap">${TINTS.map(c => `<button class="swatch ${S.avatar.tint === c ? 'on' : ''}" data-t="${c}" style="background:#${c.toString(16).padStart(6, '0')}"></button>`).join('')}</div>
    <div class="stat2"><span>⭐ Level</span><b>${L.level(S)}</b></div><div class="stat2"><span>XP</span><b>${S.xp}</b></div><div class="row"><button class="btn green" id="cB">SAVE</button></div>`);
  const keep = () => { const v = $('vn').value.trim(); if (v) S.name = v.slice(0, 20); };
  document.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { keep(); S.avatar.fem = +b.dataset.h; if (P) makePlayer(); sfx('pop'); save(); openProfile(back); });
  document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { keep(); S.avatar.tint = +b.dataset.t; if (P) makePlayer(); sfx('pop'); save(); openProfile(back); });
  $('cB').onclick = () => { keep(); save(); if (P) syncWorld(); sfx('pop'); closeModal(); refreshHome(); if (back) back(); };
}
function settings() { settingsPanel(PF, 'Apna Gaon', 'Village, buildings, villagers and animals: BajrangVerse Studios · Plants: Quaternius (CC0)<br>Music: "Vadodora", "Lotus", "Jalandhar", "Sergio\'s Magic Dustbin", "Fluffing a Duck", "Meatball Parade" by Kevin MacLeod (incompetech.com), licensed under CC BY 4.0', k => { if (k === 'music') { curMusic = ''; if (PF.set.music) music(G.state === 'home' ? 'title' : musicBase); else Music.stop(); } if (k === 'hi') { setQuality(PF.set.hi ? 2 : 0); shadowSize(); } }); }

// ---------------- building mode ----------------
let build = null;
const GHOST_OK = new THREE.MeshBasicMaterial({ color: 0x6aff6a, transparent: true, opacity: 0.45, depthWrite: false }), GHOST_BAD = new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.45, depthWrite: false });
function openBuild(tab) {
  if (G.state !== 'play' || G.mini) return; const lv = L.level(S); tab = tab || BUILD_CATS[0];
  openModal(`<h2>🔨 Build</h2><p>🪙 ${S.coins} · 🪵 ${L.count(S, 'wood')} · 🪨 ${L.count(S, 'stone')}</p><div class="tabs">${BUILD_CATS.map(c => `<button class="${c === tab ? 'on' : ''}" data-tab="${c}">${c}</button>`).join('')}</div>
    <div class="list">${Object.entries(BUILDINGS).filter(([, B]) => B.cat === tab).map(([id, B]) => { const lock = lv < B.level, can = L.canPay(S, B.cost); return `<div class="card ${lock ? 'locked' : ''}"><div class="ico">${B.ico}</div><div class="txt"><b>${B.name}</b>${B.fn}<br><span class="cost">${lock ? '🔒 Level ' + B.level : costTxt(B.cost)}</span></div><button class="btn small green" data-bd="${id}" ${lock || !can ? 'disabled' : ''}>BUILD</button></div>`; }).join('')}</div><p class="tip">Need more? 🪓 chop wood · ⛏️ break stone · 🛒 buy at the market.</p><div class="row"><button class="btn small" id="cB">CLOSE</button></div>`);
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { sfx('pop'); openBuild(b.dataset.tab); });
  document.querySelectorAll('[data-bd]').forEach(b => b.onclick = () => { sfx('pop'); closeModal(); startPlace(b.dataset.bd); });
  $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
function freeSpotFor(id, cx, cz) { for (let r = 0; r < 70; r += 2) for (let a = 0; a < 16; a++) { const [sx, sz] = L.snap(id, cx + Math.cos(a / 16 * PI * 2) * r, cz + Math.sin(a / 16 * PI * 2) * r, 0); if (L.canPlace(S, id, sx, sz, 0, BLOCKED).ok) return [sx, sz]; } return [cx, cz]; }
function startPlace(id) {
  closeBubble(); const m = buildModel(id); m.traverse(q => { if (q.isMesh) { q.material = GHOST_OK; q.renderOrder = 4; q.castShadow = false; } }); scene.add(m);
  const foot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), GHOST_OK.clone()); foot.material.opacity = 0.35; foot.rotation.x = -PI / 2; foot.position.y = 0.1; scene.add(foot);
  const [fx, fz] = freeSpotFor(id, camS.x, camS.z); build = { id, rot: 0, fx, fz, ghost: m, foot, ok: false }; showSpot(fx, fz);
  $('hud').classList.add('building'); placeGhost(); banner('🔨 ' + BUILDINGS[id].name, 'Tap the ground to move it', 1.8);
}
function placeGhost() {
  const B = build; [B.x, B.z] = L.snap(B.id, B.fx, B.fz, B.rot); const c = L.canPlace(S, B.id, B.x, B.z, B.rot, BLOCKED); B.ok = c.ok;
  B.ghost.position.set(B.x, 0.02, B.z); B.ghost.rotation.y = -B.rot * PI / 2; const mat = c.ok ? GHOST_OK : GHOST_BAD; B.ghost.traverse(q => { if (q.isMesh) q.material = mat; });
  const r = L.rectOf(B.id, B.x, B.z, B.rot); B.foot.scale.set(r.x1 - r.x0, r.z1 - r.z0, 1); B.foot.position.set(B.x, 0.1, B.z); B.foot.material.color.set(c.ok ? 0x6aff6a : 0xff5a4a);
  const Bd = BUILDINGS[B.id]; $('buildInfo').textContent = c.ok ? `${Bd.name} · ${costTxt(Bd.cost)}` : '❌ ' + c.why; $('buildInfo').classList.toggle('bad', !c.ok); $('okB').disabled = !c.ok;
}
function rotateGhost() { if (!build) return; build.rot = (build.rot + 1) % 4; sfx('pop'); placeGhost(); }
function endPlace() { if (!build) return; scene.remove(build.ghost); scene.remove(build.foot); build = null; $('hud').classList.remove('building'); }
function confirmPlace() {
  if (!build) return; const B = build, r = L.build(S, B.id, B.x, B.z, B.rot, BLOCKED);
  if (!r.ok) { after(r); return; }
  endPlace(); syncWorld(); after(r, `${BUILDINGS[B.id].name} built!`, _p.set(B.x, 4, B.z)); sfx('brick'); vib(50);
  const m = D.buildings.get(r.building.uid); if (!m) return;
  const Bd = BUILDINGS[B.id], fp = L.rectOf(B.id, B.x, B.z, B.rot), big = Bd.cat !== 'Decor', sc = big ? lambertize(M.scaffold(fp.x1 - fp.x0 - 0.2, fp.z1 - fp.z0 - 0.2, 5)) : null;
  if (sc) { sc.position.set(B.x, 0, B.z); scene.add(sc); } m.scale.set(1, 0.02, 1); G.grow.push({ m, t: 0, sc, dur: big ? 3.5 : 0.8, x: B.x, z: B.z });
  if (big) { doJob({ at: [B.x + (fp.x1 - fp.x0) / 2 + 1, fp.z1 + 1], look: [B.x, B.z], clip: 'hammer', tool: 'hammer', dur: 3, per: 0.5, ico: '🔨', hit: () => sfx('hammer') }); for (const v of npcs) if (Math.hypot(v.x - B.x, v.z - B.z) < 30) { v.react = 3; setTimeout(() => say(v, pick(['Wah! Naya ghar! 🏠', 'Kya baat hai! 👏', 'Gaon sundar ho raha hai! ✨']), 2.4), rnd(200, 1500)); } }
}
$('rotB').onclick = () => rotateGhost(); $('okB').onclick = () => confirmPlace(); $('noB').onclick = () => { sfx('pop'); endPlace(); };
// buildings from an older save that no longer fit this village are moved to a free spot
function relocateBuildings() {
  const out = [];
  for (const b of S.buildings) {
    const others = { ...S, buildings: out }; if (L.canPlace(others, b.id, b.x, b.z, b.rot, BLOCKED).ok) { out.push(b); continue; }
    let done = false; for (let r = 0; r < 70 && !done; r += 2) for (let a = 0; a < 24 && !done; a++) for (const rot of [b.rot, (b.rot + 1) % 4]) { if (done) break; const [x, z] = L.snap(b.id, Math.cos(a / 24 * PI * 2) * r, 22 + Math.sin(a / 24 * PI * 2) * r * 0.8, rot); if (L.canPlace(others, b.id, x, z, rot, BLOCKED).ok) { out.push({ ...b, x, z, rot }); done = true; } }
    if (!done) out.push(b);
  }
  S.buildings = out;
}

// ---------------- HUD ----------------
function hudRes() {
  const lv = L.level(S), a = xpFor(lv), b = xpFor(lv + 1);
  $('lvlB').innerHTML = `${lv}<small>LEVEL</small>`; $('xpBar').firstElementChild.style.width = clamp((S.xp - a) / Math.max(1, b - a), 0, 1) * 100 + '%';
  const pills = [['coins', '🪙', S.coins], ['wood', '🪵', L.count(S, 'wood')], ['stone', '🪨', L.count(S, 'stone')], ['water', '💧', L.count(S, 'water')], ['fodder', '🌾', L.count(S, 'fodder')]];
  const R = $('res'); if (!R.children.length) R.innerHTML = pills.map(([k, i]) => `<div class="pill" data-k="${k}">${i} <b></b></div>`).join('');
  for (const [k, , v] of pills) { const b2 = R.querySelector(`[data-k="${k}"] b`); if (b2.textContent !== String(v)) b2.textContent = v; }
}
function questCard() {
  const Qc = L.quest(S), el = $('quest');
  if (!Qc) { el.innerHTML = `<b>🏆 All missions done!</b><span>Keep building your dream village. More chapters are coming.</span>`; return; }
  const g = Qc.goal, k = g.ev === 'earn' ? S.earned / g.n : g.ev === 'population' ? L.population(S) / g.n : S.q.n / g.n;
  const key = Qc.id + progressText(); if (el._k === key) return; const changed = el._k && el._k.split(/\d/)[0] !== key.split(/\d/)[0]; el._k = key;
  el.innerHTML = `<b>${NPCS[Qc.giver].ico} ${Qc.title} <small>(${progressText()})</small></b><span>${Qc.hint}</span><div class="bar"><i style="width:${clamp(k, 0, 1) * 100}%"></i></div><div class="show">${g.ev === 'build' ? '🔨 BUILD IT' : '👆 SHOW ME'}</div>`;
  if (changed) { el.classList.remove('done'); void el.offsetWidth; el.classList.add('done'); }
}
$('quest').onclick = () => { sfx('pop'); const Qc = L.quest(S); if (Qc && Qc.goal.ev === 'build') { openBuild(Object.values(BUILDINGS).find(b => b === BUILDINGS[Qc.goal.id]) ? BUILDINGS[Qc.goal.id].cat : Qc.goal.id === 'house' ? 'Homes' : undefined); return; } const t = questTarget(); if (t) { showSpot(t.x, t.z); G.handT = 6; } else openMissions(); };
$('lvlB').onclick = () => { sfx('pop'); openProfile(); };
$('buildB').onclick = () => { sfx('pop'); openBuild(); }; $('bagB').onclick = () => { sfx('pop'); openBag(); }; $('menuB').onclick = () => { sfx('pop'); openMenu(); };
$('meB').onclick = () => { sfx('pop'); showSpot(me.x, me.z); };
// where the current mission wants you to tap: { x, z, h, k (target key), hint (which button) }
function questTarget() {
  const Qc = L.quest(S); if (!Qc || !me) return null; const t = now(), T = k => targets.find(q => q.k === k);
  const need = c => { if (L.count(S, 'wood') < (c.wood || 0)) return { ...T('wood'), hint: 'wood' }; if (L.count(S, 'stone') < (c.stone || 0)) return { ...T('quarry'), hint: 'stone' }; return null; };
  const plotWith = acts => { let best = null, bd = 1e9; LAY.plots.forEach(([x, z], i) => { const a = L.plotAction(S.plots[i], t); if (!acts.includes(a)) return; const d = Math.hypot(x - me.x, z - me.z); if (d < bd) { bd = d; best = { ...T('plot' + i), hint: { clear: 'clear', plant: 'plant_wheat', water: 'water_plot', harvest: 'harvest' }[a] }; } }); return best; };
  switch (Qc.target) {
    case 'house': return Qc.id === 'q1' ? { ...T('house'), hint: 'reach' } : need(REPAIRS.house.cost) || { ...T('house'), hint: 'repair' };
    case 'well': return need(REPAIRS.well.cost) || { ...T('well'), hint: 'repair' };
    case 'stall': return { ...T('stall'), hint: 'stall' };
    case 'pen': return { ...T('pen'), hint: Qc.id === 'q14' ? (S.animals.some(a => L.animalState(a, t) === 'ready') ? 'collect' : 'feed') : 'buy' };
    case 'plot': { const p = Qc.id === 'q3' ? plotWith(['clear']) : Qc.id === 'q4' ? plotWith(['plant']) || plotWith(['clear']) : plotWith(['harvest']) || plotWith(['water']) || plotWith(['plant']) || plotWith(['clear']); if (p && p.hint === 'water_plot' && L.count(S, 'water') < 1) return { ...T('pond'), hint: 'water' }; return p; }
    case 'dog': return moti ? { x: moti.x, z: moti.z, h: 1.5, k: 'dog', hint: 'pet' } : null;
    case 'jetty': return { ...T('jetty'), hint: 'fish' };
    case 'mango': return { ...T('mango'), hint: 'mango' };
    case 'cricket': return { ...T('cricket'), hint: 'cricket' };
    case 'chicken': return G.ev && G.ev.kind === 'chicken' ? { x: G.ev.g.x, z: G.ev.g.z, h: 1.1, k: 'ev', hint: 'chicken' } : { ...T('pen'), hint: '' };
    case 'treasure': return trea.on ? { x: trea.x, z: trea.z, h: 1, k: 'treasure', hint: 'dig' } : moti ? { x: moti.x, z: moti.z, h: 1.5, k: 'dog', hint: '' } : null;
    case 'order': { const o = S.orders[0], v = o && npcs.find(q => q.id === o.npc); return v ? { x: v.x, z: v.z, h: 2.6, k: 'npc_' + v.id, hint: 'give' } : null; }
  }
  return null;
}
// the pointing hand: on the thing to tap, or on the right button of its bubble; an arrow at the screen edge when it is off screen
function updateHand(dt) {
  const H = $('hand'), Ed = $('edge'); G.handT = Math.max(0, (G.handT || 0) - dt);
  const t = G.state === 'play' && !G.mini && !build && !modalOpen() && !job && !jobs.length && !me.moving ? questTarget() : null;
  if (!t || !(L.level(S) < 5 || G.handT > 0)) { H.classList.remove('show'); Ed.classList.remove('show'); return; }
  if (sel && sel.k === t.k) { const b = t.hint && $('bubble').querySelector(`button[data-h="${t.hint}"]`); if (b) { const r = b.getBoundingClientRect(); H.style.left = r.left + r.width / 2 + 'px'; H.style.top = r.top + r.height * 0.55 + 'px'; H.classList.add('show'); Ed.classList.remove('show'); return; } }
  const [x, y, ok] = project(_p.set(t.x, (t.h || 1) * 0.55, t.z));
  if (ok && x > 10 && x < innerWidth - 10 && y > 60 && y < innerHeight - 60) { H.style.left = clamp(x, 30, innerWidth - 50) + 'px'; H.style.top = clamp(y, 240, innerHeight - 140) + 'px'; H.classList.add('show'); Ed.classList.remove('show'); }
  else { H.classList.remove('show'); const cx = innerWidth / 2, cy = innerHeight / 2; let dx = x - cx, dy = y - cy; if (!ok) { dx = -dx; dy = -dy; } const k = Math.min((innerWidth / 2 - 40) / Math.max(1, Math.abs(dx)), (innerHeight / 2 - 140) / Math.max(1, Math.abs(dy))); Ed.style.left = cx + dx * k + 'px'; Ed.style.top = clamp(cy + dy * k, 250, innerHeight - 120) + 'px'; Ed.classList.add('show'); Ed.onclick = () => { sfx('pop'); showSpot(t.x, t.z); }; }
}

// ---------------- the game loop ----------------
function updateMe(dt) {
  if (G.mini) { G.mini.update(dt); me.a.obj.position.set(me.x, me.y, me.z); me.a.obj.rotation.y = me.ry; return; }
  updateJob(dt); me.update(dt);
  if (!job || !job.go) {
    if (me.moving) me.a.play(G.ev && G.ev.chasing ? 'shoo' : me.run ? 'run' : 'walk');
    else if (me.cheer > 0) { me.cheer -= dt; me.a.play('cheer'); }
    else if (me.laughT > 0) { me.laughT -= dt; me.a.play('laugh'); }
    else me.a.play('idle');
  }
  me.a.update(dt);
}
function update(dt) {
  G.t += dt;
  if (G.state === 'play' || G.state === 'home') {
    updateMe(dt); updateMoti(dt); updateStick(dt); updateVillagers(dt); updateAnimals(dt); updateMango(dt); updateChest(dt); updateEvent(dt); updatePeacock(dt);
    if ((G.f2 = (G.f2 || 0) + 1) % 15 === 0) { updatePlots(false); if (G.state === 'play' && L.refreshOrders(S, now())) { questCard(); sfx('bell'); } questCard(); if (sel && sel.k.startsWith('plot') && G.f2 % 60 === 0) openBubble(sel); } else if (D.plots.some(V => V.pop < 1)) updatePlots(false);
    if (tapMark.visible) { tapMark.userData.t -= dt; tapMark.scale.setScalar(1 + (0.8 - tapMark.userData.t) * 0.8); tapMark.material.opacity = Math.max(0, tapMark.userData.t); if (tapMark.userData.t <= 0) tapMark.visible = false; }
    updateSays(dt); placeBubble(); updateHand(dt);
  }
  if (pondWater) pondWater.material.map.offset.set(G.t * 0.01, G.t * 0.007);
  for (const f of flags) { const p = f.geometry.attributes.position; if (!f.userData.base) f.userData.base = p.array.slice(); const b = f.userData.base; for (let j = 0; j < p.count; j++) p.setZ(j, Math.sin(G.t * 5 - b[j * 3] * 3) * 0.12 * b[j * 3]); p.needsUpdate = true; }
  for (const g of G.grow) { g.t += dt / g.dur; const k = Math.min(1, g.t); g.m.scale.set(1, Math.max(0.02, k < 0.85 ? k / 0.85 : 1 + Math.sin((k - 0.85) / 0.15 * PI) * 0.06), 1); if (g.sc && Math.random() < dt * 8) puff(_p.set(g.x + rnd(-3, 3), rnd(0.3, 3), g.z + rnd(-3, 3)), 2, 0xe8d8b8, { size: 0.7, speed: 1.2, life: 0.8, grav: -0.4 }); if (k >= 1) { g.done = true; g.m.scale.set(1, 1, 1); if (g.sc) { scene.remove(g.sc); confetti(g.x, g.z, 40); sfx('fanfare', 0.05); } } }
  G.grow = G.grow.filter(g => !g.done);
  if (G.state === 'play' && !G.mini && Math.random() < dt * 0.2) sfx('chirp');
  saveT -= dt; if (saveT <= 0 && G.state === 'play') { saveT = 8; save(); }
}
function updatePeacock(dt) { if (!peacock) return; const U = peacock.userData, d = Math.hypot(me.x - peacock.position.x, me.z - peacock.position.z), dance = d < 8; U.k = damp(U.k || 0, dance ? 1 : 0, 3, dt); U.set(U.k); if (dance) { U.ry = (U.ry || 0) + dt * 0.8; if (!U.seen) { U.seen = 1; popText('🦚 The peacock dances for you!', _p.set(peacock.position.x, 2.4, peacock.position.z), '#7ad8ff', 20, 1.6); sfx('chirp'); } } else if (d > 14) U.seen = 0; peacock.rotation.y = U.ry || 0; }
// ---------------- screens ----------------
function setScreen(s) { $('home').classList.toggle('hidden', s !== 'home'); $('hud').classList.toggle('hidden', s !== 'hud'); }
function refreshHome() { $('homeCoins').textContent = S.coins.toLocaleString(); $('homeName').innerHTML = `${S.name.toUpperCase()}<small>Level ${L.level(S)} · ${L.population(S)} villagers · ${S.done.length}/${QUESTS.length} missions</small>`; }
function play() {
  closeModal(); setScreen('hud'); G.state = 'play'; camS.x = me.x; camS.z = me.z - 1; camS.tx = camS.tz = null;
  hudRes(); questCard(); musicBase = 'day'; music('day');
  if (S.tutorial) { S.tutorial = 0; save(); const v = npcs.find(q => q.id === 'sarpanch'); setTimeout(() => { if (v) { v.x = me.x + 1.6; v.z = me.z - 2.2; v.stop(); v.spot = SPOTS.sarpanch[1]; v.t = 14; v.lookAtMe = 14; } openModal(`<div class="talk"><div class="face">👳</div><div><b>Sarpanch Ji</b> <span class="tip">Village Leader</span><p>Namaste, beta! Welcome to <b>${S.name}</b>! 🙏 Your grandfather's house is still here, but it needs love. The fields are wild and the well is broken.</p><p>Together we will make this the best village in the district! 💪</p><p class="tip">👆 <b>Tap</b> anything to do it · <b>drag</b> to look around · <b>pinch</b> to zoom · follow the yellow hand!</p></div></div><div class="row"><button class="btn green" id="cB">CHALO! LET'S GO!</button></div>`); $('cB').onclick = () => { sfx('pop'); closeModal(); }; sfx('talk', 0, { w: 'namaste', f0: 115, fk: 0.95 }); }, 700); }
}
function goHome() { closeModal(); endPlace(); endMini(); closeBubble(); G.state = 'home'; setScreen('home'); refreshHome(); music('title'); }
$('playB').onclick = () => { Audio.resume(); sfx('pop'); play(); };
$('newB').onclick = () => { sfx('pop'); openModal(`<h2>🌱 New Village?</h2><p>This starts again from the very beginning. Your current village (level ${L.level(S)}, ${S.buildings.length} buildings) will be lost.</p><div class="row"><button class="btn green" id="yB">START AGAIN</button><button class="btn small" id="cB">KEEP MY VILLAGE</button></div>`); $('yB').onclick = () => { sfx('pop'); S = L.newGame(); me.x = S.player.x; me.z = S.player.z; for (const [, m] of D.buildings) dyn.remove(m); D.buildings.clear(); for (const [, h] of herd) scene.remove(h.a.obj); herd.clear(); syncWorld(); save(); closeModal(); refreshHome(); }; $('cB').onclick = () => { sfx('pop'); closeModal(); }; };
$('profB').onclick = () => { sfx('pop'); openProfile(); };
$('setB').onclick = () => { sfx('pop'); settings(); };
onAdDone(() => { curMusic = ''; if (PF.set.music) music(G.state === 'home' ? 'title' : musicBase); });
window.onAppPause = () => { if (G.state === 'play') save(); Music.stop(); curMusic = ''; Audio.suspend(); };
window.onAppResume = () => { Audio.resume(); if (PF.set.music) music(G.state === 'home' ? 'title' : musicBase); };
window.onBack = () => { if (modalOpen()) { closeModal(); for (const v of npcs) v.talking = false; return 'stay'; } if (G.mini) { endMini(); return 'stay'; } if (build) { endPlace(); return 'stay'; } if (sel) { closeBubble(); return 'stay'; } if (G.state === 'play') { save(); goHome(); return 'stay'; } return 'exit'; };
document.addEventListener('pointerdown', () => { Audio.resume(); if (G.state === 'home') music('title'); }, { once: true });

// ---------------- boot ----------------
const t0 = performance.now();
loadBin('nature.glb.pak', (a, b) => { if (b) $('loading').textContent = `🌾 Loading… ${Math.min(99, Math.round(a / b * 100))}%`; }).then(async buf => {
  const N = (await new GLTFLoader().parseAsync(buf, '')).scene.getObjectByName('nature'); setKits(new THREE.Group(), N); P = {};
  buildStatic(); relocateBuildings(); syncWorld(); setupTargets(); makePlayer(); makeVillagers(); rebuildGrid();
  moti = new Mover(C.dog(), me.x + 2, me.z + 1.5, 6.5); moti.a.obj.scale.setScalar(1.55); moti.a.play('idle');
  peacock = lambertize(M.peacock()); peacock.position.set(LAY.peacock.x, 0, LAY.peacock.z); scene.add(peacock);
  chest = makeChest(); { const g = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 6, 0, PI * 2, 0, PI / 2), new THREE.MeshLambertMaterial({ color: 0x7a5232 })); g.scale.y = 0.35; g.visible = false; scene.add(g); trea.mound = g; }
  $('says').appendChild(ring);
  try { renderer.compile(scene, cam); } catch (e) { /* not needed */ }
  setScreen('home'); refreshHome(); $('loading').classList.add('hidden'); G.state = 'home';
  Music.warm(['title', 'day']);
  setTimeout(() => $('studio').classList.add('gone'), Q.get('fast') ? 0 : Math.max(1200, 2800 - (performance.now() - t0)));
  startLoop({ update, camera, active: () => G.state === 'play', frozen: () => G.state === 'load' });
  if (Q.get('play')) play();
}).catch(e => { $('loading').textContent = '⚠️ ' + e.message; console.error(e); });
window.__busy = () => !!job || jobs.length > 0; window.__S = () => S; window.__G = G; window.__L = L; window.__me = () => me; window.__tap = tap; window.__T = () => allTargets(); window.__open = k => { const t = allTargets().find(q => q.k === k); if (t) openBubble(t); return !!t; }; window.__camS = camS; window.__ev = k => startEvent(k); window.__fun = { startFishing, startCricket };
window.__place = (id, x, z, rot = 0) => { startPlace(id); build.fx = x; build.fz = z; build.rot = rot; placeGhost(); };
