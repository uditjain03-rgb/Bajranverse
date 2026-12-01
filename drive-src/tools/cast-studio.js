// Dev tool: a studio page to look at the Apna Gaon cast (bundle with esbuild, open with window.LIST set).
import * as THREE from 'three';
import * as C from '../src/gaon/chars.js';
const r = new THREE.WebGLRenderer({ antialias: true }); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace; document.body.appendChild(r.domElement);
const sc = new THREE.Scene(); sc.background = new THREE.Color(0x9ad0f0); const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 100);
sc.add(new THREE.HemisphereLight(0xeaf4ff, 0x8a7a5a, 1.6)); const sun = new THREE.DirectionalLight(0xfff0d8, 2.6); sun.position.set(-4, 8, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); sc.add(sun);
const g = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshLambertMaterial({ color: 0x7ac04a })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; sc.add(g);
const list = window.LIST || [];
const all = [];
list.forEach(([k, clip, toolK, x, z, face], i) => {
  let o; if (C.CAST[k]) { o = C.villager(C.CAST[k]); if (toolK) o.hold(C.tool(toolK)); if (face) o.setFace(face); } else o = C[k]();
  o.play(clip); o.obj.position.set(x, 0, z); sc.add(o.obj); all.push(o);
});
const V = window.VIEW || [[0, 2.5, 9], [0, 0.8, 0]]; cam.position.set(...V[0]); cam.lookAt(...V[1]);
let t0 = performance.now(); function f() { const t = performance.now(), dt = Math.min(0.05, (t - t0) / 1000); t0 = t; all.forEach(o => o.update(dt)); r.render(sc, cam); requestAnimationFrame(f); } f();
