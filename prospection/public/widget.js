// Widget « Mes prospects » pour l'application Scriptable (iPhone).
// Le code est demandé une seule fois, puis gardé dans le trousseau de l'iPhone. Ne l'écrivez jamais ici.
const ADRESSE = "https://crm.abdelben.fr/chiffres", CLE = "prospection-code";
const COURTS = ["Démos vues", "À relancer", "À envoyer", "À vérifier"];
const FOND = new Color("#2B2420"), TEXTE = new Color("#F7F1E8"), DOUX = new Color("#C9BDB0"), VIF = new Color("#F0A37F");

async function lire() {
  if (!Keychain.contains(CLE)) return { erreur: "Ouvrez Scriptable et lancez ce script pour entrer votre code.", code: true };
  const r = new Request(ADRESSE);
  r.headers = { Code: Keychain.get(CLE) };
  r.timeoutInterval = 15;
  let texte;
  try { texte = await r.loadString(); } catch { return { erreur: "Pas de connexion. Touchez pour réessayer." }; }
  if (r.response.statusCode === 401) return { erreur: "Code refusé. Lancez ce script dans Scriptable.", code: true };
  const lignes = texte.split("\n").map((l) => l.match(/^(.+) : (\d+)$/)).filter(Boolean);
  return r.response.statusCode === 200 && lignes.length === 4 ? { lignes } : { erreur: "L'outil ne répond pas. Touchez pour réessayer." };
}

function dessiner({ lignes, erreur }) {
  const w = new ListWidget(), petit = config.widgetFamily === "small";
  w.backgroundColor = FOND;
  w.setPadding(0, 0, 0, 0);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60e3); // au plus tôt : l'iPhone choisit le moment
  const tout = w.addStack();
  tout.layoutVertically();
  tout.setPadding(14, 16, 14, 16);
  tout.setAction("Actualiser", { id: "actualiser" }); // toucher n'importe où relit les chiffres
  const ecrire = (pile, t, police, couleur) => {
    const x = pile.addText(t);
    x.font = police; x.textColor = couleur; x.minimumScaleFactor = 0.7;
    return x;
  };
  const tete = tout.addStack();
  tete.centerAlignContent();
  ecrire(tete, "Prospects", Font.boldSystemFont(petit ? 13 : 15), TEXTE).lineLimit = 1;
  tete.addSpacer();
  ecrire(tete, "↻ " + new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }), Font.systemFont(11), DOUX).lineLimit = 1;
  tout.addSpacer();
  if (erreur) ecrire(tout, erreur, Font.systemFont(13), TEXTE);
  else lignes.forEach(([, nom, n], i) => {
    if (i) tout.addSpacer(petit ? 4 : 5);
    const l = tout.addStack();
    l.centerAlignContent();
    ecrire(l, petit ? COURTS[i] : nom, Font.systemFont(petit ? 13 : 15), n === "0" ? DOUX : TEXTE).lineLimit = 1;
    l.addSpacer();
    ecrire(l, n, Font.boldSystemFont(petit ? 16 : 18), n === "0" ? DOUX : VIF).lineLimit = 1;
  });
  tout.addSpacer();
  return w;
}

let resultat = await lire();
if (!config.runsInWidget && resultat.code) {
  const a = new Alert();
  a.title = "Votre code";
  a.message = "Collez le code de Réglages, celui de votre raccourci.";
  a.addTextField("Code");
  a.addAction("Enregistrer");
  a.addCancelAction("Annuler");
  if (await a.presentAlert() === 0) {
    Keychain.set(CLE, a.textFieldValue(0).trim());
    resultat = await lire();
  }
}
const widget = dessiner(resultat);
Script.setWidget(widget);
if (!config.runsInWidget) await widget.presentMedium();
Script.complete();
