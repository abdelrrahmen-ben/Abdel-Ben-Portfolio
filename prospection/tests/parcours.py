"""Parcours complet en local, dans un vrai navigateur. Les deux programmes doivent tourner (voir LISEZ-MOI.md).
   python3 tests/parcours.py [dossier des captures]"""
import json, re, sys, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright
CRM, DEMO = "http://localhost:8787", "http://localhost:8788"
sortie = sys.argv[1] if len(sys.argv) > 1 else None
def api(chemin, methode="GET", corps=None, origine=CRM):
    r = urllib.request.Request(f"{CRM}/api/{chemin}", method=methode, data=json.dumps(corps).encode() if corps is not None else None, headers={"Origin": origine})
    try: x = urllib.request.urlopen(r); return x.status, json.loads(x.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read())
def verifie(nom, ok):
    print("ok " if ok else "ÉCHEC", nom)
    if not ok: verifie.echecs += 1
verifie.echecs = 0
local = lambda lien: lien.replace("https://plomberie.abdelben.fr", DEMO)
unique = str(int(time.time()))[-7:]

with sync_playwright() as pw:
    nav = pw.chromium.launch(args=["--disable-blink-features=AutomationControlled"])  # se présente comme un navigateur ordinaire
    tel = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True, permissions=["clipboard-read", "clipboard-write"])
    tel.set_default_timeout(8000); pg = tel.new_page(); erreurs = []
    pg.on("pageerror", lambda e: erreurs.append(str(e))); pg.on("console", lambda m: m.type == "error" and "409" not in m.text and "400" not in m.text and erreurs.append(m.text))
    photo = lambda p, n: sortie and p.screenshot(path=f"{sortie}/{n}.png", full_page=True)
    debut = time.time()
    pg.goto(CRM + "/#/ajouter"); pg.click("text=Ajouter et créer la démo"); pg.wait_for_selector("[aria-invalid]")
    verifie("champs vides signalés", pg.locator("[aria-invalid]").count() == 3)
    nom = f"Plomberie <b>Hélène</b> & Fils {unique}"
    pg.fill("[name=entreprise]", nom); pg.fill("[name=ville]", "Lyon"); pg.fill("[name=telephone]", "06 3" + unique[:7].rjust(7, "0")); pg.select_option("[name=source]", "Recherche internet")
    pg.click("summary"); pg.uncheck("[value=chaudiere]"); photo(pg, "1-ajout")
    pg.click("text=Ajouter et créer la démo"); pg.wait_for_selector("#message")
    verifie("nom affiché sans être exécuté", pg.locator("h1").inner_text() == nom and pg.locator("h1 b").count() == 0)
    id_ = pg.url.split("/")[-1]; _, p = api("prospects/" + id_)
    verifie("lien unique dans le message", p["lien"] in pg.input_value("#message"))
    photo(pg, "2-fiche")
    pg.evaluate("window.open = (u) => { window.ouvert = u; }"); pg.click("text=Ouvrir dans WhatsApp")
    verifie("WhatsApp prérempli", pg.evaluate("window.ouvert").startswith("https://wa.me/336"))
    pg.click("text=C'est envoyé"); pg.wait_for_selector("text=Envoi enregistré")
    verifie("statut : message envoyé", pg.input_value("#statut") == "message_envoye")
    print("   parcours joué en", round(time.time() - debut), "s")

    # Robot : la page est demandée sans exécuter le JavaScript
    html = urllib.request.urlopen(local(p["lien"])); corps = html.read().decode()
    _, x = api("prospects/" + id_)
    verifie("robot : ouverture notée, aucune visite", x["ouvertures"] == 1 and x["visites"] == 0 and x["statut"] == "message_envoye")
    verifie("aperçu WhatsApp au nom du prospect", "og:title\" content=\"Plomberie &lt;b" in corps or "og:title\" content=\"Plomberie <b" in corps)
    wa = re.search(r'class="prospect-plait" href="(https://wa\.me/33771046189\?text=[^"]+)"', corps)
    verifie("bouton « Ce site me plaît » vers Abdel Ben, nom protégé", bool(wa) and "%3Cb%3E" in wa.group(1) and "tel:+33771046189" in corps)
    verifie("page cachée de Google, non gardée en cache", "noindex" in html.headers["X-Robots-Tag"] and "no-store" in html.headers["Cache-Control"] and "Content-Security-Policy" in html.headers)
    restes = [m for m in ["Duval", "DUVAL", "Metz", "03 87", "+33387", "décennale", "4,8", "2009", "Nathalie", "Karim", "24h/24", "SIRET", "FAQPage", "90 €", "30 km", "deux heures", ".html\""] if m in corps]
    verifie(f"aucune donnée de Plomberie Duval {restes or ''}", not restes)

    # Robot avec un vrai navigateur, qui se déclare comme tel
    robot = pw.chromium.launch(); r = robot.new_page(); r.goto(local(p["lien"])); r.wait_for_timeout(2500); robot.close()
    verifie("navigateur automatique : pas de visite", api("prospects/" + id_)[1]["visites"] == 0)

    # Visite humaine
    d = tel.new_page(); err2 = []; d.on("pageerror", lambda e: err2.append(str(e))); d.on("console", lambda m: m.type == "error" and err2.append(m.text))
    d.goto(local(p["lien"])); d.wait_for_timeout(900); verifie("moins de deux secondes : pas de visite", api("prospects/" + id_)[1]["visites"] == 0)
    d.wait_for_timeout(2200); _, x = api("prospects/" + id_)
    verifie("visite qualifiée et statut « Démo consultée »", x["visites"] == 1 and x["derniere_visite"] and x["statut"] == "demo_consultee")
    verifie("pas de balise injectée par le nom", d.locator("h1 b").count() == 0)
    verifie("service décoché retiré", d.locator(".cartes .carte").count() == 5 and d.locator("text=remplacement de chaudière").count() == 0)
    verifie("rien ne dépasse, aucune erreur", not d.evaluate("document.documentElement.scrollWidth > innerWidth") and not err2); err2 and print(err2)
    verifie("aucun cookie ni stockage", not tel.cookies() and d.evaluate("localStorage.length + sessionStorage.length") == 0)
    d.evaluate("document.documentElement.classList.remove('js-anime')"); photo(d, "3-demo-tel")
    d.reload(); d.wait_for_timeout(2600); verifie("actualiser ne compte pas deux fois", api("prospects/" + id_)[1]["visites"] == 1)
    pg.reload(); pg.wait_for_selector(".vue"); photo(pg, "4-fiche-apres-visite"); pg.goto(CRM + "/#/"); pg.wait_for_selector(".fiches a"); photo(pg, "5-liste")
    verifie("outil : rien ne dépasse, aucune erreur", not pg.evaluate("document.documentElement.scrollWidth > innerWidth") and not erreurs); erreurs and print(erreurs)

    # Refus du suivi
    d.click("[data-refus]"); d.wait_for_selector("text=Suivi refusé"); _, x = api("prospects/" + id_)
    verifie("refus : visites effacées", x["suivi_refuse"] == 1 and x["visites"] == 0 and x["ouvertures"] == 0)
    d.reload(); d.wait_for_timeout(2500); _, x = api("prospects/" + id_); verifie("refus respecté ensuite", x["visites"] == 0 and x["ouvertures"] == 0)

    # Liens
    ancien = p["lien"]; _, x = api(f"prospects/{id_}/lien", "POST", {"action": "regenerer"})
    d.goto(local(ancien)); verifie("ancien lien coupé : démo normale", d.url == DEMO + "/" and "Metz" in d.locator("h1").inner_text())
    api(f"prospects/{id_}/lien", "POST", {"action": "desactiver"}); d.goto(local(x["lien"])); verifie("lien désactivé", d.url == DEMO + "/")

    # Doublons, opposition, sécurité
    base = {"entreprise": "Autre", "ville": "Paris", "source": "Rencontre"}
    s, r = api("prospects", "POST", {**base, "telephone": p["telephone"], "forcer": True}); verifie("même téléphone refusé, même en forçant", s == 409 and r["doublon"]["certain"])
    s, r = api("prospects", "POST", {**base, "entreprise": nom.upper(), "ville": "LYON"}); verifie("même nom et ville signalé", s == 409 and not r["doublon"]["certain"])
    s, _ = api("prospects/" + id_, "PATCH", {"statut": "ne_plus"}); s2, _ = api(f"prospects/{id_}/envoye", "POST", {"canal": "sms"}); verifie("ne plus contacter : envoi bloqué", s == 200 and s2 == 409)
    s, _ = api("prospects/" + id_, "PATCH", {"statut": "nouveau"}); verifie("blocage levé seulement avec confirmation", s == 409)
    api("prospects/" + id_, "DELETE"); s, r = api("prospects", "POST", {**base, "telephone": p["telephone"]}); verifie("opposition gardée après suppression", s == 409 and "plus être contactée" in r["erreur"])
    s, _ = api("prospects", "POST", base, origine="https://pirate.example"); verifie("ordre venu d'un autre site refusé", s == 403)

    # Limite du jour
    _, c = api("contexte"); garde = c["reglages"]; api("contexte", "PUT", {**garde, "limite_jour": max(1, c["envoyes"])})
    ids = [api("prospects", "POST", {**base, "entreprise": f"Limite {i} {unique}"})[1]["id"] for i in range(2)]
    codes = [api(f"prospects/{i}/envoye", "POST", {"canal": "email"})[0] for i in ids]; verifie(f"limite du jour appliquée {codes}", codes[-1] == 409)
    api("contexte", "PUT", garde); [api("prospects/" + i, "DELETE") for i in ids]

    # Démo normale et grand écran
    n = nav.new_page(viewport={"width": 1440, "height": 900}); n.goto(DEMO + "/"); verifie("démo normale intacte", n.locator(".prospect").count() == 0 and "Metz" in n.locator("h1").inner_text() and n.locator("text=Nathalie").count() == 1)
    _, x = api("prospects", "POST", {**base, "entreprise": f"Plomberie Dupont {unique}", "ville": "Lyon"})
    n.emulate_media(reduced_motion="reduce"); n.goto(local(x["lien"]) + "&apercu=1"); n.wait_for_timeout(2500); photo(n, "6-demo-ordi")
    verifie("sans téléphone : bouton vers le devis", n.locator('a[href^="tel:"]:not([href="tel:+33771046189"])').count() == 0 and "votre numéro" not in n.locator(".urgence-bloc").inner_text())
    verifie("aperçu non compté", api("prospects/" + x["id"])[1]["ouvertures"] == 0)
    n.goto(CRM + "/#/p/" + x["id"]); n.wait_for_selector("#message"); photo(n, "7-fiche-ordi"); api("prospects/" + x["id"], "DELETE")
    nav.close()
print("Échecs :", verifie.echecs); sys.exit(bool(verifie.echecs))
