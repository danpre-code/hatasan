"""Validate completeness and consistency of the delivered measurement artifacts."""
import csv,datetime,json,pathlib,statistics,sys
root=pathlib.Path(__file__).resolve().parents[1]
runs=list(csv.DictReader((root/'tables/runs.csv').open()))
summ=list(csv.DictReader((root/'tables/summary.csv').open()))
comp=list(csv.DictReader((root/'tables/confronto-attuale-nuovo.csv').open()))
errors=[];groups=[];fingerprints={};bench=[]
for page in ['root','home','menu','contatti','take-away']:
    for device in ['mobile','desktop']:
        rs=[r for r in runs if r['page']==page and r['device']==device]
        valid=[r for r in rs if r['valid']=='True']
        groups.append({'page':page,'device':device,'attempts':len(rs),'valid':len(valid),'comparison_eligible':page!='root' and len(valid)>=3})
        if page!='root' and len(valid)!=3:errors.append(f'{page}/{device}: expected 3 valid runs, got {len(valid)}')
for row in runs:
    stem=root/'originals/lighthouse'/row['run']
    p=pathlib.Path(str(stem)+'.report.json');r=json.loads(p.read_text())
    cfg=r['configSettings'];fingerprints.setdefault(row['device'],set()).add(json.dumps(cfg,sort_keys=True))
    bench.append(r['environment'].get('benchmarkIndex'))
    if r['lighthouseVersion']!='13.6.0':errors.append('Lighthouse version changed')
    if r['mainDocumentUrl']!=row['main_document_url']:errors.append('Document URL extraction mismatch')
    for suffix in ['.report.html','.log.txt','-0.trace.json','-0.devtoolslog.json']:
        f=pathlib.Path(str(stem)+suffix)
        if not f.exists() and not pathlib.Path(str(f)+'.gz').exists():errors.append(f'Missing artifact {f.name}')
for device,configs in fingerprints.items():
    if len(configs)!=1:errors.append(f'Configuration changed within {device} group')
for row in summ:
    values=[float(r[row['metric']]) for r in runs if r['page']==row['page'] and r['device']==row['device'] and r['valid']=='True' and r[row['metric']]!='']
    if len(values)!=int(row['n']) or abs(statistics.median(values)-float(row['median']))>1e-7:errors.append('Aggregate mismatch '+str(row))
for row in comp:
    if any(row[k] for k in ['new_n','new_median','new_min','new_max','compatible_protocol_verified']):errors.append('New-site cell not empty')
invalid=[{'run':r['run'],'runtime_error':r['runtime_error'],'audit_errors':json.loads(r['audit_errors'])} for r in runs if r['valid']!='True']
result={'checked_at_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'errors':errors,'attempts':len(runs),'valid_runs':sum(r['valid']=='True' for r in runs),'groups':groups,'invalid_runs':invalid,'configuration_variants_per_profile':{k:len(v) for k,v in fingerprints.items()},'benchmark_index_min':min(x for x in bench if x is not None),'benchmark_index_max':max(x for x in bench if x is not None),'http_request_records':sum(1 for _ in csv.DictReader((root/'tables/resources.csv').open())),'all_new_site_cells_empty':not any(any(r[k] for k in ['new_n','new_median','new_min','new_max']) for r in comp)}
(root/'validation.json').write_text(json.dumps(result,indent=2,ensure_ascii=False))
print(json.dumps({k:v for k,v in result.items() if k not in ['invalid_runs']},indent=2))
sys.exit(1 if errors else 0)
