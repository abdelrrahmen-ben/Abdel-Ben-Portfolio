/* Recherche automatique de clients : trouve des plombiers, les vérifie un par un, et ne garde que ceux qu'on peut contacter.
   Mêmes contrôles qu'à la main, sauf Google Maps : ses conditions interdisent de la lire automatiquement. */
import { certifies, localiser } from "./registre.js";
import { commercial, siteDe } from "./sites.js";

const RAYONS = [10, 20, 35, 60]; // on élargit tant qu'il en manque
const SITES = 7;                 // sites que Claude regarde, au plus, par recherche
const ENSEMBLE = 4;              // plombiers vérifiés en même temps

/* Le verdict : { ok, raison }. Dans le doute, on écarte. */
export function juger(f, site, email) { // email : on cherche ceux qui n'ont pas de portable
  const joignable = f.portable || !!site?.portable || (!!email && !!f.email), avoir = site !== null && joignable; // Claude peut trancher en regardant le site, ou en cherchant lui-même
  if (site === undefined) return { ok: false, avoir, raison: joignable ? "vérification impossible" : "pas de portable", passager: true };
  if (site && !site.sur) return { ok: false, avoir, raison: `a peut-être un site : ${site.domaine}` };
  if (site && !site.vieux) return { ok: false, avoir, raison: `a déjà un site : ${site.domaine}` };
  if (!joignable) return { ok: false, raison: "pas de portable" };
  return { ok: true, raison: site ? "Son site n'est pas adapté au téléphone." : "Aucun site trouvé, ni dans la liste officielle des .fr ni sur le web." };
}

export function preparer(f, site, raison, jour) {
  const lu = !f.portable && site?.portable;
  const { siret, entreprise, ville, cp, adresse, email, prenom, nom, activite, services } = f;
  return { siret, entreprise, ville, cp, adresse, email, prenom, nom, activite, services, telephone: lu || f.telephone, site: site?.domaine || "", site_sur: !!site?.sur, enseigne: commercial(f), site_verifie: true, source: "Liste officielle des artisans RGE",
    notes: `Vérifié le ${jour} : entreprise ouverte au registre, sans faillite connue. ${raison} ${lu ? "Portable lu sur son site." : f.portable ? "Portable de la liste officielle." : "Pas de portable connu : email de la liste officielle."}` };
}

/* ville : point de départ. voulus : combien en trouver. api : demandes au serveur. connus : numéros déjà écartés un autre jour.
   avance({ verifies, trouves, rayon, nom }), ecarte(f, raison, passager), arret() : vrai pour s'arrêter. Renvoie { trouves, lieu, epuise }. */
export async function selectionner({ ville, voulus, email, api, claude, connus, avance, ajoute, ecarte, arret, jour }) {
  const { centre } = await localiser({ ville }), vus = new Set(connus);
  const finalistes = [], bloques = [], attente = []; // pour Claude : à vérifier, ceux que le moteur web n'a pas pu contrôler, et ceux qui passent après (email seulement, ou trop de sites)
  let trouves = 0, verifies = 0, encours = 0, sites = 0;
  for (const rayon of RAYONS) {
    avance({ verifies, trouves, rayon, lieu: centre.nom });
    const neuves = (await certifies(centre, rayon)).filter((f) => !vus.has(f.siret) && (email ? !f.portable && f.email : f.telephone || (claude && f.email)));
    neuves.forEach((f) => vus.add(f.siret));
    const file = [];
    for (let i = 0; i < neuves.length; i += 25) {
      const lot = neuves.slice(i, i + 25), etats = await api("etats", "POST", { fiches: lot.map(({ siret, entreprise, ville }) => ({ siret, entreprise, ville })) });
      file.push(...lot.filter((_, k) => !etats[k]));
    }
    const fins = await Promise.allSettled(Array.from({ length: ENSEMBLE }, async () => {
      // encours : on ne vérifie pas plus de plombiers qu'il n'en manque.
      while (file.length && !arret() && trouves + encours < voulus) {
        const f = file.shift();
        encours++;
        try {
          avance({ verifies, trouves, rayon, lieu: centre.nom, nom: f.entreprise });
          const site = await siteDe(f, f.portable || email), v = juger(f, site, email);
          if (claude && (v.ok || v.avoir)) {
            // Pas plus de SITES sites à juger d'abord, sinon il ne reste plus de place pour ceux qui n'en ont pas. Les autres attendent leur tour.
            if (!site || sites < SITES) { sites += !!site; finalistes.push(preparer(f, site, v.raison, jour)); trouves++; }
            else attente.push(preparer(f, site, v.raison, jour));
          } else if (v.ok) try { await api("prospects", "POST", preparer(f, site, v.raison, jour)); trouves++; ajoute(); }
          catch (e) { if (!e.erreur) throw e; ecarte(f, e.message, true); } // doublon ou refus de contact : on passe au suivant
          else if (claude && !email && !f.portable && f.email) {
            attente.push(preparer(f, site, v.raison, jour));
            ecarte(f, "pas de portable : gardé pour « Par email »", true);
          } else ecarte(f, v.raison, v.passager);
          verifies++;
        } catch (e) {
          if (e.arret) bloques.push(...[f, ...file].filter((x) => x.portable || email).map((x) => preparer(x, null, "", jour)));
          file.length = 0;
          throw e;
        } finally { encours--; } // une panne arrête aussi les autres contrôles
      }
    }));
    const panne = fins.find((x) => x.status === "rejected")?.reason;
    if (panne) throw Object.assign(panne, { finalistes, attente, bloques: bloques.slice(0, SITES * 2) });
    if (arret() || trouves >= voulus) return { trouves, finalistes, attente, lieu: centre.nom };
  }
  return { trouves, finalistes, attente, lieu: centre.nom, epuise: true };
}
