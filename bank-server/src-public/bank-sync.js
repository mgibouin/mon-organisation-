/* Joy – synchronisation bancaire volontaire, données budgétaires locales. */
let bankBusy=false,bankMessage='',bankRemote=[],bankReady=false,bankMode='SANDBOX',bankBlocked=false;
function bankData(){
  if(!state.bank||typeof state.bank!=='object'||Array.isArray(state.bank))state.bank={};
  const b=state.bank;
  for(const key of ['seen','learned','review','balances','ignored'])if(!b[key]||typeof b[key]!=='object'||Array.isArray(b[key]))b[key]={};
  return b;
}
async function bankRequest(path,data){
  if(bankBlocked)throw Error('Connexion bancaire réelle désactivée.');
  if(!vaultIsOpen())throw Error('Coffre verrouillé.');const epoch=vaultEpoch;
  const result=await fetch('/api'+path,{method:data===undefined?'GET':'POST',headers:{...(data===undefined?{}:{'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(60000)});
  if(result.status===401||result.status===403)throw Error('Connexion privée expirée. Recharge Joy pour te reconnecter.');
  const json=await result.json();
  if(!vaultIsOpen()||epoch!==vaultEpoch)throw Error('Coffre verrouillé.');
  if(!result.ok)throw Error(json.error||'Connexion bancaire indisponible.');
  return json;
}
function bankNorm(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\d+/g,' ').replace(/[^a-z ]/g,' ').trim().replace(/ +/g,' ')}
function bankMerchant(t){return t.direction+'|'+bankNorm(t.title||t.detail).slice(0,100)}
function bankCategorize(t){
  const learned=Object.hasOwn(bankData().learned,bankMerchant(t))?bankData().learned[bankMerchant(t)]:null;
  if(learned&&['income','expense','saving'].includes(learned.type)&&typeof learned.category==='string'&&learned.category)return learned;
  const text=bankNorm(t.title+' '+t.detail),m=String(t.mcc||'');
  if(t.direction==='credit'){
    if(/\b(remboursements?|cpam|refund)\b/.test(text))return {type:'income',category:'Remboursements'};
    if(/\b(salaire|paie|urssaf|laposte|la poste)\b/.test(text))return {type:'income',category:'Salaire'};
    if(/\b(caf|apl|allocations)\b/.test(text))return {type:'income',category:'Aides'};
    return {type:'income',category:'Autres revenus'};
  }
  if(/\b(livret|epargne|pea|peg|trade republic)\b/.test(text))return {type:'saving',category:'Autre épargne'};
  const rules=[
    ['Courses',/\b(carrefour|leclerc|intermarche|lidl|aldi|auchan|super u|monoprix|picard|netto|biocoop)\b/,['5411','5422','5441','5451','5462','5499']],
    ['Transport',/\b(sncf|naolib|tan|totalenergies|essence|uber|parking|peage|shell|bp)\b/,['4111','4112','4121','4131','5541','5542','7512','7523']],
    ['Santé',/\b(pharmacie|doctolib|medecin|dentiste|laboratoire|opticien)\b/,['5912','8011','8021','8041','8042','8043','8099']],
    ['Abonnements',/\b(netflix|spotify|deezer|openai|chatgpt|disney|apple com bill|basic fit|amazon prime)\b/,['4899']],
    ['Logement',/\b(loyer|edf|engie|eau|veolia)\b/,['4900','6513']],
    ['Restaurants',/\b(mcdonald|burger king|restaurant|deliveroo|ubereats|uber eats|kfc|boulangerie|starbucks)\b/,['5812','5814','5813']],
    ['Shopping',/\b(zara|h m|vinted|sephora|ikea|amazon|asos|parfois|shein)\b/,['5311','5651','5661','5691','5945','5977']],
    ['Loisirs',/\b(cinema|ugc|pathe|fnac|decathlon|zoo|theatre)\b/,['7832','7922','7991','7996','7997','7999']],
    ['Vacances',/\b(booking|airbnb|fram|hotel|air france|ryanair|easyjet)\b/,['4722','7011','4511']]
  ];
  for(const [category,rx,mcc] of rules)if(rx.test(text)||mcc.includes(m))return {type:'expense',category};
  return {type:'expense',category:'Autres dépenses'};
}
function bankLearn(row,next){
  if(!/^(debit|credit)\|[a-z ]{1,100}$/.test(row?.bankMerchant||'')||!/^bank-[a-f0-9]{64}$/.test(row?.bankId||'')||!next.category||!['income','expense','saving'].includes(next.type))return;
  next.bankMerchant=row.bankMerchant;next.bankId=row.bankId;next.bankSource=row.bankSource;
  bankData().learned[row.bankMerchant]={type:next.type,category:next.category,goalId:next.goalId||''};
}
function validateBankBackup(b){
  if(!b||typeof b!=='object'||Array.isArray(b))return false;
  const obj=(o,fn,max=100000)=>o===undefined||!!(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length<=max&&Object.entries(o).every(([k,v])=>fn(k,v)));
  const txt=(v,n)=>typeof v==='string'&&v.length<=n;
  const bid=k=>/^bank-[a-f0-9]{64}$/.test(k), aid=k=>/^[a-f0-9]{64}$/.test(k);
  const ts=v=>v===undefined||v===null||(txt(v,35)&&Number.isFinite(Date.parse(v)));
  return (b.primary===undefined||b.primary===''||aid(b.primary))&&
    (b.from===undefined||/^\d{4}-\d{2}-\d{2}$/.test(b.from))&&ts(b.lastSync)&&ts(b.lastAttempt)&&
    (b.pegMatch===undefined||(b.pegMatch&&txt(b.pegMatch.title,120)&&txt(b.pegMatch.group,150)&&txt(b.pegMatch.goalId,150)&&txt(b.pegMatch.account,64)&&Number.isSafeInteger(b.pegMatch.amount)&&b.pegMatch.amount>0))&&
    (b.preview===undefined||(b.preview&&aid(b.preview.account)&&/^\d{4}-\d{2}-\d{2}$/.test(b.preview.day)&&Number.isFinite(Date.parse(b.preview.day))&&
      Array.isArray(b.preview.rows)&&b.preview.rows.length<=1000&&b.preview.rows.every(validPreview)&&typeof b.preview.hasBalance==='boolean'))&&
    obj(b.seen,(k,v)=>bid(k)&&v===true)&&
    obj(b.learned,(k,v)=>/^(debit|credit)\|[a-z ]{0,100}$/.test(k)&&v&&['income','expense','saving'].includes(v.type)&&txt(v.category,120)&&txt(v.goalId||'',150),10000)&&
    obj(b.ignored,(k,v)=>bid(k)&&bankValidTx(v)&&v.id===k&&txt(v.source,250),10000)&&
    obj(b.review,(k,v)=>bid(k)&&bankValidTx(v)&&v.id===k&&txt(v.source,250),10000)&&
    obj(b.balances,(k,v)=>aid(k)&&v&&txt(v.bank,120)&&txt(v.name,120)&&Number.isSafeInteger(v.amount)&&Math.abs(v.amount)<=1000000000000&&['CLBD','ITBD','CLAV','ITAV'].includes(v.kind)&&txt(v.at,10),200);
}
function bankValidTx(t){return t&&/^bank-[a-f0-9]{64}$/.test(t.id)&&/^\d{4}-\d{2}-\d{2}$/.test(t.date)&&Number.isFinite(Date.parse(t.date))&&new Date(t.date).toISOString().slice(0,10)===t.date&&Number.isSafeInteger(t.amount)&&t.amount>0&&t.amount<=1000000000000&&['debit','credit'].includes(t.direction)&&typeof t.title==='string'&&t.title.length<=120&&typeof t.detail==='string'&&t.detail.length<=200}
// Preserve digits and punctuation. The general merchant key discards references.
function pegLabel(t){
 const title=t.title.trim().replace(/\s+/g,' ').toLowerCase();
 const words=bankNorm(title).split(' ').filter(w=>!['vir','virement','prelevement','prlv','sepa','paiement','operation','bancaire','carte','debit','transfert','recurrent','de','du','le','la','en','faveur','epargne','livret','compte'].includes(w));
 return words.some(w=>w.length>=3)?title:'';
}
function pegConfirm(row,t,source){
 const b=bankData(),title=pegLabel(t);
 const next={...row,status:'done',estimated:false,date:t.date,bankId:t.id,bankSource:source,bankMerchant:bankMerchant(t)};
 saveOccurrence(row,next,'one');
 b.seen[t.id]=true;delete b.review[t.id];
 if(title)b.pegMatch={title,amount:t.amount,account:b.primary||'',goalId:row.goalId,group:row.group};
}
function bankNearby(t){
  let d=new Date(t.date+'T12:00:00'),rows=[];
  for(const m of new Set([monthShift(monthOf(t.date),-1),monthOf(t.date),monthShift(monthOf(t.date),1)]))rows.push(...getRows(m));
  return rows.filter(r=>!r.bankId&&r.amount===t.amount&&(t.direction==='credit'?r.type==='income':['saving','expense'].includes(r.type))&&(isPegPlan(r)?monthOf(r.date)===monthOf(t.date):Math.abs(new Date(r.date+'T12:00:00')-d)<=3*86400000));
}
function bankIsTransfer(t){
  return /\b(virement|transfer|transfert|vir|sepa recu|epargne|livret|pea|peg)\b/.test(bankNorm(t.title+' '+t.detail));
}
function bankAdd(t,source,choice){
  const b=bankData(), cat=choice||bankCategorize(t),goalId=cat.type==='saving'&&state.goals.some(g=>g.id===cat.goalId)?cat.goalId||'':'';
  state.transactions.push({id:t.id,type:cat.type,amount:t.amount,date:t.date,title:t.title,category:cat.category,note:'',goalId,status:'done',bankId:t.id,bankSource:source,bankMerchant:bankMerchant(t)});
  b.seen[t.id]=true;delete b.review[t.id];
}
function hasBankEntry(id){
 return state.transactions.some(x=>x.id===id||x.bankId===id)||Object.values(state.overrides).some(x=>x?.bankId===id);
}
function bankArchive(){
 const rows=Object.values(bankData().ignored).sort((a,b)=>b.date.localeCompare(a.date));
 dialog('Opérations ignorées','<p class="hint">Hors budget. Les anciennes opérations ignorées ou supprimées peuvent réapparaître après Actualiser si la banque les renvoie. Vérifie les doublons avant de les reprendre.</p>'+
 (rows.map(t=>'<p><strong>'+h(t.title)+' · '+(t.direction==='credit'?'+':'−')+money(t.amount)+'</strong><br>'+h(t.date)+(t.recovered?' · Ancienne opération à identifier':'')+'</p><button type="button" class="btn secondary small" data-action="bank-reopen" data-id="'+h(t.id)+'">Réexaminer</button>').join('')||'<p>Aucune opération archivée.</p>'),'Fermer');
 onSubmit=()=>$('#dialog').close();
}
function bankImport(transactions,source){
  const b=bankData();let imported=0,reviews=0;
  for(const t of transactions){
    if(!bankValidTx(t)||Object.hasOwn(b.review,t.id)||Object.hasOwn(b.ignored,t.id)||hasBankEntry(t.id))continue;
    if(Object.hasOwn(b.seen,t.id)){
      // Legacy ignored and deleted entries shared one marker. Never reimport automatically.
      if(Object.keys(b.ignored).length<10000)b.ignored[t.id]={...t,source,recovered:true};
      continue;
    }
    const matches=bankNearby(t);
    const peg=b.pegMatch;
    const known=t.direction==='debit'&&peg&&peg.title===pegLabel(t);
    if(known&&matches.length===1&&isPegPlan(matches[0])&&matches[0].status==='planned'&&
       matches[0].group===peg.group&&matches[0].goalId===peg.goalId&&peg.account===(b.primary||'')&&
       peg.amount===t.amount&&t.date<=today()){
      const ambiguous=[...transactions,...Object.values(b.review),...Object.values(b.ignored)].some(other=>
       bankValidTx(other)&&other.id!==t.id&&other.direction==='debit'&&monthOf(other.date)===monthOf(t.date)&&pegLabel(other)===peg.title);
      if(!ambiguous){pegConfirm(matches[0],t,source);imported++;continue}
    }
    if(known||matches.length||bankIsTransfer(t)){b.review[t.id]={...t,source};reviews++}
    else{bankAdd(t,source);imported++}
  }
  return {imported,reviews};
}
function validPreview(t){
  return !!t&&typeof t.title==='string'&&t.title.length<=120&&/^\d{4}-\d{2}-\d{2}$/.test(t.date)&&Number.isFinite(Date.parse(t.date))&&Number.isSafeInteger(t.amount)&&t.amount>0&&t.amount<=1e12;
}
function replacePreview(b,account,data){
  delete b.preview;
  if(!Array.isArray(data.pendingDebits)||data.pendingDebits.length>1000||!data.pendingDebits.every(validPreview))return;
  b.preview={account,day:today(),hasBalance:Number.isSafeInteger(data.balance?.amount),rows:data.pendingDebits};
}
function bankCheck(){
  const c=payCycle(),check=c.check;
  if(!check)return '';
  const row=(name,n)=>'<div class="joy-between"><span>'+h(name)+'</span><strong>'+money(n)+'</strong></div>';
  let body=check.delta===null?'<p>Solde comparable indisponible. Actualise le compte.</p>':
    row('Compte estimé par Joy',check.expected)+row(check.available?'Disponible bancaire':'Solde comptabilisé',check.actual)+
    '<p class="hint">Le calcul part du report et des opérations réalisées du cycle, virements internes inclus. Les échéances futures restent à part.'+(check.available?' Les paiements en attente sont supposés déduits par la banque.':'')+'</p>'+
    (!check.anchored?'<p class="hint">Solde avant la paie inconnu. Joy part de zéro. Vérifie « Report du solde ».</p>':'')+
    (check.review?'<p class="hint">Des opérations restent à vérifier.</p>':'');
  return '<details style="margin:12px 0"><summary>'+ (check.delta===null?'Rapprochement bancaire':check.delta?'Écart estimé · '+money(check.delta):'Soldes concordants')+'</summary>'+body+'</details>';
}
function bankCard(){
  if(bankBlocked)return '<section class="card" style="margin-bottom:16px"><h2>Mes comptes bancaires</h2><p class="hint">Espace privé en préparation · connexion bancaire réelle désactivée. Ne saisis aucune donnée réelle pour ces tests.</p></section>';
  const b=bankData(),pending=Object.keys(b.review).length;
  const status=(bankMode==='SANDBOX'?'Mode test · données fictives · ':'')+(bankBusy?'Synchronisation en cours…':b.lastSync?'Dernier import : '+new Date(b.lastSync).toLocaleString('fr-FR'):'Connexion en lecture seule · accès privé');
  return '<section class="card" style="margin-bottom:16px"><div class="card-head" style="flex-wrap:wrap;margin-bottom:8px"><div><h2>Mes comptes bancaires</h2><p>'+h(status)+'</p></div><div class="row-actions" style="flex-wrap:wrap">'+button('Gérer les comptes','bank-setup','secondary small')+(b.primary||bankReady?button('Actualiser','bank-sync','secondary small'):'')+'</div></div>'+(bankMessage?'<p class="hint" role="status">'+h(bankMessage)+'</p>':'')+(pending?'<div style="margin-top:10px">'+button(pending+' opération'+(pending>1?'s':'')+' à vérifier','bank-review','secondary small')+'</div>':'')+button('Opérations ignorées ('+Object.keys(b.ignored).length+')','bank-archive','secondary small')+(typeof payCycle==='function'?bankCheck():'')+(typeof cloudBadge==='function'?cloudBadge():'')+'</section>';
}
function bankBalancesCard(){
  const b=bankData(),entries=Object.values(b.balances);
  if(!entries.length)return '';
  return '<section class="card savings-note"><div class="card-head"><div><h2>Soldes bancaires synchronisés</h2><p>Derniers soldes transmis par tes banques. Séparés des montants suivis manuellement.</p></div>'+button('Gérer','bank-setup','secondary small')+'</div>'+entries.map(a=>'<div class="category-row"><div><strong>'+h(a.name)+'</strong><br><small>'+h(a.bank)+' · '+h(a.kind==='CLAV'||a.kind==='ITAV'?'Disponible':'Comptable')+' · '+h(a.at)+'</small></div><strong class="amount-small">'+money(a.amount)+'</strong></div>').join('')+'</section>';
}
async function bankManage(){
  if(bankBusy)return;
  bankBusy=true;render();
  try{
    {const status=await bankRequest('/status');bankRemote=status.connections||[];bankMode=status.mode||'SANDBOX';bankReady=true;}
    const accounts=bankRemote.flatMap(c=>c.accounts.map(a=>({...a,expires:c.expires})));
    const b=bankData();
    const available=accounts.filter(a=>Date.parse(a.expires)>Date.now());
    const min=new Date(Date.now()-89*86400000).toISOString().slice(0,10);
    const start=b.from&&b.from>=min?b.from:today();
    dialog('Mes comptes connectés',
      '<p class="hint">'+(bankMode==='PRODUCTION'?'Seul ton compte courant EUR peut être connecté. Ne sélectionne aucun livret ni autre compte lors du consentement bancaire.':'Choisis le compte dont les opérations alimentent ton budget. Tous les autres comptes accessibles restent affichés en solde uniquement, pour éviter de compter deux fois les virements.')+'</p>'+
      (bankRemote.length?bankRemote.map(c=>'<div class="category-row"><div><strong>'+h(c.bank)+'</strong><br><small>'+ (Date.parse(c.expires)<=Date.now()?'Autorisation à renouveler':'Connecté')+'</small></div><button type="button" class="btn secondary small" data-action="bank-disconnect" data-bank="'+h(c.bank)+'">Déconnecter</button></div>').join(''):'<p class="hint">Aucune banque connectée.</p>')+
      '<div style="margin:14px 0"><button type="button" class="btn secondary" data-action="bank-connect">+ Connecter / renouveler une banque</button></div>'+
      (available.length?select('Compte pour les opérations','primary',[['','Aucun (soldes seulement)'],...available.map(a=>[a.id,a.bank+' · '+a.name])],b.primary||'')+field('Importer depuis','from','date',start,'required min="'+min+'" max="'+today()+'"')+'<p class="hint">Les opérations déjà saisies de même montant à quelques jours près seront à vérifier. Les transferts ne sont pas ajoutés sans vérification.</p>':'')+
      '<button type="button" class="text-btn" data-action="bank-lock">Me déconnecter de Joy</button>','Enregistrer');
    onSubmit=fd=>{
      if(available.length){delete b.preview;b.primary=String(fd.get('primary')||'');b.from=String(fd.get('from')||today());b.lastSync=null}
      $('#dialog').close();save('Configuration enregistrée');bankSync(true);
    };
  }catch(e){bankMessage=e.message;toast(e.message,true)}
  finally{bankBusy=false;render()}
}
function consentUrl(raw){
  if(typeof raw!=='string')return null;
  try{
    const url=new URL(raw);
    return ['https://auth.enablebanking.com','https://enablebanking.com','https://tilisy.enablebanking.com','https://tilisy-sandbox.enablebanking.com'].includes(url.origin)&&!url.username&&!url.password?url:null;
  }catch{return null;}
}
async function bankConnect(){
  if(bankBusy)return;bankBusy=true;
  try{
    const {banks}=await bankRequest('/banks');
    if(!banks?.length)throw Error('Aucune banque française disponible pour le moment.');
    const ordered=[...banks].sort((a,b)=>Number(!/crédit mutuel/i.test(a.name))-Number(!/crédit mutuel/i.test(b.name))||a.name.localeCompare(b.name,'fr'));
    dialog('Choisir ta banque',select('Banque','bank',ordered.map(x=>[x.name,x.name]),ordered[0].name)+'<p class="hint">Tu seras redirigée vers Enable Banking puis vers ta banque pour autoriser la lecture de tes comptes. Aucun virement ne sera possible.</p>','Autoriser');
    onSubmit=async fd=>{
      if(bankBusy)return;bankBusy=true;
      try{const data=await bankRequest('/connect',{bank:fd.get('bank')});const url=consentUrl(data.url);if(!url)throw Error('Lien d’autorisation non reconnu.');window.location.assign(url.href)}catch(e){err(e.message);bankBusy=false}
    };
  }catch(e){toast(e.message,true)}
  finally{bankBusy=false}
}
async function bankDisconnect(bank){
  if(!window.confirm('Déconnecter '+bank+' ? Les opérations déjà importées resteront dans Joy.'))return;
  try{
    await bankRequest('/disconnect',{bank});const b=bankData();
    for(const [id,a] of Object.entries(b.balances))if(a.bank===bank)delete b.balances[id];
    delete b.preview;b.lastSync=null;save('Banque déconnectée');$('#dialog').close();bankManage();
  }catch(e){toast(e.message,true)}
}
function bankLock(){return vaultLock(true)}
async function bankSync(force=false){
  if(bankBusy||!vaultIsOpen())return;
  if(!force&&typeof cloudChecked!=='undefined'&&(!cloudChecked||cloudConflict||cloudBusy||(cloudRemoteAvailable&&!cloudMeta())))return;
  if(state.demo){if(force)toast('Efface d’abord les données fictives de démonstration.',true);return;}
  const b0=bankData();
  if(!force&&(!b0.primary||!b0.from||Date.now()-Date.parse(b0.lastAttempt||b0.lastSync||'1970-01-01')<6*3600000))return;
  b0.lastAttempt=new Date().toISOString();persist();
  bankBusy=true;bankMessage='';render();let imported=0,reviews=0,skipped=0,errors=[];
  try{
    {const status=await bankRequest('/status');bankRemote=status.connections||[];bankMode=status.mode||'SANDBOX';bankReady=true;}
    if(!bankRemote.length){bankMessage='Connecte une première banque.';return}
    const initialState=state;
    for(const c of bankRemote){
      if(Date.parse(c.expires)<=Date.now()){errors.push(c.bank+' : autorisation à renouveler.');continue}
      for(const a of c.accounts){
        if(state!==initialState)throw Error('Tes données ont changé pendant la synchronisation. Réessaie.');
        const b=bankData(), transactions=a.id===b.primary&&!!b.from;
        let from=b.from;
        const min=new Date(Date.now()-89*86400000).toISOString().slice(0,10);
        if(from&&from<min)from=min;
        try{
          const data=await bankRequest('/sync',{account:a.id,transactions,from});
          if(state!==initialState)throw Error('Tes données ont changé. Réessaie.');
          if(data.balance&&Number.isSafeInteger(data.balance.amount)){
            b.balances[a.id]={name:a.name,bank:a.bank,amount:data.balance.amount,kind:data.balance.kind,at:data.balance.date||today()};
          }
          if(data.balanceError)errors.push(a.name+' : solde indisponible.');
          if(transactions){replacePreview(b,a.id,data);const result=bankImport(data.transactions||[],a.bank+' · '+a.name);imported+=result.imported;reviews+=result.reviews;skipped+=Number(data.skipped)||0}
          persist();
        }catch(e){errors.push(a.name+' : '+e.message)}
      }
    }
    const b=bankData();if(!errors.length)b.lastSync=new Date().toISOString();
    bankMessage=[imported+' nouvelle'+(imported!==1?'s':'')+' opération'+(imported!==1?'s':''),reviews?reviews+' à vérifier':'',skipped?skipped+' non importée(s), identifiant ou montant indisponible':'',...errors].filter(Boolean).join(' · ');
    save(errors.length?'Synchronisation partielle':'Synchronisation terminée');
  }catch(e){bankMessage=e.message;toast(e.message,true)}
  finally{bankBusy=false;render()}
}
function bankReview(archiveId=''){
  const entries=archiveId?[bankData().ignored[archiveId]].filter(Boolean):Object.values(bankData().review);
  if(!entries.length){toast('Rien à vérifier');return}
  const t=entries.sort((a,b)=>a.date.localeCompare(b.date))[0], matches=bankNearby(t), suggested=bankCategorize(t);
  const defaultMatch=matches.length===1&&!isPegPlan(matches[0])?matches[0]:null;
  const choosePeg=matches.some(isPegPlan);
  dialog('Opération à vérifier · '+entries.length+' restante(s)', '<p><strong>'+h(t.title)+'</strong> · '+(t.direction==='credit'?'+':'−')+money(t.amount)+'</p><p class="hint">'+h(t.date)+' · '+h(t.source)+'</p>'+
    '<p class="hint">'+(matches.length?'Une opération de montant similaire existe déjà. Tu peux l’associer plutôt que la compter deux fois.':'Ce mouvement peut être un transfert entre comptes. Choisis comment le traiter.')+'</p>'+
    (choosePeg?'<p class="hint">Si ce débit correspond au PEG, choisis « Associer ». Joy remplacera la prévision par la date réelle.'+(pegLabel(t)?' Le libellé sera mémorisé pour les prochains mois.':' Ce libellé est trop générique pour une association automatique.')+'</p>':'')+
    select('Action','decision',[...(choosePeg?[['choose','Choisir une action']]:[]),['new','Importer comme nouvelle opération'],...matches.map(r=>['match:'+r.id,'Associer à '+r.title+' · '+r.date+' · '+r.category]),['transfer',t.direction==='credit'?'Transfert interne · depuis mon épargne':'Transfert interne · vers mon épargne'],...(t.direction==='credit'?[['refund','Remboursement']]:[]),['reserve','Réserve de charges · hors budget'],['ignore','Ignorer et archiver']],defaultMatch?'match:'+defaultMatch.id:choosePeg?'choose':'new')+
    '<fieldset id="review-transfer" style="border:0;padding:0;min-width:0" hidden disabled>'+select(t.direction==='credit'?'Livret débité':'Livret crédité','transferGoal',[['','Compte non suivi ou solde déjà actualisé'],...state.goals.filter(g=>goalGroup(g)==='personal').map(g=>[g.id,g.title])],'')+'<p class="hint">'+(t.direction==='credit'?'Le disponible augmente sans gonfler ton salaire.':'Ce montant est compté comme épargne.')+' Le solde du livret sélectionné sera ajusté si le mouvement est postérieur au dernier relevé.</p></fieldset>'+
    '<fieldset id="review-new" '+(defaultMatch||choosePeg?'hidden disabled':'')+'>'+
    select('Type','type',Object.entries(types),suggested.type)+'<div id="tx-category">'+transactionCategory(suggested.type,suggested.category)+'</div></fieldset>','Valider');
  onSubmit=fd=>{
    const action=String(fd.get('decision')),b=bankData();
    if((archiveId?b.ignored:b.review)[t.id]!==t||hasBankEntry(t.id))return err('Opération déjà traitée ou modifiée. Ferme et rouvre la liste.');
    if(action==='choose')return err('Choisis comment traiter ce débit.');
    if(action==='transfer'){
      const id=fd.get('transferGoal')||'',goal=state.goals.find(g=>g.id===id&&goalGroup(g)==='personal');
      if(id&&!goal)return err('Vérifie le livret sélectionné.');
      const incoming=t.direction==='credit';
      bankAdd(t,t.source,{type:incoming?'income':'saving',category:incoming?'Retrait d’épargne':goal?.title||'Autre épargne'});
      const row=state.transactions.at(-1);row.goalId=id;row.internalTransfer=true;
    }else if(action==='refund'&&t.direction==='credit'){
      bankAdd(t,t.source,{type:'income',category:'Remboursements'});
    }else if(action==='reserve'){
      bankAdd(t,t.source,{type:t.direction==='credit'?'income':'expense',category:'Virement dépenses fixes'});
      if(t.direction==='debit')state.transactions.at(-1).fundsBills=true;
    }else if(action==='new'){
      const cat=String(fd.get(fd.has('newCategory')?'newCategory':'category')||'').trim(),type=String(fd.get('type'));
      if(!applyTransactionCategory(fd,type,cat))return false;
      const choice={type,category:cat};bankAdd(t,t.source,choice);
      if(!bankIsTransfer(t)&&bankNorm(t.title)!=='operation bancaire')b.learned[bankMerchant(t)]=choice;
    }else if(action==='ignore'){
      if(!archiveId&&Object.keys(b.ignored).length>=10000)return err('Archive pleine.');
      b.ignored[t.id]=t;b.seen[t.id]=true;delete b.review[t.id];
    }
    else if(action.startsWith('match:')){
      const row=bankNearby(t).find(r=>r.id===action.slice(6));
      if(!row)return err('Cette opération a changé. Ferme et recommence.');
      if(isPegPlan(row))pegConfirm(row,t,t.source);
      else {
      const next={...row,status:'done',bankId:t.id,bankSource:t.source,bankMerchant:bankMerchant(t)};
      saveOccurrence(row,next,'one');b.seen[t.id]=true;delete b.review[t.id];if(!bankIsTransfer(t)&&bankNorm(t.title)!=='operation bancaire')b.learned[bankMerchant(t)]={type:row.type,category:row.category,goalId:row.goalId||''}
      }
    }else return err('Action inconnue.');
    if(action!=='ignore')delete b.ignored[t.id];
    $('#dialog').close();save('Opération traitée');if(!archiveId&&Object.keys(b.review).length)bankReview();
  };
}
let privateCheckBusy=false;
async function ensurePrivateSession(){
  if(!vaultIsOpen())return false;
  if(privateCheckBusy||document.visibilityState==='hidden')return true;
  privateCheckBusy=true;
  const main=document.querySelector('#main');if(main)main.style.visibility='hidden';
  try{
    const r=await fetch('/api/security-status',{cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!r.ok||!(await r.json()).ok)throw Error('Access required');
    if(main)main.style.visibility='';return true;
  }catch{
    await vaultLock();
    return false;
  }finally{privateCheckBusy=false}
}
function bankInit(){
  if(location.hash.startsWith('#joy-bank=')){
    const status=location.hash.slice(10);history.replaceState(null,'',location.pathname+location.search);
    if(status==='ok'){toast('Autorisation reçue. Choisis ton compte.');bankManage()}
    else if(status==='single-account'){bankMessage='Connexion refusée : Joy accepte un seul compte courant EUR. Vérifie les comptes autorisés.';render()}
    else if(status==='revoke-required'){bankMessage='Connexion refusée : vérifie et révoque le consentement dans ta banque.';render()}
    else {bankMessage='Connexion '+(status==='cancelled'?'annulée':status==='empty'?'sans compte EUR accessible':'non aboutie')+'. Tu peux réessayer.';render()}
  }else bankSync();
  document.addEventListener('visibilitychange',async()=>{if(document.visibilityState==='visible'&&await ensurePrivateSession())bankSync()});
  window.addEventListener('pageshow',e=>{if(e.persisted)ensurePrivateSession()});
  setInterval(()=>{if(document.visibilityState==='visible')ensurePrivateSession()},5*60*1000);
}
document.addEventListener('click',e=>{
  const btn=e.target.closest('[data-action^="bank-"]');if(!btn||!vaultIsOpen())return;e.preventDefault();
  switch(btn.dataset.action){
    case 'bank-setup':bankManage();break;
    case 'bank-connect':bankConnect();break;
    case 'bank-sync':bankSync(true);break;
    case 'bank-peg-forget':delete bankData().pegMatch;save('Association automatique désactivée');break;
    case 'bank-archive':bankArchive();break;
    case 'bank-reopen':bankReview(btn.dataset.id);break;
    case 'bank-review':bankReview();break;
    case 'bank-lock':bankLock();break;
    case 'bank-disconnect':bankDisconnect(btn.dataset.bank);break;
  }
});
