'use strict';
// Local encrypted vault. No network, no secret or plaintext in persistent storage.
const JoyVault=(()=>{
  const KEY='joy-vault-v1', LEGACY='mon-carnet-v1', ITER=600000, MAX=20*1024*1024;
  const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
  const random=n=>crypto.getRandomValues(new Uint8Array(n));
  const encode=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)};
  const decode=(s,max)=>{if(typeof s!=='string'||s.length>Math.ceil(max/3)*4||s.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(s))throw Error('Coffre-fort invalide');const bytes=Uint8Array.from(atob(s),c=>c.charCodeAt(0));if(bytes.length>max||encode(bytes)!==s)throw Error('Coffre-fort invalide');return bytes};
  const aad=salt=>encoder.encode('Joy vault|1|AES-256-GCM|PBKDF2-SHA256|'+ITER+'|'+salt);
  function parse(raw){
    if(typeof raw!=='string'||raw.length>Math.ceil((MAX+16)/3)*4+1024)throw Error('Coffre-fort invalide ou trop volumineux');
    const v=JSON.parse(raw);
    if(!v||v.format!=='joy-vault'||v.version!==1||v.kdf!=='PBKDF2-SHA256'||v.iterations!==ITER||v.cipher!=='AES-256-GCM')throw Error('Format de coffre-fort non reconnu');
    const salt=decode(v.salt,16),iv=decode(v.iv,12),data=decode(v.data,MAX+16);
    if(salt.length!==16||iv.length!==12||data.length<16)throw Error('Coffre-fort invalide');
    return {salt,iv,data,saltText:v.salt};
  }
  async function derive(password,salt){
    if(typeof password!=='string'||password.length===0||password.length>256)throw Error('Phrase secrète invalide');
    const bytes=encoder.encode(password);
    try{
      const material=await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveKey']);
      return await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:ITER,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    }finally{bytes.fill(0)}
  }
  async function seal(text,key,salt){
    const data=encoder.encode(text);
    try{
      if(data.length>MAX)throw Error('Coffre-fort trop volumineux');
      const iv=random(12),saltText=encode(salt);
      const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(saltText),tagLength:128},key,data));
      return JSON.stringify({format:'joy-vault',version:1,kdf:'PBKDF2-SHA256',iterations:ITER,cipher:'AES-256-GCM',salt:saltText,iv:encode(iv),data:encode(ciphertext)});
    }finally{data.fill(0)}
  }
  async function openWithKey(parsed,key){
    const bytes=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:parsed.iv,additionalData:aad(parsed.saltText),tagLength:128},key,parsed.data));
    try{return decoder.decode(bytes)}finally{bytes.fill(0)}
  }
  async function decryptBackup(raw,password){const parsed=parse(raw);return JSON.parse(await openWithKey(parsed,await derive(password,parsed.salt)))}
  function store(storage,exclusive=fn=>fn()){
    let key=null,salt=null,current=null,currentPlain=null,queue=Promise.resolve(),pending=0;
    async function initialize(password,valid,empty){
      if(key)throw Error('Coffre déjà ouvert');
      if(typeof password!=='string'||password.length<16||password.length>256)throw Error('Choisis une phrase secrète de 16 caractères minimum.');
      return exclusive(async()=>{
        if(storage.getItem(KEY)!==null)throw Error('Un coffre existe déjà. Recharge Joy.');
        const legacy=storage.getItem(LEGACY);
        const initial=legacy===null?empty():JSON.parse(legacy);
        if(!valid(initial))throw Error('Anciennes données invalides : elles ont été conservées.');
        const nextSalt=random(16),nextKey=await derive(password,nextSalt),plaintext=JSON.stringify(initial);
        const raw=await seal(plaintext,nextKey,nextSalt);
        if(await openWithKey(parse(raw),nextKey)!==plaintext)throw Error('Vérification du coffre impossible');
        if(storage.getItem(KEY)!==null||storage.getItem(LEGACY)!==legacy)throw Error('Les données ont changé dans un autre onglet. Recharge Joy.');
        storage.setItem(KEY,raw);
        if(storage.getItem(KEY)!==raw)throw Error('Enregistrement impossible');
        // Never remove existing data before encrypted migration is verified.
        if(legacy!==null)storage.removeItem(LEGACY);
        if(storage.getItem(LEGACY)!==null)throw Error('Anciennes données non supprimées. Ferme les autres onglets Joy.');
        key=nextKey;salt=nextSalt;current=raw;currentPlain=plaintext;return initial;
      });
    }
    async function unlock(password,valid){
      if(key)throw Error('Coffre déjà ouvert');
      return exclusive(async()=>{
        const raw=storage.getItem(KEY),parsed=parse(raw),nextKey=await derive(password,parsed.salt),plaintext=await openWithKey(parsed,nextKey),value=JSON.parse(plaintext);
        if(!valid(value))throw Error('Contenu du coffre invalide');
        if(storage.getItem(KEY)!==raw)throw Error('Coffre modifié dans un autre onglet. Recharge Joy.');
        const legacy=storage.getItem(LEGACY);
        // Safely finish an interrupted migration, but never silently overwrite divergent legacy data.
        if(legacy!==null){if(JSON.stringify(JSON.parse(legacy))!==JSON.stringify(value))throw Error('Anciennes données différentes : ferme les autres onglets Joy.');storage.removeItem(LEGACY);}
        if(storage.getItem(LEGACY)!==null)throw Error('Anciennes données non supprimées');
        key=nextKey;salt=parsed.salt;current=raw;currentPlain=plaintext;return value;
      });
    }
    function write(value){
      if(!key)return Promise.reject(Error('Coffre verrouillé'));
      const plaintext=JSON.stringify(value);pending++;
      const task=queue.then(()=>exclusive(async()=>{
        if(!key||storage.getItem(KEY)!==current||storage.getItem(LEGACY)!==null)throw Error('Coffre modifié dans un autre onglet. Ferme les autres onglets.');
        if(plaintext===currentPlain)return true;
        const raw=await seal(plaintext,key,salt);
        if(storage.getItem(KEY)!==current||storage.getItem(LEGACY)!==null)throw Error('Coffre modifié dans un autre onglet.');
        storage.setItem(KEY,raw);
        if(storage.getItem(KEY)!==raw)throw Error('Enregistrement impossible');
        current=raw;currentPlain=plaintext;return true;
      }));
      queue=task.catch(()=>{});return task.finally(()=>pending--);
    }
    async function backup(value){if(!key)throw Error('Coffre verrouillé');return seal(JSON.stringify(value),key,salt)}
    // A snapshot is the already-persisted ciphertext, not a new random encryption.
    function snapshot(){if(!key||storage.getItem(KEY)!==current||storage.getItem(LEGACY)!==null)throw Error('Coffre modifié');return current}
    async function receive(raw,valid,expected,guard,password){
      return exclusive(async()=>{
        if(!key||pending||snapshot()!==expected||!guard())throw Error('Données locales modifiées');
        const parsed=parse(raw),adopt=password!==undefined;
        if(!adopt&&parsed.saltText!==encode(salt))throw Error('Coffre distant différent');
        const nextKey=adopt?await derive(password,parsed.salt):key;
        const plaintext=await openWithKey(parsed,nextKey),value=JSON.parse(plaintext);
        if(!valid(value))throw Error('Sauvegarde distante invalide');
        if(!key||pending||snapshot()!==expected||!guard())throw Error('Données locales modifiées');
        if(adopt&&current!==raw){
          const archive='joy-vault-before-sync';
          const existing=storage.getItem(archive);
          if(existing!==null&&existing!==current)throw Error('Exporte la sauvegarde locale précédente avant une nouvelle récupération');
          storage.setItem(archive,current);
          if(storage.getItem(archive)!==current)throw Error('Sauvegarde locale impossible');
        }
        storage.setItem(KEY,raw);
        if(storage.getItem(KEY)!==raw)throw Error('Enregistrement impossible');
        current=raw;currentPlain=plaintext;key=nextKey;salt=parsed.salt;return value;
      });
    }
    return {initialize,unlock,write,backup,snapshot,receive,flush:()=>queue,isOpen:()=>key!==null,pending:()=>pending,close:()=>{key=null;salt=null;current=null;currentPlain=null}};
  }
  return {KEY,LEGACY,store,decryptBackup,isEnvelope:v=>v&&v.format==='joy-vault',MAX};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=JoyVault;
