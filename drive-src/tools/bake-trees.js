// Dev tool (browser side): renders a Poly Haven tree from 8 directions into one picture (an "impostor" atlas).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
window.bake = async (url, elev = 0.32) => {
  const S = 512, r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(S * 4, S * 2); r.setClearColor(0x000000, 0); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  const sc = new THREE.Scene(), g = (await new GLTFLoader().loadAsync(url)).scene; sc.add(g);
  g.traverse(o => { if (o.isMesh) { const m = o.material; if (m.map) m.alphaTest = 0.5; m.side = THREE.DoubleSide; } });
  const bb = new THREE.Box3().setFromObject(g), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3()), R = Math.max(sz.x, sz.z) / 2, H = sz.y;
  const half = Math.max(H * 0.5 + 0.3, R + 0.3) * 1.04;
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 200); sc.add(new THREE.HemisphereLight(0xdcecff, 0x6a5a3a, 1.5));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.2); sc.add(key, key.target);
  r.setScissorTest(true);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, d = 60; cam.position.set(c.x + Math.sin(a) * Math.cos(elev) * d, bb.min.y + H / 2 + Math.sin(elev) * d, c.z + Math.cos(a) * Math.cos(elev) * d); cam.lookAt(c.x, bb.min.y + H / 2, c.z);
    key.position.set(cam.position.x + Math.cos(a) * 20, cam.position.y + 30, cam.position.z - Math.sin(a) * 20); key.target.position.set(c.x, bb.min.y + H / 2, c.z);
    const x = (i % 4) * S, y = (1 - Math.floor(i / 4)) * S; r.setViewport(x, y, S, S); r.setScissor(x, y, S, S); r.render(sc, cam);
  }
  return { png: r.domElement.toDataURL('image/png'), half, h: H, r: R, base: (bb.min.y + H / 2) - half - bb.min.y };
};
window.READY = 1;
