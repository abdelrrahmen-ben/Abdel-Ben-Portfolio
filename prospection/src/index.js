/* Outil privé de prospection.
   - Par défaut : l'interface et l'API, réservées au propriétaire (mot de passe).
   - Demo : ce que la démo plomberie peut demander, et rien d'autre. Elle n'a pas accès à la base. */
import { WorkerEntrypoint, env as reglagesServeur } from "cloudflare:workers";
import { autorise, connexion } from "./acces.js";
import { chercher } from "./registre.js";
import { ACTIVITES, AVANT_ENVOI, REGLAGES, SERVICES, SOURCES, STATUTS, celluleCsv, jourParis, norme, verifier } from "./regles.js";

const PUBLICS = /^\/(style\.css|apple-touch-icon\.png|polices\/[\w.-]+)$/; // utiles à la page de connexion, sans aucune donnée
const DEMO = reglagesServeur.ADRESSE_DEMO || "https://plomberie.abdelben.fr"; // autre adresse seulement dans .dev.vars
const ENTETES = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "X-Robots-Tag": "noindex",
  "Strict-Transport-Security": "max-age=63072000",
};
const reponse = (statut, corps) => Response.json(corps, { status: statut });
const erreur = (statut, message, plus) => reponse(statut, { erreur: message, ...plus });
const maintenant = () => new Date().toISOString();
const code = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");

const FICHE = `SELECT p.*,
  (SELECT COUNT(*) FROM evenements WHERE prospect_id = p.id AND type = 'visite') AS visites,
  (SELECT MAX(le) FROM evenements WHERE prospect_id = p.id AND type = 'visite') AS derniere_visite,
  (SELECT COUNT(*) FROM evenements WHERE prospect_id = p.id AND type = 'ouverture') AS ouvertures
  FROM prospects p`;
const presenter = ({ nom_norme, ville_norme, demo_code, services, ...p }) => ({
  ...p, lien: `${DEMO}/?prospect=${demo_code}`, services: services ? services.split(",") : Object.keys(SERVICES),
});
const lire = (base, id) => base.prepare(`${FICHE} WHERE p.id = ?`).bind(id).first();
const evenement = (base, id, type, detail = "") =>
  base.prepare("INSERT INTO evenements (prospect_id, type, detail, le) VALUES (?, ?, ?, ?)").bind(id, type, detail, maintenant());

async function reglages(base) {
  const { results } = await base.prepare("SELECT cle, valeur FROM reglages").all();
  return { ...REGLAGES, ...Object.fromEntries(results.map((r) => [r.cle, r.valeur])) };
}

// shortcut: une empreinte de téléphone peut être retrouvée par essais, ajouter une clé secrète si la base est partagée un jour.
async function empreintes({ telephone, email, google_place_id, siret }) {
  const valeurs = [telephone, email, google_place_id, siret].filter(Boolean);
  return Promise.all(valeurs.map(async (v) =>
    [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)))].map((o) => o.toString(16).padStart(2, "0")).join("")));
}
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
  const fiche = { ...champs, id: crypto.randomUUID(), statut: champs.siret ? "a_verifier" : "demo_generee", demo_code: code(), cree_le: le, modifie_le: le };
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
  if (champs.statut === "message_envoye" && !p.message_envoye_le) return erreur(409, "Utilisez le bouton « C'est envoyé » : il compte dans votre limite du jour.");
  if (arret) champs.demo_active = 0;
  if (champs.site_verifie && p.statut === "a_verifier" && !champs.statut) champs.statut = "demo_generee";
  champs.modifie_le = maintenant();
  const cles = Object.keys(champs);
  const ordres = [base.prepare(`UPDATE prospects SET ${cles.map((c) => `${c} = ?`)} WHERE id = ?`).bind(...Object.values(champs), p.id)];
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
  if (!p.message_envoye_le) {
    const limite = Number((await reglages(base)).limite_jour);
    if ((await envoyesAujourdhui(base)) >= limite) return erreur(409, `Limite atteinte : ${limite} nouveaux contacts aujourd'hui.`);
  }
  const le = maintenant();
  await base.batch([
    base.prepare("UPDATE prospects SET message_envoye_le = ?, statut = ?, modifie_le = ? WHERE id = ?")
      .bind(p.message_envoye_le || le, AVANT_ENVOI.includes(p.statut) ? "message_envoye" : p.statut, le, p.id),
    evenement(base, p.id, "message", d.canal),
  ]);
  return reponse(200, presenter(await lire(base, p.id)));
}

async function changerLien(base, p, d) {
  if (p.statut === "ne_plus") return erreur(409, "Cette personne a demandé à ne plus être contactée.");
  const ordres = {
    regenerer: ["UPDATE prospects SET demo_code = ?, demo_active = 1 WHERE id = ?", code()],
    activer: ["UPDATE prospects SET demo_active = ? WHERE id = ?", 1],
    desactiver: ["UPDATE prospects SET demo_active = ? WHERE id = ?", 0],
  };
  if (!Object.hasOwn(ordres, d.action)) return erreur(400, "Action inconnue.");
  const [sql, valeur] = ordres[d.action];
  await base.prepare(sql).bind(valeur, p.id).run();
  return reponse(200, presenter(await lire(base, p.id)));
}

async function enregistrerReglages(base, d) {
  const limite = Number(d.limite_jour), duree = Number(d.duree_mois), modele = typeof d.modele === "string" ? d.modele.trim() : "";
  const champs = {};
  if (!Number.isInteger(limite) || limite < 1 || limite > 50) champs.limite_jour = "Un nombre entre 1 et 50.";
  if (!Number.isInteger(duree) || duree < 1 || duree > 36) champs.duree_mois = "Un nombre entre 1 et 36.";
  if (!modele.includes("{lien}") || modele.length > 1500) champs.modele = "Le modèle doit contenir {lien} et faire 1 500 caractères au plus.";
  if (Object.keys(champs).length) return erreur(400, "Vérifiez les champs signalés.", { champs });
  await base.batch(Object.entries({ limite_jour: String(limite), duree_mois: String(duree), modele })
    .map(([c, v]) => base.prepare("INSERT INTO reglages VALUES (?, ?) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur").bind(c, v)));
  return reponse(200, await contexte(base));
}
const contexte = async (base) => ({
  reglages: await reglages(base), envoyes: await envoyesAujourdhui(base),
  statuts: STATUTS, services: SERVICES, activites: ACTIVITES, sources: SOURCES,
});

async function exporter(base) {
  const { results } = await base.prepare(`${FICHE} ORDER BY p.cree_le`).all();
  const lignes = results.map((r) => { const { id, nom_norme, ville_norme, demo_code, ...p } = r; return { ...p, statut: STATUTS[p.statut], lien: `${DEMO}/?prospect=${demo_code}` }; });
  const cles = Object.keys(lignes[0] || { entreprise: "" });
  const csv = [cles, ...lignes.map((l) => cles.map((c) => l[c]))].map((l) => l.map(celluleCsv).join(";")).join("\r\n");
  return new Response("\uFEFF" + csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="prospects-${jourParis(Date.now())}.csv"` } });
}

/* Plombiers du registre autour d'une ville. « etat » signale ceux déjà ajoutés ou à ne plus contacter. */
async function registre(base, q) {
  const ville = (q.get("ville") || "").trim(), code = q.get("code") || "", rayon = Number(q.get("rayon")), page = Number(q.get("page"));
  if (!/^(\w{5})?$/.test(code) || (!code && (ville.length < 2 || ville.length > 80))) return erreur(400, "Indiquez une ville ou un code postal.");
  if (![5, 10, 20, 30, 50].includes(rayon) || !Number.isInteger(page) || page < 1 || page > 400) return erreur(400, "Recherche impossible.");
  let r;
  try { r = await chercher({ ville, code, rayon, page }); } catch (e) { if (e.visible) return erreur(502, e.message); throw e; }
  if (!r.centre) return erreur(404, "Ville introuvable. Vérifiez l'orthographe, ou essayez le code postal.");
  if (r.fiches.length) {
    const nom = (f) => `${norme(f.entreprise)}|${norme(f.ville)}`, liste = (t) => t.map(() => "?");
    const hachees = await Promise.all(r.fiches.map(async (f) => (await empreintes(f))[0]));
    const [connus, refus] = await base.batch([
      base.prepare(`SELECT siret, nom_norme || '|' || ville_norme AS nom FROM prospects WHERE siret IN (${liste(r.fiches)}) OR nom_norme || '|' || ville_norme IN (${liste(r.fiches)})`)
        .bind(...r.fiches.map((f) => f.siret), ...r.fiches.map(nom)),
      base.prepare(`SELECT empreinte FROM oppositions WHERE empreinte IN (${liste(hachees)})`).bind(...hachees),
    ]);
    const deja = new Set(connus.results.flatMap((c) => [c.siret, c.nom])), non = new Set(refus.results.map((x) => x.empreinte));
    r.fiches.forEach((f, i) => { f.etat = non.has(hachees[i]) ? "refus" : deja.has(f.siret) || deja.has(nom(f)) ? "ajoute" : ""; });
  }
  return reponse(200, r);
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
  if (chemin === "contexte" && m === "GET") return reponse(200, await contexte(base));
  if (chemin === "contexte" && m === "PUT") return enregistrerReglages(base, d);
  if (chemin === "registre" && m === "GET") return registre(base, new URL(requete.url).searchParams);
  if (chemin === "export" && m === "GET") return exporter(base);
  if (chemin === "prospects" && m === "GET") {
    const { results } = await base.prepare(`${FICHE} ORDER BY p.modifie_le DESC`).all();
    return reponse(200, results.map(presenter));
  }
  if (chemin === "prospects" && m === "POST") return creer(base, d);
  const [, id, action] = chemin.match(/^prospects\/([0-9a-f-]{36})(?:\/(envoye|lien))?$/) || [];
  if (!id) return erreur(404, "Adresse inconnue.");
  const p = await lire(base, id);
  if (!p) return erreur(404, "Ce prospect n'existe plus.");
  if (action === "envoye" && m === "POST") return marquerEnvoye(base, p, d);
  if (action === "lien" && m === "POST") return changerLien(base, p, d);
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
    else if (!(await autorise(requete, env))) r = await connexion(requete, env);
    else if (pathname.startsWith("/api/")) {
      try { r = await api(requete, env, pathname.slice(5)); }
      catch (e) { console.error(e); r = erreur(500, "Erreur du serveur. Rien n'a été perdu, réessayez."); }
    } else r = await env.ASSETS.fetch(requete);
    r = new Response(r.body, r);
    for (const [cle, valeur] of Object.entries(ENTETES)) r.headers.set(cle, valeur);
    return r;
  },

  async scheduled(_, env) {
    const limite = new Date();
    limite.setMonth(limite.getMonth() - Number((await reglages(env.BASE)).duree_mois));
    const { meta } = await env.BASE.prepare("DELETE FROM prospects WHERE modifie_le < ? AND statut <> 'gagne'").bind(limite.toISOString()).run();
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
