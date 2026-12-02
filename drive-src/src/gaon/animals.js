// APNA GAON – the animals: cows, buffaloes, bulls, the dog, a horse and a donkey (Quaternius Ultimate Animated Animal
// Pack, CC0), each with its own walk / gallop / eat / idle animations. Chickens come from chars.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
const KINDS = { cow: ['Cow', 0.36], bull: ['Bull', 0.4], dog: ['ShibaInu', 0.27], horse: ['Horse', 0.4], donkey: ['Donkey', 0.34] };
const NAMES = { idle: 'Idle', idle2: 'Idle_2', eat: 'Eating', walk: 'Walk', run: 'Gallop', jump: 'Gallop_Jump', sit: 'Idle_Headlow', moo: 'Idle_2', headlow: 'Idle_Headlow', kick: 'Attack_Kick', butt: 'Attack_Headbutt', dig: 'Eating', beg: 'Idle_2', bark: 'Attack' };
let SRC = {};
export async function loadAnimals(buf) { const ld = new GLTFLoader(); for (const [k, [f]] of Object.entries(KINDS)) { const g = await ld.parseAsync(await buf(f + '.glb'), ''); g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); SRC[k] = g; } }
const tints = new Map();
export function animal(kind, tint) {
  const src = SRC[kind], [, sc] = KINDS[kind], o = SkeletonUtils.clone(src.scene); o.scale.setScalar(sc);
  if (tint !== undefined) o.traverse(q => { if (q.isMesh) { const k = q.material.uuid + tint; let m = tints.get(k); if (!m) { m = q.material.clone(); m.color.multiply(new THREE.Color(tint)); tints.set(k, m); } q.material = m; } });
  const g = new THREE.Group(); g.add(o); const b = new Beast(g, o, src.animations, kind); b.play('idle'); b.update(0.01); return b;
}
export class Beast {
  constructor(obj, inner, clips, kind) { this.obj = obj; this.kind = kind; this.mixer = new THREE.AnimationMixer(inner); this.clips = clips; this.acts = {}; this.clip = ''; this.speed = 0; this.play('idle', 0); this.mixer.update(Math.random() * 3); }
  play(n, fade = 0.3) { if (n === this.clip) return this; const nm = NAMES[n] || n, c = this.clips.find(a => a.name.endsWith('|' + nm)) || this.clips.find(a => a.name.endsWith('|Idle')); let a = this.acts[c.name]; if (!a) a = this.acts[c.name] = this.mixer.clipAction(c); const b = this.cur; a.reset().play(); if (b && b !== a) a.crossFadeFrom(b, fade, false); this.cur = a; this.clip = n; return this; }
  update(dt) { this.mixer.update(dt); }
}
