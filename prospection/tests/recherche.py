"""Recherche automatique, en local, avec les vraies listes officielles. Seul le moteur de recherche web est simulé, pour ne pas user les recherches gratuites.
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
avant = {p["id"] for p in api("prospects")[1]}
neufs = lambda: [p for p in api("prospects")[1] if p["id"] not in avant and p["source"] == "Liste officielle des artisans RGE"]
with sync_playwright() as pw:
    nav = pw.chromium.launch()
    def page(web):
        g = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True).new_page(); g.set_default_timeout(25000)
        g.on("pageerror", lambda e: erreurs.append(str(e))); g.route("**/api/web", web); g.goto(CRM + "/#/chercher"); g.wait_for_selector(".lancer button"); return g
    erreurs, demandes = [], []
    photo = lambda g, n: sortie and g.screenshot(path=f"{sortie}/{n}.png")
    large = lambda g: not g.evaluate("document.documentElement.scrollWidth > innerWidth")
    try:
        verifie("demandes mal formées refusées", [api("etats", "POST", {"fiches": x})[0] for x in ([], "x", [{"siret": "1"}], [None])] + [api("page", "POST", {"domaine": x})[0] for x in ("127.0.0.1", "localhost", "a.fr/x", 3)] + [api("web", "POST", {"requete": x})[0] for x in ("", 3, "x" * 251)] == [400] * 11)
        g = page(lambda r: r.fulfill(status=429, json={"erreur": "Le moteur refuse."})); g.click(".lancer button"); g.wait_for_selector("text=Le moteur refuse.")
        g.wait_for_timeout(1500)  # un plombier au vieux site n'a pas besoin du moteur : il peut être ajouté
        verifie("moteur en panne : personne n'est dit « sans site », on peut relancer", all(p["site"] for p in neufs()) and g.locator(".lancer button").is_visible()); g.context.close()
        g = page(lambda r: r.fulfill(json=[])); g.fill("[name=ville]", "zzzzzz"); g.click(".lancer button"); g.wait_for_selector("text=Ville introuvable"); verifie("ville introuvable expliquée", True); g.context.close()
        def vide(r): demandes.append(r.request.post_data_json["requete"]); r.fulfill(json=[])
        g = page(vide); g.fill("[name=ville]", "sainte geneviève des bois 91700"); g.click(".lancer button"); g.wait_for_selector("text=/^[1-9] clients? prêts? sur 10$/", timeout=60000); photo(g, "r1-encours")
        g.click("nav a[href='#/prospects']"); g.wait_for_selector(".fiches .statut"); g.click("nav a[href='#/chercher']"); g.wait_for_selector("text=Arrêter"); verifie("la recherche continue quand on change de page", True)
        g.click("text=Arrêter"); g.wait_for_selector("text=Recherche arrêtée."); photo(g, "r2-fini")
        n = neufs(); print("   trouvés", len(n), "| recherches web", len(demandes), "| écartés", g.locator(".chasse li").count())
        verifie("clients ajoutés, message prêt", len(n) >= 1 and all(p["statut"] == "demo_generee" and p["site_verifie"] and p["siret"] and p["telephone"][:4] in ("+336", "+337") and p["notes"].startswith("Vérifié le") for p in n))
        ecartes = g.locator(".chasse li").all_text_contents(); verifie("site trouvé : écarté avec la raison", any("a déjà un site" in x for x in ecartes)); verifie("rien ne dépasse", large(g))
        g.reload(); g.wait_for_selector(".lancer button"); verifie("ville et plombiers écartés gardés en mémoire", g.input_value("[name=ville]") == "sainte geneviève des bois 91700" and g.evaluate("Object.keys(JSON.parse(localStorage.ecartes2)).length") >= 3)
        g.goto(CRM + "/#/p/" + n[0]["id"]); g.wait_for_selector("#message"); m = g.input_value("#message"); verifie("message complet", m.startswith(("Bonjour", "Bonsoir")) and "{" not in m and n[0]["lien"] in m); photo(g, "r3-fiche")
        for v in ("", "chercher", "prospects", "reglages", "ajouter", "p/" + n[0]["id"]):
            for l in (320, 390, 1440): g.set_viewport_size({"width": l, "height": 800}); g.goto(f"{CRM}/#/{v}"); g.reload(); g.wait_for_selector("h1"); large(g) or verifie(f"rien ne dépasse, page « {v} » à {l} px", False)
        verifie("aucune erreur", not erreurs); erreurs and print(erreurs)
    finally:
        for p in neufs(): api("prospects/" + p["id"], "DELETE")
        nav.close()
print("Échecs :", echecs); sys.exit(bool(echecs))
