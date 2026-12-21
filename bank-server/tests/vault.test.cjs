const {test}=require('node:test');
const assert=require('node:assert/strict');
const Vault=require('../src-public/vault.js');
const password='test phrase alpha bravo charlie delta';
function fixture(){const data=new Map();return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)}}
const record={budget:['ligne confidentielle fictive'],version:1};
const valid=x=>!!x&&x.version===1&&Array.isArray(x.budget);
const empty=()=>({version:1,budget:[]});
test('migration verifies encryption then removes old plaintext; wrong phrase and modified ciphertext fail closed',async()=>{
 const mem=fixture();mem.setItem(Vault.LEGACY,JSON.stringify(record));
 const v=Vault.store(mem);assert.deepEqual(await v.initialize(password,valid,empty),record);
 assert.equal(mem.getItem(Vault.LEGACY),null);const raw=mem.getItem(Vault.KEY);assert.doesNotMatch(raw,/confidentielle|alpha bravo/);assert.equal(JSON.parse(raw).iterations,600000);
 const backup=await v.backup(record);assert.notEqual(JSON.parse(raw).iv,JSON.parse(backup).iv);assert.deepEqual(await Vault.decryptBackup(backup,password),record);
 v.close();assert.equal(v.isOpen(),false);await assert.rejects(v.write(record));await assert.rejects(v.unlock('phrase incorrecte',valid));
 assert.equal(mem.getItem(Vault.KEY),raw);
 const changed=JSON.parse(raw);changed.data=(changed.data[0]==='A'?'B':'A')+changed.data.slice(1);mem.setItem(Vault.KEY,JSON.stringify(changed));await assert.rejects(v.unlock(password,valid));assert.equal(v.isOpen(),false);
 mem.setItem(Vault.KEY,raw);assert.deepEqual(await v.unlock(password,valid),record);
});
test('each queued mutation gets a distinct nonce; newest state and encrypted exports restore correctly',async()=>{
 const mem=fixture(),v=Vault.store(mem);await v.initialize(password,valid,empty);
 const before=JSON.parse(mem.getItem(Vault.KEY)).iv;
 const a=v.write({version:1,budget:['one']});const b=v.write({version:1,budget:['two']});await Promise.all([a,b]);
 const raw=mem.getItem(Vault.KEY);assert.notEqual(JSON.parse(raw).iv,before);assert.doesNotMatch(raw,/\bone\b|\btwo\b/);assert.equal(v.pending(),0);
 assert.deepEqual(await Vault.decryptBackup(raw,password),{version:1,budget:['two']});
 v.close();assert.deepEqual(await v.unlock(password,valid),{version:1,budget:['two']});
});
test('metadata tampering, malformed base64 and unbounded KDF parameters are rejected',async()=>{
 const mem=fixture(),v=Vault.store(mem);await v.initialize(password,valid,empty);const raw=JSON.parse(mem.getItem(Vault.KEY));
 for(const changes of [{iterations:1},{iterations:999999999},{version:2},{cipher:'none'},{iv:'AA=='},{salt:'AA=='},{data:'??'}])await assert.rejects(Vault.decryptBackup(JSON.stringify({...raw,...changes}),password));
});
test('failed or corrupted migration preserves original data and never falls back to plaintext writes',async()=>{
 const mem=fixture();mem.setItem(Vault.LEGACY,JSON.stringify(record));const old=mem.getItem(Vault.LEGACY);
 const fail={...mem,setItem(){throw Error('quota')}};const v=Vault.store(fail);await assert.rejects(v.initialize(password,valid,empty));assert.equal(mem.getItem(Vault.LEGACY),old);assert.equal(mem.getItem(Vault.KEY),null);assert.equal(v.isOpen(),false);
 const invalid=fixture();invalid.setItem(Vault.LEGACY,'invalid JSON');await assert.rejects(Vault.store(invalid).initialize(password,valid,empty));assert.equal(invalid.getItem(Vault.LEGACY),'invalid JSON');
});
test('stale tab refuses overwrite, interrupted migration can recover identical legacy only',async()=>{
 const mem=fixture(),a=Vault.store(mem),b=Vault.store(mem);await a.initialize(password,valid,empty);await b.unlock(password,valid);
 await a.write(record);const latest=mem.getItem(Vault.KEY);await assert.rejects(b.write(empty()),/autre onglet/);assert.equal(mem.getItem(Vault.KEY),latest);
 a.close();mem.setItem(Vault.LEGACY,JSON.stringify(record));await a.unlock(password,valid);assert.equal(mem.getItem(Vault.LEGACY),null);a.close();
 mem.setItem(Vault.LEGACY,JSON.stringify(empty()));await assert.rejects(a.unlock(password,valid),/différentes/);assert.notEqual(mem.getItem(Vault.LEGACY),null);
});
test('UI stays locked until private session and phrase succeed; migration, saving, manual lock and restore keep plaintext out of browser storage',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
 const dir=path.join(__dirname,'..','src-public');
 const mem=fixture(),nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,{value:'',hidden:id==='#joy-app',textContent:'',disabled:false,close(){},replaceChildren(){this.textContent=''},addEventListener(){}});return nodes.get(id)};
 let access=true,rel=0;
 const legacy={app:'mon-carnet',version:1,transactions:[],rules:[],overrides:{},goals:[],tasks:[{id:'one',title:'tâche fictive privée',category:'Personnel',due:'',done:false}],events:[],limits:{},demo:false};
 mem.setItem(Vault.LEGACY,JSON.stringify(legacy));
 const c=vm.createContext({localStorage:mem,document:{querySelector:node,visibilityState:'visible',addEventListener(){}},window:{isSecureContext:true,addEventListener(){}},navigator:{locks:{request:(_label,fn)=>fn()}},location:{reload(){rel++},assign(){rel++}},fetch:async()=>({ok:access,json:async()=>({ok:access})}),TextEncoder,TextDecoder,AbortSignal,crypto:globalThis.crypto,btoa,atob,URL,Blob,FormData,console,setTimeout,clearTimeout,setInterval:()=>0});
 const js=['vault.js','bank-sync.js','joy.js'].map(x=>fs.readFileSync(path.join(dir,x),'utf8').split("document.addEventListener('click'")[0]).join('\n');
 vm.runInContext(js+"\nrender=()=>{}; bankInit=()=>{}; toast=()=>{}; vaultStartup();",c);
 assert.equal(node('#joy-app').hidden,true);assert.equal(vm.runInContext('state.tasks.length',c),0);
 const submit=async(secret,confirmation=secret)=>{node('#vault-password').value=secret;node('#vault-confirm').value=confirmation;await vm.runInContext('vaultOpen({preventDefault(){}})',c)};
 access=false;await submit(password);assert.equal(node('#joy-app').hidden,true);assert.equal(mem.getItem(Vault.KEY),null);
 access=true;await submit(password,'different');assert.equal(mem.getItem(Vault.KEY),null);
 await submit(password);assert.equal(node('#joy-app').hidden,false,node('#vault-error').textContent);assert.equal(node('#vault-password').value,'');assert.equal(mem.getItem(Vault.LEGACY),null);assert.equal(vm.runInContext('state.tasks.length',c),1);
 await vm.runInContext("state.tasks.push({id:'two',title:'deuxième tâche privée',category:'Personnel',due:'',done:false});save()",c);
 const raw=mem.getItem(Vault.KEY);assert.doesNotMatch(raw,/tâche|alpha bravo/);assert.equal((await Vault.decryptBackup(raw,password)).tasks.length,2);
 await vm.runInContext('vaultLock()',c);assert.equal(node('#joy-app').hidden,true);assert.equal(vm.runInContext('state.tasks.length',c),0);assert.equal(vm.runInContext('vault.isOpen()',c),false);assert.equal(rel,1);assert.equal(mem.getItem(Vault.LEGACY),null);
});

test('device adoption uses remote key, retains local encrypted archive, refuses wrong phrase and unchanged snapshots stay unchanged',async()=>{
 const a=fixture(),b=fixture(),va=Vault.store(a),vb=Vault.store(b);
 await va.initialize(password,valid,()=>record);
 await vb.initialize("another local phrase alpha beta",valid,empty);
 const rawA=va.snapshot(),rawB=vb.snapshot();
 await va.write(record);assert.equal(va.snapshot(),rawA);
 await assert.rejects(vb.receive(rawA,valid,rawB,()=>true,"invalid password"));
 assert.equal(vb.snapshot(),rawB);assert.equal(b.getItem("joy-vault-before-sync"),null);
 assert.deepEqual(await vb.receive(rawA,valid,rawB,()=>true,password),record);
 assert.equal(b.getItem("joy-vault-before-sync"),rawB);
 await va.write({version:1,budget:["after"]});
 const newer=va.snapshot();
 await assert.rejects(vb.receive(newer,valid,rawA,()=>false));
 assert.equal(vb.snapshot(),rawA);
 assert.deepEqual(await vb.receive(newer,valid,rawA,()=>true),{version:1,budget:["after"]});
 vb.close();await assert.rejects(vb.unlock("another local phrase alpha beta",valid));assert.deepEqual(await vb.unlock(password,valid),{version:1,budget:["after"]});
});
