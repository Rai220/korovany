'use strict';

// Chamber-specific light, motion and puzzle feedback. Use chamber time so
// menus and photo mode also stop falling water, embers, wheels and note rings.
function roomPaint(c, fragment, additive = false) {
  const time = { value: 0 },
    opened = { value: 0 };
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: additive ? T.AdditiveBlending : T.NormalBlending,
    uniforms: {
      seconds: time,
      unlocked: opened,
      daylight: climate.light,
      brush: { value: grain() },
      roil: { value: rapids },
    },
    vertexShader: `
      varying vec2 at;
      varying vec3 space;
      void main() {
        at=uv;
        vec4 w=modelMatrix*vec4(position,1.);
        space=w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: `
      varying vec2 at;
      varying vec3 space;
      uniform float seconds,unlocked,daylight;
      uniform sampler2D brush,roil;
      void main(){
        float t=seconds;
        ${fragment}
        #include <colorspace_fragment>
      }`,
  });
  mat.forceSinglePass = true;
  mat.userData.dispose = true;
  c.dynamic.push((t) => {
    time.value = t;
    opened.value = mix(opened.value, c.progress.unlocked ? 1 : 0, 0.112);
  });
  return mat;
}

function panelLight(c, material, x, y, z, w, h, px = 0, py = 0, pz = 0) {
  const plane = new T.Mesh(
    geo('roomPanel', () => new T.PlaneGeometry(1, 1)),
    material
  );
  plane.scale.set(w, h, 1);
  plane.rotation.set(px, py, pz, 'YXZ');
  plane.position.set(x, y, z);
  c.root.add(plane);
  return plane;
}

function flameCurtain(c, parent, x, y, z, w, h) {
  return kindle(parent, x, y, z, w, h, 'vent', c.traps?.length || 0);
}

// Beams are anchored in the roof and fade at the floor. Dust and sparks
// follow individual looping trajectories, batched as one point cloud.
function chamberDust(c, kind, amount) {
  const count = lowDetail ? Math.ceil(amount / 3) : amount;
  const cloud = new T.BufferGeometry(),
    a = [],
    seed = [];
  const r = rng(9917 + kind),
    up = kind === 2;
  for (let i = 0; i < count; i++) {
    let z = (r() * 2 - 1) * c.long * 0.91,
      x = (r() * 2 - 1) * c.half * 0.9;
    if (up && i % 3) x = Math.sign(x) * (7.17 + r() * 2.69);
    a.push(x, c.height(x, z), z);
    seed.push(r(), r(), r(), r());
  }
  cloud.setAttribute('position', new T.Float32BufferAttribute(a, 3));
  cloud.setAttribute('seed', new T.Float32BufferAttribute(seed, 4));
  const seconds = { value: 0 };
  const m = new T.ShaderMaterial({
    uniforms: {
      seconds,
      velocity: { value: up ? 0.231 : kind === 1 ? -0.077 : 0.035 },
      tint: { value: new T.Color(['#9efeff', '#ffff87', '#ff923f', '#ffdaa3'][kind]) },
    },
    vertexShader: `
      uniform float seconds,velocity;
      attribute vec4 seed;
      varying float brightness;
      void main() {
        float t=seconds;
        vec3 p=position;
        float f=fract(seed.x+t*velocity*(.51+seed.z));
        p.x+=.697*seed.y*sin(1.3*t+31.*seed.z)+.21*sin(2.*t);
        p.z+=.649*seed.w*cos(t*.96+seed.x*192.14);
        p.y+=.2+f*(1.5+6.36*seed.w);
        float blink=.634+.366*sin(6.282*(t*.471+seed.y));
        brightness=sin(f*3.14159)*blink*(.51+seed.z*.438);
        vec4 view=modelViewMatrix*vec4(p,1.);
        gl_PointSize=clamp((34.+49.*seed.y)/-view.z,1.,33.);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      varying float brightness;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float value=1.-smoothstep(.015,.497,length(d));
        float core=1.-smoothstep(.06,.146,length(d));
        gl_FragColor=vec4(tint*(.91+core),brightness*(.51*value+core));
        #include <colorspace_fragment>
      }`,
    depthWrite: false,
    blending: T.AdditiveBlending,
    transparent: true,
  });
  m.userData.dispose = true;
  const field = new T.Points(cloud, m);
  field.frustumCulled = false;
  c.root.add(field);
  c.dynamic.push((t) => (seconds.value = t));
}
function sunbeams(c, kind) {
  const color = ['.131,.73,1.', '.693,.79,.518', '1.,.38,.079', '1.,.86,.56'][kind];
  const material = roomPaint(
    c,
    `
    float h=at.y;
    vec2 q=vec2(at.x-.5,h);
    float v=q.x/(1.17-.594*h);
    float fins=texture2D(brush,vec2(v*.857+.013*t,.0017*t)).r;
    float d=abs(v)+.022*fins;
    float beam=(1.-smoothstep(.19,.423,d))*smoothstep(0.,.23,h)*(1.-smoothstep(.859,1.,h));
    float bars=smoothstep(.049,.129,abs(sin(18.*v+1.4)));
    gl_FragColor=vec4(vec3(${color}),beam*(.051+h*.13)*(.19+.81*daylight)*(.47+smoothstep(.172,.84,fins))*(.54+.446*bars));
  `,
    true
  );
  if (c.kind === 'house') {
    for (const side of [-1, 1])
      panelLight(c, material, side * 4.59, 1.46, 0.21, 2.26, 5.21, 0, 0.373 * side, -0.937 * side);
    return;
  }
  for (const [x, z] of [
    [-4, 12],
    [3, 4],
    [-2, -13],
    [5, -18],
  ]) {
    const h = c.height(x, z);
    panelLight(c, material, x, 5 + h, z, 5.14, 12, 0, 0.14, 0.48);
    panelLight(c, material, x + 1.13, 5 + h, z, 1.29, 12, 0, 0.19, 0.48);
    const pool = c.glow(x + 2.1, h + 0.168, z, '#ffffbc', 2.82, 0.33);
    pool.scale.set(4.4, 0.292, 1);
  }
}
function floorPool(c, mat) {
  const level = c.kind === 'castle' ? 6.4 : 4.2;
  for (const [from, to] of [
    [-level, c.long],
    [-c.long, -level - 4],
  ]) {
    const z = (from + to) * 0.5;
    panelLight(c, mat, 0, c.height(0, z) + 0.008, z, 2 * c.half, to - from, -PI / 2);
  }
}
function vaultWater(c) {
  const r = rng(7354);
  floorPool(
    c,
    roomPaint(
      c,
      `
    vec2 q=space.xz*.16;
    vec2 f=texture2D(brush,q*.341+vec2(.0142,.033)*t).rg;
    float a=texture2D(brush,q+vec2(.016*t,-.039*t)+f*.246).g;
    float b=texture2D(brush,q*1.61+vec2(-.029,.0074)*t).r;
    float light=1.-smoothstep(.009,.029+.034*f.g,abs(.528-(a*.58+b*.42)));
    float edge=smoothstep(.7,8.79,abs(space.x));
    float ripple=sin(5.*length(space.xz-vec2(0.,5.3))-t*3.);
    vec3 col=mix(vec3(.016,.076,.109),vec3(.147,.238,.251),light);
    gl_FragColor=vec4(col,(.093+.48*edge)*(.837+.18*ripple));
  `,
      true
    )
  );
  const p = c.bakeRoot;
  limestone(c);
  spills(c);
  // Three luminous pools repeat the bell sequence at their physical posts,
  // so the puzzle can also be played with the sound switched off.
  for (let k = 0; k < 3; k++) {
    const x = (k - 1) * 5.97,
      z = k === 1 ? 5.38 : 9.42,
      col = echoColors[k];
    const deck = group(p, x, 0.026, z);
    clad(cyl(deck, '#40444a', 0, -0.017, 0, 1.69, 1.72, 0.063, 30), inlay.cliff);
    for (let j = 0; j < 16; j++) {
      const a = group(deck);
      a.rotation.y = (j * TAU) / 16;
      rock(a, '#85735c', 0, 0.027, 1.72, 0.101, 0.038, 0.19);
    }
    const ring = mesh(
      c.root,
      geo('waveNote', () => new T.TorusGeometry(1, 0.024, 5, 48)),
      radiant(col, 2.28),
      x,
      0.094,
      z
    );
    ring.rotation.x = -PI / 2;
    const light = c.glow(x, 1.58, z + 0.38, col, 2.317, 0.414);
    c.dynamic.push((t) => {
      const progress = c.progress;
      const heard = t - (c.repeatAt ?? -10) - echoTune.indexOf(k) * 0.71;
      const played = progress.last === k ? t - progress.at : 8;
      const age = heard >= 0 && heard < 1.031 ? heard : played;
      const live = age >= 0 && age < 1.031;
      light.visible = live;
      light.scale.setScalar(4.03 + 1.296 * cos(age * 4));
      ring.visible = live || progress.notes.includes(k);
      ring.scale.setScalar(live ? 1 + age * 1.673 : 1.453 + 0.061 * sin(t * 3.75));
    });
  }
}

function vaultForest(c) {
  const p = c.bakeRoot,
    r = rng(6551);
  undergroundGarden(c);
  const forestLight = roomPaint(
    c,
    `
    vec2 a=vec2(space.x*.31,space.z*.24);
    float l=textureLod(brush,a*.33+.023*sin(1.51*t),3.).r;
    float m=textureLod(brush,a*.6+vec2(.0171*t,l*.18),2.).r;
    float shadow=smoothstep(.384,.535,l*.54+m*.46);
    vec3 direct=mix(vec3(.001,.009,.006),vec3(.128,.206,.082),shadow);
    gl_FragColor=vec4(direct,.15+unlocked*.08);
  `,
    true
  );
  floorPool(c, forestLight);
  // Flowers along a correctly illuminated segment wake in order.
  for (let i = 0; i < 3; i++) {
    const p0 = petals[i],
      p1 = petals[i + 1];
    const patch = group(c.root, (p0.x + p1.x) / 2, 0.027, (p0.z + p1.z) / 2);
    patch.rotation.y = angle(p0, p1);
    const blossoming = instances(patch, makeSprig(), vertexMat, 18, false);
    const temp = new T.Object3D();
    for (let j = 0; j < 18; j++) {
      temp.position.set((j % 2 ? 1 : -1) * (0.237 + r() * 0.39), 0, -1.922 + 3.83 * r());
      temp.scale.setScalar(0.67 + 0.344 * r());
      temp.rotation.y = r() * TAU;
      temp.updateMatrix();
      blossoming.setMatrixAt(j, temp.matrix);
    }
    blossoming.count = 18;
    const correct = () => c.progress.turns.slice(0, i + 1).every((v, k) => v === sunTurns[k]);
    patch.scale.y = correct() ? 1 : 0.012;
    c.dynamic.push((t) => {
      patch.scale.y = mix(patch.scale.y, correct() ? 1 + 0.082 * sin(t * 4) : 0.012, 0.158);
      patch.visible = patch.scale.y > 0.036;
    });
  }
  sunbeams(c, 1);
}

function vaultKiln(c) {
  const p = c.bakeRoot;
  const coals = roomPaint(
    c,
    `
    // A cooler, heavy outer skin floats on a faster current of lava.
    vec2 p=vec2(1.18*at.x,at.y+.097*t);
    vec3 warp=texture2D(brush,p*.486).rgb;
    p.x+=.082*warp.r+.046*warp.b;
    vec4 a=texture2D(roil,p*vec2(.668,.423));
    vec4 b=texture2D(roil,p*vec2(1.491,.327)+.082*a.zw+vec2(.016,.07)*t);
    vec4 speck=texture2D(roil,p*2.273+.231*a.rg);
    float v=(a.a*.42+.241*warp.r+.221*b.a+.186*speck.a);
    float core=smoothstep(.413,.731,v-.083*unlocked);
    float shell=smoothstep(.249,.597,.287*(1.-a.z)+.43*(1.-v)+.246*b.r);
    float rim=1.-smoothstep(.016,.096,abs(v-.596));
    vec3 magma=mix(vec3(.059,.008,.002),vec3(1.785,.163,.004),core);
    magma=mix(magma,vec3(.038,.028,.036)*(.316+.743*speck.a),.896*shell);
    magma+=vec3(1.663,.411,.024)*rim*(.173+.699*b.z);
    magma+=vec3(1.389,.642,.134)*smoothstep(.591,.918,a.a+.17*b.z)*(.294+speck.z);
    magma*=smoothstep(.008,.157,min(at.x,1.-at.x))*(.692+.487*warp.r);
    gl_FragColor=vec4(magma,.986);
  `
  );
  const coal = '#271f2f',
    iron = '#63424c',
    brass = '#ec9a52';
  for (const s of [-1, 1]) {
    const x = s * 6.75;
    // A wheel on the outer face of the gate is coupled to each rail.
    const wheel = group(c.root, x, 3.862, 2.02);
    const torus = mesh(wheel, new T.TorusGeometry(1.87, 0.194, 8, 36), brass);
    for (let i = 0; i < 16; i++) {
      const b = group(wheel);
      b.rotation.z = (i * TAU) / 16;
      box(b, iron, 0, 2.031, 0, 0.422, 0.518, 0.43);
      box(b, brass, 0, 2.209, 0.219, 0.419, 0.117, 0.081);
      if (i % 2) box(b, iron, 0, 1.086, 0, 0.206, 1.416, 0.221);
    }
    for (let i = 0; i < 3; i++) {
      const rad = [0.817, 0.493, 0.294][i];
      cyl(wheel, [iron, coal, brass][i], 0, 0, i * 0.19, rad, rad, 0.299, 10).rotation.x = PI / 2;
    }
    tailored(wheel, dye.plate);
    torus.geometry.dispose();
    const id = s === 1 ? 1 : 0;
    let position = c.progress.stones[id];
    c.dynamic.push((t) => {
      const value = c.progress.stones[id];
      position = mix(position, value, 0.079);
      wheel.rotation.z = s * (position * 1.741 + t * (c.progress.unlocked ? 0.265 : 0.041));
    });
    panelLight(c, coals, x, 3.261, 1.299, 5.662, 6.556);
    panelLight(c, coals, x, 5.621, -21.482, 5.087, 8.237);
    for (const side of [-1, 1]) {
      const v = x + side * 2.546;
      for (let j = 0; j < 9; j++) {
        const y = 1.763 + j * 0.944;
        box(p, j % 2 ? iron : coal, v, y, -21.451, 0.774, 0.91, 1.14);
        if (j % 3 === 2) box(p, brass, v, y, -20.863, 0.794, 0.176, 0.113);
      }
      const k = x + side * 2.76;
      box(p, coal, k, 3.25, 1.339, 0.41, 6.74, 0.41);
      box(p, iron, k, 3.21, 1.527, 0.31, 6.476, 0.158);
    }
    for (let j = 0; j < 2; j++) {
      box(p, j ? brass : coal, x, j ? 1.872 : 1.471, -21.162, 5.27, j ? 0.141 : 0.76, 1.02);
      box(p, j ? iron : coal, x, 6.354 - j * 0.25, 1.337, 6.04, 0.32, 0.72);
    }
    c.glow(x, 2.06, -20.521, '#ff601a', 5.44, 0.561);

    for (const z of [-13, -4, 6, 15]) {
      const y = c.height(s * 9.42, z);
      panelLight(c, coals, s * 9.462, y + 4.329, z, 8.33, 8.63, 0, (-s * PI) / 2);
      for (let j = -4; j <= 4; j++) {
        box(p, coal, s * 9.34, y + 4.19, z + j * 0.982, 0.289, 8.83, 0.173);
      }
      for (const v of [0.47, 3.92, 8.32]) {
        box(p, iron, s * 9.22, y + v, z, 0.39, 0.551, 9.21);
        for (let j = -3; j <= 3; j++) {
          rock(p, brass, s * 9.021, y + v, z + j * 1.27, 0.099, 0.14, 0.14);
        }
      }
    }
    for (let i = 0; i < 8; i++) {
      const h = 3.6 + rng(531 + i)() * 0.63;
      const b = group(p, s * (3.36 + i * 0.57), h + 3.2, 1.734);
      line3(
        b,
        iron,
        [
          [0, 3.18, -0.3],
          [0, 0.43, 0],
          [s * 0.52, 0, 0],
          [s * 0.52, -0.79, 0.1],
        ],
        0.21
      );
      for (const y of [0.656, 1.47, 2.32]) cyl(b, brass, 0, y, 0, 0.259, 0.261, 0.082);
    }
    const light = c.glow(x, 3.86, 2.54, '#ffae45', 3.42, 0.649);
    c.dynamic.push(() => (light.visible = c.progress.stones[id] === weights[id]));
  }
}

function sanctuary(c) {
  const k = c.door.theme;
  chamberDust(c, k, 382);
  if (k === 0) vaultWater(c);
  if (k === 1) vaultForest(c);
  if (k === 2) vaultKiln(c);
}
