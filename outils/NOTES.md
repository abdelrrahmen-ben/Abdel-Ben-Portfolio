# Notes de construction — site Abdel Ben (abdelben.fr)

## Comment ça marche
- **Source unique** : l'objet `SITE` en tête de `public/site.js` (prix, délais, formules, démos, contact, adresse d'envoi du formulaire). Chaîne vide `""` = affiché « [À COMPLÉTER] ».
- **Génération** : `python3 outils/build.py` réécrit `public/index.html`, `mentions-legales.html`, `confidentialite.html`, `404.html`, `_headers`, `_redirects`, `robots.txt`, `sitemap.xml`, `favicon.svg`. Ne jamais retoucher ces fichiers à la main.
- **Tester** : `python3 outils/serveur.py` puis http://localhost:8000 (imite Cloudflare : adresses sans `.html` + en-têtes de `_headers`, CSP comprise).
- **Réglages visuels** : uniquement dans `:root` de `public/style.css`.

## Pourquoi pas le moteur `modele/` du skill site-artisan
Le moteur génère un site d'artisan multi-pages (services, communes, blog, Vercel) : trop spécifique pour une page unique. J'ai gardé sa méthode (SITE → build.py → HTML, contrôles avant écriture, CSP générée) dans une structure statique simple.

## Cloudflare Pages : réglage à faire une fois
- Dans Cloudflare Pages → Paramètres de compilation : **Commande de compilation** vide (ou `python3 outils/build.py`), **Répertoire de sortie** : `public`.
- Pourquoi `public/` : Cloudflare Pages n'a pas de fichier d'exclusion ; sans dossier de sortie, `outils/`, `maquette du site/` et `captures/` seraient en ligne.
- Cloudflare redirige déjà `/page.html` → `/page` ; les liens du site utilisent donc `/mentions-legales` et `/confidentialite`. `_redirects` ajoute `/index.html` → `/` (301) comme demandé.
- Format `_headers` / `_redirects` vérifié sur la documentation Cloudflare Pages (16/12/2026) : 100 règles d'en-têtes max, 2 000 caractères par ligne (contrôlé par build.py).

## Règle à appliquer côté démos (pour que la fenêtre de démo les affiche)
Aujourd'hui les démos envoient `X-Frame-Options: DENY` : la fenêtre affiche l'état « indisponible » (c'est l'état normal tant que rien n'est fait). Dans le dépôt **de chaque démo** (pas ici) :
1. Supprimer l'en-tête `X-Frame-Options` (il ne sait pas autoriser un seul site).
2. Dans la `Content-Security-Policy` de la démo, remplacer `frame-ancestors 'none'` (ou l'ajouter) par :
   `frame-ancestors https://abdelben.fr`
   (ajouter `https://www.abdelben.fr` seulement si le site est aussi servi sur www).
   Sur Vercel (`vercel.json` de la démo), la valeur exacte de l'en-tête devient par exemple :
   `"Content-Security-Policy": "...; frame-ancestors https://abdelben.fr"` et l'entrée `X-Frame-Options` est retirée.
3. Ici, dans `SITE.demos` : remplir `adresse` (ex. `https://plomberie-duval.vercel.app`) et passer `integrable` à `true`, puis `python3 outils/build.py` : l'origine de la démo est ajoutée seule à `frame-src` de notre CSP.

## Choix faits sans question (le plus simple)
- **Point de rupture** : mise en page « ordinateur » à partir de 1024 px (64rem). Entre 390 et 1024 px : mise en page téléphone (la maquette ne montre que 390 et 1440).
- **Téléphone vide** : le bouton « Appeler » de la barre du bas (téléphone) devient « Écrire » (lien email) tant que `SITE.contact.telephone` est vide ; partout ailleurs « Téléphone [À COMPLÉTER] » sans lien (pas de faux numéro `tel:+33000000000` de la maquette).
- **Démos** : https://plomberie.abdelben.fr et https://renovation.abdelben.fr (16/12/2026). Elles n'envoient aujourd'hui ni `X-Frame-Options` ni CSP : elles s'affichent déjà dans la fenêtre (`integrable: true`), mais n'importe quel site peut aussi les afficher. Poser quand même la règle `frame-ancestors https://abdelben.fr` ci-dessus ; l'aperçu local (localhost) ne pourra alors plus les afficher : c'est normal.
- **Captures** : `public/images/demo-duval-*.webp` et `demo-garnier-*.webp` (carte 660×412, page entière 1200 px de large), prises le 16/12/2026, refaites le 17/12/2026 après la refonte des démos (script de capture : barre d'appel retirée, 1440 px de large, réduites en webp par Chromium). À refaire si les démos changent.
- **Adresse de démo vide** : « Ouvrir dans un nouvel onglet » est grisé et la fenêtre dit « Adresse de la démo pas encore en ligne ».
- **Détection d'une démo bloquée** : impossible de lire une iframe d'un autre site. D'où le réglage `integrable` (false = « indisponible » directement) + délai de 10 s sans chargement → « indisponible ».
- **iframe** : `sandbox="allow-scripts allow-same-origin"` (minimum pour que la démo fonctionne : scripts et polices de son propre domaine ; pas de formulaires, pas de fenêtres, pas de navigation du site parent), créée seulement à l'ouverture, `loading="lazy"`.
- **Fenêtre** : élément `<dialog>` (Échap, fond inerte), piège à focus ajouté en JS, clic sur le voile = fermeture, défilement du fond bloqué, animation 180 ms coupée par `prefers-reduced-motion`.
- **Formulaire** : aucune page ni formule présélectionnée (la maquette de la page montrait « 3 » et « 50 € » cochés à titre d'exemple ; la planche des états montre « formule à choisir »). Choix obligatoires avec message d'erreur.
- **« Plus de 5 pages »** : estimation « à partir de 550 € + 55 € par mois » (une page en plus au minimum), calculée depuis `SITE.offre.pageEnPlus`.
- **Endpoint vide** : à l'envoi, alerte « Le formulaire n'est pas encore branché : votre demande n'a pas été envoyée » + téléphone et email. Aucun succès simulé.
- **Anti-spam** : champ piège caché + envoi en moins de 3 s ignoré (sans rien envoyer).
- **Sans JavaScript** : les 3 étapes s'affichent l'une sous l'autre, bouton d'envoi désactivé, message avec email et téléphone.
- **Script** : aucun script en ligne ; `site.js` chargé avec une empreinte SRI (`integrity="sha384-…"`) recalculée à chaque génération ; CSP `script-src 'self'`.
- **Polices** : Archivo (latin, variable 500–700, fichier extrait de la maquette) et Source Serif 4 (latin, variable 400–600, téléchargée une fois depuis Google Fonts) dans `public/polices/`, licence OFL.
- **Hébergeur** (mentions légales) : Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107, États-Unis — à vérifier sur cloudflare.com/website-terms ; téléphone de l'hébergeur laissé `[À COMPLÉTER]`.
- **Page 404** : ajoutée (pas dans la maquette), même gabarit que les mentions légales.
- **Favicon** : carré bleu acier avec « AB » (pas dans la maquette).
- **Domaine** : « environ 7 à 10 € par an » retiré (proposition 6 acceptée).
- **Image de partage** : `public/images/partage.jpg` (1200×630, JPEG car le webp n'est pas lu partout en aperçu de lien), créée par `python3 outils/image_partage.py`.
- **Médiation** : `SITE.legal.clientsProfessionnelsSeulement = true` → pas de ligne « Médiateur » dans le pied ; texte B2B dans les mentions légales. Passer à `false` si vous vendez un jour à des particuliers (médiateur alors obligatoire).
- **CGV** (`/cgv`) : construites depuis `SITE.offre` ; les choix commerciaux non fournis (validité du devis, paiement, taux de pénalités, propriété du site, tribunal) sont dans `SITE.legal.cgv`, affichés `[À COMPLÉTER]`. Modèle à faire relire.

## Propositions (16/12/2026)
Les 8 acceptées. SIRET, adresse, téléphone et conditions des CGV remplis le 16/12/2026. Tribunal : « tribunal de commerce d'Évry » (Évry ne fait pas partie des tribunaux des activités économiques expérimentaux), à confirmer par un juriste. La n° 7 était déjà en place (« Écrire » devient « Appeler » dès que `telephone` et `telephoneLien` sont remplis).

## Vitesse (16/12/2026)
- `style.css` est recopié dans chaque page (`<style>`) par `build.py` et autorisé dans la CSP par son empreinte `sha256` : plus de fichier qui bloque l'affichage. Toujours modifier `public/style.css` puis relancer `python3 outils/build.py` (sinon l'empreinte ne correspond plus et la page s'affiche sans style).
- Captures des cartes en 3 tailles (330, 540, 660 px) avec `srcset` : chaque écran télécharge la plus petite suffisante. Nouvelle démo : fournir `capture` (660 px) et créer les versions `-330.webp` et `-540.webp` à côté.
- Lighthouse mobile en local : Performance, Accessibilité, Bonnes pratiques et SEO à 100.

## Logo (16/12/2026)
- Fichiers d'origine dans `logo/` (horizontal, empilé, symbole A ; SVG, PDF, PNG ; règles dans `logo/LISEZ-MOI.md`).
- En-tête : `public/images/logo-abdel-ben.svg` (horizontal encre), hauteur `--logo-haut` dans `:root` (38 px téléphone = 129 px de large, minimum 120 px ; 44 px ordinateur).
- Favicons et `site.webmanifest` copiés tels quels à la racine de `public/` (plus générés par `build.py`).
- Image de partage régénérée avec le logo : `python3 outils/image_partage.py`.


## Refonte du 17/12/2026
- Couleurs (dans `:root` de `public/style.css`) : un seul fond crème #F7F3EC, cartes #FFFDF9, texte #1B1916, texte secondaire #5A5148, une seule couleur d'action brique #A4442A (survol #82351F). `outils/maquette-tokens.md` décrit l'ancienne maquette (bleu) : il n'est plus à jour.
- Titres en Archivo 600 (et non 700), textes en Source Serif 4. Grand titre 46 px sur ordinateur.
- Cible : artisans et indépendants. Textes du site client rédigés par Abdel, photos fournies par le client (repris dans les CGV).
- Visuel du haut : vraies captures de plomberie.abdelben.fr (`images/hero-duval-*.webp`), à refaire si la démo change.
- Section « Vos questions » : fonction `questions()` dans `build.py`, réponses tirées de SITE quand c'est un chiffre.
- Aucune carte « Prochaine démo » : flèches sur ordinateur à partir de 4 démos, sinon les cartes se partagent la largeur.

## Refonte « Éditorial chaleureux » (maquette A), 17/12/2026

Remplace la section précédente pour le design. Choix validés par Abdel :
- Polices : Newsreader (titres, 500) + Public Sans (texte), hébergées dans `public/polices/` (licence SIL OFL 1.1). Archivo et Source Serif 4 retirées.
- Palette dans `:root` de `style.css` : ivoire #F6F2EA, papier #FFFDFA, encre #211F1C, brun #625950, terracotta #A64025 réservé aux actions et à quelques détails (filet du surtitre, numéros d'étapes, puces).
- Échelle : H1 38 / 46 / 54 / 58 px (téléphone, tablette, ordinateur, grand écran), H2 30 / 34 / 38 / 40 px.
- Boutons à angles légers (4 px), pas de pilule ; bouton principal plein terracotta, secondaire avec bordure encre.
- En-tête : logo, 4 liens (Réalisations, Tarifs, Méthode, Questions) et bouton devis ; sous 1024 px, bouton « Menu » + barre d'action fixe en bas (Appeler / Devis gratuit).
- Titre : « Votre savoir-faire mérite un site à sa hauteur. » (choisi par Abdel). Pas de photo dans « Un seul interlocuteur » (choix d'Abdel).
- Réalisations : un bloc par démo (image, secteur, nom, présentation, points vérifiés dans les dépôts des démos, mention « entreprise fictive »). Les démos gardent leurs propres couleurs.
- Tarifs en registre (lignes séparées par des filets), sans badge « recommandée ».

## Site en 4 pages, couleurs et animations (17/12/2026)

Choix d'Abdel :
- 4 pages : `/` accueil (titre, aperçu des réalisations, bande des tarifs, interlocuteur), `/realisations`, `/tarifs` (tarifs, méthode, questions), `/devis` (formulaire et contact). Chaque page finit par l'appel « Parlons de votre site ».
- Couleurs en plus : vert sauge (`--sauge`, `--sauge-clair`) pour les étiquettes et les fonds clairs, ocre (`--ocre`) pour les détails, brun nuit (`--nuit`) pour la bande des tarifs et le pied de page. Le terracotta reste réservé aux boutons.
- Animations modérées : blocs qui apparaissent au défilement (classe `revele`), en-tête qui se cache en descendant et revient en remontant, menu animé, fondu entre les pages, questions qui s'ouvrent en douceur. Tout est coupé si le visiteur a choisi « réduire les animations ».
- Barre du bas « Appeler / Devis gratuit » sur tous les écrans : elle n'apparaît que quand aucun élément marqué `data-cta` (boutons du haut, bouton devis de l'en-tête, appel final, formulaire, pied de page) n'est visible.

## Troisième démo : Maison Ravel (23/12/2026)
- Restaurant fictif à Bordeaux, https://restaurant.abdelben.fr, dépôt `site-restaurant`. Sa règle `frame-ancestors` autorise seulement https://abdelben.fr.
- Accueil : trois cartes sur une ligne à partir de 1024 px.
- Captures `public/images/demo-ravel-*.webp` : haut de page 1440 x 899, page entière prise avec les animations réduites.
- Page 404 : `wrangler.jsonc` (racine) demande à Cloudflare d'afficher `public/404.html` pour une adresse inconnue. Sans lui, la page était vide.
