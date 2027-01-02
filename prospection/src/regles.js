/* Règles sans accès au réseau ni à la base : testées dans tests/. */

export const STATUTS = {
  nouveau: "Nouveau prospect",
  a_verifier: "Prospect à vérifier",
  demo_generee: "Démo générée",
  message_a_envoyer: "Message à envoyer",
  message_envoye: "Message envoyé",
  demo_consultee: "Démo consultée",
  interesse: "Prospect intéressé",
  discussion: "Discussion en cours",
  relance: "Relance prévue",
  rendez_vous: "Rendez-vous prévu",
  devis: "Devis envoyé",
  gagne: "Client gagné",
  perdu: "Prospect perdu",
  ne_plus: "Ne plus contacter",
};
// Statuts d'avant le premier message : seuls ceux-là avancent tout seuls à l'envoi.
export const AVANT_ENVOI = ["nouveau", "a_verifier", "demo_generee", "message_a_envoyer"];

export const SERVICES = {
  fuite: "Dépannage fuite et canalisation",
  chaudiere: "Installation et remplacement de chaudière",
  entretien: "Entretien annuel de chaudière",
  "salle-de-bain": "Salle de bain",
  debouchage: "Débouchage",
  "recherche-de-fuite": "Recherche de fuite",
};
export const ACTIVITES = ["Plombier", "Plombier chauffagiste"];
export const SOURCES = ["Recherche internet", "Fiche Google", "Registre des entreprises", "Liste officielle des artisans RGE", "Annuaire professionnel", "Recommandation", "Rencontre", "Sélection vérifiée"];

export const REGLAGES = {
  duree_mois: "36",
  relance_jours: "4",
  relances_max: "2",
  modele_b: "",
  modele_vu: "{bonjour}, qu'est-ce que vous avez pensé du site que je vous ai préparé ?",
  modele_vu2: "{bonjour}, une question simple : si vous deviez changer une seule chose dans le site que je vous ai préparé, ce serait quoi ?",
  modele_vu3: "{bonjour}, je ne veux pas vous déranger. Le site préparé pour {entreprise} vous intéresse, ou je le laisse de côté ? Un simple oui ou non me suffit.",
  modele_dernier: `{bonjour}, je reviens vers vous une dernière fois au sujet du site préparé pour {entreprise}.

Je garde la démo en ligne jusqu'au {jour}, ensuite je la retire. Si vous voulez la garder ou changer quelque chose, répondez-moi simplement ici.`,
  modele_email: `{bonjour},

Je vous ai envoyé un message au sujet d'un exemple de site préparé pour {entreprise}. Vous ne l'avez peut-être pas vu, le voici :
{lien}

Est-ce qu'il vous ressemble ? Votre avis m'intéresse.

Abdel, créateur de sites pour artisans`,
  modele_relance: `{bonjour}, je reviens vers vous au sujet de la démo de site préparée pour {entreprise} :
{lien}

Avez-vous pu la regarder ? Si ce n'est pas pour vous, répondez « non » et je ne vous recontacte plus.`,
  modele: `{bonjour},

Quand quelqu'un a un problème chez lui, il cherche vite un {métier} sur son téléphone et appelle celui qui lui inspire confiance. En cherchant {entreprise}, je n'ai pas trouvé de site où voir votre travail et vous appeler directement.

J'ai donc préparé un aperçu à votre nom :
{lien_demo}

Est-ce qu'il vous ressemble ? Votre avis m'intéresse.

Abdel, créateur de sites pour artisans`,
  modele_site: `{bonjour},

{métier} {zone} : c'est un travail qui mérite d'être bien montré. En visitant votre site, je me suis dit qu'il ne vous mettait pas assez en valeur.

J'ai donc préparé un aperçu plus moderne à votre nom :
{lien_demo}

Comparez avec le vôtre, sur votre téléphone ou ordinateur. Qu'est-ce que vous en pensez ?

Abdel, créateur de sites pour artisans`,
};

export const norme = (t) =>
  t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").replace(/\b(sarl|sasu|sas|eurl|ei|eirl|ets|etablissements|entreprise)\b/g, " ")
    .replace(/\s+/g, " ").trim();

// « 06 12 34 56 78 » → « +33612345678 ». null si le numéro n'est pas valable.
export function telephone(saisie) {
  const n = saisie.replace(/\(0\)/g, "").replace(/[\s.\-()/]/g, "").replace(/^00/, "+");
  if (!n) return "";
  const fr = n.match(/^(?:\+33|0)([1-9]\d{8})$/);
  if (fr) return "+33" + fr[1];
  return /^\+(?!33)[1-9]\d{7,14}$/.test(n) ? n : null;
}

const LONGUEURS = { entreprise: 120, prenom: 60, nom: 60, ville: 80, adresse: 160, cp: 10, email: 160, lien_google: 500, google_place_id: 300, infos: 1000, notes: 5000 };

/* Vérifie une fiche, entière (creation) ou en partie. Renvoie { champs, erreurs }. */
export function verifier(d, creation) {
  const champs = {}, erreurs = {};
  for (const [cle, max] of Object.entries(LONGUEURS)) {
    if (d[cle] === undefined) continue;
    const long = cle === "infos" || cle === "notes";
    if (typeof d[cle] !== "string") { erreurs[cle] = "Texte attendu."; continue; }
    const t = d[cle].replace(long ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, " ").trim();
    if (t.length > max) erreurs[cle] = `${max} caractères maximum.`;
    else champs[cle] = t;
  }
  if (d.telephone !== undefined) {
    const t = telephone(String(d.telephone));
    if (t === null) erreurs.telephone = "Numéro incomplet : 10 chiffres attendus.";
    else champs.telephone = t;
  }
  if (champs.email && !/^[^\s@<>"?&]+@[^\s@<>"?&]+\.[^\s@<>"?&]+$/.test(champs.email)) erreurs.email = "Adresse email incomplète.";
  if (champs.email) champs.email = champs.email.toLowerCase();
  if (champs.lien_google && !/^https:\/\/([a-z0-9-]+\.)*(google\.(com|fr)|goo\.gl)\//i.test(champs.lien_google)) erreurs.lien_google = "Collez un lien Google Maps.";
  if (d.site !== undefined) {
    const t = String(d.site).trim(), hote = URL.parse(/^https?:\/\//i.test(t) ? t : "https://" + t)?.hostname || "";
    if (!t) champs.site = "";
    else if (hote.length <= 100 && /^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/.test(hote)) champs.site = hote; // l'adresse seule, sans la page
    else erreurs.site = "Adresse incomplète, par exemple : plomberie-martin.fr";
  }
  if (d.services !== undefined) {
    if (!Array.isArray(d.services) || d.services.some((s) => !Object.hasOwn(SERVICES, s))) erreurs.services = "Service inconnu.";
    else if (!d.services.length) erreurs.services = "Cochez au moins un service."; // vide en base veut dire « tous »
    else champs.services = d.services.length === Object.keys(SERVICES).length ? "" : d.services.join(",");
  }
  if (d.activite !== undefined) ACTIVITES.includes(d.activite) ? champs.activite = d.activite : erreurs.activite = "Activité inconnue.";
  if (d.source !== undefined) SOURCES.includes(d.source) ? champs.source = d.source : erreurs.source = "À choisir.";
  if (d.statut !== undefined) Object.hasOwn(STATUTS, d.statut) ? champs.statut = d.statut : erreurs.statut = "Statut inconnu.";
  if (d.siret !== undefined) /^(\d{14})?$/.test(d.siret) ? champs.siret = d.siret : erreurs.siret = "Numéro inconnu.";
  if (d.relance_le !== undefined) {
    const j = String(d.relance_le || "");
    if (!j) champs.relance_le = null;
    else if (/^20\d\d-\d\d-\d\d$/.test(j) && !isNaN(new Date(j)) && new Date(j).toISOString().startsWith(j)) champs.relance_le = j;
    else erreurs.relance_le = "Date incomplète.";
  }
  if (d.site_verifie !== undefined) champs.site_verifie = d.site_verifie ? 1 : 0;
  for (const cle of ["entreprise", "ville"])
    if ((creation || d[cle] !== undefined) && !champs[cle] && !erreurs[cle]) erreurs[cle] = "À remplir.";
  if (creation && !champs.source && !erreurs.source) erreurs.source = "À choisir.";
  if (champs.entreprise !== undefined) champs.nom_norme = norme(champs.entreprise) || champs.entreprise.toLowerCase();
  if (champs.ville !== undefined) champs.ville_norme = norme(champs.ville);
  return { champs, erreurs };
}

// Date du jour à Paris, « 2026-12-24 » : le compteur du jour repart à minuit chez vous.
export const jourParis = (date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(new Date(date));

// « 2026-12-24 » + 2 → « 2026-12-28 » : une relance ne tombe jamais un samedi ou un dimanche.
export function jourPlus(jour, n) {
  const d = new Date(jour + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// Une cellule qui commence par = + - @ serait exécutée comme une formule par un tableur.
export const celluleCsv = (v) => {
  const t = String(v ?? "");
  return `"${(/^[=+\-@\t\r]/.test(t) ? "'" + t : t).replace(/"/g, '""')}"`;
};

// Annuaires et réseaux : ils parlent de tout le monde, ce n'est jamais son site.
const ANNUAIRES = /(^|\.)(pagesjaunes|mappy|pappers|societe|linkedin|facebook|instagram|youtube|google|bing|hoodspot|europages|guide-artisan|qualit-enr|infogreffe|verif|houzz|leboncoin|travaux|starofservice|habitatpresto|e-pro|meilleur-artisan|depanneo|justacote|manageo|tavily|wikipedia|annuairefrancais|cylex|118712|118000|yelp|trustpilot|lefigaro)\.[a-z]+$/;
/* Résultats du moteur de recherche → un site par ligne, avec tout ce qui a été lu dessus. */
export function parHote(resultats) {
  const hotes = new Map();
  for (const { url, content } of resultats || []) {
    const hote = URL.parse(url)?.hostname.replace(/^www\./, "");
    if (hote && /^([a-z0-9-]+\.)+[a-z]{2,}$/.test(hote) && !ANNUAIRES.test(hote)) hotes.set(hote, `${hotes.get(hote) || ""} ${content || ""}`.slice(0, 6000));
  }
  return [...hotes].map(([hote, texte]) => ({ hote, texte }));
}
