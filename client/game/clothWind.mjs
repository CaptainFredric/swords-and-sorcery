// Ambient wind & proximity flutter for Spellblade capes (pure math, no three.js).
// Samples nearby wind sources from the authoritative snapshot so capes react smoothly to:
//   - Blister Ballet Gale form (both the spinning caster and nearby knights)
//   - All-Natural Disaster Gale fields, waves, and charging casters
//   - Gale projectiles and active Gale gusts
//   - Nearby opponents and their slipstream wakes
//   - Gale-infused / leaping DRAG-OON outflow
// Values are strictly bounded so cloth solvers stay calm and never jitter or snap.

const MAX_WIND_SPEED = 12.5;
const MAX_VERTICAL = 3.0;
const MIN_VERTICAL = -2.0;

const BALLET_GALE_RADIUS = 9.5;
const BALLET_STORM_PAD = 6.0;
const DISASTER_FIELD_RADIUS = 7.5;
const DISASTER_WAVE_RADIUS = 8.0;
const DISASTER_CHARGE_RADIUS = 6.5;
const PROJECTILE_GALE_RADIUS = 6.0;
const ACTIVE_GUST_RADIUS = 8.5;
const OPPONENT_WAKE_RADIUS = 4.6;
const DRAGOON_WIND_RADIUS = 8.0;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function posOf(entity) {
  if (!entity) return null;
  if (entity.position && Number.isFinite(entity.position.x)) return entity.position;
  if (Number.isFinite(entity.x)) return entity;
  return null;
}

function addSwirl(out, dx, dz, radius, strength, spin = 0.85, outward = 0.35, up = 0.25) {
  const dist = Math.hypot(dx, dz);
  if (dist >= radius) return 0;
  const k = (1 - dist / radius) ** 1.6;
  const inv = dist > 1e-3 ? 1 / dist : 0;
  const nx = dist > 1e-3 ? dx * inv : 1;
  const nz = dist > 1e-3 ? dz * inv : 0;
  // Tangential swirl (-nz, nx) mixed with radial push (nx, nz)
  const tx = -nz;
  const tz = nx;
  const mag = strength * k;
  out.x += (tx * spin + nx * outward) * mag;
  out.z += (tz * spin + nz * outward) * mag;
  out.y += up * mag;
  return k;
}

/**
 * Compute continuous world-space ambient breeze `{ x, y, z, flutter, heroWave }` for `player`
 * from live `snapshot` state. `flutter` and `heroWave` are normalized in `0..1`.
 */
export function ambientClothWind(player, snapshot, nowSec = 0) {
  const out = { x: 0, y: 0, z: 0, flutter: 0, heroWave: 0 };
  if (!player?.alive) return out;

  // 0. Caught inside a Gale tornado's grip
  if ((player.tornadoGrip ?? 0) > 0) {
    const grip = clamp(player.tornadoGrip, 0, 1);
    out.y += 1.4 * grip;
    out.flutter = Math.max(out.flutter, 0.7 + 0.3 * grip);
  }

  // 0b. Spells & Chivalry — exaggerated rolling up-and-down wave behind the knight (works even without snapshot)
  const selfUlt = player.ultimateState;
  if (selfUlt?.id === 'chivalry' && (selfUlt.phase === 'active' || selfUlt.phase === 'startup')) {
    const yaw = Number.isFinite(player.yaw) ? player.yaw : 0;
    const ramp = selfUlt.phase === 'active' ? 1 : 0.78;
    const backX = Math.sin(yaw);
    const backZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const sway = Math.sin(nowSec * 1.1) * 0.15;
    const speed = 5.6 * ramp;
    out.x += backX * speed + rightX * sway * ramp;
    out.z += backZ * speed + rightZ * sway * ramp;
    out.y += 0.1 * ramp;
    out.flutter = Math.max(out.flutter, 0.08 * ramp);
    out.heroWave = Math.max(out.heroWave, ramp);
  }

  const me = posOf(player);
  if (!snapshot || !me) {
    out.y = clamp(out.y, MIN_VERTICAL, MAX_VERTICAL);
    out.flutter = clamp(out.flutter, 0, 1);
    out.heroWave = clamp(out.heroWave, 0, 1);
    return out;
  }

  const players = snapshot.players ?? [];
  for (const other of players) {
    if (!other?.alive) continue;
    const op = posOf(other);
    if (!op) continue;
    const dx = me.x - op.x;
    const dy = (me.y ?? 0) - (op.y ?? 0);
    const dz = me.z - op.z;
    if (Math.abs(dy) > 5.5) continue;

    // 1. Blister Ballet Gale form (constant fluttering near the spinning Gale dancer, and on the dancer themselves)
    const uState = other.ultimateState;
    const isGaleBallet = uState?.id === 'vortex' && uState.element === 'gale'
      && (uState.phase === 'active' || (uState.phase === 'startup' && Number.isFinite(uState.commitAt) && nowSec >= uState.commitAt - 0.35));
    if (isGaleBallet) {
      if (other.id === player.id) {
        const yaw = Number.isFinite(other.yaw) ? other.yaw : 0;
        const speed = 7.2;
        out.x += Math.sin(yaw) * speed * 0.7 + Math.cos(yaw) * speed * 0.5;
        out.z += Math.cos(yaw) * speed * 0.7 - Math.sin(yaw) * speed * 0.5;
        out.y += 1.0;
        out.flutter = Math.max(out.flutter, 0.92);
      } else {
        const k = addSwirl(out, dx, dz, BALLET_GALE_RADIUS, 9.2, 0.88, 0.36, 0.2);
        if (k > 0) out.flutter = Math.max(out.flutter, 0.35 + 0.62 * k);
      }
    }

    // 1b. Active Gale spell gust cast by a nearby knight
    if (other.gale && (!Number.isFinite(other.gale.until) || nowSec < other.gale.until)) {
      const k = addSwirl(out, dx, dz, ACTIVE_GUST_RADIUS, 6.8, 0.7, 0.55, 0.18);
      if (k > 0) out.flutter = Math.max(out.flutter, 0.28 + 0.5 * k);
    }

    // 2. All-Natural Disaster Gale charge aura
    const isGaleCharge = uState?.id === 'one_hit_of_wonders' && uState.phase === 'startup'
      && (uState.preparedTiers?.gale ?? 0) >= 1;
    if (isGaleCharge && other.id !== player.id) {
      const k = addSwirl(out, dx, dz, DISASTER_CHARGE_RADIUS, 6.2, 0.82, 0.25, 0.16);
      if (k > 0) out.flutter = Math.max(out.flutter, 0.25 + 0.5 * k);
    }

    // 3. Nearby opponent presence & moving slipstream wake
    if (other.id !== player.id) {
      const dist = Math.hypot(dx, dz);
      if (dist < OPPONENT_WAKE_RADIUS && Math.abs(dy) < 2.6) {
        const k = 1 - dist / OPPONENT_WAKE_RADIUS;
        const ovx = other.velocity?.x ?? 0;
        const ovz = other.velocity?.z ?? 0;
        const ospeed = Math.hypot(ovx, ovz);
        const wake = Math.min(1, ospeed / 11);
        const isOpponent = !(player.team && other.team && player.team === other.team);
        const scale = isOpponent ? 1 : 0.6;
        if (ospeed > 0.4) {
          out.x += (ovx / ospeed) * wake * 3.4 * k * scale;
          out.z += (ovz / ospeed) * wake * 3.4 * k * scale;
        }
        // Subtle duel presence flutter when squaring up close
        out.flutter = Math.max(out.flutter, (isOpponent ? 0.24 : 0.14) * k + 0.36 * wake * k * scale);
      }
    }
  }

  // 3b. Sent-out Blister Ballet Gale tornadoes (balletStorms)
  for (const storm of snapshot.balletStorms ?? []) {
    const sp = posOf(storm);
    if (!sp) continue;
    const height = Number.isFinite(storm.height) ? storm.height : 6;
    if ((me.y ?? 0) < (sp.y ?? 0) - 2.5 || (me.y ?? 0) > (sp.y ?? 0) + height + 3.5) continue;
    const r = (storm.radius ?? 2.5) + BALLET_STORM_PAD;
    const k = addSwirl(out, me.x - sp.x, me.z - sp.z, r, 10.0, 0.92, 0.28, 0.28);
    if (k > 0) out.flutter = Math.max(out.flutter, 0.42 + 0.56 * k);
  }

  // 4. All-Natural Disaster Gale ground fields
  for (const field of snapshot.oneHitFields ?? []) {
    if (!field || (field.tiers?.gale ?? 0) < 1) continue;
    const fp = posOf(field);
    if (!fp || Math.abs((me.y ?? 0) - (fp.y ?? 0)) > 4.5) continue;
    const r = Math.max(DISASTER_FIELD_RADIUS, (field.radius ?? 3.5) + 3.5);
    const k = addSwirl(out, me.x - fp.x, me.z - fp.z, r, 7.6, 0.88, 0.3, 0.18);
    if (k > 0) out.flutter = Math.max(out.flutter, 0.28 + 0.5 * k);
  }

  // 5. All-Natural Disaster Gale waves rushing past
  for (const wave of snapshot.oneHitWaves ?? []) {
    if (!wave || (wave.tiers?.gale ?? 0) < 1) continue;
    const wp = posOf(wave);
    if (!wp) continue;
    const dist = Math.hypot(me.x - wp.x, (me.y ?? 0) - (wp.y ?? 0), me.z - wp.z);
    if (dist >= DISASTER_WAVE_RADIUS) continue;
    const k = (1 - dist / DISASTER_WAVE_RADIUS) ** 1.4;
    const dir = wave.direction ?? { x: 0, z: -1 };
    out.x += dir.x * 8.5 * k;
    out.z += dir.z * 8.5 * k;
    out.y += 1.2 * k;
    out.flutter = Math.max(out.flutter, 0.32 + 0.55 * k);
  }

  // 6. Nearby Gale spell projectiles
  for (const proj of snapshot.projectiles ?? []) {
    if (!proj || proj.spell !== 'gale') continue;
    const pp = posOf(proj);
    if (!pp) continue;
    const dist = Math.hypot(me.x - pp.x, (me.y ?? 0) - (pp.y ?? 0), me.z - pp.z);
    if (dist >= PROJECTILE_GALE_RADIUS) continue;
    const k = 1 - dist / PROJECTILE_GALE_RADIUS;
    const vx = proj.velocity?.x ?? 0;
    const vz = proj.velocity?.z ?? 0;
    const sp = Math.hypot(vx, vz) || 1;
    out.x += (vx / sp) * 6.5 * k;
    out.z += (vz / sp) * 6.5 * k;
    out.flutter = Math.max(out.flutter, 0.22 + 0.38 * k);
  }

  // 7. Active Gale-infused DRAG-OON or Flight Like Hell wash
  for (const machine of snapshot.machines ?? []) {
    if (!machine || machine.retired || machine.mode === 'DESTROYED') continue;
    if (machine.kind !== 'dragoon' && machine.class !== 'drag-oon') continue;
    const galeTier = machine.infusions?.tiers?.gale ?? 0;
    const venting = Boolean(machine.flightLikeHell?.active || machine.sprayHeld);
    if (galeTier < 1 && !venting) continue;
    const mp = posOf(machine);
    if (!mp || Math.abs((me.y ?? 0) - (mp.y ?? 0)) > 5) continue;
    const k = addSwirl(out, me.x - mp.x, me.z - mp.z, DRAGOON_WIND_RADIUS, venting ? 6.8 : 4.2, galeTier >= 1 ? 0.65 : 0.2, 0.78, 0.2);
    if (k > 0) out.flutter = Math.max(out.flutter, (venting ? 0.55 : 0.32) * k);
  }

  const hSpeed = Math.hypot(out.x, out.z);
  if (hSpeed > MAX_WIND_SPEED) {
    const s = MAX_WIND_SPEED / hSpeed;
    out.x *= s;
    out.z *= s;
  }
  out.y = clamp(out.y, MIN_VERTICAL, MAX_VERTICAL);
  out.flutter = clamp(out.flutter, 0, 1);
  out.heroWave = clamp(out.heroWave, 0, 1);
  return out;
}
