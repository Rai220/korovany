// Общая «атмосфера»: одни и те же формулы дымки, цвета и облачных теней во всех материалах.
// Всё считается внутри обычных шейдеров, без дополнительных проходов, поэтому работает и на телефоне.
import { THREE } from './core.js';
const C = THREE.ShaderChunk, V3 = THREE.Vector3;
export const AIR = { uSunD: { value: new V3(0, 1, 0) }, uSunG: { value: new THREE.Color() }, uMist: { value: 0 }, uMistC: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uCloud: { value: 0 }, uTm: { value: 0 }, uWet: { value: 0 } };
export const air = s => Object.assign(s.uniforms, AIR);
// материалы без собственной настройки получают атмосферу сами
THREE.Material.prototype.onBeforeCompile = function (s) { if (s.uniforms) Object.assign(s.uniforms, AIR); };
C.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying vec3 vFogW;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\nvFogDepth=length(mvPosition.xyz); vFogW=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;\n#endif';
C.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogW; uniform float fogNear,fogFar; uniform vec3 uSunD,uSunG,uMistC; uniform float uMist;\n#endif';
C.fog_fragment = `#ifdef USE_FOG
  { vec3 fd=vFogW/max(vFogDepth,.001); float sg=max(dot(fd,uSunD),0.); float s2=sg*sg; vec3 fc=fogColor+uSunG*(s2*s2*sg*.34+s2*.05);
    float ff=1.-exp(-max(vFogDepth-fogNear,0.)*2.6/fogFar); ff=max(ff*.93,smoothstep(fogFar*.72,fogFar,vFogDepth));
    float wy=cameraPosition.y+vFogW.y; float mi=uMist*exp(-max(wy-6.,0.)*.055)*(1.-exp(-vFogDepth*.011)); 
    gl_FragColor.rgb=mix(gl_FragColor.rgb,fc,ff); gl_FragColor.rgb=mix(gl_FragColor.rgb,uMistC+uSunG*s2*.16,clamp(mi,0.,.85)); }
#endif`;
// цвет: AgX, но сочнее, с тёплым светом и холодной тенью
C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) { vec3 c=AgXToneMapping(color); float l=dot(c,vec3(.2126,.7152,.0722));
  c=max(mix(vec3(l),c,1.32),0.); c*=mix(vec3(.93,.985,1.09),vec3(1.045,1.005,.94),smoothstep(.02,.5,l)); c=mix(c,c*c*(3.-2.*c),.28); return clamp(c,0.,1.); }`);
// без постобработки (телефон) дымка должна ложиться до тональной кривой, иначе дали белеют
for (const k in THREE.ShaderLib) { const L = THREE.ShaderLib[k], F = '#include <fog_fragment>', M = '#include <tonemapping_fragment>'; if (L.fragmentShader?.includes(F) && L.fragmentShader.indexOf(M) < L.fragmentShader.indexOf(F)) L.fragmentShader = L.fragmentShader.replace(F, '').replace(M, F + '\n' + M); }
/** GLSL: пятна света и тени от облаков, xz — мировые координаты. */
export const CLOUD = `uniform float uCloud,uTm; float ch(vec2 p){return fract(sin(dot(p,vec2(12.989,78.233)))*43758.5);} float cn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ch(i),ch(i+vec2(1,0)),f.x),mix(ch(i+vec2(0,1)),ch(i+vec2(1,1)),f.x),f.y);}
float cloudSh(vec2 p){vec2 q=p*.0085+vec2(uTm*.012,uTm*.005); float n=cn(q)*.65+cn(q*2.3+5.)*.35; return 1.-uCloud*smoothstep(.42,.68,n);}\n`;
