import { aFaire, ecrire, estFixe, etape, liensEnvoi, lisible, variante } from "./message.js";
import { certifies, inscrits, localiser } from "./registre.js";
import { siteDe, sitesDe } from "./sites.js";

const page = document.getElementById("page");
const annonce = document.getElementById("annonce");
let ctx;          // réglages, listes et compteur du jour
let filtre = { texte: "", statut: "" };
let recherche = { ville: "Sainte-Geneviève-des-Bois", rayon: "10", type: "rge", site: "sans" };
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

/* ---------- Liste ---------- */
async function liste() {
  const n = ++rendu;
  const [prospects, c] = await Promise.all([api("prospects"), api("contexte")]);
  if (n !== rendu) return;
  ctx = c;
  const zone = el("ul", { className: "fiches" });
  const compte = el("p", { className: "doux" });
  function afficher() {
    const t = filtre.texte.toLowerCase();
    const vus = prospects.filter((p) => (!filtre.statut || p.statut === filtre.statut) && `${p.entreprise} ${p.ville} ${p.prenom} ${p.nom} ${p.telephone} ${lisible(p.telephone)}`.toLowerCase().includes(t));
    compte.textContent = pluriel(vus.length, "prospect");
    zone.replaceChildren(...vus.map((p) => el("li", {}, el("a", { href: "#/p/" + p.id },
      el("span", { className: "fiche-nom" }, p.entreprise),
      el("span", { className: "doux" }, p.ville),
      el("span", { className: "statut s-" + p.statut }, ctx.statuts[p.statut]),
      el("span", { className: "doux visite" }, p.derniere_visite ? "Vu le " + quand(p.derniere_visite) : "Pas encore vu")))));
    if (!vus.length) zone.append(el("li", { className: "vide" }, prospects.length ? "Aucun prospect ne correspond." : el("span", {}, "Aucun prospect pour l'instant. ", el("a", { href: "#/ajouter" }, "Ajouter le premier"), " ou ", el("a", { href: "#/chercher" }, "chercher des plombiers"))));
  }
  /* À faire aujourd'hui */
  const faire = aFaire(prospects, ctx.jour, jourDe, Number(ctx.reglages.relances_max)), reste = Math.max(0, Number(ctx.reglages.limite_jour) - ctx.envoyes);
  const groupe = (titre, liste, detail, aide) => {
    if (!liste.length) return null;
    const lignes = (n) => liste.slice(0, n).map((p) => el("li", {}, el("a", { href: "#/p/" + p.id },
      el("span", { className: "fiche-nom" }, p.entreprise), el("span", { className: "doux" }, p.ville), el("span", { className: "doux visite" }, detail(p)))));
    const ul = el("ul", { className: "fiches" }, lignes(3));
    return el("section", { className: "groupe" }, el("h3", {}, `${titre} (${liste.length})`), aide && el("p", { className: "doux" }, aide), ul,
      liste.length > 3 && el("button", { type: "button", className: "bouton", onclick: (e) => { ul.replaceChildren(...lignes(liste.length)); e.currentTarget.remove(); } }, `Voir les ${liste.length}`));
  };
  const groupes = [
    groupe("Ont vu leur démo", faire.vus, (p) => "Vu le " + quand(p.derniere_visite), "C'est le bon moment pour les appeler."),
    groupe("À relancer", faire.relances, (p) => (p.relance_le < ctx.jour ? "Prévu " + enLettres(p.relance_le) : "Aujourd'hui")),
    groupe("Premier message à envoyer", faire.envoyer, (p) => lisible(p.telephone) || p.email, reste ? `Encore ${pluriel(reste, "nouveau contact").replace("nouveau contacts", "nouveaux contacts")} possible${reste > 1 ? "s" : ""} aujourd'hui.` : "Limite du jour atteinte : à faire demain."),
    groupe("À vérifier", faire.verifier, (p) => lisible(p.telephone) || "Sans téléphone"),
  ].filter(Boolean);
  page.replaceChildren(
    el("h1", {}, "À faire aujourd'hui"),
    ...(groupes.length ? groupes : [el("p", { className: "vide" }, prospects.length ? "Rien à faire pour l'instant." : "Votre liste du jour apparaîtra ici.")]),
    el("h2", { className: "tous" }, "Tous les prospects"),
    el("p", { className: "jour" }, el("b", {}, `${ctx.envoyes} sur ${ctx.reglages.limite_jour}`), " nouveaux contacts aujourd'hui"),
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

/* ---------- Recherche dans les listes officielles ---------- */
async function chercher() {
  const n = ++rendu;
  ctx ??= await api("contexte");
  if (n !== rendu) return;
  const zone = el("ul", { className: "fiches trouves" }), compte = el("p", { className: "doux", role: "status" });
  const autres = el("div", { className: "actions" });
  const listeEcartes = el("ul", { className: "historique" }), titreEcartes = el("summary"), ecartes = el("details", { hidden: true }, titreEcartes, listeEcartes);
  const suite = el("button", { type: "button", className: "bouton", hidden: true, onclick: action(() => charger(false)) }, "Voir plus de plombiers");
  const ajout = el("button", { type: "button", className: "bouton plein large", onclick: action(ajouterCoches) });
  const barre = el("div", { className: "barre", hidden: true }, ajout);
  const ville = el("input", { name: "ville", value: recherche.ville, required: true, autocomplete: "off", enterKeyHint: "search" });
  const rayon = choix({ 5: "5 km", 10: "10 km", 20: "20 km", 30: "30 km" }, recherche.rayon, { name: "rayon" });
  const type = choix({ rge: "Certifiés, avec téléphone (conseillé)", registre: "Autres, avec salariés, sans téléphone" }, recherche.type, { name: "type" });
  const avec = choix({ sans: "Sans site", avec: "Avec un site à améliorer" }, recherche.site, { name: "site" });
  const bouton = el("button", { className: "bouton plein large", type: "submit" }, "Chercher");
  const coches = () => [...zone.querySelectorAll("input:checked")];
  let code = "", lieu, tous = [], pageLue = 0, fixes = 0, vus = new Set(), numero = 0;

  function compter() {
    const c = coches().length;
    barre.hidden = !c;
    ajout.textContent = "Ajouter " + pluriel(c, "plombier");
  }
  const ligne = (f) => {
    const nom = [el("span", { className: "fiche-nom" }, f.entreprise), el("span", { className: "doux" }, `${f.adresse}, ${f.cp} ${f.ville}`),
      el("span", { className: "doux" }, f.activite), f.telephone && el("span", {}, `${lisible(f.telephone)}${f.portable ? ", portable" : ", fixe"}`), f.site && el("span", {}, f.site.domaine + (f.site.sur ? f.site.vieux ? " : pas adapté au téléphone" : "" : " (à confirmer)")),
      f.site === undefined && !f.etat && el("span", { className: "doux" }, "Site non vérifié, à contrôler vous-même")];
    const carte = el("a", { className: "carte", href: lienCarte(f), target: "_blank", rel: "noopener noreferrer", "aria-label": `Voir ${f.entreprise} sur Google Maps` }, "Voir sur Google Maps");
    const lui = f.site && el("a", { className: "carte", href: `http://${f.site.domaine}/`, target: "_blank", rel: "noopener noreferrer", "aria-label": `Voir le site de ${f.entreprise}` }, "Voir son site");
    if (f.etat) return el("li", {}, el("div", { className: "trouve" }, nom, el("span", { className: "statut" }, f.etat === "refus" ? "Ne plus contacter" : "Déjà ajouté")), carte);
    const li = el("li", {}, el("label", { className: "trouve" }, el("input", { type: "checkbox", onchange: compter }), nom), lui || "", carte);
    li.fiche = f;
    return li;
  };
  async function charger(debut) {
    const moi = debut ? ++numero : numero; // une nouvelle recherche annule la précédente
    const change = () => moi !== numero || n !== rendu;
    if (debut) { pageLue = fixes = 0; tous = []; vus = new Set(); zone.replaceChildren(); autres.replaceChildren(); listeEcartes.replaceChildren(); ecartes.hidden = true; suite.hidden = true; compter(); }
    compte.textContent = "Recherche et vérification en cours…";
    const certifie = recherche.type === "rge", ameliorer = recherche.site === "avec";
    let encore, ajoutes = 0;
    try {
      if (debut) {
        const l = await localiser({ ville: recherche.ville, code });
        if (change()) return;
        lieu = l.centre;
        if (l.autres.length) autres.replaceChildren(el("span", { className: "doux" }, "Une autre ville ?"), ...l.autres.map((a) =>
          el("button", { type: "button", className: "bouton", onclick: action(() => { code = a.code; ville.value = recherche.ville = a.nom.replace(/ \(.*/, ""); return charger(true); }) }, a.nom)));
        if (certifie) tous = await certifies(lieu, recherche.rayon, ameliorer);
        if (change()) return;
      }
      // Une page du registre peut ne contenir que des entreprises écartées : on continue, cinq pages au plus.
      for (let i = 0; i < 5 && ajoutes < 10; i++) {
        const r = certifie ? { fiches: tous.slice(pageLue * 25, pageLue * 25 + 25), suite: tous.length > pageLue * 25 + 25 } : await inscrits(lieu, recherche.rayon, pageLue + 1);
        const neuves = r.fiches.filter((f) => !vus.has(f.siret));
        const etats = neuves.length ? await api("etats", "POST", { fiches: neuves.map(({ siret, entreprise, ville }) => ({ siret, entreprise, ville })) }) : [];
        if (change()) return;
        neuves.forEach((f, k) => { f.etat = etats[k]; });
        const aVoir = neuves.filter((f) => !f.etat);
        const sites = await sitesDe(aVoir, (k) => { if (!change()) compte.textContent = `Recherche de sites internet : ${k} sur ${aVoir.length}…`; });
        if (change()) return;
        pageLue++;
        aVoir.forEach((f, k) => {
          f.site = sites[k];
          if (!f.site?.portable || f.portable) return; // un portable sur son site vaut mieux qu'un fixe : WhatsApp marche
          Object.assign(f, { infos: "Portable lu sur son site.", telephone: f.site.portable, portable: true });
        });
        neuves.forEach((f) => vus.add(f.siret));
        const bons = neuves.filter((f) => !!f.site === ameliorer), sortis = ameliorer ? [] : neuves.filter((f) => f.site);
        const gardes = bons.filter((f) => f.etat || f.portable || !f.telephone); // un fixe ne reçoit pas de WhatsApp
        fixes += bons.length - gardes.length;
        zone.append(...gardes.map(ligne));
        listeEcartes.append(...sortis.map((f) => el("li", {}, el("span", {}, f.entreprise), el("a", { href: `http://${f.site.domaine}/`, target: "_blank", rel: "noopener noreferrer" }, f.site.domaine + (f.site.sur ? "" : " (à confirmer)")))));
        ecartes.hidden = !listeEcartes.children.length;
        titreEcartes.textContent = `${pluriel(listeEcartes.children.length, "plombier")} ${listeEcartes.children.length > 1 ? "écartés" : "écarté"} : site trouvé`;
        ajoutes += gardes.filter((f) => !f.etat).length;
        encore = r.suite;
        if (!encore) break;
      }
    } catch (e) { if (!change()) { compte.textContent = e.message; suite.hidden = !pageLue; } return; }
    suite.hidden = !encore;
    const total = zone.children.length;
    const masques = fixes ? ` ${pluriel(fixes, "autre")} ${fixes > 1 ? "masqués" : "masqué"}\u00a0: numéro fixe seulement.` : "";
    compte.textContent = (total ? `${pluriel(total, "plombier")} ${ameliorer ? "avec un site" : "sans site trouvé"} autour de ${lieu.nom}${encore ? ", il y en a d'autres" : ""}.` : `Aucun plombier ${ameliorer ? "avec" : "sans"} site autour de ${lieu.nom}. Essayez une distance plus grande.`) + masques;
  }
  async function ajouterCoches() {
    const cases = coches(), rates = [];
    let faits = 0;
    for (const c of cases) {
      const li = c.closest("li"), { etat, portable, siteProbable, declare, nomComplet, site, ...f } = li.fiche;
      ajout.textContent = `Ajout ${faits + rates.length + 1} sur ${cases.length}…`;
      try { await api("prospects", "POST", { ...f, site: site?.domaine || "", source: f.email !== undefined ? "Liste officielle des artisans RGE" : "Registre des entreprises" }); faits++; li.replaceWith(ligne({ ...li.fiche, etat: "ajoute" })); }
      catch (e) { rates.push(e.message); if (!e.doublon && !e.erreur) break; if (e.doublon) li.replaceWith(ligne({ ...li.fiche, etat: "ajoute" })); else c.checked = false; }
    }
    compter();
    dire(faits ? `${pluriel(faits, "plombier")} ${faits > 1 ? "ajoutés" : "ajouté"}, à vérifier${rates.length ? `. ${rates.length} en échec : ${rates[0]}` : ""}` : rates[0], !!rates.length);
  }
  const form = el("form", { className: "formulaire recherche", noValidate: true, onsubmit: async (e) => {
    e.preventDefault();
    recherche = Object.fromEntries(new FormData(form));
    code = "";
    bouton.disabled = true;
    try { await charger(true); } finally { bouton.disabled = false; }
  } }, el("label", {}, "Ville ou code postal", ville), el("label", {}, "Distance", rayon), el("label", {}, "Type de plombiers", type), el("label", {}, "Site internet", avec), bouton);
  page.replaceChildren(el("h1", {}, "Chercher des plombiers"),
    el("p", { className: "doux" }, "Seulement des plombiers, d'après leur code officiel et leur nom. Entreprises ouvertes, sans faillite connue, et qui acceptent la prospection. L'outil cherche leur site : vous choisissez ceux qui n'en ont pas, ou ceux dont le site est à améliorer. Google Maps reste à regarder vous-même avant d'ajouter."),
    form, compte, autres, zone, suite, ecartes, barre);
}

/* ---------- Fiche ---------- */
async function fiche(id) {
  const n = ++rendu;
  const [p, c] = await Promise.all([api("prospects/" + id), api("contexte")]);
  if (n !== rendu) return;
  ctx = c;
  afficherFiche(p);
}

const CANAUX = { whatsapp: "WhatsApp", sms: "SMS", email: "email" };
const evenement = (x) => ({ message: () => `Message envoyé par ${CANAUX[x.detail]}`, relance: () => `Relance envoyée par ${CANAUX[x.detail]}`, visite: () => "Démo consultée",
  statut: () => `Statut : ${ctx.statuts[x.detail]}`, creation: () => `Ajouté, trouvé par : ${x.detail}` })[x.type]?.() || x.type;

function afficherFiche(p, texteSaisi) {
  const arret = p.statut === "ne_plus", fini = arret || p.statut === "gagne";
  const plein = !p.message_envoye_le && ctx.envoyes >= Number(ctx.reglages.limite_jour);
  const maj = async (chemin, methode, corps, texte) => {
    let garde = document.getElementById("message")?.value; // un message en cours d'écriture n'est pas perdu
    const ancien = p.lien;
    const nouveau = await api(`prospects/${p.id}${chemin}`, methode, corps);
    if (chemin === "/envoye" || etape(nouveau) !== etape(p)) garde = undefined; // le modèle suivant prend la place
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
  const quoi = etape(p), lettre = variante(p, ctx.reglages);
  const modele = quoi === "libre" ? "" : ecrire(quoi === "relance" ? ctx.reglages.modele_relance : lettre === "S" ? ctx.reglages.modele_site : lettre === "B" ? ctx.reglages.modele_b || ctx.reglages.modele : ctx.reglages.modele, p);
  const ecritAujourdhui = p.dernier_message && jourDe(p.dernier_message) === ctx.jour;
  const epuise = p.relances >= Number(ctx.reglages.relances_max);
  // Pas de relance le jour même, ni avant la date prévue, sauf s'il vient de regarder sa démo.
  const patience = quoi !== "relance" ? "" : epuise ? "Toutes les relances prévues sont faites. Sans réponse, classez-le dans « Prospect perdu »."
    : ecritAujourdhui ? "Vous lui avez écrit aujourd'hui. Attendez au moins demain avant de relancer."
      : p.derniere_visite > p.dernier_message ? "" : !p.relance_le ? "Aucune relance prévue. Choisissez une date dans « Prochaine relance »."
        : p.relance_le > ctx.jour ? `Relance prévue ${enLettres(p.relance_le)}. Rien à envoyer avant.` : "";
  const zone = el("textarea", { id: "message", rows: 11, value: texteSaisi ?? modele });
  const confirmer = el("div", { className: "confirmer", hidden: true });
  const envoi = (canal, titre, manque) => {
    const possible = liensEnvoi(p, "")[canal];
    return el("button", {
      type: "button", className: canal === "whatsapp" ? "bouton plein large" : "bouton", disabled: !possible || plein, title: possible ? "" : manque,
      onclick: () => {
        const url = liensEnvoi(p, zone.value)[canal];
        canal === "whatsapp" ? window.open(url, "_blank", "noopener") : (location.href = url);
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
      patience ? el("p", { className: "attente" }, patience) : [
      el("label", { htmlFor: "message" }, quoi === "premier" ? "Premier message" + (lettre === "S" ? ", site à améliorer" : ctx.reglages.modele_b ? `, version ${lettre}` : "") : quoi === "relance" ? `Relance ${p.relances + 1} sur ${ctx.reglages.relances_max}` : "Votre message"), zone,
      !p.demo_active && el("p", { className: "alerte" }, "Le lien de démo est désactivé : réactivez-le avant d'envoyer."),
      plein && el("p", { className: "alerte" }, `Limite de ${ctx.reglages.limite_jour} nouveaux contacts atteinte pour aujourd'hui.`),
      !p.telephone && !p.email && el("p", { className: "alerte" }, "Ajoutez un téléphone ou un email pour envoyer le message."),
      estFixe(p.telephone) && el("p", { className: "doux" }, "Numéro fixe : WhatsApp et SMS ne marcheront sans doute pas."),
      el("div", { className: "actions" }, envoi("whatsapp", "Ouvrir dans WhatsApp", "Pas de téléphone"), envoi("sms", "SMS", "Pas de téléphone"), envoi("email", "Email", "Pas d'email"),
        el("button", { type: "button", className: "bouton", onclick: action(() => copier(zone.value, "Message copié")) }, "Copier")),
      confirmer]].flat();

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

  /* Notes */
  const notes = el("textarea", { id: "notes", rows: 4, value: p.notes });

  page.replaceChildren(...[
    el("a", { className: "retour", href: "#/" }, "Tous les prospects"),
    el("h1", {}, p.entreprise),
    el("p", { className: "doux" }, `${p.activite}, ${p.ville}`, p.telephone && " · ", p.telephone && el("a", { href: "tel:" + p.telephone }, lisible(p.telephone)), p.site && " · ", p.site && el("a", { href: `http://${p.site}/`, target: "_blank", rel: "noopener noreferrer" }, p.site)),
    verification,
    el("div", { className: "colonnes" },
      el("div", {},
        el("section", {}, el("h2", {}, "Visites de la démo"),
          p.suivi_refuse ? el("p", {}, "Le suivi a été refusé sur la démo : les visites ne sont plus enregistrées.")
            : p.derniere_visite ? el("p", { className: "vue" }, el("b", {}, quand(p.derniere_visite)), `Dernière visite. ${pluriel(p.visites, "visite")} en tout.`)
              : el("p", {}, "Pas encore de visite."),
          !p.suivi_refuse && p.ouvertures > 0 && el("p", { className: "doux" }, `Lien chargé ${p.ouvertures} fois, robots de messagerie compris.`),
          el("button", { type: "button", className: "bouton", onclick: action(() => maj("", "GET", undefined, "À jour")) }, "Actualiser")),
        !aVerifier && el("section", {}, el("h2", {}, "Message"), message)),
      el("div", {},
        el("section", {}, el("label", { htmlFor: "statut", className: "h2" }, "Statut"), statut,
          !aVerifier && el("label", { className: "case" }, el("input", { type: "checkbox", checked: !!p.site_verifie, onchange: action((e) => maj("", "PATCH", { site_verifie: e.target.checked }, "Enregistré")) }), p.site ? "J'ai vérifié : son site est à améliorer" : "J'ai vérifié : pas de site internet"),
          p.message_envoye_le && !fini && p.statut !== "perdu" && !(quoi === "relance" && epuise) && el("label", { className: "date" }, "Prochaine relance", el("input", { type: "date", id: "relance", min: ctx.jour, value: p.relance_le || "", onchange: action((e) => maj("", "PATCH", { relance_le: e.target.value }, e.target.value ? "Date enregistrée" : "Relance retirée")) }))),
        el("section", {}, el("h2", {}, "Lien de démo"),
          el("p", { className: "lien" }, p.demo_active ? p.lien : "Lien désactivé"),
          el("div", { className: "actions" },
            p.demo_active ? [el("a", { className: "bouton", href: p.lien + "&apercu=1", target: "_blank", rel: "noopener" }, "Voir la démo"),
              el("button", { type: "button", className: "bouton", onclick: action(() => copier(p.lien, "Lien copié")) }, "Copier le lien"),
              el("button", { type: "button", className: "bouton", onclick: action(() => maj("/lien", "POST", { action: "desactiver" }, "Lien désactivé")) }, "Désactiver")]
              : !arret && el("button", { type: "button", className: "bouton", onclick: action(() => maj("/lien", "POST", { action: "activer" }, "Lien réactivé")) }, "Réactiver"),
            !arret && el("button", { type: "button", className: "bouton", onclick: action(async () => { if (confirm("Créer un nouveau lien ? L'ancien ne marchera plus, même s'il a déjà été envoyé.")) await maj("/lien", "POST", { action: "regenerer" }, "Nouveau lien créé"); }) }, "Nouveau lien")),
          el("p", { className: "doux" }, "« Voir la démo » n'est pas compté comme une visite. Ouvrir le lien copié, si.")),
        el("section", {}, el("label", { htmlFor: "notes", className: "h2" }, "Notes"), notes,
          el("button", { type: "button", className: "bouton", onclick: action(() => maj("", "PATCH", { notes: notes.value }, "Notes enregistrées")) }, "Enregistrer les notes")),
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
    champ("limite_jour", "Nouveaux contacts par jour", { type: "number", min: 1, max: 50, value: r.limite_jour, inputMode: "numeric" }, "Au-delà, WhatsApp risque de bloquer votre compte."),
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

/* ---------- Clients prêts ---------- */
async function prets() {
  const n = ++rendu;
  const [prospects, c] = await Promise.all([api("prospects"), api("contexte")]);
  if (n !== rendu) return;
  ctx = c;
  const choisis = prospects.filter((p) => p.source === "Sélection vérifiée");
  const attente = aFaire(choisis, ctx.jour, jourDe, Number(ctx.reglages.relances_max)).envoyer.sort((a, b) => b.cree_le.localeCompare(a.cree_le));
  page.replaceChildren(
    el("h1", {}, "Clients prêts"),
    el("p", {}, "Des plombiers vérifiés un par un. Ouvrez une fiche, relisez le message, envoyez."),
    el("p", { className: "jour" }, el("b", {}, `${ctx.envoyes} sur ${ctx.reglages.limite_jour}`), " nouveaux contacts aujourd'hui"),
    attente.length ? el("ul", { className: "fiches prets" }, attente.map((p) => el("li", {}, el("a", { href: "#/p/" + p.id },
      el("span", { className: "fiche-nom" }, p.entreprise),
      el("span", { className: "doux" }, `${p.ville} · ${lisible(p.telephone)}`),
      el("span", { className: "statut" }, p.site ? "Site à améliorer" : "Sans site"),
      el("span", { className: "doux" }, p.notes)))))
      : el("p", { className: "vide" }, choisis.length ? "Tous ont reçu leur message. Demandez les 10 suivants à Claude." : "Aucun client prêt pour l'instant."));
}

/* ---------- Navigation ---------- */
async function aller() {
  const [, vue, id] = location.hash.split("/");
  document.querySelectorAll("nav a").forEach((a) => a.getAttribute("href") === (vue === "p" ? "#/" : "#/" + (vue || "")) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  scrollTo(0, 0);
  const n = rendu + 1;
  try { await (vue === "ajouter" ? ajouter() : vue === "prets" ? prets() : vue === "chercher" ? chercher() : vue === "reglages" ? reglages() : vue === "p" ? fiche(id) : liste()); }
  catch (e) {
    if (n === rendu) page.replaceChildren(el("p", { className: "alerte", role: "alert" }, e.message), el("button", { className: "bouton", onclick: aller }, "Réessayer"));
  }
}
addEventListener("hashchange", aller);
aller();
