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
