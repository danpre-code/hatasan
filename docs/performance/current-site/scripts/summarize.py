"""Rebuild tables and screenshots from original Lighthouse JSON; no network."""
import base64,csv,datetime,json,pathlib,statistics,urllib.parse
ROOT=pathlib.Path(__file__).resolve().parents[1]
TABLES=ROOT/'tables'; TABLES.mkdir(exist_ok=True)
def csvout(name,rows,fields=None):
    if not rows:return
    with (TABLES/name).open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=fields or list(rows[0]));w.writeheader();w.writerows(rows)
def n(a,key):return a.get(key,{}).get('numericValue')
metrics=['performance_score','lcp_ms','cls','tbt_ms','fcp_ms','speed_index_ms','tti_ms','ttfb_simulated_ms','server_response_observed_ms','lcp_observed_ms','fcp_observed_ms','dcl_observed_ms','load_observed_ms','trace_end_observed_ms','transfer_bytes','http_requests','unfinished_requests','http_errors','main_thread_ms']
runs=[];resources=[];audit_rows=[];metadata=[]
for p in sorted((ROOT/'originals/lighthouse').glob('*.report.json')):
    r=json.loads(p.read_text());page,device,rep=p.name.removesuffix('.report.json').rsplit('-',2)
    a=r['audits']; m=a.get('metrics',{}).get('details',{}).get('items',[{}])[0]
    requests=[x for x in a.get('network-requests',{}).get('details',{}).get('items',[]) if x.get('url','').startswith(('https://','http://'))]
    error=r.get('runtimeError');valid=not error and all(n(a,k) is not None for k in ['largest-contentful-paint','cumulative-layout-shift','total-blocking-time'])
    row=dict(run=f'{page}-{device}-{rep}',page=page,device=device,repeat=int(rep),valid=valid,fetch_time_utc=r['fetchTime'],fetch_time_rome=datetime.datetime.fromisoformat(r['fetchTime'].replace('Z','+00:00')).astimezone(__import__('zoneinfo').ZoneInfo('Europe/Rome')).isoformat(),requested_url=r['requestedUrl'],final_url=r.get('finalDisplayedUrl',r.get('finalUrl')),main_document_url=r.get('mainDocumentUrl'),performance_score=100*r['categories']['performance']['score'] if r['categories']['performance']['score'] is not None else None,lcp_ms=n(a,'largest-contentful-paint'),cls=n(a,'cumulative-layout-shift'),tbt_ms=n(a,'total-blocking-time'),fcp_ms=n(a,'first-contentful-paint'),speed_index_ms=n(a,'speed-index'),tti_ms=n(a,'interactive'),ttfb_simulated_ms=m.get('timeToFirstByte'),server_response_observed_ms=n(a,'server-response-time'),lcp_observed_ms=m.get('observedLargestContentfulPaint'),fcp_observed_ms=m.get('observedFirstContentfulPaint'),dcl_observed_ms=m.get('observedDomContentLoaded'),load_observed_ms=m.get('observedLoad'),trace_end_observed_ms=m.get('observedTraceEnd'),transfer_bytes=n(a,'total-byte-weight'),http_requests=len(requests),unfinished_requests=sum(not x.get('finished',False) for x in requests),http_errors=sum(x.get('statusCode',0)>=400 for x in requests),main_thread_ms=n(a,'mainthread-work-breakdown'),warnings=json.dumps(r.get('runWarnings',[]),ensure_ascii=False),runtime_error=json.dumps(error))
    row['audit_errors']=json.dumps({k:v.get('errorMessage') for k,v in a.items() if v.get('scoreDisplayMode')=='error'},ensure_ascii=False)
    runs.append(row)
    metadata.append({'run':row['run'],'lighthouse_version':r['lighthouseVersion'],'environment':r.get('environment'),'userAgent':r.get('userAgent'),'settings':r['configSettings']})
    for x in requests:
        resources.append(dict(run=row['run'],page=page,device=device,repeat=rep,url=x['url'],host=urllib.parse.urlparse(x['url']).netloc,type=x.get('resourceType'),status=x.get('statusCode'),finished=x.get('finished'),transfer_bytes=x.get('transferSize'),decoded_bytes=x.get('resourceSize'),start_observed_ms=x.get('networkRequestTime'),end_observed_ms=x.get('networkEndTime'),duration_observed_ms=x.get('networkEndTime',0)-x.get('networkRequestTime',0),cache=x.get('cache'),protocol=x.get('protocol')))
    for k,v in a.items():
        if v.get('score') is not None and v.get('score')<1:
            audit_rows.append(dict(run=row['run'],audit=k,title=v.get('title'),score=v.get('score'),numeric_value=v.get('numericValue'),unit=v.get('numericUnit'),display=v.get('displayValue'),metric_savings=json.dumps(v.get('metricSavings',{}))))
    shot=a.get('final-screenshot',{}).get('details',{}).get('data')
    if shot:
        (ROOT/'screenshots'/f'{row["run"]}-final.jpg').write_bytes(base64.b64decode(shot.split(',',1)[1]))
    shot=r.get('fullPageScreenshot',{}).get('screenshot',{}).get('data')
    if shot and rep=='1':
        extension=shot.split(';',1)[0].split('/')[-1].replace('jpeg','jpg')
        (ROOT/'screenshots'/f'{row["run"]}-full.{extension}').write_bytes(base64.b64decode(shot.split(',',1)[1]))
csvout('runs.csv',runs);csvout('resources.csv',resources);csvout('audits.csv',audit_rows)
(TABLES/'run-metadata.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=2))
summary=[]
for page,device in sorted({(r['page'],r['device']) for r in runs}):
    group=[r for r in runs if r['page']==page and r['device']==device and r['valid']]
    for metric in metrics:
        values=[r[metric] for r in group if isinstance(r[metric],(int,float))]
        if not values:continue
        med=statistics.median(values)
        summary.append(dict(page=page,device=device,metric=metric,n=len(values),median=med,min=min(values),max=max(values),range=max(values)-min(values),mad=statistics.median(abs(v-med) for v in values)))
csvout('summary.csv',summary)
lookup={(x['page'],x['device'],x['metric']):x for x in summary}
def cell(page,device,key,scale=1,decimals=2):
    x=lookup.get((page,device,key))
    if not x:return 'n.d.'
    fmt=lambda v:f'{v/scale:.{decimals}f}'
    return f"{fmt(x['median'])} [{fmt(x['min'])}–{fmt(x['max'])}]"
lines=['# Riepilogo delle misurazioni di laboratorio','', 'Mediana [minimo–massimo] delle prove valide. Le pagine dirette hanno tre prove valide per combinazione; per root verificare n e avvisi, poiché il cambio di documento può invalidare la raccolta. Tempi in secondi salvo TBT in ms; CLS senza unità; MB decimali (1 MB = 1.000.000 byte). Il numero di prove effettivo per ogni metrica è in `summary.csv`.','', '| Pagina | Profilo | n valido | Performance /100 | LCP s | CLS | TBT ms | FCP s | Speed Index s | MB trasferiti | Richieste HTTP(S) |','|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|']
for page,device in sorted({(r['page'],r['device']) for r in runs}):
    count=sum(r['valid'] for r in runs if r['page']==page and r['device']==device)
    specs=[('performance_score',1,0),('lcp_ms',1000,2),('cls',1,3),('tbt_ms',1,0),('fcp_ms',1000,2),('speed_index_ms',1000,2),('transfer_bytes',1000000,2),('http_requests',1,0)]
    lines.append('| '+' | '.join([page,device,str(count)]+[cell(page,device,*s) for s in specs])+' |')
lines+=['','Le metriche LCP/FCP/TBT/Speed Index sono quelle del modello Lighthouse `simulate`; peso e richieste appartengono alla raccolta osservata sulla rete locale. Non sono il costo di una visita completa con scorrimento o download dei PDF. Le prove `root` includono un cambio di documento verso `/Home/` segnalato da Lighthouse: vanno interpretate separatamente dai caricamenti diretti.','', '| Pagina | Profilo | TTFB simulato s | Attesa risposta documento osservata s | LCP osservato s | DOMContentLoaded osservato s | load osservato s |','|---|---|---:|---:|---:|---:|---:|']
for page,device in sorted({(r['page'],r['device']) for r in runs}):
    lines.append('| '+' | '.join([page,device]+[cell(page,device,k,1000,2) for k in ['ttfb_simulated_ms','server_response_observed_ms','lcp_observed_ms','dcl_observed_ms','load_observed_ms']])+' |')
(TABLES/'riepilogo.md').write_text('\n'.join(lines)+'\n')
comparison=[]
for x in summary:
    comparison.append(dict(page=x['page'],device=x['device'],data_type='lab',metric=x['metric'],current_n=x['n'],current_median=x['median'],current_min=x['min'],current_max=x['max'],new_n='',new_median='',new_min='',new_max='',compatible_protocol_verified='',notes='Diagnostic only; redirect warnings and invalid attempts; not eligible for quantified improvement' if x['page']=='root' else ''))
csvout('confronto-attuale-nuovo.csv',comparison)
clines=['# Confronto tra sito attuale e nuovo sito','', 'Le celle del nuovo sito restano vuote. Nessun miglioramento è attribuito finché non siano verificati stesso protocollo, ambiente e funzione della pagina. Valori attuali: mediane di laboratorio; intervalli e tutte le metriche nel CSV.','', '| Pagina | Profilo | LCP attuale s | LCP nuovo s | CLS attuale | CLS nuovo | TBT attuale ms | TBT nuovo ms | MB attuali | MB nuovi |','|---|---|---:|---:|---:|---:|---:|---:|---:|---:|']
for page,device in sorted({(r['page'],r['device']) for r in runs}):
    fmt=lambda k,s,d:f"{lookup[(page,device,k)]['median']/s:.{d}f}" if (page,device,k) in lookup else 'n.d.'
    if page!='root':
        clines.append('| '+' | '.join([page,device,fmt('lcp_ms',1000,2),'',fmt('cls',1,3),'',fmt('tbt_ms',1,0),'',fmt('transfer_bytes',1000000,2),''])+' |')
clines+=['','Lo scenario di ingresso root è conservato nel CSV come diagnostica con numerosità e avvisi. È escluso da questa tabella comparativa per la fragilità del cambio di documento; non può sostenere percentuali di miglioramento.']
(TABLES/'confronto-attuale-nuovo.md').write_text('\n'.join(clines)+'\n')
print(f'{len(runs)} reports, {sum(r["valid"] for r in runs)} valid; {len(resources)} HTTP(S) records; {len(summary)} aggregate rows')
