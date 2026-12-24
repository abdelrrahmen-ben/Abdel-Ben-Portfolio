# Outil de prospection (V1)

Outil privé, prévu à l'adresse `crm.abdelben.fr`. Il garde vos prospects, crée leur lien de démo, prépare le message et note les visites.

## Ce qu'il y a dans ce dossier

| Fichier | Rôle |
|---|---|
| `src/index.js` | Programme : API, limite du jour, doublons, visites |
| `src/regles.js` | Statuts, services, modèle de message, contrôles des champs |
| `src/acces.js` | Vérifie que c'est bien vous (Cloudflare Access) |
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

## Mise en ligne (dans cet ordre)

1. `npx wrangler@4 login`
2. `npx wrangler@4 d1 create prospection --jurisdiction eu`, puis copier l'identifiant dans `wrangler.jsonc` (`database_id`)
3. `npx wrangler@4 d1 migrations apply prospection --remote`
4. `npx wrangler@4 deploy` : l'outil refuse tout le monde tant que les étapes 5 et 6 ne sont pas faites
5. Cloudflare, Zero Trust, Access : créer une application pour `crm.abdelben.fr`, connexion par code email, une seule adresse autorisée
6. `npx wrangler@4 secret put` pour `ACCES_EQUIPE` (ex. `nom.cloudflareaccess.com`), `ACCES_AUD` (identifiant de l'application) et `ACCES_EMAIL`
7. Vérifier que `crm.abdelben.fr` demande bien un code, puis publier la branche de la démo plomberie

## Base de données

- `prospects` : les fiches. `evenements` : ouvertures du lien, visites, envois.
- `oppositions` : empreintes des coordonnées à ne plus contacter, gardées après suppression de la fiche.
- `reglages` : limite du jour, durée de conservation, modèle.
- Sauvegarde : Cloudflare permet de revenir en arrière de 7 jours (offre gratuite). Bouton « Télécharger mes prospects » dans Réglages.

## Comment une visite est comptée

- **Lien chargé** : le lien a été demandé, souvent par le robot d'aperçu de WhatsApp. Ce n'est pas une visite.
- **Visite** : la page est restée visible deux secondes. Les actualisations dans la demi-heure ne comptent pas.
- Cela ne prouve pas qui a ouvert le lien. Sans cookie ; le prospect peut refuser le suivi, ce qui efface ses visites.
