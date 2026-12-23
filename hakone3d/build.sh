#!/bin/sh
# 全工程の再実行。例: PY=.venv/bin/python sh build.sh   （標高を地理院に替えるとき: 先に $PY pipeline/fetch_dem.py gsi）
set -e; cd "$(dirname "$0")"; PY=${PY:-python3}; export NODE_PATH="$(npm root -g)"; mkdir -p build dist/holes dist/common
[ -f data/osm.json ] || $PY pipeline/fetch_osm.py
[ -f data/dem/far12.npz ] || $PY pipeline/fetch_dem.py far
[ -f data/dem/gsi5a.npz ] || [ -f data/dem/cop30.npz ] || $PY pipeline/fetch_dem.py copernicus
$PY pipeline/build_geo.py > build/geo.log
node pipeline/export.mjs | grep -v prune > build/export.log
[ -f dist/common/clouds.webp ] || $PY pipeline/make_clouds.py
[ -f dist/common/tree_atlas.webp ] || { node pipeline/bake_atlas.mjs; $PY pipeline/atlas_webp.py; }
$PY pipeline/verify_trees.py; node pipeline/dump.mjs; $PY pipeline/verify.py
