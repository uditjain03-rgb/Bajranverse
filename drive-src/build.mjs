// Builds the BajrangVerse driving games: `node build.mjs [splash|taxi]` → www-<game>/ (and copies it into the
// Android app). PROTECT=1 obfuscates game.js (always for release builds); DEV=1 keeps it readable.
import fs from 'fs';
import path from 'path';
import esbuild from 'esbuild';
import zlib from 'zlib';
import { protect } from './tools/protect.mjs';
import { seal, writeK } from './tools/seal.mjs';
const here = path.dirname(new URL(import.meta.url).pathname);
const GAMES = {
  splash: { people: 'people-splash.bin', extra: [], music: ['bv_title', 'bv_win', 'duck', 'gameshow', 'wallpaper', 'snitch', 'carefree', 'hyperfun'], app: '../splashapp', pkg: 'com.bajrangverse.splashracer' },
  taxi: { people: 'people-taxi.bin', extra: ['cow.glb', 'pug.glb', 'horse.glb'], music: ['bv_title', 'bv_win', 'riley', 'polka', 'monkeys', 'fuzzball', 'merry_go'], app: '../taxiapp', pkg: 'com.bajrangverse.madtaxi', lean: 1, keep: ['pedM', 'pedF'] },
  // Apna Gaon: the village cast only (player boy/girl, Sarpanch, Ramu, Mohan), each person gzipped; no city kit
  gaon: { people: null, base: ['nature.glb', 'logo.jpg'], extra: [], music: ['gaon_jalandhar', 'gaon_vadodora', 'gaon_lotus', 'gaon_chaos', 'gaon_duck', 'gaon_parade', 'bv_win'], app: '../gaonapp', pkg: 'com.bajrangverse.apnagaon', lean: 1, keep: [], zipPeople: 1 },
};
for (const id of (process.argv[2] ? [process.argv[2]] : Object.keys(GAMES))) {
  const C = GAMES[id], www = path.join(here, 'www-' + id);
  fs.rmSync(www, { recursive: true, force: true }); fs.mkdirSync(path.join(www, 'fonts'), { recursive: true }); fs.mkdirSync(path.join(www, 'music'));
  for (const w of [600, 700]) fs.copyFileSync(path.join(here, `node_modules/@fontsource/fredoka/files/fredoka-latin-${w}-normal.woff2`), path.join(www, `fonts/fredoka-${w}.woff2`));
  const css = fs.readFileSync(path.join(here, 'html/base.css'), 'utf8');
  fs.writeFileSync(path.join(www, 'index.html'), fs.readFileSync(path.join(here, `html/${id}.html`), 'utf8').replace('/*BASE*/', css));
  const pb = C.people === null ? null : fs.existsSync(path.join(here, 'assets', C.people)) ? C.people : 'people-all.bin';   // null: a game with no baked people
  if (pb) fs.copyFileSync(path.join(here, 'assets', pb), path.join(www, 'people.bin'));
  for (const f of [...(C.base || ['kit.glb', 'nature.glb', 'logo.jpg']), ...C.extra]) fs.copyFileSync(path.join(here, 'assets', f), path.join(www, f));
  if (C.lean) {   // fast start: each person in a file of their own (only the ones a ride needs are loaded), 3D models gzipped
    if (pb) splitPeople(path.join(www, 'people.bin'), path.join(www, 'people'), C.keep, C.zipPeople);
    for (const f of [...(C.base || ['kit.glb', 'nature.glb']).filter(f => f.endsWith('.glb')), ...C.extra]) { fs.writeFileSync(path.join(www, f + '.pak'), zlib.gzipSync(fs.readFileSync(path.join(www, f)), { level: 9 })); fs.rmSync(path.join(www, f)); }
  }
  if (id === 'gaon') {   // Apna Gaon's realistic assets: people, animals (gzipped), Poly Haven textures, tree pictures
    const src = path.join(here, 'assets/gaon'), dst = path.join(www, 'gaon');
    for (const sub of ['', 'tex', 'trees']) { fs.mkdirSync(path.join(dst, sub), { recursive: true }); for (const f of fs.readdirSync(path.join(src, sub))) { const from = path.join(src, sub, f); if (fs.statSync(from).isDirectory()) continue; if (f.endsWith('.glb')) fs.writeFileSync(path.join(dst, sub, f + '.pak'), zlib.gzipSync(fs.readFileSync(from), { level: 9 })); else fs.copyFileSync(from, path.join(dst, sub, f)); } }
  }
  for (const m of C.music) fs.copyFileSync(path.join(here, 'assets/music', m + '.ogg'), path.join(www, 'music', m + '.ogg'));
  await esbuild.build({ entryPoints: [path.join(here, `src/${id}/main.js`)], bundle: true, minify: !process.env.DEV, format: 'iife', target: 'es2020', outfile: path.join(www, 'game.js'), logLevel: 'warning' });
  if (process.env.PROTECT) protect(path.join(www, 'game.js'));
  console.log('built', 'www-' + id, (fs.statSync(path.join(www, 'game.js')).size / 1e6).toFixed(2) + ' MB game.js', pb);
  const assets = path.join(here, C.app, 'src/main/assets');
  if (fs.existsSync(path.dirname(assets))) { fs.rmSync(assets, { recursive: true, force: true }); fs.cpSync(www, assets, { recursive: true }); console.log('copied to', assets); }
  if (C.pkg && fs.existsSync(path.dirname(assets))) {   // the app gets the sealed (encrypted) game in release builds
    const jd = path.join(here, C.app, 'src/main/java', ...C.pkg.split('.'));
    if (process.env.PROTECT) seal(assets, jd, C.pkg); else writeK(jd, C.pkg, null);
  }
}

// people.bin → people/<id>.bin, each a complete people file holding one person (only the ones the game uses)
function splitPeople(file, dir, keep, zip) {
  const b = fs.readFileSync(file), hl = b.readUInt32LE(4), head = JSON.parse(b.subarray(8, 8 + hl).toString()), base = (8 + hl + 3) & ~3, chars = head.chars;
  fs.mkdirSync(dir, { recursive: true });
  chars.forEach((h, i) => {
    const start = Math.min(...h.o), end = i + 1 < chars.length ? Math.min(...chars[i + 1].o) : b.length - base;
    if (start % 4) throw new Error('people data not aligned: ' + h.id);
    const hj = Buffer.from(JSON.stringify({ chars: [{ ...h, o: h.o.map(o => o - start) }] })), nb = (8 + hj.length + 3) & ~3, out = Buffer.alloc(nb + end - start);
    b.copy(out, 0, 0, 4); out.writeUInt32LE(hj.length, 4); hj.copy(out, 8); b.copy(out, nb, base + start, base + end);
    if (!keep || keep.includes(h.id)) { if (zip) fs.writeFileSync(path.join(dir, h.id + '.bin.pak'), zlib.gzipSync(out, { level: 9 })); else fs.writeFileSync(path.join(dir, h.id + '.bin'), out); }
  });
  fs.rmSync(file);
}
