#!/usr/bin/env python3
"""Crée public/images/partage.jpg (1200 × 630), l'image affichée quand on partage le lien du site.

Lancer :  python3 outils/image_partage.py   (nécessite Playwright + Chromium)
JPEG plutôt que webp : certaines applications (réseaux sociaux, messageries) n'affichent pas le webp en aperçu.
"""
import asyncio
import base64
from pathlib import Path

from playwright.async_api import async_playwright

PUBLIC = Path(__file__).resolve().parent.parent / "public"


def police(nom):
    return base64.b64encode((PUBLIC / "polices" / nom).read_bytes()).decode()


HTML = f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><style>
@font-face{{font-family:A;src:url(data:font/woff2;base64,{police('archivo-latin.woff2')}) format('woff2');font-weight:500 700}}
@font-face{{font-family:S;src:url(data:font/woff2;base64,{police('source-serif-4-latin.woff2')}) format('woff2');font-weight:400 600}}
body{{margin:0;width:1200px;height:630px;background:#F6F1E7;color:#2B2622;font-family:S,serif}}
.cadre{{box-sizing:border-box;height:630px;padding:72px 80px;display:flex;flex-direction:column;border-bottom:16px solid #A4442A}}
.logo{{display:block;height:64px;width:auto;align-self:flex-start}}
h1{{font:700 64px/1.1 A,sans-serif;letter-spacing:-0.02em;margin:56px 0 0;max-width:960px}}
p{{font-size:28px;color:#5E544A;margin:auto 0 0}}
</style></head><body><div class="cadre"><img class="logo" alt="" src="data:image/svg+xml;base64,{base64.b64encode((PUBLIC / "images" / "logo-abdel-ben.svg").read_bytes()).decode()}">
<h1>Un site vitrine professionnel pour votre entreprise, livré sous une semaine ouvrée</h1>
<p>Sites vitrines pour les professionnels, partout en France · abdelben.fr</p></div></body></html>"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 1200, "height": 630})
        await pg.set_content(HTML)
        await pg.evaluate("document.fonts.ready")
        (PUBLIC / "images").mkdir(exist_ok=True)
        await pg.screenshot(path=str(PUBLIC / "images" / "partage.jpg"), type="jpeg", quality=85)
        await b.close()
    print("Image créée : public/images/partage.jpg")


asyncio.run(main())
