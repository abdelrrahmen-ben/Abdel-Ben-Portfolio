// Joue le widget iPhone avec de fausses pièces de Scriptable. APERCU=fichier.html garde le rendu.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
const source = readFileSync(new URL("../public/widget.js", import.meta.url), "utf8");
const AsyncFunction = (async () => {}).constructor;
const CHIFFRES = "Démos vues, à appeler : 1\nÀ relancer : 0\nPremiers messages à envoyer : 12\nÀ vérifier : 3";

async function jouer({ code = "bon", statut = 200, texte = CHIFFRES, panne, famille = "medium", app, saisi = "bon" } = {}) {
  const vu = { textes: [], appels: [], trousseau: code ? { "prospection-code": code } : {}, montre: false, fini: false };
  const pile = (racine) => ({
    racine, enfants: [], addStack() { const p = pile(); this.enfants.push(p); return p; }, addSpacer(n) { this.enfants.push({ vide: n ?? "flex" }); },
    addText(t) { const x = { t }; this.enfants.push(x); vu.textes.push(t); return x; }, layoutVertically() { this.vertical = true; }, centerAlignContent() {}, setPadding(...m) { this.marge = m; },
    setAction(t, o) { vu.action = o.id; }, async presentMedium() { vu.montre = true; },
  });
  const pieces = {
    Color: function (h) { this.h = h; }, Font: { boldSystemFont: (n) => `700 ${n}px`, systemFont: (n) => `400 ${n}px` }, ListWidget: function () { return pile(true); },
    Keychain: { contains: (k) => k in vu.trousseau, get: (k) => vu.trousseau[k], set: (k, v) => { vu.trousseau[k] = v; } },
    Request: function (url) { this.loadString = async () => { vu.appels.push([url, this.headers.Code]); if (panne) throw new Error("hors ligne"); this.response = { statusCode: this.headers.Code === "bon" ? statut : 401 }; return texte; }; },
    Alert: function () { Object.assign(this, { addTextField() {}, addAction() {}, addCancelAction() {}, presentAlert: async () => 0, textFieldValue: () => ` ${saisi}\n` }); },
    Script: { setWidget: (w) => { vu.widget = w; }, complete: () => { vu.fini = true; } }, config: { runsInWidget: !app, widgetFamily: app ? null : famille },
  };
  await new AsyncFunction(...Object.keys(pieces), source)(...Object.values(pieces));
  return vu;
}

test("widget : quatre chiffres, toucher actualise, bon code envoyé", async () => {
  const v = await jouer();
  for (const t of ["Démos vues, à appeler", "1", "À relancer", "Premiers messages à envoyer", "12", "À vérifier", "3"]) assert.ok(v.textes.includes(t), t);
  assert.equal(v.action, "actualiser");
  assert.deepEqual(v.appels, [["https://crm.abdelben.fr/chiffres", "bon"]]);
  assert.ok(v.fini && !v.montre);
  assert.ok((await jouer({ famille: "small" })).textes.includes("Démos vues"));
});
test("widget : code absent, refusé, panne", async () => {
  assert.match((await jouer({ code: "" })).textes.join(), /Ouvrez Scriptable/);
  assert.match((await jouer({ code: "vieux" })).textes.join(), /Code refusé/);
  assert.match((await jouer({ panne: true })).textes.join(), /Pas de connexion/);
  assert.match((await jouer({ statut: 500, texte: "x" })).textes.join(), /ne répond pas/);
  const v = await jouer({ code: "", app: true });
  assert.equal(v.trousseau["prospection-code"], "bon");
  assert.ok(v.montre && v.textes.includes("12"));
});
if (process.env.APERCU) {
  const h = (p) => p.vide !== undefined ? `<i style="${p.vide === "flex" ? "flex:1" : `flex:0 0 ${p.vide}px`}"></i>` : p.t !== undefined ? `<span style="font:${p.font} -apple-system;color:${p.textColor.h}">${p.t}</span>`
    : `<div style="display:flex;${p.vertical || p.racine ? "flex-direction:column" : "align-items:center"};${p.racine ? "height:100%" : p.vertical ? "flex:1" : ""};padding:${(p.marge || [0]).map((m) => m + "px").join(" ")}">${p.enfants.map(h).join("")}</div>`;
  const vues = [[338, "medium", {}], [158, "small", {}], [338, "medium", { panne: true }], [158, "small", { code: "vieux" }]];
  const html = await Promise.all(vues.map(async ([l, famille, o]) => `<section style="width:${l}px;height:158px;border-radius:24px;overflow:hidden;background:#2B2420">${h((await jouer({ famille, ...o })).widget)}</section>`));
  writeFileSync(process.env.APERCU, `<meta charset=utf-8><style>*{box-sizing:border-box}body{display:flex;flex-wrap:wrap;gap:20px;width:560px;padding:20px;background:#7a8b99}</style>` + html.join(""));
}
