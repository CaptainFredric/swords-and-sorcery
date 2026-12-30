import * as THREE from 'three';

// What Sunder All That Rusts does to the sword that does it: it is suddenly far too heavy for its size, and it hums with
// it. The steel goes dark and close-grained with a dull heat at its edges, and shivers along its length like a struck
// bell (always a little; hard for a moment after every blow), so that its edge is seen in more places than one. What is
// near it is drawn in: grit out of the air falls on to the blade from all round, and now and then the air itself closes
// on it from the point to the hilt.
//
// The shiver and the dark are in the sword's own material (heavySteel); the rest hangs in the sword's own frame
// (thrownSwordView.mjs swordFrom): its point at the origin, its hilt behind it (+z), its width across x. Three draws a
// sword. Looks only: the reach and the blow are the sword's own.

const HALF = 0.058;     // half the width of the blade (measured from the model: its point tapers over the last 0.2 m)
const GHOSTS = Object.freeze([[1, 0.35], [-1, -0.35], [0.5, -0.8], [-0.5, 0.8]]); // where the shiver shows it as well: across its flats, across its width
const GRIT = 34, PULLS = 3, GATHER = 0.3, LETS_GO = 0.4;
export const SHIVER = Object.freeze({ rest: 0.0022, struck: 0.02, dies: 5.5, rate: 173 }); // metres at the point; a second's dying away; radians a second
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _none = new THREE.Matrix4().makeScale(0, 0, 0);
const noise = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
const smooth = (t) => { const s = Math.max(0, Math.min(1, t)); return s * s * (3 - 2 * s); };

/** How hard the blade is shivering: `struck` seconds since a blow of `force` (metres at its point). */
export const shiverOf = (struck = Infinity, force = 1) => SHIVER.rest + (struck < 2 ? SHIVER.struck * force * Math.exp(-SHIVER.dies * struck) : 0);

/**
 * A sword's steel, heavy: `material` (a copy, this sword's own) darkened, and shivering in its vertex shader. frame:
 * { matrix (the geometry's space to the sword's bone), aim, wide, reach, book } (looseSword.mjs). uniforms: { uHeft
 * (0..1), uShiver (metres), uShiverAt (radians); and for a great one's (obsidianBlade.mjs) uGreat (whether it is one),
 * uGlass (whether the steel is off it), uCrack (how far up it is cracked), uGlow, uVein (the colour in the cracks) }.
 */
export function heavySteel(material, frame, uniforms) {
  const aim = new THREE.Vector3().fromArray(frame.aim), across = new THREE.Vector3().crossVectors(aim, _p.fromArray(frame.wide)).normalize();
  // (a metre across the flats, in the geometry's own space)
  const back = new THREE.Matrix3().setFromMatrix4(frame.matrix).invert(), own = { uSword: { value: frame.matrix }, uAim: { value: aim }, uAcross: { value: across.applyMatrix3(back) },
    uBlade: { value: new THREE.Vector2(frame.book + 0.02, frame.reach) }, uWide: { value: new THREE.Vector3().fromArray(frame.wide) }, uHalf: { value: HALF }, uBladeLong: { value: frame.reach - frame.book } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, own);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uSword;\nuniform vec3 uAim;\nuniform vec3 uAcross;\nuniform vec2 uBlade;\nuniform float uShiver;\nuniform float uShiverAt;\nvarying float vAlong;\nvarying vec3 vSwordAt;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSwordAt = (uSword * vec4(position, 1.)).xyz;
        vAlong = clamp((dot(vSwordAt, uAim) - uBlade.x) / (uBlade.y - uBlade.x), 0., 1.);
        // (held at the hilt and free at the point, with one still place in between, as a struck blade rings)
        transformed += uAcross * uShiver * sin(uShiverAt) * vAlong * (vAlong * 1.9 - .9);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uWide;\nuniform float uHalf;\nuniform float uBladeLong;\nuniform float uHeft;\nuniform float uShiver;\nuniform float uGreat;\nuniform float uGlass;\nuniform float uCrack;\nuniform float uGlow;\nuniform vec3 uVein;\nvarying float vAlong;\nvarying vec3 vSwordAt;
        // (the pieces it would break into: x how near the line between two of them, yz each one's own)
        vec2 bladeHash(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
        vec3 bladePieces(vec2 p) { vec2 n = floor(p), f = fract(p), own = vec2(0.); float a = 9., b = 9.;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), o = bladeHash(n + g); float d = length(g + .15 + .7 * o - f); if (d < a) { b = a; a = d; own = bladeHash(n + g + 17.); } else if (d < b) b = d; }
          return vec3(b - a, own); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float heavy = uHeft * smoothstep(.0, .04, vAlong), seamed = 0.;
        // (dark all through, its grain pressed close along it; the heat is at its two edges)
        float acrossIt = dot(vSwordAt, uWide), grained = fract(sin(floor(acrossIt * 900.) * 12.9898) * 43758.5453);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03, .026, .03) * (.55 + .9 * grained), heavy * .95 * (1. - uGreat));
        // a great one's: cracked from the point up, steel at first and then black glass, each piece of it its own dark
        float onBlade = uGreat * smoothstep(.0, .03, vAlong); vec2 lies = vec2(vAlong * uBladeLong, acrossIt);
        vec3 pieces = bladePieces(lies * vec2(13., 21.) + 3.), veins = bladePieces(lies * vec2(7., 34.) + 11.);
        float run = smoothstep(0., .1, uCrack * 1.12 - (1. - vAlong) - .06 * pieces.y), split = (1. - smoothstep(.03, .12, pieces.x)) * run * onBlade, vein = (1. - smoothstep(.0, .05, veins.x)) * uGlass * onBlade;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.008, .006, .012) * (.5 + 1.5 * pieces.z), uGlass * onBlade);
        diffuseColor.rgb *= 1. - .85 * split;
        seamed = heavy * (1. - uGreat) * smoothstep(.78, .97, abs(acrossIt) / (uHalf * min(1., (1. - vAlong) * (uBladeLong / .2) + .02)));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .3 + .22 * pieces.y, uGlass * onBlade);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, .05, uGlass * onBlade);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (vec3(pieces.yz, .5) - .5) * .4 * uGlass * onBlade);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // (brighter as it rings)
        totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(.95, .13, .02) * seamed * (.16 + min(1.3, uShiver * 62.)), heavy * (1. - uGreat));
        // (the light in its cracks; and in the glass, thin in its veins and along whatever of it is turned away)
        totalEmissiveRadiance += uVein * split * uGlow * 1.9 + uVein * vein * (.5 + min(.35, uShiver * 14.)) + uVein * uGlass * onBlade * .16 * pow(1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), 4.);`);
  };
  material.customProgramCacheKey = () => 'spellblade-heavy-steel-7';
  return material;
}

let grain = null, grit = null, pull = null, close = null, ghostly = null;
// the blade's outline, flat (its point at the origin, its hilt a metre behind it)
function outline(half) {
  const shape = new THREE.Shape([[0, 0], [half, 0.2], [half, 1], [-half, 1], [-half, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
}
const ghostOf = () => (ghostly ??= new THREE.MeshBasicMaterial({ color: 0x2a1c1a, transparent: true, opacity: 0.36, depthWrite: false, side: THREE.DoubleSide }));
const gritOf = () => (grit ??= new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.95, metalness: 0.2, flatShading: true }));
// (the air closing on the blade: a thin ring, seen as a darker edge with a little of the heat in it)
const closeOf = () => (close ??= new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: false, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide }));

/** The grit and the closing air of one sword. length: of its blade. The group goes in the sword's own frame. */
export function createSunderHeft({ length = 0.95, half = HALF } = {}) {
  const group = new THREE.Group();
  group.name = 'SunderHeft';
  grain ??= new THREE.TetrahedronGeometry(1, 0);
  pull ??= new THREE.RingGeometry(0.93, 1, 28);
  const ghosts = new THREE.InstancedMesh(outline(half), ghostOf(), GHOSTS.length);
  const motes = new THREE.InstancedMesh(grain, gritOf(), GRIT), rings = new THREE.InstancedMesh(pull, closeOf(), PULLS);
  const tone = new THREE.Color();
  for (let i = 0; i < PULLS; i += 1) rings.setColorAt(i, tone.setHex(0x000000));
  for (const mesh of [ghosts, motes, rings]) { mesh.frustumCulled = false; group.add(mesh); }
  group.visible = false;
  let on = false, changed = -Infinity, struckAt = -Infinity, force = 1;
  return {
    group,
    /** A blow: it rings with it, and what was falling on to it is shaken off. */
    kick(hard = 1, timeSec = null) { force = hard; struckAt = timeSec ?? this.at ?? 0; },
    /** Immediately clears the heavy blade ghosts, grit motes, and heat rings. */
    reset() {
      on = false;
      changed = -Infinity;
      struckAt = -Infinity;
      force = 0;
      group.visible = false;
    },
    /** How hard it is shivering now, and how far it has taken hold (0..1). */
    get shiver() { return shiverOf((this.at ?? 0) - struckAt, force); },
    get heft() { const age = (this.at ?? 0) - changed; return on ? smooth(age / GATHER) : 1 - smooth(age / LETS_GO); },
    update(active, timeSec) {
      this.at = timeSec;
      if (active !== on) { on = active; changed = timeSec; if (on) { struckAt = timeSec; force = 0.8; } }
      const heft = this.heft, since = timeSec - struckAt;
      group.visible = heft > 0.004;
      if (!group.visible) return;
      // (it is seen in more places than one at once: the harder it rings, the farther out)
      const wide = this.shiver * 2.3 + 0.011;
      GHOSTS.forEach(([flat, side], i) => {
        const beat = 0.75 + 0.25 * Math.sin(timeSec * (41 + i * 9)), lean = wide * beat / length;
        ghosts.setMatrixAt(i, _m.compose(_p.set(side * wide * 0.8 * beat, flat * wide * beat, 0), _q.setFromEuler(_e.set(flat * lean, -side * lean * 0.8, 0)), _s.set(heft, 1, length)));
      });
      ghosts.instanceMatrix.needsUpdate = true;
      const thrown = since < 0.45 ? Math.exp(-7 * since) * force : 0;
      for (let i = 0; i < GRIT; i += 1) {
        // (each falls in from its own place, faster as it nears, sits on the steel a moment, and is another)
        const lasts = 0.55 + 0.6 * noise(i, 1), turn = timeSec / lasts + noise(i, 2), round = Math.floor(turn), t = turn - round, a = noise(i, 3 + round % 97) * Math.PI * 2;
        const far = (0.1 + 0.2 * noise(i, 5 + round % 89)) * (1 - Math.min(1, t / 0.8) ** 2.6) + half * 0.45 + thrown * (0.1 + 0.12 * noise(i, 6));
        _p.set(Math.cos(a) * far, Math.sin(a) * far * 0.8, length * (0.02 + 0.92 * noise(i, 7 + round % 83)));
        const size = (0.0032 + 0.0048 * noise(i, 8)) * heft * smooth(t / 0.25) * (1 - smooth((t - 0.9) / 0.1));
        motes.setMatrixAt(i, size > 1e-5 ? _m.compose(_p, _q.setFromEuler(_e.set(turn * 9, i, turn * 7)), _s.setScalar(size)) : _none);
      }
      for (let i = 0; i < PULLS; i += 1) {
        const t = (timeSec / 1.15 + i / PULLS) % 1, round = (0.17 * (1 - t) ** 1.7 + half * 1.1) * (1 + thrown), seen = heft * smooth(t / 0.3) * (1 - smooth((t - 0.72) / 0.28));
        _p.set(0, 0, length * (0.06 + 0.8 * t));
        rings.setMatrixAt(i, _m.compose(_p, _q.identity(), _s.set(round, round * 0.62, 1)));
        rings.setColorAt(i, tone.setRGB(0.10 + 0.9 * seen * 0.55, 0.05 + 0.18 * seen, 0.04));
        if (seen < 0.02) rings.setMatrixAt(i, _none);
      }
      motes.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = rings.instanceColor.needsUpdate = true;
    },
    dispose() { group.removeFromParent(); ghosts.geometry.dispose(); ghosts.dispose(); motes.dispose(); rings.dispose(); },
  };
}

const _aim = new THREE.Vector3(), _wide = new THREE.Vector3(), _across = new THREE.Vector3();
/** ...and hung on a knight's own sword, by its bone (looseSword.mjs). Null for a model without one. */
export function hangSunderHeft(bone) {
  const shape = bone?.userData.sword;
  if (!shape) return null;
  const heft = createSunderHeft({ length: Math.max(0.4, shape.reach - (shape.book ?? 0.1) - 0.02) });
  _aim.fromArray(shape.aim).negate(); _wide.fromArray(shape.wide);
  heft.group.matrix.makeBasis(_wide, _across.crossVectors(_aim, _wide), _aim).multiply(new THREE.Matrix4().makeTranslation(0, 0, -shape.reach));
  heft.group.matrixAutoUpdate = false;
  bone.add(heft.group);
  return heft;
}
