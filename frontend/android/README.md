# APK Android Archivia

L'APK est généré par GitHub Actions avec Capacitor. Il ouvre `https://biblio-archivia.me` dans une WebView plein écran : les mises à jour du site sont donc immédiates, sans reinstaller l'application. Une connexion Internet est nécessaire.

Identifiant Android : `com.archivia.biblio`.

La WebView autorise explicitement les cookies tiers : l'API étant sur `archivia.onrender.com`, le cookie de session JWT est considéré comme tiers depuis `biblio-archivia.me`. Sans ce réglage, la connexion réussissait mais les routes protégées redirigeaient vers `/login` et les données ne chargeaient pas.

## 1. Configurer la signature (une seule fois)

1. Dans le dépôt GitHub : **Settings → Secrets and variables → Actions → New repository secret**.
   - Nom : `ANDROID_KEYSTORE_PASSWORD`
   - Valeur : un mot de passe long et conservé précieusement (il ne pourra plus être lu après création).
2. Lancer le workflow **Clé de signature Android (une fois)** via **Actions → Run workflow**.
3. Télécharger l'artefact `archivia-keystore` (disponible 24 h). Il contient :
   - `archivia.jks` : le keystore à sauvegarder hors du dépôt ;
   - `archivia.jks.base64` : la même clé encodée.
4. Créer un second secret :
   - Nom : `ANDROID_KEYSTORE_BASE64`
   - Valeur : le contenu intégral de `archivia.jks.base64` (une seule ligne, sans saut de ligne superflu).

⚠️ Ne jamais committer `archivia.jks`. Si la clé est perdue ou remplacée, les utilisateurs devront désinstaller l'ancienne application avant d'installer la nouvelle.

## 2. Construire l'APK

Deux possibilités :

- **Actions → APK Android (Capacitor) → Run workflow** ;
- pousser un tag de version, par exemple `git tag v1.2.0 && git push origin v1.2.0`.

Le workflow construit le site, synchronise Capacitor, compile et signe l'APK, puis met à jour la Release **`apk-latest`** avec le fichier `archivia.apk` attaché.

## 3. Installer sur Android

Ouvrir la Release `apk-latest` sur le téléphone, télécharger `archivia.apk`, puis autoriser l'installation depuis des sources inconnues. Les liens extérieurs s'ouvrent dans le navigateur du téléphone.

## Build local (optionnel)

Prérequis : JDK 21, Android SDK avec `platforms;android-37` et `build-tools;37.0.0`, variable `ANDROID_HOME` définie.

```bash
cd frontend
npm ci
npm run build
npx cap sync android
npx cap build android \
  --keystorepath app/archivia.jks \
  --keystorepass "$KEYSTORE_PASSWORD" \
  --keystorealias archivia \
  --keystorealiaspass "$KEYSTORE_PASSWORD" \
  --androidreleasetype APK \
  --signing-type apksigner
```
