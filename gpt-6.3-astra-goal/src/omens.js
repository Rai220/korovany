'use strict';
// The attack envelope conforms to the ground grid. During a charge it
// becomes a single scar in the road, following the opponent's exact path.
// Refill only the positions for the next attack. The topology, UVs,
// uniform block and shader stay with this scene, including in the gaps
// between warnings. Simultaneous attacks never share their progress.
function warningPatch(count, charge, free) {
  const rows = charge ? 22 : 14,
    cols = charge ? 6 : 14;
  const points = (cols + 1) * (rows + 1) * count;
  const uv = new Float32Array(points * 2);
  const index = [];
  let b = 0;
  for (let k = 0; k < count; k++)
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++, b++) {
        uv[2 * b] = (2 * i) / cols - 1;
        uv[2 * b + 1] = (2 * j) / rows - 1;
        if (i && j) index.push(b - cols - 2, b - 1, b, b - cols - 2, b, b - cols - 1);
      }
  const g = new T.BufferGeometry();
  g.setAttribute(
    'position',
    new T.BufferAttribute(new Float32Array(points * 3), 3).setUsage(T.DynamicDrawUsage)
  );
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setIndex(index);
  const m = new T.ShaderMaterial({
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    uniforms: {
      time: fireClock,
      advance: { value: 0 },
      scar: { value: +charge },
      crevices: { value: rapids },
      hint: { value: new T.Color() },
    },
    vertexShader: `varying vec2 field;void main(){field=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
     varying vec2 field;
     uniform sampler2D crevices;uniform float advance,time,scar;uniform vec3 hint;
     void main(){
       vec2 v=field;
       float d=mix(length(v),abs(v.x),scar);
       float progress=mix(d,v.y*.5+.5,scar);
       vec4 noise=texture2D(crevices,field*vec2(.374,.337+scar*.517)-vec2(0.,time*.054));
       float fog=clamp((1.025-d)*2.,0.,1.);
       float warns=smoothstep(.0,.081,1.-abs(v.y));
       float edge=1.-smoothstep(.015,.049,abs(d-.842+.017*(noise.a-.5)));
       float travel=1.-smoothstep(.014,.087,abs(progress-advance*.982));
       float cracks=(1.-smoothstep(.012,.037,abs(noise.a-.518)))*.622;
       float glow=fog*(.191+.327*advance+noise.b*.241);
       vec3 c=mix(vec3(.11,.014,.005),hint,noise.a+advance*.33);
       c+=edge*vec3(1.192,.214,.046)+travel*vec3(1.71,.516,.123)+cracks*hint;
       float a=glow+.526*edge+.617*travel+cracks*advance;
       gl_FragColor=vec4(c,clamp(a*warns*(1.-smoothstep(.841,1.,d)),0.,.89));
       #include <colorspace_fragment>
     }`,
  });

  m.userData.dispose = true;
  m.forceSinglePass = true;
  const mesh = new T.Mesh(g, m);
  mesh.renderOrder = 4;
  mesh.freeWarnings = free;
  world.root.add(mesh);
  return mesh;
}
function foretell(n) {
  const charge = n.act === 'dash',
    count = charge ? 1 : n.targets.length;
  const table = (world.warningShapes ??= new Map());
  const key = charge ? -1 : count;
  if (!table.has(key)) table.set(key, []);
  const free = table.get(key);
  const mesh = free.pop() || warningPatch(count, charge, free);
  const u = mesh.material.uniforms;
  u.advance.value = 0;
  u.hint.value.set(n.species === 0 ? '#e99851' : n.final ? '#ed3624' : '#ff5228');
  const g = mesh.geometry,
    positions = g.attributes.position,
    uv = g.attributes.uv.array;
  const c = charge ? cos(n.yaw) : 1,
    s = charge ? sin(n.yaw) : 0;
  let pt = 0;
  for (let k = 0; k < count; k++) {
    const target = n.targets[k];
    const width = target.radius * 1.186;
    const end = pt + positions.count / count;
    for (; pt < end; pt++) {
      const dx = width * uv[pt * 2],
        v = uv[pt * 2 + 1];
      const dz = charge ? -0.38 + (v + 1) * 0.5 * (n.dashLength + 1.21) : v * width;
      const x = charge ? n.x + dx * c + dz * s : target.x + dx;
      const z = charge ? n.z - dx * s + dz * c : target.z + dz;
      positions.setXYZ(pt, x, surface(x, z) + 0.097, z);
    }
  }
  positions.needsUpdate = true;
  g.computeBoundingSphere();
  mesh.visible = true;
  return mesh;
}
function recycleWarning(mesh) {
  if (!mesh.freeWarnings || mesh.freeWarnings.length >= 3) return disposeTree(mesh);
  mesh.visible = false;
  mesh.freeWarnings.push(mesh);
}
function warmWarning() {
  const { x, z } = game.p;
  const target = { x, z, radius: 1.221 };
  const mesh = foretell({ targets: Array(7).fill(target), final: true });
  mesh.frustumCulled = false;
  return mesh;
}
function spit(root, n, v) {
  const k = n.species,
    molten = k !== 0;
  const clump = group(root);
  const m = radiant(molten ? '#ff6124' : '#abaf44', molten ? 2.323 : 0.527);
  const c = mesh(
    clump,
    geo('spit', () => new T.IcosahedronGeometry(0.159, 1)),
    m
  );
  c.castShadow = false;
  const spark = shine(root, 0, 0, 0, molten ? '#ee4c11' : '#bfc943', 1.636, 0.31);
  if (molten) {
    // Tail aligned with travel, animated through the same local 3D density
    // field as a campfire. The fire has no influence on hit detection.
    const plume = kindle(root, 0, 0, 0, 0.592, 1.42, 'torch', n.moves * 0.473);
    plume.quaternion.setFromUnitVectors(vec(0, 1, 0), v.clone().normalize().negate());
  }
  const r = rng(8721);
  for (let i = 0; i < 9; i++) {
    const theta = r() * TAU,
      size = 0.029 + 0.053 * r();
    const q = mesh(
      clump,
      geo('spitChip', () => new T.IcosahedronGeometry(1, 0)),
      m,
      0.148 * sin(theta),
      r() * 0.307 - 0.154,
      0.122 * cos(theta)
    );
    q.scale.set(size, size, 1.52 * size);
    q.castShadow = false;
  }
  return clump;
}
function clearThrown(root) {
  releaseGlows(root);
  disposeTree(root);
}
function standingWave(g, n, v) {
  const root = group(world.root, v.x, surface(v.x, v.z) + 0.087, v.z),
    r = rng(floor((v.x + 200) * 1717));
  const k = n.act === 'flame' ? 0 : n.act === 'thunder' ? 1 : n.act === 'roots' ? 2 : 3;
  if (k === 0) {
    for (let i = 0; i < 3; i++) {
      const a = (TAU * i) / 3;
      kindle(root, 0.655 * sin(a), 0, 0.655 * cos(a), 1.17, 1.37 + r() * 0.743, 'torch', v.z + i);
    }
  } else if (k === 1) {
    const arc = group(root),
      rodPath = [];
    for (let j = 0; j <= 16; j++) rodPath.push([(r() - 0.5) * 0.961, j * 0.876, (r() - 0.5) * 0.91]);
    line3(arc, '#bddcff', rodPath, 0.057, 5);
    const strike = bake(arc);
    strike.material = radiant('#a9d7ff', 2.635);
    strike.castShadow = false;
    if (!inside) g.s.weather.flash = max(0.69, g.s.weather.flash);
  } else {
    const shards = group(root);
    for (let j = 0; j < (k === 2 ? 17 : 23); j++) {
      const theta = TAU * r(),
        radius = v.radius * (0.32 + 0.67 * r());
      const stone = group(shards, sin(theta) * radius, -0.086, cos(theta) * radius);
      stone.rotation.set(0.063 + r() * 0.217, theta, -0.52 + r() * 0.317);
      const H = (k === 2 ? 0.644 : 0.309) * (0.38 + 1.42 * r());
      clad(
        lathe(
          stone,
          j % 3 ? '#55443c' : '#756655',
          [
            [-0.033, 0.186, 0.136],
            [0.33 * H, 0.122, 0.117, 0.064],
            [H, 0.016, 0.009, 0.118],
          ],
          6
        ),
        inlay.cliff
      );
    }
    bakeCraft(shards, 'outcrop');
  }
  (g.faults ??= []).push({ root, age: 0, k });
}
function recede(g, dt) {
  if (!g.faults) return;
  for (let i = g.faults.length - 1; i >= 0; i--) {
    const q = g.faults[i],
      life = [0.951, 0.249, 0.796, 0.581][q.k];
    q.age += dt;
    const v = q.age / life;
    if (v >= 1) {
      clearThrown(q.root);
      g.faults.splice(i, 1);
      continue;
    }
    const k = smooth(0, 0.091, v) * (1 - smooth(0.424, 1, v));
    if (q.k === 0) q.root.scale.setScalar(0.042 + 0.958 * k);
    else q.root.scale.y = max(0.001, k);
    if (q.k === 1) q.root.visible = sin(q.age * 79) > 0.071;
  }
}
