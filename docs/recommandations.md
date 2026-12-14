# Algorithme de recommandation des documents

Ce document décrit l'algorithme de recommandation implémenté dans
`backend/src/services/recommendations.service.js` et exposé par deux routes API.

## Objectif

Proposer des documents pertinents sans dépendre d'un modèle de machine learning :
le score est calculé directement en SQL à partir de signaux déjà présents en base.
Il reste donc explicable, peu coûteux et facile à ajuster.

## Signaux utilisés

| Famille | Signal | Effet |
| --- | --- | --- |
| Contenu | Même catégorie (identifiant) | +6 |
| Contenu | Même catégorie (libellé, si l'identifiant manque) | +4 |
| Contenu | Tag en commun | +2 par tag |
| Contenu | Similarité titre + description (`tsvector` / `ts_rank_cd`) | +8 × score |
| Contenu | Même auteur | +1 |
| Qualité | Téléchargements | +1,5 × ln(1 + n) |
| Qualité | Likes | +1,0 × ln(1 + n) |
| Qualité | Vues | +0,2 × ln(1 + n) |
| Qualité | Commentaires | +0,4 × ln(1 + n) |
| Fraîcheur | Âge du document | jusqu'à +1,5 (décroissance sur ~4 mois) |
| Mise en avant | Document mis en avant (flux d'accueil) | +1,5 |
| Personnalisation | Catégorie déjà consommée | +2 (fiche) / +3 (accueil) |
| Personnalisation | Tag déjà consommé | +0,5 / +0,8 par tag |
| Personnalisation | Auteur déjà consommé | +1,5 / +2,5 |
| Personnalisation | Document déjà en favori | −0,5 (fiche) / +0,5 (accueil) |
| Personnalisation | Document déjà téléchargé | −1,5 (fiche) ; exclu de l'accueil |
| Profil déclaré | Catégorie correspondant au statut, au niveau ou à l'objectif | +3 |
| Profil déclaré | Centre d'intérêt présent dans les tags | +1,5 par tag |
| Profil déclaré | Filière, intérêts et mots-clés associés (plein texte) | +6 × score de similarité |

La personnalisation s'appuie sur l'historique de l'utilisateur connecté :
téléchargements, likes et favoris. Sans utilisateur connecté, seuls le contenu,
la popularité, la fraîcheur et la mise en avant sont utilisés.

### Profil déclaré

Les utilisateurs connectés peuvent compléter un profil de recommandation depuis
`Profil > Paramètres` :

- **statut** : étudiant, enseignant, parent, professionnel, chercheur, autre ;
- **niveau d'études** : collège, lycée, université, master, doctorat, formation ;
- **filière / domaine** ;
- **établissement** (facultatif, conservé pour de futurs usages) ;
- **centres d'intérêt** (8 mots-clés maximum) ;
- **objectif** : révision, examens, recherche, enseignement, carrière, culture.

Ces informations sont privées : elles ne sont jamais renvoyées par les routes
publiques de profil. Elles sont enregistrées via
`PATCH /api/users/me/recommendation-profile`.

Le service traduit le statut, le niveau et l'objectif en catégories éditoriales
(`Cours`, `TD / TP`, `Examens / Annales`, `Fiches`, `Rapports / Mémoires`,
`CV & Lettres`) puis ajoute une recherche plein texte sur la filière et les
centres d'intérêt. Un profil déclaré complète l'historique : il permet de
recommander des documents pertinents même à un nouvel utilisateur qui n'a
encore rien téléchargé.

## Routes API

### `GET /api/documents/:id/recommendations?limit=6`

Documents proches d'un document source.

- exclut le document source et les documents privés ;
- accepte `limit` de 1 à 12 (6 par défaut) ;
- si l'utilisateur est connecté, ajoute la personnalisation et le drapeau
  `alreadyDownloaded` ;
- renvoie `{ documents: [...] }` avec, pour chaque document, les champs usuels
  de la carte (`thumbnail`, `likedByMe`, `isOwner`, compteurs, etc.) et un
  `recommendationScore` (utile pour le débogage et le classement).

### `GET /api/documents/recommendations?limit=8`

Flux « recommandés pour vous » utilisé sur la page d'accueil.

- visiteur : popularité + fraîcheur + mise en avant ;
- connecté : affinité avec l'historique, popularité, fraîcheur et mise en avant.
  Les documents de l'utilisateur et ceux qu'il a déjà téléchargés sont exclus ;
- renvoie `{ documents: [...], personalized: boolean }`.

Les deux routes respectent `publicBrowsing` : si le mode public est désactivé,
un visiteur non connecté reçoit `401`.

## Emplacements dans l'interface

- **Fiche document** (`frontend/src/pages/DocumentDetail.jsx`) : section
  « Recommandés pour vous » (3 documents).
- **Page de partage** (`frontend/src/pages/SharedDocument.jsx`) : mêmes
  recommandations ; si le document partagé est privé, repli sur le flux global.
- **Accueil** (`frontend/src/pages/Home.jsx`) : section « Recommandés pour vous »
  avant « Derniers ajouts » (6 documents).

## Ajuster l'algorithme

Les poids sont centralisés dans le service :

- `POPULARITY_SCORE` et `FRESHNESS_SCORE` pour la qualité et la récence ;
- les blocs `userScore` des deux fonctions pour la personnalisation ;
- les coefficients `CASE`/`+ N` du `SELECT` pour la similarité de contenu.

Après modification, vérifier les requêtes sur une base de développement :

```bash
cd backend
node --input-type=module - <<'EOF'
import { query, pool } from "./src/config/db.js";
import { getRecommendedDocuments, getPersonalizedRecommendations } from "./src/services/recommendations.service.js";

const { rows } = await query("SELECT id FROM documents WHERE visibility = 'public' LIMIT 1");
console.log(await getRecommendedDocuments({ documentId: rows[0].id, limit: 3 }));
console.log(await getPersonalizedRecommendations({ limit: 3 }));
await pool.end();
EOF
```

## Limites connues

- Pas de ML ni de profil comportemental persistant : le profil est recalculé à
  chaque requête à partir des trois tables d'historique.
- Le classement est recalculé à la volée ; sur de très gros volumes, prévoir un
  cache ou une table de scores matérialisée.
- Les documents privés ne sont jamais recommandés.
