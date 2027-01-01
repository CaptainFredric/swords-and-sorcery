import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { actCamera } from './championActs.mjs';
import { ChampionDash, dashTrip } from './championDash.mjs';
import { CHAMPION_FIRSTS } from '../../shared/src/champion.mjs';

const sample = (since,motion=1) => dashTrip({kind:'dash',since},motion);

test('only the full-motion Exemplify dash leaves home and it brakes before control returns',()=>{
  assert.equal(dashTrip(null,1),null);
  assert.equal(dashTrip({kind:'sprint',since:.3},1),null);
  assert.equal(sample(.3,.2),null);
  assert.equal(sample(0),null);
  assert.equal(sample(CHAMPION_FIRSTS.dash.free-.1),null);
  assert.equal(sample(.08).abroad,0);
  assert.equal(sample(.32).abroad,1);
  assert.equal(sample(.58).abroad,0);
  assert.ok(sample(.55).speed>sample(.62).speed);
  assert.ok(Math.abs(sample(.649).offset)<.0001);
  for (const fps of [24,30,60,120]) {
    let previous=0;
    for (let frame=0;frame<fps;frame++) {
      const state=sample(frame/fps);
      if (!state) continue;
      assert.ok(state.progress>previous && state.progress<=1);
      previous=state.progress;
    }
    assert.ok(previous>.99);
  }
});

test('the local pass excludes the knight and restores the original scene on interruption',()=>{
  const world=new THREE.Scene(), body=new THREE.Group(), camera=new THREE.PerspectiveCamera();
  world.add(body);
  const dash=new ChampionDash(), outside={};
  const renderer={
    autoClear:true, target:outside,
    getRenderTarget(){return this.target;},
    setRenderTarget(target){this.target=target;},
    clearDepth(){},
    render(scene){
      if (scene===world) assert.equal(body.visible,false);
      if (scene===dash.runner) {
        assert.equal(body.visible,true);
        throw Error('interrupt');
      }
    }
  };
  const n=dash.runner.children.length;
  for (const t of [.08,.3,.58]) {
    assert.throws(()=>dash.render(renderer,world,camera,body,sample(t)),/interrupt/);
    assert.equal(renderer.autoClear,true);
    assert.equal(renderer.target,outside);
    assert.equal(body.visible,true);
    assert.equal(body.parent,world);
    assert.equal(dash.runner.children.length,n);
  }
  dash.dispose();
});

test('the Dash camera looks down the road over the knight’s shoulder',()=>{
  for (let i=0;i<78;i++) {
    const {at,look}=actCamera({kind:'dash',since:i/100});
    assert.ok(at[2]>3 && Math.abs(at[0])<.7);
    assert.ok(look[2]<0);
  }
});
