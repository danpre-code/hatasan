import assert from 'node:assert/strict';
import worker from '../../../../workers/video-range.mjs';
const bytes=new Uint8Array(100).map((_,i)=>i);
const env={ASSETS:{fetch:async req=>{assert(!req.headers.has('Range'));return new Response(bytes,{headers:{'Content-Type':'video/mp4','Content-Length':'100',ETag:'"test"','Cache-Control':'public, max-age=86400, must-revalidate'}});}}};
const cases=[
 ['bytes=0-9',206,'bytes 0-9/100',10],['bytes=90-',206,'bytes 90-99/100',10],['bytes=-5',206,'bytes 95-99/100',5],['bytes=95-500',206,'bytes 95-99/100',5],['bytes=-500',206,'bytes 0-99/100',100],['bytes=100-',416,'bytes */100',0],['bytes=8-2',416,'bytes */100',0],['bytes=-0',416,'bytes */100',0],['bytes=',200,null,100],['bytes=0-1,5-9',200,null,100],[null,200,null,100]
];
for(const [range,status,contentRange,length] of cases){const r=await worker.fetch(new Request('https://example.test/video/hero.mp4',{headers:range?{Range:range}:{}}),env);assert.equal(r.status,status);assert.equal(r.headers.get('content-range'),contentRange);assert.equal(r.headers.get('accept-ranges'),'bytes');const body=new Uint8Array(await r.arrayBuffer());assert.equal(body.length,length);if(status===206)assert.equal(body[0],Number(contentRange.match(/bytes (\d+)/)[1]));}
const stale=await worker.fetch(new Request('https://example.test/video/hero.mp4',{headers:{Range:'bytes=0-9','If-Range':'"stale"'}}),env);assert.equal(stale.status,200);
const fresh=await worker.fetch(new Request('https://example.test/video/hero.mp4',{headers:{Range:'bytes=0-9','If-Range':'"test"'}}),env);assert.equal(fresh.status,206);
console.log('PASS 13 video range cases');
