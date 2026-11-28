"""Bounded, sequential GET discovery. Never submit forms or visit checkout."""
import datetime, json, pathlib, time, urllib.request, urllib.error
from html.parser import HTMLParser
ROOT = pathlib.Path(__file__).resolve().parents[1]
BASE = 'https://www.hatasanrestaurant.it'
class Parse(HTMLParser):
    def __init__(self):
        super().__init__(); self.links=[]; self.media=[]; self.text=[]
    def handle_starttag(self, tag, attrs):
        d=dict(attrs)
        if tag=='a' and d.get('href'): self.links.append(d['href'])
        if tag in ['video','source','iframe']: self.media.append({'tag':tag,**d})
    def handle_data(self, data):
        if data.strip(): self.text.append(data.strip())
rows=[]
for name, path in [('robots','/robots.txt'),('sitemap-index','/sitemap_index.xml'),('home','/home/'),('menu','/menu/'),('contatti','/contatti/'),('take-away','/take-away/')]:
    start=time.perf_counter(); stamp=datetime.datetime.now(datetime.timezone.utc).isoformat()
    req=urllib.request.Request(BASE+path, headers={'User-Agent':'HataSanPerformanceBaseline/1.0 (read-only audit)'})
    try:
        res=urllib.request.urlopen(req,timeout=45)
    except urllib.error.HTTPError as e: res=e
    except Exception as e:
        rows.append({'name':name,'url':BASE+path,'started_utc':stamp,'error':str(e)});continue
    data=res.read(); elapsed=time.perf_counter()-start
    (ROOT/'originals/discovery'/f'{name}.body').write_bytes(data)
    (ROOT/'originals/discovery'/f'{name}.headers.txt').write_text(str(res.headers))
    p=Parse();p.feed(data.decode('utf-8',errors='replace'))
    row={'name':name,'url':BASE+path,'final_url':res.url,'status':res.status,'started_utc':stamp,'get_total_seconds':elapsed,'body_bytes_uncompressed':len(data),'links':sorted(set(p.links)),'media':p.media}
    rows.append(row); print(name,res.status,res.url,len(data),flush=True);time.sleep(2)
(ROOT/'originals/discovery/inventory.json').write_text(json.dumps(rows,indent=2,ensure_ascii=False))
