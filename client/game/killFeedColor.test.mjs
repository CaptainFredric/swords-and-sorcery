import test from 'node:test';
import assert from 'node:assert/strict';
import {killFeedAppearance,killFeedTone,killFeedInfusionTags,killFeedColoredWords,killFeedColoredLetters,KILLFEED_SOURCE_TONES,
  KILLFEED_ELEMENTS,KILLFEED_TONES} from './killFeedColor.mjs';
import {killFeedDeath,terminalAscensionFeed} from './killFeedText.mjs';

const lethal=(source,rest={})=>({source,killerId:'Rowan',victimId:'Perry',at:12,...rest});
test('sword, fire, ice, Gale, electricity, Steel and siege use their actual lethal cause, not text joke',()=>{
 const families={
   sword:['sword','gauntlet'],fire:['fireball','coreflagration','burn','fight-flight-burning-ground','one_hit_air_fire'],
   frost:['frostfire','bibye-conditioning','bibye-shockwave'],
   gale:['gale','vortex','one_hit_vortex'],
   lightning:['line_of_conduct','electrical_backlash','one_hit_lightning_ground'],
   steel:['rupture'],
   siege:['ram','knock-on-steel','so-fist','so-fist-flick','hellping-crush',
     'bibye-siege','bibye-sharp-turn','bibye-blade-sweep',
     'fight-flight-repeater','fight-flight-rotor'],
 };
 for(const [tone,sources] of Object.entries(families))
  for(const source of sources){
   const result=killFeedAppearance(lethal(source));
   assert.equal(result.tone,tone,source);
   assert.equal(result.infusions.length,0,source+' is not a decorated Disaster');
   assert.ok(KILLFEED_TONES[tone],'registered CSS family '+tone);
  }
 const reversal=lethal('electrical_backlash',{killContext:'shocking-conduct-interrupted'});
 const joke=killFeedDeath(reversal,'Rowan','Perry');
 assert.equal(joke.kind,'fire','preserved historical joke metadata is not source truth');
 assert.equal(killFeedAppearance(reversal).tone,'lightning','the UI is correctly yellow');
 const overload=lethal('one_hit_of_wonders',{killContext:'nearly-full-disaster'});
 assert.equal(killFeedDeath(overload,'Rowan','Perry').kind,'frost');
 assert.equal(killFeedAppearance(overload).tone,'mixed',
   'legacy nearly-full Disaster is neutral mixed without inventing its exact tiers');
});
test('neutral attributed/uncredited abyss and generic suicide stay ivory, Valkyrie Ascension remains gold',()=>{
 assert.equal(killFeedTone(lethal('abyss')),'abyss');
 assert.equal(killFeedTone(lethal('abyss',{killerId:null})),'abyss');
 assert.equal(killFeedTone(lethal('fireball',{killerId:'Perry'})),'self');
 assert.equal(killFeedTone(lethal('sword',{killerId:null})),'self');
 assert.equal(killFeedAppearance(lethal('one_hit_of_wonders',{
   killerId:'Perry',infusionTiers:{fire:2,steel:2}})).tone,'self');
 assert.deepEqual(killFeedAppearance(lethal('one_hit_of_wonders',{
   killerId:'Perry',infusionTiers:{fire:2,steel:2}})).infusions,[]);
 assert.equal(killFeedTone(lethal('fight-flight-terminal',{killerId:null})),'ascension');
 assert.deepEqual(terminalAscensionFeed('Perry',[]),{text:'Perry Ascended',kind:'fire'},
   'original author-facing Ascension copy stays unchanged');
});
test('multi-infused Disaster retains exact element metadata without changing the authored joke',()=>{
 const event=lethal('one_hit_of_wonders',{killContext:'disaster-windblade',
   infusionTiers:{fire:2,frost:1,gale:2,lightning:1,steel:2}});
 const copy=killFeedDeath(event,'Rowan','Perry');
 const presentation=killFeedAppearance(event);
 assert.equal(presentation.tone,'mixed');
 assert.deepEqual(presentation.infusions.map(x=>x.label),['FIRE','FROST','GALE','LIGHTNING','STEEL']);
 assert.deepEqual(presentation.infusions.map(x=>x.tier),[2,1,2,1,2]);
 assert.equal(presentation.infusions[3].tone,'lightning');
 assert.equal(copy.text,killFeedDeath(event,'Rowan','Perry').text,
   'killfeed joke is unchanged by decoration');
 for(const source of ['one_hit_ground_fire','one_hit_air_fire','one_hit_lightning_ground','one_hit_vortex','one_hit_charge_fire','rupture']){
   const view=killFeedAppearance({...event,source});
   assert.equal(view.infusions.length,5,source+' preserves the original cast tiers');
 }
});
test('only actual infusions are rendered, full tier does not repeat a word, future unknown keys never leak',()=>{
 const event=lethal('one_hit_of_wonders',{
   infusionTiers:{fire:0,frost:2,gale:1,lightning:0,steel:0,protagonist:2,constructor:2}});
 assert.deepEqual(killFeedAppearance(event).infusions.map(x=>x.label),['FROST','GALE']);
 assert.deepEqual(killFeedInfusionTags('one_hit_of_wonders',{frost:2}),[
   {tone:'frost',label:'FROST',tier:2}]);
 assert.deepEqual(killFeedAppearance(lethal('sword',{infusionTiers:event.infusionTiers})).infusions,[],
   'ordinary sword kill never borrows stored infusions from victim or killer');
 assert.equal(killFeedAppearance(lethal('one_hit_of_wonders',{infusionTiers:{steel:2}})).tone,'steel');
 assert.equal(killFeedAppearance(lethal('one_hit_of_wonders',{infusionTiers:{}})).tone,'sword');
 assert.deepEqual(KILLFEED_ELEMENTS,['fire','frost','gale','lightning','steel']);
 assert.equal(killFeedTone(lethal('one_hit_of_wonders',{
   killContext:'disaster-windblade'})),'gale');
 assert.equal(killFeedTone(lethal('one_hit_of_wonders',{
   killContext:'disaster-terminal-fire'})),'fire');
 assert.equal(killFeedTone(lethal('one_hit_of_wonders',{
   killContext:'lightning-teleport-slam'})),'lightning');
 assert.ok(Object.keys(KILLFEED_SOURCE_TONES).length>20,'all source variants are explicitly registered');
});

test('infusion colors live on the original words, never on appended FIRE · FROST chips',()=>{
 const event=lethal('one_hit_of_wonders',{infusionTiers:
   {fire:2,frost:1,gale:2,lightning:1,steel:2}});
 const infusions=killFeedAppearance(event).infusions;
 const phrase='Rowan mastered Perry near the outer wall';
 const colored=killFeedColoredWords(phrase,infusions);
 assert.equal(colored.map(p=>p.text).join(''),phrase,'all original spaces and punctuation survive');
 assert.deepEqual([...new Set(colored.flatMap(p=>p.tones))],
   ['fire','frost','gale','lightning','steel'],'all five elements appear within the prose');
 assert.equal(colored.length,phrase.match(/\S+\s*|\s+/gu).length,'no extra label fragments');
 assert.ok(colored.every(part=>!part.text.includes(' · FIRE')),'no elemental suffixes');
 const short='Rowan won';
 const shortParts=killFeedColoredWords(short,infusions);
 assert.equal(shortParts.map(p=>p.text).join(''),short);
 assert.deepEqual([...new Set(shortParts.flatMap(p=>p.tones))],
   ['fire','frost','gale','lightning','steel'],
   'short lines blend the extra colors inside existing words rather than lose elements');
 assert.deepEqual(killFeedColoredWords(phrase,[{tone:'fire'}]),[],
   'single-element lines inherit their whole-line cause color');
 assert.deepEqual(killFeedColoredWords(phrase,[{tone:'hacked'},{tone:'steel'}]),[],
   'unknown or untrusted tones cannot become styles');
 assert.deepEqual(killFeedColoredWords('   ',infusions),[],
   'pure whitespace never receives phantom labels');
});

test('converged elemental kills get mixed appearance and letter-level ALL-natural coloring',()=>{
  const event=lethal('fireball',{elementalCauses:['frost','gale','fire']});
  const app=killFeedAppearance(event);
  assert.equal(app.tone,'mixed');
  assert.deepEqual(app.infusions.map(x=>x.tone),['fire','frost','gale']);
  const all5=[{tone:'fire'},{tone:'frost'},{tone:'gale'},{tone:'lightning'},{tone:'steel'}];
  const words=killFeedColoredWords('Perry died from ALL-natural causes.',all5);
  const focal=words.find(w=>w.text.includes('ALL-natural'));
  assert.ok(focal?.letters?.length==='ALL-natural '.length);
  const letterTones=new Set(focal.letters.flatMap(l=>l.tones));
  assert.deepEqual([...letterTones],['fire','frost','gale','lightning','steel']);
  const fullLetters=killFeedColoredLetters('natural',[{tone:'frost'},{tone:'fire'}]);
  assert.equal(fullLetters.map(l=>l.text).join(''),'natural');
  assert.deepEqual([...new Set(fullLetters.flatMap(l=>l.tones))],['frost','fire']);
});

test('DRAG-OON Rite uses gold ascension tone and Overheat/All Abort use fire tone',()=>{
  assert.equal(killFeedTone({source:'dragoon-rite-crew',killerId:null,victimId:'p1'}),'ascension');
  assert.equal(killFeedTone({source:'dragoon-rite-of-ascension',killerId:'p1',victimId:'p2'}),'ascension');
  assert.equal(killFeedTone({source:'dragoon-rite-exhaust',killerId:'p1',victimId:'p2'}),'ascension');
  assert.equal(killFeedTone({source:'brimming-internal-heat',killerId:null,victimId:'p1'}),'fire');
  assert.equal(killFeedTone({source:'dragoon-all-abort-crew',killerId:null,victimId:'p1'}),'fire');
});

test('DRAG-OON authored asides inherit the finishing source tone',()=>{
 for(const source of ['dragoon-landing-crush','dragoon-undercarriage-crush'])
   assert.equal(killFeedAppearance(lethal(source)).tone,'siege');
 for(const source of ['dragoon-raze','dragoon-raze-dot','dragoon-camp-fire','dragoon-flight-like-hell','dragoon-flame-dot','dragoon-radiant-heat'])
   assert.equal(killFeedAppearance(lethal(source)).tone,'fire');
});
