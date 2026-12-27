/* golf3d — roster: names and teams, the players' password and the organizer's link, this phone's role notice,
   opening the app from a shared link (needs js/share.js)
   Plain scripts loaded in order from index.html (no build step); they share top-level names. */
"use strict";

/* ---------- names, roster, invites ---------- */
async function compPick(pid) {
  const f = await withTimeout(fb(), 15000), u = { [`taken/${pid}`]: comp.uid, [`members/${comp.uid}/player`]: pid };
  await withTimeout(f.D.update(f.D.ref(f.db, `comps/${comp.cid}`), u), 15000);
  comp.player = pid; (comp.taken = comp.taken || {})[pid] = comp.uid; saveComp();
}
// the organizer undoes a wrong choice: the name is free again and that phone is asked to choose
async function compRelease(pid) {
  const uid = (comp.taken || {})[pid]; if (!uid) return;
  const f = await fb(), u = { [`taken/${pid}`]: null }; u[`members/${uid}/player`] = null;
  await f.D.update(f.D.ref(f.db, `comps/${comp.cid}`), u);
}
function compRosterSet(pid, r) {
  comp.roster = Object.assign({}, comp.roster, { [pid]: r }); saveComp();
  fb().then(f => f.D.set(f.D.ref(f.db, cp('roster/' + pid)), r)).catch(() => toast('保存できませんでした。電波を確認してください'));
}
const saveFail = () => toast('保存できませんでした。電波を確認してください');
const compUpdate = u => fb().then(f => f.D.update(f.D.ref(f.db, `comps/${comp.cid}`), u)).catch(saveFail);
function compRosterDel(pid) {
  const r = comp.roster[pid], u = { [`roster/${pid}`]: null, [`scores/${pid}`]: null, [`taken/${pid}`]: null };
  if (r && leadOf(r.team) === pid) { u[`leads/t${r.team}`] = null; delete comp.leads['t' + r.team]; }
  delete comp.roster[pid]; if (comp.scores) delete comp.scores[pid]; saveComp();
  compUpdate(u);
}
// moving someone to another team (an old team lead mark from before 2026-11 is cleared with it; leads no longer mean anything)
function compMoveTeam(pid, team) {
  const r = comp.roster[pid]; if (!r || +r.team === team) return;
  const u = { [`roster/${pid}`]: { name: r.name, team } };
  if (leadOf(r.team) === pid) { u[`leads/t${r.team}`] = null; delete comp.leads['t' + r.team]; }
  comp.roster = Object.assign({}, comp.roster, { [pid]: { name: r.name, team } }); saveComp();
  compUpdate(u);
}
// one key per role: the players share a 6-digit password, and the organizer's link (22 letters) hands that role to
// another phone. A competition made before 2026-12 also keeps its old 22-letter players' key (joined phones need it).
const inviteNew = {};  // a key made but not confirmed yet: trying again sends the same one, never a second password
async function ensureInvite(role) {
  const fits = k => role === 'player' ? /^[0-9]{6}$/.test(k) : /^[A-Za-z0-9]{22}$/.test(k), cid = comp.cid;
  const find = all => (Object.entries(all || {}).find(([k, v]) => v.role === role && fits(k)) || [])[0];
  const hit = find(comp.invites); if (hit) return hit;
  return fbDo(async f => {
    const all = (await f.D.get(f.D.ref(f.db, `comps/${cid}/invites`))).val() || {}, id = cid + role;
    let key = find(all);
    if (!key) {
      key = inviteNew[id] = inviteNew[id] || (role === 'player' ? pin6() : rid(22)); all[key] = { role, t: Date.now() };
      await f.D.set(f.D.ref(f.db, `comps/${cid}/invites/${key}`), all[key]);
    }
    if (comp && comp.cid === cid) { comp.invites = all; saveComp(); }
    return key;
  });
}
// why the organizer's request failed. Not every failure is the signal: net · end (past its date) · gone (deleted from the
// server) · lost (the server does not know this phone as the organizer: its anonymous sign-in was made anew) · rule
async function compWhy(e) {
  if (!denied(e)) return 'net';
  if (compEnded()) return 'end';
  try {
    const cid = comp.cid, f = await withTimeout(fb(), 15000), read = p => withTimeout(f.D.get(f.D.ref(f.db, p)), 10000).then(s => s.val());
    if (await read(`expiry/${cid}`) == null) return 'gone';
    const m = await read(`comps/${cid}/members/${f.uid}`);
    return m && m.role === 'org' ? 'rule' : 'lost';
  } catch (x) { return denied(x) ? 'rule' : 'net'; }
}
// openExternalBrowser=1: LINE opens the link straight in Safari / Chrome instead of its own browser, whose storage is
// separate (a name chosen inside LINE was not there when the same person later opened the app in the browser)
const linkFor = (key, role) => `${location.origin}${location.pathname}?c=${comp.cid}&k=${key}&r=${role}&openExternalBrowser=1`;
// the link players get: just the app; join=1 shows the way in (Safari → home screen → list → password → name).
// iPhone Safari keeps it in the address, so the app added to the home screen from there opens with it too.
const appLink = () => `${location.origin}${location.pathname}?join=1&openExternalBrowser=1`;
let wantJoin = false;  // opened from that link (js/compui.js joinStart)

/* ---------- this phone's role, and a short notice when it changes ---------- */
const roleKind = () => !comp ? 'solo' : comp.role === 'org' ? 'org' : 'player';
const roleLabel = () => ROLE_NAME[roleKind()] || '';
function roleNotice() {
  if (!comp || !comp.meta || !comp.roster) return;
  const k = roleKind(), t = myTeam(), now = `${k}:${t || ''}`, was = comp.seen;
  if (now === was) return;
  comp.seen = now; saveComp();
  if (!was) return;  // the first look after joining: nothing has changed yet
  const [wk, wt] = was.split(':');
  const msg = k === 'org' ? (wk === 'org' ? '' : '主催者になりました')
    : t && wt && String(t) !== wt ? `${t}組に移りました（${t}組の人のスコアを入力できます）` : '';
  if (msg) toast(msg);
}

/* ---------- opening a link ---------- */
(() => {
  const q = new URLSearchParams(location.search), c = q.get('c'), r = q.get('r'), ua = navigator.userAgent;
  if (!c && !q.has('join')) return;
  // a link sent without openExternalBrowser opened inside LINE: ask LINE once to hand it to the browser
  if (/ Line\//.test(ua) && !q.has('openExternalBrowser')) { q.set('openExternalBrowser', '1'); location.replace(`${location.pathname}?${q}${location.hash}`); return; }
  const inApp = / Line\/|FBAN|FBAV|Instagram/.test(ua), iOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // the players' app link, and players' links from before 2026-12 (they no longer join by themselves: the list and
  // the password do). iPhone Safari and in-app browsers keep ?join=1 in the address (home screen / "open in Safari").
  if (!c || r !== 'org') {
    wantJoin = true;
    const keep = inApp || (iOS && !isHomeApp());
    history.replaceState(null, '', location.pathname + (keep ? '?join=1&openExternalBrowser=1' : '') + location.hash);
    return;
  }
  // the organizer's link: inside an in-app browser it stays in the address, so "open in browser" carries it along
  const k = q.get('k') || '';
  if (!inApp) history.replaceState(null, '', location.pathname + location.hash);
  if (!/^[A-Za-z0-9]{10}$/.test(c) || !/^[A-Za-z0-9]{22}$/.test(k)) { toast('このリンクは正しくありません'); return; }
  // the home-screen app opens at the address it was added from every time: that link counts once (js/share.js)
  const home = isHomeApp(), used = () => { if (home && !linkUsed().includes(k)) saveJSON('golf3d.linkUsed', linkUsed().concat(k).slice(-20)); };
  if (home && linkUsed().includes(k)) return;
  if (comp && comp.cid === c && comp.key === k) { used(); return; }  // already in with this link
  const go = () => compJoin(c, k, r)
    .then(() => { used(); toast('コンペに主催者として参加しました'); })
    .catch(e => { if (denied(e)) used(); toast(denied(e) ? 'このリンクは使えません（期限切れか、無効になっています）' : '接続できませんでした。電波のある所でもう一度リンクを開いてください'); });
  const join = () => comp ? ask('別のコンペに参加しますか？', `今のコンペ「${(comp.meta && comp.meta.name) || ''}」からは抜けます`, '参加する', () => { compLeave(); go(); }) : go();
  if (inApp) ask(`${iOS ? 'Safari' : 'ブラウザ'}で開いてください`,
    `ここ（${/ Line\//.test(ua) ? 'LINE' : 'アプリ'}の中の画面）で主催者になると、あとでブラウザやホーム画面から開いたときに主催者ではなくなります。
右上（または右下）の「…」から「${iOS ? 'Safari' : 'ブラウザ'}で開く」を選んでください`,
    'このまま参加する', join, { go: true });
  else join();
})();
compConnect();
