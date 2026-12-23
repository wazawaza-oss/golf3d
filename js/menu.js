/* golf3d — menu: the settings sheet (grouped list) and its sub-screens
   Plain scripts loaded in order from index.html (no build step); they share top-level names. */
"use strict";

/* settings */
let fromMenu = false;  // the sheet now open was opened from settings: closing it goes back there
const openSheet = id => { fromMenu = id !== 'menu' && !$('menu').hidden; $('menu').hidden = $('setup').hidden = $('players').hidden = true; $(id).hidden = false; };
// in-page confirm: ask('question', 'note', 'button', () => { ...done on yes })
// o.go: the yes button is green (not deleting anything); o.alt: ['label', fn] a third choice above the two
function ask(q, note, yes, onYes, o = {}) {
  $('askQ').textContent = q; $('askNote').textContent = note; $('askYes').textContent = yes;
  $('askYes').className = o.go ? 'go' : 'red';
  $('askYes').onclick = () => { $('ask').hidden = true; onYes(); };
  $('askAlt').hidden = !o.alt;
  if (o.alt) { $('askAlt').textContent = o.alt[0]; $('askAlt').onclick = () => { $('ask').hidden = true; o.alt[1](); }; }
  $('ask').hidden = false; $('askNo').focus();
}
$('askNo').onclick = () => $('ask').hidden = true;
// something to lose when the course or the round's nines change: scores entered or pins placed
const roundHasData = () => Object.keys(S.round.pins).length > 0 || Object.keys(S.round.tees).length > 0 || Object.values(S.score.strokes).some(a => a && a.some(v => v != null));
function clearRound() {
  S.round.pins = {}; S.round.tees = {}; S.round.side = {}; delete S.round.play; delete S.round.green; saveRound();
  S.score.strokes = {}; saveScore();
}
const OFF_KEY = 'golf3d.offline';  // { sig, at, art, fail, none, part } of the course whose map was last saved (js/offline.js)
const courseSig = () => JSON.stringify((comp ? playHoles() : allHoles()).map(h => [h.tee, h.green]));
const offArtKey = () => { const c = artCourse(), id = artChoice(c); return !c || id === 'off' ? '' : c.model ? `${c.id}:model:${c.ver}` : `${c.id}:${id}:${(c.ver && c.ver[id]) || 0}`; };
// this course's record, if the design now in use is in it (records from before 2026-12-18 saved every design)
const offRec = () => { const o = loadJSON(OFF_KEY), k = offArtKey(); return o && o.sig === courseSig() && (!k || o.art === undefined || o.art === k) ? o : null; };
const offSaved = () => { const o = offRec(); return !!o && !o.fail && !o.part; };
let offState = null;  // { pct } while the map is being saved
const M_TITLE = { mMain: '設定', mJump: 'コースの切り替え', mNine: '回るコースの選択', mTest: 'テスト用の機能', mMore: '詳細設定' };
const M_RENDER = { mMain: () => renderMenu(), mNine: () => renderNinePick(), mJump: () => renderLib() };  // redraw a screen when coming back to it
let mStack = ['mMain'];  // the screens passed through to get here; ‹ goes back one
function mShow(id, replace) {  // the main list, or one of its sub-screens
  if (id === 'mMain') mStack = ['mMain'];
  else { const i = mStack.indexOf(id); if (i >= 0) mStack.length = i + 1; else { if (replace && mStack.length > 1) mStack.pop(); mStack.push(id); } }
  mPaint();
}
function mPaint() {
  const id = mStack[mStack.length - 1], prev = mStack[mStack.length - 2];
  Object.keys(M_TITLE).forEach(x => $(x).hidden = x !== id);
  $('mBack').hidden = !prev; $('mBack').textContent = prev ? `‹ ${M_TITLE[prev]}` : '';
  $('menuTitle').textContent = M_TITLE[id];
  $('menu').scrollTop = 0;
}
// open settings at the top, or (keep) back on the screen that opened another sheet
function openMenu(keep) {
  if (!keep) mStack = ['mMain'];
  openSheet('menu'); mStack.forEach(x => M_RENDER[x] && M_RENDER[x]()); mPaint();
}
const backToMenu = () => { if (fromMenu) { fromMenu = false; openMenu(true); } };
function renderMenu() {
  $('cnText').textContent = (comp && comp.course && comp.course.club) || S.course.name || '名前なし';  // in a competition: the organizer's course
  renderCompRow(); applyRoles();
  const all = allHoles(), n = all.filter(registered).length;  // every nine of the course
  // the 3 steps: course · competition · links (✓ once done)
  const step = (id, k, done) => { $(id).className = 'stepn' + (done ? ' ok' : ''); $(id).textContent = done ? '✓' : k; };
  step('ckSetupMark', 1, n === all.length); $('ckSetupVal').textContent = `${n} / ${all.length}ホール`;
  step('stCompMark', 2, !!comp);
  $('stCompT').textContent = '';
  $('stCompT').append(comp ? (comp.meta && comp.meta.name) || 'コンペ' : 'コンペを作る', el('small', '', comp ? '作成済み・名簿や組はここから' : '参加者にリンクを送って、全員のスコアを集めます'));
  $('stCompV').textContent = comp ? roleLabel() : '';
  step('stLinksMark', 3, false); $('stLinks').disabled = !comp;
  $('stLinksS').textContent = comp ? '参加者用リンクをLINEなどで送ります' : '2でコンペを作ると送れます';
  const saved = offSaved() && !offState, busy = offState && `保存中 ${offState.pct}%`, rec = offRec(), part = !offState && rec && rec.fail;
  // checklist for using it without signal: home screen, map saved (the right side is the state, the row is the button)
  const { list } = offTiles();
  $('ckOffMark').className = 'ck ' + (saved ? 'ok' : 'no');
  $('ckOffVal').textContent = busy || (saved ? '保存済み' : part ? '一部失敗' : rec && rec.part ? `${rec.part}だけ保存済み` : '未保存');
  $('offInfo').textContent = !list.length ? '先にコースを登録してください（登録したホールの周りを保存します）'
    : saved ? '押すと保存し直します' : part ? `${rec.fail}枚が保存できていません。押すと残りを保存します` : rec && rec.part ? '押すと残りのハーフも保存します' : `航空写真と高低差${artCourse() && artCourse().model ? '・コースの3D' : ''} 約${offMB(list)}MB・Wi-Fiのある所で`;
  const a2ok = a2.app || !a2.on;  // already in the home-screen app, or a computer (not needed)
  $('ckA2Mark').className = 'ck ' + (a2ok ? 'ok' : 'no');
  $('ckA2Val').textContent = a2.app ? '追加済み' : a2.on ? '未追加' : '不要';
  $('ckA2S').textContent = a2.app ? 'いまホーム画面のアプリで開いています' : a2.on ? '画面が広くなり、電波がなくても開けます' : 'パソコンでは必要ありません';
  $('mvNine').textContent = localNines().map(x => x.name).join(' → ');
  $('mvPlayers').textContent = `${allPlayers().length}人`;
  const handed = comp && comp.role === 'org' ? Object.keys(comp.pins || {}).filter(k => comp.pins[k]).map(k => +k.slice(1)) : [];
  const pins = new Set(Object.keys(S.round.pins).map(Number).concat(handed)).size, tees = Object.keys(S.round.tees).length, sides = Object.keys(S.round.side).length;  // yours + handed out
  $('mvPins').textContent = [pins && `ピン${pins}`, tees && `ティー${tees}`, sides && `左右${sides}`].filter(Boolean).join('・') || 'リセット対象なし'; $('pinReset').disabled = !pins && !tees && !sides;
  $('bElev').setAttribute('aria-checked', !!S.prefs.elev);
  $('bRings').setAttribute('aria-checked', !!S.prefs.rings);
  $('bTrees').setAttribute('aria-checked', treesOn()); $('bFade').setAttribute('aria-checked', fadeOn());
  $('mvDevice').textContent = devName();
  if (typeof viewSummary === 'function') $('mvView').textContent = viewSummary();
  if (typeof renderViewRows === 'function') renderViewRows();
  const pc = artCourse(); $('mCredit').hidden = !pc; $('mCredit').textContent = pc ? pc.credit : '';
  $('ringsRow').hidden = !S.prefs.rings;  // the strength slider only while the rings are shown
  $('ringsAlpha').value = S.prefs.ringsAlpha; $('ringsVal').textContent = `${S.prefs.ringsAlpha}%`;
  $('exag').value = exag(); $('exagVal').textContent = `×${exag().toFixed(1)}`;
}
$('bMenu').onclick = () => openMenu();
$('menuClose').onclick = () => {
  cnDone(); $('menu').hidden = true;
  if (mStack.includes('mReg') && loadJSON(DRAFT_KEY)) toast('下書きは残してあります。「確定して保存」を押すまでコースは変わりません');
};
$('mBack').onclick = () => { mStack.pop(); const id = mStack[mStack.length - 1]; if (M_RENDER[id]) M_RENDER[id](); mPaint(); };
// course name: pencil turns the name into a text field
function cnDone() {
  const inp = $('courseName'); if (inp.hidden) return;
  const v = inp.value.trim(); if (v) { const old = S.course.name; S.course.name = v; saveCourse(old); }
  inp.hidden = true; $('cnText').hidden = false; renderMenu();
}
$('cnEdit').onclick = () => {
  const inp = $('courseName');
  if (!inp.hidden) { cnDone(); return; }
  inp.value = S.course.name || ''; inp.hidden = false; $('cnText').hidden = true; inp.focus(); inp.select();
};
$('courseName').onblur = cnDone;
$('courseName').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) $('courseName').blur(); };  // not while converting kana
$('ckSetup').onclick = () => openSetup();
$('stComp').onclick = () => $('goComp').click();
$('stLinks').onclick = () => { if (!comp) return; renderComp(); mShow('mComp'); renderLinks(); mShow('mLinks'); };
$('goMore').onclick = () => mShow('mMore');
$('ckOff').onclick = () => offSaveRun();
$('ckA2').onclick = () => { if (a2.app || !a2.on) { toast(a2.app ? 'もうホーム画面のアプリで開いています' : 'パソコンではホーム画面への追加は必要ありません'); return; } $('menu').hidden = true; a2Show(); };
$('goJump').onclick = () => { renderLib(); mShow('mJump'); };
$('goTest').onclick = () => mShow('mTest');
// front / back nine of the round: one list each; the same nine twice is allowed (9-hole courses)
function renderNinePick() {
  [['nineFront', 'front'], ['nineBack', 'back']].forEach(([box, side]) => {
    const g = $(box); g.textContent = '';
    S.course.nines.forEach(x => {
      const on = S.round[side] === x.id, done = x.holes.filter(registered).length;
      const b = el('button', 'mrow');
      b.setAttribute('aria-pressed', on);
      b.append(el('span', 'mtx', x.name || '名前なし'), el('span', 'mval', `登録 ${done}/${NINE}`), el('span', 'pick', on ? '✓' : ''));
      b.onclick = () => { if (!on) setNine(side, x.id); };
      g.appendChild(b);
    });
  });
}
// changing a nine re-numbers the round, so entered scores and pins would no longer fit: ask first
function setNine(side, id) {
  // in a competition the organizer's nines are everyone's course: changing one clears everyone's scores and pins
  const org = comp && comp.role === 'org';
  const has = org ? Object.keys(comp.scores || {}).length > 0 || Object.keys(comp.pins || {}).length > 0 : roundHasData();
  const apply = async () => {
    if (has) { if (org) await compClearRound().catch(() => {}); else clearRound(); }
    S.round[side] = id; saveRound();
    if (org) compPublishCourse().catch(() => toast('配れませんでした。電波のある所でもう一度選んでください'));
    N = 1; S.tap = null; savePrefs(); refresh(); renderNinePick(); renderMenu();
    if (registered(hole())) camera(S.view);
  };
  if (has) ask(`${side === 'front' ? '前半' : '後半'}を「${nineOf(id).name}」に変えますか？`, org ? '全員のスコアと配ったピン位置が消えます' : '今のスコアとピン位置は消えます', '変える', apply);
  else apply();
}
$('goNine').onclick = () => { renderNinePick(); mShow('mNine'); };
$('goSim').onclick = () => { $('menu').hidden = true; camKeep(); S.mode = 'me'; refresh(); };
$('bElev').onclick = () => { S.prefs.elev = !S.prefs.elev; savePrefs(); refresh(); renderMenu(); };
/* iPhone model: the real screen height for fitting the home-screen app (fitScreen, js/hud.js) */
M_TITLE.mDevice = 'iPhoneの機種'; M_RENDER.mDevice = () => renderDevice();
const devName = () => IPHONES[S.prefs.device] ? `iPhone ${IPHONES[S.prefs.device][0].split(' / ')[0]}${IPHONES[S.prefs.device][0].includes('/') ? ' など' : ''}` : '自動';
function renderDevice() {
  const g = $('devList'); g.textContent = '';
  [[null, '自動（おすすめ）', '画面の大きさを端末から読み取ります']].concat(IPHONES.map((d, i) => [i, `iPhone ${d[0]}`, `${d[1]}×${d[2]}`])).forEach(([i, name, sub]) => {
    const on = (S.prefs.device == null ? null : S.prefs.device) === i, b = el('button', 'mrow');
    const tx = el('span', 'mtx', name); tx.appendChild(el('small', '', sub));
    b.setAttribute('aria-pressed', on); b.append(tx, el('span', 'pick', on ? '✓' : ''));
    b.onclick = () => { S.prefs.device = i; savePrefs(); fitScreen(); renderDevice(); };
    g.appendChild(b);
  });
  $('devAdj').value = S.prefs.devAdj || 0; $('devAdjV').textContent = `${S.prefs.devAdj > 0 ? '+' : ''}${S.prefs.devAdj || 0}`;
  const f = fitInfo;  // for a screenshot when it still does not fit
  $('devInfo').textContent = !f ? '' : f.on ? `測定：画面の高さ ${f.screenH}・iOSの表示の高さ ${f.winH}・下を ${f.fix}px 調整中` : 'ホーム画面のアプリ（縦向き）で開いたときに調整します。';
}
$('devAdj').oninput = () => { S.prefs.devAdj = +$('devAdj').value; fitScreen(); renderDevice(); };
$('devAdj').onchange = () => savePrefs();
$('goDevice').onclick = () => { renderDevice(); mShow('mDevice'); };
// trees in 3D and the faded other courses (js/scene.js): on unless turned off (false is stored, on = no key)
const flip = k => { if (S.prefs[k] === false) delete S.prefs[k]; else S.prefs[k] = false; savePrefs(); refresh(); renderMenu(); };
$('bTrees').onclick = () => flip('trees');
$('bFade').onclick = () => flip('fade');
$('bRings').onclick =() => { S.prefs.rings = !S.prefs.rings; savePrefs(); refresh(); renderMenu(); };
// the map behind the sheet follows the slider as it moves; saved when the finger lifts
$('exag').oninput = () => {
  const v = Math.round(+$('exag').value * 10) / 10;
  if (v === 1) delete S.prefs.exag; else S.prefs.exag = v;
  $('exagVal').textContent = `×${v.toFixed(1)}`;
  if (S.is3D && mapReady) map.setTerrain({ source: 'dem', exaggeration: v });
};
$('exag').onchange = () => savePrefs();
$('ringsAlpha').oninput = () => { S.prefs.ringsAlpha = +$('ringsAlpha').value; $('ringsVal').textContent = `${S.prefs.ringsAlpha}%`; ringsPaint(); };
$('ringsAlpha').onchange = () => savePrefs();
// undo bar: a few seconds to take back the last action
let snackT = null;
function snack(text, undo, label = '元に戻す') {  // label: the button, when it does something else than undo
  $('snackText').textContent = text; $('snackUndo').textContent = label;
  const el = $('snack'); el.style.transition = 'none'; el.style.transform = ''; el.style.opacity = ''; el.hidden = false;
  $('snackUndo').onclick = () => { snackHide(); undo(); };
  clearTimeout(snackT); snackT = setTimeout(snackHide, 5000);
}
const snackHide = () => { clearTimeout(snackT); $('snack').hidden = true; };
// swipe the bar down (or sideways) to put it away at once, instead of waiting for it to go
(() => {
  const el = $('snack'); let p0 = null, dx = 0, dy = 0;
  const move = (x, y) => { el.style.transform = `translate(calc(-50% + ${x}px), ${y}px)`; el.style.opacity = String(Math.max(0, 1 - Math.max(y, Math.abs(x)) / 140)); };
  el.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    p0 = [e.clientX, e.clientY]; dx = dy = 0; el.style.transition = 'none'; clearTimeout(snackT);
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
  });
  el.addEventListener('pointermove', e => {
    if (!p0) return;
    dx = e.clientX - p0[0]; dy = Math.max(0, e.clientY - p0[1]);
    if (Math.abs(dx) < dy) dx = 0; else dy = 0;  // one direction at a time: down, or sideways
    move(dx, dy);
  });
  const end = () => {
    if (!p0) return; p0 = null;
    el.style.transition = 'transform .18s ease-out, opacity .18s ease-out';
    if (dy > 36 || Math.abs(dx) > 70) {
      move(dx ? Math.sign(dx) * 260 : 0, dy ? 140 : 0);
      setTimeout(() => { if (el.style.opacity === '0') snackHide(); }, 180);
    } else { el.style.transform = ''; el.style.opacity = ''; snackT = setTimeout(snackHide, 3000); }
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
})();
$('pinReset').onclick = () => {
  const prev = S.round.pins, prevTees = S.round.tees, prevSide = S.round.side;
  // the organizer's reset also takes back the pins handed out in the competition (undo puts them back)
  const org = comp && comp.role === 'org', prevComp = org ? comp.pins || {} : null;
  const setCompPins = p => { comp.pins = p; saveComp(); fb().then(f => f.D.set(f.D.ref(f.db, cp('pins')), Object.keys(p).length ? p : null)).catch(() => {}); };
  S.round.pins = {}; S.round.tees = {}; S.round.side = {}; delete S.round.play; delete S.round.green; saveRound(); if (org) setCompPins({}); refresh(); renderMenu();  // keep the round's front / back nines
  snack('ピンとティーを登録した位置に戻しました', () => { S.round.pins = prev; S.round.tees = prevTees; S.round.side = prevSide; saveRound(); if (org && comp) setCompPins(prevComp); refresh(); if (!$('menu').hidden) renderMenu(); });
};
