'use strict';
// The direct renderer has no second 3D pass. Project the highest silhouettes
// in three directions with line sweeps at world creation, then interpolate
// the baked channels as the sun turns. One map is 353 x 353 x four bytes.
const leanSky = { value: null };
function terrainLight(chart) {
  const n = chart.image.width,
    raw = chart.image.data;
  const mask = new Uint8Array(n * n * 4);
  const line = new Float32Array(n);
  const sweep = (component, sign, skew, slope) => {
    line.fill(-300);
    for (let j = 0; j < n; j++) {
      const x = sign > 0 ? n - 1 - j : j,
        shift = Math.round(skew * j);
      const last = Math.round(skew * (j - 1));
      const delta = shift - last;
      const step = delta < 0 ? -1 : 1;
      for (let i = 0; i < n; i++) {
        const z = step > 0 ? i : n - 1 - i,
          at = (x + z * n) * 4;
        const y = raw[at] + raw[at + 1] / 255;
        const h = z + delta < 0 || z + delta >= n ? -300 : line[z + delta] - slope;
        mask[at + component] = Math.round(255 * smooth(-1.25, 0.47, y - h));
        line[z] = max(h, y, raw[at + 3] - 0.39);
      }
    }
  };
  sweep(0, -1, 0.64, 0.75);
  sweep(2, 1, -0.19, 0.755);
  for (let x = 0; x < n; x++) {
    let h = -300;
    for (let z = n - 1; z >= 0; z--) {
      const i = (x + z * n) * 4,
        y = raw[i] + raw[i + 1] / 255;
      h -= 3.73;
      mask[i + 1] = Math.round(255 * smooth(-1.25, 0.45, y - h));
      mask[i + 3] = 255;
      h = max(y, raw[i + 3] - 0.39, h);
    }
  }
  const result = new T.DataTexture(mask, n, n, T.RGBAFormat);
  result.minFilter = result.magFilter = T.LinearFilter;
  result.needsUpdate = true;
  return result;
}
// The moving penumbra follows Rizzi's real armature. A small union mask
// avoids dark double joints. The receiving patch conforms to the slope.
class RiderShade {
  constructor(w) {
    this.paper = canvas(96, 96);
    this.ctx = this.paper.getContext('2d');
    const texture = new T.CanvasTexture(this.paper);
    texture.generateMipmaps = false;
    texture.minFilter = T.LinearFilter;
    const mat = new T.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      color: 0x111631,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    mat.forceSinglePass = true;
    mat.userData.dispose = true;
    const plane = new T.PlaneGeometry(1, 1, 10, 10);
    this.obj = mesh(w.root, plane, mat);
    this.obj.castShadow = this.obj.receiveShadow = this.obj.frustumCulled = false;
    this.obj.renderOrder = 1;
    this.marks = [
      'hips',
      'upperChest',
      'neck',
      'head',
      'leftUpperLeg',
      'leftLowerLeg',
      'leftFoot',
      'rightUpperLeg',
      'rightLowerLeg',
      'rightFoot',
      'leftUpperArm',
      'leftLowerArm',
      'leftHand',
      'rightUpperArm',
      'rightLowerArm',
      'rightHand',
    ].map((k) => ({ node: rizzi.avatar.bone(k), p: vec() }));
    this.links = [
      [0, 1, 0.38],
      [1, 2, 0.235],
      [2, 3, 0.273],
      [4, 5, 0.164],
      [5, 6, 0.138],
      [7, 8, 0.164],
      [8, 9, 0.138],
      [10, 11, 0.13],
      [11, 12, 0.104],
      [13, 14, 0.13],
      [14, 15, 0.104],
    ];
    this.last = -10;
  }
  update(g) {
    const obj = this.obj,
      p = g.p,
      d = climate.sun.value;
    obj.visible = !!(
      lowDetail &&
      rizzi.root.visible &&
      d.y > 0.09 &&
      p.lift < 1.12 &&
      !p.swimming &&
      waterDepth(p.x, p.z) < 0.212 &&
      g.s.weather.cloud < 0.91
    );
    if (!obj.visible) return;
    const t = g.s.time;
    if (t >= this.last && t - this.last < 0.047 && dist(obj.position, p) < 0.14) return;
    this.last = t;
    const scale = 1 / max(0.491, d.y);
    const dx = -d.x * scale,
      dz = -d.z * scale;
    const span = g.mount ? 9 : 6.6;
    const x = p.x,
      z = p.z,
      y = surface(x, z);
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 96, 96);
    ctx.setTransform(96 / span, 0, 0, 96 / span, 48, 48);
    ctx.strokeStyle = ctx.fillStyle = 'white';
    ctx.lineCap = 'round';
    for (const { node, p: v } of this.marks) {
      v.setFromMatrixPosition(node.matrixWorld);
      const delta = clamp(v.y - y, 0, 3.5);
      v.x = v.x - x + dx * delta;
      v.z = v.z - z + dz * delta;
    }
    for (const [j, k, width] of this.links) {
      const a = this.marks[j].p,
        b = this.marks[k].p;
      ctx.beginPath();
      ctx.lineWidth = width;
      ctx.moveTo(a.x, a.z);
      ctx.lineTo(b.x, b.z);
      ctx.stroke();
    }
    if (g.mount) {
      ctx.beginPath();
      ctx.ellipse(dx, dz, 0.48, 1.13, -p.yaw, 0, TAU);
      ctx.fill();
    }
    const pos = obj.geometry.attributes.position;
    obj.position.set(x, y, z);
    for (let i = 0; i < pos.count; i++) {
      const u = ((i % 11) - 5) * span * 0.1,
        v = (floor(i / 11) - 5) * span * 0.1;
      pos.setXYZ(i, u, surface(x + u, z + v) - y + 0.046, v);
    }
    pos.needsUpdate = obj.material.map.needsUpdate = true;
    obj.material.opacity =
      0.42 * (1 - g.s.weather.cloud) * smooth(0.09, 0.37, d.y) * (1 - smooth(0.46, 1.12, p.lift));
  }
}
function updateDirectLight() {
  if (inside || !game) return;
  if (lowDetail) {
    leanSky.value = world.cachedShade ??= terrainLight(world.lightChart);
    const shade = (world.riderShade ??= new RiderShade(world));
    shade.update(game);
  } else if (world.riderShade) world.riderShade.obj.visible = false;
}

// Rock columns remain visible from the farm. Use a single projected colour
// fetch on them instead of three normal maps or untextured polygons.
function weatheredStone() {
  const m = lightSurface();
  m.uniforms.image.value = packedEarth();
  m.vertexShader = m.vertexShader.replace(
    'vec3 n=normal;',
    'vec3 n=normal;texCoord=vec2(pt.x+pt.z*.689,pt.y+pt.z*.223)*vec2(.131,.149);'
  );
  m.fragmentShader = m.fragmentShader.replace(
    'vec3 tone=lit;',
    `vec3 mineral=texture2D(image,texCoord).rgb;
    vec3 tone=lit*mix(vec3(.72,.764,.851),vec3(1.183,1.117,.998),smoothstep(.091,.592,mineral.b));`
  );
  return m;
}
