# Joy — espace bancaire privé (version de test)

**Statut : pré-audit technique, pas un audit indépendant. Ne pas connecter de compte réel pour le moment.** La version publique Joy 2 (GitHub Pages) fonctionne sans connexion bancaire. Cette version séparée conserve la même interface, les budgets, l'épargne et les tâches, avec un module bancaire en lecture seule. Chef reste sur son adresse habituelle.

## Architecture

- Joy et l'API sont servis sur une adresse Cloudflare Workers dédiée, privée, **différente** de GitHub Pages et de la future production. Cloudflare Access n'autorise que ton e-mail, puis le Worker vérifie la signature, l'émetteur, l'audience et l'identité de son jeton sur chaque route. Les previews sont désactivées.
- Le serveur utilise un identifiant et une clé Enable Banking qui restent exclusivement dans les secrets Cloudflare. Aucune clé bancaire ou jeton bancaire dans GitHub, le navigateur, les URLs, ou les sauvegardes. Aucun point d'entrée de paiement.
- Le serveur conserve uniquement les identifiants techniques nécessaires aux sessions et autorisations, et retourne les transactions/solde à Joy. Les données affichées, le budget et les règles de catégories sont enregistrés **localement dans ton navigateur**, dans un coffre AES-256-GCM obligatoire. Le serveur ne conserve pas l’historique des dépenses en clair ; la synchronisation optionnelle stocke uniquement le coffre chiffré et sa révision. Un appareil déverrouillé ou compromis peut toujours exposer les données locales. Les nouveaux exports JSON sont chiffrés. Les anciens exports et les CSV restent en clair.
- Le mode **SANDBOX** et son origine `joy-bank-sandbox.*.workers.dev` sont obligatoires pour les tests. Le serveur vérifie aussi le mode et les services de l'application Enable Banking. Une application réelle nécessite un déploiement distinct, une configuration explicite, des secrets différents et la validation préalable des tests réels (aucune configuration live fournie ici).

## Étape 1 — préparer l'espace de test (sans banque réelle)

1. Crée un compte sur [Cloudflare](https://dash.cloudflare.com/sign-up) et active son authentification multifacteur. Utilise le forfait Workers Free et Zero Trust Free si disponible. **Ne souscris pas à une offre payante sans vérification.**
2. Dans Workers & Pages, importe ton dépôt GitHub et sélectionne la branche du pré-audit. Racine du projet : `bank-server`. Commande de build : `node build.mjs`. Commande de déploiement : `npx wrangler deploy`. Le nom du Worker est `joy-bank-sandbox`. Ce déploiement sert seulement du code, sans donnée bancaire. Sans configuration valide il refuse l'accès.
3. Dans le Worker > Settings > Domains & Routes, active **Cloudflare Access** pour l'adresse `workers.dev`. Crée la politique d'accès qui permet uniquement ton propre e-mail. Pas de règle Everyone/Bypass. Idéalement utilise un fournisseur d'identité avec MFA; protège aussi ta boîte e-mail. Les URLs de preview restent désactivées.
4. Dans Zero Trust > Access > Applications, récupère l'**Audience (AUD)** de cette application et le nom de domaine de ton équipe (format `https://<équipe>.cloudflareaccess.com`). Renseigne dans les variables du Worker :
   - `APP_ORIGIN` : ton URL exacte `https://joy-bank-sandbox.<sous-domaine>.workers.dev` (sans slash final)
   - `ACCESS_TEAM_URL` : domaine d'authentification exact de ton équipe
   - `ACCESS_AUD` : audience de l'application Access
   - `OWNER_EMAIL` : ton e-mail autorisé (secret)
   - `BANK_MODE` : `SANDBOX` (valeur par défaut)
5. **Avant de mettre une clé bancaire :** ouvre l'adresse en navigation privée. Sans login, aucun écran ni appel API ne doit être visible. Connecte-toi avec ton e-mail et vérifie que Joy s'affiche. Un autre compte doit être refusé. Ne partage pas ta session.

Documentation officielle : https://developers.cloudflare.com/workers/configuration/routing/workers-dev/ et https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/

## Étape 2 — Enable Banking sandbox (transactions fictives seulement)

1. Crée ton compte sur https://enablebanking.com/sign-in/ et inscris une application **SANDBOX**, pas PRODUCTION.
2. En URL de retour, indique exactement `https://joy-bank-sandbox.<ton-sous-domaine>.workers.dev/api/callback`. Choisis la génération de clé dans le navigateur, garde la clé privée localement.
3. Dans Cloudflare > Worker > Settings > Variables and Secrets, ajoute sous forme **Secret** :
   - `ENABLE_APP_ID` : UUID de ton appli sandbox.
   - `ENABLE_PRIVATE_KEY` : contenu de la clé PEM sandbox privée (coller intégralement, avec les lignes BEGIN/END).
   Ne jamais transmettre cette clé à ChatGPT, ni la mettre dans GitHub, dans un fichier de config versionné ou une capture d'écran. Ne réutilise pas cette clé pour une application de production.
4. Ouvre Joy privée > Mes comptes bancaires > Gérer les comptes > Connecter. Utilise exclusivement une **banque de démonstration/identifiants fictifs de sandbox** fournis par Enable Banking. Choisis ensuite le compte courant qui alimentera le budget et la date de départ.
5. Contrôle les catégories, les doublons, la récupération d'erreurs et la déconnexion. Les livrets ou placements ne sont affichés que si l'API renvoie effectivement des soldes EUR. Aucun solde manuel n'est modifié automatiquement.

Documentation officielle : https://enablebanking.com/docs/api/reference/ et https://enablebanking.com/docs/api/control-panel/

## Étape 3 — critères à satisfaire avant toute vraie banque

- [ ] Déploiement sandbox réussi, Cloudflare Access réellement configuré, test anonyme et compte autre que le propriétaire refusés.
- [ ] Session privée expirée/revocation testée ; accès aux pages et à l'API refusé hors session, refus de preview et autre domaine.
- [ ] Consentement sandbox réel de bout en bout avec données fictives, import et renouvelle/revoque le consentement, tests de pagination et quotas.
- [ ] Tests sur iPhone/Safari, contrôle des sauvegardes et du comportement au changement de navigateur.
- [ ] Relecture de sécurité externe indépendante de l'implémentation et du déploiement; aucune certification n'est fournie par ce dépôt.

Une fois la validation faite, un déploiement **distinct** sur `joy-bank.<...>.workers.dev` est à préparer. Il utilise un nouvel identifiant + une nouvelle clé Enable Banking PRODUCTION et l'accès limité aux comptes personnels (service AIS uniquement). La clé réelle ne doit jamais être introduite dans le sandbox. Activer la production requiert `BANK_MODE=PRODUCTION` et `ALLOW_LIVE_BANKING=YES_AFTER_REVIEW` explicitement. Les deux environnements ont des domaines, des instances de stockage et des données navigateur séparés.

## Migration de l'ancienne Joy

Seulement lorsque l'espace privé de production aura été validé : sauvegarde depuis l'ancienne version (Réglages > Exporter une sauvegarde), ouvre la nouvelle adresse privée, puis importe la sauvegarde. **Ne pas importer tes vraies données dans le sandbox.** Conserve le fichier localement; une sauvegarde de la version publique peut contenir tes données financières en clair. Installe la nouvelle adresse sur ton écran d'accueil. Les versions GitHub et Cloudflare gardent leurs propres données ; le partage chiffré optionnel relie seulement les appareils utilisant la même adresse privée Cloudflare. Chef reste accessible via son lien.

## Contrôles locaux

```sh
node build.mjs
node --test tests/security.test.mjs tests/frontend.test.cjs tests/vault.test.cjs
# Si Playwright + Chromium sont installés séparément :
node tests/browser.test.cjs
```

Le test Chromium effectue des requêtes vers un mini-serveur local simulé uniquement. Il ne consulte aucun compte réel. Voir [SECURITY-REVIEW.md](SECURITY-REVIEW.md) pour les résultats et les limites.

### Interface Joy 2
L'interface a la même identité originale ivoire/rose et les mêmes fonctionnalités manuelles que Joy public. Les soldes synchronisés restent affichés séparément des placements manuels ; ne pas additionner un livret saisi et le même livret importé. Le PEG utilise une estimation indicative de la grille 2026, modifiable par année. Le PEA et le PEG restent saisis manuellement. Aucun accès bancaire réel ne doit être activé avant les validations du guide de sécurité.

## Coffre-fort local — 18 décembre 2026
Après l'authentification Cloudflare, Joy demande une phrase secrète de 16 caractères minimum (plusieurs mots aléatoires sont préférables), distincte des mots de passe bancaires. Le coffre chiffre les données locales en AES-256-GCM avec PBKDF2-HMAC-SHA-256 (600 000 itérations), sel aléatoire de 128 bits, IV de 96 bits renouvelé à chaque écriture et clé Web Crypto non exportable. Aucun secret n'est envoyé à un serveur. Ferme les autres onglets Joy avant la migration : l'ancien stockage est supprimé seulement après écriture et vérification du coffre. Une phrase oubliée ne peut pas être récupérée. Sauvegarde chiffrée et phrase doivent être conservées séparément. Verrouillage manuel et après dix minutes d'inactivité ; une navigation relance le déverrouillage. Les écritures sont sérialisées avec Web Locks (navigateur récent nécessaire). Les CSV explicitement exportés restent en clair. Ce chiffrement ne protège pas contre un appareil compromis, une extension malveillante ou un code d'application modifié lorsque le coffre est ouvert. Il ne chiffre pas les sessions techniques stockées côté serveur. Les sauvegardes anciennes, historiques du navigateur ou copies externes peuvent subsister.

## Synchronisation chiffrée entre appareils (optionnelle)

À partir du déploiement de cette fonctionnalité, les réglages de Joy proposent de publier une copie du coffre sur Cloudflare. **Choisir comme référence l'appareil qui contient les données les plus complètes** (dans ce cas Safari) ; exporter d'abord une sauvegarde JSON chiffrée. Les autres appareils, y compris les applications installées sur l'écran d'accueil, doivent ouvrir la même adresse privée, créer/déverrouiller leur coffre local puis choisir « Récupérer le coffre synchronisé » et saisir la phrase secrète de la référence. L'ancienne copie locale est conservée chiffrée et exportable. Aucun secret n'est envoyé au serveur. Les mises à jour sont automatiques quand Joy est ouverte, après une modification ou au retour dans l'application ; pas de garantie de synchronisation en arrière-plan iOS. Un conflit suspend le partage : aucune fusion implicite ou écrasement automatique. Le serveur stocke un seul instantané chiffré plafonné à 1 Mio, avec une révision monotone et contrôle atomique de concurrence, et ne lit pas son contenu. L'accès nominatif et les protections d'origine restent obligatoires ; la route de coffre n'accède pas au fournisseur bancaire. La suppression en ligne est distincte de la révocation bancaire et ne détruit pas les copies locales ; les sauvegardes techniques éventuelles du prestataire restent soumises à ses durées de conservation. Une phrase faible, un appareil ou un déploiement compromis restent des risques. En cas de conflit, exporter d'abord sa version locale et conserver les deux versions. La restauration d'une sauvegarde dans un coffre synchronisé peut se propager aux autres appareils ; la réinitialisation de l'appareil désactive le partage local et conserve le coffre en ligne.

39 tests Node passent (dont contrôles d'identité/origine, comparaison de révision, adoption cryptographique et deux stockages simulés). Build réussi. Le test Chromium à deux contextes est fourni mais n'a pas été exécuté jusqu'au bout dans l'environnement actuel, faute de binaire Chromium disponible. Test Safari et application iPhone en conditions réelles à réaliser avant utilisation prolongée. Ce n'est pas un audit indépendant.
