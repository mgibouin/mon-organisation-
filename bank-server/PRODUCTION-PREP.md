# Joy — préparation de l'espace bancaire personnel

18 décembre 2026. **Cette branche ne doit pas servir pour des données réelles : elle prépare un Worker séparé, avec l'accès bancaire bloqué par défaut.** Le sandbox reste sur joy-bank-preaudit. Le nom du nouveau Worker est joy-bank. L'activation exige une validation séparée et ne fait pas partie de cette préparation.

## Côté Enable Banking

- Les conditions du fournisseur autorisent l'usage personnel non commercial limité aux comptes associés au titulaire du Control Panel. Le fournisseur indiquait dans son communiqué du 15 janvier 2026 que l'usage personnel restait gratuit ; vérifier encore les conditions affichées lors de l'inscription et ne pas accepter de forfait commercial.
- La documentation indique la disponibilité du Crédit Mutuel en France et l'activation d'une application en mode restreint en associant ses propres comptes. Tous les livrets ne sont pas nécessairement exposés.
- Créer une application distincte PRODUCTION uniquement après validation de l'environnement privé et de la revue de sécurité. Nouveau PEM, nouveau UUID et une seule URL de retour : `https://joy-bank.<sous-domaine>.workers.dev/api/callback`. Service AIS uniquement, pas de paiement. Ne pas renseigner de vraies clés maintenant.

Sources officielles : https://enablebanking.com/docs/api/linked-accounts/ ; https://enablebanking.com/docs/markets/fr/ ; https://enablebanking.com/blog/2026/01/15/enable-banking-changelog-december-2025 ; https://enablebanking.com/terms/.

## Déploiement de préparation

- Nouveau Worker `joy-bank`, branche `joy-bank-production-prep`. Ne pas modifier le Worker sandbox ni fusionner cette branche dans main. Ne pas souscrire à une offre payante sans accord.
- Racine `/`, build `node bank-server/build.mjs`, deploy `cd bank-server && npx wrangler deploy`. Le nouveau Worker doit conserver la désactivation des previews et `BANK_MODE=PRODUCTION`, `ALLOW_LIVE_BANKING=NO`. Pour ce déploiement sans données, utiliser le chemin déjà testé ; fixer la version Wrangler et contrôler la chaîne de déploiement avant d'activer des clés réelles.
- Activer Cloudflare Access sur **All traffic** et une politique réservée au propriétaire. Vérifier la double authentification du compte GitHub aussi. L'AUD doit correspondre à la nouvelle politique (pas au sandbox). Variables : APP_ORIGIN (nouveau domaine HTTPS exact), ACCESS_TEAM_URL (domaine de l'équipe), ACCESS_AUD (nouvelle audience), OWNER_EMAIL (secret ; e-mail propriétaire seul). Pas de secrets ENABLE_* réels.
- Le Worker valide l'identité authentifiée fournie par le runtime Access (audience et adresse nominative), et si le contexte natif est indisponible avec les Static Assets, vérifie la signature et l'ensemble des claims d'un JWT Access. Si le contexte natif est présent mais incorrect, aucune bascule vers le JWT. Source : https://developers.cloudflare.com/workers/configuration/cloudflare-access/ et https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/.
- Vérifier une fenêtre privée sans connexion (page, scripts, API), un autre compte, login du propriétaire, verrouillage/déverrouillage local et fin de session. Le bloc bancaire de Joy doit indiquer que la connexion réelle est désactivée. Aucun appel vers Enable Banking ne doit être effectué. Utiliser uniquement des données fictives.

## Statut de la revue

35 tests Node passent, dont un nouveau scénario d'accès nominatif et de refus de toutes les routes bancaires avant accès au fournisseur, même pour le propriétaire. Build local réussi. Les tests de la version de préparation en navigateur, les contrôles du nouveau Worker déployé, les permissions GitHub/Cloudflare, le test de révocation et une revue indépendante n'ont pas encore été effectués. Aucune activation réelle ni import de données bancaires.

## Premier build
Une fois le dépôt connecté, le premier build est déclenché par un commit sur la branche de préparation. Vérifier le résultat dans Deployments, ainsi que l'absence de clés Enable Banking et la désactivation ALLOW_LIVE_BANKING=NO. Le succès du build seul ne valide pas la sécurité du déploiement.

## Limitation du consentement réel à un compte courant

La production doit refuser tout consentement contenant plus d'un compte, un compte non EUR ou un compte dont le type déclaré n'est pas CACC. Le Worker tente de révoquer toute session refusée et n'importe aucune opération de ces sessions. Le consentement doit également être limité à un seul compte courant dans l'interface du fournisseur ; si cette sélection n'est pas possible, interrompre la connexion. Les tests automatisés locaux (36 réussis) couvrent notamment ce contrôle. Le déploiement de cette protection ne constitue pas une autorisation d'activer la connexion réelle : ALLOW_LIVE_BANKING reste à NO jusqu'aux vérifications du déploiement.
