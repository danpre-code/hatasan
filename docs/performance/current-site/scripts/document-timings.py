"""Extract raw document response timing/cache headers from preserved CDP logs."""
import csv,gzip,json,pathlib
root=pathlib.Path(__file__).resolve().parents[1]
rows=[]
paths=sorted((root/'originals/lighthouse').glob('*devtoolslog.json*'))
for path in paths:
    op=gzip.open if path.suffix=='.gz' else open
    with op(path,'rt') as f:events=json.load(f)
    run=path.name.split('-0.devtoolslog')[0]
    starts={e['params']['requestId']:e['params']['timestamp'] for e in events if e.get('method')=='Network.requestWillBeSent'}
    doc_starts=[e['params']['timestamp'] for e in events if e.get('method')=='Network.requestWillBeSent' and e.get('targetType')=='page' and e['params'].get('type')=='Document']
    base=min(doc_starts) if doc_starts else 0
    for event in events:
        if event.get('method')!='Network.responseReceived':continue
        p=event.get('params',{})
        if p.get('type')!='Document':continue
        r=p['response'];h={k.lower():v for k,v in r.get('headers',{}).items()};t=r.get('timing',{})
        rows.append({'run':run,'url':r['url'],'target_type':event.get('targetType'),'request_start_relative_to_first_document_ms':1000*(starts.get(p['requestId'],base)-base),'status':r['status'],'protocol':r.get('protocol'),'from_disk_cache':r.get('fromDiskCache'),'from_service_worker':r.get('fromServiceWorker'),'av_cache':h.get('av-cache'),'age_seconds':h.get('age'),'server_timing':h.get('server-timing'),'content_encoding':h.get('content-encoding'),'cache_control':h.get('cache-control'),'dns_start_ms':t.get('dnsStart'),'dns_end_ms':t.get('dnsEnd'),'connect_start_ms':t.get('connectStart'),'connect_end_ms':t.get('connectEnd'),'ssl_start_ms':t.get('sslStart'),'ssl_end_ms':t.get('sslEnd'),'send_end_ms':t.get('sendEnd'),'receive_headers_start_ms':t.get('receiveHeadersStart'),'receive_headers_end_ms':t.get('receiveHeadersEnd')})
if rows:
    with (root/'tables/documents.csv').open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
print(len(rows),'document responses extracted')
root_rows=[{'run':r['run'],'profile':r['run'].split('-')[1],'final_document_request_delay_observed_ms':r['request_start_relative_to_first_document_ms']} for r in rows if r['run'].startswith('root-') and r['run'].endswith(('-1','-2','-3')) and r['url']=='https://www.hatasanrestaurant.it/Home/']
if root_rows:
    with (root/'tables/root-navigation.csv').open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(root_rows[0]));w.writeheader();w.writerows(root_rows)
