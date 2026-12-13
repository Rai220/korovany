'use strict';
// Materials for the direct, single-pass renderer. A world swaps complete
// programs once on a quality change. The full renderer keeps its own shaders.
// Uniform objects for weather, water and lighting are shared with the full pass.
function lightSky(material) {
  return new T.ShaderMaterial({
    uniforms: material.uniforms,
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec2 panorama;
      varying vec3 skyRay;
      varying float horizon;
      uniform float skyTime;
      void main(){
        // The sphere's original longitude already unwraps at the seam.
        float v=max(.519,uv.y+.012);
        panorama=vec2(uv.x+.211+skyTime*.000131*smoothstep(.22,.48,v),v);
        skyRay=normalize(position);
        horizon=smoothstep(-.06,.081,skyRay.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 panorama;
      varying vec3 skyRay;
      varying float horizon;
      uniform float clouds,daylight,dusk,flash;
      uniform vec3 sunDir,mist;
      uniform sampler2D art;
      void main(){
        float spot=dot(skyRay,sunDir),z=panorama.y;
        vec3 c=texture2D(art,panorama).rgb;
        c=mix(c,vec3(.022,.201,.693),.121+.879*smoothstep(.919,1.,z));
        c=mix(vec3(.005,.011,.052)+c*vec3(.042,.078,.183),c,daylight);
        c=mix(c,vec3(1.26,.373,.168),dusk*(1.-smoothstep(.04,.78,skyRay.y))*(.412+.43*max(0.,spot)));
        c=mix(c,vec3(.129,.211,.30)*(.22+.78*daylight),clouds*.77);
        c=mix(mist,c,horizon);
        c+=(1.-clouds)*vec3(1.,.87,.44)*(.38*smoothstep(.931,1.,spot)+.85*smoothstep(.996,.999,spot));
        c+=(1.-daylight)*vec3(.47,.78,1.)*smoothstep(.994,.999,-spot);
        c+=flash*vec3(.607,.831,.947);
        gl_FragColor=vec4(sqrt(max(c,0.)),1.);
      }`,
  });
}

function lightSurface(texture = null, card = false, trunk = false) {
  const tree = !!texture || trunk;
  const canopy = !!texture;
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexColors: !card,
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      day: climate.light,
      rain: climate.rain,
      sun: climate.sun,
      t: climate.time,
      pulse: climate.flash,
      gust: climate.wind,
      image: { value: texture },
      forestBands,
      sightCentre,
    },
    defines: card ? { LEAVES: 1, DISTANT_CROWN: 1 } : canopy ? { LEAVES: 1 } : {},
    vertexShader:
      (tree ? foliageVertex : '') +
      `
      uniform float day,rain,t,pulse,gust;
      uniform vec3 sun;
      varying vec3 lit;
      varying vec2 texCoord;
      #include <fog_pars_vertex>
      void main(){
        vec3 pt=position;
        vec3 n=normal;
        #ifdef USE_INSTANCING
          pt=(instanceMatrix*vec4(pt,1.)).xyz;
          n=mat3(instanceMatrix)*n;
        #endif
        vec3 albedo=vec3(1.);
        #ifdef USE_COLOR
          albedo=color;
        #endif
        #ifdef LEAVES
          pt.x+=gust*.138*sin(.93*pt.z+.62*pt.x-t*1.6)*smoothstep(1.8,5.,position.y);
          texCoord=uv;
          float sunlight=.438+.754*max(0.,sun.y);
        #else
          n=normalize(mat3(modelMatrix)*n);
          float sunlight=.333+.177*n.y+.78*max(dot(n,sun),0.);
        #endif
        vec3 light=mix(vec3(.135,.22,.43),vec3(1.26,1.257,1.187)*sunlight,day);
        light*=mix(vec3(1.),vec3(.598,.701,.83),rain);
        lit=albedo*(light+pulse*1.35);
        #ifndef LEAVES
          lit+=vec3(1.,.421,.097)*(1.-day)*step(.984,albedo.r)*step(.262,albedo.g)*(1.-step(.159,albedo.b));
          lit=sqrt(max(lit,0.));
        #endif
        ${tree ? 'portraitDistance((modelMatrix*vec4(pt,1.)).xyz);' : ''}
        vec4 mvPosition=modelViewMatrix*vec4(pt,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:
      (tree ? foliageFragment : '') +
      `
      varying vec3 lit;
      varying vec2 texCoord;
      uniform sampler2D image;
      #include <fog_pars_fragment>
      void main(){
        #ifdef LEAVES
          vec4 leaf=texture2D(image,texCoord);
          if(leaf.a<.39)discard;
          vec3 tone=sqrt(leaf.rgb*lit);
        #else
          vec3 tone=lit;
        #endif
        ${tree ? 'woodlandMask();' : ''}
        gl_FragColor=vec4(tone,1.);
        #include <fog_fragment>
      }`,
  });
}
function quickTimber(age) {
  const m = lightSurface();
  m.uniforms.burnTime = age;
  m.vertexShader =
    'uniform float burnTime;\n' +
    m.vertexShader.replace(
      'lit=sqrt(max(lit,0.));',
      `
   vec3 q=(modelMatrix*vec4(pt,1.)).xyz-vec3(${hayloft.x + 1.62},${hayloft.y + 6.35},${hayloft.z - 0.72});
   float heat=burnTime*2.73-length(q*vec3(.83,1.22,.52))*.86+.42*sin(6.*q.x+q.y);
   float ash=smoothstep(-.57,1.5,heat);
   lit*=1.-.858*ash;
   lit+=vec3(1.,.143,.016)*(1.-smoothstep(.08,1.73,abs(heat)))*smoothstep(-.01,.31,burnTime);
   lit+=vec3(.367,.053,.011)*(1.-smoothstep(4.,18.,burnTime))*ash;
   lit=sqrt(max(lit,0.));`
    );
  return m;
}
function setFieldQuality(w, low) {
  if (!!w.lowPass === low) return;
  if (!w.qualityObjects) {
    const table = (w.qualityObjects = []),
      variants = (w.qualityMaterials = new Map());
    const stone = lightSurface();
    w.root.traverse((o) => {
      if (!o.isMesh) return;
      const mat = o.material;
      let cheap = variants.get(mat);
      if (!cheap) {
        if (mat === craftMat || mat.userData?.court) cheap = stone;
        else if (softwareGraphics && mat.userData?.timber) cheap = quickTimber(w.barn.age);
        else if (mat.userData?.trunk) cheap = lightSurface(null, false, true);
        else if (mat.userData?.canopy) cheap = lightSurface(mat.map, mat.userData.card);
        else if (o === w.dome) cheap = lightSky(mat);
        else if (mat.userData?.river) cheap = budgetWater(mat);
        else if (mat.userData?.summit) cheap = budgetMountain(mat);
        else return;
        variants.set(mat, cheap);
      }
      table.push([o, mat, cheap]);
    });
  }
  for (const [mesh, full, lite] of w.qualityObjects) mesh.material = low ? lite : full;
  w.lowPass = low;
}

// On software WebGL a dense fragment path is the dominant cost, even
// for distant slopes. Interpolate a shaded version of the same silhouette.
function budgetMountain(original) {
  return new T.ShaderMaterial({
    uniforms: original.uniforms,
    side: T.DoubleSide,
    vertexShader: `
    varying vec3 tint;
    uniform float day,dusk,cloud,sheet,humidity,valleyMist,boundary;
    uniform vec3 sun,mist;
    void main(){
      vec3 n=normalize(normal);
      float high=smoothstep(52.,103.,position.y);
      float q=step(.11,n.y)*smoothstep(.731,1.423,high+.627*n.y);
      vec3 rock=mix(vec3(.078,.082,.096),vec3(.683,.731,.784),q);
      float key=max(0.,dot(sun,n))*(1.-cloud*.83);
      vec3 c=rock*mix(vec3(.089,.147,.261),vec3(.324,.419,.562)+vec3(1.4,1.-.437*dusk,.816-.418*dusk)*key,day);
      float falloff=mix(1.22,.483,smoothstep(27.,126.,position.y));
      float haze=1.-exp(-length(cameraPosition-position)*(.0037+cloud*.0042+humidity*.023)*falloff);
      float edge=smoothstep(0.,102.,max(abs(position.x),abs(position.z))-boundary);
      float z=max(0.,-(viewMatrix*vec4(position,1.)).z);
      haze=mix(1.-exp(-z*z*valleyMist*valleyMist),haze,edge);
      tint=sqrt(max(vec3(.0),mix(c,mist,haze)+sheet*.613));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}`,
  });
}
function budgetTurf() {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    uniforms: {
      day: climate.light,
      wind: climate.wind,
      t: climate.time,
      rain: climate.rain,
      ...pressed,
      atlas: { value: botany.field },
    },
    vertexShader:
      foldBlades +
      `
    varying vec3 tone;varying vec2 st;
    uniform float day,rain,t,wind;
    attribute float flex;attribute vec3 anchor;
    void main(){
      st=uv;
      vec3 q=position;
      float dist=length(q-cameraPosition);
      q.x+=flex*(.047+wind*.255*sin(t*3.46+position.z*1.13+position.x*.73));
      q=mix(q,anchor,smoothstep(11.,19.,dist));
      if(bends>0||scar.z>.001)q=underfoot(q,anchor);
      tone=sqrt(color*mix(vec3(.084,.127,.233),vec3(1.25,1.32,1.14),day)*(1.-rain*.417));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
    }`,
    fragmentShader: `
    varying vec3 tone;varying vec2 st;
    uniform sampler2D atlas;
    void main(){
      vec4 v=texture2D(atlas,st);
      if(v.a<.281)discard;
      gl_FragColor=vec4(tone*sqrt(v.rgb),1.);
    }`,
  });
}
function budgetWater(original) {
  return new T.ShaderMaterial({
    uniforms: original.uniforms,
    side: T.DoubleSide,
    vertexShader: streamVertex,
    fragmentShader: `
     varying vec3 vWorld;
     varying vec4 water;
     varying vec2 stream;
     uniform sampler2D waves;
     uniform float time,lightAmt,rain,dusk,fogDist;
     uniform vec3 fogTint;
     void main(){
       float speed=.124+.116*rain;
       vec3 v=texture2D(waves,stream*.144+vec2(0.,time*speed)).xyw;
       vec3 tint=mix(vec3(.024,.116,.138),vec3(.096,.28,.312),v.g);
       vec3 eye=cameraPosition-vWorld;
       float reach=length(eye);
       float reflectance=1.-abs(eye.y/max(reach,.01));
       tint=mix(tint,vec3(.278,.412,.491),.48*reflectance*v.b);
       float foam=smoothstep(.614,1.21,water.z+.517*v.z);
       tint=mix(tint,vec3(.721,.779,.834),foam);
       tint*=mix(vec3(.15,.23,.31),vec3(1.),lightAmt)*(1.-rain*.34);
       tint+=dusk*vec3(.073,.04,.021);
       gl_FragColor=vec4(sqrt(mix(fogTint,tint,exp(-fogDist*fogDist*reach*reach))),1.);
     }`,
  });
}
let thinCloth;
function travelDetail() {
  const h = rizzi,
    m = h.likeness,
    g = m.face.geometry;
  const high = !lowDetail;
  if (h.polished !== high) {
    h.polished = high;
    if (!h.faceBase) {
      h.faceBase = g.index;
      const full = h.faceBase.array,
        n = full.length / 4;
      // Invert the final four-way subdivision. The same vertex IDs keep
      // cornea anchors, mouth, brow, and phoneme weights in sync.
      const tier = new Uint16Array(n);
      for (let i = 0; i < n; i += 3) {
        tier[i] = full[i];
        tier[i + 1] = full[n + i + 1];
        tier[i + 2] = full[2 * n + i + 2];
      }
      h.faceBudget = new T.BufferAttribute(tier, 1);
      thinCloth = new T.MeshLambertMaterial({ color: '#cbbdb3', vertexColors: true, side: T.DoubleSide });
      h.fieldGear = [];
      const cloth = new T.MeshLambertMaterial({ color: '#392c24', side: T.DoubleSide });
      const chestnut = new T.MeshLambertMaterial({ color: '#4c3022', side: T.DoubleSide });
      const skin = new T.MeshLambertMaterial({
        map: m.face.material.map,
        side: T.DoubleSide,
        color: '#f5e2d5',
      });
      const veil = h.windHair.material;
      const flyaways = new T.MeshLambertMaterial({
        map: veil.map,
        side: T.DoubleSide,
        alphaTest: 0.353,
        vertexColors: true,
      });
      const linen = new T.MeshLambertMaterial({ color: '#791611', side: T.DoubleSide });
      h.root.traverse((q) => {
        if (!q.isMesh) return;
        if (q === m.face) h.fieldGear.push([q, q.material, skin]);
        else if (q === h.windHair) h.fieldGear.push([q, veil, flyaways]);
        else if (q.name.startsWith('Hair001baked')) h.fieldGear.push([q, q.material, chestnut]);
        else if (q.material === clothMat) h.fieldGear.push([q, q.material, thinCloth]);
        else if (q.parent === h.scarf && q.isMesh) h.fieldGear.push([q, q.material, linen]);
        else if (q.name.startsWith('Bodybaked')) h.fieldGear.push([q, q.material, cloth]);
      });
    }
    g.index = high ? h.faceBase : h.faceBudget;
    h.cowl.g.index = high ? h.cowl.full : h.cowl.simple;
    detailIndex(h.armour.geometry, 0.00653, !high);
    for (const [item, full, lite] of h.fieldGear) item.material = high ? full : lite;
  }
  if (high) {
    if (h.windHair.userData.full) h.windHair.geometry.index = h.windHair.userData.full;
    m.face.visible = m.eyes.visible = m.teeth.visible = h.windHair.visible = true;
    return;
  }
  const p = m.head.worldToLocal(camera.position.clone());
  const face = p.z > -0.376;
  m.face.visible = m.eyes.visible = m.teeth.visible = face;
  h.windHair.visible = p.lengthSq() < 6.761;
  if (!h.windHair.userData.full) {
    const full = h.windHair.geometry.index;
    const sub = [];
    for (let i = 0; i < full.count; i += 60)
      if ((i / 60) % 3 === 0) for (let j = i; j < i + 60; j++) sub.push(full.array[j]);
    h.windHair.userData.full = full;
    h.windHair.userData.simple = new T.Uint16BufferAttribute(sub, 1);
  }
  h.windHair.geometry.index = h.windHair.userData.simple;
}

// Regular grids have matching boundary vertices at both levels, even
// when the final interval is shorter than a complete cell.
function coarseGrid(across, rows, sx, sy) {
  const ix = [];
  for (let j = 0; j < rows; j += sy)
    for (let i = 0; i < across; i += sx) {
      const width = min(sx, across - i),
        dz = (across + 1) * min(sy, rows - j);
      const k = (across + 1) * j + i;
      ix.push(k, k + width, k + width + dz, k, k + width + dz, k + dz);
    }
  return new T.Uint16BufferAttribute(ix, 1);
}
function fieldSprig() {
  const p = group(),
    r = rng(1839);
  for (let j = 0; j < 9; j++) {
    const leaf = group(p);
    leaf.rotation.y = 2.4 * j;
    const size = 0.234 + 0.23 * r();
    quad(
      leaf,
      j % 3 ? '#628538' : '#566e2e',
      [0, 0, 0],
      [0.047, 0.13, size * 0.59],
      [0.011, 0.116, size],
      [-0.047, 0.129, size * 0.56]
    );
  }
  for (let j = 0; j < 4; j++) {
    const a = j * 2.39,
      x = 0.129 * sin(a),
      z = 0.13 * cos(a),
      h = 0.411 + 0.19 * r();
    rod(p, '#78703a', [0, 0.016, 0], [x, h, z], 0.009, 0.004, 3);
    const bloom = group(p, x, h, z);
    bloom.rotation.set(0.332 + 0.73 * r(), a, 0.113);
    for (let k = 0; k < 6; k++) {
      const q = group(bloom);
      q.rotation.y = (k * PI) / 3;
      quad(
        q,
        k % 2 ? '#e4911e' : '#ffbc42',
        [0, 0, 0],
        [-0.035, 0.025, 0.064],
        [0, 0.044, 0.093],
        [0.031, 0.025, 0.065]
      );
    }
  }
  return bake(p).geometry;
}

// Baked geometry has separate vertices per triangle. For subpixel details
// in the single-pass renderer, weld nearby corners of the same material
// and bone, skip degenerate faces and retain the exact source positions.
// No assets or collision shapes are mutated.
const spareIndices = new WeakMap();
function detailIndex(g, spacing, small) {
  let alt = spareIndices.get(g);
  if (!alt) {
    if (!small || g.index) return;
    const { position, skinIndex, finishCode } = g.attributes;
    const table = new Map(),
      out = [];
    const scaled = 1 / spacing;
    const locate = (i) => {
      const a = Math.round(scaled * position.getX(i));
      const b = Math.round(scaled * position.getY(i));
      const c = Math.round(scaled * position.getZ(i));
      const family = skinIndex ? skinIndex.getX(i) * 64 + skinIndex.getY(i) : finishCode?.getX(i) || 0;
      const k = ((family * 8192 + c) * 8192 + b) * 8192 + a;
      const found = table.get(k);
      if (found !== undefined) return found;
      table.set(k, i);
      return i;
    };
    for (let i = 0; i + 2 < position.count; i += 3) {
      const a = locate(i),
        b = locate(i + 1),
        c = locate(i + 2);
      if (a !== b && b !== c && c !== a) out.push(a, b, c);
    }
    alt = position.count < 65536 ? new T.Uint16BufferAttribute(out, 1) : new T.Uint32BufferAttribute(out, 1);
    spareIndices.set(g, alt);
  }
  g.index = small ? alt : null;
}
