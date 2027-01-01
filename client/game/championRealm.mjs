import { CHAMPION_FIRSTS } from '../../shared/src/champion.mjs';
import * as THREE from 'three';

// Hold the last view of the nave in a texture while the live world comes
// through the cut. The regular match and networking never stop.
export class ChampionRealm {
  enter(act) {
    this.dispose();
    const hall=this.hall=new THREE.Scene();
    hall.background=new THREE.Color(0xf6eeff);
    hall.fog=new THREE.FogExp2(0xdbc9f8,.037);
    const trim=new THREE.MeshBasicMaterial({color:0x7530bf});
    const stone=new THREE.MeshBasicMaterial({color:0xffffff});
    this.resources=[trim,stone];
    const here=new THREE.Vector3().copy(act.from);
    // The live world already backs the translucent hall. A frozen duplicate
    // would put the traveller's helmet in front of the eye camera.
    const nave=new THREE.Group();
    nave.position.copy(here);
    nave.rotation.y=act.yaw;
    hall.add(nave);
    const block=new THREE.BoxGeometry();
    const trimGold=new THREE.MeshBasicMaterial({color:0xf4b334});
    this.resources.push(trimGold);
    this.stairs=new THREE.Group();
    hall.add(this.stairs);
    for(let i=0;i<26;i++){
      const step=new THREE.Group();
      this.stairs.add(step);
      for(const [material,y,z,w,h,d] of [[trim,-.12,0,3.3,.23,.51],[stone,0,0,3.18,.04,.49],[trimGold,.04,.20,3.4,.045,.07]]){
        const part=new THREE.Mesh(block,material);
        part.position.set(0,y,z);
        part.scale.set(w,h,d);
        step.add(part);
      }
    }
    const vault=new THREE.TorusGeometry(5,.115,6,48,Math.PI);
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
        pillar(x,3,z+.29,.09,6,.05,trim);
        // Violet hanging pennants edged in ivory along both colonnades.
        const edge=x*.84;
        pillar(edge,4.5,z,.76,2.9,.075,trim);
        pillar(edge,4.18,z+.045,.08,1.8,.03,stone);
        pillar(edge,4.68,z+.045,.47,.075,.03,stone);
        for(const y of [.18,5.72,6]) pillar(x,y,z,.75,.09,.75,trim);
      }
      const arch=new THREE.Mesh(vault,trim);
      arch.position.set(0,6,z);
      nave.add(arch);
      for(let x=-24;x<=24;x+=6) {
        pillar(x,.02,z,.025,.025,6,trim);
        pillar(x,.02,z,6,.025,.025,stone);
      }
    }
    const dust=new THREE.BufferGeometry();
    dust.setAttribute('position',new THREE.Float32BufferAttribute(Array.from({length:4500},(_,i)=>i%3===1?Math.random()**2*9:Math.random()*68-34),3));
    const motes=new THREE.PointsMaterial({color:0xffbd48,size:.052});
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
        float front=smoothstep(0.,.32,age);
        float edge=smoothstep(front-.08,front,p.x);
        float down=smoothstep(.26,.57,age);
        float side=p.y-.28-.44*p.x+.085*down+.055*sin(3.14*p.x)+.009*sin(56.*p.x+12.*age)*(1.-calm);
        float line=abs(side);
        float opening=smoothstep(.35,1.,age);
        float flare=(1.-smoothstep(.0,.085,line))*(1.-edge)*step(.0001,age);
        float returnEdge=1.-smoothstep(down-.05,down+.05,1.-p.x);
        flare=max(flare*(1.-down),returnEdge*(1.-smoothstep(.012,.15,line))*(1.-opening));
        vec2 q=p;
        q.x+=sign(side)*opening*.28*(1.-calm);
        q.y-=sign(side)*opening*.72*(1.-calm);
        if(line<opening*.72 && flare<.01) discard;
        vec3 c=texture2D(picture,q).rgb;
        if(line<opening*.72) c=vec3(.14,.01,.3);
        c+=flare*vec3(.65,.13,1.1)+vec3(1.8,1.3,.32)*(1.-smoothstep(0.,.014,line))*(1.-edge)*step(.0001,age);
        gl_FragColor=vec4(c,mix(.49,.98,flare)*(1.-smoothstep(.8,1.,age)));
        #include <colorspace_fragment>
      }`,transparent:true,depthTest:false,depthWrite:false});
    this.resources.push(plane,material);
    this.screen.add(new THREE.Mesh(plane,material));
  }
  render(renderer,scene,camera,act,now,calm) {
    if(act?.kind==='sprint' && act.since>=CHAMPION_FIRSTS.sprint.enter) {
      if(!this.hall || this.exit) this.enter(act);
      const steps=this.stairs;
      steps.position.copy(camera.position);steps.position.y-=1.62;
      steps.rotation.y=camera.rotation.y;
      const slope=THREE.MathUtils.clamp(Math.tan(camera.rotation.x),-.75,.75);
      const phase=(-camera.position.z*Math.cos(steps.rotation.y)-camera.position.x*Math.sin(steps.rotation.y))%.5;
      steps.children.forEach((tread,i)=>{
        const d=i*.5-phase;
        tread.position.set(0,d*slope,-d);
        tread.scale.x=.96+.04*Math.sin(i*.63);
      });
      const prior=renderer.getRenderTarget();
      renderer.setRenderTarget(this.target);
      renderer.render(this.hall,camera);
      renderer.setRenderTarget(prior);
      const clear=renderer.autoClear;
      renderer.autoClear=false;
      this.material.uniforms.age.value=act.exit ? Math.max(0,.35*(1-(act.exit-now)/CHAMPION_FIRSTS.sprint.glint)) :
        Math.max(0,.96-(act.since-CHAMPION_FIRSTS.sprint.enter)*4);
      this.material.uniforms.calm.value=Number(calm);
      renderer.render(this.screen,this.camera);
      renderer.autoClear=clear;
      return true;
    }
    if(!this.hall) return false;
    this.exit ??= now-(this.material.uniforms.age.value>.1?.14:0);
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
