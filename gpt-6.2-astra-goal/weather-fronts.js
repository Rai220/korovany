'use strict';

// The old tract loops at 288 m. Beyond the lake the axes are continuous and a longer front
// can cover one valley while sunlight still reaches the next. Both use the campaign clock.
const frontTurn = Math.PI * 2;
function frontSite(s, x, z) {
  const p = s.march || s;
  return { x: x ?? p.x ?? 0, z: z ?? p.z ?? 0, march: !!s.march };
}
function frontShape(x, z, t, march) {
  const scale = frontTurn / (march ? 610 : PERIOD);
  const cross = (x + z) * scale;
  const phase =
    1.78 + t * 0.0254 - (x - z) * scale + 0.34 * Math.sin(cross + t * 0.0042) + 0.28 * Math.sin(t * 0.0049);
  const band = 0.5 + 0.5 * Math.cos(phase);
  const convective = 0.5 + 0.5 * Math.sin(cross + 0.72 * Math.sin(t * 0.0091) + t * 0.0137);
  const core = terrainFade(0.55, 0.93, band);
  const rain = core * (0.41 + 0.59 * convective);
  return { band, convective, rain, phase, cross };
}
function countryFront(s, seconds = countrySeconds(s), x, z) {
  const site = frontSite(s, x, z);
  const { band, convective, rain, phase, cross } = frontShape(site.x, site.z, seconds, site.march);
  const wetAt = (lag) => frontShape(site.x, site.z, seconds - lag, site.march).rain;
  // Two reservoirs. The thin film drains quickly; ruts still hold water after the front has passed.
  const film = 0.46 * rain + 0.29 * wetAt(7) + 0.17 * wetAt(17) + 0.08 * wetAt(30);
  const pools = 0.1 * rain + 0.24 * wetAt(14) + 0.26 * wetAt(32) + 0.24 * wetAt(52) + 0.16 * wetAt(78);
  const wetness = Math.min(1, 0.78 * film + 0.63 * pools);
  const gust = Math.min(
    1,
    0.11 +
      0.29 * band +
      0.44 * rain +
      0.13 * Math.sin(phase - 0.68) ** 2 +
      0.065 * Math.sin(seconds * 0.44 + cross),
  );
  const bearing = -0.73 + 0.29 * Math.sin(cross + 0.009 * seconds) + 0.13 * Math.cos(0.064 * seconds);
  const sunrise = 0.5 + 0.5 * Math.cos((seconds / COUNTRY_DAY - 0.249) * frontTurn);
  const dawn = terrainFade(0.89, 0.994, sunrise);
  const fog = Math.min(1, 0.72 * rain + 0.3 * pools + dawn * (0.15 + 0.46 * pools));
  const cloud = Math.min(1, 0.07 + 0.76 * terrainFade(0.18, 0.87, band) + 0.18 * convective * band);
  const lightningRisk = terrainFade(0.49, 0.91, rain) * terrainFade(0.31, 0.75, convective);
  const kind =
    lightningRisk > 0.42
      ? 'thunder'
      : rain > 0.64
        ? 'downpour'
        : rain > 0.15
          ? 'rain'
          : fog > 0.3
            ? 'mist'
            : cloud > 0.5
              ? 'overcast'
              : 'fair';
  const label = {
    thunder: 'Гроза',
    downpour: 'Ливень',
    rain: 'Дождь',
    mist: 'Дымка',
    overcast: 'Облачно',
    fair: 'Ясно',
  }[kind];
  return {
    kind,
    label,
    rain,
    cloud,
    wetness,
    pools,
    fog,
    gust,
    lightningRisk,
    bearing,
    windX: Math.cos(bearing),
    windZ: Math.sin(bearing),
    visibility: Math.round(310 / (1 + 2.65 * fog + 0.97 * rain)),
    frontEdge: Math.sin(phase),
    x: site.x,
    z: site.z,
    march: site.march,
  };
}
function countryForecast(s, x, z) {
  const seconds = countrySeconds(s),
    now = countryFront(s, seconds, x, z);
  let next = now,
    eta = 0;
  for (let ahead = 4; ahead <= 244; ahead += 4) {
    const look = countryFront(s, seconds + ahead, x, z);
    if (look.kind !== now.kind) {
      next = look;
      eta = ahead;
      break;
    }
  }
  const at = seconds + eta;
  const minute = Math.floor(((at % COUNTRY_DAY) * 1440) / COUNTRY_DAY);
  const time = String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');
  const later = {
    thunder: 'гроза',
    downpour: 'ливень',
    rain: 'дождь',
    mist: 'дымка',
    overcast: 'сплошная облачность',
    fair: 'прояснение',
  }[next.kind];
  const summary =
    now.label +
    ', видимость около ' +
    Math.round(now.visibility / 10) * 10 +
    ' м.' +
    (eta ? ' Ожидается ' + later + ' к ' + time + '.' : '');
  return { now, next, eta, summary };
}
function waitForFrontBreak(s, x, z) {
  const start = countrySeconds(s);
  for (let ahead = 0; ahead <= COUNTRY_DAY; ahead += 4) {
    const front = countryFront(s, start + ahead, x, z);
    if (front.rain <= 0.11 && front.lightningRisk < 0.05 && front.cloud < 0.53) {
      if (ahead) s.worldSeconds = start + ahead;
      return ahead;
    }
  }
  return 0;
}
function frontForecastCard(s) {
  const now = countrySeconds(s),
    forecast = countryForecast(s);
  const clock = (sec) => {
    const m = Math.floor(((sec % COUNTRY_DAY) * 1440) / COUNTRY_DAY);
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  };
  let curve = '';
  for (let i = 0; i <= 32; i++) {
    const f = countryFront(s, now + i * 3.75);
    curve += (i ? ' L' : 'M') + i * 5 + ' ' + (26 - 24 * f.rain).toFixed(1);
  }
  return (
    '<figure class="front-forecast"><figcaption><strong>Осадки на три часа</strong><span>' +
    forecast.summary +
    '</span></figcaption><svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 160 29">' +
    '<path d="M0 26H160 M40 0V27 M80 0V27 M120 0V27" stroke="currentColor" opacity=".18" fill="none"/>' +
    '<path d="' +
    curve +
    ' L160 27 H0 Z" fill="#6c9596" opacity=".35"/><path d="' +
    curve +
    '" fill="none" stroke="#91bfc1" stroke-width="1.4"/></svg><div><span>' +
    clock(now) +
    '</span><span>' +
    clock(now + 60) +
    '</span><span>' +
    clock(now + 120) +
    '</span></div></figure>'
  );
}
function frontHash(x, z, seed) {
  let h = Math.imul(x ^ seed, 1597334677) ^ Math.imul(z + 137, 3812015801);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
// A bolt belongs to a time slot and a patch of ground, not the viewer. Observers in the
// same valley see the same fork and hear it later according to their distance from it.
function countryStrike(s, seconds = countrySeconds(s)) {
  const p = frontSite(s),
    span = p.march ? 170 : PERIOD / 2;
  const slot = Math.floor(seconds / 14);
  const age = seconds - (slot * 14 + 3 + 4 * frontHash(slot, 97, 56));
  if (age < 0 || age > 4.8) return null;
  const gx = Math.floor(p.x / span),
    gz = Math.floor(p.z / span);
  let nearestStrike = null;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const col = gx + i,
        row = gz + j;
      const wrap = (n) => ((n % 2) + 2) % 2;
      const a = p.march ? col : wrap(col),
        b = p.march ? row : wrap(row);
      const x = (col + 0.13 + 0.74 * frontHash(a, b, slot * 3 + 1)) * span;
      const z = (row + 0.13 + 0.74 * frontHash(a, b, slot * 3 + 2)) * span;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d > 240 || (nearestStrike && nearestStrike.distance <= d)) continue;
      if (frontShape(x, z, seconds - age, p.march).rain < 0.64) continue;
      nearestStrike = {
        id: [p.march ? 'm' : 't', slot, a, b].join('/'),
        slot,
        x,
        z,
        distance: d,
        age,
        flash: age < 0.5 ? terrainFade(0, 0.035, age) * Math.exp(-age * 8) : 0,
        delay: 0.16 + d / 330,
      };
    }
  return nearestStrike;
}

const frontSkyGLSL = `
uniform vec2 weatherSite; uniform float weatherTime,regionalScale,weatherActive,skyFlash;
float cloudBank(vec2 world){
  vec2 k=world*regionalScale;
  float phase=1.78+weatherTime*.0254-(k.x-k.y)+.34*sin(k.x+k.y+weatherTime*.0042)+.28*sin(weatherTime*.0049);
  return .5+.5*cos(phase);
}
`;

const frontFoliage = { value: new THREE.Vector2() };
const frontSurfaceGLSL = `
uniform float roadFilm, roadBasin, roadFall, roadTime;
float rainHollow(vec2 p, float track, float up){
  float hollow=sin(p.x*.76+p.y*.43+.82*sin(p.y*.69))+.63*cos(p.y*1.37-p.x*.34);
  return smoothstep(.22,.81,roadBasin)*smoothstep(-.07,.53,hollow)
        *smoothstep(.9,.995,up)*(.07+.93*track);
}
vec2 rainWake(vec2 p){
  vec2 grid=p*2.17;
  vec2 cell=floor(grid);
  float seed=fract(sin(dot(cell,vec2(37.13,19.71)))*3251.7);
  vec2 delta=fract(grid)-vec2(.37+.25*seed,.36+.26*fract(seed*7.1));
  float r=length(delta), age=fract(roadTime*1.23+seed);
  float wave=(r-age*.54)*49.;
  float ring=exp(-min(wave*wave,14.))*(1.-age);
  return delta/max(.038,r)*ring;
}
`;
function bindFrontSurfaces(shader, air) {
  shader.uniforms.roadFilm = air.groundFilm;
  shader.uniforms.roadBasin = air.groundPool;
  shader.uniforms.roadFall = air.wet;
  shader.uniforms.roadTime = air.wind;
  shader.fragmentShader = frontSurfaceGLSL + shader.fragmentShader;
}
function buildFrontRain(scene) {
  const count = 1900,
    corners = [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 0],
      [1, 1],
      [-1, 1],
    ];
  const positions = new Float32Array(count * 18);
  const seeds = new Float32Array(count * 18);
  for (let i = 0; i < count; i++) {
    const x = frontHash(i, 1, 18),
      y = frontHash(i, 1, 93),
      z = frontHash(i, 1, 221);
    for (let j = 0; j < corners.length; j++) {
      const k = (i * 6 + j) * 3;
      positions.set([corners[j][0], corners[j][1], 0], k);
      seeds.set([x, y, z], k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seeds, 3));
  const u = {
    clock: { value: 0 },
    center: { value: new THREE.Vector3() },
    flow: { value: new THREE.Vector2() },
    fall: { value: 0 },
    tint: { value: new THREE.Color() },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 seed; uniform float clock,fall; uniform vec3 center; uniform vec2 flow;
      varying float trans,across;
      void main(){
        float t=clock*(.63+.24*seed.y), cycle=floor(t+seed.y), y=fract(t+seed.y);
        vec2 sheet=seed.xz*38.+vec2(sin(cycle*77.3+seed.z*56.),cos(cycle*39.2+seed.x*18.))*2.4;
        vec2 xz=mod(sheet+flow*y*4.7-center.xz+19.,38.)-19.;
        float above=center.y+13.5-y*16.;
        vec3 tip=vec3(center.x+xz.x,above,center.z+xz.y);
        float trail=(.16+.31*seed.x+.34*fall)*(1.-position.y);
        tip+=vec3(-flow.x*.29,1.,-flow.y*.29)*trail;
        vec4 cam=viewMatrix*vec4(tip,1.);
        cam.x+=position.x*(.0053+.006*seed.z+max(0.,-cam.z)*.00029);
        gl_Position=projectionMatrix*cam;
        across=position.x;
        trans=(.24+.72*seed.y)*(.46+.54*position.y)*smoothstep(0.,.13,y)*(1.-smoothstep(.89,1.,y))*
          (1.-smoothstep(14.,20.,length(xz)))*smoothstep(.28,1.4,-cam.z);
      }`,
    fragmentShader: `
      uniform float fall; uniform vec3 tint; varying float trans,across;
      void main(){gl_FragColor=vec4(tint,(.13+.46*fall)*trans*(1.-.6*abs(across)));
      #include <colorspace_fragment>
      }`,
  });
  const rain = new THREE.Mesh(g, mat);
  rain.name = 'Косые струи дождевого фронта';
  rain.frustumCulled = false;
  rain.renderOrder = 6;
  scene.add(rain);
  return rain;
}
function buildFrontBolt(scene) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(110 * 3), 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0xe0e6ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const bolt = new THREE.LineSegments(geo, mat);
  bolt.name = 'Разряд над долиной';
  bolt.frustumCulled = false;
  bolt.renderOrder = 4;
  // A narrow HDR-like halo around the ionised channel remains visible against daytime cloud.
  // Wide native GL lines are unavailable on many browsers, so the halo uses a view-facing ribbon.
  const haloGeo = new THREE.BufferGeometry(),
    max = 55 * 6;
  for (const [attribute, size] of [
    ['position', 3],
    ['along', 3],
    ['wing', 1],
  ])
    haloGeo.setAttribute(attribute, new THREE.BufferAttribute(new Float32Array(max * size), size));
  const haloMat = new THREE.ShaderMaterial({
    uniforms: { strength: { value: 0 } },
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec3 along; attribute float wing; varying float across;
      void main(){
        vec4 p=viewMatrix*vec4(position,1.), q=viewMatrix*vec4(position+along,1.);
        vec2 path=q.xy/max(.01,-q.z)-p.xy/max(.01,-p.z);
        vec2 normal=vec2(-path.y,path.x)/max(.00001,length(path));
        p.xy+=normal*wing*(.18+.003*max(0.,-p.z));
        across=wing;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying float across; uniform float strength;
      void main(){float r=abs(across), core=exp(-32.*r*r), halo=exp(-4.7*r*r);
        gl_FragColor=vec4(mix(vec3(.37,.49,.91),vec3(1.,1.,1.),core),strength*(.38*halo+.58*core));
        #include <colorspace_fragment>
      }`,
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.frustumCulled = false;
  halo.renderOrder = 4;
  bolt.add(halo);
  scene.add(bolt);
  return bolt;
}
function shapeFrontBolt(bolt, e, surface) {
  const position = bolt.geometry.attributes.position;
  const y = surface(e.x, e.z);
  const coords = [];
  let prev = [e.x, y, e.z];
  const forks = [];
  for (let i = 1; i <= 19; i++) {
    const next = [
      e.x + Math.sin(i * 0.75 + e.slot) * i * 0.49 + (frontHash(i, e.slot, 9) - 0.5) * 5,
      y + i * 3.6,
      e.z + i * 0.41 + (frontHash(i, e.slot, 17) - 0.5) * 6,
    ];
    coords.push(...prev, ...next);
    if (i === 9 || i === 15) forks.push({ root: next, i });
    prev = next;
  }
  for (const fork of forks) {
    prev = fork.root;
    for (let j = 1; j <= 8; j++) {
      const next = [
        prev[0] + (fork.i === 9 ? 1 : -1) * (1.2 + 2.4 * frontHash(j, e.slot, fork.i)),
        prev[1] - 0.5 - 2 * frontHash(j, e.slot, 66),
        prev[2] + (frontHash(j, e.slot, 109) - 0.45) * 3.5,
      ];
      coords.push(...prev, ...next);
      prev = next;
    }
  }
  position.array.set(coords);
  position.needsUpdate = true;
  bolt.geometry.setDrawRange(0, coords.length / 3);
  const ribbon = bolt.children[0].geometry,
    attr = ribbon.attributes;
  for (let i = 0; i < coords.length; i += 6) {
    const direction = [
      coords[i + 3] - coords[i],
      coords[i + 4] - coords[i + 1],
      coords[i + 5] - coords[i + 2],
    ];
    for (const [j, end, side] of [
      [0, 0, -1],
      [1, 1, -1],
      [2, 1, 1],
      [3, 0, -1],
      [4, 1, 1],
      [5, 0, 1],
    ]) {
      const k = i + j,
        at = i + 3 * end;
      attr.position.setXYZ(k, coords[at], coords[at + 1], coords[at + 2]);
      attr.along.setXYZ(k, ...direction);
      attr.wing.setX(k, side);
    }
  }
  for (const a of Object.values(attr)) a.needsUpdate = true;
  ribbon.setDrawRange(0, coords.length);
}
function updateFrontView(realm, s, front, altitude, surface) {
  const u = realm.airUniforms,
    seconds = countrySeconds(s);
  u.regionalScale.value = frontTurn / (front.march ? 610 : PERIOD);
  u.weatherTime.value = seconds;
  u.weatherActive.value = 1;
  u.weatherSite.value.set(front.x, front.z);
  u.groundFilm.value = front.wetness;
  u.groundPool.value = front.pools;
  frontFoliage.value.set(front.windX * front.gust, front.windZ * front.gust);
  const curtains = (realm.frontCurtains ||= buildFrontCurtains(realm.scene, u));
  curtains.visible = !s.inside && !s.dungeon;
  const rain = (realm.rain ||= buildFrontRain(realm.scene));
  rain.visible = front.rain > 0.015 && !s.inside && !s.dungeon;
  if (rain.visible) {
    const ru = rain.material.uniforms;
    ru.center.value.set(front.x, altitude, front.z);
    ru.flow.value.copy(frontFoliage.value).multiplyScalar(1.6);
    ru.clock.value = seconds;
    ru.fall.value = front.rain;
    ru.tint.value.copy(realm.scene.fog.color).lerp(realm.skylight.color, 0.55).multiplyScalar(1.25);
    const budget = prefs.quality === 'light' ? 620 : prefs.quality === 'high' ? 1900 : 1230;
    rain.geometry.setDrawRange(0, 6 * Math.ceil(budget * (0.045 + 0.955 * front.rain)));
  }
  const strike = countryStrike(s, seconds);
  const flash = strike?.flash || 0;
  u.skyFlash.value = (prefs.motion === false ? 0.13 : 0.64) * flash;
  if (flash > 0.015) {
    const bolt = (realm.frontBolt ||= buildFrontBolt(realm.scene));
    if (bolt.userData.strike !== strike.id) {
      shapeFrontBolt(bolt, strike, surface);
      bolt.userData.strike = strike.id;
    }
    bolt.material.opacity = Math.min(1, flash * 1.45);
    bolt.children[0].material.uniforms.strength.value = bolt.material.opacity;
    bolt.visible = true;
  } else if (realm.frontBolt) realm.frontBolt.visible = false;
}

// Two uneven banks of falling water hang under each cloud base. Their positions solve
// the same front equation as the rain on the player. Depth testing places them between
// distant hills and near trees; walking across the band eventually reaches its streaks.
function buildFrontCurtains(scene, air) {
  const vertices = [],
    indices = [],
    steps = 44;
  for (let band = -1; band <= 1; band++)
    for (const side of [-1, 1]) {
      const first = vertices.length / 3;
      for (let i = 0; i <= steps; i++) {
        const along = (i / steps - 0.5) * 610;
        vertices.push(along, 0, band + side * 0.135, along, 1, band + side * 0.135);
        if (i) {
          const n = first + i * 2;
          indices.push(n - 2, n - 1, n, n, n - 1, n + 1);
        }
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setIndex(indices);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      t: air.weatherTime,
      scaleField: air.regionalScale,
      observer: air.weatherSite,
      horizon: air.horizon,
      day: air.daylight,
      localRain: air.wet,
    },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    vertexShader: `
      uniform vec2 observer;uniform float t,scaleField;
      varying vec3 curtainPoint;varying float acrossBand;
      void main(){
        float focus=1.78+t*.0254+.28*sin(t*.0049);
        float nearestBand=floor(.5+(focus-(observer.x-observer.y)*scaleField)/6.2831853);
        float along=observer.x+observer.y+position.x;
        float phase=focus+.34*sin(along*scaleField+t*.0042);
        float cross=(phase-6.2831853*(nearestBand+position.z))/scaleField;
        vec2 p=vec2(along+cross,along-cross)*.5;
        float y=mix(-19.,44.+9.*sin(along*.027+t*.018),position.y);
        p.x-=.21*y;p.y+=.12*y;
        curtainPoint=vec3(p.x,y,p.y);acrossBand=position.y;
        gl_Position=projectionMatrix*viewMatrix*vec4(curtainPoint,1.);
      }`,
    fragmentShader: `
      uniform vec2 observer;uniform vec3 horizon;uniform float day,t,scaleField,localRain;
      varying vec3 curtainPoint;varying float acrossBand;
      void main(){
        float d=length(curtainPoint.xz-observer);
        float dist=smoothstep(21.,68.,d)*(1.-smoothstep(125.,202.,d));
        float s=curtainPoint.x+curtainPoint.z;
        float cell=.5+.5*sin(s*scaleField+.72*sin(t*.0091)+t*.0137);
        float stria=.49+.25*sin(s*.237+curtainPoint.y*.071+t*.36)+.18*sin(s*.393+t*.13+.55*sin(s*.051));
        float foot=smoothstep(-3.,11.,curtainPoint.y);
        float head=1.-smoothstep(.77,1.,acrossBand);
        float strength=dist*(.07+.14*cell)*(.64+.36*stria)*head*(.76+.24*foot)*(1.-.47*localRain);
        if(strength<.002)discard;
        vec3 rainTint=horizon*mix(.72,.88,cell)+vec3(.004,.009,.017)*(.28+.72*day);
        gl_FragColor=vec4(rainTint,strength);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'Дождевые полосы под облачной грядой';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  scene.add(mesh);
  return mesh;
}
