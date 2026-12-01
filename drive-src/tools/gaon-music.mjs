// Apna Gaon's music, composed and synthesised here (original, by BajrangVerse Studios): Indian village folk tunes with
// a dholak, manjira cymbals, a tanpura drone, a bansuri flute and sitar plucks. Writes assets/music/gaon_*.ogg
// (needs ffmpeg). Run: node tools/gaon-music.mjs
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
const SR = 44100, here = path.dirname(new URL(import.meta.url).pathname), TMP = path.join(here, '..', 'www-music-tmp');
let rs = 12345; const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
// sargam: Sa Re Ga ma Pa Dha Ni (Bilawal), M = tivra ma, n = komal ni; ' octave up, . octave down
const SW = { S: 0, R: 2, G: 4, m: 5, M: 6, P: 7, D: 9, N: 11, n: 10 };
function hz(tok, sa) { let o = 0; while (tok.endsWith("'")) { o++; tok = tok.slice(0, -1); } while (tok.startsWith('.')) { o--; tok = tok.slice(1); } return sa * 2 ** ((SW[tok] + 12 * o) / 12); }
function track(sec) { return { L: new Float32Array(Math.ceil(sec * SR)), R: new Float32Array(Math.ceil(sec * SR)) }; }
function add(T, t0, buf, gain = 1, pan = 0) { const s = Math.floor(t0 * SR), gl = gain * Math.cos((pan + 1) * Math.PI / 4), gr = gain * Math.sin((pan + 1) * Math.PI / 4); for (let i = 0; i < buf.length; i++) { const j = (s + i) % T.L.length; T.L[j] += buf[i] * gl; T.R[j] += buf[i] * gr; } }   // wraps: the loop is seamless
// ---------------- instruments ----------------
function dholakBass(dur = 0.5) { const n = Math.floor(dur * SR), b = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR, f = 70 + 75 * Math.exp(-t * 30); ph += 2 * Math.PI * f / SR; b[i] = Math.sin(ph) * Math.exp(-t * 7) * 0.9 + (rnd() * 2 - 1) * Math.exp(-t * 60) * 0.25; } return b; }
function dholakHigh(f = 480, dur = 0.18) { const n = Math.floor(dur * SR), b = new Float32Array(n); let lp = 0; for (let i = 0; i < n; i++) { const t = i / SR; lp += ((rnd() * 2 - 1) - lp) * 0.35; b[i] = (Math.sin(2 * Math.PI * f * t) * 0.6 + Math.sin(2 * Math.PI * f * 1.52 * t) * 0.25) * Math.exp(-t * 28) + lp * Math.exp(-t * 45) * 0.6; } return b; }
function manjira(dur = 0.9, soft = 1) { const n = Math.floor(dur * SR), b = new Float32Array(n), fs = [3150, 4470, 5320, 6890, 8100]; for (let i = 0; i < n; i++) { const t = i / SR; let v = 0; for (const f of fs) v += Math.sin(2 * Math.PI * f * t + f); b[i] = v / fs.length * Math.exp(-t * (soft > 0.5 ? 4 : 18)) * (1 - Math.exp(-t * 900)) * 0.5; } return b; }
function chik(dur = 0.08) { const n = Math.floor(dur * SR), b = new Float32Array(n); let hp = 0, prev = 0; for (let i = 0; i < n; i++) { const x = rnd() * 2 - 1; hp = 0.9 * (hp + x - prev); prev = x; b[i] = hp * Math.exp(-i / SR * 70) * 0.35; } return b; }
// a plucked string (Karplus-Strong), bright and buzzy for the sitar, long and soft for the tanpura
function pluck(f, dur, bright = 0.5, buzz = 0, decay = 0.996) { const n = Math.floor(dur * SR), b = new Float32Array(n), N = Math.max(2, Math.round(SR / f)), d = new Float32Array(N); for (let i = 0; i < N; i++) d[i] = (rnd() * 2 - 1) * (0.5 + bright * 0.5); let k = 0; for (let i = 0; i < n; i++) { const a = d[k], c = d[(k + 1) % N]; let v = decay * (a * (0.5 + bright * 0.25) + c * (0.5 - bright * 0.25)); if (buzz) v = v + buzz * Math.tanh(v * 6) * 0.2; d[k] = v; b[i] = a; k = (k + 1) % N; } for (let i = 0; i < n; i++) b[i] *= Math.min(1, i / 60) * (i > n - 800 ? (n - i) / 800 : 1); return b; }
// the bansuri: a breathy flute with vibrato that grows, and a glide from the previous note
function flute(f, dur, from = f, vol = 1) { const n = Math.floor(dur * SR), b = new Float32Array(n); let ph = 0, lp = 0; const gl = Math.min(0.06, dur * 0.3); for (let i = 0; i < n; i++) { const t = i / SR, ff = (t < gl ? from + (f - from) * (t / gl) : f) * (1 + 0.012 * Math.sin(2 * Math.PI * 5.3 * t) * Math.min(1, Math.max(0, (t - 0.12) / 0.3))); ph += 2 * Math.PI * ff / SR; lp += ((rnd() * 2 - 1) - lp) * 0.08; const env = Math.min(1, t / 0.04) * Math.min(1, (dur - t) / 0.06) * (0.85 + 0.15 * Math.exp(-t * 3)); b[i] = (Math.sin(ph) + 0.22 * Math.sin(2 * ph) + 0.06 * Math.sin(3 * ph) + lp * 0.5) * env * 0.42 * vol; } return b; }
// the shehnai-like reed for the title (a filtered buzzy wave with vibrato)
function reed(f, dur, from = f) { const n = Math.floor(dur * SR), b = new Float32Array(n); let ph = 0, lp = 0; for (let i = 0; i < n; i++) { const t = i / SR, ff = (t < 0.04 ? from + (f - from) * t / 0.04 : f) * (1 + 0.015 * Math.sin(2 * Math.PI * 6 * t) * Math.min(1, t / 0.25)); ph += ff / SR; const saw = 2 * (ph % 1) - 1; lp += (saw - lp) * 0.18; b[i] = lp * Math.min(1, t / 0.03) * Math.min(1, (dur - t) / 0.05) * 0.35; } return b; }
function drone(T, sa, sec, vol = 0.18) { const step = 60 / 70 * 1.0; let k = 0; for (let t = 0; t < sec; t += step) { const tok = ['.P', 'S', 'S', '.S'][k++ % 4]; add(T, t, pluck(hz(tok, sa), step * 2.5, 0.35, 0.4, 0.9985), vol, k % 2 ? -0.4 : 0.4); } }
// ---------------- the rhythms ----------------
// keherwa (8 beats): dha ge na ti na ka dhi na
function keherwa(T, bpm, sec, vol = 1) { const b = 60 / bpm; for (let t = 0, i = 0; t < sec - 0.01; t += b, i++) { const k = i % 8; if (k === 0 || k === 6) add(T, t, dholakBass(0.35), 0.45 * vol, -0.1); if (k === 1 || k === 3 || k === 5) add(T, t + 0.004 * rnd(), dholakHigh(520 + rnd() * 30), 0.42 * vol, 0.15); if (k === 2 || k === 4 || k === 7) add(T, t, dholakHigh(430), 0.5 * vol, 0.1); if (k % 2 === 1) add(T, t + b / 2, dholakHigh(600, 0.08), 0.22 * vol, 0.2); if (k === 0) add(T, t, manjira(0.9, 1), 0.38 * vol, -0.5); if (k === 4) add(T, t, manjira(0.5, 0), 0.25 * vol, -0.5); add(T, t + b / 2, chik(), 0.3 * vol, 0.5); } }
// a bhangra-style dhol for the title: dha-dhin-dha-dhin with off-beat cracks
function dhol(T, bpm, sec) { const b = 60 / bpm; for (let t = 0, i = 0; t < sec - 0.01; t += b / 2, i++) { if (i % 4 === 0) add(T, t, dholakBass(0.35), 0.55); if (i % 4 === 3 || i % 8 === 5) add(T, t, dholakBass(0.25), 0.3); if (i % 2 === 1) add(T, t, dholakHigh(700, 0.12), 0.55, 0.2); if (i % 8 === 0) add(T, t, manjira(0.7, 1), 0.3, -0.5); add(T, t, chik(0.05), 0.18, 0.5); } }
// ---------------- melodies ----------------
// a melody: tokens like "G G P P D P G -", each a half beat ("-" holds, "_" rests)
function melody(T, line, t0, beat, sa, inst, vol = 1, pan = 0) { const tok = line.trim().split(/\s+/); let i = 0, prev = null; while (i < tok.length) { const n = tok[i]; let len = 1; while (tok[i + len] === '-') len++; if (n !== '_' && n !== '|') { const f = hz(n, sa), d = len * beat / 2; add(T, t0 + i * beat / 2 + (rnd() - 0.5) * 0.008, inst(f, d * 0.98, prev || f), vol, pan); prev = f; } i += len; } }
const fl = (f, d, from) => flute(f, d, from), si = (f, d) => pluck(f, Math.max(0.4, d * 1.5), 0.75, 0.35, 0.9975), rd = (f, d, from) => reed(f, d, from);
function reverb(T, mix = 0.22) { const combs = [1557, 1617, 1491, 1422], ap = [225, 556]; for (const ch of [T.L, T.R]) { const out = new Float32Array(ch.length); for (const [ci, c] of combs.entries()) { const d = c + (ch === T.R ? 23 : 0) + ci * 7, buf = new Float32Array(d); let k = 0, lp = 0; for (let i = 0; i < ch.length; i++) { const y = buf[k]; lp = y * 0.7 + lp * 0.3; buf[k] = ch[i] + lp * 0.8; out[i] += y; k = (k + 1) % d; } } for (const a of ap) { const buf = new Float32Array(a); let k = 0; for (let i = 0; i < out.length; i++) { const y = buf[k], x = out[i]; buf[k] = x + y * 0.5; out[i] = y - x * 0.5; k = (k + 1) % a; } } for (let i = 0; i < ch.length; i++) ch[i] = ch[i] * (1 - mix * 0.5) + out[i] * mix * 0.12; } }
function write(T, name) {
  reverb(T); let pk = 0; for (const ch of [T.L, T.R]) for (const v of ch) pk = Math.max(pk, Math.abs(v)); const g = 0.85 / pk;
  const n = T.L.length, buf = Buffer.alloc(44 + n * 4); buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.round(Math.tanh(T.L[i] * g) * 32000), 44 + i * 4); buf.writeInt16LE(Math.round(Math.tanh(T.R[i] * g) * 32000), 46 + i * 4); }
  fs.mkdirSync(TMP, { recursive: true }); const wav = path.join(TMP, name + '.wav'), ogg = path.join(here, '..', 'assets', 'music', name + '.ogg');
  fs.writeFileSync(wav, buf); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libvorbis', '-q:a', '3', ogg]); fs.rmSync(wav); console.log('wrote', ogg, (fs.statSync(ogg).size / 1024).toFixed(0) + ' KB');
}
// ---------------- the pieces ----------------
// DAY: a cheerful keherwa folk tune on the flute, answered by the sitar (Bilawal, Sa = D)
{
  const bpm = 104, beat = 60 / bpm, cyc = 8 * beat, sa = 293.66, A = [
    'G G P P D P G - R G P G R S R -', 'G G P P D P S\' - N D P G R G S -', 'P P D D S\' S\' N D P D N S\' D P G -', 'G P D P G R S R G R S .N S - - -'];
  const B = ['S\' - N D P - D P G - P G R - S -', 'R G P D P G R S .N S R G R - - -', 'G G G - P D P - G R G P G - - -', 'D P G R S R G P G R S .N S - - -'];
  const parts = [[A, fl, 1], [A, si, 0.8], [B, fl, 1], [A, fl, 1.08]], sec = parts.length * 4 * cyc, T = track(sec);
  keherwa(T, bpm, sec, 0.8); drone(T, sa, sec, 0.06);
  parts.forEach(([sec2, inst, v], p) => sec2.forEach((line, i) => melody(T, line, (p * 4 + i) * cyc, beat, sa * (inst === si && p === 1 ? 2 : 1), inst, inst === si ? 0.7 : 1.0 * v, inst === si ? 0.3 : -0.1)));
  // the sitar answers the flute in the gaps
  [0, 2, 3].forEach(p => melody(T, '_ _ _ _ _ _ _ _ _ _ _ _ P\' - G\' -', (p * 4 + 1) * cyc, beat, sa, si, 0.35, 0.4));
  write(T, 'gaon_day');
}
// DAY 2: a playful Pahadi-style tune, sitar lead and flute harmony, a little faster
{
  const bpm = 112, beat = 60 / bpm, cyc = 8 * beat, sa = 277.18, M1 = ['S R G - G R G P', 'D P G R G - - -', 'P D S\' - S\' D P G', 'R G R S .D S - -', 'G P D - D P D S\'', 'R\' S\' D P G - - -', 'P G R G P D P G', 'R S .D .P .D S - -'];
  const sec = 2 * 4 * cyc, T = track(sec); keherwa(T, bpm, sec, 0.75); drone(T, sa, sec, 0.06);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) { melody(T, M1[i], (r * 4 + i / 2) * cyc, beat, sa, r ? fl : si, r ? 0.7 : 0.6, r ? -0.2 : 0.25); }
  write(T, 'gaon_day2');
}
// NIGHT: a slow, quiet Yaman flute over the drone and soft cymbals (no drums)
{
  const sa = 261.63, beat = 60 / 66, sec = 64, T = track(sec); drone(T, sa, sec, 0.08);
  const lines = ['.N - R - G - - - M - G - R - S -', '.N R G M D - - - P - - - M G R -', 'G M D N S\' - - - N D P - M G - -', 'R G M P M G R - .N R S - - - - -'];
  lines.forEach((l, i) => melody(T, l, i * 16 * beat / 2 * 2, beat * 2, sa, (f, d, from) => flute(f, d, from, 0.8), 0.6, -0.1));
  for (let t = 0; t < sec; t += beat * 4) add(T, t, manjira(1.2, 1), 0.08, -0.4);
  write(T, 'gaon_night');
}
// TITLE: a festive shehnai tune over a bhangra dhol
{
  const bpm = 124, beat = 60 / bpm, cyc = 8 * beat, sa = 311.13, L1 = ['S R G P G R S -', 'P - D P G - R -', 'G P D S\' D P G R', 'G R S .N S - - -'];
  const sec = 8 * cyc, T = track(sec); dhol(T, bpm, sec); drone(T, sa, sec, 0.05);
  for (let r = 0; r < 2; r++) L1.forEach((l, i) => melody(T, l, (r * 4 + i) * cyc, beat * 2, sa * (r ? 2 : 1) / (r ? 2 : 1), r ? fl : rd, r ? 0.7 : 0.75, 0));
  write(T, 'gaon_title');
}
fs.rmSync(TMP, { recursive: true, force: true });
