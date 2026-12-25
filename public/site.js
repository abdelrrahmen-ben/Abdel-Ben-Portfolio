/* Abdel Ben — site.js
   1. SITE : la configuration unique (prix, délais, formules, démos, contact).
      Entre SITE-DEBUT et SITE-FIN : JSON strict (guillemets doubles, pas de virgule finale),
      car outils/build.py le relit pour générer les pages.
      Chaîne vide "" = information à compléter (affichée « [À COMPLÉTER] »).
   2. Le reste : menu, en-tête, barre du bas, apparitions, fenêtre de démo, formulaire de devis. */

/* SITE-DEBUT */
const SITE = {
  "nom": "Abdel Ben",
  "metier": "Développeur web freelance",
  "nomLegal": "Abd-Elrahmen Ben Ammar",
  "statut": "entrepreneur individuel",
  "adresseWeb": "https://abdelben.fr",
  "contact": {
    "email": "contact@abdelben.fr",
    "telephone": "+33 7 71 04 61 89",
    "telephoneLien": "+33771046189",
    "disponibilite": "Joignable après 16 h 30, sinon laissez un message, je rappelle.",
    "disponibiliteCourte": "joignable après 16 h 30",
    "delaiReponse": "24 h ouvrées"
  },
  "legal": {
    "siret": "988 575 288 00010",
    "adresse": "4, rue Anne Frank, 91700 Sainte-Geneviève-des-Bois",
    "mediateur": "",
    "clientsProfessionnelsSeulement": true,
    "mediationTexte": "Offre réservée aux professionnels : la médiation de la consommation ne s'applique pas.",
    "cgv": {
      "validiteDevis": "15 jours",
      "paiementCreation": "50 % à l'acceptation du devis, 50 % à la mise en ligne",
      "paiementFormule": "chaque mois, d'avance",
      "moyensPaiement": "virement ou prélèvement",
      "delaiPaiement": "à réception de la facture",
      "tauxPenalites": "trois fois le taux d'intérêt légal",
      "suspension": "En cas de retard de paiement de plus de sept jours, l'hébergement du site peut être suspendu jusqu'au paiement complet.",
      "proprieteSite": "Le client devient propriétaire de son site après le paiement complet de la création.",
      "tribunal": "le tribunal de commerce d'Évry"
    },
    "miseAJour": "25/12/2026",
    "hebergeurNom": "Cloudflare, Inc. (service Cloudflare Pages)",
    "hebergeurAdresse": "101 Townsend Street, San Francisco, CA 94107, États-Unis",
    "hebergeurTelephone": "+1 650 319 8930"
  },
  "offre": {
    "tva": "TVA non applicable, art. 293 B du CGI",
    "creation": {
      "nom": "Création du site vitrine",
      "prix": 990,
      "mention": "",
      "pagesIncluses": 5,
      "retours": 2,
      "retourEnPlus": 30,
      "delai": "une semaine ouvrée",
      "delaiDetail": "Délai compté après validation de la maquette et réception de vos photos. Éléments reçus après 18 h, le week-end ou un jour férié : délai compté à partir du jour ouvré suivant à 8 h.",
      "domaine": "Le nom de domaine reste à la charge du client, à son nom."
    },
    "formules": [
      {
        "id": "hebergement",
        "nom": "Hébergement",
        "prixMois": 30,
        "modifications": 1,
        "depannage": "Sans dépannage",
        "depannageCourt": "Sans dépannage",
        "recommandee": false
      },
      {
        "id": "maintenance",
        "nom": "Hébergement + maintenance",
        "prixMois": 50,
        "modifications": 3,
        "depannage": "Si le site ne fonctionne plus",
        "depannageCourt": "Oui, si le site ne fonctionne plus",
        "recommandee": true
      }
    ],
    "delaiDepannage": "48 h ouvrées",
    "modification": {
      "caracteresMax": 500,
      "delai": "48 h ouvrées"
    },
    "modificationEnPlus": { "prix": 10, "maxParMois": 5 },
    "pageEnPlus": { "prix": 50, "prixMois": 5 },
    "duree": "Sans durée minimale, préavis d'un mois."
  },
  "demos": [
    {
      "id": "duval",
      "titre": "Plomberie Duval",
      "ville": "Metz",
      "metier": "Plombier chauffagiste",
      "description": "Un site de dépannage : bouton d'appel en haut de page, tarifs affichés avant intervention, communes desservies.",
      "points": ["Bouton d'appel en haut de chaque page", "Tarifs affichés avant intervention", "Une page par commune desservie (8 communes)", "28 pages, dont 3 articles de conseils"],
      "adresse": "https://plomberie.abdelben.fr/",
      "integrable": true,
      "capture": "/images/demo-duval-carte.webp",
      "captureLongue": "/images/demo-duval-page.webp",
      "captureLongueTaille": [1200, 6500]
    },
    {
      "id": "garnier",
      "titre": "Atelier Garnier Rénovation",
      "ville": "Lyon",
      "metier": "Rénovation intérieure",
      "description": "Un site de rénovation : chantiers en photos, déroulé d'un chantier, demande de devis en 3 étapes avec photos.",
      "points": ["Chantiers présentés en photos", "Déroulé d'un chantier, étape par étape", "Demande de devis en 3 étapes, avec envoi de photos", "19 pages, dont 6 pages de services"],
      "adresse": "https://renovation.abdelben.fr/",
      "integrable": true,
      "capture": "/images/demo-garnier-carte.webp",
      "captureLongue": "/images/demo-garnier-page.webp",
      "captureLongueTaille": [1200, 5331]
    },
    {
      "id": "ravel",
      "titre": "Maison Ravel",
      "ville": "Bordeaux",
      "metier": "Restaurant",
      "description": "Un site de restaurant : la carte et les prix, le lieu en photos, une demande de réservation, un accueil animé au défilement.",
      "points": ["Accueil animé au défilement", "Carte avec prix, allergènes et choix végétariens", "Formulaire de demande de réservation", "7 pages, dont le lieu et les infos pratiques"],
      "adresse": "https://restaurant.abdelben.fr/",
      "integrable": true,
      "capture": "/images/demo-ravel-carte.webp",
      "captureLongue": "/images/demo-ravel-page.webp",
      "captureLongueTaille": [1200, 6673]
    }
  ],
  "formulaire": {
    "endpoint": "/api/devis",
    "delaiMaxMs": 15000,
    "envoiMinimumMs": 3000
  }
};
/* SITE-FIN */

(function () {
  "use strict";
  document.documentElement.classList.add("js");

  const euros = (n) => n.toLocaleString("fr-FR") + "\u00a0€";
  const reduit = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (sel, racine) => (racine || document).querySelector(sel);
  const $$ = (sel, racine) => Array.from((racine || document).querySelectorAll(sel));

  /* ---------- Menu sur téléphone et tablette ---------- */
  const entete = $(".entete");
  const boutonMenu = $(".menu-bouton");
  if (entete && boutonMenu) {
    boutonMenu.hidden = false;
    const ouvrirMenu = (oui) => {
      entete.classList.toggle("menu-ouvert", oui);
      boutonMenu.setAttribute("aria-expanded", String(oui));
    };
    boutonMenu.addEventListener("click", () => ouvrirMenu(!entete.classList.contains("menu-ouvert")));
    $$(".nav-lien", entete).forEach((l) => l.addEventListener("click", () => ouvrirMenu(false)));
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && entete.classList.contains("menu-ouvert")) { ouvrirMenu(false); boutonMenu.focus(); }
    });
    document.addEventListener("click", (ev) => { if (!entete.contains(ev.target)) ouvrirMenu(false); });
  }

  /* ---------- En-tête : se cache quand on descend, revient quand on remonte ---------- */
  if (entete) {
    let dernier = window.scrollY;
    let prevu = false;
    const majEntete = () => {
      const y = window.scrollY;
      entete.classList.toggle("entete-defile", y > 8);
      if (!entete.classList.contains("menu-ouvert")) {
        if (y > dernier + 4 && y > 160) entete.classList.add("entete-cachee");
        else if (y < dernier - 4 || y < 160) entete.classList.remove("entete-cachee");
      }
      dernier = y;
      prevu = false;
    };
    window.addEventListener("scroll", () => {
      if (!prevu) { prevu = true; requestAnimationFrame(majEntete); }
    }, { passive: true });
    entete.addEventListener("focusin", () => entete.classList.remove("entete-cachee"));
    majEntete();
  }

  /* ---------- Barre du bas : visible seulement si aucun bouton d'appel ou de devis n'est à l'écran ---------- */
  const barreAction = $("#barre-action");
  if (barreAction) {
    const cibles = $$("[data-cta]");
    if ("IntersectionObserver" in window && cibles.length) {
      const visibles = new Set();
      const observateur = new IntersectionObserver((entrees) => {
        entrees.forEach((en) => (en.isIntersecting ? visibles.add(en.target) : visibles.delete(en.target)));
        barreAction.classList.toggle("barre-visible", visibles.size === 0);
      }, { rootMargin: "0px 0px -80px 0px" });
      cibles.forEach((c) => observateur.observe(c));
    } else {
      barreAction.classList.add("barre-visible");
    }
  }

  /* ---------- Apparition douce des blocs au défilement ---------- */
  const revelables = $$(".revele");
  if (revelables.length && "IntersectionObserver" in window && !reduit()) {
    document.documentElement.classList.add("anime");
    const observateur = new IntersectionObserver((entrees) => {
      entrees.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add("vu"); observateur.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.06 });
    revelables.forEach((el) => observateur.observe(el));
  }

  /* ---------- Fenêtre de démo ---------- */
  const fenetre = $("#fenetre-demo");
  if (fenetre && typeof fenetre.showModal === "function") {
    const cadre = $(".fd-cadre", fenetre);
    const zone = $(".fd-zone", fenetre);
    const titre = $("#fd-titre", fenetre);
    const barreAdresse = $(".fd-adresse", fenetre);
    const lienOnglet = $$("[data-fd-onglet]", fenetre);
    const boutonsVue = $$("[data-fd-vue]", fenetre);
    let index = 0;
    let vue = "ordinateur";
    let minuterie = null;
    let declencheur = null;

    const vider = () => {
      clearTimeout(minuterie);
      zone.replaceChildren();
    };

    const etatIndisponible = (demo) => {
      fenetre.dataset.etat = "indisponible";
      const tpl = $("#tpl-fd-indisponible").content.cloneNode(true);
      const lien = $("[data-fd-onglet-banniere]", tpl);
      if (demo.adresse) {
        lien.href = demo.adresse;
      } else {
        lien.removeAttribute("href");
        lien.setAttribute("aria-disabled", "true");
        $(".fd-sans-adresse", tpl).hidden = false;
      }
      const capture = $(".fd-capture", tpl);
      if (demo.captureLongue) {
        const img = document.createElement("img");
        img.src = demo.captureLongue;
        img.alt = "Capture complète du site de démonstration " + demo.titre + ", à faire défiler";
        img.decoding = "async";
        if (demo.captureLongueTaille && demo.captureLongueTaille[0]) {
          img.width = demo.captureLongueTaille[0];
          img.height = demo.captureLongueTaille[1];
        }
        capture.replaceChildren(img);
      } else {
        $(".fd-capture-texte", tpl).textContent = "Capture d'écran de « " + demo.titre + " » à venir.";
      }
      vider();
      zone.append(tpl);
    };

    const charger = () => {
      const demo = SITE.demos[index];
      titre.textContent = demo.titre + ", " + demo.ville;
      barreAdresse.textContent = demo.titre + ", " + demo.ville;
      lienOnglet.forEach((a) => {
        if (demo.adresse) {
          a.href = demo.adresse;
          a.removeAttribute("aria-disabled");
        } else {
          a.removeAttribute("href");
          a.setAttribute("aria-disabled", "true");
        }
      });
      if (!demo.adresse || !demo.integrable) {
        etatIndisponible(demo);
        return;
      }
      fenetre.dataset.etat = "chargement";
      vider();
      zone.append($("#tpl-fd-chargement").content.cloneNode(true));
      const iframe = document.createElement("iframe");
      iframe.title = "Démonstration : " + demo.titre + ", entreprise fictive";
      iframe.src = demo.adresse;
      iframe.loading = "lazy";
      iframe.referrerPolicy = "strict-origin-when-cross-origin";
      iframe.setAttribute("sandbox", "allow-scripts allow-same-origin");
      iframe.className = "fd-iframe";
      iframe.addEventListener("load", () => {
        clearTimeout(minuterie);
        fenetre.dataset.etat = "ouverte";
        const ch = $(".fd-chargement", zone);
        if (ch) ch.remove();
      }, { once: true });
      zone.append(iframe);
      minuterie = setTimeout(() => etatIndisponible(demo), 10000);
    };

    const choisirVue = (v) => {
      vue = v;
      cadre.dataset.vue = v;
      boutonsVue.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.fdVue === v)));
    };

    const ouvrir = (i, bouton) => {
      index = i;
      declencheur = bouton;
      choisirVue(vue);
      charger();
      document.documentElement.classList.add("fd-bloque");
      fenetre.showModal();
      $("[data-fd-fermer]", fenetre).focus();
    };

    const fermer = () => {
      if (!fenetre.open) return;
      const fin = () => {
        fenetre.close();
        fenetre.classList.remove("fd-sortie");
        vider();
        document.documentElement.classList.remove("fd-bloque");
        if (declencheur) declencheur.focus();
      };
      if (reduit()) { fin(); return; }
      fenetre.classList.add("fd-sortie");
      setTimeout(fin, 180);
    };

    $$("[data-demo-ouvrir]").forEach((b) => {
      b.addEventListener("click", (e) => {
        e.preventDefault();
        ouvrir(Number(b.dataset.demoOuvrir), b);
      });
    });
    $$("[data-fd-fermer]", fenetre).forEach((b) => b.addEventListener("click", fermer));
    $$("[data-fd-pas]", fenetre).forEach((b) => {
      b.addEventListener("click", () => {
        const n = SITE.demos.length;
        index = (index + Number(b.dataset.fdPas) + n) % n;
        charger();
      });
    });
    boutonsVue.forEach((b) => b.addEventListener("click", () => choisirVue(b.dataset.fdVue)));

    fenetre.addEventListener("cancel", (e) => { e.preventDefault(); fermer(); });
    fenetre.addEventListener("click", (e) => { if (e.target === fenetre) fermer(); });
    fenetre.addEventListener("keydown", (e) => {
      if (e.key !== "Tab") return;
      const f = $$("a[href], button:not([disabled]), iframe", fenetre).filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const premier = f[0], dernier = f[f.length - 1];
      if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus(); }
      else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus(); }
    });
  }

  /* ---------- Formulaire de devis ---------- */
  const form = $("#devis-form");
  if (!form) return;
  const O = SITE.offre;
  const etapes = $$(".etape", form);
  const estimation = $("#estimation-texte");
  const libelleEtape = $("#etape-libelle");
  const barre = $("#etape-barre");
  const progression = $("#etape-progression");
  const libelles = ["votre projet", "la formule mensuelle", "vos coordonnées"];
  const debut = Date.now();
  let etape = 0;

  $("#devis-envoyer").disabled = false;

  const valeur = (nom) => {
    const champ = form.elements[nom];
    return champ ? String(champ.value || "").trim() : "";
  };

  const calculer = () => {
    const pages = valeur("pages");
    const formule = O.formules.find((f) => f.id === valeur("formule"));
    const enPlus = pages === "plus" ? 1 : 0;
    const prix = O.creation.prix + enPlus * O.pageEnPlus.prix;
    const debutTexte = (enPlus ? "à partir de " : "") + euros(prix);
    if (!formule) return "Estimation : " + debutTexte + ", formule mensuelle à choisir";
    const mois = formule.prixMois + enPlus * O.pageEnPlus.prixMois;
    return "Estimation : " + debutTexte + " + " + euros(mois) + " par mois";
  };
  const majEstimation = () => { estimation.textContent = calculer(); };
  form.addEventListener("change", majEstimation);
  majEstimation();

  const montrerEtape = (n, focus) => {
    etape = n;
    etapes.forEach((el, i) => { el.hidden = i !== n; });
    libelleEtape.textContent = "Étape " + (n + 1) + " sur 3 : " + libelles[n];
    barre.style.width = ((n + 1) / 3 * 100) + "%";
    progression.setAttribute("aria-valuenow", String(n + 1));
    if (focus) libelleEtape.focus();
  };

  const erreur = (champ, message) => {
    const zoneErreur = $("#" + champ + "-erreur", form);
    const cible = form.querySelector("[data-champ='" + champ + "']");
    zoneErreur.textContent = message ? "Erreur : " + message : "";
    zoneErreur.hidden = !message;
    if (cible) {
      if (message) cible.setAttribute("aria-invalid", "true");
      else cible.removeAttribute("aria-invalid");
    }
    return !message;
  };

  const verifier = (n) => {
    const ok = [];
    if (n === 0) {
      ok.push(erreur("activite", valeur("activite") ? "" : "indiquez votre activité, par exemple « plombier »."));
      ok.push(erreur("pages", valeur("pages") ? "" : "choisissez un nombre de pages."));
    } else if (n === 1) {
      ok.push(erreur("formule", valeur("formule") ? "" : "choisissez une formule mensuelle."));
    } else {
      ok.push(erreur("nom", valeur("nom") ? "" : "indiquez votre nom."));
      ok.push(erreur("entreprise", valeur("entreprise") ? "" : "indiquez le nom de votre entreprise."));
      const c = valeur("contact");
      const email = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c);
      const tel = c.replace(/[^\d]/g, "").length >= 10;
      ok.push(erreur("contact", !c ? "indiquez un téléphone ou un email." : (email || tel ? "" : "ce téléphone ou cet email semble incomplet.")));
    }
    if (ok.includes(false)) {
      const premier = form.querySelector(".etape:not([hidden]) [aria-invalid='true']");
      if (premier) premier.focus();
      return false;
    }
    return true;
  };

  montrerEtape(0, false);

  $$("[data-etape-suivante]", form).forEach((b) => b.addEventListener("click", () => {
    if (verifier(etape)) montrerEtape(etape + 1, true);
  }));
  $$("[data-etape-precedente]", form).forEach((b) => b.addEventListener("click", () => montrerEtape(etape - 1, true)));

  const alerte = $("#devis-alerte");
  const statut = $("#devis-statut");
  const champsEtape3 = $$(".etape-3 input, .etape-3 textarea, .etape-3 button", form);

  const occupe = (oui) => {
    form.setAttribute("aria-busy", String(oui));
    form.classList.toggle("envoi", oui);
    champsEtape3.forEach((el) => { el.disabled = oui; });
    $("#devis-envoyer").textContent = oui ? "Envoi en cours…" : (form.dataset.essai ? "Réessayer l'envoi" : "Envoyer ma demande");
    statut.hidden = !oui;
  };

  const montrerAlerte = (type) => {
    const tpl = $("#tpl-alerte-" + type);
    alerte.replaceChildren(tpl.content.cloneNode(true));
    alerte.hidden = false;
    alerte.focus();
  };

  const reussite = () => {
    const bloc = $("#devis-envoye");
    form.hidden = true;
    bloc.hidden = false;
    bloc.focus();
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (etape !== 2) { if (verifier(etape)) montrerEtape(etape + 1, true); return; }
    if (!verifier(2)) return;
    alerte.hidden = true;
    // Piège anti-robot : champ caché rempli, ou envoi trop rapide → on n'envoie rien.
    if (valeur("site_web") || Date.now() - debut < SITE.formulaire.envoiMinimumMs) { reussite(); return; }
    if (!SITE.formulaire.endpoint) { montrerAlerte("non-branche"); return; }
    occupe(true);
    const donnees = {
      activite: valeur("activite"),
      pages: valeur("pages"),
      formule: valeur("formule"),
      nom: valeur("nom"),
      entreprise: valeur("entreprise"),
      contact: valeur("contact"),
      projet: valeur("projet"),
      estimation: calculer()
    };
    const arret = new AbortController();
    const delai = setTimeout(() => arret.abort(), SITE.formulaire.delaiMaxMs);
    try {
      const rep = await fetch(SITE.formulaire.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(donnees),
        signal: arret.signal
      });
      clearTimeout(delai);
      if (!rep.ok) throw new Error("HTTP " + rep.status);
      occupe(false);
      reussite();
    } catch (err) {
      clearTimeout(delai);
      form.dataset.essai = "1";
      occupe(false);
      montrerAlerte("erreur");
    }
  });
})();
