import { rivalGuidance } from './tutorialGuidance.mjs';
import { projectToScreen } from '../ui/screenProjection.mjs';
import { toldToLeave } from './tutorialScript.mjs';
import { isTitle, isBlocking } from './TutorialView.mjs';

const PROXIMITY_SUPPRESS_DIST = 5.5;
const COMBAT_CLOSE_DIST = 3.5;
const COMBAT_MODES = new Set(['duel', 'guard-lesson', 'target', 'terms', 'mirror', 'final-fight', 'final-guard']);

/**
 * Calculates screen projection and metadata for the Rival / Passage objective marker.
 *
 * Distinguishes between tracking Rival directly (labeled 'RIVAL' with distance to Rival)
 * and guiding through impassable terrain/barriers (labeled 'GATEWAY' or 'PASSAGE' with distance to it).
 *
 * @param {object} params
 * @param {object} [params.session] Active TutorialSession if any
 * @param {object} params.local Local player state ({ position: {x, y, z}, alive, health })
 * @param {object} params.snapshot Current game snapshot
 * @param {object} params.camera Camera object (Three.js or mock)
 * @param {object} [params.THREE]
 * @returns {{ x: number, y: number, clamped: boolean, isBehind: boolean, angle: number, dist: number, name: string } | null}
 */
export function computeRivalWaypoint({ session, local, snapshot, camera, THREE } = {}) {
  if (!snapshot?.tutorial && !session) return null;
  if (!local || local.health <= 0 || (local.alive !== undefined && !local.alive)) return null;

  if (session) {
    if (session.director?.state && session.director.state !== 'running') return null;
    const progress = session.director?.progress;
    if (progress) {
      if (['complete', 'completed'].includes(progress.state)) return null;
      const beat = progress.current;
      if (isTitle(beat) || isBlocking(beat)) return null;
    }
    if (session.director?.facts?.has('rival-defeated')) return null;
  }

  let rivalPos = null;
  if (session?.rivalId) {
    const actor = session.host?.room?.players?.get(session.rivalId);
    if (actor) rivalPos = actor.position;
  }
  if (!rivalPos && snapshot?.players) {
    const localId = local.id ?? session?.host?.player?.id;
    const snapRival = snapshot.players.find(p => p.id !== localId);
    if (snapRival) rivalPos = snapRival.position;
  }
  if (!rivalPos) return null;

  const playerPos = local.position;
  // him, or the next way through whatever stands between them
  const { kind, name, target: targetPos, distance: dist } = rivalGuidance(playerPos, rivalPos, { leaving: toldToLeave(session?.director?.progress) });
  const isPassage = kind !== 'rival', passageKind = isPassage ? kind : null;
  const heightOffset = isPassage ? 1.6 : 2.3;
  const rivalDist = Math.hypot(rivalPos.x - playerPos.x, rivalPos.z - playerPos.z);

  const projected = projectToScreen(targetPos, camera, { heightOffset, THREE });
  if (!projected) return null;

  // Proximity suppression:
  // For direct Rival tracking, hide when Rival is in close view to prevent obscuring face/action
  if (!isPassage && !projected.clamped && rivalDist <= PROXIMITY_SUPPRESS_DIST) {
    return null;
  }
  // For passage guidance, hide when the player is right at the threshold
  if (isPassage && !projected.clamped && dist <= 2.0) {
    return null;
  }

  // Close combat suppression
  const inCombat = COMBAT_MODES.has(session?.rival?.mode);
  if (inCombat && rivalDist <= COMBAT_CLOSE_DIST) {
    return null;
  }

  return {
    x: projected.x,
    y: projected.y,
    clamped: projected.clamped,
    isBehind: projected.isBehind,
    angle: projected.angle,
    dist,
    name,
    passageKind,
  };
}
