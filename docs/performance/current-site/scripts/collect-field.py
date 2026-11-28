"""Two PSI API consultations; preserve unsuccessful responses as evidence."""
import datetime,json,pathlib,time,urllib.request,urllib.error,urllib.parse
root=pathlib.Path(__file__).resolve().parents[1]/'originals/field'
for strategy in ['mobile','desktop']:
    url='https://www.googleapis.com/pagespeedonline/v5/runPagespeed?'+urllib.parse.urlencode({'url':'https://www.hatasanrestaurant.it/','strategy':strategy,'category':'performance','locale':'it'})
    meta={'requested_at_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'request_url':url,'api_key_used':False}
    try: res=urllib.request.urlopen(url,timeout=90)
    except urllib.error.HTTPError as e: res=e
    except Exception as e:
        meta['error']=str(e);res=None
    if res:
        meta.update({'http_status':res.status,'final_url':res.url,'headers':dict(res.headers)})
        (root/f'psi-{strategy}.json').write_bytes(res.read())
    (root/f'psi-{strategy}.request.json').write_text(json.dumps(meta,indent=2))
    print(strategy,meta.get('http_status'),meta.get('error'),flush=True);time.sleep(3)
