"""Lossless compression and SHA256 manifest. Run only after measurements end."""
import gzip,hashlib,pathlib
root=pathlib.Path(__file__).resolve().parents[1]
for pattern in ['*.trace.json','*.devtoolslog.json']:
    for p in sorted((root/'originals/lighthouse').glob(pattern)):
        before=hashlib.sha256(p.read_bytes()).hexdigest();target=pathlib.Path(str(p)+'.gz')
        with p.open('rb') as src,target.open('wb') as dest:
            with gzip.GzipFile(filename='',mode='wb',fileobj=dest,mtime=0,compresslevel=6) as compressed:
                while chunk:=src.read(1024*1024):compressed.write(chunk)
        after=hashlib.sha256(gzip.decompress(target.read_bytes())).hexdigest()
        if before!=after:raise RuntimeError('Lossless validation failed: '+str(p))
        p.unlink()
manifest=[]
for p in sorted(root.rglob('*')):
    if p.is_file() and p.name!='SHA256SUMS.txt':
        manifest.append(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+str(p.relative_to(root)))
(root/'SHA256SUMS.txt').write_text('\n'.join(manifest)+'\n')
print('Manifest:',len(manifest),'files')
