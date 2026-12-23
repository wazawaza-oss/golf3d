/* golf3d — offline: saving the course map to this phone
   Plain scripts loaded in order from index.html (no build step); they share top-level names. */
"use strict";

/* offline save: only around the holes placed (220 m beyond them); nothing before a hole is registered.
   (Saving "the map on screen" could mean thousands of tiles when zoomed out.) Easy on the map server: two requests at a
   time, only what is not on the phone yet, a cap on the number and size, and it stops when the signal is gone. */
const OFF_MAX = 3000, OFF_MAX_MB = 100;  // never more than this in one save
const OFF_PARALLEL = 2, OFF_GIVE_UP = 10;  // requests at a time; failures in a row before stopping
// bytes per tile measured on GSI tiles (Oct 2026): photos ~10 KB (z14+) / ~70 KB (z12–13), elevation ~110 KB
const artAvgBytes = () => { const c = artCourse(), n = artSaveList().length; return c && c.mb && n ? (c.mb[artChoice()] || 0) * 1048576 / n : 0; };
const offBytes = list => { const art = artAvgBytes(); return list.reduce((s, t) => s + (t.kind === 'art' ? t.b || art : (t.kind === 'dem' ? 110 : t.z >= 14 ? 11 : 70) * 1024), 0); };
const offMB = list => Math.max(1, Math.round(offBytes(list) / 1048576));
// in a competition: the organizer's course; otherwise every nine of this phone's course; or only the holes given
function offTiles(hs = comp ? playHoles() : allHoles()) {
  const pts = []; hs.forEach(h => { if (h.tee) pts.push(h.tee); if (h.green) pts.push(h.green); });
  if (!pts.length) return { list: [], fromHoles: false };
  let w = Math.min(...pts.map(p => p[0])), e = Math.max(...pts.map(p => p[0])), s = Math.min(...pts.map(p => p[1])), n = Math.max(...pts.map(p => p[1]));
  const dLat = 220 / 111320, dLng = 220 / (111320 * Math.cos(rad((s + n) / 2)));
  w -= dLng; e += dLng; s -= dLat; n += dLat;
  const list = [];
  const range = (z, fn) => { const x0 = Math.floor(lng2x(w, z)), x1 = Math.floor(lng2x(e, z)), y0 = Math.floor(lat2y(n, z)), y1 = Math.floor(lat2y(s, z)); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) fn(x, y); };
  for (let z = 12; z <= 18; z++) range(z, (x, y) => list.push({ kind: 'photo', z, x, y }));
  for (let z = 12; z <= 15; z++) range(z, (x, y) => list.push({ kind: 'dem', z, x, y }));
  artSaveList(hs).forEach(url => list.push({ kind: 'art', url, b: modelFileBytes(url) }));  // the map design in use (js/art.js)
  return { list, fromHoles: true };
}
// the addresses of one tile, best first. Elevation z15: the 5 m mesh, else the 10 m one above it (as heights() reads it)
const offUrls = t => t.kind === 'art' ? [t.url]
  : t.kind === 'photo' ? [`${GSI}seamlessphoto/${t.z}/${t.x}/${t.y}.jpg`]
  : t.z >= 15 ? [`${GSI}dem5a_png/15/${t.x}/${t.y}.png`, `${GSI}dem_png/14/${t.x >> 1}/${t.y >> 1}.png`]
  : [`${GSI}dem_png/${t.z}/${t.x}/${t.y}.png`];
async function offMissing(cache, list) {
  const out = [];
  for (const t of list) {
    let has = false;
    for (const url of offUrls(t)) if (await cache.match(url)) { has = true; break; }
    if (!has) out.push(t);
  }
  return out;
}
// fetch one address into the cache: 'ok' · 'none' (the server has no tile there) · 'fail' · 'full' (no room on the phone)
async function offGet(cache, url) {
  if (await cache.match(url)) return 'ok';
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 20000);
  try {
    const res = await fetch(url, { mode: 'cors', signal: ac.signal });
    if (res.status === 404) return 'none';
    if (!res.ok) return 'fail';
    const blob = await res.blob();
    try { await cache.put(url, new Response(blob, { headers: { 'Content-Type': blob.type } })); } catch (e) { return 'full'; }
    return 'ok';
  } catch (e) { return 'fail'; }
  finally { clearTimeout(timer); }
}
// keep what was saved for this course: fail = tiles still missing, none = tiles the server does not have
// part = the name of the one half saved (missing = the whole course)
const offRecord = (fail, none, part) => saveJSON(OFF_KEY, Object.assign({ sig: courseSig(), at: Date.now(), art: offArtKey(), fail, none }, part ? { part } : {}));
const offHalf = () => playNines()[N <= NINE ? 0 : 1];  // the half on screen: for saving only what is played
// save the map around the course to this phone, after saying how much; progress shows in settings
let offAsking = false;
async function offSaveRun(half) {  // half: only this half (a nine), else the whole course
  if (offState || offAsking) return;
  const { list } = offTiles(half ? half.holes : undefined), part = half && half.name;
  if (!list.length) { snack('先にコースを登録してください。登録したホールの周りを保存します', () => openSetup(), '登録する'); return; }
  offAsking = true;
  let cache, need;
  try { cache = await openCache(); need = cache && await offMissing(cache, list); } catch (e) { need = null; }
  offAsking = false;
  if (!need) { toast('このブラウザでは端末に保存できません'); return; }
  if (!need.length) { await offDone(cache, 0, 0, part); renderMenu(); toast(`${part ? `${part}の9ホール` : 'このコース'}の地図は保存済みです（通信していません）`); return; }
  if (need.length > OFF_MAX || offBytes(need) > OFF_MAX_MB * 1048576) { toast(`範囲が広すぎます（${need.length}枚、約${offMB(need)}MB）。ホールの位置が離れすぎていないか、コース登録を確かめてください`); return; }
  const h = offHalf(), c = artCourse();
  ask(part ? `${part}の9ホールだけ保存しますか？` : 'マップを端末に保存しますか？', `${list.some(t => t.kind === 'art') ? `航空写真・高低差・${c && c.model ? 'コースの3D' : 'マップのデザイン'}` : '航空写真と高低差'}のデータ ${need.length}枚、約${offMB(need)}MBを通信します。Wi-Fiのある所がおすすめです。保存済みの分は通信しません`,
    '保存する', () => offSave(cache, list, need, part), Object.assign({ go: true }, !half && playNines()[0] !== playNines()[1] && h.holes.some(registered) ? { alt: [`${h.name}の9ホールだけ保存する`, () => offSaveRun(h)] } : {}));
}
// after saving one half: if the other half is there too, the whole course is saved
async function offDone(cache, fail, none, part) {
  if (part && !fail && !(await offMissing(cache, offTiles().list)).length) part = '';
  offRecord(fail, none, part);
}
async function offSave(cache, list, need, part) {
  let done = 0, ok = 0, none = 0, row = 0, i = 0, full = false;
  offState = { pct: 0 }; renderMenu();
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => {}); } catch (e) {}  // ask the browser not to clear it
  const worker = async () => {
    while (i < need.length && !full && row < OFF_GIVE_UP) {
      let r = 'none';
      try { for (const url of offUrls(need[i++])) { r = await offGet(cache, url); if (r !== 'none') break; } } catch (e) { r = 'fail'; }
      if (r === 'ok') { ok++; row = 0; } else if (r === 'none') { none++; row = 0; } else if (r === 'full') full = true; else row++;
      const p = Math.floor(++done / need.length * 100);
      if (p !== offState.pct) { offState.pct = p; if (!$('menu').hidden) renderMenu(); }
    }
  };
  await Promise.all(Array.from({ length: OFF_PARALLEL }, worker));
  offState = null;
  hCache.clear();  // heights that failed earlier with no signal can be read now
  const fail = need.length - ok - none;
  await offDone(cache, fail, none, part);
  renderMenu();
  toast(!fail ? `${part ? `${part}の9ホールを` : ''}端末に保存しました。電波がなくても地図が見られます`
    : full ? `端末の空き容量が足りず、${fail}枚を保存できませんでした`
    : `${fail}枚を保存できませんでした。電波の良い場所で、もう一度「マップを端末に保存」を押してください`);
}
// the phone may have thrown saved tiles away since: check once at start-up, so 保存済み stays true
async function offVerify() {
  const o = loadJSON(OFF_KEY);
  if (!o || o.fail || o.sig !== courseSig()) return;
  const cache = await openCache(); if (!cache) return;
  const half = o.part && playNines().find(x => x.name === o.part); if (o.part && !half) return;
  const gone = (await offMissing(cache, offTiles(half ? half.holes : undefined).list)).length - (o.none || 0);
  if (gone > 0 && offRec()) { offRecord(gone, o.none || 0, o.part); if (!$('menu').hidden) renderMenu(); }
}
setTimeout(() => offVerify().catch(() => {}), 3000);


/* the app itself works offline through the service worker (sw.js). When a new version takes over,
   reload once so the page and its files come from the same release. */
if ('serviceWorker' in navigator) {
  const hadWorker = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadWorker && !reloaded) { reloaded = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js').then(reg => {
    // a home-screen app is often brought back rather than opened anew: look for a new version then too
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
}

/* Add to Home Screen: on a phone, in any browser (not the home-screen app), a card with the steps for that
   browser, from the second visit on. あとで hides it for 20 hours (golf3d.a2hsClosed = time closed); settings keeps
   a row to open it again. */
const A2_SHARE = '<svg width="20" height="22" viewBox="0 0 20 22" fill="none" stroke="#0b5cad" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-label="共有ボタン"><path d="M10 14V2M6 6l4-4 4 4"/><path d="M6 9H3v11h14V9h-3"/></svg>';
const a2 = (() => {
  const ua = navigator.userAgent;
  const iOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const app = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const inApp = /Line\/|FBAN|FBAV|Instagram|GSA\//.test(ua);  // LINE and other in-app browsers cannot add to the home screen
  return { on: (iOS || android) && !app, app, iOS, android, inApp, chrome: /CriOS/.test(ua) };
})();
let a2Prompt = null;  // Android Chrome: the browser's own install dialog, kept until the button is pressed
addEventListener('beforeinstallprompt', e => { e.preventDefault(); a2Prompt = e; $('a2hsInstall').hidden = false; a2Steps(); });
function a2Steps() {
  const ol = $('a2hsHow');
  ol.innerHTML = a2Prompt ? '' : a2.inApp
    ? `<li>右上（または右下）の「…」や ${A2_SHARE} から「${a2.iOS ? 'Safari' : 'ブラウザ'}で開く」を選ぶ</li><li>開いた画面で、もう一度この案内に従う</li>`
    : a2.iOS
      ? `<li>${a2.chrome ? 'アドレスバーの右の' : '画面の下（または上）の'} ${A2_SHARE} を押す</li><li>「ホーム画面に追加」を選ぶ（見えないときは下にスクロール）</li><li>右上の「追加」を押す</li>`
      : '<li>ブラウザのメニュー（右上の「︙」や、右下の「≡」など）を押す</li><li>「ホーム画面に追加」または「アプリをインストール」を選ぶ</li>';
}
// join: opened in iPhone Safari from the players' app link (js/compui.js joinStart): the competition is joined in the
// home-screen app (its storage is not Safari's), so the card says so and 「このままSafariで使う」 goes on to the list
let a2Join = false;
const A2_WHY = $('a2hs').querySelector('.a2why').innerHTML;
function a2Show(join) {
  a2Join = !!join; a2Steps();
  $('a2hs').querySelector('.a2why').innerHTML = join
    ? '<li>コンペには、ホーム画面に追加したアプリから参加します</li><li>追加したら、ホーム画面のアイコンから開いてください（コンペを選んで、パスワードを入れます）</li><li>ここ（Safari）で参加すると、ホーム画面のアプリでは別の人になります</li>'
    : A2_WHY;
  $('a2hsClose').textContent = join ? 'このままSafariで使う' : 'あとで';
  $('a2hs').hidden = false;
}
$('a2hsClose').onclick = () => {
  $('a2hs').hidden = true;
  if (a2Join) { a2Join = false; joinList0(); return; }
  saveJSON('golf3d.a2hsClosed', Date.now());
};
$('a2hsInstall').onclick = async () => {
  if (!a2Prompt) return;
  a2Prompt.prompt();
  const r = await a2Prompt.userChoice.catch(() => null); a2Prompt = null;
  $('a2hsInstall').hidden = true; $('a2hs').hidden = true;
  if (r && r.outcome === 'accepted') toast('ホーム画面に追加しました。次からはホーム画面のアイコンから開いてください');
};
addEventListener('appinstalled', () => { $('a2hs').hidden = true; });
// not on the very first visit (golf3d.prefs.seen = time of the first one), nor while the course registration card is up
const firstVisit = !S.prefs.seen;
if (firstVisit) { S.prefs.seen = Date.now(); savePrefs(); }
if (a2.on && !firstVisit && !obDue() && !wantJoin) {
  const closed = loadJSON('golf3d.a2hsClosed');  // older versions saved true: show it again
  if (typeof closed !== 'number' || Date.now() - closed > 20 * 3600e3) a2Show();
}
