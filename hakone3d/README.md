# 箱根園ゴルフ場 3D（検証用）
既存アプリとは独立。localStorage・Service Worker・外部通信は使わない。

- `dist/common/` 共通部品（コース全体・遠景・樹木・雲・`course.json`） / `dist/holes/h01〜h18.glb` ホール別
- `viewer/` 検証用ビューア（`viewer/vendor/three-view.min.js` は three.js の使う部分だけ）
- `pipeline/` 生成と検証のスクリプト / `data/` 元データ / `verify/` 照合結果と画面写真 / `build/` 途中ファイル（作り直せる）

## 見る
```bash
node pipeline/serve.mjs 8080
```
ブラウザで http://localhost:8080/viewer/index.html

## 作り直す
```bash
npm install
```
```bash
python3 -m venv .venv && .venv/bin/pip install -r pipeline/requirements.txt
```
```bash
PY=.venv/bin/python sh build.sh
```
`data/dem/` は配布に含めていないので、作り直すときは build.sh の前に地理院の標高を取得する（取得しないと仮の Copernicus になる）:
```bash
.venv/bin/python pipeline/fetch_dem.py gsi
```
樹木の位置（`data/trees_photo.json`）は保存済み。写真から拾い直すときだけ `pipeline/check_photo.py` → `pipeline/detect_trees.py` を実行。

表示の検証（Playwright が必要）:
```bash
NODE_PATH=$(npm root -g) node pipeline/ui_test.mjs
```

## データ
座標は `course.json` の `crs`（中心 35.2112N 139.0207E、X=東・Y=標高・Z=-北、単位m）。`holes[n].official`＝公式ヤード、`greens[].geomYd`＝幾何距離（参考）、`greenMode`・`pin:null`＝当日未確定。

## 出典（公開時も必ず残す）
© OpenStreetMap contributors（ODbL、Overture Maps経由）／標高: 地理院タイル（標高タイル・シームレス空中写真）を加工して作成（https://maps.gsi.go.jp/development/ichiran.html）または Copernicus DEM（仮のとき）／遠景: Terrain Tiles（AWS Open Data）／three.js・meshoptimizer（MIT）
