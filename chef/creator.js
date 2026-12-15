/* Chef : compositions originales basées sur des familles culinaires compatibles.
   Aucune requête externe. Les recettes restent modifiables avant de les enregistrer. */
(function(){
"use strict";
const I=(name,qty,unit)=>({name,qty,unit});
const ing=(name,qty,unit)=>I(name,qty,unit);
const P={
 poulet:{i:I("Poulet",250,"g"),label:"poulet",tags:["Poulet"],cook:"Émincer le poulet, l’assaisonner et le faire dorer à la poêle jusqu’à ce qu’il soit cuit à cœur."},
 saumon:{i:I("Saumon",260,"g"),label:"saumon",tags:["Poisson"],cook:"Cuire les pavés de saumon à la poêle jusqu’à cuisson à cœur, puis les émietter grossièrement."},
 thon:{i:I("Thon",150,"g"),label:"thon",tags:["Poisson"],cook:"Égoutter le thon et l’émietter."},
 oeuf:{i:I("Œuf",4,"pièce"),label:"œufs",tags:["Végétarien"],cook:"Battre les œufs et les cuire à la poêle jusqu’à ce qu’ils prennent."},
 pois:{i:I("Pois chiches",240,"g"),label:"pois chiches",tags:["Végétarien","Économique"],cook:"Égoutter les pois chiches cuits et les réchauffer à la poêle avec un peu d’assaisonnement."},
 boeuf:{i:I("Bœuf haché",250,"g"),label:"bœuf",tags:[],cook:"Faire revenir le bœuf haché en l’émiettant, jusqu’à cuisson complète."},
 haricots:{i:I("Haricots rouges",240,"g"),label:"haricots rouges",tags:["Végétarien","Économique"],cook:"Égoutter les haricots rouges cuits et les faire revenir brièvement."},
 lentilles:{i:I("Lentilles corail",180,"g"),label:"lentilles corail",tags:["Végétarien","Économique"],cook:"Rincer les lentilles corail puis les cuire à frémissement dans de l’eau jusqu’à ce qu’elles soient tendres."},
 blancs:{i:I("Haricots blancs",240,"g"),label:"haricots blancs",tags:["Végétarien","Économique"],cook:"Égoutter les haricots blancs cuits et les réserver."},
 jambon:{i:I("Jambon",120,"g"),label:"jambon",tags:[],cook:"Découper le jambon en lanières."}
};
const V={
 salade:{i:I("Salade",100,"g"),label:"salade",raw:true},
 tomate:{i:I("Tomate",2,"pièce"),label:"tomate",raw:true},
 avocat:{i:I("Avocat",1,"pièce"),label:"avocat",raw:true},
 concombre:{i:I("Concombre",1,"pièce"),label:"concombre",raw:true},
 patate:{i:I("Patate douce",300,"g"),label:"patate douce"},
 pomme:{i:I("Pomme de terre",350,"g"),label:"pommes de terre"},
 courgette:{i:I("Courgette",1,"pièce"),label:"courgette"},
 carotte:{i:I("Carotte",2,"pièce"),label:"carotte"},
 poivron:{i:I("Poivron",1,"pièce"),label:"poivron"},
 champignon:{i:I("Champignon",200,"g"),label:"champignons"},
 epinards:{i:I("Épinards",150,"g"),label:"épinards"},
 brocoli:{i:I("Brocoli",1,"pièce"),label:"brocoli"},
 poireau:{i:I("Poireau",2,"pièce"),label:"poireaux"},
 pois:{i:I("Petits pois",150,"g"),label:"petits pois"},
 haricots:{i:I("Haricots verts",200,"g"),label:"haricots verts"},
 cerises:{i:I("Tomates cerises",250,"g"),label:"tomates cerises",raw:true}
};
const S={
 frais:{i:[I("Fromage frais",90,"g")],label:"fromage frais",prep:"Tartiner ou mélanger le fromage frais."},
 chevre:{i:[I("Chèvre",90,"g")],label:"chèvre",prep:"Émietter le chèvre."},
 feta:{i:[I("Feta",90,"g")],label:"feta",prep:"Émietter la feta."},
 yaourt:{i:[I("Yaourt grec",100,"g"),I("Citron",0.5,"pièce")],label:"sauce citronnée",prep:"Mélanger le yaourt grec avec le jus du citron, du sel et du poivre."},
 creme:{i:[I("Crème fraîche",150,"ml")],label:"crème",prep:"Incorporer la crème et laisser épaissir quelques minutes."},
 tomate:{i:[I("Tomates concassées",250,"g")],label:"sauce tomate",prep:"Ajouter les tomates concassées et faire mijoter 5 à 10 minutes."},
 parmesan:{i:[I("Parmesan",40,"g")],label:"parmesan",prep:"Râper le parmesan."},
 soja:{i:[I("Sauce soja",2,"c. à s.")],label:"sauce soja",prep:"Assaisonner avec la sauce soja."},
 emmental:{i:[I("Emmental",80,"g")],label:"emmental",prep:"Râper l’emmental."},
 coco:{i:[I("Lait de coco",250,"ml"),I("Curry",2,"c. à c.")],label:"curry coco",prep:"Ajouter le lait de coco et le curry, puis laisser mijoter."},
 miel:{i:[I("Chèvre",90,"g"),I("Miel",1,"c. à s.")],label:"chèvre & miel",prep:"Émietter le chèvre et réserver le miel pour la finition."}
};
const B={
 wrap:{i:I("Wrap",4,"pièce"),label:"wraps"},
 riz:{i:I("Riz",150,"g"),label:"riz",cook:"Cuire le riz à l’eau selon les indications du paquet."},
 quinoa:{i:I("Quinoa",150,"g"),label:"quinoa",cook:"Rincer et cuire le quinoa selon les indications du paquet."},
 semoule:{i:I("Semoule",160,"g"),label:"semoule",cook:"Préparer la semoule selon les indications du paquet."},
 pates:{i:I("Pâtes",200,"g"),label:"pâtes",cook:"Cuire les pâtes dans une grande casserole d’eau salée et réserver un peu d’eau de cuisson."},
 pain:{i:I("Pain",160,"g"),label:"pain"},
 salade:{i:I("Salade",120,"g"),label:"salade"},
 pomme:{i:I("Pomme de terre",450,"g"),label:"pommes de terre"},
 patate:{i:I("Patate douce",450,"g"),label:"patate douce"},
 nouilles:{i:I("Nouilles",180,"g"),label:"nouilles",cook:"Cuire les nouilles selon les indications du paquet."}
};
const FORMATS=[
 {id:"wrap",label:"Wraps",hint:"Tortillas garnies, faciles à emporter"},
 {id:"bowl",label:"Bowls",hint:"Féculent, légumes et garniture"},
 {id:"salade",label:"Salades",hint:"Fraîches et composées"},
 {id:"pates",label:"Pâtes",hint:"Sauces et garnitures"},
 {id:"tartine",label:"Tartines",hint:"Pain garni, chaud ou froid"},
 {id:"poelee",label:"Poêlées",hint:"Un plat chaud à la poêle"},
 {id:"four",label:"Plats au four",hint:"Rôtis et gratinés"},
 {id:"omelette",label:"Omelettes",hint:"Œufs et légumes"},
 {id:"mijote",label:"Plats mijotés",hint:"Currys et sauces"},
 {id:"soupe",label:"Soupes",hint:"Légumes et légumineuses"}
];
const f=(id)=>FORMATS.find(x=>x.id===id);
const slug=x=>String(x).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const uniq=xs=>[...new Set(xs)];
function vegPrep(veg,raw=false){
 const v=veg.i.name.toLowerCase();
 if(raw&&veg.raw)return "Laver et préparer "+v+" en morceaux.";
 return "Laver et découper "+v+" ; faire cuire à la poêle avec un filet d’huile jusqu’à tendreté"+(veg.raw?" (ou garder cru si préféré)":"")+".";
}
function uniqueIng(items){
 let m=new Map();for(let x of items.filter(Boolean)){let k=x.name+"|"+x.unit;if(m.has(k))m.get(k).qty+=x.qty;else m.set(k,{...x})}return [...m.values()];
}
function make(format,b,p,v,s,extra=null){
 const ingredients=[b?.i,p?.i,v?.i,...(s?.i||[]),extra?.i].filter(Boolean);
 if(new Set(ingredients.map(i=>i.name)).size!==ingredients.length)return null;
 let title="",steps=[],tags=[],time=25,pl=p?.label,vl=v?.label,sl=s?.label;
 if(format==="wrap"){
  title="Wraps "+pl+", "+vl+" & "+sl;time=v.raw?20:28;tags=["Wraps","Rapide"];
  steps=[p.cook,vegPrep(v,true),s.prep+" Réchauffer les tortillas.","Garnir les tortillas avec la préparation et la garniture. Rouler fermement. Servir immédiatement ou garder au réfrigérateur."];
 }else if(format==="bowl"){
  title="Bowl "+pl+", "+vl+" & "+b.label;time=v.raw?25:32;tags=["Bowl"];
  steps=[b.cook,p.cook,vegPrep(v,true),s.prep+" Répartir "+b.label+" dans deux bols et ajouter les autres ingrédients."];
 }else if(format==="salade"){
  title="Salade "+pl+", "+vl+" & "+sl;time=v.raw?18:28;tags=["Salades","Rapide"];
  steps=[vegPrep(v,true),p.cook,"Laver et essorer la salade. Laisser tiédir les aliments cuits si nécessaire.",s.prep+" Mélanger et servir."];
 }else if(format==="pates"){
  title="Pâtes "+pl+", "+vl+" & "+sl;time=28;tags=["Pâtes"];
  steps=[b.cook,p.cook,vegPrep(v),s.prep+" Mélanger avec les pâtes et les autres ingrédients. Ajouter un peu d’eau de cuisson si nécessaire."];
 }else if(format==="tartine"){
  title="Tartines "+pl+", "+vl+" & "+sl;time=22;tags=["Tartines","Rapide"];
  steps=[p.cook,vegPrep(v,true),"Faire légèrement griller le pain.",s.prep+" Répartir la garniture sur les tartines ; gratiner brièvement si tu préfères les servir chaudes."];
 }else if(format==="poelee"){
  title="Poêlée "+pl+", "+vl+" & "+b.label;time=b?.cook?30:35;tags=["Poêlées"];
  let baseStep=b?.cook||"Couper les pommes de terre ou patates douces en petits dés et les faire cuire à la poêle avec un filet d’huile, jusqu’à tendreté.";
  steps=[baseStep,p.cook,vegPrep(v),s.prep+" Réunir le tout à la poêle pendant quelques minutes et servir."];
 }else if(format==="four"){
  title="Plat au four : "+pl+", "+b.label+" & "+vl;time=42;tags=["Au four"];
  steps=["Préchauffer le four à 200 °C. Couper "+b.i.name.toLowerCase()+" en morceaux de taille régulière et préparer "+v.i.name.toLowerCase()+".","Déposer les légumes sur une plaque, ajouter huile, sel et herbes. Faire rôtir jusqu’à tendreté, en remuant à mi-cuisson.",p.cook,s.prep+" Servir la garniture avec les légumes rôtis."];
 }else if(format==="omelette"){
  title="Omelette "+vl+" & "+sl;time=18;tags=["Rapide","Végétarien","Poêlées"];
  steps=[vegPrep(v),"Battre les œufs avec sel et poivre, les verser sur les légumes.",s.prep+" Ajouter la garniture et cuire à feu doux jusqu’à bonne prise de l’omelette."];
 }else if(format==="mijote"){
  title=(s===S.coco?"Curry ":"Mijoté ")+pl+" & "+vl;time=35;tags=["Plats mijotés","Cuisine du monde","Batch cooking"];
  steps=[b.cook,p.cook,vegPrep(v),"Réunir la garniture et les légumes. "+s.prep+" Laisser mijoter doucement jusqu’à ce que tous les ingrédients soient tendres et bien cuits. Servir avec "+b.label+"."];
 }else if(format==="soupe"){
  title="Soupe "+pl+" & "+vl;time=35;tags=["Soupes","Batch cooking","Végétarien"];
  ingredients.push(I("Bouillon",600,"ml"));if(p===P.lentilles)steps=["Rincer les lentilles. Laver, éplucher si besoin et couper "+v.i.name.toLowerCase()+" en morceaux.","Faire revenir les légumes avec un filet d’huile. Ajouter les lentilles et le bouillon, laisser frémir jusqu’à tendreté complète.","Mixer partiellement si souhaité. "+s.prep+" Ajouter en finition."];else steps=[p.cook,"Préparer les légumes, les faire revenir puis ajouter le bouillon et les légumineuses. Mijoter jusqu’à ce que les légumes soient tendres.","Mixer si souhaité. "+s.prep+" Ajouter en finition."];
 }
 if(time<=25)tags.push("Rapide");
 tags=uniq([...tags,...(p?.tags||[])]);
 const result={id:"idee-"+slug(format+"-"+ingredients.map(x=>x.name).join("-")),title,time,tags,ingredients:uniqueIng(ingredients),steps,baseServings:2,format,source:"atelier"};
 return result;
}
function build(formats){
 const configs={
 wrap:{b:["wrap"],p:["poulet","thon","oeuf","pois","boeuf","jambon"],v:["patate","salade","avocat","concombre","poivron","courgette","tomate"],s:["frais","chevre","feta","yaourt"], extra:null},
 bowl:{b:["riz","quinoa","semoule"],p:["poulet","saumon","thon","pois","boeuf","oeuf","haricots"],v:["avocat","concombre","patate","courgette","carotte","poivron","brocoli","epinards"],s:["yaourt","feta","chevre","soja"]},
 salade:{b:["salade"],p:["poulet","thon","oeuf","pois","jambon","blancs"],v:["tomate","avocat","concombre","cerises","carotte","poivron"],s:["feta","chevre","yaourt","frais"]},
 pates:{b:["pates"],p:["poulet","thon","boeuf","pois","saumon","jambon"],v:["champignon","courgette","tomate","epinards","brocoli","poivron"],s:["creme","tomate","parmesan","feta"]},
 tartine:{b:["pain"],p:["oeuf","thon","poulet","pois","jambon"],v:["tomate","avocat","champignon","courgette","epinards"],s:["frais","chevre","feta","miel"]},
 poelee:{b:["riz","pomme","patate","nouilles"],p:["poulet","boeuf","oeuf","pois","jambon","saumon"],v:["carotte","courgette","poivron","champignon","brocoli","pois","epinards","haricots"],s:["soja","creme","feta","tomate"]},
 four:{b:["pomme","patate"],p:["poulet","saumon","pois","boeuf","blancs"],v:["carotte","courgette","poivron","brocoli","haricots","champignon"],s:["yaourt","feta","chevre"]},
 omelette:{b:[null],p:["oeuf"],v:["champignon","courgette","tomate","epinards","poireau","poivron"],s:["chevre","emmental","feta","parmesan"]},
 mijote:{b:["riz","semoule"],p:["poulet","pois","boeuf","haricots"],v:["patate","carotte","poivron","courgette","epinards","brocoli"],s:["coco","tomate"]},
 soupe:{b:[null],p:["lentilles","blancs","pois"],v:["carotte","poireau","courgette","patate","champignon","brocoli"],s:["creme","feta","parmesan"]}
 };
 let result=[];
 for(let format of formats){let c=configs[format];if(!c)continue;for(let b of c.b)for(let p of c.p)for(let v of c.v)for(let s of c.s){
  let r=make(format,b?B[b]:null,P[p],V[v],S[s]);
  if(r)result.push(r)
 }}
 return result;
}
function recipeFormats(r){
 if(r.format)return [r.format];
 let t=(r.title+" "+r.tags.join(" ")).toLowerCase(),out=[];
 if(/wrap|tacos/.test(t))out.push("wrap");
 if(/bowl/.test(t))out.push("bowl");
 if(/salade/.test(t))out.push("salade");
 if(/pâtes|gnocchi|nouilles/.test(t))out.push("pates");
 if(/tartine|croque/.test(t))out.push("tartine");
 if(/poêlée|sauté|risotto/.test(t))out.push("poelee");
 if(/au four|rôti|gratin|quiche/.test(t))out.push("four");
 if(/omelette|shakshuka/.test(t))out.push("omelette");
 if(/curry|chili|dahl|couscous|mijoté|boulettes/.test(t))out.push("mijote");
 if(/soupe/.test(t))out.push("soupe");
 return out;
}
window.CHEF_CREATOR={FORMATS,build,recipeFormats};
})();
