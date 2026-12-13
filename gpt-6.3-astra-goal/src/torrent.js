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
  void main(){
    water=channelData;
    stream=uv;
    vec3 p=position;
    float ripple=sin(p.x*3.5+time*3.4+p.z*2.5)+.41*cos(p.z*6.2-p.x*1.6+time*2.);
    p.y+=.013*ripple*(1.+rain);
    vWorld=(modelMatrix*vec4(p,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);
  }
`;
const streamFragment = `
  varying vec3 vWorld;
  varying vec4 water;
  varying vec2 stream;
  uniform float time,lightAmt,rain,dusk,fogDist,wind,lightning;
  uniform vec3 sun,fogTint,actor;
  uniform sampler2D brush,reflection,waves;
  uniform highp sampler2DArray pigments;
  uniform mat4 refVP;
  uniform float weight,reflectY;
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
    float fresnel=.035+.965*pow(1.-NoV,4.37);
    float depth=clamp(water.x+(a.a-.5)*.182,0.,2.21);
    vec2 refractUV=vWorld.xz*.487+tilt*(.063+.173*depth);
    vec3 rock=texture(pigments,vec3(refractUV,6.)).rgb;
    vec3 bed=(rock+.036)*vec3(1.7,2.472,1.832);
    float facets=.54+.327*(b.a+a.b)+.113*l.g;
    vec3 absorb=exp(-depth*vec3(1.927,.863,.881)/max(.46,NoV));
    vec3 teal=mix(vec3(.012,.109,.128),vec3(.028,.286,.234),.723*l.a+.213*a.z);
    vec3 col=(bed*absorb+teal*(1.-absorb))*facets;
    vec3 env=mix(fogTint*.77,vec3(.114,.281,.437),smoothstep(.014,.52,mirror.y));
    float shimmer=pow(max(0.,dot(sun,mirror)),711.)*3.17+.267*pow(max(0.,dot(sun,mirror)),57.);
    env=mix(env,vec3(.294,.357,.38),rain);
    col=mix(col,env,.045+.872*fresnel);
    col*=mix(vec3(.108,.178,.263),vec3(1.),lightAmt)*(1.-.372*rain);
    col+=dusk*(.046+.451*fresnel)*vec3(.843,.412,.158);
    #ifndef FAST_WATER
    if(weight>.001){
       vec4 q=refVP*vec4(vWorld,1.);
       vec2 xy=.5+.5*q.xy/q.w;
       vec2 mask=smoothstep(vec2(.0),vec2(.063),min(xy,1.-xy));
       vec2 drift=tilt*vec2(.018,.047)*(1.73-.89*NoV);
       vec3 reflected=texture2D(reflection,clamp(xy+drift,vec2(.001),vec2(.999))).rgb;
       float amount=(1.-smoothstep(.08,.45,abs(vWorld.y-reflectY)))*weight*mask.x*mask.y;
       col=mix(col,reflected*vec3(.811,.923,.954),(.145+.71*fresnel+.154*(1.-NoV))*amount);
    }
    #endif
    col+=vec3(1.,.893,.656)*shimmer*lightAmt*(1.-rain);
    float coast=(1.-smoothstep(.0,.216,depth+.21*(b.b-.361)))*smoothstep(.336,.683,l.a*.43+a.z*.57);
    float wake=crossing*smoothstep(.47,.96,swell)*smoothstep(.23,.56,b.b);
    float rapid=max(.0,water.z*1.417+(a.b-.5)*.561+(b.a-.5)*.82+(l.a-.5)*.425-.284);
    float foam=clamp(.714*coast+.738*wake+smoothstep(.12,.96,rapid),0.,1.);
    vec3 white=vec3(.697,.799,.836)*(.394+a.z*.529+b.b*.323+l.b*.253);
    white*=mix(.171,.984,lightAmt)*(1.-.331*rain);
    return mix(col,white,foam);
  }
  void main(){
    vec3 eye=cameraPosition-vWorld;
    float dist=length(eye);
    eye/=max(.001,dist);
    vec3 col=pool(eye,time*(1.+rain*.53),dist);
    col+=vec3(.441,.654,.811)*lightning;
    col=mix(fogTint,col,exp(-pow(fogDist*dist,2.)));
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }
`;

// Local billows of spray break up the contact between moving sheets and pools.
// The camera-facing vertices stay entirely on the GPU even during storms.
function coldMist(root, marks) {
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
       uniform float clock,wind;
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
         gl_PointSize=clamp((483.+496.*age+1167.*seed)*projectionMatrix[1][1]/max(.18,-v.z),1.,316.);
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
