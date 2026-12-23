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
const defaults={income:['Salaire','Retrait d’épargne','Aides','Remboursements','Autres revenus'],expense:['Logement','Courses','Transport','Abonnements','Santé','Loisirs','Restaurants','Shopping','Vacances','Charges communes','Autres dépenses'],saving:['Livret A','Livret Bleu','Livret Jeune','PEA','PEG','Épargne projets','Autre épargne']};
function fresh(){return {app:APP,version:VERSION,transactions:[],rules:[],overrides:{},goals:[],tasks:[],events:[],limits:{},demo:false}}
let state=fresh(), storageOK=true, toastTimer;
// The old plaintext storage is only read by the vault's verified one-time migration.
const vault=typeof JoyVault==='undefined'?null:JoyVault.store(localStorage,fn=>navigator.locks?navigator.locks.request('joy-vault-write',fn):fn());
let vaultActive=false,vaultBusy=false,vaultLocking=false,vaultLastActivity=Date.now(),vaultEpoch=0;
const vaultIsOpen=()=>vaultActive&&vault?.isOpen()&&!vaultLocking;

let page='home', tab='month', month=currentMonth(), filter='all', search='', planDate=today(), taskFilter='all';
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
 page='home';$('.brand-button .brand-name').textContent='Joy';state=fresh();bankRemote=[];bankMessage='';onSubmit=null;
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
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){idle();if(vaultIsOpen()&&page==='home'&&!$('#dialog').open)render();monthlyTradeReminder()}});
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
 return !!(s&&(!s.carryAnchor||(date(s.carryAnchor.date)&&amt(Math.abs(s.carryAnchor.amount))&&Number.isSafeInteger(s.carryAnchor.amount)))&&(!s.bank||(typeof validateBankBackup==='function'&&validateBankBackup(s.bank)))&&(!s.categories||arr(s.categories,c=>c&&type(c.type)&&safeCategoryName(c.name)&&validColor(c.color)&&(c.symbol===undefined||typeof c.symbol==="string"&&Object.hasOwn(categorySymbols,c.symbol))))&&(!s.pegYears||typeof s.pegYears==='object'&&!Array.isArray(s.pegYears)&&Object.entries(s.pegYears).every(([y,c])=>/^\d{4}$/.test(y)&&validPegConfig(c)))&&(s.firstName===undefined||txt(s.firstName,30))&&s.app===APP&&s.version===VERSION&&arr(s.transactions,tx)&&arr(s.rules,rule)&&s.overrides&&typeof s.overrides==='object'&&!Array.isArray(s.overrides)&&Object.keys(s.overrides).length<100000&&Object.entries(s.overrides).every(([k,v])=>txt(k,160)&&/\|\d{4}-\d{2}$/.test(k)&&(v===null||tx(v)))&&arr(s.goals,g=>g&&(!g.matchHistory||(date(g.matchHistory.date)&&amt(g.matchHistory.included)))&&(g.etfOrders===undefined||validOrders(g.etfOrders))&&id(g.id)&&txt(g.title,120)&&amt(g.target)&&amt(g.initial)&&(!g.snapshot||(amt(g.snapshot.amount)&&date(g.snapshot.date)))&&(!g.group||SAVING_GROUPS.some(x=>x.id===g.group)))&&arr(s.tasks,t=>t&&id(t.id)&&txt(t.title,120)&&txt(t.category,120)&&(!t.due||date(t.due))&&typeof t.done==='boolean')&&arr(s.events,e=>e&&id(e.id)&&txt(e.title,120)&&txt(e.category,120)&&date(e.date)&&time(e.start)&&time(e.end)&&e.end>e.start)&&s.limits&&typeof s.limits==='object'&&!Array.isArray(s.limits)&&Object.entries(s.limits).every(([k,v])=>txt(k,120)&&amt(v))&&typeof s.demo==='boolean')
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
 return '<details><summary>MSCI World Swap · achats renseignés ('+orders.length+')</summary><p class="hint">Quantité théorique cumulée · '+orders.reduce((a,o)=>a+o.amount/100/o.price,0).toLocaleString('fr-FR',{maximumFractionDigits:8})+' parts. Hors ventes.</p>'+list+'</details>'+button('Saisir un achat','trade-edit','secondary small','data-id="'+h(g.id)+'"');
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

function isPegPlan(r){
 return !!r&&r.type==='saving'&&(r.recurring||r.group)&&!reserveRow(r)&&state.goals.some(g=>g.id===r.goalId&&goalGroup(g)==='la-poste');
}
function getRows(m){
 const manual=state.transactions.filter(t=>monthOf(t.date)===m).map(t=>({...t,recurring:false}));
 const rules=state.rules.filter(r=>r.start<=m&&(!r.end||r.end>=m));
 const groups=new Set();
 for(const r of rules){
  if(groups.has(r.group))continue;groups.add(r.group);
  const k=r.group+'|'+m;
  if(Object.hasOwn(state.overrides,k)&&state.overrides[k]===null)continue;
  const over=state.overrides[k];
  const due=occurrenceDate(m,r.day),estimated=!!r.scheduled&&!isPegPlan(r)&&!over&&due<=today();
  manual.push({...r,date:due,status:estimated?'done':'planned',...over,estimated,id:k,group:r.group,recurring:true});
 }
 return manual.sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title,'fr'));
}
function isWithdrawal(r){return r.type==='income'&&r.category==='Retrait d’épargne'}
function totals(rows,actual=false){
 const out={income:0,expense:0,saving:0,withdrawn:0,refunds:0};
 for(const r of rows)if(!reserveRow(r)&&(!actual||r.status==='done'))out[isWithdrawal(r)?'withdrawn':r.type==='income'&&/^remboursements?$/i.test(r.category)?'refunds':r.type]+=r.amount;
 return {...out,left:out.income+out.withdrawn+out.refunds-out.expense-out.saving};
}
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
function goalBalance(id,until=month){
 const goal=state.goals.find(g=>g.id===id);
 if(goal&&goalGroup(goal)==='personal'){
  const snap=goal.snapshot&&monthOf(goal.snapshot.date)<=until?goal.snapshot:null;
  const delta=allMonths(until).flatMap(getRows).filter(r=>r.goalId===id&&r.status==='done'&&r.date<=today()&&!reserveRow(r)&&(!snap||r.date>snap.date))
   .reduce((n,r)=>n+(isWithdrawal(r)?-r.amount:r.type==='saving'&&(!snap||goal.flowing||r.internalTransfer||r.cafLink)?r.amount:0),0);
  return (snap?snap.amount:goal.initial)+delta;
 }
const g=state.goals.find(x=>x.id===id);if(!g)return 0;if(g.snapshot&&monthOf(g.snapshot.date)<=until){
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
function cycleCarry(start){
 const anchor=state.carryAnchor;
 if(!anchor||anchor.date>start)return 0;
 const history=allMonths(monthOf(start)).filter(m=>m>=monthOf(anchor.date)).flatMap(getRows)
  .filter(r=>r.date>=anchor.date&&r.date<start&&r.status==='done');
 // For closed cycles, count the actual cash legs of transfers, including reserve refunds.
 return history.reduce((n,r)=>n+(r.type==='income'?r.amount:-r.amount),anchor.amount);
}
function setCarry(){
 const c=payCycle();
 if(!c.confirmed)return toast('Classe d’abord ta paie en Salaire.',true);
 dialog('Report du compte courant','<p>Indique ce qui restait juste avant ta paie du '+h(dateName(c.start))+'. Joy reportera ensuite le solde des opérations réalisées à chaque nouvelle paie. Tu pourras le corriger ici.</p>'+field('Solde avant la paie (€)','carry','number',c.carry/100,'required step="0.01" min="-100000000" max="100000000"'));
 onSubmit=fd=>{
  const amount=cents(fd.get('carry'));
  if(!Number.isSafeInteger(amount)||Math.abs(amount)>1e10||payCycle().start!==c.start)return err('Vérifie le montant et la période.');
  state.carryAnchor={date:c.start,amount};$('#dialog').close();save('Report enregistré');
 };
}
// Rebuild cash from actual movements, not from the free budget. A reserve
// transfer changes the current account even when it is neutral for the budget.
function compareBank(entries,carry,start,now,confirmed){
 const b=state.bank,p=b?.preview;
 if(!p||!b.primary||p.account!==b.primary||p.day>now)return null;
 const balance=p.hasBalance?b.balances?.[b.primary]:null;
 const available=['ITAV','CLAV'].includes(balance?.kind);
 const comparable=p.day===now&&balance&&balance.at===now;
 const anchored=!!(confirmed&&state.carryAnchor&&state.carryAnchor.date<=start);
 const actualRows=entries.filter(r=>r.status==='done'&&!r.estimated&&r.date<=now);
 const cash=actualRows.reduce((n,r)=>n+(r.type==='income'?r.amount:-r.amount),carry);
 const candidates=entries.filter(r=>r.type!=='income'&&!r.bankId&&!reserveRow(r));
 const rows=p.rows.filter(t=>t.date>=start&&t.date<=now).map(t=>{
   // Consume at most one matching forecast or manual entry per authorization.
   const i=candidates.findIndex(r=>r.amount===t.amount&&
    (isPegPlan(r)?monthOf(r.date)===monthOf(t.date):Math.abs(Date.parse(r.date)-Date.parse(t.date))<=3*86400000)&&
    (r.title.trim().toLowerCase()===t.title.trim().toLowerCase()||
     (isPegPlan(r)&&(b.pegMatch?.title===t.title.trim().toLowerCase()||/\b(peg|amundi|la poste)\b/i.test(t.title)))||
     (r.scheduled&&/trade republic/i.test(r.title)&&/trade republic/i.test(t.title))));
   const match=i<0?null:candidates.splice(i,1)[0];
   return {...t,covered:!!match,inCash:!!match&&actualRows.includes(match)};
 });
 const extra=rows.reduce((n,r)=>n+(r.covered?0:r.amount),0);
 const expected=cash+(available?-rows.reduce((n,r)=>n+(r.inCash?0:r.amount),0):rows.reduce((n,r)=>n+(r.inCash?r.amount:0),0));
 return {rows,extra,expected,day:p.day,actual:balance?.amount,available,anchored,review:!!Object.keys(b.review||{}).length,
  delta:comparable?balance.amount-expected:null};
}
function pendingLine(check){
 if(!check?.rows.length)return '';
 const rows=check.rows;
 return '<details class="hint" style="margin:10px 0"><summary style="cursor:pointer;padding:6px 0">'+rows.length+' paiement'+(rows.length>1?'s':'')+' en attente · '+money(rows.reduce((n,r)=>n+r.amount,0))+'</summary>'+
 rows.map(r=>'<div style="display:flex;justify-content:space-between;gap:12px;padding:6px 0"><span style="overflow-wrap:anywhere">'+h(r.title)+' · '+h(dateName(r.date))+(r.covered?' · déjà prévu':'')+'</span><strong style="white-space:nowrap">−'+money(r.amount)+'</strong></div>').join('')+
 '<small>Déjà pris en compte dans le disponible. Dernier relevé du '+h(dateName(check.day))+'.</small></details>';
}
function payCycle(now=today()){
 const current=monthOf(now),previous=monthShift(current,-1);
 const all=[previous,current,monthShift(current,1)].flatMap(getRows).sort((a,b)=>a.date.localeCompare(b.date));
 const rows=all.filter(r=>!reserveRow(r));
 const salary=rows.filter(r=>r.type==='income'&&r.status==='done'&&r.date<=now&&/^salaire$/i.test(r.category.trim())).at(-1);
 const start=salary?.date||occurrenceDate(now.slice(8)>='20'?current:previous,20);
 const end=occurrenceDate(monthShift(monthOf(start),1),20);
 const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
 const remaining=days(now,end);
 const cycle=rows.filter(r=>r.date>=start&&(r.date<end||r.date<=now));
 const recent=cycle.filter(r=>r.status==='done'&&r.date<=now).reverse();
 const paid=totals(recent),spent=Math.max(0,paid.expense+paid.saving-paid.refunds);
 const due=cycle.filter(r=>r.type!=='income'&&(r.status!=='done'||r.date>now));
 const entries=all.filter(r=>r.date>=start&&(r.date<end||r.date<=now));
 // Funding and reimbursements are internal transfers. Only hold the unallocated
 // remainder in addition to the bills already included in spent or due.
 const fund=entries.reduce((sum,r)=>sum+(reserveRow(r)&&r.fundsBills===true&&r.type!=='income'&&r.status==='done'&&r.date<=now?r.amount:0),0);
 const allocated=cycle.reduce((sum,r)=>sum+(r.type!=='income'&&(r.scheduled||r.coveredBill===true)?r.amount:0),0);
 const extra=Math.max(0,fund-allocated);
 // A paired savings plan is funded by its incoming benefit, not by the current pay.
 const waiting=due.filter(r=>r.cafLink&&cycle.some(t=>t.group===r.cafLink&&t.type==='income'&&monthOf(t.date)===monthOf(r.date)&&(t.status!=='done'||t.date>now)));
 const carry=salary?cycleCarry(start):0;
 const check=compareBank(entries,carry,start,now,!!salary);
 const reserved=due.reduce((sum,r)=>sum+(waiting.includes(r)?0:r.amount),extra)+(check?.extra||0);
 const left=carry+paid.left-reserved;
 return {entries,check,carry,withdrawn:paid.withdrawn,waiting,fund,extra,start,end,remaining,confirmed:!!salary,spent,reserved,left,recent,due,
  daily:remaining>0?Math.round(Math.max(0,left)/remaining):null,
  delay:due.length?days(now,due[0].date):null};
}
function cycleSummary(c){
 const items=[['Dépensé',c.spent,'#3958ef'],['À venir',c.reserved,'#ffb137'],['Disponible',Math.max(0,c.left),'#f32670']];
 const note=!c.confirmed?'Aucun salaire identifié. Estimation du 20 au 19. Classe ta paie dans « Salaire ».':c.remaining<=0?'Paie attendue. Le cycle se poursuivra jusqu’au prochain salaire.':'';
 return '<div class="joy-sum"><div class="joy-caption">Disponible jusqu’à la paie</div><strong class="joy-total">'+money(c.left)+'</strong><div class="joy-between"><b>'+(c.daily===null?'En attente': '≈ '+money(c.daily)+' / jour')+'</b><span>Paie prévue le '+h(dateName(c.end))+'</span></div>'+
 pendingLine(c.check)+
 (c.carry?'<p class="hint">Report inclus · '+money(c.carry)+'</p>':'')+
 (c.withdrawn?'<p class="hint">Dont '+money(c.withdrawn)+' issus de ton épargne, hors revenus</p>':'')+
 (c.waiting.length?'<p class="hint">Versement au livret en attente de la CAF · hors disponible</p>':'')+
 (note?'<p class="hint">'+note+'</p>':'')+
 '<div class="joy-meter" aria-hidden="true">'+items.map(([l,v,color])=>'<span style="flex:'+v+';background:'+color+'"></span>').join('')+'</div><div class="joy-key">'+items.map(([l,v,color])=>'<div><span><i style="background:'+color+'"></i>'+l+'</span><strong>'+money(v)+'</strong></div>').join('')+'</div></div>';
}
function cycleRows(list,next=false){
 const catalog=new Map(Object.keys(types).flatMap(type=>categoryEntries(type).map(c=>[type+'|'+c.name,c])));
 return list.map(r=>{
  const delta=Math.round((Date.parse(r.date)-Date.parse(today()))/86400000);
  const c=catalog.get(r.type+'|'+r.category)||{symbol:'wallet',color:'#3958ef'};
  const badge=next?{symbol:'calendar',color:'#ff9c00'}:c;
  const suffix=next&&isPegPlan(r)?'Date indicative':next?(delta<0?'À confirmer':delta===0?'Aujourd’hui':delta===1?'Demain':'Dans '+delta+' jours'):(r.estimated?'Estimé':'');
  return '<button class="joy-row" data-action="cycle-edit" data-date="'+h(r.date)+'" data-id="'+h(r.id)+'">'+categoryBadge(badge)+'<span><strong>'+h(r.title)+'</strong><small>'+h(dateName(r.date))+(suffix?' · '+suffix:'')+'</small></span><strong>'+(next?money(r.amount):txAmount(r))+'</strong></button>';
 }).join('');
}
function homeScreen(){
 const c=payCycle(),pending=Object.keys(state.bank?.review||{}).length;
 return '<div class="joy-home">'+cycleSummary(c)+
 (pending?button(pending+' opération'+(pending>1?'s':'')+' à vérifier dans Budget','nav','secondary small','data-page="budget"'):'')+
 '<section><h2>Prochaine échéance</h2>'+(cycleRows(c.due.slice(0,1),true)||'<p class="hint">Aucune échéance prévue pour ce cycle.</p>')+'</section>'+
 '<section><div class="joy-between"><h2>Dernières opérations</h2><button class="text-btn" data-action="all-cycle">Tout voir ›</button></div>'+
 (cycleRows(c.recent.slice(0,3))||'<p class="hint">Ajoute une opération ou connecte ton compte dans Budget.</p>')+'</section>'+
 '<div class="joy-more">'+button('Mon budget','nav','secondary small','data-page="budget"')+button('+ Opération','add','small')+'</div></div>';
}
function manageReserve(){
 const c=payCycle(),snapshot=JSON.stringify(state);
 const list=c.entries.filter(r=>!r.scheduled&&!r.cafLink&&!r.cafBenefit&&!isWithdrawal(r)&&!(r.type==='income'&&/^salaire$/i.test(r.category.trim()))).reverse();
 const fields=list.map((r,i)=>{
  const choices=[['normal','Opération ordinaire']];
  if(!r.recurring&&r.status==='done'&&r.date<=today()){
   if(r.type!=='income')choices.push(['fund','Mise de côté sur le livret']);
   else choices.push(['return','Retour du livret']);
  }
  if(r.type!=='income')choices.push(['bill','Charge couverte par la réserve']);
  if(reserveRow(r)&&r.type!=='income')choices.push(['neutral','Virement interne neutre']);
  const active=reserveRow(r)?(r.type==='income'?'return':r.fundsBills?'fund':'neutral'):r.coveredBill?'bill':'normal';
  if(!choices.some(([key])=>key===active))choices.push([active,'Conserver le classement']);
  return select(dateName(r.date)+' · '+txAmount(r)+' · '+r.title,'reserve'+i,choices,active);
 }).join('');
 dialog('Ma réserve de charges','<p>Choisis « Mise de côté sur le livret » pour le virement de départ. Le PEA, le PEG et le transport programmés sont déjà déduits de la réserve.</p><p class="hint">Pour chaque autre abonnement, choisis « Charge couverte par la réserve ». Classe le remboursement en « Retour du livret ». Ces virements internes sont exclus des revenus et de l’épargne. Les choix valent pour ce cycle.</p>'+fields);
 onSubmit=fd=>{
  if(snapshot!==JSON.stringify(state)||c.start!==payCycle().start)return err('Les opérations ont changé. Rouvre la réserve.');
  list.forEach((r,i)=>{
   const mode=fd.get('reserve'+i);
   if(!mode||(mode==='return'&&reserveRow(r))||(mode==='neutral'&&!r.fundsBills)||(mode==='normal'&&!reserveRow(r)&&!r.coveredBill))return;
   const next={...r};
   delete next.fundsBills;delete next.coveredBill;
   if(mode==='fund'||mode==='return'||mode==='neutral'){
    if(!reserveRow(r))next.originalCategory=r.category;
    next.category='Virement dépenses fixes';
    if(mode==='fund')next.fundsBills=true;
   }else{
    if(reserveRow(r))next.category=safeCategoryName(next.originalCategory||'')?next.originalCategory:'Autre';
    delete next.originalCategory;
    if(mode==='bill')next.coveredBill=true;
   }
   if(JSON.stringify(next)!==JSON.stringify(r))saveOccurrence(r,next,'one');
  });
  $('#dialog').close();save('Réserve mise à jour');
 };
}
function cycleView(){
 const c=payCycle();
 return '<div class="joy-home"><p class="hint">Depuis le '+h(fullDate(c.start))+' · Épargne incluse dans les sorties</p>'+cycleSummary(c)+
 '<div class="joy-reserve">'+button('Ma réserve de charges','reserve','secondary small')+' '+button('Report du solde','carry','secondary small')+(c.fund?'<p class="hint">Sur '+money(c.fund)+' mis de côté, '+money(c.fund-c.extra)+' affectés aux charges et '+money(c.extra)+' encore réservés dans « À venir ».</p>':'')+'</div>'+
 '<section><h2>Échéances du cycle</h2>'+(cycleRows(c.due,true)||'<p>Aucune échéance</p>')+'</section><section><h2>Opérations du cycle</h2>'+(cycleRows(c.recent)||'<p>Aucune opération</p>')+'</section></div>';
}
function joyProfile(){
 dialog('Personnaliser l’accueil',field('Prénom','first','text',state.firstName||'','maxlength="30" autocomplete="given-name"'));
 onSubmit=fd=>{state.firstName=fd.get('first').trim();$('#dialog').close();save('Prénom enregistré dans le coffre')};
}

const navItems=[['home','home','Accueil'],['budget','wallet','Budget'],['savings','piggy','Épargne'],['tasks','tasks','To-do'],['planner','calendar','Planning']];
function navRender(){
 const brand=$('.brand-button');
 brand.dataset.page='home';
 brand.dataset.action=page==='home'?'profile':'nav';
 brand.setAttribute('aria-label',page==='home'?'Personnaliser mon prénom':'Accueil');
 brand.querySelector('.brand-name').innerHTML=page==='home'?'Bonjour'+(state.firstName?' <strong>'+h(state.firstName)+'</strong>':' !'):'Joy';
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
 const carry=civil?0:payCycle().carry;
 const cycle=civil?null:payCycle();
 const provision=cycle?.check?.extra||0;
 a.left+=carry-(cycle?.extra||0)-provision;b.left+=carry;
 return '<div class="hero"><div><div class="description">Reste à vivre prévisionnel</div><div class="big" '+(a.left<0?'style="color:#ffb5bb"':'')+'>'+money(a.left)+'</div><div class="description" style="margin-top:7px">Après dépenses et épargne prévues'+(carry?' · Report '+money(carry):'')+(a.withdrawn?' · Retraits d’épargne '+money(a.withdrawn):'')+'</div></div><div class="hero-right"><div class="description">Solde réalisé du mois</div><strong '+(b.left<0?'style="color:#ffb5bb"':'')+'>'+money(b.left)+'</strong><div class="description" style="margin-top:4px">'+(rows.some(r=>r.estimated)?'Échéances estimées incluses':'Opérations confirmées')+'</div></div></div>'
 +'<div class="kpis">'+kpi('Revenus','↗',a.income,b.income,'green')+kpi('Dépenses','↘',a.expense-a.refunds,b.expense-b.refunds,'red')+kpi('Épargne','◇',a.saving,b.saving,'')+'</div>';
}
function budgetVisuals(rows){
 const a=totals(rows,true), groups=Object.create(null);rows.filter(r=>!reserveRow(r)&&r.type==='expense'&&r.status==='done').forEach(r=>groups[r.category]=(groups[r.category]||0)+r.amount);
 const cats=Object.entries(groups).sort((a,b)=>b[1]-a[1]);let start=0;const segments=cats.map(([n,v])=>{let color=categoryColor('expense',n),end=start+v/Math.max(a.expense,1)*100,seg=color+' '+start+'% '+end+'%';start=end;return seg});
 const ring='<div class="spending-ring" style="background:'+(segments.length?'conic-gradient('+segments.join(',')+')':'#f1e8e7')+'"><div class="ring-inner"><small>Dépensé</small><strong>'+money(a.expense)+'</strong></div></div>';
 const legends=cats.map(([n,v])=>'<div class="spending-item"><span class="color-dot" style="background:'+categoryColor('expense',n)+'"></span><span>'+h(n)+'</span><strong>'+money(v)+'</strong></div>').join('');
 const limits=Object.entries(state.limits).filter(([_,v])=>v>0);const budgetRows=[...new Set([...limits.map(([n])=>n),...cats.map(([n])=>n)])].map(n=>{let val=groups[n]||0,limit=Object.hasOwn(state.limits,n)?state.limits[n]:0,max=limit||Math.max(a.expense,1),over=limit&&val>limit;return '<div class="budget-bucket"><div class="category-row"><div class="category-name"><span class="color-dot" style="background:'+categoryColor('expense',n)+'"></span><strong>'+h(n)+'</strong></div><span class="amount-small '+(over?'negative':'')+'">'+money(val)+(limit?' / '+money(limit):'')+'</span></div><div class="progress-track"><div style="width:'+Math.min(100,val/max*100)+'%;background:'+(over?'#b3414b':categoryColor('expense',n))+'"></div></div>'+(limit?'<small class="'+(over?'negative':'')+'">'+(over?'Dépassé de '+money(val-limit):money(limit-val)+' restant')+'</small>':'')+'</div>'}).join('');
 return '<div class="content-grid modern-grid"><section class="card"><div class="card-head"><div><h2>Mes dépenses</h2><p>Par catégorie · avant remboursements</p></div>'+button('Catégories','categories','secondary small')+'</div><div class="spending-layout">'+ring+'<div class="spending-list">'+(legends||'<p class="hint">Tes dépenses apparaîtront ici.</p>')+'</div></div></section><section class="card"><div class="card-head"><div><h2>Mes budgets</h2><p>Montants réalisés ce mois-ci</p></div>'+button('Plafonds','limits','secondary small')+'</div>'+(budgetRows||empty('Aucun budget fixé','Crée des plafonds pour suivre tes dépenses.','limits','Définir un budget'))+'</section></div>';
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
function yearView(){const y=month.slice(0,4);let series=Array.from({length:12},(_,i)=>{let m=y+'-'+String(i+1).padStart(2,'0'); return {m,...totals(getRows(m),true)}}).map(r=>({...r,expense:r.expense-r.refunds}));
 let sum=series.reduce((a,r)=>({income:a.income+r.income,expense:a.expense+r.expense,saving:a.saving+r.saving,left:a.left+r.left}),{income:0,expense:0,saving:0,left:0}), max=Math.max(1,...series.flatMap(r=>[r.income,r.expense+r.saving]));
 return '<div class="kpis">'+kpi('Revenus','↗',sum.income,sum.income,'green')+kpi('Dépenses','↘',sum.expense,sum.expense,'red')+kpi('Épargne','◇',sum.saving,sum.saving,'')+'</div><section class="card"><div class="card-head"><div><h2>Évolution '+y+'</h2><p>Les opérations réalisées uniquement</p></div><div class="row-actions"><button data-action="year-prev">‹ '+(Number(y)-1)+'</button><button data-action="year-next">'+(Number(y)+1)+' ›</button></div></div><div class="legend" style="margin-top:0"><div><span class="color-dot" style="background:#91b79d"></span>Revenus</div><div><span class="color-dot" style="background:#ce94ae"></span>Dépenses + épargne</div></div><div class="year-bars">'+series.map(r=>'<div class="year-bar" title="'+h(monthName(r.m)+' : '+money(r.income)+' / '+money(r.expense+r.saving))+'"><div class="bar-pair"><div style="height:'+r.income/max*100+'%;background:#91b79d"></div><div style="height:'+Math.max(0,r.expense+r.saving)/max*100+'%;background:#ce94ae"></div></div><span>'+h(monthName(r.m).slice(0,3))+'</span></div>').join('')+'</div><div class="table-wrap annual-table"><table><thead><tr><th>Mois</th><th>Revenus</th><th>Dépenses</th><th>Épargne</th><th>Solde</th></tr></thead><tbody>'+series.map(r=>'<tr><td><button class="text-btn" data-action="go-month" data-month="'+r.m+'">'+h(monthName(r.m))+'</button></td><td>'+money(r.income)+'</td><td>'+money(r.expense)+'</td><td>'+money(r.saving)+'</td><td class="'+(r.left<0?'negative':'positive')+'">'+money(r.left)+'</td></tr>').join('')+'</tbody></table></div></section>'}
function bankFold(){
 if(typeof bankCard!=='function')return '';
 const n=Object.keys(state.bank?.review||{}).length;
 return '<details class="joy-fold" id="bank-fold" '+($('#bank-fold')?.open?'open':'')+'><summary><span>Mes comptes bancaires</span>'+(n?'<small>'+n+' à vérifier</small>':'')+'</summary>'+bankCard().replace('<h2>Mes comptes bancaires</h2>','')+'</details>';
}
let civil=false;
function periodRows(){return civil?getRows(month):payCycle().entries}
function periodPicker(){
 const c=payCycle();
 return '<div class="joy-period">'+(civil?monthPicker():'<span>'+h(dateName(c.start))+' → '+(c.remaining>0?h(dateName(c.end))+' estimé':'Paie attendue')+'</span>')+button(civil?'Ma paie':'Mois civil','period-mode','secondary small')+'</div>';
}
function budgetPage(){let rows=periodRows();return header('Mon budget','',(tab==='cycle'?'':tab==='month'||tab==='categories'?periodPicker():monthPicker())+button('+ Opération','add',''))+bankFold()+(state.demo?'<div class="notice"><span>Mode démonstration — montants fictifs. Commence à zéro quand tu es prête.</span>'+button('Vider la démo','clear-demo','secondary small')+'</div>':'')+'<div class="tabs">'+[['cycle','Ma paie'],['month','Vue mensuelle'],['categories','Catégories'],['rules','Récurrences'],['year','Bilan annuel']].map(([v,l])=>'<button class="tab '+(tab===v?'active':'')+'" data-action="tab" data-value="'+v+'">'+l+'</button>').join('')+'</div>'+(tab==='cycle'?cycleView():tab==='categories'?categoryPage():tab==='rules'?recurringView():tab==='year'?yearView():summary(rows)+(!rows.length&&!state.demo?'<div class="demo-row">Tu peux voir un exemple fictif avant de commencer. <button class="text-btn" data-action="demo">Voir un exemple</button></div>':'')+budgetVisuals(rows)+txTable(rows))}
function savingSchedule(g,rows){
 const contributions=rows.filter(r=>r.type==='saving'&&r.recurring&&r.goalId===g.id&&!reserveRow(r));
 const lines=contributions.map(r=>{
  const status=isPegPlan(r)&&r.status!=='done'?'Date indicative · débit attendu':r.estimated?'Estimé':r.status==='done'&&r.date<=today()?'Confirmé':r.date<today()?'À confirmer':'Prévu';
  return '<button class="text-btn joy-schedule" data-action="cycle-edit" data-date="'+h(r.date)+'" data-id="'+h(r.id)+'">'+money(r.amount)+' · '+status+' le '+h(dateName(r.date))+'</button>';
 });
 const dates=new Set();
 const next=[];
 for(const rule of activeRules(currentMonth())){
  if(rule.type!=='saving'||rule.goalId!==g.id||reserveRow(rule)||dates.has(rule.group))continue;
  let m=rule.start>currentMonth()?rule.start:currentMonth();
  for(let i=0;i<24&&(!rule.end||m<=rule.end);i++,m=monthShift(m,1)){
   const r=getRows(m).find(x=>x.recurring&&x.group===rule.group);
   if(!r||r.date<=today()||r.status==='done'||r.type!=='saving'||r.goalId!==g.id||reserveRow(r))continue;
   dates.add(rule.group);next.push(r);break;
  }
 }
 for(const r of next){
  if(!contributions.some(x=>x.id===r.id))lines.push('<div class="joy-schedule">Prochain versement · '+money(r.amount)+(isPegPlan(r)?' · date indicative ':' le ')+h(dateName(r.date))+'</div>');
 }
 if(!lines.length)return '<p class="hint">Aucun versement mensuel programmé.</p>';
 const peg=goalGroup(g)==='la-poste',linked=state.bank?.pegMatch?.goalId===g.id;
 return '<div class="hint">Versements mensuels</div>'+lines.join('')+(peg?
  '<p class="hint">'+(linked?'Libellé reconnu · même montant et même compte. Le solde suit la date du débit bancaire.':'À la première importation, associe le débit à ton PEG pour reconnaître les suivants.')+'</p>'+
  (linked?button('Oublier le libellé','bank-peg-forget','secondary small'):''):'');

}
function cafPlan(){
 const goals=state.goals.filter(g=>goalGroup(g)==='personal');
 if(!goals.length)return toast('Ajoute ton Livret Jeune dans Épargne.',true);
 const goal=goals.find(g=>/livret jeune/i.test(g.title));
 const active=activeRules(currentMonth()).filter(r=>r.cafLink||r.cafBenefit);
 if(active.length){
  dialog('CAF et Livret Jeune',active.map(r=>'<p>'+h(r.title)+' · '+money(r.amount)+' le '+r.day+'</p>').join('')+'<p>Modifie ces prévisions dans Budget → Récurrences. Associe chaque mouvement bancaire à son échéance.</p>','Fermer');
  onSubmit=()=>$('#dialog').close();return;
 }
 const m=currentMonth(),first=occurrenceDate(m,5)<today()?monthShift(m,1):m;
 const moneyInput='required min="0.01" max="1000000" step="0.01" inputmode="decimal"';
 dialog('CAF et Livret Jeune','<p>Chaque mois à partir du '+h(fullDate(occurrenceDate(first,5)))+'.</p>'+
  field('CAF prévue (€)','benefit','number','',moneyInput)+field('Versement au livret (€)','deposit','number','',moneyInput)+
  select('Livret crédité','goal',[['','Choisir un livret'],...goals.map(g=>[g.id,g.title])],goal?.id||'')+
  field('Solde disponible juste avant ta dernière paie (€)','carry','number',payCycle().carry/100,'step="0.01" min="-100000000" max="100000000" required')+
  '<p class="hint">Indique 0 si tu repars de zéro. Le solde sera ensuite reporté à chaque paie. Ces prévisions ne déclenchent aucun virement. À l’import, associe les deux opérations pour les confirmer.</p>','Programmer dans Joy');
 onSubmit=fd=>{
  const amount=cents(fd.get('benefit')),deposit=cents(fd.get('deposit')),id=fd.get('goal'),carry=cents(fd.get('carry'));
  const selected=state.goals.find(g=>g.id===id&&goalGroup(g)==='personal');
  if(!selected||![amount,deposit,carry].every(Number.isSafeInteger)||deposit<=0||deposit>amount||amount>1e8||Math.abs(carry)>1e10)return err('Vérifie le livret et les montants.');
  const overlap=r=>(r.type==='income'&&(/\bcaf\b/i.test(r.title)||r.category==='Aides'&&r.amount===amount))||(r.type==='saving'&&r.goalId===id&&r.amount===deposit);
  if(activeRules(first).some(r=>r.cafBenefit||r.cafLink||overlap(r))||getRows(first).some(overlap))return err('Une prévision ou opération similaire existe déjà. Vérifie Budget → Récurrences avant de continuer.');
  const group=uid(),base={start:first,end:'',day:5,note:''};
  const next={...state,rules:[...state.rules,
   {...base,id:uid(),group,type:'income',title:'CAF',category:'Aides',amount,goalId:'',cafBenefit:true},
   {...base,id:uid(),group:uid(),type:'saving',title:selected.title,category:'Livret Jeune',amount:deposit,goalId:id,cafLink:group}]};
  const c=payCycle();
  if(c.confirmed&&(!state.carryAnchor||carry!==c.carry))next.carryAnchor={date:c.start,amount:carry};
  if(!validBackup(next))return err('Configuration invalide. Aucune modification.');
  state=next;$('#dialog').close();civil=false;month=currentMonth();save('Prévisions enregistrées');
 };
}
function savingsPage(){
 const rows=periodRows(),a=totals(rows),b=totals(rows.filter(r=>r.date<=today()),true);
 const until=civil?month:currentMonth();
 const total=state.goals.reduce((sum,g)=>sum+goalBalance(g.id,until),0);
 const groups=SAVING_GROUPS.map(group=>{
  const accounts=state.goals.filter(g=>goalGroup(g)===group.id);
  const sum=accounts.reduce((v,g)=>v+goalBalance(g.id,until),0);
  const cards=accounts.map(g=>{
   const balance=goalBalance(g.id,until),target=g.target,actual=g.snapshot&&monthOf(g.snapshot.date)<=until;
   return '<div class="saving-account"><div class="account-heading"><h3>'+h(g.title)+'</h3><button class="text-btn" data-action="edit-goal" data-id="'+h(g.id)+'" aria-label="Modifier '+h(g.title)+'">Modifier</button></div><div class="account-balance">'+money(balance)+'</div>'
   +savingSchedule(g,rows)
   +'<small class="source-label">'+(actual&&(g.flowing||goalGroup(g)==='personal')?'Suivi depuis le '+h(g.snapshot.date):actual?'Solde saisi · '+h(dateName(g.snapshot.date)):goalGroup(g)==='la-poste'?'Solde estimé, abondement net inclus':'Solde calculé · virements réalisés')+'</small>'+(target?'<small>Objectif : '+money(target)+'</small><div class="progress-track"><div style="width:'+Math.min(100,balance/target*100)+'%"></div></div><small>'+Math.round(balance/target*100)+' % · '+(balance>=target?'Objectif atteint':money(target-balance)+' restant')+'</small>':'<small>Solde suivi, sans objectif fixé</small>')
   +(goalGroup(g)==='trade-republic'?tradeLog(g):'')+(g.matchHistory?'<p class="hint">Abondement déjà inclus au '+h(g.matchHistory.date)+' · '+money(g.matchHistory.included)+'</p>':'')
   +'<div class="account-actions">'+button('Actualiser','update-balance','secondary small','data-id="'+h(g.id)+'"')+button('+ Virement','goal-transfer','secondary small','data-id="'+h(g.id)+'"')+'</div></div>';
  }).join('');
  return '<section class="card saving-group"><div class="group-heading"><span class="group-icon">'+icon(group.icon)+'</span><div><h2>'+h(group.label)+'</h2><small>'+h(group.description)+'</small></div></div><div class="group-total-label">Solde suivi</div><div class="group-total">'+money(sum)+'</div>'+cards+(!accounts.length?'<p class="group-empty">Ajoute un compte ou un placement pour suivre ton épargne ici.</p>':'')+button('+ Ajouter un compte','add-goal','secondary small account-add','data-group="'+h(group.id)+'"')+'</section>';
 }).join('');
 const unassigned=rows.filter(r=>!reserveRow(r)&&r.type==='saving'&&(!r.goalId||!state.goals.some(g=>g.id===r.goalId))).reduce((sum,r)=>sum+r.amount,0);
 return header('Mon épargne','',periodPicker()+button('+ Compte','add-goal',''))
  +'<div class="saving-metrics">'+[['◇',civil?'Prévu ce mois-ci':'Prévu ce cycle',a.saving],['✓','Épargne à date',b.saving],['↑','Total suivi',total]].map(([symbol,label,value])=>'<div class="saving-metric"><span aria-hidden="true">'+symbol+'</span><b>'+label+'</b><strong>'+money(value)+'</strong></div>').join('')+'</div>'
  +'<details id="auto-fold" class="joy-fold" '+($('#auto-fold')?.open?'open':'')+'><summary>Versements automatiques</summary>'+(state.goals.some(g=>g.flowing)?'<p>PEA estimé à échéance. PEG réservé au budget et ajouté à l’épargne après confirmation. Gère les montants dans Budget → Récurrences.</p>':button('Configurer PEA et PEG','setup-savings',''))+'<p class="hint">Gère ta réserve dans Budget → Ma paie → Ma réserve de charges.</p></details>'
  +button('CAF et Livret Jeune','caf-plan','secondary small')
  +'<div class="saving-groups">'+groups+'</div>'
  +(unassigned?'<div class="notice savings-note"><span>'+money(unassigned)+' de virements sur cette période ne sont associés à aucun compte. Pour les catégoriser, modifie ces opérations dans le budget et sélectionne le compte associé.</span>'+button('Voir le budget','nav','secondary small','data-page="budget"')+'</div>':'')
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
function render(){if(vault&&!vaultIsOpen())return;navRender();let content=page==='home'?homeScreen():page==='budget'?budgetPage():page==='savings'?savingsPage():page==='tasks'?tasksPage():page==='planner'?plannerPage():settingsPage();$('#main').innerHTML=(!storageOK?'<div class="notice">Le stockage local est indisponible. Exporte tes données avant de fermer l’application.</div>':'')+content;}
function dialog(title,content,submit='Enregistrer',deleteAction='',deleteId=''){if(vault&&!vaultIsOpen())return;let d=$('#dialog');if(d.open)d.close();d.innerHTML='<form id="dialog-form"><div class="dialog-head"><h2>'+h(title)+'</h2><button type="button" class="icon-btn" data-action="close" aria-label="Fermer">×</button></div><div class="dialog-content">'+content+'<div class="form-error" id="form-error" role="alert"></div></div><div class="dialog-footer">'+(deleteAction?'<button type="button" class="btn secondary delete" data-action="'+deleteAction+'" data-id="'+h(deleteId)+'">Supprimer</button>':'')+'<button type="button" class="btn secondary" data-action="close">Annuler</button><button class="btn" type="submit">'+h(submit)+'</button></div></form>';d.showModal()}
function field(label,name,type,value='',extra=''){return '<div class="field"><label for="f-'+name+'">'+h(label)+'</label><input id="f-'+name+'" name="'+name+'" type="'+type+'" value="'+h(value)+'" '+extra+'></div>'}
function select(label,name,options,selected){return '<div class="field"><label for="f-'+name+'">'+h(label)+'</label><select id="f-'+name+'" name="'+name+'">'+options.map(([v,l])=>'<option value="'+h(v)+'" '+(selected===v?'selected':'')+'>'+h(l)+'</option>').join('')+'</select></div>'}
function categoryOptions(type){return categoryEntries(type).map(c=>c.name)}
let onSubmit=null;
const err=msg=>{const el=$('#form-error');if(el)el.textContent=msg;return false};
function categoryStyleControl(type,name){
 if(!name)return '';
 const c=categoryEntries(type).find(c=>c.name===name)||{color:'#d82669',symbol:symbolFor(type,name)};
 return '<button type="button" class="text-btn tx-style-btn" data-action="tx-style" aria-expanded="false" aria-controls="tx-style">'+categoryBadge(c)+'<span>Modifier l’icône et la couleur</span></button>'+
 '<fieldset id="tx-style" hidden disabled><p class="hint">Ce changement s’appliquera à toutes les opérations de cette catégorie.</p>'+
 field('Couleur','styleColor','color',c.color)+symbolPicker(c.symbol,'styleSymbol')+'</fieldset>';
}
function applyTransactionCategory(fd,type,name){
 if(!Object.hasOwn(types,type)||!safeCategoryName(name))return err('Choisis une catégorie.');
 if(fd.has('newCategory')){
  if(reserveRow({category:name}))return err('Choisis « Virement dépenses fixes » dans la liste pour un transfert interne.');
  if(!saveCategory(type,name,fd.get('newColor'),'',fd.get('symbol')))return err('Vérifie le nom, la couleur et l’icône. Si la catégorie existe déjà, sélectionne-la dans la liste.');
 }else if(fd.has('styleColor')&&!saveCategory(type,name,fd.get('styleColor'),name,fd.get('styleSymbol'))){
  return err('Choisis une icône et une couleur valides.');
 }
 return true;
}
function transactionCategory(type,current=''){
 const names=categoryOptions(type);
 if(current&&!names.includes(current))names.push(current);
 const choices=names.sort((a,b)=>a.localeCompare(b,'fr')).map(n=>[n,n]);
 return '<div id="tx-existing">'+select('Catégorie','category',[['','Choisir une catégorie'],...choices],current)+'<div id="tx-customize">'+categoryStyleControl(type,current)+'</div></div>'+
 '<button type="button" class="text-btn" data-action="tx-category" aria-expanded="false" aria-controls="tx-create">+ Créer une catégorie</button>'+
 '<fieldset id="tx-create" hidden disabled style="margin:0;padding:0;border:0;min-width:0">'+
 field('Nom de la catégorie','newCategory','text','','required maxlength="120" autocomplete="off" placeholder="Ex. Sorties"')+
 field('Couleur','newColor','color','#d82669')+symbolPicker(symbolFor(type,''))+
 '<p class="hint">La catégorie sera créée et appliquée en enregistrant l’opération.</p></fieldset>';
}
function toggleTransactionCategory(b){
 const panel=$('#tx-create'),creating=panel.hidden;
 panel.hidden=panel.disabled=!creating;
 $('#tx-existing').hidden=$('#f-category').disabled=creating;
 b.setAttribute('aria-expanded',String(creating));
 b.textContent=creating?'‹ Choisir une catégorie existante':'+ Créer une catégorie';
 if(creating)$('#f-newCategory').focus();
 else $('#f-category').focus();
}
function chooseCategory(type){
 const wrap=$('#tx-category');
 if(!wrap)return;
 wrap.innerHTML=transactionCategory(type);
 const goal=$('#goal-field');if(goal){goal.hidden=type!=='saving';$('#f-goalId').value='';}
}
function openTransaction(row=null,opts={}){
 let type=opts.type||row?.type||'expense', date=row?.date|| (!civil||month===currentMonth()?today():month+'-01'), goalId=opts.goalId||row?.goalId||'';
 if(opts.rule&&row?.start)date=occurrenceDate(row.start>month?row.start:month,row.day);
 let rec=opts.rule||row?.recurring;
 let title=opts.rule?(row?'Modifier la règle':'Nouvelle règle mensuelle'):(row?'Modifier l’opération':'Nouvelle opération');
 let content=select('Type','type',Object.entries(types),type)+field('Libellé','title','text',row?.title||'','required maxlength="120" placeholder="Ex. Salaire, courses, loyer"')+'<div class="field-grid">'+field('Montant (€)','amount','number',row?row.amount/100:'','required min="0.01" max="10000000000" step="0.01" inputmode="decimal"')+field(rec?'Date / jour mensuel':'Date','date','date',date,'required min="1900-01-01" max="2199-12-31" '+(row?.recurring&&!opts.rule?'readonly':''))+'</div><div id="tx-category">'+transactionCategory(type,row?.category||(goalId?state.goals.find(g=>g.id===goalId)?.title:'')||'')+'</div><div id="goal-field" '+(type!=='saving'&&!isWithdrawal(row||{})?'hidden':'')+'>'+select('Compte d’épargne associé','goalId',[['','Aucun compte'],...state.goals.map(g=>[g.id,groupName(g)+' · '+g.title])],goalId)+'</div>'+(!opts.rule?select('Statut','status',[['done','Réalisé'],['planned','Prévu']],row?.status||'done'):'')+field('Note (facultative)','note','text',row?.note||'','maxlength="500"');
 if(!row&&!opts.rule)content+='<label class="checkline"><input type="checkbox" name="repeat"><span>Répéter tous les mois<small>Les occurrences futures seront prévues jusqu’à confirmation.</small></span></label>';
 if(row?.recurring&&!opts.rule)content+='<div class="label">Appliquer les modifications</div><div class="choice"><label><input type="radio" name="scope" value="one" checked> Ce mois uniquement</label><label><input type="radio" name="scope" value="future"> Ce mois et les suivants</label></div>';
 if(opts.rule&&row)content+='<p class="hint">Les changements prennent effet à la date choisie, sans modifier les mois précédents.</p>';
 dialog(title,content,'Enregistrer',row&&!opts.rule?'delete-tx':'',row?.id||'');
 onSubmit=fd=>{
  const creating=fd.has('newCategory');
  let t={id:row&&!row.recurring&&!opts.rule?row.id:uid(),type:fd.get('type'),title:fd.get('title').trim(),amount:cents(fd.get('amount')),date:fd.get('date'),category:(fd.get(creating?'newCategory':'category')||'').trim(),note:fd.get('note').trim(),goalId:fd.get('type')==='saving'?fd.get('goalId')||'':'',status:opts.rule?'planned':fd.get('status')};
  if(!t.title||!safeCategoryName(t.category)||!Number.isSafeInteger(t.amount)||t.amount<=0||!t.date)return err('Renseigne tous les champs requis.');
  if(opts.rule&&row&&monthOf(t.date)<row.start)return err('La date ne peut pas précéder le début de la règle.');
  if(!applyTransactionCategory(fd,t.type,t.category))return false;
   if(row?.scheduled)t.scheduled=true;
   if(row?.cafBenefit&&t.type==='income')t.cafBenefit=true;
   if(row?.cafLink&&t.type==='saving')t.cafLink=row.cafLink;
   if(row?.internalTransfer&&(isWithdrawal(t)||t.type==='saving'))t.internalTransfer=true;
   if(isWithdrawal(t))t.goalId=fd.get('goalId')||'';
   if(row&&!opts.rule&&fd.get('scope')!=='future'){
    if(row.coveredBill&&t.type!=='income'&&!reserveRow(t))t.coveredBill=true;
    if(reserveRow(row)&&reserveRow(t)){
     if(row.fundsBills&&t.type!=='income')t.fundsBills=true;
     if(row.originalCategory)t.originalCategory=row.originalCategory;
    }
   }
   if(row&&(isPegPlan(row)||row.internalTransfer||isWithdrawal(t)||reserveRow(row)||reserveRow(t))){
    for(const key of ['bankMerchant','bankId','bankSource'])if(row[key])t[key]=row[key];
   }else if(row&&typeof bankLearn==='function')bankLearn(row,t);
  let m=monthOf(t.date);
  if(opts.rule){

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
 return '<span aria-hidden="true" style="display:inline-grid;place-items:center;flex:none;width:36px;height:36px;border-radius:13px;background:'+color+'30;color:color-mix(in srgb,'+color+' 86%,black)">'+icon(symbol)+'</span>';
}
function symbolPicker(selected,group='symbol'){
 if(typeof document.createElement==='function'&&!$('#joy-choice-style')){
  const style=document.createElement('style');style.id='joy-choice-style';
  style.textContent='.joy-choice{position:relative;display:grid;place-items:center;min-height:48px;cursor:pointer;border-radius:14px;background:#f3f4f6;color:#242429}.joy-choice svg{width:24px;height:24px}.joy-choice input[type=radio]{position:absolute;inset:0;opacity:0;width:100%;height:100%;margin:0;cursor:pointer}.joy-choice:has(:checked){background:#ffda12;box-shadow:inset 0 0 0 2px #242429}.joy-choice:focus-within{outline:2px solid #006e75;outline-offset:2px}';
  document.head.append(style);
 }
 return '<fieldset style="border:0;padding:0;margin:16px 0"><legend style="margin-bottom:10px;font-weight:600">Icône</legend><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(46px,1fr));gap:8px">'+Object.entries(categorySymbols).map(([k,label])=>'<label class="joy-choice" title="'+label+'"><input type="radio" name="'+group+'" value="'+k+'" aria-label="'+label+'" '+(selected===k?'checked':'')+'>'+icon(k)+'</label>').join('')+'</div></fieldset>';
}

function categoryEntries(type){
 const names=['Virement dépenses fixes',...defaults[type],...(state.categories||[]).filter(c=>c.type===type).map(c=>c.name),...state.transactions.filter(t=>t.type===type).map(t=>t.category),...state.rules.filter(t=>t.type===type).map(t=>t.category),...Object.values(state.overrides).filter(t=>t&&t.type===type).map(t=>t.category),...(type==='expense'?Object.keys(state.limits):[])];
 return [...new Set(names)].filter(safeCategoryName).map((name,i)=>({name,type,symbol:(state.categories||[]).find(c=>c.type===type&&c.name===name)?.symbol||symbolFor(type,name),color:(state.categories||[]).find(c=>c.type===type&&c.name===name)?.color||({briefcase:'#f32670',home:'#3958ef',swap:'#d66e00',calendar:'#cb7000',piggy:'#cd2263',train:'#3958ef',cart:'#008675'})[symbolFor(type,name)]||colors[i%colors.length],builtin:defaults[type].includes(name)||reserveRow({category:name})}));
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
 const rows=periodRows(),spent=Object.create(null);rows.filter(t=>!reserveRow(t)&&t.type==='expense'&&t.status==='done').forEach(t=>spent[t.category]=(spent[t.category]||0)+t.amount);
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
 let b=e.target.closest('[data-action]');if(!b)return;e.preventDefault();let a=b.dataset.action,id=b.dataset.id,row=id?(page==='budget'&&tab==='month'?periodRows():getRows(month)).find(r=>r.id===id):null;
 if(!vaultIsOpen())return;
 switch(a){
 case 'tx-style':{
  const panel=$('#tx-style'),show=panel.hidden;
  panel.disabled=panel.hidden=!show;
  b.setAttribute('aria-expanded',String(show));
  b.lastElementChild.textContent=show?'Annuler la personnalisation':'Modifier l’icône et la couleur';
  break;
 }
 case 'tx-category':toggleTransactionCategory(b);break;
 case 'carry':setCarry();break;
 case 'caf-plan':cafPlan();break;
 case 'period-mode':civil=!civil;month=currentMonth();render();break;
 case 'reserve':manageReserve();break;
 case 'profile':joyProfile();break;
 case 'all-cycle':page='budget';tab='cycle';render();window.scrollTo(0,0);break;
 case 'cycle-edit':{const item=getRows(monthOf(b.dataset.date)).find(t=>t.id===id);if(item){if(civil)month=monthOf(item.date);openTransaction(item);}break}
 case 'vault-lock':vaultLock();break;
 case 'nav':if(['savings','budget'].includes(b.dataset.page)){civil=false;month=currentMonth()}if(page==='home'&&b.dataset.page==='budget')tab='cycle';page=b.dataset.page;render();window.scrollTo(0,0);break;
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
 case 'go-month':civil=true;month=b.dataset.month;tab='month';render();break;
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
document.addEventListener('change',e=>{if(!vaultIsOpen())return;let t=e.target;if(t.id==='f-type'){chooseCategory(t.value);}
 if(t.id==='f-category'&&$('#tx-customize')){
  const type=$('#f-type').value;
  $('#tx-customize').innerHTML=categoryStyleControl(type,t.value);
  if($('#goal-field'))$('#goal-field').hidden=type!=='saving'&&!isWithdrawal({type,category:t.value});
 }
 if(t.id==='f-decision'&&$('#review-new')){
  const panel=$('#review-new');panel.disabled=panel.hidden=t.value!=='new';
  const transfer=$('#review-transfer');if(transfer)transfer.disabled=transfer.hidden=t.value!=='transfer';
 }
 if(t.dataset.task){state.tasks=state.tasks.map(x=>x.id===t.dataset.task?{...x,done:t.checked}:x);save()}if(t.id==='plan-date'&&t.value){planDate=t.value;render()}});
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

/* DM Sans
Copyright 2014 The DM Sans Project Authors (https://github.com/googlefonts/dm-fonts)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
*/
if(typeof document.createElement==='function'&&document.head){
 const style=document.createElement('style');style.textContent=`:root{--ink:#121316;--muted:#595c66;--bg:white;--line:#e6e7ea;--accent:#d91459;--primary:#cf1057}
body,body button,body input,body select,body textarea,body h1,body h2,body h3,body .brand-name,body .hero .big,body .amount,body .account-balance{font-family:"DM Sans",system-ui,sans-serif;letter-spacing:-.02em}
body,#joy-app,body .app-nav,body main,body .mobile-nav{background:#fff;color:#131418}
body .app-nav{border-bottom:1px solid #eee;box-shadow:none}
body .horizontal-nav .nav-button.active,body .tab.active{background:#fff0f5;color:#aa114b}
body .btn:not(.secondary):not(.delete){background:#cf1057;color:white}
body .card,body .saving-group,body .kpi{background:white;border:1px solid #e6e7ea;box-shadow:none;border-radius:20px}
body .hero{background:#f4f6ff;color:#15182e;border:0;box-shadow:none}
body .hero *{color:#15182e!important;border-color:#cdd3e8}
body .hero .big{font-size:clamp(32px,6vw,52px)}
body input,body select,body textarea{font-size:16px}
body .brand-button .brand-name{font-size:19px;font-weight:400;letter-spacing:-.04em}
body .brand-button .joy-mark{border-radius:24%}
#tx-category{min-width:0;margin-bottom:12px}
#tx-category .text-btn{padding:0;min-height:44px;font-size:15px}
#tx-existing .field{margin-bottom:0}
#tx-category select,#tx-create input:not([type=radio]){font-size:16px;max-width:100%;min-width:0}
#tx-style,#review-new{padding:0;margin:0;min-width:0;border:0}
#tx-category .tx-style-btn{display:flex;align-items:center;gap:10px;margin-top:8px}
#tx-style .hint{margin:8px 0 12px}
#tx-style input[type=color],#tx-create input[type=color]{height:44px;padding:5px}
#dialog-form .field-grid:has(#f-date) {grid-template-columns:repeat(2,minmax(0,1fr))}
#dialog-form .field-grid:has(#f-date)>* ,#f-date{min-width:0;max-width:100%}
.joy-period,.joy-schedule{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:14px}
.joy-schedule{color:#384c91;margin:8px 0;font-weight:600}
.saving-account details{margin:12px 0}
.joy-fold{margin:0 0 15px;border-bottom:1px solid #e6e7ea}
.joy-fold summary{display:flex;align-items:center;gap:8px;cursor:pointer;min-height:44px;font-size:15px;font-weight:650;list-style:none}
.joy-fold summary::-webkit-details-marker{display:none}
.joy-fold summary:after{content:"";width:7px;height:7px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg);margin:0 6px 4px auto}
.joy-fold[open] summary:after{transform:rotate(225deg);margin-bottom:-4px}
.joy-fold small{color:#b71655}
.joy-reserve{padding-bottom:18px}
#dialog-form label[for^="f-reserve"]{overflow-wrap:anywhere;line-height:1.45}
.saving-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:0 0 12px}
.saving-metric{display:grid;grid-template-rows:auto 1fr auto;gap:7px;border:1px solid #e4e6ea;border-radius:17px;padding:13px clamp(6px,2.1vw,18px);min-width:0;container-type:inline-size}
.saving-metric span{display:grid;place-items:center;background:#e6f4eb;color:#306746;border-radius:50%;font-size:14px;font-weight:700;width:22px;height:22px}
.saving-metric:first-child span{background:#ffedf4;color:#ae265d}
.saving-metric b{font-size:clamp(11px,3vw,14px);line-height:1.28;color:#54555a}
.saving-metric strong{font-size:16px;font-size:min(23px,20cqi);letter-spacing:-.05em;line-height:1.2;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
@supports(grid-template-rows:subgrid){.saving-metric{grid-row:span 3;grid-template-rows:subgrid}}
.joy-home{max-width:680px;margin:auto;font-size:16px;line-height:1.4;letter-spacing:-.02em}
.joy-home h2{font-size:19px;line-height:1.3;font-weight:700;letter-spacing:-.04em;margin:0}
.joy-home section{padding:21px 0 11px;border-top:1px solid #e4e6ea}
.joy-home .text-btn{color:#50515a;font-size:14px;font-weight:400;min-height:40px;padding:0}
.joy-home .joy-sum{padding:12px 0 26px}
.joy-caption{font-size:16px;color:#43444b}
.joy-total{display:block;font-size:clamp(35px,11.8vw,56px);line-height:1.15;letter-spacing:-.055em;margin:7px 0;overflow-wrap:anywhere}
.joy-between,.joy-more{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
.joy-between b{font-size:18px;color:#2146ba}
.joy-between>span{font-size:14px;color:#54555a}
.joy-meter{display:flex;height:10px;border-radius:20px;overflow:hidden;background:#eee;margin:23px 0 14px}
.joy-key{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.joy-key>div:nth-child(2){justify-self:center}
.joy-key>div:last-child{justify-self:end}
.joy-key span{display:flex;align-items:center;gap:6px;font-size:clamp(12px,3.55vw,15px);color:#454650}
.joy-key i{width:9px;height:9px;border-radius:50%}
.joy-key strong{display:block;margin-top:3px;font-size:clamp(14px,4.35vw,19px);letter-spacing:-.035em;overflow-wrap:anywhere}
.joy-row{display:grid;grid-template-columns:40px minmax(0,1fr) auto;align-items:center;gap:12px;padding:12px 0;min-height:68px;background:white;border:0;text-align:left;width:100%;font-size:16px;color:inherit;line-height:1.3}
.joy-row+.joy-row{border-top:1px solid #eeeff1}
.joy-row span{min-width:0;overflow-wrap:anywhere}
.joy-row>span:first-child{width:40px!important;height:40px!important}
.joy-row small{display:block;color:#575962;font-size:13px;margin-top:3px}
.joy-row>strong{font-size:17px}
.joy-more{padding-top:12px}
#joy-app .mobile-nav{grid-template-columns:repeat(5,minmax(0,1fr));border-radius:0;border:0;border-top:1px solid #e8e8ec;box-shadow:none;left:0;right:0;bottom:0;width:100%;padding:7px 6px calc(7px + env(safe-area-inset-bottom))}
#mobile-nav button{background:transparent;color:#202126;min-width:0;font-size:clamp(10px,2.95vw,13px);padding:5px 0;line-height:1.35;gap:5px}
#mobile-nav .nav-svg{height:25px;width:25px;stroke-width:1.9}
#mobile-nav button:nth-child(2) svg{transform:rotate(-9deg)}
#mobile-nav button:nth-child(4) svg{transform:rotate(-5deg)}
#mobile-nav .active svg,.horizontal-nav .active svg{color:#f32670;fill:#ffdae7}
#mobile-nav button:first-child.active svg{fill:#f32670}
#mobile-nav button.active{font-weight:bold}
@media(max-width:900px){#joy-app .mobile-nav{display:grid}#desktop-nav{display:none}body main{padding:12px 20px calc(104px + env(safe-area-inset-bottom));width:100%;max-width:100%}body .app-nav-inner{padding:12px 20px}body .app-nav{border:0}body .app-nav .icon-btn,body .app-nav .vault-lock-btn{border:0;background:white;box-shadow:none}body .app-nav-actions{gap:4px}body .header-tools{flex-wrap:wrap}body .tabs{overflow:auto}}
@media(max-width:365px){body main{padding-inline:14px}.joy-row{font-size:14px;gap:8px}.joy-row>strong,.joy-between b{font-size:15px}.joy-home h2{font-size:17px}.joy-between>span{font-size:12px}body .app-nav-inner{padding-inline:14px}}
#mobile-nav button{display:flex;flex-direction:column;align-items:center;justify-content:center}
#joy-app .mobile-nav{gap:0}
body .brand-button .brand-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:37vw}
@media(min-width:901px) and (max-width:1170px){body .app-nav .local-status{display:none}body .horizontal-nav .nav-button{padding:9px;font-size:13px}body .brand-button .brand-name{max-width:15vw}}
`;document.head.append(style);
 if(typeof FontFace==='function'&&document.fonts)document.fonts.add(new FontFace('DM Sans',Uint8Array.from(atob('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'),c=>c.charCodeAt(0)),{weight:'400'}));
 if(typeof FontFace==='function'&&document.fonts)document.fonts.add(new FontFace('DM Sans',Uint8Array.from(atob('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'),c=>c.charCodeAt(0)),{weight:'700'}));
}
