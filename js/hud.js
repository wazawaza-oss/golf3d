/* golf3d — hud: redrawing everything on screen (refresh), the crosshair, and the distance panel at the top
   Plain scripts loaded in order from index.html (no build step); they share top-level names. */
"use strict";

/* ================= rendering ================= */
function refresh() {
  const h = hole(), setup = inSetup(), tee = roundTee();  // the guide draws its own (draggable) tee and green
  $('hNo').textContent = holeNo(); $('hPar').textContent = h.par;
  place(M.tee, setup ? null : tee);
  M.tee.getElement().classList.toggle('moved', !setup && !!S.round.tees[N]);
  place(M.gc, !setup && hasPin() && h.green ? greenLL() : null);
  const two = twoGreens(), open2 = !!two && !two.side;  // two greens, today's not chosen: a label on each instead of the flag
  place(M.pin, setup || open2 ? null : pinLL());
  place(M.gL, open2 ? two.L.ll : null); place(M.gR, open2 ? two.R.ll : null);
  if (open2) { const k = S.view === 'green' ? 1 : -1; M.gL.setOffset([24 * k, 0]); M.gR.setOffset([-24 * k, 0]); }  // side by side, on the side each green is seen
  renderSide(two);
  place(M.me, S.me && S.me.ll);
  M.me.getElement().classList.toggle('sim', !!(S.me && S.me.src === 'sim'));
  tapDraw();
  if (!$('onboard').hidden && (comp || allHoles().some(registered))) $('onboard').hidden = true;  // the course came another way (a file, a list, a link)
  if (typeof sceneSync === 'function') sceneSync();  // colour round the round's holes, trees (js/scene.js)
  if (typeof artSync === 'function') artSync();  // the course's map design (js/art.js), when the course changes
  numMarkers.forEach(m => m.remove()); numMarkers = [];
  // while registering, the other holes of the same nine show their numbers (at the green) and tee–green lines
  const setupNine = setup ? draftNine(S.su.nine).holes : [];
  setupNine.forEach(x => { const p = x.green || x.tee; if (p && x.n !== S.su.n) numMarkers.push(new maplibregl.Marker({ element: mkEl('num', String(x.n)) }).setLngLat(p).addTo(map)); });
  if (mapReady) {
    const f = [], pin = pinLL();
    if (setup) setupNine.forEach(x => { if (registered(x)) f.push(ln(x.tee, x.green, 'setup')); });
    else if (S.tap) { const p = tapLine(); if (p) f.push(p); }  // while marks are up, only their path to the pin
    else if (open2) { if (!onPlay()) f.push(ln(tee, two.L.ll, 'hole'), ln(tee, two.R.ll, 'hole')); }
    else if (registered(h) && !onPlay()) f.push(ln(tee, pin, 'hole'));  // no line from you to the pin until you tap
    map.getSource('lines').setData(fc(f));
    // rings reach a little past the tee (or the player, if farther)
    const reach = pin && !setup && !open2 && S.prefs.rings ? Math.max(tee ? yards(tee, pin) : 0, S.me ? yards(S.me.ll, pin) : 0, 150) + 25 : 0;
    map.getSource('rings').setData(fc(reach ? rings(pin, Math.min(600, reach)) : []));
  }
  // banner (pin / test position; setup has its own controls in the sheet)
  const BAN = { pin: `${N}番の今日のピン位置に十字を合わせる`, tee: `${N}番の今日のティー位置に十字を合わせる（この端末だけ）`, me: 'テスト用の現在地に十字を合わせる' };
  $('banner').hidden = !BAN[S.mode] || !$('setup').hidden; if (BAN[S.mode]) $('bannerText').textContent = BAN[S.mode];
  const pt = S.mode === 'pin' || S.mode === 'tee';
  $('bannerSel').hidden = !pt;
  $('banPin').setAttribute('aria-pressed', S.mode === 'pin'); $('banTee').setAttribute('aria-pressed', S.mode === 'tee');
  // 登録位置に戻す: only when there is something of yours to take back
  $('bannerReset').hidden = !(S.mode === 'tee' ? S.round.tees[N] : S.mode === 'pin' && (S.round.pins[N] || (comp && comp.role === 'org' && compPin(N))));
  document.querySelector('.side').hidden = !$('banner').hidden || setup;  // the banner / guide panel would cover the lower buttons
  $('tapReset').hidden = !S.tap;
  $('bElev').setAttribute('aria-checked', !!S.prefs.elev);
  $('bRings').setAttribute('aria-checked', !!S.prefs.rings);
  // GPS button: accuracy while on (green), 'オフ' while off
  $('bGps').setAttribute('aria-pressed', S.watch != null);
  $('gpsInfo').textContent = S.watch == null ? 'オフ' : S.me && S.me.src === 'gps' ? `±${Math.round(S.me.acc || 0)}m` : '取得中';
  $('bPin').setAttribute('aria-pressed', S.mode === 'pin' || S.mode === 'tee');
  // 3D / view / pin need the hole's tee and green: greyed out (state left alone) until it is registered
  const reg = registered(hole()), VIEW = { tee: 'ティー', top: '真上', green: 'グリーン' };
  ['b3d', 'bView', 'bPin'].forEach(id => $(id).classList.toggle('na', !reg && !inSetup() && !(id === 'b3d' && S.is3D)));
  $('b3d').setAttribute('aria-pressed', S.is3D); $('b3dState').textContent = S.is3D ? 'オン' : 'オフ';
  $('b3d').setAttribute('aria-label', `3D表示：${S.is3D ? 'オン' : 'オフ'}`);
  $('viewName').textContent = ''; $('viewName').append(VIEW[S.view], el('br'), 'から見る');
  $('bView').setAttribute('aria-label', `視点：${VIEW[S.view]}から見る（押すと切り替え）`);
  $('dock').hidden = !!S.mode || !$('setup').hidden;
  renderDock();
  if (setup) renderGuide();
  guideMarkers();
  placeCross();
  readout();
  netNotice(); applyRoles();
}

/* a hole with two greens (js/presets.js): 当日未確定 / 左 / 右 under the distance. This phone only, for this round.
   With a pin placed the green is the one it stands on, so the buttons only show it. */
function renderSide(g) {
  const box = $('gPick'); box.hidden = !g; if (!g) return;
  const pin = hasPin();
  box.querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', (b.dataset.v || null) === g.side); b.disabled = pin; });
}
function setSide(v) {
  if (!twoGreens() || hasPin()) return;
  if (v) S.round.side[N] = v; else delete S.round.side[N];
  S.tap = null; saveRound(); refresh();
  if (S.page === 'map') camera(S.view, 500);
}
$('gPick').onclick = e => { const b = e.target.closest('button'); if (b) setSide(b.dataset.v || null); };
[['gL', 'L'], ['gR', 'R']].forEach(([m, v]) => M[m].getElement().addEventListener('click', e => { e.stopPropagation(); setSide(v); }));

/* crosshair: sits in the middle of the map area left visible between the HUD and the bottom panel */
const PLACING = ['pin', 'tee', 'me'];  // the guide places by tapping, without the crosshair
const isPlacing = () => PLACING.includes(S.mode);
function crossXY() {
  const top = document.querySelector('.hud').getBoundingClientRect().bottom;
  const low = !$('setup').hidden ? $('setup') : !$('banner').hidden ? $('banner') : null;
  const bottom = low ? low.getBoundingClientRect().top : innerHeight;
  return [Math.round(innerWidth / 2), Math.round((top + bottom) / 2)];
}
function crossLL() { const p = map.unproject(crossXY()); return [p.lng, p.lat]; }
function crossLabel() {
  const h = hole(), lab = $('crossLab'); let t = '';
  if (S.mode === 'pin' && h.green) t = `グリーン中心から ${Math.round(Math.min(...((twoGreens() || {}).q ? twoGreens().q.greens.map(g => g.ll) : [h.green]).map(g => yards(g, crossLL()))))}Y`;
  else if (S.mode === 'tee' && h.green) t = `${target()}まで ${Math.round(yards(crossLL(), pinLL()))}Y`;
  lab.textContent = t; lab.hidden = !t;
}
function placeCross() {
  const c = $('cross'); c.hidden = !isPlacing(); if (c.hidden) return;
  const [x, y] = crossXY(); c.style.left = x + 'px'; c.style.top = y + 'px';
  crossLabel();
}
/* move the map so that ll ends up under the crosshair */
function centerOn(ll, extra = {}) {
  const [x, y] = crossXY(), el = map.getContainer();
  map.easeTo(Object.assign({ center: ll, offset: [x - el.clientWidth / 2, y - el.clientHeight / 2], duration: 500, freezeElevation: true }, extra));  // freezeElevation: see camera() in js/map.js
}
map.on('move', () => { if (isPlacing()) crossLabel(); });
addEventListener('resize', placeCross);
if ('ResizeObserver' in window) { const ro = new ResizeObserver(placeCross); ro.observe($('setup')); ro.observe($('banner')); }
/* screen fit for the iPhone home-screen app. iOS can place "the bottom of the window" above or below the real
   screen bottom, so the bottom buttons end up hidden or with an empty strip under them. The real screen height
   comes from the iPhone model picked in settings (or screen.height on 自動); a full-height fixed element
   (#vprobe) shows where iOS puts the bottom; the difference (plus a manual adjustment) moves everything that sits
   on the bottom edge. Only in the home-screen app and upright; Safari and Android are left as they are. */
const IPHONES = [  // portrait size in points; every model here has a 34pt home indicator
  ['X / XS / 11 Pro / 12 mini / 13 mini', 375, 812],
  ['XR / XS Max / 11 / 11 Pro Max', 414, 896],
  ['12 / 12 Pro / 13 / 13 Pro / 14 / 16e', 390, 844],
  ['12 Pro Max / 13 Pro Max / 14 Plus', 428, 926],
  ['14 Pro / 15 / 15 Pro / 16', 393, 852],
  ['14 Pro Max / 15 Plus / 15 Pro Max / 16 Plus', 430, 932],
  ['16 Pro / 17 / 17 Pro', 402, 874],
  ['Air', 420, 912],
  ['16 Pro Max / 17 Pro Max', 440, 956]
];
const isHomeApp = () => !!(navigator.standalone || matchMedia('(display-mode: standalone)').matches);
let fitInfo = null;  // what was measured, shown in settings: { screenH, winH, fix }
function fitScreen() {
  const root = document.documentElement.style, dev = IPHONES[S.prefs.device];  // undefined = 自動
  const upright = innerHeight > innerWidth, on = isHomeApp() && upright && /iPhone|iPod/.test(navigator.userAgent);
  const screenH = dev ? dev[2] : Math.max(screen.width, screen.height), winH = Math.round($('vprobe').getBoundingClientRect().height);
  const fix = on ? Math.max(-120, Math.min(120, winH - screenH)) + (+S.prefs.devAdj || 0) : 0;
  fitInfo = { on, screenH, winH, fix };
  root.setProperty('--home', dev && on ? '34px' : 'env(safe-area-inset-bottom,0px)');
  if (root.getPropertyValue('--fixb') !== fix + 'px') { root.setProperty('--fixb', fix + 'px'); map.resize(); }
}
fitScreen(); addEventListener('resize', fitScreen); addEventListener('orientationchange', () => setTimeout(fitScreen, 300));
addEventListener('pageshow', () => setTimeout(fitScreen, 300));
// the button column and toast start just below the distance panel
const hudEdge = () => document.documentElement.style.setProperty('--hudb', Math.round(document.querySelector('.hud').getBoundingClientRect().bottom) + 'px');
hudEdge(); addEventListener('resize', hudEdge);
if ('ResizeObserver' in window) new ResizeObserver(hudEdge).observe(document.querySelector('.hud'));
const fmtElev = (d, y) => {
  const cls = d >= 0 ? 'up' : 'down', word = d >= 0 ? '打ち上げ' : '打ち下ろし';
  const span = document.createElement('span'); span.className = cls;
  span.textContent = Math.abs(d) < .5 ? '高低差なし' : `${d >= 0 ? '↑' : '↓'}${Math.abs(d).toFixed(0)}m ${word}`;
  return [span, `実質${Math.round(y + d / YD)}Y`];  // the pill already separates the two
};
/* a hole whose listed yardage is known (js/presets.js): the listed yardage is the big number; what the map measures is
   small and marked 参考・未照合, with a warning where the two are far apart (GAP yards or more) */
const GAP = 20, SIDE_NAME = { L: '左', R: '右' };
const signM = d => Math.abs(d) < .5 ? '±0m' : `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(0)}m`;
const upDown = d => Math.abs(d) < .5 ? '高低差なし' : d > 0 ? '打ち上げ' : '打ち下ろし';
const elevPill = ds => {  // [[side or '', metres], …] → one pill: 「+41m 打ち上げ」, or 「左 +41m・右 +40m 打ち上げ」
  const w = [...new Set(ds.map(x => upDown(x[1])))], one = ds.length < 2;
  return el('span', ds[0][1] >= 0 ? 'up' : 'down', one ? (w[0] === '高低差なし' ? w[0] : `${signM(ds[0][1])} ${w[0]}`)
    : ds.map(([s, d]) => `${SIDE_NAME[s]} ${signM(d)}${w.length > 1 ? ' ' + upDown(d) : ''}`).join('・') + (w.length === 1 ? ' ' + w[0] : ''));
};
// ground heights: known for the ready-made tee and greens (no signal needed), else from the elevation tiles
const groundAt = (q, ll) => { const p = [[q.tee, q.tz], ...q.greens.map(g => [g.ll, g.z])].find(x => distM(x[0], ll) < 1); return p ? p[1] : elevAt(ll); };
// the greens to measure to: the one in use, or both while today's is not chosen: [[side, position, extra yards along the bend]]
const aims = q => { const g = twoGreens(); return g && !g.side ? [['L', g.L.ll, g.L.bend], ['R', g.R.ll, g.R.bend]] : [[g ? g.side : '', pinLL(), (g ? g[g.side] : q.greens[0]).bend]]; };
async function readoutListed(q, tok, sub) {
  const tee = roundTee(), moved = !!S.round.tees[N], as = aims(q), map = as.map(([, ll, bend]) => Math.round(yards(tee, ll)) + bend);
  $('dNum').textContent = q.reg; setLab('公式'); $('dLab').append(el('span', 'nw tn', PRESETS[0].teeName));
  const l1 = el('div', 'l1'), ref = el('span', 'ref');
  ref.append(`${moved ? '今日のティーから' : '地図では'} ${as.map(([s], i) => `${as.length > 1 ? SIDE_NAME[s] : ''}${map[i]}Y`).join('・')}`, el('small', '', '（参考・未照合）'));
  l1.append(ref); sub.append(l1);
  // compared with the green the listed yardage is nearer to while none is chosen
  const gap = (as.length > 1 ? map.reduce((a, b) => Math.abs(b - q.reg) < Math.abs(a - q.reg) ? b : a) : map[0]) - q.reg;
  if (!moved && Math.abs(gap) >= GAP) sub.append(el('div', 'warn', `⚠ 地図は公式より${Math.abs(gap)}Y${gap < 0 ? '短い' : '長い'}。現地の表示を優先`));
  if (S.watch != null && !S.me) sub.append(el('div', 'l3', '現在地を取得中…'));
  if (q.noFw && modelLook()) sub.append(el('div', 'l3', 'フェアウェイの形はデータがなく、描いていません'));
  if (!S.prefs.elev) return;
  const [a, ...b] = await Promise.all([groundAt(q, tee), ...as.map(x => groundAt(q, x[1]))]);
  if (tok !== rdTok || a == null || b.some(v => v == null)) return;
  l1.prepend(elevPill(as.map((x, i) => [x[0], b[i] - a])));
}
// the label beside the distance: each part (「ティーから」「グリーン」) stays whole when it wraps
function setLab(s) { const e = $('dLab'); e.textContent = ''; String(s).split(/(?<=から|まで)/).forEach(p => e.append(el('span', 'nw', p))); }
let rdTok = 0;
async function readout(quick) {  // quick: distances only (while dragging a mark)
  const tok = ++rdTok, h = hole(), pin = pinLL(), sub = $('dSub'), q = inSetup() ? null : presetHole(h);
  sub.textContent = ''; $('dNum').classList.remove('two'); $('dNum').closest('.dist').classList.remove('duo'); document.querySelector('.hud .unit').hidden = false;
  $('hYd').hidden = !q || (!S.tap && !onPlay()); if (q) $('hYdV').textContent = q.reg;  // the listed yardage moves up here while the big number is something else
  document.querySelector('.hud').classList.toggle('unreg', !inSetup() && !registered(h));  // no "Y" after the dash
  if (inSetup()) {  // registering: the hole's length as placed
    $('dNum').textContent = registered(h) ? Math.round(yards(h.tee, h.green)) : '—'; setLab('ティーからグリーン');
    sub.textContent = registered(h) ? '' : S.su.step === 'green' ? 'グリーンを置いてください' : 'ティーを置いてください';
    return;
  }
  if (!registered(h)) {
    $('dNum').textContent = '—'; setLab('未登録のホール');
    if (comp && comp.role !== 'org') { sub.textContent = '主催者がこのホールをまだ登録していません'; return; }
    const go = el('button', 'subgo', 'コースを登録する'); go.onclick = () => openSetup();
    sub.append('このホールは距離が出ません', go);
    return;
  }
  if (S.tap) {
    // the big number is the first leg (from you, or from the farthest mark); the rest of the legs follow below
    const path = tapPath(pin), legs = path.slice(1).map((p, i) => Math.round(yards(path[i], p)));
    const [a, b] = path, y = yards(a, b);
    $('dNum').textContent = Math.round(y);
    setLab(legs.length === 1 ? `マークから${target()}` : tapFromMe() ? 'マークまで' : 'マーク間');
    const rest = legs.length === 3 ? `マーク間 ${legs[1]}Y・そこから${target()} ${legs[2]}Y` : legs.length === 2 ? `そこから${target()} ${legs[1]}Y` : '';
    sub.textContent = rest;
    if (S.prefs.elev && !quick) {
      const [ea, eb] = await Promise.all([elevAt(a), elevAt(b)]);
      if (tok !== rdTok || ea == null || eb == null) return;
      sub.textContent = ''; sub.append(...fmtElev(eb - ea, y)); if (rest) sub.append(`・${rest}`);
    }
    return;
  }
  if (q && !onPlay()) {
    await readoutListed(q, tok, sub);
    if (tok === rdTok && S.me) { const p = playNo(), l = el('div', 'l3'), back = el('button', 'subgo', `${p}番に戻る`), here = el('button', 'subgo', 'ここをプレー中に');
      back.onclick = () => goHole(p); here.onclick = () => setPlay(N); l.append(`プレー中 ${p}番`, back, here); sub.append(l); }
    return;
  }
  if (!S.me) {
    $('dNum').textContent = Math.round(yards(roundTee(), pin)); setLab(`ティーから${target()}`);
    sub.textContent = S.watch ? '現在地を取得中…' : 'GPSをオンにすると現在地からの距離が出ます'; return;
  }
  if (!onPlay()) {  // another hole than the one you are playing: its own length, and the way back
    const p = playNo(), back = el('button', 'subgo', `${p}番に戻る`), here = el('button', 'subgo', 'ここをプレー中に');
    back.onclick = () => goHole(p); here.onclick = () => setPlay(N);
    $('dNum').textContent = Math.round(yards(roundTee(), pin)); setLab(`ティーから${target()}`);
    sub.append(`プレー中 ${p}番`, back, here); return;
  }
  if (undecided()) {  // both greens, side by side, until today's is chosen
    const g = twoGreens(), n = $('dNum'); n.textContent = ''; n.classList.add('two'); n.closest('.dist').classList.add('duo'); document.querySelector('.hud .unit').hidden = true;
    [['L', g.L], ['R', g.R]].forEach(([s, x]) => n.append(el('small', '', SIDE_NAME[s]), `${Math.round(yards(S.me.ll, x.ll))}`)); setLab('Y');
    if (S.me.src === 'sim') sub.textContent = 'テスト位置';
    if (!S.prefs.elev) return;
    const [a, b, c] = await Promise.all([elevAt(S.me.ll), groundAt(g.q, g.L.ll), groundAt(g.q, g.R.ll)]);
    if (tok !== rdTok || a == null || b == null || c == null) return;
    sub.textContent = ''; sub.append(elevPill([['L', b - a], ['R', c - a]])); if (S.me.src === 'sim') sub.append('テスト位置');
    return;
  }
  const y = yards(S.me.ll, pin);
  $('dNum').textContent = Math.round(y); setLab(`${target()}まで`);
  // 4th line: elevation only (GPS accuracy is on the GPS button)
  const test = S.me.src === 'sim' ? 'テスト位置' : '';
  sub.textContent = test;
  if (S.prefs.elev) {
    const [a, b] = await Promise.all([elevAt(S.me.ll), elevAt(pin)]);
    if (tok !== rdTok || a == null || b == null) return;
    sub.textContent = ''; sub.append(...fmtElev(b - a, y)); if (test) sub.append(`・${test}`);
  }
}
