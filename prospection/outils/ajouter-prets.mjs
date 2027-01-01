/* Ajoute des prospects déjà vérifiés à la main sur la page « Clients prêts ».
   node outils/ajouter-prets.mjs liste.json            (base de l'ordinateur)
   node outils/ajouter-prets.mjs liste.json --remote   (base en ligne)
   liste.json reste hors du dossier du projet : il contient des coordonnées. */
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { verifier } from "../src/regles.js";

const texte = (v) => (typeof v === "number" ? v : `'${String(v).replace(/'/g, "''")}'`);

// Une ligne n'entre que si la personne n'est ni déjà là, ni dans « Ne plus contacter ».
export function ordre(d, le = new Date().toISOString()) {
  const { champs: c, erreurs } = verifier({ ...d, source: "Sélection vérifiée", site_verifie: true }, true);
  if (!/^\+33[67]/.test(c.telephone || "") && !c.email) erreurs.telephone = "Il faut un portable ou un email.";
  if (!c.siret) erreurs.siret = "Numéro au registre manquant.";
  if (c.prenom === undefined) erreurs.prenom = "Chercher le prénom du dirigeant au registre (\"\" s'il est introuvable).";
  if (!c.notes) erreurs.notes = "Écrire ce qui a été vérifié.";
  if (Object.keys(erreurs).length) throw new Error(`${d.entreprise} : ${JSON.stringify(erreurs)}`);
  const fiche = { ...c, id: randomUUID(), statut: "demo_generee", demo_code: randomBytes(16).toString("base64url"), cree_le: le, modifie_le: le };
  const empreintes = [c.telephone, c.email, c.siret].filter(Boolean).map((v) => texte(createHash("sha256").update(v).digest("hex")));
  return `INSERT INTO prospects (${Object.keys(fiche)}) SELECT ${Object.values(fiche).map(texte)}
    WHERE NOT EXISTS (SELECT 1 FROM oppositions WHERE empreinte IN (${empreintes}))
    AND NOT EXISTS (SELECT 1 FROM prospects WHERE (telephone <> '' AND telephone = ${texte(c.telephone || "")}) OR siret = ${texte(c.siret)}
      OR (email <> '' AND email = ${texte(c.email || "")}) OR (nom_norme = ${texte(c.nom_norme)} AND ville_norme = ${texte(c.ville_norme)}))
    RETURNING entreprise;`;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const liste = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const sortie = execFileSync("npx", ["-y", "wrangler@4", "d1", "execute", "prospection", process.argv.includes("--remote") ? "--remote" : "--local",
    "--config", "wrangler.jsonc", "--json", "--command", liste.map((d) => ordre(d)).join("\n")], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
  const ajoutes = JSON.parse(sortie).flatMap((r) => r.results.map((x) => x.entreprise));
  console.log(`${ajoutes.length} ajoutés sur ${liste.length}.`);
  for (const d of liste) if (!ajoutes.includes(d.entreprise)) console.log("Écarté (déjà connu ou refus) :", d.entreprise);
}
