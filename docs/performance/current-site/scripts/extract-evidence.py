"""Select the median-LCP run per group and expose relevant raw audit evidence."""
import csv,json,pathlib,statistics
root=pathlib.Path(__file__).resolve().parents[1]
runs=list(csv.DictReader((root/'tables/runs.csv').open()))
groups=sorted(set((r['page'],r['device']) for r in runs))
evidence=[]
for page,device in groups:
    if page=='root':continue
    rows=sorted([r for r in runs if r['page']==page and r['device']==device and r['valid']=='True'],key=lambda r:float(r['lcp_ms']))
    if not rows:continue
    row=rows[len(rows)//2];r=json.loads((root/'originals/lighthouse'/(row['run']+'.report.json')).read_text());a=r['audits']
    selected=['resource-summary','lcp-breakdown-insight','lcp-discovery-insight','image-delivery-insight','cls-culprits-insight','layout-shifts','dom-size-insight','mainthread-work-breakdown','bootup-time','third-parties-insight','unused-javascript','unused-css-rules','render-blocking-insight','document-latency-insight','cache-insight']
    evidence.append({'page':page,'device':device,'representative_run':row['run'],'selection':'middle LCP value, not median of every metric','top_resources':a['total-byte-weight'].get('details',{}).get('items'),'audits':{k:a.get(k) for k in selected}})
(root/'tables/evidence.json').write_text(json.dumps(evidence,ensure_ascii=False,indent=2))
print('Selected',len(evidence),'representative runs')
