import {assert} from './order-core.mjs';
export async function readLimited(request,max){
 assert(Number(request.headers.get('Content-Length')||0)<=max,'TOO_LARGE','Richiesta troppo grande',413);
 const reader=request.body?.getReader();if(!reader)return new Uint8Array();
 const chunks=[];let size=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();assert(false,'TOO_LARGE','Richiesta troppo grande',413);}chunks.push(value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}return bytes;
}
