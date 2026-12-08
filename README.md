# Plateforme d'archives de documents

Archive collaborative de documents (PDF, Word, Excel, PowerPoint, TXT) avec comptes vérifiés, dépôt, recherche, crédits de téléchargement, commentaires, likes, favoris, abonnements, partage, signalements, notifications et administration.

## Stack

- Frontend : React 18, Vite 8, Tailwind CSS, React Router 7, Axios.
- Backend : Node.js, Express, PostgreSQL, JWT, Cloudinary, Cloudflare R2, Brevo.
- Hébergement gratuit prévu : Cloudflare Pages / Vercel pour le frontend, Render pour le backend, Neon pour PostgreSQL.

## Fonctionnalités principales

- Inscription et connexion avec vérification d'e-mail par code.
- Upload sécurisé vers Cloudflare R2 (nouveaux documents) et Cloudinary (documents existants), avec contrôle MIME + extension.
- Recherche plein texte, catégories, tags (5 maximum) et tri.
- Crédits : chaque upload rapporte des crédits, chaque nouveau téléchargement en consomme, avec historique complet (y compris ajustements administrateur).
- Likes, vues dédoublonnées, commentaires, favoris, abonnements.
- Contact de l'auteur sans exposer son adresse e-mail.
- Documents publics ou privés, liens de partage révocables.
- Notifications in-app et push PWA optionnelles.
- Suppression définitive du compte et de ses données depuis le profil.
- Administration : utilisateurs, documents, signalements, paramètres, journal d'audit, actions groupées, statistiques et exports CSV.
- SEO : métadonnées dynamiques, `robots.txt`, `sitemap.xml`, `rss.xml`.

## Installation locale

### 1. Prérequis

- Node.js 20.19+ (ou 22.12+)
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
| `TELEGRAM_*` | Publication Telegram optionnelle |
| `TELEGRAM_ADMIN_CHAT_ID` | Chat privé ou groupe recevant les nouvelles commandes de crédits |

### Frontend

Voir `frontend/.env.example`.

| Variable | Rôle |
| --- | --- |
| `VITE_API_URL` | URL complète de l'API, par exemple `https://mon-backend.onrender.com/api` |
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

### Achat de crédits Mobile Money

Les administrateurs configurent dans **Administration → Paramètres** les numéros T-Money et Moov, le nom du bénéficiaire et les packs de crédits (nom, crédits, prix en FCFA).

Parcours utilisateur : choix d'un pack → génération d'une référence → paiement manuel vers le numéro affiché → saisie de l'identifiant de transaction → validation par un administrateur.

- L'utilisateur peut annuler une commande tant qu'elle est en attente de paiement.
- Trois commandes actives maximum par utilisateur.
- Un identifiant de transaction ne peut être utilisé qu'une seule fois par opérateur.
- L'approbation ajoute les crédits et crée une transaction de type `purchase`.
- `TELEGRAM_ADMIN_CHAT_ID` reçoit une alerte privée à chaque nouvelle commande ; sans cette variable, seules les notifications in-app sont créées.

## Base de données

Appliquer ou mettre à jour le schéma :

```bash
cd backend
npm run db:init
```

Le schéma est additif et peut être rejoué : les colonnes, index et tables récents sont créés avec `IF NOT EXISTS` ou des migrations idempotentes dans `backend/src/config/db.js`.

Tables principales : `users`, `documents`, `comments`, `likes`, `views`, `downloads`, `credit_transactions`, `credit_orders`, `favorites`, `follows`, `reports`, `notifications`, `push_subscriptions`, `admin_audit_log`.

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
- Les requêtes SQL sont paramétrées.
- Les uploads vérifient l'extension et le type MIME.
- Les entrées textuelles sont validées et affichées comme du texte brut.
- Les secrets ne doivent jamais être commités : utiliser les variables d'environnement.
