// The first of each thing a champion of Stabborn does (shared/src/champion.mjs CHAMPION_FIRSTS), as it is performed: his
// body in it, for everybody; and where he himself watches it from. All in his own frame (he faces -z, his right is +x), as
// championFilm.mjs has it.
import { CHAMPION_FIRSTS } from '../../shared/src/champion.mjs';
import { BEHIND, REST, goingHome, held, layOver, shotAlong, swordAlong } from './championFilm.mjs';
import { hand } from './disasterpieceFilm.mjs';

const clamp01 = (t) => Math.max(0, Math.min(1, t)), smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); }, bump = (t, a, b) => Math.sin(Math.PI * clamp01((t - a) / (b - a)));
// seconds, where the wrist is, which way the blade points, which way its edge leads
const SWORD = Object.freeze({
  // drawn right back over his shoulder, and across him from one side to the other with all of him behind it
  attack: [[0, [0.38, 1.0, -0.2], [0.2, 0.5, -0.84], [0, 0.86, 0.5]], [0.14, [0.52, 1.3, 0.1], [0.5, 0.6, 0.6], [0.6, -0.8, 0.3]], [0.26, [0.6, 1.34, 0.12], [0.82, 0.3, 0.48], [0.5, 0, -0.86]], [0.34, [0.5, 1.2, -0.42], [0.86, 0.06, -0.5], [-0.5, 0, -0.86]], [0.4, [0.12, 1.12, -0.66], [0.1, 0, -1], [-1, 0, -0.1]],
    [0.47, [-0.3, 1.04, -0.46], [-0.86, -0.1, -0.5], [-0.5, 0, 0.86]], [0.6, [-0.44, 1.0, -0.12], [-0.7, 0.05, 0.7], [0.7, 0, 0.7]], [CHAMPION_FIRSTS.attack.free, [-0.3, 1.02, -0.26], [-0.6, 0.5, -0.4], [-0.5, 0, 0.8]]],
  // laid along the ground behind him as he goes, and let trail
  dash: [[0, [0.42, 0.98, -0.1], [0.5, 0, -0.86], [0, 1, 0]], [0.08, [0.5, 1.1, 0.12], [0.55, 0.05, 0.83], [0.8, 0, -0.5]], [0.2, [0.52, 1.14, -0.1], [0.95, 0.05, 0.3], [0.3, 0, -0.95]], [0.36, [-0.1, 1.06, -0.6], [-0.7, 0, -0.7], [-0.7, 0, 0.7]], [0.52, [-0.4, 0.98, -0.2], [-0.8, -0.05, 0.6], [0.6, 0, 0.8]], [CHAMPION_FIRSTS.dash.free, [-0.1, 1.0, -0.34], [-0.4, 0.5, -0.6], [-0.5, 0, 0.8]]],
  // stood up before him, his other hand drawn up the flat of it; and thrown forward, and what was on it goes
  spell: [[0, [0.36, 1.0, -0.24], [0.1, 0.6, -0.8], [0, 0.8, 0.6]], [0.14, [0.14, 1.06, -0.44], [-0.08, 0.99, -0.05], [-1, 0, 0]], [0.32, [0.16, 1.14, -0.4], [-0.02, 0.98, 0.14], [0, -0.14, -0.98]], [0.4, [0.24, 1.44, -0.16], [0.1, 0.72, 0.68], [0, 0.6, -0.7]], [0.47, [0.18, 1.28, -0.62], [0, 0.12, -0.99], [0, -1, -0.1]], [0.62, [0.2, 1.1, -0.62], [0, -0.16, -0.98], [0, -1, 0.1]], [CHAMPION_FIRSTS.spell.free, [0.32, 1.0, -0.36], [0.06, 0.3, -0.95], [0, -1, -0.3]]],
  // whirled once over his head
  technique: [[0, [0.36, 1.05, -0.24], [0.1, 0.6, -0.8], [0, 0.8, 0.6]], [0.1, [0.44, 1.5, 0.02], [0.8, 0.5, 0.3], [0.3, 0, -0.95]], [0.18, [0.2, 1.84, 0.04], [0.1, 0.45, 0.9], [1, 0, -0.1]], [0.25, [0.06, 1.88, -0.04], [-0.9, 0.4, 0.1], [0.1, 0, 1]], [0.32, [0.16, 1.84, -0.12], [-0.1, 0.45, -0.9], [-1, 0, 0.1]], [CHAMPION_FIRSTS.technique.free, [0.34, 1.62, -0.1], [0.3, 0.9, -0.1], [0.3, 0, -0.95]]],
  // raised high above the head in twinkle hover, then driven straight downward into the earth
  plunge: [[0, [0.22, 1.55, -0.12], [0, 0.96, -0.25], [0, 0, -1]], [0.36, [0.12, 1.85, -0.08], [0, 0.99, -0.1], [0, 0, -1]], [0.48, [0.08, 1.32, -0.34], [0, -0.92, -0.38], [0, 0, -1]], [0.64, [0.12, 0.48, -0.46], [0, -0.98, -0.18], [0, 0, -1]], [CHAMPION_FIRSTS.plunge.free, [0.32, 0.98, -0.34], [0.08, 0.25, -0.96], [0, -1, 0]]],
});
const AWAY = hand([-0.5, -0.12, 0.06], [-0.8, -0.3, 0.4], [0.3, -0.6, 0.7]), HILT = hand([-0.02, -0.08, -0.44], [0.25, 0.95, -0.1], [1, 0, 0.2]), POINT = hand([-0.04, 0.42, -0.42], [0.2, 0.97, 0.05], [1, 0, 0.2]), CAST = hand([-0.34, 0.1, -0.5], [-0.2, 0.35, -0.9], [0.2, 0.9, 0.3]);

/** What he is doing, that far into it (as championFilm.mjs performanceAt). */
export function actAt(kind, since) {
  const sword = swordAlong(SWORD[kind], since), still = { twist: 0, ahead: 0, bow: 0, tall: 0, wide: 0, trail: 0, crouch: 0, fist: 0, other: REST, sword };
  if (kind === 'attack') { const back = smooth(since / 0.22) * (1 - smooth((since - 0.26) / 0.16)), over = smooth((since - 0.28) / 0.16) * (1 - 0.5 * smooth((since - 0.55) / 0.3)); return { ...still, twist: -0.85 * back + 0.8 * over, bow: 0.12 * back + 0.2 * over, wide: 0.2 * Math.max(back, over), crouch: 0.16 * back + 0.3 * over, other: held(REST, AWAY, Math.max(back * 0.7, over)) }; }
  if (kind === 'dash') { const low = smooth(since / 0.07) * (1 - smooth((since - 0.45) / 0.3)); return { ...still, twist: -0.5 * low * (1 - smooth((since - 0.2) / 0.2)) + 0.6 * smooth((since - 0.22) / 0.16) * (1 - smooth((since - 0.55) / 0.22)), bow: 0.42 * low, crouch: 0.34 * low, wide: 0.12 * low, trail: 0.5 * low, other: held(REST, AWAY, low) }; }
  if (kind === 'spell') { const up = smooth(since / 0.12), drawn = smooth((since - 0.12) / 0.2), thrown = smooth((since - 0.38) / 0.09); return { ...still, twist: -0.25 * up * (1 - thrown) + 0.3 * thrown * (1 - 0.6 * smooth((since - 0.6) / 0.25)), tall: 0.12 * drawn * (1 - thrown), bow: 0.1 * up * (1 - drawn) + 0.24 * thrown * (1 - smooth((since - 0.6) / 0.25)), wide: 0.12 * up, crouch: 0.2 * thrown * (1 - 0.6 * smooth((since - 0.6) / 0.25)), other: thrown > 0 ? held(held(HILT, POINT, drawn), CAST, thrown) : held(held(REST, HILT, up), POINT, drawn) }; }
  if (kind === 'plunge') {
    const hover = 1 - smooth((since - 0.38) / 0.16), slam = smooth((since - 0.54) / 0.12) * (1 - 0.5 * smooth((since - 0.72) / 0.24));
    return { ...still, bow: -0.18 * hover + 0.48 * slam, crouch: 0.46 * slam, tall: 0.22 * hover, wide: 0.2 * hover + 0.12 * slam, other: held(REST, AWAY, Math.max(hover, slam)) };
  }
  const up = smooth(since / 0.2); return { ...still, twist: 0.3 * Math.sin(since / 0.42 * Math.PI * 2) * up, tall: 0.1 * up, crouch: 0.2 * bump(since, 0, 0.2) + 0.12 * bump(since, 0.3, 0.46), wide: 0.12 * up, other: held(REST, AWAY, up) };
}
/** That laid over whatever his body was to do. act: championAct(). */
export function actPose(plan, act) {
  const { free } = CHAMPION_FIRSTS[act.kind], ends = act.kind === 'technique' ? 0.04 : 0.16;
  layOver(plan, actAt(act.kind, act.since), smooth(act.since / 0.07) * (1 - smooth((act.since - free + ends) / ends)), 0.4 + act.since * 0.3);
}

// --- where he watches it from ----------------------------------------------------------------------------------------
// round him: [seconds, angle (0 before him, 90 at his right hand, 180 behind), how far, how high, the height it looks at, how far behind his middle, fov]
const SHOTS = Object.freeze({
  // low, from before his sword arm; and round behind it in time to see the cut go away from him
  attack: { keys: [[0, 52, 3.0, 0.62, 1.2, -0.05, 48], [0.26, 66, 2.7, 0.7, 1.22, -0.1, 50], [0.44, 118, 3.1, 1.05, 1.2, -0.9, 60], [0.6, 148, 3.6, 1.6, 1.2, -2.0, 64]], home: 0.46 },
  // close on the blade and the hand going up it, past his visor; and, cut to, from behind his shoulder as it is thrown
  spell: { keys: [[0, -34, 2.2, 1.35, 1.5, -0.15, 44], [0.4, -20, 1.9, 1.42, 1.6, -0.15, 42], [0.4, -142, 3.2, 1.45, 1.35, -1.2, 58], [0.7, -156, 3.5, 1.7, 1.3, -2.0, 62]], home: 0.42 },
  // from the ground, up at the blade going round over him; and cut from, into the Technique
  technique: { keys: [[0, 28, 2.5, 0.35, 1.45, 0, 54], [0.42, 62, 2.7, 0.55, 1.6, 0, 56]], home: null },
});
/** The camera of one of them: { at, look, fov, from }, in his frame (from: how much of it is where he began, and not where he is). */
export function actCamera(act, { calm = false } = {}) {
  const { free } = CHAMPION_FIRSTS[act.kind];
  if (act.kind === 'dash') { // (it stands where he was, at his shoulder, and sees him go; and then goes after him)
    const t = clamp01((act.since - 0.17) / (free - 0.2)), after = calm ? (t > 0 ? 1 : 0) : smooth(t);
    return { at: [1.7 + (BEHIND.at[0] - 1.7) * after, 0.85 + (BEHIND.at[1] - 0.85) * after, 1.9 + (BEHIND.at[2] - 1.9) * after], look: [0, 1.1, -0.4 - 2.8 * after], fov: 58 + 14 * bump(act.since, 0, 0.5) + 4 * after, from: 1 - after };
  }
  if (act.kind === 'plunge') {
    // Ground-hugging heroic 3/4 low-angle camera looking UP at him through the twinkle and slam
    // (never a straight-up reverse birdseye view!). All Y coordinates are RELATIVE to base.y = groundY!
    const groundY = Number.isFinite(act.groundY) ? act.groundY : (act.from?.y ?? 0);
    const hoverY = Number.isFinite(act.hoverY) ? act.hoverY : groundY + CHAMPION_FIRSTS.plunge.minHeight;
    const alt = Math.max(2.0, hoverY - groundY);
    const dist = Math.max(3.6, Math.min(8.6, alt * 0.56 + 2.0));
    const sideAngle = (alt < 5.8 ? 52 : 38) * Math.PI / 180;
    const camX = Math.sin(sideAngle) * dist;
    const camZ = Math.cos(sideAngle) * dist;
    const camY = 0.22; // right on the ground looking dramatically up at the descending knight
    const dropT = smooth((act.since - CHAMPION_FIRSTS.plunge.twinkle) / (CHAMPION_FIRSTS.plunge.drop - CHAMPION_FIRSTS.plunge.twinkle));
    const lookY = alt + (1.05 - alt) * dropT;
    const backT = smooth((act.since - 0.76) / Math.max(0.08, free - 0.76));
    const back = calm ? (backT > 0.5 ? 1 : 0) : backT;
    return {
      at: [camX + (BEHIND.at[0] - camX) * back, camY + (BEHIND.at[1] - camY) * back, camZ + (BEHIND.at[2] - camZ) * back],
      look: [0, lookY + (1.25 - lookY) * back, -2.8 * back],
      fov: 58 + 12 * bump(act.since, CHAMPION_FIRSTS.plunge.drop - 0.04, CHAMPION_FIRSTS.plunge.drop + 0.28),
      from: 0,
      groundAnchored: true,
    };
  }
  const { keys, home } = SHOTS[act.kind], shot = shotAlong(keys, act.since, calm ? 0.01 : Infinity); return { ...(home === null ? shot : goingHome(shot, act.since, home, free, calm)), from: 0 };
}
