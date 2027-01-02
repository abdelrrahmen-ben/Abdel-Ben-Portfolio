// « Lyon » → « à Lyon », « Les Ulis » → « aux Ulis », « Le Mans » → « au Mans »
const aVille = (v) => (/^les /i.test(v) ? "aux " + v.slice(4) : /^le /i.test(v) ? "au " + v.slice(3) : v && "à " + v);

/* Message de premier contact et liens d'envoi. Rien ne part tout seul : c'est vous qui appuyez sur Envoyer. */
export function ecrire(modele, p) {
  const mots = {
    bonjour: p.prenom ? `Bonjour ${p.prenom}` : "Bonjour",
    prenom: p.prenom, entreprise: p.entreprise || "votre entreprise", ville: p.ville, lien: p.lien, lien_demo: p.lien, jour: p.jour,
    métier: (p.activite || "artisan").toLowerCase(), zone: aVille(p.ville || ""),
  };
  return modele.replace(/\{([\wéè]+)\}/g, (tout, cle) => (Object.hasOwn(mots, cle) ? mots[cle] || "" : tout))
    .replace(/^ +| +$/gm, "").replace(/ {2,}/g, " ") // une info absente ne laisse pas de trou
    .replace(/^\p{Ll}/gmu, (c, i, t) => (t.startsWith("http", i) ? c : c.toUpperCase()));
}

// Un email de prospection doit toujours permettre de refuser simplement (CNIL).
export const avecRefus = (t) => (/répondez (simplement )?(« )?non/i.test(t) ? t : t.trimEnd() + "\n\nSi ce n'est pas pour vous, répondez simplement non et je ne vous écrirai plus.");

// « Bonsoir » de 18 h à 5 h, « Bonjour » le reste du temps. Seul le début du message change, et le mot de la fin.
export function saluer(texte, heure) {
  const soir = heure >= 18 || heure < 5;
  return texte.replace(/^(\s*)(Bonjour|Bonsoir)(?!\p{L})/u, `$1${soir ? "Bonsoir" : "Bonjour"}`).replace(/(bonne) (journée|soirée)/gi, `$1 ${soir ? "soirée" : "journée"}`);
}

// appli : ouvre directement l'application. Sur iPhone, wa.me laisse derrière lui une page blanche à fermer.
export const versWhatsapp = (tel, appli, texte = "") => (appli ? `whatsapp://send?phone=${tel.slice(1)}${texte && "&text=" + texte}` : `https://wa.me/${tel.slice(1)}${texte && "?text=" + texte}`);

export function liensEnvoi(p, texte, appli) {
  const t = encodeURIComponent(texte), sujet = encodeURIComponent("Une démo de site pour " + p.entreprise), corps = encodeURIComponent(avecRefus(texte));
  return {
    whatsapp: p.telephone && versWhatsapp(p.telephone, appli, t),
    sms: p.telephone && `sms:${p.telephone}?&body=${t}`,
    email: p.email && `mailto:${encodeURIComponent(p.email).replace("%40", "@")}?subject=${sujet}&body=${corps}`,
    gmail: p.email && `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(p.email)}&su=${sujet}&body=${corps}`, // sur ordinateur
  };
}

// Message envoyé, pas encore de réponse : seuls ces statuts sont relancés.
export const EN_ATTENTE = ["message_envoye", "demo_consultee", "relance"];
// Premier message, relance, ou discussion libre une fois qu'il a répondu.
export const etape = (p) => (!p.message_envoye_le ? "premier" : EN_ATTENTE.includes(p.statut) ? "relance" : "libre");
// Il revient sur sa démo (3 visites ou plus) sans répondre, malgré une relance : dernier message, puis lien coupé.
export const insiste = (p) => etape(p) === "relance" && p.relances > 0 && p.visites >= 3 && !!p.demo_active && !p.coupure_le;
// Un prospect garde toujours le même message, A ou B. Sans message B, tout le monde reçoit A.
export const variante = (p, r) => p.variante || (p.site ? "S" : r.modele_b && parseInt(p.id[0], 16) % 2 ? "B" : "A");

// En France, seuls les 06 et 07 sont des mobiles.
export const estFixe = (tel) => /^\+33[1-589]/.test(tel);
// Pas de portable : l'email est le seul moyen d'écrire.
export const parEmail = (p) => !!p.email && (!p.telephone || estFixe(p.telephone));
/* Toutes les relances sont restées sans réponse depuis 4 jours : un essai par email, un seul.
   Jamais après un message qui annonçait être le dernier. */
export const essaiEmail = (p, jour, jourDe, relancesMax) => !!p.email && !parEmail(p) && !p.email_le && etape(p) === "relance" && p.relances >= relancesMax
  && !!p.demo_active && !p.coupure_le && !insiste(p) && Date.parse(jour) - Date.parse(jourDe(p.dernier_message)) >= 4 * 864e5;

/* Ce qu'il y a à faire aujourd'hui, un prospect n'apparaissant que dans un seul groupe. « jour » : 2026-12-29. */
export function aFaire(prospects, jour, jourDe, relancesMax) {
  const g = { couper: [], vus: [], relances: [], envoyer: [], emails: [], verifier: [] };
  for (const p of prospects) {
    const attend = etape(p) === "relance", ecritAujourdhui = p.dernier_message && jourDe(p.dernier_message) === jour;
    if (attend && p.demo_active && p.coupure_le && p.coupure_le < jour) g.couper.push(p);
    else if (attend && p.demo_active !== 0 && p.derniere_visite > p.dernier_message) g.vus.push(p);
    else if (p.relance_le && p.relance_le <= jour && !ecritAujourdhui && !(attend && p.relances >= relancesMax)) g.relances.push(p);
    else if (["nouveau", "demo_generee", "message_a_envoyer"].includes(p.statut) && !p.message_envoye_le && (p.telephone || p.email)) (parEmail(p) ? g.emails : g.envoyer).push(p);
    else if (essaiEmail(p, jour, jourDe, relancesMax)) g.emails.push(p);
    else if (p.statut === "a_verifier") g.verifier.push(p);
  }
  g.emails.sort((a, b) => !!a.message_envoye_le - !!b.message_envoye_le); // les premiers contacts d'abord
  g.relances.sort((a, b) => a.relance_le.localeCompare(b.relance_le));
  return g;
}

// Il a vu sa démo : une question différente à chaque relance.
export const modeleVu = (p) => (p.relances > 1 ? "modele_vu3" : p.relances ? "modele_vu2" : "modele_vu");
/* La relance écrite par Claude, tant qu'aucun message n'est parti depuis. */
export const messagePret = (p) => (etape(p) === "relance" && p.message_prepare && p.prepare_le > p.dernier_message ? p.message_prepare : "");
/* Ceux à relancer aujourd'hui : on peut leur écrire, et pas encore de réponse. */
export const aRelancer = (g) => [...g.vus, ...g.relances, ...g.emails].filter((p) => etape(p) === "relance" && (p.telephone || p.email));
/* Parmi eux, ceux dont Claude doit écrire le message. Le dernier message annonce une date : il garde son modèle. */
export const aPreparer = (g) => aRelancer(g).filter((p) => p.demo_active && !p.coupure_le && !insiste(p) && !messagePret(p));

/* Ce que sont devenues les personnes contactées : elles ont répondu, on attend, ou toutes les relances sont restées sans réponse. */
export const REPONSES = ["interesse", "discussion", "rendez_vous", "devis", "gagne", "ne_plus"];
export function suivi(prospects, relancesMax) {
  const g = { repondu: [], attente: [], silence: [] };
  for (const p of prospects) {
    if (!p.message_envoye_le) continue;
    if (REPONSES.includes(p.statut)) g.repondu.push(p);
    else if (etape(p) === "relance" && (p.relances >= relancesMax || p.demo_active === 0)) g.silence.push(p);
    else if (etape(p) === "relance" && p.relances) g.attente.push(p);
  }
  for (const l of Object.values(g)) l.sort((a, b) => (b.dernier_message || "").localeCompare(a.dernier_message || ""));
  return g;
}

/* Chiffres du jour et du mois. « faits » : { type, id, jour }. Un mois se compare au précédent arrêté à la même date.
   Une démo ouverte dix fois par la même personne compte pour une seule personne. */
export const moisAvant = (jour) => { const [a, m] = jour.split("-").map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`; };
export function bilan(faits, jour) {
  const compte = (de, a) => {
    const vus = new Set(), c = { messages: 0, relances: 0, vus: 0, reponses: 0 };
    for (const f of faits) if (f.jour >= de && f.jour <= a) f.type === "vus" ? vus.add(f.id) : c[f.type]++;
    return { ...c, vus: vus.size };
  };
  const hier = new Date(Date.parse(jour) - 864e5).toISOString().slice(0, 10), avant = moisAvant(jour);
  const jours = [...new Set(faits.map((f) => f.jour))].filter((j) => j >= avant + "-01" && j <= jour).sort().reverse();
  return {
    jour: compte(jour, jour), hier: compte(hier, hier),
    mois: compte(jour.slice(0, 8) + "01", jour), moisDernier: compte(avant + "-01", avant + jour.slice(7)),
    jours: jours.map((j) => ({ jour: j, ...compte(j, j) })),
  };
}

export const lisible = (tel) => (/^\+33\d{9}$/.test(tel) ? ("0" + tel.slice(3)).replace(/(\d\d)(?=\d)/g, "$1 ") : tel);
