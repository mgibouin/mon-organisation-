'use strict';
// Optional device sync. Only existing authenticated AES-GCM ciphertext leaves the browser.
const CLOUD_META='joy-cloud-revision-v1', CLOUD_ARCHIVE='joy-vault-before-sync';
let cloudStatus='Non activée sur cet appareil',cloudBusy=false,cloudChecked=false,cloudRemoteAvailable=false,cloudConflict=false,cloudTimer;
function cloudMeta(){
  try{const x=JSON.parse(localStorage.getItem(CLOUD_META)||'null');return x&&Number.isSafeInteger(x.revision)&&x.revision>0&&/^[a-f0-9]{64}$/.test(x.digest)?x:null}catch{return null}
}
async function cloudDigest(raw){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),n=>n.toString(16).padStart(2,'0')).join('')}
function cloudNotice(msg){cloudStatus=msg;document.querySelectorAll('[data-cloud-status]').forEach(x=>x.textContent=msg)}
function cloudBadge(){
  return '<div class="cloud-line"><p>Sync appareils · <span data-cloud-status>'+h(cloudStatus)+'</span></p><button type="button" class="btn secondary small" data-action="cloud-manage">Gérer</button></div>';
}
function cloudSettings(){
  const archive=localStorage.getItem(CLOUD_ARCHIVE)!==null;
  return '<section class="card cloud-card"><h2>Synchronisation entre appareils</h2><p data-cloud-status>'+h(cloudStatus)+'</p><p>Le coffre chiffré est partagé uniquement si tu l’actives. Ta phrase secrète ne quitte pas ton appareil.</p>'+button('Gérer la synchronisation','cloud-manage','secondary')+(archive?button('Exporter la copie locale conservée','cloud-archive','secondary')+button('Supprimer cette ancienne copie locale','cloud-remove-archive','secondary'):'')+(cloudMeta()?button('Désactiver sur cet appareil','cloud-detach','secondary'):'')+(cloudRemoteAvailable?button('Supprimer la copie en ligne','cloud-delete','danger'):'')+'</section>';
}
function cloudDetach(){clearTimeout(cloudTimer);localStorage.removeItem(CLOUD_META);cloudConflict=false;cloudNotice('Non activée sur cet appareil');}
async function cloudRequest(body){
  const r=await fetch('/api/vault',{method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(r.status===409){const e=Error('Deux versions différentes. Aucune n’a été écrasée.');e.conflict=true;throw e}
  if(!r.ok)throw Error('Synchronisation indisponible. Tes données restent sur cet appareil.');
  const result=await r.json();
  if(!Number.isSafeInteger(result.revision)||result.revision<0||(body===undefined&&(result.envelope!==null&&(result.revision===0||typeof result.envelope!=='string'))))throw Error('Réponse de synchronisation invalide');
  if(body!==undefined&&result.revision!==body.revision+1)throw Error('Réponse de synchronisation invalide');
  return result;
}
async function cloudMark(revision,raw){
  localStorage.setItem(CLOUD_META,JSON.stringify({revision,digest:await cloudDigest(raw)}));
}
function cloudGuard(epoch,original,allowDialog=false){return vaultIsOpen()&&epoch===vaultEpoch&&!bankBusy&&storageOK&&(allowDialog||!$('#dialog').open)&&JSON.stringify(state)===original;}
async function cloudSync(){
  if(!vaultIsOpen()||cloudBusy||cloudConflict||!cloudMeta()||!storageOK||bankBusy||$('#dialog').open||document.visibilityState==='hidden')return;
  cloudBusy=true;const epoch=vaultEpoch;
  try{
    const original=JSON.stringify(state);await vault.write(state);
    const raw=vault.snapshot(),base=cloudMeta();
    if(!base||!cloudGuard(epoch,original))return;
    const remote=await cloudRequest(),digest=await cloudDigest(raw);
    if(!vaultIsOpen()||epoch!==vaultEpoch||!cloudMeta())return;
    if(remote.revision<base.revision||!remote.envelope)throw Object.assign(Error('Copie distante introuvable ou ancienne. Aucune version écrasée.'),{conflict:true});
    if(remote.envelope===raw){await cloudMark(remote.revision,raw);cloudNotice('À jour');return}
    if(remote.revision!==base.revision){
      // A newer remote copy can be pulled only if the local encrypted snapshot is unchanged.
      if(digest!==base.digest)throw Object.assign(Error('Deux versions différentes. Aucune n’a été écrasée.'),{conflict:true});
      if(!cloudGuard(epoch,original)||vault.pending())return;
      const next=await vault.receive(remote.envelope,validBackup,raw,()=>cloudGuard(epoch,original));
      state=next;
      await cloudMark(remote.revision,remote.envelope);
      cloudNotice('À jour');render();return;
    }
    if(digest===base.digest)throw Object.assign(Error('Copie distante incohérente. Aucune donnée remplacée.'),{conflict:true});
    if(!cloudGuard(epoch,original)||vault.pending())return;
    const result=await cloudRequest({revision:base.revision,envelope:raw});
    if(vaultIsOpen()&&epoch===vaultEpoch&&cloudMeta()){await cloudMark(result.revision,raw);cloudNotice('À jour')}
  }catch(e){if(vaultIsOpen()&&epoch===vaultEpoch){if(e.conflict)cloudConflict=true;cloudNotice(e.conflict?e.message:'Sync en pause · données locales conservées')}}
  finally{cloudBusy=false}
}
function cloudAfterPersist(){if(!cloudMeta()||cloudConflict)return;clearTimeout(cloudTimer);cloudNotice('Modifications à synchroniser');cloudTimer=setTimeout(cloudSync,800)}
async function cloudInit(){
  try{
    const remote=await cloudRequest();cloudChecked=true;cloudRemoteAvailable=!!remote.envelope;
    if(cloudMeta())await cloudSync();
    else cloudNotice(remote.envelope?'Copie en ligne disponible · associe cet appareil':'Non activée · choisis ton appareil de référence')
  }catch{cloudNotice('Sync appareils indisponible')}
}
async function cloudManage(){
  if(cloudBusy||!vaultIsOpen())return;
  cloudBusy=true;const epoch=vaultEpoch;
  try{
    const remote=await cloudRequest();
    if(!vaultIsOpen()||epoch!==vaultEpoch)return;
    const meta=cloudMeta();
    if(meta&&!cloudConflict){
      cloudBusy=false;await cloudSync();
      if(!cloudConflict){toast(cloudStatus);return}
    }
    if(!remote.envelope){
      if(meta){toast('La copie distante manque. Rien n’a été écrasé.',true);return}
      confirmAction('Utiliser cet appareil comme référence ?','Le coffre de cet appareil deviendra la copie chiffrée commune. Sur le second appareil, tu pourras la récupérer avec la même phrase secrète.',async()=>{
        if(cloudBusy||!vaultIsOpen())return;
        cloudBusy=true;const ep=vaultEpoch;
        try{
          await vault.write(state);const raw=vault.snapshot();
          if(!vaultIsOpen()||ep!==vaultEpoch||vault.pending())throw Error('Données locales modifiées');
          const result=await cloudRequest({revision:remote.revision,envelope:raw});
          if(!vaultIsOpen()||ep!==vaultEpoch)return;
          await cloudMark(result.revision,raw);cloudRemoteAvailable=true;cloudConflict=false;cloudNotice('À jour');render();toast('Synchronisation activée');
        }catch(e){cloudNotice('Activation non confirmée. Tes données sont conservées.');toast('Activation non confirmée. Réessaie.',true)}
        finally{cloudBusy=false}
      });return;
    }
    dialog('Récupérer le coffre synchronisé',
      '<p>La copie en ligne remplacera les données sur cet appareil uniquement. La version locale actuelle sera conservée dans une sauvegarde chiffrée, accessible dans les réglages.</p><div class="field"><label for="cloud-phrase">Phrase secrète du coffre de référence</label><input id="cloud-phrase" name="phrase" type="password" maxlength="256" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" required></div>','Récupérer');
    onSubmit=async fd=>{
      if(cloudBusy||!vaultIsOpen())return;
      cloudBusy=true;const ep=vaultEpoch;let secret=String(fd.get('phrase')||'');
      const input=$('#cloud-phrase');input.value='';
      let stage='local';
      try{
        const original=JSON.stringify(state);await vault.write(state);const raw=vault.snapshot();
        stage='network';
        const latest=await cloudRequest();
        stage='changed';
        if(latest.revision!==remote.revision||latest.envelope!==remote.envelope)throw Error('La copie en ligne a changé, réessaie.');
        stage='open';
        if(!cloudGuard(ep,original,true)||!input.isConnected||!$('#dialog').open)throw Error('Données locales modifiées');
        const next=await vault.receive(latest.envelope,validBackup,raw,()=>cloudGuard(ep,original,true)&&input.isConnected&&$('#dialog').open,secret);
        stage='link';
        state=next;await cloudMark(latest.revision,latest.envelope);cloudConflict=false;cloudNotice('À jour');$('#dialog').close();render();toast('Appareil synchronisé');
      }catch(e){
        if(!vaultIsOpen()||ep!==vaultEpoch||!input.isConnected)return;
        if(stage==='link'){cloudDetach();$('#dialog').close();render();toast('Coffre récupéré mais synchronisation interrompue. Vérifie le stockage.',true);return}
        let message={local:'Enregistrement local impossible. Vérifie le stockage.',network:'Connexion au coffre indisponible. Recharge Joy et vérifie ta session privée.',changed:'La copie en ligne a changé. Ferme cette fenêtre et recommence.',open:'Ouverture impossible. Vérifie la copie du coffre de référence.'}[stage];
        if(e.name==='QuotaExceededError')message='Espace insuffisant pour conserver les deux copies sur cet appareil.';
        else if(stage==='open'){
          if(e.name==='OperationError')message='Déchiffrement impossible. Vérifie la phrase de Chrome et le remplissage automatique. La copie peut aussi être altérée.';
          else if(e.message==='Sauvegarde distante invalide')message='Phrase acceptée. Le contenu de la sauvegarde est incompatible avec Joy.';
          else if(e.message==='Données locales modifiées')message='Une modification est en cours. Ferme cette fenêtre et réessaie après la synchronisation.';
          else if(e.message.startsWith('Exporte la sauvegarde'))message='Une copie locale précédente est déjà conservée. Exporte-la depuis les réglages avant de continuer.';
        }
        err(message+' Tes données locales sont conservées.');
      }
      finally{secret='';cloudBusy=false}
    };
  }catch{toast('Synchronisation indisponible. Tes données sont conservées.',true)}
  finally{cloudBusy=false}
}
async function cloudDelete(){
  if(!vaultIsOpen()||cloudBusy)return;
  cloudBusy=true;
  try{
    const remote=await cloudRequest(),ep=vaultEpoch;
    if(!remote.envelope){cloudRemoteAvailable=false;cloudDetach();render();return}
    confirmAction('Supprimer la sauvegarde en ligne ?','Les copies locales de tes appareils restent intactes, mais le coffre partagé sera supprimé. Les autres appareils ne pourront plus synchroniser automatiquement.',async()=>{
      if(cloudBusy||!vaultIsOpen()||ep!==vaultEpoch)return;
      cloudBusy=true;
      try{await cloudRequest({revision:remote.revision,envelope:null});cloudRemoteAvailable=false;cloudDetach();render();toast('Copie en ligne supprimée')}
      catch{toast('Suppression non confirmée. Réessaie.',true)}
      finally{cloudBusy=false}
    });
  }catch{toast('Impossible de vérifier la copie en ligne.',true)}
  finally{cloudBusy=false}
}
function cloudStart(){
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')cloudSync()});
  window.addEventListener('focus',cloudSync);
  setInterval(cloudSync,30000);
}
document.addEventListener('click',e=>{
  const btn=e.target.closest('[data-action^="cloud-"]');if(!btn||!vaultIsOpen())return;e.preventDefault();
  if(btn.dataset.action==='cloud-manage')cloudManage();
  if(btn.dataset.action==='cloud-delete')cloudDelete();
  if(btn.dataset.action==='cloud-archive'){const raw=localStorage.getItem(CLOUD_ARCHIVE);if(raw)download('joy-avant-synchronisation-'+today()+'.json',raw,'application/json')}
  if(btn.dataset.action==='cloud-remove-archive')confirmAction('Supprimer la copie locale conservée ?','Exporte d’abord cette ancienne copie si tu veux la garder. Cela ne touche ni au coffre actif ni à la copie en ligne.',()=>{if(cloudBusy)return;localStorage.removeItem(CLOUD_ARCHIVE);render()});
  if(btn.dataset.action==='cloud-detach')confirmAction('Désactiver la synchronisation ici ?','La copie en ligne et les données de cet appareil sont conservées.',()=>{if(cloudBusy)return;cloudDetach();render()});
});
