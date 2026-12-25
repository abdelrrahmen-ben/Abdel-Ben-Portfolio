// node --test tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { celluleCsv, jourParis, norme, telephone, verifier, REGLAGES } from "../src/regles.js";
import { ecrire, estFixe, liensEnvoi, lisible } from "../public/message.js";
import { autorise, connexion } from "../src/acces.js";
import { casse, certifiee, fiche, horsBodacc } from "../public/registre.js";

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
  assert.match(t, /^Bonjour, je suis Abdel Ben/);
  assert.doesNotMatch(t, /[{}]/);
  assert.match(t, /ne vous recontacte pas/);
  const l = liensEnvoi(p, t);
  assert.equal(new URL(l.whatsapp).searchParams.get("text"), t);
  assert.equal(decodeURIComponent(l.sms.split("&body=")[1]), t);
  assert.equal(new URL(l.email).searchParams.get("body"), t);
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
test("registre : noms lisibles, fermés et refus écartés", () => {
  for (const [a, b] of [["MLS PLOMBERIE DE L'EST", "MLS Plomberie de l'Est"], ["SOS FUITE D'EAU - ENERGIA", "SOS Fuite d'Eau - Energia"], ["N.C.H. ET ASSOCIES", "N.C.H. et Associes"], ["LES GAZ ET CIE", "Les Gaz et CIE"], ["FABRICE MARTEL", "Fabrice Martel"], ["DEBOUCHAGE 7", "Debouchage 7"]]) assert.equal(casse(a, true), b);
  assert.equal(casse("GEX"), "Gex");
  assert.equal(casse("VILLEFRANCHE-SUR-SAONE"), "Villefranche-sur-Saone");
  const e = { siret: "12345678901234", etat_administratif: "A", statut_diffusion_etablissement: "O", activite_principale: "43.22A", caractere_employeur: "O", libelle_commune: "LYON", code_postal: "69003", adresse: "19 RUE DE L'ABONDANCE 69003 LYON" };
  const r = { nom_complet: "DUPONT PLOMBERIE (DP)", etat_administratif: "A", statut_diffusion: "O", opposition_diffusion_commerciale: false, matching_etablissements: [{ ...e, siret: "1", etat_administratif: "F" }, e] };
  assert.deepEqual(fiche(r), { siret: e.siret, entreprise: "Dupont Plomberie", ville: "Lyon", cp: "69003", adresse: "19 Rue de l'Abondance" });
  assert.equal(fiche({ ...r, matching_etablissements: [{ ...e, liste_enseignes: ["CHEZ MARIO"] }] }).entreprise, "Chez Mario");
  assert.equal(fiche({ ...r, opposition_diffusion_commerciale: true }), null);
  assert.equal(fiche({ ...r, statut_diffusion: "P" }), null);
  assert.equal(fiche({ ...r, etat_administratif: "C" }), null);
  assert.equal(fiche({ ...r, matching_etablissements: [{ ...e, etat_administratif: "F" }] }), null);
});
test("certifiés : téléphone exigé, sites déclarés écartés", () => {
  const l = { siret: "12345678901234", nom_entreprise: "SANTOS PLOMBERIE", adresse: "1 RUE DU PUITS", code_postal: "91700", commune: "SAINTE-GENEVIEVE-DES-BOIS", telephone: "01 60 00 00 00 / 06 39 98 12 34", email: "a@orange.fr", site_internet: "https://www.qualit-enr.org/entreprises/x" };
  assert.deepEqual(certifiee(l), { siret: l.siret, entreprise: "Santos Plomberie", ville: "Sainte-Genevieve-des-Bois", cp: "91700", adresse: "1 Rue du Puits", telephone: "01 60 00 00 00", email: "a@orange.fr", portable: false, siteProbable: false });
  assert.equal(certifiee({ ...l, site_internet: "http://www.santos.fr" }), null);
  assert.equal(certifiee({ ...l, telephone: "" }), null);
  assert.equal(certifiee({ ...l, email: "contact@santos.fr", telephone: "0639981234" }).siteProbable, true);
  assert.equal(certifiee({ ...l, email: "illisible" }).email, "");
});
test("Bodacc : liquidation ou radiation écarte, radiation annulée non", () => {
  const f = ["111111111", "222222222", "333333333", "444444444"].map((s) => ({ siret: s + "00011" }));
  const a = (n, familleavis, typeavis = "annonce") => ({ registre: [n, n.replace(/(...)(?=.)/g, "$1 ")], familleavis, typeavis });
  assert.deepEqual(horsBodacc(f, [a("111111111", "collective"), a("222222222", "radiation"), a("333333333", "radiation", "annulation"), a("333333333", "radiation")]), [f[2], f[3]]);
});
