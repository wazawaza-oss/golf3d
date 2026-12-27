/* golf3d — compui: competition screens inside settings
   joining (today's and tomorrow's list → 6-digit password) · create · overview (everyone) · organizer: names, teams,
   the app link + password and the organizer's link (LINE / copy / QR) · choosing your name
   Plain scripts loaded in order from index.html (no build step); they share top-level names. */
"use strict";

Object.assign(M_TITLE, { mJoin: 'コンペに参加する', mPin: 'パスワード', mCompNew: 'コンペを作る', mComp: 'コンペ', mRoster: '参加者と組', mLinks: '参加者に知らせる', mPick: '名前を選ぶ' });
Object.assign(M_RENDER, { mJoin: () => renderJoin(), mCompNew: () => renderCompNew(), mComp: () => renderComp(), mRoster: () => renderRoster(), mLinks: () => renderLinks(), mPick: () => comp && renderPick() });
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const compEnded = () => comp && comp.meta && comp.meta.expires < Date.now();
const fmtDay = t => { const d = new Date(t); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
const offlineMsg = '接続できませんでした。電波のある所でもう一度お試しください';

// the 「コンペ」 row on the main settings list
function renderCompRow() {
  const t = $('cpRowT'); t.textContent = '';
  if (!comp) { t.append('コンペ', el('small', '', '参加する（パスワード）・作る')); $('cpRowV').textContent = ''; return; }
  t.append((comp.meta && comp.meta.name) || 'コンペ', el('small', '', comp.meta && comp.meta.date ? comp.meta.date.replace(/-/g, '/') : ''));
  $('cpRowV').textContent = roleLabel();
}
$('goComp').onclick = () => {
  if (comp) { renderComp(); mShow('mComp'); return; }
  renderJoin(true); mShow('mJoin');
};
$('joinNew').onclick = () => {
  renderCompNew();
  if (!$('cpName').value && S.course.name && S.course.name !== UNNAMED) $('cpName').value = `${S.course.name}コンペ`.slice(0, 40);  // else the placeholder (例：秋の月例会)
  $('cpDate').value = $('cpDate').value || today();
  mShow('mCompNew');
};
// the 18 holes that would be handed out, and how many of them have both tee and green
const compRegCount = () => { const hs = localNines().flatMap(x => x.holes); return { n: hs.filter(registered).length, all: hs.length }; };
function renderCompNew() {
  $('cpNewNineV').textContent = localNines().map(x => x.name).join(' → ');
  const r = compRegCount();
  $('cpNeedReg').hidden = r.n > 0;
  $('cpNeedRegT').textContent = `先にコースを登録してください（今は ${r.n} / ${r.all}ホール）。コースがないと距離も順位も出せません。`;
  $('cpCreate').disabled = r.n === 0;
  $('cpDate').min = today(); $('cpDate').max = compLastDate(Date.now());
}
$('cpNewNine').onclick = () => { renderNinePick(); mShow('mNine'); };
$('cpGoReg').onclick = () => openSetup();
$('cpCreate').onclick = () => {
  const name = $('cpName').value.trim(), r = compRegCount();
  if (!name) { toast('コンペ名を入れてください'); $('cpName').focus(); return; }
  if (!r.n) return;
  const sure = () => ask('作成します。よろしいですか？',
    `コンペ名：${name.slice(0, 40)}\n日付：${($('cpDate').value || today()).replace(/-/g, '/')}\n回るコース：${localNines().map(x => x.name).join(' → ')}\nこのコンペは${fmtDay(compExpires($('cpDate').value || today(), Date.now()))}まで使えて、そのあと自動で消えます（途中で消すことはできません）`,
    '作成する', compCreateRun, { go: true });
  if (r.n < r.all) ask('コースが一部しか登録されていません。先に登録しますか？',
    `登録済みは ${r.n} / ${r.all}ホールです。登録していないホールは、参加者の地図に距離が出ません`,
    '登録へ進む', () => openSetup(), { go: true, alt: ['このまま作成', sure] });
  else sure();
};
async function compCreateRun() {
  const name = $('cpName').value.trim();
  $('cpCreate').disabled = true; toast('作成中…');
  try {
    await compCreate(name.slice(0, 40), $('cpDate').value || today());
    renderMenu(); renderComp(); mShow('mComp', true); toast(`「${name}」を作りました。次は参加者と組を入れてください`);
  } catch (e) { toast(offlineMsg); }
  $('cpCreate').disabled = false;
};

/* joining: today's and tomorrow's competitions (the rules show no others), then the password from the organizer */
let joinList = null, joinErr = false, joinPick = null;  // the list as last read (null: reading)
async function renderJoin(again) {
  const box = $('joinList'); box.textContent = '';
  if (again || (!joinList && !joinErr)) {
    joinList = null; joinErr = false; box.appendChild(el('p', 'grp-f', '読み込み中…'));
    try { joinList = await compListOpen(); } catch (e) { joinErr = true; }
    if ($('mJoin').hidden) return;
    box.textContent = '';
  }
  if (joinErr) {
    box.appendChild(el('p', 'grp-f err', offlineMsg));
    const g = el('div', 'grp'), b = el('button', 'mrow center', 'もう一度読み込む'); b.onclick = () => renderJoin(true);
    g.appendChild(b); box.appendChild(g); return;
  }
  const g = el('div', 'grp'), t0 = today();
  (joinList || []).forEach(x => {
    const b = el('button', 'mrow'), tx = el('span', 'mtx', x.name);
    tx.appendChild(el('small', '', `${x.date === t0 ? '今日' : '明日'}（${x.date.replace(/-/g, '/')}）`));
    b.append(tx, el('span', 'mval', comp && comp.cid === x.cid ? '参加中' : ''), el('span', 'chev', '›'));
    b.onclick = () => { if (comp && comp.cid === x.cid) { renderComp(); mShow('mComp', true); return; } joinPick = x; renderPin(); mShow('mPin'); };
    g.appendChild(b);
  });
  if (!(joinList || []).length) g.appendChild(el('div', 'mrow', '今日・明日のコンペはありません'));
  const re = el('button', 'mrow center', '一覧を読み込み直す'); re.onclick = () => renderJoin(true);
  g.appendChild(re);
  box.appendChild(g);
}
function renderPin() {
  if (!joinPick) return;
  $('pinTitle').textContent = joinPick.name;
  $('pinDate').textContent = joinPick.date.replace(/-/g, '/');
  $('pinIn').value = ''; $('pinErr').hidden = true;
  setTimeout(() => $('pinIn').focus(), 300);
}
// full-width digits (Japanese keyboards) count as digits; anything else is dropped
$('pinIn').oninput = () => { $('pinIn').value = $('pinIn').value.replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xFEE0)).replace(/\D/g, '').slice(0, 6); $('pinErr').hidden = true; };
$('pinGo').onclick = () => {
  const pin = $('pinIn').value, x = joinPick;
  if (!x) return;
  if (!/^[0-9]{6}$/.test(pin)) { $('pinErr').textContent = '6桁の数字を入れてください'; $('pinErr').hidden = false; $('pinIn').focus(); return; }
  const go = async () => {
    $('pinGo').disabled = true;
    try {
      await compJoin(x.cid, pin, 'player');
      renderMenu(); renderPick(); mShow('mPick', true);
      toast('コンペに参加しました。名簿から自分の名前を選んでください');
    } catch (e) {
      $('pinErr').textContent = denied(e) ? 'パスワードが違います（主催者に確かめてください）' : offlineMsg; $('pinErr').hidden = false;
    }
    $('pinGo').disabled = false;
  };
  if (comp) ask('別のコンペに参加しますか？', `今のコンペ「${(comp.meta && comp.meta.name) || ''}」からは抜けます`, '参加する', () => { compLeave(); go(); }, { go: true });
  else go();
};
$('pinIn').onkeydown = e => { if (e.key === 'Enter') $('pinGo').click(); };
// opened from the app link the organizer sent (js/roster.js wantJoin): LINE → Safari → home screen → the list.
// Called from js/main.js, once js/offline.js (the add-to-home card) is ready.
function joinStart() {
  if (!wantJoin || comp) return;
  $('onboard').hidden = true;  // the course comes from the organizer
  const br = a2.iOS ? 'Safari' : 'ブラウザ';
  if (a2.inApp) {
    ask(`${br}で開いてください`, `ここ（${/ Line\//.test(navigator.userAgent) ? 'LINE' : 'アプリ'}の中の画面）で参加すると、あとで${br}やホーム画面から開いたときに別の人になってしまいます。\n右上（または右下）の「…」から「${br}で開く」を選んでください`,
      'このまま使う', joinList0, { go: true });
    return;
  }
  if (a2.iOS && !a2.app) { a2Show(true); return; }  // add to the home screen first; 「このままSafariで使う」 goes on
  joinList0();
}
// the list on start: the settings sheet when there is a competition today or tomorrow, else a short note
async function joinList0() {
  let list; try { list = await compListOpen(); } catch (e) { toast(offlineMsg); return; }
  if (comp) return;
  joinList = list; joinErr = false;
  if (!list.length) { toast('今日・明日のコンペはありません（設定の「コンペ」からも探せます）', 4000); return; }
  openSheet('menu'); renderMenu(); mShow('mMain'); renderJoin(); mShow('mJoin');
}

/* overview: everyone sees it; the organizer also gets the settings below it */
function renderComp() {
  if (!comp) return;
  const m = comp.meta || {}, pl = comp.player && (comp.roster || {})[comp.player];
  $('cpTitle').textContent = m.name || 'コンペ';
  $('cpDateV').textContent = (m.date || '').replace(/-/g, '/');
  $('cpRoleV').textContent = `${roleLabel()}${pl ? '（' + pl.name + '）' : ''}`;
  $('cpMyNameV').textContent = pl ? pl.name : '選ばない';
  $('cpCourseV').textContent = comp.course ? `${comp.course.club}（${playNines().map(x => x.name).join('・')}）` : '未設定';
  $('cpLiveV').textContent = compLive ? '● つながっています' : '○ オフライン（入力は電波が戻ったら送ります）';
  if (document.activeElement !== $('cpNameE')) $('cpNameE').value = m.name || '';
  if (document.activeElement !== $('cpDateE')) $('cpDateE').value = m.date || '';
  $('cpNineV').textContent = localNines().map(x => x.name).join(' → ');
  $('cpRosterV').textContent = `${rosterList().length}人・${teams().length}組`;
  $('cpNote').textContent = compEnded() ? `このコンペは期限（${fmtDay(m.expires)}）を過ぎたので、見るだけになっています。`
    : `${comp.role === 'org' ? '主催者が配ったコース・パー・ピン位置で、全員の順位を計算します。' : ''}このコンペは${fmtDay(m.expires)}まで使えます。`;
  $('cpAgainG').hidden = !(compEnded() && comp.role === 'org');
  if (comp.meta && comp.meta.created) $('cpDateE').max = compLastDate(comp.meta.created);
  $('cpLeave').textContent = 'このコンペから抜ける';
  $('cpLeaveNote').textContent = 'このスマホをコンペから外します。コンペ自体と、ほかの人のスコアは消えません。' +
    (comp.role === 'org' ? '主催者に戻るには「主催者用リンク」が必要です。' : '「コンペ」から選んでパスワードを入れれば、また参加できます（コンペの日とその前日だけ一覧に出ます）。');
}
// a later date also keeps the competition open longer (until 3 days after it); the cleanup index moves with it
const setMeta = patch => {
  const meta = Object.assign({}, comp.meta, patch);
  if (patch.date && meta.created) meta.expires = Math.max(meta.expires, compExpires(patch.date, meta.created));
  const longer = meta.expires !== comp.meta.expires, cid = comp.cid;
  comp.meta = meta; saveComp(); renderComp();
  fb().then(f => longer ? f.D.update(f.D.ref(f.db), { [`comps/${cid}/meta`]: meta, [`expiry/${cid}`]: meta.expires }) : f.D.set(f.D.ref(f.db, cp('meta')), meta))
    .catch(() => toast(offlineMsg));
  compSyncOpen();  // the list players choose from shows the new name / date
};
$('cpNameE').onchange = () => { const v = $('cpNameE').value.trim(); if (v) setMeta({ name: v.slice(0, 40) }); };
$('cpDateE').onchange = () => { if ($('cpDateE').value) setMeta({ date: $('cpDateE').value }); };
// an organizer whose competition ran out: a new one with the same name, date, names, teams and leads (scores start empty)
$('cpAgain').onclick = () => {
  const old = comp, m = old.meta || {}, n = Object.keys(old.roster || {}).length;
  const date = m.date && m.date >= today() ? m.date : today();
  ask('同じ名簿でコンペを作り直しますか？', `コンペ名：${m.name || 'コンペ'}\n日付：${date.replace(/-/g, '/')}\nコース・参加者${n}人・組分けをそのまま使います。スコアは引き継ぎません。パスワードは新しくなるので、参加者に伝え直してください`, '作り直す', async () => {
    toast('作成中…');
    try {
      await compCreate((m.name || 'コンペ').slice(0, 40), date, { roster: old.roster, leads: old.leads, course: old.course });
      renderMenu(); renderComp(); if (!$('mLinks').hidden) renderLinks();
      toast('作り直しました。「参加者に知らせる」から新しいパスワードを伝えてください');
    } catch (e) { toast(offlineMsg); }
  }, { go: true });
};
$('cpNine').onclick = () => { renderNinePick(); mShow('mNine'); };
$('cpRoster').onclick = () => { renderRoster(); mShow('mRoster'); };
$('cpLinks').onclick = () => { renderLinks(); mShow('mLinks'); };
$('cpMyName').onclick = () => { renderPick(); mShow('mPick'); };  // the organizer may also play under a roster name
$('cpLeave').onclick = () => ask(`「${(comp.meta && comp.meta.name) || 'コンペ'}」から抜けますか？`,
  comp.role === 'org' ? '主催者が抜けると、このスマホではコンペを管理できなくなります（主催者用リンクを開けば戻れます）' : '「コンペ」から選んでパスワードを入れれば、また参加できます',
  '抜ける', () => { compLeave(); mShow('mMain'); renderMenu(); toast('コンペから抜けました'); });

/* organizer: names and teams (changes reach everyone at once, also mid-round); everyone in a team may enter that team's scores */
const rosterExtra = new Set();  // teams added (or emptied) on this screen that nobody is in yet
function rosterTeams() {
  const ts = [...new Set(teams().concat([...rosterExtra]))].sort((a, b) => a - b);
  return ts.length ? ts : [1];
}
function renderRoster() {
  const box = $('rosterList'); if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;  // don't redraw under the keyboard
  box.textContent = '';
  const list = rosterList(), shown = rosterTeams(), taken = comp.taken || {};
  shown.forEach(t => {
    box.appendChild(el('div', 'grp-t', `${t}組`));
    const g = el('div', 'grp'), people = list.filter(r => r.team === t);
    people.forEach(r => {
      const row = el('div', 'mrow rrow'), l1 = el('div', 'r1'), l2 = el('div', 'r2');
      const inp = el('input'), sel = el('select');
      inp.type = 'text'; inp.value = r.name; inp.maxLength = 12; inp.setAttribute('aria-label', '名前');
      nameLimit(inp);
      inp.onchange = () => {  // an empty box goes back to the name it had; a second "山田" becomes 山田（2）
        if (!inp.value.trim()) { inp.value = r.name; toast('名前は空にできません'); return; }
        const v = inp.value = cleanName(inp.value, list.filter(x => x.id !== r.id).map(x => x.name), r.name);
        compRosterSet(r.id, { name: v, team: r.team });
      };
      const del = el('button', 'x', '✕'); del.setAttribute('aria-label', `${r.name}を名簿から外す`);
      del.onclick = () => ask(`「${r.name}」を名簿から外しますか？`, 'この人のスコアも消えます', '外す', () => { compRosterDel(r.id); renderRoster(); });
      l1.append(inp, del);
      shown.forEach(k => { const o = el('option', '', `${k}組`); o.value = k; sel.appendChild(o); });
      sel.value = r.team; sel.setAttribute('aria-label', '組');
      sel.onchange = () => {
        if (people.length === 1) rosterExtra.add(t);  // the team being emptied stays on screen until it is deleted
        rosterExtra.delete(+sel.value); compMoveTeam(r.id, +sel.value); renderRoster();
      };
      l2.append(sel);
      if (taken[r.id]) {
        const rel = el('button', 'tag', '参加中・解除'); rel.setAttribute('aria-label', `${r.name}は名前を選び済み。選択を解除する`);
        rel.onclick = () => ask(`「${r.name}」の選択を解除しますか？`, '選んだ人のスマホに、名前の選び直しを出します', '解除する', () => compRelease(r.id).catch(() => toast(offlineMsg)));
        l2.appendChild(rel);
      } else l2.appendChild(el('span', 'st', '未参加'));
      row.append(l1, l2);
      g.appendChild(row);
    });
    const add = el('button', 'mrow add', '＋ この組に追加'); add.onclick = () => rosterAddTo(t);
    g.appendChild(add);
    if (!people.length && shown.length > 1) {
      const rm = el('button', 'mrow danger', 'この組を消す'); rm.onclick = () => { rosterExtra.delete(t); renderRoster(); };
      g.appendChild(rm);
    }
    box.appendChild(g);
  });
}
function rosterAddTo(team) {
  let n = rosterList().length + 1; const pid = 'p' + rid(8);
  while (rosterList().some(r => r.name === `参加者${n}`)) n++;
  rosterExtra.delete(team);
  compRosterSet(pid, { name: `参加者${n}`, team });
  renderRoster();
  const i = [...$('rosterList').querySelectorAll('.rrow input')].find(x => x.value === `参加者${n}`);
  if (i) { i.focus(); i.select(); }
}
$('rosterAdd').onclick = () => { rosterExtra.add(Math.max(0, ...rosterTeams()) + 1); renderRoster(); };

/* organizer: links — LINE (share sheet), copy, QR */
const QR_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
let qrP = null;
const loadQr = () => qrP || (qrP = new Promise((ok, no) => { const s = document.createElement('script'); s.src = QR_LIB; s.onload = ok; s.onerror = () => { qrP = null; no(); }; document.head.appendChild(s); }));
const LINK_WHY = {  // js/roster.js compWhy
  net: 'サーバーにつながりませんでした。少し待ってから、もう一度読み込んでください',
  end: 'このコンペは期限を過ぎているため、パスワードを出せません。電波の問題ではありません',
  gone: 'このコンペは、サーバーに残っていません（期限を過ぎて片付けられたときなど）。電波の問題ではありません',
  lost: 'このスマホが主催者だという記録が、サーバーと合わなくなっています。電波の問題ではありません。主催者用リンクがあれば、それを開くと戻れます。なければ作り直してください（一覧に同じ名前が2つ出たら、新しいパスワードで入れる方が正しいコンペです）',
  rule: 'サーバーの設定（ルール）で断られました。電波の問題ではありません'
};
function renderLinks() {
  const box = $('linkList'); box.textContent = '';
  // players: the app link + the 6-digit password (they choose the competition in the app and type it)
  box.appendChild(el('div', 'grp-t', '参加者に知らせる'));
  const g = el('div', 'grp'), prow = el('div', 'mrow'), pv = el('span', 'mval pinv', '…');
  prow.append(el('span', 'mtx', 'パスワード'), pv);
  const brow = el('div', 'mrow lbtns');
  // no password, nothing to send: the buttons wait for it, and a failure says what is wrong and what to press
  const bad = el('p', 'lnote err'), fix = el('button', 'mrow center'); let pin = null;
  const load = async () => {
    pin = null; pv.textContent = '…'; bad.hidden = fix.hidden = true; ready();
    let why = compEnded() ? 'end' : '';
    if (!why) try { pin = await ensureInvite('player'); } catch (e) { why = await compWhy(e); }
    if (!pv.isConnected) return;  // left or drawn again meanwhile
    pv.textContent = pin || '出せません'; ready();
    if (pin) return;
    const again = ['end', 'gone', 'lost'].includes(why);
    bad.textContent = `${LINK_WHY[why]}（記号：${why}）`; bad.hidden = fix.hidden = false;
    fix.textContent = again ? '同じ名簿でコンペを作り直す' : 'もう一度読み込む'; fix.onclick = again ? () => $('cpAgain').click() : load;
  };
  const ready = () => brow.querySelectorAll('button').forEach(b => b.disabled = !pin);
  const msg = pin => `${comp.meta.name}（${(comp.meta.date || '').replace(/-/g, '/')}）\nパスワード：${pin}\n\n${appLink()}\n\nリンクを開く →「ホーム画面に追加」→ ホーム画面のアイコンから開く → コンペを選んでパスワードを入れる → 自分の名前を選ぶ`;
  const mk = (txt, fn) => { const b = el('button', '', txt); b.onclick = () => pin && fn(pin); return b; };
  brow.append(
    mk('LINEで送る', async pin => { try { if (navigator.share) { await navigator.share({ text: msg(pin) }); return; } } catch (e) { if (e.name === 'AbortError') return; } copyText(msg(pin), '案内文をコピーしました'); }),
    mk('コピー', pin => copyText(msg(pin), '案内文をコピーしました')),
    mk('QRコード', pin => showQr(`アプリのリンク（パスワード ${pin}）`, appLink())));
  g.append(prow, bad, fix, brow, el('p', 'lnote', '参加者全員に、アプリのリンクとこのパスワードを送ります。参加者はアプリでこのコンペを選び（コンペの日とその前日だけ一覧に出ます）、パスワードを入れて、名簿から自分の名前を選びます'));
  box.appendChild(g);
  load();
  // the organizer's link: hands that role to another phone
  const t = el('div', 'grp-t lorg', '主催者を交代する・手伝ってもらう');
  t.prepend(el('span', 'danger-tag', '注意'));
  box.appendChild(t);
  const og = el('div', 'grp lorg'), row = el('div', 'mrow lbtns');
  const mo = (txt, fn) => { const b = el('button', '', txt); b.onclick = () => ask('主催者用リンクを出しますか？', '渡した相手が主催者になります（名簿・コース・全員のスコアを変えられます）。参加者に知らせるのは上のリンクとパスワードです', '主催者用を出す', async () => {
    let url; try { url = linkFor(await ensureInvite('org'), 'org'); } catch (e) { toast(LINK_WHY[await compWhy(e)], 5000); return; } fn(url);
  }); return b; };
  row.append(
    mo('LINEで送る', async url => { try { if (navigator.share) { await navigator.share({ title: comp.meta.name, text: `${comp.meta.name}（主催者用リンク）`, url }); return; } } catch (e) { if (e.name === 'AbortError') return; } copyText(url); }),
    mo('コピー', url => copyText(url)),
    mo('QRコード', url => showQr('主催者用リンク', url)));
  og.append(row, el('p', 'lnote', '渡した相手が主催者になり、名簿・コース・全員のスコアを変えられます。参加者には送らないでください。自分のスマホを替えるときや、主催者を手伝ってもらうときだけ使います'));
  box.appendChild(og);
}
async function copyText(s, done = 'リンクをコピーしました') { try { await navigator.clipboard.writeText(s); toast(done); } catch (e) { toast(s); } }
async function showQr(label, url) {
  try { await loadQr(); } catch (e) { toast(offlineMsg); return; }
  const q = qrcode(0, 'M'); q.addData(url); q.make();
  $('qrT').textContent = label; $('qrBox').innerHTML = q.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
  $('qr').hidden = false;
}
$('qrClose').onclick = () => $('qr').hidden = true;

/* choosing your own name from the roster (players must; the organizer may, to play too) */
function renderPick() {
  const box = $('pickList'); box.textContent = '';
  const taken = comp.taken || {};
  teams().forEach(t => {
    box.appendChild(el('div', 'grp-t', `${t}組`));
    const g = el('div', 'grp');
    rosterList().filter(r => r.team === t).forEach(r => {
      const mine = r.id === comp.player, other = taken[r.id] && taken[r.id] !== comp.uid;
      const b = el('button', 'mrow'); b.disabled = other || !!comp.player;
      b.append(el('span', 'mtx', r.name), el('span', 'mval', mine ? 'あなた' : other ? '選択済み' : ''));
      b.onclick = async () => {
        try {
          await compPick(r.id); refresh();
          toast(`「${r.name}」で参加しました（同じ${+r.team || 1}組の人のスコアも入力できます）`);
          if (comp.role === 'org') $('mBack').click(); else $('menu').hidden = true;  // the organizer came from the competition screen
        }
        catch (e) { toast(denied(e) ? 'その名前は選べません（ほかの人が選んだか、期限切れです）' : offlineMsg); }
      };
      g.appendChild(b);
    });
    box.appendChild(g);
  });
  if (!rosterList().length) box.appendChild(el('p', 'grp-f', '主催者がまだ名簿を作っていません。少し待ってから開き直してください。'));
  // e.g. chosen earlier in Safari or inside LINE, whose storage the home-screen app does not share: only the organizer can free it
  else if (!comp.player && comp.role !== 'org') box.appendChild(el('p', 'grp-f', '自分の名前が「選択済み」で選べないとき（Safariなど、別の画面で選んだときなど）は、主催者に「参加中・解除」を押してもらってから選び直してください。'));
}
function openPick() { openSheet('menu'); renderMenu(); renderPick(); mShow('mMain'); mShow('mPick'); }

// keep whichever competition screen is open in step with the server
function renderCompScreens() {
  if (!$('mComp').hidden) renderComp();
  if (!$('mRoster').hidden) renderRoster();
  if (!$('mPick').hidden && comp) renderPick();
  if (!$('mNine').hidden) renderNinePick();
}
