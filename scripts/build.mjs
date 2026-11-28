import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const out=path.join(root,'dist');
await fs.rm(out,{recursive:true,force:true});
await fs.mkdir(out,{recursive:true});
for(const entry of await fs.readdir(root,{withFileTypes:true})) {
  if((entry.isFile()&&/\.(html|css|js|pdf)$/.test(entry.name))||['_headers','_redirects','robots.txt'].includes(entry.name)||['en','img','video','assets'].includes(entry.name))
    await fs.cp(path.join(root,entry.name),path.join(out,entry.name),{recursive:true});
}
console.log('Static assets ready in dist/ (no deployment performed).');
