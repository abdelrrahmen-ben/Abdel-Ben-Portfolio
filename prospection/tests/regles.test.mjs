// node --test tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { celluleCsv, jourParis, norme, telephone, verifier, REGLAGES } from "../src/regles.js";
import { ecrire, estFixe, liensEnvoi, lisible } from "../public/message.js";
import { autorise, connexion } from "../src/acces.js";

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
