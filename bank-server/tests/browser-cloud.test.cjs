/* Two independent simulated mobile browser stores; no real user data, bank or Cloudflare. */
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFile}=require('node:fs/promises');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const dist=join(__dirname,'..','dist');
let remote={revision:0,envelope:null};
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path.startsWith('/api/')){
   res.setHeader('content-type','application/json');
   if(path==='/api/security-status')return res.end(JSON.stringify({ok:true,mode:'PRODUCTION',bankBlocked:false}));
   if(path==='/api/status')return res.end(JSON.stringify({mode:'PRODUCTION',connections:[]}));
   if(path==='/api/vault'){
    if(req.method==='GET')return res.end(JSON.stringify(remote));
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const b=JSON.parse(Buffer.concat(chunks).toString());
    if(b.revision!==remote.revision){res.statusCode=409;return res.end('{}')}
    assert.equal(JSON.parse(b.envelope).format,'joy-vault');
    assert.doesNotMatch(b.envelope,/SALAIRE FICTIF|DEPENSE FICTIVE|phrase fictive/);
    remote={revision:remote.revision+1,envelope:b.envelope};return res.end(JSON.stringify({revision:remote.revision}));
   }
   res.statusCode=404;return res.end('{}');
  }
  const name=path==='/'?'index.html':path.slice(1);
  res.setHeader('content-type',name.endsWith('.html')?'text/html':name.endsWith('.js')?'text/javascript':'application/octet-stream');
  return res.end(await readFile(join(dist,name)));
 }catch(e){res.statusCode=500;res.end('{}')}
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 const secret='phrase fictive alpha beta gamma',other='autre phrase fictive beta gamma';
 const errors=[];
 try{
  const open=async(title,pass,type)=>{
   const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
   p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(({title,type})=>{if(!localStorage.getItem('joy-vault-v1'))localStorage.setItem('mon-carnet-v1',JSON.stringify({app:'mon-carnet',version:1,transactions:[{id:title,title,type,amount:1234,date:new Date().toISOString().slice(0,10),category:'Test',note:'',goalId:'',status:'done'}],rules:[],overrides:{},goals:[],tasks:[],events:[],limits:{},demo:false}));},{title,type});
   await p.goto(origin);await p.locator('#vault-password').fill(pass);await p.locator('#vault-confirm').fill(pass);
   assert.equal(await p.locator('#vault-password').evaluate(el=>getComputedStyle(el).fontSize),'16px');
   await p.locator('#vault-submit').click();
   await p.locator('#mobile-nav [data-page="budget"]').click();
   await p.locator('#bank-fold summary').click();
   await p.getByText('Mes comptes bancaires',{exact:true}).waitFor();await p.waitForFunction(()=>cloudChecked&&!cloudBusy);
   return p;
  };
  const a=await open('SALAIRE FICTIF',secret,'income'), b=await open('DEPENSE FICTIVE',other,'expense');
  await a.locator('[data-action=cloud-manage]').click();await a.getByRole('button',{name:'Confirmer',exact:true}).click();
  await a.waitForFunction(()=>cloudMeta()?.revision===1&&!cloudBusy);
  assert.equal(remote.revision,1);
  await b.locator('[data-action=cloud-manage]').click();await b.locator('#cloud-phrase').fill('phrase incorrecte');
  await b.getByRole('button',{name:'Récupérer',exact:true}).click();await b.locator('#form-error').waitFor();
  await b.waitForFunction(()=>!cloudBusy);
  assert.equal(await b.evaluate(()=>state.transactions[0].title),'DEPENSE FICTIVE');
  assert.equal(await b.evaluate(()=>localStorage.getItem('joy-vault-before-sync')),null);
  await b.locator('#cloud-phrase').fill(secret);await b.getByRole('button',{name:'Récupérer',exact:true}).click();
  await b.waitForFunction(()=>cloudMeta()?.revision===1&&!cloudBusy);
  assert.equal(await b.evaluate(()=>state.transactions[0].title),'SALAIRE FICTIF');
  assert.equal(await b.evaluate(async p=>(await JoyVault.decryptBackup(localStorage.getItem('joy-vault-before-sync'),p)).transactions[0].title,other),'DEPENSE FICTIVE');
  const edit=async(p,id)=>p.evaluate(async id=>{state.tasks.push({id,title:id,category:'test',due:'',done:false});await persist();clearTimeout(cloudTimer)},id);
  await edit(a,'t1');await a.evaluate(()=>cloudSync());assert.equal(remote.revision,2);
  await b.evaluate(()=>cloudSync());assert.equal(await b.evaluate(()=>state.tasks[0].id),'t1');
  await edit(a,'t2');await edit(b,'t3');await a.evaluate(()=>cloudSync());assert.equal(remote.revision,3);
  await b.evaluate(()=>cloudSync());assert.equal(await b.evaluate(()=>cloudConflict),true);
  assert.equal(await b.evaluate(()=>state.tasks.at(-1).id),'t3');assert.equal(remote.revision,3);
  assert.deepEqual(errors,[]);
  console.log('PASS: independent stores, explicit source, wrong phrase preserves local data, encrypted archive, two-way pull, conflict protection, 16px form inputs.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
