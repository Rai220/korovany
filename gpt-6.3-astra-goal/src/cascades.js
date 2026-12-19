'use strict';
// Distance down each jet is parameterised by flight time. A crest moves a
// short way along the top of the pool, leaves the rock lip, then accelerates
// under gravity. Flow noise travels with that crest rather than along a wall.
const cataractVertex = `
 attribute vec4 current;
 attribute vec4 chute;
 varying vec3 worldPos;
 varying vec4 flow;
 varying vec4 jet;
 uniform float time,wind,rain;
 void main(){
   float age=current.z;
   float stream=current.x;
   float u=current.w;
   float phase=age-time;
   float id=chute.w;
   float noise=sin(stream*4.53+id+phase*8.912)+.35*cos(stream*11.782-id*.684+phase*13.627);
   float detail=sin(stream*19.45+phase*23.4+id*.873);
   float swell=.536*noise+.227*detail;
   float ripples=smoothstep(.0,.76,u);
   vec3 pos=position;
   vec2 axis=chute.xy,crossing=vec2(-axis.y,axis.x);
   pos.xz+=axis*((.023+.095*ripples)*swell+.047*u*sin(phase*3.77+id));
   pos.xz+=crossing*wind*(.013+.093*u)*sin(id+phase*3.178+stream*.736);
   pos.y+=(.029+.044*u)*noise+.021*detail*ripples;
   float shatter=smoothstep(.29,1.,u);
   pos.xz+=crossing*shatter*(swell*.116+.114*detail);
   pos.xz+=axis*.194*swell*shatter;
   pos.x+=wind*.086*u*u;
   worldPos=pos;
   jet=chute;
   flow=current;
   gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
 }
`;
const cataractFragment = `
 varying vec3 worldPos;
 varying vec4 flow;
 varying vec4 jet;
 uniform vec3 sun,fogTint;
 uniform sampler2D waves,brush;
 uniform float time,rain,wind,lightAmt,dusk,lightning,fogDist,waterDetail;
 void main(){
   float u=flow.w;
   float age=flow.z;
   float k=flow.y;
   float seed=jet.w;
   float veil=jet.z;
   vec3 E=cameraPosition-worldPos;
   float dist=length(E);E/=max(dist,.01);
   vec2 p=vec2(flow.x*.231+seed, (age-time)*.274);
   vec4 curls=texture2D(waves,p*vec2(.463,.486)+vec2(seed,0.));
   vec2 drift=(curls.ga-.5)*vec2(.121,.087)*(.461+u);
   vec4 a=texture2D(waves,p+drift*.67);
   vec4 b=texture2D(waves,p*vec2(2.127,1.84)+drift+a.gr*.038);
   vec4 c=a;
   float rock=curls.r;
   float lanes=curls.g;
   if(waterDetail>.0) {
     c=texture2D(waves,p*vec2(5.181,3.721)+b.rg*.055+drift*1.57);
     rock=texture2D(brush,vec2(flow.x*.29+seed*.72,age*.0191-time*.00918)).r;
     lanes=texture2D(waves,vec2(flow.x*.3233+seed,(age-time)*.0367)).a;
   }
   float ribbon=(a.a-.5)*.64+(b.a-.5)*.412+(c.a-.5)*.203+(rock-.5)*.737;
   float edge=1.-abs(k*2.-1.);
   float waviness=curls.a*.49+a.a*.28+b.b*.21+c.b*.09;
   float spray=smoothstep(.34,.99,u);
   float clean=smoothstep(.012,.231,u);
   float pattern=.55*curls.b+.41*b.a+.17*c.a;
   float froth=smoothstep(.297,1.088,.039+ribbon+.459*b.b+.292*c.b+u*.249
                       -.36*(1.-clean)+.172*veil+.29*pattern);
   froth=clamp(froth+.321*(lanes-.46),.02,1.);
   float crest=pow(1.-smoothstep(.0,.16,u),2.);
   float thickness=edge*.759+(waviness-.514)*.677+.208*ribbon
     +.394*(1.-clean)-.127*spray-.094*veil;
   thickness+=(b.b+c.a-1.)*.428*smoothstep(.04,.612,u)+.39*(lanes-.463)-veil*.247;
   float split=smoothstep(.083,.81,u);
   float cover=smoothstep(-.247,.328,thickness-.183*split);
   cover*=mix(1.,smoothstep(.25,.651,pattern+edge*.219),split*(.36+.59*veil));
   if(cover<.032)discard;
   vec3 across=vec3(-jet.y,0.,jet.x);
   vec3 forward=vec3(jet.x,0.,jet.y);
   vec3 N=normalize(mix(vec3(.0,1.,.0),forward,smoothstep(-.036,.28,u))
       +across*((a.r-.5)*1.419+(b.g-.5)*.666)+vec3(.0,(b.r-.5)*.52,.0));
   float key=max(.0,dot(sun,N));
   float back=max(0.,dot(-sun,E)); back*=back*back;
   float edgeLight=max(0.,1.-abs(dot(N,E))); edgeLight*=edgeLight*edgeLight;
   float spec=pow(max(.0,dot(reflect(-E,N),sun)),74.);
   vec3 river=vec3(.014,.093,.116);
   vec3 glass=vec3(.071,.337,.346);
   vec3 azure=mix(river,glass,.213+.604*curls.a+.19*edgeLight);
   vec3 white=mix(vec3(.435,.681,.716),vec3(.918,.958,1.),.887*b.b+.297*a.b);
   vec3 hue=mix(azure,white,pow(froth,.891)*(.69+.31*clean));
   hue=mix(hue,glass,crest*.41);
   hue*=.502+.242*a.a+.308*c.b+.098*b.a+.211*curls.b;
   hue*=.514+.336*key+.191*back+.174*(1.-smoothstep(.51,.98,u));
   hue+=vec3(.076,.106,.127)*edgeLight+vec3(.95,.898,.774)*spec*(.46+.878*crest);
   hue+=vec3(.113,.143,.157)*smoothstep(.779,.986,u)*(.436+c.b);
   hue=mix(hue,hue*vec3(1.231,.781,.553),dusk*.52);
   hue*=mix(vec3(.086,.174,.256),vec3(1.),lightAmt)*(1.-rain*.268);
   hue+=lightning*vec3(.42,.563,.674);
   float air=exp(-fogDist*fogDist*dist*dist);
   // Thin spray scatters the warm rim of a low sun through the jets.
   hue+=vec3(.32,.227,.122)*back*cover*(.29+.71*spray)*lightAmt*(1.-rain);
   hue=mix(fogTint,hue,air);
   float breakup=1.-smoothstep(.692,1.103,u);
   float opacity=(.577+.476*froth)*cover*mix(1.,.541,veil);
   opacity*=mix(.836+.164*breakup,breakup,veil);
   opacity*=1.-.257*smoothstep(.31,.942,u);
   opacity*=1.-smoothstep(.938,1.,u+ribbon*.033);
   hue+=(vec3(.139,.171,.189)*clean+vec3(.139)*smoothstep(.33,.926,u))*lightAmt*(1.-.37*rain)*air;
   gl_FragColor=vec4(hue,clamp(opacity,.0,1.));
   #include <colorspace_fragment>
 }
`;
const washVertex = `
 attribute vec4 spout;
 varying vec2 point;
 varying vec4 bed;
 uniform float time;
 uniform sampler2D waves;
 void main(){
   bed=spout;
   point=uv;
   float speed=time*(1.849+spout.z*.118);
   float w=length(uv*vec2(1.,1.37));
   float inside=1.-smoothstep(.031,.73,w);
   float bubble=texture2D(waves,uv*.74+vec2(-speed*.08,spout.z+speed*.107)).b;
   float ring=sin(w*22.8-speed*3.7+3.58*bubble)*.5+.5;
   vec3 p=position;
   p.y+=inside*spout.y*(.064+.287*bubble+.136*ring);
   p.y+=.07*ring*(1.-smoothstep(.44,.98,w));
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }
`;
const washFragment = `
 varying vec2 point;
 varying vec4 bed;
 uniform sampler2D waves;
 uniform float time,lightAmt,dusk,rain,lightning;
 void main(){
   vec2 v=point;
   float r=length(v*vec2(1.,.79));
   vec2 move=v/max(.01,r);
   vec2 p=v*bed.x*.168+bed.z;
   vec4 swell=texture2D(waves,p*.681-move*time*.065+time*.018);
   vec2 uv=p+(.031+.056*r)*swell.rg;
   vec4 boil=texture2D(waves,uv*1.97-move*time*.178-vec2(.0,time*.041));
   vec4 bubbles=texture2D(waves,uv*3.68-move*time*.246+boil.gr*.078);
   float rim=r+.224*(swell.a-.5)+.104*(boil.a-.5);
   float arc=sin(rim*26.-time*(5.62+.884*bed.z));
   float foam=.791*boil.b+.447*bubbles.b+.248*swell.a+.479*(1.-rim);
   float cover=(1.-smoothstep(.37,1.06,rim))*smoothstep(.608,1.243,foam+.096*arc);
   float line=smoothstep(.72,1.,arc)*smoothstep(.358,.764,bubbles.a);
   float alpha=min(.882,cover+.651*line*(1.-smoothstep(.613,.921,rim)));
   if(alpha<.013)discard;
   vec3 N=normalize(cross(vec3(dFdx(v),.007),vec3(dFdy(v),.007)));
   vec3 hue=mix(vec3(.116,.309,.332),vec3(.782,.907,.922),smoothstep(.67,1.186,foam+.164*line));
   hue*=.553+.513*bubbles.a+.257*abs(N.z)+.22*line;
   hue*=mix(.112,.931,lightAmt)*(1.-.291*rain)+.67*lightning;
   hue+=vec3(.097,.017,.0)*dusk;
   gl_FragColor=vec4(hue,alpha);
   #include <colorspace_fragment>
 }
`;
const spumeVertex = `
 attribute vec4 spout;
 attribute vec4 spray;
 varying vec4 coord;
 uniform float time,rain,wind,mistScale;
 void main(){
   float type=spout.w;
   float seed=spray.w;
   float u=fract(spray.z+time/max(.18,spout.z));
   float t=spout.z*u;
   vec3 p=position;
   p.xz+=spout.xy*t;
   if(type<.5){
     // Drops flying away from a jet, the same gravitational law as the sheet.
     p.y-=4.905*t*t;
     p.x+=.147*wind*t*t;
   }else if(type<1.5){
     p.y+=spray.x*t-4.905*t*t;
   }else{
     p.y+=t*spray.x*(1.-.27*u);
     p.x+=wind*t*.414;
   }
   vec4 eye=modelViewMatrix*vec4(p,1.);
   float d=max(.02,-eye.z);
   float lift=type>1.5?.476+u:1.;
   float size=spray.y*lift*projectionMatrix[1][1]*687.*mistScale/d;
   gl_Position=projectionMatrix*eye;
   gl_PointSize=clamp(size,.69,min(247.,266.*mistScale));
   coord=vec4(u,seed,type,(1.-smoothstep(41.,78.,d))*smoothstep(.23,1.9,d)*smoothstep(.31,1.36,size));
   if(coord.w<.001){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;}
 }
`;
const spumeFragment = `
 uniform sampler2D waves;
 uniform float lightAmt,time,rain,lightning,dusk;
 varying vec4 coord;
 void main(){
   vec2 p=gl_PointCoord*2.-1.;
   float u=coord.x,q=coord.y,kind=coord.z;
   float mist=step(1.5,kind),drop=1.-step(.5,kind);
   vec2 ofs=p*vec2(1.+drop*.921,1.);
   float r=dot(ofs,ofs);
   if(r>1.)discard;
   float alpha=(1.-smoothstep(.0,1.,r))*coord.w;
   float air=sin(u*3.14159265);
   vec3 ice=vec3(.673,.823,.888);
   if(mist>.5){
     vec2 uv=.193*p+vec2(q*3.198-.114*u,u*.051);
     float smoke=texture2D(waves,uv).a*.619+.38*texture2D(waves,p*.472+uv).b;
     alpha*=.095*smoothstep(.27,.76,smoke)*air;
   }else{
     alpha*=mix(.869,.496,drop)*smoothstep(.0,.212,air);
     ice+=.641*(1.-r);
   }
   vec3 hue=ice*mix(vec3(.089,.139,.232),vec3(1.),lightAmt)*(1.-rain*.31);
   hue+=vec3(.133,.041,.014)*dusk+vec3(.426,.48,.58)*lightning;
   gl_FragColor=vec4(hue,alpha);
   #include <colorspace_fragment>
 }
`;

function fallsMaterials(uniforms) {
  const make = (vertexShader, fragmentShader, depthWrite = false) => {
    const m = new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite,
      side: T.DoubleSide,
    });
    m.forceSinglePass = true;
    m.userData.dispose = true;
    return m;
  };
  return {
    spray: make(spumeVertex, spumeFragment),
    pool: make(washVertex, washFragment),
    sheets: make(cataractVertex, cataractFragment, false),
  };
}
function fallsChannel(parent, spec, d, H, materials, number) {
  const { x, z, width, dx, dz, falls } = spec;
  const base = tiers(d, falls);
  const half = width(d + 1) + 0.58;
  const Fx = dz * Math.sign(x(d) - x(d + 1)),
    Fz = dx * Math.sign(z(d) - z(d + 1));
  const r = rng(5121 + number * 373);
  const life = sqrt((2 * (H + 0.16)) / 9.81);
  const origin = vec(x(d + 1), base, z(d + 1));
  const stage = group(parent),
    rockwork = group(stage);
  stage.name = 'Каскад ' + number;
  const flow = [],
    chute = [],
    surfacePoints = [],
    ids = [],
    middle = [],
    small = [];
  const wash = [],
    washUV = [],
    washData = [],
    washIdx = [],
    washHalf = [],
    washFar = [];
  const droplets = [],
    spray = [],
    billows = [];
  const offset = (x(d) - x(d + 1)) * dx + (z(d) - z(d + 1)) * dz;
  const pt = (side, y, go) => {
    const v = side + offset * smooth(0, 2.2, go);
    return [origin.x + dx * v + Fx * go, origin.y + y, origin.z + dz * v + Fz * go];
  };
  function spout(pos, across, forward, up, period, size, kind) {
    droplets.push(...pos);
    spray.push(dx * across + Fx * forward, dz * across + Fz * forward, period, kind);
    billows.push(up, size, r(), r());
  }
  const count = clamp(Math.round(half * 0.853), 4, 9);
  const weights = Array.from({ length: count }, () => 0.34 + 1.27 * r());
  const total = weights.reduce((x, v) => x + v, 0);
  const jets = [];
  let left = -half;
  for (let i = 0; i < count; i++) {
    const width = (weights[i] * half * 2) / total;
    const center = left + width * 0.5;
    const power = (0.74 + 0.55 * r()) * (i % 3 === 1 ? 1.29 : 0.91);
    const lip = 0.247 + 0.411 * r() + 0.153 * sin(center * 1.8);
    const reach = power * (0.374 + life * 1.76);
    const bend = (r() - 0.5) * 0.73;
    const narrow = clamp(0.53 + 0.598 * r() - 0.13 * (i % 2), 0.51, 1.044);
    const seed = 2.634 * i + 0.443 * number;
    jets.push({ center, width, power, reach, bend, lip, narrow, seed });
    left += width;
  }
  // Fractured slate under the falling water, recessed from the lip.
  // Continuous ribs extend from the upper bank to below the plunge pool.
  for (let i = 0; i < jets.length; i++) {
    const { center, width: w, reach, lip, bend } = jets[i];
    const site = pt(center, H * 0.401, -0.811);
    clad(
      box(rockwork, '#3e4643', ...site, dx ? w + 0.341 : 1.81, H * 1.028 + 0.34, dz ? w + 0.341 : 1.81),
      inlay.cliff
    );
    const seam = center - w * 0.49;
    const rise = H + (0.68 * r() - 0.27);
    const size = 0.513 + 0.468 * r();
    const shelf = group(rockwork, ...pt(seam, 0, 0.098 + lip * 0.33));
    const rings = [
      [-1, size * 1.63, size * 1.38],
      [rise * 0.23, size * 0.898, size * 1.136, 0.14],
      [rise * 0.48, size * 1.06, size * 0.874, 0.087],
      [rise * 0.641, size * 0.776, size * 0.721, -0.079],
      [rise * 0.873, size * 0.675, size * 0.781, -0.031],
      [rise, size * 0.45, size * 0.461, 0.11],
    ];
    const rock = lathe(shelf, i % 2 ? '#414c43' : '#3b4442', rings, 9, 0.36 * i);
    clad(rock, inlay.cliff);
    const crown = pt(seam, H - 0.092, 0.177);
    clad(
      rockChunk(rockwork, ...crown, 0.316 + r() * 0.51, 0.134 + 0.319 * r(), 0.493 + 0.26 * r()),
      inlay.cliff
    );
    if (i === 0 || i === count - 1 || r() < 0.427) {
      const b = pt(seam, -0.19, reach + lip + 0.42);
      const size = 0.514 + 0.938 * r();
      clad(rockChunk(rockwork, ...b, size, 0.614 * size, size * 0.821), inlay.cliff);
    }
  }
  function rockChunk(p, x, y, z, a, b, c) {
    const item = rock(p, r() < 0.51 ? '#414946' : '#535448', x, y, z, a, b, c, 1);
    item.rotation.set(r() * 0.371, r() * TAU, r() * 0.416);
    return item;
  }
  const shell = bakeCraft(rockwork, 'outcrop');
  shell.castShadow = false;
  // Split each tongue into a dense inner stream and smaller, loose
  // strands. A separate launch speed gives each a different impact point.
  function ribbon(q, layer) {
    const loose = layer > 0;
    const w = loose ? q.width * (0.176 + 0.37 * r()) : q.width;
    const jet = q.center + (loose ? (layer % 2 ? 1 : -1) * q.width * (0.243 + 0.221 * r()) : 0);
    const reach = q.reach * (loose ? 0.724 + 0.893 * r() : 1);
    const curve = q.bend + (loose ? 0.687 * (r() - 0.5) : 0);
    const first = surfacePoints.length / 3;
    const across = loose ? 4 : 12,
      rows = loose ? 20 : 28;
    const rSeed = q.seed + layer * 0.18;
    for (let j = -1; j <= rows; j++)
      for (let i = 0; i <= across; i++) {
        const a = i / across;
        const u = max(0, j / rows);
        const acrossBody = jet + (a - 0.5) * w;
        const lip = q.lip + 0.13 * sin(acrossBody * 3.431 + 0.683 * rSeed);
        const turbulence =
          sin(4.773 * acrossBody + 1.71 * u + q.seed) * 0.105 +
          0.129 * sin(1.86 * acrossBody + 0.74 * u) +
          0.056 * sin(11.42 * acrossBody - 2.05 * u);
        const spread =
          1 +
          (q.narrow - 1) * smooth(0, 0.433, u) +
          0.053 * sin(u * 9 + rSeed) * u +
          0.116 * smooth(0.74, 1, u);
        const lane =
          jet +
          curve * u * u +
          (a - 0.5) * w * spread +
          u * 0.172 * sin(2.81 * u + acrossBody * 4.27) +
          u * u * 0.163 * sin(6.14 * acrossBody);
        const forward =
          j < 0 ? -1.021 : lip + reach * u * (1.092 - 0.092 * u) + turbulence * (0.336 + 1.66 * u);
        const level =
          H - (H + 0.273) * u * u + (j < 0 ? -0.108 : 0.047) + 0.063 * sin(acrossBody * 4.733 + q.seed);
        surfacePoints.push(...pt(lane, level, forward));
        flow.push(acrossBody, a, j < 0 ? -0.154 : life * u, u);
        chute.push(Fx, Fz, loose ? 1 : 0, rSeed);
        if (i && j >= 0) {
          const end = first + (j + 1) * (across + 1) + i;
          const a = end - across - 2,
            b = end - across - 1;
          ids.push(a, b, end, a, end, end - 1);
          if (!loose) middle.push(a, b, end, a, end, end - 1);
          else if (layer === 1 && i % 2 === 0 && j % 2 === 0) {
            const above = (across + 1) * (j ? 2 : 1);
            middle.push(end - above - 2, end - above, end, end - above - 2, end, end - 2);
          }
        }
        if (!loose && j >= 0 && (j === 0 || j % 4 === 0) && i > 0 && i % 2 === 0) {
          const end = first + (j + 1) * (across + 1) + i;
          const above = (across + 1) * (j ? 4 : 1);
          small.push(end - above - 2, end - above, end, end - above - 2, end, end - 2);
        }
      }
  }
  for (const q of jets) {
    const { center, width: w, power, lip, bend, reach } = q;
    ribbon(q, 0);
    ribbon(q, 1);
    ribbon(q, 2);
    if (w > 2) ribbon(q, 3);
    const strike = center + bend,
      dist = lip + reach;
    const size = 1.836 + w * 0.926;
    const head = wash.length / 3;
    const steps = 16;
    for (let j = 0; j <= steps; j++)
      for (let i = 0; i <= steps; i++) {
        const side = (i * 2) / steps - 1,
          f = (j * 2) / steps - 1;
        wash.push(...pt(strike + side * size, 0.026 + 0.009 * power, dist + f * size * 1.49 + 0.237));
        washUV.push(side, f);
        washData.push(size, power, q.seed * 0.141, 1);
        if (i && j) {
          const v = head + j * (steps + 1) + i;
          washIdx.push(v - steps - 2, v - steps - 1, v, v - steps - 2, v, v - 1);
          if (i % 2 === 0 && j % 2 === 0) {
            const line = 2 * (steps + 1);
            washHalf.push(v - line - 2, v - line, v, v - line - 2, v, v - 2);
          }
          if (i % 4 === 0 && j % 4 === 0) {
            const line = 4 * (steps + 1);
            washFar.push(v - line - 4, v - line, v, v - line - 4, v, v - 4);
          }
        }
      }
    for (let j = 0; j < 144; j++) {
      const side = (r() - 0.5) * w;
      spout(
        pt(center + side, H + 0.021, lip),
        0.32 * (r() - 0.5) + bend / life,
        (reach * (0.632 + 0.823 * r())) / life,
        0,
        life,
        0.003 + r() ** 3 * 0.026,
        0
      );
    }
    for (let j = 0; j < 206; j++) {
      const u = r() * TAU,
        s = 0.83 + 2.77 * r();
      const rise = 1.21 + 3.73 * r() * power;
      spout(
        pt(strike + w * (r() - 0.5), 0.033, dist + 0.537 * r()),
        cos(u) * s,
        0.737 + s * sin(u),
        rise,
        (2 * rise) / 9.81,
        0.009 + 0.026 * r(),
        1
      );
    }
    for (let j = 0; j < 29; j++) {
      const h = 0.629 + 1.023 * r();
      spout(
        pt(strike + (r() - 0.5) * w, 0.117, dist + 0.64 * r()),
        (r() - 0.5) * 1.083,
        0.13 + 0.96 * r(),
        h,
        1.16 + 1.34 * r(),
        1.14 + r() * 2.14,
        2
      );
    }
  }
  const geo = (v, k, uv, ex) => {
    const q = new T.BufferGeometry();
    q.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    if (k) q.setIndex(k);
    if (uv) q.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    for (const [name, pts] of Object.entries(ex)) q.setAttribute(name, new T.Float32BufferAttribute(pts, 4));
    q.computeBoundingSphere();
    return q;
  };
  const sheets = geo(surfacePoints, ids, null, { current: flow, chute });
  const whitewash = geo(wash, washIdx, washUV, { spout: washData });
  const specks = geo(droplets, null, null, { spout: spray, spray: billows });
  specks.boundingSphere.radius += H * 0.61 + 8;
  sheets.boundingSphere.radius += 0.33;
  const falling = new T.Mesh(sheets, materials.sheets);
  const pool = new T.Mesh(whitewash, materials.pool);
  const fog = new T.Points(specks, materials.spray);
  falling.renderOrder = 1;
  pool.renderOrder = 2;
  fog.renderOrder = 3;
  stage.add(falling, pool, fog);
  const low = new T.Uint16BufferAttribute(small, 1),
    medium = new T.Uint16BufferAttribute(middle, 1),
    high = sheets.index,
    fullWash = whitewash.index,
    halfWash = new T.Uint16BufferAttribute(washHalf, 1),
    farWash = new T.Uint16BufferAttribute(washFar, 1);
  // Thin evenly across every jet and type of droplet. Truncating the
  // original buffer left most of the plunge pool entirely without spray.
  const totalSpray = specks.attributes.position.count;
  const order = new Uint16Array(totalSpray);
  let at = 0;
  for (const start of [0, 4, 2, 6, 1, 5, 3, 7]) for (let k = start; k < totalSpray; k += 8) order[at++] = k;
  specks.setIndex(new T.BufferAttribute(order, 1));
  return {
    origin,
    d,
    H,
    half,
    life,
    jets,
    falling,
    pool,
    fog,
    stage,
    shell,
    banks: [],
    update(pos) {
      const dist = origin.distanceToSquared(pos);
      const lite = lowDetail || budget.pressure;
      const full = dist < (lowDetail ? 28 : lite ? 51 : 88) ** 2;
      const close = !lite && dist < 39 * 39;
      sheets.index = !full ? low : close ? high : medium;
      whitewash.index = close ? fullWash : lowDetail || dist > 56 * 56 ? farWash : halfWash;
      detailIndex(shell.geometry, 0.463, lowDetail && !full);
      pool.visible = dist < (lowDetail ? 45 : 83) ** 2;
      fog.visible = dist < (lowDetail ? 19 : lite ? 42 : 68) ** 2;
      if (fog.visible) {
        const rate = lowDetail ? (budget.lean ? 0.125 : 0.25) : close ? 1 : 0.5;
        specks.setDrawRange(0, Math.ceil(totalSpray * rate));
      }
    },
  };
}
