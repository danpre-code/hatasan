// Local setup helper: restores default update types and reads bot/group metadata;
// never sends messages, acknowledges updates, or stores the token.
import {createInterface} from 'node:readline';
import {Writable} from 'node:stream';
import {pathToFileURL} from 'node:url';

export async function findTelegramGroups(token,{expectedUsername,fetchImpl=fetch}={}){
 if(typeof token!=='string'||token.length>160||!/^\d+:[A-Za-z0-9_-]+$/.test(token))throw new Error('Token non riconosciuto: incolla soltanto il token ricevuto da BotFather.');
 const api=async method=>{
  let response,data;
  try{
   response=await fetchImpl(`https://api.telegram.org/bot${token}/${method}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(method==='getUpdates'?{limit:100,timeout:20,allowed_updates:[]}:{}),signal:AbortSignal.timeout(method==='getUpdates'?30000:15000)});
   data=await response.json();
  }catch{throw new Error('Connessione a Telegram non riuscita. Riprova; il token non è stato salvato.');}
  if(!response.ok||data.ok!==true){
   if(data.error_code===409)throw new Error('Telegram 409: getUpdates non disponibile. Il bot potrebbe avere un webhook o un altro programma di lettura attivo; questo comando non li modifica.');
   const code=Number.isInteger(data.error_code)?data.error_code:response.status;
   throw new Error(`Richiesta a Telegram non riuscita (codice ${code}). Controlla token e accesso al bot.`);
  }
  return data.result;
 };
 const me=await api('getMe');
 const username=me?.username;
 if(typeof username!=='string'||!/^[A-Za-z0-9_]+$/.test(username))throw new Error('Risposta Telegram sul bot non riconosciuta.');
 if(expectedUsername&&username.toLowerCase()!==expectedUsername.replace(/^@/,'').toLowerCase())throw new Error('Il token appartiene a un bot diverso da quello indicato. Copia il token del bot corretto da BotFather.');
 const updates=await api('getUpdates'),groups=new Map();
 if(!Array.isArray(updates))throw new Error('Risposta Telegram sugli aggiornamenti non riconosciuta.');
 for(const update of updates){
  const chat=update.message?.chat||update.edited_message?.chat||update.my_chat_member?.chat||update.chat_member?.chat;
  if(chat&&['group','supergroup'].includes(chat.type)&&Number.isSafeInteger(chat.id)&&chat.id<0){
   groups.set(String(chat.id),{id:String(chat.id),title:String(chat.title||'Gruppo senza nome').replace(/[\u0000-\u001f\u007f]/g,' '),type:chat.type});
  }
 }
 return {username,groups:[...groups.values()]};
}

async function readHiddenToken(){
 if(!process.stdin.isTTY)throw new Error('Esegui questo comando direttamente nel Terminale, dove il token può essere incollato con input nascosto.');
 process.stderr.write('Incolla il token di BotFather (input nascosto), poi premi Invio: ');
 const quiet=new Writable({write(chunk,encoding,callback){callback();}});
 const rl=createInterface({input:process.stdin,output:quiet,terminal:true});
 return await new Promise((resolve,reject)=>{
  let settled=false;
  const finish=(value,error)=>{
   if(settled)return;settled=true;rl.close();process.stderr.write('\n');
   if(error)reject(new Error(error));else resolve(value.trim());
  };
  rl.once('line',value=>finish(value));
  rl.once('SIGINT',()=>finish(null,'Operazione annullata.'));
  rl.once('close',()=>finish(null,'Operazione annullata.'));
 });
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const token=await readHiddenToken();
  console.log('Ricerca gruppi (fino a 20 secondi). Invia ora nel gruppo il comando Telegram indicato nelle istruzioni.');
  const {username,groups}=await findTelegramGroups(token,{expectedUsername:process.argv[2]});
  console.log('Bot verificato: @'+username);
  if(!groups.length){
   console.log(`Nessun gruppo trovato. Se il bot è già membro, invia un nuovo /start@${username} nel gruppo e ripeti il comando. Non serve attendere una risposta del bot.`);
   process.exitCode=1;
  }else{
   for(const group of groups)console.log(`\nGruppo: ${group.title}\nChat ID: ${group.id}\nTipo: ${group.type}`);
   console.log('\nIl token non è stato salvato. Usa il Chat ID del gruppo privato scelto per le prove.');
  }
 }catch(error){
  // Only the helper's sanitized messages reach the terminal; never print fetch errors or URLs.
  console.error(error.message);process.exitCode=1;
 }
}
