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

    game        what is in the game: that voice a good deal higher, going up at the end of every four as they said it should
                ("sing, sing, sing, and up"), a recorder with it, chords moving under it, a bass and drums; and a last held note

    hall        what was in the game after that: the first call of that ("sing, sing, sing, and up") exactly as it was, over and over for
                as long as he is the champion; with more of the same singers and strings out to the sides of it, all of them in
                a very great room
    rise        what begins the ultimate: the same voice, held, and a great many of it, each going up into its place in the
                chord, and higher and higher ones coming in, until the blade goes by
    steady      what was in it next: the first of those calls and nothing else, on one note without a waver, over and over
    counts      what is in the game now: twelve bars of that, eight higher, four higher still, and then a long note and a long high one
    bell        what is rung as the blade goes by, out of the silence (champion-bell.m4a)
    haa         what begins it now, on the stroke of the change: "haaa", high, on one chord, for three quarters of a second
    grand       to compare with steady: the same four beats as an orchestra has them, the note, up, the note, up, and no "ho"

    python3 tools/audio/champion_hymn.py voice|choir|instrument|game|hall|rise|steady|haa|counts|bell|grand <take65.wav> <take64.wav> <out.wav>   (44.1 kHz, mono; needs numpy)
    afconvert -f m4af -d aac -b 160000 out.wav client/assets/music/champion-hymn.m4a   (counts; and haa is champion-rise.m4a)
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

    def far(self, by, size, lead, held=0.0, rng=None, still=None):
        """Moved without being hurried: a turn of the voice at a time, every waver of it kept; and its "hoo"s where the leader's are, or it is a hum. held: the last of them drawn out by so many seconds. still: on this one note from end to end, whatever way it wandered."""
        n = len(self.x); here = np.array([0, *self.dips, self.sec]) * SR; there = np.array([0, *lead.dips, self.sec + held]) * SR; full = n + int(held * SR); out = np.zeros(full + 800); sway = (rng.uniform(4.6, 5.6), rng.uniform(0, 6)) if held else (0, 0)
        if held:  # (up to the top of it, there for a while going a little to and fro, and let go as it was let go of)
            top = self.dips[2] + .055; here = np.array([0, *self.dips, top, top + .02, top - .012, top + .018, top - .008, self.sec]) * SR; there = np.concatenate([[0], lead.dips, lead.dips[2] + .055 + held * np.linspace(0, 1, 5), [lead.dips[2] + .055 + held + self.sec - top]]) * SR
        t = 0.0; r = 2 ** (by / 12)
        while t < full - 1:
            m = int(self.marks[np.argmin(np.abs(self.marks - np.interp(t, there, here)))]); p = self.period(m); half = int(p); a, b = max(0, m - half), min(n, m + half + 1); g = self.x[a:b] * np.hanning(2 * half + 1)[a - (m - half):2 * half + 1 - ((m + half + 1) - b)]
            k = max(8, int(len(g) / size)); g = np.interp(np.linspace(0, len(g) - 1, k), np.arange(len(g)), g); j = int(t + 200 - (m - a) / size)
            if j >= 0 and j + k < len(out): out[j:j + k] += g
            t += (p / r) ** (.12 if still else 1) * (SR / hz(still) if still else 1) ** (.88 if still else 0) / (2 ** (.14 / 12 * np.sin(6.2832 * sway[0] * t / SR + sway[1])) if held and t > there[4] else 1)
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


# the tune: a note to each "hohohohoo". It never takes the voice more than seven semitones over where it was sung (past that
# it is a cartoon's): what goes higher is the recorder's. The chords go i VI III VII and end in the major, on the third
TUNE = [72, 72, 72, 74, 72, 72, 74, 76, 74, 72, 74, 76, 72, 74, 76, 76, 74, 74, 76]
CHORDS = ['Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'C', 'Dm', 'F', 'G', 'Am', 'F', 'G', 'C', 'Am', 'Bb', 'G', 'C']
NOTES = {'Am': (33, (57, 60, 64, 69)), 'F': (41, (57, 60, 65, 69)), 'C': (36, (55, 60, 64, 67)), 'G': (43, (55, 59, 62, 67)), 'Dm': (38, (57, 62, 65, 69)), 'Bb': (34, (58, 62, 65, 70))}
# the recorder's own tune over it, two notes to a bar, from the fifth bar (None: with the voice)
OVER = {4: (76, 79), 5: (77, 81), 6: (79, 83), 7: (84, 79), 8: (81, 77), 9: (81, 84), 10: (83, 79), 11: (81, 84), 12: (84, 81), 13: (83, 86), 14: (88, 84), 15: (84, 88), 16: (86, 82), 17: (83, 86)}
# two lines inside the strings, four notes to a bar, as steps of the chord (the second goes against the first)
INNER = (((1, 2, 3, 2), (2, 3, 2, 1)), ((3, 2, 1, 2), (0, 1, 2, 3)))


def string(m, d, rng, players=4, bite=1.0, soft=2600):
    """A desk of strings: each player a little off the others, the bow heard as it takes."""
    n = int((d + .10) * SR); u = np.arange(n) / SR; out = np.zeros(n)
    for _ in range(players):
        f = hz(m + rng.normal(0, .06) + .10 * np.sin(2 * np.pi * rng.uniform(5, 6.2) * u + rng.uniform(0, 6)) * np.clip(u / .2, 0, 1)); ph = 2 * np.pi * np.cumsum(f) / SR + rng.uniform(0, 6); f0 = hz(m); late = int(abs(rng.normal(0, .006)) * SR)
        s = sum(np.sin(ph * h + rng.uniform(0, 6)) / h * (1 + .9 * np.exp(-((f0 * h - 500) / 160) ** 2) + .7 * np.exp(-((f0 * h - 1100) / 350) ** 2) + .5 * np.exp(-((f0 * h - 2600) / 700) ** 2)) / (1 + (f0 * h / soft) ** 2) for h in range(1, min(30, int(11000 / f0)))); out[late:] += s[:n - late]
    e = np.clip(u / .016, 0, 1) * (.62 + .38 * bite * np.exp(-u / .06)) * np.clip((d + .09 - u) / .09, 0, 1); return (out / np.sqrt(players) + shaped(rng.normal(0, 1, n), 1200, 5000) * .25 * bite * np.exp(-u / .02)) * e


def horn(m, d, rng):
    """Horns, opening as they are blown."""
    n = int((d + .15) * SR); u = np.arange(n) / SR; out = np.zeros(n); f0 = hz(m)
    for _ in range(3):
        ph = 2 * np.pi * np.cumsum(hz(m + rng.normal(0, .05) - .25 * np.exp(-u / .03))) / SR + rng.uniform(0, 6); open_ = 420 + 1500 * np.clip(u / .09, 0, 1) * np.exp(-np.maximum(0, u - .12) / .9)
        out += sum(np.sin(ph * h) / h ** .7 / (1 + (f0 * h / open_) ** 4) for h in range(1, 16))
    return out / 2 * np.clip(u / .03, 0, 1) * np.clip((d + .14 - u) / .14, 0, 1)


def swell(d, rng):
    """A cymbal, brought up with soft sticks to where the chord comes."""
    n = int(d * SR); u = np.arange(n) / SR; return shaped(rng.normal(0, 1, n), 2500, 11500) * (u / d) ** 3


def recorder(m, w, d, rng, held=0.0):
    """A recorder on the same notes, tongued where the voice dips: what makes it a tune in a game and not a person in a room."""
    n = int((d + held + .05) * SR); u = np.arange(n) / SR; cuts = [0, *[x - w.LEAD for x in w.dips]]; e = np.zeros(n); ends = cuts[1:] + [d + held]
    for a, b in zip(cuts, ends): e = np.maximum(e, np.where((u >= a) & (u < b + .012), np.clip((u - a) / .009, 0, 1) * np.clip((b - u + .012) / .028, 0, 1) * (.86 + .14 * np.exp(-np.maximum(0, u - a) / .03)), 0))
    f = hz(m + .10 * np.sin(2 * np.pi * 5.3 * u) * np.clip((u - .45) / .2, 0, 1)); ph = 2 * np.pi * np.cumsum(f * np.ones(n)) / SR
    s = np.sin(ph) + .10 * np.sin(2 * ph + .3) + .20 * np.sin(3 * ph + 1) + .05 * np.sin(4 * ph) + .05 * np.sin(5 * ph + 2); return (s + shaped(rng.normal(0, 1, n), 1500, 7000) * .07) * e


def pulse(m, d, rng, held=0.0):
    """Low strings, one short stroke to each "ho": the engine of it."""
    n = int((d + held + .06) * SR); u = np.arange(n) / SR; ph = 2 * np.pi * hz(m + rng.normal(0, .04)) * u + rng.uniform(0, 6); s = sum(np.sin(ph * h + rng.uniform(0, 6)) / h ** 1.15 for h in range(1, 16)); since = np.where(u < .33, u % .11, u - .33)
    e = np.clip(since / .008, 0, 1) * (np.where(u < .33, np.exp(-since / .07), np.exp(-since / (.07 if not held else 1.2)))); return s * e * np.clip((d + held + .05 - u) / .05, 0, 1)


def boom(rng, v=1.0):
    """The big drum, once, at the head of a phrase."""
    n = int(.9 * SR); u = np.arange(n) / SR; f = 58 * (1 + 1.1 * np.exp(-u / .022)); s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-u / .13) + .5 * np.sin(2 * np.pi * np.cumsum(f * 2.1) / SR) * np.exp(-u / .07) + .30 * shaped(rng.normal(0, 1, n), 200, 2600) * np.exp(-u / .02); return s * v


def game(a, b):
    rng = np.random.default_rng(1231); a, b = shaped(a, 300, 9500, 6), shaped(b, 300, 9500, 6); one, two = [Phrase(a, *g) for g in SUNG65], [Phrase(b, *g) for g in SUNG64]; every = one + two; order = two + one + two[1:3]; bars = len(TUNE)
    n = int((bars * BAR + 1.4) * SR); voice, back = np.zeros((n, 2)), np.zeros((n, 2)); begins = [k * BAR + .02 + (rng.normal(0, .003) if k else 0) for k in range(bars)]; D = .44
    def lay(mix, s, t, pan, level):
        i = max(0, int(t * SR)); j = min(n, i + len(s)); mix[i:j, 0] += s[:j - i] * level * np.cos((pan + 1) * np.pi / 4); mix[i:j, 1] += s[:j - i] * level * np.sin((pan + 1) * np.pi / 4)
    for k, t in enumerate(begins):
        final = k == bars - 1; held = HELD if final else 0; w, m = order[k], TUNE[k]; bass, chord = NOTES[CHORDS[k]]; full = 0 if k < 4 else 1 if k < 8 else 2 if k < 12 else 3
        # the voice, and two more of the times it was sung close about it
        lay(voice, w.far(m - w.middle, 1.04, w, held, rng), t, 0, .155)
        others = [x for x in every if x is not w]
        for pan, off in ((-.55, .07), (.55, -.08), (-.25, .03)): x = others[rng.integers(len(others))]; lay(voice, x.far(m - x.middle + off, 1.04 + off, w, held, rng), t + abs(rng.normal(.006, .006)), pan, .050)
        if full:  # the choir, on the chord
            for note in chord:
                for i in range(2 + full): x = others[rng.integers(len(others))]; lay(voice, shaped(x.far(note - x.middle + rng.normal(0, .08), 1 + (note - 69) * .012, w, held, rng), 140, 2600), t + abs(rng.normal(0, .010)), rng.uniform(-.9, .9), .026 + .005 * full)
        # the recorder: with the voice, then away over it
        lay(back, recorder(m, w, D, rng, held), t + .002, .2, .050 if full < 2 or final else .028)
        if k in OVER:
            for i, q in enumerate(OVER[k]): lay(back, flute(q, .30 if full == 3 else .58, rng), t + i * .33, -.3, .037 if full < 2 else .025) if full == 3 or i == 0 else None
        if final: lay(back, flute(88, 1.05, rng), t, -.3, .07); lay(back, flute(84, 1.05, rng), t, .3, .05)
        # strings: a bass under it all, and from the ninth bar two lines going their own ways through the gaps
        d = 1.05 if final else .30 if full < 2 else .60
        if full < 2:
            for i in range(3 if full == 0 else 4): lay(back, string(bass + 12, .085, rng, 3, 1.6), t + i * .11, 0, .040); lay(back, string(chord[(0, 2, 1, 2)[i]], .085, rng, 3, 1.5), t + i * .11, (-.5, .5)[i % 2], .026)
        else:
            lay(back, string(bass + 12, d, rng, 4, 1.2, 1500), t, 0, .058); lay(back, string(bass, d, rng, 3, 1, 900), t, 0, .050)
            for line, (pan, level) in zip(INNER, ((-.55, .036), (.55, .032))):
                # (they take turns: one holds while the other moves, two notes to a bar)
                moving = (pan < 0) == (k % 2 == 0)
                for i, step in enumerate((line[k % 2][:4:2] if moving else line[k % 2][:1]) if not final else ()): lay(back, string(chord[step] + (12 if pan < 0 and full == 3 else 0), .31 if moving else .62, rng, 5, .7, 2600), t + i * .33, pan, level * .80)
            if final:
                for q, pan in ((55, -.6), (60, .6), (64, -.3), (67, .3), (72, -.5), (76, .5)): lay(back, string(q, 1.05, rng, 5, 1.1, 3200), t, pan, .034)
        if full == 3:
            for q, pan in zip(chord[:3], (-.35, .35, 0)): lay(back, horn(q, 1.05 if final else .52, rng), t, pan, .017 if not final else .036)
        # drums: one to begin it, then none until the choir has been in for a while
        if k == 0: lay(back, boom(rng), t, 0, .17)
        if full >= 2: lay(back, boom(rng), t, 0, .27 if final else .17 if k % 2 == 0 else .12)
        if full >= 2 and not final:
            hits = ((0, 88, .30), (.33, 72, .7)) + (((.495, 84, .45), (.578, 80, .55)) if full == 3 else ())
            for at, deep, v in hits: lay(back, drum(rng, deep, 1), t + at, (-.2, .2)[int(at * 100) % 2], v * .085)
    lay(back, swell(1.30, rng), begins[-1] - 1.30, 0, .050); crash = shaped(rng.normal(0, 1, int(1.1 * SR)), 2200, 12000) * np.exp(-np.arange(int(1.1 * SR)) / SR / .28); lay(back, crash, begins[-1], .2, .050)
    out = room(voice, rng, .14); under = room(back, rng, .20); fall = int(.05 * SR)
    for part_, last_gated in ((out, bars), (under, 8)):
        gate = np.ones(len(part_))
        for k in range(min(bars, last_gated)):
            i = int((begins[k] + .52 + (HELD if k == bars - 1 else 0)) * SR); j = int((begins[k + 1] - .004) * SR) if k < bars - 1 else len(gate); gate[i:i + fall] = np.linspace(1, 0, fall)[:max(0, min(fall, len(gate) - i))]; gate[i + fall:j] = 0
        part_ *= gate[:, None]
    out = out + under; F = np.fft.rfft(out, axis=0); q = np.maximum(np.fft.rfftfreq(len(out), 1 / SR), 1); F *= (10 ** ((6 / (1 + np.exp(-np.log2(q / 1900) / .3)) - 2.5 * np.exp(-(np.log2(q / 520) / .45) ** 2)) / 20))[:, None]; out = np.fft.irfft(F, len(out), axis=0); size = int((begins[-1] + 1.24) * SR); out = out[:size]; out[-int(.12 * SR):] *= np.linspace(1, 0, int(.12 * SR))[:, None]
    e = np.sqrt(np.convolve((out ** 2).mean(1), np.hanning(3000) / np.hanning(3000).sum(), 'same')) + 1e-4; out *= (np.minimum(1, (np.quantile(e, .6) / e) ** .3))[:, None]  # (held together, as a track in a game is)
    out *= .86 / np.quantile(np.abs(out), .9995); return np.where(np.abs(out) > .7, np.sign(out) * (.7 + .27 * np.tanh((np.abs(out) - .7) / .27)), out)


def flute(m, d, rng):
    """The recorder on its own, a note at a time."""
    n = int((d + .06) * SR); u = np.arange(n) / SR; f = hz(m + .06 * np.sin(2 * np.pi * rng.uniform(.8, 1.4) * u + rng.uniform(0, 6)) + .13 * np.sin(2 * np.pi * 5.4 * u) * np.clip((u - .12) / .15, 0, 1) - .3 * np.exp(-u / .012)); ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) + .08 * np.sin(2 * ph + .3) + .16 * np.sin(3 * ph + 1) + .03 * np.sin(5 * ph + 2); e = np.clip(u / .035, 0, 1) * np.clip((d + .05 - u) / .09, 0, 1); return (s + shaped(rng.normal(0, 1, n), 1500, 7000) * (.13 + .30 * np.exp(-u / .03))) * e


# (the calls that fill his time: shared/src/champion.mjs CHAMPION, activeSec less hymnAfter; and the room's last of it)
CALL, CALLS, LAST = 4 * BAR, 5, 3.2


def theatre(x, wet, last=LAST):
    """A very great room: walls a long way off to either side, the back one answering a moment later, and it takes four seconds to be quiet. The lows are longest in it and the highs go first. (One room, the same for all of it: what begins the ultimate runs on into the hymn)"""
    rng = np.random.default_rng(1235); n = int(4.6 * SR); u = np.arange(n) / SR; m = len(x) + int(last * SR); L = 1 << int(np.ceil(np.log2(m + n))); out = np.zeros((m, 2)); mid = x.mean(1)
    for ear in range(2):
        ir = np.zeros(n)
        for lo, hi, long, level in ((150, 340, 4.4, .95), (340, 640, 3.8, .68), (640, 1900, 3.8, .95), (1900, 5200, 2.5, .85), (5200, 12000, 1.3, .5)): ir += shaped(rng.normal(0, 1, n), lo, hi) * 10 ** (-3 * u / long) * level
        ir *= np.clip((u - .070) / .06, 0, 1); ir /= np.sqrt((ir ** 2).sum())
        for at, level in ((.019, .30), (.031, .26), (.047, .24), (.068, .20), (.089, .16)): ir[int((at + .004 * ear * (1 if int(at * 1000) % 2 else -1)) * SR)] += level * .55
        src = np.concatenate([.6 * x[:, ear] + .4 * mid, np.zeros(m - len(x))]); got = np.fft.irfft(np.fft.rfft(src, L) * np.fft.rfft(ir, L), L)[:m]
        # (the back wall: on the beat of it, so that it answers and does not trip it up)
        for k, (late, level) in enumerate(((BAR / 3, .20), (2 * BAR / 3, .11), (BAR, .06))):
            i = int(late * SR); side = x[:, ear if k % 2 == 0 else 1 - ear]; got[i:i + len(side)] += (shaped(side, 260, 3000) * level / wet)[:m - i]
        out[:, ear] = np.concatenate([x[:, ear], np.zeros(m - len(x))]) + wet * got
    return out


def finished(out, top=.86, low=0.0, high=0.0):
    F = np.fft.rfft(out, axis=0); q = np.maximum(np.fft.rfftfreq(len(out), 1 / SR), 1); F *= (10 ** ((low / (1 + np.exp(np.log2(q / 230) / .22)) + high / (1 + np.exp(-np.log2(q / 2400) / .25))) / 20))[:, None]; out = np.fft.irfft(F, len(out), axis=0)
    out = out * top / np.quantile(np.abs(out), .9995); return np.where(np.abs(out) > .7, np.sign(out) * (.7 + .27 * np.tanh((np.abs(out) - .7) / .27)), out)


def around(a, b):
    """The same call by more of the same people: the singers and the strings of its first four bars, out to the sides."""
    rng = np.random.default_rng(1232); a, b = shaped(a, 300, 9500, 6), shaped(b, 300, 9500, 6); every = [Phrase(a, *g) for g in SUNG65] + [Phrase(b, *g) for g in SUNG64]; order = every[7:]; mix = np.zeros((int((CALL + 1) * SR), 2))
    def lay(s, t, pan, level):
        i = max(0, int(t * SR)); j = min(len(mix), i + len(s)); mix[i:j, 0] += s[:j - i] * level * np.cos((pan + 1) * np.pi / 4); mix[i:j, 1] += s[:j - i] * level * np.sin((pan + 1) * np.pi / 4)
    for k in range(4):
        t = k * BAR + .02; w = order[k]; bass, chord = NOTES[CHORDS[k]]
        for by, many, level in ((0, 14, .030), (-12, 16, .050)):
            for i in range(many): x = every[rng.integers(len(every))]; s = x.far(TUNE[k] + by - x.middle + rng.normal(0, .08), 1.02 + rng.normal(0, .03), w, 0, rng); lay(s if not by else shaped(s, 140, 2600), t + abs(rng.normal(0, .010)), (-1) ** i * rng.uniform(.35, .95), level)
        for i in range(3):
            for pan in (-.8, .8): lay(string(bass + 12, .085, rng, 6, 1.2), t + i * .11, pan * .5, .052); lay(string(chord[(0, 2, 1)[i]], .085, rng, 6, 1.1), t + i * .11, pan, .024)
        lay(string(bass, .40, rng, 6, .8, 900), t, 0, .120)
    F = np.fft.rfft(mix, axis=0); q = np.maximum(np.fft.rfftfreq(len(mix), 1 / SR), 1); F *= (10 ** (-3.5 / 20 * np.exp(-(np.log2(q / 320) / .8) ** 2)))[:, None]; mix = np.fft.irfft(F, len(mix), axis=0)  # (out of the leader's way)
    lay(boom(rng), .02, 0, .30); return mix


def hall(a, b):
    n = int(CALL * SR); one = game(a, b)[:n]; more = around(a, b)[:n]; more *= .95 * np.sqrt((one ** 2).mean() / (more ** 2).mean()); edge = np.clip((n - np.arange(n)) / (.004 * SR), 0, 1)[:, None]
    call = (one + more) * edge
    for k in range(4):  # (the four of them as loud as one another)
        i, j = int(k * BAR * SR), int((k + 1) * BAR * SR); call[i:j] *= .16 / np.sqrt((call[i:j] ** 2).mean())
    return finished(theatre(np.tile(call, (CALLS, 1)), .44), low=6, high=7)


def rise(a, b, to=1.05):
    """to: when the blade goes by, which is the top of it."""
    rng = np.random.default_rng(1234); a, b = shaped(a, 300, 9500, 7), shaped(b, 300, 9500, 7); every = [Phrase(a, *g) for g in SUNG65] + [Phrase(b, *g) for g in SUNG64]; full = to + .35; mix = np.zeros((int((full + .3) * SR), 2))
    # F, and everything over it that is not a weight on it; the top of it is the note the hymn begins on, an octave up
    for m, at, many, level in ((53, 0, 6, .046), (60, 0, 6, .050), (65, 0, 7, .058), (69, .14, 7, .060), (72, .28, 8, .062), (77, .42, 8, .056), (81, .56, 8, .050), (84, .70, 8, .046)):
        for i in range(many):
            begins = at + abs(rng.normal(0, .035)); d = full - begins; x = every[rng.integers(len(every))]; held = d * 1.25; s = x.far(m - x.middle + rng.normal(0, .09), 1.03 + max(0, m - 72) * .008 + rng.normal(0, .02), x, held, rng)
            s = s[int((x.dips[2] + .06) * SR):][:int(held * SR)]; n = int(d * SR); u = np.arange(n) / SR
            way = 2 ** (-.8 * (1 - np.clip(u / .16, 0, 1) ** .7) / 12); s = np.interp(np.cumsum(way), np.arange(len(s)), s)  # (up into its place)
            e = np.clip(u / .09, 0, 1) * (.42 + .58 * np.clip((begins + u) / to, 0, 1) ** 1.6) * np.clip((d - u) / .30, 0, 1) ** 1.3; breath = shaped(rng.normal(0, 1, n), 2200, 9000) * .16
            # what they sang, held, is a little hard and nasal: most of it is singers as soft as the user's own "hoo" is, nearly
            # a pure tone with breath in it, opening toward "ah" as it comes to the top; no two of them alike
            slow = lambda many, deep: np.interp(u, np.linspace(0, d, many), rng.normal(0, deep, many)); f = hz(m + rng.normal(0, .07) + slow(9, .05) + rng.uniform(.10, .22) * np.sin(2 * np.pi * rng.uniform(4.6, 5.9) * u + rng.uniform(0, 6)) * np.clip((u - .15) / .4, 0, 1) - .8 * np.exp(-u / .07))
            ph = 2 * np.pi * np.cumsum(f) / SR + rng.uniform(0, 6); wide = np.clip((begins + u) / to, 0, 1) ** 2; soft_ = np.sin(ph) + (.12 + .20 * wide) * np.sin(2 * ph + rng.uniform(0, 6)) + (.04 + .09 * wide) * np.sin(3 * ph + rng.uniform(0, 6)) + .03 * wide * np.sin(4 * ph + rng.uniform(0, 6))
            less = 1 - .32 * wide if m > 74 else 1  # (the high ones let the rest up past them at the top, or it glares)
            s = (.22 * s + 1.25 * soft_ * (1 + slow(14, .14)) + breath * 1.5) * e * level * less; pan = (-1) ** i * rng.uniform(.1, .95); j = int(begins * SR); mix[j:j + n, 0] += s * np.cos((pan + 1) * np.pi / 4); mix[j:j + n, 1] += s * np.sin((pan + 1) * np.pi / 4)
    return finished(theatre(mix, .95, 2.8), .8, high=6)


def singers(notes, lasts, rng, to=.10, off=.16, open_=1.0):
    """Many singers on "ah", each on one note and staying on it: soft, with breath at the front of it ("haa"), and the two
    places an open mouth rings at. notes: (midi, how many, how loud). lasts: seconds."""
    n = int((lasts + off) * SR); u = np.arange(n) / SR; mix = np.zeros((n, 2))
    for m, many, level in notes:
        for i in range(many):
            late = abs(rng.normal(0, .012)); f = hz(m + rng.normal(0, .055) + .05 * np.sin(2 * np.pi * rng.uniform(4.8, 5.8) * u + rng.uniform(0, 6)) * np.clip((u - .3) / .3, 0, 1) - .35 * np.exp(-u / .030)); f0 = hz(m); size = rng.uniform(.95, 1.08); ph = 2 * np.pi * np.cumsum(f) / SR + rng.uniform(0, 6)
            ring = lambda q: 1 / (1 + (q / 700) ** 1.7) + open_ * (.55 * np.exp(-((q - 900 * size) / 260) ** 2) + .42 * np.exp(-((q - 1300 * size) / 260) ** 2) + .16 * np.exp(-((q - 2900 * size) / 420) ** 2))
            tone = sum(np.sin(ph * h + rng.uniform(0, 6)) * ring(f0 * h) for h in range(1, min(12, int(9000 / f0)))); tone *= 1 / ring(f0); slow = np.interp(u, np.linspace(0, lasts + off, 9), rng.normal(0, .08, 9))
            e = np.clip((u - late) / to, 0, 1) ** .8 * np.clip((lasts + off - u) / off, 0, 1) ** 1.4; breath = shaped(rng.normal(0, 1, n), 1500, 7500) * (.10 + .55 * np.exp(-((u - .035) / .035) ** 2)); x = (tone * (1 + slow) * e + breath * np.clip(u / .02, 0, 1) * np.maximum(e, .5 * np.exp(-u / .07))) * level
            pan = (-1) ** i * rng.uniform(.08, .95); mix[:, 0] += x * np.cos((pan + 1) * np.pi / 4); mix[:, 1] += x * np.sin((pan + 1) * np.pi / 4)
    return mix


def haa(*_):
    """What he is sung in with, as the blade goes by: "haaa", high, on one chord and not moving from it, for three quarters of a second; and the room."""
    rng = np.random.default_rng(1236); mix = singers(((69, 7, .040), (72, 7, .042), (76, 8, .046), (81, 9, .050), (84, 8, .036), (88, 5, .014)), .62, rng, .028, .15); low = singers(((57, 6, .05), (64, 6, .04)), .62, rng, .035, .15, .5)
    return finished(theatre(mix + low, .52, 2.4), .82, low=2, high=3)


STEADY_BARS = 19  # (from when his hands are his own to the end of him)


def steady(a, b):
    """The first call of the hymn and nothing else: one time it was sung, on one note without a waver, over and over; more of
    the same singers round it, on the same note and the one an octave down; and the strings that go with them."""
    rng = np.random.default_rng(1237); a, b = shaped(a, 300, 9500, 6), shaped(b, 300, 9500, 6); every = [Phrase(b, *g) for g in SUNG64]; w = every[6]; note, (bass, chord) = TUNE[0], NOTES['Am']; mix = np.zeros((int((CALL + 1) * SR), 2))
    def lay(s, t, pan, level):
        i = max(0, int(t * SR)); j = min(len(mix), i + len(s)); mix[i:j, 0] += s[:j - i] * level * np.cos((pan + 1) * np.pi / 4); mix[i:j, 1] += s[:j - i] * level * np.sin((pan + 1) * np.pi / 4)
    lead = w.far(note - w.middle, 1.04, w, 0, rng, note)
    for k in range(4):
        t = k * BAR + .02; lay(lead, t, 0, .175)
        for pan, x in ((-.5, every[1]), (.5, every[7]), (-.22, every[9])): lay(x.far(note - x.middle, 1.03, w, 0, rng, note + pan * .10), t + .004, pan, .048)
        for by, many, level in ((0, 14, .021), (-12, 18, .052), (4, 6, .008)):
            for i in range(many): x = every[rng.integers(len(every))]; to = note + by + rng.normal(0, .05); s = x.far(to - x.middle, 1.02 + rng.normal(0, .03), w, 0, rng, to); lay(s if by >= 0 else shaped(s, 140, 2600), t + abs(rng.normal(0, .007)), (-1) ** i * rng.uniform(.35, .95), level)
        lay(recorder(note, w, .44, rng), t + .002, .2, .042)
        for i in range(4):
            for pan in (-.8, .8): lay(string(bass + 12, .085, rng, 6, 1.3), t + i * .11, pan * .5, .085); lay(string(chord[(0, 2, 0, 2)[i]], .085, rng, 6, 1.3), t + i * .11, pan, .040)
        lay(string(bass, .40, rng, 6, .8, 900), t, 0, .19); lay(string(bass + 24, .40, rng, 5, .5, 1200), t, -.4, .030)
        if k % 2 == 0: lay(boom(rng), t, 0, .34 if k else .48)
    n = int(CALL * SR); call = mix[:n] * np.clip((n - np.arange(n)) / (.004 * SR), 0, 1)[:, None]
    return finished(theatre(np.tile(call, (5, 1))[:int(STEADY_BARS * BAR * SR)], .44), low=8, high=11)


# (bars, the note, the chord under it: twelve on the first note, eight higher, eight higher again (3rd ostinato doubled),
# four-bar F -> Dm -> G rising bridge variation before the two long high notes)
COUNTS = (
    [(72, 'Am')] * 12
    + ([(74, 'Dm')] * 2 + [(74, 'G')] * 2) * 2
    + ([(76, 'C')] * 2 + [(76, 'Am')] * 2) * 2
    + [(76, 'F')] * 2 + [(74, 'Dm')] + [(78, 'G')]
)
LONG = [(79, 'G', 1.4), (84, 'C', 2.6)]  # (the note, the chord, how many bars of it; rendered track carries a longer C-major cathedral tail)


def counts(a, b):
    """What is in the game: `steady`, the same to the ear for its first twelve bars; and then it goes up, and up again, and into a long note and a long high one, to the end of him."""
    rng = np.random.default_rng(1237); b = shaped(b, 300, 9500, 6); every = [Phrase(b, *g) for g in SUNG64]; w = every[6]; bars = len(COUNTS); n = int(((bars + sum(d for *_, d in LONG)) * BAR + .4) * SR); mix, long_ = np.zeros((n, 2)), np.zeros((n, 2))
    def lay(s, t, pan, level, into=mix):
        i = max(0, int(t * SR)); j = min(n, i + len(s)); s = s[:j - i]
        if s.ndim == 2: into[i:j] += s * level
        else: into[i:j, 0] += s * level * np.cos((pan + 1) * np.pi / 4); into[i:j, 1] += s * level * np.sin((pan + 1) * np.pi / 4)
    for k, (note, name) in enumerate(COUNTS):
        bass, chord = NOTES[name]; t = k * BAR + .02; up = 0 if note == 72 else 1 if note == 74 else 2; lay(w.far(note - w.middle, 1.04, w, 0, rng, note), t, 0, .175)
        for pan, x in ((-.5, every[1]), (.5, every[7]), (-.22, every[9])): lay(x.far(note - x.middle, 1.03, w, 0, rng, note + pan * .10), t + .004, pan, .048)
        for by, many, level in ((0, 14, .021 + .003 * up), (-12, 18, .052), (4 if name == 'Am' and note == 72 else 3 if note == 76 else 0, 6, .008 + .004 * up)):
            for i in range(many): x = every[rng.integers(len(every))]; to = note + by + rng.normal(0, .05); s = x.far(to - x.middle, 1.02 + rng.normal(0, .03), w, 0, rng, to); lay(s if by >= 0 else shaped(s, 140, 2600), t + abs(rng.normal(0, .007)), (-1) ** i * rng.uniform(.35, .95), level)
        lay(recorder(note, w, .44, rng), t + .002, .2, .042)
        for i in range(4):
            for pan in (-.8, .8): lay(string(bass + 12, .085, rng, 6, 1.3), t + i * .11, pan * .5, .085); lay(string(chord[(0, 2, 0, 2)[i]], .085, rng, 6, 1.3), t + i * .11, pan, .040)
            if up: lay(string(chord[(1, 3, 1, 3)[i]] + (12 if up > 1 else 0), .085, rng, 6, 1.3), t + i * .11, -.3, .020 * up)
        lay(string(bass, .40, rng, 6, .8, 900), t, 0, .19); lay(string(bass + 24, .40, rng, 5, .5, 1200), t, -.4, .030)
        if k % 2 == 0 or up: lay(boom(rng), t, 0, .48 if k % 4 == 0 else .34)
        if up:  # (somebody holding a chord under it from here, so that the long notes come out of something)
            for q, pan in zip(chord, (-.6, .6, -.3, .3)): lay(horn(q, BAR * .94, rng), t, pan, .014 + .006 * up)
    t = bars * BAR + .02
    for k, (note, name, lasts) in enumerate(LONG):
        bass, chord = NOTES[name]; d = lasts * BAR - (.03 if k == 0 else .10); last = k == len(LONG) - 1
        lay(singers([(note, 18, .105), (note - 12, 14, .070), *[(q, 7, .030) for q in chord], *([(note + 4, 6, .012), (note - 5, 8, .030)] if last else [])], d, rng, .035, .10 if not last else .35, .9), t, 0, 1.0, long_)
        for pan, x in ((0, w), (-.45, every[1]), (.45, every[7])): lay(shaped(x.far(note - 12 - x.middle, 1.0, w, max(0, d - .44), rng, note - 12), 200, 5000), t, pan, .10, long_)
        for by, pan, level in ((0, -.5, .150), (0, .5, .130), (-12, -.2, .080), (-12, .3, .070)): lay(string(note + by, d, rng, 9, .7, 3400), t, pan, level, long_)
        for q, pan in ((note, -.1), (note - 12, 0), (chord[1], -.4), (chord[2], .4)): lay(horn(q, d, rng), t, pan, .050, long_)
        lay(string(bass, d, rng, 7, .8, 900), t, 0, .10, long_); lay(string(bass + 12, d, rng, 7, .8, 1200), t, .1, .06, long_); lay(boom(rng), t, 0, .75 if last else .6, long_)
        t += lasts * BAR
    lay(swell(LONG[0][2] * BAR, rng), bars * BAR, 0, .045, long_)
    loud = lambda x: np.sqrt(np.convolve((x ** 2).mean(1), np.ones(4410) / 4410, 'same')); i = int(bars * BAR * SR); long_ *= .80 * np.quantile(loud(mix[:i]), .85) / np.quantile(loud(long_[i + 8000:]), .6)
    return finished(theatre(mix + long_, .44), low=8, high=11)


def bell(*_):
    """What is rung as the blade goes by: one stroke of a bell far bigger than any there is here, the A the hymn stands on; a minor
    third in it, as a real one has; and the ground given way under the stroke."""
    rng = np.random.default_rng(1240); n = int(6.2 * SR); u = np.arange(n) / SR; out = np.zeros((n, 2)); prime = 110.0
    # how many times the prime, how loud, how long until it is a thousandth: (the hum under it; prime; tierce; quint; nominal; and what goes first)
    for ratio, level, long in ((.5, .80, 11), (1, .85, 7.5), (1.2, .66, 6.5), (1.5, .36, 4.5), (2, 1.25, 5.0), (2.52, .45, 2.8), (3.0, .85, 3.2), (4.02, .72, 2.4), (5.34, .50, 1.6), (6.72, .36, 1.2), (8.3, .24, .8), (11.0, .15, .5), (14.2, .10, .35)):
        for side in (-1, 1):  # (never quite round, so each note of it is two, and it beats)
            f = prime * ratio * (1 + side * .0011 / ratio ** .5); x = np.sin(2 * np.pi * f * u + rng.uniform(0, 6)) * 10 ** (-3 * u / long) * np.clip(u / (.004 if ratio > 1 else .018), 0, 1) * level
            out[:, 0] += x * (.62 - .25 * side); out[:, 1] += x * (.62 + .25 * side)
    clap = shaped(rng.normal(0, 1, n), 700, 5200) * np.exp(-u / .012) * .75 + shaped(rng.normal(0, 1, n), 160, 900) * np.exp(-u / .06) * .9
    fall = np.sin(2 * np.pi * np.cumsum(34 + 74 * np.exp(-u / .10)) / SR) * np.exp(-u / .42) * 1.7 * np.clip(u / .003, 0, 1); ground = shaped(rng.normal(0, 1, n), 45, 210) * np.exp(-u / .5) * np.clip(u / .02, 0, 1) * 1.1
    out += (clap + fall + ground)[:, None]; out *= np.clip((u[-1] - u) / 2.2, 0, 1)[:, None] ** 1.5
    return finished(theatre(out, .34, .2), .9, low=0, high=5)


def grand(*_):
    """The same call as an orchestra has it, and nobody singing "ho": the note, up, the note, up, evenly, one two three four; and
    a choir on "ah" behind it, which leans into the head of every bar."""
    rng = np.random.default_rng(1238); step = BAR / 4; mix = np.zeros((int((CALL + 1.2) * SR), 2)); bass, chord = NOTES['Am']; low, up = 72, 76
    def lay(s, t, pan, level):
        i = max(0, int(t * SR)); j = min(len(mix), i + len(s)); mix[i:j, 0] += s[:j - i] * level * np.cos((pan + 1) * np.pi / 4); mix[i:j, 1] += s[:j - i] * level * np.sin((pan + 1) * np.pi / 4)
    for k in range(4):
        t = k * BAR + .02
        for i in range(4):
            m, hard = (low, up)[i % 2], (1.0, .72, .86, .72)[i]
            for by, pan, level in ((0, -.55, .060), (0, .25, .045), (-12, .55, .060), (12, -.15, .012)): lay(string(m + by, step * .80, rng, 9, 1.5 * hard, 3400), t + i * step, pan, level * hard)
            lay(horn(m - 12, step * .72, rng), t + i * step, .35, .030 * hard); lay(string(bass + 12, step * .7, rng, 6, 1.6, 1500), t + i * step, 0, .085 * hard)
        for q, pan in ((45, -.3), (52, .3), (57, -.45), (60, .45)): lay(horn(q, BAR * .84, rng), t, pan, .030)
        lay(string(bass, BAR * .86, rng, 8, .9, 900), t, 0, .13); lay(boom(rng), t, 0, .34 if k % 4 == 0 else .20); lay(drum(rng, 74, 1), t + 2 * step, .15, .10); lay(drum(rng, 88, 1), t + 3 * step, -.15, .05)
        ah = singers(((60, 6, .022), (64, 6, .020), (69, 7, .024), (72, 7, .022), (76, 6, .016)), BAR * .80, rng, .07, BAR * .24, .8); i = int(t * SR); mix[i:i + len(ah)] += ah * 1.15
    n = int(CALL * SR); call = mix[:n].copy(); call[:len(mix) - n] += mix[n:] * .9  # (what is left ringing at the end of it goes on into the next)
    return finished(theatre(np.tile(call, (5, 1))[:int(STEADY_BARS * BAR * SR)], .40), low=4, high=5)


if __name__ == '__main__':
    takes = read(sys.argv[2]), read(sys.argv[3]); made = {'game': game, 'hall': hall, 'rise': rise, 'steady': steady, 'grand': grand, 'haa': haa, 'counts': counts, 'bell': bell}.get(sys.argv[1]); out = made(*takes) if made else hymn(sys.argv[1], *takes); w = wave.open(sys.argv[4], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(out, -1, 1) * 32767).astype(np.int16).tobytes()); print(sys.argv[1], 'seconds', round(len(out) / SR, 2))
