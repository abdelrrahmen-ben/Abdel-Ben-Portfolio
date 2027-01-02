"""Liste du jour, relances, historique et comparaison, en local. Le temps est simulé en reculant les dates dans la base locale.
   python3 tests/relances.py [dossier des captures]"""
import json, subprocess, sys, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright
CRM = "http://localhost:8787"
sortie = sys.argv[1] if len(sys.argv) > 1 else None
def api(chemin, methode="GET", corps=None):
    r = urllib.request.Request(f"{CRM}/api/{chemin}", method=methode, data=json.dumps(corps).encode() if corps is not None else None, headers={"Origin": CRM})
    try: x = urllib.request.urlopen(r); return x.status, json.loads(x.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read())
def sql(ordre): subprocess.run(["npx", "-y", "wrangler@4", "d1", "execute", "prospection", "--local", "--command", ordre], check=True, capture_output=True, stdin=subprocess.DEVNULL)
echecs = 0
def verifie(nom, ok):
    global echecs
    print("ok " if ok else "ÉCHEC", nom); echecs += not ok
u = str(int(time.time()))[-6:]
garde = api("contexte")[1]["reglages"]
ids = []
def creer(nom, tel): s, p = api("prospects", "POST", {"entreprise": f"{nom} {u}", "ville": "Lyon", "source": "Rencontre", "telephone": f"06{tel}{u}"}); ids.append(p["id"]); return p["id"]
lire = lambda i: api("prospects/" + i)[1]
envoyer = lambda i, v="A": api(f"prospects/{i}/envoye", "POST", {"canal": "whatsapp", "variante": v})
recule = lambda i, j: f"UPDATE prospects SET relance_le = date('now', '-1 day'), message_envoye_le = datetime('now', '-{j} days') WHERE id = '{i}'; UPDATE evenements SET le = strftime('%Y-%m-%dT%H:%M:%fZ', le, '-{j} days') WHERE prospect_id = '{i}';"
with sync_playwright() as pw:
    nav = pw.chromium.launch(); erreurs = []
    pg = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True).new_page(); pg.set_default_timeout(8000)
    pg.on("pageerror", lambda e: erreurs.append(str(e))); pg.on("dialog", lambda d: d.accept())
    photo = lambda n: sortie and pg.screenshot(path=f"{sortie}/{n}.png", full_page=True)
    fiche = lambda i: (pg.goto("about:blank"), pg.goto(f"{CRM}/#/p/{i}"), pg.wait_for_selector("h1"))
    groupe = lambda t: pg.locator(".groupe", has_text=t)
    try:
        api("contexte", "PUT", garde)
        relance, vu, neuf, repond, non = [creer(n, t) for n, t in (("Relance", "31"), ("Vu", "32"), ("Neuf", "33"), ("Repond", "34"), ("Non", "35"))]
        for i in (relance, vu, repond, non): envoyer(i)
        p = lire(relance); verifie("relance prévue après le premier message", p["relance_le"] > api("contexte")[1]["jour"] and p["variante"] == "A" and p["relances"] == 0)
        jour_j = creer("JourJ", "36"); envoyer(jour_j); s, p = envoyer(jour_j); verifie("relance permise le jour même", s == 200 and p["relances"] == 1)
        fiche(relance); verifie("fiche : conseil sans blocage", "écrit aujourd'hui" in pg.locator(".attente").inner_text() and pg.locator("#message").count() == 1)
        sql(recule(relance, 5) + recule(vu, 5) + recule(repond, 5) + recule(non, 5) + f"UPDATE prospects SET statut = 'demo_consultee', relance_le = date('now', '+3 days') WHERE id = '{vu}'; INSERT INTO evenements (prospect_id, type, le) VALUES ('{vu}', 'visite', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 hour'));")
        pg.goto("about:blank"); pg.goto(CRM + "/"); pg.wait_for_selector(".groupe"); photo("t1-aujourdhui")
        verifie("liste du jour : bons groupes", f"Vu {u}" in groupe("Ont vu leur démo").inner_text() and f"Neuf {u}" in groupe("Clients prêts").inner_text() and "À relancer" in pg.locator("main").inner_text())
        verifie("rien ne dépasse", not pg.evaluate("document.documentElement.scrollWidth > innerWidth"))
        fiche(relance); pg.wait_for_selector("#message"); photo("t2-relance")
        verifie("modèle de relance, 1 sur 2", "je reviens vers vous" in pg.input_value("#message") and lire(relance)["lien"] in pg.input_value("#message") and pg.locator("text=Relance 1 sur 2").count() == 1)
        pg.evaluate("window.open = () => {}"); pg.click("text=Ouvrir dans WhatsApp"); pg.click("text=Personne recontactée"); pg.wait_for_selector("text=Recontact enregistré")
        p = lire(relance); verifie("première relance comptée, suivante prévue", p["relances"] == 1 and p["relance_le"] and pg.locator(".attente").count() == 1)
        sql(recule(relance, 5)); s, p = envoyer(relance); verifie("deuxième relance, puis plus rien", s == 200 and p["relances"] == 2 and p["relance_le"] is None)
        sql(recule(relance, 5))
        fiche(relance); verifie("fiche : relances terminées", "Toutes les relances" in pg.locator(".attente").inner_text() and pg.locator("#relance").count() == 0)
        pg.click("summary:text-is('Historique')"); pg.wait_for_selector(".historique li"); t = pg.locator(".historique").inner_text(); photo("t3-historique")
        verifie("historique complet", t.count("Relance envoyée par WhatsApp") == 2 and t.count("Message envoyé par WhatsApp") == 1 and "Ajouté, trouvé par : Rencontre" in t)
        fiche(repond); pg.click("text=Il a répondu"); pg.wait_for_selector("text=Relances arrêtées"); p = lire(repond)
        verifie("réponse : relances arrêtées", p["statut"] == "discussion" and p["relance_le"] is None and pg.input_value("#message") == "")
        demain = pg.evaluate("new Date(Date.now() + 864e5).toISOString().slice(0, 10)"); pg.fill("#relance", demain); pg.wait_for_selector("text=Date enregistrée"); verifie("rappel choisi à la main", lire(repond)["relance_le"] == demain)
        verifie("discussion : message libre permis", envoyer(repond)[0] == 200 and lire(repond)["relances"] == 0)
        fiche(non); pg.click("text=Il a dit non"); pg.wait_for_selector("text=Ne sera plus contacté"); p = lire(non); verifie("non : bloqué, lien coupé", p["statut"] == "ne_plus" and p["relance_le"] is None and p["demo_active"] == 0 and envoyer(non)[0] == 409)
        verifie("date impossible refusée", api("prospects/" + repond, "PATCH", {"relance_le": "2026-02-31"})[0] == 400)
        # Vu le jour même : message court, copie, conversation, recontact
        fiche(vu); pg.wait_for_selector("#message"); photo("t8-vu"); avis = pg.input_value("#message")
        verifie("démo vue : on demande son avis", "qu'est-ce que vous avez pensé" in avis and "http" not in avis and "bon moment" in pg.locator(".attente").inner_text())
        verifie("conversation WhatsApp sans texte", pg.get_attribute("text=Conversation WhatsApp", "href") == "whatsapp://send?phone=" + lire(vu)["telephone"][1:])
        pg.evaluate("Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.copie = t; } } })"); pg.click("text=Copier le message"); pg.wait_for_selector("text=Message copié"); verifie("message copié", pg.evaluate("window.copie") == avis)
        pg.click("text=Personne recontactée"); pg.wait_for_selector("text=Recontact enregistré"); verifie("recontact enregistré", lire(vu)["relances"] == 1 and "déjà écrit" in pg.locator(".attente").inner_text()); photo("t9-recontacte")
        sql(f"INSERT INTO evenements (prospect_id, type, le) VALUES ('{vu}', 'visite', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+1 minute'));")
        # Trois visites sans réponse : dernier message, puis lien coupé
        curieux = creer("Curieux", "37"); envoyer(curieux); envoyer(curieux)
        sql("".join(f"INSERT INTO evenements (prospect_id, type, le) VALUES ('{curieux}', 'visite', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+{k} minutes'));" for k in (1, 2, 3)))
        fiche(curieux); pg.wait_for_selector("#message"); photo("t13-dernier"); t = pg.input_value("#message"); limite = api("contexte")[1]["coupure"]
        verifie("dernier message : date, ni trou ni accolade", f"Curieux {u}" in t and "jusqu'au " in t and str(int(limite[8:])) + " " in t and "{" not in t and "undefined" not in t)
        pg.click("text=Personne recontactée"); pg.wait_for_selector("text=Recontact enregistré"); p = lire(curieux); photo("t14-annonce")
        verifie("coupure notée, plus de relance prévue", p["coupure_le"] == limite and p["relance_le"] is None and pg.input_value("#message") == "")
        sql(f"UPDATE prospects SET coupure_le = date('now', '-2 days') WHERE id = '{curieux}'"); pg.goto("about:blank"); pg.goto(CRM + "/"); pg.wait_for_selector(".groupe"); verifie("rappel sur l'accueil", f"Curieux {u}" in groupe("Liens à couper").inner_text())
        fiche(curieux); pg.click("button:text-is('Couper le lien')"); pg.wait_for_selector("text=Lien coupé"); p = lire(curieux); verifie("lien coupé, rappel effacé", p["demo_active"] == 0 and p["coupure_le"] is None and pg.locator("button:text-is('Couper le lien')").count() == 0)
        api(f"prospects/{curieux}/lien", "POST", {"action": "activer"}); fiche(curieux); pg.fill("#message", "Mon texte à moi"); pg.click("text=Personne recontactée"); pg.wait_for_selector("text=Recontact enregistré"); verifie("autre texte : aucune coupure annoncée", lire(curieux)["coupure_le"] is None); api("prospects/" + curieux, "DELETE"); ids.remove(curieux)
        # Par email : sans portable, puis sans réponse malgré les relances
        s, p = api("prospects", "POST", {"entreprise": f"Fixe {u}", "ville": "Lyon", "source": "Rencontre", "telephone": f"0478{u}", "email": f"fixe{u}@exemple.fr"}); fixe = p["id"]; ids.append(fixe)
        muet = creer("Muet", "38"); api("prospects/" + muet, "PATCH", {"email": f"muet{u}@exemple.fr"}); [envoyer(muet) for _ in range(3)]; sql(recule(muet, 5) + f"UPDATE prospects SET relance_le = NULL WHERE id = '{muet}';")
        pg.goto("about:blank"); pg.goto(CRM + "/#/chercher"); pg.wait_for_selector(".bascule"); pg.click("text=Par email"); pg.wait_for_selector("h2:has-text('À contacter par email')"); photo("t15-emails"); t = pg.locator("main").inner_text()
        verifie("par email : les deux y sont, les portables non", f"Fixe {u}" in t and f"Muet {u}" in t and f"Neuf {u}" not in t and "sans portable" in t)
        pg.click("text=Par WhatsApp"); pg.wait_for_selector("h2:has-text('Clients prêts')"); t = pg.locator("main").inner_text(); verifie("par WhatsApp : sans les emails", f"Fixe {u}" not in t and f"Neuf {u}" in t)
        fiche(fixe); pg.wait_for_selector("#message"); photo("t16-email"); t = pg.input_value("#message"); verifie("email prêt, refus possible, pas de WhatsApp", t.endswith("je ne vous écrirai plus.") and lire(fixe)["lien"] in t and pg.locator("text=Ouvrir dans WhatsApp").count() == 0)
        pg.evaluate("window.open = (x) => { window.ouvert = x; }; window.matchMedia = () => ({ matches: true })"); pg.click("text=Ouvrir l'email"); verifie("ordinateur : Gmail s'ouvre avec la bonne adresse", pg.evaluate("window.ouvert").startswith("https://mail.google.com/") and f"fixe{u}%40exemple.fr" in pg.evaluate("window.ouvert"))
        pg.click("text=C'est envoyé"); pg.wait_for_selector("text=Envoi enregistré"); p = lire(fixe); verifie("email enregistré, relance prévue", p["email_le"] and p["relance_le"])
        fiche(muet); pg.wait_for_selector("#message"); photo("t17-muet"); t = pg.input_value("#message"); verifie("sans réponse : email différent", "Je vous ai envoyé un message" in t and "{" not in t)
        pg.click("text=Personne recontactée"); pg.wait_for_selector("text=Recontact enregistré"); sql(recule(muet, 9)); pg.goto("about:blank"); pg.goto(CRM + "/"); pg.wait_for_selector(".groupe"); verifie("un seul essai par email", lire(muet)["email_le"] and pg.locator(f"text=Muet {u}").count() == 0)
        # Suivi : chacun dans son groupe
        pg.goto("about:blank"); pg.goto(CRM + "/#/suivi"); pg.wait_for_selector(".groupe"); [b.click() for b in reversed(pg.locator("button:has-text('Voir les')").all())]; photo("t10-suivi")
        verifie("suivi : bons groupes", f"Repond {u}" in groupe("Ont répondu").inner_text() and f"Non {u}" in groupe("Ont répondu").inner_text() and f"Vu {u}" in groupe("attends leur réponse").inner_text() and f"Relance {u}" in groupe("Pas répondu").inner_text() and "Contacté 3 fois" in groupe("Pas répondu").inner_text())
        chiffre = lambda t: int(pg.locator(".mesures > div", has_text=t).locator("b").inner_text())
        aujourdhui = [f for f in api("faits")[1] if f["le"][:10] == time.strftime("%Y-%m-%d", time.gmtime())]
        verifie("chiffres du jour", chiffre("Relances") == sum(f["type"] == "relances" for f in aujourdhui) > 0 and chiffre("Réponses") == sum(f["type"] == "reponses" for f in aujourdhui) >= 2)
        jour_rep = chiffre("Réponses"); pg.click("text=Ce mois"); verifie("chiffres du mois", chiffre("Réponses") >= jour_rep and "mois dernier" in pg.locator(".carte-jour").inner_text())
        pg.click("summary:text-is('Jour par jour')"); photo("t12-mois")
        verifie("suivi : rien ne dépasse, même à 320", not pg.evaluate("document.documentElement.scrollWidth > innerWidth")); pg.set_viewport_size({"width": 320, "height": 640}); verifie("menu à 320", pg.evaluate("[...document.querySelectorAll('nav a')].every((a) => a.scrollWidth <= a.clientWidth) && document.documentElement.scrollWidth <= innerWidth")); photo("t11-320"); pg.set_viewport_size({"width": 390, "height": 844})
        # Raccourci iPhone
        def chiffres(c, m="GET"):
            r = urllib.request.Request(CRM + "/chiffres", headers={"Code": c} if c else {}, method=m)
            try: x = urllib.request.urlopen(r); return x.status, x.read().decode()
            except urllib.error.HTTPError as e: return e.code, e.read().decode()
        verifie("chiffres : refusés sans code ou avec un faux", [chiffres(c)[0] for c in ("", "x", "A" * 22)] == [401] * 3)
        pg.goto(CRM + "/#/reglages"); pg.click("text=Créer mon code"); pg.wait_for_selector(".a-copier"); photo("t6-raccourci"); c1 = pg.locator(".a-copier code").last.inner_text()
        s, t = chiffres(c1); verifie("chiffres : quatre lignes, aucun nom ni numéro", s == 200 and len(t.split("\n")) == 4 and "Démos vues, à appeler : 1" in t and u not in t); print(t)
        verifie("chiffres : code jamais renvoyé, écriture refusée", "code_chiffres" not in json.dumps(api("contexte")[1]) and chiffres(c1, "POST")[0] == 401)
        pg.evaluate("Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.copie = t; } } })"); pg.click("text=Copier le programme"); pg.wait_for_selector("text=Programme copié"); photo("t7-widget")
        verifie("widget : programme copié, sans aucun code dedans", "new ListWidget()" in pg.evaluate("window.copie") and c1 not in pg.evaluate("window.copie"))
        c2 = api("code", "POST", {})[1]["code"]; verifie("nouveau code : l'ancien est coupé", chiffres(c1)[0] == 401 and chiffres(c2)[0] == 200)
        # Comparaison
        verifie("réglages faux refusés", api("contexte", "PUT", {**garde, "relance_jours": "", "modele_b": "sans lien"})[1].get("champs", {}).keys() == {"relance_jours", "modele_b"})
        api("contexte", "PUT", {**garde, "modele_b": "Version courte pour {entreprise} : {lien}"})
        b = next(i for i in (creer(f"Essai{k}", f"{40 + k}") for k in range(30)) if int(i[0], 16) % 2)
        fiche(b); pg.wait_for_selector("#message"); verifie("version B montrée", pg.input_value("#message").startswith("Version courte pour Essai") and pg.locator("text=version B").count() == 1)
        avant = {x["variante"]: x["envoyes"] for x in api("comparaison")[1]}
        pg.evaluate("window.open = () => {}"); pg.click("text=Ouvrir dans WhatsApp"); pg.click("text=C'est envoyé"); pg.wait_for_selector("text=Envoi enregistré")
        apres = {x["variante"]: x for x in api("comparaison")[1]}; verifie("version B comptée", apres["B"]["envoyes"] == avant.get("B", 0) + 1 and apres["A"]["vus"] >= 1 and apres["A"]["interets"] >= 1)
        pg.goto(CRM + "/#/reglages"); pg.wait_for_selector("table"); photo("t4-reglages"); verifie("tableau et mise en garde", pg.locator("text=Trop peu d'envois").count() == 1 and not pg.evaluate("document.documentElement.scrollWidth > innerWidth"))
        o = nav.new_page(viewport={"width": 1440, "height": 900}); o.goto(CRM + "/"); o.wait_for_selector(".groupe"); sortie and o.screenshot(path=f"{sortie}/t5-ordi.png")
        verifie("aucune erreur", not erreurs); erreurs and print(erreurs)
    finally:
        api("contexte", "PUT", garde); [api("prospects/" + i, "DELETE") for i in ids]; nav.close()
print("Échecs :", echecs); sys.exit(bool(echecs))
