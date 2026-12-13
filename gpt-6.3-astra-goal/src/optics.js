'use strict';
// Linear-light lens response. Keep geometry, labels and the UI at separate
// resolutions. Subpixel AA is evaluated on the HDR image before grading.
const opticalPass = `
 uniform sampler2D beauty,depthMap,bloom,halo,eddy,airLight;
 uniform float airLive;
 uniform vec2 pixel,clipRange,sunUV;
 uniform vec4 heat;
 uniform float glare,tick,rain,day,room,stormFlash,focus,aperture,exposure;
 varying vec2 coord;
 float zAt(vec2 p){
   return clipRange.x*clipRange.y/(clipRange.y-texture2D(depthMap,p).r*(clipRange.y-clipRange.x));
 }
 float filmLuma(vec3 p){return dot(p,vec3(.234,.685,.081));}
 float trace(vec2 p){return sqrt(max(.0,filmLuma(texture2D(beauty,p).rgb)));}
 vec3 antialias(vec2 uv){
    vec2 r=pixel*.683;
    vec3 c=texture2D(beauty,uv).rgb;
    float y=sqrt(max(.0,filmLuma(c)));
    float nw=trace(uv+vec2(-r.x,r.y)),ne=trace(uv+r);
    float sw=trace(uv-r),se=trace(uv+vec2(r.x,-r.y));
    float lo=min(y,min(min(nw,ne),min(sw,se))),hi=max(y,max(max(nw,ne),max(sw,se)));
    float range=hi-lo;
    if(range<max(.042,.112*hi))return c;
    vec2 dir=vec2(nw+ne-sw-se,ne+se-nw-sw);
    float edge=max(.00391,(nw+ne+se+sw)*.034);
    dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+edge),vec2(-5.6),vec2(5.6))*pixel;
    vec3 first=.5*(texture2D(beauty,uv-dir*.1667).rgb+texture2D(beauty,uv+dir*.1667).rgb);
    vec3 second=.5*first+.25*(texture2D(beauty,uv-dir*.487).rgb+texture2D(beauty,uv+dir*.487).rgb);
    float candidate=sqrt(max(.0,filmLuma(second)));
    vec3 finalColor=(candidate<lo||candidate>hi)?first:second;
    return mix(c,finalColor,smoothstep(.031,.24,range)*.824);
 }
 float occ(float z,float tap){
   return smoothstep(.002,.048,z-tap)*(1.-smoothstep(.168,.527,z-tap));
 }
 float contact(vec2 p,float z){
    float ao=0.;
    if(z>26.)return ao;
    vec2 off=pixel*clamp(.226/(pixel.y*z),2.3,44.);
    for(int i=0;i<6;i++){
       float phi=float(i)*1.226+.136;
       vec2 q=off*vec2(cos(phi),sin(phi))*(.092+.101*float(i));
       float m=zAt(p+q),n=zAt(p-q);
       float w=smoothstep(.002,.079,z-(m+n)*.5);
       ao+=(occ(z,m)+occ(z,n))*w;
    }
    return clamp(ao*.126,.0,.78)*(1.-smoothstep(11.,26.,z));
 }
 vec3 defocus(vec2 p,vec3 src,float z){
    float coc=aperture*clamp(1.-focus/max(.01,z),-.54,1.);
    float blur=abs(coc);
    if(blur<.47)return src;
    vec3 mixColor=src;
    float weight=1.;
    for(int i=0;i<14;i++){
       float a=float(i)*2.39996+.244;
       vec2 at=p+pixel*blur*vec2(cos(a),sin(a))*sqrt((float(i)+.5)/14.);
       float ref=zAt(at);
       float blocked=smoothstep(.006,.397,abs(1.-focus/max(.01,ref)));
       float k=mix(blocked,1.,step(z,focus));
       vec3 sampleColor=texture2D(beauty,at).rgb;
       k*=1.+min(1.81,filmLuma(sampleColor))*.48;
       weight+=k;mixColor+=sampleColor*k;
    }
    return mix(src,mixColor/weight,smoothstep(.381,1.91,blur));
 }
 vec3 develop(vec3 c){
    c=max(c,0.)*exposure;
    // Preserve chroma in blue skylight and copper highlights. The toe
    // keeps textile and dark coat detail visible in the shade.
    vec3 aces=(c*(2.51*c+.052))/(c*(2.43*c+.598)+.146);
    vec3 base=min(c,vec3(.571))+.429*(1.-exp(-max(c-.571,vec3(0.))*2.331));
    c=mix(base,aces,.642);
    float grey=filmLuma(c);
    vec3 cool=mix(vec3(.841,.983,1.143),vec3(.893,.947,1.122),1.-day);
    vec3 warm=vec3(1.041,1.006,.933);
    vec3 white=mix(cool,warm,smoothstep(.017,.413,grey));
    c*=mix(white,vec3(1.),smoothstep(.67,.99,grey));
    float vivid=mix(1.046,1.13,smoothstep(.1,.656,grey));
    c=mix(vec3(filmLuma(c)),c,vivid);
    float daylight=mix(.37,day,1.-room);
    float luminance=filmLuma(c);
    float knee=smoothstep(.031,.449,luminance);
    float light=smoothstep(.066,.858,luminance);
    float curve=mix(.758+.137*(1.-daylight),1.107,knee);
    c*=mix(curve,1.,smoothstep(.558,.937,luminance));
    c*=mix(vec3(.915,.992,1.089),vec3(1.076,1.021,.962),light);
    c+=vec3(.0021,.0038,.0054)*(.67+.33*day);
    c=mix(c,min(c,vec3(1.)),.44);
    return max(c,.0);
 }
 void main(){
    vec2 p=coord;
    float z=zAt(p);
    if(heat.w>.0&&z>heat.z-.387){
       vec2 delta=(p-heat.xy)*vec2(pixel.y/pixel.x,1.)/heat.w;
       float taper=1.-smoothstep(.115,.783,length(delta*vec2(1.77,1.06)));
       if(taper>.0){
          vec2 noise=texture2D(eddy,delta*vec2(.42,.317)-vec2(.0,tick*.488)).rg-.5;
          p+=pixel*(10.*taper*smoothstep(.016,.211,heat.w))*noise;
       }
    }
    vec3 col=antialias(p);
    float shade=contact(p,z);
    col*=1.-shade*vec3(.943,.819,.663);
    if(aperture>.0)col=defocus(p,col,z);
    vec3 inner=texture2D(bloom,p).rgb,outer=texture2D(halo,p).rgb;
    col+=(inner*.061+outer*.092)*mix(1.,.78,day);
    if(glare>.003){
      float ray=.0;
      vec2 v=(sunUV-p)*.817;
      for(int j=0;j<10;j++){
        float f=(float(j)+.411)/10.;
        vec2 samplePt=p+v*f;
        vec3 glint=texture2D(halo,samplePt).rgb;
        ray+=min(.941,glint.r)*(.912-.436*f);
      }
      float sunspot=length((sunUV-p)*vec2(pixel.y/pixel.x,1.));
      col+=glare*vec3(.0231,.0162,.0083)*ray*(.48+.52*smoothstep(.39,4.31,z));
      col+=glare*vec3(.081,.044,.022)*exp(-9.42*sunspot);
    }
    if(airLive>.5){
      vec4 a=texture2D(airLight,p);
      // Stop light gathered behind a nearby face or a branch from leaking
      // over the silhouette when the quarter-size buffer is reconstructed.
      float k=min(1.,(z+.226)/max(.07,54.*a.a));
      vec3 haze=a.rgb*k*k;
      col=col*(1.-min(.169,filmLuma(haze)*.766))+haze;
    }
    col=develop(col);
    vec2 screen=(p-.5)*2.;
    col*=1.-(.169+.036*room)*smoothstep(.241,1.839,dot(screen,screen));
    col+=stormFlash*vec3(.082,.114,.138);
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
    col+=grain*(.0026+.005*clamp(filmLuma(col),0.,1.));
    gl_FragColor=vec4(max(col,0.),1.);
    #include <colorspace_fragment>
 }
`;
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
