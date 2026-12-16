/* Chef: local food language interpreter. Deterministic, no external requests.
   Ciqual names, curated food aliases, recipe names, units & portion estimates.
   Unknown spans are reviewable; no fabricated nutrition values. */
(function(){
"use strict";
const N=window.CHEF_NUTRITION,L=window.CHEF_LANGUAGE, norm=L.norm;
const lex=new Map(), firstIndex=new Map(), searchIndex=[];
const simpleWords="j je ai avais avais mange mangé mangee pris prepare préparé fait fais faisais pose posé mis mets rajoute rajouté ajoute ajouté ajoutee etale étalé coupe coupé coupees cuit cuis cuire cuit cuits cuite cuites mis melange mélangé garni garnie garnais recouvert recouvre tartine tartiné assaisonne assaisonné ensuite puis avec et de du des d la le les l a au aux sur dans un une en tres très peu bien juste environ approximativement genre aussi egalement hier soir midi matin repas petit dej petit dejeuner dessert entree pour moi mon ma mes notre notre assiette dessus dessous avant apres après qui que qu ca ça etait était ai jai j ai c est donc voila voilà j ai mangé j ai mis fait maison maison comme base garniture reste restes au four poele poêle par personne total enfin en fait il y avait y avait".split(/\s+/);
const stop=new Set([...simpleWords.map(norm),"mais","sans","pas","seulement","alors","environ","cuisine","cuisiné","composer","composee","consomme","consommees","normalement","vraiment"]);
const countWords={un:1,une:1,deux:2,trois:3,quatre:4,cinq:5,six:6,sept:7,huit:8,neuf:9,dix:10,onze:11,douze:12,quinze:15,vingt:20,vingtcinq:25,trente:30,quarante:40,cinquante:50,cent:100,demi:.5,demie:.5,moitie:.5};
const articles=new Set(["de","du","des","d","la","le","les","l","ma","mon","mes","une","un"]);
const units={"g":"g","gr":"g","gramme":"g","grammes":"g","kg":"kg","kilo":"kg","kilos":"kg","kilogrammes":"kg","ml":"ml","millilitres":"ml","cl":"cl","centilitres":"cl","l":"l","litres":"l","pièce":"pièce","piece":"pièce","pieces":"pièce","sachet":"paquet","sachets":"paquet","paquet":"paquet","paquets":"paquet","gourde":"paquet","gourdes":"paquet","pot":"paquet","pots":"paquet","botte":"botte","bottes":"botte","cuillere a soupe":"c. à s.","cuilleres a soupe":"c. à s.","cuillere a cafe":"c. à c.","cuilleres a cafe":"c. à c.","c a s":"c. à s.","c a c":"c. à c."};
const measures={poignee:"handful",poignees:"handful",rondelle:"slice-round",rondelles:"slice-round",tranche:"slice",tranches:"slice",lamelle:"slice-round",lamelles:"slice-round",morceau:"piece",morceaux:"piece",bout:"piece",bouts:"piece",pincee:"pinch",pincees:"pinch",filet:"drizzle",filets:"drizzle",noisette:"knob",noisettes:"knob",goutte:"drop",gouttes:"drop",verre:"glass",verres:"glass",bol:"bowl",bols:"bowl",tasse:"cup",tasses:"cup",portion:"portion",portions:"portion",part:"portion",parts:"portion",dose:"portion",doses:"portion",cuillere:"spoon",cuilleres:"spoon"};
const dishHeads=new Set(["pizza","salade","wrap","bowl","sandwich","omelette","tarte","quiche","pates","plat","burger","gratin","croque","tacos","lasagnes","soupe"]);
const defaults={"fromage rape":30,fromage:25,chevre:20,feta:30,mozzarella:60,emmental:25,comte:25,gruyere:25,cheddar:25,parmesan:15,beurre:10,"creme fraiche":30,"creme liquide":30,"creme epaisse":30,"creme fraiche legere":30,"sauce tomate":50,"coulis de tomate":50,"huile d olive":5,huile:5,sel:1,poivre:.5,"flocons d avoine":40,muesli:40,amande:25,noix:25,noisette:25,"beurre de cacahuete":15,"chocolat noir":15,chocolat:15,epinards:70,"haricots verts":150,riz:60,"riz cuit":150,pates:80,"pates cuites":150,quinoa:60,semoule:60,thon:100,"viande hachee":125,"boeuf hache":125};
function tokens(input){return String(input??"").replace(/\bcognette\b/gi,"poignée").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/œ/g,"oe").replace(/æ/g,"ae").match(/\d+(?:[.,]\d+)?(?:\/\d+)?|[a-z]+|[%+;,\n.!?]/g)||[]}
function foodDisplay(p){return p.method==="ciqual"?p.label:(N.labels[p.key]||p.label)}
function addTerm(term,p,rank=0){let t=norm(term);if(!t||t.length<2||t.split(" ").length>17)return;let prior=lex.get(t);if(!prior||rank>prior.rank)lex.set(t,{term:t,profile:p,rank})}
for(let key of Object.keys(N.data)){let p=N.recognize(key);if(!p)continue;searchIndex.push({profile:p,name:norm(foodDisplay(p)),terms:[key]});addTerm(key,p,100)}
for(let [term,key] of Object.entries({...L.aliases,...N.aliases})){let p=N.recognize(key);if(p)addTerm(term,p,105)}
for(let p of N.official){let name=norm(p.label);searchIndex.push({profile:p,name,terms:[name]});addTerm(name,p,80)}
// Short official descriptors are useful when they identify a single profile.
// If several variants exist, leave them to the selectable search results.
const short=new Map();
for(let p of N.official){let t=norm(p.label.split(",")[0].replace(/\(aliment moyen\)/i,""));if(t.length<3||t.split(" ").length>8)continue;if(!short.has(t))short.set(t,[]);short.get(t).push(p)}
for(let [t,profiles] of short){if(profiles.length===1)addTerm(t,profiles[0],60);else{let generic=profiles.filter(p=>/aliment moyen/i.test(p.label));if(generic.length===1)addTerm(t,generic[0],60)}}
for(let entry of lex.values()){
 let words=entry.term.split(" ");entry.words=words;
 if(!firstIndex.has(words[0]))firstIndex.set(words[0],[]);
 firstIndex.get(words[0]).push(entry)
}
for(let x of firstIndex.values())x.sort((a,b)=>b.words.length-a.words.length||b.rank-a.rank);
function variant(word){if(word.endsWith("s")||word.endsWith("x"))return [word,word.slice(0,-1)];return [word]}
function stem(w){return w.replace(/(?:ees|es|s|x)$/,"")}
function wordFits(a,b){return a===b||stem(a)===stem(b)||((a.length>=4&&b.length>=4)&&(a+"e"===b||b+"e"===a))}
function recipeNames(recipes){let out=[];for(let r of recipes||[]){if(!r?.id||!r.title||!Array.isArray(r.ingredients))continue;let words=norm(r.title).replace(/^(?:ma|mon|mes|la|le|les|une|un) /,"").split(" ");if(words.length&&words.join(" ").length>=3)out.push({words,recipe:r})}return out.sort((a,b)=>b.words.length-a.words.length)}
function matchAt(ts,i,rnames){
 let word=ts[i];if(!word||!/[a-z]/.test(word))return null;
 for(let r of rnames)if(r.words.every((w,j)=>ts[i+j]&&wordFits(ts[i+j],w)))return {length:r.words.length,recipe:r.recipe};
 let terms=variant(word).flatMap(w=>firstIndex.get(w)||[]),best=null;
 for(let e of terms){if(!e.words.every((w,j)=>ts[i+j]&&wordFits(ts[i+j],w)))continue;
  if(!best||e.words.length>best.length||e.words.length===best.length&&e.rank>best.rank)best={length:e.words.length,profile:e.profile,rank:e.rank};}
 if(best)return best;
 if(word.length>=5){
  let p=N.recognize(word);if(p?.method==="typo")return {length:1,profile:p,rank:20};
 }
 return null
}
function countAt(ts,i){
 let t=ts[i];if(!t)return null;let n=Object.prototype.hasOwnProperty.call(countWords,t)?countWords[t]:/^\d/.test(t)?Number(t.replace(",",".")):NaN;
 if(t.includes("/")){let a=t.split("/").map(Number);n=a[1]?a[0]/a[1]:NaN}
 if(n>0&&Number.isFinite(n))return {qty:n,end:i+1};
 return null
}
function unitAt(ts,i){for(let size of [3,1]){let term=ts.slice(i,i+size).join(" ");if(units[term])return {unit:units[term],end:i+size};if(size===1&&measures[term])return {measure:measures[term],end:i+1}}return null}
function qtyBefore(ts,i,used){
 // Look backwards only across a local quantity/article phrase, not across verbs,
 // punctuation, a prior recognised ingredient or any other content.
 let start=i,qty=null,unit=null,measure=null,idx=i-1;let consumed=[];
 while(idx>=0&&i-idx<=9&&!used.has(idx)){
  let t=ts[idx];if(articles.has(t)&&t!=="un"&&t!=="une"&&(t!=="l"||!countAt(ts,idx-1))){consumed.push(idx);idx--;continue}
  let found=null;
  for(let size of [3,1]){let from=idx-size+1;if(from<0||Array.from({length:size},(_,j)=>from+j).some(j=>used.has(j)))continue;let u=unitAt(ts,from);if(u&&u.end===idx+1){found={...u,from};break}}
  if(found&&!unit&&!measure){unit=found.unit||null;measure=found.measure||null;for(let j=found.from;j<=idx;j++)consumed.push(j);idx=found.from-1;continue}
  let c=countAt(ts,idx);if(c&&qty===null){qty=c.qty;consumed.push(idx);idx--;continue}
  if(t==="environ"||t==="peu"){consumed.push(idx);if(t==="peu"&&!measure)measure="drizzle";idx--;continue}
  break;
 }
 if(qty!==null||unit||measure){consumed.forEach(j=>used.add(j));start=idx+1}
 return {qty:qty??1,unit,measure,explicit:qty!==null||!!unit||!!measure,start}
}
function qtyAfter(ts,i,used,rnames){
 let c=countAt(ts,i);if(!c)return null;let u=unitAt(ts,c.end);if(!u?.unit||!["g","kg","ml","cl","l"].includes(u.unit))return null;let next=u.end;while(articles.has(ts[next]))next++;if(matchAt(ts,next,rnames))return null;for(let j=i;j<u.end;j++)used.add(j);return {qty:c.qty,unit:u.unit,measure:null,explicit:true,end:u.end}
}
function gramsFor(p,measure){
 let k=p.key,title=norm(p.label);
 let cheese=/fromage|chevre|emmental|comte|gruyere|cheddar|parmesan|mozzarella|feta|brie|camembert|raclette/.test(k+" "+title);
 if(measure==="handful")return cheese?30:/amande|noix|noisette|graines/.test(k+" "+title)?25:/salade|epinard/.test(k+" "+title)?30:30;
 if(measure==="slice-round")return cheese?15:/charcuterie|saucisson|chorizo/.test(k+" "+title)?8:15;
 if(measure==="slice")return cheese?20:/pain|brioche/.test(k+" "+title)?35:/jambon/.test(k+" "+title)?40:30;
 if(measure==="pinch")return 1;if(measure==="drizzle")return /huile|vinaigre/.test(k+" "+title)?5:15;if(measure==="knob")return 5;if(measure==="drop")return 1;
 if(measure==="glass")return 200;if(measure==="cup")return 150;if(measure==="bowl")return p.portion||200;if(measure==="spoon")return 15;
 return defaults[k]||p.portion||p.row[4]||null
}
function makeFood(p,q,source){
 let name=foodDisplay(p),qty=q.qty,unit=q.unit||"pièce",approx=false,note="";
 if(unit==="cl"){unit="ml";qty*=10}
 if(p.method==="ciqual"&&["ml","l"].includes(unit)){qty*=unit==="l"?1000:1;unit="g";approx=true;note="Volume converti en poids approximatif (1 ml ≈ 1 g)"}
 if(q.measure){let g=gramsFor(p,q.measure);if(g){qty*=g;unit="g";approx=true;note="Mesure usuelle estimée · "+g+" g par unité"}else{unit="pièce";note="Précise le poids";approx=true}}
 else if(!q.unit&&p.row[4]){approx=true;note=(q.explicit?"Poids par pièce estimé":"Quantité et poids supposés")+" · "+p.row[4]+" g par pièce"}
 else if(!q.unit&&!p.row[4]){let g=defaults[p.key]||p.portion;if(g){qty*=g;unit="g";approx=true;note="Portion estimée · "+g+" g à vérifier"}else{note="Poids proposé : 100 g, à ajuster";qty*=100;unit="g";approx=true}}
 else if(unit==="paquet"&&!p.row[6]&&p.row[4]){unit="pièce";approx=true;note="Poids du conditionnement estimé"}
 if(!q.explicit&&q.unit==null&&!note){approx=true;note="Quantité proposée, à vérifier"}
 // For an explicit spoon/volume with a dry profile, 15/5g are not universal.
 // Estimate a spoon only for foods with a known specific portion convention.
 if(["c. à s.","c. à c."].includes(unit)&&!p.row[5]){
  let s=/farine|sucre|flocon|fromage rape|miel|beurre/.test(p.key)?(unit==="c. à s."?10:4):null;
  if(s){qty*=s;unit="g";approx=true;note="Poids de cuillère estimé · "+s+" g par unité"}
 }
 return {name,qty:Math.round(qty*1000)/1000,unit,estimatedQuantity:approx,estimateNote:note, ...(p.method==="ciqual"?{nutrition:p.row.slice(0,4),ciqualCode:p.code}:{}),detected:source};
}
function search(query,limit=9){
 let q=norm(query);if(q.length<2)return [];
 let direct=N.recognize(q),list=new Map();
 if(direct)list.set(direct.key,{profile:direct,score:10000});
 let words=q.split(" ").filter(x=>!articles.has(x)),stems=words.map(stem);
 for(let e of searchIndex){
  let name=e.name,nts=name.split(" ").map(stem),score=0;
  if(name===q)score=1000;
  else if(name.startsWith(q+" "))score=800;
  else if(name.includes(q))score=650;
  else if(stems.every(w=>nts.some(t=>t===w||w.length>=4&&t.startsWith(w))))score=450;
  if(!score)continue;score+=(e.profile.method!=="ciqual"?50:0)-Math.min(name.length,200)/8;
  if(!list.has(e.profile.key)||list.get(e.profile.key).score<score)list.set(e.profile.key,{profile:e.profile,score})
 }
 let alias=lex.get(q)?.profile;if(alias&&!list.has(alias.key))list.set(alias.key,{profile:alias,score:900});
 return [...list.values()].sort((a,b)=>b.score-a.score).slice(0,limit).map(x=>x.profile)
}
function recipeIngredients(r,q){
 let factor=q.measure==="portion"?q.qty/r.baseServings:q.explicit&&q.qty<1?q.qty:q.explicit&&q.qty>=1?q.qty/r.baseServings:1/r.baseServings;
 let servings=factor*r.baseServings;let n=N.calculate(r,servings);
 return n.rows.map(i=>({name:i.name,qty:Math.round(i.qty*1000)/1000,unit:i.unit,...(i.gramsPerUnit?{gramsPerUnit:i.gramsPerUnit}:{}),...(i.nutrition?{nutrition:i.nutrition}:{}),estimatedQuantity:!q.explicit||!!i.estimatedQuantity,estimateNote:"Base du carnet · "+r.title,detected:r.title}))
}
function analyze(input,recipes=[]){
 let ts=tokens(input).slice(0,500),used=new Set(),rows=[],notes=[],unknown=[],rnames=recipeNames(recipes);
 for(let i=0;i<ts.length;i++){
  if(used.has(i))continue;
  // Skip the interior of a multiword unit (e.g. cuillère à soupe).
  if([1,2].some(back=>i>=back&&unitAt(ts,i-back)?.end>i))continue;
  let m=matchAt(ts,i,rnames);if(!m||(m.length===1&&stop.has(ts[i])&&!m.recipe))continue;
  // A dish introducing its ingredients is a title, not a second food.
  let previous=ts.slice(Math.max(0,i-5),i),next=ts.slice(i+m.length,i+m.length+5);
  if(!m.recipe&&dishHeads.has(ts[i])&&m.length===1&&(next.includes("avec")||next.includes("garnie")||next.includes("composee")||next.includes("base")||previous.some(t=>["fait","prepare","cuisine"].includes(t))&&ts.slice(i+1,i+15).includes("avec"))){used.add(i);continue}
  // Respect negated ingredients ("sans fromage", "pas de beurre").
  let neg=previous.slice(-5),boundary=Math.max(...["et","avec",",",";","mais","."].map(x=>neg.lastIndexOf(x)));neg=neg.slice(boundary+1);if(neg.includes("sans")||neg.includes("pas")&&neg.includes("de")){for(let j=i;j<i+m.length;j++)used.add(j);continue}
  let q=qtyBefore(ts,i,used);for(let j=i;j<i+m.length;j++)used.add(j);
  let postfix=!q.explicit?qtyAfter(ts,i+m.length,used,rnames):null;if(postfix)q=postfix;
  if(m.recipe){let rr=recipeIngredients(m.recipe,q);rows.push(...rr);notes.push("Recette du carnet : "+m.recipe.title+" développée en "+rr.length+" ingrédients. Vérifie la portion.");i+=m.length-1;continue}
  // Qualifiers like "5 %" after meat or "15 %" after cream: use a distinct curated profile.
  let percent=ts[i+m.length],pct=ts[i+m.length+1];
  if(/^\d+$/.test(percent||"")&&pct==="%"&&["boeuf hache","viande hachee","creme fraiche"].includes(m.profile.key)){
   let variant=N.recognize(m.profile.key+" "+percent);if(variant){m.profile=variant;used.add(i+m.length);used.add(i+m.length+1)}
  }
  let source=ts.slice(i,i+m.length).join(" ");rows.push(makeFood(m.profile,q,source));i+=m.length-1;
 }
 // Remaining meaningful fragments, not verb fragments, stay in the review box.
 let fragment=[];
 function flush(){let text=fragment.join(" ").trim();fragment=[];if(text&&/[a-z]/.test(text)&&text.length>2&&!unknown.includes(text))unknown.push(text)}
 for(let i=0;i<ts.length;i++){
  let t=ts[i];if(used.has(i)||stop.has(t)||articles.has(t)||Object.prototype.hasOwnProperty.call(countWords,t)||units[t]||measures[t]||dishHeads.has(t)||/^[\d%+;,\n.!?]/.test(t)){flush();continue}
  fragment.push(t)
 }
 flush();return {rows:rows.slice(0,60),unknown:unknown.slice(0,15),notes:[...new Set(notes)]}
}
window.CHEF_MEAL={analyze,search,makeFood,gramsFor};
})();
