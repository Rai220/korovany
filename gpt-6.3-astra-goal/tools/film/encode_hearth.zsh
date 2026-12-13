#!/bin/zsh
set -e
cd "${FILM_WORK:-raw}"
ffmpeg -threads 2 -filter_threads 2 -nostdin -hide_banner -loglevel error -y -f concat -safe 0 -i clips.txt -i fire-bus.wav \
  -vf 'fade=in:st=0:d=0.33,fade=out:st=20.35:d=0.65' \
  -c:v libx264 -preset medium -crf 17 -maxrate 12480k -bufsize 17660k -threads 3 -g 120 \
  -profile:v high -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:a aac -b:a 192k -ar 48000 -movflags +faststart -metadata title='Корованы · Огни перевала' -metadata comment='Пять эпизодов из игры' hearth.mp4
ffprobe -v error -show_entries 'stream=codec_name,nb_frames,r_frame_rate,duration,width,height,channels:format=size,duration' -of compact hearth.mp4
