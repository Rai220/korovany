'use strict';
// Bind the creatures in their own rest poses. The nearest mesh, silhouettes
// at middle distance and the far hulls all articulate from these joints.
function sixLegs(r) {
  r.add('trunk', 'base', 0, 0.478, 0.073);
  r.add('head', 'trunk', 0, 0.465, 0.51);
  r.add('abdomen', 'trunk', 0, 0.524, -0.093);
  for (const side of [-1, 1]) {
    r.add('fang' + side, 'head', side * 0.174, 0.445, 0.744);
    for (let i = 0; i < 3; i++) {
      const k = i * 2 + +(side > 0);
      r.add('femur' + k, 'trunk', side * [0.316, 0.371, 0.262][i], 0.503, [0.37, 0.017, -0.353][i]);
      r.add('claw' + k, 'femur' + k, side * [0.783, 0.963, 0.593][i], 0.465, [0.663, -0.139, -0.58][i]);
    }
  }
  r.skin((x, y, z) => {
    const u = abs(x),
      side = x > 0 ? 1 : -1;
    if (u < 0.395 && z > 0.492) {
      const bite = smooth(0.576, 0.768, z) * smooth(0.49, 0.346, y);
      if (bite > 0.018) return weighted('head', 'fang' + side, bite);
      return weighted('trunk', 'head', smooth(0.457, 0.632, z));
    }
    const i = z > 0.287 ? 0 : z > -0.332 ? 1 : 2,
      k = i * 2 + +(side > 0);
    const f = smooth([0.261, 0.357, 0.267][i], [0.447, 0.537, 0.436][i], u);
    if (f < 0.016) return weighted('trunk', 'abdomen', smooth(0.1, -0.369, z));
    const t = (1 - smooth(0.386, 0.545, y)) * smooth(0.36, 0.526, u);
    return ['trunk', 1 - f, 'femur' + k, f * (1 - t), 'claw' + k, f * t];
  });
}
function dragonBones(r) {
  r.add('chest', 'base', 0, 0.844, 0.103);
  r.add('neck', 'chest', 0, 1.243, 0.521);
  r.add('head', 'neck', 0, 1.457, 0.914);
  r.add('chin', 'head', 0, 1.226, 1.067);
  r.add('tail', 'base', 0, 0.485, -0.129);
  r.add('hook', 'tail', 0, 0.158, -0.951);
  for (let s of [-1, 1]) {
    r.add('wing' + s, 'chest', s * 0.309, 1.423, 0.221);
    r.add('tip' + s, 'wing' + s, s * 0.752, 1.837, 0.028);
    r.add('arm' + s, 'chest', s * 0.251, 1.154, 0.589);
    r.add('fore' + s, 'arm' + s, s * 0.365, 0.923, 0.821);
    r.add('leg' + s, 'base', s * 0.278, 0.737, 0.029);
    r.add('knee' + s, 'leg' + s, s * 0.33, 0.307, 0.017);
  }
  r.skin((x, y, z) => {
    const u = abs(x),
      s = x < 0 ? -1 : 1;
    if (z < -0.195 && u < 0.725 && y < 0.772) return weighted('tail', 'hook', smooth(-0.586, -1.041, z));
    // The outside two rear toes are wider than the folded membrane.
    // Keep them on the knees even when the chest twists during a dive.
    const toe = y < 0.17 && u < 0.716 && z > 0;
    if (!toe && u > 0.318 && z < 0.778 && (y > 1.161 || u > 0.562 || z < -0.047)) {
      const wing = smooth(0.269, 0.577, u) * smooth(0.121, 0.472, y);
      const tip = smooth(0.637, 1.147, u);
      return ['chest', 1 - wing, 'wing' + s, wing * (1 - tip), 'tip' + s, wing * tip];
    }
    if (y > 1.054 && z > 0.514) {
      const head = smooth(0.661, 1.052, z),
        jaw = smooth(1.246, 1.137, y) * smooth(1, 1.338, z);
      return ['neck', 1 - head, 'head', head * (1 - jaw), 'chin', head * jaw];
    }
    if (z > 0.547 && u > 0.108 && y < 1.223) {
      const hand = smooth(0.587, 1.126, z);
      return weighted('arm' + s, 'fore' + s, hand);
    }
    if (y < 0.83 && u > 0.094) {
      const leg = smooth(0.864, 0.572, y) * smooth(0.067, 0.241, u);
      const bend = smooth(0.453, 0.16, y);
      return ['base', 1 - leg, 'leg' + s, leg * (1 - bend), 'knee' + s, leg * bend];
    }
    return weighted('base', 'chest', smooth(0.47, 1.02, y));
  });
}
function giantBones(r) {
  r.add('hips', 'base', 0, 1.012, -0.271);
  r.add('chest', 'hips', 0, 1.37, -0.239);
  r.add('neck', 'chest', 0, 2.018, 0.031);
  r.add('skull', 'neck', 0, 2.075, 0.256);
  for (let s of [-1, 1]) {
    r.add('arm' + s, 'chest', s * 0.471, 1.856, -0.197);
    r.add('elbow' + s, 'arm' + s, s * 0.682, 1.532, -0.246);
    r.add('hand' + s, 'elbow' + s, s * 0.728, 1.147, -0.043);
    r.add('leg' + s, 'hips', s * 0.221, 1.048, -0.194);
    r.add('knee' + s, 'leg' + s, s * 0.303, 0.628, -0.074);
    r.add('ankle' + s, 'knee' + s, s * 0.334, 0.414, -0.44);
    r.add('hoof' + s, 'ankle' + s, s * 0.369, 0.147, -0.315);
  }
  r.skin((x, y, z) => {
    const u = abs(x),
      s = x > 0 ? 1 : -1;
    if (y > 2.082 || (z > 0.072 && y > 1.776)) {
      const neck = smooth(-0.123, 0.349, z),
        mask = smooth(1.746, 2.024, y);
      return ['chest', 1 - mask, 'neck', mask * (1 - neck), 'skull', neck * mask];
    }
    // Keep the left-hand prop rigid as the arm rises. Its lower rim
    // extends beneath the height of the hip, well outside the thigh.
    if (x < -0.564 && y > 0.473 && y < 1.326) return ['hand-1', 1];
    if (x < -0.467 && z > 0.143 && y > 0.473 && y < 1.284) return ['hand-1', 1];
    if (y > 0.811 && u > 0.41 && (y > 1.219 || u > 0.53)) {
      const arm = smooth(y > 1.219 ? 0.377 : 0.476, 0.581, u);
      const fore = smooth(1.696, 1.278, y);
      const hand = smooth(1.292, 1.129, y);
      return [
        'chest',
        1 - arm,
        'arm' + s,
        arm * (1 - fore),
        'elbow' + s,
        arm * fore * (1 - hand),
        'hand' + s,
        arm * fore * hand,
      ];
    }
    if (y < 0.327 && u > 0.104) return weighted('hoof' + s, 'ankle' + s, smooth(0.129, 0.309, y));
    if (y < 1.14 && u > 0.104) {
      const leg = smooth(1.174, 0.857, y) * smooth(0.072, 0.219, u);
      const knee = smooth(0.78, 0.491, y),
        foot = smooth(0.513, 0.276, y);
      return [
        'hips',
        1 - leg,
        'leg' + s,
        leg * (1 - knee),
        'knee' + s,
        leg * knee * (1 - foot),
        'ankle' + s,
        leg * knee * foot,
      ];
    }
    return weighted('hips', 'chest', smooth(1.161, 1.548, y));
  });
}
function duskBeast(rig, k, hero) {
  const main = rig.asset;
  // Rest-pose masks keep small highlights on pupils and hide, without
  // separate glowing geometry drifting across the muzzle.
  const key = hero ? 'sovereign' : 'feral';
  if (!main[key]) {
    const mat = main.mat.clone();
    mat.color.set([0xdac8bc, 0xa3aaaf, 0xded6cf, 0xbfb1a7][k]);
    mat.roughness = [0.444, 0.852, 0.631, 0.742][k];
    mat.customProgramCacheKey = () => 'creature' + k;
    mat.onBeforeCompile = (s) => {
      main.mat.onBeforeCompile(s);
      s.uniforms.eyeMask = {
        value: [
          new T.Vector4(0.047, 0.544, 0.803, 0.047),
          new T.Vector4(0.105, 1.076, 1.085, 0.064),
          new T.Vector4(0.073, 1.345, 1.318, 0.078),
          new T.Vector4(0.096, 2.109, 0.421, 0.068),
        ][k],
      };
      s.uniforms.feather = climate.time;
      s.uniforms.fur = { value: k };
      s.uniforms.pupilHue = { value: new T.Color([0xfe4328, 0xf6bb5a, 0xff7228, 0xffb650][k]) };
      s.vertexShader =
        'varying vec3 origin;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n origin=position;');
      s.fragmentShader =
        'varying vec3 origin;uniform vec4 eyeMask;uniform vec3 pupilHue;uniform float feather,fur;\n' +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
      float pulse=.733+.287*sin(feather*4.29);
      vec3 p=vec3(abs(origin.x),origin.yz);
      vec3 offs=p-eyeMask.xyz;
      float eye=1.-smoothstep(.22,1.,length(offs*vec3(1.33,1.91,.57))/eyeMask.w);
      float focus=smoothstep(.044,.24,diffuseColor.r);
      if(fur==0.){
        outgoingLight+=vec3(.683,.021,.005)*smoothstep(.051,.24,diffuseColor.r)*pulse;
      }else if(fur==1.){
        outgoingLight*=.594+.596*smoothstep(.62,1.14,origin.y);
      }else if(fur==2.){
        float veins=max(.0,diffuseColor.r-.124)*step(.684,p.x);
        outgoingLight+=vec3(.581,.137,.028)*veins*pulse;
      }
      outgoingLight+=pupilHue*eye*focus*2.11;
      #include <opaque_fragment>
    `
        );
    };
    main[key] = mat;
  }
  rig.mesh.material = main[key];
}
function monsterMotion(rig, k, n, t, run, hit, wind, dead, lift, hooves = null) {
  const b = rig.bones,
    u = (game?.s.time || clock) * 2.57 + n.id * 1.74;
  const pulse = sin(u),
    strike = sin(PI * hit),
    stun = n.stun > 0 ? 1 : 0;
  const drive = smooth(0.014, 0.712, run) * (1 - dead);
  const crawl = n.dash > 0 ? 1 : 0;
  const step = hooves ? TAU * hooves.phase - 0.317 * PI : t * (k === 1 ? 1.42 : 1.14);
  if (k === 0) {
    b.trunk.position.y =
      b.trunk.userData.rest.y +
      0.019 * pulse +
      0.043 * drive * abs(sin(step)) -
      0.091 * wind +
      0.092 * strike;
    b.trunk.rotation.x = 0.137 * strike - 0.216 * wind + 0.362 * dead;
    b.abdomen.rotation.set(0.091 * pulse - 0.294 * wind, 0.053 * cos(u), 0.039 * pulse);
    b.head.rotation.set(-0.14 * wind + 0.31 * strike, 0.069 * sin(0.57 * u), 0.041 * cos(0.713 * u));
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1;
      const cycle = step + (i % 2 ? 0 : PI) + (i === 2 || i === 3 ? PI : 0);
      const paw = drive * max(0, cos(cycle));
      b['femur' + i].rotation.set(
        0.132 * sin(cycle) * drive,
        s * 0.309 * drive * sin(cycle),
        s * (0.243 * paw + 0.097 * wind - 0.692 * dead)
      );
      b['claw' + i].rotation.set(
        0.217 * sin(cycle) * drive,
        0,
        s * (0.231 * paw - 0.113 * wind - 1.31 * dead)
      );
    }
    for (let s of [-1, 1])
      b['fang' + s].rotation.set(
        0.073 * pulse - 0.357 * wind,
        0,
        s * (0.077 * sin(u * 3.7) + 0.236 * wind - 0.181 * strike)
      );
  } else if (k === 1) {
    const bounce = drive * 0.052 * (1 - cos(2 * step)) - 0.107 * wind;
    b.trunk.position.y = b.trunk.userData.rest.y + bounce;
    b.trunk.rotation.x = 0.12 * wind - 0.164 * strike + 0.037 * drive * sin(step * 2);
    b.head.rotation.set(
      0.135 + 0.094 * sin(u * 0.71) - 0.354 * strike - 0.252 * wind,
      0.127 * sin(u * 0.673) + 0.132 * stun,
      0.027 * pulse
    );
    b.neck.rotation.set(0.081 * sin(u) + 0.173 * wind - 0.093 * strike + 0.349 * stun, 0, 0);
    b.tail.rotation.set(0.168 * pulse - 0.369 * drive, 0.236 * sin(u * 1.32), 0.138 * cos(u));
    b.tuft.rotation.y = 0.248 * sin(1.32 * u - 1.11);
    animateLegs(rig, step, drive, 0.54 + 0.46 * crawl, lift, bounce);
  } else if (k === 2) {
    const flap = sin(u * (wind > 0 ? 1.553 : 1.047));
    b.base.position.y = 0.161 + 0.092 * flap + 0.117 * drive - 0.198 * dead;
    b.chest.rotation.set(-0.212 * wind + 0.291 * strike + 0.032 * pulse, 0, 0.061 * sin(0.613 * u));
    b.neck.rotation.x = 0.042 * pulse - 0.172 * wind;
    b.head.rotation.set(0.133 * stun - 0.122 * strike, 0.118 * cos(0.511 * u), 0.03 * pulse);
    b.chin.rotation.x = 0.061 + 0.173 * wind + 0.281 * strike;
    b.tail.rotation.set(-0.017 + 0.073 * pulse, 0.133 * sin(1.417 * u), 0);
    b.hook.rotation.y = 0.27 * cos(u);
    for (const s of [-1, 1]) {
      const gait = sin(step) * drive * s;
      b['wing' + s].rotation.set(
        0,
        s * (0.031 + 0.126 * wind + 0.28 * flap),
        s * (0.114 * flap + 0.128 * wind - 0.762 * dead)
      );
      b['tip' + s].rotation.set(
        0,
        s * (0.237 + 0.17 * sin(u - 1.3)),
        s * (0.23 * sin(u - 0.83) - 0.66 * dead)
      );
      b['arm' + s].rotation.set(
        -0.172 * pulse - 0.37 * wind + 0.231 * strike,
        0,
        s * (0.144 * wind + 0.09 * strike)
      );
      b['fore' + s].rotation.x = -0.129 * flap + 0.216 * strike;
      b['leg' + s].rotation.x = 0.242 * gait + 0.131 * drive;
      b['knee' + s].rotation.x = -0.127 * gait;
    }
  } else {
    b.hips.position.y = b.hips.userData.rest.y + drive * 0.056 * abs(sin(step)) - 0.157 * wind - 0.274 * stun;
    b.chest.rotation.set(
      0.137 * drive + 0.297 * strike - 0.177 * wind + 0.323 * stun,
      0.26 * sin(step) * drive - 0.417 * wind + 0.727 * strike,
      0.046 * drive * sin(step)
    );
    b.neck.rotation.x = -0.031 + 0.082 * pulse + 0.187 * wind + 0.257 * stun;
    b.skull.rotation.set(
      0.057 + 0.061 * pulse,
      -0.131 * sin(step) * drive + 0.203 * wind,
      0.042 * sin(u * 0.83)
    );
    for (const s of [-1, 1]) {
      const gait = sin(step) * drive * s;
      b['arm' + s].rotation.set(
        0.306 * gait -
          0.024 * pulse +
          (s < 0 ? -1.379 * wind - 0.932 * strike : -0.386 * wind + 0.467 * strike),
        0,
        s * (0.13 + 0.069 * pulse + 0.331 * wind)
      );
      b['elbow' + s].rotation.x = -0.041 - 0.18 * wind + 0.27 * strike;
    }
    if (hooves) hooves.solve(wind, stun, strike);
  }
}

// The last guardian carries the two stolen bells on his shoulder yoke.
// Each independent bell cracks and drops out when that protection breaks.
function stormWard(skeleton) {
  const parent = skeleton.bones.chest;
  const yoke = group(parent, 0, 0.293, -0.043);
  const steel = '#383c42',
    gilt = '#a37441',
    hide = '#392420';
  for (const s of [-1, 1]) {
    const plate = group(yoke, s * 0.54, 0.26, 0.018);
    plate.rotation.z = -s * 0.327;
    for (let j = 0; j < 3; j++) {
      const r = 0.344 + j * 0.038;
      clad(
        lathe(
          plate,
          steel,
          [
            [-0.126 * j, r, 0.82 * r],
            [0.071 - 0.126 * j, r * 0.942, r * 0.86],
            [0.174 - 0.126 * j, r * 0.6, r * 0.715],
            [0.229 - 0.126 * j, r * 0.126],
          ],
          15
        ),
        dye.plate
      );
      clad(cyl(plate, gilt, 0, -0.126 * j, 0, r, r + 0.009, 0.036, 16, 0.884), dye.gilt);
    }
    for (let i = 0; i < 7; i++)
      clad(rock(plate, gilt, 0.356 * sin(i * 1.05), -0.052, 0.31 * cos(i * 1.05), 0.037), dye.gilt);
    for (let i = 0; i < 3; i++) {
      const a = group(plate, 0.083 + i * 0.082, 0.159 - 0.018 * i, 0);
      a.rotation.z = -s * (0.257 + i * 0.276);
      clad(cyl(a, '#817456', 0, 0.204, 0, 0.013, 0.073, 0.536, 8), dye.plate);
    }
    clad(rod(yoke, hide, [0.514 * s, 0.263, 0.173], [0, -0.112, 0.471], 0.098, 0.073, 8), dye.hide);
  }
  for (let j = 0; j < 3; j++)
    clad(
      rock(
        yoke,
        [gilt, steel, gilt][j],
        0,
        -0.069,
        0.462 + 0.022 * j,
        0.176 - 0.049 * j,
        0.173 - 0.05 * j,
        0.067,
        1
      ),
      j === 1 ? dye.plate : dye.gilt
    );
  tailored(yoke);
  const bells = [];
  for (const sign of [-1, 1]) {
    const pivot = group(parent, 0.643 * sign, 0.443, 0.146);
    bells.push(pivot);
    const bell = group(pivot);
    clad(rod(bell, hide, [0, 0.028, 0], [0, -0.243, 0.094], 0.024, 0.034), dye.hide);
    clad(
      lathe(
        bell,
        '#926032',
        [
          [-0.568, 0.177, 0.163, 0, 0.092],
          [-0.51, 0.138, 0.131, 0, 0.092],
          [-0.337, 0.104, 0.104, 0, 0.092],
          [-0.262, 0.092, 0.092, 0, 0.092],
          [-0.223, 0.035, 0.035, 0, 0.092],
        ],
        17
      ),
      dye.gilt
    );
    clad(rock(bell, '#4c3521', 0, -0.603, 0.096, 0.066, 0.102, 0.069, 1), dye.plate);
    for (const y of [-0.534, -0.467, -0.293])
      clad(
        cyl(bell, gilt, 0, y, 0.091, y < -0.49 ? 0.172 : 0.137, y < -0.49 ? 0.169 : 0.138, 0.026, 16),
        dye.gilt
      );
    tailored(bell);
    const p = group(pivot, 0, -0.41, 0.214);
    const rune = radiant('#91dbff', 1.641);
    for (const s of [-1, 1]) {
      rod(p, rune, [0, 0.105, 0], [s * 0.074, 0, 0], 0.012);
      rod(p, rune, [s * 0.074, 0, 0], [0, -0.074, 0.038], 0.012);
    }
  }
  return (n, t) => {
    for (let i = 0; i < 2; i++) {
      const bell = bells[i];
      bell.visible = n.hp > 0 && n.ward > i;
      bell.rotation.x = -0.181 + 0.107 * sin(t * 3.67 + i) - 0.31 * (n.delay > 0 ? 1 : 0);
      bell.rotation.z = (i ? 1 : -1) * (0.188 + 0.114 * sin(t * 3 + i));
    }
  };
}
function makeBeast(n) {
  const k = n.species,
    hero = n.boss;
  const root = new ActorGroup(),
    body = group(root);
  const size = hero ? [1.792, 1.72, 1.392, 1.818][k] : [0.911, 0.851, 0.851, 1.053][k];
  root.scale.setScalar(size);
  const rig = rigSurface(
    ['arachnid', 'hound', 'drake', 'aurochs'][k],
    [sixLegs, quadruped, dragonBones, giantBones][k]
  );
  body.add(rig.mesh);
  if (!rig.asset.supple) {
    rig.asset.meshes.forEach((m, j) => relaxSkin(m, rig.mesh.skeleton.bones.length, [5, 2, 1][j]));
    if (k === 3) rigidHooves(rigTemplates.get('aurochs'));
    rig.asset.supple = true;
  }
  const ward = k === 3 && hero ? stormWard(rig) : null;
  const base = rig.asset.size[1];
  const gait = k === 3 ? new GiantStride(n, rig, body, root, size) : null;
  function pose(t, run, hit, guard, ranged, wounds, dead, lift = 0, dt = 0) {
    if (gait) {
      gait.advance(dt, dead);
      run = gait.amplitude * 0.732;
    }
    const wind = n.delay > 0 ? smooth(0.006, 0.961, 1 - n.delay / n.windup) : 0;
    const d = dist(n, camera.position);
    surfaceDetail(rig, d, size);
    if (rig.mesh.userData.detail === 0 && !lowDetail) duskBeast(rig, k, hero);
    const recoil = sin(hit * PI),
      shift = n.dash > 0 ? 1 : 0;
    const fall = smooth(0, 1, dead);
    body.rotation.set(0.019 * run - 0.047 * wind + 0.072 * shift, 0, (k === 0 ? 0.427 : 1.437) * fall);
    body.position.set(-0.177 * fall, [0.073, 0.195, 0.364, 0.441][k] * fall, 0.172 * recoil - 0.061 * wind);
    if (d > 31 && !wind && !dead && !hit && run === 0) return;
    monsterMotion(rig, k, n, t, run, hit, wind, dead, lift, gait);
  }
  pose(0, 0, 0, false, false, {}, 0);
  return { root, body, rig, pose, base, size, ward, gait };
}
