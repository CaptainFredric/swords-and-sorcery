import {REGALIA,bladeFrame} from '../../shared/src/regalia.mjs';
// The first of each thing a champion of Stabborn does (shared/src/champion.mjs CHAMPION_FIRSTS), as it is performed: his
// body in it, for everybody; and where he himself watches it from. All in his own frame (he faces -z, his right is +x), as
// championFilm.mjs has it.
import { championOf, CHAMPION_FIRSTS } from '../../shared/src/champion.mjs';
import { REST, held, inWorld, layOver, shotAlong, swordAlong } from './championFilm.mjs';
import { hand } from './disasterpieceFilm.mjs';

const clamp01 = (t) => Math.max(0, Math.min(1, t)), smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); }, bump = (t, a, b) => Math.sin(Math.PI * clamp01((t - a) / (b - a)));
// seconds, where the wrist is, which way the blade points, which way its edge leads
const SWORD = Object.freeze({
  jump: [
    [0,[.44,.94,-.23],[.76,.28,-.6],[0,1,0]],
    [.22,[.43,1.46,-.31],[.45,.79,-.43],[1,0,0]],
    [.52,[.28,1.94,-.18],[.13,.98,-.11],[1,0,0]],
    [.78,[.62,1.42,-.29],[.86,.45,-.24],[0,1,0]],
  ],
  // drawn right back over his shoulder, and across him from one side to the other with all of him behind it
  attack: [[0, [0.38, 1.0, -0.2], [0.2, 0.5, -0.84], [0, 0.86, 0.5]], [0.14, [0.52, 1.3, 0.1], [0.5, 0.6, 0.6], [0.6, -0.8, 0.3]], [0.26, [0.6, 1.34, 0.12], [0.82, 0.3, 0.48], [0.5, 0, -0.86]], [0.34, [0.5, 1.2, -0.42], [0.86, 0.06, -0.5], [-0.5, 0, -0.86]], [0.4, [0.12, 1.12, -0.66], [0.1, 0, -1], [-1, 0, -0.1]],
    [0.47, [-0.3, 1.04, -0.46], [-0.86, -0.1, -0.5], [-0.5, 0, 0.86]], [0.6, [-0.44, 1.0, -0.12], [-0.7, 0.05, 0.7], [0.7, 0, 0.7]], [CHAMPION_FIRSTS.attack.free, [-0.3, 1.02, -0.26], [-0.6, 0.5, -0.4], [-0.5, 0, 0.8]]],
  // laid along the ground behind him as he goes, and let trail
  dash: [[0, [0.42, 0.98, -0.1], [0.5, 0, -0.86], [0, 1, 0]], [0.08, [0.5, 1.1, 0.12], [0.55, 0.05, 0.83], [0.8, 0, -0.5]], [0.2, [0.52, 1.14, -0.1], [0.95, 0.05, 0.3], [0.3, 0, -0.95]], [0.36, [-0.1, 1.06, -0.6], [-0.7, 0, -0.7], [-0.7, 0, 0.7]], [0.52, [-0.4, 0.98, -0.2], [-0.8, -0.05, 0.6], [0.6, 0, 0.8]], [CHAMPION_FIRSTS.dash.free, [-0.1, 1.0, -0.34], [-0.4, 0.5, -0.6], [-0.5, 0, 0.8]]],
  // stood up before him, his other hand drawn up the flat of it; and thrown forward, and what was on it goes
  spell: [[0, [0.36, 1.0, -0.24], [0.1, 0.6, -0.8], [0, 0.8, 0.6]], [0.14, [0.14, 1.06, -0.44], [-0.08, 0.99, -0.05], [-1, 0, 0]], [0.32, [0.16, 1.14, -0.4], [-0.02, 0.98, 0.14], [0, -0.14, -0.98]], [0.4, [0.24, 1.44, -0.16], [0.1, 0.72, 0.68], [0, 0.6, -0.7]], [0.47, [0.18, 1.28, -0.62], [0, 0.12, -0.99], [0, -1, -0.1]], [0.62, [0.2, 1.1, -0.62], [0, -0.16, -0.98], [0, -1, 0.1]], [CHAMPION_FIRSTS.spell.free, [0.32, 1.0, -0.36], [0.06, 0.3, -0.95], [0, -1, -0.3]]],
  // Meet the incoming line with the book, then draw the point back to thrust.
  riposte: [
    [0, [0.36, 1.05, -0.24], [0.1, 0.6, -0.8], [0, 0.8, 0.6]],
    [0.19, [0.04, 1.17, -0.53], [-0.58, 0.75, -0.32], [-0.8, -0.6, 0]],
    [0.33, [0.38, 1.18, -0.32], [-0.27, 0.23, -0.94], [0, 1, 0.25]],
    [0.42, [0.42, 1.2, -0.3], [-0.18, 0.1, -0.98], [0, 1, 0.1]],
  ],
  // Sight along the edge and cock it over the throwing shoulder.
  throw: [
    [0, [0.36, 1.05, -0.24], [0.1, 0.6, -0.8], [0, 0.8, 0.6]],
    [0.16, [0.32, 1.42, -0.5], [-0.12, 0.08, -0.99], [0, 1, 0.08]],
    [0.31, [0.47, 1.63, -0.12], [0.1, 0.87, -0.47], [0, 0.47, 0.87]],
    [0.42, [0.47, 1.58, 0.08], [0.12, 0.88, 0.46], [0, -0.46, 0.88]],
  ],
  // whirled once over his head
  technique: [[0, [0.36, 1.05, -0.24], [0.1, 0.6, -0.8], [0, 0.8, 0.6]], [0.1, [0.44, 1.5, 0.02], [0.8, 0.5, 0.3], [0.3, 0, -0.95]], [0.18, [0.2, 1.84, 0.04], [0.1, 0.45, 0.9], [1, 0, -0.1]], [0.25, [0.06, 1.88, -0.04], [-0.9, 0.4, 0.1], [0.1, 0, 1]], [0.32, [0.16, 1.84, -0.12], [-0.1, 0.45, -0.9], [-1, 0, 0.1]], [CHAMPION_FIRSTS.technique.free, [0.34, 1.62, -0.1], [0.3, 0.9, -0.1], [0.3, 0, -0.95]]],
  // raised high above the head in twinkle hover, then driven straight downward into the earth
  plunge: [[0, [0.22, 1.55, -0.12], [0, 0.96, -0.25], [0, 0, -1]], [0.69, [0.12, 1.85, -0.08], [0, 0.99, -0.1], [0, 0, -1]], [0.85, [0.08, 1.32, -0.34], [0, -0.92, -0.38], [0, 0, -1]], [1.05, [0.12, 0.48, -0.46], [0, -0.98, -0.18], [0, 0, -1]], [CHAMPION_FIRSTS.plunge.free, [0.32, 0.98, -0.34], [0.08, 0.25, -0.96], [0, -1, 0]]],
});
const AWAY = hand([-0.5, -0.12, 0.06], [-0.8, -0.3, 0.4], [0.3, -0.6, 0.7]), HILT = hand([-0.02, -0.08, -0.44], [0.25, 0.95, -0.1], [1, 0, 0.2]), POINT = hand([-0.04, 0.42, -0.42], [0.2, 0.97, 0.05], [1, 0, 0.2]), CAST = hand([-0.34, 0.1, -0.5], [-0.2, 0.35, -0.9], [0.2, 0.9, 0.3]);

/** What he is doing, that far into it (as championFilm.mjs performanceAt). */
export function actAt(kind, since, technique) {
  if (kind==='sprint') return actAt('dash',.13+.32*clamp01(since/CHAMPION_FIRSTS.sprint.enter));
  if (kind==='guard') {
    if(since<.38){
      const pose=actAt('plunge',.84+since);
      const u=smooth((since-.22)/.16);
      pose.sword.aim=[u,-1+1.3*u,-.12*(1-u)];
      pose.sword.wrist=pose.sword.wrist.map((x,i)=>x+([.54,1.25,-.34][i]-x)*u);
      return pose;
    }
    const theta = (since-.38)*16;
    const pose = actAt('dash',.16);
    pose.sword.wrist = [.54*Math.cos(theta),1.25+.22*Math.sin(theta),-.34];
    pose.sword.aim = [Math.cos(theta),.3*Math.cos(theta),-Math.sin(theta)];
    pose.twist = Math.sin(theta)*1.2;
    return pose;
  }
  const track = kind === 'technique' ? SWORD[technique] ?? SWORD.technique : SWORD[kind];
  const sword = swordAlong(track, since), still = { twist: 0, ahead: 0, bow: 0, tall: 0, wide: 0, trail: 0, crouch: 0, fist: 0, other: REST, sword };
  if (kind === 'jump') {
    const up = smooth(since/.33);
    return {...still, tall:.26*up, trail:.88*up, twist:-.33*up, other:held(REST,AWAY,up)};
  }
  if (kind === 'attack') { const back = smooth(since / 0.22) * (1 - smooth((since - 0.26) / 0.16)), over = smooth((since - 0.28) / 0.16) * (1 - 0.5 * smooth((since - 0.55) / 0.3)); return { ...still, twist: -0.85 * back + 0.8 * over, bow: 0.12 * back + 0.2 * over, wide: 0.2 * Math.max(back, over), crouch: 0.16 * back + 0.3 * over, other: held(REST, AWAY, Math.max(back * 0.7, over)) }; }
  if (kind === 'dash') { const low = smooth(since / 0.07) * (1 - smooth((since - 0.45) / 0.3)); return { ...still, twist: -0.5 * low * (1 - smooth((since - 0.2) / 0.2)) + 0.6 * smooth((since - 0.22) / 0.16) * (1 - smooth((since - 0.55) / 0.22)), bow: 0.42 * low, crouch: 0.34 * low, wide: 0.12 * low, trail: 0.5 * low, other: held(REST, AWAY, low) }; }
  if (kind === 'spell') { const up = smooth(since / 0.12), drawn = smooth((since - 0.12) / 0.2), thrown = smooth((since - 0.38) / 0.09); return { ...still, twist: -0.25 * up * (1 - thrown) + 0.3 * thrown * (1 - 0.6 * smooth((since - 0.6) / 0.25)), tall: 0.12 * drawn * (1 - thrown), bow: 0.1 * up * (1 - drawn) + 0.24 * thrown * (1 - smooth((since - 0.6) / 0.25)), wide: 0.12 * up, crouch: 0.2 * thrown * (1 - 0.6 * smooth((since - 0.6) / 0.25)), other: thrown > 0 ? held(held(HILT, POINT, drawn), CAST, thrown) : held(held(REST, HILT, up), POINT, drawn) }; }
  if (kind === 'plunge') {
    const hover = 1 - smooth((since - 0.71) / 0.16), slam = smooth((since - 0.93) / 0.12) * (1 - 0.5 * smooth((since - 1.12) / 0.32));
    return { ...still, bow: -0.18 * hover + 0.48 * slam, crouch: 0.46 * slam, tall: 0.22 * hover, wide: 0.2 * hover + 0.12 * slam, other: held(REST, AWAY, Math.max(hover, slam)) };
  }
  if (technique === 'riposte' || technique === 'throw') {
    const guard = technique === 'riposte', set = smooth(since / 0.26);
    return { ...still, twist: (guard ? 0.42 : -0.56) * set, wide: 0.18 * set,
      crouch: (guard ? 0.24 : 0.09) * set, other: held(REST, guard ? HILT : CAST, set) };
  }
  const up = smooth(since / 0.2); return { ...still, twist: 0.3 * Math.sin(since / 0.42 * Math.PI * 2) * up, tall: 0.1 * up, crouch: 0.2 * bump(since, 0, 0.2) + 0.12 * bump(since, 0.3, 0.46), wide: 0.12 * up, other: held(REST, AWAY, up) };
}
/** That laid over whatever his body was to do. act: championAct(). */
export function actPose(plan, act) {
  const { free } = CHAMPION_FIRSTS[act.kind], ends = act.kind === 'technique' ? 0.04 : 0.16;
  if(act.returning){
    const pose=actAt('dash',.36);
    const u=smooth((act.since-.08)/.21);
    pose.sword.wrist=[.56-.92*u,1.54-.64*u,-.44];
    pose.sword.aim=[.77-1.6*u,.64-1.03*u,-.62];
    pose.twist=.76-1.45*u;
    layOver(plan,pose,1-smooth((act.since-.23)/.14),act.since);
    return;
  }
  if(act.kind==='spell' && act.since>=REGALIA.project) {
    const t=act.since,p=actAt('spell',.5),f=bladeFrame(act,t);
    // Cross the centre of the corridor at each contact, then brace for the lift.
    const cut=Math.sin((t-REGALIA.strikes[0])*Math.PI/REGALIA.interval)
      * smooth((t-REGALIA.project)/.07) * (1-smooth((t-REGALIA.gather+.07)/.13));
    p.sword.wrist=[.37+.46*cut,1.22+.18*cut,-.4];
    p.sword.aim=[cut*.75,Math.sin(f.elevation),-Math.cos(f.elevation)];
    p.twist=.68*cut;
    layOver(plan,p,1-smooth((t-free+.18)/.18),t);
    return;
  }
  layOver(plan, actAt(act.kind, act.since, act.technique), smooth(act.since / 0.07) * (1 - smooth((act.since - free + ends) / ends)), 0.4 + act.since * 0.3);
}

// --- where he watches it from ----------------------------------------------------------------------------------------
// round him: [seconds, angle (0 before him, 90 at his right hand, 180 behind), how far, how high, the height it looks at, how far behind his middle, fov]
const SHOTS = Object.freeze({
  // Keep the cut broadside, with space for the crescent to leave frame.
  attack: [[0, 72, 3.2, 0.57, 1.14, -0.2, 48], [0.38, 92, 3.85, 1.12, 1.1, -0.98, 52], [0.84, 116, 4.3, 2.5, 1, -1.1, 55], [1.24, 137, 4.8, 2.7, 1, -1.7, 58]],
  // Chase down the causeway from behind the sword shoulder.
  dash: [[0, 171, 3.55, 1.88, 1.25, -1.6, 54], [.34, 177, 4, 1.55, 1.26, -2.5, 65], [.65, 171, 3.4, 1.94, 1.15, -1.4, 54], [.78, 171, 3.4, 1.94, 1.15, -1.4, 54]],
  riposte: [[0, -54, 3.35, 0.72, 1.36, -0.22, 51], [0.42, -82, 4.4, 1.3, 1.22, -1.33, 53], [1, -95, 4.6, 1.4, 1.1, -1.8, 54]],
  whirl: [[0, 127, 4.6, 4.5, 1.1, 0, 57], [0.42, 145, 3.35, 7.3, 0.7, 0, 61], [1.25, 154, 3, 8, 0.55, 0, 62]],
  throw: [[0, -128, 3.75, 1.04, 1.28, -0.65, 52], [0.42, -147, 3.55, 1.66, 1.2, -2.6, 50], [1, -154, 3.45, 1.84, 1.18, -4, 49]],
});

// Continue the same shot across the handoff to the live Technique.
// Repeated revolutions don't restart the film or hold the controls.
export function exemplifyShot(player, now, act, previous) {
  if (act) return act.kind === 'plunge' && act.since >= CHAMPION_FIRSTS.plunge.cut ? null : act;
  const action = player?.swordTechnique;
  if (!action?.exemplified || !championOf(player)) return null;
  const start = action.initialStartedAt ?? action.startedAt;
  if(action.id==="whirl_wind" && now-start>.24)return null;
  const since = now - start + CHAMPION_FIRSTS.technique.blow;
  if (since >= 1.35) return null;
  const technique = { rigid_riposte: 'riposte', whirl_wind: 'whirl', to_the_point: 'throw' }[action.id];
  return { kind: 'technique', technique, since, yaw: previous?.kind === 'technique' ? previous.yaw : player.yaw };
}

export function actCamera(act, { calm = false } = {}) {
  if (act.kind === 'spell') {
    // Stay above the sword shoulder. Follow the aim, never the quarter-turn itself.
    const pitch = act.pitch ?? 0;
    const lift = calm ? 0 : smooth((act.since - REGALIA.gather) / .32)
      * (1 - smooth((act.since - REGALIA.cut - .09) / .32));
    // A short impulse in the shot itself. Ordinary helm kick is overridden here.
    const age = act.since - REGALIA.lift;
    const kick = calm || age < 0 ? 0 : (1 - clamp01(age / .25)) ** 2;
    return { at: [2.35, Math.max(1.55, 4.1 - 4 * Math.sin(pitch)) - .5 * lift, 4.35],
      look: [.35 + .085 * kick * Math.sin(57 * age),
        1.28 + 4 * Math.sin(pitch) + 1.8 * lift + .21 * kick * Math.sin(76 * age), -3.9],
      fov: 61, from: 0, rearOnly: true };
  }
  if (act.kind === 'sprint' && act.since<CHAMPION_FIRSTS.sprint.enter) return {at:[1.6,2,3],look:[0,1,-1],fov:65,from:0};
  if (act.kind === 'sprint') return {at:[0,1.64,.04],look:[0,1.6,-6],fov:72,from:0};
  if (act.kind === 'guard') {
    const rise=calm ? 1 : smooth(act.since/.46);
    return {at:[0,4+10*rise,5-4.95*rise],look:[0,0,0],fov:60,from:1};
  }
  if (act.kind === 'jump') {
    const t = clamp01(act.since/CHAMPION_FIRSTS.jump.free);
    const height = CHAMPION_FIRSTS.jump.height;
    const rise=calm ? .7 : smooth(t);
    return {at:[2,7+13*rise,4+2*rise],groundAnchored:true,
      look:[1.9*rise,height*t*(2-t)+rise,1.35*rise],fov:calm?63:48+19*rise,from:0};
  }
  if (act.kind === 'plunge') {
    const p = CHAMPION_FIRSTS.plunge, height = (act.hoverY ?? p.minHeight) - (act.groundY ?? 0);
    const tilt = calm ? Number(act.since >= p.find) : smooth((act.since - p.find) / 0.28);
    const fall = clamp01((act.since - p.twinkle) / (p.drop - p.twinkle));
    const target = calm ? height * 0.46 + 0.7 : height * (1 - fall ** 2) + 0.95;
    return { at: [0, 0.21, Math.max(3, height * 0.75)], look: [0, 0.21 + (target - 0.21) * tilt, 0],
      fov: calm ? 78 : 58, from: 0, groundAnchored: true };
  }
  const keys = act.kind === 'technique' ? SHOTS[act.technique] ?? SHOTS.riposte : SHOTS[act.kind];
  return { ...shotAlong(keys, calm ? 0.42 : act.since), from: 0 };
}

// Check the lens edges too, so a clear centre ray cannot graze a wall.
export function clearActAngle(shot, base, yaw, reach) {
  const heart = [base.x, base.y + (shot.groundAnchored ? 0.35 : 1.3), base.z];
  const [x, y, z] = shot.at, low = Math.min(y, 1.15);
  const angles = shot.rearOnly
    ? [shot.at, [x, low, z], [0, low, 2], [1.8, low, .44], [-1.8, low, .44], [0, low, .35]]
    : [shot.at, [-x, low, Math.abs(z)<1.6 ? -2.4 : -z], [2.2, low, 0], [-2.2, low, 0], [0, low, 1.7], [0, low, -1.7]];
  for (const angle of angles) {
    const point = inWorld(angle, base, yaw);
    if (reach(heart, point) < 1) continue;
    const clear = [0, 1, 2].every(axis => [-0.13, 0.13].every(offset => {
      const rim = [...point];
      rim[axis] += offset;
      return reach(point, rim) >= 1;
    }));
    if (clear) return point;
  }
  return null;
}

// Each beat sweeps from the right shoulder across the chest. The body
// turns through the three sectors while the feet keep their locomotion.
const FLOURISH = [
  [0,[.56,1.36,-.2],[.96,.08,-.26],[0,1,0]],
  [.075,[.1,1.14,-.56],[0,-.13,-1],[0,1,0]],
  [.15,[-.4,1.13,-.34],[-.94,-.16,-.3],[0,1,0]],
  [.215,[.3,1.59,-.12],[.36,.91,-.15],[1,0,0]],
  [.2475,[.56,1.36,-.2],[.96,.08,-.26],[0,1,0]],
];
export function flourish(plan, age) {
  const arms={motion:{}}, phase=age/.2475, beat=phase%1;
  layOver(arms,{...actAt('dash',0),sword:swordAlong(FLOURISH,beat*.2475)},1);
  plan.motion.solve=arms.motion.solve;
  plan.motion.extra.push({bone:'spine',axis:[0,1,0],angle:Math.sin(phase*2*Math.PI)*.72},
    {bone:'spine',axis:[0,0,1],angle:-.23*Math.sin(phase*Math.PI)});
}
