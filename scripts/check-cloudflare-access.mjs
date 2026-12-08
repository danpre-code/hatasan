// Diagnose CI credentials without logging tokens, headers, or customer data.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';

export async function checkCloudflareAccess({config,env=process.env,fetchImpl=fetch,log=console.log}) {
  const account=env.CLOUDFLARE_ACCOUNT_ID;
  const token=env.CLOUDFLARE_API_TOKEN;
  if(!account)throw new Error('ACCOUNT_MISSING: impostare il repository secret CLOUDFLARE_ACCOUNT_ID.');
  if(!token)throw new Error('TOKEN_MISSING: impostare il repository secret CLOUDFLARE_API_TOKEN.');
  if(token!==token.trim())throw new Error('TOKEN_FORMAT: il secret CLOUDFLARE_API_TOKEN contiene spazi o righe vuote ai bordi; aggiornarlo con il solo valore originale.');
  if(!config.account_id)throw new Error('PROJECT_ACCOUNT_MISSING: manca account_id in wrangler.jsonc.');
  if(account!==config.account_id)throw new Error('ACCOUNT_MISMATCH: il secret CLOUDFLARE_ACCOUNT_ID non corrisponde ad account_id in wrangler.jsonc. Aggiornare il secret con il valore del progetto.');
  log('Account GitHub: corrisponde all’account del progetto.');

  const request=async(path,options={})=>{
    const response=await fetchImpl('https://api.cloudflare.com/client/v4'+path,{
      ...options,
      headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
      signal:AbortSignal.timeout(15000),
    });
    let data;try{data=await response.json();}catch{data={};}
    return {ok:response.ok&&data.success===true,status:response.status,data};
  };
  const codes=data=>(data.errors||[]).map(e=>Number(e.code)).filter(Number.isFinite).join(', ')||'non disponibile';

  // User token verification returns its public ID, never its secret value.
  const verified=await request('/user/tokens/verify');
  if(verified.ok){
    const id=verified.data.result?.id;
    if(typeof id==='string'&&/^[a-f0-9-]{32,36}$/i.test(id))log('ID pubblico del token usato da GitHub: '+id);
    if(verified.data.result?.status!=='active')throw new Error('TOKEN_INACTIVE: il token usato da GitHub non è attivo.');
    log('Token: attivo.');
  }else{
    // Account-owned tokens may not support the user endpoint; the D1 probe is authoritative.
    log(`Verifica token utente non disponibile (HTTP ${verified.status}, codici ${codes(verified.data)}). Verifico direttamente l’accesso a D1.`);
  }

  const database=config.d1_databases?.find(d=>d.binding==='DB');
  if(!database?.database_id)throw new Error('DATABASE_MISSING: manca il binding DB in wrangler.jsonc.');
  const probe=await request(`/accounts/${account}/d1/database/${database.database_id}/query`,{
    method:'POST',body:JSON.stringify({sql:'SELECT 1 AS access_check',params:[]}),
  });
  if(!probe.ok)throw new Error(`D1_AUTH_OR_API_ERROR: HTTP ${probe.status}, codici ${codes(probe.data)}. Verificare Account > D1 > Edit e le risorse autorizzate del token effettivamente usato da GitHub. Non modificare le migrazioni SQL.`);
  log('Accesso D1: riuscito (SELECT 1, nessun dato modificato).');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const config=JSON.parse(fs.readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
    await checkCloudflareAccess({config});
  }catch(error){
    // Network exceptions are summarized to avoid logging a request or credential object.
    console.error(error instanceof Error&&/^(ACCOUNT_|TOKEN_|PROJECT_|DATABASE_|D1_)/.test(error.message)?error.message:'CLOUDFLARE_CHECK_UNAVAILABLE: controllo non riuscito; verificare connessione e riprovare.');
    process.exitCode=1;
  }
}
