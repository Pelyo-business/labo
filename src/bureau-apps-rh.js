/* =============================================================================
   PELYO BUREAU — dossier du salarié, paie et paramètres sociaux (17 déc. 2026).
   ES5 strict. La fiche d'un membre de l'équipe devient un vrai dossier du personnel :
   identité, contrat (convention HCR), rémunération et coût employeur, temps de travail
   et congés, bulletins de paie, conformité (DPAE, visites, documents), historique.
   Les heures du planning sont lues pour la paie : ce que le patron a ajouté au-delà du
   contrat est payé avec les majorations de la convention.
   Les montants viennent du moteur PelyoPaie (bureau-paie.js), contrôlé contre le modèle
   public de l'Urssaf. Tout reste de la démonstration gardée sur l'appareil.
   Expose window.PelyoRH.
   ========================================================================== */
(function (racine) {
  "use strict";
  var doc = racine.document;
  var B = racine.PelyoBureau, bus = racine.PelyoBus, L = racine.PelyoBureauLogique, D = racine.PelyoBureauDonnees, S = racine.PelyoBureauService;
  var Log = racine.PelyoLogiciel, V = racine.PelyoVues, A = racine.PelyoApps, P = racine.PelyoPaie, PDF = racine.PelyoPdf;
  var el = Log.el, bouton = Log.bouton, lien = Log.lien, protege = Log.protege;

  /* ---------------------------------------------------------------------
     1. Données du dossier (valeurs par défaut selon le rôle, rien d'écrit tant qu'on ne modifie pas)
     ------------------------------------------------------------------- */
  var SALARIES = ["gerant", "cuisine", "caisse", "livreur"];
  var GRILLE_HCR = { I: [0, 0, 0], II: [12.31, 12.55, 13.17], III: [13.32, 13.54, 14.00], IV: [14.40, 14.77, 15.40], V: [18.43, 21.78, 28.12] };
  var PAR_ROLE = {
    gerant: { entree: "2024-03-04", poste: "Responsable de salle", statut: "Agent de maîtrise", niveau: "IV", echelon: "1", heuresSemaine: 39, tauxHoraire: 15.2 },
    cuisine: { entree: "2025-02-10", poste: "Cuisinier", statut: "Employé", niveau: "II", echelon: "3", heuresSemaine: 35, tauxHoraire: 13.4 },
    caisse: { entree: "2025-09-01", poste: "Employé polyvalent de restauration", statut: "Employé", niveau: "I", echelon: "1", heuresSemaine: 35, tauxHoraire: 12.31 },
    livreur: { entree: "2026-06-15", poste: "Livreur", statut: "Employé", niveau: "I", echelon: "1", heuresSemaine: 24, tauxHoraire: 12.31 }
  };
  function defauts(m) {
    var r = PAR_ROLE[m.role] || PAR_ROLE.caisse;
    return {
      identite: { civilite: "", nomNaissance: "", dateNaissance: "", lieuNaissance: "", nationalite: "Française", numeroSS: "", situation: "", enfants: 0, telephone: "", adresse: "", codePostal: "", ville: "", urgenceNom: "", urgenceTel: "", urgenceLien: "" },
      contrat: { type: "CDI", dateEntree: r.entree || "", dateFin: "", essaiMois: 2, poste: r.poste, statut: r.statut, niveau: r.niveau, echelon: r.echelon, heuresSemaine: r.heuresSemaine, jourRepos: "Dimanche", lieu: "Établissement principal", motifCdd: "" },
      paie: { tauxHoraire: r.tauxHoraire, primeFixe: 0, repasParMois: 0, transportMensuel: 0, mutuelle: "Adhérent", mutuelleEmployeur: 0, mutuelleSalarie: 0, prevoyanceEmployeur: 0, prevoyanceSalarie: 0, pasTaux: 0, alsaceMoselle: "Non", iban: "" },
      temps: { cpPris: 0, cpReport: 0 },
      absences: [],
      conformite: { dpae: "", contratSigne: "Non", registre: "Non", visite: "", titreSejour: "", haccp: "", mutuelleDocument: "Non", identiteCopie: "Non", ribRecu: "Non", permis: "", assuranceVehicule: "" },
      bulletins: []
    };
  }
  function fusion(base, ajout) {
    var k, res = {};
    for (k in base) { if (base.hasOwnProperty(k)) { res[k] = base[k]; } }
    for (k in (ajout || {})) {
      if (!ajout.hasOwnProperty(k)) { continue; }
      if (ajout[k] && typeof ajout[k] === "object" && !Array.isArray(ajout[k]) && base[k] && typeof base[k] === "object" && !Array.isArray(base[k])) { res[k] = fusion(base[k], ajout[k]); } else { res[k] = ajout[k]; }
    }
    return res;
  }
  function lireRh(m) { return fusion(defauts(m), m.rh || {}); }
  function estSalarie(m) { return SALARIES.indexOf(m.role) >= 0; }
  function copie(o) { return JSON.parse(JSON.stringify(o)); }
  function definir(rh, chemin, valeur) {
    var a = chemin.split("."), n = rh, i;
    for (i = 0; i < a.length - 1; i++) { if (!n[a[i]] || typeof n[a[i]] !== "object") { n[a[i]] = {}; } n = n[a[i]]; }
    n[a[a.length - 1]] = valeur;
  }
  function lire(rh, chemin) { var a = chemin.split("."), n = rh, i; for (i = 0; i < a.length && n != null; i++) { n = n[a[i]]; } return n; }
  function ecrire(m, chemin, valeur, libelle, sensible) {
    var rh = copie(m.rh || {}), avant = lire(lireRh(m), chemin);
    definir(rh, chemin, valeur);
    var f = function (v) { return v === "" || v == null ? "vide" : String(v); };
    var texte = libelle + (sensible ? " modifié" : " : " + f(avant) + " → " + f(valeur));
    bus.modifier("equipe", m.id, { rh: rh }, { texte: texte });
  }
  function parametres() { return P.fusionner(P.PARAMS_DEFAUT, bus.prefs.lire("paie:parametres", null)); }
  function societe() {
    var s = bus.prefs.lire("paie:societe", null) || {};
    return { nom: s.nom || "ARTURO SAS (Pelyo)", siret: s.siret || "", adresse: s.adresse || "", codePostal: s.codePostal || "", ville: s.ville || "", naf: s.naf || "5610A", urssaf: s.urssaf || "", convention: "Hôtels, cafés, restaurants (HCR) — IDCC 1979" };
  }
  function aujourdhui() { return D.jour(); }
  function nombre(n, mot, pluriel) { return n + " " + (n > 1 ? (pluriel || mot + "s") : mot); }
  function f2(n) { return P.euros(n); }
  function dateFr(iso) { if (!iso) { return "—"; } var a = String(iso).split("-"); return a.length === 3 ? a[2] + "/" + a[1] + "/" + a[0] : iso; }
  function jours(deIso, aIso) { return Math.round((new Date(aIso + "T12:00:00") - new Date(deIso + "T12:00:00")) / 86400000); }
  function ajouterMois(iso, n) { var d = new Date(iso + "T12:00:00"); d.setMonth(d.getMonth() + n); return d.getFullYear() + "-" + (d.getMonth() < 9 ? "0" : "") + (d.getMonth() + 1) + "-" + (d.getDate() < 10 ? "0" : "") + d.getDate(); }
  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  function moisTexte(m) { var a = m.split("-"); return MOIS[Number(a[1]) - 1] + " " + a[0]; }
  function moisCourant() { return aujourdhui().slice(0, 7); }
  function moisDepuis(n) { var d = new Date(aujourdhui() + "T12:00:00"); d.setDate(1); d.setMonth(d.getMonth() - n); return d.getFullYear() + "-" + (d.getMonth() < 9 ? "0" : "") + (d.getMonth() + 1); }
  function ancienneteTexte(iso) {
    if (!iso) { return "—"; }
    var j = jours(iso, aujourdhui());
    if (j < 0) { return "Pas encore arrivé"; }
    var m = Math.floor(j / 30.4375), a = Math.floor(m / 12);
    return a >= 1 ? a + " an" + (a > 1 ? "s" : "") + (m % 12 ? " " + (m % 12) + " mois" : "") : (m >= 1 ? m + " mois" : j + " jour" + (j > 1 ? "s" : ""));
  }
  function minimumConventionnel(niveau, echelon, params) {
    var g = GRILLE_HCR[niveau], e = Number(echelon) - 1;
    var v = g && g[e] != null ? g[e] : 0;
    return Math.max(v, params.smicHoraire);
  }

  /* ---------------------------------------------------------------------
     2. Champs et sections du dossier
     ------------------------------------------------------------------- */
  function champ(m, libelle, chemin, o) {
    o = o || {};
    var rh = lireRh(m), v = lire(rh, chemin);
    var type = o.type || "text", choix = o.choix || null;
    var valeur = v == null ? "" : v;
    if (o.masque && valeur) { valeur = valeur; }
    return A.champEdition(libelle, {
      cle: "rh-" + chemin.replace(/\./g, "-"), type: type === "tel" ? "text" : type, choix: choix, valeur: valeur, max: o.max || 80, min: o.min, borneMax: o.borneMax,
      valider: function (x) {
        if (o.requis && !String(x).replace(/\s/g, "")) { return "Ce champ est obligatoire."; }
        if (type === "number" && x !== "" && isNaN(Number(String(x).replace(",", ".")))) { return "Indiquez un nombre."; }
        if (type === "number" && o.min != null && x !== "" && Number(String(x).replace(",", ".")) < o.min) { return "Minimum : " + o.min + "."; }
        if (o.valider) { return o.valider(x); }
        return null;
      },
      surChange: function (x) {
        var val = type === "number" ? (x === "" ? 0 : Number(String(x).replace(",", "."))) : x;
        ecrire(m, chemin, val, libelle, o.sensible);
        if (o.apres) { o.apres(val); }
      }
    });
  }
  function section(titre, aide, champs, test) {
    return el("section", { classe: "b-rh__section", "data-b-rh": test || null }, [
      el("div", { classe: "b-rh__section-tete" }, [el("h2", { classe: "b-rh__titre", texte: titre }), aide ? el("p", { classe: "b-rh__aide b-texte-doux", texte: aide }) : null]),
      el("div", { classe: "b-fiche__grille b-rh__grille" }, champs)
    ]);
  }
  function lectureRh(libelle, valeur, alerte) {
    var c = A.champLecture(libelle, valeur);
    if (alerte) { c.classList.add("b-rh__champ--alerte"); }
    return c;
  }
  function pastille(texte, etat) { return el("span", { classe: "b-rh__etat b-rh__etat--" + (etat || "info"), texte: texte }); }
  function masquer(v, n) { v = String(v || ""); return v ? v.replace(/\s/g, "").slice(0, n) + " •••• " + v.slice(-3) : ""; }

  /* ---- Identité ---- */
  function ongletIdentite(m, ctx) {
    var rh = lireRh(m), n = ctx.noeud;
    n.appendChild(section("État civil", "Ces informations figurent sur le contrat et le bulletin de paie.", [
      A.champEdition("Nom d'usage", { cle: "nom", valeur: m.nom, max: 60, valider: function (v) { return v.replace(/\s/g, "") ? null : "Indiquez un nom."; }, surChange: function (v) { bus.modifier("equipe", m.id, { nom: v.replace(/^\s+|\s+$/g, "") }, { libelles: { nom: "Nom" } }); } }),
      champ(m, "Civilité", "identite.civilite", { type: "select", choix: ["", "Madame", "Monsieur", "Autre"] }),
      champ(m, "Nom de naissance", "identite.nomNaissance", { max: 60 }),
      champ(m, "Date de naissance", "identite.dateNaissance", { type: "date", valider: function (x) { return !x || x < aujourdhui() ? null : "La date doit être passée."; } }),
      champ(m, "Lieu de naissance", "identite.lieuNaissance", { max: 80 }),
      champ(m, "Nationalité", "identite.nationalite", { max: 40 }),
      champ(m, "N° de sécurité sociale", "identite.numeroSS", { max: 21, sensible: true, valider: function (x) { var c = String(x).replace(/\s/g, ""); return !c || /^[12]\d{14}$/.test(c) || /^[12]\d{12}$/.test(c) ? null : "13 chiffres, plus la clé de 2 chiffres : 15 au total, commençant par 1 ou 2."; } }),
      champ(m, "Situation familiale", "identite.situation", { type: "select", choix: ["", "Célibataire", "Marié(e)", "Pacsé(e)", "Concubinage", "Divorcé(e)", "Veuf(ve)"] }),
      champ(m, "Enfants à charge", "identite.enfants", { type: "number", min: 0, borneMax: 20 })
    ], "identite"));
    n.appendChild(section("Coordonnées", "Pour l'envoi du bulletin et des courriers.", [
      A.champEdition("Courriel", { cle: "courriel", type: "email", valeur: m.courriel, max: 80, valider: function (v) { return !v || L.validerCourriel(v) ? null : "Ce courriel n'est pas valide."; }, surChange: function (v) { bus.modifier("equipe", m.id, { courriel: v }, { libelles: { courriel: "Courriel" } }); } }),
      champ(m, "Téléphone", "identite.telephone", { max: 20, valider: function (x) { return !x || /^[0-9 +().-]{6,20}$/.test(x) ? null : "Numéro non valide."; } }),
      champ(m, "Adresse", "identite.adresse", { max: 120 }),
      champ(m, "Code postal", "identite.codePostal", { max: 10 }),
      champ(m, "Ville", "identite.ville", { max: 60 })
    ], "coordonnees"));
    n.appendChild(section("Personne à prévenir en cas d'urgence", "Accident, malaise, fermeture imprévue.", [
      champ(m, "Nom", "identite.urgenceNom", { max: 60 }),
      champ(m, "Téléphone", "identite.urgenceTel", { max: 20 }),
      champ(m, "Lien", "identite.urgenceLien", { max: 40 })
    ], "urgence"));
    n.appendChild(section("Accès au logiciel", "Le rôle décide des apps que la personne peut ouvrir.", [
      A.champEdition("Rôle", { cle: "role", type: "select", choix: S.ROLES.map(function (r) { return r.libelle; }), valeur: ctx.roleLibelle(m.role), valider: function (v) { return ctx.dernierPatron && v !== "Patron" ? "Il faut toujours un patron : nommez-en un autre d'abord." : null; }, surChange: function (v) {
        var r = S.ROLES.filter(function (o) { return o.libelle === v; })[0];
        if (r) { bus.modifier("equipe", m.id, { role: r.id }, { libelles: { role: "Rôle" }, formats: { role: ctx.roleLibelle } }); }
      } }),
      A.champLecture("Apps accessibles", ctx.droits[m.role].map(function (a) { var d = Log.definition(a); return d ? d.nom : a; }).join(", "))
    ], "acces"));
  }

  /* ---- Contrat ---- */
  function ongletContrat(m, ctx) {
    var rh = lireRh(m), c = rh.contrat, n = ctx.noeud, p = parametres();
    var cdd = c.type === "CDD" || c.type === "CDD d'usage (extra)" || c.type === "Apprentissage" || c.type === "Professionnalisation" || c.type === "Stage";
    var fin = c.dateEntree && c.essaiMois ? ajouterMois(c.dateEntree, Number(c.essaiMois)) : "";
    var mini = minimumConventionnel(c.niveau, c.echelon, p);
    var sous = rh.paie.tauxHoraire < mini - 0.004;
    if (!estSalarie(m)) { n.appendChild(el("p", { classe: "b-svc-note", texte: m.role === "patron" ? "Le président de la société n'a pas de contrat de travail ni de salaire : sa rémunération se décide en assemblée. Cette fiche reste utile pour ses coordonnées." : "Ce membre est un intervenant extérieur : pas de contrat de travail dans Pelyo." })); }
    n.appendChild(section("Le contrat", "Ce que dit le contrat de travail signé. Les durées et le salaire viennent d'ici pour la paie.", [
      champ(m, "Type de contrat", "contrat.type", { type: "select", choix: ["CDI", "CDD", "CDD d'usage (extra)", "Apprentissage", "Professionnalisation", "Stage", "Mandataire social"] }),
      champ(m, "Date d'entrée", "contrat.dateEntree", { type: "date" }),
      cdd ? champ(m, "Date de fin prévue", "contrat.dateFin", { type: "date", valider: function (x) { return !x || !c.dateEntree || x >= c.dateEntree ? null : "La fin doit suivre l'entrée."; } }) : null,
      cdd ? champ(m, "Motif du CDD", "contrat.motifCdd", { max: 120 }) : null,
      champ(m, "Période d'essai (mois)", "contrat.essaiMois", { type: "number", min: 0, borneMax: 4 }),
      lectureRh("Fin de la période d'essai", fin ? dateFr(fin) + (fin < aujourdhui() ? " (terminée)" : " (dans " + nombre(jours(aujourdhui(), fin), "jour") + ")") : "—"),
      lectureRh("Ancienneté", ancienneteTexte(c.dateEntree))
    ], "contrat"));
    n.appendChild(section("Emploi et classification", "Convention collective nationale des hôtels, cafés, restaurants (HCR, IDCC 1979).", [
      champ(m, "Emploi", "contrat.poste", { max: 80 }),
      champ(m, "Statut", "contrat.statut", { type: "select", choix: ["Employé", "Agent de maîtrise", "Cadre"] }),
      champ(m, "Niveau", "contrat.niveau", { type: "select", choix: ["I", "II", "III", "IV", "V"] }),
      champ(m, "Échelon", "contrat.echelon", { type: "select", choix: ["1", "2", "3"] }),
      lectureRh("Minimum conventionnel", f2(mini) + " brut / h (le SMIC si la grille est en dessous)", sous),
      lectureRh("Convention collective", societe().convention)
    ], "classification"));
    n.appendChild(section("Durée et organisation du travail", "Au-delà de la durée du contrat, les heures sont payées en heures supplémentaires.", [
      champ(m, "Durée hebdomadaire (heures)", "contrat.heuresSemaine", { type: "number", min: 1, borneMax: 48 }),
      lectureRh("Temps de travail", Number(c.heuresSemaine) >= 35 ? "Temps plein" + (Number(c.heuresSemaine) > 35 ? " (heures supplémentaires structurelles : " + P.r2((Number(c.heuresSemaine) - 35) * 52 / 12) + " h par mois)" : "") : "Temps partiel (" + nombre(Math.round(Number(c.heuresSemaine) * 52 / 12 * 100) / 100, "heure") + " par mois)"),
      champ(m, "Jour de repos hebdomadaire", "contrat.jourRepos", { type: "select", choix: ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Tournant"] }),
      champ(m, "Lieu de travail", "contrat.lieu", { max: 100 })
    ], "organisation"));
  }

  /* ---- Simulation de coût (carte) ---- */
  function barreRepartition(res) {
    var t = res.totaux, total = t.coutTotalEmployeur || 1;
    var parts = [
      { cle: "net", libelle: "Net payé au salarié", v: t.netAPayer + (res.avantage ? res.avantage.montant : 0) },
      { cle: "sal", libelle: "Cotisations et CSG du salarié", v: t.cotisationsSalariales + t.csgCrds },
      { cle: "pat", libelle: "Charges de l'employeur", v: t.chargesApresReductions }
    ];
    var somme = parts.reduce(function (s, x) { return s + Math.max(0, x.v); }, 0) || 1;
    return el("div", { classe: "b-rh__repartition", "data-b-repartition": "" }, [
      el("div", { classe: "b-rh__barre", role: "img", "aria-label": "Répartition du coût employeur" }, parts.map(function (x) { return el("span", { classe: "b-rh__part b-rh__part--" + x.cle, style: { width: (Math.max(0, x.v) / somme * 100) + "%" } }); })),
      el("ul", { classe: "b-rh__legende" }, parts.map(function (x) { return el("li", {}, [el("span", { classe: "b-rh__puce b-rh__puce--" + x.cle }), el("span", { texte: x.libelle }), el("strong", { classe: "b-chiffres", texte: f2(x.v) }), el("span", { classe: "b-texte-doux b-chiffres", texte: Math.round(Math.max(0, x.v) / somme * 100) + " %" })]); }))
    ]);
  }
  function entreeCalcul(m, rh) {
    return { tauxHoraire: Number(rh.paie.tauxHoraire) || 0, heuresSemaine: Number(rh.contrat.heuresSemaine) || 35, cadre: rh.contrat.statut === "Cadre", alsaceMoselle: rh.paie.alsaceMoselle === "Oui",
      mutuelleEmployeur: rh.paie.mutuelle === "Adhérent" ? Number(rh.paie.mutuelleEmployeur) || 0 : 0, mutuelleSalarie: rh.paie.mutuelle === "Adhérent" ? Number(rh.paie.mutuelleSalarie) || 0 : 0,
      prevoyanceEmployeur: Number(rh.paie.prevoyanceEmployeur) || 0, prevoyanceSalarie: Number(rh.paie.prevoyanceSalarie) || 0, pasTaux: Number(rh.paie.pasTaux) || 0 };
  }

  /* ---- Rémunération ---- */
  function ongletRemuneration(m, ctx) {
    var rh = lireRh(m), n = ctx.noeud, p = parametres();
    if (!estSalarie(m)) { n.appendChild(el("p", { classe: "b-svc-note", texte: m.role === "patron" ? "Le président ne perçoit pas de salaire (décision de l'associé unique). Aucun bulletin n'est produit." : "Intervenant extérieur : il facture, il n'est pas payé par bulletin." })); return; }
    var mini = minimumConventionnel(rh.contrat.niveau, rh.contrat.echelon, p);
    var sous = Number(rh.paie.tauxHoraire) < mini - 0.004;
    var res = P.calculer(p, entreeCalcul(m, rh), { primes: Number(rh.paie.primeFixe) ? [{ libelle: "Prime mensuelle", montant: Number(rh.paie.primeFixe) }] : [], repas: Number(rh.paie.repasParMois) || 0, remboursementTransport: P.r2((Number(rh.paie.transportMensuel) || 0) / 2) });
    n.appendChild(el("section", { classe: "b-rh__hero", "data-b-rh": "cout" }, [
      el("div", { classe: "b-rh__hero-bloc" }, [el("p", { classe: "b-rh__sur", texte: "Salaire brut mensuel" }), el("p", { classe: "b-rh__grand b-chiffres", "data-b-brut": String(res.brut), texte: f2(res.brut) }), el("p", { classe: "b-texte-doux", texte: "pour un mois complet au contrat" })]),
      el("div", { classe: "b-rh__hero-bloc" }, [el("p", { classe: "b-rh__sur", texte: "Net à payer (avant mutuelle personnelle)" }), el("p", { classe: "b-rh__grand b-chiffres", "data-b-net": String(res.totaux.netAPayer), texte: f2(res.totaux.netAPayer) }), el("p", { classe: "b-texte-doux", texte: "après cotisations, CSG et prélèvement à la source" })]),
      el("div", { classe: "b-rh__hero-bloc" }, [el("p", { classe: "b-rh__sur", texte: "Coût total pour la société" }), el("p", { classe: "b-rh__grand b-chiffres", "data-b-cout": String(res.totaux.coutTotalEmployeur), texte: f2(res.totaux.coutTotalEmployeur) }), el("p", { classe: "b-texte-doux", texte: "dont " + f2(res.totaux.chargesApresReductions) + " de charges patronales" + (res.totaux.rgdu ? " (après " + f2(res.totaux.rgdu) + " de réduction générale)" : "") })])
    ]));
    n.appendChild(barreRepartition(res));
    n.appendChild(section("Salaire", sous ? "Attention : le taux est en dessous du minimum de la convention." : "Le taux horaire brut sert de base à toute la paie.", [
      champ(m, "Taux horaire brut (€)", "paie.tauxHoraire", { type: "number", min: p.smicHoraire, valider: function (x) { return Number(String(x).replace(",", ".")) < p.smicHoraire ? "Le SMIC horaire brut est de " + String(p.smicHoraire).replace(".", ",") + " €." : null; } }),
      lectureRh("Minimum de la convention", f2(mini) + " / h", sous),
      champ(m, "Prime mensuelle fixe (€)", "paie.primeFixe", { type: "number", min: 0 }),
      champ(m, "Repas pris sur place (par mois)", "paie.repasParMois", { type: "number", min: 0, borneMax: 62 }),
      lectureRh("Avantage en nature repas", f2(P.r2((Number(rh.paie.repasParMois) || 0) * p.repasNature)) + " par mois (" + f2(p.repasNature) + " le repas)"),
      champ(m, "Abonnement de transport (€ par mois)", "paie.transportMensuel", { type: "number", min: 0 }),
      lectureRh("Remboursement employeur (50 %)", f2(P.r2((Number(rh.paie.transportMensuel) || 0) / 2)) + " par mois")
    ], "salaire"));
    n.appendChild(section("Mutuelle et prévoyance", "La mutuelle est obligatoire dans la branche : l'employeur prend en charge au moins la moitié. Renseignez les montants de votre contrat collectif.", [
      champ(m, "Mutuelle", "paie.mutuelle", { type: "select", choix: ["Adhérent", "Dispense justifiée"] }),
      champ(m, "Mutuelle : part employeur (€ par mois)", "paie.mutuelleEmployeur", { type: "number", min: 0 }),
      champ(m, "Mutuelle : part salarié (€ par mois)", "paie.mutuelleSalarie", { type: "number", min: 0 }),
      champ(m, "Prévoyance : part employeur (€ par mois)", "paie.prevoyanceEmployeur", { type: "number", min: 0 }),
      champ(m, "Prévoyance : part salarié (€ par mois)", "paie.prevoyanceSalarie", { type: "number", min: 0 })
    ], "mutuelle"));
    n.appendChild(section("Impôt et banque", "Le taux de prélèvement à la source est communiqué chaque année par l'administration fiscale (DSN).", [
      champ(m, "Taux de prélèvement à la source (%)", "paie.pasTaux", { type: "number", min: 0, borneMax: 43 }),
      champ(m, "Régime Alsace-Moselle", "paie.alsaceMoselle", { type: "select", choix: ["Non", "Oui"] }),
      A.champEdition("IBAN pour le virement du salaire", { cle: "rh-paie-iban", valeur: rh.paie.iban, max: 34, valider: function (x) { var c = String(x).replace(/\s/g, "").toUpperCase(); return !c || /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(c) ? null : "IBAN non valide."; }, surChange: function (x) { ecrire(m, "paie.iban", String(x).replace(/\s/g, "").toUpperCase(), "IBAN", true); } })
    ], "banque"));
    n.appendChild(el("p", { classe: "b-svc-note", "data-b-demo": "paie", texte: "Simulation avec les taux 2026 contrôlés sur le modèle de l'Urssaf. Elle ne remplace pas la DSN : le bulletin officiel et la déclaration passent par un logiciel de paie agréé ou votre cabinet comptable." }));
  }

  /* ---- Temps de travail et congés ---- */
  function typesAbsence() { return ["Congés payés", "Maladie", "Accident du travail", "Congé sans solde", "Absence injustifiée", "Formation", "Jour férié travaillé", "Autre"]; }
  function ongletTemps(m, ctx) {
    var rh = lireRh(m), n = ctx.noeud, p = parametres();
    var entree = rh.contrat.dateEntree;
    var moisAcquis = entree ? Math.max(0, Math.min(12, Math.floor(jours(entree > aujourdhui().slice(0, 4) + "-06-01" ? entree : aujourdhui().slice(0, 4) + "-06-01", aujourdhui()) / 30.4375))) : 0;
    var acquis = Math.round(moisAcquis * 2.5 * 2) / 2, pris = Number(rh.temps.cpPris) || 0, report = Number(rh.temps.cpReport) || 0;
    var solde = acquis + report - pris;
    var creneaux = bus.tous("planning").filter(function (c) { return c.membre === m.id; });
    var sem = ctx.creneauxSemaine, heuresSem = S.totalSemaine(sem, m.id) / 60;
    var alertes = S.alertesPlanning(bus.tous("planning")).filter(function (a) { return a.membre === m.id; });
    var supBulletins = (rh.bulletins || []).filter(function (b) { return b.mois.slice(0, 4) === aujourdhui().slice(0, 4); }).reduce(function (t, b) { return t + (b.heuresSup || 0); }, 0);
    var c = Number(rh.contrat.heuresSemaine) || 35;
    n.appendChild(el("div", { classe: "b-svc-kpis b-rh__kpis" }, [
      el("div", { classe: "b-carte b-svc-kpi", "data-b-kpi": "rh-heures" }, [el("span", { classe: "b-svc-kpi__libelle", texte: "Planning de la semaine" }), el("strong", { classe: "b-svc-kpi__valeur b-chiffres", texte: S.heuresTexte(Math.round(heuresSem * 60)) }), el("span", { classe: "b-svc-kpi__aide", texte: heuresSem > c ? "+" + P.r2(heuresSem - c) + " h au-dessus du contrat (" + c + " h)" : "contrat : " + c + " h" })]),
      el("div", { classe: "b-carte b-svc-kpi", "data-b-kpi": "rh-cp" }, [el("span", { classe: "b-svc-kpi__libelle", texte: "Congés payés restants" }), el("strong", { classe: "b-svc-kpi__valeur b-chiffres", texte: String(solde).replace(".", ",") + " j" }), el("span", { classe: "b-svc-kpi__aide", texte: "2,5 jours ouvrables acquis par mois" })]),
      el("div", { classe: "b-carte b-svc-kpi", "data-b-kpi": "rh-sup" }, [el("span", { classe: "b-svc-kpi__libelle", texte: "Heures supplémentaires de l'année" }), el("strong", { classe: "b-svc-kpi__valeur b-chiffres", texte: P.r2(supBulletins) + " h" }), el("span", { classe: "b-svc-kpi__aide", texte: "sur " + p.heuresSup.contingent + " h de contingent annuel" })])
    ]));
    if (alertes.length) {
      n.appendChild(el("section", { classe: "b-rh__section" }, [el("h2", { classe: "b-rh__titre", texte: "Temps de travail à vérifier" }), el("ul", { classe: "b-rh__alertes" }, alertes.map(function (a) { return el("li", {}, [pastille("Attention", "alerte"), el("span", { texte: a.texte || a.message || String(a.type || "Dépassement") })]); }))]));
    }
    n.appendChild(section("Congés payés", "Période de référence du 1er juin au 31 mai. Les jours acquis sont une estimation à partir de la date d'entrée.", [
      lectureRh("Acquis sur la période (estimation)", String(acquis).replace(".", ",") + " jours ouvrables"),
      champ(m, "Reportés de la période précédente (jours)", "temps.cpReport", { type: "number", min: 0, borneMax: 60 }),
      champ(m, "Pris sur la période (jours)", "temps.cpPris", { type: "number", min: 0, borneMax: 60 }),
      lectureRh("Solde", String(solde).replace(".", ",") + " jours ouvrables", solde < 0)
    ], "conges"));
    var absences = (rh.absences || []).slice().sort(function (a, b) { return a.du < b.du ? 1 : -1; });
    var liste = el("ul", { classe: "b-rh__absences", "data-b-absences": String(absences.length) });
    absences.forEach(function (a) {
      liste.appendChild(el("li", { classe: "b-rh__absence", "data-b-absence": a.id }, [
        el("strong", { texte: a.type }), el("span", { classe: "b-texte-doux", texte: dateFr(a.du) + (a.au && a.au !== a.du ? " → " + dateFr(a.au) : "") + (a.note ? " · " + a.note : "") }),
        el("span", { classe: "b-rh__absence-actions" }, [bouton("Retirer", { petit: true, discret: true, fn: function () {
          var rh2 = copie(m.rh || {}); rh2.absences = (lireRh(m).absences || []).filter(function (x) { return x.id !== a.id; });
          bus.modifier("equipe", m.id, { rh: rh2 }, { texte: "Absence retirée : " + a.type + " du " + dateFr(a.du) });
          B.toast("Absence retirée.", { type: "info", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } });
        } })])
      ]));
    });
    n.appendChild(el("section", { classe: "b-rh__section", "data-b-rh": "absences" }, [
      el("div", { classe: "b-rh__section-tete" }, [el("h2", { classe: "b-rh__titre", texte: "Absences et congés" }), bouton("Ajouter une absence", { petit: true, test: "ajouter-absence", fn: function () { fenetreAbsence(m); } })]),
      absences.length ? liste : el("p", { classe: "b-svc-faible", texte: "Aucune absence enregistrée." })
    ]));
  }
  function fenetreAbsence(m) {
    var f = V.modale({ titre: "Ajouter une absence", id: "absence" });
    var type = el("select", { classe: "b-selection", id: "b-ab-type", "data-champ": "type" }, typesAbsence().map(function (t) { return el("option", { value: t, texte: t }); }));
    var du = el("input", { classe: "b-saisie", type: "date", id: "b-ab-du", "data-champ": "du", value: aujourdhui() });
    var au = el("input", { classe: "b-saisie", type: "date", id: "b-ab-au", "data-champ": "au", value: aujourdhui() });
    var note = el("input", { classe: "b-saisie", type: "text", id: "b-ab-note", maxlength: "100", "data-champ": "note" });
    var err = el("p", { classe: "b-champ__erreur", role: "alert", hidden: true });
    f.corps.appendChild(el("div", { classe: "b-svc-champs" }, [el("label", { "for": "b-ab-type", texte: "Type" }), type, el("label", { "for": "b-ab-du", texte: "Du" }), du, el("label", { "for": "b-ab-au", texte: "Au" }), au, el("label", { "for": "b-ab-note", texte: "Note" }), note]));
    f.corps.appendChild(err);
    f.actions.appendChild(bouton("Annuler", { fn: function () { f.fermer(); } }));
    f.actions.appendChild(bouton("Enregistrer", { action: true, test: "enregistrer-absence", fn: function () {
      if (!du.value || !au.value) { err.textContent = "Indiquez les dates."; err.hidden = false; return; }
      if (au.value < du.value) { err.textContent = "La fin doit suivre le début."; err.hidden = false; return; }
      var rh2 = copie(m.rh || {}), liste = (lireRh(m).absences || []).slice();
      liste.push({ id: "A-" + Date.now(), type: type.value, du: du.value, au: au.value, note: note.value });
      rh2.absences = liste;
      bus.modifier("equipe", m.id, { rh: rh2 }, { texte: "Absence ajoutée : " + type.value + " du " + dateFr(du.value) + " au " + dateFr(au.value) });
      f.fermer();
      B.toast("Absence ajoutée.", { type: "succes", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } });
    } }));
    du.focus();
  }

  /* ---- Conformité ---- */
  function lignesConformite(m, rh) {
    var c = rh.conformite, entree = rh.contrat.dateEntree, aj = aujourdhui(), r = [];
    function dateStatut(valeur, echeance, expire) {
      if (!valeur) { return echeance && echeance < aj ? "retard" : "afaire"; }
      if (expire && valeur < aj) { return "retard"; }
      return "ok";
    }
    r.push({ id: "dpae", libelle: "Déclaration préalable à l'embauche (DPAE)", aide: "Obligatoire avant le premier jour de travail, auprès de l'Urssaf.", champ: "conformite.dpae", type: "date", statut: dateStatut(c.dpae, entree) });
    r.push({ id: "contrat", libelle: "Contrat de travail signé", aide: "Écrit obligatoire pour le CDD, recommandé pour le CDI (HCR : écrit exigé).", champ: "conformite.contratSigne", type: "oui", statut: c.contratSigne === "Oui" ? "ok" : "afaire" });
    r.push({ id: "registre", libelle: "Inscrit au registre unique du personnel", aide: "À tenir à jour, dans l'ordre des entrées.", champ: "conformite.registre", type: "oui", statut: c.registre === "Oui" ? "ok" : "afaire" });
    r.push({ id: "visite", libelle: "Visite d'information et de prévention", aide: "Dans les 3 mois qui suivent l'embauche (médecine du travail).", champ: "conformite.visite", type: "date", statut: dateStatut(c.visite, entree ? ajouterMois(entree, 3) : "") });
    r.push({ id: "mutuelle", libelle: "Mutuelle : affiliation ou dispense signée", aide: "Obligatoire pour tous les salariés de la branche.", champ: "conformite.mutuelleDocument", type: "oui", statut: c.mutuelleDocument === "Oui" ? "ok" : "afaire" });
    r.push({ id: "identite", libelle: "Copie de la pièce d'identité", aide: "Et du titre de séjour pour un salarié étranger.", champ: "conformite.identiteCopie", type: "oui", statut: c.identiteCopie === "Oui" ? "ok" : "afaire" });
    r.push({ id: "rib", libelle: "RIB reçu", aide: "Pour le virement du salaire.", champ: "conformite.ribRecu", type: "oui", statut: c.ribRecu === "Oui" ? "ok" : "afaire" });
    if (rh.identite.nationalite && !/^fran/i.test(rh.identite.nationalite)) { r.push({ id: "sejour", libelle: "Titre de séjour : date de fin de validité", aide: "À vérifier avant l'embauche et avant l'échéance.", champ: "conformite.titreSejour", type: "date", statut: dateStatut(c.titreSejour, "", true), expire: true }); }
    if (m.role === "cuisine" || m.role === "gerant") { r.push({ id: "haccp", libelle: "Formation hygiène alimentaire (HACCP)", aide: "Au moins une personne formée dans un restaurant.", champ: "conformite.haccp", type: "date", statut: c.haccp ? "ok" : "afaire" }); }
    if (m.role === "livreur") {
      r.push({ id: "permis", libelle: "Permis de conduire : date de fin de validité", aide: "À contrôler pour tout livreur.", champ: "conformite.permis", type: "date", statut: dateStatut(c.permis, "", true) });
      r.push({ id: "assurance", libelle: "Assurance du véhicule : date de fin de validité", aide: "Usage professionnel (livraison).", champ: "conformite.assuranceVehicule", type: "date", statut: dateStatut(c.assuranceVehicule, "", true) });
    }
    return r;
  }
  function etatConformite(m) {
    if (!estSalarie(m)) { return { total: 0, ok: 0, retard: 0, afaire: 0 }; }
    var l = lignesConformite(m, lireRh(m)), e = { total: l.length, ok: 0, retard: 0, afaire: 0 };
    l.forEach(function (x) { e[x.statut]++; });
    return e;
  }
  function ongletConformite(m, ctx) {
    var rh = lireRh(m), n = ctx.noeud;
    if (!estSalarie(m)) { n.appendChild(el("p", { classe: "b-svc-note", texte: "Pas de formalités d'embauche pour ce membre." })); return; }
    var lignes = lignesConformite(m, rh), e = etatConformite(m);
    n.appendChild(el("div", { classe: "b-rh__resume", "data-b-conformite": e.ok + "/" + e.total }, [
      el("strong", { classe: "b-chiffres", texte: e.ok + " sur " + e.total }), el("span", { classe: "b-texte-doux", texte: " formalités en règle" + (e.retard ? " · " + nombre(e.retard, "en retard", "en retard") : "") }),
      el("span", { classe: "b-rh__jauge", "aria-hidden": "true" }, [el("span", { classe: "b-rh__jauge-plein", style: { width: (e.total ? e.ok / e.total * 100 : 0) + "%" } })])
    ]));
    var liste = el("ul", { classe: "b-rh__conformite" });
    lignes.forEach(function (x) {
      var saisie = x.type === "oui" ? champ(m, "Statut", x.champ, { type: "select", choix: ["Non", "Oui"] }) : champ(m, x.expire ? "Valable jusqu'au" : "Date", x.champ, { type: "date" });
      liste.appendChild(el("li", { classe: "b-rh__formalite b-rh__formalite--" + x.statut, "data-b-formalite": x.id }, [
        el("div", { classe: "b-rh__formalite-texte" }, [el("strong", { texte: x.libelle }), el("span", { classe: "b-texte-doux", texte: x.aide })]),
        pastille(x.statut === "ok" ? "En règle" : x.statut === "retard" ? "En retard" : "À faire", x.statut === "ok" ? "ok" : x.statut === "retard" ? "alerte" : "info"),
        el("div", { classe: "b-rh__formalite-champ" }, [saisie])
      ]));
    });
    n.appendChild(liste);
  }

  /* ---------------------------------------------------------------------
     3. Paie : variables du mois, planning, bulletin
     ------------------------------------------------------------------- */
  function cumulsAvant(rh, mois) {
    var an = mois.slice(0, 4), c = { brut: 0, netImposable: 0, heuresSup: 0, cout: 0 };
    (rh.bulletins || []).forEach(function (b) { if (b.mois.slice(0, 4) === an && b.mois < mois) { c.brut += b.brut; c.netImposable += b.netImposable || 0; c.heuresSup += b.heuresSup || 0; c.cout += b.cout || 0; } });
    return c;
  }
  function variablesParDefaut(m, rh, mois) {
    var creneaux = bus.tous("planning");
    var semaines = P.semainesPlanning(creneaux, m.id, mois), connues = P.semainesConnues(creneaux, mois);
    var exist = (rh.bulletins || []).filter(function (b) { return b.mois === mois; })[0];
    if (exist) { var v = copie(exist.variables); v.semaines = semaines; v.planningConnu = connues.length > 0; v.enregistre = exist.id; return v; }
    var abs = 0;
    return { semaines: semaines, planningConnu: connues.length > 0, prendreEnCompteSup: true, ajustementSup: { t10: 0, t20: 0, t50: 0, c10: 0, c25: 0 }, primes: Number(rh.paie.primeFixe) ? [{ libelle: "Prime mensuelle", montant: Number(rh.paie.primeFixe) }] : [], repas: Number(rh.paie.repasParMois) || 0, absenceHeures: abs, remboursementTransport: P.r2((Number(rh.paie.transportMensuel) || 0) / 2), enregistre: null };
  }

  /* ---------------------------------------------------------------------
     Avant chaque bulletin : Pelyo relit le dossier du salarié et compare avec le dernier bulletin
     (passage de CDD à CDI, nouveau taux, nouvelles heures…). Le patron n'a qu'à remplir la fiche.
     ------------------------------------------------------------------- */
  var SUIVIS = [["contrat.type", "Type de contrat"], ["contrat.dateEntree", "Date d'entrée"], ["contrat.dateFin", "Date de fin de contrat"], ["contrat.poste", "Poste"], ["contrat.statut", "Statut"], ["contrat.niveau", "Niveau"], ["contrat.echelon", "Échelon"], ["contrat.heuresSemaine", "Heures par semaine"], ["paie.tauxHoraire", "Taux horaire brut"], ["paie.primeFixe", "Prime mensuelle"], ["paie.repasParMois", "Repas pris sur place"], ["paie.transportMensuel", "Abonnement de transport"], ["paie.mutuelle", "Mutuelle"], ["paie.alsaceMoselle", "Alsace-Moselle"], ["paie.pasTaux", "Prélèvement à la source (%)"]];
  function situation(rh) { var o = {}; SUIVIS.forEach(function (x) { var v = lire(rh, x[0]); o[x[0]] = v == null ? "" : v; }); return o; }
  function vide(v) { return v === "" || v == null ? "non renseigné" : String(v); }
  function derniereReference(rh, mois) {
    var l = (rh.bulletins || []).filter(function (b) { return b.situation && b.mois < mois; }).sort(function (a, b) { return a.mois < b.mois ? 1 : -1; });
    return l[0] || null;
  }
  /* Retourne { changements:[{libelle, avant, apres, texte}], anomalies:[{niveau:"bloquant"|"alerte", texte}], reference:mois|null } */
  function verifierSalarie(m, mois) {
    var rh = lireRh(m), p = parametres(), ref = derniereReference(rh, mois), cur = situation(rh), ch = [], an = [];
    if (ref) {
      SUIVIS.forEach(function (x) {
        var a = ref.situation[x[0]], b = cur[x[0]];
        if (String(a == null ? "" : a) !== String(b == null ? "" : b)) { ch.push({ cle: x[0], libelle: x[1], avant: vide(a), apres: vide(b), texte: x[1] + " : " + vide(a) + " → " + vide(b) }); }
      });
    }
    var ct = rh.contrat, pa = rh.paie, taux = Number(pa.tauxHoraire) || 0, debutMois = mois + "-01", finMois = mois + "-31";
    if (taux <= 0) { an.push({ niveau: "bloquant", texte: "Taux horaire brut manquant." }); }
    else if (taux < p.smicHoraire - 0.004) { an.push({ niveau: "bloquant", texte: "Taux horaire (" + f2(taux) + ") inférieur au SMIC (" + f2(p.smicHoraire) + ")." }); }
    else { var mini = minimumConventionnel(ct.niveau, ct.echelon, p); if (mini && taux < mini - 0.004) { an.push({ niveau: "alerte", texte: "Taux horaire inférieur au minimum de la convention HCR (" + f2(mini) + " pour le niveau " + ct.niveau + " échelon " + ct.echelon + ")." }); } }
    if (!(Number(ct.heuresSemaine) > 0)) { an.push({ niveau: "bloquant", texte: "Heures par semaine du contrat manquantes." }); }
    if (!ct.dateEntree) { an.push({ niveau: "alerte", texte: "Date d'entrée non renseignée." }); }
    else if (ct.dateEntree > finMois) { an.push({ niveau: "bloquant", texte: "Date d'entrée (" + dateFr(ct.dateEntree) + ") postérieure au mois payé : le salarié n'est pas encore arrivé." }); }
    else if (ct.dateEntree > debutMois) { an.push({ niveau: "alerte", texte: "Entrée en cours de mois (" + dateFr(ct.dateEntree) + ") : Pelyo ne calcule pas encore le prorata, vérifiez le brut." }); }
    if (ct.type === "CDD" || ct.type === "Contrat d'extra") {
      if (!ct.dateFin) { an.push({ niveau: "alerte", texte: ct.type + " sans date de fin : renseignez-la dans le dossier." }); }
      else if (ct.dateFin < debutMois) { an.push({ niveau: "bloquant", texte: "Contrat terminé le " + dateFr(ct.dateFin) + " : plus de bulletin ordinaire (solde de tout compte à établir)." }); }
      else if (ct.dateFin < finMois) { an.push({ niveau: "alerte", texte: "Fin de contrat le " + dateFr(ct.dateFin) + " : indemnité de fin de contrat et congés restants à vérifier, prorata non calculé." }); }
    }
    if (!ref && !(rh.bulletins || []).length) { /* premier bulletin : rien à comparer */ }
    if (!rh.identite.numeroSS) { an.push({ niveau: "alerte", texte: "Numéro de sécurité sociale non renseigné." }); }
    if (!rh.paie.iban) { an.push({ niveau: "alerte", texte: "IBAN non renseigné : virement impossible." }); }
    return { changements: ch, anomalies: an, reference: ref ? ref.mois : null, bloquant: an.some(function (x) { return x.niveau === "bloquant"; }) };
  }
  function suiviBulletin(m, mois) { var v = verifierSalarie(m, mois); return { situation: situation(lireRh(m)), changements: v.changements.map(function (c) { return c.texte; }) }; }
  function changementsDe(m, rh, mois) {
    var b = (rh.bulletins || []).filter(function (x) { return x.mois === mois; })[0];
    return b && b.changements ? b.changements : verifierSalarie(m, mois).changements.map(function (c) { return c.texte; });
  }
  /* Bloc affiché : changements détectés et anomalies d'un salarié */
  function blocVerification(m, mois, titre) {
    var v = verifierSalarie(m, mois);
    var n = el("section", { classe: "b-rh__verif", "data-b-verif-salarie": m.id, "data-b-changements": String(v.changements.length), "data-b-anomalies": String(v.anomalies.length) });
    if (titre) { n.appendChild(el("h3", { classe: "b-rh__titre", texte: m.nom })); }
    if (v.changements.length) {
      n.appendChild(el("p", { classe: "b-rh__verif-titre", texte: "Changements repérés depuis le bulletin de " + moisTexte(v.reference) + " — pris en compte automatiquement :" }));
      n.appendChild(el("ul", { classe: "b-rh__regles" }, v.changements.map(function (c) { return el("li", { "data-b-changement": c.cle }, [el("strong", { texte: c.libelle + " : " }), el("span", { texte: c.avant + " → " + c.apres })]); })));
    } else if (v.reference) { n.appendChild(el("p", { classe: "b-svc-faible", texte: "Aucun changement depuis le bulletin de " + moisTexte(v.reference) + "." })); }
    else { n.appendChild(el("p", { classe: "b-svc-faible", texte: "Premier bulletin : la situation actuelle du dossier sert de référence." })); }
    if (v.anomalies.length) {
      n.appendChild(el("ul", { classe: "b-rh__alertes" }, v.anomalies.map(function (a) { return el("li", { "data-b-anomalie": a.niveau }, [pastille(a.niveau === "bloquant" ? "À corriger" : "À vérifier", a.niveau === "bloquant" ? "alerte" : "info"), el("span", { texte: " " + a.texte })]); })));
    }
    return n;
  }

  function ongletPaie(m, ctx) {
    var rh0 = lireRh(m), n = ctx.noeud;
    if (!estSalarie(m)) { n.appendChild(el("p", { classe: "b-svc-note", texte: m.role === "patron" ? "Le président ne reçoit pas de bulletin de paie." : "Intervenant extérieur : pas de bulletin de paie." })); return; }
    var mois = ctx.route.requete && /(?:^|&)mo=(\d{4}-\d{2})/.exec(ctx.route.requete) ? /(?:^|&)mo=(\d{4}-\d{2})/.exec(ctx.route.requete)[1] : moisCourant();
    var choixMois = []; var i; for (i = 0; i < 7; i++) { choixMois.push(moisDepuis(i)); }
    if (choixMois.indexOf(mois) < 0) { choixMois.push(mois); }
    var etat = variablesParDefaut(m, rh0, mois);
    var selMois = el("select", { classe: "b-selection", "aria-label": "Mois de paie", "data-b-mois": mois }, choixMois.map(function (x) { return el("option", { value: x, texte: moisTexte(x) }); }));
    selMois.value = mois;
    selMois.addEventListener("change", function () { Log.naviguer(Log.adresse("equipe", ["membres", m.id], "o=paie&mo=" + selMois.value)); });
    n.appendChild(el("div", { classe: "b-rh__paie-tete" }, [el("label", { classe: "b-rh__sur", "for": "", texte: "Bulletin de" }), selMois]));
    n.appendChild(blocVerification(m, mois));
    var zoneVars = el("div", {}), zoneBul = el("div", { "data-b-zone-bulletin": "" });
    n.appendChild(zoneVars); n.appendChild(zoneBul);
    var rendreBulletin = function () {
      var rh = lireRh(m), p = parametres();
      var res = P.calculer(p, entreeCalcul(m, rh), { semaines: etat.semaines, prendreEnCompteSup: etat.prendreEnCompteSup, ajustementSup: etat.ajustementSup, primes: etat.primes, repas: etat.repas, absenceHeures: etat.absenceHeures, remboursementTransport: etat.remboursementTransport });
      zoneBul.textContent = "";
      var cumuls = cumulsAvant(rh, mois);
      var doc1 = bulletinEl(m, rh, res, mois, p, cumuls);
      var apercuCourant = function () { apercuRes(m, rh, res, mois, p); };
      var telechargerCourant = function () { PDF.telecharger(nomPdf(m, mois), PDF.bulletin(donneesPdf(m, rh, res, mois, p)), "application/pdf"); B.toast("Bulletin téléchargé.", { type: "succes" }); };
      zoneBul.appendChild(el("div", { classe: "b-rh__actions-bulletin" }, [
        bouton(etat.enregistre ? "Mettre à jour le bulletin enregistré" : "Enregistrer le bulletin", { petit: true, test: "enregistrer-bulletin", fn: function () {
          avantPaie().then(function (ctl) {
          if (verifierSalarie(m, mois).bloquant) { B.toast("Bulletin non enregistré : corrigez d'abord le dossier de " + m.nom + " (voir « À corriger »).", { type: "alerte", duree: 9000 }); return; }
          if (!ctl.ok) { B.toast("Bulletin non enregistré : des taux ne concordent plus avec l'Urssaf. Mettez-les à jour dans Paramètres de paie.", { type: "alerte", duree: 9000 }); return; }
          var rh2 = copie(m.rh || {}), liste = (lireRh(m).bulletins || []).filter(function (b) { return b.mois !== mois; });
          var id = "BP-" + mois;
          liste.push({ id: id, mois: mois, t: Date.now(), origine: "manuel", controle: { date: ctl.date, indisponible: ctl.indisponible }, brut: res.brut, net: res.totaux.netAPayer, netImposable: res.totaux.netImposable, cout: res.totaux.coutTotalEmployeur, heuresSup: res.totaux.heuresSup, variables: { prendreEnCompteSup: etat.prendreEnCompteSup, ajustementSup: etat.ajustementSup, primes: etat.primes, repas: etat.repas, absenceHeures: etat.absenceHeures, remboursementTransport: etat.remboursementTransport } , res: res, situation: suiviBulletin(m, mois).situation, changements: suiviBulletin(m, mois).changements });
          rh2.bulletins = liste;
          bus.modifier("equipe", m.id, { rh: rh2 }, { texte: "Bulletin de paie enregistré : " + moisTexte(mois) + " (net " + f2(res.totaux.netAPayer) + ")" });
          B.toast("Bulletin de " + moisTexte(mois) + " enregistré.", { type: "succes", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } });
          });
        } }),
        bouton("Voir en grand", { petit: true, test: "voir-bulletin", fn: function () { apercuCourant(); } }),
        bouton("Télécharger le PDF", { petit: true, test: "telecharger-bulletin", fn: function () { telechargerCourant(); } }),
        bouton("Imprimer", { petit: true, test: "imprimer-bulletin", fn: function () { imprimer(doc1, "Bulletin de paie " + m.nom + " " + moisTexte(mois)); } })
      ]));
      zoneBul.appendChild(doc1);
    };
    var rendreVars = function () {
      zoneVars.textContent = "";
      var rh = lireRh(m), p = parametres();
      var det = P.heuresSupPlanning(etat.semaines, Number(rh.contrat.heuresSemaine) || 35, p);
      var carte = el("section", { classe: "b-rh__section b-rh__planning", "data-b-rh": "heures-planning" });
      carte.appendChild(el("div", { classe: "b-rh__section-tete" }, [el("h2", { classe: "b-rh__titre", texte: "Heures du planning" }), el("p", { classe: "b-rh__aide b-texte-doux", texte: "Pelyo relit le planning du mois : ce qui dépasse le contrat est payé en heures supplémentaires, avec les majorations de la convention." })]));
      if (!etat.planningConnu) {
        carte.appendChild(el("p", { classe: "b-svc-faible", "data-b-planning-absent": "", texte: "Aucun planning enregistré pour " + moisTexte(mois) + " : seules les heures du contrat sont payées. Vous pouvez ajouter des heures à la main ci-dessous." }));
      } else if (!det.detail.length) {
        carte.appendChild(el("p", { classe: "b-svc-faible", texte: "Aucune heure planifiée pour " + m.nom + " sur ce mois." }));
      } else {
        var t = el("table", { classe: "b-tableau b-rh__semaines", "data-b-semaines": String(det.detail.length) });
        t.appendChild(el("thead", {}, [el("tr", {}, ["Semaine du", "Planifiées", "Contrat", "En plus", "+10 %", "+20 %", "+50 %"].map(function (x) { return el("th", { scope: "col", texte: x }); }))]));
        t.appendChild(el("tbody", {}, det.detail.map(function (d) {
          return el("tr", { "data-b-semaine": d.lundi, classe: d.sup > 0 ? "b-rh__semaine--sup" : "" }, [el("th", { scope: "row", texte: dateFr(d.lundi) }), el("td", { classe: "b-chiffres", texte: d.planifiees + " h" }), el("td", { classe: "b-chiffres", texte: d.contrat + " h" }), el("td", { classe: "b-chiffres", texte: d.sup > 0 ? "+" + d.sup + " h" : "—" }), el("td", { classe: "b-chiffres", texte: (d.t10 || d.c10) ? (d.t10 || d.c10) + " h" : "" }), el("td", { classe: "b-chiffres", texte: (d.t20 || d.c25) ? (d.t20 || d.c25) + " h" : "" }), el("td", { classe: "b-chiffres", texte: d.t50 ? d.t50 + " h" : "" })]);
        })));
        carte.appendChild(el("div", { classe: "b-svc-tableau-cadre" }, [t]));
        if (det.total.total > 0) {
          var pos = el("label", { classe: "b-rh__case" }, []);
          var cb = el("input", { type: "checkbox", "data-test": "prendre-sup", "aria-label": "Payer les heures du planning au-delà du contrat" });
          cb.checked = etat.prendreEnCompteSup !== false;
          cb.addEventListener("change", function () { etat.prendreEnCompteSup = cb.checked; rendreVars(); rendreBulletin(); });
          pos.appendChild(cb); pos.appendChild(el("span", { texte: " Payer les " + P.r2(det.total.total) + " h ajoutées au planning (" + (det.total.t10 + det.total.c10) + " h à +10 %, " + (det.total.t20) + " h à +20 %, " + (det.total.t50 + det.total.c25) + " h à +50 % ou +25 %)" }));
          carte.appendChild(el("p", { classe: "b-rh__alerte-sup", "data-b-sup-detectees": String(det.total.total) }, [pastille("Heures supplémentaires", "alerte")])); carte.lastChild.appendChild(pos);
        }
        det.avertissements.forEach(function (a) { carte.appendChild(el("p", { classe: "b-champ__erreur", texte: a })); });
      }
      var champs = el("div", { classe: "b-rh__variables" });
      function num(libelle, cle, get, set, pas) {
        var i2 = el("input", { classe: "b-saisie b-saisie--nombre", type: "number", min: "0", step: pas || "0.5", "data-champ": cle, "aria-label": libelle, value: String(get()) });
        i2.addEventListener("change", function () { var v = Number(String(i2.value).replace(",", ".")); set(isNaN(v) || v < 0 ? 0 : v); rendreBulletin(); });
        return el("label", { classe: "b-rh__variable" }, [el("span", { texte: libelle }), i2]);
      }
      champs.appendChild(num("Heures supplémentaires à ajouter à la main (+25 %)", "ajout-sup", function () { return etat.ajustementSup.c25 || 0; }, function (v) { etat.ajustementSup.c25 = v; }));
      champs.appendChild(num("Heures d'absence non payées", "absence-heures", function () { return etat.absenceHeures; }, function (v) { etat.absenceHeures = v; }));
      champs.appendChild(num("Prime exceptionnelle (€)", "prime", function () { var x = etat.primes.filter(function (q) { return q.libelle === "Prime exceptionnelle"; })[0]; return x ? x.montant : 0; }, function (v) { etat.primes = etat.primes.filter(function (q) { return q.libelle !== "Prime exceptionnelle"; }); if (v) { etat.primes.push({ libelle: "Prime exceptionnelle", montant: v }); } }, "1"));
      champs.appendChild(num("Repas pris sur place", "repas", function () { return etat.repas; }, function (v) { etat.repas = v; }, "1"));
      carte.appendChild(champs);
      zoneVars.appendChild(carte);
    };
    rendreVars(); rendreBulletin();
    var enr = (rh0.bulletins || []).slice().sort(function (a, b) { return a.mois < b.mois ? 1 : -1; });
    var hist = el("section", { classe: "b-rh__section", "data-b-rh": "bulletins" }, [el("h2", { classe: "b-rh__titre", texte: "Bulletins enregistrés" })]);
    if (!enr.length) { hist.appendChild(el("p", { classe: "b-svc-faible", texte: "Aucun bulletin enregistré pour l'instant." })); }
    else {
      hist.appendChild(el("ul", { classe: "b-rh__bulletins", "data-b-bulletins": String(enr.length) }, enr.map(function (b) {
        return el("li", { classe: "b-rh__bulletin-ligne" }, [el("strong", { texte: moisTexte(b.mois) }), el("span", { classe: "b-chiffres", texte: "Brut " + f2(b.brut) }), el("span", { classe: "b-chiffres", texte: "Net " + f2(b.net) }), el("span", { classe: "b-chiffres b-texte-doux", texte: "Coût " + f2(b.cout) }), el("span", { classe: "b-rh__ligne-actions" }, [bouton("Voir", { petit: true, discret: true, test: "voir-" + b.mois, fn: function () { apercu(m, b.mois); } }), bouton("Télécharger", { petit: true, discret: true, test: "telecharger-" + b.mois, fn: function () { telechargerUn(m, b.mois); } }), lien("Modifier", Log.adresse("equipe", ["membres", m.id], "o=paie&mo=" + b.mois), "b-bouton b-bouton--petit b-bouton--discret")])]);
      })));
    }
    n.appendChild(hist);
  }

  /* ---- Le bulletin (modèle clarifié, mentions de l'article R3243-1 du Code du travail) ---- */
  function bulletinEl(m, rh, res, mois, p, cumuls) {
    var soc = societe(), t = res.totaux, a = mois.split("-");
    var dernier = new Date(Number(a[0]), Number(a[1]), 0).getDate(), pad = function (x) { return (x < 10 ? "0" : "") + x; };
    function ligne(cells, classe) { return el("tr", { classe: classe || null }, cells.map(function (c, i) { return el(c && c.th ? "th" : "td", { classe: i > 0 ? "b-bul__num" : null, texte: c && c.th ? c.th : (c == null ? "" : c) }); })); }
    function tableau(titre, entetes, lignes, pied) {
      return el("table", { classe: "b-bul__table" }, [
        el("caption", { texte: titre }),
        el("thead", {}, [el("tr", {}, entetes.map(function (h, i) { return el("th", { scope: "col", classe: i > 0 ? "b-bul__num" : null, texte: h }); }))]),
        el("tbody", {}, lignes),
        pied ? el("tfoot", {}, pied) : null
      ]);
    }
    var remun = res.remuneration.map(function (l) { return ligne([l.libelle, l.nombre != null ? String(l.nombre).replace(".", ",") : "", l.taux != null ? f2(l.taux) : "", f2(l.montant)]); });
    if (res.avantage.montant) { remun.push(ligne(["Avantage en nature : repas (" + res.avantage.repas + " × " + f2(res.avantage.valeurRepas) + ")", String(res.avantage.repas), f2(res.avantage.valeurRepas), f2(res.avantage.montant)])); }
    var rubriques = [], parRub = {};
    res.cotisations.forEach(function (c) { if (!parRub[c.rubrique]) { parRub[c.rubrique] = []; rubriques.push(c.rubrique); } parRub[c.rubrique].push(c); });
    var cotis = [];
    rubriques.forEach(function (r) {
      cotis.push(el("tr", { classe: "b-bul__rubrique" }, [el("th", { colspan: "6", scope: "colgroup", texte: r })]));
      parRub[r].forEach(function (c) { cotis.push(ligne([c.libelle, c.base != null ? f2(c.base) : "", c.tauxSal != null ? P.pourcent(c.tauxSal) : "", c.montantSal ? f2(c.montantSal) : "", c.tauxPat != null ? P.pourcent(c.tauxPat) : "", c.montantPat ? f2(c.montantPat) : ""])); });
    });
    cotis.push(el("tr", { classe: "b-bul__rubrique" }, [el("th", { colspan: "6", scope: "colgroup", texte: "CSG et CRDS" })]));
    cotis.push(ligne(["CSG déductible de l'impôt sur le revenu", f2(res.csg.base), P.pourcent(parametresCsg(p).deductible), f2(res.csg.deductible), "", ""]));
    cotis.push(ligne(["CSG non déductible de l'impôt sur le revenu", f2(res.csg.base), P.pourcent(parametresCsg(p).nonDeductible), f2(res.csg.nonDeductible), "", ""]));
    cotis.push(ligne(["CRDS", f2(res.csg.base), P.pourcent(parametresCsg(p).crds), f2(res.csg.crds), "", ""]));
    if (res.reductionHsSalariale) { cotis.push(el("tr", { classe: "b-bul__rubrique" }, [el("th", { colspan: "6", scope: "colgroup", texte: "Exonérations" })])); cotis.push(ligne(["Réduction de cotisations salariales sur heures supplémentaires", "", "", "−" + f2(res.reductionHsSalariale), "", ""])); }
    if (t.rgdu) { cotis.push(ligne(["Réduction générale dégressive unique (RGDU), coefficient " + String(t.coefficientRgdu).replace(".", ","), "", "", "", "", "−" + f2(t.rgdu)])); }
    if (t.deductionHsPatronale) { cotis.push(ligne(["Déduction forfaitaire patronale sur heures supplémentaires", "", "", "", "", "−" + f2(t.deductionHsPatronale)])); }
    var contrat = rh.contrat, nom = m.nom, ident = rh.identite;
    var papier = el("article", { classe: "b-bul", "data-b-bulletin": mois, "aria-label": "Bulletin de paie de " + nom + ", " + moisTexte(mois) }, [
      el("header", { classe: "b-bul__entete" }, [
        el("div", { classe: "b-bul__bloc" }, [el("p", { classe: "b-bul__titre", texte: "Bulletin de paie" }), el("p", { texte: "Période : du 01/" + pad(Number(a[1])) + "/" + a[0] + " au " + pad(dernier) + "/" + pad(Number(a[1])) + "/" + a[0] }), el("p", { texte: "Paiement par virement le " + pad(dernier) + "/" + pad(Number(a[1])) + "/" + a[0] })]),
        el("div", { classe: "b-bul__bloc" }, [el("p", { classe: "b-bul__sous", texte: "Employeur" }), el("p", { classe: "b-bul__nom", texte: soc.nom }), el("p", { texte: [soc.adresse, [soc.codePostal, soc.ville].join(" ").replace(/^\s+|\s+$/g, "")].filter(Boolean).join(", ") || "Adresse à renseigner" }), el("p", { texte: "SIRET : " + (soc.siret || "à renseigner") }), el("p", { texte: "Code NAF : " + soc.naf + (soc.urssaf ? " · N° Urssaf : " + soc.urssaf : "") }), el("p", { texte: "Convention collective : " + soc.convention })]),
        el("div", { classe: "b-bul__bloc" }, [el("p", { classe: "b-bul__sous", texte: "Salarié" }), el("p", { classe: "b-bul__nom", texte: (ident.civilite ? ident.civilite + " " : "") + nom }), el("p", { texte: [ident.adresse, [ident.codePostal, ident.ville].join(" ").replace(/^\s+|\s+$/g, "")].filter(Boolean).join(", ") || "Adresse à renseigner" }), el("p", { texte: "N° de sécurité sociale : " + (ident.numeroSS || "à renseigner") }), el("p", { texte: "Emploi : " + contrat.poste + " · " + contrat.statut + ", niveau " + contrat.niveau + " échelon " + contrat.echelon }), el("p", { texte: (contrat.dateEntree ? "Entrée le " + dateFr(contrat.dateEntree) : "Date d'entrée à renseigner") + " · " + contrat.type + " · " + contrat.heuresSemaine + " h par semaine" })])
      ]),
      tableau("Éléments de rémunération", ["Désignation", "Nombre", "Taux", "Montant"], remun, [ligne([{ th: "Salaire brut" }, "", "", f2(res.brut)], "b-bul__total")]),
      tableau("Cotisations et contributions sociales", ["Désignation", "Base", "Taux salarié", "Part salarié", "Taux employeur", "Part employeur"], cotis, [ligne([{ th: "Total des cotisations et contributions" }, "", "", f2(t.cotisationsSalariales + t.csgCrds), "", f2(t.chargesApresReductions)], "b-bul__total")]),
      el("table", { classe: "b-bul__table b-bul__net" }, [el("caption", { texte: "Net" }), el("tbody", {}, [
        ligne([{ th: "Net social avant impôt" }, "", "", f2(t.netAvantImpot)]),
        ligne([{ th: "Net imposable" }, "", "", f2(t.netImposable)]),
        ligne([{ th: "Impôt sur le revenu prélevé à la source (taux " + P.pourcent(t.pasTaux) + ")" }, f2(Math.max(0, t.netImposable)), P.pourcent(t.pasTaux), (t.pas ? "−" : "") + f2(t.pas)]),
        res.avantage.montant ? ligne([{ th: "Retenue repas en nature" }, "", "", "−" + f2(res.avantage.montant)]) : null,
        t.transport ? ligne([{ th: "Remboursement de transport (50 %)" }, "", "", f2(t.transport)]) : null,
        ligne([{ th: "NET À PAYER" }, "", "", f2(t.netAPayer)], "b-bul__final")
      ].filter(Boolean))]),
      el("div", { classe: "b-bul__pied" }, [
        el("div", { classe: "b-bul__bloc" }, [el("p", { classe: "b-bul__sous", texte: "Coût global pour l'employeur" }), el("p", { classe: "b-bul__nom", texte: f2(t.coutTotalEmployeur) }), el("p", { texte: "Rémunération brute et avantages : " + f2(res.brut + res.avantage.montant) }), el("p", { texte: "Cotisations patronales après réductions : " + f2(t.chargesApresReductions) })]),
        el("div", { classe: "b-bul__bloc" }, [el("p", { classe: "b-bul__sous", texte: "Cumuls de l'année (avant ce mois)" }), el("p", { texte: "Brut : " + f2(cumuls.brut) }), el("p", { texte: "Net imposable : " + f2(cumuls.netImposable) }), el("p", { texte: "Heures supplémentaires : " + P.r2(cumuls.heuresSup) + " h" })]),
        el("div", { classe: "b-bul__bloc" }, [el("p", { classe: "b-bul__sous", texte: "Congés payés" }), el("p", { texte: "Acquis : 2,5 jours par mois" }), el("p", { texte: "Pris sur la période : " + (Number(rh.temps.cpPris) || 0) + " jour(s)" })])
      ]),
      el("footer", { classe: "b-bul__mentions" }, [
        el("p", { texte: "Dans votre intérêt et pour vous aider à faire valoir vos droits, conservez ce bulletin de paie sans limitation de durée." }),
        changementsDe(m, rh, mois).length ? el("p", { "data-b-bulletin-changements": "", texte: "Changements de situation pris en compte depuis le bulletin précédent : " + changementsDe(m, rh, mois).join(" ; ") + "." }) : null,
        el("p", { texte: "Modèle de bulletin clarifié (articles R3243-1 et suivants du Code du travail). Taux de cotisations 2026 mis à jour le " + dateFr(p.miseAJour) + (controleTexte() ? ", " + controleTexte() : "") + "." })
      ])
    ]);
    return papier;
  }
  function parametresCsg(p) { return p.csg; }
  function controleTexte() {
    var c = bus.meta.lire("paie:controle", null);
    if (!c) { return ""; }
    return c.ecarts ? "dernier contrôle Urssaf du " + dateFr(c.date) + " : " + c.ecarts + " écart(s)" : "contrôlés avec le modèle de l'Urssaf le " + dateFr(c.date);
  }
  function imprimer(noeud, titre) {
    var w = racine.open("", "_blank");
    if (!w) { B.toast("Le navigateur a bloqué la fenêtre d'impression : autorisez-la pour ce site.", { type: "alerte" }); return; }
    var d = w.document;
    d.title = titre;
    Array.prototype.slice.call(doc.querySelectorAll('link[rel="stylesheet"]')).forEach(function (l) {
      var c = d.createElement("link"); c.rel = "stylesheet"; c.href = l.href; d.head.appendChild(c);
    });
    var st = d.createElement("style"); st.textContent = "html,body{background:#fff;margin:0}body{padding:12mm}@page{size:A4;margin:0}"; d.head.appendChild(st);
    d.body.appendChild(d.importNode(noeud, true));
    setTimeout(function () { try { w.focus(); w.print(); } catch (e) { /* fenêtre fermée */ } }, 700);
  }

  /* ---- Aperçu en grand écran, téléchargement PDF (un bulletin ou tous en ZIP) ---- */
  function donneesPdf(m, rh, res, mois, p) {
    var soc = societe(), a = mois.split("-"), dernier = new Date(Number(a[0]), Number(a[1]), 0).getDate(), pad = function (x) { return (x < 10 ? "0" : "") + x; };
    var ident = rh.identite, contrat = rh.contrat, cumuls = cumulsAvant(rh, mois), fin = pad(dernier) + "/" + pad(Number(a[1])) + "/" + a[0];
    return {
      soc: { nom: soc.nom, adresse: [soc.adresse, [soc.codePostal, soc.ville].join(" ").replace(/^\s+|\s+$/g, "")].filter(Boolean).join(", "), siret: soc.siret, naf: soc.naf, urssaf: soc.urssaf, convention: soc.convention },
      plafond: p.plafondSS,
      sal: { nom: m.nom, matricule: m.id, civilite: ident.civilite, adresse: [ident.adresse, [ident.codePostal, ident.ville].join(" ").replace(/^\s+|\s+$/g, "")].filter(Boolean).join(", "), ss: ident.numeroSS, emploi: contrat.poste + " · " + contrat.statut + ", niveau " + contrat.niveau + " échelon " + contrat.echelon, entree: (contrat.dateEntree ? "Entrée le " + dateFr(contrat.dateEntree) : "Date d'entrée à renseigner") + " · " + contrat.type + " · " + contrat.heuresSemaine + " h par semaine" },
      periode: { debut: "01/" + pad(Number(a[1])) + "/" + a[0], fin: fin, paiement: fin },
      res: res, csg: parametresCsg(p), cumuls: cumuls, cpPris: Number(rh.temps.cpPris) || 0,
      mentions: (changementsDe(m, rh, mois).length ? ["Changements de situation pris en compte depuis le bulletin précédent : " + changementsDe(m, rh, mois).join(" ; ") + "."] : []).concat(["Modèle de bulletin clarifié (articles R3243-1 et suivants du Code du travail). Taux de cotisations 2026 mis à jour le " + dateFr(p.miseAJour) + (controleTexte() ? ", " + controleTexte() : "") + ".", "Document de simulation établi par Pelyo : le bulletin légal est celui de votre logiciel de paie agréé ou de votre cabinet comptable."])
    };
  }
  function nomPdf(m, mois) { return "Bulletin_" + mois + "_" + PDF.nomFichier(m.nom) + ".pdf"; }
  /* Le bulletin enregistré fait foi ; sinon on le calcule à l'instant. */
  function resDuMois(m, mois) {
    var rh = lireRh(m), b = (rh.bulletins || []).filter(function (x) { return x.mois === mois; })[0];
    return { rh: rh, res: b && b.res ? b.res : calculerBulletin(m, mois).res, enregistre: !!b };
  }
  function telechargerUn(m, mois) {
    var r = resDuMois(m, mois), p = parametres();
    PDF.telecharger(nomPdf(m, mois), PDF.bulletin(donneesPdf(m, r.rh, r.res, mois, p)), "application/pdf");
    B.toast("Bulletin de " + m.nom + " téléchargé (" + moisTexte(mois) + ").", { type: "succes" });
  }
  function telechargerTous(mois, membres) {
    var p = parametres(), fichiers = membres.map(function (m) { var r = resDuMois(m, mois); return { nom: nomPdf(m, mois), octets: PDF.bulletin(donneesPdf(m, r.rh, r.res, mois, p)) }; });
    if (!fichiers.length) { B.toast("Aucun salarié actif à payer.", { type: "info" }); return; }
    if (fichiers.length === 1) { PDF.telecharger(fichiers[0].nom, fichiers[0].octets, "application/pdf"); } else { PDF.telecharger("Bulletins_" + mois + ".zip", PDF.zip(fichiers), "application/zip"); }
    B.toast(fichiers.length === 1 ? "Bulletin téléchargé." : nombre(fichiers.length, "bulletin") + " téléchargés dans une archive ZIP.", { type: "succes" });
  }
  /* Génère (contrôle des taux compris) puis télécharge, pour un salarié ou pour tous. */
  function genererEtTelecharger(mois, membres) {
    return genererMois(mois, "manuel", membres.map(function (m) { return m.id; })).then(function (r) {
      if (r && r.suspendue) { return r; }
      var frais = membres.map(function (m) { return bus.obtenir("equipe", m.id) || m; });
      telechargerTous(mois, frais);
      return r;
    });
  }
  function apercu(m, mois) { var r = resDuMois(m, mois); apercuRes(m, r.rh, r.res, mois, parametres(), r.enregistre); }
  function apercuRes(m, rh, res, mois, p, enregistre) {
    var retour = doc.activeElement, r = { rh: rh, res: res, enregistre: !!enregistre };
    var papier = bulletinEl(m, rh, res, mois, p, cumulsAvant(rh, mois));
    var fond = el("div", { classe: "b-apercu", role: "dialog", "aria-modal": "true", "aria-label": "Bulletin de paie de " + m.nom + ", " + moisTexte(mois), "data-b-apercu": mois });
    function fermer() { if (fond.parentNode) { fond.parentNode.removeChild(fond); } doc.removeEventListener("keydown", touche, true); if (retour && retour.focus && doc.contains(retour)) { retour.focus(); } }
    function touche(e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fermer(); } }
    var bFermer = bouton("Fermer", { petit: true, test: "fermer-apercu", fn: fermer });
    fond.appendChild(el("div", { classe: "b-apercu__barre" }, [
      el("div", { classe: "b-apercu__titre" }, [el("strong", { texte: "Bulletin de " + moisTexte(mois) }), el("span", { classe: "b-texte-doux", texte: m.nom + (r.enregistre ? " · enregistré" : " · aperçu, non enregistré") })]),
      el("div", { classe: "b-apercu__actions" }, [
        bouton("Télécharger le PDF", { petit: true, test: "telecharger-apercu", fn: function () { PDF.telecharger(nomPdf(m, mois), PDF.bulletin(donneesPdf(m, rh, res, mois, p)), "application/pdf"); B.toast("Bulletin téléchargé.", { type: "succes" }); } }),
        bouton("Imprimer", { petit: true, test: "imprimer-apercu", fn: function () { imprimer(papier, "Bulletin de paie " + m.nom + " " + moisTexte(mois)); } }),
        bFermer
      ])
    ]));
    fond.appendChild(el("div", { classe: "b-apercu__page" }, [papier]));
    fond.addEventListener("mousedown", function (e) { if (e.target === fond || e.target.classList.contains("b-apercu__page")) { fermer(); } });
    doc.addEventListener("keydown", touche, true);
    doc.body.appendChild(fond);
    bFermer.focus();
  }

  /* ---------------------------------------------------------------------
     3 bis. Avant chaque paie : contrôle automatique des taux, puis génération (à la main ou programmée)
     ------------------------------------------------------------------- */
  var enCours = null;
  function controleRecent() { var c = bus.meta.lire("paie:controle", null); return c && c.date === aujourdhui() && !c.indisponible ? c : null; }
  /* Contrôle des taux avec l'Urssaf, fait seul : au plus une fois par jour. Retourne { ok, indisponible, ecarts, date }. */
  function avantPaie() {
    var recent = controleRecent();
    if (recent) { return Promise.resolve({ ok: !recent.ecarts, ecarts: recent.ecarts, date: recent.date, indisponible: false }); }
    if (enCours) { return enCours; }
    enCours = P.controlerUrssaf(parametres(), function (u, o) { return racine.fetch(u, o); }).then(function (c) {
      bus.meta.ecrire("paie:controle", { date: c.date, ecarts: c.ecarts, lignes: c.lignes });
      enCours = null;
      return { ok: !c.ecarts, ecarts: c.ecarts, date: c.date, indisponible: false };
    }, function () {
      enCours = null;
      var ancien = bus.meta.lire("paie:controle", null);
      return { ok: true, ecarts: 0, date: ancien ? ancien.date : null, indisponible: true };
    });
    return enCours;
  }
  function planification() {
    var c = bus.prefs.lire("paie:planification", null) || {};
    return { mode: c.mode === "auto" ? "auto" : "manuel", jour: c.jour != null ? Number(c.jour) : 28 };
  }
  function jourEcheance(mois, jour) {
    var a = mois.split("-"), dernier = new Date(Number(a[0]), Number(a[1]), 0).getDate(), j = jour === 0 ? dernier : Math.min(jour, dernier);
    return mois + "-" + (j < 10 ? "0" : "") + j;
  }
  function salariesActifs() { return bus.tous("equipe").filter(function (m) { return m.actif !== false && estSalarie(m); }); }
  function journalPaie() { return bus.meta.lire("paie:journal", []) || []; }
  function noterJournal(entree) { var j = journalPaie().slice(); j.unshift(entree); bus.meta.ecrire("paie:journal", j.slice(0, 30)); }
  function calculerBulletin(m, mois) {
    var rh = lireRh(m), p = parametres(), v = variablesParDefaut(m, rh, mois);
    var res = P.calculer(p, entreeCalcul(m, rh), { semaines: v.semaines, prendreEnCompteSup: v.prendreEnCompteSup, ajustementSup: v.ajustementSup, primes: v.primes, repas: v.repas, absenceHeures: v.absenceHeures, remboursementTransport: v.remboursementTransport });
    return { v: v, res: res };
  }
  /* Génère le bulletin du mois de chaque salarié actif, sans écraser ceux déjà enregistrés. origine : "auto" ou "manuel". */
  function genererMois(mois, origine, ids) {
    return avantPaie().then(function (ctl) {
      if (!ctl.ok) {
        noterJournal({ t: Date.now(), mois: mois, origine: origine, etat: "suspendue", texte: "Génération suspendue : " + ctl.ecarts + " taux différent(s) de ceux de l'Urssaf. Mettez les taux à jour dans Paramètres de paie." });
        B.toast("Paie suspendue : des taux ne concordent plus avec l'Urssaf.", { type: "alerte", duree: 9000 });
        return { suspendue: true, ecarts: ctl.ecarts, crees: 0 };
      }
      var crees = 0, deja = 0, total = 0, changes = 0, bloques = [];
      salariesActifs().filter(function (m) { return !ids || ids.indexOf(m.id) >= 0; }).forEach(function (m) {
        var rh = lireRh(m);
        if ((rh.bulletins || []).some(function (b) { return b.mois === mois; })) { deja++; return; }
        var vs = verifierSalarie(m, mois);
        if (vs.bloquant) { bloques.push(m.nom + " : " + vs.anomalies.filter(function (x) { return x.niveau === "bloquant"; })[0].texte); return; }
        changes += vs.changements.length;
        var r = calculerBulletin(m, mois), rh2 = copie(m.rh || {}), liste = (rh.bulletins || []).slice();
        liste.push({ id: "BP-" + mois, mois: mois, t: Date.now(), origine: origine, controle: { date: ctl.date, indisponible: ctl.indisponible }, brut: r.res.brut, net: r.res.totaux.netAPayer, netImposable: r.res.totaux.netImposable, cout: r.res.totaux.coutTotalEmployeur, heuresSup: r.res.totaux.heuresSup, variables: { prendreEnCompteSup: r.v.prendreEnCompteSup, ajustementSup: r.v.ajustementSup, primes: r.v.primes, repas: r.v.repas, absenceHeures: r.v.absenceHeures, remboursementTransport: r.v.remboursementTransport }, res: r.res, situation: situation(lireRh(m)), changements: vs.changements.map(function (c) { return c.texte; }) });
        rh2.bulletins = liste; total += r.res.totaux.netAPayer; crees++;
        bus.modifier("equipe", m.id, { rh: rh2 }, { texte: "Bulletin de paie " + moisTexte(mois) + " généré " + (origine === "auto" ? "automatiquement" : "par le patron") + " (net " + f2(r.res.totaux.netAPayer) + ")" });
      });
      noterJournal({ t: Date.now(), mois: mois, origine: origine, etat: bloques.length ? "partielle" : "ok", texte: nombre(crees, "bulletin") + " généré" + (crees > 1 ? "s" : "") + (deja ? ", " + nombre(deja, "déjà fait", "déjà faits") : "") + (changes ? " · " + nombre(changes, "changement") + " de dossier pris en compte" : " · aucun changement de dossier") + (bloques.length ? " · NON générés : " + bloques.join(" ; ") : "") + (ctl.indisponible ? " · taux non recontrôlés (Urssaf injoignable)" : " · taux contrôlés avec l'Urssaf") });
      if (bloques.length) { B.toast(nombre(bloques.length, "bulletin") + " non généré" + (bloques.length > 1 ? "s" : "") + " : dossier à corriger (" + bloques[0] + ").", { type: "alerte", duree: 10000 }); }
      B.toast(crees ? "Paie de " + moisTexte(mois) + " : " + nombre(crees, "bulletin") + " généré" + (crees > 1 ? "s" : "") + "." : "Les bulletins de " + moisTexte(mois) + " existent déjà.", { type: crees ? "succes" : "info" });
      return { suspendue: false, crees: crees, deja: deja, total: total, bloques: bloques.length, changements: changes };
    });
  }
  /* Programmation : à l'ouverture du logiciel, si la date du mois est atteinte et que rien n'a été fait, la paie se génère seule. */
  var dejaPlanifie = false;
  function planifier() {
    var c = planification();
    if (c.mode !== "auto") { return null; }
    var mois = moisCourant(), echeance = jourEcheance(mois, c.jour);
    if (aujourdhui() < echeance) { return null; }
    var fait = bus.meta.lire("paie:genere:" + mois, null);
    if (fait || dejaPlanifie) { return null; }
    dejaPlanifie = true;
    bus.meta.ecrire("paie:genere:" + mois, Date.now());
    return genererMois(mois, "auto");
  }
  function prochaineEcheance() {
    var c = planification(), mois = moisCourant(), e = jourEcheance(mois, c.jour);
    if (aujourdhui() > e || bus.meta.lire("paie:genere:" + mois, null)) { var d = new Date(mois + "-01T12:00:00"); d.setMonth(d.getMonth() + 1); mois = d.getFullYear() + "-" + (d.getMonth() < 9 ? "0" : "") + (d.getMonth() + 1); e = jourEcheance(mois, c.jour); }
    return e;
  }
  /* Page « Paie du mois » : programmation, état de chaque salarié, journal. */
  function paieVue(zone, route) {
    Log.poserFil([{ libelle: "Équipe", href: "#/equipe" }, { libelle: "Paie du mois" }]);
    var cfg = planification(), mois = moisCourant();
    zone.appendChild(A.entete("Paie du mois", "Pelyo relit le planning, contrôle les taux avec l'Urssaf et prépare les bulletins. Vous choisissez : tout automatique à une date fixe, ou génération par vos soins."));
    var modes = el("div", { classe: "b-rh__modes", role: "radiogroup", "aria-label": "Mode de génération des bulletins", "data-b-mode-paie": cfg.mode }, [["auto", "Automatique", "Chaque mois, à la date choisie, sans rien faire."], ["manuel", "Manuel", "Vous générez les bulletins quand vous le décidez."]].map(function (x) {
      return el("button", { type: "button", classe: "b-rh__mode", role: "radio", "aria-checked": cfg.mode === x[0] ? "true" : "false", "data-test": "mode-" + x[0], on: { click: function () {
        if (cfg.mode === x[0]) { return; }
        var avant = bus.prefs.lire("paie:planification", null);
        bus.prefs.ecrire("paie:planification", { mode: x[0], jour: cfg.jour });
        B.toast(x[0] === "auto" ? "Paie automatique activée : prochaine génération le " + dateFr(prochaineEcheance()) + "." : "Paie en mode manuel.", { type: "succes", action: { libelle: "Annuler", fn: function () { bus.prefs.ecrire("paie:planification", avant); } } });
      } } }, [el("strong", { texte: x[1] }), el("span", { classe: "b-texte-doux", texte: x[2] })]);
    }));
    var jourSel = el("select", { classe: "b-selection", id: "b-paie-jour", "data-champ": "jour-paie", "aria-label": "Jour de génération" });
    var i; for (i = 1; i <= 28; i++) { jourSel.appendChild(el("option", { value: String(i), texte: i === 1 ? "le 1er du mois" : "le " + i + " du mois" })); }
    jourSel.appendChild(el("option", { value: "0", texte: "le dernier jour du mois" }));
    jourSel.value = String(cfg.jour);
    jourSel.addEventListener("change", function () { var avant = bus.prefs.lire("paie:planification", null); bus.prefs.ecrire("paie:planification", { mode: cfg.mode, jour: Number(jourSel.value) }); B.toast("Date de génération enregistrée.", { type: "succes", action: { libelle: "Annuler", fn: function () { bus.prefs.ecrire("paie:planification", avant); } } }); });
    var ctl = bus.meta.lire("paie:controle", null);
    zone.appendChild(el("section", { classe: "b-rh__section", "data-b-rh": "programmation" }, [
      el("h2", { classe: "b-rh__titre", texte: "Programmation" }), modes,
      cfg.mode === "auto" ? el("div", { classe: "b-rh__programme", "data-b-prochaine": prochaineEcheance() }, [el("label", { "for": "b-paie-jour", texte: "Générer les bulletins " }), jourSel, el("p", { classe: "b-texte-doux", texte: "Prochaine génération : " + dateFr(prochaineEcheance()) + ". Elle se lance à l'ouverture du logiciel ce jour-là ; avec le serveur, elle tournera même logiciel fermé." })]) : null,
      el("p", { classe: "b-rh__controle-ligne", "data-b-controle-ligne": ctl ? (ctl.ecarts ? "ecart" : "ok") : "jamais", texte: ctl ? (ctl.ecarts ? "Taux : " + ctl.ecarts + " écart(s) avec l'Urssaf au " + dateFr(ctl.date) + " : la paie est suspendue tant que ce n'est pas corrigé." : "Taux contrôlés automatiquement avec l'Urssaf avant chaque paie (dernier contrôle : " + dateFr(ctl.date) + ").") : "Les taux seront contrôlés automatiquement avec l'Urssaf avant la première paie." })
    ]));
    var salaries = salariesActifs(), p = parametres(), totalNet = 0, totalCout = 0, nbFaits = 0;
    var tb = el("table", { classe: "b-tableau b-rh__paie-mois", "data-b-paie-mois": mois });
    tb.appendChild(el("thead", {}, [el("tr", {}, ["Salarié", "Heures planning", "Heures supp.", "Brut", "Net à payer", "Coût employeur", "État", "Bulletin"].map(function (x, k) { return el("th", { scope: "col", classe: k > 0 && k < 6 ? "b-bul__num" : null, texte: x }); }))]));
    tb.appendChild(el("tbody", {}, salaries.map(function (m) {
      var rh = lireRh(m), b = (rh.bulletins || []).filter(function (x) { return x.mois === mois; })[0], r = calculerBulletin(m, mois);
      var heures = r.v.semaines.reduce(function (t, s) { return t + s.heures; }, 0), net = b ? b.net : r.res.totaux.netAPayer, brut = b ? b.brut : r.res.brut, cout = b ? b.cout : r.res.totaux.coutTotalEmployeur;
      totalNet += net; totalCout += cout; if (b) { nbFaits++; }
      return el("tr", { "data-b-paie-salarie": m.id }, [
        el("th", { scope: "row" }, [lien(m.nom, Log.adresse("equipe", ["membres", m.id], "o=paie"), "b-lien")]),
        el("td", { classe: "b-chiffres b-bul__num", texte: heures ? P.r2(heures) + " h" : "—" }), el("td", { classe: "b-chiffres b-bul__num", texte: r.res.totaux.heuresSup ? "+" + r.res.totaux.heuresSup + " h" : "—" }),
        el("td", { classe: "b-chiffres b-bul__num", texte: f2(brut) }), el("td", { classe: "b-chiffres b-bul__num", texte: f2(net) }), el("td", { classe: "b-chiffres b-bul__num", texte: f2(cout) }),
        el("td", {}, [b ? pastille(b.origine === "auto" ? "Généré automatiquement" : "Généré", "ok") : pastille("À générer", "info")]),
        el("td", { classe: "b-rh__ligne-actions" }, [
          bouton("Voir", { petit: true, discret: true, test: "voir-" + m.id, aria: "Voir le bulletin de " + m.nom, fn: function () { apercu(m, mois); } }),
          bouton("Télécharger", { petit: true, discret: true, test: "telecharger-" + m.id, aria: "Télécharger le bulletin de " + m.nom, fn: function () { genererEtTelecharger(mois, [m]).then(function () { Log.rendre(); }); } })
        ])
      ]);
    })));
    var verifs = el("section", { classe: "b-rh__section", "data-b-rh": "verifications" }, [el("div", { classe: "b-rh__section-tete" }, [el("h2", { classe: "b-rh__titre", texte: "Vérifications avant la paie" }), el("p", { classe: "b-rh__aide b-texte-doux", texte: "Faites de vos changements dans la fiche du salarié : Pelyo les relit seul avant chaque bulletin, comme les taux de l'Urssaf." })])]);
    var nbPb = 0;
    salaries.forEach(function (m) { var v = verifierSalarie(m, mois); if (v.changements.length || v.anomalies.length) { nbPb++; verifs.appendChild(blocVerification(m, mois, true)); } });
    if (!nbPb) { verifs.appendChild(el("p", { classe: "b-rh__ok", "data-b-verif-ok": "", texte: "Dossiers à jour : aucun changement ni anomalie depuis le dernier bulletin." })); }
    zone.appendChild(verifs);
    var entete = el("div", { classe: "b-rh__section-tete" }, [el("h2", { classe: "b-rh__titre", texte: "Bulletins de " + moisTexte(mois) }), el("p", { classe: "b-rh__aide b-texte-doux", texte: nombre(nbFaits, "bulletin") + " sur " + salaries.length + " · net à payer " + f2(totalNet) + " · coût total " + f2(totalCout) })]);
    var action = cfg.mode === "manuel" || nbFaits < salaries.length ? bouton(nbFaits < salaries.length ? "Générer les bulletins de " + moisTexte(mois) : "Tout est généré", { test: "generer-paie", desactive: nbFaits >= salaries.length, fn: function () {
      genererMois(mois, "manuel").then(function () { Log.rendre(); });
    } }) : null;
    zone.appendChild(el("section", { classe: "b-rh__section", "data-b-rh": "paie-mois" }, [entete, el("div", { classe: "b-svc-tableau-cadre" }, [tb]), el("div", { classe: "b-rh__actions-bulletin" }, [action, bouton("Générer et télécharger tout (ZIP)", { test: "telecharger-tout", fn: function () { genererEtTelecharger(mois, salaries).then(function () { Log.rendre(); }); } })])]));
    var jr = journalPaie();
    zone.appendChild(el("section", { classe: "b-rh__section", "data-b-rh": "journal-paie" }, [el("h2", { classe: "b-rh__titre", texte: "Journal de paie" }), jr.length ? el("ul", { classe: "b-rh__regles", "data-b-journal-paie": String(jr.length) }, jr.map(function (e) { return el("li", {}, [el("strong", { texte: moisTexte(e.mois) + " · " + (e.origine === "auto" ? "automatique" : "manuel") + " · " }), el("span", { texte: e.texte }), el("span", { classe: "b-texte-doux", texte: " (" + new Date(e.t).toLocaleDateString("fr-FR") + ")" })]); })) : el("p", { classe: "b-svc-faible", texte: "Aucune génération pour l'instant." })]));
  }

  /* ---------------------------------------------------------------------
     4. Le dossier : onglets
     ------------------------------------------------------------------- */
  var ONGLETS = [["identite", "Identité"], ["contrat", "Contrat"], ["remuneration", "Rémunération"], ["temps", "Temps et congés"], ["paie", "Paie"], ["conformite", "Conformité"], ["historique", "Historique"]];
  function corps(m, route, ctx) {
    var m2 = /(?:^|&)o=([a-z]+)/.exec(route.requete || ""), onglet = m2 ? m2[1] : "identite";
    if (!ONGLETS.some(function (o) { return o[0] === onglet; })) { onglet = "identite"; }
    var e = etatConformite(m);
    var nav = el("nav", { classe: "b-rh__onglets", role: "tablist", "aria-label": "Dossier du salarié" }, ONGLETS.map(function (o) {
      var badge = o[0] === "conformite" && e.retard ? el("span", { classe: "b-rh__badge", texte: String(e.retard) }) : null;
      return el("a", { classe: "b-rh__onglet", role: "tab", href: Log.adresse("equipe", ["membres", m.id], "o=" + o[0]), "aria-selected": o[0] === onglet ? "true" : "false", "data-b-onglet": o[0], "aria-current": o[0] === onglet ? "page" : null }, [el("span", { texte: o[1] }), badge]);
    }));
    var noeud = el("div", { classe: "b-rh__corps", role: "tabpanel", "data-b-onglet-actif": onglet });
    var c = { noeud: noeud, route: route, roleLibelle: ctx.roleLibelle, droits: ctx.droits, dernierPatron: ctx.dernierPatron, creneauxSemaine: ctx.creneaux };
    if (onglet === "identite") { ongletIdentite(m, c); }
    else if (onglet === "contrat") { ongletContrat(m, c); }
    else if (onglet === "remuneration") { ongletRemuneration(m, c); }
    else if (onglet === "temps") { ongletTemps(m, c); }
    else if (onglet === "paie") { ongletPaie(m, c); }
    else if (onglet === "conformite") { ongletConformite(m, c); }
    else { noeud.appendChild(V.historique({ lignes: m.historique, surAjouter: function (t) { bus.historiser("equipe", m.id, t); } })); }
    return el("div", { classe: "b-rh" }, [nav, noeud]);
  }
  /* Chiffres affichés dans les boutons intelligents de l'en-tête. */
  function resume(m) {
    if (!estSalarie(m)) { return null; }
    var rh = lireRh(m), p = parametres();
    var res = P.calculer(p, entreeCalcul(m, rh), { primes: Number(rh.paie.primeFixe) ? [{ libelle: "Prime", montant: Number(rh.paie.primeFixe) }] : [], repas: Number(rh.paie.repasParMois) || 0 });
    var det = P.heuresSupPlanning(P.semainesPlanning(bus.tous("planning"), m.id, moisCourant()), Number(rh.contrat.heuresSemaine) || 35, p);
    return { cout: res.totaux.coutTotalEmployeur, net: res.totaux.netAPayer, sup: det.total.total, conformite: etatConformite(m) };
  }

  /* ---------------------------------------------------------------------
     5. Paramètres de paie (société, taux, sources, contrôle Urssaf, connecteurs)
     ------------------------------------------------------------------- */
  function champPref(libelle, cle, valeur, o) {
    o = o || {};
    return A.champEdition(libelle, { cle: "paie-" + cle, type: o.type || "text", choix: o.choix, valeur: valeur, max: o.max || 80, min: o.min, valider: o.valider, surChange: function (v) {
      var avant = bus.prefs.lire(o.pref || "paie:societe", null) || {}, neuf = {}, k;
      for (k in avant) { if (avant.hasOwnProperty(k)) { neuf[k] = avant[k]; } }
      neuf[cle] = o.type === "number" ? Number(String(v).replace(",", ".")) : v;
      bus.prefs.ecrire(o.pref || "paie:societe", neuf);
      B.toast(libelle + " enregistré.", { type: "succes" });
    } });
  }
  function parametresVue(zone) {
    Log.poserFil([{ libelle: "Équipe", href: "#/equipe" }, { libelle: "Paramètres de paie" }]);
    var p = parametres(), soc = societe();
    zone.appendChild(A.entete("Paramètres de paie", "Les taux et les règles qui servent à calculer chaque bulletin. Ils sont datés, sourcés et contrôlés contre le modèle public de l'Urssaf."));
    var etatCtrl = bus.meta.lire("paie:controle", null);
    var sortie = el("div", { classe: "b-rh__controle-sortie", "data-b-controle": etatCtrl ? (etatCtrl.ecarts ? "ecart" : "ok") : "jamais", "aria-live": "polite" });
    function afficherControle(c) {
      sortie.textContent = "";
      if (!c) { sortie.appendChild(el("p", { classe: "b-svc-faible", texte: "Pas encore de contrôle sur cet appareil." })); return; }
      sortie.setAttribute("data-b-controle", c.ecarts ? "ecart" : "ok");
      sortie.appendChild(el("p", { classe: c.ecarts ? "b-champ__erreur" : "b-rh__ok", texte: c.ecarts ? c.ecarts + " écart(s) avec l'Urssaf au " + dateFr(c.date) + " : les taux de ce logiciel sont à mettre à jour." : "Tous les taux concordent avec l'Urssaf (contrôle du " + dateFr(c.date) + ", " + (c.lignes ? c.lignes.length : 0) + " lignes comparées)." }));
      if (c.lignes && c.lignes.length) {
        var t = el("table", { classe: "b-tableau b-rh__table-controle" });
        t.appendChild(el("thead", {}, [el("tr", {}, ["Salaire brut", "Ligne", "Pelyo", "Urssaf", "Écart"].map(function (x) { return el("th", { scope: "col", texte: x }); }))]));
        t.appendChild(el("tbody", {}, c.lignes.filter(function (l, i) { return !l.ok || i < 18; }).map(function (l) { return el("tr", { classe: l.ok ? null : "b-rh__ecart" }, [el("td", { classe: "b-chiffres", texte: f2(l.salaire) }), el("td", { texte: l.libelle }), el("td", { classe: "b-chiffres", texte: f2(l.pelyo) }), el("td", { classe: "b-chiffres", texte: f2(l.urssaf) }), el("td", { classe: "b-chiffres", texte: l.ok ? "—" : f2(l.ecart) })]); })));
        sortie.appendChild(el("div", { classe: "b-svc-tableau-cadre" }, [t]));
      }
    }
    afficherControle(etatCtrl);
    if (!controleRecent()) {
      sortie.appendChild(el("p", { classe: "b-svc-faible", "data-b-controle-en-cours": "", texte: "Contrôle automatique en cours avec le modèle public de l'Urssaf…" }));
      avantPaie().then(function (c) { if (/parametres-paie/.test(racine.location.hash)) { if (c.indisponible) { sortie.textContent = ""; sortie.appendChild(el("p", { classe: "b-champ__erreur", texte: "L'Urssaf est injoignable pour l'instant : vos taux actuels restent utilisables, le contrôle sera refait avant la prochaine paie." })); } else { Log.rendre(); } } });
    }
    zone.appendChild(el("section", { classe: "b-rh__section", "data-b-rh": "controle" }, [
      el("div", { classe: "b-rh__section-tete" }, [el("h2", { classe: "b-rh__titre", texte: "Contrôle des taux avec l'Urssaf" }), el("p", { classe: "b-rh__aide b-texte-doux", texte: "Fait automatiquement avant chaque paie (au plus une fois par jour) : le logiciel compare ses calculs au modèle officiel « mon-entreprise » de l'Urssaf, gratuit et sans clé. Seuls des salaires d'essai sont envoyés : aucune donnée de vos salariés ne sort. Si un taux a changé, la paie s'arrête et vous prévient." })]),
      sortie
    ]));
    zone.appendChild(section("Société", "Ces informations s'écrivent automatiquement en haut de chaque bulletin.", [
      champPref("Raison sociale", "nom", soc.nom, { max: 80 }),
      champPref("SIRET", "siret", soc.siret, { max: 17, valider: function (x) { var c = String(x).replace(/\s/g, ""); return !c || /^\d{14}$/.test(c) ? null : "14 chiffres."; } }),
      champPref("Adresse", "adresse", soc.adresse, { max: 120 }),
      champPref("Code postal", "codePostal", soc.codePostal, { max: 10 }),
      champPref("Ville", "ville", soc.ville, { max: 60 }),
      champPref("Code NAF", "naf", soc.naf, { max: 8 }),
      champPref("N° d'employeur Urssaf", "urssaf", soc.urssaf, { max: 20 }),
      lectureRh("Convention collective", soc.convention)
    ], "societe"));
    function prefP(libelle, cle, valeur, o) {
      o = o || {};
      return A.champEdition(libelle, { cle: "paie-p-" + cle, type: "number", valeur: valeur, min: 0, max: 12, valider: function (x) { return x === "" || isNaN(Number(String(x).replace(",", "."))) ? "Indiquez un nombre." : null; }, surChange: function (v) {
        var avant = bus.prefs.lire("paie:parametres", null) || {}, neuf = JSON.parse(JSON.stringify(avant));
        neuf[cle] = Number(String(v).replace(",", "."));
        bus.prefs.ecrire("paie:parametres", neuf); B.toast(libelle + " enregistré.", { type: "succes" });
      } });
    }
    function choixP(libelle, cle, vrai, texteVrai, texteFaux) {
      return A.champEdition(libelle, { cle: "paie-p-" + cle, type: "select", choix: [texteVrai, texteFaux], valeur: p[cle] ? texteVrai : texteFaux, surChange: function (v) {
        var avant = bus.prefs.lire("paie:parametres", null) || {}, neuf = JSON.parse(JSON.stringify(avant)); neuf[cle] = v === texteVrai; bus.prefs.ecrire("paie:parametres", neuf); B.toast(libelle + " enregistré.", { type: "succes" });
      } });
    }
    zone.appendChild(section("Repères 2026", "Valeurs légales : à modifier seulement si elles changent.", [
      prefP("SMIC horaire brut (€)", "smicHoraire", p.smicHoraire),
      prefP("Plafond mensuel de la Sécurité sociale (€)", "plafondSS", p.plafondSS),
      prefP("Taux accident du travail (%)", "tauxAtmp", p.tauxAtmp),
      prefP("Valeur d'un repas en nature (€)", "repasNature", p.repasNature),
      prefP("Versement mobilité (%)", "versementMobilite", p.versementMobilite),
      choixP("Effectif de moins de 11 salariés", "effectifMoinsDe11", true, "Oui", "Non"),
      choixP("Effectif de moins de 20 salariés", "effectifMoinsDe20", true, "Oui", "Non"),
      choixP("Effectif de moins de 50 salariés", "effectifMoinsDe50", true, "Oui", "Non")
    ], "reperes"));
    var tb = el("table", { classe: "b-tableau b-rh__taux", "data-b-taux": String(p.lignes.length) });
    tb.appendChild(el("thead", {}, [el("tr", {}, ["Rubrique", "Cotisation", "Assiette", "Salarié (%)", "Employeur (%)"].map(function (x, i) { return el("th", { scope: "col", classe: i > 2 ? "b-bul__num" : null, texte: x }); }))]));
    var ASS = { brut: "Totalité du salaire", t1: "Jusqu'au plafond", t2: "Du plafond à 8 plafonds", p4: "Jusqu'à 4 plafonds", cet: "Jusqu'à 8 plafonds (si > plafond)" };
    tb.appendChild(el("tbody", {}, p.lignes.map(function (l) {
      function saisie(cote, v) {
        var i = el("input", { classe: "b-saisie b-saisie--nombre", type: "number", step: "0.001", min: "0", value: String(typeof v === "string" ? p.tauxAtmp : v), "aria-label": l.libelle + " " + (cote === "sal" ? "part salariale" : "part patronale"), "data-taux": l.id + ":" + cote, disabled: typeof v === "string" ? true : null });
        i.addEventListener("change", function () {
          var x = Number(String(i.value).replace(",", ".")); if (isNaN(x) || x < 0 || x > 60) { i.value = String(v); return; }
          var avant = bus.prefs.lire("paie:parametres", null) || {}, neuf = JSON.parse(JSON.stringify(avant)); neuf.lignes = neuf.lignes || {}; neuf.lignes[l.id] = neuf.lignes[l.id] || {}; neuf.lignes[l.id][cote] = x;
          bus.prefs.ecrire("paie:parametres", neuf); B.toast(l.libelle + " : taux enregistré.", { type: "succes", action: { libelle: "Annuler", fn: function () { bus.prefs.ecrire("paie:parametres", avant); } } });
        });
        return el("td", { classe: "b-bul__num" }, [i]);
      }
      return el("tr", { "data-b-ligne-taux": l.id }, [el("td", { texte: l.rubrique }), el("th", { scope: "row", texte: l.libelle }), el("td", { classe: "b-texte-doux", texte: ASS[l.assiette] }), saisie("sal", l.sal), saisie("pat", l.pat)]);
    })));
    zone.appendChild(el("section", { classe: "b-rh__section", "data-b-rh": "taux" }, [
      el("div", { classe: "b-rh__section-tete" }, [el("h2", { classe: "b-rh__titre", texte: "Taux de cotisations" }), el("p", { classe: "b-rh__aide b-texte-doux", texte: "Mis à jour le " + dateFr(p.miseAJour) + ". Le taux accident du travail se règle plus haut (il est notifié par la Carsat). La réduction générale (RGDU) se calcule seule : SMIC annuel de référence " + f2(p.smicRgduAnnuel) + ", maximum " + String(P.r2((p.rgdu.tmin + p.rgdu.tdelta) * 100)).replace(".", ",") + " %." })]),
      el("div", { classe: "b-svc-tableau-cadre" }, [tb]),
      bouton("Rétablir les taux d'origine", { petit: true, discret: true, fn: function () { var avant = bus.prefs.lire("paie:parametres", null); bus.prefs.ecrire("paie:parametres", null); B.toast("Taux d'origine rétablis.", { type: "info", action: { libelle: "Annuler", fn: function () { bus.prefs.ecrire("paie:parametres", avant); } } }); } })
    ]));
    var majorations = p.majorationsHcr.map(function (x) { return "de la " + (x.de + 1) + "e à la " + Math.min(x.a, 99) + "e heure : +" + x.taux + " %"; });
    zone.appendChild(el("section", { classe: "b-rh__section", "data-b-rh": "regles" }, [
      el("div", { classe: "b-rh__section-tete" }, [el("h2", { classe: "b-rh__titre", texte: "Règles de la convention HCR" }), el("p", { classe: "b-rh__aide b-texte-doux", texte: "Appliquées automatiquement aux heures du planning. À confirmer dans le texte de la convention (brochure 3292) avant chaque nouvelle année." })]),
      el("ul", { classe: "b-rh__regles" }, [
        el("li", { texte: "Durée légale : 35 heures par semaine. Contingent annuel d'heures supplémentaires : " + p.heuresSup.contingent + " heures." }),
        el("li", { texte: "Majorations des heures supplémentaires : " + majorations.join(" · ") + "." }),
        el("li", { texte: "Temps partiel : heures complémentaires à +" + p.complementaires.palier1 + " % jusqu'à 10 % du contrat, puis +" + p.complementaires.palier2 + " %." }),
        el("li", { texte: "Heures supplémentaires : réduction de cotisations salariales de " + String(p.heuresSup.reductionSalariale).replace(".", ",") + " %, déduction forfaitaire patronale de " + f2(p.heuresSup.forfaitPatronal) + " par heure (entreprise de moins de 20 salariés) et exonération d'impôt jusqu'à " + f2(p.heuresSup.exonerationFiscaleAnnuelle) + " par an." }),
        el("li", { texte: "Maximum légal : 48 heures par semaine ; Pelyo prévient dès qu'une semaine du planning le dépasse." })
      ])
    ]));
    zone.appendChild(el("section", { classe: "b-rh__section", "data-b-rh": "sources" }, [
      el("h2", { classe: "b-rh__titre", texte: "Sources" }),
      el("ul", { classe: "b-rh__regles" }, p.sources.map(function (s) { return el("li", {}, [el("a", { href: s.url, target: "_blank", rel: "noopener noreferrer", classe: "b-lien", texte: s.libelle })]); }))
    ]));
    var CONNECTEURS = [
      { nom: "Modèle public de l'Urssaf", etat: "branche", texte: "Contrôle des taux, sans clé et sans donnée personnelle. Disponible ci-dessus." },
      { nom: "Déclaration sociale nominative (DSN)", etat: "abrancher", texte: "Pour déclarer officiellement : passer par un logiciel de paie agréé (PayFit, Silae, Combo, Skello Paie…) ou le cabinet comptable. À brancher par leur API ou un export." },
      { nom: "Virements de salaire (banque)", etat: "etudier", texte: "Fichier de virements SEPA à partir des nets à payer. À étudier avec la banque de la société." },
      { nom: "Comptabilité", etat: "etudier", texte: "Écritures de paie (salaires, charges, retenues) à envoyer au cabinet. L'export comptable existe déjà pour les ventes." },
      { nom: "Pointeuse et badgeuse", etat: "etudier", texte: "Remplacer le planning par les heures réellement faites, pour une paie encore plus juste." }
    ];
    var ET = { branche: "Branché", abrancher: "À brancher", etudier: "À étudier" };
    zone.appendChild(el("section", { classe: "b-rh__section", "data-b-rh": "connecteurs" }, [
      el("h2", { classe: "b-rh__titre", texte: "Connecteurs" }),
      el("ul", { classe: "b-rh__connecteurs" }, CONNECTEURS.map(function (c) { return el("li", { classe: "b-rh__connecteur" }, [el("div", {}, [el("strong", { texte: c.nom }), el("p", { classe: "b-texte-doux", texte: c.texte })]), el("span", { classe: "b-etiquette b-rh__statut b-rh__statut--" + c.etat, texte: ET[c.etat] })]); }))
    ]));
  }

  racine.PelyoRH = { verifierSalarie: verifierSalarie, apercu: apercu, telechargerTous: telechargerTous, genererEtTelecharger: genererEtTelecharger, paieVue: paieVue, planifier: planifier, genererMois: genererMois, avantPaie: avantPaie, planification: planification, corps: corps, resume: resume, lireRh: lireRh, estSalarie: estSalarie, parametresVue: parametresVue, etatConformite: etatConformite, bulletinEl: bulletinEl, entreeCalcul: entreeCalcul, parametres: parametres, minimumConventionnel: minimumConventionnel };
}(typeof window !== "undefined" ? window : this));
