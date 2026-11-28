import fs from 'node:fs';
const root='docs/performance/optimized-site/';
const baseline=JSON.parse(fs.readFileSync(root+'baseline/qa/results.json'));
const after=JSON.parse(fs.readFileSync(root+'after/qa/results.json'));
if(baseline.length!==20||after.length!==20)throw Error('Expected 20 complete cases per phase');
const changes=[];
for(const a of after){
 const b=baseline.find(b=>b.file===a.file&&b.width===a.width);
 if(!b)throw Error('Missing baseline '+a.file);
 for(let i=0;i<b.geometry.length;i++){
  const x=b.geometry[i],y=a.geometry[i];
  if(!y||x.tag!==y.tag||x.text!==y.text)throw Error('Content mismatch '+a.file);
  const delta=Object.fromEntries(['x','y','width','height'].filter(k=>Math.abs(x[k]-y[k])>1).map(k=>[k,+(y[k]-x[k]).toFixed(2)]));
  if(Object.keys(delta).length)changes.push({file:a.file,width:a.width,tag:x.tag,id:x.id,text:x.text,delta});
 }
 if(a.order&&JSON.stringify(a.order)!==JSON.stringify(b.order))throw Error('Order flow differs '+a.file+' '+a.width);
}
const result={baselineCases:baseline.length,afterCases:after.length,tolerancePx:1,geometryChanges:changes,orderFlowsIdentical:true};
fs.writeFileSync(root+'layout-comparison.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
if(changes.length)process.exitCode=1;
