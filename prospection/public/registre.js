/* Recherche de plombiers dans des sources publiques gratuites, sans clé :
   - la liste des artisans certifiés RGE (ADEME) : téléphone, email, site déclaré ;
   - le registre des entreprises : ouverte ou non, refus de prospection ;
   - le Bodacc : liquidations, redressements et radiations, que le registre signale souvent en retard.
   Appelé depuis le navigateur : depuis Cloudflare, la limite du registre est partagée et la moitié des demandes échouent. */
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

/* Une entreprise du registre → une fiche, ou null si elle est fermée, sans salarié, ou si elle refuse la diffusion ou la prospection. */
export function fiche(r) {
  if (r.etat_administratif !== "A" || r.statut_diffusion !== "O" || r.opposition_diffusion_commerciale) return null;
  const e = (r.matching_etablissements || []).find((x) => x.etat_administratif === "A" && x.statut_diffusion_etablissement === "O" && x.activite_principale === "43.22A" && x.caractere_employeur === "O");
  if (!e || !e.libelle_commune) return null;
  const nom = e.liste_enseignes?.[0] || e.nom_commercial || r.nom_complet.replace(/ \(.*\)$/, "");
  return {
    siret: e.siret, entreprise: casse(nom, true).slice(0, 120), ville: casse(e.libelle_commune).slice(0, 80), cp: e.code_postal || "",
    adresse: casse((e.adresse || "").replace(/ \d{5} .*$/, "")).slice(0, 160),
  };
}

const ANNUAIRES = /qualit-enr\.org|pagesjaunes\.fr|facebook\.com|instagram\.com/i; // ce n'est pas un site à elle
const MESSAGERIES = /@(gmail|googlemail|hotmail|outlook|live|msn|yahoo|ymail|orange|wanadoo|free|sfr|neuf|laposte|icloud|me|bbox|aol|numericable|club-internet|protonmail|gmx|cegetel|9online|aliceadsl|noos)\.[a-z.]+$/i;

// Une adresse à son propre nom de domaine annonce presque toujours un site.
export const emailPerso = (email) => !!email && !MESSAGERIES.test(email);

/* Une ligne de la liste RGE → une fiche, ou null si elle n'a pas de téléphone ou déclare déjà un site. */
export function certifiee(l) {
  const tel = (l.telephone || "").match(/(?:\+33|0)[\s.]*[1-9](?:[\s.-]*\d{2}){4}/)?.[0];
  if (!tel || !l.siret || !l.nom_entreprise || !l.commune || (l.site_internet && !ANNUAIRES.test(l.site_internet))) return null;
  const email = (l.email || "").trim(), valable = /^[^\s@<>"?&]+@[^\s@<>"?&]+\.[^\s@<>"?&]+$/.test(email);
  return {
    siret: l.siret, entreprise: casse(l.nom_entreprise, true).slice(0, 120), ville: casse(l.commune).slice(0, 80), cp: l.code_postal || "",
    adresse: casse(l.adresse || "").slice(0, 160), telephone: tel, email: valable ? email : "",
    portable: /^(\+33|0)[\s.]*[67]/.test(tel), siteProbable: valable && emailPerso(email),
  };
}

async function lire(url) {
  for (let essai = 0; ; essai++) {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (r?.ok) return r.json();
    if (r?.status !== 429 || essai === 3) throw new Error("Une source officielle ne répond pas. Réessayez dans une minute.");
    await new Promise((f) => setTimeout(f, 1200)); // limite de 7 demandes par seconde
  }
}
const REGISTRE = "https://recherche-entreprises.api.gouv.fr/";
const siren = (f) => f.siret.slice(0, 9);

/* Écarte les entreprises en procédure collective (liquidation, redressement) ou radiées, d'après les annonces du Bodacc. */
export function horsBodacc(fiches, annonces) { // annonces de la plus récente à la plus ancienne
  const arret = new Set(), relevees = new Set();
  for (const a of annonces) for (const n of a.registre || []) {
    const s = n.replace(/\s/g, "");
    if (a.familleavis === "radiation" && a.typeavis === "annulation") relevees.add(s);
    else if (a.familleavis === "collective" || !relevees.has(s)) arret.add(s);
  }
  return fiches.filter((f) => !arret.has(siren(f)));
}
async function saines(fiches) {
  const lots = [];
  for (let i = 0; i < fiches.length; i += 25) lots.push(fiches.slice(i, i + 25));
  return (await Promise.all(lots.map(async (lot) => {
    const { results } = await lire("https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records?" + new URLSearchParams({
      limit: 100, select: "registre,familleavis,typeavis,dateparution", order_by: "dateparution desc",
      where: `registre in (${lot.map((f) => `"${siren(f)}"`)}) and familleavis in ("collective","radiation")`,
    }));
    return horsBodacc(lot, results);
  }))).flat();
}

/* { centre, autres } : la ville demandée et celles qui portent le même nom. */
export async function localiser({ ville, code }) {
  if (!code && ville.trim().length < 2) throw new Error("Indiquez une ville ou un code postal.");
  const q = new URLSearchParams({ fields: "nom,code,centre,departement,population", boost: "population", limit: "4" });
  const cp = ville.match(/\b\d{5}\b/)?.[0], nom = ville.replace(/\b\d{5}\b/, "").trim(); // « Metz 57000 » marche aussi
  if (code) q.set("code", code);
  else { if (nom) q.set("nom", nom); if (cp) q.set("codePostal", cp); }
  const communes = (await lire("https://geo.api.gouv.fr/communes?" + q)).filter((c) => c.centre)
    .sort((a, b) => (nom ? 0 : (b.population || 0) - (a.population || 0))) // un code postal seul couvre plusieurs communes
    .map((c) => ({ code: c.code, nom: `${c.nom} (${c.departement.nom})`, centre: c.centre.coordinates }));
  if (!communes.length) throw new Error("Ville introuvable. Vérifiez l'orthographe, ou essayez le code postal.");
  const [centre, ...autres] = communes;
  return { centre, autres };
}

/* Plombiers certifiés, avec téléphone et sans site déclaré : tous d'un coup, portables d'abord, « site probable » à la fin. */
export async function certifies(centre, rayon) {
  const parSiren = new Map(), cps = new Set();
  let url = "https://data.ademe.fr/data-fair/api/v1/datasets/liste-des-entreprises-rge-2/lines?" + new URLSearchParams({
    size: 5000, geo_distance: `${centre.centre.join()},${rayon * 1000}`, select: "siret,nom_entreprise,adresse,code_postal,commune,telephone,email,site_internet,domaine" });
  while (url) {
    const d = await lire(url);
    for (const l of d.results) {
      if (!/chauff|chaudi|pompe|eau/i.test(l.domaine || "")) continue;
      const f = certifiee(l), s = (l.siret || "").slice(0, 9);
      if (!f) parSiren.set(s, null); // un site déclaré sur une seule certification suffit à l'écarter
      else if (!parSiren.has(s)) parSiren.set(s, f);
      if (f) cps.add(f.cp);
    }
    url = d.next?.startsWith("https://data.ademe.fr/") ? d.next : "";
  }
  const permis = new Set(), codes = [...cps].filter((c) => /^\d{5}$/.test(c));
  for (let i = 0; i < codes.length; i += 40)
    for (let page = 1, total = 1; page <= total; page++) {
      const d = await lire(REGISTRE + "search?" + new URLSearchParams({ est_rge: true, activite_principale: "43.22A,43.22B", etat_administratif: "A", code_postal: codes.slice(i, i + 40), per_page: 25, page, minimal: true }));
      total = d.total_pages;
      for (const r of d.results) if (r.statut_diffusion === "O" && !r.opposition_diffusion_commerciale) permis.add(r.siren);
    }
  const ordre = (f) => f.siteProbable * 2 + !f.portable;
  return (await saines([...parSiren].filter(([s, f]) => f && permis.has(s)).map(([, f]) => f))).sort((a, b) => ordre(a) - ordre(b));
}

/* Autres plombiers du registre, avec au moins un salarié : { fiches, suite }, 25 entreprises lues par page. */
export async function inscrits(centre, rayon, page) {
  const [long, lat] = centre.centre;
  const d = await lire(REGISTRE + "near_point?" + new URLSearchParams({ lat, long, radius: rayon, activite_principale: "43.22A", per_page: 25, page }));
  return { fiches: await saines(d.results.map(fiche).filter(Boolean)), suite: page < Math.min(d.total_pages, 400) };
}
