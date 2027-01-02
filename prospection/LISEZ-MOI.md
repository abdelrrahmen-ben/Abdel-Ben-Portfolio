# Outil de prospection (V3)

Outil privé, prévu à l'adresse `crm.abdelben.fr`. Il garde vos prospects, crée leur lien de démo, prépare le message et note les visites.

## Ce qu'il y a dans ce dossier

| Fichier | Rôle |
|---|---|
| `src/index.js` | Programme : API, doublons, visites |
| `src/regles.js` | Statuts, services, modèle de message, contrôles des champs |
| `public/selection.js` | Recherche automatique : trouve, vérifie, ajoute |
| `src/claude.js` | Échanges avec Claude, qui vérifie les finalistes |
| `public/registre.js` | Lecture des listes officielles |
| `public/sites.js` | Cherche si un plombier a déjà un site |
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
    python3 tests/recherche.py             (vraies listes, moteur web simulé)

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
- Vous pouvez relancer quand vous voulez, même le jour même : le délai est un conseil. Si la personne a regardé sa démo, le message prêt lui demande ce qu'elle en pense (`modele_vu` dans `src/regles.js`). « Personne recontactée » enregistre la relance.
- En haut de Suivi, les chiffres du jour (comparés à hier) et du mois (comparés au mois dernier à la même date), puis « Jour par jour » sur deux mois. Une personne compte une seule réponse, le jour où vous la notez. Supprimer une fiche retire ses chiffres.
- Trois visites ou plus, une relance et pas de réponse : la fiche propose un dernier message (`modele_dernier` dans `src/regles.js`) qui annonce la fin de la démo sous 4 jours environ, et « Couper le lien ». Le lendemain du jour annoncé, la personne apparaît dans « Liens à couper » de l'accueil. Rien n'est coupé tout seul.
- Rechercher, « Par email » : cherche les plombiers sans portable dont la liste officielle donne l'email, et range à côté ceux qui n'ont pas répondu 4 jours après leur dernière relance (un seul essai, `modele_email` dans `src/regles.js`). La phrase de refus est ajoutée à chaque email : la CNIL la demande. Sur ordinateur le bouton ouvre Gmail, sur téléphone l'application d'email.
- L'onglet Suivi range les personnes recontactées : « Ont répondu », « J'attends leur réponse », « Pas répondu » (toutes les relances faites, soit 3 contacts avec le réglage de départ).
- Comparaison de messages : chaque prospect garde la même version, A ou B. Il faut au moins 30 envois de chaque pour comparer.

## Raccourci iPhone

Réglages, « Créer mon code » : donne une adresse et un code pour l'application Raccourcis. Ils affichent seulement quatre nombres, jamais de nom ni de numéro.
Code perdu ou téléphone volé : créez un nouveau code, l'ancien ne marche plus.

## Widget iPhone

`public/widget.js` se copie depuis Réglages et se colle dans l'application gratuite Scriptable. Il lit la même adresse, avec le même code que le raccourci, gardé dans le trousseau de l'iPhone.

## Rechercher des clients

Page « Rechercher », bouton « Rechercher 10 clients ». L'outil part de la ville indiquée et élargit (10, 20, 35 puis 60 km) jusqu'à en trouver 10. La page doit rester ouverte pendant la recherche. Pour chaque plombier :

1. **Liste des artisans RGE** (ADEME) : nom, portable, email. Seuls les plombiers sont gardés.
2. **Registre des entreprises** : ouverte, n'a pas refusé la prospection, prénom du président ou du gérant (rien s'il y en a deux).
3. **Bodacc** : pas de liquidation, redressement ni radiation.
4. **Son site** : liste officielle des .fr, adresses probables, puis recherche sur tout le web (Tavily) avec son nom et son nom commercial. La page doit porter son numéro, ou sa ville et son métier.

Gardé : un portable, et pas de site ou un site non adapté au téléphone. Dans le doute, il est confié à Claude s'il est branché, sinon écarté avec la raison affichée. Une adresse devinée qui ne répond pas ne compte que si le moteur web la cite aussi ; une adresse morte, à vendre ou « en construction » compte comme pas de site. Avec Claude, les plombiers sans portable mais avec un email sont gardés pour « Par email ». Google Maps n'est pas lu (ses conditions l'interdisent) : un bouton sur la fiche l'ouvre.
Les plombiers écartés sont retenus deux mois dans le navigateur, pour ne pas les revérifier.

**Moteur de recherche web.** Sans clé, l'accès d'essai de Tavily s'arrête après une quinzaine de recherches. Avec un compte gratuit (tavily.com, sans carte, 1 000 recherches par mois) :

    npx -y wrangler@4 secret put CLE_RECHERCHE --config wrangler.jsonc

**Vérification par Claude** (facultative, avec votre abonnement). L'outil trie, puis confie ses finalistes à une tâche Claude en ligne, qui regarde les sites et répond oui ou non. Seuls les oui deviennent des clients. Si le moteur web bloque ou s'il ne reste plus assez de plombiers, l'outil demande votre accord avant de confier la recherche à Claude. Sans jeton, l'outil marche comme avant, sans Claude.

1. Sur claude.ai/code, environnement « Default » : accès internet « Full ».
2. Sur claude.ai/code/routines, tâche « CRM : vérification des plombiers », Edit, Trigger, API, Generate token. Puis, dans ce dossier, coller le jeton :

       npx -y wrangler@4 secret put CLAUDE_JETON --config wrangler.jsonc

**Relances préparées par Claude.** Deux fois par jour (9 h et 15 h l'hiver), s'il y a quelqu'un à relancer, la même tâche écrit jusqu'à 40 messages personnalisés, visibles dans la fiche, et envoie une notification. Elle vérifie aussi 10 plombiers en attente. Rien n'est envoyé au prospect : c'est toujours vous.

**Répondre avec l'IA.** Dans la fiche d'une personne déjà contactée : collez ce qu'elle a écrit, touchez « Répondre avec l'IA ». Claude prépare la réponse, souvent en moins d'une minute, avec un conseil. « Corriger l'IA sur ce message » la change selon votre remarque, bonne ou mauvaise. Vos 30 dernières remarques, sans le nom des personnes, sont relues avant chaque nouveau message : l'IA prend vos goûts. Les relances s'arrêtent, rien ne part tout seul. Ni téléphone ni email ne sont transmis.

La consigne est dans `outils/consigne-claude.md` : la changer aussi dans la tâche. Test sans abonnement : `tests/claude.py`.

La liste des .fr est dans `public/noms-fr.txt`. À refaire tous les deux ou trois mois : `sh outils/noms-fr.sh 202702` (année et mois), puis remettre en ligne.

Ajout à la main : `node outils/ajouter-prets.mjs liste.json` (ordinateur), puis avec `--remote` (en ligne). Ce fichier contient des coordonnées : jamais dans ce dossier.

## Base de données

- `prospects` : les fiches. `evenements` : ouvertures du lien, visites, envois.
- `oppositions` : empreintes des coordonnées à ne plus contacter, gardées après suppression de la fiche.
- `reglages` : durée de conservation, modèle.
- Sauvegarde : Cloudflare permet de revenir en arrière de 7 jours (offre gratuite). Bouton « Télécharger mes prospects » dans Réglages.

## Comment une visite est comptée

- **Lien chargé** : le lien a été demandé, souvent par le robot d'aperçu de WhatsApp. Ce n'est pas une visite.
- **Visite** : la page est restée visible deux secondes. Les actualisations dans la demi-heure ne comptent pas.
- Cela ne prouve pas qui a ouvert le lien. Sans cookie ; le prospect peut refuser le suivi, ce qui efface ses visites.
