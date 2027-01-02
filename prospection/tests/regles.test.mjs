import { ordre } from "../outils/ajouter-prets.mjs";
import { domaines, morte, numeroDe, officiels, parleDe, peutEtre, portableDe, porteSonNom, siteDe } from "../public/sites.js";
// node --test tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { celluleCsv, jourParis, jourPlus, norme, parHote, telephone, verifier, REGLAGES } from "../src/regles.js";
import { aFaire, ecrire, estFixe, etape, suivi, variante, liensEnvoi, lisible, bilan, insiste, avecRefus, essaiEmail, parEmail, messagePret, aPreparer, saluer, modeleVu } from "../public/message.js";
import { juger, preparer } from "../public/selection.js";
import { autorise, connexion } from "../src/acces.js";
import { casse, certifiee, metier, patron, plombier, horsBodacc } from "../public/registre.js";

test("téléphone", () => {
  for (const t of ["06 12 34 56 78", "0612345678", "+33 6 12 34 56 78", "0033612345678", "+33 (0)6.12.34.56.78"]) assert.equal(telephone(t), "+33612345678");
  assert.equal(telephone(""), "");
  for (const t of ["06 12", "abc", "+3361234"]) assert.equal(telephone(t), null);
  assert.equal(lisible("+33612345678"), "06 12 34 56 78");
  assert.ok(estFixe("+33478000000") && !estFixe("+33612345678"));
});
test("doublons : accents et forme juridique ignorés", () => assert.equal(norme("SARL Plomberie Hélène"), norme("plomberie  helene")));
test("fiche : champs obligatoires, champs inconnus écartés", () => {
  assert.deepEqual(Object.keys(verifier({}, true).erreurs).sort(), ["entreprise", "source", "ville"]);
  const { champs, erreurs } = verifier({ entreprise: "A", ville: "Lyon", source: "Rencontre", id: "x", demo_code: "x", suivi_refuse: 1 }, true);
  assert.deepEqual(erreurs, {});
  assert.ok(!("id" in champs) && !("demo_code" in champs) && !("suivi_refuse" in champs));
  assert.ok(verifier({ lien_google: "javascript:alert(1)" }).erreurs.lien_google);
  assert.ok(verifier({ lien_google: "https://google.com.evil.fr/x" }).erreurs.lien_google);
  assert.ok(!verifier({ lien_google: "https://maps.app.goo.gl/abc" }).erreurs.lien_google);
});
test("message : rien d'inventé, aucune accolade, liens complets", () => {
  const p = { entreprise: "Dupont & Fils", prenom: "", ville: "Lyon", lien: "https://plomberie.abdelben.fr/?prospect=abc", telephone: "+33612345678", email: "a@b.fr" };
  const t = ecrire(REGLAGES.modele, p);
  assert.match(t, /cherche vite un artisan sur/); // activité absente : la phrase reste juste
  assert.match(t, /En cherchant Dupont & Fils, je n'ai pas trouvé/);
  for (const [activite, ville, debut] of [["Plombier", "Lyon", "Plombier à Lyon : c'est"], ["Plombier chauffagiste", "Les Ulis", "Plombier chauffagiste aux Ulis :"], ["Plombier", "Le Mans", "Plombier au Mans :"], ["Plombier", "", "Plombier : c'est"]])
    assert.ok(ecrire(REGLAGES.modele_site, { ...p, activite, ville }).includes("\n\n" + debut), debut);
  for (const m of [REGLAGES.modele, REGLAGES.modele_site, REGLAGES.modele_relance, REGLAGES.modele_email]) for (const f of [p, { lien: p.lien }]) {
    const x = ecrire(m, f);
    assert.doesNotMatch(x, /[{}]|undefined|null| {2}/); assert.ok(x.includes("\n" + p.lien));
  }
  const l = liensEnvoi(p, t);
  assert.equal(new URL(l.whatsapp).searchParams.get("text"), t);
  assert.equal(decodeURIComponent(l.sms.split("&body=")[1]), t);
  for (const [url, cle] of [[l.email, "body"], [l.gmail, "body"]]) assert.equal(new URL(url).searchParams.get(cle), t + "\n\nSi ce n'est pas pour vous, répondez simplement non et je ne vous écrirai plus.");
  assert.equal(new URL(l.gmail).searchParams.get("to"), "a@b.fr");
});
test("jour de Paris et export", () => {
  assert.equal(jourParis("2026-12-24T23:30:00Z"), "2026-12-25");
  assert.equal(celluleCsv("=1+1"), `"'=1+1"`);
  assert.equal(celluleCsv('a"b'), '"a""b"');
});
test("connexion : seul le bon mot de passe ouvre, et la session ne se falsifie pas", async () => {
  const env = { MOT_DE_PASSE: "un-long-mot-de-passe", ESSAIS: { limit: async () => ({ success: true }) } };
  const essai = (mdp, e = env, Origin = "https://crm") => connexion(new Request("https://crm/connexion", { method: "POST", headers: { Origin }, body: new URLSearchParams({ mdp }) }), e);
  const entre = (Cookie, e = env, quand) => autorise(new Request("https://crm/", { headers: Cookie ? { Cookie } : {} }), e, quand);
  const ok = await essai("un-long-mot-de-passe"), biscuit = ok.headers.get("Set-Cookie").split(";")[0];
  assert.equal(ok.status, 303);
  assert.match(ok.headers.get("Set-Cookie"), /Secure; HttpOnly; SameSite=Lax/);
  assert.equal(await entre(biscuit), true);
  assert.equal(await entre("a=b; " + biscuit + "; c=d"), true);
  assert.equal(await entre(biscuit, env, Date.now() + 31 * 86400e3), false);
  assert.equal(await entre(biscuit.replace(/=\d/, "=9")), false);
  assert.equal(await entre(biscuit, { ...env, MOT_DE_PASSE: "un-autre-long-mot-de-passe" }), false);
  assert.equal(await entre(""), false);
  assert.equal(await entre(biscuit, {}), false);
  for (const faux of ["", "non", "un-long-mot-de-passe2"]) assert.equal((await essai(faux)).status, 401);
  assert.equal((await essai("un-long-mot-de-passe", env, "https://pirate")).status, 403);
  assert.equal((await essai("court", { ...env, MOT_DE_PASSE: "court" })).status, 503);
  assert.equal((await essai("un-long-mot-de-passe", { ...env, ESSAIS: { limit: async () => ({ success: false }) } })).status, 429);
});
test("registre : noms lisibles", () => {
  for (const [a, b] of [["MLS PLOMBERIE DE L'EST", "MLS Plomberie de l'Est"], ["SOS FUITE D'EAU - ENERGIA", "SOS Fuite d'Eau - Energia"], ["N.C.H. ET ASSOCIES", "N.C.H. et Associes"], ["LES GAZ ET CIE", "Les Gaz et CIE"], ["FABRICE MARTEL", "Fabrice Martel"], ["DEBOUCHAGE 7", "Debouchage 7"]]) assert.equal(casse(a, true), b);
  assert.equal(casse("GEX"), "Gex");
  assert.equal(casse("VILLEFRANCHE-SUR-SAONE"), "Villefranche-sur-Saone");
});
test("métier : seulement des plombiers, services prouvés", () => {
  const pac = "Pompe à chaleur : chauffage", gaz = "Chaudière condensation ou micro-cogénération gaz ou fioul";
  for (const [nom, code, d, oui] of [["NICU INSTAL", "43.22B", [pac], false], ["NICU INSTAL", "43.22A", [pac, "Isolation des murs par l'extérieur"], false], ["IDEAL PAC", "43.22A", [pac], false], ["AIVIA ENERGY", "43.22A", [], false],
    ["ARTISAN CHAUFFAGE PLOMBERIE ENERGIE PLUS", "43.22B", [pac], true], ["SARL HACQUARD", "43.22A", [gaz], true], ["RUIZ", "43.22A", [pac], true]]) assert.equal(plombier(nom, code, d), oui, nom);
  assert.deepEqual(metier("SARL HACQUARD", [gaz]), { activite: "Plombier chauffagiste", services: ["fuite", "chaudiere", "salle-de-bain", "debouchage"] });
  assert.deepEqual(metier("RUIZ", [pac]).services, ["fuite", "salle-de-bain", "debouchage"]);
  assert.equal(metier("PLOMBERIE LUC").activite, "Plombier");
  assert.ok(verifier({ services: [] }).erreurs.services);
});
test("certifiés : téléphone ou email exigé, portable d'abord, site déclaré gardé", () => {
  const l = { siret: "12345678901234", nom_entreprise: "SANTOS PLOMBERIE", adresse: "1 RUE DU PUITS", code_postal: "91700", commune: "SAINTE-GENEVIEVE-DES-BOIS", telephone: "01 60 00 00 00 / 06 39 98 12 34", email: "a@orange.fr", site_internet: "https://www.qualit-enr.org/entreprises/x" };
  assert.deepEqual(certifiee(l), { siret: l.siret, entreprise: "Santos Plomberie", ville: "Sainte-Genevieve-des-Bois", cp: "91700", adresse: "1 Rue du Puits", telephone: "06 39 98 12 34", email: "a@orange.fr", portable: true, siteProbable: false, declare: "" });
  assert.equal(certifiee({ ...l, site_internet: "http://www.santos.fr/accueil" }).declare, "www.santos.fr");
  assert.equal(certifiee({ ...l, telephone: "", email: "" }), null);
  assert.deepEqual([certifiee({ ...l, telephone: "" })].map((x) => [x.telephone, x.portable, x.email]), [["", false, "a@orange.fr"]]);
  assert.equal(certifiee({ ...l, email: "contact@santos.fr", telephone: "0639981234" }).siteProbable, true);
  assert.equal(certifiee({ ...l, email: "illisible" }).email, "");
});
test("Bodacc : liquidation ou radiation écarte, radiation annulée non", () => {
  const f = ["111111111", "222222222", "333333333", "444444444"].map((s) => ({ siret: s + "00011" }));
  const a = (n, familleavis, typeavis = "annonce") => ({ registre: [n, n.replace(/(...)(?=.)/g, "$1 ")], familleavis, typeavis });
  assert.deepEqual(horsBodacc(f, [a("111111111", "collective"), a("222222222", "radiation"), a("333333333", "radiation", "annulation"), a("333333333", "radiation")]), [f[2], f[3]]);
});
test("relances : jamais le week-end, date vérifiée", () => {
  assert.equal(jourPlus("2026-12-24", 2), "2026-12-28"); // jeudi + 2 = samedi, donc lundi
  assert.equal(jourPlus("2026-12-28", 4), "2027-01-01");
  assert.equal(verifier({ relance_le: "2026-12-29" }).champs.relance_le, "2026-12-29");
  assert.equal(verifier({ relance_le: "" }).champs.relance_le, null);
  for (const j of ["2026-02-31", "demain", "2026-13-01"]) assert.ok(verifier({ relance_le: j }).erreurs.relance_le);
  assert.doesNotMatch(ecrire(REGLAGES.modele_relance, { entreprise: "A", prenom: "", ville: "Lyon", lien: "https://x" }), /[{}]/);
});
test("à faire aujourd'hui : chaque prospect dans un seul groupe, le bon", () => {
  const p = (o) => ({ id: "0", telephone: "+33612345678", email: "", statut: "message_envoye", message_envoye_le: "2026-12-20T10:00:00Z", dernier_message: "2026-12-20T10:00:00Z", derniere_visite: null, relance_le: null, relances: 0, ...o });
  const l = {
    vu: p({ statut: "demo_consultee", derniere_visite: "2026-12-21T10:00:00Z", relance_le: "2026-12-20" }), vuAvant: p({ statut: "demo_consultee", derniere_visite: "2026-12-19T10:00:00Z" }),
    due: p({ relance_le: "2026-12-29" }), tard: p({ relance_le: "2026-12-26" }), plusTard: p({ relance_le: "2026-12-30" }), ecrit: p({ relance_le: "2026-12-29", dernier_message: "2026-12-29T08:00:00Z" }),
    neuf: p({ statut: "demo_generee", message_envoye_le: null, dernier_message: null }), muet: p({ statut: "demo_generee", message_envoye_le: null, dernier_message: null, telephone: "" }),
    fini: p({ relance_le: "2026-12-29", relances: 2 }), averif: p({ statut: "a_verifier", message_envoye_le: null, dernier_message: null }), non: p({ statut: "ne_plus" }), parle: p({ statut: "discussion", relance_le: "2026-12-29" }),
  };
  const g = aFaire(Object.values(l), "2026-12-29", jourParis, 2);
  assert.deepEqual(g, { couper: [], vus: [l.vu], relances: [l.tard, l.due, l.parle], envoyer: [l.neuf], emails: [], verifier: [l.averif] });
  assert.deepEqual([l.neuf, l.due, l.parle].map(etape), ["premier", "relance", "libre"]);
});
test("portable lu sur un site", () => {
  for (const h of ['<a href="tel:+33639981234">Appeler</a>', "Tél : 01 60 00 00 00 ou 06.39.98.12.34", "+33 (0)6 39 98 12 34", "06&nbsp;39&nbsp;98&nbsp;12&nbsp;34"]) assert.equal(portableDe(h), "06 39 98 12 34", h);
  for (const h of ["01 60 00 00 00", "06 12 34 56 78", "07 00 00 00 00", "SIRET 80639981234567", "<script>0639981234</script>", ""]) assert.equal(portableDe(h), "", h);
});
test("site à améliorer : adresse nettoyée, message à part, sans prétendre qu'il n'a pas de site", () => {
  assert.equal(verifier({ site: " https://www.Santos-91.fr/contact?x=1 " }).champs.site, "www.santos-91.fr");
  assert.equal(verifier({ site: "" }).champs.site, "");
  for (const s of ["santos", "http://127.0.0.1", "javascript:alert(1)", "a b.fr"]) assert.ok(verifier({ site: s }).erreurs.site, s);
  assert.equal(variante({ id: "1a", variante: "", site: "x.fr" }, { modele_b: "x" }), "S");
  assert.ok(REGLAGES.modele_site.includes("{lien_demo}") && !REGLAGES.modele_site.includes("pas trouvé de site"));
});
test("comparaison : version stable, A sans deuxième message", () => {
  assert.equal(variante({ id: "1a", variante: "" }, { modele_b: "" }), "A");
  assert.equal(variante({ id: "1a", variante: "" }, { modele_b: "x" }), "B");
  assert.equal(variante({ id: "2a", variante: "" }, { modele_b: "x" }), "A");
  assert.equal(variante({ id: "1a", variante: "A" }, { modele_b: "x" }), "A");
});
test("sites : adresses probables et preuve que la page est la sienne", () => {
  const f = { entreprise: "SARL Santos & Fils", cp: "91700", ville: "Sainte-Genevieve-des-Bois", siret: "12345678900011", telephone: "06 39 98 12 34", email: "contact@santos.fr" };
  const d = domaines(f);
  assert.equal(d[0], "santos.fr");
  for (const x of ["santosetfils.fr", "santos-et-fils.com", "santos-et-fils-91.fr", "santos-et-fils91.fr", "santosetfilsplomberie.fr"]) assert.ok(d.includes(x), x);
  assert.ok(domaines({ ...f, email: "santos.plomberie@orange.fr" }).includes("santosplomberie.fr"));
  assert.ok(!domaines({ ...f, email: "a@orange.fr" }).includes("orange.fr"));
  for (const h of ["Tél. <b>06.39.98.12.34</b>", "+33 6 39 98 12 34", "SIREN 123 456 789", "Plombier à Sainte Geneviève des Bois", "Chauffagiste 91700"]) assert.ok(parleDe(h, f), h);
  for (const h of ["Plombier à Metz", "Sainte-Geneviève-des-Bois, mairie", "Domaine à vendre", ""]) assert.ok(!parleDe(h, f), h);
  assert.ok(!parleDe("Domaine à vendre", { ...f, telephone: "" }));
});
test("liste officielle : son nom ou ses initiales, le plus proche d'abord", () => {
  const liste = ["jjrplomberiechauffage", "jrplomberie", "santos-plomberie-chauffage91", "santos-plomberie75", "santos-plomberie33", "dossantosplomberie", "plomberie91", "longjumeau-plomberie", "mls-plomberie"];
  const jjr = { entreprise: "Jeanne-Rose Jeremy", nomComplet: "JEREMY JEANNE-ROSE", ville: "Longjumeau", cp: "91160" };
  assert.deepEqual(officiels(liste, jjr), [{ domaine: "jjrplomberiechauffage.fr", exact: false, note: 3 }]);
  const santos = officiels(liste, { entreprise: "Santos Plomberie Chauffage", ville: "Villemoisson", cp: "91360" });
  assert.deepEqual(santos.map((x) => [x.domaine, x.exact]), [["santos-plomberie-chauffage91.fr", true], ["santos-plomberie75.fr", true], ["dossantosplomberie.fr", false]]);
  assert.deepEqual(officiels(liste, { entreprise: "Plomberie Service", ville: "Longjumeau", cp: "91160" }), []);
  assert.equal(officiels(["stb-cvc", "stbe-chaudronnerie"], { entreprise: "STB", ville: "Paris", cp: "75019" })[0].domaine, "stb-cvc.fr");
  assert.equal(officiels(liste, { entreprise: "MLS Plomberie", ville: "Metz", cp: "57000" })[0].domaine, "mls-plomberie.fr");
});
test("numéro sur la page : écrit ou dans le lien d'appel, la ville ne suffit pas", () => {
  const f = { telephone: "06 39 98 12 34", siret: "12345678900011" };
  for (const h of ["06.39.98.12.34", '<a href="tel:+33639981234">Appeler</a>', "SIREN 123 456 789"]) assert.ok(numeroDe(h, f), h);
  for (const h of ["Plombier à Longjumeau", '<img src="0639981234.jpg">', ""]) assert.ok(!numeroDe(h, f), h);
  assert.ok(!numeroDe("Plombier", {}));
});
test("nom exact et métier sans son numéro : à confirmer, sauf un homonyme d'un autre département", () => {
  const f = { entreprise: "CPC", cp: "77150" };
  assert.ok(peutEtre("Climatisation, Seine-et-Marne (77)", "cpc-climatisation.fr", f));
  assert.ok(!peutEtre("Plombier à Saint-Marcel (27)", "cpc-plomberie.fr", f));
  assert.ok(peutEtre("Plomberie", "plombedy.fr", { entreprise: "Plombedy", cp: "78320" }));
  assert.ok(!peutEtre("Domaine à vendre", "plombedy.fr", { entreprise: "Plombedy", cp: "78320" }));
});

test("clients prêts : portable et note obligatoires, apostrophes protégées", () => {
  const d = { entreprise: "L'Eau d'Ici", ville: "Lyon", telephone: "06 12 34 56 78", siret: "12345678900011", prenom: "Luc", notes: "Vérifié" };
  assert.match(ordre(d), /'L''Eau d''Ici'/);
  assert.throws(() => ordre({ ...d, telephone: "01 12 34 56 78" }), /portable/);
  assert.throws(() => ordre({ ...d, notes: "" }), /vérifié/);
  assert.throws(() => ordre({ ...d, prenom: undefined }), /prénom/);
});

test("premier message : prénom du dirigeant, ou rien s'il manque", () => {
  for (const m of [REGLAGES.modele, REGLAGES.modele_site]) {
    assert.ok(ecrire(m, { prenom: "Luc" }).startsWith("Bonjour Luc,\n"));
    assert.ok(ecrire(m, {}).startsWith("Bonjour,\n"));
  }
});

test("patron : le président ou le gérant, rien si l'on hésite", () => {
  const p = (prenoms, nom, qualite, type_dirigeant = "personne physique") => ({ prenoms, nom, qualite, type_dirigeant });
  assert.deepEqual(patron([p("JULIEN PAUL", "PEREZ (PEREZ)", "Gérant")]), { prenom: "Julien", nom: "Perez" });
  assert.equal(patron([p("LAETITIA", "ALVES", "Directeur Général"), p("OLIVIER", "ALVES", "Président de SAS")]).prenom, "Olivier");
  assert.equal(patron([p("PAWEL PIOTR", "WYRAZIK", null)]).prenom, "Pawel");
  assert.equal(patron([p("A", "X", "Gérant"), p("B", "X", "Gérant")]).prenom, "");
  assert.equal(patron([p(undefined, "HOLDING", "Président", "personne morale")]).prenom, "");
  assert.equal(patron(undefined).prenom, "");
});
test("recherche automatique : dans le doute, écarté", () => {
  const f = { siret: "12345678901234", entreprise: "Dupont Plomberie", ville: "Lyon", portable: true, telephone: "06 39 98 12 34", services: ["fuite"], activite: "Plombier", prenom: "Luc" };
  assert.ok(juger(f, null).ok);
  assert.ok(!juger(f, undefined).ok && juger(f, undefined).passager);
  assert.ok(juger(f, undefined).avoir && !juger({ ...f, portable: false }, undefined).avoir); // Claude reprend une vérification ratée
  assert.ok(!juger(f, { domaine: "a.fr", sur: false }).ok);
  assert.ok(!juger(f, { domaine: "a.fr", sur: true, vieux: false }).ok);
  assert.ok(juger(f, { domaine: "a.fr", sur: true, vieux: true }).ok);
  assert.ok(!juger({ ...f, portable: false }, null).ok);
  const mail = { ...f, portable: false, telephone: "", email: "a@orange.fr" };
  assert.ok(!juger(mail, null).ok && juger(mail, null, true).ok && !juger({ ...mail, email: "" }, null, true).ok && !juger(mail, { domaine: "a.fr", sur: true, vieux: false }, true).ok);
  assert.deepEqual(verifier(preparer(mail, null, "", "27/12/2026"), true).erreurs, {}); assert.match(preparer(mail, null, "", "x").notes, /Pas de portable connu/);
  const fixe = { ...f, portable: false, telephone: "01 60 00 00 00" }, site = { domaine: "a.fr", sur: true, vieux: true, portable: "06 39 98 12 35" };
  assert.ok(juger(fixe, site).ok);
  const { champs, erreurs } = verifier(preparer(fixe, site, juger(fixe, site).raison, "27/12/2026"), true);
  assert.deepEqual(erreurs, {});
  assert.equal(champs.telephone, "+33639981235"); assert.equal(champs.site, "a.fr"); assert.equal(champs.site_verifie, 1);
});
test("recherche web : annuaires écartés, nom reconnu dans l'adresse, nom commercial essayé", () => {
  assert.deepEqual(parHote([{ url: "https://www.pagesjaunes.fr/x", content: "a" }, { url: "https://fr.mappy.com/x" }, { url: "https://www.jjr.fr/a", content: "un" }, { url: "https://jjr.fr/b", content: "deux" }, { url: "pas une adresse" }]).map((x) => [x.hote, x.texte.trim()]), [["jjr.fr", "un deux"]]);
  assert.ok(porteSonNom("jjrplomberiechauffage.fr", { entreprise: "Jeanne-Rose Jeremy", nomComplet: "JEREMY JEANNE-ROSE" }));
  assert.ok(porteSonNom("eco-roy.fr", { entreprise: "ROY Consulting", nomComplet: "ROY CONSULTING (ECO ROY)" }));
  assert.ok(!porteSonNom("oceaneplomberie.fr", { entreprise: "Plomberie Perez Julien" }));
  assert.ok(domaines({ entreprise: "ROY Consulting", nomComplet: "ROY CONSULTING (ECO ROY)", cp: "75012", email: "" }).includes("eco-roy.fr"));
});

test("adresse achetée sans site : page d'attente reconnue, vrai site gardé", () => {
  for (const x of ["<title>x</title><h1>Site en construction</h1>", "Ce site n&rsquo;est pas là. Site non installé", "Le domaine exemple.fr est à vendre", "Apache2 Debian Default Page: It works!", "Index of /"]) assert.ok(morte(x), x);
  for (const x of ["", "Dupont Plomberie, plombier à Lyon, 06 39 98 12 34", "Plombier à Lyon. ".repeat(100) + "Page galerie : site en construction"]) assert.ok(!morte(x), x.slice(0, 40));
});

/* sites : { adresse: page, ou "lente" }. web : réponses du moteur, une par essai ; un nombre est une panne. */
async function cherche(f, sites, web) {
  const vrai = globalThis.fetch, rep = (corps, entetes) => new Response(typeof corps === "string" ? corps : JSON.stringify(corps), { headers: entetes });
  globalThis.fetch = async (url, o) => {
    if (url === "/noms-fr.txt") return rep("rien-du-tout");
    if (url === "/api/web") { const r = web.length > 1 ? web.shift() : web[0]; return typeof r === "number" ? new Response("{}", { status: r }) : rep(r); }
    if (url === "/api/page") { const h = sites[JSON.parse(o.body).domaine]; return h === "lente" ? rep("", { "X-Page": "lente" }) : rep(h || "", { "X-Page": h ? "lue" : "absente" }); }
    return rep({ Answer: sites[new URL(url).searchParams.get("name")] === undefined ? [] : [{ type: 1 }] });
  };
  try { return await siteDe({ entreprise: "VUL Pro", nomComplet: "", ville: "Maule", cp: "78580", email: "", declare: "", siret: "81918104100032", telephone: "06 39 98 12 34", ...f }); } finally { globalThis.fetch = vrai; }
}
test("vérification impossible : un homonyme lent ou un site mort ne bloque plus", async () => {
  assert.equal(await cherche({}, { "vulpro.com": "lente" }, [[]]), null);
  assert.deepEqual(await cherche({}, { "vulpro.com": "lente" }, [[{ hote: "vulpro.com", texte: "" }]]), { domaine: "vulpro.com", sur: false });
  assert.equal(await cherche({}, {}, [502, []]), null); // le moteur répond au deuxième essai
  assert.equal(await cherche({}, {}, [502]), undefined);
  await assert.rejects(cherche({}, {}, [429]), (e) => e.arret);
  assert.equal(await cherche({ declare: "vul-plomberie.fr" }, {}, [[]]), null); // l'adresse n'existe plus
  assert.equal(await cherche({ declare: "vul-plomberie.fr" }, { "vul-plomberie.fr": "Site en construction" }, [[]]), null);
  assert.deepEqual(await cherche({ declare: "vul-plomberie.fr" }, { "vul-plomberie.fr": "" }, [[]]), { domaine: "vul-plomberie.fr", sur: false }); // à Claude de regarder
});

test("suivi : chaque personne contactée est rangée une seule fois", () => {
  const p = (id, statut, relances, message_envoye_le = "2026-12-20") => ({ id, statut, relances, message_envoye_le, dernier_message: message_envoye_le });
  const g = suivi([p("neuf", "demo_generee", 0, null), p("un", "message_envoye", 0), p("deux", "demo_consultee", 1), p("trois", "demo_consultee", 2), p("oui", "discussion", 2), p("non", "ne_plus", 1), p("jamais", "ne_plus", 0, null), p("perdu", "perdu", 2)], 2);
  assert.deepEqual(Object.values(g).map((l) => l.map((x) => x.id)), [["oui", "non"], ["deux"], ["trois"]]);
});

test("chiffres : jour, veille, mois dernier à la même date, une personne par démo vue", () => {
  const f = (type, id, jour) => ({ type, id, jour });
  const b = bilan([f("messages", "a", "2027-01-01"), f("messages", "b", "2027-01-01"), f("relances", "a", "2026-12-31"), f("vus", "a", "2027-01-01"), f("vus", "a", "2027-01-01"),
    f("messages", "c", "2026-12-01"), f("reponses", "c", "2026-12-02"), f("messages", "d", "2026-11-30")], "2027-01-01");
  assert.deepEqual(b.jour, { messages: 2, relances: 0, vus: 1, reponses: 0 });
  assert.deepEqual(b.hier, { messages: 0, relances: 1, vus: 0, reponses: 0 });
  assert.deepEqual(b.mois, b.jour);
  assert.deepEqual(b.moisDernier, { messages: 1, relances: 0, vus: 0, reponses: 0 });
  assert.deepEqual(b.jours.map((j) => j.jour), ["2027-01-01", "2026-12-31", "2026-12-02", "2026-12-01"]);
  assert.equal(bilan([f("vus", "a", "2027-02-10"), f("vus", "a", "2027-02-11")], "2027-03-31").moisDernier.vus, 1);
});

test("dernier message : 3 visites, une relance, pas de réponse ; lien à couper après le jour annoncé", () => {
  const p = { id: "a", statut: "demo_consultee", message_envoye_le: "2026-12-30", relances: 1, visites: 3, demo_active: 1, coupure_le: null, dernier_message: "2026-12-30", derniere_visite: "2026-12-31" };
  assert.ok(insiste(p));
  for (const x of [{ visites: 2 }, { relances: 0 }, { demo_active: 0 }, { statut: "discussion" }, { coupure_le: "2027-01-04" }]) assert.ok(!insiste({ ...p, ...x }), JSON.stringify(x));
  const range = (x, jour) => Object.entries(aFaire([{ ...p, ...x }], jour, (d) => d, 2)).filter(([, l]) => l.length).map(([c]) => c);
  assert.deepEqual(range({ coupure_le: "2027-01-04" }, "2027-01-04"), ["vus"]);
  assert.deepEqual(range({ coupure_le: "2027-01-04" }, "2027-01-05"), ["couper"]);
  assert.deepEqual(range({ coupure_le: "2027-01-04", statut: "discussion" }, "2027-01-05"), []);
  assert.deepEqual(range({ demo_active: 0 }, "2027-01-05"), []);
  assert.equal(suivi([{ ...p, demo_active: 0 }], 2).silence.length, 1);
});

test("par email : sans portable tout de suite, sans réponse une seule fois et 4 jours après", () => {
  const p = { id: "a", email: "a@b.fr", telephone: "+33612345678", statut: "message_envoye", message_envoye_le: "2026-12-20", relances: 2, visites: 0, demo_active: 1, coupure_le: null, email_le: null, dernier_message: "2026-12-26" };
  const essai = (x, jour = "2026-12-30") => essaiEmail({ ...p, ...x }, jour, (d) => d, 2);
  assert.ok(essai({}) && !essai({}, "2026-12-29"));
  for (const x of [{ email: "" }, { email_le: "2026-12-26" }, { relances: 1 }, { statut: "ne_plus" }, { statut: "discussion" }, { demo_active: 0 }, { coupure_le: "2027-01-04" }, { visites: 3 }]) assert.ok(!essai(x), JSON.stringify(x));
  assert.deepEqual([{ telephone: "" }, { telephone: "+33160000000" }, {}, { telephone: "", email: "" }].map((x) => parEmail({ ...p, ...x })), [true, true, false, false]);
  const neuf = { ...p, id: "b", telephone: "", statut: "demo_generee", message_envoye_le: null, dernier_message: null, relances: 0 }, g = aFaire([p, neuf], "2026-12-30", (d) => d, 2);
  assert.deepEqual([g.emails.map((x) => x.id), g.envoyer], [["b", "a"], []]);
  assert.equal(avecRefus(avecRefus("x")), avecRefus("x")); assert.equal(avecRefus(REGLAGES.modele_relance), REGLAGES.modele_relance);
});

test("relance écrite par Claude : seulement pour qui attend, et jusqu'au prochain envoi", () => {
  const p = { id: "a", statut: "message_envoye", message_envoye_le: "2026-12-20T10:00:00Z", dernier_message: "2026-12-20T10:00:00Z", relance_le: "2026-12-24", relances: 0, visites: 0, demo_active: 1, telephone: "+33600000001" };
  const qui = (x) => aPreparer(aFaire([{ ...p, ...x }], "2027-01-01", jourParis, 2)).length;
  assert.equal(qui({}), 1);
  assert.equal(qui({ statut: "discussion" }) + qui({ statut: "ne_plus", relance_le: null }) + qui({ relance_le: "2027-01-05" }) + qui({ demo_active: 0 }), 0);
  const ecrit = { message_prepare: "Bonjour", prepare_le: "2027-01-01T08:00:00Z" };
  assert.equal(messagePret({ ...p, ...ecrit }), "Bonjour"); assert.equal(qui(ecrit), 0);
  assert.equal(messagePret({ ...p, ...ecrit, dernier_message: "2027-01-01T09:00:00Z" }), "");
  assert.equal(messagePret({ ...p, ...ecrit, statut: "ne_plus" }), "");
});

test("WhatsApp : application sur téléphone, page web sur ordinateur", () => {
  const p = { telephone: "+33600000001", entreprise: "Z" };
  assert.equal(liensEnvoi(p, "a & b", true).whatsapp, "whatsapp://send?phone=33600000001&text=a%20%26%20b");
  assert.equal(liensEnvoi(p, "a & b").whatsapp, "https://wa.me/33600000001?text=a%20%26%20b");
});

test("bonsoir le soir, bonjour la journée", () => {
  assert.equal(saluer("Bonjour Paul,\nbonne journée", 18), "Bonsoir Paul,\nbonne soirée");
  assert.equal(saluer("Bonsoir, ça va ?", 9), "Bonjour, ça va ?");
  assert.equal(saluer("Bonjour,", 17), "Bonjour,"); assert.equal(saluer("Bonjour,", 2), "Bonsoir,");
  assert.equal(saluer("Merci. Bonjour à tous", 20), "Merci. Bonjour à tous"); assert.equal(saluer("", 20), "");
});

test("démo vue : jamais deux fois la même relance", () => {
  const textes = [0, 1, 2].map((relances) => ecrire(REGLAGES[modeleVu({ relances })], { prenom: "Pedro", entreprise: "Essai" }));
  assert.equal(new Set(textes).size, 3);
  for (const t of textes) assert.ok(t.startsWith("Bonjour Pedro,") && !/[{}]/.test(t));
});
