// APNA GAON – the village, made in code: smooth shaded low-poly models with vertex colours (a few draw calls each) and
// painted canvas textures for bricks, thatch, signboards and soil. Every building faces +z (its door) and stands on y=0
// inside its footprint; the game turns it (rot × 90°).
import * as THREE from 'three';
import { canvasTex } from '../common/gfx.js';
import { paint, T, bake, S, Cy, Co, To, Bx, mix, C, noisy, n3, sstep, MAT, palmTree, hillMesh, lilyPads, reeds, rockMesh, cliffMesh, logMesh } from '../common/sea.js';
const PI = Math.PI;
let seed = 3; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), rnd = (a, b) => a + R() * (b - a), pick = a => a[Math.floor(R() * a.length)];
export const setSeed = s => { seed = s; };
const G = () => new THREE.Group();
// ---------------- textures ----------------
const brickTex = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#a8a098'; c.fillRect(0, 0, w, h); for (let y = 0; y < 16; y++) for (let x = -1; x < 9; x++) { const ox = (y % 2) * 16; c.fillStyle = `hsl(${8 + Math.random() * 10},${45 + Math.random() * 15}%,${36 + Math.random() * 12}%)`; c.fillRect(x * 32 + ox + 1, y * 16 + 1, 30, 14); } });
brickTex.wrapS = brickTex.wrapT = THREE.RepeatWrapping;
const plasterTex = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(90,70,40,${Math.random() * 0.07})`; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 5, 0, 7); c.fill(); } });
plasterTex.wrapS = plasterTex.wrapT = THREE.RepeatWrapping;
const thatchTex = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#c8a058'; c.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { c.strokeStyle = `hsla(${38 + Math.random() * 10},${40 + Math.random() * 20}%,${35 + Math.random() * 30}%,.8)`; c.lineWidth = 1 + Math.random(); const x = Math.random() * w, y = Math.random() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (Math.random() - 0.5) * 4, y + 10 + Math.random() * 14); c.stroke(); } });
thatchTex.wrapS = thatchTex.wrapT = THREE.RepeatWrapping;
const tileTex = canvasTex(128, 128, (c, w, h) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = `hsl(${10 + Math.random() * 8},${55 + Math.random() * 10}%,${36 + Math.random() * 10}%)`; c.fillRect(x * 16, y * 16, 16, 16); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x * 16, y * 16 + 13, 16, 3); } });
tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
export const soilTex = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#7a5232'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { const g = c.createLinearGradient(0, y, 0, y + 16); g.addColorStop(0, '#5a3820'); g.addColorStop(0.5, '#8a6040'); g.addColorStop(1, '#5a3820'); c.fillStyle = g; c.fillRect(0, y, w, 16); } for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '40,25,10' : '170,130,90'},${Math.random() * 0.25})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });
soilTex.wrapS = soilTex.wrapT = THREE.RepeatWrapping;
export const dirtTex = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#c8a878'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2200; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '120,90,50' : '230,210,170'},${Math.random() * 0.25})`; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, Math.random() * 3, 0, 7); c.fill(); } for (const x of [80, 176]) { c.fillStyle = 'rgba(110,80,45,.22)'; c.fillRect(x - 10, 0, 20, h); } });
dirtTex.wrapS = dirtTex.wrapT = THREE.RepeatWrapping;
export const grassTex = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); for (let i = 0; i < 3500; i++) { c.strokeStyle = `rgba(${Math.random() < 0.6 ? '20,60,10' : '200,230,120'},${Math.random() * 0.18})`; const x = Math.random() * w, y = Math.random() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (Math.random() - 0.5) * 3, y - 3 - Math.random() * 5); c.stroke(); } });
grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
const pavingTex = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#8a7a6a'; c.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) { c.fillStyle = `hsl(${20 + Math.random() * 10},${25 + Math.random() * 10}%,${50 + Math.random() * 12}%)`; c.fillRect(x * 32 + (y % 2) * 16, y * 16, 31, 15); } });
pavingTex.wrapS = pavingTex.wrapT = THREE.RepeatWrapping;
const texMats = {};
function texMat(tex, rx, ry, col = 0xffffff, rough = 0.9) { const k = tex.uuid + rx + ',' + ry + col; if (texMats[k]) return texMats[k]; const t = tex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return (texMats[k] = new THREE.MeshStandardMaterial({ map: t, color: col, roughness: rough })); }
// a box whose texture keeps the same scale whatever its size (u per metre)
function texBox(w, h, d, tex, perM, col, x = 0, y = 0, z = 0, ry = 0) { const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < uv.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); const su = ax > 0.5 ? d : w, sv = ay > 0.5 ? d : h; uv.setXY(i, uv.getX(i) * su * perM, uv.getY(i) * sv * perM); } const m = new THREE.Mesh(g, texMat(tex, 1, 1, col)); m.position.set(x, y, z); m.rotation.y = ry; return m; }
// a signboard with painted text
const signs = {};
export function sign(text, w, h, bg = '#1a4a9a', fg = '#ffffff', sub = '') { const k = text + bg + fg + sub; const tex = signs[k] || (signs[k] = canvasTex(512, Math.round(512 * h / w), (c, W, H) => { c.fillStyle = bg; c.fillRect(0, 0, W, H); c.strokeStyle = fg; c.lineWidth = Math.max(4, H * 0.06); c.strokeRect(c.lineWidth, c.lineWidth, W - 2 * c.lineWidth, H - 2 * c.lineWidth); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; let fs = H * (sub ? 0.42 : 0.55); c.font = `bold ${fs}px Fredoka, sans-serif`; while (c.measureText(text).width > W * 0.88) { fs *= 0.92; c.font = `bold ${fs}px Fredoka, sans-serif`; } c.fillText(text, W / 2, sub ? H * 0.38 : H / 2 + 2); if (sub) { c.font = `bold ${H * 0.24}px Fredoka, sans-serif`; c.fillText(sub, W / 2, H * 0.75); } })); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })); return m; }
// the Indian flag on a pole
export function flagPole(h = 6) { const o = G(); o.add(bake([paint(T(Cy(0.06, 0.08, h, 8), 0, h / 2, 0), 0xe8e8ec), paint(T(S(0.12, 8), 0, h + 0.05, 0), 0xffc21a), paint(T(Cy(0.5, 0.6, 0.4, 12), 0, 0.2, 0), 0xd8d0c0)], MAT.gloss)); const tex = flagTex; const f = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0, 8, 1), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.7 })); f.geometry.translate(0.75, 0, 0); f.position.set(0.06, h - 0.55, 0); o.add(f); o.userData.flag = f; return o; }
const flagTex = canvasTex(150, 100, (c, w, h) => { c.fillStyle = '#ff9933'; c.fillRect(0, 0, w, h / 3); c.fillStyle = '#ffffff'; c.fillRect(0, h / 3, w, h / 3); c.fillStyle = '#138808'; c.fillRect(0, 2 * h / 3, w, h / 3); c.strokeStyle = '#000080'; c.lineWidth = 2; c.beginPath(); c.arc(w / 2, h / 2, h / 7, 0, 7); c.stroke(); for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; c.beginPath(); c.moveTo(w / 2, h / 2); c.lineTo(w / 2 + Math.cos(a) * h / 7, h / 2 + Math.sin(a) * h / 7); c.lineWidth = 0.8; c.stroke(); } });

// ---------------- parts that many buildings share ----------------
const WALL = { ochre: 0xe8c890, cream: 0xf4ead4, pink: 0xf0b0a8, blue: 0x9ac8e8, green: 0xb8e0a8, yellow: 0xf4d870, white: 0xf6f4ee };
// a wall colour with a darker band at the bottom (dust, the lower plinth) and a slight wash variation
const washed = (col, base = 0x9a7a5a) => (x, y, z) => mix(col, 0xffffff, 0.06 + 0.06 * Math.sin(x * 1.3 + z * 0.7) * Math.sin(y * 2.1)).lerp(C(base), sstep(0.5, 0, y) * 0.6);
function door(parts, x, y, z, w = 1.1, h = 2.0, col = 0x6a3a1a, ry = 0) { const g = Bx(w, h, 0.12); g.rotateY(ry); g.translate(x, y + h / 2, z); parts.push(paint(g, (px, py) => mix(col, 0x3a2010, Math.abs(Math.sin(py * 9)) > 0.92 ? 0.6 : 0.1))); const f = Bx(w + 0.24, 0.16, 0.18); f.rotateY(ry); f.translate(x, y + h + 0.08, z); parts.push(paint(f, 0xf6f0e0)); }
function windowW(parts, x, y, z, w = 0.9, h = 0.9, frame = 0x2a6ab0, ry = 0) { const a = Bx(w + 0.18, h + 0.18, 0.1); a.rotateY(ry); a.translate(x, y, z); parts.push(paint(a, frame)); const b = Bx(w, h, 0.12); b.rotateY(ry); b.translate(x, y, z); parts.push(paint(b, 0x1e2a34)); for (let i = 1; i < 4; i++) { const bar = Bx(0.04, h, 0.14); bar.rotateY(ry); const o = new THREE.Vector3(-w / 2 + i * w / 4, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry); bar.translate(x + o.x, y, z + o.z); parts.push(paint(bar, frame)); } }
// a gabled roof over w × d, peak h, overhang o: two sloping planes (textured) and the gable ends
function gableRoof(w, d, y, h, tex, perM, col, o = 0.5) { const grp = G(), len = Math.hypot(d / 2 + o, h), a = Math.atan2(h, d / 2 + o); for (const sd of [-1, 1]) { const m = texBox(w + 2 * o, 0.18, len, tex, perM, col); m.position.set(0, y + h / 2, sd * (d / 2 + o) / 2); m.rotation.x = sd * a; grp.add(m); } const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.lineTo(-d / 2, 0); for (const sd of [-1, 1]) { const g = new THREE.ShapeGeometry(s); g.rotateY(PI / 2); g.translate(sd * w / 2, y, 0); grp.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xe8d8b8, roughness: 0.9, side: THREE.DoubleSide }))); } const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, w + 2 * o, 8), new THREE.MeshStandardMaterial({ color: 0x8a3a20, roughness: 0.8 })); ridge.rotation.z = PI / 2; ridge.position.y = y + h + 0.05; grp.add(ridge); return grp; }
function plinth(w, d, h = 0.35) { return paint(T(Bx(w + 0.4, h, d + 0.4), 0, h / 2, 0), (x, y, z) => mix(0x9a8a78, 0xb8a890, 0.5 + n3(x * 2, y * 2, z * 2))); }

// ---------------- homes ----------------
// the kachcha mud house: rounded ochre walls with white painted borders, a thatched roof, a small door, a charpai outside
export function mudHouse() {
  const o = G(), parts = [plinth(4.6, 4.2, 0.3)], wall = WALL.ochre;
  parts.push(paint(noisy(T(Bx(4.4, 2.4, 4.0, 4, 3, 4), 0, 1.5, 0), 0.04, 2), (x, y, z) => { const c = washed(wall)(x, y, z); if (Math.abs(y - 0.55) < 0.12 || Math.abs(y - 2.55) < 0.1) c.lerp(C(0xffffff), 0.85); if (y > 0.5 && y < 0.62 && Math.sin((x + z) * 8) > 0.7) c.lerp(C(0xc84a2a), 0.7); return c; }));
  door(parts, 0.5, 0.3, 2.06, 0.9, 1.75, 0x7a4a22); windowW(parts, -1.2, 1.6, 2.04, 0.6, 0.6, 0x2a8a8a);
  for (let i = 0; i < 3; i++) parts.push(paint(T(Cy(0.22, 0.17, 0.36, 10), -1.75 + i * 0.5, 0.48, 2.45), i === 1 ? 0xb85a2a : 0x9a4a22));
  o.add(bake(parts)); o.add(gableRoof(4.4, 4.0, 2.7, 1.6, thatchTex, 0.8, 0xffffff, 0.45)); return o;
}
// the pakka brick house: exposed brick, a white plastered front band, a flat roof with a parapet, stairs, a water tank
export function brickHouse() {
  const o = G(), parts = [plinth(7.0, 5.0)];
  o.add(texBox(7.0, 3.2, 5.0, brickTex, 0.55, 0xffffff, 0, 1.95, 0));
  parts.push(paint(T(Bx(7.2, 0.4, 5.2), 0, 3.75, 0), 0xf4f0e8), paint(T(Bx(7.2, 0.6, 0.15), 0, 4.25, 2.52), 0xf4f0e8), paint(T(Bx(7.2, 0.6, 0.15), 0, 4.25, -2.52), 0xf4f0e8), paint(T(Bx(0.15, 0.6, 5.2), 3.52, 4.25, 0), 0xf4f0e8), paint(T(Bx(0.15, 0.6, 5.2), -3.52, 4.25, 0), 0xf4f0e8));
  door(parts, 0, 0.35, 2.56, 1.2, 2.1, 0x1a6ab8); windowW(parts, -2.2, 1.9, 2.56, 1.0, 1.0, 0x1a6ab8); windowW(parts, 2.2, 1.9, 2.56, 1.0, 1.0, 0x1a6ab8);
  parts.push(paint(T(Bx(7.4, 0.12, 0.8), 0, 3.0, 2.95), 0xe8e0d0));   // the sunshade over door and windows
  for (let i = 0; i < 8; i++) parts.push(paint(T(Bx(0.9, 0.2, 0.4), 3.95, 0.3 + i * 0.45, 2.1 - i * 0.55), 0xb8b0a0));
  parts.push(paint(T(Cy(0.7, 0.7, 1.2, 14), -2.2, 4.75, -1.3), 0x2a2a2e), paint(T(Cy(0.72, 0.72, 0.08, 14), -2.2, 5.38, -1.3), 0x3a3a3e));
  for (let i = 0; i < 4; i++) parts.push(paint(T(S(0.2, 8), -3.0 + i * 0.5, 0.62, 3.1), [0xff8a1a, 0xffd23f, 0xe8402a, 0xff8a1a][i]));
  o.add(bake(parts)); return o;
}
// the ancestral house: a courtyard house with a tiled roof, a pillared verandah and an arched gateway. Ruined: the roof
// has fallen in, the walls are cracked and stained, rubble and weeds everywhere.
export function ancestralHouse(ruined) {
  const o = G(), parts = [plinth(14, 11, 0.45)], wall = ruined ? 0xc8b088 : 0xf4dca0;
  const wc = (x, y, z) => { const c = washed(wall, 0x7a6a50)(x, y, z); if (ruined) { if (n3(x * 1.7, y * 2.3, z * 1.7) > 0.35) c.lerp(C(0x6a5a40), 0.55); if (Math.abs(Math.sin(x * 3 + y * 5) * Math.cos(z * 2)) > 0.97) c.lerp(C(0x2a2018), 0.8); } else if (Math.abs(y - 0.6) < 0.1) c.lerp(C(0x9a3a2a), 0.8); return c; };
  // back wing and two side wings around the courtyard
  parts.push(paint(T(Bx(14, 3.4, 4, 6, 3, 2), 0, 2.15, -3.5), wc), paint(T(Bx(3.6, 3.4, 7, 2, 3, 3), -5.2, 2.15, 2.0), wc), paint(T(Bx(3.6, 3.4, 7, 2, 3, 3), 5.2, 2.15, 2.0), wc));
  // the front wall with the arched gateway
  for (const sd of [-1, 1]) parts.push(paint(T(Bx(2.3, 3.0, 0.5), sd * 2.35, 1.95, 5.3), wc));
  const arch = new THREE.TorusGeometry(0.95, 0.22, 8, 16, PI); arch.translate(0, 2.75, 5.3); parts.push(paint(arch, ruined ? 0xa89068 : 0xd89a5a)); parts.push(paint(T(Bx(2.4, 0.5, 0.55), 0, 3.7, 5.3), ruined ? 0xa89068 : 0xd89a5a));
  for (const x of [-0.95, 0.95]) parts.push(paint(T(Bx(0.42, 2.4, 0.6), x, 1.65, 5.3), ruined ? 0xa89068 : 0xd89a5a));
  if (!ruined) { const dg = Bx(1.45, 2.3, 0.1); dg.translate(0, 1.6, 5.22); parts.push(paint(dg, (x, y) => (Math.abs(Math.sin(y * 7)) > 0.9 ? 0x4a2a10 : 0x7a4a20)), paint(T(S(0.05, 6), 0.25, 1.6, 5.33), 0xffc21a)); }
  // the verandah pillars on the back wing, windows, a tulsi platform in the courtyard
  for (let i = 0; i < 5; i++) parts.push(paint(T(Cy(0.16, 0.2, 3.0, 10), -4.0 + i * 2, 1.95, -1.2), ruined && i === 3 ? 0x8a7a60 : 0xf4f0e0));
  for (const x of [-4.5, -1.5, 1.5, 4.5]) windowW(parts, x, 2.0, -1.46, 0.8, 1.0, ruined ? 0x5a5a5a : 0x1a8a6a);
  for (const sd of [-1, 1]) windowW(parts, sd * 7.03, 2.0, 2.0, 0.8, 1.0, ruined ? 0x5a5a5a : 0x1a8a6a, PI / 2);
  parts.push(paint(T(Bx(1.0, 0.8, 1.0), 0, 0.85, 1.6), ruined ? 0x8a7a60 : 0xd8784a)); if (!ruined) parts.push(paint(noisy(T(S(0.45, 10), 0, 1.6, 1.6, 1, 0.9, 1), 0.06, 3), 0x3a8a2a));
  if (ruined) {
    for (let i = 0; i < 26; i++) { const r = rnd(0.2, 0.55), g = T(new THREE.DodecahedronGeometry(r, 0), rnd(-6.5, 6.5), r * 0.6 + 0.45, rnd(-5, 6), 1, 0.7, 1, rnd(0, 3), rnd(0, 3)); parts.push(paint(g, pick([0xa89878, 0x8a7a60, 0xb85a3a]))); }
    for (let i = 0; i < 18; i++) parts.push(paint(T(Co(0.25, rnd(0.5, 1.1), 5), rnd(-6.5, 6.5), 0.75, rnd(-5, 6)), pick([0x5a8a2a, 0x7aa83a, 0x4a7a2a])));
    for (let i = 0; i < 6; i++) { const t = T(Bx(rnd(1, 2.2), 0.08, rnd(0.6, 1.2)), rnd(-5, 5), 0.5 + rnd(0, 0.2), rnd(-4, 5), 1, 1, 1, rnd(-0.3, 0.3), rnd(0, 3), rnd(-0.3, 0.3)); parts.push(paint(t, 0x9a4a2a)); }
  }
  o.add(bake(parts));
  // the tiled roofs (only patches are left on a ruined house)
  const roofs = [[14.6, 4.6, 0, -3.5, 0], [7.6, 4.2, -5.2, 2.0, PI / 2], [7.6, 4.2, 5.2, 2.0, PI / 2]];
  roofs.forEach(([w, d, x, z, ry], i) => { if (ruined && i === 1) return; const r = gableRoof(ruined && i === 0 ? w * 0.55 : w, d, 3.85, 1.2, tileTex, 1.2, ruined ? 0x9a8070 : 0xffffff, 0.35); r.position.set(ruined && i === 0 ? -3 : x, 0, z); r.rotation.y = ry; if (ruined) r.rotation.z = i === 0 ? 0.08 : -0.05; o.add(r); });
  return o;
}
// ---------------- shops and public buildings ----------------
export function kirana() {
  const o = G(), parts = [plinth(5.6, 5.2)];
  parts.push(paint(T(Bx(5.6, 3.2, 5.0), 0, 1.95, -0.1), washed(WALL.yellow)));
  parts.push(paint(T(Bx(4.6, 2.3, 0.1), 0, 1.55, 2.4), 0x2a1a10));   // the open shop front (dark inside)
  for (let r = 0; r < 3; r++) { parts.push(paint(T(Bx(4.4, 0.06, 0.5), 0, 0.85 + r * 0.6, 2.15), 0x8a5a2a)); for (let i = 0; i < 10; i++) parts.push(paint(T(Bx(0.3, rnd(0.25, 0.45), 0.3), -2 + i * 0.44, 1.05 + r * 0.6, 2.1), pick([0xe8402a, 0xffc21a, 0x2a8ad8, 0x3fcf6e, 0xff8ad8, 0xffffff, 0xff7a1a]))); }
  parts.push(paint(T(Bx(4.8, 0.5, 0.25), 0, 2.95, 2.55), 0x5a6a7a));   // rolled-up shutter
  for (let i = 0; i < 3; i++) parts.push(paint(T(Cy(0.32, 0.38, 0.6, 10), -2.2 + i * 0.75, 0.75, 3.2), 0xd8c8a0), paint(T(S(0.3, 8), -2.2 + i * 0.75, 1.05, 3.2, 1, 0.4, 1), pick([0xffd23f, 0xe8e0c0, 0xc8302a])));
  parts.push(paint(T(Bx(1.4, 0.8, 0.7), 1.8, 0.75, 3.2), 0x8a5a2a), paint(T(Cy(0.25, 0.25, 0.04, 12), 1.8, 1.2, 3.2), 0xd8d8d8));
  o.add(bake(parts));
  const aw = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.08, 1.4, 8, 1, 1), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })); { const p = aw.geometry.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = Math.floor((p.getX(i) + 2.8) / 0.7) % 2; c.set(k ? [0.9, 0.2, 0.15] : [1, 1, 1], i * 3); } aw.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); } aw.position.set(0, 3.1, 3.0); aw.rotation.x = 0.35; o.add(aw);
  const s = sign('KIRANA STORE', 4.4, 0.8, '#c8202a', '#ffffff', 'किराना स्टोर'); s.position.set(0, 3.7, 2.52); o.add(s); return o;
}
export function school() {
  const o = G(), parts = [plinth(9.6, 7.2)], wall = (x, y, z) => (Math.abs(y - 1.0) < 0.16 ? mix(0x2a6ad8, 0x2a6ad8, 0) : washed(WALL.yellow, 0x8a6a3a)(x, y, z));
  parts.push(paint(T(Bx(9.4, 3.2, 4.6, 6, 3, 2), 0, 1.95, -1.1), wall), paint(T(Bx(9.8, 0.3, 6.8), 0, 3.7, 0), 0xf4f0e8));
  for (let i = 0; i < 6; i++) parts.push(paint(T(Cy(0.17, 0.17, 3.0, 10), -4.4 + i * 1.76, 1.9, 2.95), 0xf4f0e8));
  door(parts, -2.5, 0.35, 1.22, 1.0, 2.0, 0x1a6ab8); door(parts, 2.5, 0.35, 1.22, 1.0, 2.0, 0x1a6ab8); windowW(parts, 0, 1.9, 1.22, 1.6, 1.0, 0x1a6ab8);
  // the alphabet and number chart painted by the door, a bell, a small garden
  parts.push(paint(T(Bx(1.2, 0.8, 0.05), -4.0, 2.0, 1.24), 0x1a4a2a));
  for (let i = 0; i < 10; i++) parts.push(paint(T(S(0.18, 8), -4.5 + i * 1.0, 0.5, 3.6), pick([0xff8a1a, 0xffd23f, 0xe8402a, 0xff7ab0])));
  o.add(bake(parts));
  const s = sign('GOVT. PRIMARY SCHOOL', 6.0, 0.9, '#1a4a9a', '#ffffff', 'राजकीय प्राथमिक विद्यालय'); s.position.set(0, 4.4, 3.36); o.add(s);
  const f = flagPole(6.5); f.position.set(4.2, 0, 3.4); o.add(f); o.userData.flag = f.userData.flag; return o;
}
export function dairy() {
  const o = G(), parts = [plinth(7.6, 5.4)];
  o.add(texBox(7.4, 1.4, 5.2, brickTex, 0.55, 0xffffff, 0, 1.05, 0));
  parts.push(paint(T(Bx(7.4, 1.8, 0.2), 0, 2.65, -2.5), washed(WALL.white)), paint(T(Bx(0.2, 1.8, 5.2), -3.6, 2.65, 0), washed(WALL.white)), paint(T(Bx(0.2, 1.8, 5.2), 3.6, 2.65, 0), washed(WALL.white)));
  for (const x of [-3.5, -1.2, 1.2, 3.5]) parts.push(paint(T(Cy(0.12, 0.12, 2.0, 8), x, 2.6, 2.5), 0x8a9098));
  const roof = Bx(8.2, 0.08, 6.2, 24, 1, 1), p = roof.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.abs(Math.sin(p.getX(i) * 8)) * 0.06); roof.computeVertexNormals(); parts.push(paint(T(roof, 0, 3.7, 0, 1, 1, 1, 0.12), 0xa8b0b8));
  for (let i = 0; i < 5; i++) parts.push(paint(T(Cy(0.22, 0.26, 0.6, 12), -2.5 + i * 0.5, 0.75, 3.0), 0xd8dde2), paint(T(Cy(0.12, 0.12, 0.12, 10), -2.5 + i * 0.5, 1.1, 3.0), 0xd8dde2));
  parts.push(paint(T(Bx(2.4, 0.5, 0.7), 2.2, 0.6, 3.1), 0x8a8a8a), paint(T(Bx(2.2, 0.1, 0.5), 2.2, 0.82, 3.1), 0x3a6a8a));
  o.add(bake(parts)); const s = sign('DAIRY', 3.6, 0.8, '#1a8a4a', '#ffffff', 'दूध डेयरी'); s.position.set(0, 3.0, 2.62); o.add(s); return o;
}
export function panchayat() {
  const o = G(), parts = [plinth(9.6, 7.4, 0.6)];
  for (let i = 0; i < 3; i++) parts.push(paint(T(Bx(4, 0.2, 0.5), 0, 0.1 + i * 0.2, 4.4 - i * 0.4), 0xc8c0b0));
  parts.push(paint(T(Bx(9.2, 3.8, 5.0, 6, 3, 2), 0, 2.5, -1.0), washed(WALL.white, 0x9a9080)), paint(T(Bx(9.8, 0.4, 7.2), 0, 4.6, 0), 0xf4f0e8), paint(T(Bx(9.8, 0.5, 0.2), 0, 5.05, 3.5), 0xff9933));
  for (let i = 0; i < 6; i++) parts.push(paint(T(Cy(0.22, 0.25, 3.9, 12), -4.3 + i * 1.72, 2.55, 3.0), 0xf4f0e8));
  door(parts, 0, 0.6, 1.55, 1.6, 2.4, 0x6a3a1a); windowW(parts, -3, 2.3, 1.55, 1.0, 1.2, 0x2a6a4a); windowW(parts, 3, 2.3, 1.55, 1.0, 1.2, 0x2a6a4a);
  o.add(bake(parts)); const s = sign('GRAM PANCHAYAT', 6.0, 1.0, '#ffffff', '#1a3a7a', 'ग्राम पंचायत'); s.position.set(0, 5.6, 3.62); o.add(s);
  const f = flagPole(8); f.position.set(0, 5.3, 0); o.add(f); o.userData.flag = f.userData.flag; return o;
}
// ---------------- decor ----------------
export function neemTree(h = rnd(5, 7)) {
  seed = 4 + Math.floor(Math.random() * 1e5);
  const parts = [paint(noisy(T(Cy(0.22, 0.36, h * 0.55, 10, false), 0, h * 0.27, 0), 0.04, 3), (x, y) => mix(0x5a4030, 0x7a6048, 0.5 + 0.5 * Math.sin(y * 7 + x * 4)))];
  const leaves = []; for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2 + rnd(0, 0.5), r = i ? rnd(1.0, 1.8) : 0; leaves.push(paint(noisy(T(new THREE.IcosahedronGeometry(rnd(1.3, 1.9), 2), Math.cos(a) * r, h * 0.62 + rnd(0, 1.2) + (i ? 0 : 0.9), Math.sin(a) * r, 1, 0.8, 1), 0.2, 1.4, R() * 9), (x, y, z, nx, ny) => mix(0x2a5a1a, 0x6aa83a, sstep(-0.4, 0.8, ny) * 0.8 + n3(x * 2, y * 2, z * 2) * 0.3))); }
  const o = G(); o.add(bake(parts)); o.add(bake(leaves)); return o;
}
export function flowerBed() { const parts = [paint(T(Bx(1.7, 0.25, 1.7), 0, 0.12, 0), 0x9a6a4a), paint(T(Bx(1.5, 0.08, 1.5), 0, 0.26, 0), 0x5a3a20)]; for (let i = 0; i < 16; i++) { const x = -0.6 + (i % 4) * 0.4, z = -0.6 + Math.floor(i / 4) * 0.4; parts.push(paint(T(Cy(0.02, 0.02, 0.4, 4), x, 0.45, z), 0x3a7a2a), paint(T(S(0.13, 8), x, 0.68, z), pick([0xff8a1a, 0xffc21a, 0xe8202a, 0xff5aa8]))); } const o = G(); o.add(bake(parts)); return o; }
export function streetLight() { const o = G(); o.add(bake([paint(T(Cy(0.07, 0.1, 4.6, 8), 0, 2.3, 0), 0x5a6a6a), paint(T(Bx(0.08, 0.08, 1.0), 0, 4.55, 0.45), 0x5a6a6a), paint(T(Bx(0.4, 0.12, 0.25), 0, 4.48, 0.95), 0x3a3a3e)], MAT.gloss)); const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff2c0 })); bulb.position.set(0, 4.36, 0.95); o.add(bulb); o.userData.bulb = bulb; return o; }
export function haystack() { const o = G(); o.add(bake([paint(noisy(T(S(1.0, 14), 0, 0.85, 0, 1, 1.2, 1), 0.1, 2.5), (x, y) => mix(0xb8903a, 0xe8c870, 0.5 + 0.5 * Math.sin(y * 18 + x * 4))), paint(T(Co(0.3, 0.5, 8), 0, 2.15, 0), 0x8a6a2a)])); return o; }
export const DECOR = { tree: neemTree, flowers: flowerBed, lamp: streetLight, haystack };
export const BUILD_MODELS = { mud_house: mudHouse, brick_house: brickHouse, kirana, school, dairy, panchayat, ...DECOR };

// ---------------- the fixed places of the village ----------------
export function well(broken) {
  const parts = [], stone = (x, y, z) => mix(0x8a8478, 0xb0a898, 0.5 + n3(x * 4, y * 4, z * 4) * 0.8);
  parts.push(paint(noisy(T(Cy(1.4, 1.5, broken ? 0.6 : 1.0, 20, true), 0, broken ? 0.3 : 0.5, 0), 0.05, 4), stone), paint(noisy(T(Cy(1.05, 1.05, broken ? 0.6 : 1.0, 20, true), 0, broken ? 0.3 : 0.5, 0), 0.03, 4), stone), paint(T(To(1.27, 0.24, 6, 24), 0, broken ? 0.6 : 1.0, 0, 1, 1, 1, PI / 2), stone), paint(T(Cy(1.05, 1.05, 0.02, 20), 0, 0.2, 0), 0x1a2a34));
  if (broken) for (let i = 0; i < 9; i++) parts.push(paint(T(new THREE.DodecahedronGeometry(rnd(0.15, 0.35), 0), rnd(-2.5, 2.5), 0.15, rnd(-2.5, 2.5)), stone));
  else { for (const sd of [-1, 1]) parts.push(paint(T(Bx(0.18, 2.4, 0.18), sd * 1.3, 2.0, 0), 0x6a4a2a)); parts.push(paint(T(Cy(0.08, 0.08, 2.8, 8), 0, 3.1, 0, 1, 1, 1, 0, 0, PI / 2), 0x6a4a2a), paint(T(Cy(0.22, 0.22, 0.14, 14), 0, 3.1, 0, 1, 1, 1, 0, 0, PI / 2), 0x8a8a8a), paint(T(Cy(0.015, 0.015, 1.4, 4), 0.15, 2.4, 0), 0xc8b080), paint(T(Cy(0.2, 0.16, 0.3, 10), 0.15, 1.6, 0), 0x9a9aa0)); }
  const o = G(); o.add(bake(parts)); return o;
}
// the great banyan tree with the chaupal platform where the Sarpanch sits
export function banyan() {
  seed = 77; const parts = [], trunk = (x, y) => mix(0x5a4838, 0x8a7a68, 0.5 + 0.5 * Math.sin(y * 5 + x * 9));
  parts.push(paint(T(Cy(6.2, 6.6, 0.8, 24), 0, 0.4, 0), (x, y, z) => mix(0x9a9080, 0xc8b898, 0.5 + n3(x, 0, z))));
  parts.push(paint(noisy(T(Cy(1.0, 1.6, 5.5, 14, true), 0, 3.5, 0), 0.15, 1.5), trunk));
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, g = Cy(0.25, 0.45, 5, 8); g.rotateZ(0.9); g.rotateY(a); g.translate(Math.cos(a) * 2.0, 6.2, -Math.sin(a) * 2.0); parts.push(paint(g, trunk)); }
  for (let i = 0; i < 14; i++) { const a = rnd(0, PI * 2), r = rnd(2.5, 5.5); parts.push(paint(T(Cy(0.04, 0.06, 5.5, 5), Math.cos(a) * r, 3.6, Math.sin(a) * r), 0x7a6a58)); }
  const leaves = []; for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, r = i < 4 ? rnd(0, 2) : rnd(3, 5.5); leaves.push(paint(noisy(T(new THREE.IcosahedronGeometry(rnd(2.2, 3.2), 2), Math.cos(a) * r, rnd(7.5, 9.5), Math.sin(a) * r, 1, 0.7, 1), 0.3, 0.9, i), (x, y, z, nx, ny) => mix(0x1e4a1a, 0x5a9a32, sstep(-0.4, 0.8, ny) * 0.8 + n3(x, y, z) * 0.25))); }
  const o = G(); o.add(bake(parts)); o.add(bake(leaves)); return o;
}
// Mohan's vegetable and grocery stall in the square
export function stall() {
  const parts = [paint(T(Bx(3.6, 0.9, 1.6), 0, 0.45, 0), 0x8a5a2a)];
  for (const [x, z] of [[-1.7, -0.75], [1.7, -0.75], [-1.7, 0.75], [1.7, 0.75]]) parts.push(paint(T(Cy(0.06, 0.06, 2.6, 6), x, 1.3, z), 0x6a4022));
  const canopy = Bx(4.2, 0.08, 2.4, 10, 1, 1); canopy.rotateX(0.15); canopy.translate(0, 2.65, 0); parts.push(paint(canopy, (x) => (Math.floor((x + 3) / 0.42) % 2 ? 0xffb21a : 0xe8402a)));
  const veg = [0xe8402a, 0xffa21a, 0x3fa82a, 0x7a3aa8, 0xffd23f, 0xc8302a];
  for (let i = 0; i < 6; i++) { const x = -1.3 + i * 0.52; parts.push(paint(T(Cy(0.26, 0.2, 0.18, 12), x, 1.0, 0.3), 0xc8a060)); for (let k = 0; k < 5; k++) parts.push(paint(T(S(0.09, 8), x + rnd(-0.12, 0.12), 1.16, 0.3 + rnd(-0.12, 0.12)), veg[i])); }
  parts.push(paint(T(Cy(0.02, 0.02, 0.5, 4), 1.4, 1.2, -0.4), 0x2a2a2e), paint(T(Cy(0.16, 0.16, 0.02, 12), 1.25, 1.0, -0.4), 0xc8c8c8), paint(T(Cy(0.16, 0.16, 0.02, 12), 1.55, 1.0, -0.4), 0xc8c8c8));
  const o = G(); o.add(bake(parts)); const s = sign('MOHAN STORE', 2.4, 0.5, '#1a6a3a', '#ffffff'); s.position.set(0, 2.25, 1.22); o.add(s); return o;
}
// the animal pen: a bamboo fence, a shed roof at the back, a water trough, hay
export function animalPen(w = 14, d = 10) {
  const parts = [];
  for (let i = 0; i <= w; i += 1.4) for (const z of [-d / 2, d / 2]) if (!(z > 0 && Math.abs(i - w / 2) < 1.6)) parts.push(paint(T(Cy(0.07, 0.07, 1.3, 6), -w / 2 + i, 0.65, z), 0xb8a060));
  for (let i = 0; i <= d; i += 1.4) for (const x of [-w / 2, w / 2]) parts.push(paint(T(Cy(0.07, 0.07, 1.3, 6), x, 0.65, -d / 2 + i), 0xb8a060));
  for (const y of [0.5, 1.05]) { for (const z of [-d / 2, d / 2]) for (const [a, b] of z > 0 ? [[-w / 2, -1.6], [1.6, w / 2]] : [[-w / 2, w / 2]]) parts.push(paint(T(Cy(0.04, 0.04, b - a, 5), (a + b) / 2, y, z, 1, 1, 1, 0, 0, PI / 2), 0x9a8040)); for (const x of [-w / 2, w / 2]) parts.push(paint(T(Cy(0.04, 0.04, d, 5), x, y, 0, 1, 1, 1, PI / 2), 0x9a8040)); }
  for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) for (const z of [-d / 2 + 0.3, -d / 2 + 3]) parts.push(paint(T(Cy(0.1, 0.1, 2.8, 6), x, 1.4, z), 0x6a4a2a));
  const roof = Bx(w, 0.12, 3.6, 18, 1, 1); roof.rotateX(-0.15); roof.translate(0, 2.85, -d / 2 + 1.65); parts.push(paint(roof, (x) => mix(0xa86a3a, 0x8a4a22, 0.5 + 0.5 * Math.sin(x * 6))));
  parts.push(paint(T(Bx(3.0, 0.5, 0.7), -2, 0.25, -d / 2 + 0.7), 0x8a8478), paint(T(Bx(2.8, 0.05, 0.5), -2, 0.5, -d / 2 + 0.7), 0x3a6a8a));
  parts.push(paint(noisy(T(S(0.9, 12), 3.5, 0.55, -d / 2 + 1.0, 1.3, 0.7, 1), 0.1, 3), 0xd8b058));
  const o = G(); o.add(bake(parts)); return o;
}
export function woodPile() { const o = G(); for (let i = 0; i < 9; i++) { const l = logMesh(2.6, 0.22, 0); l.position.set((i % 3 - 1) * 0.46 + (Math.floor(i / 3) % 2) * 0.23, 0.22 + Math.floor(i / 3) * 0.4, 0); l.rotation.y = PI / 2; o.add(l); } const st = bake([paint(T(Cy(0.45, 0.5, 0.6, 12), 2.0, 0.3, 0.5), (x, y, z, nx, ny) => ny > 0.9 ? 0xd8b080 : 0x6a4a2a), paint(T(Cy(0.03, 0.03, 0.9, 5), 2.0, 0.9, 0.5, 1, 1, 1, 0.5), 0x8a6a3a), paint(T(Bx(0.25, 0.12, 0.04), 2.1, 1.25, 0.32, 1, 1, 1, 0.5), 0x9a9aa0)]); o.add(st); return o; }
export function quarry() { const o = G(); const c = cliffMesh('canyon', 8, 5, 6); c.position.y = 1.5; o.add(c); for (let i = 0; i < 6; i++) { const r = rockMesh(rnd(0.35, 0.7), 'storm'); r.position.set(rnd(-3, 3), 0.2, rnd(3, 5)); o.add(r); } o.add(bake([paint(T(Cy(0.03, 0.03, 1.0, 5), 2.5, 0.5, 4, 1, 1, 1, 0, 0, 0.4), 0x8a6a3a), paint(T(Bx(0.6, 0.08, 0.08), 2.3, 0.95, 4), 0x7a7a80)])); return o; }
// the village gate with its welcome sign (the village name can be changed)
export function gate(name) { const o = G(), parts = []; for (const sd of [-1, 1]) { parts.push(paint(T(Bx(1.2, 5.2, 1.2), sd * 4.4, 2.6, 0), washed(0xd8784a, 0x6a3a2a)), paint(T(Co(0.85, 0.9, 4), sd * 4.4, 5.65, 0, 1, 1, 1, 0, PI / 4), 0xc8582a), paint(T(S(0.25, 8), sd * 4.4, 6.2, 0), 0xffc21a)); } parts.push(paint(T(Bx(10, 0.4, 0.6), 0, 5.0, 0), 0xc8582a)); o.add(bake(parts)); const s = sign(name.toUpperCase(), 7.2, 1.2, '#7a1a1a', '#ffd23f', 'आपका स्वागत है · WELCOME'); s.position.set(0, 4.0, 0.35); o.add(s); const b = s.clone(); b.rotation.y = PI; b.position.z = -0.35; o.add(b); o.userData.sign = [s, b]; return o; }
export function handPump() { const o = G(); o.add(bake([paint(T(Bx(1.2, 0.2, 1.2), 0, 0.1, 0), 0x9a9a8a), paint(T(Cy(0.09, 0.1, 1.1, 10), 0, 0.75, 0), 0x2a6a3a), paint(T(Cy(0.04, 0.04, 0.4, 6), 0.05, 1.05, 0.2, 1, 1, 1, PI / 2.5), 0x2a6a3a), paint(T(Cy(0.03, 0.03, 0.9, 6), -0.4, 1.35, 0, 1, 1, 1, 0, 0, 1.2), 0x2a6a3a)], MAT.gloss)); return o; }
export function charpai() { const p = [paint(T(Bx(1.9, 0.08, 0.95), 0, 0.5, 0), (x, y, z) => (Math.sin(x * 30) * Math.sin(z * 30) > 0 ? 0xe8d8b0 : 0xb8a070))]; for (const [x, z] of [[-0.9, -0.42], [0.9, -0.42], [-0.9, 0.42], [0.9, 0.42]]) p.push(paint(T(Cy(0.05, 0.05, 0.5, 6), x, 0.25, z), 0x6a4022)); for (const z of [-0.45, 0.45]) p.push(paint(T(Bx(1.95, 0.07, 0.07), 0, 0.52, z), 0x6a4022)); const o = G(); o.add(bake(p)); return o; }
export function shrine() { const o = G(), parts = [paint(T(Bx(2.6, 0.5, 2.6), 0, 0.25, 0), 0xe8e0d0), paint(T(Bx(2.0, 1.8, 2.0), 0, 1.4, 0), 0xf6f0e0), paint(T(Co(1.4, 2.4, 4), 0, 3.5, 0, 1, 1, 1, 0, PI / 4), 0xff9a3a), paint(T(S(0.2, 8), 0, 4.8, 0), 0xffc21a), paint(T(Bx(0.9, 1.2, 0.05), 0, 1.2, 1.01), 0xc8582a)]; parts.push(paint(T(Cy(0.02, 0.02, 1.6, 4), 0.6, 5.3, 0), 0x5a3a1a), paint(T(Bx(0.02, 0.4, 0.6), 0.6, 5.9, 0.3), 0xff8a1a)); o.add(bake(parts)); return o; }

// ---------------- the farm plots and the crops ----------------
// a plot of 9 × 9 m: a raised earth bund around the soil
export function plotBase(size = 9) { const o = G(), soil = new THREE.Mesh(new THREE.PlaneGeometry(size, size), texMat(soilTex, size / 3, size / 3)); soil.rotation.x = -PI / 2; soil.position.y = 0.06; o.add(soil); o.userData.soil = soil; const parts = []; for (const sd of [-1, 1]) { parts.push(paint(T(Bx(size + 0.6, 0.3, 0.4), 0, 0.12, sd * (size / 2 + 0.1)), 0x8a6a42), paint(T(Bx(0.4, 0.3, size + 0.6), sd * (size / 2 + 0.1), 0.12, 0), 0x8a6a42)); } o.add(bake(parts)); return o; }
// weeds and stones on an uncleared plot
export function weeds(size = 9) { seed = 31; const parts = []; for (let i = 0; i < 40; i++) parts.push(paint(T(Co(rnd(0.15, 0.35), rnd(0.4, 1.0), 5), rnd(-size / 2 + 0.5, size / 2 - 0.5), 0.35, rnd(-size / 2 + 0.5, size / 2 - 0.5), 1, 1, 1, rnd(-0.3, 0.3), 0, rnd(-0.3, 0.3)), pick([0x5a8a2a, 0x7a9a3a, 0x4a6a22, 0x9aa04a]))); for (let i = 0; i < 9; i++) { const r = rnd(0.2, 0.5); parts.push(paint(T(new THREE.DodecahedronGeometry(r, 0), rnd(-4, 4), r * 0.5, rnd(-4, 4), 1, 0.7, 1, rnd(0, 3)), pick([0x8a8478, 0x9a9488, 0x7a7468]))); } const o = G(); o.add(bake(parts)); return o; }
// one plant of each crop at each stage (0 seedling … 3 ready); the plots draw them instanced
export function cropPlant(crop, stage) {
  const k = [0.25, 0.55, 0.85, 1][stage], parts = [];
  if (crop === 'wheat') { const g = stage === 3 ? 0xe8c050 : stage === 2 ? 0xb8b850 : 0x5aa83a; for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, x = Math.cos(a) * 0.08, z = Math.sin(a) * 0.08; parts.push(paint(T(Cy(0.012, 0.02, 0.9 * k, 4), x, 0.45 * k, z, 1, 1, 1, Math.sin(a) * 0.15, 0, Math.cos(a) * 0.15), g)); if (stage >= 2) parts.push(paint(T(Cy(0.03, 0.022, 0.2, 6), x * 1.6, 0.9 * k + 0.08, z * 1.6, 1, 1, 1, Math.sin(a) * 0.25, 0, Math.cos(a) * 0.25), stage === 3 ? 0xd8a838 : 0x9aa84a)); } }
  else if (crop === 'rice') { const g = stage === 3 ? 0xd8c060 : 0x4ac83a; for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; parts.push(paint(T(Cy(0.008, 0.02, 0.7 * k, 4), Math.cos(a) * 0.05, 0.35 * k, Math.sin(a) * 0.05, 1, 1, 1, Math.sin(a) * 0.35, 0, Math.cos(a) * 0.35), g)); } if (stage === 3) for (let i = 0; i < 4; i++) { const a = i * 1.6; parts.push(paint(T(S(0.04, 6), Math.cos(a) * 0.18, 0.62, Math.sin(a) * 0.18, 1, 2, 1), 0xe8c870)); } }
  else if (crop === 'mustard') { parts.push(paint(T(Cy(0.015, 0.025, 1.0 * k, 5), 0, 0.5 * k, 0), 0x4a8a2a)); for (let i = 0; i < 4; i++) parts.push(paint(T(S(0.09, 6), Math.cos(i * 1.6) * 0.1, 0.25 * k + i * 0.08, Math.sin(i * 1.6) * 0.1, 1.4, 0.3, 0.7), 0x3a8a2a)); if (stage >= 2) for (let i = 0; i < 6; i++) parts.push(paint(T(S(0.06, 6), Math.cos(i) * 0.08, 1.0 * k + (i % 2) * 0.06, Math.sin(i) * 0.08), stage === 3 ? 0xffd21a : 0xd8e04a)); }
  else { parts.push(paint(noisy(T(S(0.28 * k + 0.05, 8), 0, 0.22 * k + 0.05, 0, 1, 0.8, 1), 0.05, 4), 0x3a8a2a)); if (stage >= 2) for (let i = 0; i < 4; i++) parts.push(paint(T(S(0.07, 8), Math.cos(i * 1.7) * 0.2, 0.2 * k + 0.08, Math.sin(i * 1.7) * 0.2), stage === 3 ? pick([0xe8302a, 0xff8a1a, 0xe8302a, 0x7a3aa8]) : 0x8ac84a)); }
  return bake(parts).geometry;
}
// ---------------- animals ----------------
export function chicken(col = 0xf4f0e8) {
  const g = G(), parts = [paint(T(S(0.22, 12), 0, 0.3, 0, 1, 0.9, 1.25), col), paint(T(S(0.13, 10), 0, 0.5, -0.22), col), paint(T(Co(0.04, 0.1, 6), 0, 0.48, -0.36, 1, 1, 1, -PI / 2), 0xffa21a), paint(T(S(0.05, 6), 0, 0.64, -0.2, 0.6, 1.2, 1.6), 0xe8202a), paint(T(S(0.03, 6), 0, 0.4, -0.3, 0.6, 1.2, 0.8), 0xe8202a), paint(T(Co(0.13, 0.3, 6), 0, 0.42, 0.25, 1, 1, 0.5, 0.8), col)];
  for (const sd of [-1, 1]) parts.push(paint(T(S(0.025, 6), sd * 0.07, 0.53, -0.3), 0x101010), paint(T(Cy(0.015, 0.015, 0.2, 4), sd * 0.07, 0.1, 0), 0xffa21a));
  g.add(bake(parts, MAT.gloss)); return g;
}
// ---------------- the world around: ground, roads, pond, hills, fields far away ----------------
export function ground() {
  const g = new THREE.PlaneGeometry(420, 420, 84, 84), p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = -y, d = Math.max(Math.abs(x) - 80, Math.abs(z) - 85, 0), n = 0.5 + 0.5 * Math.sin(x * 0.07) * Math.cos(z * 0.06); p.setZ(i, d > 0 ? Math.min(14, d * d * 0.004) * (0.5 + n) : 0); col.setHex(0x6aa83a).lerp(new THREE.Color(0x8ab84a), n * 0.6).lerp(new THREE.Color(0xa8a060), sstep(0.3, 1, Math.sin(x * 0.11 + 1) * Math.sin(z * 0.09)) * 0.35); c.set([col.r, col.g, col.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); g.rotateX(-PI / 2);
  const t = grassTex.clone(); t.needsUpdate = true; t.repeat.set(70, 70);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 1 })); return m;
}
export function road(x0, z0, x1, z1, tex = dirtTex, y = 0.03) { const w = x1 - x0, d = z1 - z0, g = new THREE.PlaneGeometry(w, d); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 6, uv.getY(i) * d / 6); const m = new THREE.Mesh(g, texMat(tex, 1, 1)); m.rotation.x = -PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); if (w < d) { m.rotation.z = 0; } return m; }
export const plaza = (x0, z0, x1, z1) => road(x0, z0, x1, z1, pavingTex, 0.04);
// the village pond: a round water surface (gently moving), stone ghat steps on one side, lily pads and reeds
const pondTex = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(255,255,255,${Math.random() * 0.25})`; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 1 + Math.random() * 2, 0, 0, 7); c.fill(); } });
pondTex.wrapS = pondTex.wrapT = THREE.RepeatWrapping; pondTex.repeat.set(4, 4);
export function pond(r = 9) {
  const o = G(), water = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshStandardMaterial({ color: 0x3a8ab0, map: pondTex, roughness: 0.15, transparent: true, opacity: 0.92 })); water.rotation.x = -PI / 2; water.position.y = 0.12; o.add(water); o.userData.water = water;
  const bank = new THREE.RingGeometry(r - 0.2, r + 1.6, 40, 1); bank.rotateX(-PI / 2); o.add(bake([paint(T(bank, 0, 0.08, 0), (x, y, z) => mix(0x8a7a52, 0x6a8a3a, sstep(r, r + 1.6, Math.hypot(x, z))))]));
  const steps = []; for (let i = 0; i < 4; i++) steps.push(paint(T(Bx(5, 0.25, 0.8), -r - 0.2 + i * 0.6, 0.1 + i * 0.2 - 0.5, 0, 1, 1, 1, 0, PI / 2), (x, y, z) => mix(0xb8b0a0, 0xd8d0c0, 0.5 + n3(x * 3, y, z * 3)))); o.add(bake(steps));
  const lp = lilyPads(7); lp.position.set(3, 0.14, -3); o.add(lp); const lp2 = lilyPads(5); lp2.position.set(-2, 0.14, 4); o.add(lp2);
  for (let i = 0; i < 6; i++) { const rd = reeds(), a = 0.6 + i * 0.6; rd.position.set(Math.cos(a) * (r + 0.4), 0, Math.sin(a) * (r + 0.4)); o.add(rd); }
  return o;
}
// far away: hills all round, mustard and wheat fields, electricity poles, a temple spire
export function backdrop() {
  const o = G();
  for (let i = 0; i < 26; i++) { const a = i / 26 * PI * 2, d = rnd(190, 240), h = hillMesh(i % 3 ? 'lagoon' : 'ghats', rnd(30, 48), rnd(18, 40)); h.position.set(Math.cos(a) * d, -2, Math.sin(a) * d); o.add(h); }
  const fields = []; for (let i = 0; i < 30; i++) { const a = rnd(0, PI * 2), d = rnd(100, 160), w = rnd(14, 30), dd = rnd(10, 24), x = Math.cos(a) * d, z = Math.sin(a) * d, g = new THREE.PlaneGeometry(w, dd); g.rotateX(-PI / 2); g.rotateY(rnd(0, PI)); g.translate(x, 0.5 + Math.max(0, (Math.max(Math.abs(x) - 80, Math.abs(z) - 85)) ** 2 * 0.004), z); fields.push(paint(g, pick([0xf0d020, 0xe8d84a, 0x8ac83a, 0xd8b850, 0x5aa83a]))); } o.add(bake(fields));
  return o;
}
export { palmTree };

// ---------------- tools in the player's hands (each a small group; the game swings it) ----------------
const wood = 0x8a5a2a, steel = 0xb8c0c8;
export function tool(kind) {
  const p = [];
  if (kind === 'axe') { p.push(paint(T(Cy(0.03, 0.035, 0.9, 6), 0, 0.45, 0), wood), paint(T(Bx(0.05, 0.2, 0.26), 0, 0.82, 0.1), steel)); }
  else if (kind === 'pick') { p.push(paint(T(Cy(0.03, 0.035, 0.9, 6), 0, 0.45, 0), wood), paint(T(Co(0.04, 0.32, 6), 0, 0.86, 0.17, 1, 1, 1, PI / 2), steel), paint(T(Co(0.04, 0.32, 6), 0, 0.86, -0.17, 1, 1, 1, -PI / 2), steel)); }
  else if (kind === 'hammer') { p.push(paint(T(Cy(0.025, 0.03, 0.5, 6), 0, 0.25, 0), wood), paint(T(Bx(0.08, 0.08, 0.2), 0, 0.5, 0), 0x5a5a60)); }
  else if (kind === 'can') { p.push(paint(T(Cy(0.14, 0.16, 0.26, 12), 0, 0.13, 0), 0x2a8a4a), paint(T(Cy(0.02, 0.03, 0.34, 6), 0, 0.2, -0.22, 1, 1, 1, -1.0), 0x2a8a4a), paint(T(To(0.1, 0.02, 4, 10, PI), 0, 0.3, 0.05, 1, 1, 1, 0, PI / 2), 0x2a8a4a)); }
  else if (kind === 'bucket') { p.push(paint(T(Cy(0.15, 0.12, 0.26, 12), 0, 0.13, 0), 0x9aa0a8), paint(T(To(0.14, 0.012, 4, 12, PI), 0, 0.26, 0), 0x6a6a70), paint(T(Cy(0.14, 0.14, 0.01, 12), 0, 0.22, 0), 0x4aa8e0)); }
  else if (kind === 'sickle') { p.push(paint(T(Cy(0.025, 0.03, 0.26, 6), 0, 0.13, 0), wood), paint(T(To(0.16, 0.018, 4, 12, PI * 1.1), 0, 0.38, 0.1, 1, 1, 1, 0, PI / 2), steel)); }
  else if (kind === 'seeds') { p.push(paint(T(S(0.16, 10), 0, 0.12, 0, 1, 1.15, 0.9), 0xd8c08a), paint(T(Cy(0.06, 0.1, 0.1, 8), 0, 0.3, 0), 0xc8a870)); }
  else if (kind === 'rod') { p.push(paint(T(Cy(0.012, 0.025, 2.6, 5), 0, 1.3, 0), 0x6a4a2a), paint(T(Cy(0.04, 0.04, 0.06, 8), 0, 0.3, 0.04, 1, 1, 1, PI / 2), 0x3a3a3e)); }
  else if (kind === 'fork') { p.push(paint(T(Cy(0.025, 0.03, 1.0, 6), 0, 0.5, 0), wood)); for (const x of [-0.06, 0, 0.06]) p.push(paint(T(Cy(0.008, 0.012, 0.22, 4), x, 1.1, 0), steel)); p.push(paint(T(S(0.12, 8), 0, 1.15, 0, 1, 0.6, 1), 0xd8b058)); }
  const o = G(); o.add(bake(p, MAT.gloss)); return o;
}
// ---------------- fun things ----------------
// a big mango tree full of mangoes (userData.mangoes: the fruit, shown or hidden)
export function mangoTree() {
  seed = 41; const parts = [paint(noisy(T(Cy(0.35, 0.55, 3.6, 10, false), 0, 1.8, 0), 0.06, 3), 0x6a4a32)], leaves = [];
  for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2, r = i ? rnd(1.6, 2.6) : 0; leaves.push(paint(noisy(T(new THREE.IcosahedronGeometry(rnd(1.6, 2.2), 2), Math.cos(a) * r, 4.4 + rnd(0, 1.4) + (i ? 0 : 1), Math.sin(a) * r, 1, 0.8, 1), 0.25, 1.2, i), (x, y, z, nx, ny) => mix(0x1e5a1a, 0x4a9a2a, sstep(-0.4, 0.8, ny) * 0.8 + n3(x, y, z) * 0.3))); }
  const o = G(); o.add(bake(parts)); o.add(bake(leaves));
  const mg = []; for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2 + rnd(-0.2, 0.2), r = rnd(2.5, 3.2), m = bake([paint(T(S(0.16, 10), 0, 0, 0, 0.85, 1.15, 0.85), (x, y) => mix(0x8ac83a, 0xffb21a, sstep(-0.1, 0.12, y))), paint(T(Cy(0.01, 0.01, 0.1, 4), 0, 0.2, 0), 0x3a5a1a)], MAT.gloss); m.position.set(Math.cos(a) * r, rnd(2.9, 3.7), Math.sin(a) * r); m.scale.setScalar(1.3); o.add(m); mg.push(m); }
  o.userData.mangoes = mg; return o;
}
export function mango() { return bake([paint(T(S(0.16, 10), 0, 0, 0, 0.85, 1.15, 0.85), (x, y) => mix(0x8ac83a, 0xffb21a, sstep(-0.1, 0.12, y)))], MAT.gloss); }
export function fish(col = 0xb8c8d8) { const g = new THREE.SphereGeometry(0.18, 10, 8); g.scale(0.6, 0.9, 2.2); const parts = [paint(g, (x, y) => mix(0xf4f4f4, col, sstep(-0.1, 0.1, y)))]; parts.push(paint(T(Co(0.14, 0.2, 4), 0, 0, 0.45, 0.3, 1, 1, PI / 2), col)); return bake(parts, MAT.gloss); }
// the peacock: blue body, a long green train that fans open into the famous dance (userData.fan: 0 … 1)
export function peacock() {
  const o = G(), body = [paint(T(S(0.25, 12), 0, 0.55, 0, 1, 1.1, 1.5), 0x1a4ab8), paint(T(Cy(0.05, 0.08, 0.5, 8), 0, 0.85, -0.25, 1, 1, 1, 0.4), 0x1a5ad8), paint(T(S(0.09, 10), 0, 1.1, -0.38), 0x1a5ad8), paint(T(Co(0.025, 0.1, 6), 0, 1.1, -0.5, 1, 1, 1, -PI / 2), 0xd8c8a0)];
  for (let i = 0; i < 3; i++) body.push(paint(T(Cy(0.004, 0.004, 0.16, 3), (i - 1) * 0.03, 1.24, -0.38), 0x1a3a8a), paint(T(S(0.018, 5), (i - 1) * 0.03, 1.32, -0.38), 0x1a5ad8));
  for (const sd of [-1, 1]) body.push(paint(T(Cy(0.015, 0.015, 0.5, 4), sd * 0.08, 0.25, 0), 0x8a7a6a));
  o.add(bake(body, MAT.gloss));
  const fan = G(); fan.position.set(0, 0.6, 0.3); o.add(fan); const feathers = [];
  for (let i = 0; i < 17; i++) { const f = G(), p = []; p.push(paint(T(Cy(0.008, 0.012, 1.4, 3), 0, 0.7, 0), 0x6a8a2a)); p.push(paint(T(S(0.09, 8), 0, 1.35, 0, 1, 1.3, 0.3), 0x2a8a4a), paint(T(S(0.05, 8), 0, 1.35, -0.02, 1, 1.2, 0.3), 0x1a4ab8), paint(T(S(0.025, 6), 0, 1.35, -0.035, 1, 1, 0.3), 0x0a1a3a)); f.add(bake(p, MAT.gloss)); f.userData.a = (i / 16 - 0.5) * 2.6; fan.add(f); feathers.push(f); }
  o.userData = { fan: 0, feathers, set(k) { for (const f of feathers) { f.rotation.set(-PI / 2 + k * (PI / 2 - 0.15), 0, f.userData.a * k * 0.95 + f.userData.a * 0.05, 'YXZ'); } } }; o.userData.set(0); return o;
}
export function kite(col = 0xff3a6a) { const s = new THREE.Shape(); s.moveTo(0, 0.7); s.lineTo(0.5, 0); s.lineTo(0, -0.7); s.lineTo(-0.5, 0); s.lineTo(0, 0.7); const g = new THREE.ShapeGeometry(s); const o = G(); o.add(bake([paint(g, (x, y) => (x * y > 0 ? col : 0xffd23f)), paint(T(Cy(0.01, 0.01, 1.4, 3), 0, 0, 0.01), 0x6a4a2a)], MAT.two)); const tail = []; for (let i = 0; i < 5; i++) tail.push(paint(T(Bx(0.12, 0.08, 0.01), 0, -0.8 - i * 0.22, 0, 1, 1, 1, 0, 0, i % 2 ? 0.4 : -0.4), i % 2 ? 0xffffff : col)); o.add(bake(tail, MAT.two)); return o; }
export function jetty() { const p = [paint(T(Bx(2.2, 0.15, 6), 0, 0.45, 0), (x, y, z) => mix(0x8a5a2a, 0xa8703a, 0.5 + 0.5 * Math.sin(z * 6)))]; for (const z of [-2.6, 0, 2.6]) for (const x of [-1, 1]) p.push(paint(T(Cy(0.08, 0.08, 1.2, 6), x, 0.1, z), 0x5a3a1a)); const o = G(); o.add(bake(p)); return o; }
export function stumps() { const p = []; for (const x of [-0.12, 0, 0.12]) p.push(paint(T(Cy(0.02, 0.02, 0.7, 5), x, 0.35, 0), 0xf4e8c8)); p.push(paint(T(Bx(0.3, 0.02, 0.03), 0, 0.71, 0), 0xf4e8c8)); const o = G(); o.add(bake(p)); return o; }
export function bat() { return bake([paint(T(Bx(0.1, 0.55, 0.03), 0, 0.42, 0), 0xe8d0a0), paint(T(Cy(0.02, 0.02, 0.3, 5), 0, 0.0, 0), 0x2a2a30)], MAT.gloss); }
// bamboo scaffolding around a building going up
export function scaffold(w, d, h) { const p = []; for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(paint(T(Cy(0.05, 0.05, h + 0.6, 5), sx * w / 2, (h + 0.6) / 2, sz * d / 2), 0xc8a860)); for (let y = 1; y < h; y += 1.3) { p.push(paint(T(Cy(0.04, 0.04, w, 5), 0, y, d / 2, 1, 1, 1, 0, 0, PI / 2), 0xb89850), paint(T(Cy(0.04, 0.04, w, 5), 0, y, -d / 2, 1, 1, 1, 0, 0, PI / 2), 0xb89850), paint(T(Cy(0.04, 0.04, d, 5), w / 2, y, 0, 1, 1, 1, PI / 2), 0xb89850), paint(T(Cy(0.04, 0.04, d, 5), -w / 2, y, 0, 1, 1, 1, PI / 2), 0xb89850)); } const o = G(); o.add(bake(p)); return o; }
// a soft glow (night lamps): an additive sprite
const glowTex = canvasTex(64, 64, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,230,160,1)'); g.addColorStop(0.35, 'rgba(255,200,110,.45)'); g.addColorStop(1, 'rgba(255,180,90,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); });
export function glow(size = 3, col = 0xffe0a0) { const m = new THREE.SpriteMaterial({ map: glowTex, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }); m.userData.flat = true; const s = new THREE.Sprite(m); s.scale.setScalar(size); return s; }
export function poolLight(r = 3) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffd890, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 })); m.rotation.x = -PI / 2; m.position.y = 0.08; return m; }
export function butterfly(col) { const o = G(), wings = []; for (const sd of [-1, 1]) { const w = G(), g = new THREE.CircleGeometry(0.13, 8); g.translate(sd * 0.12, 0, 0); g.rotateX(-PI / 2); w.add(bake([paint(g, col)], MAT.two)); o.add(w); wings.push(w); } o.userData.wings = wings; return o; }
