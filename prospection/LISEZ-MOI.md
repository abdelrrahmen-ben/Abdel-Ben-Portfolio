# Outil de prospection (V3)

Outil privé, prévu à l'adresse `crm.abdelben.fr`. Il garde vos prospects, crée leur lien de démo, prépare le message et note les visites.

## Ce qu'il y a dans ce dossier

| Fichier | Rôle |
|---|---|
| `src/index.js` | Programme : API, limite du jour, doublons, visites |
| `src/regles.js` | Statuts, services, modèle de message, contrôles des champs |
| `public/registre.js` | Recherche de plombiers dans les listes officielles |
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
    python3 tests/relances.py              (avance le temps dans la base locale)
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

## Relances

- Après un premier message, une relance est prévue 4 jours plus tard, puis une seconde, jamais le week-end. Les deux nombres se changent dans Réglages.
- Elles s'arrêtent dès que le statut passe à une réponse, un refus, « Prospect perdu » ou « Client gagné ». Rien ne part tout seul.
- Une seule relance par jour au plus, et pas avant la date prévue, sauf si la personne vient de regarder sa démo.
- Comparaison de messages : chaque prospect garde la même version, A ou B. Il faut au moins 30 envois de chaque pour comparer.

## Raccourci iPhone

Réglages, « Créer mon code » : donne une adresse et un code pour l'application Raccourcis. Ils affichent seulement quatre nombres, jamais de nom ni de numéro.
Code perdu ou téléphone volé : créez un nouveau code, l'ancien ne marche plus.

## Widget iPhone

`public/widget.js` se copie depuis Réglages et se colle dans l'application gratuite Scriptable. Il lit la même adresse, avec le même code que le raccourci, gardé dans le trousseau de l'iPhone.

## Clients prêts

La page « Prêts » montre les plombiers choisis et vérifiés à la main, tant que leur premier message n'est pas parti. Pour en ajouter : `node outils/ajouter-prets.mjs liste.json` (ordinateur), puis avec `--remote` (en ligne). Le fichier `liste.json` contient des coordonnées : ne le mettez jamais dans ce dossier. Le prénom du dirigeant est demandé pour chacun (registre officiel). Un prospect déjà connu ou qui a refusé est écarté tout seul.

## Recherche de plombiers

Sources publiques, gratuites et sans clé, interrogées directement par votre navigateur :
Seuls les plombiers sont gardés : « plomb » dans le nom, ou code officiel 43.22A sans signe d'un autre métier (climatisation, énergie, rénovation, isolation).
Les services sont cochés d'après les certifications et le nom. Les avis Google ne sont pas lus par l'outil : à regarder soi-même sur la fiche.

- **Liste des artisans RGE** (ADEME) : entreprises certifiées, avec téléphone. C'est le choix conseillé.
- **Registre des entreprises** : écarte celles qui sont fermées ou qui refusent la prospection. Sert aussi pour « Autres, avec salariés », sans téléphone.
- **Bodacc** : écarte les liquidations, redressements et radiations.
- **geo.api.gouv.fr** : position des villes.

Un plombier qui a un site est écarté : site déclaré, email à son propre nom de domaine, ou site trouvé par l'outil.
Dans la recherche, « Site internet » choisit entre les plombiers sans site et ceux dont le site est à améliorer. Le message s'adapte seul : si l'adresse du site est remplie sur la fiche, le modèle « s'il a déjà un site » est utilisé. Les deux modèles se changent dans Réglages.

Seuls les plombiers joignables sur un portable sont proposés. L'outil prend le 06 ou 07 dans la liste officielle, sinon sur le site du plombier. S'il n'y a qu'un fixe, il est masqué et compté.

Pour le trouver, l'outil cherche son nom et ses initiales dans la liste officielle des adresses en .fr (Afnic, données ouvertes, novembre 2026), essaie aussi les adresses probables en .fr et .com, puis ouvre la page pour vérifier qu'elle porte son téléphone, son SIREN, ou sa ville et son métier. Un site en .com au nom inattendu, ou en .fr sans mot du métier, peut encore lui échapper : regardez Google Maps avant d'ajouter.

La liste est dans `public/noms-fr.txt`. À refaire tous les deux ou trois mois : `sh outils/noms-fr.sh 202702` (année et mois), puis remettre en ligne.
Aucune liste ne garantit qu'une entreprise travaille encore : une fiche ajoutée reste « à vérifier », sans message, jusqu'à votre contrôle.

## Base de données

- `prospects` : les fiches. `evenements` : ouvertures du lien, visites, envois.
- `oppositions` : empreintes des coordonnées à ne plus contacter, gardées après suppression de la fiche.
- `reglages` : limite du jour, durée de conservation, modèle.
- Sauvegarde : Cloudflare permet de revenir en arrière de 7 jours (offre gratuite). Bouton « Télécharger mes prospects » dans Réglages.

## Comment une visite est comptée

- **Lien chargé** : le lien a été demandé, souvent par le robot d'aperçu de WhatsApp. Ce n'est pas une visite.
- **Visite** : la page est restée visible deux secondes. Les actualisations dans la demi-heure ne comptent pas.
- Cela ne prouve pas qui a ouvert le lien. Sans cookie ; le prospect peut refuser le suivi, ce qui efface ses visites.
