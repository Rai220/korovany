// Project the closest source of hot air onto the depth buffer. A character
// walking in front of the fire naturally masks the heat distortion.
function lensControls(c) {
  const f = c.finish.uniforms,
    v = f.heat.value;
  const w = game.s.weather;
  f.tick.value = game.s.time;
  f.rain.value = w.rain;
  const intro = game.opening,
    conversation = ui.conversation;
  f.focus.value = 0;
  f.aperture.value = 0;
  if (intro || conversation || album) {
    const portrait = conversation?.actor?.avatar?.head;
    const subject = portrait || rizzi.avatar.bone('head');
    const face = (
      portrait ? subject.localToWorld(c.head.set(0, 0.065, 0.091)) : subject.getWorldPosition(c.head)
    ).applyMatrix4(camera.matrixWorldInverse);
    f.focus.value = max(0.143, -face.z);
    const aperture = album
      ? album.aperture
      : budget.economy
        ? 0
        : conversation
          ? 0.891
          : 0.719 * (1 - intro.fade);
    f.aperture.value = aperture * clamp(c.size.y / 124, 3, 12);
  }
  f.exposure.value =
    (inside
      ? 0.946
      : 0.924 +
        0.214 * w.rain * climate.light.value +
        0.246 * (1 - w.rain * 0.457) * (1 - climate.light.value)) * (album ? 2 ** album.ev : 1);
  v.set(0, 0, 44, 0);
  const warm = (x, y, z, h) => {
    c.head.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    const d = -c.head.z;
    if (d <= 0.036 || d > 10 * h || d > v.z) return;
    c.head.applyMatrix4(camera.projectionMatrix);
    if (abs(c.head.x) > 1.34 || abs(c.head.y) > 1.83) return;
    v.set(0.5 + 0.5 * c.head.x, 0.5 + 0.5 * c.head.y, d, (h * camera.projectionMatrix.elements[5]) / (2 * d));
  };
  if (inside) {
    if (inside.hearth) warm(0, 1.214, -5.299, 1.31);
    for (const q of inside.traps || []) if (q.flame.visible) warm(q.x, 1.72, q.z, 2);
  } else {
    if (onTheHill(game)) {
      const hunt = game.hunt;
      if (hunt.n.mode === 'breath') {
        const spot = hunt.jetPoint();
        warm(spot.x, spot.y + 1.4, spot.z, 2);
      }
      for (const q of hunt.n.scars) warm(q.x, q.y + 1.43, q.z, 1.54 * scarStrength(q));
    }
    if (world.barn?.heat > 0.013) warm(hayloft.x, hayloft.y + 5.86, hayloft.z, 4 * world.barn.heat);
    for (const q of game.tales?.fires || []) warm(q.x, q.y + 1.352, q.z, 1.671);
  }
}

// Compact linear HDR lens. Maps the source onto the presentation grid,
// including at fractional render scales. Avoid the long edge search in
// low-contrast regions. Keep the colour of subpixel sparks and metal.
const filmResolve = `
 varying vec2 coord;
 uniform sampler2D beauty,depthMap,airLight,bloom,halo,eddy,lighting;
 uniform vec2 pixel,clipRange,sunUV,raySize;
 uniform float room,glare,tick,stormFlash,rain,day,exposure,focus,aperture,airLive;
 uniform vec4 heat;
 uniform bool rayLive,glow,temporal;
 uniform float sharpening;
 float filmY(vec3 a){return dot(a,vec3(.222,.707,.071));}
 float distanceAt(vec2 uv){
   float d=texture2D(depthMap,uv).r;
   return clipRange.x*clipRange.y/(clipRange.y-d*(clipRange.y-clipRange.x));
 }
 vec3 edgeResolve(vec2 p){
   vec2 x=vec2(pixel.x,0.),y=vec2(0.,pixel.y);
   vec3 c=texture2D(beauty,p).rgb;
   vec3 a=texture2D(beauty,p-.83*x).rgb,b=texture2D(beauty,p+.83*x).rgb;
   vec3 d=texture2D(beauty,p-.83*y).rgb,e=texture2D(beauty,p+.83*y).rgb;
   vec3 lo=min(c,min(min(a,b),min(d,e))),hi=max(c,max(max(a,b),max(d,e)));
   float contrast=filmY(hi-lo)/(.062+filmY(hi));
   vec3 mean=.25*(a+b+d+e);
   if(contrast<.21)return clamp(c+sharpening*(c-mean),lo,hi);
   vec2 edge=vec2(filmY(e-d),filmY(a-b));
   vec2 dir=edge*inversesqrt(dot(edge,edge)+.00027)*pixel;
   vec3 line=.5*(texture2D(beauty,p+dir*.825).rgb+texture2D(beauty,p-dir*.825).rgb);
   float local=abs(filmY(c-mean))/(filmY(hi-lo)+.012);
   float weight=smoothstep(.21,.67,contrast);
   return mix(c,mix(line,mean,.296*smoothstep(.38,.9,local)),weight*.618);
 }
 vec3 raySample(vec2 p,float z){
   vec2 at=p*raySize-.5,uv=(floor(at)+.5)/raySize;
   vec2 w=fract(at);
   vec3 sum=vec3(0.);
   float count=.003;
   for(int i=0;i<4;i++){
      vec2 offset=vec2(i&1,i>>1);
      vec4 s=texture2D(lighting,uv+offset/raySize);
      float q=abs(z-s.a)/(.021+.014*z);
      vec2 shape=mix(1.-w,w,offset);
      float f=(shape.x*shape.y+.022)/(1.+q*q);
      sum+=s.rgb*f;count+=f;
   }
   return sum/count;
 }
 vec3 blurLens(vec2 p,vec3 center,float depth){
    float radius=aperture*abs(clamp(1.-focus/max(.07,depth),-.61,1.));
    if(radius<.54)return center;
    vec3 sum=center;
    float norm=1.;
    for(int i=0;i<11;i++){
      float a=float(i)*2.39996;
      vec2 at=p+pixel*vec2(sin(a),cos(a))*radius*sqrt((float(i)+.5)/11.);
      float z=distanceAt(at);
      float gate=mix(smoothstep(.018,.342,abs(1.-focus/max(z,.07))),1.,step(depth,focus));
      vec3 tap=texture2D(beauty,at).rgb;
      gate*=1.+min(filmY(tap),1.9);
      norm+=gate;sum+=tap*gate;
    }
    return mix(center,sum/norm,smoothstep(.53,2.65,radius));
 }
 vec3 film(vec3 linear){
    vec3 c=max(vec3(0.),linear*exposure);
    // Colour-preserving shoulder. Roll off each channel a little later
    // than luminance to retain detail in clouds and sunlit armour.
    float y=filmY(c);
    vec3 soft=c*(1.+c*.129)/(1.+.921*c);
    vec3 curve=c*(2.47*c+.078)/(c*(2.41*c+.604)+.154);
    vec3 v=mix(soft,curve,.672);
    v=mix(v,v/(1.+max(0.,max(max(v.r,v.g),v.b)-.946)),.62);
    float tone=filmY(v);
    float warmth=smoothstep(.055,.646,tone);
    vec3 shadows=mix(vec3(.799,.945,1.167),vec3(.887,.978,1.131),day);
    vec3 sun=vec3(1.085,1.021,.922);
    v*=mix(mix(shadows,sun,warmth),vec3(1.),smoothstep(.68,1.,tone));
    v=mix(vec3(filmY(v)),v,1.052+.099*smoothstep(.02,.46,tone));
    float toe=mix(.799+.106*(1.-day),1.073,smoothstep(.038,.468,tone));
    v*=mix(toe,1.,smoothstep(.63,.95,tone));
    v+=vec3(.0026,.004,.0053)*(.72+.28*day);
    return max(v,vec3(0.));
 }
 void main(){
    vec2 p=coord;
    float z=distanceAt(p);
    vec2 aspect=vec2(pixel.y/pixel.x,1.);
    if(heat.w>.0&&z>heat.z-.38){
       vec2 d=(p-heat.xy)*aspect/heat.w;
       float strength=1.-smoothstep(.14,.81,length(d*vec2(1.77,1.06)));
       vec2 twist=texture2D(eddy,d*vec2(.42,.317)-vec2(0.,tick*.488)).rg-.5;
       p+=pixel*twist*10.*strength*smoothstep(.016,.211,heat.w);
       z=distanceAt(p);
    }
    vec3 c=edgeResolve(p);
    if(rayLive&&z<44.)c=max(vec3(0.),c+raySample(p,z));
    if(aperture>0.)c=blurLens(p,c,z);
    if(airLive>.5){
      vec4 scatter=texture2D(airLight,p);
      float k=min(1.,(z+.23)/max(.07,54.*scatter.a));
      c=mix(c,c*(1.-min(.173,filmY(scatter.rgb)*.766))+scatter.rgb,k*k);
    }
    if(glow){
       vec3 mist=texture2D(halo,p).rgb;
       c+=(texture2D(bloom,p).rgb*.076+mist*.116)*(1.-.19*day);
       if(glare>.003){
          float r=length((p-sunUV)*aspect);
          vec3 shaft=vec3(0.);
          for(int j=0;j<5;j++){
             float f=(float(j)+.48)*.18;
             shaft+=min(texture2D(halo,mix(p,sunUV,f)).rgb,vec3(1.34))*(1.-f*.63);
          }
          c+=glare*vec3(1.,.799,.565)*(shaft*.046+.12*exp(-r*9.6));
       }
    }
    vec2 edge=(coord-.5)*2.;
    c=film(c)*(1.-(.149+room*.049)*smoothstep(.24,1.88,dot(edge,edge)));
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
    c+=grain*.004+stormFlash*vec3(.082,.114,.138);
    if(temporal){
      gl_FragColor=vec4(sqrt(max(c,0.)),.1*log2(1.+z));
      return;
    }
    gl_FragColor=vec4(max(c,0.),1.);
    #include <colorspace_fragment>
 }
`;
