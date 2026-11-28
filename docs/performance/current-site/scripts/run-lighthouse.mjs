/** Sequential, fresh-browser lab measurements. No interaction and no forms.
 * Usage: HATASAN_TOOLS=/tmp/tools node run-lighthouse.mjs [plan.json]
 * A plan is {outputRoot, pages:[{id,url}], repeats:3}. Default targets OLD site.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const tools=process.env.HATASAN_TOOLS || '/private/tmp/hatasan-perf-tools';
const chrome=process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const defaultPlan={outputRoot:root,repeats:3,pages:[{id:'root',url:'https://www.hatasanrestaurant.it/'},{id:'home',url:'https://www.hatasanrestaurant.it/home/'},{id:'menu',url:'https://www.hatasanrestaurant.it/menu/'},{id:'contatti',url:'https://www.hatasanrestaurant.it/contatti/'},{id:'take-away',url:'https://www.hatasanrestaurant.it/take-away/'}]};
const plan=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2],'utf8')):defaultPlan;
const output=path.resolve(plan.outputRoot); fs.mkdirSync(path.join(output,'originals/lighthouse'),{recursive:true});
fs.writeFileSync(path.join(output,'plan.json'),JSON.stringify(plan,null,2));
fs.writeFileSync(path.join(output,'environment.json'),JSON.stringify({capturedAt:new Date().toISOString(),node:process.version,platform:process.platform,release:os.release(),arch:os.arch(),cpu:os.cpus()[0]?.model,logicalCpus:os.cpus().length,memoryBytes:os.totalmem(),chrome,chromeVersion:spawnSync(chrome,['--version'],{encoding:'utf8'}).stdout.trim(),lighthouseVersion:JSON.parse(fs.readFileSync(path.join(tools,'node_modules/lighthouse/package.json'))).version,location:'Client timezone Europe/Rome; physical test/egress location NOT verified; no geolocation lookup',network:'Local host network; access medium, VPN and egress unverified. Lighthouse simulated profiles in each JSON.',concurrency:1,cache:'Fresh Chrome profile each run, Lighthouse storage reset and browser cache cleared; OS DNS and server/CDN cache uncontrolled.',interaction:'Navigation only; no scrolling, clicking, consent choice or submitting forms.'},null,2));
const cli=path.join(tools,'node_modules/lighthouse/cli/index.js');
// Interleave pages and device profiles; no parallel navigations.
for(let rep=1;rep<=(plan.repeats||3);rep++) for(const page of plan.pages) for(const device of ['mobile','desktop']) {
 const prefix=path.join(output,'originals/lighthouse',`${page.id}-${device}-${rep}`);
 if(fs.existsSync(prefix+'.report.json')) {console.log('SKIP existing',path.basename(prefix));continue;}
 const args=[cli,page.url,'--only-categories=performance',`--form-factor=${device}`,'--throttling-method=simulate','--locale=it','--output=json','--output=html',`--output-path=${prefix}`,'--save-assets','--chrome-flags=--headless=new --no-first-run --no-default-browser-check'];
 if(device==='desktop')args.push('--preset=desktop');
 const startedAt=new Date().toISOString();console.log('START',startedAt,path.basename(prefix));
 const fd=fs.openSync(prefix+'.log.txt','w');
 const result=spawnSync(process.execPath,args,{env:{...process.env,CHROME_PATH:chrome},stdio:['ignore',fd,fd],timeout:240000});fs.closeSync(fd);
 fs.appendFileSync(path.join(output,'execution.jsonl'),JSON.stringify({startedAt,endedAt:new Date().toISOString(),id:page.id,device,rep,requestedUrl:page.url,command:[process.execPath,...args],exitCode:result.status,error:result.error?.message||null})+'\n');
 console.log('END',new Date().toISOString(),path.basename(prefix),'exit',result.status);
 // Five seconds between all page loads to avoid concentrated traffic.
 await new Promise(resolve=>setTimeout(resolve,5000));
}
