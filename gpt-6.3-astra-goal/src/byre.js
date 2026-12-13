'use strict';
// The barn sits just above the south bank. Its open central aisle is the
// cattle exit and remains accessible on foot once the ridgepole falls.
const hayloft = { x: -10.38, y: 3.89, z: 22.92 };
const firstCinder = 5.19;
// A night at camp can pass between two simulation frames. Count skipped
// daylight as well as the continuous seconds since the strike.
function dateFire(state, age) {
  const w = state.weather;
  state.byre = {
    ignition: state.time - age,
    bell: false,
    litHour: w.day * 24 + w.hour - age / secondsPerHour,
  };
}
function burnAge(state, t) {
  const b = state?.byre;
  if (!b) return -100;
  const w = state.weather;
  const age = t - b.ignition;
  return b.litHour == null ? age : max(age, (w.day * 24 + w.hour - b.litHour) * secondsPerHour);
}
const barnIntensity = (age) => smooth(-0.04, 0.49, age) * (1 - smooth(9, 32, age));
function barnHeight(h, life) {
  const eave = h - min(2.96, max(0, h - 1.62)) * smooth(2.244, 4.71, life);
  // Once the trusses have fallen, the last fire is down on the coals.
  return mix(eave, min(eave, 0.17), smooth(8.64, 16.4, life));
}
const barnScale = (life, heat) => (0.043 + smooth(0, 0.741, life)) * heat;
function burnTimber(age) {
  const m = craftMat.clone();
  m.userData.dispose = true;
  m.userData.timber = true;
  m.customProgramCacheKey = () => 'south-bank-timber';
  m.onBeforeCompile = (s) => {
    craftMat.onBeforeCompile(s);
    s.uniforms.burnTime = age;
    s.uniforms.knots = { value: grain() };
    s.vertexShader =
      'varying vec3 board;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nboard=(modelMatrix*vec4(position,1.)).xyz;'
      );
    s.fragmentShader =
      'uniform float burnTime;uniform sampler2D knots;varying vec3 board;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    vec3 wood=board-vec3(${hayloft.x},${hayloft.y},${hayloft.z});
    vec2 fibre=vec2(wood.x+.53*wood.z,wood.y-.42*wood.z);
    vec3 ash=texture2D(knots,fibre*.101).rgb;
    float range=length((wood-vec3(1.62,6.35,-.72))*vec3(.83,1.22,.52));
    float front=burnTime*2.73-range*.86-1.82*ash.r+1.13*ash.b;
    float scar=smoothstep(-.4,.92,front);
    float glow=(1.-smoothstep(.23,2.2,abs(front)))*smoothstep(-.01,.34,burnTime);
    float embers=scar*(1.-smoothstep(4.,21.,burnTime))*smoothstep(.57,.85,ash.g);
    outgoingLight*=mix(vec3(1.),vec3(.119,.089,.078)+.119*ash.r,scar);
    outgoingLight+=vec3(1.,.169,.012)*(glow*(.061+1.57*ash.g*ash.g)+embers*.96);
    #include <opaque_fragment>`
      );
  };
  return m;
}

// A wind-sheared smoke column with staggered sources. Particles are billows
// with dark cores and thin edges catching the light from the ridge below.
function blackSmoke(p, age) {
  const r = rng(4833),
    a = [];
  for (let i = 0; i < 56; i++) a.push(r(), r(), r(), r());
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(new Float32Array((a.length * 3) / 4), 3));
  geo.setAttribute('source', new T.Float32BufferAttribute(a, 4));
  const m = new T.ShaderMaterial({
    uniforms: {
      age,
      noise: { value: grain() },
      wind: climate.wind,
      light: climate.light,
      pixels: { value: 720 },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
     uniform float wind,age,pixels;
     attribute vec4 source;
     varying vec4 billow;
     varying float heat;
     void main(){
       float span=5.8+source.w*4.2;
       float t=age-.15-1.61*source.x;
       float f=fract(t/span+source.y);
       float lift=f*span;
       float head=mod(floor(t/span+source.y)*2.757+source.z*8.,6.28);
       float rise=lift*(2.52+source.x*1.3);
       vec3 q=vec3(mix(2.36,-3.9,source.x),4.86+rise,(source.z-.5)*3.51);
       q.x+=sin(head+lift*.86)*(.61+f*2.38)+lift*(.31+1.63*wind+.083*lift);
       q.z+=cos(lift*1.256+head)*(.414+1.4*f)+.32*lift;
       float size=(3.56+2.3*source.w)*(1.+f*2.19);
       vec4 eye=modelViewMatrix*vec4(q,1.);
       gl_Position=projectionMatrix*eye;
       gl_PointSize=clamp(size*pixels*projectionMatrix[1][1]*.5/max(.1,-eye.z),1.,481.);
       float density=step(lift,t)*smoothstep(.016,.79,lift)*(1.-smoothstep(.34,1.,f))*(1.-smoothstep(17.,46.,age-lift));
       billow=vec4(density,head,f,(source.y-.5)*.7*lift);
       heat=(1.-smoothstep(.37,2.12,lift))*(1.-smoothstep(8.,26.,age));
     }`,
    fragmentShader: `
     varying vec4 billow;
     varying float heat;
     uniform sampler2D noise;
     uniform float light,age;
     void main(){
       vec2 uv=gl_PointCoord-.5;
       if(dot(uv,uv)>.25||billow.x<.01)discard;
       float a=billow.w+billow.y;
       vec2 st=mat2(cos(a),-sin(a),sin(a),cos(a))*uv;
       vec3 n=texture2D(noise,st*.51+billow.y*.347+billow.z*.17).rgb;
       float cloud=1.-smoothstep(.152,.49,length(uv)+.483*(.51-n.r)+.14*(.51-n.b));
       float density=cloud*billow.x*(.252+.222*n.z);
       vec3 c=mix(vec3(.028,.024,.024),vec3(.274,.246,.21),.719*billow.z+.33*n.x-.31*uv.y)*(.25+.75*light);
       c+=vec3(.427,.072,.009)*heat*(n.g+uv.y+.263);
       gl_FragColor=vec4(c,density);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`,
  });
  m.userData.dispose = true;
  const pts = new T.Points(geo, m);
  pts.frustumCulled = false;
  pts.renderOrder = 7;
  p.add(pts);
  return pts;
}

class SouthBarn {
  constructor(w) {
    const { x, y, z } = hayloft;
    const p = (this.root = group(w.root, x, y, z));
    const age = (this.age = { value: -100 });
    const char = burnTimber(age);
    const timber = (p) => {
      const m = bakeCraft(p);
      m.material = char;
    };
    const r = rng(3001);
    const beam = (p, c, ...q) => clad(box(p, c, ...q), inlay.beam);
    const pole = (p, c, ...q) => clad(rod(p, c, ...q), inlay.wood);
    const siding = ['#995132', '#793c2a', '#85432c', '#a55636', '#7e3c29'];
    const plank = (p, c, ...q) => clad(box(p, c, ...q), inlay.wood);
    this.panels = [];
    this.gates = [];
    const shell = group(p);
    for (const sign of [-1, 1]) {
      const k = sign * 3.51;
      // Low rubble base, plank walls, open vents and a braced gallery.
      clad(box(shell, '#978577', 0, -0.13, k, 9.76, 0.91, 0.43), inlay.sandstone);
      for (let j = 0; j < 32; j++) {
        const h = j > 10 && j < 22 ? 2.62 : 3.39;
        const u = -4.65 + j * 0.3;
        beam(shell, siding[floor(5 * r())], u, 0.25 + h * 0.5, k, 0.284, h, 0.151, 0, 0.09 * (r() - 0.5));
        if (h === 2.62) beam(shell, '#3b2720', u, 3.27, k, 0.086, 0.91, 0.13);
      }
      for (const a of [0.37, 2.9, 3.68]) plank(shell, '#4f3524', 0, a, k, 9.93, 0.176, 0.341);
      for (let j = 0; j <= 4; j++) {
        let u = -4.7 + 2.35 * j;
        beam(shell, '#624128', u, 1.93, k, 0.253, 3.98, 0.296);
        if (j < 4)
          pole(
            shell,
            '#62422a',
            [u, 0.48, k + sign * 0.1],
            [u + 2.33, 2.87, k + sign * 0.1],
            0.119,
            0.119,
            5
          );
      }
      w.block(x, z + k, 4.84, 0.207, 4.45, 'barn');
      w.block(x - 4.7, z + sign * 2.679, 0.198, 0.911, 5.23, 'barn');
      w.block(x - 5.746, z + sign * 1.963, 0.841, 0.129, 3.344, 'barn');
      // Clipped triangular ends. Dark gaps between boards let light in.
      const u = sign * 4.695;
      for (let j = -12; j <= 12; j++) {
        const rise = 6.439 - abs(j) * 0.215;
        const sill = sign < 0 && abs(j) < 7 ? 3.378 : 0.02;
        const top = abs(j) < 3 ? 4.08 : rise;
        if (top > sill)
          beam(shell, siding[floor(r() * 5)], u, (sill + top) / 2, j * 0.277, 0.119, top - sill, 0.265);
        if (top < rise) {
          beam(shell, '#5b3822', u, (rise + 5.3) / 2, j * 0.277, 0.131, rise - 5.3, 0.27);
          plank(shell, '#513327', u, 4.661, j * 0.277, 0.176, 1.25, 0.062);
        }
      }
      for (const v of [-1, 1]) {
        beam(shell, '#482c1c', u + sign * 0.085, 1.95, v * 1.878, 0.271, 3.94, 0.234);
        pole(
          shell,
          '#6b472a',
          [u + sign * 0.115, 3.67, v * 3.75],
          [u + sign * 0.115, 6.573, 0],
          0.143,
          0.143,
          6
        );
        pole(
          shell,
          '#4c3124',
          [u + sign * 0.181, 3.79, 0],
          [u + sign * 0.181, 4.84, v * 2.06],
          0.105,
          0.105,
          5
        );
      }
      plank(shell, '#6a452c', u + sign * 0.1, 3.49, 0, 0.26, 0.246, 7.361);
      plank(shell, '#423226', u + sign * 0.181, 3.878, 0, 0.41, 0.136, 7.91);
      plank(shell, '#bf9157', u + sign * 0.15, 4.061, 0, 0.25, 0.099, 1.853);
      // Two swinging leaves hinge on the outside of the posts.
      const q = group(p, -4.866, 0, sign * 1.783);
      for (let j = 0; j < 6; j++)
        beam(q, siding[(j + 2) % 5], 0, 1.696, -sign * (j + 0.5) * 0.293, 0.139, 3.244, 0.281);
      for (const y of [0.43, 2.871]) {
        plank(q, '#583721', -0.093, y, -sign * 0.878, 0.109, 0.184, 1.78);
        box(q, '#373130', -0.161, y, -sign * 0.377, 0.038, 0.126, 0.74);
        cyl(q, '#342c27', -0.111, y, 0, 0.066, 0.073, 0.257);
      }
      pole(q, '#755338', [-0.153, 0.46, -sign * 0.09], [-0.153, 2.798, -sign * 1.664], 0.117, 0.117, 4);
      timber(q);
      this.gates.push({ q, sign });
      // Each roof bay folds about its own eave. Outer trusses stay standing.
      const tilt = Math.atan2(2.77, 3.55);
      for (let j = 0; j < 4; j++) {
        const section = group(p, -3.729 + 2.482 * j, 3.77, k);
        const slope = group(section);
        slope.rotation.x = sign * tilt;
        plank(slope, '#392b25', 0, 0, -2 * sign, 2.495, 0.144, 5.183);
        for (let n = 0; n < 12; n++) {
          const line = sign * (0.37 - 0.421 * n);
          const surface = ['#52372c', '#56392e', '#624133', '#694632'][floor(4 * r())];
          plank(slope, surface, 0, 0.131, line, 2.509, 0.102, 0.481, sign * 0.101);
          for (let m = 0; m < 4; m++) {
            const loc = -1.08 + 0.55 * m + 0.185 * (n % 2);
            box(slope, '#312521', loc, 0.193, line, 0.014, 0.016, 0.344, sign * 0.101);
          }
        }
        for (const a of [-1.142, 1.142]) plank(slope, '#402c20', a, -0.182, -1.989 * sign, 0.19, 0.237, 5.27);
        plank(slope, '#815434', 0, 0.161, -4.49 * sign, 2.54, 0.17, 0.188);
        timber(section);
        this.panels.push({
          section,
          sign,
          delay: 2.24 + 0.276 * (3 - j) + r() * 0.688,
          swing: 0.58 + r() * 0.52 + (j === 2 ? 0.461 : 0),
          twist: (r() - 0.5) * 0.37,
          j,
        });
      }
    }
    w.block(x + 4.73, z, 0.224, 3.61, 5.43, 'barn');
    for (let i = 0; i < 5; i++) {
      const u = -4.676 + i * 2.34;
      plank(shell, '#483225', u, 3.59, 0, 0.214, 0.245, 7.19);
      for (const s of [-1, 1])
        pole(shell, '#4c3523', [u, 2.512, s * 3.41], [u, 3.61, s * 2.22], 0.107, 0.113, 5);
    }
    for (const s of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        const u = -2.83 + 1.677 * j;
        const b = group(shell, u, 0.369, 2.812 * s);
        b.rotation.y = r() * 0.17 - 0.091;
        clad(box(b, '#ca9447', 0, 0, 0, 1.48, 0.751, 1.021), inlay.grass);
        for (const k of [-0.46, 0.46]) box(b, '#806330', k, 0, 0, 0.046, 0.772, 1.041);
      }
      w.block(x - 0.31, z + s * 2.808, 3.375, 0.53, 0.762, 'barn');
    }
    // Horn-shaped iron crest and a brass bell over the door.
    for (const s of [-1, 1]) {
      pole(shell, '#b78a54', [-4.983, 4.284, 0], [-4.989, 4.604, s * 0.492], 0.123, 0.102);
      pole(shell, '#d8ba86', [-4.989, 4.604, s * 0.492], [-4.979, 4.941, s * 0.59], 0.099, 0.01);
    }
    cyl(shell, '#b38d49', -5, 4.268, 0, 0.183, 0.274, 0.283);
    timber(shell);
    const ruins = (this.embers = group(p));
    const coal = rng(7731);
    for (let i = 0; i < 46; i++) {
      const side = i % 2 ? 1 : -1;
      const a = group(ruins, -2.889 + coal() * 6.991, 0.026 + coal() * 0.11, side * (1.786 + 0.81 * coal()));
      a.rotation.set(0.181 * coal(), -0.174 + coal() * 0.531, -0.084 + 0.14 * coal());
      clad(
        box(
          a,
          i % 3 ? '#322a25' : '#492e21',
          0,
          0,
          0,
          0.039 + coal() * 1.784,
          0.052 + coal() * 0.09,
          0.065 + coal() * 0.159
        ),
        inlay.beam
      );
    }
    for (let i = 0; i < 67; i++) {
      const at = rock(
        ruins,
        i % 7 ? '#251f1a' : '#54311c',
        -4.264 + coal() * 8.31,
        0.011,
        (coal() - 0.5) * 4.57,
        0.073 + coal() * 0.217,
        0.023 + coal() * 0.027,
        0.049 + coal() * 0.027
      );
      at.rotation.y = coal() * TAU;
    }
    bakeCraft(ruins);
    ruins.visible = false;
    this.fire = group(p);
    this.plumes = [];
    for (const [u, h, v, d, f, delay] of [
      [2.21, 5.04, -0.6, 5.42, 6.96, 0],
      [0.14, 5.44, 0.03, 4.77, 7.677, 0.25],
      [-1.818, 4.731, 0.81, 5.3, 5.71, 0.55],
      [3.56, 3.48, 3.628, 3.317, 5.67, 0.84],
      [-3.63, 3.42, 3.58, 3.67, 5.26, 1.293],
      [-4.703, 3.94, -1.976, 3.44, 6.1, 1.64],
      [-3.719, 4.22, -2.28, 4.07, 6.87, 1.13],
      [-1.47, 1.3, 2.75, 2.561, 5.49, 2.03],
      [1.96, 0.42, -2.689, 3.47, 5.52, 2.91],
      // The cattle are clear of the aisle before the burning straw falls.
      [0.389, 0.176, 0.056, 2.694, 2.57, 4.728],
      [-1.283, 0.121, 0.668, 1.77, 1.894, 5.127],
    ]) {
      const q = kindle(this.fire, u, h, v, d, f, 'twig', delay);
      if (softwareGraphics) q.children[0].material.uniforms.quality = { value: -1 };
      this.plumes.push({ q, h, delay, f, width: d });
    }
    this.smoke = blackSmoke(this.fire, age);
    this.chips = driftingAsh(this.fire, 7.61, 6.51, true, 0.36, false);
    this.chips.position.y = 3.31;
    this.radiance = shine(this.fire, 0, 6.8, 0, '#ff6421', 14, 0.49);
    this.bell = group(p, -4.091, 0.22, 0.26);
    cyl(this.bell, '#a97431', 0, 0.059, 0, 0.114, 0.198, 0.226, 12);
    cyl(this.bell, '#dfa94e', 0, -0.062, 0, 0.211, 0.22, 0.047, 12);
    cyl(this.bell, '#593623', 0, 0.167, 0, 0.07, 0.069, 0.09);
    rock(this.bell, '#423027', 0, -0.126, 0, 0.052, 0.076, 0.053);
    this.bell.rotation.x = 0.361;
    bakeCraft(this.bell);
    this.mark = shine(this.bell, 0, 0.294, 0, '#ffd271', 1.21, 0.731);
    this.gate = { x: x - 7.65, z, title: 'Сгоревший амбар' };
    this.clue = { x: x - 4.091, z: z + 0.26 };
    this.fire.visible = this.bell.visible = false;
  }
  sample(t, s, p) {
    const scar = s?.byre;
    const age = (this.age.value = burnAge(s, t));
    const d = dist(hayloft, p);
    const heat = (this.heat = barnIntensity(age));
    this.embers.visible = age > 4.512 && d < 49;
    if (this.embers.visible) this.embers.scale.y = smooth(4.511, 5.068, age);
    if (age < -1 && this.fixed === 'intact') return;
    this.bell.visible = age > 3.87 && !scar?.bell;
    this.mark.material.opacity = 0.63 + 0.19 * sin(t * 3.779);
    if (age > 60 && this.fixed === 'cold') return;
    this.fixed = age > 60 ? 'cold' : age < -1 ? 'intact' : '';
    for (const { q, sign } of this.gates) {
      const a = age - (sign > 0 ? 0.839 : 0.764);
      const swing = smooth(0, 0.46, a);
      q.rotation.y =
        sign * swing * (1.767 + 0.41 * sin((a - 0.38) * 9.7) * Math.exp(-max(0, a - 0.38) * 3.21));
    }
    for (const { section, sign, delay, swing, twist, j } of this.panels) {
      const u = smooth(0, 0.791, age - delay);
      const bend =
        u *
        u *
        (1 + 0.092 * sin(14.38 * max(0, age - delay - 0.723)) * Math.exp(-6 * max(0, age - delay - 0.723)));
      section.rotation.x = -sign * swing * bend;
      section.rotation.z = twist * bend;
      section.position.y = 3.77 - max(0, swing - 0.997) * 1.77 * bend;
      section.visible = j === 0 || swing < 0.854 || age < delay + 1.76;
    }
    this.fire.visible = age >= -0.05 && age < 56 && d < (lowDetail ? 57 : 117);
    if (!this.fire.visible) return;
    for (let i = 0; i < this.plumes.length; i++) {
      const { q, h, delay, f } = this.plumes[i];
      const a = age - delay;
      q.visible = a > 0 && heat > 0.008 && (d < 17 || i < 3 || (!lowDetail && d < 59));
      if (!q.visible) continue;
      const u = barnScale(a, heat);
      q.position.y = barnHeight(h, a);
      q.scale.set(u, u * (0.991 + 0.108 * sin(3.69 * t + f)), u);
    }
    this.chips.visible = this.radiance.visible = heat > 0.01;
    this.chips.position.y = 3.263 - 1.85 * smooth(2.46, 4.71, age);
    this.radiance.material.opacity = heat * (0.511 + 0.16 * sin(15 * t));
    this.smoke.material.uniforms.pixels.value = renderer.domElement.height;
    this.smoke.geometry.setDrawRange(0, softwareGraphics && lowDetail ? 22 : Infinity);
  }
  light(lights, personal, p) {
    if (!this.heat || inside || dist(p, hayloft) > 31) return;
    const flash = 1 - smooth(0.24, 0.82, this.age.value);
    const fall = smooth(2.476, 5, this.age.value);
    for (let i = 0; i < (lowDetail ? 1 : 2); i++) {
      const l = lowDetail ? personal : lights[i];
      l.position.set(
        hayloft.x + (i ? -5.2 : 1.64),
        hayloft.y + (i ? 4.17 : 7.23) - fall * 2.31,
        hayloft.z + (i ? 0.62 : 1.72)
      );
      l.color.set(i ? '#ff752c' : '#ff9735');
      l.distance = i ? 11.83 : 16.5;
      l.intensity =
        this.heat *
        heatPulse(this.age.value, i * 0.39) *
        (i ? 162 * smooth(0.51, 1.84, this.age.value) : 364 + 651 * flash);
    }
  }
}
