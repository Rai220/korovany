'use strict';

// Small joinery is baked into one mesh per material. UVs are attached to the pieces of wood,
// so the grain and stamps rotate with a tumbling load.
function freightBadge(kind) {
  const dial = kind === 'dial',
    sign = kind === 'ledger';
  const c = document.createElement('canvas');
  c.width = sign ? 768 : 384;
  c.height = sign ? 240 : 384;
  const ctx = c.getContext('2d'),
    w = c.width,
    h = c.height;
  ctx.fillStyle = dial ? '#d3c6a2' : sign ? '#263c38' : '#ae9a75';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = sign ? '#af9770' : dial ? '#665139' : '#7f3324';
  ctx.lineWidth = sign ? 6 : 8;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.textAlign = 'center';
  ctx.fillStyle = sign ? '#e7d9b9' : dial ? '#3f3529' : '#753a28';
  if (sign) {
    ctx.font = 'bold 69px Georgia, serif';
    ctx.fillText('ПУТЕВАЯ ВЕСОВАЯ', w / 2, 100);
    ctx.font = '42px Georgia, serif';
    ctx.fillText('ДВА КЛЕЙМА   ·   24 КГ', w / 2, 181);
  } else if (dial) {
    const cx = w * 0.5,
      cy = h * 0.56;
    for (let mass = 0; mass <= 42; mass += 2) {
      const a = -2.23 + (4.46 * mass) / 42;
      const big = mass % 6 === 0;
      ctx.beginPath();
      ctx.moveTo(cx + Math.sin(a) * (big ? 105 : 119), cy - Math.cos(a) * (big ? 105 : 119));
      ctx.lineTo(cx + Math.sin(a) * 137, cy - Math.cos(a) * 137);
      ctx.lineWidth = big ? 5 : 2;
      ctx.strokeStyle = mass === 24 ? '#963d28' : '#514837';
      ctx.stroke();
      if (big) {
        ctx.save();
        ctx.font = 'bold 28px Georgia, serif';
        ctx.fillStyle = mass === 24 ? '#923e2a' : '#40372b';
        ctx.fillText(String(mass), cx + Math.sin(a) * 83, cy - Math.cos(a) * 83 + 8);
        ctx.restore();
      }
    }
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillText('КГ', cx, 302);
  } else {
    ctx.lineWidth = 5;
    ctx.strokeRect(22, 22, w - 44, h - 44);
    ctx.font = 'bold 65px Georgia, serif';
    ctx.fillText('СОЛЬ', w / 2, 149);
    ctx.beginPath();
    ctx.moveTo(77, 238);
    ctx.lineTo(140, 177);
    ctx.lineTo(180, 218);
    ctx.lineTo(224, 168);
    ctx.lineTo(309, 238);
    ctx.stroke();
    ctx.font = 'bold 41px Georgia, serif';
    ctx.fillText('12 КГ', w / 2, 315);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

class FreightView {
  constructor(realm) {
    this.group = new THREE.Group();
    this.group.name = 'Путевые весовые';
    this.items = new Map();
    this.scales = new Map();
    this.prototypes = new Map();
    const wood = texture('wood');
    this.mats = {
      wood: new THREE.MeshStandardMaterial({
        map: wood,
        normalMap: trailImages['wood-normal'] ? texture('wood-normal') : null,
        normalScale: new THREE.Vector2(0.38, 0.38),
        vertexColors: true,
        roughness: 0.86,
      }),
      iron: new THREE.MeshStandardMaterial({ color: 0x525551, metalness: 0.6, roughness: 0.53 }),
      brass: new THREE.MeshStandardMaterial({ color: 0x9d8050, metalness: 0.64, roughness: 0.35 }),
      cord: new THREE.MeshStandardMaterial({ color: 0xa69571, roughness: 1 }),
      salt: new THREE.MeshStandardMaterial({ map: freightBadge('salt'), roughness: 0.95 }),
      dial: new THREE.MeshStandardMaterial({ map: freightBadge('dial'), roughness: 0.72 }),
      ledger: new THREE.MeshStandardMaterial({ map: freightBadge('ledger'), roughness: 0.83 }),
      needle: new THREE.MeshStandardMaterial({ color: 0xa63723, metalness: 0.29, roughness: 0.51 }),
    };
    realm.scene.add(this.group);
    for (const site of freightYards) this.makeScale(site);
  }

  // Merge transformed primitives within a material. All items share the resulting immutable meshes.
  join(parent, parts) {
    for (const [material, pieces] of Object.entries(parts)) {
      if (!pieces.length) continue;
      const xyz = [],
        norm = [],
        uv = [],
        tint = [];
      for (const { shape, pose, size, rotation, color } of pieces) {
        const indexed = shape.index ? shape.toNonIndexed() : shape;
        const copy = indexed.clone();
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation));
        copy.applyMatrix4(
          new THREE.Matrix4().compose(new THREE.Vector3(...pose), q, new THREE.Vector3(...size)),
        );
        const position = copy.attributes.position,
          normal = copy.attributes.normal,
          tex = copy.attributes.uv;
        for (let i = 0; i < position.count; i++) {
          xyz.push(position.getX(i), position.getY(i), position.getZ(i));
          norm.push(normal.getX(i), normal.getY(i), normal.getZ(i));
          uv.push(tex.getX(i), tex.getY(i));
          if (material === 'wood') tint.push(color.r, color.g, color.b);
        }
        copy.dispose();
        if (indexed !== shape) indexed.dispose();
        shape.dispose();
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      if (tint.length) geo.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
      const mesh = new THREE.Mesh(geo, this.mats[material]);
      mesh.castShadow = !['salt', 'ledger', 'dial'].includes(material);
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
  }

  batch() {
    const parts = {};
    const part = (mat, shape, pose, size, rotation = [0, 0, 0], color = 0xffffff) => {
      (parts[mat] ||= []).push({ shape, pose, size, rotation, color: new THREE.Color(color) });
    };
    return {
      parts,
      box: (mat, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, color = 0xd9c3a0) =>
        part(mat, new THREE.BoxGeometry(1, 1, 1), [x, y, z], [w, h, d], [rx, ry, rz], color),
      cylinder: (mat, x, y, z, top, bottom, length, n = 16, rx = 0, ry = 0, rz = 0, color = 0xd9c3a0) =>
        part(
          mat,
          new THREE.CylinderGeometry(top, bottom, length, n),
          [x, y, z],
          [1, 1, 1],
          [rx, ry, rz],
          color,
        ),
      plane: (mat, x, y, z, w, h, rx = 0, ry = 0, rz = 0) =>
        part(mat, new THREE.PlaneGeometry(w, h), [x, y, z], [1, 1, 1], [rx, ry, rz]),
    };
  }

  makeScale(site) {
    const group = new THREE.Group(),
      b = this.batch();
    for (let j = 0; j < 10; j++) {
      b.box(
        'wood',
        -1.08 + 0.24 * j,
        0.045,
        0,
        0.232,
        0.12,
        2.08,
        0,
        0,
        0,
        j % 3 === 0 ? 0xab9473 : 0xccb796,
      );
      for (const z of [-0.83, 0.83]) b.cylinder('iron', -1.08 + 0.24 * j, 0.11, z, 0.014, 0.014, 0.008, 6);
    }
    for (const z of [-0.99, 0.99]) b.box('iron', 0, 0.035, z, 2.41, 0.1, 0.048);
    b.box('wood', 0, 0.81, -1.32, 0.24, 1.62, 0.2);
    b.box('wood', 0, 0.33, -1.32, 0.95, 0.13, 0.15);
    for (const side of [-1, 1])
      b.box('iron', side * 0.23, 0.53, -1.32, 0.048, 0.67, 0.076, 0, 0, -side * 0.65);
    b.cylinder('brass', 0, 1.52, -1.27, 0.283, 0.295, 0.13, 36, Math.PI / 2);
    b.plane('dial', 0, 1.52, -1.197, 0.54, 0.54);
    b.box('wood', 0, 1.98, -1.36, 1.15, 0.36, 0.065);
    b.plane('ledger', 0, 1.98, -1.322, 1.12, 0.348);
    this.join(group, b.parts);
    const swivel = new THREE.Group();
    swivel.position.set(0, 1.49, -1.18);
    const needle = this.batch();
    needle.box('needle', 0, 0.086, 0, 0.014, 0.213, 0.012);
    needle.cylinder('brass', 0, 0, 0.01, 0.023, 0.023, 0.019, 12, Math.PI / 2);
    this.join(swivel, needle.parts);
    group.add(swivel);
    this.group.add(group);
    this.scales.set(site.id, { group, swivel, angle: 2.23 });
  }

  template(spec) {
    const key = spec.shape;
    if (this.prototypes.has(key)) return this.prototypes.get(key);
    const group = new THREE.Group(),
      b = this.batch();
    const [w, h, d] = freightMeasures[spec.shape];
    const tones = [0xd2b895, 0xc8a987, 0xd9c2a2, 0xbda482, 0xcfb593];
    if (key === 'cask') {
      const profile = [
        [-0.49, 0.295],
        [-0.41, 0.325],
        [-0.18, 0.371],
        [0.03, 0.388],
        [0.23, 0.364],
        [0.4, 0.325],
        [0.49, 0.295],
      ];
      for (let y = 1; y < profile.length; y++) {
        const [ay, ar] = profile[y - 1],
          [by, br] = profile[y];
        b.cylinder('wood', 0, (ay + by) * 0.5, 0, br, ar, by - ay, 20, 0, 0, 0, tones[y % 5]);
      }
      for (const [y, r] of [
        [-0.408, 0.329],
        [-0.215, 0.367],
        [0.203, 0.373],
        [0.409, 0.328],
      ]) {
        b.cylinder('iron', 0, y, 0, r + 0.005, r + 0.005, 0.043, 20);
        for (let i = 0; i < 4; i++) {
          const a = ((i + 0.12) * Math.PI) / 2;
          b.cylinder(
            'brass',
            Math.sin(a) * (r + 0.009),
            y,
            Math.cos(a) * (r + 0.009),
            0.013,
            0.013,
            0.008,
            8,
            Math.PI / 2,
            a,
          );
        }
      }
      b.cylinder('wood', 0, 0.49, 0, 0.287, 0.287, 0.016, 20, 0, 0, 0, 0xc1a37c);
      for (const x of [-0.18, -0.055, 0.075, 0.192])
        b.box('iron', x, 0.5, 0, 0.002, 0.002, 2 * Math.sqrt(0.273 ** 2 - x ** 2));
      b.cylinder('wood', 0.13, 0.503, 0.087, 0.035, 0.031, 0.014, 10, 0, 0, 0, 0x8c7758);
      // Shallow dark stave seams subtly follow the coopered curve instead of cutting across the hoops.
      for (let i = 0; i < 20; i++) {
        const a = (i * Math.PI) / 10,
          dx = Math.cos(a),
          dz = Math.sin(a);
        for (let n = 1; n < profile.length; n++) {
          const [y0, r0] = profile[n - 1],
            [y1, r1] = profile[n];
          const r = (r0 + r1) / 2;
          b.box(
            'wood',
            dx * r,
            (y0 + y1) * 0.5,
            dz * r,
            0.006,
            Math.hypot(y1 - y0, r1 - r0),
            0.006,
            Math.atan2((r1 - r0) * dz, y1 - y0),
            0,
            -Math.atan2((r1 - r0) * dx, y1 - y0),
            0x776a54,
          );
        }
      }
    } else {
      const slats = key === 'salt' ? 5 : 4;
      b.box('wood', 0, 0, 0, w - 0.035, h - 0.035, d - 0.035, 0, 0, 0, 0x7c6951);
      for (const s of [-1, 1]) {
        for (let i = 0; i < slats; i++) {
          const x = ((i + 0.5) * w) / slats - w / 2;
          b.box('wood', x, 0, s * (d / 2 - 0.016), w / slats - 0.007, h - 0.045, 0.027, 0, 0, 0, tones[i]);
          b.box(
            'wood',
            x,
            s * (h / 2 - 0.013),
            0,
            w / slats - 0.007,
            0.025,
            d - 0.017,
            0,
            0,
            0,
            tones[(i + 2) % 5],
          );
        }
        for (const y of [-1, 1]) {
          b.box('wood', 0, y * (h / 2 - 0.045), (s * d) / 2, w, 0.072, 0.022, 0, 0, 0, 0xb7a080);
          b.box('wood', (s * w) / 2, y * (h / 2 - 0.045), 0, 0.022, 0.072, d, 0, 0, 0, 0xbdab8c);
        }
        b.box('wood', (s * w) / 2, 0, 0, 0.027, h - 0.043, d - 0.025);
        for (const x of [-1, 1]) {
          b.box(
            'wood',
            x * (w / 2 - 0.041),
            0,
            s * (d / 2 + 0.006),
            0.062,
            h - 0.11,
            0.023,
            0,
            0,
            0,
            tones[1],
          );
          for (const y of [-1, 1])
            b.cylinder(
              'iron',
              x * (w / 2 - 0.043),
              y * (h / 2 - 0.044),
              s * (d / 2 + 0.016),
              0.013,
              0.013,
              0.012,
              8,
              Math.PI / 2,
            );
        }
        if (key === 'salt')
          b.plane('salt', 0, 0.013, s * (d / 2 + 0.024), 0.2, 0.2, 0, s === -1 ? Math.PI : 0);
        else b.box('cord', s * (w * 0.28), 0, d / 2 + 0.006, 0.013, h, 0.013);
      }
      if (key === 'salt') b.plane('salt', -0.1, h / 2 + 0.004, 0, 0.234, 0.234, -Math.PI / 2, 0, -0.12);
      else for (const x of [-1, 1]) b.box('cord', x * w * 0.28, h / 2 + 0.002, 0, 0.017, 0.013, d + 0.012);
    }
    this.join(group, b.parts);
    this.prototypes.set(key, group);
    return group;
  }

  item(key, spec) {
    if (!this.items.has(key)) {
      const group = this.template(spec).clone();
      group.name =
        spec.shape === 'salt'
          ? 'Ящик с клеймом соли'
          : spec.shape === 'cask'
            ? 'Бондарная бочка'
            : 'Тарный ящик';
      this.items.set(key, group);
      this.group.add(group);
    }
    return this.items.get(key);
  }

  sync(physics, dt) {
    const g = physics.owner;
    for (const item of physics.items) {
      const p = item.body.position,
        node = item.node;
      node.position.set(nearest(p.x, g.x), p.y, nearest(p.z, g.z));
      node.quaternion.copy(item.body.quaternion);
      node.visible = Math.hypot(wrapped(p.x - g.x), wrapped(p.z - g.z)) < 75;
    }
    for (const yard of physics.yards.values()) {
      const scale = this.scales.get(yard.id),
        { group, swivel } = scale;
      group.position.set(nearest(yard.x, g.x), yard.h, nearest(yard.z, g.z));
      group.visible = Math.hypot(wrapped(yard.x - g.x), wrapped(yard.z - g.z)) < 78;
      const target = 2.23 - (Math.min(42, yard.load) / 42) * 4.46;
      if (!dt) {
        scale.angle = target;
        scale.speed = 0;
      } else {
        const step = Math.min(1 / 24, dt);
        scale.speed = (scale.speed + (target - scale.angle) * 120 * step) * Math.exp(-8.3 * step);
        scale.angle += step * scale.speed;
      }
      swivel.rotation.z = scale.angle;
    }
  }
}

// The cargo stays in the physics scene. The two ends of each lifting strop follow the actual load
// and the knuckles solved by the arm rig, including when the held crate rotates against a post.
function poseFreightHands(realm, g, held, bob) {
  if (!realm.freightRig) {
    const group = new THREE.Group();
    const lines = [-1, 1].map(() => {
      const wrap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, 1, 7),
        realm.freightView.mats.cord,
      );
      const grip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.023, 0.023, 0.114, 9),
        realm.freightView.mats.iron,
      );
      wrap.receiveShadow = true;
      group.add(wrap, grip);
      return { wrap, grip, pose: new THREE.Object3D(), anchor: new THREE.Vector3() };
    });
    realm.camera.add(group);
    realm.freightRig = {
      group,
      lines,
      cameraRotation: new THREE.Quaternion(),
      loadRotation: new THREE.Quaternion(),
      v: new THREE.Vector3(),
      eye: new THREE.Vector3(),
      localEye: new THREE.Vector3(),
      localRight: new THREE.Vector3(),
      inverse: new THREE.Quaternion(),
      up: new THREE.Vector3(0, 1, 0),
      e: new THREE.Euler(),
    };
  }
  const rig = realm.freightRig,
    node = held.node,
    drag = held.spec.shape === 'cask';
  const [w, h, d] = freightMeasures[held.spec.shape];
  const eye = g.leg === 'lost' ? 0.78 : g.leg === 'chair' ? 1.32 : 1.71;
  rig.group.visible = true;
  rig.eye.set(g.x, walkingSurface(g.x, g.z) + g.air + eye + bob, g.z);
  rig.cameraRotation.setFromEuler(rig.e.set(g.pitch, g.yaw, 0, 'YXZ')).invert();
  rig.loadRotation.copy(node.quaternion);
  rig.inverse.copy(node.quaternion).invert();
  rig.localEye.copy(rig.eye).sub(node.position).applyQuaternion(rig.inverse);
  rig.localRight.set(Math.cos(g.yaw), 0, -Math.sin(g.yaw)).applyQuaternion(rig.inverse);
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1,
      arm = i === 0 ? realm.leftArm : realm.rightArm;
    const line = rig.lines[i];
    if (g.arm === 'lost' && side === 1) {
      line.wrap.visible = line.grip.visible = false;
      continue;
    }
    line.wrap.visible = line.grip.visible = true;
    // Use the near edge and keep each strop on the same side as its hand.
    const across = Math.abs(rig.localEye.z) >= Math.abs(rig.localEye.x);
    line.anchor
      .set(
        across ? side * Math.sign(rig.localRight.x || 1) * w * 0.35 : Math.sign(rig.localEye.x) * w * 0.43,
        drag ? h * 0.35 : h * 0.5,
        across ? Math.sign(rig.localEye.z) * d * 0.43 : side * Math.sign(rig.localRight.z || 1) * d * 0.35,
      )
      .applyQuaternion(rig.loadRotation)
      .add(node.position)
      .sub(rig.eye)
      .applyQuaternion(rig.cameraRotation);
    const pose = line.pose;
    pose.position.set(side * 0.22, drag ? -0.39 : -0.35, -0.49);
    pose.position.x += THREE.MathUtils.clamp(line.anchor.x - side * 0.22, -0.4, 0.4) * 0.18;
    pose.rotation.set(-0.72, side * 0.09, -side * 0.56);
    arm.place(pose, side, 0.3);
    line.grip.position.copy(pose.position);
    line.grip.quaternion.copy(pose.quaternion);
    line.grip.rotateZ(side * 0.85);
    rig.v.copy(line.anchor).sub(pose.position);
    line.wrap.scale.y = rig.v.length();
    line.wrap.quaternion.setFromUnitVectors(rig.up, rig.v.normalize());
    line.wrap.position.copy(line.anchor).add(pose.position).multiplyScalar(0.5);
  }
}
