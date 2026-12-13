// Tech-future 3D props for Rizzi:
//   - floating holographic terminal panels ("В работе", inspired by focus_working.png)
//   - soft floating anime heart accent ("Сердечко", inspired by heart_warm.png)
//   - optional sleek engineer goggles resting on her forehead
import * as THREE from 'three';

const PANEL_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PANEL_FRAG = `
  varying vec2 vUv;
  uniform float time;
  uniform float open;
  uniform float variant;
  uniform vec2 pulsePos;
  uniform float pulse;

  float sdRoundBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  float hash(float n) { return fract(sin(n * 91.3458) * 47453.5453); }

  void main() {
    if (open <= 0.001) discard;
    // holographic unfold from horizontal scanline
    vec2 uv = vUv;
    vec2 p = uv - 0.5;
    p.y /= mix(0.08, 1.0, smoothstep(0.0, 0.75, open));
    float d = sdRoundBox(p, vec2(0.47, 0.45), 0.045);
    if (d > 0.015) discard;

    vec3 cyan = vec3(0.26, 0.80, 0.88);
    vec3 bright = vec3(0.66, 0.97, 1.0);
    vec3 dark = vec3(0.06, 0.22, 0.28);

    float inside = 1.0 - smoothstep(-0.004, 0.004, d);
    float border = smoothstep(0.016, 0.002, abs(d + 0.006));

    // top title bar + three little window dots
    float header = inside * smoothstep(0.32, 0.33, p.y);
    float dots = 0.0;
    for (int i = 0; i < 3; i++) {
      vec2 dp = p - vec2(0.34 + float(i) * 0.038, 0.385);
      dots += smoothstep(0.012, 0.007, length(dp));
    }

    // subtle scanlines
    float scan = 0.92 + 0.08 * sin(uv.y * 110.0 - time * 3.5);
    float content = 0.0;

    if (variant < 0.5) {
      // Main terminal: code lines on the left + circular telemetry gauge on the right
      if (p.x < 0.08 && p.y < 0.27 && p.y > -0.38) {
        float row = floor((0.27 - p.y) * 16.0);
        float fy = fract((0.27 - p.y) * 16.0);
        float bar = smoothstep(0.72, 0.55, fy) * smoothstep(0.12, 0.25, fy);
        float len = 0.14 + 0.28 * hash(row + floor(time * 1.4) * 0.13);
        float indent = (mod(row, 3.0) == 1.0) ? 0.05 : 0.0;
        float x0 = -0.41 + indent;
        float typing = (row == 5.0) ? (0.4 + 0.6 * fract(time * 0.9)) : 1.0;
        content += bar * step(x0, p.x) * step(p.x, x0 + len * typing) * 0.78;
      }
      vec2 gp = (p - vec2(0.25, 0.02)) * vec2(1.45, 1.0);
      float gr = length(gp);
      float ga = atan(gp.y, gp.x);
      float ring1 = smoothstep(0.016, 0.006, abs(gr - 0.14));
      float arc = step(0.0, sin(ga * 2.0 + time * 2.2));
      float ring2 = smoothstep(0.012, 0.004, abs(gr - 0.095)) * step(-1.2, sin(ga - time * 1.6));
      content += ring1 * (0.35 + 0.65 * arc) + ring2 * 0.85;
      // data block below gauge
      float box = step(0.11, p.x) * step(p.x, 0.39) * step(-0.34, p.y) * step(p.y, -0.19);
      content += box * (0.25 + 0.35 * step(0.5, fract((p.y + 0.34) * 28.0)));
    } else if (variant < 1.5) {
      // Left telemetry panel: live waveform + status bars
      vec2 gp = (p - vec2(-0.22, 0.04)) * vec2(1.3, 1.0);
      float gr = length(gp);
      content += smoothstep(0.015, 0.005, abs(gr - 0.13)) * 0.75;
      content += smoothstep(0.035, 0.015, gr) * 0.55;
      if (p.x > -0.02 && p.x < 0.40 && abs(p.y - 0.04) < 0.22) {
        float wave = 0.04 + 0.09 * sin((p.x + 0.02) * 24.0 - time * 4.2) * cos((p.x) * 11.0 + time * 1.7);
        content += smoothstep(0.020, 0.006, abs(p.y - wave)) * 0.9;
      }
      for (int k = 0; k < 4; k++) {
        float bx = -0.38 + float(k) * 0.20;
        float w = 0.07 + 0.08 * (0.5 + 0.5 * sin(time * 2.1 + float(k) * 1.7));
        content += step(bx, p.x) * step(p.x, bx + w) * step(-0.35, p.y) * step(p.y, -0.28) * 0.7;
      }
    } else {
      // Mini status card: progress bars
      for (int k = 0; k < 3; k++) {
        float yy = 0.14 - float(k) * 0.18;
        float w = 0.25 + 0.48 * (0.5 + 0.5 * sin(time * 1.8 + float(k) * 2.1));
        content += step(-0.38, p.x) * step(p.x, -0.38 + w) * smoothstep(0.035, 0.018, abs(p.y - yy)) * 0.8;
      }
    }

    // finger tap ripple
    float rip = 0.0;
    if (pulse > 0.01) {
      float rd = length((uv - pulsePos) * vec2(1.5, 1.0));
      float rRadius = (1.0 - pulse) * 0.26;
      rip = smoothstep(0.025, 0.004, abs(rd - rRadius)) * pulse;
    }

    vec3 col = mix(dark, cyan, 0.35 + 0.35 * header);
    col = mix(col, bright, clamp(border * 0.9 + dots + content * 0.85 + rip, 0.0, 1.0));
    float alpha = (inside * 0.30 + header * 0.22 + border * 0.72 + content * 0.46 + dots * 0.6 + rip * 0.65) * scan * smoothstep(0.0, 0.35, open);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
  }
`;

const HEART_FRAG = `
  varying vec2 vUv;
  uniform float alpha;
  void main() {
    if (alpha <= 0.005) discard;
    vec2 p = (vUv - 0.5) * 2.3;
    p.y -= 0.12;
    p.x = abs(p.x);
    // smooth heart SDF
    float d;
    if (p.y + p.x > 1.0) {
      vec2 q = p - vec2(0.25, 0.75);
      d = sqrt(dot(q, q)) - 0.35355;
    } else {
      vec2 q1 = p - vec2(0.0, 1.0);
      vec2 q2 = p - 0.5 * max(p.x + p.y, 0.0);
      d = sqrt(min(dot(q1, q1), dot(q2, q2))) * sign(p.x - p.y);
    }
    float fill = 1.0 - smoothstep(-0.04, 0.05, d);
    float glow = exp(-max(d, 0.0) * 6.5) * 0.45;
    float rim = smoothstep(0.06, 0.0, abs(d + 0.03)) * 0.35;
    vec3 col = mix(vec3(0.95, 0.30, 0.26), vec3(1.0, 0.72, 0.68), rim + glow * 0.5);
    float a = clamp((fill * 0.92 + glow) * alpha, 0.0, 1.0);
    if (a < 0.01) discard;
    gl_FragColor = vec4(col, a);
  }
`;

export class HoloProps {
  constructor() {
    this.group = new THREE.Group();
    this.open = 0;
    this.wantOpen = false;
    this.time = 0;

    // 3 floating holographic panels in character local space (+Z forward, +X her left):
    // 0: main floating code terminal, 1: angled side telemetry screen, 2: tilted holo-touch keyboard deck under her fingers
    const specs = [
      { w: 0.31, h: 0.19, pos: [-0.02, 1.26, 0.36], rot: [0.08, 0.04, 0], variant: 0 },
      { w: 0.22, h: 0.15, pos: [0.23, 1.26, 0.30], rot: [0.08, -0.46, 0], variant: 1 },
      { w: 0.28, h: 0.12, pos: [0.01, 1.11, 0.31], rot: [-0.88, 0.0, 0], variant: 2 },
    ];
    this.panels = specs.map((s) => {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          time: { value: 0 },
          open: { value: 0 },
          variant: { value: s.variant },
          pulsePos: { value: new THREE.Vector2(0.5, 0.5) },
          pulse: { value: 0 },
        },
        vertexShader: PANEL_VERT,
        fragmentShader: PANEL_FRAG,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), mat);
      mesh.position.set(...s.pos);
      mesh.rotation.set(...s.rot);
      mesh.baseY = s.pos[1];
      mesh.renderOrder = 6;
      mesh.visible = false;
      this.group.add(mesh);
      return mesh;
    });

    this.light = new THREE.PointLight(0x5fd9ea, 0, 1.1);
    this.light.position.set(0, 1.22, 0.34);
    this.group.add(this.light);

    // Floating heart accent for "Сердечко"
    this.heartMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { alpha: { value: 0 } },
      vertexShader: PANEL_VERT,
      fragmentShader: HEART_FRAG,
    });
    this.heart = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.14), this.heartMat);
    this.heart.position.set(-0.04, 1.30, 0.28);
    this.heart.renderOrder = 7;
    this.heart.visible = false;
    this.heartT = -1;
    this.group.add(this.heart);

    this.goggles = null;
  }

  /** Attach sleek curved tech goggles to the VRM head bone (hidden by default). */
  attachGoggles(headBone, v0 = true) {
    if (!headBone || this.goggles) return;
    const s = v0 ? -1 : 1; // VRM0 raw head faces -Z
    const g = new THREE.Group();
    g.visible = false;

    const frameMat = new THREE.MeshStandardMaterial({ color: 0xe7ecef, roughness: 0.35, metalness: 0.2 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a2d32, roughness: 0.6, metalness: 0.1 });
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0x6cd8e8,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.62,
    });

    // Curved front visor arc resting cleanly on upper forehead hair above the brows & crab hairpin
    const arcR = 0.112, span = 1.04;
    const visorGeo = new THREE.CylinderGeometry(arcR, arcR, 0.032, 24, 1, true, -span / 2, span);
    const lens = new THREE.Mesh(visorGeo, lensMat);
    const topRim = new THREE.Mesh(new THREE.TorusGeometry(arcR, 0.0040, 8, 24, span), frameMat);
    topRim.rotation.x = Math.PI / 2;
    topRim.rotation.z = -Math.PI / 2 - span / 2;
    topRim.position.y = 0.016;
    const botRim = topRim.clone();
    botRim.position.y = -0.016;

    // Side clasps + strap around hair crown
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.0050, 8, 28, Math.PI * 1.30), darkMat);
    strap.rotation.x = Math.PI / 2;
    strap.rotation.z = Math.PI / 2 - (Math.PI * 1.30) / 2;
    strap.position.z = -0.016;

    const visor = new THREE.Group();
    visor.add(lens, topRim, botRim);
    for (const sx of [-1, 1]) {
      const sideBar = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.036, 0.014), frameMat);
      sideBar.position.set(Math.sin((sx * span) / 2) * arcR, 0, Math.cos((sx * span) / 2) * arcR);
      sideBar.rotation.y = (sx * span) / 2;
      visor.add(sideBar);
    }
    g.add(visor, strap);
    // YXZ order so rotation.y = PI (for VRM0 -Z forward head) does not invert the upward forehead tilt
    g.rotation.order = 'YXZ';
    g.rotation.y = s < 0 ? Math.PI : 0;
    g.rotation.x = -0.34;
    g.position.set(0, 0.105, 0.020 * s);
    headBone.add(g);
    this.goggles = g;
  }

  triggerTap(panelIndex = 0, u = 0.45, v = 0.5) {
    const p = this.panels[panelIndex];
    if (!p) return;
    p.material.uniforms.pulsePos.value.set(u, v);
    p.material.uniforms.pulse.value = 1;
  }

  spawnHeart() {
    this.heartT = 0;
  }

  update(dt, working = false) {
    this.time += dt;
    const goal = working || this.wantOpen ? 1 : 0;
    this.open += (goal - this.open) * (1 - Math.exp(-dt * (goal > this.open ? 9 : 11)));
    const vis = this.open > 0.004;
    this.light.intensity = this.open * 0.42;
    this.panels.forEach((p, i) => {
      p.visible = vis;
      if (!vis) return;
      const u = p.material.uniforms;
      u.time.value = this.time + i * 1.7;
      u.open.value = THREE.MathUtils.clamp((this.open - i * 0.08) / 0.84, 0, 1);
      u.pulse.value = Math.max(0, u.pulse.value - dt * 2.2);
      p.position.y = p.baseY + Math.sin(this.time * 1.8 + i * 1.3) * 0.006;
    });

    if (this.heartT >= 0) {
      this.heartT += dt;
      const dur = 1.9;
      if (this.heartT >= dur) {
        this.heartT = -1;
        this.heart.visible = false;
      } else {
        this.heart.visible = true;
        const u = this.heartT / dur;
        const a = Math.min(1, u / 0.18) * (1 - THREE.MathUtils.smoothstep(u, 0.55, 1.0));
        this.heartMat.uniforms.alpha.value = a;
        this.heart.position.set(-0.02, 1.29 + u * 0.11, 0.30);
        const sc = 0.65 + 0.35 * Math.sin(Math.min(1, u / 0.28) * Math.PI * 0.5);
        this.heart.scale.setScalar(sc);
      }
    }
  }
}
