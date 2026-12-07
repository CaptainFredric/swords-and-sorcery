// One source of truth for player-equippable siege techniques. Equipment is
// personal; mechanical cooldowns, ammunition and damage stay on the machine.
export const SIEGE_LOADOUT_DEFAULT=Object.freeze({
 biBye:'boltToTheOccasion',soFist:'beatToThePunch',fightFlight:'fireAwayRightHere',dragOon:'razeThePasture',medescision:'dontTakeItOut'
});
export const SIEGE_SKILL_OPTIONS=Object.freeze({
 biBye:Object.freeze(['boltToTheOccasion','coldHowTouching','lookAroundAndFindOut']),
 soFist:Object.freeze(['beatToThePunch','longArmToTheJaw','hellpingHand']),
 fightFlight:Object.freeze(['fireAwayRightHere','narrowToOne','doNotStopMyAscension']),
 dragOon:Object.freeze(['razeThePasture','flightLikeHell','brimmingWithPotential']),
 medescision:Object.freeze(['dontTakeItOut','spearerOfBadNews','infucision'])
});
export const SIEGE_SKILL_NAMES=Object.freeze({
 boltToTheOccasion:'Bolt to the Occasion',
 coldHowTouching:'Cold, How Touching',
 lookAroundAndFindOut:'Look Around and Find Out',
 beatToThePunch:'Beat to the Punch',
 longArmToTheJaw:'Long Arm to the Jaw',
 hellpingHand:'HELLping Hand',
 fireAwayRightHere:"Fire Away? I'm Right Here.",
 narrowToOne:'Narrow to One',
 doNotStopMyAscension:'Do Not Stop My Ascension!',
 razeThePasture:'Raze the Pasture',
 flightLikeHell:'Flight Like Hell',
 campFire:'Camp Fire',
 brimmingWithPotential:'Brimming with Potential',
 dontTakeItOut:"Don't Take It Out!",
 spearerOfBadNews:'Spearer of Bad News',
 infucision:'Infucision'
});
export function normalizeSiegeLoadout(input){
 const canonical=Object.fromEntries(['biBye','soFist','fightFlight'].map(machine=>[
   machine,SIEGE_SKILL_OPTIONS[machine].includes(input?.[machine])?input[machine]:SIEGE_LOADOUT_DEFAULT[machine],
 ]));
 if(input&&Object.prototype.hasOwnProperty.call(input,'dragOon')){
   canonical.dragOon=SIEGE_SKILL_OPTIONS.dragOon.includes(input.dragOon)?input.dragOon:SIEGE_LOADOUT_DEFAULT.dragOon;
 }
 if(input&&Object.prototype.hasOwnProperty.call(input,'medescision')){
   canonical.medescision=SIEGE_SKILL_OPTIONS.medescision.includes(input.medescision)?input.medescision:SIEGE_LOADOUT_DEFAULT.medescision;
 }
 return canonical;
}
export function selectedSiegeSkill(actor,machine){
 const raw=actor?.siegeLoadout?.[machine];
 return SIEGE_SKILL_OPTIONS[machine]?.includes(raw)?raw:SIEGE_LOADOUT_DEFAULT[machine];
}
