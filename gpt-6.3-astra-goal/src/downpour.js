'use strict';
// Streaks fall in metre space, with view-dependent thickness. World locking
// avoids the common sliding rain-wall artifact during a turn. A second
// instanced surface emits short impact rings on water and saturated ground.
function shower(parent, packed = softwareGraphics) {
  const r = rng(8416);
  const g = packed ? new T.BufferGeometry() : new T.InstancedBufferGeometry();
  const count = 7214,
    samples = Float32Array.from({ length: count * 4 }, r);
  const quad = [-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0];
  const pairs = [0, 1, 2, 2, 1, 3];
  if (packed) {
    // Some CPU rasterizers pay one draw's dispatch cost for *each*
    // instance. A packed index buffer lets them process thousands of
    // streaks together, with the exact same seed and vertex program.
    const points = new Float32Array(12 * count),
      index = new Uint16Array(6 * count);
    const drops = new Float32Array(16 * count);
    for (let i = 0; i < count; i++) {
      points.set(quad, 12 * i);
      const a = 4 * i;
      for (let j = 0; j < 6; j++) index[6 * i + j] = a + pairs[j];
      const d = samples.subarray(a, a + 4);
      for (let j = 0; j < 4; j++) drops.set(d, 16 * i + 4 * j);
    }
    g.setAttribute('position', new T.BufferAttribute(points, 3));
    g.setAttribute('drop', new T.BufferAttribute(drops, 4));
    g.setIndex(new T.BufferAttribute(index, 1));
  } else {
    g.setAttribute('position', new T.Float32BufferAttribute(quad, 3));
    g.setAttribute('drop', new T.InstancedBufferAttribute(samples, 4));
    g.setIndex(pairs);
    g.instanceCount = count;
  }
  const mat = new T.ShaderMaterial({
    uniforms: {
      clock: climate.time,
      day: climate.light,
      wind: climate.wind,
      rain: climate.rain,
      lightning: climate.flash,
    },
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `
     attribute vec4 drop;
     uniform float clock,wind,rain;
     varying float alpha;
     varying vec2 fibre;
     void main(){
       float scale=mix(15.,31.,step(.23,drop.w));
       float speed=12.3+drop.x*6.9;
       vec3 velocity=vec3(wind*(2.616+drop.x*.632),-speed,-1.061);
       vec3 world=drop.xyz*vec3(scale,21.,scale)+clock*velocity;
       vec3 volume=vec3(scale,21.,scale);
       vec3 local=mod(world-cameraPosition+.5*volume,volume)-volume*.5;
       vec4 view=viewMatrix*vec4(cameraPosition+local,1.);
       float d=max(.1,-view.z);
       vec3 fall=mat3(viewMatrix)*velocity;
       float shutter=.0076+.0094*drop.w;
       vec2 off=normalize(vec2(-fall.y,fall.x))*(.0018+.00083*d)*position.x;
       view.xy+=off;view.xyz+=position.y*shutter*fall;
       fibre=position.xy;
       alpha=smoothstep(.73,3.7,d)*(1.-smoothstep(.23,.56,length(local)/scale))*(.15+.318*drop.y)*rain;
       gl_Position=projectionMatrix*view;
     }
   `,
    fragmentShader: `
     varying float alpha;
     varying vec2 fibre;
     uniform float day,lightning;
     void main(){
       float k=sin(3.14159*fibre.y)*(1.-smoothstep(.17,1.,abs(fibre.x)));
       gl_FragColor=vec4(mix(vec3(.197,.361,.538),vec3(.623,.726,.817),day)+lightning*.562,k*alpha);
       #include <colorspace_fragment>
     }`,
  });
  mat.userData.dispose = true;
  mat.forceSinglePass = true;
  const rain = new T.Mesh(g, mat);
  rain.name = 'rainfall';
  rain.frustumCulled = false;
  rain.renderOrder = 14;
  parent.add(rain);
  const ripples = new T.InstancedBufferGeometry();
  ripples.setAttribute('position', new T.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  ripples.setIndex([0, 2, 1, 0, 3, 2]);
  const cap = 651,
    pts = new T.InstancedBufferAttribute(new Float32Array(4 * cap), 4).setUsage(T.DynamicDrawUsage);
  ripples.setAttribute('spot', pts);
  const splatter = new T.ShaderMaterial({
    uniforms: { t: climate.time, day: climate.light, wet: climate.wet, rain: climate.rain },
    transparent: true,
    depthWrite: false,
    vertexShader: `
     uniform float t,wet,rain;
     attribute vec4 spot;
     varying vec2 centre;
     varying float intensity,phase;
     void main(){
       centre=position.xz;
       float seed=fract(spot.w);
       phase=fract(t*(1.531+seed*1.61)+seed*21.);
       float pool=step(1.,spot.w);
       vec3 p=spot.xyz+position*mix(.116,.273,pool)*(.541+.528*seed);
       gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
       intensity=(.266+.421*pool)*rain*smoothstep(.214,.67,wet+.63*pool)*(1.-phase);
     }
    `,
    fragmentShader: `
     uniform float day;
     varying vec2 centre;
     varying float phase,intensity;
     void main(){
       float d=length(centre);
       float wave=1.-smoothstep(.007,.127,abs(d-phase*.973));
       float splash=1.-smoothstep(.028,.196,d);
       float a=(.518*wave+1.024*splash*(1.-smoothstep(.0,.41,phase)))*intensity;
       gl_FragColor=vec4(mix(vec3(.083,.258,.384),vec3(.58,.717,.833),day),a);
       #include <colorspace_fragment>
     }`,
  });
  splatter.userData.dispose = true;
  const hits = new T.Mesh(ripples, splatter);
  hits.frustumCulled = false;
  hits.renderOrder = 4;
  parent.add(hits);
  let last = { x: 1e5, z: 1e5 };
  return (t, w) => {
    rain.visible = w.rain > 0.047;
    hits.visible = rain.visible && !budget.pressure;
    const power = w.rain * (lowDetail ? 0.183 : budget.pressure ? 0.63 : 1);
    const nDrops = floor(count * power);
    if (g.isInstancedBufferGeometry) g.instanceCount = nDrops;
    else g.setDrawRange(0, nDrops * 6);
    const here = climate.player.value;
    if (!hits.visible || dist(last, here) < 3.84) return;
    last = { x: here.x, z: here.z };
    let n = 0;
    for (let i = 0; i < cap * 2 && n < cap; i++) {
      const a = samples[4 * i] * TAU,
        len = 1.317 + 10.33 * sqrt(samples[4 * i + 1]);
      const x = here.x + len * sin(a),
        z = here.z + len * cos(a);
      const water = waterInfo(x, z);
      const wet = water.d < -0.317 && !bridge(x, z) && !passBridge(x, z);
      if (!wet && (road(x, z) > 3.65 || abs(surface(x + 0.31, z) - surface(x, z)) > 0.114)) continue;
      const height = wet ? water.level + 0.036 : surface(x, z) + 0.028;
      pts.setXYZW(n++, x, height, z, samples[4 * i + 2] + Number(wet));
    }
    ripples.instanceCount = n;
    pts.needsUpdate = true;
  };
}
