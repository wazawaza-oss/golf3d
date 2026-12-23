/* golf3d — course: the list of earlier courses (switching), export / import, deleting the course
   Plain scripts loaded in order from index.html (no build step); they share top-level names. */
"use strict";

/* courses that come with the app (js/presets.js): one tap and every hole is there. A course of the same name registered by hand
   stays in the list, renamed, so nothing the user placed is lost. */
const PRE_OWN = '（自分で登録）';
const presetInUse = p => { const a = allHoles(), c = presetCourse(p).nines.flatMap(x => x.holes); return S.course.name === p.name && a.length === c.length && a.every((h, i) => h.tee && h.green && distM(h.tee, c[i].tee) < 1 && distM(h.green, c[i].green) < 1); };
function presetKeepOwn(p) {
  const std = JSON.stringify(presetCourse(p).nines.map(x => x.holes.map(h => [h.tee, h.green])));
  const own = c => c && c.name === p.name && JSON.stringify(c.nines.map(x => x.holes.map(h => [h.tee, h.green]))) !== std;
  const lib = loadLib(), names = lib.map(e => e.name); let hit = false;
  lib.forEach(e => {
    const c = toCourse(e.course); if (!own(c)) return;
    let name = p.name + PRE_OWN; for (let k = 2; names.includes(name); k++) name = `${p.name}${PRE_OWN}${k}`;
    e.name = name; e.course.name = name; names.push(name); hit = true;
  });
  if (hit) saveJSON(LIB_KEY, lib);
  return hit;
}
function presetUse(p) {
  const inComp = comp && comp.role === 'org', draft = !!loadJSON(DRAFT_KEY);
  const go = () => {
    const kept = presetKeepOwn(p);
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) {} S.draft = null;
    $('menu').hidden = true; $('onboard').hidden = true;
    useCourse(presetCourse(p), kept ? `「${p.name}」18ホールの準備ができました。自分で登録したほうは「${PRE_OWN.slice(1, -1)}」として残しています` : `「${p.name}」18ホールの準備ができました`);
    if (inComp) compPublishCourse().catch(() => toast('コンペの参加者に配れませんでした。電波のある所でもう一度選んでください'));
  };
  const notes = [roundHasData() && '今のスコアとピン位置は消えます', draft && '登録途中の下書きは消えます', inComp && 'コンペの参加者にも、このコースが配られます'].filter(Boolean);
  if (notes.length) ask(`「${p.name}」に切り替えますか？`, notes.join('。'), '切り替える', go); else go();
}
// a row for one ready-made course (course list, registration search, first-visit card)
function presetRow(p) {
  const b = el('button', 'mrow golf'), tx = el('span', 'mtx', `⛳ ${p.name}`), on = presetInUse(p) && !comp;
  tx.append(el('small', '', p.sub)); b.append(tx, el('span', 'mval', on ? '使用中' : '登録済み'), el('span', 'chev', on ? '' : '›'));
  b.disabled = on; b.onclick = () => presetUse(p); return b;
}
function onboardShow() {  // the first-visit card (js/map.js)
  const g = el('div', 'grp obpre'); PRESETS.forEach(p => g.append(presetRow(p)));
  $('obPre').textContent = ''; $('obPre').append(el('p', 'obt', '登録済みのコースは、選ぶだけで使えます'), g); $('onboard').hidden = false;
}

/* courses used before on this phone (golf3d.courses, js/state.js): tap one to use it again, × to forget it */
function renderLib() {
  const g = $('libList'), lib = loadLib(); g.textContent = '';
  $('preList').textContent = ''; PRESETS.forEach(p => $('preList').append(presetRow(p)));
  $('libNone').hidden = lib.length > 0; g.hidden = !lib.length;
  lib.forEach(e => {
    const c = toCourse(e.course); if (!c) return;
    const cur = e.name === S.course.name, all = c.nines.flatMap(x => x.holes), d = new Date(e.at);
    const row = el('div', 'mrow lib'), b = el('button', 'mtx libgo', e.name);
    b.append(el('small', '', `${c.nines.map(x => x.name).join('・')}　${all.filter(registered).length}/${all.length}ホール　${d.getMonth() + 1}/${d.getDate()}`));
    row.append(b);
    if (cur) { b.disabled = true; row.append(el('span', 'mval', '使用中')); }
    else {
      b.onclick = () => {
        const go = () => { $('menu').hidden = true; useCourse(c, `「${c.name}」に切り替えました`); };
        if (roundHasData()) ask(`「${c.name}」に切り替えますか？`, '今のスコアとピン位置は消えます', '切り替える', go);
        else go();
      };
      const x = el('button', 'libdel', '×'); x.setAttribute('aria-label', `「${e.name}」を一覧から消す`);
      x.onclick = () => ask(`「${e.name}」を一覧から消しますか？`, '消すと元に戻せません', '消す', () => {
        saveJSON(LIB_KEY, loadLib().filter(y => y.name !== e.name)); renderLib();
      });
      row.append(x);
    }
    g.append(row);
  });
}
// export: the nine-based format (v: 2)
$('exportBtn').onclick = () => {
  const blob = new Blob([JSON.stringify(S.course, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${S.course.name || 'course'}.json`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
};
// a new course (or the same one re-imported) starts a fresh round on its first two nines
function useCourse(c, msg) {
  S.course = c; saveCourse();
  S.round = { pins: {} }; fixRound(); saveRound();
  S.score.strokes = {}; saveScore();
  N = 1; S.tap = null; savePrefs(); refresh();
  if (registered(hole())) camera(S.view); else map.jumpTo({ center: S.course.center, zoom: 16 });
  toast(msg);
}
// import: the nine-based format, or an old 18-hole file (read as OUT / IN)
$('importBtn').onclick = () => $('importFile').click();
$('importFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let c = null;
  try { c = toCourse(JSON.parse(await f.text())); } catch (err) {}
  if (!c) { toast('このファイルは読み込めませんでした'); return; }
  const go = () => { $('menu').hidden = true; useCourse(c, `「${c.name}」を読み込みました`); };
  if (roundHasData()) ask(`「${c.name}」に切り替えますか？`, '今のスコアとピン位置は消えます', '切り替える', go);
  else go();
};
// deleting the course asks inside the page (no browser confirm()); it leaves two empty nines, OUT and IN
$('wipeBtn').onclick = () => ask(`「${S.course.name || 'このコース'}」の登録を消しますか？`, 'スコアとピン位置も消えます。消す前のコースは「別のコースに切り替え」の一覧から戻せます', '消す', () => {
  const c = blankCourse(); c.name = S.course.name; c.center = S.course.center;
  useCourse(c, '登録を消しました'); renderMenu();
});
