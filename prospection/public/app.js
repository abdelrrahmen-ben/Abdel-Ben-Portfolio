import { aFaire, avecRefus, bilan, ecrire, essaiEmail, estFixe, etape, insiste, liensEnvoi, messagePret, lisible, modeleVu, parEmail, saluer, suivi, variante, versWhatsapp } from "./message.js";
import { selectionner } from "./selection.js";
import { siteDe } from "./sites.js";

const page = document.getElementById("page");
const annonce = document.getElementById("annonce");
let ctx;          // réglages, listes et compteur du jour
let filtre = { texte: "", statut: "" };
let rendu = 0;    // ignore la réponse d'une page déjà quittée

/* Crée un élément. Les textes passent toujours par le DOM : une fiche ne peut pas injecter de code. */
function el(balise, props = {}, ...enfants) {
  const n = document.createElement(balise);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k in n && k !== "list") n[k] = v;
    else n.setAttribute(k, v === true ? "" : v);
  }
  n.append(...enfants.flat().filter((e) => e !== null && e !== undefined && e !== false && e !== ""));
  return n;
}

async function api(chemin, methode = "GET", corps) {
  let r;
  try {
    r = await fetch("/api/" + chemin, { method: methode, headers: corps && { "Content-Type": "application/json" }, body: corps && JSON.stringify(corps) });
  } catch { throw new Error("Connexion impossible. Vérifiez internet, ou rechargez la page pour vous reconnecter."); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.erreur || "Accès refusé. Rechargez la page pour vous reconnecter."), d);
  return d;
}

const tactile = () => !matchMedia("(pointer: fine)").matches; // téléphone ou tablette

const heure = () => Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", timeZone: "Europe/Paris" }).format(new Date()));

let minuterie;
function dire(texte, grave) {
  annonce.textContent = texte;
  annonce.className = grave ? "visible grave" : "visible";
  clearTimeout(minuterie);
  minuterie = setTimeout(() => (annonce.className = ""), grave ? 7000 : 3000);
}
// Bloque le bouton pendant l'action : un double appui ne l'exécute pas deux fois.
const action = (fn) => async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  try { await fn(e); } catch (err) { dire(err.message, true); } finally { b.disabled = false; }
};
const quand = (iso) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" }).format(new Date(iso));
const jourDe = (iso) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(new Date(iso)); // « 2026-12-29 »
const enLettres = (jour) => new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(jour + "T12:00:00Z"));
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/* ---------- Aujourd'hui ---------- */
const trier = (prospects) => aFaire(prospects, ctx.jour, jourDe, Number(ctx.reglages.relances_max));
const prets = (prospects) => trier(prospects).envoyer.sort((a, b) => b.cree_le.localeCompare(a.cree_le));
const lignePrete = (p) => el("li", {}, el("a", { href: "#/p/" + p.id },
  el("span", { className: "fiche-nom" }, p.entreprise),
  el("span", { className: "doux" }, [p.prenom, p.ville].filter(Boolean).join(" · ")),
  el("span", { className: "statut" }, p.site ? "Site à améliorer" : "Sans site")));

const ligne = (detail) => (p) => el("li", {}, el("a", { href: "#/p/" + p.id }, el("span", { className: "fiche-nom" }, p.entreprise), el("span", { className: "doux" }, p.ville), el("span", { className: "doux visite" }, detail(p))));
const ligneEmail = ligne((p) => (p.message_envoye_le ? "Pas répondu sur son portable" : p.site ? "Site à améliorer" : "Sans site"));
const groupe = (titre, liste, ligne, aide) => {
  if (!liste.length) return null;
  const ul = el("ul", { className: "fiches" }, liste.slice(0, 3).map(ligne));
  return el("section", { className: "groupe" }, el("h2", {}, titre, el("span", { className: "nombre" }, String(liste.length))), aide && el("p", { className: "doux" }, aide), ul,
    liste.length > 3 && el("button", { type: "button", className: "bouton", onclick: (e) => { ul.replaceChildren(...liste.map(ligne)); e.currentTarget.remove(); } }, `Voir les ${liste.length}`));
};

async function accueil() {
  const n = ++rendu;
  const claude = el("section", { className: "carte-jour", hidden: true });
  const [prospects, c] = await Promise.all([api("prospects"), api("contexte"), suivreClaude(claude)]);
  if (n !== rendu) return;
  ctx = c;
  const faire = trier(prospects), pret = prets(prospects);
  page.replaceChildren(...[
    el("h1", {}, "Aujourd'hui"),
    el("section", { className: "carte-jour" },
      el("p", { className: "compteur" }, el("b", {}, String(ctx.envoyes)), ctx.envoyes > 1 ? " nouveaux contacts" : " nouveau contact"),
      pret.length ? el("a", { className: "bouton plein large", href: "#/p/" + pret[0].id }, "Écrire au prochain client")
        : el("a", { className: "bouton plein large", href: "#/chercher" }, "Rechercher des clients")),
    claude,
    groupe("Liens à couper", faire.couper, ligne((p) => "Annoncé jusqu'au " + enLettres(p.coupure_le)), "Ils n'ont pas répondu au dernier message. Ouvrez la fiche et touchez « Couper le lien »."),
    groupe("Ont vu leur démo", faire.vus, ligne((p) => "Vu le " + quand(p.derniere_visite)), "C'est le bon moment pour leur demander ce qu'ils en pensent."),
    groupe("À relancer", faire.relances, ligne((p) => (p.relance_le < ctx.jour ? "Prévu " + enLettres(p.relance_le) : "Aujourd'hui"))),
    groupe("Clients prêts", pret, lignePrete),
    groupe("À contacter par email", faire.emails, ligneEmail, "Sans portable, ou sans réponse malgré les relances."),
    groupe("À vérifier", faire.verifier, ligne((p) => lisible(p.telephone) || "Sans téléphone")),
  ].filter(Boolean));
}

/* ---------- Suivi : les chiffres, puis les personnes recontactées ---------- */
const MESURES = { messages: "Premiers messages", relances: "Relances", vus: "Démos vues", reponses: "Réponses" };
function mesChiffres(faits) {
  const b = bilan(faits.map((f) => ({ ...f, jour: jourDe(f.le) })), ctx.jour);
  const zone = el("div", { className: "mesures" }), note = el("p", { className: "doux" });
  const montrer = (mois) => {
    const [vu, avant] = mois ? [b.mois, b.moisDernier] : [b.jour, b.hier];
    const comparable = !mois || Object.values(avant).some(Boolean); // rien le mois dernier : pas de fausse hausse
    zone.replaceChildren(...Object.entries(MESURES).map(([cle, titre]) => {
      const ecart = vu[cle] - avant[cle];
      return el("div", {}, el("p", {}, titre), el("b", {}, String(vu[cle])), comparable && el("p", { className: "ecart " + (ecart > 0 ? "hausse" : ecart < 0 ? "baisse" : "") },
        ecart ? `${ecart > 0 ? "▲" : "▼"} ${Math.abs(ecart)} de ${ecart > 0 ? "plus" : "moins"}` : "Pareil"));
    }));
    note.textContent = !mois ? "Comparé à hier, journée entière." : comparable ? "Comparé au mois dernier, arrêté à la même date." : "Pas encore de comparaison : rien d'enregistré le mois dernier à la même date.";
    boutons.forEach((x, i) => x.setAttribute("aria-pressed", String(!!i === mois)));
  };
  const boutons = ["Aujourd'hui", "Ce mois"].map((t, i) => el("button", { type: "button", onclick: () => montrer(!!i) }, t));
  const court = (j) => new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(j + "T12:00:00Z"));
  montrer(false);
  return el("section", { className: "carte-jour" }, el("div", { className: "bascule", role: "group", ariaLabel: "Période" }, boutons), zone, note,
    b.jours.length > 0 && el("details", {}, el("summary", {}, "Jour par jour"), el("table", { className: "jours" },
      el("thead", {}, el("tr", {}, ["Jour", "Messages", "Relances", "Vues", "Rép."].map((t) => el("th", { scope: "col" }, t)))),
      el("tbody", {}, b.jours.map((j) => el("tr", {}, el("th", { scope: "row" }, court(j.jour)), Object.keys(MESURES).map((c) => el("td", {}, String(j[c])))))))));
}

async function suivre() {
  const n = ++rendu;
  const [prospects, c, faits] = await Promise.all([api("prospects"), api("contexte"), api("faits")]);
  if (n !== rendu) return;
  ctx = c;
  const max = Number(ctx.reglages.relances_max), g = suivi(prospects, max);
  const contacts = (p) => `Contacté ${p.relances + 1} fois`;
  const bloc = (titre, liste, detail, aide) => groupe(titre, liste, ligne(detail), aide) || el("section", { className: "groupe" }, el("h2", {}, titre, el("span", { className: "nombre" }, "0")), el("p", { className: "doux" }, aide));
  page.replaceChildren(el("h1", {}, "Suivi"), mesChiffres(faits),
    bloc("Ont répondu", g.repondu, (p) => ctx.statuts[p.statut], "Sur une fiche, touchez « Il a répondu » ou « Il a dit non ». La personne arrive ici."),
    bloc("J'attends leur réponse", g.attente, (p) => `${contacts(p)}, la dernière le ${quand(p.dernier_message)}`, "Vous les avez recontactés. Pas encore de réponse."),
    bloc("Pas répondu", g.silence, (p) => `${contacts(p)}, la dernière le ${quand(p.dernier_message)}`, `Contactés ${max + 1} fois sans réponse. Rien à faire de plus, sauf s'ils regardent encore leur démo : ils reviennent alors dans Aujourd'hui.`));
}

/* ---------- Tous les prospects ---------- */
async function liste() {
  const n = ++rendu;
  const [prospects, c] = await Promise.all([api("prospects"), api("contexte")]);
  if (n !== rendu) return;
  ctx = c;
  const zone = el("ul", { className: "fiches" });
  const compte = el("p", { className: "doux", role: "status" });
  function afficher() {
    const t = filtre.texte.toLowerCase();
    const vus = prospects.filter((p) => (!filtre.statut || p.statut === filtre.statut) && `${p.entreprise} ${p.ville} ${p.prenom} ${p.nom} ${p.telephone} ${lisible(p.telephone)}`.toLowerCase().includes(t));
    compte.textContent = pluriel(vus.length, "prospect");
    zone.replaceChildren(...vus.map((p) => el("li", {}, el("a", { href: "#/p/" + p.id },
      el("span", { className: "fiche-nom" }, p.entreprise),
      el("span", { className: "doux" }, p.ville + (p.derniere_visite ? " · démo vue le " + quand(p.derniere_visite) : "")),
      el("span", { className: "statut s-" + p.statut }, ctx.statuts[p.statut])))));
    if (!vus.length) zone.append(el("li", { className: "vide" }, prospects.length ? "Aucun prospect ne correspond." : "Aucun prospect pour l'instant."));
  }
  page.replaceChildren(
    el("div", { className: "titre" }, el("h1", {}, "Prospects"), el("a", { className: "bouton", href: "#/ajouter" }, "Ajouter")),
    el("div", { className: "filtres" },
      el("label", {}, "Rechercher", el("input", { type: "search", value: filtre.texte, placeholder: "Nom, ville, téléphone", oninput: (e) => { filtre.texte = e.target.value; afficher(); } })),
      el("label", {}, "Statut", choix({ "": "Tous", ...ctx.statuts }, filtre.statut, { onchange: (e) => { filtre.statut = e.target.value; afficher(); } }))),
    compte, zone);
  afficher();
}

const choix = (options, valeur, props) => {
  const s = el("select", props, Object.entries(options).map(([v, t]) => el("option", { value: v }, t)));
  s.value = valeur;
  return s;
};
const lienCarte = (p) => "https://www.google.com/maps/search/?" + new URLSearchParams({ api: 1, query: `${p.entreprise} ${p.cp} ${p.ville}` });
const memes = (t) => Object.fromEntries(t.map((x) => [x, x]));

/* ---------- Formulaire (ajout et modification) ---------- */
function champ(nom, titre, props = {}, aide) {
  const { zone, ...reste } = props;
  return el("div", { className: "champ" }, el("label", { htmlFor: "c-" + nom }, titre),
    el(zone ? "textarea" : "input", { id: "c-" + nom, name: nom, ...reste, "aria-describedby": "e-" + nom }),
    aide && el("p", { className: "doux" }, aide), el("p", { className: "erreur", id: "e-" + nom }));
}
function selection(nom, titre, options, valeur) {
  return el("div", { className: "champ" }, el("label", { htmlFor: "c-" + nom }, titre), choix(options, valeur, { id: "c-" + nom, name: nom, "aria-describedby": "e-" + nom }), el("p", { className: "erreur", id: "e-" + nom }));
}
const casesServices = (p) => el("fieldset", {}, el("legend", {}, "Services montrés sur la démo"),
  Object.entries(ctx.services).map(([id, nom]) => el("label", { className: "case" }, el("input", { type: "checkbox", name: "services", value: id, checked: !p || p.services.includes(id) }), nom)),
  el("p", { className: "erreur", id: "e-services" }));
function montrerErreurs(form, champs) {
  form.querySelectorAll(".erreur").forEach((e) => (e.textContent = ""));
  form.querySelectorAll("[aria-invalid]").forEach((e) => e.removeAttribute("aria-invalid"));
  let premier;
  for (const [nom, texte] of Object.entries(champs || {})) {
    const zone = form.querySelector("#e-" + nom), saisie = form.elements[nom];
    if (!zone) continue;
    zone.textContent = texte;
    if (saisie instanceof Element) { saisie.setAttribute("aria-invalid", "true"); premier ??= saisie; }
  }
  const repli = premier?.closest("details");
  if (repli) repli.open = true;
  premier?.focus();
}

function formulaireFiche(p, envoyer, texteBouton) {
  const v = (n) => p?.[n] ?? "";
  const alerte = el("div", { className: "alerte", role: "alert", hidden: true });
  const bouton = el("button", { className: "bouton plein large", type: "submit" }, texteBouton);
  const form = el("form", { className: "formulaire", noValidate: true },
    champ("entreprise", "Nom de l'entreprise", { value: v("entreprise"), autocomplete: "off", required: true }),
    champ("ville", "Ville", { value: v("ville"), autocomplete: "off", required: true }),
    champ("telephone", "Téléphone", { value: lisible(v("telephone")), type: "tel", inputMode: "tel", autocomplete: "off" }),
    champ("site", "Son site internet, s'il est à améliorer", { value: v("site"), inputMode: "url", autocomplete: "off", autocapitalize: "none" }, "Laissez vide s'il n'a pas de site. Le message s'adapte."),
    selection("source", "Où l'avez-vous trouvé ?", p ? memes(ctx.sources) : { "": "Choisir", ...memes(ctx.sources) }, v("source")),
    el("details", { open: !!p }, el("summary", {}, "Plus d'informations"),
      champ("prenom", "Prénom du responsable", { value: v("prenom"), autocomplete: "off" }),
      champ("nom", "Nom du responsable", { value: v("nom"), autocomplete: "off" }),
      champ("email", "Email professionnel", { value: v("email"), type: "email", inputMode: "email", autocomplete: "off", autocapitalize: "none" }),
      champ("adresse", "Adresse", { value: v("adresse"), autocomplete: "off" }),
      champ("cp", "Code postal", { value: v("cp"), inputMode: "numeric", autocomplete: "off" }),
      selection("activite", "Activité", memes(ctx.activites), v("activite") || ctx.activites[0]),
      casesServices(p),
      champ("lien_google", "Lien de la fiche Google Maps", { value: v("lien_google"), type: "url", autocomplete: "off" }),
      champ("infos", "Informations sur l'entreprise", { value: v("infos"), zone: true, rows: 3 })),
    alerte, bouton);

  async function soumettre(forcer) {
    const d = Object.fromEntries(new FormData(form));
    d.services = new FormData(form).getAll("services");
    if (forcer) d.forcer = true;
    alerte.hidden = true;
    montrerErreurs(form);
    bouton.disabled = true;
    try { await envoyer(d); } catch (e) {
      if (e.champs) montrerErreurs(form, e.champs);
      alerte.replaceChildren(el("p", {}, e.message),
        e.doublon ? el("a", { href: "#/p/" + e.doublon.id }, "Voir sa fiche") : "",
        e.doublon && !e.doublon.certain ? el("button", { type: "button", className: "bouton", onclick: () => soumettre(true) }, "C'est une autre entreprise") : "");
      alerte.hidden = false;
    } finally { bouton.disabled = false; }
  }
  form.addEventListener("submit", (e) => { e.preventDefault(); soumettre(); });
  form.addEventListener("input", ({ target }) => { // l'erreur disparaît dès que le champ est corrigé
    if (!target.hasAttribute("aria-invalid")) return;
    target.removeAttribute("aria-invalid");
    form.querySelector("#e-" + target.name).textContent = "";
  });
  return form;
}

async function ajouter() {
  const n = ++rendu;
  ctx ??= await api("contexte");
  if (n !== rendu) return;
  page.replaceChildren(el("h1", {}, "Ajouter un prospect"),
    el("p", { className: "doux" }, "Ajoutez des plombiers sans site, ou avec un site à améliorer. Le lien de démo est créé en même temps."),
    formulaireFiche(null, async (d) => { const p = await api("prospects", "POST", d); location.hash = "#/p/" + p.id; }, "Ajouter et créer la démo"));
  page.querySelector("input").focus();
}

/* ---------- Rechercher : trouve et vérifie tout seul ---------- */
const VOULUS = 10;
// Mémoire de cet appareil : la ville, et les plombiers déjà écartés, pour ne pas les revérifier chaque jour.
// shortcut: chaque appareil a sa mémoire, la passer dans la base si vous cherchez souvent depuis les deux.
const memoire = (cle, valeur) => { try { return valeur === undefined ? JSON.parse(localStorage.getItem(cle)) : localStorage.setItem(cle, JSON.stringify(valeur)); } catch { return null; } };
const DUREE = 60 * 86400e3; // au bout de deux mois, un plombier écarté peut avoir changé
// La recherche continue si vous changez de page dans l'outil : son affichage est gardé ici.
const chasse = { encours: false, stop: false, zone: el("div", { className: "chasse" }), ecartes: el("ul", { className: "historique" }) };

/* Claude : vérifie les finalistes, et demande l'accord avant de chercher à la place de l'outil. */
let suite; // prochaine lecture de l'avancement
const demander = (corps) => api("claude", "POST", corps);
async function suivreClaude(zone, vu) {
  const c = await api("claude").catch(() => null);
  clearTimeout(suite);
  if (!c?.actif) return;
  const relire = () => suivreClaude(zone, oui), oui = c.reponses.filter((r) => r.verdict === "oui").length;
  if (c.encours) suite = setTimeout(() => { if (zone.isConnected) relire(); }, 15000);
  if (vu !== undefined && oui > vu && vueActive() === "chercher") montrerPrets().catch(() => {});
  const demande = !c.encours && memoire("demande"), fini = c.reponses.length > 0;
  const oublier = () => { memoire("demande", null); relire(); };
  const bouton = (texte, corps, plein = true) => el("button", { type: "button", className: `bouton large${plein ? " plein" : ""}`, onclick: action(async () => { await demander(corps); memoire("demande", null); await relire(); }) }, texte);
  zone.replaceChildren(...[
    c.encours ? el("h2", { role: "status" }, c.relances && !c.enlot ? `Claude prépare ${pluriel(c.relances, "relance")}` : c.chercher ? "Claude cherche des plombiers" : `Claude vérifie ${pluriel(c.enlot, "plombier")}`)
      : demande ? el("h2", {}, "Claude peut-il chercher à la place ?")
        : c.restants ? el("h2", {}, `${pluriel(c.restants, "plombier")} à faire vérifier`) : fini && el("h2", {}, "Claude a fini"),
    c.encours && el("p", { className: "doux" }, "Vous pouvez fermer cette page. Les clients acceptés arrivent dans « Clients prêts »."),
    !c.encours && c.arrete && el("p", { className: "doux" }, "Claude s'est arrêté avant la fin."),
    !c.encours && !demande && c.restants > c.parLot && el("p", { className: "doux" }, `Claude en vérifie ${c.parLot} à la fois, pour ménager votre abonnement. Il continue tout seul matin et après-midi.`),
    demande && el("p", {}, demande.raison),
    demande && el("p", { className: "doux" }, "Cela utilise plus de votre abonnement Claude qu'une simple vérification."),
    demande ? el("div", { className: "choix" }, bouton("Oui, passer par Claude", { chercher: demande.chercher, ville: demande.ville }), el("button", { type: "button", className: "bouton large", onclick: oublier }, "Non"))
      : !c.encours && c.restants > 0 && bouton("Faire vérifier par Claude", {}),
    fini && el("details", {}, el("summary", {}, `${oui} accepté${oui > 1 ? "s" : ""}, ${c.reponses.length - oui} refusé${c.reponses.length - oui > 1 ? "s" : ""}, et pourquoi`),
      el("ul", { className: "historique" }, c.reponses.map((r) => el("li", {}, el("b", {}, `${r.verdict === "oui" ? "Oui" : "Non"} : ${r.entreprise}`), el("span", { className: "doux" }, r.raison))))),
    c.lien && (c.encours || c.arrete) && el("a", { href: c.lien, target: "_blank", rel: "noopener noreferrer" }, "Voir ce que fait Claude"),
  ].filter(Boolean));
  zone.hidden = !zone.childElementCount;
}
// Fin d'une recherche : confie les finalistes à Claude, ou prépare la demande si l'outil n'y arrive pas. Renvoie la phrase à afficher.
async function confier({ finalistes, bloques = [], attente = [], epuise, lieu }, ville, panne) {
  const manque = memoire("canal") === "email" ? false : panne ? bloques.length + finalistes.length < VOULUS : !!epuise && finalistes.length < VOULUS;
  if (panne || manque) memoire("demande", { ville, chercher: manque, raison: panne ? `La recherche est bloquée : ${panne}` : `Il ne reste plus assez de nouveaux plombiers dans la liste officielle autour de ${lieu}.` });
  // D'abord ceux qui peuvent attendre : Claude commence par les derniers reçus. 30 fiches au plus par demande.
  for (let i = 0; i < attente.length; i += 30) await demander({ fiches: attente.slice(i, i + 30), ville, attendre: true }).catch(() => {}); // sinon ils reviennent à la recherche suivante
  const fiches = [...finalistes, ...bloques];
  if (fiches.length) await demander({ fiches, ville, attendre: !!panne });
  return panne ? "La recherche a du mal. Claude vous demande votre accord." : fiches.length ? "Claude les vérifie maintenant. Vous pouvez fermer la page." : attente.length ? `${pluriel(attente.length, "plombier")} en attente : Claude les vérifie à son prochain passage.` : "";
}

async function lancer(ville) {
  const email = memoire("canal") === "email", cle = email ? "ecartesEmail" : "ecartes2"; // écarté faute de portable ne veut pas dire écarté par email
  const ecartes = Object.fromEntries(Object.entries(memoire(cle) || {}).filter(([, le]) => Date.now() - le < DUREE));
  memoire("ville", ville);
  Object.assign(chasse, { encours: true, stop: false });
  chasse.ecartes.replaceChildren();
  const barre = el("progress", { max: VOULUS, value: 0, "aria-label": "Clients trouvés" }), etat = el("p", { role: "status" }), detail = el("p", { className: "doux" });
  const titre = el("summary"), details = el("details", { hidden: true }, titre, chasse.ecartes);
  const arreter = el("button", { type: "button", className: "bouton large", onclick: () => { chasse.stop = true; arreter.disabled = true; arreter.textContent = "Arrêt en cours…"; } }, "Arrêter");
  chasse.zone.replaceChildren(etat, barre, detail, arreter, details);
  etat.textContent = "Je lis les listes officielles…";
  detail.textContent = "Gardez cette page ouverte et l'écran allumé.";
  const veille = await navigator.wakeLock?.request("screen").catch(() => null);
  let fin, trouves = 0;
  const claude = !!ctx.claude;
  try {
    const r = await selectionner({
      ville, voulus: VOULUS, email, api, claude, connus: Object.keys(ecartes), arret: () => chasse.stop, jour: new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris" }).format(new Date()),
      avance: (a) => { etat.textContent = `${pluriel(a.trouves, "client")} ${claude ? "à vérifier" : a.trouves > 1 ? "prêts" : "prêt"} sur ${VOULUS}`; barre.value = a.trouves; detail.textContent = a.nom ? `Je vérifie ${a.nom}. ${pluriel(a.verifies, "plombier")} ${a.verifies > 1 ? "contrôlés" : "contrôlé"}, à ${a.rayon} km au plus.` : `Je lis les listes officielles, à ${a.rayon} km autour de ${a.lieu}…`; },
      ajoute: () => { barre.value = ++trouves; if (vueActive() === "chercher") montrerPrets().catch(() => {}); },
      ecarte: (f, raison, passager) => {
        if (!passager) ecartes[f.siret] = Date.now();
        memoire(cle, ecartes);
        chasse.ecartes.append(el("li", {}, el("a", { href: lienCarte(f), target: "_blank", rel: "noopener noreferrer" }, f.entreprise), el("span", { className: "doux" }, raison)));
        details.hidden = false;
        titre.textContent = `${pluriel(chasse.ecartes.children.length, "plombier")} ${chasse.ecartes.children.length > 1 ? "écartés" : "écarté"}, et pourquoi`;
      },
    });
    fin = r.epuise ? `Il n'y a plus de nouveau plombier à 60 km autour de ${r.lieu}. Essayez une autre ville.` : chasse.stop ? "Recherche arrêtée." : "Relisez chaque message avant de l'envoyer.";
    if (claude) { trouves = r.trouves; fin = (await confier(r, ville)) || fin; }
  } catch (e) {
    fin = e.message;
    if (claude && e.finalistes) try { trouves = e.finalistes.length; fin = await confier(e, ville, e.message); } catch (x) { fin = x.message; }
  }
  veille?.release().catch(() => {});
  chasse.encours = false;
  barre.value = trouves;
  etat.textContent = claude && trouves ? `${pluriel(trouves, "plombier")} à vérifier` : trouves ? `${pluriel(trouves, "nouveau client")} ${trouves > 1 ? "prêts" : "prêt"}`.replace(/nouveau clients/, "nouveaux clients") : "Aucun nouveau client";
  detail.textContent = fin;
  arreter.remove();
  if (vueActive() === "chercher") chercher();
}

let zonePrets;
async function montrerPrets() {
  const zone = zonePrets;
  const [prospects, c] = await Promise.all([api("prospects"), api("contexte")]);
  ctx = c;
  const email = memoire("canal") === "email", attente = email ? trier(prospects).emails : prets(prospects);
  zone.replaceChildren(el("h2", {}, email ? "À contacter par email" : "Clients prêts", el("span", { className: "nombre" }, String(attente.length))),
    email && el("p", { className: "doux" }, "Ceux qui n'ont pas de portable, puis ceux qui n'ont pas répondu 4 jours après leur dernière relance."),
    attente.length ? el("ul", { className: "fiches" }, attente.map(email ? ligneEmail : lignePrete)) : el("p", { className: "vide" }, "Les clients trouvés apparaîtront ici, avec leur message prêt."));
}
async function chercher() {
  const n = ++rendu, zone = el("section", { className: "groupe" }), email = memoire("canal") === "email";
  zonePrets = zone;
  const claude = el("section", { className: "carte-jour", hidden: true });
  await Promise.all([montrerPrets(), suivreClaude(claude)]);
  if (n !== rendu) return;
  const ville = el("input", { name: "ville", value: memoire("ville") || "Sainte-Geneviève-des-Bois", required: true, autocomplete: "off", enterKeyHint: "search" });
  const form = el("form", { className: "lancer", noValidate: true, onsubmit: (e) => { e.preventDefault(); if (chasse.encours) return; form.hidden = bascule.hidden = true; lancer(ville.value.trim()); } },
    el("label", {}, "Autour de", ville), el("button", { className: "bouton plein large", type: "submit" }, `Rechercher ${VOULUS} clients`),
    el("p", { className: "doux" }, `L'outil vérifie que chacun est ouvert, sans faillite connue, ${email ? "avec un email mais sans portable" : "joignable sur un portable"}, et sans site ou avec un site dépassé.`, ctx.claude && " Claude regarde ensuite chacun d'eux et dit oui ou non."));
  form.hidden = chasse.encours;
  const bascule = el("div", { className: "bascule", role: "group", ariaLabel: "Contacter par", hidden: chasse.encours }, [["", "Par WhatsApp"], ["email", "Par email"]].map(([v, t]) =>
    el("button", { type: "button", "aria-pressed": String((memoire("canal") || "") === v), onclick: () => { if (chasse.encours) return; memoire("canal", v); chercher(); } }, t)));
  page.replaceChildren(el("h1", {}, "Rechercher"), el("div", { className: "carte-jour" }, bascule, form, chasse.zone), claude, zone);
}

/* ---------- Fiche ---------- */
async function fiche(id) {
  const n = ++rendu;
  const [p, c, e] = await Promise.all([api("prospects/" + id), api("contexte"), api(`prospects/${id}/reponse`)]);
  if (n !== rendu) return;
  ctx = c; echange = e;
  afficherFiche(p);
}

let echange = {}; // dernier message demandé à Claude pour la fiche ouverte

const CANAUX = { whatsapp: "WhatsApp", sms: "SMS", email: "email" };
const evenement = (x) => ({ message: () => `Message envoyé par ${CANAUX[x.detail]}`, relance: () => `Relance envoyée par ${CANAUX[x.detail]}`, visite: () => "Démo consultée",
  statut: () => `Statut : ${ctx.statuts[x.detail]}`, creation: () => `Ajouté, trouvé par : ${x.detail}` })[x.type]?.() || x.type;

function afficherFiche(p, texteSaisi) {
  const arret = p.statut === "ne_plus", fini = arret || p.statut === "gagne";
  const maj = async (chemin, methode, corps, texte) => {
    let garde = document.getElementById("message")?.value; // un message en cours d'écriture n'est pas perdu
    const ancien = p.lien;
    const nouveau = await api(`prospects/${p.id}${chemin}`, methode, corps);
    if (chemin === "/envoye" || corps?.action === "desactiver" || etape(nouveau) !== etape(p)) garde = undefined; // le modèle suivant prend la place
    if (chemin === "/envoye") echange = {};
    ctx = await api("contexte");
    if (location.hash === "#/p/" + p.id) afficherFiche(nouveau, garde?.replaceAll(ancien, nouveau.lien));
    if (texte) dire(texte);
  };
  const copier = async (texte, dit) => { await navigator.clipboard.writeText(texte); dire(dit); };

  const statut = choix(ctx.statuts, p.statut, {
    id: "statut", onchange: async () => {
      const v = statut.value, corps = { statut: v };
      if (v === "ne_plus" && !confirm(`Ne plus jamais contacter ${p.entreprise} ? Son lien de démo sera coupé et ses coordonnées bloquées.`)) return (statut.value = p.statut);
      if (arret && v !== "ne_plus") {
        if (!confirm(`${p.entreprise} a demandé à ne plus être contacté. Lever ce blocage seulement si cette personne vous l'a demandé, ou si c'était une erreur. Continuer ?`)) return (statut.value = p.statut);
        corps.lever_opposition = true;
      }
      try { await maj("", "PATCH", corps, "Statut enregistré"); } catch (e) { statut.value = p.statut; dire(e.message, true); }
    },
  });

  /* Message */
  const quoi = etape(p), lettre = variante(p, ctx.reglages), dernier = insiste(p), annonce = quoi === "relance" && p.demo_active && p.coupure_le;
  const essai = essaiEmail(p, ctx.jour, jourDe, Number(ctx.reglages.relances_max)), mail = parEmail(p) || essai; // l'email passe devant WhatsApp
  const modeleRelance = essai ? "modele_email" : dernier ? "modele_dernier" : p.derniere_visite ? modeleVu(p) : "modele_relance";
  const brut = quoi === "libre" || annonce ? "" : ecrire(quoi === "relance" ? ctx.reglages[modeleRelance] : lettre === "S" ? ctx.reglages.modele_site : lettre === "B" ? ctx.reglages.modele_b || ctx.reglages.modele : ctx.reglages.modele, { ...p, jour: enLettres(ctx.coupure) }), pret = !annonce && !dernier && messagePret(p), texte = saluer(pret || brut, heure()), modele = mail && texte ? avecRefus(texte) : texte;
  const ecritAujourdhui = p.dernier_message && jourDe(p.dernier_message) === ctx.jour;
  const epuise = p.relances >= Number(ctx.reglages.relances_max);
  // Un conseil, jamais un blocage : c'est vous qui décidez quand relancer.
  const conseil = quoi !== "relance" ? ""
    : annonce ? (p.coupure_le < ctx.jour ? `Vous aviez annoncé sa démo en ligne jusqu'au ${enLettres(p.coupure_le)}. Vous pouvez couper le lien.` : `Dernier message envoyé : sa démo reste en ligne jusqu'au ${enLettres(p.coupure_le)}. Le CRM vous rappellera de couper le lien.`)
    : dernier ? `${p.visites} visites et pas de réponse. Le mieux est de l'appeler. Sinon, voici un dernier message, à envoyer avant de couper le lien.`
    : essai ? "Pas de réponse malgré les relances. Vous pouvez essayer une seule fois par email."
    : p.demo_active && p.derniere_visite > p.dernier_message ? "Il a regardé sa démo : c'est le bon moment pour lui écrire."
    : epuise ? "Toutes les relances prévues sont faites : il est rangé dans Suivi, « Pas répondu »."
      : ecritAujourdhui ? "Vous lui avez déjà écrit aujourd'hui."
        : p.relance_le > ctx.jour ? `Relance prévue ${enLettres(p.relance_le)}.` : "";
  /* Répondre avec l'IA : Claude écrit, vous relisez, vous envoyez. */
  const actuel = location.hash, attenteIA = el("p", { className: "attente", role: "status" }, "Claude écrit votre message. Comptez 30 secondes environ…");
  const guetter = () => setTimeout(async () => {
    if (!attenteIA.isConnected || location.hash !== actuel) return;
    const e = await api(`prospects/${p.id}/reponse`).catch(() => echange); // coupure de réseau : on réessaie
    if (e.attend) return guetter();
    const nouveau = await api("prospects/" + p.id).catch(() => p);
    if (!attenteIA.isConnected) return;
    echange = e;
    afficherFiche(nouveau);
    e.message ? dire("Le message est prêt") : dire("Claude n'a pas répondu. Réessayez.", true);
  }, 2500);
  const demanderIA = (corps) => action(async () => {
    const e = await api(`prospects/${p.id}/reponse`, "POST", corps()), nouveau = await api("prospects/" + p.id);
    if (location.hash !== actuel) return;
    echange = e;
    afficherFiche(nouveau);
  });
  if (echange.attend) guetter();
  const sonTexte = el("textarea", { id: "recu", rows: 3, maxLength: 2000, placeholder: "Collez ou tapez son message ici", value: echange.arrete ? echange.recu : "" });
  const changement = el("input", { id: "changement", maxLength: 500, placeholder: "Trop long. Ou : très bien, garde ce ton.", autocomplete: "off" });
  const repondreIA = ctx.claude && p.message_envoye_le && !echange.attend && el("div", { className: "ia" }, el("label", { htmlFor: "recu" }, "Il vous a répondu ?"), sonTexte,
    el("button", { type: "button", className: "bouton large", onclick: demanderIA(() => ({ recu: sonTexte.value })) }, "Répondre avec l'IA"));
  const modifierIA = ctx.claude && !echange.attend && el("details", { className: "ia", open: !!echange.message }, el("summary", {}, "Corriger l'IA sur ce message"),
    el("label", { htmlFor: "changement" }, "Qu'est-ce qui est bien, ou à changer ?"), changement, el("small", {}, "Elle retient vos remarques pour les prochains messages."),
    el("button", { type: "button", className: "bouton", onclick: demanderIA(() => ({ consigne: changement.value, brouillon: zone.value })) }, "Dire à l'IA"));
  let dernierCanal = p.telephone && !mail ? "whatsapp" : "email";
  const zone = el("textarea", { id: "message", rows: quoi === "relance" && p.derniere_visite && !dernier && !mail && !pret ? 4 : 11, value: texteSaisi ?? (echange.message ? saluer(echange.message, heure()) : modele) });
  const confirmer = el("div", { className: "confirmer", hidden: true });
  const envoi = (canal, titre, manque) => {
    const possible = liensEnvoi(p, "")[canal];
    return el("button", {
      type: "button", className: canal === (mail ? "email" : "whatsapp") ? "bouton plein large" : "bouton", disabled: !possible, title: possible ? "" : manque,
      onclick: () => {
        const gmail = canal === "email" && !tactile(); // ordinateur : Gmail sur le web ; téléphone : l'app d'email
        const url = liensEnvoi(p, zone.value, tactile())[gmail ? "gmail" : canal];
        (canal === "whatsapp" && !tactile()) || gmail ? window.open(url, "_blank", "noopener") : (location.href = url);
        dernierCanal = canal;
        if (quoi !== "premier") return; // le bouton « Personne recontactée » est déjà affiché
        confirmer.replaceChildren(el("p", {}, "Le message est-il parti ?"),
          el("button", { type: "button", className: "bouton plein", onclick: action(() => maj("/envoye", "POST", { canal, variante: lettre }, "Envoi enregistré")) }, "C'est envoyé"),
          el("button", { type: "button", className: "bouton", onclick: () => (confirmer.hidden = true) }, "Pas encore"));
        confirmer.hidden = false;
      },
    }, titre);
  };
  const message = fini ? el("p", { className: "alerte" }, arret ? "Cette personne ne veut plus être contactée. Aucun message n'est proposé." : "C'est votre client : plus de message de prospection.")
    : [p.dernier_message && el("p", {}, `Dernier message envoyé le ${quand(p.dernier_message)}${p.relances ? `, ${pluriel(p.relances, "relance")}` : ""}.`),
      quoi === "relance" && el("div", { className: "actions" },
        el("button", { type: "button", className: "bouton", onclick: action(() => maj("", "PATCH", { statut: "discussion" }, "Relances arrêtées")) }, "Il a répondu"),
        el("button", { type: "button", className: "bouton", onclick: action(async () => { if (confirm(`${p.entreprise} a dit non ? Vous ne pourrez plus lui écrire et son lien sera coupé.`)) await maj("", "PATCH", { statut: "ne_plus" }, "Ne sera plus contacté"); }) }, "Il a dit non")),
      conseil && el("p", { className: "attente" }, conseil),
      echange.attend ? attenteIA : repondreIA,
      echange.message && el("p", { className: "attente" }, "Claude a écrit ce message. Relisez-le avant de l'envoyer.", echange.conseil && el("span", { className: "conseil" }, echange.conseil)),
      pret && !echange.message && el("p", { className: "attente" }, "Claude a écrit ce message pour cette personne. Relisez-le avant de l'envoyer."),
      el("label", { htmlFor: "message" }, quoi === "premier" ? "Premier message" + (lettre === "S" ? ", site à améliorer" : ctx.reglages.modele_b ? `, version ${lettre}` : "") : annonce ? "Votre message" : dernier ? "Dernier message" : quoi === "relance" ? `Relance ${p.relances + 1}${epuise ? "" : ` sur ${ctx.reglages.relances_max}`}` : "Votre message"), zone, modifierIA,
      !p.demo_active && el("p", { className: "alerte" }, "Le lien de démo est désactivé : réactivez-le avant d'envoyer."),
      !p.telephone && !p.email && el("p", { className: "alerte" }, "Ajoutez un téléphone ou un email pour envoyer le message."),
      estFixe(p.telephone) && !mail && el("p", { className: "doux" }, "Numéro fixe : WhatsApp et SMS ne marcheront sans doute pas."),
      el("div", { className: "actions" }, mail ? envoi("email", "Ouvrir l'email") : [envoi("whatsapp", "Ouvrir dans WhatsApp", "Pas de téléphone"), envoi("sms", "SMS", "Pas de téléphone"), envoi("email", "Email", "Pas d'email")],
        el("button", { type: "button", className: "bouton", onclick: action(() => copier(zone.value, "Message copié")) }, "Copier le message")),
      quoi === "premier" ? confirmer : el("button", { type: "button", className: "bouton large", onclick: action(() => maj("/envoye", "POST", { canal: dernierCanal, variante: lettre, dernier: dernier && zone.value.includes(enLettres(ctx.coupure)) }, "Recontact enregistré")) }, "Personne recontactée"),
      (dernier || annonce) && el("button", { type: "button", className: "bouton danger large", onclick: action(async () => { if (confirm(`Couper le lien de ${p.entreprise} ? La personne verra la démo générale, sans son nom. Vous pourrez réactiver le lien.`)) await maj("/lien", "POST", { action: "desactiver" }, "Lien coupé"); }) }, "Couper le lien")];

  /* Prospect venu du registre : téléphone et absence de site à vérifier avant d'écrire */
  const aVerifier = p.statut === "a_verifier";
  const numeroVu = champ("telephone", "Téléphone", { value: lisible(p.telephone), type: "tel", inputMode: "tel", autocomplete: "off" });
  const siteVu = el("p", { role: "status" }, "Recherche d'un site internet…"), numeroNote = el("p", { className: "doux" });
  const adresse = champ("site", "Son site internet, s'il est à améliorer", { value: p.site, inputMode: "url", autocomplete: "off", autocapitalize: "none" }, "Si l'adresse est remplie, le message parle de son site. Vide : le message dit qu'il n'en a pas.");
  if (aVerifier) siteDe({ ...p, declare: p.site }).then((site) => {
    const saisie = adresse.querySelector("input"), numero = numeroVu.querySelector("input");
    if (site?.sur && !saisie.value) saisie.value = site.domaine;
    if (site?.portable && estFixe(p.telephone || "+331") && numero.value === lisible(p.telephone)) {
      numero.value = site.portable;
      numeroNote.textContent = `Portable lu sur son site${p.telephone ? `, à la place du ${lisible(p.telephone)}` : ""}. Vérifiez que c'est bien le sien.`;
    }
    siteVu.replaceChildren(...(site
    ? [el("b", {}, site.sur ? "Elle a déjà un site : " : "Elle a peut-être un site : "), el("a", { href: `http://${site.domaine}/`, target: "_blank", rel: "noopener noreferrer" }, site.domaine), site.vieux ? ". Il n'est pas adapté au téléphone." : "."]
    : [site === null ? "Aucun site trouvé par l'outil. Regardez quand même sa fiche Google Maps." : "La recherche de site n'a pas abouti. Vérifiez vous-même."]));
  });
  const verification = aVerifier && el("form", { className: "verification", noValidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    try { await maj("", "PATCH", { telephone: f.elements.telephone.value, site: f.elements.site.value, activite: f.elements.activite.value, services: new FormData(f).getAll("services"), site_verifie: true }, "Vérifié : le message est prêt"); }
    catch (err) { montrerErreurs(f, err.champs); dire(err.message, true); }
  } }, el("h2", {}, "À vérifier avant d'écrire"),
    el("p", {}, "Ouvrez sa fiche Google Maps. Elle est bien plombier et ouverte, sans site ou avec un site à améliorer ? Lisez ses avis, puis cochez seulement ce qu'elle fait."),
    siteVu,
    el("div", { className: "actions" }, el("a", { className: "bouton", href: lienCarte(p), target: "_blank", rel: "noopener noreferrer" }, "Voir sur Google Maps"),
    el("a", { className: "bouton", href: "https://www.google.com/search?" + new URLSearchParams({ q: `${p.entreprise} plombier ${p.ville}` }), target: "_blank", rel: "noopener noreferrer" }, "Chercher sur Google")),
    selection("activite", "Activité", memes(ctx.activites), p.activite), casesServices(p),
    el("p", { className: "doux" }, "Cases préparées d'après ses certifications et son nom. Fuite, salle de bain et débouchage sont supposés : décochez-les si besoin."),
    numeroVu, numeroNote, adresse,
    el("div", { className: "actions" }, el("button", { className: "bouton plein", type: "submit" }, "C'est vérifié, enregistrer"),
      el("button", { type: "button", className: "bouton", onclick: action(() => maj("", "PATCH", { statut: "perdu" }, "Classé perdu")) }, "Pas plombier, fermée ou site déjà bien")));

  /* Après l'envoi : le client suivant, sans repasser par la liste */
  const suivant = !fini && ecritAujourdhui && el("button", { type: "button", className: "bouton plein large", onclick: action(async () => {
    const tous = await api("prospects"), [prochain] = p.email_le && p.email_le === p.dernier_message ? trier(tous).emails : prets(tous);
    location.hash = prochain ? "#/p/" + prochain.id : "#/chercher";
  }) }, "Client suivant");

  /* Notes */
  const notes = el("textarea", { id: "notes", rows: 4, value: p.notes });

  page.replaceChildren(...[
    el("a", { className: "retour", href: "#/" }, "Retour"),
    el("h1", {}, p.entreprise),
    el("p", { className: "doux" }, [`${p.prenom} ${p.nom}`.trim(), p.activite, p.ville, lisible(p.telephone).replaceAll(" ", "\u00a0")].filter(Boolean).join(" · ")),
    el("div", { className: "actions contacts" }, p.telephone && el("a", { className: "bouton", href: "tel:" + p.telephone }, "Appeler"),
      p.telephone && p.message_envoye_le && !arret && !parEmail(p) && el("a", { className: "bouton", href: versWhatsapp(p.telephone, tactile()), target: tactile() ? "" : "_blank", rel: "noopener noreferrer" }, "Conversation WhatsApp"),
      !aVerifier && el("a", { className: "bouton", href: lienCarte(p), target: "_blank", rel: "noopener noreferrer" }, "Google Maps"),
      p.site && el("a", { className: "bouton", href: `http://${p.site}/`, target: "_blank", rel: "noopener noreferrer" }, "Son site")),
    verification,
    el("div", { className: "colonnes" },
      el("div", {}, !aVerifier && el("section", {}, el("h2", {}, "Message"), message, suivant)),
      el("div", {},
        el("section", {}, el("h2", {}, "Visites de la démo"),
          p.suivi_refuse ? el("p", {}, "Le suivi a été refusé sur la démo : les visites ne sont plus enregistrées.")
            : p.derniere_visite ? el("p", { className: "vue" }, el("b", {}, quand(p.derniere_visite)), `Dernière visite. ${pluriel(p.visites, "visite")} en tout.`)
              : el("p", {}, "Pas encore de visite."),
          !p.suivi_refuse && p.ouvertures > 0 && el("p", { className: "doux" }, `Lien chargé ${p.ouvertures} fois, robots de messagerie compris.`),
          el("button", { type: "button", className: "bouton", onclick: action(() => maj("", "GET", undefined, "À jour")) }, "Actualiser")),
        el("section", {}, el("label", { htmlFor: "statut", className: "h2" }, "Statut"), statut,
          !aVerifier && el("label", { className: "case" }, el("input", { type: "checkbox", checked: !!p.site_verifie, onchange: action((e) => maj("", "PATCH", { site_verifie: e.target.checked }, "Enregistré")) }), p.site ? "J'ai vérifié : son site est à améliorer" : "J'ai vérifié : pas de site internet"),
          p.message_envoye_le && !fini && p.statut !== "perdu" && !(quoi === "relance" && epuise) && el("label", { className: "date" }, "Prochaine relance", el("input", { type: "date", id: "relance", min: ctx.jour, value: p.relance_le || "", onchange: action((e) => maj("", "PATCH", { relance_le: e.target.value }, e.target.value ? "Date enregistrée" : "Relance retirée")) }))),
        el("section", {}, el("label", { htmlFor: "notes", className: "h2" }, "Notes"), notes,
          el("button", { type: "button", className: "bouton", onclick: action(() => maj("", "PATCH", { notes: notes.value }, "Notes enregistrées")) }, "Enregistrer les notes")),
        el("details", {}, el("summary", {}, "Lien de démo"),
          el("p", { className: "lien" }, p.demo_active ? p.lien : "Lien désactivé"),
          el("div", { className: "actions" },
            p.demo_active ? [el("a", { className: "bouton", href: p.lien + "&apercu=1", target: "_blank", rel: "noopener" }, "Voir la démo"),
              el("button", { type: "button", className: "bouton", onclick: action(() => copier(p.lien, "Lien copié")) }, "Copier le lien"),
              el("button", { type: "button", className: "bouton", onclick: action(() => maj("/lien", "POST", { action: "desactiver" }, "Lien désactivé")) }, "Désactiver")]
              : !arret && el("button", { type: "button", className: "bouton", onclick: action(() => maj("/lien", "POST", { action: "activer" }, "Lien réactivé")) }, "Réactiver"),
            !arret && el("button", { type: "button", className: "bouton", onclick: action(async () => { if (confirm("Créer un nouveau lien ? L'ancien ne marchera plus, même s'il a déjà été envoyé.")) await maj("/lien", "POST", { action: "regenerer" }, "Nouveau lien créé"); }) }, "Nouveau lien")),
          el("p", { className: "doux" }, "« Voir la démo » n'est pas compté comme une visite. Ouvrir le lien copié, si.")),
        el("details", { ontoggle: async (e) => {
          const d = e.currentTarget;
          if (!d.open || d.dataset.lu) return;
          d.dataset.lu = "oui";
          try { d.append(el("ul", { className: "historique" }, (await api(`prospects/${p.id}/historique`)).map((x) => el("li", {}, el("span", { className: "doux" }, quand(x.le)), el("span", {}, evenement(x)))))); }
          catch (err) { delete d.dataset.lu; d.open = false; dire(err.message, true); }
        } }, el("summary", {}, "Historique")),
        el("details", { className: "modifier" }, el("summary", {}, "Modifier les informations"),
          p.lien_google && el("p", {}, el("a", { href: p.lien_google, target: "_blank", rel: "noopener noreferrer" }, "Voir la fiche Google Maps")),
          formulaireFiche(p, async (d) => { const x = await api("prospects/" + p.id, "PATCH", d); afficherFiche(x); dire("Informations enregistrées"); }, "Enregistrer"),
          el("p", { className: "doux" }, "Ajouté le " + quand(p.cree_le)),
          el("button", { type: "button", className: "bouton danger", onclick: action(async () => { if (confirm(`Supprimer définitivement ${p.entreprise} et son historique ?`)) { await api("prospects/" + p.id, "DELETE"); location.hash = "#/"; dire("Prospect supprimé"); } }) }, "Supprimer ce prospect")))),
  ].filter(Boolean));
}

/* ---------- Réglages ---------- */
async function reglages() {
  const n = ++rendu;
  let scores, programme;
  [ctx, scores, programme] = await Promise.all([api("contexte"), api("comparaison"), fetch("/widget.js").then((r) => (r.ok ? r.text() : ""))]); // lu d'avance : l'iPhone ne copie que juste après le toucher
  if (n !== rendu) return;
  const r = ctx.reglages, petit = scores.length < 2 || scores.some((s) => s.envoyes < 30);
  const form = el("form", { className: "formulaire", noValidate: true },
    champ("duree_mois", "Durée de conservation, en mois", { type: "number", min: 1, max: 36, value: r.duree_mois, inputMode: "numeric" }, "Sans activité pendant cette durée, un prospect est supprimé automatiquement. Les clients gagnés sont gardés."),
    champ("modele", "Modèle s'il n'a pas de site", { zone: true, rows: 12, value: r.modele }, "Mots remplacés : {métier}, {entreprise}, {ville}, {zone} (« à Lyon »), {prenom}, {bonjour}, {lien_demo}. Gardez votre nom."),
    champ("modele_site", "Modèle s'il a déjà un site", { zone: true, rows: 12, value: r.modele_site }, "Utilisé quand l'adresse de son site est remplie sur la fiche."),
    champ("modele_b", "Deuxième version à comparer (facultatif)", { zone: true, rows: 8, value: r.modele_b }, "Si vous la remplissez, un prospect sur deux environ la reçoit. Changez une seule chose entre les deux versions."),
    champ("relance_jours", "Jours d'attente avant une relance", { type: "number", min: 1, max: 30, value: r.relance_jours, inputMode: "numeric" }, "Les relances ne tombent jamais le week-end."),
    champ("relances_max", "Nombre de relances", { type: "number", min: 0, max: 3, value: r.relances_max, inputMode: "numeric" }, "Elles s'arrêtent dès que la personne répond ou refuse."),
    champ("modele_relance", "Modèle de relance", { zone: true, rows: 8, value: r.modele_relance }),
    el("button", { className: "bouton plein large", type: "submit" }, "Enregistrer"));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    montrerErreurs(form);
    try { ctx = await api("contexte", "PUT", Object.fromEntries(new FormData(form))); dire("Réglages enregistrés"); }
    catch (err) { montrerErreurs(form, err.champs); dire(err.message, true); }
  });
  const resultats = (r.modele_b || scores.some((s) => s.variante !== "A")) && el("section", {}, el("h2", {}, "Comparaison des messages"),
    scores.length ? el("table", {}, el("thead", {}, el("tr", {}, ["Version", "Envoyés", "Démo vue", "Intéressés"].map((t) => el("th", { scope: "col" }, t)))),
      el("tbody", {}, scores.map((s) => el("tr", {}, el("th", { scope: "row" }, s.variante === "S" ? "Site à améliorer" : s.variante), [s.envoyes, s.vus, s.interets].map((v) => el("td", {}, String(v))))))) : el("p", {}, "Aucun message envoyé pour l'instant."),
    petit && el("p", { className: "doux" }, "Trop peu d'envois pour conclure : attendez au moins 30 messages de chaque version."));
  page.replaceChildren(...[el("h1", {}, "Réglages"), form, resultats,
    el("section", {}, el("h2", {}, "Raccourci iPhone"), el("p", {}, "Vos chiffres du jour depuis l'écran d'accueil. Ce code ne donne ni les noms ni les numéros."),
      el("button", { type: "button", className: "bouton", onclick: action(async (e) => {
        const zone = e.currentTarget.nextElementSibling;
        if (!confirm("Créer un code ? S'il en existe déjà un, il ne marchera plus.")) return;
        const { code } = await api("code", "POST", {});
        const copier = (nom, t) => el("div", { className: "a-copier" }, el("span", { className: "doux" }, nom), el("code", {}, t),
          el("button", { type: "button", className: "bouton", "aria-label": "Copier : " + nom, onclick: action(async () => { await navigator.clipboard.writeText(t); dire("Copié"); }) }, "Copier"));
        zone.replaceChildren(el("p", {}, "Ce code ne sera plus affiché. Gardez cette page ouverte jusqu'à la fin."), copier("Adresse", location.origin + "/chiffres"), copier("Code", code),
          el("ol", {}, ["Ouvrez l'application Raccourcis, puis touchez +.", "Ajoutez l'action « Obtenir le contenu de l'URL » et collez l'adresse.", "Dépliez cette action. Dans En-têtes, ajoutez un en-tête : clé Code, valeur le code copié.",
            "Ajoutez l'action « Afficher le contenu ».", "Nommez le raccourci « Mes prospects ».", "Sur l'écran d'accueil, ajoutez le widget Raccourcis et choisissez « Mes prospects »."].map((t) => el("li", {}, t))));
      }) }, "Créer mon code"), el("div", { role: "status" })),
    el("section", {}, el("h2", {}, "Widget iPhone"), el("p", {}, "Vos quatre chiffres affichés sur l'écran d'accueil. Touchez le widget pour les actualiser. Il utilise le même code que votre raccourci : n'en créez pas de nouveau."),
      el("button", { type: "button", className: "bouton", disabled: !programme, onclick: action(async () => { await navigator.clipboard.writeText(programme); dire("Programme copié"); }) }, "Copier le programme"),
      el("ol", {}, ["Installez l'application gratuite Scriptable depuis l'App Store.", "Touchez « Copier le programme » ci-dessus.", "Dans Scriptable, touchez +, collez, puis nommez le script « Mes prospects ».",
        "Dans Raccourcis, ouvrez votre raccourci et copiez le code écrit dans En-têtes (Headers).", "Revenez dans Scriptable, touchez ▶ et collez ce code.",
        "Sur l'écran d'accueil, ajoutez le widget Scriptable, format moyen.", "Appuyez longtemps dessus, touchez Modifier le widget (Edit Widget) et choisissez « Mes prospects » dans Script."].map((t) => el("li", {}, t)))),
    el("section", {}, el("h2", {}, "Vos données"), el("p", {}, "Un fichier avec tous vos prospects, à ouvrir dans Numbers ou Excel."),
      el("a", { className: "bouton", href: "/api/export", download: "" }, "Télécharger mes prospects"))].filter(Boolean));
}

/* ---------- Navigation ---------- */
const vueActive = () => { const v = location.hash.split("/")[1] || ""; return v === "prets" ? "chercher" : v; };
const VUES = { "": accueil, chercher, suivi: suivre, prospects: liste, ajouter, reglages };
async function aller() {
  const vue = vueActive(), id = location.hash.split("/")[2], onglet = "#/" + ({ p: "prospects", ajouter: "prospects" }[vue] ?? vue);
  document.querySelectorAll("nav a").forEach((a) => a.getAttribute("href") === onglet ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  scrollTo(0, 0);
  const n = rendu + 1;
  try { await (vue === "p" ? fiche(id) : (VUES[vue] || accueil)()); }
  catch (e) {
    if (n === rendu) page.replaceChildren(el("p", { className: "alerte", role: "alert" }, e.message), el("button", { className: "bouton", onclick: aller }, "Réessayer"));
  }
}
addEventListener("hashchange", aller);
document.getElementById("actualiser").addEventListener("click", () => location.reload());
// Retour sur l'application : les listes se remettent à jour. Jamais une fiche ni un formulaire, pour ne rien effacer.
addEventListener("visibilitychange", () => {
  const message = document.getElementById("message"); // fiche ouverte l'après-midi, envoyée le soir
  if (!document.hidden && message) message.value = saluer(message.value, heure());
});
/* iPhone : au retour des SMS ou de WhatsApp, la barre du bas reste parfois coincée à la hauteur du clavier.
   On ferme le clavier en partant, et on force l'écran à se replacer en revenant. */
const replacer = () => {
  const barre = document.querySelector(".entete");
  barre.style.display = "none"; void barre.offsetHeight; barre.style.display = "";
  scrollBy(0, 1); scrollBy(0, -1);
};
addEventListener("visibilitychange", () => { if (document.hidden) document.activeElement?.blur(); else if (tactile()) { replacer(); setTimeout(replacer, 400); } });
addEventListener("visibilitychange", () => { if (!document.hidden && ["", "suivi"].includes(vueActive())) VUES[vueActive()]().catch((e) => dire(e.message, true)); });
aller();
