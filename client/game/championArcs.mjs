import { CHAMPION_FIRSTS } from '../../shared/src/champion.mjs';
import * as THREE from 'three';
import { swingRecipe } from './sound/soundRecipes.mjs';

export function arcSound(index) {
  const sound = swingRecipe(Math.random, { quick:true, strike:1 });
  for (const layer of sound.layers) {
    layer.freq *= .68 + index * .23;
    layer.sweepTo *= .68 + index * .23;
  }
  return sound;
}

// Two tapered ribbons, with the gold edge leading the violet wake.
export class ChampionArcs {
  constructor(scene) { this.scene = scene; this.live = []; }
  draw({point, yaw = 0, lean = 0, index, at, radius = 2.35, glint = false, ground = false}) {
    const root = new THREE.Group();
    root.position.copy(point);
    root.position.y += ground ? .09 : 1.16;
    root.rotation.set(lean,yaw,ground ? 0 : [-.32,.42,.04,1.45][index],'YXZ');
    const span = ground ? Math.PI*2 : [2.8,2.8,5.95,3.6][index];
    for (const gold of [false,true]) {
      if(glint && !gold) continue;
      const vertices = [], triangles = [];
      for (let i=0; i<=64; i++) {
        const u=i/64, theta=(u-.5)*span*(index===1?-1:1) + (ground?0:[.68,-.68,0,.43][index]);
        const w=ground ? 1 : Math.sin(Math.PI*u);
        for (const edge of [0,1]) {
          const r=radius*(1-w*(gold ? .033*edge : .03+.16*edge));
          vertices.push(r*Math.sin(theta),0,-r*Math.cos(theta));
        }
        const j=i*2;
        if(i) triangles.push(j-2,j-1,j,j,j-1,j+1);
      }
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      geo.setIndex(triangles);
      root.add(new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:gold?0xffdb59:0x9630ff,side:THREE.DoubleSide,transparent:true,depthWrite:false})));
    }
    this.scene.add(root);
    this.live.push({root,at,ground});
  }
  fields(players,now) {
    const r=CHAMPION_FIRSTS.guard;
    this.shields ??= new Map();
    const seen=new Set();
    for (const p of players) {
      const a=p.ultimateState?.champion?.act;
      if (a?.kind!=='guard' || !p.alive || now>=a.until) continue;
      seen.add(p.id);
      if (!this.shields.has(p.id)) {
        const mesh=buckler(r.radius);
        mesh.position.copy(a.from);
        mesh.rotation.y=a.yaw;
        this.scene.add(mesh);
        this.shields.set(p.id,mesh);
      }
      const mesh=this.shields.get(p.id), n=Math.floor((now-a.at)*16);
      if (n===mesh.userData.tick || now-a.at>r.steer) continue;
      mesh.userData.tick=n;
      const phi=n*2.4;
      this.draw({point:{x:a.from.x+2.65*Math.sin(phi),y:a.from.y-.3,z:a.from.z+2.65*Math.cos(phi)},index:n%4,at:now,yaw:phi,radius:1.85});
    }
    for (const [id,mesh] of this.shields) if(!seen.has(id)) {
      mesh.removeFromParent();
      for(const part of mesh.children){part.geometry.dispose();part.material.dispose();}
      this.shields.delete(id);
    }
  }
  update(now) {
    this.live=this.live.filter(({root,at,ground})=>{
      const u=Math.max(0,(now-at)/(ground ? .58 : .21));
      root.scale.setScalar(.72+.28*Math.min(1,u*3));
      root.children.forEach((m,i)=>{
        m.geometry.setDrawRange(0,6*Math.ceil(64*Math.min(1,u*4+.15)));
        m.material.opacity=(i?1:.78)*(1-u*u);
        if(u>=1){m.geometry.dispose();m.material.dispose();}
      });
      if(u>=1) root.removeFromParent();
      return u<1;
    });
  }
}

// A boss, four reinforced ribs and a heater shield in the centre of the buckler.
export function buckler(radius) {
  const group = new THREE.Group();
  const line = (points, color, width, closed=false) => {
    const path = new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x*radius,.075,z*radius)), closed);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(path,64,width,5,closed),new THREE.MeshBasicMaterial({color})));
  };
  for(const r of [1,.94,.56,.13]) line(Array.from({length:40},(_,i)=>[r*Math.cos(i*Math.PI/20),r*Math.sin(i*Math.PI/20)]),r===.94||r===.13?0xffdb62:0xa34aff,r===1?.082:.04,true);
  line([[-.36,-.31],[0,-.44],[.36,-.31],[.3,.11],[0,.45],[-.3,.11]],0xffdc70,.065,true);
  for(let i=0;i<16;i++) {
    const a=i*Math.PI/8;
    line([.58,i%4?.71:.91].map(r=>[r*Math.sin(a),r*Math.cos(a)]),0xffdc65,.036);
  }
  const disc=new THREE.Mesh(new THREE.CircleGeometry(radius,80),new THREE.MeshBasicMaterial({color:0x681ccd,transparent:true,opacity:.26,depthWrite:false}));
  disc.rotation.x=-Math.PI/2;
  disc.position.y=.045;
  group.add(disc);
  return group;
}
