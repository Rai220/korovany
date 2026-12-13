'use strict';
// Distinct silhouettes, outfits and faces for the residents and their
// market keepers. The same rig follows a recruited villager into the field.
// Name, hair, skin, iris, jacket, garment type and accessories.
const valleyFaces = [
  ['Лист', 'd6bf99', 'f3c197', '786138', '246052', 'elf long sage'],
  ['Лана', 'd88935', 'ffca9f', '44986d', '579746', 'elf pony flower lady'],
  ['Финн', 'ac4427', 'f4b487', '539470', '36584a', 'elf cap feather'],
  ['Сойка', '553477', 'b06a4c', '795090', '554385', 'elf braid flower lady'],
  ['Роса', 'e7dcc8', 'edb086', '536753', '638342', 'elf bonnet apron lady elder'],
  ['Хранительница света', 'eee8d5', 'ffe1c4', '6275ab', '294fa2', 'long lady crown noble'],
  ['Грета', '713528', 'fac49c', '3a7ba0', '456991', 'bob cap glasses lady'],
  ['Тим', 'dba547', 'f4b581', '5595b2', '2a649c', 'knight spiky'],
  ['Хранитель углей', 'ded0b9', 'd49a74', 'bb8631', '782638', 'hood beard elder'],
  ['Клин', '2c2027', 'bc704f', '71452a', 'ad422a', 'spiky stubble apron'],
  ['Гул', '43292b', 'e1a479', '5a5922', '583479', 'hood moustache bell'],
  ['Марта', 'b95527', 'eea279', '689657', 'b34c25', 'lady kerchief apron curls'],
  ['Семён', '382938', 'ebad87', '965e29', 'b85a30', 'cap feather curls'],
  ['Лука', 'a39b96', 'c38c6c', '614124', '91703e', 'straw moustache elder wool'],
  ['Арина', '332630', 'f2af84', '638d84', '329386', 'long kerchief lady'],
  ['Федя', '603323', 'ecae81', '8a4a22', 'b73138', 'curls bell wool'],
  ['Ива', 'deaa57', 'ffcb97', '4e895a', '287463', 'elf hood braid flower lady'],
  ['Ратмир', '6b3320', 'e6aa89', '4381af', '234f91', 'knight beard helmet'],
  ['Брон', '30242b', 'ae6147', 'ffba21', '7a2134', 'knight mask'],
  ['Лавр', 'b3421a', 'f6ac82', '844123', 'af6431', 'hood beard curls wool bell'],
  ['Злата', '71675f', 'edbc91', '6a8391', '536347', 'wimple lady elder'],
  ['Арам', '30251f', 'c49069', '714328', '614437', 'short stubble'],
  ['Темир', '242325', 'b6754c', '433726', '752c22', 'crew beard'],
  ['Ермолай', '746151', 'e3ad86', '688057', '703824', 'hat moustache elder'],
].map(([name, hair, skin, iris, coat, style], id) => {
  const has = (key) => style.split(' ').includes(key);
  const fabric = '#' + coat;
  const palette = [
    fabric,
    shade(fabric, 0.46),
    shade(fabric, 1.54),
    '#ae793c',
    '#ffda88',
    '#522c25',
    '#a9633b',
    has('knight') ? '#829caa' : has('apron') ? '#d8c298' : shade(fabric, 1.16),
  ];
  return { id, name, hair: '#' + hair, skin: '#' + skin, iris: '#' + iris, fabric, palette, has };
});
const residentIndex = (f, j) => [0, 5, 8, 11][f] + j;
// The four outdoor patrons and the sixteen householders are distinct
// identities, including when a householder joins the player's party.
const wardrobe = [
  'priest',
  'iron',
  'ranger',
  'mystic',
  'maid',
  'widow',
  'norse',
  'legion',
  'seer',
  'forge',
  'priest',
  'maid',
  'pilgrim',
  'farmer',
  'sage',
  'ranger',
  'sage',
  'legion',
  'forge',
  'dealer',
  'maid',
  'farmer',
  'forge',
  'dealer',
];
const hairstyles = [
  'cowl',
  'braids',
  'hat',
  'cowl',
  'wimple',
  'crown',
  'braids',
  'short',
  'cowl',
  'crop',
  'cowl',
  'wimple',
  'crop',
  'straw',
  'braids',
  'short',
  'braids',
  'crop',
  'crew',
  'hat',
  'wimple',
  'short',
  'crew',
  'hat',
];
const playhouse = [];
async function prepareTroupe() {
  let index = 0;
  const run = async () => {
    while (index < window.troupe.length) {
      const i = index++,
        data = window.troupe[i],
        item = await sculptFace(data, valleyFaces[i]);
      // Templates only. Pose and morph weights live on the clones.
      playhouse[i] = item;
      window.troupe[i] = null;
      item.face.castShadow = false;
    }
  };
  await Promise.all([run(), run(), run()]);
  delete window.troupe;
}
function caps(p) {
  const t = hairstyles[p.id],
    color = copperHair[p.id],
    scalp = group(),
    trim = group(scalp),
    r = rng(788 + p.id * 97);
  const hood = ['cowl', 'wimple'].includes(t),
    veil = t === 'wimple',
    length = t === 'braids' || t === 'crown';
  const c = hood
    ? veil
      ? '#b8a489'
      : p.id === 0
        ? '#27463a'
        : p.id === 3
          ? '#39253e'
          : p.id === 8
            ? '#30272b'
            : '#40363c'
    : t === 'crew'
      ? '#362723'
      : color;
  const a = vec(),
    pts = [],
    uv = [],
    indices = [],
    hue = [];
  const count = 64,
    rows = 27;
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= count; i++) {
      const u = i / count,
        v = j / rows;
      const theta = TAU * u,
        rx = sin(theta),
        rz = cos(theta);
      const front = smooth(0.229, 0.891, rz),
        temple = smooth(0.287, 0.658, rz);
      const size = hood ? 0.119 : t === 'crew' ? 0.0767 : 0.0845;
      const bald = t === 'crew';
      const cutoff =
        (hood ? 2.967 : length ? 2.93 : bald ? 2.667 : 2.454) -
        temple * (hood ? 1.858 : length ? 2.055 : bald ? 1.253 : 1.563);
      const final = cutoff * (1 + (hood ? 0.008 : 0.016) * sin(theta * 7)) + 0.027 * front;
      const ang = final * v,
        ac = cos(ang),
        sn = sin(ang);
      const hold = sin(min(ang, 1.737)),
        hang = smooth(1.48, PI, ang);
      const wisps = hood ? 0.024 : 0.016;
      const waves = 1 + wisps * sin(theta * 14 + v * 4.1) * smooth(0, 1, v);
      const edge = (sin(theta * 17) * 0.0018 + sin(theta * 6) * 0.0013) * v * (hood ? 0.07 : 1);
      a.x = rx * size * hold * waves;
      a.y =
        0.062 +
        ac * (hood ? 0.148 : t === 'crew' ? 0.112 : 0.12) -
        hang * (hood ? 0.037 : length ? 0.107 : 0.015) +
        edge;
      a.z = (hood ? 0.144 : t === 'crew' ? 0.102 : 0.106) * hold * rz - 0.003 + (front * 0.005 + edge) * v;
      if (hood) {
        a.z += 0.0053 * front * (0.5 + sin(theta * 8)) * (0.29 + v * 0.71);
        a.x += rx * 0.065 * hang;
        a.z -= 0.034 * hang;
      }
      if (t === 'crop' || t === 'short') {
        const under = smooth(1.772, 2.51, ang);
        a.z += 0.038 * under;
        a.y += 0.059 * under;
        a.x *= 1 - 0.218 * under;
      }
      if (bald) {
        a.x = rx * size * sn * (1 + 0.067 * smooth(0.071, 0.129, 0.059 + 0.107 * ac));
        a.y = 0.059 + 0.107 * ac;
        a.z =
          rz * sn * (0.107 - 0.007 * max(0, -rz)) - 0.003 - 0.014 * smooth(0.096, 0.069, a.y) * max(0, rz);
      }
      const idx = pts.length / 3;
      pts.push(...a);
      if (bald) {
        const out = 1 - smooth(0.031, 0.064, a.z);
        const slope = p.id === 22 ? 4.47 : 3.16;
        const forehead = (0.114 - a.y) * slope + (p.id === 22 ? 0.088 : 0.108);
        const temple = 0.05 + abs(forehead - 0.05) * mix(0.56, 1, smooth(0.131, 0.106, a.y));
        // The occiput picks up only colour from the forehead, never a
        // second set of features from the lower half of the texture.
        const sample = 0.104 + 0.014 * cos(theta * 2) + 0.019 * v;
        uv.push((p.id === 22 ? 0.52 : 0.513) + a.x * slope * (1 - 0.676 * out), mix(temple, sample, out));
      } else uv.push(u, v);
      const light = new T.Color(c).multiplyScalar(0.936 + 0.244 * r() + 0.137 * sin(theta * 12 - v * 1.73));
      hue.push(...light.toArray());
      if (i && j) indices.push(idx - count - 2, idx - count - 1, idx, idx - count - 2, idx, idx - 1);
    }
  const g = sculptBase(pts, indices);
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(hue, 3));
  const mat = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: hood ? 0.861 : 0.61,
  });
  mat.onBeforeCompile = (s) => {
    s.uniforms.felt = { value: grain() };
    s.uniforms.pigments = pigments;
    s.uniforms.cover = { value: +hood };
    s.vertexShader =
      'varying vec2 weave;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nweave=uv;');
    s.fragmentShader =
      'varying vec2 weave;uniform highp sampler2DArray pigments; uniform float cover;uniform sampler2D felt;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
     #include <color_fragment>
     float noise=texture2D(felt,vec2(weave.x*2.,weave.y*.231)).g;
     float strand=sin(weave.x*2761.+.72*sin(weave.y*11.6)+.884*noise);
     float clothFiber=texture(pigments,vec3(weave*vec2(.82,.62),17.)).g;
     diffuseColor.rgb*=mix(.364+noise*.712+.167*strand,.552+1.779*clothFiber,cover);
   `
      );
  };
  const street = [];
  thinGrid(street, 0, count, rows, 2, 2);
  shareStreetShape(g, street.reverse());
  const top = new T.Mesh(g, t === 'crew' ? playhouse[p.id].face.material : mat);
  scalp.add(top);
  if (!hood) {
    const skin = [3, 18].includes(p.id) ? '#995e46' : p.id === 22 ? '#c58261' : '#be8263';
    for (const side of [-1, 1]) {
      const ear = group(trim, 0.071 * side, 0.048, 0.033);
      ear.rotation.z = -0.244 * side;
      ear.rotation.y = side * 0.283;
      clad(rock(ear, skin, 0, 0, 0, 0.012, 0.027, 0.017, 2), dye.linen);
      clad(rock(ear, shade(skin, 0.412), side * 0.008, 0.002, 0.005, 0.005, 0.017, 0.009, 1), dye.linen);
      const rim = [];
      for (let j = 0; j <= 13; j++) {
        const a = 0.06 + j * 0.339;
        rim.push([side * 0.01, 0.023 * cos(a) + 0.003, 0.014 * sin(a) - 0.001]);
        if (j > 0) clad(rod(ear, skin, rim[j - 1], rim[j], 0.0034), dye.linen);
      }
    }
  }
  const hair = new Tresses(p.id, color);
  if (t === 'crown') sunDiadem(trim);
  if (t === 'hat' || t === 'straw') travelHat(trim, hair, p, t, scalp);
  if (!hood && t !== 'crew') sweptHair(hair, p, t);
  headAccents(hair, trim, p, t, scalp);
  hair.bake(scalp);
  if (trim.children.length) {
    const baked = tailored(trim, dye.weave);
    baked.geometry.userData.shared = true;
  }
  if (hood) hoodSeam(scalp, c, pts, rows, count, p);
  return scalp;
}
function openCollar(a) {
  if (a.open) return a.open;
  const [x, z, cut, face] = castRig[a.key];
  const gorge = ['forge', 'dealer'].includes(a.key) ? 0.272 : 0.217;
  const meshes = a.meshes.map((src) => {
    const g = new T.BufferGeometry(),
      pos = src.attributes.position,
      ids = src.index.array,
      tri = [];
    for (const [k, attr] of Object.entries(src.attributes)) g.setAttribute(k, attr);
    // Press the original collar, braids and breastplate inside the new
    // neckline. Keep the source intact for the long distance silhouette.
    const fitted = pos.clone();
    const broad = ['dealer', 'forge'].includes(a.key);
    const plate = ['iron', 'norse'].includes(a.key);
    for (let j = 0; j < pos.count; j++) {
      const high = pos.getY(j) - cut,
        dx = abs(pos.getX(j) - x),
        dz = pos.getZ(j) - face;
      if (high < -0.346 || dz < -0.36 || dz > 0.212 || dx > 0.35) continue;
      const fade =
        smooth(-0.348, -0.208, high) *
        smooth(broad ? 0.361 : plate ? 0.21 : 0.294, broad ? 0.211 : plate ? 0.131 : 0.179, dx);
      if (!fade) continue;
      const cap =
        clamp(0.079 - 0.407 * high, 0.065, 0.169) *
        sqrt(max(0.04, 1 - (dx / (broad ? 0.348 : plate ? 0.221 : 0.281)) ** 2));
      if (dz > cap) fitted.setZ(j, pos.getZ(j) - fade * (dz - cap));
      if (high > -0.058) fitted.setY(j, pos.getY(j) - fade * (high + 0.058));
    }
    g.setAttribute('position', fitted);
    for (let i = 0; i < ids.length; i += 3) {
      const p = ids.subarray(i, i + 3);
      let xx = 0,
        yy = 0,
        zz = 0;
      for (const j of p) {
        xx += pos.getX(j);
        yy += pos.getY(j);
        zz += pos.getZ(j);
      }
      if (a.key === 'sage' && xx / 3 < -0.17 && zz / 3 > 0.189) continue;
      const over = yy / 3 - cut;
      const near = abs(xx / 3 - x) < gorge && abs(zz / 3 - face) < 0.31;
      if (near && over > (a.key === 'ranger' ? 0.007 : -0.013)) continue;
      if (over > -0.039 && abs(xx / 3 - x) < 0.139 && abs(zz / 3 - face) < 0.231) continue;
      if (a.key === 'forge' && over > 0.018) continue;
      if (a.key === 'farmer' && over > 0.067 && xx / 3 - x < 0.404) continue;
      if (a.key === 'pilgrim' && over > 0.008) continue;
      if (a.key === 'ranger' && over > 0.021 && zz / 3 > -0.109) continue;
      tri.push(...p);
    }
    g.setIndex(tri);
    g.userData.shared = true;
    g.boundingSphere = src.boundingSphere;
    return g;
  });
  const mat = a.mat.clone();
  mat.onBeforeCompile = (s) => {
    a.mat.onBeforeCompile(s);
    s.uniforms.tarnish = { value: grain() };
    s.vertexShader =
      'varying vec3 cloaked;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncloaked=position;');
    s.fragmentShader =
      'varying vec3 cloaked;\nuniform sampler2D tarnish;\n' +
      s.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
      #include <roughnessmap_fragment>
      vec3 spots=texture2D(tarnish,cloaked.xy*1.36+cloaked.z*.516).rgb;
      float grade=.657+.391*spots.r+.277*spots.b;
      diffuseColor.rgb*=grade;
    `
      );
  };
  return (a.open = { ...a, meshes, mat });
}
function regionalFace(rig, p) {
  const { asset, bones: b } = rig;
  const head = group(b.skull);
  const base = playhouse[p.id];
  const face = base.face.clone(),
    eyes = base.eyes.clone(),
    teeth = base.teeth.clone();
  const z = ['forge', 'dealer', 'priest', 'ranger'].includes(p.model) ? 0.026 : 0.02;
  const scale = p.has('lady') ? 1.056 : ['forge', 'dealer'].includes(p.model) ? 1.225 : 1.108;
  head.position.set(0, p.has('lady') ? 0.012 : 0.013, z);
  head.scale.setScalar(scale);
  head.add(face, eyes, teeth);
  if (!base.coif) base.coif = caps(p);
  const coiffure = base.coif.clone();
  head.add(coiffure);
  const whiskers = coiffure.getObjectByName('Борода');
  // Each new visit to an inn uses the same costume and immutable geometry.
  // The cloned nodes stay attached to the resident's own animated skeleton.
  if (!base.mantle) {
    base.mantle = group();
    wrapNeck(base.mantle, p);
  }
  const neck = base.mantle.clone();
  b.neck.add(neck);
  const bare = openCollar(asset);
  let staff, stone;
  if (asset.key === 'sage') {
    if (!base.staff) {
      base.staff = herbalStaff(p, b);
      base.staff.removeFromParent();
    }
    staff = base.staff.clone();
    b['wrist-1'].add(staff);
    stone = staff.getObjectByName('Живой камень');
  }
  const levels = wardrobeLevels(head, neck, staff);
  return {
    head,
    face,
    eyes,
    teeth,
    neck,
    staff,
    stone,
    lod(d) {
      const active = d < (lowDetail ? 10.4 : 17.74) + (head.visible ? 0.736 : -0.736);
      if (active) levels(d);
      const t = active ? bare : asset;
      if (head.visible !== active) rig.mesh.userData.detail = -1;
      head.visible = neck.visible = active;
      if (staff) staff.visible = active;
      detailOf(rig.mesh, t, d < (lowDetail ? 9.6 : 16.6) ? 0 : d < (lowDetail ? 17 : 31) ? 1 : 2, !lowDetail);
    },
    animate(v, t, speech, gaze = 0) {
      if (!head.visible) return;
      if (stone) {
        stone.rotation.y = 0.541 * t;
        stone.material.emissiveIntensity = 0.78 + 0.114 * sin(3.731 * t) + (speech?.input || 0) * 0.513;
      }
      const m = face.morphTargetInfluences;
      teeth.morphTargetInfluences[0] = m[0] = clamp(v.y * 0.849, 0, 0.927);
      if (whiskers) whiskers.morphTargetInfluences[0] = m[0];
      m[1] = v.z * 0.744;
      m[2] = (p.has('lady') ? 0.173 : 0.081) + 0.041 * sin(t * 1.43) + 0.256 * (speech?.smile || 0);
      m[3] = 0.047 + 0.186 * (speech?.stress || 0);
      m[4] = (p.has('knight') ? 0.18 : 0.034) + 0.092 * sin(1.16 * t);
      eyes.morphTargetInfluences[0] = m[5] = 1 - v.x;
      const glance = 0.057 * smooth(0.71, 0.831, t % 4.72) * (1 - smooth(1.276, 1.45, t % 4.72));
      base.gaze.set(
        clamp(gaze * 0.427 - 0.012 + 0.028 * sin(t * 1.34) + glance, -0.291, 0.291),
        0.017 * cos(t * 0.938) + 0.018
      );
    },
  };
}
function localActor(index, f, armed = false) {
  const identity = valleyFaces[index];
  return makeActor(f, armed, { ...identity, model: wardrobe[index] });
}
