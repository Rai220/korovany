'use strict';
// A single contact sheet follows the exact order of the four settlements.
function housePortrait(f, theme) {
  const id = residentIndex(f, theme);
  const x = ((id % 4) * 100) / 3,
    y = (floor(id / 4) * 100) / 3;
  return (
    '<div class="characterArt townsfolk" style="--cx:' + x + '%;--cy:' + y + '%" aria-hidden="true"></div>'
  );
}

function voiceCast() {
  const cast = [
    {
      art: '<div class="characterArt valleyRider" aria-hidden="true"></div>',
      title: 'Вольная наездница',
      takes: [
        'intro',
        'awake',
        'glide',
        'echo',
        'steal',
        'calf',
        'rob',
        'storm',
        'stealth',
        'ashRoad',
        'ashBell',
        'ashForge',
        'ashThird',
        'ashHerd',
        'ashDuel',
        'ashDead',
        ...calls.map((v) => 'call' + v.id),
      ],
    },
  ];
  patrons.forEach((q, i) =>
    cast.push({
      art: castArt(i),
      title: q.role,
      takes: [
        q.speech,
        ['task', 'guard', 'award2', 'award3'][i],
        'return' + i,
        ...(i === 0 ? ['ashOath', 'ashCall', 'ashRing', 'ashBreak', 'ashFury', 'ashAfter'] : []),
      ],
    })
  );
  homesteads.forEach((v, f) =>
    v.forEach((title, theme) => {
      const d = { f, theme };
      const takes = [hostLine(d), hostLine(d, true)];
      if (f === 3 && theme === 0) takes.unshift('welcome');
      if (f === 3 && theme === 4) takes.push('sale', 'escort');
      cast.push({ art: housePortrait(f, theme), title, takes });
    })
  );
  return cast;
}

class ListeningRoom {
  constructor(audio) {
    this.audio = audio;
    this.cast = voiceCast();
    this.actor = this.take = 0;
  }
  get current() {
    return this.cast[this.actor];
  }
  get code() {
    return this.current.takes[this.take];
  }
  show() {
    const a = this.audio;
    a.stopSpeech();
    a.previewing = true;
    a.activate();
    a.prefs();
    const buttons = this.cast
      .map((role, i) => {
        const name = window.lines[role.takes[0]][0];
        return (
          '<button data-action="listen-' +
          i +
          '" aria-label="' +
          name +
          '" title="' +
          name +
          '" aria-pressed="false">' +
          role.art +
          '</button>'
        );
      })
      .join('');
    return (
      '<div class="listening">' +
      '<div class="recital"><div id="bigPortrait"></div>' +
      '<div class="recitalBody"><div class="label" id="voiceRole"></div><h3 id="voiceName"></h3>' +
      '<p id="voiceQuote" aria-live="polite"></p></div></div>' +
      '<div class="voiceBench"><div class="faces" role="group" aria-label="Персонажи">' +
      buttons +
      '</div>' +
      '<div class="takeStrip"><canvas id="voiceGraph" width="780" height="94" aria-hidden="true"></canvas>' +
      '<div class="actions two">' +
      action('listen-play', 'Слушать', 'primary') +
      action('listen-next', 'Другая реплика') +
      '</div></div>' +
      '<label class="volumeRow">' +
      icon('sound') +
      'Голоса<input id="level" type="range" min="0" max="100" step="1" value="' +
      Math.round(a.voiceLevel * 100) +
      '"><output id="levelLabel" for="level"></output></label>' +
      '<a class="fileLink" href="media/voices.mp3" download>Скачать подборку · 0:37</a></div></div>'
    );
  }
  attach() {
    const slider = $('level'),
      a = this.audio;
    const refresh = () => ($('levelLabel').textContent = slider.value + '%');
    refresh();
    slider.oninput = () => {
      refresh();
      a.voiceLevel = Number(slider.value) / 100;
      a.prefs();
      this.refreshButton();
    };
    this.select(false);
  }
  select(play) {
    const info = window.lines[this.code],
      c = this.current;
    $('bigPortrait').innerHTML = c.art;
    $('voiceName').textContent = info[0];
    $('voiceRole').textContent = c.title;
    $('voiceQuote').textContent = '«' + info[1] + '»';
    $('panel')
      .querySelectorAll('.faces button')
      .forEach((b, i) => b.setAttribute('aria-pressed', String(this.actor === i)));
    this.bars = null;
    this.playhead = 0;
    this.refreshButton();
    if (play) this.play();
    else this.extract(this.code);
  }
  get canListen() {
    const a = this.audio;
    return a.on && a.voicesOn && a.voiceLevel > 0;
  }
  refreshButton() {
    const a = this.audio;
    const b = $('panel').querySelector('[data-action=listen-play]');
    const label = a.lineCode ? 'Остановить' : this.canListen ? 'Слушать' : 'Включить звук';
    if (b.dataset.label === label) return;
    b.dataset.label = label;
    b.innerHTML = icon(a.lineCode ? 'stop' : 'play') + label;
  }
  async extract(code) {
    const b = await this.audio.prepare(code).catch(() => null);
    if (code !== this.code || !b || ui.booth !== this) return;
    const pcm = b.getChannelData(0);
    this.bars = Array.from({ length: 130 }, (_, i) => {
      let sum = 0,
        n = 0;
      for (let j = floor((i * pcm.length) / 130); j < ((i + 1) * pcm.length) / 130; j += 6) {
        sum += pcm[j] ** 2;
        n++;
      }
      return Math.min(1, Math.sqrt(sum / n) * 4.51);
    });
  }
  play() {
    const a = this.audio;
    if (!this.canListen) {
      a.on = a.voicesOn = true;
      if (!a.voiceLevel) {
        a.voiceLevel = 0.92;
        $('level').value = 92;
        $('levelLabel').textContent = '92%';
      }
    }
    a.activate();
    a.prefs();
    a.speak(this.code);
    this.extract(this.code);
    this.refreshButton();
  }
  action(key) {
    if (key === 'play') {
      if (this.audio.lineCode) this.audio.stopSpeech();
      else this.play();
    } else {
      if (key === 'next') this.take = (this.take + 1) % this.current.takes.length;
      else {
        this.actor = +key;
        this.take = 0;
      }
      this.select(true);
    }
  }
  update() {
    const a = this.audio,
      cv = $('voiceGraph');
    if (!cv) return;
    this.refreshButton();
    if (a.playing) this.playhead = clamp((a.ctx.currentTime - a.started) / a.playing.buffer.duration, 0, 1);
    const g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < 130; i++) {
      const h = 2 + (this.bars?.[i] || 0) * 41;
      g.fillStyle = i + 0.5 < 130 * this.playhead ? '#fbd383' : '#78b4aa';
      g.fillRect(i * 6 + 1, 47 - h, 4, h * 2);
    }
  }
  close() {
    const a = this.audio;
    a.stopSpeech();
    a.previewing = false;
    a.prefs();
  }
}

// A story beat remains readable even if an urgent warning superseded it.
// Slot data stores only event keys and time. Never put saved text into HTML.
function memoryPage(s, audio) {
  const cast = new Map(voiceCast().map((v) => [window.lines[v.takes[0]][0], v.art]));
  const list = Object.keys(s.voiceLog || {})
    .filter((k) => Object.hasOwn(window.lines, k))
    .reverse()
    .sort((a, b) => s.voiceLog[b] - s.voiceLog[a]);
  const canPlay = audio.on && audio.voicesOn && audio.voiceLevel > 0;
  const summary = 'В этом пути записано ' + list.length + ' из ' + Object.keys(window.lines).length + '. ';
  const prompt = canPlay
    ? 'Выберите реплику, чтобы услышать её ещё раз.'
    : 'Для прослушивания включите озвучку в меню паузы.';
  return (
    '<p>' +
    summary +
    prompt +
    '</p><div class="memories">' +
    list
      .map((k) => {
        const [name, words, duration] = window.lines[k];
        return (
          '<button class="memory" data-action="hear-' +
          k +
          '" aria-pressed="false" ' +
          (!canPlay ? 'disabled' : '') +
          '>' +
          cast.get(name) +
          '<span><b>' +
          name +
          '</b>' +
          words +
          '</span><small>' +
          Math.ceil(duration) +
          ' с ' +
          icon('voices') +
          '</small></button>'
        );
      })
      .join('') +
    '</div>'
  );
}
function replayLine(gui, code) {
  if (!Object.hasOwn(game.s.voiceLog || {}, code) || !Object.hasOwn(window.lines, code)) return;
  const audio = gui.audio;
  if (!audio.on || !audio.voicesOn || audio.voiceLevel <= 0) return;
  const active = gui.listeningBack && audio.lineCode === code;
  if (gui.listeningBack) audio.stopSpeech();
  gui.listeningBack = true;
  audio.previewing = true;
  audio.activate();
  audio.prefs();
  if (!active) audio.speak(code);
  refreshMemoryButtons(gui);
}
function refreshMemoryButtons(gui) {
  const key = gui.audio.lineCode;
  if (key === gui.selectedMemory) return;
  gui.selectedMemory = key;
  for (const item of $('panel').querySelectorAll('.memory')) {
    item.setAttribute('aria-pressed', String(item.dataset.action === 'hear-' + key));
  }
}
