// Dev tool: look at the Quaternius Universal Base Characters (body + outfit + hair) playing Universal Animation Library clips.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
const r = new THREE.WebGLRenderer({ antialias: true }); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace; document.body.appendChild(r.domElement);
const sc = new THREE.Scene(); sc.background = new THREE.Color(0x9ad0f0); const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 100);
sc.add(new THREE.HemisphereLight(0xeaf4ff, 0x8a7a5a, 1.5)); const sun = new THREE.DirectionalLight(0xfff0d8, 2.4); sun.position.set(-3, 6, 5); sun.castShadow = true; sc.add(sun);
const g = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshLambertMaterial({ color: 0x7ac04a })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; sc.add(g);
const ld = new GLTFLoader(), get = f => ld.loadAsync(f);
const mixers = [];
(async () => {
  const A = [...(await get('UAL1.glb')).animations, ...(await get('UAL2.glb')).animations];
  for (const o of window.PROPS || []) { const gl = await get(o.glb); let n = o.node ? gl.scene.getObjectByName(o.node) : gl.scene; n = SkeletonUtils.clone(n); const bb = new THREE.Box3().setFromObject(n); if (o.h) n.scale.multiplyScalar(o.h / (bb.max.y - bb.min.y)); if (o.s) n.scale.setScalar(o.s); n.position.set(o.x, 0, o.z); n.rotation.y = o.ry || 0; n.traverse(q => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; } }); sc.add(n);
    if (o.clip) { const mx = new THREE.AnimationMixer(n); const c = gl.animations.find(a => a.name.endsWith(o.clip)); if (c) { mx.clipAction(c).play(); mx.update(o.t || 0.4); mixers.push(mx); } } }
  for (const [i, spec] of (window.LIST || []).entries()) {
    const base = await get(spec.body); const root = base.scene; sc.add(root); root.position.set(spec.x || 0, 0, spec.z || 0); root.rotation.y = spec.ry || 0;
    let skel = null; root.traverse(o => { if (o.isSkinnedMesh && !skel) skel = o.skeleton; if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; if (spec.hair && /Hair/.test(o.material.name)) { o.material = o.material.clone(); o.material.color.set(spec.hair); } } });
    const bones = {}; skel.bones.forEach(b => bones[b.name] = b);
    if (spec.hide) root.traverse(o => { if (o.isMesh && spec.hide.some(h => o.name.includes(h))) o.visible = false; });
    root.updateMatrixWorld(true); const neck = new THREE.Vector3(); (bones.neck_01 || bones.head).getWorldPosition(neck);
    if (spec.cut) root.traverse(o => { if (!o.isSkinnedMesh || !/Superhero/i.test(o.name)) return; const g = o.geometry, p = g.attributes.position, idx = g.index.array, keep = []; for (let i = 0; i < idx.length; i += 3) { const y = Math.max(p.getY(idx[i]), p.getY(idx[i + 1]), p.getY(idx[i + 2])); if (y > neck.y - 0.04) keep.push(idx[i], idx[i + 1], idx[i + 2]); } g.setIndex(keep); });
    if (spec.skin) { const t = await new THREE.TextureLoader().loadAsync(spec.skin); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; root.traverse(o => { if (o.isMesh && /Superhero/i.test(o.material.name)) { o.material.map = t; o.material.needsUpdate = true; } }); }
    for (const part of spec.parts || []) { const p = (await get(part)).scene; const ms = []; p.traverse(o => { if (o.isSkinnedMesh) ms.push(o); }); for (const m of ms) { if (spec.hair && /Hair/.test(m.material.name)) { m.material = m.material.clone(); m.material.color.set(spec.hair); } if (spec.cloth && /Peasant|Ranger/.test(m.material.name)) { m.material = m.material.clone(); m.material.color.set(spec.cloth); } m.bind(new THREE.Skeleton(m.skeleton.bones.map(b => bones[b.name] || b), m.skeleton.boneInverses), m.bindMatrix); m.frustumCulled = false; m.castShadow = true; root.add(m); } }
    const mx = new THREE.AnimationMixer(root); const clip = A.find(a => a.name === spec.clip) || A[0]; mx.clipAction(clip).play(); mx.update(spec.t || 0.3); mixers.push(mx);
    window.NAMES = window.NAMES || []; root.traverse(o => { if (o.isMesh) window.NAMES.push(o.name + ':' + (o.material && o.material.name)); });
  }
  const V = window.VIEW || [[0, 1.4, 4], [0, 1, 0]]; cam.position.set(...V[0]); cam.lookAt(...V[1]);
  let t0 = performance.now(); (function f() { const t = performance.now(), dt = Math.min(0.05, (t - t0) / 1000); t0 = t; mixers.forEach(m => m.update(dt)); r.render(sc, cam); requestAnimationFrame(f); })(); window.READY = 1;
})();
