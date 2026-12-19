'use strict';
// World illumination is cached in light space at terrain resolution. Each
// texel belongs to a fixed world point, so even off-screen ridges cast shadows.
// The DDA visits grid cells along the light ray. In a cell the signed gap
// above the two ground triangles is piecewise linear. Its minimum occurs
// on a grid edge or at the diagonal (the same split used by altitude()).
const valleyVisibility = {
  mapNow: { value: null },
  mapThen: { value: null },
  mapPhase: { value: 1 },
  useAtlas: { value: false },
};
const terrainRayProgram = `
  uniform highp sampler2D terrain;
  uniform vec3 sunlight;
  varying vec2 coord;
  float ground(vec4 data){return 255.*data.r+data.g-16.;}
  float feet(vec2 f, vec4 h){
    return f.x+f.y<=1.?dot(vec3(1.-f.x-f.y,f),h.xyz):
      dot(vec3(f.x+f.y-1.,1.-f.y,1.-f.x),h.wyz);
  }
  float deltaAt(float t,vec2 start,vec4 h, float origin){
    return origin+sunlight.y*t-feet(clamp(start+sunlight.xz*t,0.,1.),h);
  }
  void main(){
    ivec2 base=ivec2(gl_FragCoord.xy);
    vec4 column=texelFetch(terrain,base,0);
    float y=ground(column)+.165;
    vec2 d=sunlight.xz;
    ivec2 signD=ivec2(mix(vec2(-1.),vec2(1.),step(vec2(0.),d)));
    ivec2 cell=base+min(signD,ivec2(0));
    vec2 stride=1./max(abs(d),vec2(.000001));
    vec2 next=stride;
    float start=0., gap=1., tree=1.;
    float crossing=abs(d.x+d.y)<.00001?0.:1./(d.x+d.y);
    for(int i=0;i<18;i++){
      if(any(lessThan(cell,ivec2(0)))||any(greaterThanEqual(cell,ivec2(352))))break;
      float stop=min(next.x,next.y);
      vec2 pos=vec2(base-cell);
      vec4 a=texelFetch(terrain,cell,0);
      vec4 b=texelFetch(terrain,cell+ivec2(1,0),0);
      vec4 c=texelFetch(terrain,cell+ivec2(0,1),0);
      vec4 e=texelFetch(terrain,cell+ivec2(1),0);
      vec4 h=vec4(ground(a),ground(b),ground(c),ground(e));
      float t=clamp((1.-pos.x-pos.y)*crossing,start,stop);
      float eps=.11+.032*stop;
      float edge=min(deltaAt(t,pos,h,y),deltaAt(stop,pos,h,y));
      gap=min(gap,smoothstep(-eps,eps,edge));
      float mid=.5*(start+stop);
      float roof=feet(pos+d*mid,vec4(a.a,b.a,c.a,e.a)*255.-16.);
      tree=min(tree,smoothstep(-1.3,.72,y+mid*sunlight.y-roof+.52));
      if(gap<.001||stop>38.)break;
      if(next.x<=next.y){cell.x+=signD.x;next.x+=stride.x;}
      else{cell.y+=signD.y;next.y+=stride.y;}
      start=stop;
    }
    // Beyond the exact cells widen the footprint for the far horizon.
    for(int j=0;j<7;j++){
      float s=16.+float(j)*4.+1.881*float(j*j);
      vec2 at=(vec2(base)+.5+d*s)/353.;
      if(any(lessThan(at,vec2(0.)))||any(greaterThan(at,vec2(1.))))break;
      vec4 sampleH=texture2D(terrain,at);
      float h=y+sunlight.y*s;
      gap=min(gap,smoothstep(-s*.061,s*.028,h-ground(sampleH)+.35));
      tree=min(tree,smoothstep(-s*.106,s*.058,h-sampleH.a*255.+17.1));
    }
    float light=0.;
    for(int j=0;j<8;j++){
      float az=.78539816*float(j);
      vec2 dir=vec2(cos(az),sin(az));
      vec4 a=texture2D(terrain,coord+dir*(2./353.));
      vec4 b=texture2D(terrain,coord+dir*(7./353.));
      float up=max((ground(a)-y)/2.,(ground(b)-y)/7.);
      float crown=max((a.a*255.-16.-y)/2.,(b.a*255.-16.-y)/7.);
      float horizon=max(0.,max(up,crown*.39));
      light+=.125/(1.+horizon*horizon);
    }
    gl_FragColor=vec4(gap,tree,light,1.);
  }
`;
class SunCache {
  constructor(graph) {
    this.targets = [graph.buffer('terrainA', 'byte'), graph.buffer('terrainB', 'byte')];
    this.pass = graph.program(terrainRayProgram, { terrain: null, sunlight: vec() });
    this.last = vec(0, 0, 0);
    this.generation = 0;
  }
  update(graph) {
    const bind = valleyVisibility,
      dir = climate.sun.value;
    bind.useAtlas.value = !inside && budget.rays && dir.y > 0.004;
    if (!bind.useAtlas.value) return;
    const t = game.s.time;
    const changed = world.lightChart !== this.source || t < this.when;
    const move = this.last.distanceToSquared(dir);
    const rebuild = changed || move > 0.00018;
    if (rebuild) {
      this.source = world.lightChart;
      this.last.copy(dir);
      const output = this.targets[this.generation++ % 2];
      this.pass.uniforms.terrain.value = this.source;
      this.pass.uniforms.sunlight.value.copy(dir);
      graph.blit(this.pass, output, SIDE, SIDE);
      bind.mapThen.value = changed || move > 0.0025 ? output.texture : bind.mapNow.value;
      bind.mapNow.value = output.texture;
      this.when = t;
    }
    bind.mapPhase.value = smooth(0, 0.7, t - this.when);
  }
  detach() {
    valleyVisibility.useAtlas.value = false;
    valleyVisibility.mapNow.value = valleyVisibility.mapThen.value = null;
    this.source = this.pass.uniforms.terrain.value = null;
  }
}

// Short rays use the current depth buffer, picking up moving hands, grass,
// stonework and livestock. Screen hits are bounded to the view. A missed ray
// leaves the original light probe and sky reflection intact.
const screenRayProgram = `
 varying vec2 coord;
 vec2 centerUV;
 uniform sampler2D depthBuffer,source;
 uniform mat4 project,unproject;
 uniform vec3 light,up;
 uniform vec2 resolution,nearFar;
 uniform float wet,day;
 float linearZ(vec2 uv){
   float v=texture2D(depthBuffer,uv).r;
   return nearFar.x*nearFar.y/(nearFar.y-v*(nearFar.y-nearFar.x));
 }
 vec3 point(vec2 uv,float z){
    vec4 r=unproject*vec4(uv*2.-1.,1.,1.);
    return r.xyz*(z/max(.0001,-r.z));
 }
 vec3 slope(vec2 v,vec3 center) {
    float p=linearZ(centerUV+v),m=linearZ(centerUV-v);
    return abs(p+center.z)<abs(m+center.z)?point(centerUV+v,p)-center:center-point(centerUV-v,m);
 }
 // Project a finite ray segment once. Interpolate reciprocal depth along
 // its pixel line, avoiding a matrix multiply at every intersection test.
 vec3 castLine(vec3 from,vec3 dir,float span,float bias,float thick,int count){
    vec3 end=from+dir*span;
    if(end.z>-.12)end=from+dir*max(0.,(-.12-from.z)/max(.0001,dir.z));
    vec4 a=project*vec4(from,1.), b=project*vec4(end,1.);
    vec3 uv=vec3(a.xy*.5/a.w+.5,1./a.w);
    vec3 stepUV=vec3(b.xy*.5/b.w+.5,1./b.w)-uv;
    float prev=0.;
    for(int i=1;i<=14;i++){
      if(i>count)break;
      float f=float(i)/float(count);f*=.34+.66*f;
      vec3 sampleUV=uv+f*stepUV;
      if(any(lessThanEqual(sampleUV.xy,vec2(.001)))||any(greaterThanEqual(sampleUV.xy,vec2(.999))))break;
      vec2 texel=(floor(sampleUV.xy/resolution)+.5)*resolution;
      float along=clamp(dot(texel-uv.xy,stepUV.xy)/max(dot(stepUV.xy,stepUV.xy),.0000001),0.,1.);
      float behind=1./(uv.z+along*stepUV.z)-linearZ(texel);
      if(behind>bias&&behind<thick*(1.+f*1.3)){
        float u=prev,v=f;
        for(int j=0;j<3;j++){
           float m=.5*(u+v);
           vec3 hit=uv+m*stepUV;
           if(1./hit.z-linearZ(hit.xy)>bias)v=m;else u=m;
        }
        vec2 hit=uv.xy+v*stepUV.xy;
        vec2 edge=min(hit,1.-hit);
        float confidence=smoothstep(.0,.046,min(edge.x,edge.y));
        return vec3(hit,confidence*(1.-v*v));
      }
      prev=f;
    }
    return vec3(0.);
 }
 void main(){
    vec2 dim=vec2(textureSize(depthBuffer,0));
    centerUV=(floor(coord*dim+.0005)+.5)*resolution;
    float z=linearZ(centerUV);
    if(z>44.){gl_FragColor=vec4(0.,0.,0.,64.);return;}
    vec3 p=point(centerUV,z);
    vec3 n=cross(slope(vec2(resolution.x,0.),p),slope(vec2(0.,resolution.y),p));
    n*=inversesqrt(max(dot(n,n),1.e-16));
    vec3 view=normalize(-p);
    float grazing=max(.0,dot(view,n));
    float offset=max(.013,z*.003);
    vec3 start=p+n*offset;
    float lambert=dot(light,n);
    float shadow=0.;
    if(lambert>.03&&day>.026){
       vec3 q=castLine(start,light,min(.237+.078*z,1.47),.007+.002*z,.107+.011*z,8);
       shadow=q.z*smoothstep(.04,.52,lambert)*day;
    }
    // Short-range radiance transfer. Weight by projected solid angle and
    // the receiver cosine. Limit fireflies from bright emissive surfaces.
    vec3 energy=vec3(0.);
    float ao=0.;
    for(int k=0;k<8;k++){
       float phi=2.39996*float(k);
       vec2 uv=centerUV+vec2(cos(phi)*project[0][0],sin(phi)*project[1][1])*(.027+.031*float(k))/max(1.,z);
       uv=(floor(uv*dim)+.5)*resolution;
       vec3 stepP=point(uv,linearZ(uv))-p;
       float d2=dot(stepP,stepP);
       float w=max(0.,dot(n,stepP)*inversesqrt(.0009+d2)-.094)/(1.+5.6*d2);
       ao+=w;
       energy+=w*min(vec3(2.6),texture2D(source,uv).rgb);
    }
    vec3 color=texture2D(source,coord).rgb;
    vec3 diff=-min(color,vec3(1.2))*(vec3(.33,.286,.233)*shadow+vec3(.85,.77,.71)*min(.62,ao*.289));
    diff+=energy*.068*min(vec3(1.),color*2.6+.124);
    // Rain film on horizontal receivers. Reflections have a bounded range
    // and lose energy at grazing screen borders and missing geometry.
    float film=wet*smoothstep(.72,.968,dot(n,up));
    if(film>.041&&grazing<.93){
       vec3 r=reflect(-view,n);
       vec3 hit=castLine(start,r,clamp(z*1.53,3.,19.),offset*.92,.236+.016*z,14);
       float fr=.129+.675*pow(1.-grazing,3.);
       diff+=film*hit.z*fr*(min(vec3(2.7),texture2D(source,hit.xy).rgb)-color*.73);
    }
    gl_FragColor=vec4(diff*(1.-smoothstep(27.,44.,z)),z);
 }
`;
