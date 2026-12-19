'use strict';
// One clock for the display, independent of the substeps in Game.tick.
// Modes only describe the rendering device, never the campaign.
const videoModes = ['auto', 'full', 'lite', 'eco'];
const modeTitles = { auto: 'Авто', full: 'Кино', lite: 'Скорость', eco: 'Эко' };
class VideoBudget {
  constructor() {
    this.preset = 'auto';
    this.automatic = true;
    this.cap = 60;
    this.trace = true;
    this.autoFallback = false;
    this.step = 0;
    this.ratios = [1, 0.884, 0.768, 0.667, 0.578, 0.501];
    this.change = 0;
    this.counter = false;
    this.resetSamples();
    this.clear();
  }
  read() {
    let q;
    try {
      q = JSON.parse(localStorage.getItem('korovany-optics'));
    } catch {}
    this.counter = q?.counter === true;
    this.trace = q?.trace !== false;
    this.cap = [30, 60, 0].includes(q?.cap) ? q.cap : 60;
    this.setPreset(
      videoModes.includes(q?.mode) ? q.mode : q?.lite ? 'lite' : q?.auto === false ? 'full' : 'auto',
      false
    );
  }
  save() {
    try {
      localStorage.setItem(
        'korovany-optics',
        JSON.stringify({
          mode: this.preset,
          cap: this.cap,
          trace: this.trace,
          counter: this.counter,
          lite: lowDetail,
          auto: this.automatic,
        })
      );
    } catch {}
  }
  setPreset(mode, save = true) {
    if (!videoModes.includes(mode)) return;
    this.preset = mode;
    this.autoFallback = false;
    lowDetail =
      mode === 'eco' || mode === 'lite' || (mode === 'auto' && (softwareGraphics || this.smallDevice));
    this.automatic = mode !== 'full';
    this.choose(0);
    this.resetSamples();
    if (save) this.save();
  }
  get lean() {
    return lowDetail && (softwareGraphics || this.preset === 'eco' || this.autoFallback || this.smallDevice);
  }
  get limit() {
    return this.preset === 'eco' ? 30 : this.cap;
  }
  get ratio() {
    return !this.automatic || album ? 1 : this.ratios[this.step];
  }
  get pressure() {
    return lowDetail || !!(this.automatic && this.step >= 2 && !album);
  }
  get economy() {
    return lowDetail || !!(this.automatic && this.step >= 3 && !album);
  }
  get rays() {
    return !lowDetail && !this.pressure && this.trace && !softwareGraphics && this.floatColor;
  }
  clear() {
    this.elapsed = this.work = this.missed = this.count = this.stable = this.saturated = 0;
    this.skip = 13;
  }
  choose(index) {
    const next = clamp(index, 0, this.ratios.length - 1);
    if (next !== this.step) this.change++;
    this.step = next;
    this.clear();
  }
  measure(ms, work) {
    if (!Number.isFinite(ms + work) || ms < 1.5) return;
    if (this.counter) this.sample(ms);
    if (this.skip-- > 0) return;
    const target = this.limit === 30 ? 1000 / 30 : 1000 / 60;
    this.elapsed += min(90, ms);
    this.work += work;
    this.count++;
    if (ms > target * 1.47) this.missed++;
    if (this.count < 20 && this.elapsed < 620) return;
    const avg = this.elapsed / this.count;
    const cost = this.work / this.count;
    const late = this.missed / this.count;
    this.cpu = cost;
    this.fps = 1000 / avg;
    this.elapsed = this.work = this.missed = this.count = 0;
    if (!this.automatic) return;
    const slow = lowDetail ? avg > max(43, target * 1.35) && late > 0.64 : avg > target * 1.4 || late > 0.34;
    const fast = lowDetail
      ? avg < max(29, target * 1.076) && cost < 20
      : avg < target * 1.077 && late < 0.054 && cost < target * 0.72;
    this.stable = fast ? this.stable + 1 : 0;
    const maxStep = lowDetail ? 2 : this.ratios.length - 1;
    if (slow && this.step < maxStep) {
      this.choose(min(maxStep, this.step + (!lowDetail && avg > target * 2.2 ? 2 : 1)));
      if (lowDetail) resize();
    } else if (this.stable >= 14 && this.step) {
      this.choose(this.step - 1);
      if (lowDetail) resize();
    } else if (!lowDetail && this.step === maxStep) {
      // Apply on the next animation boundary, never halfway through a draw.
      this.saturated = slow ? this.saturated + 1 : 0;
    }
  }
  adapt() {
    if (this.preset !== 'auto' || !this.automatic || album || ui.screen) return;
    if (!lowDetail && this.saturated >= 4) {
      this.autoFallback = lowDetail = true;
      this.choose(0);
      resize();
    } else if (
      this.autoFallback &&
      !this.step &&
      this.stable > 100 &&
      this.cpu < 8 &&
      this.fps > (this.limit === 30 ? 27 : 54)
    ) {
      this.autoFallback = lowDetail = false;
      this.choose(3);
      resize();
    }
  }
  resetSamples() {
    this.samples = [];
    this.windowMS = this.elapsedUI = 0;
  }
  sample(ms) {
    this.elapsedUI += ms;
    this.windowMS += ms;
    this.samples.push(ms);
    if (this.samples.length > 90) this.windowMS -= this.samples.shift();
    if (this.elapsedUI >= 335 || this.samples.length === 1) {
      this.elapsedUI = 0;
      this.label();
    }
  }
  label() {
    if (!this.node) {
      this.node = document.createElement('div');
      this.node.id = 'performanceReadout';
      this.node.innerHTML =
        '<div><b></b><span></span></div><canvas width="360" height="44" aria-hidden="true"></canvas><small></small><small class="renderStatus"></small>';
      $('hud').append(this.node);
    }
    this.node.hidden = !this.counter;
    if (!this.counter) return;
    const n = this.samples.length;
    const fmt = (v) => v.toFixed(1).replace('.', ',');
    const p95 = n ? this.samples.slice().sort((a, b) => a - b)[Math.round((n - 1) * 0.95)] : 0;
    this.node.querySelector('b').textContent = (n ? fmt((n * 1000) / this.windowMS) : '…') + ' FPS';
    this.node.querySelector('span').textContent = 'P95 ' + (n ? fmt(p95) : '…') + ' мс';
    const surface = lowDetail ? renderer.domElement : cinema?.main;
    this.node.querySelector('small').textContent =
      modeTitles[this.preset] +
      ' · ' +
      (surface?.width || 0) +
      '×' +
      (surface?.height || 0) +
      ' · ' +
      (this.rays ? 'RT' : 'без RT');
    const m = cinema?.metrics;
    this.node.querySelector('.renderStatus').textContent = m
      ? (m.temporal ? 'TAA · ' : '') +
        m.passes +
        ' пр. · ' +
        m.calls +
        ' выз. · ' +
        Math.round(m.triangles / 1000) +
        ' тыс. тр.'
      : '';
    const c = this.node.querySelector('canvas').getContext('2d');
    c.clearRect(0, 0, 360, 44);
    c.fillStyle = '#fff1cc62';
    for (const y of [15, 30]) c.fillRect(0, y, 360, 1);
    this.samples.forEach((ms, i) => {
      c.fillStyle = ms > 40 ? '#ff8b6c' : ms > 24.6 ? '#eec373' : '#98d9bc';
      const h = min(44, ms * 0.87);
      c.fillRect(4 * (i + 90 - n), 44 - h, 3, h);
    });
  }
}
const budget = new VideoBudget();
let lastTime = performance.now();
const displayClock = {
  due: 0,
  lost: false,
  frames: 0,
  revision: 0,
  shown: -1,
  invalidate() {
    this.revision++;
    this.due = 0;
  },
  present(now) {
    if (document.hidden || this.lost) {
      lastTime = now;
      this.due = 0;
      return;
    }
    const delay = now - lastTime;
    if (!game || (ui.screen && !album && !ui.conversation)) {
      controller.poll(0.016);
      ui.booth?.update();
      if (ui.listeningBack) refreshMemoryButtons(ui);
      // A paused scene is retained by the compositor. No periodic shadows,
      // off-screen reflections, grass or post-processing while reading.
      if (game && this.shown !== this.revision) {
        drawScene();
        this.shown = this.revision;
      }
      if (now - this.musicAt >= 175 || !this.musicAt) {
        ui.audio.music();
        this.musicAt = now;
      }
      lastTime = now;
      this.due = 0;
      return;
    }
    const hz = ui.conversation && lowDetail ? 30 : budget.limit;
    if (hz && this.due > now + 1.3 && delay > 0 && delay < 1000 / hz - 1.3) return;
    const interval = hz ? 1000 / hz : 0;
    if (hz)
      this.due = this.due && abs(this.due - now) < interval * 0.55 ? this.due + interval : now + interval;
    else this.due = 0;
    const begin = performance.now();
    const dt = clamp(delay * 0.001, 0, 0.1);
    lastTime = now;
    budget.adapt();
    clock += dt;
    controller.poll(dt);
    if (album) album.update(dt);
    else if (ui.conversation) ui.conversation.update(dt);
    else if (game) game.tick(dt, clamp(delay * 0.001, 0, 0.423));
    ui.audio.music();
    if (game) {
      drawScene();
      this.frames++;
      this.shown = this.revision;
      if (!ui.screen && !album) budget.measure(delay, performance.now() - begin);
    }
  },
};
function frame(now) {
  displayClock.present(now);
  requestAnimationFrame(frame);
}
function resize() {
  W = max(1, innerWidth);
  H = max(1, innerHeight);
  const direct = lowDetail;
  paintDetail.value = direct ? 0 : 1;
  renderer.shadowMap.enabled = !direct;
  if (direct && world) {
    // Drop the previous HDR run's shadow attachments too. A paused
    // indoor scene may retain an entire outdoor light and reflection.
    const release = (stage) => {
      const map = stage?.sun?.shadow;
      if (!map?.map) return;
      map.dispose();
      map.map = map.mapPass = null;
      map.needsUpdate = true;
    };
    release(world);
    if (inside) {
      release(world.outside);
      world.outside.river.flat();
    }
    ui?.audio.trimDecoded();
  }
  const pixels = budget.lean ? (softwareGraphics ? 366000 : 536000) : direct ? 975000 : 3100000;
  const scale = direct ? budget.ratio : 1;
  // Menu art is CSS. Avoid allocating a large drawing buffer until launch.
  const density = world
    ? min(devicePixelRatio, direct ? 1 : 1.75, sqrt(pixels / (W * H)) * scale, budget.maxSize / max(W, H))
    : min(1, 256 / max(W, H));
  renderer.setPixelRatio(density);
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  if (menuView) menuView.resize();
  displayClock.invalidate();
  if (materialBudget.tier >= 0) materialBudget.request();
}
function initRenderer() {
  renderer = new T.WebGLRenderer({
    canvas: $('scene'),
    alpha: true,
    antialias: false,
    stencil: false,
    powerPreference: 'default',
  });
  const gl = renderer.getContext(),
    ext = gl.getExtension('WEBGL_debug_renderer_info');
  const adapter = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
  softwareGraphics = /swiftshader|llvmpipe|software rasterizer/i.test(adapter);
  budget.maxSize = min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), gl.getParameter(gl.MAX_TEXTURE_SIZE));
  budget.floatColor = renderer.extensions.has('EXT_color_buffer_float');
  budget.smallDevice =
    !budget.floatColor ||
    budget.maxSize <= 4096 ||
    navigator.deviceMemory <= 2 ||
    /Mali-[TG][457]|Mali-G31|Adreno.*[345]\d\d|Intel.*HD Graphics [3456]\d\d/i.test(adapter);
  renderer.shadowMap.type = T.PCFShadowMap;
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(44, W / H, 0.062, 883);
  resize();
  addEventListener('resize', resize);
  $('scene').addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    displayClock.lost = true;
    if (game && !ui.screen) ui.open('pause');
    // Release references against the *old* device. Waiting until the
    // restored event would delete VAOs and FBOs in another context.
    cinema?.dispose();
    cinema = null;
    const stage = inside ? world.outside : world;
    stage?.river?.flat();
    retireDevice(scene, stage);
  });
  $('scene').addEventListener('webglcontextrestored', () => {
    displayClock.lost = false;
    shadersPrepared = softwareReady = false;
    resize();
  });
  document.addEventListener('visibilitychange', () => {
    lastTime = performance.now();
    displayClock.invalidate();
  });
}

// Disposing Three geometry/material GPU records preserves the CPU arrays
// and HTML images needed for the next frame after restoration.
function retireDevice(stage, exterior) {
  const assets = new Set();
  const keep = (v) => {
    if (v && typeof v.dispose === 'function') assets.add(v);
  };
  const surface = (m) => {
    if (!m || assets.has(m)) return;
    keep(m);
    for (const v of Object.values(m)) if (v?.isTexture) keep(v);
    if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u.value?.isTexture) keep(u.value);
  };
  const visit = (o) => {
    if (o.isInstancedMesh) keep(o);
    keep(o.geometry);
    if (o.skeleton) keep(o.skeleton.boneTexture);
    if (Array.isArray(o.material)) o.material.forEach(surface);
    else surface(o.material);
    if (o.shadow) {
      keep(o.shadow.map);
      keep(o.shadow.mapPass);
      o.shadow.map = o.shadow.mapPass = null;
      o.shadow.needsUpdate = true;
    }
  };
  stage.traverse(visit);
  if (exterior?.root && !exterior.root.parent) exterior.root.traverse(visit);
  for (const { template } of orchard) if (template) keep(template.pic);
  for (const g of geometries.values()) keep(g);
  for (const a of relics.values()) {
    a.meshes.forEach(keep);
    surface(a.mat);
    surface(a.distant);
    surface(a.reduced);
  }
  for (const m of mats.values()) surface(m);
  for (const m of exterior?.qualityMaterials?.values() ?? []) surface(m);
  for (const v of [
    stage.environment,
    exterior?.ao,
    exterior?.lightChart,
    exterior?.cachedShade,
    hearths.value,
    pigments.value,
    reliefMap.value,
  ])
    keep(v);
  surface(exterior?.normalLand);
  surface(exterior?.liteLand);
  surface(exterior?.meadows.full);
  surface(exterior?.meadows.simple);
  for (const resource of assets) resource.dispose();
}
