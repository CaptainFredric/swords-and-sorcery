import * as THREE from 'three';

// Hold the last view of the nave in a texture while the live world comes
// through the cut. The regular match and networking never stop.
export class ChampionRealm {
  enter(scene,act) {
    this.dispose();
    const hall=this.hall=new THREE.Scene();
    hall.background=new THREE.Color(0x2f1157);
    hall.fog=new THREE.FogExp2(0x6a368a,.042);
    const ghost=new THREE.MeshBasicMaterial({color:0xc29fee,transparent:true,opacity:.19,side:THREE.DoubleSide});
    const gold=new THREE.MeshBasicMaterial({color:0xffcf68});
    const stone=new THREE.MeshBasicMaterial({color:0x482267});
    this.resources=[ghost,gold,stone];
    // Bake transforms, including the pose of each visible knight, only once.
    scene.updateMatrixWorld(true);
    const here=new THREE.Vector3().copy(act.from), v=new THREE.Vector3();
    scene.traverseVisible(o=>{
      if(!o.isMesh || o.isInstancedMesh || o.material?.transparent || !o.geometry.attributes.position || !(o.layers.mask&1)) return;
      if(v.setFromMatrixPosition(o.matrixWorld).distanceTo(here)>48) return;
      let geo=o.geometry;
      if(o.isSkinnedMesh) {
        geo=geo.clone();
        const a=geo.attributes.position;
        for(let i=0;i<a.count;i++) { o.getVertexPosition(i,v); a.setXYZ(i,v.x,v.y,v.z); }
        this.resources.push(geo);
      }
      const echo=new THREE.Mesh(geo,ghost);
      echo.matrixAutoUpdate=false;
      echo.matrix.copy(o.matrixWorld);
      hall.add(echo);
    });
    const nave=new THREE.Group();
    nave.position.copy(here);
    nave.rotation.y=act.yaw;
    hall.add(nave);
    const block=new THREE.BoxGeometry();
    const vault=new THREE.TorusGeometry(5,.066,6,48,Math.PI);
    this.resources.push(block,vault);
    const pillar=(x,y,z,w,h,d,m)=>{
      const mesh=new THREE.Mesh(block,m);
      mesh.position.set(x,y,z);
      mesh.scale.set(w,h,d);
      nave.add(mesh);
    };
    for(let z=30;z>=-50;z-=6) {
      for(const x of [-5,5]) {
        pillar(x,3,z,.54,6,.54,stone);
        pillar(x,3,z+.29,.09,6,.05,gold);
        for(const y of [.18,5.72,6]) pillar(x,y,z,.75,.09,.75,gold);
      }
      const arch=new THREE.Mesh(vault,gold);
      arch.position.set(0,6,z);
      nave.add(arch);
      for(let x=-24;x<=24;x+=6) {
        pillar(x,.02,z,.025,.025,6,gold);
        pillar(x,.02,z,6,.025,.025,stone);
      }
    }
    const dust=new THREE.BufferGeometry();
    dust.setAttribute('position',new THREE.Float32BufferAttribute(Array.from({length:4500},(_,i)=>i%3===1?Math.random()**2*9:Math.random()*68-34),3));
    const motes=new THREE.PointsMaterial({color:0xffde87,size:.052});
    this.resources.push(dust,motes);
    nave.add(new THREE.Points(dust,motes));
    this.target=new THREE.WebGLRenderTarget(1280,720);
    this.screen=new THREE.Scene();
    this.camera=new THREE.OrthographicCamera(-1,1,1,-1,0,2);
    const plane=new THREE.PlaneGeometry(2,2);
    const material=this.material=new THREE.ShaderMaterial({
      uniforms:{picture:{value:this.target.texture},age:{value:0},calm:{value:0}},
      vertexShader:'varying vec2 p; void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`varying vec2 p; uniform sampler2D picture; uniform float age,calm;
      void main(){
        float side=p.y-.34-.32*p.x;
        float line=abs(side);
        float opening=smoothstep(.17,1.,age);
        float flare=(1.-smoothstep(.0,.085,line))*step(p.x,age*6.);
        vec2 q=p;
        q.y-=sign(side)*opening*.72*(1.-calm);
        if(line<opening*.72 && flare<.01) discard;
        vec3 c=texture2D(picture,q).rgb;
        if(line<opening*.72) c=vec3(.14,.01,.3);
        c+=flare*vec3(.65,.13,1.1)+vec3(1.8,1.3,.32)*(1.-smoothstep(0.,.014,line))*step(p.x,age*6.);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,depthTest:false,depthWrite:false});
    this.resources.push(plane,material);
    this.screen.add(new THREE.Mesh(plane,material));
  }
  render(renderer,scene,camera,act,now,calm) {
    if(act?.kind==='sprint') {
      if(!this.hall || this.exit) this.enter(scene,act);
      const prior=renderer.getRenderTarget();
      renderer.setRenderTarget(this.target);
      renderer.render(this.hall,camera);
      renderer.setRenderTarget(prior);
      renderer.render(this.screen,this.camera);
      return true;
    }
    if(!this.hall) return false;
    this.exit ??= now;
    const age=(now-this.exit)/(calm ? .16 : .42);
    if(age>=1) {this.dispose();return false;}
    const clear=renderer.autoClear;
    renderer.autoClear=false;
    this.material.uniforms.age.value=age;
    this.material.uniforms.calm.value=Number(calm);
    renderer.render(this.screen,this.camera);
    renderer.autoClear=clear;
    return false;
  }
  dispose() {
    for(const r of this.resources??[]) r.dispose();
    this.target?.dispose();
    this.target=this.hall=this.exit=this.resources=this.screen=this.material=null;
  }
}
