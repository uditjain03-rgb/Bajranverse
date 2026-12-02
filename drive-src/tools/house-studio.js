// Dev tool: the Apna Gaon buildings (houses.js) in a row, for checking styles. window.LIST = [{kind, style, x, z, ry}]
import * as THREE from 'three';
import { loadTextures } from '../src/gaon/village.js';
import { makeBuilding, randomStyle } from '../src/gaon/houses.js';
const r = new THREE.WebGLRenderer({ antialias: true }); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.3; document.body.appendChild(r.domElement);
const sc = new THREE.Scene(); sc.background = new THREE.Color(0x8ac8f4); const cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 300);
sc.add(new THREE.HemisphereLight(0xffffff, 0xd8d0b0, 2.0)); const sun = new THREE.DirectionalLight(0xfff6e8, 2.8); sun.position.set(-20, 40, 30); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 40, bottom: -40, far: 150 }); sc.add(sun);
const g = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: 0x9ab85a })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; sc.add(g);
let seed = 3; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
(async () => {
  await loadTextures('gaon/tex/');
  for (const s of window.LIST || []) { const b = makeBuilding(s.kind, s.style || randomStyle(s.kind, rnd)); b.position.set(s.x || 0, 0, s.z || 0); b.rotation.y = s.ry || 0; sc.add(b); }
  const V = window.VIEW || [[0, 10, 30], [0, 3, 0]]; cam.position.set(...V[0]); cam.lookAt(...V[1]); r.render(sc, cam); window.__ready = 1;
})();
