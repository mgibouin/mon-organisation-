const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const Vault=require('../src-public/vault.js');
const cloudCode=fs.readFileSync(path.join(__dirname,'../src-public/cloud-sync.js'),'utf8').split("document.addEventListener('click'")[0];
function fixture(server){
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
 const v=Vault.store(storage),document={visibilityState:'visible',querySelectorAll:()=>[]};
 const c=vm.createContext({localStorage:storage,crypto:globalThis.crypto,TextEncoder,AbortSignal,console,document,vault:v,vaultIsOpen:()=>v.isOpen(),vaultEpoch:1,bankBusy:false,storageOK:true,$:()=>({open:false}),validBackup:s=>!!s&&Array.isArray(s.rows),render:()=>{},toast:()=>{},setTimeout:()=>0,clearTimeout:()=>{},fetch:async(url,opts)=>{
  assert.equal(url,'/api/vault');assert.equal(opts.credentials,'same-origin');assert.equal(opts.redirect,'error');
  if(opts.method==='GET')return Response.json(server.remote);
  const b=JSON.parse(opts.body);assert(!b.envelope.includes('salary in clear'));
  if(b.revision!==server.remote.revision)return Response.json({}, {status:409});
  server.remote={revision:b.revision+1,envelope:b.envelope};return Response.json({revision:server.remote.revision});
 }});
 vm.runInContext(cloudCode,c);
 return {c,v,storage,run:s=>vm.runInContext(s,c)};
}
test('device sync sends only ciphertext, pulls clean state and refuses conflicting edits',async()=>{
 const server={remote:{revision:0,envelope:null}},a=fixture(server),b=fixture(server),pass='fake reference phrase many words';
 const init={rows:['salary in clear']};
 await a.v.initialize(pass,s=>Array.isArray(s.rows),()=>init);a.c.state=init;
 const rawA=a.v.snapshot();
 const res=await a.run('cloudRequest({revision:0,envelope:vault.snapshot()})');assert.equal(res.revision,1);
 await a.run('cloudMark(1,vault.snapshot())');
 await b.v.initialize('different fake local password',s=>Array.isArray(s.rows),()=>({rows:['local expense']}));
 const rawB=b.v.snapshot();
 const restored=await b.v.receive(rawA,s=>Array.isArray(s.rows),rawB,()=>true,pass);
 b.c.state=restored;await b.run('cloudMark(1,vault.snapshot())');
 assert.equal(b.storage.getItem('joy-vault-before-sync'),rawB);
 a.c.state={rows:['salary in clear','one more']};await a.run('cloudSync()');
 assert.equal(server.remote.revision,2);
 await b.run('cloudSync()');assert.deepEqual(b.c.state.rows,['salary in clear','one more']);
 a.c.state={rows:['salary in clear','edit A']};b.c.state={rows:['salary in clear','edit B']};
 await a.run('cloudSync()');assert.equal(server.remote.revision,3);
 await b.run('cloudSync()');assert.equal(b.run('cloudConflict'),true);assert.equal(server.remote.revision,3);
 assert.deepEqual(b.c.state.rows,['salary in clear','edit B']);
 assert.deepEqual((await Vault.decryptBackup(b.v.snapshot(),pass)).rows,['salary in clear','edit B']);
});
