# Formulaire de devis : mise en service

Ce dossier contient le petit programme Cloudflare qui reçoit le formulaire de devis
d'abdelben.fr et vous l'envoie par email. Il ne garde aucune donnée.
Votre adresse personnelle n'est écrite nulle part dans le code : c'est un « secret » Cloudflare.

À faire **une seule fois**, dans cet ordre.

## 1. Recevoir les emails de contact@abdelben.fr (Email Routing)

Dans le tableau de bord Cloudflare, ouvrez le domaine **abdelben.fr**, puis **Email** > **Email Routing**.

1. Cliquez sur **Activer** (ou « Commencer ») et acceptez d'ajouter les enregistrements DNS proposés.
2. Onglet **Adresses de destination** : ajoutez votre adresse personnelle. Cloudflare vous envoie un email : cliquez sur le lien de vérification.
3. Onglet **Règles de routage** : créez la règle **contact@abdelben.fr → votre adresse personnelle**.
4. Test : écrivez à contact@abdelben.fr depuis une autre boîte, le message doit arriver chez vous.

## 2. Autoriser l'envoi depuis abdelben.fr (Email Sending)

Dans le tableau de bord Cloudflare : **Compute** > **Email Service** > **Email Sending** > **Onboard Domain** (ajouter un domaine), choisissez **abdelben.fr** et acceptez les enregistrements DNS proposés. Comptez 5 à 15 minutes avant que ce soit actif.

## 3. Mettre le programme en ligne (Terminal)

Gardez bien `--config wrangler.toml` : sans lui, la commande s'applique au site entier et non à ce programme.

Ouvrez le Terminal, puis tapez ces commandes une par une :

```bash
source ~/.nvm/nvm.sh
cd "/Users/labete2/Desktop/AbdelBen Site web/worker-devis"
npx wrangler@latest login
```
Le navigateur s'ouvre : connectez-vous à Cloudflare et cliquez sur **Allow**.

```bash
npx wrangler@latest deploy --config wrangler.toml
```

```bash
npx wrangler@latest secret put DESTINATION --config wrangler.toml
```
Tapez votre adresse personnelle **vérifiée à l'étape 1**, puis Entrée.

## 4. Prévenez Claude

Il teste l'adresse https://abdelben.fr/api/devis, puis branche le formulaire du site dessus
(réglage `SITE.formulaire.endpoint` dans `public/site.js`).

## En cas de problème

- `deploy` refuse la partie `[[ratelimits]]` : supprimez ce bloc de `wrangler.toml` et relancez (la limite d'envois est alors désactivée, le reste fonctionne).
- Les demandes n'arrivent pas : vérifiez que l'adresse de destination est bien « Vérifiée » à l'étape 1 et que le domaine est actif à l'étape 2. Les erreurs sont visibles dans **Workers & Pages** > **abdelben-devis** > **Logs** (sans données personnelles).
