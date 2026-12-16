/* Chef – local generic nutrition estimates per 100 g edible portion.
   Representative rounded values, not a verbatim import of Ciqual. For precise
   products the user may override with their packaging values. Carbs exclude fibre.
   Reference methodology: ANSES Ciqual https://ciqual.anses.fr/ (2025).
   Format: kcal, protein, available carbs, fibre, optional grams per piece,
   grams per ml, grams per package, grams per bunch. Dry cereals/pasta; drained legumes. */
(function(){"use strict";
const norm=window.CHEF_LANGUAGE.norm;
const data={
 tomate:[20,.9,2.7,1.3,120],"tomates cerises":[21,1,3,1.5,15],salade:[15,1.3,1.4,1.3,200],concombre:[14,.7,1.8,.7,300],avocat:[169,2,1.5,6.7,145],citron:[29,1,3,2.8,65],oignon:[40,1.1,7.6,1.7,100],"oignon rouge":[40,1.1,7.6,1.7,100],ail:[131,6.4,21.2,4.7,4],"patate douce":[86,1.6,17.1,3,200],"pomme de terre":[77,2,15.4,2,150],courgette:[17,1.2,2.2,1.1,200],carotte:[36,.8,6.5,2.8,80],poivron:[26,.9,4.4,1.9,150],champignon:[22,3.1,1.3,1,20],epinards:[23,2.9,1.4,2.2],brocoli:[35,2.8,4,2.6,350],poire:[57,.4,11.9,3.1,150],pomme:[52,.3,11.4,2.4,150],poireau:[32,1.4,4.9,2.5,150],"haricots verts":[31,1.8,4.3,3.4],persil:[36,3,3,3.3,null,null,null,30],basilic:[23,3.2,1.1,1.6,null,null,null,20],coriandre:[23,2.1,1,2.8,null,null,null,25],banane:[89,1.1,19.7,2.6,120],orange:[47,.9,9.3,2.4,130],fraise:[32,.7,5.7,2,15],myrtille:[57,.7,12,2.4],framboise:[52,1.2,5.4,6.5],kiwi:[61,1.1,11,3,75],mangue:[60,.8,13.4,1.6,200],"fruits rouges":[45,1,7,5],aubergine:[25,1,3,3,250],chou:[25,1.3,3.3,2.5],"chou fleur":[25,1.9,3,2,500],"petits pois":[77,5.2,10,5.5],mais:[97,3.2,16,2.7],"tomate sechee":[258,14,43,12],olives:[145,1,1,3.3,4],"tomates concassees":[24,1.1,3.5,1.3,null,1],"tomates en conserve":[24,1.1,3.5,1.3,null,1],"sauce tomate":[42,1.5,5.9,1.6,null,1.05],"coulis de tomate":[32,1.6,4.5,1.5,null,1.05],"puree de tomate":[32,1.6,4.5,1.5,null,1.05],
 poulet:[112,23,0,0,130],dinde:[109,24,0,0,130],"boeuf hache":[176,20.5,0,0,125],"boeuf hache 5":[125,21.5,0,0,125],"boeuf hache 15":[212,19,0,0,125],"viande hachee":[176,20.5,0,0,125],"porc hache":[220,18,0,0],"veau hache":[155,20,0,0],"agneau hache":[240,17,0,0],"dinde hachee":[145,21,0,0],"poulet hache":[145,20,0,0],saumon:[201,20.5,0,0,130],thon:[116,25,0,0],cabillaud:[82,18,0,0,130],jambon:[119,20,1,0,40],"jambon blanc":[119,20,1,0,40],"jambon cru":[245,27,0.5,0,20],lardons:[285,16,1,0],bacon:[247,18,1,0],chorizo:[435,24,2,0],crevette:[99,24,.2,0,10],sardine:[200,24,0,0],tofu:[145,15,2,1],
 oeuf:[143,12.6,.7,0,50],"jaune d oeuf":[322,15.9,3.6,0,18],"blanc d oeuf":[52,11,.7,0,33],chevre:[290,18,1,0],"fromage frais":[225,6,4,0],feta:[265,14,1.5,0],mozzarella:[240,18,2,0,125],parmesan:[402,33,1,0],"creme fraiche":[292,2.4,3,0,null,1],"creme liquide":[292,2.4,3,0,null,1],"creme epaisse":[292,2.4,3,0,null,1],"creme fraiche legere":[160,3,4,0,null,1],"yaourt grec":[117,5,4,0,null,1.03],yaourt:[62,4,4.5,0,125,1.03],skyr:[60,10,3.7,0,140,1.03],"fromage blanc":[73,7.5,4,0,100,1.03],lait:[47,3.3,4.8,0,null,1.03],"lait entier":[64,3.2,4.7,0,null,1.03],beurre:[744,.7,.6,0,null,.91],emmental:[383,28,0.5,0],"fromage rape":[375,27,1,0],fromage:[340,23,2,0],comte:[418,27,0.5,0],gruyere:[413,30,0.5,0],cheddar:[403,25,1.3,0],raclette:[350,23,1,0],reblochon:[327,21,1,0],camembert:[280,20,0.5,0],brie:[330,21,.5,0],burrata:[285,12,2,0,125],ricotta:[158,9,3,0],mascarpone:[410,4,4,0],gorgonzola:[350,19,1,0],roquefort:[370,21,1,0],bleu:[340,20,1,0],cantal:[380,25,1,0],tomme:[350,24,1,0],gouda:[356,25,2,0],edam:[357,25,1,0],"saint moret":[205,8,4,0],philadelphia:[225,5.5,4,0],kiri:[300,9,3,0,18],boursin:[400,8,3,0],
 wrap:[310,8,53,4,60],riz:[355,7,79,1],"riz a risotto":[355,7,79,1],"riz cuit":[130,2.7,27,0.4],"riz complet":[350,7.5,72,3.5],pates:[355,12,70,3],"pates cuites":[150,5,28,1.8],"pates completes":[345,13,64,8],quinoa:[368,14,57,7],semoule:[360,12,72,3.5],gnocchi:[155,4,30,2],"pois chiches":[139,7.5,17,6.5],"pois chiches secs":[355,20,47,16],"lentilles corail":[350,25,50,11],lentilles:[116,9,12,8],"lentilles seches":[345,25,49,11],"haricots rouges":[110,7.5,14,6.5],"haricots blancs":[110,7.5,14,6.5],"lait de coco":[180,1.6,2.5,1,null,1.01],pain:[270,8.5,52,3.3,50],"pain complet":[245,9,41,7,40],"pain de mie":[265,8,46,3,28],"pains burger":[280,9,49,3,75],"pate brisee":[395,6,38,2,230],"pate a tarte":[395,6,38,2,230],"pate a pizza":[260,8,49,2.5,260],"pate feuilletee":[400,5,36,1.7,230],"pate a lasagnes":[355,12,70,3],"feuilles de brick":[280,7,52,2,18],"sauce soja":[53,8,4.9,.8,null,1.16],moutarde:[125,6,4,3,null,1.1],bouillon:[6,.5,.5,0,null,1],farine:[350,10,72,3],"farine complete":[340,13,61,11],"flocons d avoine":[370,13,58,10],nouilles:[350,11,70,3],"nouilles cuites":[140,4,26,1.5],pesto:[460,5,6,2,null,1.03],"sauce barbecue":[155,1,36,1,null,1.15],
 "huile d olive":[900,0,0,0,null,.91],"huile de tournesol":[900,0,0,0,null,.92],huile:[900,0,0,0,null,.91],sel:[0,0,0,0,null,1.2],poivre:[251,10,39,25,null,.46],paprika:[282,14,19,35,null,.46],curry:[325,14,25,33,null,.45],cumin:[375,18,33,10,null,.43],"herbes de provence":[260,10,28,30,null,.25],miel:[304,.3,82,0,null,1.42],vinaigre:[18,0,.4,0,null,1],piment:[282,12,30,25,null,.45],gingembre:[80,1.8,16,2],origan:[265,9,27,43,null,.2],eau:[0,0,0,0,null,1],cassonade:[390,0,98,0,null,.85],"sucre blanc":[400,0,100,0,null,.85],"levure chimique":[53,0,13,0,null,.8,11],"levure de boulanger":[105,8,8,5,null,null,42],"levure boulangere":[105,8,8,5,null,null,42],"levure seche de boulanger":[325,40,15,25,null,null,7],chocolat:[550,6,49,7],"chocolat noir":[590,8,33,11],"chocolat au lait":[550,8,53,3],"cacao en poudre":[330,22,12,30,null,.4],vanille:[288,0,13,0,null,.95],"sucre vanille":[400,0,100,0,null,.85,7.5],amande:[600,21,7,12],noix:[660,15,7,7],noisette:[630,15,7,10],"noix de cajou":[570,18,27,3],"beurre de cacahuete":[610,26,14,7,null,1.08],"graines de chia":[486,17,8,34],"graines de lin":[534,18,2,27]
};
// Additional everyday foods, rounded Ciqual 2025 comparisons; Pom'Potes
// apple pouch (90 g) from Bel/Materne's product sheet (57 kcal/100 g).
// The label reports protein <0.5 g/100 g, approximated here by 0.3 g.
Object.assign(data,{
 clementine:[46,.81,9.17,1.7,70],
 "compote de pomme":[94,.3,22.4,1.5,100,null,100],
 "compote sans sucres ajoutes":[56,1.13,11.7,1.7,100,null,100],
 "compote a boire":[56,1.13,11.7,1.7,90,null,90],
 "pom potes":[57,.3,12,1.3,90,null,90],
 croissant:[398,6.95,46.7,4.1,60],
 "pain au chocolat":[423,7.5,45.4,3,70],
 brioche:[363,8.4,52.1,1.9,30],
 muesli:[378,9.5,68.9,7.4,40],
 "muffin anglais":[228,9.06,42.5,3.8,60]
});
const labels={"clementine":"Clémentine","compote de pomme":"Compote de pomme","compote sans sucres ajoutes":"Compote sans sucres ajoutés","compote a boire":"Compote en gourde (sans sucres ajoutés)","pom potes":"Pom’Potes pomme","croissant":"Croissant","pain au chocolat":"Pain au chocolat","brioche":"Brioche","muesli":"Muesli","muffin anglais":"Muffin anglais","oeuf":"Œuf","skyr":"Skyr","pates":"Pâtes","pates cuites":"Pâtes cuites","fromage rape":"Fromage râpé","boeuf hache":"Bœuf haché","levure chimique":"Levure chimique","riz cuit":"Riz cuit"};
const aliases={"skyr nature":"skyr","skyr 0":"skyr","skyr 0 mg":"skyr","yaourt skyr":"skyr","farine de ble":"farine","farine t45":"farine","farine t55":"farine","farine t65":"farine","farine de ble t45":"farine","farine de ble t55":"farine","farine de ble complete":"farine complete","creme fraiche 15":"creme fraiche legere","creme fraiche 15 mg":"creme fraiche legere","viande hachee 5":"boeuf hache 5","viande hachee 15":"boeuf hache 15","steak hache 5":"boeuf hache 5","steak hache 15":"boeuf hache 15","boeuf hache 5 mg":"boeuf hache 5","boeuf hache 15 mg":"boeuf hache 15","riz basmati":"riz","riz basmati cuit":"riz cuit","spaghetti":"pates","spaghettis":"pates","penne":"pates","tagliatelles":"pates","pates crues":"pates","riz cru":"riz","thon en boite":"thon","thon au naturel":"thon","thon en conserve":"thon","pois chiches cuits":"pois chiches","haricots rouges cuits":"haricots rouges","lentilles cuites":"lentilles","lait demi ecreme":"lait","yaourt nature":"yaourt","flocons avoine":"flocons d avoine","beurre doux":"beurre","beurre demi sel":"beurre","beurre noisette":"beurre","oeuf entier":"oeuf","amandes":"amande","noisettes":"noisette","fraises":"fraise","bananes":"banane","myrtilles":"myrtille","framboises":"framboise","crevettes":"crevette"};
Object.assign(aliases,{
 "mandarine":"clementine","mandarines":"clementine","clementines":"clementine",
 "pom pote":"pom potes","pompote":"pom potes","pompotes":"pom potes","pomme pot":"pom potes","pommes pot":"pom potes","pommes pots":"pom potes","pomme pots":"pom potes","pomme pote":"pom potes","pommes pote":"pom potes","pomme potes":"pom potes","pommes potes":"pom potes","pom pot":"pom potes","pom pots":"pom potes","pomme pote s":"pom potes","pom potes pomme":"pom potes","pompotes pomme":"pom potes","pom potes pomme sans sucres ajoutes":"pom potes","pom potes sans sucres ajoutes":"pom potes",
 "compote":"compote de pomme","compote de pommes":"compote de pomme","compotes":"compote de pomme","compote pomme":"compote de pomme",
 "compote de pomme sans sucres ajoutes":"compote sans sucres ajoutes","compote de pommes sans sucres ajoutes":"compote sans sucres ajoutes","compote sans sucre ajoute":"compote sans sucres ajoutes","compote sans sucre":"compote sans sucres ajoutes","compote ssa":"compote sans sucres ajoutes","puree de pommes":"compote sans sucres ajoutes",
 "compote a boire":"compote a boire","compotes a boire":"compote a boire","compote en gourde":"compote a boire","compote gourde":"compote a boire","gourde de compote":"compote a boire","gourdes de compote":"compote a boire","gourde de compote de pomme":"compote a boire","compote a boire pomme":"compote a boire","compote de pomme en gourde":"compote a boire","compote a boire sans sucres ajoutes":"compote a boire",
 "chocolatine":"pain au chocolat","chocolatines":"pain au chocolat","pains au chocolat":"pain au chocolat","tranche de brioche":"brioche","tranches de brioche":"brioche","pain grille":"pain","tranche de pain":"pain","tranches de pain":"pain","tranche de pain complet":"pain complet","tranches de pain complet":"pain complet","tranche de pain de mie":"pain de mie","tranches de pain de mie":"pain de mie",
 "oeufs":"oeuf","oeuf dur":"oeuf","oeufs durs":"oeuf","oeuf a la coque":"oeuf","oeufs a la coque":"oeuf","oeuf mollet":"oeuf","oeufs mollets":"oeuf","skyr nature 0":"skyr","skyr nature 0 mg":"skyr","skyr nature bio":"skyr","yaourt nature bio":"yaourt","muesli aux fruits a coque":"muesli","muesli floconneux":"muesli"
});
// Match full food names/aliases first. A unique single-letter typo is allowed
// only on single words; never infer a complex dish or an unknown brand.
Object.assign(aliases,{"fromage rapee":"fromage rape","fromage rapes":"fromage rape","fromage rapées":"fromage rape","steack hache":"boeuf hache","steacks haches":"boeuf hache","steak haches":"boeuf hache","steaks hache":"boeuf hache","steaks haches":"boeuf hache","steaks haches de boeuf":"boeuf hache","steaks haches 5":"boeuf hache 5","steaks haches 15":"boeuf hache 15","buche de chevre":"chevre","chevre en buche":"chevre","chevre en rondelles":"chevre","creme fraiche a 15":"creme fraiche legere","creme fraiche 15 pour cent":"creme fraiche legere","sauce tomate nature":"sauce tomate"});
const official=(window.CHEF_CIQUAL||[]).map(([code,name,kcal,p,g,f,portion])=>({key:"ciqual:"+code,label:name,row:[kcal,p,g,f],portion,method:"ciqual",code}));
const officialNames=new Map(official.map(x=>[norm(x.label),x]));
const keys=Object.keys(data);
function label(k){return labels[k]||k.charAt(0).toUpperCase()+k.slice(1)}
function oneEdit(a,b){
 if(a===b||Math.abs(a.length-b.length)>1)return false;
 let i=0,j=0,d=0;
 while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue}if(++d>1)return false;
 if(a.length===b.length){if(a[i]===b[j+1]&&a[i+1]===b[j]){i+=2;j+=2}else{i++;j++}}else if(a.length>b.length)i++;else j++}
 return d+(a.length-i)+(b.length-j)===1;
}
function exact(n){let a=Object.prototype.hasOwnProperty.call(aliases,n)?aliases[n]:n;return Object.prototype.hasOwnProperty.call(data,a)?a:null}
function recognize(name){
 let n=norm(name);if(!n)return null;
 let options=[n,n.replace(/^(?:le|la|les|un|une|des|du|de la|de l) +/,""),window.CHEF_LANGUAGE.ingredientKey(name,keys)];
 // A product qualified as bio / organic may be estimated by its otherwise exact generic profile.
 options.push(...options.map(x=>x.replace(/ (?:bio|biologique)$/,"")));
 for(let candidate of options){let k=exact(candidate)||exact(candidate.replace(/s$/,""));if(k)return {key:k,label:label(k),row:data[k],method:n===k?"exact":"alias"}}
 for(let candidate of options){const found=officialNames.get(candidate);if(found)return found}
 let word=options[1];if(!/^[a-z]{5,}$/.test(word))return null;
 let candidates=new Set();
 for(let term of [...keys,...Object.keys(aliases)])if(/^[a-z]{5,}$/.test(term)&&oneEdit(word,term)){let k=exact(term);if(k)candidates.add(k)}
 if(candidates.size!==1)return null;
 let k=[...candidates][0];return {key:k,label:label(k),row:data[k],method:"typo"};
}
function lookup(name){return recognize(name)?.row||null}
// Parse useful everyday phrases; unspecified amounts remain visibly editable.
// Decimals, e.g. 1,5, are preserved. No guessed nutrients for whole dishes.
const countWords={un:1,une:1,deux:2,trois:3,quatre:4,cinq:5,six:6,sept:7,huit:8,neuf:9,dix:10,demi:.5,demie:.5};
const unitWords={"g":"g","gr":"g","gramme":"g","grammes":"g","kg":"kg","kilogramme":"kg","kilogrammes":"kg","ml":"ml","millilitre":"ml","millilitres":"ml","l":"l","litre":"l","litres":"l","cl":"cl","piece":"pièce","pieces":"pièce","tranche":"pièce","tranches":"pièce","pot":"paquet","pots":"paquet","gourde":"paquet","gourdes":"paquet","sachet":"paquet","sachets":"paquet","paquet":"paquet","paquets":"paquet","botte":"botte","bottes":"botte","cuillere a soupe":"c. à s.","cuilleres a soupe":"c. à s.","cuillere a cafe":"c. à c.","cuilleres a cafe":"c. à c.","c a s":"c. à s.","c a c":"c. à c."};
const quantityRE=/^(\d+(?:[.,]\d+)?(?:\/\d+)?|(?:une|un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|demie|demi)(?=\s|$))\s*/i;
function numericCount(x){let n=x.toLowerCase();if(Object.hasOwn(countWords,n))return countWords[n];let [a,b]=n.replace(",",".").split("/").map(Number);return b? a/b:a}
function parseFood(part){
 let text=String(part).trim().replace(/^(?:j['’]ai mangé|j'ai pris|j’ai pris)\s+/i,""),qty=1,unit="pièce",explicit=false; if(!text)return null;
 // Preserve genuine multiword product names (including brand names).
 let whole=recognize(text);if(whole&&whole.method!=="typo"&&!/^\d/.test(text))return {name:text.replace(/^(?:un|une|des|du|le|la|les)\s+/i,""),qty,unit:window.CHEF_LANGUAGE.asUnit(text,unit),explicit:/^(?:un|une)\s/i.test(text)};
 let match=text.match(quantityRE);
 if(match){let parsed=numericCount(match[1]);let rest=text.slice(match[0].length).trim();if(parsed>0&&Number.isFinite(parsed)&&rest){qty=parsed;explicit=true;text=rest;}}
 else {let end=text.match(/\s+(\d+(?:[.,]\d+)?)\s*(kg|gr|g|ml|cl|l)\s*$/i);if(end){qty=numericCount(end[1]);unit=unitWords[end[2].toLowerCase()];explicit=true;text=text.slice(0,end.index).trim()}}
 if(explicit&&unit==="pièce"){
  const token=text.match(/^(cuill[eè]res?\s+[àa]\s+(?:soupe|caf[eé])|c\.?\s*[àa]\s*(?:s|c)\.?|kilogrammes?|millilitres?|grammes?|tranches?|gourdes?|sachets?|paquets?|bottes?|pi[eè]ces?|pots?|litres?|kg|ml|cl|gr|g|l)(?=\s|$|d['’])\s*/i);
  if(token){let k=norm(token[1]);unit=unitWords[k]||"pièce";let rest=text.slice(token[0].length).replace(/^(?:de la\s+|de\s+|du\s+|des\s+|d['’])/i,"").trim();if(rest){
   // The packaging phrase may identify the actual food type (e.g. gourde de compote).
   const original=recognize(text),variant=recognize(rest);
   if(!(original&&original.method!=="typo"&&original.key!==variant?.key))text=rest;
   if(unit==="paquet"&&recognize(text)?.row?.[4]&&!recognize(text)?.row?.[6])unit="pièce";
  }}
 }
 if(unit==="cl"){unit="ml";qty*=10}
 text=text.replace(/^(?:des|du|de la|les|le|la)\s+/i,"").trim();
 return text&&qty>0&&qty<=100000?{name:text.slice(0,100),qty,unit,explicit}:null;
}
function parseFoods(input){
 let raw=String(input??"").trim();if(!raw)return [];
 return raw.split(/\r?\n|;|\+|\s+et\s+|,(?!\d)|(?<!\d),/i).map(parseFood).filter(Boolean).slice(0,40);
}
function validOverride(v){return Array.isArray(v)&&v.length===4&&v.every(x=>typeof x==='number'&&Number.isFinite(x)&&x>=0)}
function ingredient(i){let recognition=recognize(i.name),row=recognition?.row,v=validOverride(i.nutrition)?i.nutrition:row?.slice(0,4);let qty=Number(i.qty),u=window.CHEF_LANGUAGE.asUnit(i.name,i.unit),grams=null,approx=!!i.estimatedQuantity;
 if(!Number.isFinite(qty)||qty<=0)return {known:false,reason:'Quantité à préciser'};
 if(u==='g')grams=qty;else if(u==='kg')grams=qty*1000;else if(Number.isFinite(i.gramsPerUnit)&&i.gramsPerUnit>0)grams=qty*i.gramsPerUnit;else if(u==='pièce'&&row?.[4]){grams=qty*row[4];approx=true}else if(['ml','l','c. à s.','c. à c.'].includes(u)&&row?.[5]){grams=qty*({ml:1,l:1000,'c. à s.':15,'c. à c.':5}[u])*row[5];approx=true}else if(u==='paquet'&&row?.[6]){grams=qty*row[6];approx=true}else if(u==='botte'&&row?.[7]){grams=qty*row[7];approx=true}
 if(!v||grams===null)return {known:false,reason:!v?'Aliment non reconnu · ajoute les valeurs de l’étiquette':'Poids à préciser',grams,recognition};
 return {known:true,grams,approx,values:v.map(x=>x*grams/100),reference:v,custom:validOverride(i.nutrition),recognition};
}
function calculate(r,servings=r.baseServings,getRecipe){const total=[0,0,0,0],unknown=[],rows=[];let scale=Number(servings)/Number(r.baseServings),items=r.ingredients.map(i=>({...i,qty:i.qty*scale})), b=r.baseRecipeInfo;
 let extraBase=b?.prepared?b.ingredients:b?.nutritionOnlyIngredients; if(Array.isArray(extraBase)){let baseCount=b.baseServings||getRecipe?.(b.id)?.baseServings||r.baseServings;let baseScale=Number(servings)/baseCount;items.push(...extraBase.map(i=>({...i,qty:i.qty*baseScale,fromBase:true})));}
 for(let i of items){let result=ingredient(i);rows.push({...i,...result});if(!result.known)unknown.push({name:i.name,reason:result.reason});else result.values.forEach((v,j)=>total[j]+=v)}
 return {total,per:total.map(v=>v/servings),rows,unknown,known:rows.length-unknown.length,complete:!unknown.length,approx:rows.some(i=>i.approx)};
}
window.CHEF_NUTRITION={lookup,recognize,parseFoods,labels,label,ingredient,calculate,data,aliases,official,validOverride};
})();
