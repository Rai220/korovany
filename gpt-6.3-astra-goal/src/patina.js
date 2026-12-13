'use strict';
// A material pass in bind space. Surfaces, seams and stains stay attached
// to the moving skin. The original portrait textures remain undisturbed.
const trailCostumes = [
  'medieval-knight-character',
  'armored-skeleton-knight',
  'female-knight-in-armor',
  'fantasy-paladin-character',
  'dark-elf-warrior',
  'hooded-rogue-assassin',
  'medieval-archer-character',
  'vampire-hunter',
  'female-fantasy-warrior',
  'barbarian-warrior-character',
  'dire-wolf',
  'minotaur-creature',
  'giant-spider-monster',
  'black-dragon',
];
function trailMaterial(m, source) {
  const id = trailCostumes.indexOf(source);
  if (id < 0) return;
  const coat = m.onBeforeCompile;
  const cache = m.customProgramCacheKey() + (id < 10 ? ' marcher' : ' wild');
  m.customProgramCacheKey = () => cache;
  m.onBeforeCompile = (s, renderer) => {
    coat.call(m, s, renderer);
    Object.assign(s.uniforms, {
      kitId: { value: id },
      pigments,
      fineNormal: reliefMap,
      paintDetail,
      trailWater: climate.wet,
      millGrain: { value: grain() },
      trailSun: climate.light,
    });
    s.vertexShader =
      'varying vec3 seamP,seamN;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n seamP=position;seamN=normal;'
      );
    const header = s.fragmentShader.includes('uniform highp sampler2DArray pigments;') ? '' : swatchGLSL;
    s.fragmentShader =
      header +
      `
     varying vec3 seamP,seamN;
     uniform sampler2D millGrain;
     uniform float kitId,trailWater,trailSun;
     float seam(float x,float width,float blur){return 1.-smoothstep(width,width+max(.0006,blur),abs(x));}
     float stampSun(vec2 p){
       float r=length(p),a=atan(p.y,p.x);
       float cloud=.064+.059*pow(abs(cos(a*4.)),7.);
       float ray=1.-smoothstep(cloud-.009,cloud,r);
       float rim=seam(r-.137,.0021,.003);
       return max(rim,ray*(1.-seam(r-.041,.003,.002)));
     }
     float metalRim(float d,float r){return seam(d-r,.003,.006);}
     float trimBand(float u){return max(seam(u-.017,.009,.002),seam(u-.04,.002,.002));}
   ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 bindN=abs(normalize(seamN));
      vec2 panel=bindN.y>.786?seamP.xz:vec2(bindN.x>bindN.z?seamP.z:seamP.x,-seamP.y);
      vec2 laid=vec2(seamP.x+.459*seamP.z,seamP.y-.636*seamP.z);
      float closeWork=1.-smoothstep(4.7,18.,length(vViewPosition));
      vec3 fleck=texture2D(millGrain,laid*1.31).rgb;
      float lowMud=1.-smoothstep(.043,.326+fleck.g*.231,seamP.y);
      float grime=lowMud*smoothstep(.232,.733,fleck.b+.156*fleck.r);
      float polish=0.,linen=0.,peltWeight=0.,seal=0.;
      vec3 grainN=vec3(0.,0.,1.);
      float tone=dot(diffuseColor.rgb,vec3(.245,.681,.074));
      vec3 before=diffuseColor.rgb;
      float greyness=1.-smoothstep(.02,.22,max(before.r,max(before.b,before.g))-min(before.r,min(before.b,before.g)));
      vec3 worked=before;
      ${id < 10 ? campaignCloth : hideAndHorn}
      float dirt=grime*(.261+.361*trailWater);
      worked=mix(worked,vec3(.151,.098,.055)*(.32+fleck.g),dirt*(1.-peltWeight*.74));
      diffuseColor.rgb=max(vec3(.0015),mix(before,worked,.57+.43*closeWork));
    `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      // Fine relief and the piping reflect light independently of the cloth.
      grainN.xy*=closeWork;
      normal=mappedNormal(normal,panel,grainN,-vViewPosition);
      normal=normalize(normal+vec3(dFdx(seal),dFdy(seal),0.)*.37*closeWork);
    `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(mix(roughnessFactor,.341+fleck.g*.288,polish)+.159*linen+
        .115*peltWeight-.195*seal-trailWater*(.153+.067*peltWeight)+.141*grime,.243,.951);
    `
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
      #include <metalnessmap_fragment>
      metalnessFactor=mix(metalnessFactor,.438+.31*fleck.r,polish);
      metalnessFactor=mix(metalnessFactor,.553,seal);
      metalnessFactor*=1.-.714*max(peltWeight,linen);
    `
        )
        .replace(
          '#include <opaque_fragment>',
          `
      // Silver guard hairs and damp edges only catch grazing light.
      float fres=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.21);
      outgoingLight+=fres*vec3(.094,.121,.161)*(polish*.614+peltWeight*(.242+.619*fleck.b))*(.19+.81*trailSun);
      outgoingLight+=vec3(.04,.019,.005)*seal*trailSun;
      #include <opaque_fragment>
    `
        );
  };
}
const campaignCloth = `
    float colourCloth=1.-greyness;
    float chest=1.-smoothstep(.212,.288,abs(seamP.x-.041));
    float height=seamP.y;
    float skirt=chest*smoothstep(.312,.438,height)*(1.-smoothstep(1.392,1.463,height));
    float blue=clamp(3.61*(before.b-before.r),0.,1.);
    float redHide=smoothstep(.04,.27,before.r-before.b);
    vec3 roughSteel=albedo(panel*1.517,16.);
    vec3 wear=albedo(laid*1.946,13.);
    float flecks=dot(wear,vec3(.47,.42,.11));
    float pits=dot(roughSteel,vec3(.26,.642,.098));
    float grain=dot(albedo(panel*1.241,18.),vec3(.37,.49,.14));
    vec3 glint=mix(vec3(.316,.197,.062),vec3(.915,.616,.229),.411+.51*fleck.g);
    vec3 livery=before;
    // Sun Palace mail and the woven split tabard.
    if(kitId==0.){
      linen=skirt*smoothstep(.168,.514,tone);
      float edge=abs(seamP.x-.047);
      vec2 device=vec2(seamP.x-.047,height-1.296)*1.329;
      float front=smoothstep(-.051,.13,seamP.z);
      float cloth=linen*(.546+.454*front);
      float trim=max(trimBand(height-.397),trimBand(.199-edge));
      vec3 thread=vec3(.801,.729,.571)*(.472+grain*1.22);
      float border=max(1.-smoothstep(.039,.051,height-.405),smoothstep(.148,.158,edge));
      thread=mix(thread,vec3(.021,.053,.119),border);
      float insignia=stampSun(device)*front;
      thread=mix(thread,vec3(.01,.033,.092),insignia);
      seal=clamp(trim+metalRim(length(device),.117)*front+seam(length(device),.028,.003)*front,0.,1.)*cloth;
      livery=mix(livery,thread,cloth);
      polish=greyness*(1.-linen)*smoothstep(.014,.291,tone)*smoothstep(.137,.37,height);
      vec2 mesh=panel*vec2(87.,141.);
      mesh.x+=.5*mod(floor(mesh.y),2.);
      float link=seam(length(fract(mesh)-.5)-.356,.09,.088);
      float mail=polish*(1.-smoothstep(1.616,1.708,height))*(1.-smoothstep(.06,.18,tone));
      livery*=1.+(link-.483)*mail*.633*(1.-smoothstep(2.5,5.,length(vViewPosition)));
    }else if(kitId==1.){
      polish=greyness*(1.-redHide*.72);
      float point=length(vec2((seamP.z-.113)*.927,height-1.10));
      float panelMask=smoothstep(.435,.524,seamP.x)*smoothstep(.69,.801,height)*(1.-smoothstep(1.397,1.46,height));
      float bosses=.42+.58*max(0.,sin(atan(height-1.1,seamP.z-.113)*16.));
      seal=panelMask*max(metalRim(point,.226)*bosses,metalRim(point,.095)*.83);
      float cape=smoothstep(.211,.542,-seamP.z)*smoothstep(.131,.369,height);
      linen=max(cape,redHide);
      livery+=vec3(.017,.021,.027)*greyness+cape*vec3(.037,.004,.002);
    }else if(kitId==2.||kitId==3.||kitId==4.||kitId==8.){
      polish=clamp((greyness+blue*.6+redHide*.51)*smoothstep(.013,.34,tone),0.,1.);
      float legBand=trimBand(height-.156)*smoothstep(.132,.27,abs(seamP.x));
      seal=legBand*polish*(kitId==3.?.321:.726);
      if(kitId==3.)livery+=redHide*vec3(.133,.071,.016);
      if(kitId==8.)linen=redHide*(1.-smoothstep(1.43,1.529,height));
    }else{
      float head=smoothstep(1.336,1.491,height);
      float skin=kitId==9.?smoothstep(.837,1.241,height):head;
      if(kitId==6.){
        float leaf=smoothstep(.005,.048,before.g-before.r);
        vec2 brooch=vec2(seamP.x,height-1.249);
        float ribbon=seam(brooch.x-.81*brooch.y+.024,.029,.004);
        float trim=trimBand(height-.35);
        float ornate=max(trim,stampSun((brooch+vec2(.127,.008))*1.816));
        seal=leaf*ornate;
        livery=mix(livery,vec3(.083,.034,.014),ribbon*leaf*skirt);
        livery+=leaf*vec3(.014,.031,.01);
      }
      linen=(1.-skin)*.82;
      livery+=vec3(.042,.033,.022)*fleck.g*linen;
      polish=(1.-linen)*greyness*.252;
    }
    float scaleGrain=clamp(.708+grain*.933+fleck.r*.179,.676,1.41);
    vec3 weave=mix(livery,livery*scaleGrain,linen);
    vec3 metal=livery*vec3(.893,.937,.97)*(.619+pits*.66+flecks*.47);
    metal+=roughSteel*vec3(.035,.042,.057);
    float groove=1.-smoothstep(.06,.12,abs(sin(128.*laid.y+fleck.g*4.)));
    metal*=1.-.082*groove*closeWork;
    worked=mix(weave,metal,polish);
    worked=mix(worked,glint*(.697+.94*pits),seal);
    grainN=mix(facet(panel*1.571,16.),facet(panel*1.241,18.),linen);
    grainN.xy*=.085+.162*linen+.203*polish;
`;

const hideAndHorn = `
    float neckLine=seamP.y;
    float lightSide=smoothstep(.114,.924,seamN.y);
    float ridge=abs(seamP.x);
    float strand=texture2D(millGrain,vec2(laid.x*8.13,laid.y*.864+.26*fleck.r)).g;
    if(kitId==10.||kitId==11.){
      float wolf=1.-step(10.5,kitId);
      float bristle=smoothstep(.047,.267,tone);
      float muscle=step(10.5,kitId)*smoothstep(1.14,1.427,neckLine)*(1.-smoothstep(1.82,2.107,neckLine));
      float horn=(1.-wolf)*smoothstep(2.124,2.375,neckLine)*smoothstep(.169,.428,ridge);
      float lap=1.-smoothstep(.571,.952,neckLine);
      float pelt=1.-smoothstep(.043,.247,tone);
      peltWeight=clamp((.54+.46*pelt)*(1.-.92*horn)*(1.-bristle*.414),0.,1.);
      float down=smoothstep(.04,.177,seamP.z);
      float strandLight=.013+.103*strand*strand+.024*fleck.g;
      vec3 hair=wolf>.5?vec3(.653,.697,.817):vec3(.567,.478,.396);
      vec3 baseHair=before*mix(vec3(1.),vec3(.94,.932,.973),wolf);
      baseHair+=hair*strandLight*peltWeight*(.24+.81*lightSide+.217*down);
      baseHair*=.631+strand*.593+fleck.r*.262;
      baseHair=mix(baseHair,baseHair*vec3(1.17,.991,.872),muscle);
      float tip=clamp((ridge-.17)*1.27,0.,1.);
      vec3 ivory=mix(vec3(.138,.074,.052),vec3(.811,.666,.431),tip);
      float lines=sin(ridge*153.+neckLine*96.+fleck.b*3.3);
      worked=mix(baseHair,mix(before,ivory*(.832+.117*lines+.246*fleck.y),.56),horn);
      if(wolf<.5){
         float leather=smoothstep(.928,1.044,neckLine)*(1.-smoothstep(1.129,1.273,neckLine))*(1.-smoothstep(.406,.693,ridge));
         worked+=vec3(.118,.046,.009)*leather*fleck.r;
      }
      polish=horn*.24;
      grainN=facet(panel*vec2(4.33,.682),19.);
      grainN.xy*=.38*peltWeight+.12;
    }else{
      float chitin=1.-step(12.5,kitId);
      float hot=smoothstep(.036,.29,before.r-before.g);
      vec2 scales=panel*vec2(16.,24.)+fleck.xy*.331;
      scales.x+=mod(floor(scales.y),2.)*.5;
      vec2 bead=fract(scales)-.5;
      float scale=1.-smoothstep(.268,.476,length(bead*vec2(1.,.81)));
      float armour=.329+.296*scale;
      vec3 shell=mix(vec3(.031,.039,.056),vec3(.08,.044,.03),chitin);
      worked=before*(.847+.442*scale)+shell*(.43+.79*fleck.r)*armour;
      worked+=vec3(.131,.018,.006)*hot*fleck.g;
      polish=clamp(.213+chitin*.515-.296*hot,0.,1.);
      grainN=facet(panel*1.67,19.);
      grainN.xy*=.32;
      grainN.xy+=bead*scale*.32;
    }
`;
