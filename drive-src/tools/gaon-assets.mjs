// Apna Gaon asset pipeline: fetches the free (CC0) source models and textures, then writes small phone-ready files to
// assets/gaon/. Run: node tools/gaon-assets.mjs   (sources are cached in ../.asset-cache, outside the app)
// Sources (all CC0): Quaternius Universal Base Characters, Modular Character Outfits, Universal Animation Library 1+2,
// Ultimate Animated Animal Pack (github mirrors); Poly Haven textures (polyhaven.com).
import fs from 'fs';
import path from 'path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, quantize, textureCompress, weld } from '@gltf-transform/functions';
import sharp from 'sharp';
const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '..'), cache = path.join(root, '..', '.asset-cache'), out = path.join(root, 'assets', 'gaon');
fs.mkdirSync(cache, { recursive: true }); fs.mkdirSync(out, { recursive: true });
const UA = { 'User-Agent': 'Mozilla/5.0 (game-asset-fetch)' };
async function fetchTo(url, file) { if (fs.existsSync(file)) return file; const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error(r.status + ' ' + url); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); return file; }
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ sharp });
const MOOR = 'https://raw.githubusercontent.com/Dallolz/moorfall-assets/main/', QS = 'https://raw.githubusercontent.com/trebeljahr/quaternius-showcase/main/public/glb/';
const UBC = 'https://raw.githubusercontent.com/BoQsc/gpu-marching-cubes/HEAD/models/entities/player/' + encodeURIComponent('Universal Base Characters[Standard]') + '/' + encodeURIComponent('Base Characters') + '/' + encodeURIComponent('Godot - UE') + '/';
async function small(src, dst, size = 512) { const d = await io.read(src); await d.transform(prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [size, size], quality: 82, slots: /^(?!.*normal)/ }), textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [size / 2, size / 2], quality: 85, slots: /normal/ })); await io.write(dst, d); return fs.statSync(dst).size; }

// ---- people: two bodies (dark skin), two outfits, hairstyles ----
for (const f of ['characters/Superhero_Male.glb', 'characters/Superhero_Female.glb', 'outfits/Male_Peasant.glb', 'outfits/Female_Peasant.glb', 'hair/Hair_Beard.glb', 'hair/Hair_Buns.glb', 'hair/Hair_SimpleParted.glb', 'hair/Hair_Long.glb', 'hair/Hair_Buzzed.glb', 'animations/UAL1.glb', 'animations/UAL2.glb']) await fetchTo(MOOR + f, path.join(cache, f));
for (const f of ['T_Superhero_Male_Dark.png', 'T_Superhero_Female_Dark_BaseColor.png']) await fetchTo(UBC + f, path.join(cache, 'ubc', f));
for (const [body, dark] of [['Superhero_Male', 'T_Superhero_Male_Dark.png'], ['Superhero_Female', 'T_Superhero_Female_Dark_BaseColor.png']]) {
  const d = await io.read(path.join(cache, 'characters', body + '.glb')), img = fs.readFileSync(path.join(cache, 'ubc', dark));
  for (const t of d.getRoot().listTextures()) if (/Superhero/i.test(t.getName() + t.getURI()) && !/normal|rough/i.test(t.getName() + t.getURI())) { t.setImage(img).setMimeType('image/png'); }
  // the body is only seen above the collar (clothes cover the rest): keep the head and neck, drop the hidden body
  for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) { if (!/Superhero/i.test(p.getMaterial() && p.getMaterial().getName())) continue; const pos = p.getAttribute('POSITION'), idx = p.getIndices(), keep = []; let maxY = -1e9; for (let i = 0; i < pos.getCount(); i++) maxY = Math.max(maxY, pos.getElement(i, [])[1]); const cut = maxY - (body.endsWith('Female') ? 0.36 : 0.38); for (let i = 0; i < idx.getCount(); i += 3) { const a = idx.getScalar(i), b = idx.getScalar(i + 1), c = idx.getScalar(i + 2), y = Math.max(pos.getElement(a, [])[1], pos.getElement(b, [])[1], pos.getElement(c, [])[1]); if (y > cut) keep.push(a, b, c); } idx.setArray(new Uint32Array(keep)); }
  const tmp = path.join(cache, body + '_dark.glb'); await io.write(tmp, d); console.log(body, (await small(tmp, path.join(out, body + '.glb'), 512) / 1e6).toFixed(2), 'MB');
}
// outfits: the cloth texture is made light grey so the game can dye it any colour (kurta, shirt, salwar)
for (const f of ['Male_Peasant', 'Female_Peasant']) {
  const d = await io.read(path.join(cache, 'outfits', f + '.glb'));
  for (const m of d.getRoot().listMaterials()) { if (!/Peasant/.test(m.getName())) continue; const t = m.getBaseColorTexture(); if (!t || t.getExtras().grey) continue; const { data, info } = await sharp(Buffer.from(t.getImage())).greyscale().raw().toBuffer({ resolveWithObject: true }); let lo = 255, hi = 0; for (const v of data) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < data.length; i++) data[i] = Math.round(165 + 90 * (data[i] - lo) / Math.max(1, hi - lo)); t.setImage(await sharp(data, { raw: { width: info.width, height: info.height, channels: 1 } }).png().toBuffer()).setMimeType('image/png'); t.setExtras({ grey: 1 }); }
  const tmp = path.join(cache, f + '_grey.glb'); await io.write(tmp, d); console.log(f, (await small(tmp, path.join(out, f + '.glb'), 512) / 1e6).toFixed(2), 'MB');
}
for (const f of ['Hair_Beard', 'Hair_Buns', 'Hair_SimpleParted', 'Hair_Long', 'Hair_Buzzed']) console.log(f, (await small(path.join(cache, 'hair', f + '.glb'), path.join(out, f + '.glb'), 256) / 1e6).toFixed(2), 'MB');
// ---- the animations a villager needs, in one file (no mesh) ----
const CLIPS = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Driving_Loop', 'Fixing_Kneeling', 'Interact', 'PickUp_Table', 'Push_Loop', 'Dance_Loop', 'Sitting_Idle_Loop', 'Sitting_Talking_Loop', 'Idle_Talking_Loop', 'Crouch_Idle_Loop', 'Farm_Harvest', 'Farm_PlantSeed', 'Farm_Watering', 'TreeChopping_Loop', 'Walk_Carry_Loop', 'Idle_FoldArms_Loop', 'Yes', 'Idle_No_Loop', 'Consume', 'Idle_TalkingPhone_Loop', 'OverhandThrow', 'Chest_Open', 'Sword_Attack'];
{
  const a = await io.read(path.join(cache, 'animations/UAL1.glb')), b = await io.read(path.join(cache, 'animations/UAL2.glb'));
  for (const d of [a, b]) { for (const an of d.getRoot().listAnimations()) if (!CLIPS.includes(an.getName())) an.dispose(); for (const m of d.getRoot().listMeshes()) m.dispose(); for (const s of d.getRoot().listSkins()) s.dispose(); await d.transform(prune({ keepLeaves: true }), resample({ tolerance: 0.002 }), quantize()); }
  const fa = path.join(out, 'anims1.glb'), fb = path.join(out, 'anims2.glb'); await io.write(fa, a); await io.write(fb, b); console.log('anims', ((fs.statSync(fa).size + fs.statSync(fb).size) / 1e6).toFixed(2), 'MB');
}
// ---- animals ----
for (const f of ['Cow', 'Bull', 'ShibaInu', 'Horse', 'Donkey']) { const src = await fetchTo(QS + 'animals_pack/' + f + '.glb', path.join(cache, 'animals', f + '.glb')); const d = await io.read(src); await d.transform(dedup(), resample({ tolerance: 0.002 })); await io.write(path.join(out, f + '.glb'), d); console.log(f, (fs.statSync(path.join(out, f + '.glb')).size / 1e6).toFixed(2), 'MB'); }
// ---- Poly Haven textures: ground, roads, fields, walls, roofs, wood ----
const TEX = { grass: ['sparse_grass', 1024], grass2: ['leafy_grass', 512], road: ['muddy_tracks', 1024], dirt: ['dirt_floor', 512], soil: ['farm_soil', 512], dry: ['dry_ground_01', 512], mud: ['clay_plaster', 512], mud2: ['patterned_clay_wall', 512], plaster: ['yellow_plaster', 512], plaster2: ['red_plaster_weathered', 512], brick: ['red_bricks_04', 512], brick2: ['rough_plaster_brick', 512], thatch: ['thatch_roof_angled', 512], tiles: ['clay_roof_tiles', 512], wood: ['wood_planks_dirt', 512], bark: ['bark_brown_02', 512], stone: ['stony_dirt_path', 512] };
fs.mkdirSync(path.join(out, 'tex'), { recursive: true });
for (const [k, [id, size]] of Object.entries(TEX)) {
  const meta = await (await fetch('https://api.polyhaven.com/files/' + id, { headers: UA })).json();
  for (const [slot, key] of [['d', 'Diffuse'], ['n', 'nor_gl']]) { const u = meta[key] && meta[key]['1k'] && (meta[key]['1k'].jpg || meta[key]['1k'].png); if (!u) continue; const src = await fetchTo(u.url, path.join(cache, 'tex', id + '_' + slot + path.extname(u.url))); await sharp(src).resize(slot === 'n' ? size / 2 : size, slot === 'n' ? size / 2 : size).jpeg({ quality: slot === 'n' ? 88 : 80 }).toFile(path.join(out, 'tex', `${k}_${slot}.jpg`)); }
}
let total = 0; const walk = d => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else total += fs.statSync(p).size; } }; walk(out); console.log('assets/gaon total', (total / 1e6).toFixed(2), 'MB');
