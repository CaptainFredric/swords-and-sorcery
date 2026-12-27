import { DRAG_OON_TUNING } from '../../../shared/src/dragOonConfig.mjs';
import { segmentAabbHit } from '../../../shared/src/collision.mjs';
import { surfaceAt } from './footsteps.mjs';
import { spatialize } from './soundRecipes.mjs';
import { DRAG_OON_LOOP_RATE, dragOonLoopSamples, dragOonRecipe } from './dragOonSoundRecipes.mjs';

const clamp01 = n => Math.max(0, Math.min(1, n));
const position = m => m.position ?? m;
const distanceSquared = (a, b) => (a.x-b.x)**2 + (a.y-b.y)**2 + (a.z-b.z)**2;
const live = m => m?.id && !m.retired && m.mode !== 'DESTROYED' && (m.health ?? 1) > 0;
const workingCannons = m => (m.components?.Cannons?.health ?? 1) > 0;
const burningSpray = (m, now) => m.sprayHeld && m.operatorId && workingCannons(m) &&
  !m.campFire?.active && !m.flightLikeHell?.active && !m.rite?.active && m.raze?.phase !== 'holding' &&
  Number.isFinite(m.sprayActiveAt) && m.sprayActiveAt <= now && (m.fuel ?? 1) > 0;
const componentKind = id => /wheel/i.test(id) ? 'wheel' : /cannon/i.test(id) ? 'cannon' : 'drive';

export function dragOonLandingStrength(event) {
  const speed = Math.max(0, event.impactDownSpeed ?? 0);
  const squash = clamp01((event.crushStrength ?? 0) / DRAG_OON_TUNING.leap.directCrushMaxStrength);
  return clamp01(.69 * (speed / DRAG_OON_TUNING.leap.directCrushReferenceSpeed) + .31 * squash);
}

function shotFor(e) {
  switch (e.type) {
    case 'dragOonLeapPhase':
      if (e.phase === 'charging') return ['chargeEngage', .71];
      if (e.phase === 'shutters_opening') return ['chargeRelease', .54 + .14 * clamp01(e.charge ?? 0)];
      if (e.phase === 'launch') return ['launch', .49 + .51 * clamp01(e.charge ?? 0)];
      if (e.phase === 'landing') {
        const strength = dragOonLandingStrength(e);
        return ['land', .14 + 1.03 * strength ** .92, { strength }];
      }
      return null;
    case 'dragOonSprayStarted':
      if (e.aerosolGag) return ['aerosol', .66];
      return e.delay === 0 ? ['spraySnap', .65] : ['sprayPrep', .73];
    case 'dragOonSkillStarted':
      if (e.skill === 'flightLikeHell') return [e.resumed ? 'flightResume' : 'flightIgnite', .90];
      if (e.skill === 'brimmingWithPotential') return ['brimmingEngage', .78];
      return null;
    case 'dragOonSkillPaused':
      return e.skill === 'flightLikeHell' ? [e.reason === 'fuel_exhausted' ? 'flightEnd' : 'flightPause', .73] : null;
    case 'dragOonSkillEnded':
      return e.skill === 'flightLikeHell' && !['landed','grounded'].includes(e.reason) ? ['flightEnd', .65] : null;
    case 'dragOonSteam': {
      const heat = (e.ventedHeat ?? 0) + (e.remainingHeat ?? 0);
      const strength = clamp01(heat / DRAG_OON_TUNING.overpressureHeatMax);
      return ['steam', .50 + .5 * strength, { strength }];
    }
    case 'dragOonCampFireStarted':
      return ['campClose', .75, { timing: DRAG_OON_TUNING.campFire.settleSec }];
    case 'dragOonCampFireExtinguished': return ['campSizzle', .67];
    case 'dragOonCampFireReopening':
      return ['campOpen', .78, { timing: e.endsAt == null ? DRAG_OON_TUNING.campFire.reopenSec : Math.max(.12, e.endsAt - e.at) }];
    case 'dragOonCampFireEnded': return e.reason === 'reopened' ? ['campSettle', .73] : null;
    case 'dragOonRazeStarted': return ['razeStart', .64];
    case 'dragOonRazeReleased': return ['razeRelease', .72];
    case 'dragOonRazeIgnited':
      return ['razeIgnite', .69 + .25 * clamp01((e.radius ?? 0) / DRAG_OON_TUNING.raze.maxRadius)];
    case 'dragOonRiteCommitted': return ['riteCommit', .34 + .25 * (e.committedCount ?? 0) / Math.max(1, e.total ?? 1)];
    case 'dragOonRiteAscended': return ['riteAscend', .94];
    case 'dragOonDestroyed': return e.isRiteOfAscension ? ['riteRupture', 1] : ['wreck', e.brimming ? 1 : .86];
    case 'dragOonComponentDestroyed': return [componentKind(e.componentId) + 'Fail', .77];
    case 'dragOonDamaged':
      if (e.health <= 0 || e.source === 'sword') return null;
      return [componentKind(e.componentId) === 'wheel' ? 'wheelHit' : componentKind(e.componentId) === 'cannon' ? 'cannonHit' : 'hit',
        .25 + .39 * clamp01((e.amount ?? 0) / 25)];
    default: return null;
  }
}

function loopPlan(m, now, spray, surface) {
  const heat = clamp01((m.heat ?? 0) / DRAG_OON_TUNING.overpressureHeatMax);
  const charging = m.leap?.phase === 'charging' || m.leap?.phase === 'prep';
  const flight = m.flightLikeHell?.active && !m.grounded && m.operatorId && workingCannons(m) && (m.fuel ?? 1) > 0;
  const speed = Math.abs(m.speed ?? 0);
  const turn = Math.abs(m.turnVel ?? 0);
  const rolling = m.grounded && !m.campFire?.active && (speed > .14 || turn > .10);
  const warningHeat = DRAG_OON_TUNING.crew.dangerHeatThreshold;
  const pressure = m.brimming?.active || m.retainedOverpressureHeat || (m.heat ?? 0) >= warningHeat;
  let main, secondary;
  if (m.rite?.active) {
    const age = clamp01((now - m.rite.startedAt) / DRAG_OON_TUNING.riteOfAscension.maxFlightSec);
    main = ['rite', .58 + .21 * age, .91 + .19 * age];
  } else if (flight) {
    main = ['thruster', .57 + .11 * heat, .90 + .13 * heat];
    if ((m.infusions?.tiers?.gale ?? 0) >= 2 && (m.velocity?.y ?? 0) > .35) {
      secondary = ['gale', .18, .87 + .31 * clamp01(m.velocity.y / 8)];
    }
  } else if (charging && m.operatorId) {
    const c = clamp01(m.leap.charge ?? 0);
    main = ['charge', .19 + .49 * c, .77 + .56 * c + .04 * heat];
  } else if (spray) {
    main = m.sprayAerosol ? ['aerosolHiss', .30, 1] : ['spray', .41 + .10 * heat, .97 + .14 * heat];
  } else if (m.raze) {
    const expansion = clamp01((m.raze.radius ?? 0) / DRAG_OON_TUNING.raze.maxRadius);
    main = ['raze', .24 + .21 * expansion, .82 + .39 * expansion];
  } else if (m.campFire?.active && m.campFire.flamesActive) {
    main = ['camp', m.campFire.settled ? .26 : .15, .91 + .16 * heat];
  } else if (rolling) {
    const load = clamp01(speed / 5 + turn * .24);
    main = ['roll', .14 + .21 * load, .51 + .85 * load + (surface === 'stone' ? .08 : 0)];
  }
  if (!secondary && m.brimming?.active && !m.rite?.active) {
    const warmUp = clamp01((now - (m.brimming.startedAt ?? now)) / 1.8);
    const currentHeat = m.heat ?? 0;
    // The first audible rise reaches its warning tone with the HUD marker.
    const warming = clamp01((currentHeat - 35) / (warningHeat - 35));
    const overpressure = clamp01((currentHeat - warningHeat) / (DRAG_OON_TUNING.overpressureHeatMax - warningHeat));
    const heatProgress = 0.36 * warming + 0.64 * overpressure;
    const boil = warmUp * warmUp * (3 - 2 * warmUp) * heatProgress;
    secondary = ['kettle', .14 + .43 * boil, .79 + .28 * boil, 355 + 3140 * boil];
  } else if (!secondary && pressure && !m.rite?.active) {
    secondary = ['pressure', .14 + .14 * heat, .79 + .40 * heat];
  }
  if (!main && !secondary && (m.operatorId || heat > .10 || m.campFire?.sealed)) {
    main = ['furnace', .08 + .11 * heat, .84 + .19 * heat];
  } else if (!secondary && main?.[0] === 'camp') secondary = ['furnace', .09 + .09 * heat, .90];
  return [main, secondary];
}

export class DragOonSound {
  constructor(engine) {
    this.engine = engine;
    this.voices = new Map();
    this.buffers = new Map();
    this.seen = new Set();
    this.shots = [];
  }

  #usable(options) {
    return options?.active && this.engine?.running && !this.engine.muted && this.engine.levels?.effects !== 0;
  }

  #setContext(options) {
    if (this.room !== options.room || options.now < this.lastTime) {
      this.stop();
      this.room = options.room;
    }
    this.lastTime = options.now;
  }

  #placement(at, m, options, voice) {
    const { listener, yaw, aboardId, world, now } = options;
    if (aboardId === m.id) return { pan: 0, gain: .87 };
    const place = spatialize(listener, yaw, at);
    if (!listener) return place;
    const distance = Math.sqrt(distanceSquared(listener, at));
    const height = 1 / (1 + Math.abs(listener.y - at.y) / 21);
    const far = clamp01((68 - distance) / 19);
    if (place.gain < .01 || !far) return { ...place, gain: 0 };
    if (distance > 3 && distance < 46 && (!voice || now >= voice.nextOcclusionAt)) {
      const start = [listener.x, listener.y + 1.35, listener.z];
      const end = [at.x, at.y + 1.1, at.z];
      const blocked = (world?.solids ?? []).some(box => {
        if (String(box.id).startsWith('dragoon-')) return false;
        const hit = segmentAabbHit(start, end, box);
        return hit && hit.t > .025 && hit.t < .97;
      });
      if (!voice) return { ...place, gain: place.gain * height * far * (blocked ? .60 : 1) };
      voice.occluded = blocked;
      voice.nextOcclusionAt = now + .24;
    }
    return { ...place, gain: place.gain * height * far * (voice?.occluded && distance > 3 ? .60 : 1) };
  }

  #play(kind, m, options, at, gain, recipeOptions) {
    const place = this.#placement(at, m, options);
    if (place.gain < .025) return;
    const mix = { pan: place.pan, gain: place.gain * gain, bus: 'sfx' };
    const recipe = dragOonRecipe(kind, recipeOptions);
    if (options.aboardId === m.id) {
      // Hull dampens the brightest impacts and hiss at crew listening positions.
      for (const layer of recipe.layers) {
        if (layer.type === 'noise' && layer.freq > 1050) layer.gain *= .72;
      }
      recipe.reverb *= .57;
    }
    const handle = this.engine.play(recipe, mix);
    if (!handle) return;
    this.shots.push({ handle, expiresAt: options.now + 4 });
    if (this.shots.length > 24) this.shots.shift().handle.stop(.06);
  }

  #loop(voice, m, options, slot, next, place) {
    const old = voice.loops[slot];
    const enclosed = options.aboardId === m.id;
    if (old && (old.kind !== next?.[0] || old.enclosed !== enclosed)) {
      old.handle.stop(old.kind === 'thruster' ? .21 : .12);
      voice.loops[slot] = null;
    }
    if (!next) return;
    const [kind, gain, rate, cutoff] = next;
    const hz = cutoff == null ? (enclosed ? 1080 : null) : cutoff * (enclosed ? .73 : 1);
    const mix = { bus: 'sfx', pan: place.pan, gain: place.gain * gain, rate };
    if (voice.loops[slot]) {
      const current = voice.loops[slot];
      current.handle.place(mix);
      if (cutoff != null && current.filter && Math.abs(hz - current.hz) >= 4) {
        current.filter.frequency.setTargetAtTime(hz, this.engine.ctx.currentTime, .13);
        current.hz = hz;
      }
      return;
    }
    if (!this.buffers.has(kind)) this.buffers.set(kind, this.engine.buffer(dragOonLoopSamples(kind), DRAG_OON_LOOP_RATE));
    const buffer = this.buffers.get(kind);
    // A stable phase offset avoids stacking the same transient twice when
    // two nearby machines engage a sustained ability together.
    let hash = 0;
    for (const c of String(m.id)) hash = ((hash * 31) + c.charCodeAt(0)) >>> 0;
    let filter;
    const shape = hz == null ? null : ctx => {
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = hz;
      filter.Q.value = .6;
      return { input: filter, output: filter, nodes: [filter] };
    };
    const handle = this.engine.playBuffer(buffer, { ...mix, loop: true, attack: .10, offset: (hash % 613) / 160, shape });
    if (handle) voice.loops[slot] = { kind, enclosed, handle, filter, hz };
  }

  #drop(id) {
    const voice = this.voices.get(id);
    if (!voice) return;
    for (const entry of voice.loops) entry?.handle.stop(.15);
    this.voices.delete(id);
  }

  update(fleet, options) {
    this.#setContext(options);
    if (!this.#usable(options)) {
      for (const id of this.voices.keys()) this.#drop(id);
      for (const shot of this.shots) shot.handle.stop(.08);
      this.shots.length = 0;
      return;
    }
    while (this.shots[0]?.expiresAt <= options.now) this.shots.shift();
    const nearest = new Map();
    for (const m of fleet ?? []) {
      if (!live(m) || nearest.has(m.id)) continue;
      if (!m.operatorId && !m.rite?.active && !m.campFire?.active && (m.heat ?? 0) <= 22 && Math.abs(m.speed ?? 0) <= .14) continue;
      const dist2 = options.listener ? distanceSquared(position(m), options.listener) : 0;
      const close = this.voices.has(m.id) ? 68 : 62;
      if (m.id !== options.aboardId && dist2 > close ** 2) continue;
      const important = m.flightLikeHell?.active || m.rite?.active || m.sprayHeld;
      const score = m.id === options.aboardId ? -1 : dist2 * (important ? .68 : 1);
      nearest.set(m.id, { m, score });
    }
    // Raze can keep burning after the chassis moves away. Allocate its field
    // from the same nearby-source budget as the machines.
    for (const field of options.razeFields ?? []) {
      if (!field.burning || field.expiresAt <= options.now || !field.center) continue;
      const dist2 = options.listener ? distanceSquared(field.center, options.listener) : 0;
      if (dist2 > 34 ** 2) continue;
      const id = 'raze-field:' + field.id;
      nearest.set(id, { m: { id, position: field.center }, score: dist2 * 1.5 + 36, field });
    }
    const audible = [...nearest.values()].sort((a,b) => a.score - b.score).slice(0, options.compact ? 2 : 3);
    const selected = new Set(audible.map(({ m }) => m.id));
    for (const id of this.voices.keys()) if (!selected.has(id)) this.#drop(id);

    for (const { m, field } of audible) {
      let voice = this.voices.get(m.id);
      const at = position(m), now = options.now;
      const spray = burningSpray(m, now);
      const camp = m.campFire?.active ? m.campFire : null;
      if (voice) {
        if (spray && !voice.spray) this.#play(m.sprayAerosol ? 'aerosolPsst' : 'sprayIgnite', m, options, at, .68);
        if (!spray && voice.spray) this.#play(voice.aerosol ? 'aerosolStop' : 'sprayOff', m, options, at, .40);
        if (camp?.settled && voice.camp && !voice.camp.settled && camp.startedAt === voice.camp.startedAt) {
          this.#play('campLatch', m, options, at, .72);
        }
      } else {
        voice = { loops: [null, null], nextOcclusionAt: -Infinity, occluded: false };
        this.voices.set(m.id, voice);
        if (spray && now - m.sprayActiveAt < .27) this.#play(m.sprayAerosol ? 'aerosolPsst' : 'sprayIgnite', m, options, at, .68);
      }
      voice.spray = spray;
      voice.aerosol = Boolean(spray && m.sprayAerosol);
      voice.camp = camp ? { startedAt: camp.startedAt, settled: camp.settled } : null;
      const place = this.#placement(at, m, options, voice);
      const surface = voice.surfaceAt == null || now >= voice.surfaceAt
        ? surfaceAt(options.world, at.x, at.z, at.y, { timber: true }) : voice.surface;
      if (now >= (voice.surfaceAt ?? -Infinity)) {
        voice.surfaceAt = now + .33;
        voice.surface = surface;
      }
      const plan = field ? [['camp', .13 + .14 * clamp01(field.radius / 10), .93], null]
        : loopPlan(m, now, spray, surface);
      for (let i = 0; i < plan.length; i++) this.#loop(voice, m, options, i, place.gain > .012 ? plan[i] : null, place);
    }
  }

  event(event, machine, options) {
    const shot = shotFor(event);
    if (!shot) return;
    this.#setContext(options);
    if (!this.#usable(options)) return;
    if (Number.isFinite(event.at) && Math.abs(options.now - event.at) > 1.1) return;
    const at = event.point ?? event.origin ?? event.center ?? (machine && position(machine));
    if (!at) return;
    const m = machine ?? { id: event.machineId };
    if (event.machineId && m.id !== event.machineId) return;
    const key = [m.id, event.type, event.at, event.phase ?? event.skill, event.componentId ?? event.playerId, event.ringId ?? event.fieldId].join(':');
    if (this.seen.has(key)) return;
    this.seen.add(key);
    if (this.seen.size > 192) this.seen.delete(this.seen.values().next().value);
    if (event.type === 'dragOonDestroyed') this.#drop(m.id);
    const [kind, gain, mix = {}] = shot;
    if (kind === 'land') mix.surface = surfaceAt(options.world, at.x, at.z, at.y, { timber: true });
    this.#play(kind, m, options, at, gain, mix);
    if (event.type === 'dragOonCampFireStarted' && event.flamesActive) this.#play('campIgnite', m, options, at, .49);
  }

  stop() {
    for (const id of this.voices.keys()) this.#drop(id);
    for (const shot of this.shots) shot.handle.stop(.08);
    this.shots.length = 0;
    this.seen.clear();
  }

  dispose() {
    this.stop();
    this.buffers.clear();
  }
}
