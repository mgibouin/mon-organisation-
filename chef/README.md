# Chef
Application personnelle installable pour les courses, le stock, les recettes et les menus.
Elle fonctionne sans compte, sans API payante et sans serveur de données. Le catalogue initial
comprend un catalogue de 26 recettes. Le carnet personnel est distinct du catalogue et contient initialement les cookies au beurre noisette. Toutes les recettes sont modifiables.
Les données sont stockées localement sous `chef-personnel-v1`, séparément de Joy.

## Installation
Ouvrir l'URL de Chef terminée par `/chef/` dans Safari puis Partager → Sur l'écran d'accueil.
Sur ordinateur, utiliser l'option d'installation du navigateur si proposée. Un premier chargement
en ligne est nécessaire pour mettre en cache le site. Les applications Joy et Chef disposent
chacune d'un service worker et d'une icône propres.

## Utilisation
1. Ajouter des produits à la liste de courses et cocher ceux achetés.
2. Ranger les achats cochés dans le stock, ou ajouter les provisions existantes.
3. Personnaliser les préférences (personnes, types de plats du midi et du soir, ingrédients préférés, durée et exclusions).
4. Dans l’Atelier, créer des idées selon ses goûts ou les provisions. Consulter, modifier et enregistrer uniquement les recettes souhaitées.
5. Composer manuellement son planning avec son carnet, le catalogue ou l’Atelier, puis ajouter les ingrédients manquants des repas sélectionnés. Une création planifiée n’est pas automatiquement ajoutée au carnet.
6. Marquer un repas comme cuisiné pour retirer les quantités du stock.
Les unités compatibles (g/kg, ml/l, cuillères) sont converties. Les unités non compatibles
doivent être vérifiées manuellement. Les quantités sont indicatives ; les ingrédients ne
constituent pas une garantie d'allergènes ou de sécurité alimentaire.

## Sauvegarde
Exporter un fichier JSON dans les paramètres avant réinstallation ou changement d'appareil,
puis importer ce fichier dans Chef. Aucun service de synchronisation n'est configuré.

Les créations de l’Atelier sont des compositions à base de familles de plats et d’associations d’ingrédients reconnues, générées localement. Elles ne dépendent pas d’une IA en ligne ; les ingrédients et temps sont indicatifs et modifiables.

## Version 7 — Carnet visuel et nutrition

- Direction artistique claire, cartes blanches, accents pastel et barre de navigation horizontale conservée sur mobile. Les images du sprite `food-inspiration.webp` sont des photos d'inspiration générées, associées à des familles de plats (pas des photos des recettes personnelles).
- `nutrition.js` calcule l'énergie (kcal), les protéines, les glucides disponibles (hors fibres) et les fibres, à partir de 183 profils génériques arrondis par 100 g et des quantités. Le calcul est local, sans compte ni API. Ce n'est pas un import exhaustif ou certifié de Ciqual. Référence de méthodologie et valeurs de comparaison : [Anses-Ciqual](https://ciqual.anses.fr/). Les féculents secs sont supposés pesés secs, les légumineuses en conserve égouttées. Les poids usuels à la pièce et densités sont approximatifs. Les éléments inconnus sont identifiés, et seuls les ingrédients connus contribuent aux résultats partiels.
- Les ingrédients disposent de `gramsPerUnit` (poids pour une unité, hors g/kg) et `nutrition` (les quatre valeurs de l'étiquette par 100 g, dans l'ordre kcal/protéines/glucides/fibres), facultatifs. Les nouvelles recettes, les recettes déjà enregistrées et les variantes sont calculées automatiquement. Une base préparée compte dans la nutrition, même si elle n'est pas à acheter. Le carnet de cookies affiche également une estimation par cookie (environ 11 par fournée).
- Le stockage `chef-personnel-v1` et le format des sauvegardes restent compatibles. Aucun menu n'est généré automatiquement et aucune donnée personnelle ne quitte l'appareil.

## Version 8 — Accueil et journal des repas

- L’accueil personnalisé présente les entrées réellement notées pour le jour choisi (petit-déjeuner, déjeuner, dîner), et leurs estimations d'énergie, protéines, glucides et fibres. L'historique est consultable par date. Aucun objectif calorique n'est imposé.
- Chaque repas accepte plusieurs entrées : une recette du carnet ou du catalogue et la quantité consommée (portion, ou cookie pour la recette de cookies), ou une saisie libre par ingrédients. Les ingrédients et les quantités peuvent être adaptés avant l'enregistrement. Une saisie libre peut être conservée dans le carnet immédiatement ou plus tard. Les entrées sont modifiables et supprimables.
- Le journal conserve une copie des ingrédients et quantités au moment de la saisie ; modifier la recette du carnet ne change pas les repas passés. Les valeurs sont des estimations locales, et les totaux incomplets sont signalés. Aucun repas planifié n'est compté avant d'avoir été noté.
- Le planning reste manuel, et « Cuisiné » reste la commande de gestion du stock. Noter un repas n'enlève rien du stock et ne planifie rien. Les anciens journaux de données sont compatibles ; le petit-déjeuner est ajouté au planning lors de la migration et peut être masqué dans les préférences.

## Version 9 — Reconnaissance des noms d'aliments
- La saisie rapide du journal accepte des phrases comme « 2 clémentines et une Pom’Potes, 120 g de skyr », les quantités numériques ou en lettres, les décimales et les unités usuelles. Elle crée des lignes à vérifier, sans enregistrer le repas automatiquement. Si la quantité manque, une unité est proposée et doit être ajustée.
- La saisie habituelle bénéficie aussi des synonymes, pluriels, noms de produits connus et fautes d'une lettre sur les mots suffisamment longs lorsqu'une seule correspondance est possible. L'intitulé reconnu et le poids estimé sont affichés. Un aliment inconnu reste non comptabilisé tant qu'il n'a pas de valeurs; un poids inconnu doit être précisé.
- La base locale ajoute notamment la clémentine (70 g comestibles indicatifs), les compotes, une gourde Pom'Potes pomme sans sucres ajoutés de 90 g, et plusieurs aliments courants du petit-déjeuner. Les profils génériques sont des estimations arrondies comparées à Ciqual 2025 ([ANSES](https://ciqual.anses.fr/)). Pour Pom'Potes, [fiche technique fabricant 90 g](https://www.belfoodservice.fr/wp-content/uploads/sites/19/2025/05/PP-pomme-nature-SSA.pdf) : 57 kcal, 12 g de glucides, 1,3 g de fibres, protéines <0,5 g (estimation de 0,3 g) pour 100 g; les autres saveurs peuvent diverger. 
- Pour un aliment inconnu dont l'étiquette a été saisie dans une recette personnelle ou un journal, les quatre valeurs sont réutilisées sur correspondance exacte du nom, si elles ne sont pas contradictoires. Le poids personnalisé est repris seulement pour la même unité et si non contradictoire. Le tout reste local, sans appel externe ni API payante. Ni le catalogue ni la reconnaissance ne sont exhaustifs.

## Version 10 — Journal et semaine synchronisés
- La vue Semaine rend directement les entrées du journal par date et créneau, y compris celles saisies avant cette mise à jour et les repas masqués dans les préférences. Elle les distingue des recettes prévues par un badge « Noté ». Plusieurs entrées au même repas restent visibles et ne comptent que comme un créneau occupé. Une modification, suppression ou changement de date se répercute sur les deux vues sans dupliquer les données.
- Si une recette était prévue, l'entrée réelle est affichée en priorité. Une recette prévue différente reste visible comme prévision initiale, déplaçable ou retirable indépendamment ; la même recette n'est pas affichée deux fois.
- Les créneaux déjà notés sont exclus des calculs de courses restantes, de disponibilité et des priorités de péremption, sans effacer d'articles déjà dans la liste. Une suppression du repas noté réactive le calcul de la prévision restante. Noter un repas ne déduit toujours rien du stock : la commande « Cuisiné » reste explicite pour les recettes planifiées.
- Aucun changement de stockage ni migration des données nécessaire.

### v11 — saisie naturelle des repas et recherche hors connexion
- Le journal propose deux modes : décrire le repas ou chercher un aliment. Le moteur local analyse nombres, unités, portions usuelles, accords et recettes personnelles ; les fragments non reconnus restent à vérifier, et ne sont pas transformés en faux aliments.
- Les portions proposées (par exemple une poignée de fromage ou un steak de 125 g) sont des estimations modifiables, non des mesures. Les recettes du carnet sont développées pour une portion par défaut.
- Ce moteur est déterministe, pas un LLM, et ne prétend pas interpréter toutes les phrases ou toutes les marques. Les aliments génériques et les références d'étiquette restent distincts.
- Données : **ANSES, table Ciqual 2025**, sous Licence Ouverte Etalab 2.0, DOI [10.57745/RDMHWY](https://doi.org/10.57745/RDMHWY), [site officiel](https://ciqual.anses.fr/). Import transformé à partir du dépôt public [ar11tehau/food](https://github.com/ar11tehau/food), `data/ciqual.json` (blob 7dd08c2a9982eb40307e5694dddfe6ac2d5a3f90) et `data/portions.json` (blob 2f0c2c254ac124a6e9b972d29ce1d2b45991d557). 3 130 profils contenant énergie, protéines, glucides disponibles et fibres ; les valeurs absentes sont exclues, les seuils « < » sont estimés à la moitié du seuil. Les portions INCA3 sont des médianes de consommation par occasion, pas un poids par pièce. Les données sont embarquées dans `ciqual-data.js` pour rester utilisables hors connexion.
