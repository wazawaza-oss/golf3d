/* golf3d — score: the score page, the -/+ stepper, the bottom dock, the participants sheet (solo)
   Plain scripts loaded in order from index.html (no build step); they share top-level names. */
"use strict";

/* ================= score entry ================= */
const saveScore = () => saveJSON('golf3d.score', S.score);  // this phone's own players (solo); a competition's scores go through setStroke
const strokesOf = p => p.remote ? p.strokes : S.score.strokes[p.id] || (S.score.strokes[p.id] = Array(ROUND).fill(null));
function totals(p) {
  let tot = 0, par = 0, n = 0;
  const ph = playHoles(); strokesOf(p).forEach((v, i) => { if (v) { tot += v; par += ph[i].par; n++; } });
  return { tot, diff: tot - par, n };
}
// a player's name everywhere on screen (empty names from older data look the same on every screen)
const pName = p => (p && p.name) || '（名前なし）';
/* a name as it is saved: trimmed, never empty (fallback), never the same as another one (…（2）),
   at most max characters. Says so with a toast when it had to change what was typed. */
function cleanName(v, others, fallback, max = 12) {
  let s = String(v || '').trim().slice(0, max), why = '';
  if (!s) { s = fallback; why = `名前が空なので「${s}」にしました`; }
  if (others.includes(s)) {
    const base = s; let k = 2;
    do { const tag = `（${k++}）`; s = base.slice(0, max - tag.length) + tag; } while (others.includes(s));
    why = `同じ名前の人がいるので「${s}」にしました`;
  }
  if (why) toast(why);
  return s;
}
// a name box: a toast when the text reaches the limit, so a cut-off name never goes unnoticed
function nameLimit(inp) { inp.addEventListener('input', () => { if (inp.value.length >= inp.maxLength) toast(`名前は${inp.maxLength}文字までです`); }); }
// one colour rule for a score everywhere (map bar, score table, scoreboard, JPEG): under par red, double bogey or worse blue
const scoreCls = (v, par) => v == null ? '' : v < par ? 'under' : v >= par + 2 ? 'over2' : '';
const SC_COLOR = { under: '#b3261e', over2: '#0b5cad' };  // = --sc-under / --sc-over in css/style.css
// scorecard marks on the score sheet and the scoreboard: ◯ birdie, ◎ eagle or better, □ bogey, double □ double bogey or worse
const scoreMark = (v, par) => v == null || v === par ? '' : v <= par - 2 ? 'm-eagle' : v < par ? 'm-bird' : v === par + 1 ? 'm-bogey' : 'm-dbl';
const fmtDiff = d => d === 0 ? '±0' : (d > 0 ? '+' : '') + d;
const TERM = { '-3': 'アルバトロス', '-2': 'イーグル', '-1': 'バーディー', '0': 'パー', '1': 'ボギー', '2': 'ダブルボギー', '3': 'トリプル' };
const termOf = (v, par) => v === 1 ? 'ホールインワン' : TERM[v - par] || fmtDiff(v - par);
/* score page: one player's 18-hole card (you, unless opened from the participants sheet);
   tapping a score cell opens -/+ right under that half of the card */
let scPlayer = null, scHole = 0;  // scPlayer: id of another player, null = you
const scWho = () => allPlayers().find(p => p.id === scPlayer) || me();  // me(): js/roles.js
function scoreEnter() { if (S.page !== 'score') { scHole = N - 1; grpHole = grpTeam = null; } }
function renderScore() {
  const p = scWho(), sum = $('scSum'), board = $('scBoard');
  sum.textContent = ''; board.textContent = '';
  renderGroup();
  if (!p) { $('scTitle').textContent = 'スコア表'; sum.append(el('span', '', '設定 → コンペ で自分の名前を選ぶと入力できます')); return; }
  const a = strokesOf(p), t = totals(p), isMe = comp ? p.id === comp.player : p === me(), edit = canEdit(p.id);
  $('scTitle').textContent = isMe ? 'スコア表' : `${pName(p)} のスコア表`;
  sum.append(el('b', '', t.n ? fmtDiff(t.diff) : '—'), el('span', '', t.n ? `計 ${t.tot}打 ・ ${t.n}ホール` : 'まだ入力がありません'));
  const ph = playHoles();
  halves().forEach(({ name: label, from }) => {  // front / back nine, headed by the nine's name
    const tb = el('table', 'sc my'), head = el('tr'), par = el('tr', 'par'), row = el('tr', 'mine');
    head.append(el('th', '', 'H')); par.append(el('td', '', 'Par')); row.append(el('td', '', '打数'));
    let parSum = 0, s = 0, any = false;
    for (let i = from; i < from + NINE; i++) {
      const hp = ph[i].par, v = a[i];
      head.append(el('th', '', i + 1)); par.append(el('td', '', hp)); parSum += hp;
      const c = scoreCell(p, i, i === scHole);
      c.setAttribute('role', 'button');
      c.onclick = () => { fixNote(p, i); scHole = i; renderScore(); };
      row.append(c);
      if (v != null) { s += v; any = true; }
    }
    head.append(el('th', 'sum', label)); par.append(el('td', 'sum', parSum)); row.append(el('td', 'sum', any ? s : ''));
    tb.append(head, par, row);
    board.appendChild(tb);
    if (edit && scHole >= from && scHole < from + NINE) board.appendChild(scoreStepper(p, scHole, renderScore));  // view only when not yours to enter
  });
}
/* group entry, above your own card: one hole, everyone in the cart (solo: everyone on this phone), one tap each as
   strokes against par. For copying the cart's screen into the app: holes still empty stand out. Writes through
   setStroke like every other score box. Hidden with fewer than two people. */
let grpHole = null, grpTeam = null;  // hole index 0–17 and (organizer) team on screen; null = choose when drawn
const GRP_DIFF = [-1, 0, 1, 2, 3, 4];
// the people to enter: a player's cart; the organizer: one team at a time
function grpPeople() {
  if (!comp) return { list: S.score.players, teamList: [] };
  const all = allPlayers().filter(p => canEdit(p.id));
  if (comp.role !== 'org') return { list: all, teamList: [] };
  const teamList = [...new Set(all.map(p => p.team))].sort((a, b) => a - b), own = (all.find(p => p.id === comp.player) || {}).team;
  if (!teamList.includes(grpTeam)) grpTeam = own !== undefined ? own : teamList[0];
  return { list: all.filter(p => p.team === grpTeam), teamList };
}
function renderGroup() {
  const box = $('scGroup'); box.textContent = '';
  const { list, teamList } = grpPeople();
  box.hidden = list.length < 2;
  if (box.hidden) return;
  const ph = playHoles(), count = i => list.filter(p => strokesOf(p)[i] != null).length, full = i => count(i) === list.length;
  // the next hole with someone missing, from a hole on (round the 18); -1 = none
  const nextOpen = from => { for (let k = 0; k < ROUND; k++) { const i = (from + k) % ROUND; if (!full(i)) return i; } return -1; };
  if (grpHole == null) { const i = nextOpen(N - 1); grpHole = i < 0 ? N - 1 : i; }
  const i = grpHole, hp = ph[i].par, done = ph.filter((h, k) => full(k)).length;
  const head = el('div', 'gh');
  head.append(el('b', '', comp ? '組のスコア入力' : 'みんなのスコア入力'), el('span', '', `入力済み ${done}/${ROUND}ホール`));
  box.append(head);
  if (teamList.length > 1) {
    const tm = el('div', 'gteams');
    teamList.forEach(t => {
      const b = el('button', '', `${t}組`);
      b.setAttribute('aria-pressed', t === grpTeam);
      b.onclick = () => { grpTeam = t; grpHole = null; renderScore(); };
      tm.append(b);
    });
    box.append(tm);
  }
  const chips = el('div', 'gholes');
  ph.forEach((h, k) => {
    const n = count(k), b = el('button', full(k) ? 'done' : n ? 'part' : 'open');
    b.append(el('b', '', k + 1), el('small', '', full(k) ? '✓' : n ? `${n}/${list.length}` : '未'));
    b.setAttribute('aria-pressed', k === i);
    b.setAttribute('aria-label', `${k + 1}番 ${full(k) ? '入力済み' : n ? `${n}人入力済み` : '未入力'}`);
    b.onclick = () => { grpHole = k; renderScore(); };
    chips.append(b);
  });
  box.append(chips, el('p', 'gpar', `${i + 1}番 ・ Par ${hp}（ボタンはパーとの差、下の小さい数字が打数）`));
  list.forEach(p => {
    const v = strokesOf(p)[i], row = el('div', 'grow' + (v == null ? ' open' : '')), top = el('div', 'gtop'), btns = el('div', 'gbtns');
    const set = nv => { setStroke(p, i, nv); renderScore(); };
    top.append(el('b', '', pName(p)), el('span', scoreCls(v, hp), v == null ? '未入力' : `${v}打 ${termOf(v, hp)}`));
    if (v != null) {
      const clr = el('button', 'gclr', '消す');
      clr.onclick = () => { set(null); snack(`${pName(p)}の${i + 1}番の${v}打を消しました`, () => set(v)); };
      top.append(clr);
    }
    GRP_DIFF.concat('more').forEach(d => {
      const more = d === 'more', nv = more ? Math.min(20, Math.max(v == null ? 0 : v, hp + 4) + 1) : hp + d;
      const b = el('button', ''); if (nv < 1) b.disabled = true;
      b.append(el('b', '', more ? '＋' : d ? (d > 0 ? '+' : '−') + Math.abs(d) : '±0'), el('small', '', more ? (v > hp + 4 ? v : '') : nv));
      const on = more ? v > hp + 4 : v === nv;
      b.setAttribute('aria-pressed', on);
      b.setAttribute('aria-label', more ? `${pName(p)} 打数を増やす（パー+5以上）` : `${pName(p)} ${nv}打`);
      b.onclick = () => { if (nv !== v) set(nv); };
      btns.append(b);
    });
    row.append(top, btns);
    box.append(row);
  });
  if (full(i)) {
    const nx = nextOpen(i + 1);
    if (nx < 0) box.append(el('p', 'gpar', '✓ 全ホール入力済みです'));
    else {
      const b = el('button', 'gnext', `次の未入力（${nx + 1}番）へ ›`);
      b.onclick = () => { grpHole = nx; renderScore(); };
      box.append(b);
    }
  }
}
// one score cell: colored against par; a small mark when someone else changed it (tap for who and when)
function scoreCell(p, i, sel) {
  const v = strokesOf(p)[i], hp = playHoles()[i].par, fx = comp && compFix(p.id, i);
  const c = el('td', [scoreCls(v, hp), scoreMark(v, hp), fx && 'fx', sel && 'sel'].filter(Boolean).join(' '));
  if (v != null) c.append(el('span', 'mk', v));  // the number sits in a span so the mark can be drawn round it
  c.setAttribute('aria-label', `${i + 1}番 ${v == null ? '未入力' : v + '打'}${fx ? `（${fx.who}が修正）` : ''}`);
  return c;
}
function fixNote(p, i) {
  const fx = comp && compFix(p.id, i); if (!fx) return;
  const d = new Date(fx.t);
  toast(`${i + 1}番：${fx.who}が修正（${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}）`);
}
function scoreStepper(p, i, after, title) {
  const hp = playHoles()[i].par, v = strokesOf(p)[i], box = el('div', 'stepper');
  const set = nv => { setStroke(p, i, nv); after(); };
  const hd = el('div', 'sh');  // with a name (scoreboard): the name on top, the hole under it, so a long name never hides the hole
  hd.append(el('b', '', title || `${i + 1}番`), el('span', '', title ? `${i + 1}番・Par ${hp}` : `Par ${hp}`));
  const stp = el('div', 'stp'), minus = el('button', '', '−'), plus = el('button', '', '＋');
  const val = el('div', 'val ' + scoreCls(v, hp));
  val.append(el('b', '', v == null ? '—' : v), el('small', '', v == null ? '未入力' : termOf(v, hp)));
  minus.setAttribute('aria-label', '1打減らす'); plus.setAttribute('aria-label', '1打増やす');
  minus.onclick = () => set(v == null ? hp - 1 : Math.max(1, v - 1));
  plus.onclick = () => set(v == null ? hp : Math.min(20, v + 1));
  stp.append(minus, val, plus);
  const clr = el('button', 'clr', '消す'); clr.disabled = v == null;
  clr.onclick = () => { set(null); snack(`${allPlayers().length > 1 ? p.name + 'の' : ''}${i + 1}番の${v}打を消しました`, () => set(v)); };  // undo for a few seconds
  box.append(hd, stp, clr);
  return box;
}

/* bottom dock: the score for the hole on screen, entered with − / ＋ (same rules as the score page).
   In a competition it is the person shown in the dock: your own name at first; tapping it moves on to the others in
   your cart (the organizer: everyone). */
function renderDock() {
  const p = me(), i = N - 1, hp = playHoles()[i].par, v = p ? strokesOf(p)[i] : null, many = dockMany();
  $('dkMinus').disabled = $('dkPlus').disabled = !p;
  $('dkVal').className = 'dv ' + scoreCls(v, hp) + (many ? ' who' : '');
  // in a competition: whose score it is (the hole and par are in the panel at the top; with both, a long name pushed them off)
  $('dkHole').textContent = !p ? '名前を選んでください' : comp ? `${p.name}${many ? ' ▸' : ''}` : `${N}番 Par ${hp}`;
  $('dkNum').textContent = v == null ? '—' : v;
  $('dkTerm').textContent = v == null ? '未入力' : termOf(v, hp);
}
function dockStep(d) {
  const p = me(); if (!p) return;
  const i = N - 1, hp = playHoles()[i].par, v = strokesOf(p)[i];
  setStroke(p, i, d < 0 ? (v == null ? hp - 1 : Math.max(1, v - 1)) : (v == null ? hp : Math.min(20, v + 1)));
  renderDock();
}
$('dkMinus').onclick = () => dockStep(-1);
$('dkPlus').onclick = () => dockStep(1);
$('dkVal').onclick = () => dockNext();

// names saved by older versions: empty ones and repeats get told apart once (only the names change)
(() => {
  const seen = [];
  S.score.players.forEach((p, i) => {
    const base = String(p.name || '').trim() || (i ? `参加者${i + 1}` : '自分');
    let s = base;
    for (let k = 2; seen.includes(s); k++) s = `${base.slice(0, 9)}（${k}）`;
    if (s !== p.name) p.name = s;
    seen.push(s);
  });
})();

/* participants sheet (menu): names, adding/removing, and entering other people's scores */
function renderPlayers() {
  const list = $('plList'); list.textContent = '';
  S.score.players.forEach((p, idx) => {
    const row = el('div', 'prow'), inp = el('input');
    inp.type = 'text'; inp.value = p.name; inp.maxLength = 12; inp.setAttribute('aria-label', '名前');
    inp.oninput = () => { p.name = inp.value; saveScore(); };
    nameLimit(inp);
    inp.onchange = () => {  // when the box is left: no empty name, no second "自分"
      p.name = inp.value = cleanName(inp.value, S.score.players.filter(x => x !== p).map(x => x.name), idx ? `参加者${idx + 1}` : '自分');
      saveScore();
    };
    const go = el('button', 'btn', idx ? 'スコア表' : '自分');
    go.disabled = !idx;
    go.onclick = () => { $('players').hidden = true; scPlayer = p.id; scHole = N - 1; goPage('score'); };
    const del = el('button', 'del', '削除'); del.setAttribute('aria-label', `${p.name}を削除`); del.disabled = !idx;
    del.onclick = () => {
      const k = (S.score.strokes[p.id] || []).filter(x => x != null).length;
      ask(`「${pName(p)}」を削除しますか？`, k ? `入力済みのスコア（${k}ホール分）も消えます` : 'スコアはまだ入っていません', '削除',
        () => { S.score.players = S.score.players.filter(x => x !== p); delete S.score.strokes[p.id]; saveScore(); renderPlayers(); });
    };
    row.append(inp, go, del);
    list.appendChild(row);
  });
  $('plAdd').disabled = S.score.players.length >= 8;
}
$('goPlayers').onclick = () => { renderPlayers(); openSheet('players'); };
$('plClose').onclick = () => { $('players').hidden = true; backToMenu(); };
$('plAdd').onclick = () => {
  let k = S.score.players.length + 1; while (S.score.players.some(x => x.name === `参加者${k}`)) k++;
  S.score.players.push({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: `参加者${k}` });
  saveScore(); renderPlayers();
  const ins = $('plList').querySelectorAll('input'); ins[ins.length - 1].select();
};
$('scWipe').onclick = () => {
  const k = Object.values(S.score.strokes).reduce((s, a) => s + (a || []).filter(x => x != null).length, 0);
  if (!k) { toast('消すスコアはありません'); return; }
  ask(`全員分（${S.score.players.length}人）のスコアを消しますか？`, `入力済みの${k}ホール分がすべて消えます。消すと元に戻せません。参加者の名前は残ります`, 'すべて消す',
    () => { S.score.strokes = {}; saveScore(); toast('スコアを消しました'); });
};

