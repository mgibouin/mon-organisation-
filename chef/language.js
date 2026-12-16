/* Interprétation locale des envies. Les concepts (fromage, légumes...) ne sont
   jamais utilisés comme équivalences de stock : un ingrédient précis reste précis. */
(function(){
"use strict";
const norm=x=>String(x??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/œ/g,"oe").replace(/æ/g,"ae").replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
const packaging="(?:sachets?|paquets?|gourdes?|boites?|briques?|bouteilles?|pots?|barquettes?|conserves?|tubes?|bocaux?|rouleaux?)";
const prefix=new RegExp("^(?:(?:\\d+(?:[.,/]\\d+)?|un|une|demi|des)\\s+)?"+packaging+"\\s+(?:(?:de|du|des|d)\\s+)?");
const suffix=new RegExp("\\s+(?:en|dans un|dans une)\\s+"+packaging+"$");
const aliases={
 "mandarine":"clementine","mandarines":"clementine","clementines":"clementine","pompote":"pom potes","pompotes":"pom potes","pom pote":"pom potes","pomme pot":"pom potes","pommes pot":"pom potes","pommes pots":"pom potes","pomme pots":"pom potes","pom pot":"pom potes","pom pots":"pom potes","pomme pote":"pom potes","pommes potes":"pom potes","pomme potes":"pom potes",
 "compote":"compote de pomme","compotes":"compote de pomme","compote pomme":"compote de pomme","compote de pommes":"compote de pomme","compote en gourde":"compote a boire","gourde de compote":"compote a boire","gourdes de compote":"compote a boire","compotes a boire":"compote a boire","compote gourde":"compote a boire","chocolatine":"pain au chocolat","chocolatines":"pain au chocolat","pains au chocolat":"pain au chocolat",
 "blanc de poulet":"poulet","blancs de poulet":"poulet","filet de poulet":"poulet","filets de poulet":"poulet","poulet emince":"poulet",
 "oeufs":"oeuf","steak hache":"boeuf hache","steaks haches":"boeuf hache","viande hachee de boeuf":"boeuf hache","viande de boeuf hachee":"boeuf hache","boeuf moulu":"boeuf hache","hachis de boeuf":"boeuf hache","viandes hachees":"viande hachee","viande hache":"viande hachee","steak hache de boeuf":"boeuf hache","filet de dinde":"dinde","filets de dinde":"dinde","pates alimentaires":"pates","tortilla":"wrap","tortillas":"wrap","wraps":"wrap","tortilla de ble":"wrap","tortillas de ble":"wrap",
 "patates douces":"patate douce","pommes de terre":"pomme de terre","fromage de chevre":"chevre","chevre frais":"chevre","buche de chevre":"chevre","buches de chevre":"chevre",
 "creme":"creme fraiche","filet de saumon":"saumon","filets de saumon":"saumon","sucre":"sucre blanc","sucre en poudre":"sucre blanc","sucre roux":"cassonade",
 "tomates en boite":"tomates concassees","tomate concassee":"tomates concassees","tomates concassees en conserve":"tomates concassees",
 "poudre a lever":"levure chimique","baking powder":"levure chimique","levure en poudre chimique":"levure chimique",
 "gruyere rape":"gruyere","emmental rape":"emmental","comte rape":"comte","parmesan rape":"parmesan","mozzarella rapee":"mozzarella","fromages":"fromage","fromages rapes":"fromage rape","fromage a raper":"fromage rape","fromage a raclette":"raclette","fromage raclette":"raclette","fromage emmental":"emmental","fromage mozzarella":"mozzarella","fromage comte":"comte","fromage cheddar":"cheddar","fromage type feta":"feta","emmental en tranches":"emmental","comte en tranches":"comte",
 "tomates":"tomate","champignons":"champignon","courgettes":"courgette","carottes":"carotte","poivrons":"poivron","oignons":"oignon","poireaux":"poireau","avocats":"avocat","concombres":"concombre","lardons fumes":"lardons","gnocchis":"gnocchi","pepites de chocolat":"chocolat","chocolat en pepites":"chocolat"
};
const EXTRA=["Clémentine","Pom’Potes","Compote de pomme","Compote sans sucres ajoutés","Compote à boire","Croissant","Pain au chocolat","Brioche","Muesli","Muffin anglais","Viande hachée","Porc haché","Dinde hachée","Poulet haché","Veau haché","Agneau haché","Chorizo","Dinde","Bacon","Sauce tomate","Coulis de tomate","Purée de tomate","Pâte à lasagnes","Pains burger","Pain de mie","Pâte à tarte","Feuilles de brick","Semoule","Sauce barbecue","Crème liquide","Crème épaisse","Tomate séchée","Origan","Levure de boulanger","Haricots rouges","Haricots blancs","Lentilles","Pois chiches","Riz à risotto","Fromage","Fromage râpé","Comté","Gruyère","Cheddar","Raclette","Reblochon","Camembert","Brie","Burrata","Ricotta","Mascarpone","Gorgonzola","Roquefort","Bleu","Cantal","Tomme","Gouda","Edam","Saint-Môret","Philadelphia","Kiri","Boursin","Fromage blanc","Pâte à pizza","Pâte feuilletée","Levure boulangère","Levure sèche de boulanger","Vanille","Eau","Jambon cru","Jambon blanc","Pesto","Olives","Chocolat noir","Chocolat au lait"];
const cheeseKeys=new Set(["fromage","fromage rape","fromage frais","chevre","feta","mozzarella","parmesan","emmental","comte","gruyere","cheddar","raclette","reblochon","camembert","brie","burrata","ricotta","mascarpone","gorgonzola","roquefort","bleu","cantal","tomme","gouda","edam","saint moret","philadelphia","kiri","boursin","fromage blanc"]);
const groundKeys=new Set(["viande hachee","boeuf hache","porc hache","dinde hachee","poulet hache","veau hache","agneau hache"]);
const groups={
 "viande hachee":{label:"Viande hachée",test:k=>groundKeys.has(k)},
 "fromage":{label:"Fromage",test:k=>cheeseKeys.has(k)},
 "fromage rape":{label:"Fromage râpé",test:k=>["fromage rape","emmental","gruyere","comte","cheddar","parmesan","mozzarella","gouda","cantal"].includes(k)},
 "legumes":{label:"Légumes",test:k=>["tomate","tomates cerises","salade","concombre","patate douce","pomme de terre","courgette","carotte","poivron","champignon","epinards","brocoli","poireau","haricots verts","petits pois","oignon","oignon rouge"].includes(k)},
 "poisson":{label:"Poisson",test:k=>["saumon","thon","cabillaud"].includes(k)},
 "viande":{label:"Viande",test:k=>groundKeys.has(k)||["poulet","dinde","jambon","jambon blanc","jambon cru","lardons","chorizo","bacon"].includes(k)},
 "chocolat":{label:"Chocolat",test:k=>["chocolat","chocolat noir","chocolat au lait"].includes(k)}
};
const DISHES=[
 {id:"pizza",label:"Pizza",format:"four",words:["pizza","pizzas","piza","pizza maison","pizza fine"]},
 {id:"calzone",label:"Calzone",format:"four",words:["calzone","calzones","pizza fermee"]},
 {id:"tarte",label:"Tarte salée",format:"four",words:["tarte","tartes","tarte salee","tarte fine"]},
 {id:"quiche",label:"Quiche",format:"four",words:["quiche","quiches"]},
 {id:"chausson",label:"Chaussons",format:"four",words:["chausson","chaussons","empanada","empanadas"]},
 {id:"focaccia",label:"Focaccia",format:"four",words:["focaccia","focaccias"]},
 {id:"galette",label:"Galettes",format:"poelee",words:["galette","galettes","naan","naans","flatbread"]},
 {id:"crepe",label:"Crêpes",format:"poelee",words:["crepe","crepes"]},
 {id:"burger",label:"Burger",format:"tartine",words:["burger","burgers","hamburger","hamburgers"]},
 {id:"sandwich",label:"Sandwich",format:"tartine",words:["sandwich","sandwichs","sandwiches","panini","paninis"]},
 {id:"croque",label:"Croque",format:"tartine",words:["croque","croques","croque monsieur","croque messieurs"]},
 {id:"wrap",label:"Wraps",format:"wrap",words:["wrap","wraps","burrito","burritos"]},
 {id:"tacos",label:"Tacos",format:"wrap",words:["tacos","taco"]},
 {id:"pates",label:"Pâtes",format:"pates",words:["pates","pate alimentaire","spaghetti","spaghettis","tagliatelles","penne","fusilli"]},
 {id:"lasagne",label:"Lasagnes",format:"four",words:["lasagne","lasagnes"]},
 {id:"gratin",label:"Gratin",format:"four",words:["gratin","gratins"]},
 {id:"omelette",label:"Omelette",format:"omelette",words:["omelette","omelettes"]},
 {id:"salade",label:"Salade composée",format:"salade",words:["salade composee","salade","salades"]},
 {id:"bowl",label:"Bowl",format:"bowl",words:["bowl","bowls","poke bowl","poke"]},
 {id:"risotto",label:"Risotto",format:"poelee",words:["risotto","risottos"]},
 {id:"soupe",label:"Soupe",format:"soupe",words:["soupe","soupes","veloute","veloutes"]},
 {id:"poelee",label:"Poêlée",format:"poelee",words:["poelee","poelees","saute","sautes"]},
 {id:"curry",label:"Curry",format:"mijote",words:["curry","currys"]},
 {id:"brick",label:"Bricks",format:"four",words:["brick","bricks","brique","briques"]},
 {id:"tartine",label:"Tartines",format:"tartine",words:["tartine","tartines","toast","toasts"]},
 {id:"gnocchi",label:"Gnocchis",format:"pates",words:["gnocchi","gnocchis"]}
];
const dishEntries=DISHES.flatMap(d=>d.words.map(w=>({d,words:w.split(" ")}))).sort((a,b)=>b.words.length-a.words.length);
function stripped(name){let n=norm(name),clean=n.replace(prefix,"").replace(suffix,"").replace(/^(?:du|des|de la|de l) /,"").trim();if(explicitPack(name))clean=clean.replace(/\s+\d+\s*(?:g|kg|ml|l)$/,"");return clean||n}
function explicitPack(name){return prefix.test(norm(name))||suffix.test(norm(name))}
function ingredientKey(name,known=[]){
 let raw=norm(name),n=aliases[raw]||stripped(name);if(/^(?:boite|conserve)s? (?:de |d )?tomates?$/.test(raw))return "tomates en conserve";
 if(aliases[n])n=aliases[n];
 if(known.includes(n))return n;
 if(n.endsWith("s")&&known.includes(n.slice(0,-1)))return n.slice(0,-1);
 return n;
}
function asUnit(name,unit){return unit==="pièce"&&explicitPack(name)?"paquet":unit}
function concept(name,key){let k=key(name);return groups[k]?{id:"group:"+k,label:groups[k].label,group:k}:{id:"food:"+k,label:name,key:k}}
function hit(c,name,key){let k=key(name);return c.group?groups[c.group].test(k):c.key===k}
const stop=new Set("a au aux avec et ou de du des d la le les l un une mon ma mes ton ta tes ce cette ces je j ai envie veux voudrais voudrais bien faire cuisiner manger ce soir midi pour en quelque chose truc plat repas recette recettes base version variante autour sur dans plus peu genre rajouter mettre utiliser tres plutot style s il te plait me donne donner petit petite petits petites simple facile express rapide vite maison gourmand gourmande original originale chaud chaude froid froide bon bonne sympa stp besoin qui donne donnent soir aujourd hui soir pourrais voudrais".split(" "));
function phrase(s){return norm(s).replace(/^(?:ma|mon|mes|la|le|les|une|un) /,"")}
function seqAt(tokens,words,pos){return words.every((word,j)=>tokens[pos+j]===word)}
function distance(a,b){if(Math.abs(a.length-b.length)>1)return 2;if(a===b)return 0;let i=0,j=0,d=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue}if(++d>1)return d;if(a.length===b.length){if(a[i]===b[j+1]&&a[i+1]===b[j]){i+=2;j+=2}else{i++;j++}}else if(a.length>b.length)i++;else j++}return d+(i<a.length||j<b.length?1:0)}
function parse(text,recipes,foods,key){
 let tokens=norm(text).split(" ").filter(Boolean),taken=new Set(),bases=[],positive=[],negative=[],unknown=[],dishes=[],excludedDishes=[];
 let recs=recipes.flatMap(r=>{let words=phrase(r.title).split(" "),loose=words.filter(w=>!["a","de","du","des","d","la","le","les"].includes(w));return [{r,words},...(loose.length>=2&&loose.length!==words.length?[{r,words:loose}]:[])]}).filter(x=>!dishEntries.some(e=>e.words.join(" ")===x.words.join(" "))&&(x.words.length>1||!foods.some(f=>key(f)===key(x.r.title)))).sort((a,b)=>b.words.length-a.words.length);
 for(let i=0;i<tokens.length;i++){
  if(taken.has(i))continue;
  for(let rec of recs){if(seqAt(tokens,rec.words,i)&&rec.words.every((_,j)=>!taken.has(i+j))){rec.words.forEach((_,j)=>taken.add(i+j));if(!bases.some(x=>x.id===rec.r.id))bases.push(rec.r);break}}
 }
 const pairs=new Map();
 function add(term,label){let n=norm(term);if(!n)return;let c=concept(label,key);if(!pairs.has(n))pairs.set(n,c)}
 for(let f of [...foods,...EXTRA]){add(f,f);add(stripped(f),f);add(key(f),f)}
 for(let [a,k] of Object.entries(aliases)){let food=foods.find(f=>key(f)===k)||EXTRA.find(f=>key(f)===k)||k;add(a,food)}
 for(let k of Object.keys(groups)){add(k,groups[k].label)}
 const entries=[...pairs.entries()].map(([n,c])=>({n,c,words:n.split(" ")})).sort((a,b)=>b.words.length-a.words.length||b.n.length-a.n.length);
 let neg=false;
 function push(c){let pool=neg?negative:positive;if(!pool.some(x=>x.id===c.id))pool.push(c)}
 for(let i=0;i<tokens.length;i++){
  if(taken.has(i))continue;
  const word=tokens[i];if(word==="sans"||(word==="pas"&&tokens[i+1]==="de")){neg=true;continue}if(neg&&["avec","mais"].includes(word)){neg=false;continue}
  let exact=entries.find(e=>e.words.every((_,j)=>!taken.has(i+j))&&seqAt(tokens,e.words,i));
  let dish=dishEntries.find(e=>e.words.every((_,j)=>!taken.has(i+j))&&seqAt(tokens,e.words,i));
  if(dish&&(!exact||dish.words.length>exact.words.length||(dish.words.length===exact.words.length&&!dishes.length))){let pool=neg?excludedDishes:dishes;if(!pool.some(x=>x.id===dish.d.id))pool.push(dish.d);i+=dish.words.length-1;continue}
  if(exact){push(exact.c);i+=exact.words.length-1;continue}
  if(stop.has(word)||/^\d+$/.test(word)||["sachet","sachets","paquet","paquets","pot","pots","boite","boites","g","kg","ml","l"].includes(word))continue;
  // Spelling tolerance is ONLY for wishes. A typo cannot silently mark a
  // different food available in inventory; ambiguous approximations are ignored.
  let fuzzy=word.length>=5?entries.filter(e=>e.words.length===1&&e.n.length>=5&&distance(word,e.n)===1):[];
  let unique=[...new Map(fuzzy.map(e=>[e.c.id,e.c])).values()];
  if(unique.length===1)push(unique[0]);else unknown.push(word);
 }
 return {bases,positive,negative,dishes,excludedDishes,unknown:[...new Set(unknown)]};
}
function isDough(r){let t=phrase(r.title);return t==="pate"||/\bpate (?:a tout faire|tout faire|maison|a pizza|a tarte|brisee|feuilletee|a pain|a naan|a chaussons|a galettes|a wrap|a wraps|a focaccia|express|universelle|polyvalente)\b/.test(t)}
function fingerprint(x){let h=2166136261;for(let c of x){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return (h>>>0).toString(36)}
function variants(base,wanted,available,{prepare=true,key,cat,servings=2}={}){
 let dough=isDough(base),sweet=base.tags.includes("Dessert")&&!dough;
 const actual=[...available.map(p=>p.name),"Emmental","Mozzarella","Chèvre","Feta","Comté","Parmesan",...EXTRA,"Tomate","Champignon","Épinards","Jambon","Poulet","Courgette","Chocolat","Miel","Basilic"];
 const named=[...new Map(actual.map(n=>[key(n),n])).values()];
 const stocked=n=>available.some(p=>key(p.name)===key(n));
 function quant(name){
  let k=key(name),category=cat(name);
  if(cheeseKeys.has(k))return {name,qty:90,unit:"g"};
  if(["tomate","courgette","poivron","oignon","oignon rouge","avocat","pomme","poire","citron","poireau","carotte"].includes(k))return {name,qty:k==="oignon"||k==="oignon rouge"?0.5:1,unit:"pièce"};
  if(["basilic","persil","coriandre"].includes(k))return {name,qty:8,unit:"g"};
  if(k==="miel")return {name,qty:1,unit:"c. à s."};
  if(k==="oeuf")return {name,qty:2,unit:"pièce"};
  if(["chocolat","chocolat noir","chocolat au lait"].includes(k))return {name,qty:60,unit:"g"};
  if(k==="poulet"||k==="boeuf hache"||k==="saumon"||k==="cabillaud")return {name,qty:200,unit:"g"};
  if(k==="jambon"||k==="jambon blanc"||k==="jambon cru"||k==="lardons"||k==="thon")return {name,qty:100,unit:"g"};
  if(category==="Fruits et légumes")return {name,qty:120,unit:"g"};
  // An unknown food must not receive invented quantities or cooking directions.
  return null;
 }
 function compatible(n){let k=key(n);if(sweet)return ["chocolat","chocolat noir","chocolat au lait","miel","pomme","poire","ricotta","mascarpone","fromage frais","fromage blanc"].includes(k);
   return !["chocolat","chocolat noir","chocolat au lait"].includes(k)&&!!quant(n)}
 const existing=prepare?base.ingredients:[];
 let choices=wanted.map(c=>named.filter(n=>hit(c,n,key)&&compatible(n)&&(key(n)!=="fromage"||stocked(n))).sort((a,b)=>Number(stocked(b))-Number(stocked(a))).slice(0,6)).filter((ch,j)=>ch.length||!base.ingredients.some(i=>hit(wanted[j],i.name,key)));
 if(choices.some(x=>!x.length))return [];
 if(!choices.length)choices=[named.filter(n=>compatible(n)&&!base.ingredients.some(i=>key(i.name)===key(n))&& (sweet?["chocolat","pomme","poire","miel"].includes(key(n)):cheeseKeys.has(key(n))||["tomate","champignon","epinards","jambon"].includes(key(n)))).sort((a,b)=>Number(stocked(b))-Number(stocked(a))).slice(0,6)];
 let mixes=[[]];for(let ch of choices){mixes=mixes.flatMap(m=>ch.map(n=>[...m,n])).slice(0,80)}
 const methods=dough?[
  {label:"Galettes garnies",mins:12,desc:"Diviser la pâte en galettes fines. Si la pâte est déjà cuite, utiliser les galettes telles quelles. Répartir la garniture et cuire ou réchauffer suivant la méthode habituelle de ta pâte, jusqu’à cuisson complète."},
  {label:"Petits chaussons",mins:18,desc:"Si la pâte est encore crue, former des disques, déposer la garniture refroidie au centre, replier et bien souder les bords. Cuire selon la méthode de ta pâte jusqu’à ce qu’elle soit cuite à cœur. Si elle est déjà cuite, servir en sandwichs garnis."},
  {label:"Tarte fine",mins:20,desc:"Étaler la pâte si elle est crue, puis la garnir sans la détremper. Cuire selon les indications de ta recette de pâte jusqu’à cuisson complète. Si la base est déjà cuite, la garnir et la réchauffer brièvement."},
  {label:"Roulés garnis",mins:15,desc:"Étaler la pâte, répartir la garniture en couche fine, rouler et couper en portions. Cuire selon la méthode adaptée à ta recette de pâte. Si elle est déjà cuite, rouler les galettes souples ou servir la garniture par-dessus."}
 ]:sweet?[
  {label:"Version gourmande",mins:10,desc:"Terminer le dessert avec la garniture préparée avant de servir."}
 ]:[
  {label:"Version garnie",mins:10,desc:"Ajouter la garniture préparée au plat de base et servir."},
  {label:"Version gratinée",mins:12,desc:"Si le plat se prête au four, répartir la garniture sur le dessus et gratiner quelques minutes sous surveillance. Sinon, réchauffer doucement le plat avec la garniture."}
 ];
 let results=[];for(let names of mixes){
  let additions=[...new Map(names.map(n=>[key(n),quant(n)])).values()].filter(Boolean);
  if(!additions.length)continue;
  const garnish=additions.map(i=>i.name.toLowerCase()).join(" & ");
  for(let m of methods){
   if(!dough&&m.label==="Version gratinée"&&!additions.some(i=>cheeseKeys.has(key(i.name))))continue;
   let ingredients=existing.map(i=>({...i,qty:Math.round(i.qty*servings/base.baseServings*1000)/1000}));
   for(let i of additions){let amount=Math.round(i.qty*servings/2*1000)/1000,old=ingredients.find(x=>key(x.name)===key(i.name)&&x.unit===i.unit);if(old)old.qty+=amount;else ingredients.push({...i,qty:amount})}
   let start=prepare?(dough?"Préparer « "+base.title+" » avec les étapes de ta recette de base jusqu’au façonnage (voir ci-dessous). Ne pas cuire la pâte avant de la garnir, si ta recette le permet.":"Préparer « "+base.title+" » selon ta recette de base (voir ci-dessous)."):"Utiliser une portion déjà préparée de « "+base.title+" » pour "+servings+" personne(s). La base n’est pas à racheter.";
   const prep=additions.map(i=>{let k=key(i.name),n=i.name.toLowerCase();
    if(cheeseKeys.has(k))return "Préparer le "+n+" : trancher, râper ou émietter selon sa texture.";
    if(["poulet","boeuf hache","saumon","cabillaud","lardons","oeuf"].includes(k))return "Préparer "+n+" et le cuire complètement avant de garnir.";
    if(["jambon","jambon blanc","jambon cru","thon"].includes(k))return "Découper ou égoutter "+n+".";
    if(["tomate","avocat","pomme","poire","citron","basilic","persil","coriandre"].includes(k))return "Laver et découper "+n+" si nécessaire.";
    if(cat(i.name)==="Fruits et légumes")return "Laver et découper "+n+", puis le faire revenir jusqu’à tendreté si nécessaire.";
    return "Préparer "+n+" pour la garniture."});
   let title=dough?m.label+" · "+garnish:base.title+" · "+m.label.toLowerCase()+" avec "+garnish;
   const previous=base.baseRecipeInfo;const source={id:base.id,title:base.title,steps:[...base.steps,...(previous&&Array.isArray(previous.steps)?["Étapes de la base précédente (« "+previous.title+" ») :",...previous.steps]:[])],ingredients:[...base.ingredients,...(previous?.prepared&&Array.isArray(previous.ingredients)?previous.ingredients:[])].map(i=>({...i})),prepared:!prepare};
   const tags=[...new Set([...(dough?[]:base.tags),...(dough&&m.label==="Tarte fine"?["Au four"]:[]),"Rapide"].filter(t=>t!=="Rapide"||m.mins+(prepare?base.time:0)<=25))];
   let time=m.mins+(prepare?base.time:0);
   results.push({id:"variante-"+fingerprint(JSON.stringify([base.id,source.steps,ingredients,m.label,prepare])),title,time,baseServings:servings,ingredients,steps:[start,...prep,m.desc],tags,format:dough?"four":base.format,source:"variante",baseRecipeInfo:source});
  }
 }
 return results;
}
window.CHEF_LANGUAGE={norm,aliases,ingredientKey,explicitPack,asUnit,EXTRA,concept,hit,parse,isDough,variants,DISHES,isCheese:k=>cheeseKeys.has(k),isGround:k=>groundKeys.has(k)};
})();
