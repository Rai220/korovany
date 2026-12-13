'use strict';
const skies = [
  { name: 'Ясно', rain: 0, wind: 0.31, cloud: 0.06, duration: 69 },
  { name: 'Ветер', rain: 0, wind: 1, cloud: 0.38, duration: 27 },
  { name: 'Ливень', rain: 0.86, wind: 0.65, cloud: 0.85, duration: 36 },
  { name: 'Гроза', rain: 1, wind: 1.16, cloud: 1, duration: 34 },
  { name: 'После дождя', rain: 0.016, wind: 0.24, cloud: 0.1, duration: 86 },
  { name: 'Туман', rain: 0, wind: 0.12, cloud: 0.48, duration: 32 },
];
function morning() {
  return {
    hour: 9.14,
    day: 1,
    season: 0,
    left: 81,
    wind: 0.31,
    rain: 0,
    wet: 0,
    cloud: 0.06,
    mist: 0,
    flash: 0,
    thunder: 4.3,
  };
}
function clockText(w) {
  return ('' + floor(w.hour)).padStart(2, '0') + ':' + ('' + floor((w.hour * 60) % 60)).padStart(2, '0');
}
function nextWeather(w, idx = (w.season + 1) % skies.length) {
  w.season = idx;
  w.left = skies[idx].duration;
  if (!inside)
    ui.notify(
      skies[idx].name +
        [
          ' · Хорошая погода для перегона',
          ' · Планер летит дальше',
          ' · На мокрой дороге коровы скользят',
          ' · Следите за вспышками',
          ' · Снова поют птицы',
          ' · Держитесь ближе к дороге',
        ][idx]
    );
}
const secondsPerHour = 28;
function weatherStep(g, dt) {
  const w = g.s.weather,
    t = g.s.time;
  if (!g.trial) w.hour += dt / secondsPerHour;
  if (w.hour >= 24) {
    w.hour -= 24;
    w.day++;
  }
  if ((w.left -= dt) <= 0) nextWeather(w);
  const forecast = skies[w.season];
  for (const k of ['wind', 'rain', 'cloud', 'mist'])
    w[k] = mix(w[k], k === 'mist' ? +(w.season === 5) : forecast[k], 1 - Math.exp(-dt * 0.49));
  w.wet = mix(w.wet ?? 0, w.rain, 1 - Math.exp(-dt * (w.rain > (w.wet ?? 0) ? 0.284 : 0.036)));
  w.flash = max(0, w.flash - dt * 4.3);
  if (w.season === 3 && !inside && (w.thunder -= dt) <= 0) {
    w.thunder = 5 + Math.random() * 6;
    w.flash = 0.79;
    ui.audio.play('thunder');
    if (g.tales && !g.trial) g.tales.lightning();
  }
}
let skyLibrary;
async function prepareSky() {
  skyLibrary = await Promise.all(
    ['kloofendal_48d_partly_cloudy', 'wasteland_clouds', 'kloofendal_overcast', 'qwantani_moonrise'].map(
      async (key) => {
        const map = await surfaceImage(window.clouds[key + '_puresky.sky'], false, true);
        map.wrapS = T.RepeatWrapping;
        return map;
      }
    )
  );
  delete window.clouds;
  const env = canvas(512, 256);
  env.getContext('2d').drawImage(skyLibrary[0].image, 0, 0, 512, 256);
  const sky = new T.CanvasTexture(env);
  sky.mapping = T.EquirectangularReflectionMapping;
  sky.colorSpace = T.SRGBColorSpace;
  scene.environment = sky;
  scene.environmentIntensity = 0.263;
}
function sky(parent) {
  const m = new T.ShaderMaterial({
    side: T.BackSide,
    fog: false,
    depthWrite: false,
    uniforms: {
      art: { value: skyLibrary[0] },
      golden: { value: skyLibrary[1] },
      storm: { value: skyLibrary[2] },
      stars: { value: skyLibrary[3] },
      skyTime: climate.time,
      sunDir: climate.sun,
      daylight: climate.light,
      dusk: climate.dusk,
      flash: climate.flash,
      clouds: { value: 0 },
      rain: climate.rain,
      mist: { value: new T.Color() },
    },
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform sampler2D art,golden,storm,stars;
      uniform vec3 sunDir,mist;
      uniform float skyTime,daylight,dusk,flash,clouds,rain;
      void main(){
        vec3 d=normalize(ray);
        float u=atan(d.x,d.z)*.1591549431;
        float v=.512+asin(clamp(d.y,-1.,1.))*.318309886;
        float yaw=atan(sunDir.x,sunDir.z)*.1591549431;
        vec2 uv=vec2(u-yaw+.61+skyTime*.000141,max(.519,v));
        vec2 dx=clamp(dFdx(uv),vec2(-.0039),vec2(.0039));
        vec2 dy=clamp(dFdy(uv),vec2(-.0039),vec2(.0039));
        float rim=1.-smoothstep(.01,.61,d.y);
        float spot=max(.0,dot(sunDir,d));
        float haze=.125+.641*dusk+.16*rim;
        vec3 blue=textureGrad(art,uv,dx,dy).rgb*vec3(.852,1.146,1.143);
        vec3 amber=textureGrad(golden,uv,dx,dy).rgb;
        vec3 c=mix(blue,amber,haze);
        c*=1.+.251*rim;
        vec3 night=textureGrad(stars,uv+vec2(.48,0.),dx,dy).rgb*vec3(.072,.125,.202);
        vec3 grey=textureGrad(storm,uv+vec2(.000447*skyTime,0.),dx,dy).rgb;
        grey*=vec3(.412,.538,.695)*(.291+.83*daylight);
        c=mix(night,c,daylight);
        c=mix(c,grey,clouds*.976);
        c+=vec3(1.62,1.191,.685)*(1.-clouds)*(.416*pow(spot,51.)+2.3*pow(spot,1349.));
        c+=max(.0,1.-daylight)*pow(max(0.,-dot(d,sunDir)),567.)*vec3(.49,.62,.67);
        c+=flash*vec3(.67,.85,1.);
        c=mix(mist,c,smoothstep(-.09,.109,d.y));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });

  m.userData.dispose = true;
  const dome = mesh(parent, new T.SphereGeometry(791, 42, 24), m);
  dome.castShadow = dome.receiveShadow = false;
  dome.renderOrder = 6;
  return dome;
}
const sunColors = {
  fogDay: new T.Color('#a1bed5'),
  fogRain: new T.Color('#8192a4'),
  fogNight: new T.Color('#263962'),
  fogDusk: new T.Color('#f0b188'),
  ambDay: new T.Color('#d1eeff'),
  ambNight: new T.Color('#839ee9'),
  ambRain: new T.Color('#b1c3d8'),
  groundDay: new T.Color('#f3cd95'),
  groundNight: new T.Color('#816688'),
  sunDay: new T.Color('#ffecd1'),
  sunNight: new T.Color('#98bdff'),
  sunDusk: new T.Color('#ff915a'),
};
function updateSkies(wld, pos, t, w) {
  if (!w) w = morning();
  const a = ((w.hour - 6) * PI) / 12,
    day = smooth(-0.21, 0.17, sin(a)),
    dusk = gauss(sin(a), 0.265);
  climate.time.value = t;
  climate.light.value = day;
  climate.dusk.value = dusk;
  climate.rain.value = w.rain;
  climate.wet.value = max(w.wet || 0, w.rain * 0.767);
  climate.wind.value = w.wind;
  climate.flash.value = w.flash;
  climate.player.value.set(pos.x, surface(pos.x, pos.z) + pos.lift, pos.z);
  const direction = climate.sun.value.set(-1.21 * cos(a), 0.96 * sin(a), 0.49 * cos(a) + 0.22).normalize();
  const c = sunColors;
  scene.environmentIntensity = lowDetail ? 0 : 0.042 + 0.394 * day - 0.113 * day * w.rain;
  scene.fog.color
    .copy(c.fogNight)
    .lerp(c.fogDay, day)
    .lerp(c.fogDusk, dusk * 0.67)
    .lerp(c.fogRain, w.cloud * day * 0.87);
  const high = smooth(9, 54, camera.position.y);
  scene.fog.density = 0.00352 - 0.00138 * high + 0.00286 * w.cloud + 0.00176 * (1 - day) + w.mist * 0.017;
  wld.dome.position.copy(camera.position);
  wld.dome.material.uniforms.clouds.value = w.cloud;
  wld.dome.material.uniforms.mist.value.copy(scene.fog.color);
  const x = Math.round(pos.x * 16) / 16,
    z = Math.round(pos.z * 16) / 16,
    y = (wld.court?.y ?? altitude(x, z)) + pos.lift * 0.7;
  const sun = wld.sun,
    hemi = wld.ambient;
  sun.color
    .copy(c.sunNight)
    .lerp(c.sunDay, day)
    .lerp(c.sunDusk, dusk * 0.88);
  sun.position.copy(direction).multiplyScalar(sin(a) < 0 ? -43 : 43);
  sun.position.y = max(13, sun.position.y);
  // A light-space texel grid remains stable under camera motion. Snapping
  // X/Z independently in world space used to make the shadow edges shimmer.
  const target = sun.target.position.set(pos.x, y, pos.z);
  const stride = (sun.shadow.camera.right - sun.shadow.camera.left) / sun.shadow.mapSize.x;
  const forward = sun.position.clone().normalize();
  const across = vec(forward.z, 0, -forward.x).normalize();
  const up = vec().crossVectors(forward, across).normalize();
  for (const axis of [across, up]) {
    const t = target.dot(axis);
    target.addScaledVector(axis, Math.round(t / stride) * stride - t);
  }
  sun.position.add(target);
  sun.intensity = (0.621 + day * 3.671) * (1 - w.cloud * (wld.court ? 0.786 : 0.891)) + w.flash * 4;
  hemi.color
    .copy(c.ambNight)
    .lerp(c.ambDay, day)
    .lerp(c.ambRain, w.rain * 0.7);
  hemi.groundColor.copy(c.groundNight).lerp(c.groundDay, day);
  hemi.intensity = 0.726 + day * (0.664 + 0.329 * w.cloud * w.rain) + w.flash * 2.88;
  if (game?.opening?.raid) {
    const u = game.opening.time;
    // A leading shadow over Rizzi and a second over the escaping cattle.
    const shade = max(0.681 * gauss(u - 2.687, 0.244), 0.721 * gauss(u - 6.61, 0.766));
    sun.intensity *= 1 - shade;
    hemi.intensity *= 1 - 0.24 * shade;
  }
  edgeLight.value = 0.07 + 0.23 * day + 0.23 * dusk;
  wld.drops(t, w);
}
