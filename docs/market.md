# Guide : vendre des documents sur le site (sans toucher au code)

Ce guide explique comment utiliser la fonctionnalité de vente déjà présente dans le site.
Aucune modification de code n'est nécessaire : il suffit d'activer une option et d'utiliser les pages existantes.

## 1. Activer la vente

La vente est désactivée par défaut. Pour l'activer :

### Backend (Render)
Ajoute la variable d'environnement :
- `SALES_ENABLED=true`

### Frontend (Cloudflare Pages / Vercel)
Ajoute la variable d'environnement :
- `VITE_SALES_ENABLED=true`

Puis redéploie le backend et le frontend.

Résultat :
- le menu **Vendre** apparaît dans la barre de navigation ;
- les prix s'affichent sur les documents ;
- les documents payants ne sont plus téléchargeables librement.

## 2. Devenir vendeur

1. Crée un compte sur le site.
2. Vérifie ton adresse e-mail depuis ton profil (obligatoire pour déposer un document).
3. Prépare ton numéro WhatsApp au format international (ex. `22890123456`).

## 3. Déposer un document à vendre

1. Connecte-toi avec un compte vérifié.
2. Clique sur **Vendre** dans le menu.
3. Remplis le formulaire :
   - fichier (PDF, DOCX, etc.) ;
   - titre, description, catégorie, tags ;
   - **Prix** en FCFA (obligatoire) ;
   - **Numéro WhatsApp** (obligatoire).
4. Valide : le document est publié en public avec son prix et un bouton WhatsApp.

Conseils :
- choisis un prix cohérent avec le contenu ;
- la visibilité est automatiquement mise en public pour la vente ;
- un aperçu peut être consulté par les acheteurs.

## 4. Ce que voit l'acheteur

Sur la liste des documents et la fiche détaillée :
- le prix s'affiche (ex. `5 000 FCFA`) ;
- un bouton **Contacter le vendeur sur WhatsApp** ouvre WhatsApp avec un message pré-rempli contenant le titre, le prix et le lien d'aperçu ;
- le téléchargement complet est bloqué tant que le vendeur n'a pas fourni son lien de téléchargement.

## 5. Conclure la vente (paiement)

Le paiement se fait **hors site**, directement entre l'acheteur et le vendeur :

1. L'acheteur clique sur le bouton WhatsApp.
2. Le vendeur envoie son numéro Mobile Money (T-Money, Moov Money, etc.) ou son numéro de compte.
3. L'acheteur paie le montant convenu.
4. Le vendeur confirme la réception du paiement.

Aucun argent ne transite par le site à cette étape : le vendeur gère lui-même l'encaissement.

## 6. Livrer le document après paiement

Une fois le paiement reçu :

1. Le vendeur ouvre son document dans **Mes documents**.
2. Clique sur **Partager** pour générer un lien de téléchargement.
3. Envoie ce lien à l'acheteur sur WhatsApp.
4. L'acheteur ouvre le lien et télécharge le document complet.

Notes importantes :
- seul le propriétaire peut générer le lien de téléchargement d'un document payant ;
- si le vendeur régénère le lien (rotation), l'ancien lien devient invalide ;
- le lien public simple ne permet pas le téléchargement d'un document payant.

## 7. Protéger le document

- Un document payant ne se télécharge pas librement ;
- le vendeur contrôle la distribution via le lien de téléchargement ;
- il peut révoquer l'accès en régénérant le lien.

## 8. Limites actuelles (à connaître)

- Pas de paiement automatique sur le site pour les documents : tout se fait via WhatsApp ;
- pas de commission automatique pour la plateforme ;
- pas de facture ni de suivi de commande côté acheteur ;
- pas de tableau de bord des ventes pour le vendeur ;
- la vente dépend de la confiance entre les deux parties.

## 9. Checklist rapide

- [ ] `SALES_ENABLED=true` dans le backend
- [ ] `VITE_SALES_ENABLED=true` dans le frontend
- [ ] Backend et frontend redéployés
- [ ] Compte vendeur avec e-mail vérifié
- [ ] Document déposé avec prix et numéro WhatsApp
- [ ] Lien de téléchargement envoyé après paiement confirmé

## 10. Évolutions possibles plus tard (code)

Si tu veux aller plus loin, il faudra modifier le code pour :
- encaisser le paiement directement sur le site via SasPay ;
- verser automatiquement la part du vendeur ;
- gérer les litiges et les remboursements ;
- afficher un historique des ventes.

Cette partie n'est pas couverte par ce guide.

# 11. Plan d'implémentation : vente complète sur le site (avec commission)

Cette section décrit le projet à réaliser pour que tout se passe sur le site :
achat → paiement → téléchargement, avec commission pour la plateforme et versement au vendeur.

> ⚠️ Cette partie nécessite des modifications de code, de base de données et de configuration SasPay.

## 11.1 Objectif final

- L'acheteur paie un document directement sur le site via SasPay.
- La plateforme garde une commission.
- Le vendeur reçoit sa part dans un wallet interne.
- Le vendeur demande un retrait vers son Mobile Money.
- Le téléchargement complet n'est possible qu'après paiement confirmé (`SUCCESS`).

## 11.2 Décisions à prendre avant de coder

- Commission de la plateforme (ex. 10 %, 15 % ou montant fixe).
- Délai avant versement au vendeur (ex. 7 jours après achat).
- Seuil minimum de retrait (ex. 5 000 FCFA).
- Qui paie les frais Mobile Money (`ADD_ON` ou `DEDUCTED`).
- Politique de remboursement.
- KYC obligatoire pour devenir vendeur.
- Pays et devise (`TG` / `XOF`).

## 11.3 Configuration SasPay requise

### Backend (Render)
Variables à vérifier ou ajouter :
- `SASPAY_API_KEY=sk_live_...` (ou `sk_test_...` pour les tests)
- `SASPAY_WEBHOOK_SECRET=<secret du webhook>`
- `SASPAY_BASE_URL=https://api.saspay.me/api/v1` (ou sandbox pour les tests)
- `SASPAY_COUNTRY=TG`
- `SASPAY_CURRENCY=XOF`
- `SALES_ENABLED=true`
- `FRONTEND_URL=https://ton-domaine-public`

### Frontend (Cloudflare Pages / Vercel)
Variables à vérifier ou ajouter :
- `VITE_API_URL=https://ton-backend.onrender.com/api`
- `VITE_SALES_ENABLED=true`

### Webhook SasPay
1. Ouvre `app.saspay.me` → **Développeur → Webhooks**.
2. Crée un webhook avec l'URL :
   - `https://archivia.onrender.com/api/webhooks/saspay`
3. Coche les événements `transaction.*`.
4. Copie le `signing_secret` immédiatement dans `SASPAY_WEBHOOK_SECRET`.
5. Teste avec l'événement `webhook.test` : attends un `200`.

### Retraits automatiques (plus tard)
Si les retraits sont automatisés via API :
- IP sortante du serveur whitelistée dans SasPay ;
- clé API avec scope `PAYOUT` ou `BOTH`;
- KYC marchand validé.

## 11.4 Nouvelles données à ajouter

### Table `seller_profiles`
- `user_id` (unique)
- `status` (`pending`, `approved`, `rejected`)
- `msisdn` (numéro de retrait)
- `network` (`togocel`, `moov_tg`)
- `country`
- `kyc_status`
- `approved_at`

### Modifications de `documents`
- `status` (`draft`, `pending`, `approved`, `rejected`)
- `seller_id` (ou réutiliser `owner_id`)
- `price` (déjà présent)

### Table `document_orders`
- `id`
- `document_id`
- `buyer_id`
- `seller_id`
- `amount_xof`
- `platform_fee_xof`
- `seller_share_xof`
- `status`
- `saspay_payment_id`
- `checkout_session_id`
- `idempotency_key`
- `created_at`
- `paid_at`

### Table `document_purchases`
- `id`
- `buyer_id`
- `document_id`
- `order_id`
- `created_at`
- contrainte unique `(buyer_id, document_id)`

### Table `seller_ledger`
- `id`
- `seller_id`
- `order_id`
- `payout_id`
- `amount`
- `type` (`credit`, `debit`)
- `created_at`
- écriture immuable (pas de modification)

### Table `seller_payouts`
- `id`
- `seller_id`
- `amount`
- `status` (`requested`, `approved`, `processing`, `paid`, `failed`)
- `idempotency_key` (unique)
- `provider_payout_id`
- `failure_reason`
- `created_at`
- `paid_at`

Les migrations doivent être ajoutées dans :
- `backend/src/config/db.js`
- `backend/sql/schema.sql`

## 11.5 Modifications backend

### Routes à créer ou modifier

#### Vendeur
- `POST /api/sellers/apply`
  - demande pour devenir vendeur ;
  - enregistre `seller_profiles` en `pending`.
- `PATCH /api/admin/sellers/:id`
  - admin approuve ou refuse le vendeur.
- `POST /api/sellers/payouts`
  - demande de retrait ;
  - vérifie le solde disponible ;
  - crée un `seller_payouts` avec `idempotency_key`.

#### Achat de document
- Modifier `POST /api/users/me/credit-orders` ou créer `POST /api/documents/:id/purchase`
  - crée un `document_orders` ;
  - appelle SasPay checkout ou softpay ;
  - envoie `metadata.document_id`, `metadata.seller_id`, `metadata.order_id`.

#### Webhook
- `POST /api/webhooks/saspay`
  - déjà existant ;
  - à adapter pour retrouver un `document_orders` ;
  - appeler `GET /payments/{payment_id}/verify/` ;
  - si `SUCCESS`, créer `document_purchases` ;
  - créditer le ledger vendeur avec `seller_share_xof`.

#### Téléchargement
- Modifier `GET /api/documents/:id/download`
  - si document payant :
    - autoriser si l'utilisateur a un `document_purchases` ;
    - sinon refuser avec `PAID_DOCUMENT`.

#### Retrait
- Backend appelle `POST /payouts/initialize/`
  - avec `amount`, `currency`, `country`, `customer`, `method`, `recipient` ;
  - header `Authorization: Bearer sk_live_...` ;
  - header `Idempotency-Key` obligatoire ;
- puis `GET /payouts/{payout_id}/verify/` ;
- seulement `SUCCESS` débite le ledger et marque le retrait payé.

### Services à modifier
- `backend/src/services/saspay.service.js`
  - ajouter `createDocumentCheckout` ou réutiliser `createCheckoutSession`;
  - ajouter `createDocumentSoftPay` ou réutiliser `createSoftPayPayment`;
  - ajouter `createPayout` pour `POST /payouts/initialize/`;
  - ajouter `verifyPayout` pour `GET /payouts/{payout_id}/verify/`.

- `backend/src/services/creditOrders.service.js`
  - ajouter la gestion des `document_orders`.

- Nouveau service recommandé :
  - `backend/src/services/documentSales.service.js`
    - création de commande ;
    - vérification du paiement ;
    - crédit du ledger ;
    - création de l'entitlement.

## 11.6 Modifications frontend

### Vendeur
- Page `/vendre` existante à conserver.
- Ajouter :
  - demande « devenir vendeur » ;
  - saisie du numéro de retrait ;
  - tableau de bord vendeur :
    - ventes ;
    - solde disponible ;
    - historique des retraits ;
    - bouton « Demander un retrait ».

### Acheteur
- Sur la fiche document :
  - bouton **Acheter** au lieu de seulement WhatsApp ;
  - affichage du prix ;
  - redirection vers SasPay ou paiement direct ;
  - page « Paiement en attente » ;
  - bouton **Vérifier le paiement** ;
  - après `SUCCESS`, bouton **Télécharger**.

### Admin
- Valider les vendeurs.
- Voir les ventes et les retraits.
- Pouvoir annuler un retrait en erreur.

## 11.7 Flux vendeur (étape par étape)

1. L'utilisateur se connecte et vérifie son e-mail.
2. Il demande à devenir vendeur.
3. Il renseigne son numéro de retrait Mobile Money.
4. L'admin valide le profil.
5. Il dépose un document avec un prix.
6. Le document passe en `pending`.
7. L'admin approuve le document.
8. Le document devient visible dans le catalogue.
9. Le vendeur voit ses ventes et son solde.
10. Il demande un retrait quand le solde est suffisant.

## 11.8 Flux acheteur (étape par étape)

1. L'acheteur ouvre la fiche d'un document payant.
2. Il clique sur **Acheter**.
3. Le backend crée une `document_orders`.
4. Le backend appelle SasPay :
   - `POST /checkout-sessions/` ou `POST /payments/softpay/`.
5. L'acheteur paie sur la page SasPay ou valide sur son téléphone.
6. SasPay envoie le webhook `transaction.success`.
7. Le backend vérifie le paiement avec `GET /payments/{payment_id}/verify/`.
8. Seulement si le statut est `SUCCESS` :
   - la commande passe `approved` ;
   - `document_purchases` est créé ;
   - le ledger vendeur est crédité de `seller_share_xof`.
9. L'acheteur peut télécharger le document.
10. Si le paiement échoue, aucun crédit ni téléchargement n'est accordé.

## 11.9 Calcul de la commission

Exemple (taux par défaut `10 %`) :
- prix du document : `5 000 FCFA`
- commission plateforme : `10 %` = `500 FCFA`
- part vendeur : `4 500 FCFA`

Le taux est **configurable** :
- valeur par défaut : `COMMISSION_RATE` (0.10) dans `backend/src/config/env.js` ;
- surchargeable sans redéploiement via `site_settings.commissionRate` (panneau admin → *Revenus et sécurité*) ;
- validé entre 0 et 0.5 (0 à 50 %) ;
- recommandation : passer à **12–15 %** une fois les premiers vendeurs installés (les documents à 500–1 000 FCFA ne laissent pas assez de marge à 10 %).

Règles :
- utiliser `charged` et `net_amount` renvoyés par SasPay pour la comptabilité ;
- ne jamais utiliser `amount` seul ;
- enregistrer `platform_fee_xof` et `seller_share_xof` dans `document_orders`.

### Mode de frais SasPay (`ADD_ON` / `DEDUCTED`)

- `ADD_ON` : les frais prestataire sont **ajoutés** au montant payé par l'acheteur ; la commission plateforme reste intacte.
- `DEDUCTED` : les frais sont **déduits** des encaissements de la plateforme ; la marge nette devient `commission − frais SasPay`.

Le mode effectif est exposé dans le tableau de bord admin (`GET /admin/finance` → `saspayFeeMode`) et la marge nette réelle y est calculée. Variable : `SASPAY_DEFAULT_FEE_MODE` (`ADD_ON` par défaut).

## 11.10 Retrait vendeur (étape par étape)

1. Le vendeur ouvre son tableau de bord.
2. Il voit son solde disponible.
3. Il clique sur **Demander un retrait**.
4. Le backend vérifie :
   - solde disponible ;
   - seuil minimum ;
   - aucune commande en litige dans le délai.
5. Le backend crée `seller_payouts` avec un `idempotency_key`.
6. Le backend appelle `POST /payouts/initialize/`.
7. Le backend mémorise le `provider_payout_id`.
8. Le backend vérifie avec `GET /payouts/{payout_id}/verify/`.
9. Si `SUCCESS` :
   - le ledger vendeur est débité ;
   - le retrait est marqué `paid` ;
   - le vendeur est notifié.
10. Si échec :
    - le retrait est marqué `failed` ;
    - le solde reste disponible ;
    - le vendeur est notifié.

Important :
- un retry doit réutiliser la même `Idempotency-Key` ;
- ne jamais créer un nouveau retrait pour le même retry réseau.

### Garde-fous appliqués par le code

- **Un seul retrait actif par vendeur** : une demande est refusée tant qu'un retrait est au statut `requested`, `approved` ou `processing`.
- **Solde réservé** : le montant d'un retrait en attente est déduit du solde retirable. Le vendeur ne peut donc pas demander deux fois le même argent.
- **Montant minimum de retrait** : réglable depuis l'administration (`minPayout`, anciennement `MIN_PAYOUT_XOF`, 5 000 FCFA par défaut).
- **Montant maximum de retrait** : réglable depuis l'administration (`maxPayout`, `MAX_PAYOUT_XOF`, 500 000 FCFA par défaut ; `0` = pas de plafond).
- **Double vérification avant paiement** : l'admin revérifie le solde disponible avant d'envoyer le virement ; si les fonds ont disparu, le retrait est annulé automatiquement.
- **Prix minimum d'un document payant** : réglable depuis l'administration (`minDocumentPrice`, `MIN_DOCUMENT_PRICE_XOF` en secours, 500 FCFA par défaut), validée côté backend et affichée dans le formulaire de dépôt.
- **Documents privés** : un administrateur ne peut jamais rendre public un document marqué privé ; il peut seulement masquer un document public. Toute tentative renvoie `PRIVATE_DOCUMENT_LOCKED` (409). Le dépôt d'un document privé coûte 1 crédit payant (`paid_credits`) : les crédits gagnés par les dépôts ne sont jamais utilisés pour le financer. Un dépôt privé ne rapporte pas non plus les crédits de dépôt (`creditsParUpload`), réservés aux documents publics.
- **Délai de sécurité (clearing)** : chaque crédit du ledger porte une date `available_at`. Une vente n'est retirable qu'après `MIN_PAYOUT_DELAY_HOURS` (48 h par défaut). Le tableau de bord distingue solde total, solde en attente de disponibilité, solde réservé et solde retirable.
- **Écran admin des retraits** : `GET /admin/seller-payouts` renvoie, pour chaque retrait, le solde du ledger, le solde retirable, le solde réservé et le nombre de retraits actifs du vendeur.

## 11.10.bis Revenus complémentaires

- **Mise en avant de documents** : un vendeur dépense des crédits (`FEATURED_COST_CREDITS`, 10 par défaut) pour placer un document en tête du catalogue pendant `FEATURED_DURATION_DAYS` (30 jours). `POST /documents/:id/feature` ; tri prioritaire dans le catalogue et la page auteur ; badge « À la une ».
- **Badge vendeur vérifié** : `seller_profiles.verified_badge`, accordé/retiré par l'admin. Affiché sur la page auteur et les cartes documents.
- **Packs de crédits avec bonus** : chaque pack peut inclure `bonus` crédits offerts ; les crédits bonus sont ajoutés à la commande et affichés sur la page d'achat.

## 11.11 Sécurité et conformité

- La clé API SasPay reste côté serveur uniquement.
- Le webhook vérifie `X-Webhook-Signature` et `X-Webhook-Timestamp`.
- Le corps brut est utilisé pour recalculer la signature.
- Les webhooks sont dédupliqués.
- Le statut réel vient toujours de `verify`, jamais d'une redirection.
- Seul `SUCCESS` autorise le téléchargement.
- Les vendeurs ne peuvent modifier que leurs propres documents.
- Les actions admin sont journalisées.
- Les montants sont en chaînes décimales.
- Les erreurs `401`, `403`, `422`, `429` ont un comportement défini.

## 11.12 Tests avant mise en production

1. Utiliser `sk_test_...` avec l'URL sandbox.
2. Tester un achat avec un numéro finissant par `0` → `SUCCESS`.
3. Tester un numéro finissant par `1` → `FAILED`.
4. Tester un numéro finissant par `9` → attente infinie.
5. Vérifier que le webhook arrive en `200`.
6. Vérifier que le téléchargement est bloqué avant paiement.
7. Vérifier que le téléchargement est autorisé après `SUCCESS`.
8. Vérifier qu'un double webhook ne crédite pas deux fois.
9. Tester un retrait sandbox si disponible.
10. Lancer `npm run saspay:check`.
11. Passer ensuite en `sk_live_...` avec un petit montant réel.

## 11.13 Déploiement

1. Appliquer les migrations DB.
2. Déployer le backend.
3. Déployer le frontend.
4. Vérifier `GET /api/health`.
5. Vérifier `POST /api/webhooks/saspay` avec `webhook.test`.
6. Tester un achat réel de petit montant.
7. Surveiller les logs Render et les webhook logs SasPay.

## 11.14 Checklist finale

- [ ] Vendeur peut s'inscrire et être validé
- [ ] Document payant visible dans le catalogue
- [ ] Acheteur peut acheter via SasPay
- [ ] Paiement vérifié avec `SUCCESS`
- [ ] Téléchargement autorisé après paiement
- [ ] Commission enregistrée
- [ ] Ledger vendeur crédité
- [ ] Retrait demandé et traité
- [ ] Aucun double crédit
- [ ] Aucun téléchargement avant paiement