'use strict';
// One texture array keeps mipmaps inside their own material. The source
// artwork is local even under file://. Preserve each settlement's palette.
const pigments = { value: null },
  paintDetail = { value: 1 };
const inlay = {
  wood: 1,
  sandstone: 2,
  clay: 3,
  grass: 4,
  cliff: 5,
  marble: 6,
  path: 7,
  bark: 8,
  weave: 9,
  beam: 10,
};
const reliefMap = { value: null };
const textureLayers = [
  'medieval_wood',
  'old_stone_wall',
  'roof_slates_02',
  'grass_ground',
  'rock_face_04',
  'slate_floor_03',
  'brown_mud_rocks_01',
  'pine_bark',
  'brown_leather',
  'mossy_rock',
  'grass_path_3',
  'forest_ground_04',
  'dark_rock_02',
  'rusty_metal_03',
  'mossy_stone_wall',
  'brown_mud_dry',
  'metal_plate_02',
  'poly_wool_herringbone',
  'rough_linen',
  'fabric_leather_01',
];
async function textureStack(suffix, res, srgb) {
  const tile = canvas(res, res),
    ctx = tile.getContext('2d', { willReadFrequently: true });
  // Tangent-space normals live on the positive hemisphere. Store XY only.
  const channels = srgb ? 4 : 2;
  const bytes = new Uint8Array(channels * res * res * textureLayers.length);
  let next = 0;
  const load = async () => {
    while (next < textureLayers.length) {
      const i = next++,
        k = textureLayers[i] + '.' + suffix;
      const img = new Image();
      img.src = 'data:image/webp;base64,' + window.strata[k];
      await img.decode();
      ctx.drawImage(img, 0, 0, res, res);
      const data = ctx.getImageData(0, 0, res, res).data;
      if (srgb) bytes.set(data, res * res * 4 * i);
      else
        for (let a = 0, b = i * res * res * 2; a < data.length; a += 4) {
          bytes[b++] = data[a];
          bytes[b++] = data[a + 1];
        }
      img.removeAttribute('src');
    }
  };
  await Promise.all([load(), load()]);
  const t = new T.DataArrayTexture(bytes, res, res, textureLayers.length);
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  else t.format = T.RGFormat;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2;
  t.needsUpdate = true;
  return t;
}
const materialBudget = {
  tier: -1,
  loading: false,
  queued: false,
  desired() {
    return budget.lean ? 0 : lowDetail ? 1 : 2;
  },
  async load() {
    if (this.loading) {
      this.queued = true;
      return;
    }
    const tier = this.desired();
    if (tier === this.tier) return;
    this.loading = true;
    try {
      const sizes = [
        [256, 160],
        [384, 256],
        [640, 512],
      ][tier];
      const [albedo, normal] = await Promise.all([
        textureStack('Diffuse', sizes[0], true),
        textureStack('nor_gl', sizes[1], false),
      ]);
      const old = [pigments.value, reliefMap.value];
      pigments.value = albedo;
      reliefMap.value = normal;
      this.tier = tier;
      for (const t of old) t?.dispose();
      displayClock.invalidate();
    } finally {
      this.loading = false;
      if (this.queued) {
        this.queued = false;
        this.request();
      }
    }
  },
  request() {
    clearTimeout(this.timer);
    // A quick trip through settings should never reallocate the atlas.
    if (this.loading) this.queued = true;
    else if (this.desired() !== this.tier)
      this.timer = setTimeout(() => this.load().catch((e) => console.warn(e)), 680);
  },
};
function preparePaint() {
  return materialBudget.load();
}
const swatchGLSL = `
  uniform highp sampler2DArray pigments;
  uniform highp sampler2DArray fineNormal;
  uniform float paintDetail;
  vec3 albedo(vec2 p, float index){
    return texture(pigments,vec3(p,index)).rgb;
  }
  vec3 facet(vec2 p,float index){
    vec2 xy=texture(fineNormal,vec3(p,index)).rg*2.-1.;
    return vec3(xy,sqrt(max(.002,1.-dot(xy,xy))));
  }
  vec3 mappedNormal(vec3 raw, vec2 uv, vec3 tangentSample, vec3 location) {
    vec3 a=dFdx(location),b=dFdy(location);
    vec2 u=dFdx(uv),v=dFdy(uv);
    vec3 x=cross(b,raw),y=cross(raw,a);
    vec3 t=x*u.x+y*v.x,bit=x*u.y+y*v.y;
    float fix=inversesqrt(max(.00000000001,max(dot(t,t),dot(bit,bit))));
    return normalize(raw*max(.38,tangentSample.z)+(t*tangentSample.x+bit*tangentSample.y)*fix);
  }
`;
const craftMat = new T.MeshStandardMaterial({
  vertexColors: true,
  flatShading: true,
  side: T.DoubleSide,
  roughness: 0.819,
});
craftMat.onBeforeCompile = (shader) => {
  vertexMat.onBeforeCompile(shader);
  shader.uniforms.pigments = pigments;
  shader.uniforms.fineNormal = reliefMap;
  shader.uniforms.paintDetail = paintDetail;
  shader.uniforms.dampness = climate.rain;
  shader.vertexShader =
    'attribute float finishCode; varying vec3 vCraft; flat varying float vFinish;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvCraft=position;vFinish=finishCode;'
    );
  shader.fragmentShader =
    swatchGLSL +
    'varying vec3 vCraft; flat varying float vFinish; uniform float dampness;\n' +
    shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    float show=paintDetail*step(.5,vFinish);
    vec3 absN=abs(normalize(cross(dFdx(vCraft),dFdy(vCraft))));
    vec2 uvDetail=absN.y>.72?vCraft.xz:vec2(absN.x>absN.z?vCraft.z:vCraft.x,-vCraft.y);
    float layer=max(0.,vFinish-1.);
    vec3 tint=diffuseColor.rgb;
    float contrast=.646;
    if(vFinish==1.||vFinish==10.){
      layer=0.;
      uvDetail=(vFinish==10.?uvDetail:uvDetail.yx)*vec2(.326,.317);
    }else if(vFinish==2.){
      uvDetail*=vec2(.275,.339);
      contrast=.695;
    }else if(vFinish==3.){
      uvDetail=vec2(absN.x>absN.z?vCraft.z:vCraft.x,-vCraft.y)*vec2(.227,.271);
    }else if(vFinish==5.){uvDetail*=.218;}
    else if(vFinish==6.){uvDetail*=.321;contrast=.441;}
    else if(vFinish==8.){uvDetail*=vec2(1.43,.469);contrast=.817;}
    else if(vFinish==9.){uvDetail*=1.271;contrast=.41;}
    else uvDetail*=.455;
    vec3 materialColor=albedo(uvDetail,layer);
    float v=dot(materialColor,vec3(.269,.657,.074));
    float brightness=layer==8.?13.:layer==7.?9.:layer==5.?6.67:layer==3.?4.62:4.93;
    vec3 varied=(materialColor*.483+v*.517)*brightness;
    vec3 aged=tint*mix(vec3(.94),clamp(varied,vec3(.053),vec3(2.52)),.929)+materialColor*.186;
    float distFade=1.-smoothstep(35.,98.,length(vViewPosition));
    diffuseColor.rgb=mix(tint*.918,mix(aged,materialColor*.942,contrast*.376)*.836,show*distFade);
    vec3 bump=facet(uvDetail,layer);
    bump.xy*=show*distFade*.827;
   `
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
      #include <normal_fragment_maps>
      normal=mappedNormal(normal,uvDetail,bump,-vViewPosition);
   `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(.884-.25*v-.29*dampness,.313,.96);
   `
      );
};

// Explicit assignments take precedence. Only large structural pieces need
// inferred finishes, trim and fittings retain their crisp painted colours.
function clad(o, finish) {
  o.userData.finish = finish;
  return o;
}
function bakeCraft(p, defaults = 'town') {
  p.traverse((o) => {
    if (!o.isMesh || o.userData.finish != null) return;
    const s = o.scale,
      c = o.material.color;
    const height = abs(s.y),
      length = max(abs(s.x), abs(s.z)),
      thin = min(abs(s.x), abs(s.z));
    const major = max(height, length);
    if (defaults === 'tree') {
      clad(o, inlay.bark);
      return;
    }
    if (defaults === 'outcrop') {
      clad(o, inlay.cliff);
      return;
    }
    const type = o.geometry.type;
    if (major < 0.699 && type !== 'BufferGeometry') return;
    if (type === 'DodecahedronGeometry' && major > 0.83) {
      if (c.r >= c.g * 0.54 && c.r <= c.g * 1.73) clad(o, inlay.cliff);
      return;
    }
    if (type !== 'CylinderGeometry' && type !== 'BoxGeometry') return;
    const reddish = c.r > c.g * 1.43 && c.g > c.b * 1.32;
    if (defaults === 'town' || defaults === 'cabin' || defaults === 'wharf') {
      if (reddish && c.r < 0.798 && min(0.12 + thin, major) > 0.13) {
        clad(o, height > length * 1.17 ? inlay.beam : inlay.wood);
      }
    } else if (defaults === 'hall') {
      if (major < 1.26 || c.g < c.r * 0.336 || c.b < c.r * 0.139) return;
      const slab = height < 0.71;
      clad(o, slab || type === 'CylinderGeometry' ? inlay.marble : inlay.sandstone);
    } else if (defaults === 'vault') {
      if (major < 1.36 || c.r > 0.71) return;
      if (reddish && type === 'CylinderGeometry') clad(o, inlay.bark);
      else clad(o, height < 0.69 ? inlay.marble : inlay.sandstone);
    }
  });
  return bake(p, craftMat);
}
