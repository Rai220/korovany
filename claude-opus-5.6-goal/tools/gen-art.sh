#!/bin/zsh
# Ассеты игры через Antigravity CLI (agy), инструмент generate_image (Nano Banana).
# Запуск в обычном Терминале: ./tools/gen-art.sh   Готовые файлы пропускаются, повторный запуск докачивает остальное.
cd ${0:A:h}; mkdir -p art-raw art-log; OUT=$PWD/art-raw
have() { local f=($OUT/$1.(png|jpg|jpeg|webp)(N)); (( $#f )) }
one() {
  local name=${1%%$'\t'*} prompt=${1#*$'\t'}
  have $name && return
  echo "→ $name"
  agy -p "Call the generate_image tool exactly once with the prompt between <<< and >>>. Then copy the resulting image file, unmodified, to $OUT/$name.png (keep its real extension if it is jpg or webp). Do nothing else, do not draw the image with code. <<<$prompt>>>" --add-dir $PWD --mode accept-edits > art-log/$name.log 2>&1 </dev/null
  have $name && echo "✓ $name" || echo "… $name: не скопировано, поищу в конце (tools/art-log/$name.log)"
}
lines=("${(@f)$(<art-prompts.tsv)}")
[[ -n $1 ]] && lines=("${(@M)lines:#$1*}")
missing() { local l; todo=(); for l in $lines; do have ${l%%$'\t'*} || todo+=("$l"); done }
missing
for round in 1 2 3 4 5; do   # сервер бывает перегружен (503), поэтому несколько кругов
  (( $#todo )) || break
  (( round > 1 )) && { echo "Круг $round: осталось $#todo, пауза 30 с"; sleep 30; }
  for l in $todo; do while (( ${#jobstates} >= 3 )); do sleep 1; done; one "$l" & done; wait
  python3 collect-art.py   # agy иногда рисует картинку, но не копирует её
  missing
done
echo "Готово: осталось $#todo"
