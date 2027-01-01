import test from 'node:test';
import assert from 'node:assert/strict';
import {REGALIA as r,bladeFrame,inBlade} from '../../shared/src/regalia.mjs';
import {RegalBlade,orbitFrame} from './regalBlade.mjs';

test('a dive sweeps the altitude between two samples, without extending past the tip or the edge',()=>{
  const a={yaw:0,pitch:-.72},base={x:0,y:10,z:0};
  const person={x:0,y:17,z:-15};
  assert.equal(inBlade(a,base,person,r.lift),false);
  assert.equal(inBlade(a,base,person,r.cut),false);
  assert.ok(inBlade(a,base,person,r.cut,r.lift));
  assert.equal(inBlade(a,base,{...person,x:3},r.cut,r.lift),false);
  assert.equal(inBlade(a,base,{...person,z:-29},r.cut,r.lift),false);
  assert.ok(bladeFrame(a,1.5).length<bladeFrame(a,2.9).length);
});

test('orbit overlaps both the lift and retraction with no backward camera step',()=>{
  let last=orbitFrame(0);
  for(let i=1;i<=130;i++){
    const next=orbitFrame(i/120);
    assert.ok(next.angle>=last.angle && next.angle-last.angle<.05);
    if(next.shrink>0 && next.shrink<.96)assert.ok(next.angle>0 && next.angle<Math.PI);
    last=next;
  }
  assert.equal(last.back,1);
  assert.equal(last.shrink,1);
  assert.equal(last.angle,Math.PI);
});

test('the distance on the blade matches the simulation at every aim',()=>{
  for (const pitch of [-.8,0,.6])for(const yaw of [-2,0,1.4]) {
    const a={yaw,pitch},base={x:5,y:10,z:-8};
    for(let t=r.project+.05;t<r.cut;t+=.04){
      const {length,way}=bladeFrame(a,t);
      const target={x:base.x+way.x*length,y:base.y+.17+way.y*length,z:base.z+way.z*length};
      assert.ok(inBlade(a,base,target,t,t-.02));
    }
  }
});

test('the shared projection raises and releases the wrist with the blade',()=>{
  const film = new RegalBlade();
  film.shot = {playerId: 'a', at: 5, yaw: 1, pitch: -.45};
  assert.equal(film.pose(5).since, r.lift);
  assert.ok(film.pose(5.22).since < r.cut);
  assert.ok(film.pose(5.5).since > r.cut);
  assert.equal(film.pose(5.94).since, r.free);
  assert.equal(film.pose(6), null);
});
