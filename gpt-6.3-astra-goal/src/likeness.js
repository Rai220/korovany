'use strict';
// A separate surface, anchored to the original head. The VRM still drives
// expression timing, eye line, blink, speech envelope, neck and hair physics.
async function faceData(data, Type, divisor = 1) {
  const packed = unitsToBytes(data);
  const b = await new Response(
    new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'))
  ).arrayBuffer();
  const a = new Type(b);
  return divisor === 1 ? a : Float32Array.from(a, (v) => v / divisor);
}
function flesh(map, identity) {
  const skin = new T.MeshStandardMaterial({ map, roughness: 0.667, metalness: 0.015, side: T.DoubleSide });
  skin.onBeforeCompile = (s) => {
    s.uniforms.wetCheek = climate.rain;
    s.uniforms.shaven = { value: identity && hairstyles[identity.id] === 'crew' ? 1 : 0 };
    s.uniforms.portraitKey = studioLight;
    s.uniforms.pores = { value: grain() };
    s.vertexShader =
      'varying vec3 skinRest;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n skinRest=position;');
    s.fragmentShader =
      'uniform sampler2D pores; uniform float wetCheek,portraitKey,shaven; varying vec3 skinRest;\n' +
      s.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
       #include <roughnessmap_fragment>
       float rear=shaven*(1.-smoothstep(.02,.075,skinRest.z));
       vec2 coords=vec2(skinRest.x+1.103*skinRest.z,skinRest.y)*9.731;
       float spots=texture2D(pores,coords).g;
       float tiny=texture2D(pores,coords*2.46).g;
       vec3 oxblood=diffuseColor.rgb*vec3(.482,.437,.4);
       diffuseColor.rgb=mix(diffuseColor.rgb,oxblood*(.314+.906*spots+.666*tiny),rear);
       float d=dot(diffuseColor.rgb,vec3(.29,.61,.1));
       roughnessFactor=.696-.132*smoothstep(.24,.49,d)-.193*wetCheek;
       diffuseColor.rgb*=vec3(1.039,1.033,1.027);
     `
        )
        .replace(
          '#include <opaque_fragment>',
          `
       float edging=1.-max(.0,dot(normalize(vViewPosition),normal));
       outgoingLight+=diffuseColor.rgb*vec3(.16,.061,.048)*edging;
       outgoingLight+=diffuseColor.rgb*vec3(.095,.042,.035);
       float shade=smoothstep(.071,.136,skinRest.y)+.427*smoothstep(.051,.078,abs(skinRest.x));
       shade*=1.-.813*shaven;
       outgoingLight*=1.-.515*min(1.,shade);
       // A large soft key, reflected fill and a warm edge, all in camera
       // coordinates. Preserve local sunlight and the colour of the room.
       vec3 v=normalize(vViewPosition);
       vec3 l=normalize(vec3(-.691,.618,.647));
       float key=max(.0,.886*dot(normal,l)+.114);
       float back=smoothstep(.17,.944,dot(normal,normalize(vec3(.884,.323,-.199))));
       float falloff=1.-.6*min(1.,shade);
       vec3 scatter=vec3(1.,.862,.782)*(.164+.826*key)+vec3(.072,.093,.128)*(1.-key);
       vec3 gloss=vec3(.047,.034,.027)*pow(max(0.,dot(normal,normalize(l+v))),41.);
       vec3 portrait=outgoingLight*.697+(diffuseColor.rgb*scatter+gloss)*falloff;
       portrait+=back*vec3(.18,.103,.059)*smoothstep(.004,.082,d);
       outgoingLight=mix(outgoingLight,portrait,portraitKey);
       
       #include <opaque_fragment>
     `
        );
  };
  return skin;
}
function sculptBase(position, index) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setIndex(new T.Uint16BufferAttribute(index, 1));
  g.computeVertexNormals();
  g.userData.shared = true;
  return g;
}
function reliefTargets(g, shapes) {
  g.morphTargetsRelative = true;
  const p = g.attributes.position,
    src = g.attributes.normal.array;
  g.morphAttributes.position = [];
  g.morphAttributes.normal = [];
  for (const shape of shapes) {
    const a = new T.Float32BufferAttribute(shape, 3);
    const tmp = new T.BufferGeometry().setIndex(g.index);
    const next = Float32Array.from(p.array, (v, i) => v + shape[i]);
    tmp.setAttribute('position', new T.BufferAttribute(next, 3));
    tmp.computeVertexNormals();
    const n = tmp.attributes.normal;
    for (let j = 0; j < n.array.length; j++) n.array[j] -= src[j];
    g.morphAttributes.position.push(a);
    g.morphAttributes.normal.push(n);
  }
}
function corneas(g, layout, gaze, identity) {
  const P = g.attributes.position,
    B = g.morphAttributes.position[5];
  const position = [],
    blink = [],
    iris = [],
    uv = [],
    tris = [];
  for (let i = 0; i < 2; i++) {
    const [cx, cy, cz] = layout.centres[i],
      [up, down] = layout.eyes[i];
    const top = up.map((k) => vec().fromBufferAttribute(P, k));
    const bottom = down.map((k) => vec().fromBufferAttribute(P, k));
    const blinks = up.map((k) => vec().fromBufferAttribute(B, k).add(vec().fromBufferAttribute(P, k)));
    for (let j = 0; j < 9; j++) {
      const a = top[j],
        b = bottom[j];
      for (let k = 0; k <= 6; k++) {
        const v = k / 6;
        const spot = a.clone().lerp(b, v);
        const x = spot.x - cx,
          y = spot.y - cy;
        const r = 1 - (x / 0.01765) ** 2 - (y / 0.01672) ** 2;
        spot.z = cz + 0.014232 * sqrt(max(0.014, r));
        const delta = blinks[j].clone().sub(spot);
        const index = position.length / 3;
        position.push(...spot);
        blink.push(...delta);
        iris.push(x / 0.00653 + Math.sign(cx) * 0.054, y / 0.00647);
        uv.push(j / 8, v);
        if (j && k) tris.push(index - 8, index - 7, index, index - 8, index, index - 1);
      }
    }
  }
  const eye = sculptBase(position, tris);
  eye.setAttribute('iris', new T.Float32BufferAttribute(iris, 2));
  eye.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  eye.morphTargetsRelative = true;
  eye.morphAttributes.position = [new T.Float32BufferAttribute(blink, 3)];
  const mat = new T.MeshStandardMaterial({ roughness: 0.157, metalness: 0.11, side: T.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.eyeTarget = { value: gaze };
    s.uniforms.tinge = { value: new T.Color(identity?.iris || '#945c34') };
    s.uniforms.portraitKey = studioLight;
    s.vertexShader =
      'attribute vec2 iris; varying vec2 pupil, cover;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npupil=iris;cover=uv;');
    s.fragmentShader =
      'uniform vec2 eyeTarget; uniform vec3 tinge; uniform float portraitKey; varying vec2 pupil,cover;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 q=pupil-eyeTarget;
      float d=length(q);
      float r=atan(q.y,q.x);
      float fibres=.204*cos(23.*r+2.*d)+.134*sin(49.*r+3.*d)+.121*cos(97.*r-7.*d);
      vec3 tint=mix(vec3(.996,.897,.725),tinge/max(.002,dot(tinge,vec3(.294,.621,.085))),.414);
      vec3 pigment=mix(vec3(.013,.011,.009),tint*.136,clamp(.517+fibres-.204*q.y,0.,1.));
      pigment+=vec3(.065,.038,.018)*(1.-smoothstep(.414,.719,d));
      pigment*=smoothstep(.398,.586,d)*(1.-smoothstep(.707,1.026,d))+.043;
      float centre=smoothstep(.027,.342,cover.x)*(1.-smoothstep(.682,.972,cover.x));
      vec3 sclera=mix(vec3(.134,.063,.052),vec3(.305,.278,.251),centre);
      sclera*=.646+.354*sin(3.14*cover.x);
      diffuseColor.rgb=mix(pigment,sclera,smoothstep(.921,1.117,d));
      diffuseColor.rgb*=.32+.68*smoothstep(.0,.412,cover.y);
      float window=1.-smoothstep(.04,.216,length(q-vec2(-.242,.268)));
     `
        )
        .replace(
          '#include <opaque_fragment>',
          `
       outgoingLight+=.108*portraitKey*diffuseColor.rgb;
       outgoingLight+=vec3(1.116,1.093,.986)*window;
       outgoingLight*=.415+.585*smoothstep(.013,.406,cover.y);
       outgoingLight*=.716+.284*(1.-smoothstep(.909,1.,cover.y));
       outgoingLight+=vec3(.154,.16,.161)*smoothstep(.971,1.,cover.y)*centre;
       outgoingLight+=vec3(.341,.318,.263)*(1.-smoothstep(.016,.098,length(q-vec2(.243,.338))));
       #include <opaque_fragment>
     `
        );
  };
  return new T.Mesh(eye, mat);
}
function palate(g, layout) {
  // Recessed gum, teeth and shaded oral cavity follow the same jaw weights.
  const u = layout.lips[0],
    d = layout.lips[1];
  const points = [],
    offsets = [],
    colors = [],
    tris = [];
  for (let j = 0; j < u.length; j++) {
    const a = vec().fromBufferAttribute(g.attributes.position, u[j]),
      b = vec().fromBufferAttribute(g.attributes.position, d[j]);
    const A = vec().fromBufferAttribute(g.morphAttributes.position[0], u[j]),
      B = vec().fromBufferAttribute(g.morphAttributes.position[0], d[j]);
    const rows = [0, 0.08, 0.215, 0.276, 0.523, 0.812, 1];
    for (let k = 0; k < rows.length; k++) {
      const v = rows[k],
        n = points.length / 3;
      const p = a.clone().lerp(b, v),
        shift = A.clone().lerp(B, v);
      p.z -= 0.00012 + 0.0027 * sin(PI * v);
      points.push(...p);
      offsets.push(...shift);
      const col = new T.Color(
        ['#44151a', '#c4ad8f', '#bcab93', '#2f0e0d', '#1e070c', '#632932', '#4c1c21'][k]
      );
      col.multiplyScalar(0.14 + 0.53 * sin((j * PI) / (u.length - 1)));
      colors.push(...col.toArray());
      if (j && k) tris.push(n - 8, n - 7, n, n - 8, n, n - 1);
    }
  }
  const m = sculptBase(points, tris);
  m.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  m.morphTargetsRelative = true;
  m.morphAttributes.position = [new T.Float32BufferAttribute(offsets, 3)];
  return new T.Mesh(m, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
}
async function sculptFace(layout, identity) {
  const [p, uv, idx, morphs, tex] = await Promise.all([
    faceData(layout.p, Int16Array, 100000),
    faceData(layout.uv, Uint16Array, 65535),
    faceData(layout.tri, Uint16Array),
    Promise.all(layout.morphs.map((v) => faceData(v, Int16Array, 200000))),
    surfaceImage(layout.map),
  ]);

  if (identity) {
    // The deepest part of the scanned nose projects above the brow ridge.
    // Keep its contour while easing the projection of the tip in profile.
    for (let j = 0; j < p.length; j += 3) {
      const y = p[j + 1],
        z = p[j + 2];
      if (hairstyles[identity.id] === 'crew') {
        const cap = smooth(0.115, 0.147, y);
        p[j + 1] -= 0.017 * cap;
        p[j + 2] -= 0.004 * cap;
        const rear = smooth(0.024, -0.047, z);
        p[j] *= 1 - 0.234 * rear;
        p[j + 1] += 0.013 * smooth(0.039, -0.006, y) * rear;
      }
      p[j + 2] -= 0.006 * smooth(0.105, 0.126, z) * smooth(-0.006, 0.024, y) * smooth(0.072, 0.044, y);
    }
  }
  const g = sculptBase(p, idx),
    skin = flesh(tex, identity);
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  reliefTargets(g, morphs);
  const head = group();
  const face = new T.Mesh(g, skin);
  face.name = 'Риззи';
  face.castShadow = true;
  face.receiveShadow = true;
  const gaze = new T.Vector2(),
    eyes = corneas(g, layout, gaze, identity),
    teeth = palate(g, layout);
  head.add(face, eyes, teeth);
  return { head, face, eyes, teeth, gaze };
}
async function bindLikeness(h) {
  const a = h.avatar;
  const { head, face, eyes, teeth, gaze } = await sculptFace(window.likeness);
  delete window.likeness;
  const glance = vec();
  a.vrm.humanoid.getRawBoneNode('head').add(head);
  head.rotation.y = PI;
  const skulls = [];
  a.vrm.scene.traverse((o) => {
    if (/^Facebaked/.test(o.name)) {
      o.visible = false;
      skulls.push(o);
    }
    if (o.name === 'Bodybaked_5' || o.name === 'Bodybaked_4') o.visible = false;
  });
  const state = (h.likeness = { head, face, eyes, teeth, gaze, skulls });
  state.apply = () => {
    const f = a.face,
      get = (k) => f[k] || 0;
    const blink = clamp((a.vrm.expressionManager.getValue('blink') || 0) + 0.4 * get('happy'), 0, 1);
    const say = min(
      1,
      1.29 * get('aa') + 0.52 * get('ih') + 0.82 * get('ou') + 0.56 * get('ee') + 1.187 * get('oh')
    );
    const m = face.morphTargetInfluences;
    m[0] = teeth.morphTargetInfluences[0] = say;
    m[1] = get('ou') + 0.81 * get('oh') - 0.46 * get('ee');
    m[2] =
      0.178 * get('Smile') +
      0.314 * get('Warm') +
      0.621 * get('Smirk') +
      0.842 * get('Grin') +
      0.624 * get('happy') -
      0.54 * get('sad');
    m[3] = 0.77 * get('Surprised') + 0.29 * get('sad') + 0.16 * get('Smirk');
    m[4] = 0.533 * get('Focus') + 0.65 * get('angry') + 0.127 * get('Seriously');
    m[5] = eyes.morphTargetInfluences[0] = blink;
    head.worldToLocal(glance.copy(a.lookTarget.position));
    const target = max(0.411, glance.z);
    gaze.set(
      clamp((glance.x / target) * 0.95, -0.381, 0.381),
      0.037 + clamp(((glance.y - 0.067) / target) * 0.83, -0.192, 0.138)
    );
  };
}
