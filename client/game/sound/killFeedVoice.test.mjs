import test from 'node:test';
import assert from 'node:assert/strict';
import {feedVoicePreference} from './killFeedVoice.mjs';
import {VoiceDirector, VOICE_LINES} from './voiceRules.mjs';
import {LINES_BY_ID} from '../killFeedLines.mjs';

const death={source:'dragoon-flight-like-hell',victimId:'p',killerId:'r',at:10,respawnAt:15};
const pick=(id,event=death,roll=0)=>feedVoicePreference(id,event,{roll:()=>roll});
test('rocket science is a conditional victim reply to mechanical damage, not a new killfeed roll',()=>{
 const id='dragoon.inferno.rocketScience';
 assert.deepEqual(pick(id,death,.749),{line:'magicDefeat',speaker:'p'});
 assert.equal(pick(id,death,.75),null);
 assert.equal(pick('dragoon.inferno.umbrella'),null);
 assert.equal(pick(null),null);
 assert.equal(pick(id,{...death,source:'fireball'}),null);
 const chosen=Array.from({length:10000},(_,i)=>feedVoicePreference(id,{...death,at:i/30})).filter(Boolean).length;
 assert.ok(chosen>7250&&chosen<7750,chosen);
});
test('pair ids exist, each uses its actual attacker or victim and never invents a killer',()=>{
 for(const [id,line,role,source] of [
  ['dragoon.inferno.showers','funLifetime','r','dragoon-flight-like-hell'],['dragoon.crushed.covered','wrongRest','p','dragoon-landing-crush'],
  ['remark.remembered','goodLuckForgettingMe','p','sword'],['lightning.insulate','armorHoldingBack','p','line_of_conduct'],
  ['sunder.staggering','staggerDisplay','r','rupture'],['fist.punch.offered','handshakePayoff','r','so-fist'],
  ['fist.punch.handshake','handshakePayoff','r','so-fist'],['dragoon.burnout.line','dismissed','r','dragoon-flame-dot'],['burn.stopped','choseNotSurvive','r','burn'],
  ['abyss.credited.sent','underworld','p','abyss'],
 ]) {
  assert.ok(LINES_BY_ID.has(id),id);assert.ok(VOICE_LINES[line],line);
  const event={...death,source,steeled:true};
  assert.deepEqual(pick(id,event),{line,speaker:role});
  if(id==='lightning.insulate')assert.equal(pick(id,{...event,steeled:false}),null);
  if(role==='r')assert.equal(pick(id,{...event,killerId:'p'}),null);
  assert.equal(pick(id,event,.95),null);
 }
});
test('a nap has its opening only with a real upcoming respawn; grounded variants credit the attacker',()=>{
 const nap='sword.putDown', fallDeath={...death,source:'sword'};
 assert.deepEqual(pick(nap,fallDeath),{line:'briefNap',speaker:'p',part:0,opens:'nap'});
 for(const e of [{...fallDeath,respawnAt:null},{...fallDeath,decisive:true},{...fallDeath,respawnAt:10}])assert.equal(pick(nap,e),null);
 assert.equal(feedVoicePreference(nap,fallDeath,{practice:true,roll:()=>0}),null);
 for(const id of ['abyss.credited.grounded','abyss.credited.courtesy']){
  const fall={...death,source:'abyss'};
  assert.deepEqual(pick(id,fall),{line:'youreGrounded',speaker:'r'});
  assert.deepEqual(pick(id,fall,.65),{line:'thinkAbout',speaker:'r'});
  assert.equal(pick(id,{...fall,killerId:null}),null);
 }
});
test('conditional preference still respects director cooldown, protected speakers and simultaneous speech',()=>{
 const director=new VoiceDirector({rand:()=>0});
 const opts={chanceScale:1/VOICE_LINES.magicDefeat.chance,duration:3,rand:()=>0};
 assert.ok(director.consider('magicDefeat','p',10,opts));
 assert.equal(director.consider('magicDefeat','p',20,opts),null);
 assert.equal(director.consider('magicDefeat','q',11,opts),null,'same-rank concurrent defeat cannot speak over it');
 assert.ok(director.consider('magicDefeat','q',14,opts));
 director.protect('z','lecture',15);
 assert.equal(director.consider('magicDefeat','z',20,opts),null,'protected scene survives');
 director.release('z');
 assert.ok(director.consider('magicDefeat','z',20,opts));
});

test('unavailable takes do not reserve the voice, and an interrupted reply does not queue a repeat',async()=>{
 const {VoiceBank}=await import('./VoiceBank.mjs');
 const played=[],stopped=[];
 const engine={onReady(){},running:true,now:10,playBuffer:take=>{played.push(take.id);return {stop(){stopped.push(take.id);}};}};
 const bank=new VoiceBank(engine,{director:new VoiceDirector({rand:()=>0})});
 const preference=pick('dragoon.inferno.rocketScience');
 const options={speaker:preference.speaker,close:true,chanceScale:1/VOICE_LINES[preference.line].chance,rand:()=>0};
 assert.equal(bank.say(preference.line,options),false);
 assert.equal(bank.director.lastLine.has('p:magicDefeat'),false);
 bank.takes.set('magicDefeat',[{id:'magic',duration:3}]);
 assert.ok(bank.say(preference.line,options));
 assert.deepEqual(played,['magic']);
 bank.cut('p');
 assert.deepEqual(stopped,['magic']);
 engine.now=11;
 assert.equal(bank.say(preference.line,options),false,'cutting a response does not clear its cooldown');
 assert.deepEqual(played,['magic']);
});
test('nap preference opens the existing two-part respawn scene, never a retrospective defeat reaction',async()=>{
 const {VoiceScenes}=await import('./voiceScenes.mjs');
 const played=[], scenes=new VoiceScenes({say:(line,speaker,opts)=>{played.push({line,speaker,...opts});return true;}});
 const fall={...death,source:'sword'};
 const preference=pick('sword.putDown',fall);
 assert.equal(preference.opens,'nap');
 scenes.napTaken(preference.speaker,fall.at,fall.respawnAt);
 assert.equal(scenes.respawn({playerId:'r',at:15}),false);
 assert.equal(scenes.respawn({playerId:'p',at:15}),true);
 assert.equal(played[0].line,'briefNap');assert.equal(played[0].part,1);assert.equal(played[0].earned,true);
 assert.equal(scenes.respawn({playerId:'p',at:16}),false);
});

test('only a living, nearby, unobstructed third knight facing the noteworthy fall may comment',async()=>{
 const {feedWitnessPreference}=await import('./killFeedVoice.mjs');
 const knight=(id,x,z,yaw,alive=true)=>({id,position:{x,y:0,z},yaw,alive});
 const players=[knight('p',0,0,0,false),knight('r',0,1,0),knight('a',0,5,0),knight('b',0,3,Math.PI),knight('c',0,15,0),knight('d',0,2,0,false)];
 const id='vortex.excessive.line',clear=()=>true,yes=()=>0;
 assert.deepEqual(feedWitnessPreference(id,death,players,clear,yes),{line:'certainlyAWay',speaker:'a'});
 assert.equal(feedWitnessPreference(id,death,players,()=>false,yes),null);
 assert.equal(feedWitnessPreference('sword.slew',death,players,clear,yes),null);
 assert.equal(feedWitnessPreference(id,death,players,clear,()=>.31),null);
});
test('new DRAG-OON fire injury reactions require actual surviving fire exposure and share ordinary timing',async()=>{
 const {VoiceMoments}=await import('./voiceMoments.mjs');
 for(const source of ['dragoon-flame-dot','dragoon-flight-like-hell','dragoon-raze-dot','dragoon-camp-fire','dragoon-steam-fire-dot']){
  const m=new VoiceMoments({rand:()=>0}),e={source,victimId:'p',at:10,health:35,ongoing:true};
  assert.equal(m.fireHazardDamage({...e,health:0}).length,0);
  assert.ok(m.fireHazardDamage(e).flat().some(s=>s.line==='whyIsThisFire'));
  assert.equal(m.fireHazardDamage({...e,at:11}).length,0);
 }
 for(const source of ['dragoon-steam','dragoon-landing-crush','dragoon-undercarriage-crush']){
  const m=new VoiceMoments({rand:()=>0});
  assert.equal(m.fireHazardDamage({source,victimId:'p',at:10,health:30,ongoing:true}).length,0);
 }
});
