'use strict';
function gatherLights(wld) {
  const lights = [];
  const add = (x, y, z, color, height, power, reach) => {
    lights.push({ x, y, z, color, height, power, reach, fire: height === 1 });
  };
  for (const d of wld.doors) {
    add(d.x, altitude(d.x, d.z) + 2.05, d.z, '#ffa44b', 0, d.gem ? 18 : 17, d.gem ? 7.8 : 5.5);
  }
  for (let f = 0; f < 4; f++)
    for (const side of [-1, 1])
      for (const z of [3.184, 13.52]) {
        const v = atBase(f, 3.23 * side, z);
        add(v.x, altitude(v.x, v.z) + 2.86, v.z, '#ffae4b', 0, 27, 7.6);
      }
  for (const q of wld.bridgeLamps || []) add(q.x, q.y, q.z, '#ffb361', 1, 7.47, 6.46);
  for (const q of restSites) add(q.x, altitude(q.x, q.z) + 0.811, q.z, '#ff8827', 1, 8.52, 6.72);
  const signals = passFires.map((q) => {
    const [a, b] = standOffsets[q.i],
      x = q.x + a,
      z = q.z + b;
    return {
      ...q,
      x,
      z,
      y: altitude(x, z) + 1.83,
      color: '#ff9641',
      reach: 8.37,
      power: 12.41,
      fire: true,
      live: false,
    };
  });
  for (const b of wld.blazes)
    if (Math.hypot(b.x, b.z - chimeHill.z) < 17.91) {
      add(b.x, altitude(b.x, b.z) + 2.81, b.z, '#ff9842', 1, 13.6, 9.11);
      lights.at(-1).beacon = b;
    }
  const lamp = Array.from({ length: 2 }, () => {
    const light = new T.PointLight('#ffc680', 0, 6, 1.79);
    wld.root.add(light);
    return light;
  });
  const personal = new T.PointLight('#ffe3aa', 0, 6.42, 1.74);
  wld.root.add(personal);
  // Paint softly overlapping pools on the terrain for all further lights.
  const cv = canvas(1024, 1024),
    c = cv.getContext('2d');
  c.translate(512, 512);
  c.scale(512 / FIELD, 512 / FIELD);
  const repaint = () => {
    c.clearRect(-FIELD, -FIELD, FIELD * 2, FIELD * 2);
    for (const l of lights) {
      if (l.beacon?.out) continue;
      const hue = l.color,
        grad = c.createRadialGradient(l.x, l.z, 0, l.x, l.z, l.reach);
      grad.addColorStop(0, hue + 'fe');
      grad.addColorStop(0.56, hue + '64');
      grad.addColorStop(1, hue + '00');
      c.fillStyle = grad;
      c.fillRect(l.x - l.reach, l.z - l.reach, l.reach * 2, l.reach * 2);
    }
  };
  repaint();
  let towerVersion = 0;
  const map = new T.CanvasTexture(cv);
  map.flipY = false;
  hearths.value = map;
  return {
    update(t, p) {
      if (towerVersion !== wld.fireRing.version) {
        towerVersion = wld.fireRing.version;
        repaint();
        map.needsUpdate = true;
      }
      const dark = 1 - climate.light.value,
        w = dark + 0.226 * climate.rain.value;
      const g = game?.s?.hero === p ? game : null;
      const equipped = g && lanternVisible(g);
      const wave = equipped ? lanternPulse(g) : 0;
      if (equipped) {
        personal.position.copy(rizzi.lamp.location);
        personal.position.x += 0.243 * cos(p.yaw) + 0.039;
        personal.position.y += 0.32;
        personal.position.z += 0.073 - 0.143 * sin(p.yaw);
      } else personal.position.set(p.x, walkingSurface(p.x, p.z) + 1.739 + p.lift, p.z);
      personal.color.set('#ffb362');
      personal.distance = 6.78 + 8.32 * wave;
      personal.intensity = equipped ? 3.317 * heatPulse(t, 0.31) + wave * 42 : w * 0.42;
      const list = lights;
      const route = g?.s.nightRide,
        done = g?.s.lastRelay;
      for (const q of signals) {
        const index = route ? route.route.indexOf(q.i) : -1;
        q.live = route
          ? index >= 0 && (index < route.index || (index === route.index && route.heat > 0.021))
          : done?.until > t && done.route.includes(q.i);
        q.power = route && index === route.index ? route.heat * 13 : 13;
        if (q.live) list.push(q);
      }
      for (const l of lamp) l.visible = !lowDetail;
      // Keep the light count stable. Adding a point light in a storm
      // would invalidate every lit exterior material at the same time.
      personal.visible = true;
      let first = null,
        second = null;
      for (const v of lights) {
        if (v.beacon?.out) continue;
        v.dist = dist(p, v);
        if (!first || v.dist < first.dist) {
          second = first;
          first = v;
        } else if (!second || v.dist < second.dist) second = v;
      }
      while (lights.length && lights.at(-1).live) lights.pop();
      [first, second].forEach((v, i) => {
        const l = lamp[i];
        l.position.set(v.x, v.y, v.z);
        l.color.set(v.color);
        l.distance = v.reach;
        l.intensity =
          (v.fire ? (0.643 + 0.494 * w) * heatPulse(t, 0.51) : w) *
          v.power *
          (1 - smooth(6, 13, v.dist)) *
          (1 + 0.067 * sin(7.1 * t + i * 11) + 0.043 * cos(t * 12.91));
      });
      if (lowDetail) {
        // The single light in the direct pass covers both the lantern
        // and the nearest hearth. Only its colour and power change.
        const flame = lamp[0];
        const share = (1 - smooth(2.4, 5.8, first.dist)) * smooth(0.08, 2.9, flame.intensity) * (1 - wave);
        personal.position.lerp(flame.position, share);
        personal.color.lerp(flame.color, share);
        personal.distance = mix(personal.distance, flame.distance, share);
        personal.intensity = mix(personal.intensity, flame.intensity, share);
      }
      wld.barn?.light(lamp, personal, p);
      if (game?.hunt && onTheHill(game)) game.hunt.view.light(game.hunt, lamp, personal);
    },
    dispose() {
      map.dispose();
    },
  };
}
function fieldSwarm(parent) {
  const r = rng(9826);
  const records = Array.from({ length: 118 }, () => [r() * TAU, r(), r(), r(), r()]);
  const pts = new T.BufferGeometry();
  const points = new T.BufferAttribute(new Float32Array(3 * records.length), 3);
  pts.setAttribute('position', points);
  pts.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      records.flatMap((q, i) => new T.Color(['#ffec84', '#aceea5', '#6fffe8', '#fffec2'][i % 4]).toArray()),
      3
    )
  );
  const m = new T.PointsMaterial({
    size: 0.079,
    map: blob,
    transparent: true,
    vertexColors: true,
    opacity: 0.977,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const motes = new T.Points(pts, m);
  motes.frustumCulled = false;
  parent.add(motes);
  const butterfly = group();
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1;
    const col = '#fcf7ef';
    for (let j = 0; j < 2; j++) {
      const height = j ? 0.085 : -0.054,
        length = j ? 0.148 : 0.112;
      quad(
        butterfly,
        col,
        [0, 0, 0],
        [side * length * 0.68, 0.026, height * 1.312],
        [side * length, 0.04, height],
        [side * length * 0.65, 0.015, 0]
      );
    }
  }
  const paired = bake(butterfly);
  const wings = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  wings.userData.dispose = true;
  wings.onBeforeCompile = (s) => {
    s.uniforms.t = climate.time;
    s.vertexShader =
      'uniform float t;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
     vec3 transformed=position;
     float flap=sin(t*17.+instanceMatrix[3].z*3.);
     transformed.y+=.95*flap*abs(position.x);transformed.x*=1.-.7*flap*flap;
    `
      );
  };
  const flies = instances(parent, paired.geometry, wings, 26, false),
    tmp = new T.Object3D();
  const cols = ['#b87940', '#efc991', '#4e5953', '#bdbaa4'].map((v) => new T.Color(v));
  return {
    update(p, t) {
      const night = 1 - climate.light.value;
      flies.count = 0;
      flies.visible = night < 0.6 && climate.rain.value < 0.72;
      motes.visible = night > 0.04;
      m.opacity = night * 0.606;
      for (let i = 0; i < (motes.visible ? records.length : 26); i++) {
        const [a, k, u, v, z0] = records[i];
        const x = p.x - 18 + ((k * 36 + sin(t * 0.623 + a) * 1.636 - p.x + 1080) % 36),
          z = p.z - 18 + ((u * 36 + cos(0.723 * t + a) * 2 - p.z + 1080) % 36);
        const height = outdoorSurface(x, z) + (0.54 + z0 * 0.89) + sin(u + t * 1.37 + a) * 0.424;
        if (motes.visible) points.setXYZ(i, x, height + v * 0.74, z);
        if (i < 8 && flies.visible && waterInfo(x, z).d > -0.24) {
          tmp.position.set(x, height, z);
          tmp.rotation.set(
            0.274 + cos(t * 0.877 + a) * 0.324,
            a + 0.48 * sin(t + k),
            0.677 * cos(t * 0.81 + a)
          );
          tmp.scale.setScalar(0.194 + v * 0.181);
          tmp.updateMatrix();
          flies.setColorAt(flies.count, cols[i % cols.length]);
          flies.setMatrixAt(flies.count++, tmp.matrix);
        }
      }
      if (flies.instanceColor) flies.instanceColor.needsUpdate = true;
      flies.instanceMatrix.needsUpdate = points.needsUpdate = true;
    },
    dispose() {
      m.dispose();
    },
  };
}
// A forked tail, pale belly and rust throat survive a close fly-by.
// All six flocks share the same geometry and a single animated draw.
function swallowBody() {
  const p = group(),
    back = '#253342',
    mantle = '#344453',
    under = '#d7c9ad';
  const ellipsoid = (color, x, y, z, w, h, d, n = 0) => rock(p, color, x, y, z, w, h, d, n);
  ellipsoid(back, 0, 0.013, 0.008, 0.077, 0.062, 0.206, 1);
  ellipsoid(under, 0, -0.029, 0.048, 0.071, 0.056, 0.151, 1);
  ellipsoid(back, 0, 0.043, 0.163, 0.063, 0.065, 0.089, 1);
  ellipsoid('#a04723', 0, 0.014, 0.187, 0.061, 0.047, 0.068, 0);
  rod(p, '#302521', [0, 0.041, 0.221], [0, 0.036, 0.293], 0.032, 0.002, 6);
  for (let s of [-1, 1]) {
    ellipsoid('#15120f', 0.052 * s, 0.055, 0.202, 0.012, 0.012, 0.019);
    // Bend the leading edge at the carpal joint and taper to the wrist.
    const leading = [
      [0.041, 0.034, 0.143],
      [0.178, 0.077, 0.185],
      [0.313, 0.121, 0.173],
      [0.449, 0.135, 0.105],
      [0.566, 0.103, 0.034],
      [0.675, 0.041, -0.094],
      [0.738, -0.014, -0.199],
    ];
    const trailing = [
      [0.032, 0.026, -0.146],
      [0.187, 0.048, -0.113],
      [0.309, 0.087, -0.073],
      [0.427, 0.094, -0.078],
      [0.541, 0.068, -0.123],
      [0.647, 0.016, -0.172],
      [0.738, -0.014, -0.199],
    ];
    const flap = (edge, u) => {
      const t = clamp(u, 0, 0.9999) * (edge.length - 1),
        i = floor(t);
      const v = edge[i].map((x, j) => mix(x, edge[i + 1][j], t - i));
      v[0] *= s;
      return v;
    };
    const point = (u, v) => {
      const a = flap(leading, u),
        b = flap(trailing, u);
      return a.map((q, i) => mix(q, b[i], v) + (i === 1 ? 0.018 * sin(v * PI) : 0));
    };
    for (let j = 0; j < 6; j++) {
      const u = j / 6,
        v = (j + 1) / 6;
      quad(p, mantle, point(u, 0), point(v, 0), point(v, 0.423), point(u, 0.423));
      quad(p, back, point(u, 0.423), point(v, 0.423), point(v, 1), point(u, 1));
    }
    for (let i = 0; i < 15; i++) {
      const u = i / 15,
        w = (i + 0.946) / 15;
      const a = point(u, 0.38),
        b = point(w, 0.38),
        c = point(w, 1),
        d = point(u, 1);
      const length = 0.038 + 0.051 * smooth(0.47, 0.829, u);
      c[0] += s * length;
      c[2] -= 0.033;
      d[0] += s * length;
      d[2] -= 0.051;
      quad(p, i % 3 ? '#363b42' : '#494c52', a, b, c, d);
    }
    for (let i = 0; i < 5; i++) {
      const k = i / 4,
        c = s * (0.029 + 0.089 * k),
        h = -0.241 - 0.183 * k * k;
      quad(
        p,
        i % 2 ? mantle : back,
        [0.012 * s * i, 0.014, -0.092],
        [0.011 * s * (i + 1), 0.02, -0.101],
        [c + s * 0.012, 0.005 + 0.021 * k, h],
        [c - s * 0.013, 0.002 + 0.021 * k, h + 0.013]
      );
    }
  }
  return bake(p).geometry;
}
function swallows(parent) {
  const r = rng(8449);
  const geoBird = swallowBody();
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  m.userData.dispose = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.valleyClock = climate.time;
    s.vertexShader =
      'uniform float valleyClock;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      vec3 transformed=position;
      float phase=instanceMatrix[3].y*.847;
      float t=valleyClock;
      float flight=t*23.5+phase;
      float effort=smoothstep(-.662,.231,cos(3.87*t+phase));
      float distal=smoothstep(.28,.711,abs(position.x));
      float beat=.086+effort*(.883*sin(flight-distal*.872)-.093);
      float flex=max(0.,abs(position.x)-.073);
      // Fold the primaries a moment after the shoulder as the wing rises.
      transformed.x-=sign(position.x)*flex*(1.-cos(beat));
      transformed.y+=sin(beat)*flex;
      transformed.z-=distal*effort*.092*max(0.,cos(flight));
      transformed.y+=.038*sin(phase+2.1*t)*smoothstep(.193,.44,-position.z);
      transformed.y-=.023*effort*sin(flight+.695);
    `
      );
  };
  const flock = instances(parent, geoBird, m, 48, false);
  const v = new T.Object3D();
  const birds = Array.from({ length: 48 }, () => [r(), r(), r()]);
  return (t) => {
    flock.visible = climate.light.value > 0.12;
    if (!flock.visible) return;
    flock.count = 0;
    for (let i = 0; i < birds.length; i++) {
      if (lowDetail && i % 8 > 1) continue;
      const [u, w, k] = birds[i],
        f = floor(i / 8);
      const rate = 0.19 + 0.021 * f,
        a = t * rate + u * 0.448 + f * 0.89;
      const dx = 23 + 11 * k,
        dz = 18 + 10 * w;
      const x = [-35, 2, 58, -57, 34, 16][f] + dx * sin(a);
      const z = [-2, -25, 33, 56, -55, 81][f] + dz * cos(a);
      const span = clamp((camera.position.x - x) ** 2 + (camera.position.z - z) ** 2, 0, 1e6);
      if (span > (lowDetail ? 2116 : 11025)) continue;
      const h = max([14, 19, 26, 21, 31, 35][f], altitude(x, z) + 8.72);
      v.scale.setScalar(0.272 + 0.165 * k);
      v.position.set(x, h + 3 * w + 1.67 * cos(0.641 * t + u * 5), z);
      v.rotation.set(
        0.141 * sin(t * 0.641 + u * 5),
        Math.atan2(dx * cos(a), -dz * sin(a)),
        -0.258 - 0.221 * cos(0.336 * t + u),
        'YXZ'
      );
      v.updateMatrix();
      flock.setMatrixAt(flock.count++, v.matrix);
    }
    flock.instanceMatrix.needsUpdate = true;
  };
}

const hearths = { value: null };
const glowGround = `
  vec4 lampSample=texture2D(hearthMap,vWorld.xz/352.+.5);
  outgoingLight+=diffuseColor.rgb*lampSample.rgb*lampSample.a*(1.-daylight)*.733;
`;
class Wildlife {
  constructor(wld) {
    this.lights = gatherLights(wld);
    this.swarm = fieldSwarm(wld.root);
    this.flock = swallows(wld.root);
    wld.ranges = farRange(wld.root);
  }
  update(t, p) {
    this.lights.update(t, p);
    this.swarm.update(p, t);
    this.flock(t);
  }
  dispose() {
    this.lights.dispose();
    this.swarm.dispose();
  }
}
