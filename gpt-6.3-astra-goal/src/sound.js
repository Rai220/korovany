'use strict';
// Original score: a 6/8 traveling tune, its minor night variation and a
// faster ostinato for encounters. Notes are scheduled on the audio clock.
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const travelScore = [
  [50, 57, 62, 66, 69, 74],
  [45, 57, 61, 64, 69, 73],
  [47, 54, 59, 62, 66, 71],
  [43, 55, 59, 62, 69, 71],
  [50, 57, 62, 66, 69, 74],
  [42, 54, 61, 66, 69, 73],
  [43, 55, 59, 62, 66, 69],
  [45, 57, 61, 64, 66, 69],
  [47, 54, 59, 62, 66, 71],
  [40, 52, 59, 64, 67, 71],
  [43, 55, 59, 62, 67, 71],
  [50, 57, 62, 66, 69, 74],
  [40, 52, 59, 64, 67, 71],
  [43, 55, 59, 62, 69, 71],
  [45, 57, 62, 64, 69, 74],
  [45, 57, 61, 64, 69, 73],
];
const leadAir = [
  [0, 0, 0, 0, 69, 71],
  [73, 0, 0, 69, 66, 0],
  [62, 0, 64, 66, 0, 69],
  [67, 0, 0, 0, 0, 0],
  [74, 0, 0, 73, 69, 0],
  [66, 0, 0, 0, 64, 62],
  [59, 0, 62, 67, 0, 66],
  [64, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0],
  [71, 0, 0, 67, 64, 0],
  [62, 0, 0, 0, 59, 0],
  [57, 0, 62, 64, 0, 69],
  [0, 0, 0, 0, 0, 0],
];
// Vowel centres from the final reading of the opening line in seconds.
// The facial rig has five visemes. Interpolate ahead of its smoothing lag.
const openingVowels = [
  [0.16, 'aa', 0.49],
  [0.28, 'aa', 0.57],
  [0.43, 'aa', 0.86, 0.073],
  [0.61, 'ih', 0.44],
  [0.86, 'aa', 0.53],
  [1.04, 'oh', 0.87, 0.069],
  [1.56, 'aa', 0.58],
  [1.69, 'oh', 0.93, 0.068],
  [1.85, 'aa', 0.75, 0.063],
  [2.56, 'aa', 0.58],
  [2.69, 'aa', 0.71],
  [2.83, 'oh', 0.27],
  [3, 'ou', 0.83],
  [3.15, 'aa', 0.58],
  [3.27, 'aa', 0.51],
  [3.41, 'aa', 0.32],
  [3.56, 'ee', 0.57],
  [3.8, 'aa', 0.79, 0.069],
  [4.06, 'aa', 0.43, 0.069],
];
function openingMouth(t) {
  const pose = {};
  for (const [at, v, amount, width = 0.051] of openingVowels) {
    const x = (t + 0.033 - at) / width;
    if (abs(x) > 2.7) continue;
    pose[v] = (pose[v] || 0) + amount * Math.exp(-0.5 * x * x);
  }
  return pose;
}

class Sound {
  constructor() {
    this.on = true;
    this.musicOn = true;
    this.voicesOn = true;
    this.cache = new Map();
    this.voiceLevel = 0.92;
    this.waiting = [];
    this.lineCode = null;
    this.voiceMeter = null;
    this.previewing = false;
    this.playing = null;
    this.captionUntil = 0;
    this.epoch = 0;
    this.step = 0;
    this.nextBeat = 0;
    this.nextChirp = 0;
    this.speaking = false;
    try {
      const options = JSON.parse(localStorage.getItem(SAVE_KEY + '.mix') || '{}');
      for (const k of ['on', 'musicOn', 'voicesOn'])
        if (typeof options[k] === 'boolean') this[k] = options[k];
      if (Number.isFinite(options.voiceLevel)) this.voiceLevel = clamp(options.voiceLevel, 0, 1);
    } catch {}
    this.display();
  }
  display() {
    $('sound').innerHTML = icon(this.on ? 'sound' : 'mute');
    $('sound').setAttribute('aria-pressed', String(this.on));
    $('sound').title = this.on ? 'Выключить звук' : 'Включить звук';
  }
  prefs() {
    const { on, musicOn, voicesOn, voiceLevel } = this;
    try {
      localStorage.setItem(SAVE_KEY + '.mix', JSON.stringify({ on, musicOn, voicesOn, voiceLevel }));
    } catch {}
    this.display();
    if (this.ctx) {
      this.bus.gain.setTargetAtTime(on && !this.previewing ? 0.59 : 0, this.ctx.currentTime, 0.034);
      this.dialogue.gain.setTargetAtTime(on && voicesOn ? voiceLevel : 0, this.ctx.currentTime, 0.018);
      this.score.gain.setTargetAtTime(musicOn ? 0.66 : 0, this.ctx.currentTime, 0.06);
    }
    if (!on || !voicesOn) this.stopSpeech();
  }
  toggle() {
    this.on = !this.on;
    if (this.on) {
      this.activate();
      this.play('bell');
    }
    this.prefs();
  }
  gain(parent, volume = 1) {
    const g = this.ctx.createGain();
    g.gain.value = volume;
    g.connect(parent);
    return g;
  }
  activate() {
    if (!this.on) return;
    if (this.ctx) {
      this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
      const limiter = c.createDynamicsCompressor();
      limiter.threshold.value = -9;
      limiter.knee.value = 4;
      limiter.ratio.value = 3;
      limiter.connect(c.destination);
      this.bus = this.gain(limiter, this.previewing ? 0 : 0.59);
      // One discrete mono dialogue channel. It has no send to the world
      // convolver, pitch processing, doubling stage or stereo delay.
      this.dialogue = this.gain(c.destination, this.voicesOn ? this.voiceLevel : 0);
      this.dialogue.channelCount = 1;
      this.dialogue.channelCountMode = 'explicit';
      this.voiceMeter = c.createAnalyser();
      this.voiceMeter.fftSize = 1024;
      this.voiceMeter.smoothingTimeConstant = 0.14;
      this.dialogue.connect(this.voiceMeter); // analysis tap, output left unconnected
      this.levelBuffer = new Float32Array(this.voiceMeter.fftSize);
      this.spectrum = new Uint8Array(this.voiceMeter.frequencyBinCount);
      this.effects = this.gain(this.bus, 0.75);
      // A separate high-pass keeps the low thump out of the saddle.
      // No change to enemies, dialogue or the listener's master volume.
      this.hooves = c.createBiquadFilter();
      this.hooves.type = 'highpass';
      this.hooves.frequency.value = 113;
      this.hooves.Q.value = 0.573;
      this.hooves.connect(this.effects);
      this.score = this.gain(this.bus, this.musicOn ? 0.66 : 0);
      const echo = c.createConvolver(),
        len = floor(1.63 * c.sampleRate),
        impulse = c.createBuffer(2, len, c.sampleRate);
      const r = rng(7271);
      for (let i = 0; i < 2; i++) {
        const a = impulse.getChannelData(i);
        for (let k = 0; k < len; k++) a[k] = (r() * 2 - 1) * (1 - k / len) ** 3.25;
      }
      echo.buffer = impulse;
      echo.connect(this.gain(this.bus, 0.139));
      this.effects.connect(this.gain(echo, 0.41));
      const noise = (this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)),
        data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = r() * 2 - 1;
      this.air = this.noiseLayer(526, 'lowpass');
      this.water = this.noiseLayer(1140, 'bandpass');
      this.rain = this.noiseLayer(4540, 'highpass');
      this.fields = new ValleySound(this);
      this.loadFoley();
      this.nextBeat = c.currentTime + 0.11;
      if (this.musicOn) this.loadTunes();
      c.resume().catch(() => {});
    } catch (err) {
      this.on = false;
      this.display();
      console.warn('Звук недоступен', err.message);
    }
  }
  noiseLayer(f, type) {
    const c = this.ctx,
      src = c.createBufferSource(),
      flt = c.createBiquadFilter(),
      mix = this.gain(this.bus, 0);
    src.buffer = this.noise;
    src.loop = true;
    flt.type = type;
    flt.frequency.value = f;
    flt.Q.value = 0.26;
    src.connect(flt);
    flt.connect(mix);
    src.start();
    return { mix, flt };
  }
  note(f, end, dur, vol, type = 'sine', delay = 0, attack = 0.008, pan = 0, parent = this.effects) {
    if (!this.on || !this.ctx || vol < 0.0001) return;
    const c = this.ctx,
      t = c.currentTime + max(0, delay),
      osc = c.createOscillator(),
      a = c.createGain(),
      stereo = c.createStereoPanner();
    osc.type = type;
    osc.frequency.setValueAtTime(max(f, 2), t);
    osc.frequency.exponentialRampToValueAtTime(max(end, 2), t + dur);
    a.gain.setValueAtTime(0.00001, t);
    a.gain.exponentialRampToValueAtTime(vol, t + min(attack, dur * 0.5));
    a.gain.exponentialRampToValueAtTime(0.00001, t + dur);
    stereo.pan.value = pan;
    osc.connect(a);
    a.connect(stereo);
    stereo.connect(parent);
    osc.start(t);
    osc.stop(t + dur + 0.02);
    return osc;
  }
  rustle(hz, seconds, volume, start = 0, q = 0.61) {
    if (!this.ctx || !this.on) return;
    const c = this.ctx,
      t = c.currentTime + start,
      n = c.createBufferSource(),
      f = c.createBiquadFilter(),
      a = c.createGain();
    n.buffer = this.noise;
    f.type = 'bandpass';
    f.frequency.value = hz;
    f.Q.value = q;
    f.frequency.exponentialRampToValueAtTime(hz * 0.38, t + seconds);
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(volume, t + 0.018);
    a.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    n.connect(f);
    f.connect(a);
    a.connect(this.effects);
    n.start(t, Math.random() * 0.31);
    n.stop(t + seconds + 0.015);
  }
  chime(f, vol = 0.19, delay = 0, tail = 1) {
    for (const [k, a, d] of [
      [1, 0.72, 1.61],
      [2.024, 0.34, 0.99],
      [3.16, 0.201, 0.56],
      [4.21, 0.22, 0.32],
      [5.73, 0.19, 0.184],
    ])
      this.note(f * k, f * k * 0.999, d * tail, vol * a, 'sine', delay);
  }
  async loadFoley() {
    this.foley = {};
    this.lastFoley = {};
    const c = this.ctx;
    if (!window.timbres) return;
    for (const [k, [duration, mp3]] of Object.entries(window.timbres)) {
      try {
        const raw = unitsToBytes(mp3);
        this.foley[k] = await c.decodeAudioData(raw.buffer);
      } catch (e) {
        console.warn('Звук недоступен', k, e.message);
      }
    }
    delete window.timbres;
  }
  sample(name, level = 1, rate = 1, pan = 0, wait = 0.05) {
    const a = this.foley?.[name],
      c = this.ctx;
    if (!this.on || !c || !a) return false;
    const t = c.currentTime;
    if (t - (this.lastFoley[name] ?? -1e3) < wait) return true;
    this.lastFoley[name] = t;
    const note = c.createBufferSource(),
      p = c.createStereoPanner(),
      gain = this.gain(name.startsWith('hoof') && this.hooves ? this.hooves : this.effects, level);
    note.buffer = a;
    note.playbackRate.value = rate;
    p.pan.value = clamp(pan, -0.86, 0.86);
    note.connect(p);
    p.connect(gain);
    note.onended = () => {
      note.disconnect();
      gain.disconnect();
      p.disconnect();
    };
    note.start(t);
    return true;
  }
  roar(n) {
    if (!this.on || !this.ctx || !game) return;
    const k = n.species;
    const cue = ['chitter', n.moves % 2 ? 'snarl' : 'alert', n.act === 'volley' ? 'howl' : 'flame', 'growl'][
      k
    ];
    const power = (n.boss ? 0.742 : 0.55) * (1 - smooth(4, 25, dist(n, game.p)));
    if (
      !this.sample(
        cue,
        power,
        (n.boss ? 0.864 : 1) + 0.083 * Math.random(),
        0.71 * sin(game.s.yaw - angle(game.p, n)),
        k === 1 ? 0.66 : 1.349
      )
    )
      this.rustle(638, 0.361, 0.251);
  }
  play(name, strength = 1) {
    if (!this.ctx || !this.on) return;
    const r = Math.random();
    if (name === 'growl' && this.sample('snarl', 0.571, 0.877 + 0.104 * r, 0, 0.91)) return;
    if (name === 'order' && this.sample('order', 0.333, 0.961)) return;
    if (name === 'block' && this.sample('clang', 0.584, 0.88 + 0.173 * r)) return;
    if (name === 'pulse' && this.sample('pulse', 0.41, 1.36 + 0.176 * r)) return;
    if (name === 'cowbell' && this.sample('cowbell', 0.186, 0.81 + r * 0.227, 0.063, 0.311)) return;
    if (name === 'bell' && this.sample('bell', 0.421, 0.872 + r * 0.131, 0, 0.193)) return;
    if (name === 'bump' || name === 'hit') this.sample('bump', 0.446, 0.78 + r * 0.391);
    if (name === 'step' || name === 'hoof') {
      if (
        this.sample(
          name + floor(r * 3),
          name === 'step' ? 0.214 : 0.138 * strength,
          0.799 + Math.random() * 0.193,
          (r - 0.5) * 0.317
        )
      )
        return;
    }
    if (name === 'cowbell' || name === 'bell')
      return this.chime(name === 'bell' ? 658 : 422 + r * 85, name === 'bell' ? 0.21 : 0.051);
    if (name.startsWith('note')) return this.chime([329.63, 493.88, 392][+name.at(-1)], 0.31, 0, 1.62);
    if (name === 'tune') {
      [329.63, 392, 493.88].forEach((v, i) => this.chime(v, 0.23, i * 0.71, 1.5));
      return;
    }
    if ((name === 'moo' || name === 'calf') && this.fields.playCow(name)) return;
    if (name === 'calf') name = 'moo';
    if (name === 'moo' || name === 'growl') {
      const f = (name === 'moo' ? 122 : 63) * (1 + r * 0.14);
      for (let i = 1; i <= 9; i++) {
        const tone = this.note(
          f * i * 0.846,
          f * i * 0.72,
          1.13,
          (i === 3 ? 0.124 : 0.11) / sqrt(i),
          i === 1 ? 'triangle' : 'sine',
          0,
          0.18
        );
        if (tone) {
          const param = tone.frequency,
            t = this.ctx.currentTime;
          param.cancelScheduledValues(t);
          param.linearRampToValueAtTime(f * i * 1.164, t + 0.274);
          param.linearRampToValueAtTime(f * i * 1.042, t + 0.579);
          param.exponentialRampToValueAtTime(f * i * 0.71, t + 1.06);
        }
      }
      this.rustle(211, 0.91, 0.11);
    }
    if (name === 'thunder') {
      this.rustle(266, 2.62, 1.16, 0.261);
      this.rustle(89, 2.38, 1.01, 0.526);
      this.note(74, 28, 2.26, 0.281, 'triangle', 0.495, 0.28);
    }
    if (name === 'step' || name === 'hoof' || name === 'stampede') {
      const count = name === 'stampede' ? 3 : 1;
      const volume = name === 'step' ? 1 : name === 'hoof' ? 0.23 * strength : 0.31;
      for (let j = 0; j < count; j++) {
        const d = j * (0.123 + r * 0.035);
        this.note(
          (j % 2 ? 157 : 121) + r * 24,
          name === 'step' ? 52 : 76,
          name === 'step' ? 0.138 : 0.131,
          0.19 * volume,
          'triangle',
          d
        );
        this.rustle(count === 1 ? 913 : 687, 0.142, (count === 1 ? 0.086 : 0.174) * volume, d);
        if (count > 1) this.note(314 + j * 23, 185, 0.13, 0.083 * volume, 'sine', d);
      }
    }
    if (name === 'wood') {
      this.note(116, 74, 0.184, 0.164, 'triangle');
      this.rustle(612, 0.143, 0.089);
    }
    if (name === 'splash') this.rustle(2734, 0.36, 0.216 * strength);
    if (name === 'swing' || name === 'arrow' || name === 'glide')
      this.rustle(1600, name === 'glide' ? 1.193 : 0.344, 0.296);
    if (name === 'arrow') this.note(645, 157, 0.222, 0.114, 'triangle');
    if (['ouch', 'bump', 'hit', 'door'].includes(name)) {
      this.rustle(name === 'door' ? 243 : 763, 0.316, 0.31);
      this.note(153, 36, 0.349, 0.447, 'triangle');
      if (name === 'door') this.note(391, 143, 0.614, 0.091, 'triangle', 0.01, 0.22);
    }
    if (name === 'block') {
      this.rustle(3276, 0.18, 0.28);
      this.chime(694, 0.251);
    }
    if (name === 'pulse') {
      this.note(164, 633, 0.263, 0.153);
      this.rustle(1687, 0.516, 0.18);
    }
    const tune = {
      click: [69],
      order: [38, 50, 57],
      reward: [57, 69],
      victory: [38, 50, 57, 62, 65, 69],
      heal: [57, 62, 69],
      resonance: [50, 57, 62, 69, 74],
      signal: [47, 46],
    }[name];
    if (tune) tune.forEach((v, i) => this.chime(hz(v), 0.183, i * 0.104, name === 'click' ? 0.23 : 1));
  }
  trimDecoded() {
    const limit = budget.lean ? 10 : 22;
    while (this.cache.size > limit) this.cache.delete(this.cache.keys().next().value);
    // Keep the original compressed tracks when switching *during* play.
    // A track already playing remains audible while the next one decodes.
    if (this.archive && this.tunes) {
      this.stems = this.archive;
      this.archive = null;
      const key = this.track?.key;
      this.tunes = key ? { [key]: this.track.src.buffer } : {};
    }
  }
  async loadTunes() {
    if (this.tunesLoading) return;
    this.tunesLoading = true;
    try {
      if (!window.valleyMusic)
        await new Promise((ok, bad) => {
          const tag = document.createElement('script');
          tag.src = 'assets/music.js';
          tag.onload = ok;
          tag.onerror = bad;
          document.head.appendChild(tag);
        });
      // On a small device keep the MP3 pack and expand only the song
      // being played. The old loop carries the crossfade through decoding.
      if (lowDetail) {
        this.stems = window.valleyMusic;
        delete window.valleyMusic;
        this.tunes = {};
        return;
      }
      const buffers = {};
      for (const [id, [, encoded]] of Object.entries(window.valleyMusic)) {
        const data = Uint8Array.fromBase64
          ? Uint8Array.fromBase64(encoded)
          : Uint8Array.from(atob(encoded), (x) => x.charCodeAt(0));
        const b = await this.ctx.decodeAudioData(data.buffer);
        buffers[id] = b;
      }
      this.archive = window.valleyMusic;
      this.tunes = buffers;
      if (lowDetail) this.trimDecoded();
      delete window.valleyMusic;
    } catch {
      // The live Web Audio arrangement below stays available if a browser
      // does not decode the local MP3 stems.
      this.tunes = null;
      this.tunesFailed = true;
    }
  }
  mixTune(key) {
    const c = this.ctx;
    if (this.track?.key === key) return;
    if (this.stems && !this.tunes[key]) {
      if (!this.decoding) {
        this.decoding = true;
        c.decodeAudioData(unitsToBytes(this.stems[key][1]).buffer)
          .then((buffer) => {
            this.tunes = { [key]: buffer };
          })
          .catch(() => {
            if (!this.track) {
              this.tunesFailed = true;
              this.tunes = null;
            } else this.tunes[key] = this.track.src.buffer;
          })
          .finally(() => {
            this.decoding = false;
          });
      }
      return;
    }
    const old = this.track;
    const src = c.createBufferSource();
    src.buffer = this.tunes[key];
    src.loop = true;
    const gain = this.gain(this.score, 0);
    src.connect(gain);
    gain.gain.setTargetAtTime(0.778, c.currentTime, old ? 0.298 : 0.47);
    src.onended = () => gain.disconnect();
    // Resume a motif after a short skirmish. Switching scenes never
    // adds a second copy of the same track at full volume.
    this.transport ??= {};
    const offset = (this.transport[key] || 0) % src.buffer.duration;
    src.start(c.currentTime, offset);
    if (old) {
      this.transport[old.key] = (old.offset + c.currentTime - old.started) % old.src.buffer.duration;
      old.gain.gain.setTargetAtTime(0, c.currentTime, 0.22);
      old.src.stop(c.currentTime + 1.65);
    }
    this.track = { key, src, gain, offset, started: c.currentTime };
  }
  music() {
    const c = this.ctx;
    if (!c || !this.on || this.previewing || document.hidden) return;
    const now = c.currentTime;
    const w = game?.s.weather || morning(),
      quiet = !!ui?.screen || !game;
    const rain = inside ? 0 : w.rain,
      wind = inside ? 0.06 : w.wind;
    const p = game?.p;
    const stream = p && !inside ? 1 - smooth(0, 12, waterInfo(p.x, p.z).d) : 0;
    const action = !quiet && (game.nearbyEnemy(12) || onTheHill(game)),
      dim = inside?.kind === 'dungeon' || w.hour < 6 || w.hour > 18.8;
    const tempo = action ? 0.179 : game?.mount ? 0.246 : dim ? 0.374 : 0.319;
    this.fields.update(quiet, w, stream);
    this.air.mix.gain.setTargetAtTime(0.034 + wind * 0.148, now, 0.38);
    this.air.flt.frequency.setTargetAtTime(286 + wind * 777 + 126 * sin(now * 0.729), now, 0.44);
    this.rain.mix.gain.setTargetAtTime(rain * (this.fields.tracks.rain ? 0.019 : 0.099), now, 0.61);
    this.water.mix.gain.setTargetAtTime(stream * (this.fields.tracks.river ? 0.069 : 0.169), now, 0.32);
    this.score.gain.setTargetAtTime(
      !this.musicOn ? 0 : this.playing ? 0.348 : quiet ? 0.267 : 0.76 - 0.471 * (game?.restView?.weight || 0),
      now,
      0.135
    );
    this.effects.gain.setTargetAtTime(this.playing ? 0.37 : 0.74, now, 0.084);
    if (!this.musicOn) {
      this.nextBeat = now + 0.12;
      return;
    }
    if (!this.fields.tracks.morning && !quiet && !inside && !dim && now > this.nextChirp && rain < 0.5) {
      const r = Math.random(),
        f = 2260 + r * 983;
      for (let j = 0; j < 3; j++)
        this.note(
          f * (1 - 0.04 * j),
          f * (1.14 + 0.117 * r),
          0.213,
          0.031,
          'sine',
          j * 0.151,
          0.065,
          r * 1.6 - 0.8
        );
      this.nextChirp = now + 4 + r * 9;
    }
    if (!this.tunesLoading) this.loadTunes();
    if (this.tunes) {
      if (action || game?.s.race || game?.saga?.run?.phase === 'chase') this.combatEnd = now + 3.52;
      const key =
        game?.s.nightRide && !inside
          ? 'watch'
          : game && now < (this.combatEnd || 0)
            ? 'charge'
            : dim
              ? 'echo'
              : 'meadow';
      this.mixTune(key);
      return;
    }
    if (!this.tunesFailed) return;
    if (this.nextBeat < now - 0.21) this.nextBeat = now;
    while (this.nextBeat < now + 0.21) {
      const delay = max(0, this.nextBeat - now),
        tick = this.step % 6,
        bar = floor(this.step / 6) % 16;
      const chord = travelScore[(bar + (dim ? 8 : 0)) % 16],
        transpose = action ? -5 : dim ? -2 : 0;
      const play = (n, t, v, att, pan, type = 'sine') =>
        this.note(hz(n + transpose), hz(n + transpose) * 0.999, t, v, type, delay, att, pan, this.score);
      if (tick === 0) {
        play(chord[0] - 12, tempo * 10, 0.133, 0.16, -0.12, 'triangle');
        for (let i = 1; i < 4; i++) {
          play(chord[i], tempo * 11, 0.061, tempo * 1.52, i % 2 ? 0.44 : -0.36);
          play(chord[i] + 0.068, tempo * 10, 0.032, tempo * 1.14, 0.21, 'triangle');
        }
      }
      if (tick !== 5 || action || bar % 2 === 1) {
        const key = chord[(bar % 3 ? [1, 2, 3, 4, 3, 2] : [2, 3, 5, 4, 3, 4])[tick]];
        play(key, 1.618, 0.113, 0.014, 0.27);
        play(key + 12, 0.954, 0.042, 0.006, 0.32, 'triangle');
      }
      const air = leadAir[bar][tick];
      if (air && !action && !dim) {
        play(air, tempo * 4.8, 0.136, 0.163, -0.23);
        play(air - 0.081, tempo * 4.35, 0.039, 0.16, -0.26, 'triangle');
      }
      if (action) {
        if (tick % 3 === 0) {
          this.note(131, 51, 0.311, 0.26, 'sine', delay);
          this.rustle(254, 0.39, 0.184, delay);
        } else this.rustle(1141, 0.114, 0.091, delay);
        play(chord[tick % 3] - 12, 0.616, 0.124, 0.051, -0.48, 'triangle');
      }
      this.step++;
      this.nextBeat += tempo;
    }
  }
  // Give dialogue time to breathe, while allowing danger and story beats
  // to cut ahead. Short incidental lines can never displace a response.
  get pending() {
    return this.waiting[0] || null;
  }
  line(code) {
    if (!window.lines[code] || this.previewing) return;
    if (code === this.lineCode || this.waiting.some((v) => v.code === code)) return;
    const urgent =
      (/^(host|return|iva$|ratmir$|bron$|lavr$)/.test(code) &&
        !(code === 'host30' && this.lineCode === 'welcome')) ||
      [
        'raid',
        'storm',
        'escape',
        'boss',
        'ashOath',
        'ashDuel',
        'ashRing',
        'ashFury',
        'ashDead',
        'win',
        'shard',
        'shard2',
        'shard3',
        'licence',
        'firstWave',
        'secondWave',
      ].includes(code);
    const optional = [
      'charge',
      'horn',
      'wet',
      'heal',
      'gift',
      'train',
      'milk',
      'kidsHome',
      'jewel',
      'steal2',
      'steal3',
    ].includes(code);
    if (this.lineCode && !urgent) {
      if (optional && this.waiting.length) return;
      const entry = { code, optional, at: performance.now() };
      if (!optional) this.waiting = this.waiting.filter((v) => !v.optional);
      if (this.waiting.length >= 3) this.waiting.splice(1, 1);
      this.waiting.push(entry);
      if (this.ctx && this.on && this.voicesOn) this.prepare(code).catch(() => {});
      return;
    }
    this.speak(code);
  }
  nextLine(id) {
    if (id !== this.epoch) return;
    const last = this.lineCode;
    clearTimeout(this.nextTimer);
    if (!this.pending) {
      this.lineCode = null;
      return;
    }
    const same = window.lines[last]?.[0] === window.lines[this.pending.code][0];
    this.nextTimer = setTimeout(
      () => {
        if (id !== this.epoch) return;
        while (this.pending) {
          const next = this.waiting.shift();
          if (next.code === 'ashRing' && !game?.hunt?.window()) continue;
          if (next.code === 'ashBreak' && game?.hunt?.n?.mode !== 'down') continue;
          if (performance.now() - next.at < (next.optional ? 4300 : 14000)) {
            this.speak(next.code, true);
            return;
          }
        }
        this.lineCode = null;
      },
      same ? 124 : 206
    );
  }
  releaseMouth() {
    if (this.speaking && rizzi?.avatar && game) {
      rizzi.avatar.speechPose = null;
      rizzi.avatar.talking = false;
    }
    this.speaking = false;
  }
  stopSpeech(keepQueue = false) {
    this.epoch++;
    if (!keepQueue) this.waiting.length = 0;
    this.lineCode = null;
    clearTimeout(this.subTimer);
    clearTimeout(this.nextTimer);
    this.nextTimer = null;
    const prior = this.playing;
    if (prior) {
      prior.onended = null;
      const now = this.ctx.currentTime,
        exit = now + 0.018;
      const node = this.voiceNode;
      node.gain.cancelScheduledValues(now);
      node.gain.setValueAtTime(node.gain.value, now);
      node.gain.linearRampToValueAtTime(0, exit);
      prior.onended = () => {
        prior.disconnect();
        node.disconnect();
      };
      try {
        prior.stop(exit);
      } catch {
        prior.disconnect();
        node.disconnect();
      }
      this.silentFrom = exit;
    }
    this.playing = null;
    this.releaseMouth();
    this.voiceNode = null;
    $('subtitle').hidden = true;
  }
  async prepare(code) {
    if (!this.ctx || !window.lines[code]) return null;
    const old = this.cache.get(code);
    if (old) this.cache.delete(code);
    const promise = old || voiceLibrary.bytes(code).then((data) => this.ctx.decodeAudioData(data.buffer));
    this.cache.set(code, promise);
    // A playing Web Audio source retains its buffer independently.
    const capacity = budget.lean ? 10 : lowDetail ? 22 : 64;
    while (this.cache.size > capacity) this.cache.delete(this.cache.keys().next().value);
    try {
      return await promise;
    } catch (error) {
      if (this.cache.get(code) === promise) this.cache.delete(code);
      throw error;
    }
  }
  async speak(code, fromQueue = false) {
    const item = window.lines[code];
    if (!item) return;
    const [name, text, length] = item;
    this.stopSpeech(fromQueue);
    this.lineCode = code;
    const id = this.epoch;
    $('subtitle').innerHTML = '<b>' + name + '</b> ' + text;
    $('subtitle').hidden = this.previewing;
    this.subTimer = setTimeout(
      () => {
        if (id !== this.epoch) return;
        $('subtitle').hidden = true;
        if (!this.playing && this.lineCode && !this.nextTimer) this.nextLine(id);
      },
      (length + 0.49) * 1000
    );
    if (!this.ctx || !this.on || !this.voicesOn) return;
    try {
      const buffer = await this.prepare(code);
      if (id !== this.epoch || !this.voicesOn || !this.on) return;
      if (code !== 'intro') speechCurve(buffer);
      const c = this.ctx,
        src = c.createBufferSource();
      src.buffer = buffer;
      const node = this.gain(this.dialogue, 1);
      src.connect(node);
      src.onended = () => {
        src.disconnect();
        node.disconnect();
        if (id !== this.epoch) return;
        this.playing = null;
        this.releaseMouth();
        this.voiceNode = null;
        this.nextLine(id);
      };
      this.playing = src;
      this.voiceNode = node;
      this.speaking = name === 'Риззи';
      // Leave a few display refreshes before the first word. A fast audio
      // decoder can otherwise speak while the opening image is being drawn.
      const lead = code === 'intro' && game?.opening?.time === 0 ? 0.136 : 0.008;
      const at = max(c.currentTime + lead, (this.silentFrom || 0) + 0.037);
      this.started = at;
      src.start(at);
    } catch (err) {
      this.cache.delete(code);
      if (id === this.epoch) this.nextLine(id);
      console.warn('Реплика недоступна', err.message);
    }
  }
  level() {
    if (!this.voiceMeter || !this.playing || this.ctx.currentTime < this.started) return 0;
    this.voiceMeter.getFloatTimeDomainData(this.levelBuffer);
    let energy = 0;
    for (const v of this.levelBuffer) energy += v * v;
    return smooth(0.009, 0.151, sqrt(energy / this.levelBuffer.length));
  }
  mouth() {
    if (!this.speaking || !this.voiceMeter || this.ctx.currentTime < this.started) return null;
    if (this.lineCode === 'intro') return openingMouth(this.ctx.currentTime - this.started);
    const buffer = this.playing?.buffer;
    if (!buffer) return {};
    const curve = speechCurve(buffer);
    const offset = this.ctx.currentTime - this.started;
    const jaw = max(0, sampleSpeech(curve, offset, 0));
    const round = smooth(-0.196, 0.271, sampleSpeech(curve, offset, 1));
    const front = smooth(0.037, 0.483, sampleSpeech(curve, offset, 3));
    const lip = round * (1 - front);
    return {
      aa: jaw * (0.607 - 0.37 * lip) * (1 - 0.63 * front),
      ee: jaw * front * 0.512,
      ih: jaw * front * 0.261,
      ou: jaw * lip * 0.647,
      oh: jaw * lip * 0.373,
    };
  }
}
