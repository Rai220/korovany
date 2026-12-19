'use strict';
// A single transparent draw for every swipe, hot chip and lens glint in
// the current encounter. All points are in world space and depth-tested.
// Keep the two edges of the swept surface on the animated steel itself.
const steelVertex = `
  attribute vec4 tint;
  attribute float mode;
  varying vec2 coord;
  varying vec4 dye;
  varying float kind;
  void main(){
    coord=uv;
    dye=tint;
    kind=mode;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;
const steelFragment = `
  varying vec2 coord;
  varying vec4 dye;
  varying float kind;
  void main(){
    vec2 p=coord*2.-1.;
    float r=length(p);
    vec3 hue=dye.rgb;
    float v;
    if(kind<.5){
      float x=coord.x;
      float fade=smoothstep(0.,.64,1.-coord.y);
      float streak=1.-smoothstep(.003,.015,abs(x-.912+.031*coord.y));
      float edge=1.-smoothstep(.005,.078,abs(x-.91));
      float thread=1.-smoothstep(.0,.011,abs(x-.78));
      float blur=smoothstep(.02,.921,x)*(1.-smoothstep(.91,.989,x));
      v=(.32*blur+.43*edge+.94*streak+.224*thread)*fade;
      hue+=streak*vec3(.63,.7,.72);
    }else if(kind<1.5){
      v=(1.-smoothstep(.0,1.,abs(p.y)))*smoothstep(0.,.8,coord.x)*(1.-smoothstep(.91,1.,coord.x));
    }else if(kind<2.5){
      float spike=pow(max(.0,1.-abs(p.y)*9.),3.)*pow(max(0.,1.-abs(p.x)),2.);
      float beam=pow(max(.0,1.-abs(p.x)*19.),2.)*max(0.,1.-abs(p.y)*1.62);
      v=pow(max(0.,1.-r),4.)+spike*1.4+beam*.46;
      hue+=.84*exp(-r*17.);
    }else if(kind<3.5){
      float core=exp(-r*9.);
      float edge=1.-smoothstep(.0,.076,abs(r-.681));
      v=.123*max(0.,1.-r)+.62*edge+core;
    }else if(kind<4.5){
      v=pow(max(.0,1.-r),3.);
    }else if(kind>5.5){
      // A faint dust plume, sampled in particle coordinates to stay
      // attached to the dust when the player turns the camera.
      float g=fract(sin(dot(floor(coord*19.),vec2(17.68,47.32)))*8912.);
      v=(.55+.45*g)*(1.-smoothstep(.07,1.,r));
    }else{
      // Tapered filaments. The lateral coordinate spans a ribbon in 3D,
      // while the longitudinal one follows its projected curve.
      float fade=smoothstep(.0,.083,min(coord.y,1.-coord.y));
      float edge=abs(p.x+.034*sin(coord.y*31.4));
      float filament=1.-smoothstep(.03,.148,edge);
      float fringe=1.-smoothstep(.012,.066,abs(edge-.479));
      float beads=pow(max(0.,cos(56.55*coord.y)),6.);
      v=fade*(.18*pow(max(.0,1.-edge),2.)+.93*filament+.38*fringe*beads);
      hue+=filament*vec3(.671,.581,.428);

    }
    gl_FragColor=vec4(hue,v*dye.a);
    #include <colorspace_fragment>
  }
`;
class SteelBatch {
  constructor() {
    const size = 832,
      g = new T.BufferGeometry();
    const arr = (key, n) => {
      const v = new T.BufferAttribute(new Float32Array(size * 4 * n), n).setUsage(T.DynamicDrawUsage);
      g.setAttribute(key, v);
      return v;
    };
    this.xyz = arr('position', 3);
    this.tint = arr('tint', 4);
    this.uv = arr('uv', 2);
    this.mode = arr('mode', 1);
    const idx = new Uint16Array(size * 6);
    for (let i = 0; i < size; i++) {
      const j = i * 4;
      idx.set([j, j + 1, j + 2, j + 2, j + 1, j + 3], 6 * i);
    }
    g.setIndex(new T.BufferAttribute(idx, 1));
    const material = new T.ShaderMaterial({
      vertexShader: steelVertex,
      fragmentShader: steelFragment,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    });
    material.userData.dispose = true;
    this.root = new T.Mesh(g, material);
    this.root.visible = false;
    this.root.renderOrder = 8;
    this.root.frustumCulled = false;
    this.quads = 0;
    this.capacity = size;
    this.v = [vec(), vec(), vec(), vec()];
    this.tintCentre = vec();
    this.tangent = vec();
    this.r = vec();
    this.u = vec();
  }
  start() {
    this.quads = 0;
    this.r.setFromMatrixColumn(camera.matrixWorld, 0);
    this.u.setFromMatrixColumn(camera.matrixWorld, 1);
  }
  quad(a, b, c, d, color, power, mode, t0 = 0, t1 = 1) {
    if (this.quads >= this.capacity) return;
    const j = this.quads++ * 4;
    this.xyz.setXYZ(j, a.x, a.y, a.z);
    this.xyz.setXYZ(j + 1, b.x, b.y, b.z);
    this.xyz.setXYZ(j + 2, c.x, c.y, c.z);
    this.xyz.setXYZ(j + 3, d.x, d.y, d.z);
    this.uv.setXY(j, 0, t0);
    this.uv.setXY(j + 1, 1, t0);
    this.uv.setXY(j + 2, 0, t1);
    this.uv.setXY(j + 3, 1, t1);
    for (let i = j; i < j + 4; i++) {
      this.tint.setXYZW(i, color[0], color[1], color[2], power);
      this.mode.setX(i, mode);
    }
  }
  star(center, w, h, color, level, mode = 2, turn = 0) {
    const [a, b, c, d] = this.v;
    const wx = w * cos(turn),
      wy = w * sin(turn),
      hx = -h * sin(turn),
      hy = h * cos(turn);
    a.copy(center)
      .addScaledVector(this.r, -wx - hx)
      .addScaledVector(this.u, -wy - hy);
    b.copy(center)
      .addScaledVector(this.r, wx - hx)
      .addScaledVector(this.u, wy - hy);
    c.copy(center)
      .addScaledVector(this.r, -wx + hx)
      .addScaledVector(this.u, -wy + hy);
    d.copy(center)
      .addScaledVector(this.r, wx + hx)
      .addScaledVector(this.u, wy + hy);
    this.quad(a, b, c, d, color, level, mode);
  }
  chip(end, velocity, length, width, color, level) {
    const [a, b, c, d] = this.v;
    const vx = this.r.dot(velocity),
      vy = this.u.dot(velocity);
    const k = width / max(0.07, Math.hypot(vx, vy));
    b.copy(end)
      .addScaledVector(this.r, -vy * k)
      .addScaledVector(this.u, vx * k);
    d.copy(end)
      .addScaledVector(this.r, vy * k)
      .addScaledVector(this.u, -vx * k);
    a.copy(end).lerp(b, 0.13).addScaledVector(velocity, -length);
    c.copy(end).lerp(d, 0.13).addScaledVector(velocity, -length);
    this.quad(a, b, c, d, color, level, 1);
  }
  // Sweep in a plane around a horizontal axis. At a ground impact each
  // edge independently samples the river bank, bridge or chamber floor.
  arc(center, yaw, tilt, radius, half, a0, a1, hue, gain, steps, ground = false, rise = 0, limits = null) {
    if (gain < 0.004 || radius < 0.011 || this.quads + steps > this.capacity) return;
    const [a, b, c, d] = this.v;
    const x = cos(yaw),
      z = -sin(yaw),
      c0 = cos(tilt),
      s0 = sin(tilt);
    for (let i = 0; i <= steps; i++) {
      const u = i / steps,
        t = mix(a0, a1, u);
      const h = sin(t),
        dx = x * cos(t) - z * h * c0,
        dz = z * cos(t) + x * h * c0;
      const y = center.y + u * rise;
      const outer = limits ? min(radius + half, limits[i]) : radius + half;
      const inner = max(0, min(radius - half, outer));
      c.set(center.x + dx * inner, y + s0 * h * inner, center.z + dz * inner);
      d.set(center.x + dx * outer, y + s0 * h * outer, center.z + dz * outer);
      if (ground) {
        c.y = surface(c.x, c.z) + 0.061;
        d.y = surface(d.x, d.z) + 0.061;
      }
      if (i) this.quad(a, b, c, d, hue, gain, 5, (i - 1) / steps, u);
      a.copy(c);
      b.copy(d);
    }
  }
  submit() {
    const o = this.root;
    o.visible = this.quads > 0;
    if (!o.visible) return;
    if (o.parent !== world.root) world.root.add(o);
    o.geometry.setDrawRange(0, this.quads * 6);
    for (const attr of [this.xyz, this.tint, this.uv, this.mode]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, this.quads * 4 * attr.itemSize);
      attr.needsUpdate = true;
    }
  }
}
const hotSteel = [2.39, 0.68, 0.094],
  coldSteel = [0.392, 1.169, 1.871],
  brightSteel = [1.287, 1.78, 2.054],
  redSteel = [2.45, 0.118, 0.049],
  pearlSteel = [2.14, 1.56, 0.812];
class SteelTrace {
  constructor() {
    this.list = [];
    this.key = null;
  }
  begin(key, now, from, to, gain, hue, life) {
    if (this.key !== key) {
      this.list.length = 0;
      this.key = key;
    }
    const old = this.list[0],
      axis = to.clone().sub(from);
    if (old && old.stamp === now) return;
    const handle = from.clone().addScaledVector(axis, 0.161);
    const end = from.clone().addScaledVector(axis, 1.092);
    const delta = old ? old.end.distanceTo(end) : 0;
    if (old && delta > 0.218 && delta < 2.487) {
      // Subdivide a long frame about the hand so it still describes an
      // arc. Linear interpolation of the tip cuts a hole in the swipe.
      const before = old.end.clone().sub(old.handle),
        after = end.clone().sub(handle);
      const l = after.length();
      const n = min(7, Math.ceil(delta / 0.16));
      for (let j = 1; j < n; j++) {
        const u = j / n,
          p = old.handle.clone().lerp(handle, u);
        const v = before.clone().lerp(after, u).setLength(l);
        this.list.unshift({
          handle: p,
          end: v.add(p),
          stamp: mix(old.stamp, now, u),
          gain: mix(old.gain, gain, u),
        });
      }
    }
    this.list.unshift({ handle, end, stamp: now, gain });
    this.hue = hue;
    this.life = life;
    if (this.list.length > 48) this.list.length = 48;
  }
  draw(batch, t) {
    const pts = this.list;
    while (pts.length && t - pts.at(-1).stamp > this.life) pts.pop();
    for (let i = 1; i < pts.length; i++) {
      const recent = pts[i - 1],
        old = pts[i];
      const t0 = (t - recent.stamp) / this.life,
        t1 = (t - old.stamp) / this.life;
      const level = (0.5 * recent.gain + 0.5 * old.gain) * (1 - 0.76 * t0);
      batch.quad(recent.handle, recent.end, old.handle, old.end, this.hue, level, 0, t0, t1);
    }
  }
}

class Exchanges {
  constructor(duel) {
    this.duel = duel;
    this.batch = new SteelBatch();
    this.main = new SteelTrace();
    this.others = new Map();
    this.glints = [];
    this.pieces = [];
    this.waiting = [];
    this.rand = rng(349831);
  }
  clear() {
    this.main.list.length = 0;
    this.glints.length = this.pieces.length = this.waiting.length = 0;
    this.others.clear();
    this.batch.root.visible = false;
    if (this.batch.root.parent && this.batch.root.parent !== world.root) world.root.add(this.batch.root);
  }
  advance(dt) {
    for (let i = this.glints.length - 1; i >= 0; i--) {
      const v = this.glints[i];
      if ((v.age += dt) >= v.life) this.glints.splice(i, 1);
    }
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const q = this.pieces[i];
      if ((q.age += dt) >= q.life) {
        this.pieces.splice(i, 1);
        continue;
      }
      q.vel.y -= dt * 14.47;
      q.vel.multiplyScalar(1 - dt * 1.58);
      q.pos.addScaledVector(q.vel, dt);
      if (q.pos.y < q.floor && q.vel.y < 0) {
        q.vel.y *= -0.514;
        q.vel.multiplyScalar(0.741);
        q.pos.y = q.floor;
      }
    }
  }
  hit(n, kind) {
    if (dist(n, this.duel.g.p) < 22) this.waiting.push({ n, kind });
  }
  burst(n, kind) {
    const d = this.duel,
      g = d.g;
    const guard = kind === 'block' || kind === 'parry';
    const blue = kind === 'counter' || kind === 'evade' || kind === 'parry';
    const strong = kind === 'finish' || kind === 'break';
    const scale = strong ? 1.69 : kind === 'heavy' || blue ? 1.237 : guard ? 0.887 : 0.72;
    const c = blue ? coldSteel : kind === 'reel' ? redSteel : hotSteel;
    const u = blue ? brightSteel : pearlSteel;
    const pos = vec(
      n.x,
      walkingSurface(n.x, n.z) + (n.lift || 0) + (n.boss ? 1.489 : n.species === 0 ? 0.613 : 1.109),
      n.z
    );
    let a = n === g.p ? n.yaw : angle(n, g.p);
    if (n === g.p) {
      if (kind === 'parry' && d.draw > 0.63) {
        pos.set(0, 0, 0.36).applyMatrix4(rizzi.blade.matrixWorld);
      } else pos.addScaledVector(vec(sin(a), -0.063, cos(a)), 0.293);
    } else {
      pos.addScaledVector(vec(sin(a), -0.074, cos(a)), n.boss ? 0.883 : 0.273);
      if (!strong && !n.boss && d.action) {
        const h = vec(0, 0, 0.19).applyMatrix4(rizzi.blade.matrixWorld);
        const tip = vec(0, 0, edgeLength).applyMatrix4(rizzi.blade.matrixWorld);
        const axis = tip.clone().sub(h);
        const t = clamp(pos.clone().sub(h).dot(axis) / axis.lengthSq(), 0, 1);
        const point = h.addScaledVector(axis, t);
        if (point.distanceToSquared(pos) < 0.84) pos.lerp(point, 0.529);
      }
    }
    const r = this.rand,
      floorY = surface(pos.x, pos.z) + 0.042;
    if (this.glints.length < 27)
      this.glints.push({
        pos: pos.clone(),
        age: 0,
        life: strong ? 0.377 : 0.228,
        hue: c,
        shine: u,
        scale,
        ang: r() * 0.77 - 0.358,
      });
    const count = (lowDetail ? 19 : 37) * scale * (guard ? 1.21 : 1);
    for (let i = 0; i < count && this.pieces.length < 342; i++) {
      const phi = a + (r() - 0.5) * 5.89,
        up = r() * 1.891 - 0.722;
      const rate = scale * (1.893 + r() ** 1.31 * 8.311);
      const vel = vec(sin(phi) * cos(up), sin(up), cos(phi) * cos(up)).multiplyScalar(rate);
      this.pieces.push({
        pos: pos.clone().addScaledVector(vel, 0.003 + r() * 0.009),
        vel,
        floor: floorY,
        width: (0.004 + r() * 0.013) * scale,
        hue: r() > 0.34 ? c : u,
        age: 0,
        life: 0.164 + r() * 0.398 * scale,
        cut: 0.017 + r() * 0.042,
      });
    }
  }
  swing(actor, n) {
    const edge = actor.edge;
    if (!edge) return;
    const { start, end, grip, tip } = edge;
    grip.getWorldPosition(start);
    end.copy(tip).applyMatrix4(grip.matrixWorld);
    const t = this.duel.g.s.time;
    if (n.cue > 0 && n.delay > 0) {
      const k = 1 - n.cue / 0.246;
      const a = n.bypass ? redSteel : pearlSteel;
      const p = start.clone().lerp(end, 0.74);
      this.batch.star(p, 0.776, 0.314, a, 1.833 * (1 - k * 0.68), 2, -0.24);
      const r = 0.123 + 0.334 * (1 - k);
      this.batch.star(p, r, r, a, 0.961, 3);
    }
    const visible = (n.delay > 0 && n.delay < min(0.261, n.windup * 0.331)) || n.rebound > 0.19;
    if (!visible) return;
    const path = this.others.get(n) || new SteelTrace();
    if (!this.others.has(n)) this.others.set(n, path);
    const red = n.intent ? !!n.bypass : !!intents[n.recent]?.bypass;
    const bright = n.delay > 0 ? 0.53 * smooth(0.249, 0.058, n.delay) : n.rebound;
    path.begin(
      n.intent || n.recent,
      t,
      start,
      end,
      bright,
      red ? redSteel : (n.intent || n.recent) === 'rebuke' ? artColors.rebuke : pearlSteel,
      0.128
    );
  }
  sample() {
    const d = this.duel,
      g = d.g,
      t = g.s.time;
    if (d.action && d.draw > 0.96) {
      const move = d.action;
      let strength = 0;
      for (const at of move.hits) {
        const offset = (d.t - at) * g.attackDuration;
        strength = max(strength, smooth(-0.174, -0.032, offset) * (1 - smooth(0.078, 0.185, offset)));
      }
      if (strength > 0.002) {
        const sword = rizzi.blade;
        const base = vec(0, 0, 0.074).applyMatrix4(sword.matrixWorld);
        const tip = vec(0, 0, edgeLength).applyMatrix4(sword.matrixWorld);
        const hue = move.art
          ? artColors[move.art]
          : move.counter
            ? coldSteel
            : move.finish
              ? pearlSteel
              : move.heavy
                ? [2.051, 1.116, 0.467]
                : brightSteel;
        this.main.begin(
          d.sequence,
          t,
          base,
          tip,
          strength * (move.art ? 1.12 : move.finish ? 1.183 : move.heavy ? 0.928 : 0.746),
          hue,
          move.art ? 0.228 : move.heavy || move.finish ? 0.192 : 0.142
        );
      }
    }
    this.main.draw(this.batch, t);
    for (const n of g.s.entities) {
      if (n.dead || n.species != null || n.stun > 0 || !(n.intent || n.rebound > 0) || dist(n, g.p) > 14)
        continue;
      const a = g.actors.get(n);
      if (a?.edge) this.swing(a, n);
    }
    for (const [n, path] of this.others) {
      path.draw(this.batch, t);
      if (!path.list.length) this.others.delete(n);
    }
  }
  render() {
    const b = this.batch;
    b.start();
    this.sample();
    bladeArtEffects(b, this.duel.arts);
    for (const { n, kind } of this.waiting) this.burst(n, kind);
    this.waiting.length = 0;
    for (const g of this.glints) {
      const t = g.age / g.life;
      const energy = (1 - t) ** 2;
      const scale = g.scale * (0.821 + 0.361 * t);
      b.star(g.pos, scale, scale * 0.49, g.hue, 1.72 * energy, 2, g.ang);
      b.star(g.pos, scale * 0.523, scale * 0.541, g.shine, 1.29 * energy, 2, g.ang + 1.092);
      b.star(g.pos, scale * 0.813, scale * 0.813, g.hue, 0.607 * energy, 4);
    }
    for (const t of this.pieces) {
      const s = 1 - t.age / t.life;
      b.chip(t.pos, t.vel, t.cut * (0.186 + 0.854 * s), t.width * (0.457 + 0.543 * s), t.hue, 1.913 * s);
    }
    b.submit();
  }
}

// Combat uses the exploration camera and the same collision sweep.
// Attacks can retarget independently of the view. Only an explicit lock
// (also enabled in the duel yard) turns the camera toward an enemy.
function steadyView(g, dt, h) {
  const d = g.duel,
    p = g.p;
  const free =
    !g.opening &&
    !g.restView &&
    !g.mount &&
    !g.travelMove &&
    !g.seatChange &&
    !p.gliding &&
    !p.swimming &&
    !p.launch;
  const lock = g.lockedEnemy?.hp > 0;
  const close =
    free && !p.range && (lock || g.trial || (d.draw > 0.35 && (d.action || d.keep > 0 || g.guard)));
  const a = (d.view ??= { amount: 0, orbit: 0, point: vec(p.x, h, p.z), offset: 0 });
  const reset = !dt || !free || a.point.distanceToSquared(vec(p.x, h, p.z)) > 4.41;
  const ease = reset ? 1 : 1 - Math.exp(-dt * 4.17);
  a.amount = mix(a.amount, close ? 1 : 0, ease);
  const side = lock && close && !d.reduced ? 0.432 * smooth(0.617, 1.551, camera.aspect) : 0;
  a.orbit = mix(a.orbit, side, reset ? 1 : 1 - Math.exp(-dt * 3.87));
  if (a.amount < 0.0004) a.amount = 0;
  if (abs(a.orbit) < 0.0004) a.orbit = 0;
  // A short follow lag removes the spikes at a lunge or a roll. It never
  // filters the player's mouse motion. Snap on a warp or room transition.
  const xy = reset ? 1 : 1 - a.amount * Math.exp(-dt * 12.1);
  const vertical = reset ? 1 : 1 - a.amount * Math.exp(-dt * 8.63);
  a.point.x = mix(a.point.x, p.x, xy);
  a.point.z = mix(a.point.z, p.z, xy);
  a.point.y = mix(a.point.y, h, vertical);
  return a;
}

// All techniques share the existing dynamic combat batch and depth test.
// No new lights or independent frame loops. The low-detail tier keeps
// silhouettes and hit timing but removes a layer of fine sparks.
function bladeArtEffects(b, arts) {
  const d = arts.d,
    g = d.g,
    move = d.action?.art;
  if (!move && !arts.wave && !arts.bursts.length && !arts.returned.length && !arts.next) return;
  const c = b.tintCentre,
    axis = b.tangent;
  const n = lowDetail ? 12 : 23;
  const muted = d.reduced ? 0.52 : 1;
  const amount = lowDetail ? 0.84 : 1;
  const t = d.t;
  const p = g.p;
  if (move) {
    const hue = artColors[move],
      yaw = p.yaw;
    const x = sin(yaw),
      z = cos(yaw);
    const gain = muted * smooth(0.02, 0.197, t) * (1 - smooth(0.598, 0.964, t));
    const ground = walkingSurface(p.x, p.z) + (p.lift || 0);
    const tip = c.set(0, 0, edgeLength).applyMatrix4(rizzi.blade.matrixWorld);
    b.star(tip, 0.369, 0.183, hue, 0.866 * gain, 2, yaw);
    if (move === 'mirror') {
      c.set(p.x + x * 0.679, ground + 1.065, p.z + z * 0.679);
      const r = 0.76 + 0.15 * sin(t * PI);
      b.arc(c, yaw, PI * 0.475, r, 0.134, t * 4.4, t * 4.4 + TAU, hue, gain, n * 2);
      if (!lowDetail)
        b.arc(c, yaw, PI * 0.52, r * 0.73, 0.078, -t * 10, 4.73 - t * 10, brightSteel, 0.891 * gain, n);
    } else if (move === 'knell' && t < 0.535) {
      c.set(p.x, ground + 0.069, p.z);
      const k = t / 0.535;
      const r = mix(1.89, 0.131, smooth(0, 1, k));
      b.arc(c, yaw, 0, r, 0.055 + k * 0.072, -k * 4, TAU - k * 4, hue, gain, n * 2, true);
      c.y = ground + 0.339 * k;
      for (let i = 0; i < (lowDetail ? 2 : 3); i++) {
        const a = (i * TAU) / (lowDetail ? 2 : 3) + t * 8.6;
        b.arc(c, yaw, 0.041, r * 0.517, 0.082, a, a + 2.83, hue, gain * 0.688, n, false, 0.88 + 1.04 * k);
      }
    } else if (move === 'sickle') {
      const side = d.action.side;
      c.set(p.x, ground + 0.991, p.z);
      const at = PI * 0.5 + side * (t - 0.48) * 4.91;
      b.arc(c, yaw, side * 0.281, 1.623, 0.149, at - side * 1.34, at, hue, 0.784 * gain, n);
    } else if (move === 'fang') {
      for (const sign of [-1, 1]) {
        c.set(p.x + sign * z * 0.177 + x * 1.559, ground + 1.091, p.z - sign * x * 0.177 + z * 1.559);
        axis.set(x * 10, 0.16 * sign, z * 10);
        b.chip(c, axis, 0.187, 0.022, hue, 1.082 * gain);
      }
    } else if (move === 'chisel') {
      c.set(p.x, ground + 0.993, p.z);
      const at = t * 3.87 - 1.43;
      b.arc(c, yaw - PI * 0.5, 1.32, 1.418, 0.089, at - 1.23, at, hue, 0.596 * gain, n);
    }
  }
  for (const pulse of arts.bursts) {
    const age = pulse.age / 0.481,
      gain = (1 - age) ** 2 * amount * muted;
    const color = artColors[pulse.event] || brightSteel;
    const r = (0.152 + 0.866 * (1 - (1 - age) ** 3)) * pulse.amp;
    b.arc(pulse.pos, pulse.angle, 1.26, r, 0.098, age * PI, TAU + age * PI, color, 1.126 * gain, n * 2);
    b.star(pulse.pos, r * 1.913, r * 0.94, pearlSteel, 0.735 * gain, 2, -0.258);
    if (!lowDetail)
      b.arc(
        pulse.pos,
        pulse.angle + 0.83,
        -0.657,
        r * 0.817,
        0.063,
        -age * 5,
        4.67 - age * 5,
        color,
        0.695 * gain,
        n
      );
  }
  for (const bolt of arts.returned) {
    b.chip(bolt.pos, bolt.vel, 0.086, 0.057, artColors.mirror, 1.533 * muted);
    b.chip(bolt.pos, bolt.vel, 0.057, 0.024, brightSteel, 1.786 * muted);
    b.star(bolt.pos, 0.372, 0.251, brightSteel, 1.1 * muted, 2);
  }
  const wave = arts.wave;
  if (wave) {
    const age = clamp(wave.age / 0.63, 0, 1);
    const gain = muted * (1 - smooth(0.52, 1, age));
    const radius = wave.radius;
    c.set(wave.x, wave.y + 0.067, wave.z);
    b.arc(
      c,
      wave.yaw,
      0,
      radius,
      0.144,
      0,
      TAU,
      artColors.knell,
      0.983 * gain,
      wave.limits.length - 1,
      true,
      0,
      wave.limits
    );
    b.arc(
      c,
      wave.yaw,
      0,
      radius * 0.872,
      0.146,
      0,
      TAU,
      hotSteel,
      0.618 * gain,
      wave.limits.length - 1,
      true,
      0,
      wave.limits
    );
    for (const segment of wave.cracks) {
      const light =
        clamp((radius - segment.start) / 0.237, 0, 1) * (1 - smooth(0.35, 2.87, radius - segment.end));
      if (light > 0.003)
        b.quad(
          segment.a,
          segment.b,
          segment.c,
          segment.d,
          artColors.knell,
          gain * light * 1.267,
          5,
          0.14,
          0.86
        );
    }
    for (const drop of wave.debris) {
      const travel = wave.age - drop.at;
      if (travel <= 0 || travel >= drop.life) continue;
      const f = travel / drop.life;
      c.copy(drop.origin).addScaledVector(drop.vel, travel);
      c.y -= 6.71 * travel * travel;
      if (c.y < surface(c.x, c.z)) continue;
      const power = gain * (1 - f * f);
      if (drop.smoke) {
        const w = drop.width * (0.28 + 0.926 * f);
        b.star(c, w, 0.628 * w, stoneDust, 0.116 * power, 6, drop.turn);
      } else {
        axis.copy(drop.vel);
        axis.y -= 13.42 * travel;
        b.chip(c, axis, 0.027 + 0.019 * drop.turn, drop.width, drop.hue, 1.41 * power);
      }
    }
  }
  if (arts.next && !move && arts.next.n.hp > 0) {
    const q = arts.next.n;
    const gain = muted * smooth(0, 0.276, arts.next.until - g.s.time);
    c.set(q.x, walkingSurface(q.x, q.z) + (q.lift || 0) + (q.boss ? 2.176 : 1.447), q.z);
    c.addScaledVector(axis.copy(camera.position).sub(c).normalize(), 0.359);
    const hue = arts.next.move === 'fang' ? artColors.fang : artColors.sickle;
    const theta = PI * 0.25 + 0.24 * sin(g.s.time * 3);
    b.arc(c, g.s.yaw, PI * 0.5, 0.163, 0.044, theta, theta + TAU, hue, gain, 4);
    b.star(c, 0.14, 0.15, hue, 0.902 * gain, 3);
  }
}

const stoneDust = [1.18, 0.716, 0.387];
// Build the scars from actual ground coordinates once at impact. The
// front stops at a wall and throws dirt from each point as it reaches it.
function breakStone(wave, seed, reduced) {
  const random = rng(731 + seed * 1167);
  const steps = lowDetail ? 36 : 69;
  const limits = (wave.limits = new Float32Array(steps + 1));
  const cracks = (wave.cracks = []),
    debris = (wave.debris = []);
  const stone = (x, z) => vec(x, surface(x, z) + 0.036, z);
  for (let j = 0; j < steps; j++) {
    const theta = wave.yaw + (TAU * j) / steps;
    const x = cos(theta),
      z = sin(theta);
    let far = 6.4;
    if (!world.court)
      for (let at = 0.37; at < 6.41; at += 0.37) {
        const sx = wave.x + x * at,
          sz = wave.z + z * at;
        if (world.near(sx, sz, 0.054) || abs(surface(sx, sz) - wave.y) > 2.41) {
          far = max(0.06, at - 0.26);
          break;
        }
      }
    limits[j] = far;
    if (j % 6 === 1) {
      let u = 0.41;
      const width = 0.033 + random() * 0.042;
      let a = stone(wave.x + x * u + z * width, wave.z + z * u - x * width);
      let b = stone(wave.x + x * u - z * width, wave.z + z * u + x * width);
      let side = 0;
      while (u < far - 0.24) {
        const v = min(far, u + 0.29 + 0.469 * random());
        side += (random() - 0.5) * 0.417;
        const w = width * (1 - 0.094 * v);
        const c = stone(wave.x + x * v + z * (side + w), wave.z + z * v - x * (side + w));
        const d = stone(wave.x + x * v + z * (side - w), wave.z + z * v - x * (side - w));
        cracks.push({ a, b, c, d, start: u, end: v });
        a = c;
        b = d;
        u = v;
      }
    }
    if (reduced && j % 3) continue;
    const count = lowDetail ? 1 : 3;
    for (let k = 0; k < count; k++) {
      const radius = (0.12 + 0.82 * random()) * far;
      if (radius < 0.48) continue;
      const origin = stone(wave.x + radius * x, wave.z + radius * z);
      const smoke = k === 0 && j % 3 === 2;
      const speed = (smoke ? 0.52 : 1.8) + random() * 1.92;
      const vy = smoke ? 1.73 + random() : 1.61 + 3.97 * random();
      const at = (0.58 * (1.44 - sqrt(1.44 * 1.44 - (1.76 * radius) / 6.2))) / 0.88;
      debris.push({
        origin,
        at,
        smoke,
        turn: random(),
        width: smoke ? 0.55 + 0.623 * random() : 0.006 + 0.013 * random(),
        hue: random() < 0.81 ? hotSteel : pearlSteel,
        life: 0.119 + random() * 0.273,
        vel: vec(x * speed, vy, z * speed),
      });
    }
  }
  limits[steps] = limits[0];
}
