// What a victor was up against, from what is on this screen: how many he has felled since his own last fall, how badly
// hurt he is, and whether he was alone against more than the one he felled.
const NEAR = 9, HURT = 0.3;

/** { felled, hurt, outnumbered } for the knight credited with a death, or null when nobody is. */
export function oddsAgainst(event, players = [], felled = 0) {
  const victor = event?.killerId && event.killerId !== event.victimId ? players?.find((p) => p.id === event.killerId) : null;
  if (!victor) return null;
  const beside = (p) => p.id !== victor.id && p.id !== event.victimId && p.alive && p.position && victor.position
    && p.actorKind !== 'dummy' && Math.hypot(p.position.x - victor.position.x, p.position.z - victor.position.z) <= NEAR;
  const friend = (p) => Boolean(victor.team && p.team === victor.team);
  const near = players.filter(beside);
  return {
    felled: felled ?? 0,
    hurt: victor.alive !== false && Number.isFinite(victor.health) && victor.health <= (victor.maxHealth ?? 100) * HURT,
    outnumbered: near.some((p) => !friend(p)) && !near.some(friend),
  };
}
