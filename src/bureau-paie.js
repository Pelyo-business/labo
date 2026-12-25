/* =============================================================================
   PELYO BUREAU — moteur de paie (17 déc. 2026). ES5 strict, sans DOM, testable avec Node.
   Calcule un bulletin de paie à partir de la fiche du salarié, des paramètres sociaux
   (taux, plafonds, SMIC) et du planning : les heures effectuées au-delà du contrat sont
   détectées semaine par semaine et payées avec les majorations de la convention HCR.
   Les paramètres sont rangés avec leur source et leur date : ils se mettent à jour sans
   toucher au code (voir « Paramètres sociaux » dans l'app Équipe, et le contrôle contre
   l'API publique de l'Urssaf : outils/controler-taux-urssaf.js).
   Important : c'est un calcul de simulation. Le bulletin légal et la DSN restent à la
   charge d'un logiciel de paie agréé ou du cabinet comptable.
   Expose window.PelyoPaie.
   ========================================================================== */
(function (racine) {
  "use strict";

  function r2(n) { return Math.round((n + (n >= 0 ? 1e-9 : -1e-9)) * 100) / 100; }
  function copie(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------------------------------------------------------------------
     1. Paramètres sociaux 2026 (modifiables ; chaque ligne garde sa source)
     assiette : brut = tout le salaire, t1 = jusqu'au plafond, t2 = du plafond à 8 plafonds,
                p4 = jusqu'à 4 plafonds, cet = T1+T2 si le salaire dépasse le plafond
     ------------------------------------------------------------------- */
  var SRC_URSSAF = "Urssaf — taux de cotisations secteur privé 2026";
  var PARAMS_DEFAUT = {
    miseAJour: "2026-12-17",
    sources: [
      { libelle: "Urssaf : taux de cotisations 2026 (secteur privé)", url: "https://www.urssaf.fr/accueil/employeur/cotisations/liste-cotisations.html" },
      { libelle: "Modèle de calcul public de l'Urssaf (mon-entreprise)", url: "https://mon-entreprise.urssaf.fr" },
      { libelle: "Service-public : réduction générale dégressive unique (RGDU)", url: "https://entreprendre.service-public.gouv.fr/vosdroits/F24542" },
      { libelle: "Convention collective HCR (IDCC 1979) : code du travail numérique", url: "https://code.travail.gouv.fr/convention-collective/1979" }
    ],
    smicHoraire: 12.31,          /* SMIC brut horaire au 1er juin 2026 */
    smicRgduAnnuel: 21876.40,    /* SMIC annuel 35 h au 1er janvier 2026 : la base de la RGDU est figée */
    plafondSS: 4005,             /* plafond mensuel de la Sécurité sociale 2026 */
    minimumGaranti: 4.35,
    repasNature: 4.35,           /* valeur d'un repas en nature : à confirmer avec la convention */
    heuresMois: 151.67,
    effectifMoinsDe11: true,
    effectifMoinsDe20: true,
    effectifMoinsDe50: true,
    tauxAtmp: 2.08,              /* taux accident du travail : à remplacer par celui notifié par la Carsat */
    versementMobilite: 0,
    rgdu: { tmin: 0.02, tdelta: 0.3781, puissance: 1.75, seuilSmic: 3 },
    heuresSup: { forfaitPatronal: 1.5, reductionSalariale: 11.31, exonerationFiscaleAnnuelle: 7500, contingent: 360 },
    majorationsHcr: [{ de: 35, a: 39, taux: 10 }, { de: 39, a: 43, taux: 20 }, { de: 43, a: 999, taux: 50 }],
    complementaires: { palier1: 10, palier2: 25 },
    /* Cotisations : taux en %, salarial (sal) et patronal (pat). */
    lignes: [
      { id: "maladie", rubrique: "Santé", libelle: "Sécurité sociale – maladie, maternité, invalidité, décès", assiette: "brut", sal: 0, pat: 13.00 },
      { id: "atmp", rubrique: "Accidents du travail", libelle: "Accidents du travail – maladies professionnelles", assiette: "brut", sal: 0, pat: "atmp" },
      { id: "vieil-plaf", rubrique: "Retraite", libelle: "Sécurité sociale – vieillesse plafonnée", assiette: "t1", sal: 6.90, pat: 8.55 },
      { id: "vieil-deplaf", rubrique: "Retraite", libelle: "Sécurité sociale – vieillesse déplafonnée", assiette: "brut", sal: 0.40, pat: 2.11 },
      { id: "af", rubrique: "Famille", libelle: "Allocations familiales", assiette: "brut", sal: 0, pat: 5.25 },
      { id: "chomage", rubrique: "Assurance chômage", libelle: "Assurance chômage", assiette: "p4", sal: 0, pat: 4.00 },
      { id: "ags", rubrique: "Assurance chômage", libelle: "AGS (garantie des salaires)", assiette: "p4", sal: 0, pat: 0.25 },
      { id: "arrco-t1", rubrique: "Retraite complémentaire", libelle: "Agirc-Arrco – tranche 1", assiette: "t1", sal: 3.15, pat: 4.72 },
      { id: "arrco-t2", rubrique: "Retraite complémentaire", libelle: "Agirc-Arrco – tranche 2", assiette: "t2", sal: 8.64, pat: 12.95 },
      { id: "ceg-t1", rubrique: "Retraite complémentaire", libelle: "Contribution d'équilibre général (CEG) – tranche 1", assiette: "t1", sal: 0.86, pat: 1.29 },
      { id: "ceg-t2", rubrique: "Retraite complémentaire", libelle: "Contribution d'équilibre général (CEG) – tranche 2", assiette: "t2", sal: 1.08, pat: 1.62 },
      { id: "cet", rubrique: "Retraite complémentaire", libelle: "Contribution d'équilibre technique (CET)", assiette: "cet", sal: 0.14, pat: 0.21 },
      { id: "csa", rubrique: "Autres contributions", libelle: "Contribution solidarité autonomie", assiette: "brut", sal: 0, pat: 0.30 },
      { id: "fnal", rubrique: "Autres contributions", libelle: "FNAL (moins de 50 salariés)", assiette: "t1", sal: 0, pat: 0.10 },
      { id: "formation", rubrique: "Autres contributions", libelle: "Contribution formation professionnelle (moins de 11 salariés)", assiette: "brut", sal: 0, pat: 0.55 },
      { id: "apprentissage", rubrique: "Autres contributions", libelle: "Taxe d'apprentissage", assiette: "brut", sal: 0, pat: 0.68 },
      { id: "dialogue", rubrique: "Autres contributions", libelle: "Contribution au dialogue social", assiette: "brut", sal: 0, pat: 0.016 }
    ],
    csg: { deductible: 6.80, nonDeductible: 2.40, crds: 0.50, assiette: 98.25 },
    apec: { sal: 0.024, pat: 0.036 },
    alsaceMoselle: 1.30
  };

  function fusionner(base, surcharge) {
    var p = copie(base), k;
    if (!surcharge) { return p; }
    for (k in surcharge) {
      if (!surcharge.hasOwnProperty(k)) { continue; }
      if (k === "lignes" && surcharge.lignes) {
        p.lignes = p.lignes.map(function (l) { var s = surcharge.lignes[l.id]; return s ? { id: l.id, rubrique: l.rubrique, libelle: l.libelle, assiette: l.assiette, sal: s.sal != null ? s.sal : l.sal, pat: s.pat != null ? s.pat : l.pat } : l; });
      } else if (typeof surcharge[k] === "object" && surcharge[k] !== null && !Array.isArray(surcharge[k]) && typeof p[k] === "object") {
        var j; for (j in surcharge[k]) { if (surcharge[k].hasOwnProperty(j)) { p[k][j] = surcharge[k][j]; } }
      } else { p[k] = surcharge[k]; }
    }
    return p;
  }

  /* ---------------------------------------------------------------------
     2. Heures : contrat, planning, majorations
     ------------------------------------------------------------------- */
  function heuresMensuelles(heuresSemaine) { return heuresSemaine * 52 / 12; }

  /* Heures d'une semaine réparties dans les tranches de majoration de la convention (au-delà de 35 h). */
  function tranchesHebdo(heures, params) {
    return params.majorationsHcr.map(function (t) { return { taux: t.taux, heures: Math.max(0, Math.min(heures, t.a) - t.de) }; });
  }

  /* Compare, semaine par semaine, les heures du planning avec celles du contrat.
     semaines : [{ lundi: "2026-12-14", heures: 41.5 }] (heures planifiées, déjà additionnées).
     Retourne le détail et les heures supplémentaires (ou complémentaires) à payer. */
  function heuresSupPlanning(semaines, heuresSemaine, params) {
    var detail = [], tot = { t10: 0, t20: 0, t50: 0, c10: 0, c25: 0, total: 0 }, avertissements = [];
    (semaines || []).forEach(function (s) {
      var h = s.heures, ligne = { lundi: s.lundi, planifiees: r2(h), contrat: heuresSemaine, sup: 0, t10: 0, t20: 0, t50: 0, c10: 0, c25: 0 };
      if (heuresSemaine >= 35) {
        var plan = tranchesHebdo(h, params), contrat = tranchesHebdo(heuresSemaine, params), i, d;
        for (i = 0; i < plan.length; i++) {
          d = Math.max(0, plan[i].heures - contrat[i].heures);
          ligne["t" + plan[i].taux] = r2(d);
          tot["t" + plan[i].taux] += d;
        }
        ligne.sup = r2(Math.max(0, h - heuresSemaine));
      } else if (h > heuresSemaine) {
        var extra = h - heuresSemaine, p1 = heuresSemaine * params.complementaires.palier1 / 100, p2 = heuresSemaine / 3;
        var a = Math.min(extra, p1), b = Math.max(0, Math.min(extra, p2) - p1), c = Math.max(0, extra - p2);
        ligne.c10 = r2(a); ligne.c25 = r2(b + c); tot.c10 += a; tot.c25 += b + c; ligne.sup = r2(extra);
        if (h >= 35) { avertissements.push("Semaine du " + s.lundi + " : un temps partiel dépasse 35 h, le contrat devrait être revu."); }
      }
      if (h > 48) { avertissements.push("Semaine du " + s.lundi + " : " + r2(h) + " h planifiées, au-dessus du maximum légal de 48 h."); }
      detail.push(ligne);
    });
    tot.t10 = r2(tot.t10); tot.t20 = r2(tot.t20); tot.t50 = r2(tot.t50); tot.c10 = r2(tot.c10); tot.c25 = r2(tot.c25);
    tot.total = r2(tot.t10 + tot.t20 + tot.t50 + tot.c10 + tot.c25);
    return { detail: detail, total: tot, avertissements: avertissements };
  }

  /* ---------------------------------------------------------------------
     3. Réduction générale dégressive unique (RGDU) 2026
     ------------------------------------------------------------------- */
  function coefficientRgdu(brutAnnuel, smicAnnuel, params) {
    var r = params.rgdu;
    if (brutAnnuel <= 0 || brutAnnuel >= r.seuilSmic * smicAnnuel) { return 0; }
    var x = 0.5 * (r.seuilSmic * smicAnnuel / brutAnnuel - 1);
    var c = r.tmin + r.tdelta * Math.pow(Math.max(0, x), r.puissance);
    c = Math.min(c, r.tmin + r.tdelta);
    return Math.round(c * 10000) / 10000;
  }

  /* ---------------------------------------------------------------------
     4. Le bulletin
     salarie : { tauxHoraire, heuresSemaine, cadre, alsaceMoselle, mutuelleEmployeur, mutuelleSalarie, prevoyanceEmployeur, prevoyanceSalarie, pasTaux }
     variables : { semaines:[{lundi,heures}], prendreEnCompteSup:true, ajustementSup:{t10,t20,t50,c10,c25}, primes:[{libelle,montant}], repas:n, absenceHeures:n, remboursementTransport:n }
     ------------------------------------------------------------------- */
  function calculer(paramsEntree, salarie, variables) {
    var p = paramsEntree || PARAMS_DEFAUT, v = variables || {}, taux = Number(salarie.tauxHoraire) || 0, hs = Number(salarie.heuresSemaine) || 35;
    var remuneration = [], i;
    var normales = r2(Math.min(hs, 35) * 52 / 12), structurelles = hs > 35 ? r2((hs - 35) * 52 / 12) : 0;
    var absence = Number(v.absenceHeures) || 0;
    remuneration.push({ libelle: "Salaire de base", nombre: normales, taux: taux, montant: r2(normales * taux), type: "base" });
    if (structurelles) {
      var majStr = hs <= 39 ? 10 : 10;
      remuneration.push({ libelle: "Heures supplémentaires structurelles (+" + majStr + " %)", nombre: structurelles, taux: r2(taux * (1 + majStr / 100)), montant: r2(structurelles * taux * (1 + majStr / 100)), type: "hs", maj: majStr, heures: structurelles });
    }
    if (absence) { remuneration.push({ libelle: "Absence non rémunérée", nombre: -absence, taux: taux, montant: -r2(absence * taux), type: "absence" }); }
    var detailSup = null, sup = { t10: 0, t20: 0, t50: 0, c10: 0, c25: 0 };
    if (v.semaines && v.prendreEnCompteSup !== false) {
      detailSup = heuresSupPlanning(v.semaines, hs, p);
      sup = copie(detailSup.total);
    }
    var aj = v.ajustementSup || {}, k;
    ["t10", "t20", "t50", "c10", "c25"].forEach(function (c) { sup[c] = Math.max(0, r2((sup[c] || 0) + (Number(aj[c]) || 0))); });
    var libSup = { t10: ["Heures supplémentaires +10 %", 10], t20: ["Heures supplémentaires +20 %", 20], t50: ["Heures supplémentaires +50 %", 50], c10: ["Heures complémentaires +10 %", 10], c25: ["Heures complémentaires +25 %", 25] };
    var heuresSupTotal = 0, montantSup = structurelles ? r2(structurelles * taux * 1.1) : 0;
    heuresSupTotal += structurelles;
    for (k in libSup) {
      if (libSup.hasOwnProperty(k) && sup[k] > 0) {
        var m = r2(sup[k] * taux * (1 + libSup[k][1] / 100));
        remuneration.push({ libelle: libSup[k][0] + (detailSup ? " (planning)" : ""), nombre: sup[k], taux: r2(taux * (1 + libSup[k][1] / 100)), montant: m, type: "hs", maj: libSup[k][1], heures: sup[k], source: detailSup ? "planning" : "saisie" });
        montantSup += m; heuresSupTotal += sup[k];
      }
    }
    (v.primes || []).forEach(function (pr) { var mo = Number(pr.montant) || 0; if (mo) { remuneration.push({ libelle: pr.libelle || "Prime", nombre: null, taux: null, montant: r2(mo), type: "prime" }); } });
    var brutBase = remuneration.reduce(function (t, l) { return t + l.montant; }, 0);
    var repas = Number(v.repas) || 0, avantage = r2(repas * p.repasNature);
    var brut = r2(brutBase);
    var mutuelleE = Number(salarie.mutuelleEmployeur) || 0, mutuelleS = Number(salarie.mutuelleSalarie) || 0;
    var prevE = Number(salarie.prevoyanceEmployeur) || 0, prevS = Number(salarie.prevoyanceSalarie) || 0;
    var assietteSociale = r2(brut + avantage);
    var plaf = p.plafondSS;
    var bases = {
      brut: assietteSociale,
      t1: Math.min(assietteSociale, plaf),
      t2: Math.max(0, Math.min(assietteSociale, 8 * plaf) - plaf),
      p4: Math.min(assietteSociale, 4 * plaf),
      cet: assietteSociale > plaf ? Math.min(assietteSociale, 8 * plaf) : 0
    };
    var cotisations = [], totSal = 0, totPat = 0;
    p.lignes.forEach(function (l) {
      if (l.id === "fnal" && !p.effectifMoinsDe50) { l = { id: l.id, rubrique: l.rubrique, libelle: "FNAL (50 salariés et plus)", assiette: "brut", sal: 0, pat: 0.5 }; }
      if (l.id === "formation" && !p.effectifMoinsDe11) { l = { id: l.id, rubrique: l.rubrique, libelle: "Contribution formation professionnelle (11 salariés et plus)", assiette: "brut", sal: 0, pat: 1.0 }; }
      var base = bases[l.assiette];
      var tp = l.pat === "atmp" ? p.tauxAtmp : l.pat, ts = l.sal;
      if (l.id === "maladie" && salarie.alsaceMoselle) { ts = p.alsaceMoselle; }
      if (!base) { return; }
      var ms = r2(base * ts / 100), mp = r2(base * tp / 100);
      if (!ms && !mp) { return; }
      cotisations.push({ id: l.id, rubrique: l.rubrique, libelle: l.libelle, base: r2(base), tauxSal: ts || null, montantSal: ms || 0, tauxPat: tp || null, montantPat: mp || 0 });
      totSal += ms; totPat += mp;
    });
    if (salarie.cadre) {
      var ba = Math.min(assietteSociale, 4 * plaf), as = r2(ba * p.apec.sal / 100), ap = r2(ba * p.apec.pat / 100);
      cotisations.push({ id: "apec", rubrique: "Retraite complémentaire", libelle: "APEC (cadres)", base: r2(ba), tauxSal: p.apec.sal, montantSal: as, tauxPat: p.apec.pat, montantPat: ap });
      totSal += as; totPat += ap;
    }
    if (p.versementMobilite) {
      var vm = r2(bases.brut * p.versementMobilite / 100);
      cotisations.push({ id: "mobilite", rubrique: "Autres contributions", libelle: "Versement mobilité", base: r2(bases.brut), tauxSal: null, montantSal: 0, tauxPat: p.versementMobilite, montantPat: vm });
      totPat += vm;
    }
    if (mutuelleE || mutuelleS) {
      cotisations.push({ id: "mutuelle", rubrique: "Complémentaire santé", libelle: "Mutuelle obligatoire (frais de santé)", base: null, tauxSal: null, montantSal: r2(mutuelleS), tauxPat: null, montantPat: r2(mutuelleE) });
      totSal += mutuelleS; totPat += mutuelleE;
    }
    if (prevE || prevS) {
      cotisations.push({ id: "prevoyance", rubrique: "Prévoyance", libelle: "Prévoyance (incapacité, invalidité, décès)", base: null, tauxSal: null, montantSal: r2(prevS), tauxPat: null, montantPat: r2(prevE) });
      totSal += prevS; totPat += prevE;
    }
    /* Réduction de cotisations salariales sur les heures supplémentaires. */
    var reducHs = 0, montantHsEligible = 0;
    remuneration.forEach(function (l) { if (l.type === "hs") { montantHsEligible += l.montant; } });
    if (montantHsEligible > 0) {
      var salLegal = 0; cotisations.forEach(function (c) { if (["vieil-plaf", "vieil-deplaf", "arrco-t1", "arrco-t2", "ceg-t1", "ceg-t2", "cet"].indexOf(c.id) >= 0) { salLegal += c.montantSal; } });
      reducHs = Math.min(r2(montantHsEligible * p.heuresSup.reductionSalariale / 100), r2(salLegal));
    }
    var csgBase = r2((assietteSociale + mutuelleE + prevE) * p.csg.assiette / 100);
    var csgDed = r2(csgBase * p.csg.deductible / 100), csgNon = r2(csgBase * p.csg.nonDeductible / 100), crds = r2(csgBase * p.csg.crds / 100);
    var csgTot = r2(csgDed + csgNon + crds);
    var cotisSalTot = r2(totSal - reducHs);
    var netAvantImpot = r2(brut - cotisSalTot - csgTot);
    var hsExoneree = Math.min(montantHsEligible, p.heuresSup.exonerationFiscaleAnnuelle / 12);
    var netImposable = r2(brut + avantage - cotisSalTot - csgDed + (mutuelleE + prevE) - hsExoneree);
    var pasTaux = Number(salarie.pasTaux) || 0, pas = r2(Math.max(0, netImposable) * pasTaux / 100);
    var transport = r2(Number(v.remboursementTransport) || 0);
    var netAPayer = r2(netAvantImpot - avantage - pas + transport);
    /* Réduction générale (RGDU) : calculée sur la rémunération et le SMIC proratisé par les heures du contrat. */
    var smicProrata = r2(p.smicRgduAnnuel * Math.min(1, heuresMensuelles(Math.min(hs, 35)) / p.heuresMois));
    var coef = coefficientRgdu(r2(brut + avantage) * 12, smicProrata, p);
    var rgdu = r2((brut + avantage) * coef);
    var deductionHs = 0;
    if (p.effectifMoinsDe20) { deductionHs = r2(Math.max(0, heuresSupTotal) * p.heuresSup.forfaitPatronal); }
    var chargesPat = r2(totPat);
    var chargesApres = r2(Math.max(0, chargesPat - rgdu - deductionHs));
    var coutTotal = r2(brut + avantage + chargesApres + transport * 0);
    return {
      remuneration: remuneration, avantage: { repas: repas, valeurRepas: p.repasNature, montant: avantage },
      brut: brut, assietteSociale: assietteSociale, cotisations: cotisations,
      csg: { base: csgBase, deductible: csgDed, nonDeductible: csgNon, crds: crds, total: csgTot },
      reductionHsSalariale: reducHs,
      totaux: { brut: brut, cotisationsSalariales: cotisSalTot, csgCrds: csgTot, netAvantImpot: netAvantImpot, netImposable: netImposable, pas: pas, pasTaux: pasTaux, netAPayer: netAPayer, transport: transport,
        chargesPatronales: chargesPat, rgdu: rgdu, coefficientRgdu: coef, deductionHsPatronale: deductionHs, chargesApresReductions: chargesApres, coutTotalEmployeur: coutTotal, heuresSup: r2(heuresSupTotal), montantHs: r2(montantSup) },
      planning: detailSup
    };
  }

  /* Regroupe les créneaux du planning (créneaux avec jour ISO, début, fin) en heures par semaine pour un mois donné.
     Une semaine est rattachée au mois de son jeudi. Retourne [{ lundi, heures }]. */
  function lireMin(h) { var a = String(h).split(":"); return Number(a[0]) * 60 + Number(a[1] || 0); }
  function jourIso(d) { return d.getFullYear() + "-" + (d.getMonth() < 9 ? "0" : "") + (d.getMonth() + 1) + "-" + (d.getDate() < 10 ? "0" : "") + d.getDate(); }
  function lundiDe(iso) { var d = new Date(iso + "T12:00:00"), j = (d.getDay() + 6) % 7; d.setDate(d.getDate() - j); return jourIso(d); }
  function semainesPlanning(creneaux, membreId, mois) {
    var par = {}, res = [];
    (creneaux || []).forEach(function (c) {
      if (c.membre !== membreId) { return; }
      var lu = lundiDe(c.jour), jeudi = new Date(lu + "T12:00:00"); jeudi.setDate(jeudi.getDate() + 3);
      if (jourIso(jeudi).slice(0, 7) !== mois) { return; }
      par[lu] = (par[lu] || 0) + Math.max(0, lireMin(c.fin) - lireMin(c.debut)) / 60;
    });
    Object.keys(par).sort().forEach(function (lu) { res.push({ lundi: lu, heures: r2(par[lu]) }); });
    return res;
  }
  /* Semaines complètes (7 jours) couvertes par le planning : sinon la comparaison n'a pas de sens. */
  function semainesConnues(creneaux, mois) {
    var vus = {};
    (creneaux || []).forEach(function (c) { vus[lundiDe(c.jour)] = 1; });
    return Object.keys(vus).filter(function (lu) { var j = new Date(lu + "T12:00:00"); j.setDate(j.getDate() + 3); return jourIso(j).slice(0, 7) === mois; }).sort();
  }

  function euros(n) {
    var s = (Math.abs(n)).toFixed(2).replace(".", ","), a = s.split(","), ent = a[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return (n < 0 ? "−" : "") + ent + "," + a[1] + " €";
  }
  function pourcent(n) { return n == null ? "" : String(n).replace(".", ",") + " %"; }

  /* Contrôle des taux : compare le moteur au modèle public de l'Urssaf (aucune clé, aucune donnée personnelle : salaires d'essai).
     fetchImpl : fetch du navigateur ou de Node. Retourne une promesse : { lignes:[{salaire, libelle, pelyo, urssaf, ecart, ok}], ecarts, date }. */
  var CTRL_PREF = "salarié . cotisations . ";
  var CTRL_LIGNES = [
    ["maladie . employeur", "Maladie (employeur)", function (r) { return r.pat(["maladie"]); }],
    ["vieillesse . employeur", "Vieillesse (employeur)", function (r) { return r.pat(["vieil-plaf", "vieil-deplaf"]); }],
    ["vieillesse . salarié", "Vieillesse (salarié)", function (r) { return r.sal(["vieil-plaf", "vieil-deplaf"]); }],
    ["allocations familiales", "Allocations familiales", function (r) { return r.pat(["af"]); }],
    ["ATMP", "Accidents du travail", function (r) { return r.pat(["atmp"]); }],
    ["retraite complémentaire . employeur", "Agirc-Arrco (employeur)", function (r) { return r.pat(["arrco-t1", "arrco-t2"]); }],
    ["retraite complémentaire . salarié", "Agirc-Arrco (salarié)", function (r) { return r.sal(["arrco-t1", "arrco-t2"]); }],
    ["CEG . employeur", "CEG (employeur)", function (r) { return r.pat(["ceg-t1", "ceg-t2"]); }],
    ["CEG . salarié", "CEG (salarié)", function (r) { return r.sal(["ceg-t1", "ceg-t2"]); }]
  ];
  function controlerUrssaf(params, fetchImpl, salaires) {
    var liste = salaires || [1867.02, 2000, 3000, 4500], lignes = [], ecarts = 0;
    var suite = liste.reduce(function (chaine, b) {
      return chaine.then(function () {
        var moteur = calculer(params, { tauxHoraire: b / params.heuresMois, heuresSemaine: 35 }, {}), par = {};
        moteur.cotisations.forEach(function (c) { par[c.id] = c; });
        var r = { pat: function (ids) { return ids.reduce(function (t, k) { return t + (par[k] ? par[k].montantPat : 0); }, 0); }, sal: function (ids) { return ids.reduce(function (t, k) { return t + (par[k] ? par[k].montantSal : 0); }, 0); } };
        var corps = JSON.stringify({ situation: { "salarié . contrat . salaire brut": b + " €/mois", "entreprise . catégorie juridique": "'SAS'" }, expressions: CTRL_LIGNES.map(function (l) { return CTRL_PREF + l[0]; }) });
        return fetchImpl("https://mon-entreprise.urssaf.fr/api/v1/evaluate", { method: "POST", headers: { "Content-Type": "application/json" }, body: corps })
          .then(function (rep) { if (!rep.ok) { throw new Error("réponse " + rep.status); } return rep.json(); })
          .then(function (d) {
            CTRL_LIGNES.forEach(function (l, k) {
              var off = d.evaluate[k] && d.evaluate[k].nodeValue;
              if (typeof off !== "number") { return; }
              var mien = r2(l[2](r)), ecart = r2(Math.abs(off - mien)), ok = ecart <= 0.1;
              if (!ok) { ecarts++; }
              lignes.push({ salaire: b, libelle: l[1], pelyo: mien, urssaf: r2(off), ecart: ecart, ok: ok });
            });
          });
      });
    }, Promise.resolve());
    return suite.then(function () { return { lignes: lignes, ecarts: ecarts, date: new Date().toISOString().slice(0, 10) }; });
  }

  var API = {
    PARAMS_DEFAUT: PARAMS_DEFAUT, SRC_URSSAF: SRC_URSSAF, fusionner: fusionner, calculer: calculer, coefficientRgdu: coefficientRgdu,
    heuresMensuelles: heuresMensuelles, heuresSupPlanning: heuresSupPlanning, semainesPlanning: semainesPlanning, semainesConnues: semainesConnues,
    lundiDe: lundiDe, controlerUrssaf: controlerUrssaf, euros: euros, pourcent: pourcent, r2: r2
  };
  racine.PelyoPaie = API;
  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
}(typeof window !== "undefined" ? window : this));
