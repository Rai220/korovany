'use strict';
// Coarse cliff meshes have vertex colour but no UVs. Carry the same
// strata as the adjoining hillside across LOD boundaries, including
// the moss on upper shelves. Share this material across every outcrop.
const shelfStone = new T.MeshLambertMaterial({ vertexColors: true });
shelfStone.onBeforeCompile = (s) => {
  s.uniforms.pigments = pigments;
  s.uniforms.fineNormal = reliefMap;
  s.uniforms.paintDetail = paintDetail;
  s.uniforms.cloudChart = cloudChart;
  s.uniforms.wetStone = climate.wet;
  landUniforms(s);
  s.vertexShader =
    'varying vec3 vWorld;\n' +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvWorld=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;'
    );
  s.fragmentShader =
    swatchGLSL +
    `
    varying vec3 vWorld;
    uniform sampler2D cloudChart,brush;
    uniform float daylight,seasonTime,wetStone;
    ` +
    s.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
       #include <color_fragment>
       vec3 rockPlane = abs(normalize(cross(dFdx(vWorld),dFdy(vWorld))));
       vec2 faceUV = rockPlane.y>.642?vWorld.xz:vec2(rockPlane.x>rockPlane.z?vWorld.z:vWorld.x,-vWorld.y);
       vec3 detailStone = albedo(faceUV*.108,4.);
       vec3 mossStone = albedo(faceUV*.231,9.);
       vec3 chalkStone = mix(detailStone*vec3(.928,1.057,1.14),mossStone*.86,.18+.32*rockPlane.y);
       vec2 ground = texture2D(cloudChart,(vWorld.xz+176.5)/353.).rg;
       float riseAbove = vWorld.y-ground.x*255.-ground.y+16.;
       float smudge = smoothstep(-.12,.68,riseAbove);
       vec3 bodyStone=mix(diffuseColor.rgb,chalkStone,.64);
       float grainRock=dot(chalkStone,vec3(.224,.667,.109));
       diffuseColor.rgb=bodyStone*(.653+1.845*grainRock)*(.735+.265*smudge)*(1.-wetStone*.32);
    `
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
       #include <normal_fragment_maps>
       vec3 grainNormal=facet(faceUV*.108,4.);
       grainNormal.xy*=.616;
       normal=mappedNormal(normal,faceUV,grainNormal,-vViewPosition);
    `
      )
      .replace('#include <opaque_fragment>', cloudShadow + '\n#include <opaque_fragment>');
};
const isOutcrop = (name) => ['moss', 'ledge', 'scree', 'cliff', 'granite'].includes(name);

// One visible list per species and detail level. Sparse terrain, like the
// cliff line, shares the distant buffers with close-up details at a ford.
class Outcrops {
  constructor(parent) {
    this.root = parent;
    this.groups = new Map();
    this.tmp = new T.Object3D();
    this.lastPos = vec(1e4, 0, 1e4);
    this.lastFacing = vec();
    this.axis = vec();
    this.frustum = new T.Frustum();
    this.projection = new T.Matrix4();
    this.clip = new T.Matrix4();
    this.sphere = new T.Sphere();
  }
  plant(name, x, y, z, w, h, d, heading = 0, pitch = 0, roll = 0, range = 1) {
    const a = relics.get(name),
      q = this.tmp;
    q.position.set(x, y, z);
    q.scale.set(w / a.size[0], h / a.size[1], d / a.size[2]);
    q.rotation.set(pitch, heading, roll, 'YXZ');
    q.updateMatrix();
    if (!this.groups.has(name)) this.groups.set(name, { a, members: [] });
    const r = max(w, h, d),
      size = min(5, 0.51 + sqrt(r) * 0.461);
    if (this.banks && r > 0.719) this.banks.push([a.meshes[1], q.matrix.clone()]);
    this.groups
      .get(name)
      .members.push({ x, y: y + 0.5 * h, z, r, scale: size * range, model: q.matrix.clone(), level: 2 });
  }
  build() {
    for (const group of this.groups.values()) {
      const { a, members } = group;
      group.meshes = a.meshes.map((geo, j) => {
        const q = instances(this.root, geo, j ? a.distant : a.mat, members.length, j === 0);
        q.instanceMatrix.setUsage(T.DynamicDrawUsage);
        q.name = a.key + ' ' + j;
        return q;
      });
      group.batches = group.meshes.map((mesh) => new FieldInstances([mesh]));
      group.cliff = isOutcrop(a.key);
      // Rotated shelves can extend far beyond their planting site. The
      // box of every LOD together encloses all visible silhouettes.
      const shape = new T.Box3(),
        bounds = new T.Box3();
      for (const geo of a.meshes) shape.union(geo.boundingBox);
      const radius = new T.Sphere();
      for (const item of members) {
        bounds.copy(shape).applyMatrix4(item.model).getBoundingSphere(radius);
        item.bounds = radius.clone();
      }
    }
  }
  update(view = camera) {
    const pos = view.position,
      front = view.getWorldDirection(this.axis);
    if (
      this.lite === lowDetail &&
      this.low === budget.pressure &&
      this.eye === view &&
      this.projection.equals(view.projectionMatrix) &&
      this.lastPos.distanceToSquared(pos) < 0.208 &&
      this.lastFacing.dot(front) > 0.998
    )
      return;
    this.low = budget.pressure;
    this.lite = lowDetail;
    this.lastPos.copy(pos);
    this.lastFacing.copy(front);
    this.eye = view;
    this.projection.copy(view.projectionMatrix);
    this.frustum.setFromProjectionMatrix(
      this.clip.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse)
    );
    const end = lowDetail ? 30 : budget.pressure ? 55 : 87,
      near = lowDetail ? 2.87 : budget.pressure ? 6.98 : 12.26,
      mid = lowDetail ? 10.12 : budget.pressure ? 18.51 : 29.5;
    for (const { a, members, meshes, batches, cliff } of this.groups.values()) {
      for (const batch of batches) batch.reset();
      meshes[0].material = lowDetail ? a.reduced : a.mat;
      if (cliff) {
        for (let j = 1; j < meshes.length; j++) meshes[j].material = lowDetail ? a.distant : shelfStone;
      }
      for (const q of members) {
        const x = q.x - pos.x,
          z = q.z - pos.z,
          y = q.y - pos.y;
        const dd = x * x + z * z + y * y * 0.375;
        const radius = q.r * 0.75;
        const beyond = end * q.scale + radius;
        if (dd > beyond * beyond) continue;
        const facing = x * front.x + z * front.z + y * front.y;
        const d = sqrt(dd);
        // Reserve the motion tolerated by the early return above, both
        // in metres and in camera angle. Reflection and shadow passes
        // still see nearby stones outside the primary pyramid.
        const sphere = this.sphere.copy(q.bounds);
        sphere.radius += 0.48 + 0.072 * sphere.center.distanceTo(pos);
        const seen = this.frustum.intersectsSphere(sphere);
        if (!seen && (lowDetail || (d > 19 + radius && facing + radius < d * 0.301))) continue;
        const l = (d - radius * 0.58) / q.scale;
        const lod = l < near + (q.level === 0 ? 2.71 : 0) ? 0 : l < mid + (q.level === 1 ? 3.21 : 0) ? 1 : 2;
        q.level = lod;
        batches[lod].add(q.model.elements, seen);
      }
      for (const batch of batches) batch.submit(view);
    }
  }
}
function hillside(w) {
  const r = rng(4930205),
    out = w.stones;
  for (let j = 0; j < 3940; j++) {
    const x = r() * 341 - 170.5,
      z = r() * 341 - 170.5;
    if (
      keepClear(x, z) ||
      site({ x, z }) ||
      road(x, z) < 3.4 ||
      waterInfo(x, z).d < 3.11 ||
      w.near(x, z, 0.37)
    )
      continue;
    const y = altitude(x, z),
      dx = altitude(x - 1, z) - altitude(x + 1, z),
      dz = altitude(x, z - 1) - altitude(x, z + 1);
    const grade = sqrt(dx * dx + dz * dz) * 0.5;
    if (grade > 0.641 && y > 11 && r() < 0.39) {
      // A rock face generally points down the fall line. Set the usable
      // shoulder back into the earth, keeping the collision surface clear.
      const a = Math.atan2(dx, dz),
        s = 0.84 + r() * 2.4;
      const h = min(2.19 * grade, 3.2) * s;
      if (grade > 1.53 && r() < 0.235)
        out.plant('cliff', x, y - 0.92 * h, z, 4.7 * s, h, 1.5 * s, a, 0.037, (r() - 0.5) * 0.141, 0.61);
      else
        out.plant(
          'granite',
          x,
          y - 0.77 * h,
          z,
          1.73 * s,
          h,
          0.928 * s,
          a,
          0.257 - 0.18 * r(),
          0.43 * (r() - 0.5),
          0.66
        );
    } else if (grade < 0.296 && r() < 0.334) {
      const q = r(),
        s = 0.28 + r() * 0.67;
      if (q < 0.12 && y < 24)
        out.plant('stump', x, y - 0.202 * s, z, s * 1.13, s * 0.62, s * 1.02, r() * TAU);
      else if (q < 0.22 && y < 18) out.plant('trunk', x, y - 0.088, z, s * 2.61, 0.282, 0.278, r() * TAU);
      else
        out.plant(
          q > 0.65 ? 'scree' : 'moss',
          x,
          y - 0.19 * s,
          z,
          0.89 * s,
          0.427 * s,
          1.11 * s,
          r() * TAU,
          0,
          r() * 0.27 - 0.15,
          0.724
        );
    }
  }
  // Small clusters of stones at the shoulders of the drove roads.
  for (let i = 0; i < 1070; i++) {
    const x = r() * 183 - 91,
      z = r() * 188 - 94,
      d = road(x, z);
    if (d > 3.85 || d < 1.45 || waterInfo(x, z).d < 0.46 || keepClear(x, z) || w.near(x, z, 0.22)) continue;
    for (let j = 0; j < 3; j++) {
      const xx = x + r() * 0.74,
        zz = z + r() * 0.814,
        s = 0.066 + r() * 0.26;
      out.plant(
        j === 1 ? 'ledge' : 'scree',
        xx,
        altitude(xx, zz) - s * 0.193,
        zz,
        s,
        s * 0.378,
        s * 0.78,
        r() * TAU,
        0,
        0,
        0.546
      );
    }
  }
}
