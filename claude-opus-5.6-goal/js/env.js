// Небо, солнце, смена дня и ночи, туман, факелы.
import { THREE, G, clamp, lerp, sstep, TAU } from './core.js';
import { SunLight } from '../vendor/three.min.js';
import { FU } from './flora.js';
import { AIR } from './gfx.js';
import { MAT } from './build.js';
import { U, elfW } from './world.js';

let sky, sun, hemi, lights = [], flames, FN = 0; const SD = new THREE.Vector3(), C = h => new THREE.Color(h);
const KEY = [ // час, зенит, горизонт, солнце, сила солнца, небо, земля, сила полусферы
  [0, 0x0b1230, 0x1c2848, 0x8fb0f0, .95, 0x5a72ac, 0x2c3448, 1.9], [4.6, 0x0f1838, 0x30385c, 0x8fb0f0, .85, 0x5e74a8, 0x2c3244, 1.8], [6, 0x3a5a94, 0xe0a078, 0xffb070, 1.6, 0x8aa0c8, 0x4a4438, 1.5], [8, 0x3f7ac0, 0xb8cfe0, 0xffe2b8, 3.3, 0xa8c4e8, 0x6a6248, 1.75],
  [12.5, 0x2f72c4, 0xb0cee6, 0xfff2dc, 3.9, 0xb0ccee, 0x746a4c, 1.85], [17, 0x3a72b4, 0xd2cdb8, 0xffdca0, 3.4, 0xa8bcdc, 0x6e5e42, 1.7], [19.2, 0x3a4a86, 0xe8885a, 0xff9048, 1.9, 0x8a88b0, 0x4e4038, 1.45], [20.6, 0x141c42, 0x4a3e60, 0x93a4e4, .85, 0x6070a4, 0x2c3040, 1.75], [24, 0x0b1230, 0x1c2848, 0x8fb0f0, .95, 0x5a72ac, 0x2c3448, 1.9]].map(k => [k[0], C(k[1]), C(k[2]), C(k[3]), k[4], C(k[5]), C(k[6]), k[7]]);
export function buildEnv(scene) {
  sun = new SunLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.far = 170; sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; sun.shadow.radius = 1.6; scene.add(sun); G.sun = sun;
  hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.5); scene.add(hemi); scene.fog = new THREE.Fog(0xb0cee6, 60, 760);
  for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xff9040, 0, 17, 1.6); scene.add(l); lights.push(l); }
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uZ: { value: C(0) }, uH: { value: C(0) }, uS: { value: SD }, uSC: { value: C(0) }, uT: U.time, uN: { value: 0 }, uV: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 vD; uniform vec3 uZ,uH,uS,uSC; uniform float uT,uN,uV;
    #include <common>
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=n(p)*a;p=p*2.03+7.1;a*=.5;}return s;}
    void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); vec3 c=mix(uH,uZ,pow(smoothstep(0.,.62,y),.62)); float sd=max(dot(d,normalize(uS)),0.); c+=uSC*(pow(sd,7.)*.16+pow(sd,60.)*.28)*(1.-uN*.8);
      if(uN>.5) c+=vec3(.9,.93,1.)*smoothstep(.99935,.9995,sd); else c+=uSC*14.*smoothstep(.99955,.9998,sd);
      if(uN>.01&&d.y>0.){vec2 q=d.xz/(d.y+.35)*70.; vec2 i=floor(q); float r=h(i); float s=smoothstep(.985,1.,r)*smoothstep(.32,.0,length(fract(q)-.5)); c+=vec3(.8,.88,1.)*s*uN*(.6+.4*sin(uT*2.+r*900.))*smoothstep(0.,.25,d.y);}
      if(d.y>.015){vec2 q=d.xz/(d.y+.12)*1.15+vec2(uT*.0035,uT*.001); float f=fb(q*1.3+fb(q*2.)*.5); float a=smoothstep(.46-.3*uV,.78-.3*uV,f)*smoothstep(.015,.2,d.y); float li=fb(q*1.3+normalize(uS.xz+.001)*.12); vec3 cc=mix(uH*.95+uSC*.13,uH*.55+uZ*.35,smoothstep(.35,.75,li)); c=mix(c,cc,a*.88);}
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), m); sky.frustumCulled = false; sky.renderOrder = 10; scene.add(sky);
  // пламя: билборды
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); FN = G.torches.length; const a = new Float32Array(FN * 4); G.torches.forEach((t, i) => a.set([t.x, t.y, t.z, (t.big || .3) * (t.big > 1 ? 1.1 : 1)], i * 4)); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = FN;
  flames = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: U.time, uR: { value: new THREE.Vector3() } }, vertexShader: 'attribute vec4 iA; uniform vec3 uR; varying vec2 vU; varying float vS; void main(){vU=position.xy; vS=iA.x*3.1+iA.z; float s=iA.w; vec3 p=iA.xyz+uR*position.x*s*1.15+vec3(0.,(position.y-.12)*s*1.9,0.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}', fragmentShader: 'uniform float uT; varying vec2 vU; varying float vS; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} void main(){vec2 u=vU; float w=n(vec2(u.x*3.+vS,u.y*2.6-uT*3.2+vS))*.6+n(vec2(u.x*7.,u.y*5.-uT*5.+vS))*.4; float x=abs(u.x+(w-.5)*.45*u.y)*2.; float b=(1.-smoothstep(.0,.72*(1.-u.y*.85),x))*smoothstep(0.,.12,u.y); b*=smoothstep(1.,.35,u.y+w*.5); vec3 c=mix(vec3(1.,.16,.02),vec3(1.,.78,.3),b)*b*2.4; gl_FragColor=vec4(c,b);}' })); flames.frustumCulled = false; scene.add(flames);
}
const hs = {}, c1 = C(0), fogC = C(0), v = new THREE.Vector3(); let next = 0, near = [];
export function updateEnv(cam, dt) {
  const h = G.hour; let i = 0; while (i < KEY.length - 2 && KEY[i + 1][0] <= h) i++; const a = KEY[i], b = KEY[i + 1], t = (h - a[0]) / (b[0] - a[0]);
  const night = 1 - sstep(5, 6.6, h) + sstep(19.4, 20.8, h); U.night.value = night; const day = h > 5.3 && h < 20;
  const ang = day ? (h - 5.3) / 14.7 * Math.PI : ((h < 12 ? h + 24 : h) - 20) / 9.3 * Math.PI; SD.set(Math.cos(ang) * .95, Math.max(.1, Math.sin(ang) * .92), .42).normalize();
  const fade = sstep(0, .07, day ? Math.min(h - 5.3, 20 - h) / 5 : .1 + 0 * h); const u = sky.material.uniforms; u.uZ.value.lerpColors(a[1], b[1], t); u.uH.value.lerpColors(a[2], b[2], t); u.uSC.value.lerpColors(a[3], b[3], t); u.uN.value = night;
  sun.position.copy(SD); sun.color.copy(u.uSC.value); sun.intensity = lerp(a[4], b[4], t) * (day ? .35 + .65 * fade : 1); hemi.color.lerpColors(a[5], b[5], t); hemi.groundColor.lerpColors(a[6], b[6], t); hemi.intensity = lerp(a[7], b[7], t); if (G.rain > 0) { sun.intensity *= 1 - G.rain * .72; const g0 = u.uH.value.getHSL(hs).l; c1.setRGB(g0 * .82, g0 * .88, g0 * .96); u.uH.value.lerp(c1, G.rain * .75); u.uZ.value.lerp(c1.multiplyScalar(.7), G.rain * .75); } u.uV.value = G.rain;
  const w = elfW(cam.x, cam.z); fogC.copy(u.uH.value).lerp(c1.setRGB(.2, .3, .2).multiplyScalar(.2 + u.uH.value.g), w * .28); G.scene.fog.color.copy(fogC); G.scene.fog.near = lerp(50, 22, w); G.scene.fog.far = lerp(780, 430, w) * lerp(1, .8, night) * (G.viewK || 1);
  const low = 1 - sstep(.12, .62, SD.y); AIR.uSunD.value.copy(SD); AIR.uSunG.value.copy(sun.color).multiplyScalar((day ? .32 + low * .75 : .1) * (1 - night * .5) * (1 - G.rain * .8)); AIR.uZen.value.copy(u.uZ.value); AIR.uHor.value.copy(u.uH.value); AIR.uCloud.value = (day ? .42 : 0) * (1 - low * .6) * (1 - G.rain * .5); AIR.uTm.value = U.time.value; AIR.uWet.value = G.rain; const dawn = sstep(4.5, 6.2, h) * (1 - sstep(7.4, 10, h)); AIR.uMist.value = .16 + dawn * .55 + night * .2 + w * .16 + G.rain * .3; AIR.uMistC.value.copy(u.uH.value).multiplyScalar(.96);
  FU.uSun.value.copy(SD); FU.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity); FU.uSky.value.copy(hemi.color).multiplyScalar(hemi.intensity); FU.uGnd.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity);
  if (MAT.glow) MAT.glow.emissiveIntensity = night * 1.5;
  sky.position.copy(cam); const m = G.camera.matrixWorld.elements; flames.material.uniforms.uR.value.set(m[0], 0, m[2]).normalize();
  next -= dt; if (next < 0) { next = .4; near = G.torches.map(q => [q, (q.x - cam.x) ** 2 + (q.z - cam.z) ** 2 + ((q.y - cam.y) * 2) ** 2]).filter(q => q[1] < 2400).sort((x, y) => x[1] - y[1]).slice(0, 4).map(q => q[0]); }
  lights.forEach((l, i) => { const q = near[i]; if (!q) { l.intensity = 0; return; } const s = q.big || .3; l.position.set(q.x, q.y + .5 + s * .4, q.z); l.intensity = (6 + s * 14) * (.35 + night * .9) * (.86 + .14 * Math.sin(U.time.value * 11 + q.x) + .08 * Math.sin(U.time.value * 23 + q.z)); });
}
export const sunDir = SD;
