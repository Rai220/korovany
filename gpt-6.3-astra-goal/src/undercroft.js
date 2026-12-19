'use strict';
// Scanned stone stays in instanced groups in the vaults. Story outlines,
// collision and door positions still use the original walk grid.
function escarpment(c) {
  const lists = new Map(),
    tmp = new T.Object3D();
  const add = (name, x, y, z, w, h, d, theta, tint = '#b1bccc', ax = 0, az = 0) => {
    let key = name;
    if (!lists.has(key)) lists.set(key, []);
    const group = lists.get(key);
    const src = relics.get(name);
    tmp.position.set(x, y, z);
    tmp.rotation.set(ax, theta, az, 'YXZ');
    tmp.scale.set(w / src.size[0], h / src.size[1], d / src.size[2]);
    tmp.updateMatrix();
    group.push([tmp.matrix.clone(), new T.Color(tint)]);
  };
  const flush = () => {
    for (const [key, items] of lists) {
      const a = relics.get(key);
      // Hundreds of small pieces share one shelf of rock. Keep the
      // original texture and normal map but limit unseen facets per pebble.
      const level = key === 'granite' && !c.lower ? 0 : 1;
      const m = instances(c.root, a.meshes[level], a.mat, items.length, false);
      let last = -1;
      c.dynamic.push(() => {
        const state = lowDetail ? 2 : budget.pressure ? 1 : 0;
        if (state === last) return;
        last = state;
        m.geometry = a.meshes[min(2, level + (state ? 1 : 0))];
        m.material = lowDetail ? a.reduced : a.mat;
      });
      items.forEach(([matrix, tint], i) => {
        m.setMatrixAt(i, matrix);
        m.setColorAt(i, tint);
      });
      m.count = items.length;
      m.receiveShadow = true;
    }
  };
  return { add, flush };
}
function limestone(c) {
  const r = rng(488);
  const rocks = escarpment(c),
    wet = '#9eafb6';
  for (const s of [-1, 1]) {
    for (let j = -4; j <= 4; j++) {
      const x = s * 10.59,
        z = 4.847 * j,
        y = c.height(9, z);
      rocks.add(
        'granite',
        x,
        y - 0.81,
        z,
        6.696,
        10.821 + r() * 3.417,
        3.941,
        -s * PI * 0.5,
        wet,
        0.014 * r()
      );
      for (let t = 0; t < 9; t++) {
        const w = 0.486 + 1.965 * r();
        rocks.add(
          t % 2 ? 'scree' : 'ledge',
          x - s * (1.139 + 0.712 * r()),
          y - 0.317 * w,
          z + 0.067 + 3.64 * (r() - 0.5),
          w * 0.873,
          w * 0.686,
          w,
          r() * TAU,
          '#91b7bc'
        );
      }
      for (let h = 0; h < 3; h++) {
        const a = clad(
          cyl(
            c.bakeRoot,
            '#5a636b',
            x - s * (2.66 + h * 0.471),
            9.98 - r() * 0.6,
            z + 0.581 * r(),
            0.553,
            0.041,
            2 + r() * 3.382,
            9
          ),
          inlay.cliff
        );
        a.rotation.z = s * (0.27 * r() - 0.04);
      }
    }
    for (let k = 0; k < 4; k++) {
      const x = s * (3.68 + 1.711 * k);
      clad(box(c.bakeRoot, '#605951', x, 6.462, 0.754, 2.44, 1.611, 2.33), inlay.cliff);
      rocks.add('granite', x, -0.2, 1.09, 2.54, 6.437 + 1.471 * r(), 1.33, 0, '#b5bccc', 0.013, -s * 0.066);
      rocks.add('ledge', x, 5.611, 1.792, 2.443, 2.618, 1.718, r() * TAU, '#8a9184');
      rocks.add('moss', x, -0.366, 1.732, 2.261, 0.937, 1.761, r() * TAU, '#87a5ac');
      rocks.add('granite', s * (1.268 + k * 2.29), 1.1, -21.66, 3.46, 8.723, 1.419, 0, wet);
    }
  }
  rocks.flush();
  const spray = [];
  for (let i = 0; i < 161; i++) {
    const x = (i % 2 ? 1 : -1) * (4.171 + r() * 4.141),
      z = 1.971 + r() * 0.415;
    spray.push([x, 0.142, z, r()]);
  }
  const cloud = coldMist(c.root, spray);
  cloud.material.userData.dispose = true;
}
function spills(c) {
  const mist = roomPaint(
    c,
    `
    vec2 p=vec2(.331*(space.x+space.z*.973),space.y*.173+.652*t);
    vec4 a=texture2D(roil,p*vec2(1.39,.346));
    vec4 b=texture2D(roil,p*vec2(.783,.593)+.082*a.xy-.117*vec2(.0,t));
    vec4 n=texture2D(roil,p*vec2(2.289,2.39)+.173*b.xy);
    float veins=.462*b.a+.42*a.a+.117*n.b;
    float stream=smoothstep(.18,.827,veins+.237*n.g);
    float edge=smoothstep(.011,.18,min(at.x,1.-at.x)+.144*(b.z-.63));
    float spray=1.-smoothstep(.061,.212,at.y-.12*(a.a-.5));
    vec3 water=mix(vec3(.026,.047,.057),vec3(.351,.479,.516),stream);
    water+=vec3(.296,.343,.361)*(n.a*.417+spray);
    float light=.347+.729*veins;
    gl_FragColor=vec4(water*light,edge*(.146+.74*stream+.097*spray));
 `
  );
  function split(x, y, z, w, h, angle) {
    const p = group(c.root, x, y, z);
    p.rotation.y = angle;
    const g = new T.PlaneGeometry(w, h, 24, 15),
      v = g.attributes.position;
    for (let j = 0; j < v.count; j++) {
      const t = 0.5 - v.getY(j) / h,
        lobe = sin(v.getX(j) * 7.296 + x);
      v.setZ(j, t * (0.311 + 0.094 * lobe) + sqrt(max(0, t)) * 0.434);
      v.setX(j, v.getX(j) + t * t * lobe * 0.121);
    }
    p.add(new T.Mesh(g, mist));
  }
  for (let s of [-1, 1]) {
    split(s * 6.13, 3.772, 1.736, 4.91, 7.62, 0);
    split(s * 4.821, 5.461, -20.812, 6.124, 8.17, 0);
    for (let i = 0; i < 5; i++) {
      const z = -16.613 + i * 8.127;
      split(s * 8.998, c.height(9, z) + 4.205, z, 3.517, 8.54, -s * PI * 0.5);
    }
  }
}
function bronzeBell(bell, j) {
  const bodyColor = ['#b77443', '#b8bab6', '#679998'][j],
    bronze = ['#bb845b', '#c0bdb5', '#ae935e'][j];
  clad(
    lathe(
      bell,
      bodyColor,
      [
        [-2.097, 0.861],
        [-2.061, 0.866],
        [-2.01, 0.819],
        [-1.982, 0.857],
        [-1.931, 0.845],
        [-1.873, 0.752],
        [-1.762, 0.668],
        [-1.599, 0.572],
        [-1.321, 0.491],
        [-0.953, 0.419],
        [-0.828, 0.398],
        [-0.741, 0.341],
        [-0.699, 0.196],
        [-0.621, 0.133],
      ],
      36
    ),
    dye.gilt
  );
  for (const [y, R] of [
    [-2.053, 0.861],
    [-1.929, 0.849],
    [-1.749, 0.677],
    [-1.674, 0.633],
    [-1.047, 0.452],
    [-0.914, 0.416],
    [-0.88, 0.414],
  ]) {
    const q = mesh(bell, new T.TorusGeometry(R, 0.022, 6, 36), bronze, 0, y, 0);
    q.rotation.x = PI * 0.5;
    clad(q, dye.gilt);
  }
  for (let i = 0; i < 12; i++) {
    const cl = group(bell);
    cl.rotation.y = (TAU * i) / 12;
    const y = -1.343;
    for (let s of [-1, 1]) {
      clad(rod(cl, bronze, [0, y + 0.159, 0.471], [s * 0.089, y + 0.01, 0.51], 0.012), dye.gilt);
      clad(rod(cl, bronze, [0, y - 0.189, 0.567], [s * 0.089, y + 0.01, 0.51], 0.012), dye.gilt);
    }
    clad(rock(cl, bronze, 0, y + 0.009, 0.502, 0.038, 0.064, 0.028, 1), dye.gilt);
  }
  clad(rod(bell, '#393129', [0, -0.706, 0], [0, 0.081, 0], 0.036, 0.049, 12), dye.plate);
  for (let i = 0; i < 5; i++) {
    const link = mesh(
      bell,
      geo('chainPart', () => new T.TorusGeometry(0.079, 0.024, 6, 16)),
      '#463425',
      0,
      -0.121 - i * 0.132,
      0
    );
    link.rotation.y = (i * PI) / 2;
    clad(link, dye.plate);
  }
  clad(rock(bell, '#826044', 0, -2.126, 0, 0.164, 0.249, 0.156, 2), dye.plate);
  tailored(bell, dye.gilt);
}
function sunDial(b) {
  const p = group(b);
  for (let i = 0; i < 8; i++) {
    const u = group(p);
    u.rotation.y = (i * TAU) / 8;
    const shade = i === 0 ? '#b9a565' : '#51694b';
    for (let s of [-1, 1]) {
      const edge = [
        [0, 0.061, 0.186],
        [s * 0.094, 0.094, 0.387],
        [s * 0.161, 0.216, 0.649],
        [s * 0.091, 0.311, 0.798],
        [0, 0.396, 0.971],
      ];
      const core = [
        [0, 0.061, 0.186],
        [0, 0.176, 0.387],
        [0, 0.311, 0.649],
        [0, 0.391, 0.798],
        [0, 0.396, 0.971],
      ];
      for (let j = 0; j < 4; j++) {
        clad(quad(u, shade, edge[j], edge[j + 1], core[j + 1], core[j]), dye.gilt);
        clad(rod(u, '#a99055', edge[j], edge[j + 1], 0.013, 0.011), dye.gilt);
      }
    }
  }
  for (let j = 0; j < 3; j++) {
    const arc = mesh(p, new T.TorusGeometry(0.316, 0.019, 8, 27), '#967344', 0, 0.469, 0);
    arc.rotation.y = (j * PI) / 3;
    arc.rotation.x = 0.127 * j;
    clad(arc, dye.gilt);
  }
  const crystal = mesh(
    b,
    geo('dawn', () => new T.IcosahedronGeometry(0.251, 2)),
    radiant('#69aa8e', 0.691),
    0,
    0.496,
    0
  );
  crystal.scale.y = 1.316;
  clad(cyl(p, '#a78649', 0, 0.681, 0.417, 0.081, 0.107, 0.633, 12), dye.gilt).rotation.x = PI / 2;
  clad(cyl(p, '#c7ad65', 0, 0.681, 0.882, 0.016, 0.201, 0.376, 5), dye.gilt).rotation.x = PI / 2;
  tailored(p, dye.gilt);
}
function undergroundGarden(c) {
  const r = rng(71033),
    rocks = escarpment(c),
    p = c.bakeRoot;
  const canopy = new T.MeshLambertMaterial({ map: botany.leaves, alphaTest: 0.261, side: T.DoubleSide });
  canopy.color.set('#5b8036');
  c.releases ??= [];
  c.releases.push(canopy);
  const leaf = new T.InstancedMesh(
    geo('leaf-crown', () => new T.PlaneGeometry(1, 1)),
    canopy,
    1426
  );
  const temp = new T.Object3D();
  let n = 0;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const z = i * 4.68 - 18.74,
        y = c.height(10, z);
      const x = s * (9.505 + 0.81 * r());
      rocks.add('stump', x, y - 0.332, z, 3.427, 2.229, 3.004, r() * PI, '#9b8464');
      rocks.add('granite', x + s * 1.16, y - 1, z, 6.46, 11.47, 2.66, (-s * PI) / 2, '#757759');
      for (let j = 0; j < 7; j++) {
        const dz = (r() - 0.5) * 2.784,
          taper = 0.314 + r() * 0.188;
        const line = [
          [x + s * 0.767, 10.947, z + dz],
          [x + s * 0.096, 6.51, z + dz * 0.775],
          [x, 3.841, z],
          [x - 0.47 * s, 0.828, z + dz * 0.484],
          [x - 1.46 * s, 0.457, z + dz * 0.877],
          [x - 2.021 * s, 0.033, z + dz],
        ];
        const points = line.map((q) => [q[0] + r() * 0.682, q[1] + y, q[2] + r() * 0.491]);
        for (let k = 0; k < 5; k++)
          clad(
            rod(
              p,
              '#513d2e',
              points[k],
              points[k + 1],
              taper * (1 - k * 0.182),
              taper * (1 - (k + 1) * 0.184),
              7
            ),
            inlay.bark
          );
      }
      for (let j = 0; j < 57; j++) {
        const k = r();
        temp.position.set(x - s * r() * 2.027, y + 4.137 + k * 3.47, z + r() * 3.941 - 1.964);
        temp.scale.set(1.781, 1.71, 1);
        temp.rotation.set(2.697 * r(), r() * PI, PI * r());
        temp.updateMatrix();
        leaf.setMatrixAt(n++, temp.matrix);
      }
      for (let t = 0; t < 7; t++) {
        const xx = x - s * (0.35 + 2 * r()),
          zz = z + 2 * r();
        const H = 0.172 + 0.67 * r();
        rocks.add('moss', xx, y - 0.361 * H, zz, 1.524 * H, H, H * 1.867, PI * r(), '#789656');
      }
    }
    for (let j = 0; j < 39; j++) {
      const x = s * (3.21 + r() * 5.686),
        height = 1.91 + r() * 4.1;
      const sprig = group(p, x, 6.516 + r(), 1.332 + 0.35 * r());
      let last = [0, 0, 0];
      for (let i = 1; i <= 7; i++) {
        const a = [0.113 * sin(j * i * 0.423), (-height * i) / 7, 0.117 * cos(i * 1.762)];
        clad(rod(sprig, '#34442d', a, last, 0.023, 0.027), inlay.bark);
        last = a;
        if (i === 3 || i === 6) {
          temp.position.set(
            sprig.position.x + a[0],
            sprig.position.y + a[1],
            sprig.position.z + a[2] + 0.092
          );
          temp.scale.set(0.763, 0.982, 1);
          temp.rotation.set(r() - 0.5, r() * 0.736, PI + r() - 0.5);
          temp.updateMatrix();
          leaf.setMatrixAt(n++, temp.matrix);
        }
      }
    }
  }
  leaf.count = n;
  leaf.receiveShadow = true;
  c.root.add(leaf);
  rocks.flush();
}
