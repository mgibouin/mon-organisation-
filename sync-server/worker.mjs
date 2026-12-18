// Joy Sync: dedicated, ciphertext-only single-user Worker.
// Set SYNC_AUTH_HASH (64 hex SHA-256), bind a private D1 database as SYNC_DB.
// No bank API, session tokens, or plaintext financial data are accepted.
const ORIGIN='https://mgibouin.github.io';
const MAX=2*1024*1024;
const TOKEN=/^[A-Za-z0-9_-]{43}$/;
const HEX=/^[a-f0-9]{64}$/;
const B64=/^[A-Za-z0-9_-]+$/;
const cors={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'GET, PUT, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Vary':'Origin','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json; charset=utf-8'}});
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
async function allowed(request,env){
 const auth=request.headers.get('Authorization')||'',m=/^Bearer (.+)$/.exec(auth);
 if(!HEX.test(env.SYNC_AUTH_HASH||'')||!m||!TOKEN.test(m[1]))return false;
 const a=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(m[1]))),b=env.SYNC_AUTH_HASH;
 let d=0;for(let i=0;i<64;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;
}
async function boundedJSON(request){
 const given=Number(request.headers.get('Content-Length')||0);if(given>MAX)throw new Error('size');
 if(!request.body)throw new Error('body');
 const reader=request.body.getReader(),parts=[];let total=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX){await reader.cancel();throw new Error('size')}parts.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(total);let at=0;for(const p of parts){bytes.set(p,at);at+=p.byteLength}
 return JSON.parse(new TextDecoder().decode(bytes));
}
const valid=v=>v&&Number.isSafeInteger(v.baseRev)&&v.baseRev>=0&&v.baseRev<1000000000&&typeof v.iv==='string'&&v.iv.length===16&&B64.test(v.iv)&&typeof v.data==='string'&&v.data.length>=23&&v.data.length<=MAX-1024&&B64.test(v.data);
export default {
 async fetch(request,env){
  const u=new URL(request.url);
  if(u.pathname!=='/v1/snapshot'||request.headers.get('Origin')!==ORIGIN)return new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(!['GET','PUT'].includes(request.method))return reply({error:'method'},405);
  if(!env.SYNC_DB||!HEX.test(env.SYNC_AUTH_HASH||''))return reply({error:'not_configured'},503);
  if(!await allowed(request,env))return reply({error:'unauthorized'},401);
  try{
   await env.SYNC_DB.prepare('CREATE TABLE IF NOT EXISTS joy_snapshot (id INTEGER PRIMARY KEY CHECK(id=1), rev INTEGER NOT NULL, iv TEXT NOT NULL, data TEXT NOT NULL, updated TEXT NOT NULL)').run();
   if(request.method==='GET'){
    const row=await env.SYNC_DB.prepare('SELECT rev,iv,data,updated FROM joy_snapshot WHERE id=1').first();
    return reply(row||{rev:0});
   }
   if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))return reply({error:'content_type'},415);
   let v;try{v=await boundedJSON(request)}catch(e){return reply({error:e.message==='size'?'size':'malformed'},e.message==='size'?413:400)}
   if(!valid(v))return reply({error:'invalid'},400);
   const rev=v.baseRev+1,updated=new Date().toISOString();
   const q=v.baseRev===0?env.SYNC_DB.prepare('INSERT OR IGNORE INTO joy_snapshot(id,rev,iv,data,updated) VALUES(1,?,?,?,?)').bind(rev,v.iv,v.data,updated):env.SYNC_DB.prepare('UPDATE joy_snapshot SET rev=?,iv=?,data=?,updated=? WHERE id=1 AND rev=?').bind(rev,v.iv,v.data,updated,v.baseRev);
   const result=await q.run();
   if(result.meta?.changes!==1)return reply({error:'conflict'},409);
   return reply({rev,updated});
  }catch{return reply({error:'storage_unavailable'},503)}
 }
};
