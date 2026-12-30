#!/usr/bin/env python3
"""The hymn of the greater Spells & Chivalry: client/assets/music/champion-hymn.m4a.

It is the user, singing (two recordings of 2026-12-30): "hohohohoo", eighteen times. What they do, measured: four or five
"hoo"s in 0.44 s that are one breath, each only a few decibels down from the last and never stopped; all on one note, near
enough, sagging a little in the middle and lifted at the end; then a fifth of a second of nothing. And it is very nearly a
pure tone: the note, a little of its second and third, and air. Everything that was built to sound like that did not (voices
made out of tones; one take retuned to a tune; plucked strings; bells), being brighter, and chopped, and too exact. So:

    voice       what they sang, one time after another, and nothing done to it but the hiss between them taken out
    choir       the same, with the other times they sang it round it: the same note, then lower, then higher; all of them behind the first;
                bows on the same notes and the drum they tapped only when all of them are in
    instrument  the nearest instrument to it: a clay flute (an ocarina), which is a pure tone and air too, playing exactly
                the loudness and the pitch they sang

    python3 tools/audio/champion_hymn.py voice|choir|instrument <take65.wav> <take64.wav> <out.wav>   (44.1 kHz, mono; needs numpy)
    afconvert -f m4af -d aac -b 160000 out.wav client/assets/music/champion-hymn.m4a
"""
import sys, wave
import numpy as np

SR, BAR, BARS, HOME, HELD = 44100, 0.66, 19, 69.0, .56
# each time it was sung: from, to (seconds). (The first of take 64 is left out: it was too loud for the telephone)
SUNG65 = [(.559, 1.008), (1.222, 1.681), (1.911, 2.345), (2.589, 3.043), (3.258, 3.677), (3.951, 4.415), (4.654, 5.093)]
SUNG64 = [(.903, 1.352), (1.561, 2.015), (2.200, 2.654), (2.854, 3.298), (3.502, 3.936), (4.190, 4.605), (4.829, 5.243), (5.463, 5.907), (6.126, 6.565), (6.805, 7.224)]
hz = lambda m: 440 * 2 ** ((m - 69) / 12)


def read(name):
    w = wave.open(name); assert w.getframerate() == SR and w.getnchannels() == 1
    return np.frombuffer(w.readframes(w.getnframes()), np.int16) / 32768


def shaped(x, low, high, air=0.0):
    F = np.fft.rfft(x); q = np.maximum(np.fft.rfftfreq(len(x), 1 / SR), 1); up = lambda f, w: 1 / (1 + np.exp(-(np.log2(q / f)) / w))
    return np.fft.irfft(F * 10 ** ((air * up(1900, .25) - 48 * (1 - up(low, .08)) - 40 * up(high, .12)) / 20), len(x))


class Phrase:
    """One time it was sung, with its pitch and its loudness from end to end."""
    LEAD, TAIL = .02, .05
    def __init__(self, take, a, b):
        i, j = int((a - self.LEAD) * SR), int((b + self.TAIL) * SR); s = take[i:j].copy(); u = np.arange(len(s)) / SR; end = u[-1]
        s *= np.clip(u / .012, 0, 1) * (.5 - .5 * np.cos(np.pi * np.clip((end - u) / .045, 0, 1))); self.x = s / np.sqrt((s ** 2).mean()); n = len(s); hop = 110; at = np.arange(0, n, hop); pad = np.concatenate([np.zeros(1024), s, np.zeros(2048)]); got = []
        for k in at:
            g = pad[k + 256:k + 256 + 1536] * np.hanning(1536); c = np.fft.irfft(np.abs(np.fft.rfft(g, 4096)) ** 2); lo, hi = int(SR / hz(74)), int(SR / hz(64)); p = lo + int(np.argmax(c[lo:hi])); d = c[p - 1:p + 2]
            got.append((p + .5 * (d[0] - d[2]) / (d[0] - 2 * d[1] + d[2] - 1e-15), np.sqrt((pad[k + 1024 - 150:k + 1024 + 150] ** 2).mean())))
        period, loud = np.array(got).T; ok = loud > loud.max() * .12; period = np.interp(at, at[ok], period[ok]); period = np.convolve(np.pad(period, 2, 'edge'), np.ones(5) / 5, 'valid')
        self.period = lambda k: float(np.interp(k, at, period)); self.middle = float(np.median(69 + 12 * np.log2(SR / period[ok] / 440))); self.midi = 69 + 12 * np.log2(SR / period / 440); self.at = at; self.loud = loud / loud.max()
        # where it dips: between one "hoo" and the next (three of them, about a ninth of a second apart)
        db = 20 * np.log10(np.convolve(np.pad(loud, 4, 'edge'), np.ones(9) / 9, 'valid') + 1e-6); sec = at / SR - self.LEAD; self.dips = [self.LEAD + float(sec[w][np.argmin(db[w])]) for w in ((sec > a0) & (sec < b0) for a0, b0 in ((.055, .135), (.155, .245), (.255, .345)))]; self.sec = n / SR
        slow = shaped(s, 330, 620); marks = []; k = period[0]
        while k < n - 1:
            p = self.period(k); r = int(p * .3); c0 = max(0, int(k) - r); m = c0 + int(np.argmax(slow[c0:int(k) + r + 1])); marks.append(m); k = m + p
        self.marks = np.array(marks)

    def near(self, to):
        """At `to`, which is a semitone or so off: the recording itself, run a shade faster or slower."""
        r = 2 ** ((to - self.middle) / 12); n = len(self.x); at = np.arange(0, n - 1, r); return np.interp(at, np.arange(n), self.x)

    def far(self, by, size, lead, held=0.0, rng=None):
        """Moved without being hurried: a turn of the voice at a time, every waver of it kept; and its "hoo"s where the leader's are, or it is a hum. held: the last of them drawn out by so many seconds."""
        n = len(self.x); here = np.array([0, *self.dips, self.sec]) * SR; there = np.array([0, *lead.dips, self.sec + held]) * SR; full = n + int(held * SR); out = np.zeros(full + 800); sway = (rng.uniform(4.6, 5.6), rng.uniform(0, 6)) if held else (0, 0)
        if held:  # (up to the top of it, there for a while going a little to and fro, and let go as it was let go of)
            top = self.dips[2] + .055; here = np.array([0, *self.dips, top, top + .02, top - .012, top + .018, top - .008, self.sec]) * SR; there = np.concatenate([[0], lead.dips, lead.dips[2] + .055 + held * np.linspace(0, 1, 5), [lead.dips[2] + .055 + held + self.sec - top]]) * SR
        t = 0.0; r = 2 ** (by / 12)
        while t < full - 1:
            m = int(self.marks[np.argmin(np.abs(self.marks - np.interp(t, there, here)))]); p = self.period(m); half = int(p); a, b = max(0, m - half), min(n, m + half + 1); g = self.x[a:b] * np.hanning(2 * half + 1)[a - (m - half):2 * half + 1 - ((m + half + 1) - b)]
            k = max(8, int(len(g) / size)); g = np.interp(np.linspace(0, len(g) - 1, k), np.arange(len(g)), g); j = int(t + 200 - (m - a) / size)
            if j >= 0 and j + k < len(out): out[j:j + k] += g
            t += p / r / (2 ** (.14 / 12 * np.sin(6.2832 * sway[0] * t / SR + sway[1])) if held and t > there[4] else 1)
        s = out[200:200 + full]; return s / np.sqrt((s ** 2).mean())

    def clay(self, rng):
        """The same phrase on a clay flute: the pitch and the loudness it was sung with; the note, very little over it, and breath."""
        n = len(self.x); k = np.arange(n); e = np.interp(k, self.at, self.loud); f = hz(np.interp(k, self.at, self.midi) - self.middle + HOME); ph = 2 * np.pi * np.cumsum(f) / SR
        s = np.sin(ph) + .045 * e * np.sin(2 * ph + .4) + .11 * e * np.sin(3 * ph + 1.1) + .012 * np.sin(5 * ph); nz = rng.normal(0, 1, n); b = shaped(nz, 420, 5200); chiff = shaped(rng.normal(0, 1, n), 900, 3800)
        edge = np.maximum(0, np.gradient(np.convolve(e, np.ones(400) / 400, 'same'))); edge = edge / edge.max(); s = s * e ** 1.15 + b * .055 * e ** .6 + chiff * .16 * edge; return s / np.sqrt((s ** 2).mean())


def bowed(m, d, rng):
    """A player of the strings, the bow kept over the fingerboard so that it is round: a stroke for each group."""
    n = int((d + .06) * SR); u = np.arange(n) / SR; ph = 2 * np.pi * np.cumsum(hz(m + rng.normal(0, .06) + .08 * np.sin(2 * np.pi * rng.uniform(5, 6) * u + rng.uniform(0, 6)))) / SR + rng.uniform(0, 6)
    s = sum(np.sin(ph * h + rng.uniform(0, 6)) / h ** 1.6 for h in range(1, 14)); beat = .72 + .28 * np.cos(2 * np.pi * (u - .04) / .108); return s * beat * np.clip(u / .02, 0, 1) * np.clip((d + .05 - u) / .06, 0, 1)


def drum(rng, deep, hard):
    """A frame drum, stopped with the hand: the low skin, and enough over 200 Hz for a phone to have it."""
    n = int(0.6 * SR); u = np.arange(n) / SR; f = deep * (1 + 0.6 * np.exp(-u / 0.03)); low = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-u / 0.075)
    skin = sum(np.sin(2 * np.pi * deep * r * u + rng.uniform(0, 6)) * np.exp(-u / t) * a for r, t, a in ((2.14, .08, .5), (3.6, .06, .42), (5.1, .05, .3), (7.3, .03, .2)))
    nz = np.convolve(rng.normal(0, 1, n), np.ones(9) / 9, 'same') * np.exp(-u / 0.012); return (low + skin + nz * 0.9 * hard) * np.clip(u / 0.0015, 0, 1)


def room(x, rng, wet):
    """The walls round them and no more: a few near echoes, gone in a tenth of a second, so that a silence is one."""
    n = int(0.16 * SR); u = np.arange(n) / SR; m = len(x) + n; L = 1 << int(np.ceil(np.log2(m))); out = []
    for ear in range(2):
        ir = rng.normal(0, 1, n) * np.exp(-u / 0.026) * np.clip((u - 0.007) / 0.004, 0, 1); ir = np.convolve(ir, np.ones(3) / 3, 'same'); ir /= np.sqrt((ir ** 2).sum())
        out.append(np.concatenate([x[:, ear], np.zeros(n)]) + wet * np.fft.irfft(np.fft.rfft(x[:, ear], L) * np.fft.rfft(ir, L), L)[:m])
    return np.stack(out, 1)


def hymn(kind, a, b):
    rng = np.random.default_rng(1230); a, b = shaped(a, 300, 9500, 5), shaped(b, 300, 9500, 5); one, two = [Phrase(a, *g) for g in SUNG65], [Phrase(b, *g) for g in SUNG64]; every = one + two
    n = int((BARS * BAR + 1) * SR); mix = np.zeros((n, 2)); order = two + one + two[1:3]  # (as they were sung, one after another)
    def lay(s, t, pan, level):
        i = max(0, int(t * SR)); j = min(n, i + len(s)); mix[i:j, 0] += s[:j - i] * level * np.cos((pan + 1) * np.pi / 4); mix[i:j, 1] += s[:j - i] * level * np.sin((pan + 1) * np.pi / 4)
    # nobody singing keeps perfect time, and neither does this
    begins = [bar * BAR + .02 + (rng.normal(0, .009) if bar else 0) for bar in range(BARS)]
    for bar, t in enumerate(begins): lay(order[bar].clay(rng) if kind == 'instrument' else (order[bar].near(HOME) if bar < BARS - 1 else order[bar].far(HOME - order[bar].middle, 1, order[bar], HELD, rng)), t, 0, .30 if kind != 'choir' else .27)
    if kind == 'choir':
        # each singer is another of the times it was sung, and never the same one twice running
        for many, first, by, size, level, grow in ((9, 1, 0, 1, .13, .012), (7, 5, -5, .97, .065, .015), (6, 5, -9, .95, .042, .015), (7, 9, 3, 1.05, .072, .012), (6, 12, 12, 1.12, .022, .01)):
            for k in range(many):
                pan = np.clip((-1) ** k * rng.uniform(.15, .95), -1, 1); off = rng.normal(0, .08); late = abs(rng.normal(0, .010)); wave_at = rng.uniform(.25, .6), rng.uniform(0, 6); own = rng.uniform(.8, 1.15); body = size * rng.uniform(.96, 1.05); before = None
                for bar in range(first, BARS):
                    w = every[rng.integers(len(every))]
                    while w is before or w is order[bar]: w = every[rng.integers(len(every))]
                    before = w; to = HOME + by + off + .06 * np.sin(6.2832 * wave_at[0] * bar + wave_at[1]) + rng.normal(0, .05); s = w.far(to - w.middle, body, order[bar], HELD if bar == BARS - 1 else 0, rng); s = s if by >= 0 else shaped(s, 150, 1700); lay(s, begins[bar] + late + rng.normal(0, .004), pan, level * own / np.sqrt(many) * (1 + grow * (bar - first)) * (.7 if bar == first else 1))
        for k in range(6):  # bows, under them
            m, first = ((57, 8), (64, 8), (69, 8), (57, 12), (45, 12), (52, 12))[k]
            for bar in range(first, BARS): lay(bowed(m, .43 + (HELD if bar == BARS - 1 else 0), rng), begins[bar] + rng.normal(0, .006), (-1) ** k * .5, .016)
        for bar in range(12, BARS):
            for i, (v, deep) in enumerate(((.35, 92), (.75, 74), (.5, 88), (.85, 66))): lay(drum(rng, deep, .9), begins[bar] + i * .108, 0, v * .11)
    out = room(mix, rng, .10); gate = np.ones(len(out)); fall = int(.03 * SR)
    for bar in range(BARS):  # and between one and the next, nothing
        i = int((begins[bar] + .53 + (HELD if bar == BARS - 1 else 0)) * SR); j = int((begins[bar + 1] - .004) * SR) if bar < BARS - 1 else len(out); gate[i:i + fall] = np.linspace(1, 0, fall)[:max(0, min(fall, len(out) - i))]; gate[i + fall:j] = 0
    out *= gate[:, None]; out *= .82 / np.quantile(np.abs(out), .9998); return np.where(np.abs(out) > .7, np.sign(out) * (.7 + .28 * np.tanh((np.abs(out) - .7) / .28)), out)[:int((begins[-1] + .6 + HELD) * SR)]


if __name__ == '__main__':
    out = hymn(sys.argv[1], read(sys.argv[2]), read(sys.argv[3])); w = wave.open(sys.argv[4], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(out, -1, 1) * 32767).astype(np.int16).tobytes()); print(sys.argv[1], 'seconds', round(len(out) / SR, 2))
