// Camera shots for the menu, in Castleward world space. The Spellblade stands on the north green at (-1, 0, 5.5); the
// gatehouse and keep rise behind him. Looking north, +x (east) is on the left of the screen; each camera aims about
// 17 degrees east of him so he stands on the right third, clear of the menu banner. Pure (no three.js) so shots can be tested.

function shot(camera, target, fov) {
  return Object.freeze({ camera: Object.freeze(camera), target: Object.freeze(target), fov });
}

export const MENU_SHOTS = Object.freeze({
  // establishing: high over the town, before settling on the Spellblade
  intro: shot([13, 9, -8], [0.5, 3.5, 12], 46),
  // the front door: the Spellblade on the right third, the gate and keep behind the menu banner
  main: shot([1.4, 1.35, -0.8], [0.35, 3.1, 13.66], 42),
  solo: shot([0.8, 1.4, 1.2], [-0.35, 2.0, 12.14], 38),
  private: shot([1.6, 1.1, 0.2], [-0.39, 5.8, 16.08], 42),
  how: shot([-4.6, 1.6, 0.2], [2.38, 1.7, 5.88], 38),
  lobby: shot([0.6, 2.4, -2.4], [2.15, 3.0, 13.52], 44),
  // the Armory: close on the Spellblade and the spell in his palm, still on the right third
  armory: shot([0.9, 1.55, 1.6], [-0.55, 1.3, 7.42], 40),
  // Centered Spellblade for the redesigned character-centered Armory
  armoryCenter: shot([0.2, 1.45, 1.5], [-1.0, 0.95, 5.5], 38),
  // Breakthrough deployment banner: wider view framing the Spellblade angled toward battle plan
  breakthrough: shot([2.1, 1.4, -0.4], [0.1, 2.9, 13.0], 43),
  // Connected Siege Workshop in the engineering courtyard (clear of tourney fence pillars)
  siege: shot([20.2, 2.45, -2.1], [14, 1.0, 0], 45),
  // Heraldry Chamber framing the Spellblade and his back banner / cape
  heraldry: shot([0.65, 1.45, 1.6], [-0.62, 0.95, 5.5], 38),
});

const SCREEN_SHOTS = Object.freeze({
  MAIN_MENU: 'main',
  SIEGE_BLADES_MENU: 'breakthrough',
  BREAKTHROUGH_MENU: 'breakthrough',
  SOLO_MENU: 'solo',
  ROOMS_MENU: 'lobby',
  PRIVATE_MENU: 'private',
  HOW_TO_PLAY: 'how',
  LOBBY: 'lobby',
  ARMORY: 'armoryCenter',
  SIEGE_WORKSHOP: 'siege',
  HERALDRY_CHAMBER: 'heraldry',
});

/** The shot for a screen id (or a shot name); anything unknown gets the front door. */
export function menuShotFor(name) {
  return MENU_SHOTS[SCREEN_SHOTS[name] ?? name] ?? MENU_SHOTS.main;
}

/**
 * Whether the camera has arrived at one of the menu's shots: { to (the shot it is going to), duration, elapsed }. Never
 * while it still holds the establishing shot it opens on: the Spellblade's round begins from the front door's shot
 * (which it keeps as its home), so it must not begin before the camera has come down to it. (Begun from the
 * establishing shot, the round took that for home, and the camera went out, in and out again as the menu opened.)
 */
export function shotSettled({ to, duration, elapsed }) {
  return to !== MENU_SHOTS.intro && (duration === 0 || elapsed >= duration);
}

// ease in and out (no jolt at either end of a camera move)
export function easeShot(u) {
  const t = Math.max(0, Math.min(1, u));
  return t * t * t * (t * (6 * t - 15) + 10);
}

export function lerpShot(a, b, t) {
  const mix = (x, y) => x * (1 - t) + y * t;
  return {
    camera: a.camera.map((value, i) => mix(value, b.camera[i])),
    target: a.target.map((value, i) => mix(value, b.target[i])),
    fov: mix(a.fov, b.fov),
  };
}

/**
 * The same shot turned level about its camera so that `subject` ([x, y, z]) stands `share` of the way across the screen
 * (0.5: the middle): the front door's own shots set him on the right third, clear of the banner; with the banner drawn
 * aside (Observation View) he is given the middle of the stage. aspect, fov: the screen's.
 */
export function aimAt(shot, subject, { share = 0.5, aspect = 16 / 9 } = {}) {
  const [cx, , cz] = shot.camera;
  const look = [shot.target[0] - cx, shot.target[2] - cz];
  const length = Math.hypot(look[0], look[1]);
  const to = [subject[0] - cx, subject[2] - cz];
  if (length < 1e-6 || Math.hypot(to[0], to[1]) < 1e-6) return shot;
  // the subject's bearing from the look (positive: to the right of it, as the screen shows it), and the bearing it
  // wants for `share` of the way across
  const across = to[0] * -look[1] / length + to[1] * look[0] / length;
  const along = to[0] * look[0] / length + to[1] * look[1] / length;
  if (along <= 0) return shot;
  const spread = Math.tan((shot.fov * Math.PI) / 360) * aspect;
  const turn = Math.atan2(across, along) - Math.atan((share * 2 - 1) * spread);
  // (turned toward the subject: right of the look is (-z, x), so a positive turn here is a turn to the right)
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const turned = [look[0] * c - look[1] * s, look[0] * s + look[1] * c];
  return { camera: [...shot.camera], target: [cx + turned[0], shot.target[1], cz + turned[1]], fov: shot.fov };
}

/**
 * The shot with him standing in a gap: `share` of the way across and no wider than `room` of the screen's width (both
 * banners up, he stands between them). Too narrow a gap and the camera steps back along its own line until he fits.
 */
const KNIGHT_WIDTH = 1.3; // metres, his sword at his side
export function standIn(shot, subject, { share = 0.5, room = 1, aspect = 16 / 9 } = {}) {
  const spread = 2 * Math.tan((shot.fov * Math.PI) / 360) * aspect;
  const away = [shot.camera[0] - subject[0], shot.camera[2] - subject[2]];
  const distance = Math.hypot(away[0], away[1]);
  const wanted = Math.min(distance * 1.8, KNIGHT_WIDTH / (spread * room));
  if (!(distance > 0) || wanted <= distance) return aimAt(shot, subject, { share, aspect });
  const back = (wanted - distance) / distance;
  const move = [away[0] * back, away[1] * back];
  return aimAt({ ...shot, camera: [shot.camera[0] + move[0], shot.camera[1], shot.camera[2] + move[1]],
    target: [shot.target[0] + move[0], shot.target[1], shot.target[2] + move[1]] }, subject, { share, aspect });
}

export function menuMoveSeconds(from, to) {
  return Math.hypot(...from.camera.map((v,i)=>v-to.camera[i])) > 4 ? 1.05 : .85;
}

// Interruptions start from the shot currently being presented.
export function menuTransition(from, to, seconds, reducedMotion = false) {
  const duration = Number.isFinite(seconds) ? Math.max(.01, seconds) : menuMoveSeconds(from, to);
  return { from, to, duration: reducedMotion ? .01 : duration, elapsed: 0 };
}

// Fit all eight corners in a reserved preview at the shot's vertical FOV.
// Bounds use the same world metres as the authored character and machines.
export function fitMenuSubject(shot, { min, max, points = null, back: from = null, fov = shot.fov }, aspect, padding = 1.16) {
  const target = min.map((v, i) => (v + max[i]) / 2);
  const normalized = v => { const n = Math.hypot(...v); return v.map(x => x / n); };
  const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
  // (seen from the shot's own side, unless the subject says which)
  const back = normalized(from ?? shot.camera.map((v, i) => v - shot.target[i]));
  const right = normalized([back[2], 0, -back[0]]);
  const up = [back[1] * right[2], back[2] * right[0] - back[0] * right[2], -back[1] * right[0]];
  const rise = Math.tan(fov * Math.PI / 360);
  // (its own corners if it says so: a long subject lying across the axes fills far more of a box than it needs)
  const corners = points ?? [min[0], max[0]].flatMap((x) => [min[1], max[1]].flatMap((y) => [[x, y, min[2]], [x, y, max[2]]]));
  const fit = () => {
    let distance = .5;
    for (const corner of corners) {
      const p = corner.map((v, i) => v - target[i]);
      const spread = Math.max(Math.abs(dot(p, right)) / Math.max(.1, aspect), Math.abs(dot(p, up)));
      distance = Math.max(distance, dot(p, back) + padding * spread / rise);
    }
    return distance;
  };
  let distance = fit();
  // seen from near, a long subject's middle is not the middle of the picture: aim where its corners sit evenly about
  for (let pass = 0; points && pass < 6; pass += 1) {
    for (const axis of [right, up]) {
      const seen = corners.map((corner) => { const p = corner.map((v, i) => v - target[i]); return dot(p, axis) / (distance - dot(p, back)); });
      const off = (Math.min(...seen) + Math.max(...seen)) / 2 * distance;
      for (let i = 0; i < 3; i += 1) target[i] += off * axis[i];
    }
    distance = fit();
  }
  return { camera: target.map((v, i) => v + distance * back[i]), target, fov };
}
