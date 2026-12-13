'use strict';
// Close-up surfaces for combatants. Sample the texture in bind space:
// scratches and thin gold inlay turn with each pauldron rather than
// remaining stationary as the rig moves.
function chasedIron(material, assetName) {
  if (
    ![
      'armored-skeleton-knight',
      'dark-elf-warrior',
      'fantasy-paladin-character',
      'hooded-rogue-assassin',
    ].includes(assetName)
  )
    return;
  const lord = assetName.includes('paladin');
  const dusk = assetName.includes('elf');
  material.customProgramCacheKey = () => 'chased-' + assetName;
  material.roughness = lord ? 0.614 : 0.573;
  material.metalness = lord ? 0.396 : 0.318;
  const base = material.onBeforeCompile;
  material.onBeforeCompile = (s) => {
    base(s);
    Object.assign(s.uniforms, { pigments, fineNormal: reliefMap, paintDetail });
    s.vertexShader =
      'varying vec3 plateP;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     plateP=position;
    `
      );
    s.fragmentShader =
      swatchGLSL +
      'varying vec3 plateP;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 emboss=vec2(plateP.x+.357*plateP.z,plateP.y+.56*plateP.z)*1.923;
      vec3 wire=albedo(emboss,16.);
      vec3 copper=albedo(emboss*.563,13.);
      vec3 tool=facet(emboss,16.);
      float dent=dot(wire,vec3(.319,.51,.171));
      float accent=smoothstep(.012,.194,diffuseColor.r-diffuseColor.b);
      float wash=smoothstep(.09,.721,diffuseColor.r);
      float steel=1.-accent;
      ${
        lord
          ? `
       vec3 forge=mix(vec3(.147,.195,.251),vec3(.814,.576,.269),accent);
       diffuseColor.rgb*=forge;
       diffuseColor.rgb+=vec3(.074,.053,.032)*accent*wash;
       diffuseColor.rgb+=wire*.16*steel*wash;
      `
          : dusk
            ? `
       float crown=smoothstep(1.26,1.55,plateP.y)*wash;
       diffuseColor.rgb*=mix(vec3(.773,.87,.993),vec3(.82,.851,.902),wash);
       steel*=1.-crown;
       diffuseColor.rgb+=vec3(.016,.022,.034)*(1.-wash);
      `
            : `
       diffuseColor.rgb*=vec3(1.04,1.008,.978);
       diffuseColor.rgb+=wire*vec3(.048,.076,.098)*steel;
      `
      }
      diffuseColor.rgb*=clamp(.739+dent*.938+copper.r*.538,.546,1.47);
    `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      tool.xy*=.291*steel+.041;
      normal=mappedNormal(normal,emboss,tool,-vViewPosition);
    `
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
      #include <metalnessmap_fragment>
      metalnessFactor=mix(.253,.608,clamp(.176*accent+steel*.639+dent*.67,.0,1.));
    `
        );
  };
}
const finery = new Map();
function regimental(bone, name, build) {
  if (!finery.has(name)) {
    const q = group();
    build(q);
    const m = tailored(q, dye.plate);
    m.geometry.userData.shared = true;
    finery.set(name, m);
  }
  const source = finery.get(name);
  return mesh(bone, source.geometry, source.material);
}
function visors(rig, key) {
  const b = rig.bones;
  const brass = '#cba360',
    nickel = '#998e78',
    iron = '#323742',
    shade = '#19171b';
  if (key === 'dusk')
    regimental(b.skull, 'halfMoon', (p) => {
      // Two swept cheek plates, a recessed eye slit and a silver brow.
      const rows = [
        [-0.048, 0.014, 0.074, 0.077],
        [-0.019, 0.049, 0.101, 0.071],
        [0.031, 0.079, 0.114, 0.043],
        [0.073, 0.084, 0.123, 0.037],
        [0.109, 0.089, 0.117, 0.032],
        [0.133, 0.093, 0.114, 0.029],
        [0.162, 0.097, 0.108, 0.009],
      ];
      const point = (j, u, s) => {
        const [y, w, f, d] = rows[j];
        return [w * u * s, y + u * u * (j < 4 ? 0.036 : 0.028), mix(f, d, u ** 1.474)];
      };
      for (const s of [-1, 1]) {
        for (let j = 0; j < 6; j++)
          for (let k = 0; k < 9; k++) {
            const u = k / 9,
              v = u + 1 / 9;
            const material =
              j === 3
                ? shade
                : j === 5
                  ? '#79644d'
                  : k === 0
                    ? '#777884'
                    : (j + k) % 2
                      ? '#343b43'
                      : '#373e47';
            quad(p, material, point(j, u, s), point(j, v, s), point(j + 1, v, s), point(j + 1, u, s));
          }
        for (const [j, w, col] of [
          [1, 0.0021, nickel],
          [3, 0.0025, brass],
          [4, 0.0031, brass],
          [6, 0.0027, nickel],
        ]) {
          for (let k = 0; k < 8; k++) rod(p, col, point(j, k / 8, s), point(j, (k + 1) / 8, s), w, w, 5);
        }
        for (let k = 1; k < 6; k++) {
          const a = point(3, k / 9, s),
            end = point(3, (k + 1) / 9, s);
          for (const v of [a, end]) {
            v[1] += 0.015;
            v[2] += 0.0023;
          }
          rod(p, k === 3 ? '#d8f7fb' : '#9ec5cf', a, end, 0.0029, 0.0031, 6);
        }
        for (let j = 0; j < 5; j++)
          rod(
            p,
            brass,
            [s * (0.021 + j * 0.005), 0.021 + j * 0.002, 0.107 - j * 0.004],
            [s * (0.015 + j * 0.005), -0.006 + j * 0.004, 0.101 - j * 0.005],
            0.0016,
            0.0004,
            5
          );
        rod(p, nickel, point(3, 0.939, s), [0.142 * s, 0.213, -0.075], 0.015, 0.0001, 7);
        const temple = [0.091 * s, 0.135, 0.031];
        rock(p, brass, ...temple, 0.013, 0.02, 0.014, 1);
        rock(p, '#2a676a', 0.098 * s, 0.135, 0.039, 0.009, 0.013, 0.009, 1);
      }
      rod(p, brass, [0, 0.112, 0.117], [0, 0.074, 0.129], 0.007, 0.0023, 6);
      rock(p, nickel, 0, 0.152, 0.118, 0.017, 0.036, 0.007);
      rock(p, '#457a80', 0, 0.15, 0.126, 0.01, 0.019, 0.005);
    });
  if (key === 'lord') {
    regimental(b.skull, 'royalVisor', (p) => {
      for (const s of [-1, 1]) {
        const wing = [s * 0.119, 0.147, 0.073];
        rod(p, brass, [0, 0.155, 0.114], wing, 0.007, 0.011, 8);
        rod(p, shade, [s * 0.012, 0.127, 0.111], [s * 0.078, 0.133, 0.096], 0.011, 0.007, 6);
        rod(p, '#e6924a', [s * 0.021, 0.126, 0.123], [s * 0.073, 0.131, 0.105], 0.0026, 0.0018, 6);
        for (let j = 0; j < 4; j++) {
          const x = 0.023 + j * 0.013;
          rod(
            p,
            iron,
            [s * x, 0.101, 0.109 - j * 0.005],
            [s * x, 0.058, 0.094 - j * 0.006],
            0.0027,
            0.0036,
            6
          );
        }
        rod(p, brass, [s * 0.006, 0.123, 0.112], [s * 0.007, 0.039, 0.1], 0.005, 0.004, 6);
        rock(p, brass, ...wing, 0.01, 0.013, 0.011, 1);
      }
      rock(p, '#84542e', 0, 0.166, 0.111, 0.017, 0.028, 0.008, 1);
    });
    regimental(b['wrist-1'], 'stormSeal', (p) => {
      // The seal sits flush in the existing hammer head.
      for (const s of [-1, 1]) {
        const a = group(p, -0.078 + s * 0.142, 0.557, 0.018);
        a.rotation.y = PI * 0.5 * s;
        rock(a, iron, 0, 0, 0.001, 0.114, 0.109, 0.019, 1);
        for (let j = 0; j < 8; j++) {
          const t = (TAU * j) / 8,
            tn = (TAU * (j + 1)) / 8;
          rod(
            a,
            brass,
            [0.114 * sin(t), 0.114 * cos(t), 0.016],
            [0.114 * sin(tn), 0.114 * cos(tn), 0.016],
            0.008,
            0.008,
            5
          );
          rod(
            a,
            nickel,
            [0.046 * sin(t), 0.046 * cos(t), 0.02],
            [0.098 * sin(t + 0.431), 0.098 * cos(t + 0.431), 0.018],
            0.005,
            0.004,
            5
          );
          rock(a, nickel, 0.117 * sin(t), 0.117 * cos(t), 0.019, 0.011);
        }
        rock(a, brass, 0, 0, 0.019, 0.034, 0.047, 0.011, 1);
        rock(a, '#7d4921', 0, 0, 0.026, 0.024, 0.032, 0.01, 1);
      }
    });
  }
  if (key === 'ash') {
    regimental(b.skull, 'keepVisor', (p) => {
      const line = (x, y, d) => [x, y, d];
      for (const s of [-1, 1]) {
        for (let k = 0; k < 6; k++) {
          const a = k * 0.248,
            e = (k + 1) * 0.248;
          rod(
            p,
            nickel,
            line(0.106 * s * sin(a), 0.126 + 0.012 * sin(a), 0.115 * cos(a)),
            line(0.106 * s * sin(e), 0.126 + 0.012 * sin(e), 0.115 * cos(e)),
            0.004,
            0.004
          );
          rock(p, '#887250', 0.107 * s * sin(a), 0.13 + 0.011 * sin(a), 0.117 * cos(a), 0.0047);
        }
        // A continuous perforated cheek guard carries the grille.
        const cheek = (u, top) => [
          s * 0.083 * u,
          top ? 0.055 + 0.004 * u : -0.022 + 0.012 * u,
          (top ? 0.125 : 0.12) - 0.064 * u * u,
        ];
        for (let j = 0; j < 9; j++) {
          const u = j / 9,
            v = (j + 1) / 9;
          quad(p, j % 2 ? '#625e56' : '#5a5c60', cheek(u, 0), cheek(v, 0), cheek(v, 1), cheek(u, 1));
          for (const k of [0, 1]) rod(p, nickel, cheek(u, k), cheek(v, k), 0.002, 0.002, 5);
          if (j > 0 && j < 8) rod(p, shade, cheek(v, 1), cheek(v, 0), 0.003, 0.0026, 5);
        }
        for (const h of [0, 1]) {
          const a = cheek(0.999, h);
          const z = a[2] - 0.057;
          quad(p, iron, cheek(0.735, h), a, [a[0] * 0.946, a[1], z], [a[0] * 0.684, a[1], z]);
        }
        quad(p, iron, cheek(1, 0), cheek(1, 1), [s * 0.078, 0.048, 0.011], [s * 0.079, -0.014, 0.009]);
      }
      rod(p, '#826e53', [0, 0.118, 0.118], [0, 0.036, 0.116], 0.006, 0.003);
    });
  }
}
