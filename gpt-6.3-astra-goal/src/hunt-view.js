'use strict';
// The dragon that returns for the bell uses the prologue skeleton and
// materials. Its ribcage, jaw, neck, wing fingers and tail all lead or lag
// the body on different beats; the hot end of the jet follows the jaw.
function poseWyrm(wing, hunt) {
  const n = hunt.n,
    m = n.mode,
    t = n.waiting ? hunt.g.s.time : n.age,
    k = n.clock / chimeStage[m];
  const body = wing.body,
    b = wing.rig.bones;
  const alive = n.hp > 0,
    down = m === 'down',
    fallen = m === 'fallen';
  const breath = m === 'breath',
    inhale = m === 'inhale';
  const death = fallen ? smooth(0.036, 0.457, k) : 0;
  const land = 1 - smooth(0.02, 3.53, n.lift);
  const fold = down
    ? 1
    : fallen
      ? 1
      : m === 'fall'
        ? smooth(0.49, 1, k)
        : m === 'rage' || m === 'leap'
          ? 1 - smooth(0, 0.252, k)
          : m === 'lunge'
            ? 1 - smooth(0, 0.367, k)
            : 0;
  const crash = m === 'fall' ? smooth(0.763, 1, k) : down ? 1 - smooth(0, 0.173, k) : 0;
  const growl = inhale
    ? smooth(0.094, 0.988, k)
    : breath
      ? 1 - smooth(0.753, 0.984, k)
      : m === 'rage'
        ? sin(PI * k)
        : m === 'shower'
          ? 1 - smooth(0.1, 0.46, k)
          : 0;
  const furnace = alive ? growl + 0.12 + 0.1 * sin(2.3 * t) : 1 - smooth(0.02, 0.424, k);
  const beat = 4.11 * t + 0.417 * sin(1.91 * t);
  const flap = sin(beat) * (1 - 0.889 * land);
  const lunge = m === 'lunge' ? smooth(0, 1, k) : m === 'claw' ? 1 - smooth(0.261, 0.861, k) : 0;
  const snap = m === 'claw' ? sin(PI * k) : 0,
    wince = (n.reaction || 0) * 3.22;
  const twitch = 0.069 * wince * cos(t * 23.641);
  const earth = surface(n.x, n.z);
  const pull = 2.681 + 0.762 * lunge - 0.824 * snap;
  const heave = -0.273 * (1 - land) * sin(beat - 0.47) + 0.096 * sin(3.283 * t) * land;
  const altitude = 3.686 + n.lift + heave - 0.248 * crash - 0.443 * fold - 1.68 * death;
  body.position.set(n.x - pull * sin(n.yaw), earth + altitude, n.z - pull * cos(n.yaw));
  const bank =
    m === 'circle'
      ? 0.514 * sin(k * PI) * (n.moves % 2 ? 1 : -1)
      : m === 'rage'
        ? 0.245 * sin(k * PI * 2)
        : 0;
  const wind = m === 'fall' ? 0.21 * sin(k * PI) : m === 'leap' ? -0.212 * sin(k * PI) : 0;
  const aimYaw = breath ? 0.271 * sin(PI * (k - 0.5)) * (n.moves % 2 ? -1 : 1) : 0;
  body.rotation.set(
    0.042 +
      wind +
      (1 - land) * 0.113 +
      0.093 * growl +
      0.137 * fold -
      0.249 * lunge +
      0.196 * snap +
      0.052 * death,
    n.yaw + snap * 0.276 + 0.044 * flap,
    bank + 0.036 * sin(beat * 0.651) + 0.61 * death,
    'YXZ'
  );
  b.chest.rotation.set(
    0.049 * flap + 0.094 * crash - 0.259 * death,
    0.091 * lunge - 0.184 * snap,
    0.016 * flap + twitch
  );
  b.neck.rotation.set(
    -0.108 + 0.313 * fold + 0.234 * growl - 0.417 * lunge + 0.531 * snap + 0.239 * death,
    0.071 * sin(2.217 * t) + aimYaw + 0.262 * death - 0.271 * lunge,
    twitch
  );
  b.head.rotation.set(
    0.168 + 0.162 * sin(2.642 * t) + 0.402 * growl + 0.386 * fold + 0.226 * snap + 0.327 * death,
    -0.067 * cos(1.927 * t) + aimYaw - 0.224 * death + 0.327 * lunge,
    0.086 * cos(1.611 * t) + 0.326 * death
  );
  b.chin.rotation.x = 0.079 + 0.54 * growl + 0.421 * lunge + 0.086 * sin(t * 6.212) ** 2 + 0.172 * death;
  b.tail.rotation.set(
    -0.376 * (1 - land) + 0.086 * cos(beat),
    0.296 * sin(t * 1.513) - 0.816 * lunge + 0.938 * snap,
    -0.086
  );
  b.hook.rotation.set(
    -0.177 * (1 - land) + 0.121 * sin(beat - 0.786),
    0.39 * sin(1.613 * t - 1.144) - 0.541 * lunge,
    0
  );
  for (const s of [-1, 1]) {
    b['wing' + s].rotation.set(
      -0.11 + 0.133 * flap - 0.076 * growl,
      s * (0.183 + 0.093 * cos(beat) + 0.613 * fold - 0.169 * lunge),
      s * (0.448 * flap - 0.143 + 0.17 * fold + 0.291 * lunge - 0.343 * death)
    );
    b['tip' + s].rotation.set(
      -0.073 + 0.073 * flap,
      s * (0.064 + 0.137 * cos(beat - 0.74) + 0.643 * fold),
      s * (0.447 * sin(beat - 0.749) * (1 - land * 0.794) - 0.037 + 0.326 * fold - 0.867 * death)
    );
    b['arm' + s].rotation.set(
      0.633 * (1 - land) + 0.194 * sin(beat - 0.297) - 0.632 * lunge + 0.226 * fold,
      0,
      0.193 * s
    );
    b['fore' + s].rotation.set(0.148 + 0.177 * sin(beat - 0.864) + 0.313 * fold, 0, s * 0.119);
    b['leg' + s].rotation.set(
      0.74 * (1 - land) + 0.102 * cos(beat - 0.886) - 0.256 * fold,
      0.123 * s,
      s * 0.22
    );
    b['knee' + s].rotation.set(0.104 + 0.117 * cos(beat - 1.6) + 0.414 * fold, 0.086 * s, s * 0.126);
  }
  wing.root.visible = true;
  wing.jaw.getWorldPosition(wing.mouth);
  wing.glow.value = furnace;
  wing.fire.material.opacity = 0.52 * furnace;
  wing.core.material.opacity = furnace;
  wing.fire.scale.setScalar((1.063 + 0.159 * sin(32.113 * t)) * furnace);
  wing.fire.visible = wing.core.visible = furnace > 0.195;
  for (const eye of wing.eyes) eye.material.opacity = (0.67 + 0.31 * growl) * (1 - death);
  wing.jet.visible = wing.glint.visible = breath;
  if (!breath) return;
  const hot = hunt.jetPoint();
  wing.target.set(hot.x, hot.y, hot.z);
  wing.glint.position.copy(wing.target);
  wing.glint.position.y += 0.41;
  wing.glint.material.opacity = 0.83 * smooth(0.07, 0.19, k) * (1 - smooth(0.8, 0.949, k));
  const ray = wing.target.clone().sub(wing.mouth);
  const beam = wing.jet,
    diameter = n.fury ? 5.129 : 4.651;
  beam.scale.set(diameter, 1.03 * ray.length(), diameter);
  beam.position.copy(wing.mouth).addScaledVector(ray, 0.515);
  beam.quaternion.setFromUnitVectors(wing.up, ray.normalize());
  beam.material.uniforms.travel.value = n.clock;
}

function scorchPool(parent, index) {
  const node = group(parent);
  const blaze = kindle(node, 0, 0, 0, 2.654, 1.844 + 0.194 * sin(index * 2.421), 'twig', index * 0.567);
  const ash = new T.ShaderMaterial({
    uniforms: { t: fireClock, flecks: { value: grain() }, heat: { value: 1 } },
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 mark;
    void main(){mark=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float t,heat;uniform sampler2D flecks;varying vec2 mark;
    void main(){
      vec3 dust=texture2D(flecks,mark*.963).rgb;
      float edge=length(mark)+.196*(dust.b-.5);
      float r=1.-smoothstep(.199,.493,edge);
      float fire=smoothstep(.54,.79,dust.g+.096*cos(t*6.+36.*mark.x));
      vec3 black=vec3(.032,.016,.015)*(.761+.471*dust.r);
      vec3 coal=vec3(1.27,.162,.013)*fire*heat;
      gl_FragColor=vec4(black+coal,r*(.427+heat*.511));
      #include <colorspace_fragment>
    }`,
  });
  ash.userData.dispose = true;
  const crust = new T.Mesh(
    geo('burn-mark', () => new T.PlaneGeometry(2.84, 2.84)),
    ash
  );
  crust.rotation.x = -PI * 0.5;
  crust.renderOrder = 3;
  node.add(crust);
  const glow = shine(node, 0, 0.286, 0, '#f46314', 2.816, 0.36);
  return { node, blaze, crust, glow };
}
function callingRoots(parent) {
  const vines = group(parent);
  const fiber = group(vines),
    r = rng(3714);
  for (let i = 0; i < 11; i++) {
    const stem = group(fiber);
    stem.rotation.y = (TAU * i) / 11;
    const z = 1.994 + 0.832 * r(),
      y = 1.78 + 1.628 * r();
    const path = [];
    for (let j = 0; j <= 10; j++) {
      const t = j * 0.1;
      path.push([
        0.627 * sin(5 * t + i),
        -0.132 + t * y + 0.081 * cos(i + t * 6),
        z + 0.617 * sin(PI * t) - 0.741 * t * t,
      ]);
    }
    line3(
      stem,
      '#4b3324',
      path,
      path.map((_, j) => 0.122 * (1 - j * 0.091)),
      7
    );
    for (let side of [-1, 1]) {
      for (let j = 2; j < 9; j += 2) {
        const v = path[j];
        const w = rock(
          stem,
          j % 4 ? '#6c923f' : '#4fb67e',
          v[0] + side * 0.132,
          v[1],
          v[2],
          0.056,
          0.191,
          0.055
        );
        w.rotation.z = side * 1.03;
      }
    }
  }
  bake(fiber);
  return vines;
}
function runeWake(parent) {
  const root = group(parent);
  const rings = [];
  for (let j = 0; j < 3; j++) {
    const m = new T.MeshBasicMaterial({
      color: j === 0 ? '#ffca78' : '#80efc6',
      transparent: true,
      opacity: 0.72,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    });
    m.forceSinglePass = true;
    m.userData.dispose = true;
    const q = new T.Mesh(
      geo('herb-sigil', () => new T.RingGeometry(0.959, 1, 62)),
      m
    );
    q.rotation.x = -PI * 0.5;
    q.position.y = 0.09 + 0.032 * j;
    root.add(q);
    rings.push(q);
  }
  return { root, rings };
}
class HuntView {
  constructor(n) {
    this.root = group();
    this.wing = new CinderWing(this.root);
    this.wing.body.scale.set(3.755, 3.183, 3.96);
    this.pyre = new LastEmbers(this.wing);
    this.scars = [];
    this.shower = [];
    this.vines = callingRoots(this.root);
    this.lure = runeWake(this.root);
    this.impact = runeWake(this.root);

    this.ember = shine(this.root, 0, 0, 0, '#82f6cb', 2.46, 0.71);
    this.cinder = driftingAsh(this.root, 6.414, 5.681, true, 0.472, false);
    this.root.visible = false;
    this.cinder.visible = false;
  }
  update(hunt, a) {
    const n = hunt.n,
      g = hunt.g,
      m = n.mode,
      t = n.age,
      k = n.clock / chimeStage[m];
    const active = dist(g.p, chimeHill) < 53 && (n.dead || 0) < 13 && !inside;
    this.root.visible = active;
    a.contact.visible = active;
    if (!active) return;
    poseWyrm(this.wing, hunt);
    anchorWyrm(this, hunt);
    world.fireRing.strike(this, hunt);
    const xyz = this.wing.body.position;
    const size = 1 + smooth(0, 7, n.lift) * 0.34;
    a.contact.position.set(xyz.x, surface(xyz.x, xyz.z) + 0.055, xyz.z);
    a.contact.scale.set(8.48 * size, 7.59 * size, 1);
    const lock = m === 'fall' ? smooth(0.083, 0.86, k) : m === 'down' ? 1 - smooth(0.237, 0.797, k) : 0;
    this.vines.visible = lock > 0.012;
    if (this.vines.visible) {
      this.vines.position.set(xyz.x, surface(xyz.x, xyz.z) - 0.32, xyz.z);
      this.vines.rotation.y = n.yaw + t * 0.126;
      this.vines.scale.set(1.277, lock, 1.137);
    }
    const crash = m === 'claw' ? 1 - k : m === 'down' ? 1 - smooth(0.011, 0.391, k) : 0;
    const impact = this.impact;
    impact.root.visible = crash > 0.007;
    if (impact.root.visible) {
      impact.root.position.set(n.x, surface(n.x, n.z) + 0.08, n.z);
      for (let i = 0; i < 3; i++) {
        const item = impact.rings[i];
        item.scale.setScalar(max(0.09, (1 - crash) * 6.366 - 0.473 * i));
        item.material.opacity = crash * (0.8 - i * 0.177);
      }
    }
    const hand = g.people.actors[0];
    this.lure.root.position.set(chimeHill.x, surface(0, chimeHill.z), chimeHill.z);
    this.lure.root.visible = aliveDragon(n) && (!n.mended || lock > 0.021);
    for (const [i, c] of this.lure.rings.entries()) {
      c.scale.setScalar((2.478 + i * 0.211 + 0.036 * cos(t * 3)) * (1 + lock * (1 + i)));
      c.material.opacity = (i === 1 ? 0.163 : 0.364) + 0.111 * sin(2.733 * t + 2 * i);
    }
    (hand.avatar.stone || hand.rig.bones.wrist1).getWorldPosition(this.ember.position);
    this.ember.material.opacity = (0.22 + lock * 0.44) * (0.73 + 0.219 * sin(t * 4.26));
    this.ember.visible = hand.root.visible && this.lure.root.visible;
    // Five arcing cinders meet the marked ground on the same tick. No
    // frame-dependent particles are used to decide where they strike.
    if (m === 'shower' && n.targets) {
      for (const [j, q] of n.targets.entries()) {
        let rock = this.shower[j];
        if (!rock) {
          rock = this.shower[j] = group(this.root);
          spit(rock, n, vec(0, -1, 0));
          rock.scale.setScalar(1.807);
        }
        const v = clamp((k - 0.083 * j) / (1 - 0.083 * j), 0, 1);
        rock.visible = v > 0.002;
        const from = this.wing.mouth,
          height = 4.63 + sin(j * 4.26);
        const y = surface(q.x, q.z) + 0.113;
        rock.position.set(
          mix(from.x, q.x, v),
          mix(from.y, y, v) + height * 4 * v * (1 - v),
          mix(from.z, q.z, v)
        );
        const tangent = vec(q.x - from.x, y - from.y + height * 4 * (1 - 2 * v), q.z - from.z).normalize();
        rock.quaternion.setFromUnitVectors(vec(0, -1, 0), tangent);
        rock.children[0].rotation.z = n.age * 8;
      }
    } else for (const rock of this.shower) rock.visible = false;
    const wind = n.scars;
    for (let i = 0; i < max(this.scars.length, wind.length); i++) {
      const pool = (this.scars[i] ??= scorchPool(this.root, i)),
        q = wind[i];
      pool.node.visible = !!q;
      if (!q) continue;
      const heat = scarStrength(q);
      pool.node.position.set(q.x, q.y - 0.132, q.z);
      const s = heat * (n.fury ? 1.187 : 1);
      pool.blaze.scale.set(s, s * (1.046 + 0.128 * sin(t * 8.343 + i)), s);
      pool.blaze.visible = heat > 0.063;
      pool.crust.material.uniforms.heat.value = heat;
      pool.crust.scale.setScalar(0.554 + 0.492 * heat);
      pool.glow.material.opacity = heat * (0.24 + 0.039 * cos(7.1 * t + i));
    }
    if (m === 'fallen') {
      this.cinder.position.copy(xyz);
      this.cinder.position.y = surface(xyz.x, xyz.z) + 0.131;
      this.cinder.visible = true;
    }
    this.pyre.update(this, n, a);
  }
  light(hunt, lamps, personal) {
    const n = hunt.n;
    if (!this.root.visible) return;
    if (n.hp <= 0) {
      const warmth = smooth(2.821, 4.069, n.dead) * (1 - smooth(4.42, 5.967, n.dead));
      if (warmth > 0) {
        const flame = lowDetail ? personal : lamps[0];
        flame.position.copy(this.wing.body.position);
        flame.position.y = surface(flame.position.x, flame.position.z) + 2.876;
        flame.color.set('#ff872e');
        flame.distance = 12.63;
        flame.intensity = 82.7 * warmth * heatPulse(n.age, 0.68);
      }
      return;
    }
    const breathing = n.mode === 'breath';
    const a = this.wing.glow.value;
    const flame = lowDetail ? personal : lamps[0];
    const hero = hunt.g.p;
    let nearest = null,
      d = 8.16;
    for (const q of n.scars) {
      const dx = dist(q, hero);
      if (dx < d) {
        nearest = q;
        d = dx;
      }
    }
    if (breathing || nearest) {
      const target = breathing ? this.wing.target : nearest;
      flame.position.set(target.x, target.y + 1.264, target.z);
      flame.color.set('#ff8426');
      flame.distance = breathing ? 10.83 : 8.47;
      flame.intensity = (breathing ? 73.1 : 34 * scarStrength(target)) * heatPulse(n.age, 0.41);
    }
    if (!lowDetail && a > 0.06) {
      const jaw = lamps[1];
      jaw.position.copy(this.wing.mouth);
      jaw.color.set('#ff6529');
      jaw.distance = 11.2;
      jaw.intensity = 77.5 * a;
    }
  }
  dispose() {
    this.pyre.dispose();
    this.wing.dispose();
    releaseGlows(this.root);
    disposeTree(this.root);
  }
}
function aliveDragon(n) {
  return n.hp > 0 && !n.waiting;
}

// Keep the dragon and rider in the vertical frame when a cow between
// them lifts the camera boom. This adjustment never steers movement.
function frameHunt(g, dt, pivot, look) {
  const hunt = g.hunt;
  if (!hunt || inside) return;
  const n = hunt.n,
    p = g.p,
    eye = camera.position;
  const close = onTheHill(g);
  const active = close && g.lockedEnemy === n && n.hp > 0;
  if (active || abs(hunt.pan || 0) > 0.0003) {
    const d = dist(eye, look);
    const defaultPitch = Math.atan2(look.y - eye.y, d);
    const sky = Math.atan2(surface(n.x, n.z) + dragonAimHeight(n) - eye.y, max(2.96, dist(eye, n)));
    const low = Math.atan2(pivot.y - eye.y - 0.36, max(1.533, dist(eye, pivot)));
    const half = (camera.fov * PI) / 360;
    // Reserve space for the enemy bar and keep the player in the
    // lower third, including the overhead dive at half health.
    const centre = max(sky - 0.438 * half, sky * 0.42 + low * 0.58);
    const target = clamp(centre, low - 0.169 * half, low + 0.737 * half);
    const need = active ? clamp(target - defaultPitch, -0.127, 0.497) : 0;
    const from = hunt.pan || 0;
    const pan = (hunt.pan = dt
      ? from + clamp((need - from) * (1 - Math.exp(-dt * 8.34)), -dt * 1.24, dt * 1.24)
      : need);
    look.y = eye.y + d * Math.tan(defaultPitch + pan);
  }
  seeTheFall(hunt, dt, look);
  // Two stanchions used to cut the entire wing span out of view as
  // the locked camera orbited. Fade only the near, intervening support.
  for (const item of world.bellPosts || []) {
    const intersects = (q) => {
      const x = q.x - eye.x,
        z = q.z - eye.z;
      const t = clamp(((item.x - eye.x) * x + (item.z - eye.z) * z) / max(0.01, x * x + z * z), 0, 1);
      const d = Math.hypot(item.x - eye.x - x * t, item.z - eye.z - z * t);
      return (1 - smooth(0.923, 1.842, d)) * (1 - smooth(0.941, 1, t));
    };
    const overlap = close ? max(intersects(p), active ? intersects(n) : 0) : 0;
    const cover = dt
      ? mix(item.cover, overlap, 1 - Math.exp(-dt * (overlap > item.cover ? 28 : 9)))
      : overlap;
    item.cover = cover > 0.006 ? cover : 0;
    item.glass.opacity = 1 - 0.935 * item.cover;
    item.post.material = item.cover ? item.glass : craftMat;
    for (const q of item.flags) q.visible = item.cover < 0.5;
  }
}
