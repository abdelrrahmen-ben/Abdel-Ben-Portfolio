/* Recherche dans le registre officiel des entreprises (recherche-entreprises.api.gouv.fr, gratuit, sans clé).
   Appelé depuis le navigateur : depuis Cloudflare, la limite est partagée avec d'autres sites et la moitié des demandes échouent.
   Il ne donne ni téléphone ni site internet : l'absence de site reste à vérifier à la main. */
const PETITS = new Set(["de", "du", "des", "la", "le", "les", "et", "en", "a", "au", "aux", "sur", "sous", "lès", "l", "d"]);
const FORMES = new Set(["sarl", "sasu", "eurl", "eirl"]);
const COURTS = new Set(["eau", "gaz", "air", "rue", "bis", "ter", "est", "sud", "pro"]);

// « MLS PLOMBERIE DE L'EST » → « MLS Plomberie de l'Est ». Avec sigles, les mots de trois lettres au plus restent en capitales.
export const casse = (t, sigles) => t.replace(/[\p{L}\d]+/gu, (mot, i) => {
  const m = mot.toLowerCase(), suivant = t[i + mot.length];
  if (/\d/.test(mot)) return mot;
  if (mot.length === 1 && !(/[ld]/.test(m) && /['’]/.test(suivant || "")) && m !== "a") return mot.toUpperCase();
  if (i > 0 && PETITS.has(m)) return m;
  if (sigles && !PETITS.has(m) && !COURTS.has(m) && (mot.length <= 3 || FORMES.has(m) || !/[aeiouyàâéèêëîïôûü]/.test(m))) return mot.toUpperCase();
  return m[0].toUpperCase() + m.slice(1);
});

/* Une entreprise du registre → une fiche, ou null si elle est fermée, ou si elle refuse la diffusion ou la prospection. */
export function fiche(r) {
  if (r.etat_administratif !== "A" || r.statut_diffusion !== "O" || r.opposition_diffusion_commerciale) return null;
  const e = (r.matching_etablissements || []).find((x) => x.etat_administratif === "A" && x.statut_diffusion_etablissement === "O" && x.activite_principale === "43.22A");
  if (!e || !e.libelle_commune) return null;
  const nom = e.liste_enseignes?.[0] || e.nom_commercial || r.nom_complet.replace(/ \(.*\)$/, "");
  return {
    siret: e.siret, entreprise: casse(nom, true).slice(0, 120), ville: casse(e.libelle_commune).slice(0, 80), cp: e.code_postal || "",
    adresse: casse((e.adresse || "").replace(/ \d{5} .*$/, "")).slice(0, 160),
  };
}

async function lire(url) {
  for (let essai = 0; ; essai++) {
    const r = await fetch(url, { signal: AbortSignal.timeout(10000) }).catch(() => null);
    if (r?.ok) return r.json();
    if (r?.status !== 429 || essai) throw new Error("Le registre des entreprises ne répond pas. Réessayez dans une minute.");
    await new Promise((f) => setTimeout(f, 1200)); // limite de 7 demandes par seconde
  }
}

/* { centre, autres, fiches, suite } autour d'une ville, 25 entreprises lues par page. Erreur si la ville est inconnue. */
export async function chercher({ ville, code, rayon, page }) {
  if (!code && ville.trim().length < 2) throw new Error("Indiquez une ville ou un code postal.");
  const q = new URLSearchParams({ fields: "nom,code,centre,departement,population", boost: "population", limit: "4" });
  const cp = ville.match(/\b\d{5}\b/)?.[0], nom = ville.replace(/\b\d{5}\b/, "").trim(); // « Metz 57000 » marche aussi
  if (code) q.set("code", code);
  else { if (nom) q.set("nom", nom); if (cp) q.set("codePostal", cp); }
  const communes = (await lire("https://geo.api.gouv.fr/communes?" + q)).filter((c) => c.centre)
    .sort((a, b) => (nom ? 0 : (b.population || 0) - (a.population || 0))) // un code postal seul couvre plusieurs communes
    .map((c) => ({ code: c.code, nom: `${c.nom} (${c.departement.nom})`, centre: c.centre.coordinates }));
  if (!communes.length) throw new Error("Ville introuvable. Vérifiez l'orthographe, ou essayez le code postal.");
  const [centre, ...autres] = communes, [long, lat] = centre.centre;
  const d = await lire("https://recherche-entreprises.api.gouv.fr/near_point?" + new URLSearchParams({ lat, long, radius: rayon, activite_principale: "43.22A", per_page: 25, page }));
  return { centre, autres, fiches: d.results.map(fiche).filter(Boolean), suite: page < Math.min(d.total_pages, 400) };
}
