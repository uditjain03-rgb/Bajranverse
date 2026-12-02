// APNA GAON – buildings made from a style: houses (kutcha, pakka, kothi, haveli), shops, the dairy, poultry, public
// buildings. A style says the wall colour and pattern, the windows, the door, the roof and the extras (balcony, water
// tank, solar panels, flower pots, lights, rangoli, dish, cooler). The village's own houses and everything the player
// builds and paints use this, so the whole village looks like one real place. The door is on the +z side.
import * as THREE from 'three';
import { texMat } from './village.js';

const PI = Math.PI;
export const WALLS = ['#f4e6c8', '#f7d36b', '#f4a26b', '#ef7f86', '#f6b5c8', '#9ed3f0', '#5fa8d3', '#7ac7a6', '#c8a0e8', '#ffffff', '#e8b08a', '#d9c8a0'];
export const TRIMS = ['#ffffff', '#7a1a2a', '#1a5a3a', '#1a3a7a', '#6a3a1a', '#e8b020', '#2a2a2a', '#d84a1a'];
export const OPTS = {
  pattern: [['plain', 'Plain'], ['brick', 'Bricks'], ['stone', 'Stone'], ['mandana', 'Painted'], ['tiles', 'Tiles']],
  win: [['square', 'Square'], ['arched', 'Arched'], ['jali', 'Jali'], ['shutter', 'Shutters']],
  door: [['wood', 'Wooden'], ['arch', 'Arched'], ['gate', 'Iron gate']],
  roof: [['flat', 'Flat + railing'], ['tiles', 'Tiles'], ['thatch', 'Thatch']],
  extras: [['balcony', '🏠 Balcony', 120], ['tank', '🛢️ Water tank', 60], ['solar', '☀️ Solar panels', 150], ['pots', '🪴 Flower pots', 40], ['lights', '✨ Fairy lights', 80], ['rangoli', '🌸 Rangoli', 30], ['dish', '📡 Dish TV', 50], ['cooler', '❄️ Cooler', 70]],
};
// the kinds: size, floors, what it is
export const KINDS = {
  mud_house: { w: 7, d: 6, fl: 1, kutcha: 1 }, brick_house: { w: 8, d: 7, fl: 1 }, kothi: { w: 9, d: 8, fl: 2 }, haveli: { w: 11, d: 10, fl: 2, big: 1 }, home: { w: 10, d: 8, fl: 2, big: 1 },
  kirana: { w: 7, d: 7, fl: 2, shop: 'KIRANA STORE', hi: 'किराना', awn: '#2a8ad8' }, dhaba: { w: 7, d: 7, fl: 1, shop: 'CHAI DHABA', hi: 'ढाबा', awn: '#e8402a' }, mithai: { w: 7, d: 7, fl: 2, shop: 'MITHAI SHOP', hi: 'मिठाई', awn: '#e8a020' },
  chakki: { w: 7, d: 7, fl: 1, shop: 'ATTA CHAKKI', hi: 'आटा चक्की', awn: '#6a8a2a' }, dairy: { w: 8, d: 7, fl: 1, shop: 'DAIRY · PANEER', hi: 'डेयरी', awn: '#2a5ad8' }, milk: { w: 7, d: 7, fl: 1, shop: 'MILK COLLECTION', hi: 'दूध केंद्र', awn: '#2a5ad8' },
  school: { w: 14, d: 9, fl: 2, pub: 'GOVT. PRIMARY SCHOOL', hi: 'राजकीय विद्यालय' }, panchayat: { w: 14, d: 9, fl: 2, pub: 'GRAM PANCHAYAT', hi: 'ग्राम पंचायत' },
};
const R = (a, s) => a[Math.floor(s * a.length) % a.length];
// a pleasant random style for a village house
export function randomStyle(kind, rnd) {
  const K = KINDS[kind] || KINDS.brick_house, kut = K.kutcha;
  return { wall: kut ? R(['#d8b088', '#e8c8a0', '#c89870'], rnd()) : R(WALLS, rnd()), trim: R(TRIMS, rnd()), pattern: kut ? (rnd() < 0.5 ? 'mandana' : 'plain') : R(['plain', 'plain', 'brick', 'mandana', 'tiles', 'stone'], rnd()), win: R(['square', 'arched', 'jali', 'shutter'], rnd()), winCol: R(TRIMS, rnd()), door: R(['wood', 'arch', 'gate'], rnd()), doorCol: R(TRIMS, rnd()), roof: kut ? R(['thatch', 'tiles'], rnd()) : 'flat', extras: ['tank', 'pots', 'dish', 'cooler', 'balcony', 'rangoli', 'solar'].filter(() => rnd() < 0.35) };
}
export function cleanStyle(s, kind) {   // only known values (saves are untrusted)
  const d = randomStyle(kind, () => 0.3), o = {}, inSet = (v, a) => a.includes(v), hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  o.wall = s && hex(s.wall) ? s.wall : d.wall; o.trim = s && hex(s.trim) ? s.trim : d.trim; o.winCol = s && hex(s.winCol) ? s.winCol : d.winCol; o.doorCol = s && hex(s.doorCol) ? s.doorCol : d.doorCol;
  o.pattern = s && inSet(s.pattern, OPTS.pattern.map(a => a[0])) ? s.pattern : d.pattern; o.win = s && inSet(s.win, OPTS.win.map(a => a[0])) ? s.win : d.win; o.door = s && inSet(s.door, OPTS.door.map(a => a[0])) ? s.door : d.door; o.roof = s && inSet(s.roof, OPTS.roof.map(a => a[0])) ? s.roof : d.roof;
  o.extras = s && Array.isArray(s.extras) ? [...new Set(s.extras.filter(e => OPTS.extras.some(a => a[0] === e)))] : [];
  return o;
}

// ---------------- canvas pictures: windows, doors, painted bands, rangoli, signs ----------------
const texCache = new Map();
function ctex(key, w, h, draw) { let t = texCache.get(key); if (t) return t; const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(key, t); return t; }
const matCache = new Map();
function pic(key, w, h, draw, o = {}) { let m = matCache.get(key); if (m) return m; m = new THREE.MeshLambertMaterial({ map: ctex(key, w, h, draw), transparent: true, alphaTest: 0.05, side: o.side || THREE.FrontSide }); matCache.set(key, m); return m; }
function windowMat(type, col) {
  return pic('win' + type + col, 128, 176, (c, W, H) => {
    const arch = type === 'arched'; c.clearRect(0, 0, W, H);
    const path = (i) => { c.beginPath(); if (arch) { c.moveTo(i, H - i); c.lineTo(i, W / 2); c.arc(W / 2, W / 2, W / 2 - i, PI, 0); c.lineTo(W - i, H - i); c.closePath(); } else c.rect(i, i, W - 2 * i, H - 2 * i); };
    c.fillStyle = col; path(0); c.fill();   // the frame
    const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#9ac8e8'); g.addColorStop(0.5, '#3a6a9a'); g.addColorStop(1, '#203a5a'); c.fillStyle = g; path(12); c.fill();   // the glass
    c.strokeStyle = col; c.lineWidth = 6; c.beginPath(); c.moveTo(W / 2, 12); c.lineTo(W / 2, H - 12); c.moveTo(12, H * 0.55); c.lineTo(W - 12, H * 0.55); c.stroke();
    c.save(); path(12); c.clip();
    if (type === 'jali') { c.strokeStyle = '#f4ead8'; c.lineWidth = 5; for (let y = 0; y < H; y += 22) for (let x = 0; x < W; x += 22) { c.beginPath(); c.arc(x + 11 * ((y / 22) % 2), y, 9, 0, PI * 2); c.stroke(); } }
    if (type === 'square' || type === 'arched') { c.strokeStyle = 'rgba(40,40,40,.85)'; c.lineWidth = 3; for (let x = 24; x < W; x += 20) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); } }
    if (type === 'shutter') { c.fillStyle = col; for (const sx of [0, W / 2 + 3]) { c.fillRect(sx + 12, 12, W / 2 - 15, H - 24); c.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 20; y < H - 16; y += 10) c.fillRect(sx + 16, y, W / 2 - 23, 4); c.fillStyle = col; } }
    c.restore(); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(16, 16, 10, H * 0.4);
  });
}
function doorMat(type, col) {
  return pic('door' + type + col, 128, 224, (c, W, H) => {
    c.clearRect(0, 0, W, H); const arch = type === 'arch';
    const path = (i) => { c.beginPath(); if (arch) { c.moveTo(i, H); c.lineTo(i, W / 2); c.arc(W / 2, W / 2, W / 2 - i, PI, 0); c.lineTo(W - i, H); c.closePath(); } else c.rect(i, i, W - 2 * i, H - i); };
    c.fillStyle = '#f4ead8'; path(0); c.fill(); c.fillStyle = type === 'gate' ? '#2a2a2a' : col; path(8); c.fill();
    if (type === 'gate') { c.strokeStyle = col; c.lineWidth = 5; for (let x = 16; x < W - 8; x += 14) { c.beginPath(); c.moveTo(x, 20); c.lineTo(x, H - 4); c.stroke(); } for (const y of [40, H / 2, H - 30]) { c.beginPath(); c.moveTo(8, y); c.lineTo(W - 8, y); c.stroke(); } c.fillStyle = col; for (let x = 16; x < W - 8; x += 14) { c.beginPath(); c.moveTo(x - 5, 22); c.lineTo(x, 8); c.lineTo(x + 5, 22); c.fill(); } }
    else { c.fillStyle = 'rgba(0,0,0,.22)'; for (const [x, y] of [[18, 40], [W / 2 + 6, 40], [18, H / 2 + 10], [W / 2 + 6, H / 2 + 10]]) c.fillRect(x, y, W / 2 - 24, H / 2 - 40); c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(W / 2 - 2, 10, 4, H - 10); c.fillStyle = '#e8c040'; for (const x of [W / 2 - 12, W / 2 + 8]) { c.beginPath(); c.arc(x, H * 0.55, 5, 0, PI * 2); c.fill(); } }
    if (arch) { c.fillStyle = '#e8b020'; c.beginPath(); c.arc(W / 2, 34, 12, 0, PI * 2); c.fill(); }
  });
}
function bandMat(kind, wall, trim) {   // painted mandana border, or a band of glazed tiles
  return pic('band' + kind + wall + trim, 256, 64, (c, W, H) => {
    if (kind === 'tiles') { const cols = ['#2a6ab0', '#ffffff', '#3a9ad8', '#f4f0e8']; for (let x = 0; x < W; x += 32) for (let y = 0; y < H; y += 32) { c.fillStyle = cols[((x + y) / 32) % 4]; c.fillRect(x + 1, y + 1, 30, 30); c.fillStyle = '#e8b020'; c.beginPath(); c.arc(x + 16, y + 16, 6, 0, PI * 2); c.fill(); } return; }
    c.fillStyle = trim; c.fillRect(0, 0, W, H); c.fillStyle = '#ffffff'; c.strokeStyle = '#ffffff'; c.lineWidth = 3;
    for (let x = 0; x < W; x += 32) { c.beginPath(); c.moveTo(x, H - 6); c.lineTo(x + 16, 10); c.lineTo(x + 32, H - 6); c.stroke(); c.beginPath(); c.arc(x + 16, H - 16, 5, 0, PI * 2); c.fill(); for (const dx of [4, 28]) { c.beginPath(); c.arc(x + dx, 10, 3, 0, PI * 2); c.fill(); } }
    c.fillRect(0, 2, W, 3); c.fillRect(0, H - 5, W, 3);
  });
}
const railMat = col => pic('rail' + col, 256, 64, (c, W, H) => { c.clearRect(0, 0, W, H); c.fillStyle = col; c.fillRect(0, 0, W, 8); c.fillRect(0, H - 8, W, 8); for (let x = 4; x < W; x += 20) { c.fillRect(x, 8, 6, H - 16); c.beginPath(); c.arc(x + 3, H / 2, 7, 0, PI * 2); c.fill(); } }, { side: THREE.DoubleSide });
const rangoliMat = () => pic('rangoli', 256, 256, (c, W) => { const cols = ['#ff3a6a', '#ffd23f', '#3ad8ff', '#8ae04a', '#ff8a1a', '#a05ad8']; c.clearRect(0, 0, W, W); for (let r = 6; r > 0; r--) { c.fillStyle = cols[r % 6]; c.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * PI * 2, rr = (r * 20) * (0.82 + 0.18 * Math.cos(a * 8)); c.lineTo(W / 2 + Math.cos(a) * rr, W / 2 + Math.sin(a) * rr); } c.fill(); } c.fillStyle = '#fff'; for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; c.beginPath(); c.arc(W / 2 + Math.cos(a) * 112, W / 2 + Math.sin(a) * 112, 6, 0, PI * 2); c.fill(); } });
const solarMat = () => pic('solar', 128, 64, (c, W, H) => { c.fillStyle = '#c8c8d0'; c.fillRect(0, 0, W, H); c.fillStyle = '#1a3a8a'; c.fillRect(3, 3, W - 6, H - 6); c.strokeStyle = '#8ab0e8'; c.lineWidth = 1; for (let x = 3; x < W; x += 15) { c.beginPath(); c.moveTo(x, 3); c.lineTo(x, H - 3); c.stroke(); } for (let y = 3; y < H; y += 15) { c.beginPath(); c.moveTo(3, y); c.lineTo(W - 3, y); c.stroke(); } });
export function signMat(text, hi, bg, fg = '#ffffff') {
  return pic('sign' + text + bg, 512, 128, (c, W, H) => { c.fillStyle = bg; c.fillRect(0, 0, W, H); c.strokeStyle = fg; c.lineWidth = 6; c.strokeRect(6, 6, W - 12, H - 12); c.fillStyle = fg; c.textAlign = 'center'; c.font = 'bold 52px sans-serif'; c.fillText(text, W / 2, hi ? 62 : 82); if (hi) { c.font = 'bold 36px sans-serif'; c.fillText(hi, W / 2, 108); } });
}
const plainMat = col => { const k = 'm' + col; let m = matCache.get(k); if (!m) { m = new THREE.MeshLambertMaterial({ color: col }); matCache.set(k, m); } return m; };
const glow = col => { const k = 'g' + col; let m = matCache.get(k); if (!m) { m = new THREE.MeshBasicMaterial({ color: col }); matCache.set(k, m); } return m; };

// ---------------- the builder ----------------
function M(g, m, x, y, z, ry = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true; return o; }
function boxUV(w, h, d) { const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < uv.count; i++) { const [a, b] = Math.abs(n.getX(i)) > 0.5 ? [d, h] : Math.abs(n.getZ(i)) > 0.5 ? [w, h] : [w, d]; uv.setXY(i, uv.getX(i) * a / 2.5, uv.getY(i) * b / 2.5); } return g; }
const FH = 3.2;   // one floor
export function makeBuilding(kind, style) {
  const K = KINDS[kind] || KINDS.brick_house, s = cleanStyle(style, kind), g = new THREE.Group(), w = K.w, d = K.d, fl = K.fl, H = fl * FH;
  const wallTex = s.pattern === 'brick' ? 'brick' : s.pattern === 'stone' ? 'brick2' : K.kutcha ? 'mud' : 'plaster';
  const wallCol = s.pattern === 'brick' ? new THREE.Color(s.wall).lerp(new THREE.Color('#ffffff'), 0.55) : s.pattern === 'stone' ? new THREE.Color(s.wall).lerp(new THREE.Color('#f0e8d8'), 0.5) : new THREE.Color(s.wall);
  const wallM = texMat(wallTex, wallCol.getHex()), trimM = plainMat(s.trim);
  // plinth, walls, a cornice band at each floor
  g.add(M(new THREE.BoxGeometry(w + 0.5, 0.45, d + 0.5), texMat('stone', 0xd8d0c0), 0, 0.22, 0));
  g.add(M(boxUV(w, H, d), wallM, 0, 0.45 + H / 2, 0));
  for (let f = 1; f <= fl; f++) g.add(M(new THREE.BoxGeometry(w + 0.3, 0.22, d + 0.3), trimM, 0, 0.45 + f * FH - (f === fl && s.roof !== 'flat' ? 0.05 : 0), 0));
  if (s.pattern === 'mandana' || s.pattern === 'tiles') { const bm = bandMat(s.pattern, s.wall, s.trim), bh = s.pattern === 'tiles' ? 1.1 : 0.55; for (const [ww, x, z, ry] of [[w, 0, d / 2 + 0.012, 0], [w, 0, -d / 2 - 0.012, PI], [d, w / 2 + 0.012, 0, PI / 2], [d, -w / 2 - 0.012, 0, -PI / 2]]) { const pl = new THREE.PlaneGeometry(ww, bh); const uv = pl.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * ww / (bh * 4)); bm.map.wrapS = THREE.RepeatWrapping; g.add(M(pl, bm, x, 0.45 + (s.pattern === 'tiles' ? bh / 2 + 0.05 : FH - 0.55), z, ry)); } }
  // windows with a little concrete sunshade (chhajja) over each; the door in the middle of the front
  const wm = windowMat(s.win, s.winCol), cols = Math.max(1, Math.round((w - 2) / 2.6)), shade = plainMat(K.kutcha ? '#8a6a4a' : '#e8e0d0');
  for (let f = 0; f < fl; f++) for (const [face, len] of [['f', w], ['b', w], ['l', d], ['r', d]]) {
    const n = face === 'f' || face === 'b' ? cols : Math.max(1, Math.round((len - 2) / 3));
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + (i + 0.5) * len / n; if (face === 'f' && f === 0 && Math.abs(u) < 1.3 && !K.shop) continue; if (face === 'f' && f === 0 && K.shop) continue;
      const y = 0.45 + f * FH + 1.65, [x, z, ry] = face === 'f' ? [u, d / 2 + 0.02, 0] : face === 'b' ? [-u, -d / 2 - 0.02, PI] : face === 'l' ? [-w / 2 - 0.02, u, -PI / 2] : [w / 2 + 0.02, -u, PI / 2];
      g.add(M(new THREE.PlaneGeometry(1.15, 1.55), wm, x, y, z, ry));
      const sh = M(new THREE.BoxGeometry(1.5, 0.08, 0.45), shade, x + Math.sin(ry) * 0.2, y + 0.95, z + Math.cos(ry) * 0.2, ry); g.add(sh);
      if (s.extras.includes('cooler') && face === 'l' && f === 0 && i === 0) g.add(M(new THREE.BoxGeometry(0.6, 0.9, 1.0), plainMat('#e8dcc0'), x - 0.32, y - 0.2, z, ry));
    }
  }
  if (!K.shop && !K.pub) g.add(M(new THREE.PlaneGeometry(1.3, 2.3), doorMat(s.door, s.doorCol), 0, 0.45 + 1.15, d / 2 + 0.025));
  // a shop: the open front with the shutter rolled up, a counter, goods, an awning and the sign
  if (K.shop) {
    g.add(M(new THREE.BoxGeometry(w - 1.4, 2.6, 0.1), plainMat('#3a2a1a'), 0, 0.45 + 1.3, d / 2 - 0.02));
    g.add(M(new THREE.BoxGeometry(w - 1.4, 0.35, 0.3), plainMat('#9aa0a8'), 0, 0.45 + 2.75, d / 2 + 0.1));
    g.add(M(new THREE.BoxGeometry(w - 2, 1.0, 0.7), texMat('wood', 0xc89060), 0, 0.95, d / 2 + 0.5));
    const goods = ['#e8402a', '#ffd23f', '#3ad84a', '#2a8ad8', '#ff8a1a', '#f4f0e8', '#a05ad8'];
    for (let i = 0; i < 14; i++) g.add(M(new THREE.BoxGeometry(0.32, 0.4, 0.25), plainMat(goods[i % 7]), -w / 2 + 1.3 + (i % 7) * ((w - 2.6) / 6), 0.45 + 1.3 + Math.floor(i / 7) * 0.55, d / 2 - 0.15));
    if (kind === 'dairy') for (let i = 0; i < 4; i++) g.add(M(new THREE.CylinderGeometry(0.22, 0.26, 0.6, 12), plainMat('#c8ccd0'), -1.2 + i * 0.8, 1.75, d / 2 + 0.5));
    if (kind === 'chakki') g.add(M(new THREE.CylinderGeometry(0.6, 0.6, 0.5, 16), texMat('stone', 0xc8c0b0), w / 2 - 1.2, 1.7, d / 2 + 0.5));
    const aw = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.6, 1.6), awnMat(K.awn)); aw.position.set(0, 0.45 + 3.0, d / 2 + 0.75); aw.rotation.x = -1.0; aw.castShadow = true; g.add(aw);
    g.add(M(new THREE.PlaneGeometry(w - 1, 0.95), signMat(K.shop, K.hi, s.trim === '#ffffff' ? '#1a4a9a' : s.trim), 0, 0.45 + 3.9, d / 2 + 0.03));
  }
  if (K.pub) {   // a school or the panchayat: a verandah with pillars, a big sign and a flag
    for (let x = -w / 2 + 0.6; x <= w / 2 - 0.6; x += (w - 1.2) / 5) g.add(M(new THREE.CylinderGeometry(0.2, 0.22, FH, 10), plainMat('#f4f0e8'), x, 0.45 + FH / 2, d / 2 + 1.4));
    g.add(M(new THREE.BoxGeometry(w + 0.2, 0.25, 2.2), trimM, 0, 0.45 + FH, d / 2 + 1.1));
    g.add(M(new THREE.PlaneGeometry(1.6, 2.4), doorMat('arch', s.doorCol), 0, 0.45 + 1.2, d / 2 + 0.025));
    g.add(M(new THREE.PlaneGeometry(w * 0.7, 1.2), signMat(K.pub, K.hi, '#1a5a3a'), 0, 0.45 + FH + 1.6, d / 2 + 0.03));
    const pole = M(new THREE.CylinderGeometry(0.05, 0.05, 4, 8), plainMat('#d8d8d8'), w / 2 - 1, 0.45 + H + 2, d / 2 - 1); g.add(pole);
    const fl2 = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1), flagMat()); fl2.position.set(w / 2 - 0.2, 0.45 + H + 3.4, d / 2 - 1); g.add(fl2); g.userData.flagMesh = fl2;
  }
  // the roof
  const top = 0.45 + H;
  if (s.roof === 'flat') {
    g.add(M(new THREE.BoxGeometry(w, 0.15, d), texMat('stone', 0xd8d0c0), 0, top + 0.08, 0));
    const rm = railMat(s.trim); for (const [ww, x, z, ry] of [[w, 0, d / 2, 0], [w, 0, -d / 2, 0], [d, w / 2, 0, PI / 2], [d, -w / 2, 0, PI / 2]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(ww, 0.85), rm); const uv = p.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * ww / 3.2); rm.map.wrapS = THREE.RepeatWrapping; p.position.set(x, top + 0.55, z); p.rotation.y = ry; g.add(p); }
    if (fl === 2 || K.big) g.add(M(new THREE.BoxGeometry(2.4, 2.4, 2.4), wallM, w / 2 - 1.6, top + 1.2, -d / 2 + 1.6));   // the stair room (mumty)
  } else {
    const rh = s.roof === 'thatch' ? 2.4 : 2.0, ov = 0.7, rg = new THREE.ConeGeometry(Math.SQRT1_2 * 1, rh, 4, 1, false, PI / 4); rg.scale(w + ov * 2, 1, d + ov * 2);
    const rm = texMat(s.roof === 'thatch' ? 'thatch' : 'tiles', s.roof === 'thatch' ? 0xf0d8a0 : 0xffffff); g.add(M(rg, rm, 0, top + rh / 2, 0));
  }
  // the extras
  const ex = s.extras, hasFlat = s.roof === 'flat';
  if (ex.includes('balcony') && fl === 2) { g.add(M(new THREE.BoxGeometry(w * 0.6, 0.15, 1.3), plainMat('#e8e0d0'), 0, 0.45 + FH, d / 2 + 0.65)); const rp = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.6, 0.9), railMat(s.trim)); rp.position.set(0, 0.45 + FH + 0.5, d / 2 + 1.28); g.add(rp); }
  if (ex.includes('balcony') && fl === 1) { for (const sx of [-1, 1]) g.add(M(new THREE.CylinderGeometry(0.1, 0.1, 2.7, 8), plainMat(s.trim), sx * 1.6, 0.45 + 1.35, d / 2 + 1.3)); g.add(M(new THREE.BoxGeometry(3.8, 0.12, 1.6), plainMat('#e8e0d0'), 0, 0.45 + 2.75, d / 2 + 0.75)); }
  if (ex.includes('tank') && hasFlat) { g.add(M(new THREE.CylinderGeometry(0.65, 0.65, 1.3, 18), plainMat('#1a1a1a'), -w / 2 + 1.2, top + 0.95, -d / 2 + 1.2)); g.add(M(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 12), plainMat('#1a1a1a'), -w / 2 + 1.2, top + 1.66, -d / 2 + 1.2)); }
  if (ex.includes('solar')) { const sm = solarMat(); for (const sx of [-0.9, 0.9]) { const p = M(new THREE.BoxGeometry(1.6, 0.05, 1.0), [plainMat('#c8c8d0'), plainMat('#c8c8d0'), sm, plainMat('#c8c8d0'), plainMat('#c8c8d0'), plainMat('#c8c8d0')], sx, hasFlat ? top + 0.7 : top + 0.6, hasFlat ? 0 : -d / 4); p.rotation.x = hasFlat ? 0.45 : 0.75; g.add(p); } }
  if (ex.includes('dish') && hasFlat) { const dm = M(new THREE.SphereGeometry(0.4, 14, 8, 0, PI * 2, 0, PI / 3), new THREE.MeshLambertMaterial({ color: 0xf4f4f4, side: THREE.DoubleSide }), w / 2 - 0.7, top + 0.9, d / 2 - 0.7); dm.rotation.x = -1.2; g.add(dm); }
  if (ex.includes('pots')) { const pm = texMat('mud', 0xd87a4a), lm = plainMat('#3a9a3a'), fc = ['#ff3a6a', '#ffd23f', '#ff8a1a', '#f4f0e8']; for (let i = 0; i < 6; i++) { const x = (i < 3 ? -1 : 1) * (1.4 + (i % 3) * 0.7); g.add(M(new THREE.CylinderGeometry(0.22, 0.16, 0.4, 10), pm, x, 0.65, d / 2 + 0.45)); g.add(M(new THREE.SphereGeometry(0.28, 8, 6), lm, x, 1.0, d / 2 + 0.45)); g.add(M(new THREE.SphereGeometry(0.1, 6, 4), plainMat(fc[i % 4]), x + 0.1, 1.2, d / 2 + 0.55)); } }
  if (ex.includes('rangoli')) { const r = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), rangoliMat()); r.rotation.x = -PI / 2; r.position.set(0, 0.03, d / 2 + 1.6); g.add(r); }
  if (ex.includes('lights')) { const cols = [0xff3a3a, 0xffd23f, 0x3ad8ff, 0x8ae04a, 0xff8aff]; const yb = hasFlat ? top + 0.95 : top - 0.1; for (let i = 0; i <= 24; i++) { const x = -w / 2 + i * w / 24; const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), glow(cols[i % 5])); b.position.set(x, yb - Math.sin(i / 24 * PI * 6) * 0.08, d / 2 + 0.2); g.add(b); } }
  g.userData.size = [w + (K.shop ? 0 : 0), d + (K.pub ? 2.4 : 0)]; g.userData.h = H; return g;
}
function awnMat(col) { return pic('awn' + col, 128, 64, (c, W, H) => { for (let x = 0; x < W; x += 16) { c.fillStyle = (x / 16) % 2 ? '#ffffff' : col; c.fillRect(x, 0, 16, H); } c.fillStyle = col; for (let x = 0; x < W; x += 16) { c.beginPath(); c.arc(x + 8, H - 2, 8, 0, PI); c.fill(); } }, { side: THREE.DoubleSide }); }
function flagMat() { return pic('flag', 96, 64, (c, W, H) => { c.fillStyle = '#ff9933'; c.fillRect(0, 0, W, H / 3); c.fillStyle = '#ffffff'; c.fillRect(0, H / 3, W, H / 3); c.fillStyle = '#138808'; c.fillRect(0, 2 * H / 3, W, H / 3); c.strokeStyle = '#000080'; c.lineWidth = 2; c.beginPath(); c.arc(W / 2, H / 2, 9, 0, PI * 2); c.stroke(); for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; c.beginPath(); c.moveTo(W / 2, H / 2); c.lineTo(W / 2 + Math.cos(a) * 9, H / 2 + Math.sin(a) * 9); c.stroke(); } }, { side: THREE.DoubleSide }); }
export const swatch = c => `background:${c}`;
