/* Vérifie le jeton que Cloudflare Access ajoute à chaque requête, une fois le code reçu par email validé.
   Sans réglage complet, l'accès est refusé. */
const octets = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const json = (t) => JSON.parse(new TextDecoder().decode(octets(t)));
let cles = { equipe: "", liste: [], le: 0 };

async function cle(equipe, kid, maintenant) {
  const trouver = () => cles.equipe === equipe && cles.liste.find((k) => k.kid === kid);
  // Clés relues chaque heure, ou plus tôt si l'une manque (Cloudflare les renouvelle), au plus une fois par minute.
  const age = maintenant - cles.le;
  if (cles.equipe !== equipe || age > 3600e3 || (!trouver() && age > 60e3)) {
    const r = await fetch(`https://${equipe}/cdn-cgi/access/certs`);
    if (!r.ok) throw new Error("Clés Access illisibles");
    cles = { equipe, liste: (await r.json()).keys, le: maintenant };
  }
  return trouver();
}

export async function autorise(requete, env, maintenant = Date.now()) {
  if (env.ACCES_LOCAL === "oui") return true; // seulement dans .dev.vars, sur l'ordinateur
  const { ACCES_EQUIPE: equipe, ACCES_AUD: aud, ACCES_EMAIL: email } = env;
  const jeton = requete.headers.get("Cf-Access-Jwt-Assertion");
  if (!equipe || !aud || !email || !jeton) return false;
  try {
    const [tete, corps, signature] = jeton.split(".");
    const { alg, kid } = json(tete);
    if (alg !== "RS256") return false;
    const jwk = await cle(equipe, kid, maintenant);
    if (!jwk) return false;
    const algo = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
    const publique = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e }, algo, false, ["verify"]);
    if (!(await crypto.subtle.verify(algo, publique, octets(signature), new TextEncoder().encode(`${tete}.${corps}`)))) return false;
    const c = json(corps);
    return c.iss === `https://${equipe}` && [].concat(c.aud).includes(aud) && c.exp * 1000 > maintenant
      && String(c.email).toLowerCase() === email.toLowerCase();
  } catch (e) {
    console.error("Accès refusé :", e.message);
    return false;
  }
}
