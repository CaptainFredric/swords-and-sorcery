// Prototype ending cinematics & floating "Z" sleep indicators for Restless Day.
// - 'sundown': wide panning aerial shot across the attackers wherever they are,
//   staggering their sleep collapse one by one, plus a defender saying "Good night."
//   while patting a sleeping Spellblade on the head surrounded by drifting Z's.
// - 'renowner-destroyed': solemn shot around the shattered Rightful Renowner dais;
//   defenders bow their heads and lower their swords, while one defender drops to
//   his knees and raises both arms skyward in surrender.

export const RESTLESS_FINALE_GOODNIGHT_SEC = 2.2;

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smoothstep = (x) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};
const lerp = (a, b, t) => a + (b - a) * t;
const distXZ = (a, b) => Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.z ?? 0) - (b?.z ?? 0));

export function createRestlessFinale(kind, snapshot = null, nowMs = 0) {
  const players = Array.isArray(snapshot?.players) ? snapshot.players : [];
  const attackers = players
    .filter((p) => p && p.team === 'ATTACKERS' && p.position)
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const defenders = players
    .filter((p) => p && p.team === 'DEFENDERS' && p.position)
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));

  const sleepOffsets = new Map();
  if (kind === 'sundown') {
    attackers.forEach((p, idx) => sleepOffsets.set(p.id, idx * 0.45));
    const anchorList = attackers.length ? attackers : players.filter((p) => p?.position);
    let cx = 0, cy = 0, cz = -48;
    let span = 14;
    if (anchorList.length) {
      cx = anchorList.reduce((s, p) => s + p.position.x, 0) / anchorList.length;
      cy = anchorList.reduce((s, p) => s + (p.position.y ?? 0), 0) / anchorList.length;
      cz = anchorList.reduce((s, p) => s + p.position.z, 0) / anchorList.length;
      const maxD = anchorList.reduce((m, p) => Math.max(m, distXZ(p.position, { x: cx, z: cz })), 0);
      span = Math.max(12, Math.min(28, maxD + 8));
    }
    const leadSleeper = attackers[0] ?? null;
    const patDefender = leadSleeper && defenders.length
      ? [...defenders].sort((a, b) => distXZ(a.position, leadSleeper.position) - distXZ(b.position, leadSleeper.position))[0]
      : (defenders[0] ?? null);

    return {
      kind: 'sundown',
      startMs: nowMs,
      center: { x: cx, y: cy + 0.9, z: cz },
      radius: span,
      height: Math.max(7.5, Math.min(14, span * 0.55)),
      sleepOffsets,
      sleeperIds: attackers.map((p) => p.id),
      leadSleeperId: leadSleeper?.id ?? null,
      patDefenderId: patDefender?.id ?? null,
      goodNightSpoken: false,
      kneelerId: null,
      defenderIds: defenders.map((p) => p.id),
    };
  }

  // 'renowner-destroyed' — solemn surrender shot around the dais and defenders
  const dais = snapshot?.modeState?.renowner?.position ?? { x: 0, y: 1.4, z: 56 };
  const kneeler = defenders[0] ?? null;
  return {
    kind: 'renowner-destroyed',
    startMs: nowMs,
    center: { x: dais.x, y: (dais.y ?? 1.4) + 1.2, z: dais.z },
    radius: 13.5,
    height: 4.8,
    sleepOffsets,
    sleeperIds: [],
    leadSleeperId: null,
    patDefenderId: null,
    goodNightSpoken: false,
    kneelerId: kneeler?.id ?? null,
    defenderIds: defenders.map((p) => p.id),
  };
}

/** Sample camera position, look-at target, and narrative beat state at `nowMs`. */
export function sampleRestlessFinale(finale, nowMs) {
  if (!finale) return null;
  const elapsed = Math.max(0, (nowMs - finale.startMs) / 1000);
  if (finale.kind === 'sundown') {
    // Wide slow panning sweep across the field/courtyard that smoothly eases toward the lead sleeper.
    const panT = smoothstep(Math.min(1, elapsed / 6.0));
    const angle = lerp(-0.85, 0.95, panT) + Math.sin(elapsed * 0.25) * 0.08;
    const rad = finale.radius * lerp(1.05, 0.72, smoothstep(Math.min(1, (elapsed - 1.5) / 4.0)));
    const h = finale.height * lerp(1.0, 0.62, smoothstep(Math.min(1, (elapsed - 1.8) / 3.8)));
    return {
      pos: {
        x: finale.center.x + Math.sin(angle) * rad,
        y: finale.center.y + h,
        z: finale.center.z - Math.cos(angle) * rad,
      },
      look: {
        x: finale.center.x,
        y: finale.center.y,
        z: finale.center.z,
      },
      elapsed,
      phase: elapsed < RESTLESS_FINALE_GOODNIGHT_SEC ? 'falling-asleep' : 'goodnight',
      patActive: elapsed >= RESTLESS_FINALE_GOODNIGHT_SEC - 0.3,
      shouldSpeakGoodNight: !finale.goodNightSpoken && elapsed >= RESTLESS_FINALE_GOODNIGHT_SEC,
    };
  }

  // 'renowner-destroyed': low, solemn sweeping arc around the shattered statue and kneeling defenders.
  const angle = Math.PI + lerp(-0.7, 0.65, smoothstep(Math.min(1, elapsed / 6.5))) + elapsed * 0.04;
  const rad = finale.radius * lerp(1.12, 0.86, smoothstep(Math.min(1, elapsed / 4.5)));
  return {
    pos: {
      x: finale.center.x + Math.sin(angle) * rad,
      y: finale.center.y + finale.height + Math.sin(elapsed * 0.4) * 0.25,
      z: finale.center.z + Math.cos(angle) * rad,
    },
    look: {
      x: finale.center.x,
      y: finale.center.y + 0.3,
      z: finale.center.z,
    },
    elapsed,
    phase: elapsed < 1.2 ? 'stunned' : 'surrender',
    patActive: false,
    shouldSpeakGoodNight: false,
  };
}

/** Procedural bone-turn additions for Restless Day ending poses (defenders & head-patting).
 *  Uses the verified Spellblade GLB skeleton bone names (spine, chest, head, upper_arm.L/R, forearm.L/R, shin.L/R). */
export function restlessFinalePoseTurns(playerId, finale, elapsed = 0, { isDefender = false } = {}) {
  if (!finale || !isDefender) return null;
  if (finale.kind === 'renowner-destroyed') {
    const kneel = playerId === finale.kneelerId;
    if (kneel) {
      const k = smoothstep(Math.min(1, elapsed / 1.1));
      return {
        hipDrop: -0.44 * k,
        hideSword: true,
        turns: [
          // Kneel down with both shins folded cleanly back
          { bone: 'thigh.L', axis: [1, 0, 0], angle: -0.18 * k },
          { bone: 'thigh.R', axis: [1, 0, 0], angle: -0.18 * k },
          { bone: 'shin.L', axis: [1, 0, 0], angle: 1.55 * k },
          { bone: 'shin.R', axis: [1, 0, 0], angle: 1.55 * k },
          // Bow slightly and look upward toward the sky/shattered monument
          { bone: 'spine', axis: [-1, 0, 0], angle: 0.1 * k },
          { bone: 'head', axis: [-1, 0, 0], angle: -0.48 * k },
          // Both arms raised high skyward in anguish/surrender (matched symmetrically over Idle rest)
          { bone: 'upper_arm.R', axis: [-1, 0, 0], angle: 2.65 * k },
          { bone: 'upper_arm.L', axis: [-1, 0, 0], angle: 2.45 * k },
          { bone: 'upper_arm.R', axis: [0, 0, 1], angle: -0.3 * k },
          { bone: 'upper_arm.L', axis: [0, 0, 1], angle: 0.3 * k },
          { bone: 'forearm.R', axis: [1, 0, 0], angle: -0.18 * k },
          { bone: 'forearm.L', axis: [1, 0, 0], angle: -0.18 * k },
        ],
      };
    }
    const k = smoothstep(Math.min(1, elapsed / 0.85));
    return {
      hipDrop: 0,
      hideSword: true,
      turns: [
        // Bow shoulders and drop chin toward the chest
        { bone: 'spine', axis: [-1, 0, 0], angle: 0.22 * k },
        { bone: 'chest', axis: [-1, 0, 0], angle: 0.14 * k },
        { bone: 'head', axis: [-1, 0, 0], angle: 0.52 * k },
        // Arms slack at sides after putting down their sword
        { bone: 'upper_arm.R', axis: [0, 0, 1], angle: -0.22 * k },
        { bone: 'upper_arm.L', axis: [0, 0, 1], angle: 0.22 * k },
        { bone: 'forearm.R', axis: [1, 0, 0], angle: 0.2 * k },
        { bone: 'forearm.L', axis: [1, 0, 0], angle: 0.2 * k },
      ],
    };
  }

  if (finale.kind === 'sundown' && playerId === finale.patDefenderId && elapsed >= RESTLESS_FINALE_GOODNIGHT_SEC - 0.5) {
    const k = smoothstep(Math.min(1, (elapsed - (RESTLESS_FINALE_GOODNIGHT_SEC - 0.5)) / 0.45));
    const patWave = Math.sin(elapsed * 5.2) * 0.16 * k;
    return {
      hipDrop: -0.06 * k,
      hideSword: false,
      turns: [
        { bone: 'spine', axis: [-1, 0, 0], angle: 0.24 * k },
        { bone: 'head', axis: [-1, 0, 0], angle: 0.34 * k },
        // Gentle head-pat motion reaching forward with the free left hand
        { bone: 'upper_arm.L', axis: [-1, 0, 0], angle: 1.05 * k + patWave },
        { bone: 'upper_arm.L', axis: [0, 0, 1], angle: -0.14 * k },
        { bone: 'forearm.L', axis: [-1, 0, 0], angle: 0.42 * k - patWave * 0.6 },
      ],
    };
  }

  return null;
}

/** Create a lightweight canvas-textured floating "Z" sprite pool for sleeping Spellblades. */
export function createSleepZPool(THREE, scene, count = 24) {
  let tex = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.font = 'bold 72px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(22, 28, 48, 0.85)';
      ctx.strokeText('Z', 48, 50);
      ctx.fillStyle = '#dcebff';
      ctx.fillText('Z', 48, 50);
      tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
    }
  }
  const group = new THREE.Group();
  group.name = 'restless-sleep-z-sprites';
  const sprites = [];
  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      color: 0xe6f0ff,
    });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    group.add(sp);
    sprites.push(sp);
  }
  scene.add(group);
  return {
    update(sleepers, elapsed) {
      for (let i = 0; i < sprites.length; i++) {
        const sp = sprites[i];
        if (!sleepers.length) {
          sp.visible = false;
          continue;
        }
        const host = sleepers[i % sleepers.length];
        const phase = ((elapsed * 0.65) + i * 0.37) % 1;
        const localIdx = Math.floor(i / sleepers.length);
        const age = host.age ?? elapsed;
        if (age < 0.85) {
          sp.visible = false;
          continue;
        }
        sp.visible = true;
        const driftX = Math.sin(phase * Math.PI * 2 + localIdx * 1.9) * 0.34 + (localIdx % 2 ? 0.22 : -0.22);
        const driftZ = Math.cos(phase * Math.PI * 2 + localIdx * 1.1) * 0.24;
        const riseY = 1.15 + phase * 2.15;
        sp.position.set(host.x + driftX, (host.y ?? 0) + riseY, host.z + driftZ);
        const size = 0.34 + phase * 0.32;
        sp.scale.set(size, size, 1);
        sp.material.opacity = Math.sin(phase * Math.PI) * 0.96;
      }
    },
    dispose() {
      group.removeFromParent();
      for (const sp of sprites) sp.material?.dispose?.();
      tex?.dispose?.();
    },
  };
}
