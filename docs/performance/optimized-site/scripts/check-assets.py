from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit,unquote
import re,json
root=Path.cwd();missing=[];old=[];checked=[]
class Check(HTMLParser):
 def __init__(self,p):super().__init__();self.p=p
 def handle_starttag(self,tag,attrs):
  d=dict(attrs)
  values=[d[k] for k in ['src','data-src','poster','href'] if d.get(k)]
  if d.get('srcset'):values += [v.strip().split()[0] for v in d['srcset'].split(',')]
  for value in values:
   u=urlsplit(value)
   if u.scheme or u.netloc or not u.path:continue
   target=root/u.path.lstrip('/') if u.path.startswith('/') else self.p.parent/unquote(u.path)
   if not target.exists():missing.append({'file':str(self.p),'target':value})
   else:checked.append({'file':str(self.p.relative_to(root)),'target':value})
for p in [*root.glob('*.html'),*root.glob('en/*.html')]:
 text=p.read_text();Check(p).feed(text)
 if 'hatasanrestaurant.it' in text:old.append(str(p))
for p in [*root.glob('*.css'),*root.glob('*.js')]:
 if 'hatasanrestaurant.it' in p.read_text():old.append(str(p))
result={'checkedReferences':len(checked),'missing':missing,'oldHostingReferences':old}
print(json.dumps(result,indent=2));Path('docs/performance/optimized-site/assets-check.json').write_text(json.dumps(result,indent=2)+'\n')
assert not missing and not old
