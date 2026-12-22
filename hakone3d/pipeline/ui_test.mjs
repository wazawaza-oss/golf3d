// 必要なときだけ描くか・ボタン・左右グリーン・保存領域を使わないこと・外部通信なし、を確認
import {createRequire} from 'node:module';import {serve} from './serve.mjs';const{chromium}=createRequire(import.meta.url)('playwright');
const s=await serve(0),b=await chromium.launch(),x=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),p=await x.newPage(),err=[],ext=[],R=[];let bytes={};
p.on('pageerror',e=>err.push(e.message));p.on('console',m=>m.type()==='error'&&err.push(m.text()));p.on('request',r=>{if(!r.url().startsWith('http://localhost')&&!/^(data|blob):/.test(r.url()))ext.push(r.url())});
p.on('response',async r=>{try{bytes[new URL(r.url()).pathname]=(await r.body()).length}catch{}});
const ok=(n,c,i='')=>{R.push(!!c);console.log(c?'OK':'NG',n,i)},f=()=>p.evaluate(()=>V3.frames);
await p.goto(`http://localhost:${s.address().port}/viewer/index.html`);await p.waitForFunction(()=>window.V3?.ready,null,{timeout:20000});await p.waitForTimeout(1500);
const n0=Object.values(bytes).reduce((a,b)=>a+b,0);console.log('初回の読み込み',(n0/1024).toFixed(0)+'KB（three.js込み・非圧縮）');
let a=await f();await p.waitForTimeout(5000);ok('放置中（5秒）は描き直さない',await f()===a,`${a}→${await f()}`);
await p.mouse.move(200,300);await p.mouse.down();await p.mouse.move(240,310,{steps:4});await p.mouse.up();await p.waitForTimeout(200);let c=await f();ok('操作すると描き直す',c>a,`+${c-a}`);await p.waitForTimeout(800);ok('操作後に止まる',await f()===c);
for(let i=0;i<2;i++){await p.tap('#next');await p.waitForTimeout(500)}ok('次のホール→3番',(await p.textContent('#t')).startsWith('3番'));
ok('2グリーンは未確定が初期値',await p.locator('.f.q:visible').count()===2);await p.tap('#gr button:has-text("左グリーン")');await p.waitForTimeout(200);ok('左を選ぶと旗は1本',await p.locator('.f:visible').count()===1&&(await p.textContent('#t')).includes('左'));
await p.tap('#gr button:has-text("当日未確定")');await p.waitForTimeout(100);ok('未確定に戻せる',await p.locator('.f.q:visible').count()===2);
for(const v of['グリーン','全体','真上','ティー']){await p.tap(`#vw button:text-is("${v}")`);await p.waitForTimeout(150)}for(let i=0;i<3;i++){await p.tap('#prev');await p.waitForTimeout(400)}ok('前へ→18番に回る',(await p.textContent('#t')).startsWith('18番'));
ok('公式と幾何距離を別表示',/公式.*350.*幾何.*左\d+／右\d+/.test(await p.textContent('#t')));ok('保存領域・SW不使用',await p.evaluate(async()=>localStorage.length===0&&(await navigator.serviceWorker.getRegistrations()).length===0));ok('外部通信なし',!ext.length,ext.join());ok('エラーなし',!err.length,err.join());
await b.close();s.close();process.exit(R.every(Boolean)?0:1);
