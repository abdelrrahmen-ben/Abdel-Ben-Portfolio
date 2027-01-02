/* Outil privé de prospection.
   - Par défaut : l'interface et l'API, réservées au propriétaire (mot de passe).
   - Demo : ce que la démo plomberie peut demander, et rien d'autre. Elle n'a pas accès à la base. */
import { WorkerEntrypoint, env as reglagesServeur } from "cloudflare:workers";
import { autorise, connexion } from "./acces.js";
import { ACTIVITES, AVANT_ENVOI, REGLAGES, SERVICES, SOURCES, STATUTS, celluleCsv, jourParis, jourPlus, norme, parHote, verifier } from "./regles.js";
import { claudeActif, demanderReponse, derniereReponse, lancer, passage, robot, suivi } from "./claude.js";
import { EN_ATTENTE, REPONSES, aFaire, aPreparer, ecrire, essaiEmail, etape, modeleVu, moisAvant, parEmail } from "../public/message.js";

const PUBLICS = /^\/(style\.css|apple-touch-icon\.png|polices\/[\w.-]+)$/; // utiles à la page de connexion, sans aucune donnée
const DEMO = reglagesServeur.ADRESSE_DEMO || "https://plomberie.abdelben.fr"; // autre adresse seulement dans .dev.vars
const ENTETES = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self' https://recherche-entreprises.api.gouv.fr https://geo.api.gouv.fr https://data.ademe.fr https://bodacc-datadila.opendatasoft.com https://cloudflare-dns.com; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "X-Robots-Tag": "noindex",
  "Strict-Transport-Security": "max-age=63072000",
};
const reponse = (statut, corps) => Response.json(corps, { status: statut });
const erreur = (statut, message, plus) => reponse(statut, { erreur: message, ...plus });
const ADRESSE = "https://crm.abdelben.fr", MENAGE = "15 3 * * *"; // le ménage de la nuit, voir wrangler.jsonc
const DELAI_COUPURE = 4; // jours entre le dernier message et la coupure du lien
const maintenant = () => new Date().toISOString();
const code = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");

const FICHE = `SELECT p.*,
  (SELECT COUNT(*) FROM evenements WHERE prospect_id = p.id AND type = 'visite') AS visites,
  (SELECT MAX(le) FROM evenements WHERE prospect_id = p.id AND type = 'visite') AS derniere_visite,
  (SELECT COUNT(*) FROM evenements WHERE prospect_id = p.id AND type = 'ouverture') AS ouvertures,
  (SELECT MAX(le) FROM evenements WHERE prospect_id = p.id AND type IN ('message', 'relance')) AS dernier_message,
  (SELECT MAX(le) FROM evenements WHERE prospect_id = p.id AND type IN ('message', 'relance') AND detail = 'email') AS email_le
  FROM prospects p`;
const presenter = ({ nom_norme, ville_norme, demo_code, services, ...p }) => ({
  ...p, lien: `${DEMO}/?prospect=${demo_code}`, services: services ? services.split(",") : Object.keys(SERVICES),
});
const lire = (base, id) => base.prepare(`${FICHE} WHERE p.id = ?`).bind(id).first();
const evenement = (base, id, type, detail = "") =>
  base.prepare("INSERT INTO evenements (prospect_id, type, detail, le) VALUES (?, ?, ?, ?)").bind(id, type, detail, maintenant());

async function reglages(base) {
  const { results } = await base.prepare("SELECT cle, valeur FROM reglages WHERE cle <> 'code_chiffres'").all();
  return { ...REGLAGES, ...Object.fromEntries(results.map((r) => [r.cle, r.valeur])) };
}

// shortcut: une empreinte de téléphone peut être retrouvée par essais, ajouter une clé secrète si la base est partagée un jour.
async function empreintes({ telephone, email, google_place_id, siret }) {
  const valeurs = [telephone, email, google_place_id, siret].filter(Boolean);
  return Promise.all(valeurs.map(async (v) =>
    [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)))].map((o) => o.toString(16).padStart(2, "0")).join("")));
}
const empreinte = async (v) => (await empreintes({ siret: v }))[0];
async function oppose(base, fiche) {
  const e = await empreintes(fiche);
  if (!e.length) return false;
  return !!(await base.prepare(`SELECT 1 FROM oppositions WHERE empreinte IN (${e.map(() => "?")})`).bind(...e).first());
}

// Même téléphone, email, fiche Google ou numéro au registre : doublon certain. Même nom dans la même ville : probable, on peut forcer.
async function doublon(base, f, sauf = "") {
  const certain = await base.prepare(`SELECT id, entreprise, ville FROM prospects WHERE id <> ?1
    AND ((?2 <> '' AND telephone = ?2) OR (?3 <> '' AND email = ?3) OR (?4 <> '' AND google_place_id = ?4) OR (?5 <> '' AND siret = ?5))`)
    .bind(sauf, f.telephone || "", f.email || "", f.google_place_id || "", f.siret || "").first();
  if (certain) return { ...certain, certain: true };
  const probable = await base.prepare("SELECT id, entreprise, ville FROM prospects WHERE id <> ? AND nom_norme = ? AND ville_norme = ?")
    .bind(sauf, f.nom_norme, f.ville_norme).first();
  return probable && { ...probable, certain: false };
}

async function envoyesAujourdhui(base) {
  const { results } = await base.prepare("SELECT message_envoye_le AS le FROM prospects WHERE message_envoye_le > ?")
    .bind(new Date(Date.now() - 26 * 3600e3).toISOString()).all();
  const jour = jourParis(Date.now());
  return results.filter((r) => jourParis(r.le) === jour).length;
}

async function creer(base, d) {
  const { champs, erreurs } = verifier(d, true);
  if (Object.keys(erreurs).length) return erreur(400, "Vérifiez les champs signalés.", { champs: erreurs });
  if (await oppose(base, champs)) return erreur(409, "Cette personne a demandé à ne plus être contactée.");
  const double = await doublon(base, champs);
  if (double && (double.certain || !d.forcer)) return erreur(409, `Déjà dans vos prospects : ${double.entreprise} (${double.ville}).`, { doublon: double });
  const le = maintenant();
  const fiche = { ...champs, id: crypto.randomUUID(), statut: champs.siret && !champs.site_verifie ? "a_verifier" : "demo_generee", demo_code: code(), cree_le: le, modifie_le: le };
  const cles = Object.keys(fiche); // noms de colonnes fixés par verifier(), jamais par la requête
  await base.prepare(`INSERT INTO prospects (${cles}) VALUES (${cles.map(() => "?")})`).bind(...Object.values(fiche)).run();
  return reponse(201, presenter(await lire(base, fiche.id)));
}

async function modifier(base, p, d) {
  const { champs, erreurs } = verifier(d, false);
  if (Object.keys(erreurs).length) return erreur(400, "Vérifiez les champs signalés.", { champs: erreurs });
  if (!Object.keys(champs).length) return erreur(400, "Rien à modifier.");
  const apres = { ...p, ...champs };
  const arret = champs.statut === "ne_plus" && p.statut !== "ne_plus";
  const reprise = p.statut === "ne_plus" && champs.statut && champs.statut !== "ne_plus";
  if (reprise && !d.lever_opposition) return erreur(409, "Cette personne a demandé à ne plus être contactée.", { opposition: true });
  if (p.statut !== "ne_plus" && (await oppose(base, apres))) return erreur(409, "Ces coordonnées sont dans la liste « Ne plus contacter ».");
  if (["telephone", "email", "google_place_id", "entreprise", "ville"].some((c) => champs[c] !== undefined && champs[c] !== p[c])) {
    const double = await doublon(base, apres, p.id);
    if (double && (double.certain || !d.forcer)) return erreur(409, `Déjà dans vos prospects : ${double.entreprise} (${double.ville}).`, { doublon: double });
  }
  if (champs.statut === "message_envoye" && !p.message_envoye_le) return erreur(409, "Utilisez le bouton « C'est envoyé » : il prévoit aussi la relance.");
  if (arret) champs.demo_active = 0;
  if (champs.site_verifie && p.statut === "a_verifier" && !champs.statut) champs.statut = "demo_generee";
  // Une réponse, un refus ou une vente arrête les relances. Une date choisie à la main est gardée.
  const statut = champs.statut || p.statut;
  if (["ne_plus", "perdu", "gagne"].includes(statut)) champs.relance_le = null;
  else if (champs.statut && champs.statut !== p.statut && champs.relance_le === undefined) {
    if (!EN_ATTENTE.includes(statut)) champs.relance_le = null;
    else if (!p.relance_le && p.message_envoye_le) champs.relance_le = jourPlus(jourParis(Date.now()), Number((await reglages(base)).relance_jours));
  }
  champs.modifie_le = maintenant();
  const cles = Object.keys(champs);
  const ordres = [base.prepare(`UPDATE prospects SET ${cles.map((c) => `${c} = ?`)} WHERE id = ?`).bind(...Object.values(champs), p.id)];
  if (statut !== p.statut) ordres.push(evenement(base, p.id, "statut", statut));
  if (apres.statut === "ne_plus")
    for (const e of await empreintes(apres)) ordres.push(base.prepare("INSERT OR IGNORE INTO oppositions VALUES (?, ?)").bind(e, champs.modifie_le));
  if (reprise)
    for (const e of await empreintes(p)) ordres.push(base.prepare("DELETE FROM oppositions WHERE empreinte = ?").bind(e));
  await base.batch(ordres);
  return reponse(200, presenter(await lire(base, p.id)));
}

async function marquerEnvoye(base, p, d) {
  if (["ne_plus", "gagne"].includes(p.statut)) return erreur(409, "Ce prospect ne doit plus recevoir de message de prospection.");
  if (!["whatsapp", "sms", "email"].includes(d.canal)) return erreur(400, "Canal inconnu.");
  const r = await reglages(base), le = maintenant(), jour = jourParis(le), quoi = etape(p);
  const relances = p.relances + (quoi === "relance");
  const coupure = quoi === "relance" && d.dernier === true ? jourPlus(jour, DELAI_COUPURE) : p.coupure_le;
  const suivante = quoi !== "libre" && !coupure && relances < Number(r.relances_max) ? jourPlus(jour, Number(r.relance_jours)) : null;
  await base.batch([
    base.prepare("UPDATE prospects SET message_envoye_le = ?, statut = ?, relances = ?, relance_le = ?, coupure_le = ?, variante = ?, modifie_le = ? WHERE id = ?")
      .bind(p.message_envoye_le || le, AVANT_ENVOI.includes(p.statut) ? "message_envoye" : p.statut, relances, suivante, coupure, p.variante || (p.site ? "S" : d.variante === "B" ? "B" : "A"), le, p.id),
    evenement(base, p.id, quoi === "relance" ? "relance" : "message", d.canal),
  ]);
  return reponse(200, presenter(await lire(base, p.id)));
}

// Intéressé : le prospect est passé au moins une fois par un statut qui suit une réponse positive.
async function comparaison(base) {
  const suite = "('interesse', 'discussion', 'rendez_vous', 'devis', 'gagne')";
  const { results } = await base.prepare(`SELECT variante, COUNT(*) AS envoyes,
    SUM(EXISTS (SELECT 1 FROM evenements WHERE prospect_id = p.id AND type = 'visite')) AS vus,
    SUM(statut IN ${suite} OR EXISTS (SELECT 1 FROM evenements WHERE prospect_id = p.id AND type = 'statut' AND detail IN ${suite})) AS interets
    FROM prospects p WHERE variante <> '' GROUP BY variante ORDER BY variante`).all();
  return results;
}
/* Ce qui s'est passé depuis le début du mois dernier. Une personne ne compte qu'une réponse, à la date de la première.
   Réponse notée par erreur puis remise en attente : elle n'est plus comptée. */
async function faits(base) {
  const liste = (l) => `('${l.join("', '")}')`; // statuts fixés dans le code, jamais par la requête
  const { results } = await base.prepare(`SELECT 'messages' AS type, id, message_envoye_le AS le FROM prospects WHERE message_envoye_le >= ?1
    UNION ALL SELECT CASE type WHEN 'visite' THEN 'vus' ELSE 'relances' END, prospect_id, le FROM evenements WHERE type IN ('visite', 'relance') AND le >= ?1
    UNION ALL SELECT 'reponses', p.id, MIN(e.le) FROM evenements e JOIN prospects p ON p.id = e.prospect_id
      WHERE e.type = 'statut' AND e.detail IN ${liste(REPONSES)} AND p.message_envoye_le IS NOT NULL AND p.statut NOT IN ${liste(EN_ATTENTE)}
      GROUP BY p.id HAVING MIN(e.le) >= ?1`)
    .bind(new Date(Date.parse(moisAvant(jourParis(Date.now())) + "-01") - 864e5).toISOString()).all();
  return results;
}
async function historique(base, p) {
  const { results } = await base.prepare("SELECT type, detail, le FROM evenements WHERE prospect_id = ? AND type <> 'ouverture' ORDER BY le DESC, id DESC LIMIT 100").bind(p.id).all();
  return reponse(200, [...results, { type: "creation", detail: p.source, le: p.cree_le }]);
}

async function changerLien(base, p, d) {
  if (p.statut === "ne_plus") return erreur(409, "Cette personne a demandé à ne plus être contactée.");
  const ordres = {
    regenerer: ["UPDATE prospects SET demo_code = ?, demo_active = 1, coupure_le = NULL WHERE id = ?", code()],
    activer: ["UPDATE prospects SET demo_active = ?, coupure_le = NULL WHERE id = ?", 1],
    desactiver: ["UPDATE prospects SET demo_active = ?, coupure_le = NULL WHERE id = ?", 0],
  };
  if (!Object.hasOwn(ordres, d.action)) return erreur(400, "Action inconnue.");
  const [sql, valeur] = ordres[d.action];
  await base.prepare(sql).bind(valeur, p.id).run();
  return reponse(200, presenter(await lire(base, p.id)));
}

async function enregistrerReglages(base, d) {
  const champs = {}, valeurs = {};
  for (const [cle, min, max] of [["duree_mois", 1, 36], ["relance_jours", 1, 30], ["relances_max", 0, 3]]) {
    const n = Number(d[cle]);
    if (d[cle] === "" || !Number.isInteger(n) || n < min || n > max) champs[cle] = `Un nombre entre ${min} et ${max}.`;
    valeurs[cle] = String(n);
  }
  for (const cle of ["modele", "modele_site", "modele_b", "modele_relance"]) {
    const t = typeof d[cle] === "string" ? d[cle].trim() : "";
    if ((t || cle !== "modele_b") && (!/\{lien(_demo)?\}/.test(t) || t.length > 1500)) champs[cle] = "Le modèle doit contenir {lien_demo} et faire 1 500 caractères au plus.";
    valeurs[cle] = t;
  }
  if (Object.keys(champs).length) return erreur(400, "Vérifiez les champs signalés.", { champs });
  await base.batch(Object.entries(valeurs)
    .map(([c, v]) => base.prepare("INSERT INTO reglages VALUES (?, ?) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur").bind(c, v)));
  return reponse(200, await contexte(base));
}
const contexte = async (base) => ({
  jour: jourParis(Date.now()), coupure: jourPlus(jourParis(Date.now()), DELAI_COUPURE), reglages: await reglages(base), envoyes: await envoyesAujourdhui(base),
  statuts: STATUTS, services: SERVICES, activites: ACTIVITES, sources: SOURCES,
});

async function exporter(base) {
  const { results } = await base.prepare(`${FICHE} ORDER BY p.cree_le`).all();
  const lignes = results.map((r) => { const { id, nom_norme, ville_norme, demo_code, ...p } = r; return { ...p, statut: STATUTS[p.statut], lien: `${DEMO}/?prospect=${demo_code}` }; });
  const cles = Object.keys(lignes[0] || { entreprise: "" });
  const csv = [cles, ...lignes.map((l) => cles.map((c) => l[c]))].map((l) => l.map(celluleCsv).join(";")).join("\r\n");
  return new Response("\uFEFF" + csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="prospects-${jourParis(Date.now())}.csv"` } });
}

/* Parmi des entreprises du registre, lesquelles sont déjà ajoutées ou à ne plus contacter. */
async function etats(base, { fiches }) {
  if (!Array.isArray(fiches) || !fiches.length || fiches.length > 25 || fiches.some((f) => !/^\d{14}$/.test(f?.siret) || typeof f.entreprise !== "string" || typeof f.ville !== "string")) return erreur(400, "Demande illisible.");
  const noms = fiches.map((f) => `${norme(f.entreprise)}|${norme(f.ville)}`), liste = fiches.map(() => "?");
  const hachees = await Promise.all(fiches.map(async ({ siret }) => (await empreintes({ siret }))[0]));
  const [connus, refus, vus] = await base.batch([
    base.prepare(`SELECT siret, nom_norme || '|' || ville_norme AS nom FROM prospects WHERE siret IN (${liste}) OR nom_norme || '|' || ville_norme IN (${liste})`).bind(...fiches.map((f) => f.siret), ...noms),
    base.prepare(`SELECT empreinte FROM oppositions WHERE empreinte IN (${liste})`).bind(...hachees),
    base.prepare(`SELECT siret FROM candidats WHERE siret IN (${liste})`).bind(...fiches.map((f) => f.siret)), // déjà chez Claude, ou déjà refusé par lui
  ]);
  const deja = new Set([...connus.results.flatMap((c) => [c.siret, c.nom]), ...vus.results.map((c) => c.siret)]), non = new Set(refus.results.map((x) => x.empreinte));
  return reponse(200, fiches.map((f, i) => (non.has(hachees[i]) ? "refus" : deja.has(f.siret) || deja.has(noms[i]) ? "ajoute" : "")));
}

/* Transmet la page d'accueil d'un site au navigateur, en texte brut, pour vérifier à qui elle appartient.
   Avec et sans « www » : l'une des deux adresses n'affiche parfois que « Site en construction ». */
async function lirePage({ domaine }) {
  if (typeof domaine !== "string" || domaine.length > 100 || !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(domaine)) return erreur(400, "Adresse illisible.");
  let bloquee = false, lente = false;
  const pages = await Promise.all([`https://${domaine}/`, `https://www.${domaine}/`, `http://${domaine}/`].map(async (url) => {
    const x = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; verification-site)", Accept: "text/html" }, signal: AbortSignal.timeout(6000) })
      .catch((e) => { lente ||= e.name === "TimeoutError"; throw e; });
    if (x.ok) return (await x.text()).slice(0, 400000);
    bloquee ||= [401, 403, 429, 503].includes(x.status);
    await x.body?.cancel();
    return "";
  }).map((p) => p.catch(() => "")));
  const html = [...new Set(pages)].join("\n").trim();
  return new Response(html, { headers: { "Content-Type": "text/plain; charset=utf-8", "X-Page": html ? "lue" : bloquee ? "bloquee" : lente ? "lente" : "absente" } });
}

/* Recherche sur tout le web (moteur Tavily). Avec le secret CLE_RECHERCHE : 1 000 recherches gratuites par mois ; sans : accès d'essai, plus limité.
   Seuls partent le nom de l'entreprise et sa ville. */
async function chercherWeb(env, { requete }) {
  if (typeof requete !== "string" || !requete.trim() || requete.length > 250) return erreur(400, "Demande illisible.");
  const r = await fetch("https://api.tavily.com/search", {
    method: "POST", signal: AbortSignal.timeout(20000), body: JSON.stringify({ query: requete, max_results: 10, country: "france" }),
    headers: { "Content-Type": "application/json", ...(env.CLE_RECHERCHE ? { Authorization: `Bearer ${env.CLE_RECHERCHE}` } : { "X-Tavily-Access-Mode": "keyless" }) },
  }).catch(() => null);
  if (!r?.ok) {
    console.error("Recherche web", r?.status, (await r?.text().catch(() => ""))?.slice(0, 200));
    return [401, 429, 432, 433].includes(r?.status) ? erreur(429, "Le moteur de recherche web refuse d'autres vérifications pour l'instant.") : erreur(502, "Le moteur de recherche web ne répond pas.");
  }
  return reponse(200, parHote((await r.json()).results));
}

/* Chiffres du jour pour le raccourci iPhone, sans mot de passe mais avec un code à part. Jamais de nom ni de numéro.
   Seule l'empreinte du code est gardée ; en créer un nouveau coupe l'ancien. */
async function creerCode(base) {
  const secret = code();
  await base.prepare("INSERT INTO reglages VALUES ('code_chiffres', ?) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur").bind((await empreintes({ siret: secret }))[0]).run();
  return reponse(200, { code: secret });
}
async function chiffres(requete, base) {
  const texte = (statut, t) => new Response(t, { status: statut, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const secret = requete.headers.get("Code") || "";
  const connu = /^[\w-]{22}$/.test(secret) && await base.prepare("SELECT 1 FROM reglages WHERE cle = 'code_chiffres' AND valeur = ?").bind((await empreintes({ siret: secret }))[0]).first();
  if (requete.method !== "GET" || !connu) return texte(401, "Code refusé. Créez-en un nouveau dans Réglages.");
  const { results } = await base.prepare(`${FICHE} ORDER BY p.modifie_le DESC`).all();
  const f = aFaire(results, jourParis(Date.now()), jourParis, Number((await reglages(base)).relances_max));
  return texte(200, `Démos vues, à appeler : ${f.vus.length}\nÀ relancer : ${f.relances.length}\nPremiers messages à envoyer : ${f.envoyer.length}\nÀ vérifier : ${f.verifier.length}`);
}

/* Relances écrites par Claude. Il reçoit ce qu'il faut pour personnaliser, sans téléphone ni email ; il rend un texte à relire, rien ne part. */
async function groupes(base) {
  const r = await reglages(base), { results } = await base.prepare(FICHE).all();
  return { r, g: aFaire(results, jourParis(Date.now()), jourParis, Number(r.relances_max)) };
}
const sansContact = (t) => t.replace(/\S+@\S+|\+?\d(?:[ .-]?\d){8,}/g, "…");
/* Ce que le propriétaire a déjà dit à Claude de ses messages, toutes fiches confondues, sans le nom ni le lien des personnes : c'est ainsi qu'il progresse.
   shortcut: une remarque disparaît avec sa fiche, et seules les 30 dernières servent ; une table à part si cela manque. */
async function remarques(base) {
  const { results } = await base.prepare("SELECT e.consigne, e.brouillon, e.message, p.prenom, p.nom, p.entreprise FROM echanges e JOIN prospects p ON p.id = e.prospect_id WHERE e.consigne <> '' AND e.message <> '' ORDER BY e.id DESC LIMIT 30").all();
  return results.reverse().map((e) => {
    const anonyme = (t) => [e.entreprise, e.prenom, e.nom].filter(Boolean).reduce((s, n) => s.replaceAll(n, "…"), sansContact(t.replace(/https?:\S+/g, "…")));
    return { remarque: anonyme(e.consigne), message_avant: anonyme(e.brouillon), message_apres: anonyme(e.message) };
  });
}
async function relances(base, ids) {
  const { r, g } = await groupes(base), jour = jourParis(Date.now());
  const fiches = aPreparer(g).filter((p) => ids.includes(p.id)).map(presenter);
  return {
    a_relancer: aPreparer(g).length, remarques_d_abdel: await remarques(base),
    relances: fiches.map((p) => {
      const essai = essaiEmail(p, jour, jourParis, Number(r.relances_max));
      const modele = essai ? r.modele_email : p.derniere_visite ? r[modeleVu(p)] : r.modele_relance;
      return { id: p.id, prenom: p.prenom, entreprise: p.entreprise, ville: p.ville, activite: p.activite, site: p.site, notes: sansContact(p.notes), canal: essai || parEmail(p) ? "email" : "whatsapp", demo_ouverte: !!p.derniere_visite,
        relances_deja_faites: p.relances, jours_depuis: Math.round((Date.parse(jour) - Date.parse(jourParis(p.dernier_message))) / 864e5), lien: p.lien, exemple: ecrire(modele, p), deja_envoye_a_ne_pas_repeter: p.message_prepare };
    }),
  };
}
function refuser(texte, min, liens) {
  if (texte.length < min || texte.length > 900 || /[{}[\]<>]/.test(texte)) return `Message de ${min} à 900 caractères, sans accolade ni crochet.`;
  return /https?:|www\./i.test(liens.reduce((t, l) => t.replaceAll(l, ""), texte)) ? `Seuls liens permis : ${liens.join(" et ")}` : "";
}
async function ecrireRelance(base, id, message) {
  const p = await lire(base, id), texte = typeof message === "string" ? message.trim() : "";
  if (!p || etape(p) !== "relance") return erreur(409, "Cette personne ne doit plus être relancée.");
  const refus = refuser(texte, 30, [presenter(p).lien]);
  if (refus) return erreur(400, refus);
  await base.prepare("UPDATE prospects SET message_prepare = ?, prepare_le = ? WHERE id = ?").bind(texte, maintenant(), id).run();
  return reponse(200, { ok: true });
}

/* « Répondre avec l'IA » : ce que Claude reçoit pour une personne, sans téléphone ni email, et le texte qu'il rend. */
const VITRINE = "https://abdelben.fr";
async function aRepondre(base, e) {
  const p = await lire(base, e.prospect_id), r = await reglages(base), f = presenter(p);
  const { results } = await base.prepare("SELECT recu, consigne, message, le FROM echanges WHERE prospect_id = ? AND id < ? AND message <> '' ORDER BY id DESC LIMIT 10").bind(p.id, e.id).all();
  return {
    il_a_ecrit: sansContact(e.recu), modification_demandee_par_abdel: e.consigne, message_a_modifier: e.brouillon, remarques_d_abdel: await remarques(base),
    echanges_precedents: results.reverse().map((x) => ({ le: x.le, il_a_ecrit: sansContact(x.recu), modification: x.consigne, message_prepare: x.message })),
    premier_message: ecrire(p.variante === "S" ? r.modele_site : p.variante === "B" && r.modele_b || r.modele, f), premier_message_envoye: !!p.message_envoye_le, relances_faites: p.relances,
    prenom: p.prenom, entreprise: p.entreprise, ville: p.ville, activite: p.activite, site_actuel: p.site, notes: sansContact(p.notes), statut: STATUTS[p.statut],
    demo_ouverte: !!p.derniere_visite, lien_demo: p.demo_active ? f.lien : "", vitrine: VITRINE,
  };
}
async function ecrireReponse(base, e, d) {
  const p = await lire(base, e.prospect_id), message = typeof d.message === "string" ? d.message.trim() : "";
  if (["ne_plus", "gagne"].includes(p.statut)) return erreur(409, "Cette personne ne doit plus recevoir de message.");
  const refus = refuser(message, 10, [presenter(p).lien, VITRINE]);
  if (refus) return erreur(400, refus);
  const conseil = typeof d.conseil === "string" ? d.conseil.replace(/\s+/g, " ").trim().slice(0, 300) : "";
  await base.prepare("UPDATE echanges SET message = ?, conseil = ?, cle = '' WHERE id = ?").bind(message, conseil, e.id).run();
  return reponse(200, { ok: true });
}
async function repondre(base, env, p, d, outils) {
  if (["ne_plus", "gagne"].includes(p.statut)) return erreur(409, "Ce prospect ne doit plus recevoir de message de prospection.");
  const refus = await demanderReponse(base, env, p, d, outils);
  if (refus) return refus;
  // Il a répondu : les relances s'arrêtent.
  if (d.recu && etape(p) === "relance") await modifier(base, p, { statut: "discussion" });
  return reponse(200, await derniereReponse(base, p));
}

async function api(requete, env, chemin) {
  const base = env.BASE, m = requete.method;
  let d = {};
  if (m !== "GET") {
    // Refuse les ordres envoyés depuis un autre site ouvert dans le même navigateur.
    if (requete.headers.get("Origin") !== new URL(requete.url).origin) return erreur(403, "Origine refusée.");
    if (m !== "DELETE") {
      const brut = await requete.text();
      if (brut.length > 20000) return erreur(413, "Texte trop long.");
      try { d = JSON.parse(brut); } catch { return erreur(400, "Demande illisible."); }
      if (!d || typeof d !== "object" || Array.isArray(d)) return erreur(400, "Demande illisible.");
    }
  }
  if (chemin === "contexte" && m === "GET") return reponse(200, { ...(await contexte(base)), claude: claudeActif(env) });
  if (chemin === "contexte" && m === "PUT") return enregistrerReglages(base, d);
  if (chemin === "etats" && m === "POST") return etats(base, d);
  if (chemin === "code" && m === "POST") return creerCode(base);
  if (chemin === "page" && m === "POST") return lirePage(d);
  if (chemin === "claude" && m === "GET") return reponse(200, await suivi(base, env));
  if (chemin === "claude" && m === "POST") return lancer(base, env, d, { code, empreinte, origine: new URL(requete.url).origin });
  if (chemin === "web" && m === "POST") return chercherWeb(env, d);
  if (chemin === "comparaison" && m === "GET") return reponse(200, await comparaison(base));
  if (chemin === "faits" && m === "GET") return reponse(200, await faits(base));
  if (chemin === "export" && m === "GET") return exporter(base);
  if (chemin === "prospects" && m === "GET") {
    const { results } = await base.prepare(`${FICHE} ORDER BY p.modifie_le DESC`).all();
    return reponse(200, results.map(presenter));
  }
  if (chemin === "prospects" && m === "POST") return creer(base, d);
  const [, id, action] = chemin.match(/^prospects\/([0-9a-f-]{36})(?:\/(envoye|lien|historique|reponse))?$/) || [];
  if (!id) return erreur(404, "Adresse inconnue.");
  const p = await lire(base, id);
  if (!p) return erreur(404, "Ce prospect n'existe plus.");
  if (action === "envoye" && m === "POST") return marquerEnvoye(base, p, d);
  if (action === "lien" && m === "POST") return changerLien(base, p, d);
  if (action === "historique" && m === "GET") return historique(base, p);
  if (action === "reponse" && m === "GET") return reponse(200, await derniereReponse(base, p));
  if (action === "reponse" && m === "POST") return repondre(base, env, p, d, { code, empreinte, origine: new URL(requete.url).origin });
  if (action) return erreur(405, "Action impossible.");
  if (m === "GET") return reponse(200, presenter(p));
  if (m === "PATCH") return modifier(base, p, d);
  if (m === "DELETE") {
    await base.prepare("DELETE FROM prospects WHERE id = ?").bind(id).run();
    return reponse(200, { ok: true });
  }
  return erreur(405, "Action impossible.");
}

export default {
  async fetch(requete, env) {
    const { pathname } = new URL(requete.url);
    let r;
    if (PUBLICS.test(pathname)) r = await env.ASSETS.fetch(requete);
    else if (pathname === "/chiffres") r = await chiffres(requete, env.BASE);
    else if (pathname.startsWith("/robot/")) r = await robot(requete, env.BASE, pathname.slice(7), { empreinte, creer: (d) => creer(env.BASE, d), relances: (ids) => relances(env.BASE, ids), ecrireRelance: (id, m) => ecrireRelance(env.BASE, id, m), aRepondre: (e) => aRepondre(env.BASE, e), ecrireReponse: (e, d) => ecrireReponse(env.BASE, e, d) });
    else if (!(await autorise(requete, env))) r = await connexion(requete, env);
    else if (pathname.startsWith("/api/")) {
      try { r = await api(requete, env, pathname.slice(5)); }
      catch (e) { console.error(e); r = erreur(500, "Erreur du serveur. Rien n'a été perdu, réessayez."); }
    } else r = await env.ASSETS.fetch(requete);
    r = new Response(r.body, r);
    for (const [cle, valeur] of Object.entries(ENTETES)) r.headers.set(cle, valeur);
    return r;
  },

  async scheduled({ cron }, env) {
    if (cron !== MENAGE) {
      const ids = aPreparer((await groupes(env.BASE)).g).map((p) => p.id), r = await passage(env.BASE, env, ids, { code, empreinte, origine: ADRESSE });
      return console.log(`Passage de Claude : ${ids.length} relances à écrire, ${r ? r.status : "rien lancé"}`);
    }
    const limite = new Date();
    limite.setMonth(limite.getMonth() - Number((await reglages(env.BASE)).duree_mois));
    const { meta } = await env.BASE.prepare("DELETE FROM prospects WHERE modifie_le < ? AND statut <> 'gagne'").bind(limite.toISOString()).run();
    const vieux = new Date(Date.now() - 60 * 86400e3).toISOString(); // un plombier refusé peut être revu au bout de deux mois
    await env.BASE.batch([env.BASE.prepare("DELETE FROM candidats WHERE le < ?").bind(vieux), env.BASE.prepare("DELETE FROM lots WHERE cree_le < ?").bind(vieux)]);
    console.log(`Prospects supprimés car trop anciens : ${meta.changes}`);
  },
};

export class Demo extends WorkerEntrypoint {
  #trouver(c) {
    if (typeof c !== "string" || !/^[\w-]{22}$/.test(c)) return null;
    return this.env.BASE.prepare("SELECT * FROM prospects WHERE demo_code = ? AND demo_active = 1").bind(c).first();
  }
  // Un même signal répété dans le délai (actualisation de la page) ne compte qu'une fois.
  async #noter(p, type, minutes) {
    const { meta } = await this.env.BASE.prepare(`INSERT INTO evenements (prospect_id, type, le) SELECT ?1, ?2, ?3
      WHERE NOT EXISTS (SELECT 1 FROM evenements WHERE prospect_id = ?1 AND type = ?2 AND le > ?4)`)
      .bind(p.id, type, maintenant(), new Date(Date.now() - minutes * 60e3).toISOString()).run();
    return meta.changes > 0;
  }

  // Niveau 1 : le lien a été demandé, peut-être par un robot de messagerie.
  async ouvrir(c, apercu) {
    const p = await this.#trouver(c);
    if (!p) return null;
    if (!apercu && !p.suivi_refuse) await this.#noter(p, "ouverture", 1);
    const { entreprise, activite, ville, cp, adresse, telephone, email, source } = p;
    return { entreprise, activite, ville, cp, adresse, telephone, email, source, services: presenter(p).services, refuse: !!p.suivi_refuse };
  }

  // Niveau 2 : la page est restée visible deux secondes.
  async visiter(c) {
    const p = await this.#trouver(c);
    if (!p || p.suivi_refuse) return;
    if (!(await this.#noter(p, "visite", 30))) return;
    await this.env.BASE.prepare("UPDATE prospects SET modifie_le = ?1, statut = CASE statut WHEN 'message_envoye' THEN 'demo_consultee' ELSE statut END WHERE id = ?2")
      .bind(maintenant(), p.id).run();
  }

  async refuser(c) {
    const p = await this.#trouver(c);
    if (!p) return;
    await this.env.BASE.batch([
      this.env.BASE.prepare("UPDATE prospects SET suivi_refuse = 1 WHERE id = ?").bind(p.id),
      this.env.BASE.prepare("DELETE FROM evenements WHERE prospect_id = ? AND type IN ('ouverture', 'visite')").bind(p.id),
    ]);
  }
}
