'use strict';
// Two complementary subpixel samples without recursive feedback. Only
// Cinema needs these buffers. Alpha stores logarithmic linear distance.
// World reprojection rejects changed depth, edges and fresh disocclusions.
const combineSamples = `
  uniform sampler2D recent,previous,depthBuffer;
  uniform mat4 toPrevious;
  uniform vec2 texel;
  uniform float history;
  varying vec2 coord;
  void main(){
    vec3 c=texture2D(recent,coord).rgb;
    float d=texture2D(depthBuffer,coord).r;
    vec4 h=toPrevious*vec4(coord*2.-1.,d*2.-1.,1.);
    vec2 st=h.xy*(.5/max(.001,h.w))+.5;
    vec3 col=c;
    if(history>0.&&h.w>.03&&all(greaterThan(st,vec2(0.)))&&all(lessThan(st,vec2(1.)))){
      vec4 prev=texture2D(previous,st);
      float depthDelta=abs(prev.a-log2(1.+h.w)*.1);
      float weight=history*(1.-smoothstep(.0026,.0092,depthDelta));
      vec2 x=vec2(texel.x,0.),y=vec2(0.,texel.y);
      vec3 a=texture2D(recent,coord-x).rgb,b=texture2D(recent,coord+x).rgb;
      vec3 s=texture2D(recent,coord-y).rgb,t=texture2D(recent,coord+y).rgb;
      vec3 lo=min(c,min(min(a,b),min(s,t))),hi=max(c,max(max(a,b),max(s,t)));
      vec3 old=clamp(prev.rgb,lo-.014,hi+.014);
      float mismatch=length(c-old);
      weight*=1.-.85*smoothstep(.173,.412,mismatch);
      col=mix(c,old,weight);
      vec3 edge=c-(a+b+s+t)*.25;
      col=clamp(col+edge*.095,lo,hi);
    }
    gl_FragColor=vec4(col*col,1.);
    #include <colorspace_fragment>
  }
`;
class FrameHistory {
  constructor(graph) {
    this.buffers = [graph.buffer('historyA', 'byte'), graph.buffer('historyB', 'byte')];
    this.pass = graph.program(combineSamples, {
      recent: null,
      previous: null,
      depthBuffer: graph.main.depthTexture,
      toPrevious: new T.Matrix4(),
      texel: new T.Vector2(),
      history: 0,
    });
    this.prev = new T.Matrix4();
    this.current = new T.Matrix4();
    this.eye = vec();
    this.orientation = new T.Quaternion();
    this.serial = 0;
  }
  begin(w, h) {
    const t = game.s.time;
    const active = budget.preset === 'full' && !album && !ui.screen && !softwareGraphics;
    this.active = active;
    if (!active) {
      this.owner = null;
      return;
    }
    const same =
      world === this.owner &&
      this.w === w &&
      this.h === h &&
      this.traced === budget.rays &&
      t > this.time &&
      t - this.time < 0.09 &&
      camera.position.distanceToSquared(this.eye) < 1.84 &&
      abs(camera.quaternion.dot(this.orientation)) > 0.988 &&
      abs(camera.fov - this.fov) < 2.3;
    this.serial = same ? this.serial + 1 : 0;
    this.weight = same ? 0.5 : 0;
    this.w = w;
    this.h = h;
    this.time = t;
    this.owner = world;
    this.fov = camera.fov;
    this.traced = budget.rays;
    this.eye.copy(camera.position);
    this.orientation.copy(camera.quaternion);
    const projection = camera.projectionMatrix;
    this.current.multiplyMatrices(projection, camera.matrixWorldInverse);
    this.pass.uniforms.toPrevious.value
      .copy(camera.matrixWorld)
      .multiply(camera.projectionMatrixInverse)
      .premultiply(this.prev);
    this.prev.copy(this.current);
    this.x = projection.elements[8];
    this.y = projection.elements[9];
    const delta = (this.serial % 2 ? 1 : -1) * 0.49;
    projection.elements[8] += delta / w;
    projection.elements[9] -= delta / h;
    camera.projectionMatrixInverse.copy(projection).invert();
  }
  restore() {
    if (!this.active) return;
    const projection = camera.projectionMatrix;
    projection.elements[8] = this.x;
    projection.elements[9] = this.y;
    camera.projectionMatrixInverse.copy(projection).invert();
    this.active = false;
  }
  finish(graph) {
    const front = this.serial % 2;
    const now = this.buffers[front],
      old = this.buffers[1 - front];
    graph.blit(graph.finish, now, this.w, this.h);
    const u = this.pass.uniforms;
    u.recent.value = now.texture;
    u.previous.value = this.weight ? old.texture : null;
    u.history.value = this.weight;
    u.texel.value.set(1 / this.w, 1 / this.h);
    graph.blit(this.pass, null);
  }
}
