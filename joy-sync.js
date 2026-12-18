/* Joy – opt-in, end-to-end encrypted synchronization. No credentials in the source. */
(() => {
'use strict';
const ENDPOINT='https://joy-sync.gibouinmarika.workers.dev/v1/snapshot';
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const b64=bytes=>{let s='';for(const b of new Uint8Array(bytes))s+=String.fromCharCode(b);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const unb64=s=>{if(typeof s!=='string'||!/^[A-Za-z0-9_-]+$/.test(s))throw Error('Format invalide');return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0))};
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
async function derive(code){
 const raw=unb64(code.trim());
 if(raw.length!==32||b64(raw)!==code.trim())throw Error('Clé d’association invalide.');
 const root=await crypto.subtle.importKey('raw',raw,'HKDF',false,['deriveKey','deriveBits']);
 const params=label=>({name:'HKDF',hash:'SHA-256',salt:enc.encode('joy-sync-v1'),info:enc.encode(label)});
 const key=await crypto.subtle.deriveKey(params('snapshot encryption'),root,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const token=b64(await crypto.subtle.deriveBits(params('server authentication'),root,256));
 return {key,token,rev:0,digest:null};
}
async function seal(key,raw,rev){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('joy-sync-v1|'+rev)},key,enc.encode(raw));
 return {iv:b64(iv),data:b64(data)};
}
async function unseal(key,row){
 if(!Number.isSafeInteger(row.rev)||row.rev<1||row.rev>1000000000||typeof row.data!=='string'||row.data.length>2*1024*1024)throw Error('Sauvegarde distante invalide.');
 const iv=unb64(row.iv);if(iv.length!==12)throw Error('Sauvegarde distante invalide.');
 return dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:enc.encode('joy-sync-v1|'+row.rev)},key,unb64(row.data)));
}
function canonical(x){if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';if(x&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';return JSON.stringify(x)}
function empty(raw){const x=JSON.parse(raw);return Object.keys(x).every(k=>['app','version'].includes(k)||x[k]===false||x[k]===null||(typeof x[k]==='object'&&Object.keys(x[k]).length===0))}
function initialMerge(local,remote){
 const a=JSON.parse(local),b=JSON.parse(remote);
 if(a.demo||b.demo)throw Error('Une copie contient une démonstration. Ne fusionne pas automatiquement.');
 const eq=(x,y)=>canonical(x)===canonical(y);
 const norm=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 const same=(k,x,y)=>k==='goals'?norm(x.title)===norm(y.title)||((x.group==='trade-republic'||x.group==='la-poste')&&x.group===y.group):k==='rules'?x.type===y.type&&norm(x.title)===norm(y.title)&&x.day===y.day&&x.start===y.start:k==='transactions'?x.date===y.date&&x.type===y.type&&x.amount===y.amount&&norm(x.title)===norm(y.title):k==='categories'?x.type===y.type&&norm(x.name)===norm(y.name):false;
 const out=Object.create(null);
 for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
  const x=a[k],y=b[k];
  if(x===undefined){out[k]=y;continue}if(y===undefined||eq(x,y)){out[k]=x;continue}
  if(['goals','rules','transactions','tasks','events','categories'].includes(k)&&Array.isArray(x)&&Array.isArray(y)){
   out[k]=x.slice();
   for(const v of y){const found=out[k].find(w=>(v.id&&v.id===w.id)||same(k,w,v));if(found){if(!eq(found,v))throw Error('Des éléments se chevauchent ('+k+'). Fusion manuelle nécessaire.')}else out[k].push(v)}
  }else if(['limits','overrides','pegYears'].includes(k)&&x&&y&&typeof x==='object'&&typeof y==='object'&&!Array.isArray(x)&&!Array.isArray(y)){
   const z=Object.create(null);for(const [n,v] of [...Object.entries(x),...Object.entries(y)]){if(Object.hasOwn(z,n)&&!eq(z[n],v))throw Error('Des réglages se chevauchent ('+k+'). Fusion manuelle nécessaire.');z[n]=v}out[k]=z;
  }else throw Error('Des réglages différents nécessitent une fusion manuelle.');
 }
 return JSON.stringify(out);
}
let dbPromise;
function db(){return dbPromise??=new Promise((resolve,reject)=>{const r=indexedDB.open('joy-encrypted-sync-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('local');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function idb(mode,fn){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('local',mode),r=fn(t.objectStore('local'));t.oncomplete=()=>resolve(r.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}
const load=()=>idb('readonly',s=>s.get('config')),save=c=>idb('readwrite',s=>s.put(c,'config'));
const getRecovery=()=>idb('readonly',s=>s.get('recovery'));
const backup=async(raw,c)=>{const sealed=await seal(c.key,raw,'recovery');return idb('readwrite',s=>s.put(sealed,'recovery'))};
let adapter,config,busy=false,timer,conflict=null,status='Désactivée · données sur cet appareil',tone='muted',lastTime='';
function renderStatus(){for(const el of document.querySelectorAll('[data-joy-sync-status]')){el.textContent=status;el.dataset.tone=tone}}
function setStatus(s,t='muted'){status=s;tone=t;renderStatus()}
function schedule(delay=600){clearTimeout(timer);timer=setTimeout(()=>run(),delay)}
async function request(c,method,body){
 let r;try{r=await fetch(ENDPOINT,{method,headers:{Authorization:'Bearer '+c.token,...(body?{'Content-Type':'application/json'}:{})},credentials:'omit',cache:'no-store',mode:'cors',redirect:'error',...(body?{body:JSON.stringify(body)}:{})})}catch{throw Error('Serveur inaccessible · réessai automatique')}
 if(r.status===401)throw Error('Association non autorisée · vérifie la configuration Cloudflare');
 if(r.status===503)throw Error('Stockage Cloudflare à configurer ou indisponible');
 if(r.status===409){const e=Error('Une autre modification est arrivée · nouvelle vérification');e.retry=true;throw e}
 if(!r.ok)throw Error('Synchronisation indisponible ('+r.status+')');
 return r.json();
}
async function push(c,raw,baseRev){
 const sealed=await seal(c.key,raw,baseRev+1);
 if(sealed.data.length>2*1024*1024-1024)throw Error('Sauvegarde trop volumineuse · conserve un export local');
 const result=await request(c,'PUT',{baseRev,...sealed});
 if(result.rev!==baseRev+1)throw Error('Réponse distante invalide');
 c.rev=result.rev;c.digest=await hash(raw);await save(c);
}
async function pull(c,raw,remote,local){
 if(!adapter.validate(raw))throw Error('Sauvegarde distante incompatible');
 if(adapter.read()!==local){schedule();return false}
 // Store an encrypted recovery snapshot before replacing any local copy.
 await backup(local,c);
 if(adapter.read()!==local){schedule();return false}
 adapter.apply(raw);c.rev=remote.rev;c.digest=await hash(adapter.read());await save(c);return true;
}
async function perform(){
 const c=await load();if(!c){config=null;setStatus('Désactivée · données sur cet appareil');return}
 config=c;
 if(!navigator.onLine){setStatus('Hors connexion · modifications conservées ici');return}
 if(!adapter.ready()){setStatus('Stockage local indisponible · synchronisation suspendue','error');return}
 setStatus('Vérification de la synchronisation…');
 const remote=await request(c,'GET');
 if(!Number.isSafeInteger(remote.rev)||remote.rev<0||remote.rev>1000000000)throw Error('Version distante invalide');
 const local=adapter.read();if(!adapter.validate(local))throw Error('Données locales invalides · aucun transfert');
 const digest=await hash(local);
 if(remote.rev<c.rev)throw Error('La sauvegarde distante est plus ancienne · aucun transfert');
 if(remote.rev===0){if(c.rev!==0)throw Error('Sauvegarde distante manquante');await push(c,local,0)}
 else if(remote.rev===c.rev&&c.digest){if(digest!==c.digest)await push(c,local,remote.rev)}
 else {
  const raw=await unseal(c.key,remote);if(!adapter.validate(raw))throw Error('Sauvegarde distante incompatible');
  if(canonical(JSON.parse(raw))===canonical(JSON.parse(local))){c.rev=remote.rev;c.digest=digest;await save(c)}
  else if((c.digest&&digest===c.digest)||(!c.digest&&empty(local))){if(!await pull(c,raw,remote,local))return}
  else if(!c.digest&&empty(raw)){await push(c,local,remote.rev)}
  else {conflict={rev:remote.rev,raw,local,initial:!c.digest};setStatus('Deux versions différentes · choisis celle à conserver','error');updateDialog();return}
 }
 conflict=null;lastTime=new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});setStatus('Synchronisée à '+lastTime,'ok');updateDialog();
 if(await hash(adapter.read())!==c.digest)schedule();
}
async function run(){
 if(!adapter||busy||document.visibilityState==='hidden')return;
 busy=true;
 try{
  if(navigator.locks?.request)await navigator.locks.request('joy-sync-v1',perform);else await perform();
 }catch(e){setStatus(e.message||'Synchronisation indisponible','error');if(e.retry)schedule(1200);updateDialog()}
 finally{busy=false}
}
function node(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e}
function makeButton(label,action,cls='btn secondary'){const b=node('button',label,cls);b.type='button';b.onclick=async()=>{b.disabled=true;try{await action()}catch(e){setStatus(e.message||'Action impossible','error');updateDialog()}finally{b.disabled=false}};return b}
function download(raw,label){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));a.href=url;a.download='joy-'+label+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
let dlg,details,actions,tempCode='',fingerprint='';
function updateDialog(){
 if(!dlg?.open)return;
 details.textContent=status;
 if(!actions)return;
 actions.replaceChildren();
 if(conflict){
  const c=conflict;
  actions.append(node('p','Les données de tes deux appareils sont différentes. Aucune n’a été remplacée. Exporte les deux copies avant de choisir.'));
  actions.append(makeButton('Exporter la copie de cet appareil',()=>download(adapter.read(),'local')),makeButton('Exporter la copie distante',()=>download(c.raw,'distante')));
  if(c.initial)actions.append(makeButton('Fusionner les données distinctes',()=>resolveConflict('merge',c),'btn'));
  actions.append(makeButton('Utiliser la copie distante',()=>resolveConflict(false,c)),makeButton('Conserver la copie de cet appareil',()=>resolveConflict(true,c)));
  return;
 }
 if(config)actions.append(makeButton('Synchroniser maintenant',run,'btn'),makeButton('Empreinte de configuration',async()=>{fingerprint=await hash(config.token);showSecrets()}),makeButton('Exporter la dernière copie de secours',async()=>{const r=await getRecovery();if(!r)throw Error('Aucune copie de secours sur cet appareil.');const raw=dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(r.iv),additionalData:enc.encode('joy-sync-v1|recovery')},config.key,unb64(r.data)));download(raw,'secours')}),makeButton('Dissocier cet appareil',async()=>{if(busy)throw Error('Attends la fin de la synchronisation.');if(!confirm('Dissocier cet appareil ? Tes données locales et distantes restent intactes. Garde ta clé pour te reconnecter.'))return;await idb('readwrite',s=>s.delete('config'));config=null;conflict=null;tempCode='';fingerprint='';setStatus('Désactivée · données sur cet appareil');open()}));
}
async function resolveConflict(keepLocal,c){
 if(!confirm(keepLocal==='merge'?'Fusionner les éléments distincts, sans écraser les éléments en conflit ?':'Une copie va remplacer l’autre. As-tu conservé les deux exports privés ?'))return;
 if(busy)throw Error('Réessaie dans un instant.');
 busy=true;
 try{
  const cur=await load(),remote=await request(cur,'GET'),local=adapter.read();
  if(remote.rev!==c.rev||local!==c.local)throw Error('Les données ont changé · synchronise à nouveau avant de choisir.');
  const merged=keepLocal==='merge'?initialMerge(local,c.raw):null;if(merged&&!adapter.validate(merged))throw Error('La fusion est incompatible. Aucun remplacement.');
  await backup(keepLocal===true?c.raw:local,cur);
  if(adapter.read()!==local)throw Error('Les données ont changé · aucun remplacement.');
  if(keepLocal==='merge'){const previous={...cur};await push(cur,merged,remote.rev);if(adapter.read()!==local){await save(previous);throw Error('La version fusionnée est en ligne, mais tes données locales ont changé. Vérifie les deux versions.')}try{adapter.apply(merged)}catch(e){await save(previous);throw e}}
  else if(keepLocal)await push(cur,local,remote.rev);
  else {adapter.apply(c.raw);cur.rev=remote.rev;cur.digest=await hash(adapter.read());await save(cur)}
  config=cur;conflict=null;setStatus('Version choisie enregistrée','ok');updateDialog();
 }finally{busy=false;schedule()}
}
function showSecrets(){
 if(!dlg?.open)return;
 const box=dlg.querySelector('[data-secrets]');box.replaceChildren();
 for(const [label,value] of [['Clé d’association (garde-la privée)',tempCode],['Empreinte Cloudflare (pas la clé)',fingerprint]]){
  if(!value)continue;const l=node('label',label),inp=node('input');inp.value=value;inp.readOnly=true;inp.autocomplete='off';inp.spellcheck=false;inp.setAttribute('aria-label',label);
  box.append(l,inp,makeButton('Copier '+(label.startsWith('Clé')?'la clé':'l’empreinte'),async()=>{await navigator.clipboard.writeText(value)}));
 }
}
async function associate(code,created){
 if(config)throw Error('Cet appareil est déjà associé.');
 const c=await derive(code);
 await save(c);config=c;fingerprint=await hash(c.token);tempCode=created?code:'';
 setStatus('Association enregistrée · connexion en attente');open();showSecrets();schedule();
}
function open(){
 if(!adapter)return;
 if(dlg?.open){dlg.remove();dlg=null;}
 dlg=document.createElement('dialog');dlg.id='joy-sync-dialog';dlg.className='joy-sync-dialog';
 const head=node('div','', 'dialog-head'),close=makeButton('×',()=>dlg.close(),'icon-btn');close.setAttribute('aria-label','Fermer');head.append(node('h2','Synchronisation chiffrée'),close);
 const body=node('div','','dialog-content joy-sync-body');
 details=node('p',status,'joy-sync-state');details.dataset.joySyncStatus='';body.append(details,node('p','Ton budget, ton épargne, tes tâches et ton planning peuvent être synchronisés entre appareils. Les données sont chiffrées avant envoi. La clé reste sur tes appareils.'));
 const secrets=node('div','','joy-sync-actions');secrets.dataset.secrets='';body.append(secrets);
 actions=node('div','','joy-sync-actions');body.append(actions);
 if(!config){
  body.append(makeButton('Créer ma clé d’association',()=>associate(b64(crypto.getRandomValues(new Uint8Array(32))),true),'btn'),node('p','Déjà une clé ? Associe cet appareil avec la même clé.'));
  const inp=node('input');inp.type='password';inp.placeholder='Clé d’association';inp.autocomplete='off';inp.autocapitalize='none';inp.spellcheck=false;inp.setAttribute('aria-label','Clé d’association');body.append(inp,makeButton('Associer cet appareil',()=>associate(inp.value,false)));
 }else{
  body.append(node('p','Synchronisation en ligne lorsque Joy est ouverte. Hors ligne, les modifications restent enregistrées sur l’appareil.'));
 }
 dlg.append(head,body);document.body.append(dlg);const current=dlg;dlg.addEventListener('close',()=>{current.remove();if(dlg===current){tempCode='';fingerprint='';dlg=null}});dlg.showModal();updateDialog();showSecrets();
}
window.JOY_SYNC={attach(a){adapter=a;load().then(c=>{config=c;if(c){setStatus('Vérification de la synchronisation…');schedule(30)}}).catch(()=>setStatus('Stockage de synchronisation indisponible','error'));setInterval(()=>run(),30000);addEventListener('online',()=>schedule(30));addEventListener('focus',()=>schedule(100));document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(50)})},changed(){if(config)schedule()},open,renderStatus};
})();
