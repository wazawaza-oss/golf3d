// 検証用の簡易サーバー（localhostのみ）: node pipeline/serve.mjs 8080
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import{pathToFileURL,fileURLToPath}from'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),M={html:'text/html;charset=utf-8',js:'text/javascript',json:'application/json',glb:'model/gltf-binary',webp:'image/webp',png:'image/png'};
export const serve=port=>new Promise(ok=>{const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':M[f.split('.').pop()]||'application/octet-stream','cache-control':'no-store'});fs.createReadStream(f).pipe(r)}).listen(port,'127.0.0.1',()=>ok(s))});
if(import.meta.url===pathToFileURL(process.argv[1]).href){const p=+process.argv[2]||8080;await serve(p);console.log(`http://localhost:${p}/viewer/index.html`)}
