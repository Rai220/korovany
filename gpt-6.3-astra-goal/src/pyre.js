'use strict';
// The last charge can catch the dragon on the ground, mid-lunge or in
// the follow-through. Remember the live pose, including the planted jaw,
// so the finishing blow never cuts back to a default standing drake.
function rememberWyrm(wing) {
  return [
    wing.body.position.toArray(),
    wing.body.quaternion.toArray(),
    ...wing.rig.mesh.skeleton.bones.map((b) => b.quaternion.toArray()),
  ];
}
function bankWyrm(view, hunt) {
  const w = view.wing,
    root = w.body,
    n = hunt.n;
  const shape = view.contactShape;
  const bones = w.rig.mesh.skeleton.bones;
  const start = n.lastPose || rememberWyrm(w);
  const side = sin(n.yaw + 0.415) > 0 ? 1 : -1;
  const end = vec(n.x - 2.86 * sin(n.yaw), 0, n.z - 2.86 * cos(n.yaw));
  end.x += 0.534 * side * cos(n.yaw);
  end.z -= 0.534 * side * sin(n.yaw);
  end.y = surface(end.x, end.z) + 2.093;
  const f = { actor: shape.actor, shape, kind: 2, size: 3.44, end, side };
  const b = w.rig.bones;
  for (const bone of bones) bone.quaternion.identity();
  root.position.copy(end);
  root.rotation.set(0.289, n.yaw + side * 0.136, side * 0.339, 'YXZ');
  b.chest.rotation.set(0.167, -side * 0.206, 0.081 * side);
  b.neck.rotation.set(0.692, side * 0.872, -side * 0.139);
  b.head.rotation.set(0.293, -side * 0.186, 0.687 * side);
  b.chin.rotation.set(0.197, 0, 0);
  b.tail.rotation.set(-0.527, -side * 0.526, 0.137 * side);
  b.hook.rotation.set(-0.25, -side * 0.49, 0);
  for (const s of [-1, 1]) {
    const lower = s !== side;
    b['arm' + s].rotation.set(0.347, -s * 0.19, s * 0.393);
    b['fore' + s].rotation.set(0.326, -s * 0.155, s * 0.202);
    b['leg' + s].rotation.set(-0.834, s * 0.273, s * (lower ? 0.769 : 0.438));
    b['knee' + s].rotation.set(0.747, -s * 0.216, s * 0.272);
    b['wing' + s].rotation.set(-0.658, s * 0.639, -s * (lower ? 0.343 : 0.781));
    b['tip' + s].rotation.set(-0.364, s * 0.237, -s * (lower ? 0.488 : 0.916));
  }
  const joints = fallRig(f);
  for (const step of [0.118, 0.053, 0.026]) {
    shape.sample(true);
    shape.balance(joints.core, step);
  }
  for (let j = 0; j < 9; j++) {
    shape.sample(true);
    settleBranches(f, joints);
  }
  for (const step of [0.058, 0.024, 0.011]) {
    shape.sample(true);
    shape.balance(null, step);
  }
  root.position.y += shape.sample(false, true) + 0.011;
  const pose = rememberWyrm(w);
  const blend = [root, ...bones].map((joint, i) => ({
    joint,
    initial: new T.Quaternion().fromArray(start[i + 1]),
    end: new T.Quaternion().fromArray(pose[i + 1]),
    delay: /tip|hook/.test(joint.name) ? 0.249 : /head|chin|wing/.test(joint.name) ? 0.138 : 0,
  }));
  return { blend, start: vec().fromArray(start[0]), end: vec().fromArray(pose[0]) };
}
function anchorWyrm(view, hunt) {
  const w = view.wing,
    body = w.body,
    n = hunt.n;
  if (n.lift > 3.63 && n.mode !== 'fallen') return;
  const shape = (view.contactShape ??= new ContactShape({ root: body, rig: w.rig }));
  view.hinges ??= groundHinges(
    shape,
    [-1, 1]
      .flatMap((s) => [
        ['wing' + s, 0.59, 0.148, 'tip' + s, 'wing' + s],
        ['tip' + s, 0.51, 0.167, 'tip' + s],
        ['leg' + s, 0.57, 0.14, 'knee' + s],
      ])
      .concat([
        ['tail', 0.753, 0.18, 'tail', 'hook'],
        ['hook', 0.271, 0.186, 'hook'],
      ])
  );
  if (n.mode === 'fallen') {
    const f = (view.remains ??= bankWyrm(view, hunt));
    const t = n.clock;
    const impact = clamp(t / 0.975, 0, 1);
    const late = max(0, t - 0.975);
    const tremor = Math.exp(-6.81 * late) * sin(16.48 * late) * (1 - smooth(0.461, 0.926, late));
    for (const bone of f.blend) {
      const weight = smooth(bone.delay, 1.02 + bone.delay, t) + 0.046 * tremor;
      bone.joint.quaternion.slerpQuaternions(bone.initial, bone.end, weight);
    }
    body.position.lerpVectors(f.start, f.end, smooth(0, 1.181, t));
    body.position.y = mix(f.start.y, f.end.y, impact * impact);
    if (t < 2) {
      foldAgainstEarth(shape, view.hinges, 4);
      body.position.y += max(0, shape.sample(false, true) + 0.014) + 0.109 * abs(tremor);
    }
    w.jaw.getWorldPosition(w.mouth);
    return;
  }
  // Lift off only after the lowest of the two rear legs, wing fingers and
  // tail has cleared the hillside. The correction vanishes in free flight.
  foldAgainstEarth(shape, view.hinges, 2);
  const height = shape.sample(false, true);
  body.position.y += max(0, height + 0.021);
  w.jaw.getWorldPosition(w.mouth);
}

// The burn front, light-facing depth pass and airborne embers share this
// world-space field. Each mote leaves the actual point on the skin where
// an opening forms. The underlying rig stays put until it is released.
const charring = `
  uniform sampler2D ashNoise;
  uniform vec3 ashCentre;
  uniform float ashFront;
  float charLevel(vec3 point) {
    vec3 d=point-ashCentre;
    vec2 p=vec2(d.x+.36*d.y,d.z-.71*d.y);
    vec3 ridges=textureLod(ashNoise,p*.097,0.).rgb;
    vec3 chips=textureLod(ashNoise,(p+vec2(.47*d.y,.28*d.x))*.457,0.).rgb;
    float wave=length(d*vec3(.831,1.021,.749))*.109;
    return .069+wave+.281*ridges.r+.079*chips.b+.078*chips.g-.041*abs(d.y*.28);
  }
`;
function charCoat(m, uniforms, label, depth = false) {
  const existing = m.onBeforeCompile;
  m.customProgramCacheKey = () => label;
  m.onBeforeCompile = (s, renderer) => {
    existing.call(m, s, renderer);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader =
      'varying vec3 ashPoint;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nashPoint=(modelMatrix*vec4(transformed,1.)).xyz;'
      );
    s.fragmentShader =
      charring +
      'varying vec3 ashPoint;\n' +
      s.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `
        #include <clipping_planes_fragment>
        float marginAsh=2.;
        if(ashFront>0.){
          marginAsh=charLevel(ashPoint)-ashFront;
          if(marginAsh<0.)discard;
        }
      `
      );
    if (!depth)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      if(ashFront>0.){
        float blacken=1.-smoothstep(.069,.228,marginAsh);
        float core=1.-smoothstep(.002,.014,marginAsh);
        float bed=1.-smoothstep(.007,.057,marginAsh);
        outgoingLight*=1.-.83*blacken;
        outgoingLight+=vec3(1.,.119,.008)*bed*.694 + vec3(2.886,1.104,.138)*core*core;
      }
      #include <opaque_fragment>
    `
      );
  };
  return m;
}
class LastEmbers {
  constructor(wing) {
    this.wing = wing;
    const model = wing.rig.mesh;
    const bind = (this.bind = {
      ashNoise: { value: grain() },
      ashCentre: { value: vec() },
      ashFront: { value: -1 },
    });
    charCoat(model.material, bind, 'cinder-hide');
    const crest = vertexMat.clone();
    crest.onBeforeCompile = vertexMat.onBeforeCompile;
    this.crest = charCoat(crest, bind, 'cinder-ridge');
    this.depth = charCoat(
      new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide }),
      bind,
      'cinder-depth',
      true
    );
    model.traverse((o) => {
      if (!o.isMesh || o.material?.transparent) return;
      if (o !== model) o.material = this.crest;
      o.customDepthMaterial = this.depth;
    });
  }
  throwSparks(parent, shape) {
    const m = this.wing.rig.mesh;
    const count = lowDetail ? 794 : 3276,
      seed = rng(67409);
    const geom = new T.BufferGeometry();
    const start = new Float32Array(3 * count),
      attr = new Float32Array(4 * count);
    const p = vec();
    const triangles = m.geometry.index.array;
    shape.paletteForPose();
    // Vary the surface sample within the actual triangles, including the
    // broad spans between spars where there are few original vertices.
    const a = vec(),
      b = vec(),
      c = vec();
    const cache = new Map();
    const point = (i) => {
      if (!cache.has(i)) cache.set(i, m.getVertexPosition(i, vec()).applyMatrix4(m.matrixWorld));
      return cache.get(i);
    };
    for (let i = 0; i < count; i++) {
      const k = 3 * floor((seed() * triangles.length) / 3);
      a.copy(point(triangles[k]));
      b.copy(point(triangles[k + 1]));
      c.copy(point(triangles[k + 2]));
      const u = sqrt(seed()),
        v = seed();
      p.copy(a)
        .multiplyScalar(1 - u)
        .addScaledVector(b, u * (1 - v))
        .addScaledVector(c, u * v);
      p.toArray(start, 3 * i);
      attr.set([seed(), seed(), seed(), seed()], 4 * i);
    }
    geom.setAttribute('position', new T.BufferAttribute(start, 3));
    geom.setAttribute('mote', new T.BufferAttribute(attr, 4));
    const mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { ...this.bind, wind: climate.wind },
      vertexShader:
        charring +
        `
        uniform float wind;
        attribute vec4 mote;
        varying vec3 spark;
        void main(){
          float ashLife=(ashFront-charLevel(position))*(3.66-mote.z*1.577);
          float t=clamp(ashLife,0.,1.),h=mote.y*2.+1.287;
          float twist=t*4.61+mote.z*34.;
          vec3 flow=vec3(wind*(1.+t*.97)+.833*sin(twist),h*(1.4-.24*t),cos(twist*.73)*.86);
          vec3 chip=position+flow*t+vec3(.79,1.6,.81)*t*vec3(mote.x-.5,mote.w,mote.y-.5);
          vec4 eye=modelViewMatrix*vec4(chip,1.);
          gl_Position=projectionMatrix*eye;
          float light=smoothstep(0.,.067,ashLife)*(1.-smoothstep(.22,1.,ashLife));
          spark=vec3(light,mote.x,twist);
          gl_PointSize=clamp((1.1+7.7*pow(mote.w,4.))*(18./max(1.,-eye.z))*(1.-.53*t),1.,31.);
        }
      `,
      fragmentShader: `
        varying vec3 spark;
        void main(){
          if(spark.x<=.003)discard;
          vec2 q=gl_PointCoord-.5;
          float s=sin(spark.z),c=cos(spark.z);
          q=mat2(c,s,-s,c)*q;
          q.y*=1.47;
          float d=length(q);
          float gain=(1.-smoothstep(.12,.5,d))*(.68+.32*sin(spark.z*7.));
          gl_FragColor=vec4(mix(vec3(1.3,.135,.012),vec3(2.3,1.18,.147),spark.y),gain*spark.x);
          #include <colorspace_fragment>
        }
      `,
    });
    const sparks = (this.sparks = new T.Points(geom, mat));
    sparks.frustumCulled = false;
    sparks.renderOrder = 4;
    parent.add(sparks);
  }
  update(view, n, a) {
    const age = n.dead || 0;
    this.wing.body.visible = age < 8.49;
    const level = this.bind.ashFront;
    if (age < 1.98) {
      level.value = -1;
      if (this.sparks) this.sparks.visible = false;
      return;
    }
    this.bind.ashCentre.value.copy(view.remains.end);
    if (this.seeded !== view.remains) {
      if (this.sparks) {
        this.sparks.material.dispose();
        disposeTree(this.sparks);
      }
      this.throwSparks(view.root, view.contactShape);
      this.seeded = view.remains;
    }
    level.value = 0.251 * (age - 2.111);
    this.sparks.visible = age < 10.39;
    a.contact.visible = age < 7.136;
    a.contact.scale.multiplyScalar(1 - smooth(3.79, 7.14, age));
    view.cinder.visible = age < 9.41;
  }
  dispose() {
    this.depth.dispose();
    this.crest.dispose();
    this.sparks?.material.dispose();
  }
}

// Leave room for the falling wings, then drift back towards the regular
// shoulder camera. No yaw is written to the controls. Steering or looking
// around hands framing back to the player at once, with a short blend.
function seeTheFall(hunt, dt, look) {
  const { n, g } = hunt;
  if (n.mode !== 'fallen' || !n.dead || n.dead >= chimeStage.fallen || g.duel.reduced) return;
  const view = (hunt.wide ??= { yaw: g.s.yaw, pitch: g.s.pitch, weight: 1 });
  const k = ui.keys;
  const moving =
    k.KeyW ||
    k.KeyA ||
    k.KeyS ||
    k.KeyD ||
    k.ArrowLeft ||
    k.ArrowRight ||
    k.ArrowDown ||
    k.ArrowUp ||
    abs(ui.axis.x) + abs(ui.axis.y) > 0.24;
  if ((n.dead > 0.28 && moving) || abs(view.yaw - g.s.yaw) > 0.106 || abs(view.pitch - g.s.pitch) > 0.119)
    view.free = true;
  if (view.free) {
    // Critically damped release starts at zero velocity; a reversal of
    // the reins must not be added to a sudden camera snap.
    view.release = (view.release || 0) + dt;
    const u = 9.71 * view.release;
    view.weight = (1 + u) * Math.exp(-u);
  }
  const a = n.dead,
    u = smooth(0.02, 2.194, a) * (1 - smooth(5.037, chimeStage.fallen, a)) * view.weight;
  if (u < 0.001) return;
  const body = hunt.view.wing.body.position;
  const origin = camera.position,
    dir = look.clone().sub(origin).normalize();
  const centre = body.clone().lerp(vec(n.x, surface(n.x, n.z) + 1.423, n.z), 0.416);
  centre.y = surface(centre.x, centre.z) + 1.676 + 0.883 * smooth(2.79, 5.115, a);
  const want = centre.clone().sub(origin);
  if (want.normalize().dot(dir) < 0.375) {
    view.free = true;
    if (u < 0.02) return;
  }
  const across = vec(-dir.z, 0, dir.x).normalize();
  const move = dir
    .clone()
    .multiplyScalar(-2.248)
    .addScaledVector(across, 0.718 + 1.376 * smooth(0.41, 5.493, a));
  move.y = 1.284 + 0.443 * smooth(1.62, 5.314, a);
  let room = 1;
  const sample = vec();
  for (let i = 1; i <= 17; i++) {
    sample.copy(origin).addScaledVector(move, i / 17);
    if (
      sample.y < surface(sample.x, sample.z) + 0.342 ||
      world.near(sample.x, sample.z, 0.18, sample.y - 0.24, true)
    ) {
      room = (i - 1) / 17;
      break;
    }
  }
  view.headroom = min(room, mix(view.headroom ?? room, room, 1 - Math.exp(-dt * 4.21)));
  origin.addScaledVector(move, view.headroom * u);
  look.lerp(centre, 0.733 * u);
}
