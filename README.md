# Archivia — bibliothèque et marketplace de documents

Archive collaborative de documents (PDF, Word, Excel, PowerPoint, TXT) avec comptes vérifiés, dépôt, recherche, crédits de téléchargement, commentaires, likes, favoris, abonnements, partage, signalements, notifications et administration. Archivia intègre aussi une **marketplace de documents** (espace vendeur, ventes, commissions et retraits), la **connexion Google**, des **paiements SasPay** (mobile money et carte), un **assistant IA**, une mesure d'audience sans cookie et une **PWA** installable.

## Stack

- Frontend : React 18, Vite 8, Tailwind CSS, React Router 7, Axios, i18next (FR/EN).
- Backend : Node.js, Express, PostgreSQL, JWT, Cloudinary, Cloudflare R2, Brevo.
- Paiements : SasPay (checkout, mobile money, webhooks signés, retraits vendeurs). Un mode manuel reste disponible en secours.
- Services optionnels : Google OAuth, Gemini (IA), OpenAlex (recherche scientifique), Turnstile, Telegram, notifications push VAPID.
- Hébergement prévu : Cloudflare Pages / Vercel pour le frontend, Render pour le backend, Neon pour PostgreSQL.

## Fonctionnalités principales

- Inscription et connexion avec vérification d'e-mail par code, ou connexion Google (OAuth).
- Upload sécurisé vers Cloudflare R2 (nouveaux documents) et Cloudinary (documents existants), avec contrôle MIME + extension, compression PDF en arrière-plan et aperçus DOCX/XLSX/PPTX/TXT/CSV.
- Recherche plein texte, catégories hiérarchiques, tags (5 maximum) et tri.
- Crédits : chaque upload rapporte des crédits, chaque nouveau téléchargement en consomme, avec historique complet (y compris ajustements administrateur).
- Marketplace : candidature vendeur, documents payants, commandes, commission plateforme, grand livre et demandes de retrait (SasPay).
- Paiements SasPay : checkout, paiement mobile money, vérification, webhooks idempotents et retraits vendeurs.
- Assistant IA (recherche et reformulation) et recherche scientifique OpenAlex, désactivables sans clé.
- Likes, vues dédoublonnées, commentaires, favoris, abonnements.
- Contact de l'auteur sans exposer son adresse e-mail.
- Documents publics ou privés, liens de partage révocables.
- Notifications in-app et push PWA optionnelles, mise à jour en direct par SSE.
- Suppression définitive du compte et de ses données depuis le profil.
- Administration : utilisateurs, documents, signalements, catégories, vendeurs, retraits, paramètres, journal d'audit, actions groupées, statistiques et exports CSV.
- SEO : métadonnées dynamiques, pré-rendu des pages publiques, `robots.txt`, `sitemap.xml`, `rss.xml`, pages de partage personnalisées et interface bilingue FR/EN.

## Installation locale

### 1. Prérequis

- Node.js 20.19+ (ou 22.13+)
- PostgreSQL
- Un compte Cloudinary
- Un compte Brevo (optionnel en développement : les e-mails sont alors affichés dans la console)

### 2. Backend

```bash
cd backend
cp .env.example .env
npm install
npm run db:init
npm run dev
```

Le backend écoute par défaut sur `http://localhost:4000`.

### 3. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Le frontend écoute par défaut sur `http://localhost:5173`.

### 4. Compte administrateur

Renseigner `ADMIN_EMAIL` et `ADMIN_PASSWORD` dans `backend/.env`, puis :

```bash
cd backend
npm run seed:admin
```

Le mot de passe doit contenir au moins 12 caractères.

## Variables d'environnement

### Backend

Voir `backend/.env.example`.

| Variable | Rôle |
| --- | --- |
| `PORT` | Port HTTP du backend |
| `NODE_ENV` | `development` ou `production` |
| `FRONTEND_URL` | URL exacte du frontend (CORS, cookies, e-mails, SEO) |
| `FRONTEND_ORIGINS` | Origines supplémentaires autorisées, séparées par des virgules |
| `DATABASE_URL` | Chaîne PostgreSQL Neon avec pooler et SSL |
| `JWT_SECRET` | Secret long et aléatoire |
| `JWT_EXPIRES_IN` | Durée de session, par défaut `7d` |
| `CLOUDINARY_*` | Identifiants Cloudinary (documents existants et miniatures) |
| `R2_ACCOUNT_ID` | Identifiant de compte Cloudflare R2 |
| `R2_ENDPOINT` | Endpoint S3 R2 (optionnel si `R2_ACCOUNT_ID` est fourni) |
| `R2_BUCKET` | Nom du bucket, `archivia-docs` |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Clés API R2 (ne jamais committer) |
| `BREVO_*` | Clé API et expéditeur Brevo |
| `CONTACT_EMAIL` | Destinataire du formulaire de contact (sinon `BREVO_SENDER_EMAIL`) |
| `TURNSTILE_SECRET_KEY`, `TURNSTILE_SITE_KEY` | Protection anti-robots Cloudflare Turnstile (optionnelle, voir ci-dessous) |
| `MAX_FILE_SIZE_MB` | Taille maximale par défaut des fichiers |
| `CREDITS_INITIAUX` | Crédits offerts à l'inscription |
| `CREDITS_PAR_UPLOAD` | Crédits gagnés par document déposé |
| `PUBLIC_BROWSING` | `false` pour exiger une connexion partout |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Utilisés uniquement par `npm run seed:admin` |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Push PWA optionnel |
| `FIREBASE_SERVICE_ACCOUNT_BASE64` (ou `FIREBASE_SERVICE_ACCOUNT_JSON`) | Compte de service FCM pour les notifications natives Android (secret serveur, jamais côté client) |
| `FCM_PROJECT_ID` | Project ID Firebase, optionnel si présent dans le compte de service |
| `ANDROID_GOOGLE_SERVICES_JSON_BASE64` (GitHub Actions) | Configuration Firebase injectée lors du build APK |
| `TELEGRAM_*` | Publication Telegram optionnelle |
| `TELEGRAM_ADMIN_CHAT_ID` | Chat privé ou groupe recevant les nouvelles commandes de crédits |
| `SASPAY_API_KEY`, `SASPAY_WEBHOOK_SECRET` | Encaissement et vérification des webhooks SasPay (requis pour les paiements) |
| `SASPAY_BASE_URL`, `SASPAY_COUNTRY`, `SASPAY_CURRENCY` | Environnement SasPay ; pays par défaut `TG`, devise `XOF` |
| `SASPAY_DEFAULT_FEE_MODE`, `SASPAY_MAX_RETRIES`, `SASPAY_REQUEST_TIMEOUT_MS` | Frais (`ADD_ON` ou `DEDUCTED`), tentatives et timeout des appels SasPay |
| `SASPAY_WEBHOOK_TOLERANCE_SECONDS` | Fenêtre anti-rejeu des webhooks, `300` secondes par défaut |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | Connexion Google (optionnelle ; le bouton est masqué si absente) |
| `GEMINI_API_KEY` | Assistant IA (optionnel, routes `/api/ai`) |
| `OPENALEX_API_KEY` | Recherche scientifique OpenAlex (optionnelle) |
| `BACKEND_PUBLIC_URL` | URL publique du backend utilisée pour les redirections OAuth et les liens |
| `SALES_ENABLED` | Active la marketplace côté backend (`true`/`false`) |

### Frontend

Voir `frontend/.env.example`.

| Variable | Rôle |
| --- | --- |
| `VITE_API_URL` | URL complète de l'API, par exemple `https://mon-backend.onrender.com/api` |
| `VITE_SALES_ENABLED` | `true` pour afficher la marketplace et l'espace vendeur |
| `VITE_WHATSAPP_CHANNEL_URL` | Lien du canal WhatsApp utilisé par la publication |
| `VITE_WHATSAPP_URL` | Lien de contact WhatsApp affiché sur le site |
| `VITE_TELEGRAM_CHANNEL_URL` | Lien du canal Telegram |
| `VITE_FACEBOOK_URL`, `VITE_LINKEDIN_URL`, `VITE_TIKTOK_URL`, `VITE_PORTFOLIO_URL` | Réseaux sociaux et portfolio |

## Configuration des services

### Protection anti-spam

Les formulaires sont protégés par défaut, sans configuration :

- un **champ piège invisible** (`website`) rejette les robots qui remplissent tous les champs ;
- des **limites d'envoi** par IP ou par utilisateur s'appliquent aux inscriptions, connexions, réinitialisations de mot de passe, contacts, commentaires, signalements, candidatures vendeur, retraits, commandes de crédits, publications et uploads.

**Turnstile** (Cloudflare) est proposé en option pour renforcer la protection. Il ne dépose pas de cookie publicitaire et ne suit pas la navigation : c'est une alternative respectueuse de la vie privée à reCAPTCHA.

- Créer un widget sur le tableau de bord Cloudflare Turnstile.
- Renseigner `TURNSTILE_SECRET_KEY` et `TURNSTILE_SITE_KEY` côté backend : le widget apparaît automatiquement sur les formulaires et le backend vérifie le jeton.
- Laisser les deux variables vides pour désactiver Turnstile : le honeypot et les limites restent actifs.

### Mesure d'audience

Une mesure d'audience **interne et sans cookie** est intégrée au site. Elle n'est activée qu'après acceptation du bandeau de cookies et respecte `Do Not Track` / `Global Privacy Control`.

- **Données conservées** : chemin de page normalisé (les identifiants sont remplacés par `:id`), domaine référent, type d'appareil, jour et nombre de vues.
- **Jamais conservés** : adresse IP, user-agent, identifiant de visiteur, paramètres d'URL ou horodatage fin.
- **Stockage** : table `analytics_daily`, uniquement des compteurs agrégés, créée automatiquement.
- **Consultation** : Administration → Statistiques → Audience.
- **Endpoint** : `POST /api/analytics/collect`, limité à 90 requêtes par minute et par IP.

### Cloudinary

- Créer un compte gratuit et récupérer `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
- Dans Settings → Security, autoriser la livraison des PDF et fichiers ZIP.
- Les fichiers sont envoyés en `resource_type: raw`, `type: authenticated`, dans le dossier `archives/`.
- Les téléchargements passent par le backend et utilisent des URLs signées de courte durée.

### Cloudflare R2

- Créer un bucket privé, par exemple `archivia-docs`, avec le endpoint S3 du compte.
- Créer un token API avec les droits `Object Read & Write` limité au bucket.
- Renseigner `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID` et `R2_SECRET_ACCESS_KEY` dans le backend.
- Les nouveaux documents sont stockés sous le préfixe `r2/archives/` et servis par des URLs signées.
- Les documents existants restent sur Cloudinary : la suppression et les téléchargements détectent automatiquement le stockage d'origine.
- Les miniatures restent générées par Cloudinary ; pour les PDF dépassant 10 Mo, seule la première page est rendue en JPEG avant l’envoi.
- Au-delà de 10 Mo, la compression Ghostscript lourde est exécutée dans un worker en arrière-plan après l’upload, puis le fichier R2 et sa taille sont mis à jour si le gain est réel.
- Configurer `MAX_FILE_SIZE_MB` et le paramètre d'administration à `50` pour autoriser les fichiers jusqu'à 50 Mo.

### Brevo

- Renseigner `BREVO_API_KEY`, `BREVO_SENDER_EMAIL` et `BREVO_SENDER_NAME`.
- Vérifier l'expéditeur dans Brevo.
- Sans `BREVO_API_KEY`, le backend n'envoie rien et affiche le contenu des e-mails dans la console.

### Notifications push PWA

Générer une paire de clés VAPID :

```bash
cd backend
node -e "console.log(require('web-push').generateVAPIDKeys())"
```

Copier les clés dans `backend/.env`. Sans clés, le reste des notifications continue de fonctionner ; seul le push est désactivé. Le service worker n'est enregistré qu'en production.

### Connexion Google

La connexion Google est optionnelle :

- Créer un client OAuth 2.0 dans Google Cloud Console.
- Ajouter l'URL de redirection `https://<backend>/api/auth/google/callback` (ou la valeur de `GOOGLE_CALLBACK_URL`).
- Renseigner `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` et, si besoin, `GOOGLE_CALLBACK_URL`.
- Sans ces variables, le bouton « Continuer avec Google » est masqué et l'endpoint répond `503 GOOGLE_NOT_CONFIGURED`.

### Paiements SasPay

SasPay gère les achats de crédits et les documents payants :

- `SASPAY_API_KEY` et `SASPAY_WEBHOOK_SECRET` sont requis pour encaisser.
- `SASPAY_BASE_URL` permet de pointer vers le bac à sable ; `SASPAY_COUNTRY` (défaut `TG`) et `SASPAY_CURRENCY` (défaut `XOF`) définissent la zone.
- `SASPAY_DEFAULT_FEE_MODE` vaut `ADD_ON` (frais ajoutés au client) ou `DEDUCTED` (frais déduits du montant).
- Les webhooks sont vérifiés par HMAC SHA-256 sur le corps brut, avec une tolérance de 300 secondes et une déduplication par empreinte (`saspay_webhook_events`).
- Les retraits vendeurs passent par `POST /api/sellers/me/payouts`, puis sont traités par un administrateur ; l'argent est suivi dans `seller_ledger`.
- Les routes concernées : `/api/users/me/credit-orders/*`, `/api/documents/:id/checkout`, `/api/sellers/*`, `/api/webhooks/saspay`.

### Mode manuel de secours

Si SasPay n'est pas configuré, les administrateurs peuvent conserver le parcours manuel : numéros T-Money et Moov, nom du bénéficiaire et packs de crédits dans **Administration → Paramètres**. L'utilisateur paie puis saisit l'identifiant de transaction ; un administrateur valide la commande. Les règles restent : trois commandes actives maximum, identifiant de transaction unique par opérateur et alerte Telegram optionnelle via `TELEGRAM_ADMIN_CHAT_ID`.

### Assistant IA et recherche scientifique

- `GEMINI_API_KEY` active les routes `/api/ai` (recherche et reformulation). Sans clé, elles répondent `503 AI_NOT_CONFIGURED`.
- `OPENALEX_API_KEY` améliore les résultats de recherche scientifique ; l'absence de clé désactive simplement cette source.

## Base de données

Appliquer ou mettre à jour le schéma :

```bash
cd backend
npm run db:init
```

Le schéma est additif et peut être rejoué : les colonnes, index et tables récents sont créés avec `IF NOT EXISTS` ou des migrations idempotentes dans `backend/src/config/db.js`. Au démarrage, `src/server.js` ouvre le port immédiatement (pour que `/api/ping` et `/api/health` répondent tout de suite), puis prépare les schémas en arrière-plan et charge les paramètres. Les routes partagent les mêmes promesses : aucune migration n'est exécutée deux fois en parallèle.

Tables principales : `users`, `documents`, `categories`, `comments`, `likes`, `views`, `downloads`, `credit_transactions`, `credit_orders`, `favorites`, `follows`, `reports`, `notifications`, `push_subscriptions`, `admin_audit_log`, `site_settings`, `analytics_daily`, `seller_profiles`, `document_orders`, `seller_ledger`, `seller_payouts`, `saspay_webhook_events`.

## Déploiement

### Backend sur Render

1. Créer un Web Service connecté au dépôt.
2. Root directory : `backend`.
3. Build command : `npm install`.
4. Start command : `npm start`.
5. Ajouter toutes les variables de `backend/.env.example`.
6. Mettre `NODE_ENV=production`, `FRONTEND_URL=https://<frontend>` et `DATABASE_URL` avec SSL.
7. Vérifier `GET https://<backend>/api/health`.

### Frontend sur Cloudflare Pages ou Vercel

1. Root directory : `frontend`.
2. Build command : `npm run build`.
3. Output directory : `dist`.
4. Ajouter `VITE_API_URL=https://<backend>/api`.
5. Configurer les routes SPA vers `index.html` (Cloudflare Pages le fait généralement automatiquement, sinon ajouter une règle de fallback).
6. Si le domaine de l'API change, mettre à jour la Content-Security-Policy de `frontend/public/_headers` (directives `connect-src`, `media-src`, `frame-src` et `form-action`) : elle référence actuellement `https://archivia.onrender.com`.

#### SEO et aperçus sociaux

- Le build pré-rend, dans `dist/<route>/index.html`, les balises titre, description, Open Graph et Twitter Card des routes statiques (`/`, `/documents`, `/actualites`, pages légales, etc.). Les crawlers qui n'exécutent pas JavaScript voient donc le bon aperçu.
- Les pages dynamiques `/documents/:id` et `/authors/:id` sont personnalisées à la requête par les Cloudflare Pages Functions de `frontend/functions/` (uniquement pour les crawlers ; les visiteurs reçoivent la SPA normale).
- Sur Cloudflare Pages, conserver le dossier `functions/` à la racine du projet (`frontend/`). La variable d'environnement `API_BASE_URL` est optionnelle : par défaut, les Functions interrogent `https://archivia.onrender.com/api`.
- L'image d'aperçu utilisée partout est `public/og-image-v2.png`, au format **1200 × 630**.
- Sur Vercel, le pré-rendu statique fonctionne aussi ; les Functions Cloudflare ne sont pas exécutées et les pages dynamiques gardent l'aperçu générique (les liens `/share/...` du backend restent, eux, pleinement personnalisés).

### Après déploiement

- Le backend doit être déployé avec les nouvelles routes SEO pour que le build frontend récupère `sitemap.xml` et `rss.xml`. Sinon, le sitemap statique de `frontend/public/` est conservé et le build affiche un avertissement.
- Vérifier que `FRONTEND_URL` correspond exactement à l'origine utilisée par le navigateur.
- En production, les cookies utilisent `SameSite=None` et `Secure` : le frontend et le backend doivent être servis en HTTPS.
- Configurer `FRONTEND_ORIGINS` si plusieurs domaines accèdent au backend.

## Commandes utiles

```bash
# Build frontend
cd frontend && npm run build

# Prévisualisation du build
cd frontend && npm run preview

# Démarrage backend
cd backend && npm start

# Lint backend / frontend
cd backend && npm run lint
cd frontend && npm run lint

# Tests backend (Node.js test runner)
cd backend && npm test

# Vérification syntaxique d'un fichier backend
cd backend && node --check src/routes/documents.routes.js
```

## Vérifications manuelles recommandées

1. Inscription → réception du code → vérification → connexion.
2. Upload d'un PDF et d'un DOCX, puis rejet d'un fichier `.exe`.
3. Téléchargement avec crédits, puis blocage sans crédit.
4. Like, commentaire, vue et compteurs sans doublon.
5. Contact de l'auteur et réception de l'e-mail.
6. Passage d'un document en privé, partage, puis révocation.
7. Signalement, résolution dans l'administration et notification.
8. Export CSV et journal d'audit.
9. Recherche, tags, tri et pagination.
10. Affichage mobile et navigation clavier.
11. Suppression d’un compte de test depuis le profil, avec confirmation par mot de passe.

## Sécurité

- Les mots de passe sont hachés avec bcrypt.
- La suppression du compte est protégée par le mot de passe et limitée en fréquence.
- Les codes de vérification sont stockés hachés, expirent après 15 minutes, sont à usage unique et limités à 5 tentatives.
- Les limites sont appliquées par utilisateur pour le contact et l’upload, et par IP pour l’authentification et le trafic global.
- Les webhooks SasPay sont authentifiés (HMAC SHA-256, corps brut, horodatage et comparaison à temps constant) et dédupliqués.
- Les jetons JWT sont révocables par utilisateur (`token_version`) et les cookies sont `HttpOnly`, `SameSite=None` + `Secure` en production.
- Les requêtes SQL sont paramétrées.
- Les uploads vérifient l'extension et le type MIME ; les PDF sont contrôlés en profondeur.
- Les entrées textuelles sont validées et affichées comme du texte brut.
- Le backend applique Helmet, CORS restrictif et un garde d'origine sur les méthodes d'écriture.
- Le frontend statique applique HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` et une Content-Security-Policy adaptée aux services utilisés.
- Les secrets ne doivent jamais être commités : utiliser les variables d'environnement.

## Documentation

Les documents de référence sont rangés dans `docs/` :

- `docs/Cahier des charges - Plateforme d'archives de documents.md` : besoin et périmètre.
- `docs/Documentation_et_Maintenance.md` (+ PDF) : architecture, flux et maintenance.
- `docs/market.md` (+ PDF) : analyse marché et positionnement.
- `docs/SKILL.md` : référence d'intégration SasPay (formats, statuts, webhooks).
- `docs/fiabilite-sauvegarde.md` : journal d'accès, sessions, export ZIP, corbeille 30 jours, sauvegarde/restauration et disponibilité.
- `docs/video-prompt.md` (+ PDF) : script de présentation vidéo.

## Tests et qualité

- `cd backend && npm test` exécute la suite de tests native Node.js (validation, webhooks SasPay, autorisation, journal d'accès, sessions, partage, export ZIP, corbeille, aperçus XLSX/CSV).
- `cd backend && npm run test:ops` vérifie les scripts de sauvegarde/restauration avec des commandes factices, sans base réelle.
- `cd backend && npm run lint` et `cd frontend && npm run lint` vérifient le code avec ESLint.
- La CI GitHub Actions installe, lint, teste, vérifie la syntaxe backend, construit le frontend et contrôle les balises SEO pré-rendues.
- Les dépendances backend utilisent des `overrides` ciblés pour garder `npm audit` à zéro vulnérabilité connue.
