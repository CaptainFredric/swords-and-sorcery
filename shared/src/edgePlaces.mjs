// Edge of Victory's places: a knight's is how many outlasted him, and one (the last standing is first).

/** `edge`: the snapshot's (or the room's) edgeOfVictory state; while he stands his place is the best still open to him. */
export function edgePlace(edge, playerId) {
  const out = (edge?.eliminated ?? []).findIndex((p) => p.id === playerId);
  return out < 0 ? 1 : (edge.eliminated.length - out) + (edge.remaining?.length ?? 0);
}

export const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n % 10] ?? 'TH'}`;
