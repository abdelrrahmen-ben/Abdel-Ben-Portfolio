# Site Abdel Ben (abdelben.fr)

Page unique de présentation + fenêtre de démo + formulaire de devis en 3 étapes. HTML, CSS et JavaScript simples, hébergé sur Cloudflare Pages.

- Modifier un prix, un délai, une démo, le contact : objet `SITE` en haut de `public/site.js`.
- Modifier une couleur, une taille : `:root` en haut de `public/style.css`.
- Puis lancer : `python3 outils/build.py`
- Tester en local : `python3 outils/serveur.py` puis ouvrir http://localhost:8000

Détails, choix et règle à appliquer sur les démos : `outils/NOTES.md`.
Cloudflare Pages : répertoire de sortie `public`.
