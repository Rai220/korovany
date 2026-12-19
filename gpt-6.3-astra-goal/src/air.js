'use strict';
// A topographic chart shared by the light shafts and the distant slopes.
// R + G encode centimetre-scale ground, B adds local vapour above rivers.
// A stores the height of buildings and tree crowns for distant shading.
const cloudChart = { value: null };
function mapValleyLight(w) {
  const n = SIDE,
    data = new Uint8Array(n * n * 4);
  const point = (x, z) => 4 * ((z + FIELD) * n + x + FIELD);
  for (let z = -FIELD; z <= FIELD; z++)
    for (let x = -FIELD; x <= FIELD; x++) {
      const i = point(x, z),
        h = altitude(x, z);
      const base = clamp(h + 16, 0, 254);
      data[i] = floor(base);
      data[i + 1] = Math.round(255 * (base - floor(base)));
      const steam = h < 22 ? 1 - smooth(-0.9, 8, waterInfo(x, z).d) : 0;
      data[i + 2] = Math.round(255 * steam);
      data[i + 3] = Math.round(base);
    }
  const cast = (ox, oz, u, v, top, round) => {
    for (let z = max(-FIELD, Math.ceil(oz - v)); z <= min(FIELD, oz + v); z++)
      for (let x = max(-FIELD, Math.ceil(ox - u)); x <= min(FIELD, ox + u); x++) {
        const shape = round ? 1 - ((x - ox) / u) ** 2 - ((z - oz) / v) ** 2 : 1;
        if (shape <= 0) continue;
        const i = point(x, z) + 3;
        const h = round ? top - (1 - sqrt(shape)) * v : top;
        data[i] = max(data[i], clamp(Math.round(h + 16), 0, 255));
      }
  };
  for (const b of w.blocks) {
    if (b.kind === 'tree' || b.kind === 'bank' || b.top < 1.038 || max(b.w, b.d) < 0.52) continue;
    cast(b.x, b.z, b.w, b.d, b.top, false);
  }
  for (const tree of w.grove.list) {
    const t = orchard[tree.k];
    const r = t.width * tree.s * (t.fir ? 0.562 : 0.752);
    cast(tree.x, tree.z, r, r, tree.y + t.height * tree.s * (t.fir ? 0.766 : 0.889), true);
  }
  const light = new T.DataTexture(data, n, n, T.RGBAFormat);
  light.magFilter = light.minFilter = T.LinearFilter;
  light.needsUpdate = true;
  cloudChart.value = light;
  return light;
}
const sunOverHills = `
 uniform highp sampler2D cloudChart;
 uniform highp sampler2D mapNow, mapThen;
 uniform vec3 fieldSun;
 uniform float mapPhase;
 uniform bool useAtlas;
 varying float hillShade;
 float horizon(vec3 p){
   if(fieldSun.y<.001)return 1.;
   float distanceFromEye=length(p.xz-cameraPosition.xz);
   float distant=smoothstep(12.,28.,distanceFromEye);
   if(useAtlas){
     vec2 uv=(p.xz+176.5)/353.;
     vec3 rays=mix(texture2D(mapThen,uv).rgb,texture2D(mapNow,uv).rgb,mapPhase);
     return rays.r*mix(1.,rays.g,.565*distant)*mix(.644,1.034,rays.b);
   }
   if(fieldSun.y>.924)return 1.;
   float ridge=1.;
   for(int j=0;j<4;j++){
      float h=2.3+float(j*j)*5.72;
      vec3 q=p+fieldSun*h;
      vec4 relief=texture2D(cloudChart,(q.xz+176.5)/353.);
      float earth=relief.r*255.+relief.g-16.;
      ridge=min(ridge,smoothstep(-.926-h*.071,.611+h*.044,q.y-earth+.328));
   }
   return ridge;
 }
`;
// A separate pass at quarter resolution integrates air along the viewing
// ray, comparing samples against the EXISTING directional shadow map.
// Alpha holds the ray length, used to reject leaks around a near silhouette.
const airVertex = `
  varying vec2 point;
  varying vec3 beam;
  uniform mat4 rayMatrix;
  void main(){
    point=uv;
    beam=(rayMatrix*vec4(position.xy,1.,1.)).xyz;
    gl_Position=vec4(position.xy,0.,1.);
  }
`;
const valleyAir = `
 varying vec2 point;varying vec3 beam;
 uniform highp sampler2DShadow canopy;
 uniform sampler2D topography,depthBuffer,dust;
 uniform vec2 rangeZ;
 uniform vec3 eyePos,source;
 uniform mat4 sunMatrix;
 uniform float t,day,dusk,rain,haze,strength;
 void main(){
    float z=texture2D(depthBuffer,point).r;
    float limit=rangeZ.x*rangeZ.y/(rangeZ.y-z*(rangeZ.y-rangeZ.x));
    float d=min(54.,limit*length(beam));
    vec3 dir=normalize(beam);
    float angleOfLight=max(dot(dir,source),0.);
    float phase=.278+.576*angleOfLight*angleOfLight+1.862*pow(angleOfLight,16.);
    vec3 blue=mix(vec3(.146,.234,.361),vec3(.259,.361,.518),day);
    vec3 gold=mix(vec3(1.091,.923,.673),vec3(1.348,.585,.218),dusk);
    vec3 sunlight=mix(vec3(.267,.451,.717),gold,day)*phase*strength;
    float stride=d/13.;
    float offset=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    vec3 q=eyePos+dir*stride*(.136+offset*.719);
    vec3 sun=(sunMatrix*vec4(q,1.)).xyz;
    vec3 stepSun=mat3(sunMatrix)*(dir*stride);
    vec3 total=vec3(0.);
    float clear=1.;
    for(int i=0;i<13;i++){
      vec4 field=texture2D(topography,(q.xz+176.5)/353.);
      float land=field.r*255.+field.g-16.;
      float depth=max(0.,q.y-land);
      float fog=exp(-.147*depth);
      vec3 drift=texture2D(dust,vec2(q.x+.543*q.y,q.z)*.0297-vec2(.0087*t,.0031*t)).rgb;
      float curls=smoothstep(.176,.727,drift.r+.23*drift.b-.087);
      float vapour=field.b*(.944+1.773*dusk+1.21*rain)*exp(-depth*.628);
      float rho=.148+fog*(.222+.612*curls)+vapour*(.623+curls*.857)+haze*fog*(.813+1.112*curls);
      float mask=1.-smoothstep(.38,.5,max(abs(sun.x-.5),abs(sun.y-.5)));
      float lit=texture(canopy,sun+vec3(0.,0.,-.00037));
      float shade=mix(.437,lit,mask);
      float power=stride*rho*.00355;
      total+=clear*power*(blue*.293+sunlight*shade);
      clear*=1.-power*.791;
      q+=dir*stride;sun+=stepSun;
    }
    gl_FragColor=vec4(total,d/54.);
  }
`;
class AerialLight {
  constructor(depth, target) {
    this.target = target;
    const knobs = {
      canopy: null,
      topography: null,
      depthBuffer: depth,
      dust: grain(),
      rangeZ: new T.Vector2(),
      eyePos: vec(),
      source: vec(),
      rayMatrix: new T.Matrix4(),
      sunMatrix: new T.Matrix4(),
      t: 0,
      day: 1,
      dusk: 0,
      rain: 0,
      haze: 0,
      strength: 0,
    };
    this.u = Object.fromEntries(Object.entries(knobs).map(([k, v]) => [k, { value: v }]));
    this.pass = new T.ShaderMaterial({
      uniforms: this.u,
      vertexShader: airVertex,
      fragmentShader: valleyAir,
      depthTest: false,
      depthWrite: false,
    });
  }
  render(c, w, h) {
    const knobs = c.finish.uniforms;
    const enabled =
      !budget.pressure &&
      !inside &&
      world.sun.shadow.map?.depthTexture?.compareFunction === T.LessEqualCompare;
    knobs.airLive.value = enabled ? 1 : 0;
    if (!enabled) return;
    const u = this.u,
      sun = world.sun;
    u.canopy.value = sun.shadow.map.depthTexture;
    u.sunMatrix.value.copy(sun.shadow.matrix);
    u.source.value.copy(sun.position).sub(sun.target.position).normalize();
    u.rayMatrix.value.copy(camera.matrixWorld).setPosition(0, 0, 0).multiply(camera.projectionMatrixInverse);
    u.eyePos.value.copy(camera.position);
    u.rangeZ.value.set(camera.near, camera.far);
    u.topography.value = world.lightChart;
    u.day.value = climate.light.value;
    u.dusk.value = climate.dusk.value;
    u.rain.value = climate.rain.value;
    u.haze.value = game.s.weather.mist || 0;
    u.strength.value = (0.142 + 0.939 * u.day.value + 0.516 * u.dusk.value) * (1 - 0.871 * u.rain.value);
    u.t.value = game.s.time;
    c.blit(this.pass, this.target, max(2, w >> 2), max(2, h >> 2));
  }
}
