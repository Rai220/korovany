'use strict';
// Field recordings follow the actual herd, water, hearths, weather and time.
// All sound here is part of the environment. No routing to the voice output.
class ValleySound {
  constructor(sound) {
    this.sound = sound;
    this.ctx = sound.ctx;
    this.tracks = {};
    this.calls = {};
    this.lastMoo = -12;
    this.nextMoo = 9;
    this.volume = sound.gain(sound.bus, 0);
    this.step = 0;
    this.ready = this.load();
  }
  async load() {
    if (!window.fieldAudio) return;
    for (const [k, [seconds, data]] of Object.entries(window.fieldAudio)) {
      try {
        const bytes = Uint8Array.fromBase64
          ? Uint8Array.fromBase64(data)
          : Uint8Array.from(atob(data), (v) => v.charCodeAt(0));
        const buffer = await this.ctx.decodeAudioData(bytes.buffer);
        if (!seconds) {
          this.calls[k] = buffer;
          continue;
        }
        const node = this.ctx.createBufferSource();
        node.buffer = buffer;
        node.loop = true;
        const start = max(0, (buffer.duration - seconds) * 0.5);
        node.loopStart = start;
        node.loopEnd = start + seconds;
        const pan = this.ctx.createStereoPanner();
        const fader = this.sound.gain(this.volume, 0);
        node.connect(pan);
        pan.connect(fader);
        node.start(0, start + Math.random() * seconds);
        this.tracks[k] = { node, pan, gain: fader.gain };
      } catch (err) {
        console.warn('Фоновая запись не загрузилась', k, err.message);
      }
    }
    delete window.fieldAudio;
  }
  playCow(type = 'moo', volume = 0.479, pan = 0) {
    const c = this.ctx,
      now = c.currentTime;
    let key = type;
    if (type === 'moo') key = 'moo' + (1 + (this.step++ % 3));
    if (!this.calls[key]) return false;
    if (now < this.lastMoo + 1.84) return true;
    this.lastMoo = now;
    this.nextMoo = now + 11.312 + Math.random() * 9;
    const source = c.createBufferSource(),
      pos = c.createStereoPanner();
    source.buffer = this.calls[key];
    pos.pan.value = pan;
    const level = this.sound.gain(this.sound.effects, volume);
    source.connect(pos);
    pos.connect(level);
    source.onended = () => {
      source.disconnect();
      pos.disconnect();
      level.disconnect();
    };
    source.start();
    return true;
  }
  layer(name, target, pan = 0) {
    const a = this.tracks[name];
    if (!a) return;
    const t = this.ctx.currentTime;
    a.gain.setTargetAtTime(target, t, target > 0.001 ? 0.517 : 0.227);
    a.pan.pan.setTargetAtTime(clamp(pan, -0.7, 0.7), t, 0.332);
  }
  update(quiet, weather, stream) {
    const c = this.ctx,
      t = c.currentTime;
    const active = !!game,
      dim = quiet ? 0.34 : 1;
    this.volume.gain.setTargetAtTime(active ? dim * (this.sound.playing ? 0.388 : 1) : 0, t, 0.128);
    if (!active || t < (this.checkTime || 0)) return;
    this.checkTime = t + 0.125;
    const g = game,
      h = g.mount,
      p = g.p,
      heading = g.s.yaw;
    const sideOf = (q) => sin(heading - angle(p, q));
    const day = smooth(4.8, 7, weather.hour) * (1 - smooth(17.3, 20, weather.hour));
    const rain = weather.rain;
    const sky = inside ? (inside.kind === 'house' ? 0.186 : 0) : 1;
    const air = clamp(1 - (p.lift || 0) * 0.033, 0.164, 1);
    let nearest,
      fire = 0,
      pan = 0;
    if (!inside) {
      for (const camp of g.tales.fires) if (!nearest || dist(p, camp) < dist(p, nearest)) nearest = camp;
      fire = (1 - smooth(1.18, 8.41, dist(p, nearest))) * 0.248;
      pan = sideOf(nearest) * 0.673;
      const scorch = (world.barn?.heat || 0) * (1 - smooth(3.5, 28, dist(p, hayloft)));
      if (scorch * 0.43 > fire) {
        fire = scorch * 0.43;
        pan = sideOf(hayloft) * 0.462;
      }
      if (g.restView && g.restView.fire === nearest) {
        const weight = g.restView.weight;
        pan = mix(pan, g.restView.pan || 0, weight);
        fire *= 1 + 0.756 * weight;
      }
    } else if (inside.kind === 'house') {
      const stove = { x: 0, z: -5.43 };
      fire = 0.07 + 0.186 * (1 - smooth(1.23, 10.2, dist(p, stove)));
      pan = sideOf(stove) * 0.57;
    } else if (inside.door.id === 'forge') fire = 0.19;
    const daytime = (0.12 + 0.072 * sin(0.112 * t + 0.7)) * (1 - rain * 0.89) * sky * air;
    this.layer('morning', day * daytime);
    this.layer('night', (1 - day) * (0.056 + 0.012 * cos(0.154 * t)) * sky * air * (1 - 0.79 * rain));
    this.layer('rain', rain * sky * 0.337);
    this.layer('fire', fire, pan);
    let whitewater = 0,
      side = 0;
    if (!inside && world.river.cascades) {
      for (const v of world.river.cascades) {
        const dy = walkingSurface(p.x, p.z) + p.lift - v.origin.y;
        const range = Math.hypot(max(0, dist(v.origin, p) - v.half * 0.59), max(0, dy - v.H, -dy));
        const gain = (1 - smooth(2.17, 28, range)) * (0.371 + 0.139 * smooth(7, 19, v.H));
        if (gain > whitewater) {
          whitewater = gain;
          side = sideOf(v.origin) * 0.531;
        }
      }
    }
    this.layer(
      'river',
      inside ? (inside.door.id === 'echo' ? 0.261 : 0) : stream * air * 0.351 + whitewater,
      side
    );
    let near = 999,
      cow;
    if (!inside)
      for (const herd of g.caravans.live) {
        const d = dist(herd, p);
        if (d < near) {
          near = d;
          cow = herd;
        }
      }
    const pasture = (1 - smooth(3, 18, near)) * air;
    const movement = cow ? clamp(abs(cow.speed) * 0.236, 0, 1) : 0;
    this.layer('bells', pasture * (0.008 + 0.141 * movement), cow && !h?.flight ? sideOf(cow) * 0.49 : 0);
    if (!quiet && cow && t > this.nextMoo && !this.sound.playing && pasture > 0.32 && !g.nearbyEnemy(9)) {
      this.playCow(h ? 'moo' : 'herd', 0.181 * pasture, h ? -0.118 : sideOf(cow) * 0.724);
    }
  }
}
