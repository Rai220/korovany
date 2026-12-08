// Procedural Web Audio sound effects (zero external assets)
window.AudioFX = (() => {
  let ctx = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, dur, type = 'sine', gainVal = 0.12, slideTo = null) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    }
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  function noise(dur, gainVal = 0.12, filterFreq = 800) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const bufferSize = Math.max(1, Math.floor(c.sampleRate * dur));
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(c.destination);
    src.start(now);
  }

  return {
    swing() {
      noise(0.11, 0.12, 1200);
      tone(220, 0.09, 'triangle', 0.06, 90);
    },
    bow() {
      tone(420, 0.12, 'sawtooth', 0.08, 160);
      noise(0.07, 0.06, 2200);
    },
    hit() {
      noise(0.12, 0.18, 500);
      tone(140, 0.14, 'square', 0.1, 45);
    },
    dismember() {
      noise(0.28, 0.25, 320);
      tone(110, 0.32, 'sawtooth', 0.18, 36);
      setTimeout(() => tone(82, 0.25, 'square', 0.14, 30), 70);
    },
    jump() {
      tone(180, 0.13, 'sine', 0.08, 340);
    },
    step(mode = 'walk') {
      if (mode === 'wheelchair') {
        tone(95, 0.07, 'triangle', 0.04, 115);
      } else if (mode === 'crawl') {
        noise(0.08, 0.05, 350);
      } else {
        noise(0.05, 0.04, 480);
      }
    },
    coin() {
      tone(880, 0.08, 'sine', 0.1, 1320);
      setTimeout(() => tone(1320, 0.14, 'sine', 0.09, 1760), 65);
    },
    heal() {
      tone(440, 0.18, 'sine', 0.09, 660);
      setTimeout(() => tone(660, 0.22, 'sine', 0.08, 880), 90);
    },
    horn() {
      tone(165, 0.55, 'sawtooth', 0.12, 162);
      setTimeout(() => tone(220, 0.65, 'sawtooth', 0.13, 215), 220);
    },
    death() {
      tone(190, 0.6, 'sawtooth', 0.16, 48);
    }
  };
})();
