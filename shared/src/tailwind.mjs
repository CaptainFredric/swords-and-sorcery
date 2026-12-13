// Tailwind (Medescision's Gale infusion on an ally): the next jump or dash carries further, and the knight falls
// slowly after it until they land. One use per Gale load. Shared by the host's movement and the owner's prediction.
export const TAILWIND = Object.freeze({ jump: 1.2, dash: 1.5, fallGravity: 0.45, maxFall: 7 });

/** A fresh Tailwind with `uses` boosts. */
export const grantTailwind = (nowSec, uses = 1) => ({ at: nowSec, uses, active: null });

/**
 * One movement step. `grounded`: before the step; `jumpPressed`: a jump leaving the ground now; `inDash`/`dashUntil`:
 * a dash under way; `falling`: vertical speed at or below zero. Returns this step's { jump, dash, fall } and the
 * Tailwind after it (null when the last boost has landed).
 */
export function tailwindStep(tailwind, { jumpPressed = false, inDash = false, dashUntil = null, grounded = true, falling = false }, nowSec) {
  if (!tailwind) return { jump: 1, dash: 1, fall: null, tailwind: null };
  let t = tailwind, jump = 1, dash = 1;
  if (!t.active && (t.uses ?? 0) > 0) {
    if (inDash) { t = { ...t, uses: t.uses - 1, active: { kind: 'dash', dashUntil, left: !grounded } }; }
    else if (jumpPressed && grounded) { t = { ...t, uses: t.uses - 1, active: { kind: 'jump', dashUntil: null, left: false } }; jump = TAILWIND.jump; }
  }
  const a = t.active;
  if (!a) return { jump, dash, fall: null, tailwind: t };
  if (a.kind === 'dash' && nowSec < (a.dashUntil ?? -Infinity)) dash = TAILWIND.dash;
  if (!grounded && !a.left) t = { ...t, active: { ...a, left: true } };
  const fall = !grounded && falling ? { gravity: TAILWIND.fallGravity, maxFall: TAILWIND.maxFall } : null;
  const done = grounded && jump === 1 && (a.kind === 'jump' ? a.left : nowSec >= (a.dashUntil ?? -Infinity));
  if (done) t = (t.uses ?? 0) > 0 ? { ...t, active: null } : null;
  return { jump, dash, fall, tailwind: t };
}
