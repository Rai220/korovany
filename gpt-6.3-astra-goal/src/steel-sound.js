'use strict';
// One close Foley layer plus the ringing modes of a single steel prop.
// The scrape is tied to the exact frames in which the grip leaves the case.
function swordSound(kind) {
  const a = ui?.audio;
  if (!a?.ctx || !a.on) return;
  const drift = 0.953 + 0.094 * Math.random(),
    pan = 0.142 * (Math.random() * 2 - 1);
  const tint = (hz, vol, tail, at = 0) => {
    for (const [k, level, t] of [
      [1, 0.8, 1],
      [1.69, 0.296, 0.734],
      [2.846, 0.22, 0.47],
      [4.16, 0.138, 0.395],
    ]) {
      const f = hz * k * drift;
      a.note(f * 1.01, f, t * tail, level * vol, 'sine', at, 0.0021, pan);
    }
  };
  const boom = (power = 1, time = 0) => {
    a.sample('bump', 0.405 * power, 0.86 * drift, pan, 0.037);
    a.note(176 * drift, 34, 0.301, power * 0.241, 'triangle', time, 0.004, pan);
    a.rustle(569 * drift, 0.204, power * 0.22, time);
  };
  if (kind === 'drawArt') {
    a.rustle(2590 * drift, 0.235, 0.117, 0, 2.19);
    a.note(307 * drift, 868, 0.168, 0.092, 'triangle', 0, 0.023, pan);
    tint(938, 0.053, 0.47, 0.053);
    return;
  }
  if (kind === 'temper' || kind === 'bind' || kind === 'reflect') {
    const echo = kind === 'reflect';
    if (kind !== 'temper') a.sample('clang', echo ? 0.62 : 0.48, echo ? 1.48 : 0.86, pan, 0.016);
    if (echo) {
      a.rustle(3148, 0.239, 0.198);
      a.note(2247, 547, 0.214, 0.083, 'sine', 0.005, 0.003, pan);
    }
    tint(echo ? 1348 : 784, 0.094, 0.643);
    tint(echo ? 1976 : 1174, 0.056, 0.982, 0.086);
    if (kind === 'temper') tint(1568, 0.068, 1.437, 0.233);
    return;
  }
  if (kind === 'gather') {
    a.rustle(869, 0.472, 0.193, 0.079);
    a.note(116, 379, 0.56, 0.122, 'triangle', 0, 0.212, -0.27);
    a.note(117, 378, 0.58, 0.112, 'sine', 0.008, 0.19, 0.27);
    return;
  }
  if (kind === 'knell') {
    boom(1.35);
    a.sample('clang', 0.777, 0.605, 0, 0.018);
    a.note(97, 36, 0.936, 0.226, 'sine', 0, 0.008);
    a.rustle(358, 0.674, 0.238, 0.031);
    // Staggered bell partials decay over the wake of the ground wave.
    for (const [f, v, t] of [
      [293, 0.141, 0],
      [587, 0.101, 0.048],
      [877, 0.088, 0.106],
      [1257, 0.056, 0.169],
    ])
      a.note(f * 1.021, f, 1.563, v, 'sine', t, 0.014, pan);
    return;
  }
  if (kind === 'unsheathe' || kind === 'sheathe') {
    const out = kind === 'unsheathe';
    const s = out ? 0.998 : 0.843;
    a.sample('clang', 0.193, out ? 1.276 : 0.945, -0.13, 0.029);
    for (let j = 0; j < 5; j++) {
      const tone = out ? 1880 + j * 1039 : 4628 - j * 728;
      a.rustle(tone, 0.218, 0.064 * s, 0.031 * j, 2.12);
    }
    a.rustle(756, 0.191, 0.171);
    tint(out ? 1319 : 762, out ? 0.073 : 0.038, out ? 0.886 : 0.394, 0.091);
    if (!out) a.note(353, 93, 0.146, 0.136, 'triangle', 0.091);
    return;
  }
  if (kind === 'swing' || kind === 'heave') {
    const weight = kind === 'heave';
    a.rustle((weight ? 1901 : 3133) * drift, 0.246, 0.336);
    a.rustle((weight ? 691 : 1191) * drift, weight ? 0.386 : 0.197, weight ? 0.408 : 0.231, 0.038);
    a.note(
      weight ? 317 : 508,
      weight ? 43 : 121,
      weight ? 0.282 : 0.174,
      weight ? 0.123 : 0.067,
      'sine',
      0.033,
      0.024,
      pan
    );
    return;
  }
  if (kind === 'signal' || kind === 'danger') {
    if (kind === 'danger') {
      a.rustle(814, 0.331, 0.221);
      a.note(186, 69, 0.482, 0.187, 'triangle', 0, 0.031);
      tint(423, 0.077, 0.581);
    } else {
      tint(1661, 0.057, 0.534);
      a.rustle(5314, 0.114, 0.091, 0, 1.81);
    }
    return;
  }
  if (kind === 'echo' || kind === 'execute') {
    a.rustle(299, 0.812, 0.324);
    a.rustle(2601, 0.464, 0.178);
    a.sample('pulse', 0.296, 0.871);
    a.note(69, 46, 0.952, 0.212, 'sine');
    tint(kind === 'echo' ? 989 : 493, 0.089, 1.611, 0.088);
    return;
  }
  if (kind === 'parry' || kind === 'guard') {
    const strong = kind === 'parry';
    a.sample('clang', strong ? 0.853 : 0.558, drift * (strong ? 1.095 : 0.913), pan, 0.025);
    tint(strong ? 1397 : 731, strong ? 0.141 : 0.092, strong ? 1.722 : 0.718);
    a.rustle(strong ? 3661 : 2217, 0.195, 0.207);
    a.note(269, 45, 0.237, 0.17, 'triangle');
    return;
  }
  const rare = kind === 'break' || kind === 'finish';
  const light = kind === 'cut';
  boom(light ? 0.91 : rare ? 1.414 : 1.19);
  a.sample('clang', rare ? 0.609 : light ? 0.251 : 0.418, drift * (rare ? 0.712 : 1.127), pan, 0.026);
  a.rustle(3728 * drift, 0.193, 0.159);
  if (rare) {
    tint(kind === 'finish' ? 784 : 1175, 0.14, 1.491);
    a.note(91, 27, 0.788, 0.283, 'sine', 0.022, 0.017);
    for (let j = 0; j < 6; j++) a.rustle(4931 - 0.4 * j * 811, 0.151, 0.126, 0.05 * j, 1.49);
  }
}
