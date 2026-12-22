/* Local Chromium test: simulated API only, never contacts a real bank or Cloudflare. */
const {chromium}=require("playwright");
const {createServer}=require("node:http");
const assert=require("node:assert/strict");
const {readFile}=require("node:fs/promises");
const {join}=require("node:path");
const dist=join(__dirname,"..","dist"), date=new Date().toISOString().slice(0,10);
const account="a".repeat(64),savings="b".repeat(64);
const bid=n=>"bank-"+String(n).padStart(64,"0");
const tx=(n,title,amount,detail="",mcc="")=>({id:bid(n),title,amount,direction:"debit",date,detail,mcc});
let transactions=[tx(1,"Lidl",1234,"Courses","5411"),tx(2,"Lidl",1500,"Courses","5411"),tx(2,"Lidl",1500,"Courses","5411"),tx(3,"Virement vers livret",7000,"Virement interne"),tx(4,'<img src=x onerror="window.pwned=1">',199)];
const calls=[];
const csp="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; worker-src 'none'";
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,"http://local").pathname;res.setHeader("Content-Security-Policy",csp);res.setHeader("Cache-Control","no-store");
  if(path.startsWith("/api/")){
    const raw=await Array.fromAsync(req);const body=raw.length?JSON.parse(Buffer.concat(raw).toString()):null;calls.push({path,body});
    res.setHeader("Content-Type","application/json");
    if(path==="/api/security-status")return res.end(JSON.stringify({ok:true}));
    if(path==="/api/status")return res.end(JSON.stringify({connections:[{bank:"Banque fictive",expires:new Date(Date.now()+86400000).toISOString(),accounts:[{id:account,name:"Courant",bank:"Banque fictive"},{id:savings,name:"Livret A",bank:"Banque fictive"}]}]}));
    if(path==="/api/sync")return res.end(JSON.stringify({balance:{amount:body.account===savings?20000:80000,kind:"CLBD",date},transactions:body.transactions?transactions:[],skipped:0}));
    res.statusCode=404;return res.end("{}");
  }
  const name=path==="/"? "index.html":path.slice(1);
  if(!/^[a-zA-Z0-9._-]+$/.test(name))throw Error("Invalid");
  res.setHeader("Content-Type",name.endsWith(".js")?"text/javascript":name.endsWith(".html")?"text/html;charset=UTF-8":name.endsWith(".png")?"image/png":name.endsWith(".svg")?"image/svg+xml":"application/json");
  res.end(await readFile(join(dist,name)));
 }catch(e){res.statusCode=404;res.end("Not found")}
});
(async()=>{
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const origin="http://127.0.0.1:"+server.address().port;
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:["--no-sandbox"]});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:"block"}),error=[];
  page.on("pageerror",e=>error.push(e.message));
  // Existing manually entered transaction to reconcile with the bank feed.
  await page.addInitScript(({date})=>{
    if(!localStorage.getItem("mon-carnet-v1")&&!localStorage.getItem("joy-vault-v1"))localStorage.setItem("mon-carnet-v1",JSON.stringify({app:"mon-carnet",version:1,transactions:[{id:"manual",title:"Courses renseignées manuellement",type:"expense",amount:1234,date,category:"Courses",note:"",goalId:"",status:"done"}],rules:[],overrides:{},goals:[],tasks:[],events:[],limits:{},demo:false}));
  },{date});
  await page.goto(origin+"/");
  const pass="phrase fictive alpha bravo delta";
  await page.getByRole("heading",{name:"Créer mon coffre-fort"}).waitFor();
  assert.equal(await page.getByText("Mes comptes bancaires",{exact:true}).isVisible(),false);
  await page.locator("#vault-password").fill(pass);
  await page.locator("#vault-confirm").fill(pass);
  await page.locator("#vault-submit").click();
  await page.locator(".joy-home .joy-meter").waitFor();
  await page.locator('#mobile-nav [data-page="budget"]').click();
  await page.locator('[data-action="tab"][data-value="month"]').click();
  await page.getByText("Mes comptes bancaires",{exact:true}).waitFor();
  const decrypted=async()=>{
    await page.waitForFunction(()=>vault.pending()===0);
    return page.evaluate(async pass=>JoyVault.decryptBackup(localStorage.getItem("joy-vault-v1"),pass),pass);
  };
  assert.equal(await page.evaluate(()=>localStorage.getItem("mon-carnet-v1")),null);
  assert.equal((await decrypted()).transactions.length,1);
  assert.equal(await page.locator('#bank-fold').evaluate(el=>el.open),false);
  await page.locator('#bank-fold summary').click();
  await page.getByRole("button",{name:"Gérer les comptes"}).click();
  await page.getByLabel("Compte pour les opérations").selectOption(account);
  await page.getByRole("button",{name:"Enregistrer",exact:true}).click();
  await page.getByRole("button",{name:"2 opérations à vérifier"}).waitFor();
  let state=await decrypted();
  assert.equal(state.transactions.length,3,"manual + two auto-imported operations");
  assert.equal(Object.keys(state.bank.review).length,2);
  assert.equal(state.transactions.filter(t=>t.id===bid(2)).length,1);
  assert.equal(await page.evaluate(()=>window.pwned),undefined);
  assert.equal(await page.locator("img[src=x]").count(),0);
  assert(calls.find(c=>c.body?.account===savings&&!c.body.transactions),"livret balances only");
  await page.getByRole("button",{name:"2 opérations à vérifier"}).click();
  await page.getByLabel("Action",{exact:true}).selectOption("match:manual");
  await page.getByRole("button",{name:"Valider"}).click();
  await page.getByLabel("Action",{exact:true}).selectOption("ignore");
  await page.getByRole("button",{name:"Valider"}).click();
  state=await decrypted();
  assert.equal(Object.keys(state.bank.review).length,0);
  assert.equal(state.transactions.length,3);assert.equal(state.transactions.find(t=>t.id==="manual").bankId,bid(1));
  assert.equal(state.bank.seen[bid(3)],true);
  // Change imported Lidl category; check automatic learning on the following import.
  await page.locator('[data-action="edit"][data-id="'+bid(2)+'"]').click();
  await page.locator("#f-category").selectOption("Courses");
  await page.locator('[data-action="tx-category"]').click();
  await page.locator("#f-newCategory").fill("Courses maison");
  await page.locator('#tx-create [value="cart"]').check();
  await page.getByRole("button",{name:"Enregistrer",exact:true}).click();
  transactions.push(tx(5,"Lidl",1600,"Courses","5411"));
  await page.getByRole("button",{name:"Actualiser"}).click();
  await page.getByText("1 nouvelle opération",{exact:false}).waitFor();
  state=await decrypted();
  assert.equal(state.transactions.length,4);assert.equal(state.transactions.find(t=>t.id===bid(5)).category,"Courses maison");
  assert.equal(state.transactions.filter(t=>t.id===bid(2)).length,1);
  await page.locator('#mobile-nav [data-page="savings"]').click();
  assert.equal(await page.locator('#auto-fold').evaluate(el=>el.open),false);
  const metrics=await page.locator('.saving-metric').evaluateAll(cards=>cards.map(card=>Array.from(card.children,x=>x.getBoundingClientRect().top)));
  assert.equal(metrics.length,3);
  assert.deepEqual(metrics[0],metrics[1]);assert.deepEqual(metrics[0],metrics[2]);
  await page.getByText("Soldes bancaires synchronisés",{exact:true}).waitFor();
  assert.equal(await page.getByText("Livret A",{exact:true}).count(),1);
  await page.getByRole("button",{name:"Verrouiller le coffre-fort"}).click();
  await page.getByRole("heading",{name:"Déverrouiller Joy"}).waitFor();
  assert.equal(await page.getByText("Mon budget",{exact:true}).isVisible(),false);
  await page.locator("#vault-password").fill("wrong test phrase");
  await page.locator("#vault-submit").click();
  await page.getByText(/Phrase incorrecte/).waitFor();
  assert.equal(await page.locator("#joy-app").isVisible(),false);
  await page.locator("#vault-password").fill(pass);
  await page.locator("#vault-submit").click();
  await page.locator(".joy-home .joy-meter").waitFor();
  await page.locator('#mobile-nav [data-page="budget"]').click();
  await page.locator('[data-action="tab"][data-value="month"]').click();
  await page.getByText("Mes comptes bancaires",{exact:true}).waitFor();
  assert.equal((await decrypted()).transactions.length,4);
  assert.equal(await page.evaluate(()=>localStorage.getItem("mon-carnet-v1")),null);
  assert.doesNotMatch(await page.evaluate(()=>localStorage.getItem("joy-vault-v1")),/Lidl|Courses maison|alpha bravo/);
  assert.deepEqual(error,[]);
  assert.equal(await page.evaluate(()=>Object.keys(sessionStorage).length),0,"no API secret or bank token in sessionStorage");
  assert.equal(await page.evaluate(()=>navigator.serviceWorker.getRegistrations().then(x=>x.length)),0);
  console.log("PASS Chromium mobile: UI, fixture-only import, duplicate reconciliation, transfer exclusion, category learning, savings balances, escaped malicious label, no session credentials or service worker.");
  await page.screenshot({path:join(__dirname,"..","test-mobile.png"),fullPage:true});
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
