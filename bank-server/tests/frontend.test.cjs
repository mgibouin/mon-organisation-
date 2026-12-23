const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const path=require("node:path");
const dir=path.join(__dirname,"..","src-public");
const bank=fs.readFileSync(path.join(dir,"bank-sync.js"),"utf8").split("document.addEventListener('click'")[0];
const joy=fs.readFileSync(path.join(dir,"joy.js"),"utf8").split("document.addEventListener('click'")[0];
function run(code,clock){
 const c=vm.createContext({localStorage:{getItem:()=>null,setItem:()=>{}},document:{querySelector:()=>({close(){},textContent:""})},console,URL,Blob,TextEncoder,FormData,crypto:globalThis.crypto});
 if(clock)c.Date=class extends Date{constructor(...args){super(...(args.length?args:[clock+'T12:00:00']))}};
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
test("custom categories persist, change historical rows and limits, reject collisions and unsafe names",()=>{
 const r=run(`state.transactions=[{id:'one',type:'expense',title:'Café',category:'Café',amount:450,date:'2026-12-01',status:'done',note:'',goalId:''}];state.limits={'Café':2000};const ok=saveCategory('expense','Café','#123456','Café');const renamed=saveCategory('expense','Pause café','#993377','Café');const unique=saveCategory('expense','courses','#000000'),bad=saveCategory('expense','__proto__','#000000');globalThis.result={ok,renamed,unique,bad,category:state.transactions[0].category,limit:state.limits['Pause café'],color:categoryColor('expense','Pause café'),inUse:categoryInUse('expense','Pause café'),valid:validBackup(state),html:categoryPage()};`);
 assert.equal(r.ok,true);assert.equal(r.renamed,true);assert.equal(r.unique,false);assert.equal(r.bad,false);assert.equal(r.category,'Pause café');assert.equal(r.limit,2000);assert.equal(r.color,'#993377');assert.equal(r.inUse,true);assert.equal(r.valid,true);assert.match(r.html,/Pause café/)
});
test("PEG marginal tiers, cap, earlier personal deposits and year reset",()=>{
 const r=run(`state.goals=[{id:'peg',title:'PEG',group:'la-poste',target:0,initial:0}];state.pegYears={'2026':{...pegConfig('2026'),prior:35000}};const put=(id,date,amount,status='done')=>state.transactions.push({id,date,amount,status,type:'saving',title:'PEG',category:'PEG',goalId:'peg',note:''});put('a','2026-12-10',10000);put('b','2026-12-11',10000,'planned');put('c','2027-01-10',5000);const c=pegConfig('2026'),v=pegBreakdown('2027-01');globalThis.result={gross:[pegGross(c,40000),pegGross(c,80000),pegGross(c,920000),pegGross(c,2000000)],v,balance:goalBalance('peg','2027-01'),valid:validBackup(state)};`);
 assert.deepEqual(r.gross,[14000,24000,150000,150000]);assert.equal(r.v.years['2026'].gross,3000);assert.equal(r.v.years['2026'].net,2709);assert.equal(r.v.years['2027'].gross,1750);assert.equal(r.v.years['2027'].net,1580);assert.equal(r.balance,19289);assert.equal(r.valid,true)
});
test("manual balance snapshots do not double count earlier contributions or match",()=>{
 const r=run(`state.goals=[{id:'peg',title:'PEG',group:'la-poste',target:0,initial:10000,snapshot:{date:'2026-12-15',amount:38000}}];state.transactions=[{id:'a',title:'PEG',type:'saving',amount:7000,date:'2026-12-01',status:'done',category:'PEG',goalId:'peg',note:''}];globalThis.result={balance:goalBalance('peg','2026-12'),previous:goalBalance('peg','2026-11'),totals:totals(getRows('2026-12'),true),valid:validBackup(state),html:savingsPage()};`);
 assert.equal(r.balance,38000);assert.equal(r.previous,10000);assert.equal(r.totals.saving,7000);assert.equal(r.valid,true);assert.match(r.html,/Solde saisi/);assert.match(r.html,/Mon abondement PEG/)
});
test("untrusted custom color and PEG tier configuration rejected",()=>{
 const r=run(`const a={...fresh(),categories:[{type:'expense',name:'Courses',color:'red;position:fixed'}]},b={...fresh(),pegYears:{'2026':{...pegConfig('2026'),tiers:[{upTo:40000,rate:35},{upTo:30000,rate:25},{upTo:920000,rate:15}]}}};globalThis.result={a:validBackup(a),b:validBackup(b),old:validBackup(fresh())};`);assert.equal(r.a,false);assert.equal(r.b,false);assert.equal(r.old,true)
});

test("consent navigation uses exact provider HTTPS origins and rejects arbitrary URLs",()=>{
 const r=run(`globalThis.result=["https://auth.enablebanking.com/ais/start","https://tilisy.enablebanking.com/ais/start","https://enablebanking.com/ais/start","https://tilisy-sandbox.enablebanking.com/ais/start","https://tilisy-sandbox.enablebanking.com.evil.example/ais/start","https://tilisy.enablebanking.com.evil.example/ais/start","https://evil.enablebanking.com/ais/start","http://tilisy.enablebanking.com/ais/start","https://tilisy.enablebanking.com:444/ais/start","https://evil@tilisy.enablebanking.com/ais/start","javascript:alert(1)",null].map(x=>!!consentUrl(x));`);
 assert.deepEqual(r,[true,true,true,true,false,false,false,false,false,false,false,false]);
});

test("reserve covers scheduled charges once, with neutral reimbursement and reversible classification",()=>{
 const r=run(`
 const day=today(),period=monthOf(day);
 function add(title,type,amount,extra={}){
  state.transactions.push({id:uid(),title,category:title,type,amount,date:day,note:'',status:'done',...extra});
 }
 add('Salaire','income',100000);
 add('Livret','saving',20000);
 add('Plan','expense',15000,{scheduled:true,status:'planned'});
 function classify(title,mode){
  const list=payCycle().entries.filter(t=>!t.scheduled&&t.category!=='Salaire').reverse();
  manageReserve();
  onSubmit({get:name=>name==='reserve'+list.findIndex(t=>t.title===title)?mode:null});
 }
 classify('Livret','fund');
 const first=payCycle();
 state.transactions[2].status='done';
 add('Retour','income',15000);classify('Retour','return');
 const second=payCycle();
 add('Extra','expense',5000);classify('Extra','bill');
 const last=payCycle(),monthly=totals(getRows(period),true);
 classify('Livret','normal');
 globalThis.result=[first.left,first.extra,second.left,last.left,last.extra,monthly.saving,monthly.income,state.transactions[1].category,validBackup(state)];
 `);
 assert.deepEqual(r,[80000,5000,80000,80000,0,0,100000,'Livret',true]);
});

test('transaction editor creates reusable categories by type, rejects duplicates, and edits in place',()=>{
 const r=run(`
 function submit(type,values,row=null){
  openTransaction(row,{type});
  const fd=new FormData();
  for(const [k,v] of Object.entries({type,title:'Test',date:today(),amount:'10.25',status:'done',note:'Note',newColor:'#123456',symbol:'cart',...values}))fd.set(k,v);
  return onSubmit(fd);
 }
 const created=submit('expense',{newCategory:'Marché'});
 const duplicate=submit('expense',{newCategory:'MARCHÉ'});
 const income=submit('income',{newCategory:'Prime'});
 const original=state.transactions[0];
 const edited=submit('expense',{category:'Transport'},original);
 const html=globalThis.dialogOutput;
 globalThis.result=[created,duplicate,income,edited,state.transactions.length,state.transactions[0].id===original.id,state.transactions[0].category,state.transactions[1].category,state.categories.length,state.categories[0].symbol,state.categories[0].color,html.includes('value="Marché" selected'),categoryOptions('income').includes('Marché'),categoryOptions('income').includes('Prime'),validBackup(state)];
 `);
 assert.deepEqual(r,[true,false,true,true,2,true,'Transport','Prime',2,'cart','#123456',true,false,true,true]);
});

test('reviewing incoming transfers uses the catalog and saves category styling by type',()=>{
 const r=run(`
 const item=n=>({id:'bank-'+String(n).padStart(64,'0'),direction:'credit',date:today(),title:'Virement test '+n,amount:3000+n,detail:'',mcc:''});
 bankImport([item(8),item(9)],'Banque fictive');
 bankReview();
 const html=globalThis.dialogOutput;
 const submit=data=>{const fd=new FormData();for(const [k,v] of Object.entries({decision:'new',type:'income',...data}))fd.set(k,v);return onSubmit(fd)};
 const rejected=submit({newCategory:'Salaire',newColor:'#123456',symbol:'heart'});
 const pending=Object.keys(bankData().review).length;
 submit({category:'Salaire',styleColor:'#126abc',styleSymbol:'heart'});
 submit({newCategory:'Prime annuelle',newColor:'#654321',symbol:'briefcase'});
 const c=categoryEntries('income').find(x=>x.name==='Salaire');
 globalThis.result=[html.includes('<select id="f-category"'),html.includes('value="Salaire"'),html.includes('name="styleSymbol"'),rejected,pending,c.symbol,c.color,state.transactions.map(x=>x.category),categoryOptions('expense').includes('Prime annuelle'),Object.keys(bankData().review).length,validBackup(state)];
 `);
 assert.deepEqual(r,[true,true,true,false,2,'heart','#126abc',['Salaire','Prime annuelle'],false,0,true]);
});

test('styling an existing expense updates the catalog without duplicating the transaction',()=>{
 const r=run(fixture+`
 const row=state.transactions[0];openTransaction(row);
 const fd=new FormData();
 for(const [k,v] of Object.entries({...row,amount:'12.34',styleColor:'#ff1234',styleSymbol:'heart'}))fd.set(k,v);
 onSubmit(fd);
 const c=categoryEntries('expense').find(x=>x.name==='Courses');
 globalThis.result=[c.color,c.symbol,state.transactions.length,state.transactions[0].amount,validBackup(state)];
 `);
 assert.deepEqual(r,['#ff1234','heart',3,1234,true]);
});

test('legacy ignored credits can be restored once without counting savings as salary',()=>{
 const r=run(`
 const date=today(),id='bank-'+'e'.repeat(64);
 const item={id,direction:'credit',date,title:'Virement livret',amount:12000,detail:''};
 state.goals=[{id:'g',title:'Livret',group:'personal',target:0,initial:50000}];
 state.transactions=[{id:'s',type:'income',title:'Salaire',date,amount:90000,status:'done',category:'Salaire'},
 {id:'x',type:'expense',title:'Voyage',date,amount:12000,status:'done',category:'Vacances'}];
 bankData().seen[id]=true;
 bankImport([item],'Test');
 const before=payCycle().left;bankReview(id);
 onSubmit({get:k=>({decision:'transfer',transferGoal:'g'})[k]});
 bankImport([item],'Test');
 const cycle=payCycle();
 globalThis.result=[before,cycle.left,cycle.withdrawn,totals(cycle.recent).income,goalBalance('g'),Object.keys(bankData().ignored).length,validBackup(state)];
 `);
 assert.deepEqual(r,[78000,90000,12000,90000,38000,0,true]);
});
test('archive excludes matched recurring entries and retains ignored entries across refresh',()=>{
 const r=run(fixture+`
 bankReview();onSubmit({get:()=> 'match:manual'});onSubmit({get:()=> 'ignore'});
 const key='g|'+currentMonth();
 state.overrides[key]={...state.transactions.shift(),id:key};
 bankImport(input,'Test');bankArchive();
 globalThis.result=[Object.keys(bankData().ignored),globalThis.dialogOutput.includes('Réexaminer'),validBackup(state)];
 `);
 assert.deepEqual(r,[['bank-'+String(3).padStart(64,'0')],true,true]);
});
test('pay cycle savings cross year end, pair a benefit and deposit, carry only realized cash',()=>{
 const r=run(`
 const day=today();
 state.goals=[{id:'g',title:'Livret Jeune',group:'personal',target:0,initial:0}];
 state.transactions=[{id:'s',title:'Salaire',category:'Salaire',type:'income',status:'done',amount:90000,date:day}];
 cafPlan();onSubmit({get:k=>({benefit:'85',deposit:'60',goal:'g',carry:'12'})[k]});
 const first=state.rules[0].start;
 const c=payCycle();
 const planned=state.rules.map(x=>x.amount);
 const due=occurrenceDate(first,5);
 const before=payCycle(due);
 for(const row of getRows(first).filter(r=>r.recurring))saveOccurrence(row,{...row,status:'done'},'one');
 const after=payCycle(due);
 globalThis.result=[planned,c.carry,before.left,after.left,cycleCarry(occurrenceDate(first,20)),validBackup(state)];
 `,'2026-12-18');
 assert.deepEqual(r,[[8500,6000],1200,91200,93700,93700,true]);
});
test('a late December plan includes the following early January contributions only once',()=>{
 const r=run(`
 state.transactions=[{id:'p',title:'Paie',type:'income',date:'2026-12-18',amount:120000,status:'done',category:'Salaire'}];
 setupSavings();onSubmit({get:()=> '2026-12-18 10 20 0 0 25 65 15 8'});onSubmit();
 state.goals.push({id:'j',group:'personal',title:'Livret Jeune',target:0,initial:0});
 cafPlan();onSubmit({get:k=>({benefit:'95',deposit:'80',carry:'0',goal:'j'})[k]});
 const html=savingsPage();
 const c=payCycle(),budget=budgetPage();
 globalThis.result=[c.start,c.end,c.left,totals(periodRows()).saving,totals(getRows('2026-12')).saving,html.includes('Saisir un achat'),html.includes('Prévu ce cycle'),budget.includes('Mois civil'),validBackup(state)];
 `,'2026-12-23');
 assert.deepEqual(r,['2026-12-18','2027-01-20',109500,17000,6500,true,true,true,true]);
});

const pegFixture=`
 state.goals=[{id:'p',group:'la-poste',title:'PEG',initial:0,target:0}];
 state.rules=[{id:'r',group:'plan',type:'saving',title:'PEG La Poste',category:'PEG',amount:6500,goalId:'p',day:31,scheduled:true,start:'2026-12',end:''}];
 const debit=(n,date)=>({id:'bank-'+String(n).padStart(64,'0'),direction:'debit',amount:6500,title:'PRLV SEPA Plan Entreprise',detail:'',date});
 const first=debit(1,'2026-12-24');
 const before=getRows('2026-12')[0].status;
 bankImport([first],'Test');bankReview();
 const offered=globalThis.dialogOutput.includes('Associer à PEG La Poste');
 onSubmit({get:()=> 'match:plan|2026-12'});
`;
test('PEG uses real debit date, learns a specific title and only posts once per calendar month',()=>{
 const r=run(pegFixture+`
 const jan=debit(2,'2027-01-26');
 const result=bankImport([first,jan],'Test');
 bankImport([jan],'Test');
 const rows=['2026-12','2027-01','2027-02'].flatMap(getRows);
 globalThis.result=[before,offered,result,rows.map(r=>[r.date,r.status]),totals(rows,true).saving,pegRows('2027-02').length,validBackup(state)];
 `,'2027-02-28');
 assert.deepEqual(r,['planned',true,{imported:1,reviews:0},[['2026-12-24','done'],['2027-01-26','done'],['2027-02-28','planned']],13000,2,true]);
});
test('ambiguous PEG debits, changed amount and reserve credits never auto-confirm a plan',()=>{
 const r=run(pegFixture+`
 const items=[debit(2,'2027-01-24'),debit(3,'2027-01-26'),{...debit(4,'2027-02-26'),amount:6900},{...debit(5,'2027-02-26'),direction:'credit',title:'VIR LIVRET'}];
 const result=bankImport(items,'Test');
 globalThis.result=[result,pegRows('2027-02').length,bankNearby(items[3]).length,pegLabel({...first,title:'PRLV SEPA'}),validBackup(state)];
 `,'2027-02-28');
 assert.deepEqual(r,[{imported:0,reviews:4},1,0,'',true]);
});

const snapshotSetup=`
 const b=bankData(),account='c'.repeat(64);
 b.primary=account;
 const movement=(n,type,category,amount)=>({id:'m'+n,title:category,type,category,amount,date:today(),status:'done',note:'',goalId:''});
 state.transactions=[movement(1,'income','Salaire',100000),movement(2,'expense','Virement dépenses fixes',9000),movement(3,'income','Virement dépenses fixes',3000)];
 state.transactions[1].fundsBills=true;
 const balance=b.balances[account]={bank:'Demo',name:'Test',at:today(),kind:'ITAV',amount:92766};
 const pending={title:'<shop>',date:today(),amount:1234};
 replacePreview(b,account,{balance,pendingDebits:[pending]});
`;
test('reconciliation distinguishes available cash, reserved budget and booked balance',()=>{
 const r=run(snapshotSetup+`
 const c=payCycle(),html=cycleSummary(c);
 balance.kind='ITBD';balance.amount=94000;
 const booked=payCycle();
 balance.amount-=21;
 globalThis.result=[c.check.delta,c.left,c.reserved,booked.check.delta,payCycle().check.delta,html.includes('&lt;shop&gt;'),bankCard().includes('Écart estimé'),validBackup(state)];
 `,'2026-03-22');
 assert.deepEqual(r,[0,89766,10234,0,-21,true,true,true]);
});
test('pending snapshot is replaced when booked, expired or disconnected and never enters history',()=>{
 const r=run(snapshotSetup+`
 const before=payCycle().left;
 const count=state.transactions.length;
 bankImport([{...pending,id:'bank-'+'1'.repeat(64),detail:'',direction:'debit'}],'Test');
 replacePreview(b,account,{balance,pendingDebits:[]});
 const after=payCycle();
 b.primary='d'.repeat(64);
 globalThis.result=[before,after.left,after.check.delta,pendingLine(after.check),count,state.transactions.length,payCycle().check];
 `,'2026-03-22');
 assert.deepEqual(r,[89766,89766,0,'',3,4,null]);
});
test('one existing forecast only covers one authorization',()=>{
 const r=run(snapshotSetup+`
 state.transactions.push({...movement(4,'expense','Courses',1234),title:pending.title,status:'planned'});
 replacePreview(b,account,{balance,pendingDebits:[pending,pending]});
 const c=payCycle();globalThis.result=[c.left,c.check.extra,c.check.rows.map(r=>r.covered)];
 `,'2026-03-22');
 assert.deepEqual(r,[88532,1234,[true,false]]);
});
test('refund action restores spending money without income or withdrawal',()=>{
 const r=run(snapshotSetup+`
 const id='bank-'+'3'.repeat(64),credit={id,title:'Virement',amount:1550,detail:'',direction:'credit',date:today(),source:'Test'};
 b.review[id]=credit;bankReview();
 const fd=new FormData();fd.set('decision','refund');const before=payCycle().left;onSubmit(fd);
 const c=payCycle();globalThis.result=[dialogOutput.includes('Remboursement'),c.left-before,c.withdrawn,totals(c.recent).income,totals(c.recent).refunds,validBackup(state)];
 `,'2026-03-22');
 assert.deepEqual(r,[true,1550,0,100000,1550,true]);
});
