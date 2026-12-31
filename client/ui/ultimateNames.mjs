// An ultimate's name, as I take it up: each one done to its own letters.
//   Sunder All That Rusts: cut from rusted rock. The letters drop into place, crack, and come down in pieces.
//   Blister Ballet: carried in on a whirlwind of whatever it is danced in (fire, ice or wind), throwing off bits of it
//     as it turns; then it opens out, bursts, and is gone.
//   All-Natural Disaster: four elements, two letters each. The fire burns up, the ice shatters, the wind carries its
//     own off, and the lightning's jump away.
//   Disasterpiece (All-Natural Disaster, Endhanced): bare stone at the foot of the film, two letters to an element and
//     PIECE for steel. Each takes on its element as he does, half of it or the whole; it cracks as he runs, and he comes
//     through it. It keeps his time, not its own.
//   Paragone (Spells & Chivalry, Endhanced): the champion's sword stood upright, the book that is its guard falling open, and the name
//     written over the two pages of it. It is up in the silence, and gone on the bell.
//   Spells & Chivalry: a banner on its pole. It is thrown open, waves, is cracked like a whip from the pole to its tails
//     as if to be had straight for once, and waves regardless.
// Drawn on one small canvas for a second and a half (the banner, two; the book, nearly three) and then cleared; what each looks like at a given moment is settled by `at(seconds)` alone.

import { CHAMPION } from '../../shared/src/champion.mjs';

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (v) => { const x = clamp(v); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;
/** The same scatter every time for the same seed (so a letter's cracks are its own). */
const scatter = (seed) => { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };

// ------------------------------------------------------------------------------------------------ letters cut from rock
// Outlines, fourteen units tall: [width, contour, contour...] (a second contour is the hole)
const L = {
  A: [10, [2.8, 0, 7.2, 0, 10, 14, 6.6, 14, 6.2, 11.4, 3.8, 11.4, 3.4, 14, 0, 14], [4.2, 8.4, 5.8, 8.4, 5, 3.8]],
  C: [9.6, [1.8, 0, 9.6, 0, 9.6, 3.4, 4.4, 3.4, 3.6, 4.2, 3.6, 9.8, 4.4, 10.6, 9.6, 10.6, 9.6, 14, 1.8, 14, 0, 12.2, 0, 1.8]],
  D: [10, [0, 0, 7.4, 0, 10, 2.6, 10, 11.4, 7.4, 14, 0, 14], [3.6, 3.4, 3.6, 10.6, 5.7, 10.6, 6.5, 9.8, 6.5, 4.2, 5.7, 3.4]],
  E: [9, [0, 0, 9, 0, 9, 3.4, 3.6, 3.4, 3.6, 5.4, 8, 5.4, 8, 8.6, 3.6, 8.6, 3.6, 10.6, 9, 10.6, 9, 14, 0, 14]],
  H: [10, [0, 0, 3.6, 0, 3.6, 5.2, 6.4, 5.2, 6.4, 0, 10, 0, 10, 14, 6.4, 14, 6.4, 8.6, 3.6, 8.6, 3.6, 14, 0, 14]],
  I: [3.8, [0, 0, 3.8, 0, 3.8, 14, 0, 14]],
  L: [8.6, [0, 0, 3.6, 0, 3.6, 10.6, 8.6, 10.6, 8.6, 14, 0, 14]],
  N: [10, [0, 0, 3.4, 0, 6.6, 6.6, 6.6, 0, 10, 0, 10, 14, 6.6, 14, 3.4, 7.4, 3.4, 14, 0, 14]],
  P: [10, [0, 0, 7.6, 0, 10, 2.4, 10, 7, 7.6, 9.4, 3.6, 9.4, 3.6, 14, 0, 14], [3.6, 3.2, 3.6, 6.2, 5.7, 6.2, 6.4, 5.5, 6.4, 3.9, 5.7, 3.2]],
  R: [10, [0, 0, 7.6, 0, 10, 2.4, 10, 6.6, 8.3, 8.4, 10, 14, 6.4, 14, 5, 9.3, 3.6, 9.3, 3.6, 14, 0, 14], [3.6, 3.2, 3.6, 6.2, 5.7, 6.2, 6.4, 5.5, 6.4, 3.9, 5.7, 3.2]],
  S: [10, [1.8, 0, 9.6, 0, 9.6, 3.4, 4.2, 3.4, 3.6, 4, 3.6, 4.8, 4.2, 5.4, 8.2, 5.4, 10, 7.2, 10, 12.2, 8.2, 14, 0.2, 14, 0.2, 10.6, 5.8, 10.6, 6.4, 10, 6.4, 9.2, 5.8, 8.6, 1.8, 8.6, 0, 6.8, 0, 1.8]],
  T: [10, [0, 0, 10, 0, 10, 3.4, 6.8, 3.4, 6.8, 14, 3.2, 14, 3.2, 3.4, 0, 3.4]],
  U: [10, [0, 0, 3.6, 0, 3.6, 10.4, 6.4, 10.4, 6.4, 0, 10, 0, 10, 12.2, 8.2, 14, 1.8, 14, 0, 12.2]],
  '-': [4.6, [0, 5.4, 4.6, 5.4, 4.6, 8.4, 0, 8.4]],
};
const GAP = 1.5, SPACE = 4.6;
const lineWidth = (text) => [...text].reduce((w, c) => w + (c === ' ' ? SPACE : L[c][0] + GAP), -GAP);

/** Lay lines of block letters out in `width` pixels: [{ c, x, y, k (pixels a unit), w, h, line, i }] and how tall it all is. */
export function layBlocks(lines, width) {
  const out = []; let y = 0;
  lines.forEach(({ text, share = 1 }, line) => {
    const k = width * share / lineWidth(text); let x = (width - width * share) / 2;
    for (const c of text) {
      if (c === ' ') { x += SPACE * k; continue; }
      out.push({ c, x, y, k, w: L[c][0] * k, h: 14 * k, line, i: out.length });
      x += (L[c][0] + GAP) * k;
    }
    y += 14 * k + Math.max(3, 2 * k);
  });
  return { letters: out, height: y };
}

function trace(ctx, c, k, wear = 0, seed = 1) {
  const r = scatter(seed);
  ctx.beginPath();
  for (const contour of L[c].slice(1)) {
    for (let i = 0; i < contour.length; i += 2) {
      const x = (contour[i] + (r() - 0.5) * wear) * k, y = (contour[i + 1] + (r() - 0.5) * wear) * k;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath();
  }
}

const ROCK = { top: '#b9ac9b', mid: '#83786b', low: '#544b43', side: '#2b2420', sideLit: '#443a32', edge: '#efe4d2', stain: ['#a64c1e', '#c96a2c', '#7a3414'] };
const FACES = {
  sunder: ROCK,
  earth: { ...ROCK, top: '#f0e4c4', mid: '#c2ab80', low: '#7d6748', stain: ['#6f8a3f', '#4e6b2e', '#8aa352'] },
  fire: { top: '#ffe08a', mid: '#f0702a', low: '#a8330f', side: '#3d1208', sideLit: '#6a2413', edge: '#fff3c4', stain: ['#ffb14a', '#d9481a'] },
  frost: { top: '#f2fbff', mid: '#8fcdee', low: '#3585b3', side: '#12303f', sideLit: '#28536b', edge: '#ffffff', stain: ['#d8f2ff', '#5fb0da'] },
  gale: { top: '#f0fbea', mid: '#a9d3ae', low: '#4d8a64', side: '#17301f', sideLit: '#365c44', edge: '#ffffff', stain: ['#d9f5d6', '#7fb58d'] },
  steel: { top: '#ffffff', mid: '#b4bfcd', low: '#5d6878', side: '#161a20', sideLit: '#39424f', edge: '#ffffff', stain: ['#e4ebf4', '#8693a4'] },
  bare: { ...ROCK, top: '#8d8478', mid: '#696157', low: '#433c35', edge: '#b8ab99', stain: ['#5b5248', '#4a433b'] },
  amber: { top: '#fff9c8', mid: '#ffd23e', low: '#c27a10', side: '#2e1c06', sideLit: '#5a3a10', edge: '#fffde6', stain: ['#ffe98a', '#e79a1c'] },
  lightning: { top: '#fff6b8', mid: '#f1cf55', low: '#7a5cc4', side: '#1f1740', sideLit: '#3b2f63', edge: '#fffde6', stain: ['#ffe25a', '#9c84e0'] },
};

/** One letter hewn, drawn on its own canvas: { canvas, pad } (pad: the pixels of room round it). */
function hew(make, letter, face, dpr) {
  const { c, k, w, h, i } = letter, deep = Math.max(2, 1.25 * k), pad = Math.ceil(deep + 3), look = FACES[face], r = scatter(i * 31 + c.charCodeAt(0));
  const canvas = make(Math.ceil((w + pad * 2) * dpr), Math.ceil((h + pad * 2) * dpr)), ctx = canvas.getContext('2d');
  const seed = i * 7 + 3, wear = face === 'sunder' || face === 'earth' ? 0.55 : 0.16, cut = () => trace(ctx, c, k, wear, seed);
  ctx.scale(dpr, dpr); ctx.translate(pad, pad); ctx.lineJoin = 'round';
  // its thickness, down and to the right, on a dark rim that keeps it readable over anything
  for (let d = deep; d > 0; d -= 0.5) {
    ctx.save(); ctx.translate(d * 0.7, d); cut(); ctx.fillStyle = d > deep * 0.45 ? look.side : look.sideLit; ctx.strokeStyle = '#0d0907'; ctx.lineWidth = 2;
    if (d === deep) ctx.stroke();
    ctx.fill('evenodd'); ctx.restore();
  }
  cut(); ctx.strokeStyle = '#0d0907'; ctx.lineWidth = 2; ctx.stroke();
  const shade = ctx.createLinearGradient(0, 0, w * 0.3, h); shade.addColorStop(0, look.top); shade.addColorStop(0.5, look.mid); shade.addColorStop(1, look.low);
  ctx.fillStyle = shade; ctx.fill('evenodd');
  ctx.save(); cut(); ctx.clip('evenodd');
  // facets where it was struck, the rust (or the grain of whatever it is), grit
  for (let n = 0; n < 5; n += 1) { const x = r() * w, y = r() * h, s = (2 + r() * 4) * k; ctx.fillStyle = r() < 0.5 ? '#ffffff1c' : '#00000024'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s, y - s * r()); ctx.lineTo(x + s * r(), y + s); ctx.fill(); }
  for (let n = 0; n < (face === 'sunder' || face === 'earth' ? 7 : 3); n += 1) {
    const x = r() * w, y = h * (0.25 + 0.8 * r()), s = (0.7 + r() * 1.7) * k; ctx.globalAlpha = face === 'sunder' || face === 'earth' ? 0.55 + 0.35 * r() : 0.4; ctx.fillStyle = look.stain[n % look.stain.length];
    ctx.beginPath(); for (let a = 0; a < 7; a += 1) { const q = s * (0.6 + 0.6 * r()), t = a / 7 * TAU; ctx.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q * 0.8); } ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (let n = 0; n < w * h / 26; n += 1) { ctx.fillStyle = r() < 0.55 ? '#00000040' : '#ffffff33'; const s = 0.5 + r() * 0.12 * k; ctx.fillRect(r() * w, r() * h, s, s); }
  // light along the upper edges, shadow along the lower
  ctx.lineWidth = Math.max(1, 0.42 * k); ctx.strokeStyle = look.edge; ctx.globalAlpha = 0.75; ctx.translate(ctx.lineWidth * 0.45, ctx.lineWidth * 0.5); cut(); ctx.stroke();
  ctx.translate(-ctx.lineWidth * 0.9, -ctx.lineWidth); ctx.globalAlpha = 0.35; ctx.strokeStyle = '#000'; cut(); ctx.stroke();
  ctx.restore();
  return { canvas, pad };
}

/** The pieces a letter breaks into: polygons about one point in it, each with the way it goes. */
export function breakUp(letter, pieces) {
  const { w, h, i } = letter, r = scatter(i * 97 + 11), at = [w * (0.35 + 0.3 * r()), h * (0.35 + 0.3 * r())], far = w + h, turn = r() * TAU;
  const rays = Array.from({ length: pieces }, (_, n) => turn + (n + (r() - 0.5) * 0.5) / pieces * TAU);
  const kink = rays.map((a) => { const b = a + (r() - 0.5) * 0.7, d = Math.min(w, h) * (0.2 + 0.15 * r()); return [at[0] + Math.cos(b) * d, at[1] + Math.sin(b) * d]; });
  return rays.map((a, n) => {
    const m = (n + 1) % pieces, b = rays[m] + (m ? 0 : TAU), mid = (a + b) / 2, out = (t) => [at[0] + Math.cos(t) * far, at[1] + Math.sin(t) * far];
    return { shape: [at, kink[n], out(a), out(mid), out(b), kink[m]], pivot: [at[0] + Math.cos(mid) * w * 0.25, at[1] + Math.sin(mid) * h * 0.25], ray: [at, kink[n], out(a)],
      vx: Math.cos(mid) * (0.6 + r()) * 5, vy: Math.sin(mid) * 4 - r() * 6, spin: (r() - 0.5) * 9, late: r() };
  });
}

const drawHewn = (ctx, { canvas, pad }, dpr) => ctx.drawImage(canvas, -pad, -pad, canvas.width / dpr, canvas.height / dpr);
function piece(ctx, art, one, dpr, letter = null) { ctx.beginPath(); one.shape.forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.save(); ctx.clip(); drawHewn(ctx, art, dpr);
  // (its broken edges stay dark: it was cracked there before it came away)
  if (letter) { trace(ctx, letter.c, letter.k); ctx.clip('evenodd'); ctx.beginPath(); one.shape.forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.strokeStyle = '#120b07'; ctx.lineWidth = 0.6 + 0.2 * letter.k; ctx.stroke(); }
  ctx.restore(); }

// Sunder: down it comes (0 to `set`), it cracks, and at `breaks` it falls. `breaks` is a moment after the brace is over
// (ULTIMATES.sunder.startupSec), as the first blow lands.
const SUNDER = { set: 0.2, cracks: 0.42, breaks: 0.86, ends: 1.75 };
function sunder(width, make, dpr) {
  const { letters, height } = layBlocks([{ text: 'SUNDER' }, { text: 'ALL THAT RUSTS' }], width);
  const all = letters.map((l) => ({ ...l, art: hew(make, l, 'sunder', dpr), pieces: breakUp(l, l.line ? 3 : 5), from: 0.018 * (l.line ? l.i - 6 : l.i) + (l.line ? 0.07 : 0) }));
  const dust = scatter(5), motes = Array.from({ length: 34 }, () => ({ x: dust() * width, v: dust(), s: 0.8 + dust() * 2.2, d: dust() }));
  return { height, seconds: SUNDER.ends, at(ctx, t) {
    const { set, cracks, breaks } = SUNDER, landed = t - set, jolt = landed > 0 && landed < 0.14 ? Math.sin(landed * 70) * 2.2 * (1 - landed / 0.14) : 0;
    const strain = t > cracks && t < breaks ? Math.sin(t * 95) * 0.7 * ((t - cracks) / (breaks - cracks)) : 0;
    for (const l of all) {
      const drop = clamp((t - l.from) / (set - 0.05));
      if (drop <= 0) continue;
      if (t < breaks) {
        ctx.save(); ctx.globalAlpha = clamp(drop * 3); ctx.translate(l.x + strain, l.y - (1 - drop * drop) * 60 + jolt); drawHewn(ctx, l.art, dpr);
        const split = clamp((t - cracks) / (breaks - cracks));
        if (split > 0) { // the cracks run outward from where it will come apart
          trace(ctx, l.c, l.k); ctx.clip('evenodd'); ctx.lineJoin = 'round';
          for (const p of l.pieces) { const [a, b, c] = p.ray, first = clamp(split * 2.2), then = clamp(split * 1.8 - 0.5), e = [mix(b[0], c[0], then), mix(b[1], c[1], then)]; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(mix(a[0], b[0], first), mix(a[1], b[1], first)); if (then) ctx.lineTo(...e); ctx.strokeStyle = '#120b07'; ctx.lineWidth = 0.6 + 0.2 * l.k * split; ctx.stroke(); }
        }
        ctx.restore();
        continue;
      }
      for (const p of l.pieces) {
        // (the lower row goes first, and what stood on it follows; no two pieces at once)
        const s = t - breaks - (l.line ? 0 : 0.05) - p.late * 0.13, go = Math.max(0, s), k = Math.sqrt(l.k) * 6;
        ctx.save(); ctx.globalAlpha = clamp((SUNDER.ends - t) / 0.22);
        ctx.translate(l.x + p.pivot[0] + p.vx * go * k, l.y + p.pivot[1] + p.vy * go * k * 0.6 + 560 * go * go); ctx.rotate(p.spin * go); ctx.translate(-p.pivot[0], -p.pivot[1]); piece(ctx, l.art, p, dpr, l); ctx.restore();
      }
    }
    // grit off it as it lands, and as it goes
    for (const m of motes) for (const [from, rise] of [[set, 26], [breaks, 14]]) {
      const s = (t - from) / (0.35 + 0.35 * m.d);
      if (s <= 0 || s >= 1) continue;
      ctx.globalAlpha = 0.6 * (1 - s); ctx.fillStyle = m.d < 0.4 ? '#a65a2c' : '#a99b89'; ctx.beginPath();
      ctx.arc(m.x + (m.v - 0.5) * 60 * s, height - 4 + (from === set ? -rise * Math.sin(s * 2.4) * m.v : 60 * s * s - rise * m.v * s * 2), m.s * (1 + s), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  } };
}

// ----------------------------------------------------------------------------------------------- letters on a whirlwind
const WINDS = {
  fire: { ink: ['#fff3c0', '#ffa53c', '#e2491a'], rim: '#3a0f06', glow: '#ff6a1e', streak: '#ffb054', bits: ['#ffe08a', '#ff8a2e', '#e2491a'] },
  frost: { ink: ['#ffffff', '#b5e4fb', '#4f9fd0'], rim: '#0c2836', glow: '#5fc0f0', streak: '#c9efff', bits: ['#ffffff', '#b5e4fb', '#6fbbe4'] },
  gale: { ink: ['#ffffff', '#d3f0d0', '#7fb58d'], rim: '#14301f', glow: '#9fdcae', streak: '#e6fbe0', bits: ['#f2fff0', '#c4ecc3', '#8cc49a'] },
};
const BALLET = { in: 0.5, out: 1.12, ends: 1.75 };

/** Where a letter that belongs at `dx`, `dy` from the whirlwind's middle is, `t` seconds in. */
export function whirled(dx, dy, i, n, t, size) {
  const late = 0.1 * i / n, arrive = ease((t - late) / (BALLET.in - 0.1)), leave = clamp((t - BALLET.out - 0.05 * (i % 3)) / 0.5);
  const home = dx < 0 ? Math.PI : 0, turning = (1 - arrive) * (-7.5 - i * 0.42) - leave * leave * 5.2 - leave * 1.2, a = home + turning;
  // (a whirlwind is narrow at the foot: coming in, a letter climbs it from there)
  const r = mix(size * (0.2 + 0.5 * clamp((t - late) / 0.3)), Math.abs(dx), arrive) + leave * size * 0.75, z = Math.sin(a);
  return { x: Math.cos(a) * r, y: dy + (1 - arrive) * size * 0.42 + z * r * 0.24 - leave * size * 0.1, z, scale: mix(0.55, 1, arrive) * (1 + 0.22 * z * (1 - arrive + leave)) * (1 + leave * 0.25),
    lean: Math.sin(turning) * 0.35 * (1 - arrive + leave), alpha: clamp((t - late) / 0.1) * (1 - ease(leave)) };
}

function bit(ctx, element, x, y, way, s, colour) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(way); ctx.fillStyle = ctx.strokeStyle = colour; ctx.beginPath();
  if (element === 'fire') { ctx.moveTo(s * 1.2, 0); ctx.quadraticCurveTo(0, s * 0.95, -s * 3.4, 0); ctx.quadraticCurveTo(0, -s * 0.95, s * 1.2, 0); ctx.fill(); }
  else if (element === 'frost') { ctx.moveTo(s * 2.1, 0); ctx.lineTo(0, s * 0.62); ctx.lineTo(-s * 1.9, 0); ctx.lineTo(0, -s * 0.62); ctx.fill(); }
  else { ctx.lineWidth = s * 0.62; ctx.lineCap = 'round'; ctx.arc(-s, s * 2.4, s * 2.6, -Math.PI * 0.85, -Math.PI * 0.3); ctx.stroke(); }
  ctx.restore();
}

function ballet(width, make, dpr, element, measure) {
  const look = WINDS[element] ?? WINDS.fire, lines = ['BLISTER', 'BALLET'], probe = measure(), family = '"IM Fell English SC", Georgia, serif';
  probe.font = `700 100px ${family}`;
  // (the two words one above the other, the upper the wider: the shape of the thing itself)
  const px = 100 * width / Math.max(1, probe.measureText(lines[0]).width), row = px * 0.84, height = row * 2 + px * 0.06, pad = Math.ceil(px * 0.45); probe.font = `700 ${px}px ${family}`;
  const letters = lines.flatMap((text, line) => { const full = probe.measureText(text).width; return [...text].map((c, i) => ({ c, line, x: (width - full) / 2 + probe.measureText(text.slice(0, i)).width, y: (line - 0.5) * row, w: probe.measureText(c).width })); });
  for (const l of letters) {
    const canvas = make(Math.ceil((l.w + pad * 2) * dpr), Math.ceil((px + pad * 2) * dpr)), ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr); ctx.font = `700 ${px}px ${family}`; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; const y = pad + px * 0.78;
    ctx.shadowColor = look.glow; ctx.shadowBlur = px * 0.3 * dpr; ctx.strokeStyle = look.rim; ctx.lineWidth = Math.max(2.5, px * 0.13); ctx.strokeText(l.c, pad, y); ctx.shadowBlur = 0; ctx.strokeText(l.c, pad, y);
    const ink = ctx.createLinearGradient(0, pad + px * 0.1, 0, y); look.ink.forEach((colour, n) => ink.addColorStop(n / 2, colour)); ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineWidth = px * 0.025; ctx.fillText(l.c, pad, y); ctx.strokeText(l.c, pad, y);
    l.art = canvas;
  }
  const r = scatter(element.length * 13), size = width / 2, cy = height / 2;
  const thrown = Array.from({ length: 96 }, (_, n) => { const burst = n >= 56; return { at: burst ? BALLET.out + 0.05 * r() : 0.14 + 0.98 * n / 56, way: r() * TAU, off: burst ? 0.25 + r() * 0.8 : 0.55 + r() * 0.5, v: (burst ? 190 : 130) + r() * 110, life: 0.26 + r() * 0.2, s: 1.5 + r() * 1.7, colour: look.bits[n % 3] }; });
  return { height, seconds: BALLET.ends, at(ctx, t) {
    ctx.save(); ctx.translate(size, cy);
    // the wind itself: a few turns of it, wide at the head and narrow at the foot, half behind the letters and half before
    const strength = ease(t / 0.22) * (1 - ease((t - BALLET.out) / 0.42)), open = ease((t - BALLET.out) / 0.5), wind = (front) => {
      ctx.lineCap = 'butt';
      for (let n = 0; n < 7; n += 1) {
        const up = n / 6, rr = size * mix(0.3, 1.14, up) * (1 + open * 0.6), y = mix(height * 0.68, -height * 0.52, up), a = t * -11 + n * 1.9, from = front ? 0 : Math.PI;
        ctx.strokeStyle = look.streak; ctx.lineWidth = mix(1.4, 3.4, up);
        for (let q = 0; q < 9; q += 1) { const s = a + q * 0.24, inside = ((s % TAU) + TAU) % TAU; if ((inside < Math.PI) !== front) continue; ctx.globalAlpha = strength * (front ? 0.55 : 0.8) * (1 - q / 9); ctx.beginPath(); ctx.ellipse(0, y, rr, rr * 0.2, 0, inside, Math.min(inside + 0.24, from + Math.PI)); ctx.stroke(); }
      }
    };
    wind(false);
    const placed = letters.map((l, i) => ({ l, p: whirled(l.x + l.w / 2 - size, l.y, i, letters.length, t, size) })).sort((a, b) => a.p.z - b.p.z);
    for (const { l, p } of placed) {
      if (p.alpha <= 0) continue;
      ctx.save(); ctx.globalAlpha = p.alpha; ctx.translate(p.x, p.y); ctx.rotate(p.lean); ctx.scale(p.scale, p.scale); ctx.drawImage(l.art, -l.w / 2 - pad, -px / 2 - pad, l.art.width / dpr, l.art.height / dpr); ctx.restore();
    }
    wind(true);
    // what it throws off as it turns, and all at once as it lets go
    for (const m of thrown) {
      const s = (t - m.at) / m.life;
      if (s <= 0 || s >= 1) continue;
      const x0 = Math.cos(m.way) * size * m.off, y0 = Math.sin(m.way) * height * 0.5 * m.off, far = m.v * m.life * (1 - (1 - s) ** 2), way = m.way - 0.45;
      ctx.globalAlpha = 1 - s * s; bit(ctx, element, x0 + Math.cos(way) * far, y0 + Math.sin(way) * far * 0.6, Math.atan2(Math.sin(way) * 0.6, Math.cos(way)), m.s * (1 - 0.4 * s) * clamp(px / 42, 0.85, 1.7), m.colour);
    }
    ctx.restore(); ctx.globalAlpha = 1;
  } };
}

// ------------------------------------------------------------------------------------------------------- four elements
const DISASTER = { breaks: 1.02, ends: 1.75 }, PANES = ['fire', 'frost', 'gale', 'lightning'];
function disaster(width, make, dpr) {
  const { letters, height } = layBlocks([{ text: 'ALL-NATURAL', share: 0.72 }, { text: 'DISASTER' }], width), last = letters.length - 8;
  const all = letters.map((l) => { const n = l.line ? (l.i - last) >> 1 : -1; return { ...l, n, art: hew(make, l, l.line ? PANES[n] : 'earth', dpr), pieces: breakUp(l, 4) }; });
  const r = scatter(77), bits = Array.from({ length: 40 }, (_, i) => ({ n: i % 4, x: r(), y: r(), v: r(), s: 1.1 + r() * 1.7, late: r() * 0.25 }));
  return { height, seconds: DISASTER.ends, at(ctx, t) {
    const { breaks, ends } = DISASTER, s = t - breaks, below = all[last].y;
    for (const l of all) {
      const from = l.line ? 0.12 + l.n * 0.1 : 0.02, inn = clamp((t - from) / 0.14), go = Math.max(0, s - (l.i % 3) * 0.03);
      if (inn <= 0) continue;
      ctx.save(); ctx.translate(l.x, l.y); ctx.globalAlpha = inn;
      const element = PANES[l.n];
      // each comes as its element would: fire rises, ice drops, the wind brings its own in from the side, lightning is there
      if (inn < 1) ctx.translate(element === 'gale' ? (1 - inn) * 34 : 0, element === 'fire' ? (1 - inn) * 22 : element === 'frost' ? -(1 - inn) * 34 : 0);
      if (!go) drawHewn(ctx, l.art, dpr);
      else if (element === 'frost' || !element) for (const p of l.pieces) { const g = Math.max(0, go - p.late * 0.08); ctx.save(); ctx.globalAlpha = clamp((ends - t) / 0.25); ctx.translate(p.pivot[0] + p.vx * g * 12, p.pivot[1] + p.vy * g * 8 + 520 * g * g); ctx.rotate(p.spin * g); ctx.translate(-p.pivot[0], -p.pivot[1]); piece(ctx, l.art, p, dpr); ctx.restore(); }
      else if (element === 'fire') { const f = clamp(go / 0.45), top = l.h * (1 - f); ctx.beginPath(); ctx.moveTo(-9, -9); ctx.lineTo(l.w + 9, -9); for (let x = 8; x >= 0; x -= 1) ctx.lineTo(mix(-9, l.w + 9, x / 8), top + Math.sin(x * 2.3 + t * 17 + l.i) * l.h * 0.09); ctx.clip(); ctx.translate(0, -f * 7); if (f < 1) drawHewn(ctx, l.art, dpr); }
      else if (element === 'gale') { const f = clamp(go / 0.55); ctx.globalAlpha = 1 - f * f; ctx.translate(f * f * width * 0.5 + l.w / 2, -Math.sin(f * 2.6) * 26 + l.h / 2); ctx.rotate(f * f * 5); ctx.translate(-l.w / 2, -l.h / 2); drawHewn(ctx, l.art, dpr); }
      else { // (it draws thin and jumps upward: one stroke of it, dimming, never a blink)
        const f = clamp(go / 0.32); ctx.globalAlpha = 1 - f; ctx.translate(l.w / 2, l.h); ctx.scale(1 - 0.85 * ease(f * 1.4), 1 + f * 0.9); ctx.translate(-l.w / 2, -l.h); drawHewn(ctx, l.art, dpr);
      }
      ctx.restore();
    }
    for (const b of bits) {
      const f = (s - b.late) / 0.42; if (f <= 0 || f >= 1) continue;
      const element = PANES[b.n], x = (b.n + b.x) / 4 * width, y = below + b.y * (height - below), up = element === 'fire' || element === 'lightning' ? -1 : element === 'gale' ? -0.25 : 0.9;
      ctx.globalAlpha = 1 - f; bit(ctx, element === 'lightning' ? 'frost' : element, x + (element === 'gale' ? 90 * f : (b.v - 0.5) * 34 * f), y + up * (34 + 50 * b.v) * f, element === 'gale' ? 0 : up * Math.PI / 2, b.s, element === 'lightning' ? '#ffe25a' : WINDS[element].bits[b.n % 3]);
    }
    ctx.globalAlpha = 1;
  } };
}

// ------------------------------------------------------------------------------------------------------ a Disasterpiece
// (the order his elements come up in, and the letters that are each one's: DI SA ST ER, and PIECE)
const PIECES = ['fire', 'frost', 'lightning', 'gale', 'steel'], SPARKS = { fire: ['#ffe08a', '#ff8a2e'], frost: ['#ffffff', '#8fd0f2'], lightning: ['#fffbd0', '#ffd23e'], gale: ['#f2fff0', '#a9dca4'], steel: ['#ffffff', '#b4bfcd'], bare: ['#a99b89', '#6d6459'] };
function disasterpiece(width, make, dpr) {
  const { letters, height } = layBlocks([{ text: 'DISASTERPIECE' }], width), r = scatter(53), middle = width / 2;
  const all = letters.map((l) => { const n = Math.min(4, l.i >> 1); return { ...l, n, bare: hew(make, l, 'bare', dpr), lit: hew(make, l, PIECES[n] === 'lightning' ? 'amber' : PIECES[n], dpr), pieces: breakUp(l, 5).map((p) => ({ ...p, near: r(), up: r(), turn: (r() - 0.5) * 11 })) }; });
  // with all five in him it is the All-Natural one: a slab of it, which comes down on top of the name at the flash
  const crown = layBlocks([{ text: 'ALL-NATURAL' }], width * 0.6), sill = width * 0.012;
  const slab = crown.letters.map((l) => ({ ...l, x: l.x + width * 0.2, y: l.y - crown.height - sill, n: 0, crown: true, art: hew(make, l, 'earth', dpr), pieces: breakUp(l, 4).map((p) => ({ ...p, near: r(), up: r(), turn: (r() - 0.5) * 11 })) }));
  const bits = Array.from({ length: 70 }, () => ({ x: r(), y: r(), v: 0.4 + r(), up: r(), s: 1 + r() * 2, late: r() * 0.05, i: Math.floor(r() * 13), c: r() < 0.5 ? 0 : 1 }));
  const face = (ctx, l, level) => { // (bare stone, and its element up it from the foot as far as he has it)
    if (l.crown) { drawHewn(ctx, l.art, dpr); return; }
    if (level < 1) drawHewn(ctx, l.bare, dpr);
    if (!(level > 0)) return;
    ctx.save(); if (level < 1) { const top = l.h * (1 - level); ctx.beginPath(); ctx.moveTo(-9, l.h + 12); ctx.lineTo(-9, top); for (let x = 0; x <= 6; x += 1) ctx.lineTo(mix(0, l.w, x / 6), top + Math.sin(x * 2.1 + l.i * 1.7) * l.h * 0.05); ctx.lineTo(l.w + 12, top); ctx.lineTo(l.w + 12, l.h + 12); ctx.clip(); }
    drawHewn(ctx, l.lit, dpr); ctx.restore();
  };
  const at = (ctx, scene, still = false) => {
    const { since: t, beats, lights, breaks } = scene, s = t - breaks, split = still ? 0 : clamp((t - beats.run) / (breaks - beats.run)), over = clamp((beats.free - t) / 0.22);
    // (it comes nearer as he does)
    const grown = still ? 1 : 1 + 0.12 * split * split, strain = split > 0 && s < 0 ? Math.sin(t * 95) * 1.1 * split : 0;
    ctx.save(); ctx.translate(middle, height); ctx.scale(grown, grown); ctx.translate(-middle, -height);
    const fell = beats.all ? t - beats.burst - 0.12 : -1, knock = !still && fell > 0 && fell < 0.2 ? 5 * Math.sin(fell * 46) * (1 - fell / 0.2) : 0;
    if (still || s < 0) {
      for (const l of all) {
        const drop = still ? 1 : clamp((t - 0.04 - l.i * 0.016) / 0.15); if (drop <= 0) continue;
        const { level, flare } = lights[l.n], since = t - 0.19 - l.i * 0.016, jolt = !still && since > 0 && since < 0.14 ? Math.sin(since * 70) * 2.4 * (1 - since / 0.14) : 0;
        ctx.save(); ctx.globalAlpha = clamp(drop * 3) * (still ? over : 1); ctx.translate(l.x + strain, l.y - (1 - drop * drop) * 60 + jolt + knock);
        if (!still && flare > 0.01) { const k = 1 + 0.16 * flare; ctx.translate(l.w / 2, l.h); ctx.scale(k, k); ctx.translate(-l.w / 2, -l.h); }
        face(ctx, l, level);
        if (split > 0) { trace(ctx, l.c, l.k); ctx.clip('evenodd'); ctx.lineJoin = 'round'; for (const p of l.pieces) { const [a, b, c] = p.ray, first = clamp(split * 2.2), then = clamp(split * 1.8 - 0.5); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(mix(a[0], b[0], first), mix(a[1], b[1], first)); if (then) ctx.lineTo(mix(b[0], c[0], then), mix(b[1], c[1], then)); ctx.strokeStyle = '#120b07'; ctx.lineWidth = 0.6 + 0.2 * l.k * split; ctx.stroke(); } }
        ctx.restore();
      }
      if (fell > -0.12) { // (all of it at once, and it lands: one flash off it, going out)
        const inn = still ? 1 : clamp((fell + 0.12) / 0.12), hot = still ? 0 : clamp(1 - fell / 0.4) * (fell > 0 ? 1 : 0);
        for (const l of slab) {
          ctx.save(); ctx.globalAlpha = clamp(inn * 4) * (still ? over : 1); ctx.translate(l.x + strain, l.y - (1 - inn * inn) * width * 0.24 + knock * 0.5);
          face(ctx, l, 1); if (hot > 0) { ctx.save(); trace(ctx, l.c, l.k); ctx.globalAlpha = 0.85 * hot * hot; ctx.fillStyle = '#fff6d8'; ctx.fill('evenodd'); ctx.restore(); }
          if (split > 0) { trace(ctx, l.c, l.k); ctx.clip('evenodd'); ctx.lineJoin = 'round'; for (const p of l.pieces) { const [a, b, c] = p.ray, first = clamp(split * 2.2), then = clamp(split * 1.8 - 0.5); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(mix(a[0], b[0], first), mix(a[1], b[1], first)); if (then) ctx.lineTo(mix(b[0], c[0], then), mix(b[1], c[1], then)); ctx.strokeStyle = '#120b07'; ctx.lineWidth = 0.6 + 0.2 * l.k * split; ctx.stroke(); } }
          ctx.restore();
        }
        // (and grit out from under it)
        if (fell > 0 && fell < 0.45 && !still) for (const b of bits) { const f = fell / 0.45, x = middle + (b.x - 0.5) * width * (0.62 + 0.5 * f * b.v), y = -sill + (b.y - 0.6) * 26 * f + 70 * f * f; ctx.globalAlpha = 1 - f; bit(ctx, 'frost', x, y, b.up * 6, b.s, SPARKS.bare[b.c]); }
      }
      ctx.restore(); ctx.globalAlpha = 1; return;
    }
    // he is through it: it goes out from where he struck it and up at us, and what is left of it comes down
    const drag = (v) => (1 - Math.exp(-5 * v)) / 2.3, far = drag(s);
    const flown = []; for (const l of beats.all ? [...all, ...slab] : all) for (const p of l.pieces) flown.push({ l, p }); flown.sort((a, b) => a.p.near - b.p.near);
    for (const { l, p } of flown) {
      const x = l.x + p.pivot[0], y = l.y + p.pivot[1], out = (x - middle) / middle, near = 1 + far * (0.7 + 5 * p.near ** 3), fall = 620 * s * s * (0.7 + 0.6 * p.near);
      ctx.save(); ctx.globalAlpha = over * (1 - 0.5 * clamp((near - 1.5) / 1.2));
      ctx.translate(x + (out * (0.9 + 0.7 * p.near) + (p.up - 0.5) * 0.7) * width * 1.3 * far, y - (0.35 + 2 * p.up * (1.2 - Math.abs(out) * 0.6)) * width * 0.9 * far + fall); ctx.rotate(p.turn * far * 2); ctx.scale(near, near); ctx.translate(-p.pivot[0], -p.pivot[1]);
      ctx.beginPath(); p.shape.forEach(([a, b], n) => (n ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.closePath(); ctx.clip(); face(ctx, l, lights[l.n].level); ctx.restore();
    }
    for (const b of bits) {
      const f = (s - b.late) / (0.35 + 0.4 * b.up); if (f <= 0 || f >= 1) continue;
      const l = all[b.i], element = lights[l.n].level > 0 ? PIECES[l.n] : 'bare', x = l.x + b.x * l.w, y = l.y + b.y * l.h, d = drag(s) * width * 1.5 * b.v, a = Math.atan2(-0.35 - b.up, (x - middle) / middle * 1.4 + (b.up - 0.5) * 0.5);
      ctx.globalAlpha = 1 - f * f; bit(ctx, element === 'fire' ? 'fire' : 'frost', x + Math.cos(a) * d, y + Math.sin(a) * d + 260 * s * s, a, b.s * l.k * 0.5, SPARKS[element][b.c]);
    }
    ctx.restore(); ctx.globalAlpha = 1;
  };
  return { height, scene: at, art: all.length + slab.length };
}

// ------------------------------------------------------------------------------------------------------------- a banner
const BANNER = { open: 0.42, whip: 0.9, cracks: 1.28, leaves: 1.85, ends: 2.2 };

/** The banner's cloth at `u` (0 at the pole .. 1 at its tails), `t` seconds in: how steeply it runs toward or away from
 *  us there, which is all its shape and shading come from. */
export function bannerSlope(u, t) {
  const { open, whip, cracks, leaves } = BANNER, loose = clamp(u * 3.2);
  // the whip: one great wave run down it. Before it the cloth is slack; behind it, drawn nearly straight, and soon slack
  // again: there is a wind
  const front = mix(-0.18, 1.3, clamp((t - whip) / (cracks - whip))), passed = t > whip ? ease((front - u) / 0.16) : 0;
  const slack = mix(1, 0.14 + 0.72 * ease((t - cracks) / 0.5), passed), thrown = 1 + 0.7 * (1 - ease((t - open * 0.6) / 0.45)) + 0.5 * ease((t - leaves) / 0.3);
  const flutter = 0.42 * Math.sin(u * 9.5 - t * 13) + 0.2 * Math.sin(u * 17 - t * 21 + 1.3), d = (u - front) / 0.105;
  const crest = t > whip && t < cracks + 0.16 ? -4.1 * d * Math.exp(-d * d) : 0;
  return loose * (flutter * slack * thrown + crest);
}

// (its cloth, from the pole's shade to the light; its seams; what is rolled up of it)
const BANNERS = { chivalry: { dye: ['#7c1a11', '#b92a1d', '#6d150f'], seam: '#3a0b07', roll: '#c9402c', shade: '#4a0e09' } };
function banner(width, make, dpr, measure, { dye: dyes, seam, roll: rolled, shade } = BANNERS.chivalry) {
  const tall = width * 0.165, long = width * 0.965, pole = width * 0.02, swing = tall * 0.76, height = tall * 1.5, family = '"IM Fell English SC", Georgia, serif', r = scatter(41);
  const cloth = make(Math.ceil(long * dpr), Math.ceil(tall * dpr)), c = cloth.getContext('2d'); c.scale(dpr, dpr);
  // its outline: straight at the pole, two torn tails at the other end, and a long edge that has seen weather
  const edge = [[0, 0]], rag = () => (r() - 0.5) * tall * 0.035, cut = tall * 0.62;
  for (let x = 0.06; x < 0.97; x += 0.045) edge.push([long * x, Math.max(0, tall * 0.012 + rag())]);
  edge.push([long, tall * 0.05], [long - cut * 0.24, tall * 0.2], [long - cut * 0.1, tall * 0.26], [long - cut, tall * 0.5], [long - cut * 0.2, tall * 0.73], [long - cut * 0.3, tall * 0.8], [long, tall * 0.96]);
  for (let x = 0.96; x > 0.05; x -= 0.045) edge.push([long * x, Math.min(tall, tall * 0.988 + rag())]);
  edge.push([0, tall]);
  const outline = () => { c.beginPath(); edge.forEach(([x, y], n) => (n ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
  outline(); const dye = c.createLinearGradient(0, 0, 0, tall); dye.addColorStop(0, dyes[0]); dye.addColorStop(0.45, dyes[1]); dye.addColorStop(1, dyes[2]); c.fillStyle = dye; c.fill();
  c.save(); outline(); c.clip();
  for (let n = 0; n < 90; n += 1) { c.fillStyle = n % 2 ? '#0000000f' : '#ffffff0d'; c.fillRect(r() * long, 0, 0.6 + r() * 1.4, tall); } // its weave
  outline(); c.strokeStyle = seam; c.lineWidth = tall * 0.07; c.stroke();
  // two gold bands along it, which keep to its tails
  c.strokeStyle = '#e2b45a'; c.lineWidth = Math.max(1, tall * 0.03);
  for (const y of [0.13, 0.87]) { c.beginPath(); c.moveTo(0, tall * y); c.lineTo(long, tall * (y < 0.5 ? y - 0.01 : y + 0.01)); c.stroke(); }
  c.restore();
  const text = 'Spells & Chivalry', probe = measure(); probe.font = `700 100px ${family}`;
  const room = long - cut * 1.05 - tall * 0.42, px = Math.min(tall * 0.74, 100 * room / Math.max(1, probe.measureText(text).width));
  c.font = `700 ${px}px ${family}`; c.textBaseline = 'middle'; c.textAlign = 'center'; c.lineJoin = 'round';
  const tx = tall * 0.32 + room / 2, ty = tall * 0.515; c.strokeStyle = seam; c.lineWidth = Math.max(2, px * 0.15); c.strokeText(text, tx, ty); c.fillStyle = '#fff1d2'; c.fillText(text, tx, ty);
  const N = Math.max(48, Math.round(long / 3.5)), threads = Array.from({ length: 22 }, () => ({ y: r() * 2 - 1, v: 0.5 + r(), s: 0.8 + r() * 1.3, way: r() - 0.5, gold: r() < 0.45 }));
  return { height, seconds: BANNER.ends, at(ctx, t) {
    const { open, cracks, leaves, ends } = BANNER, middle = height / 2, opened = 1 - (1 - clamp((t - 0.05) / open)) ** 2.4, away = clamp((t - leaves) / (ends - leaves)), gone = 1 - ease(away);
    ctx.save(); ctx.translate(away * away * width * 0.08, -away * away * tall * 0.25);
    // the cloth, a narrow strip at a time from the pole outward: each goes on from where the last left off
    let x = pole, z = 0, tip = [x, middle];
    const step = long / N;
    for (let n = 0; n < N; n += 1) {
      const u = (n + 0.5) / N; if (u > opened) break;
      const slope = clamp(bannerSlope(u, t), -2.2, 2.2), run = step / Math.sqrt(1 + slope * slope), rise = slope * run, near = 1 + z / long * 0.55, y = middle + z * (swing / tall) * 0.95 + long * 0.012 * u * u;
      ctx.save(); ctx.transform(run / step, rise * (swing / tall) * 0.95 / step, 0, near, x, y);
      const more = clamp(long - (n + 1) * step, 0, 0.9);
      ctx.drawImage(cloth, n * step * dpr, 0, Math.min(cloth.width - n * step * dpr, (step + more) * dpr), cloth.height, 0, -tall / 2, step + more, tall);
      // (the light is from the upper left: what turns to it brightens, what turns away is in its own shade)
      ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = slope < 0 ? `rgba(255,214,160,${Math.min(0.3, -slope * 0.26)})` : `rgba(20,2,2,${Math.min(0.52, slope * 0.44)})`; ctx.fillRect(0, -tall / 2 - 1, step + 0.4, tall + 2);
      ctx.restore();
      x += run; z += rise; tip = [x, y + rise * 0.4];
    }
    // what is still rolled up, running out along it
    if (opened < 1) {
      const thick = tall * (0.1 + 0.3 * Math.sqrt(1 - opened)), roll = ctx.createLinearGradient(tip[0] - thick / 2, 0, tip[0] + thick / 2, 0); roll.addColorStop(0, shade); roll.addColorStop(0.4, rolled); roll.addColorStop(1, '#3a0b07');
      ctx.fillStyle = roll; ctx.fillRect(tip[0] - thick / 2, tip[1] - tall * 0.53, thick, tall * 1.06);
    }
    // the pole it flies from, and its brass
    const foot = height + tall * 0.12, head = middle - tall * 0.78, wood = ctx.createLinearGradient(0, 0, pole * 1.5, 0); wood.addColorStop(0, '#8a5a30'); wood.addColorStop(0.45, '#c08a4e'); wood.addColorStop(1, '#4c2c15');
    ctx.fillStyle = '#0d0907'; ctx.fillRect(-1.2, head - 1, pole * 1.5 + 2.4, foot - head + 2); ctx.fillStyle = wood; ctx.fillRect(0, head, pole * 1.5, foot - head);
    const m = pole * 0.75, q = pole * 1.5; ctx.beginPath(); ctx.moveTo(m, head - q * 2.5); ctx.lineTo(m + q * 0.8, head - q * 0.9); ctx.lineTo(m + q * 0.4, head); ctx.lineTo(m - q * 0.4, head); ctx.lineTo(m - q * 0.8, head - q * 0.9); ctx.closePath(); ctx.fillStyle = '#e8be66'; ctx.strokeStyle = '#2b1606'; ctx.lineWidth = 1.4; ctx.stroke(); ctx.fill();
    for (const y of [-0.5, 0.5]) { ctx.fillStyle = '#e8be66'; ctx.fillRect(-1, middle + y * tall - pole * 0.35, pole * 1.5 + 2, pole * 0.7); }
    // threads off its tails as the whip cracks there
    const s = (t - cracks + 0.07) / 0.5;
    if (s > 0 && s < 1) for (const f of threads) {
      const far = (1 - (1 - s) ** 2) * width * 0.15 * f.v; ctx.globalAlpha = (1 - s) * 0.9; ctx.strokeStyle = f.gold ? '#f0c86c' : rolled; ctx.lineWidth = f.s; ctx.lineCap = 'round';
      const fx = tip[0] + far, fy = tip[1] + f.y * tall * 0.4 + f.way * far * 0.9 + 26 * s * s; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.quadraticCurveTo(fx - 4 * f.v, fy + f.way * 5, fx - 8 * f.v, fy - f.way * 6); ctx.stroke();
    }
    ctx.restore(); ctx.globalAlpha = 1;
    // (faded as one picture: strip by strip, its seams would show)
    const shown = clamp(t / 0.06) * gone;
    if (shown < 1) { ctx.save(); ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = `rgba(0,0,0,${shown})`; ctx.fillRect(-width, -height * 3, width * 3, height * 8); ctx.restore(); }
  } };
}

// ------------------------------------------------------------------------------------------------ the champion's own book
// The sword of the champion of Stabborn stood upright, its guard the open book it is (championBlade.mjs): it falls open, the
// blade comes up out of the spine, and the name is written across its two pages in light that dries to ink. Then the
// words lift off, the book is shut, and it is gone up along its own blade.
const TOME = { opens: 0.06, open: 0.4, rises: 0.3, risen: 0.58, writes: 0.44, written: 0.98, lifts: 2.3, shuts: 2.5, shut: 2.68, ends: 2.92 };
/** Where the book is in its own film, `since` seconds into his scene: open and written as he stands in the silence, and shut
 *  and gone on the stroke of the bell, so that nothing is left to read when his hands are the player's again. */
const TOLD = [[0.12, 0], [0.86, TOME.written], [1.58, TOME.lifts], [CHAMPION.passSec, TOME.ends]];
export function tomeTime(since) {
  if (since < TOLD[0][0]) return -1;
  for (let n = 1; n < TOLD.length; n += 1) { const [a, from] = TOLD[n - 1], [b, to] = TOLD[n]; if (since < b) return mix(from, to, (since - a) / (b - a)); }
  return TOME.ends;
}
function tome(width, make, dpr, measure) {
  const family = '"IM Fell English SC", Georgia, serif', r = scatter(67), pw = width * 0.462, ph = width * 0.27, middle = width / 2, long = width * 0.43, top = long * 0.97, grip = width * 0.135, height = top + ph + grip, rim = width * 0.016;
  const sheet = (w, h, draw) => { const c = make(Math.ceil(w * dpr), Math.ceil(h * dpr)), g = c.getContext('2d'); g.scale(dpr, dpr); draw(g); return { c, w, h }; };
  // a half of it, from the spine (at `side` < 0 its right edge) outward: the leaf's own curve, risen beside the spine
  const leaf = (g, side, grow = 0) => {
    const at = (u) => (side < 0 ? pw * (1 - u) : pw * u) + rim, y = rim - grow; g.beginPath(); g.moveTo(at(0), y + ph * 0.085); g.bezierCurveTo(at(0.12), y - ph * 0.03, at(0.4), y - ph * 0.01, at(1 + grow / pw), y + ph * 0.045);
    g.lineTo(at(1 + grow / pw), y + ph * 0.965 + grow * 2); g.bezierCurveTo(at(0.4), y + ph * 0.9 + grow * 2, at(0.12), y + ph * 0.88 + grow * 2, at(0), y + ph + grow * 2); g.closePath();
  };
  const probe = measure(); probe.font = `700 100px ${family}`;
  const WORDS = ['Para', 'gone'], boxed = 1.12, first = (word) => word === WORDS[0], wide = (word, px) => (first(word) ? px * boxed + px * 0.1 : 0) + probe.measureText(first(word) ? word.slice(1) : word).width * px / 100, px = Math.min(ph * 0.56, pw * 0.735 / Math.max(...WORDS.map((w) => wide(w, 1) || 1)));
  const halves = [-1, 1].map((side, n) => {
    const w = pw + rim * 2, h = ph + rim * 2, word = WORDS[n], left = rim + (pw - wide(word, px)) / 2 + side * pw * 0.018, line = rim + ph * 0.485, box = px * boxed;
    const page = sheet(w, h, (g) => {
      // the board behind it, purple, edged in gold; the leaves under the top one; and the top one
      g.lineJoin = 'round'; leaf(g, side, rim * 0.8); g.fillStyle = '#4a1b80'; g.fill(); g.strokeStyle = '#1a0730'; g.lineWidth = 2.2; g.stroke(); g.strokeStyle = '#e6b84f'; g.lineWidth = 1.3; g.stroke();
      for (const k of [2, 1]) { g.save(); g.translate(side * k * 1.1, k * 1.2); leaf(g, side, -1.4); g.fillStyle = k === 2 ? '#a98e5f' : '#d3bd8c'; g.fill(); g.restore(); }
      leaf(g, side, -1.4); const a = side < 0 ? w : 0, light = g.createLinearGradient(a, 0, w - a, 0); light.addColorStop(0, '#a98a5c'); light.addColorStop(0.1, '#d8c294'); light.addColorStop(0.32, '#fbf0d2'); light.addColorStop(0.8, '#f1e0b6'); light.addColorStop(1, '#d9c190'); g.fillStyle = light; g.fill();
      g.save(); g.clip(); for (let k = 0; k < 60; k += 1) { g.fillStyle = k % 3 ? '#6b43180d' : '#fff8e014'; g.fillRect(r() * w, r() * h, 1 + r() * 9, 0.7); }
      // what is written there already, too small to read, above the name and below it
      g.strokeStyle = '#5b3a7a66'; g.lineWidth = Math.max(0.8, ph * 0.014); for (const y of [0.17, 0.235, 0.735, 0.8]) for (let x = 0.13; x < 0.86;) { const d = 0.03 + r() * 0.07; g.beginPath(); g.moveTo(rim + pw * x, rim + ph * y); g.lineTo(rim + pw * Math.min(0.87, x + d), rim + ph * y); g.stroke(); x += d + 0.022; }
      g.restore();
      // a gold vine down its outer edge
      const x = side < 0 ? rim + pw * 0.055 : rim + pw * 0.945; g.strokeStyle = '#b98422'; g.lineWidth = Math.max(1, ph * 0.02); g.beginPath(); for (let k = 0; k <= 24; k += 1) { const y = rim + ph * (0.14 + 0.7 * k / 24), q = x + Math.sin(k * 0.95) * pw * 0.016; if (k) g.lineTo(q, y); else g.moveTo(q, y); } g.stroke();
      for (const k of [0, 0.5, 1]) { const y = rim + ph * (0.14 + 0.7 * k), s = ph * 0.034; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.closePath(); g.fillStyle = '#7a36bd'; g.fill(); g.stroke(); }
    });
    // the name in ink, its first letter in a box of its own; and the same in light
    const written = (g, lit) => {
      g.textBaseline = 'middle'; g.lineJoin = 'round'; const s = box * 1.06, y = line - s / 2, on = first(word) ? left + s + px * 0.1 : left, rest = first(word) ? word.slice(1) : word;
      if (lit) { g.shadowColor = '#ffb52e'; g.shadowBlur = 9 * dpr; g.fillStyle = '#fff3bd'; g.strokeStyle = '#ffcf5a'; g.lineWidth = 1.6; if (first(word)) g.strokeRect(left, y, s, s); }
      else if (first(word)) { const dye = g.createLinearGradient(0, y, 0, y + s); dye.addColorStop(0, '#7d35c9'); dye.addColorStop(1, '#3b0f6d'); g.fillStyle = dye; g.fillRect(left, y, s, s); g.strokeStyle = '#4d2f05'; g.lineWidth = 2.6; g.strokeRect(left, y, s, s); g.strokeStyle = '#eebc4c'; g.lineWidth = 1.5; g.strokeRect(left, y, s, s); g.fillStyle = '#ffdf8a'; }
      g.font = `700 ${px * 1.08}px ${family}`; g.textAlign = 'center'; if (first(word)) g.fillText(word[0], left + s / 2, line + px * 0.03); g.font = `700 ${px}px ${family}`; g.textAlign = 'left';
      if (!lit) { g.fillStyle = '#260a45'; g.strokeStyle = '#260a45'; g.lineWidth = px * 0.022; g.strokeText(rest, on, line + px * 0.03); } g.fillText(rest, on, line + px * 0.03);
    };
    return { side, page, ink: sheet(w, h, (g) => written(g, false)), lit: sheet(w, h, (g) => written(g, true)), from: left / w, to: (left + wide(word, px)) / w };
  });
  // the blade, up out of the spine: gilt, a pair of horns at its foot, and writing alight in its hollow
  const bw = width * 0.17, half = width * 0.027, blade = sheet(bw, long, (g) => {
    const m = bw / 2, foot = long, edge = () => { g.beginPath(); g.moveTo(m, long * 0.035); g.lineTo(m + half * 0.86, long * 0.17); g.lineTo(m + half, long * 0.8); g.lineTo(m + half * 2.3, long * 0.76); g.lineTo(m + half * 1.25, foot); g.lineTo(m - half * 1.25, foot); g.lineTo(m - half * 2.3, long * 0.76); g.lineTo(m - half, long * 0.8); g.lineTo(m - half * 0.86, long * 0.17); g.closePath(); };
    g.lineJoin = 'round'; g.save(); for (const [glow, blur] of [['#9a35ff', 0.27], ['#c070ff', 0.2], ['#ffd27a', 0.07]]) { g.shadowColor = glow; g.shadowBlur = bw * blur * dpr; edge(); g.fillStyle = '#d9a6ff'; g.fill(); g.fill(); } g.restore();
    edge(); const steel = g.createLinearGradient(m - half, 0, m + half, 0); steel.addColorStop(0, '#fffbe6'); steel.addColorStop(0.49, '#ffeaae'); steel.addColorStop(0.51, '#e9bb58'); steel.addColorStop(1, '#b57a28'); g.fillStyle = steel; g.fill(); g.strokeStyle = '#3a1c05'; g.lineWidth = 1.2; g.stroke();
    g.fillStyle = '#4d168d'; g.fillRect(m - half * 0.36, long * 0.2, half * 0.72, long * 0.66);
  });
  // the runes in it: a few strokes each, lit one after another as they run up it
  const runes = Array.from({ length: 9 }, () => Array.from({ length: 3 }, () => [r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5]));
  const rune = (g, marks, x, y, s) => { g.beginPath(); for (const [a, b, c, d] of marks) { g.moveTo(x + a * s, y + b * s); g.lineTo(x + c * s, y + d * s); } g.stroke(); };
  const flecks = Array.from({ length: 16 }, (_, n) => ({ n, x: r() * 2 - 1, up: 0.5 + r(), late: r(), s: 0.7 + r() * 0.7, sway: r() * TAU, gold: r() < 0.6 }));
  return { height, seconds: TOME.ends, art: 7, at(ctx, t) {
    const { opens, open, rises, risen, writes, written, lifts, shuts, shut, ends } = TOME, gone = ease((t - shut) / (ends - shut)), fall = 1 - (1 - clamp(t / 0.16)) ** 3;
    // (it comes open past flat, and settles; and is shut in half the time)
    const k = clamp((t - opens) / (open - opens)), wideNow = t < shuts ? clamp(1 - (1 - k) ** 3 * Math.cos(k * 2.2), 0.05, 1) : mix(1, 0.05, ease((t - shuts) / (shut - shuts)));
    ctx.save(); ctx.globalAlpha = clamp(t / 0.1) * (1 - gone); ctx.translate(0, -(1 - fall) * width * 0.09 - gone * gone * width * 0.35);
    const out = 1 - (1 - clamp((t - rises) / (risen - rises))) ** 3, breath = 0.5 + 0.5 * Math.sin(t * 5);
    // the grip and the pommel under it
    const g0 = top + ph * 0.93; ctx.fillStyle = '#1d0c30'; ctx.fillRect(middle - half * 0.75, g0, half * 1.5, grip * 0.72); ctx.fillStyle = '#d6a440'; for (const y of [0.1, 0.36, 0.62]) ctx.fillRect(middle - half * 0.85, g0 + grip * y, half * 1.7, grip * 0.06);
    ctx.beginPath(); const p = g0 + grip * 0.86, q = half * 1.15; ctx.moveTo(middle, p - q); ctx.lineTo(middle + q, p); ctx.lineTo(middle, p + q); ctx.lineTo(middle - q, p); ctx.closePath(); ctx.fillStyle = '#8b3fd6'; ctx.fill(); ctx.strokeStyle = '#e6b84f'; ctx.lineWidth = 1.6; ctx.stroke();
    if (out > 0) { // (no more of it than has come out of the book)
      ctx.save(); ctx.beginPath(); ctx.rect(middle - bw, -height, bw * 2, height + top + ph * 0.1); ctx.clip(); ctx.translate(middle, top + ph * 0.1 - long * out); ctx.drawImage(blade.c, -bw / 2, 0, bw, long);
      ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1, half * 0.16); runes.forEach((marks, n) => { const lit = clamp((t - rises - 0.12 - n * 0.045) / 0.14) * (0.62 + 0.38 * Math.sin(t * 4 - n * 0.8)); if (lit <= 0) return; ctx.strokeStyle = `rgba(255,226,140,${lit.toFixed(3)})`; rune(ctx, marks, 0, long * (0.82 - n * 0.072), half * 0.62); });
      ctx.restore();
    }
    // the book: a half of it either side of the spine
    for (const { side, page, ink, lit, from, to } of halves) {
      const w = page.w * wideNow, x = side < 0 ? middle - w + rim * wideNow : middle - rim * wideNow, lean = (1 - wideNow) * 0.16;
      ctx.save(); ctx.transform(1, side * -lean, 0, 1, x, top - rim + (side < 0 ? -lean * w : 0)); ctx.drawImage(page.c, 0, 0, w, page.h);
      // the pen goes over the left page, and then the right
      const pen = clamp(((t - writes) / (written - writes)) * 2.05 - (side < 0 ? 0 : 1.05)), front = mix(from, to, pen), lift = ease((t - lifts) / (shuts + 0.12 - lifts));
      const part = (art, a, b, alpha, up = 0) => { if (b <= a || alpha <= 0.004) return; ctx.save(); ctx.globalAlpha *= alpha; ctx.drawImage(art.c, a * art.c.width, 0, (b - a) * art.c.width, art.c.height, a * w, -up, (b - a) * w, art.h); ctx.restore(); };
      if (pen > 0) {
        const begin = side < 0 ? writes : mix(writes, written, 1.05 / 2.05); part(ink, 0, pen < 1 ? front : 1, (1 - lift) * 1);
        // (wet, it is light; and it dries from where it was begun)
        for (let n = 0; n < 10; n += 1) { const a = mix(from - 0.04, to + 0.04, n / 10), b = Math.min(pen < 1 ? front : 1, mix(from - 0.04, to + 0.04, (n + 1) / 10)), age = t - begin - (n / 10) * (written - writes) / 2.05; part(lit, Math.max(0, a), b, Math.max(0, 1 - ease((age - 0.05) / 0.5)) + 0.1 * breath * (1 - lift)); if (lift > 0) part(lit, Math.max(0, a), b, Math.sin(Math.PI * clamp(lift * 0.98 + 0.02)) * 0.95, lift * ph * (0.35 + 0.3 * Math.abs(Math.sin(n * 2.3 + side)))); }
        if (pen < 1) { const y = rim + ph * 0.485; ctx.save(); ctx.globalCompositeOperation = 'lighter'; const glow = ctx.createRadialGradient(front * w, y, 0, front * w, y, ph * 0.26); glow.addColorStop(0, 'rgba(255,238,170,.95)'); glow.addColorStop(0.3, 'rgba(255,186,60,.45)'); glow.addColorStop(1, 'rgba(255,150,30,0)'); ctx.fillStyle = glow; ctx.fillRect(front * w - ph * 0.3, y - ph * 0.3, ph * 0.6, ph * 0.6); ctx.restore(); }
      }
      ctx.restore();
    }
    // (shut, it is its boards that are seen)
    const board = clamp((0.3 - wideNow) / 0.14); if (board > 0) { const w = pw * wideNow + rim * 1.4, y = top - rim * 0.6, h = ph + rim * 1.2; ctx.save(); ctx.globalAlpha *= board; const cover = ctx.createLinearGradient(middle - w, 0, middle + w, 0); cover.addColorStop(0, '#2f0d57'); cover.addColorStop(0.45, '#7a35c4'); cover.addColorStop(1, '#3a1168'); ctx.fillStyle = cover; ctx.fillRect(middle - w, y, w * 2, h); ctx.strokeStyle = '#e6b84f'; ctx.lineWidth = 1.8; ctx.strokeRect(middle - w, y, w * 2, h); for (const v of [0.2, 0.8]) { ctx.beginPath(); ctx.moveTo(middle - w, y + h * v); ctx.lineTo(middle + w, y + h * v); ctx.stroke(); } ctx.restore(); }
    // leaves going over, as it is blown open
    for (const late of [0.16, 0.25, 0.35]) { const s = (t - late) / 0.3; if (s <= 0 || s >= 1) continue; const c = Math.cos(Math.PI * ease(s)), up = Math.sin(Math.PI * ease(s)) * ph * 0.2; ctx.beginPath(); ctx.moveTo(middle, top + ph * 0.08); ctx.quadraticCurveTo(middle + c * pw * 0.5, top - up * 1.3, middle + c * pw * 0.96, top - up + ph * 0.05); ctx.lineTo(middle + c * pw * 0.96, top - up + ph * 0.92); ctx.quadraticCurveTo(middle + c * pw * 0.5, top + ph * 0.84 - up * 1.3, middle, top + ph * 0.95); ctx.closePath(); ctx.fillStyle = c > 0 ? '#f6e8c4' : '#dcc697'; ctx.fill(); ctx.strokeStyle = '#8a6a3c'; ctx.lineWidth = 0.8; ctx.stroke(); }
    // the clasp over its spine
    const seal = clamp((t - 0.36) / 0.16), big = width * 0.041 * (seal < 1 ? 1 + 0.9 * (1 - seal) : 1) * (t > shuts ? mix(1, 0.8, ease((t - shuts) / (shut - shuts))) : 1), sy = top + ph * 0.5;
    if (seal > 0) { ctx.save(); ctx.globalAlpha *= seal; ctx.beginPath(); ctx.moveTo(middle, sy - big * 1.35); ctx.lineTo(middle + big, sy); ctx.lineTo(middle, sy + big * 1.35); ctx.lineTo(middle - big, sy); ctx.closePath(); ctx.lineJoin = 'round'; ctx.strokeStyle = '#2a1003'; ctx.lineWidth = 4; ctx.stroke(); const gilt = ctx.createLinearGradient(middle - big, sy - big, middle + big, sy + big); gilt.addColorStop(0, '#fff0b8'); gilt.addColorStop(0.5, '#e8b645'); gilt.addColorStop(1, '#a06a16'); ctx.fillStyle = gilt; ctx.fill(); ctx.strokeStyle = '#ffe9a6'; ctx.lineWidth = 1; ctx.stroke(); ctx.beginPath(); ctx.moveTo(middle, sy - big * 0.7); ctx.lineTo(middle + big * 0.52, sy); ctx.lineTo(middle, sy + big * 0.7); ctx.lineTo(middle - big * 0.52, sy); ctx.closePath(); ctx.fillStyle = '#6a24b0'; ctx.fill(); ctx.restore(); }
    // letters getting away from it, all the while
    ctx.lineCap = 'round'; for (const f of flecks) {
      const s = ((t - 0.6 - f.late * 0.9) / 1.1); if (s <= 0 || s >= 1) continue; const lift = s * f.up * width * 0.3;
      ctx.save(); ctx.globalAlpha *= Math.sin(Math.PI * s) * 0.85; ctx.strokeStyle = f.gold ? '#ffd874' : '#c78bff'; ctx.lineWidth = 1.3 * f.s; rune(ctx, runes[f.n % runes.length], middle + f.x * pw * 0.8 + Math.sin(f.sway + s * 4) * width * 0.02, top + ph * 0.2 - lift, width * 0.024 * f.s); ctx.restore();
    }
    ctx.restore(); ctx.globalAlpha = 1;
  } };
}

const NAMES = { chivalry: 'Spells & Chivalry', sunder: 'Sunder All That Rusts', vortex: 'Blister Ballet', one_hit_of_wonders: 'All-Natural Disaster', disasterpiece: 'Disasterpiece', champion: 'Paragone' };
export const hasNameArt = (id) => id in NAMES;

/** An ultimate's name as a little film: { height, seconds, at(ctx, t) }, drawn from its own top left corner. */
export function composeName(id, { width, dpr = 1, element = 'fire', make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }) }) {
  if (BANNERS[id]) return banner(width, make, dpr, () => make(8, 8).getContext('2d'), BANNERS[id]);
  if (id === 'champion') return tome(width, make, dpr, () => make(8, 8).getContext('2d'));
  if (id === 'vortex') return ballet(width, make, dpr, element, () => make(8, 8).getContext('2d'));
  if (id === 'disasterpiece') return disasterpiece(width, make, dpr); // (scene(ctx, { since, beats, lights, breaks }) in place of at(ctx, t): it goes by his clock)
  return (id === 'sunder' ? sunder : disaster)(width, make, dpr);
}

// room about the letters, for what flies off them (CSS pixels): [left and right, above, below]. (A Disasterpiece's goes
// all over the glass, as far as it is wide itself.) Rock has a way to fall.
const ROOM = { chivalry: [56, 56, 48], champion: [30, 90, 16], sunder: [40, 64, 190], one_hit_of_wonders: [70, 64, 190], vortex: [130, 84, 84] };

/** The one name on screen: `show` it, `clear` it. Its place is CSS's (ultimateNames.css); its size is read from there. */
export function createUltimateName(root) {
  const host = document.createElement('div'); host.className = 'ultimate-name'; host.hidden = true;
  host.innerHTML = '<canvas aria-hidden="true"></canvas><span class="name"></span><small></small>'; root.prepend(host); // (first, so it lies under the subtitles and the tiles)
  const [canvas, name, small] = host.children, kept = new Map(); let frame = 0, timer = 0;
  const clear = () => { cancelAnimationFrame(frame); clearTimeout(timer); host.hidden = true; host.classList.remove('leaving', 'yielding'); };
  const film = (id, element) => {
    if (host.hidden) host.dataset.name = id;
    const width = Math.round(Number.parseFloat(getComputedStyle(host).getPropertyValue('--name-width'))) || 260, dpr = Math.min(id === 'disasterpiece' ? 1.5 : 2, globalThis.devicePixelRatio || 1), key = [id, id === 'vortex' ? element : '', width, dpr].join(':');
    if (!kept.has(key)) { if (kept.size > 3) kept.clear(); kept.set(key, { ...composeName(id, { width, dpr, element }), width, dpr }); }
    return kept.get(key);
  };
  return {
    host, clear,
    /** Something else has to be said there now: out of its way. */
    yield() { if (!host.hidden) host.classList.add('yielding'); },
    /** Cut the letters ahead of time, so that the moment itself costs nothing. */
    ready(id, element = 'fire') { if (hasNameArt(id)) film(id, element); },
    show(id, { element = 'fire', hint = '', scene = null, clock = null } = {}) {
      if (!hasNameArt(id) || (id === 'disasterpiece' && !scene)) return false;
      clear(); host.dataset.name = id; name.textContent = NAMES[id]; small.textContent = hint; host.hidden = false;
      const reel = film(id, element), [side, above, below] = ROOM[id] ?? [0.62, 0.6, 0.2].map((k) => Math.round(k * reel.width)), still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      canvas.width = (reel.width + side * 2) * reel.dpr; canvas.height = (reel.height + above + below) * reel.dpr;
      Object.assign(canvas.style, { width: `${reel.width + side * 2}px`, height: `${reel.height + above + below}px`, margin: `${-above}px ${-side}px ${-below}px` });
      const ctx = canvas.getContext('2d'), paint = (t) => { ctx.setTransform(reel.dpr, 0, 0, reel.dpr, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.translate(side, above); reel.at(ctx, t); };
      if (scene) { // (his clock; and stopped short, it goes with him)
        let begun = false; const from = performance.now(), step = () => {
          const now = scene(); if (!now && (begun || performance.now() - from > 600)) { clear(); return; }
          if (now) { begun = true; ctx.setTransform(reel.dpr, 0, 0, reel.dpr, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.translate(side, above); reel.scene(ctx, now, still); }
          frame = requestAnimationFrame(step);
        };
        step(); return true;
      }
      // (his scene's clock: seconds since it was begun, or null when he is no longer in it)
      if (clock) {
        const asked = performance.now(); let begun = false; host.hidden = true; const step = () => {
          const since = clock(), t = since === null ? null : tomeTime(since); if (since === null ? begun || performance.now() - asked > 700 : t >= reel.seconds) { clear(); return; }
          if (since !== null) { begun = true; host.hidden = t < 0; if (t >= 0) paint(still ? 1.7 : t); }
          frame = requestAnimationFrame(step);
        };
        step(); return true;
      }
      // (motion turned down: it stands there whole, and fades)
      if (still) { paint({ sunder: 0.38, chivalry: 1.4, champion: 1.7 }[id] ?? 0.8); timer = setTimeout(() => { host.classList.add('leaving'); timer = setTimeout(clear, 260); }, 900); return true; }
      const began = performance.now(), step = () => { const t = (performance.now() - began) / 1000; if (t >= reel.seconds) { clear(); return; } paint(t); host.classList.toggle('leaving', t > reel.seconds - (id === 'champion' ? 0.12 : BANNERS[id] ? 0.35 : 0.65)); frame = requestAnimationFrame(step); };
      step();
      return true;
    },
  };
}
