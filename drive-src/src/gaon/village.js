// APNA GAON – the village map, version 2: a real north-Indian village. Dirt lanes with tyre tracks between mud huts and
// brick houses, a chaupal under the big tree, a temple, the kirana and the mandi on the pakka road, big fields with
// bunds and a tube-well, a dairy shed with cattle, a poultry farm, the pond. Photo textures (Poly Haven, CC0) and
// photo-real trees drawn as impostors (8 views baked from Poly Haven trees). Also: the walking grid (A* paths).
import * as THREE from 'three';
const PI = Math.PI;
// ---------------- the layout, version 3: a planned village (metres; +x east, +z south) ----------------
// The pakka main road runs along the south; the main street goes north from the gate through the bazaar to the chowk
// (the square with the big banyan tree), on to the temple and the gurudwara, the canal and the fields. Three lanes cross
// it with numbered house plots on both sides. East: the dairy, the poultry farm, the tractor shed. West: the pond, the
// cricket ground, the mandi.
export const BOUND = { x0: -128, x1: 128, z0: -116, z1: 84 };
const F0 = [[-32, -72], [0, -72], [32, -72], [-32, -96], [0, -96], [32, -96]];
export const LAY = {
  chaupal: { x: 0, z: 10 }, bigTree: { x: -3, z: 7 }, well: { x: 7, z: 3.5, at: [7, 6.2] },
  temple: { x: -11, z: -44 }, gurudwara: { x: 11, z: -44 }, school: { x: -74, z: -44 }, peacock: { x: -104, z: -30 },
  house: { x: -22, z: 19, door: [-22, 13.2] }, mango: { x: -35, z: 19, at: [-35, 22.6] },
  stall: { x: 9.5, z: 49, at: [5.6, 49] }, kirana: { x: -9.5, z: 49 }, dairyShop: { x: -9.5, z: 58, at: [-5.2, 58] },
  mandi: { x: -108, z: 62, at: [-108, 67.5] },
  dairy: { x: 110, z: 25, w: 22, d: 13 }, poultry: { x: 110, z: -5, w: 20, d: 9, at: [110, 1] }, pen: { x: 110, z: 25, w: 22, d: 13 },
  garage: { x: 110, z: -44, tractor: [102, -34], cart: [114, -34] },
  pond: { x: -108, z: 10, r: 13, ghat: [-95.4, 10] }, jetty: { x: -102, z: 0, at: [-102, 3.4] },
  cricket: { x: -108, z: 42, bat: [-115.4, 42], bowl: [-100.5, 42] },
  tubewell: { x: 56, z: -68, at: [56, -64.6] }, canal: { z: -56 },
  fields: F0, fieldW: 28, fieldD: 18,
  wood: { x: -70, z: -72, at: [-70, -68.5] }, quarry: { x: -70, z: -98, at: [-70, -93] },
  gate: { x: 0, z: 64 },
};
export const ROADS = [
  { pts: [[-128, 74], [128, 74]], w: 9, pakka: 1 }, { pts: [[0, 74], [0, -54]], w: 8, pakka: 1 },
  { pts: [[-88, -20], [88, -20]], w: 6 }, { pts: [[-128, 10], [128, 10]], w: 6 }, { pts: [[-88, 40], [88, 40]], w: 6 },
  { pts: [[-88, -54], [-88, 74]], w: 5 }, { pts: [[88, -54], [88, 74]], w: 5 }, { pts: [[-88, -54], [88, -54]], w: 4 },
  { pts: [[-60, -60], [64, -60]], w: 4 }, { pts: [[-16, -60], [-16, -108]], w: 4 }, { pts: [[16, -60], [16, -108]], w: 4 }, { pts: [[-60, -84], [64, -84]], w: 4 },
  { pts: [[-60, -60], [-60, -100]], w: 4 }, { pts: [[88, -44], [100, -44]], w: 5 }, { pts: [[-108, 40], [-108, 74]], w: 4 },
];
// building plots: homes along the lanes (12 x 12), shops along the bazaar (9 x 9), big plots in the north (16 x 14)
export const PLOTS = [];
{ let n = 0; const xs = [22, 35, 48, 61, 74];
  for (const [z, rot] of [[-29, 0], [-11, 2], [1, 0], [19, 2], [31, 0], [49, 2]]) for (const sx of [-1, 1]) for (const x of xs) PLOTS.push({ id: 'h' + (++n), kind: 'home', x: sx * x, z, rot, w: 12, d: 12 });
  n = 0; for (const z of [-9, 30, 49, 58]) for (const sx of [-1, 1]) PLOTS.push({ id: 's' + (++n), kind: 'shop', x: sx * 9.5, z, rot: sx < 0 ? 3 : 1, w: 9, d: 9 });
  n = 0; for (const x of [-50, -30, 30, 50]) PLOTS.push({ id: 'b' + (++n), kind: 'big', x, z: -44, rot: 2, w: 16, d: 14 }); }
// plots the village already uses (its own houses, your home, the mango garden, Mohan's stall, the kirana, the milk centre)
export const TAKEN = new Set(['s5', 's6', 's7']);   // set again in buildVillage once the village houses stand
const rect = (x0, z0, x1, z1, why) => ({ x0, z0, x1, z1, why });
export const around = (x, z, w, d, why) => rect(x - w / 2, z - d / 2, x + w / 2, z + d / 2, why);
// where the player may not build: roads, fields, the fixed places (the village houses add themselves)
export const BLOCKED = [];
function roadRects() { for (const r of ROADS) for (let i = 0; i < r.pts.length - 1; i++) { const [a, b] = [r.pts[i], r.pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 3); for (let k = 0; k <= n; k++) { const t = k / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; BLOCKED.push(around(x, z, r.w + 1, r.w + 1, 'On the road')); } } }
roadRects();
LAY.fields.forEach(([x, z]) => BLOCKED.push(around(x, z, LAY.fieldW + 2, LAY.fieldD + 2, 'On the fields')));
for (const [k, w, d, why] of [['chaupal', 24, 24, 'The chowk'], ['temple', 10, 10, 'The temple'], ['gurudwara', 10, 10, 'The gurudwara'], ['well', 5, 5, 'The well'], ['mandi', 20, 12, 'The mandi'], ['tubewell', 8, 8, 'The tube-well'], ['wood', 9, 7, 'The wood yard'], ['quarry', 12, 10, 'The quarry'], ['school', 16, 14, 'The tree school'], ['garage', 16, 14, 'The tractor shed'], ['gate', 14, 4, 'The village gate'], ['peacock', 8, 8, "The peacock's garden"]]) BLOCKED.push(around(LAY[k].x, LAY[k].z, w, d, why));
BLOCKED.push(around(LAY.dairy.x, LAY.dairy.z, LAY.dairy.w + 6, LAY.dairy.d + 6, 'The dairy farm'), around(LAY.poultry.x, LAY.poultry.z, LAY.poultry.w + 6, LAY.poultry.d + 6, 'The poultry farm'), around(LAY.pond.x, LAY.pond.z, 2 * LAY.pond.r + 6, 2 * LAY.pond.r + 6, 'The pond'), around(LAY.cricket.x, LAY.cricket.z, 22, 14, 'The cricket ground'), rect(-128, LAY.canal.z - 2, 128, LAY.canal.z + 2, 'The canal'));

// ---------------- textures (Poly Haven, CC0) ----------------
const TL = new THREE.TextureLoader(), TEX = {};
export function loadTextures(base = 'gaon/tex/') {
  const names = ['grass', 'grass2', 'road', 'dirt', 'soil', 'dry', 'mud', 'mud2', 'plaster', 'plaster2', 'brick', 'brick2', 'thatch', 'tiles', 'wood', 'bark', 'stone'];
  return Promise.all(names.flatMap(n => ['d', 'n'].map(s => TL.loadAsync(`${base}${n}_${s}.jpg`).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; if (s === 'd') t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; (TEX[n] = TEX[n] || {})[s] = t; }).catch(() => {}))));
}
const mats = new Map();
// a material for a texture, coloured, with its scale in metres per repeat (geometry UVs are in metres)
export function texMat(name, col = 0xffffff, o = {}) {
  const k = name + col + JSON.stringify(o); let m = mats.get(k); if (m) return m;
  const T = TEX[name] || {}; m = new THREE.MeshLambertMaterial({ map: T.d || null, normalMap: o.flatNormal ? null : T.n || null, color: col, side: o.side || THREE.FrontSide, transparent: !!o.transparent, alphaMap: o.alphaMap || null, depthWrite: o.transparent ? false : true });
  if (o.normalScale && m.normalMap) m.normalScale = new THREE.Vector2(o.normalScale, o.normalScale);
  mats.set(k, m); return m;
}
const plain = (col, side) => { const k = 'p' + col + side; let m = mats.get(k); if (!m) { m = new THREE.MeshLambertMaterial({ color: col, side: side || THREE.FrontSide }); mats.set(k, m); } return m; };
// a box whose UVs are in metres (scale u), so textures keep their real size on any wall
function mbox(w, h, d, u = 1) { const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const j = f * 4 + i; uv.setXY(j, uv.getX(j) * dims[f][0] / u, uv.getY(j) * dims[f][1] / u); } return g; }
function M(g, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; return m; }
// a gable roof: two sloping planes (UVs in metres) and two triangular gable ends
function gableRoof(w, d, h, ov, mat, endMat) {
  const g = new THREE.Group(), W = w / 2 + ov, D = d / 2 + ov, ye = -ov * h / (w / 2), sl = Math.hypot(W, h - ye);
  const pos = [-W, ye, -D, -W, ye, D, 0, h, D, 0, h, -D, W, ye, D, W, ye, -D, 0, h, -D, 0, h, D], uv = [0, 0, 2 * D, 0, 2 * D, sl, 0, sl, 0, 0, 2 * D, 0, 2 * D, sl, 0, sl];
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); geo.computeVertexNormals();
  g.add(M(geo, mat));
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0, 0, h, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, w, 0, w / 2, h], 2)); tri.computeVertexNormals();
  for (const sd of [-1, 1]) { const t = M(tri, endMat); t.position.z = sd * d / 2; t.rotation.y = sd > 0 ? 0 : PI; g.add(t); }
  return g;
}
// a pyramid (hip) roof for round-ish huts
function hipRoof(w, d, h, ov, mat) { const g = new THREE.ConeGeometry(1, 1, 4, 1, true); g.rotateY(PI / 4); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w + d), uv.getY(i) * h * 1.6); const m = M(g, mat); m.scale.set((w / 2 + ov) * Math.SQRT2, h, (d / 2 + ov) * Math.SQRT2); m.position.y = h / 2; mat.side = THREE.DoubleSide; return m; }

// ---------------- houses ----------------
let R = 7; const rr = (a, b) => a + ((R = (R * 16807) % 2147483647) / 2147483647) * (b - a), rpick = a => a[Math.floor(rr(0, a.length))];
export function setSeed(s) { R = s; }
const MUDCOL = [0xd8b88a, 0xc8a070, 0xe8d0a8, 0xb88a5a, 0xf0e4cc], BAND = [0x8a3a22, 0x6a4a3a, 0x3a5a8a, 0x8a5a3a], DOOR = [0x4a3a2a, 0x2a5a8a, 0x3a6a3a, 0x7a3a2a, 0x5a5a5a];
// a kachcha mud hut: plastered walls with a coloured band at the bottom, a thatched or tiled roof, a wooden door,
// small windows, sometimes a verandah of poles, dung cakes drying on the wall, a charpai and a haystack outside
export function mudHut(v = {}) {
  const w = v.w || rr(4.2, 6), d = v.d || rr(3.6, 4.8), h = 2.5, g = new THREE.Group(), col = rpick(MUDCOL), mud = texMat(rr(0, 1) < 0.6 ? 'mud' : 'mud2', col);
  g.add(M(mbox(w + 0.3, 0.3, d + 0.3), texMat('mud', 0xb89a70), 0, 0.15, 0));   // plinth
  g.add(M(mbox(w, h, d), mud, 0, 0.3 + h / 2, 0));
  g.add(M(mbox(w + 0.02, 0.55, d + 0.02), texMat('plaster2', rpick(BAND)), 0, 0.3 + 0.27, 0));   // the geru band
  g.add(M(new THREE.PlaneGeometry(0.95, 1.85), plain(rpick(DOOR)), 0, 0.3 + 0.93, d / 2 + 0.012));
  g.add(M(mbox(1.15, 0.12, 0.1), texMat('wood', 0x8a6a4a), 0, 0.3 + 1.9, d / 2 + 0.03));
  for (const sx of [-1, 1]) if (w > 4.6) { g.add(M(new THREE.PlaneGeometry(0.55, 0.5), plain(0x1a1410), sx * w * 0.3, 1.6, d / 2 + 0.012)); g.add(M(mbox(0.65, 0.08, 0.08), texMat('wood', 0x8a6a4a), sx * w * 0.3, 1.88, d / 2 + 0.04)); }
  const thatch = rr(0, 1) < 0.65, rh = thatch ? rr(1.4, 1.9) : 1.2;
  const roof = thatch ? (rr(0, 1) < 0.5 ? gableRoof(w, d, rh, 0.55, texMat('thatch', 0xe8d0a0, { side: THREE.DoubleSide }), mud) : hipRoof(w, d, rh, 0.55, texMat('thatch', 0xe8d0a0, { side: THREE.DoubleSide }))) : gableRoof(w, d, rh, 0.4, texMat('tiles', 0xd88a6a, { side: THREE.DoubleSide }), mud);
  roof.position.y = 0.3 + h; g.add(roof);
  if (rr(0, 1) < 0.5) { for (const sx of [-1, 1]) g.add(M(new THREE.CylinderGeometry(0.07, 0.08, 2.2, 6), texMat('bark', 0x8a7a6a), sx * (w / 2 - 0.2), 1.1, d / 2 + 1.5)); const vr = new THREE.PlaneGeometry(w + 0.4, 1.8); vr.rotateX(-PI / 2 + 0.22); const uv = vr.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w + 0.4) / 2, uv.getY(i) * 0.9); g.add(M(vr, texMat('thatch', 0xd8c090, { side: THREE.DoubleSide }), 0, 2.35, d / 2 + 0.95)); }
  if (rr(0, 1) < 0.55) { const side = rr(0, 1) < 0.5 ? -1 : 1, cakes = new THREE.CylinderGeometry(0.13, 0.13, 0.04, 9); cakes.rotateZ(PI / 2); for (let i = 0; i < 14; i++) g.add(M(cakes, plain(0x6a4a2a), side * (w / 2 + 0.03), 0.9 + (i % 3) * 0.32, -d / 2 + 0.5 + Math.floor(i / 3) * 0.34 + (i % 3) * 0.08, 0, 0, 0)); }
  g.userData.size = [w + 1, d + (g.children.length > 12 ? 3.2 : 1.2)]; return g;
}
// a pakka brick house: brick or painted plaster walls, a flat roof with a parapet, a black water tank, stairs at the side
export function brickHouse(v = {}) {
  const w = v.w || rr(6, 8.5), d = v.d || rr(5, 6.5), h = 3.0, g = new THREE.Group(), painted = rr(0, 1) < 0.5, wall = painted ? texMat('plaster', rpick([0xf8e8c8, 0xd8e8f8, 0xf8d8d8, 0xd8f0d8, 0xf8f0a8])) : texMat(rr(0, 1) < 0.6 ? 'brick' : 'brick2', 0xffffff);
  g.add(M(mbox(w + 0.4, 0.4, d + 0.4), texMat('stone', 0xc8c0b0), 0, 0.2, 0));
  g.add(M(mbox(w, h, d), wall, 0, 0.4 + h / 2, 0));
  g.add(M(mbox(w + 0.3, 0.2, d + 0.3), texMat('stone', 0xb8b0a8), 0, 0.4 + h + 0.1, 0));
  for (const [x, z, ww, dd] of [[0, d / 2 + 0.1, w + 0.3, 0.12], [0, -d / 2 - 0.1, w + 0.3, 0.12], [w / 2 + 0.1, 0, 0.12, d + 0.3], [-w / 2 - 0.1, 0, 0.12, d + 0.3]]) g.add(M(mbox(ww, 0.75, dd), wall, x, 0.4 + h + 0.55, z));
  g.add(M(new THREE.PlaneGeometry(1.1, 2.1), plain(rpick(DOOR)), -w * 0.18, 0.4 + 1.05, d / 2 + 0.012));
  for (const sx of [-1, 1]) for (const sx2 of [sx * w * 0.3 + 0.9]) { void sx2; }
  g.add(M(new THREE.PlaneGeometry(1.1, 0.9), plain(0x1a2a3a), w * 0.25, 0.4 + 1.6, d / 2 + 0.012)); g.add(M(mbox(1.3, 0.1, 0.2), texMat('stone', 0xd8d0c8), w * 0.25, 0.4 + 2.15, d / 2 + 0.1));
  for (let i = 0; i < 6; i++) g.add(M(mbox(0.3, 0.06, 0.9), texMat('stone', 0xb8b0a8), w / 2 + 0.6 - i * 0.0, 0.5 + i * 0.5, -d / 2 + 0.6 + i * 0.6, 0, -0.0)), g.add(M(mbox(0.9, 0.5 * (i + 1), 0.6), wall, w / 2 + 0.5, 0.25 * (i + 1), -d / 2 + 0.6 + i * 0.6));
  if (rr(0, 1) < 0.8) { const t = M(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 14), plain(0x1a1a1a), -w * 0.25, 0.4 + h + 0.95, -d * 0.2); g.add(t); }
  g.userData.size = [w + 2.4, d + 1.2]; return g;
}
// ---------------- props ----------------
export function charpai() { const g = new THREE.Group(), wd = texMat('wood', 0x8a6040); for (const [x, z] of [[-0.9, -0.42], [0.9, -0.42], [-0.9, 0.42], [0.9, 0.42]]) g.add(M(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 6), wd, x, 0.25, z)); for (const z of [-0.45, 0.45]) g.add(M(mbox(1.95, 0.07, 0.07), wd, 0, 0.5, z)); for (const x of [-0.95, 0.95]) g.add(M(mbox(0.07, 0.07, 0.95), wd, x, 0.5, 0)); const net = M(new THREE.PlaneGeometry(1.85, 0.86), texMat('thatch', 0xf0e0b8, { side: THREE.DoubleSide }), 0, 0.5, 0, 0, -PI / 2); g.add(net); return g; }
export function haystack(s = 1) { const g = new THREE.Group(), m = texMat('thatch', 0xf0d890, { side: THREE.DoubleSide }); const b = new THREE.CylinderGeometry(1.1 * s, 1.3 * s, 1.6 * s, 14, 1, true); const uv = b.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6 * s, uv.getY(i) * 1.6 * s); g.add(M(b, m, 0, 0.8 * s, 0)); const c = new THREE.ConeGeometry(1.15 * s, 1.5 * s, 14, 1, true); const cu = c.attributes.uv; for (let i = 0; i < cu.count; i++) cu.setXY(i, cu.getX(i) * 6 * s, cu.getY(i) * 1.5 * s); g.add(M(c, m, 0, 1.6 * s + 0.75 * s, 0)); return g; }
export function strawStack(w = 3, d = 2) { const g = new THREE.Group(), m = texMat('thatch', 0xf0d890); g.add(M(mbox(w, 1.2, d, 1), m, 0, 0.6, 0)); return g; }
export function wallLow(len, mat) { return M(mbox(len, 1.1, 0.3), mat || texMat('mud', 0xc8a070), 0, 0.55, 0); }
export function pole(h = 7) { const g = new THREE.Group(); g.add(M(new THREE.CylinderGeometry(0.1, 0.14, h, 8), texMat('stone', 0xb8b8b0), 0, h / 2, 0)); g.add(M(mbox(1.4, 0.1, 0.1), plain(0x6a6a6a), 0, h - 0.3, 0)); return g; }
// corrugated tin sheets, a little rusty
let _tin = null; function tinTex() { if (_tin) return _tin; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); for (let i = 0; i < 256; i++) { const k = 0.5 + 0.5 * Math.sin(i / 256 * 16 * PI * 2); x.fillStyle = `rgb(${150 + k * 70 | 0},${152 + k * 70 | 0},${156 + k * 70 | 0})`; x.fillRect(i, 0, 1, 256); }
  for (let i = 0; i < 70; i++) { const r = 4 + Math.random() * 22, gx = Math.random() * 256, gy = Math.random() * 256, g = x.createRadialGradient(gx, gy, 0, gx, gy, r); g.addColorStop(0, 'rgba(140,70,30,0.55)'); g.addColorStop(1, 'rgba(140,70,30,0)'); x.fillStyle = g; x.fillRect(gx - r, gy - r, 2 * r, 2 * r); }
  x.fillStyle = 'rgba(60,40,30,0.5)'; for (let y = 64; y < 256; y += 64) x.fillRect(0, y, 256, 2);
  _tin = new THREE.CanvasTexture(c); _tin.wrapS = _tin.wrapT = THREE.RepeatWrapping; _tin.colorSpace = THREE.SRGBColorSpace; _tin.anisotropy = 4; return _tin; }
export function tinShed(w, d, h = 3.2, col = 0x8a9aa8) { const g = new THREE.Group(), post = texMat('wood', 0x7a5a3a); for (let x = -w / 2; x <= w / 2 + 0.01; x += w / Math.max(1, Math.round(w / 4))) for (const z of [-d / 2, d / 2]) g.add(M(new THREE.CylinderGeometry(0.1, 0.12, h, 6), post, x, h / 2, z)); const r = new THREE.PlaneGeometry(w + 1, d + 1.4, 16, 1); const p = r.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9) * 0.04); r.computeVertexNormals(); { const uv = r.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w + 1) / 2.4, uv.getY(i) * (d + 1.4) / 2.4); }
  const m = M(r, new THREE.MeshLambertMaterial({ map: tinTex(), color: col, side: THREE.DoubleSide }), 0, h + 0.2, 0, 0, -PI / 2 + 0.08); g.add(m); return g; }
// ---------------- trees: photo-real impostors (8 views; the two nearest blend) ----------------
export function treeLayer(name, tex, meta, list, fogRef) {
  const geo = new THREE.PlaneGeometry(1, 1), mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, camPos: { value: new THREE.Vector3() }, tint: { value: new THREE.Color(1, 1, 1) }, fogColor: { value: new THREE.Color() }, fogNear: { value: 100 }, fogFar: { value: 300 } },
    vertexShader: `uniform vec3 camPos; varying vec2 vA; varying vec2 vB; varying float vK; varying float vD;
      void main() { vec3 ip = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz; float s = length(instanceMatrix[0].xyz);
        vec2 d = camPos.xz - ip.xz; float ang = atan(d.x, d.y); float f = ang / 0.7853982; float fi = floor(f); vK = f - fi;
        float i0 = mod(fi + 8.0, 8.0), i1 = mod(fi + 9.0, 8.0); vec3 right = normalize(vec3(d.y, 0.0, -d.x));
        vec3 wp = ip + right * position.x * s + vec3(0.0, position.y * s, 0.0);
        vec2 u = position.xy + 0.5;
        vA = vec2((mod(i0, 4.0) + u.x) / 4.0, (1.0 - floor(i0 / 4.0)) * 0.5 + u.y * 0.5); vB = vec2((mod(i1, 4.0) + u.x) / 4.0, (1.0 - floor(i1 / 4.0)) * 0.5 + u.y * 0.5);
        vec4 mv = viewMatrix * vec4(wp, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 tint; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying vec2 vA; varying vec2 vB; varying float vK; varying float vD;
      void main() { vec4 a = texture2D(map, vA), b = texture2D(map, vB); vec4 c = mix(a, b, smoothstep(0.25, 0.75, vK)); if (c.a < 0.45) discard; vec3 col = c.rgb * tint; col = mix(col, fogColor, smoothstep(fogNear, fogFar, vD)); gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>

      }`,
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  const im = new THREE.InstancedMesh(geo, mat, list.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  list.forEach(([x, z, sc], i) => { const s = (meta.half * 2) * sc; m4.compose(new THREE.Vector3(x, meta.h / 2 * sc, z), q, new THREE.Vector3(s, s, s)); im.setMatrixAt(i, m4); });
  im.frustumCulled = false; im.onBeforeRender = (r, sc2, cam) => { mat.uniforms.camPos.value.copy(cam.position); if (fogRef.fog) { mat.uniforms.fogColor.value.copy(fogRef.fog.color); mat.uniforms.fogNear.value = fogRef.fog.near; mat.uniforms.fogFar.value = fogRef.fog.far; } };
  im.userData.name = name; return im;
}
// soft round shadows under trees (one draw call)
export function blobs(list) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-PI / 2); const im = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }), list.length), m4 = new THREE.Matrix4(); list.forEach(([x2, z, r], i) => { m4.compose(new THREE.Vector3(x2 + r * 0.25, 0.04, z + r * 0.2), new THREE.Quaternion(), new THREE.Vector3(r * 2.4, 1, r * 2)); im.setMatrixAt(i, m4); }); im.renderOrder = 1; return im; }

// ---------------- ground and roads ----------------
export function terrain() {
  const g = new THREE.PlaneGeometry(600, 520, 150, 130), p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color(), A = new THREE.Color(0xf4fff0), B = new THREE.Color(0xffffe0), Dk = new THREE.Color(0xffd8a0);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = -p.getY(i), out = Math.max(Math.abs(x) - 134, z - 90, -122 - z, 0), n = 0.5 + 0.5 * Math.sin(x * 0.05 + 1.3) * Math.cos(z * 0.043);
    p.setZ(i, out > 0 ? Math.min(30, out * out * 0.01) * (0.5 + n) + Math.sin(x * 0.04) * Math.min(out, 12) * 0.3 : 0);
    const core = Math.max(0, 1 - Math.hypot(x * 0.7, (z - 10) * 1.0) / 80), dry = Math.max(0, Math.sin(x * 0.07 + 2) * Math.sin(z * 0.06) + 0.25 * Math.sin(x * 0.31 + z * 0.17)); col.copy(A).lerp(B, n * 0.6).lerp(Dk, Math.min(0.85, dry * 0.7 + core * 0.55)); c.set([col.r, col.g, col.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); g.rotateX(-PI / 2);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 600 / 6, uv.getY(i) * 520 / 6);
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: (TEX.grass || {}).d, normalMap: (TEX.grass || {}).n, vertexColors: true })); m.receiveShadow = true; return m;
}
// a road: a ribbon along a polyline with UVs in metres and soft edges that fade into the grass
const edgeAlpha = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 4; const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, '#000'); gr.addColorStop(0.18, '#fff'); gr.addColorStop(0.82, '#fff'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, 64, 4); const t = new THREE.CanvasTexture(c); return t; })();
export function roadMesh(r, y = 0.03) {
  const pts = r.pts, pos = [], uvs = [], idx = []; let L = 0, k = 0;
  const dense = []; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)); for (let j = 0; j < n; j++) dense.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); } dense.push(pts[pts.length - 1]);
  for (let i = 0; i < dense.length; i++) { const p = dense[i], q = dense[Math.min(i + 1, dense.length - 1)], o = dense[Math.max(i - 1, 0)], dx = q[0] - o[0], dz = q[1] - o[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, wob = r.pakka ? 0 : Math.sin(i * 1.7) * 0.25; if (i) L += Math.hypot(p[0] - dense[i - 1][0], p[1] - dense[i - 1][1]);
    for (const s of [-1, 1]) { pos.push(p[0] + nx * s * (r.w / 2 + wob), y, p[1] + nz * s * (r.w / 2 + wob)); uvs.push((s + 1) / 2 * r.w / 4, L / 4); } if (i) { idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } k += 2; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
  const uv2 = new Float32Array(uvs.length); for (let i = 0; i < uvs.length; i += 2) { uv2[i] = (i / 2) % 2; uv2[i + 1] = 0; } g.setAttribute('uv1', new THREE.BufferAttribute(uv2, 2));
  const mat = r.pakka ? new THREE.MeshLambertMaterial({ color: 0x9a9898, map: (TEX.stone || {}).d, transparent: true, alphaMap: edgeAlpha, depthWrite: false }) : new THREE.MeshLambertMaterial({ map: (TEX.road || {}).d, normalMap: (TEX.road || {}).n, color: 0xffffff, transparent: true, alphaMap: edgeAlpha, depthWrite: false });
  mat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uv1; varying vec2 vE;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvE = uv1;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vE;').replace('#include <alphamap_fragment>', 'diffuseColor.a *= smoothstep(0.0, 0.16, vE.x) * smoothstep(1.0, 0.84, vE.x);'); };
  mat.customProgramCacheKey = () => 'road';
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 1; return m;
}

// ---------------- the walking grid (1 m cells): A* with straight-line shortcuts ----------------
const GX0 = BOUND.x0 - 2, GZ0 = BOUND.z0 - 2, GW = Math.ceil(BOUND.x1 - BOUND.x0) + 4, GD = Math.ceil(BOUND.z1 - BOUND.z0) + 4;
export const grid = new Uint8Array(GW * GD);
const cell = (x, z) => [Math.floor(x - GX0), Math.floor(z - GZ0)];
export function markGrid(colls) {
  grid.fill(0);
  for (let j = 0; j < GD; j++) for (let i = 0; i < GW; i++) { const x = GX0 + i + 0.5, z = GZ0 + j + 0.5; if (x < BOUND.x0 + 0.5 || x > BOUND.x1 - 0.5 || z < BOUND.z0 + 0.5 || z > BOUND.z1 - 0.5) grid[j * GW + i] = 1; }
  for (const c of colls) { const x0 = c.r !== undefined ? c.x - c.r : c.x0, x1 = c.r !== undefined ? c.x + c.r : c.x1, z0 = c.r !== undefined ? c.z - c.r : c.z0, z1 = c.r !== undefined ? c.z + c.r : c.z1; for (let j = Math.max(0, Math.floor(z0 - 0.4 - GZ0)); j <= Math.min(GD - 1, Math.floor(z1 + 0.4 - GZ0)); j++) for (let i = Math.max(0, Math.floor(x0 - 0.4 - GX0)); i <= Math.min(GW - 1, Math.floor(x1 + 0.4 - GX0)); i++) { const x = GX0 + i + 0.5, z = GZ0 + j + 0.5; if (c.r !== undefined ? Math.hypot(x - c.x, z - c.z) < c.r + 0.35 : x > c.x0 - 0.35 && x < c.x1 + 0.35 && z > c.z0 - 0.35 && z < c.z1 + 0.35) grid[j * GW + i] = 1; } }
}
const free = (i, j) => i >= 0 && j >= 0 && i < GW && j < GD && !grid[j * GW + i];
export const walkable = (x, z) => { const [i, j] = cell(x, z); return free(i, j); };
function nearestFree(i, j) { if (free(i, j)) return [i, j]; for (let r = 1; r < 14; r++) for (let a = -r; a <= r; a++) for (const [di, dj] of [[a, -r], [a, r], [-r, a], [r, a]]) if (free(i + di, j + dj)) return [i + di, j + dj]; return [i, j]; }
function los(x0, z0, x1, z1) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d * 2); for (let k = 1; k < n; k++) { const t = k / n; if (!walkable(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false; } return true; }
// a small binary heap keeps A* fast on the big map
export function findPath(x0, z0, x1, z1) {
  if (los(x0, z0, x1, z1) && walkable(x1, z1)) return [[x1, z1]];
  const [si, sj] = nearestFree(...cell(x0, z0)), [ti, tj] = nearestFree(...cell(x1, z1)), N = GW * GD, g = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  const hv = (i, j) => { const dx = Math.abs(i - ti), dz = Math.abs(j - tj); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  const H = [], push = (f, n) => { H.push([f, n]); let i = H.length - 1; while (i) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } }, pop = () => { const top = H[0], last = H.pop(); if (H.length) { H[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < H.length && H[l][0] < H[m][0]) m = l; if (r < H.length && H[r][0] < H[m][0]) m = r; if (m === i) break; [H[m], H[i]] = [H[i], H[m]]; i = m; } } return top; };
  const s = sj * GW + si, t = tj * GW + ti; g[s] = 0; push(hv(si, sj), s); let it = 0;
  while (H.length && it++ < 40000) { const [, c] = pop(); if (done[c]) continue; done[c] = 1; if (c === t) break; const ci = c % GW, cj = (c - ci) / GW;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const ni = ci + di, nj = cj + dj; if (!free(ni, nj) || (di && dj && (!free(ci + di, cj) || !free(ci, cj + dj)))) continue; const n = nj * GW + ni, ng = g[c] + (di && dj ? 1.414 : 1); if (ng < g[n]) { g[n] = ng; from[n] = c; push(ng + hv(ni, nj), n); } } }
  if (from[t] < 0 && t !== s) return [[x1, z1]];
  const pts = []; for (let c = t; c !== s && c >= 0; c = from[c]) { const i = c % GW, j = (c - i) / GW; pts.unshift([GX0 + i + 0.5, GZ0 + j + 0.5]); }
  pts.push([x1, z1]); const out = []; let cx = x0, cz = z0, k = 0;
  while (k < pts.length) { let far = k; for (let m = Math.min(pts.length - 1, k + 40); m > k; m--) if (los(cx, cz, pts[m][0], pts[m][1])) { far = m; break; } out.push(pts[far]); [cx, cz] = pts[far]; k = far + 1; }
  return out;
}
