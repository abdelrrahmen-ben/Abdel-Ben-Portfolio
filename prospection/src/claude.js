/* Claude vérifie les finalistes et écrit les relances, avec l'abonnement du propriétaire : une tâche en ligne (claude.ai/code/routines) est lancée par son déclencheur API.
   Elle reçoit une clé à usage limité, qui ne permet que de lire son lot, de répondre oui ou non, et d'écrire une relance à relire.
   Réglages : CLAUDE_URL (wrangler.jsonc) et le secret CLAUDE_JETON. Consigne de la tâche : outils/consigne-claude.md. */
import { verifier } from "./regles.js";

const DUREE = 45 * 60e3;  // au-delà, Claude est considéré comme arrêté
const PAR_LOT = 10;       // plombiers vérifiés par lancement, les plus récents d'abord : ménage l'abonnement
const RELANCES = 40;      // messages écrits par passage : bien plus léger qu'une vérification
const AJOUTS = 15;        // plombiers qu'il peut trouver lui-même par lancement
const maintenant = () => new Date().toISOString();
export const claudeActif = (env) => !!(env.CLAUDE_URL && env.CLAUDE_JETON);
const erreur = (statut, message) => Response.json({ erreur: message }, { status: statut });
const vivant = (lot) => !!lot && !lot.fini_le && Date.now() - Date.parse(lot.cree_le) < DUREE;
const dernierLot = (base) => base.prepare("SELECT * FROM lots ORDER BY cree_le DESC LIMIT 1").first();
const enAttente = async (base) => (await base.prepare("SELECT COUNT(*) AS n FROM candidats WHERE verdict = ''").first()).n;

export async function suivi(base, env) {
  const lot = await dernierLot(base), restants = await enAttente(base);
  const { results } = lot ? await base.prepare("SELECT entreprise, verdict, raison FROM candidats WHERE lot = ? AND verdict <> '' ORDER BY le DESC").bind(lot.id).all() : { results: [] };
  const { n } = lot ? await base.prepare("SELECT COUNT(*) AS n FROM candidats WHERE lot = ? AND verdict = ''").bind(lot.id).first() : { n: 0 };
  return { actif: claudeActif(env), enlot: n, parLot: PAR_LOT, encours: vivant(lot), chercher: !!lot?.chercher, relances: lot?.relancer ? JSON.parse(lot.relancer).length : 0, arrete: !!lot && !lot.fini_le && !vivant(lot), lien: lot?.lien || "", restants, reponses: results };
}

/* fiches : nouveaux finalistes. attendre : les garder sans lancer Claude. chercher : Claude trouve aussi des plombiers lui-même. */
export async function lancer(base, env, d, outils) {
  if (!claudeActif(env)) return erreur(409, "Claude n'est pas encore branché.");
  const fiches = d.fiches || [], ville = typeof d.ville === "string" ? d.ville.slice(0, 80) : "";
  if (!Array.isArray(fiches) || fiches.length > 30) return erreur(400, "Demande illisible.");
  for (const f of fiches) {
    const { champs, erreurs } = verifier(f && typeof f === "object" ? f : {}, true);
    if (Object.keys(erreurs).length || !champs.siret || !(/^\+33[67]/.test(champs.telephone || "") || champs.email)) return erreur(400, "Finaliste incomplet.");
  }
  if (fiches.length) await base.batch(fiches.map((f) => base.prepare("INSERT OR IGNORE INTO candidats (siret, entreprise, fiche, le) VALUES (?, ?, ?, ?)").bind(f.siret, f.entreprise, JSON.stringify(f), maintenant())));
  if (d.attendre) return Response.json(await suivi(base, env));
  if (vivant(await dernierLot(base))) return erreur(409, "Claude travaille déjà. Attendez qu'il ait fini.");
  if (!d.chercher && !(await enAttente(base))) return erreur(409, "Aucun plombier à vérifier.");

  return demarrer(base, env, { chercher: d.chercher, ville }, outils);
}

/* Passage automatique : les relances à écrire (identifiants), et les plombiers qui attendent encore une vérification. Rien à faire : rien n'est lancé. */
export async function passage(base, env, ids, outils) {
  if (!claudeActif(env) || vivant(await dernierLot(base)) || (!ids.length && !(await enAttente(base)))) return null;
  return demarrer(base, env, { relancer: ids.slice(0, RELANCES) }, outils);
}

async function appeler(env, origine, cle) {
  const r = await fetch(env.CLAUDE_URL, {
    method: "POST", signal: AbortSignal.timeout(20000), body: JSON.stringify({ text: `Adresse : ${origine}/robot\nClé : ${cle}` }),
    headers: { Authorization: `Bearer ${env.CLAUDE_JETON}`, "Content-Type": "application/json", "anthropic-version": "2023-06-01", "anthropic-beta": "experimental-cc-routine-2026-04-01" },
  }).catch(() => null);
  if (!r?.ok) console.error("Lancement de Claude", r?.status, (await r?.text().catch(() => ""))?.slice(0, 300));
  return r;
}

/* « Répondre avec l'IA » : un lancement par message, avec sa propre clé, même si Claude vérifie des plombiers en même temps. */
const ATTENTE = 5 * 60e3; // sans réponse après cinq minutes, Claude est considéré comme arrêté
const attendu = (e) => !e.message && Date.now() - Date.parse(e.le) < ATTENTE;
export async function demanderReponse(base, env, p, d, { code, empreinte, origine }) {
  if (!claudeActif(env)) return erreur(409, "Claude n'est pas encore branché.");
  const lu = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : ""), recu = lu(d.recu, 2000), consigne = lu(d.consigne, 500);
  if (!recu && !consigne) return erreur(400, "Collez d'abord sa réponse, ou dites ce qu'il faut changer.");
  const cle = code();
  const { meta } = await base.prepare("INSERT INTO echanges (prospect_id, cle, recu, consigne, brouillon, le) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(p.id, await empreinte(cle), recu, consigne, recu ? "" : lu(d.brouillon, 1500), maintenant()).run();
  const r = await appeler(env, origine, cle);
  if (r?.ok) return null;
  await base.prepare("DELETE FROM echanges WHERE id = ?").bind(meta.last_row_id).run();
  return erreur(502, r?.status === 429 ? "Votre abonnement Claude a atteint sa limite. Réessayez plus tard." : [401, 403, 404].includes(r?.status) ? "Claude refuse la connexion : son jeton est à refaire." : "Claude ne répond pas. Réessayez.");
}
/* Le dernier message demandé, tant que rien n'est parti après lui. */
export async function derniereReponse(base, p) {
  const e = await base.prepare("SELECT * FROM echanges WHERE prospect_id = ? ORDER BY id DESC LIMIT 1").bind(p.id).first();
  if (!e || (p.dernier_message && e.le < p.dernier_message)) return {};
  return { attend: attendu(e), arrete: !e.message && !attendu(e), recu: e.recu, message: e.message, conseil: e.conseil };
}

async function demarrer(base, env, { chercher, ville = "", relancer = [] }, { code, empreinte, origine }) {
  const cle = code(), id = crypto.randomUUID();
  await base.batch([
    base.prepare("INSERT INTO lots (id, cle, chercher, ville, relancer, cree_le) VALUES (?, ?, ?, ?, ?, ?)").bind(id, await empreinte(cle), chercher ? 1 : 0, ville, relancer.length ? JSON.stringify(relancer) : "", maintenant()),
    base.prepare("UPDATE candidats SET lot = ? WHERE siret IN (SELECT siret FROM candidats WHERE verdict = '' ORDER BY le DESC, rowid LIMIT ?)").bind(id, PAR_LOT),
  ]);
  const r = await appeler(env, origine, cle);
  if (!r?.ok) {
    await base.prepare("UPDATE lots SET fini_le = ? WHERE id = ?").bind(maintenant(), id).run();
    return erreur(502, r?.status === 429 ? "Votre abonnement Claude a atteint sa limite. Réessayez plus tard : les plombiers restent en attente." : [401, 403, 404].includes(r?.status) ? "Claude refuse la connexion : son jeton est à refaire." : "Claude ne répond pas. Réessayez : les plombiers restent en attente.");
  }
  const lien = (await r.json().catch(() => ({}))).claude_code_session_url;
  if (/^https:\/\/claude\.ai\//.test(lien || "")) await base.prepare("UPDATE lots SET lien = ? WHERE id = ?").bind(lien, id).run();
  return Response.json(await suivi(base, env));
}

/* Ce que Claude peut faire avec sa clé, et rien d'autre. creer : la même porte d'entrée que l'interface (doublons et refus de contact compris). */
export async function robot(requete, base, chemin, { empreinte, creer, relances, ecrireRelance, aRepondre, ecrireReponse }) {
  const cle = requete.headers.get("Cle") || "", hachee = /^[\w-]{22}$/.test(cle) && await empreinte(cle);
  const echange = hachee && await base.prepare("SELECT * FROM echanges WHERE cle = ?").bind(hachee).first();
  if (echange && attendu(echange)) {
    if (chemin === "liste" && requete.method === "GET") return Response.json({ reponse: await aRepondre(echange) });
    const d = chemin === "reponse" && requete.method === "POST" && await requete.json().catch(() => null);
    return d && typeof d === "object" ? ecrireReponse(echange, d) : erreur(404, "Seuls /liste et /reponse sont permis.");
  }
  const lot = hachee && await base.prepare("SELECT * FROM lots WHERE cle = ?").bind(hachee).first();
  if (chemin === "fin" && lot?.fini_le) return Response.json({ ok: true }); // déjà fermé par la dernière réponse
  if (!vivant(lot || null)) return erreur(401, "Clé refusée ou expirée. Arrête-toi.");
  if (chemin === "liste" && requete.method === "GET") {
    const { results } = await base.prepare("SELECT fiche FROM candidats WHERE lot = ? AND verdict = ''").bind(lot.id).all();
    const plombiers = results.map(({ fiche }) => { const { siret, entreprise, enseigne, prenom, nom, ville, cp, adresse, telephone, site, site_sur } = JSON.parse(fiche); return { siret, entreprise, enseigne, dirigeant: `${prenom || ""} ${nom || ""}`.trim(), ville, cp, adresse, telephone, site, site_sur }; });
    return Response.json({ plombiers, chercher: lot.chercher ? { ville: lot.ville, combien: 10 } : null, ...(lot.relancer && (await relances(JSON.parse(lot.relancer)))) });
  }
  if (requete.method !== "POST") return erreur(405, "Action impossible.");
  const brut = await requete.text();
  let d; try { d = brut.length < 20000 && JSON.parse(brut); } catch { /* illisible */ }
  if (!d || typeof d !== "object") return erreur(400, "JSON attendu.");
  const raison = String(d.raison || "").replace(/\s+/g, " ").trim().slice(0, 500);
  const noter = (siret, verdict, texte) => base.prepare("UPDATE candidats SET verdict = ?, raison = ?, fiche = '', le = ? WHERE siret = ? AND lot = ?").bind(verdict, texte, maintenant(), siret, lot.id).run();
  const note = `Vérifié par Claude le ${new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris" }).format(new Date())} : ${raison}`;

  if (chemin === "verdict") {
    if (!["oui", "non"].includes(d.verdict) || !raison) return erreur(400, "Il faut siret, verdict (oui ou non) et raison.");
    const c = await base.prepare("SELECT fiche FROM candidats WHERE siret = ? AND lot = ? AND verdict = ''").bind(String(d.siret || ""), lot.id).first();
    if (!c) return erreur(404, "Ce plombier n'attend pas de réponse.");
    if (d.verdict === "oui") {
      const r = await creer({ ...JSON.parse(c.fiche), site: typeof d.site === "string" ? d.site : "", site_verifie: true, notes: note });
      if (r.status === 409) await noter(d.siret, "non", "Déjà connu, ou ne veut plus être contacté.");
      if (!r.ok) return r;
    }
    await noter(d.siret, d.verdict, raison);
    if (!lot.chercher && !lot.relancer && !(await base.prepare("SELECT 1 FROM candidats WHERE lot = ? AND verdict = ''").bind(lot.id).first())) await base.prepare("UPDATE lots SET fini_le = ? WHERE id = ?").bind(maintenant(), lot.id).run();
    return Response.json({ ok: true });
  }
  if (chemin === "relance" && lot.relancer) {
    if (!JSON.parse(lot.relancer).includes(d.id)) return erreur(404, "Ce prospect n'est pas dans ta liste.");
    return ecrireRelance(d.id, d.message);
  }
  if (chemin === "ajout" && lot.chercher) {
    const { siret, entreprise, prenom, nom, ville, cp, adresse, telephone, site } = d;
    const f = { siret, entreprise, prenom, nom, ville, cp, adresse, telephone, site, site_verifie: true, source: "Recherche internet", notes: note, services: ["fuite", "salle-de-bain", "debouchage"] };
    const { champs, erreurs } = verifier(f, true);
    if (!champs.siret) erreurs.siret = "14 chiffres attendus.";
    if (!/^\+33[67]/.test(champs.telephone || "")) erreurs.telephone = "Il faut un 06 ou un 07.";
    if (!raison) erreurs.raison = "À remplir.";
    if (Object.keys(erreurs).length) return Response.json({ erreur: "Fiche refusée.", champs: erreurs }, { status: 400 });
    if ((await base.prepare("SELECT COUNT(*) AS n FROM candidats WHERE lot = ? AND verdict = 'oui'").bind(lot.id).first()).n >= AJOUTS) return erreur(409, "Assez de plombiers pour cette fois.");
    const r = await creer(f);
    if (r.ok) await base.prepare("INSERT OR REPLACE INTO candidats (siret, entreprise, lot, verdict, raison, le) VALUES (?, ?, ?, 'oui', ?, ?)").bind(champs.siret, champs.entreprise, lot.id, raison, maintenant()).run();
    return r.ok ? Response.json({ ok: true }) : r;
  }
  if (chemin === "fin") {
    await base.prepare("UPDATE lots SET fini_le = ? WHERE id = ?").bind(maintenant(), lot.id).run();
    return Response.json({ ok: true });
  }
  return erreur(404, "Adresse inconnue.");
}
