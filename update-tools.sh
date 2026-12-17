#!/bin/sh
# Copy the latest builds of the hosted tools into this site.
set -e
cd "$(dirname "$0")"
SRC=../..
rm -rf fidget-studio && mkdir fidget-studio && cp "$SRC/FidgetStudio/dist/"* fidget-studio/
mkdir -p spiral-studio && cp "$SRC/SpiralStudio/Spiral Studio.html" spiral-studio/index.html
echo "Tools updated. Now: git add -A && git commit -m 'Update tools' && git push"
