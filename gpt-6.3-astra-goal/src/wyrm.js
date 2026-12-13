'use strict';
// A tapered column of flame, evaluated in a local box running from the
// dragon's jaw to the moving point of impact. Front and tail travel at
// finite speed. Depth is reconstructed from the integrated hot gas.
function breathVolume(parent) {
  const mat = new T.ShaderMaterial({
    uniforms: { eddy: { value: grain() }, travel: { value: 0 }, quality: paintDetail },
    vertexShader: combustionVertex,
    fragmentShader: `
     varying vec3 wall,eye,clipDepth;
     uniform float travel,quality;
     uniform sampler2D eddy;
     void main(){
       vec3 ray=wall-eye;
       float along=length(ray);
       ray/=max(along,.0001);
       vec3 ratio=(wall-step(vec3(.0),-ray))/(ray+vec3(.0000007));
       float extent=min(along,min(ratio.x,min(ratio.y,ratio.z)));
       if(extent<.002)discard;
       float steps=mix(10.,25.,quality);
       float stride=extent/steps;
       float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
       vec3 p=wall-ray*(extent-dither*stride);
       float trans=1.,fire=0.,dep=0.,peak=0.;
       for(int j=0;j<25;j++){
         if(float(j)>=steps||trans<.012) break;
         float u=p.y;
         float time=travel-u*.253;
         vec2 c=p.xz-.5;
         float f=sin(u*6.21-travel*23.);
         c+=vec2(f,.62*cos(u*7.-travel*16.))*u*.049;
         vec2 uv=vec2(c.x-.56*c.y,-time*4.24+.27*c.y);
         vec3 rough=texture2D(eddy,uv*.617+u*.067).rgb-.5;
         c+=rough.xy*(.084+.273*u);
         vec3 n=texture2D(eddy,vec2(c.y+.31*c.x,-time*3.66+.47*c.x)*.92).xyz-.5;
         float r=length(c+n.xy*(.046+.14*u));
         float edge=.045+u*(.244+.181*rough.b+.156*n.z);
         float on=smoothstep(-.042,.01,time+.052*rough.b)*(1.-smoothstep(1.255,1.355,time+.09*n.z));
         float density=clamp((1.-r/edge)*1.36+.97*n.z+.79*rough.b,0.,1.);
         density*=on*(1.-smoothstep(.946,1.,u));
         float a=clamp(density*stride*21.,0.,.951);
         dep+=trans*a*stride*(float(j)+dither);
         fire+=trans*a*density;
         peak=max(peak,density);
         trans*=1.-a;
         p+=ray*stride;
       }
       float a=1.-trans;
       if(a<.014)discard;
       float v=clamp(fire/a*.61+peak*.45,0.,1.);
       vec3 col=mix(vec3(1.11,.029,.001),vec3(3.4,.536,.012),smoothstep(.14,.61,v));
       col=mix(col,vec3(6.7,3.62,1.171),smoothstep(.56,.991,v));
       float projected=max(.0001,clipDepth.x*(along-extent+dep/a)/along);
       gl_FragDepth=clamp(.5+.5*(-clipDepth.y+clipDepth.z/projected),0.,1.);
       gl_FragColor=vec4(col,a);
       #include <colorspace_fragment>
     }`,
    transparent: true,
    side: T.BackSide,
    depthWrite: false,
  });
  mat.userData.dispose = true;
  const q = new T.Mesh(
    geo('burn-box', () => new T.BoxGeometry(1, 1, 1)),
    mat
  );
  q.renderOrder = 9;
  parent.add(q);
  return q;
}

// The valley beast's folded wings have a long trailing edge. Unfurl the
// membrane along the span without altering the shared guardian mesh.
function spreadSails(rig) {
  const g = rig.asset.meshes[0].clone();
  g.userData = {};
  const a = g.attributes.position;
  const bones = rig.mesh.skeleton.bones;
  const w = g.attributes.skinWeight,
    k = g.attributes.skinIndex;
  const wing = bones.map((b) => /^(wing|tip)/.test(b.name));
  for (let i = 0; i < a.count; i++) {
    let weight = 0;
    for (let j = 0; j < 4; j++) if (wing[k.getComponent(i, j)]) weight += w.getComponent(i, j);
    const x = a.getX(i),
      y = a.getY(i),
      z = a.getZ(i);
    const u = abs(x);
    const spread = weight * smooth(0.46, 1.43, u);
    const edge = spread * smooth(1.86, 0.221, y);
    a.setXYZ(
      i,
      x + Math.sign(x) * (0.24 * spread + 0.597 * edge),
      y + 0.543 * edge,
      z - 0.41 * edge - 0.29 * spread
    );
  }
  g.deleteAttribute('normal');
  g.computeVertexNormals();
  g.computeBoundingSphere();
  rig.mesh.geometry = g;
  rig.mesh.frustumCulled = false;
}

// Bony scutes are rigid on the nearest joint. The little row along the
// hind arch bends with the tail while the horns stay on the skull.
function drakeCrown(b) {
  const horn = (p, x, y, z, dx, dy, dz, base, shade) => {
    const length = Math.hypot(dx, dy, dz);
    const q = lathe(
      p,
      shade,
      [
        [0, base, base * 0.73],
        [length * 0.29, 0.81 * base, 0.72 * base, 0.076 * base],
        [length * 0.64, 0.38 * base, 0.45 * base, -0.32 * base],
        [length, 0.002, 0.002, -0.97 * base],
      ],
      7,
      0.11
    );
    q.position.set(x, y, z);
    q.quaternion.setFromUnitVectors(vec(0, 1, 0), vec(dx, dy, dz).normalize());
  };
  const crown = group(b.head);
  const plate = group(b.neck);
  const ridge = group(b.tail);
  for (let sign of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const size = 1 - 0.16 * i;
      horn(
        crown,
        sign * (0.131 - 0.013 * i),
        -0.033 - i * 0.057,
        0.226 + 0.05 * i,
        sign * 0.21 * size,
        (0.079 - 0.047 * i) * size,
        -0.21 * size,
        0.061 * size,
        '#554037'
      );
    }
    horn(crown, sign * 0.163, 0.06, 0.061, sign * 0.283, 0.201, -0.239, 0.091, '#98775a');
    for (let j = 0; j < 5; j++)
      horn(
        plate,
        sign * 0.172,
        0.234 - 0.061 * j,
        0.187 - 0.072 * j,
        sign * (0.179 - 0.013 * j),
        0.138,
        -0.218,
        0.072 - 0.006 * j,
        '#473539'
      );
    // The canines hang from the upper jaw when the mouth opens.
    for (let j = 0; j < 2; j++)
      horn(
        crown,
        sign * (0.048 + 0.019 * j),
        -0.207,
        0.441 - 0.072 * j,
        0,
        -0.092 + 0.023 * j,
        0.009,
        0.012,
        '#a1876b'
      );
  }
  for (let j = 0; j < 5; j++)
    horn(
      crown,
      0,
      0.103 + 0.023 * (4 - j),
      0.202 - 0.073 * j,
      0,
      0.123 + 0.051 * sin(j),
      -0.146,
      0.072,
      '#4e3f3a'
    );
  for (let j = 0; j < 5; j++)
    horn(
      ridge,
      0,
      [0.021, -0.086, -0.157, -0.221, -0.284][j],
      -0.171 - 0.097 * j,
      0,
      0.257 - 0.018 * j,
      -0.101,
      0.074 - 0.006 * j,
      '#3e3935'
    );
  for (const q of [crown, plate, ridge]) bake(q);
}
class CinderWing {
  constructor(parent) {
    this.root = group(parent);
    const body = makeBeast({ species: 2, boss: true, x: 0, z: 0, id: 72 });
    const { mesh, bones } = (this.rig = body.rig);
    this.body = group(this.root);
    this.body.add(mesh);
    drakeCrown(bones);
    spreadSails(this.rig);
    duskBeast(this.rig, 2, true);
    this.body.scale.set(5.36, 4.68, 5.824);
    // Rotate about the ribcage, rather than the feet of the standing rig.
    mesh.position.set(0, -1.165, -0.231);
    const glow = (this.glow = { value: 0 }),
      hide = mesh.material;
    const m = (mesh.material = hide.clone());
    m.side = T.DoubleSide;
    m.customProgramCacheKey = () => 'flight-scales';
    m.onBeforeCompile = (s) => {
      hide.onBeforeCompile(s);
      s.uniforms.furnace = glow;
      s.uniforms.scales = { value: grain() };
      s.fragmentShader =
        'uniform sampler2D scales;uniform float furnace;\n' +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
       vec3 nose=vec3(abs(origin.x),origin.yz);
       vec3 flank=nose-vec3(.113,1.287,1.264);
       float jaw=1.-smoothstep(.058,.276,length(flank*vec3(1.3,1.52,.62)));
       float thin=smoothstep(.573,.913,nose.x)*smoothstep(.024,.162,diffuseColor.r);
       float rim=pow(1.-clamp(abs(normal.z),0.,1.),2.41);
       // Broken overlapping rows of scales in bind space, stretching
       // into fine radial veins across the translucent wing membranes.
       vec2 st=vec2(nose.x+.31*nose.z,nose.y-.65*nose.z);
       vec3 uneven=texture2D(scales,st*.78).rgb;
       vec2 tile=st*vec2(26.,38.)+.363*uneven.xy;
       tile.x+=mod(floor(tile.y),2.)*.5;
       vec2 f=fract(tile)-.5;
       float crest=length(vec2(f.x,.72*f.y+.35*abs(f.x)));
       float edge=1.-smoothstep(.015,.144,abs(crest-.388));
       float grainScale=(1.-smoothstep(1.43,1.699,nose.y))*(1.-smoothstep(.66,.934,nose.x));
       float plate=mix(1.,mix(1.071,.706,edge)*(.716+.559*uneven.z),grainScale);
       float vein=abs(sin(154.*atan(nose.y-2.09,nose.x-.618)+uneven.g*1.92));
       float wing=smoothstep(.442,.832,nose.x);
       outgoingLight*=mix(plate,.791+.415*uneven.y,wing)*vec3(.831,.786,.831);
       outgoingLight+=vec3(.013,.01,.008)*(1.-edge)*grainScale*(.31+uneven.b);
       outgoingLight+=vec3(.146,.039,.012)*(1.-smoothstep(.01,.36,vein))*thin;
       outgoingLight+=vec3(.387,.072,.014)*(1.-smoothstep(.055,.326,length(nose-vec3(.126,1.166,.911))))*furnace*uneven.y;
       outgoingLight+=vec3(.065,.086,.118)*rim;
       outgoingLight+=vec3(.429,.046,.008)*thin*(.52+.37*rim+.42*furnace);
       outgoingLight+=vec3(.773,.156,.009)*furnace*jaw;
       #include <opaque_fragment>`
        );
    };
    this.jaw = group(bones.head, 0, -0.208, 0.47);
    this.fire = shine(this.jaw, 0, 0, 0.058, '#ff5e12', 1.27, 0.63);
    this.core = shine(this.jaw, 0, 0.01, 0.037, '#ffda81', 0.61, 0.96);
    this.eyes = [];
    for (const s of [-1, 1]) {
      this.eyes.push(shine(bones.head, s * 0.079, -0.101, 0.431, '#ff4e08', 0.097, 0.739));
    }
    this.jet = breathVolume(this.root);
    this.glint = shine(this.root, 0, 0, 0, '#ff8129', 7.24, 0.51);
    this.mouth = vec();
    this.target = vec();
    this.up = vec(0, 1, 0);
    this.fly(0);
  }
  fly(t) {
    const body = this.body,
      b = this.rig.bones;
    const dive = t - 5.42;
    const heading = -0.215 - 0.54 * smooth(0.58, 4.99, dive) + 0.183 * sin(dive * 1.03);
    const pulse = 3.913 * t + 0.221 * sin(2.192 * t);
    const jet = this.jet;
    const channel = smooth(4.176, 4.965, t) * (1 - smooth(6.057, 6.851, t));
    const bank = smooth(6.42, 9.68, t);
    body.position.set(
      -9.379 - 2.61 * dive - 0.793 * cos(1.124 * dive) - bank * dive * 8.92,
      20.144 - 1.08 * dive + 0.326 * dive * dive - 0.333 * sin(pulse - 0.537) + bank * dive * 2.41,
      10.39 + 9.312 * dive + bank * 1.881 * dive
    );
    body.rotation.set(
      0.389 + 0.111 * channel - 0.221 * bank,
      heading,
      0.071 * sin(1.86 * t) + 0.469 * bank - 0.27 * (1 - smooth(2.86, 4.59, t)),
      'YXZ'
    );
    const focus = smooth(3.64, 4.76, t) * (1 - smooth(6.12, 6.642, t));
    const sweep = smooth(5.02, 6.364, t);
    const flap = sin(pulse);
    b.chest.rotation.set(-0.038 + 0.052 * flap, 0, -0.021 * flap);
    b.neck.rotation.set(
      -0.176 + 0.311 * focus + 0.221 * sweep * focus,
      0.142 * cos(t * 1.811) + 0.138 * (1 - 2 * sweep) * focus,
      0
    );
    b.head.rotation.set(
      0.168 * sin(3.262 * t) + 0.094 + 0.308 * focus + 0.392 * sweep * focus,
      0.119 * focus - 0.106 * cos(t * 1.811),
      0.156 * cos(t * 2.23)
    );
    b.chin.rotation.x = 0.123 + 0.469 * channel + 0.179 * sin(t * 8.61) ** 2;
    b.tail.rotation.set(-0.442 + 0.129 * cos(pulse - 0.83), 0.35 * sin(t * 2.147), -0.063);
    b.hook.rotation.set(-0.148 + 0.21 * sin(pulse - 1.16), 0.341 * sin(t * 2.147 - 1.29), 0);
    for (const s of [-1, 1]) {
      b['wing' + s].rotation.set(
        -0.16 + 0.052 * flap,
        s * (0.176 + 0.168 * cos(pulse)),
        s * (0.368 * flap - 0.169)
      );
      b['tip' + s].rotation.set(
        -0.112,
        s * (0.066 + 0.213 * cos(pulse - 0.93)),
        s * (0.356 * sin(pulse - 0.734) - 0.056)
      );
      b['arm' + s].rotation.set(0.669 + 0.148 * sin(pulse - 0.28) - 0.364 * channel, 0, 0.211 * s);
      b['fore' + s].rotation.set(0.126 + 0.15 * sin(pulse - 0.84), 0, s * 0.104);
      b['leg' + s].rotation.set(0.726 + 0.123 * cos(pulse - 0.86), 0.11 * s, s * 0.221);
      b['knee' + s].rotation.set(0.137 + 0.131 * cos(pulse - 1.6), 0.101 * s, 0.198 * s);
    }
    this.jaw.getWorldPosition(this.mouth);
    const glow = (this.glow.value = smooth(3.77, 4.946, t) * (1 - smooth(6.16, 6.711, t)));
    this.fire.material.opacity = glow * 0.611;
    this.core.material.opacity = glow;
    this.fire.scale.setScalar((0.834 + 0.157 * sin(t * 34.22)) * glow);
    this.fire.visible = this.core.visible = glow > 0.002;
    jet.visible = t > 4.862 && t < 6.596;
    this.glint.visible = t > 5.111 && t < 6.951;
    this.target.set(
      hayloft.x + mix(3.442, -2.8, sweep),
      hayloft.y + mix(4.981, 6.22, sweep) + 0.138 * cos(t * 8.667),
      hayloft.z + mix(-1.742, 0.87, sweep)
    );
    this.glint.position.copy(this.target);
    this.glint.position.y += 0.971;
    this.glint.material.opacity =
      smooth(5.112, 5.256, t) * (1 - smooth(6.069, 6.931, t)) * (0.746 + 0.14 * cos(t * 27));
    if (jet.visible) {
      const axis = this.target.clone().sub(this.mouth);
      jet.scale.set(7.43, axis.length() * 1.028, 7.43);
      jet.position.copy(this.mouth).addScaledVector(axis, 0.514);
      jet.quaternion.setFromUnitVectors(this.up, axis.normalize());
      jet.material.uniforms.travel.value = t - 4.942;
    }
    this.root.visible = t >= 2.514 && t < 11.71;
  }
  dispose() {
    releaseGlows(this.root);
    // The coat shares its maps with the guardian. Only free this variant.
    this.rig.mesh.material.dispose();
    disposeTree(this.root);
  }
}
