#!/bin/zsh
set -e
cd "${FILM_WORK:-raw}"
video=(-f concat -safe 0 -i clips.txt)
movie=film
finish=54.22
title='Корованы • Риззи и Небесный звон'
if [[ "${HUNT:-0}" == 1 ]];then
 movie=hunt
 finish=66.22
 title='Корованы • Звон в пепле'
fi
opts=(-vf "fade=t=in:st=0:d=0.425,fade=t=out:st=${finish}:d=0.766" -c:v libx264 -preset medium -b:v 6240k -maxrate 9480k -bufsize 11680k -threads 3 -g 120 -profile:v high -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709)
ffmpeg -threads 2 -filter_threads 2 -y -nostdin -hide_banner -loglevel warning "${video[@]}" "${opts[@]}" -an -pass 1 -f null /dev/null
ffmpeg -threads 2 -filter_threads 2 -y -nostdin -hide_banner -loglevel warning "${video[@]}" -i mix.wav "${opts[@]}" -pass 2 -c:a aac -b:a 192k -ar 48000 -movflags +faststart -metadata title="$title" -metadata comment='Кадры из игры gpt-6.3-astra-goal' "$movie.mp4"
ffprobe -v error -show_entries 'stream=codec_name,nb_frames,r_frame_rate,duration,width,height,channels:format=size,duration' -of compact "$movie.mp4"
