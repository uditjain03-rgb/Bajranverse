// Colour-grades the Poly Haven textures in assets/gaon/tex to the look of an Indian village: green grass, dusty tan
// kachcha lanes, grey pakka road, golden thatch, terracotta tiles, lime-washed walls. Each channel is scaled so the
// texture's average colour hits its target, so all the detail stays. Safe to run again (the averages are already there).
import sharp from 'sharp'; import fs from 'fs'; import path from 'path';
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '../assets/gaon/tex');
const T = { grass: [112, 134, 60], grass2: [128, 140, 70], road: [172, 140, 104], dirt: [178, 142, 106], soil: [112, 82, 54], dry: [168, 152, 118], stone: [132, 128, 122], thatch: [158, 134, 92], tiles: [156, 84, 52], mud: [156, 122, 86], mud2: [146, 104, 74], plaster: [206, 186, 146], plaster2: [176, 120, 96], brick: [152, 84, 58], brick2: [160, 136, 104] };
for (const [k, t] of Object.entries(T)) {
  const f = path.join(dir, k + '_d.jpg'); if (!fs.existsSync(f)) continue;
  const { data, info } = await sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const m = [0, 0, 0];
  for (let i = 0; i < data.length; i += 3) for (let c = 0; c < 3; c++) m[c] += data[i + c]; for (let c = 0; c < 3; c++) m[c] /= data.length / 3;
  for (let i = 0; i < data.length; i += 3) for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, Math.round(data[i + c] * t[c] / Math.max(1, m[c])));
  fs.writeFileSync(f, await sharp(data, { raw: info }).jpeg({ quality: 86 }).toBuffer()); console.log(k, m.map(Math.round).join(','), '→', t.join(','));
}
