"use strict";
const KEY="chef-personnel-v1",VERSION=1,BASE=window.CHEF_RECIPES,CATALOG=window.CHEF_CATALOG,TAGS=window.CHEF_TAGS;
const CATS=[...Object.keys(CATALOG),"Autres"],UNITS=["pièce","g","kg","ml","l","c. à s.","c. à c.","paquet","botte"];
const STAPLES=["Huile d’olive","Sel","Poivre","Paprika","Herbes de Provence","Cumin","Piment","Vinaigre"];
const $=(s,root=document)=>root.querySelector(s), $$=(s,root=document)=>[...root.querySelectorAll(s)];
const h=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const norm=x=>String(x??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
const aliases={"blanc de poulet":"poulet","blancs de poulet":"poulet","filet de poulet":"poulet","filets de poulet":"poulet","oeufs":"oeuf","oeuf":"oeuf","steak hache":"boeuf hache","steaks haches":"boeuf hache","pates":"pates","tortilla":"wrap","tortillas":"wrap","wraps":"wrap","patates douces":"patate douce","pommes de terre":"pomme de terre","fromage de chevre":"chevre","chevre frais":"chevre","creme":"creme fraiche","tomates en boite":"tomates concassees","filet de saumon":"saumon"};
const known=Object.values(CATALOG).flat(),knownKeys=new Set(known.map(norm));
function key(name){let n=norm(name);if(aliases[n])return aliases[n];if(knownKeys.has(n))return n;if(n.endsWith("s")&&knownKeys.has(n.slice(0,-1)))return n.slice(0,-1);return n}
function canonical(name){return known.find(n=>key(n)===key(name))||String(name).trim()}
function catFor(name){let k=key(name);return Object.keys(CATALOG).find(c=>CATALOG[c].some(x=>key(x)===k))||"Autres"}
const factor=u=>({kg:1000,l:1000,"c. à s.":15,"c. à c.":5}[u]||1);
const family=u=>({kg:"g",g:"g",l:"ml",ml:"ml","c. à s.":"ml","c. à c.":"ml"}[u]||u);
const stockKey=(name,unit)=>key(name)+"|"+family(unit);
const num=v=>Math.round(Number(v)*1000)/1000;
const fmt=v=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2}).format(num(v));
const qtyText=(q,u)=>fmt(q)+" "+(u==="pièce"&&q>1?"pièces":u);
function dateKey(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
function dateFrom(s){return new Date(s+"T12:00:00")}
function addDays(s,n){let d=dateFrom(s);d.setDate(d.getDate()+n);return dateKey(d)}
function monday(s=dateKey()){let d=dateFrom(s),day=(d.getDay()+6)%7;return addDays(s,-day)}
function weekLabel(s){let e=addDays(s,6),f=new Intl.DateTimeFormat("fr-FR",{day:"numeric",month:"short"});return f.format(dateFrom(s))+" – "+f.format(dateFrom(e))}
const dayName=s=>dateFrom(s).toLocaleDateString("fr-FR",{weekday:"long"});
function recipeTitle(id){return getRecipe(id)?.title||"Recette supprimée"}
function fresh(){return {app:"chef",version:VERSION,shopping:[],pantry:[],favorites:[],custom:[],plans:{},prefs:{servings:2,mealKinds:["dinner"],maxTime:45,likes:[],avoid:[],staples:true}}}
function validState(s){
 const item=x=>x&&typeof x.id==="string"&&typeof x.name==="string"&&x.name.trim()&&Number.isFinite(x.qty)&&x.qty>0&&UNITS.includes(x.unit)&&CATS.includes(x.cat);
 const recipe=r=>r&&typeof r.id==="string"&&typeof r.title==="string"&&Number.isFinite(r.time)&&Number.isFinite(r.baseServings)&&r.baseServings>0&&Array.isArray(r.tags)&&r.tags.every(t=>typeof t==="string")&&Array.isArray(r.ingredients)&&r.ingredients.length>0&&r.ingredients.every(i=>i&&typeof i.name==="string"&&Number.isFinite(i.qty)&&i.qty>0&&UNITS.includes(i.unit))&&Array.isArray(r.steps)&&r.steps.every(t=>typeof t==="string");
 return s&&s.app==="chef"&&s.version===VERSION&&Array.isArray(s.shopping)&&s.shopping.every(item)&&Array.isArray(s.pantry)&&s.pantry.every(item)&&Array.isArray(s.favorites)&&s.favorites.every(x=>typeof x==="string")&&Array.isArray(s.custom)&&s.custom.every(recipe)&&s.plans&&typeof s.plans==="object"&&!Array.isArray(s.plans)&&Object.values(s.plans).every(p=>p&&typeof p.recipeId==="string"&&Number.isInteger(p.servings)&&p.servings>=1&&p.servings<=12)&&s.prefs&&Number.isInteger(s.prefs.servings)&&s.prefs.servings>=1&&s.prefs.servings<=12&&Array.isArray(s.prefs.mealKinds)&&s.prefs.mealKinds.length>0&&s.prefs.mealKinds.every(k=>["lunch","dinner"].includes(k))&&Number.isFinite(s.prefs.maxTime)&&Array.isArray(s.prefs.likes)&&s.prefs.likes.every(x=>typeof x==="string")&&Array.isArray(s.prefs.avoid)&&s.prefs.avoid.every(x=>typeof x==="string");
}
let state=fresh(),loadError=false;
try{let raw=localStorage.getItem(KEY);if(raw){let parsed=JSON.parse(raw);if(validState(parsed))state=parsed;else loadError=true}}catch{loadError=true}
let page="week",week=monday(),recipeFilter="all",recipeSearch="",recipeTag="",shoppingSearch="",pantrySearch="",toastTimer,dialogSubmit=null;
const iconPaths={
 week:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4M17 3v4M3 10h18M7 14h2m4 0h4m-10 3h4"/>',
 cart:'<path d="M3 4h2l2.4 11h11.2l2.2-8H6"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/>',
 fridge:'<rect x="6" y="3" width="12" height="18" rx="2.5"/><path d="M6 10h12m-9-4v1m0 6v3m-1 5v1m8-1v1"/>',
 recipe:'<path d="M4 5c3-2 6-2 8 0v15c-2-2-5-2-8 0zM20 5c-3-2-6-2-8 0v15c2-2 5-2 8 0z"/><path d="M7 9h2m6 0h2m-10 4h2m6 0h2"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="m9 3-.8 2.7-2 .9-2.5-.8-1.6 2.8 1.8 1.9v2.9l-1.8 1.9 1.6 2.8 2.5-.8 2 .9L9 21h6l.8-2.7 2-.9 2.5.8 1.6-2.8-1.8-1.9v-2.9l1.8-1.9-1.6-2.8-2.5.8-2-.9L15 3z"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',
 check:'<path d="m5 12 4 4L19 6"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',edit:'<path d="m14 5 5 5M4 20l5-1 11-11-5-5L4 14z"/>',trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6"/>',
 heart:'<path d="M20.8 8.5c0-5.3-6.1-6.8-8.8-2.3C9.3 1.7 3.2 3.2 3.2 8.5c0 3.8 5.2 7.8 8.8 11 3.6-3.2 8.8-7.2 8.8-11z"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',users:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2c0-3 3-5 6-5s6 2 6 5v2m1-15a3 3 0 0 1 0 6m2 3c2 1 3 2.5 3 4v2"/>',
 spark:'<path d="M12 2c1 6 3 8 9 10-6 2-8 4-9 10-1-6-3-8-9-10 6-2 8-4 9-10z"/>',
 utensils:'<path d="M4 3v6a4 4 0 0 0 8 0V3M8 3v18M20 3c-3 0-5 4-5 8h5m0-8v18"/>',
 leaf:'<path d="M20 4C8 3 2 8 4 15s14 6 16-11zM5 19c4-5 8-8 12-10"/>',
 fish:'<path d="M3 12c4-6 11-7 15-2l3-3v10l-3-3c-4 5-11 4-15-2z"/><circle cx="9" cy="11" r=".7"/>',
 bowl:'<path d="M3 11h18c0 6-4 10-9 10S3 17 3 11zM7 7c1-3 3-3 4 0m3 0c1-3 3-3 4 0"/>',
 arrow:'<path d="M4 12h15m-5-5 5 5-5 5"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
 upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
 box:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 9h16m-10 4h4"/>',
 shuffle:'<path d="M3 6h3c4 0 6 12 10 12h5m-4-4 4 4-4 4M3 18h3c4 0 6-12 10-12h5m-4-4 4 4-4 4"/>'
};
function icon(n){return '<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(iconPaths[n]||"")+"</svg>"}
const NAV=[["week","week","Semaine"],["shopping","cart","Courses"],["pantry","fridge","Stock"],["recipes","recipe","Recettes"]];
function button(text,action,cls="secondary",data={},ico=""){return '<button type="button" class="btn '+cls+'" data-action="'+action+'" '+Object.entries(data).map(([k,v])=>'data-'+k+'="'+h(v)+'"').join(" ")+">"+(ico?icon(ico):"")+h(text)+"</button>"}
function iconButton(name,action,label,data={},cls=""){return '<button type="button" class="icon-btn '+cls+'" data-action="'+action+'" aria-label="'+h(label)+'" title="'+h(label)+'" '+Object.entries(data).map(([k,v])=>'data-'+k+'="'+h(v)+'"').join(" ")+">"+icon(name)+"</button>"}
function toast(msg,error=false){let el=$("#toast");el.textContent=msg;el.className="toast show"+(error?" error":"");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.className="toast",3400)}
function persist(msg){try{localStorage.setItem(KEY,JSON.stringify(state));render();if(msg)toast(msg)}catch(e){render();toast("Enregistrement impossible sur cet appareil. Exporte une sauvegarde.",true)}}
function allRecipes(){const merged=new Map(BASE.map(r=>[r.id,r]));state.custom.forEach(r=>merged.set(r.id,r));return [...merged.values()]}
function getRecipe(id){return allRecipes().find(r=>r.id===id)}
function freshStock(){const m=new Map();for(let x of [...state.pantry.filter(x=>!x.expiry||x.expiry>=dateKey()),...state.shopping.filter(x=>x.checked)]){let k=stockKey(x.name,x.unit);m.set(k,(m.get(k)||0)+x.qty*factor(x.unit))}return m}
function staple(i){return state.prefs.staples&&STAPLES.some(n=>key(n)===key(i.name))}
function adjust(i,r,servings){return i.qty*servings/r.baseServings}
function matching(r,servings=state.prefs.servings,stock=freshStock()){
 const working=new Map(stock),details=[];let total=0,available=0;
 for(const i of r.ingredients){let qty=adjust(i,r,servings),k=stockKey(i.name,i.unit),req=qty*factor(i.unit),have=working.get(k)||0,base=staple(i),ok=base||have+1e-6>=req;
 if(!base){total++;if(ok)available++;working.set(k,Math.max(0,have-req))}
 details.push({...i,qty:num(qty),ok,base,missing:num(base?0:Math.max(0,req-have)/factor(i.unit)),have:num(have/factor(i.unit))})}
 return {details,available,total,ratio:total?available/total:1,ready:available===total,missing:details.filter(i=>!i.ok)};
}
function reduceStock(stock,r,servings){const m=new Map(stock);for(const i of r.ingredients){if(staple(i))continue;let k=stockKey(i.name,i.unit);m.set(k,Math.max(0,(m.get(k)||0)-adjust(i,r,servings)*factor(i.unit)))}return m}
function allowed(r){return !state.prefs.avoid.some(a=>r.ingredients.some(i=>key(i.name)===key(a)||norm(i.name).includes(norm(a)))||r.tags.some(t=>norm(t)===norm(a)))}
function compatible(r){return allowed(r)&&r.time<=state.prefs.maxTime}
function kinds(){return ["lunch","dinner"].filter(x=>state.prefs.mealKinds.includes(x))}
const kindLabel=k=>k==="lunch"?"Midi":"Soir",slotKey=(d,k)=>d+"|"+k;
function dayKinds(d){return ["lunch","dinner"].filter(k=>kinds().includes(k)||state.plans[slotKey(d,k)])}
function weekSlots(){return Array.from({length:7},(_,i)=>addDays(week,i)).flatMap(d=>dayKinds(d).map(k=>({date:d,kind:k,id:slotKey(d,k)})))}
function reservedStock(except=""){let stock=freshStock();for(const slot of weekSlots()){let p=state.plans[slot.id],r=p&&getRecipe(p.recipeId);if(r&&!p.cooked&&slot.id!==except)stock=reduceStock(stock,r,p.servings)}return stock}
function score(r,stock,servings,used){let a=matching(r,servings,stock),favorite=state.favorites.includes(r.id)?10:0,tagBonus=r.tags.filter(t=>state.prefs.likes.includes(t)).length*5,expiryBonus=state.pantry.filter(x=>x.expiry&&x.expiry>=dateKey()&&x.expiry<=addDays(dateKey(),3)&&r.ingredients.some(i=>key(i.name)===key(x.name))).length*4;return a.ratio*100-a.missing.length*2+favorite+tagBonus+expiryBonus-(used.has(r.id)?120:0)+Math.random()*1.5}
function recipePool(){return allRecipes().filter(r=>compatible(r)&&!r.tags.includes("Dessert"))}
function generateWeek(replace=false){
 let pool=recipePool();if(!pool.length){toast("Aucune recette compatible. Ajuste tes préférences.",true);return}
 let targets=weekSlots().filter(slot=>{let p=state.plans[slot.id];return kinds().includes(slot.kind)&&(!p||(replace&&!p.cooked))});
 if(!targets.length){toast("Tous les créneaux sont déjà remplis.");return}
 // Reserve quantities for retained uncooked meals before composing the remaining slots.
 let used=new Set(),stock=freshStock();for(let slot of weekSlots()){let p=state.plans[slot.id],r=p&&getRecipe(p.recipeId);if(r&&!targets.some(t=>t.id===slot.id)){used.add(r.id);if(!p.cooked)stock=reduceStock(stock,r,p.servings)}}
 for(let slot of targets){let servings=state.plans[slot.id]?.servings||state.prefs.servings;let r=pool.map(r=>({r,s:score(r,stock,servings,used)})).sort((a,b)=>b.s-a.s)[0]?.r;if(!r)continue;state.plans[slot.id]={recipeId:r.id,servings,cooked:false};used.add(r.id);stock=reduceStock(stock,r,servings)}
 persist(targets.length+" repas proposés selon tes provisions et préférences.");
}
function setPage(p){page=p;render();window.scrollTo({top:0,behavior:"instant"})}
function pageHead(over,title,desc,actions=""){return '<header class="page-head"><div class="intro"><div class="eyebrow">'+h(over)+'</div><h1>'+h(title)+'</h1><p>'+h(desc)+'</p></div><div class="actions">'+actions+'</div></header>'}
function empty(ico,title,desc,action=""){return '<div class="empty-state"><div class="empty-symbol">'+icon(ico)+'</div><h3>'+h(title)+'</h3><p>'+h(desc)+'</p>'+action+'</div>'}
function summary(label,val,ico,note="",green=false){return '<div class="card summary"><div class="summary-marker '+(green?"green":"")+'">'+icon(ico)+'</div><div><strong>'+h(val)+'</strong><small>'+h(label)+'</small>'+(note?'<small>'+h(note)+'</small>':"")+'</div></div>'}
function weekPicker(){return '<div class="week-switch">'+iconButton("left","prev-week","Semaine précédente")+'<strong>'+h(weekLabel(week))+'</strong>'+iconButton("right","next-week","Semaine suivante")+'</div>'}
function weekPage(){
 const slots=weekSlots(),filled=slots.filter(s=>state.plans[s.id]),cooked=filled.filter(s=>state.plans[s.id].cooked).length,checked=state.shopping.filter(x=>x.checked).length;
 let stock=freshStock(),availability={};for(const slot of slots){let p=state.plans[slot.id],r=p&&getRecipe(p.recipeId);if(r&&!p.cooked){availability[slot.id]=matching(r,p.servings,stock);stock=reduceStock(stock,r,p.servings)}}
 let ready=Object.values(availability).filter(m=>m.ready).length;
 let days=Array.from({length:7},(_,i)=>{let d=addDays(week,i);const mealHtml=dayKinds(d).map(k=>{
  let id=slotKey(d,k),p=state.plans[id],r=p&&getRecipe(p.recipeId);
  if(!r)return '<div class="meal-slot empty"><div class="slot-type">'+kindLabel(k)+'</div>'+button("Choisir une recette","choose-slot","ghost small",{slot:id},"plus")+'</div>';
  let match=availability[id],status=p.cooked?"Cuisiné":match?.ready?"Tout est disponible":(match?.missing.length||0)+" ingrédient"+((match?.missing.length||0)>1?"s":"")+" à prévoir";
  return '<div class="meal-slot '+(p.cooked?"cooked":"")+'"><div class="slot-type">'+kindLabel(k)+'</div><button style="text-align:left;background:none;padding:0" data-action="recipe-detail" data-id="'+h(r.id)+'" data-servings="'+p.servings+'"><h3>'+h(r.title)+'</h3></button><span class="slot-meta">'+r.time+' min · '+p.servings+' pers.</span><span class="slot-status '+(!p.cooked&&!match?.ready?"missing":"")+'">'+h(status)+'</span><div class="slot-actions">'+(p.cooked?button("Retirer","remove-slot","secondary small",{slot:id}):button("Cuisiné","cook-slot","gold small",{slot:id},"check")+button("Changer","choose-slot","secondary small",{slot:id})+iconButton("trash","remove-slot","Retirer ce repas",{slot:id}))+'</div></div>';
 }).join("");
 return '<section class="day-card '+(d===dateKey()?"today":"")+'"><div class="day-heading"><strong>'+h(dayName(d))+'</strong><span>'+dateFrom(d).getDate()+'</span></div><div class="day-slots '+(dayKinds(d).length===1?"single":"")+'">'+mealHtml+'</div></section>'}).join("");
 return pageHead("À table","Ma semaine","Des repas qui te ressemblent, pensés à partir de ce que tu as déjà.",weekPicker()+button("Aujourd’hui","current-week","secondary")+button("Préférences","nav","secondary",{page:"settings"},"settings"))+
 '<div class="summary-grid">'+summary("Repas planifiés",filled.length+"/"+slots.length,"week")+summary("Repas prêts à cuisiner",ready,"utensils",cooked?cooked+" déjà cuisiné(s)":"",true)+summary("Produits en stock",state.pantry.length+checked,"fridge")+'</div>'+
 '<section class="hero"><div class="hero-info"><h2>'+(filled.length?"Une semaine qui s’organise":"Qu’est-ce qu’on mange ?")+'</h2><p>'+(state.pantry.length||checked?"Chef utilise tes provisions, tes préférences et le temps dont tu disposes pour composer tes repas.":"Commence par saisir tes courses ou ton stock. Tu peux aussi générer une semaine dès maintenant et obtenir la liste des ingrédients manquants.")+'</p></div>'+button(filled.length<slots.length?"Compléter ma semaine":"Recomposer la semaine",filled.length<slots.length?"generate":"regenerate","gold",{},"spark")+'</section>'+
 '<div class="section-title"><h2>Mon planning</h2><div class="actions">'+button("Ingrédients manquants","week-missing","secondary",{ },"cart")+'</div></div><div class="week-grid">'+days+'</div>'+
 '<div class="card space-top"><div class="card-head"><div><h2>Préparer les courses</h2><p>Ajoute uniquement ce qu’il manque pour tes repas de la semaine. Chef tient compte du stock et des achats déjà sur ta liste.</p></div></div>'+button("Ajouter les ingrédients manquants","week-missing","gold",{},"cart")+'</div>';
}
function itemRows(items,mode){
 const groups=CATS.map(c=>[c,items.filter(i=>i.cat===c)]).filter(x=>x[1].length);
 return groups.map(([c,list])=>'<section class="list-group"><div class="group-title">'+h(c)+'</div>'+list.map(i=>{
 let q=qtyText(i.qty,i.unit),expiry=i.expiry?'<small class="'+(i.expiry<dateKey()?"slot-status missing":"muted")+'">À utiliser avant le '+h(dateFrom(i.expiry).toLocaleDateString("fr-FR"))+(i.expiry<dateKey()?" · date dépassée":"")+'</small>':"";
 return '<div class="item-row '+(i.checked?"done":"")+'">'+(mode==="shopping"?'<label class="check-name"><input type="checkbox" data-shop-check="'+h(i.id)+'" '+(i.checked?"checked":"")+'><span class="item-name">'+h(i.name)+'</span></label>':'<div style="flex:1;min-width:0"><div class="item-name">'+h(i.name)+'</div>'+expiry+'</div>')+'<span class="item-quantity">'+h(q)+'</span><div class="item-actions">'+iconButton("edit","edit-item","Modifier "+i.name,{mode,id:i.id})+iconButton("trash","delete-item","Supprimer "+i.name,{mode,id:i.id})+'</div></div>'
 }).join("")+'</section>').join("");
}
function shoppingPage(){
 let total=state.shopping.length,checked=state.shopping.filter(i=>i.checked).length,items=state.shopping.filter(i=>norm(i.name).includes(norm(shoppingSearch)));
 return pageHead("Mes achats","Mes courses","Une liste par rayon, prête pour le magasin. Coche les produits achetés.",button("Nouvel article","add-item","primary",{mode:"shopping"},"plus"))+
 '<div class="summary-grid">'+summary("Articles à acheter",total-checked,"cart")+summary("Articles achetés",checked,"check","",true)+summary("Liste complétée",total?Math.round(checked/total*100)+" %":"0 %","spark")+'</div>'+
 '<div class="two-cols"><div class="card"><div class="card-head"><div><h2>Ma liste</h2><p>'+total+' article'+(total>1?"s":"")+'</p></div>'+button("Ajouter","add-item","secondary small",{mode:"shopping"},"plus")+'</div>'+
 '<div class="toolbar"><input id="shopping-search" type="search" placeholder="Rechercher un article…" value="'+h(shoppingSearch)+'"></div>'+
 (items.length?itemRows(items,"shopping"):empty("cart",total?"Aucun résultat":"Ta liste est vide",total?"Essaie une autre recherche.":"Ajoute tes produits habituels ou les ingrédients qui manquent à ta semaine.",button("Ajouter un article","add-item","secondary",{mode:"shopping"},"plus")))+'</div>'+
 '<div class="stack"><div class="card side-note"><h2>De retour des courses ?</h2><p>Les articles cochés sont déjà pris en compte pour tes recettes. Range-les dans ton stock pour les retrouver et libérer ta liste.</p>'+button("Ranger "+checked+" achat"+(checked>1?"s":""),"store-shopping","gold",{},"fridge")+'</div><div class="card"><h2>Courses de la semaine</h2><p class="muted" style="margin:9px 0 16px;font-size:13px">Remplis ta liste avec ce qui manque à tes repas planifiés.</p>'+button("Voir mes ingrédients manquants","week-missing","secondary",{},"cart")+'</div></div></div>';
}
function pantryPage(){
 let checked=state.shopping.filter(x=>x.checked).length,items=state.pantry.filter(i=>norm(i.name).includes(norm(pantrySearch))),exp=state.pantry.filter(i=>i.expiry&&i.expiry>=dateKey()&&i.expiry<=addDays(dateKey(),3)).length,ready=allRecipes().filter(r=>allowed(r)&&matching(r).ready).length;
 return pageHead("Mes provisions","Mon stock","Tout ce que tu as dans le frigo, le congélateur et les placards.",button("Ajouter un produit","add-item","primary",{mode:"pantry"},"plus"))+
 '<div class="summary-grid">'+summary("Produits rangés",state.pantry.length,"fridge")+summary("À utiliser prochainement",exp,"clock")+summary("Recettes réalisables",ready,"utensils","",true)+'</div>'+
 '<div class="two-cols"><div class="card"><div class="card-head"><div><h2>Mes produits</h2><p>Quantités et dates facultatives.</p></div>'+button("Ajouter","add-item","secondary small",{mode:"pantry"},"plus")+'</div><div class="toolbar"><input id="pantry-search" type="search" value="'+h(pantrySearch)+'" placeholder="Rechercher un produit…"></div>'+
 (items.length?itemRows(items,"pantry"):empty("fridge",state.pantry.length?"Aucun résultat":"Ton stock est vide",state.pantry.length?"Essaie une autre recherche.":"Ajoute les aliments que tu as déjà ou range tes achats cochés.",button("Ajouter un produit","add-item","secondary",{mode:"pantry"},"plus")))+'</div><div class="stack"><div class="card side-note"><h2>Recettes avec mes ingrédients</h2><p>Chef compare les quantités disponibles aux ingrédients nécessaires. Les aliments dont la date est dépassée ne sont pas inclus dans les suggestions.</p>'+button("Voir mes recettes possibles","recipes-ready","gold",{},"recipe")+'</div>'+(checked?'<div class="card"><h2>'+checked+' achat'+(checked>1?"s":"")+' à ranger</h2><p class="muted" style="margin:9px 0 15px">Ils sont déjà comptés dans les ingrédients disponibles.</p>'+button("Ranger mes achats","store-shopping","secondary",{},"fridge")+'</div>':"")+'</div></div>';
}
function recipeStyle(r){return r.tags.includes("Poisson")?["blue","fish"]:r.tags.includes("Végétarien")?["green","leaf"]:r.tags.includes("Bowl")?["","bowl"]:r.tags.includes("Poulet")?["rose","utensils"]:["","utensils"]}
function recipesPage(){
 let rs=allRecipes().filter(r=>allowed(r)).filter(r=>!recipeSearch||norm(r.title+" "+r.ingredients.map(i=>i.name).join(" ")).includes(norm(recipeSearch))).filter(r=>!recipeTag||r.tags.includes(recipeTag));
 if(recipeFilter==="favorite")rs=rs.filter(r=>state.favorites.includes(r.id));if(recipeFilter==="ready")rs=rs.filter(r=>matching(r).ready);if(recipeFilter==="custom")rs=rs.filter(r=>state.custom.some(x=>x.id===r.id));
 rs.sort((a,b)=>matching(b).ratio-matching(a).ratio||Number(state.favorites.includes(b.id))-Number(state.favorites.includes(a.id))||a.title.localeCompare(b.title,"fr"));
 let filters=[["all","Toutes"],["ready","Avec mon stock"],["favorite","Favoris"],["custom","Mes recettes"]].map(([v,l])=>'<button class="chip '+(recipeFilter===v?"active":"")+'" data-action="recipe-filter" data-filter="'+v+'">'+h(l)+'</button>').join("");
 let cards=rs.map(r=>{let m=matching(r),[className,ico]=recipeStyle(r);return '<article class="card recipe-card"><div class="recipe-top '+className+'"><div class="recipe-icon">'+icon(ico)+'</div>'+iconButton("heart","favorite",state.favorites.includes(r.id)?"Retirer des favoris":"Ajouter aux favoris",{id:r.id},"fav-btn "+(state.favorites.includes(r.id)?"active":""))+'</div><div class="recipe-inner"><h2 class="recipe-name">'+h(r.title)+'</h2><div class="recipe-sub">'+icon("clock")+r.time+' min · '+icon("users")+state.prefs.servings+' pers.</div><div class="recipe-tags">'+r.tags.slice(0,3).map(t=>'<span class="tag">'+h(t)+'</span>').join("")+'</div><div class="match-bar"><span style="width:'+Math.round(m.ratio*100)+'%"></span></div><div class="match-label '+(m.ready?"ready":"")+'">'+(m.ready?"Tout est disponible":m.available+"/"+m.total+" ingrédients en stock")+'</div>'+button("Voir la recette","recipe-detail","secondary",{id:r.id})+'</div></article>'}).join("");
 return pageHead("À cuisiner","Mes recettes","Des idées simples et gourmandes, avec les ingrédients que tu as déjà.",button("Nouvelle recette","new-recipe","primary",{},"plus"))+
 '<div class="toolbar"><input id="recipe-search" type="search" placeholder="Rechercher un plat ou un ingrédient…" value="'+h(recipeSearch)+'"><select id="recipe-tag" aria-label="Filtrer par type"><option value="">Tous les types</option>'+TAGS.map(t=>'<option '+(recipeTag===t?"selected":"")+' value="'+h(t)+'">'+h(t)+'</option>').join("")+'</select></div><div class="filters">'+filters+'</div>'+
 '<div class="section-title"><h2>'+rs.length+' recette'+(rs.length!==1?"s":"")+'</h2><small>Triées par disponibilité</small></div>'+
 (rs.length?'<div class="recipe-grid">'+cards+'</div>':'<div class="card">'+empty("recipe","Aucune recette correspondante","Essaie d’ajouter des ingrédients, de modifier les filtres ou de créer ta propre recette.",button("Toutes les recettes","recipe-filter","secondary",{filter:"all"}))+'</div>');
}
function settingsPage(){let p=state.prefs;return pageHead("Chef","Mes préférences","Personnalise tes suggestions et garde le contrôle de tes données.")+'<div class="settings-grid"><section class="card settings-card"><h2>Mes repas</h2><p>Ces réglages orientent la génération de ton planning, sans t’empêcher de choisir tes repas manuellement.</p><form id="prefs-form" class="fields"><div class="fields two"><label class="field">Nombre de personnes<input type="number" name="servings" min="1" max="12" required value="'+p.servings+'"></label><label class="field">Temps maximum (min)<input type="number" name="maxTime" min="10" max="240" required value="'+p.maxTime+'"></label></div><div class="field">Repas à planifier<div class="picker-row">'+["lunch","dinner"].map(k=>'<label><input type="checkbox" name="mealKind" value="'+k+'" '+(p.mealKinds.includes(k)?"checked":"")+'>'+kindLabel(k)+'</label>').join("")+'</div></div><div class="field">Ce que j’aime<div class="picker-row">'+TAGS.map(t=>'<label><input type="checkbox" name="like" value="'+h(t)+'" '+(p.likes.includes(t)?"checked":"")+'>'+h(t)+'</label>').join("")+'</div></div><label class="field">Ingrédients ou types à éviter<textarea name="avoid" placeholder="Ex. champignons, poisson, chèvre">'+h(p.avoid.join(", "))+'</textarea><span class="form-hint">Sépare les mots par des virgules. Les recettes correspondantes seront exclues des propositions. Vérifie toi-même les étiquettes si tu as une allergie.</span></label><label style="display:flex;align-items:flex-start;gap:8px;font-size:13px"><input type="checkbox" name="staples" '+(p.staples?"checked":"")+'> Considérer le sel, poivre, huile et les assaisonnements de base comme disponibles.</label><button class="btn primary" type="submit">Enregistrer mes préférences</button></form></section><div class="stack"><section class="card settings-card"><h2>Mes données</h2><p>Tout est enregistré localement sur cet appareil. Une sauvegarde permet de transférer tes recettes, ton stock et ton planning vers un autre appareil. Il n’y a pas de synchronisation automatique.</p><div class="actions" style="justify-content:flex-start">'+button("Exporter","export","secondary",{},"download")+button("Importer","import","secondary",{},"upload")+'</div></section><section class="card settings-card"><h2>Mon organisation</h2><p>Retrouve tes budgets, ton épargne et ton planning personnel dans Joy.</p><a class="btn secondary" href="../">Ouvrir Joy '+icon("arrow")+'</a></section><section class="card settings-card"><h2>Fonctionnement des suggestions</h2><p>Chef sélectionne des recettes de son catalogue et de ta collection personnelle. Il tient compte des quantités, des goûts, de la durée et des repas déjà planifiés. Il ne fait pas appel à une IA en ligne ni à un service payant.</p></section></div></div>'}
function render(){
 for(let [selector,cls] of [["#desktop-nav","nav-button"],["#mobile-nav","nav-button"]])$(selector).innerHTML=NAV.map(([p,i,l])=>'<button class="'+cls+' '+(page===p?"active":"")+'" data-action="nav" data-page="'+p+'" '+(page===p?'aria-current="page"':"")+'>'+icon(i)+'<span>'+h(l)+'</span></button>').join("");
 $("#settings-btn").innerHTML=icon("settings");$("#settings-btn").classList.toggle("active",page==="settings");
 $("#main").innerHTML=({week:weekPage,shopping:shoppingPage,pantry:pantryPage,recipes:recipesPage,settings:settingsPage}[page]||weekPage)();
}
function openDialog(title,body,foot="",submit=null){const d=$("#dialog");if(d.open)d.close();dialogSubmit=submit;d.innerHTML='<form id="dialog-form"><div class="dialog-head"><h2>'+h(title)+'</h2>'+iconButton("close","close-dialog","Fermer")+'</div><div class="dialog-body">'+body+'</div>'+(foot?'<div class="dialog-foot">'+foot+'</div>':"")+'</form>';d.showModal()}
function dismiss(){if($("#dialog").open)$("#dialog").close();dialogSubmit=null}
const submitBtn=(label="Enregistrer")=>'<button class="btn primary" type="submit">'+h(label)+'</button>';
function confirmDialog(title,message,fn,label="Confirmer"){openDialog(title,'<p class="muted">'+h(message)+'</p>',button("Annuler","close-dialog")+submitBtn(label),()=>{dismiss();fn()})}
function unitOptions(current="pièce"){return UNITS.map(u=>'<option value="'+h(u)+'" '+(u===current?"selected":"")+'>'+h(u)+'</option>').join("")}
function catOptions(current){return ['<option value="">Automatique</option>',...CATS.map(c=>'<option value="'+h(c)+'" '+(c===current?"selected":"")+'>'+h(c)+'</option>')].join("")}
function ingredientDatalist(){return '<datalist id="ingredient-names">'+known.map(n=>'<option value="'+h(n)+'"></option>').join("")+'</datalist>'}
function itemDialog(mode,id){
 let list=mode==="shopping"?state.shopping:state.pantry,item=list.find(x=>x.id===id);
 let body='<div class="fields"><label class="field">Produit<input name="name" list="ingredient-names" required maxlength="100" placeholder="Ex. Patate douce" value="'+h(item?.name||"")+'"></label>'+ingredientDatalist()+'<div class="fields two"><label class="field">Quantité<input name="qty" type="number" min=".01" max="100000" step="any" required value="'+(item?.qty||1)+'"></label><label class="field">Unité<select name="unit">'+unitOptions(item?.unit||"pièce")+'</select></label></div><label class="field">Rayon<select name="cat">'+catOptions(item?.cat||"")+'</select></label>'+(mode==="pantry"?'<label class="field">À utiliser avant (facultatif)<input type="date" name="expiry" value="'+h(item?.expiry||"")+'"></label>':"")+'</div>';
 openDialog(item?"Modifier le produit":mode==="shopping"?"Ajouter un article":"Ajouter un produit",body,button("Annuler","close-dialog")+submitBtn(item?"Enregistrer":"Ajouter"),f=>{
   let name=canonical(f.get("name")),qty=Number(f.get("qty")),unit=f.get("unit");if(!name||!Number.isFinite(qty)||qty<=0)return toast("Renseigne un produit et une quantité valides.",true);
   let next={id:item?.id||uid(),name,qty:num(qty),unit,cat:f.get("cat")||catFor(name),...(mode==="shopping"?{checked:item?.checked||false}:{expiry:f.get("expiry")||""})};
   if(item){let pos=list.findIndex(x=>x.id===id);list[pos]=next}else list.push(next);dismiss();persist(item?"Produit modifié":"Produit ajouté");
 });
}
function storeShopping(notify=true){let checked=state.shopping.filter(x=>x.checked);if(!checked.length){if(notify)toast("Coche d’abord les articles achetés.");return 0}
 for(let x of checked){let match=state.pantry.find(p=>key(p.name)===key(x.name)&&p.unit===x.unit&&!p.expiry);if(match)match.qty=num(match.qty+x.qty);else state.pantry.push({id:uid(),name:x.name,qty:x.qty,unit:x.unit,cat:x.cat,expiry:""})}
 state.shopping=state.shopping.filter(x=>!x.checked);if(notify)persist(checked.length+" achat(s) rangé(s) dans ton stock.");return checked.length;
}
function missingForWeek(){let stock=freshStock(),needed=new Map();
 for(let slot of weekSlots()){let p=state.plans[slot.id],r=p&&getRecipe(p.recipeId);if(!r||p.cooked)continue;let m=matching(r,p.servings,stock);stock=reduceStock(stock,r,p.servings);for(let i of m.missing){let k=stockKey(i.name,i.unit),q=i.missing*factor(i.unit);if(!needed.has(k))needed.set(k,{name:i.name,unit:family(i.unit),qty:0});needed.get(k).qty+=q}}
 return [...needed.values()].map(i=>({...i,qty:num(i.qty)}));
}
function shoppingOutstanding(items){let planned=new Map();for(let x of state.shopping.filter(x=>!x.checked)){let k=stockKey(x.name,x.unit);planned.set(k,(planned.get(k)||0)+x.qty*factor(x.unit))}
 const result=[];for(let i of items){let k=stockKey(i.name,i.unit),q=i.qty*factor(i.unit),already=planned.get(k)||0,missing=Math.max(0,q-already);planned.set(k,Math.max(0,already-q));if(missing>1e-6)result.push({...i,qty:num(missing/factor(i.unit))})}return result;
}
function addShopping(items){let outstanding=shoppingOutstanding(items);for(let i of outstanding){let existing=state.shopping.find(x=>!x.checked&&key(x.name)===key(i.name)&&x.unit===i.unit);if(existing)existing.qty=num(existing.qty+i.qty);else state.shopping.push({id:uid(),name:canonical(i.name),qty:num(i.qty),unit:i.unit,cat:catFor(i.name),checked:false})}persist(outstanding.length?outstanding.length+" ingrédient(s) ajouté(s) aux courses.":"Tout est déjà disponible ou sur ta liste.");return outstanding.length}
function missingDialog(){let items=missingForWeek(),out=shoppingOutstanding(items);
 openDialog("Courses de ma semaine",!items.length?'<p class="muted">Aucun ingrédient manquant pour les repas planifiés non cuisinés. Si ta semaine est vide, commence par ajouter des repas.</p>':'<p class="muted" style="margin-bottom:13px">Les quantités tiennent compte de tous les repas planifiés sur cette semaine et de tes provisions.</p>'+items.map(i=>'<div class="ingredient-line"><strong>'+h(i.name)+'</strong><span>'+h(qtyText(i.qty,i.unit))+'</span></div>').join("")+'<p class="muted space-top">'+(out.length?out.length+' produit(s) à ajouter en plus de ta liste actuelle.':"Tous ces produits sont déjà sur ta liste de courses.")+'</p>',button("Fermer","close-dialog")+ (out.length?submitBtn("Ajouter à ma liste"):""),()=>{dismiss();addShopping(items)});
}
function recipeDialog(id,servings=state.prefs.servings){let r=getRecipe(id);if(!r)return;servings=Math.max(1,Math.min(12,Number(servings)||state.prefs.servings));let m=matching(r,servings);
 let body='<div class="recipe-detail-top">'+icon("clock")+r.time+' min · '+icon("users")+servings+' personnes <div class="week-switch">'+iconButton("minus","recipe-serving","Une personne en moins",{id,servings:Math.max(1,servings-1)})+'<strong>'+servings+'</strong>'+iconButton("plus","recipe-serving","Une personne en plus",{id,servings:Math.min(12,servings+1)})+'</div>'+iconButton("heart","favorite-detail","Favori",{id,servings},"fav-btn "+(state.favorites.includes(id)?"active":""))+'</div><div class="recipe-tags">'+r.tags.map(t=>'<span class="tag">'+h(t)+'</span>').join("")+'</div><div class="match-bar space-top"><span style="width:'+Math.round(m.ratio*100)+'%"></span></div><p class="match-label '+(m.ready?"ready":"")+'" style="margin-top:5px">'+(m.ready?"Tous les ingrédients sont disponibles":m.available+" sur "+m.total+" ingrédients en stock")+'</p><div class="ingredients-detail"><h3>Ingrédients</h3>'+m.details.map(i=>'<div class="ingredient-line"><span>'+h(i.name)+' <small>· '+h(qtyText(i.qty,i.unit))+'</small></span><span class="'+(i.ok?"available":"missing")+'">'+(i.base?"Placard":i.ok?icon("check"):"Manque "+h(qtyText(i.missing,i.unit)))+'</span></div>').join("")+'</div><h3>Préparation</h3><ol class="step-list">'+r.steps.map(t=>'<li>'+h(t)+'</li>').join("")+'</ol><div class="actions" style="justify-content:flex-start">'+button("Modifier","edit-recipe","secondary",{id},"edit")+(state.custom.some(x=>x.id===id)?button("Supprimer ma version","delete-recipe","danger",{id},"trash"):"")+'</div>';
 openDialog(r.title,body,button("Planifier","plan-recipe","secondary",{id,servings},"week")+(m.missing.length?button("Ajouter les manquants","recipe-missing","gold",{id,servings},"cart"):button("Fermer","close-dialog","primary")));
}
function ingredientEdit(i={name:"",qty:1,unit:"pièce"}){return '<div class="ingredient-edit"><input name="ing_name" list="ingredient-names" aria-label="Ingrédient" placeholder="Ingrédient" value="'+h(i.name)+'" required maxlength="100"><input name="ing_qty" aria-label="Quantité" type="number" min=".01" max="100000" step="any" value="'+i.qty+'" required><select name="ing_unit" aria-label="Unité">'+unitOptions(i.unit)+'</select>'+iconButton("trash","remove-ingredient","Retirer cet ingrédient")+'</div>'}
function recipeEdit(id){let old=id&&getRecipe(id),r=old||{title:"",time:25,baseServings:2,tags:[],ingredients:[{name:"",qty:1,unit:"pièce"}],steps:[]};
 openDialog(old?"Modifier la recette":"Créer ma recette",'<div class="fields"><label class="field">Nom de la recette<input name="title" required maxlength="150" value="'+h(r.title)+'" placeholder="Ex. Bowl de poulet"></label><div class="fields two"><label class="field">Durée (min)<input name="time" type="number" min="1" max="350" value="'+r.time+'" required></label><label class="field">Recette pour (personnes)<input name="baseServings" type="number" min="1" max="12" value="'+r.baseServings+'" required></label></div><div class="field">Types de recette<div class="picker-row">'+TAGS.map(t=>'<label><input type="checkbox" name="tag" value="'+h(t)+'" '+(r.tags.includes(t)?"checked":"")+'>'+h(t)+'</label>').join("")+'</div></div><div class="field">Ingrédients<div id="ingredient-editor">'+r.ingredients.map(ingredientEdit).join("")+'</div>'+ingredientDatalist()+button("Ajouter un ingrédient","add-ingredient","secondary small",{},"plus")+'</div><label class="field">Étapes (une par ligne)<textarea name="steps" rows="6" required placeholder="1. Préparer les légumes…">'+h(r.steps.join("\n"))+'</textarea></label></div>',button("Annuler","close-dialog")+submitBtn(),f=>{
 let ingredients=$$("#ingredient-editor .ingredient-edit").map(row=>({name:canonical($('[name="ing_name"]',row).value),qty:num($('[name="ing_qty"]',row).value),unit:$('[name="ing_unit"]',row).value}));
 let steps=String(f.get("steps")).split("\n").map(x=>x.trim()).filter(Boolean),title=String(f.get("title")).trim();
 if(!ingredients.length||ingredients.some(i=>!i.name||i.qty<=0)||!steps.length||!title)return toast("Complète les ingrédients et les étapes.",true);
 let next={id:old?.id||uid(),title,time:Number(f.get("time")),baseServings:Number(f.get("baseServings")),tags:f.getAll("tag"),ingredients,steps};state.custom=state.custom.filter(x=>x.id!==next.id);state.custom.push(next);dismiss();page="recipes";recipeFilter="custom";recipeSearch="";recipeTag="";persist("Recette enregistrée.");
 });
}
function planRecipeDialog(id,servings){let r=getRecipe(id);if(!r)return;openDialog("Planifier ce repas",'<div class="fields"><p><strong>'+h(r.title)+'</strong></p><label class="field">Jour<input type="date" name="date" required value="'+h(week===monday()?dateKey():week)+'"></label><label class="field">Repas<select name="kind">'+kinds().map(k=>'<option value="'+k+'">'+kindLabel(k)+'</option>').join("")+'</select></label><label class="field">Personnes<input type="number" min="1" max="12" required name="servings" value="'+servings+'"></label></div>',button("Annuler","close-dialog")+submitBtn("Planifier"),f=>{let s=slotKey(f.get("date"),f.get("kind")),n=Number(f.get("servings"));const set=()=>{state.plans[s]={recipeId:id,servings:n,cooked:false};week=monday(f.get("date"));page="week";dismiss();persist("Repas planifié.")};if(state.plans[s])confirmDialog("Remplacer le repas ?","Un repas existe déjà pour ce créneau.",set,"Remplacer");else set()})}
function chooseSlot(id){let p=state.plans[id],servings=p?.servings||state.prefs.servings,stock=reservedStock(id);let pool=allRecipes().filter(allowed).sort((a,b)=>matching(b,servings,stock).ratio-matching(a,servings,stock).ratio||a.time-b.time);openDialog("Choisir un repas",'<p class="muted" style="margin-bottom:10px">Suggestions selon tes provisions restantes pour cette semaine.</p><div class="choice-list">'+pool.map(r=>{let m=matching(r,servings,stock);return '<button type="button" data-action="select-slot" data-slot="'+h(id)+'" data-id="'+h(r.id)+'" data-servings="'+servings+'"><span><strong>'+h(r.title)+'</strong><small>'+r.time+' min · '+(m.ready?"Ingrédients disponibles":m.missing.length+" manquant(s)")+'</small></span>'+icon("plus")+'</button>'}).join("")+(pool.length?"":'<p>Aucune recette compatible avec tes exclusions.</p>')+'</div>',button("Fermer","close-dialog"))}
function consume(r,servings){storeShopping(false);let missing=0;for(let i of r.ingredients){if(staple(i))continue;let remain=adjust(i,r,servings)*factor(i.unit);let candidates=state.pantry.filter(p=>key(p.name)===key(i.name)&&family(p.unit)===family(i.unit)&&(!p.expiry||p.expiry>=dateKey())).sort((a,b)=>(a.expiry||"9999").localeCompare(b.expiry||"9999"));for(let p of candidates){let base=p.qty*factor(p.unit),take=Math.min(base,remain);p.qty=num((base-take)/factor(p.unit));remain-=take;if(remain<1e-6)break}if(remain>1e-6)missing++}state.pantry=state.pantry.filter(p=>p.qty>0);return missing}
function handleAction(b){const a=b.dataset.action,d=b.dataset,id=d.id,s=d.slot,mode=d.mode;
 switch(a){
 case "nav":setPage(d.page);break;
 case "prev-week":week=addDays(week,-7);render();break;case "next-week":week=addDays(week,7);render();break;case "current-week":week=monday();render();break;
 case "generate":generateWeek();break;case "regenerate":confirmDialog("Recomposer cette semaine ?","Les repas non cuisinés seront remplacés. Les repas cuisinés resteront dans ton historique.",()=>generateWeek(true),"Recomposer");break;
 case "add-item":case "edit-item":itemDialog(mode,id);break;
 case "delete-item":{let list=mode==="shopping"?state.shopping:state.pantry;let item=list.find(x=>x.id===id);if(item)confirmDialog("Supprimer "+item.name+" ?","Cet article sera retiré de ta liste.",()=>{if(mode==="shopping")state.shopping=state.shopping.filter(x=>x.id!==id);else state.pantry=state.pantry.filter(x=>x.id!==id);persist("Article supprimé.")},"Supprimer");break}
 case "store-shopping":storeShopping();break;
 case "recipe-filter":recipeFilter=d.filter;render();break;case "recipes-ready":recipeFilter="ready";recipeTag="";recipeSearch="";setPage("recipes");break;
 case "favorite":case "favorite-detail":state.favorites=state.favorites.includes(id)?state.favorites.filter(x=>x!==id):[...state.favorites,id];persist();if(a==="favorite-detail")recipeDialog(id,Number(d.servings));break;
 case "recipe-detail":case "recipe-serving":recipeDialog(id,Number(d.servings)||state.prefs.servings);break;
 case "new-recipe":case "edit-recipe":recipeEdit(id);break;
 case "delete-recipe":confirmDialog("Supprimer cette version ?","Une recette du catalogue retrouvera sa version initiale. Un repas associé à une recette créée de toutes pièces sera retiré du planning.",()=>{state.custom=state.custom.filter(x=>x.id!==id);if(!getRecipe(id)){state.favorites=state.favorites.filter(x=>x!==id);for(let k in state.plans)if(state.plans[k].recipeId===id)delete state.plans[k]}persist("Version supprimée.")},"Supprimer");break;
 case "add-ingredient":$("#ingredient-editor").insertAdjacentHTML("beforeend",ingredientEdit());break;
 case "remove-ingredient":if($$("#ingredient-editor .ingredient-edit").length>1)b.closest(".ingredient-edit").remove();else toast("Une recette doit contenir au moins un ingrédient.");break;
 case "plan-recipe":planRecipeDialog(id,Number(d.servings)||state.prefs.servings);break;
 case "choose-slot":chooseSlot(s);break;case "select-slot":state.plans[s]={recipeId:id,servings:Number(d.servings),cooked:false};dismiss();persist("Repas planifié.");break;
 case "remove-slot":confirmDialog("Retirer ce repas ?","Cela ne remet pas dans ton stock les aliments déjà utilisés.",()=>{delete state.plans[s];persist("Repas retiré.")},"Retirer");break;
 case "cook-slot":{let p=state.plans[s],r=p&&getRecipe(p.recipeId);if(!r||p.cooked)break;let m=matching(r,p.servings);confirmDialog("Marquer comme cuisiné ?",m.ready?"Les achats cochés seront rangés dans ton stock, puis les quantités utilisées seront déduites.":"Les achats cochés seront rangés, puis les ingrédients disponibles seront déduits. Il manque "+m.missing.length+" ingrédient(s) enregistrés ; vérifie les quantités avant de continuer.",()=>{let shortage=consume(r,p.servings);p.cooked=true;persist(shortage?"Repas cuisiné. Vérifie les produits manquants.":"Repas cuisiné, ton stock est mis à jour.")},"Cuisiné");break}
 case "recipe-missing":{let r=getRecipe(id);if(r){let m=matching(r,Number(d.servings));dismiss();addShopping(m.missing.map(i=>({...i,qty:i.missing})))}break}
 case "week-missing":missingDialog();break;
 case "close-dialog":dismiss();break;
 case "export":{let blob=new Blob([JSON.stringify(state,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download="chef-"+dateKey()+".json";link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);toast("Sauvegarde préparée.");break}
 case "import":$("#restore").click();break;
 }
}
document.addEventListener("click",event=>{let b=event.target.closest("[data-action]");if(b){event.preventDefault();handleAction(b)}});
document.addEventListener("submit",event=>{if(event.target.id==="dialog-form"){event.preventDefault();if(event.target.reportValidity()&&dialogSubmit)dialogSubmit(new FormData(event.target))}else if(event.target.id==="prefs-form"){event.preventDefault();let f=new FormData(event.target),mealKinds=f.getAll("mealKind");if(!mealKinds.length)return toast("Choisis au moins un repas à planifier.",true);state.prefs={servings:Number(f.get("servings")),maxTime:Number(f.get("maxTime")),mealKinds,likes:f.getAll("like"),avoid:String(f.get("avoid")).split(/[,;\n]/).map(s=>s.trim()).filter(Boolean),staples:f.has("staples")};persist("Préférences enregistrées.")}});
document.addEventListener("change",event=>{let t=event.target;if(t.dataset.shopCheck){let i=state.shopping.find(x=>x.id===t.dataset.shopCheck);if(i){i.checked=t.checked;persist()}}else if(t.id==="recipe-tag"){recipeTag=t.value;render()}});
document.addEventListener("input",event=>{let id=event.target.id;if(!["shopping-search","pantry-search","recipe-search"].includes(id))return;let v=event.target.value,pos=event.target.selectionStart;if(id==="shopping-search")shoppingSearch=v;else if(id==="pantry-search")pantrySearch=v;else recipeSearch=v;render();let input=$("#"+id);input?.focus();try{input.setSelectionRange(pos,pos)}catch{}});
$("#restore").addEventListener("change",async e=>{let file=e.target.files[0];e.target.value="";if(!file)return;try{if(file.size>15*1024*1024)throw Error("Fichier trop volumineux.");let parsed=JSON.parse(await file.text());if(!validState(parsed))throw Error("Cette sauvegarde n’est pas un fichier Chef valide.");confirmDialog("Restaurer la sauvegarde ?","Les données Chef actuellement enregistrées seront remplacées.",()=>{state=parsed;persist("Sauvegarde restaurée.")},"Restaurer")}catch(err){toast(err.message||"Impossible de lire la sauvegarde.",true)}});
window.addEventListener("storage",e=>{if(e.key===KEY&&e.newValue){try{let parsed=JSON.parse(e.newValue);if(validState(parsed)){state=parsed;render()}}catch{}}});
if("serviceWorker" in navigator&&location.protocol.startsWith("http"))navigator.serviceWorker.register("./sw.js").catch(e=>console.warn("Mode hors ligne indisponible",e));
render();if(loadError)toast("Une sauvegarde locale n’a pas pu être lue. Importe une sauvegarde si tu en as une.",true);
