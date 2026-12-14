# Joy — version 1.0

Application personnelle, statique, sans dépendance de serveur ni compte. Budget, épargne, tâches et planning en français.

## Ouvrir ou installer

- Pour tester sur ordinateur : ouvrir index.html dans un navigateur moderne.
- Pour une installation PWA et l'usage hors connexion : héberger les fichiers du dossier à la racine d'un site HTTPS. Sur GitHub : Settings → Pages → Deploy from a branch → main / (root) → Save.
- Sur iPhone : ouvrir le site dans Safari, Partager → Sur l'écran d'accueil.
- Sur ordinateur : utiliser l'option d'installation du navigateur compatible.

## Données

Le code ne contient aucune donnée financière réelle et n'envoie aucune opération à un serveur. Les données sont stockées dans le navigateur via localStorage. Elles ne sont ni chiffrées ni synchronisées. Toute personne accédant au profil du navigateur peut accéder aux informations. Un nettoyage du stockage, une suppression de l'application ou un changement d'adresse peut entraîner la perte de données locales.

Réaliser régulièrement une sauvegarde JSON dans Paramètres, et la conserver en lieu sûr. La restauration remplace les données locales. Le CSV contient les transactions du mois sélectionné, pas une sauvegarde complète. Le solde réalisé correspond uniquement aux opérations enregistrées et confirmées du mois, non au solde du compte bancaire.

Les échéances mensuelles sont calculées à l'ouverture des mois ; un jour absent d'un mois est ramené à son dernier jour. Les opérations récurrentes futures sont prévues et doivent être confirmées. Le changement d'une règle ne réécrit pas les mois précédents ; les opérations modifiées individuellement sont conservées.

## Développement

Aucune compilation. Pour tester localement le service worker :
    python3 -m http.server 8000
Puis ouvrir http://localhost:8000.

Après changement du service worker ou des fichiers statiques, incrémenter CACHE dans sw.js.

## Version 1.1

Navigation horizontale sur ordinateur, barre inférieure sur mobile, icônes intégrées sans dépendance externe. Le terme « budgets par catégorie » désigne les plafonds mensuels facultatifs. L'épargne est organisée en trois catégories : Trade Republic, La Poste et Mes livrets. Chaque compte peut être suivi avec ou sans objectif chiffré. Les anciens objectifs sont conservés ; la catégorie est déduite de leur nom si possible, puis modifiable. Les fichiers de sauvegarde existants restent compatibles.

## Chef

L’application de recettes, courses, stock et menus est accessible dans le dossier `chef/`. Elle est installable indépendamment de Joy, avec ses propres données locales et sa propre sauvegarde.
