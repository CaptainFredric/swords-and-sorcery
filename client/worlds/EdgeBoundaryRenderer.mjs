// Edge of Victory, drawn: the boundary of resolve (ResolveWall.mjs), the brass line it stands on, the fainter line
// where it will stand next, and what lies about to be found
// (edgeFindModels.mjs). None of it does damage and none of it is solid.
import * as THREE from 'three';
import { surfaceHeightAt } from '../../shared/src/collision.mjs';
import { edgeDuelRadius, edgeNextRing, edgePresentedRing } from '../../shared/src/edgeBoundary.mjs';
import { ResolveWall } from './ResolveWall.mjs';
import { FindKit, makeFind } from './edgeFindModels.mjs';

const SEGMENTS = 160, TAU = Math.PI * 2;
// a ribbon of two triangles per segment, and eight heraldic shields of six triangles each (plus their charge)
const MAX_TRIS = SEGMENTS * 2 + 8 * 12;
const BRASS = 0xbfa165;
// how far off a find is worth drawing: past this a book is a speck in the grass
const FIND_SIGHT = 85;
// a duel's ring: seconds to come up out of the ground, and to let go
const DUEL_COMES_UP = .7, DUEL_LETS_GO = .6;

// The boundary is inlaid in the ground: a flat brass band that follows the floor (a hand's breadth wide, never
// raised, never solid) with a heraldic shield at each of the eight compass points, its point toward the centre.
// The coming stage's line is a fainter, broken band. Seen from a knight's eye it reads as metalwork in the paving,
// not as light or a wall.
const ribbon = (opacity, color = BRASS) => {
  const geometry = new THREE.BufferGeometry();
  const buffer = new Float32Array(MAX_TRIS * 9);
  geometry.setAttribute('position', new THREE.BufferAttribute(buffer, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setDrawRange(0, 0);
  const material = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const object = new THREE.Mesh(geometry, material);
  object.renderOrder = 5;
  object.frustumCulled = false;
  return object;
};

function drawGroundRing(object, world, center, radius, pattern) {
  const attr = object.geometry.getAttribute('position'), data = attr.array;
  let tris = 0;
  const tri = (a, b, c) => {
    if (tris >= MAX_TRIS) return;
    data.set(a, tris * 9); data.set(b, tris * 9 + 3); data.set(c, tris * 9 + 6);
    tris++;
  };
  if (!Number.isFinite(radius) || radius <= 0) { object.geometry.setDrawRange(0, 0); return; }
  const half = pattern.width / 2;
  const lift = 0.03;
  const ground = (x, z) => surfaceHeightAt(x, z, 100, world);

  // 1. The band: each segment a quad on the ground, left out where the floor steps (a stair, a heap, a wall's foot)
  for (let i = 0; i < SEGMENTS; i++) {
    if (i % pattern.every >= pattern.on) continue;
    const a = TAU * i / SEGMENTS, b = TAU * (i + 1) / SEGMENTS;
    const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
    const ay = ground(center.x + ca * radius, center.z + sa * radius);
    const by = ground(center.x + cb * radius, center.z + sb * radius);
    if (ay === null || by === null || Math.abs(ay - by) > 0.7) continue;
    const p = (c, s, r, y) => [center.x + c * r, y + lift, center.z + s * r];
    const ai = p(ca, sa, radius - half, ay), ao = p(ca, sa, radius + half, ay);
    const bi = p(cb, sb, radius - half, by), bo = p(cb, sb, radius + half, by);
    tri(ai, ao, bo); tri(ai, bo, bi);
  }

  // 2. A heraldic shield at each compass point, just inside the band: a heater shield's outline with a chevron
  if (pattern.shields) {
    for (let k = 0; k < 8; k++) {
      const angle = (TAU * k) / 8;
      const c = Math.cos(angle), sn = Math.sin(angle);
      const r0 = radius - half - 0.12;
      const y = ground(center.x + c * (r0 - 0.35), center.z + sn * (r0 - 0.35));
      const yOut = ground(center.x + c * r0, center.z + sn * r0);
      if (y === null || yOut === null || Math.abs(y - yOut) > 0.2) continue;
      // local frame: u along the ring (tangent), v toward the centre
      const at = (u, v) => [center.x + c * (r0 - v) - sn * u, y + lift + 0.002, center.z + sn * (r0 - v) + c * u];
      const w = 0.3, h = 0.62;
      const top = [at(-w, 0), at(w, 0)];
      const mid = [at(-w, h * 0.45), at(w, h * 0.45)];
      const point = at(0, h);
      tri(top[0], top[1], mid[1]); tri(top[0], mid[1], mid[0]);
      tri(mid[0], mid[1], point);
      // its chevron, a hair above (drawn in the same brass: the shield reads by its outline against the stone)
      const cw = w * 0.7;
      tri(at(-cw, h * 0.28), at(0, h * 0.12), at(0, h * 0.2));
      tri(at(cw, h * 0.28), at(0, h * 0.2), at(0, h * 0.12));
    }
  }

  attr.needsUpdate = true;
  object.geometry.setDrawRange(0, tris * 3);
}

export class EdgeBoundaryRenderer {
  constructor(scene) {
    this.scene=scene;
    this.group=new THREE.Group();
    this.active=ribbon(.82);
    this.next=ribbon(.42, 0xd6e8f6);
    this.wall=new ResolveWall(this.group);
    this.drawn=new Map();
    this.duels=new Map();
    this.group.add(this.active,this.next);
    this.pickups=new Map();
    this.kit=new FindKit();
    this.scene.add(this.group);
    this.group.visible=false;
  }
  /** A knight tried the ring and could not: it brightens where he is. */
  refused(event,at=event.at){ if(this.group.visible)(this.duels.get(this.duelOf?.(event.playerId))?.wall??this.wall).refused(event,at); }
  // The rings of those who are at each other (shared/sim/edgeDuels.mjs): each comes up out of the ground round the two of
  // them, closes as the clock says, and lets go in a breath when it is settled.
  #duels(edge,world,now,receivedAt,{eye,calm}){
    const key=(d)=>`${d.pair.join('|')}@${d.startedAt}`;
    this.duelOf=(id)=>{const d=edge.duels?.find((e)=>e.pair.includes(id));return d?key(d):null;};
    for(const duel of edge.duels??[])if(!this.duels.has(key(duel))){
      const view={wall:new ResolveWall(this.group,{duel:true}),line:ribbon(.9,0xc8452c),over:null};
      this.group.add(view.line);
      this.duels.set(key(duel),view);
    }
    for(const [id,view] of this.duels){
      const live=edge.duels?.find((d)=>key(d)===id);
      if(live)view.duel=live;else view.over??=now;
      const gone=view.over===null?0:(now-view.over)/DUEL_LETS_GO;
      if(gone>=1){this.#dropDuel(id,view);continue;}
      const at=Math.min(view.over??now,receivedAt+.15),radius=edgeDuelRadius(view.duel,at)+gone*1.4;
      const show=Math.max(0,Math.min(1,(now-view.duel.startedAt)/DUEL_COMES_UP))*(1-gone);
      const {x,z}=view.duel.center,y=surfaceHeightAt(x,z,(eye?.y??0)+2.5,world)??0;
      view.wall.update({center:{x,y,z},radius,eye,timeSec:now,calm,show});
      view.line.material.opacity=.9*show;
      this.#line(view.line,world,{center:{x,z},radius},{every:1,on:1,width:.12,shields:false});
    }
  }
  #dropDuel(id,view){
    view.wall.dispose();view.line.removeFromParent();view.line.geometry.dispose();view.line.material.dispose();
    this.drawn.delete(view.line);this.duels.delete(id);
  }
  // (the line follows the floor under it: looked up again only once the ring has moved)
  #line(object,world,ring,pattern){
    const key=ring?`${ring.center.x.toFixed(2)}|${ring.center.z.toFixed(2)}|${ring.radius.toFixed(2)}`:'none';
    const last=this.drawn.get(object);
    if(last?.key===key&&last.world===world)return;
    this.drawn.set(object,{key,world});
    if(ring)drawGroundRing(object,world,ring.center,ring.radius,pattern);
    else object.geometry.setDrawRange(0,0);
  }
  update(edge,world,serverNow,receivedAt=serverNow,{eye=null,calm=false}={}) {
    const active=Boolean(edge?.center&&world);
    this.group.visible=active;
    if(!active)return;
    const ring=edgePresentedRing(edge,serverNow,receivedAt),wide=ring.radius>30;
    this.#line(this.active,world,ring,{every:1,on:1,width:wide?.3:.16,shields:true});
    const next=edgeNextRing(serverNow-(edge.startedAt??serverNow),edge.stages,edge.center);
    this.#line(this.next,world,next,{every:5,on:2,width:wide?.3:.1,shields:false});
    this.wall.update({center:ring.center,radius:ring.radius,eye,timeSec:serverNow,calm});
    this.#duels(edge,world,serverNow,receivedAt,{eye,calm});
    const seen=new Set();
    for (const pickup of edge.pickups ?? []) {
      seen.add(pickup.id);
      let view = this.pickups.get(pickup.id);
      if (!view) {
        view = makeFind(this.kit, pickup.what);
        view.group.position.set(pickup.position.x, pickup.position.y, pickup.position.z);
        view.phase = (pickup.position.x * 7.3 + pickup.position.z * 3.1) % 6.28;
        this.pickups.set(pickup.id, view);
        this.group.add(view.group);
      }
      const near = !eye || Math.hypot(eye.x - pickup.position.x, eye.z - pickup.position.z) < FIND_SIGHT;
      view.group.visible = near;
      if (near) {
        view.update(serverNow + view.phase);
        if (eye) {
          const way = Math.atan2(eye.x - pickup.position.x, eye.z - pickup.position.z);
          // (a book turns with its reader; what stands on legs was simply put down facing the way they came)
          if (view.face) view.face(way, view.faced === undefined ? 1 : Math.min(0.1, Math.max(0, serverNow - view.faced)));
          else if (view.faced === undefined && view.legged) view.group.rotation.y = way;
          view.faced = serverNow;
        }
      }
    }
    for (const [id, view] of this.pickups) if (!seen.has(id)) { this.group.remove(view.group); view.dispose(); this.pickups.delete(id); }
  }
  dispose(){
    this.scene.remove(this.group);
    this.wall.dispose();
    for(const [id,view] of this.duels)this.#dropDuel(id,view);
    for(const object of [this.active,this.next]){object.geometry.dispose();object.material.dispose();}
    for (const view of this.pickups.values()) view.dispose();
    this.kit.dispose();
    this.pickups.clear();
  }
}
