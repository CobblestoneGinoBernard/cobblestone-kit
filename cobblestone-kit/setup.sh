#!/bin/bash
# Makes the kit ready on Linux or Mac: bash cobblestone-kit/setup.sh
# Minecraft's own files are not included. The README says which ones you need and where they go.
set -e; cd "$(dirname "$0")"
for f in x/assets/minecraft/textures snd/dig_wood1.ogg skin.png; do
  [ -e "$f" ] || { echo "Missing: cobblestone-kit/$f. See 'Minecraft files' in the README."; exit 1; }
done
[ -d node_modules/three ] || npm ci --no-audit --no-fund
python3 -c 'import numpy' 2>/dev/null || python3 -m pip install -q numpy
FORMAT=360 node engine/check.mjs scene-formats
