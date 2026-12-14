# Sources — Guide « Paiements, crédits et revenus vendeurs »

Ce dossier génère le PDF `docs/archivia-paiements-credits.pdf` (25 pages A4).
Il contient la couverture, le corps du guide, les polices et le script de rendu.

## Structure

| Fichier | Rôle |
| --- | --- |
| `cover.html` | Couverture A4 (fond vert, titre, chiffres clés) |
| `body.html` | Corps du guide : sommaire + 10 parties + contact |
| `fonts/` | Inter (texte) et Source Serif 4 (titres), sous licence SIL OFL 1.1 |
| `build.mjs` | Rendu Chromium, en-têtes/pieds, numéros, signets et métadonnées |

Les renvois du sommaire sont des placeholders `@@P01@@` … `@@P10@@` :
le script détecte les pages réelles des parties, les remplace, puis vérifie
que la pagination n'a pas bougé avant de produire le PDF final.

## Prérequis

- Node.js 20 ou plus
- Un Chromium utilisable par Playwright
- Les dépendances : `npm install`

## Génération

```bash
cd docs/sources/archivia-paiements-credits
npm install
node build.mjs
```

Le script écrit `docs/archivia-paiements-credits.pdf` et des aperçus PNG
dans `preview/` (ignoré par Git).

### Variables d'environnement

- `CHROME_PATH` : chemin du binaire Chromium si Playwright ne le trouve pas seul.
- `OUT_DIR` : dossier de sortie du PDF (par défaut `docs/`).

Exemple :

```bash
CHROME_PATH=/chemin/vers/chrome OUT_DIR=/tmp/guide node build.mjs
```

Sous WSL, si Chromium manque de bibliothèques système, ajouter leur dossier :

```bash
LD_LIBRARY_PATH=/chemin/vers/lib node build.mjs
```

## Mise à jour du contenu

1. Modifier `body.html` ou `cover.html`.
2. Relancer `node build.mjs`.
3. Vérifier le nombre de pages et le sommaire affichés par le script.
4. Committer le PDF régénéré avec les sources.

Les règles et montants cités (commission, packs, seuils de retrait, délais)
proviennent des réglages de la plateforme au 14 décembre 2026. En cas de
changement de barème, mettre à jour le texte et régénérer le document.
