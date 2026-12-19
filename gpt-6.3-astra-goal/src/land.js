'use strict';
// All terrain users (hero, hooves, rivers, pathfinding and camera) sample the
// two rendered triangles per cell. This also keeps probes cheap during leg IK.
const EDGE = 172,
  FIELD = 176,
  GRID = EDGE * 2 + 1,
  SIDE = FIELD * 2 + 1;
let inside = null;
const climate = {
  time: { value: 0 },
  wind: { value: 0.4 },
  rain: { value: 0 },
  wet: { value: 0 },
  light: { value: 1 },
  dusk: { value: 0 },
  flash: { value: 0 },
  sun: { value: vec(-0.4, 0.76, 0.35) },
  player: { value: vec() },
};
function zoneAt(x, z) {
  return z < 0 ? (x < 0 ? 0 : 1) : x < 0 ? 3 : 2;
}
const gauss = (v, w) => Math.exp((-v * v) / (w * w));
function hill(x, z, a, b, w, d, h) {
  return h * Math.exp(-(((x - a) / w) ** 2 + ((z - b) / d) ** 2));
}
const riverZ = (x) =>
  2.58 * sin((x * PI) / 24) + 0.61 * sin((x * PI) / 8) + 11.8 * smooth(82, 127, abs(x)) * sin(x * 0.093);
const riverWidth = (x) =>
  4.31 +
  0.43 * cos(x * 0.74) +
  0.23 * sin(x * 0.31) +
  4.2 * gauss(x - 98, 14) +
  4.7 * gauss(x + 94, 13) +
  1.9 * gauss(x + 65, 9);
const channel = (x, z) => abs(z - riverZ(x)) - riverWidth(x);
const brookX = (z) =>
  smooth(5, 24, -z) * (-5.4 + 3.57 * sin(z * 0.103) + 0.055 * z + 5.1 * smooth(50, 113, -z) * cos(z * 0.076));
const brookWidth = (z) =>
  2.91 +
  0.46 * sin(z * 0.47) +
  3.6 * gauss(z + 24, 7.3) +
  5.4 * gauss(z + 89, 11.2) +
  7.8 * gauss(z + 143, 17);
const feeder = (x, z) => max(z, abs(x - brookX(z)) - brookWidth(z));
const southX = (z) => 104 + 6.5 * cos((z - 13) * 0.059) + sin(z * 0.32);
const southWidth = (z) => 2.9 + 8.1 * gauss(z - 64, 23) + 3.13 * gauss(z - 33, 12);
const outlet = (x, z) => max(-z - 2, abs(x - southX(z)) - southWidth(z));
const riverFalls = [
    [102, 13],
    [135, 19],
    [156, 8],
  ],
  springFalls = [
    [31, 9],
    [68, 11],
    [107, 18],
    [152, 13],
  ],
  eastFalls = [
    [39, 12],
    [95, 14],
    [121, 11],
  ];
function tiers(d, falls) {
  let h = -0.132;
  for (const [k, v] of falls) h += smooth(k, k + 1, d) * v;
  return h;
}
function waterInfo(x, z) {
  const d = channel(x, z),
    e = feeder(x, z),
    f = outlet(x, z);
  if (e < d && e < f) return { level: tiers(-z, springFalls), d: e, source: 1 };
  if (f < d && f < e) return { level: tiers(z, eastFalls), d: f, source: 2 };
  return { level: tiers(abs(x), riverFalls), d, source: 0 };
}
function bridge(x, z) {
  return abs(z) < 9.36 && (abs(x) < 6.53 || abs(abs(x) - 48) < 2.387 || abs(abs(x) - 81) < 2.24);
}
function passBridge(x, z) {
  return abs(z + 48) < 2.15 && abs(x - brookX(-48)) < 5.92;
}
function calcHeight(x, z) {
  const a = abs(x),
    b = abs(z),
    d = max(a, b),
    f = zoneAt(x, z);
  const flat = 1 - smooth(20.3, 30, Math.hypot(a - 48, b - 48));
  const square = [3.1, 7.2, 11.9, 4.25][f];
  const ripples =
    0.71 * sin(x * 0.14 + z * 0.056) +
    0.83 * cos(z * 0.16 - x * 0.078) +
    0.31 * sin(x * 0.267 - z * 0.186) +
    0.14 * cos(x * 0.57 + z * 0.349);
  const ridges = abs(sin(x * 0.137 + cos(z * 0.083))) + 0.39 * abs(cos(z * 0.263 + x * 0.072));
  const outer = smooth(68, 152, d);
  // The basin, the south-west lookout, the forest hill and the high steppe.
  let h = 2.5 + ripples + 1.4 * cos(x * 0.063) * sin(z * 0.067) + 2.28 * gauss(x + 20, 9) * gauss(z - 26, 14);
  h += 5.4 * smooth(-9, 39, x) * smooth(3, 42, b) + 4.85 * smooth(8, 37, x) * smooth(-3, 25, z);
  h += hill(x, z, -52, -56, 43, 22, 4.7) + hill(x, z, -21, -65, 17, 19, 11) + hill(x, z, 2, 67, 20, 18, 14.2);
  h += hill(x, z, 66, -75, 19, 18, 6.9) + hill(x, z, -69, 59, 29, 24, 3.6) + hill(x, z, 18, -27, 11, 14, 6);
  h +=
    smooth(55, 101, d) * (5 + sin(0.13 * x + 0.07 * z) * 3.1 + 3.31 * cos(z * 0.14)) +
    outer * (13 + 6 * sin(x * 0.058 - z * 0.066) + 3 * ripples - 4 * ridges);
  // High mountains and saddles around an open, climbable rim.
  h +=
    hill(x, z, -135, -91, 27, 35, 47) +
    hill(x, z, -96, -111, 28, 18, 25) +
    hill(x, z, 66, -137, 34, 33, 59) +
    hill(x, z, 130, -76, 17, 31, 36);
  h +=
    hill(x, z, -157, 66, 32, 27, 28) +
    hill(x, z, -83, 96, 29, 23, 22) +
    hill(x, z, -38, 132, 41, 18, 34) +
    hill(x, z, 48, 106, 17, 23, 48);
  h += hill(x, z, 142, 128, 32, 36, 50) + hill(x, z, 6, 170, 35, 26, 17) + hill(x, z, -63, -154, 24, 29, 36);
  // Sharpen the high crags, while leaving the passes and basin walkable.
  const crag = abs(sin(x * 0.35 + sin(z * 0.167)) + cos(z * 0.29 + x * 0.107));
  const edge = abs(sin(z * 0.632) * 0.58 + sin(0.49 * x + z * 0.356) * 0.42);
  h += smooth(18, 57, h) * (5.3 - 4.66 * crag - 2.41 * edge - 3.71 * abs(sin(x * 0.197 + z * 0.241)));
  h += smooth(147, 183, d) * (15 + 7 * sin(x * 0.16 + z * 0.084));
  h = mix(h, square, flat);
  const lift = waterInfo(x, z);
  if (h > 21 && d > 71 && lift.d > 6) {
    const vein =
      0.74 * sin(0.531 * x - 0.296 * z + sin(x * 0.47)) +
      0.54 * cos(z * 0.919 + x * 0.393) +
      0.637 * sin(x * 0.798 - z * 0.197);
    h +=
      smooth(21, 49, h) *
      smooth(71, 104, d) *
      smooth(6, 18, lift.d) *
      (1.77 - 2.29 * abs(vein) - 1.266 * abs(sin(z * 1.826 + x * 0.793)));
  }
  let delta = lift.d;
  // At a cascade the step widens into a rounded hillside, not an endless wall.
  const up = lift.source === 0 ? abs(x) : lift.source === 1 ? -z : z;
  const steps = lift.source === 0 ? riverFalls : lift.source === 1 ? springFalls : eastFalls;
  let shelf = -0.13;
  for (const [u, v] of steps) {
    const k = clamp(0.46 * max(0, delta - 0.6), 0.1, 12);
    shelf += v * smooth(u - k, u + 1 + k, up);
  }
  const valley = shelf + 0.52 + max(0, delta - 0.4) * 0.27 + 0.082 * ripples;
  const shore = mix(lift.level - 1.94, lift.level + 0.415, smooth(-2.38, 0.52, delta));
  h = mix(h, max(h, valley - 0.45), 1 - smooth(3, 19, delta));
  h = mix(shore, mix(valley, h, smooth(0.68, 10.8, delta)), smooth(0, 1, delta));
  if (b > 6 && b < 13.5 && (a < 7.3 || abs(a - 48) < 3.25 || abs(a - 81) < 3.2))
    h = mix(
      h,
      0.395,
      (1 - smooth(0.15, 4, abs(b - 9.36))) *
        (1 - smooth(a < 9 ? 6.63 : 2.4, a < 9 ? 7.54 : 3.2, a < 9 ? a : min(abs(a - 48), abs(a - 81))))
    );
  if (abs(z + 48) < 3.44 && abs(x - brookX(-48)) < 10.08)
    h = mix(
      h,
      9.86,
      (1 - smooth(1.9, 4.15, abs(abs(x - brookX(-48)) - 6.26))) * (1 - smooth(2.12, 3.44, abs(z + 48)))
    );
  h = mix(h, 15.58, 1 - smooth(15, 25, Math.hypot(x, z - 69)));
  for (const q of windmills) {
    const d = Math.hypot(x - q.x, z - q.z);
    if (d < 6.9)
      h = mix(
        h,
        q.base ?? (zoneAt(x, z) === 3 ? (q.x > -20 ? 2.64 : 4.52) : zoneAt(x, z) === 1 ? 7.2 : 11.9),
        1 - smooth(2.9, 6.9, d)
      );
  }
  // Approach to the forge rises from the southern pass. Its entrance lies in
  // a shallow shelf at the end of the climb, at the foot of the cliff.
  const slope = 1 - smooth(4.22, 14.5, abs(x - 56));
  if (slope > 0 && z > 71 && z < 99) {
    const ramp = mix(14.61, smithyShelf, roadEase((z - 77) / 12.33, 0.132));
    h = mix(h, ramp, slope * smooth(71, 78, z) * (1 - smooth(92, 99, z)));
  }
  for (const q of ruins) {
    const d = Math.hypot(x - q.x, z - q.z);
    if (d < 7.4)
      h = mix(
        h,
        [3.86, 9.43, smithyShelf][q === ruins[0] ? 0 : q === ruins[1] ? 1 : 2],
        1 - smooth(3.66, 7.4, d)
      );
  }
  return h;
}
let relief;
function sculptLand() {
  if (relief) return;
  relief = new Float32Array(SIDE * SIDE);
  for (let j = -FIELD; j <= FIELD; j++)
    for (let i = -FIELD; i <= FIELD; i++) relief[(j + FIELD) * SIDE + i + FIELD] = calcHeight(i, j);
  roadHeights();
  for (const v of restSites) {
    const h = altitude(v.x, v.z);
    for (let j = -5; j <= 5; j++)
      for (let i = -5; i <= 5; i++) {
        const ix = (v.z + j + FIELD) * SIDE + v.x + i + FIELD;
        relief[ix] = mix(relief[ix], h, 1 - smooth(2.6, 5.31, Math.hypot(i, j)));
      }
  }
  shapeApproaches();
  fitAbutments();
  settleRoadbeds();
  fitAbutments(true);
}
function altitude(x, z) {
  x = clamp(x + FIELD, 0, SIDE - 1.000001);
  z = clamp(z + FIELD, 0, SIDE - 1.000001);
  const ix = floor(x),
    iz = floor(z),
    i = iz * SIDE + ix,
    u = x - ix,
    v = z - iz;
  return u + v <= 1
    ? relief[i] * (1 - u - v) + relief[i + 1] * u + relief[i + SIDE] * v
    : relief[i + SIDE + 1] * (u + v - 1) + relief[i + 1] * (1 - v) + relief[i + SIDE] * (1 - u);
}
function outdoorSurface(x, z) {
  return roadSurface(x, z);
}
function surface(x, z) {
  if (world?.court && Math.hypot(world.court.x - x, world.court.z - z) <= world.court.radius)
    return world.court.y;
  return inside ? inside.height(x, z) : outdoorSurface(x, z);
}
function waterDepth(x, z) {
  if (inside || world?.court || bridge(x, z) || passBridge(x, z)) return 0;
  const w = waterInfo(x, z);
  return w.d < 0.1 ? max(0, w.level - altitude(x, z)) : 0;
}
function walkingSurface(x, z) {
  const y = surface(x, z);
  return y + max(0, waterDepth(x, z) - 1.14);
}
function road(x, z) {
  let a = abs(x),
    b = abs(z);
  const track = Math.hypot(clamp(a, 28, 48) - a, b - 28);
  const ring = Math.hypot(a - 48, max(0, b - 47.2));
  return min(
    ring,
    0.7071 * abs(a - b) + max(0, max(a, b) - 28),
    track,
    laneDistance(x, z),
    connectorDistance(x, z),
    Math.hypot(a - 48, b - 48) * 0.42
  );
}
function peakView(x, z) {
  if (game && world?.marks) {
    const isle = world.marks.isles.find(
      (v) => Math.hypot(x - v.x, z - v.z) < 7 && abs(v.y - (walkingSurface(x, z) + game.p.lift)) < 2.43
    );
    if (isle) return isle.title;
    if (Math.hypot(x, z - 69) < 16) return chimeHill.title;
  }
  if (max(abs(x), abs(z)) < 81) {
    if (channel(x, z) < 1) return 'Лазурная река';
    if (feeder(x, z) < 2) return 'Каскады Ивы';
    return factions[zoneAt(x, z)].home;
  }
  if (max(abs(x), abs(z)) > 167) return 'Край долины';
  if (outlet(x, z) < 4) return 'Лазурные озёра';
  if (z < -77 && abs(x) < 46) return 'Серебряные ступени';
  return ['Кедровый хребет', 'Зубцы Рассвета', 'Облачный кряж', 'Горные луга'][zoneAt(x, z)];
}

// A periodic three-channel brush texture. Small grain, clumps and cloud cover
// are sampled at different world scales without three extra sets of UVs.
let meadowGrain;
function grain() {
  if (meadowGrain) return meadowGrain;
  const r = rng(2209431),
    data = new Uint8Array(256 * 256 * 4);
  const layers = [8, 16, 32, 64, 128, 256].map((n) => {
    const a = Float32Array.from({ length: n * n }, r);
    return function (x, z) {
      x *= n / 256;
      z *= n / 256;
      const ix = floor(x),
        iz = floor(z),
        u = smooth(0, 1, x - ix),
        v = smooth(0, 1, z - iz),
        j = iz * n,
        k = ((iz + 1) % n) * n,
        d = (ix + 1) % n;
      return mix(mix(a[j + ix], a[j + d], u), mix(a[k + ix], a[k + d], u), v);
    };
  });
  for (let z = 0; z < 256; z++)
    for (let x = 0; x < 256; x++) {
      const i = (z * 256 + x) * 4,
        [a, b, c, d, e, f] = layers.map((fn) => fn(x, z));
      data[i] = floor(255 * (a * 0.46 + b * 0.28 + c * 0.16 + d * 0.1));
      data[i + 1] = floor(255 * (d * 0.47 + e * 0.33 + f * 0.2));
      data[i + 2] = floor(255 * (c * 0.41 + b * 0.33 + e * 0.26));
      data[i + 3] = 255;
    }
  const map = new T.DataTexture(data, 256, 256);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return (meadowGrain = map);
}
const windGLSL = `
  uniform float seasonTime;
  uniform float shower;
  uniform float daylight;
  uniform float gust;
  uniform vec3 fieldSun;
  uniform vec3 wanderer;
  uniform sampler2D brush;
`;
function landUniforms(shader) {
  Object.assign(shader.uniforms, {
    fieldSun: climate.sun,
    seasonTime: climate.time,
    shower: climate.rain,
    daylight: climate.light,
    gust: climate.wind,
    wanderer: climate.player,
    brush: { value: grain() },
  });
}
const cloudShadow = `
  float shadowCloud=texture2D(brush,vWorld.xz/202.+vec2(-.0021*seasonTime,.00056*seasonTime)).r;
  float overcast=(1.-smoothstep(.225,.487,shadowCloud))*.43*daylight;
  outgoingLight*=mix(vec3(1.),vec3(.281,.511,.793),overcast);
`;
function meadowMat() {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.921 });
  m.userData.dispose = true;
  m.onBeforeCompile = (s) => {
    landUniforms(s);
    s.uniforms.pigments = pigments;
    s.uniforms.fineNormal = reliefMap;
    s.uniforms.paintDetail = paintDetail;
    s.uniforms.valleyAO = ambientOcclusion;
    s.uniforms.moisture = climate.wet;
    s.uniforms.scar = pressed.scar;
    s.uniforms.skylight = { value: skyLibrary[2] };
    s.uniforms.hearthMap = hearths;
    s.uniforms.cloudChart = cloudChart;
    Object.assign(s.uniforms,valleyVisibility);

    s.vertexShader =
      sunOverHills +
      'attribute vec4 terrainMask; varying vec4 vMask; varying vec3 vWorld;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvMask=terrainMask;vWorld=position;hillShade=horizon(position);'
      );
    s.fragmentShader =
      swatchGLSL +
      windGLSL +
      'uniform vec4 scar;varying float hillShade;uniform sampler2D valleyAO,hearthMap,skylight;uniform float moisture; varying vec4 vMask; varying vec3 vWorld;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec2 uvLand=vWorld.xz;
        float distanceToViewer=length(vViewPosition);
        vec3 spread=texture2D(brush,uvLand/18.).rgb;
        vec3 micro=texture2D(brush,uvLand/3.72).rgb;
        float track=1.-smoothstep(1.51,2.612,vMask.x+(spread.y-.5)*.87+(micro.z-.5)*1.51);
        float bank=max(vMask.z*.81,track);
        float rocks=smoothstep(.48,.978,vMask.y+spread.y*.17+(micro.x-.51)*.39);
        float snow=smoothstep(.17,.941,vMask.w+spread.y*.36-rocks*.64-.047);
        vec2 plotUV=vec2(.921*uvLand.x+.392*uvLand.y,-.392*uvLand.x+.921*uvLand.y)+(spread.xy-.5)*.273;
        vec3 turf=albedo(plotUV*.197,3.);
        vec3 verge=albedo(plotUV*.142,10.);
        vec3 highland=diffuseColor.rgb;
        float growth=smoothstep(.254,.71,spread.r*.77+micro.g*.26);
        vec3 meadow=mix(turf,verge*.763,growth)*vec3(.874,1.328,.672);
        meadow*=.526+clamp(highland*vec3(2.07,1.21,3.42),.04,.932);
        meadow=mix(meadow,highland*.838,.533*smoothstep(13.,93.,distanceToViewer));
        vec3 path=mix(albedo(plotUV*.613,6.)*1.298,albedo(plotUV*.377,15.)*.639,smoothstep(.18,.837,spread.g));
        float rut=abs(abs(vMask.x)-.841);
        path*=.837+.27*micro.g+.16*spread.r-.183*(1.-smoothstep(.034,.224,rut));
        path=mix(path,vec3(.343,.258,.156),.294*smoothstep(19.,112.,distanceToViewer));
        float flank=smoothstep(1.916,6.243,vMask.x);
        vec3 wild=mix(vec3(.651,.918,.831),vec3(1.294,1.064,.762),smoothstep(.21,.817,spread.b+.07*micro.g));
        meadow*=mix(vec3(1.),wild,.81);
        meadow*=.86+.37*micro.g;
        path*=.747+.42*spread.r+.116*micro.g;
        path=mix(path,meadow,flank*.08);
        vec3 ground=mix(meadow,path,bank);
        vec3 weights=abs(normalize(cross(dFdx(vWorld),dFdy(vWorld))));
        weights*=weights;weights*=weights;
        weights/=max(.0001,weights.x+weights.y+weights.z);
        vec2 xUV=vec2(vWorld.z,-vWorld.y), zUV=vec2(vWorld.x,-vWorld.y);
        vec3 cliff=weights.x*albedo(xUV*.108,4.)+weights.z*albedo(zUV*.108,4.)+weights.y*albedo(plotUV*.117,9.);
        vec3 lichen=weights.x*albedo(xUV*.231,9.)+weights.z*albedo(zUV*.231,9.)+weights.y*albedo(plotUV*.271,4.);
        cliff=mix(cliff*1.211,lichen*.777,smoothstep(.331,.75,spread.r)*.714);
        cliff*=vec3(.776,.872,.936)*(.673+.618*spread.g+.287*micro.r);
        snow*=smoothstep(.13,.77,weights.y+cliff.y*.82);
        ground=mix(ground,cliff,rocks*(1.-track*.963));
        ground=mix(ground,vec3(.792,.842,.853)*(.765+.466*micro.x),snow);
        float detail=1.-smoothstep(19.,71.,distanceToViewer);
        vec2 floorUV=mix(plotUV*.197,plotUV*.613,bank);
        vec3 floorBump=mix(facet(plotUV*.197,3.),facet(plotUV*.613,6.),bank);
        vec2 rockUV=(weights.y>.567?plotUV:weights.x>weights.z?xUV:zUV)*.108;
        vec2 basis=mix(floorUV,rockUV,step(.5,rocks));
        vec3 terrainBump=mix(floorBump,facet(rockUV,4.),smoothstep(.321,.658,rocks));
        terrainBump.xy*=detail*(.618+.241*rocks+.112*bank);
        float wetSurface=moisture*smoothstep(.144,.668,spread.g+.187*micro.g);
        float puddle=smoothstep(.523,.641,moisture*(.661*spread.r+.29*spread.g+.16*micro.b))*
         smoothstep(.61,.964,weights.y)*max(bank,.2)*detail;
        wetSurface=max(wetSurface,puddle);
        diffuseColor.rgb=max(ground,.006)*mix(1.,.57,wetSurface);
        `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
           #include <normal_fragment_maps>
           normal=mappedNormal(normal,basis,terrainBump,-vViewPosition);
           vec3 up=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));
           normal=normalize(mix(normal,up,puddle*.818));
        `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
           #include <roughnessmap_fragment>
           roughnessFactor=mix(.876-.09*rocks,.37-.156*puddle,wetSurface);
        `
        )
        .replace(
          '#include <opaque_fragment>',
          fieldShade +
            cloudShadow +
            'outgoingLight*=mix(vec3(.323,.48,.657),vec3(1.),1.-(1.-hillShade)*daylight*(1.-.76*shower));' +
            glowGround +
            darkSoil +
            `
           if(puddle>.014){
             vec3 flake=reflect(-normalize(vViewPosition),normal);
             vec3 refl=flake*mat3(viewMatrix);
             vec2 skyMap=vec2(atan(refl.x,refl.z)*.159+.5,.512+asin(clamp(refl.y,-1.,1.))*.318);
             vec3 shine=texture2D(skylight,skyMap).rgb*vec3(.628,.774,.848)*(.092+.71*daylight);
             float fresnel=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);
             outgoingLight=mix(outgoingLight,shine,puddle*(.11+.611*fresnel));
           }
           #include <opaque_fragment>
          `
        );
  };
  return m;
}
const soilColours = ['#52643b', '#92a653', '#2a704e', '#ad7840', '#b8b261', '#475658'].map(
  (c) => new T.Color(c)
);
function soil(x, z, r, out = { color: new T.Color() }) {
  const grove = smooth(-5, -26, x) * smooth(7, -17, z);
  const warm = smooth(-20, 9, x) * smooth(-16, 15, z);
  const gold = smooth(10, 40, z) * smooth(6, -30, x);
  const patch = 0.5 + 0.22 * sin(x * 0.265 + z * 0.14) + 0.19 * sin(z * 0.354) * cos(x * 0.21) + 0.19 * r;
  out.nx = altitude(x - 1, z) - altitude(x + 1, z);
  out.nz = altitude(x, z - 1) - altitude(x, z + 1);
  out.slope = max(abs(out.nx), abs(out.nz)) * 0.5;
  out.color
    .copy(soilColours[0])
    .lerp(soilColours[1], clamp(patch, 0, 1))
    .lerp(soilColours[2], grove * 0.59)
    .lerp(soilColours[3], warm * 0.72)
    .lerp(soilColours[4], gold * 0.27)
    .lerp(soilColours[5], smooth(14, 34, altitude(x, z)) * 0.74);
  return out;
}
// Sample the immutable valley once, including the duplicated border rows
// between tiles. The first number of the full-period world LCG identifies
// its seed. Replays still consume the same stream before planting trees.
let landSurvey;
function terrain(parent, r) {
  const mat = meadowMat(),
    stride = 22,
    width = stride + 1,
    seed = r();
  if (landSurvey?.heights === relief && landSurvey.seed === seed) {
    for (let i = 1; i < SIDE * SIDE; i++) r();
  } else {
    const cells = SIDE * SIDE;
    const field = {
      position: new Float32Array(cells * 3),
      color: new Float32Array(cells * 3),
      terrainMask: new Float32Array(cells * 4),
      normal: new Float32Array(cells * 3),
    };
    const sample = { color: new T.Color() };
    const mask = field.terrainMask;
    for (let z = -FIELD; z <= FIELD; z++)
      for (let x = -FIELD; x <= FIELD; x++) {
        const n = (z + FIELD) * SIDE + x + FIELD,
          i = n * 3,
          k = n * 4;
        const { color, slope, nx, nz } = soil(x, z, n ? r() : seed, sample);
        field.position[i] = x;
        field.position[i + 1] = relief[n];
        field.position[i + 2] = z;
        const length = sqrt(nx * nx + nz * nz + 4);
        field.normal[i] = nx / length;
        field.normal[i + 1] = 2 / length;
        field.normal[i + 2] = nz / length;
        color.toArray(field.color, i);
        mask[k] = min(5, road(x, z), Math.hypot(abs(x) - 48, (48 - abs(z)) * 0.87) * 0.25);
        mask[k + 1] = min(slope, 1);
        mask[k + 2] = 1 - smooth(0.25, 1.5, waterInfo(x, z).d);
        mask[k + 3] = smooth(42, 71, relief[n]);
      }
    const indices = [];
    for (let j = 0; j < stride; j++)
      for (let i = 0; i < stride; i++) {
        const k = j * width + i;
        indices.push(k, k + width, k + 1, k + 1, k + width, k + width + 1);
      }
    const tiles = [];
    for (let z = 0; z < SIDE - 1; z += stride)
      for (let x = 0; x < SIDE - 1; x += stride) {
        const tile = {};
        for (const name in field) {
          const size = name === 'terrainMask' ? 4 : 3;
          const data = (tile[name] = new Float32Array(width * width * size));
          for (let j = 0; j < width; j++) {
            const start = ((z + j) * SIDE + x) * size;
            data.set(field[name].subarray(start, start + width * size), j * width * size);
          }
        }
        tiles.push(tile);
      }
    landSurvey = { heights: relief, seed, tiles, index: new T.Uint16BufferAttribute(indices, 1) };
  }
  return landSurvey.tiles.map((survey) => {
    const geometry = new T.BufferGeometry();
    for (const name in survey)
      geometry.setAttribute(name, new T.BufferAttribute(survey[name], name === 'terrainMask' ? 4 : 3));
    geometry.setIndex(landSurvey.index);
    geometry.computeBoundingSphere();
    return { geometry, material: mat, userData: {}, survey };
  });
}

// Grade the travelled strip with a continuous elevation profile between posts.
// The shoulders ease back into the natural hillside. Water stays under the deck.
function roadHeights() {
  const paths = gradedPaths();
  const W = new Float32Array(SIDE * SIDE),
    Y = new Float32Array(SIDE * SIDE);
  for (const { a, b, dx, dz, d, ya, yb, diag, cross } of paths) {
    for (let z = min(a.z, b.z) - 6; z <= max(a.z, b.z) + 6; z++)
      for (let x = min(a.x, b.x) - 6; x <= max(a.x, b.x) + 6; x++) {
        const u = clamp(((x - a.x) * dx + (z - a.z) * dz) / d, 0, 1);
        const distance = Math.hypot(x - a.x - u * dx, z - a.z - u * dz);
        if (distance > 6) continue;
        const i = (z + FIELD) * SIDE + x + FIELD;
        let y = mix(ya, yb, roadEase(u, 0.202));
        if (diag) {
          if (abs(x) < 6.2 && abs(z) < 6.2) continue;
          const h = max(ya, yb);
          y = mix(0.541, h, smooth(6.51, 28, (abs(x) + abs(z)) * 0.5));
        }
        if (cross) {
          if (abs(z) < 8) continue;
          const q = z < 0 ? (a.z < 0 ? a : b) : a.z > 0 ? a : b;
          const h = q === a ? ya : yb;
          const eased =
            h > 9 || abs(q.x) === 81
              ? roadEase((abs(z) - 9.36) / (abs(q.z) - 9.36), 0.116)
              : smooth(9.36, abs(q.z), abs(z));
          y = mix(0.395, h, eased);
        }
        if (!diag && !cross && a.z === -48 && b.z === -48 && abs(x - brookX(-48)) < 5.01) continue;
        const k = 1 - smooth(0, 6.16, distance);
        // Preserve unmodified water in the channel beneath the crossings.
        if ((bridge(x, z) && abs(z) < 7.95) || (passBridge(x, z) && abs(x - brookX(-48)) < 4.94)) continue;
        W[i] += k;
        Y[i] += k * y;
      }
  }
  for (let i = 0; i < relief.length; i++)
    if (W[i] > 0.0001) {
      const u = smooth(0, 0.57, W[i]);
      relief[i] = mix(relief[i], Y[i] / W[i], u);
    }
}
