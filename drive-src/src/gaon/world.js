// APNA GAON – the village map: where everything stands (a compact village you see from above), the ground with its
// hills, grass tufts and flowers, the static buildings and props, and a walking grid for finding paths around things.
import * as THREE from 'three';
import * as M from './models.js';
import { paint, T, bake, Cy, S, mix, sstep } from '../common/sea.js';
const PI = Math.PI;
// +x is east, +z is south (towards the camera and the village gate). Everything faces +z.
export const LAY = {
  plaza: [-8, -6, 8, 6], banyan: { x: -4.5, z: -2.5 }, stall: { x: 5, z: -3, at: [5, 0.6] },
  house: { x: -15, z: 11, door: [-15, 18.6] }, well: { x: -4.5, z: 12, at: [-4.5, 14.6] }, mango: { x: -27, z: 12, at: [-27, 15.6] },
  plots: [[-33, -13], [-24, -13], [-15, -13], [-33, -22], [-24, -22], [-15, -22]], plotSize: 8,
  wood: { x: -30, z: -33.5, at: [-30, -30.2] }, quarry: { x: 24, z: -33.5, at: [24, -28.6] },
  pond: { x: 27, z: -13, r: 7, ghat: [18.8, -13] }, jetty: { x: 31, z: -9, at: [31, -11.6] },
  pen: { x: 16, z: 12, w: 13, d: 9, gate: [16, 6] },
  cricket: { x: 33.5, z: 24, bat: [27.6, 24], bowl: [39.5, 24] },
  shrine: { x: 8, z: -24 }, peacock: { x: 13, z: -27 }, gate: { x: 0, z: 34.5 },
  homes: { ramu: { x: -40, z: 6, kind: 'mud' }, shanti: { x: 40, z: 8, kind: 'mud' }, mohan: { x: 11, z: -13, kind: 'brick' }, masterji: { x: -9, z: -31, kind: 'brick' }, sarpanch: { x: 12, z: -34, kind: 'brick' } },
  charpai: [[-8.5, 2.2], [-37, 11]],
};
export const ROADS = [[-2, -39, 2, 36], [-45, -1.8, 45, 1.8], [-17, 18.6, -2, 21.8], [12, 2, 20, 6], [-36, -9, -12, -7.6], [-32, -31.5, -2, -29.5], [2, -29.5, 26, -27.5], [2, 22.2, 26, 25.6]];
export const BOUND = { x0: -46, x1: 46, z0: -40, z1: 36 };
const rect = (x0, z0, x1, z1, why) => ({ x0, z0, x1, z1, why });
export const around = (x, z, w, d, why) => rect(x - w / 2, z - d / 2, x + w / 2, z + d / 2, why);
// where nothing may be built
export const BLOCKED = [
  ...ROADS.map(r => rect(r[0] - 0.4, r[1] - 0.4, r[2] + 0.4, r[3] + 0.4, 'On the road')), rect(...LAY.plaza, 'In the village square'),
  rect(-38, -27, -10, -8, 'On the fields'), around(LAY.pond.x, LAY.pond.z, 2 * LAY.pond.r + 4, 2 * LAY.pond.r + 4, 'In the pond'),
  around(LAY.house.x, LAY.house.z, 15, 12, 'Your house is here'), around(LAY.well.x, LAY.well.z, 5, 5, 'The well is here'), around(LAY.pen.x, LAY.pen.z, 14, 10, 'The animal pen is here'),
  around(LAY.wood.x, LAY.wood.z, 8, 6, 'The wood pile is here'), around(LAY.quarry.x, LAY.quarry.z, 11, 8, 'The quarry is here'), around(LAY.gate.x, LAY.gate.z, 12, 3, 'The village gate'),
  around(LAY.shrine.x, LAY.shrine.z, 4, 4, 'The shrine is here'), around(LAY.mango.x, LAY.mango.z, 6, 6, 'The mango tree is here'), around(LAY.jetty.x, LAY.jetty.z, 3, 7, 'The jetty'),
  rect(25, 19.5, 42.5, 28.5, 'The cricket ground'), around(LAY.peacock.x, LAY.peacock.z, 5, 5, "The peacock's garden"),
  ...Object.values(LAY.homes).map(h => around(h.x, h.z, h.kind === 'mud' ? 6.5 : 9.5, h.kind === 'mud' ? 6.5 : 8.5, "A villager's home")),
];
// ---------------- the walking grid (1 m cells): A* with straight-line shortcuts ----------------
const GX0 = -48, GZ0 = -42, GW = 96, GD = 80;
export const grid = new Uint8Array(GW * GD);
const cell = (x, z) => [Math.floor(x - GX0), Math.floor(z - GZ0)];
export function markGrid(colls) {
  grid.fill(0);
  for (let j = 0; j < GD; j++) for (let i = 0; i < GW; i++) { const x = GX0 + i + 0.5, z = GZ0 + j + 0.5; if (x < BOUND.x0 + 0.5 || x > BOUND.x1 - 0.5 || z < BOUND.z0 + 0.5 || z > BOUND.z1 - 0.5) { grid[j * GW + i] = 1; continue; }
    for (const c of colls) { if (c.r !== undefined ? Math.hypot(x - c.x, z - c.z) < c.r + 0.35 : x > c.x0 - 0.35 && x < c.x1 + 0.35 && z > c.z0 - 0.35 && z < c.z1 + 0.35) { grid[j * GW + i] = 1; break; } } }
}
const free = (i, j) => i >= 0 && j >= 0 && i < GW && j < GD && !grid[j * GW + i];
export const walkable = (x, z) => { const [i, j] = cell(x, z); return free(i, j); };
function nearestFree(i, j) { if (free(i, j)) return [i, j]; for (let r = 1; r < 12; r++) for (let a = -r; a <= r; a++) for (const [di, dj] of [[a, -r], [a, r], [-r, a], [r, a]]) if (free(i + di, j + dj)) return [i + di, j + dj]; return [i, j]; }
function los(x0, z0, x1, z1) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d * 2); for (let k = 1; k < n; k++) { const t = k / n; if (!walkable(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false; } return true; }
export function findPath(x0, z0, x1, z1) {
  if (los(x0, z0, x1, z1) && walkable(x1, z1)) return [[x1, z1]];
  let [si, sj] = nearestFree(...cell(x0, z0)), [ti, tj] = nearestFree(...cell(x1, z1));
  const N = GW * GD, g = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), done = new Uint8Array(N), open = [];
  const h = (i, j) => { const dx = Math.abs(i - ti), dz = Math.abs(j - tj); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  const s = sj * GW + si, t = tj * GW + ti; g[s] = 0; open.push([h(si, sj), s]);
  let it = 0;
  while (open.length && it++ < 9000) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
    const [, c] = open[bi]; open[bi] = open[open.length - 1]; open.pop(); if (done[c]) continue; done[c] = 1; if (c === t) break;
    const ci = c % GW, cj = (c - ci) / GW;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const ni = ci + di, nj = cj + dj; if (!free(ni, nj) || (di && dj && (!free(ci + di, cj) || !free(ci, cj + dj)))) continue; const n = nj * GW + ni, ng = g[c] + (di && dj ? 1.414 : 1); if (ng < g[n]) { g[n] = ng; from[n] = c; open.push([ng + h(ni, nj), n]); } }
  }
  if (from[t] < 0 && t !== s) return [[x1, z1]];
  const pts = []; for (let c = t; c !== s && c >= 0; c = from[c]) { const i = c % GW, j = (c - i) / GW; pts.unshift([GX0 + i + 0.5, GZ0 + j + 0.5]); }
  pts.push([x1, z1]);
  // string pulling: skip points we can see past
  const out = []; let cx = x0, cz = z0, k = 0;
  while (k < pts.length) { let far = k; for (let m = pts.length - 1; m > k; m--) if (los(cx, cz, pts[m][0], pts[m][1])) { far = m; break; } out.push(pts[far]); [cx, cz] = pts[far]; k = far + 1; }
  return out;
}

// ---------------- the ground: gentle hills round the village, grass with colour patches ----------------
export function ground() {
  const g = new THREE.PlaneGeometry(320, 320, 120, 120), p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color(), A = new THREE.Color(0x6ab83a), B = new THREE.Color(0x9ac84a), D = new THREE.Color(0xb8b060);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = -p.getY(i), out = Math.max(Math.abs(x) - 50, z - 42, -46 - z, 0), n = 0.5 + 0.5 * Math.sin(x * 0.09 + 1.3) * Math.cos(z * 0.07);
    p.setZ(i, out > 0 ? Math.min(18, out * out * 0.012) * (0.55 + n) + Math.sin(x * 0.05) * Math.min(out, 10) * 0.25 : 0);
    col.copy(A).lerp(B, n * 0.8).lerp(D, sstep(0.55, 1, Math.sin(x * 0.13 + 2) * Math.sin(z * 0.11)) * 0.5); c.set([col.r, col.g, col.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); g.rotateX(-PI / 2);
  const t = M.grassTex.clone(); t.needsUpdate = true; t.repeat.set(90, 90);
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, vertexColors: true })); m.receiveShadow = true; return m;
}
// thousands of grass tufts and wild flowers (two instanced meshes), never on roads, fields or places
export function meadow(isFree, n = 3200) {
  const tuft = (() => { const parts = []; for (let k = 0; k < 3; k++) { const gg = new THREE.ConeGeometry(0.07, 0.42, 3, 1, true); gg.translate(0, 0.21, 0); gg.rotateZ((k - 1) * 0.35); gg.rotateY(k * 2.1); parts.push(paint(gg, (x, y) => mix(0x6a6a6a, 0xffffff, y / 0.42))); } return bake(parts).geometry; })();
  const flower = (() => { const parts = [paint(T(Cy(0.008, 0.01, 0.3, 4), 0, 0.15, 0), 0x3a8a2a)]; for (let k = 0; k < 5; k++) { const a = k / 5 * PI * 2; parts.push(paint(T(S(0.045, 6), Math.cos(a) * 0.05, 0.31, Math.sin(a) * 0.05, 1, 0.4, 1), 0xffffff)); } parts.push(paint(T(S(0.03, 6), 0, 0.33, 0), 0xffc21a)); return bake(parts).geometry; })();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const tufts = new THREE.InstancedMesh(tuft, mat, n), fl = new THREE.InstancedMesh(flower, mat, Math.round(n / 5));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), cl = new THREE.Color();
  let a = 0, b = 0, seed = 7; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n * 3 && (a < n || b < fl.count); i++) {
    const x = -60 + R() * 120, z = -55 + R() * 105; if (!isFree(x, z)) continue;
    q.setFromAxisAngle(up, R() * 6.3); const s = 0.7 + R() * 0.9; sc.set(s, s * (0.7 + R() * 0.6), s);
    if (R() < 0.18 && b < fl.count) { m4.compose(v.set(x, 0, z), q, sc); fl.setMatrixAt(b, m4); fl.setColorAt(b, cl.set([0xffffff, 0xffd23f, 0xff7ab8, 0xff5a3a, 0xb07aff][Math.floor(R() * 5)])); b++; }
    else if (a < n) { m4.compose(v.set(x, 0, z), q, sc); tufts.setMatrixAt(a, m4); tufts.setColorAt(a, cl.setHSL(0.24 + R() * 0.06, 0.55, 0.42 + R() * 0.15)); a++; }
  }
  tufts.count = a; fl.count = b; tufts.receiveShadow = fl.receiveShadow = true; const g = new THREE.Group(); g.add(tufts, fl); return g;
}
