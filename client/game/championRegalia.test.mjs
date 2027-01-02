import {actCamera,clearActAngle,exemplifyShot} from './championActs.mjs';
import {regalShingRecipe} from './sound/championSound.mjs';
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

test('the caster keeps a rear view through projection, lift and recovery even under a roof',()=>{
  for(const calm of [false,true]) for(let i=0;i<r.free*60;i++){
    const act={kind:'spell',since:i/60,pitch:0};
    const shot=actCamera(exemplifyShot({},i/60,act),{calm});
    assert.ok(shot.at[2]>0 && shot.look[2]<0);
    const lens=clearActAngle(shot,{x:0,y:0,z:0},0,(_,to)=>to[1]>1.5 || to[2]>1 ? 0 : 1);
    assert.ok(lens[2]>0);
  }
});

test('the shing accompanies a tenth-second quarter-turn that catches targets overhead and between ticks',()=>{
  const aim={yaw:0,pitch:0},base={x:0,y:0,z:0};
  assert.equal(bladeFrame(aim,r.lift).elevation,0);
  assert.equal(bladeFrame(aim,r.cut).elevation,Math.PI/2);
  assert.ok(Math.abs(r.cut-r.lift-.1)<1e-6);
  for(const angle of [0,.23,.8,1.22,Math.PI/2]){
    const target={x:0,y:22*Math.sin(angle)+.17,z:-22*Math.cos(angle)};
    assert.ok([1,2,3].some(i=>inBlade(aim,base,target,r.lift+i/30,r.lift+(i-1)/30)));
  }
  const ring=regalShingRecipe().layers.find(layer=>layer.type==='ring');
  assert.ok(ring.at<r.cut-r.lift && ring.partials.some(p=>p.decay>.5));
});
