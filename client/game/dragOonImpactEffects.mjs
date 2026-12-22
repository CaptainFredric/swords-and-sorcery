import * as THREE from 'three';

const MAX_IMPACTS = 5;
const LIFE_SEC = 0.90;
const IMPRINT_SEC = 0.48;

function imprintMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
    uniforms: { tint: { value: new THREE.Color() }, opacity: { value: 0 } },
    vertexShader: `
      varying vec2 footprintUv;
      void main() {
        footprintUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 tint;
      uniform float opacity;
      varying vec2 footprintUv;
      void main() {
        vec2 p = footprintUv * 2.0 - 1.0;
        float radius = length(p);
        float grain = 0.88 + 0.12 * sin(p.x * 71.0 + sin(p.y * 49.0)) * sin(p.y * 67.0);
        float edge = 1.0 - smoothstep(0.8, 1.0, radius);
        vec3 color = mix(tint * 0.26, tint * 0.83, smoothstep(0.3, 0.91, radius) * grain);
        gl_FragColor = vec4(color, edge * grain * opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export class DragOonImpactEffects {
  constructor(parent) {
    this.parent = parent;
    this.shell = new THREE.SphereGeometry(1, 36, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    this.band = new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2);
    this.imprint = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
    this.impacts = [];
  }

  spawn(point, wave, at, { steel = false, ignition = false, strength = 1 } = {}) {
    let impact = this.impacts.find(item => !item.root.visible);
    if (!impact && this.impacts.length >= MAX_IMPACTS) {
      impact = this.impacts.reduce((oldest, item) => item.at < oldest.at ? item : oldest);
    }
    if (!impact) {
      const root = new THREE.Group();
      root.name = 'DragOonImpactFootprint';
      const material = () => new THREE.MeshBasicMaterial({
        transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -2,
      });
      const outer = new THREE.Mesh(this.band, material());
      const inner = new THREE.Mesh(this.band, material());
      const imprint = new THREE.Mesh(this.imprint, imprintMaterial());
      imprint.name = 'DragOonGroundImprint';
      const dome = new THREE.Mesh(this.shell, material());
      root.add(dome, outer, inner, imprint);
      this.parent.add(root);
      impact = { root, outer, inner, imprint, dome };
      this.impacts.push(impact);
    }
    Object.assign(impact, { at, wave, strength, ignition });
    const { root, outer, inner, imprint, dome } = impact;
    root.position.set(point.x, (point.y ?? 0) + 0.045, point.z);
    root.rotation.y = wave.heading ?? 0;
    root.visible = true;
    const rimColor = ignition ? 0xc45127 : steel ? 0xaaaa98 : 0xc6ae85;
    outer.material.color.setHex(rimColor);
    inner.visible = ignition;
    inner.material.color.setHex(0xff692f);
    imprint.visible = !ignition;
    imprint.material.uniforms.tint.value.setHex(steel ? 0xe7a068 : 0xdabb87);
    dome.material.color.setHex(rimColor);
  }

  step(now) {
    for (const { root, outer, inner, imprint, dome, at, wave, strength, ignition } of this.impacts) {
      if (!root.visible) continue;
      const age = Math.max(0, now - at);
      const life = ignition ? LIFE_SEC * 0.52 : LIFE_SEC;
      if (age >= life || at - now > 0.5) {
        root.visible = false;
        continue;
      }
      const grow = 0.62 + 0.38 * Math.min(1, age / 0.14);
      const fade = (1 - age / life) ** 1.35;
      root.scale.set(wave.width * grow, wave.height * grow, wave.length * grow);
      inner.scale.set(wave.inner, 1, wave.inner);
      outer.material.opacity = fade * strength * (ignition ? 0.23 : 0.30);
      inner.material.opacity = fade * strength * 0.64;
      if (!ignition) {
        // The core is already on the ground at contact. Only the outer wave travels.
        imprint.visible = age < IMPRINT_SEC;
        imprint.scale.set(wave.inner / grow, 1, wave.inner / grow);
        imprint.material.uniforms.opacity.value = 0.74 * strength * Math.max(0, 1 - age / IMPRINT_SEC) ** 1.15;
      }
      dome.material.opacity = fade * strength * (ignition ? 0.06 : 0.11);
    }
  }

  dispose() {
    for (const { root, outer, inner, imprint, dome } of this.impacts) {
      root.removeFromParent();
      outer.material.dispose();
      inner.material.dispose();
      imprint.material.dispose();
      dome.material.dispose();
    }
    this.shell.dispose();
    this.band.dispose();
    this.imprint.dispose();
  }
}
