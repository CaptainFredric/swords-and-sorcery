// A glow, not a bubble: brightest through its middle and nothing at its rim (a plain translucent ball shows its edge).
export function softGlow(material) {
  material.opacity *= 2.6;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vThrough;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec3 glowNormal = normal;
        #ifdef USE_INSTANCING
          glowNormal = mat3(instanceMatrix) * glowNormal;
        #endif
        vThrough = abs(dot(normalize(normalMatrix * glowNormal), normalize(-mvPosition.xyz)));`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vThrough;')
      .replace('#include <opaque_fragment>', 'diffuseColor.a *= pow(vThrough, 3.5);\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => 'soft-glow';
  return material;
}
