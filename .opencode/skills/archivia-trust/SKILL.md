---
name: archivia-trust
description: Pilote le travail sur Archivia après l'audit Codeurs Pro. Utiliser pour corriger la sécurité, la fiabilité des données, la conformité, ou ajouter une fonctionnalité. Impose la lecture du code, des changements petits et vérifiés, aucun secret/aucune action destructive sur la vraie base, et la priorité aux preuves de confiance (droits d'accès, sauvegarde/restauration, export, récupération de compte).
---

# Archivia — Skill de travail (confiance & maturité)

## Mission
Faire passer Archivia de "prototype en ligne" à "service digne de confiance". 
Priorité audit : **un utilisateur ne doit jamais accéder au document d'un autre**, les données doivent être **récupérables**, et les promesses de sécurité doivent être **prouvables**.

## Contexte projet (à garder en tête)
- **Produit** : bibliothèque/archivage de documents + marketplace (PDF/Office/TXT). Cible MVP à privilégier : étudiants/enseignants/jeunes pros (documents académiques/pro). Ne pas présenter le MVP pour pièces d'identité/santé.
- **Stack** : frontend `frontend/` React 18 + Vite 8 + Tailwind + React Router + i18next ; backend `backend/` Node/Express + PostgreSQL + JWT.
- **Stockage** : métadonnées en PostgreSQL (Neon). Fichiers hors base : Cloudflare R2 (nouveaux) + Cloudinary (existants/miniatures). URLs signées pour accès fichier.
- **Hébergement** : Cloudflare Pages (front), Render (API), Neon (DB). La DB gratuite a déjà été suspendue.
- **Déjà en place** : bcrypt, codes e-mail hachés/expirants/usage unique, reset mot de passe, JWT HttpOnly + `token_version`, auth/requireVerified, rate limiting, honeypot, Turnstile optionnel, Helmet/CORS/garde d'origine, CSP, partage par jeton signé (30 j) révocable (`share_enabled` + `share_version`), suppression de compte (mot de passe requis), audit log admin, exports CSV admin, tests backend (`node --test`), lint, CI, `npm audit` à 0.

## Règles non négociables
1. **Lire avant de modifier.** Comprendre le flux existant (route → middleware → service → DB) avant tout changement.
2. **Ne rien casser.** Changements petits, cohérents avec le style du repo. Pas de refactor opportuniste.
3. **Aucune action destructive sur la vraie base.** Pas de DROP/TRUNCATE/reset/migration destructive. Migrations uniquement additives/idempotentes (`IF NOT EXISTS`).
4. **Aucun secret dans le code/git.** Utiliser les variables d'environnement (`.env.example` pour documenter).
5. **Pas de fausse promesse sécurité.** Ne pas dire "zéro connaissance" ou "chiffré bout en bout" si ce n'est pas implémenté. Actuellement : HTTPS + chiffrement au repos fournisseur, clés gérées par l'infra/Archivia.
6. **Vérifier après chaque étape.** Lancer les vérifications pertinentes (voir "Vérification").
7. **Pas de commit/push sauf demande explicite** de l'utilisateur.

## Priorités (faire dans cet ordre)

### P0 — Sécurité prouvable (droits d'accès)
- [ ] **Tests d'autorisation (IDOR)** : ajouter des tests backend qui prouvent qu'un utilisateur A ne peut pas lire/télécharger/modifier/supprimer le document privé de B ; qu'un ID deviné échoue ; qu'un lien révoqué ou expiré échoue ; qu'une route admin refuse un non-admin.
- [ ] **Durcir le partage** : expiration configurable (24h/7j/30j), révocation claire, lien invalide après révocation (déjà via `share_version`, vérifier bout en bout), message d'erreur propre.
- [ ] **Journal d'accès sensible** : tracer les téléchargements/consultations de documents privés/partagés et les actions admin sensibles (qui, quand, quoi, IP masquée/partielle si stockée).
- [ ] **Historique de connexions utilisateur** : date, appareil/navigateur approximatif, résultat ; action "déconnecter les autres sessions" (invalider via `token_version` ou sessions).

### P0 — Fiabilité des données
- [ ] **Export complet utilisateur (ZIP)** : endpoint authentifié qui génère un ZIP (fichiers + `metadonnees.json`). Vérifier droits, taille/streaming, timeout.
- [ ] **Corbeille / soft delete** : `deleted_at` sur documents ; restauration pendant 30 jours ; purge définitive après délai (DB + objet R2/Cloudinary). Ne jamais supprimer silencieusement sans délai.
- [ ] **Sauvegarde/restauration** : documenter la procédure ; script de backup DB/export ; test de restauration sur environnement de test. Ne pas exécuter contre la prod.
- [ ] **Fiabilité hébergement** : health/ping OK, keep-alive/monitoring, plan payant documenté, gestion propre des suspensions DB.

### P1 — Compte et conformité
- [ ] **2FA TOTP optionnelle** + codes de secours.
- [ ] **Récupération de compte** : e-mail de secours / procédure support vérifiée (si e-mail perdu).
- [ ] **Page confiance/conformité** : où sont hébergés les données (fournisseur/pays/région), sous-traitants, conservation, suppression, procédure incident/fuite, contact. Mention IPDCP (loi togolaise 2019) et avertissement données sensibles.
- [ ] **Quotas/limites** visibles (taille max, types, quota compte).

### P2 — Produit (après P0)
- Upload résilient 3G (reprise/chunk).
- Scan mobile photo → PDF.
- Recherche dans le contenu (OCR/texte extrait).
- Dossiers/étiquettes personnelles.
- Partage avancé (mot de passe, limite de téléchargements, notification de consultation).
- Versioning de documents.
- Coffre chiffré côté client (seulement si réellement E2E, clé utilisateur).

## Méthode de travail pour chaque tâche
1. **Cadrer** : quel risque audit la tâche réduit ? quel comportement utilisateur change ?
2. **Localiser** : trouver les fichiers concernés (`rg`/glob/grep), lire les routes/services/middlewares/schéma.
3. **Concevoir petit** : solution minimale, compatible avec l'existant, migration additive.
4. **Implémenter** : backend d'abord (source de vérité des droits), puis frontend, puis texte i18n.
5. **Tester** : ajouter/adapter tests Node (`backend/test/*.test.js`). Couvrir le cas nominal + le cas interdit.
6. **Vérifier** : commandes ci-dessous.
7. **Rapporter** : ce qui a changé, ce qui est prouvé, ce qui reste à faire.

## Vérification (à exécuter selon la portée)

Backend (depuis `backend/`) :
```bash
npm test
npm run lint
node --check src/server.js
```
(Syntaxe complète si utile : `find src -name '*.js' -print0 | xargs -0 -n1 node --check` en shell POSIX ; sous PowerShell vérifier les fichiers touchés.)

Frontend (depuis `frontend/`) :
```bash
npm run lint
npm run build
node scripts/check-seo.mjs
```

Vérifs ciblées selon le sujet :
- Auth/partage/téléchargement : test manuel/auto des cas 401/403/404/410/lien révoqué.
- Schéma DB : migration idempotente, démarrage backend OK.
- Upload/fichier : type MIME réel, taille, nom sûr, pas d'exécution.
- UI : message d'erreur clair, pas de fuite d'info interne.

## Critères d'acceptation (Definition of Done)
- Le comportement interdit est bloqué côté serveur (pas seulement caché côté UI).
- Les cas d'erreur sont explicites (pas de 500 évitable).
- Les tests couvrent le cas critique.
- Lint/tests/build passent.
- README/docs mis à jour si la config ou le comportement change.
- Aucun secret, aucun fichier généré inutile, aucune action destructive DB.

## Format de rapport attendu
- **Objectif**.
- **Changements** (fichiers/flux).
- **Preuves** (tests/lint/build, cas d'accès vérifiés).
- **Risques restants / non fait** (honnête).
- **Prochaine étape** (P0 suivante).