import test from 'node:test';
import assert from 'node:assert/strict';
import { flurrySound, flurrySlash } from './flurrySound.mjs';
import { BAR, CHAMPION_SWING } from '../../../shared/src/champion.mjs';

test('three different steel and air attacks fit the fourth bar with space before the stab',()=>{
  const {layers} = flurrySound();
  const cuts = Array.from({length:3},(_,i)=>flurrySlash(i));
  assert.equal(new Set(cuts.map(c=>JSON.stringify(c))).size,3);
  assert.deepEqual(layers.filter(l=>l.type==='tone' && l.decay>.19).map(l=>l.at),cuts.map((_,i)=>i*BAR*3/8+.009));
  const pitches=cuts.map(c=>c.find(l=>l.type==='tone').freq);
  assert.equal(pitches[0],pitches[2]);
  assert.ok(pitches[1]>pitches[0]*1.3);
  for(const cut of cuts) {
    assert.ok(cut.some(l=>l.type==='noise'));
    assert.ok(cut.every(l=>(l.at??0)+l.attack+l.decay<CHAMPION_SWING.interval));
    const blade=cut.find(l=>l.type==='tone');
    assert.ok(blade.slideTo<blade.freq);
  }
});

test('joining mid-bar starts on the cut received, with no replay or stacked attacks',()=>{
  const attacks=flurrySound(1,.25).layers.filter(l=>l.type==='tone' && l.decay>.19);
  assert.equal(attacks.length,2);
  assert.equal(attacks[0].at,.009);
  assert.ok(attacks[1].at-attacks[0].at>.13);
  assert.ok(Math.abs(attacks[1].at-attacks[0].at+.032-BAR*3/8)<1e-8);
});
