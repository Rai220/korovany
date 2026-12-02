'use strict';

const fieldHearths = [
  { id: 'charcoal-camp', map: 'country', x: -80.8, z: 78.15, r: 0.52, h: 1.04 },
  { id: 'north-watch', map: 'march', x: 12, z: -256.5, r: 0.58, h: 1.18 },
];
const fireFeel = { owner: null, map: '', left: 0, hiss: 0, damage: 0, guarded: false, label: '' };

function fireBodyHeight(g) {
  return g.leg === 'lost' ? 0.91 : g.leg === 'chair' ? 1.38 : 1.78;
}
function burnContact(g, amount, label, source) {
  if (g.health <= 0 || !(amount > 0)) return;
  const facing = source && Math.atan2(wrapped(g.x - source.x), wrapped(g.z - source.z));
  const guarded = !!source && g.blockTime > 0 && g.stamina > 0 && Math.abs(angles(facing - g.yaw)) < 1.18;
  if (guarded) {
    const absorbed = Math.min(g.stamina / 0.72, amount * 0.57);
    g.stamina -= absorbed * 0.72;
    amount -= absorbed;
  }
  if (hasTalent('bulwark', g)) amount *= 0.76;
  const f = fireFeel;
  if (f.owner !== g || f.left <= 0 || f.label !== label) f.damage = 0;
  const initial = f.owner !== g || f.left <= 0;
  f.owner = g;
  f.map = impactRegion(g);
  f.left = 0.64;
  f.damage += amount;
  f.guarded = guarded;
  f.label = label;
  g.health = Math.max(0, g.health - amount);
  if (initial || f.hiss <= 0) {
    f.hiss = 0.6;
    noiseFoley(0.18, guarded ? 1350 : 2100, guarded ? 0.12 : 0.17);
  }
  drawFireContact(g);
  if (g.health <= 0) death();
}
function drawFireContact(g) {
  const glare = $('fire-glare'),
    call = $('burn-call');
  if (!glare || !call) return;
  const active = fireFeel.owner === g && g.health > 0 && fireFeel.left > 0;
  const opacity = active ? Math.min(1, fireFeel.left * 2.5) : 0;
  glare.style.opacity = (opacity * (fireFeel.guarded ? 0.49 : 0.76)).toFixed(2);
  call.hidden = !active;
  if (active) {
    const msg = fireFeel.label + (fireFeel.guarded ? ' · щит гасит жар' : ' · ожог');
    if (call.textContent !== msg) call.textContent = msg;
    const loss = '−' + Math.ceil(fireFeel.damage);
    if (call.dataset.loss !== loss) call.dataset.loss = loss;
    call.style.opacity = opacity.toFixed(2);
  }
}
function registerOpenFire(node, x, y, z, r, h, rate, label) {
  (node.userData.openFires ||= []).push({ x, y, z, r, h, rate, label });
}
function fireVolumeContact(x, feet, z, g, f, wrap) {
  const dx = wrap ? wrapped(x - f.x) : x - f.x,
    dz = wrap ? wrapped(z - f.z) : z - f.z;
  if (feet + 0.07 > f.y + f.h || feet + fireBodyHeight(g) < f.y) return false;
  // The flame tapers above the coals. A vault over the tip or a brush past the stones is safe.
  const level = clamp((feet + 0.07 - f.y) / f.h, 0, 1);
  return Math.hypot(dx, dz) < f.r * (1 - 0.74 * level) + 0.29;
}
function fieldFireTick(g, dt) {
  const f = fireFeel,
    map = impactRegion(g);
  if (f.owner !== g || f.map !== map) {
    f.left = 0;
    f.hiss = 0;
  }
  if (f.left > 0 || f.owner !== g || f.map !== map) {
    f.left = Math.max(0, f.left - dt);
    f.hiss = Math.max(0, f.hiss - dt);
    f.owner = g;
    f.map = map;
    drawFireContact(g);
  }
  if (
    g.health <= 0 ||
    g.delivery ||
    g.horseRange?.flight?.witness ||
    (typeof prologue !== 'undefined' && prologue) ||
    (typeof floodRun !== 'undefined' && floodRun)
  )
    return false;
  let x,
    z,
    feet,
    sources = [];
  if (g.dungeon || g.inside) {
    x = g.roomX;
    z = g.roomZ;
    feet = (g.dungeon ? 0 : buildingFloor(g.inside, x, z)) + (g.air || 0);
    const scene = g.dungeon ? world.vaults?.get(g.dungeon)?.scene : world.rooms?.get(g.inside);
    sources = scene?.userData.openFires || [];
  } else {
    const m = g.march || g;
    x = m.x;
    z = m.z;
    for (const site of fieldHearths) {
      if (site.map !== (g.march ? 'march' : 'country')) continue;
      const dx = g.march ? x - site.x : wrapped(x - site.x),
        dz = g.march ? z - site.z : wrapped(z - site.z);
      if (Math.abs(dx) > 2 || Math.abs(dz) > 2) continue;
      sources.push({
        ...site,
        y: g.march ? marchFloor(site.x, site.z) : walkingSurface(site.x, site.z),
        rate: 16,
        label: 'Костёр',
      });
    }
    if (g.march && g.northernRoad?.lit && Math.abs(x - 64) < 4 && Math.abs(z + 800) < 4) {
      for (const a of world.marchView?.farlands?.braziers || [])
        sources.push({ x: a.x, y: a.h, z: a.z, r: 0.26, h: 1.03, rate: 13, label: 'Сигнальная жаровня' });
    }
    if (!g.march && world.fieldLandmarks) {
      // The landmark joinery may carry an open wick on a desk. Its frame rotates with the local terrain.
      for (const root of world.fieldLandmarks.values()) {
        if (
          !root.userData.openFires ||
          Math.abs(wrapped(x - root.position.x)) > 4 ||
          Math.abs(wrapped(z - root.position.z)) > 4
        )
          continue;
        for (const source of root.userData.openFires) {
          const p = root.localToWorld(new THREE.Vector3(source.x, source.y, source.z));
          sources.push({ ...source, x: p.x, y: p.y, z: p.z });
        }
      }
    }
    if (!sources.length) return false;
    feet = (g.march ? marchFloor(x, z) : walkingSurface(x, z)) + (g.air || 0);
  }
  let hottest;
  for (const source of sources) {
    if (
      (!hottest || source.rate > hottest.rate) &&
      fireVolumeContact(x, feet, z, g, source, map === 'country')
    )
      hottest = source;
  }
  if (hottest) burnContact(g, hottest.rate * dt, hottest.label);
  return g.health <= 0;
}

// Five irregular, rising tongues share one mesh. Normalized dimensions are also used by the heat volume.
function buildOpenFlame() {
  const positions = [],
    colors = [],
    phases = [],
    indices = [];
  const rings = [0, 0.12, 0.34, 0.56, 0.79, 1],
    widths = [0.58, 1, 0.83, 0.57, 0.29, 0.024];
  for (let f = 0; f < 6; f++) {
    const a = (f - 1) * 2.4,
      cx = f ? 0.55 * Math.cos(a) : 0,
      cz = f ? 0.55 * Math.sin(a) : 0;
    const length = f ? 0.48 + 0.18 * (0.5 + 0.5 * Math.sin(a * 2.1)) : 1,
      radius = f ? 0.31 : 0.45;
    const start = positions.length / 3;
    for (let j = 0; j < rings.length; j++)
      for (let k = 0; k < 8; k++) {
        const u = rings[j],
          theta = (k * Math.PI) / 4,
          r = widths[j] * radius;
        positions.push(
          cx + Math.cos(theta) * r + 0.13 * u * u * Math.sin(a + 1),
          length * u,
          cz + Math.sin(theta) * r + 0.13 * u * u * Math.cos(a + 1),
        );
        const c = new THREE.Color(j < 2 ? 0xffdf70 : j < 4 ? 0xff9824 : 0xe84213);
        colors.push(c.r, c.g, c.b);
        phases.push(a + u * 0.5);
        if (j) {
          const n = start + j * 8 + k,
            next = start + j * 8 + ((k + 1) % 8);
          indices.push(n - 8, n, next, next - 8, n - 8, next);
        }
      }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('phase', new THREE.Float32BufferAttribute(phases, 1));
  geo.setIndex(indices);
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexColors: true,
    side: THREE.DoubleSide,
    vertexShader:
      'uniform float time; attribute float phase; varying vec3 tint; void main(){vec3 p=position; float y=p.y; p.x+=y*y*(.16*sin(time*6.1+phase+y*4.)+.09*sin(time*9.3+phase)); p.z+=y*y*.17*cos(time*5.3+phase*2.); p.y*=.94+.065*sin(time*8.+phase); tint=color*(.94+.06*sin(time*8.4+phase)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
    fragmentShader:
      'varying vec3 tint; void main(){gl_FragColor=vec4(tint,1.);\n#include <colorspace_fragment>\n}',
  });
  return new THREE.Mesh(geo, mat);
}
function buildCampHearth(site) {
  const group = new THREE.Group(),
    flame = buildOpenFlame(),
    temp = new THREE.Object3D();
  const ring = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1),
    new THREE.MeshStandardMaterial({ color: 0x786c5b, roughness: 0.97 }),
    11,
  );
  const billets = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1, 0.9, 1, 9),
    new THREE.MeshStandardMaterial({ color: 0x372a22, roughness: 1 }),
    5,
  );
  for (let i = 0; i < ring.count; i++) {
    const a = (2 * Math.PI * i) / ring.count;
    temp.position.set(site.r * 1.22 * Math.cos(a), 0.065, site.r * 1.18 * Math.sin(a));
    temp.rotation.set(0.26 * Math.sin(a * 3), -a, 0.16 * Math.cos(a));
    temp.scale.set(0.18, 0.13 + (i % 3) * 0.013, 0.22);
    temp.updateMatrix();
    ring.setMatrixAt(i, temp.matrix);
  }
  for (let i = 0; i < billets.count; i++) {
    const a = i * 1.34;
    temp.position.set(0.15 * Math.cos(a), 0.09 + (i % 2) * 0.05, 0.15 * Math.sin(a));
    temp.rotation.set(0.19 * Math.sin(a), a, 1.48);
    temp.scale.set(0.08, 0.74, 0.08);
    temp.updateMatrix();
    billets.setMatrixAt(i, temp.matrix);
  }
  flame.position.y = 0.11;
  flame.scale.set(site.r, site.h - 0.11, site.r);
  ring.receiveShadow = billets.receiveShadow = true;
  const light = new THREE.PointLight(0xff9f40, 3.5, 5, 2);
  light.position.y = 0.53;
  group.add(ring, billets, flame, light);
  return { group, flame, light };
}
function drawFieldFires(realm, g, t) {
  if (g.delivery || g.inside || g.dungeon) return;
  const m = g.march || g,
    scene = g.march ? realm.marchView.scene : realm.scene;
  const fires = (scene.userData.hearths ||= new Map());
  for (const site of fieldHearths) {
    if (site.map !== (g.march ? 'march' : 'country')) continue;
    const x = g.march ? site.x : nearest(site.x, m.x),
      z = g.march ? site.z : nearest(site.z, m.z);
    const dist = Math.hypot(x - m.x, z - m.z);
    let fire = fires.get(site.id);
    if (!fire && dist < 64) {
      fire = buildCampHearth(site);
      scene.add(fire.group);
      fires.set(site.id, fire);
    }
    if (!fire) continue;
    fire.group.visible = dist < 65;
    if (!fire.group.visible) continue;
    fire.group.position.set(x, g.march ? marchFloor(x, z) : walkingSurface(x, z), z);
    fire.flame.material.uniforms.time.value = t;
    fire.light.visible = dist < 9;
    fire.light.intensity = 3.9 + 0.45 * Math.sin(t * 6.2) + 0.24 * Math.sin(t * 13.8);
  }
}
