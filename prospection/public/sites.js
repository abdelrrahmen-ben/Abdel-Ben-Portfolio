/* Un plombier a-t-il déjà un site ? On cherche son nom et ses initiales dans la liste officielle des adresses en .fr (Afnic),
   on essaie aussi les adresses probables, puis on vérifie que la page parle bien de lui : même téléphone, même SIREN, ou même ville et même métier.
   shortcut: noms-fr.txt ne contient que les adresses avec un mot du métier, à refaire tous les deux ou trois mois (voir LISEZ-MOI.md). */
import { emailPerso } from "./registre.js";

const plat = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const FORMES = /^(sarl|sas|sasu|eurl|eirl|sa|ei|ets|etablissements|entreprise|societe|monsieur|mr|m)$/;

// « ROY CONSULTING (ECO ROY) » → « ECO ROY » : le site porte souvent le nom commercial.
export const commercial = ({ nomComplet }) => nomComplet?.match(/\(([^)]+)\)/)?.[1] || "";

export function domaines({ entreprise, nomComplet, cp, email, declare }) {
  const enseigne = plat(commercial({ nomComplet })).split(/[^a-z0-9]+/).filter(Boolean);
  const mots = plat(entreprise).replace(/&/g, " et ").split(/[^a-z0-9]+/).filter((m) => m && !FORMES.test(m)), dep = cp.slice(0, 2);
  const colle = mots.join(""), tirets = mots.join("-"), noms = [colle, tirets, colle + dep, tirets + dep, `${tirets}-${dep}`];
  if (!/plomb|chauff/.test(colle)) noms.push(colle + "plomberie", tirets + "-plomberie");
  if (enseigne.length) noms.push(enseigne.join(""), enseigne.join("-"));
  const [avant, apres] = plat(email || "").split("@");
  if (apres && avant.length > 5) noms.push(avant.replace(/[^a-z0-9]+/g, "-"), avant.replace(/[^a-z0-9]+/g, ""));
  const liste = noms.filter((n) => /^[a-z0-9][a-z0-9-]{2,58}[a-z0-9]$/.test(n)).flatMap((n) => [n + ".fr", n + ".com"]);
  return [...new Set([declare, emailPerso(email) && apres, ...liste].filter(Boolean))];
}

const METIER = /plomberies?|plombiers?|plomb|chauffagistes?|chauffages?|chauff?e?|sanitaires?|sanit|chaudieres?|climatisations?|climaticiens?|clim|cvc|thermi(?:que|cien|c)s?|therm|depannages?|depann|energies?|renovations?|renov|artisans?|entreprise|services?|sarl|sasu?|eurl|ets|idf|paris|france|essonne/g;
const LIENS = new Set(["et", "de", "du", "des", "la", "le", "les", "l", "d", "fils", "pere", "frere", "freres", "mr", "monsieur"]);

/* « jjr », « jrj »… : les initiales de deux à quatre mots, dans tous les ordres. */
function initiales(mots) {
  if (mots.length < 2 || mots.length > 4) return [];
  const ordres = (r) => r.length < 2 ? [r] : r.flatMap((x, i) => ordres(r.filter((_, k) => k !== i)).map((o) => [x, ...o]));
  return ordres(mots.map((m) => m[0])).map((o) => o.join(""));
}
const motsDe = (nom) => [...new Set(plat(nom).replace(METIER, " ").split(/[^a-z0-9]+/))].filter((m) => m && !FORMES.test(m) && !LIENS.has(m));

const IDF = ["75", "77", "78", "91", "92", "93", "94", "95"];

/* Les adresses de la liste officielle qui peuvent être à lui, les plus proches de son nom d'abord : [{ domaine, exact }]. */
export function officiels(liste, { entreprise, nomComplet, ville, cp }) {
  const noms = [entreprise, ...(nomComplet || "").split(/[()]/)].map(motsDe).filter((m) => m.length);
  const lieu = new Set(motsDe(ville)), dep = cp.slice(0, 2), exacts = new Set(), sigles = new Set(), longs = new Set();
  for (const mots of noms) {
    for (const x of [mots.join(""), [...mots].reverse().join("")]) if (x.length > 1) exacts.add(x);
    for (const x of initiales(mots)) sigles.add(x);
    if (mots.length === 2) for (const [a, b] of [mots, [...mots].reverse()]) exacts.add(a[0] + b).add(b + a[0]);
    for (const m of mots) if (m.length > 3 && !lieu.has(m)) longs.add(m);
  }
  const trouves = [], pres = IDF.includes(dep) ? IDF : [dep];
  for (const nom of liste) {
    const chiffres = nom.match(/(?:^|\D)(\d{2})(?:\d{3})?$/)?.[1];
    if (chiffres && !pres.includes(chiffres)) continue; // « …33 » est en Gironde
    const reste = nom.replace(METIER, "").replace(/(^|\D)\d{2}(?:\d{3})?(?=\D|$)/g, "$1").replace(/-/g, "");
    const exact = exacts.has(reste);
    let note = exact ? 4 : sigles.has(reste) ? 3 : 0;
    if (!note) for (const m of longs) if (reste.includes(m)) note += reste.startsWith(m) ? 2 : 1;
    if (note) trouves.push({ domaine: nom + ".fr", exact, note: note + nom.includes(dep) * 1.5 });
  }
  return trouves.sort((a, b) => b.note - a.note).slice(0, 10);
}
let liste;
const lireListe = () => liste ||= fetch("/noms-fr.txt").then((r) => { if (!r.ok) throw new Error("liste"); return r.text(); }).then((t) => t.trim().split("\n")).catch((e) => { liste = undefined; throw e; });

export const numeroDe = (html, { telephone, siret }) => {
  const serre = html.replace(/&nbsp;|&#160;/g, " ").replace(/<[^>]*>/g, (b) => b.match(/tel:[+\d\s.%()-]+/)?.[0] || " ").replace(/%20|[\s.()-]/g, "");
  const tel = (telephone || "").replace(/\D/g, "").slice(-9);
  return (tel.length === 9 && serre.includes(tel)) || (siret || "").length > 8 && serre.includes(siret.slice(0, 9));
};
export function parleDe(html, f) {
  const { ville, cp } = f, mots = plat(html).replace(/&nbsp;|&#160;/g, " ").replace(/[-\s]+/g, " ");
  return numeroDe(html, f) || ((mots.includes(plat(ville).replace(/[-\s]+/g, " ")) || (cp && mots.includes(cp))) && /plomb|chauffag|pompes? a chaleur|climatis/.test(mots));
}

/* Son nom exact et son métier, sans son numéro ni sa ville : sans doute lui si l'adresse est son nom entier ou si la page cite son département. */
export function peutEtre(html, domaine, { entreprise, cp }) {
  const mots = plat(html).replace(/<[^>]*>/g, " "), nom = plat(entreprise).replace(/[^a-z0-9]+/g, ""), dep = cp.slice(0, 2);
  return /plomb|chauffag|pompes? a chaleur|climatis/.test(mots)
    && (domaine.replace(/\.[a-z]+$/, "").replace(/-/g, "") === nom || new RegExp(`\\b${dep}\\d{3}\\b|\\(${dep}\\)`).test(mots));
}

/* Le premier portable écrit sur la page : « 06 12 34 56 78 », ou "" si aucun. Les numéros d'exemple sont ignorés. */
export function portableDe(html) {
  const texte = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/&nbsp;|&#160;/g, " ");
  for (const [, n] of texte.matchAll(/(?<![\d.])(?:(?:\+|00)33[\s.]*(?:\(0\))?[\s.]*|0)([67](?:[\s.\-/]*\d{2}){4})(?!\d)/g)) {
    const c = "0" + n.replace(/\D/g, "");
    if (c !== "0612345678" && !/^0[67](\d\d)\1{3}$/.test(c)) return c.replace(/(\d\d)(?=\d)/g, "$1 ");
  }
  return "";
}

/* Une adresse achetée mais sans vrai site : page d'attente de l'hébergeur, « en construction », domaine à vendre. Une page longue est un vrai site. */
const ATTENTE = /site (internet |web )?(est )?(actuellement )?(en (cours de )?(construction|creation|maintenance)|non installe|bientot disponible)|domain[e]?\b.{0,60}(a vendre|for sale|parked|bien ete cree)|(a vendre|for sale).{0,40}domain|apache.{0,40}(test|default) page|welcome to nginx|it works!|^index of \//;
export function morte(html) {
  const texte = plat(html.replace(/<(script|style|title)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " ")).replace(/&nbsp;|\s+/g, " ").trim();
  return texte.length < 1500 && ATTENTE.test(texte);
}

// Pas prévu pour un téléphone. Une page vide ou bloquée ne prouve rien.
const vieux = (html) => html.length > 500 && !/<meta[^>]+viewport/i.test(html);
const deuxFois = (f) => f().catch(f); // une lenteur passagère ne doit pas faire croire qu'il n'a pas de site
async function existe(domaine) {
  const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${domaine}&type=A`, { headers: { Accept: "application/dns-json" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("DNS");
  return !!(await r.json()).Answer?.some((a) => a.type === 1);
}
// Le navigateur n'a pas le droit de lire un autre site : le serveur lui transmet la page.
async function page(domaine) {
  const r = await fetch("/api/page", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ domaine }), signal: AbortSignal.timeout(12000) });
  if (!r.ok || r.headers.get("X-Page") === "lente") throw new Error("page");
  return { bloquee: r.headers.get("X-Page") === "bloquee", html: await r.text() };
}

// Recherche sur tout le web, par le serveur : il garde la clé du moteur. [{ hote, texte }]
async function surLeWeb(requete) {
  const r = await fetch("/api/web", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requete }), signal: AbortSignal.timeout(25000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.erreur || "web"), { arret: r.status === 429 }); // plus de recherches disponibles : inutile de continuer
  return d;
}
// Un mot de son nom, ou ses initiales, dans l'adresse.
export const porteSonNom = (hote, { entreprise, nomComplet }) => [entreprise, ...(nomComplet || "").split(/[()]/)].map(motsDe).some((mots) =>
  mots.some((m) => m.length > 3 && hote.includes(m)) || initiales(mots).some((x) => x.length > 2 && hote.startsWith(x)) || (mots.join("").length > 2 && hote.replace(/-/g, "").startsWith(mots.join(""))));

/* { domaine, sur, vieux, portable } si un site est trouvé (sur : la page parle bien de lui ; vieux : pas prévu pour un téléphone), null si aucun, undefined si la vérification a échoué. */
export async function siteDe(f, web = true) {
  const declare = f.declare || (emailPerso(f.email) ? plat(f.email.split("@")[1]) : ""), doutes = new Set();
  const mortes = new Set(), lentes = new Set();
  let panne = false;
  // Une adresse qui ne fait que ressembler à son nom doit porter son numéro : la ville ne suffit pas.
  const pistes = new Map(domaines(f).map((d) => [d, true]));
  try { for (const { domaine, exact } of officiels(await lireListe(), f)) if (!pistes.has(domaine)) pistes.set(domaine, exact); } catch { panne = true; }
  const trouves = await Promise.all([...pistes].map(async ([domaine, exact]) => {
    try {
      if (!(await deuxFois(() => existe(domaine))) && !(domaine === declare && await deuxFois(() => existe("www." + domaine)))) return void mortes.add(domaine);
      const lit = () => page(domaine), p = await (exact ? deuxFois(lit) : lit());
      if (morte(p.html)) return void mortes.add(domaine);
      if (exact && (p.bloquee ? domaine.endsWith(".fr") : peutEtre(p.html, domaine, f))) doutes.add(domaine);
      return (exact ? parleDe : numeroDe)(p.html, f) && { domaine, sur: true, vieux: vieux(p.html), portable: portableDe(p.html) };
    } catch { if (exact) lentes.add(domaine); }
  }));
  const site = trouves.find(Boolean), doute = (!mortes.has(declare) && declare) || [...pistes.keys()].find((d) => doutes.has(d));
  if (site || doute) return site || { domaine: doute, sur: false };
  if (!web) return panne || lentes.size ? undefined : null;
  // Dernier contrôle : un moteur de recherche trouve aussi les adresses qu'on ne peut pas deviner.
  try {
    const requete = `"${f.entreprise}" ${commercial(f)} plombier ${f.ville}`.slice(0, 250);
    const reponses = await surLeWeb(requete).catch((e) => { if (e.arret) throw e; return surLeWeb(requete); });
    const vus = await Promise.all(reponses.filter((x) => !pistes.has(x.hote)).map(async ({ hote, texte }) => {
      const sien = porteSonNom(hote, f), p = await page(hote).catch(() => ({ html: "" }));
      // Son nom dans l'adresse : sa ville et son métier suffisent. Sinon il faut son numéro sur la page d'accueil, ce qui écarte les annuaires.
      return !morte(p.html) && (sien ? parleDe(p.html + " " + texte, f) : numeroDe(p.html, f)) && { domaine: hote, sur: true, vieux: vieux(p.html), portable: portableDe(p.html) };
    }));
    // Une adresse devinée trop lente ne compte que si le moteur la donne aussi : sinon c'est le plus souvent un homonyme.
    const lente = reponses.find((x) => lentes.has(x.hote));
    return vus.find(Boolean) || (lente ? { domaine: lente.hote, sur: false } : null);
  } catch (e) { if (e.arret) throw e; }
}
