# Chef
Application personnelle installable pour les courses, le stock, les recettes et les menus.
Elle fonctionne sans compte, sans API payante et sans serveur de données. Le catalogue initial
comprend 25 recettes modifiables depuis l'application, avec quantités et étapes pour 2 personnes.
Les données sont stockées localement sous `chef-personnel-v1`, séparément de Joy.

## Installation
Ouvrir l'URL de Chef terminée par `/chef/` dans Safari puis Partager → Sur l'écran d'accueil.
Sur ordinateur, utiliser l'option d'installation du navigateur si proposée. Un premier chargement
en ligne est nécessaire pour mettre en cache le site. Les applications Joy et Chef disposent
chacune d'un service worker et d'une icône propres.

## Utilisation
1. Ajouter des produits à la liste de courses et cocher ceux achetés.
2. Ranger les achats cochés dans le stock, ou ajouter les provisions existantes.
3. Personnaliser les préférences (personnes, repas, durée, goûts et exclusions).
4. Générer la semaine, ouvrir le détail des recettes et ajouter les ingrédients manquants.
5. Marquer un repas comme cuisiné pour retirer les quantités du stock.
Les unités compatibles (g/kg, ml/l, cuillères) sont converties. Les unités non compatibles
doivent être vérifiées manuellement. Les quantités sont indicatives ; les ingrédients ne
constituent pas une garantie d'allergènes ou de sécurité alimentaire.

## Sauvegarde
Exporter un fichier JSON dans les paramètres avant réinstallation ou changement d'appareil,
puis importer ce fichier dans Chef. Aucun service de synchronisation n'est configuré.
