import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CHAMPION_SWING } from '../../shared/src/champion.mjs';
import { flurryOrbit,updateMirror } from './flurryOrbit.mjs';

test('the twin stays diametrically opposite through all three strokes and rejoins on the stab',()=>{
  const root=new THREE.Group(), model=new THREE.Group();
  root.add(model);
  const hand=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());
  model.add(hand);
  const shell={root,visualInstance:{root:model}};
  const duration=CHAMPION_SWING.cuts*CHAMPION_SWING.interval;
  assert.equal(flurryOrbit(-.1),null);
  const centre=new THREE.Vector3(7,1,-5);
  let original;
  for (let i=0;i<36;i++) {
    const orbit=flurryOrbit(duration*i/36);
    root.rotation.y=orbit.angle;
    root.position.copy(centre);
    root.translateZ(-orbit.radius);
    hand.position.y=i*.04;
    updateMirror(shell,orbit);
    original??=shell.flurryTwin;
    assert.equal(shell.flurryTwin,original);
    const mirror=original.root.getWorldPosition(new THREE.Vector3());
    assert.ok(mirror.lerp(root.position,.5).distanceTo(centre)<1e-6);
    assert.ok(Math.abs(original.parts[0].copy.matrix.elements[13]-hand.position.y)<1e-6);
    assert.ok(Number.isFinite(orbit.angle));
  }
  assert.ok(flurryOrbit(duration-.001).radius<.001);
  updateMirror(shell,flurryOrbit(duration));
  assert.equal(shell.flurryTwin,null);
  assert.equal(root.children.length,1);
});

test('three held diameters match the combat sectors and reverse on the last cut',()=>{
  const marks=[];
  for(let i=0;i<3;i++){
    const at=u=>flurryOrbit((i+u)*CHAMPION_SWING.interval);
    const mark=at(.31);
    assert.deepEqual(mark,at(.69));
    assert.ok(Math.abs(Math.cos(mark.angle-(Math.PI/4+i*2*Math.PI/3)))>.9999);
    marks.push(mark.angle);
  }
  assert.ok(marks[1]>marks[0] && marks[2]<marks[1]);
});
