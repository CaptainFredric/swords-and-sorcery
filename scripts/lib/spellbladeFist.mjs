// The sword fist's own bone (client/game/swordFist.mjs says why): fist.R, a child of hand.R on the middle of the grip,
// which everything of the glove rides instead of the hand, its fingers with it. At rest it does nothing.
const FIST = 'fist.R', HAND = 'hand.R', FOREARM = 'forearm.R';
const at = (m, p, w = 1) => [0, 1, 2].map((r) => m[r] * p[0] + m[r + 4] * p[1] + m[r + 8] * p[2] + m[r + 12] * w);
const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };

/** The bone put between the hand and its fingers in `doc` (a skeleton and its clips), `centre` from the hand's joint. Its node's number. */
export function placeFist(doc, centre, extras) {
  const hand = doc.nodes.find((n) => n.name === HAND), fingers = hand.children.filter((i) => /^(finger|thumb)_/.test(doc.nodes[i].name));
  if (fingers.length !== 5) throw Error(`The sword hand has ${fingers.length} fingers`);
  for (const i of fingers) doc.nodes[i].translation = doc.nodes[i].translation.map((x, c) => x - centre[c]);
  // (a finger turns at its knuckle and never leaves it: three Whirl clips, baked, let them drift up to a centimetre)
  for (const a of doc.animations) a.channels = a.channels.filter((c) => !(c.target.path === 'translation' && fingers.includes(c.target.node)));
  hand.children = [...hand.children.filter((i) => !fingers.includes(i)), doc.nodes.length];
  return doc.nodes.push({ name: FIST, translation: centre, children: fingers, ...(extras ? { extras } : {}) }) - 1;
}

/** Adds the bone to `doc` (a Builder's `b`): `grip` is the candidate's own { centre, axis, cuff } (hands.py), at rest, in
 * the model's space; `bind` the inverse bind matrices by bone. Its joint's number. */
export function addFist(b, bind, grip) {
  const { doc } = b, skin = doc.skins[0], centre = at(bind.get(HAND), grip.centre), axis = unit(at(bind.get(HAND), grip.axis, 0));
  const cuff = at(bind.get(HAND), grip.cuff).map((x, i) => x - centre[i]), along = cuff.reduce((a, x, i) => a + x * axis[i], 0);
  const fist = placeFist(doc, centre, { axis, zero: unit(cuff.map((x, i) => x - axis[i] * along)), cuff: at(bind.get(FOREARM), grip.cuff) });
  const own = [...bind.get(HAND)];                        // (the hand's, and then back by as far as the fist is out from it)
  for (let c = 0; c < 3; c += 1) own[12 + c] -= centre[c];
  const all = [...skin.joints.map((j) => bind.get(doc.nodes[j].name)), own].flat();
  skin.joints.push(fist);
  skin.inverseBindMatrices = b.accessor(new Float32Array(all), 5126, 'MAT4');
  return skin.joints.length - 1;
}
