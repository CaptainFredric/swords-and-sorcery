// The foes I fought and have not laid eyes on since: what they die of out there is news to me (killFeedLines.mjs,
// 'remarkable.playDead'). Only my own client asks it, of what my own camera has shown.
export const SLIPPED = Object.freeze({ foughtWithin: 60, unseenFor: 5, far: 90 });

/** What goes on killing a knight after whoever did it has gone: burning, bleeding out, the ground they stand on. */
export const LINGERING = Object.freeze(new Set(['burn', 'ember', 'frostfire', 'electrical_backlash', 'one_hit_ground_fire', 'fight-flight-burning-ground', 'dragoon-flame-dot', 'dragoon-radiant-heat',
  'dragoon-raze-dot', 'dragoon-camp-fire', 'medescision-exertion', 'abyss']));
export const diedByCircumstance = (event) => LINGERING.has(event?.source) || !event?.killerId || event.killerId === event.victimId;

export class SlippedAway {
  #fought = new Map(); // id -> { fought, seen }
  clear() { this.#fought.clear(); }
  /** A blow passed between us. */
  fought(id, at) { this.#fought.set(id, { fought: at, seen: at }); }
  /** Who is worth looking for: only the ones I fought lately. */
  watched(now) {
    for (const [id, one] of this.#fought) if (now - one.fought > SLIPPED.foughtWithin || now < one.fought - 5) this.#fought.delete(id);
    return this.#fought.keys();
  }
  saw(id, at) { const one = this.#fought.get(id); if (one) one.seen = at; }
  /** Fought lately, and out of my sight for a while since. */
  gone(id, now) { const one = this.#fought.get(id); return Boolean(one) && now - one.fought <= SLIPPED.foughtWithin && now - one.seen >= SLIPPED.unseenFor; }
}

/** Could I see them from here: in front of the lens, near enough, and nothing standing between? blocked(from, to) */
export function inView(eye, forward, at, blocked, { cosine = .62, far = SLIPPED.far } = {}) {
  const d = { x: at.x - eye.x, y: at.y + 1 - eye.y, z: at.z - eye.z }, l = Math.hypot(d.x, d.y, d.z);
  if (l > far) return false;
  if (l > 1.5 && (d.x * forward.x + d.y * forward.y + d.z * forward.z) / l < cosine) return false;
  return !blocked(eye, { x: at.x, y: at.y + 1, z: at.z });
}
