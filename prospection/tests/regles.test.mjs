// node --test tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { celluleCsv, jourParis, norme, telephone, verifier, REGLAGES } from "../src/regles.js";
import { ecrire, estFixe, liensEnvoi, lisible } from "../public/message.js";
import { autorise } from "../src/acces.js";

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
test("accès : seul un jeton signé, à jour et à la bonne adresse passe", async () => {
  const algo = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };
  const paire = await crypto.subtle.generateKey(algo, true, ["sign", "verify"]), autre = await crypto.subtle.generateKey(algo, true, ["sign", "verify"]);
  const env = { ACCES_EQUIPE: "x.cloudflareaccess.com", ACCES_AUD: "aud", ACCES_EMAIL: "moi@exemple.fr" };
  globalThis.fetch = async () => Response.json({ keys: [{ ...(await crypto.subtle.exportKey("jwk", paire.publicKey)), kid: "k" }] });
  const b = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
  const essai = async (c = {}, { cle = paire, alg = "RS256", e = env } = {}) => {
    const debut = `${b({ alg, kid: "k" })}.${b({ iss: "https://x.cloudflareaccess.com", aud: ["aud"], email: "Moi@exemple.fr", exp: Date.now() / 1000 + 60, ...c })}`;
    const s = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", cle.privateKey, Buffer.from(debut));
    return autorise(new Request("https://crm/", { headers: { "Cf-Access-Jwt-Assertion": `${debut}.${Buffer.from(s).toString("base64url")}` } }), e);
  };
  assert.equal(await essai(), true);
  assert.equal(await essai({ email: "autre@exemple.fr" }), false);
  assert.equal(await essai({ exp: 1 }), false);
  assert.equal(await essai({ aud: ["non"] }), false);
  assert.equal(await essai({ iss: "https://y.cloudflareaccess.com" }), false);
  assert.equal(await essai({}, { cle: autre }), false);
  assert.equal(await essai({}, { alg: "none" }), false);
  assert.equal(await essai({}, { e: {} }), false);
  assert.equal(await autorise(new Request("https://crm/"), env), false);
});
