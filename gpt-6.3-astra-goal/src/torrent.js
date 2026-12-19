'use strict';
// Periodic slopes from a directional wave spectrum. The other two channels
// hold a divergence field for white water and a second scale of turbulence.
let rapids;
async function prepareFlow() {
  const packed = unitsToBytes(window.rapids);
  delete window.rapids;
  const b = await new Response(
    new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'))
  ).arrayBuffer();
  rapids = new T.DataTexture(new Uint8Array(b), 512, 512);
  rapids.wrapT = rapids.wrapS = T.RepeatWrapping;
  rapids.magFilter = T.LinearFilter;
  rapids.minFilter = T.LinearMipmapLinearFilter;
  rapids.generateMipmaps = true;
  rapids.anisotropy = 2;
  rapids.needsUpdate = true;
}
const streamVertex = `
  attribute vec4 channelData;
  varying vec3 vWorld;
  varying vec4 water;
  varying vec2 stream;
  uniform float time,rain;
  uniform highp sampler2D riverMap;
  #ifndef FAST_WATER
    uniform vec3 sun;
  #else
    varying vec2 bank;
  #endif
  void main(){
    water=channelData;
    stream=uv;
    vec3 p=position;
    float ripple=sin(p.x*3.5+time*3.4+p.z*2.5)+.41*cos(p.z*6.2-p.x*1.6+time*2.);
    p.y+=.013*ripple*(1.+rain);
    vWorld=(modelMatrix*vec4(p,1.)).xyz;
    #ifndef FAST_WATER
    // Water follows the actual silhouette of the shaded banks. Sampling
    // the height chart at vertices avoids a shadow map per water pixel.
    float visibility=1.;
    for(int i=0;i<3;i++){
      float d=1.57+float(i*i)*3.37;
      vec3 q=vWorld+sun*d;
      vec4 cell=textureLod(riverMap,(q.xz+176.5)/353.,0.);
      float top=max(cell.r*255.+cell.g,cell.a*255.)-16.;
      visibility=min(visibility,smoothstep(-.63,.88+d*.062,q.y-top));
    }
    water.w*=mix(1.,visibility,smoothstep(.0,.18,sun.y));
    #else
    // Approximate reflected slopes and trees on a coarse vertex grid.
    // The direct renderer does not allocate a mirror or read screen depth.
    vec3 dir=reflect(normalize(vWorld-cameraPosition),vec3(0.,1.,0.));
    bank=vec2(0.);
    for(int i=0;i<3;i++){
      float t=float(i);
      vec3 q=vWorld+dir*(3.16+t*3.75+3.61*t*t);
      vec4 chart=textureLod(riverMap,(q.xz+176.5)/353.,0.);
      vec2 terrain=vec2(chart.r*255.+chart.g,chart.a*255.)-16.;
      vec2 mask=smoothstep(vec2(-.71-.38*t),vec2(.82+t*.59),terrain-q.y);
      bank=max(bank,mask*(1.-t*.163));
    }
    #endif
    gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
  }
`;
// For a nearby ray, estimate the point of refraction with Snell's law,
// then intersect the riverbed in the metre height field. The secant step
// handles sloping banks. A second sample bounds the correction at ridges.
const streamFragment = `
  varying vec3 vWorld;
  varying vec4 water;
  varying vec2 stream;
  uniform float time,lightAmt,rain,dusk,fogDist,wind,lightning;
  uniform vec3 sun,fogTint,actor;
  uniform sampler2D reflection,waves,skyWater;
  uniform highp sampler2D riverMap;
  uniform highp sampler2DArray pigments;
  uniform mat4 refVP;
  uniform vec2 refScale;
  uniform float weight,reflectY,bedTrace;
  float bedDepth(vec2 xz){
    vec2 h=textureLod(riverMap,(xz+176.5)/353.,0.).rg;
    return clamp(vWorld.y+16.-dot(h,vec2(255.,1.)),0.,2.61);
  }
  vec3 pool(vec3 eye,float flow,float dist){
    vec2 p=stream;
    float speed=flow*(.422+.317*water.z);
    vec4 a=texture2D(waves,p*vec2(.161,.119)+vec2(.034*flow,.176*speed));
    vec4 b=texture2D(waves,p.yx*vec2(.277,.293)+vec2(.293*speed,.023*flow)+a.yx*.036);
    vec4 l=texture2D(waves,vWorld.xz*.095+vec2(-flow*.019,flow*.025));
    vec2 tilt=(a.rg-.5)+(b.gr-.5)*.54+(l.rg-.5)*.416;
    float gain=.13+wind*.081+rain*.131+water.z*.313;
    gain*=.39+.61*(1.-smoothstep(16.,72.,dist));
    float d=length(actor.xz-vWorld.xz);
    float crossing=(1.-smoothstep(.76,1.68,abs(actor.y-vWorld.y)))*(1.-smoothstep(.1,2.49,d));
    float swell=sin(d*17.-time*13.4+2.*a.b);
    tilt+=crossing*swell*(vWorld.xz-actor.xz)/max(.433,d)*.39;
    vec3 normal=normalize(vec3(tilt.x*gain,1.,tilt.y*gain));
    vec3 mirror=reflect(-eye,normal);
    float NoV=clamp(abs(dot(eye,normal)),0.,1.);
    float fresnel=.024+.976*pow(1.-NoV,5.);
    float light=.41+.59*water.w;
    float depth=clamp(water.x+(a.a-.5)*.182,0.,2.21);
    vec2 refractUV=vWorld.xz*.487+tilt*(.063+.173*depth);
    float path=depth/max(.46,NoV);
    if(bedTrace>.5 && dist<29. && eye.y>.0 && NoV>.067){
      vec3 ray=refract(-eye,normal,.75019);
      float vertical=max(.35,-ray.y);
      vec2 stepXZ=ray.xz/vertical;
      float h=clamp(water.x,.002,2.61);
      float first=bedDepth(vWorld.xz+stepXZ*h);
      float t=clamp(h*h/max(.02,2.*h-first),0.,min(2.61,h+.74));
      float s=bedDepth(vWorld.xz+stepXZ*t);
      t=mix(t,s,.55);
      float w=(1.-smoothstep(15.,29.,dist))*smoothstep(.067,.247,NoV)*smoothstep(.0,.167,h);
      refractUV=mix(refractUV,(vWorld.xz+stepXZ*t)*.487,w);
      path=mix(path,t/vertical,w);
    }
    vec3 rock=texture(pigments,vec3(refractUV,6.)).rgb;
    float veins=smoothstep(.68,.939,a.b*.51+b.b*.32+l.b*.29);
    vec3 bed=(rock+.036)*vec3(1.7,2.472,1.832);
    bed*=1.+veins*water.w*1.86*(1.-rain);
    float facets=.54+.327*(b.a+a.b)+.113*l.g;
    vec3 absorb=exp(-path*vec3(1.927,.863,.881));
    vec3 teal=mix(vec3(.012,.102,.128),vec3(.027,.268,.224),.723*l.a+.213*a.b);
    vec3 col=(bed*absorb+teal*(1.-absorb))*facets*light;
    vec3 env=mix(fogTint*.77,vec3(.114,.281,.437),smoothstep(.014,.52,mirror.y));
    if(fresnel>.052 && mirror.y>.0 && weight<.96){
      vec2 sky=vec2(atan(mirror.x,mirror.z)*.159154943-.159154943*atan(sun.x,sun.z)+.61+time*.000141,
                    max(.519,.512+asin(clamp(mirror.y,-1.,1.))*.318309886));
      vec3 horizon=textureLod(skyWater,sky,3.).rgb;
      env=mix(env,horizon*vec3(.73,.971,1.033),.654*smoothstep(.052,.239,fresnel)*smoothstep(.0,.15,mirror.y)*(1.-weight));
    }
    float sparkle=max(.0,dot(sun,mirror));
    float shimmer=pow(sparkle,711.)*3.17+.267*pow(sparkle,57.);
    env=mix(env,vec3(.294,.357,.38),rain);
    col=mix(col,env,.045+.872*fresnel);
    col*=mix(vec3(.108,.178,.263),vec3(1.),lightAmt)*(1.-.372*rain);
    col+=dusk*(.046+.451*fresnel)*vec3(.843,.412,.158);
    if(weight>.001){
       vec4 q=refVP*vec4(vWorld,1.);
       vec2 xy=.5+.5*q.xy/max(.001,q.w);
       vec2 drift=tilt*vec2(.018,.047)*(1.73-.89*NoV)*refScale;
       vec2 uv=xy+drift;
       vec2 mask=smoothstep(vec2(.0),vec2(.066),min(uv,1.-uv));
       vec3 reflected=texture2D(reflection,clamp(uv,vec2(.001),vec2(.999))).rgb;
       float amount=(1.-smoothstep(.08,.45,abs(vWorld.y-reflectY)))*weight*mask.x*mask.y;
       col=mix(col,reflected*vec3(.811,.923,.954),(.145+.71*fresnel+.154*(1.-NoV))*amount);
    }
    col+=vec3(1.,.893,.656)*shimmer*lightAmt*(1.-rain)*water.w;
    float coast=(1.-smoothstep(.0,.216,depth+.21*(b.b-.361)))*smoothstep(.336,.683,l.a*.43+a.z*.57);
    float wake=crossing*smoothstep(.47,.96,swell)*smoothstep(.23,.56,b.b);
    float rapid=max(.0,water.z*1.417+(a.b-.5)*.561+(b.a-.5)*.82+(l.a-.5)*.425-.284);
    float foam=clamp(.714*coast+.738*wake+smoothstep(.12,.96,rapid),0.,1.);
    vec3 white=vec3(.697,.799,.836)*(.394+a.z*.529+b.b*.323+l.b*.253);
    white*=mix(.171,.984,lightAmt)*(1.-.331*rain)*(.35+.65*light);
    return mix(col,white,foam);
  }
  void main(){
    vec3 eye=cameraPosition-vWorld;
    float dist=length(eye);
    eye/=max(.001,dist);
    vec3 col=pool(eye,time*(1.+rain*.53),dist);
    col+=vec3(.441,.654,.811)*lightning;
    col=mix(fogTint,col,exp(-fogDist*fogDist*dist*dist));
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }
`;

// One tap in the packed wave spectrum supplies the normal, foam and
// translucency. A few probes at the vertices replace the mirror pass.
function quickRiverMaterial(original) {
  return new T.ShaderMaterial({
    uniforms: original.uniforms,
    side: T.DoubleSide,
    defines: { FAST_WATER: 1 },
    vertexShader: streamVertex,
    fragmentShader: `
      varying vec3 vWorld;
      varying vec4 water;
      varying vec2 stream;
      varying vec2 bank;
      uniform sampler2D waves;
      uniform float time,lightAmt,rain,dusk,lightning,fogDist;
      uniform vec3 sun,fogTint;
      void main(){
        vec4 phase=texture2D(waves,stream*vec2(.157,.108)+vec2(.021,time*(.124+.116*rain)),-.461);
        vec3 eye=cameraPosition-vWorld;
        float d2=max(.0001,dot(eye,eye));
        vec3 n=normalize(vec3((phase.rg-.5)*(.213+.16*rain),1.).xzy);
        vec3 ray=reflect(-eye*inversesqrt(d2),n);
        float k=clamp(1.-abs(dot(n,eye))*inversesqrt(d2),0.,1.);
        vec3 teal=mix(vec3(.017,.105,.126),vec3(.056,.274,.275),phase.g);
        vec3 bed=mix(teal,vec3(.226,.327,.247),water.y*phase.a);
        vec3 c=bed*(.42+.58*water.w);
        float gleam=max(.0,dot(sun,ray));
        gleam*=gleam;gleam*=gleam;gleam*=gleam;gleam*=gleam;
        vec3 reflection=mix(fogTint,vec3(.123,.322,.54),smoothstep(.0,.52,ray.y));
        float reflected=clamp(max(bank.x,bank.y)+.493*(phase.a-.5),0.,1.);
        vec3 shore=mix(vec3(.106,.163,.178),vec3(.036,.092,.073),max(.0,bank.y-bank.x));
        reflection=mix(reflection,shore*(.571+phase.b),reflected*.897);
        float fresnel=.112+.788*k*k*k*k;
        c=mix(c,reflection,fresnel);
        c+=vec3(1.,.832,.512)*gleam*gleam*gleam*water.w*(.21+.75*phase.a)*(1.-rain);
        float foam=smoothstep(.627,1.236,water.z+.422*phase.b+.163*phase.a);
        foam+=.474*smoothstep(.72,.95,phase.b)*smoothstep(.7,1.,water.y);
        c=mix(c,vec3(.714,.79,.818),min(1.,foam));
        c*=mix(vec3(.111,.19,.263),vec3(1.),lightAmt)*(1.-rain*.33);
        c+=dusk*vec3(.786,.393,.158)*(.047+.471*fresnel)+lightning*.621;
        gl_FragColor=vec4(sqrt(mix(fogTint,c,exp(-fogDist*fogDist*d2))),1.);
      }`,
  });
}
// Local billows of spray break up the contact between moving sheets and pools.
// The camera-facing vertices stay entirely on the GPU even during storms.
function coldMist(root, marks, scale = { value: 1 }) {
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      marks.flatMap((a) => a.slice(0, 3)),
      3
    )
  );
  geo.setAttribute(
    'seed',
    new T.Float32BufferAttribute(
      marks.map((a) => a[3]),
      1
    )
  );
  const mat = new T.ShaderMaterial({
    uniforms: {
      mistScale: scale,
      clock: climate.time,
      day: climate.light,
      wind: climate.wind,
      waterNoise: { value: rapids },
      lightning: climate.flash,
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
       attribute float seed;
       varying float age,key,distanceAtten;
       uniform float clock,wind,mistScale;
       void main(){
         age=fract(seed+clock*(.486+seed*.342));
         float angle=seed*431.3;
         key=seed;
         vec3 pos=position;
         pos.xz+=age*vec2(cos(angle)*1.64+wind*.526,sin(angle)*1.94);
         pos.y+=.083+age*(2.7+seed*1.26)-age*age*2.08;
         vec4 v=modelViewMatrix*vec4(pos,1.);
         distanceAtten=smoothstep(.164,1.41,-v.z)*(1.-smoothstep(102.,196.,-v.z));
         gl_Position=projectionMatrix*v;
         gl_PointSize=clamp((483.+496.*age+1167.*seed)*projectionMatrix[1][1]*mistScale/max(.18,-v.z),1.,min(289.,314.*mistScale));
         if(distanceAtten<.01){gl_PointSize=1.;gl_Position=vec4(2.,2.,2.,1.);}
       }
    `,
    fragmentShader: `
       varying float age,key,distanceAtten;
       uniform float day,wind,clock,lightning;
       uniform sampler2D waterNoise;
       void main(){
         vec2 p=gl_PointCoord-.5;
         float strength=1.-smoothstep(.0,.49,length(p));
         float n=texture2D(waterNoise,p*.49+vec2(key*5.-clock*.026,age*.287)).a;
         strength*=smoothstep(.082,.791,n)*sin(3.14159*age)*distanceAtten;
         vec3 tint=mix(vec3(.046,.121,.186),vec3(.672,.773,.81),day);
         gl_FragColor=vec4(tint+lightning*.661,strength*.029);
         #include <colorspace_fragment>
       }
    `,
  });
  const cloud = new T.Points(geo, mat);
  root.add(cloud);
  return cloud;
}
