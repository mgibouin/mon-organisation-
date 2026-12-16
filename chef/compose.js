/* Compositions guidées par le plat demandé et les ingrédients explicites.
   Les recettes sont construites à la demande ; aucune requête réseau. */
(function(){
"use strict";
const L=window.CHEF_LANGUAGE;
const I=(name,qty,unit)=>({name,qty,unit});
const doughIds=new Set(["pizza","calzone","tarte","quiche","chausson","focaccia","galette","crepe"]);
const meatKeys=new Set(["poulet","dinde","boeuf hache","porc hache","veau hache","agneau hache","dinde hachee","poulet hache","viande hachee","saumon","cabillaud","lardons","bacon","chorizo"]);
const cookedKeys=new Set(["jambon","jambon blanc","jambon cru","thon"]);
const cheeseDefaults=["Mozzarella","Emmental","Comté","Chèvre","Feta","Parmesan","Cheddar","Fromage frais"];
const common=["Bœuf haché","Poulet","Jambon","Thon","Saumon","Œuf","Tomate","Tomates cerises","Oignon","Champignon","Courgette","Poivron","Épinards","Patate douce","Pomme de terre","Salade","Avocat","Concombre","Carotte","Brocoli","Pois chiches","Haricots rouges","Maïs","Basilic","Origan","Ail","Sauce tomate","Crème fraîche","Pesto",...cheeseDefaults];
const CFG={
 pizza:{base:[I("Pâte à pizza",1,"pièce")],mins:25,styles:[["tomate",I("Sauce tomate",100,"g")],["blanche",I("Crème fraîche",80,"ml")],["tomate & champignons",I("Sauce tomate",100,"g"),I("Champignon",100,"g")],["tomate & herbes",I("Sauce tomate",100,"g"),I("Origan",1,"c. à c.")]],defaults:["Mozzarella"],method:"Étaler la pâte sur une plaque. Préchauffer le four à 210 °C (adapter à ta pâte). Répartir la sauce, la garniture puis le fromage. Enfourner environ 12 à 18 minutes, jusqu’à ce que la pâte soit cuite et les bords dorés. Servir chaud."},
 calzone:{base:[I("Pâte à pizza",1,"pièce")],mins:25,styles:[["tomate",I("Sauce tomate",90,"g")],["crémeuse",I("Crème fraîche",60,"ml")]],defaults:["Mozzarella"],method:"Étaler la pâte en deux disques. Répartir la garniture refroidie sur une moitié, rabattre et souder les bords. Préchauffer à 200 °C, cuire 15 à 22 minutes environ jusqu’à cuisson complète de la pâte."},
 tarte:{base:[I("Pâte brisée",1,"pièce")],mins:30,styles:[["fine",I("Moutarde",1,"c. à c.")],["crémeuse",I("Crème fraîche",80,"ml")],["tomate",I("Sauce tomate",90,"g")]],defaults:["Chèvre","Tomate"],method:"Étaler la pâte dans un moule ou sur une plaque, la piquer. Garnir en laissant les bords libres, puis enfourner à 190 °C environ 20 à 25 minutes, en adaptant à la pâte jusqu’à cuisson complète."},
 quiche:{base:[I("Pâte brisée",1,"pièce"),I("Œuf",3,"pièce"),I("Crème fraîche",150,"ml")],mins:35,styles:[["classique"],["aux herbes",I("Persil",5,"g")]],defaults:["Emmental","Jambon"],method:"Étaler la pâte dans un moule, la piquer. Battre les œufs avec la crème, répartir la garniture précuite et verser l’appareil. Enfourner à 180 °C environ 25 à 35 minutes, jusqu’à ce que l’appareil soit bien pris et la pâte cuite."},
 chausson:{base:[I("Pâte brisée",1,"pièce")],mins:27,styles:[["dorés"],["tomate",I("Sauce tomate",60,"g")]],defaults:["Emmental"],method:"Former des disques de pâte. Déposer la garniture refroidie au centre, replier et souder soigneusement. Cuire au four à 190 °C jusqu’à ce que les chaussons soient dorés et la pâte complètement cuite."},
 focaccia:{base:[I("Pâte à pizza",1,"pièce")],mins:25,styles:[["aux herbes",I("Huile d’olive",1,"c. à s."),I("Origan",1,"c. à c.")],["moelleuse",I("Huile d’olive",1,"c. à s.")]],defaults:["Tomate","Mozzarella"],method:"Étaler la pâte assez épaisse sur une plaque huilée. Former de petits creux, ajouter la garniture et un filet d’huile. Enfourner à 200 °C jusqu’à cuisson de la pâte, en adaptant à son épaisseur."},
 galette:{base:[I("Wrap",4,"pièce")],mins:18,styles:[["fondante"],["fraîche",I("Fromage frais",50,"g")]],defaults:["Emmental"],method:"Former des galettes fines si la pâte est crue et les cuire à la poêle selon ta recette de pâte. Garnir, replier si possible et réchauffer jusqu’à ce que la garniture soit chaude."},
 crepe:{base:[I("Farine",100,"g"),I("Lait",250,"ml"),I("Œuf",2,"pièce")],mins:22,styles:[["garnies"],["jambon",I("Jambon",80,"g")]],defaults:["Emmental"],method:"Si tu prépares la pâte à crêpes, fouetter farine, œufs et lait. Cuire des crêpes fines sur les deux faces. Garnir les crêpes cuites, replier et réchauffer à feu doux."},
 burger:{base:[I("Pains burger",2,"pièce")],mins:20,styles:[["classique",I("Salade",40,"g"),I("Tomate",1,"pièce")],["crémeux",I("Fromage frais",40,"g")],["aux oignons",I("Oignon",0.5,"pièce")]],defaults:["Bœuf haché","Cheddar"],method:"Faire griller légèrement les pains. Si la viande est hachée, former des steaks et les cuire complètement à cœur. Monter les burgers avec la garniture et servir aussitôt."},
 sandwich:{base:[I("Pain",180,"g")],mins:15,styles:[["frais",I("Salade",40,"g")],["grillé"],["crémeux",I("Fromage frais",40,"g")]],defaults:["Jambon","Emmental"],method:"Ouvrir ou trancher le pain. Répartir la garniture préparée, refermer. Servir froid avec des ingrédients prêts à manger ou faire griller quelques minutes pour un sandwich chaud."},
 croque:{base:[I("Pain de mie",4,"pièce")],mins:18,styles:[["moelleux",I("Crème fraîche",50,"ml")],["croustillant",I("Beurre",10,"g")]],defaults:["Jambon","Emmental"],method:"Garnir les tranches de pain de mie, refermer et faire dorer des deux côtés à la poêle ou au four, jusqu’à ce que la garniture soit chaude."},
 wrap:{base:[I("Wrap",4,"pièce")],mins:20,styles:[["frais",I("Salade",50,"g")],["crémeux",I("Fromage frais",50,"g")],["tomate",I("Tomate",1,"pièce")]],defaults:["Poulet","Fromage frais"],method:"Réchauffer les tortillas, répartir la garniture préparée au centre, replier les côtés et rouler. Servir."},
 tacos:{base:[I("Wrap",4,"pièce")],mins:20,styles:[["tomate",I("Tomate",1,"pièce"),I("Paprika",1,"c. à c.")],["avocat",I("Avocat",1,"pièce")]],defaults:["Bœuf haché"],method:"Réchauffer les tortillas. Garnir avec les ingrédients cuits et les ingrédients frais préparés, replier et servir."},
 pates:{base:[I("Pâtes",200,"g")],mins:22,styles:[["tomate",I("Sauce tomate",180,"g")],["crémeuses",I("Crème fraîche",120,"ml")],["pesto",I("Pesto",45,"g")]],defaults:["Parmesan"],method:"Cuire les pâtes selon le paquet. Réchauffer la sauce avec les garnitures cuites, égoutter les pâtes en réservant un peu d’eau de cuisson, mélanger et servir."},
 lasagne:{base:[I("Pâte à lasagnes",180,"g"),I("Sauce tomate",250,"g")],mins:40,styles:[["gratinées",I("Mozzarella",90,"g")],["crémeuses",I("Crème fraîche",120,"ml")]],defaults:["Bœuf haché","Emmental"],method:"Préparer les feuilles selon le paquet. Alterner feuilles, sauce et garniture cuite dans un plat, finir avec une couche de sauce et la garniture restante. Cuire au four à 190 °C jusqu’à ce que les feuilles soient tendres et le dessus doré."},
 gratin:{base:[I("Pomme de terre",400,"g")],mins:35,styles:[["crémeux",I("Crème fraîche",150,"ml")],["tomate",I("Sauce tomate",160,"g")]],defaults:["Emmental"],method:"Précuire les féculents ou légumes en morceaux si nécessaire. Déposer avec la garniture dans un plat, répartir la sauce et enfourner à 190 °C jusqu’à ce que le centre soit chaud et les légumes tendres."},
 omelette:{base:[I("Œuf",4,"pièce")],mins:15,styles:[["moelleuse"],["aux herbes",I("Persil",5,"g")]],defaults:["Emmental"],method:"Battre les œufs, verser dans une poêle chaude légèrement huilée. Ajouter la garniture préparée, cuire doucement jusqu’à bonne prise, puis plier et servir."},
 salade:{base:[I("Salade",120,"g")],mins:18,styles:[["citronnée",I("Citron",0.5,"pièce"),I("Huile d’olive",1,"c. à s.")],["vinaigrette",I("Vinaigre",1,"c. à s."),I("Huile d’olive",1,"c. à s.")]],defaults:["Tomate","Feta"],method:"Laver et essorer la salade. Mélanger avec les ingrédients frais et les garnitures cuites, éventuellement tiédies. Assaisonner et servir."},
 bowl:{base:[I("Riz",150,"g")],mins:25,styles:[["citronné",I("Citron",0.5,"pièce")],["sauce soja",I("Sauce soja",1,"c. à s.")]],defaults:["Poulet","Avocat"],method:"Cuire le riz selon le paquet. Répartir dans les bols et ajouter les ingrédients cuits et frais préparés. Assaisonner et servir."},
 risotto:{base:[I("Riz à risotto",170,"g"),I("Bouillon",600,"ml")],mins:30,styles:[["crémeux",I("Parmesan",40,"g")],["aux herbes",I("Persil",5,"g")]],defaults:["Champignon"],method:"Faire revenir le riz dans une casserole avec un filet d’huile, incorporer le bouillon chaud louche par louche jusqu’à tendreté. Ajouter la garniture cuite et terminer en mélangeant."},
 soupe:{base:[I("Bouillon",600,"ml")],mins:30,styles:[["veloutée",I("Crème fraîche",80,"ml")],["aux herbes",I("Persil",5,"g")]],defaults:["Carotte","Pomme de terre"],method:"Faire revenir les légumes préparés, couvrir avec le bouillon et laisser mijoter jusqu’à tendreté complète. Mixer si souhaité. Ajouter les garnitures cuites en finition."},
 poelee:{base:[],mins:22,styles:[["dorée",I("Huile d’olive",1,"c. à s.")],["crémeuse",I("Crème fraîche",80,"ml")],["tomate",I("Sauce tomate",120,"g")]],defaults:["Pomme de terre","Courgette"],method:"Faire revenir les ingrédients préparés à la poêle, ajouter la sauce si prévue et poursuivre jusqu’à cuisson complète. Rectifier l’assaisonnement et servir."},
 curry:{base:[I("Lait de coco",250,"ml"),I("Curry",2,"c. à c.")],mins:28,styles:[["coco"],["coco-tomate",I("Tomates concassées",160,"g")]],defaults:["Pois chiches","Patate douce"],method:"Faire revenir les garnitures avec le curry, verser le lait de coco et laisser mijoter jusqu’à cuisson complète des ingrédients. Rectifier l’assaisonnement et servir."},
 brick:{base:[I("Feuilles de brick",4,"pièce")],mins:23,styles:[["croustillantes"],["aux herbes",I("Persil",5,"g")]],defaults:["Thon","Fromage frais"],method:"Préparer la farce et laisser tiédir. Garnir les feuilles de brick, replier et faire dorer à la poêle ou au four jusqu’à ce qu’elles soient croustillantes et la garniture chaude."},
 tartine:{base:[I("Pain",160,"g")],mins:16,styles:[["gratinées"],["fraîches",I("Salade",40,"g")]],defaults:["Chèvre","Tomate"],method:"Faire légèrement griller le pain, répartir la garniture préparée. Servir aussitôt ou gratiner brièvement au four sous surveillance."},
 gnocchi:{base:[I("Gnocchi",400,"g")],mins:20,styles:[["crémeux",I("Crème fraîche",100,"ml")],["tomate",I("Sauce tomate",150,"g")]],defaults:["Parmesan"],method:"Faire cuire les gnocchis selon leur paquet. Mélanger avec la sauce chaude et les garnitures préparées, puis servir."}
};
function digest(x){let h=2166136261;for(let c of x){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return (h>>>0).toString(36)}
function canUseBase(base,dish){
 if(!base)return true;
 if(L.isDough(base))return doughIds.has(dish.id);
 let title=L.norm(base.title);
 if(/\b(pate a crepes|pate a galettes)\b/.test(title))return ["crepe","galette"].includes(dish.id);
 if(/\b(sauce|bolognaise|pesto|bechamel|farce|garniture|puree)\b/.test(title))return !["omelette","salade","soupe"].includes(dish.id);
 return false;
}
function sourceInfo(base,prepared){
 let prev=base.baseRecipeInfo, nested=(prev?.prepared?prev.ingredients:prev?.nutritionOnlyIngredients)||[], nestedScale=base.baseServings/(prev?.baseServings||base.baseServings), nutritionOnlyIngredients=nested.map(i=>({...i,qty:i.qty*nestedScale}));return {id:base.id,title:base.title,baseServings:base.baseServings,steps:[...base.steps,...(prev&&Array.isArray(prev.steps)?["Étapes de la base précédente (« "+prev.title+" ») :",...prev.steps]:[])],ingredients:[...base.ingredients,...nutritionOnlyIngredients].map(i=>({...i})),nutritionOnlyIngredients,prepared};
}
function compose({dishes,wanted,excluded,available,foods,base,prepared,key,cat,servings=2}){
 const names=[...new Map([...available.map(p=>p.name),...common,...foods].map(n=>[key(n),n])).values()];
 const stocked=n=>available.some(p=>key(p.name)===key(n));
 const bykey=k=>names.find(n=>key(n)===k);
 const safeCat=n=>available.find(p=>key(p.name)===key(n))?.cat||cat(n);
 const forbidden=n=>excluded.some(c=>L.hit(c,n,key));
 function qty(n,dish){
  let k=key(n),p=available.find(x=>key(x.name)===k),category=safeCat(n);
  if(L.isCheese(k))return I(n,100,"g");
  if(L.isGround(k)||meatKeys.has(k))return I(n,240,"g");
  if(cookedKeys.has(k))return I(n,120,"g");
  if(k==="oeuf")return I(n,2,"pièce");
  if(["tomate","courgette","poivron","avocat","concombre","carotte","pomme","poire","poireau"].includes(k))return I(n,1,"pièce");
  if(["oignon","oignon rouge","citron"].includes(k))return I(n,0.5,"pièce");
  if(k==="ail")return I(n,1,"pièce");
  if(["pates","riz","semoule","quinoa","nouilles","riz a risotto"].includes(k))return I(n,150,"g");
  if(k==="pomme de terre"||k==="patate douce")return I(n,250,"g");
  if(["pois chiches","haricots rouges","haricots blancs","petits pois","mais","lentilles","lentilles corail","champignon","epinards","brocoli","salade","haricots verts","tomates cerises"].includes(k))return I(n,120,"g");
  if(["sauce tomate","coulis de tomate","puree de tomate","tomates concassees"].includes(k))return I(n,100,"g");
  if(["creme fraiche","creme liquide","creme epaisse","lait de coco"].includes(k))return I(n,100,"ml");
  if(k==="pesto")return I(n,35,"g");
  if(["persil","basilic","coriandre"].includes(k))return I(n,5,"g");
  if(["origan","paprika","curry","cumin","herbes de provence","gingembre"].includes(k))return I(n,1,"c. à c.");
  if(["miel","huile d olive","sauce soja","vinaigre","sauce barbecue","moutarde"].includes(k))return I(n,1,"c. à s.");
  if(category==="Fruits et légumes")return I(n,p?.unit==="pièce"?1:120,p?.unit==="pièce"?"pièce":"g");
  if(category==="Viandes et poissons")return I(n,200,"g");
  if(p&&category!=="Autres"&&["g","ml","pièce","paquet"].includes(p.unit))return I(n,p.unit==="g"||p.unit==="ml"?Math.min(100,p.qty):Math.min(1,p.qty),p.unit);
  return null;
 }
 function okFor(n,dish){
  let k=key(n);
  if(forbidden(n)||!qty(n,dish))return false;
  if(["pizza","calzone","tarte","quiche","chausson","focaccia","burger","wrap","tacos","croque","sandwich","brick","galette","crepe","tartine"].includes(dish.id)&&["pates","riz","nouilles","riz a risotto","semoule","quinoa","pate a lasagnes"].includes(k))return false;
  if(["pizza","calzone","focaccia","tarte","quiche","chausson"].includes(dish.id)&&["salade","concombre","avocat","fromage blanc","yaourt grec"].includes(k))return false;
  return true;
 }
 function addDistinct(target,i){let old=target.find(x=>key(x.name)===key(i.name));if(!old)target.push({...i});}
 function ordered(pool,dish){return pool.sort((a,b)=>Number(stocked(b))-Number(stocked(a))||Number(key(b)==="mozzarella"&&dish.id==="pizza")-Number(key(a)==="mozzarella"&&dish.id==="pizza")||Number(key(b)==="boeuf hache")-Number(key(a)==="boeuf hache"))}
 let out=[];
 for(let dish of dishes){const cfg=CFG[dish.id];if(!cfg||!canUseBase(base,dish))continue;
  const replaceCarrier=base&&(L.isDough(base)||/\bpate a (?:crepes|galettes)\b/.test(L.norm(base.title)));
  const carrier=replaceCarrier?(dish.id==="quiche"?cfg.base.filter(i=>key(i.name)!=="pate brisee"):[]):cfg.base;
  if(carrier.some(i=>forbidden(i.name)))continue;
  const baseItems=base&&!prepared?base.ingredients.map(i=>({...i,qty:Math.round(i.qty*servings/base.baseServings*1000)/1000})):[];
  let choices=[],impossible=false;
  for(let wish of wanted){
   if(base?.ingredients.some(i=>L.hit(wish,i.name,key))||carrier.some(i=>L.hit(wish,i.name,key)))continue;
   let options=ordered(names.filter(n=>L.hit(wish,n,key)&&okFor(n,dish)&&(key(n)!=="fromage"&&key(n)!=="viande hachee"||stocked(n))),dish);
   if(wish.group==="viande hachee"){const availableGround=options.filter(stocked);options=availableGround.length?availableGround:bykey("boeuf hache")?[bykey("boeuf hache")]:options.filter(n=>key(n)==="viande hachee");}
   if(!options.length){impossible=true;break}
   choices.push(options.slice(0,5));
  }
  if(impossible)continue;
  let combos=[[]];for(let list of choices)combos=combos.flatMap(a=>list.map(n=>[...a,n])).slice(0,60);
  for(let namesWanted of combos){
   let chosen=namesWanted.map(n=>qty(n,dish)).filter(Boolean);
   // No replacement protein is added when a person explicitly asked for meat/fish.
   const hasProtein=chosen.some(x=>meatKeys.has(key(x.name))||cookedKeys.has(key(x.name))||L.isGround(key(x.name))||key(x.name)==="oeuf");
   if(!wanted.length&&chosen.length===0)for(let n of cfg.defaults||[]){if(!forbidden(n)&&okFor(n,dish))addDistinct(chosen,qty(n,dish))}
   else if(!chosen.length&&!carrier.length&&!baseItems.length&&!base?.ingredients.length)continue;
   if(dish.id==="pizza"&&!chosen.some(i=>L.isCheese(key(i.name)))&&!base?.ingredients.some(i=>L.isCheese(key(i.name)))&&!excluded.some(c=>c.group==="fromage")){let cheese=ordered(cheeseDefaults.filter(n=>okFor(n,dish)),dish)[0];if(cheese)addDistinct(chosen,qty(cheese,dish))}
   for(let style of cfg.styles){
    if(style.slice(1).some(i=>forbidden(i.name)))continue;
    const garnish=[...chosen];
    for(let i of style.slice(1)){if(forbidden(i.name))continue;if(hasProtein&&(meatKeys.has(key(i.name))||cookedKeys.has(key(i.name))))continue;addDistinct(garnish,i)}
    if(!garnish.length&&!carrier.length&&!baseItems.length)continue;
    const extras=[];for(let i of [...carrier,...garnish])addDistinct(extras,i);
    const items=baseItems.map(i=>({...i}));for(let i of extras){
     let scale=servings/2,scaled={...i,qty:Math.round(i.qty*scale*1000)/1000};
     // Preserve the base's original quantities; duplicate toppings are added
     // only once when carrier and garnish overlap.
     let old=items.find(x=>key(x.name)===key(scaled.name)&&x.unit===scaled.unit);if(old)old.qty=Math.round((old.qty+scaled.qty)*1000)/1000;else items.push(scaled);
    }
    const requestedNames=chosen.map(i=>i.name.toLowerCase()),extraNames=style.slice(1).filter(i=>garnish.some(g=>key(g.name)===key(i.name))).map(i=>i.name.toLowerCase());
    const title=dish.label+" "+style[0]+(requestedNames.length?" · "+requestedNames.join(" & "):garnish.length?" · "+garnish.slice(0,2).map(i=>i.name.toLowerCase()).join(" & "):"");
    const steps=[];
    if(base){steps.push(prepared?"Utiliser « "+base.title+" » déjà préparée pour "+servings+" pers. Elle n’est pas à racheter.":replaceCarrier?"Préparer « "+base.title+" » en suivant la recette de base jusqu’au façonnage (voir ci-dessous). Garder la pâte crue pour la garnir si la recette le permet.":"Préparer « "+base.title+" » selon ta recette de base (voir ci-dessous), puis l’utiliser avec le plat.")}
    const prep=[];
    for(const i of garnish){let k=key(i.name),n=i.name.toLowerCase();
     if(L.isGround(k))prep.push("Faire revenir "+n+" à la poêle en l’émiettant et la cuire complètement à cœur (pour un burger, former des steaks).");
     else if(meatKeys.has(k)||safeCat(i.name)==="Viandes et poissons"&&!cookedKeys.has(k))prep.push("Découper "+n+" si besoin et cuire complètement à cœur avant l’assemblage.");
     else if(k==="oeuf"&&dish.id!=="omelette"&&dish.id!=="quiche"&&dish.id!=="crepe")prep.push("Cuire les œufs avant de garnir.");
     else if(cookedKeys.has(k))prep.push("Préparer "+n+" : découper ou égoutter selon le produit.");
     else if(L.isCheese(k))prep.push("Râper, trancher ou émietter "+n+" selon sa texture.");
     else if(["sauce tomate","coulis de tomate","puree de tomate","tomates concassees","creme fraiche","creme liquide","creme epaisse","pesto","moutarde","sauce barbecue","vinaigre","huile d olive","sauce soja","miel"].includes(k))prep.push("Réserver "+n+" pour la sauce ou l’assaisonnement.");
     else if(safeCat(i.name)==="Fruits et légumes"||["tomate","oignon","champignon","epinards","poivron","courgette","carotte","brocoli"].includes(k))prep.push("Laver et découper "+n+" ; faire revenir les légumes qui nécessitent une cuisson jusqu’à tendreté.");
     else prep.push("Préparer "+n+" selon les indications du produit.");
    }
    if(prep.length)steps.push(...prep);
    let method=cfg.method;
    if(base&&prepared&&replaceCarrier&&["pizza","calzone","tarte","quiche","chausson","focaccia"].includes(dish.id))method+=" Si ta pâte est déjà cuite, ne pas la recuire intégralement : la garnir et réchauffer. Pour une pâte crue déjà préparée, suivre la cuisson complète ci-dessus.";
    steps.push(method);
    let time=cfg.mins+(base&&!prepared?base.time:0);
    const tags=[...(dish.format==="four"?["Au four"]:[]),...(dish.format==="wrap"?["Wraps"]:[]),...(dish.format==="pates"?["Pâtes"]:[]),...(dish.format==="salade"?["Salades"]:[]),...(time<=25?["Rapide"]:[])];
    let variant={id:"chef-intention-"+digest(JSON.stringify([dish.id,base?.id,base?.steps,prepared,items,style[0]])),title,time,baseServings:servings,ingredients:items,steps,tags,format:dish.format,dishType:dish.id,source:"atelier",...(base?{baseRecipeInfo:sourceInfo(base,prepared)}:{})};
    if(items.length)out.push(variant);
   }
  }
 }
 return out;
}
window.CHEF_COMPOSE={compose,canUseBase,doughIds};
})();
