#!/bin/bash
# The films of the title, from the pictures film.cjs and holo.cjs left (docs/title-film-2026-12-30.md): make.sh film PICTURES OUT | make.sh holo PICTURES OUT KEY …
# Needs ffmpeg with libx264, libsvtav1 and libwebp. Each film: OUT/name.mp4 (H.264), name-av1.mp4 (AV1, 10 bit), name.webp (its first picture).
set -e; WHAT=$1; IN=$2; OUT=$3; shift 3; mkdir -p "$OUT"
h264() { ffmpeg -v error -y -i "$1" -an -c:v libx264 -preset veryslow -crf "$3" -maxrate "$4" -bufsize "$5" -profile:v high -level 3.2 -pix_fmt yuv420p -x264-params aq-mode=3:deblock=0,0 -color_range tv -movflags +faststart "$2.mp4"; }
av1() { ffmpeg -v error -y -i "$1" -an -c:v libsvtav1 -preset 4 -crf "$3" -g 240 -pix_fmt yuv420p10le -svtav1-params tune=0:lp=${LP:-0} -color_range tv -movflags +faststart "$2-av1.mp4"; }
still() { ffmpeg -v error -y -i "$1" -frames:v 1 -c:v libwebp -quality "$3" "$2.webp"; }
MASTER=$(mktemp -d); trap 'rm -r -- "$MASTER"' EXIT; BT='-colorspace bt709 -color_primaries bt709 -color_trc bt709'
if [ "$WHAT" = film ]; then
  # Cuts of 14 pictures (0.6 s) laid over one another; the last goes over into the first 14 of the first scene, and the film begins behind them: no jump where it starts anew.
  X=14; S=(dawn ring docks guns landing wings); I=(-framerate 24 -start_number $X -i "$IN/dawn_%04d.jpg"); F='[0:v]setsar=1[a0];'; T=$(($(ls "$IN"/dawn_*.jpg | wc -l) - X)); n=0
  for s in "${S[@]:1}"; do I+=(-framerate 24 -i "$IN/${s}_%04d.jpg"); n=$((n+1)); F+="[$n:v]setsar=1[b$n];[a$((n-1))][b$n]xfade=transition=fade:duration=$X/24:offset=$((T-X))/24[a$n];"; T=$((T-X+$(ls "$IN"/${s}_*.jpg | wc -l))); done
  I+=(-framerate 24 -t 0.5833 -i "$IN/dawn_%04d.jpg"); n=$((n+1)); F+="[$n:v]setsar=1[b$n];[a$((n-1))][b$n]xfade=transition=fade:duration=$X/24:offset=$((T-X))/24,eq=contrast=1.04:gamma=1.16:saturation=1.08,vignette=PI/9,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p10le"
  F=$(echo "$F" | perl -pe 's/=(\d+)\/24/sprintf("=%.5f",$1\/24)/ge')
  ffmpeg -v error -y "${I[@]}" -filter_complex "$F" $BT -c:v ffv1 "$MASTER/m.mkv"; h264 "$MASTER/m.mkv" "$OUT/film" "${CRF:-25}" 1900k 3800k & av1 "$MASTER/m.mkv" "$OUT/film" "${ACRF:-38}" & wait; still "$MASTER/m.mkv" "$OUT/film" 74
  # Silent automatic fallback for the splash on phones that refuse video autoplay.
  ffmpeg -v error -y -i "$OUT/film.mp4" -an -vf 'fps=10,scale=640:360:flags=lanczos' -c:v libwebp_anim -quality 54 -compression_level 4 -loop 0 "$OUT/film-loop.webp"
else for k in "$@"; do
  # The half second behind the full turn is laid over the start.
  P="$IN/$k/%04d.jpg"; X=10; N=$(($(ls "$IN/$k" | wc -l) - X))
  ffmpeg -v error -y -framerate 20 -i "$P" -framerate 20 -start_number $N -i "$P" -filter_complex "[0:v]trim=end_frame=$N,split[p][q];[p]trim=end_frame=$X[h];[q]trim=start_frame=$X,setpts=PTS-STARTPTS[r];[1:v][h]blend=all_expr='A+(B-A)*(N+0.5)/$X'[l];[l][r]concat=n=2,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p10le" $BT -c:v ffv1 "$MASTER/$k.mkv"
  h264 "$MASTER/$k.mkv" "$OUT/$k" "${CRF:-33}" 700k 1400k; av1 "$MASTER/$k.mkv" "$OUT/$k" "${ACRF:-56}"; still "$MASTER/$k.mkv" "$OUT/$k" 72; rm -- "$MASTER/$k.mkv"; echo "$k"
done; fi
