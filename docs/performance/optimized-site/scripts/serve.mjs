import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
const root=path.resolve(process.argv[2]||'.');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.mp4':'video/mp4','.woff2':'font/woff2','.pdf':'application/pdf'};
http.createServer(async(req,res)=>{
 try {
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  let file=path.resolve(root,'.'+pathname);
  if(file!==root&&!file.startsWith(root+path.sep))throw Error('path');
  if((await fs.stat(file)).isDirectory())file=path.join(file,'index.html');
  let data=await fs.readFile(file); const ext=path.extname(file);
  res.setHeader('Content-Type',mime[ext]||'application/octet-stream');
  res.setHeader('Cache-Control','no-store');
  if(req.headers.range){const m=/bytes=(\d+)-(\d*)/.exec(req.headers.range);if(m){const start=+m[1],end=m[2]?Math.min(+m[2],data.length-1):data.length-1;res.statusCode=206;res.setHeader('Content-Range',`bytes ${start}-${end}/${data.length}`);data=data.subarray(start,end+1);}}
  else if(/html|css|js|svg/.test(ext)&&req.headers['accept-encoding']?.includes('gzip')){data=gzipSync(data);res.setHeader('Content-Encoding','gzip');res.setHeader('Vary','Accept-Encoding');}
  res.setHeader('Content-Length',data.length);res.end(req.method==='HEAD'?undefined:data);
 }catch{res.writeHead(404).end('Not found');}
}).listen(Number(process.argv[3]||4173),'127.0.0.1',()=>console.log(`http://127.0.0.1:${process.argv[3]||4173} (${root})`));
