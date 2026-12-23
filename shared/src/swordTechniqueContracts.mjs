import { SWORD_THROW } from './thrownSword.mjs';
// Argon contact manifest: sampled TP socket trajectory in metres, local +X right/+Y up/-Z forward.
// The animation files must be committed and validated against these same authored samples
// before visual/authority parity can be considered verified. These samples are NOT circular hit volumes.
// One 120 Hz substep on a 0.6 s revolution is 5 degrees (30 Hz authority = 20 degrees/tick).
const RIPOSTE_SAMPLES = [[0,0.674,0.908,-0.242,1.403,0.07,-0.789],[0.0166,0.63,0.992,-0.351,1.176,0.428,-1.309],[0.0332,0.561,1.086,-0.41,0.878,0.857,-1.585],[0.0498,0.454,1.194,-0.416,0.518,1.344,-1.644],[0.0664,0.361,1.23,-0.37,0.298,1.443,-1.589],[0.083,0.346,1.235,-0.367,0.257,1.433,-1.586],[0.0996,0.332,1.237,-0.362,0.213,1.412,-1.583],[0.1162,0.32,1.264,-0.386,0.152,1.465,-1.596],[0.1328,0.307,1.29,-0.408,0.087,1.518,-1.605],[0.1494,0.285,1.325,-0.433,-0.001,1.589,-1.609],[0.166,0.26,1.359,-0.454,-0.091,1.659,-1.603],[0.1826,0.238,1.385,-0.467,-0.164,1.713,-1.592],[0.1992,0.215,1.41,-0.478,-0.237,1.768,-1.575],[0.2158,0.209,1.416,-0.484,-0.245,1.784,-1.575],[0.2324,0.204,1.422,-0.489,-0.254,1.802,-1.576],[0.249,0.199,1.422,-0.529,-0.175,1.838,-1.634],[0.2656,0.193,1.417,-0.57,-0.099,1.846,-1.694],[0.2822,0.177,1.397,-0.632,0.001,1.803,-1.789],[0.2988,0.153,1.363,-0.693,0.065,1.695,-1.884],[0.3154,0.122,1.325,-0.742,0.079,1.555,-1.958],[0.332,0.082,1.279,-0.782,0.048,1.381,-2.016],[0.3486,0.066,1.261,-0.793,0.027,1.316,-2.03],[0.3652,0.049,1.244,-0.803,0,1.248,-2.041],[0.3818,0.063,1.233,-0.804,0.036,1.219,-2.042],[0.3984,0.077,1.222,-0.804,0.073,1.19,-2.042],[0.415,0.102,1.204,-0.802,0.138,1.139,-2.039],[0.4316,0.128,1.185,-0.799,0.203,1.087,-2.031],[0.4482,0.15,1.17,-0.795,0.256,1.045,-2.023],[0.4648,0.172,1.155,-0.789,0.308,1.003,-2.011],[0.4814,0.177,1.151,-0.788,0.32,0.993,-2.008],[0.498,0.182,1.148,-0.786,0.333,0.983,-2.005],[0.5146,0.195,1.14,-0.782,0.363,0.959,-1.996],[0.5312,0.208,1.131,-0.777,0.394,0.933,-1.986],[0.5478,0.231,1.116,-0.768,0.448,0.889,-1.966],[0.5644,0.255,1.101,-0.757,0.502,0.845,-1.943],[0.581,0.287,1.082,-0.74,0.574,0.785,-1.908],[0.5976,0.319,1.064,-0.721,0.647,0.726,-1.866],[0.6142,0.356,1.043,-0.695,0.73,0.657,-1.811],[0.6308,0.393,1.023,-0.665,0.812,0.588,-1.747],[0.6474,0.432,1.003,-0.629,0.897,0.517,-1.669],[0.664,0.47,0.984,-0.59,0.979,0.447,-1.583],[0.6806,0.506,0.967,-0.547,1.057,0.38,-1.488],[0.6972,0.541,0.952,-0.501,1.132,0.317,-1.384],[0.7138,0.571,0.94,-0.456,1.195,0.261,-1.282],[0.7304,0.599,0.93,-0.408,1.254,0.209,-1.173],[0.747,0.62,0.922,-0.367,1.298,0.169,-1.079],[0.7636,0.641,0.916,-0.324,1.339,0.132,-0.981],[0.7802,0.653,0.913,-0.295,1.364,0.108,-0.912],[0.7968,0.666,0.91,-0.264,1.387,0.086,-0.842],[0.8134,0.67,0.909,-0.253,1.395,0.078,-0.815],[0.83,0.674,0.908,-0.242,1.403,0.07,-0.789]];
const WHIRL_SAMPLES = [[0,0.223,1.249,-0.636,-0.059,1.237,-1.842],[0.0167,0.327,1.249,-0.588,0.259,1.237,-1.825],[0.0333,0.42,1.249,-0.523,0.568,1.237,-1.752],[0.05,0.501,1.249,-0.442,0.86,1.237,-1.627],[0.0667,0.567,1.249,-0.348,1.127,1.237,-1.453],[0.0833,0.615,1.249,-0.245,1.358,1.237,-1.237],[0.1,0.645,1.249,-0.135,1.549,1.237,-0.982],[0.1167,0.655,1.249,-0.021,1.692,1.237,-0.698],[0.1333,0.645,1.249,0.092,1.784,1.237,-0.395],[0.15,0.616,1.249,0.203,1.822,1.237,-0.079],[0.1667,0.568,1.249,0.307,1.805,1.237,0.239],[0.1833,0.503,1.249,0.4,1.732,1.237,0.548],[0.2,0.422,1.249,0.481,1.607,1.237,0.84],[0.2167,0.328,1.249,0.547,1.433,1.237,1.107],[0.2333,0.225,1.249,0.595,1.217,1.237,1.338],[0.25,0.115,1.249,0.625,0.962,1.237,1.529],[0.2667,0.001,1.249,0.635,0.678,1.237,1.673],[0.2833,-0.113,1.249,0.625,0.375,1.237,1.764],[0.3,-0.223,1.249,0.596,0.059,1.237,1.802],[0.3167,-0.327,1.249,0.548,-0.259,1.237,1.785],[0.3333,-0.42,1.249,0.483,-0.568,1.237,1.712],[0.35,-0.501,1.249,0.402,-0.86,1.237,1.587],[0.3667,-0.567,1.249,0.308,-1.127,1.237,1.413],[0.3833,-0.615,1.249,0.205,-1.358,1.237,1.197],[0.4,-0.645,1.249,0.095,-1.549,1.237,0.942],[0.4167,-0.655,1.249,-0.019,-1.692,1.237,0.658],[0.4333,-0.645,1.249,-0.133,-1.784,1.237,0.355],[0.45,-0.616,1.249,-0.243,-1.822,1.237,0.038],[0.4667,-0.568,1.249,-0.347,-1.805,1.237,-0.279],[0.4833,-0.503,1.249,-0.44,-1.732,1.237,-0.588],[0.5,-0.422,1.249,-0.521,-1.607,1.237,-0.88],[0.5167,-0.328,1.249,-0.587,-1.433,1.237,-1.147],[0.5333,-0.225,1.249,-0.635,-1.217,1.237,-1.378],[0.55,-0.115,1.249,-0.665,-0.962,1.237,-1.569],[0.5667,-0.001,1.249,-0.675,-0.678,1.237,-1.712],[0.5833,0.113,1.249,-0.665,-0.375,1.237,-1.804],[0.6,0.223,1.249,-0.636,-0.059,1.237,-1.842]];

// How long the authored revolution is (the clip's, and the samples' above), and how long the game's takes: the same
// turn, a third faster. The clip is played at the game's pace (spellbladeAnimationPlan.mjs), so the two stay one blade.
export const WHIRL_CLIP_SECONDS = .6;
const WHIRL_SECONDS = .45;

const track = (samples, pace = 1) => Object.freeze(samples.map(([time,x,y,z,tx,ty,tz]) =>
  Object.freeze({time:time*pace,base:Object.freeze({x,y,z}),tip:Object.freeze({x:tx,y:ty,z:tz})})));

export const TECHNIQUE_IDS = Object.freeze(['rigid_riposte','whirl_wind','to_the_point']);
export function normalizeSwordTechnique(id) {
  return TECHNIQUE_IDS.includes(id) ? id : 'rigid_riposte';
}
export const SWORD_TECHNIQUE_CONTRACTS = Object.freeze({
  rigid_riposte: Object.freeze({
    id:'rigid_riposte',kind:'riposte',damage:{clean:24,grazing:20},cooldown:10,
    braceFrom:0,braceUntil:.22,activeFrom:.22,activeUntil:.48,recovery:.35,
    lungeDistance:5.7,bodyContactRadius:.18,interceptRadius:.16,track:track(RIPOSTE_SAMPLES),
    // From the moment it begins until the thrust is nearly spent, a melee blow from in front of him is turned and its
    // striker sent reeling, whether or not it would have met the steel itself: so many of them in one use. Degrees to
    // either side of the way he goes. His back and flanks are his own affair, and so is anything thrown by a palm.
    shelter:Object.freeze({until:.42,halfDeg:62,catches:3}),
  }),
  whirl_wind: Object.freeze({
    id:'whirl_wind',kind:'whirl',damage:{clean:18,grazing:14},cooldown:10,
    activeFrom:0,activeUntil:WHIRL_SECONDS,recovery:.25,revolutionSeconds:WHIRL_SECONDS,
    // Held, it goes on for as long as there is Prowess for another turn: nothing else ends it but a Stagger, a Parry or
    // a broken guard. (The climb on a Gale is the 8.3 m/s it was: less each turn, since the turns come faster.)
    extraRevolutionCost:15,galeAscentPerRevolution:3.75,
    // Its blade goes on through what it meets: a machine is cut once each turn, as a knight is; a wall only rings.
    // A wall still shelters whoever is behind it.
    cutsThrough:true,
    // Turns come faster, so each weighs less on a guard and on a knight's balance: the same each second as before.
    weight:.75,
    // Where the blade is, it guards: a physical blow from a bearing the blade is at, or about to be at, meets it. Degrees
    // ahead of the blade (the way it turns) and behind it; a third of the circle in all, and it moves.
    ward:Object.freeze({ahead:75,behind:45,reach:3.4,vertical:1.35}),
    track:track(WHIRL_SAMPLES,WHIRL_SECONDS/WHIRL_CLIP_SECONDS),
  }),
  // To the Point: the sword is thrown, and has to be had back (thrownSword.mjs). It cuts nothing on its way out of the
  // hand (no track), and its cooldown runs from when the sword is his again.
  to_the_point: Object.freeze({
    id:'to_the_point',kind:'throw',damage:{clean:SWORD_THROW.damage[1],grazing:SWORD_THROW.damage[0]},cooldown:7,
    activeFrom:SWORD_THROW.startup,activeUntil:SWORD_THROW.startup,recovery:SWORD_THROW.recovery,track:Object.freeze([]),
  }),
});

/**
 * Gale-assisted Whirl ascent: while a Whirl is live (not in its recovery), its owner carries Gale and holds Jump, the
 * knight rises `galeAscentPerRevolution` metres each revolution. The upward speed it holds (m/s), or null. One rule for
 * the server (shared/sim/combat.mjs) and for the owner's own prediction (client/game/predictMovement.mjs), so the
 * climb a player sees is the climb the server makes, not a fall the next snapshot corrects.
 * technique: the server's action ({ contract, phase }) or its snapshot view ({ id, phase }).
 */
export function galeWhirlLiftSpeed(technique, spell, jumpHeld) {
  if (!technique || spell !== 'gale' || !jumpHeld || technique.phase === 'recovery' || technique.phase === 'interrupted') return null;
  const contract = technique.contract ?? SWORD_TECHNIQUE_CONTRACTS[technique.id];
  if (contract?.kind !== 'whirl') return null;
  return (contract.galeAscentPerRevolution ?? 5) / contract.revolutionSeconds;
}

/** Whether a held Whirl will be given another turn after this one: while there is Prowess for it. */
export function whirlGoesOn(contract, prowess, revolutions = 1) {
  return contract?.kind === 'whirl' && contract.extraRevolutionCost > 0 && revolutions < (contract.maxRevolutions ?? Infinity)
    && (prowess ?? 0) >= contract.extraRevolutionCost;
}
