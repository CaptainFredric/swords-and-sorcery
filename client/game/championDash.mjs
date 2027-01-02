import * as THREE from 'three';

const smooth = THREE.MathUtils.smoothstep;

// Integrate a trapezoid of speed rather than accumulating frames. Even a
// client joining halfway through the shot sees the same stretch of road.
export function dashTrip(act, motion) {
  if(act?.charge)act={...act,since:act.since*.65/(.65+.14*act.charge)};
  if (act?.kind !== 'dash' || motion < .5 || !(act.since > .04 && act.since < .65)) return null;
  const t = act.since - .04;
  const left = .61 - t;
  const speed = Math.min(t / .11, 1, left / .2);
  const distance = t < .11 ? t*t/.22 : left < .2 ? .455 - left*left/.4 : t-.055;
  return {
    speed,
    progress: distance / .455,
    abroad: smooth(t,.054,.148) * smooth(left,.11,.22),
    // Return to the unshifted local image with zero velocity.
    offset: t < .25 ? distance * 4 : (distance - .455) * 4,
  };
}

// A road in three depth bands. Repeated geometry is instanced once and
// moved in batches, without mounting extra worlds or touching collision.
function causeway(scene) {
  const box=new THREE.BoxGeometry(), peak=new THREE.ConeGeometry(1,1,7);
  const paint=new THREE.MeshLambertMaterial();
  const batches=new Map();
  function put(shape,band,color,x,y,z,w,h,d) {
    const key=band*2+Number(shape===peak);
    if (!batches.has(key)) batches.set(key,{shape,band,items:[]});
    const items=batches.get(key).items;
    items.push({color,matrix:new THREE.Matrix4().makeScale(w,h,d).setPosition(x,y,z)});
    if (band>0) items.push({color,matrix:new THREE.Matrix4().makeScale(w,h,d).setPosition(-x,y,x<=-4?z-2.7:z)});
  }
  const stone=0xeadbb8, roof=0xa13f38;
  // The camera follows the knight toward -Z.
  for (let i=-8;i<=36;i++) {
    const z=-i*3;
    put(box,0,i%2?0xb49ca0:0xc6b1a4,0,-.18,z,5,.36,2.96);
    for (const x of [-2,2]) {
      put(box,0,0xf7c469,x,.01,z,.08,.03,3);
      put(box,0,stone,x,.32,z,.34,.64,.36);
      put(box,0,0xffcb63,x,.68,z,.45,.09,.45);
      put(box,0,0x75647a,x,.45,z,.13,.12,3);
    }
  }
  for (let i=-8;i<=35;i++) {
    const z=-i*2.6, h=4+2*Math.sin(i*4.7);
    // Towers give way to pines, then the same gate appears on the far shore.
    if (i<10 || i>19) {
      put(box,1,stone,-10,1.1,z,1.6,2.2,2.61);
      for (const dz of [-.9,0,.9]) put(box,1,stone,-10,2.42,z+dz,1.6,.45,.49);
      if (i%3) continue;
      put(box,1,0xfde9bf,-10,3,z,3,6,3);
      put(peak,1,roof,-10,7.4,z,2.65,3.1,2.65);
      for (const dz of [-.7,0,.7]) put(box,1,0x59385a,-8.48,4.5,z+dz,.08,1.2,.34);
      put(box,1,0xffca58,-10,9.3,z,.1,1.5,.1);
      put(box,1,0x8236ce,-10,9.65,z+1,.08,.8,2);
    } else {
      for (let j=0;j<3;j++) {
        const x=-4.3-j*3, y=h+j*1.3;
        put(box,1,0x553740,x,1,z+j,.4,3,.4);
        put(peak,1,j%2?0x116864:0x154451,x,y*.5+1,z+j,1.45,y,1.45);
        put(peak,1,0xedf9ff,x,y*.82+1,z+j,.59,y*.4,.59);
      }
    }
  }
  for (let i=-8;i<18;i++) {
    const h=11+7*Math.cos(i*4.4);
    put(peak,2,0x656799,-18,-1,-i*7,9,h*2,9);
    put(peak,2,0xffefff,-18,h*.73-1,-i*7,2.5,h*.54,2.5);
  }
  // Landmark gates rush overhead at departure and again near the end.
  for (const z of [-21,-51,-75,-99]) {
    put(box,1,stone,-3,3,z,1.05,6,1.1);
    put(box,1,0x70439a,-2.42,4,z,.16,2.7,1.22);
    put(box,0,stone,0,5.6,z,7,1.15,1.4);
    put(box,0,0xf5bd6b,0,5,z,6.1,.14,1.5);
    put(box,0,0x7833a5,0,5.75,z+.73,1.25,1.5,.1);
  }
  const groups=[];
  for (const {shape,band,items} of batches.values()) {
    const mesh=new THREE.InstancedMesh(shape,paint,items.length);
    items.forEach(({matrix,color},i)=>{
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,new THREE.Color(color));
    });
    mesh.userData.travel=band===2 ? 36 : 72;
    groups.push(mesh);
    scene.add(mesh);
  }
  return {
    move(progress) { for (const m of groups) m.position.z=progress*m.userData.travel; },
    dispose() { groups.forEach(m=>m.dispose()); box.dispose(); peak.dispose(); paint.dispose(); }
  };
}

export class ChampionDash {
  constructor() {
    this.road=new THREE.Scene();
    this.road.background=new THREE.Color(0xffd597);
    this.road.fog=new THREE.FogExp2(0xe5bada,.033);
    this.runner=new THREE.Scene();
    for (const scene of [this.road,this.runner]) {
      const sun=new THREE.DirectionalLight(0xffe6b3,2.1);
      sun.position.set(6,8,3);
      scene.add(sun,new THREE.HemisphereLight(0xfff5ff,0xaa86b7,1.65));
    }
    this.land=causeway(this.road);
    this.eye=new THREE.PerspectiveCamera(53,1,.05,100);
    this.local=new THREE.WebGLRenderTarget(800,450,{depthBuffer:true});
    this.local.texture.wrapS=this.local.texture.wrapT=THREE.MirroredRepeatWrapping;
    this.distant=this.local.clone();
    this.screen=new THREE.Scene();
    this.flat=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
    this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
      depthTest:false,depthWrite:false,
      uniforms:{away:{value:this.distant.texture},home:{value:this.local.texture},offset:{value:0},speed:{value:0},abroad:{value:0}},
      vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`varying vec2 v;
        uniform sampler2D home,away;
        uniform float speed,offset,abroad;
        void main(){
          vec3 c=vec3(0.);
          for(int i=-3;i<=3;i++){
            vec2 focus=vec2(.5,.57);
            vec2 ray=(v-focus)*(1.+float(i)*.032*speed);
            if(abroad<1.) c+=(1.-abroad)*texture2D(home,focus+ray*exp(-offset)).rgb/7.;
            if(abroad>0.) c+=abroad*texture2D(away,focus+ray).rgb/7.;
          }
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`
    }));
    this.screen.add(this.quad);
  }

  render(renderer,scene,camera,body,trip) {
    const target=renderer.getRenderTarget(), clear=renderer.autoClear;
    const {speed,offset,abroad,progress}=trip;
    try {
      if (abroad<1) {
        // Scroll only the environment. Keep the real rig sharp on top.
        body.visible=false;
        renderer.setRenderTarget(this.local);
        renderer.render(scene,camera);
        renderer.setRenderTarget(target);
        body.visible=true;
      }
      if (abroad>0) {
        this.eye.aspect=camera.aspect;
        this.eye.fov=52+speed*8;
        this.eye.updateProjectionMatrix();
        this.eye.position.set(.23,1.72,3.85);
        this.eye.lookAt(0,1.22,-2.4);
        this.land.move(progress);
        renderer.setRenderTarget(this.distant);
        renderer.render(this.road,this.eye);
        renderer.setRenderTarget(target);
      }
      const u=this.quad.material.uniforms;
      u.speed.value=speed;
      u.offset.value=offset;
      u.abroad.value=abroad;
      renderer.render(this.screen,this.flat);
      renderer.autoClear=false;
      renderer.clearDepth();
      // Borrow the already posed hierarchy for one draw, retaining its
      // world parent, animation bindings and original position.
      this.runner.children.push(body);
      renderer.render(this.runner,camera);
    } finally {
      if (this.runner.children.at(-1)===body) this.runner.children.pop();
      body.visible=true;
      renderer.autoClear=clear;
      renderer.setRenderTarget(target);
    }
  }

  dispose() {
    this.local.dispose();
    this.distant.dispose();
    this.land.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}
