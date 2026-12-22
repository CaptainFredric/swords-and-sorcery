// Restless Day: real, collision-matched outer/inner curtains and defender-held ramparts.
// The walls cannot be bypassed around the field; mobile siege ladders supply the frontal ascent.
import { TEAMS } from '../src/teams.mjs';
const floor=(id,x,z,w,d,y=0,material='stone')=>({id,center:[x,y-.18,z],size:[w,.36,d],y,material});
const solid=(id,x,y,z,w,h,d,material='stone',extra={})=>({id,center:[x,y,z],size:[w,h,d],material,...extra});
const ramp=(id,minX,maxX,minZ,maxZ,startY,endY)=>({id,axis:'z',minX,maxX,minZ,maxZ,startY,endY});
const spawn=(x,z,team,phase=0)=>({x,y:0,z,team,phase,yaw:team===TEAMS.ATTACKERS?Math.PI:0});
const walls=Object.freeze([
  {id:'outer',z:-24,height:6,landingZ:-16,approachZ:-31},
  {id:'inner',z:22,height:7,landingZ:32,approachZ:14},
]);
const floors=[
  floor('field',0,-65,56,82),floor('outer-yard',0,-1,56,46),
  floor('inner-yard',0,37,56,30),floor('final-court',0,74,56,44),
  floor('outer-rampart',0,-24,48,3.6,6),
  floor('inner-rampart',0,22,46,4.2,7),
  floor('renowner-dais',0,56,14,14,.75),
];
const ramps=[
  ramp('outer-west-defender',-22,-17,-22.5,-8,6,0),
  ramp('outer-east-defender',17,22,-22.5,-8,6,0),
  ramp('inner-east-defender',17,22,23.9,39,7,0),
  ramp('renowner-dais-approach',-5.5,5.5,47.2,49.0,0,.75),
];
const solids=[
  solid('boundary-west',-28.2,3,-5.5,1.6,6,203),
  solid('boundary-east',28.2,3,-5.5,1.6,6,203),
  solid('boundary-front',0,3,-106.5,57,6,1.4),
  solid('boundary-rear',0,3,96,57,6,1.4),
  // Structural curtain stones: complete collision from ground to battlement.
  solid('outer-curtain-west',-13.5,3,-24,21,6,2.2),
  solid('outer-curtain-east',13.5,3,-24,21,6,2.2),
  solid('outer-gate',0,3,-24,6,6,2.2,'timber'),
  solid('inner-curtain-west',-13.5,3.5,22,21,7,2.5),
  solid('inner-curtain-east',13.5,3.5,22,21,7,2.5),
  solid('inner-gate',0,3.5,22,6,7,2.5,'timber'),
  ...[-23,-11,11,23].map((x,i)=>solid('outer-merlon-'+i,x,6.58,-25.37,1.5,1.16,.7)),
  ...[-22,-9,9,22].map((x,i)=>solid('inner-merlon-'+i,x,7.68,20.33,1.8,1.36,.76)),
  // Two tactically different approaches: exposed field, then tight barricaded court.
  solid('outer-breastwork-left',-14,.8,-37,5,1.6,1.1,'timber',{draw:false}),
  solid('outer-breastwork-right',21,.8,-38,4,1.6,1.1,'timber',{draw:false}),
  solid('outer-earthwork-left',-16,.7,-52,3.6,1.4,1.2,'timber',{draw:false}),
  solid('outer-earthwork-right',20.5,.7,-52,3.6,1.4,1.2,'timber',{draw:false}),
  // Staging area supply wagons, pavilions & logistics
  solid('staging-tent-west',-22,1.2,-92,3.6,2.4,4.8,'timber',{draw:false}),
  solid('staging-tent-east',22,1.2,-92,3.6,2.4,4.8,'timber',{draw:false}),
  solid('staging-wagon-west',-21,1.1,-84,3.2,2.2,5.0,'timber',{draw:false}),
  solid('staging-wagon-east',21,1.1,-84,3.2,2.2,5.0,'timber',{draw:false}),
  solid('staging-shot-crates-west',-16,.6,-72,2.0,1.2,2.4,'timber',{draw:false}),
  solid('staging-shot-crates-east',21,.6,-74,2.2,1.2,2.4,'timber',{draw:false}),
  // Outer yard (Bailey) — enriched garrison quarter, well, stables, cover & supply lines
  solid('inner-sally-cover-left',-15,1.1,10,4,2.2,1.5,'timber',{draw:false}),
  solid('inner-sally-cover-right',13,.8,7,5,1.6,1.5,'timber',{draw:false}),
  solid('inner-forge-hearth',-20,1.25,3.1,3.6,2.5,1.3,'stone',{draw:false}),
  solid('inner-forge-anvil',-20,.55,1.4,.9,1.1,.9,'iron',{draw:false}),
  solid('bailey-well',-11.5,.6,-6,2.4,1.2,2.4,'stone',{draw:false}),
  solid('bailey-barricade-west',-11.5,.65,-13.5,4.4,1.3,1.1,'stone',{draw:false}),
  solid('bailey-timber-stack',-21.5,.6,-2.5,2.8,1.2,3.2,'timber',{draw:false}),
  solid('bailey-crates-west',-16.5,.55,-2.5,2.0,1.1,2.0,'timber',{draw:false}),
  solid('bailey-shed-east',23.4,1.65,-.6,4.4,3.3,6.0,'timber',{draw:false}),
  solid('bailey-hay-east',19.8,.55,.2,1.3,1.1,1.8,'timber',{draw:false}),
  solid('bailey-cart-east',10.5,.75,-5.5,3.0,1.5,2.0,'timber',{draw:false}),
  solid('bailey-archery-east',24.4,1.1,12.5,1.2,2.2,3.4,'timber',{draw:false}),
  // Solid foundation cores eliminating hollow under-floor cavities without poking through ramps:
  solid('renowner-dais-core',0,0.375,56.225,14,0.75,13.55,'stone'),
  solid('renowner-dais-corner-west',-6.4,0.375,49.225,1.2,0.75,0.45,'stone'),
  solid('renowner-dais-corner-east',6.4,0.375,49.225,1.2,0.75,0.45,'stone'),
  solid('outer-west-defender-footing',-19.5,0.8,-14.75,4.8,1.6,4.5,'stone'),
  solid('outer-west-defender-step',-19.5,0.25,-11.15,4.8,0.5,2.7,'stone'),
  solid('outer-east-defender-footing',19.5,0.8,-14.75,4.8,1.6,4.5,'stone'),
  solid('outer-east-defender-step',19.5,0.25,-11.15,4.8,0.5,2.7,'stone'),
  solid('inner-east-defender-footing',19.5,1.05,31.15,4.8,2.1,5.3,'stone'),
  solid('inner-east-defender-step',19.5,0.31,35.45,4.8,0.62,3.3,'stone'),
  solid('inner-masonry-stockpile',20,.6,4,2.6,1.2,2.0,'stone',{draw:false}),
  // Expanded Final Court colonnade, rear tribunal apse & cloister benches
  solid('final-court-column-left',-15,3.1,48,2.2,6.2,2.2,'stone',{draw:false}),
  solid('final-court-column-right',15,3.1,48,2.2,6.2,2.2,'stone',{draw:false}),
  solid('final-court-column-rear-left',-15,3.1,64,2.2,6.2,2.2,'stone',{draw:false}),
  solid('final-court-column-rear-right',15,3.1,64,2.2,6.2,2.2,'stone',{draw:false}),
  solid('final-court-column-far-left',-15,3.1,80,2.2,6.2,2.2,'stone',{draw:false}),
  solid('final-court-column-far-right',15,3.1,80,2.2,6.2,2.2,'stone',{draw:false}),
  solid('final-court-apse-west',-9,3.6,86,10,7.2,2.2,'stone',{draw:false}),
  solid('final-court-apse-east',9,3.6,86,10,7.2,2.2,'stone',{draw:false}),
  solid('final-court-bench-west-1',-22,.45,62,1.4,.9,4.2,'stone',{draw:false}),
  solid('final-court-bench-east-1',22,.45,62,1.4,.9,4.2,'stone',{draw:false}),
  solid('final-court-bench-west-2',-22,.45,74,1.4,.9,4.2,'stone',{draw:false}),
  solid('final-court-bench-east-2',22,.45,74,1.4,.9,4.2,'stone',{draw:false}),
  solid('dais-balustrade-left',-6.7,1.2,56,.6,.9,12.6,'brass'),
  solid('dais-balustrade-right',6.7,1.2,56,.6,.9,12.6,'brass'),
  solid('renowner-podium',0,.7,56,5.6,1.4,5.6,'brass'),
  // The upper effigy is the actual destructible hit volume, not the fixed podium.
  solid('renowner-body',0,4,56,3.1,5.1,2.8,'iron'),
];
const spawnPoints=[
  ...[-18,-10,0,8,19].map(x=>spawn(x,-90,TEAMS.ATTACKERS,0)),
  ...[-15,-7,0,7,15].map(x=>spawn(x,-5,TEAMS.ATTACKERS,1)),
  ...[-15,-7,0,7,15].map(x=>spawn(x,35,TEAMS.ATTACKERS,2)),
  ...[-15,0,15].map(x=>({...spawn(x,-24,TEAMS.DEFENDERS,0),y:6})),
  ...[-11,11].map(x=>spawn(x,-15,TEAMS.DEFENDERS,0)),
];
// Navigational nodes reflect *supported* surfaces; no ground-level node is
// allowed inside a curtain wall. Static components are intentionally isolated
// until an attacker deploys a ladder or destroys a gate. Dynamic links are
// generated from the authoritative geometry in withRestlessLadders().
const nodes=[];
const node=(x,y,z,id)=>nodes.push({id:id??'rd-'+x+'-'+y+'-'+z,x,y,z});
for(const z of [-90,-76,-62,-48,-35,-29])
  for(const x of [-19,-9,0,9,19])node(x,0,z);
for(const z of [-16,-3,10,15])
  for(const x of z===-16?[-12,-6,0,6,12]:[-19,-9,0,9,19])node(x,0,z);
for(const z of [39.5,46,55,65,76,88])
  for(const x of [-19,-9,0,9,19]){
    // A real solid brass podium occupies the central 5.6 m at z=55.
    if(z===55&&x===0)continue;
    node(x,0,z);
  }
node(0,0,47.2);node(0,.375,48.1);node(0,.75,49.4);
for(const x of [-19,-9,0,9,19])node(x,6,-23.4,'rd-outer-walk-'+x);
for(const x of [-19,-9,0,9,19])node(x,7,22.8,'rd-inner-walk-'+x);
for(const x of [-19,19]){ // two rear approaches to the outer battlement
  node(x,0,-7.8);node(x,3,-15.25);node(x,6,-22.5);
}
node(19,0,39.4);node(19,3.5,31.4);node(19,7,23.9);
export const RESTLESS_DAY_WORLD=Object.freeze({
  id:'restless-day',name:'Restless Day',floors,ramps,solids,spawnPoints,walls,
  structures:Object.freeze([
    {id:'outer-gate',name:'Outer gate',profile:'reinforcedTimber',team:TEAMS.DEFENDERS,solidIds:['outer-gate']},
    {id:'inner-gate',name:'Inner gate',profile:'reinforcedTimber',team:TEAMS.DEFENDERS,solidIds:['inner-gate']},
    {id:'rightful-renowner',name:'The Rightful Renowner',
      profile:'renowner',team:TEAMS.DEFENDERS,solidIds:['renowner-body']},
  ]),
  // Existing machine instances, not a mode-specific mechanical imitation.
  ballistaEmplacement:Object.freeze({id:'restless-ballista',x:15,y:0,z:-77,
    baseYaw:Math.PI,team:TEAMS.ATTACKERS,interactRadius:3.2}),
  siegeEmplacements:Object.freeze([
    {id:'restless-ram',type:'so-fist-ication',team:TEAMS.ATTACKERS,phases:[0,1,2],
      x:-4,y:0,z:-76,heading:Math.PI},
  ]),
  defenderSiegeEmplacements:Object.freeze([
    {id:'restless-def-ballista',type:'bi-bye-llista',team:TEAMS.DEFENDERS,
      x:11.5,y:0,z:-14.5,baseYaw:0,interactRadius:3.2},
    {id:'restless-def-ram',type:'so-fist-ication',team:TEAMS.DEFENDERS,
      x:-10.5,y:0,z:36.0,heading:0},
  ]),
  navigation:Object.freeze({nodes}),
  bounds:Object.freeze({minX:-28,maxX:28,minZ:-105,maxZ:96}),abyssY:-28,
  restlessDay:Object.freeze({renowner:{x:0,y:1.4,z:56},ladders:[
    {id:'ladder-a',x:-10,z:-68},{id:'ladder-b',x:10,z:-68}],
  }),
});
