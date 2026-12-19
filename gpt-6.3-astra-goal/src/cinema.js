'use strict';
// Passes share a single oversized triangle. Offscreen buffers for optional
// effects have no depth attachment and are allocated only on first use.
const fullscreenVS = `
varying vec2 coord;
void main(){
  coord=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`;
const downFilter = `
 varying vec2 coord;
 uniform sampler2D image;
 uniform vec2 scale;
 uniform float gate;
 void main(){
   vec2 a=scale,b=vec2(a.x,-a.y);
   vec3 v=texture2D(image,coord).rgb*4.;
   v+=texture2D(image,coord+a).rgb+texture2D(image,coord-a).rgb;
   v+=texture2D(image,coord+b).rgb+texture2D(image,coord-b).rgb;
   v*=.125;
   float power=max(dot(v,vec3(.236,.681,.083)),.718*max(v.r,v.b));
   gl_FragColor=vec4(min(vec3(3.7),v)*mix(1.,smoothstep(.52,1.224,power),gate),1.);
 }
`;
class RenderGraph {
  constructor() {
    this.size = new T.Vector2();
    this.look = vec();
    this.head = vec();
    this.storage = new Map();
    this.programs = [];
    this.metrics = { frames: 0, passes: 0, calls: 0, triangles: 0, targets: 0 };
    this.stats = {};
    this.shadow = { at: -Infinity, light: null, center: vec() };
    this.scene = new T.Scene();
    this.eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new T.Mesh(geo, null);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }
  // RGB 11/11/10 consumes four bytes per HD pixel. Verify renderability
  // on the actual driver before provisioning the full-resolution target.
  detectFormat() {
    if (!budget.floatColor) return 'byte';
    const gl = renderer.getContext(),
      prior = renderer.getRenderTarget();
    const tmp = new T.WebGLRenderTarget(2, 2, { type: T.UnsignedInt101111Type, format: T.RGBFormat });
    let valid = false;
    try {
      renderer.setRenderTarget(tmp);
      valid = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    } finally {
      renderer.setRenderTarget(prior);
      tmp.dispose();
    }
    return valid ? 'packed' : 'half';
  }
  buffer(key, kind = this.hdr, depth = false) {
    const options =
      kind === 'packed'
        ? { format: T.RGBFormat, type: T.UnsignedInt101111Type }
        : kind === 'half'
          ? { type: T.HalfFloatType }
          : { type: T.UnsignedByteType };
    const rt = new T.WebGLRenderTarget(2, 2, {
      ...options,
      stencilBuffer: false,
      depthBuffer: depth,
      generateMipmaps: false,
    });
    if (depth) rt.depthTexture = new T.DepthTexture(2, 2, T.UnsignedIntType);
    rt.texture.name = key;
    this.storage.set(key, { rt, bpp: (kind === 'half' ? 8 : 4) + (depth ? 4 : 0), live: false });
    return rt;
  }
  program(fragmentShader, values) {
    const uniforms = {};
    for (const [k, v] of Object.entries(values)) uniforms[k] = { value: v };
    const m = new T.ShaderMaterial({
      uniforms,
      vertexShader: fullscreenVS,
      fragmentShader,
      depthWrite: false,
      depthTest: false,
      blending: T.NoBlending,
    });
    this.programs.push(m);
    return m;
  }
  setup() {
    if (this.main) return;
    this.hdr = this.detectFormat();
    this.main = this.buffer('scene', this.hdr, true);
    this.bright = this.buffer('glow');
    this.wide = this.buffer('halo');
    this.light = this.buffer('illumination', 'half');
    this.skyScatter = new AerialLight(
      this.main.depthTexture,
      this.buffer('air', budget.floatColor ? 'half' : 'byte')
    );
    this.programs.push(this.skyScatter.pass);
    this.sunlight = new SunCache(this);
    this.history = new FrameHistory(this);
    this.bloom = this.program(downFilter, { image: null, scale: new T.Vector2(), gate: 0 });
    this.trace = this.program(screenRayProgram, {
      source: this.main.texture,
      depthBuffer: this.main.depthTexture,
      project: camera.projectionMatrix,
      unproject: camera.projectionMatrixInverse,
      light: vec(),
      up: vec(),
      resolution: new T.Vector2(),
      nearFar: new T.Vector2(),
      wet: 0,
      day: 0,
    });
    this.finish = this.program(filmResolve, {
      beauty: this.main.texture,
      depthMap: this.main.depthTexture,
      lighting: null,
      airLight: null,
      bloom: null,
      halo: null,
      pixel: new T.Vector2(),
      raySize: new T.Vector2(),
      clipRange: new T.Vector2(),
      sunUV: new T.Vector2(),
      heat: new T.Vector4(),
      temporal: false,
      eddy: grain(),
      day: 1,
      rain: 0,
      exposure: 1,
      focus: 0,
      aperture: 0,
      glare: 0,
      room: 0,
      airLive: 0,
      stormFlash: 0,
      tick: 0,
      rayLive: false,
      glow: false,
      sharpening: 0,
    });
  }
  target(rt, w, h) {
    if (rt) {
      rt.setSize(w, h);
      this.storage.get(rt.texture.name).live = true;
    }
    renderer.setRenderTarget(rt);
  }
  blit(pass, target, w, h) {
    this.target(target, w, h);
    this.quad.material = pass;
    renderer.render(this.scene, this.eye);
    this.metrics.passes++;
  }
  retire(rt) {
    const v = this.storage.get(rt.texture.name);
    if (v.live) {
      rt.dispose();
      v.live = false;
    }
  }
  release() {
    for (const s of this.storage.values())
      if (s.live) {
        s.rt.dispose();
        s.live = false;
      }
    this.sunlight?.detach();
    this.shadow.light = null;
    if (this.history) this.history.owner = null;
    this.metrics.targets = 0;
    if (this.skyScatter) {
      this.skyScatter.u.canopy.value = null;
      this.skyScatter.u.topography.value = null;
    }
  }
  dispose() {
    this.release();
    for (const p of this.programs) p.dispose();
    this.quad.geometry.dispose();
    this.storage.clear();
  }
  shadowDue() {
    const lamp = world.sun,
      prev = this.shadow,
      g = game,
      t = g.s.time;
    // Never hold the cast pose across combat, a camera cut or a long
    // displacement. The receiver always samples the matrix of the last map.
    const fast =
      g.opening ||
      g.trial ||
      g.hunt?.n ||
      g.dodge ||
      g.attackTime ||
      g.duel?.focus ||
      ui.conversation ||
      album;
    const interval = fast ? 0 : budget.pressure ? 0.068 : 0.033;
    if (
      prev.light === lamp &&
      lamp.shadow.map &&
      t >= prev.at &&
      t - prev.at < interval &&
      prev.center.distanceToSquared(lamp.position) < 0.152
    )
      return false;
    prev.at = t;
    prev.light = lamp;
    prev.center.copy(lamp.position);
    return true;
  }
  resolveLighting(w, h) {
    const f = this.finish.uniforms;
    f.rayLive.value = budget.rays;
    f.lighting.value = null;
    if (!budget.rays) return;
    const u = this.trace.uniforms;
    u.light.value
      .copy(world.sun.position)
      .sub(world.sun.target.position)
      .transformDirection(camera.matrixWorldInverse);
    u.up.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
    u.resolution.value.set(1 / w, 1 / h);
    u.nearFar.value.set(camera.near, camera.far);
    u.wet.value = inside ? 0 : climate.wet.value;
    u.day.value = inside ? 0.42 : climate.light.value * (1 - game.s.weather.cloud * 0.86);
    const scale = album ? 2 : budget.automatic ? 3 : 2;
    const x = max(2, Math.ceil(w / scale)),
      y = max(2, Math.ceil(h / scale));
    this.blit(this.trace, this.light, x, y);
    f.raySize.value.set(x, y);
    f.lighting.value = this.light.texture;
  }
  resolveBloom(w, h) {
    const f = this.finish.uniforms;
    f.glow.value = !budget.economy;
    f.bloom.value = f.halo.value = null;
    if (!f.glow.value) return;
    const b = this.bloom.uniforms;
    b.gate.value = 1;
    b.scale.value.set(1.11 / w, 1.11 / h);
    b.image.value = this.main.texture;
    this.blit(this.bloom, this.bright, max(2, w >> 2), max(2, h >> 2));
    b.gate.value = 0;
    b.scale.value.set(1.36 / this.bright.width, 1.36 / this.bright.height);
    b.image.value = this.bright.texture;
    this.blit(this.bloom, this.wide, max(2, w >> 4), max(2, h >> 4));
    f.bloom.value = this.bright.texture;
    f.halo.value = this.wide.texture;
  }
  resolve(w, h) {
    const f = this.finish.uniforms;
    this.resolveLighting(w, h);
    this.skyScatter.render(this, w, h);
    f.airLight.value = f.airLive.value ? this.skyScatter.target.texture : null;
    this.resolveBloom(w, h);
    const q = this.look.copy(climate.sun.value).multiplyScalar(90).add(camera.position).project(camera);
    f.sunUV.value.set(q.x * 0.5 + 0.5, q.y * 0.5 + 0.5);
    f.glare.value =
      inside || q.z < 0 || q.z > 1
        ? 0
        : max(0, 1 - max(abs(q.x), abs(q.y)) * 0.68) * climate.light.value * (1 - climate.rain.value);
    f.pixel.value.set(1 / w, 1 / h);
    f.clipRange.value.set(camera.near, camera.far);
    f.room.value = inside ? 1 : 0;
    f.day.value = climate.light.value;
    f.stormFlash.value = inside ? 0 : climate.flash.value;
    f.sharpening.value = 0.163 + 0.42 * (1 - budget.ratio);
    lensControls(this);
    f.temporal.value = this.history.active;
    this.metrics.temporal = this.history.active;
    this.metrics.historyWeight = this.history.active ? this.history.weight : 0;
    if (this.history.active) this.history.finish(this);
    else this.blit(this.finish, null);
  }
  render() {
    const m = this.metrics;
    m.frames++;
    m.passes = 1;
    m.traced = false;
    m.temporal = false;
    m.shadow = false;
    m.mirror = false;
    const info = renderer.info,
      previous = info.autoReset;
    const shadows = renderer.shadowMap,
      auto = shadows.autoUpdate;
    const matrices = scene.matrixWorldAutoUpdate;
    info.autoReset = false;
    info.reset();
    try {
      if (lowDetail) {
        if (m.targets) this.release();
        if (!inside) world.river.flat();
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        Object.assign(this.stats, info.render);
      } else {
        this.setup();
        renderer.getDrawingBufferSize(this.size);
        const w = max(2, Math.round(this.size.x * budget.ratio)),
          h = max(2, Math.round(this.size.y * budget.ratio));
        this.sunlight.update(this);
        m.traced = budget.rays;
        const shadowDue = this.shadowDue();
        shadows.autoUpdate = false;
        shadows.needsUpdate = false;
        // Reflection and beauty see exactly the same transforms.
        if (matrices) scene.updateMatrixWorld();
        scene.matrixWorldAutoUpdate = false;
        const draws = info.render.calls;
        if (!inside) world.river.reflect();
        m.mirror = info.render.calls > draws;
        if (m.mirror) m.passes++;
        shadows.needsUpdate = shadowDue;
        m.shadow = shadowDue;
        if (shadowDue) m.passes++;
        const pre = info.render.calls,
          triangles = info.render.triangles;
        this.history.begin(w, h);
        this.target(this.main, w, h);
        renderer.render(scene, camera);
        this.stats.calls = info.render.calls - pre;
        this.stats.triangles = info.render.triangles - triangles;
        this.resolve(w, h);
        // Retire unused effects once per level change, including on a
        // sustained resolution drop. No sleeping full-size HDR buffers.
        if (!budget.rays) this.retire(this.light);
        if (budget.pressure) this.retire(this.skyScatter.target);
        if (budget.economy) {
          this.retire(this.bright);
          this.retire(this.wide);
        }
        if (budget.preset !== 'full') for (const rt of this.history.buffers) this.retire(rt);
        m.targets = 0;
        for (const { live, rt, bpp } of this.storage.values())
          if (live) m.targets += rt.width * rt.height * bpp;
      }
      m.mirrorBytes = world.river?.mirrorBytes || 0;
      m.calls = info.render.calls;
      m.triangles = info.render.triangles;
    } finally {
      this.history?.restore();
      scene.matrixWorldAutoUpdate = matrices;
      renderer.setRenderTarget(null);
      shadows.autoUpdate = auto;
      info.autoReset = previous;
    }
  }
}
let cinema;
function drawScene() {
  if (game && !inside) game.caravans.paint.prepareView?.(camera);
  travelDetail();
  updateDirectLight();
  studioLight.value = ui.conversation ? 1 : 0;
  fireClock.value = game?.s.time ?? clock;
  if (game && (game.cinders || game.p.burning)) burnView(game);
  if (inside) scene.environmentIntensity = 0.116;
  (cinema ??= new RenderGraph()).render();
}
