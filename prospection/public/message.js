// « Lyon » → « à Lyon », « Les Ulis » → « aux Ulis », « Le Mans » → « au Mans »
const aVille = (v) => (/^les /i.test(v) ? "aux " + v.slice(4) : /^le /i.test(v) ? "au " + v.slice(3) : v && "à " + v);

/* Message de premier contact et liens d'envoi. Rien ne part tout seul : c'est vous qui appuyez sur Envoyer. */
export function ecrire(modele, p) {
  const mots = {
    bonjour: p.prenom ? `Bonjour ${p.prenom}` : "Bonjour",
    prenom: p.prenom, entreprise: p.entreprise || "votre entreprise", ville: p.ville, lien: p.lien, lien_demo: p.lien,
    métier: (p.activite || "artisan").toLowerCase(), zone: aVille(p.ville || ""),
  };
  return modele.replace(/\{([\wéè]+)\}/g, (tout, cle) => (Object.hasOwn(mots, cle) ? mots[cle] || "" : tout))
    .replace(/^ +| +$/gm, "").replace(/ {2,}/g, " ") // une info absente ne laisse pas de trou
    .replace(/^\p{Ll}/gmu, (c, i, t) => (t.startsWith("http", i) ? c : c.toUpperCase()));
}

export function liensEnvoi(p, texte) {
  const t = encodeURIComponent(texte);
  return {
    whatsapp: p.telephone && `https://wa.me/${p.telephone.slice(1)}?text=${t}`,
    sms: p.telephone && `sms:${p.telephone}?&body=${t}`,
    email: p.email && `mailto:${encodeURIComponent(p.email).replace("%40", "@")}?subject=${encodeURIComponent("Une démo de site pour " + p.entreprise)}&body=${t}`,
  };
}

// Message envoyé, pas encore de réponse : seuls ces statuts sont relancés.
export const EN_ATTENTE = ["message_envoye", "demo_consultee", "relance"];
// Premier message, relance, ou discussion libre une fois qu'il a répondu.
export const etape = (p) => (!p.message_envoye_le ? "premier" : EN_ATTENTE.includes(p.statut) ? "relance" : "libre");
// Un prospect garde toujours le même message, A ou B. Sans message B, tout le monde reçoit A.
export const variante = (p, r) => p.variante || (p.site ? "S" : r.modele_b && parseInt(p.id[0], 16) % 2 ? "B" : "A");

/* Ce qu'il y a à faire aujourd'hui, un prospect n'apparaissant que dans un seul groupe. « jour » : 2026-12-29. */
export function aFaire(prospects, jour, jourDe, relancesMax) {
  const g = { vus: [], relances: [], envoyer: [], verifier: [] };
  for (const p of prospects) {
    const attend = etape(p) === "relance", ecritAujourdhui = p.dernier_message && jourDe(p.dernier_message) === jour;
    if (attend && p.derniere_visite > p.dernier_message) g.vus.push(p);
    else if (p.relance_le && p.relance_le <= jour && !ecritAujourdhui && !(attend && p.relances >= relancesMax)) g.relances.push(p);
    else if (["nouveau", "demo_generee", "message_a_envoyer"].includes(p.statut) && !p.message_envoye_le && (p.telephone || p.email)) g.envoyer.push(p);
    else if (p.statut === "a_verifier") g.verifier.push(p);
  }
  g.relances.sort((a, b) => a.relance_le.localeCompare(b.relance_le));
  return g;
}

/* Ce que sont devenues les personnes contactées : elles ont répondu, on attend, ou toutes les relances sont restées sans réponse. */
const REPONSES = ["interesse", "discussion", "rendez_vous", "devis", "gagne", "ne_plus"];
export function suivi(prospects, relancesMax) {
  const g = { repondu: [], attente: [], silence: [] };
  for (const p of prospects) {
    if (!p.message_envoye_le) continue;
    if (REPONSES.includes(p.statut)) g.repondu.push(p);
    else if (etape(p) === "relance" && p.relances >= relancesMax) g.silence.push(p);
    else if (etape(p) === "relance" && p.relances) g.attente.push(p);
  }
  for (const l of Object.values(g)) l.sort((a, b) => (b.dernier_message || "").localeCompare(a.dernier_message || ""));
  return g;
}

// En France, seuls les 06 et 07 sont des mobiles.
export const estFixe = (tel) => /^\+33[1-589]/.test(tel);
export const lisible = (tel) => (/^\+33\d{9}$/.test(tel) ? ("0" + tel.slice(3)).replace(/(\d\d)(?=\d)/g, "$1 ") : tel);
