/* Message de premier contact et liens d'envoi. Rien ne part tout seul : c'est vous qui appuyez sur Envoyer. */
export function ecrire(modele, p) {
  const mots = {
    bonjour: p.prenom ? `Bonjour ${p.prenom}` : "Bonjour",
    prenom: p.prenom, entreprise: p.entreprise, ville: p.ville, lien: p.lien,
  };
  return modele.replace(/\{(\w+)\}/g, (tout, cle) => (Object.hasOwn(mots, cle) ? mots[cle] : tout));
}

export function liensEnvoi(p, texte) {
  const t = encodeURIComponent(texte);
  return {
    whatsapp: p.telephone && `https://wa.me/${p.telephone.slice(1)}?text=${t}`,
    sms: p.telephone && `sms:${p.telephone}?&body=${t}`,
    email: p.email && `mailto:${encodeURIComponent(p.email).replace("%40", "@")}?subject=${encodeURIComponent("Une démo de site pour " + p.entreprise)}&body=${t}`,
  };
}

// En France, seuls les 06 et 07 sont des mobiles.
export const estFixe = (tel) => /^\+33[1-589]/.test(tel);
export const lisible = (tel) => (/^\+33\d{9}$/.test(tel) ? ("0" + tel.slice(3)).replace(/(\d\d)(?=\d)/g, "$1 ") : tel);
