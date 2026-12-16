import * as THREE from 'three';
import { partitionHighGroundsDecks } from '../../shared/worlds/highGroundsVisualGeometry.mjs';
import { FLAG_TILE_METRES, PLANK_TILE_METRES, flagstoneTexture, floorUVs, plankTexture } from './kit/surfaceTextures.mjs';

// Presentation-only terrain. Authoritative floors and ramps still come from
// shared/worlds/highGrounds.mjs; nothing scenic changes combat collision.
const pushQuad = (a,b,c,d,vertices) => {
  for(const p of [a,b,c,b,d,c])vertices.push(...p);
};
function flatMesh(group, vertices, material, name) {
  if(!vertices.length)return null;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.computeVertexNormals();
  const obj=new THREE.Mesh(geometry,material);
  obj.name=name;obj.receiveShadow=true;group.add(obj);return obj;
}
/** Exactly one deck surface per footprint/elevation. This intentionally
 * consumes the same pure triangle planner validated by Node regression tests. */
export function buildHighGroundsDecks(group, world, materials) {
  const {top,fascia}=partitionHighGroundsDecks(world);
  // The walkable tops are drawn as built: planks on the timber decks (across the way each deck runs), flagstones on
  // the stone ones, tiled in world space so they run on unbroken from deck to deck.
  const deck=deckMaterials(materials);
  const acrossX=(x,z,y)=>{
    const f=world.floors.find(floor=>Math.abs(floor.y-y)<1e-4
      &&Math.abs(x-floor.center[0])<=floor.size[0]/2&&Math.abs(z-floor.center[2])<=floor.size[2]/2);
    return !f||f.size[2]>=f.size[0];
  };
  for(const [key,vertices]of top){
    const m=flatMesh(group,vertices,deck[key]??materials[key],`joined-${key}-walkable-decks`);
    if(m)m.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(
      floorUVs(vertices,key==='stone'?FLAG_TILE_METRES:PLANK_TILE_METRES,acrossX),2));
  }
  for(const [key,vertices]of fascia)
    flatMesh(group,vertices,materials[key==='stone'?'cliff':'underwood'],
      `perimeter-${key}-fascia`);
}
const rand = i => {
  const a=Math.sin(i*127.1+78.233)*43758.5453;
  return a-Math.floor(a);
};
function terrainHeight(x,z) {
  const radial=Math.hypot(x*.9,z*.7);
  // Low valley directly below the map, then connected outer hills and
  // encircling wooded mountains. There is no infinite, untextured plane.
  return -74+10*Math.sin(x*.014)*Math.cos(z*.011)
    +9*Math.sin(x*.031+z*.009)
    +Math.min(82,Math.max(0,radial-95)*.22)
    +23*Math.pow(Math.max(0,Math.sin(x*.013+z*.017)),4);
}
function valleySurface(group, materials) {
  const verts=[];
  const n=44, half=540, step=half*2/n;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++) {
    const x0=-half+i*step,x1=x0+step,z0=-half+j*step,z1=z0+step;
    pushQuad([x0,terrainHeight(x0,z0),z0],
      [x0,terrainHeight(x0,z1),z1],
      [x1,terrainHeight(x1,z0),z0],
      [x1,terrainHeight(x1,z1),z1],verts);
  }
  flatMesh(group,verts,materials.valley,'far-valley-landscape-below-abyss');
}
const sceneryMaterial=(color)=>new THREE.MeshLambertMaterial({color,side:THREE.DoubleSide});
function scenicMesh(group,geometry,material,position,name) {
  const m=new THREE.Mesh(geometry,material);
  m.position.set(...position);m.name=name;m.receiveShadow=true;group.add(m);return m;
}
function createScenicTree(group, mats, x, y, z, scale, seed) {
  const trunk=scenicMesh(group,new THREE.CylinderGeometry(.6*scale,1.12*scale,8.5*scale,5),
    mats.bark,[x,y+4.2*scale,z],'distant-trunk');
  const crown=scenicMesh(group,new THREE.IcosahedronGeometry(4.25*scale,0),
    seed%3===0?mats.bloom:seed%3===1?mats.farGreen:mats.farOlive,
    [x,y+9.5*scale,z],'distant-canopy');
  return [trunk,crown];
}
function addCliffFooting(group,materials,x,z,w,d,top,bottom,seed) {
  const v=[];
  const lower=bottom+(seed%3)*2;
  const topHalfX=w/2,topHalfZ=d/2;
  const baseX=w*.67,baseZ=d*.67;
  const topPoints=[[x-topHalfX,top,z-topHalfZ],[x+topHalfX,top,z-topHalfZ],
    [x+topHalfX,top,z+topHalfZ],[x-topHalfX,top,z+topHalfZ]];
  const basePoints=[[x-baseX,lower,z-baseZ],[x+baseX,lower,z-baseZ],
    [x+baseX,lower,z+baseZ],[x-baseX,lower,z+baseZ]];
  for(let i=0;i<4;i++)pushQuad(topPoints[i],topPoints[(i+1)%4],basePoints[i],basePoints[(i+1)%4],v);
  flatMesh(group,v,materials.cliff,'supported-island-rock-'+seed);
}
/** No added collision. The ravine remains dangerous, but it exists *inside*
 * an expansive forested landscape instead of a black-bottomless void. */
export function buildHighGroundsSurroundings(group, world, materials) {
  valleySurface(group,materials);
  // Continuous stone foundations and cliff footings under the entire central vehicle road
  // and camp decks, eliminating the empty cavities beneath the road slabs.
  const centers=[[-1,-100,45,33],[1,100,45,33],[0,0,28,24],
    [0,-52,24,22],[0,52,24,22],
    [0,-71,16,30],[0,-41,15,32],[0,41,15,32],[0,71,16,30],
    // Side gate approaches & side ascent ramp landings (eliminates floating Y=0 slabs)
    [-26,-99,16,12],[26,-99,16,12],[-26,99,16,12],[26,99,16,12],
    [-38,-101,19,18],[38,-101,19,18],[-38,101,19,18],[38,101,19,18],
    [-14,-55.75,13,3.5],[14,56.5,13,5]];
  centers.forEach(([x,z,w,d],i)=>addCliffFooting(group,materials,x,z,w,d,-1.35,-90,i));
  // Rock foundations supporting the lower root shelves & cross-bridges (Y=-9) and outer bridge piers
  for (const [k,[x,z,w,d,top]] of [
    [-16,-3,10,62,-9.45],[16,3,10,62,-9.45],
    [0,-28,42,7,-9.45],[0,0,42,6,-9.45],[0,28,42,7,-9.45],
    [-16,-41.5,10,12,-5.2],[16,41.5,10,12,-5.2],
    [-14,-57,4.8,5.2,-11.2],[14,-57,4.8,5.2,-11.2],[-14,57,4.8,5.2,-11.2],[14,57,4.8,5.2,-11.2],
    [-22.5,0,5.2,5.2,-9.2],[22.5,0,5.2,5.2,-9.2],
  ].entries()) {
    addCliffFooting(group,materials,x,z,w,d,top,-90,120+k);
  }
  // Each Bloom's rock is cut where its crown ramp climbs through the deck (the stairwell in the world's floors), so
  // the ramp rises in an open cutting between two shoulders of rock and not through a cliff face.
  for(const [side,i] of [[-1,5],[1,6]]){
    addCliffFooting(group,materials,side*42.25,side*7,16.5,25,11.6,-90,i);
    addCliffFooting(group,materials,side*29.75,side*-0.75,8.5,9.5,11.6,-90,i);
    addCliffFooting(group,materials,side*29.75,side*15.25,8.5,8.5,11.6,-90,i);
  }
  // Substantial cliff buttresses beneath the elevated canopy walkways (Y=12):
  // anchors the 50-metre high roads into the mountain massif instead of hovering over thin air.
  for(const [x,z,w,d,idx] of [[-38,-42,12,46,50],[-38,34.5,12,61,51],[38,-34.5,12,61,52],[38,42,12,46,53]]) {
    addCliffFooting(group,materials,x,z,w*.85,d*.7,11.6,-90,idx);
  }
  // Cliff spurs supporting the mid and upper piers under each camp ascent ramp
  for(const [k,[sx,sz]] of [[-1,-1],[1,-1],[1,1],[-1,1]].entries()){
    addCliffFooting(group,materials,sx*38,sz*81.5,11,4,-5.9,-90,20+k*3);
    addCliffFooting(group,materials,sx*38,sz*71,11,4,-8.9,-90,21+k*3);
  }
  // The colossal flowering trees are rooted in *real visible highland rock*.
  // Previously the trunks stopped at Y=-1 with open sky beneath them, making
  // the entire battlefield look suspended in a featureless void.
  for(const [i,tree]of world.trees.entries())
    addCliffFooting(group,materials,tree.x,tree.z,tree.radius*2.4,
      tree.radius*2.4,-1.1,-88,100+i);
  // Distant mountain silhouettes and terraces, rather than the featureless
  // dark void formerly seen immediately beyond the entrances.
  for(let i=0;i<13;i++){
    const angle=i*2*Math.PI/13;
    const x=Math.cos(angle)* (305+(i%3)*35),z=Math.sin(angle)*(355+(i%4)*27);
    const y=terrainHeight(x,z);
    scenicMesh(group,new THREE.ConeGeometry(40+(i%3)*18,90+(i%4)*23,5),
      i%3===0?materials.cliff:materials.distantRidge,[x,y+35,z],'distant-highland-'+i);
  }
  for(let i=0;i<82;i++){
    const a=rand(i+1)*Math.PI*2,r=140+rand(i+47)*285;
    const x=Math.cos(a)*r,z=Math.sin(a)*r;
    const y=terrainHeight(x,z);
    createScenicTree(group,materials,x,y,z,1.2+rand(i+92)*1.3,i);
  }
  // Far camp approach: permanent roadbed / ramparts visually continue toward
  // the rest of each kingdom. They are beyond game bounds, not false floors.
  for(const side of [-1,1]) {
    const z=side*142;
    addCliffFooting(group,materials,0,z,72,55,-2,-46,side+10);
    for(const dx of [-29,29]){
      scenicMesh(group,new THREE.CylinderGeometry(2.5,3.2,18,6),
        materials.cliff,[dx,4,z],'distant-approach-watchtower');
      scenicMesh(group,new THREE.ConeGeometry(3.8,5,6),
        side<0?materials.farAzure:materials.farCrimson,[dx,15.4,z],
        'watchtower-roof');
    }
  }
}
// Small but readable battlefield architecture: heraldic entrance posts,
// modest watch shelters, brass lanterns and bridge beamwork. Details avoid
// the spawn road and never masquerade as solid cover.
export function buildHighGroundsDetail(group, world, mats) {
  const beam = (name,pos,size,mat) => {
    const m=scenicMesh(group,new THREE.BoxGeometry(...size),mat,pos,name);
    return m;
  };
  for(const [side,team] of [[-1,'ATTACKERS'],[1,'DEFENDERS']]){
    const z=side*91;
    for(const wing of [-1,1]){
      const x=wing*19.5;
      beam('garrison-iron-reinforcement',[x,4.68,z],[2.2,.28,2.2],mats.metalTrim);
      const flag=scenicMesh(group,new THREE.BoxGeometry(2.8,2.5,.12),
        team==='ATTACKERS'?mats.farAzure:mats.farCrimson,
        [x+wing*1.25,5.2,z+side*1.15],'garrison-standard');
      flag.rotation.z=wing*.12;
      scenicMesh(group,new THREE.IcosahedronGeometry(.28,0),mats.lamp,
        [x,4.96,z],'entry-lantern');
    }
    // Towers are beyond the interior camp; they give it a defensible
    // silhouette and tie the playable entrance to the wider landscape.
    for(const x of [-32,32]){
      const zOuter=side*123;
      addCliffFooting(group,mats,x,zOuter,8.5,8.5,-6.5,-90,140+(side>0?2:0)+(x>0?1:0));
      scenicMesh(group,new THREE.CylinderGeometry(2.8,3.4,12,6),
        mats.cliff,[x,-1,zOuter],'far-camp-watchbase');
      scenicMesh(group,new THREE.ConeGeometry(3.9,4.3,6),
        team==='ATTACKERS'?mats.farAzure:mats.farCrimson,
        [x,7.2,zOuter],'far-camp-watchroof');
    }
  }
  for(const z of [-57,0,57]){
    // Rails have authoritative collision definitions in highGrounds.mjs.
    // Decorative caps do not project into the walkable deck.
    for(const side of [-1,1])
      for(let x=-33;x<=33;x+=11)
        scenicMesh(group,new THREE.CylinderGeometry(.16,.18,.42,6),mats.metalTrim,
          [x,13.37,z+side*3.62],'bridge-rail-brass-finial');
    for(const x of [-28,0,28]) {
      beam('suspended-bridge-crossbrace',[x,11.44,z],[.26,.28,6.4],mats.underwood);
    }
    // Heavy timber corbel trusses and diagonal braces supporting the high bridge deck above the piers:
    const pierXs = z === 0 ? [-38, -22.5, 22.5, 38] : [-38, -14, 14, 38];
    for(const x of pierXs){
      beam('bridge-corbel-truss',[x,11.2,z],[1.8,1.2,6.8],mats.timber);
      beam('bridge-brace-diagonal',[x,9.4,z],[1.2,2.4,5.4],mats.underwood);
    }
  }
  for(const [i,site] of world.objectives.entries()){
    // Stone plinths and brass rivets announce capture destinations, staying
    // outside the actual standing circle and not blocking the melee ring.
    for(let k=0;k<6;k++){
      const a=Math.PI*2*k/6;
      const x=site.x+Math.cos(a)*(site.radius+1.7),
        z=site.z+Math.sin(a)*(site.radius+1.7);
      scenicMesh(group,new THREE.CylinderGeometry(.25,.36,.46,6),
        i%2?mats.metalTrim:mats.cliff,[x,site.y+.23,z],
        'capture-plinth-'+site.id);
    }
  }
}

/** The decks' own materials: the floor's colour drawn as planks or flagstones (shared, made once per set). */
export function deckMaterials(materials) {
  if(materials.deckTimber)return {timber:materials.deckTimber,stone:materials.deckStone};
  const drawn=(base,texture)=>{
    const m=base.clone();
    if(texture){m.map=texture;m.color.set(0xffffff);}
    return m;
  };
  materials.deckTimber=drawn(materials.timber,plankTexture(materials.timber.color.getHex()));
  materials.deckStone=drawn(materials.stone,flagstoneTexture(materials.stone.color.getHex()));
  return {timber:materials.deckTimber,stone:materials.deckStone};
}
export function highGroundsSceneryMaterials() {
  return {
    cliff:sceneryMaterial(0x706f61),underwood:sceneryMaterial(0x4f3b2d),
    valley:sceneryMaterial(0x677b59),
    distantRidge:sceneryMaterial(0x7b8477),
    bark:sceneryMaterial(0x604932),
    metalTrim:sceneryMaterial(0xb69c67),lamp:sceneryMaterial(0xf5df95),
    bloom:sceneryMaterial(0xe9b99e),
    farGreen:sceneryMaterial(0x748f6e),
    farOlive:sceneryMaterial(0x8c9570),
    farAzure:sceneryMaterial(0x4f759e),farCrimson:sceneryMaterial(0x9c625b),
  };
}
