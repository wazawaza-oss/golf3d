/* Builds js/vendor/firebase-app.min.js: the parts of the Firebase web SDK this app uses, in one file kept with the app.
   node tools/export-firebase.mjs <folder where `npm i firebase@12.4.0 esbuild` was run>
   Before 2026-12-27 the three files came from www.gstatic.com at run time. One own file is stored by the service worker
   (js/share.js fb() can also ask for it again after a failure). initializeAuth, not getAuth: getAuth prepares pop-up
   sign-in, and on iPhone it waits for apis.google.com before anything else; anonymous sign-in never needs that. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const dir = path.resolve(process.argv[2] || '.'), out = path.resolve(import.meta.dirname, '../js/vendor');
execFileSync('npx', ['esbuild', '--bundle', '--minify', '--format=esm', '--target=es2020', '--legal-comments=eof', `--outfile=${out}/firebase-app.min.js`], {
  cwd: dir, stdio: ['pipe', 'inherit', 'inherit'],
  input: `export { initializeApp } from 'firebase/app';
export { initializeAuth, signInAnonymously, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence } from 'firebase/auth';
export { getDatabase, ref, get, set, update, onValue, goOffline, goOnline } from 'firebase/database';`
});
console.log('firebase-app.min.js', (fs.statSync(`${out}/firebase-app.min.js`).size / 1024).toFixed(0) + 'KB');
