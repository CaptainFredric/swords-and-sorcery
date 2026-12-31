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
  draw({point, yaw = 0, lean = 0, index, at, radius = 2.35, ground = false}) {
    const root = new THREE.Group();
    root.position.copy(point);
    root.position.y += ground ? .09 : 1.16;
    root.rotation.set(lean,yaw,ground ? 0 : [-.32,.42,.04,1.45][index],'YXZ');
    const span = ground ? Math.PI*2 : [2.8,2.8,5.95,3.6][index];
    for (const gold of [false,true]) {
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
  update(now) {
    this.live=this.live.filter(({root,at,ground})=>{
      const u=Math.max(0,(now-at)/(ground?.58:.21));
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
