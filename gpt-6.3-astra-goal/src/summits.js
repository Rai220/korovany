'use strict';
// Sub-metre eroded terrain beyond the playable area. Normals and sediment
// hold much finer relief than the geometry alone. Reuse after starting anew.
let mountains;
async function prepareAlps() {
  const { size: n, span, H, A } = window.peaks;
  delete window.peaks;
  const decompress = async (enc) =>
    new Response(
      new Blob([unitsToBytes(enc)]).stream().pipeThrough(new DecompressionStream('deflate'))
    ).arrayBuffer();
  const [height, shadow] = await Promise.all([decompress(H), decompress(A)]);
  const y = new Uint16Array(height),
    ao = new Uint8Array(shadow);
  const normals = new Uint8Array(n * n * 4);
  for (let j = 0; j < y.length; j += n) for (let i = j + 1; i < j + n; i++) y[i] += y[i - 1];
  const s = (2 * span) / (n - 1),
    up = s * 2 * 179;
  for (let i = n; i < y.length - n; i++) {
    const x = y[i - 1] - y[i + 1],
      z = y[i - n] - y[i + n],
      a = 127 / sqrt(up * up + x * x + z * z);
    normals[i * 4] = 128 + a * x;
    normals[i * 4 + 1] = 128 + a * up;
    normals[i * 4 + 2] = 128 + a * z;
    normals[i * 4 + 3] = ao[i] * 2;
  }
  const folded = new T.DataTexture(normals, n, n);
  folded.generateMipmaps = true;
  folded.minFilter = T.LinearMipmapLinearFilter;
  folded.magFilter = T.LinearFilter;
  folded.needsUpdate = true;
  const grade = new T.DataTexture(
    Uint8Array.from(y, (v) => Math.min(255, v / 141)),
    n,
    n,
    T.RedFormat
  );
  grade.minFilter = grade.magFilter = T.LinearFilter;
  grade.needsUpdate = true;
  mountains = { height: y, step: s, n, span, folded, grade };
}

function distantSlopes() {
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      chart: { value: mountains.folded },
      reliefChart: { value: mountains.grade },
      span: { value: mountains.span * 2 },
      pigments,
      fineNormal: reliefMap,
      paintDetail,
      sun: climate.sun,
      time: climate.time,
      cloud: climate.rain,
      day: climate.light,
      dusk: climate.dusk,
      mist: { value: scene.fog.color },
      grainy: { value: grain() },
      sheet: climate.flash,
      humidity: { value: 0 },
      valleyMist: { value: 0 },
      boundary: { value: FIELD },
    },
    vertexShader: `
     varying vec3 pt;
     varying vec3 mainNormal;
     void main(){
       pt=position;mainNormal=normal;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }
   `,
    fragmentShader:
      swatchGLSL +
      `
     varying vec3 pt,mainNormal;
     uniform vec3 mist,sun;
     uniform float span,time,day,dusk,cloud,sheet,humidity,valleyMist,boundary;
     uniform sampler2D chart,grainy,reliefChart;
     void main(){
       vec3 delta=pt-cameraPosition;
       float d=length(delta);
       vec2 atlas=pt.xz/span+.5;
       vec4 rock=texture2D(chart,atlas,-1.26);
       vec3 n=normalize(mix(normalize(mainNormal),rock.rgb*2.-1.,.894));
       vec3 shade=texture2D(grainy,(pt.xz+pt.y*.329)*.019).rgb;
       vec2 surf=vec2(pt.x+pt.z*.641,pt.y+.261*pt.z-.14*pt.x);
       vec3 crag=albedo(surf*vec2(.062,.035),4.);
       vec3 stratum=albedo(surf*.013,12.);
       vec3 grit=texture2D(grainy,surf*.089,-.83).rgb;
       vec3 sampleN=facet(surf*.042,4.);
       vec2 fold=vec2(pt.x*.447-pt.z+pt.y*.39,pt.y*.76-pt.x*.038);
       vec3 fault=albedo(fold*.024,12.);
       n=normalize(n+vec3(sampleN.x,sampleN.y,sampleN.z-1.)*.397);
       float cuts=.234*shade.g+.38*stratum.g+.538*crag.r+.32*grit.g+.367*fault.r;
       float line=clamp((pt.y-72.)*.019,-1.,.492);
       float ice=smoothstep(.961,1.386,line+n.y*.73+cuts-.064)
          *smoothstep(.27,.596,n.y+.46*grit.g-.144);
       vec3 slate=(crag*.552+stratum*.381+fault*.241)*vec3(.563,.63,.673);
       vec3 snow=vec3(.752,.827,.891)*(.636+shade.g*.298+grit.r*.293);
       vec3 color=mix(slate,snow,ice);
       float lit=1.;
       if(day>.008){
         float above=texture2D(reliefChart,atlas).r;
         for(int j=0;j<7;j++){
           float r=2.+float(j*j)*1.775;
           float h=texture2D(reliefChart,atlas+sun.xz*r/span).r;
           lit=min(lit,smoothstep(-1.7,.172,(above-h)*201.19+r*sun.y));
         }
       }
       vec3 sunlit=mix(vec3(1.331,1.199,.963),vec3(1.724,.717,.367),dusk);
       float sunPower=max(0.,dot(n,sun))*(1.-cloud*.926)*(.09+.941*lit);
       vec3 direct=sunlit*sunPower;
       vec3 waterSky=mix(vec3(.266,.383,.538),vec3(.757,.719,.67),cloud);
       color*=mix(vec3(.098,.158,.273),direct+waterSky*(.61+.35*n.y),day);
       color*=.29+.857*rock.a;
       color+=vec3(.436,.48,.557)*sheet;
       // Use exactly the field's optical depth on the common boundary.
       // Gradually thin the column of air over the highest distant ridges.
       float height=smoothstep(27.,126.,pt.y);
       float edge=smoothstep(0.,102.,max(abs(pt.x),abs(pt.z))-boundary);
       float eyeZ=max(0.,-(viewMatrix*vec4(pt,1.)).z);
       float distanceFog=1.-exp(-pow(eyeZ*valleyMist,2.));
       float falloff=mix(1.22,.483,height);
       float highHaze=1.-exp(-d*(.0037+cloud*.0042+humidity*.023)*falloff);
       float haze=mix(distanceFog,highHaze,edge);
       vec3 air=mist*(1.+.071*height*edge);
       color=mix(color,air,min(.998,haze));
       gl_FragColor=vec4(color,1.);
       #include <colorspace_fragment>
     }
   `,
  });
  mat.userData.dispose = true;
  mat.userData.summit = true;
  return mat;
}
// The outer ring and its atlas are permanent. Share the two index
// buffers across all 32 radial strips and keep the immutable vertex
// buffers alive across saves, duels, and changes of the active material.
function mountainStrips() {
  if (mountains.strips) return mountains.strips;
  const { height, step, n, span } = mountains;
  const sample = (x, z) => {
    const fx = (x + span) / step,
      fz = (z + span) / step;
    const ix = floor(fx),
      iz = floor(fz),
      i = ix + n * iz,
      u = fx - ix,
      v = fz - iz;
    return mix(mix(height[i], height[i + 1], u), mix(height[i + n], height[i + n + 1], u), v) / 201;
  };
  const parts = 8,
    width = (FIELD * 2) / parts,
    rows = 69,
    band = 3;
  const idx = [],
    coarse = [],
    detailed = [],
    reduced = [],
    stride = width + 1;
  for (let row = 0; row <= rows; row++) {
    if (row % band === 0) {
      detailed.push(idx.length);
      reduced.push(coarse.length);
    }
    if (row === rows) break;
    for (let k = 0; k < width; k++) {
      const i = k + row * stride;
      idx.push(i, i + 1, i + stride, i + stride, i + 1, i + stride + 1);
      if (row % band === 0 && k % 2 === 0) {
        const d = stride * band;
        // Keep every metre at the join to the playable height field.
        if (row === 0) coarse.push(i, i + 1, i + d, i + 1, i + 2, i + d);
        else coarse.push(i, i + 2, i + d);
        coarse.push(i + d, i + 2, i + d + 2);
      }
    }
  }
  const high = new T.Uint16BufferAttribute(idx, 1),
    low = new T.Uint16BufferAttribute(coarse, 1);
  const strips = [];
  for (let side = 0; side < 4; side++)
    for (let part = 0; part < parts; part++) {
      const geo = new T.BufferGeometry(),
        v = new Float32Array(3 * stride * (rows + 1)),
        limits = [];
      const sign = side < 2 ? 1 : -1;
      for (let row = 0; row <= rows; row++) {
        const beyond = 267 * (row / rows) ** 1.22,
          a = FIELD + beyond;
        const f = smooth(0, 27, beyond);
        for (let k = 0; k <= width; k++) {
          const b = ((-FIELD + part * width + k) * a) / FIELD;
          const x = sign * (side % 2 ? a : b),
            z = sign * (side % 2 ? b : -a);
          const j = 3 * (row * stride + k);
          v[j] = x;
          v[j + 1] = mix(altitude((x * FIELD) / a, (z * FIELD) / a), sample(x, z), f);
          v[j + 2] = z;
        }
        // Account for the intermediate ridges at both resolutions.
        if (row > 0 && row % band === 0) {
          const lo = (row - band) * stride * 3,
            hi = (row + 1) * stride * 3;
          const box = new T.Box3().setFromArray(v.subarray(lo, hi));
          limits.push(box.expandByScalar(0.037));
        }
      }
      geo.setAttribute('position', new T.BufferAttribute(v, 3));
      geo.setIndex(high);
      geo.computeVertexNormals();
      geo.userData.shared = true;
      strips.push({ geo, high, low, limits, detailed, reduced });
    }
  return (mountains.strips = strips);
}
function farRange(parent) {
  const material = distantSlopes();
  return mountainStrips().map(({ geo, high, low, limits, detailed, reduced }) => {
    geo.index = high;
    const q = mesh(parent, geo, material);
    q.castShadow = q.receiveShadow = false;
    // Rasterise the high mountain material after the opaque foreground
    // so concealed slopes can fail the early depth test.
    q.renderOrder = 5;
    const offsets = Uint32Array.from(detailed);
    clipTerrainStrip(q, limits, offsets);
    return { geo, high, low, material, offsets, detailed, reduced };
  });
}

function gradePeaks(w) {
  const ranges = w.ranges;
  if (!ranges) return;
  ranges[0].material.uniforms.humidity.value = w.state?.weather?.mist || 0;
  ranges[0].material.uniforms.valleyMist.value = scene.fog.density;
  if (w.roughHorizon === budget.pressure) return;
  w.roughHorizon = budget.pressure;
  for (const r of ranges) {
    r.geo.index = w.roughHorizon ? r.low : r.high;
    r.offsets.set(w.roughHorizon ? r.reduced : r.detailed);
  }
}
