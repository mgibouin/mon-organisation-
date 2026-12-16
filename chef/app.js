"use strict";
const KEY="chef-personnel-v1",VERSION=1,BASE=window.CHEF_RECIPES,CATALOG=window.CHEF_CATALOG,TAGS=window.CHEF_TAGS,CREATOR=window.CHEF_CREATOR,LANG=window.CHEF_LANGUAGE,COMPOSE=window.CHEF_COMPOSE,NUT=window.CHEF_NUTRITION,FORMATS=CREATOR.FORMATS,PERSONAL_SEEDS=window.CHEF_PERSONAL_SEEDS||[];
const CATS=[...Object.keys(CATALOG),"Autres"],UNITS=["pièce","g","kg","ml","l","c. à s.","c. à c.","paquet","botte"];
const STAPLES=["Huile d’olive","Sel","Poivre","Paprika","Herbes de Provence","Cumin","Piment","Vinaigre"];
const $=(s,root=document)=>root.querySelector(s), $$=(s,root=document)=>[...root.querySelectorAll(s)];
const h=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const norm=LANG.norm;
const known=[...new Set([...Object.values(CATALOG).flat(),...LANG.EXTRA])],knownKeys=known.map(norm);
function key(name){return LANG.ingredientKey(name,knownKeys)}
function canonical(name){return known.find(n=>key(n)===key(name))||String(name).trim()}
function catFor(name){let k=key(name);return Object.keys(CATALOG).find(c=>CATALOG[c].some(x=>key(x)===k))||"Autres"}
const factor=u=>({kg:1000,l:1000,"c. à s.":15,"c. à c.":5}[u]||1);
const family=u=>({kg:"g",g:"g",l:"ml",ml:"ml","c. à s.":"ml","c. à c.":"ml"}[u]||u);
const normalizedUnit=(name,unit)=>LANG.asUnit(name,unit);
const stockKey=(name,unit)=>key(name)+"|"+family(normalizedUnit(name,unit));
const num=v=>Math.round(Number(v)*1000)/1000;
const fmt=v=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2}).format(num(v));
const qtyText=(q,u)=>fmt(q)+" "+(u==="pièce"&&q>1?"pièces":u);
function dateKey(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
function dateFrom(s){return new Date(s+"T12:00:00")}
function addDays(s,n){let d=dateFrom(s);d.setDate(d.getDate()+n);return dateKey(d)}
function monday(s=dateKey()){let d=dateFrom(s),day=(d.getDay()+6)%7;return addDays(s,-day)}
function weekLabel(s){let e=addDays(s,6),f=new Intl.DateTimeFormat("fr-FR",{day:"numeric",month:"short"});return f.format(dateFrom(s))+" – "+f.format(dateFrom(e))}
const dayName=s=>dateFrom(s).toLocaleDateString("fr-FR",{weekday:"long"});
const EXPIRY_WINDOW=3;
function validExpiry(s){return typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(dateFrom(s).getTime())&&dateKey(dateFrom(s))===s}
function expiryDays(s,today=dateKey()){return validExpiry(s)?Math.round((Date.parse(s+"T00:00:00Z")-Date.parse(today+"T00:00:00Z"))/86400000):null}
function expiryLabel(days){return days<0?"Date dépassée":days===0?"Aujourd’hui":days===1?"Demain":"Dans "+days+" jours"}
function expiryAlerts(today=dateKey()){return state.pantry.map(p=>({...p,days:expiryDays(p.expiry,today)})).filter(p=>p.days!==null&&p.days<=EXPIRY_WINDOW&&p.qty>0).sort((a,b)=>a.days-b.days||a.name.localeCompare(b.name,"fr"))}
function soonItems(today=dateKey()){return expiryAlerts(today).filter(p=>p.days>=0)}
function usableOn(p,day=dateKey()){return !validExpiry(p.expiry)||p.expiry>=day}
function effectiveDay(day){return day<dateKey()?dateKey():day}
function shortDay(day){return dateFrom(day).toLocaleDateString("fr-FR",{weekday:"short",day:"numeric",month:"short"})}
function expiryNames(items){return [...new Set(items.map(p=>p.name))].join(", ")}
function recipeTitle(id){return getRecipe(id)?.title||"Recette supprimée"}
function fresh(){return {app:"chef",version:VERSION,shopping:[],pantry:[],favorites:[],savedIds:[...PERSONAL_SEEDS],custom:[],plannedRecipes:[],plans:{},journal:[],prefs:{servings:2,mealKinds:["breakfast","lunch","dinner"],maxTime:45,likes:[],avoid:[],staples:true,lunchTypes:[],dinnerTypes:[],favoriteIngredients:[]}}}
function upgradeState(s){
 if(!Array.isArray(s.journal)){s.journal=[];s.prefs.mealKinds=Array.from(new Set(["breakfast",...s.prefs.mealKinds]));}
 if(!Array.isArray(s.savedIds))s.savedIds=[...PERSONAL_SEEDS];
 if(!Array.isArray(s.plannedRecipes))s.plannedRecipes=[];
 s.savedIds=s.savedIds.filter(x=>typeof x==="string");
 for(const n of ["lunchTypes","dinnerTypes","favoriteIngredients"])if(!Array.isArray(s.prefs[n]))s.prefs[n]=[];
 for(const n of ["lunchTypes","dinnerTypes"])s.prefs[n]=s.prefs[n].filter(x=>FORMATS.some(f=>f.id===x));
 s.prefs.favoriteIngredients=s.prefs.favoriteIngredients.filter(x=>typeof x==="string");
 return s;
}
function validState(s){
 const item=x=>x&&typeof x.id==="string"&&typeof x.name==="string"&&x.name.trim()&&Number.isFinite(x.qty)&&x.qty>0&&UNITS.includes(x.unit)&&CATS.includes(x.cat);
 const recipe=r=>r&&typeof r.id==="string"&&typeof r.title==="string"&&Number.isFinite(r.time)&&Number.isFinite(r.baseServings)&&r.baseServings>0&&Array.isArray(r.tags)&&r.tags.every(t=>typeof t==="string")&&Array.isArray(r.ingredients)&&r.ingredients.length>0&&r.ingredients.every(i=>i&&typeof i.name==="string"&&Number.isFinite(i.qty)&&i.qty>0&&UNITS.includes(i.unit))&&Array.isArray(r.steps)&&r.steps.every(t=>typeof t==="string");
 return s&&s.app==="chef"&&s.version===VERSION&&Array.isArray(s.shopping)&&s.shopping.every(item)&&Array.isArray(s.pantry)&&s.pantry.every(item)&&Array.isArray(s.favorites)&&s.favorites.every(x=>typeof x==="string")&&Array.isArray(s.custom)&&s.custom.every(recipe)&&(!s.plannedRecipes||(Array.isArray(s.plannedRecipes)&&s.plannedRecipes.every(recipe)))&&(!s.journal||(Array.isArray(s.journal)&&s.journal.every(e=>e&&typeof e.id==="string"&&validExpiry(e.date)&&JOURNAL_KINDS.includes(e.kind)&&Number.isFinite(e.servings)&&e.servings>0&&Number.isFinite(e.quantity)&&e.quantity>0&&["portion","cookie"].includes(e.unit)&&recipe(e.recipe))))&&s.plans&&typeof s.plans==="object"&&!Array.isArray(s.plans)&&Object.values(s.plans).every(p=>p&&typeof p.recipeId==="string"&&Number.isInteger(p.servings)&&p.servings>=1&&p.servings<=12)&&s.prefs&&Number.isInteger(s.prefs.servings)&&s.prefs.servings>=1&&s.prefs.servings<=12&&Array.isArray(s.prefs.mealKinds)&&s.prefs.mealKinds.length>0&&s.prefs.mealKinds.every(k=>JOURNAL_KINDS.includes(k))&&Number.isFinite(s.prefs.maxTime)&&Array.isArray(s.prefs.likes)&&s.prefs.likes.every(x=>typeof x==="string")&&Array.isArray(s.prefs.avoid)&&s.prefs.avoid.every(x=>typeof x==="string");
}
let state=fresh(),loadError=false;
try{let raw=localStorage.getItem(KEY);if(raw){let parsed=JSON.parse(raw);if(validState(parsed))state=upgradeState(parsed);else loadError=true}}catch{loadError=true}
let page="home",homeDate=dateKey(),week=monday(),recipeFilter="saved",recipeSearch="",recipeTag="",shoppingSearch="",pantrySearch="",toastTimer,dialogSubmit=null;
let journalPickerMode="saved",journalPickerQuery="",journalPickerSlot="",journalFormRecipe=null;
let nutritionScope="portion",detailRecipeId="",recipeEditorOriginal=null;
let ideaBaseId="",ideaPrepared=false,ideaInterpretation=null;
let drafts=new Map(),ideaResults=[],ideaMode="taste",ideaMeal="lunch",ideaForm="",ideaWant="",ideaServings=state.prefs.servings,ideaTime=state.prefs.maxTime,ideaStrict=false,ideaMessage="",ideaPendingSlot="";

const iconPaths={
 home:'<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2Z"/>',
 coffee:'<path d="M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5ZM17 9h2a3 3 0 0 1 0 6h-2M3 22h17M8 3v2m5-2v2"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',
 moon:'<path d="M20 15.4A9 9 0 1 1 8.6 4a8 8 0 0 0 11.4 11.4Z"/>',
 flame:'<path d="M12 2c1 5 5 7 5 11a5 5 0 1 1-10 0c0-2 2-4 3-5-.2 3 2 4 2 4s2-4 0-10Z"/><path d="M12 14c-2 2-2 4 0 5 2-1 2-3 0-5Z"/>',
 protein:'<path d="M8 16 15 9M6 17c-2-2-1-5 2-5 0-4 4-6 7-4l1-2a3 3 0 1 1 2 5l-2 1c1 3-1 6-5 6-1 3-4 3-5-1Z"/>',
 grain:'<path d="M6 21 18 3M10 15C4 15 3 10 5 8c5 0 6 3 5 7Zm3-5c-5 0-5-4-4-6 5 0 6 3 4 6Zm-3 5c1-5 5-6 8-4 0 4-4 6-8 4Zm4-6c1-5 4-6 7-5 0 4-3 6-7 5Z"/>',
 fibre:'<path d="M20 5C8 3 3 8 4 15s14 6 16-10ZM5 20C8 15 12 11 17 8M9 15l-1-5m5 1 4 1"/>',
 week:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4M17 3v4M3 10h18M7 14h2m4 0h4m-10 3h4"/>',
 cart:'<path d="M3 4h2l2.4 11h11.2l2.2-8H6"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/>',
 fridge:'<rect x="6" y="3" width="12" height="18" rx="2.5"/><path d="M6 10h12m-9-4v1m0 6v3m-1 5v1m8-1v1"/>',
 recipe:'<path d="M4 5c3-2 6-2 8 0v15c-2-2-5-2-8 0zM20 5c-3-2-6-2-8 0v15c2-2 5-2 8 0z"/><path d="M7 9h2m6 0h2m-10 4h2m6 0h2"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="m9 3-.8 2.7-2 .9-2.5-.8-1.6 2.8 1.8 1.9v2.9l-1.8 1.9 1.6 2.8 2.5-.8 2 .9L9 21h6l.8-2.7 2-.9 2.5.8 1.6-2.8-1.8-1.9v-2.9l1.8-1.9-1.6-2.8-2.5.8-2-.9L15 3z"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',
 check:'<path d="m5 12 4 4L19 6"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',edit:'<path d="m14 5 5 5M4 20l5-1 11-11-5-5L4 14z"/>',trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6"/>',
 heart:'<path d="M20.8 8.5c0-5.3-6.1-6.8-8.8-2.3C9.3 1.7 3.2 3.2 3.2 8.5c0 3.8 5.2 7.8 8.8 11 3.6-3.2 8.8-7.2 8.8-11z"/>',
 alert:'<path d="M12 8v5m0 4h.01"/><path d="M10.3 4.7 2.8 18A1.5 1.5 0 0 0 4.1 20h15.8a1.5 1.5 0 0 0 1.3-2L13.7 4.7a2 2 0 0 0-3.4 0z"/>',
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
 shuffle:'<path d="M3 6h3c4 0 6 12 10 12h5m-4-4 4 4-4 4M3 18h3c4 0 6-12 10-12h5m-4-4 4 4-4 4"/>',
 bookmark:'<path d="M6 4h12v17l-6-4-6 4z"/>', cake:'<path d="M3 13h18v7H3zM5 13V9h14v4M8 9V6m4 3V4m4 5V6"/>'
};
function icon(n){return '<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(iconPaths[n]||"")+"</svg>"}
const NAV=[["home","home","Accueil"],["week","week","Semaine"],["shopping","cart","Courses"],["pantry","fridge","Stock"],["recipes","recipe","Recettes"],["atelier","spark","Atelier"]];
function button(text,action,cls="secondary",data={},ico=""){return '<button type="button" class="btn '+cls+'" data-action="'+action+'" '+Object.entries(data).map(([k,v])=>'data-'+k+'="'+h(v)+'"').join(" ")+">"+(ico?icon(ico):"")+h(text)+"</button>"}
function iconButton(name,action,label,data={},cls=""){return '<button type="button" class="icon-btn '+cls+'" data-action="'+action+'" aria-label="'+h(label)+'" title="'+h(label)+'" '+Object.entries(data).map(([k,v])=>'data-'+k+'="'+h(v)+'"').join(" ")+">"+icon(name)+"</button>"}
function toast(msg,error=false){let el=$("#toast");el.textContent=msg;el.className="toast show"+(error?" error":"");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.className="toast",3400)}
function persist(msg){try{localStorage.setItem(KEY,JSON.stringify(state));render();if(msg)toast(msg)}catch(e){render();toast("Enregistrement impossible sur cet appareil. Exporte une sauvegarde.",true)}}
function allRecipes(){const merged=new Map(BASE.map(r=>[r.id,r]));state.custom.forEach(r=>merged.set(r.id,r));return [...merged.values()]}
function getRecipe(id){return allRecipes().find(r=>r.id===id)||state.plannedRecipes.find(r=>r.id===id)||drafts.get(id)}
function inNotebook(id){return state.savedIds.includes(id)||state.favorites.includes(id)||state.custom.some(r=>r.id===id)}
function savedRecipes(){return allRecipes().filter(r=>inNotebook(r.id))}
function storeDraft(id){let draft=drafts.get(id)||state.plannedRecipes.find(r=>r.id===id);if(draft&&!state.custom.some(r=>r.id===id)){state.custom.push({...draft});state.savedIds=Array.from(new Set([...state.savedIds,id]));return true}return false}
function rememberPlannedRecipe(id){if(allRecipes().some(r=>r.id===id)||state.plannedRecipes.some(r=>r.id===id))return;let draft=drafts.get(id);if(draft)state.plannedRecipes.push({...draft});}
function saveIdea(id){if(storeDraft(id)){persist("Recette créée et enregistrée dans ton carnet.");return}if(!state.savedIds.includes(id)){state.savedIds.push(id);persist("Recette ajoutée à ton carnet.")}else toast("Cette recette est déjà dans ton carnet.")}
function toggleNotebook(id){if(state.custom.some(r=>r.id===id)){toast("Cette création personnelle est déjà dans ton carnet.");return}if(state.savedIds.includes(id)){state.savedIds=state.savedIds.filter(x=>x!==id);persist("Recette retirée du carnet.")}else{state.savedIds.push(id);persist("Recette ajoutée au carnet.")}}
function mealFormats(kind){return kind==="breakfast"?[]:kind==="lunch"?state.prefs.lunchTypes:state.prefs.dinnerTypes}
function recipeTypeMatch(r,kind){let types=mealFormats(kind);return !types.length||CREATOR.recipeFormats(r).some(x=>types.includes(x))}

function stockLots(){return [...state.pantry.filter(x=>usableOn(x)),...state.shopping.filter(x=>x.checked).map(x=>({...x,expiry:""}))].map(x=>({...x,left:x.qty*factor(x.unit)})).sort((a,b)=>(a.expiry||"9999").localeCompare(b.expiry||"9999"))}
function stockFromLots(lots,day=dateKey()){const m=new Map();for(let x of lots.filter(x=>x.left>0&&usableOn(x,day))){let k=stockKey(x.name,x.unit);m.set(k,(m.get(k)||0)+x.left)}return m}
function freshStock(){return stockFromLots(stockLots())}
function allocateLots(lots,r,servings,day=dateKey()){
 for(const i of r.ingredients){if(staple(i))continue;let left=adjust(i,r,servings)*factor(i.unit),k=stockKey(i.name,i.unit);for(const p of lots){if(left<1e-6)break;if(p.left<=0||!usableOn(p,day)||stockKey(p.name,p.unit)!==k)continue;let take=Math.min(left,p.left);p.left-=take;left-=take}}
}
// A priority suggestion refers to the actual recorded lot (including compatible unit).
function expiryMatches(r,servings=state.prefs.servings,items=soonItems()){
 return items.filter(p=>r.ingredients.some(i=>stockKey(i.name,i.unit)===stockKey(p.name,p.unit)&&adjust(i,r,servings)>0));
}
function priorityRank(r,servings=state.prefs.servings,items=soonItems()){
 let hits=expiryMatches(r,servings,items);return hits.length?(EXPIRY_WINDOW+1-Math.min(...hits.map(x=>x.days)))*30+Math.min(hits.length,5)*5:0;
}
function plannedExpiryPriorities(slots=weekSlots()){
 // Reserve each at-risk batch to the earliest compatible unprepared meal, so we
 // never promise the same quantity to several meals. Later matches are suggestions to move.
 const items=soonItems().map(p=>({...p,left:p.qty*factor(p.unit)})),result=new Map();
 if(week<monday())return result;
 for(const slot of slots){
  let plan=state.plans[slot.id],r=plan&&getRecipe(plan.recipeId);if(!r||!pendingPlan(slot.id))continue;
  const hits=[];
  for(const i of r.ingredients){let left=adjust(i,r,plan.servings)*factor(i.unit);for(const p of items){
   if(left<=1e-6)break;if(p.left<=1e-6||stockKey(p.name,p.unit)!==stockKey(i.name,i.unit))continue;
   let take=Math.min(left,p.left);p.left-=take;left-=take;
   if(!hits.some(x=>x.id===p.id))hits.push(p);
  }}
  if(hits.length){const earliest=hits.map(p=>p.expiry).sort()[0];result.set(slot.id,{slot,plan,r,items:hits,earliest,late:effectiveDay(slot.date)>earliest})}
 }
 return result;
}
function expiryBadge(items){return items.length?'<div class="expiry-badge">'+icon("clock")+'<span>À utiliser : '+h(expiryNames(items))+'</span></div>':""}
function expiryBanner(){
 const alerts=expiryAlerts();if(!alerts.length)return "";
 const overdue=alerts.filter(p=>p.days<0).length,soon=alerts.length-overdue;
 let title=overdue?overdue+" produit"+(overdue>1?"s":"")+" à date dépassée"+(soon?" · "+soon+" à utiliser bientôt":""):soon+" produit"+(soon>1?"s":"")+" à utiliser bientôt";
 return '<section class="expiry-banner" role="region" aria-label="Alertes de péremption"><div class="expiry-banner-top"><span class="expiry-symbol">'+icon("alert")+'</span><div class="expiry-banner-copy"><h2>'+h(title)+'</h2><p>'+ (overdue?"Les dates dépassées sont exclues des recettes.":"Pense à les utiliser avant ou à la date renseignée.")+'</p></div>'+button("Voir les alertes","expiry-details","expiry-action",{},"right")+'</div><div class="expiry-pills">'+alerts.slice(0,3).map(p=>'<span class="expiry-pill '+(p.days<0?"overdue":"")+'"><strong>'+h(p.name)+'</strong><span>'+h(expiryLabel(p.days))+'</span></span>').join("")+(alerts.length>3?'<span class="expiry-pill">+'+(alerts.length-3)+' autre(s)</span>':"")+'</div></section>';
}
function expiryDetails(){
 let alerts=expiryAlerts(),soon=alerts.some(p=>p.days>=0);
 openDialog("Mes alertes anti-gaspi",'<p class="muted">D’après les dates que tu as renseignées. Les produits à date dépassée ne sont pas inclus dans le stock utilisable. Vérifie toujours les indications sur l’emballage.</p><div class="expiry-detail-list">'+alerts.map(p=>'<div class="expiry-detail-row"><div><strong>'+h(p.name)+'</strong><small>'+h(qtyText(p.qty,p.unit))+' · '+h(dateFrom(p.expiry).toLocaleDateString("fr-FR"))+'</small><span class="expiry-text '+(p.days<0?"overdue":"")+'">'+h(expiryLabel(p.days))+'</span></div>'+iconButton("edit","edit-item","Modifier "+p.name,{mode:"pantry",id:p.id})+'</div>').join("")+'</div>',button("Mon stock","expiry-stock","secondary",{},"fridge")+(soon?button("Idées anti-gaspi","expiry-ideas","gold",{},"spark"):""));
}
function priorityPanel(priorities){
 let list=[...priorities.values()].sort((a,b)=>a.earliest.localeCompare(b.earliest)||Number(b.late)-Number(a.late)||a.slot.id.localeCompare(b.slot.id));
 if(!list.length)return "";
 return '<section class="card priority-panel"><div class="priority-heading"><span class="priority-symbol">'+icon("clock")+'</span><div><h2>À cuisiner en priorité</h2><p>Des repas déjà dans ton planning, à privilégier pour éviter le gaspillage.</p></div></div><div class="priority-list">'+list.map(x=>'<div class="priority-row '+(x.late?"late":"")+'"><div class="priority-copy"><button class="priority-recipe" data-action="recipe-detail" data-id="'+h(x.r.id)+'" data-servings="'+x.plan.servings+'">'+h(x.r.title)+'</button><small>Prévu '+h(shortDay(x.slot.date))+' · '+h(kindLabel(x.slot.kind))+'</small><span class="priority-reason">'+h(expiryNames(x.items))+' · '+(x.late?'À avancer au plus tard le '+h(shortDay(x.earliest)):'Date la plus proche : '+h(expiryLabel(expiryDays(x.earliest))))+'</span></div>'+button(x.late?"Avancer":"Déplacer","move-slot","secondary small",{slot:x.slot.id},"week")+'</div>').join("")+'</div></section>';
}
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
function recipeAllIngredients(r){return [...r.ingredients,...(r.baseRecipeInfo?.prepared&&Array.isArray(r.baseRecipeInfo.ingredients)?r.baseRecipeInfo.ingredients:[])]}
function matchesConcept(r,c){return recipeAllIngredients(r).some(i=>LANG.hit(c,i.name,key))}
function allowed(r){return !state.prefs.avoid.some(a=>recipeAllIngredients(r).some(i=>LANG.hit(LANG.concept(a,key),i.name,key)||norm(i.name).includes(norm(a)))||r.tags.some(t=>norm(t)===norm(a)))}
function compatible(r){return allowed(r)&&r.time<=state.prefs.maxTime}
function kinds(){return JOURNAL_KINDS.filter(x=>state.prefs.mealKinds.includes(x))}
const kindLabel=k=>k==="breakfast"?"Petit-déj":k==="lunch"?"Midi":"Soir",slotKey=(d,k)=>d+"|"+k;
function dayKinds(d){return JOURNAL_KINDS.filter(k=>kinds().includes(k)||state.plans[slotKey(d,k)]||slotHasJournal(slotKey(d,k)))}
function pendingPlan(slot){let p=state.plans[slot];return !!p&&!p.cooked&&!slotHasJournal(slot)}
function weekSlots(){return Array.from({length:7},(_,i)=>addDays(week,i)).flatMap(d=>dayKinds(d).map(k=>({date:d,kind:k,id:slotKey(d,k)})))}
function reservedStock(except=""){let lots=stockLots();for(const slot of weekSlots()){let p=state.plans[slot.id],r=p&&getRecipe(p.recipeId);if(r&&pendingPlan(slot.id)&&slot.id!==except)allocateLots(lots,r,p.servings,effectiveDay(slot.date))}return stockFromLots(lots,except?effectiveDay(except.split("|")[0]):dateKey())}
function formatPrefsHTML(name,selected){return '<div class="picker-row format-options">'+FORMATS.map(f=>'<label title="'+h(f.hint)+'"><input type="checkbox" name="'+h(name)+'" value="'+h(f.id)+'" '+(selected.includes(f.id)?"checked":"")+'>'+h(f.label)+'</label>').join("")+'</div>'}
function ideaStart(mode="taste",slot="",base=""){ideaMode=mode;ideaPendingSlot=slot;ideaBaseId=base;ideaPrepared=false;ideaInterpretation=null;ideaMeal=slot?slot.split("|")[1]:ideaMeal;ideaForm="";ideaResults=[];ideaMessage="";ideaServings=state.prefs.servings;ideaTime=state.prefs.maxTime;setPage("atelier")}
function personalPreferenceText(meal){let types=mealFormats(meal);return types.length?types.map(id=>FORMATS.find(f=>f.id===id)?.label).filter(Boolean).join(" · "):"Tous les types de plats"}
function wishFoods(){return [...known,...state.pantry.map(p=>p.name),...state.shopping.map(p=>p.name),...savedRecipes().flatMap(r=>r.ingredients.map(i=>i.name))]}
function parseIdeas(){return LANG.parse(ideaWant,savedRecipes(),wishFoods(),key)}
function showIdeaOutput(){
 render();
 const go=()=>{let target=$("#idea-output");if(!target)return;try{target.focus({preventScroll:true});target.scrollIntoView({behavior:window.matchMedia?.("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"})}catch{target.scrollIntoView?.()}};
 if(typeof requestAnimationFrame==="function")requestAnimationFrame(()=>requestAnimationFrame(go));else setTimeout(go,0);
}
function getRequestedBase(parsed,dishes){
 if(ideaBaseId==="none")return null;
 if(ideaBaseId)return getRecipe(ideaBaseId)||null;
 if(parsed.bases.length===1)return parsed.bases[0];
 // A unique suitable saved dough is offered automatically for an explicitly
 // requested dough dish. The menu's "without a base" option overrides this.
 if(parsed.bases.length===0&&dishes.some(d=>COMPOSE.doughIds.has(d.id))){
  let candidates=savedRecipes().filter(r=>LANG.isDough(r)&&dishes.every(d=>COMPOSE.canUseBase(r,d)));
  if(candidates.length===1)return candidates[0];
  let exact=candidates.filter(r=>dishes.some(d=>norm(r.title).includes("pate a "+norm(d.label))));
  if(exact.length===1)return exact[0];
 }
 return null;
}
function buildIdeas(){
 let stock=freshStock(),parsed=parseIdeas(),favorite=state.prefs.favoriteIngredients.map(a=>LANG.concept(a,key)),wanted=parsed.positive,excluded=parsed.negative;
 let explicit=parsed.dishes,base=getRequestedBase(parsed,explicit),allDishes=LANG.DISHES.filter(d=>!parsed.excludedDishes.some(x=>x.id===d.id));
 let manual=ideaForm.startsWith("dish:")?allDishes.filter(d=>d.id===ideaForm.slice(5)):ideaForm&&ideaForm!=="all"?allDishes.filter(d=>d.format===ideaForm):[];
 let dishes=explicit.length?explicit:manual.length?manual:allDishes;
 ideaInterpretation={base:base?.title||"",autoBase:!!base&&!ideaBaseId&&!parsed.bases.length,dishes:explicit.map(d=>d.label),wanted:wanted.map(c=>c.label),excluded:excluded.map(c=>c.label),unknown:parsed.unknown,multiple:!ideaBaseId&&parsed.bases.length>1};
 ideaResults=[];
 if(ideaInterpretation.multiple){ideaMessage="J’ai reconnu plusieurs recettes de ton carnet. Choisis celle que tu veux utiliser comme base.";return showIdeaOutput()}
 if(!explicit.length&&!wanted.length&&!base&&parsed.unknown.length){ideaMessage="Je ne reconnais pas encore cette envie. Précise le nom du plat ou un ingrédient, ou choisis une base de ton carnet. Je préfère ne pas te proposer un plat sans rapport.";return showIdeaOutput()}
 let available=[...state.pantry.filter(p=>usableOn(p)),...state.shopping.filter(p=>p.checked)];
 let all=[];
 // The actual dish named in the input wins over preferences and the optional
 // format filter. Never fill gaps by proposing a different dish.
 if(explicit.length||manual.length||wanted.length||base&&LANG.isDough(base)){
  all=COMPOSE.compose({dishes,wanted,excluded,available,foods:wishFoods(),base,prepared:!!base&&ideaPrepared,key,cat:catFor,servings:ideaServings});
 }
 if(base&&!LANG.isDough(base)&&!explicit.length&&!manual.length)all=LANG.variants(base,wanted,available,{prepare:!ideaPrepared,key,cat:catFor,servings:ideaServings});
 if(!base&&!explicit.length&&!manual.length&&!wanted.length&&!parsed.unknown.length){
  // Inspiration without a specific request: preferences guide a varied pool.
  let formats=ideaForm==="all"?FORMATS.map(f=>f.id):mealFormats(ideaMeal).length?mealFormats(ideaMeal):FORMATS.map(f=>f.id);
  all=[...COMPOSE.compose({dishes:allDishes,wanted,excluded,available,foods:wishFoods(),base:null,prepared:false,key,cat:catFor,servings:ideaServings}),...CREATOR.build(formats)];
 }
 // Every understood ingredient and the requested dish must be respected.
 all=all.filter(r=>allowed(r)&&!excluded.some(c=>matchesConcept(r,c))&&wanted.every(c=>matchesConcept(r,c))&&(!r.dishType||!parsed.excludedDishes.some(d=>d.id===r.dishType))&&(!explicit.length||explicit.some(d=>r.dishType===d.id)));
 const knownRecipes=new Set(allRecipes().map(r=>norm(r.title))),preferred=mealFormats(ideaMeal);
 let scored=[];
 for(let r of all){
  let match=matching(r,ideaServings,stock);
  if(ideaMode==="stock"&&ideaStrict&&!match.ready)continue;
  let favoriteCount=favorite.filter(c=>matchesConcept(r,c)).length;
  let likedTags=r.tags.filter(t=>state.prefs.likes.includes(t)).length;
  let useCount=match.details.filter(i=>i.ok&&!i.base).length;
  let value=(ideaMode==="stock"?match.ratio*120+useCount*5-match.missing.length*4+priorityRank(r,ideaServings):match.ratio*45+useCount*5-match.missing.length*2)+favoriteCount*14+likedTags*6+(preferred.includes(r.format)?9:0)-r.time*.12+Math.random()*1.5;
  if(knownRecipes.has(norm(r.title)))value-=18;
  scored.push({r,match,value});
 }
 let inTime=scored.filter(x=>x.r.time<=ideaTime),overTime=false;
 if(inTime.length||!explicit.length&&!base)scored=inTime;
 else if(scored.length){overTime=true;scored.sort((a,b)=>a.r.time-b.r.time);let soonest=scored[0].r.time;scored=scored.filter(x=>x.r.time<=soonest+10)}
 let selected=[],titles=new Set(),formatsUsed={},proteinUsed={};
 while(selected.length<6&&scored.length){
  scored.sort((a,b)=>(b.value-(formatsUsed[b.r.dishType||b.r.format]||0)*(explicit.length?0:8)-(proteinUsed[key(b.r.ingredients[1]?.name||"")]||0)*2)-(a.value-(formatsUsed[a.r.dishType||a.r.format]||0)*(explicit.length?0:8)-(proteinUsed[key(a.r.ingredients[1]?.name||"")]||0)*2));
  let next=scored.shift();if(titles.has(norm(next.r.title)))continue;
  titles.add(norm(next.r.title));selected.push(next.r);let shape=next.r.dishType||next.r.format;formatsUsed[shape]=(formatsUsed[shape]||0)+1;let pk=key(next.r.ingredients[1]?.name||"");proteinUsed[pk]=(proteinUsed[pk]||0)+1;
 }
 ideaResults=selected;selected.forEach(r=>drafts.set(r.id,r));
 let requested=explicit.map(d=>d.label.toLowerCase()).join(" / ");
 if(!selected.length){
  if(base&&explicit.length&&!explicit.some(d=>COMPOSE.canUseBase(base,d)))ideaMessage="La recette de base choisie ne semble pas adaptée à "+requested+". Choisis une autre base ou « Sans recette de base ».";
  else if(ideaMode==="stock"&&ideaStrict)ideaMessage="Aucune proposition ne respecte toutes tes envies avec le stock disponible. Autorise les ingrédients manquants si tu souhaites voir des idées à acheter.";
  else ideaMessage="Je n’ai pas trouvé de proposition respectant "+(requested?"le plat demandé ("+requested+") et ":"")+"tous tes ingrédients et réglages. Essaie de préciser un ingrédient ou d’augmenter le temps. Je ne remplace pas ton envie par un autre plat.";
 }else if(overTime)ideaMessage="Pour respecter ton envie, voici les propositions les plus rapides, mais leur durée estimée dépasse les "+ideaTime+" min souhaitées"+(base?" (préparation de ta base comprise)":"")+".";
 else if(ideaMode==="stock"&&selected.every(r=>matching(r,ideaServings,stock).available===0))ideaMessage="Aucune de ces créations n’utilise une quantité reconnue dans le stock. Vérifie les unités ou ajoute les ingrédients manquants.";
 else ideaMessage="";
 showIdeaOutput();
}
function interpretationHTML(){
 if(!ideaInterpretation)return "";
 let i=ideaInterpretation,entries=[...i.dishes.map(n=>[n,"Plat demandé","utensils"]),...(i.base?[[i.base,i.autoBase?"Base proposée":"Recette de base","recipe"]]:[]),...i.wanted.map(n=>[n,"Envie","check"]),...i.excluded.map(n=>[n,"À éviter","close"])];
 return '<section class="understanding"><div class="understanding-heading">'+icon("spark")+'<strong>Ce que Chef a compris</strong></div>'+(entries.length?'<div class="understanding-tags">'+entries.map(([v,label,ico])=>'<span class="understanding-tag">'+icon(ico)+'<span><small>'+h(label)+'</small><strong>'+h(v)+'</strong></span></span>').join("")+'</div>':'<p class="form-hint">Aucun ingrédient ou recette de base identifié.</p>')+(i.unknown.length?'<p class="understanding-warning">Mots non reconnus : '+h(i.unknown.join(", "))+'. Tu peux préciser tes envies ou choisir une recette dans le menu.</p>':"")+(i.multiple?'<p class="understanding-warning">Plusieurs recettes reconnues : sélectionne une seule base.</p>':"")+'</section>';
}
function startVariant(id){
 let r=getRecipe(id);if(!r)return;dismiss();ideaWant="";ideaStart("taste",ideaPendingSlot,id);
}
function setPage(p){if(p!=="atelier")ideaPendingSlot="";if(p==="home"&&page!=="home")homeDate=dateKey();if(p==="week"&&page==="home")week=monday(homeDate);page=p;render();window.scrollTo({top:0,behavior:"instant"})}
function pageHead(over,title,desc,actions=""){return '<header class="page-head"><div class="intro"><h1>'+h(title)+'</h1><p>'+h(desc)+'</p></div><div class="actions">'+actions+'</div></header>'}
function empty(ico,title,desc,action=""){return '<div class="empty-state"><div class="empty-symbol">'+icon(ico)+'</div><h3>'+h(title)+'</h3><p>'+h(desc)+'</p>'+action+'</div>'}
function summary(label,val,ico,note="",green=false){return '<div class="card summary"><div class="summary-marker '+(green?"green":"")+'">'+icon(ico)+'</div><div><strong>'+h(val)+'</strong><small>'+h(label)+'</small>'+(note?'<small>'+h(note)+'</small>':"")+'</div></div>'}
function weekPicker(){return '<div class="week-switch">'+iconButton("left","prev-week","Semaine précédente")+'<strong>'+h(weekLabel(week))+'</strong>'+iconButton("right","next-week","Semaine suivante")+'</div>'}
function weekPage(){
 const slots=weekSlots(),filled=slots.filter(s=>state.plans[s.id]),logged=slots.filter(s=>slotHasJournal(s.id)),occupied=slots.filter(s=>state.plans[s.id]||slotHasJournal(s.id)),unloggedPlans=filled.filter(s=>!slotHasJournal(s.id)),cooked=unloggedPlans.filter(s=>state.plans[s.id].cooked).length,checked=state.shopping.filter(x=>x.checked).length;
 let lots=stockLots(),availability={},priorities=plannedExpiryPriorities(slots);for(const slot of slots){let p=state.plans[slot.id],r=p&&getRecipe(p.recipeId);if(r&&pendingPlan(slot.id)){let day=effectiveDay(slot.date);availability[slot.id]=matching(r,p.servings,stockFromLots(lots,day));allocateLots(lots,r,p.servings,day)}}
 let ready=Object.values(availability).filter(m=>m.ready).length;
 let days=Array.from({length:7},(_,i)=>{let d=addDays(week,i);const mealHtml=dayKinds(d).map(k=>{
  let id=slotKey(d,k),p=state.plans[id],r=p&&getRecipe(p.recipeId),entries=journalEntriesForSlot(id);
  if(entries.length)return journalWeekSlot(id,k,entries,p,r);
  if(!r)return '<div class="meal-slot empty"><div class="slot-type">'+kindLabel(k)+'</div>'+button("Choisir une recette","choose-slot","ghost small",{slot:id},"plus")+(d<=dateKey()?button("Noter un repas","journal-add","ghost small week-empty-note",{slot:id},"check"):'')+'</div>';
  let priority=priorities.get(id),match=availability[id],status=p.cooked?"Cuisiné":match?.ready?"Tout est disponible":(match?.missing.length||0)+" ingrédient"+((match?.missing.length||0)>1?"s":"")+" à prévoir";
  return '<div class="meal-slot '+(p.cooked?"cooked":priority?"urgent-slot"+(priority.late?" late-slot":""):"")+'"><div class="slot-type">'+kindLabel(k)+'</div><button style="text-align:left;background:none;padding:0" data-action="recipe-detail" data-id="'+h(r.id)+'" data-servings="'+p.servings+'"><h3>'+h(r.title)+'</h3></button><span class="slot-meta">'+r.time+' min · '+p.servings+' pers.</span><span class="slot-status '+(!p.cooked&&!match?.ready?"missing":"")+'">'+h(status)+'</span>'+(priority?'<div class="slot-expiry">'+icon("clock")+h(priority.late?"À avancer avant la date limite":"À cuisiner en priorité")+'</div>':"")+'<div class="slot-actions">'+(d<=dateKey()&&!state.journal.some(e=>e.planSlot===id&&e.recipe.id===r.id)?button("Noter","journal-from-plan","secondary small",{slot:id},"plus"):'')+(p.cooked?button("Retirer","remove-slot","secondary small",{slot:id}):button("Cuisiné","cook-slot","gold small",{slot:id},"check")+button("Changer","choose-slot","secondary small",{slot:id})+iconButton("trash","remove-slot","Retirer ce repas",{slot:id}))+'</div></div>';
 }).join("");
 return '<section class="day-card '+(d===dateKey()?"today":"")+'"><div class="day-heading"><strong>'+h(dayName(d))+'</strong><span>'+dateFrom(d).getDate()+'</span></div><div class="day-slots '+(dayKinds(d).length===1?"single":"")+'">'+mealHtml+'</div></section>'}).join("");
 return pageHead("À table","Ma semaine","Tes repas notés et tes recettes prévues, réunis dans ta semaine.",weekPicker()+button("Aujourd’hui","current-week","secondary")+(kinds().length<3?button("Afficher les 3 repas","show-all-meals","secondary"):"")+button("Préférences","nav","secondary",{page:"settings"},"settings"))+
 '<div class="summary-grid">'+summary("Repas de la semaine",occupied.length+"/"+slots.length,"week",logged.length+" noté"+(logged.length>1?"s":"")+" · "+unloggedPlans.length+" prévu"+(unloggedPlans.length>1?"s":""))+summary("Repas prêts à cuisiner",ready,"utensils",cooked?cooked+" déjà cuisiné(s)":"",true)+summary("Produits en stock",state.pantry.length+checked,"fridge")+'</div>'+priorityPanel(priorities)+
 '<section class="hero"><div class="hero-info"><h2>Compose ta semaine</h2><p>Pioche dans ton carnet ou imagine une recette dans l’Atelier, puis ajoute les ingrédients manquants à tes courses.</p></div><div class="hero-actions">'+button("Imaginer une recette","atelier-start","gold",{mode:"taste"},"spark")+button("Mon carnet","open-notebook","secondary",{},"recipe")+'</div></section>'+
 '<div class="section-title"><h2>Mon planning</h2><div class="actions">'+button("Ingrédients manquants","week-missing","secondary",{ },"cart")+(filled.some(s=>!state.plans[s.id].cooked)?button("Vider les repas prévus","clear-week","ghost small",{},"trash"):"")+'</div></div><div class="week-grid">'+days+'</div>'+
 '<div class="card space-top"><div class="card-head"><div><h2>Préparer les courses</h2><p>Ajoute ce qu’il manque pour les repas encore prévus. Les repas déjà notés ne sont pas ajoutés aux courses.</p></div></div>'+button("Ajouter les ingrédients manquants","week-missing","gold",{},"cart")+'</div>';
}
function itemRows(items,mode){
 const groups=CATS.map(c=>[c,items.filter(i=>i.cat===c)]).filter(x=>x[1].length);
 return groups.map(([c,list])=>'<section class="list-group"><div class="group-title">'+h(c)+'</div>'+list.map(i=>{
 let q=qtyText(i.qty,i.unit),days=expiryDays(i.expiry),expiry=days!==null?'<small class="'+(days<=EXPIRY_WINDOW?"expiry-text"+(days<0?" overdue":""):"muted")+'">'+(days<=EXPIRY_WINDOW?h(expiryLabel(days))+" · ":"")+'Date : '+h(dateFrom(i.expiry).toLocaleDateString("fr-FR"))+'</small>':"";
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
 let checked=state.shopping.filter(x=>x.checked).length,items=state.pantry.filter(i=>norm(i.name).includes(norm(pantrySearch))).sort((a,b)=>(validExpiry(a.expiry)?a.expiry:"9999").localeCompare(validExpiry(b.expiry)?b.expiry:"9999")),exp=soonItems().length,ready=allRecipes().filter(r=>allowed(r)&&matching(r).ready).length;
 return pageHead("Mes provisions","Mon stock","Tout ce que tu as dans le frigo, le congélateur et les placards.",button("Ajouter un produit","add-item","primary",{mode:"pantry"},"plus"))+
 '<div class="summary-grid">'+summary("Produits rangés",state.pantry.length,"fridge")+summary("À utiliser prochainement",exp,"clock")+summary("Recettes réalisables",ready,"utensils","",true)+'</div>'+
 '<div class="two-cols"><div class="card"><div class="card-head"><div><h2>Mes produits</h2><p>Quantités et dates facultatives.</p></div>'+button("Ajouter","add-item","secondary small",{mode:"pantry"},"plus")+'</div><div class="toolbar"><input id="pantry-search" type="search" value="'+h(pantrySearch)+'" placeholder="Rechercher un produit…"></div>'+
 (items.length?itemRows(items,"pantry"):empty("fridge",state.pantry.length?"Aucun résultat":"Ton stock est vide",state.pantry.length?"Essaie une autre recherche.":"Ajoute les aliments que tu as déjà ou range tes achats cochés.",button("Ajouter un produit","add-item","secondary",{mode:"pantry"},"plus")))+'</div><div class="stack"><div class="card side-note"><h2>Recettes avec mes ingrédients</h2><p>Chef compare les quantités disponibles aux ingrédients nécessaires. Les aliments dont la date est dépassée ne sont pas inclus dans les suggestions.</p>'+button("Imaginer avec mon stock","atelier-start","gold",{mode:"stock"},"spark")+button("Voir les recettes disponibles","recipes-ready","secondary",{},"recipe")+'</div>'+(checked?'<div class="card"><h2>'+checked+' achat'+(checked>1?"s":"")+' à ranger</h2><p class="muted" style="margin:9px 0 15px">Ils sont déjà comptés dans les ingrédients disponibles.</p>'+button("Ranger mes achats","store-shopping","secondary",{},"fridge")+'</div>':"")+'</div></div>';
}
function recipeStyle(r){return r.tags.includes("Dessert")?["rose","cake"]:r.tags.includes("Poisson")?["blue","fish"]:r.tags.includes("Végétarien")?["green","leaf"]:r.tags.includes("Bowl")?["","bowl"]:r.tags.includes("Poulet")?["rose","utensils"]:["","utensils"]}
function foodKind(r){let t=norm(r.title),d=r.dishType;if(/\bcookies?\b/.test(t))return "cookie";if(d==="pizza"||/\bpizzas?\b/.test(t))return "pizza";if(d==="pates"||/\b(pates|tagliatelles|spaghetti|gnocchi|gnocchis)\b/.test(t))return "pasta";if(d==="wrap"||d==="tacos"||/\b(wraps?|tacos?)\b/.test(t))return "wrap";if(d==="salade"||/\bsalade\b/.test(t))return "salad";if(d==="bowl"||/\bbowl\b/.test(t))return "bowl";if(d==="quiche"||/\bquiche\b/.test(t))return "quiche";if(/\bsaumon\b/.test(t))return "salmon";if(d==="soupe"||/\bsoupe\b/.test(t))return "soup";return ""}
function foodThumb(r){let kind=foodKind(r),[cls,ico]=recipeStyle(r);return '<span class="food-thumb '+(kind?'food-'+kind:'food-fallback '+cls)+'" aria-hidden="true">'+(kind?'':icon(ico))+'</span>'}
function portionsLabel(r,servings){if(r.id==="cookies-beurre-noisette"){return Math.round(10*servings/r.baseServings)+"–"+Math.round(12*servings/r.baseServings)+" cookies"}return servings+" pers."}
const MACROS=[["Calories","kcal","flame","energy"],["Protéines","g","protein","protein"],["Glucides","g","grain","carbs"],["Fibres","g","fibre","fibre"]];
function macroNumber(v,j){return new Intl.NumberFormat("fr-FR",{maximumFractionDigits:j===0?0:1}).format(v)}
function calculateNutrition(r,servings=r.baseServings){return NUT.calculate(r,servings,getRecipe)}
function nutritionValues(r,n,servings,scope){if(scope==="total")return n.total;if(scope==="cookie")return n.total.map(x=>x/(11*servings/r.baseServings));return n.per}
function macroGrid(n,vals,compact=false){let prefix="≈ ";return '<div class="macro-grid '+(compact?'macro-compact':'')+'">'+MACROS.map(([l,u,ico,cls],i)=>'<div class="macro-tile '+cls+'">'+(compact?'':'<span class="macro-icon">'+icon(ico)+'</span>')+'<div class="macro-copy"><small>'+h(l)+'</small><strong>'+(n.known?prefix+macroNumber(vals[i],i):'—')+'</strong><span> '+u+'</span></div></div>').join("")+'</div>'}
function nutritionPanel(r,servings,scope="portion",editor=false){let n=calculateNutrition(r,servings),cookie=r.id==="cookies-beurre-noisette",vals=nutritionValues(r,n,servings,scope);let tabs=editor?'':'<div class="nutrition-switch" aria-label="Affichage des valeurs">'+(cookie?[["cookie","Par cookie"]]:[]).concat([["portion","Par portion"],["total","Recette entière"]]).map(([v,l])=>'<button type="button" class="nut-tab '+(scope===v?"active":"")+'" aria-pressed="'+(scope===v)+'" data-action="nutrition-scope" data-id="'+h(r.id)+'" data-servings="'+servings+'" data-scope="'+v+'">'+l+'</button>').join("")+'</div>';
 return '<section class="nutrition-panel" aria-label="Valeurs nutritionnelles"><div class="nutrition-heading"><h3>Valeurs nutritionnelles</h3><span class="estimate-pill">Estimations</span></div>'+tabs+macroGrid(n,vals)+(editor?'<p class="nutrition-note">Par portion · aperçu recalculé à chaque modification.</p>':'<p class="nutrition-note">'+(scope==="total"?'Pour '+h(portionsLabel(r,servings)):scope==="cookie"?'Par cookie, sur une base d’environ 11 par fournée.':'Pour 1 portion sur '+servings)+' · uniquement les ingrédients renseignés.</p>')+(n.unknown.length?'<div class="nutrition-warning"><strong>'+n.unknown.length+' ingrédient'+(n.unknown.length>1?'s':'')+' non comptabilisé'+(n.unknown.length>1?'s':'')+'</strong><p>'+n.unknown.map(x=>h(x.name)+' ('+h(x.reason.toLowerCase())+')').join(' · ')+'</p><small>Valeurs partielles. Précise le poids ou les valeurs sur l’étiquette dans Modifier.</small></div>':'')+(!editor?'<details class="nutrition-explain"><summary>Comment sont calculées ces valeurs ?</summary><p>Valeurs moyennes indicatives pour 100 g, multipliées par les quantités. Les aliments secs sont comptés secs, les légumineuses en conserve égouttées. Les poids usuels à la pièce et conversions de volume sont approximatifs. Les matières grasses et autres ingrédients non listés ne sont pas inclus. Tu peux préciser les valeurs de tes produits dans la recette. Voir la <a href="https://ciqual.anses.fr/" target="_blank" rel="noopener noreferrer">table Ciqual de l’Anses</a> pour les références nutritionnelles.</p></details>':'')+'</section>'}
function recipeCard(r,servings=state.prefs.servings,idea=false){
 let m=matching(r,servings),saved=inNotebook(r.id),n=calculateNutrition(r,servings),cookie=r.id==="cookies-beurre-noisette",vals=nutritionValues(r,n,servings,cookie?"cookie":"portion");
 return '<article class="card recipe-card"><div class="recipe-card-main"><button class="recipe-preview" data-action="recipe-detail" data-id="'+h(r.id)+'" data-servings="'+servings+'" aria-label="Voir '+h(r.title)+'">'+foodThumb(r)+'</button><div class="recipe-copy"><h2 class="recipe-name"><button data-action="recipe-detail" data-id="'+h(r.id)+'" data-servings="'+servings+'">'+h(r.title)+'</button></h2><div class="recipe-sub">'+icon("clock")+r.time+' min · '+icon("users")+h(portionsLabel(r,servings))+'</div>'+(r.baseRecipeInfo?'<div class="base-recipe-label">'+icon("recipe")+'<span>Base : '+h(r.baseRecipeInfo.title)+(r.baseRecipeInfo.prepared?" · déjà prête":"")+'</span></div>':"")+'</div><div class="recipe-card-top-actions">'+(!idea?iconButton("heart","favorite",state.favorites.includes(r.id)?"Retirer des favoris":"Ajouter aux favoris",{id:r.id},"fav-btn "+(state.favorites.includes(r.id)?"active":"")):"")+iconButton("bookmark",idea?"save-idea":"toggle-notebook",saved?"Dans mon carnet – retirer si recette du catalogue":"Enregistrer dans mon carnet",{id:r.id},"notebook-btn "+(saved?"active":""))+'</div></div><div class="recipe-inner"><div class="recipe-tags">'+r.tags.slice(0,3).map(t=>'<span class="tag">'+h(t)+'</span>').join("")+'</div><div class="macro-card-label">'+(cookie?'Par cookie':'Par portion')+' · '+(n.complete?'estimation':n.known?'estimation partielle':'à renseigner')+'</div>'+macroGrid(n,vals,true)+expiryBadge(expiryMatches(r,servings))+'<div class="match-bar"><span style="width:'+Math.round(m.ratio*100)+'%"></span></div><div class="match-label '+(m.ready?"ready":"")+'">'+(m.ready?"Tout est disponible":m.available+"/"+m.total+" ingrédients en stock")+'</div><div class="recipe-card-actions">'+button("Voir la recette","recipe-detail","secondary",{id:r.id,servings},"right")+(idea&&!saved?button("Enregistrer","save-idea","gold",{id:r.id},"bookmark"):"")+'</div></div></article>'
}
function recipesPage(){
 let rs=allRecipes().filter(r=>!recipeSearch||norm(r.title+" "+r.ingredients.map(i=>i.name).join(" ")).includes(norm(recipeSearch))).filter(r=>!recipeTag||r.tags.includes(recipeTag));
 // Personal recipe collection is visible even if the user's current taste filters change.
 if(recipeFilter==="favorite")rs=rs.filter(r=>state.favorites.includes(r.id));
 else if(recipeFilter==="saved")rs=rs.filter(r=>inNotebook(r.id));
 else if(recipeFilter==="ready")rs=rs.filter(r=>allowed(r)&&matching(r).ready);
 else if(recipeFilter==="custom")rs=rs.filter(r=>state.custom.some(x=>x.id===r.id));
 else if(recipeFilter==="all")rs=rs.filter(r=>allowed(r));
 // Cookies and personal creations remain in the notebook; discovery stays optional.
 rs.sort((a,b)=>recipeFilter==="saved"?(Number(state.custom.some(x=>x.id===b.id))-Number(state.custom.some(x=>x.id===a.id))||a.title.localeCompare(b.title,"fr")):priorityRank(b)-priorityRank(a)||matching(b).ratio-matching(a).ratio||Number(state.favorites.includes(b.id))-Number(state.favorites.includes(a.id))||a.title.localeCompare(b.title,"fr"));
 let filters=[["saved","Mon carnet"],["custom","Mes créations"],["favorite","Favoris"],["ready","Avec mon stock"],["all","Catalogue d’idées"]].map(([v,l])=>'<button class="chip '+(recipeFilter===v?"active":"")+'" data-action="recipe-filter" data-filter="'+v+'">'+h(l)+'</button>').join("");
 return pageHead("Ma bibliothèque","Mes recettes","Enregistre uniquement les recettes que tu veux garder et retrouve-les pour composer tes repas.",button("Écrire une recette","new-recipe","primary",{},"plus")+button("Imaginer une recette","atelier-start","gold",{mode:"taste"},"spark"))+
 '<div class="recipe-toolbar toolbar"><input id="recipe-search" type="search" placeholder="Rechercher un plat ou un ingrédient…" value="'+h(recipeSearch)+'"><select id="recipe-tag" aria-label="Filtrer par type"><option value="">Tous les types</option>'+TAGS.map(t=>'<option '+(recipeTag===t?"selected":"")+' value="'+h(t)+'">'+h(t)+'</option>').join("")+'</select></div><div class="filters recipe-filters">'+filters+'</div>'+
 '<div class="section-title"><h2>'+rs.length+' recette'+(rs.length!==1?"s":"")+'</h2><small>'+(recipeFilter==="saved"?"Ta sélection personnelle":"")+'</small></div>'+
 (rs.length?'<div class="recipe-grid">'+rs.map(r=>recipeCard(r)).join("")+'</div>':'<div class="card">'+empty("recipe","Aucune recette ici","Écris ta propre recette, imagine une idée dans l’Atelier ou enregistre un plat du catalogue.",button("Écrire une recette","new-recipe","secondary",{},"plus"))+'</div>');
}
function atelierPage(){
 const bases=savedRecipes();if(ideaBaseId&&!bases.some(r=>r.id===ideaBaseId)){let extra=getRecipe(ideaBaseId);if(extra)bases.unshift(extra)}
 const formats=mealFormats(ideaMeal),selected=personalPreferenceText(ideaMeal),stockCount=state.pantry.filter(x=>!x.expiry||x.expiry>=dateKey()).length+state.shopping.filter(x=>x.checked).length;
 let modeCards='<div class="atelier-mode-grid"><button class="atelier-mode '+(ideaMode==="taste"?"selected":"")+'" data-action="idea-mode" data-mode="taste"><span class="mode-icon">'+icon("heart")+'</span><span><strong>Selon mes goûts</strong><small>Imagine de nouvelles recettes à partir de tes envies, sans te limiter au stock.</small></span>'+icon("right")+'</button><button class="atelier-mode '+(ideaMode==="stock"?"selected":"")+'" data-action="idea-mode" data-mode="stock"><span class="mode-icon">'+icon("fridge")+'</span><span><strong>Avec mon stock</strong><small>Utilise tes '+stockCount+' provision(s) disponibles et repère ce qui manque.</small></span>'+icon("right")+'</button></div>';
 let form='<section class="card atelier-form"><form id="idea-form" class="fields"><div class="section-title"><h2>Mon envie du moment</h2>'+button("Mes goûts","nav","secondary small",{page:"settings"},"settings")+'</div>'+(ideaPendingSlot?'<p class="form-hint">Tu prépares le '+h(dayName(ideaPendingSlot.split("|")[0]))+' '+kindLabel(ideaPendingSlot.split("|")[1]).toLowerCase()+'. Tu choisiras toi-même la recette à planifier.</p>':"")+
 '<label class="field idea-main-field">Qu’est-ce qui me fait envie ?<textarea name="want" rows="3" placeholder="Ex. Pizza au fromage et à la viande hachée, avec ma pâte à tout faire">'+h(ideaWant)+'</textarea><span class="form-hint">Décris le plat que tu veux, avec tes ingrédients. Ton envie passe avant les types de plats habituels.</span></label><div class="variant-selector"><label class="field">Recette de base (facultatif)<select name="base" id="idea-base"><option value="">Détecter automatiquement dans mes envies</option><option value="none" '+(ideaBaseId==="none"?"selected":"")+'>Sans recette de base</option>'+bases.slice().sort((a,b)=>a.title.localeCompare(b.title,"fr")).map(r=>'<option value="'+h(r.id)+'" '+(ideaBaseId===r.id?"selected":"")+'>'+h(r.title)+'</option>').join("")+'</select></label><label class="check-option base-prepared"><input type="checkbox" name="prepared" '+(ideaPrepared?"checked":"")+'><span><strong>Ma base est déjà prête</strong><small>Ne compte que les ingrédients de la nouvelle garniture si une base est utilisée.</small></span></label></div>'+
 '<details class="idea-refinements"><summary>Affiner mes suggestions</summary><div class="fields"><div class="fields two"><label class="field">Pour quel repas ?<select name="meal" id="idea-meal"><option value="breakfast" '+(ideaMeal==="breakfast"?"selected":"")+'>Petit-déjeuner</option><option value="lunch" '+(ideaMeal==="lunch"?"selected":"")+'>Midi</option><option value="dinner" '+(ideaMeal==="dinner"?"selected":"")+'>Soir</option></select><span class="form-hint">Tes préférences : '+h(selected)+'</span></label><label class="field">Type de plat (facultatif)<select name="format" id="idea-format"><option value="">Libre, selon mes envies</option><option value="all" '+(ideaForm==="all"?"selected":"")+'>Tous les types</option><optgroup label="Plats précis">'+LANG.DISHES.map(d=>'<option value="dish:'+h(d.id)+'" '+(ideaForm==="dish:"+d.id?"selected":"")+'>'+h(d.label)+'</option>').join("")+'</optgroup><optgroup label="Familles de plats">'+FORMATS.map(f=>'<option value="'+h(f.id)+'" '+(ideaForm===f.id?"selected":"")+'>'+h(f.label)+'</option>').join("")+'</optgroup></select></label></div><div class="fields two"><label class="field">Nombre de personnes<input type="number" name="servings" min="1" max="12" value="'+ideaServings+'" required></label><label class="field">Temps souhaité (min)<input type="number" name="time" min="10" max="480" value="'+ideaTime+'" required></label></div></div></details>'+
 (ideaMode==="stock"?'<label class="check-option"><input name="strict" type="checkbox" '+(ideaStrict?"checked":"")+'><span><strong>Sans ingrédients à acheter</strong><small>Uniquement les créations réalisables avec les quantités en stock.</small></span></label>':"")+
 '<button type="submit" class="btn gold generate-btn">'+icon("spark")+' Imaginer des recettes</button></form></section>';
 let output=ideaInterpretation?'<section id="idea-output" tabindex="-1" aria-label="Résultats de mes envies"><div class="section-title"><h2>'+(ideaResults.length?ideaResults.length+' proposition'+(ideaResults.length===1?"":"s"):"Mes résultats")+'</h2>'+(ideaResults.length?'<small>À toi de choisir</small>':"")+'</div>'+interpretationHTML()+(ideaMessage?'<div class="idea-result-note">'+h(ideaMessage)+'</div>':"")+(ideaResults.length?'<div class="recipe-grid">'+ideaResults.map(r=>recipeCard(r,ideaServings,true)).join("")+'</div>':"")+'</section>':"";
 return pageHead("Atelier","Créer une recette","Décris tes envies, Chef te propose des recettes. Tu gardes et planifies uniquement celles que tu choisis.",button("Écrire moi-même","new-recipe","secondary",{},"edit"))+modeCards+form+output;
}
function settingsPage(){let p=state.prefs;return pageHead("Chef","Mes préférences","Personnalise tes suggestions et garde le contrôle de tes données.")+'<div class="settings-grid"><section class="card settings-card"><h2>Mes repas</h2><p>Ces réglages guident les créations de l’Atelier et les suggestions. Tu restes seule à choisir tes repas de la semaine.</p><form id="prefs-form" class="fields"><div class="fields two"><label class="field">Nombre de personnes<input type="number" name="servings" min="1" max="12" required value="'+p.servings+'"></label><label class="field">Temps maximum (min)<input type="number" name="maxTime" min="10" max="240" required value="'+p.maxTime+'"></label></div><div class="field">Créneaux affichés dans mon planning<div class="picker-row">'+JOURNAL_KINDS.map(k=>'<label><input type="checkbox" name="mealKind" value="'+k+'" '+(p.mealKinds.includes(k)?"checked":"")+'>'+kindLabel(k)+'</label>').join("")+'</div></div><div class="field">Ce que j’aime manger le midi'+formatPrefsHTML("lunchType",p.lunchTypes)+'</div><div class="field">Ce que j’aime manger le soir'+formatPrefsHTML("dinnerType",p.dinnerTypes)+'</div><label class="field">Mes ingrédients préférés<input name="favoriteIngredients" value="'+h(p.favoriteIngredients.join(", "))+'" placeholder="Ex. chèvre, patate douce, poulet"><span class="form-hint">Sépare les ingrédients par des virgules.</span></label><div class="field">Autres préférences<div class="picker-row">'+TAGS.map(t=>'<label><input type="checkbox" name="like" value="'+h(t)+'" '+(p.likes.includes(t)?"checked":"")+'>'+h(t)+'</label>').join("")+'</div></div><label class="field">Ingrédients ou types à éviter<textarea name="avoid" placeholder="Ex. champignons, poisson, chèvre">'+h(p.avoid.join(", "))+'</textarea><span class="form-hint">Sépare les mots par des virgules. Les recettes correspondantes seront exclues des propositions. Vérifie toi-même les étiquettes si tu as une allergie.</span></label><label style="display:flex;align-items:flex-start;gap:8px;font-size:13px"><input type="checkbox" name="staples" '+(p.staples?"checked":"")+'> Considérer le sel, poivre, huile et les assaisonnements de base comme disponibles.</label><button class="btn primary" type="submit">Enregistrer mes préférences</button></form></section><div class="stack"><section class="card settings-card"><h2>Mes données</h2><p>Tout est enregistré localement sur cet appareil. Une sauvegarde permet de transférer tes recettes, ton stock et ton planning vers un autre appareil. Il n’y a pas de synchronisation automatique.</p><div class="actions" style="justify-content:flex-start">'+button("Exporter","export","secondary",{},"download")+button("Importer","import","secondary",{},"upload")+'</div></section><section class="card settings-card"><h2>Mon organisation</h2><p>Retrouve tes budgets, ton épargne et ton planning personnel dans Joy.</p><a class="btn secondary" href="../">Ouvrir Joy '+icon("arrow")+'</a></section><section class="card settings-card"><h2>Fonctionnement des suggestions</h2><p>Chef reconnaît les ingrédients, leurs synonymes et les recettes de ton carnet, puis compose des variantes à partir d’associations culinaires locales, sans IA en ligne. Il tient compte de tes goûts, du repas, du stock et du temps. Tu choisis et ajustes chaque idée avant de la garder ou de la planifier.</p></section></div></div>'}
function render(){
 document.body?.setAttribute("data-page",page);
 for(let [selector,cls] of [["#desktop-nav","nav-button"],["#mobile-nav","nav-button"]])$(selector).innerHTML=NAV.map(([p,i,l])=>'<button class="'+cls+' '+(page===p?"active":"")+'" data-action="nav" data-page="'+p+'" '+(page===p?'aria-current="page"':"")+'>'+icon(i)+'<span>'+h(l)+'</span></button>').join("");
 $("#settings-btn").innerHTML=icon("settings");$("#settings-btn").classList.toggle("active",page==="settings");
 $("#main").innerHTML=expiryBanner()+({home:homePage,week:weekPage,shopping:shoppingPage,pantry:pantryPage,recipes:recipesPage,atelier:atelierPage,settings:settingsPage}[page]||weekPage)();
}
function openDialog(title,body,foot="",submit=null){const d=$("#dialog");if(d.open)d.close();d.classList.remove("recipe-dialog");dialogSubmit=submit;d.innerHTML='<form id="dialog-form"><div class="dialog-head"><h2>'+h(title)+'</h2>'+iconButton("close","close-dialog","Fermer")+'</div><div class="dialog-body">'+body+'</div>'+(foot?'<div class="dialog-foot">'+foot+'</div>':"")+'</form>';$(".dialog-head button",d)?.setAttribute("autofocus","");d.showModal();$(".dialog-head button",d)?.focus({preventScroll:true})}
function dismiss(){if($("#dialog").open){if($("#dialog").contains(document.activeElement))document.activeElement?.blur();$("#dialog").close()}dialogSubmit=null}
const submitBtn=(label="Enregistrer")=>'<button class="btn primary" type="submit">'+h(label)+'</button>';
function confirmDialog(title,message,fn,label="Confirmer"){openDialog(title,'<p class="muted">'+h(message)+'</p>',button("Annuler","close-dialog")+submitBtn(label),()=>{dismiss();fn()})}
function unitOptions(current="pièce"){return UNITS.map(u=>'<option value="'+h(u)+'" '+(u===current?"selected":"")+'>'+(u==="paquet"?"paquet / sachet":h(u))+'</option>').join("")}
function catOptions(current){return ['<option value="">Automatique</option>',...CATS.map(c=>'<option value="'+h(c)+'" '+(c===current?"selected":"")+'>'+h(c)+'</option>')].join("")}
function ingredientDatalist(){return '<datalist id="ingredient-names">'+known.map(n=>'<option value="'+h(n)+'"></option>').join("")+'</datalist>'}
function itemDialog(mode,id){
 let list=mode==="shopping"?state.shopping:state.pantry,item=list.find(x=>x.id===id);
 let body='<div class="fields"><label class="field">Produit<input name="name" list="ingredient-names" required maxlength="100" placeholder="Ex. Patate douce" value="'+h(item?.name||"")+'"></label>'+ingredientDatalist()+'<div class="fields two"><label class="field">Quantité<input name="qty" type="number" min=".01" max="100000" step="any" required value="'+(item?.qty||1)+'"></label><label class="field">Unité<select name="unit">'+unitOptions(item?.unit||"pièce")+'</select></label></div><label class="field">Rayon<select name="cat">'+catOptions(item?.cat||"")+'</select></label>'+(mode==="pantry"?'<label class="field">Date limite / à utiliser le (facultatif)<input type="date" name="expiry" value="'+h(item?.expiry||"")+'"><span class="form-hint">Chef te prévient 3 jours avant cette date et le jour même.</span></label>':"")+'</div>';
 openDialog(item?"Modifier le produit":mode==="shopping"?"Ajouter un article":"Ajouter un produit",body,button("Annuler","close-dialog")+submitBtn(item?"Enregistrer":"Ajouter"),f=>{
   let rawName=f.get("name"),name=canonical(rawName),qty=Number(f.get("qty")),unit=normalizedUnit(rawName,f.get("unit"));if(!name||!Number.isFinite(qty)||qty<=0)return toast("Renseigne un produit et une quantité valides.",true);
   let next={id:item?.id||uid(),name,qty:num(qty),unit,cat:f.get("cat")||catFor(name),...(mode==="shopping"?{checked:item?.checked||false}:{expiry:f.get("expiry")||""})};
   if(item){let pos=list.findIndex(x=>x.id===id);list[pos]=next}else list.push(next);dismiss();persist(item?"Produit modifié":"Produit ajouté");
 });
}
function storeShopping(notify=true){let checked=state.shopping.filter(x=>x.checked);if(!checked.length){if(notify)toast("Coche d’abord les articles achetés.");return 0}
 for(let x of checked){let match=state.pantry.find(p=>key(p.name)===key(x.name)&&p.unit===x.unit&&!p.expiry);if(match)match.qty=num(match.qty+x.qty);else state.pantry.push({id:uid(),name:x.name,qty:x.qty,unit:x.unit,cat:x.cat,expiry:""})}
 state.shopping=state.shopping.filter(x=>!x.checked);if(notify)persist(checked.length+" achat(s) rangé(s) dans ton stock.");return checked.length;
}
function missingForWeek(){let lots=stockLots(),needed=new Map();
 for(let slot of weekSlots()){let p=state.plans[slot.id],r=p&&getRecipe(p.recipeId);if(!r||!pendingPlan(slot.id))continue;let day=effectiveDay(slot.date),m=matching(r,p.servings,stockFromLots(lots,day));allocateLots(lots,r,p.servings,day);for(let i of m.missing){let k=stockKey(i.name,i.unit),q=i.missing*factor(i.unit);if(!needed.has(k))needed.set(k,{name:i.name,unit:family(normalizedUnit(i.name,i.unit)),qty:0});needed.get(k).qty+=q}}
 return [...needed.values()].map(i=>({...i,qty:num(i.qty)}));
}
function shoppingOutstanding(items){let planned=new Map();for(let x of state.shopping.filter(x=>!x.checked)){let k=stockKey(x.name,x.unit);planned.set(k,(planned.get(k)||0)+x.qty*factor(x.unit))}
 const result=[];for(let i of items){let k=stockKey(i.name,i.unit),q=i.qty*factor(i.unit),already=planned.get(k)||0,missing=Math.max(0,q-already);planned.set(k,Math.max(0,already-q));if(missing>1e-6)result.push({...i,qty:num(missing/factor(i.unit))})}return result;
}
function addShopping(items){let outstanding=shoppingOutstanding(items);for(let i of outstanding){let existing=state.shopping.find(x=>!x.checked&&key(x.name)===key(i.name)&&x.unit===i.unit);if(existing)existing.qty=num(existing.qty+i.qty);else state.shopping.push({id:uid(),name:canonical(i.name),qty:num(i.qty),unit:normalizedUnit(i.name,i.unit),cat:catFor(i.name),checked:false})}persist(outstanding.length?outstanding.length+" ingrédient(s) ajouté(s) aux courses.":"Tout est déjà disponible ou sur ta liste.");return outstanding.length}
function missingDialog(){let items=missingForWeek(),out=shoppingOutstanding(items);
 openDialog("Courses de ma semaine",!items.length?'<p class="muted">Aucun ingrédient manquant pour tes repas encore prévus. Les repas notés ou cuisinés sont exclus.</p>':'<p class="muted" style="margin-bottom:13px">Les quantités tiennent compte des repas encore prévus et de tes provisions utilisables. Les repas déjà notés sont exclus.</p>'+items.map(i=>'<div class="ingredient-line"><strong>'+h(i.name)+'</strong><span>'+h(qtyText(i.qty,i.unit))+'</span></div>').join("")+'<p class="muted space-top">'+(out.length?out.length+' produit(s) à ajouter en plus de ta liste actuelle.':"Tous ces produits sont déjà sur ta liste de courses.")+'</p>',button("Fermer","close-dialog")+ (out.length?submitBtn("Ajouter à ma liste"):""),()=>{dismiss();addShopping(items)});
}
function recipeDialog(id,servings=state.prefs.servings){let r=getRecipe(id);if(!r)return;servings=Math.max(1,Math.min(12,Number(servings)||state.prefs.servings));let m=matching(r,servings),isDraft=(drafts.has(id)||state.plannedRecipes.some(r=>r.id===id))&&!allRecipes().some(x=>x.id===id),n=calculateNutrition(r,servings);
 if(detailRecipeId!==id){detailRecipeId=id;nutritionScope=id==="cookies-beurre-noisette"?"cookie":"portion"}
 let body='<div class="recipe-detail-hero"><div class="detail-visual">'+foodThumb(r)+(foodKind(r)?'<span class="photo-credit">Visuel d’inspiration</span>':'')+'</div><div class="detail-intro"><div class="recipe-tags">'+r.tags.map(t=>'<span class="tag">'+h(t)+'</span>').join("")+'</div><div class="recipe-detail-top"><div class="detail-stat">'+icon("clock")+'<small>Durée</small><strong>'+r.time+' min</strong></div><div class="detail-stat">'+icon("users")+'<small>Quantité</small><strong>'+h(portionsLabel(r,servings))+'</strong></div>'+iconButton("heart","favorite-detail","Favori",{id,servings},"fav-btn "+(state.favorites.includes(id)?"active":""))+'</div><div class="servings-control"><span>Portions</span><div class="week-switch">'+iconButton("minus","recipe-serving","Une personne en moins",{id,servings:Math.max(1,servings-1)})+'<strong>'+servings+'</strong>'+iconButton("plus","recipe-serving","Une personne en plus",{id,servings:Math.min(12,servings+1)})+'</div></div></div></div><nav class="detail-tabs" aria-label="Sections de la recette">'+[["nut","Nutrition"],["ingredients","Ingrédients"],["preparation","Préparation"]].map(([v,l],i)=>'<button type="button" class="chip '+(!i?'active':'')+'" data-action="detail-section" data-section="'+v+'">'+l+'</button>').join("")+'</nav><div id="detail-nut" class="detail-section">'+nutritionPanel(r,servings,nutritionScope)+'</div><div id="detail-ingredients" class="detail-section detail-block"><div class="section-title"><h3>Ingrédients <span class="count">'+m.details.length+'</span></h3></div><div class="match-bar"><span style="width:'+Math.round(m.ratio*100)+'%"></span></div><p class="match-label '+(m.ready?"ready":"")+'" style="margin:5px 0 12px">'+(m.ready?"Tous les ingrédients sont disponibles":m.available+" sur "+m.total+" ingrédients en stock")+'</p><div class="ingredients-detail">'+m.details.map((i,j)=>{let v=n.rows[j];return '<div class="ingredient-line"><div class="ingredient-info"><strong>'+h(i.name)+'</strong><small>'+h(qtyText(i.qty,i.unit))+(v?.approx?' · ≈ '+macroNumber(v.grams,1)+' g':'')+'</small>'+(v?.known?'<small class="ingredient-macros">'+MACROS.map(([l,u,ico],k)=>'<span title="'+h(l)+'">'+icon(ico)+macroNumber(v.values[k],k)+(k===0?' kcal':' g')+'</span>').join("")+'</small>':'<small class="ingredient-unknown">'+h(v?.reason||'À préciser')+'</small>')+'</div><span class="'+(i.ok?"available":"missing")+'">'+(i.base?"Placard":i.ok?icon("check"):"Manque "+h(qtyText(i.missing,i.unit)))+'</span></div>'}).join("")+(n.rows.some(x=>x.fromBase)?'<p class="nutrition-note">La base déjà prête est incluse dans l’estimation nutritionnelle, mais pas dans la liste de courses.</p>':'')+'</div></div><div id="detail-preparation" class="detail-section detail-block"><h3>Préparation</h3><ol class="step-list">'+r.steps.map(t=>'<li>'+h(t)+'</li>').join("")+'</ol>'+baseRecipeDetails(r)+'</div><div class="actions recipe-detail-actions" style="justify-content:flex-start">'+button(isDraft?"Enregistrer dans mon carnet":state.custom.some(r=>r.id===id)?"Dans mon carnet":state.savedIds.includes(id)?"Retirer du carnet":"Ajouter au carnet",isDraft?"save-idea-detail":"toggle-notebook-detail","gold",{id,servings},"bookmark")+button("Créer une variante","start-variant","gold",{id},"spark")+button("Modifier","edit-recipe","secondary",{id},"edit")+(state.custom.some(x=>x.id===id)?button("Supprimer ma version","delete-recipe","danger",{id},"trash"):"")+'</div>';
 openDialog(r.title,body,button("Noter ce repas","journal-recipe","primary",{id,slot:journalSlot(page==="home"?homeDate:dateKey())},"plus")+button("Planifier","plan-recipe","secondary",{id,servings},"week")+(m.missing.length?button("Ajouter les manquants","recipe-missing","gold",{id,servings},"cart"):button("Fermer","close-dialog","secondary")));$("#dialog").classList.add("recipe-dialog");
}
function baseRecipeDetails(r){let b=r.baseRecipeInfo;if(!b||typeof b.title!=="string"||!Array.isArray(b.steps))return "";return '<details class="base-recipe-details" '+(b.prepared?"":"open")+'><summary>'+icon("recipe")+'<span>Recette de base : '+h(b.title)+'</span></summary><p class="form-hint">'+(b.prepared?"Base déjà préparée : ses ingrédients ne sont pas inclus dans le calcul des courses.":"Les ingrédients de cette base sont déjà inclus dans les quantités de la variante.")+'</p><ol class="step-list">'+b.steps.map(t=>'<li>'+h(t)+'</li>').join("")+'</ol></details>'}
function ingredientEdit(i={name:"",qty:1,unit:"pièce"}){let nv=NUT.validOverride(i.nutrition)?i.nutrition:[];return '<div class="ingredient-edit" data-estimated="'+(i.estimatedQuantity?"1":"0")+'" data-estimate-note="'+h(i.estimateNote||"")+'" data-ciqual-code="'+h(i.ciqualCode||"")+'"><div class="ingredient-edit-main"><input name="ing_name" list="ingredient-names" aria-label="Ingrédient" placeholder="Ingrédient" value="'+h(i.name)+'" required maxlength="100"><input name="ing_qty" aria-label="Quantité" type="number" min=".01" max="100000" step="any" value="'+i.qty+'" required><select name="ing_unit" aria-label="Unité">'+unitOptions(i.unit)+'</select>'+iconButton("trash","remove-ingredient","Retirer cet ingrédient")+'</div><details class="ingredient-adjust"><summary>Préciser le poids ou les valeurs nutritionnelles</summary><div class="fields"><label class="field">Poids de 1 unité (g, si nécessaire)<input name="ing_grams" type="number" min=".001" max="100000" step="any" value="'+h(i.gramsPerUnit??'')+'" placeholder="Ex. 60 pour un wrap"><small>Utile pour une pièce, un sachet ou un volume. Inutile si l’unité est déjà g ou kg.</small></label><div class="field">Valeurs de l’étiquette pour 100 g (facultatif)<div class="fields two">'+MACROS.map(([l,u],j)=>'<label class="field">'+l+' ('+u+')<input name="ing_macro'+j+'" type="number" min="0" max="'+(j===0?1000:100)+'" step="any" value="'+h(nv[j]??'')+'" placeholder="—"></label>').join("")+'</div><small>Remplis les quatre champs ensemble, ou laisse-les tous vides.</small></div></div></details><small class="ingredient-edit-status" aria-live="polite"></small></div>'}
// Reuse a unique manually entered label for an exact, previously unknown food.
function rememberedFood(name,unit){
 if(NUT.recognize(name))return null;
 let n=norm(name);if(!n)return null;
 let sources=[...state.custom,...state.journal.map(e=>e.recipe)];
 let values=sources.flatMap(r=>r.ingredients).filter(i=>norm(i.name)===n&&NUT.validOverride(i.nutrition));
 let unique=new Map(values.map(i=>[JSON.stringify(i.nutrition),i.nutrition]));if(unique.size!==1)return null;
 let grams=[...new Set(values.filter(i=>i.unit===unit&&Number.isFinite(i.gramsPerUnit)&&i.gramsPerUnit>0).map(i=>i.gramsPerUnit))];
 return {nutrition:[...[...unique.values()][0]],...(grams.length===1?{gramsPerUnit:grams[0]}:{})};
}
function readRecipeIngredients(){return $$("#ingredient-editor .ingredient-edit").map(row=>{let raw=$('[name="ing_name"]',row).value,values=MACROS.map((_,j)=>$('[name="ing_macro'+j+'"]',row).value),grams=$('[name="ing_grams"]',row).value,i={name:canonical(raw),qty:num($('[name="ing_qty"]',row).value),unit:normalizedUnit(raw,$('[name="ing_unit"]',row).value)};if(row.dataset.estimated==="1")i.estimatedQuantity=true;if(row.dataset.estimateNote)i.estimateNote=row.dataset.estimateNote;if(row.dataset.ciqualCode)i.ciqualCode=Number(row.dataset.ciqualCode);if(grams&&Number(grams)>0)i.gramsPerUnit=Number(grams);if(values.every(v=>v!==''))i.nutrition=values.map(Number);if(values.some(v=>v!=='')&&!values.every(v=>v!==''))i.incompleteNutrition=true;
 if(values.every(v=>v==='')){let remembered=rememberedFood(i.name,i.unit);if(remembered){i.nutrition=remembered.nutrition;i.rememberedNutrition=true;if(!i.gramsPerUnit&&remembered.gramsPerUnit)i.gramsPerUnit=remembered.gramsPerUnit}}
 return i})}
let mealSearchResults=[],mealUnknown=[],mealNotes=[],mealRecognized=0;
function quickFoodsHTML(){mealSearchResults=[];mealUnknown=[];mealNotes=[];mealRecognized=0;return '<section class="quick-foods"><div class="quick-food-heading"><span>'+icon("spark")+'</span><strong>Ajouter des aliments</strong></div><div class="food-tabs" role="group" aria-label="Mode de saisie"><button type="button" class="active" data-action="food-mode" data-mode="describe" aria-pressed="true">'+icon("spark")+' Décrire</button><button type="button" data-action="food-mode" data-mode="search" aria-pressed="false">'+icon("search")+' Rechercher</button></div><div id="food-describe"><label class="field"><span>Décris ton repas naturellement</span><textarea id="quick-food-input" rows="3" maxlength="1600" placeholder="J’ai mangé deux steaks hachés, une poignée de fromage râpé et 4 rondelles de chèvre…"></textarea></label>'+button("Analyser mon repas","quick-food-add","primary",{},"spark")+'</div><div id="food-search-panel" hidden><label class="field"><span>Nom de l’aliment</span><input id="food-search-input" type="search" autocomplete="off" placeholder="Ex. fromage râpé, clémentine…" aria-label="Rechercher un aliment"></label><div id="food-search-results"></div></div><div id="food-review" aria-live="polite"></div><small>Valeurs estimées à partir de profils génériques et de la base Ciqual. Tu peux modifier les quantités avant d’enregistrer.</small></section>'}
function foodMode(mode,query=""){let desc=$("#food-describe"),search=$("#food-search-panel");if(!desc||!search)return;desc.hidden=mode==="search";search.hidden=mode!=="search";for(let b of $$(".food-tabs button")){let active=b.dataset.mode===mode;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active))}if(mode==="search"){let input=$("#food-search-input");if(query)input.value=query;renderFoodSearch();input.focus()}}
function renderFoodSearch(){let input=$("#food-search-input"),out=$("#food-search-results");if(!input||!out)return;let q=input.value.trim();mealSearchResults=window.CHEF_MEAL.search(q,12);out.innerHTML=q.length<2?'<p class="food-search-hint">Recherche parmi plus de 3 000 aliments.</p>':mealSearchResults.length?mealSearchResults.map((p,j)=>'<button type="button" class="food-result" data-action="food-search-pick" data-id="'+j+'"><span><strong>'+h(p.label)+'</strong><small>'+(p.method==="ciqual"?"Ciqual":"Profil générique")+' · '+macroNumber(p.row[0],0)+' kcal / 100 g</small></span><i>'+icon("plus")+'</i></button>').join(""):'<p class="food-search-hint">Aucun résultat. Essaie un nom plus simple ou ajoute manuellement les valeurs de l’étiquette.</p>'}
function appendMealFoods(foods,analysis=false){let editor=$("#ingredient-editor");if(!editor)return;for(let row of $$("#ingredient-editor .ingredient-edit"))if(!$('[name="ing_name"]',row).value.trim()||analysis&&row.dataset.fromAnalysis==="1")row.remove();for(let food of foods){editor.insertAdjacentHTML("beforeend",ingredientEdit(food));if(analysis)editor.lastElementChild.dataset.fromAnalysis="1"}updateEditorNutrition()}
function renderFoodReview(){let el=$("#food-review");if(!el)return;el.innerHTML=(mealRecognized?'<div class="food-review-success">'+icon("check")+'<strong>'+mealRecognized+' aliment'+(mealRecognized>1?"s":"")+' identifié'+(mealRecognized>1?"s":"")+'</strong><span>Vérifie les portions proposées.</span></div>':"")+mealNotes.map(n=>'<p class="food-review-note">'+h(n)+'</p>').join("")+(mealUnknown.length?'<div class="food-review-warning"><strong>À vérifier avant d’enregistrer</strong><small>Certains mots ne sont pas reconnus. Cherche l’aliment ou ignore les mots inutiles.</small>'+mealUnknown.map((word,j)=>'<div class="food-unknown"><span>'+h(word)+'</span>'+button("Chercher","food-unknown-search","secondary small",{id:j},"search")+iconButton("close","food-unknown-ignore","Ignorer ces mots",{id:j})+'</div>').join("")+'</div>':"")}
function addQuickFoods(){let input=$("#quick-food-input");if(!input||!input.value.trim())return toast("Décris d’abord ton repas.",true);let analysis=window.CHEF_MEAL.analyze(input.value,savedRecipes());mealRecognized=analysis.rows.length;mealUnknown=analysis.unknown;mealNotes=analysis.notes;if(analysis.rows.length)appendMealFoods(analysis.rows,true);renderFoodReview();if(!analysis.rows.length)return toast("Aucun aliment reconnu. Essaie la recherche.",true);toast("Repas analysé · vérifie les portions.");$("#food-review")?.scrollIntoView?.({behavior:"smooth",block:"nearest"})}
function selectMealFood(index){let p=mealSearchResults[Number(index)];if(!p)return;let food=window.CHEF_MEAL.makeFood(p,{qty:1,explicit:false},"Recherche");appendMealFoods([food]);let input=$("#food-search-input");if(input){let q=norm(input.value);mealUnknown=mealUnknown.filter(t=>norm(t)!==q);input.value="";renderFoodSearch()}renderFoodReview();toast("Aliment ajouté. Tu peux ajuster la quantité.")}
function updateEditorNutrition(){let target=$("#editor-nutrition");if(!target)return;let ingredients=readRecipeIngredients();let rows=$$("#ingredient-editor .ingredient-edit");ingredients.forEach((i,j)=>{let m=NUT.ingredient(i),el=$(".ingredient-edit-status",rows[j]);if(el){let rec=NUT.recognize($('[name="ing_name"]',rows[j]).value)||m.recognition;let identity=i.ciqualCode?'Ciqual':i.rememberedNutrition?'Étiquette mémorisée':m.custom?'Étiquette renseignée':rec?(rec.method==="typo"?'Orthographe rapprochée : ':'Reconnu : ')+rec.label:'';el.textContent=!i.name?'':i.incompleteNutrition?'Complète les quatre valeurs de l’étiquette.':(identity?identity+' · ':'')+(m.known?'≈ '+macroNumber(m.values[0],0)+' kcal'+(m.approx?' · '+fmt(m.grams)+' g estimés':'')+(i.estimateNote?' · '+i.estimateNote:''):m.reason);el.classList.toggle("unknown",!!i.name&&(!m.known||i.incompleteNutrition))}});let servings=Number($('#dialog-form [name="baseServings"]').value)||1,valid=ingredients.filter(i=>i.name&&i.qty>0);target.innerHTML=valid.length?nutritionPanel({id:recipeEditorOriginal?.id||"new",baseServings:servings,ingredients:valid,...(recipeEditorOriginal?.baseRecipeInfo?{baseRecipeInfo:recipeEditorOriginal.baseRecipeInfo}:{})},servings,"portion",true):'<p class="nutrition-note">Ajoute les ingrédients pour obtenir une estimation.</p>'}
function recipeEdit(id){let old=id&&getRecipe(id),r=old||{title:"",time:25,baseServings:2,tags:[],ingredients:[{name:"",qty:1,unit:"pièce"}],steps:[]};recipeEditorOriginal=old;
 openDialog(old?"Modifier la recette":"Créer ma recette",'<div class="fields"><label class="field">Nom de la recette<input name="title" required maxlength="150" value="'+h(r.title)+'" placeholder="Ex. Bowl de poulet"></label><div class="fields two"><label class="field">Durée (min)<input name="time" type="number" min="1" max="350" value="'+r.time+'" required></label><label class="field">Recette pour (personnes)<input name="baseServings" type="number" min="1" max="12" value="'+r.baseServings+'" required></label></div><div class="field">Types de recette<div class="picker-row">'+TAGS.map(t=>'<label><input type="checkbox" name="tag" value="'+h(t)+'" '+(r.tags.includes(t)?"checked":"")+'>'+h(t)+'</label>').join("")+'</div></div><div class="field">Ingrédients<div id="ingredient-editor">'+r.ingredients.map(ingredientEdit).join("")+'</div>'+ingredientDatalist()+button("Ajouter un ingrédient","add-ingredient","secondary small",{},"plus")+'</div><div id="editor-nutrition"></div><label class="field">Étapes (facultatif, une par ligne)<textarea name="steps" rows="6" placeholder="1. Préparer les légumes…">'+h(r.steps.join("\n"))+'</textarea></label></div>',button("Annuler","close-dialog")+submitBtn(),f=>{
 let ingredients=readRecipeIngredients();if(ingredients.some(i=>i.incompleteNutrition))return toast("Renseigne les quatre valeurs de l’étiquette ou laisse-les vides.",true);
 let steps=String(f.get("steps")).split("\n").map(x=>x.trim()).filter(Boolean),title=String(f.get("title")).trim();
 if(!ingredients.length||ingredients.some(i=>!i.name||i.qty<=0)||!title)return toast("Complète le nom et les ingrédients.",true);
 let next={id:old?.id||uid(),title,time:Number(f.get("time")),baseServings:Number(f.get("baseServings")),tags:f.getAll("tag"),ingredients,steps,...(old?.format?{format:old.format}:{}),...(old?.dishType?{dishType:old.dishType}:{}),source:old?.source||"personnel",...(old?.baseRecipeInfo?{baseRecipeInfo:old.baseRecipeInfo}:{})};state.custom=state.custom.filter(x=>x.id!==next.id);state.custom.push(next);state.savedIds=Array.from(new Set([...state.savedIds,next.id]));dismiss();page="recipes";recipeFilter="saved";recipeSearch="";recipeTag="";persist("Recette enregistrée.");if(ideaPendingSlot){planRecipeDialog(next.id,state.prefs.servings)}
 });updateEditorNutrition();
}
function planRecipeDialog(id,servings){let r=getRecipe(id);if(!r)return;openDialog("Planifier ce repas",'<div class="fields"><p><strong>'+h(r.title)+'</strong></p><label class="field">Jour<input type="date" name="date" required value="'+h(ideaPendingSlot?ideaPendingSlot.split("|")[0]:week===monday()?dateKey():week)+'"></label><label class="field">Repas<select name="kind">'+JOURNAL_KINDS.map(k=>'<option value="'+k+'" '+((ideaPendingSlot?ideaPendingSlot.split("|")[1]:ideaMeal)===k?"selected":"")+'>'+kindLabel(k)+'</option>').join("")+'</select></label><label class="field">Personnes<input type="number" min="1" max="12" required name="servings" value="'+servings+'"></label></div>',button("Annuler","close-dialog")+submitBtn("Planifier"),f=>{let s=slotKey(f.get("date"),f.get("kind")),n=Number(f.get("servings"));const set=()=>{rememberPlannedRecipe(id);ideaPendingSlot="";state.plans[s]={recipeId:id,servings:n,cooked:false};week=monday(f.get("date"));page="week";dismiss();persist("Repas planifié.")};if(state.plans[s])confirmDialog("Remplacer le repas ?","Un repas existe déjà pour ce créneau.",set,"Remplacer");else set()})}
function chooseSlot(id,showCatalogue=false){
 let p=state.plans[id],servings=p?.servings||state.prefs.servings,stock=reservedStock(id),kind=id.split("|")[1],soon=soonItems().filter(x=>usableOn(x,effectiveDay(id.split("|")[0])));
 let pool=(showCatalogue?allRecipes().filter(allowed):savedRecipes()).filter(r=>kind==="breakfast"||!r.tags.includes("Dessert")).sort((a,b)=>priorityRank(b,servings,soon)-priorityRank(a,servings,soon)||Number(recipeTypeMatch(b,kind))-Number(recipeTypeMatch(a,kind))||matching(b,servings,stock).ratio-matching(a,servings,stock).ratio||a.title.localeCompare(b.title,"fr"));
 openDialog("Choisir mon repas",'<div class="filters">'+button("Mon carnet","choose-slot","secondary small",{slot:id})+button("Catalogue","choose-catalogue","secondary small",{slot:id})+'</div><div class="choice-list">'+pool.map(r=>{let m=matching(r,servings,stock);return '<button type="button" data-action="select-slot" data-slot="'+h(id)+'" data-id="'+h(r.id)+'" data-servings="'+servings+'"><span><strong>'+h(r.title)+'</strong><small>'+r.time+' min · '+(m.ready?"Ingrédients disponibles":m.missing.length+" manquant(s)")+'</small>'+(expiryMatches(r,servings,soon).length?'<small class="expiry-text">À utiliser : '+h(expiryNames(expiryMatches(r,servings,soon)))+'</small>':"")+'</span>'+icon("plus")+'</button>'}).join("")+(pool.length?"":'<p class="muted">Ton carnet ne contient pas encore de plat salé. Tu peux écrire une recette, découvrir le catalogue ou imaginer un plat dans l’Atelier.</p>')+'</div><div class="fields space-top">'+button("Imaginer selon mes goûts","atelier-start","gold",{mode:"taste",slot:id},"spark")+button("Imaginer avec mon stock","atelier-start","secondary",{mode:"stock",slot:id},"fridge")+button("Écrire une recette","write-for-slot","secondary",{slot:id},"edit")+'</div>',button("Fermer","close-dialog"))
}
function moveSlot(id){
 let p=state.plans[id];if(!p||p.cooked)return;
 let [day,kind]=id.split("|"),priority=plannedExpiryPriorities().get(id),suggested=priority?.late?dateKey():day;
 openDialog("Déplacer ce repas",'<div class="fields"><p><strong>'+h(recipeTitle(p.recipeId))+'</strong></p>'+(priority?.late?'<p class="expiry-text">À avancer au plus tard le '+h(shortDay(priority.earliest))+'.</p>':"")+'<label class="field">Nouveau jour<input type="date" name="date" required min="'+dateKey()+'" value="'+h(effectiveDay(suggested))+'"></label><label class="field">Repas<select name="kind">'+JOURNAL_KINDS.map(k=>'<option value="'+k+'" '+(kind===k?"selected":"")+'>'+kindLabel(k)+'</option>').join("")+'</select></label></div>',button("Annuler","close-dialog")+submitBtn("Déplacer"),f=>{
  let dest=slotKey(f.get("date"),f.get("kind"));if(dest===id){dismiss();return}
  let other=state.plans[dest];if(other?.cooked){toast("Ce repas est déjà cuisiné. Choisis un autre créneau.",true);return}if(other&&day<dateKey()){toast("Choisis un créneau libre pour ne pas déplacer un autre repas dans le passé.",true);return}
  const move=()=>{state.plans[dest]=p;if(other)state.plans[id]=other;else delete state.plans[id];week=monday(f.get("date"));dismiss();persist(other?"Les deux repas ont été échangés.":"Repas déplacé.")};
  if(other)confirmDialog("Échanger les deux repas ?","Ce créneau contient déjà "+recipeTitle(other.recipeId)+". Il sera déplacé à l’ancien créneau, sans perdre aucun repas.",move,"Échanger");else move();
 });
}
function consume(r,servings){storeShopping(false);let missing=0;for(let i of r.ingredients){if(staple(i))continue;let remain=adjust(i,r,servings)*factor(i.unit);let candidates=state.pantry.filter(p=>stockKey(p.name,p.unit)===stockKey(i.name,i.unit)&&usableOn(p)).sort((a,b)=>(a.expiry||"9999").localeCompare(b.expiry||"9999"));for(let p of candidates){let base=p.qty*factor(p.unit),take=Math.min(base,remain);p.qty=num((base-take)/factor(p.unit));remain-=take;if(remain<1e-6)break}if(remain>1e-6)missing++}state.pantry=state.pantry.filter(p=>p.qty>0);return missing}
function handleAction(b){const a=b.dataset.action,d=b.dataset,id=d.id,s=d.slot,mode=d.mode;
 switch(a){
 case "nav":setPage(d.page);break;
 case "home-favorites":recipeFilter="favorite";recipeSearch="";recipeTag="";setPage("recipes");break;
 case "home-discover":recipeFilter="all";recipeSearch="";recipeTag="";setPage("recipes");break;
 case "home-planning":week=monday(homeDate);setPage("week");break;
 case "journal-today":homeDate=dateKey();render();break;
 case "journal-date":if(validExpiry(d.date)&&d.date<=dateKey()){homeDate=d.date;render()}break;
 case "journal-week-prev":homeDate=addDays(homeDate,-7);render();break;
 case "journal-week-next":{let next=addDays(homeDate,7);homeDate=next>dateKey()?dateKey():next;render();break}
 case "journal-add":journalChoose(s||journalSlot());break;
 case "journal-choose-filter":journalChoose(journalPickerSlot,mode||"saved",journalPickerQuery);break;
 case "journal-recipe":journalRecipeDialog(getRecipe(id),s||journalSlot(dateKey(),defaultJournalKind()));break;
 case "journal-from-plan":{let p=state.plans[s],r=p&&getRecipe(p.recipeId);if(r)journalRecipeDialog(r,s,null,true);break}
 case "journal-manual":journalManualDialog(s||journalSlot());break;
 case "journal-adapt":journalAdapt(s,getRecipe(id)||journalFormRecipe);break;
 case "journal-view":journalView(id);break;
 case "journal-edit":{let e=journalEntry(id);if(e){if(e.source==="manual")journalManualDialog(journalSlot(e.date,e.kind),e);else journalRecipeDialog(e.recipe,journalSlot(e.date,e.kind),e)}break}
 case "journal-save":{let e=journalEntry(id);if(e&&journalSaveSnapshot(e)){persist("Recette enregistrée dans ton carnet.");if($("#dialog").open)journalView(id)}else toast("Cette recette est déjà dans ton carnet.");break}
 case "journal-delete":{let e=journalEntry(id);if(e)confirmDialog("Supprimer cette entrée ?","Ce repas disparaîtra du journal et de la semaine. Les recettes prévues, le carnet et le stock restent inchangés.",()=>{state.journal=state.journal.filter(x=>x.id!==id);dismiss();persist("Entrée retirée.")},"Supprimer");break}
 case "expiry-details":expiryDetails();break;
 case "expiry-stock":dismiss();pantrySearch="";setPage("pantry");break;
 case "expiry-ideas":dismiss();ideaWant="";ideaStart("stock");buildIdeas();break;
 case "move-slot":moveSlot(s);break;
 case "prev-week":week=addDays(week,-7);render();break;case "next-week":week=addDays(week,7);render();break;case "current-week":week=monday();render();break;
 case "show-all-meals":state.prefs.mealKinds=[...JOURNAL_KINDS];persist("Les trois repas sont affichés.");break;
 case "clear-week":confirmDialog("Vider les repas prévus ?","Retire uniquement les recettes prévues et non cuisinées. Les repas notés dans ton journal restent visibles dans la semaine.",()=>{for(const slot of weekSlots())if(state.plans[slot.id]&&!state.plans[slot.id].cooked)delete state.plans[slot.id];persist("Repas prévus retirés.")},"Vider");break;
 case "open-notebook":recipeFilter="saved";recipeTag="";recipeSearch="";setPage("recipes");break;
 case "atelier-start":dismiss();ideaStart(mode||"taste",d.slot||"");break;
 case "idea-mode":ideaMode=mode;ideaResults=[];ideaMessage="";ideaInterpretation=null;render();break;
 case "start-variant":startVariant(id);break;
 case "save-idea":saveIdea(id);break;
 case "save-idea-detail":saveIdea(id);recipeDialog(id,Number(d.servings));break;
 case "toggle-notebook":toggleNotebook(id);break;
 case "toggle-notebook-detail":toggleNotebook(id);recipeDialog(id,Number(d.servings));break;
 case "write-for-slot":ideaPendingSlot=s;recipeEdit();break;
 case "add-item":case "edit-item":itemDialog(mode,id);break;
 case "delete-item":{let list=mode==="shopping"?state.shopping:state.pantry;let item=list.find(x=>x.id===id);if(item)confirmDialog("Supprimer "+item.name+" ?","Cet article sera retiré de ta liste.",()=>{if(mode==="shopping")state.shopping=state.shopping.filter(x=>x.id!==id);else state.pantry=state.pantry.filter(x=>x.id!==id);persist("Article supprimé.")},"Supprimer");break}
 case "store-shopping":storeShopping();break;
 case "recipe-filter":recipeFilter=d.filter;render();break;case "recipes-ready":recipeFilter="ready";recipeTag="";recipeSearch="";setPage("recipes");break;
 case "favorite":case "favorite-detail":if(!allRecipes().some(r=>r.id===id))storeDraft(id);state.favorites=state.favorites.includes(id)?state.favorites.filter(x=>x!==id):[...state.favorites,id];persist();if(a==="favorite-detail")recipeDialog(id,Number(d.servings));break;
 case "recipe-detail":recipeDialog(id,Number(d.servings)||state.prefs.servings);break;
 case "recipe-serving":recipeDialog(id,Number(d.servings)||state.prefs.servings);break;
 case "nutrition-scope":{let r=getRecipe(id);if(r&&["portion","total","cookie"].includes(d.scope)){nutritionScope=d.scope;$("#detail-nut").innerHTML=nutritionPanel(r,Number(d.servings),nutritionScope)}break}
 case "detail-section":{let e=$("#detail-"+d.section);if(e){$$(".detail-tabs .chip").forEach(x=>x.classList.toggle("active",x===b));e.scrollIntoView({behavior:window.matchMedia?.("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"})}break}
 case "new-recipe":if(page!=="atelier")ideaPendingSlot="";recipeEdit(id);break;case "edit-recipe":recipeEdit(id);break;
 case "delete-recipe":confirmDialog("Supprimer cette version ?","Une recette du catalogue retrouvera sa version initiale. Un repas associé à une recette créée de toutes pièces sera retiré du planning.",()=>{state.custom=state.custom.filter(x=>x.id!==id);state.savedIds=state.savedIds.filter(x=>x!==id);if(!allRecipes().some(x=>x.id===id)){state.plannedRecipes=state.plannedRecipes.filter(r=>r.id!==id);drafts.delete(id);state.favorites=state.favorites.filter(x=>x!==id);for(let k in state.plans)if(state.plans[k].recipeId===id)delete state.plans[k]}persist("Version supprimée.")},"Supprimer");break;
 case "quick-food-add":addQuickFoods();break;
 case "food-mode":foodMode(mode);break;
 case "food-search-pick":selectMealFood(id);break;
 case "food-unknown-search":foodMode("search",mealUnknown[Number(id)]||"");break;
 case "food-unknown-ignore":mealUnknown.splice(Number(id),1);renderFoodReview();break;
 case "add-ingredient":$("#ingredient-editor").insertAdjacentHTML("beforeend",ingredientEdit());updateEditorNutrition();break;
 case "remove-ingredient":if($$("#ingredient-editor .ingredient-edit").length>1)b.closest(".ingredient-edit").remove();else toast("Une recette doit contenir au moins un ingrédient.");updateEditorNutrition();break;
 case "plan-recipe":planRecipeDialog(id,Number(d.servings)||state.prefs.servings);break;
 case "choose-slot":chooseSlot(s);break;case "choose-catalogue":chooseSlot(s,true);break;case "select-slot":ideaPendingSlot="";state.plans[s]={recipeId:id,servings:Number(d.servings),cooked:false};dismiss();persist("Repas planifié.");break;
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
document.addEventListener("submit",event=>{if(event.target.id==="dialog-form"){event.preventDefault();if(event.target.reportValidity()&&dialogSubmit)dialogSubmit(new FormData(event.target))}else if(event.target.id==="idea-form"){event.preventDefault();let f=new FormData(event.target);ideaMeal=f.get("meal");ideaForm=f.get("format");ideaServings=Number(f.get("servings"));ideaTime=Number(f.get("time"));ideaWant=String(f.get("want")||"");ideaBaseId=String(f.get("base")||"");ideaPrepared=f.has("prepared");ideaStrict=f.has("strict");buildIdeas();}else if(event.target.id==="prefs-form"){event.preventDefault();let f=new FormData(event.target),mealKinds=f.getAll("mealKind");if(!mealKinds.length)return toast("Choisis au moins un repas à planifier.",true);state.prefs={servings:Number(f.get("servings")),maxTime:Number(f.get("maxTime")),mealKinds,likes:f.getAll("like"),avoid:String(f.get("avoid")).split(/[,;\n]/).map(s=>s.trim()).filter(Boolean),staples:f.has("staples"),lunchTypes:f.getAll("lunchType"),dinnerTypes:f.getAll("dinnerType"),favoriteIngredients:String(f.get("favoriteIngredients")||"").split(/[,;\n]/).map(s=>s.trim()).filter(Boolean)};ideaServings=state.prefs.servings;ideaTime=state.prefs.maxTime;persist("Préférences enregistrées.")}});
document.addEventListener("change",event=>{let t=event.target;if(t.id==="journal-history-date"&&validExpiry(t.value)&&t.value<=dateKey()){homeDate=t.value;render();return}if($("#journal-recipe-preview")&&t.closest("#dialog-form"))journalRecipePreview();if($("#editor-nutrition")&&t.closest("#dialog-form"))updateEditorNutrition();if(t.dataset.shopCheck){let i=state.shopping.find(x=>x.id===t.dataset.shopCheck);if(i){i.checked=t.checked;persist()}}else if(t.id==="recipe-tag"){recipeTag=t.value;render()}else if(t.id==="idea-meal"){ideaMeal=t.value;ideaForm="";ideaResults=[];ideaMessage="";ideaInterpretation=null;render();let advanced=$(".idea-refinements");if(advanced)advanced.open=true}});
document.addEventListener("input",event=>{let id=event.target.id;if(id==="food-search-input"){renderFoodSearch();return}let row=event.target.closest(".ingredient-edit");if(row&&["ing_name","ing_qty","ing_unit","ing_grams"].includes(event.target.name)){row.dataset.estimated="0";row.dataset.estimateNote="";if(event.target.name==="ing_name"&&row.dataset.ciqualCode){row.dataset.ciqualCode="";for(let i=0;i<4;i++)$('[name="ing_macro'+i+'"]',row).value=""}}if(id==="journal-recipe-search"){journalPickerQuery=event.target.value;$("#journal-recipe-list").innerHTML=journalFilterList();return}if($("#journal-recipe-preview")&&event.target.closest("#dialog-form"))journalRecipePreview();if($("#editor-nutrition")&&event.target.closest("#dialog-form"))updateEditorNutrition();if(event.target.closest("#idea-form")){let t=event.target;if(t.name==="want")ideaWant=t.value;if(t.name==="servings")ideaServings=Number(t.value)||state.prefs.servings;if(t.name==="time")ideaTime=Number(t.value)||state.prefs.maxTime;if(t.name==="format")ideaForm=t.value;if(t.name==="strict")ideaStrict=t.checked;if(t.name==="prepared")ideaPrepared=t.checked;if(t.name==="base")ideaBaseId=t.value;}if(!["shopping-search","pantry-search","recipe-search"].includes(id))return;let v=event.target.value,pos=event.target.selectionStart;if(id==="shopping-search")shoppingSearch=v;else if(id==="pantry-search")pantrySearch=v;else recipeSearch=v;render();let input=$("#"+id);input?.focus();try{input.setSelectionRange(pos,pos)}catch{}});
$("#restore").addEventListener("change",async e=>{let file=e.target.files[0];e.target.value="";if(!file)return;try{if(file.size>15*1024*1024)throw Error("Fichier trop volumineux.");let parsed=JSON.parse(await file.text());if(!validState(parsed))throw Error("Cette sauvegarde n’est pas un fichier Chef valide.");confirmDialog("Restaurer la sauvegarde ?","Les données Chef actuellement enregistrées seront remplacées.",()=>{state=upgradeState(parsed);persist("Sauvegarde restaurée.")},"Restaurer")}catch(err){toast(err.message||"Impossible de lire la sauvegarde.",true)}});
window.addEventListener("storage",e=>{if(e.key===KEY&&e.newValue){try{let parsed=JSON.parse(e.newValue);if(validState(parsed)){state=upgradeState(parsed);render()}}catch{}}});
if("serviceWorker" in navigator&&location.protocol.startsWith("http"))navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(e=>console.warn("Mode hors ligne indisponible",e));
let lastRenderDay=dateKey();
function refreshExpiryDay(){if(document.visibilityState==="hidden"||$("#dialog").open||document.activeElement?.matches("input,textarea,select")||lastRenderDay===dateKey())return;let wasCurrent=week===monday(lastRenderDay),wasToday=homeDate===lastRenderDay;lastRenderDay=dateKey();if(wasCurrent)week=monday();if(wasToday)homeDate=dateKey();render()}
document.addEventListener("visibilitychange",refreshExpiryDay);
window.addEventListener("focus",refreshExpiryDay);
setInterval(refreshExpiryDay,60000);
render();if(loadError)toast("Une sauvegarde locale n’a pas pu être lue. Importe une sauvegarde si tu en as une.",true);
