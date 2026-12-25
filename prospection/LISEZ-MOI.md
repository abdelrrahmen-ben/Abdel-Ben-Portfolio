# Outil de prospection (V2)

Outil privé, prévu à l'adresse `crm.abdelben.fr`. Il garde vos prospects, crée leur lien de démo, prépare le message et note les visites.

## Ce qu'il y a dans ce dossier

| Fichier | Rôle |
|---|---|
| `src/index.js` | Programme : API, limite du jour, doublons, visites |
| `src/regles.js` | Statuts, services, modèle de message, contrôles des champs |
| `public/registre.js` | Recherche de plombiers dans le registre officiel |
| `src/acces.js` | Vérifie que c'est bien vous (mot de passe) |
| `public/` | L'interface |
| `migrations/` | Structure de la base de données |
| `tests/` | Contrôles automatiques |

La page personnalisée est dans l'autre projet : `plomberie-duval/programme/index.js`.

## Essayer sur l'ordinateur

Une seule fois, dans ce dossier : créer un fichier `.dev.vars` contenant `ACCES_LOCAL=oui` et `ADRESSE_DEMO=http://localhost:8788`, puis :

    npx wrangler@4 d1 migrations apply prospection --local

Ensuite, dans deux fenêtres du Terminal :

    npx wrangler@4 dev --port 8787        (dans ce dossier, puis ouvrir http://localhost:8787)
    npx wrangler@4 dev --port 8788        (dans plomberie-duval)

`.dev.vars` ne quitte jamais l'ordinateur. Ne mettez jamais `ACCES_LOCAL` en ligne : il ouvre l'outil sans connexion.

## Tests

    node --test tests/*.test.mjs
    python3 tests/parcours.py              (les deux programmes doivent tourner)
    python3 tests/recherche.py             (interroge le vrai registre)

## Mise en ligne (dans cet ordre)

1. `npx wrangler@4 login`
2. `npx wrangler@4 d1 create prospection --jurisdiction eu`, puis copier l'identifiant dans `wrangler.jsonc` (`database_id`)
3. `npx wrangler@4 d1 migrations apply prospection --remote`
4. `npx wrangler@4 deploy` : l'outil refuse tout le monde tant que l'étape 5 n'est pas faite
5. Créer le mot de passe. Cette commande en fabrique un long et le met dans le presse-papiers :

       P=$(openssl rand -hex 16); printf %s "$P" | pbcopy; printf %s "$P" | npx -y wrangler@4 secret put MOT_DE_PASSE

   Le coller sur `crm.abdelben.fr` et l'enregistrer dans l'app Mots de passe. La relancer change le mot de passe et déconnecte tous les appareils (utile si le téléphone est perdu).
6. Vérifier que `crm.abdelben.fr` demande bien le mot de passe, puis publier la branche de la démo plomberie

## Mettre à jour l'outil déjà en ligne

    npx wrangler@4 d1 migrations apply prospection --remote
    npx wrangler@4 deploy

## Recherche de plombiers

- Source : registre officiel (`recherche-entreprises.api.gouv.fr`) et annuaire des communes (`geo.api.gouv.fr`), gratuits et sans clé. Votre navigateur les interroge directement.
- Seules les entreprises ouvertes, dont l'activité déclarée est l'installation d'eau et de gaz (code 43.22A), sont montrées. Celles qui refusent la prospection au registre sont écartées.
- Le registre ne donne ni téléphone ni site : une fiche ajoutée reste « à vérifier », sans message, jusqu'à votre vérification.

## Base de données

- `prospects` : les fiches. `evenements` : ouvertures du lien, visites, envois.
- `oppositions` : empreintes des coordonnées à ne plus contacter, gardées après suppression de la fiche.
- `reglages` : limite du jour, durée de conservation, modèle.
- Sauvegarde : Cloudflare permet de revenir en arrière de 7 jours (offre gratuite). Bouton « Télécharger mes prospects » dans Réglages.

## Comment une visite est comptée

- **Lien chargé** : le lien a été demandé, souvent par le robot d'aperçu de WhatsApp. Ce n'est pas une visite.
- **Visite** : la page est restée visible deux secondes. Les actualisations dans la demi-heure ne comptent pas.
- Cela ne prouve pas qui a ouvert le lien. Sans cookie ; le prospect peut refuser le suivi, ce qui efface ses visites.
