// APNA GAON – the cast. Cute big-head cartoon villagers and animals, made in code, with a real joint skeleton
// (hips, knees, shoulders, elbows, wrists, neck) so they hold real tools and act out every job: chopping, digging,
// watering, sowing, harvesting, hammering, fishing, batting, petting, dancing bhangra, laughing, waving...
// Toon shading (a few flat tones) and expressive faces (blink, smile, laugh, wow, angry, sleepy, talking mouth).
import * as THREE from 'three';
import { paint, T, bake, S, Cy, Co, To, Bx, mix } from '../common/sea.js';
const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// ---------------- materials: toon shading ----------------
const grad = (() => { const d = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]); const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; })();
export const TOON = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad });
const TOON2 = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad, side: THREE.DoubleSide });
const SHINE = new THREE.MeshBasicMaterial({ vertexColors: true });
const G = () => new THREE.Group();
function mk(parts, mat = TOON) { const m = bake(parts, mat); m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false; return m; }
const cap = (r, h, seg = 12) => new THREE.CapsuleGeometry(r, h, 4, seg);
const lathe = (pts, seg = 16) => new THREE.LatheGeometry(pts.slice().reverse().map(([x, y]) => new THREE.Vector2(x, y)), seg);   // listed top → bottom
const shade = (c, k) => { const o = new THREE.Color(c); o.multiplyScalar(k); return o.getHex(); };

// ---------------- a villager ----------------
// spec: { skin, top, topLen: 'kurta'|'shirt'|'blouse', bottom: 'pyjama'|'dhoti'|'saree'|'shorts'|'lehenga', bot, hair: 'short'|'bun'|'braid'|'bald'|'spiky'|'side',
//   hairCol, hat: 'pagdi'|'topi'|'cap'|'gamcha'|null, hatCol, stache: 'thin'|'curly'|'big'|null, beard, glasses, dupatta, bindi, belly (0…1), kid, old }
export function villager(spec = {}) {
  const s = Object.assign({ skin: 0xc68a5a, top: 0xf4f0e8, topLen: 'kurta', bottom: 'pyjama', bot: 0xf4f0e8, hair: 'short', hairCol: 0x1a1210, hat: null, hatCol: 0xff8a1a, stache: null, belly: 0, scale: 1 }, spec);
  const kid = !!s.kid, sc = s.scale * 1.25 * (kid ? 0.74 : 1), fem = s.bottom === 'saree' || s.bottom === 'lehenga' || s.topLen === 'blouse';
  const root = G(), body = G(); root.add(body);
  const J = {};
  const joint = (name, parent, x, y, z) => { const j = G(); j.position.set(x, y, z); parent.add(j); J[name] = j; return j; };
  const skin = s.skin, sk2 = shade(skin, 0.85), bw = 0.2 + s.belly * 0.06;
  // pelvis at hip height; legs hang from it
  const hipY = kid ? 0.36 : 0.42, pelvis = joint('pelvis', body, 0, hipY, 0);
  const legLen = hipY - 0.06, thigh = legLen * 0.52, shin = legLen - thigh;
  for (const sd of [-1, 1]) {
    const n = sd < 0 ? 'L' : 'R', hip = joint('hip' + n, pelvis, sd * 0.085, 0, 0), knee = joint('knee' + n, hip, 0, -thigh, 0);
    const legCol = s.bottom === 'shorts' ? skin : s.bot;
    hip.add(mk([paint(T(cap(0.065, thigh - 0.04), 0, -thigh / 2, 0), s.bottom === 'shorts' ? s.bot : legCol)]));
    const shinParts = [paint(T(cap(0.055, shin - 0.06), 0, -shin / 2 + 0.02, 0), s.bottom === 'dhoti' || s.bottom === 'shorts' ? skin : s.bot)];
    shinParts.push(paint(T(Bx(0.1, 0.06, 0.17), 0, -shin + 0.015, 0.03), s.old ? 0x5a3a1a : 0x8a4a22), paint(T(Bx(0.105, 0.015, 0.18), 0, -shin - 0.012, 0.03), 0x3a2a1a));
    knee.add(mk(shinParts));
  }
  // lower clothes over the hips (dhoti, saree, lehenga hang from the pelvis and sway with it)
  const low = [];
  if (s.bottom === 'dhoti') low.push(paint(T(lathe([[0.001, 0.02], [0.2, 0.02], [0.215, -0.1], [0.2, -0.2]]), 0, 0, 0, 1, 1, 0.8), s.bot));
  if (s.bottom === 'saree' || s.bottom === 'lehenga') low.push(paint(T(lathe([[0.001, 0.03], [0.19, 0.03], [0.24, -0.15], [0.28, -0.34], [0.27, -hipY + 0.04], [0.001, -hipY + 0.04]], 18), 0, 0, 0, 1, 1, 0.85), (x, y) => s.bottom === 'lehenga' && y < -hipY + 0.12 ? 0xffd23f : s.bot));
  if (s.bottom === 'shorts') low.push(paint(T(lathe([[0.001, 0.02], [0.18, 0.02], [0.19, -0.12], [0.001, -0.12]]), 0, 0, 0, 1, 1, 0.85), s.bot));
  if (low.length) pelvis.add(mk(low, TOON2));
  // the torso: kurta (long, flared), shirt, blouse; a round belly for the sarpanch
  const spine = joint('spine', pelvis, 0, 0.02, 0), tH = kid ? 0.34 : 0.4;
  const tp = [];
  if (s.topLen === 'kurta') tp.push(paint(lathe([[0.001, tH], [0.12, tH], [0.17, tH - 0.06], [bw + s.belly * 0.05, tH * 0.45], [bw + 0.01 + s.belly * 0.04, 0.05], [bw + 0.05, -0.16], [0.001, -0.16]], 18), (x, y, z) => (Math.abs(x) < 0.012 && z > 0 && y > tH * 0.55 ? shade(s.top, 0.75) : y < -0.12 ? shade(s.top, 0.9) : s.top)));
  else if (s.topLen === 'shirt') tp.push(paint(lathe([[0.001, tH], [0.12, tH], [0.17, tH - 0.06], [bw, tH * 0.45], [bw, 0.02], [bw - 0.01, -0.04], [0.001, -0.04]], 18), (x, y, z) => (Math.abs(x) < 0.01 && z > 0 ? 0xf4f4f4 : s.top)));
  else tp.push(paint(lathe([[0.001, tH], [0.12, tH], [0.16, tH - 0.06], [0.17, tH * 0.55], [0.15, tH * 0.4], [0.001, tH * 0.4]], 18), s.top), paint(T(Cy(0.15, 0.17, tH * 0.42, 16), 0, tH * 0.2, 0), skin));
  if (s.dupatta) tp.push(paint(T(To(0.15, 0.035, 6, 16, PI * 1.1), 0, tH - 0.08, 0.02, 1, 1.4, 1, 0.4, 0, -0.5), s.dupatta));
  if (s.bottom === 'saree') tp.push(paint(T(Bx(0.09, tH + 0.06, 0.24), -0.1, tH * 0.5, 0, 1, 1, 1, 0, 0, 0.45), s.bot));   // the pallu over the shoulder
  if (s.vest) tp.push(paint(lathe([[0.001, tH - 0.02], [0.13, tH - 0.02], [0.18, tH - 0.08], [bw + 0.012, tH * 0.45], [bw + 0.014, 0.0], [0.001, 0.0]], 18), (x, y, z) => (z > 0 && Math.abs(x) < 0.06 ? s.top : s.vest)));
  spine.add(mk(tp));
  // the arms: shoulder, elbow, wrist (the wrist carries the tool)
  const shY = tH - 0.05, up = kid ? 0.15 : 0.18, fore = kid ? 0.14 : 0.17;
  for (const sd of [-1, 1]) {
    const n = sd < 0 ? 'L' : 'R', sh = joint('sh' + n, spine, sd * (0.17 + s.belly * 0.04), shY, 0), el = joint('el' + n, sh, 0, -up, 0), wr = joint('wr' + n, el, 0, -fore, 0);
    const sleeve = s.topLen === 'blouse' ? skin : s.top;
    sh.add(mk([paint(T(cap(0.05, up - 0.02), 0, -up / 2, 0), sleeve), paint(T(S(0.06, 10), 0, 0, 0), sleeve)]));
    el.add(mk([paint(T(cap(0.043, fore - 0.03), 0, -fore / 2, 0), s.topLen === 'kurta' && !fem ? sleeve : skin)].concat(fem ? [paint(T(To(0.045, 0.012, 5, 10), 0, -fore + 0.03, 0, 1, 1, 1, PI / 2), 0xffc21a)] : [])));
    wr.add(mk([paint(T(S(0.055, 10), 0, -0.035, 0, 1, 1.1, 0.8), skin)]));
    const grip = G(); grip.position.set(0, -0.05, 0.01); grip.rotation.x = PI; wr.add(grip); J['grip' + n] = grip;
  }
  // neck and the big head
  const neck = joint('neck', spine, 0, tH + 0.01, 0), hr = kid ? 0.25 : 0.27, head = joint('head', neck, 0, 0.04 + hr * 0.92, 0);
  neck.add(mk([paint(T(Cy(0.05, 0.06, 0.08, 10), 0, 0.02, 0), sk2)]));
  const hp = [paint(T(S(hr, 22), 0, 0, 0, 1, 0.95, 0.96), skin), paint(T(S(0.038, 8), 0, -0.02, hr * 0.95), shade(skin, 0.92))];
  for (const sd of [-1, 1]) hp.push(paint(T(S(0.055, 10), sd * hr * 0.98, 0.0, 0, 0.5, 1, 0.8), skin));   // ears
  // hair
  const hc = s.hairCol;
  if (s.hair !== 'bald') hp.push(paint(T(S(hr * 1.04, 22, 12), 0, 0.02, -0.01, 1, 0.98, 1), (x, y, z) => (y > -0.02 + (z > 0 ? hr * 0.42 : -hr * 0.6) - Math.abs(x) * (z > 0 ? 0.3 : 0) ? hc : skin)));
  else hp.push(paint(T(S(hr * 1.02, 22, 12), 0, 0.0, -0.01, 1, 0.98, 1), (x, y, z) => (y < hr * 0.05 && z < hr * 0.3 && Math.abs(x) > hr * 0.6 ? 0xd8d8d8 : skin)));
  if (s.hair === 'bun') hp.push(paint(T(S(0.1, 12), 0, 0.12, -hr * 0.95), hc));
  if (s.hair === 'braid') for (let i = 0; i < 4; i++) hp.push(paint(T(S(0.055 - i * 0.006, 8), 0, -0.05 - i * 0.08, -hr * 0.95 - 0.02), hc));
  if (s.hair === 'spiky') for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.28; hp.push(paint(T(Co(0.06, 0.16, 6), Math.sin(a) * hr * 0.7, hr * 0.85, Math.cos(a) * hr * 0.3 - 0.04, 1, 1, 1, -0.3, 0, -a * 0.9), hc)); }
  if (s.hair === 'side') hp.push(paint(T(S(hr * 0.55, 12), hr * 0.35, hr * 0.62, hr * 0.35, 1.2, 0.45, 0.9, 0, 0, -0.3), hc));
  // hats: pagdi (turban), Gandhi topi, cap, gamcha
  if (s.hat === 'pagdi') { for (let i = 0; i < 4; i++) hp.push(paint(T(To(hr * (0.92 - i * 0.12), 0.07, 8, 20), 0, hr * (0.45 + i * 0.14), -0.01, 1, 1, 1.05, PI / 2 + 0.12, 0, 0), i % 2 ? s.hatCol : shade(s.hatCol, 0.85))); hp.push(paint(T(S(hr * 0.62, 12), 0, hr * 0.78, 0, 1, 0.55, 1), s.hatCol), paint(T(Bx(0.08, 0.22, 0.05), 0.07, hr * 1.05, hr * 0.62, 1, 1, 1, 0.2, 0, -0.3), s.hatCol)); }
  if (s.hat === 'topi') hp.push(paint(T(Bx(hr * 1.5, hr * 0.36, hr * 0.8), 0, hr * 0.72, -0.04, 1, 1, 1, -0.15), s.hatCol));
  if (s.hat === 'cap') hp.push(paint(T(new THREE.SphereGeometry(hr * 1.06, 18, 10, 0, PI * 2, 0, PI / 2), 0, hr * 0.18, -0.01), s.hatCol), paint(T(Cy(hr * 0.6, hr * 0.6, 0.02, 14), 0, hr * 0.22, hr * 0.7, 1, 1, 0.8), s.hatCol));
  if (s.hat === 'gamcha') hp.push(paint(T(To(hr * 0.98, 0.06, 6, 20), 0, hr * 0.5, 0, 1, 1, 1, PI / 2 + 0.1), s.hatCol));
  // moustache, beard, glasses, bindi, earrings
  if (s.stache === 'thin') hp.push(paint(T(Bx(0.16, 0.025, 0.04), 0, -0.075, hr * 0.92), hc));
  if (s.stache === 'big' || s.stache === 'curly') for (const sd of [-1, 1]) { hp.push(paint(T(cap(0.028, 0.09, 8), sd * 0.055, -0.07, hr * 0.92, 1, 1, 1, 0, 0, sd * 1.25), s.stache === 'curly' ? 0xf4f4f4 : hc)); if (s.stache === 'curly') hp.push(paint(T(To(0.03, 0.013, 5, 10), sd * 0.12, -0.04, hr * 0.88, 1, 1, 1, 0, 0, 0), 0xf4f4f4)); }
  if (s.beard) hp.push(paint(T(S(hr * 0.62, 14), 0, -hr * 0.45, hr * 0.42, 1, 0.75, 0.6), (x, y) => (y < -0.1 || Math.abs(x) > 0.1 ? s.beard : skin)));
  if (s.bindi) hp.push(paint(T(S(0.014, 6), 0, 0.1, hr * 0.97), 0xe8202a));
  if (s.earrings) for (const sd of [-1, 1]) hp.push(paint(T(To(0.022, 0.007, 5, 10), sd * hr * 0.98, -0.07, 0.02, 1, 1, 1, 0, PI / 2), 0xffc21a));
  head.add(mk(hp));
  if (s.glasses) { const g = []; for (const sd of [-1, 1]) g.push(paint(T(To(0.05, 0.008, 5, 14), sd * 0.085, 0.035, hr * 0.97), 0x2a2a2a)); g.push(paint(T(Bx(0.06, 0.01, 0.01), 0, 0.04, hr * 1.0), 0x2a2a2a)); head.add(mk(g)); }
  // the face: eyes (blink, closed, wide), eyebrows, mouths
  const F = {}, ez = hr * 0.9, ey = 0.035;
  F.eyes = []; F.shut = []; F.brows = [];
  for (const sd of [-1, 1]) {
    const e = mk([paint(T(S(0.038, 12), 0, 0, 0, 0.8, 1.15, 0.5), 0x1a1210)], TOON); e.position.set(sd * 0.085, ey, ez); const gl = mk([paint(T(S(0.012, 6), 0.012, 0.018, 0.018), 0xffffff)], SHINE); e.add(gl); head.add(e); F.eyes.push(e);
    const c = mk([paint(T(To(0.032, 0.009, 5, 10, PI), 0, 0, 0), 0x1a1210)]); c.position.set(sd * 0.085, ey - 0.01, ez + 0.005); c.visible = false; head.add(c); F.shut.push(c);
    const b = mk([paint(T(cap(0.012, 0.05, 6), 0, 0, 0, 1, 1, 1, 0, 0, PI / 2), shade(hc, 1))]); b.position.set(sd * 0.085, ey + 0.075, ez - 0.005); head.add(b); F.brows.push(b);
    if (!s.stache && !s.beard) { const ch = mk([paint(T(S(0.035, 8), 0, 0, 0, 1, 0.6, 0.3), 0xff8a8a)]); ch.position.set(sd * 0.15, -0.04, hr * 0.84); ch.rotation.y = sd * 0.5; head.add(ch); }
  }
  const mz = hr * 0.93, my = -0.105;
  F.smile = mk([paint(T(To(0.045, 0.011, 5, 12, PI), 0, 0, 0, 1, 1, 1, 0, 0, PI), 0x5a1a1a)]); F.smile.position.set(0, my + 0.03, mz); head.add(F.smile);
  F.open = mk([paint(T(S(0.05, 12), 0, 0, 0, 1.1, 0.75, 0.35, 0, 0, 0), (x, y) => (y < -0.02 ? 0xe86a6a : 0x5a1010)), paint(T(Bx(0.07, 0.016, 0.02), 0, 0.022, 0.008), 0xffffff)]); F.open.position.set(0, my, mz - 0.005); head.add(F.open);
  F.oh = mk([paint(T(S(0.03, 10), 0, 0, 0, 0.9, 1.1, 0.4), 0x5a1010)]); F.oh.position.set(0, my, mz); head.add(F.oh);
  F.flat = mk([paint(T(To(0.04, 0.01, 5, 12, PI), 0, 0, 0, 1, 1, 1, 0, 0, 0), 0x5a1a1a)]); F.flat.position.set(0, my - 0.025, mz); head.add(F.flat);
  root.scale.setScalar(sc);
  const P = new Person(root, body, J, F, { kid, fem, hr });
  return P;
}

// ---------------- the pose engine ----------------
// Each frame a clip writes target angles; the joints ease toward them (so every change of action blends smoothly).
const JOINTS = ['pelvis', 'spine', 'neck', 'head', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR', 'hipL', 'kneeL', 'hipR', 'kneeR'];
const sin = Math.sin, cos = Math.cos, ab = x => Math.abs(sin(x));
export class Person {
  constructor(root, body, J, F, info) {
    this.obj = root; this.body = body; this.J = J; this.F = F; this.info = info; this.clip = 'idle'; this.t = Math.random() * 10; this.ct = 0; this.speed = 0;
    this.face = 'happy'; this.faceT = 0; this.blink = 2 + Math.random() * 3; this.talk = 0; this.tool = null; this.toolL = null; this.tgt = {}; this.y = 0; this.lift = 0;
    for (const j of JOINTS) this.tgt[j] = [0, 0, 0];
    this.setFace('happy');
  }
  play(clip) { if (clip !== this.clip) { this.clip = clip; this.ct = 0; } return this; }
  // hold a tool (a Group whose handle runs along +y from the grip) in the right (or left) hand
  hold(o, left) { const g = this.J[left ? 'gripL' : 'gripR']; const k = left ? 'toolL' : 'tool'; if (this[k]) g.remove(this[k]); this[k] = o || null; if (o) { g.add(o); o.traverse(q => { if (q.isMesh) q.castShadow = true; }); } }
  setFace(f, dur = 0) { this.face = f; this.faceT = dur; const F = this.F, shut = f === 'laugh' || f === 'sleep' || f === 'bliss';
    F.eyes.forEach(e => { e.visible = !shut; e.scale.set(f === 'wow' ? 1.25 : 1, f === 'wow' ? 1.25 : 1, 1); }); F.shut.forEach(e => { e.visible = shut; e.rotation.z = f === 'sleep' ? PI : 0; });
    F.smile.visible = f === 'happy' || f === 'bliss'; F.open.visible = f === 'laugh' || f === 'big'; F.oh.visible = f === 'wow' || f === 'scared'; F.flat.visible = f === 'angry' || f === 'sad' || f === 'sleep' || f === 'tired';
    F.brows.forEach((b, i) => { const sd = i ? 1 : -1; b.rotation.z = PI / 2 + (f === 'angry' ? sd * -0.5 : f === 'sad' || f === 'scared' ? sd * 0.45 : 0); b.position.y = 0.035 + (f === 'wow' || f === 'scared' ? 0.1 : 0.075); }); }
  set(j, x = 0, y = 0, z = 0) { const t = this.tgt[j]; t[0] = x; t[1] = y; t[2] = z; }
  update(dt) {
    this.t += dt; this.ct += dt; const t = this.ct, c = this.clip;
    for (const j of JOINTS) { const q = this.tgt[j]; q[0] = q[1] = q[2] = 0; }
    this.y = 0; this.lean = 0;
    (CLIPS[c] || CLIPS.idle).call(this, t, dt);
    const k = 1 - Math.exp(-(this.snap || 14) * dt); this.snap = 0;
    for (const j of JOINTS) { const o = this.J[j], q = this.tgt[j]; o.rotation.x += (q[0] - o.rotation.x) * k; o.rotation.y += (q[1] - o.rotation.y) * k; o.rotation.z += (q[2] - o.rotation.z) * k; }
    this.lift += (this.y - this.lift) * k; this.body.position.y = this.lift;
    // face: blink, talking mouth, timed expressions
    if (this.faceT > 0 && (this.faceT -= dt) <= 0) this.setFace('happy');
    if ((this.blink -= dt) <= 0) { this.blink = 2.5 + Math.random() * 3; this.bl = 0.12; }
    if (this.bl > 0) { this.bl -= dt; this.F.eyes.forEach(e => { e.scale.y = this.bl > 0 ? 0.15 : (this.face === 'wow' ? 1.25 : 1); }); }
    if (this.talk > 0) { this.talk -= dt; const o = sin(this.t * 22) > 0; this.F.open.visible = o; this.F.smile.visible = !o; if (this.talk <= 0) this.setFace(this.face); }
  }
}
// clips: t = time in the clip. Conventions (the person looks along +z): shoulder/hip x < 0 swings the limb forward,
// elbow x < 0 bends the forearm up/forward, knee x > 0 bends the shin back, spine/head x > 0 leans forward.
const CLIPS = {
  idle(t) { const b = sin(this.t * 2.2); this.set('spine', 0.02 * b); this.set('shL', 0.04, 0, -0.1 - 0.02 * b); this.set('shR', 0.04, 0, 0.1 + 0.02 * b); this.set('elL', -0.15); this.set('elR', -0.15); this.set('head', 0.03 * sin(this.t * 0.9), 0.25 * sin(this.t * 0.45), 0.04 * sin(this.t * 0.7)); this.y = 0.006 * b; },
  walk(t) { const p = this.t * 9.5, s = sin(p); this.set('hipL', -0.55 * s); this.set('hipR', 0.55 * s); this.set('kneeL', 0.7 * Math.max(0, sin(p + 1.2))); this.set('kneeR', 0.7 * Math.max(0, sin(p + PI + 1.2))); this.set('shL', 0.5 * s, 0, -0.12); this.set('shR', -0.5 * s, 0, 0.12); this.set('elL', -0.4); this.set('elR', -0.4); this.set('spine', 0.06, 0.08 * s); this.set('head', -0.04, -0.06 * s); this.y = 0.035 * ab(p); this.snap = 18; },
  run(t) { const p = this.t * 14, s = sin(p); this.set('hipL', -0.95 * s); this.set('hipR', 0.95 * s); this.set('kneeL', 1.3 * Math.max(0, sin(p + 1.3))); this.set('kneeR', 1.3 * Math.max(0, sin(p + PI + 1.3))); this.set('shL', 0.9 * s, 0, -0.2); this.set('shR', -0.9 * s, 0, 0.2); this.set('elL', -1.5); this.set('elR', -1.5); this.set('spine', 0.25, 0.12 * s); this.set('head', -0.2); this.y = 0.08 * ab(p); this.snap = 22; },
  // two-handed overhead swing (axe, pickaxe): wind up behind the head, strike down in front
  chop(t) { const ph = (t % 0.75) / 0.75, up = ph < 0.55 ? sm(ph / 0.55) : 1 - sm((ph - 0.55) / 0.12), a = -0.6 - up * 2.3;
    this.set('shL', a, 0, 0.25); this.set('shR', a, 0, -0.25); this.set('elL', -0.3); this.set('elR', -0.3); this.set('wrR', -0.6 + up * 0.4); this.set('wrL', 0);
    this.set('spine', 0.35 - up * 0.55); this.set('head', -0.1 + up * 0.15); this.set('hipL', -0.35); this.set('hipR', 0.25); this.set('kneeL', 0.3 + (1 - up) * 0.3); this.set('kneeR', 0.4); this.y = -0.04 * (1 - up); this.snap = 26; },
  hammer(t) { const ph = (t % 0.5) / 0.5, up = ph < 0.6 ? sm(ph / 0.6) : 1 - sm((ph - 0.6) / 0.15);
    this.set('shR', -0.5 - up * 1.6, 0, 0.1); this.set('elR', -0.6 - up * 0.6); this.set('wrR', -0.8); this.set('shL', -0.9, 0, -0.1); this.set('elL', -0.6);
    this.set('spine', 0.4); this.set('head', 0.2); this.set('hipL', -0.9); this.set('hipR', -0.9); this.set('kneeL', 1.4); this.set('kneeR', 1.4); this.y = -0.13; this.snap = 24; },
  water(t) { const w = sin(t * 3); this.set('shR', -1.05, 0, 0.15); this.set('elR', -0.35); this.set('wrR', -0.9 + w * 0.15); this.set('shL', -0.8, 0, -0.25); this.set('elL', -0.9); this.set('spine', 0.12, 0.15 * sin(t * 1.2)); this.set('head', 0.3); this.set('hipL', -0.1 + 0.15 * sin(t * 2.4)); this.set('hipR', 0.1 - 0.15 * sin(t * 2.4)); this.y = 0.01 * ab(t * 4.8); },
  sow(t) { const ph = (t % 0.8) / 0.8, sw = sin(ph * PI * 2); this.set('shR', -0.6 - 0.5 * Math.max(0, sw), 0, 0.4 + 0.6 * sw); this.set('elR', -0.4); this.set('shL', -0.9, 0, -0.2); this.set('elL', -1.3); this.set('spine', 0.15, -0.3 * sw); this.set('head', 0.15, -0.2 * sw); this.set('hipL', -0.15 * sin(t * 4)); this.set('hipR', 0.15 * sin(t * 4)); this.y = 0.02 * ab(t * 4); },
  // crouch and swipe with the sickle (clearing weeds, harvesting)
  reap(t) { const sw = sin(t * 7); this.set('hipL', -1.1); this.set('hipR', -0.7); this.set('kneeL', 1.6); this.set('kneeR', 1.2); this.y = -0.17; this.set('spine', 0.6, 0.25 * sw); this.set('head', 0.1);
    this.set('shR', -1.0, 0.4 * sw, 0.5 + 0.5 * sw); this.set('elR', -0.4); this.set('wrR', -1.2); this.set('shL', -0.7, 0, -0.3); this.set('elL', -0.8); this.snap = 20; },
  dig(t) { const ph = (t % 0.6) / 0.6, up = ph < 0.6 ? sm(ph / 0.6) : 1 - sm((ph - 0.6) / 0.14); const a = -0.5 - up * 1.9; this.set('shL', a, 0, 0.25); this.set('shR', a, 0, -0.25); this.set('elL', -0.4); this.set('elR', -0.4); this.set('wrR', -0.4); this.set('spine', 0.5 - up * 0.4); this.set('hipL', -0.5); this.set('hipR', 0.2); this.set('kneeL', 0.7); this.set('kneeR', 0.5); this.y = -0.05; this.snap = 26; },
  pet(t) { const p = sin(t * 9); this.set('hipL', -1.4); this.set('hipR', -0.4); this.set('kneeL', 2.0); this.set('kneeR', 2.2); this.y = -0.2; this.set('spine', 0.55); this.set('head', 0.3); this.set('shR', -1.1 - 0.25 * p, 0, 0.1); this.set('elR', -0.2); this.set('shL', -0.2, 0, -0.3); this.set('elL', -0.4); },
  carry(t) { const p = this.t * 9.5, s = sin(p); this.set('shL', -2.9, 0, -0.25); this.set('shR', -2.9, 0, 0.25); this.set('elL', -0.5); this.set('elR', -0.5); this.set('hipL', -0.4 * s * (this.speed > 0.3)); this.set('hipR', 0.4 * s * (this.speed > 0.3)); this.y = 0.02 * ab(p); },
  cheer(t) { const p = t * 9; this.set('shL', -2.7, 0, -0.5 + 0.2 * sin(p)); this.set('shR', -2.7, 0, 0.5 - 0.2 * sin(p)); this.set('elL', -0.3); this.set('elR', -0.3); this.y = 0.16 * ab(t * 5); this.set('kneeL', 0.4 * ab(t * 5)); this.set('kneeR', 0.4 * ab(t * 5)); this.set('head', -0.25); this.snap = 20; },
  // bhangra! hands up, shoulders bounce, legs kick on the beat, hop
  dance(t) { const b = t * 7.2, s = sin(b), hop = ab(b); this.set('shL', -2.6 + 0.3 * s, 0, -0.6); this.set('shR', -2.6 - 0.3 * s, 0, 0.6); this.set('elL', -0.5 + 0.4 * s); this.set('elR', -0.5 - 0.4 * s);
    const L = Math.floor(b / PI) % 2; this.set('hipL', L ? -0.9 : 0); this.set('kneeL', L ? 1.3 : 0.2); this.set('hipR', L ? 0 : -0.9); this.set('kneeR', L ? 0.2 : 1.3); this.set('spine', -0.1, 0.25 * s, 0.1 * s); this.set('head', -0.15, -0.2 * s, 0.15 * s); this.y = 0.12 * hop; this.snap = 24; },
  laugh(t) { const sh = sin(t * 30); this.set('spine', -0.3 + 0.05 * sh, 0, 0.05 * sh); this.set('head', -0.4 + 0.08 * sh); this.set('shL', -0.5, 0, -0.1); this.set('shR', -0.5, 0, 0.1); this.set('elL', -1.6); this.set('elR', -1.6); this.y = 0.02 * ab(t * 15); },
  wave(t) { this.set('shR', -0.3, 0, 2.5); this.set('elR', 0, 0, 0.5 * sin(t * 10)); this.set('shL', 0, 0, -0.1); this.set('head', -0.05, 0, 0.12); },
  talk(t) { const g = sin(t * 4); this.set('shR', -0.7 - 0.2 * g, 0, 0.3); this.set('elR', -1.2 + 0.3 * sin(t * 6)); this.set('shL', -0.3 + 0.2 * g, 0, -0.3); this.set('elL', -0.8); this.set('head', 0.05 * sin(t * 3), 0.15 * sin(t * 1.3), 0.05 * g); this.set('spine', 0.03 * g); },
  wow(t) { this.set('shL', -1.2, 0, -0.9); this.set('shR', -1.2, 0, 0.9); this.set('elL', -1.0); this.set('elR', -1.0); this.set('head', -0.15); this.set('spine', -0.15); this.y = t < 0.3 ? 0.18 * sin(t / 0.3 * PI) : 0; this.snap = 22; },
  angry(t) { const st = Math.floor(t * 6) % 2; this.set('hipL', st ? -0.6 : 0); this.set('kneeL', st ? 0.8 : 0); this.set('shL', -0.4, 0, -0.4); this.set('shR', -2.4 + 0.4 * sin(t * 14), 0, 0.3); this.set('elR', -0.8); this.set('elL', -1.8); this.set('spine', 0.15); this.set('head', 0.1, 0.2 * sin(t * 7)); this.snap = 24; },
  shoo(t) { const p = sin(t * 14); this.set('shL', -1.4 - 0.6 * p, 0, -0.3); this.set('shR', -1.4 + 0.6 * p, 0, 0.3); this.set('elL', -0.4); this.set('elR', -0.4); this.set('spine', 0.2); const r = this.t * 14, s = sin(r); if (this.speed > 0.5) { this.set('hipL', -0.9 * s); this.set('hipR', 0.9 * s); this.set('kneeL', 1.2 * Math.max(0, sin(r + 1.3))); this.set('kneeR', 1.2 * Math.max(0, sin(r + PI + 1.3))); this.y = 0.07 * ab(r); } this.snap = 22; },
  sit(t) { this.set('hipL', -1.5, 0.2); this.set('hipR', -1.5, -0.2); this.set('kneeL', 1.5); this.set('kneeR', 1.5); this.y = -0.2; this.set('shL', -0.5, 0, -0.1); this.set('shR', -0.5, 0, 0.1); this.set('elL', -0.8); this.set('elR', -0.8); this.set('head', 0.05 * sin(this.t), 0.2 * sin(this.t * 0.4)); },
  sleep(t) { CLIPS.sit.call(this, t); this.set('head', 0.55 + 0.05 * sin(this.t * 1.5), 0, 0.25); this.set('spine', 0.3 + 0.03 * sin(this.t * 1.5)); },
  fish(t) { this.set('shR', -1.0, 0, 0.1); this.set('elR', -0.6); this.set('wrR', -1.6 + (this.pull || 0) * 1.2); this.set('shL', -1.0, 0, -0.15); this.set('elL', -0.9); this.set('spine', 0.08 - (this.pull || 0) * 0.3); this.set('head', 0.2 - (this.pull || 0) * 0.3); this.set('hipL', -0.2); this.set('hipR', 0.15); },
  bat(t) { const s = this.swing || 0; this.set('spine', 0.25, 1.0 - s * 2.2); this.set('shR', -1.0 - s * 0.6, 0, 0.6 - s * 0.6); this.set('shL', -1.2 - s * 0.4, 0, -0.1 - s * 0.6); this.set('elR', -0.9); this.set('elL', -0.7); this.set('wrR', -0.5 - s * 0.8); this.set('hipL', -0.35); this.set('hipR', 0.25); this.set('kneeL', 0.5); this.set('kneeR', 0.5); this.set('head', 0.1, -0.9 + s * 0.6); this.y = -0.04; this.snap = s > 0 ? 40 : 14; },
  bowl(t) { const ph = clamp(t / 0.6, 0, 1); this.set('shR', 0.8 - ph * 4.0, 0, 0.2); this.set('shL', -1.2 + ph, 0, -0.4); this.set('spine', 0.4 * ph); this.set('hipL', -0.7 * ph); this.set('kneeR', 0.6 * ph); this.snap = 25; },
  push(t) { this.set('shL', -1.5, 0, -0.1); this.set('shR', -1.5, 0, 0.1); this.set('elL', -0.4); this.set('elR', -0.4); this.set('spine', 0.5); this.set('hipL', -0.8 + 0.4 * sin(t * 8)); this.set('hipR', 0.5 - 0.4 * sin(t * 8)); this.set('kneeL', 0.6); this.set('kneeR', 0.2); const sh = sin(t * 25); this.set('head', 0.2, 0.1 * sh); this.y = -0.03; },
  milk(t) { CLIPS.pet.call(this, t); const p = sin(t * 12); this.set('shR', -1.0 + 0.2 * p); this.set('shL', -1.0 - 0.2 * p, 0, -0.1); this.set('elL', -0.2); },
};
function sm(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }

// ---------------- tools ----------------
const WOOD = 0x8a5a2a, STEEL = 0xc8d0d8;
export function tool(kind) {
  const p = [];
  if (kind === 'axe') p.push(paint(T(Cy(0.025, 0.03, 0.75, 6), 0, 0.33, 0), WOOD), paint(T(Bx(0.04, 0.17, 0.2), 0, 0.64, 0.09), STEEL), paint(T(Bx(0.045, 0.05, 0.03), 0, 0.64, 0.19), 0xe8eef4));
  if (kind === 'pick') p.push(paint(T(Cy(0.025, 0.03, 0.75, 6), 0, 0.33, 0), WOOD), paint(T(Co(0.035, 0.28, 6), 0, 0.68, 0.15, 1, 1, 1, PI / 2), STEEL), paint(T(Co(0.035, 0.28, 6), 0, 0.68, -0.15, 1, 1, 1, -PI / 2), STEEL));
  if (kind === 'hammer') p.push(paint(T(Cy(0.02, 0.025, 0.38, 6), 0, 0.15, 0), WOOD), paint(T(Bx(0.07, 0.07, 0.16), 0, 0.36, 0.02), 0x5a5a62));
  if (kind === 'can') p.push(paint(T(Cy(0.11, 0.12, 0.2, 14), 0, -0.02, 0.12), 0x2aa85a), paint(T(Cy(0.015, 0.025, 0.28, 6), 0, 0.06, 0.32, 1, 1, 1, 1.1), 0x2aa85a), paint(T(Cy(0.04, 0.03, 0.04, 8), 0, 0.15, 0.44, 1, 1, 1, 1.1), 0x1a8a4a), paint(T(To(0.08, 0.015, 5, 12, PI), 0, 0.1, 0.06, 1, 1, 1, 0, PI / 2), 0x1a8a4a));
  if (kind === 'bucket') p.push(paint(T(Cy(0.12, 0.1, 0.2, 14), 0, -0.16, 0), 0xa8b0b8), paint(T(Cy(0.11, 0.11, 0.01, 14), 0, -0.07, 0), 0x5ac8f0), paint(T(To(0.115, 0.01, 4, 12, PI), 0, -0.06, 0, 1, 1, 1, 0, PI / 2), 0x6a6a70));
  if (kind === 'sickle') p.push(paint(T(Cy(0.02, 0.025, 0.18, 6), 0, 0.06, 0), WOOD), paint(T(To(0.12, 0.015, 4, 14, PI * 1.15), 0, 0.28, 0.08, 1, 1, 1, 0, PI / 2, 0), STEEL));
  if (kind === 'seeds') p.push(paint(T(S(0.12, 10), 0, -0.08, 0.06, 1, 1.15, 0.9), 0xd8c08a), paint(T(Cy(0.05, 0.08, 0.08, 8), 0, 0.06, 0.06), 0xc8a870), paint(T(Bx(0.08, 0.01, 0.06), 0, -0.04, 0.16), 0x8a6a3a));
  if (kind === 'rod') p.push(paint(T(Cy(0.01, 0.022, 2.4, 5), 0, 1.1, 0), 0x7a5a2a), paint(T(Cy(0.035, 0.035, 0.05, 8), 0, 0.15, 0.04, 1, 1, 1, PI / 2), 0x3a3a3e));
  if (kind === 'fork') { p.push(paint(T(Cy(0.02, 0.025, 0.9, 6), 0, 0.4, 0), WOOD)); for (const x of [-0.05, 0, 0.05]) p.push(paint(T(Cy(0.008, 0.01, 0.2, 4), x, 0.92, 0), STEEL)); p.push(paint(T(S(0.13, 8), 0, 0.96, 0.02, 1, 0.6, 1), 0xe8c060)); }
  if (kind === 'bat') p.push(paint(T(Cy(0.02, 0.02, 0.25, 6), 0, 0.05, 0), 0x2a2a30), paint(T(Bx(0.1, 0.5, 0.035), 0, 0.42, 0, 1, 1, 1), 0xe8d0a0));
  if (kind === 'stick') p.push(paint(T(Cy(0.015, 0.02, 0.8, 5), 0, 0.3, 0), WOOD));
  if (kind === 'basket') p.push(paint(T(Cy(0.2, 0.14, 0.16, 14, false), 0, -0.1, 0), (x, y) => (Math.floor(y * 40) % 2 ? 0xc8a060 : 0xa88040)), paint(T(S(0.15, 10), 0, -0.04, 0, 1, 0.4, 1), 0xffc21a));
  if (kind === 'pot') p.push(paint(T(S(0.13, 12), 0, -0.12, 0, 1, 0.85, 1), 0xd8a03a), paint(T(Cy(0.06, 0.08, 0.06, 10), 0, -0.01, 0), 0xc8902a));
  if (kind === 'phone') p.push(paint(T(Bx(0.06, 0.11, 0.015), 0, 0.03, 0.02), 0x1a1a22));
  const o = G(); if (p.length) o.add(mk(p)); return o;
}

// ---------------- animals ----------------
export class Critter {
  constructor(o, P, kind) { this.obj = o; this.P = P; this.kind = kind; this.clip = 'idle'; this.t = Math.random() * 9; this.ct = 0; this.speed = 0; this.y = 0; }
  play(c) { if (c !== this.clip) { this.clip = c; this.ct = 0; } return this; }
  update(dt) {
    this.t += dt; this.ct += dt; const P = this.P, t = this.t, c = this.clip, mv = c === 'walk' || c === 'run', f = c === 'run' ? 16 : 8, a = c === 'run' ? 0.9 : 0.45;
    const legs = P.legs || []; legs.forEach((l, i) => { const ph = t * f + (i === 0 || i === 3 ? 0 : PI); l.rotation.x = mv ? sin(ph) * a : c === 'dig' && i < 2 ? sin(t * 22 + i * PI) * 1.1 - 0.6 : c === 'sit' && i >= 2 ? -1.3 : c === 'beg' && i < 2 ? -1.6 : 0; });
    let y = mv ? ab(t * f) * (c === 'run' ? 0.12 : 0.04) : 0, pitch = 0;
    if (c === 'jump') { y = ab(t * 5) * 0.5; pitch = -0.3 * sin(t * 10); }
    if (c === 'sit') { pitch = -0.45; y = -0.05; } if (c === 'beg') { pitch = -1.0; y = 0.1 + ab(t * 6) * 0.05; } if (c === 'dig') pitch = 0.35; if (c === 'sleep') { y = -0.12; pitch = 0.05; }
    if (c === 'roll') { P.body.rotation.z = t * 8; } else P.body.rotation.z *= 0.8;
    P.body.position.y = (P.by || 0) + y; P.body.rotation.x += (pitch - P.body.rotation.x) * 0.2;
    if (P.tail) { P.tail.rotation.z = sin(t * (c === 'idle' || c === 'beg' || c === 'jump' || c === 'sit' ? 18 : 8)) * (P.kind === 'dog' ? 0.6 : 0.3); }
    if (P.head) { P.head.rotation.x = c === 'eat' ? 0.8 + sin(t * 6) * 0.1 : c === 'bark' || c === 'moo' ? -0.4 + ab(t * 8) * -0.2 : c === 'sleep' ? 0.4 : sin(t * 0.7) * 0.1; P.head.rotation.y = c === 'idle' ? sin(t * 0.5) * 0.4 : 0; }
    if (P.jaw) P.jaw.rotation.x = c === 'bark' || c === 'moo' ? ab(t * 10) * 0.5 : c === 'eat' ? ab(t * 6) * 0.25 : c === 'pant' || c === 'idle' && P.kind === 'dog' ? 0.15 + ab(t * 7) * 0.1 : 0;
    if (P.ears) P.ears.forEach((e, i) => { e.rotation.z = (i ? -1 : 1) * (0.3 + (mv ? ab(t * f) * 0.4 : sin(t * 2) * 0.05)); });
    if (P.wings) P.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (c === 'run' || c === 'flap' ? ab(t * 20) * 1.0 : 0.1); });
  }
}
function legRig(o, P, pts, len, r, col, hoof) { P.legs = pts.map(([x, z]) => { const j = G(); j.position.set(x, len, z); o.add(j); j.add(mk([paint(T(cap(r, len - r * 2), 0, -len / 2, 0), col), paint(T(Cy(r * 1.1, r * 1.15, r * 1.2, 8), 0, -len + r * 0.6, 0), hoof)])); return j; }); }
// Moti: a cute desi dog (indie), big head, floppy ears, curly tail, pink tongue
export function dog(col = 0xd8a060) {
  const o = G(), body = G(); o.add(body); const P = { kind: 'dog', body, by: 0 }, light = 0xf4e0c0, dark = shade(col, 0.6);
  body.add(mk([paint(T(cap(0.17, 0.32, 14), 0, 0.42, 0, 1, 1, 1, PI / 2), (x, y, z) => (y < 0.36 ? light : col))]));
  const head = G(); head.position.set(0, 0.62, 0.28); body.add(head); P.head = head;
  head.add(mk([paint(T(S(0.2, 18), 0, 0.05, 0, 1.05, 0.95, 1), (x, y, z) => (z > 0.1 && y < 0.04 ? light : col)), paint(T(S(0.1, 12), 0, -0.02, 0.17, 1, 0.8, 1.1), light), paint(T(S(0.04, 8), 0, 0.02, 0.28), 0x1a1210),
    paint(T(S(0.045, 10), -0.08, 0.09, 0.16, 0.8, 1.1, 0.5), 0x1a1210), paint(T(S(0.045, 10), 0.08, 0.09, 0.16, 0.8, 1.1, 0.5), 0x1a1210), paint(T(S(0.08, 8), -0.06, 0.2, -0.02, 1, 0.4, 1), dark)]));
  head.add(mk([paint(T(S(0.014, 6), -0.07, 0.11, 0.185), 0xffffff), paint(T(S(0.014, 6), 0.09, 0.11, 0.185), 0xffffff)], SHINE));
  const jaw = G(); jaw.position.set(0, -0.06, 0.12); head.add(jaw); P.jaw = jaw; jaw.add(mk([paint(T(S(0.07, 10), 0, -0.01, 0.06, 1, 0.45, 1), light), paint(T(S(0.04, 8), 0, -0.02, 0.12, 1, 0.3, 1.3), 0xff6a8a)]));
  P.ears = [-1, 1].map(sd => { const e = G(); e.position.set(sd * 0.15, 0.17, -0.02); head.add(e); e.add(mk([paint(T(S(0.08, 10), sd * 0.03, -0.08, 0, 0.55, 1.2, 0.3), dark)])); return e; });
  const tail = G(); tail.position.set(0, 0.5, -0.28); body.add(tail); P.tail = tail; tail.add(mk([paint(T(To(0.08, 0.035, 6, 12, PI * 1.3), 0, 0.08, -0.02, 1, 1, 1, 0, PI / 2, 0), col)]));
  body.add(mk([paint(T(To(0.13, 0.025, 6, 16), 0, 0.53, 0.2, 1, 1, 1, PI / 2.6), 0xe8302a), paint(T(S(0.035, 8), 0, 0.45, 0.31), 0xffc21a)]));   // a red collar with a bell
  legRig(body, P, [[-0.09, 0.17], [0.09, 0.17], [-0.09, -0.17], [0.09, -0.17]], 0.3, 0.045, col, light);
  o.traverse(q => { if (q.isMesh) q.castShadow = true; }); return new Critter(o, P, 'dog');
}
export function cow(dark) {
  const o = G(), body = G(); o.add(body); const P = { kind: 'cow', body }, c0 = dark ? 0x2a2624 : 0xf4f0e8, spot = dark ? 0x1a1816 : 0x3a2a22;
  body.add(mk([paint(T(cap(0.36, 0.7, 14), 0, 0.85, 0, 1, 0.95, 1, PI / 2), (x, y, z) => (!dark && Math.sin(x * 9) * Math.sin(z * 7 + 1) > 0.45 ? spot : c0)), paint(T(S(0.12, 10), 0, 0.55, -0.1, 1, 0.7, 1.2), 0xffb0b0)]));
  body.add(mk([paint(T(S(0.18, 12), 0, 1.15, 0.4, 1, 0.8, 1), c0)]));   // the hump of a desi cow
  const head = G(); head.position.set(0, 1.08, 0.62); body.add(head); P.head = head;
  head.add(mk([paint(T(S(0.25, 16), 0, 0, 0.05, 0.9, 1, 1.1), c0), paint(T(S(0.16, 12), 0, -0.1, 0.25, 1.1, 0.8, 0.8), dark ? 0x4a4040 : 0xffc8b8), paint(T(S(0.025, 6), -0.06, -0.08, 0.38), 0x3a2020), paint(T(S(0.025, 6), 0.06, -0.08, 0.38), 0x3a2020),
    paint(T(S(0.05, 10), -0.12, 0.08, 0.2, 0.8, 1, 0.5), 0x1a1210), paint(T(S(0.05, 10), 0.12, 0.08, 0.2, 0.8, 1, 0.5), 0x1a1210),
    paint(T(Co(0.045, 0.24, 8), -0.17, 0.24, 0, 1, 1, 1, 0, 0, 0.7), dark ? 0x3a3430 : 0xe8d8b0), paint(T(Co(0.045, 0.24, 8), 0.17, 0.24, 0, 1, 1, 1, 0, 0, -0.7), dark ? 0x3a3430 : 0xe8d8b0)]));
  head.add(mk([paint(T(S(0.016, 6), -0.105, 0.1, 0.24), 0xffffff), paint(T(S(0.016, 6), 0.135, 0.1, 0.24), 0xffffff)], SHINE));
  P.ears = [-1, 1].map(sd => { const e = G(); e.position.set(sd * 0.22, 0.06, -0.02); head.add(e); e.add(mk([paint(T(S(0.08, 8), sd * 0.06, 0, 0, 1.3, 0.5, 0.8), c0)])); return e; });
  body.add(mk([paint(T(To(0.2, 0.025, 6, 14), 0, 0.92, 0.55, 1, 1, 1, PI / 2.3), 0xe8302a), paint(T(Cy(0.06, 0.08, 0.1, 8), 0, 0.72, 0.68), 0xffc21a)]));   // collar and bell
  const tail = G(); tail.position.set(0, 1.05, -0.7); body.add(tail); P.tail = tail; tail.add(mk([paint(T(Cy(0.02, 0.02, 0.6, 5), 0, -0.3, -0.04), c0), paint(T(S(0.06, 8), 0, -0.6, -0.04, 1, 1.5, 1), spot)]));
  legRig(body, P, [[-0.2, 0.45], [0.2, 0.45], [-0.2, -0.45], [0.2, -0.45]], 0.62, 0.075, c0, 0x3a2a22);
  o.traverse(q => { if (q.isMesh) q.castShadow = true; }); return new Critter(o, P, 'cow');
}
export function goat(col = 0xf4f0e8) {
  const o = G(), body = G(); o.add(body); const P = { kind: 'goat', body };
  body.add(mk([paint(T(cap(0.2, 0.36, 12), 0, 0.55, 0, 1, 1, 1, PI / 2), col)]));
  const head = G(); head.position.set(0, 0.78, 0.34); body.add(head); P.head = head;
  head.add(mk([paint(T(S(0.15, 14), 0, 0, 0.05, 0.85, 1, 1.25), col), paint(T(S(0.04, 8), -0.075, 0.04, 0.16, 0.8, 1, 0.5), 0x1a1210), paint(T(S(0.04, 8), 0.075, 0.04, 0.16, 0.8, 1, 0.5), 0x1a1210), paint(T(Co(0.03, 0.2, 6), -0.06, 0.16, -0.02, 1, 1, 1, -0.5), 0x8a7a6a), paint(T(Co(0.03, 0.2, 6), 0.06, 0.16, -0.02, 1, 1, 1, -0.5), 0x8a7a6a), paint(T(Co(0.04, 0.12, 6), 0, -0.14, 0.12, 1, 1, 1, PI), 0xd8d0c0), paint(T(S(0.03, 6), 0, -0.04, 0.24), 0x8a6060)]));
  P.ears = [-1, 1].map(sd => { const e = G(); e.position.set(sd * 0.12, 0.03, 0); head.add(e); e.add(mk([paint(T(S(0.06, 8), sd * 0.05, 0, 0, 1.4, 0.4, 0.7), col)])); return e; });
  const jaw = G(); jaw.position.set(0, -0.06, 0.12); head.add(jaw); P.jaw = jaw; jaw.add(mk([paint(T(S(0.05, 8), 0, 0, 0.06, 1, 0.5, 1), col)]));
  const tail = G(); tail.position.set(0, 0.68, -0.34); body.add(tail); P.tail = tail; tail.add(mk([paint(T(Co(0.04, 0.12, 6), 0, 0.05, -0.02, 1, 1, 1, -0.6), col)]));
  legRig(body, P, [[-0.1, 0.2], [0.1, 0.2], [-0.1, -0.2], [0.1, -0.2]], 0.42, 0.04, col, 0x3a2a22);
  o.traverse(q => { if (q.isMesh) q.castShadow = true; }); return new Critter(o, P, 'goat');
}
export function chicken(col = 0xf4f0e8) {
  const o = G(), body = G(); o.add(body); const P = { kind: 'chicken', body };
  body.add(mk([paint(T(S(0.2, 14), 0, 0.3, 0, 1, 0.95, 1.15), col), paint(T(S(0.13, 12), 0, 0.5, 0.15), col), paint(T(Co(0.035, 0.09, 6), 0, 0.49, 0.3, 1, 1, 1, PI / 2), 0xffa21a), paint(T(S(0.045, 6), 0, 0.64, 0.15, 0.6, 1.2, 1.4), 0xe8202a), paint(T(S(0.03, 6), 0, 0.42, 0.26, 0.6, 1.3, 0.7), 0xe8202a),
    paint(T(S(0.028, 6), -0.07, 0.53, 0.25), 0x101010), paint(T(S(0.028, 6), 0.07, 0.53, 0.25), 0x101010), paint(T(Co(0.12, 0.25, 6), 0, 0.42, -0.2, 1, 1, 0.5, -0.8), col)]));
  P.wings = [-1, 1].map(sd => { const w = G(); w.position.set(sd * 0.18, 0.34, 0); body.add(w); w.add(mk([paint(T(S(0.1, 8), sd * 0.03, -0.03, 0, 0.35, 0.8, 1.2), shade(col, 0.85))])); return w; });
  legRig(body, P, [[-0.06, 0], [0.06, 0]], 0.14, 0.015, 0xffa21a, 0xffa21a);
  o.traverse(q => { if (q.isMesh) q.castShadow = true; }); return new Critter(o, P, 'chicken');
}
// the naughty monkey (a langur: grey fur, black face, long tail)
export function monkey() {
  const o = G(), body = G(); o.add(body); const P = { kind: 'monkey', body }, fur = 0xb8b0a0;
  body.add(mk([paint(T(cap(0.14, 0.22, 12), 0, 0.42, 0, 1, 1, 1, 0.5), fur)]));
  const head = G(); head.position.set(0, 0.68, 0.14); body.add(head); P.head = head;
  head.add(mk([paint(T(S(0.15, 14), 0, 0, 0, 1, 1, 0.95), fur), paint(T(S(0.1, 12), 0, -0.02, 0.08, 1, 1, 0.7), 0x2a2220), paint(T(S(0.03, 8), -0.04, 0.02, 0.15), 0xffffff), paint(T(S(0.03, 8), 0.04, 0.02, 0.15), 0xffffff), paint(T(S(0.017, 6), -0.04, 0.02, 0.175), 0x101010), paint(T(S(0.017, 6), 0.04, 0.02, 0.175), 0x101010)]));
  const jaw = G(); jaw.position.set(0, -0.07, 0.1); head.add(jaw); P.jaw = jaw; jaw.add(mk([paint(T(S(0.04, 8), 0, 0, 0.02, 1.2, 0.5, 0.8), 0xc84a4a)]));
  const tail = G(); tail.position.set(0, 0.3, -0.15); body.add(tail); P.tail = tail; tail.add(mk([paint(T(To(0.3, 0.025, 6, 14, PI * 1.2), 0, 0.3, -0.1, 1, 1, 1, 0, PI / 2, 0), fur)]));
  legRig(body, P, [[-0.1, 0.12], [0.1, 0.12], [-0.1, -0.1], [0.1, -0.1]], 0.3, 0.035, fur, 0x2a2220);
  o.traverse(q => { if (q.isMesh) q.castShadow = true; }); return new Critter(o, P, 'monkey');
}

// ---------------- the cast of the village ----------------
export const CAST = {
  me_boy: { skin: 0xc68a5a, top: 0xff6a2a, topLen: 'kurta', bottom: 'pyjama', bot: 0xf4f0e8, hair: 'spiky', hairCol: 0x1a1210, hat: 'gamcha', hatCol: 0xffc21a },
  me_girl: { skin: 0xc68a5a, top: 0xff4a8a, topLen: 'kurta', bottom: 'pyjama', bot: 0xffe8f0, hair: 'braid', hairCol: 0x1a1210, dupatta: 0xffc21a, bindi: 1, earrings: 1 },
  sarpanch: { skin: 0xa86b3c, top: 0xf4f0e8, topLen: 'kurta', bottom: 'dhoti', bot: 0xf4f0e8, hair: 'bald', hairCol: 0xd8d8d8, hat: 'pagdi', hatCol: 0xff8a1a, stache: 'curly', belly: 1, vest: 0x8a5a2a, old: 1 },
  ramu: { skin: 0x9a5a32, top: 0x6aa8d8, topLen: 'shirt', bottom: 'dhoti', bot: 0xf4f0e8, hair: 'short', hairCol: 0x3a3a3a, hat: 'gamcha', hatCol: 0xe8302a, stache: 'big' },
  shanti: { skin: 0xb07a4a, top: 0xffc21a, topLen: 'blouse', bottom: 'saree', bot: 0x2a9a5a, hair: 'bun', hairCol: 0x1a1210, bindi: 1, earrings: 1 },
  mohan: { skin: 0xc08050, top: 0xffd23f, topLen: 'shirt', bottom: 'pyjama', bot: 0x4a5a8a, hair: 'side', hairCol: 0x1a1210, stache: 'thin', belly: 0.6, hat: 'topi', hatCol: 0xf4f0e8 },
  masterji: { skin: 0xb88050, top: 0xd8c8a0, topLen: 'kurta', bottom: 'pyjama', bot: 0xf4f0e8, hair: 'short', hairCol: 0xc8c8c8, glasses: 1, stache: 'thin', old: 1, vest: 0x5a3a2a },
  kamla: { skin: 0xa86b3c, top: 0xe84a2a, topLen: 'blouse', bottom: 'saree', bot: 0xa82a6a, hair: 'bun', hairCol: 0x1a1210, bindi: 1, earrings: 1 },
  dadi: { skin: 0xb88050, top: 0xf4f0e8, topLen: 'blouse', bottom: 'saree', bot: 0xf4f0e8, hair: 'bun', hairCol: 0xe8e8e8, glasses: 1, old: 1 },
  pappu: { kid: 1, skin: 0xb07a4a, top: 0xff6a2a, topLen: 'shirt', bottom: 'shorts', bot: 0x2a5ab0, hair: 'spiky', hairCol: 0x1a1210 },
  munni: { kid: 1, skin: 0xb07a4a, top: 0xff4a9a, topLen: 'kurta', bottom: 'lehenga', bot: 0x8a3ad8, hair: 'braid', hairCol: 0x1a1210, bindi: 1 },
  golu: { kid: 1, skin: 0xa86b3c, top: 0x4ad88a, topLen: 'shirt', bottom: 'shorts', bot: 0x3a3a3a, hair: 'short', hairCol: 0x1a1210, belly: 0.8 },
  chotu: { kid: 1, skin: 0xc08050, top: 0xffd23f, topLen: 'shirt', bottom: 'shorts', bot: 0xa83a2a, hair: 'side', hairCol: 0x2a1a10, hat: 'cap', hatCol: 0x2a8ad8 },
  dhol: { skin: 0x9a5a32, top: 0xffd23f, topLen: 'kurta', bottom: 'dhoti', bot: 0xf4f0e8, hair: 'short', hairCol: 0x1a1210, hat: 'pagdi', hatCol: 0xe8302a, stache: 'big' },
  groom: { skin: 0xc08050, top: 0xfff0c8, topLen: 'kurta', bottom: 'pyjama', bot: 0xfff0c8, hair: 'short', hairCol: 0x1a1210, hat: 'pagdi', hatCol: 0xd8302a, stache: 'thin' },
};
