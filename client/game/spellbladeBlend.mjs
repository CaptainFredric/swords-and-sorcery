// Cross-fade timing between Spellblade clips. Pure functions (no three.js) so they run in node tests.
//
// Attacks, dashes and hit reactions answer the player immediately, so they blend in fast; settling back into the
// idle stance, the guard or locomotion blends slowly so the character eases between poses instead of popping.

const COMBO_CLIPS = new Set(['Slash_1', 'Slash_2', 'Slash_3', 'Chop_From_Right', 'Chop_From_Left']);

const BLEND_IN_SECONDS = Object.freeze({
  Slash_1: 0.1,
  Slash_2: 0.1,
  Slash_3: 0.1,
  Chop_From_Right: 0.1,
  Chop_From_Left: 0.1,
  Dash: 0.08,
  Stagger: 0.08,
  Cast: 0.12,
  Death: 0.15,
  Guard: 0.16,
  Air: 0.18,
  Run: 0.22,
  Sprint: 0.2,
  Idle: 0.24,
  Low_Crouch: 0.2,
  Low_Creep: 0.2,
  AllNatural_Crawl_Loop: 0.12,
});

export function blendSeconds(fromClip, toClip) {
  if (!fromClip || fromClip === toClip) return 0;
  // respawn teleports the character, so leaving the death pose snaps
  if (fromClip === 'Death') return 0;
  // A Sword Technique's clips meet end to end (authored so), in the body and in the first-person arms: nothing to
  // ease between them, but for the ones a technique is broken off into and its climbing turn.
  const technique = (clip) => typeof clip === 'string' && /^(FP_)?Technique_/.test(clip);
  if (technique(fromClip) && technique(toClip)) return /Parried|Interrupted|GaleLift|AirRecovery/.test(fromClip + toClip) ? 0.08 : 0;
  // Into one: its blade is the server's from the first instant, so quickly; but not so quickly that the sword is
  // thrown. A Whirl is spun up into (its blade is already going round); out of a raised Guard the sword has the
  // furthest to come (0.08 s threw the point at some 90 m/s, faster than any cut).
  if (technique(toClip)) return /Whirl/.test(toClip) ? 0.14 : fromClip === 'Guard' ? 0.12 : 0.08;
  // Spells & Chivalry's chain: the Guard is up through the whole ultimate, and its raised sword is as far from the
  // stab's coil, and from the end of a strike let go, as from any cut's. (Its two clips meet frame for frame.)
  const chivalry = (clip) => typeof clip === 'string' && clip.startsWith('Chivalry_');
  if (chivalry(fromClip) && !chivalry(toClip) && /^(Guard|Idle)$/.test(toClip)) return 0.36;
  if (chivalry(toClip) && !chivalry(fromClip) && /^(Guard|Idle)$/.test(fromClip)) return 0.22;
  // slashes chained inside one attack already meet at matching poses
  if (COMBO_CLIPS.has(fromClip) && COMBO_CLIPS.has(toClip)) return 0.06;
  // a cut broken off into the guard swings round into it (the guard's own authored entry arcs out through the right):
  // a little longer than an ordinary raise, so the blade is not whipped faster than any authored cut
  // (0.3: the forehand now finishes high on the left, further from the guard than the low finish it had)
  if (COMBO_CLIPS.has(fromClip) && toClip === 'Guard') return 0.3;
  // (the 89's raised Guard and the Idle stance are 3.5 m apart at the point, and the Guard clip has no authored way
  // down: over the default 0.24 s the lowered sword whipped through the body at 35 m/s, faster than any cut; a
  // technique begun just after letting go of the Guard dipped with it. The server's guard is down at once either way)
  if (fromClip === 'Guard' && toClip === 'Idle') return 0.36;



  // run <-> sprint shifts gait mid-stride (both stride on one shared phase)
  if ((fromClip === 'Run' && toClip === 'Sprint') || (fromClip === 'Sprint' && toClip === 'Run')) return 0.16;
  // the body moves at full speed at once, so a long fade from Idle would skate the feet
  if (fromClip === 'Idle' && (toClip === 'Run' || toClip === 'Sprint')) return 0.15;
  // touch-down hands over quickly; the landing absorption layer carries the impact
  if (fromClip === 'Air' && toClip !== 'Death') return 0.12;
  return BLEND_IN_SECONDS[toClip] ?? 0.15;
}

// smoothstep: starts and ends with zero velocity, so a blend never jerks at either end
export function easeBlend(progress) {
  const u = Math.max(0, Math.min(1, progress));
  return u * u * (3 - 2 * u);
}

/**
 * Weights for the incoming clip and every clip still fading out, summing to 1 (three.js mixes any missing
 * weight toward the bind pose). `fading` entries carry their weight when they started fading.
 * @returns {{ active: number, fading: number[] }}
 */
export function blendWeights(activeProgress, fading) {
  const active = easeBlend(activeProgress);
  const raw = fading.map((entry) => Math.max(0, entry.startWeight) * (1 - easeBlend(entry.progress)));
  const total = raw.reduce((sum, value) => sum + value, 0);
  if (total <= 1e-6) return { active: 1, fading: raw.map(() => 0) };
  const share = (1 - active) / total;
  return { active, fading: raw.map((value) => value * share) };
}

// the blend progress at which easeBlend reaches `weight` (so a clip coming back mid-fade resumes where it is)
export function blendProgressFor(weight) {
  const w = Math.max(0, Math.min(1, weight));
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (easeBlend(mid) < w) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
