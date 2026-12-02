// APNA GAON – the villagers: real-proportioned humans (Quaternius Universal Base Characters, CC0) dressed in modular
// outfits, with Indian clothing added on top (pagdi, gamcha, dhoti, saree with pallu, dupatta) and tools in their
// hands, animated with the Universal Animation Library (farming, chopping, watering, driving, dancing, talking…).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
const PI = Math.PI;
// our names → animation clips
export const CLIP = { idle: 'Idle_Loop', walk: 'Walk_Loop', jog: 'Jog_Fwd_Loop', run: 'Sprint_Loop', drive: 'Driving_Loop', chop: 'TreeChopping_Loop', harvest: 'Farm_Harvest', plant: 'Farm_PlantSeed', water: 'Farm_Watering', fix: 'Fixing_Kneeling', hammer: 'Fixing_Kneeling', interact: 'Interact', pickup: 'PickUp_Table', push: 'Push_Loop', dance: 'Dance_Loop', sit: 'Sitting_Idle_Loop', sittalk: 'Sitting_Talking_Loop', talk: 'Idle_Talking_Loop', crouch: 'Crouch_Idle_Loop', carry: 'Walk_Carry_Loop', fold: 'Idle_FoldArms_Loop', yes: 'Yes', no: 'Idle_No_Loop', eat: 'Consume', phone: 'Idle_TalkingPhone_Loop', throw: 'OverhandThrow', open: 'Chest_Open', swing: 'Sword_Attack' };
const ONCE = new Set(['yes', 'throw', 'open', 'swing', 'pickup', 'interact', 'eat']);
let A = null;   // the loaded parts
export async function loadHumans(buf) {   // buf(name) → ArrayBuffer of assets/gaon/<name>
  const ld = new GLTFLoader(), get = async n => ld.parseAsync(await buf(n), '');
  const names = ['Superhero_Male', 'Superhero_Female', 'Male_Peasant', 'Female_Peasant', 'Hair_Beard', 'Hair_Buns', 'Hair_SimpleParted', 'Hair_Long', 'Hair_Buzzed', 'anims1', 'anims2'];
  const g = await Promise.all(names.map(n => get(n + '.glb'))); A = {}; names.forEach((n, i) => { A[n] = g[i]; });
  A.clips = {}; for (const c of [...A.anims1.animations, ...A.anims2.animations]) A.clips[c.name] = c;
  for (const k of names.slice(0, 9)) A[k].scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; } });
}
const matCache = new Map();
function tinted(m, col, key) { const k = m.uuid + key; let n = matCache.get(k); if (!n) { n = m.clone(); n.color.set(col); if (n.roughness !== undefined) { n.roughness = Math.max(n.roughness, 0.75); n.metalness = 0; n.metalnessMap = null; } matCache.set(k, n); } return n; }
const flat = (c, o = {}) => { const k = 'f' + c + JSON.stringify(o); let m = matCache.get(k); if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o }); matCache.set(k, m); } return m; };
// cloth with a woven look (a tiny canvas texture), for pagdis, dhotis, sarees
const clothTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 64); for (let i = 0; i < 64; i += 2) { x.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.04})`; x.fillRect(0, i, 64, 1); x.fillRect(i, 0, 1, 64); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
const cloth = (c, side = THREE.FrontSide, border) => { const k = 'c' + c + side + border; let m = matCache.get(k); if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, map: clothTex, side }); matCache.set(k, m); } return m; };
const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

// spec: { fem, skin (0 darker…1 lighter), hair: 'parted'|'buzzed'|'long'|'buns'|'bald', beard, hairCol, top (shirt/kurta colour), bottom (trousers),
//   wear: 'kurta'|'dhoti'|'saree'|'plain', cloth (dhoti / saree colour), border, hat: 'pagdi'|'gamcha'|'topi'|null, hatCol, dupatta, mustache, glasses, old, kid }
export function villager(spec = {}) {
  const s = Object.assign({ fem: false, hair: 'parted', hairCol: 0x16100c, top: 0xf2ead8, bottom: 0x4a3a2a, wear: 'kurta', cloth: 0xf4f0e6, hat: null, hatCol: 0xff8a1a }, spec);
  const body = SkeletonUtils.clone(A[s.fem ? 'Superhero_Female' : 'Superhero_Male'].scene);
  const bones = {}; body.traverse(o => { if (o.isBone) bones[o.name] = o; });
  const skinTone = new THREE.Color().setHSL(0.07, 0.42, 0.34 + (s.skin ?? 0.4) * 0.2);
  body.traverse(o => { if (!o.isMesh) return; if (/Superhero/i.test(o.material.name)) { o.material = tinted(o.material, skinTone.clone().multiplyScalar(2.1), 'skin' + skinTone.getHex()); if (!o.material.userData.glow) { o.material.userData.glow = 1; o.material.roughness = 0.6; o.material.emissive = skinTone.clone().multiplyScalar(0.22); } } if (/Hair|Eyebrow/i.test(o.material.name) || /Eyebrows/.test(o.name)) o.material = tinted(o.material, s.hairCol, 'h' + s.hairCol); });
  const add = (src, f) => { const sc = A[src].scene; sc.traverse(m => { if (!m.isSkinnedMesh) return; if (f && !f(m)) return; const c = m.clone(); c.bind(new THREE.Skeleton(m.skeleton.bones.map(b => bones[b.name] || b), m.skeleton.boneInverses), m.bindMatrix); c.frustumCulled = false; c.castShadow = true; c.material = /Peasant|Ranger/.test(m.material.name) ? tinted(m.material, /Legs/.test(m.name) ? s.bottom : /Feet/.test(m.name) ? 0x5a3a22 : s.top, (/Legs/.test(m.name) ? 'l' + s.bottom : /Feet/.test(m.name) ? 'f' : 't' + s.top)) : /Hair/.test(m.material.name) ? tinted(m.material, s.hairCol, 'h' + s.hairCol) : /Regular/.test(m.material.name) ? tinted(m.material, skinTone.clone().multiplyScalar(2.1), 'arm' + skinTone.getHex()) : m.material; body.add(c); }); };
  // the outfit: shirt (kurta) and trousers; a dhoti or saree hides the trouser legs
  add(s.fem ? 'Female_Peasant' : 'Male_Peasant', m => !(s.wear === 'dhoti' || s.wear === 'saree') || !/Legs/.test(m.name));
  const hairFile = { parted: 'Hair_SimpleParted', buzzed: 'Hair_Buzzed', long: 'Hair_Long', buns: 'Hair_Buns' }[s.hair]; if (hairFile && s.hat !== 'pagdi') add(hairFile); if (s.beard) add('Hair_Beard');
  // Indian clothes, made to fit the skeleton (bone-attached, they move with the body)
  const head = bones.Head, pelvis = bones.pelvis, spine = bones.spine_03, tL = bones.thigh_l, tR = bones.thigh_r;
  // attach a piece to a bone, placed in the character's own upright space (x right, y up, z forward) relative to the bone's
  // rest position, whatever the bone's own axes are
  body.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(body.matrixWorld).invert();
  const att = (bone, mesh, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const B = new THREE.Matrix4().multiplyMatrices(inv, bone.matrixWorld), bp = new THREE.Vector3().setFromMatrixPosition(B); const want = new THREE.Matrix4().compose(bp.add(new THREE.Vector3(x, y, z)), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)); const loc = new THREE.Matrix4().copy(B).invert().multiply(want); loc.decompose(mesh.position, mesh.quaternion, mesh.scale); mesh.castShadow = true; bone.add(mesh); return mesh; };
  // bone axes on this rig: local +y runs along the bone; measure the head size once
  const HY = s.fem ? 0.135 : 0.15;   // the top of the head above the head bone
  if (s.hat === 'pagdi') { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.095 + (i === 1 ? 0.006 : 0), 0.032, 8, 24), cloth(i % 2 ? s.hatCol : new THREE.Color(s.hatCol).multiplyScalar(0.85).getHex())); m.rotation.x = PI / 2; m.rotation.z = i * 0.6; m.position.y = i * 0.03; m.scale.set(1, 1.15, 1); g.add(m); } const top = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 8, 0, PI * 2, 0, PI / 2), cloth(s.hatCol)); top.position.y = 0.04; top.scale.set(1, 0.55, 1.12); g.add(top); const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.012), cloth(s.hatCol)); tail.position.set(0.02, -0.04, -0.12); tail.rotation.x = -0.2; g.add(tail); att(head, g, 0, HY - 0.04, -0.005, -0.12); }
  if (s.hat === 'gamcha') { const m = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.026, 8, 24), cloth(s.hatCol)); m.scale.set(1, 1.14, 1); att(head, m, 0, HY - 0.035, -0.005, PI / 2 - 0.15); }
  if (s.hat === 'topi') { const m = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.065, 0.2), cloth(0xf4f0e6)); att(head, m, 0, HY, -0.01, -0.12); }
  if (s.wear === 'dhoti') { const m = new THREE.Mesh(lathe([[0.15, 0.04], [0.17, -0.12], [0.16, -0.5], [0.13, -0.78], [0.001, -0.78]]), cloth(s.cloth, THREE.DoubleSide)); att(pelvis, m, 0, 0.05, 0); m.scale.set(1, 1, 0.82); }
  if (s.wear === 'saree') { const sk = new THREE.Mesh(lathe([[0.15, 0.06], [0.19, -0.15], [0.23, -0.55], [0.26, -0.86], [0.001, -0.86]]), cloth(s.cloth, THREE.DoubleSide)); att(pelvis, sk, 0, 0, 0); sk.scale.set(1, 1, 0.85);
    const pallu = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.025), cloth(s.cloth)); att(spine, pallu, 0.05, 0.02, 0.1, -0.15, 0, -0.5); const border = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.03), cloth(s.border || 0xffc21a)); border.position.y = -0.3; pallu.add(border); }
  if (s.dupatta) { const d = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 20, PI * 1.15), cloth(s.dupatta)); att(spine, d, 0, 0.12, 0.02, 0.35, 0, PI * 0.5 - PI * 0.57 + PI); }
  if (s.glasses) { const g = new THREE.Group(); for (const sd of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 6, 14), flat(0x222222)); r.position.set(sd * 0.032, 0, 0); g.add(r); } att(head, g, 0, 0.065, 0.1); }
  const root = new THREE.Group(); root.add(body); if (s.kid) root.scale.setScalar(0.66); else if (s.fem) root.scale.setScalar(0.96);
  const v = new Villager(root, body, bones, s); v.play('idle'); v.update(0.01); return v;   // posed at once, even when it is far away and not animated yet
}
// a dhoti or saree hanging from the hips swings a little with the legs
function followLegs(m, tL, tR) { m.userData.legs = [tL, tR]; m.onBeforeRender = () => { const a = tL.rotation, b = tR.rotation; m.rotation.x = -((a.x + b.x) * 0.5) * 0.35; }; }
// tools held in the right hand (a Group whose handle runs along +y from the grip)
const TOOLROT = { axe: [0, 0, 0], pick: [0, 0, 0], hammer: [0, 0, 0], sickle: [0, 0, 0], can: [PI / 2, 0, 0], bucket: [PI, 0, 0], seeds: [PI, 0, 0], rod: [0, 0, 0], stick: [0, 0, 0], pot: [PI, 0, 0], basket: [PI, 0, 0], milk: [PI, 0, 0], bat: [0, 0, 0] };
export class Villager {
  constructor(root, body, bones, spec) {
    this.obj = root; this.body = body; this.bones = bones; this.spec = spec; this.mixer = new THREE.AnimationMixer(body); this.acts = {}; this.clip = ''; this.speed = 0; this.tool = null;
    this.grip = new THREE.Group(); bones.hand_r.add(this.grip); this.grip.position.set(0, 0.09, 0.02);
    this.play('idle', 0);
  }
  action(n) { let a = this.acts[n]; if (!a) { const c = A.clips[CLIP[n]] || A.clips.Idle_Loop; a = this.mixer.clipAction(c); if (ONCE.has(n)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } this.acts[n] = a; } return a; }
  play(n, fade = 0.25, ts = 1) { if (n === this.clip && !ONCE.has(n)) { this.action(n).timeScale = ts; return this; } const a = this.action(n), b = this.clip && this.acts[this.clip]; a.reset(); a.timeScale = ts; a.enabled = true; a.setEffectiveWeight(1); a.play(); if (b && b !== a) a.crossFadeFrom(b, fade, false); this.clip = n; this.ct = 0; return this; }
  done() { const a = this.acts[this.clip]; return !a || (ONCE.has(this.clip) && !a.isRunning()); }
  hold(o) { if (this.tool) this.grip.remove(this.tool); this.tool = o || null; if (o) { this.grip.add(o); const r = TOOLROT[o.userData.kind] || [0, 0, 0]; o.rotation.set(...r); o.traverse(q => { if (q.isMesh) q.castShadow = true; }); } }
  update(dt) { this.ct = (this.ct || 0) + dt; this.mixer.update(dt); }
}
