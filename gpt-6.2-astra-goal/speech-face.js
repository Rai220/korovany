'use strict';

// The stored lip-seam landmarks distinguish coincident upper and lower vertices, including
// the separate UV islands on the inside. Values are jaw weights measured along mesh edges.
const lipSeamLandmarks = {
  Female: [
    'CQQKBAsEDARVBFYEVwRYBGIEYwRqBGsElwSYBPUE+AQjBSQFJQUmBScFKAUpBSoFKwUsBS0FLgUvBTAFMQUyBTMFNAU1BTYFNwU+BT8FQAVDBW8FcAVxBXIFcwV0BXUFegV/BYIFhQWMBZMFlAXbBdwF3QXeBegF6QXwBfEFHQYeBnsGfga5BroGuwa8Br0Gvga/BsAGwQbCBsMGxAbFBsYGxwbIBskGygbLBswGzQbUBtUG1gbZBgUHBgcHBwgHCQcOBxEHFAcXBxwHIwckB6oIrAiuCK8IsAixCNgI2wjcCN0I3gjfCOII5gjnCOgI6giiCaQJpQmmCScKKAoqCtIKjguPC5ALkQuYC6ALoQuiC6MLpgupC6oLqwusC60LrguvC7ALsQu2C7gLuQu6C70LwAvBC8ILwwvEC8cLyAvJC8oLywvMC90L3gvfC+AL4QviCy0MLgwvDDAMMQwyDHgMewx8DH0MfgyFDIYMhwyMDI0MjgySDJMMlAyVDJYMmgyeDKIMowykDKwMrQyuDK8MsAyxDLIMswy0DLUMtgy3DLgMuQy6DLsMvAy9DL4MvwzADMEMwgzDDMQMxQzGDMcMyAzJDMoMywzMDM0MzgzPDNAM0QzSDNoM3AyFDYcNiA2JDYoNiw2xDbMNtA21DbYNtw24DbsNvw3ADcMNaw5uDm8OcA7sDu8O8Q6VD0gQSRBKEFIQWRBaEFsQXBBfEGEQYhBjEGQQZRBmEGcQaBBpEG4QbxBwEHIQdBB3EHgQeRB8EH0QfhB/EIEQghCDEJMQlBCVEJYQmBCZEOEQ4hDjEOQQ5RDmECoRLREuES8RMBE3ETgRORFAEUERQhFDEUQRRxFIEUkRShFOEVQRVRFdEV4RXxFgEWERYhFjEWQRZRFmEWcRaBFpEWoRaxFsEW0RbhFvEXARcRFyEXMRdBF1EXYRdxF4EXkRehF7EXwRfRF+EX8RgBGBEYcRiRE=',
    'AAD//35+kpKSfpJ+fpKSfgAAAAAAAAAAAAAAAP///////5WVAJJ+fn5Dre/4////+yjhxQCSfn5+kpKSfpJ+fpKSfgAAAAAAAAAAAAAAAP///////5WVAJJ+fn7v+P////so4cUAkn4AfpKSkpKSkpKSfpJ+fpKSkn6SkpKSkn6SAAAAAAAAAAAAAAAeAH4AAAB+AP////+S////AAD///8AAAD//5L/AACSkpKSkoyfBTH/cwAH/9Ta5wD/c8z98vV7zP//////AAAAAP///x4GSLMAAACMs8b///8AAAD//wAAAAAAAAAAfpL/AH4AkpKSkpKSfpKSkn5+kpKSfpKSkpJ+kpIAAAAAAAAAAAAAfgAeAAB+AAD/////kv///wAA//8AAAD/kv//AACSkpKSjJKfc/8xBf8HAOfa1P8A/cxz8vX/zP////8AAAAA//+zSAYeAAAAxrOM////AAAA//8AAAAAAAAAkn7/AA==',
  ],
  Male: [
    '0wHUAR0CHgIfAiACIQIqAisCMgIzAmACvQLAAskDygPLA8wDzQPOA88D0APRA9ID0wPUA9UD1gPXA9gD2QPaA9sD3APiA+QD5QPmA+kDHwQgBCEEIgQjBCQEJQQmBCcEKAQpBCoEKwQwBDIEMwQ1BDYEOAR/BIAEgQSCBIMEjASNBJQElQTCBB8FIgUvBjAGMQYyBjMGNAY1BjYGNwY4BjkGOgY7BjwGPQY+Bj8GQAZBBkIGSAZKBksGTAZPBoUGhgaHBogGiQaKBosGjAaNBo4GjwaSBpQGlQaXBpgGmgabBpwG3AfdB94H3wfgB+EH4gfjB+QH5gcKCA0IDggPCBAIEQgSCBMIFAgVCBcIGAgZCBoIHAjUCNYI1wjYCOoIWQlaCQkKEAsRCxILGgsjCywLLQsuCy8LMAsxCzYLNws4CzkLOgs7CzwLPQs/C0ALQQtCC0ULRgtIC0kLTwtQC1ELUgubC5wLnQueC+8L8wv3C/gL+Qv6C/sL/Av9C/4LAgwDDAQMBQwGDAcMCAwJDAoMDgwPDBAMEQwTDBUMGQwaDBsMHAwdDB4MHwwgDCEMIgwjDCQMJQwmDCcMKAwpDCoMKwwsDDAMMQwyDDMMNQw2DDcMOgw7DDwMPQw+DD8MQAxDDEQMRQxHDEgMSQxKDEsMTAzxDPIM8wz0DPUM9gz3DPgM+gz8DB4NIA0hDSINIw0kDSUNJg0nDSgNKQ0rDSwNLQ0wDdgN2w3cDd0N6w1ZDl4OBw8GEAcQDxAYEB4QHxAgECEQIxAkECkQKhArECwQLRAuEC8QMBAxEDIQMxA2EDcQOBA6EDsQQBBBEEIQRBCKEIsQjBCNENwQ4BDjEOQQ5RDoEOkQ6hDrEOwQ7RDxEPIQ8xD0EPUQ9hD3EPgQ+RD9EP4Q/xAAEQIRBBEHEQgRCREKEQsRDBENEQ4RDxEQEREREhETERQRFREWERcRGxEcER0RHhEfESERJBElESYRJxEoESkRKhEtES4RLxExETIRMxE0ETURNhE=',
    'AABra4SE/4RrhGuEhGsAAAAAAAAAAAAAAAD///////+Ojv+Ed3drIYsnxrz/45D////ruwv/u/+u/2trhIT/hGuEa4SEawAAAAAAAAAAAAAAAP///////46O/4R3d2snxrz/45D////ruwv/u/+u////AQFrAX2EfX3//4SEfX1rfQEBawEBa319hGt9hH2vhH19AAAAAAASAm4BAWv///////+E/////wD//wAA/4z/AH19gIUiegPCN//T////+v////+urrPY80uhof/ow////1FSuu/t/////f/a/////wD///8SMZkAhaar////AP//AAAAAAAAAAFrAQF9fYR9//+EfWt9fYRrAQFrAQF9fYRrfYR9r4R9fQAAAAABbgISawH//////4T//////wD//wAA/4z/AH19hYAiejfCA////9P/+v/////Ys66u86GhS+j/w////1Lvuu3///3/2v//////AP//mTESAKumhf///wD//wAAAAAAAA==',
  ],
};
const speechGeometry = new WeakMap(),
  speechMaterials = new WeakMap(),
  oralKits = new Map();
const lipMasks = new Map(),
  restHeads = new Map();
const poseKeys = ['open', 'blink', 'round', 'spread', 'bite', 'tongue'];
// A–H are phonetic mouth cues. X is a genuine pause in the recording.
const speechShapes = {
  X: [0, 0, 0, 0, 0, 0],
  A: [0, 0, 0.02, 0.05, 0, 0],
  B: [0.13, 0, 0, 0.74, 0, 0],
  C: [0.53, 0, 0, 0.74, 0, 0],
  D: [0.97, 0, 0.03, 0.18, 0, 0],
  E: [0.65, 0, 0.68, 0, 0, 0],
  F: [0.3, 0, 1, 0, 0, 0],
  G: [0.33, 0, 0, 0.22, 0.95, 0],
  H: [0.48, 0, 0, 0.35, 0, 1],
};
function faceAnatomy(style) {
  return style.sex === 'Female'
    ? { eye: 1.654, seam: 1.5845, noseward: 0.089 }
    : { eye: 1.699, seam: 1.622, noseward: 0.092 };
}
function lipMask(sex) {
  if (!lipMasks.has(sex)) {
    const [encodedIndices, encodedWeights] = lipSeamLandmarks[sex];
    const keys = castValues(encodedIndices, Uint16Array),
      weights = castValues(encodedWeights, Uint8Array);
    lipMasks.set(sex, new Map(Array.from(keys, (key, i) => [key, weights[i] / 255])));
  }
  return lipMasks.get(sex);
}
function facialGeometry(mesh, style) {
  const source = mesh.geometry;
  if (speechGeometry.has(source)) return speechGeometry.get(source);
  const g = source.clone(),
    pos = g.attributes.position,
    uv = g.attributes.uv;
  const face = /^MI_Superhero/.test(mesh.name),
    eyes = mesh.name === 'MI_Eyes';
  const { seam, eye } = faceAnatomy(style),
    overrides = lipMask(style.sex);
  const offsets = poseKeys.map(() => new Float32Array(pos.count * 3));
  const [open, blink, round, spread, bite] = offsets;
  const tint = face ? new Float32Array(pos.count * 3).fill(1) : null;
  const moisture = face ? new Float32Array(pos.count) : null;
  const smooth = THREE.MathUtils.smoothstep;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i),
      k = i * 3;
    if (z < 0.004 || y < seam - 0.091 || y > eye + 0.085) continue;
    const front = smooth(z, 0.009, 0.066),
      dy = y - seam;
    if (!eyes && dy < 0.037) {
      const jaw = face && overrides.has(i) ? overrides.get(i) : 1 - smooth(dy, -0.0025, 0.0025);
      const sides = 1 - smooth(Math.abs(x), 0.008, 0.061);
      const lip = Math.exp(-((dy / 0.019) ** 2)) * front * sides;
      const commissure = Math.max(0, 1 - (x / 0.033) ** 2) ** 1.08;
      const chinWidth = THREE.MathUtils.lerp(
        commissure,
        1 - smooth(Math.abs(x), 0.023, 0.095),
        smooth(-dy, 0.009, 0.037),
      );
      const chin = (1 - smooth(-dy, 0.049, 0.095)) * front * chinWidth;
      open[k + 1] = 0.0042 * lip * commissure * (1 - jaw) - jaw * (0.015 * chin + 0.01 * lip * commissure);
      open[k + 2] = -0.0036 * jaw * chin - 0.0021 * jaw * lip;
      round[k] = -x * 0.52 * lip;
      round[k + 1] = (0.0014 * jaw - 0.0011 * (1 - jaw)) * lip;
      round[k + 2] = 0.01 * lip;
      spread[k] = x * 0.22 * lip;
      spread[k + 1] = 0.0045 * smooth(Math.abs(x), 0.005, 0.024) * lip;
      spread[k + 2] = -0.003 * lip;
      bite[k + 1] = 0.0065 * jaw * lip;
      bite[k + 2] = -0.008 * jaw * lip;
      if (face) {
        const inner = uv.getY(i) > 0.53 && Math.abs(dy) < 0.022 && Math.abs(x) < 0.043 && z > 0.04;
        if (inner) {
          // Skin atlas coordinates on the inside are a seam duplicate. The mouth lining
          // absorbs the bounced light; progressive darkening keeps the back in shadow.
          const depth = smooth(z + 19 * x * x, 0.065, 0.094);
          tint[k] = 0.124 + 0.31 * depth;
          tint[k + 1] = 0.02 + 0.12 * depth;
          tint[k + 2] = 0.033 + 0.12 * depth;
        }
        if (!inner && Math.abs(x) < 0.045 && uv.getY(i) < 0.5) {
          // The photographed vermilion border sits several texels below the authored
          // rest seam. Place its crease on the split edge before separating the lips.
          uv.setY(i, uv.getY(i) + (style.sex === 'Female' ? 0.0065 : 0.0041) * lip);
        }
        moisture[i] = inner ? 0.84 : lip * (1 - smooth(Math.abs(dy), 0.003, 0.012));
      }
    }
    const orbit = Math.exp(-(((Math.abs(x) - 0.034) / 0.021) ** 2));
    if (eyes) blink[k + 1] = -(y - eye) * 0.93;
    else if (face && y > eye - 0.003)
      blink[k + 1] = -0.012 * orbit * front * Math.exp(-(((y - eye - 0.006) / 0.01) ** 2));
  }
  if (face) {
    g.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    g.setAttribute('lipMoisture', new THREE.BufferAttribute(moisture, 1));
  }
  g.morphAttributes.position = offsets.map((values, i) => {
    const attr = new THREE.BufferAttribute(values, 3);
    attr.name = poseKeys[i];
    return attr;
  });
  g.morphTargetsRelative = true;
  speechGeometry.set(source, g);
  return g;
}
function speakingSkin(original) {
  if (speechMaterials.has(original)) return speechMaterials.get(original);
  const mat = original.clone(),
    originalHook = original.onBeforeCompile;
  mat.vertexColors = true;
  mat.onBeforeCompile = function (shader, renderer) {
    originalHook.call(original, shader, renderer);
    shader.vertexShader =
      'attribute float lipMoisture; varying float moisture;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nmoisture=lipMoisture;');
    shader.fragmentShader =
      'varying float moisture;\n' +
      shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,0.53,moisture*0.76);',
      );
  };
  mat.customProgramCacheKey = () => original.customProgramCacheKey() + '/lips';
  speechMaterials.set(original, mat);
  return mat;
}
// Build the dental arches and tongue in head bind space. One skinned draw call per
// speaking actor; upper incisors follow the skull, the lower arch follows the mandible.
function mouthInterior(style, skin) {
  const key = style.id;
  if (oralKits.has(key)) return oralKits.get(key);
  const { seam, noseward } = faceAnatomy(style);
  if (!restHeads.has(style.sex)) {
    const parts = borderCast.parts['Superhero_' + style.sex + '_FullBody'];
    const head = Object.values(parts)
      .flat()
      .map((key) => borderCast.mesh[key])
      .find((part) => part.m.startsWith('MI_Superhero'));
    restHeads.set(style.sex, castValues(head.p, Int16Array));
  }
  const canonical = restHeads.get(style.sex),
    bones = borderCast.rigs[style.sex].bones;
  const head = bones.indexOf('Head'),
    neck = bones.indexOf('neck_01');
  const sources = [],
    position = skin.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = canonical[i * 3] / 10000,
      y = canonical[i * 3 + 1] / 10000,
      z = canonical[i * 3 + 2] / 10000;
    if (Math.abs(x) > 0.044 || Math.abs(y - seam) > 0.035 || z < 0.049) continue;
    let neckWeight = 0;
    for (let j = 0; j < 4; j++)
      if (skin.attributes.skinIndex.array[4 * i + j] === neck)
        neckWeight += skin.attributes.skinWeight.array[4 * i + j];
    sources.push({
      x,
      y,
      z,
      dx: position.getX(i) - x,
      dy: position.getY(i) - y,
      dz: position.getZ(i) - z,
      neckWeight,
    });
  }
  function fitAt(x, y, z) {
    let sx = 0,
      sy = 0,
      sz = 0,
      sw = 0,
      total = 0;
    for (const v of sources) {
      const r2 = (x - v.x) ** 2 + (y - v.y) ** 2 + 0.25 * (z - v.z) ** 2;
      const w = 1 / (0.000014 + r2) ** 2;
      sx += w * v.dx;
      sy += w * v.dy;
      sz += w * v.dz;
      sw += w * v.neckWeight;
      total += w;
    }
    return [sx / total, sy / total, sz / total, sw / total];
  }
  const vertices = [],
    colors = [],
    indices = [],
    open = [],
    tongue = [],
    neckWeights = [];
  function lobe(center, radii, color, follow, tongueTip = false, squared = false) {
    const start = vertices.length / 3,
      shade = new THREE.Color(color);
    const [cx, cy, cz] = center,
      [rx, ry, rz] = radii;
    const [fitX, fitY, fitZ, neckWeight] = fitAt(cx, cy, cz);
    const cols = squared ? 8 : 18,
      rows = squared ? 6 : 9;
    const curve = (v) => (squared ? Math.sign(v) * Math.pow(Math.abs(v), 0.66) : v);
    for (let j = 0; j <= rows; j++) {
      const lat = Math.PI * (j / rows - 0.5);
      for (let i = 0; i <= cols; i++) {
        const angle = (2 * Math.PI * i) / cols;
        const u = Math.cos(lat) * Math.sin(angle),
          v = Math.sin(lat),
          w = Math.cos(lat) * Math.cos(angle);
        const x = cx + curve(u) * rx * (tongueTip ? 1 - 0.16 * Math.max(0, w) : 1);
        const ridge = tongueTip ? 0.0018 * (1 - Math.exp(-((x / 0.0032) ** 2))) * Math.max(0, v) : 0;
        const y = cy + curve(v) * ry + ridge;
        const z = cz + curve(w) * rz - 27 * (x * x - cx * cx);
        vertices.push(x + fitX, y + fitY, z + fitZ);
        neckWeights.push(neckWeight);
        const sideShade = 1 - 0.37 * Math.min(1, Math.abs(x) / 0.035);
        const shadeFactor = sideShade * (0.72 + 0.28 * Math.max(0, w));
        colors.push(shade.r * shadeFactor, shade.g * shadeFactor, shade.b * shadeFactor);
        open.push(0, -0.024 * follow, -0.0045 * follow);
        const tip = tongueTip ? THREE.MathUtils.smoothstep(w, -0.45, 0.92) : 0;
        tongue.push(0, 0.015 * tip, 0.0041 * tip);
        if (j && i) {
          const n = start + j * (cols + 1) + i;
          indices.push(n - cols - 2, n - cols - 1, n, n - cols - 2, n, n - 1);
        }
      }
    }
  }
  // The dark socket completely backs the lip seam. The original skin already models
  // its upper and lower linings, so enamel and tongue sit behind the moving lip rolls.
  lobe([0, seam - 0.005, noseward - 0.019], [0.04, 0.027, 0.0035], 0x361519, 0.29);
  lobe([0, seam - 0.003, noseward - 0.014], [0.023, 0.0042, 0.01], 0xa44e50, 0.69, true);
  for (const side of [-1, 1]) {
    let edge = 0.00006;
    for (const [i, width] of [0.0079, 0.0064, 0.0059, 0.006].entries()) {
      const x = side * (edge + width / 2),
        arch = noseward - 0.0088 - 27 * x * x - 7300 * x ** 4;
      lobe([x, seam + 0.0054 + i * 0.00037, arch], [0.5 * width, 0.0052, 0.0019], 0xd7cbb0, 0, false, true);
      lobe(
        [x * 0.91, seam - 0.0072, arch - 0.0018],
        [0.45 * width, 0.0041, 0.0015],
        0xc5b396,
        0.9,
        false,
        true,
      );
      edge += width + 0.00012;
    }
  }
  const g = new THREE.BufferGeometry(),
    n = vertices.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const boneIndices = new Uint16Array(n * 4),
    boneWeights = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    boneIndices[4 * i] = head;
    boneIndices[4 * i + 1] = neck;
    boneWeights[4 * i] = 1 - neckWeights[i];
    boneWeights[4 * i + 1] = neckWeights[i];
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(boneIndices, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(boneWeights, 4));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.morphTargetsRelative = true;
  const zero = new Float32Array(vertices.length);
  g.morphAttributes.position = poseKeys.map((name, i) => {
    const attr = new THREE.Float32BufferAttribute(i === 0 ? open : i === 5 ? tongue : zero, 3);
    attr.name = name;
    return attr;
  });
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.7,
    metalness: 0,
    envMapIntensity: 0.34,
  });
  const kit = [g, material];
  oralKits.set(key, kit);
  return kit;
}
// Skin and enamel use different topologies. The final aperture test uses the live
// vermilion seam projected by this camera, including the perspective from the side.
const lipRim = {
  Female: [
    1740, 1732, 1730, 1728, 4178, 4249, 1034, 3041, 2968, 1322, 1324, 1326, 1334, 3040, 1332, 1330, 3002, 3016,
    1036, 4222, 4206, 1736, 1738, 4243,
  ],
  Male: [
    1612, 4155, 1592, 1590, 1588, 4164, 468, 2898, 974, 976, 978, 2888, 998, 2897, 986, 984, 2873, 982, 1692,
    1596, 4137, 1598, 1600, 4160,
  ],
};
function fitLipAperture(interior, skin, sex) {
  const material = (interior.material = interior.material.clone());
  const rim = lipRim[sex],
    outline = rim.map(() => new THREE.Vector2());
  const vertex = new THREE.Vector3(),
    clip = new THREE.Matrix4();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lipOutline = { value: outline };
    shader.vertexShader =
      'varying vec4 mouthClip;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nmouthClip=gl_Position;',
      );
    shader.fragmentShader =
      'varying vec4 mouthClip; uniform vec2 lipOutline[24];\n' +
      shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `#include <alphatest_fragment>
      vec2 uvMouth=mouthClip.xy/mouthClip.w;
      bool insideMouth=false;
      vec2 lastLip=lipOutline[23];
      for(int k=0;k<24;k++){
        vec2 nextLip=lipOutline[k];
        if((lastLip.y>uvMouth.y)!=(nextLip.y>uvMouth.y)){
          float crossX=(nextLip.x-lastLip.x)*(uvMouth.y-lastLip.y)/(nextLip.y-lastLip.y)+lastLip.x;
          if(uvMouth.x<crossX) insideMouth=!insideMouth;
        }
        lastLip=nextLip;
      }
      if(!insideMouth) discard;`,
      );
  };
  material.customProgramCacheKey = () => 'skinned-oral-aperture';
  interior.onBeforeRender = (renderer, scene, camera) => {
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(skin.matrixWorld);
    for (let i = 0; i < rim.length; i++) {
      skin.getVertexPosition(rim[i], vertex).applyMatrix4(clip);
      outline[i].set(vertex.x, vertex.y);
    }
  };
}
function prepareSpeechFace(actor) {
  const u = actor.userData;
  if (u.speechFace) return u.speechFace;
  const face = [];
  for (const mesh of actor.children) {
    if (!mesh.isSkinnedMesh || !/^(MI_Superhero|MI_Hair|MI_Eyes)/.test(mesh.name)) continue;
    if (mesh.name.startsWith('MI_Hair') && !u.actorStyle.hair.includes('Beard')) continue;
    mesh.geometry = facialGeometry(mesh, u.actorStyle);
    if (mesh.geometry.hasAttribute('lipMoisture')) mesh.material = speakingSkin(mesh.material);
    mesh.updateMorphTargets();
    face.push(mesh);
  }
  if (face.length) {
    const skin = face.find((part) => part.name.startsWith('MI_Superhero'));
    const mesh = new THREE.SkinnedMesh(...mouthInterior(u.actorStyle, skin.geometry));
    mesh.name = 'teeth-tongue';
    fitLipAperture(mesh, skin, u.actorStyle.sex);
    mesh.bind(u.skeleton, face[0].bindMatrix);
    mesh.boundingSphere = face[0].boundingSphere;
    mesh.receiveShadow = true;
    actor.add(mesh);
    u.mouthInterior = mesh;
    mesh.visible = false;
    face.push(mesh);
  }
  return (u.speechFace = face);
}
function characterVoices(kind, tag) {
  const names = [];
  if (typeof dialogueCast !== 'undefined')
    for (const [name, [k, t]] of Object.entries(dialogueCast))
      if (tag === t && (k === kind || t !== 'hero')) names.push(name);
  if (tag === 'hero') {
    const voice = { elf: 'Лесной разведчик', guard: 'Дворцовый стражник', regent: 'Владыка форта' }[kind];
    if (voice) names.push(voice);
  }
  return names;
}
function animateCharacterFace(actor, t) {
  const u = actor.userData;
  const speaking = u.voiceNames?.includes(realmVoice.speaker) && realmVoice.active;
  if (!speaking && !u.speechFace) return;
  const face = u.speechFace || prepareSpeechFace(actor);
  const cues = speaking && speechCues[realmVoice.clipKey];
  // Centre a short, symmetric coarticulation window on the actual media playhead.
  // A pause, blocked playback or a silent listener always owns a relaxed pose.
  const position = realmVoice.playhead * 50,
    sample = Math.floor(position),
    phase = position - sample;
  const left = speechShapes[cues?.[sample - 1]] || speechShapes.X;
  const middle = speechShapes[cues?.[sample]] || speechShapes.X;
  const right = speechShapes[cues?.[sample + 1]] || speechShapes.X;
  const ahead = speechShapes[cues?.[sample + 2]] || speechShapes.X;
  const blinkAt = (t + (u.actorStyle.sex === 'Female' ? 1.13 : 0.32) + (u.phase || 0)) % 3.87;
  for (let i = 0; i < 6; i++) {
    const value =
      i === 1
        ? blinkAt >= 0 && blinkAt < 0.15
          ? Math.sin((Math.PI * blinkAt) / 0.15) ** 2
          : 0
        : (1 - phase) * (0.25 * left[i] + 0.5 * middle[i] + 0.25 * right[i]) +
          phase * (0.25 * middle[i] + 0.5 * right[i] + 0.25 * ahead[i]);
    if (i === 0 && u.mouthInterior) u.mouthInterior.visible = value > 0.025;
    for (const mesh of face) mesh.morphTargetInfluences[i] = value;
  }
}
