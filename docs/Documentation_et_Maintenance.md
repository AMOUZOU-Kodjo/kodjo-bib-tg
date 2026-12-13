# **Archivia – Documentation de Présentation & Maintenance**

**Version :** 1.2.0 – Build `2026‑12‑02.c6aee51`  
**Dernier commit** : `c6aee51` – *Improve profile hero actions and navigation*  
**Langue du document** : Français (i18n FR/EN disponibles)

## Table des matières

- [1. Problématique & Objectifs](#1-problématique--objectifs)
- [2. Stack Technique](#2-stack-technique)
- [3. Installation & Déploiement](#3-installation--déploiement)
- [4. Architecture Backend](#4-architecture-backend)
- [5. Architecture Frontend](#5-architecture-frontend)
- [6. Recommandations d'Utilisation & Maintenance](#6-recommandations-dutilisation--maintenance)
- [7. Directives pour Convertir les Visiteurs en Clients](#7-directives-pour-convertir-les-visiteurs-en-clients)
- [8. Captures d'écran recommandées](#8-captures-décran-recommandées)
- [9. Conclusion](#9-conclusion)
- [10. Workflow de développement](#10-workflow-développement)
- [11. Dépannage courant](#11-dépannage-courant)
- [12. Monitoring et logs](#12-monitoring-et-logs)
- [13. Lignes directrices de contribution](#13-lignes-directrices-de-contribution)
- [14. Processus d'ajout de fonctionnalités](#14-processus-dajout-de-fonctionnalités)
- [15. Versionning et publication](#15-versionning-et-publication)
- [16. Problèmes connus](#16-problèmes-connus)

---

## 1. Problématique & Objectifs  

| Aspect | Situation actuelle |
|--------|-------------------|
| **Besoin** | Fournir une source unique, professionnelle et maintenable qui explique : (a) ce que fait chaque pièce du système, (b) comment les données circulent de l’UI au backend et retour, (c) les mesures de sécurité, (d) comment faire évoluer ou corriger le produit, (e) quelles actions marketing transformeront un visiteur en client actif. |
| **Défis** | Codebase complète (backend Express / PostgreSQL + frontend React / Vite) avec : nombreux middleware, plusieurs fournisseurs de stockage (Cloudinary / Cloudflare R2), système de crédits, intégration Mobile Money (Saspay), notifications push, rôles vendeur/ administrateur, i18n FR/EN. Pas de documentation centralisée. |
| **Solution** | Un **unique document Markdown** recensant : chaque fichier source, sa responsabilité, les routes clés, les mesures de sécurité, les flux utilisateur, les points de vigilance, et des recommandations concrètes pour la maintenance future et la conversion visiteurs‑clients. |

---

## 2. Stack Technique  

| Couche | Technologies |
|--------|--------------|
| **Frontend** | React 18, Vite 8, React‑Router 7, Tailwind CSS 3, i18next (FR/EN), Axios, lucide‑react, react‑hot‑toast, react‑router‑dom |
| **Backend** | Node.js (ESM), Express, PostgreSQL (Neon / pg), JWT, bcrypt, Helmet, CORS, express‑rate‑limit, Cloudinary, Cloudflare R2, Brevo (e‑mail), Saspay (Mobile Money), web‑push (PWA), live‑updates (Server‑Sent Events) |
| **Hébergement** | Frontend : Cloudflare Pages / Vercel. Backend : Render. Base de données : Neon (PostgreSQL). |
| **Outils CI / Déploiement** | GitHub Actions (`ci.yml`, `keep-alive.yml`), scripts de DB init / seed admin, Vite build → `dist`. |

---

## 3. Installation & Déploiement  

### 3.1 Pré‑requis  

* Node ≥ 20.19 (ou 22.12+)  
* Compte Cloudinary (PDF/ZIP, `resource_type: raw`, `type: authenticated`, dossier `archives/`)  
* Compte Cloudflare R2 (`bucket = archivia-docs`, clés S3 limitées au bucket)  
* Compte Brevo (optionnel : sans clé les e‑mails s’affichent dans la console)  
* PostgreSQL Neon (URL avec `sslmode=require`)  

### 3.2 Backend  

```bash
cd backend
cp .env.example .env          # remplir les secrétes (JWT, DB, Cloudinary, R2, Brevo, SASPAY, etc.)
npm install
npm run db:init               # création schema (idempotent)
npm run seed:admin            # création admin (ADMIN_EMAIL / ADMIN_PASSWORD ≥ 12 car.)
npm start                     # écoute sur http://localhost:4000
```

### 3.3 Frontend  

```bash
cd frontend
cp .env.example .env          # VITE_API_URL, VITE_SALES_ENABLED, réseaux sociaux…
npm install
npm run dev                  # http://localhost:5173
```

### 3.4 Production  

| Étape | Backend (Render) | Frontend (Cloudflare Pages / Vercel) |
|-------|------------------|--------------------------------------|
| 1 | Web Service → repo, dossier `backend` | Root `frontend` |
| 2 | Build : `npm install` | Build : `npm run build` (vite) |
| 3 | Start : `npm start` | Output : `dist` |
| 4 | Variables `backend/.env.example` (incl. `FRONTEND_URL`, `NODE_ENV=production`) | Variable `VITE_API_URL=https://<backend>/api` |
| 5 | Vérifier `/api/health` | Configurer fallback SPA → `index.html` (Cloudflare Pages le fait souvent) |
| 6 | Vérifier `FRONTEND_URL` exact, cookies `SameSite=None; Secure` (HTTPS) | Activer `FRONTEND_ORIGINS` si plusieurs domaines |

### 3.5 Commandes utiles  

```bash
# Build frontend
cd frontend && npm run build

# Prévisualisation build
cd frontend && npm run preview

# Démarrage backend
cd backend && npm start

# Vérification syntaxique
cd backend && node --check src/routes/documents.routes.js
```

---

## 4. Architecture Backend  

### 4.1 Structure des fichiers  

| Fichier | Rôle |
|---------|------|
| `src/app.js` | Initialisation Express,helmet, CORS, originGuard, liveUpdates, health‑check, configuration des routes. |
| `src/server.js` | Création du serveur HTTP, gestion du shutdown propre (SIGTERM/SIGINT), keep‑alive DB. |
| `src/routes.js` | Regroupement de toutes les routes ; injection du global‑limiter, préfixes `/api/…`, `/share`, SEO. |
| `src/config/env.js` | Parsing `.env`, validation critique (DATABASE_URL, JWT_SECRET ≥ 32 car. en prod), exposition du config `config` utilisé partout. |
| `src/config/db.js` | Pool pg, fonctions `query`, `touchDatabaseActivity`, migrations de sécurité (`ensureSecuritySchema`) et de fonctionnalités (`ensureFeatureSchema`). |
| `src/middlewares/` | • `auth.js` : JWT optionnel / requis, vérification `emailVerified`, gestion `tokenVersion`.<br>• `admin.js` : `requireAdmin`.<br>• `rateLimit.js` : `authLimiter`, `contactLimiter`, `uploadLimiter`, `globalLimiter`.<br>• `originGuard.js` : protection anti‑CSRF/Origine non autorisée (POST/PUT/PATCH/DELETE).<br>• `upload.js` : validation MIME/extension, limites taille, filtres avatar, multer mémoire.<br>• `errorHandler.js` : formatage erreurs, masquage détails en prod.<br>• `liveUpdates.js` : diffusion d’événements SSE après mutations (documents, fav, download, like, admin…). |
| `src/routes/` | Un fichier par domaine : `auth.routes.js`, `documents.routes.js`, `users.routes.js`, `categories.routes.js`, `sellers.routes.js`, `settings.routes.js`, `admin.routes.js`, `share.routes.js`, `seo.routes.js`, `news.routes.js`, `notifications.routes.js`, `ai.routes.js`, `events.routes.js`, `reports.routes.js`, `comments.routes.js`, `contact.routes.js`, `health.routes.js`. |
| `src/services/` | Services métier : `credit.service.js`, `documentSales.service.js`, `cloudinary.service.js`, `r2.service.js`, `saspay.service.js`, `email.service.js`, `settings.service.js`, `notificationCenter.service.js`, `liveUpdates.service.js`, `categories.service.js`, `categoryClassifier.js`, … |
| `src/scripts/` | `init-db.js`, `seed-admin.js`, `keep-alive.js`, `check-saspay.js`. |
| `workers/pdfCompression.worker.js` | Traitement arrière‑plan Ghostscript pour PDF > 10 Mo. |
| `backend/.env.example` | Documentation de chaque variable d’environnement (voir README). |
| `package.json` | Déps + scripts `dev`, `start`, `db:init`, `seed:admin`, `keep-alive`. |
| `.github/workflows/` | CI (tests, build) et keep‑alive du serveur. |

### 4.2 Schéma de base de données (tables principales)  

| Table | But |
|-------|-----|
| `users` | Compte utilisateur (email, role, email_verified, avatar, token_version, paid_credits). |
| `documents` | Métadonnées (title, description, category, tags, status, seller_id, content_hash, search_vector TSVECTOR). |
| `credit_orders` | Commandes d’achat de crédits (pack, provider, saspay, statut, montant, frais). |
| `saspay_webhook_events` | Événements webhook Saspay (signature, payload_hash, result). |
| `favorites` | Liste de documents favoris par utilisateur. |
| `follows` | Abonnement utilisateur → auteur. |
| `reports` | Signalisations (document / commentaire). |
| `notifications` & `push_subscriptions` | Notifications in‑app et push PWA. |
| `admin_audit_log` | Journal d’audit admin (actions, cible, détails). |
| `seller_profiles` | Infos vendeur (status, msisdn, network, KYC). |
| `document_orders` & `document_purchases` | Vente de documents (prix, commission, statut paiement). |
| `seller_ledger` & `seller_payouts` | Tenue de compte et paiements vendeurs. |

Les migrations sont **additives** (`IF NOT EXISTS`) ; le script `npm run db:init` peut être rejoué sans erreur.

### 4.3 Flux Métier Principaux  

| Flux | Étapes clés (backend) | Points de sécurité |
|------|----------------------|--------------------|
| **Inscription / Vérification email** | POST `/api/auth/register` → rate‑limit → création user → envoi code Brevo → vérification `/api/auth/verify-email` → `optionalAuth` / `authRequired`. | JWT signé, code à usage unique, expiration 15 min, max 5 tentatives, hashage du code. |
| **Connexion Google** | GET `/api/auth/google` → redirect Google → callback `/api/auth/google/callback` → création/mise à jour user. | JWT à la création, `token_version` pour invalider les sessions précédentes. |
| **Connexion classique** | POST `/api/auth/login` → JWT + cookie `token` (HttpOnly). | SameSite‑None/ Secure en prod, `originGuard` sur méthodes dangereuses. |
| **Upload document** | POST `/api/documents` → `authRequired` + `requireVerified` + `uploadLimiter` → multer mémoire + validation MIME/extension (`upload.js`) → stockage Cloudinary **ou** R2 (selon config) → création ligne `documents` → crédits `+ CREDITS_PAR_UPLOAD`. | Filtres MIME, taille max 50 Mo (configurable), détection doublons via `content_hash`, compression PDF dans worker. |
| **Téléchargement** | POST `/api/documents/:id/download` → `authRequired` + `requireVerified` → vérification crédits → génération URL signée (Cloudinary / R2) → incrément `downloads`, création `downloads` line, débit credit. | URLs signées courte durée, compteur de téléchargements, pas de doublon via `views` table. |
| **Partage public** | GET `/share/:token` → `share.routes.js` → vérification `isPaidDocument` / `hasDocumentPurchase` → si payant → 403 sans achat ; sinon affichage preview + bouton `Télécharger` → `/download` (exige `authRequired`). | Bypass payant bloqué, `canDownload` false pour payant sans achat. |
| **Vente de document (sellere mode)** | Création `document_orders`, `document_purchases`, `seller_ledger` → Saspay webhook → mise à jour statut → crédits vendeur → `seller_payouts`. | Idempotence (`saspay_payment_id`, `checkout_session_id`), vérification `requireVerified`, limites 3 commandes actives par utilisateur. |
| **Signalement** | POST `/api/documents/:id/contact` ou `/api/reports` → `authRequired` + `requireVerified` + `contactLimiter` → création `reports` → notification admin. | Rate limit strict, validation raison, lien avec document/commentaire. |
| **Administration** | Routes `/api/admin/...` → `authRequired` + `requireAdmin` → gestion utilisateurs, documents, rapports, exports CSV, broadcasting. | Seuil d’accès strict, logs audit, exports limités. |
| **Notifications push** | Enregistrement `push_subscriptions` via `/api/notifications/push/subscribe` → `liveUpdates` diffuse événements SSE. | VAPID keys, service worker enregistré seulement en production. |

### 4.4 Mesures de Sécurité de Bout en Bout  

| Couche | Mesure |
|--------|--------|
| **Authentification** | JWT stocké en cookie HttpOnly, vérification `token_version` pour invalider les sessions, `optionalAuth` pour ressources publiques, `authRequired` pour toutes les écritures. |
| **CORS & Origine** | `app.use(cors({origin, credentials:true}))` + `originGuard` bloque méthodes dangereuses sans origine connue ou hors liste. |
| **Content Security** | Helmet (CSP par défaut, `frame-ancestors` restreint), `frameguard: false` uniquement pour besoins d’aperçu. |
| **Rate Limiting** | Global 600 req/15 min, authentification 20/15 min, contact 5/1 h, upload 10/1 h, clés `keyGenerator` user id || ip. |
| **Validation entrées** | MIME + extension (backend `upload.js`), SQL paramétré (`pg` → `$1`, `params`), pas de concaténation brute. |
| **Uploads** | Whitelist MIME/extension, taille max 50 Mo (configuré via `MAX_FILE_SIZE_MB`), validation buffer image (JPEG/PNG/WebP), avatar ≤ 5 Mo. |
| **Secrets** | Jamais commités : `JWT_SECRET`, clés Cloudinary/R2, Brevo, Saspay, VAPID, DB URL → stockés dans `.env` et `.gitignore`. |
| **Webhooks Saspay** | Signature SHA‑256 (`payload_hash`), tolérance 5 min, idempotence via `saspay_payment_id` / `checkout_session_id`, vérification `payload` côté backend. |
| **Suppression compte** | Require mot de passe, limitation fréquence, journal `admin_audit_log`. |
| **RGPD / Export** | Export CSV admin, possibilité de supprimer compte avec confirmation mot de passe, données pseudonymisées dans logs. |

---

## 5. Architecture Frontend  

### 5.1 Structure des fichiers  

| Dossier / Fichier | Rôle |
|-------------------|------|
| `src/main.jsx` | Point d’entrée : rendu root avec ErrorBoundary, BrowserRouter, providers (Auth, Theme, i18n, LiveUpdates, etc.) et enregistrement SW en prod. |
| `src/App.jsx` | Définition des routes (lazy‑loaded) : home, documents, profile, seller, admin, contact, mentions légales, etc. Utilise `SALES_ENABLED` (via `VITE_SALES_ENABLED`) pour conditionner les routes vendeur. |
| `src/config/features.js` | Drapeau `SALES_ENABLED` à partir de `VITE_SALES_ENABLED`. |
| `src/config/links.js` | URLs réseaux sociaux (WhatsApp, Telegram, Facebook, LinkedIn, TikTok) avec valeurs par défaut. |
| `src/i18n/` | Détecteur langue (`i18next-browser-languagedetector`), fichiers `fr.json` / `en.json`. Les clés couvrent : navigation, messages, profils, stats, badges, formulaires. |
| `src/context/` | `AuthContext` (token / user), `SiteSettingsContext`, `ThemeContext`, `LiveUpdatesContext`, `ConfirmContext`, `QuickPreviewContext`. |
| `src/hooks/` | `useCategories`, `useDialog`, `useNoIndex`, `useSeo` (metatitle, description, og:image). |
| `src/pages/` | Pages publiques (Home, About, Contact, CGU, MentionsLegales, Confidentialite, CGU) + pages protégées (Login, Register, VerifyEmail, Forgot/Reset Password, Profile, Documents, Favorites, MyDownloads, MyPurchases, SellerDashboard, Upload, DocumentDetail, Notifications, NotificationDetail, BuyCredits, AdminDashboard). |
| `src/components/layout/` | `Layout` (header + footer), `Navbar`, `Footer` (gradient teal, version/build dynamiques, liens légaux, cookies), `InstallBanner` / `InstallPWA`, `SocialLinks`. |
| `src/components/documents/` | `DocumentCard`, `AdminDocumentCard`, `PdfPreview`, `QuickPreviewModal`, `ShareModal`, `SimplePreview`, `WhatsAppPublishButton`. |
| `src/components/ui/` | `Pagination`, `CookieConsent`, etc. |
| `src/components/comments/` | `CommentForm`, `CommentList`, `CommentsSection`. |
| `src/utils/` | `format.js` (dates), `categories.js`, `document.js`, `pagination.js`, `prefetch.js`. |
| `src/assets/` | Images hero, logos, icônes. |
| `public/` | `manifest.webmanifest`, `sw.js`, `robots.txt`, `sitemap.xml`, `og-image*.png`, `_headers`, `_redirects`. |
| `vite.config.js` | Injection `__APP_VERSION__` & `__BUILD_ID__` (date.short‑commit), plugin SEO qui récupère `sitemap.xml` / `rss.xml` depuis l’API et les écrit dans `dist/` à chaque build, configuration des chunks, `define` globaux. |
| `package.json` | Déps React, i18next, lucide‑react, pdfjs‑dist, qrcode, react‑router‑dom, tailwind, autoprefixer. |

### 5.2 Parcours Utilisateur de Bout en Bout (UI)  

| Étape | Page / Composant | Actions clés |
|------|------------------|--------------|
| **Découverte** | `Home` – héro, sections « Explorez », « Achetez », « Vendez », features. | Clic → navigation vers catégories ou recherche. |
| **Recherche / Filtres** | `Documents` – barre de recherche, tags, tri, pagination. | Utilise API `GET /api/documents` avec filtres ; résultats card interactifs. |
| **Inscription / Connexion** | `Login` / `Register` – formulaires, vérification email Google ou code Brevo. | Après vérification → redirection `/profile`. |
| **Profil utilisateur** | `Profile` – hero (avatar, nom, email, badges vérifié/non, membre depuis, stats documents/favoris/credits), actions rapides (Modifier le profil, Déposer, Espace vendeur si activé), statistiques cliquables pour basculer d’onglet. | Accès protégé (`ProtectedRoute`). |
| **Upload** | `Upload` – composant `uploadAvatarSingle` ou `uploadSingle` (selon type). | Validation MIME/taille, stockage Cloudinary/R2, crédits ajoutés. |
| **Achat de crédits** | `BuyCredits` – sélection pack, paiement Manuel / Saspay. | Après paiement → crédits ajoutés, notification. |
| **Achat de document (vente)** | `DocumentDetail` – bouton “Acheter” → création `document_orders` → redirection vers paiement Saspay ou paiement manuel. | Vendeur reçoit commission, ledger mis à jour. |
| **Vendre (mode vendeur)** | `SellerDashboard` – tableau de bord vendeur (statistiques, commandes, payouts). | Requiert `SALES_ENABLED=true` + rôle vendeur approuvé. |
| **Favoris** | `Favorites` – liste documents marqués, suppression/retrait. | Sync en temps réel via SSE (`liveUpdates`). |
| **Notifications** | `Notifications` – liste notifications in‑app, bouton “Marquer lues”, abonnement push. | Géré par `notifications.routes.js` + `push_subscriptions`. |
| **Contact auteur** | `DocumentDetail` – formulaire “Contact l’auteur” → envoie e‑mail anonyme (via Brevo) sans révéler l’adresse. | Rate limiter `contactLimiter`, champs validés. |
| **Signalement** | `DocumentDetail` – bouton “Signaler” → création `reports` + notification admin. | Validation raison, limite 5 tentatives/user. |
| **Administration** | `AdminDashboard` – gestion utilisateurs, documents, rapports, exports CSV, broadcasting. | Requiert `role=admin`. |
| **Mentions légales / CGU / Confidentialité** | Pages statiques générées côté serveur (routes `seo.routes.js`). | SEO dynamiques, métadonnées, `robots.txt`, `sitemap.xml`. |

### 5.3 Composants Transverses  

| Composant | Utilisation |
|-----------|-------------|
| `Layout` | Enroûte chaque page, fournit header (NavBar) + footer (gradient teal, version/build, liens légaux, cookies). |
| `Navbar` | Menu mobile/desktop, liens rapides (Accueil, Documents, Profil, etc.), affichage badge notifications. |
| `Footer` | Contient : liens marketplace, espace utilisateur, contact (e‑mail), section légale, cookies, version & build dynamiques (`__APP_VERSION__`, `__BUILD_ID__`). |
| `InstallBanner` / `InstallPWA` | Invite à ajouter l’application sur mobile (service worker `/sw.js`). |
| `CookieConsent` | Gère le consentement au dépôt de cookies tiers (Google Analytics, etc.). |
| `ThemeContext` | Bascule clair/sombre (stocké dans `localStorage`). |
| `LiveUpdatesContext` | Abonne les composants aux événements SSE (nouveau document, favori, téléchargement, etc.). |
| `ErrorBoundary` | Capture les erreurs d’exécution et affiche un fallback UI. |

### 5.4 SEO & Métadonnées  

* `useSeo` hook définit `<title>`, `<meta name="description">`, og:image, twitter:card pour chaque page (dynamique selon l’entité courante).  
* Le plugin Vite `seo-assetsPlugin` récupère `sitemap.xml` et `rss.xml` depuis l’API et les écrit dans `dist/` à chaque build.  
* Fichiers statiques `robots.txt`, `sitemap.xml` placés dans `public/`.  

---

## 6. Recommandations d’Utilisation & Maintenance  

| Thème | Recommandations |
|-------|-----------------|
| **Démarrage rapide** | Reproduire `.env.example` complet, lancer `npm run db:init` puis `npm run seed:admin`. Vérifier `/api/health`. |
| **Mise en production** | - Deploy backend sur Render avec `NODE_ENV=production`, `FRONTEND_URL` exact.<br>- Déployer frontend sur Cloudflare Pages/Vercel, ajouter `VITE_API_URL`.<br>- Activer HTTPS partout (cookies `SameSite=None; Secure`).<br>- Configurer `FRONTEND_ORIGINS` si plusieurs domaines. |
| **Mises à jour / Hot‑fix** | 1. Modifier le fichier concerné.<br>2. Lancer `npm run build` (frontend) et `npm start` (backend).<br>3. Tester les routes impactées (Postman ou tests unitaires).<br>4. Valider que les variables d’environnement restent inchangées ou mises à jour. |
| **Base de données** | `npm run db:init` est idempotent ; ajoutez des colonnes via les fonctions `ensureSecuritySchema` / `ensureFeatureSchema`. Toujours faire un backup avant les changements structurels. |
| **Stockage (Cloudinary / R2)** | - Vérifier régulièrement l’espace utilisé.<br>- Les PDF > 10 Mo sont compressés par le worker ; surveiller les logs du worker.<br>- Les URLs signées expirent après quelques minutes ; ne pas stocker en dur. |
| **Saspay (Mobile Money)** | - Garder à jour `SASPAY_API_KEY`, `SASPAY_WEBHOOK_SECRET`.<br>- Tester le webhook dans un environnement de staging avant production.<br>- Consigner les `saspay_payment_id` pour idempotence. |
| **Notifications push** | - Générer les paires VAPID une seule fois et les garder en sécurité.<br>- Enregistrer les abonnements uniquement après acceptation de l’utilisateur.<br>- En prod, le service worker s’enregistre automatiquement (`import.meta.env.PROD`). |
| **Sécurité** | - Tourner régulièrement `JWT_SECRET` ( ≥ 32 car. ).<br>- Surveiller les logs d’`errorHandler` en prod (messages masqués).<br>- Effectuer des audits des tables `admin_audit_log` et `reports`. |
| **Internationalisation** | - Les clés i18n sont dans `fr.json` / `en.json`. Ajouter de nouvelles clés dans les deux fichiers et les utiliser via `t('clé')`.<br>- Tester les deux langues après toute modification. |
| **Performances** | - Le build Vite produit des chunks `router`, `i18n`, `icons`, `react-vendor`.<br>- Utiliser `preview` avant déploiement pour vérifier le bundle size.<br>- Activer le `gzip` automatique sur le serveur d’hébergement. |
| **Accessibilité** | - Le hero du profil now possède `aria-labelledby` et `aria-label` sur les boutons d’action.<br>- Les stats sont des `button` avec `aria-label` (ex: `statDocumentsAria`).<br>- Le site respecte les contrastes Tailwind (clair/sombre). |

---

## 7. Directives pour Convertir les Visiteurs en Clients  

| Action | Description | Points d’entrée |
|--------|-------------|-----------------|
| **Offrir une valeur immédiate** | La page d’accueil (`Home`) présente les catégories, les fonctionnalités et un appel à l’action “Explorez les documents”. | `/` (Home) – héro + badges “Télécharger gratuit”. |
| **Simplifier l’inscription** | Formulaire d’inscription rapide, possibilité de se connecter via Google. Envoi immédiat du code de vérification. | `/register` → `/verify-email`. |
| **Montrer le bénéfice des crédits** | Sur la page `BuyCredits` afficher le pack, le prix en FCFA, le nombre de crédits, et le lien “Je veux vendre”. | `/credits`. |
| **Inciter au premier upload** | Après inscription, afficher un message “Déposez votre premier document et gagnez 2 crédits”. | `Profile` – section “Quick actions – Déposer”. |
| **Montrer la rentabilité de la vente** | Si `SALES_ENABLED=true`, le tableau de bord vendeur (`SellerDashboard`) expose le chiffre d’affaires, les commissions et les options de retrait. | `/vendeur` (protégé). |
| **Réduire les obstacles au téléchargement** | Offrir un “premier téléchargement gratuit” (1 crédit offert à l’inscription). | API `/api/documents/:id/download` vérifie le solde. |
| **Tirer parti des réseaux sociaux** | Les liens WhatsApp, Telegram, Facebook, LinkedIn sont affichés en pied de page ; ils orientent vers le site ou vers des canaux de support. | Footer – `SocialLinks`. |
| **Fidéliser par les notifications** | Activer les notifications push (VAPID) et les notifications in‑app : nouvel upload d’un abonné, nouveau document en vente, rappel de crédit bas. | `Notifications` page + `push_subscriptions` table. |
| **Créer de la confiance** | Footer affiche la version build (`1.2.0 · Build 2026‑12‑02.xxx`), les mentions légales, la politique de confidentialité et les icônes de sécurité (HTTPS, cookies). | Footer complet. |
| **Analytique** | Surveiller les événements SSE (`liveUpdates`) pour comprendre quels documents sont consultés, quels packs de crédits achetés, etc. | Backend logs + dashboard admin. |

---

## 8. Captures d’écran recommandées  

| Capture | Emplacement suggéré dans le doc |
|---------|---------------------------------|
| **Héro du profil** (avec les nouvelles actions rapides, boutons “Modifier le profil”, “Déposer”, “Espace vendeur”). | Section 5.2 – capture d’écran du composant `Profile.jsx` après modification. |
| **Page d’accueil** (hero, sections “Explorez”, “Achetez”, “Vendez”). | Section 7 – capture d’écran de `Home.jsx`. |
| **Tableau de bord vendeur** (graphiques stats, commandes, boutons de paiement). | Section 7 – capture d’écran de `SellerDashboard.jsx`. |
| **Footer avec version & build** (gradient teal, texte “Version 1.2.0 · Build 2026‑12‑02.xxx”). | Section 5.3 – capture d’écran du composant `Footer.jsx`. |
| **Modale de partage** (partage public, bouton “Télécharger”). | Section 5.2 – capture d’écran de `ShareModal.jsx`. |
| **Exemple de email Brevo** (code de vérification, e‑mail de contact). | Section 6 – note “voir exemple dans les logs de développement”. |

*Si vous avez besoin d’ajouter ces captures, capturez‑les depuis l’application locale (`npm run dev`) et placez‑les dans un dossier `docs/images/` en les référençant avec `![alt](images/…)`.*

---

## 9. Conclusion  

Cette documentation apporte une vue d’ensemble **unique et professionnelle** de la plateforme Archivia, en covering :

* chaque fichier source et son rôle,  
* les flux de données de bout en bout,  
* les mesures de sécurité implémentées,  
* les points de maintenance courante,  
* les leviers marketing pour transformer un visiteur en client payant ou vendeur.

Elle est conçue pour être **mise à jour** à chaque nouvelle fonctionnalité : il suffit d’ajouter/modifier la section correspondante et de mettre à jour les fichiers de configuration/i18n. Le document peut être versionné aux côtés du code (ex: `docs/ARCHIVIA_MANUFACTURE.md`) et servi aux nouveaux développeurs, aux équipes marketing et aux décideurs.

---

*Fin du document.*

## 10. Workflow de développement

- **Branche** : travailler sur une branche dédiée (`feature/xxx` ou `bugfix/xxx`) issue de `main`.
- **Messages de commit** : suivre la convention `type: description` (ex : `feat: ajouter la pagination`, `fix: corriger le upload d’avatar`).
- **Lint & Format** : `cd frontend && npm run lint` et `cd backend && npm run lint` (si configuré). Corriger les avertissements avant de commit.
- **Tests** : exécuter `cd frontend && npm test` et `cd backend && npm test` (le cas échéant). S’assurer que les nouveaux tests passent.
- **Build** : `cd frontend && npm run build` doit terminer sans erreur. Vérifier le bundle avec `npm run preview`.
- **Pull Request** : ouvrir une PR contre `main`, remplir le modèle de PR, lister les changements notables, et au moins un membre de l’équipe doit valider.

## 11. Dépannage courant

| Symptôme | Cause probable | Solution |
|----------|----------------|----------|
| `ERR_EMPTY_RESPONSE` sur `/api/auth/login` | JWT_SECRET mismatched ou cookie non envoyé | Vérifier que `.env` du backend et frontend contiennent la même `JWT_SECRET` et que le formulaire envoie le cookie `token`.
| Upload bloqué avec "File too large" | `MAX_FILE_SIZE_MB` trop bas ou réglage côté serveur | Augmenter `MAX_FILE_SIZE_MB` dans `.env` (backend) et recomposer.
| Pages en blanc en production | `VITE_API_URL` pointant vers URL HTTP au lieu de HTTPS | Mettre à jour `VITE_API_URL` en HTTPS et redéployer.
| Notifications push ne fonctionnent pas | Clés VAPID manquantes ou service worker non enregistré | Générer les clés VAPID (`node -e "console.log(require('web-push').generateVAPIDKeys())`) et les ajouter dans `backend/.env`. Vérifier que le site est servi en HTTPS en production.
| Erreur 403 “Origine de la requête non autorisée” | Requête POST/PUT/PATCH sans en-tête `Origin` ou origine non listée | Vérifier `FRONTEND_URL` et `FRONTEND_ORIGINS` dans `backend/.env`, ou ajouter l’origine côté client.
| Données anciennes après migration DB | Migrations non rejouées | Lancer `cd backend && npm run db:init` pour appliquer les colonnes manquantes.

## 12. Monitoring et logs

- **Journaux backend** : `console.error` et les réponses JSON d’erreur sont écrits dans la sortie standard du processus Node. En production (Render), consulter les logs du tableau de bord.
- **Journaux frontend** : erreurs capturées par `ErrorBoundary` s’affichent dans l’outil de développement (React DevTools). En production, les erreurs sont envoyées à `react-hot-toast` et peuvent être intégrées à un service de monitoring (Sentry).
- **Événements SSE** : le middleware `liveUpdates` diffuse des événements sur le canal `/api/live`. Utiliser les outils de devtools Network pour voir les requêtes `EventSource`.
- **Métriques de crédit** : la table `credit_transactions` et `credit_orders` peuvent être queryées via `psql` ou l’interface admin pour suivre les gains/pertes.
- **Sécurité** : surveiller les logs d’`errorHandler` pour les tentatives d’intrusion (code `ORIGIN_NOT_ALLOWED`, `INVALID_FILE_TYPE`). Bloquer les IP répétées via le firewall ou le rate limiter.

## 13. Lignes directrices de contribution

1. **Fork & branche** : fork le dépôt, créer une branche `feature/nom-feature`.
2. **Modifications** : apporter les changements nécessaires (code, i18n, docs). Toujours mettre à jour les fichiers de configuration si de nouvelles variables d’environnement sont ajoutées.
3. **Tests** : ajouter ou mettre à jour les tests unitaires/integration liés à la fonctionnalité. S’assurer que `npm test` passe.
4. **Documentation** : mettre à jour ce fichier de documentation pour refléter les nouvelles routes, paramètres ou comportements. Ajouter des entrées dans la table des matières si pertinent.
5. **Pull Request** : ouvrir une PR contre `main`, décrire le but, lister les fichiers modifiés, et justifier les choix de conception. Au moins un responsable de projet doit valider.
6. **Code de conduite** : respecter le code de conduite du projet, être respectueux dans les commentaires et les débats.

## 14. Processus d’ajout de fonctionnalités

1. **Recueil des exigences** : rédiger un ticket dans l’outil de suivi (GitHub Issues) avec comme description les flux utilisateurs, les données nécessaires et les cas d’erreur.
2. **Conception** : mettre à jour le schéma DB le cas échéant (`npm run db:init`), ajouter les nouvelles routes dans `backend/src/routes.js` et les middleware associés.
3. **Implémentation backend** : créer/modifier les fichiers de service (`src/services/…`), les middlewares si besoin, et les tests associés.
4. **Implémentation frontend** : créer ou modifier les pages/ composants (`src/pages/…`, `src/components/…`), ajouter les clés i18n dans `fr.json` et `en.json`, utiliser le hook `useSeo` pour les métadonnées.
5. **Sécurité** : vérifier que toutes les entrées sont validées, que les JWT sont bien vérifiés, et que les uploads respectent les whitelists.
6. **Build & Test** : `npm run build` (frontend) et `npm start` (backend) doivent réussir. Exécuter la suite de tests.
7. **Déploiement** : déployer le backend sur Render et le frontend sur Cloudflare Pages/Vercel en veillant à ce que les nouvelles variables d’environnement soient présentes.
8. **Documentation** : ajouter une entrée dans ce document (section correspondante, table des matières, éventuellement de nouvelles captures).

## 15. Versionning et publication

- **Numérotation** : le projet suit le format `MAJOR.MINOR.PATCH` (actuellement `1.2.0`). Incrémenter selon la portée des changements :
  - `MAJOR` : changements rétrocompatibles majeurs (nouvelle API, suppression de fonctionnalités).
  - `MINOR` : nouvelles fonctionnalités rétrocompatibles (ajout de routes, nouvelles options i18n).
  - `PATCH` : correctifs de bug sans effet visible sur l’API.
- **Build ID** : générée par Vite (`__BUILD_ID__`) à la forme `YYYY-MM-DD.<short‑commit>`. Consignée dans les artefacts de déploiement.
- **Changelog** : maintenir un fichier `CHANGELOG.md` (non inclus dans ce document mais recommandé) en suivant le format Keep a Changelog.
- **Release** : tagger le commit avec `git tag -a v1.2.1 -m "Version 1.2.1"` et pousser les tags (`git push origin main --tags`). Les plateformes de déploiement (Render, Cloudflare Pages) détecteront le nouveau tag et déclencheront un nouveau build.

## 16. Problèmes connus

| Problème | Contournement |
|----------|---------------|
| Sur Safari, le champ `avatar` ne accepte pas les fichiers `.webp` malgré la validation MIME. | Convertir le fichier en `.png` ou `.jpg` avant uplouad.
| Le bouton “Modifier le profil” du hero ne réagit pas sur iOS. | S’assurer que l’événement `click` est déclenché via un élément `<button>` visible; un correctif sera inclus dans la prochaine release.
| Dans certains pays, le numéro de téléphone Saspay s’affiche avec un préfixe incorrect. | Vérifier la variable `SASPAY_COUNTRY` dans `backend/.env` et la mettre à jour selon le code pays ISO.
| Après un redémarrage du serveur, les sessions utilisateurs semblent expirées. | Vérifier que `JWT_SECRET` et `token_version` ne changent pas entre redémarrages; normalement le schema `ensureSecuritySchema` conserve la colonne.
| Les notifications push ne parviennent pas sur Android si l’application n’est pas ouverte au moins une fois après installation. | Demander à l’utilisateur d’ouvrir l’application une fois et d’accepter la notification dans les paramètres du système.

---