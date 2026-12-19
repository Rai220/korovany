'use strict';
// Subsample the interior of each 22 m terrain patch. Retain *every* vertex
// along its boundary to join a more detailed neighbour without visible seams.
function coarseGround(step) {
  const triangles = [],
    v = (x, z) => x + 23 * z;
  const divisions = [0];
  for (let i = step; i < 22 - 1; i += step) divisions.push(i);
  divisions.push(22);
  for (let i = 1; i < divisions.length; i++)
    for (let j = 1; j < divisions.length; j++) {
      const x = divisions[i - 1],
        z = divisions[j - 1],
        u = divisions[i],
        w = divisions[j];
      if (x === 0 || z === 0 || u === 22 || w === 22) {
        const mid = v((x + u) >> 1, (z + w) >> 1),
          ring = [v(x, z)];
        if (x === 0) for (let a = z + 1; a < w; a++) ring.push(v(x, a));
        ring.push(v(x, w));
        if (w === 22) for (let a = x + 1; a < u; a++) ring.push(v(a, w));
        ring.push(v(u, w));
        if (u === 22) for (let a = w - 1; a > z; a--) ring.push(v(u, a));
        ring.push(v(u, z));
        if (z === 0) for (let a = u - 1; a > x; a--) ring.push(v(a, z));
        for (let k = 0; k < ring.length; k++) triangles.push(mid, ring[k], ring[(k + 1) % ring.length]);
      } else triangles.push(v(x, z), v(x, w), v(u, z), v(x, w), v(u, w), v(u, z));
    }
  return new T.Uint16BufferAttribute(triangles, 1);
}
// Terrain strips carry the full grid for physics and ray tests. For each
// camera submit only the continuous run between the first and last boxes
// touching the frustum. This keeps the index buffer static on camera turns
// and preserves all the triangles at the seams. Bounds are in world space.
const fieldOrigin = new T.Matrix4();
function clipTerrainStrip(obj, boxes, offsets) {
  const g = obj.geometry,
    whole = new T.Box3();
  for (const b of boxes) whole.union(b);
  let start = 0,
    end = boxes.length,
    previous = 0;
  obj.intersectsFrustum = function (view) {
    if (!view.intersectsBox || !this.matrixWorld.equals(fieldOrigin)) {
      start = 0;
      end = boxes.length;
      return view.intersectsObject(this);
    }
    if (!view.intersectsBox(whole)) return false;
    start = 0;
    end = boxes.length;
    while (start < end && !view.intersectsBox(boxes[start])) ++start;
    if (start === end) return false;
    while (end > start + 1 && !view.intersectsBox(boxes[end - 1])) --end;
    return true;
  };
  obj.onBeforeRender = function () {
    previous = g.drawRange.count;
    if (this.frustumCulled) g.setDrawRange(offsets[start], offsets[end] - offsets[start]);
  };
  obj.onAfterRender = () => g.setDrawRange(0, previous);
}

// A shared instance buffer holds foreground transforms first, followed by
// the objects only required by the directional light or the water mirror.
// The shadow pass always gets the complete list. Reducing the main draw
// to a prefix needs no GL buffer swap and never changes a collision shape.
class FieldInstances {
  constructor(layers, moving = false) {
    this.layers = layers;
    this.buffer = layers[0].instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.order = moving ? null : new Array(this.buffer.count);
    this.rear = [];
    this.reset();
    for (const mesh of layers) {
      mesh.instanceMatrix = this.buffer;
      mesh.onBeforeRender = (renderer, scene, lens) => {
        if (this.eye === lens) mesh.count = this.front;
      };
      mesh.onAfterRender = () => {
        mesh.count = this.count;
      };
    }
  }
  reset() {
    this.count = this.front = 0;
    this.dirty = this.buffer.count;
    this.rear.length = 0;
  }
  write(matrix) {
    const i = this.count++;
    if (this.order) {
      if (this.order[i] === matrix) return;
      this.order[i] = matrix;
    }
    this.dirty = min(this.dirty, i);
    this.buffer.array.set(matrix, i * 16);
  }
  add(matrix, visible) {
    if (visible) this.write(matrix);
    else this.rear.push(matrix);
  }
  submit(eye) {
    this.eye = eye;
    this.front = this.count;
    for (const m of this.rear) this.write(m);
    for (const obj of this.layers) {
      obj.count = this.count;
      obj.visible = this.count > 0;
    }
    if (this.dirty >= this.count) return;
    const a = this.buffer;
    // A second CPU update can happen before the renderer consumes the
    // first (teleport, camera cut, or while the whole scene is hidden).
    const pending = a.updateRanges[0];
    const first = min(this.dirty * 16, pending?.start ?? Infinity);
    const end = max(this.count * 16, pending ? pending.start + pending.count : 0);
    a.clearUpdateRanges();
    a.addUpdateRange(first, end - first);
    a.needsUpdate = true;
  }
}
function groundSheets(w, span = 16) {
  const count = Math.round(Math.sqrt(w.land.length));
  const sheets = [],
    first = w.land[0].geometry;
  for (let iz = 0; iz < count; iz++)
    for (let ix = 0; ix < count; ix += span) {
      const tiles = w.land.slice(iz * count + ix, iz * count + min(count, ix + span));
      const offsets = new Uint32Array(tiles.length + 1);
      const boxes = tiles.map(({ geometry: g }) => {
        g.computeBoundingBox();
        return g.boundingBox.expandByScalar(0.025);
      });
      const geometry = new T.BufferGeometry();
      for (const [name, attr] of Object.entries(first.attributes)) {
        const n = tiles.reduce((size, t) => size + t.geometry.attributes[name].array.length, 0);
        const data = new Float32Array(n);
        let j = 0;
        for (const tile of tiles) {
          const source = tile.geometry.attributes[name];
          const src = source.array;
          data.set(src, j);
          // The CPU tile and strip share the same immutable vertices.
          source.array = data.subarray(j, j + src.length);
          // Keep the native patch for the next campaign without retaining
          // a second valley in RAM. Exclude this world's extra support pins.
          if (tile.survey) tile.survey[name] = source.array.subarray(0, tile.survey[name].length);
          j += src.length;
        }
        geometry.setAttribute(name, new T.BufferAttribute(data, attr.itemSize));
      }
      geometry.computeBoundingSphere();
      let limit = 0,
        offset = 0;
      const buffers = tiles.map((tile) => {
        const u = tile.userData;
        const kinds = [tile.geometry.index, u.mid, u.low];
        const map = new Map();
        for (const source of kinds)
          map.set(source, offset ? source.array.map((k) => k + offset) : source.array);
        limit += max(...kinds.map((q) => q.count));
        offset += tile.geometry.attributes.position.count;
        return map;
      });
      if (offset > 65535) throw Error('Превышен размер участка рельефа');
      const index = new T.BufferAttribute(new Uint16Array(limit), 1);
      geometry.setIndex(index.setUsage(T.DynamicDrawUsage));
      const sheet = mesh(w.root, geometry, w.normalLand);
      sheet.castShadow = false;
      sheet.name = 'Долина ' + ix + '·' + iz;
      clipTerrainStrip(sheet, boxes, offsets);
      // Restrict long strips to boxes hit by this ray, independently of
      // whatever camera was last rendered (the mirror may be offscreen).
      sheet.raycast = function (cast, hits) {
        if (!this.matrixWorld.equals(fieldOrigin)) return T.Mesh.prototype.raycast.call(this, cast, hits);
        const size = geometry.drawRange.count;
        const first = geometry.drawRange.start;
        for (let k = 0; k < boxes.length; ++k) {
          if (!cast.ray.intersectsBox(boxes[k])) continue;
          geometry.setDrawRange(offsets[k], offsets[k + 1] - offsets[k]);
          T.Mesh.prototype.raycast.call(this, cast, hits);
        }
        geometry.setDrawRange(first, size);
      };
      const last = new Array(tiles.length);
      for (const tile of tiles) tile.sheet = sheet;
      sheets.push({
        tiles,
        sheet,
        refresh(material) {
          sheet.material = material;
          let start = 0;
          while (start < tiles.length && last[start] === tiles[start].geometry.index) ++start;
          if (start === tiles.length) return;
          let used = offsets[start];
          for (let i = start; i < tiles.length; i++) {
            const key = (last[i] = tiles[i].geometry.index);
            const translated = buffers[i].get(key);
            index.array.set(translated, used);
            used += translated.length;
            offsets[i + 1] = used;
          }
          geometry.setDrawRange(0, used);
          // A hidden page can change LOD multiple times before upload.
          const from = index.updateRanges.length
            ? min(index.updateRanges[0].start, offsets[start])
            : offsets[start];
          index.clearUpdateRanges();
          index.addUpdateRange(from, used - from);
          index.needsUpdate = true;
        },
      });
    }
  return sheets;
}
// During adaptive rendering the terrain normally switches to four metre
// cells before fighters leave view. Keep the metre grid only under visible
// actors. A footprint can straddle four tiles, especially after a fall.
function occupiedGround(w, pos) {
  const pins = (w.actorTiles ??= new Uint8Array(w.land.length));
  pins.fill(0);
  const side = (FIELD * 2) / 22;
  const mark = (q, range, r) => {
    const dx = q.x - pos.x,
      dz = q.z - pos.z;
    if (dx * dx + dz * dz > range * range || (q.lift || 0) > 2.7) return;
    const x0 = max(0, floor((q.x + FIELD - r) / 22));
    const x1 = min(side - 1, floor((q.x + FIELD + r) / 22));
    const z0 = max(0, floor((q.z + FIELD - r) / 22));
    const z1 = min(side - 1, floor((q.z + FIELD + r) / 22));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) pins[z * side + x] = 1;
  };
  if (budget.pressure && w.state?.entities) {
    for (const q of w.state.entities)
      mark(q, lowDetail ? 35 : 61, q.dragon ? 15 : q.boss ? 6.8 : q.species != null ? 3.9 : 2.58);
  }
  if (w.state?.herds) {
    const far = lowDetail ? 58 : 91;
    for (const h of w.state.herds)
      if (h.active) {
        mark(h, far, 2.15);
        for (const cow of h.cows) mark(cow, far, 2.15);
      }
    if (w.state.calves) for (const calf of w.state.calves) mark(calf, 38, 1.54);
  }
  return pins;
}
function gradeMeshes(w, pos) {
  if (!w.mids) {
    w.mids = coarseGround(4);
    w.far = coarseGround(8);
    w.normalLand = w.land[0].material;
    w.liteLand = liteTerrain();
    footholds(w);
    w.sheets = groundSheets(w);
    for (const tile of w.land) {
      tile.userData.nativeIndices = tile.geometry.index;
      const centre = tile.geometry.boundingSphere.center;
      tile.userData.bank = waterInfo(centre.x, centre.z).d < 16.1;
      // Keep the excavated bridge cells even on distant views. A coarse
      // triangle spanning both banks would fill the cut again.
      tile.userData.deck = deckMargin(centre.x, centre.z) < 11.1 || brookMargin(centre.x, centre.z) < 11.1;
    }
  }

  const pinned = occupiedGround(w, pos);
  const reduced = budget.pressure,
    mid2 = (reduced ? 34 : 86) ** 2,
    far2 = (lowDetail ? 74 : 172) ** 2,
    bank2 = (lowDetail ? 89 : 192) ** 2;
  for (let i = 0; i < w.land.length; i++) {
    const tile = w.land[i];
    const g = tile.geometry,
      centre = g.boundingSphere.center,
      d2 = (centre.x - pos.x) ** 2 + (centre.z - pos.z) ** 2;

    g.index =
      tile.userData.deck ||
      pinned[i] ||
      d2 < mid2 ||
      (!reduced && centre.y > 19) ||
      (tile.userData.bank && d2 < bank2)
        ? tile.userData.nativeIndices
        : d2 < far2
          ? tile.userData.mid
          : tile.userData.low;
    // A horizon still needs the intervening ground, particularly on the
    // far side of the valley. The frustum, not the player radius, culls.
  }
  for (const group of w.sheets) group.refresh(lowDetail ? w.liteLand : w.normalLand);
  for (const q of w.towns) {
    const d = dist(q, pos),
      close = d < (lowDetail ? 46 : 116);
    q.near.visible = close;
    if (close) detailIndex(q.district.geometry, 0.073, lowDetail);
  }
  detailStreets(w);
}

function splitScenery(p, span) {
  const m = bake(p),
    g = m.geometry,
    { position: v, color: c, normal: n } = g.attributes;
  const cells = new Map();
  for (let i = 0; i < v.count; i += 3) {
    const id = floor(v.getX(i) / span) + floor(v.getZ(i) / span) * 256;
    if (!cells.has(id)) cells.set(id, { pos: [], color: [], normal: [] });
    const cell = cells.get(id);
    for (let j = i; j < i + 3; j++) {
      cell.pos.push(v.getX(j), v.getY(j), v.getZ(j));
      cell.color.push(c.getX(j), c.getY(j), c.getZ(j));
      cell.normal.push(n.getX(j), n.getY(j), n.getZ(j));
    }
  }
  m.removeFromParent();
  g.dispose();
  const output = [];
  for (const cell of cells.values()) {
    const geo = new T.BufferGeometry();
    for (let [id, data] of [
      ['position', cell.pos],
      ['normal', cell.normal],
      ['color', cell.color],
    ])
      geo.setAttribute(id, new T.Float32BufferAttribute(data, 3));
    geo.computeBoundingSphere();
    const a = mesh(p, geo, vertexMat);
    a.castShadow = false;
    output.push(a);
  }
  return output;
}
let earthTones;
function packedEarth() {
  if (earthTones) return earthTones;
  // One sample replaces three diffuse layers in the direct renderer.
  const { data, width } = pigments.value.image;
  const count = width * width;
  const rgba = new Uint8Array(count * 4);
  for (let j = 0; j < count; j++) {
    const sample = (i, n) => data[(count * i + j) * 4 + n];
    rgba[4 * j] = min(255, sample(3, 1) * 1.26);
    rgba[4 * j + 1] = min(255, sample(6, 0) * 1.27);
    rgba[4 * j + 2] = min(255, sample(4, 1) * 1.04);
    rgba[4 * j + 3] = 255;
  }
  earthTones = new T.DataTexture(rgba, width, width);
  earthTones.wrapT = earthTones.wrapS = T.RepeatWrapping;
  earthTones.minFilter = T.LinearMipmapLinearFilter;
  earthTones.magFilter = T.LinearFilter;
  earthTones.generateMipmaps = true;
  earthTones.needsUpdate = true;
  return earthTones;
}
function liteTerrain() {
  const mat = new T.ShaderMaterial({
    vertexColors: true,
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      lightAmt: climate.light,
      sun: climate.sun,
      rain: climate.rain,
      cloud: climate.time,
      ao: ambientOcclusion,
      leanSky,
      warm: hearths,
      brush: { value: grain() },
      scar: pressed.scar,
      grainMap: { value: packedEarth() },
    },
    vertexShader: `
      uniform float lightAmt,rain;
      uniform sampler2D leanSky;
      uniform vec3 sun;
      attribute vec4 terrainMask;
      varying vec4 edges;
      varying float rockY;
      varying vec3 grass,lighting;
      varying vec2 plain;
      #include <fog_pars_vertex>
      void main(){
        edges=terrainMask;rockY=position.y;
        plain=position.xz;
        grass=color;
        vec3 bright=mix(vec3(1.193,1.187,1.033),vec3(.592,.787,.971),rain);
        float sunlit=.517+.676*max(0.,dot(normal,normalize(sun)));
        vec3 bank=texture2D(leanSky,(plain+176.5)/353.).rgb;
        float visibility=mix(bank.g,sun.x<0.?bank.r:bank.b,smoothstep(.08,.812,abs(sun.x)));
        float shade=(1.-visibility)*lightAmt*(1.-.81*rain);
        vec3 key=mix(vec3(.366,.504,.679),vec3(1.098,1.054,.973),1.-shade);
        lighting=mix(vec3(.127,.186,.367),key*bright*sunlit,lightAmt);
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform sampler2D ao,warm,brush,grainMap;
      uniform vec4 scar;
      uniform float lightAmt,rain,cloud;
      varying vec3 grass,lighting;
      varying vec2 plain;
      varying vec4 edges;
      varying float rockY;
      #include <fog_pars_fragment>
      void main(){
        vec3 grain=texture2D(brush,plain/10.).rgb;
        // Carry height into the stone pattern on steep banks. Sampling
        // only XZ here left vertical stripes behind the falling water.
        vec2 cliffUV=vec2(.167,-.23)*rockY*smoothstep(.57,.91,edges.y);
        vec3 grain3=texture2D(grainMap,plain*.308+grain.r*.067+cliffUV).rgb;
        float s=texture2D(ao,plain/352.+.5).r;
        float road=1.-smoothstep(1.67,2.63,edges.x+(grain.b-.5)*1.59);
        float rock=smoothstep(.35,.79,edges.y+grain.r*.322);
        vec3 grassTone=grass*vec3(.898,.997,.809)*(.264+1.431*grain3.r);
        vec3 path=mix(vec3(.169,.124,.081),vec3(.353,.267,.17),grain.r)*(.296+1.233*grain3.g);
        vec3 land=mix(grassTone,path,road);
        land=mix(land,vec3(.351,.255,.136)*(.691+.56*grain3.g),edges.z);
        vec3 slate=mix(vec3(.169,.177,.169),vec3(.061,.078,.079),edges.z);
        land=mix(land,slate*(.266+1.47*grain3.b),rock);
        land=mix(land,vec3(.862,.961,1.),smoothstep(.23,.92,edges.w+grain.g*.32-.62*rock));
        land*=.82+.25*grain.g+step(.48,grain.r)*.114;
        vec3 result=land*lighting*mix(vec3(.17,.42,.578),vec3(1.),s);
        if(lightAmt<.98){
          vec4 tint=texture2D(warm,plain/352.+.5);
          result+=land*tint.rgb*tint.a*(1.-lightAmt);
        }
        // This material is used only on the display-space low detail pass.
        if(scar.z>.01){
          float ash=smoothstep(-.33,.331,scar.z-distance(scar.xy,plain)+.68*(grain.g-.5));
          result=result*(1.-.81*ash)+vec3(.37,.056,.007)*scar.w*ash*grain3.b;
        }
        gl_FragColor=vec4(sqrt(max(result,0.)),1.);
        #include <fog_fragment>
      }`,
  });
  mat.userData.dispose = true;
  return mat;
}
