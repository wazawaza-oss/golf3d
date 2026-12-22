// node pipeline/shot.mjs 出力フォルダ "h=4&v=tee" "h=9&v=tee&ex=1.3&g=L" ... （390px幅、エラーがあれば即終了）
import {createRequire} from 'node:module';import {serve} from './serve.mjs';const{chromium}=createRequire(import.meta.url)('playwright');
const[,,out,...qs]=process.argv,s=await serve(0),b=await chromium.launch(),x=await b.newContext({viewport:{width:+process.env.VW||390,height:+process.env.VH||844},deviceScaleFactor:+(process.env.DSF||2),isMobile:true,hasTouch:true});let bad=0,wide=[];
const work=async L=>{const p=await x.newPage();let fail;const F=new Promise((_,r)=>fail=r);F.catch(()=>{});
 p.on('console',m=>{if(['error','warning'].includes(m.type())&&!m.text().includes('ReadPixels')){bad++;console.log(m.type(),m.text().slice(0,600))}});p.on('requestfailed',r=>{bad++;console.log('通信失敗',r.url())});p.on('pageerror',e=>{bad++;console.log('ERR',e.message);fail(e)});
 await p.goto(`http://localhost:${s.address().port}/viewer/index.html`);await Promise.race([F,p.waitForFunction(()=>window.V3?.ready,null,{timeout:20000})]);
 for(const k of L){const o=Object.fromEntries(new URLSearchParams(k));const i=await p.evaluate(async o=>{V3.setEx(+(o.ex||1));await V3.setHole(+o.h);V3.setGreen(o.g||null);V3.setView(o.v||'tee');await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const e=document.documentElement;return{sw:Math.max(e.scrollWidth,...[...document.querySelectorAll('header *,footer *,#note')].map(q=>Math.ceil(q.getBoundingClientRect().right))),w:innerWidth,...V3.info()}},o);if(i.sw>i.w)wide.push([k,i.sw]);
  await p.screenshot({path:`${out}/${k.replace(/[=&]/g,'')}.png`});if(process.env.INFO)console.log(k,i.triangles,i.calls)}};
const n=Math.min(3,qs.length);try{await Promise.all([...Array(n)].map((_,j)=>work(qs.filter((_,i)=>i%n===j))))}catch(e){console.log('中断',e.message.slice(0,200))}
await b.close();s.close();console.log('枚数',qs.length,'エラー・警告',bad,'横はみ出し',wide.length?JSON.stringify(wide):0);process.exit(bad||wide.length?1:0);
