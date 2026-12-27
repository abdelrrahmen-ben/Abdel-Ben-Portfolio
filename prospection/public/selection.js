/* Recherche automatique de clients : trouve des plombiers, les vérifie un par un, et ne garde que ceux qu'on peut contacter.
   Mêmes contrôles qu'à la main, sauf Google Maps : ses conditions interdisent de la lire automatiquement. */
import { certifies, localiser } from "./registre.js";
import { siteDe } from "./sites.js";

const RAYONS = [10, 20, 35, 60]; // on élargit tant qu'il en manque
const ENSEMBLE = 4;              // plombiers vérifiés en même temps

/* Le verdict : { ok, raison }. Dans le doute, on écarte. */
export function juger(f, site) {
  if (site === undefined) return { ok: false, raison: "vérification impossible", passager: true };
  if (site && !site.sur) return { ok: false, raison: `a peut-être un site : ${site.domaine}` };
  if (site && !site.vieux) return { ok: false, raison: `a déjà un site : ${site.domaine}` };
  if (!f.portable && !site?.portable) return { ok: false, raison: "pas de portable" };
  return { ok: true, raison: site ? "Son site n'est pas adapté au téléphone." : "Aucun site trouvé, ni dans la liste officielle des .fr ni sur le web." };
}

export function preparer(f, site, raison, jour) {
  const lu = !f.portable && site?.portable;
  const { siret, entreprise, ville, cp, adresse, email, prenom, nom, activite, services } = f;
  return { siret, entreprise, ville, cp, adresse, email, prenom, nom, activite, services, telephone: lu || f.telephone, site: site?.domaine || "", site_verifie: true, source: "Liste officielle des artisans RGE",
    notes: `Vérifié le ${jour} : entreprise ouverte au registre, sans faillite connue. ${raison} Portable ${lu ? "lu sur son site" : "de la liste officielle"}.` };
}

/* ville : point de départ. voulus : combien en trouver. api : demandes au serveur. connus : numéros déjà écartés un autre jour.
   avance({ verifies, trouves, rayon, nom }), ecarte(f, raison, passager), arret() : vrai pour s'arrêter. Renvoie { trouves, lieu, epuise }. */
export async function selectionner({ ville, voulus, api, connus, avance, ajoute, ecarte, arret, jour }) {
  const { centre } = await localiser({ ville }), vus = new Set(connus);
  let trouves = 0, verifies = 0, encours = 0;
  for (const rayon of RAYONS) {
    avance({ verifies, trouves, rayon, lieu: centre.nom });
    const neuves = (await certifies(centre, rayon)).filter((f) => !vus.has(f.siret));
    neuves.forEach((f) => vus.add(f.siret));
    const file = [];
    for (let i = 0; i < neuves.length; i += 25) {
      const lot = neuves.slice(i, i + 25), etats = await api("etats", "POST", { fiches: lot.map(({ siret, entreprise, ville }) => ({ siret, entreprise, ville })) });
      file.push(...lot.filter((_, k) => !etats[k]));
    }
    await Promise.all(Array.from({ length: ENSEMBLE }, async () => {
      // encours : on ne vérifie pas plus de plombiers qu'il n'en manque.
      while (file.length && !arret() && trouves + encours < voulus) {
        const f = file.shift();
        encours++;
        try {
          avance({ verifies, trouves, rayon, lieu: centre.nom, nom: f.entreprise });
          const site = await siteDe(f, f.portable), v = juger(f, site);
          if (v.ok) try { await api("prospects", "POST", preparer(f, site, v.raison, jour)); trouves++; ajoute(); }
          catch (e) { if (!e.erreur) throw e; ecarte(f, e.message, true); } // doublon ou refus de contact : on passe au suivant
          else ecarte(f, v.raison, v.passager);
          verifies++;
        } catch (e) { file.length = 0; throw e; } finally { encours--; } // une panne arrête aussi les autres contrôles
      }
    }));
    if (arret() || trouves >= voulus) return { trouves, lieu: centre.nom };
  }
  return { trouves, lieu: centre.nom, epuise: true };
}
