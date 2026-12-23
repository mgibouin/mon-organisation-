import { createHash, createPrivateKey, sign } from "node:crypto";

import { checkJwtAccess, verifyNativeAccess } from "./access.mjs";

const API = "https://api.enablebanking.com";
const MAX_DAYS = 90;
const hash = value => createHash("sha256").update(String(value)).digest("hex");
const clean = (v, max=120) => String(v ?? "").trim().slice(0,max);
const dateOK = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;
const day = d => new Date(d).toISOString().slice(0,10);
class Fail extends Error { constructor(status, message){super(message);this.status=status;} }
const json = (body,status=200) => Response.json(body,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
const redirect = url => new Response(null,{status:303,headers:{Location:url,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
function joyReturn(env, result){const url=new URL("/",env.APP_ORIGIN);url.hash="joy-bank="+result;return redirect(url.href);}
// The provider documents the legacy tilisy origin during its migration to auth.enablebanking.com.
function authorizedConsentUrl(raw,mode){
  if(typeof raw!=="string")return null;
  try{
    const url=new URL(raw);
    const allowed=["https://auth.enablebanking.com","https://enablebanking.com"];
    if(mode==="SANDBOX")allowed.push("https://tilisy.enablebanking.com","https://tilisy-sandbox.enablebanking.com");
    return allowed.includes(url.origin)&&!url.username&&!url.password?url:null;
  }catch{return null;}
}
// For authenticated sandbox troubleshooting only. Never return the actual link, path, query, credentials or session identifiers.
function consentDiagnostic(raw){
  if(typeof raw!=="string")return "format invalide";
  try{
    const url=new URL(raw);
    if(url.protocol!=="https:")return "protocole refusé";
    if(url.username||url.password)return "identifiants dans le lien";
    return "domaine : "+url.hostname.slice(0,253)+(url.port?" (port non standard)":"");
  }catch{return "format invalide";}
}
function verifyConfig(env){
  if(env.BANK_MODE!=="SANDBOX"&&env.BANK_MODE!=="PRODUCTION")throw new Fail(503,"Environnement bancaire non configuré.");
  const hostname=new URL(env.APP_ORIGIN).hostname;
  if(env.BANK_MODE==="SANDBOX"&&!hostname.startsWith("joy-bank-sandbox."))throw new Fail(503,"Utilise une adresse séparée pour les essais.");
  if(env.BANK_MODE==="PRODUCTION"&&(!hostname.startsWith("joy-bank.")||env.ALLOW_LIVE_BANKING!=="YES_AFTER_REVIEW"))throw new Fail(503,"Connexion réelle désactivée. Validation préalable requise.");
  if(!env.ENABLE_APP_ID || !env.ENABLE_PRIVATE_KEY)throw new Fail(503,"Serveur bancaire non configuré.");
  if(!/^[a-f0-9-]{36}$/i.test(env.ENABLE_APP_ID))throw new Fail(503,"Configuration bancaire invalide.");
}
function jwt(env){
  const sec=Math.floor(Date.now()/1000);
  const encode=v=>Buffer.from(JSON.stringify(v)).toString("base64url");
  const data=encode({typ:"JWT",alg:"RS256",kid:env.ENABLE_APP_ID})+"."+encode({iss:"enablebanking.com",aud:"api.enablebanking.com",iat:sec,exp:sec+300});
  const key=createPrivateKey(env.ENABLE_PRIVATE_KEY.replace(/\\n/g,"\n"));
  return data+"."+sign("RSA-SHA256",Buffer.from(data),key).toString("base64url");
}
async function requestApi(env,path,{method="GET",body,request,notFoundOk=false}={}){
  const headers={Authorization:"Bearer "+jwt(env),Accept:"application/json"};
  if(body)headers["Content-Type"]="application/json";
  if(request?.headers.get("User-Agent"))headers["Psu-User-Agent"]=request.headers.get("User-Agent");
  if(request?.headers.get("CF-Connecting-IP"))headers["Psu-Ip-Address"]=request.headers.get("CF-Connecting-IP");
  const res=await fetch(API+path,{method,headers,body:body?JSON.stringify(body):undefined,redirect:"error",signal:AbortSignal.timeout(20000)});
  if(notFoundOk&&[404,410].includes(res.status))return {};
  if(!res.ok){
    let code="";try{const data=await res.json();code=String(data.code||data.error||"")}catch{}
    if(code.includes("EXPIRED_SESSION")||[401,403].includes(res.status))throw new Fail(409,"Autorisation expirée ou accès indisponible. Reconnecte la banque.");
    if(res.status===429)throw new Fail(429,"Limite de consultation bancaire atteinte. Réessaie plus tard.");
    throw new Fail(502,"La banque ou Enable Banking ne répond pas correctement ("+res.status+").");
  }
  const raw=await res.text();return raw?JSON.parse(raw):{};
}
async function bodyOf(request,limit=16000){
  if(Number(request.headers.get("Content-Length")||0)>limit)throw new Fail(413,"Requête trop grande.");
  const reader=request.body?.getReader(),decoder=new TextDecoder();let size=0,raw="";
  if(reader)for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new Fail(413,"Requête trop grande.");}raw+=decoder.decode(value,{stream:true});}
  raw+=decoder.decode();
  try{const parsed=JSON.parse(raw||"{}");if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw Error();return parsed}catch{throw new Fail(400,"Requête invalide.");}
}
function moneyCents(v){if(!v||v.currency!=="EUR"||!/^[-+]?\d+(?:\.\d{1,2})?$/.test(String(v.amount)))return null;const n=Math.round(Number(v.amount)*100);return Number.isSafeInteger(n)&&Math.abs(n)<=1000000000000?n:null;}
export function normalizeTransaction(t,accountId){
  // The provider documents entry_reference (not transaction_id) as stable across sessions.
  if(t.status!=="BOOK"||!t.entry_reference||!["DBIT","CRDT"].includes(t.credit_debit_indicator))return null;
  const amount=moneyCents(t.transaction_amount), date=t.booking_date||t.transaction_date||t.value_date;
  if(amount===null||amount===0||!dateOK(date))return null;
  const debit=t.credit_debit_indicator==="DBIT";
  const party=debit?t.creditor:t.debtor;
  const remittance=Array.isArray(t.remittance_information)?t.remittance_information.join(" "):"";
  return {id:"bank-"+hash(accountId+"|"+t.entry_reference),date,amount:Math.abs(amount),direction:debit?"debit":"credit",title:clean(party?.name||remittance||t.bank_transaction_code?.description||"Opération bancaire"),detail:clean(remittance,200),mcc:clean(t.merchant_category_code,4)};
}
function normalizeBalance(balances){
  const accepted=["ITBD","ITAV","CLBD","CLAV"];
  const valid=(balances||[]).filter(b=>moneyCents(b.balance_amount)!==null);
  const b=accepted.map(type=>valid.find(x=>x.balance_type===type)).find(Boolean);
  return b?{amount:b.credit_debit_indicator==="DBIT"?-Math.abs(moneyCents(b.balance_amount)):moneyCents(b.balance_amount),kind:b.balance_type,date:dateOK(b.reference_date)?b.reference_date:null}:null;
}
function asAccount(a,bank){
  if(!/^[a-f0-9-]{36}$/i.test(a.uid||"")||!a.identification_hash||a.currency!=="EUR")return null;
  return {id:hash(a.identification_hash),uid:a.uid,name:clean(a.product||a.details||"Compte bancaire"),type:clean(a.cash_account_type,10),currency:a.currency,bank};
}
function publicAccount({uid,...a}){return a}
const ROUTES=new Map([["/api/banks","GET"],["/api/connect","POST"],["/api/status","GET"],["/api/sync","POST"],["/api/disconnect","POST"],["/api/callback","GET"]]);
const VAULT_LIMIT=1024*1024;
const VAULT_KEY="cloud:vault:v1";
// Accept only the bounded encrypted envelope format, never arbitrary plaintext fields.
function encryptedEnvelope(raw){
  if(typeof raw!=="string"||raw.length>VAULT_LIMIT)return false;
  try{const v=JSON.parse(raw);if(!v||Object.keys(v).sort().join(",")!=="cipher,data,format,iterations,iv,kdf,salt,version"||v.format!=="joy-vault"||v.version!==1||v.kdf!=="PBKDF2-SHA256"||v.iterations!==600000||v.cipher!=="AES-256-GCM")return false;
    const b64=(x,n,min=n)=>typeof x==="string"&&x.length<=Math.ceil(n/3)*4&&x.length%4===0&&/^[A-Za-z0-9+/]*={0,2}$/.test(x)&&Buffer.from(x,"base64").length>=min&&Buffer.from(x,"base64").length<=n&&Buffer.from(x,"base64").toString("base64")===x;
    return b64(v.salt,16)&&b64(v.iv,12)&&b64(v.data,VAULT_LIMIT,16);
  }catch{return false}
}
const ASSET_PATHS=new Set(["/","/index.html","/joy.js","/bank-sync.js","/vault.js","/cloud-sync.js","/manifest.webmanifest","/joy-icon.svg","/joy-app-192-v3.png","/joy-app-512-v3.png","/joy-favicon-v3.png","/apple-touch-icon-joy-v3.png"]);
const SEC_HEADERS={
  "Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY",
  "Referrer-Policy":"no-referrer","Permissions-Policy":"camera=(), microphone=(), geolocation=(), payment=()",
  "Cross-Origin-Opener-Policy":"same-origin","Cross-Origin-Resource-Policy":"same-origin",
  "Strict-Transport-Security":"max-age=31536000",
  "Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://raw.githubusercontent.com/mgibouin/mon-organisation-/e4e5562c5c79177ddf5657102d2396929834b40a/apple-touch-icon-joy-v3.png; connect-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; worker-src 'none'"
};
function secured(res){const headers=new Headers(res.headers);for(const [k,v] of Object.entries(SEC_HEADERS))headers.set(k,v);return new Response(res.body,{status:res.status,headers});}
export default {
  async fetch(request,env,ctx){
    try{
      const u=new URL(request.url);
      if(!env.APP_ORIGIN||new URL(env.APP_ORIGIN).origin!==env.APP_ORIGIN||u.origin!==env.APP_ORIGIN||u.protocol!=="https:")throw new Fail(403,"Adresse privée non autorisée ou non configurée.");
      const native=await verifyNativeAccess(env,ctx);
      const access=native===null?await checkJwtAccess(request,env):native;
      if(access!=="OK"){
        const diagnostic=env.BANK_MODE==="SANDBOX"?" ["+access+"]":"";
        throw new Fail(401,"Accès privé requis. Vérifie la configuration Cloudflare Access."+diagnostic);
      }
      if(u.pathname==="/api/security-status"&&request.method==="GET")return secured(json({ok:true,...(env.BANK_MODE==="PRODUCTION"?{mode:"PRODUCTION",bankBlocked:env.ALLOW_LIVE_BANKING!=="YES_AFTER_REVIEW"}:{})}));
      if(u.pathname==="/api/vault"){
        if(!["GET","POST"].includes(request.method))throw new Fail(405,"Méthode interdite.");
        if(request.method==="POST"&&(request.headers.get("Origin")!==env.APP_ORIGIN||request.headers.get("Sec-Fetch-Site")==="cross-site"||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")||"")))throw new Fail(403,"Requête d’origine non autorisée.");
        if(!["PRODUCTION","SANDBOX"].includes(env.BANK_MODE))throw new Fail(503,"Espace privé non configuré.");
        return secured(await env.BANK_STATE.get(env.BANK_STATE.idFromName("personal-joy-v1")).fetch(request));
      }
      if(ROUTES.has(u.pathname)){
        if(request.method!==ROUTES.get(u.pathname))throw new Fail(405,"Méthode interdite.");
        if(request.method==="POST"&&(request.headers.get("Origin")!==env.APP_ORIGIN||request.headers.get("Sec-Fetch-Site")==="cross-site"||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")||"")))throw new Fail(403,"Requête d’origine non autorisée.");
        verifyConfig(env);
        const stub=env.BANK_STATE.get(env.BANK_STATE.idFromName("personal-joy-v1"));
        return secured(await stub.fetch(request));
      }
      if(!ASSET_PATHS.has(u.pathname)||!["GET","HEAD"].includes(request.method))throw new Fail(404,"Page introuvable.");
      return secured(await env.ASSETS.fetch(request));
    }catch(error){return secured(json({error:error instanceof Fail?error.message:"Le serveur privé est indisponible."},error instanceof Fail?error.status:500));}
  }
};
export class BankState {
  constructor(ctx,env){this.storage=ctx.storage;this.env=env;this.checkedUntil=0;}
  async checkProvider(request){
    if(this.checkedUntil>Date.now())return;
    const app=await requestApi(this.env,"/application",{request});
    if(app.active!==true||app.environment!==this.env.BANK_MODE||!Array.isArray(app.services)||!app.services.includes("AIS")||
      (this.env.BANK_MODE==="PRODUCTION"&&app.services.some(s=>s!=="AIS"))||
      !Array.isArray(app.redirect_urls)||!app.redirect_urls.includes(this.env.APP_ORIGIN+"/api/callback")||
      (this.env.BANK_MODE==="PRODUCTION"&&app.redirect_urls.length!==1))throw new Fail(503,"Configuration Enable Banking incompatible : vérifie le mode, la lecture seule et l’adresse de retour.");
    this.checkedUntil=Date.now()+60000;
  }
  async fetch(request){
    const env=this.env,u=new URL(request.url);
    try{
      if(u.pathname==="/api/vault"){
        if(request.method==="GET")return json((await this.storage.get(VAULT_KEY))||{revision:0,envelope:null});
        if(request.method!=="POST")throw new Fail(405,"Méthode interdite.");
        const b=await bodyOf(request,VAULT_LIMIT+4096);
        if(Object.keys(b).sort().join(",")!=="envelope,revision"||!Number.isSafeInteger(b.revision)||b.revision<0||(b.envelope===null?b.revision===0:!encryptedEnvelope(b.envelope)))throw new Fail(400,"Sauvegarde chiffrée invalide.");
        const result=await this.storage.transaction(async tx=>{
          const old=await tx.get(VAULT_KEY);
          if((old?.revision||0)!==b.revision||(b.envelope===null&&!old?.envelope))return null;
          const next={revision:b.revision+1,envelope:b.envelope};
          await tx.put(VAULT_KEY,next);return {revision:next.revision};
        });
        return result?json(result):json({error:"Une autre version existe. Aucune donnée remplacée."},409);
      }
      await this.checkProvider(request);
      if(u.pathname==="/api/callback"&&request.method==="GET"){
        // Only a state generated by an authenticated /connect call can authorize a session.
        const returned=u.searchParams.get("state")||"";
        if(!/^[a-f0-9-]{36}$/i.test(returned))return joyReturn(env,"expired");
        const pending=await this.storage.transaction(async tx=>{
          const p=await tx.get("state:"+returned);
          if(p)await tx.delete("state:"+returned);
          return p;
        });
        if(!pending||pending.expires<Date.now())return joyReturn(env,"expired");
        if(u.searchParams.has("error")||!u.searchParams.get("code"))return joyReturn(env,"cancelled");
        try{
          const session=await requestApi(env,"/sessions",{method:"POST",body:{code:u.searchParams.get("code")},request});
          const rawAccounts=Array.isArray(session.accounts)?session.accounts:[];
          const accounts=rawAccounts.map(a=>a&&typeof a==="object"?asAccount(a,pending.bank):null).filter(Boolean);
          if(!/^[a-f0-9-]{36}$/i.test(session.session_id||""))return joyReturn(env,"error");
          const reject=async reason=>{
            try{await requestApi(env,"/sessions/"+encodeURIComponent(session.session_id),{method:"DELETE",request,notFoundOk:true})}
            catch{return joyReturn(env,"revoke-required")}
            return joyReturn(env,reason);
          };
          if(session.aspsp?.name!==pending.bank||session.aspsp?.country!=="FR"||session.psu_type!=="personal"||!accounts.length)return await reject("empty");
          // Live use is limited to one EUR current account. Reject the entire
          // session if the provider returns extra accounts or an unknown type.
          if(env.BANK_MODE==="PRODUCTION"&&(rawAccounts.length!==1||accounts.length!==1||accounts[0].type!=="CACC"))return await reject("single-account");
          const key="connection:"+hash(pending.bank);
          let stored;
          try{stored=await this.storage.transaction(async tx=>{
            const old=await tx.get(key);
            if(env.BANK_MODE==="PRODUCTION"){
              const existing=await tx.list({prefix:"connection:"});
              if(existing.size>1||[...existing].some(([k,c])=>k!==key||!Array.isArray(c.accounts)||c.accounts.length!==1||c.accounts[0].id!==accounts[0].id||c.accounts[0].type!=="CACC"))return false;
            }
            const prior=[...new Set([...(old?.prior||[]),old?.sessionId].filter(Boolean))].filter(id=>id!==session.session_id);
            const conn={bank:pending.bank,sessionId:session.session_id,accounts,expires:session.access?.valid_until||pending.until,prior};
            await tx.put(key,conn);return true;
          });}catch{return await reject("error");}
          if(!stored)return await reject("single-account");
          return joyReturn(env,"ok");
        }catch{return joyReturn(env,"error");}
      }
      if(u.pathname==="/api/banks"&&request.method==="GET"){
        const data=await requestApi(env,"/aspsps?country=FR&psu_type=personal&service=AIS",{request});
        return json({banks:(data.aspsps||[]).filter(b=>b.name&&b.country==="FR").map(b=>({name:b.name,country:b.country,max:Number(b.maximum_consent_validity)||86400})).sort((a,b)=>a.name.localeCompare(b.name,"fr"))});
      }
      if(u.pathname==="/api/connect"&&request.method==="POST"){
        const body=await bodyOf(request);
        const data=await requestApi(env,"/aspsps?country=FR&psu_type=personal&service=AIS",{request});
        const bank=(data.aspsps||[]).find(b=>b.name===body.bank&&b.country==="FR");
        if(!bank)throw new Fail(400,"Banque non disponible.");
        const seconds=Math.min(180*86400,Number(bank.maximum_consent_validity)||86400);
        if(!Number.isFinite(seconds)||seconds<=60)throw new Fail(502,"Durée de consentement indisponible.");
        for(const [key,p] of await this.storage.list({prefix:"state:"}))if(p.expires<Date.now())await this.storage.delete(key);
        const until=new Date(Date.now()+seconds*1000-60000).toISOString();
        const state=crypto.randomUUID();
        const result=await requestApi(env,"/auth",{method:"POST",body:{access:{valid_until:until},aspsp:{name:bank.name,country:"FR"},state,redirect_url:env.APP_ORIGIN+"/api/callback",psu_type:"personal",language:"fr"},request});
        const url=authorizedConsentUrl(result.url,env.BANK_MODE);
        if(!url)throw new Fail(502,"Lien d’autorisation inattendu."+(env.BANK_MODE==="SANDBOX"?" ["+consentDiagnostic(result.url)+"]":""));
        await this.storage.put("state:"+state,{bank:bank.name,expires:Date.now()+15*60*1000,until});
        return json({url:url.href});
      }
      const connections=[...(await this.storage.list({prefix:"connection:"})).entries()];
      if(env.BANK_MODE==="PRODUCTION"&&u.pathname!=="/api/disconnect"&&connections.length&&
        (connections.length!==1||connections.some(([,c])=>!Array.isArray(c.accounts)||c.accounts.length!==1||c.accounts[0].type!=="CACC"||c.accounts[0].currency!=="EUR")))throw new Fail(409,"Un seul compte courant est autorisé. Déconnecte les comptes dans ta banque.");
      if(u.pathname==="/api/status"&&request.method==="GET"){
        return json({mode:env.BANK_MODE,connections:connections.map(([_,c])=>({bank:c.bank,expires:c.expires,accounts:c.accounts.map(publicAccount)}))});
      }
      if(u.pathname==="/api/sync"&&request.method==="POST"){
        const body=await bodyOf(request),conn=connections.map(([,c])=>c).find(c=>c.accounts.some(a=>a.id===body.account));
        const account=conn?.accounts.find(a=>a.id===body.account);
        if(!account)throw new Fail(404,"Compte non connecté.");
        const expiry=Date.parse(conn.expires);
        if(!Number.isFinite(expiry)||expiry<=Date.now())throw new Fail(409,"La connexion à "+conn.bank+" doit être renouvelée.");
        if(typeof body.transactions!=="boolean")throw new Fail(400,"Sélection de synchronisation invalide.");
        const from=body.from;
        if(body.transactions&&(!dateOK(from)||from>day(Date.now())||from<day(Date.now()-MAX_DAYS*86400000)))throw new Fail(400,"Choisis une date dans les 90 derniers jours.");
        const base="/accounts/"+encodeURIComponent(account.uid);
        let balance=null,balanceError=false;
        try{balance=normalizeBalance((await requestApi(env,base+"/balances",{request})).balances)}catch{balanceError=true;}
        if(!body.transactions)return json({balance,balanceError,transactions:[],skipped:0});
        // A pending debit is only a snapshot. Never give it a permanent ledger ID.
        const provisional=new Map();
        let continuation, seen=new Set(), items=[],skipped=0, pages=0;
        do{
          const params=new URLSearchParams({date_from:from,date_to:day(Date.now())});
          if(continuation)params.set("continuation_key",continuation);
          const data=await requestApi(env,base+"/transactions?"+params,{request});
          for(const raw of data.transactions||[]){
            if(raw.status==="PDNG"||raw.status==="HOLD"){
              if(raw.credit_debit_indicator!=="DBIT")continue;
              const reference=raw.entry_reference||raw.transaction_id;
              const preview=normalizeTransaction({...raw,status:"BOOK",entry_reference:reference||"preview",booking_date:raw.transaction_date||raw.booking_date||raw.value_date||day(Date.now())},account.id);
              if(preview&&preview.date>=from&&preview.date<=day(Date.now())){
                const {date,title,amount}=preview;
                const key=raw.entry_reference?preview.id:raw.transaction_id?"temp:"+hash(String(raw.transaction_id)):Symbol();
                provisional.set(key,{date,title,amount});
              }
              continue;
            }
            if(raw.status!=="BOOK")continue;
            const t=normalizeTransaction(raw,account.id);
            if(!t){skipped++;continue}
            if(t.date<from||seen.has(t.id))continue;
            seen.add(t.id);items.push(t);
          }
          continuation=data.continuation_key;
          if(++pages>=20&&continuation)throw new Fail(409,"Historique trop long : synchronise une période plus courte.");
        }while(continuation);
        const pendingDebits=Array.from(provisional,([key,value])=>seen.has(key)?null:value).filter(Boolean);
        return json({balance,balanceError,transactions:items,skipped,pendingDebits});
      }
      if(u.pathname==="/api/disconnect"&&request.method==="POST"){
        const body=await bodyOf(request);
        const found=connections.find(([,c])=>c.bank===body.bank);
        if(!found)throw new Fail(404,"Banque non connectée.");
        // Do not pretend revocation succeeded when the provider rejects it.
        for(const id of [found[1].sessionId,...(found[1].prior||[])]){
          await requestApi(env,"/sessions/"+encodeURIComponent(id),{method:"DELETE",request,notFoundOk:true});
        }
        await this.storage.delete(found[0]);
        return json({ok:true});
      }
      return json({error:"Route inconnue."},404);
    }catch(error){return json({error:error instanceof Fail?error.message:"Impossible de communiquer avec la banque."},error instanceof Fail?error.status:500)}
  }
}
