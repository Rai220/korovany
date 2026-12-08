// Custom Zero-Dependency WebGL 1.0 3D Engine with Billboard-to-3D Tree LOD
window.Renderer3D = (() => {
  const { mat4Create, mat4Perspective, mat4LookAt, mat4Multiply, mat4TRS } = window.Math3D;

  const VS_MESH = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute vec3 aCol;

    uniform mat4 uProj;
    uniform mat4 uView;
    uniform mat4 uModel;
    uniform vec3 uTint;

    varying vec3 vNorm;
    varying vec3 vCol;
    varying float vDist;

    void main() {
      vec4 worldPos = uModel * vec4(aPos, 1.0);
      vec4 viewPos = uView * worldPos;
      gl_Position = uProj * viewPos;
      vNorm = normalize(mat3(uModel) * aNorm);
      vCol = aCol * uTint;
      vDist = length(viewPos.xyz);
    }
  `;

  const FS_MESH = `
    precision mediump float;
    varying vec3 vNorm;
    varying vec3 vCol;
    varying float vDist;

    uniform vec3 uSunDir;
    uniform vec3 uFogColor;
    uniform float uFogStart;
    uniform float uFogEnd;

    void main() {
      vec3 n = normalize(vNorm);
      float diff = max(dot(n, normalize(uSunDir)), 0.0);
      vec3 hemi = mix(vec3(0.32, 0.30, 0.28), vec3(0.58, 0.64, 0.72), n.y * 0.5 + 0.5);
      vec3 lit = vCol * (hemi + vec3(0.82, 0.78, 0.68) * diff);
      float fog = clamp((vDist - uFogStart) / (uFogEnd - uFogStart), 0.0, 1.0);
      vec3 finalCol = mix(lit, uFogColor, fog);
      gl_FragColor = vec4(finalCol, 1.0);
    }
  `;

  // Cylindrical camera-facing 2D sprite shader for distant trees ("вдали деревья картинкой")
  const VS_BILLBOARD = `
    attribute vec2 aCorner;
    attribute vec2 aUV;

    uniform mat4 uProj;
    uniform mat4 uView;
    uniform vec3 uCenter;
    uniform vec2 uSize;
    uniform vec3 uCamRight;

    varying vec2 vUV;
    varying float vDist;

    void main() {
      vec3 worldPos = uCenter
        + uCamRight * (aCorner.x * uSize.x)
        + vec3(0.0, 1.0, 0.0) * (aCorner.y * uSize.y);
      vec4 viewPos = uView * vec4(worldPos, 1.0);
      gl_Position = uProj * viewPos;
      vUV = aUV;
      vDist = length(viewPos.xyz);
    }
  `;

  const FS_BILLBOARD = `
    precision mediump float;
    varying vec2 vUV;
    varying float vDist;

    uniform sampler2D uTex;
    uniform vec3 uTint;
    uniform vec3 uFogColor;
    uniform float uFogStart;
    uniform float uFogEnd;

    void main() {
      vec4 tex = texture2D(uTex, vUV);
      if (tex.a < 0.35) discard;
      vec3 col = tex.rgb * uTint;
      float fog = clamp((vDist - uFogStart) / (uFogEnd - uFogStart), 0.0, 1.0);
      gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('Shader error:', gl.getShaderInfoLog(sh));
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error('Program link error:', gl.getProgramInfoLog(p));
    }
    return p;
  }

  // Geometry builder helper (interleaved pos[3], norm[3], col[3])
  class MeshBuilder {
    constructor() {
      this.data = [];
    }

    tri(p1, p2, p3, col) {
      const ux = p2[0] - p1[0], uy = p2[1] - p1[1], uz = p2[2] - p1[2];
      const vx = p3[0] - p1[0], vy = p3[1] - p1[1], vz = p3[2] - p1[2];
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      this.data.push(
        p1[0], p1[1], p1[2], nx, ny, nz, col[0], col[1], col[2],
        p2[0], p2[1], p2[2], nx, ny, nz, col[0], col[1], col[2],
        p3[0], p3[1], p3[2], nx, ny, nz, col[0], col[1], col[2]
      );
    }

    quad(p1, p2, p3, p4, col) {
      this.tri(p1, p2, p3, col);
      this.tri(p1, p3, p4, col);
    }

    box(cx, cy, cz, sx, sy, sz, col) {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const x0 = cx - hx, x1 = cx + hx;
      const y0 = cy - hy, y1 = cy + hy;
      const z0 = cz - hz, z1 = cz + hz;
      // Front (+z)
      this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col);
      // Back (-z)
      this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col);
      // Left (-x)
      this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col);
      // Right (+x)
      this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col);
      // Top (+y)
      this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], col);
      // Bottom (-y)
      this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col);
    }

    cone(cx, yBase, cz, radius, height, segs, col) {
      const apex = [cx, yBase + height, cz];
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const p0 = [cx + Math.cos(a0) * radius, yBase, cz + Math.sin(a0) * radius];
        const p1 = [cx + Math.cos(a1) * radius, yBase, cz + Math.sin(a1) * radius];
        this.tri(p1, p0, apex, col);
        this.tri(p0, p1, [cx, yBase, cz], col);
      }
    }

    cylinder(cx, yBase, cz, rBottom, rTop, height, segs, col) {
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        const b0 = [cx + c0 * rBottom, yBase, cz + s0 * rBottom];
        const b1 = [cx + c1 * rBottom, yBase, cz + s1 * rBottom];
        const t0 = [cx + c0 * rTop, yBase + height, cz + s0 * rTop];
        const t1 = [cx + c1 * rTop, yBase + height, cz + s1 * rTop];
        this.quad(b1, b0, t0, t1, col);
      }
    }

    upload(gl) {
      const buf = gl.createBuffer();
      const arr = new Float32Array(this.data);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
      return { buf, count: arr.length / 9 };
    }
  }

  // Generate a crisp procedural 2D tree image texture for distant billboards
  function createTreeSpriteTexture(gl) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 192;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 128, 192);

    // Trunk
    g.fillStyle = '#5a3a22';
    g.fillRect(54, 124, 20, 68);
    g.fillStyle = '#3f2614';
    g.fillRect(64, 124, 10, 68);

    // Layered pine/forest tree silhouette (classic 2D sprite look!)
    const layers = [
      { y: 132, w: 56, h: 52, col: '#1f5424', hi: '#2d6e33' },
      { y: 98,  w: 48, h: 48, col: '#26632b', hi: '#357e3a' },
      { y: 66,  w: 38, h: 44, col: '#2d7232', hi: '#418f46' },
      { y: 38,  w: 24, h: 34, col: '#35823a', hi: '#4fa354' }
    ];
    for (const L of layers) {
      g.beginPath();
      g.moveTo(64, L.y - L.h);
      g.lineTo(64 - L.w, L.y);
      g.lineTo(64 + L.w, L.y);
      g.closePath();
      g.fillStyle = L.col;
      g.fill();

      // Lit left side
      g.beginPath();
      g.moveTo(64, L.y - L.h);
      g.lineTo(64 - L.w, L.y);
      g.lineTo(64, L.y);
      g.closePath();
      g.fillStyle = L.hi;
      g.fill();
    }

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  function create(canvas) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false });
    if (!gl) {
      alert('Ваш браузер не поддерживает WebGL.');
      return null;
    }

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    const meshProg = createProgram(gl, VS_MESH, FS_MESH);
    const meshLoc = {
      aPos: gl.getAttribLocation(meshProg, 'aPos'),
      aNorm: gl.getAttribLocation(meshProg, 'aNorm'),
      aCol: gl.getAttribLocation(meshProg, 'aCol'),
      uProj: gl.getUniformLocation(meshProg, 'uProj'),
      uView: gl.getUniformLocation(meshProg, 'uView'),
      uModel: gl.getUniformLocation(meshProg, 'uModel'),
      uTint: gl.getUniformLocation(meshProg, 'uTint'),
      uSunDir: gl.getUniformLocation(meshProg, 'uSunDir'),
      uFogColor: gl.getUniformLocation(meshProg, 'uFogColor'),
      uFogStart: gl.getUniformLocation(meshProg, 'uFogStart'),
      uFogEnd: gl.getUniformLocation(meshProg, 'uFogEnd')
    };

    const bbProg = createProgram(gl, VS_BILLBOARD, FS_BILLBOARD);
    const bbLoc = {
      aCorner: gl.getAttribLocation(bbProg, 'aCorner'),
      aUV: gl.getAttribLocation(bbProg, 'aUV'),
      uProj: gl.getUniformLocation(bbProg, 'uProj'),
      uView: gl.getUniformLocation(bbProg, 'uView'),
      uCenter: gl.getUniformLocation(bbProg, 'uCenter'),
      uSize: gl.getUniformLocation(bbProg, 'uSize'),
      uCamRight: gl.getUniformLocation(bbProg, 'uCamRight'),
      uTex: gl.getUniformLocation(bbProg, 'uTex'),
      uTint: gl.getUniformLocation(bbProg, 'uTint'),
      uFogColor: gl.getUniformLocation(bbProg, 'uFogColor'),
      uFogStart: gl.getUniformLocation(bbProg, 'uFogStart'),
      uFogEnd: gl.getUniformLocation(bbProg, 'uFogEnd')
    };

    // Billboard quad buffer (corner x in [-0.5, 0.5], y in [0, 1])
    const bbVerts = new Float32Array([
      -0.5, 0.0, 0.0, 1.0,
       0.5, 0.0, 1.0, 1.0,
       0.5, 1.0, 1.0, 0.0,
      -0.5, 0.0, 0.0, 1.0,
       0.5, 1.0, 1.0, 0.0,
      -0.5, 1.0, 0.0, 0.0
    ]);
    const bbBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bbBuf);
    gl.bufferData(gl.ARRAY_BUFFER, bbVerts, gl.STATIC_DRAW);

    const treeSpriteTex = createTreeSpriteTexture(gl);

    // Prebuilt standard 3D meshes
    const meshes = {};

    // Unit box centered at (0, 0.5, 0)
    {
      const mb = new MeshBuilder();
      mb.box(0, 0.5, 0, 1, 1, 1, [1, 1, 1]);
      meshes.box = mb.upload(gl);
    }

    // Centered unit box at (0,0,0)
    {
      const mb = new MeshBuilder();
      mb.box(0, 0, 0, 1, 1, 1, [1, 1, 1]);
      meshes.cbox = mb.upload(gl);
    }

    // Detailed 3D Tree (trunk + 3 tiers of 3D pine/forest foliage)
    {
      const mb = new MeshBuilder();
      mb.cylinder(0, 0, 0, 0.42, 0.24, 3.2, 7, [0.42, 0.27, 0.14]);
      mb.cone(0, 2.4, 0, 2.5, 3.2, 7, [0.16, 0.42, 0.18]);
      mb.cone(0, 4.3, 0, 2.0, 2.9, 7, [0.20, 0.50, 0.22]);
      mb.cone(0, 6.0, 0, 1.35, 2.4, 7, [0.25, 0.58, 0.27]);
      meshes.tree3D = mb.upload(gl);
    }

    // Wooden Elf House ("домики деревяные")
    {
      const mb = new MeshBuilder();
      // Wooden stilts / porch
      mb.box(-2.2, 0.6, -2.2, 0.4, 1.2, 0.4, [0.42, 0.26, 0.13]);
      mb.box( 2.2, 0.6, -2.2, 0.4, 1.2, 0.4, [0.42, 0.26, 0.13]);
      mb.box(-2.2, 0.6,  2.2, 0.4, 1.2, 0.4, [0.42, 0.26, 0.13]);
      mb.box( 2.2, 0.6,  2.2, 0.4, 1.2, 0.4, [0.42, 0.26, 0.13]);
      mb.box(0, 1.25, 0, 5.4, 0.25, 5.4, [0.52, 0.34, 0.18]);
      // Cabin walls
      mb.box(0, 2.9, 0, 4.6, 3.1, 4.6, [0.60, 0.40, 0.22]);
      // Door
      mb.box(0, 2.35, 2.33, 1.15, 2.0, 0.12, [0.32, 0.18, 0.09]);
      // Warm windows
      mb.box(-1.4, 3.1, 2.33, 0.75, 0.75, 0.1, [0.95, 0.82, 0.40]);
      mb.box( 1.4, 3.1, 2.33, 0.75, 0.75, 0.1, [0.95, 0.82, 0.40]);
      // Pitched mossy wooden roof
      mb.cone(0, 4.4, 0, 3.9, 2.6, 4, [0.24, 0.42, 0.22]);
      meshes.elfHut = mb.upload(gl);
    }

    // Neutral Human Village House / Shop
    {
      const mb = new MeshBuilder();
      mb.box(0, 2.0, 0, 5.6, 4.0, 5.2, [0.80, 0.75, 0.65]);
      // Timber beams
      mb.box(-2.8, 2.0, 2.6, 0.28, 4.0, 0.28, [0.36, 0.24, 0.14]);
      mb.box( 2.8, 2.0, 2.6, 0.28, 4.0, 0.28, [0.36, 0.24, 0.14]);
      mb.box(0, 1.2, 2.64, 1.2, 2.4, 0.12, [0.40, 0.24, 0.12]);
      mb.box(-1.6, 2.4, 2.64, 0.9, 0.9, 0.1, [0.96, 0.84, 0.45]);
      mb.box( 1.6, 2.4, 2.64, 0.9, 0.9, 0.1, [0.96, 0.84, 0.45]);
      mb.cone(0, 4.0, 0, 4.4, 2.5, 4, [0.64, 0.28, 0.20]);
      meshes.humanHouse = mb.upload(gl);
    }

    // Caravan Covered Wagon ("Корован")
    {
      const mb = new MeshBuilder();
      // Wagon bed
      mb.box(0, 1.05, 0, 2.2, 0.65, 4.2, [0.52, 0.33, 0.16]);
      // Canvas cover
      mb.box(0, 2.15, 0, 2.1, 1.55, 3.8, [0.90, 0.85, 0.72]);
      // Gold chest peeking out the back
      mb.box(0, 1.6, -1.8, 1.0, 0.7, 0.7, [0.88, 0.72, 0.20]);
      // 4 wheels
      mb.box(-1.2, 0.55,  1.3, 0.22, 1.1, 1.1, [0.30, 0.19, 0.10]);
      mb.box( 1.2, 0.55,  1.3, 0.22, 1.1, 1.1, [0.30, 0.19, 0.10]);
      mb.box(-1.2, 0.55, -1.3, 0.22, 1.1, 1.1, [0.30, 0.19, 0.10]);
      mb.box( 1.2, 0.55, -1.3, 0.22, 1.1, 1.1, [0.30, 0.19, 0.10]);
      // Pack beast / horse in front
      mb.box(0, 1.25, 3.4, 0.95, 0.95, 1.9, [0.55, 0.36, 0.20]);
      mb.box(0, 1.95, 4.25, 0.55, 0.75, 0.75, [0.48, 0.30, 0.16]);
      mb.box(-0.32, 0.5, 2.75, 0.24, 1.0, 0.24, [0.40, 0.25, 0.12]);
      mb.box( 0.32, 0.5, 2.75, 0.24, 1.0, 0.24, [0.40, 0.25, 0.12]);
      mb.box(-0.32, 0.5, 4.05, 0.24, 1.0, 0.24, [0.40, 0.25, 0.12]);
      mb.box( 0.32, 0.5, 4.05, 0.24, 1.0, 0.24, [0.40, 0.25, 0.12]);
      meshes.wagon = mb.upload(gl);
    }

    // Rock / Boulder
    {
      const mb = new MeshBuilder();
      mb.cone(0, 0, 0, 1.4, 1.6, 6, [0.45, 0.45, 0.48]);
      meshes.rock = mb.upload(gl);
    }

    // Blood pool (flat disk for 3D corpses)
    {
      const mb = new MeshBuilder();
      mb.cylinder(0, 0.04, 0, 1.0, 1.0, 0.03, 10, [0.55, 0.05, 0.05]);
      meshes.bloodPool = mb.upload(gl);
    }

    // Projectile arrow / bolt
    {
      const mb = new MeshBuilder();
      mb.box(0, 0, 0, 0.12, 0.12, 0.9, [1, 1, 1]);
      meshes.projectile = mb.upload(gl);
    }

    const projMat = mat4Create();
    const viewMat = mat4Create();
    const modelMat = mat4Create();
    const fogColor = [0.62, 0.72, 0.80];
    const sunDir = [0.55, 0.85, 0.35];

    let activeProgram = null;
    let camRight = [1, 0, 0];

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.floor(window.innerWidth * dpr);
      const h = Math.floor(window.innerHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    function beginFrame(camPos, yaw, pitch, skyCol) {
      resize();
      if (skyCol) {
        fogColor[0] = skyCol[0];
        fogColor[1] = skyCol[1];
        fogColor[2] = skyCol[2];
      }
      gl.clearColor(fogColor[0], fogColor[1], fogColor[2], 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const aspect = canvas.width / Math.max(1, canvas.height);
      mat4Perspective(projMat, Math.PI / 3, aspect, 0.15, 220);

      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const sy = Math.sin(yaw), cy = Math.cos(yaw);
      const lookTarget = [
        camPos[0] + sy * cp,
        camPos[1] + sp,
        camPos[2] - cy * cp
      ];
      mat4LookAt(viewMat, camPos, lookTarget, [0, 1, 0]);
      camRight = [cy, 0, sy];
      activeProgram = null;
    }

    function useMeshProgram() {
      if (activeProgram === 'mesh') return;
      activeProgram = 'mesh';
      gl.enable(gl.CULL_FACE);
      gl.useProgram(meshProg);
      gl.uniformMatrix4fv(meshLoc.uProj, false, projMat);
      gl.uniformMatrix4fv(meshLoc.uView, false, viewMat);
      gl.uniform3fv(meshLoc.uSunDir, sunDir);
      gl.uniform3fv(meshLoc.uFogColor, fogColor);
      gl.uniform1f(meshLoc.uFogStart, 55.0);
      gl.uniform1f(meshLoc.uFogEnd, 175.0);
    }

    function drawMesh(mesh, tx, ty, tz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, tint = [1, 1, 1]) {
      useMeshProgram();
      mat4TRS(modelMat, tx, ty, tz, rx, ry, rz, sx, sy, sz);
      gl.uniformMatrix4fv(meshLoc.uModel, false, modelMat);
      gl.uniform3fv(meshLoc.uTint, tint);

      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
      const stride = 9 * 4;
      gl.enableVertexAttribArray(meshLoc.aPos);
      gl.vertexAttribPointer(meshLoc.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(meshLoc.aNorm);
      gl.vertexAttribPointer(meshLoc.aNorm, 3, gl.FLOAT, false, stride, 3 * 4);
      gl.enableVertexAttribArray(meshLoc.aCol);
      gl.vertexAttribPointer(meshLoc.aCol, 3, gl.FLOAT, false, stride, 6 * 4);

      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }

    function drawTreeBillboard(x, y, z, width, height, tint = [1, 1, 1]) {
      if (activeProgram !== 'billboard') {
        activeProgram = 'billboard';
        gl.disable(gl.CULL_FACE);
        gl.useProgram(bbProg);
        gl.uniformMatrix4fv(bbLoc.uProj, false, projMat);
        gl.uniformMatrix4fv(bbLoc.uView, false, viewMat);
        gl.uniform3fv(bbLoc.uCamRight, camRight);
        gl.uniform3fv(bbLoc.uFogColor, fogColor);
        gl.uniform1f(bbLoc.uFogStart, 55.0);
        gl.uniform1f(bbLoc.uFogEnd, 175.0);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, treeSpriteTex);
        gl.uniform1i(bbLoc.uTex, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, bbBuf);
        gl.enableVertexAttribArray(bbLoc.aCorner);
        gl.vertexAttribPointer(bbLoc.aCorner, 2, gl.FLOAT, false, 16, 0);
        gl.enableVertexAttribArray(bbLoc.aUV);
        gl.vertexAttribPointer(bbLoc.aUV, 2, gl.FLOAT, false, 16, 8);
      }

      gl.uniform3f(bbLoc.uCenter, x, y, z);
      gl.uniform2f(bbLoc.uSize, width, height);
      gl.uniform3fv(bbLoc.uTint, tint);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // Draw an articulated 3D humanoid (alive or fallen 3D corpse!)
    function drawHumanoid(ent) {
      const { x, y, z, yaw, animPhase, dead, hitFlash, palette, scale = 1, attackAnim = 0 } = ent;
      const flash = hitFlash > 0 ? [1.7, 0.55, 0.55] : [1, 1, 1];
      const tint = (c) => [c[0] * flash[0], c[1] * flash[1], c[2] * flash[2]];

      if (dead) {
        // 3D Corpse lying flat on the ground + blood pool!
        drawMesh(meshes.bloodPool, x, y + 0.02, z, 0, 0, 0, 1.15 * scale, 1, 1.15 * scale, [1, 1, 1]);
        const s = scale;
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        const place = (lx, ly, lz, sx, sy2, sz, col) => {
          // Rotate local corpse coords (lying on back along local Z)
          const wx = x + lx * cy + lz * sy;
          const wz = z - lx * sy + lz * cy;
          drawMesh(meshes.cbox, wx, y + ly, wz, 0, yaw, 0, sx * s, sy2 * s, sz * s, tint(col));
        };
        // Torso flat
        place(0, 0.22, 0.0, 0.65, 0.34, 0.9, palette.body);
        // Head flat
        place(0, 0.24, -0.72, 0.42, 0.38, 0.42, palette.skin);
        // Legs flat
        place(-0.18, 0.16, 0.82, 0.24, 0.24, 0.85, palette.legs);
        place( 0.18, 0.16, 0.82, 0.24, 0.24, 0.85, palette.legs);
        // Arms splayed
        place(-0.55, 0.15, -0.1, 0.55, 0.20, 0.22, palette.body);
        place( 0.55, 0.15, -0.1, 0.55, 0.20, 0.22, palette.body);
        return;
      }

      const swing = Math.sin(animPhase) * 0.28;
      const s = scale;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const localToWorld = (lx, ly, lz) => [
        x + lx * cy + lz * sy,
        y + ly * s,
        z - lx * sy + lz * cy
      ];

      // Legs
      const lLeg = localToWorld(-0.18 * s, 0.42, swing * 0.45);
      drawMesh(meshes.cbox, lLeg[0], lLeg[1], lLeg[2], swing, yaw, 0, 0.24 * s, 0.84 * s, 0.26 * s, tint(palette.legs));
      const rLeg = localToWorld( 0.18 * s, 0.42, -swing * 0.45);
      drawMesh(meshes.cbox, rLeg[0], rLeg[1], rLeg[2], -swing, yaw, 0, 0.24 * s, 0.84 * s, 0.26 * s, tint(palette.legs));

      // Torso
      const torso = localToWorld(0, 1.24, 0);
      drawMesh(meshes.cbox, torso[0], torso[1], torso[2], 0, yaw, 0, 0.66 * s, 0.86 * s, 0.38 * s, tint(palette.body));

      // Head
      const head = localToWorld(0, 1.92, 0);
      drawMesh(meshes.cbox, head[0], head[1], head[2], 0, yaw, 0, 0.44 * s, 0.44 * s, 0.44 * s, tint(palette.skin));

      // Helmet / Crown / Hood
      if (palette.hat) {
        const hat = localToWorld(0, 2.18, 0);
        drawMesh(meshes.cbox, hat[0], hat[1], hat[2], 0, yaw, 0, 0.50 * s, 0.22 * s, 0.50 * s, tint(palette.hat));
      }

      // Left arm
      const lArm = localToWorld(-0.46 * s, 1.22, -swing * 0.35);
      drawMesh(meshes.cbox, lArm[0], lArm[1], lArm[2], -swing, yaw, 0, 0.22 * s, 0.76 * s, 0.22 * s, tint(palette.body));

      // Right arm + weapon
      const atkRot = attackAnim > 0 ? -1.1 * Math.sin(attackAnim * Math.PI) : swing;
      const rArm = localToWorld(0.46 * s, 1.22, swing * 0.35);
      drawMesh(meshes.cbox, rArm[0], rArm[1], rArm[2], atkRot, yaw, 0, 0.22 * s, 0.76 * s, 0.22 * s, tint(palette.body));

      if (palette.weapon) {
        const wep = localToWorld(0.48 * s, 1.18 + (attackAnim > 0 ? 0.25 : 0), -0.45 * s);
        drawMesh(meshes.cbox, wep[0], wep[1], wep[2], atkRot - 0.5, yaw, 0, 0.10 * s, 0.12 * s, 1.15 * s, tint(palette.weapon));
      }
    }

    return {
      gl,
      MeshBuilder,
      meshes,
      beginFrame,
      drawMesh,
      drawTreeBillboard,
      drawHumanoid
    };
  }

  return { create };
})();
