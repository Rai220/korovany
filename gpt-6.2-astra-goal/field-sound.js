'use strict';

// Source recordings live in a classic script so the same mixer also runs under file://.
const fieldBuffers = new Map(),
  pendingFieldBuffers = new Map();
let fieldAirNodes = null;
function fieldBuffer(name) {
  if (fieldBuffers.has(name)) return Promise.resolve(fieldBuffers.get(name));
  if (!pendingFieldBuffers.has(name)) {
    const bytes = Uint8Array.from(atob(fieldRecordings[name]), (char) => char.charCodeAt(0));
    const task = audioCtx
      .decodeAudioData(bytes.buffer)
      .then((buffer) => {
        fieldBuffers.set(name, buffer);
        return buffer;
      })
      .finally(() => pendingFieldBuffers.delete(name));
    pendingFieldBuffers.set(name, task);
  }
  return pendingFieldBuffers.get(name);
}
function fieldStrike(name, level = 1, heavy = false) {
  if (!soundOn || !active || document.hidden || !audioCtx || !prefs.effects) return;
  const ctx = audioCtx,
    at = ctx.currentTime;
  fieldBuffer(name)
    .then((buffer) => {
      if (!soundOn || !active || document.hidden || $('dialog').open || ctx.currentTime - at > 0.23) return;
      const sound = ctx.createBufferSource(),
        gain = ctx.createGain();
      sound.buffer = buffer;
      sound.playbackRate.value = (heavy ? 0.88 : 1) * (0.94 + 0.12 * Math.random());
      gain.gain.value = prefs.effects * level * (realmVoice.active ? 0.62 : 1);
      sound.connect(gain).connect(ctx.destination);
      sound.onended = () => {
        sound.disconnect();
        gain.disconnect();
      };
      sound.start();
    })
    .catch(() => {});
}
function scoreAir(duck) {
  if (!active || !game || !prefs.effects || !audioCtx || document.hidden || scoreMode !== 'play') {
    stopScoreAir();
    return;
  }
  const ctx = audioCtx;
  mixFrontAudio(game, duck);
  if (!fieldAirNodes) {
    const layers = {};
    fieldAirNodes = layers;
    for (const name of ['grove', 'water']) {
      fieldBuffer(name)
        .then((buffer) => {
          if (fieldAirNodes !== layers) return;
          const source = ctx.createBufferSource(),
            gain = ctx.createGain(),
            pan = ctx.createStereoPanner();
          source.buffer = buffer;
          source.loop = true;
          gain.gain.value = 0;
          source.connect(gain).connect(pan).connect(ctx.destination);
          source.start(0, (performance.now() * 0.001) % buffer.duration);
          layers[name] = { source, gain, pan };
        })
        .catch(() => {});
    }
    for (const name of ['swish', 'ring']) fieldBuffer(name).catch(() => {});
  }
  const zone = zoneAt(game.x, game.z),
    dz = wrapped(streamZ(game.x) - game.z);
  const local = game.march;
  let near = Math.max(0, 1 - Math.abs(dz) / 24),
    right = -Math.sin(game.yaw) * Math.sign(dz) * Math.min(1, Math.abs(dz) / 3);
  if (local) {
    const shore = marchShore(local.x, local.z),
      stream = local.z > 74 ? Math.abs(local.x - marchStream(local.z)) - 2.7 : Infinity;
    near = 1 - Math.min(1, Math.max(0, Math.min(shore, stream)) / 34);
    let dx = -Math.sign(local.x - marchStream(local.z)),
      dz = 0;
    if (shore < stream) {
      dx = marchShore(local.x - 0.5, local.z) - marchShore(local.x + 0.5, local.z);
      dz = marchShore(local.x, local.z - 0.5) - marchShore(local.x, local.z + 0.5);
    }
    right = (dx * Math.cos(game.yaw) - dz * Math.sin(game.yaw)) / (Math.hypot(dx, dz) || 1);
  }
  const master = prefs.effects * (duck ? 0.4 : 1) * ($('dialog').open ? 0.45 : 1) * (game.inside ? 0.055 : 1);
  const grove =
    (local ? 0.41 - 0.18 * near : zone === 2 ? 0.53 : zone === 0 ? 0.33 : zone === 1 ? 0.16 : 0.1) * master;
  const water = near * near * master * 0.96;
  for (const [name, level, direction] of [
    ['grove', grove, 0],
    ['water', water, right * 0.74],
  ]) {
    const layer = fieldAirNodes[name];
    if (!layer) continue;
    layer.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.38);
    layer.pan.pan.setTargetAtTime(direction, ctx.currentTime, 0.29);
  }
}
function stopScoreAir() {
  stopFrontAudio();
  if (!fieldAirNodes) return;
  for (const { source, gain, pan } of Object.values(fieldAirNodes)) {
    source.stop();
    source.disconnect();
    gain.disconnect();
    pan.disconnect();
  }
  fieldAirNodes = null;
}

// Dry air, rain on leaves and distant thunder have different spectra. The same recorded
// hour and position drive the rain bed and the bolt across a save or a change of camera.
const frontAudioBuffers = new Map();
let frontAudio = null;
function frontNoiseBuffer(ctx, name) {
  if (frontAudioBuffers.has(name)) return frontAudioBuffers.get(name);
  const rate = 22050,
    duration = name === 'thunder' ? 4.6 : name === 'wind' ? 5.3 : 4.77;
  const buffer = ctx.createBuffer(2, Math.round(rate * duration), rate);
  for (let side = 0; side < 2; side++) {
    const out = buffer.getChannelData(side);
    let brown = 0,
      low = 0,
      smooth = 0,
      last = 0,
      drop = 0,
      seed = 54911 + 47891 * side;
    for (let i = 0; i < out.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = seed / 2147483648 - 1,
        t = i / rate;
      brown = 0.979 * brown + 0.09 * white;
      low += 0.039 * (white - low);
      smooth += 0.087 * (low - smooth);
      if (name === 'rain') {
        drop = white > 0.996 ? 0.55 + 0.4 * white : drop * 0.956;
        out[i] =
          0.22 * white +
          0.18 * (white - last) +
          0.38 * low +
          drop * (0.47 * white + 0.38 * Math.sin(i * 0.59));
      } else if (name === 'wind') {
        const gust =
          0.69 +
          0.18 * Math.sin((t * 2 * Math.PI) / duration) +
          0.13 * Math.sin((4 * t * Math.PI) / duration + side * 0.37);
        out[i] = gust * (0.89 * brown + 0.18 * low - 0.22 * smooth);
      } else {
        const edge = Math.min(1, t / 0.014);
        const rolling = 0.64 + 0.25 * Math.cos(7 * t - 0.65 * side) + 0.11 * Math.sin(11.4 * t);
        const echo = Math.exp(-9 * Math.abs(t - 0.52)) * 0.27 + Math.exp(-4 * Math.abs(t - 1.2)) * 0.21;
        out[i] =
          edge *
          ((2.2 * smooth + 1.04 * brown) * rolling * (Math.exp(-t * 0.84) + echo) +
            white * 0.44 * Math.exp(-t * 17) +
            0.12 * Math.sin(t * frontTurn * (49 - 3.3 * t)) * Math.exp(-t * 1.1));
      }
      last = white;
    }
    // Protect the loop boundary without a step in the waveform.
    for (let i = 0; i < 284; i++) {
      out[i] *= i / 284;
      out[out.length - 1 - i] *= i / 284;
    }
  }
  frontAudioBuffers.set(name, buffer);
  return buffer;
}
function stopFrontAudio() {
  if (!frontAudio) return;
  for (const l of Object.values(frontAudio.layers)) {
    l.source.stop();
    l.source.disconnect();
    l.filter.disconnect();
    l.level.disconnect();
    l.pan.disconnect();
  }
  if (frontAudio.thunder) frontAudio.thunder.stop();
  frontAudio = null;
}
function mixFrontAudio(s, duck) {
  const ctx = audioCtx;
  if (s.dungeon || s.delivery || !soundOn || !prefs.effects || !ctx || !active || document.hidden) {
    stopFrontAudio();
    return;
  }
  if (!frontAudio) {
    frontAudio = { layers: {}, heard: null, thunder: null };
    for (const name of ['rain', 'wind']) {
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        level = ctx.createGain(),
        pan = ctx.createStereoPanner();
      source.buffer = frontNoiseBuffer(ctx, name);
      source.loop = true;
      filter.type = 'lowpass';
      filter.Q.value = 0.64;
      level.gain.value = 0;
      source.connect(filter).connect(level).connect(pan).connect(ctx.destination);
      source.start(0, countrySeconds(s) % source.buffer.duration);
      frontAudio.layers[name] = { source, filter, level, pan };
    }
  }
  const weather = countryFront(s),
    master = prefs.effects * (duck ? 0.37 : 1) * ($('dialog').open ? 0.48 : 1);
  const lateral = weather.windX * Math.cos(s.yaw) - weather.windZ * Math.sin(s.yaw);
  for (const [name, target, hz, pan] of [
    [
      'rain',
      weather.rain ** 0.72 * (s.inside ? 0.095 : 0.21),
      s.inside ? 960 : 4400 + weather.rain * 2700,
      lateral * 0.17,
    ],
    [
      'wind',
      (s.inside ? 0.023 : 0.14) * weather.gust ** 1.42,
      s.inside ? 330 : 480 + weather.gust * 1660,
      lateral * 0.47,
    ],
  ]) {
    const layer = frontAudio.layers[name];
    layer.level.gain.setTargetAtTime(master * target, ctx.currentTime, 0.32);
    layer.filter.frequency.setTargetAtTime(hz, ctx.currentTime, 0.37);
    layer.pan.pan.setTargetAtTime(pan, ctx.currentTime, 0.29);
  }
  const strike = countryStrike(s);
  if (
    !strike ||
    strike.id === frontAudio.heard ||
    strike.age < strike.delay ||
    strike.age > strike.delay + 0.62
  )
    return;
  frontAudio.heard = strike.id;
  const sound = ctx.createBufferSource(),
    gain = ctx.createGain(),
    pan = ctx.createStereoPanner();
  sound.buffer = frontNoiseBuffer(ctx, 'thunder');
  sound.playbackRate.value = 0.81 + 0.15 * frontHash(strike.slot, 4, 18);
  gain.gain.value = master * (s.inside ? 0.3 : 0.61) * Math.exp(-strike.distance / 289);
  pan.pan.value =
    (((strike.x - weather.x) * Math.cos(s.yaw) - (strike.z - weather.z) * Math.sin(s.yaw)) /
      Math.max(1, strike.distance)) *
    0.79;
  sound.connect(gain).connect(pan).connect(ctx.destination);
  frontAudio.thunder = sound;
  sound.onended = () => {
    sound.disconnect();
    gain.disconnect();
    pan.disconnect();
    if (frontAudio?.thunder === sound) frontAudio.thunder = null;
  };
  sound.start();
}
