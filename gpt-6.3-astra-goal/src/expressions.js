'use strict';
// Analyse the actual mono recording once, in short overlapping windows.
// AnalyserNode bins arrive at audio block boundaries, so applying one raw
// reading per video frame used to snap the jaw and even shake the shoulders.
const speechCurves = new WeakMap();
function speechCurve(buffer) {
  let cached = speechCurves.get(buffer);
  if (cached) return cached;
  const pcm = buffer.getChannelData(0),
    hz = buffer.sampleRate;
  const hop = Math.max(1, Math.round(hz * 0.01)),
    n = Math.ceil(pcm.length / hop);
  const curve = new Float32Array((n + 2) * 4),
    raw = new Float32Array((n + 2) * 4);
  const coeff = (f) => 1 - Math.exp((-TAU * f * 2) / hz);
  const f0 = coeff(295),
    f1 = coeff(814),
    f2 = coeff(2114);
  let a = 0,
    b = 0,
    c = 0;
  for (let j = 0; j < n; j++) {
    let lo = 0,
      mid = 0,
      hi = 0,
      hiss = 0;
    const k = min(pcm.length, (j + 1) * hop);
    for (let i = j * hop; i < k; i += 2) {
      const v = pcm[i];
      a += (v - a) * f0;
      b += (v - b) * f1;
      c += (v - c) * f2;
      lo += a * a;
      mid += (b - a) ** 2;
      hi += (c - b) ** 2;
      hiss += (v - c) ** 2;
    }
    const power = sqrt((2 * (lo + 1.74 * mid + 1.43 * hi + 0.653 * hiss)) / hop);
    const tone = lo + mid + hi + hiss + 0.000001;
    const voiced = smooth(0.003, 0.218, power);
    const aperture =
      0.073 * smooth(0.002, 0.034, power) + voiced * (0.378 + (0.184 * mid) / tone + (0.094 * lo) / tone);
    const closure = 1 - 0.75 * smooth(0.181, 0.461, hiss / tone);
    raw[4 * j] = aperture * closure;
    raw[4 * j + 1] = voiced * clamp((lo * 0.47 - hi * 1.16 - 0.49 * hiss) / tone, -0.33, 0.333);
    raw[4 * j + 2] = voiced;
    raw[4 * j + 3] = voiced * smooth(0.117, 0.56, (hi + hiss) / tone);
  }
  // Lip shapes anticipate the vowel. Gestures use a much slower phrase
  // accent, including the little intake of breath between sentences.
  for (let i = 0; i <= n; i++)
    for (let ch = 0; ch < 4; ch++) {
      const span = [6, 9, 32, 11][ch];
      const lead = ch === 2 ? 4 : 2;
      let sum = 0,
        weights = 0;
      for (let k = -span + 1; k < span; k++) {
        const j = i + lead + k,
          w = 0.5 + 0.5 * cos((PI * k) / span);
        if (j >= 0 && j < n) sum += raw[j * 4 + ch] * w;
        weights += w;
      }
      curve[4 * i + ch] = sum / weights;
    }
  cached = { curve, hz: hz / hop, n };
  speechCurves.set(buffer, cached);
  return cached;
}
function sampleSpeech(line, t, ch) {
  const u = t * line.hz;
  if (u < 0 || u >= line.n) return 0;
  const i = floor(u),
    w = u - i,
    b = line.curve;
  const k = i * 4 + ch;
  const x = b[k],
    y = b[k + 4],
    a = i ? b[k - 4] : 0,
    z = b[k + 8] || 0;
  return x + 0.5 * w * (y - a + w * (2 * a - 5 * x + 4 * y - z + w * (3 * (x - y) + z - a)));
}
function newPerformance(id) {
  return { id, stamp: -1, aperture: 0, round: 0, stress: 0, smile: 0, input: 0, phase: 0, near: 0 };
}
function expressActor(actor, close) {
  const { identity: p, avatar, delivery: s, arms, skull, rig } = actor;
  const voice = ui?.audio;
  const speaking = !!voice?.playing && window.lines[voice.lineCode]?.[0] === p.name;
  const phase = clock + p.id * 3.411;
  if (s.stamp !== clock) {
    const dt = s.stamp < 0 ? 1 / 60 : clamp(clock - s.stamp, 0, 0.096);
    s.stamp = clock;
    const t = speaking ? voice.ctx.currentTime - voice.started : 0;
    const line = speaking && voice.playing.buffer ? speechCurve(voice.playing.buffer) : null;
    const at = (ch) => (line ? sampleSpeech(line, t, ch) : 0);
    const ease = (a, b, rate, speed) =>
      a + clamp((b - a) * (1 - Math.exp(-dt * rate)), -speed * dt, speed * dt);
    s.aperture = ease(s.aperture, at(0), 36, 5.9);
    s.round = ease(s.round, at(1), 25, 3.89);
    s.stress = ease(s.stress, at(2), 9, 2.53);
    s.smile = ease(s.smile, at(3), 18, 3.4);
    s.input = ease(s.input, speaking ? 1 : 0, 7, 4);
    s.phase += dt * (0.83 + 0.56 * s.stress);
    s.near = ease(s.near, close ? 1 : 0, 7, 5);
  }
  const period = 3.81 + 0.43 * cos(p.id * 3.4);
  const cycle = phase % period,
    blink = smooth(0.246, 0.355, cycle) * (1 - smooth(0.377, 0.526, cycle));
  const v = actor.viseme.value;
  v.set(1 - blink, s.aperture, s.round);
  const tilt = 0.021 * sin(phase * 1.487) + 0.009 * cos(phase * 2.314);
  const emphasis = s.stress - 0.36 * s.input;
  const gaze = ui?.conversation?.actor?.root === actor.root ? ui.conversation.look : 0;
  if (s.input > 0.001 || close) {
    const talk = s.input;
    const beat = sin(s.phase * 3.26 + p.id * 0.812);
    const nod = 0.042 * emphasis + 0.024 * beat * talk;
    const baseYaw = 0.029 * sin(phase * 0.937) + 0.024 * cos(phase * 1.331);
    skull.rotation.set(
      tilt + nod - 0.031 * s.near,
      baseYaw + gaze * 0.54,
      0.021 * cos(phase * 1.113) - 0.027 * beat * talk
    );
    if (close) {
      const k = s.near,
        free = p.model === 'sage' ? 0 : p.id % 2 === 0 ? 1 : 0;
      const hand = arms[free];
      const carrying = ['sage', 'seer', 'mystic', 'farmer', 'widow', 'forge', 'ranger', 'deserter'].includes(
        p.model
      );
      const gesture = k * (0.065 + talk * (0.098 + 0.081 * beat) + 0.061 * s.stress) * (carrying ? 0.58 : 1);
      hand.arm.rotation.x -= gesture;
      hand.arm.rotation.z += (free ? -1 : 1) * 0.29 * gesture;
      hand.fore.rotation.x -= 1.49 * gesture;
      rig.bones.chest.rotation.y += k * (gaze * 0.167 + 0.018 * beat);
      rig.bones.spine.rotation.x += 0.013 * talk * beat;
      rig.bones.neck.rotation.x += 0.014 * emphasis;
    }
  }
  avatar.animate(v, phase, s, gaze);
}
