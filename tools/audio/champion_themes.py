#!/usr/bin/env python3
"""Themes for the champion of Stabborn to choose between (none of them is in the game: that is champion_hymn.py's `steady`).

What the user likes is their own voice: four quick "ho"s in 0.44 s, a breath, and again, on one note. So the voice is kept
as it is wherever it is used here, and what changes is what goes on round it. All are as long as he is the champion (19 bars
of 0.66 s, six quick notes to a bar), begin when his hands are his own, and come home on a chord at the end of him.

    notes     the orchestra has the call and nobody sings "ho": note, up, note, up, at the speed it was sung, and the breath
    returns   the voices going all the way through, and a slow broad tune for horns and choir over them
    ghost     the voices on the one note, never moving; the chords under them do, each a strange one that has that note in it
    oath      low voices, a company of knights, sing a line; the user's own voice answers them, over and over, closer each time
    gallop    no "ho": strings at the gallop, horns and strings over them, drums
    crown     the three of those together: the knights' line and the user's answer, the strange chords, and then the gallop with a
              tune that stops for the voices to answer it

    python3 tools/audio/champion_themes.py <which> <take65.wav> <take64.wav> <out.wav>
"""
import sys, wave
import numpy as np
from champion_hymn import SR, BAR, SUNG64, hz, read, shaped, Phrase, string, horn, swell, boom, singers, recorder, theatre, finished

BARS, Q = 19, BAR / 6
CHORD = {'Am': (45, (57, 60, 64, 69)), 'F': (41, (57, 60, 65, 69)), 'C': (36, (55, 60, 64, 67)), 'G': (43, (55, 59, 62, 67)), 'Dm': (38, (57, 62, 65, 69)), 'Fm': (41, (56, 60, 65, 68)), 'Ab': (44, (56, 60, 63, 68)), 'Cm': (36, (55, 60, 63, 67)), 'E': (40, (56, 59, 64, 68)), 'Csus': (43, (55, 60, 62, 67))}


def drum(rng, deep, _=1):
    """A field drum hit with a soft stick: a thud and its skin, and no note of its own (a small one that rings is a banjo)."""
    n = int(.35 * SR); u = np.arange(n) / SR; f = deep * (1 + .9 * np.exp(-u / .018)); low = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-u / .07); skin = shaped(rng.normal(0, 1, n), 160, 1100) * np.exp(-u / .035)
    return (low + 1.1 * skin + .25 * shaped(rng.normal(0, 1, n), 1100, 4200) * np.exp(-u / .009)) * np.clip(u / .003, 0, 1)


class Score:
    """Players in groups, each group brought to a loudness of its own once they are all in."""
    def __init__(self, seed): self.rng = np.random.default_rng(seed); self.n = int((BARS * BAR + 2.2) * SR); self.groups = {}
    def lay(self, group, s, bar, pan=0.0, level=1.0):
        mix = self.groups.setdefault(group, np.zeros((self.n, 2))); i = max(0, int((bar * BAR + .02) * SR)); j = min(self.n, i + len(s)); s = s[:j - i]
        if s.ndim == 2: mix[i:j] += s * level
        else: mix[i:j, 0] += s * level * np.cos((pan + 1) * np.pi / 4); mix[i:j, 1] += s * level * np.sin((pan + 1) * np.pi / 4)
    def ends(self, levels, wet=.42, low=4, high=6):
        """levels: decibels for each group, against the loudest tenth of a second or so of it being nothing."""
        out = np.zeros((self.n, 2))
        for g, x in self.groups.items():
            e = np.sqrt(np.convolve((x ** 2).mean(1), np.ones(6000) / 6000, 'same')); out += x * 10 ** (levels[g] / 20) / np.quantile(e, .93)
        e = np.sqrt(np.convolve((out ** 2).mean(1), np.hanning(9000) / np.hanning(9000).sum(), 'same')) + 1e-4; out *= (np.minimum(1, (np.quantile(e, .55) / e) ** .25))[:, None]
        return finished(theatre(out, wet, 1.6), low=low, high=high)


def brass(m, d, rng, hard=1.0, players=3):
    """Trumpets and trombones: they speak at once, and are brighter the louder they are blown, which is what brass is."""
    n = int((d + .10) * SR); u = np.arange(n) / SR; out = np.zeros(n); f0 = hz(m); e = np.clip(u / .022, 0, 1) ** .7 * (.80 + .20 * np.exp(-u / .07) + .12 * np.clip(u / max(d, .3), 0, 1)) * np.clip((d + .09 - u) / .09, 0, 1)
    for _ in range(players):
        ph = 2 * np.pi * np.cumsum(hz(m + rng.normal(0, .045) - .30 * np.exp(-u / .016) + .07 * np.sin(2 * np.pi * rng.uniform(4.8, 5.6) * u) * np.clip((u - .25) / .3, 0, 1))) / SR + rng.uniform(0, 6)
        # (each overtone comes in a little after the one under it)
        out += sum(np.sin(ph * h + .4 * h) / h ** .55 / (1 + (f0 * h / (1150 + 900 * hard)) ** 2.2) * e ** (1 + .22 * h) for h in range(1, min(22, int(10000 / f0))))
    return out / players


def bow(m, d, rng, players=7, soft=2200):
    """Strings in short strokes, leaned on: up to it in a fortieth of a second, and full until it is let go (`string` jumps in and
    dies away, which at this speed is a harpsichord)."""
    n = int((d + .07) * SR); u = np.arange(n) / SR; out = np.zeros(n); f0 = hz(m)
    for _ in range(players):
        ph = 2 * np.pi * np.cumsum(hz(m + rng.normal(0, .06) + .05 * np.sin(2 * np.pi * rng.uniform(5, 6) * u + rng.uniform(0, 6)))) / SR + rng.uniform(0, 6); late = int(rng.uniform(0, .008) * SR)
        s = sum(np.sin(ph * h + rng.uniform(0, 6)) / h * (1 + .8 * np.exp(-((f0 * h - 450) / 170) ** 2) + .5 * np.exp(-((f0 * h - 1100) / 350) ** 2)) / (1 + (f0 * h / soft) ** 2) for h in range(1, min(26, int(9000 / f0)))); out[late:] += s[:n - late]
    return (out / np.sqrt(players) + shaped(rng.normal(0, 1, n), 900, 3800) * .16) * np.clip(u / .025, 0, 1) ** .8 * np.clip((d + .06 - u) / .06, 0, 1)


def horns(m, d, rng, many=6):
    """A row of horns, no two of them speaking together: some sooner, some later, each opening in its own time."""
    n = int((d + .20) * SR); u = np.arange(n) / SR; out = np.zeros((n, 2)); f0 = hz(m)
    for i in range(many):
        late = rng.uniform(.0, .032); v = np.maximum(0, u - late); open_ = (430 + rng.uniform(450, 900) * np.clip(v / rng.uniform(.07, .13), 0, 1)) * (1 - .25 * np.clip(v / 1.2, 0, 1)); ph = 2 * np.pi * np.cumsum(hz(m + rng.normal(0, .06) + .03 * np.sin(2 * np.pi * rng.uniform(4, 5) * u + rng.uniform(0, 6)))) / SR + rng.uniform(0, 6)
        x = sum(np.sin(ph * h + rng.uniform(0, 6)) / h ** .8 / (1 + (f0 * h / open_) ** 3) for h in range(1, 16)) + shaped(rng.normal(0, 1, n), 500, 2200) * .12 * np.exp(-v / .03)
        x *= np.clip(v / rng.uniform(.030, .050), 0, 1) ** .8 * np.clip((d + rng.uniform(.10, .18) - u) / .14, 0, 1); pan = (-1) ** i * rng.uniform(.1, .7); out[:, 0] += x * np.cos((pan + 1) * np.pi / 4); out[:, 1] += x * np.sin((pan + 1) * np.pi / 4)
    return out / np.sqrt(many) * 1.2


def voices(b, rng, notes=(72,), company=1.0, lead_=1.0):
    """The user's own call, as it is in the game: one bar of it on each note asked for. Three of each, no two alike."""
    b = shaped(b, 300, 9500, 6); every = [Phrase(b, *g) for g in SUNG64]; w = every[6]; made = {}
    for note in notes:
        lead = w.far(note - w.middle, 1.04, w, 0, rng, note); made[note] = []
        for _ in range(3):
            mix = np.zeros((int((BAR + .1) * SR), 2))
            def lay(s, t, pan, level):
                i = int(t * SR); j = min(len(mix), i + len(s)); mix[i:j, 0] += s[:j - i] * level * np.cos((pan + 1) * np.pi / 4); mix[i:j, 1] += s[:j - i] * level * np.sin((pan + 1) * np.pi / 4)
            lay(lead, 0, 0, .175 * lead_)
            for pan, x in ((-.5, every[1]), (.5, every[7]), (-.22, every[9])): lay(x.far(note - x.middle, 1.03, w, 0, rng, note + pan * .10), .004, pan, .048)
            for by, many, level in ((0, 12, .021 * company), (-12, 14, .052 * company)) + (((7, 7, .020), (-5, 10, .034)) if company > 1.3 else ()):
                for i in range(many): x = every[rng.integers(len(every))]; to = note + by + rng.normal(0, .05); s = x.far(to - x.middle, 1.02 + rng.normal(0, .03), w, 0, rng, to); lay(s if by >= 0 else shaped(s, 140, 2600), abs(rng.normal(0, .007)), (-1) ** i * rng.uniform(.35, .95), level)
            lay(recorder(note, w, .44, rng), .002, .2, .042); made[note].append(mix)
    return made


def low_strings(s, bar, name, hits=(0, 1, 2, 3), level=1.0):
    bass, chord = CHORD[name]
    for i in hits:
        s.lay('low', string(bass, Q * .80, s.rng, 6, 1.3, 1500), bar + i / 6, -.1, .9 * level); s.lay('low', string(bass + 12, Q * .80, s.rng, 5, 1.2, 1800), bar + i / 6, .25, .5 * level)


def bed(s, bar, bars, name, group='choir', up=0, level=1.0, to=.22):
    """A choir on "ah", on a chord, held right through and going over into the next, so that nothing swells and dies with the bar."""
    chord = CHORD[name][1]; s.lay(group, singers([(m + up, 6, .024 * (1 if k < 3 else .8)) for k, m in enumerate(chord)], bars * BAR, s.rng, to, .30, .8), bar, 0, level)


def home(s, bar, name, top, bars=3, rush=1.30):
    """The last chord: everyone, held to the end of him."""
    bass, chord = CHORD[name]; d = bars * BAR - .25
    s.lay('drums', swell(rush, s.rng), bar - rush / BAR, 0, .35); s.lay('drums', shaped(s.rng.normal(0, 1, int(1.6 * SR)), 2400, 11000) * np.exp(-np.arange(int(1.6 * SR)) / SR / .40), bar, .2, .32); s.lay('drums', boom(s.rng), bar, 0, 1.3)
    for m, pan in zip((bass, bass + 12, *chord), (0, .1, -.5, .5, -.3, .3)): s.lay('low', string(m, d, s.rng, 6, 1, 1800 if m > 50 else 1000), bar, pan, .45)
    for m, pan in ((chord[1], -.4), (chord[2], .4), (chord[3], 0)): s.lay('tune', horn(m, d, s.rng), bar, pan, .5)
    for m, pan in ((top, 0), (top - 12, .2)): s.lay('tune', brass(m, d, s.rng, .9), bar, pan, .55)
    s.lay('choir', singers([(m, 7, .030) for m in (*chord, chord[1] + 12, chord[2] + 12, top)], d, s.rng, .06, .40, 1), bar)


def slow_tune(s, notes, choir=.6, first=0, broad=False):
    """notes: (midi, bars). Horns with trombones under them, joined up; the choir on it too from bar `first`."""
    bar = 0.0
    for m, lasts in notes:
        if m and broad:  # (horns and strings together, an octave apart, and hardly any trumpet: high up on its own it is a reed organ)
            d = lasts * BAR - .03; high = np.clip((m - 72) / 9, 0, 1)
            s.lay('tune', horns(m - 12, d, s.rng, 7), bar, 0, 1.0); s.lay('tune', horns(m, d, s.rng, 5), bar, 0, .7); s.lay('tune', brass(m - 12, d, s.rng, .7), bar, .15, .35)
            for by, pan, level in ((0, -.45, .50), (-12, .35, .55)): s.lay('tune', bow(m + by, d, s.rng, 10, 2600 - 700 * high), bar, pan, level)
            if bar >= first: s.lay('choir', singers([(m - 12, 8, .036), (m, 8, .030)], d, s.rng, .06, .20, .8), bar, 0, choir); s.lay('tune', brass(m, d, s.rng, .5), bar, 0, .30 * (1 - .6 * high))
        elif m:
            d = lasts * BAR - .03
            for pan in (-.35, .35): s.lay('tune', horn(m, d, s.rng), bar, pan, .75)
            s.lay('tune', brass(m - 12, d, s.rng, .5), bar, .1, .55); s.lay('tune', string(m, d, s.rng, 7, .6, 2600), bar, -.5, .22)
            if bar >= first: s.lay('choir', singers([(m, 9, .030), (m + 12, 6, .014)], d, s.rng, .08, .20, 1), bar, 0, choir); s.lay('tune', brass(m, d, s.rng, .9), bar, 0, .5)
        bar += lasts


def notes(a, b):
    s = Score(1301); plan = ['Am'] * 4 + ['Am', 'Am', 'F', 'F'] + ['C', 'C', 'Dm', 'Dm'] + ['Am', 'F', 'Dm', 'G']; low, up = 72, 76
    for bar, name in enumerate(plan):
        for i in range(4):
            m, hard, d = (low, up)[i % 2], (1.0, .82, .90, 1.0)[i], Q * (.92 if i < 3 else 1.75)
            if name == 'G': m = (74, 79)[i % 2]  # (once, before the end: the whole of it goes up)
            if name == 'Dm': m = (72, 77)[i % 2]
            if name in ('F',): m = (72, 77)[i % 2]
            s.lay('tune', brass(m, d, s.rng, .7 * hard), bar + i / 6, .1, .62 * hard); s.lay('tune', brass(m - 12, d, s.rng, .8 * hard), bar + i / 6, .4, .80 * hard); s.lay('tune', horns(m - 12, d, s.rng, 4), bar + i / 6, 0, .45 * hard)
            s.lay('tune', bow(m, d, s.rng, 8, 2400), bar + i / 6, -.5, .40 * hard); s.lay('tune', bow(m - 12, d, s.rng, 8), bar + i / 6, -.3, .60 * hard); s.lay('low', bow(m - 24, d, s.rng, 8, 1500), bar + i / 6, .3, .7 * hard); s.lay('low', bow(CHORD[name][0], d, s.rng, 6, 1100), bar + i / 6, 0, 1.0 * hard)
        s.lay('low', bow(CHORD[name][0] - (12 if CHORD[name][0] > 40 else 0), BAR * .92, s.rng, 7, 900), bar, 0, .6)
        s.lay('drums', boom(s.rng), bar, 0, 1.0 if bar % 4 == 0 else .55)
        if bar >= 4:
            for i, deep, v in ((3, 74, .40), (4, 88, .22), (5, 82, .34)): s.lay('drums', drum(s.rng, deep, 1), bar + i / 6, (-.3, .3)[i % 2], v)
    k = 0
    while k < 16: many = next((j for j in range(k, 16) if plan[j] != plan[k]), 16) - k; bed(s, k, many, plan[k], level=.7 + .03 * k); k += many
    home(s, 16, 'C', 84); return s.ends({'tune': 0, 'low': -6, 'choir': -9, 'drums': -6}, .34, 3, 8)


def returns(a, b):
    s = Score(1302); sung, all_ = voices(b, s.rng, (72, 74)), voices(b, s.rng, (72, 74), 2.6, .62); plan = ['Am', 'Am', 'F', 'F', 'C', 'C', 'Dm', 'Dm', 'Am', 'Am', 'F', 'F', 'Dm', 'Dm', 'G', 'G']
    for bar in range(18):
        s.lay('voice', (all_ if bar % 4 > 1 or bar >= 16 else sung)[74 if 14 <= bar < 16 else 72][bar % 3], bar)  # (the one voice twice, then the whole company twice)
        if bar < 16: low_strings(s, bar, plan[bar])
        if bar < 16: s.lay('drums', boom(s.rng), bar, 0, .9 if bar % 2 == 0 else .45)
        if 8 <= bar < 16:
            for i, deep, v in ((3, 74, .42), (5, 84, .30)): s.lay('drums', drum(s.rng, deep, 1), bar + i / 6, (-.3, .3)[i % 2], v)
    for bar in range(0, 16, 2): bed(s, bar, 2, plan[bar], level=.35 if bar < 8 else .5)
    slow_tune(s, [(69, 1.5), (71, .5), (72, 1), (69, 1), (67, 1.5), (72, .5), (74, 2), (76, 1.5), (74, .5), (72, 1), (77, 1), (76, .5), (77, .5), (74, 1), (74, 1), (79, 1)], .7, 8); home(s, 16, 'C', 79)
    return s.ends({'voice': 0, 'tune': -2.5, 'low': -7, 'choir': -8, 'drums': -6}, .44, 5, 8)


def ghost(a, b):
    s = Score(1303); sung = voices(b, s.rng, (72,)); plan = ['Am'] * 3 + ['Fm'] * 3 + ['Ab'] * 3 + ['F'] * 2 + ['Am'] * 2 + ['Fm'] * 2 + ['Ab'] * 1
    for bar in range(18):
        s.lay('voice', sung[72][bar % 3], bar)
        if bar < 16: low_strings(s, bar, plan[bar], (0, 1, 2, 3, 4, 5) if bar >= 9 else (0, 1, 2, 3) if bar >= 3 else (0,), 1 if bar >= 3 else 1.3)
        if 9 <= bar < 16:
            for i, deep, v in ((3, 72, .5), (5, 82, .35)): s.lay('drums', drum(s.rng, deep), bar + i / 6, (-.3, .3)[i % 2], v)
    k = 0
    while k < 16:
        many = next((j for j in range(k, 16) if plan[j] != plan[k]), 16) - k; bass, chord = CHORD[plan[k]]; bed(s, k, many, plan[k], up=0, to=.12); bed(s, k, many, plan[k], up=12, level=.45, to=.30)
        for m, pan in ((bass, 0), (chord[0], -.4), (chord[2], .4)): s.lay('tune', horn(m, many * BAR, s.rng), k, pan, .6)
        s.lay('low', string(bass, many * BAR, s.rng, 7, .5, 900), k, 0, .8); s.lay('drums', boom(s.rng), k, 0, 1.1)
        if k in (3, 9): s.lay('drums', swell(.60, s.rng), k + many - .60 / BAR, 0, .11)
        if k >= 9:  # (a high line comes down through the last of it)
            for i in range(many): s.lay('tune', brass(chord[(3, 2)[i % 2]] + (0 if i % 2 == 0 else 0), BAR * .95, s.rng, .8), k + i, .2, .6)
        k += many
    home(s, 16, 'C', 76); return s.ends({'voice': 0, 'tune': -6, 'low': -8, 'choir': -3.5, 'drums': -7}, .52, 5, 8)


def company(s):
    """The knights: low voices in octaves and fifths, and a row of horns on the same line. line: (midi, at which sixth of the bar, how many)."""
    def men(bar, line, level=1.0):
        for m, at, q in line:
            d = q * Q - .035; s.lay('men', singers([(m - 12, 9, .050), (m - 5, 8, .034), (m, 9, .042)], d, s.rng, .035, .10, .7), bar + at / 6, 0, level)
            s.lay('low', bow(m - 24, d, s.rng, 7, 900), bar + at / 6, 0, .7); s.lay('tune', horns(m - 12, d, s.rng), bar + at / 6, 0, .8); s.lay('tune', horns(m, d, s.rng, 5), bar + at / 6, 0, .7); s.lay('tune', horns(m - 5, d, s.rng, 4), bar + at / 6, 0, .45)
    s.men = men


def oath(a, b):
    s = Score(1304); sung = voices(b, s.rng, (72, 74, 76))
    company(s)
    def men(bar, line, level=1.0): s.men(bar, line, level)
    lines = [[(57, 0, 3), (55, 3, 1), (57, 4, 2)], [(57, 0, 3), (60, 3, 1), (59, 4, 2)], [(60, 0, 3), (62, 3, 1), (60, 4, 2)], [(62, 0, 3), (60, 3, 1), (64, 4, 2)]]
    for k in range(4):  # a line, and the answer
        men(k * 2, lines[k]); s.lay('voice', sung[72][k % 3], k * 2 + 1)
        s.lay('drums', boom(s.rng), k * 2, 0, 1.2); s.lay('drums', drum(s.rng, 70, 1), k * 2 + 4 / 6, 0, .5); s.lay('low', string((45, 40, 41, 43)[k] - 0, BAR * .9, s.rng, 7, .8, 900), k * 2 + 1, 0, .8)
        for i, deep in ((0, 88), (3, 74)): s.lay('drums', drum(s.rng, deep, 1), k * 2 + 1 + i / 6, .2, .35)
    # and then both at once
    over = [(57, 'Am'), (57, 'Am'), (60, 'F'), (60, 'F'), (62, 'Dm'), (62, 'Dm'), (62, 'G'), (62, 'G')]
    for k, (m, name) in enumerate(over):
        bar = 8 + k; men(bar, [(m, 0, 3), (m - 2 if k % 2 == 0 else m + 2, 3, 1), (m, 4, 2)]); s.lay('voice', sung[74 if name == 'G' else 72][k % 3], bar)
        s.lay('drums', boom(s.rng), bar, 0, 1.0); s.lay('drums', drum(s.rng, 72, 1), bar + 3 / 6, -.2, .5); s.lay('drums', drum(s.rng, 84, 1), bar + 5 / 6, .2, .35)
        if k % 2 == 0: bed(s, bar, 2, name, level=.8)
    s.lay('voice', sung[76][0], 16); s.lay('voice', sung[76][1], 17); home(s, 16, 'C', 79)
    return s.ends({'voice': 0, 'men': -2, 'tune': -8, 'low': -7, 'choir': -7, 'drums': -5}, .42, 4, 8)


def gallop(a, b):
    s = Score(1305); plan = ['Am', 'Am', 'F', 'G', 'Am', 'Am', 'F', 'E', 'Am', 'C', 'G', 'Dm', 'F', 'C', 'Dm', 'E']
    tune = [(0, 4), (69, 1), (72, .5), (71, .5), (69, 1.5), (68, .5), (76, 1), (79, 1), (74, 1), (77, 1), (81, 1), (79, 1), (77, .5), (74, .5), (76, .5), (80, .5)]
    for bar, name in enumerate(plan):
        bass, chord = CHORD[name]; run = (0, 2, 3, 2, 3, 2) if bar % 2 == 0 else (0, 2, 3, 1, 2, 3)
        for i in range(6):
            hard = (1, .55, .7, .85, .55, .75)[i]; m = chord[run[i]]
            s.lay('strings', string(m, Q * .85, s.rng, 7, 1.0, 3000), bar + i / 6, -.55, hard); s.lay('strings', string(m + 12, Q * .85, s.rng, 6, .9, 3600), bar + i / 6, .55, .45 * hard)
        low_strings(s, bar, name, (0, 2, 3, 5)); s.lay('drums', boom(s.rng), bar, 0, 1.0)
        for i, deep, v in ((2, 86, .30), (3, 72, .55), (5, 84, .38)): s.lay('drums', drum(s.rng, deep, 1), bar + i / 6, (-.3, .3)[i % 2], v * (1 if bar >= 4 else .6))
        if bar < 4:  # brass, short, off the beat, before the tune
            for m, pan in zip(chord[:3], (-.4, .4, 0)): s.lay('tune', brass(m, Q * 1.6, s.rng, 1), bar, pan, .6); s.lay('tune', brass(m, Q * .8, s.rng, .9), bar + 4 / 6, pan, .45)
        if bar >= 8: bed(s, bar, 1, name, up=0, level=.8, to=.05)
    slow_tune(s, tune, .8, 8, True); home(s, 16, 'Am', 81); return s.ends({'tune': 0, 'strings': -4, 'low': -7, 'choir': -7, 'drums': -5}, .32, 4, 5)


def crown(a, b):
    s = Score(1306); company(s); sung, all_ = voices(b, s.rng, (72, 74)), voices(b, s.rng, (72, 74, 76), 2.4, .8)
    s.men(0, [(57, 0, 3), (55, 3, 1), (57, 4, 2)]); s.lay('voice', sung[72][0], 1); s.men(2, [(57, 0, 3), (60, 3, 1), (56, 4, 2)]); s.lay('voice', sung[72][1], 3)
    for bar, name in ((0, 'Am'), (2, 'Fm')): bed(s, bar, 2, name, level=.8); bed(s, bar, 2, name, up=12, level=.30, to=.3); s.lay('drums', boom(s.rng), bar, 0, 1.2); s.lay('drums', drum(s.rng, 72, 1), bar + 4 / 6, 0, .5); s.lay('low', bow(CHORD[name][0], 1.95 * BAR, s.rng, 7, 900), bar, 0, .7)
    for i, v in ((2, .25), (3, .35), (4, .45), (5, .6)): s.lay('drums', drum(s.rng, 80, 1), 3 + i / 6, 0, v)
    plan = ['Am', 'F', 'G', 'C', 'Am', 'F', 'Dm', 'Ab', 'Fm', 'Ab', 'G', 'G']; tune = [(0, 4), (69, .5), (71, .5), (72, .67), (69, .33), (74, .5), (71, .5), (76, .67), (79, .33), (76, .5), (74, .5), (77, .5), (81, .5), (77, .5), (74, .5), (75, .5), (80, .5), (77, .67), (80, .33), (75, .5), (80, .5), (79, .67), (77, .33), (74, .5), (83, .5)]
    for k, name in enumerate(plan):
        bar = 4 + k; bass, chord = CHORD[name]; run = (0, 2, 3, 2, 3, 2) if k % 2 == 0 else (0, 2, 3, 1, 2, 3)
        for i in range(6): hard = (1, .6, .7, .85, .6, .75)[i]; s.lay('strings', bow(chord[run[i]], Q * .85, s.rng, 7, 2600), bar + i / 6, -.55, hard); s.lay('strings', bow(chord[run[i]] - 12, Q * .85, s.rng, 7, 1800), bar + i / 6, .5, .8 * hard)
        low_strings(s, bar, name, (0, 3, 5)); s.lay('low', bow(bass, BAR * .92, s.rng, 7, 900), bar, 0, .8); bed(s, bar, 1, name, level=.55 + .03 * k, to=.05); s.lay('drums', boom(s.rng), bar, 0, 1.0)
        for i, deep, v in ((3, 72, .55), (5, 84, .38)): s.lay('drums', drum(s.rng, deep, 1), bar + i / 6, (-.3, .3)[i % 2], v)
        if k % 2 == 1 or k >= 10: s.lay('voice', (all_ if k >= 7 else sung)[74 if name == 'G' else 72][k % 3], bar, 0, .72)  # (every other bar, and both together at the end; under the tune by now and not in its way)
    slow_tune(s, tune, .7, 8, True); s.lay('voice', all_[72][0], 16)
    u = np.arange(s.n) / SR / BAR; s.groups['tune'] *= np.interp(u, *zip(*[(0, 1), *[q for k in (1, 3, 5, 7, 9) for q in ((4 + k - .08, 1), (4 + k + .05, .78), (4 + k + .70, .78), (4 + k + .85, 1))]]))[:, None]; s.lay('voice', all_[76][1], 17); home(s, 16, 'C', 79, rush=.95)
    return s.ends({'voice': 0, 'men': -2, 'tune': -2.5, 'strings': -9, 'low': -7, 'choir': -7, 'drums': -5}, .40, 4, 7)


if __name__ == '__main__':
    out = {'notes': notes, 'returns': returns, 'ghost': ghost, 'oath': oath, 'gallop': gallop, 'crown': crown}[sys.argv[1]](read(sys.argv[2]), read(sys.argv[3])); w = wave.open(sys.argv[4], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(out, -1, 1) * 32767).astype(np.int16).tobytes()); print(sys.argv[1], 'seconds', round(len(out) / SR, 2))
