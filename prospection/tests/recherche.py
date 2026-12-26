"""Recherche dans le registre et ajout groupé, en local (interroge le vrai registre).
   python3 tests/recherche.py [dossier des captures]"""
import json, sys, urllib.request, urllib.error
from playwright.sync_api import sync_playwright
CRM = "http://localhost:8787"
sortie = sys.argv[1] if len(sys.argv) > 1 else None
def api(chemin, methode="GET", corps=None):
    r = urllib.request.Request(f"{CRM}/api/{chemin}", method=methode, data=json.dumps(corps).encode() if corps is not None else None, headers={"Origin": CRM})
    try: x = urllib.request.urlopen(r); return x.status, json.loads(x.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read())
echecs = 0
def verifie(nom, ok):
    global echecs
    print("ok " if ok else "ÉCHEC", nom); echecs += not ok
crees = []
with sync_playwright() as pw:
    nav = pw.chromium.launch()
    pg = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True).new_page(); pg.set_default_timeout(30000); erreurs = []
    pg.on("pageerror", lambda e: erreurs.append(str(e)))
    photo = lambda n, entier=False: sortie and pg.screenshot(path=f"{sortie}/{n}.png", full_page=entier)
    large = lambda: not pg.evaluate("document.documentElement.scrollWidth > innerWidth")
    try:
        for v in ["sainte geneviève des bois 91700", "91700"]:
            pg.goto(CRM + "/#/chercher"); pg.fill("[name=ville]", v); pg.click("button:text-is('Chercher')"); pg.wait_for_selector("text=autour de Sainte-Geneviève-des-Bois (Essonne)"); verifie(f"« {v} » trouvée", True); pg.reload()
        verifie("demande d'états mal formée refusée", [api("etats", "POST", {"fiches": x})[0] for x in ([], "x", [{"siret": "1"}], [None])] == [400] * 4)
        pg.goto(CRM + "/#/chercher"); pg.select_option("[name=rayon]", "30"); pg.click("button:text-is('Chercher')"); pg.wait_for_selector("label.trouve"); pg.wait_for_selector("text=autour de Sainte-Geneviève-des-Bois (Essonne)")
        cases = pg.locator("label.trouve"); avant = cases.count(); noms = [cases.nth(i).locator(".fiche-nom").inner_text() for i in range(3)]
        for i in range(3): cases.nth(i).click()
        verifie("bouton d'ajout groupé", "Ajouter 3 plombiers" in pg.locator(".barre").inner_text()); photo("r1-recherche")
        verifie("rien ne dépasse", large())
        ecartes = pg.locator("details li").all_text_contents(); verifie("plombiers avec un site écartés", len(ecartes) >= 3 and "JPCC" in " ".join(ecartes) and not any("JPCC" == x for x in pg.locator(".trouves .fiche-nom").all_inner_texts())); verifie("NICU INSTAL (chauffage, isolation) absente", not any("NICU" in x for x in pg.locator(".fiche-nom, details li").all_inner_texts())); print("   affichés", avant, "écartés", len(ecartes))
        pg.click("details summary"); pg.locator("details").scroll_into_view_if_needed(); photo("r6-ecartes"); pg.click("details summary")
        verifie("adresse de page refusée si mal formée", [api("page", "POST", {"domaine": x})[0] for x in ("127.0.0.1", "localhost", "a.fr/x", "a.fr:80", 3)] == [400] * 5)
        pg.click(".barre button"); pg.wait_for_selector("text=3 plombiers ajoutés"); photo("r2-ajoutes")
        crees = [p for p in api("prospects")[1] if p["entreprise"] in noms]
        verifie("3 fiches créées, à vérifier", len(crees) == 3 and all(p["statut"] == "a_verifier" and p["siret"] and p["source"] == "Liste officielle des artisans RGE" and p["telephone"] and not p["site_verifie"] for p in crees))
        pg.click("text=Voir plus de plombiers"); pg.locator(".trouves li").nth(avant).wait_for(); verifie("page suivante", True)
        pg.reload(); pg.select_option("[name=rayon]", "30"); pg.click("button:text-is('Chercher')"); pg.wait_for_selector("text=Déjà ajouté"); verifie("déjà ajoutés signalés", pg.locator("text=Déjà ajouté").count() >= 3)
        a, b, c = crees
        pg.goto(CRM + "/#/p/" + a["id"]); pg.wait_for_selector("text=Aucun site trouvé par l'outil"); photo("r3-verifier", True)
        verifie("message caché avant vérification", pg.locator("#message").count() == 0 and large())
        verifie("lien Google", pg.locator(".verification a").last.get_attribute("href").startswith("https://www.google.com/search?q="))
        pg.fill(".verification [name=telephone]", "06 39"); pg.click("text=C'est vérifié, enregistrer"); pg.wait_for_selector("text=Numéro incomplet"); verifie("numéro faux refusé", True)
        cs = pg.locator(".verification [name=services]"); verifie("cases préparées, recherche de fuite décochée", cs.count() == 6 and pg.is_checked(".verification [value=fuite]") and not pg.is_checked(".verification [value=recherche-de-fuite]"))
        for i in range(6): cs.nth(i).uncheck()
        pg.fill(".verification [name=telephone]", "06 39 98 77 66"); pg.click("text=C'est vérifié, enregistrer"); pg.wait_for_selector("text=Cochez au moins un service"); verifie("aucun service coché : refusé", True)
        pg.check(".verification [value=fuite]"); pg.check(".verification [value=debouchage]"); pg.select_option(".verification [name=activite]", "Plombier")
        pg.fill(".verification [name=telephone]", "06 39 98 77 66"); pg.click("text=C'est vérifié, enregistrer"); pg.wait_for_selector("#message")
        p = api("prospects/" + a["id"])[1]; verifie("vérifié : message prêt", p["statut"] == "demo_generee" and p["site_verifie"] == 1 and p["telephone"] == "+33639987766" and p["services"] == ["fuite", "debouchage"] and p["activite"] == "Plombier" and p["lien"] in pg.input_value("#message"))
        pg.goto(CRM + "/#/p/" + b["id"]); pg.click("text=Pas plombier, fermée ou site déjà bien"); pg.wait_for_selector("text=Classé perdu"); verifie("fermée ou a un site : perdu", api("prospects/" + b["id"])[1]["statut"] == "perdu")
        api("prospects/" + c["id"], "PATCH", {"statut": "ne_plus"}); api("prospects/" + c["id"], "DELETE")
        etats = api("etats", "POST", {"fiches": [{k: x[k] for k in ("siret", "entreprise", "ville")} for x in crees] + [{"siret": "0" * 14, "entreprise": "Inconnue", "ville": "Metz"}]})[1]
        verifie("états exacts", etats == ["ajoute", "ajoute", "refus", ""])
        verifie("opposition gardée après suppression", True and api("prospects", "POST", {"entreprise": "X", "ville": "Y", "source": "Rencontre", "siret": c["siret"]})[0] == 409)
        verifie("même SIRET refusé", api("prospects", "POST", {"entreprise": "X", "ville": "Y", "source": "Rencontre", "siret": a["siret"], "forcer": True})[0] == 409)
        pg.goto(CRM + "/#/chercher"); pg.select_option("[name=type]", "registre"); pg.click("button:text-is('Chercher')"); pg.wait_for_selector("label.trouve"); verifie("autres plombiers du registre", True); photo("r5-registre")
        verifie("lien Google Maps sur chaque ligne", pg.locator(".trouves li").count() == pg.locator(".trouves .carte").count())
        pg.goto(CRM + "/#/chercher"); pg.reload(); pg.select_option("[name=rayon]", "30"); pg.select_option("[name=site]", "avec"); pg.click("button:text-is('Chercher')"); pg.wait_for_selector("text=/\\d+ plombiers? avec un site autour/")
        n = pg.locator(".trouves li").count(); verifie("avec un site : tous ont un lien vers leur site", n >= 5 and pg.locator("text=Voir son site").count() == n); photo("r7-avec-site"); verifie("avec site : rien ne dépasse", large())
        verifie("aucun numéro fixe proposé", pg.locator("text=/, fixe$/").count() == 0); print("  ", pg.locator("[role=status]").first.inner_text(), "| pas adaptés au téléphone :", pg.locator("text=pas adapté au téléphone").count())
        l = pg.locator("label.trouve").first; nom = l.locator(".fiche-nom").inner_text(); l.click(); pg.click(".barre button"); pg.wait_for_selector("text=1 plombier ajouté")
        s = [p for p in api("prospects")[1] if p["entreprise"] == nom][0]; crees.append(s); verifie("site gardé sur la fiche", "." in s["site"] and s["statut"] == "a_verifier")
        pg.goto(CRM + "/#/p/" + s["id"]); pg.wait_for_selector(".verification [name=site]"); verifie("adresse du site préremplie", pg.input_value(".verification [name=site]") == s["site"]); pg.wait_for_selector("text=/déjà un site|peut-être un site/"); photo("r8-verifier-site", True)
        pg.click("text=C'est vérifié, enregistrer"); pg.wait_for_selector("#message"); m = pg.input_value("#message"); verifie("message « site à améliorer »", "En visitant votre site" in m and "pas trouvé de site" not in m and "{" not in m); photo("r9-message-site", True)
        api(f"prospects/{s['id']}", "PATCH", {"site": ""}); pg.reload(); pg.wait_for_selector("#message"); verifie("site retiré : message habituel", "pas trouvé de site" in pg.input_value("#message"))
        pg.goto(CRM + "/#/chercher"); pg.fill("[name=ville]", "zzzzzz"); pg.click("button:text-is('Chercher')"); pg.wait_for_selector("text=Ville introuvable"); verifie("ville introuvable expliquée", True)
        for l in (320, 360): pg.set_viewport_size({"width": l, "height": 740}); verifie(f"rien ne dépasse à {l} px", large())
        o = nav.new_page(viewport={"width": 1440, "height": 900}); o.goto(CRM + "/#/chercher"); o.select_option("[name=rayon]", "30"); o.click("button:text-is('Chercher')"); o.wait_for_selector(".trouve"); o.wait_for_timeout(1500); o.locator("label.trouve").first.click()
        if sortie: o.screenshot(path=f"{sortie}/r4-ordi.png")
        verifie("aucune erreur", not erreurs); erreurs and print(erreurs)
    finally:
        for p in crees: api("prospects/" + p["id"], "DELETE")
        nav.close()
print("Échecs :", echecs); sys.exit(bool(echecs))
