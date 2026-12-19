'use strict';
const ambientOcclusion = { value: null };
function landscapeShadows(w) {
  const paper = canvas(1024, 1024),
    ctx = paper.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.translate(512, 512);
  ctx.scale(512 / FIELD, 512 / FIELD);
  const circle = (x, z, r, k) => {
    const grad = ctx.createRadialGradient(x, z, 0, x, z, r);
    grad.addColorStop(0, 'rgba(0,0,0,' + k + ')');
    grad.addColorStop(0.57, 'rgba(0,0,0,' + k * 0.72 + ')');
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, z - r, 2 * r, 2 * r);
  };
  for (const v of w.grove.list) {
    circle(v.x, v.z, 1.72 * v.s, 0.74);
    circle(v.x + v.s * 2.1, v.z - v.s * 1.82, 3.92 * v.s, 0.43);
  }
  for (const b of w.blocks) {
    if (b.kind === 'tree') continue;
    const wide = b.kind === 'wall' ? 1.44 : 0.78;
    ctx.shadowBlur = wide * 3;
    ctx.shadowColor = '#000';
    ctx.fillStyle = b.kind === 'wall' ? '#424242' : '#818181';
    ctx.fillRect(b.x - b.w, b.z - b.d, 2 * b.w, 2 * b.d);
    ctx.shadowBlur = 0;
  }
  const t = new T.CanvasTexture(paper);
  t.flipY = false;
  ambientOcclusion.value = t;
  return t;
}
const fieldShade = `
  float occlusion=texture2D(valleyAO,vWorld.xz/352.+.5).r;
  outgoingLight*=mix(vec3(.18,.41,.59),vec3(1.),occlusion);
`;
class Meadows {
  constructor(parent) {
    this.root = group(parent);
    this.mat = fieldCards();
    this.full = this.mat;
    this.simple = budgetTurf();
    this.tiles = new Map();
  }
  create(ix, iz) {
    return grassland(this, ix, iz);
  }
  update(p) {
    const near = budget.lean ? 10 : budget.pressure ? 13 : 18;
    if (
      this.prev &&
      (p.x - this.prev.x) ** 2 + (p.z - this.prev.z) ** 2 < 1.25 ** 2 &&
      this.lastLow === lowDetail &&
      this.lastNear === near
    )
      return;
    if (this.lastLow !== lowDetail) {
      this.mat = lowDetail ? this.simple : this.full;
      for (const tile of this.tiles.values()) {
        tile.geometry.dispose();
        tile.removeFromParent();
      }
      this.tiles.clear();
    }
    this.prev = { x: p.x, z: p.z };
    this.lastLow = lowDetail;
    this.lastNear = near;
    const ix = floor(p.x / 9),
      iz = floor(p.z / 9);
    const far = lowDetail ? 16 : budget.pressure ? 21 : 31;
    const span = Math.ceil((far + 4) / 9);
    const shown = (far + 4) ** 2,
      retained = (far + 14) ** 2;
    for (let x = ix - span; x <= ix + span; x++)
      for (let z = iz - span; z <= iz + span; z++) {
        const k = 1000 * z + x,
          d = (x * 9 + 4.5 - p.x) ** 2 + (z * 9 + 4.5 - p.z) ** 2;
        if (d > shown || abs(x) > 21 || abs(z) > 21) continue;
        if (!this.tiles.has(k)) this.tiles.set(k, this.create(x, z));
      }
    for (const [key, tile] of this.tiles) {
      const { ix: x, iz: z, coarse } = tile.userData;
      const d = (x * 9 + 4.5 - p.x) ** 2 + (z * 9 + 4.5 - p.z) ** 2;
      if (d > retained) {
        tile.removeFromParent();
        tile.geometry.dispose();
        this.tiles.delete(key);
        continue;
      }
      // Far clumps are a stable prefix of the native field. Reduce the
      // density over several strides instead of replacing a 9 m square
      // in a single frame. Keep entire crossed pairs in the lite tier.
      const g = tile.geometry;
      const batch = lowDetail ? 12 : 6;
      const fraction = 1 - smooth(near - 3, near + 3, sqrt(d));
      const count = coarse + batch * Math.round(((g.index.count - coarse) * fraction) / batch);
      tile.visible = d < shown && count > 0;
      g.setDrawRange(0, count);
    }
  }
  dispose() {
    this.full.dispose();
    this.simple.dispose();
  }
}

// Sparse contact list for the nearby grass. It is updated independently
// from the nine-metre patch cache, so a stationary spectator sees the grass
// yield as soon as a body lands, including between terrain LOD changes.
const pressed = {
  stalks: { value: Array.from({ length: 12 }, () => new T.Vector4()) },
  stems: { value: Array.from({ length: 12 }, () => new T.Vector4()) },
  bends: { value: 0 },
  scar: { value: new T.Vector4() },
};
const foldBlades = `
   uniform vec4 stalks[12],stems[12],scar;
   uniform int bends;
   vec3 underfoot(vec3 p,vec3 root){
     float bow=.0;
     vec2 pull=vec2(0.);
     for(int i=0;i<12;i++){
       if(i>=bends)break;
       vec4 a=stalks[i],b=stems[i];
       vec2 d=root.xz-a.xy;
       if(dot(d,d)>b.w)continue;
       vec2 to=d-a.zw*clamp(dot(a.zw,d)*b.x,-1.,1.);
       float w=b.z*(1.-smoothstep(.23,1.,dot(to,to)*b.y));
       bow=max(bow,w);
       pull+=to*w;
     }
     float fire=0.;
     if(scar.z>.001){
       float e=distance(root.xz,scar.xy);
       fire=1.-smoothstep(.68*scar.z,scar.z,e);
     }
     vec3 q=p-root;
     q.xz+=clamp(pull,vec2(-.542),vec2(.542))*max(0.,q.y)*1.43;
     q.y*=1.-.943*bow;
     return root+q*(1.-fire);
   }
`;
function pressGround(w, p) {
  let count = 0;
  const c = pressed.scar.value;
  const mark = w.state?.hunt?.scar;
  if (mark) c.set(mark.x, mark.z, mark.radius, 0);
  else c.set(0, 0, 0, 0);
  if (!game || game.s !== w.state) {
    pressed.bends.value = 0;
    return;
  }
  for (const n of w.state.entities) {
    if (!n.dead || dist(n, p) > 34) continue;
    const a = game.actors.get(n);
    if (!a?.root.visible) continue;
    let pos, length, width, weight, along;
    if (n.dragon) {
      const q = game.hunt?.view.remains;
      if (!q) continue;
      pos = q.end;
      const burn = smooth(2.69, 5.681, n.dead);
      const warmth = smooth(2.69, 3.97, n.dead) * (1 - smooth(4.49, 6.27, n.dead));
      c.set(pos.x, pos.z, 3.78 * burn, warmth);
      length = 2.4;
      width = 2.304;
      weight = smooth(0.38, 1, n.dead) * (1 - smooth(5, 6.239, n.dead));
      along = n.yaw;
    } else {
      const f = a.fallen;
      if (!f) continue;
      pos = a.root.position;
      length = (f.kind == null ? 0.739 : f.kind === 3 ? 0.957 : 0.621) * f.size;
      width = (f.kind == null ? 0.504 : f.kind === 3 ? 0.814 : 0.73) * f.size;
      weight =
        smooth(0.487, 1, n.dead / f.duration) * (1 - smooth(n.looted ? 14 : 93, n.looted ? 16 : 95, n.dead));
      along = n.fall.yaw;
    }
    if (weight < 0.009 || count === 12) continue;
    pressed.stalks.value[count].set(pos.x, pos.z, length * sin(along), length * cos(along));
    pressed.stems.value[count].set(1 / (length * length), 1 / (width * width), weight, (length + width) ** 2);
    count++;
  }
  pressed.bends.value = count;
}
const darkSoil = `
  if(scar.z>.008){
    vec2 ashDelta=vWorld.xz-scar.xy;
    float distanceFromPyre=length(ashDelta*vec2(.944,1.034));
    if(distanceFromPyre<scar.z+2.11){
      float rim=scar.z-distanceFromPyre+.82*(spread.b-.46)+.61*(micro.r-.417);
      float coal=smoothstep(-.19,.38,rim);
      float fleckMask=smoothstep(.53,.737,micro.g*.732+spread.y*.521);
      vec3 cooled=outgoingLight*vec3(.196,.133,.091)*(.623+.96*micro.b);
      outgoingLight=mix(outgoingLight,cooled,coal);
      outgoingLight+=scar.w*(.347+.694*fleckMask)*vec3(.914,.164,.019)*
        (smoothstep(-1.29,.016,rim)*(1.-smoothstep(.01,.8,rim))+.361*coal*fleckMask);
    }
  }
`;
