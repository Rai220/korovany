'use strict';
// Linear-light render pass. The full quality setting uses a small bloom pyramid,
// filmic response, contact shading and edge antialiasing. Low quality renders directly.
const clipVS = `
  varying vec2 coord;
  void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const softPass = `
  uniform sampler2D src;
  uniform vec2 delta;
  uniform float threshold;
  varying vec2 coord;
  void main(){
    vec2 d=delta;
    vec3 c=texture2D(src,coord).rgb*4.;
    c+=texture2D(src,coord+d).rgb;
    c+=texture2D(src,coord-d).rgb;
    c+=texture2D(src,coord+vec2(d.x,-d.y)).rgb;
    c+=texture2D(src,coord+vec2(-d.x,d.y)).rgb;
    c*=.125;
    c*=mix(1.,smoothstep(.58,1.16,max(dot(c,vec3(.26,.67,.07)),max(c.r,c.b)*.69)),threshold);
    gl_FragColor=vec4(min(vec3(3.1),c),1.);
  }
`;
class Cinema {
  constructor(renderer) {
    const target = (depth = false) => {
      const t = new T.WebGLRenderTarget(2, 2, {
        type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
        depthBuffer: depth,
        stencilBuffer: false,
        minFilter: T.LinearFilter,
        magFilter: T.LinearFilter,
      });
      if (depth) {
        t.depthTexture = new T.DepthTexture(2, 2, T.UnsignedIntType);
        t.samples = 0;
      }
      return t;
    };
    this.main = target(true);
    this.buffers = [target(), target(), target()];
    this.skyScatter = new AerialLight(this.main.depthTexture, target());
    this.scene = new T.Scene();
    this.eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    const paint = (fragmentShader, knobs) => {
      const uniforms = {};
      for (const [k, value] of Object.entries(knobs)) uniforms[k] = { value };
      return new T.ShaderMaterial({
        vertexShader: clipVS,
        fragmentShader,
        depthTest: false,
        depthWrite: false,
        uniforms,
      });
    };
    this.soft = paint(softPass, { src: null, threshold: 0, delta: new T.Vector2() });
    this.finish = paint(opticalPass, {
      heat: new T.Vector4(),
      eddy: grain(),
      airLight: this.skyScatter.target.texture,
      airLive: 0,
      exposure: 1,
      focus: 0,
      aperture: 0,
      beauty: this.main.texture,
      depthMap: this.main.depthTexture,
      bloom: this.buffers[0].texture,
      halo: this.buffers[2].texture,
      pixel: new T.Vector2(),
      clipRange: new T.Vector2(),
      sunUV: new T.Vector2(),
      room: 0,
      glare: 0,
      tick: 0,
      day: 1,
      rain: 0,
      stormFlash: 0,
    });
    this.size = new T.Vector2();
    this.look = vec();
    this.head = vec();
  }
  render() {
    renderer.getDrawingBufferSize(this.size);
    const w = max(2, Math.round(this.size.x * budget.ratio)),
      h = max(2, Math.round(this.size.y * budget.ratio)),
      finish = this.finish.uniforms;
    if (!inside) world.river.reflect();
    this.main.setSize(w, h);
    renderer.setRenderTarget(this.main);
    renderer.render(scene, camera);
    this.stats = { ...renderer.info.render };
    this.skyScatter.render(this, w, h);
    this.quad.material = this.soft;
    let src = this.main;
    for (let i = 0; i < 3; i++) {
      const dest = this.buffers[i],
        u = this.soft.uniforms;
      dest.setSize(max(1, w >> (2 + i)), max(1, h >> (2 + i)));
      u.src.value = src.texture;
      u.threshold.value = i === 0 ? 1 : 0;
      u.delta.value.set(1.67 / src.width, 1.67 / src.height);
      renderer.setRenderTarget(dest);
      renderer.render(this.scene, this.eye);
      src = dest;
    }
    const q = this.look.copy(climate.sun.value).multiplyScalar(90).add(camera.position).project(camera);
    finish.sunUV.value.set(q.x * 0.5 + 0.5, q.y * 0.5 + 0.5);
    finish.glare.value =
      !budget.economy && !inside && q.z > 0 && q.z < 1
        ? max(0, 1 - max(abs(q.x), abs(q.y)) * 0.666) * climate.light.value * (1 - climate.rain.value)
        : 0;
    finish.pixel.value.set(1 / w, 1 / h);
    finish.clipRange.value.set(camera.near, camera.far);
    finish.room.value = inside ? 1 : 0;
    finish.day.value = climate.light.value;
    finish.stormFlash.value = inside ? 0 : climate.flash.value;
    lensControls(this);
    this.quad.material = this.finish;
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.eye);
  }
}
let cinema;
function drawScene() {
  travelDetail();
  studioLight.value = ui.conversation ? 1 : 0;
  fireClock.value = game?.s.time ?? clock;
  if (game && (game.cinders || game.p.burning)) burnView(game);
  if (inside) scene.environmentIntensity = 0.116;
  if (lowDetail) {
    world.river?.flat();
    renderer.render(scene, camera);
    return;
  }
  (cinema ??= new Cinema(renderer)).render();
}
