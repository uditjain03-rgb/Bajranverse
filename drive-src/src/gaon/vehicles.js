// APNA GAON – the farm machines: a tractor (with a plough, a seed drill or a trolley behind it), a combine harvester,
// and the bullock cart pulled by two real bulls. Simple driving: steer, accelerate, brake; the wheels turn.
import * as THREE from 'three';
const PI = Math.PI;
const mat = new Map(), M = (c, o = {}) => { const k = c + JSON.stringify(o); let m = mat.get(k); if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.55, metalness: o.m ?? 0.1 }); mat.set(k, m); } return m; };
const mesh = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; return o; };
const box = (w, h, d, c, x, y, z, o) => mesh(new THREE.BoxGeometry(w, h, d), M(c, o), x, y, z);
function wheel(r, w, tread = true) {
  const g = new THREE.Group(), tyre = new THREE.CylinderGeometry(r, r, w, 28, 1); tyre.rotateZ(PI / 2); g.add(mesh(tyre, M(0x1c1c1e, { r: 0.95 })));
  if (tread) for (let i = 0; i < 18; i++) { const l = new THREE.BoxGeometry(w * 1.02, 0.07, r * 0.22); const m = mesh(l, M(0x141416, { r: 1 })); const a = i / 18 * PI * 2; m.position.set(0, Math.cos(a) * r, Math.sin(a) * r); m.rotation.x = a + 0.4; g.add(m); }
  const rim = new THREE.CylinderGeometry(r * 0.58, r * 0.58, w * 1.04, 20); rim.rotateZ(PI / 2); g.add(mesh(rim, M(0xf0c020, { m: 0.3 })));
  const hub = new THREE.CylinderGeometry(r * 0.18, r * 0.18, w * 1.12, 10); hub.rotateZ(PI / 2); g.add(mesh(hub, M(0x8a8a8a, { m: 0.6 })));
  return g;
}
// the tractor (front at +z): red bonnet, big rear wheels, the seat and steering wheel, a canopy, lamps
export function tractor(col = 0xc8202a) {
  const o = new THREE.Group(), body = new THREE.Group(); o.add(body);
  body.add(box(0.95, 0.8, 2.0, col, 0, 1.25, 1.05, { r: 0.35, m: 0.25 }), box(0.86, 0.6, 0.06, 0x1a1a1c, 0, 1.2, 2.06));
  for (let i = 0; i < 6; i++) body.add(box(0.8, 0.03, 0.04, 0xc8ced6, 0, 0.96 + i * 0.09, 2.09, { m: 0.8, r: 0.3 }));
  body.add(box(0.7, 0.45, 1.6, 0x2a2a2e, 0, 0.72, 0.95), box(1.2, 0.14, 1.2, 0x2a2a2e, 0, 0.86, -0.4));
  const ex = new THREE.CylinderGeometry(0.06, 0.07, 1.0, 10); body.add(mesh(ex, M(0x2a2a2e), 0.33, 2.0, 1.45));
  for (const sd of [-1, 1]) { const g = new THREE.CylinderGeometry(0.98, 0.98, 0.56, 20, 1, true, -1.2, 2.4); g.rotateZ(PI / 2); body.add(mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide }), sd * 0.92, 0.92, -0.45, 0, 0, 0)); }
  body.add(box(0.55, 0.12, 0.5, 0x1a1a1a, 0, 1.35, -0.55), box(0.55, 0.5, 0.1, 0x1a1a1a, 0, 1.62, -0.82));
  const sw = new THREE.TorusGeometry(0.2, 0.03, 6, 18); sw.rotateX(PI / 2 + 0.6); body.add(mesh(sw, M(0x1a1a1a), 0, 1.85, 0.12)); body.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6), M(0x1a1a1a), 0, 1.55, 0.3, -0.6));
  for (const [x, z] of [[-0.62, -0.9], [0.62, -0.9], [-0.62, 0.35], [0.62, 0.35]]) body.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), M(0x2a2a2e), x, 2.25, z));
  body.add(box(1.5, 0.06, 1.6, 0x2a8a4a, 0, 3.0, -0.28));
  for (const sd of [-1, 1]) { body.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 14), new THREE.MeshBasicMaterial({ color: 0xfff6d8 }), sd * 0.32, 1.55, 2.08, PI / 2)); }
  body.add(box(0.3, 0.12, 0.6, 0x2a2a2e, 0, 0.6, -1.25));   // the hitch
  const wheels = [];
  for (const sd of [-1, 1]) { const w = wheel(0.82, 0.5); w.position.set(sd * 0.95, 0.82, -0.45); o.add(w); wheels.push({ w, r: 0.82, front: false }); const f = wheel(0.42, 0.24); const piv = new THREE.Group(); piv.position.set(sd * 0.72, 0.42, 1.55); piv.add(f); o.add(piv); wheels.push({ w: f, r: 0.42, front: true, piv }); }
  const seat = new THREE.Object3D(); seat.position.set(0, 1.05, -0.45); o.add(seat);
  const hitch = new THREE.Object3D(); hitch.position.set(0, 0.6, -1.55); o.add(hitch);
  return { obj: o, body, wheels, seat, hitch, kind: 'tractor', len: 3.6, wid: 2.2, max: 9, acc: 4, turn: 0.9 };
}
// implements: hang on the hitch, lowered into the soil while working
export function plough() { const o = new THREE.Group(); o.add(box(2.2, 0.12, 0.2, 0x2a5aa8, 0, 0, -0.3), box(0.15, 0.12, 0.9, 0x2a5aa8, 0, 0, 0.1)); for (let i = 0; i < 4; i++) { const d = new THREE.CylinderGeometry(0.32, 0.32, 0.04, 16); d.rotateZ(PI / 2); o.add(mesh(d, M(0xb8c0c8, { m: 0.7, r: 0.35 }), -0.8 + i * 0.53, -0.25, -0.35 - (i % 2) * 0.25, 0, 0.35, 0)); } o.userData = { kind: 'plough', w: 2.4, ico: '🚜', label: 'PLOUGH' }; return o; }
export function seeder() { const o = new THREE.Group(); o.add(box(2.4, 0.5, 0.6, 0x2a8a3a, 0, 0.25, -0.5), box(2.5, 0.1, 0.7, 0xf0c020, 0, 0.55, -0.5)); for (let i = 0; i < 7; i++) o.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 6), M(0x2a2a2e), -1.05 + i * 0.35, -0.2, -0.65)); o.add(box(0.15, 0.1, 0.6, 0x2a2a2e, 0, 0.0, 0.1)); o.userData = { kind: 'seeder', w: 2.5, ico: '🌱', label: 'SEED DRILL' }; return o; }
export function trolley(col = 0x2a6ab0) { const o = new THREE.Group(); o.add(box(2.0, 0.12, 3.2, 0x3a2a1a, 0, 0.55, -2.2)); for (const sd of [-1, 1]) o.add(box(0.06, 0.7, 3.2, col, sd * 0.97, 0.95, -2.2)); o.add(box(2.0, 0.7, 0.06, col, 0, 0.95, -3.78), box(2.0, 0.7, 0.06, col, 0, 0.95, -0.62), box(0.12, 0.1, 1.2, 0x2a2a2e, 0, 0.4, 0.0)); for (const sd of [-1, 1]) { const w = wheel(0.5, 0.3); w.position.set(sd * 1.15, 0.5, -2.3); o.add(w); } const load = new THREE.Group(); load.position.set(0, 1.0, -2.2); o.add(load); o.userData = { kind: 'trolley', w: 2.2, ico: '🛒', label: 'TROLLEY', load }; return o; }
// the combine harvester (front at +z): a wide header with a turning reel, the cabin, the grain tank, the unloading pipe
export function harvester(col = 0x2a8a3a) {
  const o = new THREE.Group(), body = new THREE.Group(); o.add(body);
  body.add(box(2.4, 1.8, 4.0, col, 0, 1.6, -0.4, { r: 0.4, m: 0.2 }), box(1.6, 1.2, 1.4, 0x2a2a2e, 0, 3.1, 0.8), box(1.5, 1.0, 0.06, 0x8ac8e8, 0, 3.15, 1.52, { m: 0.5, r: 0.1 }), box(2.2, 1.0, 2.0, col, 0, 3.0, -1.4), box(2.5, 0.06, 2.1, 0xf0c020, 0, 3.52, -1.4));
  body.add(box(4.4, 0.5, 1.4, 0xf0c020, 0, 0.6, 2.4), box(4.4, 0.08, 0.3, 0x2a2a2e, 0, 0.35, 3.05));
  const reel = new THREE.Group(); reel.position.set(0, 1.25, 2.6); for (let i = 0; i < 6; i++) { const b = box(4.2, 0.05, 0.05, 0xd82a1a, 0, Math.cos(i / 6 * PI * 2) * 0.45, Math.sin(i / 6 * PI * 2) * 0.45); reel.add(b); } const ax = new THREE.CylinderGeometry(0.05, 0.05, 4.4, 8); ax.rotateZ(PI / 2); reel.add(mesh(ax, M(0x2a2a2e))); body.add(reel);
  const pipe = new THREE.CylinderGeometry(0.18, 0.18, 3.2, 10); pipe.rotateZ(PI / 2); body.add(mesh(pipe, M(col), 2.4, 3.4, -1.6, 0, 0, 0.2));
  const wheels = []; for (const sd of [-1, 1]) { const w = wheel(0.9, 0.6); w.position.set(sd * 1.35, 0.9, 0.6); o.add(w); wheels.push({ w, r: 0.9 }); const b = wheel(0.5, 0.35); const piv = new THREE.Group(); piv.position.set(sd * 1.1, 0.5, -2.2); piv.add(b); o.add(piv); wheels.push({ w: b, r: 0.5, front: true, piv, rear: true }); }
  const seat = new THREE.Object3D(); seat.position.set(0, 2.55, 0.8); o.add(seat);
  return { obj: o, body, wheels, seat, reel, kind: 'harvester', len: 5.5, wid: 4.4, max: 6, acc: 2.5, turn: 0.7 };
}
// the bullock cart: a wooden cart on two big spoked wheels, a yoke; two bulls (loaded models) walk in front
export function bullockCart(bullModel) {
  const o = new THREE.Group(), body = new THREE.Group(), wd = M(0x8a5a2a, { r: 0.9 }); o.add(body);
  body.add(box(1.6, 0.1, 2.4, 0x8a5a2a, 0, 1.05, -0.6, { r: 0.9 })); for (const sd of [-1, 1]) { body.add(box(0.06, 0.45, 2.4, 0x7a4a22, sd * 0.8, 1.32, -0.6, { r: 0.9 })); const pole = new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6); pole.rotateX(PI / 2 - 0.06); body.add(mesh(pole, wd, sd * 0.25, 1.0, 1.8)); }
  body.add(box(2.4, 0.12, 0.14, 0x6a4018, 0, 1.25, 3.0, { r: 0.9 }));
  const wheels = []; for (const sd of [-1, 1]) { const g = new THREE.Group(); const rim = new THREE.TorusGeometry(0.75, 0.06, 6, 24); rim.rotateY(PI / 2); g.add(mesh(rim, wd)); for (let i = 0; i < 10; i++) { const s = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 5), wd); s.rotation.x = i / 10 * PI; g.add(s); } const hub = new THREE.CylinderGeometry(0.12, 0.12, 0.25, 8); hub.rotateZ(PI / 2); g.add(mesh(hub, wd)); g.position.set(sd * 1.0, 0.75, -0.6); o.add(g); wheels.push({ w: g, r: 0.75 }); }
  const bulls = []; if (bullModel) for (const sd of [-1, 1]) { const b = bullModel(); b.obj.position.set(sd * 0.75, 0, 3.4); o.add(b.obj); bulls.push(b); }
  const seat = new THREE.Object3D(); seat.position.set(0, 1.15, 0.5); o.add(seat);
  const load = new THREE.Group(); load.position.set(0, 1.15, -0.8); o.add(load);
  return { obj: o, body, wheels, seat, bulls, load, kind: 'cart', len: 6, wid: 2.2, max: 3.2, acc: 1.5, turn: 0.8 };
}
// driving: v.speed, v.steer; returns the distance moved this frame
export function drive(v, dt, gas, brake, steer) {
  const fwd = gas - brake;
  if (fwd > 0) v.speed = Math.min(v.max, v.speed + v.acc * fwd * dt); else if (fwd < 0) v.speed = Math.max(-v.max * 0.4, v.speed + v.acc * 1.6 * fwd * dt); else v.speed *= Math.exp(-1.6 * dt);
  if (Math.abs(v.speed) < 0.02 && !fwd) v.speed = 0;
  v.steer += (steer - v.steer) * (1 - Math.exp(-6 * dt));
  const turn = v.steer * v.turn * Math.min(1, Math.abs(v.speed) / 2) * Math.sign(v.speed); v.ry += turn * dt;
  const d = v.speed * dt; v.x += Math.sin(v.ry) * d; v.z += Math.cos(v.ry) * d;
  for (const w of v.wheels) { w.w.rotation.x += d / w.r; if (w.piv) w.piv.rotation.y = v.steer * 0.45 * (w.rear ? -1 : 1); }
  if (v.reel) v.reel.rotation.x += dt * 3 * Math.min(1, Math.abs(v.speed) + (v.working ? 1 : 0));
  if (v.bulls) for (const b of v.bulls) { b.play(Math.abs(v.speed) > 0.2 ? 'walk' : 'idle'); b.update(dt * Math.max(0.6, Math.abs(v.speed) / 2)); }
  if (v.kind === 'bike') v.body.rotation.z += (-v.steer * Math.min(1, Math.abs(v.speed) / 6) * 0.35 - v.body.rotation.z) * Math.min(1, dt * 6);
  v.obj.position.set(v.x, 0, v.z); v.obj.rotation.y = v.ry; v.body.position.y = Math.abs(v.speed) > 0.5 ? Math.sin(performance.now() / 60) * 0.015 : 0;
  return d;
}
// the motorbike (a classic 'Bullet'): front at +z; it leans into turns
export function bike(col = 0x1a1a1e) {
  const o = new THREE.Group(), body = new THREE.Group(); o.add(body); const chrome = { m: 0.9, r: 0.2 };
  const wf = wheel(0.34, 0.12, false), wr = wheel(0.34, 0.14, false); wf.position.set(0, 0.34, 0.72); wr.position.set(0, 0.34, -0.68); body.add(wf, wr);
  body.add(box(0.36, 0.3, 0.62, col, 0, 0.92, 0.18, { r: 0.25, m: 0.4 }));   // the tank
  body.add(box(0.3, 0.1, 0.62, 0x3a2a1a, 0, 0.92, -0.38, { r: 0.9 }));   // the seat
  body.add(box(0.34, 0.34, 0.5, 0x2a2a2e, 0, 0.58, -0.05, { m: 0.6 }), box(0.12, 0.12, 0.7, 0xc8c8cc, 0.2, 0.42, -0.45, chrome));   // engine, silencer
  body.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 8), M(0xc8c8cc, chrome), 0, 0.82, 0.62, 0.35), mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 8), M(0xc8c8cc, chrome), 0, 1.15, 0.5, 0, 0, PI / 2));   // fork, handlebar
  body.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 14), M(0xfff6c8, { r: 0.2 }), 0, 1.02, 0.7, PI / 2));   // headlamp
  body.add(box(0.2, 0.04, 0.5, col, 0, 0.72, 0.75), box(0.22, 0.04, 0.6, col, 0, 0.72, -0.72));   // mudguards
  const seat = new THREE.Object3D(); seat.position.set(0, 1.0, -0.3); body.add(seat);
  return { obj: o, body, wheels: [{ w: wf, r: 0.34 }, { w: wr, r: 0.34 }], seat, kind: 'bike', len: 2.1, wid: 0.9, max: 12, acc: 6, turn: 1.9 };
}
