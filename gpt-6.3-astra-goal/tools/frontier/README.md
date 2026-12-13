# Как собраны долина, огонь и персонажи

**Для игры достаточно открыть [index.html](../../index.html).** Эти инструменты работают только при подготовке ресурсов. Готовые файлы читаются с диска без запуска Python, подключения к сервисам и доступа к камере.

## Проверка ресурсов

Команды выполняются в корне `gpt-6.3-astra-goal`. При сборке использованы Python 3.12, ImageMagick 7 с WebP, ffmpeg с libmp3lame, curl, компилятор с C++17 и macOS на Apple Silicon. Сборка пламени на Mac использует Grand Central Dispatch. На других платформах поддерживается последовательный расчёт.

```bash
export WORK="$HOME/Library/Caches/korovany-frontier"
mkdir -p "$WORK"
uv venv --python 3.12 "$WORK/env"
source "$WORK/env/bin/activate"
uv pip install -r tools/frontier/build-requirements.txt
python tools/frontier/fetch.py "$WORK"
export VALLEY_AUDIO="$WORK/orchestra"
python tools/frontier/samples.py
```

Первое заполнение каталога требует сети. [Реестр](sources.json) содержит 157 файлов с размерами, контрольными суммами SHA-256 и ссылками. Утилита использует только совпавшие файлы. 97 оркестровых записей сверяются отдельно по размеру и идентификатору Git из дерева VSCO 2 CE. Если поставщик сменил файл, проверьте новую редакцию и её условия перед изменением реестра. [Список источников](../../CREDITS.md) включает музыку, звуки, объекты, фотографии поверхностей, базовую геометрию лица и сведения об аватаре.

После заполнения каталога можно отключиться от сети.

```bash
python tools/frontier/fetch.py "$WORK" --check
VALLEY_AUDIO="$WORK/orchestra" python tools/frontier/samples.py --check
python tools/frontier/rebuild.py "$WORK"
```

Последняя команда проверит исходники и соберёт ресурсы во временном каталоге с пустым кешем конвертации. Она сравнит 16 файлов из `assets/wild` и `assets/music.js` с поставкой побайтово. Промежуточные музыкальные WAV остаются в `$WORK/orchestra/masters`. Двоичный результат может зависеть от версии системных кодеков, архитектуры чипа и оптимизаций компилятора.

Чтобы заменить установленные файлы после изменения материалов или рецептов, запустите `python tools/frontier/rebuild.py "$WORK" --write`. После замены повторите [проверки](../../PLAYTEST.md).

## Источники и преобразования

| Что хочется изменить | Где это сделано |
|---|---|
| Пропорции, варианты и детализация 63 моделей и деталей | [packs.json](packs.json) и [foundry.py](foundry.py). Декодирование в [forge.js](../../src/forge.js) |
| Кожа, трава, шерсть, древесина, камень, небо и ткань | [surfaces.py](surfaces.py), [materials.js](../../src/materials.js), [grove.js](../../src/grove.js) и [botany.js](../../src/botany.js) |
| Лица Риззи, жителей и торговцев | [Исходные портреты](portraits/), [portrait.py](portrait.py) и [casting.py](casting.py). Описания иллюстраций в [illustrations.json](illustrations.json) |
| Суставы бойцов и привязка доспехов | [joints.py](joints.py) строит из готового `folk.js` три набора весов для восьми моделей. Применение в [actors.js](../../src/actors.js), [honor.js](../../src/honor.js) и [rivals.js](../../src/rivals.js) |
| Суставы животных и монстров, упряжь и одежда | [cattle.js](../../src/cattle.js), [monsters.js](../../src/monsters.js), [harness.js](../../src/harness.js) и [tailor.js](../../src/tailor.js) |
| Опора для деревьев и камней, стыки уровней детализации | [footings.js](../../src/footings.js), [level.js](../../src/level.js) и [summits.js](../../src/summits.js) |
| Высокие гребни, эрозия и волны | [ridges.py](ridges.py) и [rapids.py](rapids.py). Игровая поверхность и перепады высоты в [land.js](../../src/land.js) |
| Оркестровка и предметные звуки | [music.py](../music.py), [timbres.py](timbres.py) и [field.py](../field.py). Записи окружения в `assets/field.js` собраны отдельно |
| Движения Риззи и речевые дубли | [pack.mjs](../pack.mjs) и [руководство по озвучке](../VOICES.md). Их установка не входит в `rebuild.py` |

## Как изменить огонь

[pyro.cpp](pyro.cpp) рассчитывает движение нагретого газа, перенос тепла, завихрения и давление. В одном такте хранится 56 × 92 × 56 значений. [fire.py](fire.py) собирает 64 такта в атлас R8, упаковывает его и сохраняет изменение силы света. Объём целиком занимает 18 464 768 байт после распаковки.

Отдельная пересборка объёма на Mac перезаписывает `assets/wild/fire.js`.

```bash
clang++ -std=c++17 -O3 -ffast-math -fblocks tools/frontier/pyro.cpp -o "$WORK/plume"
"$WORK/plume" > "$WORK/plume.r8"
python tools/frontier/fire.py "$WORK/plume.r8"
node tests/run.cjs flame camp relay
```

Сама игра интерполирует два соседних состояния. [Огонь](../../src/embers.js) учитывает глубину вдоль луча, ветер, расстояние, затухание, угли, искры и дым. [Оптика](../../src/optics.js) преломляет фон над ближайшим источником тепла. [Освещение](../../src/living.js) связывает ближние источники с изменением яркости. В режиме «Скорость» меньше шагов на луч, без дополнительной обработки кадра.
