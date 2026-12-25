#!/usr/bin/env python3
"""Génère le site Abdel Ben dans public/.

Source unique : l'objet SITE de public/site.js (prix, délais, formules, démos, contact).
Lancer :  python3 outils/build.py
Il écrit : index.html, mentions-legales.html, confidentialite.html, 404.html,
_headers (CSP + empreinte du script), _redirects, robots.txt, sitemap.xml.
Ne jamais retoucher ces fichiers à la main : modifier site.js, style.css ou ce script, puis relancer.
"""
import base64
import hashlib
import html
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

RACINE = Path(__file__).resolve().parent.parent
PUBLIC = RACINE / "public"
COULEUR_THEME = "#F6F2EA"     # même valeur que --creme dans style.css
A_COMPLETER = '<span class="a-completer">[À COMPLÉTER]</span>'
IMAGE_PARTAGE = "/images/partage.jpg"   # créée par outils/image_partage.py
NAV = [("/", "Accueil"), ("/realisations", "Réalisations"), ("/tarifs", "Tarifs et méthode"), ("/devis", "Contact")]
LIENS_LEGAUX = '<a href="/mentions-legales">Mentions légales</a><a href="/confidentialite">Confidentialité</a><a href="/cgv">CGV</a>'


def lire_site():
    js = (PUBLIC / "site.js").read_text(encoding="utf-8")
    m = re.search(r"/\* SITE-DEBUT \*/\s*const SITE = (\{.*?\});\s*/\* SITE-FIN \*/", js, re.S)
    if not m:
        sys.exit("Erreur : bloc SITE introuvable entre SITE-DEBUT et SITE-FIN dans public/site.js")
    try:
        return json.loads(m.group(1))
    except json.JSONDecodeError as e:
        sys.exit(f"Erreur : le bloc SITE n'est pas du JSON valide ({e}).")


S = lire_site()
O = S["offre"]
C = S["contact"]
L = S["legal"]
# Style intégré dans chaque page (pas de fichier qui bloque l'affichage) ; autorisé par son empreinte dans la CSP.
STYLE = (PUBLIC / "style.css").read_text(encoding="utf-8").strip()
STYLE_EMPREINTE = "sha256-" + base64.b64encode(hashlib.sha256(STYLE.encode("utf-8")).digest()).decode()
AUJOURDHUI = __import__("datetime").date.today().isoformat()


def e(texte):
    """Échappe un texte pour le HTML, avec espaces insécables (« 48 h », « 16 h 30 », « 10 € »)."""
    t = re.sub(r"(\d) (h|€|%)(?=[\s.,;:)]|$)", "\\1\u00a0\\2", str(texte))
    t = re.sub(r"(\d\u00a0h) (\d)", "\\1\u00a0\\2", t)
    return html.escape(t, quote=True)


def v(valeur):
    """Valeur de SITE, ou la mention [À COMPLÉTER] si elle est vide."""
    return e(valeur) if str(valeur).strip() else A_COMPLETER


def euros(n):
    return f"{n:,}".replace(",", " ") + " €"


def empreinte(fichier):
    return "sha384-" + base64.b64encode(hashlib.sha384((PUBLIC / fichier).read_bytes()).digest()).decode()


def origine(adresse):
    u = urlparse(adresse)
    return f"{u.scheme}://{u.netloc}" if u.scheme in ("http", "https") and u.netloc else ""


# ---------------------------------------------------------------- morceaux communs

def version_fichier(nom):
    """8 caractères tirés du contenu : l'adresse change quand le fichier change, le navigateur oublie l'ancienne icône."""
    return hashlib.sha256((PUBLIC / nom).read_bytes()).hexdigest()[:8]


def tete(titre, description, chemin, index=True):
    canon = S["adresseWeb"].rstrip("/") + chemin
    robots = "" if index else '\n<meta name="robots" content="noindex">'
    canonique = f'<link rel="canonical" href="{e(canon)}">' if index else ""
    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(titre)}</title>
<meta name="description" content="{e(description)}">{robots}
{canonique}
<meta name="theme-color" content="{COULEUR_THEME}">
<meta property="og:type" content="website">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="{e(titre)}">
<meta property="og:description" content="{e(description)}">
<meta property="og:url" content="{e(canon)}">
<meta property="og:image" content="{e(S["adresseWeb"].rstrip("/") + IMAGE_PARTAGE)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{e(S["nom"])}, sites vitrines pour les professionnels, partout en France">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico?v={version_fichier('favicon.ico')}" sizes="48x48">
<link rel="icon" href="/favicon.svg?v={version_fichier('favicon.svg')}" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v={version_fichier('apple-touch-icon.png')}">
<link rel="manifest" href="/site.webmanifest?v={version_fichier('site.webmanifest')}">
<link rel="preload" href="/polices/newsreader-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/polices/public-sans-latin.woff2" as="font" type="font/woff2" crossorigin>
<style>{STYLE}</style>
<script src="/site.js" integrity="{empreinte('site.js')}" defer></script>
</head>
"""


def lien_tel(texte_classe=""):
    if C["telephone"] and C["telephoneLien"]:
        return f'<a href="tel:{e(C["telephoneLien"])}"{texte_classe}>Téléphone {e(C["telephone"])}</a>'
    return f'<span{texte_classe}>Téléphone {A_COMPLETER}</span>'


def pied(legal=False):
    if legal:
        return f"""<footer class="pied pied-legal">
<div class="contenu"><nav class="pied-liens" aria-label="Pages légales">{LIENS_LEGAUX}</nav></div>
</footer>
"""
    tel = f'<li><a href="tel:{e(C["telephoneLien"])}">{e(C["telephone"])}</a></li>' if C["telephone"] and C["telephoneLien"] else f"<li><span>Téléphone {A_COMPLETER}</span></li>"
    return f"""<footer class="pied" data-cta>
<div class="contenu pied-haut">
<div class="pied-marque">
<img src="/images/logo-abdel-ben.svg" alt="{e(S["nom"])}" width="150" height="44" loading="lazy">
<p>Sites vitrines pour artisans et indépendants, partout en France, à distance.</p>
<a class="lien-fleche" href="/devis">Demander un devis gratuit</a>
</div>
<nav class="pied-col" aria-label="Plan du site"><p class="pied-titre">Le site</p><ul>{"".join(f'<li><a href="{h}">{n}</a></li>' for h, n in NAV)}</ul></nav>
<div class="pied-col"><p class="pied-titre">Contact</p><ul>{tel}<li><a href="mailto:{e(C["email"])}">{e(C["email"])}</a></li><li><span>{e(C["disponibiliteCourte"]).capitalize()}, réponse sous {e(C["delaiReponse"])}.</span></li></ul></div>
</div>
<div class="pied-bas"><div class="contenu">
<p class="petit pied-identite"><span>{e(S["nomLegal"])}, {e(S["statut"])}.</span> <span>SIRET {v(L["siret"])}.</span> <span>{v(L["adresse"])}.</span>{mediateur_pied()}</p>
<nav class="pied-liens" aria-label="Pages légales">{LIENS_LEGAUX}</nav>
</div></div>
</footer>
"""


def mediateur_pied():
    if L.get("clientsProfessionnelsSeulement"):
        return ""
    return f' <span>Médiateur : {v(L["mediateur"])}.</span>'


def mediation_texte():
    if L.get("clientsProfessionnelsSeulement"):
        return e(L["mediationTexte"])
    return "Médiateur : " + v(L["mediateur"])


def entete(courant=None, classe=""):
    actif = ' aria-current="page"'
    liens = "".join(f'<a class="nav-lien" href="{h}"{actif if h == courant else ""}>{n}</a>' for h, n in NAV)
    return f"""<body{f' class="{classe}"' if classe else ""}>
<a class="lien-evitement" href="#contenu">Aller au contenu</a>
<header class="entete">
<div class="contenu">
<a class="logo" href="/"><img src="/images/logo-abdel-ben.svg" alt="{e(S["nom"])}, accueil" width="150" height="44"></a>
<div class="entete-actions">
<nav id="nav-principale" class="nav" aria-label="Menu principal">{liens}</nav>
<a class="bouton bouton-plein entete-devis" href="/devis" data-cta>Demander un devis</a>
<button type="button" class="menu-bouton" aria-expanded="false" aria-controls="nav-principale" hidden><span class="menu-icone" aria-hidden="true"></span>Menu</button>
</div>
</div>
</header>
"""


def entete_legale():
    return entete(classe="page-legale")


# ---------------------------------------------------------------- accueil

def apercu_hero():
    """Vraies captures de la démo Plomberie Duval (capture faite depuis plomberie.abdelben.fr)."""
    return """<figure class="apercu">
<div class="apercu-scene">
<div class="apercu-ordi"><div class="apercu-barre" aria-hidden="true"><i></i><i></i><i></i></div><img src="/images/hero-duval-ordi.webp" srcset="/images/hero-duval-ordi-560.webp 560w, /images/hero-duval-ordi.webp 1120w" sizes="(min-width: 64rem) 520px, calc(82vw - 40px)" alt="Page d'accueil de la démo Plomberie Duval sur ordinateur" width="1120" height="700" fetchpriority="high"></div>
<div class="apercu-tel"><img src="/images/hero-duval-tel.webp" srcset="/images/hero-duval-tel-150.webp 150w, /images/hero-duval-tel.webp 300w" sizes="(min-width: 64rem) 150px, 24vw" alt="La même page sur téléphone" width="300" height="624" decoding="async"></div>
</div>
<figcaption class="petit">Plomberie Duval, site de démonstration (entreprise fictive), sur ordinateur et sur téléphone.</figcaption>
</figure>"""


def projets():
    morceaux = []
    for i, d in enumerate(S["demos"]):
        base = d["capture"].rsplit(".", 1)[0]
        image = (f'<img src="{e(d["capture"])}" srcset="{e(base)}-540.webp 540w, {e(d["capture"])} 660w, {e(base)}-1100.webp 1100w" '
                 f'sizes="(min-width: 64rem) 640px, calc(100vw - 42px)" alt="Page d\'accueil du site {e(d["titre"])}" width="660" height="412" loading="lazy" decoding="async">')
        points = "".join(f"<li>{e(p)}</li>" for p in d.get("points", []))
        morceaux.append(f"""<article class="projet revele" id="{e(d["id"])}">
<a class="projet-image" href="{e(d["adresse"])}" data-demo-ouvrir="{i}" aria-haspopup="dialog" tabindex="-1" aria-hidden="true">{image}</a>
<div class="projet-corps">
<p class="projet-secteur"><span class="etiquette">{e(d["metier"])}</span> {e(d["ville"])}</p>
<h3>{e(d["titre"])}</h3>
<p class="projet-texte">{e(d["description"])}</p>
<ul class="projet-points">{points}</ul>
<p class="petit projet-mention">Site de démonstration : l'entreprise est fictive.</p>
<div class="projet-actions"><a class="bouton" href="{e(d["adresse"])}" data-demo-ouvrir="{i}" aria-haspopup="dialog">Parcourir le site<span class="visuellement-cache"> {e(d["titre"])}</span></a><a class="lien-fleche" href="{e(d["adresse"])}" target="_blank" rel="noopener">Ouvrir dans un onglet<span class="visuellement-cache"> : {e(d["titre"])}</span></a></div>
</div>
</article>""")
    return "\n".join(morceaux)


def offre():
    cr = O["creation"]
    f = O["formules"]
    m = O["modification"]
    mp = O["modificationEnPlus"]
    pp = O["pageEnPlus"]

    def modifs(n):
        return f"{n} modification par mois" if n == 1 else f"{n} modifications par mois"

    lignes = []
    for x in f:
        dep = f"dépannage sous {O['delaiDepannage']} si le site ne fonctionne plus" if x["id"] == "maintenance" else "sans dépannage"
        lignes.append(f"""<div class="tarif revele">
<div><h3>{e(x["nom"])}</h3><p class="tarif-detail">Hébergement du site, cadenas HTTPS, {modifs(x["modifications"])}, {e(dep)}.</p></div>
<p class="tarif-prix"><strong>{euros(x["prixMois"])}</strong><span>par mois</span></p>
</div>""")
    return f"""<section id="tarifs" class="section" aria-labelledby="tarifs-titre">
<div class="contenu grille-section">
<div class="tete-colonne">
<p class="surtitre">Tarifs</p>
<h2 id="tarifs-titre">Un prix clair pour la création, puis une formule au mois</h2>
<p class="intro">Offre réservée aux professionnels. Prix nets : {e(O["tva"])}.</p>
</div>
<div>
<div class="registre">
<div class="tarif revele">
<div><h3>{e(cr["nom"])}</h3><p class="tarif-detail">Jusqu'à {cr["pagesIncluses"]} pages, textes rédigés par moi, {cr["retours"]} retours sur la maquette, en ligne sous {e(cr["delai"])}.</p></div>
<p class="tarif-prix"><span>dès</span><strong>{euros(cr["prix"])}</strong><span>une fois</span></p>
</div>
<p class="tarif-groupe">Ensuite, chaque mois</p>
{chr(10).join(lignes)}
</div>
<p class="petit tarif-note">{e(cr["delaiDetail"])} {e(cr["domaine"])}</p>
<dl class="precisions revele">
<div class="ligne"><dt>Une modification</dt><dd>Remplacer une image, modifier un texte de {m["caracteresMax"]} caractères maximum ou changer un prix. Traitée sous {e(m["delai"])}, non cumulable d'un mois sur l'autre.</dd></div>
<div class="ligne"><dt>Modifications en plus</dt><dd>{euros(mp["prix"])} chacune, jusqu'à {mp["maxParMois"]} par mois. Au-delà, sur devis.</dd></div>
<div class="ligne"><dt>Retour en plus</dt><dd>Au-delà des {cr["retours"]} retours sur la maquette : {euros(cr["retourEnPlus"])} par retour.</dd></div>
<div class="ligne"><dt>Page en plus</dt><dd>{euros(pp["prix"])} une fois, puis {euros(pp["prixMois"])} par mois tant que la page existe.</dd></div>
<div class="ligne"><dt>Engagement</dt><dd>{e(O["duree"])}</dd></div>
</dl>
</div>
</div>
</section>"""


def questions():
    cr = O["creation"]
    q = [
        ("Je n'ai pas de photos de mes chantiers.",
         "Les photos de votre téléphone suffisent : je les recadre et je les allège. En attendant, je peux mettre des images libres de droits, jamais présentées comme vos chantiers."),
        ("Je n'ai pas le temps de m'en occuper.",
         f"Comptez un échange au départ, puis la relecture de la maquette. J'écris les textes ; vous disposez de {cr['retours']} retours avant de valider, puis {euros(cr['retourEnPlus'])} par retour en plus."),
        ("Le site m'appartient-il ?",
         "Oui, dès que la création est payée en entier. Le nom de domaine est à votre nom dès le départ."),
        ("Que se passe-t-il si j'arrête l'abonnement ?",
         "Il n'y a pas de durée minimale : vous me prévenez par email un mois avant. Je vous remets les fichiers de votre site pour que vous puissiez le faire héberger ailleurs."),
        ("Le devis est-il payant ?",
         "Non. Le devis est gratuit et sans engagement."),
    ]
    items = "\n".join(f'<details class="question revele"><summary>{e(t)}</summary><p>{e(r)}</p></details>' for t, r in q)
    return f"""<section id="questions" class="section section-papier faq" aria-labelledby="faq-titre">
<div class="contenu grille-section">
<div class="tete-colonne"><p class="surtitre">Questions</p><h2 id="faq-titre">Questions fréquentes</h2><p class="intro">Une autre question ? Appelez-moi ou écrivez-moi : je réponds sous {e(C["delaiReponse"])}.</p></div>
<div class="faq-liste">
{items}
</div>
</div>
</section>"""


ETAPES = [
    ("Un premier échange", "Par téléphone ou par email, vous me présentez votre métier, vos services et votre zone d'intervention. Je note tout dans une fiche."),
    ("La maquette", "J'écris les textes et je vous présente la maquette. Vous disposez de {retours} retours avant de la valider."),
    ("La mise en ligne", "Maquette validée et photos reçues, votre site est en ligne sous {delai}."),
    ("Le suivi", "Je garde votre site en ligne et j'effectue vos modifications chaque mois, selon votre formule. Sans durée minimale."),
]


def etapes():
    li = []
    for n, (t, p) in enumerate(ETAPES, 1):
        t = t.format(retours=O["creation"]["retours"], delai=O["creation"]["delai"])
        p = p.format(retours=O["creation"]["retours"], delai=O["creation"]["delai"])
        li.append(f'<li class="revele"><span class="etape-num" aria-hidden="true">{n:02d}</span><div class="etape-corps"><h3><span class="visuellement-cache">Étape {n} : </span>{e(t)}</h3><p>{e(p)}</p></div></li>')
    return "\n".join(li)


def formulaire():
    cr = O["creation"]
    pp = O["pageEnPlus"]
    options = "".join(
        f'<label class="option"><input type="radio" name="pages" value="{n}"><span>{n}</span></label>'
        for n in range(1, cr["pagesIncluses"] + 1)
    ) + f'<label class="option"><input type="radio" name="pages" value="plus"><span>Plus de {cr["pagesIncluses"]}</span></label>'
    plans = []
    for x in O["formules"]:
        rec = ""
        plans.append(f"""<label class="plan"><input type="radio" name="formule" value="{e(x["id"])}"><span class="plan-corps">
<span class="plan-nom">{e(x["nom"])}{rec}</span>
<span class="plan-prix">{euros(x["prixMois"])}</span><span class="petit">par mois</span>
<span class="plan-intitule">Hébergement du site</span><span class="plan-valeur">Inclus</span>
<span class="plan-intitule">Modifications par mois</span><span class="plan-valeur">{x["modifications"]}</span>
<span class="plan-intitule">Dépannage sous {e(O["delaiDepannage"])}</span><span class="plan-valeur">{e(x["depannage"])}</span>
</span></label>""")
    endpoint = S["formulaire"]["endpoint"]
    action = f' action="{e(endpoint)}"' if endpoint else ""
    contacts = f'{lien_tel()}, {e(C["disponibiliteCourte"])}<br><a href="mailto:{e(C["email"])}">{e(C["email"])}</a>'
    return f"""<section id="devis" class="section devis" aria-labelledby="devis-titre" data-cta>
<div class="contenu">
<div class="tete-section"><div><p class="surtitre">Devis gratuit</p><h2 id="devis-titre">Parlez-moi de votre projet</h2></div>
<p class="intro">Trois questions sur votre activité et la formule qui vous convient. Je vous réponds sous {e(C["delaiReponse"])}, par téléphone ou par email. Le devis est gratuit et sans engagement.</p></div>
<div class="devis-grille">
<div class="devis-gauche">
<noscript><div class="alerte"><p class="alerte-titre">Le formulaire a besoin de JavaScript.</p><p>Écrivez-moi à <a href="mailto:{e(C["email"])}">{e(C["email"])}</a> ou appelez-moi : {lien_tel()}.</p></div></noscript>
<form id="devis-form" class="carte devis-form" method="post"{action} novalidate aria-labelledby="devis-titre">
<p id="etape-libelle" class="etape-libelle" tabindex="-1">Étape 1 sur 3 : votre projet</p>
<div id="etape-progression" class="progression" role="progressbar" aria-valuemin="0" aria-valuemax="3" aria-valuenow="1" aria-label="Progression du formulaire"><div id="etape-barre" class="progression-barre"></div></div>

<div class="etape etape-1">
<div class="champ-bloc"><label class="libelle" for="activite">Votre activité</label><input id="activite" name="activite" class="champ" data-champ="activite" type="text" autocomplete="organization-title" placeholder="Par exemple : plombier chauffagiste…" aria-describedby="activite-erreur"><p id="activite-erreur" class="message-erreur" hidden></p></div>
<fieldset data-champ="pages" aria-describedby="pages-note pages-erreur"><legend class="libelle">Nombre de pages souhaité</legend>
<div class="options">{options}</div>
<p id="pages-note" class="petit options-note">Au-delà de {cr["pagesIncluses"]} pages : {euros(pp["prix"])} une fois, puis {euros(pp["prixMois"])} par mois pour chaque page en plus.</p>
<p id="pages-erreur" class="message-erreur" hidden></p></fieldset>
<div class="devis-actions devis-actions-seul"><button type="button" class="bouton bouton-plein" data-etape-suivante>Continuer</button></div>
</div>

<div class="etape etape-2">
<fieldset data-champ="formule" aria-describedby="formule-erreur"><legend class="libelle">Formule mensuelle</legend>
<div class="plans">{"".join(plans)}</div>
<p id="formule-erreur" class="message-erreur" hidden></p></fieldset>
<div class="devis-actions"><button type="button" class="bouton" data-etape-precedente>Retour</button><button type="button" class="bouton bouton-plein" data-etape-suivante>Continuer</button></div>
</div>

<div class="etape etape-3">
<div id="devis-alerte" class="alerte" role="alert" tabindex="-1" hidden></div>
<div class="champ-bloc"><label class="libelle" for="nom">Nom</label><input id="nom" name="nom" class="champ" data-champ="nom" type="text" autocomplete="name" aria-describedby="nom-erreur"><p id="nom-erreur" class="message-erreur" hidden></p></div>
<div class="champ-bloc"><label class="libelle" for="entreprise">Entreprise</label><input id="entreprise" name="entreprise" class="champ" data-champ="entreprise" type="text" autocomplete="organization" aria-describedby="entreprise-erreur"><p id="entreprise-erreur" class="message-erreur" hidden></p></div>
<div class="champ-bloc"><label class="libelle" for="contact">Téléphone ou email</label><input id="contact" name="contact" class="champ" data-champ="contact" type="text" autocomplete="email" spellcheck="false" aria-describedby="contact-erreur"><p id="contact-erreur" class="message-erreur" hidden></p></div>
<div class="champ-bloc"><label class="libelle" for="projet">Votre projet en une phrase <span class="libelle-facultatif">(facultatif)</span></label><textarea id="projet" name="projet" class="champ" rows="2"></textarea></div>
<div class="piege" aria-hidden="true"><label for="site_web">Ne pas remplir ce champ</label><input id="site_web" name="site_web" type="text" tabindex="-1" autocomplete="off"></div>
<p class="petit info-donnees">Vos informations sont utilisées par {e(S["nomLegal"])} uniquement pour répondre à votre demande et établir votre devis. Elles sont conservées {e("3 ans")} maximum sans suite de votre part et ne sont jamais revendues. Vous pouvez y accéder, les rectifier ou les faire supprimer en écrivant à <a href="mailto:{e(C["email"])}">{e(C["email"])}</a>. Détails dans la <a href="/confidentialite">politique de confidentialité</a>.</p>
<div class="devis-actions"><button type="button" class="bouton" data-etape-precedente>Retour</button><button id="devis-envoyer" type="submit" class="bouton bouton-plein" disabled>Envoyer ma demande</button></div>
<div id="devis-statut" role="status" hidden><div class="attente"><span></span></div><p class="petit statut-texte">Ne fermez pas la page, l'envoi prend quelques secondes.</p></div>
</div>
</form>
<div id="devis-envoye" class="carte devis-envoye" role="status" tabindex="-1" hidden>
<h3>Demande envoyée</h3>
<p>Merci. <b>Je vous rappelle sous {e(C["delaiReponse"])}.</b></p>
<p>Vous recevrez aussi un devis détaillé par email. Si vous préférez écrire : <a href="mailto:{e(C["email"])}">{e(C["email"])}</a>.</p>
<a class="bouton" href="/">Retour à l'accueil</a>
</div>
<template id="tpl-alerte-erreur"><p class="alerte-titre">Erreur : l'envoi n'a pas abouti.</p><p>Vos réponses sont toujours dans le formulaire. Réessayez, ou contactez-moi directement :</p><p class="alerte-contacts">{contacts}</p></template>
<template id="tpl-alerte-non-branche"><p class="alerte-titre">Le formulaire n'est pas encore branché : votre demande n'a pas été envoyée.</p><p>Vos réponses sont toujours dans le formulaire. En attendant, contactez-moi directement :</p><p class="alerte-contacts">{contacts}</p></template>
</div>
<aside class="devis-droite" aria-label="Estimation et contact">
<div class="carte estimation" aria-live="polite">
<p id="estimation-texte" class="estimation-texte">Estimation : à partir de {euros(cr["prix"])}, formule mensuelle à choisir</p>
<p class="petit">Estimation indicative. Je vous envoie un devis détaillé par email.</p>
</div>
<div class="parler">
<p class="parler-titre">Vous préférez parler ?</p>
<p class="parler-tel">{(f'<a href="tel:{e(C["telephoneLien"])}">{e(C["telephone"])}</a>' if C["telephone"] and C["telephoneLien"] else lien_tel())}</p>
<p class="parler-dispo">{e(C["disponibilite"])}</p>
<p class="parler-email"><a href="mailto:{e(C["email"])}">{e(C["email"])}</a></p>
<p class="petit">Réponse sous {e(C["delaiReponse"])}</p>
</div>
</aside>
</div>
</div>
</section>"""


def fenetre_demo():
    return """<dialog id="fenetre-demo" class="fenetre-demo" aria-labelledby="fd-titre" aria-describedby="fd-mention">
<div class="fd-tete">
<div class="fd-tete-texte"><p id="fd-titre" class="fd-titre">Démonstration</p><p id="fd-mention" class="fd-mention">Démonstration, entreprise fictive</p></div>
<div class="fd-vues" role="group" aria-label="Affichage de la démo"><button type="button" data-fd-vue="telephone" aria-pressed="false">Téléphone</button><button type="button" data-fd-vue="ordinateur" aria-pressed="true">Ordinateur</button></div>
<div class="fd-pas"><button type="button" class="bouton" data-fd-pas="-1">Démo précédente</button><button type="button" class="bouton" data-fd-pas="1">Démo suivante</button></div>
<a class="bouton fd-onglet" data-fd-onglet href="__DEMO1__" target="_blank" rel="noopener noreferrer">Ouvrir dans un nouvel onglet</a>
<button type="button" class="bouton fd-fermer" data-fd-fermer>Fermer <span aria-hidden="true">×</span></button>
</div>
<div class="fd-outils"><button type="button" class="bouton" data-fd-pas="-1">Précédente</button><button type="button" class="bouton" data-fd-pas="1">Suivante</button><a class="bouton fd-onglet" data-fd-onglet href="__DEMO1__" target="_blank" rel="noopener noreferrer">Ouvrir dans un nouvel onglet</a></div>
<div class="fd-corps">
<div class="fd-cadre" data-vue="ordinateur">
<div class="fd-barre" aria-hidden="true"><div class="fd-adresse"></div></div>
<div class="fd-zone"></div>
</div>
</div>
</dialog>
<template id="tpl-fd-chargement"><div class="fd-chargement" role="status"><div class="fd-chargement-barre"><span></span></div>Chargement de la démo…</div></template>
<template id="tpl-fd-indisponible"><div class="fd-indisponible">
<div class="fd-banniere" role="status"><div class="fd-banniere-texte"><p class="fd-banniere-titre">La démo ne peut pas s'afficher ici.</p><p>Voici une capture complète à faire défiler. Vous pouvez aussi ouvrir la vraie démo dans un nouvel onglet.</p><p class="fd-sans-adresse" hidden>Adresse de la démo pas encore en ligne.</p></div>
<a class="bouton bouton-plein" data-fd-onglet-banniere target="_blank" rel="noopener noreferrer">Ouvrir dans un nouvel onglet</a></div>
<div class="fd-capture" tabindex="0" aria-label="Capture de la démo, à faire défiler"><p class="fd-capture-texte"></p></div>
</div></template>""".replace("__DEMO1__", e(next((d["adresse"] for d in S["demos"] if d["adresse"]), "#demos")))


def barre_action():
    if C["telephone"] and C["telephoneLien"]:
        principal = f'<a class="bouton bouton-plein" href="tel:{e(C["telephoneLien"])}">Appeler</a>'
    else:
        principal = f'<a class="bouton bouton-plein" href="mailto:{e(C["email"])}">Écrire</a>'
    return f'<div class="barre-action" id="barre-action">{principal}<a class="bouton" href="/devis">Devis gratuit</a></div>'


def titre_demos():
    nb = len(S["demos"])
    nombres = {2: "Deux", 3: "Trois", 4: "Quatre", 5: "Cinq", 6: "Six"}
    return "Un site construit de A à Z" if nb == 1 else f"{nombres.get(nb, nb)} sites construits de A à Z"


def intro_demos():
    nb = len(S["demos"])
    noms = [d["titre"] for d in S["demos"]]
    noms_txt = noms[0] if nb == 1 else ", ".join(noms[:-1]) + " et " + noms[-1]
    fictives = "est une entreprise fictive. Son site est construit" if nb == 1 else "sont des entreprises fictives. Leurs sites sont construits"
    return f"{noms_txt} {fictives} comme ceux que je livre."


def tel_ou_email():
    if C["telephone"] and C["telephoneLien"]:
        return f'<a class="bouton bouton-clair" href="tel:{e(C["telephoneLien"])}">Appeler le {e(C["telephone"])}</a>'
    return f'<a class="bouton bouton-clair" href="mailto:{e(C["email"])}">Écrire à {e(C["email"])}</a>'


def appel_final():
    return f"""<section class="section appel-final" aria-labelledby="appel-titre">
<div class="contenu">
<div class="appel-texte revele">
<p class="surtitre">Devis gratuit</p>
<h2 id="appel-titre">Parlons de votre site</h2>
<p class="intro">Le devis est gratuit et sans engagement. Je vous réponds sous {e(C["delaiReponse"])}.</p>
</div>
<div class="appel-actions revele" data-cta><a class="bouton bouton-plein" href="/devis">Demander mon devis gratuit</a>{tel_ou_email()}</div>
</div>
</section>"""


def cartes_projets():
    cartes = []
    for d in S["demos"]:
        base = d["capture"].rsplit(".", 1)[0]
        cartes.append(f"""<a class="carte-projet revele" href="/realisations#{e(d["id"])}">
<span class="carte-projet-image"><img src="{e(base)}-540.webp" srcset="{e(base)}-540.webp 540w, {e(d["capture"])} 660w" sizes="(min-width: 64rem) 560px, calc(100vw - 42px)" alt="" width="660" height="412" loading="lazy" decoding="async"></span>
<span class="projet-secteur"><span class="etiquette">{e(d["metier"])}</span> {e(d["ville"])}</span>
<span class="carte-projet-titre">{e(d["titre"])}</span>
<span class="carte-projet-texte">{e(d["description"])}</span>
<span class="carte-projet-lien">Voir la réalisation<span class="fleche" aria-hidden="true">→</span></span>
</a>""")
    return "\n".join(cartes)


def bande_tarifs():
    cr = O["creation"]
    colonnes = [f"""<div class="bande-col revele"><p class="bande-nom">{e(cr["nom"])}</p><p class="bande-prix">dès <strong>{euros(cr["prix"])}</strong> une fois</p><p class="bande-detail">Jusqu'à {cr["pagesIncluses"]} pages, textes rédigés, en ligne sous {e(cr["delai"])}.</p></div>"""]
    for x in O["formules"]:
        dep = "dépannage compris" if x["id"] == "maintenance" else "sans dépannage"
        modifs = f'{x["modifications"]} modification' + ("s" if x["modifications"] > 1 else "") + " par mois"
        colonnes.append(f"""<div class="bande-col revele"><p class="bande-nom">{e(x["nom"])}</p><p class="bande-prix"><strong>{euros(x["prixMois"])}</strong> par mois</p><p class="bande-detail">{e(modifs)}, {dep}. Sans durée minimale.</p></div>""")
    return f"""<section class="section bande-tarifs" aria-labelledby="bande-titre">
<div class="contenu">
<div class="tete-section"><div><p class="surtitre">Tarifs</p><h2 id="bande-titre">Un prix clair, puis une formule au mois</h2></div>
<p class="intro">Offre réservée aux professionnels. Prix nets : {e(O["tva"])}.</p></div>
<div class="bande-grille">
{"".join(colonnes)}
</div>
<a class="lien-fleche lien-clair" href="/tarifs">Tout le détail des tarifs et de la méthode<span class="fleche" aria-hidden="true">→</span></a>
</div>
</section>"""


def qui():
    tel_fiche = (f'<a class="tel" href="tel:{e(C["telephoneLien"])}">{e(C["telephone"])}</a>' if C["telephone"] and C["telephoneLien"] else A_COMPLETER)
    return f"""<section class="section qui" aria-labelledby="qui-titre">
<div class="contenu">
<div class="qui-texte revele">
<p class="surtitre">Votre interlocuteur</p>
<h2 id="qui-titre">Un seul interlocuteur, du premier appel au suivi</h2>
<p class="qui-accroche">Je réalise chaque site moi-même, du premier échange à la mise en ligne.</p>
<p class="qui-suite">Quand vous appelez, c'est moi qui réponds ou qui vous rappelle. Et c'est encore moi qui fais vos modifications chaque mois : vous parlez toujours à la personne qui a construit votre site.</p>
</div>
<div class="fiche revele">
<div class="fiche-tete"><img src="/images/logo-abdel-ben.svg" alt="{e(S["nom"])}" width="123" height="36" loading="lazy"><p class="petit">{e(S["metier"])}, partout en France, à distance.</p></div>
<dl>
<div class="ligne"><dt>Téléphone</dt><dd>{tel_fiche}<span class="petit fiche-dispo">{e(C["disponibilite"])}</span></dd></div>
<div class="ligne"><dt>Email</dt><dd><a href="mailto:{e(C["email"])}">{e(C["email"])}</a></dd></div>
<div class="ligne"><dt>Réponse</dt><dd>Sous {e(C["delaiReponse"])}</dd></div>
</dl>
</div>
</div>
</section>"""


def fin_page(demo=False, jsonld=None):
    return (f"""</main>
{pied()}
{barre_action()}
""" + (fenetre_demo() + "\n" if demo else "")
            + (f'<script type="application/ld+json">{json.dumps(jsonld, ensure_ascii=False)}</script>\n' if jsonld else "")
            + "</body>\n</html>\n")


def page_accueil():
    description = (f"{S['nom']}, {S['metier'].lower()} : sites vitrines pour artisans, livrés sous {O['creation']['delai']}. "
                   f"Dès {euros(O['creation']['prix'])}, puis dès {euros(min(x['prixMois'] for x in O['formules']))} par mois. Toute la France.")
    jsonld = {
        "@context": "https://schema.org",
        "@type": "ProfessionalService",
        "name": S["nom"],
        "description": description,
        "url": S["adresseWeb"],
        "email": C["email"],
        "areaServed": {"@type": "Country", "name": "France"},
        "founder": {"@type": "Person", "name": S["nomLegal"]},
    }
    if C["telephoneLien"]:
        jsonld["telephone"] = C["telephoneLien"]
    m = re.match(r"(.+),\s*(\d{5})\s+(.+)$", L["adresse"])
    if m:
        jsonld["address"] = {"@type": "PostalAddress", "streetAddress": m[1], "postalCode": m[2],
                             "addressLocality": m[3], "addressCountry": "FR"}
    offres = [{"@type": "Offer", "name": O["creation"]["nom"], "price": O["creation"]["prix"], "priceCurrency": "EUR"}]
    for f in O["formules"]:
        offres.append({"@type": "Offer", "name": f"Formule {f['nom']}", "priceCurrency": "EUR",
                       "priceSpecification": {"@type": "UnitPriceSpecification", "price": f["prixMois"],
                                              "priceCurrency": "EUR", "unitCode": "MON"}})
    jsonld["makesOffer"] = offres
    return tete(f"{S['nom']}, site vitrine pour artisans et indépendants", description, "/") + entete("/") + f"""<main id="contenu">
<section class="hero" aria-labelledby="hero-titre">
<div class="contenu">
<div class="hero-texte">
<p class="surtitre">Sites vitrines pour artisans et indépendants</p>
<h1 id="hero-titre">Votre <span class="insecable">savoir-faire</span> mérite un site à sa hauteur.</h1>
<p class="hero-chapo">Je conçois votre site vitrine, je rédige vos textes et je le mets en ligne en {e(O["creation"]["delai"])}. Vous validez la maquette avant sa mise en ligne.</p>
<p class="hero-prix"><span>dès</span><strong>{euros(O["creation"]["prix"])}</strong><span>création du site jusqu'à {O["creation"]["pagesIncluses"]} pages, puis dès {euros(min(x["prixMois"] for x in O["formules"]))} par mois</span></p>
<div class="hero-actions" data-cta><a class="bouton bouton-plein" href="/devis">Demander mon devis gratuit</a><a class="bouton" href="/realisations">Voir les réalisations</a></div>
<p class="petit hero-mention">Offre réservée aux professionnels. Prix nets : {e(O["tva"])}.</p>
</div>
{apercu_hero()}
</div>
</section>

<section class="section section-papier" aria-labelledby="realisations-titre">
<div class="contenu">
<div class="tete-section"><div><p class="surtitre">Réalisations</p><h2 id="realisations-titre">{e(titre_demos())}</h2></div>
<p class="intro">{e(intro_demos())} Ouvrez-les et parcourez-les comme le ferait l'un de vos clients.</p></div>
<div class="cartes-projets">
{cartes_projets()}
</div>
</div>
</section>

{bande_tarifs()}

{qui()}

{appel_final()}
""" + fin_page(jsonld=jsonld)


def page_realisations():
    noms = [d["titre"] for d in S["demos"]]
    description = f"{', '.join(noms[:-1])} et {noms[-1]} : des sites vitrines à parcourir, construits comme ceux que je livre."
    return tete(f"Réalisations, {S['nom']}", description, "/realisations") + entete("/realisations", "page-interne") + f"""<main id="contenu">
<section class="section tete-page" aria-labelledby="realisations-titre">
<div class="contenu">
<div class="tete-section"><div><p class="surtitre">Réalisations</p><h1 id="realisations-titre">{e(titre_demos())}</h1></div>
<p class="intro">{e(intro_demos())} Ouvrez-les et parcourez-les comme le ferait l'un de vos clients : sur ordinateur ou en vue téléphone.</p></div>
<div class="projets">
{projets().replace("<h3>", "<h2>").replace("</h3>", "</h2>")}
</div>
</div>
</section>

{appel_final()}
""" + fin_page(demo=True)


def page_tarifs():
    cr = O["creation"]
    description = (f"Création du site vitrine dès {euros(cr['prix'])}, puis hébergement dès {euros(min(x['prixMois'] for x in O['formules']))} par mois. "
                   "Méthode en 4 étapes et questions fréquentes.").replace("\u00a0", " ")
    tarifs = offre().replace('<h2 id="tarifs-titre">', '<h1 id="tarifs-titre">').replace('</h2>\n<p class="intro">Offre réservée', '</h1>\n<p class="intro">Offre réservée', 1)
    tarifs = tarifs.replace('class="section"', 'class="section tete-page"', 1)
    return tete(f"Tarifs et méthode, {S['nom']}", description, "/tarifs") + entete("/tarifs", "page-interne") + f"""<main id="contenu">
{tarifs}

<section id="methode" class="section section-sauge" aria-labelledby="etapes-titre">
<div class="contenu">
<div class="tete-section"><div><p class="surtitre">Méthode</p><h2 id="etapes-titre">De notre premier échange à la mise en ligne</h2></div>
<p class="intro">Quatre étapes. Vous validez la maquette avant toute mise en ligne.</p></div>
<ol class="etapes-liste">
{etapes()}
</ol>
</div>
</section>

{questions()}

{appel_final()}
""" + fin_page()


def page_devis():
    description = f"Demandez votre devis gratuit en 3 questions, ou appelez-moi. Réponse sous {C['delaiReponse']}, sans engagement."
    form = formulaire().replace('<h2 id="devis-titre">Parlez-moi de votre projet</h2>', '<h1 id="devis-titre">Parlez-moi de votre projet</h1>')
    form = form.replace('class="section devis"', 'class="section devis tete-page"', 1)
    return tete(f"Devis gratuit et contact, {S['nom']}", description, "/devis") + entete("/devis", "page-interne") + f"""<main id="contenu">
{form}
""" + fin_page()


# ---------------------------------------------------------------- pages légales

def page_mentions():
    return tete(f"Mentions légales, {S['nom']}", f"Mentions légales du site {S['adresseWeb'].replace('https://', '')} : éditeur, hébergeur, médiation, propriété intellectuelle.", "/mentions-legales") + entete_legale() + f"""<main id="contenu" class="legal">
<h1>Mentions légales</h1>
<p>Dernière mise à jour : {v(L["miseAJour"])}</p>
<h2>Éditeur du site</h2>
<p>{e(S["nomLegal"])}, {e(S["statut"])} (auto-entrepreneur).<br>SIRET : {v(L["siret"])}<br>Adresse : {v(L["adresse"])}<br>Téléphone : {v(C["telephone"])}<br>Email : <a href="mailto:{e(C["email"])}">{e(C["email"])}</a></p>
<p>{e(O["tva"])}.</p>
<h2>Directeur de la publication</h2>
<p>{e(S["nomLegal"])}.</p>
<h2>Hébergeur du site</h2>
<p>Nom : {v(L["hebergeurNom"])}<br>Adresse : {v(L["hebergeurAdresse"])}<br>Téléphone : {v(L["hebergeurTelephone"])}</p>
<h2>Médiation de la consommation</h2>
<p>{mediation_texte()}</p>
<h2>Propriété intellectuelle</h2>
<p>Les textes et la mise en page de ce site sont la propriété de {e(S["nomLegal"])}. Polices Newsreader et Public Sans : licence SIL Open Font License 1.1. Les deux démos présentées sur ce site sont des sites de démonstration : les entreprises qu'elles montrent sont fictives.</p>
<h2>Données personnelles</h2>
<p>Les informations envoyées par le formulaire de devis servent uniquement à répondre à la demande. Le détail figure dans la <a href="/confidentialite">politique de confidentialité</a>.</p>
</main>
""" + pied() + "</body>\n</html>\n"


def page_confidentialite():
    origines = sorted({origine(d["adresse"]) for d in S["demos"] if origine(d["adresse"])})
    demos_txt = ", ".join(origines) if origines else A_COMPLETER
    return tete(f"Confidentialité, {S['nom']}", "Politique de confidentialité : données du formulaire de devis, mesure d'audience sans cookie, durée de conservation, vos droits.", "/confidentialite") + entete_legale() + f"""<main id="contenu" class="legal">
<h1>Politique de confidentialité</h1>
<p>Dernière mise à jour : {v(L["miseAJour"])}</p>
<h2>Responsable du traitement</h2>
<p>{e(S["nomLegal"])}, {e(S["statut"])}. Adresse : {v(L["adresse"])}. Contact pour vos données : <a href="mailto:{e(C["email"])}">{e(C["email"])}</a>.</p>
<h2>Données collectées et pourquoi</h2>
<div class="tableau-defile"><table>
<thead><tr><th scope="col">Traitement</th><th scope="col">Données</th><th scope="col">Base légale</th><th scope="col">Durée</th></tr></thead>
<tbody>
<tr><td>Répondre à une demande de devis (formulaire en 3 étapes)</td><td>Activité, nombre de pages, formule choisie, nom, entreprise, téléphone ou email, description du projet (facultative)</td><td>Mesures précontractuelles prises à votre demande (art. 6.1.b du RGPD)</td><td>3 ans après le dernier contact sans suite ; si vous devenez client, durée du contrat puis délais légaux</td></tr>
<tr><td>Gestion des clients, devis et factures</td><td>Identité, coordonnées, éléments du devis et des factures</td><td>Contrat ; obligation légale</td><td>Durée du contrat + 5 ans ; pièces comptables 10 ans</td></tr>
<tr><td>Mesure d'audience (Cloudflare Web Analytics)</td><td>Page consultée, page de provenance, type de navigateur et d'appareil, pays, temps de chargement. Aucun cookie, aucun identifiant enregistré sur votre appareil.</td><td>Intérêt légitime (connaître la fréquentation du site et sa vitesse)</td><td>Statistiques globales ; durée fixée par Cloudflare, qui ne la publie pas</td></tr>
<tr><td>Sécurité du site (journaux techniques de l'hébergeur)</td><td>Adresse IP, date, page demandée, navigateur</td><td>Intérêt légitime (sécurité du site)</td><td>Durée fixée par l'hébergeur, qui ne la publie pas</td></tr>
</tbody>
</table></div>
<h2>Caractère obligatoire</h2>
<p>L'activité, le nombre de pages, la formule, le nom, l'entreprise et un téléphone ou un email sont nécessaires pour vous répondre. La description du projet est facultative.</p>
<h2>Destinataires</h2>
<p>Vos données sont lues uniquement par {e(S["nomLegal"])}. Sous-traitants : hébergement du site et mesure d'audience ({v(L["hebergeurNom"])}) ; envoi par email des demandes du formulaire, sans les enregistrer, et transfert des emails reçus à {e(C["email"])} (Cloudflare, Inc., États-Unis) ; messagerie (Gmail, fourni par Google Ireland Limited, Irlande). Aucune vente ni location de données.</p>
<h2>Transferts hors de l'Union européenne</h2>
<p>Cloudflare et Google peuvent traiter des données hors de l'Union européenne, notamment aux États-Unis. Garantie : Cloudflare, Inc. et Google LLC sont certifiées au cadre de protection des données UE-États-Unis (Data Privacy Framework), reconnu par la décision d'adéquation de la Commission européenne du 10 juillet 2023.</p>
<h2>Fenêtre de démonstration</h2>
<p>Le bouton « Parcourir la démo » ouvre, dans une fenêtre de ce site, un site de démonstration d'entreprise fictive hébergé à une autre adresse ({demos_txt}). Le site de démonstration est chargé seulement quand vous ouvrez cette fenêtre : votre navigateur contacte alors son hébergeur (adresse IP, page demandée). Le lien « Ouvrir dans un nouvel onglet » vous fait quitter ce site.</p>
<h2>Cookies et traceurs</h2>
<p>Ce site ne dépose aucun cookie et n'utilise aucun traceur nécessitant votre consentement. La mesure d'audience (Cloudflare Web Analytics) fonctionne sans cookie et sans rien enregistrer sur votre appareil : elle produit uniquement des statistiques globales de fréquentation. Les polices et images sont servies depuis ce domaine ; le script de mesure d'audience est chargé depuis static.cloudflareinsights.com, un service de Cloudflare, déjà hébergeur du site. Si vous l'ouvrez, la fenêtre de démonstration contacte aussi l'hébergeur de la démo. C'est pourquoi aucun bandeau de cookies ne s'affiche.</p>
<h2>Vos droits</h2>
<p>Vous pouvez accéder à vos données, les rectifier, les effacer, vous opposer à leur traitement, en limiter l'usage, demander leur portabilité et définir des directives après votre décès. Écrivez à <a href="mailto:{e(C["email"])}">{e(C["email"])}</a> ; réponse sous un mois. Vous pouvez aussi adresser une réclamation à la CNIL (cnil.fr, 3 place de Fontenoy, TSA 80715, 75334 Paris Cedex 07).</p>
<h2>Sécurité</h2>
<p>Le site est servi en HTTPS, avec une politique de sécurité du contenu stricte. Les demandes reçues ne sont accessibles qu'à {e(S["nomLegal"])}.</p>
<h2>Liens externes</h2>
<p>Un clic sur un lien téléphone, email ou vers un autre site vous fait quitter ce site ; le service concerné applique sa propre politique.</p>
</main>
""" + pied() + "</body>\n</html>\n"


def page_cgv():
    cr = O["creation"]
    G = L["cgv"]
    m = O["modification"]
    mp = O["modificationEnPlus"]
    pp = O["pageEnPlus"]
    formules = "".join(
        f"<li><b>{e(x['nom'])}</b> : {euros(x['prixMois'])} par mois. Hébergement du site, {x['modifications']} modification{'s' if x['modifications'] > 1 else ''} par mois, "
        + (f"dépannage sous {e(O['delaiDepannage'])} si le site ne fonctionne plus." if x["depannage"] != "Sans dépannage" else "sans dépannage.")
        + "</li>"
        for x in O["formules"])
    return tete(f"Conditions générales de vente, {S['nom']}", "Conditions générales de vente des sites vitrines et formules mensuelles d'Abdel Ben, réservées aux professionnels.", "/cgv") + entete_legale() + f"""<main id="contenu" class="legal">
<h1>Conditions générales de vente</h1>
<p>Dernière mise à jour : {v(L["miseAJour"])}</p>
<h2>1. Prestataire et clients</h2>
<p>{e(S["nomLegal"])}, {e(S["statut"])}, SIRET {v(L["siret"])}, {v(L["adresse"])}, <a href="mailto:{e(C["email"])}">{e(C["email"])}</a>. Ces conditions s'appliquent à la création de sites vitrines et aux formules mensuelles d'hébergement. L'offre est réservée aux professionnels : elle ne s'adresse pas aux consommateurs.</p>
<h2>2. Devis et commande</h2>
<p>Chaque demande donne lieu à un devis détaillé, gratuit et sans engagement, envoyé par email. La commande est ferme à l'acceptation écrite du devis. Durée de validité du devis : {v(G["validiteDevis"])}.</p>
<h2>3. Prix</h2>
<p>Prix nets : {e(O["tva"])}.</p>
<ul>
<li><b>{e(cr["nom"])}</b> : à partir de {euros(cr["prix"])}{(" (" + e(cr["mention"]) + ")") if cr["mention"] else ""}, jusqu'à {cr["pagesIncluses"]} pages, {cr["retours"]} retours sur la maquette ; au-delà, {euros(cr["retourEnPlus"])} par retour supplémentaire.</li>
{formules}
<li><b>Modifications en plus</b> : {euros(mp["prix"])} chacune, jusqu'à {mp["maxParMois"]} par mois ; au-delà, sur devis.</li>
<li><b>Page en plus</b> : {euros(pp["prix"])} une fois, puis {euros(pp["prixMois"])} par mois tant que la page existe.</li>
</ul>
<h2>4. Création du site</h2>
<p>Le prestataire rédige les textes du site à partir des informations données par le client, qui les relit et les valide avec la maquette. Le client fournit ses photos et reste responsable de l'exactitude des informations qu'il donne (prix, coordonnées, qualifications).</p>
<p>Livraison et mise en ligne sous {e(cr["delai"])}. {e(cr["delaiDetail"])} {e(cr["domaine"])}</p>
<h2>5. Formules mensuelles</h2>
<p>Une modification correspond à une image remplacée, ou à un texte de {m["caracteresMax"]} caractères maximum, ou à un prix. Elle est traitée sous {e(m["delai"])}. Les modifications non utilisées ne se cumulent pas d'un mois sur l'autre. {e(O["duree"])} La résiliation se fait par email à <a href="mailto:{e(C["email"])}">{e(C["email"])}</a>. À la fin de la formule, le prestataire remet au client les fichiers de son site (pages, textes et images) pour qu'il puisse le faire héberger ailleurs.</p>
<h2>6. Paiement</h2>
<ul>
<li>Création du site : {v(G["paiementCreation"])}.</li>
<li>Formule mensuelle : {v(G["paiementFormule"])}.</li>
<li>Moyens de paiement : {v(G["moyensPaiement"])}.</li>
<li>Délai de paiement : {v(G["delaiPaiement"])}.</li>
</ul>
<p>En cas de retard de paiement, des pénalités sont dues au taux de {v(G["tauxPenalites"])}, ainsi qu'une indemnité forfaitaire pour frais de recouvrement de {euros(40)} (articles L441-10 et D441-5 du Code de commerce). {e(G["suspension"])}</p>
<h2>7. Propriété du site</h2>
<p>{v(G["proprieteSite"])}</p>
<h2>8. Données personnelles</h2>
<p>Voir la <a href="/confidentialite">politique de confidentialité</a>.</p>
<h2>9. Droit applicable et litiges</h2>
<p>Ces conditions sont soumises au droit français. Tribunal compétent en cas de litige entre professionnels : {v(G["tribunal"])}.</p>
</main>
""" + pied() + "</body>\n</html>\n"


def page_404():
    return tete(f"Page introuvable, {S['nom']}", "Cette page n'existe pas.", "/404", index=False) + entete_legale() + """<main id="contenu" class="legal">
<h1>Page introuvable</h1>
<p>Cette adresse ne correspond à aucune page du site.</p>
<p><a class="bouton bouton-plein" href="/">Retour à l'accueil</a></p>
</main>
""" + pied() + "</body>\n</html>\n"


# ---------------------------------------------------------------- fichiers Cloudflare Pages

def headers():
    demos = sorted({origine(d["adresse"]) for d in S["demos"] if origine(d["adresse"]) and d.get("integrable")})
    frame_src = " ".join(demos) if demos else "'none'"
    ep = origine(S["formulaire"]["endpoint"])
    connect = "'self'" + (f" {ep}" if ep else "")
    form_action = "'self'" + (f" {ep}" if ep else "")
    # Statistiques de visites : Cloudflare Web Analytics, script ajouté par Cloudflare, envoi vers /cdn-cgi/rum (même domaine).
    csp = (f"default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src '{STYLE_EMPREINTE}'; img-src 'self'; font-src 'self'; "
           f"connect-src {connect}; frame-src {frame_src}; form-action {form_action}; "
           f"base-uri 'none'; object-src 'none'; frame-ancestors 'none'; manifest-src 'self'; upgrade-insecure-requests")
    return f"""# Généré par outils/build.py : ne pas modifier à la main.
# Format Cloudflare Pages : https://developers.cloudflare.com/pages/configuration/headers/
/*
  Content-Security-Policy: {csp}
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=(), interest-cohort=()
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Resource-Policy: same-origin
  Strict-Transport-Security: max-age=63072000; includeSubDomains

/polices/*
  Cache-Control: public, max-age=31536000, immutable
"""


def redirects():
    return """# Généré par outils/build.py. Format : https://developers.cloudflare.com/pages/configuration/redirects/
/index.html / 301
"""


def controles(pages):
    erreurs = []
    for nom, contenu in pages.items():
        if not nom.endswith(".html"):
            continue
        if len(re.findall(r"<h1[\s>]", contenu)) != 1:
            erreurs.append(f"{nom} : il faut exactement un h1")
        if re.search(r'\sstyle="', contenu):
            erreurs.append(f"{nom} : attribut style= interdit par la CSP")
        if re.search(r"<script(?![^>]*(src=|application/ld\+json))", contenu):
            erreurs.append(f"{nom} : script en ligne interdit par la CSP")
        titre = re.search(r"<title>(.*?)</title>", contenu).group(1)
        if len(html.unescape(titre)) > 60:
            erreurs.append(f"{nom} : title > 60 caractères")
        desc = re.search(r'name="description" content="(.*?)"', contenu).group(1)
        if len(html.unescape(desc)) > 155:
            erreurs.append(f"{nom} : description > 155 caractères ({len(html.unescape(desc))})")
        if "fonts.googleapis" in contenu or "fonts.gstatic" in contenu:
            erreurs.append(f"{nom} : appel à Google Fonts interdit")
    for ligne in pages["_headers"].splitlines():
        if len(ligne) > 2000:
            erreurs.append("_headers : ligne > 2000 caractères (limite Cloudflare)")
    if erreurs:
        sys.exit("Génération arrêtée :\n- " + "\n- ".join(erreurs))


def main():
    adresse = S["adresseWeb"].rstrip("/")
    pages = {
        "index.html": page_accueil(),
        "realisations.html": page_realisations(),
        "tarifs.html": page_tarifs(),
        "devis.html": page_devis(),
        "mentions-legales.html": page_mentions(),
        "confidentialite.html": page_confidentialite(),
        "cgv.html": page_cgv(),
        "404.html": page_404(),
        "_headers": headers(),
        "_redirects": redirects(),
        "robots.txt": f"User-agent: *\nAllow: /\n\nSitemap: {adresse}/sitemap.xml\n",
        "sitemap.xml": '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                       + "".join(f"  <url><loc>{adresse}{p}</loc><lastmod>{AUJOURDHUI}</lastmod></url>\n" for p in ("/", "/realisations", "/tarifs", "/devis", "/mentions-legales", "/confidentialite", "/cgv"))
                       + "</urlset>\n",
    }
    controles(pages)
    for nom, contenu in pages.items():
        (PUBLIC / nom).write_text(contenu, encoding="utf-8")
    print("Site généré dans public/ :", ", ".join(pages))


if __name__ == "__main__":
    main()
