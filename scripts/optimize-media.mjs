import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
const require=createRequire(process.env.HATASAN_BUILD_TOOLS?path.join(process.env.HATASAN_BUILD_TOOLS,'package.json'):import.meta.url);
const sharp=require('sharp');
const ffmpeg=require('ffmpeg-static');
await fs.mkdir('assets/img',{recursive:true});await fs.mkdir('assets/video',{recursive:true});
const manifest=[];
for(const name of (await fs.readdir('img')).filter(n=>/\.(jpg|webp)$/.test(n))) {
 const input=path.join('img',name), stem=path.parse(name).name;
 const meta=await sharp(input).metadata();
 const outputs=[];
 for(const width of [...new Set([480,960,1440,Math.min(meta.width,1440)])].filter(w=>w<=meta.width).sort((a,b)=>a-b)) {
  const out=`assets/img/${stem}-${width}.webp`;
  await sharp(input).resize({width,withoutEnlargement:true}).webp({quality:82,effort:6}).toFile(out);
  outputs.push({path:out,width,bytes:(await fs.stat(out)).size});
 }
 manifest.push({input,width:meta.width,height:meta.height,bytes:(await fs.stat(input)).size,outputs});
}
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'hatasan-media-'));
try {
 const poster=path.join(temp,'poster.png');
 execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-y','-i','video/hero.mp4','-frames:v','1','-update','1',poster]);
 await sharp(poster).resize({width:1920}).webp({quality:85}).toFile('assets/video/hero-poster.webp');
} finally { await fs.rm(temp,{recursive:true,force:true}); }
execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-y','-i','video/hero.mp4','-an','-vf','scale=960:-2','-c:v','libx264','-preset','slow','-crf','25','-pix_fmt','yuv420p','-movflags','+faststart','assets/video/hero-mobile.mp4']);
await fs.writeFile('assets/media-manifest.json',JSON.stringify(manifest,null,2)+'\n');
console.log('Responsive images, poster and mobile video generated. Originals preserved.');
