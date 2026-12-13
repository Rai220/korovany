'use strict';
// Keep the trailer music sheet and web captions on one clock. The gameplay
// clip already includes the actual live subtitles rendered by the HUD.
const filmCues = [
  [3.608, 'intro'],
  [9.021, 'steal'],
  [19.565, 'task'],
  [23.1, 'echo'],
  [26.714, 'award2'],
  [30.554, 'licence'],
  [33.88, 'jewel'],
  [37.875, 'storm'],
  [40.916, 'ashDuel'],
  [45.71, 'award1'],
  [50.91, 'win'],
];
const huntCues = [
  [0.584, 'ashBell'],
  [5.174, 'ashOath'],
  [11.124, 'ashCall'],
  [17.412, 'ashThird'],
  [22.538, 'ashHerd'],
  [26.773, 'ashDuel'],
  [31.622, 'ashRing'],
  [35.14, 'ashBreak'],
  [38.541, 'ashFury'],
  [53.166, 'ashDead'],
  [59.674, 'ashAfter'],
];
const valleyCues = [
  [0.171, 'iva'],
  [5.371, 'ratmir'],
  [10.271, 'bron'],
  [15.171, 'lavr'],
];
function theatre() {
  return (
    '<div class="reelChoices">' +
    action('show-raid', 'Налёт и каскады · 0:24') +
    action('show-hunt', 'Охота · 1:07') +
    action('show-reel', 'Трейлер · 0:55') +
    action('show-valley', 'Долина · 0:46') +
    action('show-duel', 'Поединок · 0:26') +
    action('show-match', 'Сравнение · 0:39') +
    action('show-play', 'Первый угон · 0:40') +
    action('show-fire', 'Огни · 0:21') +
    action('show-ground', 'Физика · 0:35') +
    '</div>' +
    '<video id="preview" autoplay playsinline controls preload="none"></video>' +
    '<div class="clipInfo"><small id="clipNote"></small><a class="fileLink" id="clipFile" download>Скачать ролик</a></div>'
  );
}
function watchClip(movie, audio) {
  const playthrough = movie === 'play',
    captioned = ['reel', 'raid', 'hunt', 'valley'].includes(movie);
  const video = $('preview');
  if (!video) return;
  const file =
    'media/' +
    {
      raid: 'raid',
      hunt: 'hunt',
      valley: 'valley',
      reel: 'korovany',
      play: 'first-ride',
      fire: 'hearth',
      duel: 'duel',
      match: 'comparison',
      ground: 'ground',
    }[movie] +
    '.mp4';
  if (video.getAttribute('src') === file) return;
  video.pause();
  video.muted = !audio.on;
  video.src = file;
  $('clipFile').href = file;
  $('clipNote').textContent =
    movie === 'ground'
      ? 'Падения, доспехи и финал охоты · до и после'
      : movie === 'hunt'
        ? 'Звон в пепле · спойлеры финала охоты'
        : movie === 'valley'
          ? 'Герои, союзники и дороги · до и после'
          : movie === 'raid'
            ? 'Углекрыл · побег корована · водопады Ивы'
            : movie === 'duel'
              ? 'Маршал Астор · полный бой · 1080p'
              : movie === 'match'
                ? 'Движение и рельеф · 13 сцен'
                : playthrough
                  ? 'Непрерывная запись игры · звук и интерфейс'
                  : captioned
                    ? 'Игровые сцены · 1080p · 60 кадров/с'
                    : 'Огни перевала · 1080p · 60 кадров/с';
  for (const button of $('panel').querySelectorAll('.reelChoices button')) {
    const selected = button.dataset.action === 'show-' + movie;
    button.setAttribute('aria-pressed', String(selected));
    button.classList.toggle('selected', selected);
  }
  if (video.textTracks && window.VTTCue) {
    const track = video.textTracks[0] || video.addTextTrack?.('subtitles', 'Русский', 'ru');
    if (track) {
      track.mode = 'hidden';
      while (track.cues?.length) track.removeCue(track.cues[0]);
      if (captioned)
        for (const [time, key] of movie === 'hunt'
          ? huntCues
          : movie === 'valley'
            ? valleyCues
            : movie === 'raid'
              ? [[0.136, 'intro']]
              : filmCues) {
          const line = window.lines[key];
          track.addCue(new VTTCue(time, time + line[2], line[0] + '   ' + line[1]));
        }
      track.mode = !captioned ? 'disabled' : video.muted ? 'showing' : 'hidden';
    }
  }
  video.play().catch(() => {});
}
