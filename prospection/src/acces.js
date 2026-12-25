/* Connexion par mot de passe (secret MOT_DE_PASSE), gardée 30 jours dans un cookie signé.
   Sans mot de passe réglé, ou s'il est trop court, l'accès est refusé.
   shortcut: pas de déconnexion à distance par appareil, changer MOT_DE_PASSE déconnecte tout le monde. */
const JOURS = 30, COOKIE = "__Host-session";
const texte = new TextEncoder();
const cle = (secret) => crypto.subtle.importKey("raw", texte.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
const hexa = (o) => [...new Uint8Array(o)].map((x) => x.toString(16).padStart(2, "0")).join("");
const octets = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));
const regle = (env) => (env.MOT_DE_PASSE || "").length >= 16;

export async function autorise(requete, env, maintenant = Date.now()) {
  if (env.ACCES_LOCAL === "oui") return true; // seulement dans .dev.vars, sur l'ordinateur
  if (!regle(env)) return false;
  const [, fin, signature] = (requete.headers.get("Cookie") || "").match(/(?:^|; )__Host-session=(\d{13})\.([0-9a-f]{64})(?:;|$)/) || [];
  if (!fin || Number(fin) <= maintenant) return false;
  return crypto.subtle.verify("HMAC", await cle(env.MOT_DE_PASSE), octets(signature), texte.encode("session." + fin));
}

const page = (statut, message) => new Response(`<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Connexion</title>
<meta name="theme-color" content="#2B2420">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<main class="connexion">
<h1>Prospection</h1>
<form method="post" action="/connexion">
<input type="text" name="identifiant" value="prospection" autocomplete="username" readonly hidden>
<label for="mdp">Mot de passe</label>
<input type="password" id="mdp" name="mdp" autocomplete="current-password" required autofocus${message ? ' aria-invalid="true" aria-describedby="e-mdp"' : ""}>
<p class="erreur" id="e-mdp" role="alert">${message}</p>
<button class="bouton plein">Se connecter</button>
</form>
</main>
</body>
</html>`, { status: statut, headers: { "Content-Type": "text/html; charset=utf-8" } });

export async function connexion(requete, env, maintenant = Date.now()) {
  const { origin, pathname } = new URL(requete.url);
  if (pathname !== "/connexion" || requete.method !== "POST") return page(401, "");
  if (requete.headers.get("Origin") !== origin) return page(403, "Origine refusée.");
  if (!regle(env)) return page(503, "Le mot de passe n'est pas encore réglé.");
  const { success } = await env.ESSAIS.limit({ key: requete.headers.get("CF-Connecting-IP") || "" });
  if (!success) return page(429, "Trop d'essais. Attendez une minute.");
  const saisi = String((await requete.formData().catch(() => null))?.get("mdp") || "").trim();
  // Comparaison par signature : sa durée ne révèle rien sur le mot de passe.
  const juste = saisi && await crypto.subtle.verify("HMAC", await cle(env.MOT_DE_PASSE), await crypto.subtle.sign("HMAC", await cle(saisi), texte.encode("essai")), texte.encode("essai"));
  if (!juste) return page(401, "Mot de passe incorrect.");
  const fin = maintenant + JOURS * 86400e3;
  const signature = hexa(await crypto.subtle.sign("HMAC", await cle(env.MOT_DE_PASSE), texte.encode("session." + fin)));
  return new Response(null, { status: 303, headers: { Location: "/", "Set-Cookie": `${COOKIE}=${fin}.${signature}; Path=/; Max-Age=${JOURS * 86400}; Secure; HttpOnly; SameSite=Lax` } });
}
