'use strict';

// The weighhouses share a bills-of-lading system. Distances are metres and masses are kilograms.
const freightYards = [
  { id: 'crossing', title: 'Путевая весовая', x: -12, z: -56, pay: 18 },
  { id: 'forest', title: 'Лесной соляной двор', x: -44, z: 57.5, pay: 18 },
];
const freightManifest = [
  { id: 'seal-a', shape: 'salt', mass: 12, x: 2.55, z: 0.92 },
  { id: 'seal-b', shape: 'salt', mass: 12, x: 2.55, z: 0.92, stack: 0.59 },
  { id: 'cask', shape: 'cask', mass: 32, x: 4.05, z: -1.25 },
  { id: 'parcel', shape: 'parcel', mass: 6, x: 3.07, z: -1.14 },
];
const freightMeasures = {
  salt: [0.85, 0.58, 0.65],
  parcel: [0.62, 0.46, 0.49],
  cask: [0.78, 0.98, 0.78],
};
const freightTick = 1 / 60;
let freight = null;

class FreightWorld {
  constructor(owner, realm) {
    this.owner = owner;
    this.realm = realm;
    this.saved = owner.freight ||= {};
    this.saved.yards ||= {};
    this.saved.goods ||= {};
    this.items = [];
    this.yards = new Map();
    this.cells = new Set();
    this.neighborhood = new Map();
    this.accumulator = 0;
    this.audioCooldown = 0;
    this.hand = null;
    this.held = null;
    this.placing = null;
    this.pedestrians = new Map();
    this.view = realm.freightView ||= new FreightView(realm);
    this.view.group.visible = true;
    const C = CANNON;
    this.sim = new C.World({ gravity: new C.Vec3(0, -9.81, 0), allowSleep: true });
    this.sim.broadphase = new C.SAPBroadphase(this.sim);
    this.sim.solver.iterations = 13;
    this.sim.defaultContactMaterial.friction = 0.53;
    this.sim.defaultContactMaterial.restitution = 0.08;
    this.sim.defaultContactMaterial.contactEquationStiffness = 1e7;
    this.personShape = new C.Cylinder(0.31, 0.31, 1.52, 12);
    this.cargoMaterial = new C.Material('freight');
    this.trackMaterial = new C.Material('soil');
    this.sim.addContactMaterial(
      new C.ContactMaterial(this.cargoMaterial, this.trackMaterial, { friction: 0.65, restitution: 0.06 }),
    );
    this.floor = new C.Body({ mass: 0, material: this.trackMaterial, collisionFilterGroup: 2 });
    // A heightfield uses local Z as up. Reversing the map's Z samples aligns it with the rendered ground.
    if (!realm.freightSurface) {
      const extent = WORLD_LIMIT + 4,
        spacing = 2;
      const heights = [];
      for (let x = -extent; x <= extent; x += spacing) {
        const row = [];
        for (let z = extent; z >= -extent; z -= spacing) row.push(walkingSurface(x, z));
        heights.push(row);
      }
      realm.freightSurface = new C.Heightfield(heights, { elementSize: spacing });
    }
    this.floor.addShape(realm.freightSurface);
    this.floor.position.set(-WORLD_LIMIT - 4, 0, WORLD_LIMIT + 4);
    this.floor.quaternion.setFromAxisAngle(new C.Vec3(1, 0, 0), -Math.PI / 2);
    this.sim.addBody(this.floor);
    this.crateShapes = {};
    for (const [type, [w, h, d]] of Object.entries(freightMeasures)) {
      this.crateShapes[type] =
        type === 'cask' ? new C.Cylinder(w / 2, w / 2, h, 16) : new C.Box(new C.Vec3(w / 2, h / 2, d / 2));
    }
    this.handBody = new C.Body({ mass: 0, type: C.Body.KINEMATIC, collisionFilterMask: 0 });
    this.sim.addBody(this.handBody);
    this.wagonBody = new C.Body({
      mass: 0,
      type: C.Body.KINEMATIC,
      collisionFilterGroup: 2,
      shape: new C.Box(new C.Vec3(1.05, 0.64, 1.88)),
    });
    this.wagonBody.position.y = -150;
    this.sim.addBody(this.wagonBody);
    for (const site of freightYards) this.makeYard(site);
    this.reindex();
    const carried = this.items.find((item) => item.key === this.saved.held);
    if (
      carried &&
      !owner.inside &&
      !owner.delivery &&
      !owner.march &&
      distance(owner, carried.body.position) < 3
    )
      this.grip(carried);
    else this.saved.held = null;
    for (const yard of this.yards.values()) this.weigh(yard, 0);
    this.syncMeshes();
  }

  makeYard(site) {
    const C = CANNON,
      h = walkingSurface(site.x, site.z);
    const deck = this.staticBox(site.x, h + 0.045, site.z, 2.4, 0.12, 2.08);
    // The rear measuring pillar is solid for loads. It sits behind the receiving plate.
    this.staticBox(site.x, h + 0.8, site.z - 1.32, 0.27, 1.6, 0.22);
    const yard = {
      ...site,
      h,
      deck,
      goods: [],
      load: 0,
      stable: 0,
      state: (this.saved.yards[site.id] ||= {}),
    };
    this.yards.set(site.id, yard);
    for (const spec of freightManifest) {
      const key = site.id + '/' + spec.id;
      const body = new C.Body({
        mass: spec.mass,
        shape: this.crateShapes[spec.shape],
        material: this.cargoMaterial,
        collisionFilterGroup: 1,
        allowSleep: true,
        sleepSpeedLimit: 0.116,
        sleepTimeLimit: 0.42,
        linearDamping: 0.11,
        angularDamping: 0.22,
      });
      const item = {
        key,
        spec,
        yard,
        body,
        node: this.view.item(key, spec),
        record: (this.saved.goods[key] ||= []),
      };
      body.addEventListener('collide', (ev) => {
        if (this.audioCooldown > 0 || distance(this.owner, { x: body.position.x, z: body.position.z }) > 16)
          return;
        const impact = Math.abs(ev.contact.getImpactVelocityAlongNormal());
        if (impact < 0.95) return;
        this.audioCooldown = 0.12;
        resonantFoley(spec.shape === 'cask' ? 108 : 156, 0.12, Math.min(0.15, impact * 0.023), 54);
      });
      this.sim.addBody(body);
      if (!this.restore(item)) this.returnItem(item);
      this.items.push(item);
      yard.goods.push(item);
    }
  }

  staticBox(x, y, z, w, h, d) {
    const b = new CANNON.Body({
      mass: 0,
      position: new CANNON.Vec3(x, y, z),
      shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)),
      material: this.trackMaterial,
      collisionFilterGroup: 2,
    });
    this.sim.addBody(b);
    return b;
  }

  restore(item) {
    const r = item.record,
      b = item.body;
    if (
      r.length !== 14 ||
      !r.every(Number.isFinite) ||
      Math.abs(r[0]) > WORLD_LIMIT ||
      Math.abs(r[2]) > WORLD_LIMIT ||
      Math.abs(r[1] - walkingSurface(r[0], r[2])) > 55 ||
      Math.abs(Math.hypot(r[3], r[4], r[5], r[6]) - 1) > 0.04
    )
      return false;
    b.position.set(r[0], r[1], r[2]);
    b.quaternion.set(r[3], r[4], r[5], r[6]);
    b.velocity.set(r[7], r[8], r[9]);
    b.angularVelocity.set(r[10], r[11], r[12]);
    if (r[13]) b.sleep();
    this.snapPose(b);
    return true;
  }

  returnItem(item) {
    const { body, spec, yard } = item;
    const x = yard.x + spec.x,
      z = yard.z + spec.z;
    body.position.set(
      x,
      walkingSurface(x, z) + freightMeasures[spec.shape][1] / 2 + (spec.stack || 0) + 0.009,
      z,
    );
    body.quaternion.setFromEuler(0, spec.shape === 'cask' ? 0.24 : spec.shape === 'parcel' ? -0.21 : 0.1, 0);
    body.velocity.setZero();
    body.angularVelocity.setZero();
    body.force.setZero();
    body.torque.setZero();
    body.wakeUp();
    this.snapPose(body);
    this.store(item);
  }

  snapPose(body) {
    body.previousPosition.copy(body.position);
    body.previousQuaternion.copy(body.quaternion);
    body.aabbNeedsUpdate = true;
  }

  store({ body: b, record: r }) {
    const p = b.position,
      q = b.quaternion,
      v = b.velocity,
      w = b.angularVelocity;
    r[0] = p.x;
    r[1] = p.y;
    r[2] = p.z;
    r[3] = q.x;
    r[4] = q.y;
    r[5] = q.z;
    r[6] = q.w;
    r[7] = v.x;
    r[8] = v.y;
    r[9] = v.z;
    r[10] = w.x;
    r[11] = w.y;
    r[12] = w.z;
    r[13] = Number(b.sleepState === CANNON.Body.SLEEPING);
  }

  localWalls(x, z) {
    const ix = Math.floor(x / 12),
      iz = Math.floor(z / 12);
    for (let i = ix - 1; i <= ix + 1; i++)
      for (let j = iz - 1; j <= iz + 1; j++) {
        const key = this.realm.cellKey(i, j);
        if (this.cells.has(key)) continue;
        this.cells.add(key);
        for (const bounds of this.realm.obstacleCells.get(key) || []) {
          if (this.cells.has(bounds)) continue;
          this.cells.add(bounds);
          const [l, r, t, b] = bounds,
            cx = (l + r) / 2,
            cz = (t + b) / 2;
          this.staticBox(cx, walkingSurface(cx, cz) + 1.8, cz, r - l, 5, b - t);
        }
      }
  }

  reindex() {
    this.neighborhood.clear();
    for (const item of this.items) {
      const b = item.body;
      if (b.aabbNeedsUpdate) b.updateAABB();
      if (!item.outline || b.sleepState !== CANNON.Body.SLEEPING) {
        const shape = b.shapes[0];
        const vertices = (shape.convexPolyhedronRepresentation || shape).vertices;
        const footprint = vertices.map(p => b.quaternion.vmult(p)).sort((v,w) => v.x-w.x || v.z-w.z);
        const turn = (a,b,c) => (b.x-a.x)*(c.z-a.z) - (b.z-a.z)*(c.x-a.x);
        const chain = points => {
          const hull=[];
          for(const p of points){
            while(hull.length>=2 && turn(hull.at(-2),hull.at(-1),p)<=1e-8) hull.pop();
            hull.push(p);
          }
          hull.pop();
          return hull;
        };
        const left=chain(footprint), right=chain(footprint.reverse());
        item.outline=left.concat(right);
      }
      const { lowerBound: l, upperBound: u } = b.aabb;
      for (let x = Math.floor((l.x - 0.65) / 8); x <= Math.floor((u.x + 0.65) / 8); x++)
        for (let z = Math.floor((l.z - 0.65) / 8); z <= Math.floor((u.z + 0.65) / 8); z++) {
          const key = this.cellKey(x, z);
          if (!this.neighborhood.has(key)) this.neighborhood.set(key, []);
          this.neighborhood.get(key).push(item);
        }
    }
  }

  cellKey(x, z) {
    const n = PERIOD / 8;
    return (((x % n) + n) % n) * n + (((z % n) + n) % n);
  }

  blocking(x, z, r, who) {
    const g = this.owner;
    const near = this.neighborhood.get(this.cellKey(Math.floor(x / 8), Math.floor(z / 8)));
    if (!near) return null;
    const feet = walkingSurface(x, z) + (who === g ? g.air : 0);
    for (const item of near) {
      if (item === this.held && who === g) continue;
      const b = item.body,
        { lowerBound: l, upperBound: u } = b.aabb;
      if (feet >= u.y - 0.06 || feet + 1.45 < l.y + 0.04) continue;
      const xx = nearest(x, b.position.x),
        zz = nearest(z, b.position.z);
      if (Math.hypot(Math.max(l.x - xx, 0, xx - u.x), Math.max(l.z - zz, 0, zz - u.z)) >= r - 0.015) continue;
      const clearance = this.clearance(item,xx,zz);
      if (clearance >= r - 0.015) continue;
      // A box set on its side can brush a boot. A step out of that contact is always possible.
      if (who && (x!==who.x || z!==who.z) &&
          clearance > this.clearance(item,nearest(who.x,b.position.x),nearest(who.z,b.position.z)) + 0.00001) continue;
      return item;
    }
    return null;
  }

  clearance(item,x,z) {
    const points=item.outline, c=item.body.position;
    x-=c.x; z-=c.z;
    let d2=Infinity, inside=true;
    for(let i=0;i<points.length;i++){
      const a=points[i], b=points[(i+1)%points.length], dx=b.x-a.x, dz=b.z-a.z;
      const u=x-a.x, v=z-a.z;
      if(dx*v-dz*u<0) inside=false;
      const along=Math.max(0,Math.min(1,(dx*u+dz*v)/(dx*dx+dz*dz || 1)));
      d2=Math.min(d2,(u-dx*along)**2+(v-dz*along)**2);
    }
    return (inside?-1:1)*Math.sqrt(d2);
  }

  shove(x, z, dx, dz, who) {
    if (who !== this.owner) return;
    const item = this.blocking(x + dx, z + dz, bodyRadius(who), who);
    if (!item) return;
    const b = item.body;
    const impulse = new CANNON.Vec3(dx * 84, 0, dz * 84);
    const lever = new CANNON.Vec3(wrapped(x - b.position.x) * 0.36, 0.1, wrapped(z - b.position.z) * 0.36);
    b.applyImpulse(impulse, lever);
  }

  footrest(g, previous) {
    let height = 0;
    const near = this.neighborhood.get(this.cellKey(Math.floor(g.x / 8), Math.floor(g.z / 8)));
    if (!near || previous < 0.12 || g.vy > 0) return height;
    const groundY = walkingSurface(g.x, g.z);
    const from = new CANNON.Vec3(g.x, groundY + previous + 0.12, g.z);
    const to = new CANNON.Vec3(g.x, groundY + Math.max(0, g.air - 0.16), g.z);
    if (from.y <= to.y) return height;
    this.sim.raycastAll(from, to, { collisionFilterMask: 1, skipBackfaces: true }, (hit) => {
      if (hit.body !== this.held?.body && hit.hitNormalWorld.y > 0.66)
        height = Math.max(height, hit.hitPointWorld.y - groundY);
    });
    return height;
  }

  target(g, range = 2.65) {
    const fx = -Math.sin(g.yaw),
      fz = -Math.cos(g.yaw);
    let best = null;
    const eye = freightEye(g);
    const cp = Math.cos(g.pitch),
      up = Math.sin(g.pitch);
    // The yard is also a place to speak to people. Keep the real front face under the reticle,
    // independently of the distance to a passing worker.
    let rayItem, rayLength;
    if (
      this.items.some(
        (item) =>
          Math.abs(wrapped(item.body.position.x - g.x)) < range + 1 &&
          Math.abs(wrapped(item.body.position.z - g.z)) < range + 1,
      )
    ) {
      const end = new CANNON.Vec3(
        g.x + fx * cp * (range + 0.6),
        eye + up * (range + 0.6),
        g.z + fz * cp * (range + 0.6),
      );
      const result = new CANNON.RaycastResult();
      if (
        this.sim.raycastClosest(
          new CANNON.Vec3(g.x, eye, g.z),
          end,
          { collisionFilterMask: 1, skipBackfaces: true },
          result,
        )
      ) {
        rayItem = this.items.find((item) => item.body === result.body);
        rayLength = result.distance;
      }
    }
    for (const item of this.items) {
      const p = item.body.position,
        dx = wrapped(p.x - g.x),
        dz = wrapped(p.z - g.z),
        d = Math.hypot(dx, dz);
      if (
        d > range ||
        d < 0.15 ||
        (dx * fx + dz * fz) / d < 0.65 ||
        Math.abs(p.y - walkingSurface(g.x, g.z) - g.air - 0.82) > 1.6
      )
        continue;
      if (
        this.realm.free &&
        (!this.realm.free(g.x + dx * 0.5, g.z + dz * 0.5, 0.04) ||
          !this.realm.free(g.x + dx * 0.8, g.z + dz * 0.8, 0.04))
      )
        continue;
      if (item === rayItem) return { item, score: d, d, ray: rayLength };
      // Looking down chooses the bottom crate; normally take the upper one from a stack.
      const eyeY = walkingSurface(g.x, g.z) + g.air + 1.52;
      const aimError = Math.abs(p.y - eyeY - Math.tan(Math.max(-1.15, Math.min(0.9, g.pitch))) * d);
      const score = d + 0.26 * aimError;
      if (!best || score < best.score) best = { item, score, d };
    }
    return best;
  }

  option(g) {
    if (this.held) return { freight: true, label: this.placing ? 'Опускаете груз' : 'Поставить груз' };
    const pick = this.target(g);
    let scale;
    for (const yard of this.yards.values()) {
      const a = { x: yard.x, z: yard.z - 1.32 };
      if (distance(g, a) > 2.65) continue;
      scale = { freight: true, yard, a, label: yard.title + ' · ' + Math.round(yard.load) + ' кг' };
      const depth = yardSight(g,scale);
      if (Number.isFinite(depth) && depth < (pick?.ray ?? Infinity)) return scale;
    }
    if (pick) {
      const spec = pick.item.spec;
      return {
        freight: true,
        pick: pick.item,
        sight: pick.ray,
        a: pick.item.body.position,
        label:
          (spec.shape === 'cask'
            ? 'Подкатить бочку'
            : spec.shape === 'salt'
              ? 'Поднять ящик соли'
              : 'Взять тарный ящик') +
          ' · ' +
          spec.mass +
          ' кг',
      };
    }
    return scale || null;
  }

  aimHand(g) {
    const d = this.held?.spec.shape === 'cask' ? 1.29 : 0.99;
    const injury = g.leg === 'lost' ? -0.46 : g.leg === 'chair' ? -0.2 : 0;
    const y =
      walkingSurface(g.x, g.z) +
      g.air +
      injury +
      (this.held?.spec.shape === 'cask'
        ? 0.6
        : 1.17 + Math.max(-0.42, Math.min(0.55, Math.sin(g.pitch) * 0.93)));
    return new CANNON.Vec3(wrapped(g.x - Math.sin(g.yaw) * d), y, wrapped(g.z - Math.cos(g.yaw) * d));
  }

  grip(item) {
    this.held = item;
    const g = this.owner;
    this.saved.held = item.key;
    const b = this.held.body;
    b.wakeUp();
    this.handBody.position.copy(this.aimHand(g));
    const drag = this.held.spec.shape === 'cask';
    // Pull from the rim of a coopered barrel. Boxes are lifted from their upper handle.
    const grip = new CANNON.Vec3(
      0,
      drag ? 0.28 : freightMeasures[this.held.spec.shape][1] / 2,
      drag ? 0.16 : 0,
    );
    b.collisionFilterMask = ~8;
    this.hand = new CANNON.PointToPointConstraint(
      b,
      grip,
      this.handBody,
      new CANNON.Vec3(),
      drag ? 260 : 540,
    );
    this.sim.addConstraint(this.hand);
  }

  use(it) {
    if (this.held) return this.setDown();
    if (it.pick) {
      this.grip(it.pick);
      const drag = it.pick.spec.shape === 'cask';
      notify(
        drag ? 'Тяните бочку за обод · E отпустить' : 'Ящик в руках · E поставить · Удар — бросить',
        2.5,
      );
      return;
    }
    const yard = it.yard;
    const paid = yard.state.paid;
    modal(
      'Соляные склады',
      yard.title,
      '<p>' +
        (paid
          ? 'Наряд закрыт.'
          : 'Путевой наряд № 24. Поставьте на весы два ящика соли с красным клеймом. Когда стрелка установится на 24 кг, получите ' +
            yard.pay +
            ' монет.') +
        '</p><p>На чаше ' +
        Math.round(yard.load) +
        ' кг. Поднимите груз клавишей E и ещё раз нажмите E над настилом.</p>' +
        actions([
          ['freight-return', 'Собрать груз на складе'],
          ['freight-back', 'Отойти от весов'],
        ]),
    );
    $('freight-return').onclick = () => {
      for (const item of yard.goods) this.returnItem(item);
      yard.stable = yard.load = 0;
      this.reindex();
      this.syncMeshes();
      checkpoint();
      closeModal();
      capture();
    };
    $('freight-back').onclick = () => {
      closeModal();
      capture();
    };
  }

  setDown() {
    if (this.placing) return;
    const item = this.held, start = this.handBody.position.clone();
    const yard = [...this.yards.values()].find(y =>
      Math.abs(start.x - y.x) < 1.35 && Math.abs(start.z - y.z) < 1.19);
    if (!yard || item.spec.shape === 'cask') return this.release(false);
    const [w, height, d] = freightMeasures[item.spec.shape];
    const x = Math.min(yard.x + 1.17 - w / 2, Math.max(yard.x - 1.17 + w / 2, start.x));
    const z = Math.min(yard.z + 1.02 - d / 2, Math.max(yard.z - 1.02 + d / 2, start.z));
    let top = yard.h + 0.105;
    for (const other of this.items) {
      if (other === item) continue;
      const {lowerBound: l, upperBound: u} = other.body.aabb;
      if (x > l.x - w * 0.2 && x < u.x + w * 0.2 &&
          z > l.z - d * 0.2 && z < u.z + d * 0.2 && Math.abs(l.y - top) < 0.1)
        top = u.y;
    }
    // Move the hands to the receiving plate. The constrained box must travel, collide and settle itself.
    this.placing = { start, target: new CANNON.Vec3(x, top + height + 0.018, z), time: 0 };
    return true;
  }

  guideHeld(dt) {
    const item = this.held, b = item.body;
    const point = this.aimHand(this.owner);
    if (b.position.distanceTo(point) > 3.35) return this.release(false);
    if (this.placing) {
      const place = this.placing;
      place.time += dt;
      if (place.time >= 0.74 || point.distanceTo(place.start) > 1.15) return this.release(false);
      const u = Math.min(1, place.time / 0.55);
      place.start.lerp(place.target, u * u * (3 - 2 * u), point);
    }
    this.handBody.position.copy(point);
    this.handBody.aabbNeedsUpdate = true;
    b.wakeUp();
    if (item.spec.shape !== 'cask') {
      // Two strops keep the lid level, with limited wrist torque. The cask remains free to roll.
      const up = b.quaternion.vmult(new CANNON.Vec3(0,1,0));
      const strength = b.mass * 3.6, damping = b.mass * 0.42;
      b.torque.x += Math.max(-strength, Math.min(strength, -up.z * strength - b.angularVelocity.x * damping));
      b.torque.z += Math.max(-strength, Math.min(strength, up.x * strength - b.angularVelocity.z * damping));
    }
  }

  release(throwing) {
    if (!this.held) return false;
    const g = this.owner,
      item = this.held,
      b = item.body;
    this.saved.held = null;
    this.sim.removeConstraint(this.hand);
    b.collisionFilterMask = -1;
    this.hand = null;
    this.held = null;
    this.placing = null;
    b.wakeUp();
    if (throwing) {
      const power = b.mass > 20 ? 2.2 : 5.2;
      b.applyImpulse(
        new CANNON.Vec3(-Math.sin(g.yaw) * b.mass * power, b.mass * 1.2, -Math.cos(g.yaw) * b.mass * power),
        new CANNON.Vec3(0, 0.16, 0),
      );
    }
    this.store(item);
    return true;
  }

  strike(g, heavy, target, touched, contact) {
    const hit = touched ? {item:touched} : this.target(g, heavy ? 2.8 : 2.5);
    if (!hit || (target && distance(g, target) < hit.d - 0.12)) return false;
    const { body: b, spec } = hit.item;
    const power = heavy ? 6.2 : 4.2,
      impulse = new CANNON.Vec3(-Math.sin(g.yaw) * power * 9, heavy ? 16 : 7, -Math.cos(g.yaw) * power * 9);
    b.applyImpulse(
      impulse,
      contact ? new CANNON.Vec3(nearest(contact.x,b.position.x)-b.position.x,contact.y-b.position.y,nearest(contact.z,b.position.z)-b.position.z) :
      new CANNON.Vec3(-Math.cos(g.yaw) * 0.2, spec.shape === 'cask' ? 0.34 : 0.21, Math.sin(g.yaw) * 0.2),
    );
    resonantFoley(heavy ? 108 : 142, 0.13, 0.12, 49);
    this.store(hit.item);
    return true;
  }

  itemAtPoint(a) {
    const list = this.neighborhood.get(this.cellKey(Math.floor(a.x / 8), Math.floor(a.z / 8)));
    if (!list) return false;
    for (const item of list) {
      const { body: b, spec } = item,
        { lowerBound: l, upperBound: u } = b.aabb;
      if (a.y < l.y || a.y > u.y) continue;
      const hit = new CANNON.Vec3(nearest(a.x, b.position.x), a.y, nearest(a.z, b.position.z));
      const local = b.pointToLocalFrame(hit);
      const [w, h, d] = freightMeasures[spec.shape];
      if (
        Math.abs(local.y) > h / 2 ||
        Math.abs(local.x) > w / 2 ||
        Math.abs(local.z) > d / 2 ||
        (spec.shape === 'cask' && Math.hypot(local.x, local.z) > w / 2)
      )
        continue;
      return item;
    }
    return null;
  }

  arrowHit(a) {
    const item = this.itemAtPoint(a);
    if (!item) return false;
    const b = item.body;
    const hit = new CANNON.Vec3(nearest(a.x,b.position.x), a.y, nearest(a.z,b.position.z));
    b.applyImpulse(new CANNON.Vec3(a.dx * .085, a.dy * .085, a.dz * .085), hit.vsub(b.position));
    this.store(item);
    return true;
  }

  loadAt(id) {
    return this.yards.get(id)?.load || 0;
  }

  weigh(yard, dt) {
    const support = [];
    const deckTop = yard.h + 0.105;
    const candidates = this.items
      .filter((item) => {
        const b = item.body;
        return (
          item !== this.held &&
          Math.abs(b.position.x - yard.x) < 1.22 &&
          Math.abs(b.position.z - yard.z) < 1.08 &&
          b.velocity.lengthSquared() < 0.11 &&
          b.angularVelocity.lengthSquared() < 0.3
        );
      })
      .sort((a, b) => a.body.position.y - b.body.position.y);
    for (const item of candidates) {
      const { lowerBound: l, upperBound: u } = item.body.aabb;
      const low = l.y;
      if (
        Math.abs(low - deckTop) < 0.085 ||
        support.some((other) => {
          const { lowerBound: p, upperBound: q } = other.body.aabb;
          return (
            Math.abs(low - q.y) < 0.085 &&
            Math.min(u.x, q.x) - Math.max(l.x, p.x) > 0.12 &&
            Math.min(u.z, q.z) - Math.max(l.z, p.z) > 0.12
          );
        })
      )
        support.push(item);
    }
    yard.load = support.reduce((sum, item) => sum + item.spec.mass, 0);
    if (
      !yard.state.paid &&
      yard.load === 24 &&
      support.length === 2 &&
      support.every((i) => i.spec.shape === 'salt')
    ) {
      yard.stable += dt;
      if (yard.stable > 0.6) {
        yard.state.paid = true;
        this.owner.coins += yard.pay;
        notify('Вес сошёлся · ' + yard.title + ' · +' + yard.pay + ' монет', 4);
        this.owner.story.entries.push([
          yard.title,
          'Два ящика соли взвешены. По путевому наряду выплачено ' + yard.pay + ' монет.',
        ]);
        checkpoint();
      }
    } else yard.stable = 0;
  }

  placePedestrian(person) {
    let body = this.pedestrians.get(person);
    if (!body) {
      body = new CANNON.Body({
        type: CANNON.Body.KINEMATIC,
        mass: 0,
        shape: this.personShape,
        collisionFilterMask: 1,
        collisionFilterGroup: person === this.owner ? 8 : 4,
      });
      this.pedestrians.set(person, body);
      this.sim.addBody(body);
    }
    body.position.set(
      person.x,
      walkingSurface(person.x, person.z) + 0.79 + (person === this.owner ? this.owner.air : 0),
      person.z,
    );
    body.aabbNeedsUpdate = true;
  }

  syncPedestrians() {
    // The usual controller determines where a person walks. Their body also stops a cask
    // rolling in from behind while they are standing still. Only nearby actors enter the solver.
    for (const body of this.pedestrians.values()) body.collisionFilterMask = 0;
    const visit = (person) => {
      if (person !== this.owner && person.hp <= 0) return;
      if (
        !this.items.some(
          (i) =>
            Math.abs(wrapped(i.body.position.x - person.x)) < 3 &&
            Math.abs(wrapped(i.body.position.z - person.z)) < 3,
        )
      )
        return;
      this.placePedestrian(person);
      this.pedestrians.get(person).collisionFilterMask = 1;
    };
    visit(this.owner);
    for (const person of this.owner.actors || []) visit(person);
    for (const [person, body] of this.pedestrians)
      if (!body.collisionFilterMask) {
        this.sim.removeBody(body);
        this.pedestrians.delete(person);
      }
  }

  wagonContact(dt) {
    const w = this.owner.wagon,
      body = this.wagonBody;
    if (
      !w ||
      !this.items.some(
        (item) => Math.abs(item.body.position.x - w.x) < 9 && Math.abs(item.body.position.z - w.z) < 9,
      )
    ) {
      body.position.y = -150;
      body.velocity.setZero();
      body.aabbNeedsUpdate = true;
      return;
    }
    const target = new CANNON.Vec3(w.x, walkingSurface(w.x, w.z) + 0.76, w.z);
    const travel = target.vsub(body.position);
    if (travel.length() > 2.2) {
      body.position.copy(target);
      body.velocity.setZero();
    } else travel.scale(1 / Math.max(dt, 1 / 60), body.velocity);
    body.quaternion.setFromEuler(0, w.angle, 0);
    body.aabbNeedsUpdate = true;
  }

  tick(dt) {
    const g = this.owner;
    const outside = !g.inside && !g.dungeon && !g.delivery && !g.march;
    this.view.group.visible = outside;
    if (!outside) {
      if (this.held) this.release(false);
      return;
    }
    this.audioCooldown = Math.max(0, this.audioCooldown - dt);
    const waking = this.items.some((i) => i.body.sleepState !== CANNON.Body.SLEEPING);
    this.wagonContact(dt);
    const nearWagon = this.wagonBody.position.y > -100;
    const weighing = [...this.yards.values()].some((y) => y.load === 24 && !y.state.paid);
    if (waking || nearWagon || this.held || weighing) {
      this.syncPedestrians();
      for (const { body: b } of this.items)
        if (b.sleepState !== CANNON.Body.SLEEPING) this.localWalls(b.position.x, b.position.z);
      this.accumulator = Math.min(0.15, this.accumulator + dt);
      while (this.accumulator >= freightTick) {
        if (this.held) this.guideHeld(freightTick);
        this.sim.step(freightTick);
        this.accumulator -= freightTick;
      }
      for (const item of this.items) {
        const b = item.body;
        if (b.position.y < walkingSurface(b.position.x, b.position.z) - 3) this.returnItem(item);
        const x = wrapped(b.position.x),
          z = wrapped(b.position.z);
        if (x !== b.position.x || z !== b.position.z) {
          b.position.x = x;
          b.position.z = z;
          this.snapPose(b);
        }
        this.store(item);
      }
      this.reindex();
      for (const yard of this.yards.values()) this.weigh(yard, dt);
    }
    this.syncMeshes(dt);
  }

  syncMeshes(dt = 0) {
    this.view.sync(this, dt);
  }
}

function freightEye(g) {
  return walkingSurface(g.x, g.z) + g.air + (g.leg === 'lost' ? 0.78 : g.leg === 'chair' ? 1.32 : 1.71);
}

// Intersect the view ray with the person's body or a workstation. Both horizontal displacement and
// the height of the crosshair matter. The returned depth can be compared with an actual rigid-body ray hit.
function yardSight(g, option) {
  if (!option?.a) return Infinity;
  if (option.pick) return option.sight ?? Infinity;
  const a = option.a,
    person = Number.isFinite(a.hp);
  if (!person && !option.relay && !option.yard) return Infinity;
  const radius = person ? 0.34 : option.yard ? 0.33 : 0.5;
  const ground = walkingSurface(a.x, a.z);
  const low = ground + (person ? 0.16 : option.yard ? 0.15 : 0.65);
  const high = ground + (person ? 1.88 : option.yard ? 2.17 : 1.18);
  const cp = Math.cos(g.pitch),
    sy = Math.sin(g.pitch),
    fx = -Math.sin(g.yaw),
    fz = -Math.cos(g.yaw);
  const dx = wrapped(a.x - g.x),
    dz = wrapped(a.z - g.z),
    side = dx * fz - dz * fx;
  if (Math.abs(side) > radius || cp < 0.001) return Infinity;
  const proj = dx * fx + dz * fz,
    chord = Math.sqrt(Math.max(0, radius * radius - side * side));
  let start = Math.max(0, (proj - chord) / cp),
    end = (proj + chord) / cp;
  const eye = freightEye(g);
  if (Math.abs(sy) < 0.001) {
    if (eye < low || eye > high) return Infinity;
  } else {
    const t0 = (low - eye) / sy,
      t1 = (high - eye) / sy;
    start = Math.max(start, Math.min(t0, t1));
    end = Math.min(end, Math.max(t0, t1));
  }
  return start <= end ? start : Infinity;
}

function loadFreight(g, realm) {
  if (freight?.owner !== g) freight = new FreightWorld(g, realm);
}
