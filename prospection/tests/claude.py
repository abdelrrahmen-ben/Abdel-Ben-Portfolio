"""Vérification par Claude, en local. Claude est joué par ce script : aucun abonnement n'est utilisé.
   Lancer l'outil avec : npx wrangler@4 dev --port 8787 --var CLAUDE_URL:http://localhost:8799 --var CLAUDE_JETON:essai
   python3 tests/claude.py [dossier des captures]"""
import json, re, subprocess, sys, threading, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, HTTPServer
from playwright.sync_api import sync_playwright
CRM = "http://localhost:8787"; sortie = sys.argv[1] if len(sys.argv) > 1 else None
recus, statut = [], [200]
class Claude(BaseHTTPRequestHandler):
    def do_POST(self):
        recus.append((self.headers["Authorization"], json.loads(self.rfile.read(int(self.headers["Content-Length"])))["text"]))
        self.send_response(statut[0]); self.end_headers(); self.wfile.write(b'{"claude_code_session_url":"https://claude.ai/code/essai"}')
    def log_message(self, *a): pass
threading.Thread(target=HTTPServer(("127.0.0.1", 8799), Claude).serve_forever, daemon=True).start()
def appel(chemin, methode="GET", corps=None, **entetes):
    r = urllib.request.Request(f"{CRM}/{chemin}", method=methode, data=json.dumps(corps).encode() if corps is not None else None, headers={"Origin": CRM, **entetes})
    try: x = urllib.request.urlopen(r); return x.status, json.loads(x.read())
    except urllib.error.HTTPError as e:
        t = e.read()
        try: return e.code, json.loads(t)
        except ValueError: return e.code, {}
def sql(ordre): subprocess.run(["npx", "-y", "wrangler@4", "d1", "execute", "prospection", "--local", "--command", ordre], check=True, capture_output=True, stdin=subprocess.DEVNULL)
echecs = 0
def verifie(nom, ok):
    global echecs
    print("ok " if ok else "ÉCHEC", nom); echecs += not ok
SIRETS = [f"9990000000{i:04d}" for i in range(20)]
def f(i, **k): return {"siret": SIRETS[i], "entreprise": f"Essai Claude {i}", "ville": "Lyon", "telephone": f"06000001{i:02d}", "source": "Liste officielle des artisans RGE", "site": "", "site_sur": False, "site_verifie": True, "notes": "x", **k}
def cle(): return re.search(r"Clé : (\S+)", recus[-1][1])[1]
def robot(chemin, corps=None, c=None): return appel("robot/" + chemin, "GET" if corps is None else "POST", corps, Cle=c or cle())
def nettoie():
    for p in appel("api/prospects")[1]:
        if p["entreprise"].startswith("Essai Claude"): appel("api/prospects/" + p["id"], "DELETE")
    sql("DELETE FROM candidats WHERE siret LIKE '9990000000%'; DELETE FROM lots WHERE ville = 'Essai'")
trouve = lambda i: next((p for p in appel("api/prospects")[1] if p["siret"] == SIRETS[i]), None)
nettoie()
try:
    verifie("finaliste sans portable refusé", appel("api/claude", "POST", {"fiches": [f(0, telephone="0478000000")]})[0] == 400)
    verifie("sans portable mais avec email : accepté", appel("api/claude", "POST", {"fiches": [f(3, telephone="", email="essai3@exemple.fr")], "ville": "Essai", "attendre": True})[0] == 200); sql("DELETE FROM candidats WHERE siret LIKE '9990000000%'")
    statut[0] = 429; s, d = appel("api/claude", "POST", {"fiches": [f(0), f(1, site="exemple.fr"), f(2)], "ville": "Essai"})
    verifie("abonnement à sa limite : expliqué, plombiers gardés", s == 502 and "limite" in d["erreur"] and appel("api/claude")[1]["restants"] == 3)
    statut[0] = 200; s, d = appel("api/claude", "POST", {"ville": "Essai"})
    verifie("Claude lancé avec le jeton, sans donnée personnelle", s == 200 and d["encours"] and recus[-1][0] == "Bearer essai" and "Essai Claude" not in recus[-1][1])
    verifie("un seul lancement à la fois", appel("api/claude", "POST", {"ville": "Essai"})[0] == 409)
    verifie("sans la bonne clé : rien", robot("liste", c="A" * 22)[0] == 401 and robot("liste", c="x")[0] == 401)
    verifie("la clé n'ouvre pas le reste", appel("robot/prospects", "POST", {}, Cle=cle())[0] == 404 and robot("ajout", {"siret": SIRETS[5]})[0] == 404)
    l = robot("liste")[1]; verifie("liste reçue", len(l["plombiers"]) == 3 and l["chercher"] is None)
    verifie("réponse sans raison refusée", robot("verdict", {"siret": SIRETS[0], "verdict": "oui"})[0] == 400)
    robot("verdict", {"siret": SIRETS[0], "verdict": "oui", "site": "", "raison": "Aucun site trouvé."}); robot("verdict", {"siret": SIRETS[1], "verdict": "non", "raison": "Site moderne et clair."})
    p = trouve(0); verifie("oui : client prêt, avec la raison", p and p["statut"] == "demo_generee" and "Aucun site trouvé." in p["notes"]); verifie("non : pas dans l'outil", not trouve(1))
    verifie("déjà répondu : pas deux fois", robot("verdict", {"siret": SIRETS[1], "verdict": "oui", "raison": "x"})[0] == 404)
    verifie("refusé : pas reproposé", appel("api/etats", "POST", {"fiches": [{"siret": SIRETS[1], "entreprise": "z", "ville": "z"}]})[1] == ["ajoute"])
    vieille = cle(); robot("verdict", {"siret": SIRETS[2], "verdict": "oui", "site": "exemple.fr", "raison": "Site daté."})
    verifie("tout est répondu : clé fermée", trouve(2)["site"] and not appel("api/claude")[1]["encours"] and robot("liste", c=vieille)[0] == 401 and robot("fin", {}, vieille)[0] == 200)
    # Passage automatique : relance écrite par Claude.
    i = trouve(0)["id"]; appel(f"api/prospects/{i}", "PATCH", {"notes": "Joint au 06 12 34 56 78, a@b.fr"}); appel(f"api/prospects/{i}/envoye", "POST", {"canal": "whatsapp"})
    sql(f"UPDATE prospects SET relance_le = '2020-01-01', message_envoye_le = '2020-01-01T10:00:00Z' WHERE id = '{i}'; UPDATE evenements SET le = '2020-01-01T10:00:00Z' WHERE prospect_id = '{i}'")
    avant = len(recus); urllib.request.urlopen(CRM + "/cdn-cgi/handler/scheduled?cron=0+8,14+*+*+*").read(); sql("UPDATE lots SET ville = 'Essai' WHERE ville = '' AND relancer <> ''")
    l = robot("liste")[1]; r = next((x for x in l.get("relances", []) if x["id"] == i), None)
    verifie("passage : Claude lancé, relance demandée", len(recus) == avant + 1 and r and l["a_relancer"] >= 1)
    verifie("ni téléphone ni email transmis", "telephone" not in r and "06 12" not in r["notes"] and "a@b" not in r["notes"] and "0600000100" not in json.dumps(l["relances"]))
    verifie("prospect hors liste refusé", robot("relance", {"id": trouve(2)["id"], "message": "Bonjour, avez-vous pu regarder la démo ?"})[0] == 404)
    verifie("accolade et lien étranger refusés", robot("relance", {"id": i, "message": "Bonjour {prenom}, avez-vous pu regarder la démo ?"})[0] == 400 and robot("relance", {"id": i, "message": "Bonjour, avez-vous regardé https://ailleurs.fr ?"})[0] == 400)
    texte = f"Bonjour, avez-vous pu regarder l'exemple préparé à Lyon ?\n{r['lien']}"; verifie("relance enregistrée", robot("relance", {"id": i, "message": texte})[0] == 200); robot("fin", {})
    avant = len(recus); urllib.request.urlopen(CRM + "/cdn-cgi/handler/scheduled?cron=15+3+*+*+*").read(); verifie("ménage de la nuit : Claude pas lancé", len(recus) == avant)
    appel("api/claude", "POST", {"ville": "Essai", "chercher": True}); verifie("recherche confiée : ville transmise", robot("liste")[1]["chercher"]["ville"] == "Essai")
    robot("fin", {}); appel("api/claude", "POST", {"fiches": [f(i) for i in range(8, 20)], "ville": "Essai", "attendre": True}); appel("api/claude", "POST", {"ville": "Essai"})
    d = appel("api/claude")[1]; verifie("dix à la fois, le reste attend", len(robot("liste")[1]["plombiers"]) == 10 == d["enlot"] and d["restants"] == 12); robot("fin", {})
    sql("DELETE FROM candidats WHERE siret LIKE '9990000000%' AND verdict = ''"); appel("api/claude", "POST", {"ville": "Essai", "chercher": True})
    a = {"siret": SIRETS[6], "entreprise": "Essai Claude 6", "ville": "Lyon", "telephone": "0600000106", "site": "", "raison": "Aucun site."}
    verifie("ajout sans portable refusé", robot("ajout", {**a, "telephone": "0478000000"})[0] == 400); verifie("ajout par Claude", robot("ajout", a)[0] == 200 and trouve(6)["statut"] == "demo_generee"); robot("fin", {})
    # Répondre avec l'IA.
    avant = len(recus); s, d = appel(f"api/prospects/{i}/reponse", "POST", {"recu": "Pas top, rappelez au 06 12 34 56 78"})
    verifie("réponse demandée : Claude lancé, relances arrêtées", s == 200 and d["attend"] and len(recus) == avant + 1 and appel(f"api/prospects/{i}")[1]["statut"] == "discussion" and "Pas top" not in recus[-1][1])
    l = robot("liste")[1]; x = l["reponse"]
    verifie("Claude reçoit son message, sans téléphone ni email", list(l) == ["reponse"] and x["il_a_ecrit"].startswith("Pas top") and not any(m in json.dumps(l) for m in ("06 12", "0600000100", "a@b")))
    verifie("clé de réponse : rien d'autre ne s'ouvre", robot("ajout", {"siret": SIRETS[5]})[0] == 404 and robot("fin", {})[0] == 404)
    verifie("lien étranger refusé, vitrine permise", robot("reponse", {"message": "Voyez https://ailleurs.fr"})[0] == 400)
    verifie("réponse rendue une seule fois", robot("reponse", {"message": "Merci pour votre franchise. Qu'est-ce qui vous a le moins plu ?", "conseil": "Il a regardé."})[0] == 200 and robot("reponse", {"message": "Encore un message."})[0] == 401)
    verifie("demande vide refusée", appel(f"api/prospects/{i}/reponse", "POST", {})[0] == 400)
    statut[0] = 429; verifie("limite : expliquée, l'ancien message reste", appel(f"api/prospects/{i}/reponse", "POST", {"consigne": "x"})[0] == 502 and appel(f"api/prospects/{i}/reponse")[1]["message"].startswith("Merci")); statut[0] = 200
    with sync_playwright() as pw:
        nav = pw.chromium.launch(); g = nav.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page(); g.set_default_timeout(25000)
        err = []; g.on("pageerror", lambda e: err.append(str(e))); photo = lambda n: sortie and g.screenshot(path=f"{sortie}/{n}.png")
        large = lambda: not g.evaluate("document.documentElement.scrollWidth > innerWidth")
        g.goto(CRM + "/#/chercher"); g.wait_for_selector("text=Claude a fini"); verifie("bilan affiché", large())
        j = trouve(2)["id"]; appel(f"api/prospects/{j}/envoye", "POST", {"canal": "whatsapp"}); sql(f"UPDATE prospects SET message_prepare = 'Bonjour, une relance.', prepare_le = '2099-01-01' WHERE id = '{j}'")
        g.goto(CRM + "/#/p/" + j); g.wait_for_selector("text=Claude a écrit ce message pour cette personne"); verifie("relance personnalisée affichée", g.input_value("#message").endswith("une relance.") and large())
        g.goto(CRM + "/#/p/" + i); g.wait_for_selector("text=Claude a écrit ce message"); photo("c0-reponse"); verifie("réponse et conseil affichés", g.input_value("#message").startswith("Merci") and g.locator("text=Il a regardé.").is_visible() and large())
        g.fill("#changement", "plus court"); g.locator("details.ia button").click(); g.wait_for_selector("text=Claude écrit votre message"); photo("c0-attente")
        x = robot("liste")[1]["reponse"]; verifie("modification : texte et demande transmis", x["modification_demandee_par_abdel"] == "plus court" and x["message_a_modifier"].startswith("Merci") and x["echanges_precedents"][0]["message_prepare"].startswith("Merci"))
        robot("reponse", {"message": "Merci. Qu'est-ce qui vous a déplu ?", "conseil": ""}); g.wait_for_selector("text=Le message est prêt"); verifie("nouveau message arrivé tout seul", g.input_value("#message").startswith("Merci. Qu") and large()); g.reload(); g.wait_for_selector("#recu")
        sql(f"UPDATE prospects SET prenom = 'Zorba' WHERE id = '{i}'"); sql(f"UPDATE echanges SET brouillon = 'Merci Zorba, voyez https://exemple.fr/x' WHERE prospect_id = '{i}' AND consigne = 'plus court'")
        appel(f"api/prospects/{j}/reponse", "POST", {"recu": "Bonjour"}); m = [x for x in robot("liste")[1]["reponse"]["remarques_d_abdel"] if x["remarque"] == "plus court"]
        verifie("remarque retenue pour une autre personne, sans nom ni lien", bool(m) and m[-1]["message_avant"] == "Merci …, voyez …" and m[-1]["message_apres"].startswith("Merci. Qu")); robot("reponse", {"message": "Bonjour, que puis-je faire ?"})
        g.fill("#recu", "Les couleurs"); g.click("text=Répondre avec l'IA"); g.wait_for_selector("text=Claude écrit votre message"); robot("reponse", {"message": "D'accord, les couleurs. Lesquelles ?"}); g.wait_for_selector("text=Le message est prêt")
        g.evaluate("Object.defineProperty(document, 'hidden', {value: false, configurable: true}); dispatchEvent(new Event('visibilitychange'))"); verifie("retour : barre du bas en bas", g.evaluate("Math.abs(document.querySelector('.entete').getBoundingClientRect().bottom - innerHeight) < 2"))
        g.click("text=Personne recontactée"); g.wait_for_selector("text=Recontact enregistré"); verifie("message parti : place au suivant", g.input_value("#message") == ""); g.goto(CRM + "/#/chercher")
        # Moteur en panne : la demande arrive, sur les deux pages.
        g.route("**/api/web", lambda r: r.fulfill(status=429, json={"erreur": "Le moteur refuse."}))
        g.route("**/api/claude", lambda r: r.continue_(post_data=json.dumps({**r.request.post_data_json, "ville": "Essai", "fiches": [f(8)] if r.request.post_data_json.get("fiches") else []})) if r.request.method == "POST" else r.continue_())
        avant = len(recus); g.click(".lancer button"); g.wait_for_selector("text=Claude peut-il chercher à la place ?"); photo("c1-demande")
        verifie("en panne : Claude n'est pas lancé sans accord", len(recus) == avant and large())
        g.click("nav a[href='#/']"); g.wait_for_selector("text=Claude peut-il chercher à la place ?"); verifie("la demande est aussi sur l'accueil", True)
        g.click("text=Oui, passer par Claude"); g.wait_for_selector("text=Vous pouvez fermer cette page"); photo("c2-encours"); verifie("accord donné : Claude lancé une fois", len(recus) == avant + 1 and large())
        robot("verdict", {"siret": SIRETS[8], "verdict": "non", "raison": "Son site est correct et moderne."}); robot("fin", {})
        g.goto(CRM + "/#/chercher"); g.reload(); g.wait_for_selector("text=Claude a fini"); g.click("text=et pourquoi"); photo("c3-bilan"); verifie("raison affichée", g.locator("text=Son site est correct et moderne.").is_visible())
        verifie("aucune erreur", not err); err and print(err); nav.close()
finally: nettoie()
print("Échecs :", echecs); sys.exit(bool(echecs))
