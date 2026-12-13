'use strict';
// All six bridge crowns follow the play surface to the millimetre. The
// diagonal roads need the full four openings of the central causeway.
class Causeway {
  constructor(w) {
    this.world = w;
    this.p = [];
    this.rgb = [];
    this.tile = [];
    this.map = [];
    this.index = [];
    this.r = rng(19471);
  }
  slab(x, z, u, v, stone = false, brook = false, center = 0) {
    const r = this.r;
    const hue = stone
      ? ['#8c8378', '#756e61', '#837768', '#6e665e', '#89847c'][floor(r() * 5)]
      : ['#966339', '#754f31', '#95643f', '#8d6039', '#815d3b'][floor(r() * 5)];
    const color = new T.Color(hue);
    const taper = stone ? 0.026 : 0.009;
    const seed = r(),
      offset = r() * 3.4;
    const pts = [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ];
    const corners = (inset, drop, shade) => {
      const ids = [];
      for (const [a, b] of pts) {
        const i = this.p.length / 3;
        ids.push(i);
        const edge = inset * (0.644 + 0.663 * r());
        const X = x + a * (u / 2 - edge),
          Z = z + b * (v / 2 - edge);
        const Y = (brook ? brookDeck(X) : mainDeck(Z)) - 0.0017 + 0.004 * (seed - 0.5) - drop;
        this.p.push(X, Y, Z);
        const dark = shade * (0.773 + 0.352 * seed + 0.122 * r());
        this.rgb.push(color.r * dark, color.g * dark, color.b * dark);
        this.tile.push(+stone, brook ? Z + 48 : X - center, seed);
        if (stone) this.map.push((X + offset) * 0.422, (Z - seed) * 0.482);
        else this.map.push((brook ? Z : X) * 0.18 + offset, (brook ? X : Z) * 0.283 + seed);
      }
      return ids;
    };
    const rim = (a, b) => {
      for (let i = 0; i < 4; i++) {
        const k = (i + 1) % 4;
        this.index.push(a[i], b[i], b[k], a[i], b[k], a[k]);
      }
    };
    const top = corners(taper, 0, 1),
      lip = corners(0.002, taper * 0.796, 0.734);
    this.index.push(top[0], top[1], top[2], top[0], top[2], top[3]);
    rim(top, lip);
    rim(lip, corners(0, 0.092, 0.19));
  }
  all(parent) {
    const g = sculptBase(this.p, this.index);
    g.userData.shared = false;
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3));
    g.setAttribute('roadTile', new T.Float32BufferAttribute(this.tile, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.map, 2));
    const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.841, side: T.DoubleSide });
    m.userData.dispose = true;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, {
        pigments,
        fineNormal: reliefMap,
        paintDetail,
        waterFilm: climate.wet,
        sediment: { value: grain() },
      });
      s.vertexShader =
        'attribute vec3 roadTile;varying vec3 slab,site;varying vec2 slate;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nslab=roadTile;site=position;slate=uv;'
        );
      s.fragmentShader =
        swatchGLSL +
        'varying vec3 slab,site;varying vec2 slate;uniform sampler2D sediment;uniform float waterFilm;\n' +
        s.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
         #include <color_fragment>
         vec2 p=site.xz;
         bool paved=slab.x>.5;
         vec3 stain=texture2D(sediment,p*.233).rgb;
         float edge=paved?max(abs(p.x)-4.53,abs(p.y)-7.6):abs(slab.y)-1.06;
         float rim=smoothstep(.18,1.36,edge+stain.r-.32);
         float layer=paved?5.:.0;
         vec3 palette=albedo(slate,layer);
         vec3 detail=facet(slate,layer);
         float luma=dot(palette,vec3(.242,.685,.073));
         float grit=texture2D(sediment,p*.82).g;
         float rock=texture(pigments,vec3(slate*.493,9.)).r;
         float grain=clamp((luma+.01)*(paved?7.322:5.912),.18,2.118);
         vec3 aged=diffuseColor.rgb*(.166+.812*grain)*(.36+stain.r*.68+grit*.462);
         aged+=palette*.133;
         float moss=rim*smoothstep(.27,.578,stain.y+rock*.326);
         aged=mix(aged,vec3(.093,.113,.054)*(.266+1.36*stain.z),moss*.824);
         float road=1.-smoothstep(.02,.168,abs(abs(slab.y)-.867+stain.g*.116));
         float marks=.0;
         if(paved){
            // Brass ends of two old trade routes and a compass of
            // eight chased leaves around the bell at their junction.
            float r=length(p);
            float a=atan(p.x,p.y);
            float scale=clamp(fwidth(r),.004,.077);
            float nest=abs(fract(a*1.2732395+.5)-.5);
            float leaf=abs(nest-.213*sin(3.14159*clamp((r-.244)/1.438,.0,1.)));
            float line=min(min(abs(r-1.782),abs(r-1.913)),abs(r-.256));
            float laurel=(1.-smoothstep(.016,.036+scale,leaf))*smoothstep(.22,.31,r)*(1.-smoothstep(1.55,1.71,r));
            float rim=1.-smoothstep(.012,.034+scale,line);
            float dotline=abs(abs(p.x)-3.171);
            marks=max(max(rim,laurel),1.-smoothstep(.016,.041+scale,dotline));
            marks*=smoothstep(.183,.512,grit+stain.g*.316);
            aged=mix(aged,vec3(.523,.316,.096)*(.354+grit*1.09),marks);
         }
         float wet=waterFilm*(.68+.296*stain.g);
         float puddle=wet*smoothstep(.431,.686,stain.r+grit*.062);
         diffuseColor.rgb=max(vec3(.005),aged)*(1.-wet*.381)*(.979-.188*road);
         detail.xy*=.861*(1.-puddle*.84);
        `
          )
          .replace(
            '#include <normal_fragment_maps>',
            `
          #include <normal_fragment_maps>
          normal=mappedNormal(normal,slate,detail,-vViewPosition);
        `
          )
          .replace(
            '#include <metalnessmap_fragment>',
            `
          #include <metalnessmap_fragment>
          metalnessFactor=.413*marks;
        `
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
          #include <roughnessmap_fragment>
          roughnessFactor=clamp(.853-.442*marks-wet*.357-puddle*.26,.19,.916);
        `
          );
    };
    const surface = new T.Mesh(g, m);
    surface.name = 'Переправы';
    surface.receiveShadow = true;
    parent.add(surface);
    this.world.paving = surface;
  }
}
function bridgeLamp(w, g, x, y, z) {
  const lamp = group(g, x, y, z);
  const gold = '#bd8140',
    iron = '#30282a';
  clad(cyl(lamp, iron, 0, 0.058, 0, 0.163, 0.241, 0.131, 8), inlay.beam);
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2;
    clad(
      rod(
        lamp,
        iron,
        [0.182 * sin(a), 0.061, 0.182 * cos(a)],
        [0.223 * sin(a), 0.676, 0.223 * cos(a)],
        0.022
      ),
      inlay.beam
    );
  }
  cyl(lamp, gold, 0, 0.117, 0, 0.211, 0.221, 0.047, 8);
  clad(cyl(lamp, iron, 0, 0.725, 0, 0.048, 0.331, 0.259, 8), inlay.beam);
  cyl(lamp, gold, 0, 0.586, 0, 0.331, 0.33, 0.046, 8);
  rock(lamp, gold, 0, 0.876, 0, 0.067, 0.101, 0.067);
  beacon(w, w.root, x, y + 0.112, z, 0.619);
  (w.bridgeLamps ??= []).push({ x, y: y + 0.337, z });
}
function royalCrossing(world, g, deck) {
  const stone = '#827968',
    dark = '#5b544e',
    pale = '#a19886',
    band = '#af824d';
  for (let j = 0; j < 27; j++) {
    const d = 18.72 / 27,
      z = -9.36 + (j + 0.5) * d;
    let x = -6.53;
    for (let i = 0; i < 20 && x < 6.525; i++) {
      const w = x === -6.53 && j % 2 ? 0.602 : 1.136 + (deck.r() - 0.5) * 0.629;
      const end = x + w > 5.978 ? 6.53 : x + w;
      deck.slab((x + end) * 0.5, z, end - x - 0.012, d - 0.011, true);
      x = end;
    }
    clad(box(g, '#372f2a', 0, mainDeck(z) - 0.198, z, 13.061, 0.264, d + 0.002), inlay.sandstone);
  }
  for (const s of [-1, 1]) {
    const x = s * 6.394;
    const pier = (dx, y, z, w, h, d, c = stone) => clad(box(g, c, dx, y, z, w, h, d), inlay.sandstone);
    for (let j = -1; j <= 1; j++) {
      const z = j * 3.075,
        y = mainDeck(z);
      const face = abs(j) > 0.5;
      pier(x, -0.716, z, 0.901, 2.7, 0.836, dark);
      pier(x, y + 0.406, z, 0.478, 0.884, 0.62, stone);
      pier(x, y + 0.151, z, 0.583, 0.139, 0.713, pale);
      pier(x, y + 0.922, z, 0.641, 0.182, 0.799, pale);
      pier(x, y + 1.033, z, 0.536, 0.051, 0.669, dark);
      cyl(g, band, x, y + 0.773, z, 0.346, 0.34, 0.048, 8);
      if (face) bridgeLamp(world, g, x, y + 1.066, z);
      else {
        const ring = group(g, x, y + 1.103, z);
        rock(ring, '#8a704d', 0, 0.137, 0, 0.191, 0.271, 0.191, 1);
        rock(ring, band, 0, 0.392, 0, 0.076, 0.154, 0.076);
      }
      if (j > 0) continue;
      pier(x, y + 0.109, z + 1.54, 0.381, 0.244, 2.776, dark);
      pier(x, y + 0.871, z + 1.54, 0.409, 0.136, 2.736, pale);
      pier(x, y + 0.763, z + 1.54, 0.276, 0.092, 2.632, dark);
      for (let i = 0; i < 5; i++) {
        const dz = z + 0.521 + i * 0.508;
        const a = clad(cyl(g, stone, x, y + 0.471, dz, 0.123, 0.113, 0.514, 8), inlay.sandstone);
        a.scale.z *= 0.781;
        for (const t of [-1, 1]) pier(x, y + 0.479 + 0.202 * t, dz, 0.312, 0.104, 0.311);
      }
    }
    // Cutwater piers outside the navigation channel. No invisible lip
    // between the curved paving and any of the four diagonal paths.
    for (let j of [-1, 1]) {
      if (s === 1) pier(0, -0.826, 5.45 * j, 13.131, 2.09, 1.036, dark);
      for (let k = 0; k < 5; k++) {
        const u = j * (0.574 + 1.179 * k),
          height = mainDeck(u);
        pier(s * 6.48, height - 0.427, u, 0.326, 0.722, 1.169, k % 2 ? dark : stone);
        pier(s * 6.481, height - 0.127, u, 0.423, 0.166, 1.167, pale);
      }
    }
    world.block(x, 0, 0.137, 3.34, 1.64, 'rail');
  }
}

function woodCrossing(world, g, deck, x, u) {
  const oak = '#7b4c30',
    beam = '#4f382a',
    iron = '#302b26';
  for (let j = 0; j < 54; j++) {
    const w = 18.72 / 54,
      z = -9.36 + (j + 0.5) * w;
    if (deck.r() < 0.473) {
      const seam = u * (deck.r() - 0.5);
      for (let sign of [-1, 1]) {
        const end = x + sign * u,
          middle = x + seam;
        deck.slab((end + middle) * 0.5, z, abs(end - middle) - 0.021, w - 0.009, false, false, x);
      }
    } else deck.slab(x, z, 2 * u - 0.017, w - 0.006, false, false, x);
    clad(box(g, beam, x, mainDeck(z) - 0.133, z, u * 1.989, 0.166, w + 0.007), inlay.wood);
    if (j % 2 === 1)
      for (let side of [-1, 1]) {
        const nail = clad(
          cyl(g, iron, x + side * (u - 0.497), mainDeck(z) + 0.001, z, 0.022, 0.026, 0.012, 5),
          inlay.beam
        );
        nail.rotation.x = 0.005 * z;
      }
  }
  for (const s of [-1, 1]) {
    const d = x + s * (u - 0.084);
    world.block(d, 0, 0.116, 8.26, 1.64, 'rail');
    for (let j = -3; j <= 3; j++) {
      const z = j * 2.659,
        y = mainDeck(z);
      const post = group(g, d, y, z);
      clad(box(post, beam, 0, -0.622, 0, 0.212, 3.324, 0.242), inlay.beam);
      if (j === 2 || j === -2) clad(box(g, beam, d, -0.443, z, 0.554, 1.654, 0.572), inlay.beam);
      for (const y of [0.081, 0.717, 0.959]) {
        clad(box(post, iron, 0, y, 0, 0.238, 0.072, 0.26), inlay.beam);
        cyl(post, '#9c7e54', 0, y + 0.044, 0, 0.162, 0.162, 0.017, 8);
      }
      clad(cyl(post, '#624327', 0, 1.061, 0, 0.113, 0.159, 0.111, 8), inlay.wood);
      if (j < 3) {
        const next = z + 2.659;
        const dy = mainDeck(next);
        clad(rod(g, oak, [d, y + 0.857, z], [d, dy + 0.857, next], 0.082, 0.083, 6), inlay.wood);
        const rope = [];
        for (let i = 0; i <= 6; i++) {
          const t = i / 6;
          rope.push([d, mix(y, dy, t) + 0.608 - 0.356 * 4 * t * (1 - t), z + t * 2.659]);
        }
        line3(g, '#8e6c46', rope, 0.025, 4);
        clad(rod(g, beam, [d, y - 0.186, z], [d, dy - 0.186, next], 0.173, 0.167, 6), inlay.wood);
        clad(rod(g, beam, [d, y - 0.236, z], [d, dy - 1.18, next], 0.136, 0.116, 6), inlay.wood);
      }
    }
    clad(box(g, oak, x, -0.626, s * 6.661, 2 * u, 1.854, 0.461), inlay.sandstone);
  }
}
function riverScene(world) {
  const deck = new Causeway(world);
  // Let the normal frustum test reject the ironwork of each span,
  // particularly in the shadow and water reflection passes.
  for (const x of [-81, -48, 0, 48, 81, null]) {
    const g = group(world.root);
    if (x == null) passOverBrook(g, world, deck);
    else if (x === 0) royalCrossing(world, g, deck);
    else woodCrossing(world, g, deck, x, abs(x) === 81 ? 2.24 : 2.387);
    const structure = bakeCraft(g, 'wharf');
    structure.name = x == null ? 'Подвесной переход' : x ? 'Трактовый мост' : 'Каменная переправа';
  }
  deck.all(world.root);
  return riverSheets(world.root, world.stones);
}
