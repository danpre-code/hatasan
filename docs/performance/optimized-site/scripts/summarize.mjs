import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const rows=[];
for(const phase of ['baseline','after']){
 const dir=path.join(root,phase,'originals/lighthouse');if(!fs.existsSync(dir))continue;
 for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.report.json'))){
  const r=JSON.parse(fs.readFileSync(path.join(dir,name)));
  if(r.runtimeError)throw Error(name+JSON.stringify(r.runtimeError));
  const match=name.match(/^(.*)-(mobile|desktop)-(\d+)\.report.json$/);
  const requests=r.audits['network-requests'].details.items;
  rows.push({phase,page:match[1],device:match[2],run:+match[3],score:r.categories.performance.score*100,
   fcp:r.audits['first-contentful-paint'].numericValue,lcp:r.audits['largest-contentful-paint'].numericValue,
   tbt:r.audits['total-blocking-time'].numericValue,cls:r.audits['cumulative-layout-shift'].numericValue,
   speedIndex:r.audits['speed-index'].numericValue,transfer:r.audits['total-byte-weight'].numericValue,requests:requests.filter(r=>/^https?:/.test(r.url)).length,
   js:requests.filter(r=>r.resourceType==='Script').reduce((s,r)=>s+r.transferSize,0),warnings:r.runWarnings,
   settings:r.configSettings.throttling,screen:r.configSettings.screenEmulation,finalUrl:r.finalDisplayedUrl});
 }
}
const median=a=>{a.sort((x,y)=>x-y);return a[Math.floor(a.length/2)];};
const groups=[];
for(const phase of ['baseline','after'])for(const page of ['home','menu','order'])for(const device of ['mobile','desktop']){
 const runs=rows.filter(r=>r.phase===phase&&r.page===page&&r.device===device);if(!runs.length)continue;
 const group={phase,page,device,runs:runs.length};
 for(const key of ['score','fcp','lcp','tbt','cls','speedIndex','transfer','requests','js'])group[key]={median:median(runs.map(r=>r[key])),min:Math.min(...runs.map(r=>r[key])),max:Math.max(...runs.map(r=>r[key]))};
 groups.push(group);
}
fs.writeFileSync(path.join(root,'measurements.json'),JSON.stringify({rows,groups},null,2)+'\n');
console.table(groups.map(g=>({phase:g.phase,page:g.page,device:g.device,n:g.runs,score:g.score.median,LCP_s:(g.lcp.median/1000).toFixed(2),TBT_ms:Math.round(g.tbt.median),CLS:g.cls.median.toFixed(3),KB:Math.round(g.transfer.median/1000)})));
