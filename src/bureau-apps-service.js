/* =============================================================================
   PELYO BUREAU — apps Cuisine, Livraison, Équipe, Finance, Téléphone IA
   (15 déc. 2026). ES5 strict. Mêmes codes d'usage que Commandes et Stock :
   listes à facettes, fiches, boutons intelligents, historique, annuler.
   Données de démonstration gardées sur l'appareil (voir bureau-service.js) :
   positions des livreurs simulées, appels et historique de ventes fictifs,
   rien n'est envoyé nulle part. Le logiciel l'affiche comme tel.
   ========================================================================== */
(function (racine) {
  "use strict";
  var doc = racine.document;
  var B = racine.PelyoBureau, bus = racine.PelyoBus, L = racine.PelyoBureauLogique, D = racine.PelyoBureauDonnees, S = racine.PelyoBureauService;
  var Log = racine.PelyoLogiciel, V = racine.PelyoVues, A = racine.PelyoApps;
  var el = Log.el, bouton = Log.bouton, lien = Log.lien, protege = Log.protege, vider = Log.vider;

  /* ---------------------------------------------------------------------
     1. Données de démonstration (semées une fois, renouvelées chaque jour pour les appels)
     ------------------------------------------------------------------- */
  var DEFAUT_RESTO = { delaiEmporter: 20, delaiLivraison: 35, tva: "10 %" };
  function resto() { var r = bus.prefs.lire("restaurant", null) || {}; return { delaiEmporter: Number(r.delaiEmporter) || DEFAUT_RESTO.delaiEmporter, delaiLivraison: Number(r.delaiLivraison) || DEFAUT_RESTO.delaiLivraison, tva: r.tva || DEFAUT_RESTO.tva }; }
  function annonce() { return bus.prefs.lire("ia:annonce", S.ANNONCE_DEFAUT); }
  function assurer() {
    var jour = D.jour();
    if (racine.PelyoRH && racine.setTimeout) { racine.setTimeout(function () { try { racine.PelyoRH.planifier(); } catch (e) { /* la paie programmée ne bloque jamais le logiciel */ } }, 1500); }
    if (!bus.tous("carte").length) { bus.remplacer("carte", S.carteDemo(), { silencieux: true }); }
    if (!bus.tous("livreurs").length) { bus.remplacer("livreurs", S.livreursDemo(), { silencieux: true }); }
    if (!bus.tous("equipe").length) { bus.remplacer("equipe", S.equipeDemo(), { silencieux: true }); }
    var vus = bus.meta.lire("service:semaines", []) || [], equipe = bus.tous("equipe"), planning = null, change = false, i;
    for (i = -1; i <= 1; i++) {
      var lu = S.lundi(new Date(), i);
      if (vus.indexOf(lu) < 0) { planning = planning || bus.tous("planning"); planning = planning.concat(S.planningDemo(lu, equipe)); vus.push(lu); change = true; }
    }
    if (change) { bus.remplacer("planning", planning, { silencieux: true }); bus.meta.ecrire("service:semaines", vus); }
    if (bus.meta.lire("service:attrib", null) !== jour) {
      var lv = bus.tous("livreurs"), cm = bus.tous("commandes");
      cm.forEach(function (c) {
        if (c.mode !== "Livraison" || c.livreurId || !lv.length || S.estPlateforme(c)) { return; }
        if (c.statut === "livree" || c.statut === "prete" || c.statut === "encours" || (c.statut === "preparer" && c.num % 2 === 0)) { c.livreurId = lv[c.num % lv.length].id; }
      });
      bus.remplacer("commandes", cm, { silencieux: true });
      bus.meta.ecrire("service:attrib", jour);
    }
    if (bus.meta.lire("service:jour", null) !== jour) {
      bus.remplacer("appels", S.appelsDemo(bus.tous("commandes"), annonce(), jour), { silencieux: true });
      bus.meta.ecrire("service:jour", jour);
    }
  }
  function enService(fn) { return function () { assurer(); return fn.apply(this, arguments); }; }

  /* ---------------------------------------------------------------------
     2. Aides communes
     ------------------------------------------------------------------- */
  function carteKpi(libelle, valeur, aide, test, href, evolution) {
    return el(href ? "a" : "div", { classe: "b-carte b-svc-kpi" + (href ? " b-svc-kpi--lien" : ""), "data-b-kpi": test || null, href: href || null }, [
      el("p", { classe: "b-svc-kpi__libelle", texte: libelle }), el("p", { classe: "b-svc-kpi__valeur b-chiffres", texte: valeur }), evolution ? V.tendance(evolution) : null, aide ? el("p", { classe: "b-svc-kpi__aide", texte: aide }) : null
    ]);
  }
  function note(texte, test) { return el("p", { classe: "b-svc-note", "data-b-demo": test || "", texte: texte }); }
  function segments(nom, choix, valeur, surChoix) {
    return el("div", { classe: "b-segments", role: "group", "aria-label": nom }, choix.map(function (c) {
      return el("button", { type: "button", "aria-pressed": c[0] === valeur ? "true" : "false", "data-valeur": c[0], texte: c[1], on: { click: function () { if (c[0] !== valeur) { surChoix(c[0]); } } } });
    }));
  }
  function ecrirePref(cle, valeur, message) {
    var avant = bus.prefs.lire(cle, null);
    bus.prefs.ecrire(cle, valeur);
    B.toast(message, { type: "succes", action: { libelle: "Annuler", fn: function () { bus.prefs.ecrire(cle, avant); } } });
  }
  function vide(zone, options) { var v = el("div", { classe: "b-carte" }); B.etatVide(v, options); zone.appendChild(v); }
  function aPart(liste, v) { return liste.filter(function (x) { return x.id === v; })[0]; }
  function ouiNon(v) { return v ? "Oui" : "Non"; }
  function eurosSaisie(c) { return String((c / 100).toFixed(2)).replace(".", ","); }
  function lireEurosSaisie(v) { var n = Number(String(v).replace(",", ".").replace(/\s/g, "")); return isNaN(n) ? null : Math.round(n * 100); }
  function tableau(colonnes, lignes, options) {
    options = options || {};
    var t = el("table", { classe: "b-tableau b-svc-tableau", "data-b-tableau": options.test || null });
    t.appendChild(el("thead", {}, [el("tr", {}, colonnes.map(function (c) { return el("th", { scope: "col", classe: c.num ? "b-num" : null, texte: c.libelle }); }))]));
    var corps = el("tbody");
    lignes.forEach(function (l) {
      corps.appendChild(el("tr", {}, colonnes.map(function (c) {
        var v = c.rendu ? c.rendu(l) : l[c.cle];
        return el("td", { classe: c.num ? "b-num b-chiffres" : null }, [typeof v === "object" && v ? v : String(v == null ? "" : v)]);
      })));
    });
    t.appendChild(corps);
    return el("div", { classe: "b-carte b-svc-tableau-cadre" }, [t]);
  }

  /* =====================================================================
     3. CUISINE : service en direct, carte et ruptures
     ===================================================================== */
  var DEF_CARTE = {
    champs: [{ id: "plat", libelle: "Plat", valeur: function (p) { return p.nom; } }, { id: "categorie", libelle: "Catégorie", valeur: function (p) { return p.categorie; } }, { id: "poste", libelle: "Poste", valeur: function (p) { var x = S.poste(p.poste); return x ? x.libelle : p.poste; } }],
    filtres: [{ id: "rupture", libelle: "En rupture", groupe: "dispo", test: function (p) { return p.dispo === false; } }, { id: "dispo", libelle: "Disponibles", groupe: "dispo", test: function (p) { return p.dispo !== false; } }],
    regroupements: [
      { id: "categorie", libelle: "Catégorie", cle: function (p) { return p.categorie; } },
      { id: "poste", libelle: "Poste", cle: function (p) { return p.poste; }, libelleCle: function (k) { var x = S.poste(k); return x ? x.libelle : k; } },
      { id: "etat", libelle: "Disponibilité", cle: function (p) { return p.dispo === false ? "rupture" : "dispo"; }, libelleCle: function (k) { return k === "rupture" ? "En rupture" : "Disponibles"; }, ordre: ["rupture", "dispo"] }
    ]
  };
  function basculerRupture(p, rupture) {
    bus.modifier("carte", p.id, { dispo: !rupture }, { libelles: { dispo: "Disponibilité" }, formats: { dispo: function (v) { return v === false ? "En rupture" : "Disponible"; } } });
  }
  function ruptureAvecToast(p, rupture) {
    basculerRupture(p, rupture);
    B.toast(p.nom + (rupture ? " : en rupture sur tous les canaux." : " : de nouveau disponible."), { type: rupture ? "info" : "succes", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } });
  }
  function pastilleDispo(p) { return p.dispo === false ? el("span", { classe: "b-pastille b-pastille--retard", texte: "En rupture" }) : el("span", { classe: "b-pastille b-pastille--prete", texte: "Disponible" }); }
  var COLONNES_CARTE = [
    { id: "nom", libelle: "Plat", valeur: function (p) { return p.nom; }, rendu: function (p) { return el("strong", { texte: p.nom }); } },
    { id: "categorie", libelle: "Catégorie", valeur: function (p) { return p.categorie; } },
    { id: "poste", libelle: "Poste", valeur: function (p) { return S.poste(p.poste).libelle; } },
    { id: "prix", libelle: "Prix", type: "nombre", valeur: function (p) { return p.prix; }, rendu: function (p) { return el("span", { classe: "b-chiffres", texte: L.euros(p.prix) }); } },
    { id: "dispo", libelle: "Disponibilité", valeur: function (p) { return p.dispo === false ? 0 : 1; }, rendu: pastilleDispo },
    { id: "action", libelle: "", valeur: function () { return 0; }, rendu: function (p) {
      return bouton(p.dispo === false ? "Remettre" : "Mettre en rupture", { petit: true, discret: true, test: (p.dispo === false ? "remettre-" : "rupture-") + p.id, fn: function () { ruptureAvecToast(p, p.dispo !== false); } });
    } }
  ];
  function totalCharge(c) { return c.reduce(function (t, x) { return t + x.charge; }, 0); }
  function serviceDirect(zone, route) {
    Log.poserFil([{ libelle: "Cuisine", href: "#/cuisine" }, { libelle: "Service en direct" }]);
    var commandes = bus.tous("commandes"), carte = bus.tous("carte"), r = resto();
    var rythme = bus.prefs.lire("cuisine:rythme", "normal"), charge = S.chargePostes(commandes, carte), total = totalCharge(charge);
    var emporter = S.delaiAnnonce(r.delaiEmporter, rythme, total), livraison = S.delaiAnnonce(r.delaiLivraison, rythme, total);
    var rup = S.ruptures(carte), x = A.ctx();
    zone.appendChild(A.entete("Cuisine", "Ce qui se passe aux fourneaux, et ce que vos clients entendent.", lien("Ouvrir l'écran cuisine (démonstration)", "demo-cuisine.html", "b-bouton b-bouton--petit")));
    zone.appendChild(el("div", { classe: "b-svc-kpis" }, [
      carteKpi("Délai annoncé à emporter", emporter.minutes + " min", "Base " + emporter.base + " + rythme " + emporter.rythme + " + charge " + emporter.charge, "delai-emporter"),
      carteKpi("Délai annoncé en livraison", livraison.minutes + " min", "Base " + livraison.base + " + rythme " + livraison.rythme + " + charge " + livraison.charge, "delai-livraison"),
      carteKpi("Plats en préparation", String(total), A.nombre(commandes.filter(function (c) { return c.statut === "preparer" || c.statut === "encours"; }).length, "commande") + " en cuisine", "en-preparation"),
      carteKpi("Ruptures", String(rup.length), rup.length ? rup.map(function (p) { return p.nom; }).join(", ") : "Rien en rupture", "ruptures")
    ]));
    A.kanbanService(zone, route);
    Log.poserFil([{ libelle: "Cuisine", href: "#/cuisine" }, { libelle: "Service en direct" }]);
    zone.appendChild(el("section", { classe: "b-carte b-svc-bloc" }, [
      el("h2", { classe: "b-carte__titre", texte: "Rythme du service" }),
      el("p", { classe: "b-carte__texte", texte: "Le rythme change le délai annoncé aux clients, au téléphone, sur le lien de commande et en livraison. Il ne touche pas à l'écran cuisine." }),
      segments("Rythme du service", S.RYTHMES.map(function (y) { return [y.id, y.libelle]; }), rythme, function (v) { ecrirePref("cuisine:rythme", v, "Rythme : " + S.rythme(v).libelle + "."); }),
      el("p", { classe: "b-svc-note", texte: S.rythme(rythme).aide })
    ]));
    zone.appendChild(el("h2", { classe: "b-svc-titre", texte: "Charge des postes" }));
    zone.appendChild(el("div", { classe: "b-svc-grille", "data-b-postes": String(charge.length) }, charge.map(function (p) {
      var pct = Math.round(p.pct * 100);
      var etat = { fluide: ["Fluide", "prete"], charge: ["Chargé", "preparer"], sature: ["Saturé", "retard"] }[p.etat];
      return el("article", { classe: "b-carte b-svc-poste", "data-poste": p.id, "data-etat": p.etat }, [
        el("div", { classe: "b-svc-poste__tete" }, [el("h3", { classe: "b-carte__titre", texte: p.libelle }), el("span", { classe: "b-pastille b-pastille--" + etat[1], texte: etat[0] })]),
        el("p", { classe: "b-carte__texte" }, [el("span", { classe: "b-chiffres", texte: p.charge + " / " + p.capacite }), " plats pour " + A.nombre(p.commandes, "commande")]),
        el("div", { classe: "b-jauge", role: "img", "aria-label": pct + " % de la capacité du poste " + p.libelle }, [el("span", { classe: "b-jauge__plein" + (p.etat === "sature" ? " b-jauge__plein--alerte" : ""), style: { width: pct + "%" } })])
      ]);
    })));
  }
  function carteRuptures(zone, route) {
    Log.poserFil([{ libelle: "Cuisine", href: "#/cuisine" }, { libelle: "Carte et ruptures" }]);
    var etat = L.texteVersEtat(route.requete), liste = L.filtrer(bus.tous("carte"), DEF_CARTE, etat, {});
    var tri = bus.prefs.lire("tri:carte", { col: "categorie", sens: "asc" });
    var col = COLONNES_CARTE.filter(function (c) { return c.id === tri.col; })[0] || COLONNES_CARTE[1];
    zone.appendChild(V.panneauControle({
      titre: "Carte et ruptures", def: DEF_CARTE, etat: etat, cleFavoris: "carte", placeholder: "Rechercher un plat, un poste…",
      surChange: function (e) { Log.naviguer(Log.adresse("cuisine", ["carte"], L.etatVersTexte(e))); },
      compteur: A.nombre(liste.length, "plat")
    }));
    zone.appendChild(V.liste({
      cle: "carte", colonnes: COLONNES_CARTE, id: function (p) { return p.id; },
      groupes: L.regrouper(L.trier(liste, col.valeur, tri.sens), DEF_CARTE, etat.groupe, {}),
      tri: tri, surTri: function (t) { bus.prefs.ecrire("tri:carte", t); },
      surOuvrir: function (p) { Log.naviguer("#/cuisine/carte/" + p.id); },
      classeLigne: function (p) { return p.dispo === false ? "b-ligne--retard" : null; },
      actionsGroupees: [
        { libelle: "Mettre en rupture", test: "lot-rupture", fn: function (ids) { lotRupture(ids, true); } },
        { libelle: "Remettre à la carte", action: true, test: "lot-remettre", fn: function (ids) { lotRupture(ids, false); } }
      ]
    }));
  }
  function lotRupture(ids, rupture) {
    var n = 0;
    ids.forEach(function (id) { var p = bus.obtenir("carte", id); if (p && (p.dispo === false) !== rupture) { basculerRupture(p, rupture); n++; } });
    V.viderSelection("carte");
    B.toast(n ? A.nombre(n, "plat") + (rupture ? " en rupture." : " remis à la carte.") : "Rien à changer.", { type: n ? "succes" : "info", action: n ? { libelle: "Annuler", fn: function () { bus.defaire(n); } } : null });
    Log.rendre();
  }
  function fichePlat(zone, id) {
    var p = bus.obtenir("carte", id);
    if (!p) { Log.poserFil([{ libelle: "Cuisine", href: "#/cuisine" }, { libelle: "Introuvable" }]); B.etatVide(zone, { picto: "recherche", titre: "Ce plat n'existe pas" }); return; }
    Log.poserFil([{ libelle: "Cuisine", href: "#/cuisine" }, { libelle: "Carte", href: "#/cuisine/carte" }, { libelle: p.nom }]);
    var vendus = bus.tous("commandes").reduce(function (t, c) { return t + c.lignes.filter(function (l) { return l.nom === p.nom; }).reduce(function (s, l) { return s + l.qte; }, 0); }, 0);
    zone.appendChild(el("div", { classe: "b-form" }, [
      el("div", { classe: "b-form__entete" }, [lien("Carte", "#/cuisine/carte", "b-bouton b-bouton--petit b-bouton--discret")]),
      el("div", { classe: "b-form__barre" }, [el("div", { classe: "b-form__actions" }, [bouton(p.dispo === false ? "Remettre à la carte" : "Mettre en rupture", { action: p.dispo === false, test: "bascule-rupture", fn: function () { ruptureAvecToast(p, p.dispo !== false); } })])]),
      el("div", { classe: "b-carte b-fiche" }, [
        el("div", { classe: "b-fiche__tete" }, [el("div", { classe: "b-fiche__titre" }, [el("p", { classe: "b-fiche__sur", texte: "Plat · " + p.categorie }), el("h1", { classe: "b-entete__titre", texte: p.nom }), el("div", { classe: "b-fiche__etat" }, [pastilleDispo(p)])]),
          V.boutonsIntelligents([{ id: "vendus", valeur: vendus, libelle: "vendus aujourd'hui", icone: "liste", href: "#/commandes?" + L.etatVersTexte(L.ajouterFacette(L.etatVide(), "produit", p.nom)) }])]),
        el("div", { classe: "b-fiche__grille" }, [
          A.champLecture("Prix", L.euros(p.prix)), A.champLecture("Poste", S.poste(p.poste).libelle), A.champLecture("Catégorie", p.categorie),
          A.champLecture("Canaux", p.dispo === false ? "Retiré partout : téléphone IA, lien de commande, plateformes" : "Proposé partout")
        ])
      ]),
      V.historique({ lignes: p.historique, surAjouter: function (t) { bus.historiser("carte", p.id, t); } })
    ]));
  }
  Log.app({
    id: "cuisine",
    badge: enService(function () { return S.ruptures(bus.tous("carte")).length; }),
    menu: enService(function (route) {
      var vue = route.chemin[0] || "service", rup = S.ruptures(bus.tous("carte")).length;
      return [{ groupe: "Cuisine" }, { libelle: "Service en direct", href: "#/cuisine", actif: vue === "service" },
        { libelle: "Carte et ruptures", href: "#/cuisine/carte", actif: vue === "carte", compteur: rup, alerte: rup > 0, test: "nav-carte" }];
    }),
    rendre: enService(function (zone, route) {
      var vue = route.chemin[0] || "service";
      if (vue === "carte" && route.chemin[1]) { fichePlat(zone, route.chemin[1]); return; }
      if (vue === "carte") { carteRuptures(zone, route); return; }
      serviceDirect(zone, route);
    })
  });

  /* =====================================================================
     4. LIVRAISON : à livrer, livreurs, carte simulée, zones et frais
     ===================================================================== */
  function zones() { return bus.prefs.lire("livraison:zones", null) || S.ZONES_DEFAUT; }
  function nomLivreur(id) { var l = id ? bus.obtenir("livreurs", id) : null; return l ? l.nom : "Non attribuée"; }
  function attribuer(c, livreurId) {
    bus.modifier("commandes", c.id, { livreurId: livreurId || null }, { libelles: { livreurId: "Livreur" }, formats: { livreurId: function (v) { return nomLivreur(v); } } });
  }
  var STATUTS_LIVREUR = { dispo: ["Disponible", "prete"], tournee: ["En tournée", "encours"], pause: ["En pause", "neutre"] };
  function pastilleLivreur(l, commandes) { var s = STATUTS_LIVREUR[S.statutLivreur(l, commandes)]; return el("span", { classe: "b-pastille" + (s[1] !== "neutre" ? " b-pastille--" + s[1] : ""), "data-statut-livreur": l.id, texte: s[0] }); }
  var DEF_LIV = {
    champs: [{ id: "client", libelle: "Client", valeur: function (c) { return c.clientNom; } }, { id: "adresse", libelle: "Adresse", valeur: function (c) { return S.destination(c).adresse; } }, { id: "numero", libelle: "Numéro", valeur: function (c) { return String(c.num); } }],
    filtres: [
      { id: "sans", libelle: "Sans livreur", groupe: "livreur", test: function (c) { return !c.livreurId; } },
      { id: "prete", libelle: "Prêtes à partir", groupe: "etat", test: function (c) { return c.statut === "prete"; } },
      { id: "retard", libelle: "En retard", groupe: "retard", test: function (c, x) { return L.enRetard(c, x.maintenant); } }
    ],
    regroupements: [
      { id: "livreur", libelle: "Livreur", cle: function (c) { return c.livreurId || ""; }, libelleCle: function (k) { return k ? nomLivreur(k) : "Non attribuées"; } },
      { id: "zone", libelle: "Zone", cle: function (c) { var z = S.zoneDe(S.destination(c).distance, zones()); return z ? z.nom : "Hors zone"; } }
    ]
  };
  function colonnesLiv() {
    var livreurs = bus.tous("livreurs"), cmds = bus.tous("commandes"), charge = totalCharge(S.chargePostes(cmds, bus.tous("carte"))), r = resto(), ry = bus.prefs.lire("cuisine:rythme", "normal"), x = A.ctx();
    return [
      { id: "num", libelle: "N°", type: "nombre", valeur: function (c) { return c.num; }, rendu: function (c) { return el("strong", { classe: "b-chiffres", texte: String(c.num) }); } },
      { id: "client", libelle: "Client", valeur: function (c) { return c.clientNom; } },
      { id: "adresse", libelle: "Adresse", valeur: function (c) { return S.destination(c).adresse; }, rendu: function (c) { var d = S.destination(c); return el("span", {}, [d.adresse, el("span", { classe: "b-svc-faible", texte: " · " + String(d.distance).replace(".", ",") + " km" })]); } },
      { id: "zone", libelle: "Zone et frais", valeur: function (c) { return S.destination(c).distance; }, rendu: function (c) {
        var z = S.zoneDe(S.destination(c).distance, zones());
        return z ? el("span", {}, [z.nom + " · " + L.euros(z.frais)]) : el("span", { classe: "b-pastille b-pastille--retard", texte: "Hors zone" });
      } },
      { id: "statut", libelle: "Statut", valeur: function (c) { return L.indexStatut(c.statut); }, rendu: function (c) { return A.pastilleStatut(c, x); } },
      { id: "delai", libelle: "Délai annoncé", type: "nombre", valeur: function (c) { return c.promise; }, rendu: function (c) {
        var z = S.zoneDe(S.destination(c).distance, zones());
        var enFile = c.livreurId ? S.aLivrer(cmds).filter(function (o) { return o.livreurId === c.livreurId && o.promise < c.promise; }).length : 0;
        return el("span", { classe: "b-chiffres", texte: S.delaiLivraison(r.delaiLivraison, ry, charge, z, enFile).minutes + " min" });
      } },
      { id: "livreur", libelle: "Livreur", valeur: function (c) { return nomLivreur(c.livreurId); }, rendu: function (c) {
        var s = el("select", { classe: "b-selection b-selection--petit", "aria-label": "Livreur de la commande " + c.num, "data-test": "livreur-" + c.id }, [el("option", { value: "", texte: "Non attribuée" })].concat(livreurs.map(function (l) { return el("option", { value: l.id, texte: l.nom + (l.pause ? " (en pause)" : "") }); })));
        s.value = c.livreurId || "";
        s.addEventListener("click", function (e) { e.stopPropagation(); });
        s.addEventListener("change", protege("attribution", function () { attribuer(c, s.value); B.toast("Commande " + c.num + " : " + (s.value ? "confiée à " + nomLivreur(s.value) + "." : "livreur retiré."), { type: "succes", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } }); }));
        return s;
      } }
    ];
  }
  function aLivrerVue(zone, route) {
    Log.poserFil([{ libelle: "Livraison", href: "#/livraison" }, { libelle: "À livrer", href: "#/livraison/liste" }]);
    var etat = L.texteVersEtat(route.requete), x = A.ctx(), liste = L.filtrer(S.aLivrer(bus.tous("commandes")), DEF_LIV, etat, x);
    var colonnes = colonnesLiv(), tri = bus.prefs.lire("tri:livraison", { col: "delai", sens: "asc" });
    var col = colonnes.filter(function (c) { return c.id === tri.col; })[0] || colonnes[5];
    zone.appendChild(V.panneauControle({
      titre: "À livrer", def: DEF_LIV, etat: etat, cleFavoris: "livraison", placeholder: "Rechercher un client, une adresse…",
      surChange: function (e) { Log.naviguer(Log.adresse("livraison", ["liste"], L.etatVersTexte(e))); },
      actions: [bouton("Attribuer au plus libre", { petit: true, test: "attribuer-libres", fn: function () { attribuerAuto(liste.filter(function (c) { return !c.livreurId; }).map(function (c) { return c.id; })); } })],
      compteur: A.nombre(liste.length, "livraison")
    }));
    zone.appendChild(V.bandeau({
      libelle: "Indicateurs des livraisons, cliquez pour filtrer", def: DEF_LIV, donnees: S.aLivrer(bus.tous("commandes")), ctx: x, etat: etat,
      surChange: function (e) { Log.naviguer(Log.adresse("livraison", ["liste"], L.etatVersTexte(e))); },
      tuiles: [
        { id: "toutes", libelle: "À livrer", filtres: [], aide: function () { return "livraisons en cours"; } },
        { id: "sans", libelle: "Sans livreur", filtres: ["sans"], ton: function (n) { return n ? "alerte" : null; }, aide: function (n) { return n ? "à attribuer" : "toutes attribuées"; } },
        { id: "prete", libelle: "Prêtes à partir", filtres: ["prete"], aide: function () { return "attendent un livreur ou partent"; } },
        { id: "retard", libelle: "En retard", filtres: ["retard"], ton: function (n) { return n ? "alerte" : null; }, aide: function (n) { return n ? "à rattraper" : "aucun retard"; } }
      ]
    }));
    zone.appendChild(note("Les adresses et les distances sont fictives (démonstration) ; les délais viennent du rythme de la cuisine, de la zone et de la tournée.", "livraison"));
    zone.appendChild(V.liste({
      cle: "livraison", colonnes: colonnes, id: function (c) { return c.id; },
      groupes: L.regrouper(L.trier(liste, col.valeur, tri.sens), DEF_LIV, etat.groupe, x),
      tri: tri, surTri: function (t) { bus.prefs.ecrire("tri:livraison", t); },
      surOuvrir: function (c) { Log.naviguer("#/commandes/" + c.id); },
      classeLigne: function (c) { return L.enRetard(c, x.maintenant) ? "b-ligne--retard" : null; },
      actionsGroupees: [{ libelle: "Attribuer au plus libre", action: true, test: "lot-attribuer", fn: function (ids) { attribuerAuto(ids); V.viderSelection("livraison"); } }],
      vide: { picto: "livraison", titre: "Rien à livrer", texte: "Les commandes en livraison apparaissent ici dès qu'elles arrivent." }
    }));
  }
  function attribuerAuto(ids) {
    var n = 0;
    ids.forEach(function (id) {
      var c = bus.obtenir("commandes", id), l = S.livreurLibre(bus.tous("livreurs"), bus.tous("commandes"));
      if (c && l && !c.livreurId) { attribuer(c, l.id); n++; }
    });
    B.toast(n ? A.nombre(n, "livraison") + " attribuée" + (n > 1 ? "s" : "") + " aux livreurs les plus libres." : "Rien à attribuer (ou tous les livreurs sont en pause).", { type: n ? "succes" : "info", action: n ? { libelle: "Annuler", fn: function () { bus.defaire(n); } } : null });
    Log.rendre();
  }
  function livreursVue(zone) {
    Log.poserFil([{ libelle: "Livraison", href: "#/livraison" }, { libelle: "Livreurs" }]);
    var livreurs = bus.tous("livreurs"), cmds = bus.tous("commandes");
    zone.appendChild(A.entete("Livreurs", "Une carte par livreur, avec sa tournée du moment."));
    zone.appendChild(el("div", { classe: "b-svc-grille b-svc-grille--large", "data-b-livreurs": String(livreurs.length) }, livreurs.map(function (l) {
      var mes = S.aLivrer(cmds).filter(function (c) { return c.livreurId === l.id; }).sort(function (a, b) { return a.promise - b.promise; });
      return el("article", { classe: "b-carte b-svc-livreur", "data-livreur": l.id }, [
        el("div", { classe: "b-svc-poste__tete" }, [el("h3", { classe: "b-carte__titre", texte: l.nom }), pastilleLivreur(l, cmds)]),
        el("p", { classe: "b-carte__texte", texte: l.vehicule + " · " + l.telephone }),
        el("p", { classe: "b-carte__texte b-svc-faible", texte: "En ligne depuis " + L.heure(S.miseEnLigne(livreurs.indexOf(l), minuteMaintenant())) + " · " + S.livreesDe(l, cmds).length + " livrée(s) ce soir · " + S.heuresTexte(Math.round(S.livreesDe(l, cmds).reduce(function (t, x) { return t + S.trajetMinutes(x.commande); }, 0))) + " de route" }),
        mes.length ? el("ul", { classe: "b-svc-liste" }, mes.map(function (c) {
          var pr = c.statut === "prete";
          return el("li", {}, [el("a", { classe: "b-lien", href: "#/commandes/" + c.id, texte: "N° " + c.num + " · " + c.clientNom }), el("span", { classe: "b-svc-faible", texte: S.destination(c).adresse }),
            bouton("Livrée", { petit: true, discret: true, desactive: !pr, titre: pr ? "Marquer la commande " + c.num + " livrée" : "Disponible quand la commande est prête", test: "livree-" + c.id, fn: function () { A.changerStatut(c.id, "livree"); } })]);
        })) : el("p", { classe: "b-carte__texte b-svc-faible", texte: l.pause ? "En pause : aucune livraison ne lui est confiée." : "Aucune livraison en cours." }),
        el("div", { classe: "b-ligne-outils" }, [bouton(l.pause ? "Reprendre le service" : "Mettre en pause", { petit: true, test: "pause-" + l.id, fn: function () {
          bus.modifier("livreurs", l.id, { pause: !l.pause }, { libelles: { pause: "Pause" }, formats: { pause: ouiNon } });
          B.toast(l.nom + (l.pause ? " reprend le service." : " est en pause."), { type: "info", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } });
        } })])
      ]);
    })));
  }
  function minuteMaintenant() { var d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; }
  var minuteurDirect = null;
  function dureeDepuis(minute, maintenant) { return S.heuresTexte(Math.max(0, Math.round(maintenant - minute))); }
  /* Vraie carte OpenStreetMap (Leaflet, BSD-2) : même données que le plan schématique, qui reste en secours. */
  function carteReelle(livreurs, cmds, choisi, tachesChoisi, ouvrir, centrer) {
    var deja = false, Lf = racine.L, G = S.GEO_RESTO, cadre = el("div", { classe: "b-direct__lf", "data-b-lf": "", "data-b-plan": "" }), carte = null, marqueurs = {};
    var etat = el("p", { classe: "b-svc-note b-direct__lf-etat", hidden: true, role: "status", "data-b-lf-etat": "", texte: "Fond de carte indisponible (hors ligne ?). Les positions restent à jour." });
    function geo(x, y) { var g = S.versGeo(x, y); return [g.lat, g.lng]; }
    function demarrer() {
      carte = Lf.map(cadre, { zoomControl: true, attributionControl: true, zoomSnap: 0.5 });
      var tuiles = Lf.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(carte);
      var charge = 0, erreurs = 0;
      tuiles.on("tileload", function () { charge++; etat.hidden = true; });
      tuiles.on("tileerror", function () { erreurs++; if (!charge && erreurs > 2) { etat.hidden = false; } });
      zones().forEach(function (z) { Lf.circle([G.lat, G.lng], { radius: z.max * 1000, color: "#ff6a1a", weight: 1, opacity: 0.5, fill: false, dashArray: "5 6", interactive: false }).addTo(carte); });
      Lf.marker([G.lat, G.lng], { icon: Lf.divIcon({ className: "b-lf-resto", html: el("span", { classe: "b-lf-resto__carre", "aria-hidden": "true" }), iconSize: [22, 22] }), title: D.RESTAURANT.nom, keyboard: false }).addTo(carte);
      var bornes = [[G.lat, G.lng]];
      tachesChoisi.forEach(function (t) { var d = S.destination(t.commande); Lf.polyline([[G.lat, G.lng], geo(d.x, d.y)], { color: "#ff6a1a", weight: 2, opacity: 0.85, dashArray: "6 6", interactive: false }).addTo(carte); });
      S.aLivrer(cmds).forEach(function (c) {
        var d = S.destination(c), rang = tachesChoisi.filter(function (t) { return t.commande.id === c.id; })[0];
        var pt = geo(d.x, d.y); bornes.push(pt);
        var m = Lf.marker(pt, { icon: Lf.divIcon({ className: "b-lf-livraison" + (c.livreurId ? "" : " b-lf-livraison--libre"), html: el("span", { classe: "b-lf-livraison__point", texte: rang ? String(tachesChoisi.indexOf(rang) + 1) : "" }), iconSize: [22, 22] }), keyboard: false, riseOnHover: true }).addTo(carte);
        m.bindTooltip(el("span", { texte: "N° " + c.num + " · " + c.clientNom + " · " + d.adresse + " · " + nomLivreur(c.livreurId) }));
      });
      livreurs.forEach(function (l) {
        var retardL = S.retardMinutes(S.tachesLivreur(l, cmds, minuteMaintenant())) > 0;
        var m = Lf.marker([G.lat, G.lng], { icon: Lf.divIcon({ className: "b-lf-livreur" + (choisi && l.id === choisi.id ? " b-lf-livreur--choisi" : "") + (retardL && !l.pause ? " b-lf-livreur--retard" : "") + (l.pause ? " b-lf-livreur--pause" : ""), html: el("span", { classe: "b-lf-livreur__bloc" }, [el("span", { classe: "b-lf-livreur__rond", texte: V.initiales(l.nom) }), el("span", { classe: "b-lf-livreur__nom", texte: l.nom.split(" ")[0] })]), iconSize: [40, 40], iconAnchor: [20, 20] }), title: l.nom + " (position simulée)", alt: l.nom + ", voir son détail", zIndexOffset: 500, riseOnHover: true }).addTo(carte);
        m.on("click", function () { ouvrir(l); });
        marqueurs[l.id] = m;
      });
      carte.fitBounds(bornes, { padding: [40, 40], maxZoom: 15 });
    }
    function placer(positions) {
      if (!carte) { return; }
      positions.forEach(function (x) { var g = S.versGeo(x.p.x, x.p.y); if (marqueurs[x.l.id]) { marqueurs[x.l.id].setLatLng([g.lat, g.lng]); }
        if (!deja && centrer && choisi && x.l.id === choisi.id) { deja = true; carte.setView([g.lat, g.lng], 14); } });
    }
    return { cadre: el("div", { classe: "b-direct__lf-cadre" }, [cadre, etat]), demarrer: demarrer, placer: placer };
  }
  function directVue(zone, route) {
    Log.poserFil([{ libelle: "Livraison", href: "#/livraison" }, { libelle: "En direct" }]);
    var livreurs = bus.tous("livreurs"), cmds = bus.tous("commandes"), mn = minuteMaintenant(), NS = "http://www.w3.org/2000/svg";
    var m = /(?:^|&)l=([^&]+)/.exec(route.requete || ""), voulu = m ? decodeURIComponent(m[1]) : null;
    var plusEnRetard = livreurs.slice().sort(function (a, b) { return S.retardMinutes(S.tachesLivreur(b, cmds, mn)) - S.retardMinutes(S.tachesLivreur(a, cmds, mn)); })[0];
    var choisi = livreurs.filter(function (l) { return l.id === voulu; })[0] || plusEnRetard || livreurs[0];
    var liv = S.aLivrer(cmds), faites = 0, sans = liv.filter(function (c) { return !c.livreurId; }).length;
    livreurs.forEach(function (l) { faites += S.livreesDe(l, cmds).length; });
    var enLigne = livreurs.filter(function (l) { return !l.pause; }).length;
    zone.appendChild(A.entete("Livraison en direct", "Qui est où, qui est en retard, qui est libre."));
    var recup = S.aRecuperer(cmds), attendent = recup.filter(function (c) { return S.coursierPlateforme(c, mn).etat === "attend"; }).length;
    var retardes = livreurs.filter(function (l) { return S.retardMinutes(S.tachesLivreur(l, cmds, mn)) > 0; }).length;
    zone.appendChild(el("div", { classe: "b-svc-kpis b-svc-kpis--bande" }, [
      carteKpi("Livreurs en ligne", enLigne + " / " + livreurs.length, retardes ? retardes + " en retard" : "Aucun retard", "direct-en-ligne", "#/livraison/livreurs"),
      carteKpi("Livraisons en cours", String(liv.length - sans), sans ? sans + " sans livreur" : "Toutes attribuées", "direct-en-cours", "#/livraison/liste"),
      carteKpi("Plateformes", String(recup.length), attendent ? attendent + " coursier" + (attendent > 1 ? "s attendent" : " attend") : "à récupérer", "direct-plateformes", "#/livraison/plateformes"),
      carteKpi("Livrées ce soir", String(faites), null, "direct-livrees", "#/livraison/livreurs")
    ]));
    function s(nom, attrs) { var n = doc.createElementNS(NS, nom), k; for (k in attrs) { if (attrs.hasOwnProperty(k)) { n.setAttribute(k, attrs[k]); } } return n; }
    var svg = s("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "xMidYMid meet", "class": "b-svc-plan b-svc-plan--direct", role: "img", "aria-label": "Plan en direct : restaurant au centre, " + liv.length + " livraisons, " + livreurs.length + " livreurs (positions simulées)", "data-b-plan": String(liv.length) });
    var i;
    for (i = 10; i < 100; i += 10) { svg.appendChild(s("line", { x1: i, y1: 0, x2: i, y2: 100, "class": "b-svc-plan__rue" })); svg.appendChild(s("line", { x1: 0, y1: i, x2: 100, y2: i, "class": "b-svc-plan__rue" })); }
    zones().slice().sort(function (a, b) { return b.max - a.max; }).forEach(function (z) {
      svg.appendChild(s("circle", { cx: 50, cy: 50, r: Math.min(48, z.max / 6 * 44), "class": "b-svc-plan__zone" }));
      var t = s("text", { x: 50, y: 50 - Math.min(48, z.max / 6 * 44) + 3, "text-anchor": "middle", "class": "b-svc-plan__texte" }); t.textContent = z.nom + " · " + String(z.max).replace(".", ",") + " km"; svg.appendChild(t);
    });
    var tachesChoisi = choisi ? S.tachesLivreur(choisi, cmds, mn).filter(function (t) { return t.type === "livraison"; }) : [];
    tachesChoisi.forEach(function (t) { var d = S.destination(t.commande); svg.appendChild(s("line", { x1: 50, y1: 50, x2: d.x, y2: d.y, "class": "b-svc-plan__trajet" })); });
    liv.forEach(function (c) {
      var d = S.destination(c), g = s("g", { "class": "b-svc-plan__livraison" + (c.livreurId ? "" : " b-svc-plan__livraison--libre"), "data-commande": c.id });
      var ti = s("title", {}); ti.textContent = "N° " + c.num + " · " + c.clientNom + " · " + d.adresse + " · " + nomLivreur(c.livreurId); g.appendChild(ti);
      g.appendChild(s("circle", { cx: d.x, cy: d.y, r: 1.6 }));
      var rang = tachesChoisi.filter(function (t) { return t.commande.id === c.id; })[0];
      if (rang) { var n = s("text", { x: d.x, y: d.y - 2.6, "text-anchor": "middle", "class": "b-svc-plan__rang" }); n.textContent = String(tachesChoisi.indexOf(rang) + 1); g.appendChild(n); }
      svg.appendChild(g);
    });
    svg.appendChild(s("rect", { x: 47.5, y: 47.5, width: 5, height: 5, rx: 1, "class": "b-svc-plan__resto" }));
    var marqueurs = [];
    livreurs.forEach(function (l, k) {
      var g = s("g", { "class": "b-svc-plan__livreur" + (choisi && l.id === choisi.id ? " b-svc-plan__livreur--choisi" : ""), "data-livreur": l.id, tabindex: "0", role: "button", "aria-label": l.nom + ", voir son détail" });
      var ti = s("title", {}); ti.textContent = l.nom + " · " + STATUTS_LIVREUR[S.statutLivreur(l, cmds)][0] + " (position simulée)"; g.appendChild(ti);
      g.appendChild(s("circle", { cx: 0, cy: 0, r: 3.4 }));
      var t = s("text", { x: 0, y: 1.1, "text-anchor": "middle" }); t.textContent = V.initiales(l.nom); g.appendChild(t);
      function ouvrir() { Log.naviguer(Log.adresse("livraison", [], "l=" + l.id)); }
      g.addEventListener("click", protege("choix livreur", ouvrir));
      g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ouvrir(); } });
      svg.appendChild(g);
      marqueurs.push({ g: g, l: l, k: k });
    });
    var horloge = el("span", { classe: "b-svc-faible", "data-b-direct-maj": "" });
    var reelle = racine.L && racine.L.map ? carteReelle(livreurs, cmds, choisi, tachesChoisi, function (l) { Log.naviguer(Log.adresse("livraison", [], "l=" + l.id)); }, !!voulu) : null;
    function placer() {
      var maintenant = minuteMaintenant(), c2 = bus.tous("commandes"), pos = [];
      marqueurs.forEach(function (x) { var p = S.positionDirecte(x.l, x.k, c2, maintenant); x.g.setAttribute("transform", "translate(" + p.x + " " + p.y + ")"); x.g.setAttribute("data-etat", p.etat); pos.push({ l: x.l, p: p }); });
      if (reelle) { reelle.placer(pos); }
      var d = new Date(); horloge.textContent = "Positions simulées, mises à jour à " + L.heure(d.getHours() * 60 + d.getMinutes()) + ":" + (d.getSeconds() < 10 ? "0" : "") + d.getSeconds();
    }
    if (minuteurDirect) { racine.clearInterval(minuteurDirect); minuteurDirect = null; }
    minuteurDirect = racine.setInterval(function () { if (!doc.body.contains(reelle ? reelle.cadre : svg)) { racine.clearInterval(minuteurDirect); minuteurDirect = null; return; } placer(); }, 3000);
    var legende = el("p", { classe: "b-svc-legende" }, [el("span", { classe: "b-svc-legende__pastille b-svc-legende__pastille--livreur" }), " Livreur   ", el("span", { classe: "b-svc-legende__pastille b-svc-legende__pastille--retard" }), " En retard   ", el("span", { classe: "b-svc-legende__pastille b-svc-legende__pastille--livraison" }), " Livraison   ", el("span", { classe: "b-svc-legende__pastille b-svc-legende__pastille--libre" }), " Sans livreur   ", el("span", { classe: "b-svc-legende__pastille b-svc-legende__pastille--resto" }), " Restaurant"]);
    /* Le retard se voit dans la liste : les livreurs en retard remontent en premier, avec leurs minutes. */
    var ordre = livreurs.map(function (l, k) { return { l: l, k: k, retard: S.retardMinutes(S.tachesLivreur(l, cmds, mn)) }; }).sort(function (a, b) { return (b.retard > 0) - (a.retard > 0) || b.retard - a.retard || a.k - b.k; });
    var panneau = el("div", { classe: "b-direct__panneau", "data-b-direct-panneau": "" }, [
      el("div", { classe: "b-direct__liste", role: "list" }, ordre.map(function (o) {
        var l = o.l, k = o.k, st = STATUTS_LIVREUR[S.statutLivreur(l, cmds)], fait = S.livreesDe(l, cmds).length, enCours = liv.filter(function (c) { return c.livreurId === l.id; }).length;
        var lien = el("a", { classe: "b-direct__livreur-lien", href: Log.adresse("livraison", [], "l=" + l.id), "aria-current": choisi && l.id === choisi.id ? "true" : null }, [
          V.avatar(l.nom),
          el("span", { classe: "b-direct__livreur-texte" }, [el("strong", { texte: l.nom }), el("span", { classe: "b-svc-faible", texte: fait + " livrée" + (fait > 1 ? "s" : "") + " · " + enCours + " en cours" })]),
          o.retard > 0 && !l.pause ? el("span", { classe: "b-pastille b-pastille--retard", "data-retard-livreur": l.id, texte: "En retard +" + o.retard + " min" }) : el("span", { classe: "b-pastille" + (st[1] !== "neutre" ? " b-pastille--" + st[1] : ""), texte: st[0] })
        ]);
        return el("div", { classe: "b-direct__livreur" + (o.retard > 0 ? " b-direct__livreur--retard" : ""), role: "listitem", "data-livreur-carte": l.id }, [
          lien,
          el("div", { classe: "b-direct__actions" }, [
            bouton("Appeler", { petit: true, discret: true, test: "appeler-" + l.id, fn: function () { B.toast("Appel de " + l.nom + " (démonstration : le numéro réel viendra de la fiche livreur).", { type: "info" }); } }),
            bouton(l.pause ? "Reprendre" : "Pause", { petit: true, discret: true, test: "pause-liste-" + l.id, fn: function () { basculerPause(l); } })
          ])
        ]);
      }))
    ]);
    if (choisi) { panneau.appendChild(detailLivreur(choisi, livreurs.indexOf(choisi), cmds, mn)); }
    zone.appendChild(el("div", { classe: "b-direct" }, [panneau, el("div", { classe: "b-direct__carte b-carte" }, [el("div", { classe: "b-direct__zone-carte" }, [reelle ? reelle.cadre : svg, legende]), el("p", { classe: "b-svc-faible b-direct__demo", "data-b-demo": "livraison", texte: "Positions et adresses simulées (démonstration) ; fond de carte OpenStreetMap. Le suivi GPS réel sera branché avant le premier restaurant qui livre." })])]));
    if (reelle) { reelle.demarrer(); }
    placer();
  }
  function basculerPause(l) {
    bus.modifier("livreurs", l.id, { pause: !l.pause }, { libelles: { pause: "Pause" }, formats: { pause: ouiNon } });
    B.toast(l.nom + (l.pause ? " reprend le service." : " est en pause."), { type: "info", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } });
  }
  function detailLivreur(l, k, cmds, mn) {
    var ml = S.miseEnLigne(k, mn), faites = S.livreesDe(l, cmds), taches = S.tachesLivreur(l, cmds, mn), st = STATUTS_LIVREUR[S.statutLivreur(l, cmds)];
    var km = faites.reduce(function (t, x) { return t + x.distance * 2; }, 0), tm = faites.length ? Math.round(faites.reduce(function (t, x) { return t + S.trajetMinutes(x.commande); }, 0) / faites.length) : 0;
    var ca = faites.reduce(function (t, x) { return t + L.totalLignes(x.commande.lignes); }, 0);
    return el("section", { classe: "b-carte b-direct__detail", "data-b-detail-livreur": l.id }, [
      el("div", { classe: "b-svc-poste__tete" }, [el("h2", { classe: "b-carte__titre", texte: l.nom }), (function () { var rt = S.retardMinutes(taches); return rt > 0 && !l.pause ? el("span", { classe: "b-pastille b-pastille--retard", texte: "En retard +" + rt + " min" }) : el("span", { classe: "b-pastille" + (st[1] !== "neutre" ? " b-pastille--" + st[1] : ""), texte: st[0] }); }())]),
      el("p", { classe: "b-carte__texte", texte: l.vehicule + " · " + l.telephone }),
      el("dl", { classe: "b-direct__faits" }, [
        el("dt", { texte: "Mis en ligne à" }), el("dd", { "data-fait": "en-ligne", texte: L.heure(ml) + " (depuis " + dureeDepuis(ml, mn) + ")" }),
        el("dt", { texte: "Livraisons ce soir" }), el("dd", { "data-fait": "livrees", texte: String(faites.length) })
      ]),
      el("h3", { classe: "b-svc-titre", texte: "Prochaines tâches" }),
      taches.length ? el("ol", { classe: "b-direct__taches", "data-b-taches": String(taches.length) }, taches.map(function (t) {
        return el("li", { classe: "b-direct__tache b-direct__tache--" + t.type, "data-type": t.type }, [
          el("span", { classe: "b-chiffres b-direct__heure", texte: L.heure(t.minute) }),
          el("span", { texte: t.texte }), t.retard ? el("span", { classe: "b-pastille b-pastille--retard", texte: "En retard" }) : null
        ]);
      })) : el("p", { classe: "b-carte__texte b-svc-faible", texte: l.pause ? "En pause : aucune tâche prévue." : "Aucune tâche prévue pour le moment." }),
      el("h3", { classe: "b-svc-titre", texte: "Livrées ce soir (" + faites.length + ")" }),
      faites.length ? el("ul", { classe: "b-svc-liste b-direct__livrees", "data-b-livrees": String(faites.length) }, faites.map(function (x) {
        return el("li", {}, [el("span", { classe: "b-chiffres", texte: L.heure(x.minute) }), el("a", { classe: "b-lien", href: "#/commandes/" + x.commande.id, texte: "N° " + x.commande.num + " · " + x.commande.clientNom }), el("span", { classe: "b-svc-faible", texte: S.destination(x.commande).adresse + " · " + L.euros(L.totalLignes(x.commande.lignes)) })]);
      })) : el("p", { classe: "b-carte__texte b-svc-faible", texte: "Pas encore de livraison terminée ce soir." }),
      el("details", { classe: "b-direct__plus" }, [el("summary", { texte: "Chiffres du soir" }), el("dl", { classe: "b-direct__faits" }, [
        el("dt", { texte: "Encaissé sur ses livraisons" }), el("dd", { texte: L.euros(ca) }),
        el("dt", { texte: "Distance estimée" }), el("dd", { texte: String(Math.round(km * 10) / 10).replace(".", ",") + " km aller-retour" }),
        el("dt", { texte: "Trajet moyen" }), el("dd", { texte: faites.length ? tm + " min" : "—" })
      ])]),
      el("div", { classe: "b-ligne-outils" }, [bouton(l.pause ? "Reprendre le service" : "Mettre en pause", { petit: true, test: "pause-" + l.id, fn: function () { basculerPause(l); } })])
    ]);
  }
  function zonesVue(zone) {
    Log.poserFil([{ libelle: "Livraison", href: "#/livraison" }, { libelle: "Zones et frais" }]);
    var z = zones().slice().sort(function (a, b) { return a.max - b.max; });
    zone.appendChild(A.entete("Zones et frais de livraison", "Le client paie les frais de sa zone. Au-delà de la dernière zone, on ne livre pas."));
    var erreur = el("p", { classe: "b-champ__erreur", role: "alert", hidden: true, "data-b-erreur-zones": "" });
    function enregistrer(nouvelles, message) {
      var e = S.validerZones(nouvelles);
      if (e.length) { erreur.textContent = e[0]; erreur.hidden = false; return false; }
      erreur.hidden = true;
      ecrirePref("livraison:zones", nouvelles, message);
      return true;
    }
    function champ(zn, cle, libelle, lire, ecrire, type) {
      var i = el("input", { classe: "b-saisie b-saisie--court", type: "text", inputmode: type === "texte" ? null : "decimal", "aria-label": libelle + " de " + zn.nom, "data-champ": cle + "-" + zn.id, maxlength: "30" });
      i.value = lire(zn);
      i.addEventListener("change", protege("zone", function () {
        var v = ecrire(i.value);
        if (v == null) { erreur.textContent = libelle + " de " + zn.nom + " : valeur invalide."; erreur.hidden = false; return; }
        var copie = zones().map(function (o) { var c = {}; Object.keys(o).forEach(function (k) { c[k] = o[k]; }); if (o.id === zn.id) { c[cle] = v; } return c; });
        enregistrer(copie, zn.nom + " mise à jour.");
      }));
      return i;
    }
    var num = function (v) { var n = Number(String(v).replace(",", ".")); return isNaN(n) ? null : n; };
    zone.appendChild(el("div", { classe: "b-carte b-svc-tableau-cadre" }, [el("table", { classe: "b-tableau b-svc-tableau", "data-b-zones": String(z.length) }, [
      el("thead", {}, [el("tr", {}, ["Zone", "Jusqu'à (km)", "Frais (€)", "Minimum de commande (€)", "Délai en plus (min)", ""].map(function (t) { return el("th", { scope: "col", texte: t }); }))]),
      el("tbody", {}, z.map(function (zn) {
        return el("tr", { "data-zone": zn.id }, [
          el("td", {}, [champ(zn, "nom", "Nom", function (o) { return o.nom; }, function (v) { return v.replace(/^\s+|\s+$/g, "") || null; }, "texte")]),
          el("td", {}, [champ(zn, "max", "Distance", function (o) { return String(o.max).replace(".", ","); }, num)]),
          el("td", {}, [champ(zn, "frais", "Frais", function (o) { return eurosSaisie(o.frais); }, lireEurosSaisie)]),
          el("td", {}, [champ(zn, "minimum", "Minimum", function (o) { return eurosSaisie(o.minimum); }, lireEurosSaisie)]),
          el("td", {}, [champ(zn, "delai", "Délai", function (o) { return String(o.delai); }, function (v) { var n = num(v); return n == null || n < 0 || n > 60 ? null : Math.round(n); })]),
          el("td", {}, [bouton("Retirer", { petit: true, discret: true, danger: true, desactive: z.length < 2, test: "retirer-" + zn.id, fn: function () { enregistrer(zones().filter(function (o) { return o.id !== zn.id; }), zn.nom + " retirée."); } })])
        ]);
      }))
    ])]));
    zone.appendChild(erreur);
    zone.appendChild(el("div", { classe: "b-ligne-outils" }, [bouton("Ajouter une zone", { petit: true, desactive: z.length >= 5, test: "ajouter-zone", fn: function () {
      var dern = z[z.length - 1];
      enregistrer(zones().concat([{ id: "z" + (Date.now() % 100000), nom: "Zone " + (z.length + 1), max: Math.min(30, Math.round((dern.max + 2) * 10) / 10), frais: dern.frais + 100, minimum: dern.minimum + 300, delai: dern.delai + 5 }]), "Zone ajoutée.");
    } }), bouton("Rétablir les zones d'origine", { petit: true, discret: true, fn: function () { enregistrer(S.ZONES_DEFAUT, "Zones d'origine rétablies."); } })]));
  }
  /* ---------------------------------------------------------------------
     Plateformes : Uber Eats, Deliveroo, Just Eat au même endroit que nos livreurs.
     Leurs coursiers viennent chercher la commande : on voit l'heure de passage, la commission et on peut mettre en pause.
     ------------------------------------------------------------------- */
  var CLE_PAUSES = "livraison:plateformes";
  var ETATS_COURSIER = { route: ["En route", "neutre"], risque: ["Arrive avant que ce soit prêt", "retard"], surplace: ["Sur place, commande prête", "prete"], attend: ["Attend la commande", "retard"], parti: ["Récupérée", "neutre"] };
  function pausesPlateformes() { return bus.prefs.lire(CLE_PAUSES, {}) || {}; }
  function repere(p) { return el("span", { classe: "b-repere b-repere--" + p.repere, "aria-hidden": "true" }); }
  function pastilleEtat(etat, test) { var e = ETATS_COURSIER[etat]; return el("span", { classe: "b-pastille" + (e[1] !== "neutre" ? " b-pastille--" + e[1] : ""), "data-etat-coursier": test || null, texte: e[0] }); }
  function pauserPlateforme(p, minutes) {
    var pr = pausesPlateformes(), m = Math.round(minuteMaintenant());
    if (minutes) { pr[p.id] = { jusqua: m + minutes }; } else { delete pr[p.id]; }
    bus.prefs.ecrire(CLE_PAUSES, pr);
    B.toast(minutes ? p.nom + " est en pause jusqu'à " + L.heure(m + minutes) + " : plus de nouvelle commande de cette plateforme (démonstration)." : p.nom + " est de nouveau ouverte.", { type: minutes ? "info" : "succes", action: { libelle: "Annuler", fn: function () { var q = pausesPlateformes(); if (minutes) { delete q[p.id]; } else { q[p.id] = { jusqua: null }; } bus.prefs.ecrire(CLE_PAUSES, q); Log.rendre(); } } });
    Log.rendre();
  }
  function toutPauser(minutes) {
    var pr = pausesPlateformes(), m = Math.round(minuteMaintenant());
    S.PLATEFORMES.forEach(function (p) { if (minutes) { pr[p.id] = { jusqua: m + minutes }; } else { delete pr[p.id]; } });
    bus.prefs.ecrire(CLE_PAUSES, pr);
    B.toast(minutes ? "Les trois plateformes sont en pause jusqu'à " + L.heure(m + minutes) + " (démonstration)." : "Les plateformes sont de nouveau ouvertes.", { type: minutes ? "info" : "succes" });
    Log.rendre();
  }
  /* Bandeau visible dans toute l'app Livraison : une plateforme en pause se voit partout, avec le temps restant. */
  function bandeauPauses(zone) {
    var pr = pausesPlateformes(), mn = minuteMaintenant();
    var en = S.PLATEFORMES.filter(function (p) { return S.pauseActive(pr[p.id], mn); });
    if (!en.length) { return; }
    zone.appendChild(el("div", { classe: "b-bandeau-pause", role: "status", "data-b-bandeau-pause": String(en.length) }, [
      el("span", { classe: "b-bandeau-pause__texte", texte: en.map(function (p, i) {
        var e = pr[p.id], reste = e.jusqua != null ? Math.max(1, Math.round(e.jusqua - mn)) : null;
        return (i ? " · " : "") + p.nom + " en pause" + (reste ? " (reprise dans " + reste + " min, " + L.heure(e.jusqua) + ")" : "");
      }).join("") }),
      bouton("Tout rouvrir", { petit: true, test: "bandeau-rouvrir", fn: function () { toutPauser(0); } })
    ]));
  }
  function cartePlateforme(st, mn) {
    var p = st.plateforme, pr = pausesPlateformes()[p.id];
    var etat = st.pause ? el("span", { classe: "b-pastille b-pastille--preparer", "data-etat-plateforme": p.id, texte: pr && pr.jusqua != null ? "En pause jusqu'à " + L.heure(pr.jusqua) : "En pause" }) : el("span", { classe: "b-pastille b-pastille--prete", "data-etat-plateforme": p.id, texte: "Ouverte" });
    return el("article", { classe: "b-carte b-plateforme" + (st.pause ? " b-plateforme--pause" : ""), "data-plateforme": p.id }, [
      el("div", { classe: "b-svc-poste__tete" }, [el("h3", { classe: "b-carte__titre b-plateforme__nom" }, [repere(p), p.nom]), etat]),
      el("div", { classe: "b-plateforme__chiffres" }, [
        el("p", { classe: "b-plateforme__reste" }, [el("strong", { classe: "b-chiffres", texte: L.euros(st.net) }), el("span", { classe: "b-svc-faible", texte: " il vous reste" })]),
        el("p", { classe: "b-svc-faible b-plateforme__detail", texte: L.euros(st.ca) + " − " + L.euros(st.commission) + " de commission (" + p.commission + " %)" }),
        el("p", { classe: "b-plateforme__compte" }, [el("strong", { classe: "b-chiffres", texte: String(st.commandes) }), el("span", { classe: "b-svc-faible", texte: " ce soir · " }), el("strong", { classe: "b-chiffres", texte: String(st.enCours) }), el("span", { classe: "b-svc-faible", texte: " à récupérer" })])
      ]),
      st.attendent ? el("p", { classe: "b-champ__erreur", role: "status", texte: st.attendent + " coursier" + (st.attendent > 1 ? "s attendent" : " attend") + " une commande pas prête." }) : null,
      el("div", { classe: "b-ligne-outils" }, st.pause
        ? [bouton("Rouvrir", { petit: true, test: "rouvrir-" + p.id, fn: function () { pauserPlateforme(p, 0); } })]
        : [bouton("Pause 15 min", { petit: true, test: "pause15-" + p.id, fn: function () { pauserPlateforme(p, 15); } }), bouton("Pause 30 min", { petit: true, test: "pause30-" + p.id, fn: function () { pauserPlateforme(p, 30); } })])
    ]);
  }
  function defPlateformes() {
    return {
      champs: [{ id: "client", libelle: "Client", valeur: function (c) { return c.clientNom; } }, { id: "numero", libelle: "Numéro", valeur: function (c) { return String(c.num); } }, { id: "coursier", libelle: "Coursier", valeur: function (c) { return S.coursierPlateforme(c, 0).nom; } }],
      filtres: S.PLATEFORMES.map(function (p) { return { id: p.id, libelle: p.nom, groupe: "plateforme", test: function (c) { return c.canal === p.canal; } }; })
        .concat([{ id: "attend", libelle: "Coursier qui attend", groupe: "etat", test: function (c, x) { return S.coursierPlateforme(c, x.maintenant).etat === "attend"; } }]),
      regroupements: [{ id: "plateforme", libelle: "Plateforme", cle: function (c) { return c.canal; } }]
    };
  }
  function colonnesPlateformes() {
    var x = A.ctx();
    return [
      { id: "num", libelle: "N°", type: "nombre", valeur: function (c) { return c.num; }, rendu: function (c) { return el("strong", { classe: "b-chiffres", texte: String(c.num) }); } },
      { id: "plateforme", libelle: "Plateforme", valeur: function (c) { return c.canal; }, rendu: function (c) { var p = S.plateforme(c.canal); return el("span", { classe: "b-plateforme__nom" }, [p ? repere(p) : null, c.canal]); } },
      { id: "client", libelle: "Client", valeur: function (c) { return c.clientNom; } },
      { id: "coursier", libelle: "Coursier", valeur: function (c) { return S.coursierPlateforme(c, x.maintenant).nom; }, rendu: function (c) { var k = S.coursierPlateforme(c, x.maintenant); return el("span", {}, [k.nom, el("span", { classe: "b-svc-faible", texte: " · " + c.canal })]); } },
      { id: "statut", libelle: "Commande", valeur: function (c) { return L.indexStatut(c.statut); }, rendu: function (c) { return A.pastilleStatut(c, x); } },
      { id: "recup", libelle: "Récupération", type: "nombre", valeur: function (c) { return S.coursierPlateforme(c, x.maintenant).arrivee; }, rendu: function (c) {
        var k = S.coursierPlateforme(c, x.maintenant);
        if (k.etat === "route" && c.statut !== "prete" && k.dans <= 10) { k.etat = "risque"; }
        return el("span", { classe: "b-plateforme__recup" }, [el("span", { classe: "b-chiffres", texte: L.heure(k.arrivee) }), pastilleEtat(k.etat, "coursier-" + c.id), k.etat === "attend" ? el("span", { classe: "b-svc-faible", texte: k.attenteMin + " min" }) : (k.etat === "route" ? el("span", { classe: "b-svc-faible", texte: "dans " + k.dans + " min" }) : null)]);
      } },
      { id: "total", libelle: "Total", type: "montant", valeur: function (c) { return L.totalLignes(c.lignes); }, rendu: function (c) { return L.euros(L.totalLignes(c.lignes)); } },
      { id: "commission", libelle: "Commission", type: "montant", valeur: function (c) { var p = S.plateforme(c.canal); return p ? Math.round(L.totalLignes(c.lignes) * p.commission / 100) : 0; }, rendu: function (c) { var p = S.plateforme(c.canal); return el("span", { classe: "b-svc-faible", texte: p ? "− " + L.euros(Math.round(L.totalLignes(c.lignes) * p.commission / 100)) : "" }); } }
    ];
  }
  function plateformesVue(zone, route) {
    Log.poserFil([{ libelle: "Livraison", href: "#/livraison" }, { libelle: "Plateformes", href: "#/livraison/plateformes" }]);
    var mn = minuteMaintenant(), cmds = bus.tous("commandes"), st = S.statsPlateformes(cmds, pausesPlateformes(), mn);
    var etat = L.texteVersEtat(route.requete), x = A.ctx(), def = defPlateformes();
    var toutes = S.aRecuperer(cmds), liste = L.filtrer(toutes, def, etat, x);
    zone.appendChild(A.entete("Plateformes de livraison", "Leurs coursiers viennent chercher la commande. Démonstration."));
    zone.appendChild(el("div", { classe: "b-svc-grille b-svc-grille--plateformes", "data-b-plateformes": String(st.length) }, st.map(function (e) { return cartePlateforme(e, mn); })));
    var colonnes = colonnesPlateformes(), tri = bus.prefs.lire("tri:plateformes", { col: "recup", sens: "asc" });
    var col = colonnes.filter(function (c) { return c.id === tri.col; })[0] || colonnes[5];
    zone.appendChild(V.panneauControle({
      titre: "À récupérer", def: def, etat: etat, cleFavoris: "plateformes", placeholder: "Rechercher un client, un coursier…",
      surChange: function (e) { Log.naviguer(Log.adresse("livraison", ["plateformes"], L.etatVersTexte(e))); },
      actions: [bouton("Tout mettre en pause 30 min", { petit: true, discret: true, test: "tout-pause", fn: function () { toutPauser(30); } })],
      compteur: A.nombre(liste.length, "commande")
    }));
    zone.appendChild(V.liste({
      cle: "plateformes", colonnes: colonnes, id: function (c) { return c.id; },
      groupes: L.regrouper(L.trier(liste, col.valeur, tri.sens), def, etat.groupe, x),
      tri: tri, surTri: function (t) { bus.prefs.ecrire("tri:plateformes", t); },
      surOuvrir: function (c) { Log.naviguer("#/commandes/" + c.id); },
      classeLigne: function (c) { return S.coursierPlateforme(c, x.maintenant).etat === "attend" ? "b-ligne--retard" : null; },
      vide: { picto: "livraison", titre: "Rien à récupérer", texte: "Les commandes d'Uber Eats, Deliveroo et Just Eat apparaissent ici dès qu'elles arrivent." }
    }));
  }
  Log.app({
    id: "livraison",
    badge: enService(function () { var cm = bus.tous("commandes"), mn = minuteMaintenant(); return S.aLivrer(cm).filter(function (c) { return !c.livreurId; }).length + S.aRecuperer(cm).filter(function (c) { return S.coursierPlateforme(c, mn).etat === "attend"; }).length; }),
    menu: enService(function (route) {
      var vue = route.chemin[0] || "direct", cmds = bus.tous("commandes"), liv = S.aLivrer(cmds), sans = liv.filter(function (c) { return !c.livreurId; }).length;
      return [{ groupe: "Livraison" }, { libelle: "En direct", href: "#/livraison", actif: vue === "direct", test: "nav-direct" },
        { libelle: "À livrer", href: "#/livraison/liste", actif: vue === "liste" && !route.requete, compteur: liv.length },
        { libelle: "Sans livreur", href: "#/livraison/liste?f=sans", actif: vue === "liste" && route.requete === "f=sans", compteur: sans, alerte: sans > 0, test: "nav-sans" },
        { libelle: "Livreurs", href: "#/livraison/livreurs", actif: vue === "livreurs", compteur: bus.tous("livreurs").length },
        { groupe: "Plateformes" },
        { libelle: "Toutes les plateformes", href: "#/livraison/plateformes", actif: vue === "plateformes" && !route.requete, compteur: S.aRecuperer(cmds).length, test: "nav-plateformes" }
      ].concat(S.statsPlateformes(cmds, pausesPlateformes(), minuteMaintenant()).map(function (e) {
        return { libelle: e.plateforme.nom + (e.pause ? " (en pause)" : ""), href: "#/livraison/plateformes?f=" + e.plateforme.id, actif: vue === "plateformes" && route.requete === "f=" + e.plateforme.id, compteur: e.enCours, alerte: e.attendent > 0 };
      })).concat([
        { groupe: "Réglages" }, { libelle: "Zones et frais", href: "#/livraison/zones", actif: vue === "zones" }]);
    }),
    rendre: enService(function (zone, route) {
      var vue = route.chemin[0] || "direct";
      bandeauPauses(zone);
      if (vue === "livreurs") { livreursVue(zone); } else if (vue === "plateformes") { plateformesVue(zone, route); } else if (vue === "zones") { zonesVue(zone); } else if (vue === "liste") { aLivrerVue(zone, route); } else { directVue(zone, route); }
    })
  });

  /* =====================================================================
     5. ÉQUIPE : planning, membres, droits, journal
     ===================================================================== */
  function roleLibelle(id) { var r = S.role(id); return r ? r.libelle : id; }
  function nomMembre(id) { if (id === "ouvert") { return "Créneaux ouverts"; } var m = bus.obtenir("equipe", id); return m ? m.nom : id; }
  function semaine(route) { var m = /(?:^|&)s=(-?\d+)/.exec(route.requete || ""); return Math.max(-1, Math.min(1, m ? Number(m[1]) : 0)); }
  function creneauId(membre, jour) { return "C-" + membre + "|" + jour; }
  var OUVERT = "ouvert";   /* pseudo-membre : créneau à pourvoir, pas encore attribué (ligne « Créneaux ouverts », comme dans le planning d'Odoo) */
  var HORAIRES = [["Midi", "11:00", "15:00"], ["Soir", "18:00", "23:00"], ["Continu", "11:00", "23:00"]];
  function publiee(lundi) { var p = bus.meta.lire("service:publication", {}) || {}; return !!p[lundi]; }
  function publier(lundi, oui) { var p = bus.meta.lire("service:publication", {}) || {}; p[lundi] = !!oui; bus.meta.ecrire("service:publication", p); }

  /* ---- Planning pleine page : une frise horaire par jour, un bloc de couleur par collaborateur ---- */
  var PAS_PLANNING = 15, MIN_BLOC = 30, MAX_BLOC = 720, DEFAUT_BLOC = 240, DEBUT_AXE = 8 * 60, FIN_AXE = 24 * 60, FIN_MAX = 23 * 60 + 45, HAUT_VOIE = 34;
  var TEINTES = [205, 150, 280, 340, 45, 175, 235, 95, 320, 20];
  var HORAIRES_DEFAUT = ["11:00-15:00, 18:00-23:00", "11:00-15:00, 18:00-23:00", "11:00-15:00, 18:00-23:00", "11:00-15:00, 18:00-23:00", "11:00-15:00, 18:00-23:00", "11:00-15:00, 18:00-23:00", ""];
  var chipArme = null;          /* collaborateur « sélectionné » : on trace ses horaires à la souris */
  var blocAFocaliser = null;    /* consommé à la prochaine construction du planning */
  var annonceEnAttente = null;  /* annonce clavier, écrite dans la nouvelle zone vocale une fois le planning reconstruit */
  function horairesResto() { var h = bus.prefs.lire("horaires-resto", null); return Array.isArray(h) && h.length === 7 ? h : HORAIRES_DEFAUT.slice(); }
  function lireTranches(texte) {
    var r = [];
    String(texte || "").split(/[,;]/).forEach(function (p) {
      var m = /^\s*(\d{1,2}\s*(?:h|:)\s*\d{0,2})\s*(?:-|–|à)\s*(\d{1,2}\s*(?:h|:)\s*\d{0,2})\s*$/i.exec(p);
      if (!m) { return; }
      var a = L.lireHeure(m[1]), b = L.lireHeure(m[2]);
      if (a != null && b != null && b > a) { r.push([a, b]); }
    });
    return r;
  }
  function tranchesTexte(t) { return t.length ? t.map(function (x) { return Math.floor(x[0] / 60) + (x[0] % 60 ? ":" + L.heure(x[0]).slice(3) : "") + "–" + Math.floor(x[1] / 60) + (x[1] % 60 ? ":" + L.heure(x[1]).slice(3) : "") + " h"; }).join(" · ") : "Fermé"; }
  function teinteMembre(id) {
    if (id === OUVERT) { return null; }
    var tous = bus.tous("equipe"), i;
    for (i = 0; i < tous.length; i++) { if (tous[i].id === id) { return TEINTES[i % TEINTES.length]; } }
    return TEINTES[0];
  }
  function bornes(creneaux) {
    var d = DEBUT_AXE;
    creneaux.forEach(function (c) { var a = L.lireHeure(c.debut); if (a != null) { d = Math.min(d, Math.floor(a / 60) * 60); } });
    horairesResto().forEach(function (h) { lireTranches(h).forEach(function (t) { d = Math.min(d, Math.floor(t[0] / 60) * 60); }); });
    return { debut: d, fin: FIN_AXE };
  }
  function ajouterBloc(membreId, jour, debut, fin) {
    var id = "C-" + membreId + "|" + jour + "|" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    bus.ajouter("planning", { id: id, membre: membreId, jour: jour, debut: L.heure(debut), fin: L.heure(fin) });
    blocAFocaliser = id;
    return id;
  }
  function chevauche(membreId, jour, debut, fin, sauf) {
    if (membreId === OUVERT) { return false; }
    return bus.tous("planning").some(function (c) {
      if (c.membre !== membreId || c.jour !== jour || c.id === sauf) { return false; }
      var a = L.lireHeure(c.debut), b = L.lireHeure(c.fin);
      return a != null && b != null && a < fin && b > debut;
    });
  }
  function toastBloc(c, texte) { B.toast(texte, { type: "succes", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } }); }
  /* Attribution d'un créneau ouvert (ou changement de collaborateur / de jour) en gardant les horaires. */
  function deplacerCreneau(id, membreId, jour) {
    var c = bus.obtenir("planning", id);
    if (!c || (c.membre === membreId && c.jour === jour)) { return; }
    var a = L.lireHeure(c.debut), b = L.lireHeure(c.fin);
    if (chevauche(membreId, jour, a, b, id)) { B.toast(nomMembre(membreId) + " a déjà un créneau qui chevauche celui-ci ce jour-là.", { type: "alerte" }); return; }
    blocAFocaliser = id;
    bus.modifier("planning", id, { membre: membreId, jour: jour });
    toastBloc(c, nomMembre(c.membre) + " → " + nomMembre(membreId) + ", " + S.jourTexte(jour) + ".");
  }

  function fenetreBloc(init) {
    var ex = init.id ? bus.obtenir("planning", init.id) : null;
    var membres = bus.tous("equipe").filter(function (m) { return m.actif !== false && ["livreur", "cuisine", "caisse", "gerant"].indexOf(m.role) >= 0; });
    var jours = S.joursSemaine(init.lundi);
    var m = V.modale({ titre: ex ? "Modifier le créneau" : "Nouveau créneau", id: "creneau" });
    var qui = el("select", { classe: "b-selection", id: "b-cr-qui", "data-champ": "membre" }, membres.map(function (x) { return el("option", { value: x.id, texte: x.nom }); }).concat([el("option", { value: OUVERT, texte: "À pourvoir (pas encore attribué)" })]));
    qui.value = init.membre || (membres[0] ? membres[0].id : OUVERT);
    var jr = el("select", { classe: "b-selection", id: "b-cr-jour", "data-champ": "jour" }, jours.map(function (j) { return el("option", { value: j, texte: S.jourTexte(j) }); }));
    jr.value = init.jour;
    var d = el("input", { classe: "b-saisie", type: "text", id: "b-cr-debut", maxlength: "5", placeholder: "11:00", "data-champ": "debut" }), f = el("input", { classe: "b-saisie", type: "text", id: "b-cr-fin", maxlength: "5", placeholder: "15:00", "data-champ": "fin" });
    d.value = init.debut; f.value = init.fin;
    var erreur = el("p", { classe: "b-champ__erreur", role: "alert", hidden: true, "data-b-erreur-creneau": "" });
    m.corps.appendChild(el("div", { classe: "b-planning__horaires", role: "group", "aria-label": "Horaires usuels, un clic pour enregistrer" }, HORAIRES.map(function (h) {
      return bouton(h[0] + " " + h[1].replace(":00", " h") + "–" + h[2].replace(":00", " h"), { petit: true, test: "horaire-" + h[0].toLowerCase(), fn: function () { d.value = h[1]; f.value = h[2]; enregistrer(); } });
    })));
    m.corps.appendChild(el("div", { classe: "b-svc-champs" }, [el("label", { "for": "b-cr-qui", texte: "Collaborateur" }), qui, el("label", { "for": "b-cr-jour", texte: "Jour" }), jr, el("label", { "for": "b-cr-debut", texte: "Début" }), d, el("label", { "for": "b-cr-fin", texte: "Fin" }), f]));
    m.corps.appendChild(erreur);
    function enregistrer() {
      var r = S.lireCreneau(d.value, f.value);
      if (!r.ok) { erreur.textContent = r.raison; erreur.hidden = false; d.setAttribute("aria-invalid", "true"); return; }
      if (chevauche(qui.value, jr.value, r.debut, r.fin, ex ? ex.id : null)) { erreur.textContent = nomMembre(qui.value) + " a déjà un créneau qui chevauche ces horaires ce jour-là."; erreur.hidden = false; return; }
      var debut = L.heure(r.debut), fin = L.heure(r.fin), id = ex ? ex.id : null;
      if (ex) { bus.modifier("planning", ex.id, { membre: qui.value, jour: jr.value, debut: debut, fin: fin }); blocAFocaliser = ex.id; }
      else { id = ajouterBloc(qui.value, jr.value, r.debut, r.fin); }
      m.fermer();
      toastBloc(null, nomMembre(qui.value) + " : " + debut + "–" + fin + " le " + S.jourTexte(jr.value) + ".");
    }
    m.actions.appendChild(bouton("Annuler", { fn: function () { m.fermer(); } }));
    if (ex) { m.actions.appendChild(bouton("Supprimer le créneau", { danger: true, test: "supprimer-creneau", fn: function () { bus.supprimer("planning", ex.id); m.fermer(); B.toast("Créneau supprimé.", { type: "info", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } }); } })); }
    m.actions.appendChild(bouton("Enregistrer", { action: true, test: "enregistrer-creneau", fn: enregistrer }));
    f.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); enregistrer(); } });
    d.focus();
  }
  function fenetreHorairesResto() {
    var m = V.modale({ titre: "Horaires du restaurant", id: "horaires-resto" });
    var h = horairesResto(), champs = [];
    m.corps.appendChild(el("p", { classe: "b-texte-doux", texte: "Ils colorent le planning. Plusieurs services : 11:00-15:00, 18:00-23:00. Laissez vide pour un jour fermé." }));
    var grille = el("div", { classe: "b-svc-champs" });
    S.joursSemaine(S.lundi(new Date(), 0)).forEach(function (j, i) {
      var nom = S.jourTexte(j).split(" ")[0];
      var c = el("input", { classe: "b-saisie", type: "text", id: "b-hr-" + i, "data-champ": "horaire-" + i, placeholder: "fermé" });
      c.value = h[i]; champs.push(c);
      grille.appendChild(el("label", { "for": "b-hr-" + i, texte: nom.charAt(0).toUpperCase() + nom.slice(1) })); grille.appendChild(c);
    });
    var erreur = el("p", { classe: "b-champ__erreur", role: "alert", hidden: true });
    m.corps.appendChild(grille); m.corps.appendChild(erreur);
    m.actions.appendChild(bouton("Annuler", { fn: function () { m.fermer(); } }));
    m.actions.appendChild(bouton("Enregistrer", { action: true, test: "enregistrer-horaires-resto", fn: function () {
      var bon = champs.every(function (c, i) { return !c.value.trim() || lireTranches(c.value).length > 0; });
      if (!bon) { erreur.textContent = "Écrivez les services ainsi : 11:00-15:00, 18:00-23:00."; erreur.hidden = false; return; }
      bus.prefs.ecrire("horaires-resto", champs.map(function (c) { return c.value.trim(); }));
      m.fermer(); Log.rendre();
    } }));
  }

  function etiquette(n, t) { n.setAttribute("aria-label", t); n.setAttribute("title", t); return n; }
  function planningVue(zone, route) {
    var dec = semaine(route), lu = S.lundi(new Date(), dec), jours = S.joursSemaine(lu), auj = D.jour(), maintenant = D.maintenant();
    Log.poserFil([{ libelle: "Équipe", href: "#/equipe" }, { libelle: "Planning" }]);
    var membres = bus.tous("equipe").filter(function (m) { return m.actif !== false && S.role(m.role) && ["livreur", "cuisine", "caisse", "gerant"].indexOf(m.role) >= 0; });
    var creneaux = bus.tous("planning").filter(function (c) { return jours.indexOf(c.jour) >= 0; });
    var alertes = S.alertesPlanning(creneaux).filter(function (a) { return a.membre !== OUVERT; });
    var ax = bornes(creneaux), plage = ax.fin - ax.debut, heuresResto = horairesResto();
    var pub = publiee(lu), nonPubl = racine.PelyoPublication ? racine.PelyoPublication.nonPubliees() : 0;
    zone.appendChild(A.entete("Planning de la semaine", "Du " + S.jourTexte(jours[0]) + " au " + S.jourTexte(jours[6]) + "."));
    zone.appendChild(el("div", { classe: "b-pl__outils", "data-b-publication": pub ? "publie" : "brouillon" }, [
      el("span", { classe: "b-pastille " + (pub ? "b-pastille--prete" : "b-pastille--preparer"), texte: pub ? "Publié" : "Brouillon" }),
      el("span", { classe: "b-texte-doux b-pl__etat", "data-b-non-publiees": String(nonPubl), texte: pub ? (nonPubl ? nonPubl + " employé" + (nonPubl > 1 ? "s ont" : " a") + " des modifications non publiées." : "L'équipe voit ces horaires.") : "Seul vous voyez ce planning pour l'instant." }),
      el("span", { classe: "b-pl__outils-droite" }, [
        el("span", { classe: "b-pl__semaines", role: "group", "aria-label": "Changer de semaine" }, [
          dec > -1 ? etiquette(lien("‹", Log.adresse("equipe", [], "s=" + (dec - 1)), "b-bouton b-bouton--petit b-bouton--discret"), "Semaine précédente") : null,
          lien("Cette semaine", "#/equipe", "b-bouton b-bouton--petit b-bouton--discret"),
          dec < 1 ? etiquette(lien("›", Log.adresse("equipe", [], "s=" + (dec + 1)), "b-bouton b-bouton--petit b-bouton--discret"), "Semaine suivante") : null
        ]),
        bouton("Horaires du restaurant", { petit: true, test: "horaires-resto", fn: fenetreHorairesResto }),
        bouton("Ajouter un créneau", { petit: true, test: "ajouter-creneau", fn: function () { fenetreBloc({ membre: null, jour: jours.indexOf(auj) >= 0 ? auj : jours[0], debut: "11:00", fin: "15:00", lundi: lu }); } }),
        bouton(pub ? "Repasser en brouillon" : "Publier la semaine", { petit: true, action: !pub, test: "publier-semaine", fn: function () {
          if (!pub) { racine.PelyoPublication.ouvrirPublier(lu); return; }
          publier(lu, false);
          B.toast("Semaine repassée en brouillon. Les employés voient encore l'ancienne version : publiez les modifications pour la retirer.", { type: "info", duree: 8000 });
          Log.rendre();
        } }),
        pub && nonPubl > 0 ? bouton("Publier les modifications (" + nonPubl + ")", { petit: true, action: true, test: "publier-modifications", fn: function () { racine.PelyoPublication.ouvrirPublier(null); } }) : null,
        lien("Employés et liens", "#/equipe/publication", "b-bouton b-bouton--petit")
      ])
    ]));

    /* Plateau des collaborateurs : on les glisse sur un jour, ou on en sélectionne un puis on trace ses horaires. */
    var annonce = el("p", { classe: "b-cache-visuel", role: "status", "aria-live": "polite", "data-b-annonce": "" });
    var plateau = el("div", { classe: "b-pl__equipe", role: "group", "aria-label": "Collaborateurs : glissez un nom sur un jour, ou sélectionnez-le puis tracez ses horaires sur la frise" });
    function puce(id, nom, total, alerte) {
      var teinte = teinteMembre(id);
      var b = el("button", { type: "button", classe: "b-pl__puce" + (id === OUVERT ? " b-pl__puce--ouvert" : ""), draggable: "true", "aria-pressed": chipArme === id ? "true" : "false", "data-membre": id, "data-test": "puce-" + id,
        title: "Glissez sur un jour pour ajouter un créneau, ou cliquez pour le sélectionner" }, [
        el("span", { classe: "b-pl__point", "aria-hidden": "true" }), el("span", { classe: "b-pl__puce-nom", texte: nom }), el("span", { classe: "b-pl__puce-total b-chiffres", "data-total": id, texte: total ? S.heuresTexte(total) : "" }), alerte ? el("span", { classe: "b-pl__alerte", title: alerte, texte: "!" }) : null]);
      if (teinte != null) { b.style.setProperty("--h", String(teinte)); }
      b.addEventListener("dragstart", function (e) { e.dataTransfer.setData("text/plain", "pl-membre:" + id); e.dataTransfer.effectAllowed = "copy"; });
      b.addEventListener("click", function () { chipArme = chipArme === id ? null : id; Array.prototype.forEach.call(plateau.children, function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-membre") === chipArme ? "true" : "false"); }); frise.classList.toggle("b-pl--arme", !!chipArme); });
      return b;
    }
    membres.forEach(function (m) { var al = alertes.filter(function (a) { return a.membre === m.id; }); plateau.appendChild(puce(m.id, m.nom, S.totalSemaine(creneaux, m.id), al.length ? al.map(function (a) { return a.texte; }).join(" ; ") : "")); });
    plateau.appendChild(puce(OUVERT, "À pourvoir", S.totalSemaine(creneaux, OUVERT), ""));
    zone.appendChild(plateau);

    /* La frise */
    var frise = el("div", { classe: "b-pl" + (chipArme ? " b-pl--arme" : ""), "data-b-planning": lu, style: { "--pl-heures": String(plage / 60) } });
    var axe = el("div", { classe: "b-pl__axe", "aria-hidden": "true" });
    var h;
    for (h = ax.debut; h < ax.fin; h += 60) { axe.appendChild(el("span", { classe: "b-pl__heure b-chiffres", style: { left: ((h - ax.debut) / plage * 100) + "%" }, texte: Math.floor(h / 60) + " h" })); }
    frise.appendChild(el("div", { classe: "b-pl__rangee b-pl__rangee--axe" }, [el("div", { classe: "b-pl__jour" }), axe]));
    var pistes = [];
    function xVersMinutes(piste, x) { var r = piste.getBoundingClientRect(); return ax.debut + Math.round(((x - r.left) / r.width * plage) / PAS_PLANNING) * PAS_PLANNING; }
    function pisteSous(y) { var i, r; for (i = 0; i < pistes.length; i++) { r = pistes[i].getBoundingClientRect(); if (y >= r.top && y <= r.bottom) { return pistes[i]; } } return null; }
    function placer(b, d, f) { b.style.left = ((d - ax.debut) / plage * 100) + "%"; b.style.width = ((f - d) / plage * 100) + "%"; }

    function blocEl(c, voie) {
      var d = L.lireHeure(c.debut), f = L.lireHeure(c.fin), nom = nomMembre(c.membre), teinte = teinteMembre(c.membre);
      var b = el("div", { classe: "b-bloc" + (c.membre === OUVERT ? " b-bloc--ouvert" : ""), tabindex: "0", role: "button", "data-creneau": c.id, "data-membre": c.membre, "data-jour": c.jour, "data-test": "bloc-" + c.id, title: nom + " " + c.debut + "–" + c.fin,
        "aria-label": nom + ", " + S.jourTexte(c.jour) + ", de " + c.debut + " à " + c.fin + ". Entrée pour modifier, flèches pour déplacer, Maj et flèches pour changer la fin, Alt et flèches pour changer le début, Suppr pour retirer." }, [
        el("span", { classe: "b-bloc__poignee b-bloc__poignee--debut", "data-poignee": "debut", "aria-hidden": "true", title: "Tirer pour changer le début" }),
        el("span", { classe: "b-bloc__texte" }, [el("strong", { classe: "b-bloc__nom", texte: nom }), el("span", { classe: "b-bloc__heures b-chiffres", texte: c.debut + "–" + c.fin })]),
        el("button", { type: "button", classe: "b-bloc__edit", "data-test": "modifier-" + c.id, "aria-label": "Modifier le créneau de " + nom + ", " + S.jourTexte(c.jour), title: "Modifier", html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z M13.500 6.500l4 4"/></svg>', on: { click: function (ev) { ev.stopPropagation(); ouvrir(c); } } }),
        el("span", { classe: "b-bloc__poignee b-bloc__poignee--fin", "data-poignee": "fin", "aria-hidden": "true", title: "Tirer pour changer la fin" })
      ]);
      if (teinte != null) { b.style.setProperty("--h", String(teinte)); }
      placer(b, d, f); b.style.top = (voie * HAUT_VOIE + 5) + "px";
      b.addEventListener("pointerdown", function (e) { geste(e, b, c); });
      b.addEventListener("keydown", function (e) { clavier(e, c); });
      return b;
    }
    /* Geste souris : déplacer (corps du bloc) ou redimensionner (bords). Pas de 15 minutes, bulle d'information, un seul pas d'historique. */
    function geste(e, b, c) {
      if (e.button != null && e.button !== 0) { return; }
      if (e.target.closest && e.target.closest(".b-bloc__edit")) { return; }
      e.preventDefault();
      var piste = b.parentNode, r = piste.getBoundingClientRect(), px = r.width / plage;
      var mode = e.target.getAttribute && e.target.getAttribute("data-poignee") || "deplacer";
      var d0 = L.lireHeure(c.debut), f0 = L.lireHeure(c.fin), x0 = e.clientX, y0 = e.clientY, bouge = false, etat = { debut: d0, fin: f0, jour: c.jour };
      var bulle = el("span", { classe: "b-bloc__bulle", "aria-hidden": "true" });
      b.appendChild(bulle); b.classList.add("b-bloc--geste"); frise.classList.add("b-pl--geste");
      if (b.setPointerCapture) { try { b.setPointerCapture(e.pointerId); } catch (err) { /* capture facultative */ } }
      function maj(ev) {
        var dx = ev.clientX - x0, dy = ev.clientY - y0, dm = Math.round(dx / px / PAS_PLANNING) * PAS_PLANNING, d = d0, f = f0, longueur = f0 - d0;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) { bouge = true; }
        if (mode === "deplacer") { d = Math.max(ax.debut, Math.min(FIN_MAX - longueur, d0 + dm)); f = d + longueur; }
        else if (mode === "debut") { d = Math.max(ax.debut, Math.min(f0 - MIN_BLOC, d0 + dm)); if (f0 - d > MAX_BLOC) { d = f0 - MAX_BLOC; } }
        else { f = Math.min(FIN_MAX, Math.max(d0 + MIN_BLOC, f0 + dm)); if (f - d0 > MAX_BLOC) { f = d0 + MAX_BLOC; } }
        etat.debut = d; etat.fin = f; placer(b, d, f);
        if (mode === "deplacer") {
          var p = pisteSous(ev.clientY);
          pistes.forEach(function (x) { x.classList.toggle("b-pl__piste--cible", x === p && p !== piste); });
          etat.jour = p ? p.getAttribute("data-jour") : c.jour;
          b.style.transform = "translateY(" + Math.round(dy) + "px)";
        }
        bulle.textContent = L.heure(d) + "–" + L.heure(f) + " · " + S.heuresTexte(f - d);
      }
      function fini(ev, annule) {
        b.removeEventListener("pointermove", maj); b.removeEventListener("pointerup", haut); b.removeEventListener("pointercancel", abandon);
        if (b.releasePointerCapture) { try { b.releasePointerCapture(e.pointerId); } catch (err) { /* déjà relâché */ } }
        frise.classList.remove("b-pl--geste"); pistes.forEach(function (x) { x.classList.remove("b-pl__piste--cible"); });
        if (bulle.parentNode) { bulle.parentNode.removeChild(bulle); }
        b.classList.remove("b-bloc--geste"); b.style.transform = "";
        if (annule || !bouge) { placer(b, d0, f0); if (!annule && b.focus) { b.focus(); } return; }
        if (etat.debut === d0 && etat.fin === f0 && etat.jour === c.jour) { placer(b, d0, f0); return; }
        if (chevauche(c.membre, etat.jour, etat.debut, etat.fin, c.id)) { placer(b, d0, f0); B.toast(nomMembre(c.membre) + " a déjà un créneau qui chevauche celui-ci.", { type: "alerte" }); return; }
        blocAFocaliser = c.id;
        bus.modifier("planning", c.id, { debut: L.heure(etat.debut), fin: L.heure(etat.fin), jour: etat.jour });
        toastBloc(c, nomMembre(c.membre) + " : " + L.heure(etat.debut) + "–" + L.heure(etat.fin) + " le " + S.jourTexte(etat.jour) + ".");
      }
      function haut(ev) { fini(ev, false); }
      function abandon(ev) { fini(ev, true); }
      b.addEventListener("pointermove", maj); b.addEventListener("pointerup", haut); b.addEventListener("pointercancel", abandon);
    }
    function ouvrir(c) { fenetreBloc({ id: c.id, membre: c.membre, jour: c.jour, debut: c.debut, fin: c.fin, lundi: lu }); }
    /* Clavier : flèches pour déplacer, Maj pour la fin, Alt pour le début, haut / bas pour changer de jour, Suppr pour retirer. */
    function clavier(e, c0) {
      var c = bus.obtenir("planning", c0.id) || c0;
      var d = L.lireHeure(c.debut), f = L.lireHeure(c.fin), k = e.key, sens = k === "ArrowRight" ? 1 : k === "ArrowLeft" ? -1 : 0, ch = null, texte;
      if (k === "Enter" || k === " ") { e.preventDefault(); ouvrir(c); return; }
      if (k === "Delete" || k === "Backspace") { e.preventDefault(); bus.supprimer("planning", c.id); B.toast("Créneau supprimé.", { type: "info", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } }); return; }
      if (k === "ArrowUp" || k === "ArrowDown") {
        e.preventDefault();
        var i = jours.indexOf(c.jour) + (k === "ArrowDown" ? 1 : -1);
        if (i < 0 || i > 6 || chevauche(c.membre, jours[i], d, f, c.id)) { return; }
        ch = { jour: jours[i] }; texte = nomMembre(c.membre) + " : " + S.jourTexte(jours[i]) + ", " + c.debut + "–" + c.fin;
      } else if (sens) {
        e.preventDefault();
        var dd = d, ff = f, pas = sens * PAS_PLANNING;
        if (e.shiftKey) { ff = Math.max(d + MIN_BLOC, Math.min(FIN_MAX, Math.min(d + MAX_BLOC, f + pas))); }
        else if (e.altKey) { dd = Math.min(f - MIN_BLOC, Math.max(ax.debut, Math.max(f - MAX_BLOC, d + pas))); }
        else { dd = d + pas; ff = f + pas; if (dd < ax.debut || ff > FIN_MAX) { return; } }
        if (chevauche(c.membre, c.jour, dd, ff, c.id)) { return; }
        ch = { debut: L.heure(dd), fin: L.heure(ff) }; texte = nomMembre(c.membre) + " : " + L.heure(dd) + " à " + L.heure(ff);
      }
      if (!ch) { return; }
      blocAFocaliser = c.id;
      bus.modifier("planning", c.id, ch);
      annonceEnAttente = texte;
    }
    /* Création : trace à la souris (collaborateur sélectionné), clic (fenêtre), ou dépôt d'un nom glissé depuis le plateau. */
    function installerPiste(piste, jour) {
      piste.addEventListener("pointerdown", function (e) {
        if (e.target !== piste && !(e.target.classList && e.target.classList.contains("b-pl__ferme"))) { return; }
        if (e.button != null && e.button !== 0) { return; }
        e.preventDefault();
        var ancre = xVersMinutes(piste, e.clientX), a = ancre, x0 = e.clientX, fantome = null, bouge = false, fin = a + DEFAUT_BLOC;
        if (piste.setPointerCapture) { try { piste.setPointerCapture(e.pointerId); } catch (err) { /* facultatif */ } }
        function maj(ev) {
          if (Math.abs(ev.clientX - x0) > 6) { bouge = true; }
          if (!bouge || !chipArme) { return; }
          var b = xVersMinutes(piste, ev.clientX), d = Math.min(ancre, b), f = Math.max(ancre, b);
          f = Math.min(FIN_MAX, Math.max(d + MIN_BLOC, Math.min(f, d + MAX_BLOC))); fin = f;
          if (!fantome) { fantome = el("div", { classe: "b-bloc b-bloc--fantome", "aria-hidden": "true" }); var t = teinteMembre(chipArme); if (t != null) { fantome.style.setProperty("--h", String(t)); } piste.appendChild(fantome); fantome.style.top = "5px"; }
          placer(fantome, d, f); fantome.textContent = L.heure(d) + "–" + L.heure(f); a = d;
        }
        function haut(ev) {
          piste.removeEventListener("pointermove", maj); piste.removeEventListener("pointerup", haut); piste.removeEventListener("pointercancel", haut);
          if (fantome && fantome.parentNode) { fantome.parentNode.removeChild(fantome); }
          var d = Math.max(ax.debut, Math.min(a, FIN_MAX - MIN_BLOC)), f = bouge && chipArme ? fin : Math.min(FIN_MAX, d + DEFAUT_BLOC);
          if (ev.type === "pointercancel") { return; }
          if (chipArme) {
            if (chevauche(chipArme, jour, d, f)) { B.toast(nomMembre(chipArme) + " a déjà un créneau qui chevauche ces horaires.", { type: "alerte" }); return; }
            ajouterBloc(chipArme, jour, d, f); toastBloc(null, nomMembre(chipArme) + " : " + L.heure(d) + "–" + L.heure(f) + " le " + S.jourTexte(jour) + ".");
          } else { B.toast("Choisissez d'abord un collaborateur au-dessus de la frise, puis cliquez ou tracez ses horaires.", { type: "info" }); }
        }
        piste.addEventListener("pointermove", maj); piste.addEventListener("pointerup", haut); piste.addEventListener("pointercancel", haut);
      });
      piste.addEventListener("dragover", function (e) { e.preventDefault(); piste.classList.add("b-pl__piste--cible"); });
      piste.addEventListener("dragleave", function () { piste.classList.remove("b-pl__piste--cible"); });
      piste.addEventListener("drop", protege("dépôt planning", function (e) {
        e.preventDefault(); piste.classList.remove("b-pl__piste--cible");
        var t = e.dataTransfer.getData("text/plain") || "";
        if (t.indexOf("pl-membre:") !== 0) { return; }
        var qui = t.slice(10), d = Math.max(ax.debut, Math.min(xVersMinutes(piste, e.clientX), FIN_MAX - MIN_BLOC)), f = Math.min(FIN_MAX, d + DEFAUT_BLOC);
        if (chevauche(qui, jour, d, f)) { B.toast(nomMembre(qui) + " a déjà un créneau qui chevauche ces horaires.", { type: "alerte" }); return; }
        ajouterBloc(qui, jour, d, f); toastBloc(null, nomMembre(qui) + " : " + L.heure(d) + "–" + L.heure(f) + " le " + S.jourTexte(jour) + ".");
      }));
    }

    jours.forEach(function (j, ji) {
      var du = creneaux.filter(function (c) { return c.jour === j && L.lireHeure(c.debut) != null && L.lireHeure(c.fin) != null; }).sort(function (x, y) { return L.lireHeure(x.debut) - L.lireHeure(y.debut) || (x.membre < y.membre ? -1 : 1); });
      var fins = [], voies = {};
      du.forEach(function (c) {
        var d = L.lireHeure(c.debut), v = 0;
        while (fins[v] != null && fins[v] > d) { v++; }
        fins[v] = L.lireHeure(c.fin); voies[c.id] = v;
      });
      var nbVoies = Math.max(1, fins.length), tranches = lireTranches(heuresResto[ji]);
      var piste = el("div", { classe: "b-pl__piste" + (tranches.length ? "" : " b-pl__piste--ferme"), "data-jour": j, style: { height: (nbVoies * HAUT_VOIE + 10) + "px" } });
      (function () {
        var cur = ax.debut, ferme = [];
        tranches.slice().sort(function (x, y) { return x[0] - y[0]; }).forEach(function (t) { var a = Math.max(t[0], ax.debut), z = Math.min(t[1], ax.fin); if (z <= a) { return; } if (a > cur) { ferme.push([cur, a]); } cur = Math.max(cur, z); });
        if (cur < ax.fin) { ferme.push([cur, ax.fin]); }
        ferme.forEach(function (t) { piste.appendChild(el("div", { classe: "b-pl__ferme", "aria-hidden": "true", style: { left: ((t[0] - ax.debut) / plage * 100) + "%", width: ((t[1] - t[0]) / plage * 100) + "%" } })); });
      }());
      if (j === auj && maintenant >= ax.debut && maintenant <= ax.fin) { piste.appendChild(el("div", { classe: "b-pl__maintenant", "aria-hidden": "true", title: "Maintenant", style: { left: ((maintenant - ax.debut) / plage * 100) + "%" } })); }
      du.forEach(function (c) { piste.appendChild(blocEl(c, voies[c.id])); });
      pistes.push(piste); installerPiste(piste, j);
      var totalJour = du.filter(function (c) { return c.membre !== OUVERT; }).reduce(function (t, c) { return t + S.dureeCreneau(c); }, 0);
      frise.appendChild(el("div", { classe: "b-pl__rangee", "data-jour": j }, [
        el("div", { classe: "b-pl__jour" + (j === auj ? " b-pl__jour--auj" : "") }, [el("strong", { texte: S.jourTexte(j, true) }), el("span", { classe: "b-pl__jour-ouvert", texte: tranchesTexte(tranches) }), el("span", { classe: "b-pl__jour-total b-chiffres", texte: totalJour ? S.heuresTexte(totalJour) + " prévues" : "" })]),
        piste
      ]));
    });
    zone.appendChild(frise);
    zone.appendChild(annonce);
    if (annonceEnAttente) { var tA = annonceEnAttente; annonceEnAttente = null; setTimeout(function () { annonce.textContent = tA; }, 60); }
    if (blocAFocaliser) {
      var cible = frise.querySelector('[data-creneau="' + blocAFocaliser + '"]'); blocAFocaliser = null;
      if (cible) { setTimeout(function () { cible.focus(); }, 0); }
    }
    if (alertes.length) {
      zone.appendChild(el("section", { classe: "b-carte b-svc-bloc", "data-b-alertes-planning": String(alertes.length), role: "status" }, [el("h2", { classe: "b-carte__titre", texte: "Temps de travail à vérifier" })].concat([el("ul", { classe: "b-svc-liste" }, alertes.map(function (a) { return el("li", { texte: nomMembre(a.membre) + " : " + a.texte + "." }); })), el("p", { classe: "b-svc-note", texte: "Repères : 10 h par jour, 48 h par semaine. Ce n'est pas un avis juridique : vérifiez avec votre convention collective." })])));
    }
  }
  var DEF_EQUIPE = {
    champs: [{ id: "nom", libelle: "Nom", valeur: function (m) { return m.nom; } }, { id: "role", libelle: "Rôle", valeur: function (m) { return roleLibelle(m.role); } }, { id: "courriel", libelle: "Courriel", valeur: function (m) { return m.courriel; } }],
    filtres: [{ id: "actifs", libelle: "Actifs", groupe: "etat", test: function (m) { return m.actif !== false; } }, { id: "inactifs", libelle: "Désactivés", groupe: "etat", test: function (m) { return m.actif === false; } }],
    regroupements: [{ id: "role", libelle: "Rôle", cle: function (m) { return m.role; }, libelleCle: roleLibelle }]
  };
  function nouveauMembre() {
    var m = V.modale({ titre: "Nouveau membre", id: "membre" });
    var n = el("input", { classe: "b-saisie", type: "text", id: "b-mb-nom", maxlength: "60", "data-champ": "nom" }), c = el("input", { classe: "b-saisie", type: "email", id: "b-mb-courriel", maxlength: "80", "data-champ": "courriel" });
    var r = el("select", { classe: "b-selection", id: "b-mb-role", "data-champ": "role" }, S.ROLES.map(function (o) { return el("option", { value: o.id, texte: o.libelle }); }));
    r.value = "caisse";
    var erreur = el("p", { classe: "b-champ__erreur", role: "alert", hidden: true, "data-b-erreur-membre": "" });
    m.corps.appendChild(el("div", { classe: "b-svc-champs" }, [el("label", { "for": "b-mb-nom", texte: "Nom" }), n, el("label", { "for": "b-mb-courriel", texte: "Courriel" }), c, el("label", { "for": "b-mb-role", texte: "Rôle" }), r]));
    m.corps.appendChild(erreur);
    function creer() {
      var nom = n.value.replace(/^\s+|\s+$/g, "");
      if (!nom) { erreur.textContent = "Indiquez un nom."; erreur.hidden = false; return; }
      if (c.value && !L.validerCourriel(c.value)) { erreur.textContent = "Ce courriel n'est pas valide."; erreur.hidden = false; return; }
      var id = "M-" + (bus.tous("equipe").length + 1 + Math.floor(Date.now() % 1000));
      bus.ajouter("equipe", { id: id, nom: nom, role: r.value, courriel: c.value, actif: true, historique: [{ t: Date.now(), texte: "Membre ajouté à l'équipe", auteur: "Vous" }] });
      m.fermer();
      B.toast(nom + " rejoint l'équipe.", { type: "succes", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } });
      Log.naviguer("#/equipe/membres/" + id);
    }
    m.actions.appendChild(bouton("Annuler", { fn: function () { m.fermer(); } }));
    m.actions.appendChild(bouton("Créer le membre", { action: true, test: "creer-membre", fn: creer }));
    n.focus();
  }
  function membresVue(zone, route) {
    Log.poserFil([{ libelle: "Équipe", href: "#/equipe" }, { libelle: "Membres" }]);
    var etat = L.texteVersEtat(route.requete), liste = L.filtrer(bus.tous("equipe"), DEF_EQUIPE, etat, {}), creneaux = bus.tous("planning").filter(function (c) { return S.joursSemaine(S.lundi(new Date(), 0)).indexOf(c.jour) >= 0; });
    var colonnes = [
      { id: "nom", libelle: "Nom", valeur: function (m) { return m.nom; }, rendu: function (m) { return el("span", { classe: "b-svc-personne" }, [V.avatar(m.nom), el("strong", { texte: m.nom })]); } },
      { id: "role", libelle: "Rôle", valeur: function (m) { return roleLibelle(m.role); } },
      { id: "courriel", libelle: "Courriel", valeur: function (m) { return m.courriel; } },
      { id: "heures", libelle: "Cette semaine", type: "nombre", valeur: function (m) { return S.totalSemaine(creneaux, m.id); }, rendu: function (m) { return el("span", { classe: "b-chiffres", texte: S.heuresTexte(S.totalSemaine(creneaux, m.id)) }); } },
      { id: "etat", libelle: "État", valeur: function (m) { return m.actif === false ? 1 : 0; }, rendu: function (m) { return m.actif === false ? el("span", { classe: "b-pastille", texte: "Désactivé" }) : el("span", { classe: "b-pastille b-pastille--prete", texte: "Actif" }); } }
    ];
    var tri = bus.prefs.lire("tri:equipe", { col: "nom", sens: "asc" }), col = colonnes.filter(function (c) { return c.id === tri.col; })[0] || colonnes[0];
    zone.appendChild(V.panneauControle({
      titre: "Membres", def: DEF_EQUIPE, etat: etat, cleFavoris: "equipe", placeholder: "Rechercher un nom, un rôle…",
      surChange: function (e) { Log.naviguer(Log.adresse("equipe", ["membres"], L.etatVersTexte(e))); },
      actions: [bouton("Nouveau membre", { action: true, petit: true, test: "nouveau-membre", fn: nouveauMembre })], compteur: A.nombre(liste.length, "membre")
    }));
    zone.appendChild(V.liste({ cle: "equipe", colonnes: colonnes, id: function (m) { return m.id; }, groupes: L.regrouper(L.trier(liste, col.valeur, tri.sens), DEF_EQUIPE, etat.groupe, {}), tri: tri, surTri: function (t) { bus.prefs.ecrire("tri:equipe", t); }, surOuvrir: function (m) { Log.naviguer("#/equipe/membres/" + m.id); } }));
  }
  function boutonsMembre(m, creneaux, droits) {
    var r = racine.PelyoRH.resume(m), b = [{ id: "heures", valeur: Math.round(S.totalSemaine(creneaux, m.id) / 60), libelle: "heures cette semaine", icone: "horloge", href: "#/equipe" }];
    if (r) {
      b.push({ id: "net", valeur: racine.PelyoPaie.euros(r.net).replace(/\u00a0€/, " €"), libelle: "net mensuel estimé", icone: "liste", href: Log.adresse("equipe", ["membres", m.id], "o=remuneration") });
      b.push({ id: "conformite", valeur: r.conformite.ok + "/" + r.conformite.total, libelle: "formalités en règle", icone: "liste", href: Log.adresse("equipe", ["membres", m.id], "o=conformite") });
      if (r.sup > 0) { b.push({ id: "sup", valeur: "+" + r.sup + " h", libelle: "heures supp. ce mois", icone: "horloge", href: Log.adresse("equipe", ["membres", m.id], "o=paie") }); }
    } else { b.push({ id: "droits", valeur: droits[m.role].length, libelle: "apps accessibles", icone: "liste", href: "#/equipe/droits" }); }
    return b;
  }
  function ficheMembre(zone, id, route) {
    route = route || { requete: "", chemin: [] };
    var m = bus.obtenir("equipe", id);
    if (!m) { Log.poserFil([{ libelle: "Équipe", href: "#/equipe" }, { libelle: "Introuvable" }]); B.etatVide(zone, { picto: "recherche", titre: "Ce membre n'existe pas" }); return; }
    Log.poserFil([{ libelle: "Équipe", href: "#/equipe" }, { libelle: "Membres", href: "#/equipe/membres" }, { libelle: m.nom }]);
    var creneaux = bus.tous("planning").filter(function (c) { return c.membre === m.id && S.joursSemaine(S.lundi(new Date(), 0)).indexOf(c.jour) >= 0; });
    var droits = S.normaliserDroits(bus.prefs.lire("equipe:droits", null));
    var dernierPatron = m.role === "patron" && bus.tous("equipe").filter(function (x) { return x.role === "patron" && x.actif !== false; }).length < 2;
    zone.appendChild(el("div", { classe: "b-form" }, [
      el("div", { classe: "b-form__entete" }, [lien("Membres", "#/equipe/membres", "b-bouton b-bouton--petit b-bouton--discret")]),
      el("div", { classe: "b-form__barre" }, [el("div", { classe: "b-form__actions" }, [bouton(m.actif === false ? "Réactiver" : "Désactiver", { danger: m.actif !== false, desactive: dernierPatron, titre: dernierPatron ? "Il faut toujours un patron actif" : null, test: "bascule-actif", fn: function () {
        bus.modifier("equipe", m.id, { actif: m.actif === false }, { libelles: { actif: "Actif" }, formats: { actif: ouiNon } });
        B.toast(m.nom + (m.actif === false ? " est réactivé." : " est désactivé : il n'apparaît plus au planning."), { type: "info", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } });
      } })])]),
      el("div", { classe: "b-carte b-fiche" }, [
        el("div", { classe: "b-fiche__tete" }, [el("div", { classe: "b-fiche__titre" }, [el("p", { classe: "b-fiche__sur", texte: "Membre · " + roleLibelle(m.role) }), el("h1", { classe: "b-entete__titre", texte: m.nom })]),
          V.boutonsIntelligents(boutonsMembre(m, creneaux, droits))]),
        racine.PelyoRH.corps(m, route, { roleLibelle: roleLibelle, droits: droits, dernierPatron: dernierPatron, creneaux: creneaux })
      ])
    ]));
  }
  function droitsVue(zone) {
    Log.poserFil([{ libelle: "Équipe", href: "#/equipe" }, { libelle: "Rôles et droits" }]);
    var droits = S.normaliserDroits(bus.prefs.lire("equipe:droits", null));
    zone.appendChild(A.entete("Rôles et droits", "Cochez les apps que chaque rôle peut ouvrir. Le patron garde tout : on ne peut pas se verrouiller dehors."));
    zone.appendChild(note("Démonstration : ces droits sont enregistrés, mais ne bloquent pas encore l'accès dans ce logiciel (les vrais comptes arrivent avec la connexion).", "droits"));
    var t = el("table", { classe: "b-tableau b-droits", "data-b-droits": String(S.ROLES.length) });
    t.appendChild(el("thead", {}, [el("tr", {}, [el("th", { scope: "col", texte: "App" })].concat(S.ROLES.map(function (r) { return el("th", { scope: "col", texte: r.libelle }); })))]));
    t.appendChild(el("tbody", {}, S.APPS_DROITS.map(function (appId) {
      var d = Log.definition(appId);
      return el("tr", { "data-app": appId }, [el("th", { scope: "row", texte: d ? d.nom : appId })].concat(S.ROLES.map(function (r) {
        var c = el("input", { type: "checkbox", "aria-label": r.libelle + " : " + (d ? d.nom : appId), "data-droit": r.id + ":" + appId, disabled: r.id === "patron" ? true : null });
        c.checked = droits[r.id].indexOf(appId) >= 0;
        c.addEventListener("change", protege("droit", function () {
          var avant = bus.prefs.lire("equipe:droits", null), neuf = S.normaliserDroits(avant);
          neuf[r.id] = c.checked ? neuf[r.id].concat([appId]) : neuf[r.id].filter(function (x) { return x !== appId; });
          bus.prefs.ecrire("equipe:droits", neuf);
          B.toast(r.libelle + " : " + (d ? d.nom : appId) + (c.checked ? " accordé." : " retiré."), { type: "info", action: { libelle: "Annuler", fn: function () { bus.prefs.ecrire("equipe:droits", avant); } } });
        }));
        return el("td", {}, [c]);
      })));
    })));
    zone.appendChild(el("div", { classe: "b-carte b-svc-tableau-cadre" }, [t]));
  }
  function journalVue(zone, route) {
    Log.poserFil([{ libelle: "Équipe", href: "#/equipe" }, { libelle: "Journal" }]);
    var tout = S.journal({ commandes: bus.tous("commandes"), clients: bus.tous("clients"), stock: bus.tous("stock"), carte: bus.tous("carte"), equipe: bus.tous("equipe"), livreurs: bus.tous("livreurs"), appels: bus.tous("appels") });
    var auteurs = [], q = "", qui = "";
    tout.forEach(function (j) { if (auteurs.indexOf(j.auteur) < 0) { auteurs.push(j.auteur); } });
    auteurs.sort();
    zone.appendChild(A.entete("Journal : qui a fait quoi", "Chaque changement garde son auteur et son heure."));
    var recherche = el("input", { classe: "b-saisie", type: "search", placeholder: "Rechercher dans le journal…", "aria-label": "Rechercher dans le journal", "data-b-journal-recherche": "", "data-focus": "journal-recherche" });
    var choix = el("select", { classe: "b-selection", "aria-label": "Filtrer par auteur", "data-b-journal-auteur": "" }, [el("option", { value: "", texte: "Tous les auteurs" })].concat(auteurs.map(function (a) { return el("option", { value: a, texte: a }); })));
    var cadre = el("div", { classe: "b-carte b-svc-tableau-cadre", "data-b-journal": "" });
    function lien_(j) { return j.col === "commandes" ? "#/commandes/" + j.id : j.col === "clients" ? "#/clients/" + j.id : j.col === "stock" ? "#/stock/" + j.id : j.col === "carte" ? "#/cuisine/carte/" + j.id : j.col === "equipe" ? "#/equipe/membres/" + j.id : j.col === "appels" ? "#/telephone/appels/" + j.id : "#/livraison/livreurs"; }
    function dessiner() {
      var n = L.normaliser(q), liste = tout.filter(function (j) { return (!qui || j.auteur === qui) && (!n || L.normaliser(j.texte + " " + j.objet).indexOf(n) >= 0); }).slice(0, 120);
      vider(cadre);
      if (!liste.length) { B.etatVide(cadre, { picto: "recherche", fantome: "liste", titre: "Rien dans le journal", texte: "Aucune entrée ne correspond." }); return; }
      cadre.appendChild(el("table", { classe: "b-tableau b-svc-tableau" }, [el("thead", {}, [el("tr", {}, ["Quand", "Qui", "Quoi", "Sur"].map(function (t) { return el("th", { scope: "col", texte: t }); }))]),
        el("tbody", {}, liste.map(function (j) { return el("tr", {}, [el("td", { texte: Log.quand(j.t) }), el("td", { texte: j.auteur }), el("td", { texte: j.texte }), el("td", {}, [lien(j.objet, lien_(j), "b-lien")])]); }))]));
      if (tout.length > 120) { cadre.appendChild(note("Les 120 entrées les plus récentes sur " + tout.length + ".")); }
    }
    recherche.addEventListener("input", function () { q = recherche.value; dessiner(); });
    choix.addEventListener("change", function () { qui = choix.value; dessiner(); });
    zone.appendChild(el("div", { classe: "b-ligne-outils b-svc-filtres" }, [recherche, choix]));
    zone.appendChild(cadre);
    dessiner();
  }
  Log.app({
    id: "equipe",
    menu: enService(function (route) {
      var vue = route.chemin[0] || "planning";
      return [{ groupe: "Équipe" }, { libelle: "Planning", href: "#/equipe", actif: vue === "planning" }, { libelle: "Membres", href: "#/equipe/membres", actif: vue === "membres", compteur: bus.tous("equipe").length }, { libelle: "Employés et liens", href: "#/equipe/publication", actif: vue === "publication" },
        { groupe: "Paie" }, { libelle: "Paie du mois", href: "#/equipe/paie", actif: vue === "paie" }, { libelle: "Paramètres de paie", href: "#/equipe/parametres-paie", actif: vue === "parametres-paie" },
        { groupe: "Droits" }, { libelle: "Rôles et droits", href: "#/equipe/droits", actif: vue === "droits" }, { libelle: "Journal", href: "#/equipe/journal", actif: vue === "journal" }];
    }),
    partiel: enService(function (zone, route) {
      var vue = route.chemin[0] || "planning";
      if (vue === "membres" && route.chemin[1] && zone.querySelector(".b-rh") && !zone.querySelector("[data-b-modale]")) {
        var foc = doc.activeElement && doc.activeElement.getAttribute ? doc.activeElement.getAttribute("data-focus") : null;
        var tf = el("div"); ficheMembre(tf, route.chemin[1], route);
        if (!tf.querySelector(".b-rh")) { return false; }
        while (zone.firstChild) { zone.removeChild(zone.firstChild); }
        while (tf.firstChild) { zone.appendChild(tf.firstChild); }
        if (foc) { var cible = zone.querySelector('[data-focus="' + foc + '"]'); if (cible && cible.focus) { cible.focus(); } }
        return true;
      }
      if (vue !== "planning" || !zone.querySelector(".b-pl") || zone.querySelector("[data-b-modale]")) { return false; }
      var tmp = el("div");
      planningVue(tmp, route);
      var vieux = Array.prototype.slice.call(zone.children), neufs = Array.prototype.slice.call(tmp.children), i;
      for (i = 1; i < neufs.length; i++) { if (vieux[i]) { zone.replaceChild(neufs[i], vieux[i]); } else { zone.appendChild(neufs[i]); } }
      for (i = vieux.length - 1; i >= neufs.length; i--) { zone.removeChild(vieux[i]); }
      return true;
    }),
    rendre: enService(function (zone, route) {
      var vue = route.chemin[0] || "planning";
      if (vue === "membres" && route.chemin[1]) { ficheMembre(zone, route.chemin[1], route); } else if (vue === "publication") { racine.PelyoPublication.page(zone); } else if (vue === "paie") { racine.PelyoRH.paieVue(zone, route); } else if (vue === "parametres-paie") { racine.PelyoRH.parametresVue(zone); } else if (vue === "membres") { membresVue(zone, route); } else if (vue === "droits") { droitsVue(zone); } else if (vue === "journal") { journalVue(zone, route); } else { planningVue(zone, route); }
    })
  });

  /* =====================================================================
     6. FINANCE : synthèse, ventes, TVA, export comptable
     ===================================================================== */
  function donneesFinance() {
    var cmds = bus.tous("commandes"), taux = S.lireTaux(resto().tva), serie = S.serieJours(14, D.jour(), cmds);
    return { cmds: cmds, taux: taux, serie: serie, semaine: S.comparerSemaines(D.jour(), cmds) };
  }
  function barresH(lignes, vide) {
    if (!lignes.length) { return el("p", { classe: "b-svc-faible", texte: vide }); }
    var max = Math.max.apply(null, lignes.map(function (x) { return x.valeur; })) || 1;
    return el("ul", { classe: "b-fin__barres" }, lignes.map(function (x) {
      return el("li", { classe: "b-fin__barre" }, [
        el("span", { classe: "b-fin__barre-nom", texte: x.libelle }),
        el("span", { classe: "b-fin__piste", "aria-hidden": "true" }, [el("span", { classe: "b-fin__rempli", style: { width: Math.max(2, Math.round(x.valeur / max * 100)) + "%" } })]),
        el("span", { classe: "b-fin__barre-val b-chiffres", texte: x.texte })
      ]);
    }));
  }
  function blocFin(titre, enfants, test) { return el("section", { classe: "b-fin__bloc", "data-b-fin": test || null }, [el("h2", { classe: "b-fin__titre", texte: titre })].concat(enfants)); }
  function syntheseFinance(zone, route) {
    Log.poserFil([{ libelle: "Finance", href: "#/finance" }, { libelle: "Synthèse" }]);
    var m = /(?:^|&)p=(7|14|30)(?:&|$)/.exec(route && route.requete || ""), n = m ? Number(m[1]) : 14;
    var f = donneesFinance(), cmds = f.cmds, ca = S.chiffreAffaires(cmds), nb = cmds.length, panier = nb ? Math.round(ca / nb) : 0, sem = f.semaine;
    var longue = S.serieJours(2 * n, D.jour(), cmds), serie = longue.slice(n), avant = longue.slice(0, n);
    function somme(t) { return t.reduce(function (x, y) { return x + y.ca; }, 0); }
    var total = somme(serie), totalAvant = somme(avant), pct = totalAvant ? Math.round((total - totalAvant) / totalAvant * 1000) / 10 : null, ven = S.ventiler(total, f.taux);
    var meilleur = serie.reduce(function (b, x) { return x.ca > b.ca ? x : b; }, serie[0]);
    zone.appendChild(A.entete("Finance", "Où en est la boîte : chiffre d'affaires, ce qui le fait, et ce qui est encaissé.",
      segments("Période", [["7", "7 jours"], ["14", "14 jours"], ["30", "30 jours"]], String(n), function (v) { Log.naviguer(Log.adresse("finance", [], "p=" + v)); })));
    zone.appendChild(el("section", { classe: "b-fin__hero", "data-b-fin": "hero", "data-b-periode": String(n) }, [
      el("div", {}, [
        el("p", { classe: "b-fin__sur", texte: "Chiffre d'affaires TTC · " + n + " derniers jours" }),
        el("p", { classe: "b-fin__grand b-chiffres", "data-b-fin-total": String(total), texte: L.euros(total) }),
        V.tendance({ pct: pct, libelle: "contre les " + n + " jours d'avant" }),
        el("p", { classe: "b-fin__ht b-texte-doux", texte: "HT " + L.euros(ven.ht) + " · TVA " + L.euros(ven.tva) + " (" + String(f.taux).replace(".", ",") + " %)" })
      ]),
      el("div", { classe: "b-svc-kpis b-fin__kpis" }, [
        carteKpi("Aujourd'hui (TTC)", L.euros(ca), A.nombre(nb, "commande"), "ca-jour"),
        carteKpi("Panier moyen", L.euros(panier), "TTC, toutes commandes", "panier"),
        carteKpi("Semaine en cours", L.euros(sem.cette), "sur " + A.nombre(sem.jours, "jour") + " depuis lundi", "semaine", null, { pct: sem.pct, libelle: "contre la semaine d'avant" }),
        carteKpi("Meilleur jour", L.euros(meilleur.ca), S.jourTexte(meilleur.jour), "meilleur")
      ])
    ]));
    zone.appendChild(V.courbe({
      legende: "Chiffre d'affaires TTC par jour, " + n + " derniers jours, comparé aux " + n + " jours d'avant",
      donnees: serie.map(function (x, i) { return { libelle: S.jourTexte(x.jour, true).slice(0, 3) + " " + x.jour.slice(8), valeur: Math.round(x.ca / 100), precedent: Math.round(avant[i].ca / 100), titre: S.jourTexte(x.jour) + " : " + L.euros(x.ca) + " (avant : " + L.euros(avant[i].ca) + ")", actuel: !!x.aujourdhui }; }),
      format: function (v) { return v + " €"; }, formatAxe: function (v) { return v + " €"; }
    }));
    zone.appendChild(el("p", { classe: "b-fin__legende b-texte-doux" }, [el("span", { classe: "b-fin__trait b-fin__trait--now" }), " Cette période   ", el("span", { classe: "b-fin__trait b-fin__trait--avant" }), " Période d'avant   ·   Aujourd'hui vient des commandes de la démonstration ; les jours précédents sont fictifs."]));
    var canaux = S.parCanal(cmds), produits = S.parProduit(cmds).slice(0, 5), pay = S.parModePaiement(cmds), ia = S.apportIA(bus.tous("appels"), cmds), caTot = ca || 1;
    zone.appendChild(el("div", { classe: "b-fin__grille" }, [
      blocFin("Par canal · aujourd'hui", [barresH(canaux.map(function (x) { return { libelle: x.canal, valeur: x.ca, texte: L.euros(x.ca) + " · " + Math.round(x.ca / caTot * 100) + " %" }; }), "Aucune commande aujourd'hui.")], "canaux"),
      blocFin("Produits les plus vendus · aujourd'hui", [barresH(produits.map(function (x) { return { libelle: x.produit, valeur: x.ca, texte: L.euros(x.ca) + " · " + x.quantite + " vendus" }; }), "Aucune vente aujourd'hui.")], "produits"),
      blocFin("Encaissements · aujourd'hui", [
        barresH(pay.modes.map(function (x) { return { libelle: x.libelle, valeur: x.montant, texte: L.euros(x.montant) + " · " + A.nombre(x.commandes, "commande") }; }), "Aucun règlement enregistré pour l'instant."),
        el("p", { classe: "b-fin__reste", "data-b-reste": String(pay.reste), texte: pay.restant ? L.euros(pay.reste) + " restent à encaisser sur " + A.nombre(pay.restant, "commande") + "." : "Tout est encaissé." }),
        el("p", { classe: "b-svc-faible", texte: "Les règlements se saisissent depuis la fiche d'une commande. Avec la caisse, ils arriveront seuls." })
      ], "encaissements"),
      blocFin("Téléphone IA · aujourd'hui", [
        el("div", { classe: "b-fin__chiffres" }, [
          el("p", {}, [el("strong", { classe: "b-chiffres", texte: String(ia.appels) }), el("span", { texte: " appels reçus" })]),
          el("p", {}, [el("strong", { classe: "b-chiffres", texte: ia.taux + " %" }), el("span", { texte: " deviennent une commande" })]),
          el("p", {}, [el("strong", { classe: "b-chiffres", texte: L.euros(ia.ca) }), el("span", { texte: " de commandes prises par l'IA" })]),
          el("p", {}, [el("strong", { classe: "b-chiffres", texte: String(ia.arappeler) }), el("span", { texte: " appels perdus à rappeler" })])
        ]),
        el("p", { classe: "b-svc-faible", texte: "Appels simulés tant que le numéro n'est pas branché." })
      ], "ia")
    ]));
    var retenus = (bus.prefs.lire("finance:souhaits", []) || []).length;
    zone.appendChild(el("section", { classe: "b-fin__suite", "data-b-fin": "suite" }, [
      el("div", {}, [el("strong", { texte: "D'autres chiffres viendront de la caisse et de l'IA." }), el("p", { classe: "b-texte-doux", texte: "Marge par plat, écart de caisse, masse salariale… Choisissez ceux qui comptent pour vous" + (retenus ? " (" + A.nombre(retenus, "chiffre") + " retenu" + (retenus > 1 ? "s" : "") + ")" : "") + "." })]),
      lien("Choisir les chiffres", "#/finance/sources", "b-bouton")
    ]));
  }
  /* Catalogue des chiffres possibles : le patron coche ceux qui lui servent, on s'en sert pour décider quoi construire. */
  function sourcesFinance(zone) {
    Log.poserFil([{ libelle: "Finance", href: "#/finance" }, { libelle: "Sources des chiffres" }]);
    var retenus = bus.prefs.lire("finance:souhaits", []) || [], groupes = [];
    S.STATS_CATALOGUE.forEach(function (x) { if (groupes.indexOf(x.groupe) < 0) { groupes.push(x.groupe); } });
    var compte = el("span", { classe: "b-chiffres", "data-b-souhaits": String(retenus.length), texte: A.nombre(retenus.length, "chiffre") + " retenu" + (retenus.length > 1 ? "s" : "") });
    zone.appendChild(A.entete("Sources des chiffres", "Tout ce que la caisse, l'IA et le logiciel peuvent nous donner. Cochez ceux qui vous servent vraiment : on construira dans cet ordre.",
      el("div", { classe: "b-ligne-outils" }, [compte, bouton("Copier ma liste", { petit: true, test: "copier-souhaits", fn: function () {
        var ids = bus.prefs.lire("finance:souhaits", []) || [], txt = S.STATS_CATALOGUE.filter(function (x) { return ids.indexOf(x.id) >= 0; }).map(function (x) { return "- " + x.nom + " (" + S.STATS_STATUTS[x.statut].toLowerCase() + ")"; }).join("\n");
        if (!txt) { B.toast("Rien de coché pour l'instant.", { type: "info" }); return; }
        try { racine.navigator.clipboard.writeText(txt); B.toast("Liste copiée.", { type: "succes" }); } catch (e) { B.toast("Copie impossible ici : recopiez la liste à la main.", { type: "alerte" }); }
      } })])));
    zone.appendChild(el("p", { classe: "b-fin__legende b-texte-doux", texte: "Disponible : déjà calculé avec vos commandes. À renseigner : il manque une donnée que vous saisissez (coûts, taux horaires). Avec la caisse ou l'IA : dès que ces branchements existent." }));
    groupes.forEach(function (g) {
      var liste = el("ul", { classe: "b-fin__catalogue" });
      S.STATS_CATALOGUE.filter(function (x) { return x.groupe === g; }).forEach(function (x) {
        var oui = retenus.indexOf(x.id) >= 0;
        var b = el("button", { type: "button", classe: "b-fin__etoile", "aria-pressed": oui ? "true" : "false", "aria-label": (oui ? "Retirer « " : "Retenir « ") + x.nom + " »", "data-b-souhait": x.id, "data-focus": "souhait-" + x.id,
          html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900 6.800 19.700l1-5.900L3.500 9.700l5.900-.8z"/></svg>' });
        b.addEventListener("click", function () {
          var cur = (bus.prefs.lire("finance:souhaits", []) || []).slice(), i = cur.indexOf(x.id);
          if (i >= 0) { cur.splice(i, 1); } else { cur.push(x.id); }
          bus.prefs.ecrire("finance:souhaits", cur); Log.rendre();
        });
        liste.appendChild(el("li", { classe: "b-fin__item" + (oui ? " b-fin__item--retenu" : ""), "data-b-stat": x.id }, [
          b, el("div", { classe: "b-fin__item-texte" }, [el("strong", { texte: x.nom }), el("span", { classe: "b-texte-doux", texte: x.utile })]),
          el("span", { classe: "b-etiquette b-fin__statut b-fin__statut--" + x.statut, texte: S.STATS_STATUTS[x.statut] })
        ]));
      });
      zone.appendChild(el("section", { classe: "b-fin__groupe" }, [el("h2", { classe: "b-fin__titre", texte: g }), liste]));
    });
  }
  function ventesFinance(zone) {
    Log.poserFil([{ libelle: "Finance", href: "#/finance" }, { libelle: "Ventes" }]);
    var cmds = bus.tous("commandes"), canaux = S.parCanal(cmds), produits = S.parProduit(cmds), ca = S.chiffreAffaires(cmds) || 1;
    zone.appendChild(A.entete("Ventes du jour", "Par canal et par produit, toutes taxes comprises."));
    zone.appendChild(el("h2", { classe: "b-svc-titre", texte: "Par canal" }));
    zone.appendChild(tableau([
      { libelle: "Canal", cle: "canal" }, { libelle: "Commandes", num: true, cle: "commandes" },
      { libelle: "Chiffre d'affaires", num: true, rendu: function (x) { return L.euros(x.ca); } }, { libelle: "Part", num: true, rendu: function (x) { return Math.round(x.ca / ca * 100) + " %"; } }
    ], canaux, { test: "canaux" }));
    zone.appendChild(el("h2", { classe: "b-svc-titre", texte: "Par produit" }));
    zone.appendChild(tableau([
      { libelle: "Produit", cle: "produit" }, { libelle: "Quantité", num: true, cle: "quantite" },
      { libelle: "Chiffre d'affaires", num: true, rendu: function (x) { return L.euros(x.ca); } }, { libelle: "Part", num: true, rendu: function (x) { return Math.round(x.ca / ca * 100) + " %"; } }
    ], produits, { test: "produits" }));
  }
  function tvaFinance(zone) {
    Log.poserFil([{ libelle: "Finance", href: "#/finance" }, { libelle: "TVA" }]);
    var f = donneesFinance(), sept = f.serie.slice(-7), jour = f.serie[f.serie.length - 1];
    function ligne(libelle, ttc) { var v = S.ventiler(ttc, f.taux); return { libelle: libelle, ht: v.ht, tva: v.tva, ttc: v.ttc }; }
    zone.appendChild(A.entete("TVA", "Ventilée au taux de la restauration réglé dans Réglages (" + String(f.taux).replace(".", ",") + " %)."));
    zone.appendChild(note("Un seul taux est appliqué à toute la carte (démonstration). À valider avec votre comptable avant tout usage réel : boissons alcoolisées, ventes à emporter et livraison peuvent avoir des taux différents.", "tva"));
    zone.appendChild(tableau([
      { libelle: "Période", cle: "libelle" }, { libelle: "CA HT", num: true, rendu: function (x) { return L.euros(x.ht); } },
      { libelle: "TVA " + String(f.taux).replace(".", ",") + " %", num: true, rendu: function (x) { return L.euros(x.tva); } }, { libelle: "CA TTC", num: true, rendu: function (x) { return L.euros(x.ttc); } }
    ], [ligne("Aujourd'hui", jour.ca), ligne("7 derniers jours", S.serieJours(7, D.jour(), f.cmds).reduce(function (t, x) { return t + x.ca; }, 0)), ligne("14 derniers jours", S.serieJours(14, D.jour(), f.cmds).reduce(function (t, x) { return t + x.ca; }, 0))], { test: "tva" }));
    zone.appendChild(el("p", { classe: "b-carte__texte" }, ["Changer le taux : ", lien("Réglages du restaurant", "#/reglages/restaurant", "b-lien"), "."]));
    void sept;
  }
  function exportFinance(zone) {
    Log.poserFil([{ libelle: "Finance", href: "#/finance" }, { libelle: "Export comptable" }]);
    var f = donneesFinance(), csv = S.exportComptable(f.serie, f.taux), nom = "pelyo-compta-" + D.jour() + ".csv";
    zone.appendChild(A.entete("Export pour le comptable", "Un fichier par période, une ligne par jour : date, commandes, HT, TVA, TTC."));
    zone.appendChild(note("Les jours avant aujourd'hui sont fictifs : cet export montre le format, pas des chiffres à déclarer.", "export"));
    zone.appendChild(el("div", { classe: "b-ligne-outils" }, [bouton("Télécharger l'export (14 jours)", { action: true, icone: "export", test: "telecharger-compta", fn: function () {
      Log.telecharger(nom, csv);
      B.toast("Export téléchargé : « " + nom + " ».", { type: "succes" });
    } })]));
    var lignes = csv.replace(/^﻿/, "").split("\r\n").filter(Boolean).map(function (l) { return l.split(";"); });
    zone.appendChild(el("h2", { classe: "b-svc-titre", texte: "Aperçu" }));
    zone.appendChild(tableau(lignes[0].map(function (t, i) { return { libelle: t, num: i > 0, rendu: function (r) { return r[i]; } }; }), lignes.slice(1), { test: "apercu-export" }));
  }
  Log.app({
    id: "finance",
    menu: enService(function (route) {
      var vue = route.chemin[0] || "synthese";
      return [{ groupe: "Finance" }, { libelle: "Synthèse", href: "#/finance", actif: vue === "synthese" }, { libelle: "Ventes du jour", href: "#/finance/ventes", actif: vue === "ventes" },
        { libelle: "TVA", href: "#/finance/tva", actif: vue === "tva" }, { groupe: "Comptable" }, { libelle: "Export comptable", href: "#/finance/export", actif: vue === "export" },
        { groupe: "Pilotage" }, { libelle: "Sources des chiffres", href: "#/finance/sources", actif: vue === "sources" }];
    }),
    rendre: enService(function (zone, route) {
      var vue = route.chemin[0] || "synthese";
      if (vue === "ventes") { ventesFinance(zone); } else if (vue === "tva") { tvaFinance(zone); } else if (vue === "export") { exportFinance(zone); } else if (vue === "sources") { sourcesFinance(zone); } else { syntheseFinance(zone, route); }
    })
  });

  /* =====================================================================
     7. TÉLÉPHONE IA : appels, annonce et voix, horaires et consignes
     ===================================================================== */
  var DEF_APPELS = {
    champs: [{ id: "appelant", libelle: "Appelant", valeur: function (a) { return a.clientNom; } }, { id: "resume", libelle: "Résumé", valeur: function (a) { return a.resume; } }, { id: "numero", libelle: "Numéro", valeur: function (a) { return a.numero; } }],
    filtres: [{ id: "commande", libelle: "Commande prise", groupe: "issue", test: function (a) { return a.issue === "commande"; } }, { id: "arappeler", libelle: "À rappeler", groupe: "issue", test: function (a) { return a.issue === "perdu" && !a.rappele; } },
      { id: "transfert", libelle: "Passés au gérant", groupe: "issue", test: function (a) { return a.issue === "transfert"; } }, { id: "info", libelle: "Renseignements", groupe: "issue", test: function (a) { return a.issue === "info"; } }],
    regroupements: [{ id: "issue", libelle: "Issue", cle: function (a) { return a.issue; }, libelleCle: function (k) { return S.issue(k).libelle; }, ordre: ["perdu", "transfert", "commande", "info"] }]
  };
  function pastilleIssue(a) {
    var i = S.issue(a.issue), rappele = a.issue === "perdu" && a.rappele;
    return el("span", { classe: "b-pastille" + (i.pastille !== "neutre" && !rappele ? " b-pastille--" + i.pastille : ""), texte: rappele ? "Rappelé" : i.libelle });
  }
  var COLONNES_APPELS = [
    { id: "heure", libelle: "Heure", type: "nombre", valeur: function (a) { return a.minute; }, rendu: function (a) { return el("span", { classe: "b-chiffres", texte: L.heure(a.minute) }); } },
    { id: "appelant", libelle: "Appelant", valeur: function (a) { return a.clientNom; }, rendu: function (a) { return el("strong", { texte: a.clientNom }); } },
    { id: "numero", libelle: "Numéro", valeur: function (a) { return a.numero; } },
    { id: "duree", libelle: "Durée", type: "nombre", valeur: function (a) { return a.duree; }, rendu: function (a) { return el("span", { classe: "b-chiffres", texte: S.dureeTexte(a.duree) }); } },
    { id: "issue", libelle: "Issue", valeur: function (a) { return ["perdu", "transfert", "commande", "info"].indexOf(a.issue); }, rendu: pastilleIssue },
    { id: "commande", libelle: "Commande", valeur: function (a) { return a.commandeNum || 0; }, rendu: function (a) { return a.commandeId ? el("a", { classe: "b-lien", href: "#/commandes/" + a.commandeId, texte: "N° " + a.commandeNum }) : el("span", { classe: "b-svc-faible", texte: "—" }); } }
  ];
  function appelsVue(zone, route) {
    Log.poserFil([{ libelle: "Téléphone IA", href: "#/telephone" }, { libelle: "Appels" }]);
    var tous = bus.tous("appels"), st = S.statsAppels(tous), etat = L.texteVersEtat(route.requete), liste = L.filtrer(tous, DEF_APPELS, etat, {});
    var tri = bus.prefs.lire("tri:appels", { col: "heure", sens: "desc" }), col = COLONNES_APPELS.filter(function (c) { return c.id === tri.col; })[0] || COLONNES_APPELS[0];
    var actif = bus.prefs.lire("ia:actif", true) !== false;
    zone.appendChild(A.entete("Téléphone IA", "Les appels décrochés par l'assistant aujourd'hui, avec ce qu'il a compris."));
    if (!actif) { zone.appendChild(el("p", { classe: "b-svc-note b-svc-note--alerte", role: "status", "data-b-ia-coupee": "", texte: "L'assistant est désactivé : les appels ne sont plus décrochés par l'IA. Réactivez-le dans « Annonce et voix »." })); }
    zone.appendChild(note("Appels fictifs de démonstration, créés à partir des commandes téléphone du jour.", "appels"));
    zone.appendChild(el("div", { classe: "b-svc-kpis" }, [
      carteKpi("Appels du jour", String(st.appels), null, "appels"), carteKpi("Commandes prises", String(st.commandes), st.taux + " % des appels", "appels-commandes"),
      carteKpi("Durée moyenne", S.dureeTexte(st.dureeMoyenne), null, "appels-duree"), carteKpi("À rappeler", String(st.arappeler), st.arappeler ? "Appels raccrochés avant la commande" : "Personne en attente", "appels-rappeler")
    ]));
    zone.appendChild(V.panneauControle({
      titre: "Appels", def: DEF_APPELS, etat: etat, cleFavoris: "appels", placeholder: "Rechercher un appelant, un résumé…",
      surChange: function (e) { Log.naviguer(Log.adresse("telephone", [], L.etatVersTexte(e))); }, compteur: A.nombre(liste.length, "appel")
    }));
    zone.appendChild(V.liste({
      cle: "appels", colonnes: COLONNES_APPELS, id: function (a) { return a.id; }, groupes: L.regrouper(L.trier(liste, col.valeur, tri.sens), DEF_APPELS, etat.groupe, {}),
      tri: tri, surTri: function (t) { bus.prefs.ecrire("tri:appels", t); }, surOuvrir: function (a) { Log.naviguer("#/telephone/appels/" + a.id); },
      classeLigne: function (a) { return a.issue === "perdu" && !a.rappele ? "b-ligne--retard" : null; },
      actionsGroupees: [{ libelle: "Marquer comme rappelés", action: true, test: "lot-rappele", fn: function (ids) {
        var n = 0; ids.forEach(function (id) { var a = bus.obtenir("appels", id); if (a && a.issue === "perdu" && !a.rappele) { bus.modifier("appels", id, { rappele: true }, { libelles: { rappele: "Rappelé" }, formats: { rappele: ouiNon } }); n++; } });
        V.viderSelection("appels"); B.toast(n ? A.nombre(n, "appel") + " marqué" + (n > 1 ? "s" : "") + " comme rappelé" + (n > 1 ? "s" : "") + "." : "Aucun appel à rappeler dans la sélection.", { type: n ? "succes" : "info", action: n ? { libelle: "Annuler", fn: function () { bus.defaire(n); } } : null }); Log.rendre();
      } }]
    }));
  }
  function ficheAppel(zone, id) {
    var a = bus.obtenir("appels", id);
    if (!a) { Log.poserFil([{ libelle: "Téléphone IA", href: "#/telephone" }, { libelle: "Introuvable" }]); B.etatVide(zone, { picto: "recherche", titre: "Cet appel n'existe pas" }); return; }
    Log.poserFil([{ libelle: "Téléphone IA", href: "#/telephone" }, { libelle: "Appel de " + L.heure(a.minute) }]);
    zone.appendChild(el("div", { classe: "b-form" }, [
      el("div", { classe: "b-form__entete" }, [lien("Appels", "#/telephone", "b-bouton b-bouton--petit b-bouton--discret")]),
      el("div", { classe: "b-form__barre" }, [el("div", { classe: "b-form__actions" }, [
        a.issue === "perdu" && !a.rappele ? bouton("Marquer comme rappelé", { action: true, test: "rappele", fn: function () { bus.modifier("appels", a.id, { rappele: true }, { libelles: { rappele: "Rappelé" }, formats: { rappele: ouiNon } }); B.toast("Appel marqué comme rappelé.", { type: "succes", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } }); } }) : null,
        a.commandeId ? lien("Voir la commande " + a.commandeNum, "#/commandes/" + a.commandeId, "b-bouton") : null
      ])]),
      el("div", { classe: "b-carte b-fiche" }, [
        el("div", { classe: "b-fiche__tete" }, [el("div", { classe: "b-fiche__titre" }, [el("p", { classe: "b-fiche__sur", texte: "Appel · " + L.heure(a.minute) + " · " + S.dureeTexte(a.duree) }), el("h1", { classe: "b-entete__titre", texte: a.clientNom }), el("div", { classe: "b-fiche__etat" }, [pastilleIssue(a)])])]),
        el("div", { classe: "b-fiche__grille" }, [A.champLecture("Numéro", a.numero), A.champLecture("Résumé de l'assistant", a.resume)])
      ]),
      el("section", { classe: "b-carte b-svc-bloc", "data-b-transcription": String(a.transcription.length) }, [el("h2", { classe: "b-carte__titre", texte: "Transcription" }),
        el("div", { classe: "b-svc-dialogue" }, a.transcription.map(function (t) { return el("p", { classe: "b-bulle b-bulle--" + t.qui }, [el("span", { classe: "b-bulle__qui", texte: t.qui === "ia" ? "Assistant" : "Client" }), t.texte]); }))]),
      ficheEnvoyee(a),
      V.historique({ lignes: a.historique, surAjouter: function (t) { bus.historiser("appels", a.id, t); } })
    ]));
  }
  /* Ce que l'assistant transmet à Pelyo à la fin de l'appel : fiche du client, allergènes, historique, récapitulatif. */
  function ficheEnvoyee(a) {
    var connu = a.clientNom && a.clientNom !== "Appelant inconnu" && a.clientNom !== "Client de passage";
    if (!connu) { return el("section", { classe: "b-carte b-svc-bloc", "data-b-fiche-appel": "vide" }, [el("h2", { classe: "b-carte__titre", texte: "Fiche envoyée à Pelyo" }), el("p", { classe: "b-texte-doux", texte: "Pas de fiche : le client n'a pas donné son nom avant la fin de l'appel." })]); }
    var parts = a.clientNom.split(" "), prenom = parts[0], famille = parts.slice(1).join(" ");
    var cl = bus.tous("clients").filter(function (k) { return k.nom === a.clientNom; })[0] || null;
    var cmds = bus.tous("commandes").filter(function (c) { return c.clientNom === a.clientNom || (cl && c.clientId === cl.id); }).sort(function (x, y) { return y.num - x.num; });
    var aller = cl && cl.allergies ? cl.allergies : (a.transcription.some(function (t) { return /arachide|allerg/i.test(t.texte) && t.qui === "client"; }) ? "Signalée pendant l'appel" : "Aucune signalée");
    var histo = cmds.length ? el("ul", { classe: "b-svc-liste", "data-b-fiche-histo": String(cmds.length) }, cmds.slice(0, 6).map(function (c) {
      return el("li", {}, [lien("Commande " + c.num, "#/commandes/" + c.id, "b-lien"), el("span", { classe: "b-texte-doux", texte: " · " + L.resumeLignes(c.lignes) + " · " + L.euros(L.totalLignes(c.lignes)) })]);
    })) : el("p", { classe: "b-texte-doux", texte: "Première commande de ce client." });
    return el("section", { classe: "b-carte b-svc-bloc", "data-b-fiche-appel": "envoyee" }, [
      el("h2", { classe: "b-carte__titre", texte: "Fiche envoyée à Pelyo" }),
      el("div", { classe: "b-fiche__grille" }, [A.champLecture("Prénom", prenom), A.champLecture("Nom", famille || "Non donné"), A.champLecture("Allergènes", aller), A.champLecture("Récapitulatif de la conversation", a.resume)]),
      el("h3", { classe: "b-svc-sous-titre", texte: "Historique des commandes" }), histo,
      cl ? el("div", { classe: "b-ligne-outils" }, [lien("Ouvrir la fiche client", "#/clients/" + cl.id, "b-bouton b-bouton--petit")]) : null
    ]);
  }
  function annonceVue(zone, integre) {
    if (!integre) { Log.poserFil([{ libelle: "Téléphone IA", href: "#/telephone" }, { libelle: "Annonce et voix" }]); }
    var actif = bus.prefs.lire("ia:actif", true) !== false, voix = bus.prefs.lire("ia:voix", "lea"), texte = annonce();
    if (!integre) { zone.appendChild(A.entete("Annonce et voix", "Ce que l'assistant dit en décrochant, et avec quelle voix.")); }
    var inter = el("input", { type: "checkbox", role: "switch", "aria-label": "Assistant téléphonique actif", "data-reglage": "ia-actif" });
    inter.checked = actif;
    inter.addEventListener("change", protege("assistant actif", function () { var avant = actif; bus.prefs.ecrire("ia:actif", inter.checked); B.toast("Assistant " + (inter.checked ? "activé : il décroche les appels." : "désactivé : les appels sonnent chez vous."), { type: "info", action: { libelle: "Annuler", fn: function () { bus.prefs.ecrire("ia:actif", avant); } } }); }));
    if (!integre) zone.appendChild(el("section", { classe: "b-carte b-svc-bloc" }, [el("div", { classe: "b-svc-ligne" }, [el("div", {}, [el("h2", { classe: "b-carte__titre", texte: "Assistant téléphonique" }), el("p", { classe: "b-carte__texte", texte: actif ? "Il décroche les appels et prend les commandes." : "Désactivé : les appels ne sont pas décrochés par l'IA." })]), el("label", { classe: "b-interrupteur" }, [inter, el("span", { classe: "b-interrupteur__piste" })])])]));
    var selVoix = el("select", { classe: "b-selection", "aria-label": "Voix de l'assistant", "data-reglage": "ia-voix" }, S.VOIX.map(function (v) { return el("option", { value: v.id, texte: v.libelle }); }));
    selVoix.value = voix;
    selVoix.addEventListener("change", protege("voix", function () { ecrirePref("ia:voix", selVoix.value, "Voix : " + aPart(S.VOIX, selVoix.value).libelle + "."); }));
    zone.appendChild(el("section", { classe: "b-carte b-svc-bloc" }, [
      el("div", { classe: "b-fiche__grille" }, [
        A.champEdition("Annonce d'accueil", { cle: "annonce", type: "textarea", valeur: texte, max: 300, valider: function (v) { return v.replace(/\s/g, "").length < 10 ? "Écrivez au moins une phrase (10 caractères)." : null; }, surChange: function (v) { ecrirePref("ia:annonce", v, "Annonce d'accueil enregistrée."); } }),
        el("div", { classe: "b-fiche__champ" }, [el("label", { classe: "b-fiche__libelle", texte: "Voix" }), el("div", { classe: "b-fiche__valeur" }, [selVoix])])
      ]),
      el("div", { classe: "b-ligne-outils" }, [bouton("Écouter un aperçu", { petit: true, test: "apercu-voix", fn: function () { B.toast("Aperçu audio indisponible dans la démonstration : la voix choisie sera jouée une fois la ligne téléphonique branchée.", { type: "info", duree: 6000 }); } })])
    ]));
    zone.appendChild(el("section", { classe: "b-carte b-svc-bloc" }, [el("h2", { classe: "b-carte__titre", texte: "Ce que le client entend" }), el("p", { classe: "b-bulle b-bulle--ia", "data-b-apercu-annonce": "" }, [el("span", { classe: "b-bulle__qui", texte: "Assistant · " + aPart(S.VOIX, voix).libelle }), texte])]));
  }
  function horairesVue(zone, integre, partie) {
    if (!integre) { Log.poserFil([{ libelle: "Téléphone IA", href: "#/telephone" }, { libelle: "Horaires et consignes" }]); }
    var heures = bus.prefs.lire("ia:heures", null) || S.HEURES_DEFAUT;
    if (!integre) { zone.appendChild(A.entete("Horaires et consignes", "L'assistant annonce ces horaires et suit ces consignes à chaque appel.")); }
    var erreur = el("p", { classe: "b-champ__erreur", role: "alert", hidden: true, "data-b-erreur-horaires": "" });
    function enregistrer(index, champs, message) {
      var copie = heures.map(function (h, i) { var c = {}; Object.keys(h).forEach(function (k) { c[k] = h[k]; }); if (i === index) { Object.keys(champs).forEach(function (k) { c[k] = champs[k]; }); } return c; });
      var h = copie[index];
      if (h.ouvert) { var r = S.lireCreneau(h.debut, h.fin); if (!r.ok) { erreur.textContent = h.jour + " : " + r.raison; erreur.hidden = false; return; } }
      erreur.hidden = true;
      ecrirePref("ia:heures", copie, message);
    }
    if (partie !== "consignes") zone.appendChild(el("div", { classe: "b-carte b-svc-tableau-cadre" }, [el("table", { classe: "b-tableau b-svc-tableau", "data-b-horaires": String(heures.length) }, [
      el("thead", {}, [el("tr", {}, ["Jour", "Ouvert", "De", "À"].map(function (t) { return el("th", { scope: "col", texte: t }); }))]),
      el("tbody", {}, heures.map(function (h, i) {
        var ouvert = el("input", { type: "checkbox", "aria-label": h.jour + " : ouvert", "data-horaire": "ouvert-" + i }); ouvert.checked = !!h.ouvert;
        ouvert.addEventListener("change", protege("jour ouvert", function () { enregistrer(i, { ouvert: ouvert.checked, debut: ouvert.checked && !h.debut ? "11:00" : h.debut, fin: ouvert.checked && !h.fin ? "22:00" : h.fin }, h.jour + (ouvert.checked ? " : ouvert." : " : fermé.")); }));
        function heure(cle, libelle) {
          var inp = el("input", { classe: "b-saisie b-saisie--court", type: "text", maxlength: "5", placeholder: "11:00", "aria-label": h.jour + " : " + libelle, "data-horaire": cle + "-" + i, disabled: h.ouvert ? null : true });
          inp.value = h[cle] || "";
          inp.addEventListener("change", protege("horaire", function () { var o = {}; o[cle] = inp.value; enregistrer(i, o, h.jour + " : horaires mis à jour."); }));
          return inp;
        }
        return el("tr", {}, [el("th", { scope: "row", texte: h.jour }), el("td", {}, [ouvert]), el("td", {}, [heure("debut", "ouverture")]), el("td", {}, [heure("fin", "fermeture")])]);
      }))
    ])]));
    if (partie !== "consignes") { zone.appendChild(erreur); }
    if (partie !== "horaires") zone.appendChild(el("section", { classe: "b-carte b-svc-bloc" }, [el("div", { classe: "b-fiche__grille" }, [
      A.champEdition("Consignes à l'assistant", { cle: "consignes", type: "textarea", valeur: bus.prefs.lire("ia:consignes", S.CONSIGNES_DEFAUT), max: 600, valider: function (v) { return v.replace(/\s/g, "").length < 10 ? "Écrivez au moins une consigne." : null; }, surChange: function (v) { ecrirePref("ia:consignes", v, "Consignes enregistrées."); } }),
      A.champEdition("Numéro de transfert (gérant)", { cle: "transfert", valeur: bus.prefs.lire("ia:transfert", "06 12 34 56 78"), max: 20, valider: function (v) { return L.validerTelephone(v) ? null : "Ce numéro n'est pas valide."; }, surChange: function (v) { ecrirePref("ia:transfert", v, "Numéro de transfert enregistré."); } })
    ])]));
  }
  Log.app({
    id: "telephone",
    badge: enService(function () { return S.statsAppels(bus.tous("appels")).arappeler; }),
    menu: enService(function (route) {
      var vue = route.chemin[0] || "appels", st = S.statsAppels(bus.tous("appels"));
      return [{ groupe: "Téléphone IA" }, { libelle: "Appels du jour", href: "#/telephone", actif: vue === "appels" && !route.requete, compteur: st.appels },
        { libelle: "À rappeler", href: "#/telephone?f=arappeler", actif: vue === "appels" && route.requete === "f=arappeler", compteur: st.arappeler, alerte: st.arappeler > 0, test: "nav-rappeler" },
        { groupe: "Réglages" }, { libelle: "Régler l'assistante", href: "#/accueil/ia" }];
    }),
    rendre: enService(function (zone, route) {
      var vue = route.chemin[0] || "appels";
      if (vue === "appels" && route.chemin[1]) { ficheAppel(zone, route.chemin[1]); } else if (vue === "annonce" || vue === "horaires") { Log.naviguer("#/accueil/ia"); } else { appelsVue(zone, route); }
    })
  });

  racine.PelyoAppsService = { annonceVue: annonceVue, horairesVue: horairesVue, assurer: assurer, attribuer: attribuer, deplacerCreneau: deplacerCreneau, ruptureAvecToast: ruptureAvecToast };
}(window));
