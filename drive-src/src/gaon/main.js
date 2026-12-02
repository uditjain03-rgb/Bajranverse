// APNA GAON – Village Farming Simulator. By BajrangVerse Studios.
// Walk your village (joystick, or tap where to go), drive the tractor with a plough or a seed drill over your fields,
// harvest with the combine, take the bullock cart to the mandi, milk the cows at the dairy, collect eggs at the poultry
// farm, and help the villagers. Rules: logic.js (tested) · data.js · villagers: humans.js · animals: animals.js ·
// machines: vehicles.js · the map: village.js · buildings you place: models.js.
import * as THREE from 'three';
import { renderer, scene, cam, hemi, sun, rim, E, $, Q, PI, clamp, damp, rnd, pick, puff, popText, banner, startLoop, loadBin, setQuality, project } from '../common/engine.js';
import { flatBend, mergeStatic, setVertexLit } from '../common/gfx.js';
import { Audio } from '../common/audio.js';
import { Music } from '../common/music.js';
import { cloudTex } from '../common/sea.js';
import { setKits } from '../common/track.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makePrefs, openModal, closeModal, modalOpen, onAdDone, adReady, rewardAd, vibrate, settingsPanel } from '../common/ui.js';
import * as L from './logic.js';
import { ITEMS, CROPS, ANIMALS, BUILDINGS, BUILD_CATS, REPAIRS, NPCS, QUESTS, QUEST_CH, CHAPTERS, PEN_SIZE, xpFor } from './data.js';
import * as M from './models.js';
import * as C from './chars.js';
import * as H from './humans.js';
import * as A from './animals.js';
import * as V from './vehicles.js';
import { makeBuilding, randomStyle, cleanStyle, KINDS as HK, signMat, WALLS, TRIMS, OPTS } from './houses.js';
import { LAY, ROADS, PLOTS, TAKEN, BLOCKED, BOUND, around, markGrid, findPath, walkable, terrain, roadMesh, loadTextures, texMat, mudHut, brickHouse, charpai, haystack, strawStack, pole, tinShed, treeLayer, blobs, setSeed } from './village.js';

flatBend(); setVertexLit(false);
const PF = makePrefs('apnagaon_v1', { game: null, set: { sound: true, music: true, vib: true, hi: true } });
let S = L.deserialize(PF.game);
setQuality(PF.set.hi ? 2 : 0); Audio.setMuted(!PF.set.sound);
Music.config({ title: 'gaon_title', day: 'gaon_day', day2: 'gaon_day2', chill: 'gaon_chill', chaos: 'gaon_mela', duck: 'gaon_mela', parade: 'gaon_mela', mela: 'gaon_mela', win: 'bv_win' }, { gaon_title: 0.85, gaon_day: 0.6, gaon_day2: 0.6, gaon_chill: 0.5, gaon_mela: 0.75, bv_win: 0.85 });
let curMusic = '', musicBase = 'day';
const music = n => { if (!PF.set.music || !n) { Music.stop(); curMusic = ''; return; } Audio.resume(); if (n === curMusic) return; curMusic = n; Music.play(n); };
const sfx = (n, d, a) => { if (PF.set.sound) Audio.sfx(n, d, a); };
const vib = ms => vibrate(PF, ms);
const now = () => Date.now();
const _p = new THREE.Vector3(), _q = new THREE.Vector3();
const dampA = (a, b, k, dt) => { const d = ((b - a + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI; return a + d * (1 - Math.exp(-k * dt)); };
let saveT = 0;
const G = { state: 'load', t: 0, grow: [], mini: null, ev: null, evT: 60, leaving: [] };
function save() { if (!me) return; S.player.x = me.x; S.player.z = me.z; S.player.ry = me.ry; PF.game = JSON.parse(L.serialize(S)); PF.save(); }

// ---------------- light: warm afternoon sun with soft shadows ----------------
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMappingExposure = 1.32;
hemi.color.set(0xffffff); hemi.groundColor.set(0xd8d0b0); hemi.intensity = 2.1; sun.color.set(0xfff6e8); sun.intensity = 2.9; sun.shadow.intensity = 0.45;
// soft sky light on people and machines (no dark faces)
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55; pm.dispose(); } sun.castShadow = true; rim.intensity = 0.3;
function shadowSize() { const s = PF.set.hi ? 2048 : 1024; sun.shadow.mapSize.set(s, s); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
shadowSize(); Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 120 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
const lamb = new Map();
function lambertize(root, cast = true, recv = true) { root.traverse(o => { if (!o.isMesh) return; o.castShadow = cast; o.receiveShadow = recv; const f = m => { if (!m || !m.isMeshStandardMaterial) return m; let n = lamb.get(m); if (!n) { n = new THREE.MeshLambertMaterial({ color: m.color, map: m.map, vertexColors: m.vertexColors, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, emissive: m.emissive, emissiveMap: m.emissiveMap }); n.userData = m.userData; lamb.set(m, n); } return n; }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); }); return root; }

// ---------------- building the village ----------------
const world = new THREE.Group(); scene.add(world);
const dyn = new THREE.Group(); scene.add(dyn);
const colliders = [], flags = [];
function put(o, x, z, ry = 0, coll, parent = world) { o.position.set(x, 0, z); o.rotation.y = ry; parent.add(o); if (coll) colliders.push(coll); return o; }
const ROOFS = []; function roof(w, d, h, x, z) { ROOFS.push({ x0: x - w / 2 - 0.8, x1: x + w / 2 + 0.8, z0: z - d / 2 - 1, z1: z + d / 2 + 1, h }); }
const rot = (w, d, ry) => Math.abs(Math.sin(ry)) > 0.7 ? [d, w] : [w, d];
let sky = null, pondWater = null, gateObj = null, mangoFruit = [];
const TREES = {}, treeSpots = {};
function treeAt(kind, x, z, s = 1, block = true) { (treeSpots[kind] = treeSpots[kind] || []).push([x, z, s]); if (block) { colliders.push({ x, z, r: 0.5 * s }); BLOCKED.push(around(x, z, 3, 3, 'A tree is here')); } }
function groundY(x, z) {
  const c = LAY.chaupal; if (Math.hypot(x - c.x, z - c.z) < 8.2) return 0.25;
  const j = LAY.jetty; if (Math.abs(x - j.x) < 1.2 && Math.abs(z - j.z) < 3.1) return 0.53;
  for (const [fx, fz] of LAY.fields) { const w = LAY.fieldW / 2, d = LAY.fieldD / 2, ax = Math.abs(x - fx), az = Math.abs(z - fz); if (ax < w + 0.8 && az < d + 0.8 && (ax > w || az > d)) return 0.3; }
  return 0;
}
const onPlot = (x, z, m = 1) => PLOTS.some(P => Math.abs(x - P.x) < P.w / 2 + m && Math.abs(z - P.z) < P.d / 2 + m);
const freeAt = (x, z, m) => !BLOCKED.some(b => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m);
const freeRect = (x, z, w, d, m = 0.3) => !BLOCKED.some(b => x + w / 2 + m > b.x0 && x - w / 2 - m < b.x1 && z + d / 2 + m > b.z0 && z - d / 2 - m < b.z1);
function buildVillage() {
  setSeed(5);
  scene.add(terrain());
  for (const r of ROADS) world.add(roadMesh(r, r.pakka ? 0.04 : 0.03));
  // the chaupal: a stone platform round the big old tree, charpais, the temple and the well
  { const c = LAY.chaupal, pl = new THREE.Mesh(new THREE.CylinderGeometry(8, 8.3, 0.25, 32), texMat('stone', 0xd8d0c0)); pl.position.set(c.x, 0.12, c.z); pl.receiveShadow = true; world.add(pl); const ch = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.7, 24), texMat('stone', 0xc8b8a0)); ch.position.set(LAY.bigTree.x, 0.35, LAY.bigTree.z); ch.castShadow = ch.receiveShadow = true; world.add(ch); colliders.push({ x: LAY.bigTree.x, z: LAY.bigTree.z, r: 3.2 }); treeAt('jacaranda_tree', LAY.bigTree.x, LAY.bigTree.z, 0.85, false); }
  for (const [x, z, r] of [[-1, 13.5, 0.2], [3.5, 7, 1.4], [-8, 16, 0.5]]) put(charpai(), x, z, r);
  { const t = put(lambertize(M.shrine()), LAY.temple.x, LAY.temple.z, 0, around(LAY.temple.x, LAY.temple.z, 6, 6)); t.scale.setScalar(2.6); const st = new THREE.Mesh(new THREE.BoxGeometry(9, 0.5, 9), texMat('stone', 0xe8e0d0)); st.position.set(LAY.temple.x, 0.25, LAY.temple.z); world.add(st); }
  { const g0 = LAY.gurudwara, g = new THREE.Group(), wm = texMat('plaster', 0xffffff), gold = new THREE.MeshStandardMaterial({ color: 0xffc040, metalness: 0.6, roughness: 0.3, emissive: 0x8a5a00 });
    const B = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); };
    B(9, 0.5, 9, texMat('stone', 0xe8e0d0), 0, 0.25, 0); B(7, 4.5, 7, wm, 0, 2.75, 0); B(7.4, 0.3, 7.4, texMat('plaster', 0xf4e8c0), 0, 5.1, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.2, 24, 14, 0, PI * 2, 0, PI * 0.62), gold); dome.position.set(0, 5.2, 0); g.add(dome); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.25, 1.4, 10), gold); tip.position.set(0, 8.1, 0); g.add(tip);
    for (const [x, z] of [[-3.2, -3.2], [3.2, -3.2], [-3.2, 3.2], [3.2, 3.2]]) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8, 0, PI * 2, 0, PI / 2), gold); d.position.set(x, 5.25, z); g.add(d); }
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.6), new THREE.MeshLambertMaterial({ color: 0x3a6ab0 })); door.position.set(0, 1.8, 3.51); g.add(door);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 12, 8), new THREE.MeshLambertMaterial({ color: 0xff8a1a })); pole.position.set(4.4, 6, 4.4); g.add(pole);
    const fl = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.8, -0.6), new THREE.Vector2(0, -1.2)])), new THREE.MeshLambertMaterial({ color: 0xff8a1a, side: THREE.DoubleSide })); fl.position.set(4.45, 11.8, 4.4); g.add(fl);
    g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); put(g, g0.x, g0.z, PI, around(g0.x, g0.z, 7.6, 7.6)); }
  // the village's own houses stand on most plots; the rest are 'khaali plots' with a board, ready for you to build
  let n = 0; const vr = () => rnd(0, 1), FREE = new Set(['h21', 'h26', 'h36', 'h37', 'h45', 'h16', 'h8', 'h53', 's1', 's2', 's3', 's4', 's8', 'b1', 'b2', 'b3', 'b4']);
  TAKEN.add('h31'); TAKEN.add('h32');   // your home and the mango garden
  PLOTS.forEach((P, k) => {
    if (TAKEN.has(P.id) || P.kind !== 'home') return; const free = FREE.has(P.id) || (k * 37 + 11) % 100 < 30; if (free) return;
    TAKEN.add(P.id); const u = vr(), kind = u < 0.22 ? 'mud_house' : u < 0.6 ? 'brick_house' : u < 0.92 ? 'kothi' : 'haveli', h = makeBuilding(kind, randomStyle(kind, vr)), ry = -P.rot * PI / 2, [w, d] = h.userData.size;
    put(h, P.x, P.z, ry); const [cw, cd] = rot(w, d, ry); colliders.push(around(P.x, P.z, cw - 0.2, cd - 0.2)); n++;
    const fx = P.x + Math.sin(ry) * (d / 2 + 1.6), fz = P.z + Math.cos(ry) * (d / 2 + 1.6), tx = Math.cos(ry), tz = -Math.sin(ry);
    if (vr() < 0.4) put(charpai(), fx + tx * 3, fz + tz * 3, ry + PI / 2 + rnd(-0.3, 0.3));
    if (vr() < 0.25) decorCows.push([fx - tx * 3.5, fz - tz * 3.5, ry + PI / 2]);
  });
  for (const P of PLOTS) if (TAKEN.has(P.id)) BLOCKED.push(around(P.x, P.z, P.w, P.d, P.kind === 'home' ? "A villager's home" : 'Taken'));
  // the khaali plots: four pegs with a rope and a board
  for (const P of PLOTS) { if (TAKEN.has(P.id)) continue; const g = new THREE.Group(), pm = texMat('wood', 0xb08050), hw = P.w / 2 - 0.6, hd = P.d / 2 - 0.6;
    for (const [x, z] of [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]]) { const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.7, 6), pm); p2.position.set(x, 0.35, z); g.add(p2); }
    const rope = new THREE.LineBasicMaterial({ color: 0xf4e8c0 }); g.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => new THREE.Vector3(x, 0.6, z))), rope));
    const bd = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9), signMat('KHAALI PLOT', `प्लॉट ${P.id.toUpperCase()}`, '#c8402a')); bd.position.set(0, 1.4, hd + 0.4); const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 6), pm); post.position.set(0, 0.7, hd + 0.38); g.add(bd, post);
    put(g, P.x, P.z, -P.rot * PI / 2); P.sign = g; }
  console.log('houses', n, 'free plots', PLOTS.filter(P => !TAKEN.has(P.id)).length);
  // the player's ancestral house, the well (built in syncWorld), the mango tree
  colliders.push(around(LAY.house.x, LAY.house.z, 10.4, 8.4), around(LAY.well.x, LAY.well.z, 2.6, 2.6));
  treeAt('island_tree_02', LAY.mango.x, LAY.mango.z, 1.7);
  for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2, r = rnd(2.2, 3.4), m = lambertize(M.mango()); m.scale.setScalar(1.6); m.position.set(LAY.mango.x + Math.cos(a) * r, rnd(3.2, 4.6), LAY.mango.z + Math.sin(a) * r * 0.7); scene.add(m); mangoFruit.push(m); }
  // the market: Mohan's stall, the kirana, the mandi sheds with grain sacks
  put(lambertize(M.stall()), LAY.stall.x, LAY.stall.z, PI / 2, around(LAY.stall.x, LAY.stall.z, 1.8, 3.8));
  put(makeBuilding('kirana', randomStyle('kirana', () => 0.15)), LAY.kirana.x, LAY.kirana.z, PI / 2, around(LAY.kirana.x, LAY.kirana.z, 7, 7));
  { const m = LAY.mandi; put(tinShed(16, 8, 3.4, 0x8a9aa8), m.x, m.z, 0); roof(16, 8, 3.4, m.x, m.z); for (let i = 0; i < 18; i++) { const s = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.5, 4, 8), texMat('thatch', 0xe8dcc0)); s.rotation.z = PI / 2; s.position.set(m.x - 6 + (i % 6) * 1.3, 0.35 + Math.floor(i / 6) * 0.55, m.z - 1.5 + (Math.floor(i / 6) % 2) * 0.3); s.castShadow = true; world.add(s); } colliders.push(around(m.x - 2.6, m.z - 1.4, 8, 2)); const sg = M.sign('KRISHI MANDI', 6, 1.2, '#1a6a2a', '#fff', 'कृषि मंडी'); sg.position.set(m.x, 4.2, m.z + 4.2); world.add(sg); }
  // the dairy farm: a tin shed with troughs; the poultry farm: a long shed with wire walls
  { const d = LAY.dairy; put(tinShed(d.w, d.d, 3.3, 0x9aa4ac), d.x, d.z, 0); roof(d.w, d.d, 3.3, d.x, d.z); { const tr2 = new THREE.Mesh(new THREE.BoxGeometry(d.w - 2, 0.5, 0.8), texMat('stone', 0xb8b0a0)); tr2.position.set(d.x, 0.25, d.z - d.d / 2 + 1); tr2.castShadow = tr2.receiveShadow = true; world.add(tr2); } put(strawStack(4, 2.5), d.x + d.w / 2 + 3, d.z - 3, 0, around(d.x + d.w / 2 + 3, d.z - 3, 4, 2.5)); colliders.push(around(d.x, d.z - d.d / 2 + 1, d.w - 2, 0.9)); for (const sx of [-1, 1]) colliders.push(around(d.x + sx * (d.w / 2), d.z, 0.4, d.d)); const sg = M.sign('DUDH DAIRY', 4.4, 1, '#ffffff', '#1a4a9a', 'दूध डेयरी'); sg.position.set(d.x, 3.9, d.z + d.d / 2 + 0.7); world.add(sg); }
  { const p = LAY.poultry; put(tinShed(p.w, p.d, 2.6, 0xa8b0b8), p.x, p.z, 0); roof(p.w, p.d, 2.6, p.x, p.z); const wall = new THREE.Mesh(new THREE.BoxGeometry(p.w, 0.7, 0.2), texMat('brick', 0xffffff)); for (const sz of [-1, 1]) { const w2 = wall.clone(); w2.position.set(p.x, 0.35, p.z + sz * p.d / 2); w2.castShadow = w2.receiveShadow = true; world.add(w2); } for (let i = 0; i <= p.w; i += 0.3) for (const sz of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.7, 0.02), texMat('stone', 0x9a9a9a)); b.position.set(p.x - p.w / 2 + i, 1.55, p.z + sz * p.d / 2); world.add(b); } colliders.push(around(p.x, p.z, p.w + 0.4, p.d + 0.4)); const sg = M.sign('POULTRY FARM', 4.4, 1, '#ffd23f', '#3a2410'); sg.position.set(p.x, 3.3, p.z + p.d / 2 + 0.6); world.add(sg); }
  // the dairy collection centre (where milk sells best)
  put(makeBuilding('milk', randomStyle('milk', () => 0.6)), LAY.dairyShop.x, LAY.dairyShop.z, PI / 2, around(LAY.dairyShop.x, LAY.dairyShop.z, 7.4, 7.4));
  // the pond with ghat steps and a jetty; buffaloes wallow in it
  { const pd = put(lambertize(M.pond(LAY.pond.r)), LAY.pond.x, LAY.pond.z, 0, { x: LAY.pond.x, z: LAY.pond.z, r: LAY.pond.r - 0.3 }); pondWater = pd.userData.water; put(lambertize(M.jetty()), LAY.jetty.x, LAY.jetty.z); }
  // the tube-well (a small pump house) and the water channel along the fields
  { const t = LAY.tubewell, h = brickHouse({ w: 4, d: 3.5 }); put(h, t.x, t.z, 0, around(t.x, t.z, 4.5, 4)); const ch = new THREE.Mesh(new THREE.BoxGeometry(9, 0.25, 0.8), texMat('stone', 0xb8b0a0)); ch.position.set(t.x - 6.5, 0.12, t.z); ch.receiveShadow = true; world.add(ch); waterJet = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.8, 8), new THREE.MeshLambertMaterial({ color: 0x9ad8ff, transparent: true, opacity: 0.8 })); waterJet.position.set(t.x, 0.6, t.z - 2.2); waterJet.rotation.x = 1.2; waterJet.visible = false; scene.add(waterJet); }
  // fields: raised mud bunds round each field, a scarecrow in some
  LAY.fields.forEach(([x, z], i) => { const w = LAY.fieldW, d = LAY.fieldD, bm = texMat('dirt', 0xb89870); for (const [bx, bz, bw, bd] of [[x, z - d / 2 - 0.4, w + 1.6, 0.8], [x, z + d / 2 + 0.4, w + 1.6, 0.8], [x - w / 2 - 0.4, z, 0.8, d], [x + w / 2 + 0.4, z, 0.8, d]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.35, bd), bm); b.position.set(bx, 0.12, bz); b.receiveShadow = true; world.add(b); } if (i % 2 === 0) { const sc = C.villager({ top: 0x6a6a8a, topLen: 'shirt', bottom: 'pyjama', bot: 0x4a3a2a, hat: 'topi', hatCol: 0xf4f0e8 }); const g = sc.obj; g.position.set(x + w / 2 - 2, 0.6, z - d / 2 + 2); sc.set && 0; sc.update(0.1); g.traverse(q => { if (q.isMesh) q.castShadow = true; }); world.add(g); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 5), texMat('wood', 0x8a6a4a)); st.position.set(x + w / 2 - 2, 0.3, z - d / 2 + 2); world.add(st); } });
  // the canal (nehar) with stone banks and three little bridges; you can only cross on a bridge
  { const z = LAY.canal.z, wat = new THREE.Mesh(new THREE.PlaneGeometry(256, 2.6), new THREE.MeshLambertMaterial({ color: 0x4a9ad0, transparent: true, opacity: 0.9 })); wat.rotation.x = -PI / 2; wat.position.set(0, 0.06, z); world.add(wat);
    for (const sz of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(256, 0.35, 0.5), texMat('stone', 0xc8c0b0)); b.position.set(0, 0.17, z + sz * 1.5); world.add(b); }
    const gaps = [0, -60, 60]; let x0 = BOUND.x0; for (const gx of [...gaps].sort((a, b) => a - b)) { colliders.push({ x0, x1: gx - 4.2, z0: z - 1.6, z1: z + 1.6 }); x0 = gx + 4.2; const br = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.3, 4.4), texMat('stone', 0xd8d0c0)); br.position.set(gx, 0.3, z); world.add(br); for (const sx of [-1, 1]) { const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.6, 4.4), texMat('plaster', 0xf4f0e8)); r2.position.set(gx + sx * 4.2, 0.7, z); world.add(r2); colliders.push(around(gx + sx * 4.2, z, 0.3, 4.4)); } } colliders.push({ x0, x1: BOUND.x1, z0: z - 1.6, z1: z + 1.6 }); }
  // the tree school: Masterji teaches under a neem tree until you build a real school
  { const s0 = LAY.school; treeAt('island_tree_01', s0.x, s0.z - 3, 1.6); const bb = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 0.1), new THREE.MeshLambertMaterial({ color: 0x1a3a2a })); bb.position.set(s0.x, 1.5, s0.z - 5.5); world.add(bb); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.4), new THREE.MeshLambertMaterial({ color: [0xd84a2a, 0x2a8ad8, 0xe8b020, 0x3a9a4a][i] })); m.rotation.x = -PI / 2; m.position.set(s0.x - 2.4 + i * 1.6, 0.03, s0.z - 1); world.add(m); } }
  // the wood pile and the quarry, the school, the machine shed and the village gate on the pakka road
  put(lambertize(M.woodPile()), LAY.wood.x, LAY.wood.z, 0, around(LAY.wood.x, LAY.wood.z, 4, 2.6)); put(lambertize(M.quarry()), LAY.quarry.x, LAY.quarry.z, 0, around(LAY.quarry.x, LAY.quarry.z, 8, 5.5));
  put(tinShed(12, 9, 3.6, 0x7a8a9a), LAY.garage.x, LAY.garage.z, 0); roof(12, 9, 3.6, LAY.garage.x, LAY.garage.z);
  gateObj = put(lambertize(M.gate(S.name)), LAY.gate.x, LAY.gate.z, 0, null, scene); gateObj.userData.name = S.name; colliders.push(around(LAY.gate.x - 4.4, LAY.gate.z, 1.3, 1.3), around(LAY.gate.x + 4.4, LAY.gate.z, 1.3, 1.3));
  { const c = LAY.cricket, pitch = roadMesh({ pts: [[c.bat[0] - 2, c.z], [c.bowl[0] + 2, c.z]], w: 2.6 }, 0.05); world.add(pitch); for (const x of [c.bat[0] - 1, c.bowl[0] + 0.6]) { const st = lambertize(M.stumps()); st.position.set(x, 0, c.z); st.rotation.y = PI / 2; world.add(st); } }
  // electricity poles along the pakka road and the main lane, with sagging wires
  { const ps = []; for (let x = -120; x <= 120; x += 24) ps.push([x, 79.2]); for (let z = 62; z >= -46; z -= 18) ps.push([5.2, z]); for (const [x, z] of ps) { put(pole(), x, z, 0, { x, z, r: 0.2 }); } const wm = new THREE.LineBasicMaterial({ color: 0x2a2a2a }); for (const line of [ps.slice(0, 11), ps.slice(11)]) for (let i = 0; i < line.length - 1; i++) { const [a, b] = [line[i], line[i + 1]], pts = []; for (let k = 0; k <= 10; k++) { const t = k / 10; pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * t, 6.7 - Math.sin(t * PI) * 0.6, a[1] + (b[1] - a[1]) * t)); } world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wm)); } }
  // trees: groves round the village, rows along the lanes, a few by the houses (photo-real impostors)
  setSeed(17); const kinds = ['island_tree_01', 'island_tree_03', 'tree_small_02', 'island_tree_02'];
  for (let i = 0; i < 1100; i++) { const x = rnd(-170, 170), z = rnd(-150, 130), inside = x > BOUND.x0 && x < BOUND.x1 && z > BOUND.z0 && z < BOUND.z1; if (inside && Math.random() < 0.55) continue; if (!freeAt(x, z, inside ? 3 : 1) || onPlot(x, z, 2)) continue; treeAt(pick(kinds), x, z, rnd(1.2, 2.0), inside); }
  for (let i = 0; i < 80; i++) { const x = rnd(-170, 170), z = rnd(-150, 130); if (x > BOUND.x0 - 3 && x < BOUND.x1 + 3 && z > BOUND.z0 - 3 && z < BOUND.z1 + 3) continue; treeAt('jacaranda_tree', x, z, rnd(0.5, 0.75), false); }
  for (let i = 0; i < 220; i++) { const x = rnd(BOUND.x0 + 2, BOUND.x1 - 2), z = rnd(BOUND.z0 + 2, BOUND.z1 - 2); if (!freeAt(x, z, 1) || onPlot(x, z, 0.5)) continue; treeAt(Math.random() < 0.5 ? 'shrub_01' : 'shrub_02', x, z, rnd(0.8, 1.3), false); }
  world.traverse(o => { if (o.userData.flag) flags.push(o.userData.flag); });
  mergeStatic(world); world.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // the sky
  const sg = new THREE.SphereGeometry(400, 24, 12), sp = sg.attributes.position, sc = new Float32Array(sp.count * 3);
  for (let i = 0; i < sp.count; i++) { const k = clamp(sp.getY(i) / 400, 0, 1); const c = new THREE.Color(0xb8e0ff).lerp(new THREE.Color(0x2a80ea), Math.pow(k, 0.45)); sc.set([c.r, c.g, c.b], i * 3); }
  sg.setAttribute('color', new THREE.BufferAttribute(sc, 3)); sky = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); sky.material.userData.flat = true; sky.renderOrder = -2; scene.add(sky);
  for (let i = 0; i < 16; i++) { const m = new THREE.SpriteMaterial({ map: cloudTex, fog: false, depthWrite: false, transparent: true, opacity: 0.95 }); m.userData.flat = true; const c = new THREE.Sprite(m), a = rnd(0, PI * 2), d = rnd(220, 300); c.position.set(Math.cos(a) * d, rnd(60, 120), Math.sin(a) * d); const w = rnd(110, 180); c.scale.set(w, w * 0.45, 1); c.renderOrder = -1; sky.add(c); }
  scene.fog = new THREE.Fog(0xc4e4fa, 130, 380); renderer.setClearColor(0xc4e4fa);
}
let waterJet = null; const decorCows = [];
function plantTrees(texs, meta) { const all = []; for (const [k, list] of Object.entries(treeSpots)) { if (!texs[k]) continue; scene.add(treeLayer(k, texs[k], meta[k], list, scene)); for (const [x, z, s] of list) if (!k.startsWith('shrub')) all.push([x, z, meta[k].r * s * 0.8]); } const b = blobs(all); scene.add(b); }

// ---------------- the fields: soil you can plough, sow and harvest (by hand or with machines) ----------------
// each field: a base (its state), an overlay showing the work in progress (painted where the machine passes), the crop
const FIELDS = [];
const CW = 1.15;   // crop spacing
function makeFields() {
  LAY.fields.forEach(([x, z], i) => {
    const w = LAY.fieldW, d = LAY.fieldD, g = new THREE.Group(); g.position.set(x, 0, z); dyn.add(g);
    const base = new THREE.Mesh(planeUV(w, d), texMat('soil', 0xffffff)); base.rotation.x = -PI / 2; base.position.y = 0.06; base.receiveShadow = true; g.add(base);
    const can = document.createElement('canvas'); can.width = 64; can.height = 40; const ctx = can.getContext('2d'); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 64, 40); const mask = new THREE.CanvasTexture(can);
    const over = new THREE.Mesh(planeUV(w, d), new THREE.MeshLambertMaterial({ map: null, transparent: true, alphaMap: mask, depthWrite: false })); over.rotation.x = -PI / 2; over.position.y = 0.075; over.receiveShadow = true; over.visible = false; g.add(over);
    const weeds = new THREE.Group(); for (let k = 0; k < 6; k++) { const wd = lambertize(M.weeds(8)); wd.position.set(-w / 2 + 4.3 + (k % 3) * 8.7, 0, -d / 2 + 4 + Math.floor(k / 3) * 8); weeds.add(wd); } g.add(weeds);
    const nx = Math.floor(w / CW), nz = Math.floor(d / CW), cover = new Uint8Array(nx * nz);
    FIELDS.push({ i, x, z, w, d, g, base, over, can, ctx, mask, weeds, nx, nz, cover, im: null, key: '', work: null });
  });
}
function planeUV(w, d) { const g = new THREE.PlaneGeometry(w, d); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 3, uv.getY(i) * d / 3); return g; }
const cropGeo = {}; const geoOf = (c, s) => cropGeo[c + s] || (cropGeo[c + s] = M.cropPlant(c, s)); const cropMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const _m4 = new THREE.Matrix4(), _qt = new THREE.Quaternion(), _sc = new THREE.Vector3();
function updateFields(force) {
  const t = now();
  S.plots.forEach((p, i) => {
    const F = FIELDS[i]; if (!F) return; const st = L.cropStage(p, t), key = p.st + (p.crop || '') + st + (p.wateredAt ? 'w' : '');
    F.weeds.visible = p.st === 'weeds';
    if (force || F.key !== key) {
      F.key = key; F.base.material = p.st === 'weeds' ? texMat('grass2', 0xb8b890) : texMat('soil', p.st === 'planted' && p.wateredAt ? 0x9a8a80 : 0xffffff);
      if (F.im) { F.g.remove(F.im); F.im = null; }
      if (p.st === 'planted') { const im = new THREE.InstancedMesh(geoOf(p.crop, st), cropMat, F.nx * F.nz); let k = 0; for (let a = 0; a < F.nx; a++) for (let b = 0; b < F.nz; b++) { _qt.setFromAxisAngle(_p.set(0, 1, 0), (a * 7 + b) * 1.7); const s = F.cover[a * F.nz + b] && F.work === 'harvest' ? 0.001 : 1.7; im.setMatrixAt(k++, _m4.compose(_q.set(-F.w / 2 + CW / 2 + a * CW + ((b * 13) % 5) * 0.05, 0.06, -F.d / 2 + CW / 2 + b * CW), _qt, _sc.setScalar(s))); } im.castShadow = true; im.receiveShadow = true; F.g.add(im); F.im = im; }
    }
    if (L.plotAction(p, t) === 'harvest' && Math.random() < 0.06) puff(_p.set(F.x + rnd(-F.w / 2, F.w / 2), 1.4, F.z + rnd(-F.d / 2, F.d / 2)), 1, 0xffe066, { star: true, add: true, size: 0.5, speed: 0.6, life: 0.8, grav: -1 });
  });
}
// what a machine does to a field: plough (weeds → cleared soil), sow (soil → crop), harvest (ripe crop → stubble)
// a field done fast earns stars and a bonus (driving yourself is faster than AUTO)
function fieldStars(F) {
  const sec = Math.round(G.t - (F.t0 || G.t)), st = sec <= 45 ? 3 : sec <= 75 ? 2 : 1, bonus = [0, 5, 15, 30][st];
  setTimeout(() => { banner('⭐'.repeat(st) + '☆'.repeat(3 - st), `Field ${F.i + 1} done in ${sec}s · bonus 🪙${bonus}${st < 3 ? ' · drive faster for ⭐⭐⭐!' : ' · Shabash!'}`, 2.6); const r = after(L.found(S, 'fieldbonus', { coins: bonus }, 3 * st)); if (r.ok) { rewardFly({ coins: bonus }, F.x, F.z); sfx(st === 3 ? 'fanfare' : 'coins'); } }, 1400);
}
function fieldAt(x, z) { return FIELDS.find(F => Math.abs(x - F.x) < F.w / 2 && Math.abs(z - F.z) < F.d / 2); }
function workField(F, kind, x, z, width) {
  const p = S.plots[F.i], a = L.plotAction(p, now()), ok = kind === 'plough' ? a === 'clear' : kind === 'seeder' ? a === 'plant' : kind === 'harvest' ? a === 'harvest' : false;
  if (!ok) { if (!F.warnT || G.t - F.warnT > 4) { F.warnT = G.t; const why = kind === 'plough' ? (a === 'plant' ? 'Already ploughed! Use the 🌱 seed drill' : 'Nothing to plough here') : kind === 'seeder' ? (a === 'clear' ? 'Plough it first! 🚜' : 'This field is not empty') : (a === 'growing' || a === 'water' ? 'Not ripe yet ⏳' : 'Nothing to harvest'); popText(why, _p.set(x, 2.5, z), '#ffe0a0', 20, 1.4); } return; }
  if (F.work !== kind) { F.work = kind; F.t0 = G.t; F.cover.fill(0); F.ctx.fillStyle = '#000'; F.ctx.fillRect(0, 0, 64, 40); F.over.material.map = kind === 'plough' ? texMat('soil').map : kind === 'seeder' ? texMat('soil').map : texMat('dry').map; F.over.material.color.set(kind === 'seeder' ? 0x7a6a5a : kind === 'harvest' ? 0xd8c890 : 0xffffff); F.over.material.normalMap = texMat(kind === 'harvest' ? 'dry' : 'soil').normalMap; F.over.material.needsUpdate = true; F.over.visible = true; }
  const lx = x - F.x + F.w / 2, lz = z - F.z + F.d / 2;
  F.ctx.fillStyle = '#fff'; F.ctx.beginPath(); F.ctx.arc(lx / F.w * 64, lz / F.d * 40, width / 2 / F.w * 64, 0, 7); F.ctx.fill(); F.mask.needsUpdate = true;
  let changed = false; for (let a = 0; a < F.nx; a++) for (let b = 0; b < F.nz; b++) { const cx = CW / 2 + a * CW, cz = CW / 2 + b * CW; if (!F.cover[a * F.nz + b] && Math.hypot(cx - lx, cz - lz) < width / 2 + 0.3) { F.cover[a * F.nz + b] = 1; changed = true; if (kind === 'harvest' && F.im) { F.im.setMatrixAt(a * F.nz + b, _m4.compose(_q.set(0, -9, 0), _qt.identity(), _sc.setScalar(0.001))); F.im.instanceMatrix.needsUpdate = true; } } }
  if (Math.random() < 0.5) puff(_p.set(x + rnd(-1, 1), 0.4, z + rnd(-1, 1)), 2, kind === 'harvest' ? 0xe8c860 : 0x8a6a4a, { size: 0.6, speed: 1.2, life: 0.9, grav: -0.3 });
  if (!changed) return;
  let c = 0; for (const v of F.cover) c += v; const k = c / F.cover.length; F.prog = k;
  if (k >= 0.82) { F.work = null; F.over.visible = false; F.cover.fill(0);
    if (kind === 'plough') { const r = after(L.clearPlot(S, F.i), '🚜 Field ploughed!', _p.set(F.x, 3, F.z)); if (r.ok) { rewardFly({ wood: 1, stone: 1 }, F.x, F.z); confetti(F.x, F.z, 20); after(L.event(S, 'tractor')); fieldStars(F); } }
    if (kind === 'seeder') { const crop = veh && veh.crop || 'wheat'; const r = after(L.plant(S, F.i, crop, now()), `🌱 ${CROPS[crop].name} sown! Now water it 💧`, _p.set(F.x, 3, F.z)); if (r.ok) { confetti(F.x, F.z, 20); after(L.event(S, 'tractor')); fieldStars(F); } }
    if (kind === 'harvest') { const r = after(L.harvest(S, F.i, now()), null, _p.set(F.x, 3, F.z)); if (r.ok) { popText(`+${r.got.n} ${ITEMS[r.got.item].ico} ${ITEMS[r.got.item].name}`, _p.set(F.x, 3, F.z), '#ffe066', 30, 1.4); sfx('coins'); rewardFly({ [r.got.item]: r.got.n, fodder: 1 }, F.x, F.z); confetti(F.x, F.z, 40); after(L.event(S, 'combine')); fieldStars(F); } }
    updateFields(true); sfx('fanfare', 0.05); vib(40);
  }
}

// ---------------- the parts that change: house, well, placed buildings ----------------
const D = { house: null, well: null, buildings: new Map() };
const HOME_STYLE = { wall: '#f7d36b', trim: '#7a1a2a', pattern: 'mandana', win: 'arched', winCol: '#1a5a3a', door: 'arch', doorCol: '#7a1a2a', roof: 'flat', extras: ['pots', 'tank'] };
function buildModel(id, style) { if (HK[id]) { const g = makeBuilding(id, style || randomStyle(id, () => 0.5)); g.userData.styleKey = JSON.stringify(style || null); return g; } const m = M.BUILD_MODELS[id](), B = BUILDINGS[id], fw = B.w * 2 - 0.4, fd = B.d * 2 - 0.4, bb = new THREE.Box3().setFromObject(m); const w = bb.max.x - bb.min.x, d = bb.max.z - bb.min.z, k = Math.min(1, fw / Math.max(0.1, w), fd / Math.max(0.1, d)); const g = new THREE.Group(); m.scale.multiplyScalar(k); m.position.set(-(bb.min.x + bb.max.x) / 2 * k, 0, -(bb.min.z + bb.max.z) / 2 * k); g.add(m); return lambertize(g); }
function syncWorld() {
  { const key = S.house + JSON.stringify(S.homeStyle || null); if (!D.house || D.house.userData.r !== key) { if (D.house) dyn.remove(D.house); D.house = S.house ? makeBuilding('home', S.homeStyle || HOME_STYLE) : lambertize(M.ancestralHouse(true)); D.house.userData.r = key; D.house.position.set(LAY.house.x, 0, LAY.house.z); D.house.rotation.y = PI; dyn.add(D.house); } }
  if (!D.well || D.well.userData.r !== S.well) { if (D.well) dyn.remove(D.well); D.well = lambertize(M.well(!S.well)); D.well.userData.r = S.well; D.well.position.set(LAY.well.x, 0, LAY.well.z); dyn.add(D.well); }
  const keep = new Set();
  for (const b of S.buildings) { keep.add(b.uid); const old = D.buildings.get(b.uid); if (old && old.userData.styleKey !== undefined && old.userData.styleKey !== JSON.stringify(b.style || null)) { dyn.remove(old); D.buildings.delete(b.uid); } if (!D.buildings.has(b.uid)) { const m = buildModel(b.id, b.style); m.position.set(b.x, 0, b.z); m.rotation.y = -b.rot * PI / 2; m.traverse(q => { if (q.userData.flag) flags.push(q.userData.flag); }); dyn.add(m); D.buildings.set(b.uid, m); } }
  for (const [uid, m] of D.buildings) if (!keep.has(uid)) { dyn.remove(m); D.buildings.delete(uid); }
  if (gateObj && gateObj.userData.name !== S.name) { scene.remove(gateObj); gateObj = lambertize(M.gate(S.name)); gateObj.userData.name = S.name; gateObj.position.set(LAY.gate.x, 0, LAY.gate.z); scene.add(gateObj); }
  syncAnimals(); updateFields(true); rebuildGrid();
}
function buildingRects() { return S.buildings.map(b => { const r = L.rectOf(b.id, b.x, b.z, b.rot), sm = BUILDINGS[b.id].cat === 'Decor' ? 0.5 : 0.3; return { x0: r.x0 + sm, z0: r.z0 + sm, x1: r.x1 - sm, z1: r.z1 - sm }; }); }
function rebuildGrid() { markGrid([...colliders, ...buildingRects(), ...VEH.filter(v => v !== veh).map(v => ({ x: v.x, z: v.z, r: v.wid * 0.45 }))]); }

// ---------------- people who walk ----------------
class Walker {
  constructor(a, x, z, speed = 4.5) { this.a = a; this.x = x; this.z = z; this.ry = 0; this.path = []; this.speed = speed; this.cb = null; this.run = false; this.y = 0; scene.add(a.obj); }
  go(x, z, cb, run = false) { this.path = findPath(this.x, this.z, x, z); this.cb = cb || null; this.run = run; }
  stop() { this.path = []; this.cb = null; }
  face(x, z, dt, k = 10) { this.ry = dampA(this.ry, Math.atan2(x - this.x, z - this.z), k, dt); }
  update(dt) { let mv = false; if (this.path.length) { const [tx, tz] = this.path[0], dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz), sp = this.run ? this.speed : this.speed * 0.45; if (d < 0.25) { this.path.shift(); if (!this.path.length) { const cb = this.cb; this.cb = null; if (cb) cb(); } } else { const st = Math.min(d, sp * dt); this.x += dx / d * st; this.z += dz / d * st; this.ry = dampA(this.ry, Math.atan2(dx, dz), 10, dt); mv = true; } } this.moving = mv; if (!this.fixY) this.y += (groundY(this.x, this.z) - this.y) * Math.min(1, dt * 14); this.a.obj.position.set(this.x, this.y, this.z); this.a.obj.rotation.y = this.ry; }
}
let me = null, moti = null; const npcs = [], extras = [], herd = new Map();
const tools = {}; function toolObj(k) { const t = C.tool(k); t.userData.kind = k; return t; }
function hold(m, k) { if (m.toolK === k) return; m.toolK = k; m.a.hold(k ? toolObj(k) : null); }
function makePlayer() {
  const fem = !!S.avatar.fem, spec = fem ? { fem: 1, wear: 'kurta', top: S.avatar.tint, bottom: 0xf8f0e8, hair: 'long', dupatta: 0xffc21a, skin: 0.55 } : { wear: 'kurta', top: S.avatar.tint, bottom: 0xf4f0e6, hair: 'parted', hat: 'gamcha', hatCol: 0xffc21a, skin: 0.4 };
  const x = me ? me.x : S.player.x, z = me ? me.z : S.player.z; if (me) scene.remove(me.a.obj);
  me = new Walker(H.villager(spec), x, z, 7); me.ry = S.player.ry || PI;
  if (!walkable(me.x, me.z) || me.x < BOUND.x0 + 2 || me.x > BOUND.x1 - 2 || me.z > BOUND.z1 - 2 || me.z < BOUND.z0 + 2) { me.x = LAY.gate.x + 2; me.z = LAY.gate.z - 6; me.ry = PI; }
}

// ---------------- speech bubbles, rings, flying rewards ----------------
const says = [];
function say(m, text, dur = 2.6, icon) { if (!m) return; const old = says.find(s => s.m === m); if (old) { old.el.remove(); says.splice(says.indexOf(old), 1); } const el = document.createElement('div'); el.className = 'say' + (icon ? ' icon' : ''); el.textContent = text; $('says').appendChild(el); const h = m.a && m.a.spec ? (m.a.spec.kid ? 1.5 : 2.15) : m.h || 1.8; says.push({ m, el, t: dur, h }); }
function updateSays(dt) { for (let i = says.length - 1; i >= 0; i--) { const s = says[i]; s.t -= dt; const [x, y, ok] = project(_p.set(s.m.x, s.h + (s.m.y || 0), s.m.z)); const far = cam.position.distanceTo(_p) > 45; s.el.style.left = x + 'px'; s.el.style.top = y + 'px'; s.el.style.display = ok && !far && G.state === 'play' ? '' : 'none'; if (s.t <= 0) { s.el.remove(); says.splice(i, 1); } } }
const ring = document.createElement('div'); ring.className = 'ring2'; ring.style.display = 'none';
function fly(ico, wx, wy, wz, key, n = 1) { const [x, y] = project(_p.set(wx, wy, wz)), pill = document.querySelector(`#res [data-k="${key}"]`), r = pill ? pill.getBoundingClientRect() : { left: 30, top: 20, width: 40, height: 20 }; for (let i = 0; i < Math.min(6, Math.max(1, n)); i++) { const d = document.createElement('div'); d.className = 'fly'; d.textContent = ico; d.style.left = x + rnd(-24, 24) + 'px'; d.style.top = y + rnd(-24, 24) + 'px'; $('fly').appendChild(d); setTimeout(() => { d.style.transform = `translate(${r.left + r.width / 2 - x}px, ${r.top + r.height / 2 - y}px) scale(.6)`; d.style.opacity = '0'; }, 40 + i * 70); setTimeout(() => { d.remove(); if (pill) { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); } if (i === 0) hudRes(); }, 800 + i * 70); } }
function rewardFly(items, wx, wz) { for (const [k, v] of Object.entries(items)) if (v > 0 && k !== 'xp') fly(k === 'coins' ? '🪙' : ITEMS[k] ? ITEMS[k].ico : '⭐', wx, 1.6, wz, k, v); }
const rewardText = rw => Object.entries(rw).map(([k, v]) => k === 'coins' ? `🪙${v}` : k === 'xp' ? `⭐${v} XP` : `${ITEMS[k].ico}${v}`).join(' · ');
function unlocksAt(n) { const u = [...Object.values(CROPS).filter(c => c.level === n).map(c => c.name), ...Object.values(ANIMALS).filter(a => a.level === n).map(a => a.name), ...Object.values(BUILDINGS).filter(b => b.level === n).map(b => b.name)]; return u.length ? 'New: ' + u.join(', ') : 'Your village grows!'; }
function after(r, okMsg, at) {
  if (!r) return r;
  if (!r.ok) { if (r.msg) { say(me, r.msg + ' 😕', 2.4); sfx('gateBad'); } return r; }
  if (okMsg) popText(okMsg, at || _p.set(me.x, 2.6, me.z), '#ffe066', 24, 1.2);
  for (const e of r.events) {
    if (e.t === 'quest') setTimeout(() => { banner('✅ ' + e.quest.title, 'Reward: ' + rewardText(e.quest.reward), 2.4); sfx('fanfare'); vib(60); confetti(me.x, me.z); rewardFly(e.quest.reward, me.x, me.z); const g = npcs.find(v => v.id === e.quest.giver); if (g) { g.react = 2; say(g, pick(['Shabash! 👏', 'Wah beta, wah!', 'Ekdum first class! 👌', 'Kamaal kar diya!'])); } }, 300);
    if (e.t === 'levelup') setTimeout(() => { banner('⭐ LEVEL ' + e.level + '!', unlocksAt(e.level), 2.6); sfx('gateGood'); confetti(me.x, me.z, 50); }, 1800);
  }
  questCard(); hudRes(); saveT = Math.min(saveT, 0.5); return r;
}
function confetti(x, z, n = 34) { puff(_p.set(x, 2.5, z), n, 0xffd23f, { cols: [0xff3a6a, 0xffd23f, 0x3ad8ff, 0x8ae04a, 0xff8a1a, 0xffffff], size: 0.32, speed: 7, life: 1.6, grav: 5 }); }

// ---------------- jobs: walk there, do it with the right tool and animation, get the reward ----------------
const jobs = []; let job = null;
function doJob(j) { if (G.mini || build || veh) return; if (jobs.length >= 4) { say(me, 'Ek ek karke! 😅', 1.5); return; } jobs.push(j); if (!job) nextJob(); }
function nextJob() { job = jobs.shift() || null; if (!job) return; const j = job; me.go(j.at[0], j.at[1], () => { if (job !== j) return; j.go = true; j.t = 0; j.beat = 0; hold(me, j.tool || null); me.a.play(j.clip || 'idle'); if (j.dur > 0.3) { ring.style.display = ''; ring.dataset.i = j.ico || '⏳'; } if (j.start) j.start(); }, true); }
function updateJob(dt) {
  const j = job; if (!j || !j.go) return;
  j.t += dt; if (j.look) me.face(j.look[0], j.look[1], dt, 12); if (me.a.clip !== (j.clip || 'idle') && !(j.once && me.a.ct < 2)) me.a.play(j.clip || 'idle');
  ring.style.setProperty('--k', Math.round(clamp(j.t / j.dur, 0, 1) * 100) + '%'); { const [x, y] = project(_p.set(me.x, 2.4, me.z)); ring.style.left = x + 'px'; ring.style.top = y + 'px'; }
  if (j.per && j.hit && j.t > (j.beat + 1) * j.per - j.per * 0.2) { j.beat++; j.hit(j.beat); }
  if (j.tick) j.tick(dt, j.t);
  if (j.t >= j.dur) { ring.style.display = 'none'; hold(me, null); me.a.play('idle'); job = null; if (j.done) j.done(); nextJob(); }
}
function cancelJobs() { jobs.length = 0; if (job) { job = null; ring.style.display = 'none'; hold(me, null); } }
const front = (d = 1) => _q.set(me.x + Math.sin(me.ry) * d, 0.5, me.z + Math.cos(me.ry) * d);
const chips = (col, n, at) => puff(at || front(1), n, col, { size: 0.28, speed: 3, life: 0.6, grav: 9 });
// ---- the village jobs ----
function chopWood() { const W = LAY.wood; doJob({ at: W.at, look: [W.x, W.z], clip: 'chop', tool: 'axe', dur: 2.6, per: 1.1, ico: '🪓', hit: () => { sfx('axe'); chips(0xd8b080, 8, _p.set(W.x + rnd(-1, 1), 0.8, W.z + 1.4)); }, done: () => { const r = after(L.gather(S, 'wood', 2), '+2 🪵 Wood'); if (r.ok) { sfx('wood'); rewardFly({ wood: 2 }, W.x, W.z + 1); } } }); }
function breakStone() { const W = LAY.quarry; doJob({ at: W.at, look: [W.x, W.z], clip: 'chop', tool: 'pick', dur: 2.6, per: 1.1, ico: '⛏️', hit: () => { sfx('pick'); chips(0xb0b0a8, 8, _p.set(W.at[0] + rnd(-1, 1), 0.8, W.at[1] - 1.6)); }, done: () => { const r = after(L.gather(S, 'stone', 2), '+2 🪨 Stone'); if (r.ok) { sfx('brick'); rewardFly({ stone: 2 }, W.at[0], W.at[1] - 1); } } }); }
function fillWater(where) { const at = where === 'well' ? LAY.well.at : where === 'tube' ? LAY.tubewell.at : LAY.pond.ghat, look = where === 'well' ? [LAY.well.x, LAY.well.z] : where === 'tube' ? [LAY.tubewell.x, LAY.tubewell.z] : [LAY.pond.x, LAY.pond.z], n = where === 'tube' ? 10 : where === 'well' ? 5 : 3;
  doJob({ at, look, clip: where === 'tube' ? 'interact' : 'pickup', once: true, tool: where === 'tube' ? null : 'bucket', dur: where === 'tube' ? 2.2 : 1.8, ico: '💧', start: () => { sfx('pour'); if (where === 'tube') { waterJet.visible = true; sfx('splash'); setTimeout(() => { waterJet.visible = false; }, 6000); } }, tick: () => { if (Math.random() < 0.3) puff(where === 'tube' ? _p.set(LAY.tubewell.x, 0.5, LAY.tubewell.z - 3) : front(1.1), 2, 0xc8e8ff, { size: 0.3, speed: 1.5, life: 0.5, grav: 6 }); }, done: () => { const r = after(L.gather(S, 'water', n), `+${n} 💧 Water`); if (r.ok) { sfx('splash'); rewardFly({ water: n }, at[0], at[1]); } } }); }
function repairJob(what) {
  const R = REPAIRS[what]; if (S[what]) return; if (!L.canPay(S, R.cost)) { after(L.repair(S, what)); return; }
  const o = what === 'house' ? LAY.house : LAY.well, at = what === 'house' ? [LAY.house.door[0] + 2, LAY.house.door[1]] : LAY.well.at, big = what === 'house'; let sc = null;
  doJob({ at, look: [o.x, o.z], clip: 'fix', tool: 'hammer', dur: 3.6, per: 0.6, ico: '🔨', start: () => { sc = lambertize(big ? M.scaffold(14, 9, 6.5) : M.scaffold(3.4, 3.4, 3.4)); sc.position.set(o.x, 0, o.z - (big ? 1 : 0)); scene.add(sc); say(me, 'Thak thak thak! 🔨', 1.5); }, hit: () => { sfx('hammer'); puff(_p.set(o.x + rnd(-4, 4) * (big ? 1 : 0.3), rnd(1, 4), o.z + rnd(-3, 3) * (big ? 1 : 0.3)), 4, 0xe8d8b8, { size: 0.7, speed: 1.5, life: 0.8, grav: -0.5 }); },
    done: () => { if (sc) scene.remove(sc); const r = after(L.repair(S, what), `${R.name} repaired! 🎉`); if (r.ok) { syncWorld(); sfx('crowd', 0.2); confetti(o.x, o.z, 60); for (const v of npcs) if (Math.hypot(v.x - o.x, v.z - o.z) < 30) { v.react = 2; say(v, pick(['Wah! Kya baat hai! 👏', 'Ekdum naya ho gaya!', 'Shabash!'])); } } } });
}
function fieldStand(i) { const F = FIELDS[i]; const z = F.z + F.d / 2 + 1.2, x = clamp(me.x, F.x - F.w / 2 + 1, F.x + F.w / 2 - 1); return [x, z]; }
function handField(i, kind, crop) {
  const F = FIELDS[i], at = fieldStand(i), look = [at[0], F.z], top = new THREE.Vector3(at[0], 2.5, F.z + F.d / 2 - 2), spot = () => _q.set(at[0] + rnd(-2, 2), 0.4, at[1] - rnd(1.5, 3));
  if (kind === 'clear') doJob({ at, look, clip: 'harvest', tool: 'sickle', dur: 5, per: 1.2, ico: '🌿', hit: () => { sfx('dig'); chips(0x6a9a2a, 10, spot()); }, done: () => { const r = after(L.clearPlot(S, i), 'Cleared by hand! (A tractor is faster 🚜)', top); if (r.ok) rewardFly({ wood: 1, stone: 1 }, F.x, F.z); updateFields(true); } });
  if (kind === 'plant') doJob({ at, look, clip: 'plant', tool: 'seeds', dur: 3.4, per: 0.9, ico: CROPS[crop].ico, hit: () => puff(spot().setY(1), 6, 0xe8d8a0, { size: 0.12, speed: 2.5, life: 0.6, grav: 9 }), done: () => { after(L.plant(S, i, crop, now()), `${CROPS[crop].name} sown! Now 💧 water it`, top); sfx('dig'); updateFields(true); } });
  if (kind === 'water') { if (L.count(S, 'water') < CROPS[S.plots[i].crop].water) { after(L.water(S, i, now())); return; } doJob({ at, look, clip: 'water', tool: 'can', dur: 2.8, ico: '💧', start: () => sfx('pour'), tick: () => { if (Math.random() < 0.8) puff(front(0.9).setY(0.7), 1, 0x8ad8ff, { size: 0.2, speed: 0.4, life: 0.5, grav: 9 }); }, done: () => { const r = after(L.water(S, i, now()), 'Watered 💧', top); if (r.ok) sfx('splash'); updateFields(true); } }); }
  if (kind === 'harvest') doJob({ at, look, clip: 'harvest', tool: 'sickle', dur: 4.5, per: 1.2, ico: '🧺', hit: () => { sfx('dig'); chips(0xe8c050, 10, spot()); }, done: () => { const r = after(L.harvest(S, i, now()), null, top); if (r.ok) { popText(`+${r.got.n} ${ITEMS[r.got.item].ico} ${ITEMS[r.got.item].name}`, top, '#ffe066', 26, 1.3); sfx('coins'); rewardFly({ [r.got.item]: r.got.n, fodder: 1 }, F.x, F.z); } updateFields(true); } });
}
function shakeMango() {
  const ripe = mangoFruit.filter(m => m.visible); if (!ripe.length) { say(me, 'Abhi kachche hain… come back soon 🥭', 2); return; }
  doJob({ at: LAY.mango.at, look: [LAY.mango.x, LAY.mango.z], clip: 'push', dur: 2, ico: '🥭', per: 0.5, hit: () => { sfx('wood'); puff(_p.set(LAY.mango.x + rnd(-2, 2), rnd(4, 6), LAY.mango.z + rnd(-2, 2)), 3, 0x4a9a2a, { size: 0.3, speed: 1.5, life: 1.2, grav: 3 }); },
    done: () => { const n = Math.min(ripe.length, 2 + Math.floor(Math.random() * 2)); for (let i = 0; i < n; i++) { const m = ripe[i]; m.visible = false; const f = lambertize(M.mango()); f.scale.setScalar(1.6); f.position.copy(m.position); scene.add(f); falling.push({ f, vy: 0, t: 0, d: i * 0.15 }); } sfx('plop'); setTimeout(() => { after(L.found(S, 'mango', { mango: n }, 4), `+${n} 🥭`); sfx('coins'); rewardFly({ mango: n }, LAY.mango.x, LAY.mango.z); }, 1000); } });
}
const falling = [];
function updateMango(dt) { if ((G.mangoT = (G.mangoT || 0) - dt) <= 0) { G.mangoT = 14; const h = mangoFruit.find(m => !m.visible); if (h) h.visible = true; } for (const q of falling) { q.t += dt; if (q.t < q.d) continue; q.vy -= 22 * dt; q.f.position.y += q.vy * dt; if (q.f.position.y < 0.2) { q.f.position.y = 0.2; q.vy = -q.vy * 0.35; } if (q.t > 0.9 + q.d) { q.f.position.lerp(_p.set(me.x, 1.2, me.z), 1 - Math.exp(-10 * dt)); q.f.scale.multiplyScalar(0.94); } if (q.t > 1.4 + q.d) { scene.remove(q.f); q.done = 1; } } for (let i = falling.length - 1; i >= 0; i--) if (falling[i].done) falling.splice(i, 1); }

// ---------------- the farm machines ----------------
const VEH = []; let veh = null, bullSrc = null;
function makeVehicles() {
  const g = LAY.garage;
  const tr = V.tractor(0xc8202a); Object.assign(tr, { max: 6, acc: 3, turn: 1.15, x: g.tractor[0], z: g.tractor[1], ry: PI, speed: 0, steer: 0, name: '🚜 Tractor', impl: null, implObj: null, lowered: false, crop: 'wheat' }); scene.add(tr.obj); VEH.push(tr); setImpl(tr, 'plough');
  const hv = V.harvester(0x2a8a3a); Object.assign(hv, { max: 4.5, turn: 0.95, x: g.x - 4, z: g.z - 1, ry: PI, speed: 0, steer: 0, name: '🌾 Combine Harvester' }); scene.add(hv.obj); VEH.push(hv);
  const ct = V.bullockCart(() => A.animal('bull', 0xf4f0e8)); Object.assign(ct, { turn: 1, x: g.cart[0] + 4, z: g.cart[1], ry: PI, speed: 0, steer: 0, name: '🐂 Bullock Cart' }); scene.add(ct.obj); VEH.push(ct);
  const bk = V.bike(0x1a1a1e); Object.assign(bk, { x: LAY.house.x + 7.5, z: LAY.house.z - 6.4, ry: PI / 2, speed: 0, steer: 0, name: '🏍️ Bullet Bike' }); scene.add(bk.obj); VEH.push(bk);
  for (const v of VEH) { v.obj.position.set(v.x, 0, v.z); v.obj.rotation.y = v.ry; }
  // a village tractor with a trolley drives up and down the pakka road
  const ai = V.tractor(0x2a5ad8); const tl = V.trolley(0xe8a020); tl.position.copy(ai.hitch.position); ai.obj.add(tl); for (let i = 0; i < 4; i++) { const s = strawStack(0.9, 0.9); s.position.set((i % 2 - 0.5) * 0.9, 0.2, -1.6 - Math.floor(i / 2) * 1.1); tl.userData.load.add(s); } Object.assign(ai, { x: -122, z: 72, ry: PI / 2, speed: 5, steer: 0, ai: 1 }); scene.add(ai.obj); aiTractor = ai;
}
let aiTractor = null;
const IMPL = { plough: V.plough, seeder: V.seeder, trolley: () => V.trolley(0x2a6ab0) };
function setImpl(v, k) { if (v.implObj) v.obj.remove(v.implObj); v.impl = k; v.implObj = k ? IMPL[k]() : null; if (v.implObj) { v.implObj.position.copy(v.hitch.position); v.implObj.traverse(q => { if (q.isMesh) q.castShadow = true; }); v.obj.add(v.implObj); } v.lowered = false; }
function enterVeh(v) { if (G.mini || build) return; cancelJobs(); closeBubble(); veh = v; me.stop(); hold(me, null); me.a.play('drive'); $('hud').classList.add('driving'); camS.dist = v.kind === 'harvester' ? 14 : v.kind === 'bike' ? 7 : 11; camS.pitch = 0.42; camS.yaw = v.ry + PI; sfx(v.kind === 'cart' ? 'moo' : 'pop'); if (v.kind !== 'cart') sfx('gateGood', 0.1); toolBtn(); rebuildGrid(); say(me, v.kind === 'cart' ? 'Chal Bhola, chal Shera! 🐂' : v.kind === 'bike' ? 'Dug-dug-dug! 🏍️' : 'Vroom vroom! 🚜', 1.6); }
function exitVeh() { if (!veh) return; const v = veh; v.auto = null; $('autoB').classList.remove('on'); v.speed = 0; veh = null; $('hud').classList.remove('driving'); $('workBar').classList.remove('show'); let x = v.x + Math.cos(v.ry) * (v.wid / 2 + 1), z = v.z - Math.sin(v.ry) * (v.wid / 2 + 1); for (let i = 0; i < 12 && !walkable(x, z); i++) { const a = i / 12 * PI * 2; x = v.x + Math.cos(a) * (v.wid / 2 + 1.6); z = v.z + Math.sin(a) * (v.wid / 2 + 1.6); } me.x = x; me.z = z; me.y = 0; me.ry = v.ry; camS.dist = 9; camS.pitch = 0.5; me.a.play('idle'); rebuildGrid(); }
function toolBtn() { const b = $('toolB'), v = veh; if (!v) return; const has = v.kind === 'tractor' && v.impl && v.impl !== 'trolley'; b.style.display = has ? '' : 'none'; if (has) { b.innerHTML = v.lowered ? `⬆️<small>RAISE</small>` : `⬇️<small>LOWER ${v.impl === 'plough' ? 'PLOUGH' : 'SEEDER'}</small>`; b.classList.toggle('on', v.lowered); } }
$('toolB').onclick = () => { if (!veh) return; veh.lowered = !veh.lowered; sfx('pop'); toolBtn(); if (veh.lowered) say(me, veh.impl === 'plough' ? 'Ab jutaai shuru! 🚜' : 'Beej daal rahe hain! 🌱', 1.4); };
$('exitB').onclick = () => { sfx('pop'); exitVeh(); };
$('autoB').onclick = () => { sfx('pop'); if (!veh) return; if (veh.auto) stopAuto(veh, 'AUTO off'); else autoStart(veh); };
const DRV = { steer: 0, gas: 0, brake: 0 };
{ for (const [el, d] of [[$('steerL'), 1], [$('steerR'), -1]]) { el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); DRV.steer = d; el.classList.add('on'); }); const off = () => { if (DRV.steer === d) DRV.steer = 0; el.classList.remove('on'); }; el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); }
  for (const [el, k] of [[$('gas'), 'gas'], [$('brake'), 'brake']]) { el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); DRV[k] = 1; el.classList.add('on'); }); const off = () => { DRV[k] = 0; el.classList.remove('on'); }; el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); } }
function vehBlocked(v, x, z) { for (const k of [-1, 0, 1]) { const px = x + Math.sin(v.ry) * k * v.len * 0.4, pz = z + Math.cos(v.ry) * k * v.len * 0.4; if (px < BOUND.x0 + 1 || px > BOUND.x1 - 1 || pz < BOUND.z0 + 1 || pz > BOUND.z1 - 1) return true; for (const c of colliders) { if (c.r !== undefined) { if (Math.hypot(px - c.x, pz - c.z) < c.r + v.wid * 0.4) return true; } else if (px > c.x0 - v.wid * 0.4 && px < c.x1 + v.wid * 0.4 && pz > c.z0 - v.wid * 0.4 && pz < c.z1 + v.wid * 0.4) return true; } for (const r of buildingRects()) if (px > r.x0 - 0.8 && px < r.x1 + 0.8 && pz > r.z0 - 0.8 && pz < r.z1 + 0.8) return true; } return false; }
function updateVehicles(dt) {
  if (aiTractor) { const a = aiTractor; a.x += Math.sin(a.ry) * a.speed * dt; if (a.x > 124 && a.ry > 0) a.ry = -PI / 2; if (a.x < -124 && a.ry < 0) a.ry = PI / 2; a.z = a.ry > 0 ? 72 : 76; for (const w of a.wheels) w.w.rotation.x += a.speed * dt / w.r; a.obj.position.set(a.x, 0, a.z); a.obj.rotation.y = a.ry; if (Math.hypot(a.x - me.x, a.z - me.z) < 30 && Math.random() < dt * 0.3) sfx('horn'); }
  for (const v of VEH) if (v.bulls && v !== veh) for (const b of v.bulls) { b.play('idle'); b.update(dt); }
  if (!veh) return; const v = veh, k = keys;
  let gas = Math.max(DRV.gas, k.arrowup || k.w ? 1 : 0), brake = Math.max(DRV.brake, k.arrowdown || k.s ? 1 : 0), st = DRV.steer || (k.arrowleft || k.a ? 1 : 0) - (k.arrowright || k.d ? 1 : 0);
  if (v.auto && (gas || brake || st)) { if (G.t - v.auto.t0 > 0.6) stopAuto(v, '✋ You took the wheel'); }
  if (v.auto) { const c = autoDrive(v, dt); if (c) { gas = c.gas; brake = c.brake; st = c.steer; } }
  const ox = v.x, oz = v.z, ory = v.ry; V.drive(v, dt, gas, brake, st);
  if (vehBlocked(v, v.x, v.z)) { v.x = ox; v.z = oz; v.ry = ory; v.speed = -v.speed * 0.25; v.obj.position.set(v.x, 0, v.z); v.obj.rotation.y = v.ry; if (v.auto) v.auto.bump = (v.auto.bump || 0) + 1; else if (!v.bumpT || G.t - v.bumpT > 1) { v.bumpT = G.t; sfx('crash', 0, null); E.shake = 0.2; vib(30); } }
  // the driver sits in the seat
  v.seat.getWorldPosition(_p); me.x = _p.x; me.z = _p.z; me.y = _p.y - 0.55; me.ry = v.ry; me.a.obj.position.set(_p.x, me.y, _p.z); me.a.obj.rotation.y = v.ry; me.a.play('drive');
  $('speedo').innerHTML = `${Math.round(Math.abs(v.speed) * 3.6)}<small>${v.auto ? '🧭 AUTO · ' : ''}km/h${v.kind === 'tractor' && v.impl ? ' · ' + (v.impl === 'plough' ? '🚜 plough' : v.impl === 'seeder' ? '🌱 ' + CROPS[v.crop].name : '🛒 trolley') : ''}</small>`;
  if (v.kind !== 'cart' && Math.abs(v.speed) > 0.3 && Math.random() < dt * 8) puff(_p.set(v.x - Math.sin(v.ry) * 0.5 + 0.3, 2.6, v.z - Math.cos(v.ry) * 0.5), 1, 0x6a6a6a, { size: 0.5, speed: 0.6, life: 1, grav: -1.2 });
  if (Math.abs(v.speed) > 1 && Math.random() < dt * 6) puff(_p.set(v.x - Math.sin(v.ry) * v.len / 2, 0.3, v.z - Math.cos(v.ry) * v.len / 2), 1, 0xc8b090, { size: 0.9, speed: 0.8, life: 1, grav: -0.3 });
  // field work: the plough or seed drill behind the tractor, the harvester's header in front
  let wk = null; if (v.kind === 'tractor' && v.lowered && (v.impl === 'plough' || v.impl === 'seeder')) wk = [v.impl, -2.4, 3.4]; if (v.kind === 'harvester') wk = ['harvest', 2.8, 4.6];
  if (v.implObj && v.impl !== 'trolley') v.implObj.position.y = v.hitch.position.y + (v.lowered ? -0.35 : 0);
  const wb = $('workBar'); if (wk && Math.abs(v.speed) > 0.4) { const px = v.x + Math.sin(v.ry) * wk[1], pz = v.z + Math.cos(v.ry) * wk[1], F = fieldAt(px, pz); if (F && (!v.auto || v.auto.F === F)) { workField(F, wk[0], px, pz, wk[2]); v.working = true; if (F.work === wk[0]) { wb.innerHTML = `${wk[0] === 'plough' ? '🚜 Ploughing' : wk[0] === 'seeder' ? '🌱 Sowing ' + CROPS[v.crop].name : '🌾 Harvesting'} · Field ${F.i + 1}<div class="bar"><i style="width:${Math.round((F.prog || 0) / 0.82 * 100)}%"></i></div>`; wb.classList.add('show'); } } else v.working = false; } else { v.working = false; if (!wk) wb.classList.remove('show'); }
}

// ---------------- what you can tap or walk up to ----------------
// a target: { k, x, z, h, r, title(), acts() → [{ ico, label, fn, dis, hint }] }
const targets = [];
const costTxt = c => Object.entries(c).map(([k, v]) => `${k === 'coins' ? '🪙' : ITEMS[k].ico}${v}`).join(' ');
const T0 = t => targets.push(t);
function setupTargets() {
  T0({ k: 'house', x: LAY.house.x, z: LAY.house.z + 2, h: 6, r: 7, title: () => S.house ? 'Your Home 🏠' : 'Ancestral House (broken)', acts: () => S.house ? [{ ico: '🎨', label: 'DESIGN', hint: 'design', fn: () => openDesigner(0) }, { ico: '🛋️', label: 'ANDAR', hint: 'inside', fn: () => doJob({ at: LAY.house.door, look: [LAY.house.x, LAY.house.z], dur: 0.1, done: goInside }) }, { ico: '🏠', label: 'HOME', hint: 'reach', fn: () => doJob({ at: LAY.house.door, look: [LAY.house.x, LAY.house.z], dur: 0.2, done: () => { after(L.event(S, 'reach', 'house')); houseInfo(); } }) }] : [{ ico: '👀', label: 'LOOK', hint: 'reach', fn: () => doJob({ at: LAY.house.door, look: [LAY.house.x, LAY.house.z], clip: 'fold', dur: 1.2, done: () => { after(L.event(S, 'reach', 'house')); say(me, 'Dada ji ka ghar… it needs love! 🥺', 2.6); } }) }, { ico: '🔨', label: 'REPAIR', hint: 'repair', fn: () => repairJob('house') }] });
  T0({ k: 'well', x: LAY.well.x, z: LAY.well.z, h: 3, r: 2.6, title: () => S.well ? 'Village Well' : `Broken Well · ${costTxt(REPAIRS.well.cost)}`, acts: () => S.well ? [{ ico: '🪣', label: 'WATER +5', hint: 'water', fn: () => fillWater('well') }] : [{ ico: '🔨', label: 'REPAIR', hint: 'repair', fn: () => repairJob('well') }] });
  T0({ k: 'tubewell', x: LAY.tubewell.x, z: LAY.tubewell.z, h: 4, r: 3, title: () => 'Tube-well Pump', acts: () => [{ ico: '💧', label: 'PUMP +10', hint: 'water', fn: () => fillWater('tube') }] });
  T0({ k: 'pond', x: LAY.pond.ghat[0] + 1.5, z: LAY.pond.ghat[1], h: 1.5, r: 2.5, title: () => 'Pond Ghat', acts: () => [{ ico: '🪣', label: 'WATER +3', hint: 'water', fn: () => fillWater('pond') }] });
  T0({ k: 'wood', x: LAY.wood.x, z: LAY.wood.z, h: 2.4, r: 3, title: () => 'Wood Pile', acts: () => [{ ico: '🪓', label: 'CHOP', hint: 'wood', fn: chopWood }] });
  T0({ k: 'quarry', x: LAY.quarry.x, z: LAY.quarry.z + 1, h: 4, r: 4, title: () => 'Stone Quarry', acts: () => [{ ico: '⛏️', label: 'BREAK', hint: 'stone', fn: breakStone }] });
  T0({ k: 'stall', x: LAY.stall.x, z: LAY.stall.z, h: 3, r: 2.6, title: () => "Mohan's Stall", acts: () => [{ ico: '🛒', label: 'MARKET', hint: 'stall', fn: () => doJob({ at: LAY.stall.at, look: [LAY.stall.x, LAY.stall.z], dur: 0.1, done: () => openMarket() }) }] });
  T0({ k: 'mandi', x: LAY.mandi.x, z: LAY.mandi.z, h: 4, r: 6, title: () => 'Krishi Mandi (bulk sale)', acts: () => [{ ico: '⚖️', label: 'SELL', hint: 'stall', fn: () => doJob({ at: LAY.mandi.at, look: [LAY.mandi.x, LAY.mandi.z], dur: 0.1, done: () => openMarket(false, true) }) }] });
  T0({ k: 'dairyShop', x: LAY.dairyShop.x, z: LAY.dairyShop.z, h: 4, r: 4, title: () => 'Milk Collection Centre', acts: () => [{ ico: '🥛', label: 'SELL MILK', fn: () => doJob({ at: LAY.dairyShop.at, look: [LAY.dairyShop.x, LAY.dairyShop.z], dur: 0.1, done: () => openMarket(false, false, 'milk') }) }] });
  T0({ k: 'pen', x: LAY.dairy.x, z: LAY.dairy.z, h: 3.5, r: 9, title: () => `Dairy Shed (${S.animals.filter(a => a.kind !== 'chicken').length} cattle)`, acts: () => penActs('cattle') });
  T0({ k: 'poultry', x: LAY.poultry.x, z: LAY.poultry.z, h: 3, r: 8, title: () => `Poultry Farm (${S.animals.filter(a => a.kind === 'chicken').length} hens)`, acts: () => penActs('chicken') });
  T0({ k: 'mango', x: LAY.mango.x, z: LAY.mango.z, h: 7, r: 3, title: () => 'Mango Tree', acts: () => [{ ico: '🥭', label: 'SHAKE', hint: 'mango', fn: shakeMango }] });
  T0({ k: 'jetty', x: LAY.jetty.x, z: LAY.jetty.z, h: 1.6, r: 2.5, title: () => 'Fishing Jetty', acts: () => [{ ico: '🎣', label: 'FISH', hint: 'fish', fn: () => doJob({ at: [LAY.jetty.x, LAY.jetty.z + 3.6], look: [LAY.jetty.x, LAY.jetty.z - 8], dur: 0.1, done: startFishing }) }] });
  T0({ k: 'cricket', x: LAY.cricket.x, z: LAY.cricket.z, h: 2, r: 6, title: () => 'Gully Cricket', acts: () => [{ ico: '🏏', label: 'BAT', hint: 'cricket', fn: () => doJob({ at: [LAY.cricket.bat[0], LAY.cricket.bat[1] + 1.5], look: LAY.cricket.bowl, dur: 0.1, done: startCricket }) }] });
  LAY.fields.forEach(([x, z], i) => T0({ k: 'plot' + i, plot: i, x, z, h: 1.6, r: 10, title: () => { const p = S.plots[i]; return `Field ${i + 1}: ` + (p.st === 'weeds' ? 'wild, needs ploughing' : p.st === 'empty' ? 'ploughed, ready to sow' : `${CROPS[p.crop].ico} ${CROPS[p.crop].name} ${L.plotAction(p, now()) === 'growing' ? Math.floor(L.cropProgress(p, now()) * 100) + '%' : ''}`); }, acts: () => fieldActs(i) }));
}
function fieldActs(i) {
  const p = S.plots[i], a = L.plotAction(p, now()), lv = L.level(S), tr = VEH.find(v => v.kind === 'tractor'), hv = VEH.find(v => v.kind === 'harvester');
  const drive = (v, impl) => ({ ico: impl === 'plough' ? '🚜' : impl === 'seeder' ? '🌱' : '🌾', label: impl === 'plough' ? 'TRACTOR' : impl === 'seeder' ? 'SEED DRILL' : 'COMBINE', fn: () => { if (impl) setImpl(v, impl); doJob({ at: [v.x + Math.cos(v.ry) * 1.8, v.z - Math.sin(v.ry) * 1.8], look: [v.x, v.z], dur: 0.1, done: () => { enterVeh(v); banner(impl === 'plough' ? '🚜 Plough the field' : impl === 'seeder' ? '🌱 Sow the field' : '🌾 Harvest the field', `Drive to Field ${i + 1}${impl ? ', tap ⬇️ LOWER' : ''} and drive over it`, 2.6); showFieldGuide(i); } }); } });
  if (a === 'clear') return [{ ico: '🌿', label: 'BY HAND', hint: 'clear', fn: () => handField(i, 'clear') }, drive(tr, 'plough')];
  if (a === 'plant') return [...Object.entries(CROPS).map(([id, c]) => ({ ico: c.ico, label: lv < c.level ? `🔒 LV ${c.level}` : `SOW ${c.name.toUpperCase()} 🪙${c.seed}`, dis: lv < c.level || S.coins < c.seed, hint: 'plant_' + id, fn: () => handField(i, 'plant', id) })), { ...drive(tr, 'seeder'), fn: () => chooseSeed(tr, i) }];
  if (a === 'water') return [{ ico: '💧', label: 'WATER', hint: 'water_plot', fn: () => handField(i, 'water') }];
  if (a === 'harvest') return [{ ico: '🧺', label: 'BY HAND', hint: 'harvest', fn: () => handField(i, 'harvest') }, drive(hv, null)];
  return [{ ico: '⏳', label: `${Math.floor(L.cropProgress(p, now()) * 100)}%`, dis: true, fn: () => {} }, { ico: '💩', label: 'KHAAD ×2', hint: 'khaad', dis: L.count(S, 'gobar') < 2, fn: () => doJob({ at: fieldStand(i), look: [FIELDS[i].x, FIELDS[i].z], clip: 'plant', tool: 'basket', dur: 2.4, per: 0.8, ico: '💩', hit: () => puff(_p.set(me.x + rnd(-2, 2), 0.5, me.z - rnd(1, 3)), 6, 0x6a4a2a, { size: 0.25, speed: 2, life: 0.6, grav: 8 }), done: () => { const r = after(L.fertilize(S, i, now()), 'Khaad! It grows faster 🌱'); if (r.ok) updateFields(true); } }) }];
}
function chooseSeed(tr, i) { const lv = L.level(S); openModal(`<h2>🌱 Seed Drill</h2><p>Which seed for Field ${i + 1}?</p><div class="list">${Object.entries(CROPS).map(([id, C2]) => `<div class="card ${lv < C2.level ? 'locked' : ''}"><div class="ico">${C2.ico}</div><div class="txt"><b>${C2.name}</b>${lv < C2.level ? '🔒 Level ' + C2.level : `Seeds 🪙${C2.seed} · 💧${C2.water} · ${C2.season}`}</div><button class="btn small green" data-c="${id}" ${lv < C2.level || S.coins < C2.seed ? 'disabled' : ''}>CHOOSE</button></div>`).join('')}</div><div class="row"><button class="btn small" id="cB">CANCEL</button></div>`); document.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { closeModal(); tr.crop = b.dataset.c; setImpl(tr, 'seeder'); doJob({ at: [tr.x + Math.cos(tr.ry) * 1.8, tr.z - Math.sin(tr.ry) * 1.8], look: [tr.x, tr.z], dur: 0.1, done: () => { enterVeh(tr); banner('🌱 Sow ' + CROPS[tr.crop].name, `Drive to Field ${i + 1}, tap ⬇️ LOWER and drive over it`, 2.6); showFieldGuide(i); } }); }); $('cB').onclick = () => { sfx('pop'); closeModal(); }; }
let fieldGuide = -1; function showFieldGuide(i) { fieldGuide = i; }
function penActs(which) {
  const t = now(), mine = S.animals.filter(a => (a.kind === 'chicken') === (which === 'chicken')), hungry = mine.filter(a => L.animalState(a, t) === 'hungry'), ready = mine.filter(a => L.animalState(a, t) === 'ready'), out = [];
  if (hungry.length) out.push({ ico: '🌾', label: 'FEED', hint: 'feed', fn: () => penWork('feed', which) });
  if (ready.length) out.push({ ico: which === 'chicken' ? '🥚' : '🥛', label: which === 'chicken' ? 'EGGS' : 'MILK', hint: 'collect', fn: () => penWork('collect', which) });
  if (which !== 'chicken' && gobarPiles.length) out.push({ ico: '💩', label: `GOBAR ${gobarPiles.length}`, hint: 'gobar', fn: collectGobar });
  out.push({ ico: which === 'chicken' ? '🐔' : '🐄', label: 'BUY', hint: 'buy', fn: () => openPen(which) });
  return out;
}
function penWork(kind, which) {
  const list = S.animals.filter(a => (a.kind === 'chicken') === (which === 'chicken') && L.animalState(a, now()) === (kind === 'feed' ? 'hungry' : 'ready')); if (!list.length) return;
  const P2 = which === 'chicken' ? LAY.poultry : LAY.dairy, at = which === 'chicken' ? LAY.poultry.at : [P2.x, P2.z + P2.d / 2 - 2.5];
  doJob({ at, look: [P2.x, P2.z], clip: kind === 'feed' ? 'carry' : which === 'chicken' ? 'pickup' : 'fix', tool: kind === 'feed' ? 'basket' : which === 'chicken' ? 'basket' : 'bucket', dur: Math.min(4, 1.8 + list.length * 0.4), per: 0.9, ico: kind === 'feed' ? '🌾' : which === 'chicken' ? '🥚' : '🥛', hit: () => { if (kind === 'feed') chips(0xe8c060, 6); else sfx(which === 'chicken' ? 'squawk' : 'pour'); },
    done: () => { let got = 0; for (const a of list) { const r = kind === 'feed' ? L.feed(S, a.uid, now()) : L.collect(S, a.uid, now()), h = herd.get(a.uid); if (r.ok) { got++; after(r); if (h) { if (kind === 'feed') { puff(_p.set(h.x, 0.6, h.z), 8, 0xd8b058, { size: 0.3, speed: 2, life: 0.7, grav: 6 }); h.eat = 4; h.a.play('eat'); } else rewardFly({ [r.got.item]: r.got.n }, h.x, h.z); } } else if (kind === 'feed') { after(r); break; } } if (got) sfx(kind === 'feed' ? 'moo' : 'coins'); } });
}
function dynTargets() {
  const out = [];
  for (const v of npcs) out.push({ k: 'npc_' + v.id, x: v.x, z: v.z, h: 2.2, r: 1, mov: v, title: () => `${v.N.ico} ${v.N.name}`, acts: () => npcActs(v) });
  for (const v of extras) if (v.talk) out.push({ k: 'x_' + v.name, x: v.x, z: v.z, h: v.a.spec && v.a.spec.kid ? 1.5 : 2.2, r: 1, mov: v, title: () => v.name, acts: () => [{ ico: '💬', label: 'TALK', fn: () => chat(v) }] });
  if (moti) out.push({ k: 'dog', x: moti.x, z: moti.z, h: 1, r: 0.9, mov: moti, title: () => '🐶 Moti', acts: () => [{ ico: '❤️', label: 'PET', hint: 'pet', fn: petDog }] });
  for (const v of VEH) if (v !== veh) out.push({ k: 'veh_' + v.kind, x: v.x, z: v.z, h: v.kind === 'harvester' ? 4.2 : 3, r: v.len * 0.45, title: () => v.name, acts: () => { const go = { ico: '🚗', label: 'DRIVE', hint: 'drive', fn: () => doJob({ at: [v.x + Math.cos(v.ry) * (v.wid / 2 + 1), v.z - Math.sin(v.ry) * (v.wid / 2 + 1)], look: [v.x, v.z], dur: 0.1, done: () => enterVeh(v) }) }; if (v.kind !== 'tractor') return [go]; return [go, ...['plough', 'seeder', 'trolley'].filter(k => k !== v.impl).map(k => ({ ico: k === 'plough' ? '🚜' : k === 'seeder' ? '🌱' : '🛒', label: k === 'plough' ? 'PLOUGH' : k === 'seeder' ? 'SEEDER' : 'TROLLEY', fn: () => doJob({ at: [v.x - Math.sin(v.ry) * (v.len / 2 + 1.5), v.z - Math.cos(v.ry) * (v.len / 2 + 1.5)], look: [v.x, v.z], clip: 'fix', tool: 'hammer', dur: 1.6, per: 0.6, hit: () => sfx('hammer'), ico: '🔧', done: () => { setImpl(v, k); sfx('pop'); say(me, k === 'trolley' ? 'Trolley lag gayi! 🛒' : 'Fit ho gaya! 🔧', 1.4); } }) }))]; } });
  if (trea.on) out.push({ k: 'treasure', x: trea.x, z: trea.z, h: 1, r: 1.6, title: () => '✨ Something shiny!', acts: () => [{ ico: '⛏️', label: 'DIG', hint: 'dig', fn: digTreasure }] });
  if (G.ev && G.ev.target) out.push(G.ev.target());
  for (const P of freePlots()) out.push({ k: 'plot_' + P.id, x: P.x, z: P.z, h: 2, r: Math.min(P.w, P.d) / 2, title: () => `${PLOT_NAME[P.kind]} ${P.id.toUpperCase()} (empty)`, acts: () => [{ ico: '🔨', label: 'BUILD HERE', hint: 'buildplot', fn: () => openPlot(P) }] });
  for (const b of S.buildings) { const B = BUILDINGS[b.id]; if (B.cat === 'Decor') continue; if (HK[b.id]) { const r = L.rectOf(b.id, b.x, b.z, b.rot), money = L.shopCoins(S, b, now()); out.push({ k: 'b' + b.uid, x: b.x, z: b.z, h: 6, r: Math.max(r.x1 - r.x0, r.z1 - r.z0) / 2, title: () => `${B.ico} ${B.name}${B.income ? ` · 🪙${L.shopCoins(S, b, now())} to collect` : ''}`, acts: () => [...(B.income ? [{ ico: '🪙', label: `COLLECT ${L.shopCoins(S, b, now())}`, hint: 'collect', dis: L.shopCoins(S, b, now()) <= 0, fn: () => collectShop(b) }] : []), ...(b.id === 'kirana' ? [{ ico: '🛒', label: 'SHOP', fn: () => openMarket(true) }] : b.id === 'dairy' ? [{ ico: '🧀', label: 'PANEER', fn: openDairy }] : []), { ico: '🎨', label: 'DESIGN', hint: 'design', fn: () => openDesigner(b.uid) }] }); void money; continue; } const r = L.rectOf(b.id, b.x, b.z, b.rot), at = [b.x, r.z1 + 1]; out.push({ k: 'b' + b.uid, x: b.x, z: b.z, h: 5, r: Math.max(r.x1 - r.x0, r.z1 - r.z0) / 2, title: () => `${B.ico} ${B.name}`, acts: () => b.id === 'kirana' ? [{ ico: '🛒', label: 'SHOP', fn: () => doJob({ at, look: [b.x, b.z], dur: 0.1, done: () => openMarket(true) }) }] : b.id === 'dairy' ? [{ ico: '🧀', label: 'PANEER', fn: () => doJob({ at, look: [b.x, b.z], dur: 0.1, done: openDairy }) }] : [{ ico: 'ℹ️', label: 'INFO', fn: () => info(b) }] }); }
  return out;
}
const allTargets = () => [...targets, ...dynTargets()];
let sel = null;
function pickTarget(sx, sy) { let best = null, bd = 1e9; for (const t of allTargets()) for (const yy of [0.3, t.h * 0.5]) { const [x, y, ok] = project(_p.set(t.x, yy, t.z)); if (!ok) continue; const dist = cam.position.distanceTo(_p); if (dist > 70) continue; const px = Math.hypot(x - sx, y - sy), scale = innerHeight / (2 * Math.tan(cam.fov * PI / 360) * dist), lim = Math.max(30, t.r * scale * 0.9) + (t.mov ? 14 : 0), v = px / lim - (t.mov ? 0.3 : 0); if (px < lim && v < bd) { bd = v; best = t; } } return best; }
function openBubble(t) { sel = t; const acts = t.acts(), B = $('bubble'); B.innerHTML = `<div class="t">${t.title()}</div><div class="row2">${acts.map((a, i) => `<button data-i="${i}" data-h="${a.hint || ''}" class="${a.dis ? '' : 'go'}" ${a.dis ? 'disabled' : ''}>${a.ico}<small>${a.label}</small></button>`).join('')}</div><div class="tail"></div>`; B.querySelectorAll('button').forEach(b => b.onclick = e => { e.stopPropagation(); const a = acts[+b.dataset.i]; if (!a || a.dis) return; closeBubble(); sfx('pop'); a.fn(); }); B.classList.remove('show'); void B.offsetWidth; B.classList.add('show'); sfx('pop'); placeBubble(); if (t.mov && t.mov !== me) t.mov.lookAtMe = 2.5; }
function closeBubble() { sel = null; $('bubble').classList.remove('show'); }
function placeBubble() { if (!sel) return; const x0 = sel.mov ? sel.mov.x : sel.x, z0 = sel.mov ? sel.mov.z : sel.z; const [x, y, ok] = project(_p.set(x0, sel.h, z0)); const B = $('bubble'); B.style.left = clamp(x, 120, innerWidth - 120) + 'px'; B.style.top = clamp(y, 210, innerHeight - 190) + 'px'; if (!ok) closeBubble(); }
// the contextual buttons: walk up to something and its actions appear on the right (like a real farming game)
let near = null;
function updateNear() {
  if (G.mini || veh || build || job || modalOpen() || G.design || G.inside) { if ($('acts').childElementCount) { $('acts').innerHTML = ''; near = null; } return; }
  let best = null, bd = 1e9; for (const t of allTargets()) { const d = Math.hypot(t.x - me.x, t.z - me.z) - (t.r || 1); if (d < 2.2 && d < bd) { bd = d; best = t; } }
  const key = best ? best.k + JSON.stringify(best.acts().map(a => a.label + a.dis)) : ''; if ($('acts')._k === key) return; $('acts')._k = key; near = best;
  if (!best) { $('acts').innerHTML = ''; return; }
  const acts = best.acts().slice(0, 4); $('acts').innerHTML = acts.map((a, i) => `<button data-i="${i}" data-h="${a.hint || ''}" ${a.dis ? 'disabled' : ''}>${a.ico}<small>${a.label}</small></button>`).join('') + `<div class="what">${best.title()}</div>`;
  $('acts').querySelectorAll('button').forEach(b => b.onclick = e => { e.stopPropagation(); const a = acts[+b.dataset.i]; if (!a || a.dis) return; sfx('pop'); $('acts')._k = ''; a.fn(); });
}

// ---------------- camera: behind your farmer (it turns as you walk); drag to look around, pinch to zoom ----------------
const camS = { yaw: PI, pitch: 0.5, dist: 9, look: 0 };
const camP = new THREE.Vector3(0, 30, 80), camL = new THREE.Vector3();
function camera(dt) {
  let tx, ty, tz, lx, ly, lz, k = 6;
  if (G.state === 'home') { const a = G.t * 0.04; lx = 0; ly = 4; lz = 10; tx = Math.sin(a) * 70; tz = Math.cos(a) * 70 + 10; ty = 34; k = 2; }
  else if (G.mini && G.mini.cam) { G.mini.cam(_p, _q); tx = _p.x; ty = _p.y; tz = _p.z; lx = _q.x; ly = _q.y; lz = _q.z; k = 4; }
  else if (G.design) { const g = G.design; camS.yaw += dt * 0.12; lx = g.x; ly = -5; lz = g.z; tx = lx + Math.sin(camS.yaw) * 24; ty = 13; tz = lz + Math.cos(camS.yaw) * 24; k = 4; }
  else if (G.inside) { const r = G.inside; tx = r.x + Math.sin(camS.yaw) * 9; ty = r.y + 4.2; tz = r.z + Math.cos(camS.yaw) * 9; lx = r.x; ly = r.y + 0.9; lz = r.z - 0.5; k = 6; }
  else if (build) { lx = build.x; ly = 0; lz = build.z; tx = lx + Math.sin(camS.yaw) * 20; ty = 22; tz = lz + Math.cos(camS.yaw) * 20; k = 5; }
  else {
    const f = veh || me, h = veh ? 2.2 : 1.5; camS.look -= dt;
    if (camS.look <= 0 && veh && Math.abs(veh.speed) > 0.5) camS.yaw = dampA(camS.yaw, f.ry + PI, 2.2, dt);
    lx = f.x; ly = h + (veh ? 0 : me.y || 0); lz = f.z; let d = camS.dist; const cp = Math.cos(camS.pitch), sp = Math.sin(camS.pitch);
    const roofAt = (x, z) => ROOFS.find(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1), mine = roofAt(lx, lz);
    for (let s = d; s > 2.5; s -= 0.5) { const x = lx + Math.sin(camS.yaw) * cp * s, z = lz + Math.cos(camS.yaw) * cp * s, y = h + sp * s, r = roofAt(x, z); d = s; if ((walkable(x, z) || veh) && (!r || r === mine || y < r.h - 0.5 || y > r.h + 1.2)) break; }
    tx = lx + Math.sin(camS.yaw) * cp * d; ty = h + sp * d; tz = lz + Math.cos(camS.yaw) * cp * d; k = 10;
    if (mine && ty > mine.h - 0.4) ty = mine.h - 0.4;   // under a tin roof the camera stays below it
  }
  camP.lerp(_p.set(tx, ty, tz), 1 - Math.exp(-k * dt)); camL.lerp(_q.set(lx, ly, lz), 1 - Math.exp(-(k + 4) * dt));
  if (window.__cam) window.__cam(camP, camL);
  cam.position.copy(camP); cam.lookAt(camL); sky.position.copy(cam.position);
  sun.position.set(camL.x - 26, 44, camL.z + 20); sun.target.position.set(camL.x, 0, camL.z); sun.target.updateMatrixWorld();
}
// input: the joystick walks (camera-relative), a drag on the view looks around, a tap does things, pinch zooms
const joy = { x: 0, y: 0, id: null }, keys = {};
{
  const J = $('joy'), K = $('knob');
  const mv = e => { const r = J.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } joy.x = dx; joy.y = dy; K.style.transform = `translate(${dx * 40}px,${dy * 40}px)`; };
  J.addEventListener('pointerdown', e => { joy.id = e.pointerId; J.setPointerCapture(e.pointerId); mv(e); Audio.resume(); });
  J.addEventListener('pointermove', e => { if (e.pointerId === joy.id) mv(e); });
  const up = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; K.style.transform = ''; }; J.addEventListener('pointerup', up); J.addEventListener('pointercancel', up);
  const gl = $('gl'), pts = new Map(); let drag = null, pinch = null;
  gl.addEventListener('pointerdown', e => { Audio.resume(); try { gl.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false }; else if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: camS.dist }; drag = null; } });
  gl.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; camS.dist = clamp(pinch.dist * pinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), 3.5, 24); return; } if (!drag || G.mini) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 10) drag.moved = true; if (drag.moved) { if (G.design) { camS.yaw -= dx * 0.01; } else if (G.inside) { camS.yaw = clamp(camS.yaw - dx * 0.006, -0.8, 0.8); } else if (build) { const k = 0.06; build.fx -= (Math.cos(camS.yaw) * dx + Math.sin(camS.yaw) * dy) * k; build.fz -= (-Math.sin(camS.yaw) * dx + Math.cos(camS.yaw) * dy) * k; placeGhost(); } else { camS.yaw -= dx * 0.008; camS.pitch = clamp(camS.pitch + dy * 0.004, 0.1, 1.2); camS.look = 2.5; } } drag.x = e.clientX; drag.y = e.clientY; });
  const end = e => { const wasPinch = !!pinch; pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (drag && !drag.moved && !wasPinch && performance.now() - drag.t < 600) tap(e.clientX, e.clientY); if (pts.size === 0) drag = null; };
  gl.addEventListener('pointerup', end); gl.addEventListener('pointercancel', e => { pts.delete(e.pointerId); drag = null; pinch = null; });
  gl.addEventListener('wheel', e => { camS.dist = clamp(camS.dist + e.deltaY * 0.01, 3.5, 24); }, { passive: true });
  addEventListener('keydown', e => { keys[e.key.toLowerCase()] = 1; }); addEventListener('keyup', e => { keys[e.key.toLowerCase()] = 0; });
}
const _ray = new THREE.Raycaster(), _ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function groundAt(cx, cy) { _ray.setFromCamera(new THREE.Vector2(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1), cam); return _ray.ray.intersectPlane(_ground, new THREE.Vector3()); }
const tapMark = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.62, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false })); tapMark.rotation.x = -PI / 2; tapMark.visible = false; tapMark.userData.t = 0; scene.add(tapMark);
function tap(cx, cy) {
  if (G.state !== 'play' || modalOpen() || G.design || G.inside) return;
  if (G.mini) { G.mini.tap(); return; }
  if (build) { const h = groundAt(cx, cy); if (h) { build.fx = h.x; build.fz = h.z; placeGhost(); } return; }
  if (veh) return;
  const t = pickTarget(cx, cy); if (t) { if (sel && sel.k === t.k) { closeBubble(); return; } openBubble(t); return; }
  closeBubble(); const h = groundAt(cx, cy); if (!h || Math.hypot(h.x - me.x, h.z - me.z) > 60) return;
  cancelJobs(); me.go(h.x, h.z, null, true); tapMark.position.set(h.x, 0.08, h.z); tapMark.visible = true; tapMark.userData.t = 0.8;
}
function walkTo(x, z) { cancelJobs(); me.go(x, z, null, true); tapMark.position.set(x, 0.08, z); tapMark.visible = true; tapMark.userData.t = 1.5; }
function updateMe(dt) {
  if (G.inside) { updateInside(dt); return; }
  if (G.mini) { G.mini.update(dt); me.a.obj.position.set(me.x, me.y, me.z); me.a.obj.rotation.y = me.ry; me.a.update(dt); return; }
  if (veh) { me.a.update(dt); return; }
  let jx = joy.x, jy = joy.y; if (keys.a || keys.arrowleft) jx -= 1; if (keys.d || keys.arrowright) jx += 1; if (keys.w || keys.arrowup) jy -= 1; if (keys.s || keys.arrowdown) jy += 1; const l = Math.min(1, Math.hypot(jx, jy));
  if (l > 0.15) {
    if (me.path.length || job) { cancelJobs(); me.stop(); }
    const fx = -Math.sin(camS.yaw), fz = -Math.cos(camS.yaw), rx = Math.cos(camS.yaw), rz = -Math.sin(camS.yaw), dx = fx * -jy + rx * jx, dz = fz * -jy + rz * jx, dl = Math.hypot(dx, dz) || 1;
    me.ry = dampA(me.ry, Math.atan2(dx, dz), 12, dt); const sp = l > 0.6 ? 5.6 : 2.4;
    const nx = me.x + dx / dl * sp * dt, nz = me.z + dz / dl * sp * dt; if (walkable(nx, nz)) { me.x = nx; me.z = nz; } else if (walkable(nx, me.z)) me.x = nx; else if (walkable(me.x, nz)) me.z = nz;
    me.moving = true; me.y += (groundY(me.x, me.z) - me.y) * Math.min(1, dt * 14); me.a.obj.position.set(me.x, me.y, me.z); me.a.obj.rotation.y = me.ry; me.a.play(sp > 5 ? 'run' : 'walk');
  } else {
    updateJob(dt); me.speed = me.path.length && Math.hypot(me.path[me.path.length - 1][0] - me.x, me.path[me.path.length - 1][1] - me.z) > 10 ? 6 : 4.2; me.run = true; me.update(dt);
    if (!job || !job.go) { if (me.moving) me.a.play(me.speed > 6 ? 'run' : 'jog'); else if (me.cheer > 0) { me.cheer -= dt; me.a.play('dance'); } else if (['run', 'jog', 'walk'].includes(me.a.clip)) me.a.play('idle'); }
  }
  me.a.update(dt);
}

// ---------------- Moti the dog, and treasure ----------------
const trea = { on: false, x: 0, z: 0, t: 40, life: 0, mound: null };
function petDog() { doJob({ at: [moti.x + Math.sin(moti.ry) * 1.1, moti.z + Math.cos(moti.ry) * 1.1], look: [moti.x, moti.z], clip: 'crouch', dur: 1.8, ico: '❤️', start: () => { moti.hold = 2; moti.stop(); moti.a.play('idle2'); sfx('woof'); }, per: 0.5, hit: () => popText('❤️', _p.set(moti.x + rnd(-0.3, 0.3), 1.1, moti.z), '#ff6a8a', 26, 0.9), done: () => { after(L.event(S, 'pet'), 'Moti loves you! 🐶'); moti.a.play('jump'); moti.hold = 1; vib(20); } }); }
function updateMoti(dt) {
  const d = moti; d.hold = Math.max(0, (d.hold || 0) - dt); const tgt = veh || me;
  if (d.hold <= 0) {
    let tx, tz, nearD = 2.5;
    if (trea.on) { tx = trea.x + 0.9; tz = trea.z + 0.5; nearD = 0.4; if ((d.barkT = (d.barkT || 0) - dt) <= 0 && Math.hypot(d.x - trea.x, d.z - trea.z) < 2) { d.barkT = 2.4; sfx('bark'); say(d, 'Bhow! Bhow! ✨', 1.2); d.a.play('eat'); d.hold = 1.2; } }
    else { tx = tgt.x - Math.sin(tgt.ry) * (veh ? 4 : 1.8) + Math.cos(tgt.ry) * 1.4; tz = tgt.z - Math.cos(tgt.ry) * (veh ? 4 : 1.8) - Math.sin(tgt.ry) * 1.4; }
    const far = Math.hypot(tx - d.x, tz - d.z);
    if (far > 30) { d.x = tx; d.z = tz; d.path = []; }
    else if (far > nearD + (d.moving ? 0 : 1.4) && (d.reT = (d.reT || 0) - dt) <= 0) { d.go(tx, tz, null, true); d.reT = 0.5; }
    if (!d.path.length && !d.moving && (d.idleT = (d.idleT || 3) - dt) <= 0) { d.idleT = rnd(4, 8); d.a.play(pick(['idle', 'idle2', 'sit', 'eat'])); d.hold = 2; }
  }
  d.speed = Math.max(6, Math.hypot(tgt.x - d.x, tgt.z - d.z) > 6 ? 9 : 5); d.update(dt);
  if (d.moving) d.a.play(d.speed > 6 ? 'run' : 'walk'); else if (['run', 'walk'].includes(d.a.clip)) d.a.play('idle');
  d.a.update(dt);
  if (S.done.includes('f1') && G.state === 'play' && !G.mini && !veh) {
    if (!trea.on && (trea.t -= dt) <= 0) { for (let i = 0; i < 30; i++) { const a = rnd(0, PI * 2), r = rnd(7, 15), x = me.x + Math.cos(a) * r, z = me.z + Math.sin(a) * r; if (walkable(x, z) && freeAt(x, z, 0)) { Object.assign(trea, { on: true, x, z, life: 70 }); trea.mound.position.set(x, 0, z); trea.mound.visible = true; sfx('bark'); break; } } const Qc = L.quest(S); trea.t = Qc && Qc.id === 'f5' ? rnd(5, 9) : rnd(60, 100); }
    if (trea.on) { if (Math.random() < dt * 5) puff(_p.set(trea.x + rnd(-0.5, 0.5), 0.4, trea.z + rnd(-0.5, 0.5)), 1, 0xffe066, { star: true, add: true, size: 0.45, speed: 1, life: 0.8, grav: -1.5 }); if ((trea.life -= dt) <= 0) { trea.on = false; trea.mound.visible = false; } }
  }
}
function digTreasure() { const at = [trea.x, trea.z]; doJob({ at: [at[0], at[1] + 1.1], look: at, clip: 'chop', tool: 'pick', dur: 2.4, per: 1.1, ico: '💰', hit: () => { sfx('dig'); chips(0x8a6a42, 8, _p.set(at[0], 0.3, at[1])); }, done: () => { if (!trea.on) return; trea.on = false; trea.mound.visible = false; const prize = pick([{ coins: 25 }, { coins: 40 }, { coins: 60 }, { wood: 4 }, { stone: 4 }, { coins: 100 }]); after(L.found(S, 'treasure', prize, 12), '💰 Treasure! ' + rewardText(prize), _p.set(at[0], 2.5, at[1])); rewardFly(prize, at[0], at[1]); sfx('coins'); sfx('fanfare', 0.2); confetti(at[0], at[1]); me.a.play('yes'); moti.a.play('jump'); moti.hold = 1.5; trea.t = rnd(40, 80); } }); }

// ---------------- the villagers: daily life, funny lines, quests and orders ----------------
const LINES = {
  sarpanch: ['Chai peeyoge, beta? ☕', 'In my time we walked 10 km to school! Uphill! Both ways! 😤', 'A good village is one big family 🙏', 'Meri moonchh dekhi? 40 saal ki mehnat! 😎'],
  ramu: ['Paani do, fasal lo! 💧', 'Tractor se jutaai, ekdum badhiya! 🚜', 'Mandi mein daam achha milta hai! ⚖️', 'Mustard fields look like gold in winter ✨'],
  shanti: ['My Gauri gives the sweetest milk! 🐄', 'Feed your animals with love 💛', 'Doodh dairy pe becho, zyada paisa! 🥛', 'Come, have some lassi! 🥛'],
  mohan: ['Taaza sabzi! Taaza taaza! 🥕', 'Best prices in the district, guaranteed* 😉', 'Bhai, mangoes are SO in demand! 🥭', 'Arre, aaj bahut bheed hai! 😅'],
  masterji: ['Two plus two is… four! Very good! 📚', 'Education is the light of the village 🪔', 'Who broke my chalk?! 😠', 'India has six lakh villages! 🇮🇳'],
};
const LOOK = {
  sarpanch: { wear: 'dhoti', top: 0xf4f0e6, cloth: 0xf4f0e6, hat: 'pagdi', hatCol: 0xff8a1a, hair: 'buzzed', beard: 1, hairCol: 0xe0e0e0, skin: 0.3 },
  ramu: { wear: 'dhoti', top: 0x8ab0d8, cloth: 0xf0ece0, hat: 'gamcha', hatCol: 0xe8302a, hair: 'buzzed', hairCol: 0x2a2a2a, skin: 0.15 },
  shanti: { fem: 1, wear: 'saree', top: 0xffc21a, cloth: 0x2a9a5a, border: 0xffc21a, hair: 'buns', skin: 0.4 },
  mohan: { wear: 'kurta', top: 0xffd23f, bottom: 0x3a4a7a, hat: 'topi', hair: 'parted', skin: 0.45 },
  masterji: { wear: 'kurta', top: 0xd8c8a0, bottom: 0xf4f0e6, glasses: 1, hair: 'parted', hairCol: 0xb8b8b8, beard: 1, skin: 0.35 },
};
const F0 = LAY.fields[0];
const SPOTS = {
  sarpanch: [{ at: [-1, 14.6], look: [-1, 19], clip: 'sit', dur: [10, 16], zzz: 1 }, { at: [2, 12], look: [0, 16], clip: 'talk', dur: [6, 9] }, { at: [-8, 18], look: [-8, 24], clip: 'fold', dur: [5, 8] }],
  ramu: [{ at: [F0[0] - 6, F0[1] + 9.2], look: [F0[0] - 6, F0[1]], clip: 'harvest', tool: 'sickle', dur: [6, 9] }, { at: [F0[0] + 6, F0[1] + 9.2], look: [F0[0] + 6, F0[1]], clip: 'plant', tool: 'seeds', dur: [5, 8] }, { at: [LAY.tubewell.x - 3, LAY.tubewell.z + 4], look: [LAY.tubewell.x, LAY.tubewell.z], clip: 'fold', dur: [4, 6] }],
  shanti: [{ at: [LAY.dairy.x - 4, LAY.dairy.z + 3], look: [LAY.dairy.x - 4, LAY.dairy.z], clip: 'fix', tool: 'bucket', dur: [6, 9] }, { at: [LAY.dairyShop.x, LAY.dairyShop.z + 4.5], look: [LAY.dairyShop.x, LAY.dairyShop.z], clip: 'talk', dur: [5, 7] }, { at: [LAY.dairy.x + 6, LAY.dairy.z + 8], look: [LAY.dairy.x, LAY.dairy.z], clip: 'carry', tool: 'basket', dur: [4, 6] }],
  mohan: [{ at: [LAY.stall.x, LAY.stall.z + 3.2], look: [LAY.stall.x, LAY.stall.z + 8], clip: 'talk', dur: [7, 11], shout: 1 }, { at: [LAY.kirana.x, LAY.kirana.z + 4.5], look: [LAY.kirana.x, LAY.kirana.z + 9], clip: 'phone', dur: [4, 6] }],
  masterji: [{ at: [LAY.school.x, LAY.school.z - 6], look: [LAY.school.x, LAY.school.z - 12], clip: 'talk', dur: [8, 12] }, { at: [3, 4], look: [0, 10], clip: 'fold', dur: [5, 7] }],
};
function makeVillagers() {
  for (const [id, N] of Object.entries(NPCS)) { const sp = SPOTS[id][0], v = new Walker(H.villager(LOOK[id]), sp.at[0], sp.at[1], 3); v.id = id; v.N = N; v.spot = sp; v.t = rnd(1, 5); v.a.play('idle'); hold(v, sp.tool || null); npcs.push(v); }
  const mk = (look, x, z, name, lines, kind) => { const v = new Walker(H.villager(look), x, z, 2.6); v.name = name; v.talk = 1; v.lines = lines; v.kind = kind; extras.push(v); return v; };
  mk({ fem: 1, wear: 'saree', top: 0xe84a2a, cloth: 0xa82a6a, border: 0xffd23f, hair: 'buns', skin: 0.3 }, LAY.well.x, LAY.well.z + 3, '👩 Kamla Bua', ['Paani bharna hai… phir se! 😅', 'Khaana khaya, beta? 🍛', 'Gaon kitna sundar ho gaya! 🌸'], 'kamla');
  mk({ fem: 1, wear: 'saree', top: 0xf4f0e6, cloth: 0xf4f0e6, border: 0x2a5ab0, hair: 'buns', hairCol: 0xe0e0e0, glasses: 1, skin: 0.35 }, LAY.house.x + 8, LAY.house.z + 8, '👵 Dadi Maa', ['Aao beta, laddoo khao! 🍬', 'Tumhare dada bade natkhat the 😂', 'Hehehe! 😂'], 'dadi');
  const c = LAY.cricket; [['👦 Pappu', 0xff6a2a, c.bat[0] - 0.2, c.z, 'bat'], ['👦 Golu', 0x4ad88a, c.bowl[0], c.z, 'bowl'], ['👧 Munni', 0xff4a9a, c.x + 1, c.z + 4, 'field'], ['👦 Chotu', 0xffd23f, c.bat[0] - 2.4, c.z, 'keep']].forEach(([n, col, x, z, role], i) => { const k = mk(i === 2 ? { fem: 1, kid: 1, wear: 'kurta', top: col, bottom: 0xf8f0e8, hair: 'long' } : { kid: 1, wear: 'kurta', top: col, bottom: 0x3a4a7a, hair: i ? 'buzzed' : 'parted' }, x, z, n, ['Bhaiya, ek over khelo na! 🏏', 'Main agla Virat Kohli banunga! 😎', 'Golu hamesha pehle out hota hai! 😂'], 'kid'); k.kid = role; k.home = [x, z]; if (role === 'bat') hold(k, 'bat'); });
  // villagers walking the lanes
  const lane = ROADS.filter(r => !r.pakka).flatMap(r => { const out = []; for (let i = 0; i < r.pts.length - 1; i++) { const [a, b] = [r.pts[i], r.pts[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10); for (let k = 0; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } return out; }).filter(([x, z]) => Math.abs(x) < 86 && z > -50 && z < 70);
  for (let i = 0; i < 12; i++) { const [x, z] = pick(lane), fem = i % 2 === 1; const w = mk(fem ? { fem: 1, wear: 'saree', top: pick([0xffc21a, 0xe84a2a, 0x2a8ad8]), cloth: pick([0xd82a6a, 0x2a9a5a, 0x8a3ad8, 0xff8a1a]), hair: 'buns', skin: rnd(0.2, 0.6) } : { wear: pick(['kurta', 'dhoti']), top: pick([0xf4f0e6, 0x8ab0d8, 0xd8a8a8, 0xa8c8a8]), cloth: 0xf0ece0, bottom: pick([0xf4f0e6, 0x3a3a4a]), hat: pick(['gamcha', 'pagdi', null, 'topi']), hatCol: pick([0xe8302a, 0xffffff, 0xff8a1a]), hair: 'buzzed', beard: Math.random() < 0.4 ? 1 : 0, skin: rnd(0.1, 0.5) }, x, z, fem ? pick(['👩 Radha', '👩 Geeta', '👩 Sunita']) : pick(['👨 Bholu', '👨 Raju', '👨 Kishan']), fem ? ['Bazaar ja rahi hoon 🛍️', 'Aaj garmi bahut hai! ☀️', 'Namaste ji 🙏'] : ['Ram Ram! 🙏', 'Fasal achhi hai is baar 🌾', 'Chai ho jaaye? ☕'], 'walker'); w.lane = lane; if (!fem && Math.random() < 0.5) hold(w, 'stick'); }
  // Shanti's tethered cows and buffaloes near houses
  for (const [x, z, ry] of decorCows.slice(0, 8)) { if (!walkable(x, z)) continue; const b = new Walker(A.animal(Math.random() < 0.4 ? 'cow' : 'cow', Math.random() < 0.35 ? 0x3a3a3a : undefined), x, z, 1); b.ry = ry + PI / 2; b.decor = 1; extras.push(b); colliders.push({ x, z, r: 0.9 }); }
}
function npcActs(v) {
  const order = S.orders.find(o => o.npc === v.id), out = [], spot = () => [v.x + Math.sin(v.ry) * 1.6, v.z + Math.cos(v.ry) * 1.6];
  out.push({ ico: '💬', label: 'TALK', hint: 'talk', fn: () => doJob({ at: spot(), look: [v.x, v.z], dur: 0.1, done: () => talk(v) }) });
  if (order) out.push({ ico: ITEMS[order.item].ico, label: `GIVE ${order.n}`, hint: 'give', dis: L.count(S, order.item) < order.n, fn: () => doJob({ at: spot(), look: [v.x, v.z], dur: 0.1, done: () => giveOrder(v, order) }) });
  if (v.spot && v.spot.zzz) out.push({ ico: '📢', label: 'WAKE UP', fn: () => doJob({ at: spot(), look: [v.x, v.z], clip: 'throw', once: true, dur: 1, done: () => { v.wake = 1.6; v.spot = SPOTS[v.id][1]; v.t = 5; say(v, 'Haan?! Kaun?! Main jaag raha tha! 😳', 2.6); sfx('gateBad'); setTimeout(() => { say(me, 'Hahaha! 😂', 1.5); }, 1300); after(L.found(S, 'wake', { coins: 5 }, 2)); } }) });
  return out;
}
const talkSeen = {};
function updateVillagers(dt) {
  for (const v of npcs) {
    if (v.dancing) continue; v.t -= dt; const nearMe = Math.hypot(v.x - me.x, v.z - me.z) < 45;
    if (v.talking) { v.face(me.x, me.z, dt, 8); v.a.play('talk'); }
    else if (v.wake > 0) { v.wake -= dt; v.a.play('no'); }
    else if (v.react > 0) { v.react -= dt; v.a.play('yes'); v.face(me.x, me.z, dt, 6); }
    else if (v.blocked > 0) { v.blocked -= dt; v.a.play('no'); }
    else if (v.path.length) v.a.play('walk');
    else if (v.t <= 0) { const sp = pick(SPOTS[v.id]); v.spot = sp; hold(v, null); v.t = 99; v.go(sp.at[0], sp.at[1], () => { v.t = rnd(...sp.dur); hold(v, sp.tool || null); }); }
    else { const sp = v.spot; if (sp) { if (v.lookAtMe > 0) { v.lookAtMe -= dt; v.face(me.x, me.z, dt, 8); v.a.play(sp.clip === 'sit' ? 'sittalk' : 'talk'); } else { v.face(sp.look[0], sp.look[1], dt, 5); v.a.play(sp.clip); } if (sp.zzz && Math.random() < dt * 0.4) { say(v, 'Zzz… 💤', 1.4, 1); if (nearMe && Math.random() < 0.3) sfx('snore'); } if (sp.shout && Math.random() < dt * 0.12) say(v, pick(['Taaza sabzi! 🥕', 'Aam le lo, aam! 🥭', 'Sasta, sundar, tikau! 😄'])); } }
    if (!v.talking && Math.random() < dt * 0.02 && nearMe && !says.some(s => s.m === v) && !(v.spot && v.spot.zzz)) say(v, pick(LINES[v.id]), 3);
    v.update(dt); if (nearMe) v.a.update(dt);
    const Qc = L.quest(S), m = Qc && Qc.giver === v.id && !talkSeen[Qc.id] && Qc.target !== null ? '❗' : S.orders.some(o => o.npc === v.id) ? '📦' : '';
    if (m && !says.some(s => s.m === v) && Math.random() < dt * 0.7) say(v, m, 1.6, 1);
  }
  for (const v of extras) {
    const nearMe = Math.hypot(v.x - me.x, v.z - me.z) < 45;
    if (v.decor) { if (nearMe) { v.a.play(Math.sin(G.t * 0.3 + v.x) > 0.2 ? 'eat' : 'idle'); v.a.update(dt); } v.update(dt); if (nearMe && Math.random() < dt * 0.01) sfx('moo'); continue; }
    if (v.chat > 0) { v.chat -= dt; v.face(me.x, me.z, dt, 8); v.a.play('talk'); }
    else if (v.kind === 'kamla') { if (!v.path.length && (v.t = (v.t || 3) - dt) <= 0) { const stops = [[LAY.well.x, LAY.well.z + 3], [LAY.house.x + 10, LAY.house.z + 8], [-30, 40], [10, 40], [LAY.stall.x - 3, LAY.stall.z + 4]]; v.i = ((v.i || 0) + 1) % stops.length; v.go(...stops[v.i]); v.t = rnd(3, 6); } hold(v, 'pot'); v.a.play(v.path.length ? 'carry' : 'idle'); }
    else if (v.kind === 'dadi') { v.a.play(Math.sin(G.t * 0.25) > 0.75 ? 'sittalk' : 'sit'); }
    else if (v.kind === 'walker') { if (!v.path.length && (v.t = (v.t || 2) - dt) <= 0) { const [x, z] = pick(v.lane); v.go(x + rnd(-1, 1), z + rnd(-1, 1)); v.t = rnd(4, 10); } v.a.play(v.path.length ? 'walk' : (v.toolK === 'stick' ? 'fold' : 'idle')); }
    else if (v.kind === 'kid') kidLife(v, dt);
    if (nearMe && Math.random() < dt * 0.012 && v.lines && !says.some(s => s.m === v)) say(v, pick(v.lines), 2.6);
    v.update(dt); if (nearMe) v.a.update(dt);
  }
}
function kidLife(v, dt) {
  if (G.mini && G.mini.cricket) return; const c = LAY.cricket;
  if (v.kid === 'bowl') { v.ry = -PI / 2; v.a.play(Math.floor(G.t / 2.2) % 2 ? 'throw' : 'idle'); }
  else if (v.kid === 'bat') { v.ry = PI / 2; v.a.play(Math.floor(G.t / 2.2) % 2 ? 'swing' : 'idle'); }
  else if (v.kid === 'keep') { v.ry = PI / 2; v.a.play('crouch'); }
  else { if (!v.path.length && (v.t = (v.t || 2) - dt) <= 0) { v.t = rnd(2, 4); v.go(c.x + rnd(-6, 6), c.z + rnd(-4, 4), null, true); } v.a.play(v.path.length ? 'jog' : 'dance'); }
  if (Math.random() < dt * 0.03 && Math.hypot(me.x - c.x, me.z - c.z) < 25) sfx('kids');
}
function chat(v) { doJob({ at: [v.x + Math.sin(v.ry) * 1.5, v.z + Math.cos(v.ry) * 1.5], look: [v.x, v.z], dur: 0.2, done: () => { v.chat = 2.6; say(v, pick(v.lines), 2.6); sfx('talk', 0, { w: pick(['arre', 'haan ji', 'beta']), f0: v.a.spec.kid ? 300 : v.a.spec.fem ? 240 : 140, fk: 1.05 }); } }); }
function talk(v) {
  v.talking = true; const Qc = L.quest(S), mine = Qc && Qc.giver === v.id, order = S.orders.find(o => o.npc === v.id);
  sfx('talk', 0, { w: pick(['namaste', 'haan ji', 'arre', 'beta']), f0: { sarpanch: 115, ramu: 135, shanti: 255, mohan: 160, masterji: 145 }[v.id], fk: v.id === 'shanti' ? 1.12 : 0.95 });
  let body = ''; if (mine) { talkSeen[Qc.id] = 1; body = `<p>${Qc.text}</p><p class="tip">👉 ${Qc.hint}</p>`; } else if (order) { const n = L.count(S, order.item); body = `<p>${order.text}</p><div class="card"><div class="ico">${ITEMS[order.item].ico}</div><div class="txt"><b>${order.n} × ${ITEMS[order.item].name}</b><span class="cost">You have ${n} · Reward 🪙${order.reward}</span></div><button class="btn small green" id="giveB" ${n < order.n ? 'disabled' : ''}>GIVE</button></div>`; } else body = `<p>${pick(LINES[v.id])}</p>`;
  openModal(`<div class="talk"><div class="face">${v.N.ico}</div><div><b>${v.N.name}</b> <span class="tip">${v.N.role}</span>${body}</div></div><div class="row"><button class="btn" id="cB">OK</button></div>`);
  const end = () => { closeModal(); v.talking = false; questCard(); }; if ($('giveB')) $('giveB').onclick = () => { end(); giveOrder(v, order); }; $('cB').onclick = () => { sfx('pop'); end(); };
}
function giveOrder(v, order) { const r = after(L.fulfil(S, order.uid, now())); if (r.ok) { sfx('coins'); say(v, pick(['Dhanyavaad beta! 🙏', 'Bahut badhiya! 😄', 'Jeete raho! 🙌']), 2.4); v.react = 2; rewardFly({ coins: r.reward }, v.x, v.z); } }

// ---------------- your animals: cattle in the dairy shed, hens at the poultry farm ----------------
function syncAnimals() {
  const keep = new Set(); let ci = 0, hi = 0;
  S.animals.forEach(a => { keep.add(a.uid); const chick = a.kind === 'chicken'; const idx = chick ? hi++ : ci++; if (herd.has(a.uid)) return; const P2 = chick ? LAY.poultry : LAY.dairy; const x = P2.x - P2.w / 2 + 2 + (idx % 6) * (P2.w - 4) / 5, z = P2.z + (chick ? rnd(-2, 2) : -1 + Math.floor(idx / 6) * 3); const h = new Walker(chick ? C.chicken(pick([0xf4f0e8, 0xc8783a, 0x8a5a3a])) : A.animal('cow', a.kind === 'buffalo' ? 0x3a3a3a : undefined), x, z, chick ? 1.4 : 0.7); if (chick) h.a.obj.scale.setScalar(1.1); h.ry = chick ? rnd(0, 6) : PI; h.ad = a; h.home = [x, z]; h.t = rnd(1, 4); herd.set(a.uid, h); });
  for (const [uid, h] of herd) if (!keep.has(uid)) { scene.remove(h.a.obj); herd.delete(uid); }
}
function updateAnimals(dt) {
  const t = now();
  for (const h of herd.values()) {
    const a = S.animals.find(q => q.uid === h.ad.uid); if (!a) continue; h.ad = a; const chick = a.kind === 'chicken'; h.eat = Math.max(0, (h.eat || 0) - dt); h.t -= dt;
    if (chick && h.t <= 0) { h.t = rnd(2, 5); h.path = [[h.home[0] + rnd(-1.5, 1.5), h.home[1] + rnd(-1.5, 1.5)]]; }
    if (h.path.length) { const [tx, tz] = h.path[0], dx = tx - h.x, dz = tz - h.z, dd = Math.hypot(dx, dz); if (dd < 0.2) h.path = []; else { h.x += dx / dd * h.speed * dt; h.z += dz / dd * h.speed * dt; h.ry = dampA(h.ry, Math.atan2(dx, dz), 5, dt); } }
    h.moving = h.path.length > 0; h.a.obj.position.set(h.x, 0, h.z); h.a.obj.rotation.y = h.ry; const st = L.animalState(a, t);
    if (h.eat <= 0) h.a.play(h.moving ? (chick ? 'run' : 'walk') : st === 'hungry' ? (chick ? 'flap' : 'headlow') : st === 'ready' ? 'idle2' : 'eat');
    if (Math.hypot(h.x - me.x, h.z - me.z) < 45) h.a.update(dt);
    const ic = st === 'hungry' ? '🌾' : st === 'ready' ? ITEMS[ANIMALS[a.kind].product].ico : ''; if (ic && Math.random() < dt * 0.3 && !says.some(s => s.m === h)) { h.h = chick ? 1 : 2; say(h, ic, 1.6, 1); }
  }
}

// ---------------- funny village events ----------------
const EVENTS = ['cow', 'donkey', 'baraat', 'chicken'];
function startEvent(kind) {
  if (kind === 'cow') { const F = pick(FIELDS), c = new Walker(A.animal('cow'), F.x - F.w / 2 - 12, F.z, 2.6); const E2 = G.ev = { kind, g: c, phase: 'in', t: 0, target: () => ({ k: 'ev', x: c.x, z: c.z, h: 2, r: 1.4, mov: c, title: () => '🐄 A stray cow is eating the crops!', acts: () => [{ ico: '👋', label: 'SHOO!', hint: 'event', fn: () => chase(E2) }] }) }; c.go(F.x + rnd(-6, 6), F.z + rnd(-3, 3), () => { E2.phase = 'eat'; c.a.play('eat'); }, true); setTimeout(() => { const r = npcs.find(v => v.id === 'ramu'); if (r) { say(r, 'Arre! Gaay khet mein ghus gayi! 😱', 3); r.blocked = 3; } }, 1500); music('chaos'); }
  if (kind === 'donkey') { const c = new Walker(A.animal('donkey'), 0, 60, 1.4); const E2 = G.ev = { kind, g: c, phase: 'in', t: 0, target: () => ({ k: 'ev', x: c.x, z: c.z, h: 1.8, r: 1.4, mov: c, title: () => '🫏 A stubborn donkey is blocking the lane!', acts: () => [{ ico: '💪', label: 'PUSH', hint: 'event', fn: () => pushDonkey(E2) }, { ico: '🌾', label: 'FODDER', dis: L.count(S, 'fodder') < 1, fn: () => feedDonkey(E2) }] }) }; c.go(0, 20, () => { E2.phase = 'sit'; c.a.play('headlow'); say(c, 'Hee-haw! 😌', 2); }); setTimeout(() => { const k = extras.find(v => v.kind === 'kamla'); if (k) say(k, 'Arre, yeh gadha phir raasta rok ke baitha hai! 🙄', 3); }, 5000); }
  if (kind === 'baraat') { const horse = new Walker(A.animal('horse', 0xf4f0e8), 0, 64, 1.3); const crowd = [horse, ...[{ wear: 'kurta', top: 0xfff0c8, bottom: 0xfff0c8, hat: 'pagdi', hatCol: 0xd8302a }, { wear: 'dhoti', top: 0xffd23f, cloth: 0xf0ece0, hat: 'pagdi', hatCol: 0xe8302a, beard: 1 }, { fem: 1, wear: 'saree', top: 0xffc21a, cloth: 0xd82a6a, hair: 'buns' }, { kid: 1, wear: 'kurta', top: 0xff6a2a, bottom: 0xf4f0e6 }, { fem: 1, wear: 'saree', top: 0x2a8ad8, cloth: 0xffa21a, hair: 'buns' }].map((lk, i) => { const m = new Walker(H.villager(lk), (i % 2 ? -1 : 1) * 1.6, 66 + i * 1.5, 1.3); if (i === 1) hold(m, 'pot'); return m; })];
    const E2 = G.ev = { kind, crowd, g: crowd[1], phase: 'walk', t: 0, target: () => ({ k: 'ev', x: crowd[1].x, z: crowd[1].z, h: 2.6, r: 3, mov: crowd[1], title: () => '🎉 Wedding Baraat!', acts: () => [{ ico: '💃', label: 'DANCE!', hint: 'event', fn: () => joinDance(E2) }] }) };
    crowd.forEach((m, i) => m.go(m.x, 18 + i * 1.5)); music('parade'); say(crowd[2], 'Dhol baaje! 🥁🎶', 3); setTimeout(() => say(crowd[1], 'Aao, naacho humare saath! 💃', 3), 2500); }
  if (kind === 'chicken') { const P2 = LAY.poultry, ch = new Walker(C.chicken(0xf4f0e8), P2.at[0], P2.at[1] + 1, 4.4); ch.a.obj.scale.setScalar(1.5); const E2 = G.ev = { kind, g: ch, phase: 'run', t: 0, target: () => ({ k: 'ev', x: ch.x, z: ch.z, h: 1.1, r: 1.3, mov: ch, title: () => '🐔 Runaway Chicken!', acts: () => [{ ico: '🙌', label: 'CATCH!', hint: 'chicken', fn: () => { E2.chasing = true; say(me, 'Ruk ja, murgi! 🏃', 1.4); } }] }) }; sfx('squawk'); say(ch, 'Bawk bawk! 🐔💨', 2); const sh = npcs.find(v => v.id === 'shanti'); if (sh) say(sh, 'Meri murgi bhaag gayi! Pakdo! 😱', 3); music('duck'); }
}
function endEvent(keep) { const e = G.ev; if (!e) return; G.ev = null; G.evT = rnd(60, 100); if (sel && sel.k === 'ev') closeBubble(); G.leaving.push({ e, t: keep ? 0 : 6, gone: () => { if (e.g) scene.remove(e.g.a.obj); if (e.crowd) e.crowd.forEach(m => scene.remove(m.a.obj)); } }); music(musicBase); }
function chase(E2) { cancelJobs(); E2.chasing = true; me.go(E2.g.x, E2.g.z, null, true); say(me, pick(['Bhaag yahan se! 😤', 'Ruk ja! 🏃', 'Hat hat hat!']), 1.5); }
function pushDonkey(E2) { const c = E2.g; doJob({ at: [c.x, c.z + 1.8], look: [c.x, c.z], clip: 'push', dur: 3.2, per: 0.8, ico: '💪', hit: b => { sfx('horn'); say(c, pick(['Hee-haw! 😑', 'Nahi! 🙅', 'Hee…?']), 0.8); if (b === 3) say(me, 'Uff! Kitna ziddi hai! 😫', 1.5); }, done: () => { c.go(-30, 30, null, true); c.speed = 2.2; say(c, 'Hee-haw! 😤', 2); after(L.found(S, 'cow', { coins: 20 }, 8), '+🪙20 Lane clear! 🛣️'); rewardFly({ coins: 20 }, c.x, c.z); endEvent(); } }); }
function feedDonkey(E2) { const c = E2.g; doJob({ at: [c.x + 1.3, c.z + 1.3], look: [c.x, c.z], clip: 'crouch', dur: 1.4, ico: '🌾', done: () => { S.inv.fodder = Math.max(0, L.count(S, 'fodder') - 1); c.a.play('eat'); say(c, 'Mmm! 😋', 2); setTimeout(() => c.go(-30, 30, null, true), 1500); after(L.found(S, 'cow', { coins: 30 }, 10), '+🪙30 Happy donkey!'); rewardFly({ coins: 30 }, c.x, c.z); endEvent(); } }); }
function joinDance(E2) { doJob({ at: [E2.crowd[1].x + 2.2, E2.crowd[1].z + 1], look: [E2.crowd[1].x, E2.crowd[1].z], clip: 'dance', dur: 6, ico: '💃', per: 1.2, hit: b => { confetti(me.x, me.z, 10); if (b === 1) say(me, 'Balle balle! 🕺', 1.6); if (b === 3) say(E2.crowd[1], 'Wah! Kya naach hai! 🤩', 2); }, done: () => { after(L.found(S, 'dance', { coins: 40 }, 15), '+🪙40 Mithai for you! 🍬'); rewardFly({ coins: 40 }, me.x, me.z); E2.phase = 'leave'; E2.crowd.forEach(m => m.go(m.x, -40)); } }); }
function updateEvent(dt) {
  for (const l of G.leaving) { l.t -= dt; for (const m of l.e.crowd || [l.e.g]) if (m) { m.update(dt); m.a.update(dt); if (m.moving) m.a.play(m.a.spec ? 'walk' : 'run'); } if (l.t <= 0) { l.gone(); l.done = 1; } }
  G.leaving = G.leaving.filter(l => !l.done);
  if (G.state !== 'play') return;
  if (!G.ev) { const Qc = L.quest(S); if (Qc && Qc.id === 'f4') G.evT = Math.min(G.evT, 3); if (!G.mini && !veh && S.done.includes('q3') && (G.evT -= dt) <= 0) startEvent(Qc && Qc.id === 'f4' ? 'chicken' : pick(EVENTS)); return; }
  const e = G.ev; e.t += dt; if (e.g && e.kind !== 'baraat') { e.g.update(dt); e.g.a.update(dt); }
  if (e.kind === 'cow') { const g = e.g, d = Math.hypot(me.x - g.x, me.z - g.z); if (g.moving) g.a.play('run'); if (e.chasing) { if ((e.re = (e.re || 0) - dt) <= 0) { me.go(g.x, g.z, null, true); e.re = 0.4; } if (d < 3.5) { g.speed = 6; g.go(g.x - 30, g.z + 10, null, true); say(g, 'MOOOO! 😱', 2); sfx('moo'); e.chasing = false; me.stop(); after(L.found(S, 'goat', { coins: 15 }, 8), '+🪙15 Crops saved! 🌾'); rewardFly({ coins: 15 }, g.x, g.z); const r = npcs.find(v => v.id === 'ramu'); if (r) { r.react = 2; say(r, 'Shukriya beta! 😂👏', 2.4); } endEvent(); return; } } else if (e.phase === 'eat') { g.a.play('eat'); if (Math.random() < dt * 0.3) say(g, pick(['Nom nom 😋', 'Mooo 🌾', '*chomp chomp*']), 1.4); } if (!e.chasing && e.t > 50) { g.go(-80, g.z, null, true); endEvent(); } }
  if (e.kind === 'donkey') { if (e.phase === 'sit') e.g.a.play('headlow'); else if (e.g.moving) e.g.a.play('walk'); if (e.t > 70) { e.g.go(-30, 30); endEvent(); } }
  if (e.kind === 'baraat') { for (const m of e.crowd) { m.update(dt); m.a.update(dt); m.a.play(m.a.spec ? 'dance' : m.moving ? 'walk' : 'idle'); } if (Math.random() < dt * 0.8) sfx('kids'); if (e.t > 50 && e.phase === 'walk') { e.phase = 'leave'; e.crowd.forEach(m => m.go(m.x, -40)); } if (e.phase === 'leave' && !e.crowd[1].path.length) endEvent(true); }
  if (e.kind === 'chicken') { const ch = e.g, dx = ch.x - me.x, dz = ch.z - me.z, d = Math.hypot(dx, dz); if (e.chasing && (e.re = (e.re || 0) - dt) <= 0) { me.go(ch.x, ch.z, null, true); e.re = 0.3; } if ((d < 7 && !ch.path.length) || (e.chasing && d < 7 && (e.fl = (e.fl || 0) - dt) <= 0)) { e.fl = 0.5; let a = Math.atan2(dx, dz) + rnd(-0.9, 0.9); for (let k = 0; k < 8; k++) { const tx = ch.x + Math.sin(a) * 5, tz = ch.z + Math.cos(a) * 5; if (walkable(tx, tz)) { ch.path = [[tx, tz]]; break; } a += 0.8; } if (Math.random() < 0.3) sfx('squawk'); } ch.a.play(ch.moving ? 'run' : 'idle'); if (d < 1.3) { puff(_p.set(ch.x, 0.6, ch.z), 18, 0xffffff, { size: 0.35, speed: 3, life: 1, grav: 2 }); sfx('squawk'); vib(40); me.stop(); me.cheer = 1.4; say(me, 'Pakad liya! 🐔🙌', 1.8); after(L.found(S, 'chicken', { coins: 15 }, 10), '+🪙15 Got it!'); rewardFly({ coins: 15 }, ch.x, ch.z); e.chasing = false; const sh = npcs.find(v => v.id === 'shanti'); if (sh) { sh.react = 2; say(sh, 'Shabash! Meri pyaari murgi! 🐔💛', 2.4); } endEvent(true); } else if (e.t > 80 && !e.chasing) endEvent(true); }
}

// ---------------- mini-games: fishing at the jetty, gully cricket with the kids ----------------
const gameMsg = t => { $('gameMsg').innerHTML = t; };
function startMini(m) { G.mini = m; closeBubble(); cancelJobs(); $('hud').classList.add('mini'); $('bigB').textContent = m.label; $('bigB').classList.remove('hot'); }
function endMini() { if (!G.mini) return; const m = G.mini; G.mini = null; if (m.cleanup) m.cleanup(); hold(me, null); $('hud').classList.remove('mini'); music(musicBase); }
$('bigB').addEventListener('pointerdown', e => { e.stopPropagation(); Audio.resume(); if (G.mini) G.mini.tap(); });
$('quitB').onclick = () => { sfx('pop'); endMini(); };
let bobber = null, fline = null;
function startFishing() {
  const sx = LAY.jetty.x, sz = LAY.jetty.at[1]; me.x = sx; me.z = sz; me.ry = PI; me.stop(); me.y = 0.5; hold(me, 'rod'); me.a.play('sit');
  if (!bobber) { bobber = new THREE.Group(); bobber.add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshLambertMaterial({ color: 0xff2a2a })), new THREE.Mesh(new THREE.SphereGeometry(0.131, 10, 8, 0, PI * 2, PI / 2, PI / 2), new THREE.MeshLambertMaterial({ color: 0xffffff }))); scene.add(bobber); fline = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffffff })); fline.frustumCulled = false; scene.add(fline); }
  bobber.visible = fline.visible = false; const F = { st: 'idle', t: 0, fx: 0, fz: 0, caught: 0 }, tp = new THREE.Vector3();
  const cast = () => { F.st = 'cast'; F.t = 0; F.fx = sx + rnd(-1.5, 1.5); F.fz = sz - rnd(3.5, 5); F.wait = rnd(1.5, 4); bobber.visible = fline.visible = true; sfx('reel'); gameMsg('🎣 Wait for the float to <b>dip</b>…'); $('bigB').textContent = 'WAIT…'; };
  startMini({ label: 'CAST', cam(P2, Lk) { P2.set(sx + 4, 3.6, sz + 5); Lk.set(sx - 0.5, 0.6, sz - 3); },
    tap() { if (F.st === 'idle' || F.st === 'gone' || F.st === 'got') { cast(); return; } if (F.st === 'wait' || F.st === 'cast') { F.st = 'gone'; F.t = 0; gameMsg('Too early! 🐟💨 Tap CAST to try again'); sfx('splash'); $('bigB').textContent = 'CAST'; bobber.visible = fline.visible = false; return; } if (F.st === 'bite') { F.st = 'reel'; F.t = 0; sfx('reel'); vib(40); const f = lambertize(M.fish(pick([0xc8a050, 0x8a9aa8, 0xd87a3a, 0x6a8a4a]))); f.position.set(F.fx, 0.2, F.fz); scene.add(f); F.fish = f; puff(_p.set(F.fx, 0.2, F.fz), 16, 0xc8e8ff, { size: 0.35, speed: 3, life: 0.6, grav: 8 }); } },
    update(dt) { F.t += dt; me.a.play('sit'); me.a.update(dt); if (me.a.tool) { me.a.tool.updateWorldMatrix(true, true); tp.set(0, 2.3, 0); me.a.tool.localToWorld(tp); }
      if (F.st === 'cast') { const k = Math.min(1, F.t / 0.6); bobber.position.set(tp.x + (F.fx - tp.x) * k, tp.y + (0.12 - tp.y) * k + Math.sin(k * PI) * 2, tp.z + (F.fz - tp.z) * k); if (k >= 1) { F.st = 'wait'; F.t = 0; sfx('plop'); } }
      else if (F.st === 'wait') { bobber.position.set(F.fx, 0.14 + Math.sin(F.t * 3) * 0.03, F.fz); if (F.t > F.wait) { F.st = 'bite'; F.t = 0; sfx('plop'); vib(25); gameMsg('❗ PULL NOW! ❗'); $('bigB').textContent = 'PULL!'; $('bigB').classList.add('hot'); } }
      else if (F.st === 'bite') { bobber.position.set(F.fx, 0.02 - Math.abs(Math.sin(F.t * 18)) * 0.14, F.fz); if (F.t > 1.0) { F.st = 'gone'; F.t = 0; gameMsg('It got away! 😅 Be quicker. Tap CAST'); $('bigB').textContent = 'CAST'; $('bigB').classList.remove('hot'); bobber.visible = fline.visible = false; } }
      else if (F.st === 'reel') { const k = Math.min(1, F.t / 0.8); F.fish.position.set(F.fx + (me.x - F.fx) * k, 0.2 + Math.sin(k * PI) * 2.6 + k, F.fz + (me.z - F.fz) * k); F.fish.rotation.x += dt * 12; bobber.position.copy(F.fish.position); $('bigB').classList.remove('hot'); if (k >= 1) { scene.remove(F.fish); F.fish = null; F.st = 'got'; F.caught++; after(L.found(S, 'fish', { fish: 1 }, 6), '+1 🐟 Fish!'); rewardFly({ fish: 1 }, me.x, me.z); sfx('coins'); gameMsg(`🎉 Caught one! (${F.caught}) Tap CAST for more`); $('bigB').textContent = 'CAST'; bobber.visible = fline.visible = false; } }
      if (bobber.visible) { const a = fline.geometry.attributes.position; a.setXYZ(0, tp.x, tp.y, tp.z); a.setXYZ(1, bobber.position.x, bobber.position.y + 0.1, bobber.position.z); a.needsUpdate = true; } },
    cleanup() { bobber.visible = fline.visible = false; if (F.fish) scene.remove(F.fish); me.y = 0; me.x = sx; me.z = LAY.jetty.z + 3.8; } });
  gameMsg('🎣 Tap <b>CAST</b> to throw your line'); music('chill');
}
let ballM = null;
function startCricket() {
  const c = LAY.cricket, [bx, bz] = c.bat; me.x = bx; me.z = bz; me.ry = PI / 2; me.stop(); hold(me, 'bat');
  const bow = extras.find(v => v.kid === 'bowl'), bat0 = extras.find(v => v.kid === 'bat'); if (bat0) { bat0.x = c.x; bat0.z = c.z + 5; bat0.ry = PI; hold(bat0, null); }
  if (!ballM) { ballM = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshLambertMaterial({ color: 0xd82a2a })); ballM.castShadow = true; scene.add(ballM); } ballM.visible = false;
  const R = { ball: 0, runs: 0, st: 'wait', t: 0, v: null, scored: [] }; let swingT = 0;
  const shot = runs => { R.runs += runs; R.scored.push(runs); if (runs >= 4) { sfx('kids'); sfx('fanfare', 0.15); for (const k of extras) if (k.kid) k.a.play('yes'); confetti(bx + 4, bz); } else if (runs) sfx('pop'); popText(runs === 6 ? 'SIX! 🎉' : runs === 4 ? 'FOUR! 🔥' : runs ? '+' + runs : 'MISSED 😅', _p.set(bx + 1, 3, bz), runs >= 4 ? '#ffe066' : '#ffffff', runs >= 4 ? 40 : 26, 1); };
  const next = () => { R.ball++; R.st = 'runup'; R.t = 0; R.bounced = 0; };
  startMini({ cricket: true, label: 'HIT!', cam(P2, Lk) { P2.set(bx - 5, 2.8, bz + 3.2); Lk.set(bx + 7, 1.0, bz - 0.6); },
    tap() { if (swingT > 0 || R.st === 'end') return; swingT = 0.6; me.a.play('swing'); sfx('pop'); if (R.st === 'ball') { const e = Math.abs(R.t - 1.0), runs = e < 0.1 ? 6 : e < 0.18 ? 4 : e < 0.28 ? 2 : e < 0.4 ? 1 : 0; if (runs) { R.st = 'hit'; R.t = 0; sfx('wood'); vib(30); const a = rnd(-0.9, 0.9), sp = 9 + runs * 3; R.v = new THREE.Vector3(Math.cos(a) * sp, runs === 6 ? 13 : runs === 4 ? 4 : 6, Math.sin(a) * sp); shot(runs); } } },
    update(dt) { R.t += dt; swingT = Math.max(0, swingT - dt); if (swingT <= 0 && me.a.clip === 'swing' && me.a.done()) me.a.play('idle'); me.a.update(dt);
      const rel = [c.bowl[0] - 2.4, 1.9, c.bowl[1]], arr = [bx + 0.3, 0.8, bz];
      if (bow) { bow.x = R.st === 'runup' ? c.bowl[0] + 1.5 - Math.min(1, R.t / 0.9) * 1.8 : c.bowl[0]; bow.ry = -PI / 2; bow.a.play(R.st === 'runup' ? 'jog' : R.st === 'ball' && R.t < 0.5 ? 'throw' : 'idle'); }
      if (R.st === 'wait' && R.t > 1.2) next(); else if (R.st === 'runup' && R.t > 0.9) { R.st = 'ball'; R.t = 0; ballM.visible = true; $('bigB').classList.add('hot'); }
      else if (R.st === 'ball') { const k = R.t / 1.0, b = 0.62; ballM.position.set(rel[0] + (arr[0] - rel[0]) * k, k < b ? rel[1] + (0.07 - rel[1]) * (k / b) ** 1.4 : 0.07 + (arr[1] - 0.07) * Math.sin((k - b) / (1 - b) * PI / 2), rel[2]); if (k > b && !R.bounced) { R.bounced = 1; sfx('pop'); } if (k > 1.35) { R.st = 'after'; R.t = 0; sfx('wood'); shot(0); ballM.visible = false; $('bigB').classList.remove('hot'); } }
      else if (R.st === 'hit') { $('bigB').classList.remove('hot'); R.v.y -= 20 * dt; ballM.position.addScaledVector(R.v, dt); if (ballM.position.y < 0.12) { ballM.position.y = 0.12; R.v.y = Math.abs(R.v.y) * 0.4; R.v.x *= 0.7; R.v.z *= 0.7; } if (R.t > 1.6) { R.st = 'after'; R.t = 0; ballM.visible = false; } }
      else if (R.st === 'after' && R.t > 0.9) { if (R.ball >= 6) { R.st = 'end'; after(L.cricket(S, R.runs)); banner(`🏏 ${R.runs} runs!`, R.runs >= 18 ? 'What a knock! The kids love you!' : R.runs >= 8 ? 'Well played!' : 'Practice makes perfect!', 2.2); sfx(R.runs >= 8 ? 'fanfare' : 'pop'); if (R.runs) rewardFly({ coins: R.runs * 3 }, bx, bz); setTimeout(endMini, 1400); } else next(); }
      if (R.st !== 'end') gameMsg(`🏏 Runs: <b>${R.runs}</b> · Ball ${Math.max(1, Math.min(6, R.ball))}/6 &nbsp;${R.scored.map(x => x >= 4 ? '<b>' + x + '</b>' : x).join(' ')}`); },
    cleanup() { ballM.visible = false; if (bat0) { bat0.x = bat0.home[0]; bat0.z = bat0.home[1]; hold(bat0, 'bat'); } me.x = bx; me.z = bz + 2; } });
  gameMsg('🏏 Tap <b>HIT!</b> when the ball reaches you'); music('parade');
}
// ---------------- panels ----------------
function openMarket(kirana, mandi, only) {
  const cartNear = VEH.some(v => (v.kind === 'cart' || (v.kind === 'tractor' && v.impl === 'trolley')) && Math.hypot(v.x - me.x, v.z - me.z) < 14), bonus = only ? 1.15 : mandi ? (cartNear ? 1.25 : 1.15) : 1;
  const sellable = Object.keys(ITEMS).filter(k => ITEMS[k].sell && L.count(S, k) > 0 && (!only || k === only || k === 'paneer')), buys = mandi || only ? [] : ['wood', 'stone', 'fodder', 'water'];
  const price = k => Math.round(L.sellPrice(S, k) * bonus), re = () => openMarket(kirana, mandi, only);
  const amt = (k, n, tag, dis) => `<button data-${tag}="${k}" data-n="${n}" ${dis ? 'disabled' : ''}>${n === 'all' ? 'ALL' : n}</button>`;
  openModal(`<h2>${only ? '🥛 Milk Collection Centre' : mandi ? '⚖️ Krishi Mandi' : kirana ? '🛒 Kirana Shop' : "🛒 Mohan's Stall"}</h2><p>🪙 <b>${S.coins}</b>${bonus > 1 ? ` · <b>+${Math.round((bonus - 1) * 100)}%</b> better price${mandi && !cartNear ? ' (bring the 🐂 cart or 🛒 trolley here for +25%)' : ''}` : ''}${L.has(S, 'kirana') ? ' · Kirana bonus +10%' : ''}</p>
    <h3>SELL</h3><div class="list">${sellable.length ? sellable.map(k => `<div class="card"><div class="ico">${ITEMS[k].ico}</div><div class="txt"><b>${ITEMS[k].name} × ${L.count(S, k)}</b><span class="cost">🪙${price(k)} each</span></div><div class="amount">${amt(k, 1, 's')}${amt(k, 'all', 's')}</div></div>`).join('') : (only ? '<p class="tip">No milk yet. Feed your cows at the dairy shed and milk them!</p>' : '<p class="tip">Nothing to sell yet. Harvest crops, catch fish, shake mangoes!</p>')}</div>
    ${buys.length ? '<h3>BUY</h3>' : ''}<div class="list">${buys.map(k => `<div class="card"><div class="ico">${ITEMS[k].ico}</div><div class="txt"><b>${ITEMS[k].name}</b><span class="cost">🪙${ITEMS[k].buy} each · you have ${L.count(S, k)}</span></div><div class="amount">${amt(k, 1, 'b', S.coins < ITEMS[k].buy)}${amt(k, 5, 'b', S.coins < ITEMS[k].buy * 5)}</div></div>`).join('')}</div>
    ${adReady() ? '<div class="row"><button class="btn blue small" id="adB">📺 WATCH AN AD: +60 🪙</button></div>' : ''}<div class="row"><button class="btn" id="cB">DONE</button></div>`);
  document.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { const k = b.dataset.s, n = b.dataset.n === 'all' ? L.count(S, k) : 1, r = after(L.sell(S, k, n, bonus)); if (r.ok) { sfx('coins'); if (mandi || only) after(L.event(S, 'mandi')); } re(); });
  document.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { const r = after(L.buy(S, b.dataset.b, +b.dataset.n)); if (r.ok) sfx('kaching'); re(); });
  if ($('adB')) $('adB').onclick = () => { sfx('pop'); rewardAd('coins', ok => { if (!ok) return; S.coins += 60; hudRes(); save(); sfx('coins'); re(); }); };
  $('cB').onclick = () => { sfx('pop'); closeModal(); const mo = npcs.find(v => v.id === 'mohan'); if (mo && !mandi && !only) say(mo, pick(['Phir aana! 😄', 'Dhanyavaad! 🙏', 'Best deal, na? 😉']), 2); };
}
function openPen(which) {
  const lv = L.level(S), list = Object.entries(ANIMALS).filter(([k]) => !which || (k === 'chicken') === (which === 'chicken')), P3 = which === 'chicken' ? LAY.poultry : LAY.dairy;
  openModal(`<h2>${which === 'chicken' ? '🐔 Buy Hens' : '🐄 Buy Cattle'} (${S.animals.length}/${PEN_SIZE})</h2><p>Animals eat 🌾 fodder (you have ${L.count(S, 'fodder')}) and give milk and eggs.</p><div class="list">${list.map(([k, A]) => { const lock = lv < A.level; return `<div class="card ${lock ? 'locked' : ''}"><div class="ico">${A.ico}</div><div class="txt"><b>${A.name}</b>${lock ? `🔒 Level ${A.level}` : `Gives ${A.qty} ${ITEMS[A.product].ico} every ${A.cooldown}s · eats ${A.food} 🌾`}</div><button class="btn small green" data-a="${k}" ${lock || S.coins < A.cost || S.animals.length >= PEN_SIZE ? 'disabled' : ''}>🪙${A.cost}</button></div>`; }).join('')}</div><div class="row"><button class="btn" id="cB">DONE</button></div>`);
  document.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { const r = after(L.buyAnimal(S, b.dataset.a, now())); if (r.ok) { sfx(b.dataset.a === 'chicken' ? 'squawk' : 'moo'); sfx('kaching', 0.2); syncAnimals(); closeModal(); confetti(P3.x, P3.z, 20); return; } openPen(which); });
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
  const done = new Set(S.done), Qc = L.quest(S), cur = Qc ? QUEST_CH.findIndex(c => c.ids.includes(Qc.id)) : QUEST_CH.length;
  const C2 = QUEST_CH[cur], qs = id => QUESTS.find(q => q.id === id);
  openModal(`<h2>📜 Missions</h2>${C2 ? `<h3>${C2.ico} CHAPTER ${cur + 1}: ${C2.title.toUpperCase()}</h3>${C2.ids.map(id => { const q = qs(id), on = Qc && id === Qc.id; return `<div class="qrow ${done.has(id) ? 'done' : on ? 'cur' : ''}">${done.has(id) ? '✅' : on ? '👉' : '⬜'} <b>${q.title}</b>${on ? `<br>${q.text}<br>Reward: ${rewardText(q.reward)} (${progressText()})` : ''}</div>`; }).join('')}` : '<p>🏆 Every chapter is done!</p>'}
    <h3>ALL CHAPTERS</h3>${QUEST_CH.map((c, i) => `<div class="chap ${i === cur ? 'live' : ''}">${i < cur ? '✅' : i === cur ? '👉' : '🔒'} <b>${i + 1}. ${c.title}</b> · ${c.ids.length} missions</div>`).join('')}
    <div class="row"><button class="btn green" id="gB">▶ DO THE NEXT STEP</button></div><div class="row"><button class="btn small" id="cB">CLOSE</button></div>`);
  $('gB').onclick = () => { sfx('pop'); closeModal(); const st = guideStep(); if (st.go) st.go(); };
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
  document.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { keep(); S.avatar.fem = +b.dataset.h; if (me) makePlayer(); sfx('pop'); save(); openProfile(back); });
  document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { keep(); S.avatar.tint = +b.dataset.t; if (me) makePlayer(); sfx('pop'); save(); openProfile(back); });
  $('cB').onclick = () => { keep(); save(); if (me) syncWorld(); sfx('pop'); closeModal(); refreshHome(); if (back) back(); };
}
function settings() { settingsPanel(PF, 'Apna Gaon', 'Game, village and machines: BajrangVerse Studios · Village people, animals and plants: Quaternius (CC0) · Textures and trees: Poly Haven (CC0)<br>Music: original dhol, tumbi and algoza tracks by BajrangVerse Studios. Win jingle: BajrangVerse Studios', k => { if (k === 'music') { curMusic = ''; if (PF.set.music) music(G.state === 'home' ? 'title' : musicBase); else Music.stop(); } if (k === 'hi') { setQuality(PF.set.hi ? 2 : 0); shadowSize(); } }); }

// ---------------- building mode ----------------
let build = null;
const GHOST_OK = new THREE.MeshBasicMaterial({ color: 0x6aff6a, transparent: true, opacity: 0.45, depthWrite: false }), GHOST_BAD = new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.45, depthWrite: false });
function openBuild(tab) {
  if (G.state !== 'play' || G.mini) return; const lv = L.level(S); tab = tab || BUILD_CATS[0];
  openModal(`<h2>🔨 Build</h2><p>🪙 ${S.coins} · 🪵 ${L.count(S, 'wood')} · 🪨 ${L.count(S, 'stone')}</p><div class="tabs">${BUILD_CATS.map(c => `<button class="${c === tab ? 'on' : ''}" data-tab="${c}">${c}</button>`).join('')}</div>
    <div class="list">${Object.entries(BUILDINGS).filter(([, B]) => B.cat === tab).map(([id, B]) => { const lock = lv < B.level, can = L.canPay(S, B.cost); return `<div class="card ${lock ? 'locked' : ''}"><div class="ico">${B.ico}</div><div class="txt"><b>${B.name}</b>${B.fn}<br><span class="cost">${lock ? '🔒 Level ' + B.level : costTxt(B.cost)}</span></div><button class="btn small green" data-bd="${id}" ${lock || !can ? 'disabled' : ''}>BUILD</button></div>`; }).join('')}</div><p class="tip">Houses, shops and big buildings go on the empty plots (KHAALI PLOT boards). Need more? 🪓 chop wood · ⛏️ break stone · 🛒 buy at the market.</p><div class="row"><button class="btn small" id="cB">CLOSE</button></div>`);
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { sfx('pop'); openBuild(b.dataset.tab); });
  document.querySelectorAll('[data-bd]').forEach(b => b.onclick = () => { sfx('pop'); closeModal(); const id = b.dataset.bd, B = BUILDINGS[id]; if (!B.plot) { startPlace(id); return; } const P = freePlots().filter(q => q.kind === B.plot).sort((a, c) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(c.x - me.x, c.z - me.z))[0]; if (!P) { say(me, 'No empty plot left for this 😕', 2); return; } buildOnPlot(P, id); banner(`🔨 ${B.name}`, `Built on plot ${P.id.toUpperCase()}. Follow the arrow to see it!`, 2.4); });
  $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
function freeSpotFor(id, cx, cz) { for (let r = 0; r < 70; r += 2) for (let a = 0; a < 16; a++) { const [sx, sz] = L.snap(id, cx + Math.cos(a / 16 * PI * 2) * r, cz + Math.sin(a / 16 * PI * 2) * r, 0); if (L.canPlace(S, id, sx, sz, 0, BLOCKED).ok) return [sx, sz]; } return [cx, cz]; }
function startPlace(id) {
  closeBubble(); const m = buildModel(id); m.traverse(q => { if (q.isMesh) { q.material = GHOST_OK; q.renderOrder = 4; q.castShadow = false; } }); scene.add(m);
  const foot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), GHOST_OK.clone()); foot.material.opacity = 0.35; foot.rotation.x = -PI / 2; foot.position.y = 0.1; scene.add(foot);
  const [fx, fz] = freeSpotFor(id, me.x + Math.sin(me.ry) * 8, me.z + Math.cos(me.ry) * 8); build = { id, rot: 0, fx, fz, ghost: m, foot, ok: false };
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
    let done = false; for (let r = 0; r < 90 && !done; r += 2) for (let a = 0; a < 24 && !done; a++) for (const rot of [b.rot, (b.rot + 1) % 4]) { if (done) break; const [x, z] = L.snap(b.id, -20 + Math.cos(a / 24 * PI * 2) * r, 10 + Math.sin(a / 24 * PI * 2) * r * 0.8, rot); if (L.canPlace(others, b.id, x, z, rot, BLOCKED).ok) { out.push({ ...b, x, z, rot }); done = true; } }
    if (!done) out.push(b);
  }
  S.buildings = out;
}

// ---------------- building on plots, and the designer (paint and decorate your buildings) ----------------
const freePlots = () => PLOTS.filter(P => !TAKEN.has(P.id) && !S.buildings.some(b => Math.abs(b.x - P.x) < 0.6 && Math.abs(b.z - P.z) < 0.6));
const plotOf = b => PLOTS.find(P => Math.abs(b.x - P.x) < 0.6 && Math.abs(b.z - P.z) < 0.6);
function syncPlotSigns() { for (const P of PLOTS) if (P.sign) P.sign.visible = !S.buildings.some(b => Math.abs(b.x - P.x) < 0.6 && Math.abs(b.z - P.z) < 0.6); }
const PLOT_NAME = { home: 'House plot', shop: 'Shop plot (bazaar)', big: 'Big plot' };
function openPlot(P) {
  const lv = L.level(S), list = Object.entries(BUILDINGS).filter(([, B]) => B.plot === P.kind);
  openModal(`<h2>🔨 ${PLOT_NAME[P.kind]} ${P.id.toUpperCase()}</h2><p>🪙 ${S.coins} · 🪵 ${L.count(S, 'wood')} · 🪨 ${L.count(S, 'stone')}</p><div class="list">${list.map(([id, B]) => { const lock = lv < B.level, can = L.canPay(S, B.cost); return `<div class="card ${lock ? 'locked' : ''}"><div class="ico">${B.ico}</div><div class="txt"><b>${B.name}</b>${B.fn}<br><span class="cost">${lock ? '🔒 Level ' + B.level : costTxt(B.cost)}</span></div><button class="btn small green" data-bd="${id}" ${lock || !can ? 'disabled' : ''}>BUILD</button></div>`; }).join('')}</div><p class="tip">After building, press 🎨 DESIGN to choose colours, windows, roof and more.</p><div class="row"><button class="btn small" id="cB">CLOSE</button></div>`);
  document.querySelectorAll('[data-bd]').forEach(b => b.onclick = () => { sfx('pop'); closeModal(); buildOnPlot(P, b.dataset.bd); });
  $('cB').onclick = () => { sfx('pop'); closeModal(); };
}
function buildOnPlot(P, id) {
  const r = L.build(S, id, P.x, P.z, P.rot, BLOCKED); if (!r.ok) { after(r); return; }
  r.building.style = randomStyle(id, Math.random); syncWorld(); syncPlotSigns(); after(r, `${BUILDINGS[id].name} built!`, _p.set(P.x, 5, P.z)); sfx('brick'); vib(50); drawMapBase();
  const m = D.buildings.get(r.building.uid); if (m) { m.scale.set(1, 0.02, 1); const sc = lambertize(M.scaffold(P.w - 2, P.d - 2, 7)); sc.position.set(P.x, 0, P.z); scene.add(sc); G.grow.push({ m, t: 0, sc, dur: 3.5, x: P.x, z: P.z }); }
  for (const v of npcs) if (Math.hypot(v.x - P.x, v.z - P.z) < 40) { v.react = 3; setTimeout(() => say(v, pick(['Wah! Naya ghar! 🏠', 'Kya baat hai! 👏', 'Gaon sundar ho raha hai! ✨']), 2.4), rnd(200, 1500)); }
  setTimeout(() => { if (G.state === 'play' && !modalOpen()) openDesigner(r.building.uid); }, 4200);
}
// the designer: a sheet at the bottom; the building turns slowly above it with every change
const PRICES = { wall: 15, trim: 10, pattern: 40, win: 30, winCol: 10, door: 25, doorCol: 10, roof: 50 };
function designCost(a, b) { let c = 0; for (const k in PRICES) if (a[k] !== b[k]) c += PRICES[k]; for (const [e, , p] of OPTS.extras) if (b.extras.includes(e) && !a.extras.includes(e)) c += p; return c; }
function openDesigner(uid) {
  const b = uid ? S.buildings.find(q => q.uid === uid) : null; if (uid && !b) return; if (!uid && !S.house) { say(me, 'Repair the house first! 🔨', 2); return; }
  const kind = b ? b.id : 'home', orig = cleanStyle(b ? b.style : S.homeStyle || HOME_STYLE, kind), draft = JSON.parse(JSON.stringify(orig)); closeBubble(); cancelJobs();
  G.design = { uid, b, kind, orig, draft, tab: 'walls', x: b ? b.x : LAY.house.x, z: b ? b.z : LAY.house.z }; camS.yaw = (b ? -b.rot * PI / 2 : PI) ; $('hud').classList.add('designing'); drawDesigner(); previewDesign();
}
function previewDesign() { const g = G.design; if (!g) return; const old = g.uid ? D.buildings.get(g.uid) : D.house; if (!old) return; const m = makeBuilding(g.kind, g.draft); m.position.copy(old.position); m.rotation.copy(old.rotation); m.userData = { ...old.userData, styleKey: 'draft', r: 'draft' }; dyn.remove(old); dyn.add(m); if (g.uid) D.buildings.set(g.uid, m); else D.house = m; }
function closeDesigner(saveIt) {
  const g = G.design; if (!g) return;
  if (saveIt) { const cost = designCost(g.orig, g.draft); const r = after(L.restyle(S, g.uid, g.draft, cost)); if (r.ok) { sfx('kaching'); confetti(g.x, g.z, 40); popText(cost ? `Beautiful! −🪙${cost}` : 'Saved!', _p.set(g.x, 6, g.z), '#ffe066', 26, 1.4); } else return; }
  G.design = null; $('sheet').classList.remove('show'); $('hud').classList.remove('designing'); syncWorld();
}
function drawDesigner() {
  const g = G.design, d = g.draft, T = g.tab, sw = (k, list) => `<div class="sw">${list.map(c => `<button class="swatch ${d[k] === c ? 'on' : ''}" data-k="${k}" data-v="${c}" style="background:${c}"></button>`).join('')}</div>`;
  const opt = (k, list) => `<div class="opts">${list.map(([v, n]) => `<button class="${d[k] === v ? 'on' : ''}" data-k="${k}" data-v="${v}">${n}<small>🪙${PRICES[k]}</small></button>`).join('')}</div>`;
  const tabs = [['walls', '🎨 Walls'], ['win', '🪟 Windows'], ['door', '🚪 Door'], ['roof', '🏠 Roof'], ['extras', '✨ Extras']];
  const body = T === 'walls' ? `<h4>Wall colour</h4>${sw('wall', WALLS)}<h4>Pattern</h4>${opt('pattern', OPTS.pattern)}<h4>Borders and trim</h4>${sw('trim', TRIMS)}`
    : T === 'win' ? `<h4>Window style</h4>${opt('win', OPTS.win)}<h4>Window colour</h4>${sw('winCol', TRIMS)}`
    : T === 'door' ? `<h4>Door</h4>${opt('door', OPTS.door)}<h4>Door colour</h4>${sw('doorCol', TRIMS)}`
    : T === 'roof' ? `<h4>Roof</h4>${opt('roof', OPTS.roof)}`
    : `<div class="opts">${OPTS.extras.map(([e, n, p]) => `<button class="${d.extras.includes(e) ? 'on' : ''}" data-x="${e}">${n}<small>${d.extras.includes(e) ? '✔ ON' : '🪙' + p}</small></button>`).join('')}</div>`;
  const cost = designCost(g.orig, d), name = g.b ? BUILDINGS[g.b.id].name : 'My Home';
  $('sheet').innerHTML = `<div class="hd"><b>🎨 Design: ${name}</b><span>🪙 ${S.coins}</span></div><div class="tabs">${tabs.map(([k, n]) => `<button class="${k === T ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div><div class="bd">${body}</div><div class="ft"><button class="btn small" id="dNo">CANCEL</button><button class="btn green" id="dOk" ${cost > S.coins ? 'disabled' : ''}>SAVE · 🪙${cost}</button></div>`;
  $('sheet').classList.add('show');
  $('sheet').querySelectorAll('[data-tab]').forEach(e => e.onclick = () => { sfx('pop'); g.tab = e.dataset.tab; drawDesigner(); });
  $('sheet').querySelectorAll('[data-k]').forEach(e => e.onclick = () => { sfx('pop'); d[e.dataset.k] = e.dataset.v; drawDesigner(); previewDesign(); });
  $('sheet').querySelectorAll('[data-x]').forEach(e => e.onclick = () => { sfx('pop'); const x = e.dataset.x; d.extras = d.extras.includes(x) ? d.extras.filter(q => q !== x) : [...d.extras, x]; drawDesigner(); previewDesign(); });
  $('dNo').onclick = () => { sfx('pop'); closeDesigner(false); }; $('dOk').onclick = () => closeDesigner(true);
}
{ const sh = document.createElement('div'); sh.id = 'sheet'; $('hud').appendChild(sh); }
// shops earn coins: a coin bubble shows above them when there is something to collect
function collectShop(b) { const r = after(L.collectShop(S, b.uid, now())); if (r && r.ok) { sfx('coins'); rewardFly({ coins: r.got }, b.x, b.z); popText(`+${r.got} 🪙`, _p.set(b.x, 5, b.z), '#ffe066', 26, 1.2); } }

// ---------------- village fun: the Bullet bike, gobar and uple, bhangra at the chowk, the bullock cart race, tractor tochan ----------------
const FUN = { tochan: { x: -108, z: -22 }, race: { x: -116, z: 69 }, uple: { x: 110, z: 38 } };
BLOCKED.push(around(FUN.tochan.x, FUN.tochan.z, 18, 12, 'The dangal ground'), around(FUN.uple.x, FUN.uple.z, 8, 3, 'The uple wall'));
function buildFun() {
  // the uple wall: a low mud wall where cow-dung cakes dry in the sun
  { const u = FUN.uple, wl = new THREE.Mesh(new THREE.BoxGeometry(6, 1.6, 0.4), texMat('mud', 0xc8a070)); wl.position.set(u.x, 0.8, u.z); wl.castShadow = wl.receiveShadow = true; world.add(wl); colliders.push(around(u.x, u.z, 6, 0.5));
    G.upleWall = []; for (let i = 0; i < 18; i++) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 12), texMat('mud', 0x6a4a2a)); d.rotation.x = PI / 2; d.position.set(u.x - 2.6 + (i % 9) * 0.65, 0.45 + Math.floor(i / 9) * 0.6, u.z + 0.23); d.visible = i < 4; scene.add(d); G.upleWall.push(d); } }
  // the dangal ground for the tochan: a ring of rope and a white line
  { const t = FUN.tochan, ln = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 10), new THREE.MeshBasicMaterial({ color: 0xffffff })); ln.rotation.x = -PI / 2; ln.position.set(t.x, 0.05, t.z); world.add(ln); const dirt = roadMesh({ pts: [[t.x - 9, t.z], [t.x + 9, t.z]], w: 10 }, 0.035); world.add(dirt); }
  // the race start: a banner over the main road
  { const r = FUN.race, b = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.2), signMat('BAIL GAADI RACE', 'बैल गाड़ी दौड़', '#d8402a')); b.position.set(r.x + 4, 4.2, 74); b.rotation.y = PI / 2; world.add(b); for (const sz of [-1, 1]) { const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 4.6, 8), texMat('wood', 0x8a6040)); p2.position.set(r.x + 4, 2.3, 74 + sz * 5); world.add(p2); } }
}
function setupFunTargets() {
  T0({ k: 'mela', x: LAY.chaupal.x + 4, z: LAY.chaupal.z + 4, h: 2, r: 4, title: () => '💃 Dhol at the Chowk', acts: () => [{ ico: '💃', label: 'BHANGRA', hint: 'bhangra', fn: startBhangra }] });
  T0({ k: 'uple', x: FUN.uple.x, z: FUN.uple.z + 1, h: 2, r: 3.4, title: () => `🟤 Uple Wall (💩 ${L.count(S, 'gobar')} gobar)`, acts: () => [{ ico: '🟤', label: 'UPLE', hint: 'uple', dis: L.count(S, 'gobar') < 1, fn: () => doJob({ at: [FUN.uple.x, FUN.uple.z + 1.6], look: [FUN.uple.x, FUN.uple.z], dur: 0.1, done: startUple }) }] });
  T0({ k: 'race', x: FUN.race.x, z: FUN.race.z, h: 2, r: 3, title: () => '🐂 Bail Gaadi Race', acts: () => [{ ico: '🐂', label: 'RACE', hint: 'race', fn: startRace }] });
  T0({ k: 'tochan', x: FUN.tochan.x, z: FUN.tochan.z + 6, h: 2, r: 4, title: () => '🚜 Tractor Tochan', acts: () => [{ ico: '🚜', label: 'TOCHAN', hint: 'tochan', fn: startTochan }] });
}
// ---- gobar: your cattle leave piles in the dairy shed; collect them ----
const gobarPiles = [];
function updateGobar(dt) {
  const cattle = S.animals.filter(a => a.kind !== 'chicken').length; if (!cattle) return;
  G.gobarT = (G.gobarT || 20) - dt * cattle; if (G.gobarT > 0 || gobarPiles.length >= 8) return; G.gobarT = 40;
  const d = LAY.dairy, m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 6, 0, PI * 2, 0, PI / 2), texMat('mud', 0x5a3a1a)); m.scale.y = 0.5; m.position.set(d.x + rnd(-d.w / 2 + 2, d.w / 2 - 2), 0.02, d.z + rnd(-1, d.d / 2 - 1.5)); scene.add(m); gobarPiles.push(m);
}
function collectGobar() {
  const n = gobarPiles.length; if (!n) { say(me, 'No gobar yet. The cows are busy eating! 🐄', 2); return; } const d = LAY.dairy;
  doJob({ at: [d.x, d.z + d.d / 2 - 2.5], look: [d.x, d.z], clip: 'pickup', tool: 'basket', dur: Math.min(4, 1.4 + n * 0.3), per: 0.7, ico: '💩', hit: () => { const m = gobarPiles.pop(); if (m) { scene.remove(m); sfx('plop'); } }, done: () => { for (const m of gobarPiles.splice(0)) scene.remove(m); const r = after(L.found(S, 'gobar', { gobar: n }, n)); if (r.ok) { rewardFly({ gobar: n }, d.x, d.z); popText(`+${n} 💩 gobar`, _p.set(me.x, 2.6, me.z), '#d8b070', 24, 1.2); say(me, pick(['Chhee! But useful 😂', 'Khaad bhi, uple bhi! 💪', 'Gobar is gold! 🟤']), 2); } } });
}
// ---- uple: slap the gobar on the wall when the ring is just right ----
function startUple() {
  const u = FUN.uple; let n = 0, made = 0, ring = 0, dir = 1, wait = 0, spot = G.upleWall.findIndex(d => !d.visible); if (spot < 0) { G.upleWall.forEach((d, i) => d.visible = i < 2); spot = 2; }
  me.x = u.x; me.z = u.z + 1.4; me.ry = PI; me.stop(); hold(me, null);
  const total = Math.min(5, L.count(S, 'gobar'));
  startMini({ label: 'THAP!', cam(P2, Lk) { P2.set(u.x + 2.2, 2.4, u.z + 4.6); Lk.set(u.x - 0.5, 0.9, u.z); },
    tap() { if (wait > 0 || n >= total) return; n++; wait = 0.7; me.a.play('throw'); const e = Math.abs(ring - 0.72), q = e < 0.08 ? 'perfect' : e < 0.18 ? 'good' : 'miss';
      if (q === 'miss') { sfx('plop'); popText(pick(['SPLAT! 😂', 'Arre! Gobar on your kurta! 🤣', 'Oops! 💩']), _p.set(u.x, 2, u.z + 1), '#d8a070', 26, 1); E.shake = 0.15; puff(_p.set(me.x, 1.4, me.z), 14, 0x5a3a1a, { size: 0.3, speed: 3, life: 0.7, grav: 8 }); L.found(S, 'gobarSplat', {}, 0); S.inv.gobar = Math.max(0, L.count(S, 'gobar') - 1); }
      else { sfx('thud'); vib(25); const r = after(L.found(S, 'uple', { uple: 1 }, q === 'perfect' ? 4 : 2)); S.inv.gobar = Math.max(0, L.count(S, 'gobar') - 1); made++; const d = G.upleWall[(spot++) % G.upleWall.length]; d.visible = true; popText(q === 'perfect' ? 'PERFECT UPLA! 🟤✨' : 'Thap! 🟤', _p.set(d.position.x, d.position.y + 0.8, d.position.z), '#ffe066', q === 'perfect' ? 28 : 22, 0.9); puff(_p.copy(d.position), 8, 0x6a4a2a, { size: 0.15, speed: 2, life: 0.5, grav: 6 }); if (r && r.ok) hudRes(); }
      if (n >= total) setTimeout(() => { banner(`🟤 ${made} uple made!`, made ? 'They dry in the sun. Sell them at the mandi!' : 'Practice! Tap when the ring is green.', 2.2); endMini(); }, 900); },
    update(dt) { wait = Math.max(0, wait - dt); ring += dir * dt * 0.9; if (ring > 1) { ring = 1; dir = -1; } if (ring < 0) { ring = 0; dir = 1; } me.a.update(dt); if (wait <= 0 && me.a.clip === 'throw') me.a.play('idle');
      gameMsg(`🟤 Uple: <b>${made}</b> · gobar left: ${Math.max(0, total - n)}<div class="meter"><i style="left:${ring * 100}%"></i><b style="left:64%;width:16%"></b></div>`); },
    cleanup() { me.z = u.z + 2.2; } });
  gameMsg('Tap <b>THAP!</b> when the marker is in the green'); music('chill');
}
// ---- bhangra: tap DHOL on the beat; the whole chowk dances with you ----
function startBhangra() {
  const c = LAY.chaupal, bpm = 132, beat = 60 / bpm, notes = []; let t = -2.2, score = 0, combo = 0, best = 0, hits = 0;
  for (let i = 0; i < 40; i++) notes.push({ t: i * beat * (i % 8 === 7 ? 1.5 : 1) + Math.floor(i / 8) * beat * 0.5, done: 0 }); for (let i = 1; i < notes.length; i++) notes[i].t = notes[i - 1].t + beat * ((i % 4 === 3) ? 0.5 : 1);
  me.x = c.x + 2; me.z = c.z + 6; me.ry = 0; me.stop(); hold(me, null);
  const dancers = [...npcs, ...extras.filter(v => !v.kid)].filter(v => Math.hypot(v.x - c.x, v.z - c.z) < 60).slice(0, 6);
  dancers.forEach((v, i) => { v.stop(); v.x = me.x + Math.cos(i / dancers.length * PI * 2) * 3.4; v.z = me.z + Math.sin(i / dancers.length * PI * 2) * 3.4; v.dancing = 1; });
  startMini({ label: 'DHOL!', cam(P2, Lk) { P2.set(me.x + Math.sin(G.t * 0.3) * 7, 3.6, me.z + 7.5); Lk.set(me.x, 1.3, me.z); },
    tap() { const n = notes.find(q => !q.done && Math.abs(q.t - t) < 0.22); sfx('thud'); if (!n) { combo = 0; return; } n.done = 1; const e = Math.abs(n.t - t), q = e < 0.08 ? 'PERFECT' : 'GOOD'; hits++; combo++; best = Math.max(best, combo); score += (q === 'PERFECT' ? 100 : 50) * (1 + Math.floor(combo / 8) * 0.5);
      popText(combo > 4 && combo % 5 === 0 ? pick(['BALLE BALLE! 🔥', 'HOYE! 💃', 'CHAK DE! 🥁']) : q, _p.set(me.x, 2.6, me.z), q === 'PERFECT' ? '#ffe066' : '#ffffff', q === 'PERFECT' ? 26 : 20, 0.6); if (q === 'PERFECT') puff(_p.set(me.x, 2, me.z), 6, 0xffd23f, { size: 0.2, speed: 3, life: 0.5, grav: 3 }); },
    update(dt) { t += dt; for (const n of notes) if (!n.done && t - n.t > 0.22) { n.done = 2; combo = 0; }
      me.ry += dt * 1.2; me.a.play('dance'); me.a.update(dt); me.a.obj.position.set(me.x, 0, me.z); me.a.obj.rotation.y = me.ry; for (const v of dancers) { v.a.play('dance'); v.ry += dt * 0.8; v.a.obj.rotation.y = v.ry; v.a.update(dt); }
      const shown = notes.filter(n => !n.done && n.t - t < 1.3 && n.t - t > -0.2).map(n => `<span class="nt" style="left:${18 + (n.t - t) / 1.3 * 78}%">🥁</span>`).join('');
      gameMsg(`💃 Score <b>${Math.round(score)}</b> · combo x${combo}<div class="lane"><span class="hitring"></span>${shown}</div>`);
      if (notes.every(n => n.done) && t > notes[notes.length - 1].t + 0.6) { const k = hits / notes.length, coins = Math.round(score / 40); notes.length = 0; const r = after(k >= 0.5 ? L.found(S, 'bhangra', { coins }, 20) : L.found(S, 'bhangraTry', { coins: Math.round(coins / 2) }, 5)); if (r && r.ok) rewardFly({ coins: k >= 0.5 ? coins : Math.round(coins / 2) }, me.x, me.z); banner(k >= 0.8 ? '🔥 BALLE BALLE!' : k >= 0.5 ? '💃 Great bhangra!' : '😅 Again!', `${hits}/40 on the beat · best combo ${best}`, 2.4); sfx(k >= 0.5 ? 'crowd' : 'pop'); if (k >= 0.5) confetti(me.x, me.z, 50); setTimeout(endMini, 1200); } },
    cleanup() { for (const v of dancers) { v.dancing = 0; v.a.play('idle'); } } });
  music('mela'); sfx('crowd'); gameMsg('Tap <b>DHOL!</b> when a 🥁 reaches the ring');
}
// ---- the bullock cart race on the main road: tap in the green to make your bulls run ----
function startRace() {
  if (aiTractor) aiTractor.obj.visible = false; const z0 = 74, lanes = [z0 - 3, z0, z0 + 3], x0 = FUN.race.x + 6, x1 = x0 + 150;
  const carts = lanes.map((z, i) => { const c = V.bullockCart(() => A.animal('bull', [0xf4f0e8, 0x8a5a3a, 0x3a3a3a][i])); Object.assign(c, { x: x0, z, ry: PI / 2, speed: 0, steer: 0, me: i === 1, pow: 2.4 + i * 0.15, name: ['Sukha', 'You', 'Bittu'][i] }); c.obj.position.set(c.x, 0, z); c.obj.rotation.y = PI / 2; scene.add(c.obj); return c; });
  const mine = carts[1]; me.stop(); hold(me, null); let t = -3, bar = 0, dir = 1, boost = 0, done = false, place = 0;
  startMini({ label: 'CHABUK!', cam(P2, Lk) { const f = mine; P2.set(f.x - 11, 7.5, f.z + 10); Lk.set(f.x + 8, 0.8, f.z - 1); },
    tap() { if (t < 0 || done) return; const good = bar > 0.62 && bar < 0.86; if (good) { boost = 1.6; sfx('whoosh'); popText(pick(['CHAL BHOLA! 🐂', 'TEZ! 💨', 'SHABASH! 🔥']), _p.set(mine.x, 3, mine.z), '#ffe066', 22, 0.6); } else { mine.speed *= 0.75; sfx('bonk'); popText('Bulls are angry! 😤', _p.set(mine.x, 3, mine.z), '#ffffff', 18, 0.6); } },
    update(dt) { t += dt; bar += dir * dt * 1.3; if (bar > 1) { bar = 1; dir = -1; } if (bar < 0) { bar = 0; dir = 1; } boost = Math.max(0, boost - dt);
      if (t < 0) { gameMsg(`🐂 Get ready… <b>${Math.ceil(-t)}</b>`); if (Math.abs(t + 0.02) < dt) sfx('go'); }
      for (const c of carts) { const want = t < 0 ? 0 : c.me ? 2.2 + (boost > 0 ? 3.6 : 0) : c.pow + Math.sin(t * 0.7 + c.z) * 0.6 + (Math.random() < 0.01 ? 2 : 0); c.speed += (want - c.speed) * Math.min(1, dt * 1.8); if (!done) c.x += c.speed * dt; for (const w of c.wheels) w.w.rotation.x += c.speed * dt / w.r; for (const b of c.bulls) { b.play(c.speed > 3.4 ? 'run' : c.speed > 0.2 ? 'walk' : 'idle'); b.update(dt * Math.max(0.7, c.speed / 2.4)); } c.obj.position.set(c.x, 0, c.z); if (Math.random() < dt * c.speed * 0.6) puff(_p.set(c.x - 2.5, 0.3, c.z), 1, 0xc8b090, { size: 0.9, speed: 0.8, life: 0.9, grav: -0.3 }); }
      mine.seat.getWorldPosition(_p); me.x = _p.x; me.z = _p.z; me.y = _p.y - 0.55; me.ry = PI / 2; me.a.obj.position.set(_p.x, me.y, _p.z); me.a.obj.rotation.y = PI / 2; me.a.play('drive'); me.a.update(dt);
      const order = [...carts].sort((a, b) => b.x - a.x); place = order.indexOf(mine) + 1;
      if (!done && t > 0) gameMsg(`🐂 ${['1st 🥇', '2nd 🥈', '3rd 🥉'][place - 1]} · ${Math.max(0, Math.round(x1 - mine.x))} m to the finish<div class="meter"><i style="left:${bar * 100}%"></i><b style="left:62%;width:24%"></b></div>`);
      const win = carts.find(c => c.x >= x1); if (win && !done) { done = true; const won = win === mine; const r = after(won ? L.found(S, 'cartrace', { coins: 150 }, 40) : L.found(S, 'cartraceTry', { coins: 20 }, 8)); if (r && r.ok) rewardFly({ coins: won ? 150 : 20 }, mine.x, mine.z); banner(won ? '🏆 YOU WON THE RACE!' : `${win.name} won! 😤`, won ? 'The whole village cheers! 🎉' : 'Tap only in the green. Try again!', 2.6); sfx(won ? 'fanfare' : 'sad'); if (won) confetti(mine.x, mine.z, 60); setTimeout(endMini, 2200); } },
    cleanup() { for (const c of carts) scene.remove(c.obj); if (aiTractor) aiTractor.obj.visible = true; me.y = 0; me.x = mine.x; me.z = 69; } });
  music('mela'); gameMsg('Tap <b>CHABUK!</b> when the marker is in the green');
}
// ---- tractor tochan: your tractor and Sukha's, chained back to back; tap GAS fast to pull him over the line ----
function startTochan() {
  const g = FUN.tochan, mineV = VEH.find(v => v.kind === 'tractor'); if (!mineV) return; const save = { x: mineV.x, z: mineV.z, ry: mineV.ry };
  const rival = V.tractor(0x2a5ad8); scene.add(rival.obj); const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), new THREE.MeshLambertMaterial({ color: 0x5a5a5a })); chain.rotation.z = PI / 2; scene.add(chain);
  let p = 0, t = -3, taps = 0, rate = 0, done = false;
  const place = () => { const off = p * 4; mineV.x = g.x + 3.2 + off; mineV.z = g.z; mineV.ry = PI / 2; rival.obj.position.set(g.x - 3.2 + off, 0, g.z); rival.obj.rotation.y = -PI / 2; mineV.obj.position.set(mineV.x, 0, mineV.z); mineV.obj.rotation.y = PI / 2; chain.position.set(g.x + off, 0.6, g.z); chain.scale.y = 3.0; };
  place(); me.stop(); hold(me, null);
  startMini({ label: 'GAS!', cam(P2, Lk) { P2.set(g.x + p * 4, 5, g.z + 11); Lk.set(g.x + p * 4, 1.2, g.z); },
    tap() { if (t < 0 || done) return; taps++; sfx('pop'); puff(_p.set(mineV.x - 0.4, 2.6, mineV.z), 2, 0x4a4a4a, { size: 0.6, speed: 0.8, life: 0.8, grav: -1 }); },
    update(dt) { t += dt; G.tapLog = (G.tapLog || []).filter(x => t - x < 1); for (let i = 0; i < taps; i++) G.tapLog.push(t); rate += (G.tapLog.length - rate) * Math.min(1, dt * 4); taps = 0;
      if (t < 0) gameMsg(`🚜 Sukha's blue tractor vs yours… <b>${Math.ceil(-t)}</b>`);
      else if (!done) { const rv = 4.4 + Math.sin(t * 1.3) * 1.2 + (t > 10 ? 0.8 : 0); p += (rate - rv) * dt * 0.09; p = clamp(p, -1, 1); for (const w of [...mineV.wheels, ...rival.wheels]) w.w.rotation.x += dt * 6; if (Math.random() < dt * 10) puff(_p.set(g.x + p * 4 + rnd(-4, 4), 0.3, g.z + rnd(-1, 1)), 1, 0xc8b090, { size: 1, speed: 1.4, life: 0.9, grav: -0.3 });
        gameMsg(`<div class="tug"><span>SUKHA</span><div class="bar"><i style="left:${50 + p * 50}%"></i></div><span>YOU</span></div>Tap <b>GAS!</b> as fast as you can!`);
        if (p >= 1 || p <= -1 || t > 30) { done = true; const won = p > 0; const r = after(won ? L.found(S, 'tochan', { coins: 200 }, 50) : L.found(S, 'tochanTry', { coins: 20 }, 8)); if (r && r.ok) rewardFly({ coins: won ? 200 : 20 }, g.x, g.z); banner(won ? '🏆 TOCHAN CHAMPION!' : '😤 Sukha won this time!', won ? 'Your tractor is the strongest in the village!' : 'Tap faster! Try again.', 2.6); sfx(won ? 'fanfare' : 'sad'); sfx('crowd', 0.2); if (won) confetti(g.x, g.z, 60); setTimeout(endMini, 2200); } }
      place(); mineV.seat.getWorldPosition(_p); me.x = _p.x; me.z = _p.z; me.y = _p.y - 0.55; me.a.obj.position.set(_p.x, me.y, _p.z); me.a.obj.rotation.y = PI / 2; me.a.play('drive'); me.a.update(dt); },
    cleanup() { scene.remove(rival.obj); scene.remove(chain); Object.assign(mineV, save); mineV.obj.position.set(save.x, 0, save.z); mineV.obj.rotation.y = save.ry; me.y = 0; me.x = g.x; me.z = g.z + 7; } });
  music('mela'); sfx('crowd'); gameMsg('Tap <b>GAS!</b> fast to pull Sukha over the line');
}
// ---- the Bullet: ride 150 m for the mission ----
function trackBike(dt) { if (!veh || veh.kind !== 'bike') return; G.bikeDist = (G.bikeDist || 0) + Math.abs(veh.speed) * dt; if (G.bikeDist > 150 && !G.bikeDone) { G.bikeDone = 1; after(L.event(S, 'bike'), 'Dug-dug-dug! 🏍️'); } }

// ---------------- inside your home: a room you furnish (bed, sofa, TV, almirah, cooler, fridge, rug, fan, walls, floor) ----------------
const FURN = {
  floor: ['🟫 Floor', [['mud', 'Mud lipai', 0], ['tiles', 'White tiles', 80], ['mosaic', 'Mosaic', 120]]],
  bed: ['🛏️ Bed', [['charpai', 'Charpai', 0], ['double', 'Double bed', 300], ['royal', 'Royal bed', 600]]],
  sofa: ['🛋️ Sofa', [['none', 'None', 0], ['diwan', 'Diwan', 150], ['sofa', 'Sofa set', 400]]],
  tv: ['📺 TV', [['none', 'None', 0], ['old', 'Old TV', 100], ['led', 'LED TV', 500]]],
  almirah: ['🚪 Almirah', [['none', 'None', 0], ['steel', 'Steel almirah', 200], ['wood', 'Wooden almirah', 350]]],
  cool: ['❄️ Cooling', [['none', 'None', 0], ['cooler', 'Desert cooler', 150], ['ac', 'AC', 700]]],
  fridge: ['🧊 Fridge', [['none', 'None', 0], ['fridge', 'Fridge', 400]]],
  rug: ['🧶 Rug', [['none', 'None', 0], ['red', 'Red rug', 60], ['blue', 'Blue rug', 60], ['durrie', 'Durrie', 90]]],
  fan: ['🌀 Fan', [['white', 'White fan', 0], ['gold', 'Golden fan', 80]]],
};
const FURN0 = { wall: '#f4e6c8', floor: 'mud', bed: 'charpai', sofa: 'none', tv: 'none', almirah: 'none', cool: 'none', fridge: 'none', rug: 'none', fan: 'white' };
const ROOM = { x: 0, y: -60, z: 0 };
const furnOf = f => ({ ...FURN0, ...(f || {}) });
function furnCost(a, b) { let c = a.wall !== b.wall ? 30 : 0; for (const k in FURN) if (a[k] !== b[k]) c += (FURN[k][1].find(o => o[0] === b[k]) || [0, 0, 0])[2]; return c; }
const fm = (c, o) => new THREE.MeshLambertMaterial({ color: c, ...o });
function furnTex(kind) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  if (kind === 'tiles') { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#f4f4f0' : '#e0e4e8'; x.fillRect(i * 32, j * 32, 32, 32); } x.strokeStyle = '#c0c4c8'; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32, 128); x.moveTo(0, i * 32); x.lineTo(128, i * 32); x.stroke(); } }
  else if (kind === 'mosaic') { for (let i = 0; i < 400; i++) { x.fillStyle = ['#c84a3a', '#f4e8d0', '#3a6a9a', '#e8b040', '#2a2a2a'][i % 5]; x.fillRect(Math.random() * 128, Math.random() * 128, 6, 6); } }
  else { x.fillStyle = '#b8906a'; x.fillRect(0, 0, 128, 128); x.strokeStyle = 'rgba(90,60,30,.35)'; x.lineWidth = 3; for (let i = 0; i < 18; i++) { x.beginPath(); x.arc(Math.random() * 128, Math.random() * 128, 20 + Math.random() * 30, 0, 3); x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 3); t.colorSpace = THREE.SRGBColorSpace; return t; }
function buildRoom(f) {
  const g = new THREE.Group(), W = 9, D = 7, H = 3.4, B = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const wm = fm(f.wall); B(W, 0.1, D, fm(0xffffff, { map: furnTex(f.floor) }), 0, -0.05, 0); B(W, 0.1, D, fm(0xf8f4ec), 0, H, 0); B(W, H, 0.15, wm, 0, H / 2, -D / 2); B(0.15, H, D, wm, -W / 2, H / 2, 0); B(0.15, H, D, wm, W / 2, H / 2, 0);
  B(W, 0.3, 0.17, fm(0x8a5a3a), 0, 0.15, -D / 2 + 0.02);   // skirting
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.3), fm(0x9ad0f0, { emissive: 0x4a7aa0 })); win.position.set(1.5, 2, -D / 2 + 0.09); g.add(win); B(1.8, 0.1, 0.12, fm(0x6a4a2a), 1.5, 1.32, -D / 2 + 0.1);
  { const fr = B(0.9, 0.7, 0.05, fm(0xc89a3a), -2.4, 2.3, -D / 2 + 0.1); void fr; const ph = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.55), fm(0xe86a2a, { emissive: 0x3a1a0a })); ph.position.set(-2.4, 2.3, -D / 2 + 0.135); g.add(ph); }
  // the bed (left back)
  if (f.bed === 'charpai') { const c2 = charpai(); c2.scale.setScalar(1.15); c2.position.set(-2.8, 0, -1.8); g.add(c2); }
  else { const royal = f.bed === 'royal', wood = fm(royal ? 0x6a2a1a : 0x8a5a3a); B(2.2, 0.45, 2.4, wood, -2.9, 0.25, -1.9); B(2.0, 0.22, 2.2, fm(royal ? 0xd8b0e8 : 0xf4e8e0), -2.9, 0.58, -1.9); B(2.2, royal ? 1.5 : 1.0, 0.12, wood, -2.9, royal ? 0.95 : 0.7, -3.1); B(0.6, 0.15, 0.4, fm(0xffffff), -3.4, 0.75, -2.7); B(0.6, 0.15, 0.4, fm(0xffffff), -2.4, 0.75, -2.7); B(2.05, 0.04, 1.4, fm(royal ? 0xe83a6a : 0x3a8ad8), -2.9, 0.7, -1.4); if (royal) for (const sx of [-1, 1]) B(0.1, 2.2, 0.1, fm(0xe8b040), -2.9 + sx * 1.05, 1.1, -0.75); }
  // sofa (right)
  if (f.sofa === 'diwan') { B(2.4, 0.45, 0.9, fm(0x8a5a3a), 3.2, 0.23, 0.2); B(2.3, 0.15, 0.85, fm(0xe8402a), 3.2, 0.52, 0.2); for (let i = 0; i < 3; i++) B(0.5, 0.35, 0.18, fm([0xffd23f, 0x2a8ad8, 0x3ad84a][i]), 2.5 + i * 0.7, 0.75, -0.15); }
  if (f.sofa === 'sofa') { const sm = fm(0x7a3a8a); B(2.6, 0.45, 0.9, sm, 3.0, 0.25, 0.6); B(2.6, 0.7, 0.2, sm, 3.0, 0.7, 1.0); for (const sx of [-1, 1]) B(0.2, 0.65, 0.9, sm, 3.0 + sx * 1.3, 0.45, 0.6); }
  // TV (back right)
  if (f.tv === 'old') { B(1.1, 0.6, 0.6, fm(0x6a4a2a), 2.4, 0.3, -3.0); B(0.8, 0.65, 0.6, fm(0x2a2a2e), 2.4, 0.95, -3.0); const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.45), fm(0x5a8ab0, { emissive: 0x2a4a6a })); sc.position.set(2.4, 0.97, -2.69); g.add(sc); }
  if (f.tv === 'led') { B(1.8, 0.5, 0.45, fm(0xf4f0e8), 2.4, 0.25, -3.1); B(1.7, 0.95, 0.06, fm(0x111114), 2.4, 1.75, -3.35); const sc = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.85), fm(0x3aa0e8, { emissive: 0x2a6aa8 })); sc.position.set(2.4, 1.75, -3.31); g.add(sc); }
  // almirah (left wall)
  if (f.almirah !== 'none') { const am = f.almirah === 'steel' ? new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.6, roughness: 0.4 }) : fm(0x7a4a2a); B(0.6, 2.1, 1.2, am, -4.1, 1.05, 1.2); B(0.02, 1.9, 0.02, fm(0x2a2a2a), -3.79, 1.05, 1.2); }
  // cooling
  if (f.cool === 'cooler') { B(0.8, 1.1, 0.7, fm(0xe8dcc0), 3.9, 0.55, -1.6); B(0.6, 0.6, 0.02, fm(0x8a7a5a), 3.9, 0.7, -1.24); }
  if (f.cool === 'ac') { B(1.2, 0.35, 0.3, fm(0xffffff), 0, 2.85, -3.3); }
  if (f.fridge === 'fridge') B(0.75, 1.7, 0.7, fm(0xc82a2a), 4.0, 0.85, 2.4);
  if (f.rug !== 'none') { const rg = new THREE.Mesh(new THREE.PlaneGeometry(3, 2), fm(f.rug === 'red' ? 0xc82a3a : f.rug === 'blue' ? 0x2a4aa8 : 0xe8a040)); rg.rotation.x = -PI / 2; rg.position.set(0.3, 0.02, 0.4); rg.receiveShadow = true; g.add(rg); if (f.rug === 'durrie') for (let i = 0; i < 5; i++) { const s2 = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.12), fm([0xc82a3a, 0x2a6a3a, 0x2a4aa8][i % 3])); s2.rotation.x = -PI / 2; s2.position.set(0.3, 0.025, -0.4 + i * 0.4); g.add(s2); } }
  // the ceiling fan
  { const fan = new THREE.Group(), cm = f.fan === 'gold' ? new THREE.MeshStandardMaterial({ color: 0xe8b040, metalness: 0.7, roughness: 0.3 }) : fm(0xf4f4f0); const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.15, 12), cm); fan.add(hub); for (let i = 0; i < 3; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.02, 0.18), cm); bl.position.x = 0.6; const pv = new THREE.Group(); pv.rotation.y = i * PI * 2 / 3; pv.add(bl); fan.add(pv); } const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), cm); rod.position.y = 0.3; fan.add(rod); fan.position.set(0, H - 0.6, 0); g.add(fan); g.userData.fan = fan; }
  const lamp = new THREE.PointLight(0xfff0d8, 2.2, 14); lamp.position.set(0, H - 0.3, 0.5); g.add(lamp);
  g.position.set(ROOM.x, ROOM.y, ROOM.z); return g;
}
function goInside() {
  if (!S.house) { say(me, 'Repair the house first! 🔨', 2); return; } closeBubble(); cancelJobs();
  const orig = furnOf(S.furn), draft = { ...orig }; G.inside = { ...ROOM, orig, draft, tab: 'bed', back: { x: me.x, z: me.z, ry: me.ry }, room: null }; camS.yaw = 0;
  me.x = ROOM.x - 0.8; me.z = ROOM.z + 0.8; me.ry = 0.4; me.a.obj.position.set(me.x, ROOM.y, me.z); me.y = ROOM.y; me.fixY = 1;
  $('hud').classList.add('designing'); redoRoom(); drawRoomSheet(); sfx('pop');
}
function redoRoom() { const g = G.inside; if (g.room) scene.remove(g.room); g.room = buildRoom(g.draft); scene.add(g.room); }
function leaveInside(saveIt) {
  const g = G.inside; if (!g) return;
  if (saveIt) { const cost = furnCost(g.orig, g.draft), r = after(L.furnish(S, g.draft, cost)); if (!r.ok) return; sfx('kaching'); popText(cost ? `Sundar ghar! −🪙${cost}` : 'Saved!', _p.set(me.x, ROOM.y + 2.4, me.z), '#ffe066', 26, 1.4); }
  setTimeout(() => { if (g.room) scene.remove(g.room); }, saveIt ? 900 : 0); G.inside = null; me.fixY = 0; me.x = g.back.x; me.z = g.back.z; me.ry = g.back.ry; me.y = 0; $('sheet').classList.remove('show'); $('hud').classList.remove('designing'); camS.yaw = PI;
}
function drawRoomSheet() {
  const g = G.inside, d = g.draft, T = g.tab, tabs = [['wall', '🎨 Walls'], ...Object.entries(FURN).map(([k, v]) => [k, v[0]])];
  const body = T === 'wall' ? `<h4>Wall colour (🪙30)</h4><div class="sw">${WALLS.map(c => `<button class="swatch ${d.wall === c ? 'on' : ''}" data-f="wall" data-v="${c}" style="background:${c}"></button>`).join('')}</div>` : `<div class="opts">${FURN[T][1].map(([v, n, p]) => `<button class="${d[T] === v ? 'on' : ''}" data-f="${T}" data-v="${v}">${n}<small>${g.orig[T] === v ? 'yours' : p ? '🪙' + p : 'free'}</small></button>`).join('')}</div>`;
  const cost = furnCost(g.orig, d);
  $('sheet').innerHTML = `<div class="hd"><b>🛋️ Ghar ke andar · My room</b><span>🪙 ${S.coins}</span></div><div class="tabs">${tabs.map(([k, n]) => `<button class="${k === T ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div><div class="bd">${body}</div><div class="ft"><button class="btn small" id="dNo">GO OUT</button><button class="btn green" id="dOk" ${cost > S.coins ? 'disabled' : ''}>SAVE · 🪙${cost}</button></div>`;
  $('sheet').classList.add('show');
  $('sheet').querySelectorAll('[data-tab]').forEach(e => e.onclick = () => { sfx('pop'); g.tab = e.dataset.tab; drawRoomSheet(); });
  $('sheet').querySelectorAll('[data-f]').forEach(e => e.onclick = () => { sfx('pop'); d[e.dataset.f] = e.dataset.v; drawRoomSheet(); redoRoom(); });
  $('dNo').onclick = () => { sfx('pop'); leaveInside(false); }; $('dOk').onclick = () => leaveInside(true);
}
function updateInside(dt) { const g = G.inside; if (!g || !g.room) return; g.room.userData.fan.rotation.y += dt * 9; me.a.play('idle'); me.a.update(dt); me.a.obj.position.set(me.x, ROOM.y, me.z); me.a.obj.rotation.y = me.ry; }

// ---------------- the guide: always ONE clear next step, a GO button that does it, and a yellow path on the ground ----------------
const WORK = { clear: ['tractor', 'plough', 'Plough'], plant: ['tractor', 'seeder', 'Sow'], harvest: ['harvester', null, 'Harvest'] };
// which field this machine should work now (the mission's field first), and what to do there
function fieldJob(v) {
  const t = now(), qt = questTarget(), want = i => { const a = L.plotAction(S.plots[i], t), w = WORK[a]; return w && w[0] === v.kind ? a : null; };
  if (qt && qt.plot !== undefined && want(qt.plot)) return { F: FIELDS[qt.plot], act: want(qt.plot) };
  let best = null, bd = 1e9; FIELDS.forEach((F, i) => { const a = want(i); if (!a) return; const d = Math.hypot(F.x - v.x, F.z - v.z); if (d < bd) { bd = d; best = { F, act: a }; } }); return best;
}
// a machine crosses the canal straight over a bridge: replace a diagonal crossing with two points lined up on the bridge
function canalPath(P) { const cz = LAY.canal.z, out = []; for (let i = 0; i < P.length; i++) { const a = out.length ? out[out.length - 1] : P[0], b = P[i]; if (out.length && (a[1] - cz) * (b[1] - cz) < 0) { const bx = [0, -60, 60].sort((p, q) => Math.abs(p - (a[0] + b[0]) / 2) - Math.abs(q - (a[0] + b[0]) / 2))[0], s1 = Math.sign(a[1] - cz); out.push([bx, cz + s1 * 7], [bx, cz - s1 * 7]); } out.push(b); } return out; }
const autoPath = (v, x, z) => canalPath([[v.x, v.z], ...findPath(v.x, v.z, x, z)]).slice(1);
function autoStart(v) {
  if (v.kind === 'cart' || (v.kind === 'tractor' && v.impl === 'trolley')) { const m = LAY.mandi; v.auto = { mode: 'goto', goal: [m.x + 6, m.z + 7], path: autoPath(v, m.x + 6, m.z + 7), i: 0, t0: G.t, done: () => { say(me, 'Mandi aa gayi! 🎉', 1.6); banner('⚖️ At the Krishi Mandi', 'Tap GET OFF, then SELL (+25% price)', 2.6); } }; $('autoB').classList.add('on'); return; }
  const J = fieldJob(v); if (!J) { say(me, v.kind === 'harvester' ? 'No field is ripe yet ⏳' : 'No field needs this right now 🙂', 2); return; }
  if (v.kind === 'tractor') { const need = WORK[J.act][1]; if (v.impl !== need) { setImpl(v, need); say(me, need === 'plough' ? 'Plough attached 🔧' : 'Seed drill attached 🔧', 1.4); } }
  const F = J.F, inF = fieldAt(v.x, v.z) === F, ex = Math.max(BOUND.x0 + 3, F.x - F.w / 2 - 4), ez = F.z - F.d / 2 + 1.4;
  v.auto = { F, act: J.act, mode: inF ? 'rows' : 'goto', goal: [ex, ez], path: inF ? null : autoPath(v, ex, ez), i: 0, t0: G.t }; if (inF) startRows(v);
  $('autoB').classList.add('on'); sfx('gateGood', 0.05); toolBtn();
}
function startRows(v) {   // back and forth across the field (the turns are just outside it)
  const A2 = v.auto, F = A2.F, sp = v.kind === 'harvester' ? 3.8 : 2.9, xa = Math.max(BOUND.x0 + 3, F.x - F.w / 2 - 3.2), xb = Math.min(BOUND.x1 - 3, F.x + F.w / 2 + 3.2), pts = [];
  for (let z = F.z - F.d / 2 + 1.3, k = 0; z < F.z + F.d / 2 + 0.6; z += sp, k++) pts.push(...(k % 2 ? [[xb, z], [xa, z]] : [[xa, z], [xb, z]]));
  A2.mode = 'rows'; A2.rows = pts; A2.i = 0; A2.lap = 0; if (v.kind === 'tractor') { v.lowered = true; toolBtn(); }
}
function stopAuto(v, msg) { if (!v.auto) return; v.auto = null; $('autoB').classList.remove('on'); if (msg) say(me, msg, 1.4); }
// steer towards the next point (pure pursuit); slow for sharp turns; back off when blocked
function autoDrive(v, dt) {
  const A2 = v.auto; if (A2.mode === 'rows' && A2.act && L.plotAction(S.plots[A2.F.i], now()) !== A2.act) { stopAuto(v); if (v.kind === 'tractor') { v.lowered = false; toolBtn(); } banner('✅ Field ' + (A2.F.i + 1) + ' done!', 'Great driving! Follow the next step at the top.', 2.4); return { gas: 0, brake: 1, steer: 0 }; }
  if (A2.back > 0) { A2.back -= dt; return { gas: 0, brake: 1, steer: A2.backSt }; }
  if ((A2.bump || 0) > 0) { A2.bump = 0; A2.stuck = (A2.stuck || 0) + 1; A2.back = 0.9; A2.backSt = A2.stuck % 2 ? 1 : -1; if (A2.stuck > 6) { if (A2.mode === 'goto' && A2.path) A2.i = Math.min(A2.path.length - 1, A2.i + 3); else if (A2.rows) A2.i = Math.min(A2.rows.length - 1, A2.i + 1); A2.stuck = 0; } return { gas: 0, brake: 1, steer: A2.backSt }; }
  let tx, tz, slow = false;
  if (A2.mode === 'goto') {
    const P = A2.path || [A2.goal]; while (A2.i < P.length - 1 && Math.hypot(P[A2.i][0] - v.x, P[A2.i][1] - v.z) < 3.5) A2.i++;
    [tx, tz] = P[A2.i]; const dEnd = Math.hypot(A2.goal[0] - v.x, A2.goal[1] - v.z);
    if (dEnd < 2.5 || (A2.i === P.length - 1 && Math.hypot(tx - v.x, tz - v.z) < 2.5)) { if (A2.F) { startRows(v); return { gas: 0, brake: 0, steer: 0 }; } const d = A2.done; stopAuto(v); if (d) d(); return { gas: 0, brake: 1, steer: 0 }; }
    slow = dEnd < 8;
  } else {
    const P = A2.rows; if (Math.hypot(P[A2.i][0] - v.x, P[A2.i][1] - v.z) < 2.2) { A2.i++; if (A2.i >= P.length) { A2.i = 0; A2.lap++; } }
    [tx, tz] = P[A2.i]; slow = A2.i % 2 === 0;   // the turn at the end of a row
  }
  const want = Math.atan2(tx - v.x, tz - v.z), err = ((want - v.ry + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI, steer = clamp(err * 2.6, -1, 1);
  const target = Math.abs(err) > 0.9 ? 1.8 : slow ? 2.6 : A2.mode === 'rows' ? 4 : 5.2;
  return { gas: v.speed < target ? 1 : 0, brake: v.speed > target + 1 ? 0.6 : 0, steer };
}

// the next step, in plain words
const placeName = t => t.plot !== undefined ? `Field ${t.plot + 1}` : t.k === 'tubewell' ? 'the Tube-well 💧' : t.k === 'pen' ? 'the Dairy Shed 🐄' : t.k === 'poultry' ? 'the Poultry Farm 🐔' : t.k === 'house' ? 'your House 🏠' : t.k === 'wood' ? 'the Wood Yard 🪓' : t.k === 'quarry' ? 'the Stone Quarry ⛏️' : t.k === 'stall' ? "Mohan's Stall 🛒" : t.k === 'mandi' ? 'the Krishi Mandi ⚖️' : t.k === 'dairyShop' ? 'the Milk Centre 🥛' : t.k === 'well' ? 'the Well 🪣' : t.k === 'veh_tractor' ? 'the red Tractor 🚜' : t.k === 'veh_harvester' ? 'the green Combine 🌾' : t.k === 'veh_cart' ? 'the Bullock Cart 🐂' : t.k === 'veh_bike' ? 'the Bullet Bike 🏍️' : t.k === 'mela' ? 'the Chowk 💃' : t.k === 'uple' ? 'the Uple Wall 🟤' : t.k === 'race' ? 'the Race Start 🐂' : t.k === 'tochan' ? 'the Dangal Ground 🚜' : (t.title ? t.title().split(':')[0].split('(')[0].trim() : 'there');
const VNAME = { tractor: 'the red Tractor 🚜', harvester: 'the green Combine 🌾', cart: 'the Bullock Cart 🐂', bike: 'the Bullet Bike 🏍️' };
const metres = (x, z) => Math.round(Math.hypot(x - (veh || me).x, z - (veh || me).z));
// the step when you are on foot
function footStep(t) {
  const tn = placeName(t), d = Math.hypot(t.x - me.x, t.z - me.z) - (t.r || 1);
  if (d > 2.2) return { ic: '🚶', tx: `Go to ${tn}. Follow the big yellow arrow.`, go: () => goTo(t), gl: `▶ TAKE ME THERE · ${metres(t.x, t.z)} m`, far: 1 };
  const acts = t.acts(), a = acts.find(q => q.hint && q.hint === t.hint) || acts.find(q => !q.dis) || acts[0];
  if (!a || a.dis) return { ic: '⏳', tx: 'Wait a moment…', wait: 1 };
  if (t.k.startsWith('veh_')) return { ic: '🚜', tx: `You are at ${tn}. Get in!`, go: () => a.fn(), gl: '🚜 GET IN AND DRIVE' };
  return { ic: a.ico, tx: `You are there! Now press ${a.ico} ${a.label}.`, go: () => a.fn(), gl: `${a.ico} ${a.label}` };
}
function guideStep() {
  const Qc = L.quest(S);
  if (!Qc) return { ic: '🏆', tx: 'All missions done! Farm, sell and build your dream village.' };
  const t = questTarget();
  if (Qc.goal.ev === 'build') { const B = BUILDINGS[Qc.goal.id]; if (veh) return { ic: '🚪', tx: 'Next you build something. Get off first.', go: exitVeh, gl: '🚪 GET OFF' }; if (!t) return { ic: '🔨', tx: `Build a ${B ? B.name : 'house'}.`, go: () => openBuild(B ? B.cat : 'Homes'), gl: '🔨 OPEN BUILD' }; const f = footStep(t); if (f.far) f.tx = `Build a ${B ? B.name : 'house for a new family'}: go to the empty plot ${t.k.slice(5).toUpperCase()} (yellow arrow).`; else f.tx = `This plot is empty. Press 🔨 BUILD HERE and choose a ${B ? B.name : 'house'}.`; return f; }
  if (veh) {
    const v = veh, J = (v.kind === 'tractor' || v.kind === 'harvester') ? fieldJob(v) : null;
    const fieldTask = t && t.plot !== undefined, machineTask = Qc.target === 'tractor' || Qc.target === 'combine';
    if (J && ((fieldTask && J.F.i === t.plot) || machineTask)) {
      const F = J.F, w = WORK[J.act][2], pct = Math.round(Math.min(1, (F.work === { clear: 'plough', plant: 'seeder', harvest: 'harvest' }[J.act] ? F.prog || 0 : 0) / 0.82) * 100);
      if (v.auto) return { ic: '🧭', tx: v.auto.mode === 'goto' ? `The ${v.kind === 'harvester' ? 'combine' : 'tractor'} is driving itself to Field ${F.i + 1}…` : `${w}ing Field ${F.i + 1} by itself: ${pct}% done`, go: () => stopAuto(v, 'AUTO off'), gl: '✋ I WILL DRIVE', wait: 1 };
      if (fieldAt(v.x, v.z) !== F) return { ic: '🚜', tx: `${w} Field ${F.i + 1}. Drive there along the yellow arrow, or let it drive itself.`, go: () => autoStart(v), gl: `🧭 AUTO DRIVE · ${metres(F.x, F.z)} m` };
      return { ic: '🚜', tx: `You are in Field ${F.i + 1}! Hold GAS and drive over all of it (${pct}%), or press AUTO.`, go: () => autoStart(v), gl: '🧭 AUTO ' + w.toUpperCase() };
    }
    if ((v.kind === 'cart' || v.impl === 'trolley') && t && t.k === 'mandi') return Math.hypot(LAY.mandi.x - v.x, LAY.mandi.z - v.z) < 14 ? { ic: '🚪', tx: 'You reached the Mandi! Get off and sell.', go: exitVeh, gl: '🚪 GET OFF' } : { ic: '🐂', tx: 'Take the cart to the Krishi Mandi (yellow arrow), or let it go by itself.', go: () => autoStart(v), gl: `🧭 AUTO DRIVE · ${metres(LAY.mandi.x, LAY.mandi.z)} m` };
    if (v.kind === 'bike' && Qc.target === 'bike') return { ic: '🏍️', tx: `Vroom! Ride around the village: ${Math.max(0, Math.round(150 - (G.bikeDist || 0)))} m more. Hold GAS, steer with ◀ ▶.`, wait: 1 };
    // the right machine for this task is another one
    const need = Qc.target === 'tractor' ? 'tractor' : Qc.target === 'combine' ? 'harvester' : Qc.target === 'bike' ? 'bike' : null;
    if (need && need !== v.kind) return { ic: '🔁', tx: `Wrong vehicle! This task needs ${VNAME[need]}. Get off and go to it.`, go: exitVeh, gl: '🚪 GET OFF' };
    if (fieldTask) { const a = L.plotAction(S.plots[t.plot], now()); const why = a === 'water' ? 'Watering is done by hand with a can.' : a === 'harvest' ? (v.kind === 'tractor' ? 'The tractor cannot harvest. Use the Combine, or your hands.' : '') : a === 'plant' && v.kind === 'harvester' ? 'The combine cannot sow. Use the tractor, or your hands.' : ''; return { ic: '🚪', tx: `${why || 'This step is done on foot.'} Get off first.`, go: exitVeh, gl: '🚪 GET OFF' }; }
    if (!t) return { ic: '🚪', tx: 'Nice drive! Nothing to do with this vehicle now. Get off.', go: exitVeh, gl: '🚪 GET OFF' };
    return { ic: '🚪', tx: `Next: go to ${placeName(t)} on foot. Get off first.`, go: exitVeh, gl: '🚪 GET OFF' };
  }
  if (!t) {
    const g = S.plots.findIndex(p => L.plotAction(p, now()) === 'growing');
    if (g >= 0) { const p = S.plots[g]; return { ic: '⏳', tx: `${CROPS[p.crop].name} is growing in Field ${g + 1}: ${Math.floor(L.cropProgress(p, now()) * 100)}%. Collect 🪙 coins in the lanes while you wait!`, go: () => goTo(targets.find(q => q.k === 'wood')), gl: '🪓 CHOP WOOD MEANWHILE', wait: 1 }; }
    return { ic: '📜', tx: Qc.hint, go: openMissions, gl: '📜 MISSIONS' };
  }
  return footStep(t);
}
function goTo(t) { if (!t) return; let bx = t.x, bz = t.z + (t.r || 1) + 1; const r = (t.r || 1) + 1.2; for (let i = 0; i < 24 && !walkable(bx, bz); i++) { const a = PI / 2 + i / 24 * PI * 2; bx = t.x + Math.cos(a) * r; bz = t.z + Math.sin(a) * r; } walkTo(bx, bz); say(me, 'Chalo! 🚶', 1); }
// the card at the top: chapter, mission, the step, one big button
function questCard() {
  const el = $('quest'), Qc = L.quest(S), st = guideStep(); G.step = st;
  const ch = Qc ? QUEST_CH.findIndex(c => c.ids.includes(Qc.id)) : -1, C2 = QUEST_CH[ch];
  const head = Qc && C2 ? `<div class="mt"><span>${C2.ico} ${Qc.title}</span><span class="dots">${C2.ids.map(id => `<i class="${S.done.includes(id) ? 'd' : id === Qc.id ? 'c' : ''}"></i>`).join('')}</span></div>` : '';
  const key = head + st.ic + st.tx + (st.gl || ''); if (el._k === key) return; const changed = el._k && el._k.split('<i')[0] !== key.split('<i')[0]; el._k = key;
  el.innerHTML = `${head}<div class="st"><span class="ic">${st.ic}</span><span class="tx">${st.tx}</span></div>${st.gl ? `<button class="go ${st.wait ? 'wait' : ''}">${st.gl}</button>` : ''}`;
  const b = el.querySelector('.go'); if (b) b.onclick = e => { e.stopPropagation(); sfx('pop'); const s2 = G.step; if (s2 && s2.go) s2.go(); el._k = ''; };
  if (changed) { el.classList.remove('done'); void el.offsetWidth; el.classList.add('done'); }
}
$('quest').onclick = () => { sfx('pop'); openMissions(); };

// the yellow path on the ground, from you (or your vehicle) to where the step wants you
const PATHN = 90, pathDots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.26, 12).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd21a, transparent: true, opacity: 0.95, depthWrite: false }), PATHN);
pathDots.frustumCulled = false; pathDots.renderOrder = 3; pathDots.count = 0; scene.add(pathDots);
let guidePath = null; const _pm = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _ps = new THREE.Vector3();
function guideGoal() {
  if (G.state !== 'play' || G.mini || build) return null; const t = questTarget(); if (!t) return null;
  if (veh) { if (veh.auto && veh.auto.mode === 'goto') return veh.auto.goal; if (t.plot !== undefined) { const F = FIELDS[t.plot]; return fieldAt(veh.x, veh.z) === F ? null : [Math.max(BOUND.x0 + 3, F.x - F.w / 2 - 4), F.z - F.d / 2 + 1.4]; } if (t.k === 'mandi') return [LAY.mandi.x + 6, LAY.mandi.z + 7]; return null; }
  return Math.hypot(t.x - me.x, t.z - me.z) - (t.r || 1) > 2.2 ? [t.x, t.z] : null;
}
function updatePathGuide(dt) {
  G.pathT = (G.pathT || 0) - dt;
  if (G.pathT <= 0) { G.pathT = 0.6; const g = guideGoal(), f = veh || me; guidePath = g ? [[f.x, f.z], ...findPath(f.x, f.z, g[0], g[1])] : null; }
  if (!guidePath) { pathDots.count = 0; return; }
  const f = veh || me; let n = 0, carry = 1.6 - (G.t * 2.2) % 1.4; const P = guidePath; P[0] = [f.x, f.z];
  for (let i = 0; i < P.length - 1 && n < PATHN; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], L2 = Math.hypot(bx - ax, bz - az); let s = carry; while (s < L2 && n < PATHN) { const x = ax + (bx - ax) * s / L2, z = az + (bz - az) * s / L2, k = n < 4 ? (n + 1) / 5 : 1; _pm.compose(_ps.set(x, groundY(x, z) + 0.07, z), _pq.identity(), _q.set(k, 1, k)); pathDots.setMatrixAt(n++, _pm); s += 1.4; } carry = s - L2; }
  pathDots.count = n; pathDots.instanceMatrix.needsUpdate = true;
}
// the big arrow on the ground in front of you, always pointing the way (like a GPS)
const gpsArrow = (() => {
  const sh = new THREE.Shape(); sh.moveTo(0, 1.25); sh.lineTo(0.85, 0.15); sh.lineTo(0.32, 0.15); sh.lineTo(0.32, -0.95); sh.lineTo(-0.32, -0.95); sh.lineTo(-0.32, 0.15); sh.lineTo(-0.85, 0.15); sh.closePath();
  const g = new THREE.Group(), geo = new THREE.ShapeGeometry(sh); geo.rotateX(-PI / 2); geo.rotateY(PI);
  const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffd21a, transparent: true, opacity: 0.95, depthWrite: false })); fill.renderOrder = 5;
  const edge = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x3a2410, transparent: true, opacity: 0.85, depthWrite: false })); edge.scale.setScalar(1.18); edge.position.y = -0.01; edge.renderOrder = 4;
  g.add(edge, fill); g.visible = false; scene.add(g); return g;
})();
function updateGps(dt) {
  const P = guidePath, f = veh || me; if (!P || P.length < 2 || G.mini || build) { gpsArrow.visible = false; return; }
  let ax = P[1][0], az = P[1][1]; for (let i = 1; i < P.length; i++) { if (Math.hypot(P[i][0] - f.x, P[i][1] - f.z) > (veh ? 6 : 3)) { ax = P[i][0]; az = P[i][1]; break; } }
  const a = Math.atan2(ax - f.x, az - f.z), ahead = veh ? 4 : 1.25, sc = veh ? 1.1 : 0.5;
  gpsArrow.visible = true; gpsArrow.rotation.y = dampA(gpsArrow.rotation.y, a, 8, dt); gpsArrow.scale.setScalar(sc * (1 + Math.sin(G.t * 5) * 0.06));
  const x = f.x + Math.sin(gpsArrow.rotation.y) * ahead, z = f.z + Math.cos(gpsArrow.rotation.y) * ahead; gpsArrow.position.set(x, groundY(x, z) + 0.12, z);
}
// shiny coins along the lanes: walk or drive through them (they come back after a while)
const COINS = []; const coinGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.07, 20).rotateX(PI / 2), coinMat = new THREE.MeshStandardMaterial({ color: 0xffc81a, metalness: 0.8, roughness: 0.25, emissive: 0x6a4a00 });
function coinSpot() { const r = pick(ROADS), i = Math.floor(rnd(0, r.pts.length - 1)), [a, b] = [r.pts[i], r.pts[i + 1]], k = rnd(0.1, 0.9), x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k; return [clamp(x, BOUND.x0 + 3, BOUND.x1 - 3), clamp(z, BOUND.z0 + 3, BOUND.z1 - 3)]; }
function makeCoins() { for (let i = 0; i < 28; i++) { const m = new THREE.Mesh(coinGeo, coinMat); m.castShadow = true; const [x, z] = coinSpot(); m.position.set(x, 0.75, z); m.userData = { t: 0 }; scene.add(m); COINS.push(m); } }
function updateCoins(dt) {
  const f = veh || me, R = veh ? 2.6 : 1.3;
  for (const c of COINS) {
    if (!c.visible) { c.userData.t -= dt; if (c.userData.t <= 0) { const [x, z] = coinSpot(); c.position.set(x, 0.75, z); c.visible = true; } continue; }
    c.rotation.y += dt * 3; c.position.y = 0.75 + Math.sin(G.t * 3 + c.position.x) * 0.12;
    if (Math.abs(c.position.x - f.x) < R && Math.abs(c.position.z - f.z) < R && Math.hypot(c.position.x - f.x, c.position.z - f.z) < R) {
      c.visible = false; c.userData.t = 90; G.coinRun = (G.t - (G.coinT || -99) < 6 ? (G.coinRun || 0) : 0) + 1; G.coinT = G.t; const n = G.coinRun >= 5 ? 10 : 5;
      const r = L.found(S, 'coin', { coins: n }, 1); hudRes(); sfx('coins'); puff(_p.set(c.position.x, 0.9, c.position.z), 10, 0xffd23f, { size: 0.25, speed: 3, life: 0.6, grav: 4 }); popText(G.coinRun >= 5 ? `+${n} 🪙 STREAK x${G.coinRun}!` : `+${n} 🪙`, _p.set(c.position.x, 1.8, c.position.z), '#ffe066', G.coinRun >= 5 ? 26 : 20, 0.9); if (r.events.some(e => e.t === 'levelup' || e.t === 'quest')) after(r);
    }
  }
}

// ---------------- HUD ----------------
function hudRes() {
  const lv = L.level(S), a = xpFor(lv), b = xpFor(lv + 1);
  $('lvlB').innerHTML = `${lv}<small>LEVEL</small>`; $('xpBar').firstElementChild.style.width = clamp((S.xp - a) / Math.max(1, b - a), 0, 1) * 100 + '%';
  const pills = [['coins', '🪙', S.coins], ['wood', '🪵', L.count(S, 'wood')], ['stone', '🪨', L.count(S, 'stone')], ['water', '💧', L.count(S, 'water')], ['fodder', '🌾', L.count(S, 'fodder')]];
  const R = $('res'); if (!R.children.length) R.innerHTML = pills.map(([k, i]) => `<div class="pill" data-k="${k}">${i} <b></b></div>`).join('');
  for (const [k, , v] of pills) { const b2 = R.querySelector(`[data-k="${k}"] b`); if (b2.textContent !== String(v)) b2.textContent = v; }
}
$('lvlB').onclick = () => { sfx('pop'); openProfile(); };
$('buildB').onclick = () => { sfx('pop'); openBuild(); }; $('bagB').onclick = () => { sfx('pop'); openBag(); }; $('menuB').onclick = () => { sfx('pop'); openMenu(); };
$('mapB').onclick = () => { sfx('pop'); openMap(); }; $('mini2').onclick = () => { sfx('pop'); openMap(); };
// where the current mission wants you to go: { x, z, h, r, k (target key), hint (which button) }
function questTarget() {
  const Qc = L.quest(S); if (!Qc || !me) return null; const t = now(), all = allTargets(), T = k => all.find(q => q.k === k);
  const need = c => { if (L.count(S, 'wood') < (c.wood || 0)) return { ...T('wood'), hint: 'wood' }; if (L.count(S, 'stone') < (c.stone || 0)) return { ...T('quarry'), hint: 'stone' }; return null; };
  const plotWith = acts => { const AF = veh && veh.auto && veh.auto.F; if (AF && acts.includes(L.plotAction(S.plots[AF.i], t))) return { ...T('plot' + AF.i), hint: '' }; let best = null, bd = 1e9; LAY.fields.forEach(([x, z], i) => { const a = L.plotAction(S.plots[i], t); if (!acts.includes(a)) return; const d = Math.hypot(x - me.x, z - me.z); if (d < bd) { bd = d; best = { ...T('plot' + i), hint: { clear: 'clear', plant: 'plant_wheat', water: 'water_plot', harvest: 'harvest' }[a] }; } }); return best; };
  const growing = () => S.plots.some(p => L.plotAction(p, t) === 'growing');
  const water = p => p && p.hint === 'water_plot' && L.count(S, 'water') < 3 ? { ...T('tubewell'), hint: 'water' } : p;
  if (Qc.goal.ev === 'build') { const B = BUILDINGS[Qc.goal.id], kind = B ? B.plot : 'home', P = freePlots().filter(q => q.kind === kind).sort((a, c) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(c.x - me.x, c.z - me.z))[0]; const pt = P && T('plot_' + P.id); return pt ? { ...pt, hint: 'buildplot' } : null; }
  switch (Qc.target) {
    case 'house': return Qc.id === 'q1' ? { ...T('house'), hint: 'reach' } : need(REPAIRS.house.cost) || { ...T('house'), hint: 'repair' };
    case 'well': return need(REPAIRS.well.cost) || { ...T('well'), hint: 'repair' };
    case 'stall': return { ...T('stall'), hint: 'stall' };
    case 'mandi': return L.count(S, 'wheat') + L.count(S, 'rice') + L.count(S, 'sugarcane') + L.count(S, 'potato') + L.count(S, 'mustard') > 0 || Object.keys(ITEMS).some(k => ITEMS[k].sell && L.count(S, k) > 0) ? { ...T('mandi'), hint: 'stall' } : water(plotWith(['harvest'])) || water(plotWith(['water'])) || plotWith(['plant']);
    case 'dairyShop': return L.count(S, 'milk') ? { ...T('dairyShop'), hint: '' } : { ...T('pen'), hint: S.animals.some(a => a.kind !== 'chicken' && L.animalState(a, t) === 'ready') ? 'collect' : 'feed' };
    case 'tractor': { if (veh && veh.kind === 'tractor') { const p = plotWith(['clear']) || plotWith(['plant']); return p ? { ...p, hint: '' } : null; } const tr = T('veh_tractor'); return plotWith(['clear', 'plant']) ? tr && { ...tr, hint: 'drive' } : water(plotWith(['harvest'])) || water(plotWith(['water'])); }
    case 'combine': { const ripe = plotWith(['harvest']); if (!ripe) return water(plotWith(['water'])) || (growing() ? null : plotWith(['plant']) || plotWith(['clear'])); if (veh && veh.kind === 'harvester') return { ...ripe, hint: '' }; const hv = T('veh_harvester'); return hv ? { ...hv, hint: 'drive' } : ripe; }
    case 'pen': { const hens = Qc.id === 'q11', k = hens ? 'poultry' : 'pen'; return { ...T(k), hint: Qc.id === 'q14' ? (S.animals.some(a => a.kind !== 'chicken' && L.animalState(a, t) === 'ready') ? 'collect' : 'feed') : 'buy' }; }
    case 'plot': { const p = Qc.id === 'q3' ? plotWith(['clear']) : Qc.id === 'q4' ? plotWith(['plant']) || plotWith(['clear']) : plotWith(['harvest']) || plotWith(['water']) || (growing() ? null : plotWith(['plant']) || plotWith(['clear'])); return water(p); }
    case 'design': return { ...T('house'), hint: 'design' };
    case 'bike': return veh && veh.kind === 'bike' ? null : { ...T('veh_bike'), hint: 'drive' };
    case 'mela': return { ...T('mela'), hint: 'bhangra' };
    case 'uple': return L.count(S, 'gobar') >= 1 ? { ...T('uple'), hint: 'uple' } : S.animals.some(a => a.kind !== 'chicken') ? { ...T('pen'), hint: gobarPiles.length ? 'gobar' : '' } : { ...T('pen'), hint: 'buy' };
    case 'race': return { ...T('race'), hint: 'race' };
    case 'tochan': return { ...T('tochan'), hint: 'tochan' };
    case 'dog': return moti ? { x: moti.x, z: moti.z, h: 1.5, r: 1, k: 'dog', hint: 'pet' } : null;
    case 'jetty': return { ...T('jetty'), hint: 'fish' };
    case 'mango': return { ...T('mango'), hint: 'mango' };
    case 'cricket': return { ...T('cricket'), hint: 'cricket' };
    case 'chicken': return G.ev && G.ev.kind === 'chicken' ? { x: G.ev.g.x, z: G.ev.g.z, h: 1.1, r: 1, k: 'ev', hint: 'chicken' } : { ...T('poultry'), hint: '' };
    case 'treasure': return trea.on ? { x: trea.x, z: trea.z, h: 1, r: 1.6, k: 'treasure', hint: 'dig' } : moti ? { x: moti.x, z: moti.z, h: 1.5, r: 1, k: 'dog', hint: '' } : null;
    case 'order': { const o = S.orders[0], v = o && npcs.find(q => q.id === o.npc); return v ? { x: v.x, z: v.z, h: 2.6, r: 1, k: 'npc_' + v.id, hint: 'give' } : null; }
  }
  return null;
}
// the pointing hand: on the right action button when you are there; otherwise a 3D arrow over the place and an arrow at
// the screen edge when it is off screen
const qArrow = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.2, 4), new THREE.MeshBasicMaterial({ color: 0xffd21a, depthTest: false, transparent: true, opacity: 0.95 })); qArrow.rotation.x = PI; qArrow.renderOrder = 9; qArrow.visible = false; scene.add(qArrow);
function updateHand(dt) {
  const Hd = $('hand'), Ed = $('edge'); G.handT = Math.max(0, (G.handT || 0) - dt); G.idleT = (me && (me.moving || job || (veh && Math.abs(veh.speed) > 0.3))) ? 0 : (G.idleT || 0) + dt;
  const t = G.state === 'play' && !G.mini && !build && !modalOpen() && !G.design && !G.inside ? questTarget() : null;
  qArrow.visible = !!t && !job; if (t) { qArrow.position.set(t.x, (t.h || 1) + 1.6 + Math.sin(G.t * 4) * 0.25, t.z); qArrow.rotation.y = G.t * 2; qArrow.scale.setScalar(veh ? 2.2 : 1.3); }
  const show = el => { const r = el.getBoundingClientRect(); Hd.style.left = r.left + r.width / 2 + 'px'; Hd.style.top = r.top + r.height * 0.55 + 'px'; Hd.classList.add('show'); };
  Hd.classList.remove('show'); Ed.classList.remove('show');
  if (!t || job || modalOpen() || (L.level(S) >= 8 && G.handT <= 0)) return;
  if (!veh && near && near.k === t.k && t.hint) { const b = $('acts').querySelector(`button[data-h="${t.hint}"]`); if (b && G.idleT > 1.2) { show(b); return; } }
  if (G.idleT > 3) { const b = $('quest').querySelector('.go:not(.wait)'); if (b) { show(b); return; } }
  const [x, y, ok] = project(_p.set(t.x, (t.h || 1) * 0.6, t.z));
  if (ok && x > 10 && x < innerWidth - 10 && y > 60 && y < innerHeight - 60) return;
  const cx = innerWidth / 2, cy = innerHeight / 2; let dx = x - cx, dy = y - cy; if (!ok) { dx = -dx; dy = -dy; } const k = Math.min((innerWidth / 2 - 40) / Math.max(1, Math.abs(dx)), (innerHeight / 2 - 140) / Math.max(1, Math.abs(dy)));
  Ed.style.left = cx + dx * k + 'px'; Ed.style.top = clamp(cy + dy * k, 250, innerHeight - 120) + 'px'; Ed.textContent = ['➡️', '↘️', '⬇️', '↙️', '⬅️', '↖️', '⬆️', '↗️'][((Math.round(Math.atan2(dy, dx) / (PI / 4)) % 8) + 8) % 8]; Ed.classList.add('show'); Ed.onclick = () => { sfx('pop'); if (G.step && G.step.go) G.step.go(); };
}

// ---------------- maps: the round minimap (turns with the camera) and the big village map (tap to walk there) ----------------
const MAPC = document.createElement('canvas'); MAPC.width = 760; MAPC.height = 632; const MS = 4, mx = x => (x - BOUND.x0) * MS, mz = z => (z - BOUND.z0) * MS;
function drawMapBase() {
  const c = MAPC.getContext('2d'); c.fillStyle = '#7d9a4a'; c.fillRect(0, 0, MAPC.width, MAPC.height);
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${60 + rnd(0, 40) | 0},${100 + rnd(0, 40) | 0},40,0.25)`; c.fillRect(rnd(0, MAPC.width), rnd(0, MAPC.height), 6, 6); }
  LAY.fields.forEach(([x, z], i) => { const p = S.plots[i], st = L.plotAction(p, now()); c.fillStyle = st === 'clear' ? '#6a8a3a' : st === 'plant' ? '#8a6040' : st === 'harvest' ? '#e0c050' : '#5aa040'; c.fillRect(mx(x - LAY.fieldW / 2), mz(z - LAY.fieldD / 2), LAY.fieldW * MS, LAY.fieldD * MS); c.strokeStyle = '#4a3a20'; c.lineWidth = 2; c.strokeRect(mx(x - LAY.fieldW / 2), mz(z - LAY.fieldD / 2), LAY.fieldW * MS, LAY.fieldD * MS); c.fillStyle = '#fff'; c.font = 'bold 22px sans-serif'; c.textAlign = 'center'; c.fillText(String(i + 1), mx(x), mz(z) + 8); });
  c.lineCap = 'round'; c.lineJoin = 'round'; for (const r of ROADS) { c.strokeStyle = r.pakka ? '#5a5650' : '#c8a878'; c.lineWidth = r.w * MS; c.beginPath(); r.pts.forEach(([x, z], i) => i ? c.lineTo(mx(x), mz(z)) : c.moveTo(mx(x), mz(z))); c.stroke(); }
  c.fillStyle = '#3a8ac8'; c.beginPath(); c.arc(mx(LAY.pond.x), mz(LAY.pond.z), LAY.pond.r * MS, 0, 7); c.fill();
  c.fillStyle = '#b89a78'; for (const b of BLOCKED) if (b.why && /hut|house|home|shed|shop|temple|school|mandi|dairy|poultry|kirana|stall|garage/i.test(b.why)) c.fillRect(mx(b.x0), mz(b.z0), (b.x1 - b.x0) * MS, (b.z1 - b.z0) * MS);
  c.fillStyle = '#d8b890'; for (const b of S.buildings) { const r = L.rectOf(b.id, b.x, b.z, b.rot); c.fillRect(mx(r.x0), mz(r.z0), (r.x1 - r.x0) * MS, (r.z1 - r.z0) * MS); }
  c.font = '26px sans-serif'; c.textAlign = 'center'; for (const [k, ico] of [['house', '🏠'], ['well', '🪣'], ['temple', '🛕'], ['chaupal', '🌳'], ['stall', '🛒'], ['mandi', '⚖️'], ['dairy', '🐄'], ['dairyShop', '🥛'], ['poultry', '🐔'], ['tubewell', '💧'], ['wood', '🪓'], ['quarry', '⛏️'], ['jetty', '🎣'], ['cricket', '🏏'], ['school', '🏫'], ['garage', '🚜'], ['mango', '🥭'], ['gate', '🚩']]) { const o = LAY[k]; if (o) c.fillText(ico, mx(o.x), mz(o.z) + 9); }
  c.font = 'bold 15px sans-serif'; c.lineWidth = 4; c.strokeStyle = 'rgba(40,24,10,.85)'; c.fillStyle = '#fff';
  for (const P of PLACES) { const [x, z] = P.at(); c.strokeText(P.n, mx(x), mz(z) + 28); c.fillText(P.n, mx(x), mz(z) + 28); }
  G.mapStamp = G.t;
}
const PLACES = [
  { n: 'My House', i: '🏠', k: 'house', at: () => [LAY.house.x, LAY.house.z] }, { n: 'Fields', i: '🌾', k: 'plot0', at: () => [LAY.fields[0][0], LAY.fields[0][1]] },
  { n: 'Tractor Shed', i: '🚜', k: 'veh_tractor', at: () => [LAY.garage.x, LAY.garage.z] }, { n: 'Dairy Shed', i: '🐄', k: 'pen', at: () => [LAY.dairy.x, LAY.dairy.z] },
  { n: 'Poultry Farm', i: '🐔', k: 'poultry', at: () => [LAY.poultry.x, LAY.poultry.z] }, { n: 'Milk Centre', i: '🥛', k: 'dairyShop', at: () => [LAY.dairyShop.x, LAY.dairyShop.z] },
  { n: 'Mandi', i: '⚖️', k: 'mandi', at: () => [LAY.mandi.x, LAY.mandi.z] }, { n: "Mohan's Stall", i: '🛒', k: 'stall', at: () => [LAY.stall.x, LAY.stall.z] },
  { n: 'Well', i: '🪣', k: 'well', at: () => [LAY.well.x, LAY.well.z] }, { n: 'Tube-well', i: '💧', k: 'tubewell', at: () => [LAY.tubewell.x, LAY.tubewell.z] },
  { n: 'Wood Yard', i: '🪓', k: 'wood', at: () => [LAY.wood.x, LAY.wood.z] }, { n: 'Quarry', i: '⛏️', k: 'quarry', at: () => [LAY.quarry.x, LAY.quarry.z] },
  { n: 'Pond', i: '🎣', k: 'jetty', at: () => [LAY.pond.x, LAY.pond.z] }, { n: 'Cricket', i: '🏏', k: 'cricket', at: () => [LAY.cricket.x, LAY.cricket.z] },
  { n: 'Mango Tree', i: '🥭', k: 'mango', at: () => [LAY.mango.x, LAY.mango.z] }, { n: 'Chaupal', i: '🌳', k: '', at: () => [LAY.chaupal.x, LAY.chaupal.z] },
];
const MINI = $('mini2'), mctx = MINI.getContext('2d');
function drawMini() {
  if (!G.mapStamp || G.t - G.mapStamp > 6) drawMapBase();
  const W = MINI.width = MINI.clientWidth * 2 || 220, c = mctx, f = veh || me, R = 34 * MS; c.save(); c.clearRect(0, 0, W, W); c.beginPath(); c.arc(W / 2, W / 2, W / 2, 0, 7); c.clip();
  c.translate(W / 2, W / 2); c.rotate(camS.yaw - PI); c.scale(W / (2 * R), W / (2 * R)); c.drawImage(MAPC, -mx(f.x), -mz(f.z));
  const dot = (x, z, col, r = 10) => { c.fillStyle = col; c.beginPath(); c.arc(mx(x) - mx(f.x), mz(z) - mz(f.z), r, 0, 7); c.fill(); };
  for (const v of VEH) if (v !== veh) dot(v.x, v.z, '#e83a2a', 9); for (const v of npcs) dot(v.x, v.z, '#ffffff', 6);
  if (guidePath && guidePath.length > 1) { c.strokeStyle = '#ffd21a'; c.lineWidth = 9; c.setLineDash([14, 10]); c.beginPath(); guidePath.forEach(([x, z], i) => i ? c.lineTo(mx(x) - mx(f.x), mz(z) - mz(f.z)) : c.moveTo(0, 0)); c.stroke(); c.setLineDash([]); }
  const t = questTarget(); if (t) { dot(t.x, t.z, '#ffd21a', 16); c.strokeStyle = '#3a2410'; c.lineWidth = 4; c.stroke(); }
  c.restore(); c.save(); c.translate(W / 2, W / 2); c.rotate(camS.yaw - PI - f.ry + PI); c.fillStyle = '#ffd21a'; c.strokeStyle = '#3a2410'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -14); c.lineTo(10, 10); c.lineTo(0, 4); c.lineTo(-10, 10); c.closePath(); c.fill(); c.stroke(); c.restore();
  if (t) { const dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz); if (d > R / MS * 0.9) { const a = Math.atan2(dz, dx) + (camS.yaw - PI), rr = W / 2 - 12; c.fillStyle = '#ffd21a'; c.beginPath(); c.arc(W / 2 + Math.cos(a) * rr, W / 2 + Math.sin(a) * rr, 9, 0, 7); c.fill(); } }
}
function openMap() {
  if (G.state !== 'play' || G.mini || build) return; drawMapBase(); const t = questTarget();
  openModal(`<h2>🗺️ ${S.name}</h2><div class="qrow cur">⭐ <b>YOUR TASK:</b> ${(G.step && G.step.tx) || ''}</div><p class="tip">🟡 you · ⭐ the task · yellow line = the way. Tap a place to walk there.</p><canvas id="bigMap" width="760" height="632" style="width:100%;border-radius:12px;border:3px solid #3a2410;touch-action:none"></canvas>
    <div class="places">${PLACES.map((P, i) => `<button data-p="${i}" class="${t && (t.k === P.k || (P.k === 'plot0' && t.plot !== undefined)) ? 'task' : ''}">${P.i} ${P.n}${t && (t.k === P.k || (P.k === 'plot0' && t.plot !== undefined)) ? ' ⭐' : ''}</button>`).join('')}</div><div class="row"><button class="btn small" id="cB">CLOSE</button></div>`);
  const cv = $('bigMap'), c = cv.getContext('2d'); c.drawImage(MAPC, 0, 0); const f = veh || me;
  if (guidePath && guidePath.length > 1) { c.strokeStyle = '#ffd21a'; c.lineWidth = 7; c.setLineDash([12, 8]); c.beginPath(); guidePath.forEach(([x, z], i) => i ? c.lineTo(mx(x), mz(z)) : c.moveTo(mx(f.x), mz(f.z))); c.stroke(); c.setLineDash([]); }
  c.fillStyle = '#ffd21a'; c.strokeStyle = '#3a2410'; c.lineWidth = 4; c.beginPath(); c.arc(mx(f.x), mz(f.z), 13, 0, 7); c.fill(); c.stroke();
  if (t) { c.font = '40px sans-serif'; c.textAlign = 'center'; c.fillText('⭐', mx(t.x), mz(t.z) - 12); }
  const go = (x, z) => { closeModal(); if (veh) { say(me, 'Get off the vehicle first 🙂', 1.6); return; } let bx = x, bz = z; for (let i = 0; i < 40 && !walkable(bx, bz); i++) { const a = i * 2.4, rr = 1 + i * 0.35; bx = x + Math.cos(a) * rr; bz = z + Math.sin(a) * rr; } walkTo(bx, bz); sfx('pop'); };
  cv.onclick = e => { const r = cv.getBoundingClientRect(); go((e.clientX - r.left) / r.width * MAPC.width / MS + BOUND.x0, (e.clientY - r.top) / r.height * MAPC.height / MS + BOUND.z0); };
  document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const P = PLACES[+b.dataset.p], T2 = allTargets().find(q => q.k === P.k); if (T2 && !veh) { closeModal(); goTo(T2); } else { const [x, z] = P.at(); go(x, z + 4); } });
  $('cB').onclick = () => { sfx('pop'); closeModal(); };
}

// ---------------- the game loop ----------------
function update(dt) {
  G.t += dt;
  if (G.state === 'play' || G.state === 'home') {
    updateMe(dt); updateMoti(dt); updateVillagers(dt); updateAnimals(dt); updateVehicles(dt); updateMango(dt); updateEvent(dt); updateGobar(dt); trackBike(dt);
    if ((G.f2 = (G.f2 || 0) + 1) % 15 === 0) { updateFields(false); if (G.state === 'play' && L.refreshOrders(S, now())) { questCard(); sfx('bell'); } questCard(); if (sel && sel.k.startsWith('plot') && G.f2 % 60 === 0) openBubble(sel); }
    if (G.state === 'play') { updateNear(); updatePathGuide(dt); updateGps(dt); updateCoins(dt); if (G.f2 % 3 === 0) drawMini(); if (G.f2 % 15 === 7) questCard(); }
    if (tapMark.visible) { tapMark.userData.t -= dt; tapMark.scale.setScalar(1 + Math.max(0, 0.8 - tapMark.userData.t) * 0.8); tapMark.material.opacity = clamp(tapMark.userData.t, 0, 1); if (tapMark.userData.t <= 0 || (!me.path.length && !me.moving)) tapMark.visible = false; }
    updateSays(dt); placeBubble(); updateHand(dt);
  }
  if (pondWater && pondWater.material.map) pondWater.material.map.offset.set(G.t * 0.01, G.t * 0.007);
  for (const f of flags) { const p = f.geometry.attributes.position; if (!f.userData.base) f.userData.base = p.array.slice(); const b = f.userData.base; for (let j = 0; j < p.count; j++) p.setZ(j, Math.sin(G.t * 5 - b[j * 3] * 3) * 0.12 * b[j * 3]); p.needsUpdate = true; }
  for (const g of G.grow) { g.t += dt / g.dur; const k = Math.min(1, g.t); g.m.scale.set(1, Math.max(0.02, k < 0.85 ? k / 0.85 : 1 + Math.sin((k - 0.85) / 0.15 * PI) * 0.06), 1); if (g.sc && Math.random() < dt * 8) puff(_p.set(g.x + rnd(-3, 3), rnd(0.3, 3), g.z + rnd(-3, 3)), 2, 0xe8d8b8, { size: 0.7, speed: 1.2, life: 0.8, grav: -0.4 }); if (k >= 1) { g.done = true; g.m.scale.set(1, 1, 1); if (g.sc) { scene.remove(g.sc); confetti(g.x, g.z, 40); sfx('fanfare', 0.05); } } }
  G.grow = G.grow.filter(g => !g.done);
  if (G.state === 'play' && !G.mini && Math.random() < dt * 0.2) sfx('chirp');
  saveT -= dt; if (saveT <= 0 && G.state === 'play') { saveT = 8; save(); }
}
// ---------------- screens ----------------
function setScreen(s) { $('home').classList.toggle('hidden', s !== 'home'); $('hud').classList.toggle('hidden', s !== 'hud'); }
function refreshHome() { $('homeCoins').textContent = S.coins.toLocaleString(); $('homeName').innerHTML = `${S.name.toUpperCase()}<small>Level ${L.level(S)} · ${L.population(S)} villagers · ${S.done.length}/${QUESTS.length} missions</small>`; }
function play() {
  closeModal(); setScreen('hud'); G.state = 'play'; camS.yaw = PI; camS.dist = 9; camS.pitch = 0.5;
  hudRes(); questCard(); musicBase = pick(['day', 'day2']); music(musicBase); drawMapBase();
  if (S.tutorial) { S.tutorial = 0; save(); const v = npcs.find(q => q.id === 'sarpanch'); setTimeout(() => { if (v) { v.x = me.x + 1.6; v.z = me.z - 2.2; v.stop(); v.t = 14; v.lookAtMe = 14; } openModal(`<div class="talk"><div class="face">👳</div><div><b>Sarpanch Ji</b> <span class="tip">Village Leader</span><p>Namaste, beta! Welcome home to <b>${S.name}</b>! 🙏 Your grandfather's house is here, the fields are wild and the well is broken. There is a tractor to drive, a Bullet to ride, a bullock cart race, bhangra at the chowk and empty plots where you can build and design your own houses and shops!</p><p class="tip">👆 The <b>card at the top</b> always tells you the <b>next step</b>. Press its big green button and your farmer goes there or does it. A <b>yellow arrow</b> at your feet always points the way. 🕹️ Or walk yourself with the joystick.</p></div></div><div class="row"><button class="btn green" id="cB">CHALO! LET'S GO!</button></div>`); $('cB').onclick = () => { sfx('pop'); closeModal(); }; sfx('talk', 0, { w: 'namaste', f0: 115, fk: 0.95 }); }, 700); }
}
function goHome() { closeModal(); endPlace(); endMini(); closeBubble(); if (veh) exitVeh(); G.state = 'home'; setScreen('home'); refreshHome(); music('title'); }
$('playB').onclick = () => { Audio.resume(); sfx('pop'); play(); };
$('newB').onclick = () => { sfx('pop'); openModal(`<h2>🌱 New Village?</h2><p>This starts again from the very beginning. Your current village (level ${L.level(S)}, ${S.buildings.length} buildings) will be lost.</p><div class="row"><button class="btn green" id="yB">START AGAIN</button><button class="btn small" id="cB">KEEP MY VILLAGE</button></div>`); $('yB').onclick = () => { sfx('pop'); S = L.newGame(); me.x = S.player.x; me.z = S.player.z; me.ry = S.player.ry; for (const [, m] of D.buildings) dyn.remove(m); D.buildings.clear(); syncWorld(); save(); closeModal(); refreshHome(); }; $('cB').onclick = () => { sfx('pop'); closeModal(); }; };
$('profB').onclick = () => { sfx('pop'); openProfile(); };
$('setB').onclick = () => { sfx('pop'); settings(); };
$('quitB').onclick = () => { sfx('pop'); endMini(); };
onAdDone(() => { curMusic = ''; if (PF.set.music) music(G.state === 'home' ? 'title' : musicBase); });
window.onAppPause = () => { if (G.state === 'play') save(); Music.stop(); curMusic = ''; Audio.suspend(); };
window.onAppResume = () => { Audio.resume(); if (PF.set.music) music(G.state === 'home' ? 'title' : musicBase); };
window.onBack = () => { if (G.inside) { leaveInside(false); return 'stay'; } if (G.design) { closeDesigner(false); return 'stay'; } if (modalOpen()) { closeModal(); for (const v of npcs) v.talking = false; return 'stay'; } if (G.mini) { endMini(); return 'stay'; } if (build) { endPlace(); return 'stay'; } if (veh) { exitVeh(); return 'stay'; } if (sel) { closeBubble(); return 'stay'; } if (G.state === 'play') { save(); goHome(); return 'stay'; } return 'exit'; };
document.addEventListener('pointerdown', () => { Audio.resume(); if (G.state === 'home') music('title'); }, { once: true });

// ---------------- boot ----------------
const t0 = performance.now();
const prog = {}; const showProg = () => { let a = 0, b = 0; for (const k in prog) { a += prog[k][0]; b += prog[k][1]; } if (b) $('loading').textContent = `🌾 Loading the village… ${Math.min(99, Math.round(a / b * 100))}%`; };
const SIZES = { 'anims1.glb': 3.4e6, 'anims2.glb': 3e6 };
const bin = n => loadBin('gaon/' + n + (n.endsWith('.glb') ? '.pak' : ''), (a, b) => { prog[n] = [a, b || SIZES[n] || 4e5]; showProg(); });
const loadImg = src => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
if (PF.set.music && !Q.get('fast')) { try { Audio.resume(); Music.play('title'); curMusic = 'title'; } catch (e) { /* needs a tap */ } }
(async () => {
  const [natBuf, , , , meta] = await Promise.all([loadBin('nature.glb.pak'), loadTextures('gaon/tex/'), H.loadHumans(bin), A.loadAnimals(bin), fetch('gaon/trees/trees.json').then(r => r.json())]);
  const N = (await new GLTFLoader().parseAsync(natBuf, '')).scene.getObjectByName('nature'); setKits(new THREE.Group(), N);
  const texs = {}; await Promise.all(Object.keys(meta).map(async k => { const im = await loadImg(`gaon/trees/${k}.webp`); if (!im) return; const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 4; texs[k] = t; }));
  { const mr = Math.random; let sd = 24681; Math.random = () => (sd = sd * 16807 % 2147483647) / 2147483647; try { buildVillage(); buildFun(); } finally { Math.random = mr; } }   // the same village every time it loads
  relocateBuildings(); makeFields(); makeVehicles(); setupTargets(); setupFunTargets(); makePlayer(); syncWorld(); makeVillagers();
  moti = new Walker(A.animal('dog'), me.x + 2, me.z + 1.5, 6.5); moti.a.play('idle');
  plantTrees(texs, meta); makeCoins(); syncPlotSigns(); rebuildGrid();
  { const g = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 6, 0, PI * 2, 0, PI / 2), texMat('soil', 0x9a7a5a)); g.scale.y = 0.35; g.visible = false; scene.add(g); trea.mound = g; }
  $('says').appendChild(ring);
  try { renderer.compile(scene, cam); } catch (e) { /* not needed */ }
  setScreen('home'); refreshHome(); $('loading').classList.add('hidden'); G.state = 'home';
  Music.warm(['title', 'day']);
  setTimeout(() => $('studio').classList.add('gone'), Q.get('fast') ? 0 : Math.max(1200, 2800 - (performance.now() - t0)));
  startLoop({ update, camera, active: () => G.state === 'play', frozen: () => G.state === 'load' });
  if (Q.get('play')) play();
})().catch(e => { $('loading').textContent = '⚠️ ' + e.message; console.error(e); });
window.__busy = () => !!job || jobs.length > 0; window.__S = () => S; window.__G = G; window.__L = L; window.__me = () => me; window.__tap = tap; window.__T = () => allTargets(); window.__open = k => { const t = allTargets().find(q => q.k === k); if (t) openBubble(t); return !!t; }; window.__camS = camS; window.__ev = k => startEvent(k); window.__fun = { goInside, startFishing, startCricket, startBhangra, startRace, startTochan, startUple, collectGobar, openDesigner, buildOnPlot, freePlots, drawDesigner };
window.__dbg = { vehBlocked, colliders, buildingRects }; window.__veh = () => ({ VEH, veh, enterVeh, exitVeh, setImpl, DRV, FIELDS }); window.__walk = walkTo; window.__qt = () => questTarget();
window.__place = (id, x, z, rot = 0) => { startPlace(id); build.fx = x; build.fz = z; build.rot = rot; placeGhost(); };
