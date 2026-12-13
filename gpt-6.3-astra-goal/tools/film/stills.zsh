#!/bin/zsh
# Extract the in-engine shots from the final edited clips, including the
# combat UI. No model rendering or image service is required here.
set -eu
target=media/stills
mkdir -p "$target"
extract_cutscene_frame() {
  ffmpeg -v error -nostdin -y -ss "$2" -threads 2 -i "media/$1.mp4" -frames:v 1 -q:v 2 -threads 1 "$3"
}
extract_cutscene_frame hunt 2.54 "$target/token.jpg"
extract_cutscene_frame hunt 7.12 "$target/oath.jpg"
extract_cutscene_frame hunt 33.61 "$target/hunt.jpg"
extract_cutscene_frame hunt 51.95 "$target/ember-finish.jpg"
extract_cutscene_frame hunt 54.36 "$target/last-flight.jpg"
extract_cutscene_frame hunt 56.75 "$target/pyre.jpg"
extract_cutscene_frame ground 2.51 "$target/guard-slope.jpg"
extract_cutscene_frame ground 15.21 "$target/giant-slope.jpg"
extract_cutscene_frame ground 8.72 "$target/livery.jpg"
extract_cutscene_frame valley 1.39 "$target/cast.jpg"
extract_cutscene_frame valley 22.72 "$target/followers.jpg"
extract_cutscene_frame valley 26.34 "$target/wall.jpg"
extract_cutscene_frame valley 30.21 "$target/mill.jpg"
ffmpeg -threads 1 -filter_threads 1 -v error -nostdin -y -ss 30.69 -i media/hunt.mp4 -frames:v 1 -vf 'scale=1192:-2' -q:v 2 -threads 1 assets/arena/hunt.jpg
extract_cutscene_frame raid 5.67 "$target/attack.jpg"
extract_cutscene_frame raid 8.21 "$target/escape.jpg"
extract_cutscene_frame raid 13.25 "$target/bridge-rise.jpg"
extract_cutscene_frame raid 16.83 "$target/cascade.jpg"
extract_cutscene_frame raid 20.53 "$target/crest.jpg"
extract_cutscene_frame korovany 4.35 assets/gallery.jpg
extract_cutscene_frame korovany 13.98 "$target/bridge.jpg"
extract_cutscene_frame korovany 20.39 "$target/iva.jpg"
extract_cutscene_frame korovany 22.68 "$target/palace.jpg"
extract_cutscene_frame korovany 24.85 "$target/chimes.jpg"
extract_cutscene_frame korovany 28.22 "$target/drake.jpg"
extract_cutscene_frame korovany 35.47 "$target/glider.jpg"
extract_cutscene_frame korovany 46.64 "$target/sky.jpg"
extract_cutscene_frame hearth 6.35 "$target/camp.jpg"
extract_cutscene_frame hearth 18.47 "$target/relay.jpg"
extract_cutscene_frame duel 8.94 "$target/duel.jpg"
magick montage -limit thread 2 assets/gallery.jpg "$target/bridge.jpg" "$target/glider.jpg" \
  "$target/oath.jpg" "$target/chimes.jpg" "$target/hunt.jpg" \
  "$target/camp.jpg" "$target/duel.jpg" "$target/sky.jpg" \
  -tile 3x3 -geometry '1024x576+3+3' -background '#171410' -quality 93 "$target/valley.jpg"
