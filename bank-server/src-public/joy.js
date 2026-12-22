'use strict';
const KEY='mon-carnet-v1', APP='mon-carnet', VERSION=1;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const monthOf=d=>d.slice(0,7), currentMonth=()=>monthOf(today());
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2,11);
const monthShift=(m,n)=>{let [y,mo]=m.split('-').map(Number);let d=new Date(y,mo-1+n,1,12);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
const daysIn=m=>{let [y,mo]=m.split('-').map(Number);return new Date(y,mo,0).getDate()};
const occurrenceDate=(m,d)=>m+'-'+String(Math.max(1,Math.min(daysIn(m),d))).padStart(2,'0');
const mf=new Intl.DateTimeFormat('fr-FR',{month:'long',year:'numeric'}), df=new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short'}), longDate=new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const monthName=m=>{let [y,mo]=m.split('-').map(Number);let s=mf.format(new Date(y,mo-1,15));return s[0].toUpperCase()+s.slice(1)};
const dateName=d=>df.format(new Date(d+'T12:00:00')), fullDate=d=>longDate.format(new Date(d+'T12:00:00'));
const cents=v=>Math.round(Number(v)*100), money=v=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',maximumFractionDigits:v%100?2:0,minimumFractionDigits:v%100?2:0}).format(v/100);
const SAVING_GROUPS=[
 {id:'trade-republic',label:'Trade Republic',description:'PEA et placements',icon:'chart'},
 {id:'la-poste',label:'La Poste',description:'Épargne salariale',icon:'briefcase'},
 {id:'personal',label:'Mes livrets',description:'Épargne personnelle',icon:'piggy'}
];
function goalGroup(g){if(SAVING_GROUPS.some(x=>x.id===g.group))return g.group;let title=g.title.toLowerCase();if(/trade republic|\bpea\b/.test(title))return 'trade-republic';if(/la poste|\bpeg\b|salariale|monétaire/.test(title))return 'la-poste';return 'personal'}
function groupName(g){return SAVING_GROUPS.find(x=>x.id===goalGroup(g))?.label||'Mes livrets'}
const types={income:'Revenu',expense:'Dépense',saving:'Épargne'}, colors=['#b77593','#d6a8b8','#9c789e','#e7c6ae','#a4b8aa','#7e93a8','#c2abb6','#b0a7c7'];
const defaults={income:['Salaire','Aides','Remboursements','Autres revenus'],expense:['Logement','Courses','Transport','Abonnements','Santé','Loisirs','Restaurants','Shopping','Vacances','Charges communes','Autres dépenses'],saving:['Livret A','Livret Bleu','Livret Jeune','PEA','PEG','Épargne projets','Autre épargne']};
function fresh(){return {app:APP,version:VERSION,transactions:[],rules:[],overrides:{},goals:[],tasks:[],events:[],limits:{},demo:false}}
let state=fresh(), storageOK=true, toastTimer;
// The old plaintext storage is only read by the vault's verified one-time migration.
const vault=typeof JoyVault==='undefined'?null:JoyVault.store(localStorage,fn=>navigator.locks?navigator.locks.request('joy-vault-write',fn):fn());
let vaultActive=false,vaultBusy=false,vaultLocking=false,vaultLastActivity=Date.now(),vaultEpoch=0;
const vaultIsOpen=()=>vaultActive&&vault?.isOpen()&&!vaultLocking;

let page='budget', tab='month', month=currentMonth(), filter='all', search='', planDate=today(), taskFilter='all';
function toast(message,error=false){if(vault&&!vaultIsOpen())return;let el=$('#toast');if(!el)return;el.textContent=message;el.className='toast show'+(error?' error':'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.className='toast',3400)}
async function persist(){
 if(!vaultIsOpen())return false;
 try{await vault.write(state);storageOK=true;if(typeof cloudAfterPersist==="function")cloudAfterPersist();return true}
 catch(e){storageOK=false;toast('Enregistrement chiffré impossible. Exporte une sauvegarde avant de fermer Joy.',true);return false}
}
async function save(msg){const result=persist();render();const ok=await result;if(msg&&ok)toast(msg);if(!ok&&vaultIsOpen())render();return ok}
function vaultScreen(){
 const exists=localStorage.getItem(JoyVault.KEY)!==null;
 $('#vault-title').textContent=exists?'Déverrouiller Joy':'Créer mon coffre-fort';
 $('#vault-intro').textContent=exists?'Tes données sont chiffrées sur cet appareil.':'Protège tes données locales avec une phrase secrète personnelle.';
 $('#vault-confirm-group').hidden=exists;
 $('#vault-confirm').required=!exists;
 $('#vault-password').autocomplete=exists?'current-password':'new-password';
 $('#vault-password').minLength=exists?1:16;
 $('#vault-submit').textContent=exists?'Déverrouiller':'Créer le coffre-fort';
 $('#vault-help').textContent=exists?'La phrase secrète reste sur cet appareil. Elle est nécessaire aussi pour restaurer une sauvegarde chiffrée.':'Choisis au moins 16 caractères, idéalement plusieurs mots aléatoires. Ne réutilise pas tes identifiants bancaires. Si tu oublies cette phrase, aucune réinitialisation ne permettra de récupérer les données.';
}
async function vaultFailureMessage(err,secret,original){
 const kept=' Aucune donnée n’a été effacée.';
 if(err.message==='Contenu du coffre invalide')return 'Phrase reconnue. Joy a déchiffré le coffre local mais ne reconnaît pas le format des données.'+kept;
 if(err.message?.startsWith('Coffre modifié'))return 'Le coffre local a changé pendant l’ouverture. Rouvre Joy et réessaie.'+kept;
 if(err.message?.startsWith('Anciennes données'))return 'Phrase reconnue. Une ancienne copie locale empêche l’ouverture.'+kept;
 if(err.name!=='OperationError')return 'Erreur de lecture du coffre local. Joy ne peut pas confirmer la cause.'+kept;
 const local='Phrase incorrecte pour ce coffre local ou copie locale endommagée.';
 try{
  const remote=await cloudRequest();
  if(!remote.envelope)return local+' Aucune copie en ligne disponible.'+kept;
  let decoded;try{decoded=await JoyVault.decryptBackup(remote.envelope,secret)}
  catch(e){return local+(e.name==='OperationError'?' La copie en ligne ne s’ouvre pas non plus.':' Vérification en ligne impossible.')+kept}
  if(!validBackup(decoded))return 'Phrase reconnue. Format de la copie en ligne incompatible.'+kept;
  if(!original||!window.confirm('Récupérer le coffre synchronisé sur cet appareil ? Une sauvegarde chiffrée du coffre local sera conservée dans les réglages. Ses données ne seront pas fusionnées. La copie en ligne restera intacte.'))return 'Récupération annulée. Le coffre local reste verrouillé.'+kept;
  const latest=await cloudRequest();
  if(latest.revision!==remote.revision||latest.envelope!==remote.envelope)return 'La copie en ligne a changé. Réessaie.'+kept;
  const digest=await cloudDigest(remote.envelope);
  try{
   return await navigator.locks.request('joy-vault-write',()=>{
    const archived=localStorage.getItem(CLOUD_ARCHIVE);
    if(archived!==null&&archived!==original)return 'Une sauvegarde locale existe déjà. Récupération suspendue pour la préserver.';
    if(vault.isOpen()||vault.pending()||localStorage.getItem(JoyVault.KEY)!==original||localStorage.getItem(JoyVault.LEGACY)!==null||cloudMeta())return 'Le coffre local a changé ou est déjà associé. Récupération suspendue.';
    localStorage.setItem(CLOUD_ARCHIVE,original);
    if(localStorage.getItem(CLOUD_ARCHIVE)!==original)throw Error();
    localStorage.setItem(JoyVault.KEY,remote.envelope);
    try{localStorage.setItem(CLOUD_META,JSON.stringify({revision:remote.revision,digest}))}
    catch{return 'Coffre récupéré. Déverrouille Joy puis vérifie la synchronisation dans les réglages.'}
    return 'Coffre synchronisé récupéré. Saisis à nouveau la même phrase pour déverrouiller Joy.';
   });
  }catch{return 'Enregistrement impossible. Vérifie l’espace disponible sur cet appareil.'}
 }catch{return local+' Copie en ligne non vérifiée.'+kept}
}
async function vaultOpen(e){
 e.preventDefault();if(vaultBusy||vaultIsOpen())return;
 const password=$('#vault-password'),confirm=$('#vault-confirm'),error=$('#vault-error'),submit=$('#vault-submit');
 let secret=password.value,confirmation=confirm.value;password.value='';confirm.value='';
 vaultBusy=true;submit.disabled=true;error.textContent='Vérification en cours…';
 try{
  if(!vault||!crypto.subtle||!window.isSecureContext||!navigator.locks?.request)throw Error('Navigateur incompatible avec le coffre chiffré.');
  const exists=localStorage.getItem(JoyVault.KEY)!==null;
  if(!exists&&secret!==confirmation)throw Error('Les deux phrases ne correspondent pas.');
  const access=await fetch('/api/security-status',{cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!access.ok)throw Error('Session privée expirée. Actualise Joy pour te reconnecter.');
  const accessState=await access.json();
  if(!accessState.ok)throw Error('Session privée expirée. Actualise Joy pour te reconnecter.');
  if(typeof bankMode!=='undefined'&&accessState.mode==='PRODUCTION'){bankMode='PRODUCTION';bankBlocked=accessState.bankBlocked===true;}
  // All cryptographic failures are reported without displaying raw errors or secrets.
  const original=localStorage.getItem(JoyVault.KEY);
  try{state=exists?await vault.unlock(secret,validBackup):await vault.initialize(secret,validBackup,fresh)}
  catch(e){if(exists)throw Error(await vaultFailureMessage(e,secret,original));throw Error('Création impossible. Vérifie la phrase (16 caractères min.) et ferme les autres onglets Joy. Les données existantes sont conservées.');}
  storageOK=true;vaultActive=true;vaultEpoch++;vaultLastActivity=Date.now();
  $('#vault-screen').hidden=true;$('#joy-app').hidden=false;error.textContent='';
  render();if(typeof cloudInit==='function'){await cloudInit();cloudStart()}const returningFromBank=location.hash.startsWith('#joy-bank=');if(typeof bankInit==='function')bankInit();if(!returningFromBank)monthlyTradeReminder();
 }catch(e){error.textContent=e.message||'Impossible de déverrouiller Joy.';if(vault?.isOpen()&&!vaultActive)vault.close()}
 finally{secret='';confirmation='';vaultBusy=false;submit.disabled=false}
}
async function vaultLock(logout=false){
 if(!vaultIsOpen())return;
 vaultLocking=true;vaultEpoch++;$('#joy-app').hidden=true;$('#vault-screen').hidden=false;
 $('#vault-error').textContent='Verrouillage en cours…';
 // Hide data immediately, then finish writes already queued before releasing the key.
 try{await vault.write(state);storageOK=true}catch{storageOK=false}
 await vault.flush();
 let recovery=null;
 if(!storageOK){try{recovery=await vault.backup(state)}catch{}}
 vault.close();vaultActive=false;
 state=fresh();bankRemote=[];bankMessage='';onSubmit=null;
 $('#main').replaceChildren();$('#dialog').close();$('#dialog').replaceChildren();$('#toast').textContent='';
 if(recovery){
  $('#vault-title').textContent='Joy est verrouillée';
  $('#vault-intro').textContent='Le dernier enregistrement n’a pas abouti. Télécharge cette sauvegarde chiffrée avant de recharger.';
  $('#vault-form').hidden=true;$('#vault-recovery').hidden=false;
  $('#vault-download-recovery').onclick=()=>download('joy-recuperation-'+today()+'.json',recovery,'application/json');
  $('#vault-reload').onclick=()=>location.assign(logout?'/cdn-cgi/access/logout':'/');
  $('#vault-error').textContent='';return;
 }
 if(!storageOK){
  $('#vault-title').textContent='Joy est verrouillée';
  $('#vault-intro').textContent='Le dernier enregistrement et la récupération ont échoué. Les données précédemment sauvegardées restent disponibles.';
  $('#vault-form').hidden=true;$('#vault-recovery').hidden=false;$('#vault-download-recovery').hidden=true;
  $('#vault-reload').onclick=()=>location.assign(logout?'/cdn-cgi/access/logout':'/');return;
 }
 // A fresh document releases captured state and queued callbacks as well as the key.
 if(logout)location.assign('/cdn-cgi/access/logout');else location.reload();
}
function vaultStartup(){
 if(!vault){$('#vault-title').textContent='Coffre indisponible';$('#vault-form').hidden=true;return;}
 try{vaultScreen()}catch{$('#vault-error').textContent='Stockage du navigateur indisponible.';$('#vault-submit').disabled=true;return}
 $('#vault-form').addEventListener('submit',vaultOpen);
 const activity=()=>{if(vaultIsOpen())vaultLastActivity=Date.now()};
 for(const event of ['pointerdown','keydown','touchstart'])document.addEventListener(event,activity,{passive:true});
 const idle=()=>{if(vaultIsOpen()&&Date.now()-vaultLastActivity>=10*60000)vaultLock()};
 setInterval(idle,15000);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){idle();monthlyTradeReminder()}});
 window.addEventListener('pagehide',()=>{if(vaultActive)$('#joy-app').hidden=true});
 window.addEventListener('pageshow',e=>{if(e.persisted&&vaultActive)vaultLock()});
 window.addEventListener('beforeunload',e=>{if(vault?.pending()||vaultIsOpen()&&!storageOK){e.preventDefault();e.returnValue=''}});
 window.addEventListener('storage',e=>{if(vaultIsOpen()&&[JoyVault.KEY,JoyVault.LEGACY,null].includes(e.key))vaultLock()});
}

function validBackup(s){
 const txt=(v,n=300)=>typeof v==='string'&&v.length<=n, id=v=>txt(v,150)&&v.length>0, m=v=>txt(v,7)&&/^\d{4}-(0[1-9]|1[0-2])$/.test(v), date=v=>txt(v,10)&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v)&&Number(v.slice(8))<=daysIn(v.slice(0,7)), amt=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000000000, type=v=>Object.hasOwn(types,v);
 const base=t=>t&&id(t.id)&&txt(t.title,120)&&type(t.type)&&amt(t.amount)&&t.amount>0&&txt(t.category,120)&&txt(t.note??'',500)&&txt(t.goalId??'',150);
 const tx=t=>base(t)&&date(t.date)&&['planned','done'].includes(t.status);
 const rule=r=>base(r)&&id(r.group)&&m(r.start)&&(!r.end||m(r.end)&&r.end>=r.start)&&Number.isInteger(r.day)&&r.day>=1&&r.day<=31;
 const arr=(x,f)=>Array.isArray(x)&&x.length<100000&&x.every(f), time=t=>txt(t,5)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
 return !!(s&&(!s.bank||(typeof validateBankBackup==='function'&&validateBankBackup(s.bank)))&&(!s.categories||arr(s.categories,c=>c&&type(c.type)&&safeCategoryName(c.name)&&validColor(c.color)&&(c.symbol===undefined||typeof c.symbol==="string"&&Object.hasOwn(categorySymbols,c.symbol))))&&(!s.pegYears||typeof s.pegYears==='object'&&!Array.isArray(s.pegYears)&&Object.entries(s.pegYears).every(([y,c])=>/^\d{4}$/.test(y)&&validPegConfig(c)))&&s.app===APP&&s.version===VERSION&&arr(s.transactions,tx)&&arr(s.rules,rule)&&s.overrides&&typeof s.overrides==='object'&&!Array.isArray(s.overrides)&&Object.keys(s.overrides).length<100000&&Object.entries(s.overrides).every(([k,v])=>txt(k,160)&&/\|\d{4}-\d{2}$/.test(k)&&(v===null||tx(v)))&&arr(s.goals,g=>g&&(!g.matchHistory||(date(g.matchHistory.date)&&amt(g.matchHistory.included)))&&(g.etfOrders===undefined||validOrders(g.etfOrders))&&id(g.id)&&txt(g.title,120)&&amt(g.target)&&amt(g.initial)&&(!g.snapshot||(amt(g.snapshot.amount)&&date(g.snapshot.date)))&&(!g.group||SAVING_GROUPS.some(x=>x.id===g.group)))&&arr(s.tasks,t=>t&&id(t.id)&&txt(t.title,120)&&txt(t.category,120)&&(!t.due||date(t.due))&&typeof t.done==='boolean')&&arr(s.events,e=>e&&id(e.id)&&txt(e.title,120)&&txt(e.category,120)&&date(e.date)&&time(e.start)&&time(e.end)&&e.end>e.start)&&s.limits&&typeof s.limits==='object'&&!Array.isArray(s.limits)&&Object.entries(s.limits).every(([k,v])=>txt(k,120)&&amt(v))&&typeof s.demo==='boolean')
}
const reserveRow=r=>/^virements? (?:pour )?(?:les )?depenses fixes?$/.test(String(r.category).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z]+/g,' ').trim());
function setupSavings(){
 dialog('Mes versements automatiques',field('Ligne de configuration','plan','text','','required autocomplete="off" style="font-size:16px"')+'<p class="hint">Date du relevé (AAAA-MM-JJ), soldes PEA et PEG, cumul personnel PEG annuel, abondement déjà inclus, mensualités PEA et PEG, puis transport et jour facultatifs. Sépare les valeurs par des espaces.</p>','Vérifier');
 onSubmit=fd=>{
  const [date,...values]=fd.get('plan').trim().split(/\s+/);
  if(!/^20\d\d-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date>today()||![6,8].includes(values.length)||values.some(v=>!/^\d{1,7}([.,]\d{1,2})?$/.test(v)))return err('Vérifie la date et les montants de la ligne.');
  const [pea,peg,prior,included,p,q,transport,day]=values.map(v=>cents(v.replace(',','.')));
  if(!p||!q||(values.length===8&&(!transport||day%100||day<100||day>3100)))return err('Vérifie les mensualités et le jour du transport.');
  const year=date.slice(0,4),m=monthOf(date),before=JSON.stringify(state);
  const items=[['trade-republic','PEA Trade Republic',pea,p,2,'PEA'],['la-poste','PEG La Poste',peg,q,31,'PEG']];
  if(transport)items.push(['','Abonnement transport',0,transport,day/100,'Transport']);
  const next=JSON.parse(before);
  let preview='<p>Soldes au '+h(date)+' · PEA '+money(pea)+' · PEG '+money(peg)+'</p><p>PEG · '+money(prior)+' versés cette année. Les '+money(included)+' d’abondement sont déjà inclus.</p>';
  const tracked=pegRows(m).filter(r=>r.date.startsWith(year)&&r.date<=date).reduce((s,r)=>s+r.amount,0);
  if(tracked>prior)return err('Les versements PEG déjà enregistrés dépassent le cumul indiqué.');
  next.pegYears={...next.pegYears,[year]:{...pegConfig(year),prior:prior-tracked}};
  for(const [group,title,amount,monthly,d,category] of items){
   const start=occurrenceDate(m,d)>date?m:monthShift(m,1);
   const goals=group?next.goals.filter(g=>goalGroup(g)===group):[];
   if(goals.length>1||goals[0]?.snapshot?.date>date)return err('Plusieurs comptes ou un relevé plus récent pour '+title+'. Vérifie tes comptes.');
   let goal=goals[0];
   if(group){
    if(!goal){goal={id:uid(),title,group,target:0,initial:0};next.goals.push(goal)}
    else preview+='<p>Relevé remplacé pour '+h(goal.title)+'</p>';
    goal.snapshot={amount,date};goal.flowing=true;
    if(category==='PEG')goal.matchHistory={date,included};
   }
   const goalId=goal?.id||'',type=group?'saving':'expense';
   if(next.rules.some(r=>(!r.end||r.end>=start)&&((goalId&&r.goalId===goalId)||(r.type===type&&r.category===category&&r.amount===monthly))))return err('Récurrence existante pour '+title+'. Vérifie-la avant de continuer.');
   if(next.transactions.some(t=>t.date>=occurrenceDate(start,d)&&!reserveRow(t)&&t.amount===monthly&&((goalId&&t.goalId===goalId)||(t.type===type&&t.category===category))))return err('Une opération existe déjà pour '+title+'. Vérifie la date de départ.');
   const rule={id:uid(),group:uid(),start,end:'',day:d,type,title,category,goalId,amount:monthly,note:'',scheduled:true};
   next.rules.push(rule);
   preview+='<p><strong>'+h(title)+' · '+money(monthly)+'</strong><br>Dès le '+occurrenceDate(start,d)+' puis '+(d===31?'en fin de mois':'le '+d+' de chaque mois')+'</p>';
  }
  dialog('Vérifier mes versements',preview+'<p class="hint">Simulation dans Joy uniquement. Les montants sont estimés à échéance. Associe les débits bancaires proposés pour les confirmer. Vérifie les opérations déjà saisies.</p>','Activer');
  onSubmit=()=>{if(before!==JSON.stringify(state)||!validBackup(next))return err('Données modifiées ou invalides. Rouvre la configuration.');state=next;$('#dialog').close();save('Versements programmés dans Joy')};
 };
}
let reminderSeen='';
function monthlyTradeReminder(){
 if(!vaultIsOpen()||state.demo||document.visibilityState==='hidden'||$('#dialog').open)return;
 const date=today(),period=monthOf(date),key='joy-monthly-prompt-v1';
 if(date.slice(8)<'02'||reminderSeen===period)return;
 try{if(localStorage.getItem(key)===period)return}catch{}
 const goal=state.goals.find(g=>goalGroup(g)==='trade-republic'&&
  !(g.etfOrders||[]).some(order=>monthOf(order.date)===period)&&
  getRows(period).some(r=>r.goalId===g.id&&r.type==='saving'&&!reserveRow(r)&&r.recurring&&r.date<=date));
 if(!goal)return;
 dialog('Ton achat Trade Republic','<p><strong>'+h(monthName(period))+' · '+h(goal.title)+'</strong></p><p>Ton achat MSCI World Swap a été exécuté ? Renseigne le montant investi et le prix par part ou la quantité achetée.</p><p class="hint">Si tu attends encore l’avis, retrouve la saisie dans Épargne → MSCI World Swap. Aucun nouveau débit ne sera ajouté.</p>','Saisir l’achat');
 const dismiss=$('#dialog .dialog-footer [data-action="close"]');
 if(dismiss)dismiss.textContent='Plus tard';
 onSubmit=()=>{const current=state.goals.find(g=>g.id===goal.id);$('#dialog').close();if(current)tradeEdit(current)};
 reminderSeen=period;
 try{localStorage.setItem(key,period)}catch{}
}
function tradeLog(g){
 const orders=g.etfOrders||[];
 const list=orders.map((o,i)=>'<p>'+h(o.date)+' · '+money(o.amount)+' à '+o.price.toLocaleString('fr-FR',{maximumFractionDigits:8})+' € / part<br><strong>≈ '+(o.amount/100/o.price).toLocaleString('fr-FR',{maximumFractionDigits:8})+' parts</strong> '+button('Modifier','trade-edit','secondary small','data-id="'+h(g.id)+'" data-order="'+i+'"')+'</p>').join('');
 return '<details><summary>MSCI World Swap · achats renseignés ('+orders.length+')</summary><p class="hint">Quantité théorique cumulée · '+orders.reduce((a,o)=>a+o.amount/100/o.price,0).toLocaleString('fr-FR',{maximumFractionDigits:8})+' parts. Hors ventes.</p>'+list+button('Saisir un achat','trade-edit','secondary small','data-id="'+h(g.id)+'"')+'</details>';
}
function tradeEdit(g,index){
 if(!g)return;
 const orders=g.etfOrders||[],o=orders[index];
 dialog('Achat MSCI World Swap',field('Date d’exécution','date','date',o?.date||today(),'required max="'+today()+'"')+field('Montant investi hors frais (€)','amount','number',o?o.amount/100:'','required step="0.01" min="0.01"')+field('Prix d’exécution par part (€)','price','number',o?.price||'','step="any" min="0.00000001"')+field('Ou quantité exécutée si le prix est inconnu','units','number','','step="any" min="0.00000001"')+'<p class="hint">Recopie l’avis Trade Republic. Ce calcul ne débite pas le budget une seconde fois.</p>'+(o?'<label><input type="checkbox" name="remove"> Retirer cet achat du suivi</label>':''));
 onSubmit=fd=>{
  const entry={date:fd.get('date'),amount:cents(fd.get('amount')),price:Number(fd.get('price'))};
  if(fd.get('units')){
   if(entry.price)return err('Indique soit le prix, soit le nombre de parts.');
   entry.price=entry.amount/100/Number(fd.get('units'));
  }
  const copy=orders.slice();
  if(fd.get('remove'))copy.splice(index,1);else if(o)copy[index]=entry;else copy.push(entry);
  if(!validOrders(copy)||entry.date>today()||new Set(copy.map(v=>JSON.stringify(v))).size!==copy.length)return err('Achat invalide ou déjà enregistré.');
  g.etfOrders=copy;$('#dialog').close();save('Suivi des parts actualisé');
 };
}
function validOrders(a){return Array.isArray(a)&&a.length<=10000&&a.every(o=>o&&typeof o.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(o.date)&&Number.isSafeInteger(o.amount)&&o.amount>0&&o.amount<=1e12&&Number.isFinite(o.price)&&o.price>=1e-8&&o.price<=1e9)}

function getRows(m){
 const manual=state.transactions.filter(t=>monthOf(t.date)===m).map(t=>({...t,recurring:false}));
 const rules=state.rules.filter(r=>r.start<=m&&(!r.end||r.end>=m));
 const groups=new Set();
 for(const r of rules){
  if(groups.has(r.group))continue;groups.add(r.group);
  const k=r.group+'|'+m;
  if(Object.hasOwn(state.overrides,k)&&state.overrides[k]===null)continue;
  const over=state.overrides[k];
  const due=occurrenceDate(m,r.day),estimated=!!r.scheduled&&!over&&due<=today();
  manual.push({...r,date:due,status:estimated?'done':'planned',...over,estimated,id:k,group:r.group,recurring:true});
 }
 return manual.sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title,'fr'));
}
function totals(rows,actual=false){let out={income:0,expense:0,saving:0};for(const r of rows)if(!reserveRow(r)&&(!actual||r.status==='done'))out[r.type]+=r.amount;return {...out,left:out.income-out.expense-out.saving}}
function getRule(group,m){return state.rules.find(r=>r.group===group&&r.start<=m&&(!r.end||r.end>=m))}
function stopRule(group,from){state.rules=state.rules.flatMap(r=>r.group!==group?[r]:r.start>=from?[]:(!r.end||r.end>=from)?[{...r,end:monthShift(from,-1)}]:[r])}
function saveOccurrence(row,next,scope){let m=monthOf(row.date);
 if(!row.recurring){state.transactions=state.transactions.map(t=>t.id===row.id?next:t);return}
 if(scope==='future'){
  const {bankId,bankSource,bankMerchant,...ruleData}=next;stopRule(row.group,m);state.rules.push({...ruleData,id:uid(),group:row.group,start:m,end:'',day:Number(next.date.slice(8))});
  // Preserve status and other individual overrides in future months; update current occurrence.
 }
 state.overrides[row.group+'|'+m]={...next,id:row.group+'|'+m,date:occurrenceDate(m,Number(next.date.slice(8)))};
}
function activeRules(m){return state.rules.filter(r=>!r.end||r.end>=m).sort((a,b)=>a.start.localeCompare(b.start)||a.title.localeCompare(b.title,'fr'))}
function allMonths(until){let months=new Set(state.transactions.map(t=>monthOf(t.date)).filter(m=>m<=until));for(const r of state.rules){let m=r.start;let end=r.end&&r.end<until?r.end:until;for(let i=0;m<=end&&i<1200;i++,m=monthShift(m,1))months.add(m)}return [...months].sort()}
function goalBalance(id,until=month){const g=state.goals.find(x=>x.id===id);if(!g)return 0;if(g.snapshot&&monthOf(g.snapshot.date)<=until){
 if(!g.flowing)return g.snapshot.amount;
 const deposits=allMonths(until).flatMap(getRows).filter(r=>!reserveRow(r)&&r.goalId===id&&r.type==='saving'&&r.status==='done'&&r.date>g.snapshot.date).reduce((s,r)=>s+r.amount,0);
 return g.snapshot.amount+deposits+(goalGroup(g)==='la-poste'?(pegBreakdown(until,g.snapshot.date).byGoal[id]||0):0);
 }return g.initial+allMonths(until).reduce((a,m)=>a+getRows(m).filter(r=>!reserveRow(r)&&r.type==='saving'&&r.status==='done'&&r.goalId===id).reduce((sum,r)=>sum+r.amount,0),0)+(goalGroup(g)==='la-poste'?(pegBreakdown(until).byGoal[id]||0):0)}
// Consistent, original line-icon set, completely offline.
const iconPaths={
 wallet:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 9h18"/><path d="M15 14h3"/>',
 piggy:'<path d="M19 11a5 5 0 0 0-3-4l-1-3-3 2H9a6 6 0 0 0-6 6v3h3l1 3h3l1-2h3l1 2h3l1-4h2v-3z"/><path d="M8 9h3"/><path d="M16 10h.01"/><path d="M3 11H2"/>',
 tasks:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m6 11 2 2 4-4"/><path d="M14 10h4M14 14h4"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4M17 3v4M3 10h18"/><path d="M8 14h2M14 14h2M8 17h2"/>',
 settings:'<path d="m10 3-.8 2.4-2.2 1L4.6 6l-2 3.5 1.7 1.8v2.4L2.6 15.5l2 3.5 2.4-.5 2.2 1L10 22h4l.8-2.5 2.2-1 2.4.5 2-3.5-1.7-1.8v-2.4l1.7-1.8-2-3.5-2.4.4-2.2-1L14 3z"/><circle cx="12" cy="12.5" r="3"/>',
 chart:'<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-7"/><path d="M16 7h4v4"/>',
 briefcase:'<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M8 7V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M3 12c4 3 14 3 18 0M12 12v3"/>'
};
function icon(name){return '<svg class="nav-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(iconPaths[name]||'')+'</svg>'}
const navItems=[['budget','wallet','Budget'],['savings','piggy','Épargne'],['tasks','tasks','To-do'],['planner','calendar','Planning']];
function navRender(){
 $('#desktop-nav').innerHTML=navItems.map(([p,i,l])=>'<button class="nav-button '+(page===p?'active':'')+'" data-action="nav" data-page="'+p+'" '+(page===p?'aria-current="page"':'')+'>'+icon(i)+'<span>'+l+'</span></button>').join('');
 $('#mobile-nav').innerHTML=navItems.map(([p,i,l])=>'<button class="'+(page===p?'active':'')+'" data-action="nav" data-page="'+p+'" '+(page===p?'aria-current="page"':'')+'>'+icon(i)+'<span>'+l+'</span></button>').join('');
 let settings=$('#settings-button');settings.innerHTML=icon('settings');settings.classList.toggle('active',page==='settings');if(page==='settings')settings.setAttribute('aria-current','page');else settings.removeAttribute('aria-current');
}
function monthPicker(){return '<div class="month-picker"><button class="icon-btn" data-action="prev" aria-label="Mois précédent">‹</button><span>'+h(monthName(month))+'</span><button class="icon-btn" data-action="next" aria-label="Mois suivant">›</button></div>'}
function header(title,desc,tools='',eyebrow=''){return '<header class="header"><div>'+(eyebrow?'<div class="eyebrow">'+h(eyebrow)+'</div>':'')+'<h1>'+h(title)+'</h1><p>'+h(desc)+'</p></div><div class="header-tools">'+tools+'</div></header>'}
function button(label,action,style='secondary',extra=''){return '<button class="btn '+style+'" data-action="'+action+'" '+extra+'>'+h(label)+'</button>'}
function empty(title,desc,action='',buttonLabel=''){return '<div class="empty"><strong>'+h(title)+'</strong><span>'+h(desc)+'</span>'+(action?button(buttonLabel,action,'secondary small'):'')+'</div>'}
function kpi(label,icon,val,real,cls){return '<div class="card kpi"><div class="kpi-top"><span class="indicator '+cls+'">'+icon+'</span>'+label+'</div><div class="amount">'+money(val)+'</div><small>'+money(real)+' réalisé'+(label==='Dépenses'?'s':'')+'</small></div>'}
function summary(rows){
 const a=totals(rows),b=totals(rows,true);
 return '<div class="hero"><div><div class="description">Reste à vivre prévisionnel</div><div class="big" '+(a.left<0?'style="color:#ffb5bb"':'')+'>'+money(a.left)+'</div><div class="description" style="margin-top:7px">Après dépenses et épargne prévues</div></div><div class="hero-right"><div class="description">Solde réalisé du mois</div><strong '+(b.left<0?'style="color:#ffb5bb"':'')+'>'+money(b.left)+'</strong><div class="description" style="margin-top:4px">'+(rows.some(r=>r.estimated)?'Échéances estimées incluses':'Opérations confirmées')+'</div></div></div>'
 +'<div class="kpis">'+kpi('Revenus','↗',a.income,b.income,'green')+kpi('Dépenses','↘',a.expense,b.expense,'red')+kpi('Épargne','◇',a.saving,b.saving,'')+'</div>';
}
function budgetVisuals(rows){
 const a=totals(rows,true), groups=Object.create(null);rows.filter(r=>!reserveRow(r)&&r.type==='expense'&&r.status==='done').forEach(r=>groups[r.category]=(groups[r.category]||0)+r.amount);
 const cats=Object.entries(groups).sort((a,b)=>b[1]-a[1]);let start=0;const segments=cats.map(([n,v])=>{let color=categoryColor('expense',n),end=start+v/Math.max(a.expense,1)*100,seg=color+' '+start+'% '+end+'%';start=end;return seg});
 const ring='<div class="spending-ring" style="background:'+(segments.length?'conic-gradient('+segments.join(',')+')':'#f1e8e7')+'"><div class="ring-inner"><small>Dépensé</small><strong>'+money(a.expense)+'</strong></div></div>';
 const legends=cats.map(([n,v])=>'<div class="spending-item"><span class="color-dot" style="background:'+categoryColor('expense',n)+'"></span><span>'+h(n)+'</span><strong>'+money(v)+'</strong></div>').join('');
 const limits=Object.entries(state.limits).filter(([_,v])=>v>0);const budgetRows=[...new Set([...limits.map(([n])=>n),...cats.map(([n])=>n)])].map(n=>{let val=groups[n]||0,limit=Object.hasOwn(state.limits,n)?state.limits[n]:0,max=limit||Math.max(a.expense,1),over=limit&&val>limit;return '<div class="budget-bucket"><div class="category-row"><div class="category-name"><span class="color-dot" style="background:'+categoryColor('expense',n)+'"></span><strong>'+h(n)+'</strong></div><span class="amount-small '+(over?'negative':'')+'">'+money(val)+(limit?' / '+money(limit):'')+'</span></div><div class="progress-track"><div style="width:'+Math.min(100,val/max*100)+'%;background:'+(over?'#b3414b':categoryColor('expense',n))+'"></div></div>'+(limit?'<small class="'+(over?'negative':'')+'">'+(over?'Dépassé de '+money(val-limit):money(limit-val)+' restant')+'</small>':'')+'</div>'}).join('');
 return '<div class="content-grid modern-grid"><section class="card"><div class="card-head"><div><h2>Mes dépenses</h2><p>Par catégorie · opérations réalisées</p></div>'+button('Catégories','categories','secondary small')+'</div><div class="spending-layout">'+ring+'<div class="spending-list">'+(legends||'<p class="hint">Tes dépenses apparaîtront ici.</p>')+'</div></div></section><section class="card"><div class="card-head"><div><h2>Mes budgets</h2><p>Montants réalisés ce mois-ci</p></div>'+button('Plafonds','limits','secondary small')+'</div>'+(budgetRows||empty('Aucun budget fixé','Crée des plafonds pour suivre tes dépenses.','limits','Définir un budget'))+'</section></div>';
}
function txAmount(t){return (t.type==='income'?'+':'−')+money(t.amount)}
function txTable(rows){
 let shown=rows.filter(r=>(filter==='all'||filter===r.type||filter===r.status)&&(r.title+' '+r.category+' '+r.note).toLowerCase().includes(search.toLowerCase()));
 const badges=new Map(Object.keys(types).flatMap(type=>categoryEntries(type).map(c=>[type+'|'+c.name,categoryBadge(c)])));
 let filters=[['all','Toutes'],['income','Revenus'],['expense','Dépenses'],['saving','Épargne'],['planned','À confirmer']];
 return '<section class="card table-card"><div class="card-head"><div><h2>Mes opérations</h2><p>'+rows.length+' opération'+(rows.length===1?'':'s')+' ce mois-ci</p></div>'+button('+ Ajouter','add','secondary small')+'</div><div class="filter-bar">'+filters.map(([v,l])=>'<button class="chip '+(filter===v?'active':'')+'" data-action="filter" data-value="'+v+'">'+l+'</button>').join('')+'<input class="filter-search" aria-label="Rechercher une opération" placeholder="Rechercher…" id="search" value="'+h(search)+'"></div>'
 +(shown.length?'<div class="table-wrap"><table><thead><tr><th>Libellé</th><th>Date</th><th>Montant</th><th>Statut</th><th></th></tr></thead><tbody>'+shown.map(r=>'<tr><td><span style="display:flex;align-items:center;gap:12px;line-height:1.4">'+(badges.get(r.type+'|'+r.category)||'')+'<span style="min-width:0;overflow-wrap:anywhere"><span class="tx-label">'+h(r.title)+'</span><span class="tx-sub">'+h(r.category)+(reserveRow(r)?' · Hors budget':'')+' · '+h(dateName(r.date))+(r.recurring?' · Mensuel':'')+(r.bankId?' · Banque':'')+(r.note?' · '+h(r.note):'')+'</span></span></span></td><td>'+h(dateName(r.date))+'</td><td class="amount-small '+(r.type==='income'?'positive':r.type==='saving'?'':'negative')+'">'+txAmount(r)+'</td><td><button class="pill '+(r.status==='done'?'done':'warn')+'" data-action="status" data-id="'+h(r.id)+'" title="Changer le statut">'+(r.estimated?'Estimé':r.status==='done'?'Réalisé':'Prévu')+'</button></td><td><div class="row-actions"><button data-action="status" data-id="'+h(r.id)+'" class="edit-symbol" aria-label="Changer le statut de '+h(r.title)+'">'+(r.status==='done'?'✓':'○')+'</button><button data-action="edit" data-id="'+h(r.id)+'" aria-label="Modifier '+h(r.title)+'"><span class="edit-label">Modifier</span><span class="edit-symbol">⋯</span></button></div></td></tr>').join('')+'</tbody></table></div>':'<div class="table-empty">'+empty(rows.length?'Aucun résultat':'Ton budget commence ici',rows.length?'Essaie un autre filtre.':'Ajoute tes revenus, ton loyer ou une première dépense.',rows.length?'':'add','Ajouter une opération')+'</div>')+'</section>'
}
function recurringView(){let rules=activeRules(month);return '<section class="card"><div class="card-head"><div><h2>Automatisations mensuelles</h2><p>Chaque règle crée une opération prévue à la date choisie.</p></div>'+button('+ Règle','add-rule','')+'</div><div class="section-list">'+(rules.length?rules.map(r=>'<div class="card rule-card"><div class="rule-info"><div class="rule-title">'+h(r.title)+'</div><p>'+h(types[r.type])+' · '+h(r.category)+' · le '+r.day+' de chaque mois</p><p>Depuis '+h(monthName(r.start))+(r.end?' · jusqu’à '+h(monthName(r.end)):'')+'</p></div><strong class="amount-small">'+money(r.amount)+'</strong><div class="row-actions"><button data-action="edit-rule" data-id="'+h(r.id)+'">Modifier</button><button data-action="stop-rule" data-id="'+h(r.id)+'">Arrêter</button></div></div>').join(''):empty('Pas encore de règle','Programme ton salaire, ton loyer ou un virement vers l’épargne.','add-rule','Créer une règle'))+'</div><p class="hint">Les opérations mensuelles sont prévues, pas confirmées. Tu peux modifier ou supprimer une occurrence sans changer les autres mois.</p></section>'}
function yearView(){const y=month.slice(0,4);let series=Array.from({length:12},(_,i)=>{let m=y+'-'+String(i+1).padStart(2,'0'); return {m,...totals(getRows(m),true)}});
 let sum=series.reduce((a,r)=>({income:a.income+r.income,expense:a.expense+r.expense,saving:a.saving+r.saving,left:a.left+r.left}),{income:0,expense:0,saving:0,left:0}), max=Math.max(1,...series.flatMap(r=>[r.income,r.expense+r.saving]));
 return '<div class="kpis">'+kpi('Revenus','↗',sum.income,sum.income,'green')+kpi('Dépenses','↘',sum.expense,sum.expense,'red')+kpi('Épargne','◇',sum.saving,sum.saving,'')+'</div><section class="card"><div class="card-head"><div><h2>Évolution '+y+'</h2><p>Les opérations réalisées uniquement</p></div><div class="row-actions"><button data-action="year-prev">‹ '+(Number(y)-1)+'</button><button data-action="year-next">'+(Number(y)+1)+' ›</button></div></div><div class="legend" style="margin-top:0"><div><span class="color-dot" style="background:#91b79d"></span>Revenus</div><div><span class="color-dot" style="background:#ce94ae"></span>Dépenses + épargne</div></div><div class="year-bars">'+series.map(r=>'<div class="year-bar" title="'+h(monthName(r.m)+' : '+money(r.income)+' / '+money(r.expense+r.saving))+'"><div class="bar-pair"><div style="height:'+r.income/max*100+'%;background:#91b79d"></div><div style="height:'+(r.expense+r.saving)/max*100+'%;background:#ce94ae"></div></div><span>'+h(monthName(r.m).slice(0,3))+'</span></div>').join('')+'</div><div class="table-wrap annual-table"><table><thead><tr><th>Mois</th><th>Revenus</th><th>Dépenses</th><th>Épargne</th><th>Solde</th></tr></thead><tbody>'+series.map(r=>'<tr><td><button class="text-btn" data-action="go-month" data-month="'+r.m+'">'+h(monthName(r.m))+'</button></td><td>'+money(r.income)+'</td><td>'+money(r.expense)+'</td><td>'+money(r.saving)+'</td><td class="'+(r.left<0?'negative':'positive')+'">'+money(r.left)+'</td></tr>').join('')+'</tbody></table></div></section>'}
function budgetPage(){let rows=getRows(month);return header('Mon budget','',monthPicker()+button('+ Opération','add',''))+(typeof bankCard==='function'?bankCard():'')+(state.demo?'<div class="notice"><span>Mode démonstration — montants fictifs. Commence à zéro quand tu es prête.</span>'+button('Vider la démo','clear-demo','secondary small')+'</div>':'')+'<div class="tabs">'+[['month','Vue mensuelle'],['categories','Catégories'],['rules','Récurrences'],['year','Bilan annuel']].map(([v,l])=>'<button class="tab '+(tab===v?'active':'')+'" data-action="tab" data-value="'+v+'">'+l+'</button>').join('')+'</div>'+(tab==='categories'?categoryPage():tab==='rules'?recurringView():tab==='year'?yearView():summary(rows)+(!rows.length&&!state.demo?'<div class="demo-row">Tu peux voir un exemple fictif avant de commencer. <button class="text-btn" data-action="demo">Voir un exemple</button></div>':'')+budgetVisuals(rows)+txTable(rows))}
function savingsPage(){
 const rows=getRows(month),a=totals(rows),b=totals(rows,true);
 const total=state.goals.reduce((sum,g)=>sum+goalBalance(g.id),0);
 const groups=SAVING_GROUPS.map(group=>{
  const accounts=state.goals.filter(g=>goalGroup(g)===group.id);
  const sum=accounts.reduce((v,g)=>v+goalBalance(g.id),0);
  const cards=accounts.map(g=>{
   const balance=goalBalance(g.id),target=g.target,actual=g.snapshot&&monthOf(g.snapshot.date)<=month;
   return '<div class="saving-account"><div class="account-heading"><h3>'+h(g.title)+'</h3><button class="text-btn" data-action="edit-goal" data-id="'+h(g.id)+'" aria-label="Modifier '+h(g.title)+'">Modifier</button></div><div class="account-balance">'+money(balance)+'</div>'
   +'<small class="source-label">'+(actual&&g.flowing?'Estimation depuis le '+h(g.snapshot.date):actual?'Solde saisi · '+h(dateName(g.snapshot.date)):goalGroup(g)==='la-poste'?'Solde estimé, abondement net inclus':'Solde calculé · virements réalisés')+'</small>'+(target?'<small>Objectif : '+money(target)+'</small><div class="progress-track"><div style="width:'+Math.min(100,balance/target*100)+'%"></div></div><small>'+Math.round(balance/target*100)+' % · '+(balance>=target?'Objectif atteint':money(target-balance)+' restant')+'</small>':'<small>Solde suivi, sans objectif fixé</small>')
   +(goalGroup(g)==='trade-republic'?tradeLog(g):'')+(g.matchHistory?'<p class="hint">Abondement déjà inclus au '+h(g.matchHistory.date)+' · '+money(g.matchHistory.included)+'</p>':'')
   +'<div class="account-actions">'+button('Actualiser','update-balance','secondary small','data-id="'+h(g.id)+'"')+button('+ Virement','goal-transfer','secondary small','data-id="'+h(g.id)+'"')+'</div></div>';
  }).join('');
  return '<section class="card saving-group"><div class="group-heading"><span class="group-icon">'+icon(group.icon)+'</span><div><h2>'+h(group.label)+'</h2><small>'+h(group.description)+'</small></div></div><div class="group-total-label">Solde suivi</div><div class="group-total">'+money(sum)+'</div>'+cards+(!accounts.length?'<p class="group-empty">Ajoute un compte ou un placement pour suivre ton épargne ici.</p>':'')+button('+ Ajouter un compte','add-goal','secondary small account-add','data-group="'+h(group.id)+'"')+'</section>';
 }).join('');
 const unassigned=rows.filter(r=>!reserveRow(r)&&r.type==='saving'&&(!r.goalId||!state.goals.some(g=>g.id===r.goalId))).reduce((sum,r)=>sum+r.amount,0);
 return header('Mon épargne','',monthPicker()+button('+ Compte','add-goal',''))
  +'<section class="card savings-note"><h2>Versements automatiques</h2>'+(state.goals.some(g=>g.flowing)?'<p>PEA et PEG · échéances estimées jusqu’à confirmation bancaire. Gère les montants dans Budget → Récurrences.</p>':button('Configurer PEA et PEG','setup-savings',''))+'<p class="hint">Classe les allers et retours de ta réserve en « Virement dépenses fixes » pour les exclure du budget.</p></section>'
  +'<div class="kpis"><div class="card kpi"><div class="kpi-top"><span class="indicator">◇</span>Prévu ce mois-ci</div><div class="amount">'+money(a.saving)+'</div></div><div class="card kpi"><div class="kpi-top"><span class="indicator green">✓</span>Épargne à date</div><div class="amount">'+money(b.saving)+'</div></div><div class="card kpi"><div class="kpi-top"><span class="indicator green">↑</span>Total suivi</div><div class="amount">'+money(total)+'</div></div></div><div class="saving-groups">'+groups+'</div>'
  +(unassigned?'<div class="notice savings-note"><span>'+money(unassigned)+' de virements ce mois-ci ne sont associés à aucun compte. Pour les catégoriser, modifie ces opérations dans le budget et sélectionne le compte associé.</span>'+button('Voir le budget','nav','secondary small','data-page="budget"')+'</div>':'')
  +pegPanel()+(typeof bankBalancesCard==='function'?bankBalancesCard():'')
  +'<p class="hint savings-note">Pour les plans automatiques, seuls les versements et abondements nets estimés après le relevé sont ajoutés. Sans relevé, le solde est estimé à partir du départ et des virements réalisés (abondement estimé pour le PEG). Les intérêts et variations de marché ne sont pas calculés. Les soldes bancaires synchronisés restent séparés du total manuel.</p>';
}
function tasksPage(){let tasks=state.tasks.filter(t=>taskFilter==='all'||(taskFilter==='done'?t.done:!t.done)).sort((a,b)=>Number(a.done)-Number(b.done)||(a.due||'9999').localeCompare(b.due||'9999'));
 return header('Ma to-do list','Tout ce que je ne veux pas oublier.',button('+ Nouvelle tâche','add-task',''))+'<div class="tabs">'+[['all','Toutes'],['open','À faire'],['done','Terminées']].map(([v,l])=>'<button class="tab '+(taskFilter===v?'active':'')+'" data-action="task-filter" data-value="'+v+'">'+l+'</button>').join('')+'</div><section class="card"><div class="card-head"><h2>Mes tâches</h2><small>'+state.tasks.filter(t=>t.done).length+' / '+state.tasks.length+' terminées</small></div>'+(tasks.length?tasks.map(t=>'<div class="task-row '+(t.done?'done':'')+'"><input type="checkbox" aria-label="Terminer '+h(t.title)+'" data-task="'+h(t.id)+'" '+(t.done?'checked':'')+'><div class="task-text"><strong>'+h(t.title)+'</strong><small>'+h(t.category)+(t.due?' · '+h(dateName(t.due)):'')+'</small></div><button class="text-btn" data-action="edit-task" data-id="'+h(t.id)+'">Modifier</button></div>').join(''):empty('Aucune tâche ici','Ajoute une tâche et une échéance si tu le souhaites.','add-task','Ajouter une tâche'))+'</section>';
}
const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
function plannerPage(){const events=state.events.filter(e=>e.date===planDate).sort((a,b)=>a.start.localeCompare(b.start));let hourStart=Math.min(6,...events.map(e=>Math.floor(mins(e.start)/60))),hourEnd=Math.max(23,...events.map(e=>Math.ceil(mins(e.end)/60)));let n=hourEnd-hourStart, hours=Array.from({length:n},(_,i)=>String(hourStart+i).padStart(2,'0')+':00');let tools='<div class="month-picker"><button class="icon-btn" data-action="day-prev" aria-label="Jour précédent">‹</button><input type="date" id="plan-date" aria-label="Date du planning" value="'+h(planDate)+'" style="border:0;background:white;max-width:122px"><button class="icon-btn" data-action="day-next" aria-label="Jour suivant">›</button></div>'+button('+ Bloc','add-event','');
 return header('Mon planning',fullDate(planDate),tools)+'<section class="card"><div class="card-head"><h2>Ma journée</h2><small>'+events.length+' bloc'+(events.length===1?'':'s')+'</small></div><div class="planner"><div class="hours">'+hours.map(t=>'<div>'+t+'</div>').join('')+'</div><div class="hour-lines">'+hours.map(()=>'<div class="hour-line"></div>').join('')+'<div class="event-area">'+events.map(e=>{let top=(mins(e.start)-hourStart*60)*.8, height=(mins(e.end)-mins(e.start))*.8;return '<button class="event-block" style="top:'+top+'px;height:'+Math.max(24,height-3)+'px" data-action="edit-event" data-id="'+h(e.id)+'" title="'+h(e.title+' · '+e.start+'–'+e.end)+'"><strong>'+h(e.title)+'</strong>'+h(e.start+' – '+e.end+' · '+e.category)+'</button>'}).join('')+'</div></div></div></section>';
}
function settingsPage(){return header('Mes réglages','Tes données t’appartiennent.',(typeof bankInit==='function'?button('Me déconnecter','bank-lock','secondary'):''))+'<div class="settings-grid">'+(typeof cloudSettings==='function'?cloudSettings():'')+'<section class="card"><h2>Sauvegarde complète</h2><p>Exporte une sauvegarde JSON chiffrée avec ta phrase secrète. Conserve-la dans un endroit privé.</p>'+button('Exporter une sauvegarde','export','')+'</section><section class="card"><h2>Restaurer une sauvegarde</h2><p>Importe un fichier JSON de Joy, chiffré ou ancien format. Le contenu actuel sera remplacé après confirmation.</p>'+button('Importer une sauvegarde','import','secondary')+'</section><section class="card"><h2>Exporter le budget</h2><p>Ouvre tes opérations du mois sélectionné dans un tableur. Les montants sont en euros, avec leur statut réel ou prévu.</p>'+button('Exporter CSV (non chiffré)','export-csv','secondary')+'</section><section class="card"><h2>Installation</h2><p>Sur iPhone : ouvre le site dans Safari, touche Partager puis Sur l’écran d’accueil. Sur ordinateur : utilise l’option d’installation de ton navigateur, si disponible.</p><small>Active la synchronisation chiffrée dans les réglages pour partager tes données entre appareils. '+(typeof bankInit==='function'?'La connexion bancaire utilise ton espace privé.':'La connexion bancaire est en cours de validation dans un espace privé distinct.')+' Le coffre chiffre les données locales et les nouvelles sauvegardes JSON. Les exports CSV restent en clair.</small></section><section class="card"><h2>Mes repas et courses</h2><p>Chef, ton espace indépendant pour les recettes, les courses et les repas de la semaine.</p><a class="btn secondary" href="https://mgibouin.github.io/mon-organisation-/chef/" target="_blank" rel="noopener noreferrer">Ouvrir Chef →</a></section><section class="card"><h2>Réinitialiser</h2><p>Supprime toutes les informations locales. Exporte d’abord une sauvegarde si tu veux les conserver.</p>'+button('Tout effacer','reset','danger')+'</section></div>'}
function render(){if(vault&&!vaultIsOpen())return;navRender();let content=page==='budget'?budgetPage():page==='savings'?savingsPage():page==='tasks'?tasksPage():page==='planner'?plannerPage():settingsPage();$('#main').innerHTML=(!storageOK?'<div class="notice">Le stockage local est indisponible. Exporte tes données avant de fermer l’application.</div>':'')+content;}
function dialog(title,content,submit='Enregistrer',deleteAction='',deleteId=''){if(vault&&!vaultIsOpen())return;let d=$('#dialog');if(d.open)d.close();d.innerHTML='<form id="dialog-form"><div class="dialog-head"><h2>'+h(title)+'</h2><button type="button" class="icon-btn" data-action="close" aria-label="Fermer">×</button></div><div class="dialog-content">'+content+'<div class="form-error" id="form-error" role="alert"></div></div><div class="dialog-footer">'+(deleteAction?'<button type="button" class="btn secondary delete" data-action="'+deleteAction+'" data-id="'+h(deleteId)+'">Supprimer</button>':'')+'<button type="button" class="btn secondary" data-action="close">Annuler</button><button class="btn" type="submit">'+h(submit)+'</button></div></form>';d.showModal()}
function field(label,name,type,value='',extra=''){return '<div class="field"><label for="f-'+name+'">'+h(label)+'</label><input id="f-'+name+'" name="'+name+'" type="'+type+'" value="'+h(value)+'" '+extra+'></div>'}
function select(label,name,options,selected){return '<div class="field"><label for="f-'+name+'">'+h(label)+'</label><select id="f-'+name+'" name="'+name+'">'+options.map(([v,l])=>'<option value="'+h(v)+'" '+(selected===v?'selected':'')+'>'+h(l)+'</option>').join('')+'</select></div>'}
function categoryOptions(type){return categoryEntries(type).map(c=>c.name)}
let onSubmit=null;
const err=msg=>{const el=$('#form-error');if(el)el.textContent=msg;return false};
function chooseCategory(type){let list=$('#categories');if(list)list.innerHTML=categoryOptions(type).map(v=>'<option value="'+h(v)+'"></option>').join('');let goal=$('#goal-field');if(goal)goal.hidden=type!=='saving'}
function openTransaction(row=null,opts={}){
 let type=opts.type||row?.type||'expense', date=row?.date|| (month===currentMonth()?today():month+'-01'), goalId=opts.goalId||row?.goalId||'';
 if(opts.rule&&row?.start)date=occurrenceDate(row.start>month?row.start:month,row.day);
 let rec=opts.rule||row?.recurring;
 let title=opts.rule?(row?'Modifier la règle':'Nouvelle règle mensuelle'):(row?'Modifier l’opération':'Nouvelle opération');
 let content=select('Type','type',Object.entries(types),type)+field('Libellé','title','text',row?.title||'','required maxlength="120" placeholder="Ex. Salaire, courses, loyer"')+'<div class="field-grid">'+field('Montant (€)','amount','number',row?row.amount/100:'','required min="0.01" max="10000000000" step="0.01" inputmode="decimal"')+field(rec?'Date / jour mensuel':'Date','date','date',date,'required min="1900-01-01" max="2199-12-31" '+(row?.recurring&&!opts.rule?'readonly':''))+'</div><div class="field"><label for="f-category">Catégorie (modifiable)</label><input list="categories" name="category" id="f-category" value="'+h(row?.category|| (goalId?state.goals.find(g=>g.id===goalId)?.title||'':'') )+'" required maxlength="120" placeholder="Ex. Courses"><datalist id="categories"></datalist></div><div id="goal-field" '+(type!=='saving'?'hidden':'')+'>'+select('Compte d’épargne associé','goalId',[['','Aucun compte'],...state.goals.map(g=>[g.id,groupName(g)+' · '+g.title])],goalId)+'</div>'+(!opts.rule?select('Statut','status',[['done','Réalisé'],['planned','Prévu']],row?.status||'done'):'')+field('Note (facultative)','note','text',row?.note||'','maxlength="500"');
 if(!row&&!opts.rule)content+='<label class="checkline"><input type="checkbox" name="repeat"><span>Répéter tous les mois<small>Les occurrences futures seront prévues jusqu’à confirmation.</small></span></label>';
 if(row?.recurring&&!opts.rule)content+='<div class="label">Appliquer les modifications</div><div class="choice"><label><input type="radio" name="scope" value="one" checked> Ce mois uniquement</label><label><input type="radio" name="scope" value="future"> Ce mois et les suivants</label></div>';
 if(opts.rule&&row)content+='<p class="hint">Les changements prennent effet à la date choisie, sans modifier les mois précédents.</p>';
 dialog(title,content,'Enregistrer',row&&!opts.rule?'delete-tx':'',row?.id||'');chooseCategory(type);
 onSubmit=fd=>{
  let t={id:row&&!row.recurring&&!opts.rule?row.id:uid(),type:fd.get('type'),title:fd.get('title').trim(),amount:cents(fd.get('amount')),date:fd.get('date'),category:fd.get('category').trim(),note:fd.get('note').trim(),goalId:fd.get('type')==='saving'?fd.get('goalId')||'':'',status:opts.rule?'planned':fd.get('status')};
  if(!t.title||!safeCategoryName(t.category)||!Number.isSafeInteger(t.amount)||t.amount<=0||!t.date)return err('Renseigne tous les champs requis.');
   if(row?.scheduled)t.scheduled=true;
   if(row&&typeof bankLearn==='function')bankLearn(row,t);
  let m=monthOf(t.date);
  if(opts.rule){
   if(row&&m<row.start)return err('La date ne peut pas précéder le début de la règle.');
   let group=row?.group||uid();if(row)stopRule(group,m);
   state.rules.push({...t,id:uid(),group,start:m,end:'',day:Number(t.date.slice(8))});
   month=m;page='budget';tab='rules';
  } else if(row){saveOccurrence(row,t,fd.get('scope')||'one');month=m;}
  else if(fd.get('repeat')){let group=uid();state.rules.push({...t,id:uid(),group,start:m,end:'',day:Number(t.date.slice(8))});state.overrides[group+'|'+m]={...t,id:group+'|'+m};month=m}
  else {state.transactions.push(t);month=m}
  $('#dialog').close();save('Opération enregistrée');return true;
 }
}
function confirmDelete(row){let recurring=row.recurring;dialog('Supprimer l’opération','<p>Supprimer « '+h(row.title)+' » ?</p>'+(recurring?'<div class="choice"><label><input type="radio" name="scope" value="one" checked> Ce mois uniquement</label><label><input type="radio" name="scope" value="future"> Ce mois et les suivants</label></div>':''),'Supprimer');onSubmit=fd=>{if(recurring){if(fd.get('scope')==='future')stopRule(row.group,monthOf(row.date));else state.overrides[row.id]=null;}else state.transactions=state.transactions.filter(t=>t.id!==row.id);$('#dialog').close();save('Opération supprimée')}}
function openLimits(){let names=[...new Set([...categoryOptions('expense'),...Object.keys(state.limits),...getRows(month).filter(r=>r.type==='expense').map(r=>r.category)])];dialog('Budgets par catégorie','<p class="muted" style="margin-bottom:14px">Fixe un montant maximum par mois. Par exemple, 250 € pour les courses. L’application compare tes dépenses à ce montant ; aucun argent n’est déplacé. Laisse vide pour ne pas fixer de limite.</p>'+names.map((n,i)=>field(n,'limit-'+i,'number',state.limits[n]?state.limits[n]/100:'','min="0" max="10000000000" step="0.01" inputmode="decimal"')).join(''));onSubmit=fd=>{state.limits=Object.fromEntries(names.map((name,i)=>[name,cents(fd.get('limit-'+i)||0)]).filter(([n,v])=>v>0));$('#dialog').close();save('Budgets enregistrés')}}
function openGoal(g=null,preferredGroup='personal'){
 const group=g?goalGroup(g):preferredGroup;
 dialog(g?'Modifier le compte':'Nouveau compte d’épargne',select('Catégorie','group',SAVING_GROUPS.map(x=>[x.id,x.label]),group)
 +field('Nom du compte / placement','title','text',g?.title||'','required maxlength="120" placeholder="Ex. PEA, PEG, Livret A"')
 +field('Solde de départ (€)','initial','number',g?g.initial/100:0,'required min="0" max="10000000000" step="0.01" inputmode="decimal"')
 +field('Objectif (€) — facultatif','target','number',g?.target?g.target/100:'','min="0" max="10000000000" step="0.01" inputmode="decimal"')
 +'<p class="hint">Le solde de départ ne doit pas inclure les virements que tu as déjà enregistrés dans Joy. Tu n’as pas besoin de fixer un objectif pour suivre un compte.</p>','Enregistrer',g?'delete-goal':'',g?.id||'');
 onSubmit=fd=>{
  let next={...g,id:g?.id||uid(),title:fd.get('title').trim(),group:fd.get('group'),target:cents(fd.get('target')||0),initial:cents(fd.get('initial'))};
  if(!next.title||next.target<0||next.initial<0||!SAVING_GROUPS.some(x=>x.id===next.group))return err('Vérifie les informations du compte.');
  state.goals=g?state.goals.map(x=>x.id===g.id?next:x):[...state.goals,next];$('#dialog').close();save('Compte d’épargne enregistré')
 };
}
function openTask(t=null){dialog(t?'Modifier la tâche':'Nouvelle tâche',field('Tâche','title','text',t?.title||'','required maxlength="120"')+field('Catégorie','category','text',t?.category||'Personnel','required maxlength="120" list="task-categories"')+'<datalist id="task-categories"><option>Personnel</option><option>École</option><option>Alternance</option><option>Maison</option></datalist>'+field('Échéance','due','date',t?.due||''),'Enregistrer',t?'delete-task':'',t?.id||'');onSubmit=fd=>{let next={id:t?.id||uid(),title:fd.get('title').trim(),category:fd.get('category').trim(),due:fd.get('due'),done:t?.done||false};if(!next.title)return err('Saisis une tâche.');state.tasks=t?state.tasks.map(x=>x.id===t.id?next:x):[...state.tasks,next];$('#dialog').close();save('Tâche enregistrée')}}
function openEvent(e=null){dialog(e?'Modifier le bloc':'Nouveau bloc horaire',field('Activité','title','text',e?.title||'','required maxlength="120"')+field('Module','category','text',e?.category||'Personnel','required maxlength="120" list="event-categories"')+'<datalist id="event-categories"><option>Personnel</option><option>École</option><option>Alternance</option><option>Sport</option></datalist>'+field('Date','date','date',e?.date||planDate,'required')+'<div class="field-grid">'+field('Début','start','time',e?.start||'09:00','required')+field('Fin','end','time',e?.end||'10:00','required')+'</div>','Enregistrer',e?'delete-event':'',e?.id||'');onSubmit=fd=>{let next={id:e?.id||uid(),title:fd.get('title').trim(),category:fd.get('category').trim(),date:fd.get('date'),start:fd.get('start'),end:fd.get('end')};if(!next.title||next.end<=next.start)return err('La fin doit être après le début.');if(state.events.some(x=>x.id!==next.id&&x.date===next.date&&x.start<next.end&&x.end>next.start))return err('Ce bloc chevauche une autre activité.');state.events=e?state.events.map(x=>x.id===e.id?next:x):[...state.events,next];planDate=next.date;$('#dialog').close();save('Bloc enregistré')}}
function confirmAction(title,description,fn){dialog(title,'<p>'+h(description)+'</p>','Confirmer');onSubmit=()=>{$('#dialog').close();fn()}}
function sample(){if(state.transactions.length||state.rules.length||state.goals.length||state.tasks.length||state.events.length||Object.keys(state.limits).length||Object.keys(state.overrides).length||(state.categories||[]).length||Object.keys(state.pegYears||{}).length)return toast('La démonstration nécessite un carnet vide.',true);let m=month;function row(title,type,amount,category,day,status='done',goalId=''){return {id:uid(),title,type,amount:cents(amount),category,date:occurrenceDate(m,day),status,note:'',goalId}}function recurring(title,type,amount,category,day,status='done',goalId=''){let t=row(title,type,amount,category,day,status,goalId),group=uid();state.rules.push({...t,group,start:m,end:'',day});state.overrides[group+'|'+m]={...t,id:group+'|'+m}}
 let goal={id:uid(),title:'Épargne voyages',target:100000,initial:25000,group:'personal'};state.goals.push(goal);
 recurring('Salaire','income',1700,'Salaire',1);recurring('Loyer','expense',540,'Logement',3);recurring('Internet','expense',25,'Abonnements',5);recurring('Virement épargne','saving',150,'Épargne projets',8,'done',goal.id);recurring('Transport','expense',42,'Transport',15,'planned');
 state.transactions.push(row('Courses de la semaine','expense',64.8,'Courses',6),row('Café et déjeuner','expense',19.5,'Loisirs',8),row('Électricité','expense',57,'Logement',12,'planned'),row('Courses','expense',43.2,'Courses',13));state.limits={'Courses':24000,'Loisirs':12000,'Logement':65000};state.demo=true;
 save('Exemple fictif chargé');
}
function download(name,content,type){let blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
async function exportBackup(){
 if(!vaultIsOpen())return;
 try{const epoch=vaultEpoch,raw=await vault.backup(state);if(vaultIsOpen()&&epoch===vaultEpoch){download('joy-coffre-'+today()+'.json',raw,'application/json');toast('Sauvegarde chiffrée préparée')}}
 catch{toast('Sauvegarde chiffrée impossible.',true)}
}
function exportCSV(){if(!vaultIsOpen())return;if(!window.confirm('Le CSV contient tes données en clair. Il ne sera pas chiffré. Continuer ?'))return;let csvCell=v=>{let s=String(v??'');if(/^[\s\u0000-\u001f]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};let rows=getRows(month);let content='\uFEFF'+[['Date','Libellé','Type','Catégorie','Montant EUR','Statut','Récurrent','Note'],...rows.map(r=>[r.date,r.title,types[r.type],r.category,(r.amount/100).toFixed(2).replace('.',','),r.status==='done'?'Réalisé':'Prévu',r.recurring?'Oui':'Non',r.note])].map(r=>r.map(csvCell).join(';')).join('\r\n');download('budget-'+month+'.csv',content,'text/csv;charset=utf-8');toast('Export préparé')}
/* Catégories personnalisées et épargne — aucune donnée bancaire requise. */
function safeCategoryName(n){return typeof n==='string'&&n===n.trim()&&n.length>0&&n.length<=120&&!['__proto__','constructor','prototype'].includes(n)}
function validColor(c){return typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)}
const categorySymbols={
 wallet:'Portefeuille',briefcase:'Travail',home:'Logement',cart:'Courses',train:'Transport',calendar:'Abonnements',piggy:'Épargne',chart:'Placement',gift:'Cadeau',heart:'Santé',cup:'Café',food:'Restaurant',bag:'Shopping',sun:'Vacances',swap:'Virement',music:'Loisirs'
};
Object.assign(iconPaths,{
 home:'<path d="M3 10 12 3l9 7v9q0 2-2 2h-4v-7H9v7H5q-2 0-2-2Z"/>',
 cart:'<path d="M2 4h3l3 12h11l3-9H6M10 19v1m8-1v1"/>',
 train:'<rect x="5" y="2" width="14" height="16" rx="4"/><path d="M5 10h14M9 14h.1M15 14h.1M9 18l-3 4m9-4 3 4"/>',
 gift:'<path d="M3 8h18v5H3zM5 13v8h14v-8M12 8v13M12 8C1 8 8-4 12 8c4-12 11 0 0 0Z"/>',
 heart:'<path d="M12 21C-8 8 8-2 12 7c4-9 20 1 0 14Z"/>',
 cup:'<path d="M3 8h14v5a7 7 0 0 1-14 0ZM17 9h2a3 3 0 0 1 0 6h-2M7 3v2m6-2v2"/>',
 food:'<path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18M19 3q-5 4-5 11h5V3v18"/>',
 bag:'<path d="M5 7h14l2 14H3ZM9 10V6a3 3 0 0 1 6 0v4"/>',
 sun:'<circle cx="12" cy="12" r="5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
 swap:'<path d="M3 8h18l-5-5M21 16H3l5 5"/>',
 music:'<path d="M9 17V6l11-3v12"/><ellipse cx="6" cy="17" rx="3" ry="2.5"/><ellipse cx="17" cy="15" rx="3" ry="2.5"/>'
});
function symbolFor(type,name){
 if(reserveRow({category:name}))return 'swap';
 const labels=new Map([['Salaire','briefcase'],['Logement','home'],['Charges communes','home'],['Courses','cart'],['Restaurants','food'],['Transport','train'],['Abonnements','calendar'],['Santé','heart'],['Shopping','bag'],['Loisirs','music'],['Vacances','sun'],['PEA','chart'],['PEG','chart']]);
 return labels.get(name)||(type==='saving'?'piggy':'wallet');
}
function categoryBadge(c){
 const color=validColor(c.color)?c.color:'#777777';
 const symbol=Object.hasOwn(categorySymbols,c.symbol)?c.symbol:'wallet';
 return '<span aria-hidden="true" style="display:inline-grid;place-items:center;flex:none;width:36px;height:36px;border-radius:13px;background:'+color+'30;color:color-mix(in srgb,'+color+' 56%,black)">'+icon(symbol)+'</span>';
}
function symbolPicker(selected){
 if(typeof document.createElement==='function'&&!$('#joy-choice-style')){
  const style=document.createElement('style');style.id='joy-choice-style';
  style.textContent='.joy-choice{position:relative;display:grid;place-items:center;min-height:48px;cursor:pointer;border-radius:14px;background:#f3f4f6;color:#242429}.joy-choice svg{width:24px;height:24px}.joy-choice input[type=radio]{position:absolute;inset:0;opacity:0;width:100%;height:100%;margin:0;cursor:pointer}.joy-choice:has(:checked){background:#ffda12;box-shadow:inset 0 0 0 2px #242429}.joy-choice:focus-within{outline:2px solid #006e75;outline-offset:2px}';
  document.head.append(style);
 }
 return '<fieldset style="border:0;padding:0;margin:16px 0"><legend style="margin-bottom:10px;font-weight:600">Icône</legend><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(46px,1fr));gap:8px">'+Object.entries(categorySymbols).map(([k,label])=>'<label class="joy-choice" title="'+label+'"><input type="radio" name="symbol" value="'+k+'" aria-label="'+label+'" '+(selected===k?'checked':'')+'>'+icon(k)+'</label>').join('')+'</div></fieldset>';
}

function categoryEntries(type){
 const names=['Virement dépenses fixes',...defaults[type],...(state.categories||[]).filter(c=>c.type===type).map(c=>c.name),...state.transactions.filter(t=>t.type===type).map(t=>t.category),...state.rules.filter(t=>t.type===type).map(t=>t.category),...Object.values(state.overrides).filter(t=>t&&t.type===type).map(t=>t.category),...(type==='expense'?Object.keys(state.limits):[])];
 return [...new Set(names)].filter(safeCategoryName).map((name,i)=>({name,type,symbol:(state.categories||[]).find(c=>c.type===type&&c.name===name)?.symbol||symbolFor(type,name),color:(state.categories||[]).find(c=>c.type===type&&c.name===name)?.color||colors[i%colors.length],builtin:defaults[type].includes(name)||reserveRow({category:name})}));
}
function categoryColor(type,name){return categoryEntries(type).find(c=>c.name===name)?.color||'#bba8b1'}
function categoryInUse(type,name){return [...state.transactions,...state.rules,...Object.values(state.overrides).filter(Boolean)].some(t=>t.type===type&&t.category===name)||type==='expense'&&Object.hasOwn(state.limits,name)||Object.values(state.bank?.learned||{}).some(t=>t.type===type&&t.category===name)}
function saveCategory(type,name,color,oldName='',symbol){
 if(!Object.hasOwn(types,type))return false;
 symbol=symbol??categoryEntries(type).find(c=>c.name===oldName)?.symbol??symbolFor(type,name);
 if(typeof symbol!=='string'||!Object.hasOwn(categorySymbols,symbol))return false;
 if(!Object.hasOwn(types,type)||!safeCategoryName(name)||!validColor(color))return false;
 if(name!==oldName&&categoryEntries(type).some(c=>c.name.toLocaleLowerCase('fr')===name.toLocaleLowerCase('fr')&&c.name!==oldName))return false;
 if(oldName&&oldName!==name){
  if(defaults[type].includes(oldName))return false;
  for(const t of [...state.transactions,...state.rules,...Object.values(state.overrides).filter(Boolean),...Object.values(state.bank?.learned||{})])if(t.type===type&&t.category===oldName)t.category=name;
  if(type==='expense'&&Object.hasOwn(state.limits,oldName)){const v=state.limits[oldName];delete state.limits[oldName];Object.defineProperty(state.limits,name,{value:v,enumerable:true,writable:true,configurable:true})}
 }
 state.categories=[...(state.categories||[]).filter(c=>!(c.type===type&&(c.name===name||c.name===oldName))),{type,name,color,symbol}];return true;
}
function categoryPage(){
 const rows=getRows(month),spent=Object.create(null);rows.filter(t=>!reserveRow(t)&&t.type==='expense'&&t.status==='done').forEach(t=>spent[t.category]=(spent[t.category]||0)+t.amount);
 return '<div class="section-top"><div><h2>Mes catégories</h2><p>Personnalise le classement de tes opérations.</p></div>'+button('+ Catégorie','add-category','')+'</div><div class="category-grid">'+Object.entries(types).map(([type,label])=>'<section class="card"><div class="card-head"><div><h2>'+h(label)+(type==='saving'?'':'s')+'</h2><p>'+categoryEntries(type).length+' catégories</p></div></div>'+categoryEntries(type).map(c=>'<div class="catalog-row">'+categoryBadge(c)+'<div class="catalog-name"><strong>'+h(c.name)+'</strong>'+(type==='expense'?'<small>'+money(spent[c.name]||0)+' réalisé'+(Object.hasOwn(state.limits,c.name)?' · Budget '+money(state.limits[c.name]):'')+'</small>':'')+'</div>'+button('Modifier','edit-category','secondary small','data-type="'+type+'" data-name="'+h(c.name)+'"')+'</div>').join('')+'</section>').join('')+'</div>';
}
function openCategory(type='expense',oldName=''){
 const old=categoryEntries(type).find(c=>c.name===oldName);
 dialog(old?'Modifier une catégorie':'Nouvelle catégorie',(old?'<p class="hint">'+h(types[type])+(old.builtin?' · Icône et couleur modifiables':'')+'</p>':select('Type','type',Object.entries(types),type))+field('Nom','name','text',old?.name||'','required maxlength="120" '+(old?.builtin?'readonly':''))+field('Couleur','color','color',old?.color||'#007f78')+symbolPicker(old?.symbol||'wallet')+'<p class="hint">Les catégories personnalisées apparaissent aussi lors de la saisie des opérations.</p>','Enregistrer');
 if(old&&!old.builtin&&!categoryInUse(type,old.name)){
  const footer=$('#dialog').querySelector('.dialog-footer');const b=document.createElement('button');b.type='button';b.className='btn secondary delete';b.dataset.action='delete-category';b.dataset.type=type;b.dataset.name=old.name;b.textContent='Supprimer';footer.prepend(b);
 }
 onSubmit=fd=>{const t=old?type:fd.get('type'),name=fd.get('name').trim(),color=fd.get('color');if(!saveCategory(t,name,color,oldName,fd.get('symbol')))return err('Choisis un nom unique et une couleur valide.');$('#dialog').close();save('Catégorie enregistrée')};
}
function pegConfig(year){
 const base={prior:0,tiers:[{upTo:40000,rate:35},{upTo:80000,rate:25},{upTo:920000,rate:15}],cap:150000,net:90.3};
 return state.pegYears?.[year]||base;
}
function validPegConfig(c){return !!(c&&Number.isSafeInteger(c.prior)&&c.prior>=0&&c.prior<=1000000000&&Number.isSafeInteger(c.cap)&&c.cap>=0&&c.cap<=1000000000&&Number.isFinite(c.net)&&c.net>=0&&c.net<=100&&Array.isArray(c.tiers)&&c.tiers.length===3&&c.tiers.every((t,i)=>t&&Number.isSafeInteger(t.upTo)&&t.upTo>(i?c.tiers[i-1].upTo:0)&&t.upTo<=1000000000&&Number.isFinite(t.rate)&&t.rate>=0&&t.rate<=100))}
function pegGross(c,personal){
 let subtotal=0,previous=0;for(const t of c.tiers){subtotal+=Math.max(0,Math.min(personal,t.upTo)-previous)*t.rate/100;previous=t.upTo}
 return Math.min(c.cap,Math.round(subtotal));
}
function pegRows(until){const ids=new Set(state.goals.filter(g=>goalGroup(g)==='la-poste').map(g=>g.id));return allMonths(until).flatMap(m=>getRows(m).filter(r=>!reserveRow(r)&&r.type==='saving'&&r.status==='done'&&ids.has(r.goalId))).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id))}
function pegBreakdown(until=month,after=''){
 const years=Object.create(null),byGoal=Object.create(null);
 for(const r of pegRows(until)){
  const y=r.date.slice(0,4);if(Number(y)<2026&&!state.pegYears?.[y])continue;
  const c=pegConfig(y),v=years[y]||(years[y]={personal:0,gross:0,net:0});let before=c.prior+v.personal;v.personal+=r.amount;const gross=pegGross(c,before+r.amount)-pegGross(c,before),net=Math.round(pegGross(c,before+r.amount)*c.net/100)-Math.round(pegGross(c,before)*c.net/100);v.gross+=gross;v.net+=net;if(r.date>after)byGoal[r.goalId]=(byGoal[r.goalId]||0)+net;
 }
 return {years,byGoal};
}
function pegPanel(){
 let y=month.slice(0,4),c=pegConfig(y),v=pegBreakdown(month).years[y]||{personal:0,gross:0,net:0},total=c.prior+v.personal, gross=pegGross(c,total), next=c.tiers.find(t=>t.upTo>total);
 // Prior deposits are recorded outside Joy, to consume the correct annual bracket. Only Joy deposits are added to projected goal balances.
 return '<section class="card peg-panel"><div class="card-head"><div><h2>Mon abondement PEG · '+h(y)+'</h2><p>Estimation par paliers annuels · grille 2026 à confirmer pour chaque année</p></div>'+button('Paramétrer','peg-config','secondary small')+'</div><div class="peg-stats"><div><small>Versements personnels (année)</small><strong>'+money(total)+'</strong></div><div><small>Abondement brut estimé</small><strong>'+money(gross)+'</strong></div><div><small>Abondement net estimé</small><strong class="positive">+'+money(Math.round(gross*c.net/100))+'</strong></div></div><div class="peg-tiers">'+c.tiers.map((t,i)=>{const low=i?c.tiers[i-1].upTo:0;return '<div><span>'+money(low)+' – '+money(t.upTo)+'</span><strong>'+t.rate+' %</strong><div class="progress-track"><div style="width:'+Math.min(100,Math.max(0,(total-low)/(t.upTo-low)*100))+'%"></div></div></div>'}).join('')+'</div><p class="hint">'+(gross>=c.cap?'Plafond annuel atteint.':next?'Prochain palier : encore '+money(next.upTo-total)+' de versements personnels.':'Dernier palier atteint.')+' Plafond brut : '+money(c.cap)+'. Net estimé à '+c.net+' % du brut. Les chiffres réels peuvent différer ; vérifie ton relevé.</p></section>';
}
function openPegConfig(){
 const y=month.slice(0,4),c=pegConfig(y);
 dialog('Grille PEG · '+y,'<p class="hint">Grille indicative retrouvée pour 2026. Vérifie les conditions de l’année. Saisis les versements personnels antérieurs non enregistrés dans Joy, jamais le solde de ton PEG.</p>'+field('Versements personnels hors Joy (€)','prior','number',c.prior/100,'required min="0" max="10000000" step="0.01"')+c.tiers.map((t,i)=>'<div class="field-grid">'+field('Fin palier '+(i+1)+' (€)','up'+i,'number',t.upTo/100,'required min="0.01" max="10000000" step="0.01"')+field('Taux (%)','rate'+i,'number',t.rate,'required min="0" max="100" step="0.01"')+'</div>').join('')+field('Plafond brut annuel (€)','cap','number',c.cap/100,'required min="0" max="10000000" step="0.01"')+field('Net estimé (% du brut)','net','number',c.net,'required min="0" max="100" step="0.01"'));
 onSubmit=fd=>{const c={prior:cents(fd.get('prior')),tiers:[0,1,2].map(i=>({upTo:cents(fd.get('up'+i)),rate:Number(fd.get('rate'+i))})),cap:cents(fd.get('cap')),net:Number(fd.get('net'))};if(!validPegConfig(c))return err('Vérifie les paliers croissants, les taux et le plafond.');state.pegYears={...(state.pegYears||{}),[y]:c};$('#dialog').close();save('Grille enregistrée')};
}
function openBalance(g){
 if(!g)return;
 dialog('Actualiser '+g.title,field('Solde réel visible (€)','balance','number',g.snapshot?g.snapshot.amount/100:goalBalance(g.id)/100,'required min="0" max="10000000000" step="0.01"')+field('Date du relevé','date','date',g.snapshot?.date||today(),'required max="'+today()+'" min="1900-01-01"')+'<p class="hint">Ce solde remplace le montant estimé à partir de cette date. Il n’ajoute ni virement ni abondement fictif à ton budget. Actualise-le à partir de ton relevé.</p>');
 onSubmit=fd=>{let amount=cents(fd.get('balance')),date=fd.get('date');if(!Number.isSafeInteger(amount)||amount<0||!date||date>today())return err('Vérifie le montant et la date.');g.snapshot={amount,date};$('#dialog').close();save('Solde actualisé')};
}

document.addEventListener('click',e=>{
 let b=e.target.closest('[data-action]');if(!b)return;e.preventDefault();let a=b.dataset.action,id=b.dataset.id,row=id?getRows(month).find(r=>r.id===id):null;
 if(!vaultIsOpen())return;
 switch(a){
 case 'vault-lock':vaultLock();break;
 case 'nav':page=b.dataset.page;render();window.scrollTo(0,0);break;
 case 'prev':month=monthShift(month,-1);render();break;
 case 'next':month=monthShift(month,1);render();break;
 case 'tab':tab=b.dataset.value;render();break;
 case 'filter':filter=b.dataset.value;render();break;
 case 'add':openTransaction();break;
 case 'add-rule':openTransaction(null,{rule:true});break;
 case 'edit':if(row)openTransaction(row);break;
 case 'delete-tx':if(row)confirmDelete(row);break;
 case 'status':if(row){let status=row.estimated?'done':row.status==='done'?'planned':'done';if(row.recurring){let ov=state.overrides[row.id];state.overrides[row.id]={...row,...ov,status,id:row.id}}else state.transactions=state.transactions.map(t=>t.id===id?{...t,status}:t);save(status==='done'?'Opération confirmée':'Opération à confirmer');}break;
 case 'edit-rule':{let r=state.rules.find(x=>x.id===id);if(r)openTransaction(r,{rule:true});break}
 case 'stop-rule':{let r=state.rules.find(x=>x.id===id);if(r){let from=r.start>month?r.start:month;confirmAction('Arrêter la règle','La règle sera arrêtée à partir de '+monthName(from)+'. Les mois précédents sont conservés.',()=>{stopRule(r.group,from);save('Règle arrêtée')});}break}
 case 'limits':openLimits();break;
 case 'categories':tab='categories';render();break;
 case 'add-category':openCategory();break;
 case 'edit-category':openCategory(b.dataset.type,b.dataset.name);break;
 case 'delete-category':{let type=b.dataset.type,name=b.dataset.name;if(!defaults[type]?.includes(name)&&!categoryInUse(type,name)){state.categories=(state.categories||[]).filter(c=>!(c.type===type&&c.name===name));$('#dialog').close();save('Catégorie supprimée')}break;}
 case 'setup-savings':setupSavings();break;
 case 'trade-edit':tradeEdit(state.goals.find(g=>g.id===id),b.dataset.order);break;
 case 'peg-config':openPegConfig();break;
 case 'update-balance':openBalance(state.goals.find(x=>x.id===id));break;
 case 'year-prev':month=monthShift(month,-12);render();break;
 case 'year-next':month=monthShift(month,12);render();break;
 case 'go-month':month=b.dataset.month;tab='month';render();break;
 case 'add-goal':openGoal(null,b.dataset.group||'personal');break;
 case 'edit-goal':openGoal(state.goals.find(x=>x.id===id));break;
 case 'delete-goal':confirmAction('Supprimer le compte','Le compte sera supprimé de la vue épargne. Les virements déjà enregistrés resteront dans ton budget.',()=>{state.goals=state.goals.filter(x=>x.id!==id);save('Compte supprimé')});break;
 case 'goal-transfer':openTransaction(null,{type:'saving',goalId:id});break;
 case 'task-filter':taskFilter=b.dataset.value;render();break;
 case 'add-task':openTask();break;
 case 'edit-task':openTask(state.tasks.find(x=>x.id===id));break;
 case 'delete-task':confirmAction('Supprimer la tâche','Supprimer définitivement cette tâche ?',()=>{state.tasks=state.tasks.filter(x=>x.id!==id);save('Tâche supprimée')});break;
 case 'day-prev':case 'day-next':{let d=new Date(planDate+'T12:00:00');d.setDate(d.getDate()+(a==='day-prev'?-1:1));planDate=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');render();break}
 case 'add-event':openEvent();break;
 case 'edit-event':openEvent(state.events.find(x=>x.id===id));break;
 case 'delete-event':confirmAction('Supprimer le bloc','Supprimer définitivement ce bloc horaire ?',()=>{state.events=state.events.filter(x=>x.id!==id);save('Bloc supprimé')});break;
 case 'close':$('#dialog').close();break;
 case 'export':exportBackup();break;
 case 'export-csv':exportCSV();break;
 case 'import':$('#restore').click();break;
 case 'reset':confirmAction('Réinitialiser cet appareil ?','Les données locales seront effacées et la synchronisation désactivée ici. La copie en ligne reste intacte. Exporte une sauvegarde avant de confirmer.',()=>{if(typeof cloudBusy!=='undefined'&&cloudBusy)return toast('Attends la fin de la synchronisation.',true);if(typeof cloudDetach==='function')cloudDetach();state=fresh();save('Carnet réinitialisé')});break;
 case 'demo':sample();break;
 case 'clear-demo':confirmAction('Repartir à zéro ?','La démonstration et toutes les données saisies depuis seront supprimées.',()=>{state=fresh();save('Carnet prêt à être personnalisé')});break;
 }
});
document.addEventListener('submit',e=>{if(e.target.id==='dialog-form'){e.preventDefault();if(!vaultIsOpen())return;if(e.target.reportValidity()&&onSubmit)onSubmit(new FormData(e.target))}});
document.addEventListener('change',e=>{if(!vaultIsOpen())return;let t=e.target;if(t.id==='f-type'){chooseCategory(t.value);const category=$('#f-category');if(category)category.value=''}if(t.dataset.task){state.tasks=state.tasks.map(x=>x.id===t.dataset.task?{...x,done:t.checked}:x);save()}if(t.id==='plan-date'&&t.value){planDate=t.value;render()}});
document.addEventListener('input',e=>{if(!vaultIsOpen())return;if(e.target.id==='search'){search=e.target.value;let pos=e.target.selectionStart;render();let input=$('#search');input.focus();input.setSelectionRange(pos,pos)}});
$('#restore').addEventListener('change',async e=>{
 const file=e.target.files[0];e.target.value='';if(!file||!vaultIsOpen())return;
 const epoch=vaultEpoch;
 try{
  if(file.size>28*1024*1024)throw Error('Fichier trop volumineux');
  const raw=await file.text();if(!vaultIsOpen()||epoch!==vaultEpoch)return;
  const parsed=JSON.parse(raw);
  const restore=value=>{if(!validBackup(value))return toast('Sauvegarde invalide.',true);confirmAction('Restaurer cette sauvegarde ?','Les données actuelles seront remplacées puis chiffrées dans ce coffre. Si la synchronisation est activée, la restauration sera aussi envoyée à tes autres appareils.',()=>{state=value;save('Sauvegarde restaurée')})};
  if(JoyVault.isEnvelope(parsed)){
   dialog('Ouvrir la sauvegarde chiffrée','<p class="hint">Saisis la phrase secrète utilisée lors de son export.</p>'+field('Phrase secrète de la sauvegarde','backup-secret','password','','required maxlength="256" autocomplete="off"'),'Ouvrir');
   onSubmit=async fd=>{
    const secret=String(fd.get('backup-secret')||'');$('#f-backup-secret').value='';const submit=$('#dialog-form button[type=submit]');submit.disabled=true;
    try{const decoded=await JoyVault.decryptBackup(raw,secret);if(vaultIsOpen()&&epoch===vaultEpoch)restore(decoded)}
    catch{if(vaultIsOpen()&&epoch===vaultEpoch)err('Phrase incorrecte ou sauvegarde altérée.')}
    finally{submit.disabled=false}
   };
  }else restore(parsed);
 }catch{toast('Fichier non reconnu ou invalide.',true)}
});
// No plaintext fallback, even when Web Crypto or storage fails.
vaultStartup();
