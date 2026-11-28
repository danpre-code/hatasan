from pathlib import Path
import tarfile,json,hashlib,shutil
root=Path(__file__).resolve().parents[1]
index=[]
for phase in ['baseline','after']:
 base=root/phase;folder=base/'originals/lighthouse';archive=base/'lighthouse-evidence.tar.gz'
 members=[]
 for p in sorted(folder.rglob('*')):
  if p.is_file():members.append({'file':str(p.relative_to(base)),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
 selected=[m for m in members if not m['file'].endswith('.trace.json') or any(k in m['file'] for k in ['home-mobile-1-0.trace.json','order-mobile-3-0.trace.json'])]
 with tarfile.open(archive,'w:gz',compresslevel=6) as t:
  for m in selected:t.add(base/m['file'],arcname=m['file'])
 with tarfile.open(archive,'r:gz') as t:
  for item in members:
   if item['file'].endswith('.report.json'):assert hashlib.sha256(t.extractfile(item['file']).read()).hexdigest()==item['sha256']
 index.append({'phase':phase,'archive':str(archive.relative_to(root)),'bytes':archive.stat().st_size,'sha256':hashlib.sha256(archive.read_bytes()).hexdigest(),'members':selected,'omittedTraceFiles':[m['file'] for m in members if m not in selected]})
 shutil.rmtree(base/'originals')
folder=root/'intermediate-order-audits';archive=root/'intermediate-order-evidence.tar.gz'
with tarfile.open(archive,'w:gz',compresslevel=6) as t:
 for p in sorted(folder.iterdir()):
  if not p.name.endswith('.trace.json'):t.add(p,arcname=folder.name+'/'+p.name)
index.append({'phase':'intermediate-order','archive':archive.name,'bytes':archive.stat().st_size,'sha256':hashlib.sha256(archive.read_bytes()).hexdigest(),'note':'Six diagnostic audits superseded by synchronous catalogue rendering; excluded from final medians.'})
shutil.rmtree(folder)
(root/'evidence-index.json').write_text(json.dumps(index,indent=2)+'\n')
print('Archived evidence:',[(r['archive'],r['bytes']) for r in index])
