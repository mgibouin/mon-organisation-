# Pré-audit interne de sécurité — Joy bancaire

**Date : 18 décembre 2026. Verdict : prêt pour des essais exclusivement fictifs après configuration et contrôles du déploiement. Non validé pour la banque réelle.** Le développeur étant également l'auteur du code, ceci n'est pas un audit indépendant ni une certification. Périmètre : architecture et code de l'intégration bancaire Joy, données fictives, contrôles unitaires et statiques. Pas de test d'intrusion d'une infrastructure déployée ni de connexion à une banque.

## Risques principaux et mesures appliquées

| Niveau initial | Risque observé | Correction dans la version de test |
|---|---|---|
| Élevé | Information financière et code d'accès du premier brouillon sur l'origine GitHub Pages partagée entre plusieurs projets | Origine Workers dédiée, application privée et API même origine ; pas de mot de passe applicatif ou jeton bancaire stocké en JavaScript |
| Élevé | Une URL publique, un aperçu ou une politique Access mal configurée pourraient exposer les endpoints | Hôte exact ; authentification Cloudflare Access sur pages, assets et API ; validation cryptographique RS256 des claims d'identité, issuer, audience, expiration, type, clé de l'équipe ; previews désactivées. Refus par défaut |
| Élevé | Autorisation bancaire rejouée ou déclenchée depuis un site tiers | Identifiant d'état aléatoire, limité à 15 minutes et consommé une seule fois ; callback fixe, authentifié et à origine déterminée ; méthodes et Content-Type autorisés, Origin obligatoire sur POST |
| Élevé | Autoriser accidentellement un compte réel ou une capacité de paiement | Configuration sandbox distincte ; vérification /application ; aucun endpoint de paiement dans le Worker ; mode réel bloqué sans configuration explicite distincte et services AIS exclusivement |
| Élevé | Clé privée ou identifiant bancaire exposé dans les réponses, les logs ou Git | Secrets sur Cloudflare uniquement ; aucune clé dans les sources, requêtes API vers un hôte fixe et JWT RSA court ; observabilité Worker désactivée ; réponse filtrée (pas d'IBAN, identifiants de sessions ni identité bancaire du titulaire). La configuration réelle des logs doit être vérifiée |
| Moyen | Injection HTML par libellé de banque ou sauvegarde ; code exécuté sous le domaine privé | Échappement des champs, scripts séparés, CSP restrictive sans scripts inline, restrictions de ressources et de frames, validation de la métadonnée bancaire, protections export CSV |
| Moyen | Données financières persistantes dans un cache ou session non contrôlée | Pas de service worker, en-têtes no-store, revalidation de session à la réouverture et périodiquement ; données applicatives seulement sur l'appareil |
| Moyen | Doublons, faux positifs de catégorie, virements internes faussant le budget | Identifiant transaction stable, blocage des opérations non identifiables, rapprochement à confirmer, une source de budget choisie, soldes séparés, catégorisation modifiable |

## Tests exécutés

- Tests Node (requêtes HTTP simulées, cryptographie réelle avec des clés de test éphémères, aucune clé réelle) : authentification manquante, jeton falsifié/algo incorrect, mauvaise audience/identité, expiration, autre origine, mode réel bloqué, absence de route de paiement, refus de code callback rejoué, refus de compte/date incorrects, pagination, déduplication, déconnexion, erreurs génériques.
- Tests frontend dans un environnement JS isolé : ingestion, rapprochement, catégorie mémorisée, sauvegarde rejetée, chaîne HTML malveillante échappée, épargne séparée. 
- Contrôle de syntaxe des sources et build des assets statiques : effectué avec succès.
- **Test Playwright / Chromium mobile : non exécuté jusqu'au bout**. L'essai de lancement a échoué parce que le binaire Chromium n'est pas installé dans l'environnement. Le scénario reproductible est fourni. Le DOM réel, la CSP en navigateur et Safari/iPhone doivent donc être revalidés.
- Le test de Cloudflare Access déployé, des signatures de l'équipe réelle, du flux OAuth sandbox en conditions réseau et de la révocation bancaire effective reste à faire. Les mocks ne prouvent pas la sécurité du déploiement.

## Risques résiduels et critères de production

- L'historique du budget est conservé dans le stockage local du navigateur sans chiffrement applicatif, comme dans la version précédente. Une sauvegarde JSON est en clair ; protéger l'appareil et les fichiers de sauvegarde. Un appareil compromis, une extension malveillante, une session physique ouverte, un compte Cloudflare/GitHub compromis ou un déploiement mal configuré peuvent exposer les données. Imposer l'authentification forte sur les comptes et les e-mails.
- Cloudflare reçoit et traite les données nécessaires aux requêtes de synchronisation ; le stockage serveur conserve les identifiants de sessions, références de comptes et métadonnées nécessaires, mais pas les historiques. Les journaux du fournisseur et de Cloudflare, la conservation de données, la géolocalisation d'hébergement et les permissions doivent être contrôlés en conditions réelles. La disponibilité dépend des services externes.
- Le consentement expire et peut nécessiter un renouvellement. Vérifier la déconnexion depuis Joy **et** la révocation dans la banque ; un fournisseur peut refuser la révocation automatisée. En ce cas, révoquer dans l'espace bancaire. Aucun virement d'argent n'est implémenté.
- Les autorisations PSD2 varient selon le compte (livrets, PEA et épargne salariale potentiellement non disponibles), et les identifiants stables peuvent manquer. Le serveur ignore ces transactions plutôt que d'inventer une identité. La catégorisation est seulement une suggestion ; remboursements et transferts doivent être contrôlés.
- Pas de synchronisation bancaire en arrière-plan lorsqu'une application est fermée : synchronisation à l'ouverture/au retour après un intervalle (environ six heures) et manuelle. L'interface privée exige une session d'accès valide.
- Les protections CSP, vérification JWT et routes ne remplacent pas un test externe en environnement déployé. L'analyse n'est pas une garantie de sécurité absolue. Faire valider les configurations et le code par un professionnel indépendant avant production.

Références : OWASP ASVS (https://owasp.org/www-project-application-security-verification-standard/), documentation de validation des jetons Cloudflare Access (https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/), documentation Enable Banking (https://enablebanking.com/docs/api/reference/), catalogue ANSSI des prestataires qualifiés PASSI (https://cyber.gouv.fr/).

## Mise à jour Joy 2 — 18 décembre 2026
La refonte ajoute des catégories, des plafonds, des soldes manuels datés et une estimation d'abondement configurable. Elle ne modifie ni le Worker ni le mode SANDBOX. Le catalogue et les soldes sont stockés localement ; les couleurs, montants et paramètres sont validés à la restauration. Les catégories personnalisées peuvent renommer les opérations, récurrences et apprentissages existants. Les montants estimés du PEG ne créent pas d'opérations bancaires ; un solde manuel daté remplace le calcul, évitant les doubles comptes. Les 23 tests Node passent, y compris les quatre nouveaux tests métier. Le test Chromium n'a pas été exécuté faute de navigateur installé. Cette revue reste interne : déploiement, tests de bout en bout et audit externe indépendant restent nécessaires avant toute donnée bancaire réelle.
