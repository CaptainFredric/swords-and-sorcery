// One authoritative balance reference for the armored SO-FIST-ICATION piston.
// The ordinary Spellblade gauntlet is a different weapon.
// maximum: with the whole weight of the carriage charging behind it. fistPower: how much of that is there (0..1), from
// the piston's speed and the carriage's own.
export const SO_FIST_PISTON=Object.freeze({minimum:90,maximum:150});
export const fistPower=(pistonSpeed,carriageSpeed=0)=>Math.max(0,Math.min(1,(pistonSpeed+Math.max(0,carriageSpeed)-4.4)/8.2));
