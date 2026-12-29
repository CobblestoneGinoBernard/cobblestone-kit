#!/bin/bash
# One finished video: bash engine/make.sh <scene> <short|wide|360> out.mp4   (picture, game sounds, and for 360 the label that tells YouTube it is 360)
set -e; S=$1; F=$2; O=$3; case $O in /*) ;; *) O=$PWD/$O;; esac; cd "$(dirname "$0")/.."; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
case $F in short|wide) fps=60; n=4;; 360) fps=60; n=3;; *) echo "Say short, wide or 360"; exit 1;; esac
FORMAT=$F node engine/render.mjs "$S" video $fps "$T/a.mp4" $n 2>/dev/null
python3 engine/mix.py "$T/a.mp4" "$T/b.mp4"
if [ $F = 360 ]; then (cd tools && python3 spatialmedia -i "$T/b.mp4" "$O" >/dev/null && python3 spatialmedia "$O" | grep -q "ProjectionType = equirectangular" && echo "360 label: ok"); else cp "$T/b.mp4" "$O"; fi
ffprobe -v error -select_streams v -show_entries stream=width,height,r_frame_rate,duration -of csv=p=0 "$O"
