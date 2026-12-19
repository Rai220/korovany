# Материалы «Корованов»

## Графический движок

[Планировщик кадров](src/engine.js), [проходы отрисовки](src/cinema.js), [трассировка](src/raytrace.js), [сглаживание по времени](src/temporal.js), [тональная кривая](src/optics.js) и [освещение для слабых устройств](src/shade.js) написаны для этой версии на JavaScript и GLSL. Для WebGL 2 и загрузки аватара используются библиотеки, указанные ниже. [Режимы и ограничения](ENGINE.md).

## Код и анимация

В этой версии [падение](src/fall.js) начинается с положения костей в момент удара. [Опора на рельеф](src/contact.js) рассчитывается по вершинам модели и закреплённым на скелете предметам. [Положение стоп и подола](src/stance.js), [износ доспехов и шерсть](src/patina.js), [распад Углекрыла](src/pyre.js) и [разрушаемые чаши](src/braziers.js) реализованы в игре. [Веса для стражи](tools/frontier/joints.py) рассчитаны заново на тех же исходных моделях.

[Съёмка на склоне](tools/film/ground.cjs) повторяет одну камеру и одинаковые направления удара в двух локальных версиях. [Звук ролика](tools/film/ground_mix.py) смонтирован из музыки и эффектов игры. В [сценах охоты](tools/film/quest.js) камера поставлена отдельно от камеры игрока.

Основой служит локальная игра `gpt-6.3-astra` из этого репозитория. Вариант `gpt-6.3-astra-goal` хранит ресурсы и сохранения отдельно. Соседние игры для работы не нужны.

Модель Риззи взята из проекта владельца `../rizzi_3d/fable_5_2/public/models/rizzi.vrm`. В метаданных модели указано авторство Konstantin / Rizzi project. В основе модели лежит AvatarSample_A, © pixiv Inc. [Условия для образцов VRoid](https://vroid.pixiv.help/hc/en-us/articles/4402394424089). Исходная версия файла сверена по SHA-256.

```text
9e98948bc0fca88b755911a8c2a54e03bc6fd72379211126b3bf961645bd5893
```

В [assets/rizzi.js](assets/rizzi.js) упакованы эта модель и 13 анимаций из рабочего дерева проекта Риззи. Все 14 двоичных файлов при распаковке совпали с исходными побайтово. В [src/rizzi](src/rizzi/) находятся адаптированные исходники аватара, мимики, жестов, бега, постановки ног и движений через препятствия. Использовалось текущее рабочее дерево, в том числе локальные изменения расчёта бега. Игровая физика, столкновения и управление общие с миром «Корованов». Тестовый полигон и физический движок Rapier в сборку не входят.

| Движения | Источник |
|---|---|
| idle_loop | [pixiv/ChatVRM](https://github.com/pixiv/ChatVRM) · [MIT](assets/credits/ChatVRM-MIT.txt) |
| walk, walk_brisk, jog, run | [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/) · 35_01, 08_01, 16_35, 09_01 · [конверсия BVH Брюса Хане](assets/credits/CMU.txt) |
| sprint, roll, crouch_idle, crouch_walk, slide_loop, dance, swim_idle, swim_fwd | Universal Animation Library, Quaternius · [CC0](assets/credits/LICENSE-UAL.txt) |

[Three.js r187](assets/three-LICENSE.txt), GLTFLoader и [@pixiv/three-vrm, @pixiv/three-vrm-animation](assets/credits/pixiv-three-vrm-MIT.txt) встроены в [assets/three.js](assets/three.js). Обёртка находится в [src/rizzi/runtime.js](src/rizzi/runtime.js). Её можно пересобрать через [tools/pack.mjs](tools/pack.mjs).

Шрифты [Cormorant Garamond](assets/cormorant-garamond-LICENSE.txt) и [Golos Text](assets/golos-text-LICENSE.txt) поставляются локально по SIL Open Font License.

## Каменный круг и движение

Для этого проекта написаны [переходы походки и стойка на склонах](src/stride.js), [движения меча](src/fencing.js), [ножны и положение рук](src/regalia.js), [поведение и позы соперников](src/rivals.js), [доспехи](src/honor.js), [след клинка](src/clash.js), [звуки боя](src/steel-sound.js) и [каменные дворы](src/court.js). Персонажи поединков используют модели из комплекта долины с переработанными весами скелета, материалами и украшениями. Три портрета в [assets/arena](assets/arena/) сняты в движке при помощи [opponents.cjs](tools/film/opponents.cjs). Сторонние игры послужили ориентирами по жанру и динамике. Их модели, движения и записи звука в комплект не входят.

[Сравнение](media/comparison.mp4) собрано из двух запусков проекта с общей съёмочной программой и местной музыкальной темой. [Поединок](media/duel.mp4) снят от извлечения клинка до экрана победы по последовательности нажатий. Звуковая дорожка получена из игрового графа Web Audio с тем же шагом, что у изображения.

[Распределение веса плаща](src/drape.js), [положение рук у огня](src/traversal.js) и [контакт копыт минотавра](src/giant.js) вычисляются в игре. Для переката используется исходная запись Риззи с дополнительным движением рук и экипировки.

[Налёт Углекрыла](media/raid.mp4) снят в самой игре. Первые двенадцать секунд воспроизводят [вступление](src/raid.js). Затем [съёмочная программа](tools/film/raid.cjs) ведёт камеру следом за Риззи и над водой. Основа [летящего дракона](src/wyrm.js) — модель black dragon из комплекта Mint. Крылья расправлены на копии сетки, добавлены шипы, чешуя, отдельное движение суставов и объёмное пламя. [Амбар](src/byre.js), двери и секции крыши построены из геометрии долины. Рёв, крылья, удар, топот и голоса коров используют местный банк звуков и синтез Web Audio.

## Голоса, музыка и съёмка

В 157 репликах звучит 21 голос. Четыре продавца в лавках общаются жестами. Все голоса вымышленные, созданы из словесных описаний при помощи [VoxCPM2](https://huggingface.co/openbmb/VoxCPM2). Эти синтетические записи задают тембры в последующих дублях [VoxCPM2](https://huggingface.co/mlx-community/VoxCPM2-bf16) и [Fish Audio S2 Pro](https://huggingface.co/mlx-community/fish-audio-s2-pro-8bit). В качестве образцов использовались только созданные для этой игры голоса. Данные и ограничения моделей описаны на их страницах. Тестовая сборка запускается с сайта и с диска. Синтез проходил на компьютере через MLX. В самой игре используются заранее подготовленные звуковые файлы. Веса нейросетей в проект не включены.

[Сценарий и настройки](tools/dubbing.json) · [Эталонные голоса](tools/actors/) · [Запись и сведение реплик](tools/voice.py) · [Готовые реплики](assets/voices.js) · [Озвучка без музыки](media/voices.mp3) · [Партитура четырёх тем](tools/music.py) · [Музыка](assets/music.js) · [Эффекты и воспроизведение](src/sound.js).

[Звон в пепле](media/hunt.mp4) и [сравнение долины](media/valley.mp4) сняты в движке. [Камера охоты](tools/film/quest.js) ставит персонажей на исходные места каждой главы. В сцене от вызова до гибели Углекрыла герой действует через игровое управление. Для [сопоставления двух редакций](tools/film/valley.cjs) выбран один и тот же текст и синхронное воспроизведение исходной записи для обеих лицевых анимаций. [Вышивка плаща](src/needle.js), [причёски](src/coifs.js), [накидки](src/mantles.js), [переправы](src/bridges.js) и [оформление ворот](src/gatehouse.js) строятся программно.

[Трейлер](media/korovany.mp4) собран из 14 игровых эпизодов. Съёмка сделана в 3D-движке игры. Есть обычный вид с интерфейсом и поставленные кадры с отдельной камерой. Для монтажа сделаны отдельная аранжировка игровой темы и сведение с репликами из игры. Некоторые места и персонажи показаны до их появления по сюжету.

[Первый угон](media/first-ride.mp4) записан в ходе одного заезда с клавиатурным управлением и обычной игровой камерой. [Скрипт](tools/film/player.cjs) получает аудио из Web Audio этой страницы. Ускорения времени, замены звуковой дорожки или перестановки действий в этой записи нет. [Кадр для галереи](assets/gallery.jpg) и [другие виды долины](media/stills/) получены в игре и из трейлера.

[Огни перевала](media/hearth.mp4) показывают пять движущихся игровых сцен. У костра Риззи использует ту же посадку и движения рук, что в обычной игре. В этом ролике своя звуковая дорожка из игровых записей и эффектов.

Для четырёх оригинальных тем использованы партии из [Versilian Studios Chamber Orchestra 2 Community Edition](https://versilian-studios.com/vsco-community/) под [CC0](https://creativecommons.org/publicdomain/zero/1.0/). [Выбор нот и сверка содержимого 97 WAV](tools/frontier/samples.py) опираются на [фиксированную версию библиотеки](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e). Из этой библиотеки также взяты удары колоколов и перкуссия. Музыкальные темы для долины, подземелья, схватки и ночного перегона переключаются в зависимости от происходящего.

### Полевые записи

В [банке окружения](assets/field.js) собраны фрагменты из следующих записей под [CC0](https://creativecommons.org/publicdomain/zero/1.0/). [Подготовка](tools/field.py) включает обрезку, частотную фильтрацию, выравнивание громкости и бесшовные переходы в петлях окружения.

| Звуки | Автор и запись |
|---|---|
| Коровы вблизи | JarredGibb · [Cow – Moo 1](https://freesound.org/people/JarredGibb/sounds/233130/), [2](https://freesound.org/people/JarredGibb/sounds/233129/), [3](https://freesound.org/people/JarredGibb/sounds/233128/) |
| Телёнок и стадо | Félix Blume · [Cow and calf](https://freesound.org/people/felix.blume/sounds/391026/) |
| Бубенцы в движении | aUREa · [Cowbells, Herd of Cows, Austrian Alps](https://freesound.org/people/aUREa/sounds/320677/) |
| Птицы и река | Thimras · [Park ambiences](https://opengameart.org/content/park-ambiences) |
| Сверчки | Defelozedd94 · [Crickets At Night](https://freesound.org/people/Defelozedd94/sounds/522298/) |
| Огонь | myLoop · [Fireplace](https://freesound.org/people/myLoop/sounds/852107/) |
| Дождь | Garuda1982 · [Rain in the forest](https://freesound.org/people/Garuda1982/sounds/536843/) |
| Животные и предупреждения | qubodup · [122183](https://freesound.org/people/qubodup/sounds/122183/), Breviceps · [479380](https://freesound.org/people/Breviceps/sounds/479380/) и [466830](https://freesound.org/people/Breviceps/sounds/466830/) |

[Банк эффектов](assets/wild/timbres.js) собран из полевых записей, отдельных ударных и звуков, рассчитанных по огибающим, шуму и резонансам. Исходники и обработка указаны в [timbres.py](tools/frontier/timbres.py).

## Риззи, жители и рисунки

Для главы «Волчий след» встроенный ImageGen создал [обложку](assets/saga/ride.webp), [волчатников](assets/saga/ambush.webp) и [эпилог](assets/saga/home.webp). В [журнале иллюстраций](tools/ART.md) указаны исходники и запросы. В бою модели, животные и эффекты движутся в трёхмерной сцене.

Для первой версии встроенный ImageGen создал шесть оригинальных изображений по [описаниям для художника](tools/frontier/illustrations.json).

- [Первая обложка](assets/pass.webp) опирается на предоставленный образ Риззи из `rizzi_3d/refs/rizzi-2-main-full-body-reference.png`. Её фрагмент служит портретом в интерфейсе.
- [Фронтальный вид](tools/frontier/portraits/gaze.png) служит исходником поверхности лица Риззи. В движке она прикреплена к голове исходного VRM. У лица есть отдельная геометрия глаз, губ, век и челюсти. Ветер, повороты и ускорение меняют положение прядей. Добавленные пластины, сапоги и пояс двигаются вместе с исходным скелетом.
- [Хозяева домов](tools/frontier/portraits/sixteen.png), [четыре союзника](tools/frontier/portraits/four.png) и [четыре торговца](tools/frontier/portraits/traders.png) дали основу для 24 отдельных трёхмерных лиц. Для говорящих жителей те же лица используются в журналах и разговорах.
- [Четыре герба на ткани](assets/loom.webp) используются на знамёнах, коврах и прилавках.

[MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/python) применялся только при сборке. В построении лиц использовано расположение треугольников [базовой модели MediaPipe](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj) с изменёнными вершинами, координатами текстуры, делением граней и добавленной мимикой. [Apache License 2.0](assets/credits/MediaPipe-Apache-2.0.txt). Игра не обращается к веб-камере.

## Пламя, горы и вода

В [pyro.cpp](tools/frontier/pyro.cpp) рассчитывается объём горячего газа. [fire.py](tools/frontier/fire.py) упаковывает плотность и яркость по времени. В игре [шейдер пламени](src/embers.js) вычисляет цвет и поглощение вдоль направления взгляда. Отдельно движутся угли, дым, искры и горячий воздух. [Рельеф гор](tools/frontier/ridges.py) и [волновые поля воды](tools/frontier/rapids.py) также рассчитываются при сборке. Привязка к местности и погоде происходит при игре.

В [каскадах](src/cascades.js) траектория каждой струи зависит от высоты и скорости на кромке. Брызги, пена, разлёт капель и туман рассчитываются на видеокарте. [Границы камней](src/banks.js) строятся по треугольникам у подножия водопадов. [Профили дороги и мостов](src/roads.js) согласованы с поверхностью рельефа.

## Модели, текстуры и панорамы

В [реестре](tools/frontier/sources.json) сохранены адреса, авторские страницы, размеры и SHA-256 всех входных файлов. [Рецепты упаковки](tools/frontier/packs.json) задают 63 игровые модели или детали. У одного предмета может быть несколько частей. [Код сборки](tools/frontier/foundry.py) меняет масштаб, ориентацию и число треугольников, готовит уровни детализации и запекает цвет. Скелеты, веса, движения, сёдла, упряжь, плащи и динамические детали собираются в движке. Ни код, ни модели, ни музыка из серии Zelda не использовались.

### Mint

Использованы материалы [библиотеки Mint](https://mint.gg/free-3d-models) с пометкой [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Ссылки ведут на страницы конкретных моделей.

**Стада и противники**

[black dragon](https://mint.gg/free-3d-models/black-dragon) · [brown swiss cow](https://mint.gg/free-3d-models/brown-swiss-cow) · [calf](https://mint.gg/free-3d-models/calf) · [dairy cow](https://mint.gg/free-3d-models/dairy-cow) · [dire wolf](https://mint.gg/free-3d-models/dire-wolf) · [giant spider monster](https://mint.gg/free-3d-models/giant-spider-monster) · [hereford cow](https://mint.gg/free-3d-models/hereford-cow) · [highland cow](https://mint.gg/free-3d-models/highland-cow) · [minotaur creature](https://mint.gg/free-3d-models/minotaur-creature)

**Люди**

[armored skeleton knight](https://mint.gg/free-3d-models/armored-skeleton-knight) · [barbarian warrior character](https://mint.gg/free-3d-models/barbarian-warrior-character) · [dark elf warrior](https://mint.gg/free-3d-models/dark-elf-warrior) · [elf mage character](https://mint.gg/free-3d-models/elf-mage-character) · [fantasy paladin character](https://mint.gg/free-3d-models/fantasy-paladin-character) · [female fantasy warrior](https://mint.gg/free-3d-models/female-fantasy-warrior) · [female knight in armor](https://mint.gg/free-3d-models/female-knight-in-armor) · [female sorceress](https://mint.gg/free-3d-models/female-sorceress) · [female viking warrior](https://mint.gg/free-3d-models/female-viking-warrior) · [hooded necromancer character](https://mint.gg/free-3d-models/hooded-necromancer-character) · [hooded rogue assassin](https://mint.gg/free-3d-models/hooded-rogue-assassin) · [medieval archer character](https://mint.gg/free-3d-models/medieval-archer-character) · [medieval blacksmith character](https://mint.gg/free-3d-models/medieval-blacksmith-character) · [medieval innkeeper character](https://mint.gg/free-3d-models/medieval-innkeeper-character) · [medieval knight character](https://mint.gg/free-3d-models/medieval-knight-character) · [medieval monk in brown robe](https://mint.gg/free-3d-models/medieval-monk-in-brown-robe) · [medieval peasant farmer](https://mint.gg/free-3d-models/medieval-peasant-farmer) · [medieval peasant woman](https://mint.gg/free-3d-models/medieval-peasant-woman) · [medieval queen character](https://mint.gg/free-3d-models/medieval-queen-character) · [vampire hunter](https://mint.gg/free-3d-models/vampire-hunter)

**Здания и обоз**

[ancient ruins](https://mint.gg/free-3d-models/ancient-ruins) · [castle ruins](https://mint.gg/free-3d-models/castle-ruins) · [dark fantasy castle](https://mint.gg/free-3d-models/dark-fantasy-castle) · [dwarven mountain gate](https://mint.gg/free-3d-models/dwarven-mountain-gate) · [fantasy rune stone](https://mint.gg/free-3d-models/fantasy-rune-stone) · [medieval house](https://mint.gg/free-3d-models/medieval-house) · [medieval iron chandelier](https://mint.gg/free-3d-models/medieval-iron-chandelier) · [medieval stone castle](https://mint.gg/free-3d-models/medieval-stone-castle) · [medieval stone watchtower](https://mint.gg/free-3d-models/medieval-stone-watchtower) · [medieval stone well](https://mint.gg/free-3d-models/medieval-stone-well) · [medieval timber frame house](https://mint.gg/free-3d-models/medieval-timber-frame-house) · [medieval windmill](https://mint.gg/free-3d-models/medieval-windmill) · [medieval wooden barrel](https://mint.gg/free-3d-models/medieval-wooden-barrel) · [medieval wooden cart](https://mint.gg/free-3d-models/medieval-wooden-cart) · [medieval wooden supply crate](https://mint.gg/free-3d-models/medieval-wooden-supply-crate) · [medieval wooden throne](https://mint.gg/free-3d-models/medieval-wooden-throne) · [viking longhouse](https://mint.gg/free-3d-models/viking-longhouse)

### Poly Haven

Текстуры, панорамы и объекты предоставлены [Poly Haven](https://polyhaven.com/) на условиях [CC0](https://polyhaven.com/license). Из снимков растительности в игре формируются отдельные ветви и пучки травы. Фотографии неба подготовлены для панорамного отображения. Поверхности используются с картами цвета и нормалей.

**Небо**

[kloofendal 48d partly cloudy puresky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) · [kloofendal overcast puresky](https://polyhaven.com/a/kloofendal_overcast_puresky) · [qwantani moonrise puresky](https://polyhaven.com/a/qwantani_moonrise_puresky) · [wasteland clouds puresky](https://polyhaven.com/a/wasteland_clouds_puresky)

**Листва**

[fern 02](https://polyhaven.com/a/fern_02) · [fir tree 01](https://polyhaven.com/a/fir_tree_01) · [grass bermuda 01](https://polyhaven.com/a/grass_bermuda_01) · [grass medium 01](https://polyhaven.com/a/grass_medium_01) · [tree small 02](https://polyhaven.com/a/tree_small_02)

**Предметы и скалы**

[brass pot 01](https://polyhaven.com/a/brass_pot_01) · [brass pot 02](https://polyhaven.com/a/brass_pot_02) · [ceramic pot](https://polyhaven.com/a/ceramic_pot) · [coastal cliff 04](https://polyhaven.com/a/coastal_cliff_04) · [dead tree trunk](https://polyhaven.com/a/dead_tree_trunk) · [food apple 01](https://polyhaven.com/a/food_apple_01) · [gallinera chair](https://polyhaven.com/a/gallinera_chair) · [rock face 01](https://polyhaven.com/a/rock_face_01) · [rock moss set 01](https://polyhaven.com/a/rock_moss_set_01) · [round wooden table 01](https://polyhaven.com/a/round_wooden_table_01) · [treasure chest](https://polyhaven.com/a/treasure_chest) · [tree stump 01](https://polyhaven.com/a/tree_stump_01) · [wooden bookshelf worn](https://polyhaven.com/a/wooden_bookshelf_worn)

**Материалы**

[brown leather](https://polyhaven.com/a/brown_leather) · [brown mud dry](https://polyhaven.com/a/brown_mud_dry) · [brown mud rocks 01](https://polyhaven.com/a/brown_mud_rocks_01) · [dark rock 02](https://polyhaven.com/a/dark_rock_02) · [fabric leather 01](https://polyhaven.com/a/fabric_leather_01) · [forest ground 04](https://polyhaven.com/a/forest_ground_04) · [grass ground](https://polyhaven.com/a/grass_ground) · [grass path 3](https://polyhaven.com/a/grass_path_3) · [medieval wood](https://polyhaven.com/a/medieval_wood) · [metal plate 02](https://polyhaven.com/a/metal_plate_02) · [mossy rock](https://polyhaven.com/a/mossy_rock) · [mossy stone wall](https://polyhaven.com/a/mossy_stone_wall) · [old stone wall](https://polyhaven.com/a/old_stone_wall) · [pine bark](https://polyhaven.com/a/pine_bark) · [poly wool herringbone](https://polyhaven.com/a/poly_wool_herringbone) · [rock face 04](https://polyhaven.com/a/rock_face_04) · [roof slates 02](https://polyhaven.com/a/roof_slates_02) · [rough linen](https://polyhaven.com/a/rough_linen) · [rusty metal 03](https://polyhaven.com/a/rusty_metal_03) · [slate floor 03](https://polyhaven.com/a/slate_floor_03)

[Повторная сборка](tools/frontier/README.md) · [Контрольные суммы готовой игры](tests/results/runtime.sha256)
