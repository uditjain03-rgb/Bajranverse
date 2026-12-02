// Dev tool: the Apna Gaon villagers (humans.js) in a studio, for checking clothes, tools and animations.
import * as THREE from 'three';
import { loadHumans, villager } from '../src/gaon/humans.js';
import * as C from '../src/gaon/chars.js';
const r = new THREE.WebGLRenderer({ antialias: true }); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace; document.body.appendChild(r.domElement);
const sc = new THREE.Scene(); sc.background = new THREE.Color(0x9ad0f0); const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 100);
sc.add(new THREE.HemisphereLight(0xeaf4ff, 0x8a7a5a, 1.4)); const sun = new THREE.DirectionalLight(0xfff0d8, 2.6); sun.position.set(-3, 7, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 }); sc.add(sun);
const g = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshLambertMaterial({ color: 0x8ab85a })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; sc.add(g);
const all = [];
(async () => {
  await loadHumans(async n => (await fetch('gaon/' + n)).arrayBuffer());
  for (const s of window.LIST || []) { const v = villager(s); v.obj.position.set(s.x || 0, 0, s.z || 0); v.obj.rotation.y = s.ry || 0; if (s.tool) { const t = C.tool(s.tool); t.userData.kind = s.tool; v.hold(t); } v.play(s.clip || 'idle', 0); v.update(s.t || 0.5); sc.add(v.obj); all.push(v); }
  const V = window.VIEW || [[0, 1.4, 5], [0, 1, 0]]; cam.position.set(...V[0]); cam.lookAt(...V[1]);
  let t0 = performance.now(); (function f() { const t = performance.now(), dt = Math.min(0.05, (t - t0) / 1000); t0 = t; all.forEach(v => v.update(dt)); r.render(sc, cam); requestAnimationFrame(f); })(); window.READY = 1;
})();
