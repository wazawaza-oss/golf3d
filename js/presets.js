/* golf3d — presets: courses that come with the app, ready to play (no searching, no placing), and what is known about
   their holes: listed yardage, both greens, ground heights. Written by tools/export-hakone-app.mjs from tools/presets.head.js:
   edit those, not js/presets.js.
   A hole on screen is recognised by where its tee and green are (presetHole), so the same information shows for a course
   registered by hand and for a competition's players, who only get {par, tee, green}.
   reg / pri = yards as listed by booking sites for the Regular / Prince tees (totals 5,518 / 4,311 agree with the club's; not checked against the
   score card); bend = extra yards along the hole's bend, over the straight line; tz / z = ground height (GSI 5 m mesh);
   base = the green registered; cut = the part of the 3D ground replaced by the hole's own finer mesh (metres, js/model.js).
   Plain scripts loaded in order from index.html (no build step); they share top-level names. */
"use strict";

const PRESETS = [{
  id: 'hakone-en', name: '箱根園ゴルフ場', words: /箱根園|はこねえん|ハコネエン|hakone-?\s?en/i, center: [139.0207, 35.2112],
  sub: '18ホール・Par 71・レギュラー 5,518Y', teeName: 'レギュラー',
  credit: 'コースの形・位置：© OpenStreetMap contributors（ODbL・Overture Maps経由）／標高・樹木：地理院タイル（標高タイル・シームレス空中写真）を加工して作成／ヤード：ゴルフ予約サイトの掲載値（スコアカードとは未照合）',
  holes: [
    {no:1,par:4,hdcp:9,reg:260,pri:260,tee:[139.01503,35.2124478],tz:800.9,base:'S',greens:[{id:'S',ll:[139.016337,35.2108584],z:796,r:27,bend:17}],noFw:false,cut:{line:[[-516.3,138.4],[-406.9,42.7],[-393.2,-1.2],[-397.3,-37.9]],r:58}},
    {no:2,par:3,hdcp:15,reg:125,pri:125,tee:[139.0168992,35.2111189],tz:801.6,base:'S',greens:[{id:'S',ll:[139.0172205,35.2119122],z:809.4,r:18,bend:0}],noFw:false,cut:{line:[[-346.1,-9],[-316.8,79]],r:58}},
    {no:3,par:4,hdcp:3,reg:326,pri:226,tee:[139.0165041,35.2122502],tz:809.3,base:'R',greens:[{id:'L',ll:[139.0187416,35.2133422],z:834.9,r:12,bend:3},{id:'R',ll:[139.018997,35.213231],z:836.2,r:13,bend:4}],noFw:false,cut:{line:[[-382,116.5],[-302.1,144],[-231.7,200.9],[-165.3,230.8]],r:58}},
    {no:4,par:4,hdcp:13,reg:350,pri:200,tee:[139.0207625,35.2129766],tz:878,base:'S',greens:[{id:'S',ll:[139.0222368,35.2104364],z:862.3,r:21,bend:1}],noFw:false,cut:{line:[[5.7,197.1],[63.4,49.5],[139.9,-84.7]],r:58}},
    {no:5,par:5,hdcp:7,reg:500,pri:345,tee:[139.0224316,35.2099592],tz:852.6,base:'S',greens:[{id:'S',ll:[139.0249629,35.2071456],z:823,r:20,bend:21}],noFw:false,cut:{line:[[157.7,-137.7],[278.2,-386],[332,-435.2],[388.2,-449.8]],r:58}},
    {no:6,par:4,hdcp:1,reg:380,pri:250,tee:[139.0255716,35.2071628],tz:827.7,base:'S',greens:[{id:'S',ll:[139.0243366,35.2097133],z:840.5,r:25,bend:16}],noFw:false,cut:{line:[[443.6,-447.9],[377.2,-371],[353.2,-323],[321.3,-221.3],[331.1,-164.9]],r:58}},
    {no:7,par:4,hdcp:11,reg:320,pri:215,tee:[139.0217584,35.2101624],tz:861.3,base:'L',greens:[{id:'L',ll:[139.0200506,35.2120185],z:864.5,r:13,bend:2},{id:'R',ll:[139.0203527,35.2121314],z:865.8,r:16,bend:8}],noFw:false,cut:{line:[[96.4,-115.1],[-1.5,39.2],[-33.6,70.4],[-43.5,97.9]],r:58}},
    {no:8,par:3,hdcp:17,reg:131,pri:131,tee:[139.0198528,35.2126095],tz:849.5,base:'R',greens:[{id:'L',ll:[139.0195174,35.2130558],z:836.4,r:13,bend:0},{id:'R',ll:[139.0198374,35.2136809],z:849.1,r:16,bend:0}],noFw:false,cut:{line:[[-32.3,156.5],[-89,250.4]],r:61.1}},
    {no:9,par:4,hdcp:5,reg:365,pri:255,tee:[139.018451,35.2152994],tz:891.4,base:'R',greens:[{id:'L',ll:[139.015615,35.2136496],z:816.1,r:15,bend:0},{id:'R',ll:[139.0153902,35.2137333],z:815.6,r:15,bend:0}],noFw:true,cut:{line:[[-204.8,454.8],[-473,276.3]],r:58}},
    {no:10,par:5,hdcp:4,reg:480,pri:400,tee:[139.0160104,35.2125441],tz:809.1,base:'L',greens:[{id:'L',ll:[139.0191256,35.2142161],z:850.5,r:15,bend:0},{id:'R',ll:[139.0190968,35.2139993],z:849.4,r:13,bend:0}],noFw:false,cut:{line:[[-427,149.1],[-144.4,325.3]],r:58}},
    {no:11,par:4,hdcp:10,reg:289,pri:240,tee:[139.0210856,35.2130616],tz:881.4,base:'S',greens:[{id:'S',ll:[139.0225685,35.2109506],z:867.9,r:24,bend:8}],noFw:false,cut:{line:[[35.1,206.5],[113.1,125.4],[139.8,76.5],[148.2,24.7],[170.1,-27.7]],r:58}},
    {no:12,par:3,hdcp:16,reg:135,pri:130,tee:[139.023348,35.2102996],tz:871.8,base:'S',greens:[{id:'S',ll:[139.0250087,35.2104944],z:847.4,r:18,bend:0}],noFw:false,cut:{line:[[241.1,-99.9],[392.3,-78.3]],r:58}},
    {no:13,par:4,hdcp:8,reg:361,pri:320,tee:[139.025385,35.2104804],tz:846.4,base:'S',greens:[{id:'S',ll:[139.0258226,35.207581],z:834.7,r:22,bend:6}],noFw:false,cut:{line:[[426.6,-79.8],[417.9,-108.2],[422.8,-265.5],[443.3,-351.6],[466.4,-401.5]],r:58}},
    {no:14,par:4,hdcp:2,reg:340,pri:214,tee:[139.0262077,35.2081704],tz:836.2,base:'S',greens:[{id:'S',ll:[139.0263123,35.2105211],z:860,r:20,bend:4}],noFw:false,cut:{line:[[501.5,-336.1],[484.5,-194],[511,-75.3]],r:58}},
    {no:15,par:3,hdcp:14,reg:110,pri:110,tee:[139.0262846,35.2114099],tz:861.8,base:'S',greens:[{id:'S',ll:[139.0252826,35.2110095],z:850.4,r:17,bend:0}],noFw:false,cut:{line:[[508.5,23.3],[417.3,-21.1]],r:58}},
    {no:16,par:4,hdcp:12,reg:260,pri:240,tee:[139.0258659,35.211708],tz:864.7,base:'S',greens:[{id:'S',ll:[139.0233872,35.210739],z:880.2,r:21,bend:0}],noFw:true,cut:{line:[[470.4,56.4],[244.7,-51.1]],r:58}},
    {no:17,par:5,hdcp:6,reg:436,pri:380,tee:[139.0227435,35.2120558],tz:896,base:'S',greens:[{id:'S',ll:[139.019876,35.2145965],z:858.4,r:14,bend:4}],noFw:false,cut:{line:[[186.1,95],[137.1,174.3],[65.9,254.3],[-45.3,361.3],[-75,376.8]],r:58}},
    {no:18,par:4,hdcp:18,reg:350,pri:270,tee:[139.0187411,35.2146745],tz:863.1,base:'R',greens:[{id:'L',ll:[139.0160783,35.21313],z:815.8,r:12,bend:0},{id:'R',ll:[139.0157785,35.2132653],z:814.6,r:16,bend:0}],noFw:true,cut:{line:[[-178.4,385.5],[-437.3,223.2]],r:58}}
  ]
}];

// the preset as a course of this app (js/state.js toCourse format): OUT = 1–9, IN = 10–18, all placed
function presetCourse(p) {
  const hole = (h, i) => ({ n: i + 1, par: h.par, hdcp: h.hdcp, tee: h.tee, green: h.greens.find(g => g.id === h.base).ll, src: 'osm', ok: true, yd: { white: h.reg, red: h.pri } });
  const pts = p.holes.flatMap(h => [h.tee, ...h.greens.map(g => g.ll)]), lng = pts.map(q => q[0]), lat = pts.map(q => q[1]);
  return toCourse(JSON.parse(JSON.stringify({ v: 2, name: p.name, center: p.center,
    nines: [{ id: 'out', name: 'OUT', holes: p.holes.slice(0, NINE).map(hole) }, { id: 'in', name: 'IN', holes: p.holes.slice(NINE).map(hole) }],
    tees: [{ id: 'white', name: p.teeName, color: '#ffffff' }, { id: 'red', name: 'プリンス', color: '#d93025' }], baseTee: 'white',
    area: { bbox: [Math.min(...lng) - .001, Math.min(...lat) - .001, Math.max(...lng) + .001, Math.max(...lat) + .001], osm: null, name: p.name } })));
}
// what is known about a hole, or null: its green is one of the preset hole's greens, and its tee is near that hole's
function presetHole(h) {
  if (!h || !h.tee || !h.green) return null;
  for (const p of PRESETS) {
    if (distM(p.center, h.green) > 3000) continue;
    const q = p.holes.find(q => q.greens.some(g => distM(g.ll, h.green) < 35) && distM(q.tee, h.tee) < 90);
    if (q) return q;
  }
  return null;
}
/* a hole with two greens: { q, side, L, R }, else null. side = the green in use today: the one the pin stands on, else the one
   chosen for this round (S.round.side = { 1..18: 'L' | 'R' }, this phone only), else null = 当日未確定 */
function twoGreens(n = N) {
  if (inSetup()) return null;
  const q = presetHole(playHoles()[n - 1]); if (!q || q.greens.length < 2) return null;
  const [L, R] = q.greens, pin = S.round.pins[n] || compPin(n), s = (S.round.side || {})[n];
  return { q, L, R, side: pin ? (distM(pin, L.ll) < distM(pin, R.ll) ? 'L' : 'R') : s === 'L' || s === 'R' ? s : null };
}
const sideLL = n => { const g = twoGreens(n); return g && g.side ? g[g.side].ll : null; };
const undecided = () => { const g = twoGreens(); return !!g && !g.side; };
