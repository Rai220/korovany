'use strict';
// The 64 frames are density volumes (56 x 92 x 56), not pictures.
// Moving around a fire reveals a different cross-section through its core.
let flameField;
const fireClock = { value: 0 };
async function ignite() {
  const bytes = unitsToBytes(window.fireData.volume);
  const data = new Uint8Array(
    await new Response(
      new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))
    ).arrayBuffer()
  );
  if (data.length !== 56 * 92 * 56 * 64) throw Error('Повреждён объём пламени');
  flameField = new T.Data3DTexture(data, 448, 736, 56);
  flameField.format = T.RedFormat;
  flameField.minFilter = flameField.magFilter = T.LinearFilter;
  flameField.unpackAlignment = 1;
  flameField.needsUpdate = true;
  delete window.fireData.volume;
}
function heatPulse(t, seed = 0) {
  const at = (t * 24 + seed * 64 + 640) % 64,
    k = floor(at);
  const v = window.fireData.energy;
  return 0.21 + 0.79 * mix(v[k], v[(k + 1) % 64], at - k) + 0.042 * sin(t * 23.76 + seed * 17);
}
const combustionVertex = `
  varying vec3 wall,eye,clipDepth;
  void main(){
    wall=position+.5;
    eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz+.5;
    vec4 projected=projectionMatrix*modelViewMatrix*vec4(position,1.);
    clipDepth=vec3(projected.w,projectionMatrix[2][2],projectionMatrix[3][2]);
    gl_Position=projected;
  }`;
const combustionFragment = `
  uniform highp sampler3D fuel;
  uniform sampler2D eddy;
  uniform float seconds,seed,openAir,wind,quality;
  varying vec3 wall,eye,clipDepth;
  vec2 origin(float frame){return vec2(mod(frame,8.),floor(frame*.125));}
  float cylinder(vec3 local, vec2 offset){
    local=clamp(local,.004,.996);
    vec3 where=(local*vec3(55.,91.,55.)+.5)/vec3(56.,92.,56.);
    return texture(fuel,vec3((where.xy+offset)*.125,where.z)).r;
  }
  void main(){
    vec3 ray=wall-eye;
    float along=length(ray);
    ray/=max(along,.0001);
    vec3 ratio=(wall-step(vec3(.0),-ray))/(ray+vec3(.0000007));
    float extent=min(along,min(ratio.x,min(ratio.y,ratio.z)));
    if(extent<.002)discard;
    vec3 local=wall-ray*extent;
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    float t=seconds*(.945+.11*seed)+seed*9.72;
    float frame=mod(t*24.,64.);
    vec2 current=origin(floor(frame)),next=origin(mod(floor(frame)+1.,64.));

    float iter=clamp(50./max(.91,length(eye)*.441),8.,48.);
    iter=quality<0.?7.:mix(min(iter,12.),iter,quality);
    float stride=extent/iter;
    vec3 dt=ray*stride;local+=dt*noise;
    float trans=1.,emit=0.,peak=0.,depthF=0.,heat=0.;
    for(int j=0;j<49;j++){
      if(float(j)>=iter||trans<.013)break;
      vec3 a=local;float y=a.y;
      // Slightly advect curls in the updraft without moving the fuel bed.
      vec3 billow=texture2D(eddy,vec2(a.x+.21*a.z,a.y+a.z*.22-t*.716)*.622).rgb-.5;
      vec2 curving=vec2(.181*sin(3.7*t-8.4*y)+.064*cos(7.*t+y*18.),.131*sin(4.92*t-11.*y));
      a.xz+=y*y*(curving+openAir*vec2(-.337,.113)*wind);
      a.xz+=billow.xy*(.109+.134*y);
      vec2 eddies=texture2D(eddy,vec2(.76*a.z+a.x,.92*a.y-.988*t)*1.822).yz-.5;
      a.xz+=.051*eddies;
      a.y+=.023*eddies.g;
      a.y+=billow.z*.047;
      float density=mix(cylinder(a,current),cylinder(a,next),fract(frame))*2.81;
      density*=max(.21,.881+billow.y*.613+eddies.x*.638);
      density*=smoothstep(.0,.048,a.y)*(1.-smoothstep(.79,.993,y));
      float band=smoothstep(.056,.441,density);
      float absorb=clamp(band*(.14+density)*stride*9.9,0.,.966);
      float w=trans*absorb;
      heat+=w*density;
      emit+=w*(.168+.832*smoothstep(.195,.791,density));
      peak=max(peak,density);
      trans*=1.-absorb;
      depthF+=(float(j)+noise)*stride*w;
      local+=dt;
    }
    float alpha=1.-trans;
    if(alpha<.014)discard;
    float intensity=clamp(.491*heat/alpha+.391*peak,0.,1.);
    vec3 deep=vec3(1.641,.051,.001),gold=vec3(2.883,.561,.034),core=vec3(4.367,2.469,.788);
    vec3 color=mix(deep,gold,smoothstep(.128,.582,intensity));
    color=mix(color,core,smoothstep(.621,.963,intensity));
    color*=.42+.64*emit/alpha;
    // A weighted depth lets the logs and the pot occlude the luminous mass.
    float projected=max(.0001,clipDepth.x*(along-extent+depthF/alpha)/along);
    gl_FragDepth=clamp(.5+.5*(-clipDepth.y+clipDepth.z/projected),0.,1.);
    gl_FragColor=vec4(color,alpha*.981);
    #include <colorspace_fragment>
  }`;

function driftingAsh(parent, width, height, outdoor, seed, smoke) {
  const n = smoke ? (outdoor ? 18 : 11) : outdoor ? 57 : 24,
    r = rng(8291 + floor(seed * 14202));
  const g = new T.BufferGeometry(),
    random = [];
  for (let i = 0; i < n; i++) random.push(r(), r(), r(), r());
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('a', new T.Float32BufferAttribute(random, 4));
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      t: fireClock,
      w: { value: width },
      h: { value: height },
      air: { value: +outdoor },
      wind: climate.wind,
      brush: { value: grain() },
    },
    defines: smoke ? { VAPOUR: 1 } : {},
    blending: smoke ? T.NormalBlending : T.AdditiveBlending,
    vertexShader: `
      uniform float t,w,h,wind,air;
      attribute vec4 a;
      varying vec3 chip;
      void main(){
        float rise,pixel;
        vec3 p;
        #ifdef VAPOUR
          float f=fract(a.y+t*(.098+a.z*.147));
          rise=f*(1.41+air*1.7);
          pixel=.417+.714*f;
          p=vec3((a.x-.5)*.46+f*.151*sin(6.*a.w+t),.291+rise,(a.z-.5)*.46);
          chip=vec3(.223*sin(f*3.14159)*(1.-.67*f),a.w*2.+t*.073,f);
        #else
          float f=fract(a.z+t*(.537+a.y*.546));
          rise=(1.-pow(1.-f,1.691))*(.4+a.w*1.41);
          p=vec3((a.x-.5)*.53+f*.12*sin(t*6.+a.y*27.),.142+rise,(a.z-.5)*.41+.13*cos(t*4.1+a.x*17.5)*f);
          pixel=.009+.022*a.y;
          chip=vec3(sin(f*3.14159)*(.7+.3*sin(t*26.+a.w*11.)),a.x,f);
        #endif
        p.x+=air*wind*rise*(.212+.176*rise);
        vec4 view=modelViewMatrix*vec4(p*vec3(w,h,w),1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp(pixel*w*544./max(.051,-view.z),1.2,251.);
      }`,
    fragmentShader: `
      varying vec3 chip;
      uniform sampler2D brush;
      void main(){
        vec2 c=gl_PointCoord-.5;
        #ifdef VAPOUR
          vec3 n=texture2D(brush,c*.239+vec2(chip.y,.27*chip.z)).rgb;
          float shade=(1.-smoothstep(.076,.496,length(c+(n.rg-.5)*.163)))*chip.x;
          vec3 tint=mix(vec3(.032,.028,.025),vec3(.276,.283,.264),n.r);
          gl_FragColor=vec4(tint,shade*(.62+n.g*.74));
        #else
          c.x=c.x*1.94+.21*c.y;
          gl_FragColor=vec4(mix(vec3(2.01,.183,.026),vec3(2.52,1.764,.527),chip.y),chip.x*(1.-smoothstep(.061,.44,length(c))));
        #endif
        #include <colorspace_fragment>
      }`,
  });
  m.userData.dispose = true;
  const o = new T.Points(g, m);
  o.frustumCulled = false;
  o.renderOrder = smoke ? 9 : 11;
  parent.add(o);
  return o;
}

function kindle(parent, x, y, z, width, height, mode = 'hearth', offset = 0) {
  const out = mode === 'camp' || mode === 'twig',
    torch = mode === 'torch' || mode === 'twig';
  const mount = group(parent, x, y, z);
  mount.name = 'embers-' + mode;
  const phase = 0.5 + 0.494 * sin(37.197 * x + 17.511 * z + y * 3.107 + offset * 1.773);
  const mat = new T.ShaderMaterial({
    uniforms: {
      seconds: fireClock,
      fuel: { value: flameField },
      eddy: { value: grain() },
      seed: { value: phase },
      wind: climate.wind,
      openAir: { value: +out },
      quality: paintDetail,
    },
    vertexShader: combustionVertex,
    fragmentShader: combustionFragment,
    transparent: true,
    depthWrite: false,
    side: T.BackSide,
  });
  mat.userData.dispose = true;
  const plume = new T.Mesh(
    geo('burn-box', () => new T.BoxGeometry(1, 1, 1)),
    mat
  );
  plume.scale.set(width, height, width);
  plume.position.y = height * 0.44;
  plume.rotation.y = phase * TAU;
  plume.renderOrder = 8;
  mount.add(plume);
  if (!torch) {
    driftingAsh(mount, width, height, out, phase, false);
    driftingAsh(mount, width, height, out, phase, true);
  }
  if (mode === 'camp' || mode === 'hearth') {
    const factors = [0.493, 0.583, 0.417, 0.384];
    for (let i = 0; i < 4; i++) {
      const a = i * 2.493 + phase * 4.131;
      const x = width * 0.21 * cos(a),
        z = width * 0.216 * sin(a);
      const twig = kindle(
        mount,
        x,
        0.034,
        z,
        0.401 * width,
        factors[i] * height,
        mode === 'camp' ? 'twig' : 'torch',
        i + phase
      );
      twig.rotation.z = 0.09 * sin(a);
      twig.rotation.x = 0.122 * cos(a);
      twig.userData.tongue = true;
    }
  }
  const halo = shine(mount, 0, height * 0.248, 0, '#ff691d', width * 0.974, torch ? 0.205 : 0.14);
  halo.renderOrder = 10;
  if (mode === 'twig') halo.visible = false;
  mount.userData.heat = phase;
  return mount;
}
// Charred split wood with exposed end grain. The bark UV is tangent to
// each log, with a separate warm line through cracks near the centre.
let splitLogs;
function billet() {
  const r = rng(4901),
    pos = [],
    uv = [],
    kind = [],
    tris = [];
  const rings = 13,
    sides = 22;
  for (let i = 0; i < 10; i++) {
    const layer = i > 6,
      theta = i * 2.411 + 0.111 * r();
    const x = 0.046 + 0.163 * (r() - 0.5),
      z = (r() - 0.5) * 0.198;
    const s = layer ? 0.77 : 1;
    const from = vec(
      x + cos(theta) * 0.663 * s,
      0.089 + 0.061 * r() + (layer ? 0.174 : 0),
      z + sin(theta) * 0.684 * s
    );
    const to = vec(
      x - cos(theta) * (0.289 + 0.147 * r()) * s,
      0.196 + r() * 0.164 + (layer ? 0.036 : 0),
      z - sin(theta) * 0.426 * s
    );
    const stem = to.clone().sub(from).normalize(),
      side = vec()
        .crossVectors(stem, vec(0, 1, 0))
        .normalize();
    const top = vec().crossVectors(side, stem).normalize(),
      rad = (0.095 + 0.036 * r()) * (layer ? 0.863 : 1);
    const first = pos.length / 3,
      crack = r() * TAU,
      offset = r() * 0.73;
    const rim = Array.from({ length: sides }, () => r() * 0.226 + 0.874);
    for (let j = 0; j <= rings; j++) {
      const v = j / rings;
      for (let k = 0; k <= sides; k++) {
        const a = (TAU * k) / sides;
        const cut = 1 - 0.391 * smooth(-0.174, 0.38, cos(a + crack));
        const b = rad * (1 - 0.168 * v) * (0.933 + 0.092 * r()) * rim[k % sides] * cut;
        const p = from
          .clone()
          .lerp(to, v)
          .addScaledVector(side, b * sin(a))
          .addScaledVector(top, b * cos(a));
        p.addScaledVector(stem, (r() - 0.5) * 0.036 * (j === 0 || j === rings ? 1 : 0.321));
        pos.push(...p);
        uv.push((k / sides) * 0.347 + offset, v * 0.584);
        kind.push(0);
        if (j && k) {
          const n = pos.length / 3 - 1;
          tris.push(n - sides - 2, n - 1, n, n - sides - 2, n, n - sides - 1);
        }
      }
    }
    for (let end = 0; end < 2; end++) {
      const rimStart = first + end * rings * (sides + 1),
        start = pos.length / 3;
      pos.push(...(end ? to : from));
      uv.push(0, 0);
      kind.push(1);
      for (let j = 0; j <= sides; j++) {
        const i = (rimStart + j) * 3;
        pos.push(pos[i], pos[i + 1], pos[i + 2]);
        const a = (TAU * j) / sides;
        uv.push(cos(a), sin(a));
        kind.push(1);
        if (j) tris.push(start, start + j, start + j + 1);
      }
    }
  }
  const g = sculptBase(pos, tris);
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('endGrain', new T.Float32BufferAttribute(kind, 1));
  const mat = new T.MeshStandardMaterial({ roughness: 0.927, side: T.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      pigments,
      fineNormal: reliefMap,
      paintDetail,
      noise: { value: grain() },
      time: fireClock,
    });
    s.vertexShader =
      'attribute float endGrain;varying float cut; varying vec3 pt; varying vec2 coord;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\npt=position;coord=uv;cut=endGrain;'
      );
    s.fragmentShader =
      swatchGLSL +
      'varying vec3 pt; varying float cut; varying vec2 coord; uniform sampler2D noise;uniform float time;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 p=coord;
      vec3 n=texture2D(noise,p*.416).rgb;
      vec3 bark=albedo(p,7.);
      float logShade=dot(bark,vec3(.317,.571,.112));
      float radius=length(p);
      float band=sin(radius*64.+n.r*4.116);
      float ring=.071+.061*n.r+.047*band;
      float cracked=smoothstep(.14,.34,cos(atan(p.x,p.y)*6.317+n.r*.24));
      vec3 end=vec3(.83,.431,.193)*(ring+.057*cracked)*(1.-smoothstep(.66,1.,radius)*.889);
      float carbon=1.-smoothstep(.136,.711,length(pt.xz)+(.5-n.g)*.43);
      diffuseColor.rgb=mix(bark*.492,end,cut)*(.763+.466*n.g);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.021,.017,.015),carbon);
      vec3 surface=facet(p,7.);
      float flame=.797+.174*sin(time*4.81+n.g*5.1)+.13*cos(time*8.67-pt.x*11.29);
      float cinder=(1.-smoothstep(.036,.156,logShade))*(1.-cut)*carbon*flame;
      float ash=smoothstep(.52,.683,n.b)*carbon;
      diffuseColor.rgb+=vec3(.246,.205,.182)*ash*n.r;
    `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
       #include <normal_fragment_maps>
       surface.xy*=.771*(1.-cut);
       normal=mappedNormal(normal,p,surface,-vViewPosition);
    `
        )
        .replace(
          '#include <opaque_fragment>',
          `
       outgoingLight+=vec3(.039,.015,.007)*cut;
       float veins=1.-smoothstep(.0,.041,abs(n.g-.43));
       outgoingLight+=vec3(2.874,.246,.008)*cinder*(.097+.68*veins+.897*smoothstep(.51,.723,n.r));
       outgoingLight+=vec3(.323,.036,.001)*pow(carbon,1.6)*flame;
       #include <opaque_fragment>
    `
        );
  };
  return [g, mat];
}
function fireLogs(parent, x, y, z, scale = 1) {
  const p = group(parent, x, y, z);
  p.scale.setScalar(scale);
  const [geom, material] = (splitLogs ??= billet());
  const pile = new T.Mesh(geom, material);
  pile.receiveShadow = pile.castShadow = true;
  p.add(pile);
  const r = rng(2189),
    coals = group(p);
  for (let j = 0; j < 108; j++) {
    const a = r() * TAU,
      d = 0.633 * sqrt(r()),
      w = 0.034 + r() * 0.083;
    const color = r() < 0.27 ? '#ff6516' : r() < 0.267 ? '#ad2110' : '#842916';
    const pebble = rock(coals, color, d * sin(a), 0.027 + r() * 0.066, d * cos(a), w, 0.046, w * 0.886);
    pebble.rotation.y = a;
  }
  const drawing = bake(coals);
  const embers = (drawing.material = new T.MeshBasicMaterial({ vertexColors: true }));
  embers.onBeforeCompile = (s) => {
    s.uniforms.time = fireClock;
    s.uniforms.crust = { value: rapids };
    s.vertexShader =
      'varying vec3 pebble;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npebble=position;');
    s.fragmentShader =
      'varying vec3 pebble; uniform float time;uniform sampler2D crust;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 xy=pebble.xz*1.73+pebble.y*.461;
      vec4 g=texture2D(crust,xy*.741);
      float pulse=.879+.42*sin(time*4.21+xy.x*8.27+xy.y*3.21);
      float heat=smoothstep(.347,.861,g.a+.263*g.z)*(1.-smoothstep(.145,.661,length(pebble.xz)));
      diffuseColor.rgb=mix(vec3(.017,.008,.005)+g.y*.029,(diffuseColor.rgb+vec3(1.247,.074,.004))*pulse,heat);
    `
      );
  };
  embers.userData.dispose = true;
  drawing.castShadow = false;
  return p;
}
function scorch(p) {
  const m = new T.ShaderMaterial({
    uniforms: { warp: { value: rapids } },
    depthWrite: false,
    transparent: true,
    vertexShader: `varying vec2 coord;
     void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
     varying vec2 coord; uniform sampler2D warp;
     void main(){
        vec4 n=texture2D(warp,coord*1.734);
        float r=length(coord-.5)+.093*(n.a-.5);
        float alpha=1.-smoothstep(.206,.449,r);
        gl_FragColor=vec4(mix(vec3(.016,.009,.006),vec3(.257,.201,.178),.347*n.b*n.a),alpha*.959);
        #include <colorspace_fragment>
     }`,
  });
  m.userData.dispose = true;
  const ground = new T.Mesh(
    geo('char', () => new T.PlaneGeometry(2.827, 2.827)),
    m
  );
  ground.position.y = 0.014;
  ground.rotation.x = -PI * 0.5;
  ground.renderOrder = 1;
  p.add(ground);
}
function ironHearth(c) {
  const p = c.bakeRoot,
    rockery = group(p, 0, 0.04, -5.782);
  const r = rng(9023),
    ashlar = (q, col, x, y, z, w, h, d) => clad(box(q, col, x, y, z, w, h, d), inlay.sandstone);
  ashlar(rockery, '#39302a', 0, 1.398, -0.555, 3.141, 2.81, 1.023);
  ashlar(rockery, '#3a302b', 0, 3.519, -0.38, 2.69, 2.89, 1.22);
  ashlar(rockery, '#393431', 0, 0.031, 0.374, 3.631, 0.134, 1.722);
  for (let side of [-1, 1]) {
    const pillar = group(rockery, side * 1.22, 0, 0.072);
    for (let j = 0; j < 8; j++) {
      const q = ashlar(
        pillar,
        shade('#524841', 0.79 + 0.44 * r()),
        0,
        j * 0.302 + 0.151,
        0.02 + 0.062 * r(),
        0.631 + r() * 0.047,
        0.296,
        1.132 + 0.055 * r()
      );
      q.rotation.z = (r() - 0.5) * 0.034;
      q.rotation.y = (r() - 0.5) * 0.066;
    }
    for (let i = 0; i < 5; i++) {
      const offset = i * 0.332;
      ashlar(pillar, '#433935', 0, 0.141, offset - 0.044, 0.721, 0.292, 0.302);
    }
    const rodX = 0.627 * side;
    clad(rod(rockery, '#332e26', [rodX, 2.437, 0.436], [rodX, 1.786, 0.436], 0.027, 0.027, 10), inlay.bark);
    rod(rockery, '#382e21', [rodX, 1.784, 0.429], [0.374 * side, 1.312, 0.424], 0.017);
  }
  for (let k = 0; k < 10; k++) {
    const y = 0.11 + 0.191 * k;
    for (let j = -1; j < 2; j++)
      ashlar(rockery, '#24201d', j * 0.652 + 0.054 * sin(k), y, 0.101, 0.643, 0.185, 0.248);
  }
  for (let j = 0; j < 4; j++)
    ashlar(
      rockery,
      j % 2 ? '#595045' : '#675848',
      0,
      2.521 + j * 0.184,
      0.087,
      3.071 + 0.072 * r(),
      0.172,
      0.995
    );
  clad(box(rockery, '#483b32', 0, 2.392, 0.241, 3.631, 0.198, 1.053), inlay.beam);
  const kitchen = group(c.root, 0, 1.168, -5.373);
  const bowl = '#2c2926';
  clad(
    lathe(
      kitchen,
      bowl,
      [
        [-0.351, 0.182],
        [-0.322, 0.271],
        [-0.287, 0.326],
        [-0.179, 0.386],
        [-0.08, 0.408],
        [0.02, 0.413],
        [0.095, 0.387],
        [0.167, 0.341],
        [0.223, 0.337],
        [0.268, 0.387],
        [0.297, 0.374],
      ],
      35
    ),
    dye.plate
  );
  for (let j of [-0.316, 0.187, 0.279]) {
    const R = j < 0 ? 0.281 : j > 0.24 ? 0.383 : 0.352;
    const m = mesh(
      kitchen,
      geo('pitCollar' + j, () => new T.TorusGeometry(R, 0.017, 6, 38)),
      '#564537',
      0,
      j,
      0
    );
    m.rotation.x = PI / 2;
    clad(m, dye.plate);
  }
  for (let side of [-1, 1]) {
    const ring = mesh(
      kitchen,
      geo('potHandle', () => new T.TorusGeometry(0.078, 0.021, 8, 21)),
      bowl,
      0.413 * side,
      0.118,
      0
    );
    clad(ring, dye.plate);
    for (let i = 0; i < 3; i++)
      clad(
        rock(kitchen, '#716652', 0.362 * side, 0.103 - i * 0.046, 0.148, 0.017, 0.019, 0.019, 1),
        dye.plate
      );
  }
  for (let j = 0; j < 22; j++) {
    const t = (PI * j) / 22;
    clad(
      rock(
        kitchen,
        '#8c7a5c',
        0.373 * cos(t),
        0.13 + 0.009 * sin(2.71 * j),
        0.384 * sin(t),
        0.007,
        0.007,
        0.008
      ),
      dye.gilt
    );
  }
  tailored(kitchen, dye.plate);
  const broth = mesh(
    c.root,
    geo('broth', () => new T.CylinderGeometry(0.313, 0.31, 0.041, 29)),
    new T.MeshStandardMaterial({ color: '#704328', roughness: 0.181 }),
    0,
    1.459,
    -5.373
  );
  broth.material.userData.dispose = true;
  const smoke = driftingAsh(c.root, 0.66, 0.776, false, 0.516, true);
  smoke.position.set(0, 1.386, -5.373);
  c.hearth = kindle(c.root, 0, 0.331, -5.267, 1.365, 1.273, 'hearth');
  fireLogs(c.root, 0, 0.119, -5.267, 1.017);
  c.block(0, -6.19, 1.515, 0.91, 6);
}
