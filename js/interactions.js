/* golf3d — interactions: placing tee / green / pin, measuring marks, hole arrows, map buttons, GPS
   Plain scripts loaded in order from index.html (no build step); they share top-level names. */
"use strict";

/* ================= interactions ================= */
/* place the current item (pin / test position) at the crosshair; tees and greens are placed in the guide (js/guide.js) */
function placeAt(ll) {
  switch (S.mode) {
    case 'pin':  // the organizer's pin is handed out to everyone in the competition
      S.round.pins[N] = ll; saveRound(); S.mode = null;
      if (comp && comp.role === 'org') { compSetPin(N, ll); toast(`${N}番のピンを全員に配りました`); } else toast(`${N}番のピンを置きました`);
      break;
    case 'tee':  // today's tee: this phone only, the registered course stays as it is
      S.round.tees[N] = ll; saveRound(); S.mode = null;
      toast(`${N}番のティーを置きました（今日のラウンドだけ）`);
      break;
    case 'me': S.me = { ll, acc: null, src: 'sim' }; S.mode = null; followPlay(); break;
    default: return;
  }
  refresh();
  if (!S.mode) camBack();
}
/* placing the pin or a test position zooms in on the spot; afterwards (placed or cancelled)
   the map goes back to the view it had before */
let camSave = null;
const camKeep = () => { camSave = { center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() }; };
function camBack() { if (camSave) { map.easeTo(Object.assign(camSave, { duration: 600, freezeElevation: true })); camSave = null; } }
$('bannerPlace').onclick = () => placeAt(crossLL());
/* measuring marks. 1st tap: a mark, distance to the pin. 2nd tap: a second mark — closer to the pin than
   the first, it splits that leg; farther out, the path now starts there. A 3rd tap starts over.
   Marks clear themselves after a few idle seconds and the display goes back to your position. */
let tapT = null;
// the measured path: the marks farthest-first, then the pin. With one mark it starts from your position
// (when known); with two the marks alone are the path, so there is no line from you
const tapFromMe = () => !!(onPlay() && S.tap && S.tap.length === 1);
const tapPath = pin => S.tap && pin ? (tapFromMe() ? [S.me.ll] : []).concat(S.tap.slice().sort((a, b) => yards(b, pin) - yards(a, pin)), [pin]) : null;
const tapLine = () => { const p = tapPath(pinLL()); return p && { type: 'Feature', properties: { kind: 'tap' }, geometry: { type: 'LineString', coordinates: p } }; };
function tapIdle() {
  clearTimeout(tapT);
  tapT = setTimeout(() => { S.tap = null; refresh(); }, S.tap && S.tap.length > 1 ? 10000 : 5000);
}
// while dragging, drag events come faster than the screen redraws: do the work at most once per frame,
// and leave the elevation lookups for when the finger lifts
let tapRaf = 0;
function tapDraw(dragging) {
  if (dragging) { if (!tapRaf) tapRaf = requestAnimationFrame(() => { tapRaf = 0; tapPaint(true); }); return; }
  tapPaint(false);
}
function tapPaint(dragging) {
  const path = tapPath(pinLL());
  TM.forEach((m, i) => place(m, S.tap && S.tap[i]));
  LM.forEach((m, i) => {  // a label beside every leg, also when there is only one (mark → pin)
    const on = path && path.length >= 2 && i < path.length - 1, e = m.getElement();
    if (on) { const t = `${Math.round(yards(path[i], path[i + 1]))}Y`; if (e.textContent !== t) e.textContent = t; }
    place(m, on ? lerpLL(path[i], path[i + 1], .5) : null);
  });
  if (dragging && mapReady) { const p = tapLine(); map.getSource('lines').setData(fc(p ? [p] : [])); readout(true); }
}
const tapClear = () => { clearTimeout(tapT); S.tap = null; refresh(); };
$('tapReset').onclick = tapClear;
M.me.getElement().addEventListener('click', e => { e.stopPropagation(); if (S.tap) tapClear(); });
map.on('click', e => {
  if (e.originalEvent && e.originalEvent.target.closest && e.originalEvent.target.closest('.mk.tap, .mk.me, .mk.hit')) return;
  const ll = [e.lngLat.lng, e.lngLat.lat];
  if (inSetup()) { guideTap(ll); return; }  // registering: a tap places the green / tee being asked for
  // while placing, a tap only brings that spot under the crosshair; the button does the placing
  if (isPlacing()) { centerOn(ll); return; }
  S.tap = S.tap && S.tap.length === 1 ? [S.tap[0], ll] : [ll];
  refresh(); tapIdle();
  const dot = TM[S.tap.length - 1].getElement().firstChild;  // replay the pop on the new mark
  dot.style.animation = 'none'; void dot.offsetWidth; dot.style.animation = '';
});
function goHole(n) {
  // while registering, ‹ › move through the nine being registered (1–9); otherwise through the round (1–18)
  if (inSetup()) { guideGo(S.su.nine, ((n - 1 + NINE) % NINE) + 1, 'green'); return; }
  N = ((n - 1 + ROUND) % ROUND) + 1;
  S.tap = null; savePrefs();
  if (S.mode === 'pin' || S.mode === 'tee') S.mode = null;
  camSave = null;  // the new hole gets its own view
  refresh();
  camera(S.view);
}
/* the hole being played (S.round.play, 1–18): distances from your position only there; looking at another hole
   shows that hole's own length (tee → pin), so the holes before and after can be looked at without the GPS getting
   in the way. It moves on by itself in playing order: once you have been near its green (S.round.green) or entered
   your score, coming near the next hole's tee makes that the hole being played. ここをプレー中に sets it by hand. */
const PLAY_GREEN = 40, PLAY_TEE = 50;  // metres
const playNo = () => S.round.play || N;  // before the first GPS fix: the hole on screen
const onPlay = () => !!S.me && !inSetup() && N === playNo();
const playPin = n => S.round.pins[n] || compPin(n) || sideLL(n) || playHoles()[n - 1].green;
function setPlay(n) {
  S.round.play = n; S.round.green = false; saveRound(); refresh();
  toast(`${n}番をプレー中にしました`);
}
function followPlay() {
  if (!S.me || inSetup()) return;
  if (!S.round.play) { S.round.play = N; S.round.green = false; saveRound(); }
  const p = S.round.play, holes = playHoles(), h = holes[p - 1];
  if (!S.round.green && registered(h) && Math.min(...[playPin(p), h.green, ...((presetHole(h) || {}).greens || []).map(g => g.ll)].map(q => distM(S.me.ll, q))) <= PLAY_GREEN) { S.round.green = true; saveRound(); }
  const who = me(), scored = !!who && strokesOf(who)[p - 1] != null;
  if (!S.round.green && !scored) return;
  const q = p % ROUND + 1, nh = holes[q - 1];
  if (!registered(nh)) return;
  const tees = [S.round.tees[q], nh.tee, ...S.course.tees.map(t => teeLL(nh, t.id, S.course))];
  if (!tees.some(t => t && distM(S.me.ll, t) <= PLAY_TEE)) return;
  S.round.play = q; S.round.green = false; saveRound();
  if (N === p) { goHole(q); toast(`${q}番ホールに進みました`); }
}
$('prevHole').onclick = () => goHole(holeNo() - 1);
$('nextHole').onclick = () => goHole(holeNo() + 1);
$('bannerCancel').onclick = () => { S.mode = null; refresh(); camBack(); };  // pin / test position (setup has its own controls)

// 3D, view and pin on a hole without tee and green: nothing changes; say so, with a way to register it
function needHole() {
  if (registered(hole()) || inSetup()) return false;
  if (comp && comp.role !== 'org') toast('主催者がこのホールをまだ登録していません');
  else snack('このホールのグリーンとティーを先に登録します', () => openSetup(), '登録する');
  return true;
}
// turning 3D off always works; turned on from 真上 (straight down, which would look flat) it looks from the tee
$('b3d').onclick = () => {
  if (!mapReady || (!S.is3D && needHole())) return;
  if (!S.is3D && S.view === 'top') S.view = 'tee';
  set3D(!S.is3D); savePrefs(); refresh();
};
$('bView').onclick = () => {
  if (needHole()) return;
  S.view = { tee: 'top', top: 'green', green: 'tee' }[S.view];
  camera(S.view); savePrefs();
  refresh();
};
$('bMe').onclick = () => {
  if (!S.me) { toast('現在地がありません。GPSをオンにしてください'); return; }
  const pin = pinLL();
  if (!pin) { map.easeTo({ center: S.me.ll, zoom: Math.max(map.getZoom(), 17), duration: 700, freezeElevation: true }); return; }
  // fit you and the pin between the panels, turned so the pin is straight ahead (up the screen)
  const top = document.querySelector('.hud').getBoundingClientRect().bottom, low = $('dock').hidden ? innerHeight : $('dock').getBoundingClientRect().top;
  const cam = map.cameraForBounds([S.me.ll, pin].reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(S.me.ll, S.me.ll)), {
    bearing: bearing(S.me.ll, pin), maxZoom: 18,
    padding: { top: top + 66, bottom: innerHeight - low + 36, left: 48, right: 90 }  // top: room for the flag; right: the button column
  });
  if (cam) map.easeTo(Object.assign(cam, { pitch: map.getPitch(), duration: 800, freezeElevation: true }));
};
/* 今日のピン位置: today's pin (handed out to everyone by the organizer) or today's tee (this phone only).
   The banner switches between the two; 登録位置に戻す goes back to the green's centre / the registered tee. */
function pinTeeMode(kind) {
  S.mode = kind; S.tap = null;
  refresh();
  const ll = kind === 'pin' ? pinLL() : roundTee();
  centerOn(ll, { zoom: Math.max(map.getZoom(), kind === 'pin' ? 18.3 : 18), duration: 700 });
}
$('bPin').onclick = () => {
  if (needHole()) return;
  if (S.mode === 'pin' || S.mode === 'tee') { S.mode = null; refresh(); camBack(); return; }
  camKeep(); pinTeeMode('pin');
};
$('banPin').onclick = () => { if (S.mode !== 'pin') pinTeeMode('pin'); };
$('banTee').onclick = () => { if (S.mode !== 'tee') pinTeeMode('tee'); };
$('bannerReset').onclick = () => {
  if (S.mode === 'tee') { delete S.round.tees[N]; toast(`${N}番のティーを登録した位置に戻しました`); }
  else {
    delete S.round.pins[N];
    if (comp && comp.role === 'org' && compPin(N)) { compSetPin(N, null); toast(`${N}番の配ったピンを取り消しました`); }
    else toast(hasPin() ? `${N}番は主催者が配ったピンに戻しました` : `${N}番のピンを消しました（グリーン中心までの距離になります）`);
  }
  saveRound(); S.mode = null; refresh(); camBack();
};

/* GPS */
async function wakeOn() { try { if ('wakeLock' in navigator) S.wake = await navigator.wakeLock.request('screen'); } catch (e) {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.watch) wakeOn(); });
function gpsStart() {
  if (!('geolocation' in navigator)) { toast('この端末では位置情報を使えません'); return; }
  S.watch = navigator.geolocation.watchPosition(p => {
    S.me = { ll: [p.coords.longitude, p.coords.latitude], acc: p.coords.accuracy, src: 'gps' };
    followPlay(); refresh();
  }, err => {
    toast(err.code === 1 ? '位置情報が許可されていません。ブラウザの設定で許可してください' : '現在地を取得できませんでした。空の見える場所でお試しください');
    if (err.code === 1) gpsStop();
  }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
  S.prefs.gps = true; savePrefs(); wakeOn(); refresh();
}
function gpsStop() {
  if (S.watch != null) navigator.geolocation.clearWatch(S.watch);
  S.watch = null; if (S.me && S.me.src === 'gps') S.me = null;
  try { S.wake && S.wake.release(); } catch (e) {} S.wake = null;
  S.prefs.gps = false; savePrefs(); refresh();
}
$('bGps').onclick = () => S.watch != null ? gpsStop() : gpsStart();

