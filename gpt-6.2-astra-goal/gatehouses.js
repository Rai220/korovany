'use strict';

const facadeWeather = { value: 0 };
const facadeDetail = { value: 1 };

function gatehouseMaterial(scan, tint, metres, timber = false) {
  const color = texture(scan, gatehouseScans),
    relief = texture(scan + '-normal', gatehouseScans);
  const mat = new THREE.MeshStandardMaterial({
    color: tint,
    map: color,
    normalMap: relief,
    metalness: 0,
    roughness: 0.9,
    envMapIntensity: 0.65,
  });
  mat.name = 'Measured surface / ' + scan;
  mat.onBeforeCompile = (s) => {
    s.uniforms.facadeRain = facadeWeather;
    s.uniforms.facadeDetail = facadeDetail;
    s.vertexShader =
      'varying vec3 facadePosition, facadeAxis; varying vec2 grainUV;\n' +
      s.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        mat4 beam = modelMatrix;
        #ifdef USE_INSTANCING
          beam *= instanceMatrix;
        #endif
        facadePosition=(beam*vec4(transformed,1.)).xyz;
        vec3 lengths=vec3(length(beam[0].xyz),length(beam[1].xyz),length(beam[2].xyz));
        facadeAxis=normalize(mat3(beam)*(normal/max(lengths*lengths,vec3(.0001))));
        vec3 board=position*lengths, facet=abs(normal);
        if(lengths.x>max(lengths.y,lengths.z))
          grainUV=vec2(facet.y>facet.z?board.z:board.y,board.x);
        else if(lengths.z>lengths.y)
          grainUV=vec2(facet.y>facet.x?board.x:board.y,board.z);
        else
          grainUV=vec2(facet.x>facet.z?board.z:board.x,board.y);
        grainUV+=vec2(dot(beam[3].xyz,vec3(.173,.113,.261)),beam[3].x*.231+beam[3].z*.187);`,
      );
    s.fragmentShader =
      'varying vec3 facadePosition,facadeAxis; varying vec2 grainUV; uniform float facadeRain,facadeDetail;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec3 axis=abs(normalize(facadeAxis));
        vec2 masonryUV=axis.y>.68?facadePosition.xz:(axis.x>axis.z?facadePosition.zy:facadePosition.xy);
        vec2 surfaceUV=${timber ? 'grainUV' : 'masonryUV'}/${metres.toFixed(3)};
        vec3 geometric=normalize(cross(dFdx(-vViewPosition),dFdy(-vViewPosition)));
        mat3 surfaceFrame=getTangentFrame(-vViewPosition,geometric,surfaceUV);
        vec3 viewRay=normalize(vViewPosition);
        vec2 tangentView=vec2(dot(viewRay,surfaceFrame[0]),dot(viewRay,surfaceFrame[1]));
        float range=length(vViewPosition);
        float proximity=facadeDetail*(1.-smoothstep(5.,17.,range));
        if(proximity>.01){
          vec2 slide=tangentView/max(.32,abs(dot(viewRay,geometric)))*proximity*${timber ? '.007' : '.022'};
          vec2 baseUV=surfaceUV;
          float h=texture2D(normalMap,baseUV).a;
          surfaceUV=baseUV+slide*(h-.54);
          h=texture2D(normalMap,surfaceUV).a;
          surfaceUV=baseUV+slide*(h-.54);
        }
        vec4 finish=texture2D(map,surfaceUV), detail=texture2D(normalMap,surfaceUV);
        float grainRoughness=finish.a;
        float pores=detail.b, cut=detail.a;
        float rainFilm=facadeRain*(.32+.45*axis.y+.23*(1.-cut));
        diffuseColor.rgb*=finish.rgb*(1.-rainFilm*.24)*mix(.90,1.,pores);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec2 waviness=(detail.rg*2.-1.)*${timber ? '.87' : '.95'};
        vec3 reliefNormal=normalize(vec3(waviness,sqrt(max(.015,1.-dot(waviness,waviness)))));
        normal=normalize(getTangentFrame(-vViewPosition,normal,surfaceUV)*reliefNormal);
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        roughnessFactor=clamp(.22+.73*grainRoughness-rainFilm*.39,.20,.97);`,
        )
        .replace(
          '#include <aomap_fragment>',
          `#include <aomap_fragment>
          reflectedLight.indirectDiffuse*=mix(.64,1.,pores);`,
        );
  };
  mat.customProgramCacheKey = () => 'gatehouse-' + scan;
  return mat;
}

// Stand a carved, leaded rose over the imperial entrance. Its opening passes right through the gable.
function imperialRose(realm, x, z) {
  const face = new THREE.Group(),
    y = (realm.buildHeight || 0) + 5.72;
  face.name = 'Солнечная роза ворот';
  face.position.set(x, y, z - 5);
  realm.scene.add(face);
  const center = 1.66,
    radial = 1.31;
  const gable = new THREE.Shape();
  gable.moveTo(-2.55, -0.12);
  gable.lineTo(2.55, -0.12);
  gable.lineTo(2.55, 1.8);
  gable.lineTo(0, 4.28);
  gable.lineTo(-2.55, 1.8);
  gable.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, center, radial, 0, 2 * Math.PI, true);
  gable.holes.push(hole);
  const shell = new THREE.ExtrudeGeometry(gable, {
    depth: 0.73,
    bevelEnabled: true,
    bevelThickness: 0.065,
    bevelSize: 0.057,
    bevelSegments: 2,
    curveSegments: 48,
  });
  shell.translate(0, 0, -0.38);
  const front = new THREE.Mesh(shell, realm.mat(0x969384));
  front.castShadow = front.receiveShadow = true;
  face.add(front);
  // Individual stones have sloping arrises; the thin open joints remain visible in silhouette.
  const positions = [],
    colors = [];
  function quad(a, b, c, d, shade) {
    for (const v of [a, b, d, b, c, d]) {
      positions.push(...v);
      colors.push(...shade);
    }
  }
  function moulding(ox, oy, profile, segments, divisions) {
    for (let i = 0; i < segments; i++) {
      const seam = i % divisions === 0 ? 0.003 : 0,
        next = (i + 1) % divisions === 0 ? 0.003 : 0;
      const a = (2 * Math.PI * i) / segments + seam,
        b = (2 * Math.PI * (i + 1)) / segments - next;
      const shade = 0.88 + 0.11 * Math.sin(3 + Math.floor(i / divisions) * 17.21);
      const pigment = [0.64 * shade, 0.55 * shade, 0.39 * shade];
      const pt = (r, depth, angle) => [ox + r * Math.cos(angle), oy + r * Math.sin(angle), depth];
      for (let j = 1; j < profile.length; j++) {
        const [r0, d0] = profile[j - 1],
          [r1, d1] = profile[j];
        quad(pt(r0, d0, a), pt(r1, d1, a), pt(r1, d1, b), pt(r0, d0, b), pigment);
      }
    }
  }
  moulding(
    0,
    center,
    [
      [1.215, 0.24],
      [1.24, 0.43],
      [1.31, 0.45],
      [1.35, 0.405],
      [1.41, 0.45],
      [1.46, 0.53],
      [1.55, 0.505],
      [1.57, 0.31],
    ],
    96,
    4,
  );
  moulding(
    0,
    center,
    [
      [0.205, 0.19],
      [0.214, 0.354],
      [0.25, 0.371],
      [0.285, 0.295],
      [0.285, 0.17],
    ],
    64,
    8,
  );
  for (let k = 0; k < 8; k++) {
    const a = (Math.PI * k) / 4,
      ox = 0.744 * Math.cos(a),
      oy = center + 0.744 * Math.sin(a);
    moulding(
      ox,
      oy,
      [
        [0.427, 0.185],
        [0.44, 0.299],
        [0.464, 0.335],
        [0.498, 0.29],
        [0.5, 0.18],
      ],
      36,
      36,
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const carving = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.79 }),
  );
  carving.name = 'Резной переплёт';
  carving.castShadow = carving.receiveShadow = true;
  face.add(carving);
  const glassPosition = [],
    glassColor = [];
  const palette = ['#48726d', '#d39b48', '#567b89', '#a25c3c', '#94a38a', '#e4bd75'].map(
    (c) => new THREE.Color(c),
  );
  function pane(r0, r1, a, b, index) {
    const pt = (r, t) => [r * Math.cos(t), center + r * Math.sin(t), 0.15];
    const mid = (a + b) / 2,
      narrow = r0 < 0.01 ? 0 : 0.013;
    const a0 = a + narrow,
      a1 = b - narrow,
      c = palette[index % palette.length];
    const midR = 0.5 * (r0 + r1);
    const points = [
      pt(r0, a0),
      pt(midR, a + 0.005),
      pt(r1, a + 0.01),
      pt(r1, mid),
      pt(r1, b - 0.01),
      pt(midR, b - 0.005),
      pt(r0, a1),
      pt(r0, mid),
    ];
    for (let i = 0; i < points.length; i++) {
      for (const v of [pt(midR, mid), points[i], points[(i + 1) % points.length]]) {
        glassPosition.push(...v);
        glassColor.push(c.r, c.g, c.b);
      }
    }
  }
  for (const [j, inner, outer, count] of [
    [0, 0, 0.2, 8],
    [1, 0.205, 0.54, 16],
    [2, 0.55, 0.96, 16],
    [3, 0.974, 1.26, 24],
  ]) {
    for (let i = 0; i < count; i++)
      pane(
        inner,
        outer,
        (i * 2 * Math.PI) / count,
        ((i + 1) * 2 * Math.PI) / count,
        j === 0 ? 5 : i % 4 === 0 ? 1 : (j + (i % 3)) % 6,
      );
  }
  const glazing = new THREE.BufferGeometry();
  glazing.setAttribute('position', new THREE.Float32BufferAttribute(glassPosition, 3));
  glazing.setAttribute('color', new THREE.Float32BufferAttribute(glassColor, 3));
  glazing.computeVertexNormals();
  const glass = new THREE.Mesh(
    glazing,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.19,
      metalness: 0.24,
      envMapIntensity: 0.95,
      emissive: 0x171009,
    }),
  );
  glass.name = 'Наборное стекло';
  face.add(glass);
  for (const sign of [-1, 1]) {
    realm.block(x + sign * 1.27, 8.88, z - 5, 3.66, 0.2, 1.1, 0x716e60, 0, -sign * 0.769);
    realm.block(x + sign * 2.5, 6.74, z - 5, 0.36, 2.18, 1.02, 0x716e60);
    realm.block(x + sign * 2.5, 7.81, z - 5, 0.51, 0.22, 1.13, 0x716e60);
  }
  return face;
}

function fortGallery(realm, x, z) {
  // A roofed timber passage sits on corbels above the old gate; daylight shows through its bays.
  const wallZ = z - 4.17,
    timber = 0x594431,
    worn = 0x897454,
    slate = 0x43494a;
  realm.block(x, 5.97, wallZ, 9.76, 0.27, 2.35, timber);
  for (let i = 0; i < 8; i++) {
    const xx = x - 4.48 + i * 1.28,
      end = i === 0 || i === 7;
    realm.block(xx, 5.72, wallZ, 0.26, 0.38, 2.64, worn);
    realm.block(xx, 5.27, wallZ + 0.54, 0.21, 1.53, 0.23, timber, 0, 0, -0.62);
    realm.block(xx, 6.87, wallZ + 0.96, 0.2, 1.66, 0.2, worn);
    if (end) realm.block(xx, 6.87, wallZ - 0.94, 0.2, 1.66, 0.2, worn);
    if (i === 7) continue;
    realm.block(xx + 0.64, 6.43, wallZ + 0.96, 1.18, 0.68, 0.115, worn);
    realm.block(xx + 0.64, 6.82, wallZ + 0.96, 1.34, 0.13, 0.21, timber);
    realm.block(xx + 0.64, 7.2, wallZ + 0.91, 1.34, 0.13, 0.15, timber, 0, i % 2 ? 0.47 : -0.47);
  }
  for (const side of [-1, 1]) {
    realm.block(x, 7.68, wallZ + side * 0.98, 9.64, 0.2, 0.21, timber);
    realm.block(x, 8.05, wallZ + side * 0.64, 10.12, 0.16, 1.76, slate, 0, 0, side * 0.43);
    realm.block(x + side * 4.54, 6.46, wallZ, 0.15, 0.81, 2.12, worn);
  }
  realm.block(x, 8.43, wallZ, 10.07, 0.14, 0.24, timber);
}

// The inner gate fills the mouth of the existing hall entrance. Every strap, board and jamb sits
// at a different depth so grazing light and a player walking past it reveal its construction.
function hallDoors(realm, x, z, dark) {
  const root = new THREE.Group();
  root.name = dark ? 'Кованые ворота форта' : 'Дворцовые дубовые ворота';
  root.position.set(x, realm.buildHeight || 0, z - 14.455);
  realm.scene.add(root);
  const radius = 1.83,
    spring = 2.82,
    position = [],
    uv = [];
  function face(a, b, c, d) {
    for (const p of [a, b, d, b, c, d]) {
      position.push(...p);
      uv.push(p[0], p[1]);
    }
  }
  const rise = (t) => spring + Math.sqrt(Math.max(0, radius * radius - t * t));
  for (let i = 0; i < 16; i++) {
    const a = -radius + (2 * radius * i) / 16 + 0.009,
      b = -radius + (2 * radius * (i + 1)) / 16 - 0.009;
    const front = 0.12 + 0.008 * Math.sin(i * 19.2),
      back = 0.025;
    const left = rise(a),
      right = rise(b);
    face([a, 0.045, front], [b, 0.045, front], [b, right, front], [a, left, front]);
    face([a, 0.045, back], [a, 0.045, front], [a, left, front], [a, left, back]);
    face([b, 0.045, front], [b, 0.045, back], [b, right, back], [b, right, front]);
    face([a, left, front], [b, right, front], [b, right, back], [a, left, back]);
  }
  const boards = new THREE.BufferGeometry();
  boards.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  boards.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  boards.computeVertexNormals();
  function mesh(geo, mat) {
    const o = new THREE.Mesh(geo, mat);
    o.castShadow = o.receiveShadow = true;
    root.add(o);
    return o;
  }
  mesh(boards, realm.mat(dark ? 0x594431 : 0x897454)).name = 'Створки';
  const hardware = new THREE.MeshStandardMaterial({
    color: dark ? 0x413f37 : 0x4b4438,
    metalness: 0.68,
    roughness: 0.51,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: dark ? 0x86755a : 0xb39147,
    metalness: 0.76,
    roughness: 0.38,
  });
  const stone = dark ? 0x585956 : 0x716e60;
  // Assemble one carved arch from individually bevelled voussoirs in a single draw.
  const wedges = [],
    stoneUV = [];
  for (let j = 0; j < 17; j++) {
    const a = (Math.PI * j) / 17 + 0.006,
      b = (Math.PI * (j + 1)) / 17 - 0.006;
    const inner = radius + 0.036,
      outer = radius + (j === 8 ? 0.44 : 0.31),
      depth = j === 8 ? 0.405 : 0.345;
    const pt = (r, t, zz) => [r * Math.cos(t), spring + r * Math.sin(t), zz];
    const ring = [
      [inner, 0.045],
      [inner, 0.24],
      [inner + 0.049, 0.295],
      [outer - 0.032, depth],
      [outer, depth - 0.033],
      [outer, 0.013],
    ];
    for (let k = 1; k < ring.length; k++) {
      const [r0, z0] = ring[k - 1],
        [r1, z1] = ring[k];
      for (const v of [
        pt(r0, a, z0),
        pt(r1, a, z1),
        pt(r0, b, z0),
        pt(r1, a, z1),
        pt(r1, b, z1),
        pt(r0, b, z0),
      ]) {
        wedges.push(...v);
        stoneUV.push(v[0], v[1]);
      }
    }
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute('position', new THREE.Float32BufferAttribute(wedges, 3));
  crown.setAttribute('uv', new THREE.Float32BufferAttribute(stoneUV, 2));
  crown.computeVertexNormals();
  mesh(crown, realm.mat(stone));
  const fittings = [],
    bosses = [],
    temp = new THREE.Object3D();
  for (const sign of [-1, 1]) {
    const jamb = x + sign * (radius + 0.17);
    for (let j = 0; j < 7; j++)
      realm.block(
        jamb,
        ((j + 0.5) * spring) / 7,
        z - 14.33,
        0.31 + (j === 0 ? 0.085 : 0),
        spring / 7 - 0.012,
        0.39,
        stone,
      );
    realm.block(jamb, spring - 0.08, z - 14.29, 0.46, 0.16, 0.48, stone);
    for (const [i, h] of [0.7, 1.81, 2.91].entries()) {
      const base = radius - 0.11,
        tip = 0.2 + (i === 1 ? 0.15 : 0);
      const outline = [
        [base, h - 0.11],
        [base - 0.24, h - 0.105],
        [base - 0.39, h - 0.067],
        [tip + 0.22, h - 0.045],
        [tip + 0.09, h - 0.093],
        [tip - 0.06, h],
        [tip + 0.09, h + 0.093],
        [tip + 0.22, h + 0.045],
        [base - 0.39, h + 0.067],
        [base - 0.24, h + 0.105],
        [base, h + 0.11],
      ];
      const shape = new THREE.Shape();
      outline.forEach(([xx, yy], k) => (k ? shape.lineTo(sign * xx, yy) : shape.moveTo(sign * xx, yy)));
      shape.closePath();
      const strap = new THREE.ExtrudeGeometry(shape, {
        depth: 0.028,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.009,
        bevelSegments: 1,
      });
      strap.translate(0, 0, 0.143);
      const pos = strap.getAttribute('position');
      for (let j = 0; j < pos.count; j++) fittings.push(pos.getX(j), pos.getY(j), pos.getZ(j));
      strap.dispose();
      for (const xx of [base - 0.09, base - 0.31, base - 0.65, tip + 0.19])
        bosses.push([xx * sign, h, 0.182]);
    }
    const plate = mesh(new THREE.CylinderGeometry(0.136, 0.136, 0.045, 8), hardware);
    plate.rotation.x = Math.PI / 2;
    plate.position.set(0.24 * sign, 1.38, 0.151);
    const knob = mesh(new THREE.SphereGeometry(0.06, 10, 6), brass);
    knob.position.set(0.24 * sign, 1.4, 0.222);
    const handle = mesh(new THREE.TorusGeometry(0.115, 0.025, 7, 24), brass);
    handle.position.set(0.24 * sign, 1.305, 0.24);
  }
  const flat = new THREE.BufferGeometry();
  flat.setAttribute('position', new THREE.Float32BufferAttribute(fittings, 3));
  flat.computeVertexNormals();
  mesh(flat, hardware);
  const pins = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 9, 5), brass, bosses.length);
  bosses.forEach((p, i) => {
    temp.position.fromArray(p);
    temp.scale.set(0.04, 0.04, 0.026);
    temp.updateMatrix();
    pins.setMatrixAt(i, temp.matrix);
  });
  pins.castShadow = true;
  root.add(pins);
  // Charcoal shows through the joints instead of the stone backing wall.
  const backing = new THREE.Shape();
  backing.moveTo(-radius, 0);
  backing.lineTo(radius, 0);
  backing.lineTo(radius, spring);
  backing.absarc(0, spring, radius, 0, Math.PI, false);
  backing.closePath();
  mesh(
    new THREE.ShapeGeometry(backing, 40),
    new THREE.MeshStandardMaterial({ color: 0x29221b, roughness: 1 }),
  );
  return root;
}

function leadedWindowMaterial() {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.08,
    roughness: 0.19,
    envMapIntensity: 1.25,
    emissive: 0x080907,
  });
  mat.name = 'Старинное оконное стекло';
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec2 paneCoord;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       paneCoord=(abs(normal.x)>abs(normal.z)?position.zy:position.xy)+.5;`,
      );
    s.fragmentShader =
      'varying vec2 paneCoord;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
       vec2 lozenge=vec2(2.9*paneCoord.x+2.15*paneCoord.y,2.9*paneCoord.x-2.15*paneCoord.y);
       vec2 edge=abs(fract(lozenge+.5)-.5);
       vec2 feather=clamp(fwidth(lozenge)*.74,.001,.12);
       vec2 cames=1.-smoothstep(vec2(.012)-feather,vec2(.025)+feather,edge);
       float lead=max(cames.x,cames.y);
       vec2 cell=floor(lozenge);
       float tint=fract(sin(dot(cell,vec2(12.37,51.63)))*4528.7);
       vec3 pewter=vec3(.077,.077,.064);
       vec3 glass=mix(vec3(.047,.083,.079),vec3(.14,.16,.11),tint);
       diffuseColor.rgb*=mix(glass,pewter,lead);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
       totalEmissiveRadiance *= (1.-lead)*(.67+.33*tint);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
       roughnessFactor=mix(.15+.08*tint,.68,lead);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
       vec2 curve=vec2(sin(paneCoord.y*24.+tint*4.),cos(paneCoord.x*21.+tint*7.));
       normal=normalize(normal+.029*(1.-lead)*vec3(curve,0.));`,
        );
  };
  return mat;
}

// Four slopes meet on a short ridge. The footprint fits the hall instead of intersecting the gate curtain.
function innerHallRoof(realm, x, z) {
  const width = 4.9,
    depth = 3.89,
    eave = 8.66,
    ridge = 11.7,
    shortRidge = 1.53;
  const a = [-width, eave, -depth],
    b = [width, eave, -depth],
    c = [width, eave, depth],
    d = [-width, eave, depth];
  const l = [-shortRidge, ridge, 0],
    r = [shortRidge, ridge, 0];
  const points = [a, l, b, b, l, r, b, r, c, c, r, d, d, r, l, d, l, a];
  const mesh = new THREE.Mesh(
    geometry(
      points.flat(),
      points.flatMap((v) => [v[0], v[2]]),
      points.map((_, i) => i),
    ),
    realm.mat(0x43494a),
  );
  mesh.name = 'Вальмовая кровля';
  mesh.position.set(x, realm.buildHeight || 0, z - 19);
  mesh.castShadow = mesh.receiveShadow = true;
  realm.scene.add(mesh);
  for (const sign of [-1, 1]) {
    realm.block(x, eave - 0.055, z - 19 + sign * 3.79, 9.81, 0.19, 0.23, 0x594431);
    realm.block(x + sign * 4.78, eave - 0.055, z - 19, 0.25, 0.19, 7.62, 0x594431);
    for (let i = -4; i <= 4; i++)
      realm.block(x + i, eave - 0.18, z - 19 + sign * 3.6, 0.13, 0.22, 0.63, 0x897454);
  }
}
