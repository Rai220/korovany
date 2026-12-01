'use strict';

globalThis.FloodSound = (() => {
  /* BEGIN RECORDINGS */
  const recordings = {
  "intro-elf": [
    "Лесной разведчик",
    "У красильни по ветру тянется красное полотно. Я знаю этот знак. Там ждут.",
    5.298
  ],
  "intro-guard": [
    "Дворцовый стражник",
    "Вчера я проверял здесь подорожные. Теперь от будки одна крыша. Будем возить всех.",
    5.209
  ],
  "intro-lord": [
    "Владыка форта",
    "Мой форт выше воды. Прикажу открывать ворота каждой лодке. За первой пойду сам.",
    8.555
  ],
  "home-guide": [
    "Дарёна, травница",
    "На крыше красильни ждёт Аглая. Тимофей на сенном чердаке. Лекарства у мельницы я привязала к перилам.",
    7.428
  ],
  "roof-call": [
    "Аглая, красильщица",
    "На крыше! Видишь красную ткань? Я держусь за конёк!",
    4.144
  ],
  "loft-call": [
    "Тимофей, сенокосец",
    "Сюда, к чердаку! Ступеньки унесло, вон дверь под стропилами!",
    4.812
  ],
  "mill-call": [
    "Дарёна, травница",
    "У мельницы белый ящик, там сухие бинты. Конец верёвки намотан на столб.",
    5.389
  ],
  "roof-board": [
    "Аглая, красильщица",
    "Дайте руку. Одну... Всё, я в лодке. Можно грести.",
    4.69
  ],
  "loft-board": [
    "Тимофей, сенокосец",
    "Подожди, сапог зацепился. Вот. Сяду пониже, чтоб не качало.",
    5.409
  ],
  "medicine": [
    "Дарёна, травница",
    "Крышка цела. В ящике ещё ивовая кора. Пригодится ночью.",
    4.663
  ],
  "dock": [
    "Дарёна, травница",
    "Канат у меня. На берег по одному, доски скользкие.",
    3.712
  ],
  "danger": [
    "Дарёна, травница",
    "Доски трещат! Побереги борт, у берега тише.",
    3.454
  ],
  "success": [
    "Дарёна, травница",
    "Я пересчитала. Оба здесь. И перевязь сухая. Вот теперь сядь, я согрею тебе руки.",
    6.652
  ],
  "partial": [
    "Дарёна, травница",
    "Запишу, что мы доставили до темноты. К утру здешние будут спрашивать по именам.",
    5.393
  ],
  "failed": [
    "Дарёна, травница",
    "Фонарь на причале будет гореть. Дадим воде пройти и попробуем снова.",
    4.772
  ],
  "roof-thanks": [
    "Аглая, красильщица",
    "Вон тот красный лоскут на шесте? Это с моей крыши. По нему тебя сюда и вывело.",
    5.713
  ],
  "loft-thanks": [
    "Тимофей, сенокосец",
    "Сена не осталось ни клочка. А коса сухая. Доживём до лета — накосим ещё.",
    5.774
  ],
  "medicine-thanks": [
    "Дарёна, травница",
    "Твой белый ящик всё ещё у меня. Запаха сухих трав хватает на всю палатку.",
    5.342
  ]
};
  /* END RECORDINGS */
  const entries = Object.fromEntries(Object.entries(recordings).map(([key, [speaker, text, duration]]) => [
    key, Object.freeze({ key, speaker, text, duration, src: './assets/flood/sound/' + key + '.mp3' }),
  ]));
  realmVoice.register(Object.values(entries).map(({speaker, text, src, duration}) => [speaker, text, src, duration]));

  const clamp = (n, low = 0, high = 1) => Math.max(low, Math.min(high, n));
  let active = false;
  let paused = false;
  let music = null;
  let musicPending = false;
  let retryAfter = 0;
  let musicLevel = 0;
  let room = null;
  let noise = null;
  let strokeClock = 0;
  let bladePhase = null;
  let blade = -1;
  let lastVoice = null;
  let pausedLine = false;

  function context() {
    if (!soundOn || document.hidden) return null;
    try {
      audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
      return audioCtx;
    } catch {
      return null;
    }
  }
  function makeNoise(ctx) {
    const length = Math.floor(ctx.sampleRate * 3.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 79831;
    let brown = 0;
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const sample = seed / 2147483648 - 1;
      brown = .91 * brown + .09 * sample;
      data[i] = .65 * sample + brown;
    }
    return buffer;
  }
  function newBed(ctx) {
    noise ||= makeNoise(ctx);
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    const channels = [[310, -.64], [1350, .69]].map(([cutoff, pan], i) => {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      source.playbackRate.value = .9 + .21 * i;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = cutoff;
      filter.Q.value = .68;
      const gain = ctx.createGain();
      gain.gain.value = .1;
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      source.connect(filter).connect(gain).connect(panner).connect(master);
      source.start(0, i * 1.11);
      return {source, filter, gain, panner};
    });
    return {ctx, master, channels};
  }
  function releaseBed() {
    if (!room) return;
    for (const {source, filter, gain, panner} of room.channels) {
      source.stop();
      [source, filter, gain, panner].forEach(node => node.disconnect());
    }
    room.master.disconnect();
    room = null;
  }

  // A dry thump is followed by the shorter blade-exit splash on the opposite side.
  function burst(type, start, end, decay, amount, pan, delay = 0) {
    if (!room || document.hidden) return;
    const {ctx, master} = room;
    const at = ctx.currentTime + delay;
    const isNoise = type === 'water';
    const source = isNoise ? ctx.createBufferSource() : ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    filter.type = isNoise ? 'bandpass' : 'lowpass';
    filter.Q.value = isNoise ? .8 : .6;
    filter.frequency.setValueAtTime(isNoise ? start : 3600, at);
    if (isNoise) {
      source.buffer = noise;
      filter.frequency.exponentialRampToValueAtTime(end, at + decay);
    } else {
      source.type = type;
      source.frequency.setValueAtTime(start, at);
      source.frequency.exponentialRampToValueAtTime(end, at + decay);
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(.001, amount), at + (isNoise ? .023 : .006));
    gain.gain.exponentialRampToValueAtTime(.0001, at + decay);
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    source.connect(filter).connect(gain).connect(panner).connect(master);
    source.onended = () => [source, filter, gain, panner].forEach(node => node.disconnect());
    if (isNoise) source.start(at, (ctx.currentTime * .43) % 1.25);
    else source.start(at);
    source.stop(at + decay + .01);
  }

  function effect(kind) {
    if (!soundOn || !prefs.effects || !active || paused || document.hidden) return;
    const ctx = context();
    if (!ctx) return;
    room ||= newBed(ctx);
    switch (kind) {
      case 'stroke':
        blade = -blade;
        burst('water', 930, 260, .46, .80, blade * .77);
        burst('sine', 138, 82, .09, .17, blade * .50, .015);
        burst('water', 1600, 540, .24, .32, -blade * .55, .29);
        break;
      case 'board':
        burst('triangle', 155, 66, .19, .52, -.23);
        burst('water', 1040, 210, .38, .71, .52, .08);
        break;
      case 'dock':
        burst('triangle', 124, 54, .23, .46, .28);
        burst('sine', 290, 148, .16, .22, -.12, .11);
        break;
      case 'impact':
      case 'crack':
        burst('water', 2400, 360, .18, 1.75, -.24);
        burst('triangle', 135, 37, .38, .94, .08);
        burst('water', 900, 170, .56, 1.05, .45, .08);
        break;
      case 'bell':
        for (const [pitch, amount, seconds] of [[663,.3,1.3],[1545,.108,.75],[2631,.035,.42]]) {
          burst('sine', pitch, pitch * .997, seconds, amount, .45);
        }
        break;
      case 'splash':
        burst('water', 1900, 260, .58, 1.22, .47);
        break;
    }
  }
  function readLine(key) {
    return entries[key] || null;
  }
  function say(key) {
    const line = readLine(key);
    if (!line) return null;
    lastVoice = line;
    pausedLine = false;
    if (key === 'mill-call') effect('bell');
    realmVoice.play(line.speaker, line.text);
    // Briefings and the debrief can hold the simulation still while speech continues.
    if (realmVoice.active && active && !paused) {
      if (music) {
        musicLevel = Math.min(musicLevel, clamp(prefs.music) * .13);
        music.volume = musicLevel;
      }
      if (room) room.master.gain.setTargetAtTime(clamp(prefs.effects) * .43, room.ctx.currentTime, .045);
    }
    return line;
  }
  function ownSpeech() {
    return lastVoice && realmVoice.words === lastVoice.text && realmVoice.speaker === lastVoice.speaker;
  }
  function playMusic() {
    if (!music || musicPending || !music.paused || performance.now() < retryAfter) return;
    musicPending = true;
    const current = music;
    current.play().then(() => {
      if (music === current && (!active || paused || document.hidden || !soundOn || !prefs.music)) current.pause();
    }).catch(() => {
      if (music === current) retryAfter = performance.now() + 1600;
    }).finally(() => {
      if (music === current) musicPending = false;
    });
  }
  function update(dt = .016, motion = {}) {
    if (!active || paused || document.hidden) return;
    dt = clamp(Number(dt) || 0, 0, .25);
    const speed = clamp(Math.abs(motion.speed || 0) / 7);
    const effort = clamp(Math.abs(motion.rowing || 0));
    const threat = clamp(Number(motion.danger) || 0);
    if (!soundOn || !prefs.music) {
      if (music && !music.paused) music.pause();
      musicLevel = 0;
    } else {
      const duck = realmVoice.active ? .23 : 1;
      const target = clamp(prefs.music) * (.57 + threat * .09) * duck;
      musicLevel += (target - musicLevel) * (1 - Math.exp(-dt * (target < musicLevel ? 8 : 2)));
      if (!music) {
        music = new Audio('./assets/flood/sound/against-the-current.mp3');
        music.loop = true;
        music.preload = 'auto';
      }
      music.volume = clamp(musicLevel);
      playMusic();
    }
    if (!soundOn || !prefs.effects) {
      releaseBed();
      return;
    }
    const ctx = context();
    if (!ctx) return;
    room ||= newBed(ctx);
    const at = ctx.currentTime;
    room.master.gain.setTargetAtTime(clamp(prefs.effects) * (realmVoice.active ? .43 : .69), at, .06);
    room.channels[0].gain.gain.setTargetAtTime(.12 + speed * .11 + .014 * Math.sin(at * .47), at, .22);
    room.channels[1].gain.gain.setTargetAtTime(.047 + speed * .10 + threat * .063, at, .24);
    room.channels[1].filter.frequency.setTargetAtTime(1050 + speed * 490 + 98 * Math.sin(at * .58), at, .25);
    if (Number.isFinite(motion.stroke)) {
      // The visual blades enter the water at phase zero on a forward stroke and at pi in reverse.
      const cycle = Math.PI * 2;
      const phase = (motion.stroke + (motion.reverse ? Math.PI : 0) + cycle) % cycle;
      if (effort > .1 && bladePhase !== null && phase < bladePhase && bladePhase - phase > Math.PI) {
        effect('stroke');
      }
      bladePhase = phase;
    } else if (effort > .12) {
      strokeClock -= dt * (.2 + effort * .8);
      if (strokeClock <= 0) {
        effect('stroke');
        strokeClock = 1.53;
      }
    } else strokeClock = Math.min(strokeClock, .26);
  }
  function pause(flag = true) {
    if (!active || flag === paused) return;
    paused = flag;
    if (paused) {
      music?.pause();
      releaseBed();
      pausedLine = !!(ownSpeech() && realmVoice.pause());
    } else {
      if (pausedLine && ownSpeech()) realmVoice.resume();
      pausedLine = false;
      const ctx = context();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      update();
    }
  }
  function stop() {
    active = paused = false;
    if (music) {
      music.pause();
      music.removeAttribute('src');
      music.load();
    }
    music = null;
    releaseBed();
    musicLevel = 0;
    musicPending = false;
    retryAfter = strokeClock = 0;
    bladePhase = null;
    if (ownSpeech()) realmVoice.stop();
    lastVoice = null;
    pausedLine = false;
  }
  function start() {
    stop();
    scoreStop();
    active = true;
    const ctx = context();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    update();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && active) {
      music?.pause();
      releaseBed();
    }
  });
  window.addEventListener('pagehide', stop);
  return Object.freeze({start, update, say, line: readLine, effect, pause, stop});
})();
