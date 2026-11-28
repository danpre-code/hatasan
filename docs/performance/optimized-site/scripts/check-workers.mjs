import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const base=process.env.HATASAN_WORKERS_URL||'http://127.0.0.1:4175';
const rows=[];
for(const file of ['/','/en/','/en','/index.html','/menu.html','/eventi.html','/contatti.html','/ordina.html','/en/index.html','/en/menu.html','/en/eventi.html','/en/contatti.html','/en/order.html','/assets/tailwind.css','/assets/fonts/montserrat-latin.woff2','/video/hero.mp4','/assets/video/hero-mobile.mp4','/Menu-Hata-San-Novembre-2026.pdf','/docs/performance/optimized-site/README.md','/package.json']){
 const r=await fetch(base+file,{method:'HEAD',redirect:'manual'});const expected=['/package.json','/docs/performance/optimized-site/README.md'].includes(file)?404:file==='/en'?301:200;
 assert.equal(r.status,expected,file);
 if(file.startsWith('/assets/')||file.startsWith('/video/'))assert.equal(r.headers.get('cache-control'),'public, max-age=86400, must-revalidate',file);
 rows.push({path:file,status:r.status,location:r.headers.get('location'),type:r.headers.get('content-type'),cache:r.headers.get('cache-control')});
}
const range=await fetch(base+'/assets/video/hero-mobile.mp4',{headers:{Range:'bytes=0-1023'}});assert.equal(range.status,206);const received=(await range.arrayBuffer()).byteLength;assert.equal(received,1024);
rows.push({test:'video-range',status:range.status,contentRange:range.headers.get('content-range'),bytes:received,note:range.status===200?'Local Workers emulator returned the full file; production Range behavior not verified.':'Partial response verified.'});
await fs.writeFile('docs/performance/optimized-site/workers-local-checks.json',JSON.stringify({wrangler:'4.168.0',base,rows},null,2)+'\n');
console.log('PASS',rows.length,'local Workers checks');
