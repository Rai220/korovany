'use strict';

// Each material has a repeatable colour photograph and a linear plate with
// surface height in red and local roughness in green. The scale is set in the UVs.
const dragonSurfaceCache = new Map();
function dragonSurface(kind) {
  if (dragonSurfaceCache.has(kind)) return dragonSurfaceCache.get(kind);
  const finish = {
    hide: [0xe4e4d9, 0.033],
    belly: [0xd6c7ac, 0.021],
    horn: [0xe9deca, 0.012],
    membrane: [0xede0cc, 0.011],
  };
  let material;
  if (kind === 'bone') {
    material = new THREE.MeshStandardMaterial({ color: 0xd5bf98, roughness: 0.43 });
  } else {
    const loader = new THREE.TextureLoader();
    const plate = sargatSurfaceImages[kind];
    const map = loader.load(plate.albedo);
    const surface = loader.load(plate.surface);
    map.colorSpace = THREE.SRGBColorSpace;
    for (const tex of [map, surface]) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;
    }
    material = new THREE.MeshStandardMaterial({
      color: finish[kind][0],
      map,
      bumpMap: surface,
      bumpScale: finish[kind][1],
      roughnessMap: surface,
      roughness: 1,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    if (kind === 'membrane') {
      material.vertexColors = true;
      // Thin collagen lets a little sunlight through its back. The response follows
      // the directional light in either region and disappears under diffuse skies.
      material.onBeforeCompile = (shader) => {
        const marker = '#include <opaque_fragment>';
        shader.fragmentShader = shader.fragmentShader.replace(
          marker,
          `
          #if NUM_DIR_LIGHTS > 0
            float throughWing = max(0.0, -dot(normal, directionalLights[0].direction));
            float wingGrain = smoothstep(0.018, 0.26, dot(diffuseColor.rgb, vec3(.30, .56, .14)));
            outgoingLight += throughWing * wingGrain * directionalLights[0].color
                           * vec3(.105, .045, .019);
          #endif
          ${marker}`,
        );
      };
      material.customProgramCacheKey = () => 'sargat-translucent-wing';
    }
  }
  material.name = 'sargat-' + kind;
  dragonSurfaceCache.set(kind, material);
  return material;
}
