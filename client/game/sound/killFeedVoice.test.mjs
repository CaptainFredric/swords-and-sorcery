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
