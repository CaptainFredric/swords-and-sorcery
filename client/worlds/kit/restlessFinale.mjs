// Prototype ending cinematics & floating "Z" sleep indicators for Restless Day.
// - 'sundown': wide panning aerial shot across the attackers wherever they are,
//   staggering their sleep collapse one by one, plus a defender saying "Good night."
//   while patting a sleeping Spellblade on the head surrounded by drifting Z's.
// - 'renowner-destroyed': solemn shot around the vanished Rightful Renowner dais;
//   defenders bow their heads and lower their swords, one defender drops to his
//   knees and raises both arms skyward in surrender, and attackers step over to
//   pat and comfort them — with one saying "It's okay, it left."

export const RESTLESS_FINALE_GOODNIGHT_SEC = 2.2;
export const RESTLESS_FINALE_ITS_OKAY_SEC = 2.4;

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smoothstep = (x) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};
const lerp = (a, b, t) => a + (b - a) * t;
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const distXZ = (a, b) => Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.z ?? 0) - (b?.z ?? 0));
// Spellblade GLB forward direction is (-sin(yaw), 0, -cos(yaw)).
const yawToward = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));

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

  // 'renowner-destroyed' — solemn surrender shot around the dais, defenders bowed/kneeling,
  // with attackers stepping over to pat and comfort them ("It's okay, it left.").
  const dais = snapshot?.modeState?.renowner?.position ?? { x: 0, y: 1.4, z: 56 };
  const defPool = defenders.filter((p) => p.alive !== false).length
    ? defenders.filter((p) => p.alive !== false)
    : defenders;
  const attPool = attackers.filter((p) => p.alive !== false).length
    ? attackers.filter((p) => p.alive !== false)
    : attackers;
  const kneeler = defPool[0] ?? defenders[0] ?? null;
  const defOrder = [...defPool].sort((a, b) => {
    if (a.id === kneeler?.id) return -1;
    if (b.id === kneeler?.id) return 1;
    return distXZ(a.position, dais) - distXZ(b.position, dais);
  });
  const usedAttackers = new Set();
  const comfortPairs = [];
  const comfortByAttacker = new Map();
  const maxPairs = Math.min(3, defOrder.length, attPool.length);
  for (let i = 0; i < maxPairs; i++) {
    const def = defOrder[i];
    const available = attPool.filter((a) => !usedAttackers.has(a.id));
    if (!available.length) break;
    available.sort((a, b) => distXZ(a.position, def.position) - distXZ(b.position, def.position));
    const att = available[0];
    usedAttackers.add(att.id);
    // Stand neatly to the side (slightly toward the -Z camera) so both silhouettes read clearly.
    const side = i % 2 === 0 ? 1 : -1;
    const defPos = { x: def.position.x, y: def.position.y ?? 0, z: def.position.z };
    const standPos = { x: defPos.x + side * 0.84, y: defPos.y, z: defPos.z - 0.16 };
    const pair = {
      attackerId: att.id,
      defenderId: def.id,
      isSpeaker: i === 0,
      isWithKneeler: def.id === kneeler?.id,
      defenderPos: defPos,
      standPos,
      standYaw: yawToward(standPos, defPos),
      side,
      patPhase: i * 1.7,
    };
    comfortPairs.push(pair);
    comfortByAttacker.set(att.id, pair);
  }
  return {
    kind: 'renowner-destroyed',
    startMs: nowMs,
    center: { x: dais.x, y: (dais.y ?? 1.4) + 1.2, z: dais.z },
    radius: 13.0,
    height: 4.4,
    sleepOffsets,
    sleeperIds: [],
    leadSleeperId: null,
    patDefenderId: null,
    goodNightSpoken: false,
    itsOkaySpoken: false,
    speakerAttackerId: comfortPairs[0]?.attackerId ?? null,
    comfortPairs,
    comfortByAttacker,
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
      shouldSpeakItsOkay: false,
    };
  }

  // 'renowner-destroyed': low, solemn sweeping arc that frames BOTH the foreground defenders/comforting
  // attackers AND the empty Rightful Renowner dais behind them ("It's okay, it left.").
  const focusT = smoothstep(clamp01((elapsed - 1.2) / 2.6));
  const speakerPair = finale.comfortPairs?.[0] ?? null;
  const lookX = speakerPair
    ? lerp(finale.center.x, (speakerPair.defenderPos.x + speakerPair.standPos.x) * 0.5, 0.55 * focusT)
    : finale.center.x;
  const lookY = speakerPair
    ? lerp(finale.center.y + 0.3, speakerPair.defenderPos.y + 1.05, 0.55 * focusT)
    : finale.center.y + 0.3;
  const lookZ = speakerPair
    ? lerp((speakerPair.defenderPos.z + finale.center.z) * 0.5, speakerPair.defenderPos.z, 0.45 * focusT)
    : finale.center.z;
  const angle = Math.PI + lerp(-0.55, 0.48, smoothstep(Math.min(1, elapsed / 6.5))) + elapsed * 0.03;
  const rad = finale.radius * lerp(0.95, speakerPair ? 0.58 : 0.86, smoothstep(Math.min(1, elapsed / 4.5)));
  const anchorZ = speakerPair ? Math.min(lookZ, speakerPair.defenderPos.z - 0.5) : lookZ;
  const h = lerp(finale.height * 0.78, speakerPair ? 2.15 : finale.height, focusT);
  return {
    pos: {
      x: lookX + Math.sin(angle) * rad,
      y: lookY + h + Math.sin(elapsed * 0.4) * 0.16,
      z: anchorZ + Math.cos(angle) * rad,
    },
    look: { x: lookX, y: lookY, z: lookZ },
    elapsed,
    phase: elapsed < 1.2 ? 'stunned' : elapsed < RESTLESS_FINALE_ITS_OKAY_SEC ? 'surrender' : 'comfort',
    patActive: Boolean(speakerPair) && elapsed >= 1.25,
    shouldSpeakGoodNight: false,
    shouldSpeakItsOkay: !finale.itsOkaySpoken && Boolean(finale.speakerAttackerId) && elapsed >= RESTLESS_FINALE_ITS_OKAY_SEC,
  };
}

/** Client-side cinematic placement for attackers walking over to comfort defenders. */
export function sampleRestlessActorPlacement(playerId, finale, elapsed = 0, basePos = null, baseYaw = 0) {
  if (!finale || finale.kind !== 'renowner-destroyed') return null;
  const pair = finale.comfortByAttacker?.get(playerId);
  if (!pair) return null;
  const walkT = smoothstep(clamp01(elapsed / 1.25));
  let startX = pair.standPos.x + pair.side * 1.9;
  let startY = pair.standPos.y;
  let startZ = pair.standPos.z - 1.2;
  if (basePos && distXZ(basePos, pair.standPos) <= 4.5) {
    startX = basePos.x;
    startY = basePos.y ?? pair.standPos.y;
    startZ = basePos.z;
  }
  const x = lerp(startX, pair.standPos.x, walkT);
  const y = lerp(startY, pair.standPos.y, walkT);
  const z = lerp(startZ, pair.standPos.z, walkT);
  const travelYaw = distXZ({ x: startX, z: startZ }, pair.standPos) > 0.2
    ? yawToward({ x: startX, z: startZ }, pair.standPos)
    : baseYaw;
  const turnT = smoothstep(clamp01((elapsed - 0.55) / 0.65));
  const yaw = lerpAngle(travelYaw, pair.standYaw, turnT);
  return { x, y, z, yaw };
}

/** Procedural bone-turn additions for Restless Day ending poses (defenders, comforting attackers & head-patting).
 *  Uses the verified Spellblade GLB skeleton bone names (spine, chest, head, upper_arm.L/R, forearm.L/R, thigh.L/R, shin.L/R). */
export function restlessFinalePoseTurns(playerId, finale, elapsed = 0, { isDefender = false } = {}) {
  if (!finale) return null;
  if (finale.kind === 'renowner-destroyed') {
    if (!isDefender) {
      const pair = finale.comfortByAttacker?.get(playerId);
      if (!pair) return null;
      const k = smoothstep(clamp01((elapsed - 0.75) / 0.65));
      const patK = smoothstep(clamp01((elapsed - 1.25) / 0.35));
      const patWave = Math.sin(elapsed * 5.0 + pair.patPhase) * 0.16 * patK;
      if (pair.isWithKneeler) {
        return {
          hipDrop: -0.14 * k,
          hideSword: true,
          turns: [
            // Sympathetic half-kneel beside the distraught kneeling defender
            { bone: 'thigh.L', axis: [1, 0, 0], angle: -0.35 * k },
            { bone: 'shin.L', axis: [1, 0, 0], angle: 0.65 * k },
            { bone: 'thigh.R', axis: [1, 0, 0], angle: 0.05 * k },
            { bone: 'shin.R', axis: [1, 0, 0], angle: 0.58 * k },
            { bone: 'spine', axis: [-1, 0, 0], angle: 0.26 * k },
            { bone: 'chest', axis: [-1, 0, 0], angle: 0.10 * k },
            { bone: 'head', axis: [-1, 0, 0], angle: 0.28 * k },
            // Gentle reassuring pat on the kneeling defender's shoulder/back
            { bone: 'upper_arm.L', axis: [-1, 0, 0], angle: 1.24 * k + patWave },
            { bone: 'upper_arm.L', axis: [0, 0, 1], angle: -0.14 * k },
            { bone: 'forearm.L', axis: [-1, 0, 0], angle: 0.38 * k - patWave * 0.5 },
            { bone: 'upper_arm.R', axis: [-1, 0, 0], angle: 0.32 * k },
            { bone: 'forearm.R', axis: [-1, 0, 0], angle: 0.30 * k },
          ],
        };
      }
      return {
        hipDrop: 0,
        hideSword: true,
        turns: [
          // Standing gentle lean beside a bowed defender, patting their shoulder
          { bone: 'spine', axis: [-1, 0, 0], angle: 0.18 * k },
          { bone: 'head', axis: [-1, 0, 0], angle: 0.24 * k },
          { bone: 'upper_arm.L', axis: [-1, 0, 0], angle: 1.18 * k + patWave },
          { bone: 'upper_arm.L', axis: [0, 0, 1], angle: -0.16 * k },
          { bone: 'forearm.L', axis: [-1, 0, 0], angle: 0.42 * k - patWave * 0.5 },
          { bone: 'upper_arm.R', axis: [0, 0, 1], angle: -0.16 * k },
        ],
      };
    }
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
