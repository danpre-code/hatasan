import fs from 'node:fs';
const root='docs/performance/optimized-site/';
const data=JSON.parse(fs.readFileSync(root+'measurements.json'));
if(data.groups.length!==12||data.groups.some(g=>g.runs!==3))throw Error('Expected 3 valid runs for all six cases in both phases');
const f=(n,d=2)=>n.toFixed(d).replace('.',',');
let text='# Risultati di laboratorio\n\n25 novembre 2026. Mediane di tre audit per cella, stesso server e profili Lighthouse. Le variazioni fra esecuzioni e i limiti sono descritti nella [relazione](README.md).\n\n';
text+='| Pagina | Profilo | Performance /100 | FCP (s) | LCP (s) | TBT (ms) | CLS | HTTP (MB) |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n';
for(const page of ['home','menu','order'])for(const device of ['mobile','desktop']){
 const a=data.groups.find(g=>g.phase==='baseline'&&g.page===page&&g.device===device),b=data.groups.find(g=>g.phase==='after'&&g.page===page&&g.device===device);
 const pair=(key,div=1,d=2)=>f(a[key].median/div,d)+' → '+f(b[key].median/div,d);
 text+=`| ${page==='order'?'Ordini':page==='home'?'Home':'Menu'} | ${device} | ${pair('score',1,0)} | ${pair('fcp',1000)} | ${pair('lcp',1000)} | ${pair('tbt',1,0)} | ${pair('cls',1,3)} | ${pair('transfer',1e6,3)} |\n`;
}
text+='\nIntervalli min–max osservati (tre esecuzioni). La mediana di ogni metrica è calcolata separatamente; non corrisponde necessariamente allo stesso audit.\n\n| Fase | Pagina | Profilo | Performance | LCP (s) | TBT (ms) | CLS |\n| --- | --- | --- | --- | --- | --- | --- |\n';
for(const g of data.groups){const range=(key,div=1,d=2)=>f(g[key].min/div,d)+'–'+f(g[key].max/div,d);text+=`| ${g.phase} | ${g.page} | ${g.device} | ${range('score',1,0)} | ${range('lcp',1000)} | ${range('tbt',1,0)} | ${range('cls',1,3)} |\n`;}
const a=data.groups.find(g=>g.phase==='baseline'&&g.page==='home'&&g.device==='mobile'),b=data.groups.find(g=>g.phase==='after'&&g.page==='home'&&g.device==='mobile');
text+=`\nHome mobile: LCP mediano ridotto del ${f((1-b.lcp.median/a.lcp.median)*100,1)}%; peso HTTP della navigazione ridotto del ${f((1-b.transfer.median/a.transfer.median)*100,1)}%. Il video desktop può essere trasferito solo parzialmente durante la finestra dell'audit. Il costo di Guestplan e delle immagini lazy riappare al momento dell'uso.\n`;
text+='\nSono risultati locali, senza traffico reale e senza deploy: non dimostrano prestazioni sul campo, INP o un punteggio garantito in produzione. Nessun test ha inviato ordini o prenotazioni.\n';
fs.writeFileSync(root+'RESULTS.md',text);console.log(text);
