'use strict';
// Iva's old grip and the head of the staff had different skin weights.
// Both now share the hand joint. The silver branches meet a cut crystal.
function herbalStaff(p, bones) {
  const holder = group(bones['wrist-1']);
  const hub = group(holder, -0.01748, 0.304, 0.238);
  const gold = '#d5a85c',
    copper = '#915428',
    dark = '#302016',
    glove = '#573925';
  const iv = p.id === 16;
  const body = group(hub);
  const wood = iv ? '#473126' : '#593c24';
  clad(
    lathe(
      body,
      wood,
      [
        [-1.193, 0.011, 0.011],
        [-1.154, 0.023, 0.023],
        [-0.561, 0.018, 0.018],
        [-0.173, 0.021, 0.02],
        [0.147, 0.02, 0.022],
        [0.206, 0.018, 0.018],
        [0.267, 0.025, 0.026],
        [0.309, 0.021, 0.021],
        [0.349, 0.031, 0.027],
        [0.426, 0.015, 0.018],
      ],
      12
    ),
    dye.hide
  );
  const bind = (y, r, h, c, finish = dye.gilt) => clad(cyl(body, c, 0, y, 0, r, r, h, 18), finish);
  bind(-1.156, 0.024, 0.063, copper);
  bind(-0.007, 0.023, 0.428, dark, dye.hide);
  for (let i = -6; i <= 6; i++) {
    const grip = bind(i * 0.027, 0.024, 0.021, i % 2 ? '#664032' : '#53311f', dye.hide);
    grip.rotation.x = 0.279;
  }
  for (const y of [-0.214, -0.184, 0.179, 0.193, 0.291, 0.319, 0.35]) {
    bind(y, 0.026, 0.008, copper);
    bind(y - 0.006, 0.027, 0.004, gold);
  }
  for (let i = 0; i < 4; i++) {
    const path = [],
      goldWire = [];
    for (let j = 0; j <= 19; j++) {
      const t = j / 19;
      const a = i * PI * 0.5 + (i % 2 ? 1 : -1) * (0.06 + 1.37 * sin(t * PI));
      const dist = 0.021 + 0.042 * sin(t * PI * 0.917);
      const x = sin(a),
        z = cos(a);
      path.push([dist * x, 0.306 + t * 0.271, dist * z]);
      goldWire.push([(dist + 0.008) * x, 0.306 + t * 0.271, (dist + 0.008) * z]);
    }
    line3(
      body,
      i % 2 ? copper : '#61402a',
      path,
      path.map((_, j) => 0.009 - 0.000381 * j),
      6
    );
    line3(
      body,
      gold,
      goldWire,
      goldWire.map((_, j) => 0.0028 - j * 0.000131),
      4
    );
    const start = path[2];
    const leaf = group(body, ...start);
    leaf.rotation.set(-0.134, i * PI * 0.5, -0.311);
    clad(rock(leaf, gold, 0, 0.026, 0, 0.007, 0.036, 0.004, 1), dye.gilt);
    clad(rod(leaf, dark, [0, -0.01, 0.002], [0, 0.061, 0.004], 0.001), dye.hide);
  }
  const C = group(body, 0, -0.012, 0);
  // A high cuff and four bent joints curl over the grip. A separate
  // thumb closes on the inside. The upper wrist disappears inside the sleeve.
  for (const [x, y, z, w, h, d] of [
    [0.003, -0.013, -0.096, 0.052, 0.053, 0.068],
    [-0.008, 0.002, -0.052, 0.049, 0.058, 0.042],
    [-0.032, 0.011, -0.008, 0.022, 0.049, 0.039],
  ]) {
    clad(rock(C, glove, x, y, z, w, h, d, 2), dye.hide);
  }
  const cuff = clad(cyl(C, '#443325', 0.011, -0.009, -0.147, 0.059, 0.063, 0.095, 16), dye.hide);
  cuff.rotation.x = PI * 0.5;
  for (const z of [-0.196, -0.111]) {
    const stripe = clad(cyl(C, gold, 0.011, -0.009, z, 0.062, 0.062, 0.006, 18), dye.gilt);
    stripe.rotation.x = PI * 0.5;
  }
  for (let i = 0; i < 4; i++) {
    const finger = group(C, 0, 0.041 - i * 0.024, 0.017);
    finger.rotation.z = -0.071 - i * 0.032;
    const length = 1 - 0.067 * i;
    const shade = i % 2 ? '#64412a' : '#6e4933';
    for (const [x, y, z, w, h, d, phi] of [
      [-0.036, 0, 0.001, 0.014, 0.012, 0.021, 0.069],
      [-0.018, 0.001, 0.016, 0.023, 0.011, 0.013, -0.226],
      [0.012, 0.002, 0.015, 0.018 * length, 0.011, 0.013, 0.456],
      [0.025, 0.004, 0.001, 0.012, 0.011, 0.014, -0.12],
    ]) {
      const joint = rock(finger, shade, x, y, z, w, h, d, 1);
      joint.rotation.y = phi;
      clad(joint, dye.hide);
    }
    if (i === 1) clad(rock(finger, gold, -0.008, 0.001, 0.029, 0.005, 0.012, 0.002, 1), dye.gilt);
  }
  const thumb = group(C, 0.038, 0.028, -0.021);
  thumb.rotation.x = -0.433;
  clad(rock(thumb, '#6b4229', 0, 0, 0, 0.018, 0.035, 0.028, 1), dye.hide);
  const last = clad(rock(thumb, glove, -0.003, 0.033, 0.026, 0.015, 0.028, 0.016, 1), dye.hide);
  last.rotation.z = 0.574;
  const trim = tailored(body, dye.hide);
  trim.geometry.userData.shared = true;
  const jewel = new T.Mesh(
    geo('spring-jewel', () => new T.OctahedronGeometry(1, 1)),
    new T.MeshStandardMaterial({
      roughness: 0.14,
      metalness: 0.398,
      flatShading: true,
      color: iv ? '#208776' : '#21649a',
      emissive: iv ? '#0d4c42' : '#0c3448',
      emissiveIntensity: 0.62,
    })
  );
  jewel.material.onBeforeCompile = (shader) => {
    shader.uniforms.flecks = { value: grain() };
    shader.uniforms.glimmer = climate.time;
    shader.vertexShader =
      'varying vec3 facets;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfacets=position;');
    shader.fragmentShader =
      'varying vec3 facets; uniform float glimmer; uniform sampler2D flecks;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
       vec3 cut=texture2D(flecks,facets.xy*.792+vec2(.018,-.022)*glimmer).rgb;
       float r=1.-smoothstep(.032,.956,length(facets.xy));
       float disk=.22+.859*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
       float point=smoothstep(.33,.981,dot(normal,vec3(-.632,.721,.227)));
       outgoingLight*=.12+.821*cut.r;
       outgoingLight+=vec3(.136,.486,.421)*(.513+cut.b)*(r+disk)+vec3(.881,.86,.631)*point;
       #include <opaque_fragment>
    `
      );
  };
  jewel.name = 'Живой камень';
  jewel.scale.set(0.033, 0.092, 0.031);
  jewel.position.set(0, 0.465, 0);
  hub.add(jewel);
  return holder;
}
