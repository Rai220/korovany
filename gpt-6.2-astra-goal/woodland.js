'use strict';

// One metre per texel. The red channel holds bare ground elevation; green and blue hold a
// canopy's effective height and optical coverage. All coordinates repeat with the outdoor map.
function countryReliefField(realm) {
  const side = PERIOD,
    data = new Uint8Array(side * side * 4);
  const floorHeight = new Float32Array(side * side);
  for (let row = 0; row < side; row++)
    for (let col = 0; col < side; col++) {
      const i = col + row * side,
        x = col + 0.5 - WORLD_LIMIT,
        z = row + 0.5 - WORLD_LIMIT;
      const y = realm.chipSurface(x, z);
      floorHeight[i] = y;
      data[4 * i] = Math.max(0, Math.min(255, Math.round((y + 16) * 2.5)));
    }
  realm.trees.forEach((tree) => {
    const broad = tree.broadleaf;
    const young = !broad && tree.youngConifer;
    const height = tree.h * (young ? 0.5 : broad ? 0.84 : 0.91);
    const radius = Math.max(1.4, height * (broad ? 0.29 : 0.17));
    const cx = tree.x + WORLD_LIMIT - 0.5,
      cy = tree.z + WORLD_LIMIT - 0.5;
    for (let y = Math.floor(cy - radius); y <= cy + radius; y++)
      for (let x = Math.floor(cx - radius); x <= cx + radius; x++) {
        const dx = (x - cx) / radius,
          dz = (y - cy) / radius;
        const d = dx * dx + dz * dz;
        if (d >= 1 || x < 0 || x >= side || y < 0 || y >= side) continue;
        const i = 4 * (y * side + x),
          crown = Math.sqrt(1 - d);
        const coverage = Math.min(255, Math.round(218 * crown * (0.63 + 0.37 * meadowHash(x, y, 47))));
        if (coverage > data[i + 2]) {
          data[i + 1] = Math.min(255, Math.round((tree.y + height * (0.64 + 0.32 * crown) + 16) * 2.5));
          data[i + 2] = coverage;
        }
      }
  });
  const directions = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [0.707, 0.707],
    [-0.707, 0.707],
    [0.707, -0.707],
    [-0.707, -0.707],
  ];
  for (let row = 0; row < side; row++)
    for (let col = 0; col < side; col++) {
      const i = row * side + col;
      let sky = 0;
      for (const [dx, dz] of directions) {
        let angle = 0;
        for (const r of [4, 10, 20, 39, 67]) {
          const x = (col + side + Math.round(dx * r)) % side,
            y = (row + side + Math.round(dz * r)) % side;
          angle = Math.max(angle, (floorHeight[y * side + x] - floorHeight[i]) / r);
        }
        sky += 1 / (1 + angle * angle);
      }
      data[4 * i + 3] = Math.round((255 * sky) / directions.length);
    }
  const map = new THREE.DataTexture(data, side, side, THREE.RGBAFormat);
  map.name = 'Country elevation, canopy and sky visibility';
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  return map;
}

function installGroundSurfaces(realm, shader) {
  shader.uniforms.reliefField = { value: realm.woodland.relief };
  bindFrontSurfaces(shader, realm.airUniforms);
  shader.uniforms.soilRain = realm.airUniforms.wet;
  shader.uniforms.soilSun = realm.airUniforms.lightDirection;
  shader.uniforms.soilDay = realm.airUniforms.daylight;
  shader.uniforms.soilTime = windClock;
  shader.fragmentShader =
    `
    uniform sampler2D reliefField;
    uniform vec3 soilSun; uniform float soilRain,soilDay,soilTime;
    vec4 surveyTile(sampler2D sheet, vec2 uv, vec2 quadrant){
      vec2 at=quadrant+vec2(.015625)+fract(uv)*.46875;
      #if __VERSION__ >= 300
        return textureGrad(sheet,at,dFdx(uv)*.46875,dFdy(uv)*.46875);
      #else
        return texture2D(sheet,at);
      #endif
    }
    vec2 rotatedSoil(vec2 uv){ return vec2(.8*uv.x-.6*uv.y,.6*uv.x+.8*uv.y); }
    vec3 azimuthShadow(vec3 site) {
      vec2 horizontal=soilSun.xz;
      float stretch=max(.1,length(horizontal)), slope=soilSun.y/stretch;
      vec2 axis=horizontal/stretch;
      float relief=0., canopy=0.;
      for(int j=0;j<6;j++){
        float n=float(j), travel=2.+n*2.+n*n*2.3;
        vec4 info=texture2D(reliefField,(site.xz+axis*travel)/288.+.5);
        float line=site.y+slope*travel;
        float penumbra=.45+travel*.036;
        relief=max(relief,smoothstep(.04,penumbra,info.r*102.-16.-line));
        float span=max(.45,3.4+.35*n);
        float branch=smoothstep(0.,span,info.g*102.-16.-line)*info.b;
        canopy=max(canopy,branch*(1.-.10*n));
      }
      vec4 under=texture2D(reliefField,site.xz/288.+.5);
      float ambient=(.68+.32*under.a)*(1.-.19*under.b);
      return vec3(1.-.82*relief,1.-.74*canopy,ambient);
    }
  ` + shader.fragmentShader;
}

// The abandoned watercourse spans the old forest road. Both flanks rise from surveyed
// ground, and every soffit is modelled all the way to the rear face so it reads from below.
const aqueductSite = { x: -50, z: 23.8, skew: 0.085 };
function buildForestAqueduct(realm) {
  const site = aqueductSite,
    base = realm.chipSurface(site.x, site.z);
  const group = new THREE.Group();
  group.name = 'Лесной водовод';
  group.position.set(site.x, base, site.z);
  group.rotation.y = site.skew;
  realm.scene.add(group);
  const cs = Math.cos(site.skew),
    sn = Math.sin(site.skew);
  const xz = (u, v) => [site.x + cs * u + sn * v, site.z - sn * u + cs * v];
  const floor = (u, v) => realm.chipSurface(...xz(u, v)) - base;
  const stone = { p: [], c: [], uv: [] },
    herb = { p: [], c: [], uv: [] },
    timber = { p: [], c: [], uv: [] };
  const tint = (hex, light = 1) => new THREE.Color(hex).multiplyScalar(light);
  let blocks = 0,
    leaves = 0;
  function triangle(batch, a, b, c, rgb, orientation) {
    if (orientation) {
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const facing =
        (ab[1] * ac[2] - ab[2] * ac[1]) * orientation[0] +
        (ab[2] * ac[0] - ab[0] * ac[2]) * orientation[1] +
        (ab[0] * ac[1] - ab[1] * ac[0]) * orientation[2];
      if (facing < 0) [b, c] = [c, b];
    }
    for (const v of [a, b, c]) {
      batch.p.push(...v);
      batch.c.push(rgb.r, rgb.g, rgb.b);
      batch.uv.push(v[0] + v[2] * 0.23, v[1] + v[2] * 0.48);
    }
  }
  function face(batch, poly, color, out) {
    for (let i = 1; i < poly.length - 1; i++) triangle(batch, poly[0], poly[i], poly[i + 1], color, out);
  }
  // A short bevel catches the sun on each dressed edge. The recessed joint and inner face
  // remain darker even on the economy preset, where dynamic shadow maps are disabled.
  function ashlar(outline, depth, coreOffset = 0, warm = 0) {
    const n = ++blocks,
      cx = outline.reduce((s, p) => s + p[0], 0) / outline.length,
      cy = outline.reduce((s, p) => s + p[1], 0) / outline.length;
    const rock = [0xa9a290, 0xb0a591, 0x97998c, 0xb0a99b, 0xa89c87, 0xa6a490, 0x918b79];
    const palette = warm ? 0xb7ac8c : rock[Math.floor(meadowHash(n, 4, 14) * rock.length)];
    const weather = 0.85 + 0.13 * meadowHash(n, 5, 2) + 0.055 * Math.min(1, cy / 5);
    const rgb = tint(palette, weather);
    const rings = [];
    for (const direction of [-1, 1]) {
      const offset = direction * (depth + (0.015 + 0.027 * meadowHash(n, direction, 11))) + coreOffset;
      const bevel = [];
      const inner = [];
      for (const [x, y] of outline) {
        const dx = x - cx,
          dy = y - cy,
          mag = Math.max(0.04, Math.hypot(dx, dy));
        const cut = Math.min(0.049, mag * 0.11);
        bevel.push([x - (dx / mag) * 0.004, y - (dy / mag) * 0.004, offset - direction * 0.048]);
        inner.push([x - (cut * dx) / mag, y - (cut * dy) / mag, offset]);
      }
      face(stone, inner, rgb, [0, 0, direction]);
      for (let j = 0; j < outline.length; j++) {
        const k = (j + 1) % outline.length;
        face(
          stone,
          [inner[j], bevel[j], bevel[k], inner[k]],
          tint(palette, weather * (0.94 + 0.09 * Math.sin(j))),
          [outline[j][0] + outline[k][0] - 2 * cx, outline[j][1] + outline[k][1] - 2 * cy, direction],
        );
      }
      rings.push(bevel);
    }
    for (let j = 0; j < outline.length; j++) {
      const k = (j + 1) % outline.length;
      face(
        stone,
        [rings[0][j], rings[0][k], rings[1][k], rings[1][j]],
        tint(palette, weather * (outline[j][1] + outline[k][1] < cy * 2 ? 0.73 : 0.91)),
        [outline[j][0] + outline[k][0] - 2 * cx, outline[j][1] + outline[k][1] - 2 * cy, 0],
      );
    }
  }
  function slab(x, y, w, h, depth, at = 0, warm = 0) {
    ashlar(
      [
        [x - w / 2, y],
        [x + w / 2, y],
        [x + w / 2, y + h],
        [x - w / 2, y + h],
      ],
      depth,
      at,
      warm,
    );
  }
  const bays = [
    [-7.76, 3.23, 2.55, 2.8],
    [0, 4.53, 3.78, 2.13],
    [7.76, 3.23, 2.55, 2.72],
  ];
  for (const [center, half, r, spring] of bays) {
    const outer = r + 0.46;
    const pieces = r > 3 ? 19 : 15;
    for (let i = 0; i < pieces; i++) {
      const a = (Math.PI * i) / pieces + 0.0006,
        b = (Math.PI * (i + 1)) / pieces - 0.0006;
      const key = Math.floor(pieces / 2) === i;
      const polar = (angle, rad) => [center + Math.cos(angle) * rad, spring + Math.sin(angle) * rad];
      ashlar(
        [
          polar(a, r - (key ? 0.09 : 0)),
          polar(b, r - (key ? 0.09 : 0)),
          polar(b, outer + (key ? 0.13 : 0)),
          polar(a, outer + (key ? 0.13 : 0)),
        ],
        key ? 1.13 : 1.03,
        0,
        key,
      );
    }
    const top = 6.62;
    for (const side of [-1, 1]) {
      const u = center + (side * (r + half)) / 2;
      const minY = Math.min(floor(u, -1), floor(u, 1)) - 0.34;
      const rows = Math.max(3, Math.ceil((spring - minY) / 0.38));
      for (let j = 0; j < rows; j++) {
        const y = minY + (j * (spring - minY)) / rows;
        slab(
          u,
          y,
          half - r + (j === 0 ? 0.12 : 0),
          (spring - minY) / rows - 0.021,
          0.93 + (j === rows - 1 ? 0.2 : 0),
        );
      }
      // The spandrels are horizontal beds cut against the extrados. Each course follows
      // its true lower and upper intersection and therefore has no floating cornerstones.
      const nr = 11;
      for (let j = 0; j < nr; j++) {
        const y = spring + ((top - spring) * j) / nr,
          yy = spring + ((top - spring) * (j + 1)) / nr - 0.014;
        const chord = (h) => Math.sqrt(Math.max(0, outer * outer - (h - spring) * (h - spring)));
        const x0 = chord(y),
          x1 = chord(yy);
        const span = half - 0.5 * (x0 + x1);
        const blockWidth = 0.72 + 0.33 * meadowHash(j, side, Math.round(center * 11));
        const count = Math.max(1, Math.round(span / blockWidth));
        const joint = (k) =>
          k === 0
            ? 0
            : k === count
              ? 1
              : (k + 0.58 * (meadowHash(j + side, k, Math.round(center * 49)) - 0.5)) / count;
        for (let k = 0; k < count; k++) {
          const mix = (a, b, f) => center + side * (a + (b - a) * f);
          const start = joint(k) + 0.005,
            end = joint(k + 1) - 0.005;
          ashlar(
            [
              [mix(x0, half, start), y],
              [mix(x0, half, end), y],
              [mix(x1, half, end), yy],
              [mix(x1, half, start), yy],
            ],
            0.92,
          );
        }
      }
    }
  }
  // Both lips of the flume survive in places. From a hillside one can see the open channel.
  for (let i = -10; i <= 10; i++) {
    const x = i * 1.04;
    slab(x, 6.64, 1.025, 0.23, 1.07);
    for (const sign of [-1, 1]) {
      if ((i < -7 && (i + sign) % 3 === 0) || (i > 6 && sign === 1 && i % 4 < 2)) continue;
      const h = 0.16 + 0.23 * meadowHash(i, sign, 41);
      slab(x, 6.866, 1.01, h, 0.14, sign * 0.84);
    }
  }
  for (const u of [-10.36, -4.37, 4.37, 10.36]) {
    const [x, z] = xz(u, 0);
    realm.bound(x, z, 1.09, 2.1);
    const surface = floor(u, 0);
    slab(u, surface - 0.14, 1.5, 0.52, 1.27);
    slab(u, surface + 0.39, 1.33, 0.26, 1.13);
  }
  // Up on the verges a collapsed block and its split coping show where the missing runs fell.
  for (const [x, z, yaw, w] of [
    [-11.7, 1.7, 0.3, 1.37],
    [-12.6, 2.6, -0.42, 1.16],
    [11.9, -1.65, 0.16, 1.24],
    [12.75, -1.25, -0.21, 0.92],
  ]) {
    const h = floor(x, z);
    ashlar(
      [
        [x - w * 0.5, h - 0.1],
        [x + w * 0.51, h + 0.02],
        [x + w * 0.35, h + 0.57 + yaw * 0.22],
        [x - w * 0.44, h + 0.46 - yaw * 0.21],
      ],
      0.45,
      z,
    );
    realm.bound(...xz(x, z), w * 0.78, 0.69);
  }
  function stalk(a, b, r1, r2, color) {
    const av = new THREE.Vector3(...a),
      bv = new THREE.Vector3(...b),
      axis = bv.clone().sub(av).normalize();
    const right = axis
      .clone()
      .cross(Math.abs(axis.y) < 0.91 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1))
      .normalize();
    const up = right.clone().cross(axis);
    const ring = (v, rad, j) =>
      v
        .clone()
        .addScaledVector(right, rad * Math.cos((j * 2 * Math.PI) / 5))
        .addScaledVector(up, rad * Math.sin((j * 2 * Math.PI) / 5))
        .toArray();
    for (let i = 0; i < 5; i++) {
      const normal = right
        .clone()
        .multiplyScalar(Math.cos(((i + 0.5) * 2 * Math.PI) / 5))
        .addScaledVector(up, Math.sin(((i + 0.5) * 2 * Math.PI) / 5));
      face(
        timber,
        [ring(av, r1, i), ring(av, r1, i + 1), ring(bv, r2, i + 1), ring(bv, r2, i)],
        color,
        normal.toArray(),
      );
    }
  }
  function leaf(x, y, z, angle, size, droop, tone) {
    const dx = Math.cos(angle) * size,
      dz = Math.sin(angle) * size;
    const root = [x, y, z],
      ridge = [x + dx * 0.46, y + size * 0.21, z + dz * 0.46],
      tip = [x + dx, y - droop * size, z + dz];
    const l = [x + dx * 0.42 - dz * 0.27, y + size * 0.09, z + dz * 0.42 + dx * 0.27];
    const r = [x + dx * 0.48 + dz * 0.29, y + size * 0.12, z + dz * 0.48 - dx * 0.29];
    face(herb, [root, l, tip, ridge], tone, [0, 1, 0]);
    face(herb, [root, ridge, tip, r], tone.clone().multiplyScalar(0.84), [0, 1, 0]);
    leaves++;
  }
  for (let i = 0; i < 118; i++) {
    const side = i % 3 === 0 ? -1 : 1,
      branch = i % 4;
    const anchor = [-8.8, -4.23, 4.28, 9.32][branch] + (meadowHash(i, 1, 78) - 0.5) * 2.2;
    const span = 0.6 + 4.9 * Math.pow(meadowHash(i, 7, 21), 1.48);
    const start = 6.94 - 0.37 * meadowHash(i, 13, 5);
    let prior;
    for (let j = 0; j < 12; j++) {
      const t = j / 11;
      const u = anchor + 0.24 * Math.sin(t * 4.1 + i) + 0.16 * Math.sin(t * 7.3 + i * 0.3) + 0.26 * t;
      const a = [u, start - t * span, side * (1.03 + 0.1 * Math.cos(t * 3.7))];
      if (prior) stalk(prior, a, 0.017 * (1 - 0.54 * t), 0.014 * (1 - 0.54 * t), tint(0x514f34));
      for (let k = 0; k < 2; k++) {
        const turn = (k ? 0 : Math.PI) + side * (0.29 + meadowHash(i, j, 21 + k) * 0.94);
        const shade = tint(
          [0x657548, 0x536b47, 0x6f7949, 0x566644][(i + j + k) % 4],
          0.63 + 0.44 * meadowHash(i, j, k + 9),
        );
        leaf(...a, turn, 0.11 + 0.14 * meadowHash(i, j, k + 17), 0.61 + 0.37 * t, shade);
      }
      prior = a;
    }
  }
  // Hazel stools at the bases break the ruler-straight profile of old masonry.
  for (const [cx, cz] of [
    [-10.8, 2.36],
    [9.2, 2.22],
    [-4.99, -1.83],
    [11.78, -2.1],
    [-8.23, -2.9],
  ]) {
    const fy = floor(cx, cz);
    for (let j = 0; j < 8; j++) {
      const a = j * 2.399 + cx,
        height = 1.21 + 1.34 * meadowHash(j, 5, cx | 0),
        rad = 0.53 + 0.44 * meadowHash(j, 8, 4);
      const root = [cx, fy - 0.05, cz];
      const joint = [cx + Math.sin(a) * rad * 0.44, fy + height * 0.58, cz + Math.cos(a) * rad * 0.44];
      const tip = [cx + Math.sin(a) * rad, fy + height, cz + Math.cos(a) * rad];
      stalk(root, joint, 0.033, 0.019, tint(0x5f5740));
      stalk(joint, tip, 0.02, 0.005, tint(0x746b48));
      for (let k = 0; k < 15; k++) {
        const t = k / 15,
          az = a + k * 2.399;
        const x = joint[0] * (1 - t) + tip[0] * t,
          y = joint[1] * (1 - t) + tip[1] * t,
          z = joint[2] * (1 - t) + tip[2] * t;
        leaf(
          x,
          y,
          z,
          az,
          0.22 + meadowHash(j, k, 81) * 0.19,
          0.26,
          tint(k % 3 ? 0x697b42 : 0x8b914f, 0.69 + 0.34 * t),
        );
      }
    }
  }
  const stoneMat = woodlandStoneMaterial(realm);
  function add(batch, mat, name, cast) {
    const geo = new THREE.BufferGeometry();
    for (const [key, values, n] of [
      ['position', batch.p, 3],
      ['color', batch.c, 3],
      ['uv', batch.uv, 2],
    ])
      geo.setAttribute(key, new THREE.Float32BufferAttribute(values, n));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  const masonry = add(stone, stoneMat, 'Постельный камень и клинья сводов', true);
  const climbingLeaves = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.76,
    side: THREE.DoubleSide,
  });
  climbingLeaves.onBeforeCompile = (shader) => {
    shader.uniforms.woodlandWind = windClock;
    shader.vertexShader =
      'uniform float woodlandWind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       float gust=sin(woodlandWind*1.13+position.x*.37+position.y*.58);
       transformed.x+=.017*gust+.009*sin(2.2*woodlandWind+position.y*2.);
       transformed.z+=.012*gust*cos(position.x*1.6+position.y);`,
      );
  };
  add(herb, climbingLeaves, 'Плющ и орешник', false);
  add(
    timber,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }),
    'Кустарник и корни',
    false,
  );
  return { group, masonry, blocks, leaves };
}

function woodlandStoneMaterial(realm) {
  const mat = new THREE.MeshStandardMaterial({
    map: texture('albedo', groundSurfaceImages),
    vertexColors: true,
    roughness: 0.83,
  });
  mat.name = 'Waterworn limestone and lichen';
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 vAbbey; varying vec3 vAbbeyNormal;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvAbbey=position;vAbbeyNormal=normal;',
      );
    s.uniforms.masonryRain = realm.airUniforms.groundFilm;
    s.fragmentShader =
      'varying vec3 vAbbey; varying vec3 vAbbeyNormal; uniform float masonryRain;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec3 axis=abs(normalize(vAbbeyNormal));
      vec2 wallUV=(axis.y>.7?vAbbey.xz:(axis.z>axis.x?vAbbey.xy:vAbbey.zy))*vec2(.51,.42);
      vec2 square=.515625+.46875*fract(wallUV);
      #if __VERSION__ >= 300
        vec3 grain=textureGrad(map,square,dFdx(wallUV)*.46875,dFdy(wallUV)*.46875).rgb;
      #else
        vec3 grain=texture2D(map,square).rgb;
      #endif
      float strata=dot(grain,vec3(.23,.61,.16));
      float moisture=(1.-smoothstep(.25,1.64,vAbbey.y))*.67+(1.-smoothstep(0.,1.,abs(cos(vAbbey.x*3.11+sin(vAbbey.y*.72)))))*.23;
      float moss=smoothstep(.54,.88,.5+.22*sin(vAbbey.x*1.74+vAbbey.z)+.13*cos(vAbbey.y*3.2-vAbbey.x*2.3)+.38*strata)*(.42+.52*max(vAbbeyNormal.y,0.));
      float runnels=smoothstep(.40,.95,cos(vAbbey.x*6.7+grain.r*2.1+sin(vAbbey.y*.39)))*(.48+.52*sin(vAbbey.x*2.07+vAbbey.z*2.21));
      float patina=1.-.20*runnels*smoothstep(1.8,6.5,vAbbey.y);
      float bloom=smoothstep(.57,.87,.49*grain.r+.38*grain.g+.21*sin(vAbbey.x*1.1+vAbbey.y*1.72)+strata*.55);
      diffuseColor.rgb*=mix(vec3(.95,1.,.93)*patina,vec3(1.19,1.16,.96),bloom*.55);
      diffuseColor.rgb*=mix(vec3(.36+.91*strata)+grain*.48,vec3(.257,.31,.15)*(.67+strata),moss*.68)*(1.-moisture*.34-masonryRain*.12);`,
      );
    s.fragmentShader = s.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      roughnessFactor=clamp(.8+.21*strata-.33*masonryRain*(.3+moisture),.34,.98);`,
    );
  };
  return mat;
}

// The lighting pass reuses the colour and depth written by the playable scene. The spiral
// measures obstructions on the camera-facing hemisphere in metres, including moving actors.
// Sky and translucent glows retain their original exposure. No normal or velocity prepass.
function makeCountryLens(realm) {
  const gl = realm.renderer;
  const target = new THREE.WebGLRenderTarget(2, 2, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
  });
  target.texture.name = 'Linear outdoor light';
  target.texture.colorSpace = THREE.LinearSRGBColorSpace;
  target.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType);
  const scene = new THREE.Scene(),
    lensCamera = new THREE.Camera();
  const uniforms = {
    lightImage: { value: target.texture },
    depthImage: { value: target.depthTexture },
    inverseFocal: { value: new THREE.Vector2() },
    nearFar: { value: new THREE.Vector2() },
    texel: { value: new THREE.Vector2() },
    angleStep: { value: new THREE.Vector2() },
    contactStrength: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: true,
    vertexShader: `varying vec2 st;
    void main(){st=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `uniform sampler2D lightImage,depthImage;
      uniform vec2 inverseFocal,nearFar,texel,angleStep; uniform float contactStrength; varying vec2 st;
      float eyeDepth(vec2 uv){
        float d=texture2D(depthImage,clamp(uv,texel*.5,1.-texel*.5)).r;
        return nearFar.x*nearFar.y/(nearFar.y-d*(nearFar.y-nearFar.x));
      }
      vec3 eyePoint(vec2 uv,float depth){
        return vec3((uv*2.-1.)*inverseFocal*depth,-depth);
      }
      vec3 brightSource(vec2 uv){
        vec3 c=texture2D(lightImage,uv).rgb;
        float l=dot(c,vec3(.213,.715,.072));
        return c*clamp((l-1.28)/max(l,.01),0.,.8);
      }
      void main(){
        vec3 light=texture2D(lightImage,st).rgb;
        float z=eyeDepth(st);
        vec3 p=eyePoint(st,z), n=normalize(cross(dFdx(p),dFdy(p)));
        if(z<nearFar.y*.985){
          float scale=clamp(.40+.032*z,.31,1.35);
          vec2 radius=min(vec2(.062),vec2(scale*.5)/(inverseFocal*max(z,.14)));
          float occlusion=0.;
          vec2 direction=vec2(.862,.507);
          for(int i=0;i<8;i++){
            float reach=.31+.69*float((i==1||i==2||i==5||i==7)?1:0);
            vec2 sampleUV=clamp(st+radius*direction*reach,.001,.999);
            vec3 delta=eyePoint(sampleUV,eyeDepth(sampleUV))-p;
            float d=max(.0002,length(delta));
            float horizon=clamp((dot(n,delta)-.026)/d-.105,0.,1.);
            occlusion+=horizon*(1.-smoothstep(.69,1.94,d/scale));
            direction=vec2(direction.x*angleStep.x-direction.y*angleStep.y,
                           direction.x*angleStep.y+direction.y*angleStep.x);
          }
          float contact=1.-min(.47,contactStrength*occlusion*.21)*(1.-smoothstep(27.,58.,z));
          light*=vec3(contact,contact+(1.-contact)*.042,contact+(1.-contact)*.092);
          vec2 blur=texel*2.6;
          vec3 veil=brightSource(st+blur)+brightSource(st-blur)+
                    brightSource(st+blur*vec2(-1.,1.))+brightSource(st+blur*vec2(1.,-1.));
          light+=.021*veil;
          gl_FragColor=vec4(light,1.);
          #include <tonemapping_fragment>
        }else{gl_FragColor=vec4(light,1.);}
        #include <colorspace_fragment>
      }`,
  });
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const screen = new THREE.Mesh(tri, material);
  screen.frustumCulled = false;
  scene.add(screen);
  uniforms.angleStep.value.set(Math.cos(2.39996), Math.sin(2.39996));
  return { target, scene, lensCamera, uniforms, size: new THREE.Vector2() };
}
function drawCountryFrame(realm, camera) {
  const gl = realm.renderer;
  if (
    prefs.quality === 'light' ||
    gl.getRenderTarget() ||
    !gl.capabilities.isWebGL2 ||
    !gl.extensions.has('EXT_color_buffer_float')
  ) {
    gl.render(realm.scene, camera);
    return;
  }
  const lens = (realm.countryLens ||= makeCountryLens(realm));
  const { target, uniforms, size } = lens;
  gl.getDrawingBufferSize(size);
  // Scale full-screen buffers by area on very large displays, retaining the user's chosen aspect.
  const budget = prefs.quality === 'high' ? 4.16e6 : 2.45e6;
  const ratio = Math.min(1, Math.sqrt(budget / Math.max(1, size.x * size.y)));
  const width = Math.max(1, Math.round(size.x * ratio)),
    height = Math.max(1, Math.round(size.y * ratio));
  const samples = Math.min(gl.capabilities.maxSamples, prefs.quality === 'high' ? 4 : 2);
  if (target.samples !== samples) {
    target.dispose();
    target.samples = samples;
  }
  if (target.width !== width || target.height !== height) target.setSize(width, height);
  const perspective = camera.projectionMatrix.elements;
  uniforms.nearFar.value.set(camera.near, camera.far);
  uniforms.contactStrength.value = prefs.quality === 'high' ? 1.05 : 0.91;
  uniforms.inverseFocal.value.set(1 / perspective[0], 1 / perspective[5]);
  uniforms.texel.value.set(1 / width, 1 / height);
  const auto = gl.info.autoReset;
  if (auto) {
    gl.info.reset();
    gl.info.autoReset = false;
  }
  try {
    gl.setRenderTarget(target);
    gl.render(realm.scene, camera);
    gl.setRenderTarget(null);
    gl.render(lens.scene, lens.lensCamera);
  } finally {
    gl.setRenderTarget(null);
    gl.info.autoReset = auto;
  }
}

function birchTrunkGeometry() {
  const p = [],
    uv = [],
    ix = [],
    segments = 16;
  const profile = [
    [-0.513, 1.36],
    [-0.501, 1.23],
    [-0.487, 1.06],
    [-0.465, 0.86],
    [-0.4, 0.735],
    [-0.21, 0.67],
    [0.03, 0.56],
    [0.23, 0.43],
    [0.38, 0.29],
    [0.493, 0.105],
    [0.502, 0.004],
  ];
  for (let j = 0; j < profile.length; j++) {
    const [h, r] = profile[j],
      root = Math.max(0, 1 - (h + 0.513) * 17);
    for (let k = 0; k <= segments; k++) {
      const f = k / segments,
        a = f * Math.PI * 2;
      const toe = Math.pow(0.5 + 0.5 * Math.cos(a * 5 + 0.4), 4);
      const rad = r * (1 + (0.048 + 0.021 * Math.cos(h * 8)) * Math.sin(a * 3.0 + h) + root * 0.61 * toe);
      const bend = h + 0.51;
      p.push(
        Math.cos(a) * rad + 0.073 * Math.sin(bend * 4.7) * bend,
        h,
        Math.sin(a) * rad + 0.092 * Math.sin(bend * 4.2) * bend,
      );
      uv.push(f, bend);
      if (j && k) {
        const i = j * (segments + 1) + k,
          l = i - segments - 1;
        ix.push(l - 1, i - 1, l, i - 1, i, l);
      }
    }
  }
  const g = geometry(p, uv, ix);
  g.name = 'Silver birch buttress and taper';
  return g;
}

function silverBirchBark() {
  const map = texture('silver-birch', groundSurfaceImages);
  const mat = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.027, roughness: 0.89 });
  mat.name = 'Silver birch bark';
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying float barkMetres; varying float barkTurn;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      #ifdef USE_INSTANCING
        barkMetres=(position.y+.50)*length(instanceMatrix[1].xyz);
        barkTurn=fract(dot(instanceMatrix[3].xz,vec2(.1519,.1733)));
      #else
        barkMetres=uv.y*9.; barkTurn=0.;
      #endif`,
      );
    s.fragmentShader =
      'varying float barkMetres; varying float barkTurn;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        float height=max(0.,barkMetres);
        float barkV=height<2.?mix(.006,.63,height*.5):.633+.353*(1.-abs(2.*fract((height-2.)*.19)-1.));
        vec2 stemUV=vec2(vMapUv.x+barkTurn,barkV);
        vec3 rind=texture2D(map,stemUV).rgb;
        float pores=dot(rind,vec3(.27,.56,.17));
        diffuseColor.rgb*=rind*mix(.69,1.01,smoothstep(0.,.52,height));`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        normal=perturbNormalArb(-vViewPosition,normal,vec2(dFdx(pores),dFdy(pores))*bumpScale,faceDirection);`,
        );
  };
  return mat;
}

// An impression remains behind the player for a few seconds. The last three slots follow
// nearby feet and the team, so a guard or a wagon can part the grass while the player watches.
const woodlandPress = {
  feet: { value: Array.from({ length: 9 }, () => new THREE.Vector4(0, 0, 0.5, 0)) },
  ring: 1,
  x: Infinity,
  z: Infinity,
  time: -1,
  region: null,
};
function moveWoodlandGrass(state, time) {
  const p = state.march || state,
    pool = woodlandPress,
    feet = pool.feet.value;
  const region = state.march ? 'lake' : state.dungeon || state.inside || 'tract';
  const distance = Math.hypot(p.x - pool.x, p.z - pool.z);
  const elapsed = Math.min(0.5, Math.max(0, time - pool.time));
  if (pool.region !== region || distance > 9 || time < pool.time) {
    for (const f of feet) f.w = 0;
    pool.x = p.x;
    pool.z = p.z;
    pool.ring = 1;
    pool.region = region;
  } else if (distance > 0.49) {
    feet[pool.ring].set(pool.x, pool.z, 0.55, 1);
    pool.ring = 1 + (pool.ring % 5);
    pool.x = p.x;
    pool.z = p.z;
  }
  pool.time = time;
  for (let i = 1; i <= 5; i++) feet[i].w = Math.max(0, feet[i].w - elapsed * 0.245);
  feet[0].set(p.x, p.z, state.leg === 'chair' ? 0.71 : 0.53, state.air > 0.62 ? 0 : 1);
  for (let i = 6; i < 9; i++) feet[i].w = 0;
  if (region !== 'tract') return;
  let near = 6;
  for (const a of state.actors) {
    if (a.hp <= 0 || Math.abs(a.x - p.x) > 8 || Math.abs(a.z - p.z) > 8) continue;
    feet[near++].set(a.x, a.z, 0.49, 0.84);
    if (near === 8) break;
  }
  if (state.wagon && Math.hypot(state.wagon.x - p.x, state.wagon.z - p.z) < 13) {
    const w = state.wagon;
    feet[8].set(w.x + 1.86 * Math.sin(w.angle), w.z + 1.86 * Math.cos(w.angle), 1.2, 1);
  }
}
function bendWoodlandBlades(shader) {
  shader.uniforms.grassFeet = woodlandPress.feet;
  shader.vertexShader =
    'uniform vec4 grassFeet[9];\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `
    #ifdef USE_INSTANCING
      vec2 baseXZ=instanceMatrix[3].xz;
      if(length(baseXZ-cameraPosition.xz)<12.){
        float strength=0.;
        vec2 away=vec2(0.);
        for(int printIndex=0;printIndex<9;printIndex++){
          vec4 foot=grassFeet[printIndex];
          vec2 diff=baseXZ-foot.xy;
          float dist2=dot(diff,diff);
          float bend=foot.w*(1.-smoothstep(foot.z*foot.z*.12,foot.z*foot.z+0.18,dist2));
          strength=max(strength,bend);
          away+=diff*(bend*inversesqrt(.025+dist2));
        }
        vec2 alongX=normalize(instanceMatrix[0].xz),alongZ=normalize(instanceMatrix[2].xz);
        float tip=max(0.,transformed.y);
        vec2 local=vec2(dot(away,alongX),dot(away,alongZ));
        transformed.xz+=local*min(.54,.9/(.01+length(local)))*tip;
        transformed.y-=.66*tip*strength;
      }
    #endif
    #include <project_vertex>`,
    );
}
