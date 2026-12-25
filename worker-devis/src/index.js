/* Réception du formulaire de devis d'abdelben.fr.
   Le site envoie la demande en JSON sur https://abdelben.fr/api/devis ;
   ce programme vérifie les champs, puis l'envoie par email à l'adresse
   gardée dans le secret DESTINATION (jamais écrite dans le code).
   Aucune donnée n'est stockée ici. */

const ORIGINE = "https://abdelben.fr";
const TAILLE_MAX = 10000; // octets
const FORMULES = { hebergement: "Hébergement", maintenance: "Hébergement + maintenance" };
const PAGES = ["1", "2", "3", "4", "5", "plus"];
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

const reponse = (statut, corps) =>
  new Response(JSON.stringify(corps), {
    status: statut,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

// Texte propre : pas de caractères de contrôle, espaces resserrés, longueur bornée.
const propre = (valeur, max, multiligne = false) => {
  if (typeof valeur !== "string") return "";
  let t = valeur.replace(multiligne ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, " ");
  t = multiligne ? t.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n") : t.replace(/\s+/g, " ");
  t = t.trim();
  if (t.length <= max) return t;
  return multiligne ? t.slice(0, max) + " […]" : ""; // un long projet est coupé, jamais effacé
};

export default {
  async fetch(requete, env) {
    if (requete.method !== "POST") return reponse(405, { ok: false });
    if (requete.headers.get("Origin") !== ORIGINE) return reponse(403, { ok: false });
    if (!(requete.headers.get("Content-Type") || "").startsWith("application/json")) return reponse(415, { ok: false });

    // Limite : quelques envois par minute et par adresse IP.
    if (env.LIMITE) {
      const ip = requete.headers.get("CF-Connecting-IP") || "inconnue";
      const { success } = await env.LIMITE.limit({ key: ip });
      if (!success) return reponse(429, { ok: false });
    }

    const brut = await requete.text();
    if (brut.length > TAILLE_MAX) return reponse(413, { ok: false });
    let d;
    try { d = JSON.parse(brut); } catch { return reponse(400, { ok: false }); }
    if (!d || typeof d !== "object") return reponse(400, { ok: false });

    // Champ piège rempli : on répond « envoyé » sans rien envoyer.
    if (typeof d.site_web === "string" && d.site_web.trim()) return reponse(200, { ok: true });

    const champs = {
      activite: propre(d.activite, 120),
      pages: PAGES.includes(d.pages) ? d.pages : "",
      formule: Object.hasOwn(FORMULES, d.formule) ? d.formule : "",
      nom: propre(d.nom, 100),
      entreprise: propre(d.entreprise, 120),
      contact: propre(d.contact, 200),
      projet: propre(d.projet, 2000, true),
      estimation: propre(d.estimation, 200).replace(/^Estimation\s*:\s*/i, ""),
    };
    const manquants = ["activite", "pages", "formule", "nom", "entreprise", "contact"].filter((k) => !champs[k]);
    if (manquants.length) return reponse(400, { ok: false });

    const contactEstEmail = EMAIL.test(champs.contact);
    const texte = [
      "Nouvelle demande de devis depuis abdelben.fr",
      "",
      `Nom : ${champs.nom}`,
      `Entreprise : ${champs.entreprise}`,
      `Téléphone ou email : ${champs.contact}`,
      "",
      `Activité : ${champs.activite}`,
      `Nombre de pages : ${champs.pages === "plus" ? "plus de 5" : champs.pages}`,
      `Formule : ${FORMULES[champs.formule]}`,
      champs.estimation ? `Estimation affichée : ${champs.estimation}` : "",
      "",
      "Projet :",
      champs.projet || "(non renseigné)",
      "",
      contactEstEmail ? "Pour répondre, cliquez sur « Répondre »." : "Pas d'email donné : rappelez au numéro indiqué.",
    ].join("\n");

    try {
      await env.EMAIL.send({
        from: { email: env.EXPEDITEUR, name: "Formulaire abdelben.fr" },
        to: env.DESTINATION,
        subject: `Demande de devis : ${champs.entreprise}`.slice(0, 200),
        text: texte,
        ...(contactEstEmail ? { replyTo: champs.contact } : {}),
      });
    } catch (err) {
      // Journal sans données personnelles : seulement le code d'erreur.
      console.error("Envoi impossible", err && err.code ? err.code : "inconnu");
      return reponse(502, { ok: false });
    }
    return reponse(200, { ok: true });
  },
};
