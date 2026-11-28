"""Inspect linked menu documents and page sitemap; sequential read-only GETs."""
import csv,datetime,json,pathlib,re,time,urllib.request,urllib.error,urllib.parse,xml.etree.ElementTree as ET
from html.parser import HTMLParser
root=pathlib.Path(__file__).resolve().parents[1]/'originals/discovery'
class Links(HTMLParser):
    def __init__(self):super().__init__();self.links=[]
    def handle_starttag(self,t,a):
        d=dict(a)
        for k in ['href','src','data']:
            if d.get(k) and '.pdf' in d[k].lower():self.links.append(d[k])
rows=[];pdfs=set()
class Redirects(urllib.request.HTTPRedirectHandler):
    def __init__(self):super().__init__();self.chain=[]
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        self.chain.append({'url':req.full_url,'status':code,'location':newurl})
        return super().redirect_request(req,fp,code,msg,headers,newurl)
def fetch(name,url):
    start=time.perf_counter();stamp=datetime.datetime.now(datetime.timezone.utc).isoformat()
    req=urllib.request.Request(url,headers={'User-Agent':'HataSanPerformanceBaseline/1.0 (read-only audit)'})
    redirects=Redirects();opener=urllib.request.build_opener(redirects)
    try:res=opener.open(req,timeout=45)
    except urllib.error.HTTPError as e:res=e
    except Exception as e:
        rows.append({'name':name,'requested_url':url,'started_at_utc':stamp,'error':str(e)});return b''
    data=res.read()
    row={'name':name,'requested_url':url,'final_url':res.url,'redirects':redirects.chain,'status':res.status,'started_at_utc':stamp,'total_get_seconds':time.perf_counter()-start,'body_bytes':len(data),'content_type':res.headers.get('Content-Type'),'content_encoding':res.headers.get('Content-Encoding')}
    (root/(name+('.pdf' if 'application/pdf' in row['content_type'] else '.body'))).write_bytes(data)
    (root/f'{name}.headers.txt').write_text(str(res.headers));rows.append(row);print(row,flush=True);time.sleep(2);return data
base='https://www.hatasanrestaurant.it'
fetch('page-sitemap',base+'/page-sitemap.xml')
for name,p in [('menu-food-document','/manu-hata-san-aprile-2026/'),('menu-drink-document','/menu-drink/'),('business-lunch-document','/business-lunch-2/')]:
    data=fetch(name,base+p);parser=Links();parser.feed(data.decode('utf8',errors='replace'))
    for link in parser.links:
        url=urllib.parse.urljoin(base,link)
        if urllib.parse.urlparse(url).netloc=='www.hatasanrestaurant.it':pdfs.add(url)
for i,url in enumerate(sorted(pdfs)[:3],1):fetch(f'linked-menu-pdf-{i}',url)
(root/'extra-inventory.json').write_text(json.dumps(rows,indent=2))
with (root.parents[1]/'tables/linked-documents.csv').open('w',newline='') as f:
    fields=['name','requested_url','final_url','status','started_at_utc','total_get_seconds','body_bytes','content_type','redirects']
    w=csv.DictWriter(f,fieldnames=fields,extrasaction='ignore');w.writeheader()
    for row in rows:w.writerow({**row,'redirects':json.dumps(row.get('redirects',[]))})
ns={'s':'http://www.sitemaps.org/schemas/sitemap/0.9'}
urls=[u.find('s:loc',ns).text for u in ET.parse(root/'page-sitemap.body').getroot().findall('s:url',ns)]
(root/'page-sitemap-urls.json').write_text(json.dumps(urls,indent=2))
