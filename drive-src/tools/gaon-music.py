#!/usr/bin/env python3
"""Apna Gaon: original Punjabi / Haryanvi style background music, made from scratch (no samples, no copyrighted songs).

Instruments are synthesised with numpy: dhol (dagga = bass head, tilli = thin stick), tumbi (plucked string,
Karplus-Strong), algoza (double flute), harmonium drone, claps, and 'hoye' / 'balle' shouts (formant voice).
Each track is a whole number of bars and its reverb tail is wrapped to the start, so it loops without a gap.
Usage: python3 tools/gaon-music.py <out_dir>   (writes gaon_<name>.ogg with ffmpeg)
"""
import numpy as np, subprocess, sys, os, functools

SR = 32000
rng = np.random.default_rng(7)
TAU = 2 * np.pi


def env_exp(n, tau):
    return np.exp(-np.arange(n) / (tau * SR))


def bandpass_noise(n, lo, hi, seed=0):
    r = np.random.default_rng(seed)
    x = r.standard_normal(n)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    m = np.exp(-0.5 * ((np.log(np.maximum(f, 1)) - np.log((lo * hi) ** 0.5)) / (np.log(hi / lo) / 2.5)) ** 2)
    return np.fft.irfft(X * m, n)


def filt(x, shape):  # shape(f) -> gain
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X * shape(f), len(x))


# ---------------- dhol ----------------
@functools.lru_cache(None)
def dagga(v=0):  # the big bass head, hit with the curved stick: deep boom with a pitch drop
    n = int(0.9 * SR); t = np.arange(n) / SR
    f = 52 + 48 * np.exp(-t / 0.045) + (v * 4)
    ph = TAU * np.cumsum(f) / SR
    body = np.sin(ph) * env_exp(n, 0.32) + 0.35 * np.sin(2.02 * ph) * env_exp(n, 0.12)
    slap = bandpass_noise(n, 180, 900, seed=11 + v) * env_exp(n, 0.012) * 0.9
    x = body + slap
    return x / np.abs(x).max()


@functools.lru_cache(None)
def tilli(v=0):  # the thin cane on the treble head: a dry crack with a ring
    n = int(0.25 * SR); t = np.arange(n) / SR
    crack = bandpass_noise(n, 1800 + 200 * v, 6500, seed=21 + v) * env_exp(n, 0.018)
    ring = (np.sin(TAU * (410 + 15 * v) * t) * 0.5 + np.sin(TAU * 655 * t) * 0.3) * env_exp(n, 0.07)
    x = crack * 1.2 + ring
    return x / np.abs(x).max()


@functools.lru_cache(None)
def clap():
    n = int(0.3 * SR); x = np.zeros(n)
    for k, d in enumerate([0, 0.009, 0.018, 0.03]):
        i = int(d * SR); x[i:] += bandpass_noise(n - i, 900, 4200, seed=31 + k) * env_exp(n - i, 0.012 if k < 3 else 0.09)
    return x / np.abs(x).max()


@functools.lru_cache(None)
def chimta():  # tongs with jingles: shimmering metal
    n = int(0.35 * SR); t = np.arange(n) / SR
    x = sum(np.sin(TAU * f * t + k) for k, f in enumerate([2630, 3410, 4870, 6120])) * env_exp(n, 0.09)
    x += bandpass_noise(n, 5000, 11000, seed=41) * env_exp(n, 0.05)
    return x / np.abs(x).max()


# ---------------- tumbi (plucked high string) ----------------
@functools.lru_cache(None)
def pluck(freq, dur=0.45, bright=0.996):
    n = int(dur * SR); p = max(2, int(SR / freq))
    buf = rng.uniform(-1, 1, p)
    buf = buf - buf.mean()
    out = np.empty(n)
    for i in range(n):  # Karplus-Strong with a slight brightness
        out[i] = buf[i % p]
        j = i % p
        buf[j] = bright * 0.5 * (buf[j] + buf[(j + 1) % p])
    out *= env_exp(n, dur * 0.5)
    # the tumbi's nasal buzz: a little drive and a high-mid boost
    out = np.tanh(out * 2.2)
    out = filt(out, lambda f: 0.4 + np.exp(-0.5 * ((f - 2400) / 1200) ** 2) * 1.4)
    return out / np.abs(out).max()


# ---------------- algoza (double flute) ----------------
def flute(freq, dur, vib=5.2, seed=0):
    n = int(dur * SR); t = np.arange(n) / SR
    v = 1 + 0.012 * np.sin(TAU * vib * t) * np.clip(t / 0.25, 0, 1)
    ph = TAU * np.cumsum(freq * v) / SR
    tone = np.sin(ph) + 0.18 * np.sin(2 * ph) + 0.06 * np.sin(3 * ph)
    tone2 = np.sin(ph * 1.004 + 0.4) * 0.6  # the second pipe, a hair sharp
    breath = bandpass_noise(n, freq * 1.5, freq * 6, seed=51 + seed) * 0.12
    a = np.clip(t / 0.04, 0, 1) * np.clip((dur - t) / 0.08, 0, 1)
    return (tone + tone2 + breath) * a


# ---------------- harmonium drone ----------------
def reed(freq, dur):
    n = int(dur * SR); t = np.arange(n) / SR
    x = np.zeros(n)
    for k in range(1, 12):
        x += np.sin(TAU * freq * k * t + k) / k * (1 if k % 2 else 0.6)
    a = np.clip(t / 0.15, 0, 1) * np.clip((dur - t) / 0.2, 0, 1)
    x = filt(x, lambda f: 1 / (1 + (f / 1800) ** 2))
    return x * a


# ---------------- shouts: 'hoye!', 'balle!', 'oye!' (formant voice) ----------------
VOW = {'o': [(450, 80), (800, 90), (2830, 120)], 'e': [(400, 70), (2000, 100), (2550, 120)], 'a': [(730, 90), (1090, 100), (2440, 120)], 'u': [(325, 70), (700, 80), (2530, 120)]}


def voice(parts, f0a, f0b, seed=0):
    """parts: [(vowel, seconds)]; pitch glides f0a -> f0b; a rough, happy shout"""
    dur = sum(d for _, d in parts); n = int(dur * SR); t = np.arange(n) / SR
    f0 = f0a + (f0b - f0a) * np.clip(t / dur, 0, 1) ** 0.6
    f0 *= 1 + 0.02 * np.sin(TAU * 6 * t)
    ph = np.cumsum(f0) / SR
    src = (ph % 1.0) * 2 - 1  # sawtooth ~ glottal pulses
    src += 0.15 * np.random.default_rng(61 + seed).standard_normal(n)
    out = np.zeros(n); pos = 0
    for vw, d in parts:
        m = int(d * SR); seg = src[pos:pos + m]
        fm = VOW[vw]
        y = filt(seg, lambda f, fm=fm: sum(np.exp(-0.5 * ((f - c) / bw) ** 2) * (1.0 if i == 0 else 0.7 if i == 1 else 0.35) for i, (c, bw) in enumerate(fm)))
        fade = np.ones(m); k = min(m // 4, int(0.03 * SR)); fade[:k] = np.linspace(0, 1, k); fade[-k:] = np.linspace(1, 0, k)
        out[pos:pos + m] = y * fade; pos += m
    a = np.clip(t / 0.02, 0, 1) * np.clip((dur - t) / 0.12, 0, 1)
    out = np.tanh(out / np.abs(out).max() * 2.0) * a
    return out


@functools.lru_cache(None)
def shout(kind):
    if kind == 'hoye': x = np.concatenate([bandpass_noise(int(0.05 * SR), 800, 3000, 71) * 0.3, voice([('o', 0.14), ('e', 0.26)], 330, 470)])
    elif kind == 'balle': x = voice([('a', 0.12), ('e', 0.3)], 300, 420, 1)
    elif kind == 'oye': x = voice([('o', 0.1), ('e', 0.22)], 360, 520, 2)
    else: x = voice([('a', 0.08), ('a', 0.12), ('e', 0.2)], 280, 400, 3)  # 'aha-ee'
    # a little crowd: three voices, a bit apart
    y = np.zeros(len(x) + int(0.05 * SR))
    for k, (d, g) in enumerate([(0, 1), (0.018, 0.6), (0.037, 0.5)]):
        i = int(d * SR); y[i:i + len(x)] += x * g
    return y / np.abs(y).max()


# ---------------- music theory: a Khamaj-like scale on Sa ----------------
def note(sa, deg, octv=0):  # degrees: 0 Sa 1 Re 2 Ga 3 Ma 4 Pa 5 Dha 6 ni(komal) 7 Ni
    semis = [0, 2, 4, 5, 7, 9, 10, 11]
    o, d = divmod(deg, 8) if deg >= 0 else (-1, deg + 8)
    return sa * 2 ** ((semis[d] + 12 * (o + octv)) / 12)


class Track:
    def __init__(s, bpm, bars, swing=0.0):
        s.bpm, s.bars = bpm, bars; s.beat = 60 / bpm; s.len = bars * 4 * s.beat
        s.n = int(s.len * SR); s.L = np.zeros(s.n + SR * 3); s.R = np.zeros(s.n + SR * 3); s.swing = swing

    def at(s, bar, beat):  # beat may be fractional; swing pushes the off-beat 8ths
        b = beat
        fr = b % 1
        if abs(fr - 0.5) < 1e-6: b += s.swing
        return (bar * 4 + b) * s.beat

    def put(s, x, t, g=1.0, pan=0.0):
        i = int(t * SR)
        if i >= s.n: i -= s.n  # wrap (the loop)
        m = min(len(x), len(s.L) - i)
        s.L[i:i + m] += x[:m] * g * (1 - max(0, pan)); s.R[i:i + m] += x[:m] * g * (1 + min(0, pan))

    def reverb(s, amount=0.18, size=1.3):
        n = int(size * SR); ir = np.random.default_rng(81).standard_normal(n) * env_exp(n, size / 5)
        ir = filt(ir, lambda f: 1 / (1 + (f / 5000) ** 2)); ir /= np.sqrt((ir ** 2).sum())
        for ch in (s.L, s.R):
            m = len(ch) + n
            wet = np.fft.irfft(np.fft.rfft(ch, m) * np.fft.rfft(ir, m), m)[:len(ch)]
            ch += wet * amount

    def render(s, path, gain=0.9):
        s.reverb()
        L = s.L[:s.n].copy(); R = s.R[:s.n].copy()
        L[:len(s.L) - s.n] += s.L[s.n:]; R[:len(s.R) - s.n] += s.R[s.n:]  # wrap the tail to the start
        pk = max(np.abs(L).max(), np.abs(R).max())
        L = np.tanh(L / pk * 1.3) * gain; R = np.tanh(R / pk * 1.3) * gain
        pcm = (np.stack([L, R], 1) * 32767).astype('<i2').tobytes()
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libvorbis', '-q:a', '3', path], input=pcm, check=True)


# ---------------- the dhol patterns (12/8 'chaal' feel written as triplets) ----------------
CHAAL = [  # per beat: list of (triplet slot 0..2, 'D' dagga / 't' tilli / 'Dt' both)
    [(0, 'Dt'), (2, 't')], [(1, 't'), (2, 'D')], [(0, 'Dt'), (2, 't')], [(0, 't'), (1, 't'), (2, 'D')],
]
CHAAL_FILL = [[(0, 'Dt'), (1, 't'), (2, 't')], [(0, 'D'), (1, 't'), (2, 't')], [(0, 'Dt'), (1, 'D'), (2, 't')], [(0, 'D'), (1, 'D'), (2, 'Dt')]]
HARYANVI = [  # a straighter, heavier 4/4 'dhamaal' groove
    [(0, 'Dt'), (1.5, 't')], [(0.5, 't'), (1, 'D')], [(0, 'Dt'), (0.75, 't')], [(0.5, 'D'), (0.75, 't')],
]


def drums(T, bar, pat, trip=True, vel=1.0, hat=True):
    for b, hits in enumerate(pat):
        for slot, kind in hits:
            t = T.at(bar, b + (slot / 3 if trip else slot / 2))
            if 'D' in kind: T.put(dagga((bar + b) % 3), t, 0.95 * vel, -0.1)
            if 't' in kind: T.put(tilli((bar * 4 + b + int(slot * 3)) % 4), t, 0.42 * vel, 0.25)
        if hat: T.put(chimta(), T.at(bar, b + 0.5), 0.07, 0.4)


def riff(T, bar, sa, degs, step=0.25, g=0.32, octv=2, pan=-0.3):
    for k, d in enumerate(degs):
        if d is None: continue
        T.put(pluck(round(note(sa, d, octv), 2), 0.32 if step < 0.4 else 0.5), T.at(bar, k * step), g, pan)


def melody(T, bar, sa, phrase, g=0.22, octv=1, pan=0.2, seed=0):
    t = 0.0
    for d, ln in phrase:
        if d is not None: T.put(flute(note(sa, d, octv), ln * T.beat * 0.98, seed=seed), T.at(bar, t), g, pan)
        t += ln


def drone(T, bar, sa, bars=1, g=0.06):
    T.put(reed(sa / 2, bars * 4 * T.beat), T.at(bar, 0), g, 0) ; T.put(reed(sa * 0.75, bars * 4 * T.beat), T.at(bar, 0), g * 0.6, 0)


def claps(T, bar, g=0.25):
    for b in (1, 3): T.put(clap(), T.at(bar, b), g, 0.15)


def build(name, out):
    if name == 'title':  # 'Dhol Di Awaaz' – loud and proud
        T = Track(112, 24); sa = 277.2  # C#
        R1 = [7, 7, 5, 7, 8, 7, 5, 4, 5, 5, 4, 2, 4, None, 2, 0]
        R2 = [4, 4, 5, 7, 5, 4, 2, 4, 2, 2, 1, 0, 1, None, 0, None]
        for bar in range(24):
            if bar < 2: drums(T, bar, CHAAL, vel=0.7, hat=False); continue
            drums(T, bar, CHAAL_FILL if bar % 8 == 7 else CHAAL)
            if bar % 4 == 0: drone(T, bar, sa, 4)
            riff(T, bar, sa, R1 if (bar // 2) % 2 == 0 else R2)
            if bar >= 8: claps(T, bar)
            if bar >= 8 and bar % 4 == 2: melody(T, bar, sa, [(4, 1), (5, 0.5), (7, 0.5), (8, 1.5), (7, 0.5)], 0.2)
            if bar % 8 == 4: T.put(shout('hoye'), T.at(bar, 3.5), 0.4, -0.2)
            if bar % 8 == 0 and bar >= 8: T.put(shout('balle'), T.at(bar, 0.5), 0.35, 0.2)
    elif name == 'day':  # 'Khet Di Bhangra' – the day in the fields, algoza leads
        T = Track(100, 32); sa = 293.7  # D
        A = [(4, 1), (5, 0.5), (4, 0.5), (2, 1), (4, 1)]; B = [(5, 0.5), (7, 0.5), (8, 1), (7, 0.5), (5, 0.5), (4, 1)]
        C = [(2, 1), (4, 0.5), (2, 0.5), (1, 1), (0, 1)]; Dm = [(1, 0.5), (2, 0.5), (4, 1), (2, 1), (None, 1)]
        TR = [None, 4, None, 4, 5, 4, 2, None]
        for bar in range(32):
            drums(T, bar, CHAAL_FILL if bar % 8 == 7 else CHAAL, vel=0.85)
            if bar % 4 == 0: drone(T, bar, sa, 4, 0.05)
            riff(T, bar, sa, TR, step=0.5, g=0.22)
            if bar >= 4: melody(T, bar, sa, [A, B, C, Dm][bar % 4], 0.24, seed=bar % 3)
            if bar >= 16: claps(T, bar, 0.18)
            if bar % 16 == 12: T.put(shout('oye'), T.at(bar, 3.5), 0.33, 0.3)
    elif name == 'day2':  # 'Haryanvi Thumka' – heavier, straight dhamaal groove with a been-like lead
        T = Track(104, 32); sa = 261.6  # C
        R = [0, None, 2, 4, None, 4, 5, 4, 2, None, 0, 2, 4, 2, 0, None]
        L = [[(4, 0.5), (5, 0.5), (6, 1), (5, 0.5), (4, 0.5), (2, 1)], [(4, 1), (2, 0.5), (1, 0.5), (0, 2)]]
        for bar in range(32):
            drums(T, bar, HARYANVI, trip=False, vel=0.95)
            if bar % 8 == 7: drums(T, bar, CHAAL_FILL, vel=0.6, hat=False)
            if bar % 4 == 0: drone(T, bar, sa, 4, 0.07)
            riff(T, bar, sa, R, g=0.26, octv=1)
            if bar >= 8: melody(T, bar, sa, L[bar % 2], 0.22, octv=1, seed=bar % 2)
            if bar >= 8: claps(T, bar, 0.22)
            if bar % 8 == 4: T.put(shout('aha'), T.at(bar, 3), 0.33, -0.25)
    elif name == 'chill':  # 'Pind Di Shaam' – evening in the village, soft dholak and flute
        T = Track(86, 24); sa = 246.9  # B
        P = [[(4, 2), (5, 1), (4, 1)], [(2, 2), (1, 1), (0, 1)], [(2, 1), (4, 1), (5, 2)], [(4, 3), (None, 1)]]
        for bar in range(24):
            drums(T, bar, [[(0, 'D')], [(2, 't')], [(0, 'D'), (2, 't')], [(1, 't')]], vel=0.55, hat=False)
            if bar % 4 == 0: drone(T, bar, sa, 4, 0.07)
            riff(T, bar, sa, [0, None, 4, None, 7, None, 4, None], step=0.5, g=0.16, octv=1)
            if bar >= 2: melody(T, bar, sa, P[bar % 4], 0.26, seed=bar % 3)
    elif name == 'mela':  # 'Mela Masti' – the fair: fast dhol, everyone dances
        T = Track(132, 32); sa = 311.1  # D#
        R1 = [7, 8, 7, 5, 7, 8, 7, 5, 4, 5, 4, 2, 4, 5, 4, 2]; R2 = [0, 2, 4, 5, 7, 5, 4, 2, 4, 2, 1, 0, 1, 2, 0, None]
        for bar in range(32):
            drums(T, bar, CHAAL_FILL if bar % 4 == 3 else CHAAL, vel=1.0)
            if bar % 4 == 0: drone(T, bar, sa, 4, 0.05)
            riff(T, bar, sa, R1 if bar % 2 == 0 else R2, g=0.3)
            claps(T, bar, 0.26)
            if bar % 8 == 2: melody(T, bar, sa, [(7, 0.5), (8, 0.5), (9, 1), (8, 0.5), (7, 0.5), (5, 1)], 0.2)
            if bar % 4 == 0: T.put(shout(['hoye', 'balle', 'oye', 'aha'][bar // 4 % 4]), T.at(bar, 2.5), 0.4, (-0.3, 0.3)[bar % 2])
    else:
        raise SystemExit('unknown track ' + name)
    T.render(os.path.join(out, f'gaon_{name}.ogg'))
    print('made', name, round(T.len, 1), 's')


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    for nm in (sys.argv[2:] or ['title', 'day', 'day2', 'chill', 'mela']): build(nm, out)
