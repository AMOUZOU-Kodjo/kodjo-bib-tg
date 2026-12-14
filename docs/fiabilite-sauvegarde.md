# Fiabilité des données, sauvegarde et restauration

Ce document décrit les mesures P0 de confiance ajoutées à Archivia et la
procédure de sauvegarde/restauration. Il s'applique au code présent dans ce
dépôt. **Aucune commande ci-dessous n'a été exécutée contre la base de
production** : les tests utilisent une base simulée (`mock.module`) et les
scripts de restauration vérifient leurs garde-fous avec des commandes factices.

## Ce qui est désormais vérifiable

| Besoin | Où | Preuve automatisée |
| --- | --- | --- |
| Contrôle d'accès | `backend/test/authorization.test.js` | 401/403/404, absence de fuite et absence de mutation sur les documents d'autrui |
| Journal des accès sensibles | `backend/src/services/accessLog.service.js`, table `access_logs` | `backend/test/access-log.test.js`, `backend/test/authorization.test.js` |
| Historique de connexion + déconnexion des autres sessions | `backend/src/routes/auth.routes.js`, `backend/test/session.test.js` | hash de session, `token_version`, anciens jetons refusés |
| Expiration configurable des liens de partage | `backend/src/services/share.service.js`, `GET/POST /api/documents/:id/share` | `backend/test/share-token.test.js`, `backend/test/authorization.test.js` |
| Export ZIP complet de son propre compte | `backend/src/services/accountExport.service.js`, `GET /api/users/me/export` | `backend/test/export.test.js` |
| Corbeille 30 jours | `backend/src/routes/documents.routes.js`, `GET /api/users/me/trash` | `backend/test/trash.test.js` |
| Purge de la corbeille | `backend/src/scripts/purge-trash.js` | `backend/test/trash.test.js` (simulation et purge) |
| Sauvegarde / restauration | `backend/scripts/backup-db.sh`, `backend/scripts/restore-db.sh` | `backend/test/backup-restore.test.sh` (`npm run test:ops`) |

Le journal `access_logs` ne stocke **ni adresse IP brute, ni jeton brut** :
`ip_hash`, `share_token_hash` et `meta.sessionHash` sont des empreintes. La
lecture du journal est réservée aux administrateurs via
`GET /api/admin/access-logs`. Les journaux ne constituent pas une preuve
d'intégrité infalsifiable : un administrateur disposant d'un accès direct à la
base peut les modifier.

## Sauvegarde

Prérequis : `pg_dump`, `pg_restore`, `psql` et `DATABASE_URL` dans
l'environnement. Les identifiants ne doivent jamais être écrits dans un
fichier versionné ni affichés dans les logs.

```bash
cd backend
export DATABASE_URL='postgres://…'   # à fournir par l'environnement, pas par le dépôt
npm run backup:db
```

Le script produit `backups/archivia-<horodatage>.dump` (format `pg_dump`
personnalisé) et un fichier `.sha256` avec les droits `0600`. Il refuse de
tourner sans `DATABASE_URL` et supprime le fichier partiel en cas d'échec.
Stockez la copie hors du serveur applicatif, dans un emplacement distinct de
la base et avec une rétention définie par l'exploitant. `backend/backups/` et
les fichiers `*.dump` sont ignorés par Git pour éviter tout commit de données.

La sauvegarde logique couvre PostgreSQL. **Les fichiers stockés dans R2 ou
Cloudinary ne sont pas inclus** : leur conservation et leur restauration
doivent être assurées par la configuration du bucket/module de stockage. Le
manifest `metadonnees.json` de l'export utilisateur contient les clés de
stockage (`storage_key`) pour aider à rapprocher les fichiers des documents.

## Restauration de test (hors production)

La restauration est destructive sur la cible. Elle est volontairement
contraignante :

- `RESTORE_TARGET_URL` doit être renseigné et **différent** de `DATABASE_URL` ;
- `ALLOW_RESTORE=1` doit être positionné explicitement ;
- la commande demande de taper `RESTORE` ;
- seules les options `pg_restore --clean --if-exists --no-owner
  --no-privileges --exit-on-error` sont utilisées, puis un `psql` vérifie le
  nombre de tables.

```bash
createdb archivia_restore_test   # base isolée, jamais la base de production
export RESTORE_TARGET_URL='postgres://…/archivia_restore_test'
export ALLOW_RESTORE=1
npm run restore:db -- backups/archivia-20260101T000000Z.dump
# Tapez RESTORE lorsque le script le demande.
```

Le test automatisé `npm run test:ops` exécute ces garde-fous avec des stubs :
refus sans `ALLOW_RESTORE`, refus de la base courante, refus d'une confirmation
erronée, puis restauration et vérification simulées. Il ne touche aucune base
réelle.

### Vérification après une restauration de test

1. Comparer le nombre de tables et quelques comptages (`users`, `documents`,
   `access_logs`) avec la sauvegarde.
2. Démarrer le backend contre la base de test et appeler `GET /api/health` :
   la réponse doit être `{ "status": "ok", "db": "ok" }`.
3. Vérifier qu'un document supprimé depuis moins de 30 jours est bien listé
   par `GET /api/users/me/trash` et peut être restauré.
4. Vérifier qu'un lien de partage créé avant la sauvegarde fonctionne encore
   dans sa fenêtre d'expiration, puis qu'un lien expiré est refusé.
5. Contrôler qu'un accès sensible apparaît bien dans
   `GET /api/admin/access-logs` avec des champs hachés.

Ces étapes doivent être répétées lors d'un exercice de restauration réel sur
un environnement de préproduction. Elles ne remplacent pas un test de
reprise après sinistre complet (réseau, stockage de fichiers, SMTP, DNS).

## Corbeille et purge

`DELETE /api/documents/:id` pose `deleted_at` sans supprimer le fichier. Les
documents en corbeille sont exclus des listes, recherche, recommandations,
export et liens de partage. `POST /api/documents/:id/restore` est refusé après
30 jours (`410 TRASH_EXPIRED`) ; `DELETE /api/documents/:id/permanent` efface
alors fichier et ligne.

La purge automatique n'est **jamais** déclenchée par une requête HTTP :

```bash
npm run trash:dry-run   # simulation, aucune suppression
npm run trash:purge     # suppression définitive après 30 jours
```

En simulation, le script affiche les candidats sans rien modifier. En
application, il supprime d'abord les objets de stockage puis la ligne SQL,
journalise l'action dans `access_logs` et limite le traitement à 50 documents
par exécution (200 maximum). Une panne de stockage laisse la ligne en place
pour une nouvelle tentative.

## Disponibilité de l'hébergement

- `GET /api/ping` répond sans toucher à la base : il sert au réveil du service
  et au keep-alive GitHub Actions (toutes les 5 minutes).
- `GET /api/health` exécute `SELECT 1` et renvoie `500` si la base est
  indisponible : il sert au monitoring, pas au keep-alive.
- `backend/src/server.js` ouvre le port avant les migrations idempotentes,
  ce qui évite un délai de première réponse après redéploiement.

Le keep-alive maintient le service éveillé, il ne garantit pas la disponibilité
de la base ni des stockages externes. Les alertes doivent être configurées sur
`/api/health` et sur les tâches planifiées, pas uniquement sur `/api/ping`.

### Plan payant et suspensions de base

Le keep-alive et le plan gratuit ne constituent pas une garantie de service.
Pour un service digne de confiance, prévoir un **plan payant pour l'API Render
et la base Neon**, avec sauvegardes automatiques côté fournisseur en plus des
dump locaux décrits plus haut. Le coût exact et la fréquence des sauvegardes
fournisseur doivent être validés au moment de la souscription : ce dépôt ne
promet aucun niveau de service tant que ce n'est pas configuré.

En cas de suspension de la base (cas déjà rencontré avec l'offre gratuite
Neon) :

1. Ne pas redéployer en boucle : `/api/ping` peut rester vert alors que
   `/api/health` renvoie `500 DB_ERROR`.
2. Vérifier l'état de la base chez le fournisseur et la réveiller/restaurer
   depuis son interface, sans lancer de migration destructive.
3. Une fois `/api/health` de nouveau vert, vérifier quelques comptages et un
   accès utilisateur réel avant d'annoncer le retour au service.
4. Si la récupération échoue, utiliser la procédure de restauration de test
   ci-dessus sur une base isolée, puis seulement envisager un rétablissement
   de la base de production avec accord explicite et sauvegarde préalable.

Cette procédure est documentée, mais aucun exercice de suspension/récupération
n'a été joué contre la production dans le cadre de ces changements.
