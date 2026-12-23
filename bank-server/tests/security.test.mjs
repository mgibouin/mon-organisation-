import {test,after} from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,sign} from "node:crypto";
import worker,{BankState,normalizeTransaction} from "../worker.mjs";
const now=()=>Math.floor(Date.now()/1000), ORIGIN="https://joy-bank-sandbox.test.workers.dev", TEAM="https://joy-test.cloudflareaccess.com";
const OWNER="owner@example.test", AUD="test-audience", KID="test-key";
const {privateKey,publicKey}=generateKeyPairSync("rsa",{modulusLength:2048});
const {privateKey:providerPrivate}=generateKeyPairSync("rsa",{modulusLength:2048});
const KEY={...publicKey.export({format:"jwk"}),kid:KID,alg:"RS256",use:"sig"};
const fakeToday=new Date().toISOString().slice(0,10);
let providerCalls=[],assetCalls=0,authState,providerMock=true;
let testProduction=false,testAccounts=null,testSessionId=null;
let providerAuthUrl="https://auth.enablebanking.com/ais/start?sessionid=fake";
const store=new Map();
const storage={
 async get(k){return store.get(k)},async put(k,v){store.set(k,structuredClone(v))},
 async delete(k){return store.delete(k)},async list({prefix}){return new Map([...store].filter(([k])=>k.startsWith(prefix)))},
 async transaction(fn){return fn(this)}
};
const uid="a0000000-0000-4000-8000-000000000001", sid="a0000000-0000-4000-8000-000000000002";
const env={APP_ORIGIN:ORIGIN,BANK_MODE:"SANDBOX",ACCESS_TEAM_URL:TEAM,ACCESS_AUD:AUD,OWNER_EMAIL:OWNER,ENABLE_APP_ID:"a0000000-0000-4000-8000-000000000003",ENABLE_PRIVATE_KEY:providerPrivate.export({type:"pkcs8",format:"pem"}),ASSETS:{async fetch(req){assetCalls++;return new Response("private asset")}}};
const object=new BankState({storage},env);
env.BANK_STATE={idFromName:s=>s,get:()=>({fetch:r=>object.fetch(r)})};
const baseClaim=()=>({iss:TEAM,aud:[AUD],email:OWNER,type:"app",sub:"user-test",exp:now()+120,iat:now()-1});
const enc=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
function token(claim={},header={}){const data=enc({alg:"RS256",kid:KID,...header})+"."+enc({...baseClaim(),...claim});return data+"."+sign("RSA-SHA256",Buffer.from(data),privateKey).toString("base64url");}
const book=(ref="reference-one",title="Lidl")=>({status:"BOOK",entry_reference:ref,transaction_amount:{currency:"EUR",amount:"12.34"},credit_debit_indicator:"DBIT",booking_date:fakeToday,creditor:{name:title},remittance_information:["Test"],merchant_category_code:"5411"});
const realFetch=globalThis.fetch;
globalThis.fetch=async (input,opts={})=>{
 const u=new URL(String(input));if(u.origin===TEAM)return Response.json({keys:[KEY]});
 assert.equal(u.origin,"https://api.enablebanking.com","no arbitrary outbound hosts");
 providerCalls.push({path:u.pathname,method:opts.method||"GET",body:opts.body});
 assert.match(opts.headers.Authorization,/^Bearer /);
 if(!providerMock)throw Error("provider unreachable");
 if(u.pathname==="/application")return Response.json({active:true,environment:testProduction?"PRODUCTION":"SANDBOX",services:["AIS"],redirect_urls:[(testProduction?"https://joy-bank.test.workers.dev":ORIGIN)+"/api/callback"]});
 if(u.pathname==="/aspsps")return Response.json({aspsps:[{name:"Crédit Mutuel",country:"FR",maximum_consent_validity:86400*90}]});
 if(u.pathname==="/auth"){authState=JSON.parse(opts.body).state;return Response.json({url:providerAuthUrl})}
 if(u.pathname==="/sessions"&&opts.method==="POST")return Response.json({session_id:testSessionId||sid,aspsp:{name:"Crédit Mutuel",country:"FR"},psu_type:"personal",accounts:testAccounts||[{uid,identification_hash:"account-stable-hash",account_id:{iban:"FR7612345678"},name:"Mock Owner",product:"Compte courant",currency:"EUR",cash_account_type:"CACC"}]});
 if(u.pathname.endsWith("/balances"))return Response.json({balances:[{balance_amount:{currency:"EUR",amount:"123.45"},balance_type:"CLBD",reference_date:fakeToday}]});
 if(u.pathname.endsWith("/transactions"))return u.searchParams.has("continuation_key")?Response.json({transactions:[book(),book("reference-two"),{...book("pending"),status:"PDNG"},{...book("pending"),status:"PDNG"},{...book(),status:"PDNG"},{...book("unsettled"),status:"HOLD",entry_reference:null,credit_debit_indicator:"CRDT"},{...book("planned"),status:"SCHD"}],continuation_key:null}):Response.json({transactions:[book(),{...book("noid"),entry_reference:null}],continuation_key:"next-page"});
 if((u.pathname==="/sessions/"+sid||u.pathname==="/sessions/"+testSessionId)&&opts.method==="DELETE")return new Response(null,{status:204});
 throw Error("Unexpected route "+u.pathname);
};
after(()=>{globalThis.fetch=realFetch});
function call(path,{jwt=token(),method="GET",origin=ORIGIN,body,contentType="application/json",host=ORIGIN}={}){
 const headers={};if(jwt)headers["Cf-Access-Jwt-Assertion"]=jwt;
 if(method==="POST"){if(origin!==null)headers.Origin=origin;headers["Content-Type"]=contentType}
 const req=new Request(host+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
 return worker.fetch(req,env);
}
test("private page and API reject requests without Access assertions",async()=>{
 const before=providerCalls.length;
 for(const p of ["/","/joy.js","/bank-sync.js","/vault.js","/api/security-status","/api/status","/api/banks","/api/callback?state=fake&code=fake"]){const r=await call(p,{jwt:null});assert.equal(r.status,401)}
 assert.equal(providerCalls.length,before);assert.equal(assetCalls,0);
});
test("reject forged signatures, algorithm confusion, wrong issuer/audience/email and expired/future claims",async()=>{
 const forged=token().split(".");forged[2]=Buffer.from("fake").toString("base64url");
 for(const bad of [forged.join("."),token({},{alg:"none"}),token({},{alg:"HS256"}),token({iss:"https://attacker.example"}),token({aud:["another-app"]}),token({email:"other@example.test"}),token({exp:now()-1}),token({nbf:now()+1000}),token({iat:now()+1000}),token({type:"org"}),token({sub:""}),token({email:""}),token({},{jku:"https://evil.example",kid:"bad-key"})]){
   assert.equal((await call("/api/status",{jwt:bad})).status,401)
 }
});
test("sandbox JWT diagnostics are coarse, deterministic and reveal no configuration or token",async()=>{
 const forged=token().split(".");forged[2]=Buffer.from("fake").toString("base64url");
 for(const [jwt,code] of [[null,"TOKEN"],[token({aud:["wrong-aud"]}),"AUD"],[token({email:"other@example.test"}),"OWNER"],[token({iss:"https://wrong.example"}),"ISSUER"],[token({exp:now()-1}),"TIME"],[forged.join("."),"SIGNATURE"]]){
   const r=await call("/api/security-status",{jwt});assert.equal(r.status,401);
   const body=await r.json();assert.ok(body.error.endsWith("["+code+"]"));assert.doesNotMatch(body.error,/other@example|wrong-aud|wrong.example|test-audience|owner@example/);
 }
 const prod=await worker.fetch(new Request(ORIGIN+"/api/security-status"),{...env,BANK_MODE:"PRODUCTION"});assert.equal(prod.status,401);assert.doesNotMatch((await prod.json()).error,/\[TOKEN\]/);
});
test("reject preview/alternate hostname and missing configuration",async()=>{
 assert.equal((await call("/",{host:"https://preview-joy-bank.test.workers.dev"})).status,403);
 assert.equal((await worker.fetch(new Request(ORIGIN+"/"),{...env,OWNER_EMAIL:""})).status,401)
});
test("native trusted Access context in sandbox requires exact audience and owner; no fallback on failure",async()=>{
 const context=(aud,email)=>({access:{aud,async getIdentity(){return {email}}}});
 const request=()=>new Request(ORIGIN+"/api/security-status");
 const ok=await worker.fetch(request(),env,context(AUD,OWNER));
 assert.equal(ok.status,200);assert.deepEqual(await ok.json(),{ok:true});
 for(const [ctx,code] of [[context("another-app",OWNER),"AUD"],[context(AUD,"other@example.test"),"OWNER"],[context(AUD,""),"IDENTITY"],[{access:{aud:AUD,async getIdentity(){throw Error("private diagnostic")}}},"IDENTITY"]]){
  const r=await worker.fetch(new Request(ORIGIN+"/api/security-status",{headers:{"Cf-Access-Jwt-Assertion":token()}}),env,ctx);
  assert.equal(r.status,401);const body=await r.json();assert.match(body.error,new RegExp("\\["+code+"\\]"));assert.doesNotMatch(body.error,/example.test|private diagnostic/);
 }
 assert.equal((await worker.fetch(request(),{...env,OWNER_EMAIL:""},context(AUD,OWNER))).status,401);
 assert.equal((await worker.fetch(request(),{...env,BANK_MODE:"PRODUCTION"},context(AUD,OWNER))).status,200);
 assert.equal((await worker.fetch(new Request("https://other.workers.dev/api/security-status"),env,context(AUD,OWNER))).status,403);
 assert.equal((await worker.fetch(request(),env,{})).status,401);
});
test("live banking is off by default and requires separate host plus explicit review flag",async()=>{
 const live=await worker.fetch(new Request(ORIGIN+"/api/status",{headers:{"Cf-Access-Jwt-Assertion":token()}}),{...env,BANK_MODE:"PRODUCTION"});
 assert.equal(live.status,503);
 const unconfigured=await worker.fetch(new Request(ORIGIN+"/api/status",{headers:{"Cf-Access-Jwt-Assertion":token()}}),{...env,BANK_MODE:""});
 assert.equal(unconfigured.status,503);
});
test("private session health is protected and works before banking configuration",async()=>{
 const r=await worker.fetch(new Request(ORIGIN+"/api/security-status",{headers:{"Cf-Access-Jwt-Assertion":token()}}),{...env,ENABLE_PRIVATE_KEY:""});
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true});
});
test("authorized page has CSP, non-cacheable responses, no cross-origin access headers",async()=>{
 const r=await call("/");assert.equal(r.status,200);assert.equal(await r.text(),"private asset");
 assert.match(r.headers.get("content-security-policy"),/script-src 'self';/);assert.match(r.headers.get("content-security-policy"),/frame-ancestors 'none'/);
 assert.match(r.headers.get("cache-control"),/no-store/);assert.equal(r.headers.get("access-control-allow-origin"),null)
});
test("block cross-origin state changes, unsupported methods and payment routes",async()=>{
 const before=providerCalls.length;
 for(const origin of ["https://attacker.example",null,"null"]){assert.equal((await call("/api/connect",{method:"POST",origin,body:{bank:"Crédit Mutuel"}})).status,403)}
 assert.equal((await call("/api/connect",{method:"POST",contentType:"text/plain",body:{bank:"Crédit Mutuel"}})).status,403);
 assert.equal((await call("/api/connect")).status,405);assert.equal((await call("/api/payments",{method:"POST",body:{}})).status,404);
 assert.equal((await call("/worker.mjs")).status,404);assert.equal((await call("/.env")).status,404);assert.equal((await call("/api/unknown")).status,404);
 assert.equal(providerCalls.length,before)
});
test("linked bank list and consent only contact fixed provider, no bank credentials or payment requests",async()=>{
 const r=await call("/api/banks");assert.equal(r.status,200);assert.equal((await r.json()).banks[0].name,"Crédit Mutuel");
 const invalid=await call("/api/connect",{method:"POST",body:{bank:"fake"}});assert.equal(invalid.status,400);
 const consent=await call("/api/connect",{method:"POST",body:{bank:"Crédit Mutuel",redirect_url:"https://evil.example",credentials:"do-not-forward"}});assert.equal(consent.status,200);
 const req=JSON.parse(providerCalls.findLast(x=>x.path==="/auth").body);
 assert.equal(req.redirect_url,ORIGIN+"/api/callback");assert.equal(req.psu_type,"personal");assert.equal(req.credentials,undefined);assert.equal(typeof authState,"string");
});
test("reject invalid/unauthenticated callback and enforce one-time state; do not expose session ID or IBAN",async()=>{
 const before=providerCalls.length;
 const r=await call("/api/callback?state=a0000000-0000-4000-8000-000000000009&code=fake");
 assert.equal(r.status,303);assert.match(r.headers.get("location"),/#joy-bank=expired$/);assert.equal(providerCalls.length,before);
 const req="/api/callback?state="+authState+"&code=mock-code";
 assert.equal((await call(req,{jwt:null})).status,401);
 const ok=await call(req);assert.equal(ok.status,303);assert.match(ok.headers.get("location"),/#joy-bank=ok$/);
 const replay=await call(req);assert.match(replay.headers.get("location"),/#joy-bank=expired$/);
 assert.equal(providerCalls.filter(x=>x.path==="/sessions"&&x.method==="POST").length,1);
 const info=await (await call("/api/status")).text();assert.doesNotMatch(info,/FR7612345678|Mock Owner|a0000000-0000-4000-8000-00000000000[12]/);
 assert.match(info,/Compte courant/);
});
test("sync validates scope/date, paginates, deduplicates, separates pending debits & skips unstable IDs; balance only available independently",async()=>{
 const data=await (await call("/api/status")).json(),id=data.connections[0].accounts[0].id;
 assert.equal((await call("/api/sync",{method:"POST",body:{account:"fake",transactions:true,from:fakeToday}})).status,404);
 assert.equal((await call("/api/sync",{method:"POST",body:{account:id,transactions:true,from:"1900-01-01"}})).status,400);
 const before=providerCalls.filter(c=>c.path.endsWith("/transactions")).length;
 const balances=await (await call("/api/sync",{method:"POST",body:{account:id,transactions:false}})).json();
 assert.equal(balances.balance.amount,12345);assert.deepEqual(balances.transactions,[]);
 assert.equal(providerCalls.filter(c=>c.path.endsWith("/transactions")).length,before);
 const sync=await (await call("/api/sync",{method:"POST",body:{account:id,transactions:true,from:fakeToday}})).json();
 assert.equal(sync.transactions.length,2);assert.equal(sync.skipped,1);assert.deepEqual(sync.pendingDebits,[{title:"Lidl",date:fakeToday,amount:1234}]);assert.equal(sync.transactions[0].amount,1234);assert.deepEqual(sync.transactions.map(t=>t.direction),["debit","debit"]);
 assert.equal(new Set(sync.transactions.map(t=>t.id)).size,2)
});
test("refuse synchronization when a stored consent has an invalid or expired date",async()=>{
 const entry=[...store.entries()].find(([k])=>k.startsWith("connection:"));assert.ok(entry);
 const [key,conn]=entry;const before=providerCalls.filter(c=>c.path.endsWith("/balances")||c.path.includes("/transactions")).length;
 try{for(const expires of ["invalid","2000-01-01T00:00:00Z"]){store.set(key,{...conn,expires});const r=await call("/api/sync",{method:"POST",body:{account:conn.accounts[0].id,transactions:false}});assert.equal(r.status,409)}}
 finally{store.set(key,conn)}
 assert.equal(providerCalls.filter(c=>c.path.endsWith("/balances")||c.path.includes("/transactions")).length,before);
});
test("provider normalizer omits pending, invalid currencies and transaction IDs not guaranteed stable",()=>{
 const id="a".repeat(64),t=normalizeTransaction(book(),id);
 assert.equal(t.id,normalizeTransaction(book(),id).id);assert.notEqual(t.id,normalizeTransaction(book(),"b".repeat(64)).id);
 for(const x of [{...book(),status:"PDNG"},{...book(),entry_reference:null,transaction_id:"unstable"},{...book(),transaction_amount:{currency:"USD",amount:"1.00"}},{...book(),booking_date:"2026-02-31"},{...book(),transaction_amount:{currency:"EUR",amount:"NaN"}}])assert.equal(normalizeTransaction(x,id),null)
});
test("disconnect revokes provider session and removes it from local server state",async()=>{
 const r=await call("/api/disconnect",{method:"POST",body:{bank:"Crédit Mutuel"}});assert.equal(r.status,200);
 assert(providerCalls.some(c=>c.path==="/sessions/"+sid&&c.method==="DELETE"));
 assert.deepEqual((await (await call("/api/status")).json()).connections,[]);
});
test("provider failures are closed and do not expose credentials or internals",async()=>{
 providerMock=false;
 const r=await call("/api/banks");assert.equal(r.status,500);
 assert.doesNotMatch(await r.text(),/key|private|Bearer|stack|owner@example/i);
 providerMock=true;
});

test("sandbox consent permits exact documented legacy HTTPS origin and rejects untrusted or credential-bearing URLs",async()=>{
 const connect=()=>call("/api/connect",{method:"POST",body:{bank:"Crédit Mutuel"}});
 try{
  providerAuthUrl="https://tilisy.enablebanking.com/ais/start?sessionid=fake";
  const ok=await connect();assert.equal(ok.status,200);assert.equal((await ok.json()).url,providerAuthUrl);
  providerAuthUrl="https://tilisy-sandbox.enablebanking.com/ais/start?sessionid=fake";
  const sandbox=await connect();assert.equal(sandbox.status,200);assert.equal((await sandbox.json()).url,providerAuthUrl);
  for(const raw of ["https://tilisy-sandbox.enablebanking.com.evil.example/ais/start?sessionid=do-not-disclose","https://tilisy-sandbox.enablebanking.com:444/ais/start","http://tilisy.enablebanking.com/ais/start","https://tilisy.enablebanking.com.evil.example/ais/start","https://evil.enablebanking.com/ais/start","https://tilisy.enablebanking.com:444/ais/start","https://evil@tilisy.enablebanking.com/ais/start","https://auth.enablebanking.com@evil.example/ais/start","javascript:alert(1)","/ais/start",null]){
   providerAuthUrl=raw;const refused=await connect();assert.equal(refused.status,502);const {error}=await refused.json();assert.match(error,/^Lien d’autorisation inattendu\. \[/);assert.doesNotMatch(error,/do-not-disclose|\/ais\/start|sessionid|evil@/);assert.equal(store.has("state:"+authState),false);
  }
 }finally{providerAuthUrl="https://auth.enablebanking.com/ais/start?sessionid=fake"}
});

test("production preparation stays private and all bank routes are blocked before credentials or provider requests",async()=>{
 const prodOrigin="https://joy-bank.test.workers.dev";
 const prod={...env,APP_ORIGIN:prodOrigin,BANK_MODE:"PRODUCTION",ALLOW_LIVE_BANKING:"NO",ENABLE_PRIVATE_KEY:"",ENABLE_APP_ID:""};
 const ctx=(aud,email)=>({access:{aud,async getIdentity(){return {email}}}});
 const request=(path,method="GET")=>new Request(prodOrigin+path,{method,headers:method==="POST"?{Origin:prodOrigin,"Content-Type":"application/json"}:{},body:method==="POST"?"{}":undefined});
 const before=providerCalls.length;
 for(const path of ["/","/vault.js","/api/security-status","/api/status","/api/banks"]) {
  assert.equal((await worker.fetch(request(path),prod)).status,401);
  assert.equal((await worker.fetch(request(path),prod,ctx(AUD,"someone-else@example.test"))).status,401);
  assert.equal((await worker.fetch(request(path),prod,ctx("wrong-audience",OWNER))).status,401);
 }
 const health=await worker.fetch(request("/api/security-status"),prod,ctx(AUD,OWNER));
 assert.deepEqual(await health.json(),{ok:true,mode:"PRODUCTION",bankBlocked:true});
 assert.equal((await worker.fetch(request("/"),prod,ctx(AUD,OWNER))).status,200);
 for(const [path,method] of [["/api/status","GET"],["/api/banks","GET"],["/api/callback","GET"],["/api/connect","POST"],["/api/sync","POST"],["/api/disconnect","POST"]]) {
  const r=await worker.fetch(request(path,method),prod,ctx(AUD,OWNER));assert.equal(r.status,503);assert.match((await r.json()).error,/réelle désactivée/);
 }
 assert.equal(providerCalls.length,before);
 assert.equal((await worker.fetch(request("/api/payments","POST"),prod,ctx(AUD,OWNER))).status,404);
 assert.equal((await worker.fetch(request("/api/status"),{...prod,ALLOW_LIVE_BANKING:"YES_AFTER_REVIEW"},ctx(AUD,OWNER))).status,503);
 assert.equal(providerCalls.length,before);
});

test("live consent accepts only one identified EUR current account, refuses additional or savings accounts and revokes rejected sessions",async()=>{
 const prodOrigin="https://joy-bank.test.workers.dev";
 const prod={...env,APP_ORIGIN:prodOrigin,BANK_MODE:"PRODUCTION",ALLOW_LIVE_BANKING:"YES_AFTER_REVIEW"};
 const prodDb=new Map(), db={
  async get(k){return prodDb.get(k)},async put(k,v){prodDb.set(k,structuredClone(v))},
  async delete(k){return prodDb.delete(k)},async list({prefix}){return new Map([...prodDb].filter(([k])=>k.startsWith(prefix)))},
  async transaction(fn){return fn(this)}
 };
 const instance=new BankState({storage:db},prod);
 const current={uid,identification_hash:"one-current",product:"Compte courant",currency:"EUR",cash_account_type:"CACC"};
 const savings={...current,identification_hash:"savings",cash_account_type:"SVGS"};
 const req=(path,body)=>new Request(prodOrigin+path,{method:body?"POST":"GET",headers:body?{"Content-Type":"application/json"}:{},body:body?JSON.stringify(body):undefined});
 async function connect(accounts){
  testAccounts=accounts;testSessionId=crypto.randomUUID();
  assert.equal((await instance.fetch(req("/api/connect",{bank:"Crédit Mutuel"}))).status,200);
  return instance.fetch(req("/api/callback?state="+authState+"&code=fake"));
 }
 testProduction=true;
 try{
  for(const candidate of [[current,savings],[current,null],[savings],[{...current,cash_account_type:null}],[current,{...current,currency:"USD"}],[current,{...current,identification_hash:"other-current"}]]){
   const before=providerCalls.length;
   assert.match((await connect(candidate)).headers.get("Location"),/#joy-bank=single-account$/);
   const calls=providerCalls.slice(before);
   assert(calls.some(c=>c.method==="DELETE"&&c.path.startsWith("/sessions/")));
   assert(!calls.some(c=>c.path.startsWith("/accounts/")));
   assert.deepEqual((await (await instance.fetch(req("/api/status"))).json()).connections,[]);
  }
  assert.match((await connect([current])).headers.get("Location"),/#joy-bank=ok$/);
  let status=await (await instance.fetch(req("/api/status"))).json();
  assert.equal(status.connections.length,1);assert.equal(status.connections[0].accounts.length,1);
  assert.equal(status.connections[0].accounts[0].type,"CACC");
  assert.match((await connect([{...current,identification_hash:"different-current"}])).headers.get("Location"),/#joy-bank=single-account$/);
  status=await (await instance.fetch(req("/api/status"))).json();
  assert.equal(status.connections.length,1);assert.equal(status.connections[0].accounts.length,1);
 }finally{testProduction=false;testAccounts=null;testSessionId=null}
});

test("encrypted device sync is owner-only, independent of bank, validates shape and uses compare-and-swap",async()=>{
 const before=providerCalls.length;
 const endpoint="/api/vault";
 assert.equal((await call(endpoint,{jwt:null})).status,401);
 assert.equal((await call(endpoint,{jwt:token({email:"other@example.test"})})).status,401);
 assert.equal((await call(endpoint,{method:"POST",origin:"https://other.example",body:{}})).status,403);
 assert.equal((await call(endpoint,{method:"POST",contentType:"text/plain",body:{}})).status,403);
 assert.deepEqual(await (await call(endpoint)).json(),{revision:0,envelope:null});
 const envelope=JSON.stringify({format:"joy-vault",version:1,kdf:"PBKDF2-SHA256",iterations:600000,cipher:"AES-256-GCM",salt:Buffer.alloc(16,3).toString("base64"),iv:Buffer.alloc(12,4).toString("base64"),data:Buffer.alloc(48,5).toString("base64")});
 for(const body of [{revision:0,envelope:"plain text"},{revision:0,envelope:JSON.stringify({...JSON.parse(envelope),note:"plaintext"})},{revision:0,envelope:JSON.stringify({...JSON.parse(envelope),iterations:10})},{revision:0,envelope:"x".repeat(1024*1024+1)}]){
  assert([400,413].includes((await call(endpoint,{method:"POST",body})).status));
 }
 const result=await call(endpoint,{method:"POST",body:{revision:0,envelope}});assert.equal(result.status,200);assert.deepEqual(await result.json(),{revision:1});
 assert.equal((await call(endpoint,{method:"POST",body:{revision:0,envelope}})).status,409);
 const received=await call(endpoint);assert.equal(received.headers.get("Cache-Control"),"no-store, private");assert.deepEqual(await received.json(),{revision:1,envelope});
 assert.equal((await call(endpoint,{method:"POST",body:{revision:1,envelope}})).status,200);
 assert.equal((await call(endpoint,{method:"POST",body:{revision:2,envelope:null}})).status,200);
 assert.deepEqual(await (await call(endpoint)).json(),{revision:3,envelope:null});
 assert.equal((await call(endpoint,{method:"POST",body:{revision:2,envelope}})).status,409);
 assert.equal((await call(endpoint,{method:"POST",body:{revision:3,envelope}})).status,200);
 assert.equal(providerCalls.length,before);
});
