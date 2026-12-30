/* =============================================================================
   PELYO BUREAU — logique des apps Cuisine, Livraison, Équipe, Finance et
   Téléphone IA (15 déc. 2026). ES5 strict, sans DOM, testable avec Node.
   Fonctions pures : charge des postes, délai annoncé, zones de livraison,
   planning (durées, alertes de temps de travail), droits par rôle, TVA,
   chiffre d'affaires, comparaison de semaines, journal « qui a fait quoi »,
   données de démonstration (carte, livreurs, équipe, planning, appels).
   Rien ici n'est branché à la base : tout est de la démonstration, et le
   logiciel l'affiche comme telle. Expose window.PelyoBureauService.
   ========================================================================== */
(function (racine) {
  "use strict";
  var L = racine.PelyoBureauLogique || (typeof require !== "undefined" ? require("./bureau-logique.js") : null);
  var D = racine.PelyoBureauDonnees || (typeof require !== "undefined" ? require("./bureau-donnees.js") : null);

  function deux(n) { return (n < 10 ? "0" : "") + n; }
  function arrondi(n) { return Math.round(n); }

  /* ---------------------------------------------------------------------
     1. Cuisine : postes, charge, rythme, délai annoncé
     ------------------------------------------------------------------- */
  var POSTES = [
    { id: "plancha", libelle: "Plancha", capacite: 12 },
    { id: "friteuse", libelle: "Friteuse", capacite: 8 },
    { id: "assemblage", libelle: "Assemblage", capacite: 10 },
    { id: "froid", libelle: "Froid et boissons", capacite: 15 }
  ];
  var CARTE_META = {
    "Tacos M": ["Tacos", "plancha"], "Tacos L": ["Tacos", "plancha"], "Tacos XL": ["Tacos", "plancha"],
    "Burger Comptoir": ["Burgers", "assemblage"], "Cheese burger": ["Burgers", "assemblage"],
    "Kebab galette": ["Kebab", "plancha"], "Assiette kebab": ["Kebab", "plancha"],
    "Frites": ["Accompagnements", "friteuse"], "Coca 33 cl": ["Boissons", "froid"], "Eau 50 cl": ["Boissons", "froid"],
    "Tiramisu": ["Desserts", "froid"], "Menu enfant": ["Menus", "assemblage"]
  };
  var RYTHMES = [
    { id: "normal", libelle: "Normal", ajout: 0, aide: "Le délai de base du restaurant." },
    { id: "rush", libelle: "Rush", ajout: 8, aide: "Quelques minutes de plus annoncées aux clients." },
    { id: "charge", libelle: "Très chargé", ajout: 18, aide: "On ralentit les arrivées : le délai annoncé grimpe nettement." }
  ];

  function posteDe(nom) { return CARTE_META[nom] ? CARTE_META[nom][1] : "assemblage"; }
  function poste(id) { var i; for (i = 0; i < POSTES.length; i++) { if (POSTES[i].id === id) { return POSTES[i]; } } return null; }
  function rythme(id) { var i; for (i = 0; i < RYTHMES.length; i++) { if (RYTHMES[i].id === id) { return RYTHMES[i]; } } return RYTHMES[0]; }

  function etatCharge(pct) { return pct >= 1 ? "sature" : pct >= 0.6 ? "charge" : "fluide"; }
  /* Unités (quantités de plats) en préparation par poste. carte : plats avec { nom, poste }. */
  function chargePostes(commandes, carte) {
    var idx = {};
    (carte || []).forEach(function (p) { idx[p.nom] = p.poste; });
    var r = {};
    POSTES.forEach(function (p) { r[p.id] = { id: p.id, libelle: p.libelle, capacite: p.capacite, charge: 0, commandes: 0, _vues: {} }; });
    (commandes || []).forEach(function (c) {
      if (c.statut !== "preparer" && c.statut !== "encours") { return; }
      (c.lignes || []).forEach(function (l) {
        var pid = idx[l.nom] || posteDe(l.nom);
        if (!r[pid]) { pid = "assemblage"; }
        r[pid].charge += Number(l.qte) || 0;
        r[pid]._vues[c.id] = true;
      });
    });
    return POSTES.map(function (p) {
      var x = r[p.id];
      x.commandes = Object.keys(x._vues).length;
      delete x._vues;
      x.pct = Math.min(1, x.charge / x.capacite);
      x.etat = etatCharge(x.charge / x.capacite);
      return x;
    });
  }
  /* Délai annoncé = délai de base + rythme + 1 minute par 6 unités en cuisine (plafonné à 90). */
  function delaiAnnonce(base, rythmeId, chargeTotale) {
    var ry = rythme(rythmeId), charge = Math.floor(Math.max(0, chargeTotale || 0) / 6);
    var b = Math.max(0, Number(base) || 0);
    return { minutes: Math.min(90, b + ry.ajout + charge), base: b, rythme: ry.ajout, charge: charge };
  }
  function ruptures(carte) { return (carte || []).filter(function (p) { return p.dispo === false; }); }

  /* ---------------------------------------------------------------------
     2. Livraison : adresses de démonstration, zones, frais, tournées
     ------------------------------------------------------------------- */
  var RUES = ["rue Garibaldi", "avenue Jean Jaurès", "rue de Marseille", "rue Béchevelin", "cours Gambetta", "rue Pasteur", "rue de Gerland", "avenue Berthelot", "rue Challemel-Lacour", "rue Saint-Michel"];
  var ZONES_DEFAUT = [
    { id: "z1", nom: "Zone 1", max: 2, frais: 150, minimum: 1200, delai: 0 },
    { id: "z2", nom: "Zone 2", max: 4, frais: 250, minimum: 1500, delai: 5 },
    { id: "z3", nom: "Zone 3", max: 6, frais: 400, minimum: 1800, delai: 10 }
  ];
  /* Distance et adresse déterministes à partir du numéro de commande (démonstration). */
  function destination(c) {
    var n = Number(c.num) || 0;
    var distance = Math.round((0.6 + ((n * 37) % 52) / 10) * 10) / 10;
    var angle = ((n * 53) % 360) * Math.PI / 180;
    var rayon = Math.min(1, distance / 6);
    return {
      adresse: (3 + ((n * 7) % 60)) + " " + RUES[n % RUES.length] + ", 6900" + (7 + (n % 3)) + " Lyon",
      distance: distance,
      x: Math.round((50 + Math.cos(angle) * rayon * 44) * 10) / 10,
      y: Math.round((50 + Math.sin(angle) * rayon * 44) * 10) / 10
    };
  }
  function zoneDe(distance, zones) {
    var z = (zones && zones.length ? zones : ZONES_DEFAUT).slice().sort(function (a, b) { return a.max - b.max; }), i;
    for (i = 0; i < z.length; i++) { if (distance <= z[i].max) { return z[i]; } }
    return null;
  }
  function validerZones(zones) {
    var erreurs = [], prec = 0;
    (zones || []).slice().sort(function (a, b) { return a.max - b.max; }).forEach(function (z) {
      if (!(z.max > prec)) { erreurs.push(z.nom + " : la distance doit être plus grande que la zone précédente."); }
      if (z.max > 30) { erreurs.push(z.nom + " : 30 km maximum."); }
      if (z.frais < 0 || z.frais > 3000) { erreurs.push(z.nom + " : frais entre 0 et 30 €."); }
      if (z.minimum < 0 || z.minimum > 20000) { erreurs.push(z.nom + " : minimum de commande entre 0 et 200 €."); }
      prec = z.max;
    });
    return erreurs;
  }
  /* Une livraison à nous est à livrer tant que la commande n'est pas « Livrée ». Celles des plateformes sont livrées par leurs coursiers (voir aRecuperer). */
  function aLivrer(commandes) { return (commandes || []).filter(function (c) { return c.mode === "Livraison" && c.statut !== "livree" && !estPlateforme(c); }); }
  function statutLivreur(livreur, commandes) {
    if (livreur.pause) { return "pause"; }
    var n = aLivrer(commandes).filter(function (c) { return c.livreurId === livreur.id; }).length;
    return n ? "tournee" : "dispo";
  }
  /* Livreur disponible le moins chargé (pas en pause). */
  function livreurLibre(livreurs, commandes) {
    var best = null, bestN = 1e9;
    (livreurs || []).forEach(function (l) {
      if (l.pause) { return; }
      var n = aLivrer(commandes).filter(function (c) { return c.livreurId === l.id; }).length;
      if (n < bestN) { best = l; bestN = n; }
    });
    return best;
  }
  /* Délai de livraison annoncé pour une commande : base + rythme cuisine + zone + tournée (4 min par livraison déjà en file). */
  function delaiLivraison(base, rythmeId, chargeTotale, zone, enFile) {
    var d = delaiAnnonce(base, rythmeId, chargeTotale);
    var z = zone ? zone.delai : 0, f = Math.max(0, enFile || 0) * 4;
    return { minutes: Math.min(120, d.minutes + z + f), cuisine: d.minutes, zone: z, tournee: f };
  }
  /* Passage du plan schématique (0 à 100, 6 km = 44 unités) à de vraies coordonnées autour du restaurant (Lyon 7e, démonstration). */
  var GEO_RESTO = { lat: 45.7482, lng: 4.8420 };
  function versGeo(x, y, origine) {
    var o = origine || GEO_RESTO, kmParUnite = 6 / 44;
    var dx = (x - 50) * kmParUnite, dy = (y - 50) * kmParUnite;
    return { lat: Math.round((o.lat - dy / 110.574) * 1e6) / 1e6, lng: Math.round((o.lng + dx / (111.32 * Math.cos(o.lat * Math.PI / 180))) * 1e6) / 1e6 };
  }
  /* Heure de mise en ligne (minutes depuis minuit) : démonstration déterministe, jamais avant 17 h 30 ni dans le futur. */
  function miseEnLigne(indice, maintenantMin) {
    var m = Math.max(17 * 60 + 30, maintenantMin - (95 + indice * 52));
    return Math.min(m, Math.max(0, maintenantMin - 5));
  }
  function minuteLivraison(c) {
    var h = c.historique || [], i, t;
    for (i = 0; i < h.length; i++) { if (/→ Livrée/.test(h[i].texte || "")) { t = new Date(h[i].t); return t.getHours() * 60 + t.getMinutes(); } }
    return c.promise;
  }
  function trajetMinutes(c) { return Math.max(4, Math.round(destination(c).distance * 4) + 3); }
  /* Livraisons faites ce soir par un livreur, la plus récente d'abord. */
  function livreesDe(livreur, commandes) {
    return (commandes || []).filter(function (c) { return c.mode === "Livraison" && c.statut === "livree" && c.livreurId === livreur.id && !estPlateforme(c); })
      .map(function (c) { return { commande: c, minute: minuteLivraison(c), distance: destination(c).distance }; })
      .sort(function (a, b) { return b.minute - a.minute; });
  }
  /* Tâches à venir, dans l'ordre du temps : récupérer au restaurant, puis livrer. Une commande pas encore prête se récupère
     dix minutes avant l'heure promise moins le trajet ; une commande prête, tout de suite. 3 minutes de pause entre deux courses. */
  function tachesLivreur(livreur, commandes, maintenantMin) {
    var mes = aLivrer(commandes).filter(function (c) { return c.livreurId === livreur.id; }).sort(function (a, b) { return a.promise - b.promise; });
    var curseur = maintenantMin, taches = [];
    mes.forEach(function (c) {
      var dur = trajetMinutes(c), d = destination(c);
      var pret = c.statut === "prete" ? maintenantMin : Math.max(maintenantMin, c.promise - dur - 5);
      var retrait = Math.max(curseur, pret), livraison = retrait + dur;
      taches.push({ type: "retrait", minute: retrait, commande: c, attente: c.statut !== "prete", texte: "Récupérer la commande " + c.num + " au restaurant" + (c.statut === "prete" ? " (prête)" : " (en préparation)") });
      taches.push({ type: "livraison", minute: livraison, commande: c, retard: livraison > c.promise, texte: "Livrer la commande " + c.num + " · " + d.adresse + " · avant " + L.heure(c.promise) });
      curseur = livraison + 3;
    });
    return taches.sort(function (a, b) { return a.minute - b.minute || (a.type === "retrait" ? -1 : 1); });
  }
  /* Plus grand retard prévu (en minutes) parmi les livraisons à venir d'un livreur ; 0 si aucun. */
  function retardMinutes(taches) {
    return (taches || []).reduce(function (m, t) { return t.type === "livraison" && t.retard ? Math.max(m, Math.round(t.minute - t.commande.promise)) : m; }, 0);
  }
  /* Position « en direct » simulée : au restaurant tant que la commande n'est pas récupérée, puis en route vers la destination. */
  function positionDirecte(livreur, indice, commandes, maintenantMin) {
    var ang = (indice * 120 + 30) * Math.PI / 180;
    var dep = { x: Math.round((50 + Math.cos(ang) * 8) * 10) / 10, y: Math.round((50 + Math.sin(ang) * 8) * 10) / 10 };
    if (livreur.pause) { return { x: dep.x, y: dep.y, etat: "pause" }; }
    /* La course en cours est la commande la plus urgente : le livreur part dès qu'elle est prête, à l'heure prévue de départ (promesse − trajet − 5 min). */
    var mes = aLivrer(commandes).filter(function (c) { return c.livreurId === livreur.id; }).sort(function (a, b) { return a.promise - b.promise; });
    if (mes.length) {
      var c = mes[0], d = destination(c), dur = trajetMinutes(c), depart = c.promise - dur - 5;
      var f = c.statut === "prete" ? Math.max(0, Math.min(1, (maintenantMin - depart) / dur)) : 0;
      return { x: Math.round((dep.x + (d.x - dep.x) * f) * 10) / 10, y: Math.round((dep.y + (d.y - dep.y) * f) * 10) / 10, etat: f >= 1 ? "surplace" : f > 0 ? "route" : "attente" };
    }
    return { x: dep.x, y: dep.y, etat: "libre" };
  }

  /* ---------------------------------------------------------------------
     3. Équipe : rôles, droits, planning
     ------------------------------------------------------------------- */
  var ROLES = [
    { id: "patron", libelle: "Patron" }, { id: "gerant", libelle: "Gérant" }, { id: "cuisine", libelle: "Cuisine" },
    { id: "caisse", libelle: "Caisse" }, { id: "livreur", libelle: "Livreur" }, { id: "comptable", libelle: "Comptable" }
  ];
  var APPS_DROITS = ["accueil", "commandes", "cuisine", "clients", "livraison", "stock", "equipe", "finance", "telephone", "marketing", "bibliotheque", "reglages"];
  var DROITS_DEFAUT = {
    patron: APPS_DROITS.slice(),
    gerant: ["accueil", "commandes", "cuisine", "clients", "livraison", "stock", "equipe", "finance", "telephone", "marketing", "bibliotheque"],
    cuisine: ["accueil", "commandes", "cuisine", "stock"],
    caisse: ["accueil", "commandes", "clients"],
    livreur: ["livraison"],
    comptable: ["finance"]
  };
  function role(id) { var i; for (i = 0; i < ROLES.length; i++) { if (ROLES[i].id === id) { return ROLES[i]; } } return null; }
  /* Le patron garde toujours Réglages et Équipe : impossible de se verrouiller dehors. */
  function normaliserDroits(d) {
    var r = {};
    ROLES.forEach(function (ro) {
      var liste = d && Array.isArray(d[ro.id]) ? d[ro.id].filter(function (a) { return APPS_DROITS.indexOf(a) >= 0; }) : DROITS_DEFAUT[ro.id].slice();
      if (ro.id === "patron") { liste = APPS_DROITS.slice(); }
      r[ro.id] = liste;
    });
    return r;
  }
  function peut(droits, roleId, appId) { var d = normaliserDroits(droits); return !!(d[roleId] && d[roleId].indexOf(appId) >= 0); }

  /* Planning : un créneau { membre, jour:"AAAA-MM-JJ", debut:"HH:MM", fin:"HH:MM" }. Un créneau finissant après minuit n'est pas géré (fin > début). */
  function lireCreneau(debut, fin) {
    var a = L.lireHeure(debut), b = L.lireHeure(fin);
    if (a == null || b == null) { return { ok: false, raison: "Indiquez deux heures valides, par exemple 11:00 et 15:00." }; }
    if (b <= a) { return { ok: false, raison: "La fin doit être après le début (un service de nuit se coupe en deux jours)." }; }
    if (b - a > 12 * 60) { return { ok: false, raison: "Un créneau ne dépasse pas 12 heures." }; }
    return { ok: true, debut: a, fin: b, minutes: b - a };
  }
  function dureeCreneau(c) { var r = lireCreneau(c.debut, c.fin); return r.ok ? r.minutes : 0; }
  function heuresTexte(minutes) { var h = Math.floor(minutes / 60), m = minutes % 60; return h + " h" + (m ? " " + deux(m) : ""); }
  /* Alertes de temps de travail (repères du Code du travail : 10 h par jour, 48 h par semaine). Information, pas un conseil juridique. */
  function alertesPlanning(creneaux) {
    var parMembre = {}, alertes = [];
    (creneaux || []).forEach(function (c) {
      var m = parMembre[c.membre] || (parMembre[c.membre] = { total: 0, jours: {} });
      var d = dureeCreneau(c);
      m.total += d; m.jours[c.jour] = (m.jours[c.jour] || 0) + d;
    });
    Object.keys(parMembre).forEach(function (id) {
      var m = parMembre[id];
      if (m.total > 35 * 60 && m.total <= 48 * 60) { alertes.push({ membre: id, type: "heures-sup", texte: "plus de 35 h dans la semaine (" + heuresTexte(m.total) + ") : heures supplémentaires" }); }
      if (m.total > 48 * 60) { alertes.push({ membre: id, type: "semaine", texte: "plus de 48 h dans la semaine (" + heuresTexte(m.total) + ")" }); }
      Object.keys(m.jours).forEach(function (j) { if (m.jours[j] > 10 * 60) { alertes.push({ membre: id, type: "jour", jour: j, texte: "plus de 10 h le " + j + " (" + heuresTexte(m.jours[j]) + ")" }); } });
    });
    return alertes;
  }
  function totalSemaine(creneaux, membreId) {
    return (creneaux || []).filter(function (c) { return c.membre === membreId; }).reduce(function (t, c) { return t + dureeCreneau(c); }, 0);
  }
  /* Lundi de la semaine (AAAA-MM-JJ), décalé de n semaines. */
  function iso(d) { return d.getFullYear() + "-" + deux(d.getMonth() + 1) + "-" + deux(d.getDate()); }
  function lundi(date, decalage) {
    var d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
    var j = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - j + 7 * (decalage || 0));
    return iso(d);
  }
  function joursSemaine(lundiIso) {
    var p = lundiIso.split("-"), r = [], i, d;
    for (i = 0; i < 7; i++) { d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + i, 12); r.push(iso(d)); }
    return r;
  }
  var NOMS_JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  function jourTexte(isoJour, court) {
    var p = isoJour.split("-"), d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12);
    var nom = NOMS_JOURS[(d.getDay() + 6) % 7];
    return (court ? nom.slice(0, 3) + "." : nom) + " " + d.getDate() + (court ? "" : " " + MOIS[d.getMonth()]);
  }

  /* Journal « qui a fait quoi » : toutes les lignes d'historique, la plus récente d'abord. */
  function journal(collections) {
    var r = [];
    Object.keys(collections).forEach(function (col) {
      (collections[col] || []).forEach(function (o) {
        (o.historique || []).forEach(function (h) {
          r.push({ t: h.t, texte: h.texte, auteur: h.auteur || "Pelyo", col: col, id: o.id, objet: o.num ? "Commande " + o.num : (o.nom || o.id) });
        });
      });
    });
    r.sort(function (a, b) { return b.t - a.t; });
    return r;
  }

  /* ---------------------------------------------------------------------
     4. Finance : TVA, chiffre d'affaires, comparaison, export
     ------------------------------------------------------------------- */
  function lireTaux(texte) {
    var brut = String(texte == null ? "10" : texte).replace(",", ".").replace(/[^0-9.]/g, "");
    var n = brut === "" ? NaN : Number(brut);
    return isNaN(n) || n < 0 || n > 30 ? 10 : n;
  }
  /* TTC en centimes → { ht, tva } (la TVA est arrondie, le HT est le reste : HT + TVA = TTC exactement). */
  function ventiler(ttc, taux) {
    var t = arrondi(ttc * taux / (100 + taux));
    return { ttc: ttc, tva: t, ht: ttc - t };
  }
  function totalCommande(c) { return L.totalLignes(c.lignes); }
  function chiffreAffaires(commandes) { return (commandes || []).reduce(function (t, c) { return t + totalCommande(c); }, 0); }
  function parCanal(commandes) {
    var m = {};
    (commandes || []).forEach(function (c) {
      var x = m[c.canal] || (m[c.canal] = { canal: c.canal, ca: 0, commandes: 0 });
      x.ca += totalCommande(c); x.commandes++;
    });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.ca - a.ca; });
  }
  function parProduit(commandes) {
    var m = {};
    (commandes || []).forEach(function (c) {
      (c.lignes || []).forEach(function (l) {
        var x = m[l.nom] || (m[l.nom] = { produit: l.nom, quantite: 0, ca: 0 });
        x.quantite += Number(l.qte) || 0; x.ca += (Number(l.qte) || 0) * (Number(l.prix) || 0);
      });
    });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.ca - a.ca; });
  }
  /* Chiffre d'affaires historique de démonstration pour un jour passé (déterministe, plus fort le week-end). */
  function caDemo(isoJour) {
    var p = isoJour.split("-"), d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12);
    var r = D.hasard(Number(p[0]) * 10000 + Number(p[1]) * 100 + Number(p[2]));
    var dow = (d.getDay() + 6) % 7;
    var base = [78000, 82000, 86000, 91000, 134000, 158000, 121000][dow];
    var ca = Math.round(base * (0.88 + r() * 0.24) / 10) * 10;
    var panier = 1180 + Math.floor(r() * 220);
    return { jour: isoJour, ca: ca, commandes: Math.round(ca / panier) };
  }
  /* Série des n derniers jours se terminant à « aujourd'hui » : le jour courant vient des vraies commandes de démonstration. */
  function serieJours(n, aujourdhuiIso, commandesDuJour) {
    var p = aujourdhuiIso.split("-"), r = [], i, d, j;
    for (i = n - 1; i >= 0; i--) {
      d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]) - i, 12); j = iso(d);
      if (i === 0) { r.push({ jour: j, ca: chiffreAffaires(commandesDuJour), commandes: (commandesDuJour || []).length, aujourdhui: true }); }
      else { r.push(caDemo(j)); }
    }
    return r;
  }
  function sommeSerie(serie) { return serie.reduce(function (t, x) { return t + x.ca; }, 0); }
  /* Semaine en cours (lundi → aujourd'hui) contre le même nombre de jours la semaine d'avant. */
  function comparerSemaines(aujourdhuiIso, commandesDuJour) {
    var p = aujourdhuiIso.split("-"), d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12);
    var nb = (d.getDay() + 6) % 7 + 1;
    var serie = serieJours(nb + 7, aujourdhuiIso, commandesDuJour);
    var avant = serie.slice(0, nb); /* les mêmes jours de la semaine d'avant : lundi → même jour, 7 jours plus tôt */
    var cette = serie.slice(serie.length - nb);
    var a = sommeSerie(cette), b = sommeSerie(avant);
    return { jours: nb, cette: a, precedente: b, ecart: a - b, pct: b ? Math.round((a - b) / b * 1000) / 10 : null };
  }
  function exportComptable(serie, taux) {
    var cols = [
      { libelle: "Date", valeur: function (x) { return x.jour; } },
      { libelle: "Commandes", valeur: function (x) { return x.commandes; } },
      { libelle: "CA HT (€)", valeur: function (x) { return (ventiler(x.ca, taux).ht / 100).toFixed(2).replace(".", ","); } },
      { libelle: "TVA " + String(taux).replace(".", ",") + " % (€)", valeur: function (x) { return (ventiler(x.ca, taux).tva / 100).toFixed(2).replace(".", ","); } },
      { libelle: "CA TTC (€)", valeur: function (x) { return (x.ca / 100).toFixed(2).replace(".", ","); } }
    ];
    return L.csvExporter(serie, cols);
  }

  /* ---------------------------------------------------------------------
     5. Téléphone IA : heures, transcription, statistiques
     ------------------------------------------------------------------- */
  var HEURES_DEFAUT = [
    { jour: "Lundi", ouvert: true, debut: "11:00", fin: "22:00" }, { jour: "Mardi", ouvert: true, debut: "11:00", fin: "22:00" },
    { jour: "Mercredi", ouvert: true, debut: "11:00", fin: "22:00" }, { jour: "Jeudi", ouvert: true, debut: "11:00", fin: "22:00" },
    { jour: "Vendredi", ouvert: true, debut: "11:00", fin: "23:00" }, { jour: "Samedi", ouvert: true, debut: "11:00", fin: "23:00" },
    { jour: "Dimanche", ouvert: false, debut: "", fin: "" }
  ];
  var ANNONCE_DEFAUT = "Bonjour, vous êtes bien au Snack Le Comptoir. Je suis l'assistant du restaurant : je prends votre commande et je vous donne le délai. Que souhaitez-vous ?";
  var CONSIGNES_DEFAUT = "Toujours annoncer le délai affiché par la cuisine.\nDemander le prénom et le numéro pour rappeler.\nEn fin d'appel : demander le nom de famille et les allergies, récapituler la conversation, puis envoyer la fiche du client (nom, prénom, allergènes, historique de commandes) à Pelyo.\nEn cas d'allergie, noter l'allergie sur la commande et prévenir le gérant.\nNe jamais promettre un remboursement : proposer un rappel du gérant.";
  var VOIX = [{ id: "lea", libelle: "Léa — chaleureuse" }, { id: "hugo", libelle: "Hugo — posé" }, { id: "nora", libelle: "Nora — dynamique" }];
  var ISSUES = [
    { id: "commande", libelle: "Commande prise", pastille: "prete" },
    { id: "info", libelle: "Renseignement", pastille: "neutre" },
    { id: "transfert", libelle: "Passé au gérant", pastille: "encours" },
    { id: "perdu", libelle: "Raccroché, à rappeler", pastille: "retard" }
  ];
  function issue(id) { var i; for (i = 0; i < ISSUES.length; i++) { if (ISSUES[i].id === id) { return ISSUES[i]; } } return ISSUES[1]; }
  function dureeTexte(s) { s = Math.round(s || 0); return Math.floor(s / 60) + " min " + deux(s % 60) + " s"; }
  function statsAppels(appels) {
    var n = appels.length, prises = appels.filter(function (a) { return a.issue === "commande"; }).length;
    var duree = n ? Math.round(appels.reduce(function (t, a) { return t + (a.duree || 0); }, 0) / n) : 0;
    return { appels: n, commandes: prises, taux: n ? Math.round(prises / n * 100) : 0, dureeMoyenne: duree, arappeler: appels.filter(function (a) { return a.issue === "perdu" && !a.rappele; }).length };
  }
  /* Encaissements : ce qui a été réglé, par moyen de paiement (saisi à la main depuis la fiche d'une commande), et ce qui reste à encaisser. */
  var MODES_PAIEMENT = { carte: "Carte", especes: "Espèces", ticket: "Ticket restaurant" };
  function parModePaiement(commandes) {
    var m = {}, reste = 0, restant = 0;
    (commandes || []).forEach(function (c) {
      if (c.reglement && c.reglement.mode) {
        var x = m[c.reglement.mode] || (m[c.reglement.mode] = { mode: c.reglement.mode, libelle: MODES_PAIEMENT[c.reglement.mode] || c.reglement.mode, montant: 0, commandes: 0 });
        x.montant += Number(c.reglement.montant) || 0; x.commandes++;
      } else { reste += totalCommande(c); restant++; }
    });
    return { modes: Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.montant - a.montant; }), reste: reste, restant: restant };
  }
  /* Ce que l'IA téléphone apporte : appels, commandes prises, taux de transformation et chiffre d'affaires de ces commandes. */
  function apportIA(appels, commandes) {
    var a = statsAppels(appels || []), mes = (commandes || []).filter(function (c) { return c.canal === "Téléphone IA"; });
    return { appels: a.appels, prises: a.commandes, taux: a.taux, ca: chiffreAffaires(mes), commandes: mes.length, arappeler: a.arappeler };
  }
  /* Catalogue des chiffres possibles : sert à choisir, avec le patron, ceux qui comptent. statut : dispo (calculé avec les commandes du logiciel),
     saisie (demande une donnée à renseigner : coûts, taux horaires…), caisse, ia, etude. */
  var STATS_STATUTS = { dispo: "Disponible", saisie: "À renseigner", caisse: "Avec la caisse", ia: "Avec l'IA", etude: "À étudier" };
  var STATS_CATALOGUE = [
    { groupe: "Commandes du logiciel", id: "ca-jour", nom: "Chiffre d'affaires du jour et de la période", utile: "Savoir si la journée est bonne, sans attendre la compta.", statut: "dispo" },
    { groupe: "Commandes du logiciel", id: "panier", nom: "Panier moyen", utile: "Mesurer l'effet d'un menu ou d'une suggestion.", statut: "dispo" },
    { groupe: "Commandes du logiciel", id: "pic", nom: "Heures de pointe (commandes par demi-heure)", utile: "Caler le personnel et la préparation sur le vrai rush.", statut: "dispo" },
    { groupe: "Commandes du logiciel", id: "produits", nom: "Produits les plus vendus", utile: "Garder les plats qui tournent, repenser les autres.", statut: "dispo" },
    { groupe: "Commandes du logiciel", id: "canaux", nom: "Chiffre d'affaires par canal", utile: "Voir ce que rapportent le comptoir, le téléphone, les plateformes.", statut: "dispo" },
    { groupe: "Commandes du logiciel", id: "fideles", nom: "Nouveaux clients et clients fidèles", utile: "Savoir si la clientèle se renouvelle ou s'use.", statut: "dispo" },
    { groupe: "Commandes du logiciel", id: "retards", nom: "Commandes en retard et temps de préparation", utile: "Repérer les soirs où la cuisine déborde.", statut: "dispo" },
    { groupe: "Caisse", id: "modes", nom: "Encaissements par moyen de paiement", utile: "Carte, espèces, tickets restaurant : préparer les remises en banque.", statut: "dispo" },
    { groupe: "Caisse", id: "cloture", nom: "Clôture de caisse et écart", utile: "Voir tout de suite un écart entre le théorique et le tiroir.", statut: "caisse" },
    { groupe: "Caisse", id: "remises", nom: "Remises, offerts et annulations", utile: "Repérer les pertes silencieuses.", statut: "caisse" },
    { groupe: "Caisse", id: "pourboires", nom: "Pourboires", utile: "Les suivre et les répartir sans erreur.", statut: "caisse" },
    { groupe: "Caisse", id: "tva-reelle", nom: "TVA par taux réel (sur place, emporter, alcool)", utile: "Un export comptable juste, sans retraitement.", statut: "caisse" },
    { groupe: "Caisse", id: "serveur", nom: "Chiffre d'affaires par serveur ou par poste", utile: "Reconnaître les meilleurs, former les autres.", statut: "caisse" },
    { groupe: "Caisse", id: "remboursements", nom: "Remboursements", utile: "Garder une trace propre de chaque geste commercial.", statut: "caisse" },
    { groupe: "Téléphone IA", id: "ia-appels", nom: "Appels reçus, pris, perdus", utile: "Voir ce que l'IA absorbe à votre place.", statut: "ia" },
    { groupe: "Téléphone IA", id: "ia-taux", nom: "Part des appels qui deviennent une commande", utile: "Mesurer la valeur réelle de l'assistant.", statut: "ia" },
    { groupe: "Téléphone IA", id: "ia-ca", nom: "Chiffre d'affaires apporté par l'IA", utile: "Justifier l'abonnement avec un vrai chiffre.", statut: "ia" },
    { groupe: "Téléphone IA", id: "ia-pics", nom: "Heures de pic des appels", utile: "Savoir quand les clients appellent le plus.", statut: "ia" },
    { groupe: "Téléphone IA", id: "ia-questions", nom: "Questions fréquentes des clients", utile: "Compléter la carte, les horaires, les allergènes.", statut: "ia" },
    { groupe: "Téléphone IA", id: "ia-perdus", nom: "Appels manqués à rappeler et chiffre d'affaires perdu estimé", utile: "Ne plus laisser filer une commande.", statut: "ia" },
    { groupe: "Plateformes", id: "pf-net", nom: "Commissions payées et net par plateforme", utile: "Voir ce que la livraison coûte vraiment.", statut: "dispo" },
    { groupe: "Plateformes", id: "pf-attente", nom: "Temps d'attente des coursiers", utile: "Repérer les plateformes qui bloquent la sortie.", statut: "etude" },
    { groupe: "Stock et carte", id: "marge", nom: "Marge brute par plat", utile: "Savoir quels plats rapportent vraiment.", statut: "saisie" },
    { groupe: "Stock et carte", id: "matiere", nom: "Coût matière et pertes", utile: "Garder le coût matière sous le seuil visé.", statut: "saisie" },
    { groupe: "Stock et carte", id: "ruptures", nom: "Ruptures et manque à gagner", utile: "Chiffrer ce que coûte un stock vide.", statut: "etude" },
    { groupe: "Équipe", id: "masse", nom: "Masse salariale rapportée au chiffre d'affaires", utile: "Le chiffre que surveillent tous les restaurateurs.", statut: "saisie" },
    { groupe: "Équipe", id: "ca-heure", nom: "Chiffre d'affaires par heure travaillée", utile: "Ajuster le planning à l'activité.", statut: "saisie" },
    { groupe: "Équipe", id: "heures-sup", nom: "Heures supplémentaires prévues", utile: "Les voir venir avant la fin de la semaine.", statut: "dispo" },
    { groupe: "Livraison", id: "delai", nom: "Délai moyen de livraison et retards", utile: "Tenir la promesse faite au client.", statut: "dispo" },
    { groupe: "Livraison", id: "cout-liv", nom: "Coût réel d'une livraison", utile: "Savoir à partir de quel panier livrer devient rentable.", statut: "saisie" },
    { groupe: "Comptable", id: "tva", nom: "TVA collectée", utile: "Préparer la déclaration.", statut: "dispo" },
    { groupe: "Comptable", id: "banque", nom: "Rapprochement avec la banque", utile: "Vérifier que ce qui est vendu est bien encaissé.", statut: "etude" }
  ];
  function transcription(c, annonce) {
    var lignes = (c.lignes || []).map(function (l) { return l.qte + " " + l.nom.toLowerCase(); }).join(", ");
    var nom = c.clientNom && c.clientNom !== "Client de passage" ? c.clientNom.split(" ")[0] : "";
    var delai = Math.max(5, c.promise - c.heure);
    var t = [
      { qui: "ia", texte: annonce },
      { qui: "client", texte: "Bonjour, je voudrais commander " + lignes + "." },
      { qui: "ia", texte: "C'est noté : " + lignes + ". C'est pour " + (c.mode === "Livraison" ? "une livraison" : "emporter") + " ? Et à quel prénom ?" },
      { qui: "client", texte: (nom || "Alex") + ", " + (c.mode === "Livraison" ? "livraison" : "à emporter") + "." }
    ];
    if (c.note) { t.push({ qui: "client", texte: c.note + "." }, { qui: "ia", texte: "Je note : " + c.note.toLowerCase() + "." }); }
    var parts = c.clientNom && c.clientNom !== "Client de passage" ? c.clientNom.split(" ") : [];
    var famille = parts.length > 1 ? parts.slice(1).join(" ") : "";
    t.push({ qui: "ia", texte: "Avant de finir : votre nom de famille, s'il vous plaît ? Et avez-vous des allergies à signaler ?" });
    t.push({ qui: "client", texte: (famille || "Martin") + (c.note ? ". " + c.note + "." : ". Pas d'allergie.") });
    t.push({ qui: "ia", texte: "Merci " + (nom || "Alex") + ". Pour récapituler : " + lignes + ", " + (c.mode === "Livraison" ? "en livraison" : "à emporter") + ", prêt dans environ " + delai + " minutes, pour " + L.euros(L.totalLignes(c.lignes)) + ". Je transmets votre fiche au restaurant. Bonne soirée !" });
    return t;
  }

  /* ---------------------------------------------------------------------
     6. Données de démonstration (déterministes)
     ------------------------------------------------------------------- */
  function carteDemo() {
    return D.CARTE.map(function (p, i) {
      var m = CARTE_META[p.nom] || ["Divers", "assemblage"];
      return { id: "P-" + deux(i + 1), nom: p.nom, prix: p.prix, categorie: m[0], poste: m[1], dispo: true, historique: [{ t: Date.now() - 86400000 * 3, texte: "Plat ajouté à la carte", auteur: "Inès Morel" }] };
    });
  }
  function livreursDemo() {
    var def = [["Adrien Vidal", "Scooter", "06 21 •• •• 40"], ["Lina Benoit", "Vélo électrique", "06 33 •• •• 18"], ["Samir Haddou", "Scooter", "06 47 •• •• 72"]];
    return def.map(function (d, i) { return { id: "L-" + (i + 1), nom: d[0], vehicule: d[1], telephone: d[2], pause: false, historique: [{ t: Date.now() - 86400000, texte: "Livreur ajouté à l'équipe", auteur: "Inès Morel" }] }; });
  }
  function equipeDemo() {
    var def = [
      ["Inès Morel", "gerant", "ines.morel@exemple.fr"], ["Hayden Rouet", "patron", "patron@exemple.fr"], ["Mehdi Sellami", "cuisine", "mehdi.sellami@exemple.fr"],
      ["Chloé Navarro", "cuisine", "chloe.navarro@exemple.fr"], ["Yanis Lopes", "caisse", "yanis.lopes@exemple.fr"], ["Adrien Vidal", "livreur", "adrien.vidal@exemple.fr"],
      ["Lina Benoit", "livreur", "lina.benoit@exemple.fr"], ["Cabinet Garnier", "comptable", "compta@exemple.fr"]
    ];
    return def.map(function (d, i) { return { id: "M-" + (i + 1), nom: d[0], role: d[1], courriel: d[2], actif: true, historique: [{ t: Date.now() - 86400000 * 10, texte: "Membre ajouté à l'équipe", auteur: "Inès Morel" }] }; });
  }
  /* Planning type d'une semaine : cuisine et caisse sur les services, livreurs le soir. Le comptable et le patron n'ont pas de créneaux. */
  function planningDemo(lundiIso, equipe) {
    var jours = joursSemaine(lundiIso), r = [];
    var modele = { cuisine: [["10:30", "15:00"], ["17:30", "22:30"]], caisse: [["11:00", "15:00"], ["18:00", "22:00"]], livreur: [["18:00", "22:30"]], gerant: [["10:00", "16:00"]] };
    equipe.forEach(function (m, mi) {
      var mod = modele[m.role];
      if (!mod) { return; }
      jours.forEach(function (j, ji) {
        if ((ji + mi) % 7 === 6 || (m.role === "livreur" && ji < 3 && mi % 2 === 0)) { return; }  /* repos tournants */
        var creneau = mod[(ji + mi) % mod.length];
        r.push({ id: "C-" + m.id + "|" + j, membre: m.id, jour: j, debut: creneau[0], fin: creneau[1] });
      });
    });
    return r;
  }
  function appelsDemo(commandes, annonce, jour) {
    var r = [], n = 0;
    commandes.filter(function (c) { return c.canal === "Téléphone IA"; }).forEach(function (c) {
      n++;
      r.push({
        id: "A-" + (100 + n), jour: jour, minute: Math.max(0, c.heure - 3), duree: 70 + (c.num * 13) % 110,
        numero: "06 " + deux(10 + (c.num * 7) % 89) + " •• •• " + deux(10 + (c.num * 11) % 89), clientNom: c.clientNom,
        issue: "commande", commandeId: c.id, commandeNum: c.num,
        resume: "Commande de " + L.resumeLignes(c.lignes) + (c.mode === "Livraison" ? ", à livrer" : ", à emporter") + ".",
        transcription: transcription(c, annonce), historique: [{ t: Date.now() - (c.promise - c.heure) * 60000, texte: "Appel pris par l'assistant : commande " + c.num + " créée", auteur: "Pelyo IA" }]
      });
    });
    var ref = commandes.length ? commandes[commandes.length - 1].heure : 12 * 60;
    var extra = [
      ["info", "Demande les horaires du dimanche.", 48, "Bonjour, vous êtes ouverts dimanche ?", "Le dimanche, nous sommes fermés. Nous rouvrons lundi à 11 h."],
      ["perdu", "Appel interrompu avant la commande : à rappeler.", 21, "Bonjour, je voulais commander mais…", "Je vous écoute, que souhaitez-vous commander ?"],
      ["transfert", "Question sur une allergie aux arachides : passé au gérant.", 142, "Est-ce que la sauce contient des arachides ?", "Je préfère vous passer le gérant pour une allergie. Un instant, s'il vous plaît."],
      ["info", "Demande si le menu enfant est disponible.", 55, "Vous avez un menu enfant ?", "Oui, le menu enfant est à 7,50 €."]
    ];
    extra.forEach(function (e, i) {
      r.push({
        id: "A-" + (200 + i), jour: jour, minute: Math.max(0, ref - 8 - i * 17), duree: e[2], numero: "06 " + deux(40 + i * 9) + " •• •• " + deux(20 + i * 13), clientNom: "Appelant inconnu",
        issue: e[0], commandeId: null, commandeNum: null, resume: e[1],
        transcription: [{ qui: "ia", texte: annonce }, { qui: "client", texte: e[3] }, { qui: "ia", texte: e[4] }], historique: [{ t: Date.now() - (i + 1) * 900000, texte: "Appel pris par l'assistant : " + e[1].toLowerCase(), auteur: "Pelyo IA" }]
      });
    });
    return r.sort(function (a, b) { return b.minute - a.minute; });
  }

  /* ---------------------------------------------------------------------
     7. Plateformes (Uber Eats, Deliveroo, Just Eat) : leurs coursiers viennent chercher la commande.
     Les commissions sont des taux de démonstration ; le vrai taux se règle dans le contrat de chaque plateforme.
     ------------------------------------------------------------------- */
  var PLATEFORMES = [
    { id: "ubereats", canal: "Uber Eats", nom: "Uber Eats", commission: 25, repere: "carre" },
    { id: "deliveroo", canal: "Deliveroo", nom: "Deliveroo", commission: 27, repere: "rond" },
    { id: "justeat", canal: "Just Eat", nom: "Just Eat", commission: 22, repere: "losange" }
  ];
  var COURSIERS = ["Yanis", "Océane", "Bilal", "Sarah", "Théo", "Inès", "Kévin", "Mariam", "Hugo", "Nadia", "Lucas", "Jade"];
  function plateforme(canal) {
    var i;
    for (i = 0; i < PLATEFORMES.length; i++) { if (PLATEFORMES[i].canal === canal || PLATEFORMES[i].id === canal) { return PLATEFORMES[i]; } }
    return null;
  }
  function estPlateforme(c) { return !!(c && plateforme(c.canal)); }
  function aRecuperer(commandes) { return (commandes || []).filter(function (c) { return c.mode === "Livraison" && c.statut !== "livree" && estPlateforme(c); }); }
  /* Une plateforme est en pause tant que l'heure de reprise n'est pas passée (jusqua absent : jusqu'à réouverture manuelle). */
  function pauseActive(entree, maintenant) { return !!entree && (entree.jusqua == null || entree.jusqua > maintenant); }
  /* État du coursier de la plateforme : en route, sur place (commande prête), ou en attente (commande pas prête : retard cuisine). */
  function coursierPlateforme(c, maintenant) {
    var n = Number(c.num) || 0, p = plateforme(c.canal);
    var arrivee = Math.round(c.promise - 3 + (n % 4));
    var etat = c.statut === "livree" ? "parti" : (maintenant < arrivee ? "route" : (c.statut === "prete" ? "surplace" : "attend"));
    return { nom: COURSIERS[(n * 5 + (p ? p.id.length : 0)) % COURSIERS.length], plateforme: p, arrivee: arrivee, etat: etat, attenteMin: etat === "attend" ? Math.max(1, Math.round(maintenant - arrivee)) : 0, dans: etat === "route" ? Math.max(1, Math.round(arrivee - maintenant)) : 0 };
  }
  function statsPlateformes(commandes, pauses, maintenant) {
    return PLATEFORMES.map(function (p) {
      var mes = (commandes || []).filter(function (c) { return c.canal === p.canal; });
      var ca = chiffreAffaires(mes), com = arrondi(ca * p.commission / 100), pr = mes.filter(function (c) { return c.statut !== "livree" && c.mode === "Livraison"; });
      return { plateforme: p, commandes: mes.length, enCours: pr.length, ca: ca, commission: com, net: ca - com, pause: pauseActive(pauses && pauses[p.id], maintenant), attendent: pr.filter(function (c) { return coursierPlateforme(c, maintenant).etat === "attend"; }).length };
    });
  }

  var API = {
    POSTES: POSTES, CARTE_META: CARTE_META, RYTHMES: RYTHMES, ROLES: ROLES, APPS_DROITS: APPS_DROITS, DROITS_DEFAUT: DROITS_DEFAUT,
    PLATEFORMES: PLATEFORMES, plateforme: plateforme, estPlateforme: estPlateforme, aRecuperer: aRecuperer, pauseActive: pauseActive, coursierPlateforme: coursierPlateforme, statsPlateformes: statsPlateformes,
    ZONES_DEFAUT: ZONES_DEFAUT, HEURES_DEFAUT: HEURES_DEFAUT, ANNONCE_DEFAUT: ANNONCE_DEFAUT, CONSIGNES_DEFAUT: CONSIGNES_DEFAUT, VOIX: VOIX, ISSUES: ISSUES, NOMS_JOURS: NOMS_JOURS,
    posteDe: posteDe, poste: poste, rythme: rythme, etatCharge: etatCharge, chargePostes: chargePostes, delaiAnnonce: delaiAnnonce, ruptures: ruptures,
    destination: destination, zoneDe: zoneDe, validerZones: validerZones, aLivrer: aLivrer, statutLivreur: statutLivreur, livreurLibre: livreurLibre,
    delaiLivraison: delaiLivraison, GEO_RESTO: GEO_RESTO, versGeo: versGeo, miseEnLigne: miseEnLigne, minuteLivraison: minuteLivraison, trajetMinutes: trajetMinutes, livreesDe: livreesDe, tachesLivreur: tachesLivreur, retardMinutes: retardMinutes, positionDirecte: positionDirecte,
    role: role, normaliserDroits: normaliserDroits, peut: peut, lireCreneau: lireCreneau, dureeCreneau: dureeCreneau, heuresTexte: heuresTexte,
    alertesPlanning: alertesPlanning, totalSemaine: totalSemaine, lundi: lundi, joursSemaine: joursSemaine, jourTexte: jourTexte, journal: journal,
    lireTaux: lireTaux, ventiler: ventiler, chiffreAffaires: chiffreAffaires, parCanal: parCanal, parProduit: parProduit, caDemo: caDemo,
    serieJours: serieJours, comparerSemaines: comparerSemaines, exportComptable: exportComptable,
    parModePaiement: parModePaiement, apportIA: apportIA, STATS_CATALOGUE: STATS_CATALOGUE, STATS_STATUTS: STATS_STATUTS, MODES_PAIEMENT: MODES_PAIEMENT,
    issue: issue, dureeTexte: dureeTexte, statsAppels: statsAppels, transcription: transcription,
    carteDemo: carteDemo, livreursDemo: livreursDemo, equipeDemo: equipeDemo, planningDemo: planningDemo, appelsDemo: appelsDemo
  };
  racine.PelyoBureauService = API;
  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
}(typeof window !== "undefined" ? window : this));
