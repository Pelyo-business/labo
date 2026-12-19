/* =============================================================================
   PELYO BUREAU — apps du service : Accueil et Commandes (étape G, 8 déc. 2026).
   ES5 strict. Commandes est l'app vitrine des codes Odoo : vues Liste, Kanban,
   Formulaire, Graphique ; bascule en un clic ; recherche à facettes, filtres,
   regroupements, favoris ; actions groupées ; création rapide ; barre d'étapes ;
   boutons intelligents ; historique ; import (avec aperçu) et export CSV.
   Toutes les écritures passent par PelyoBus : un changement de statut met à
   jour tableau de bord, kanban, liste, historique, compteurs et barre d'apps.
   Données : démonstration (voir bureau-donnees.js), affichée comme telle.
   Expose window.PelyoApps (aides partagées avec bureau-apps-gestion.js).
   ========================================================================== */
(function (racine) {
  "use strict";
  var doc = racine.document;
  var B = racine.PelyoBureau, bus = racine.PelyoBus, L = racine.PelyoBureauLogique, D = racine.PelyoBureauDonnees;
  var Log = racine.PelyoLogiciel, V = racine.PelyoVues;
  var el = Log.el, bouton = Log.bouton, lien = Log.lien, protege = Log.protege, vider = Log.vider;

  /* ---------------------------------------------------------------------
     1. Aides partagées
     ------------------------------------------------------------------- */
  function ctx() { return { maintenant: D.maintenant() - (Number(bus.prefs.lire("marge-retard", 0)) || 0) }; }
  function pastilleStatut(c, contexte) {
    var s = L.statut(c.statut) || { libelle: c.statut, pastille: "neutre" };
    if (L.enRetard(c, (contexte || ctx()).maintenant)) { return el("span", { classe: "b-pastille b-pastille--retard", "data-statut": c.statut, texte: s.libelle + " · retard", title: s.libelle + ", en retard" }); }
    return el("span", { classe: "b-pastille" + (s.pastille !== "neutre" ? " b-pastille--" + s.pastille : ""), "data-statut": c.statut, texte: s.libelle });
  }
  function etiquette(texte) { return el("span", { classe: "b-etiquette", texte: texte }); }
  /* Pastille de canal : un petit repère de couleur par plateforme, pour reconnaître d'un coup d'œil d'où vient la commande. */
  var CANAUX = { "Uber Eats": "uber", "Deliveroo": "deliveroo", "Just Eat": "justeat", "Téléphone IA": "ia", "Lien QR": "qr", "Comptoir": "comptoir" };
  function etiquetteCanal(texte) { return el("span", { classe: "b-etiquette b-etiquette--canal", "data-canal": CANAUX[texte] || "autre", texte: texte }); }
  function entete(titre, texte, droite) {
    return el("div", { classe: "b-entete" }, [el("div", {}, [
      el("h1", { classe: "b-entete__titre", texte: titre }),
      texte ? el("p", { classe: "b-entete__texte", texte: texte }) : null
    ]), droite || null]);
  }
  function champLecture(libelle, valeur) {
    return el("div", { classe: "b-fiche__champ" }, [el("span", { classe: "b-fiche__libelle", texte: libelle }), el("div", { classe: "b-fiche__valeur" }, [typeof valeur === "object" && valeur ? valeur : el("span", { texte: valeur == null || valeur === "" ? "—" : String(valeur) })])]);
  }
  /* Champ modifiable en place : enregistré à la sortie du champ, validé avant. */
  function champEdition(libelle, options) {
    var id = "b-ch-" + options.cle;
    var n = options.type === "textarea" ? el("textarea", { classe: "b-saisie b-saisie--zone", id: id, rows: "2", maxlength: String(options.max || 300) })
      : options.type === "select" ? el("select", { classe: "b-selection", id: id }, options.choix.map(function (c) { return el("option", { value: c, texte: c }); }))
      : el("input", { classe: "b-saisie", id: id, type: options.type || "text", maxlength: options.max ? String(options.max) : null, min: options.min != null ? String(options.min) : null, maxValeur: null, inputmode: options.inputmode || null });
    if (options.type === "number" && options.borneMax != null) { n.setAttribute("max", String(options.borneMax)); }
    n.value = options.valeur == null ? "" : String(options.valeur);
    n.setAttribute("data-focus", "champ-" + options.cle);
    n.setAttribute("data-champ", options.cle);
    var erreur = el("span", { classe: "b-champ__erreur", id: id + "-erreur", hidden: true });
    function enregistrer() {
      var v = n.value;
      var message = options.valider ? options.valider(v) : null;
      if (message) { n.setAttribute("aria-invalid", "true"); n.setAttribute("aria-describedby", id + "-erreur"); erreur.textContent = message; erreur.hidden = false; return; }
      n.removeAttribute("aria-invalid"); erreur.hidden = true;
      if (String(v) !== String(options.valeur == null ? "" : options.valeur)) { options.surChange(v); }
    }
    n.addEventListener(options.type === "select" ? "change" : "change", protege("champ " + libelle, enregistrer));
    if (options.type !== "textarea" && options.type !== "select") {
      n.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); n.blur(); } if (e.key === "Escape") { n.value = options.valeur == null ? "" : String(options.valeur); n.blur(); } });
    }
    return el("div", { classe: "b-fiche__champ" }, [el("label", { classe: "b-fiche__libelle", "for": id, texte: libelle }), el("div", { classe: "b-fiche__valeur" }, [n, erreur])]);
  }
  function vuesDe(appId, actuelle, requete, liste) {
    return liste.map(function (v) { return { id: v[0], libelle: v[1], icone: v[2], href: Log.adresse(appId, v[0] === "liste" ? [] : [v[0]], requete), actif: v[0] === actuelle }; });
  }
  function aujourdhui() { return D.jour(); }
  function prochainNumero() { return bus.tous("commandes").reduce(function (m, c) { return Math.max(m, c.num || 0); }, 1000) + 1; }
  function prixCarte() { var p = {}; D.CARTE.forEach(function (a) { p[a.nom] = a.prix; }); return p; }
  function nombre(n, mot, pluriel) { return n + " " + (n > 1 ? (pluriel || mot + "s") : mot); }

  /* ---------------------------------------------------------------------
     2. Commandes : définition de la recherche et actions
     ------------------------------------------------------------------- */
  var DEF_COMMANDES = {
    champs: [
      { id: "client", libelle: "Client", valeur: function (c) { return c.clientNom; } },
      { id: "numero", libelle: "Numéro", valeur: function (c) { return String(c.num); } },
      { id: "produit", libelle: "Produit", valeur: function (c) { return c.lignes.map(function (l) { return l.nom; }).join(" "); } },
      { id: "canal", libelle: "Canal", valeur: function (c) { return c.canal; } }
    ],
    filtres: [
      { id: "preparer", libelle: "À préparer", groupe: "statut", test: function (c) { return c.statut === "preparer"; } },
      { id: "encours", libelle: "En cours", groupe: "statut", test: function (c) { return c.statut === "encours"; } },
      { id: "prete", libelle: "Prête", groupe: "statut", test: function (c) { return c.statut === "prete"; } },
      { id: "livree", libelle: "Livrée", groupe: "statut", test: function (c) { return c.statut === "livree"; } },
      { id: "actives", libelle: "Pas encore livrées", groupe: "statut", test: function (c) { return c.statut !== "livree"; } },
      { id: "retard", libelle: "En retard", groupe: "alerte", test: function (c, x) { return L.enRetard(c, x.maintenant); } },
      { id: "livraison", libelle: "Livraison", groupe: "mode", test: function (c) { return c.mode === "Livraison"; } },
      { id: "emporter", libelle: "À emporter", groupe: "mode", test: function (c) { return c.mode === "À emporter"; } },
      { id: "surplace", libelle: "Sur place", groupe: "mode", test: function (c) { return c.mode === "Sur place"; } },
      { id: "ia", libelle: "Prises par le téléphone IA", groupe: "canal", test: function (c) { return c.canal === "Téléphone IA"; } },
      { id: "plateformes", libelle: "Plateformes (Uber Eats, Deliveroo, Just Eat)", groupe: "canal", test: function (c) { return L.estPlateforme(c.canal); } }
    ],
    regroupements: [
      { id: "statut", libelle: "Statut", cle: function (c) { return c.statut; }, libelleCle: function (k) { var s = L.statut(k); return s ? s.libelle : k; }, ordre: L.STATUTS.map(function (s) { return s.id; }) },
      { id: "canal", libelle: "Canal", cle: function (c) { return c.canal; } },
      { id: "mode", libelle: "Mode", cle: function (c) { return c.mode; } },
      { id: "heure", libelle: "Heure", cle: function (c) { var h = Math.floor(((c.heure % 1440) + 1440) % 1440 / 60); return (h < 10 ? "0" : "") + h + " h"; } },
      { id: "client", libelle: "Client", cle: function (c) { return c.clientNom; } }
    ]
  };
  /* Filtres d'heure (posés par un clic sur le graphique), cachés du panneau tant qu'ils ne sont pas actifs. */
  (function () {
    var h;
    for (h = 0; h < 24; h++) {
      (function (hh) {
        DEF_COMMANDES.filtres.push({ id: "h" + hh, libelle: "De " + hh + " h à " + (hh + 1) + " h", groupe: "heure", cache: true, test: function (c) { return Math.floor(((c.heure % 1440) + 1440) % 1440 / 60) === hh; } });
      }(h));
    }
  }());

  var FORMAT_COMMANDE = { libelles: { statut: "Statut", promise: "Heure promise", canal: "Canal", mode: "Mode", note: "Note", clientNom: "Client" }, formats: { statut: function (s) { var x = L.statut(s); return x ? x.libelle : s; }, promise: L.heure } };
  function modifierCommande(id, champs, options) {
    var o = { libelles: FORMAT_COMMANDE.libelles, formats: FORMAT_COMMANDE.formats };
    if (options) { o.texte = options.texte; o.auteur = options.auteur; }
    return bus.modifier("commandes", id, champs, o);
  }
  function changerStatut(id, vers, options) {
    options = options || {};
    var c = bus.obtenir("commandes", id);
    if (!c || c.statut === vers || !L.statut(vers)) { return false; }
    modifierCommande(id, { statut: vers });
    if (!options.silencieux) {
      B.toast("Commande " + c.num + " : " + L.statut(vers).libelle + ".", { type: "succes", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } });
    }
    return true;
  }
  function changerStatutLot(ids, vers) {
    var n = 0;
    ids.forEach(function (id) { if (changerStatut(id, vers, { silencieux: true })) { n++; } });
    V.viderSelection("commandes");
    if (n) { B.toast(nombre(n, "commande") + " passée" + (n > 1 ? "s" : "") + " à « " + L.statut(vers).libelle + " ».", { type: "succes", action: { libelle: "Annuler", fn: function () { bus.defaire(n); } } }); }
    else { B.toast("Aucune commande à changer : elles étaient déjà « " + L.statut(vers).libelle + " ».", { type: "info" }); }
    Log.rendre();
    return n;
  }
  function exporter(liste, origine) {
    var nom = "commandes-" + aujourdhui() + (origine ? "-" + origine : "") + ".csv";
    Log.telecharger(nom, L.exporterCommandes(liste));
    B.toast(nombre(liste.length, "commande") + " exportée" + (liste.length > 1 ? "s" : "") + " dans « " + nom + " ».", { type: "succes" });
  }
  function dupliquer(id) {
    var c = bus.obtenir("commandes", id);
    if (!c) { return null; }
    var num = prochainNumero(), m = D.maintenant();
    var n = bus.ajouter("commandes", { id: "C-" + num, num: num, heure: m, promise: m + (c.mode === "Livraison" ? 35 : 20), statut: "preparer", canal: "Comptoir", mode: c.mode, clientId: c.clientId, clientNom: c.clientNom, lignes: c.lignes, note: c.note, historique: [] }, { texte: "Créée en dupliquant la commande " + c.num });
    B.toast("Commande " + num + " créée (copie de la " + c.num + ").", { type: "succes", action: { libelle: "Annuler", fn: function () { bus.defaire(); Log.naviguer("#/commandes/kanban"); } } });
    Log.naviguer("#/commandes/" + n.id);
    return n;
  }
  function trouverArticle(nom) {
    var n = L.normaliser(nom), i;
    for (i = 0; i < D.CARTE.length; i++) { if (L.normaliser(D.CARTE[i].nom) === n) { return D.CARTE[i]; } }
    for (i = 0; i < D.CARTE.length; i++) { if (L.normaliser(D.CARTE[i].nom).indexOf(n) === 0 && n.length >= 3) { return D.CARTE[i]; } }
    return null;
  }
  /* Création rapide : « Karim » + « 2 Tacos M + 1 Coca ». Prix lus dans la carte. */
  function creerRapide(statutId, valeurs) {
    var client = String(valeurs.client || "").replace(/^\s+|\s+$/g, "");
    var texte = String(valeurs.articles || "").replace(/^\s+|\s+$/g, "");
    if (!texte) { return "Indiquez au moins un article, par exemple « 2 Tacos M + 1 Coca 33 cl »."; }
    var lignes = L.lireArticles(texte, 0), inconnus = [];
    lignes.forEach(function (l) { var a = trouverArticle(l.nom); if (a) { l.nom = a.nom; l.prix = a.prix; } else { inconnus.push(l.nom); } });
    if (inconnus.length) { return "Article inconnu de la carte : « " + inconnus.join(" », « ") + " »."; }
    var cl = client ? bus.tous("clients").filter(function (k) { return L.normaliser(k.nom).indexOf(L.normaliser(client)) === 0; })[0] : null;
    var num = prochainNumero(), m = D.maintenant();
    bus.ajouter("commandes", { id: "C-" + num, num: num, heure: m, promise: m + 20, statut: statutId, canal: "Comptoir", mode: "À emporter", clientId: cl ? cl.id : null, clientNom: cl ? cl.nom : (client || "Client de passage"), lignes: lignes, note: cl && cl.allergies ? "Allergie : " + cl.allergies.toLowerCase() : "", historique: [] }, { texte: "Créée au comptoir (création rapide)" });
    B.toast("Commande " + num + " ajoutée dans « " + L.statut(statutId).libelle + " ».", { type: "succes", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } });
    return null;
  }

  /* ---------------------------------------------------------------------
     3. Commandes : import CSV avec aperçu
     ------------------------------------------------------------------- */
  var EXEMPLE_CSV = "Client;Articles;Total;Canal;Mode;Heure;Statut\r\nMehdi Bouzid;2 Tacos M + 1 Coca 33 cl;21,50;Téléphone IA;Livraison;12:10;À préparer\r\nLéa Chevalier;1 Burger Comptoir + 1 Frites;14,40;Comptoir;Sur place;12:12;En cours\r\n;1 Tiramisu;3,90;Comptoir;Sur place;12:15;\r\n";
  function ouvrirImport() {
    var m = V.modale({ titre: "Importer des commandes (CSV)", id: "import" });
    var apercu = null;
    var zone = el("textarea", { classe: "b-saisie b-saisie--zone b-import__texte", rows: "7", spellcheck: "false", "aria-label": "Contenu du fichier CSV", "data-test": "import-texte", placeholder: "Collez ici le contenu d'un fichier CSV (séparateur « ; » ou « , »)…" });
    var fichier = el("input", { type: "file", accept: ".csv,text/csv,text/plain", classe: "b-import__fichier", "aria-label": "Choisir un fichier CSV" });
    var resultat = el("div", { classe: "b-import__resultat", "aria-live": "polite", "data-b-apercu": "" });
    var importer = bouton("Importer", { action: true, desactive: true, test: "import-valider", fn: function () {
      if (!apercu || !apercu.valides.length) { return; }
      var n = 0;
      apercu.valides.forEach(function (c) {
        var cl = bus.tous("clients").filter(function (k) { return L.normaliser(k.nom) === L.normaliser(c.clientNom); })[0];
        c.clientId = cl ? cl.id : null;
        c.historique = [];
        bus.ajouter("commandes", c, { texte: "Importée depuis un fichier CSV" });
        n++;
      });
      m.fermer();
      B.toast(nombre(n, "commande") + " importée" + (n > 1 ? "s" : "") + ".", { type: "succes", action: { libelle: "Annuler", fn: function () { bus.defaire(n); } } });
    } });
    function analyser() {
      apercu = L.importerCommandes(zone.value, { prochainNum: prochainNumero(), maintenant: D.maintenant(), prix: prixCarte() });
      vider(resultat);
      resultat.setAttribute("data-valides", String(apercu.valides.length));
      resultat.setAttribute("data-erreurs", String(apercu.erreurs.length));
      resultat.appendChild(el("p", { classe: "b-import__bilan" }, [
        el("span", { classe: "b-pastille b-pastille--prete", texte: nombre(apercu.valides.length, "ligne prête", "lignes prêtes") }), " ",
        apercu.erreurs.length ? el("span", { classe: "b-pastille b-pastille--retard", texte: nombre(apercu.erreurs.length, "ligne refusée", "lignes refusées") }) : null
      ]));
      if (apercu.valides.length) {
        var corps = el("tbody");
        apercu.valides.slice(0, 6).forEach(function (c) {
          corps.appendChild(el("tr", {}, [el("td", { texte: String(c.num) }), el("td", { texte: L.heure(c.heure) }), el("td", { texte: c.clientNom }), el("td", { texte: L.resumeLignes(c.lignes) }), el("td", { classe: "b-num", texte: L.euros(L.totalLignes(c.lignes)) }), el("td", {}, [pastilleStatut(c)])]));
        });
        resultat.appendChild(el("div", { classe: "b-tableau-cadre b-tableau-cadre--libre" }, [el("table", { classe: "b-tableau" }, [
          el("thead", {}, [el("tr", {}, ["N°", "Heure", "Client", "Articles", "Total", "Statut"].map(function (t, i) { return el("th", { classe: i === 4 ? "b-num" : null, texte: t }); }))]), corps
        ])]));
        if (apercu.valides.length > 6) { resultat.appendChild(el("p", { classe: "b-carte__texte", texte: "… et " + (apercu.valides.length - 6) + " de plus." })); }
      }
      if (apercu.erreurs.length) {
        resultat.appendChild(el("ul", { classe: "b-import__erreurs" }, apercu.erreurs.slice(0, 8).map(function (e) { return el("li", { texte: "Ligne " + e.ligne + " : " + e.message }); })));
      }
      importer.disabled = !apercu.valides.length;
      vider(importer).appendChild(el("span", { texte: apercu.valides.length ? "Importer " + nombre(apercu.valides.length, "commande") : "Importer" }));
    }
    fichier.addEventListener("change", protege("import fichier", function () {
      var f = fichier.files && fichier.files[0];
      if (!f) { return; }
      if (f.size > 1024 * 1024) { vider(resultat).appendChild(el("p", { classe: "b-champ__erreur", texte: "Fichier trop lourd (1 Mo au plus)." })); return; }
      var lecteur = new racine.FileReader();
      lecteur.onload = function () { zone.value = String(lecteur.result || ""); analyser(); };
      lecteur.readAsText(f, "utf-8");
    }));
    zone.addEventListener("input", protege("import", function () { importer.disabled = true; }));
    m.corps.appendChild(el("p", { classe: "b-carte__texte", texte: "Colonnes reconnues : Client et Total (obligatoires), Articles, Canal, Mode, Heure, Heure promise, Statut. Un fichier exporté depuis Pelyo se réimporte tel quel. Rien n'est enregistré avant « Importer »." }));
    m.corps.appendChild(el("div", { classe: "b-import__source" }, [fichier, bouton("Mettre un exemple", { petit: true, discret: true, test: "import-exemple", fn: function () { zone.value = EXEMPLE_CSV; analyser(); } })]));
    m.corps.appendChild(zone);
    m.corps.appendChild(resultat);
    m.actions.appendChild(bouton("Annuler", { fn: function () { m.fermer(); } }));
    m.actions.appendChild(bouton("Voir l'aperçu", { test: "import-apercu", fn: analyser }));
    m.actions.appendChild(importer);
    zone.focus();
    return m;
  }

  /* ---------------------------------------------------------------------
     4. Commandes : vues
     ------------------------------------------------------------------- */
  var COLONNES = [
    { id: "num", libelle: "N°", type: "nombre", valeur: function (c) { return c.num; }, rendu: function (c) { return el("strong", { classe: "b-chiffres", texte: String(c.num) }); } },
    { id: "heure", libelle: "Reçue", type: "heure", valeur: function (c) { return c.heure; }, rendu: function (c) { return L.heure(c.heure); } },
    { id: "client", libelle: "Client", valeur: function (c) { return c.clientNom; }, rendu: function (c) { return el("span", {}, [c.clientNom, /allergie/i.test(c.note || "") ? el("span", { classe: "b-allergie b-marge-g", title: c.note, texte: "⚠" }) : null]); } },
    { id: "canal", libelle: "Canal", valeur: function (c) { return c.canal; } },
    { id: "mode", libelle: "Mode", valeur: function (c) { return c.mode; } },
    { id: "articles", libelle: "Articles", classe: "b-col-large", valeur: function (c) { return L.nbArticles(c.lignes); }, rendu: function (c) { return el("span", { classe: "b-tronque", title: L.resumeLignes(c.lignes), texte: L.resumeLignes(c.lignes) }); } },
    { id: "total", libelle: "Total", type: "montant", valeur: function (c) { return L.totalLignes(c.lignes); }, rendu: function (c) { return L.euros(L.totalLignes(c.lignes)); } },
    { id: "promise", libelle: "Promise", type: "heure", valeur: function (c) { return c.promise; }, rendu: function (c) { return el("span", { classe: L.enRetard(c, ctx().maintenant) ? "b-retard" : null, texte: L.heure(c.promise) }); } },
    { id: "statut", libelle: "Statut", valeur: function (c) { return L.indexStatut(c.statut); }, rendu: function (c) { return pastilleStatut(c); } }
  ];
  function filtrees(etat) { return L.filtrer(bus.tous("commandes"), DEF_COMMANDES, etat, ctx()); }
  function aller(chemin, etat) { Log.naviguer(Log.adresse("commandes", chemin, L.etatVersTexte(etat))); }

  function panneauCommandes(vue, etat, liste) {
    var requete = L.etatVersTexte(etat);
    return V.panneauControle({
      titre: "Commandes", def: DEF_COMMANDES, etat: etat, cleFavoris: "commandes",
      placeholder: "Rechercher un client, un numéro, un produit…",
      surChange: function (e) { aller(vue === "liste" ? [] : [vue], e); },
      nouveau: { libelle: "Nouvelle commande", fn: function () { Log.naviguer("#/commandes/nouvelle"); } },
      actions: [
        bouton("Importer", { icone: "import", petit: true, test: "importer", fn: ouvrirImport }),
        bouton("Exporter", { icone: "export", petit: true, test: "exporter", fn: function () { exporter(liste); } })
      ],
      compteur: nombre(liste.length, "commande") + " · " + L.euros(liste.reduce(function (t, c) { return t + L.totalLignes(c.lignes); }, 0)),
      vues: vuesDe("commandes", vue, requete, [["liste", "Vue liste", "liste"], ["kanban", "Vue kanban", "kanban"], ["graphique", "Vue graphique", "graphique"]])
    });
  }

  /* Tuiles qui filtrent : chaque chiffre est celui de la liste obtenue en cliquant. */
  function bandeauCommandes(etat) {
    var ca = L.euros(bus.tous("commandes").reduce(function (t, c) { return t + L.totalLignes(c.lignes); }, 0));
    return V.bandeau({
      libelle: "Indicateurs des commandes, cliquez pour filtrer", def: DEF_COMMANDES, donnees: bus.tous("commandes"), ctx: ctx(), etat: etat,
      surChange: function (e) { Log.naviguer(Log.adresse("commandes", [], L.etatVersTexte(e))); },
      tuiles: [
        { id: "toutes", libelle: "Toutes", filtres: [], aide: function () { return ca + " au total"; } },
        { id: "preparer", libelle: "À préparer", filtres: ["preparer"], aide: function (n) { return n ? "à lancer en cuisine" : "rien à lancer"; } },
        { id: "encours", libelle: "En cours", filtres: ["encours"], aide: function () { return "en cuisine"; } },
        { id: "retard", libelle: "En retard", filtres: ["retard"], ton: function (n) { return n ? "alerte" : null; }, aide: function (n) { return n ? "à traiter en premier" : "aucun retard"; } },
        { id: "prete", libelle: "Prêtes", filtres: ["prete"], aide: function () { return "à servir ou à partir"; } },
        { id: "livree", libelle: "Livrées", filtres: ["livree"], aide: function () { return "terminées"; } }
      ]
    });
  }

  function vueListe(zone, route, etat) {
    var liste = filtrees(etat);
    var tri = bus.prefs.lire("tri:commandes", { col: "heure", sens: "desc" });
    var col = COLONNES.filter(function (c) { return c.id === tri.col; })[0] || COLONNES[1];
    liste = L.trier(liste, col.valeur, tri.sens);
    Log.poserFil([{ libelle: "Commandes", href: "#/commandes" }, { libelle: etat.filtres.length || etat.facettes.length ? "Recherche" : "Toutes" }]);
    zone.appendChild(panneauCommandes("liste", etat, liste));
    zone.appendChild(bandeauCommandes(etat));
    var actions = L.STATUTS.map(function (s) { return { libelle: "Passer à « " + s.libelle + " »", test: "lot-" + s.id, fn: function (ids) { changerStatutLot(ids, s.id); } }; });
    actions.push({ libelle: "Exporter la sélection", test: "lot-exporter", fn: function (ids) { exporter(liste.filter(function (c) { return ids.indexOf(c.id) >= 0; }), "selection"); } });
    zone.appendChild(V.liste({
      cle: "commandes", colonnes: COLONNES, id: function (c) { return c.id; },
      groupes: L.regrouper(liste, DEF_COMMANDES, etat.groupe, ctx()),
      tri: tri, surTri: function (t) { bus.prefs.ecrire("tri:commandes", t); },
      surOuvrir: function (c) { Log.naviguer("#/commandes/" + c.id); },
      actionsGroupees: actions,
      totalGroupe: function (els) { return L.euros(els.reduce(function (t, c) { return t + L.totalLignes(c.lignes); }, 0)); },
      classeLigne: function (c) { return L.enRetard(c, ctx().maintenant) ? "b-ligne--retard" : null; },
      vide: videListe("commandes", { titre: "Aucune commande ne correspond", texte: "Retirez un filtre ou une recherche pour revoir toutes les commandes du jour.", actions: [{ libelle: "Tout afficher", fn: function () { Log.naviguer("#/commandes"); } }] },
        { titre: "Aucune commande pour l'instant", texte: "Les commandes de la salle, du comptoir et de la livraison arriveront ici. Chargez un exemple pour voir à quoi ressemble un service." })
    }));
  }

  function carteCommande(c) {
    var x = ctx(), retard = L.enRetard(c, x.maintenant);
    return el("article", { classe: "b-kcarte" + (retard ? " b-kcarte--retard" : ""), "aria-label": "Commande " + c.num + ", " + c.clientNom }, [
      el("div", { classe: "b-kcarte__haut" }, [
        el("strong", { classe: "b-kcarte__num b-chiffres", texte: "#" + c.num }),
        el("span", { classe: "b-kcarte__heure b-chiffres" + (retard ? " b-retard" : ""), title: "Heure promise", texte: retard ? "retard " + (x.maintenant - c.promise) + " min" : "pour " + L.heure(c.promise) })
      ]),
      el("p", { classe: "b-kcarte__titre" }, [V.avatar(c.clientNom, true), el("span", { texte: c.clientNom })]),
      el("p", { classe: "b-kcarte__texte", texte: L.resumeLignes(c.lignes) }),
      c.note ? el("p", { classe: /allergie/i.test(c.note) ? "b-allergie b-kcarte__note" : "b-consigne b-kcarte__note", texte: (/allergie/i.test(c.note) ? "⚠ " : "→ ") + c.note }) : null,
      el("div", { classe: "b-kcarte__bas" }, [etiquetteCanal(c.canal), etiquette(c.mode), el("span", { classe: "b-kcarte__total b-chiffres", texte: L.euros(L.totalLignes(c.lignes)) })])
    ]);
  }
  /* Aucune commande du tout : on montre l'aperçu de la vue (colonnes ou barres) plutôt qu'un cadre vide. */
  function videVue(zone, fantome, texte) {
    var v = el("div", { classe: "b-carte" });
    B.etatVide(v, { picto: fantome === "barres" ? "graphique" : "caisse", fantome: fantome, titre: "Aucune commande pour l'instant", texte: texte, actions: [{ libelle: "Charger les données d'exemple", fn: chargerExemple }] });
    zone.appendChild(v);
  }
  function vueKanban(zone, route, etat) {
    var liste = L.trier(filtrees(etat), function (c) { return c.heure; }, "asc");
    Log.poserFil([{ libelle: "Commandes", href: "#/commandes" }, { libelle: "Kanban" }]);
    zone.appendChild(panneauCommandes("kanban", etat, liste));
    if (!bus.tous("commandes").length) { videVue(zone, "cartes", "Les commandes avanceront ici d'une colonne à l'autre, de « À préparer » à « Livrée ». Chargez un exemple pour les voir bouger."); return; }
    zone.appendChild(V.kanban({
      cle: "commandes", elements: liste, id: function (c) { return c.id; },
      colonnes: L.STATUTS.map(function (s) { return { id: s.id, libelle: s.libelle, pastille: s.pastille }; }),
      colonneDe: function (c) { return c.statut; },
      carte: carteCommande,
      surDeplacer: function (c, vers) { changerStatut(c.id, vers); },
      surOuvrir: function (c) { Log.naviguer("#/commandes/" + c.id); },
      progression: function (els) { var m = ctx().maintenant; return { alerte: els.filter(function (c) { return L.enRetard(c, m); }).length }; },
      creation: { champs: [{ id: "client", libelle: "Client", placeholder: "Client (facultatif)" }, { id: "articles", libelle: "Articles", placeholder: "2 Tacos M + 1 Coca 33 cl" }], surCreer: creerRapide },
      menu: function (c) {
        var items = [{ libelle: "Ouvrir la fiche", action: function () { Log.naviguer("#/commandes/" + c.id); } }, { separateur: true }];
        L.STATUTS.forEach(function (s) { items.push({ libelle: "Passer à « " + s.libelle + " »", desactive: s.id === c.statut, action: function () { changerStatut(c.id, s.id); } }); });
        items.push({ separateur: true }, { libelle: "Dupliquer", action: function () { dupliquer(c.id); } });
        return items;
      }
    }));
    zone.appendChild(el("p", { classe: "b-aide-bas", texte: "Glissez une carte d'une colonne à l'autre pour changer son statut (au clavier : Maj + flèche). Clic droit pour plus d'actions." }));
  }

  function vueGraphique(zone, route, etat) {
    var liste = filtrees(etat);
    var mesure = bus.prefs.lire("graphique:mesure", "nombre");
    Log.poserFil([{ libelle: "Commandes", href: "#/commandes" }, { libelle: "Graphique" }]);
    zone.appendChild(panneauCommandes("graphique", etat, liste));
    if (!bus.tous("commandes").length) { videVue(zone, "barres", "Le graphique montrera les commandes et le chiffre d'affaires heure par heure. Chargez un exemple pour voir le pic du service."); return; }
    var heures = liste.map(function (c) { return Math.floor(((c.heure % 1440) + 1440) % 1440 / 60); });
    var hNow = Math.floor(D.maintenant() / 60);
    var debut = Math.min.apply(null, [11, hNow].concat(heures)), fin = Math.max.apply(null, [23, hNow + 1].concat(heures.map(function (h) { return h + 1; })));
    debut = Math.max(0, debut); fin = Math.min(24, fin);
    var donnees = L.parHeure(liste, mesure, debut, fin).map(function (b) {
      return { libelle: b.heure + " h", heure: b.heure, valeur: b.valeur, actuel: b.heure === hNow,
        titre: b.heure + " h – " + (b.heure + 1) + " h : " + nombre(b.nombre, "commande") + (mesure === "montant" ? ", " + L.euros(b.valeur) : "") };
    });
    var bascule = el("div", { classe: "b-segments", role: "group", "aria-label": "Mesure" }, [["nombre", "Nombre de commandes"], ["montant", "Chiffre d'affaires"]].map(function (m) {
      return el("button", { type: "button", "aria-pressed": mesure === m[0] ? "true" : "false", "data-mesure": m[0], texte: m[1], on: { click: function () { bus.prefs.ecrire("graphique:mesure", m[0]); } } });
    }));
    var total = donnees.reduce(function (t, d) { return t + d.valeur; }, 0);
    var pic = donnees.reduce(function (p, d) { return d.valeur > p.valeur ? d : p; }, { valeur: -1 });
    zone.appendChild(el("div", { classe: "b-ligne-outils" }, [bascule, el("span", { classe: "b-ligne-outils__fin b-texte-doux", texte: (mesure === "montant" ? L.euros(total) : nombre(total, "commande")) + (pic.valeur > 0 ? " · pic à " + pic.libelle : "") })]));
    zone.appendChild(V.graphiqueBarres({
      donnees: donnees, legende: (mesure === "montant" ? "Chiffre d'affaires" : "Commandes") + " par heure",
      format: mesure === "montant" ? function (v) { return Math.round(v / 100) + " €"; } : null,
      formatAxe: mesure === "montant" ? function (v) { return Math.round(v / 100) + " €"; } : null,
      surClic: function (d) {
        var e = L.copierEtat(etat);
        e.filtres = e.filtres.filter(function (f) { return !/^h\d+$/.test(f); });
        e.filtres.push("h" + d.heure);
        aller([], e);
      }
    }));
    zone.appendChild(el("p", { classe: "b-aide-bas", texte: "Cliquez une barre pour voir la liste des commandes de cette heure. La barre orange est l'heure en cours." }));
  }

  /* Encaissement : montant en grand (centimes grisés), partage entre convives au centime près, monnaie à rendre.
     Aucun terminal de paiement n'est relié : on enregistre seulement le mode de règlement. */
  var MODES_REGLEMENT = [["carte", "Carte"], ["especes", "Espèces"], ["ticket", "Ticket restaurant"]];
  var etatsEncaissement = {};
  function blocEncaissement(c) {
    var total = L.totalLignes(c.lignes), g = L.montantGeant(total), regle = c.reglement;
    /* L'état (convives, billets, mode) survit aux re-rendus de la fiche, par commande. */
    var etat = etatsEncaissement[c.id] = etatsEncaissement[c.id] || { convives: 1, recu: 0, mode: "carte" };
    if (regle) { etat.mode = regle.mode; }
    var convives = etat.convives, recu = etat.recu, mode = etat.mode;
    var geant = el("p", { classe: "b-geant b-chiffres", "data-b-geant": String(total), role: "img", "aria-label": L.euros(total) }, [
      el("span", { classe: "b-geant__entier", "aria-hidden": "true", texte: g.signe + g.euros }), el("span", { classe: "b-geant__centimes", "aria-hidden": "true", texte: g.centimes })
    ]);
    var part = el("p", { classe: "b-encaisse__part b-texte-doux", "data-b-part": "", "aria-live": "polite" });
    var nb = el("output", { classe: "b-encaisse__nb b-chiffres", "aria-live": "polite", texte: "1" });
    var monnaie = el("p", { classe: "b-encaisse__monnaie", "data-b-monnaie": "", "aria-live": "polite" });
    var boitesRecu = el("div", { classe: "b-encaisse__recu", role: "group", "aria-label": "Espèces reçues" });
    function majPart() {
      var parts = L.repartir(total, convives);
      nb.textContent = String(convives); etat.convives = convives;
      if (convives === 1) { part.textContent = "Une seule personne règle la commande."; }
      else if (parts[0] === parts[parts.length - 1]) { part.textContent = nombre(convives, "convive") + " : " + L.euros(parts[0]) + " chacun."; }
      else { part.textContent = nombre(convives, "convive") + " : " + L.euros(parts[0]) + " pour " + parts.filter(function (x) { return x === parts[0]; }).length + ", " + L.euros(parts[parts.length - 1]) + " pour les autres."; }
    }
    function majMonnaie() {
      etat.recu = recu; etat.mode = mode;
      boitesRecu.hidden = regle || mode !== "especes"; monnaie.hidden = regle || mode !== "especes";
      if (regle || mode !== "especes") { return; }
      if (!recu) { monnaie.textContent = "Ajoutez les billets reçus pour calculer la monnaie."; return; }
      monnaie.textContent = recu >= total ? "À rendre : " + L.euros(recu - total) + " (reçu " + L.euros(recu) + ")" : "Il manque " + L.euros(total - recu) + " (reçu " + L.euros(recu) + ")";
    }
    [1000, 2000, 5000].forEach(function (v) {
      boitesRecu.appendChild(bouton("+" + (v / 100) + " €", { petit: true, test: "recu-" + v / 100, fn: function () { recu += v; majMonnaie(); } }));
    });
    boitesRecu.appendChild(bouton("Remettre à zéro", { petit: true, discret: true, fn: function () { recu = 0; majMonnaie(); } }));
    var segments = el("div", { classe: "b-segments", role: "group", "aria-label": "Mode de règlement" }, MODES_REGLEMENT.map(function (m) {
      var b = el("button", { type: "button", "aria-pressed": m[0] === mode ? "true" : "false", "data-mode": m[0], texte: m[1] });
      b.addEventListener("click", protege("mode de règlement", function () {
        mode = m[0]; Array.prototype.forEach.call(segments.children, function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-mode") === mode ? "true" : "false"); }); majMonnaie();
      }));
      return b;
    }));
    var pas = el("div", { classe: "b-encaisse__convives", role: "group", "aria-label": "Nombre de convives" }, [
      el("span", { classe: "b-texte-doux", texte: "Convives" }),
      bouton("", { petit: true, icone: "moins", aria: "Un convive de moins", test: "convive-moins", fn: function () { convives = Math.max(1, convives - 1); majPart(); } }),
      nb,
      bouton("", { petit: true, icone: "plus", aria: "Un convive de plus", test: "convive-plus", fn: function () { convives = Math.min(50, convives + 1); majPart(); } })
    ]);
    var ecart = regle ? total - (regle.montant || 0) : 0;
    var action = regle
      ? el("div", { classe: "b-encaisse__fait", "data-b-regle": regle.mode }, [
        el("span", { classe: "b-pastille b-pastille--prete", texte: "Payée · " + (MODES_REGLEMENT.filter(function (m) { return m[0] === regle.mode; })[0] || ["", regle.mode])[1] }),
        bouton("Annuler le règlement", { petit: true, discret: true, test: "annuler-reglement", fn: function () { modifierCommande(c.id, { reglement: null }, { texte: "Règlement annulé" }); } })
      ])
      : bouton("Marquer comme payée · " + L.euros(total), { action: true, test: "marquer-payee", fn: function () {
        var libelle = (MODES_REGLEMENT.filter(function (m) { return m[0] === mode; })[0] || [0, mode])[1].toLowerCase();
        delete etatsEncaissement[c.id];
        var celebration = null;
        var premiere = !bus.tous("commandes").some(function (x) { return !!x.reglement; });
        modifierCommande(c.id, { reglement: { mode: mode, montant: total } }, { texte: "Réglée : " + L.euros(total) + " (" + libelle + ")" });
        if (premiere && !bus.prefs.lire("celebre:premier-reglement", false)) { bus.prefs.ecrire("celebre:premier-reglement", true); celebration = V.celebrer("Premier règlement enregistré", "C'est la première vente suivie dans Pelyo : " + L.euros(total) + "."); }
        B.toast("Commande " + c.num + " marquée payée (" + libelle + ").", { type: "succes", action: { libelle: "Annuler", fn: function () {
          bus.defaire();
          if (celebration) { celebration.fermer(); bus.prefs.ecrire("celebre:premier-reglement", false); }
        } } });
      } });
    majPart(); majMonnaie();
    return el("section", { classe: "b-carte b-encaisse", "aria-label": "Encaissement", "data-b-encaisse": "" }, [
      el("div", { classe: "b-encaisse__haut" }, [el("div", {}, [el("p", { classe: "b-encaisse__sur", texte: regle ? (ecart > 0 ? "Encaissée en partie" : "Encaissée") : "À encaisser" }), geant]), el("div", { classe: "b-encaisse__droite" }, [pas, part])]),
      regle ? null : el("div", { classe: "b-encaisse__ligne" }, [segments, boitesRecu]),
      monnaie,
      ecart ? el("p", { classe: "b-encaisse__ecart", role: "status", "data-b-ecart": String(ecart) }, [
        "Le total a changé après le règlement : " + L.euros(regle.montant) + " payés, " + (ecart > 0 ? "reste " + L.euros(ecart) + " à encaisser." : L.euros(-ecart) + " à rembourser."),
        " ", bouton("Mettre le règlement à jour", { petit: true, test: "maj-reglement", fn: function () { modifierCommande(c.id, { reglement: { mode: regle.mode, montant: total } }, { texte: "Règlement mis à jour : " + L.euros(total) }); } })
      ]) : null,
      el("div", { classe: "b-encaisse__action" }, [action]),
      el("p", { classe: "b-aide-bas", texte: "Aucun terminal de paiement n'est relié : Pelyo enregistre seulement le mode de règlement." })
    ]);
  }

  /* Formulaire d'une commande */
  function vueFormulaire(zone, route, id) {
    var c = bus.obtenir("commandes", id);
    if (!c) {
      Log.poserFil([{ libelle: "Commandes", href: "#/commandes" }, { libelle: "Introuvable" }]);
      B.etatVide(zone, { picto: "recherche", titre: "Cette commande n'existe pas (ou plus)", texte: "Elle a peut-être été annulée par « Défaire » ou les données de démonstration ont été réinitialisées.", actions: [{ libelle: "Voir les commandes", fn: function () { Log.naviguer("#/commandes"); } }] });
      return;
    }
    var x = ctx(), retard = L.enRetard(c, x.maintenant);
    var toutes = L.trier(bus.tous("commandes"), function (k) { return k.heure; }, "desc");
    var index = 0;
    toutes.forEach(function (k, i) { if (k.id === c.id) { index = i; } });
    Log.poserFil([{ libelle: "Commandes", href: "#/commandes" }, { libelle: "Commande " + c.num }]);
    var suivant = L.statutSuivant(c.statut), s = L.statut(c.statut);
    var barre = el("div", { classe: "b-form__barre" }, [
      el("div", { classe: "b-form__actions" }, [
        suivant ? bouton(c.statut === "preparer" && L.detailEnvoi(c.lignes) ? "Envoyer en cuisine · " + L.detailEnvoi(c.lignes) : s.suivant, { action: true, test: "etape-suivante", fn: function () { changerStatut(c.id, suivant); } }) : null,
        bouton("Imprimer le ticket", { icone: "imprimer", fn: function () { bus.historiser("commandes", c.id, "Ticket imprimé (imprimante de démonstration)"); B.toast("Ticket de la commande " + c.num + " envoyé à l'imprimante de démonstration.", { type: "info" }); } }),
        bouton("Dupliquer", { icone: "copier", fn: function () { dupliquer(c.id); } })
      ]),
      V.barreEtapes({ etapes: L.STATUTS, actuelle: c.statut, aria: "Statut de la commande", surChoisir: function (v) { changerStatut(c.id, v); } })
    ]);
    var client = c.clientId ? bus.obtenir("clients", c.clientId) : null;
    var duClient = c.clientId ? bus.tous("commandes").filter(function (k) { return k.clientId === c.clientId; }).length : 0;
    var intelligents = V.boutonsIntelligents([
      client ? { id: "client-commandes", valeur: duClient, libelle: duClient > 1 ? "commandes aujourd'hui" : "commande aujourd'hui", icone: "liste", href: "#/commandes?" + L.etatVersTexte(L.ajouterFacette(L.etatVide(), "client", c.clientNom)) } : null,
      client ? { id: "client-fiche", valeur: client.visites, libelle: "visites · fiche client", icone: "etoile", href: "#/clients/" + client.id } : null,
      { id: "articles", valeur: L.nbArticles(c.lignes), libelle: L.nbArticles(c.lignes) > 1 ? "articles" : "article", icone: "formulaire", fn: function () { var t = doc.getElementById("lignes"); if (t) { t.scrollIntoView({ block: "center" }); } } },
      { id: "historique", valeur: (c.historique || []).length, libelle: "évènements", icone: "horloge", fn: function () { var h = doc.getElementById("historique"); if (h) { h.scrollIntoView({ block: "start" }); } } }
    ]);
    var titre = el("div", { classe: "b-fiche__titre" }, [
      el("p", { classe: "b-fiche__sur", texte: "Commande · " + c.canal }),
      el("h1", { classe: "b-entete__titre" }, ["Commande ", el("span", { classe: "b-chiffres", texte: String(c.num) })]),
      el("div", { classe: "b-fiche__etat" }, [pastilleStatut(c, x), retard ? el("span", { classe: "b-retard", texte: "Promise à " + L.heure(c.promise) + ", " + (x.maintenant - c.promise) + " min de retard" }) : null])
    ]);
    var champs = el("div", { classe: "b-fiche__grille" }, [
      champLecture("Client", client ? lien(c.clientNom, "#/clients/" + client.id) : c.clientNom),
      champLecture("Téléphone", client ? client.telephone : "—"),
      champEdition("Canal", { cle: "canal", type: "select", choix: L.CANAUX.indexOf(c.canal) >= 0 ? L.CANAUX : L.CANAUX.concat([c.canal]), valeur: c.canal, surChange: function (v) { modifierCommande(c.id, { canal: v }); } }),
      champEdition("Mode", { cle: "mode", type: "select", choix: L.MODES.indexOf(c.mode) >= 0 ? L.MODES : L.MODES.concat([c.mode]), valeur: c.mode, surChange: function (v) { modifierCommande(c.id, { mode: v }); } }),
      champLecture("Reçue à", L.heure(c.heure)),
      champEdition("Heure promise", { cle: "promise", valeur: L.heure(c.promise), max: 5, inputmode: "numeric",
        valider: function (v) { var h = L.lireHeure(v); if (h == null) { return "Heure invalide : écrivez par exemple 12:45."; } if (h < c.heure) { return "L'heure promise ne peut pas précéder l'heure de réception (" + L.heure(c.heure) + ")."; } return null; },
        surChange: function (v) { modifierCommande(c.id, { promise: L.lireHeure(v) }); } }),
      el("div", { classe: "b-fiche__champ b-fiche__champ--large" }, [champEdition("Note pour la cuisine", { cle: "note", type: "textarea", max: 200, valeur: c.note, surChange: function (v) { modifierCommande(c.id, { note: v.replace(/^\s+|\s+$/g, "") }); } })])
    ]);
    /* Lignes, avec création rapide en ligne */
    var corps = el("tbody");
    c.lignes.forEach(function (l, i) {
      var qte = el("input", { classe: "b-saisie b-saisie--qte", type: "number", min: "1", max: "50", value: String(l.qte), "aria-label": "Quantité de " + l.nom, "data-focus": "qte-" + i });
      qte.addEventListener("change", protege("quantité", function () {
        var q = Math.round(Number(qte.value));
        if (!(q >= 1 && q <= 50)) { qte.setAttribute("aria-invalid", "true"); qte.value = String(l.qte); B.toast("Quantité entre 1 et 50.", { type: "alerte" }); return; }
        var lignes = c.lignes.slice(); lignes[i] = { nom: l.nom, qte: q, prix: l.prix };
        modifierCommande(c.id, { lignes: lignes }, { texte: "Quantité : " + l.nom + " " + l.qte + " → " + q });
      }));
      corps.appendChild(el("tr", {}, [
        el("td", { texte: l.nom }), el("td", { classe: "b-num" }, [qte]), el("td", { classe: "b-num", texte: L.euros(l.prix) }), el("td", { classe: "b-num", texte: L.euros(l.prix * l.qte) }),
        el("td", { classe: "b-col-case" }, [bouton("", { petit: true, discret: true, icone: "poubelle", aria: "Retirer " + l.nom, desactive: c.lignes.length < 2, fn: function () {
          var lignes = c.lignes.filter(function (x2, j) { return j !== i; });
          modifierCommande(c.id, { lignes: lignes }, { texte: "Article retiré : " + l.qte + " " + l.nom });
          B.toast(l.nom + " retiré de la commande.", { type: "info", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } });
        } })])
      ]));
    });
    var choixArticle = el("select", { classe: "b-selection b-selection--petite", "aria-label": "Article à ajouter", "data-test": "ajout-article" }, [el("option", { value: "", texte: "Ajouter un article…" })].concat(D.CARTE.map(function (a) { return el("option", { value: a.nom, texte: a.nom + " · " + L.euros(a.prix) }); })));
    var qteAjout = el("input", { classe: "b-saisie b-saisie--qte", type: "number", min: "1", max: "50", value: "1", "aria-label": "Quantité à ajouter" });
    corps.appendChild(el("tr", { classe: "b-ligne-ajout" }, [
      el("td", {}, [choixArticle]), el("td", { classe: "b-num" }, [qteAjout]), el("td", { colspan: "2" }),
      el("td", { classe: "b-col-case" }, [bouton("Ajouter", { petit: true, action: true, test: "ajouter-ligne", fn: function () {
        var a = trouverArticle(choixArticle.value), q = Math.round(Number(qteAjout.value));
        if (!a) { choixArticle.focus(); return; }
        if (!(q >= 1 && q <= 50)) { qteAjout.setAttribute("aria-invalid", "true"); return; }
        var lignes = c.lignes.slice(), fait = false;
        lignes = lignes.map(function (l) { if (l.nom === a.nom) { fait = true; return { nom: l.nom, qte: l.qte + q, prix: l.prix }; } return l; });
        if (!fait) { lignes.push({ nom: a.nom, qte: q, prix: a.prix }); }
        modifierCommande(c.id, { lignes: lignes }, { texte: "Article ajouté : " + q + " " + a.nom });
      } })])
    ]));
    var tableLignes = el("div", { classe: "b-tableau-cadre b-tableau-cadre--libre", id: "lignes" }, [el("table", { classe: "b-tableau b-tableau--lignes" }, [
      el("thead", {}, [el("tr", {}, [el("th", { texte: "Article" }), el("th", { classe: "b-num", texte: "Quantité" }), el("th", { classe: "b-num", texte: "Prix" }), el("th", { classe: "b-num", texte: "Total" }), el("th", { classe: "b-col-case" })])]),
      corps,
      el("tfoot", {}, [el("tr", {}, [el("td", { colspan: "3", texte: "Total TTC" }), el("td", { classe: "b-num b-total", "data-b-total": "", texte: L.euros(L.totalLignes(c.lignes)) }), el("td")])])
    ])]);
    var feuille = el("div", { classe: "b-carte b-fiche" }, [el("div", { classe: "b-fiche__tete" }, [titre, intelligents]), champs, el("h2", { classe: "b-sous-titre", texte: "Articles" }), tableLignes]);
    zone.appendChild(el("div", { classe: "b-form" }, [
      el("div", { classe: "b-form__entete" }, [lien("Commandes", "#/commandes", "b-bouton b-bouton--petit b-bouton--discret"), V.pager({ index: index, total: toutes.length, aller: function (i) { Log.naviguer("#/commandes/" + toutes[i].id); } })]),
      barre, feuille, blocEncaissement(c),
      V.historique({ lignes: c.historique, surAjouter: function (t) { bus.historiser("commandes", c.id, t); } })
    ]));
  }

  /* Nouvelle commande (formulaire vierge) */
  function vueNouvelle(zone) {
    Log.poserFil([{ libelle: "Commandes", href: "#/commandes" }, { libelle: "Nouvelle commande" }]);
    var lignes = [];
    var clientChamp = el("input", { classe: "b-saisie", id: "nc-client", type: "text", maxlength: "80", list: "nc-clients", placeholder: "Nom du client (facultatif)", "data-focus": "nc-client" });
    var liste = el("datalist", { id: "nc-clients" }, bus.tous("clients").map(function (k) { return el("option", { value: k.nom }); }));
    var canal = el("select", { classe: "b-selection", id: "nc-canal" }, L.CANAUX.map(function (c2) { return el("option", { value: c2, texte: c2 }); }));
    canal.value = "Comptoir";
    var mode = el("select", { classe: "b-selection", id: "nc-mode" }, L.MODES.map(function (c2) { return el("option", { value: c2, texte: c2 }); }));
    mode.value = "À emporter";
    var resume = el("ul", { classe: "b-detail__lignes", "data-b-nc-lignes": "" });
    var totalEl = el("p", { classe: "b-total b-chiffres", texte: L.euros(0) });
    var erreur = el("p", { classe: "b-champ__erreur", role: "alert", hidden: true });
    function majLignes() {
      vider(resume);
      lignes.forEach(function (l, i) {
        resume.appendChild(el("li", {}, [el("span", { texte: l.qte + " × " + l.nom }), el("span", { texte: L.euros(l.qte * l.prix) }), bouton("", { petit: true, discret: true, icone: "croix", aria: "Retirer " + l.nom, fn: function () { lignes.splice(i, 1); majLignes(); } })]));
      });
      totalEl.textContent = L.euros(L.totalLignes(lignes));
    }
    var carte = el("div", { classe: "b-carte-produits" }, D.CARTE.map(function (a) {
      return el("button", { classe: "b-produit", type: "button", "data-produit": a.nom, on: { click: function () {
        var l = lignes.filter(function (x2) { return x2.nom === a.nom; })[0];
        if (l) { l.qte++; } else { lignes.push({ nom: a.nom, qte: 1, prix: a.prix }); }
        erreur.hidden = true; majLignes();
      } } }, [el("span", { classe: "b-produit__nom", texte: a.nom }), el("span", { classe: "b-produit__prix b-chiffres", texte: L.euros(a.prix) })]);
    }));
    var creer = bouton("Créer la commande", { action: true, test: "creer-commande", fn: function () {
      if (!lignes.length) { erreur.textContent = "Ajoutez au moins un article en cliquant sur la carte."; erreur.hidden = false; return; }
      var nomClient = clientChamp.value.replace(/^\s+|\s+$/g, "");
      var cl = nomClient ? bus.tous("clients").filter(function (k) { return L.normaliser(k.nom) === L.normaliser(nomClient); })[0] : null;
      var num = prochainNumero(), m = D.maintenant();
      var n = bus.ajouter("commandes", { id: "C-" + num, num: num, heure: m, promise: m + (mode.value === "Livraison" ? 35 : 20), statut: "preparer", canal: canal.value, mode: mode.value, clientId: cl ? cl.id : null, clientNom: cl ? cl.nom : (nomClient || "Client de passage"), lignes: lignes, note: cl && cl.allergies ? "Allergie : " + cl.allergies.toLowerCase() : "", historique: [] }, { texte: "Créée depuis le bureau" });
      B.toast("Commande " + num + " créée et envoyée en cuisine (démonstration).", { type: "succes" });
      Log.naviguer("#/commandes/" + n.id, { remplacer: true });
    } });
    zone.appendChild(entete("Nouvelle commande", "Cliquez les articles de la carte, choisissez le canal et le mode, puis créez. Elle arrive dans « À préparer »."));
    zone.appendChild(el("div", { classe: "b-nouvelle" }, [
      el("div", { classe: "b-carte" }, [el("h2", { classe: "b-carte__titre", texte: "La carte" }), carte]),
      el("div", { classe: "b-carte b-nouvelle__resume" }, [
        el("div", { classe: "b-champ" }, [el("label", { classe: "b-champ__libelle", "for": "nc-client", texte: "Client" }), clientChamp, liste]),
        el("div", { classe: "b-grille b-grille--2" }, [
          el("div", { classe: "b-champ" }, [el("label", { classe: "b-champ__libelle", "for": "nc-canal", texte: "Canal" }), canal]),
          el("div", { classe: "b-champ" }, [el("label", { classe: "b-champ__libelle", "for": "nc-mode", texte: "Mode" }), mode])
        ]),
        el("h2", { classe: "b-sous-titre", texte: "Articles" }), resume, totalEl, erreur,
        el("div", { classe: "b-ligne-outils" }, [creer, lien("Annuler", "#/commandes", "b-bouton b-bouton--discret")])
      ])
    ]));
  }

  Log.app({
    id: "commandes",
    badge: function () { return bus.tous("commandes").filter(function (c) { return c.statut === "preparer"; }).length; },
    creer: function () { Log.naviguer("#/commandes/nouvelle"); },
    menu: function (route) {
      var tous = bus.tous("commandes"), x = ctx();
      var surCommandes = route.app === "commandes";
      var vue = surCommandes ? (route.chemin[0] || "liste") : "";
      var etat = surCommandes ? L.texteVersEtat(route.requete) : L.texteVersEtat("");
      var nbFiltre = function (id) { var f = DEF_COMMANDES.filtres.filter(function (k) { return k.id === id; })[0]; return tous.filter(function (c) { return f.test(c, x); }).length; };
      var seul = function (id) { return etat.filtres.length === 1 && etat.filtres[0] === id && !etat.facettes.length; };
      var r = [
        { groupe: "Vues" },
        { libelle: "Liste", href: "#/commandes", actif: vue === "liste" && !etat.filtres.length && !etat.facettes.length, compteur: tous.length },
        { libelle: "Kanban", href: "#/commandes/kanban", actif: vue === "kanban" && !etat.filtres.length },
        { libelle: "Graphique par heure", href: "#/commandes/graphique", actif: vue === "graphique" },
        { groupe: "Filtres rapides" },
        { libelle: "À préparer", href: "#/commandes/kanban?f=preparer", actif: seul("preparer"), compteur: nbFiltre("preparer"), test: "nav-preparer" },
        { libelle: "En retard", href: "#/commandes?f=retard", actif: seul("retard"), compteur: nbFiltre("retard"), alerte: nbFiltre("retard") > 0, test: "nav-retard" },
        { libelle: "Livraisons en cours", href: "#/commandes?f=livraison,actives".replace(",actives", "&f=livraison"), actif: false, compteur: tous.filter(function (c) { return c.mode === "Livraison" && c.statut !== "livree"; }).length }
      ];
      r[r.length - 1].href = "#/commandes?" + L.etatVersTexte({ facettes: [], filtres: ["livraison", "actives"], groupe: null });
      r[r.length - 1].actif = etat.filtres.length === 2 && etat.filtres.indexOf("livraison") >= 0 && etat.filtres.indexOf("actives") >= 0;
      var favoris = bus.prefs.lire("favoris:commandes", []) || [];
      if (favoris.length) {
        r.push({ groupe: "Favoris" });
        favoris.forEach(function (f) { var t = L.etatVersTexte(f.etat); r.push({ libelle: f.nom, href: "#/commandes?" + t, actif: route.requete === t && vue === "liste" }); });
      }
      r.push({ groupe: "Outils" });
      r.push({ libelle: "Nouvelle commande", href: "#/commandes/nouvelle", actif: vue === "nouvelle" });
      return r;
    },
    rendre: function (zone, route) {
      var etat = L.texteVersEtat(route.requete);
      var vue = route.chemin[0] || "liste";
      if (vue === "liste") { vueListe(zone, route, etat); }
      else if (vue === "kanban") { vueKanban(zone, route, etat); }
      else if (vue === "graphique") { vueGraphique(zone, route, etat); }
      else if (vue === "nouvelle") { vueNouvelle(zone); }
      else { vueFormulaire(zone, route, vue); }
    }
  });

  /* ---------------------------------------------------------------------
     5. Accueil : lanceur d'apps + tableau de bord du jour
     ------------------------------------------------------------------- */
  function salutation() {
    var h = new Date().getHours();
    return h < 5 ? "Bonsoir" : h < 18 ? "Bonjour" : "Bonsoir";
  }
  function dateLongue() {
    try { return new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }); } catch (e) { return aujourdhui(); }
  }
  function tuile(o) {
    return el("a", { classe: "b-indicateur" + (o.alerte ? " b-indicateur--alerte" : ""), href: o.href, "data-indicateur": o.id }, [
      el("span", { classe: "b-indicateur__libelle", texte: o.libelle }),
      el("strong", { classe: "b-indicateur__valeur b-chiffres", texte: String(o.valeur) }),
      el("span", { classe: "b-indicateur__aide", texte: o.aide })
    ]);
  }
  /* Mascotte Pelyo : une petite toque aux yeux contents. Elle cligne des yeux et se balance doucement ; un clic la fait sauter de joie. */
  function mascotte() {
    var svg = '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' +
      '<g class="b-mascotte__corps">' +
      '<path class="b-mascotte__toque" d="M17 34c-6.500-1-10-6-8.500-11.500C10 17 15 14.500 20 16c1.500-5.500 7-9 12-9s10.500 3.500 12 9c5-1.500 10 1 11.500 6.500C57 28 53.500 33 47 34v12a3 3 0 0 1-3 3H20a3 3 0 0 1-3-3z"/>' +
      '<path class="b-mascotte__bande" d="M17 41h30v5a3 3 0 0 1-3 3H20a3 3 0 0 1-3-3z"/>' +
      '<g class="b-mascotte__yeux"><path d="M22.500 30.500c1.200-3 4.800-3 6 0M35.500 30.500c1.200-3 4.800-3 6 0"/></g>' +
      '<ellipse class="b-mascotte__joue" cx="21" cy="35.500" rx="3" ry="1.800"/><ellipse class="b-mascotte__joue" cx="43" cy="35.500" rx="3" ry="1.800"/>' +
      '<path class="b-mascotte__bouche" d="M28.500 35.500c1.800 2.600 5.200 2.600 7 0"/>' +
      '</g></svg>';
    var m = el("button", { type: "button", classe: "b-mascotte", "aria-label": "Mascotte Pelyo, cliquez pour la faire sourire", html: svg });
    m.addEventListener("click", function () {
      m.classList.remove("b-mascotte--joie"); void m.offsetWidth; m.classList.add("b-mascotte--joie");
      racine.setTimeout(function () { m.classList.remove("b-mascotte--joie"); }, 900);
    });
    return m;
  }
  /* Graphique de fond des chiffres du jour : commandes reçues par demi-heure, calculé sur les vraies commandes. */
  function fondCommandes(commandes) {
    var h = commandes.map(function (c) { return c.heure; }).filter(function (v) { return v != null; });
    if (!h.length) { return null; }
    var debut = Math.floor(Math.min.apply(null, h) / 30), fin = Math.floor(Math.max.apply(null, h) / 30) + 1, n = Math.max(fin - debut, 3), i, nb = [];
    for (i = 0; i < n; i++) { nb.push(0); }
    commandes.forEach(function (c) { if (c.heure != null) { nb[Math.min(n - 1, Math.floor(c.heure / 30) - debut)]++; } });
    var max = Math.max.apply(null, nb) || 1, W = 100, H = 40, pts = nb.map(function (v, k) { return [n === 1 ? W / 2 : (k * W) / (n - 1), H - 4 - (v / max) * (H - 10)]; });
    var d = pts.map(function (p, k) {
      if (!k) { return "M" + p[0].toFixed(2) + " " + p[1].toFixed(2); }
      var q = pts[k - 1], cx = ((q[0] + p[0]) / 2).toFixed(2);
      return "C" + cx + " " + q[1].toFixed(2) + " " + cx + " " + p[1].toFixed(2) + " " + p[0].toFixed(2) + " " + p[1].toFixed(2);
    }).join(" ");
    var pic = nb.indexOf(max), minutesPic = (debut + pic) * 30;
    var svg = '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-hidden="true" focusable="false"><defs><linearGradient id="b-fond-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".32"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>' +
      '<path class="b-fondcmd__aire" d="' + d + " L" + W + " " + H + " L0 " + H + 'Z" fill="url(#b-fond-grad)"/><path class="b-fondcmd__ligne" d="' + d + '" fill="none" stroke="currentColor" stroke-width="1.4" vector-effect="non-scaling-stroke"/></svg>';
    return el("div", { classe: "b-fondcmd", "data-b-fondcmd": nb.join(","), "data-b-pic": L.heure(minutesPic), title: "Commandes reçues par demi-heure", role: "img", "aria-label": "Commandes par demi-heure : pic à " + L.heure(minutesPic) + " avec " + max + " commande" + (max > 1 ? "s" : "") }, [
      el("div", { classe: "b-fondcmd__svg", html: svg }),
      el("p", { classe: "b-fondcmd__legende", texte: "Commandes par demi-heure · pic à " + L.heure(minutesPic) + " (" + max + ")" })
    ]);
  }
  /* Premiers pas : barre de progression, étapes déduites des données, choix du type d'établissement. */
  function premiersPas() {
    if (bus.prefs.lire("premiers-pas:masque", false)) { return null; }
    var Sv = racine.PelyoBureauService, planning = bus.meta.lire("service:publication", {}) || {};
    var lundi = Sv && Sv.lundi ? Sv.lundi(new Date(), 0) : "";
    var etapes = L.etapesDemarrage({
      type: bus.prefs.lire("type-etablissement", null), carte: bus.tous("carte").length, equipe: bus.tous("equipe").length, planningPublie: !!planning[lundi],
      commandes: bus.tous("commandes").length, reglements: bus.tous("commandes").filter(function (c) { return !!c.reglement; }).length
    });
    var faites = etapes.filter(function (x) { return x.fait; }).length;
    if (faites === etapes.length) { return null; }
    var liste = el("ol", { classe: "b-pas__liste" });
    etapes.forEach(function (x) {
      var contenu = [
        el("span", { classe: "b-pas__coche" + (x.fait ? " b-pas__coche--faite" : ""), "aria-hidden": "true", html: x.fait ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : "" }),
        el("span", { classe: "b-pas__texte" }, [el("strong", { texte: x.libelle }), el("span", { classe: "b-pas__aide", texte: x.aide })])
      ];
      var ligne = el("li", { classe: "b-pas__etape" + (x.fait ? " b-pas__etape--faite" : ""), "data-b-pas": x.id, "data-fait": x.fait ? "oui" : "non" });
      if (x.href && !x.fait) { ligne.appendChild(el("a", { classe: "b-pas__ligne b-pas__lien", href: x.href }, contenu)); }
      else { ligne.appendChild(el("div", { classe: "b-pas__ligne" }, contenu)); }
      liste.appendChild(ligne);
    });
    var prochaine = etapes.filter(function (x) { return !x.fait; })[0];
    var suite = prochaine.href ? el("a", { classe: "b-pas__suite b-lien", href: prochaine.href, texte: prochaine.libelle + " →" }) : el("span", { classe: "b-pas__suite", texte: prochaine.libelle });
    return el("section", { classe: "b-pas", "aria-label": "Premiers pas", "data-b-premiers-pas": faites + "/" + etapes.length }, [
      el("div", { classe: "b-pas__tete" }, [
        mascotte(),
        el("strong", { classe: "b-pas__titre", texte: "Premiers pas" }),
        el("span", { classe: "b-pas__compte b-chiffres b-texte-doux", texte: faites + "/" + etapes.length }),
        el("span", { classe: "b-pas__prochaine" }, [el("span", { classe: "b-texte-doux", texte: "Prochaine étape : " }), suite]),
        bouton("Masquer", { petit: true, discret: true, test: "masquer-premiers-pas", fn: function () {
          bus.prefs.ecrire("premiers-pas:masque", true); Log.rendre();
          B.toast("Premiers pas masqués. Retrouvez-les avec Ctrl K : « Réafficher les premiers pas ».", { type: "info", action: { libelle: "Annuler", fn: function () { bus.prefs.ecrire("premiers-pas:masque", false); Log.rendre(); } } });
        } })
      ]),
      el("details", { classe: "b-pas__detail" }, [
        el("summary", { texte: "Voir les " + etapes.length + " étapes" }),
        el("div", { classe: "b-pas__barre", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(etapes.length), "aria-valuenow": String(faites), "aria-label": "Avancement des premiers pas" }, [el("span", { classe: "b-pas__remplie b-pas__remplie--" + faites })]),
        liste
      ])
    ]);
  }
  /* Onglets de l'accueil : tableau de bord du jour, assistant IA. */
  function onglets(actif) {
    function o(id, libelle, href) { return el("a", { classe: "b-onglet" + (actif === id ? " b-onglet--actif" : ""), href: href, "aria-current": actif === id ? "page" : null, "data-b-onglet": id, texte: libelle }); }
    return el("nav", { classe: "b-onglets", "aria-label": "Sections de l'accueil" }, [o("jour", "Tableau de bord", "#/accueil"), o("ia", "Assistant IA", "#/accueil/ia")]);
  }
  Log.app({
    id: "accueil",
    menu: function (route) {
      var ia = route && route.chemin && route.chemin[0] === "ia";
      return [{ groupe: "Accueil" }, { libelle: "Tableau de bord du jour", href: "#/accueil", actif: !ia }, { libelle: "Assistant IA", href: "#/accueil/ia", actif: ia, test: "nav-ia" }, { groupe: "Raccourcis" },
        { libelle: "Commandes à préparer", href: "#/commandes/kanban?f=preparer" }, { libelle: "Alertes de stock", href: "#/stock/alertes" }, { libelle: "Bibliothèque", href: "#/bibliotheque" }, { libelle: "État du logiciel", href: "#/sante" }];
    },
    rendre: function (zone, route) {
      if (route && route.chemin && route.chemin[0] === "ia" && racine.PelyoIA) { racine.PelyoIA.page(zone, route, onglets("ia")); return; }
      Log.poserFil([{ libelle: "Accueil" }]);
      var x = ctx(), cmd = bus.tous("commandes"), ind = L.indicateurs(cmd, x.maintenant);
      var stockBas = bus.tous("stock").filter(function (s) { return L.etatStock(s) !== "ok"; }).length;
      var relancer = bus.tous("clients").filter(function (k) { return L.segmentClient(k) === "relancer"; }).length;
      var compte = bus.prefs.lire("compte", null);
      var prenom = (compte && compte.nom ? compte.nom : D.RESTAURANT.gerant).split(" ")[0];
      zone.appendChild(entete(salutation() + " " + prenom, dateLongue() + " · " + D.RESTAURANT.nom));
      zone.appendChild(onglets("jour"));
      var pas = premiersPas();
      if (pas) { zone.appendChild(pas); }
      var Sv = racine.PelyoBureauService, auj = D.jour();
      var livreurs = bus.tous("livreurs"), enTournee = livreurs.filter(function (l) { return Sv.statutLivreur(l, cmd) === "tournee"; }).length, dispos = livreurs.filter(function (l) { return Sv.statutLivreur(l, cmd) === "dispo"; }).length;
      var travail = {}; bus.tous("planning").forEach(function (c) { if (c.jour === auj && c.membre) { travail[c.membre] = true; } });
      var nbTravail = Object.keys(travail).length, publiee = !!(bus.meta.lire("service:publication", {}) || {})[Sv.lundi(new Date(), 0)];
      var nonPubl = racine.PelyoPublication ? racine.PelyoPublication.nonPubliees() : 0;
      var arappeler = Sv.statsAppels(bus.tous("appels")).arappeler;
      var fond = fondCommandes(cmd);
      var carteCa = tuile({ id: "ca", libelle: "Ventes du jour", valeur: L.euros(ind.ca), aide: ind.total + " commandes · panier moyen " + L.euros(ind.panier), href: "#/commandes/graphique?" });
      carteCa.classList.add("b-indicateur--courbe");
      if (fond) { carteCa.appendChild(fond); }
      zone.appendChild(el("section", { classe: "b-indicateurs b-indicateurs--accueil", "aria-label": "Tableau de bord du jour" }, [
        carteCa,
        tuile({ id: "preparer", libelle: "À préparer en cuisine", valeur: ind.preparer, aide: ind.encours + " en cours", href: "#/cuisine" }),
        tuile({ id: "retard", libelle: "En retard", valeur: ind.retard, aide: ind.retard ? "à traiter en premier" : "aucun retard, bravo", href: "#/commandes?f=retard", alerte: ind.retard > 0 }),
        tuile({ id: "livraison", libelle: "Livreurs en tournée", valeur: enTournee, aide: dispos + " disponible" + (dispos > 1 ? "s" : ""), href: "#/livraison" }),
        tuile({ id: "equipe", libelle: "Au travail aujourd'hui", valeur: nbTravail, aide: publiee ? "planning de la semaine publié" : "planning à publier", href: "#/equipe" }),
        tuile({ id: "stock", libelle: "Stock sous le seuil", valeur: stockBas, aide: stockBas ? "à commander" : "tout est bon", href: "#/stock/alertes" })
      ]));
      var suivis = [
        relancer ? { id: "relancer", t: relancer + " client" + (relancer > 1 ? "s" : "") + " à relancer", href: "#/clients?f=relancer" } : null,
        arappeler ? { id: "rappeler", t: arappeler + " appel" + (arappeler > 1 ? "s" : "") + " à rappeler", href: "#/telephone" } : null,
        nonPubl ? { id: "modifs", t: nonPubl + " employé" + (nonPubl > 1 ? "s" : "") + " : planning modifié à publier", href: "#/equipe" } : null
      ].filter(function (x) { return x; });
      if (suivis.length) {
        zone.appendChild(el("div", { classe: "b-suivis", "data-b-suivis": String(suivis.length) }, [el("span", { classe: "b-texte-doux", texte: "À suivre" })].concat(suivis.map(function (x) {
          return el("a", { classe: "b-lien b-suivis__lien", href: x.href, "data-b-suivi": x.id, texte: x.t });
        }))));
      }
    }
  });

  /* ---------------------------------------------------------------------
     6. Palette : données et actions des apps
     ------------------------------------------------------------------- */
  var PUCE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  var fournisseursPalette = [];
  function enregistrerPalette() {
    var liste = [
      { id: "cmd-nouvelle", libelle: "Nouvelle commande", groupe: "Actions", type: "Commandes", motsCles: ["creer", "ajouter", "commande"], raccourci: "Alt+N", action: function () { Log.naviguer("#/commandes/nouvelle"); } },
      { id: "cmd-kanban", libelle: "Commandes en kanban", groupe: "Actions", type: "Vue", motsCles: ["colonnes", "tableau"], action: function () { Log.naviguer("#/commandes/kanban"); } },
      { id: "cmd-retard", libelle: "Commandes en retard", groupe: "Actions", type: "Filtre", motsCles: ["retard", "urgent"], action: function () { Log.naviguer("#/commandes?f=retard"); } },
      { id: "cmd-graphique", libelle: "Graphique des commandes par heure", groupe: "Actions", type: "Vue", motsCles: ["statistiques", "heure", "rush"], action: function () { Log.naviguer("#/commandes/graphique"); } },
      { id: "cmd-exporter", libelle: "Exporter les commandes (CSV)", groupe: "Actions", type: "Export", motsCles: ["csv", "excel", "telecharger"], action: function () { exporter(bus.tous("commandes")); } },
      { id: "cmd-importer", libelle: "Importer des commandes (CSV)", groupe: "Actions", type: "Import", motsCles: ["csv", "excel", "fichier"], action: function () { Log.naviguer("#/commandes"); racine.setTimeout(ouvrirImport, 30); } }
    ];
    var m = ctx().maintenant;
    bus.tous("commandes").forEach(function (c) {
      liste.push({ id: "donnee-" + c.id, libelle: "Commande " + c.num + " · " + c.clientNom, groupe: "Commandes du jour", type: L.enRetard(c, m) ? "En retard" : L.statut(c.statut).libelle, motsCles: c.lignes.map(function (l) { return l.nom; }), icone: PUCE, action: function () { Log.naviguer("#/commandes/" + c.id); } });
    });
    fournisseursPalette.forEach(function (f) { try { liste = liste.concat(f() || []); } catch (e) { Log.noterIncident(e, "palette"); } });
    B.palette.enregistrer(liste);
  }
  /* État vide d'une liste. Si la collection est vraiment vide (pas seulement filtrée), on propose de charger
     un exemple de restaurant, avec confirmation car cela remplace commandes, clients et stock du jour. */
  function chargerExemple() {
    B.confirmer({ titre: "Charger les données d'exemple ?", texte: "Les commandes, clients et stock du jour sont remplacés par un exemple de restaurant. Vos réglages et favoris sont gardés.",
      confirmer: "Charger l'exemple", annuler: "Annuler",
      surOui: function () { D.initialiser(bus, { forcer: true }); B.toast("Données d'exemple chargées.", { type: "succes" }); } });
  }
  function videListe(collection, filtre, sansDonnees) {
    if (bus.tous(collection).length) { return filtre; }
    return { picto: sansDonnees.picto || "caisse", fantome: sansDonnees.fantome || "liste", titre: sansDonnees.titre, texte: sansDonnees.texte,
      actions: [{ libelle: "Charger les données d'exemple", fn: chargerExemple }] };
  }
  var attentePalette = null;
  bus.on("magasin.change", function () {
    if (attentePalette) { return; }
    attentePalette = racine.setTimeout(function () { attentePalette = null; enregistrerPalette(); }, 60);
  });

  racine.PelyoApps = {
    mascotte: mascotte,
    kanbanService: function (zone, route) { vueKanban(zone, route, L.texteVersEtat("")); },
    ctx: ctx, pastilleStatut: pastilleStatut, etiquette: etiquette, entete: entete,
    champLecture: champLecture, champEdition: champEdition, vuesDe: vuesDe, nombre: nombre,
    videListe: videListe, chargerExemple: chargerExemple, changerStatut: changerStatut, changerStatutLot: changerStatutLot, creerRapide: creerRapide, exporter: exporter,
    ouvrirImport: ouvrirImport, dupliquer: dupliquer, DEF_COMMANDES: DEF_COMMANDES, EXEMPLE_CSV: EXEMPLE_CSV,
    paletteFournisseur: function (f) { fournisseursPalette.push(f); },
    enregistrerPalette: enregistrerPalette
  };
}(window));
