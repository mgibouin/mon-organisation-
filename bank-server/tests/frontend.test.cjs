const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const path=require("node:path");
const dir=path.join(__dirname,"..","src-public");
const bank=fs.readFileSync(path.join(dir,"bank-sync.js"),"utf8").split("document.addEventListener('click'")[0];
const joy=fs.readFileSync(path.join(dir,"joy.js"),"utf8").split("document.addEventListener('click'")[0];
function run(code){
 const c=vm.createContext({localStorage:{getItem:()=>null,setItem:()=>{}},document:{querySelector:()=>({close(){},textContent:""})},console,URL,Blob,TextEncoder,FormData,crypto:globalThis.crypto});
 vm.runInContext(bank+"\n"+joy+"\n render=()=>{}; save=()=>{}; toast=()=>{}; dialog=(title,body)=>{globalThis.dialogOutput=body};\n"+code,c);
 return JSON.parse(JSON.stringify(c.result));
}
const fixture=`
const t=(n,title,amount,detail='',mcc='')=>({id:'bank-'+String(n).padStart(64,'0'),direction:'debit',date:today(),title,amount,detail,mcc});
const input=[t(1,'Lidl',1234,'Courses','5411'),t(2,'Lidl',1500,'Courses','5411'),t(2,'Lidl',1500,'Courses','5411'),t(3,'Virement vers livret',7000,'Virement interne'),t(4,'<img src=x onerror="window.pwned=1">',199)];
state.transactions.push({id:'manual',title:'Courses saisies',type:'expense',amount:1234,date:today(),category:'Courses',note:'',goalId:'',status:'done'});
const result1=bankImport(input,'Banque fictive');
`;
test("normalized bank data deduplicates and queues manual matches and internal transfers",()=>{
 const r=run(fixture+`globalThis.result={result1,count:state.transactions.length,reviews:Object.keys(bankData().review).length,amount:totals(getRows(currentMonth()),true).expense};`);
 assert.deepEqual(r.result1,{imported:2,reviews:2});assert.equal(r.count,3);assert.equal(r.reviews,2);assert.equal(r.amount,2933);
});
test("HTML potentially supplied by bank is escaped rather than added as executable markup",()=>{
 const r=run(fixture+`globalThis.result={html:txTable(getRows(currentMonth())),bankHTML:bankCard()};`);
 assert(!r.html.includes('<img src=x'));assert.match(r.html,/&lt;img src=x onerror=&quot;window.pwned=1&quot;&gt;/);
 assert(!r.html.includes('onerror="window.pwned=1"'));
});
test("match an existing operation and ignore a transfer without creating a duplicate, reimport remains idempotent",()=>{
 const r=run(fixture+`bankReview();onSubmit({get:k=>({decision:'match:manual',type:'expense',category:'Courses'})[k]});onSubmit({get:k=>({decision:'ignore',type:'expense',category:'Courses'})[k]});const repeat=bankImport(input,'Banque fictive');globalThis.result={count:state.transactions.length,matched:state.transactions.find(x=>x.id==='manual').bankId,seen:Object.keys(bankData().seen).length,reviews:Object.keys(bankData().review).length,repeat};`);
 assert.equal(r.count,3);assert.equal(r.matched,'bank-'+String(1).padStart(64,'0'));assert.equal(r.seen,4);assert.equal(r.reviews,0);assert.deepEqual(r.repeat,{imported:0,reviews:0})
});
test("category editing teaches merchant rule; next transaction is categorized automatically",()=>{
 const r=run(fixture+`const row=state.transactions.find(x=>x.id===input[1].id);const next={...row,category:'Courses maison'};bankLearn(row,next);saveOccurrence(row,next,'one');bankImport([t(5,'Lidl',1600,'Courses','5411')],'Banque fictive');globalThis.result=state.transactions.find(x=>x.id===t(5,'',1).id);`);
 assert.equal(r.category,"Courses maison");
});
test("untrusted backup banking metadata rejected; learned key prototype pollution rejected",()=>{
 const r=run(`const bad={...fresh(),bank:{seen:{'__proto__':false,unsafe:true}}};const good=fresh();good.bank={seen:{['bank-'+'a'.repeat(64)]:true},review:{},learned:{},balances:{}};bankLearn({bankMerchant:'__proto__',bankId:'bank-'+'a'.repeat(64)},{type:'expense',category:'x'});globalThis.result={bad:validBackup(bad),good:validBackup(good),polluted:Object.prototype.category||null};`);
 assert.equal(r.bad,false);assert.equal(r.good,true);assert.equal(r.polluted,null)
});
test("bank savings balances are separate from manually tracked goals and escaped",()=>{
 const r=run(`bankData().balances['a'.repeat(64)]={name:'<script>bad</script>',bank:'Banque fictive',amount:100000,kind:'CLBD',at:today()};globalThis.result={html:bankBalancesCard(),goals:state.goals.length};`);
 assert.match(r.html,/&lt;script&gt;bad&lt;\/script&gt;/);assert.equal(r.goals,0)
});
