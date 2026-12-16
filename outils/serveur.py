#!/usr/bin/env python3
"""Serveur local qui imite Cloudflare Pages pour tester le site.

Lancer :  python3 outils/serveur.py   puis ouvrir http://localhost:8000
- sert le dossier public/ ;
- /mentions-legales sert mentions-legales.html (adresses sans .html, comme Cloudflare) ;
- applique les en-têtes du bloc « /* » de public/_headers (dont la CSP) ;
- renvoie 404.html pour une page inconnue.
"""
import http.server
import socketserver
from pathlib import Path

PUBLIC = Path(__file__).resolve().parent.parent / "public"
PORT = 8000


def lire_entetes():
    entetes, dans_bloc = [], False
    for ligne in (PUBLIC / "_headers").read_text(encoding="utf-8").splitlines():
        if not ligne.strip() or ligne.startswith("#"):
            continue
        if not ligne.startswith(" "):
            dans_bloc = ligne.strip() == "/*"
            continue
        if dans_bloc and ":" in ligne:
            nom, valeur = ligne.strip().split(":", 1)
            if nom != "Strict-Transport-Security":
                entetes.append((nom, valeur.strip().replace(" upgrade-insecure-requests", "").rstrip(";")))
    return entetes


class Gestionnaire(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PUBLIC), **kwargs)

    def end_headers(self):
        for nom, valeur in lire_entetes():
            self.send_header(nom, valeur)
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_head(self):
        chemin = self.path.split("?", 1)[0].split("#", 1)[0]
        if chemin != "/" and not Path(chemin).suffix and (PUBLIC / (chemin.lstrip("/") + ".html")).is_file():
            self.path = chemin + ".html"
        elif chemin.startswith("/_") or not (PUBLIC / chemin.lstrip("/")).exists():
            self.path = "/404.html"
            f = super().send_head()
            return f
        return super().send_head()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", PORT), Gestionnaire) as serveur:
        print(f"Site local : http://localhost:{PORT}  (Ctrl+C pour arrêter)")
        serveur.serve_forever()
