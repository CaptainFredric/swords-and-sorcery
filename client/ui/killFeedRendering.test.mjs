import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {HUD} from './HUD.mjs';
import {KILLFEED_TONES,killFeedAppearance,killFeedColoredWords} from '../game/killFeedColor.mjs';

class FakeNode {
  constructor(tag='div') {
    this.tagName=tag.toUpperCase();this._text='';this.children=[];
    this.dataset={};this.style={};this.className='';this.classList={remove(){},add(){}};
  }
  set textContent(value){this._text=String(value);this.children=[];}
  get textContent(){return this._text+this.children.map(n=>n.textContent).join('');}
  appendChild(node){this.children.push(node);return node;}
  prepend(node){this.children.unshift(node);return node;}
  get lastElementChild(){return this.children.at(-1)??null;}
  remove(){this.removed=true;}
}
test('HUD colors the authored Disaster sentence itself, with five elements and NO appended labels',()=>{
 const old=globalThis.document;
 globalThis.document={createElement:tag=>new FakeNode(tag)};
 try{
  const feed=new FakeNode(),hud={feed};
  const event={source:'one_hit_of_wonders',killerId:'k',victimId:'v',
    infusionTiers:{fire:2,frost:1,gale:2,lightning:2,steel:1}};
  const appearance=killFeedAppearance(event);
  const raw='Rowan <img src=x onerror=alert(1)> slew Perry';
  const node=HUD.prototype.addFeed.call(hud,raw,appearance.tone,'same',appearance.infusions);
  const parts=killFeedColoredWords(raw,appearance.infusions);
  assert.equal(node.className,'feed-line mixed tone-mixed');
  assert.equal(node.textContent,raw,'no extra · FIRE or other element text');
  assert.equal(node.children.length,parts.length,'each fragment belongs to existing text');
  assert.deepEqual([...new Set(parts.flatMap(p=>p.tones))],
    ['fire','frost','gale','lightning','steel']);
  assert.ok(node.children.every(n=>n.className.startsWith('feed-word')),
    'all colors affect original prose only');
  const short=HUD.prototype.addFeed.call(hud,'Rowan won',appearance.tone,'same',appearance.infusions);
  assert.strictEqual(short,node,'keyed text updates reuse the same element');
  assert.equal(short.textContent,'Rowan won','short messages keep their exact wording');
  assert.ok(short.children.some(n=>n.style.backgroundImage?.includes('linear-gradient(')),
    'short fragments can carry more than one infusion without inserting badges');
  assert.equal(node.children.some(n=>n.tagName==='IMG'),false,
    'untrusted names are never parsed into HTML');
  clearTimeout(node.feedFadeTimer);clearTimeout(node.feedRemoveTimer);
  const next=HUD.prototype.addFeed.call(hud,'Rowan slew Perry again','sword','same');
  assert.strictEqual(next,node,'one keyed line is replaced, not duplicated');
  assert.equal(next.children.length,0,'old colored words never bleed into a new kill');
  assert.equal(feed.children.length,1);
  clearTimeout(node.feedFadeTimer);clearTimeout(node.feedRemoveTimer);
 }finally{globalThis.document=old;}
});
test('a remembered name outstays the others: five newer lines push the ordinary ones out, not it, and saying it again moves nothing',()=>{
 const old=globalThis.document;
 globalThis.document={createElement:tag=>new FakeNode(tag)};
 const feed=new FakeNode(),hud={feed},add=(...args)=>{
  const node=HUD.prototype.addFeed.call(hud,...args);
  node.remove=()=>{feed.children=feed.children.filter(n=>n!==node);};return node;};
 const waits=[],real=globalThis.setTimeout;
 globalThis.setTimeout=(fn,ms)=>{waits.push(ms);return 0;};
 try{
  const name=add('Your name will be remembered, Perry.','sword','remembered:b',[],15);
  assert.deepEqual(waits,[15000,15700]);waits.length=0;
  for(let i=0;i<7;i++)add('Rowan slew Basil '+i,'sword');
  assert.deepEqual(waits.slice(0,2),[3400,4100],'everyone else keeps the usual time');
  assert.equal(feed.children.length,5);
  assert.ok(feed.children.includes(name));
  assert.equal(add(name.textContent,'sword','remembered:b',[],15),name);
  assert.equal(feed.children.length,5);
 }finally{globalThis.document=old;globalThis.setTimeout=real;}
});
test('CSS exposes readable feed, colored prose and local SLAIN for every registered cause',()=>{
 const css=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
 for(const tone of Object.keys(KILLFEED_TONES)){
  assert.match(css,new RegExp('\\.feed-line\\.tone-'+tone+'\\b'),tone+' feed family exists');
  assert.match(css,new RegExp('\\.status-flash\\.kill\\.tone-'+tone+'\\b'),tone+' SLAIN family exists');
 }
 for(const element of ['fire','frost','gale','lightning','steel'])
  assert.match(css,new RegExp('\\.feed-word\\.tone-'+element+'\\b'));
 assert.match(css,/\.feed-word\.feed-gradient/);
 assert.doesNotMatch(css,/\.feed-infusion/,'former elemental chips are removed');
});

test('long exceptional epitaph retains every word and the extended lifetime',()=>{
 const old=globalThis.document, timer=globalThis.setTimeout, waits=[];
 globalThis.document={createElement:tag=>new FakeNode(tag)};
 globalThis.setTimeout=(fn,ms)=>{waits.push(ms);return 0;};
 try{
  const raw="Rowan's blisteringly blazing balls blasted from the blade brutally bashed, battered, bludgeoned, blistered, baked, broiled, barbecued, blackened, blemished, bruised, burned, befuddled, bewildered, bamboozled, belittled, berated, bothered, bored and overall just beat Perry bare beyond belief. Grade: B.";
  const node=HUD.prototype.addFeed.call({feed:new FakeNode()},raw,'fire',null,[],18);
  assert.equal(node.textContent,raw);
  assert.match(node.className,/is-long/);
  assert.equal(node.children[0].className,'feed-long-copy');
  assert.deepEqual(waits,[18000,18700]);
 }finally{globalThis.document=old;globalThis.setTimeout=timer;}
});
