/* Un plombier a-t-il déjà un site ? On essaie les adresses probables à partir de son nom et de son email,
   puis on vérifie que la page parle bien de lui : même téléphone, même SIREN, ou même ville et même métier.
   shortcut: un site au nom sans rapport avec l'entreprise n'est pas trouvé, passer à Google Places si une carte bancaire est acceptée. */
import { emailPerso } from "./registre.js";

const plat = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const FORMES = /^(sarl|sas|sasu|eurl|eirl|sa|ei|ets|etablissements|entreprise|societe|monsieur|mr|m)$/;

export function domaines({ entreprise, cp, email, declare }) {
  const mots = plat(entreprise).replace(/&/g, " et ").split(/[^a-z0-9]+/).filter((m) => m && !FORMES.test(m)), dep = cp.slice(0, 2);
  const colle = mots.join(""), tirets = mots.join("-"), noms = [colle, tirets, colle + dep, tirets + dep, `${tirets}-${dep}`];
  if (!/plomb|chauff/.test(colle)) noms.push(colle + "plomberie", tirets + "-plomberie");
  const [avant, apres] = plat(email || "").split("@");
  if (apres && avant.length > 5) noms.push(avant.replace(/[^a-z0-9]+/g, "-"), avant.replace(/[^a-z0-9]+/g, ""));
  const liste = noms.filter((n) => /^[a-z0-9][a-z0-9-]{2,58}[a-z0-9]$/.test(n)).flatMap((n) => [n + ".fr", n + ".com"]);
  return [...new Set([declare, emailPerso(email) && apres, ...liste].filter(Boolean))];
}

export function parleDe(html, { telephone, siret, ville, cp }) {
  const texte = plat(html).replace(/&nbsp;|&#160;/g, " "), serre = texte.replace(/<[^>]*>/g, " ").replace(/[\s.()-]/g, "");
  const tel = (telephone || "").replace(/\D/g, "").slice(-9), mots = texte.replace(/[-\s]+/g, " ");
  return (tel.length === 9 && serre.includes(tel)) || serre.includes(siret.slice(0, 9))
    || ((mots.includes(plat(ville).replace(/[-\s]+/g, " ")) || (cp && mots.includes(cp))) && /plomb|chauffag|pompes? a chaleur|climatis/.test(mots));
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

async function existe(domaine) {
  const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${domaine}&type=A`, { headers: { Accept: "application/dns-json" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("DNS");
  return !!(await r.json()).Answer?.some((a) => a.type === 1);
}
// Le navigateur n'a pas le droit de lire un autre site : le serveur lui transmet la page.
async function page(domaine) {
  const r = await fetch("/api/page", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ domaine }), signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error("page");
  return { bloquee: r.headers.get("X-Page") === "bloquee", html: (await r.text()).slice(0, 600000) };
}

/* { domaine, sur, vieux, portable } si un site est trouvé (sur : la page parle bien de lui ; vieux : pas prévu pour un téléphone), null si aucun, undefined si la vérification a échoué. */
export async function siteDe(f) {
  let doute = f.declare || (emailPerso(f.email) ? plat(f.email.split("@")[1]) : ""), panne = false;
  const trouves = await Promise.all(domaines(f).map(async (domaine) => {
    try {
      if (!(await existe(domaine))) return;
      const p = await page(domaine);
      if (p.bloquee && domaine.endsWith(".fr")) doute ||= domaine;
      return parleDe(p.html, f) && { domaine, sur: true, vieux: !/<meta[^>]+viewport/i.test(p.html), portable: portableDe(p.html) };
    } catch { panne = true; }
  }));
  const site = trouves.find(Boolean);
  return site ? site : doute ? { domaine: doute, sur: false } : panne ? undefined : null;
}

/* Vérifie une liste, cinq entreprises à la fois. */
export async function sitesDe(fiches, avance) {
  const r = Array(fiches.length); let i = 0, faits = 0;
  await Promise.all(Array.from({ length: 5 }, async () => { while (i < fiches.length) { const k = i++; r[k] = await siteDe(fiches[k]); avance(++faits); } }));
  return r;
}
