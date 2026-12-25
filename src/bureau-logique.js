/* =============================================================================
   PELYO BUREAU — logique pure du logiciel (étapes D, F, G : 8 déc. 2026)
   ES5 strict, aucune dépendance, aucun accès au DOM : tout se teste dans Node
   (outils/tests/bureau-logiciel.test.js).
   Contenu : statuts, formats (heure, euros), recherche à facettes (champs,
   filtres, regroupements, favoris sérialisés dans l'adresse), tri, CSV
   (export protégé contre l'injection de formules, lecture tolérante, import
   des commandes avec aperçu), commandes par heure, bibliothèque des modules
   (état, dépendances), segments clients, état du stock, recherche des réglages.
   Expose window.PelyoBureauLogique (module.exports dans Node).
   ========================================================================== */
(function (racine) {
  "use strict";

  /* ---------------------------------------------------------------------
     1. Statuts et formats
     ------------------------------------------------------------------- */
  var STATUTS = [
    { id: "preparer", libelle: "À préparer", pastille: "preparer", suivant: "Marquer en cours" },
    { id: "encours", libelle: "En cours", pastille: "encours", suivant: "Marquer prête" },
    { id: "prete", libelle: "Prête", pastille: "prete", suivant: "Marquer livrée" },
    { id: "livree", libelle: "Livrée", pastille: "neutre", suivant: null }
  ];
  var PLATEFORMES = ["Uber Eats", "Deliveroo", "Just Eat"];
  var CANAUX = ["Téléphone IA", "Comptoir", "Lien QR", "Uber Eats", "Deliveroo", "Just Eat"];
  function estPlateforme(canal) { return PLATEFORMES.indexOf(canal) >= 0; }
  var MODES = ["Sur place", "À emporter", "Livraison"];

  function statut(id) {
    var i;
    for (i = 0; i < STATUTS.length; i++) { if (STATUTS[i].id === id) { return STATUTS[i]; } }
    return null;
  }
  function indexStatut(id) {
    var i;
    for (i = 0; i < STATUTS.length; i++) { if (STATUTS[i].id === id) { return i; } }
    return -1;
  }
  function statutSuivant(id) {
    var i = indexStatut(id);
    return i >= 0 && i < STATUTS.length - 1 ? STATUTS[i + 1].id : null;
  }

  var ACCENTS = { "à": "a", "â": "a", "ä": "a", "ç": "c", "é": "e", "è": "e", "ê": "e", "ë": "e", "î": "i", "ï": "i", "ô": "o", "ö": "o", "ù": "u", "û": "u", "ü": "u", "ÿ": "y", "œ": "oe", "æ": "ae" };
  function normaliser(texte) {
    var s = String(texte == null ? "" : texte).toLowerCase();
    if (typeof s.normalize === "function") { s = s.normalize("NFD").replace(/[̀-ͯ]/g, ""); }
    s = s.replace(/[^\u0000-~]/g, function (c) { return ACCENTS[c] || c; });
    return s.replace(/[^a-z0-9]+/g, " ").replace(/^\s+|\s+$/g, "");
  }
  function deux(n) { return (n < 10 ? "0" : "") + n; }

  /* Minutes depuis minuit -> "12:05". */
  function heure(minutes) {
    if (minutes == null || isNaN(minutes)) { return "—"; }
    var m = ((Math.round(minutes) % 1440) + 1440) % 1440;
    return deux(Math.floor(m / 60)) + ":" + deux(m % 60);
  }
  /* "12:05", "12h05", "12 h" -> minutes, ou null si invalide. */
  function lireHeure(texte) {
    var m = /^\s*(\d{1,2})\s*(?:h|:)\s*(\d{0,2})\s*$/i.exec(String(texte == null ? "" : texte));
    if (!m) { return null; }
    var h = parseInt(m[1], 10), mi = m[2] ? parseInt(m[2], 10) : 0;
    if (h > 23 || mi > 59) { return null; }
    return h * 60 + mi;
  }
  /* Centimes -> "1 234,50 €" (espace fine insécable pour les milliers). */
  function euros(centimes) {
    var n = Math.round(Number(centimes) || 0);
    var neg = n < 0;
    var s = (Math.abs(n) / 100).toFixed(2).split(".");
    var ent = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return (neg ? "−" : "") + ent + "," + s[1] + " €";
  }
  /* "12,50", "12.5 €", "1 234,00" -> centimes, ou null. */
  function lireEuros(texte) {
    var s = String(texte == null ? "" : texte).replace(/[\s  €]/g, "").replace(",", ".");
    if (!/^-?\d+(\.\d{1,2})?$/.test(s)) { return null; }
    return Math.round(parseFloat(s) * 100);
  }
  function totalLignes(lignes) {
    return (lignes || []).reduce(function (t, l) { return t + (Number(l.qte) || 0) * (Number(l.prix) || 0); }, 0);
  }
  /* Postes de préparation : les boissons partent au bar, le reste en cuisine. */
  var RE_BAR = /(^|[^a-z])(coca|cola|eau|jus|limonade|soda|perrier|orangina|fanta|sprite|ice tea|sirop|biere|cidre|vin|cafe|expresso|espresso|cappuccino|the|boisson|mojito|spritz|cocktail|lait)([^a-z]|$)/;
  var RE_PAS_BAR = /(gateau|creme|sauce|gourmand|tiramisu|cake|glace|tarte|mousse)/;
  /* Vin, cidre et thé ne désignent une boisson qu'en tête de nom (« Vin rouge », « Cidre brut »), pas dans « Moules au cidre » ou « Pizza au vin blanc ». */
  var RE_DEBUT = /^(vin|cidre|the|cafe|lait|bi[eè]re)(\s|$)/;
  function posteDe(nom) {
    var n = normaliser(nom);
    if (/^(verre|bouteille|pichet|carafe) (de |d )/.test(n)) { return "bar"; }
    if (!RE_BAR.test(n) || RE_PAS_BAR.test(n.replace(/^the glace/, ""))) { return "cuisine"; }
    if (/(^|[^a-z])(vin|cidre|the)([^a-z]|$)/.test(n) && !RE_DEBUT.test(n) && !/(coca|cola|eau|jus|limonade|soda|biere|cafe|espresso|expresso)/.test(n)) { return "cuisine"; }
    return "bar";
  }
  function postes(lignes) {
    var r = { cuisine: 0, bar: 0 };
    (lignes || []).forEach(function (l) { r[posteDe(l.nom)] += Number(l.qte) || 0; });
    return r;
  }
  /* « Cuisine 2 · Bar 1 » : ce que part réellement faire l'envoi. */
  function detailEnvoi(lignes) {
    var p = postes(lignes), t = [];
    if (p.cuisine) { t.push("Cuisine " + p.cuisine); }
    if (p.bar) { t.push("Bar " + p.bar); }
    return t.join(" · ");
  }
  /* Montant géant : les euros en grand, les centimes en gris. */
  function montantGeant(centimes) {
    var n = Math.abs(Math.round(Number(centimes) || 0)), c = String(n % 100);
    return { signe: Number(centimes) < 0 ? "−" : "", euros: String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, " "), centimes: "," + (c.length < 2 ? "0" + c : c) + " €" };
  }
  /* Partage en parts égales au centime près : la somme des parts est toujours le total. */
  function repartir(centimes, convives) {
    var n = Math.max(1, Math.min(50, Math.round(Number(convives) || 1))), total = Math.round(Number(centimes) || 0), base = Math.floor(total / n), reste = total - base * n, i, r = [];
    for (i = 0; i < n; i++) { r.push(base + (i < reste ? 1 : 0)); }
    return r;
  }
  /* Premiers pas : chaque étape se déduit des données réelles, rien n'est coché à la main. */
  var TYPES_ETABLISSEMENT = [
    { id: "snack", libelle: "Snack, kebab, fast-food" }, { id: "pizzeria", libelle: "Pizzeria" },
    { id: "restaurant", libelle: "Restaurant" }, { id: "cafe", libelle: "Café, boulangerie" }
  ];
  function etapesDemarrage(e) {
    return [
      { id: "carte", libelle: "Renseigner votre carte", aide: "Plats, prix et disponibilité.", fait: e.carte > 0, href: "#/cuisine/carte" },
      { id: "equipe", libelle: "Ajouter votre équipe", aide: "Au moins une personne en plus de vous.", fait: e.equipe > 1, href: "#/equipe/membres" },
      { id: "planning", libelle: "Publier le planning de la semaine", aide: "Brouillon d'abord, publié quand il est prêt.", fait: !!e.planningPublie, href: "#/equipe" },
      { id: "commande", libelle: "Recevoir une première commande", aide: "Par téléphone, au comptoir ou en ligne.", fait: e.commandes > 0, href: "#/commandes/nouvelle" },
      { id: "paiement", libelle: "Enregistrer un premier règlement", aide: "Depuis la fiche d'une commande.", fait: e.reglements > 0, href: "#/commandes" }
    ];
  }
  function nbArticles(lignes) {
    return (lignes || []).reduce(function (t, l) { return t + (Number(l.qte) || 0); }, 0);
  }
  function resumeLignes(lignes) {
    return (lignes || []).map(function (l) { return l.qte + " " + l.nom; }).join(" + ");
  }
  /* Une commande non terminée dont l'heure promise est passée. */
  function enRetard(c, maintenant) {
    return !!c && (c.statut === "preparer" || c.statut === "encours") && c.promise != null && c.promise < maintenant;
  }

  /* ---------------------------------------------------------------------
     2. Recherche à facettes (schéma Odoo : champs, filtres, regroupements)
     def = { champs:[{id, libelle, valeur(o)}], filtres:[{id, libelle, groupe, test(o, ctx)}],
             regroupements:[{id, libelle, cle(o, ctx), libelleCle(k), ordre:[…]}] }
     etat = { facettes:[{champ, valeurs:[…]}], filtres:[ids], groupe:id|null }
     Même champ : OU entre les valeurs. Champs différents : ET.
     Filtres d'un même groupe : OU. Groupes différents : ET.
     ------------------------------------------------------------------- */
  function etatVide() { return { facettes: [], filtres: [], groupe: null }; }
  function copierEtat(e) {
    e = e || etatVide();
    return {
      facettes: (e.facettes || []).map(function (f) { return { champ: f.champ, valeurs: (f.valeurs || []).slice() }; }),
      filtres: (e.filtres || []).slice(),
      groupe: e.groupe || null
    };
  }
  function trouver(liste, id) {
    var i;
    for (i = 0; i < (liste || []).length; i++) { if (liste[i].id === id) { return liste[i]; } }
    return null;
  }
  function ajouterFacette(etat, champ, valeur) {
    var e = copierEtat(etat), v = String(valeur == null ? "" : valeur).replace(/^\s+|\s+$/g, ""), i;
    if (!v) { return e; }
    for (i = 0; i < e.facettes.length; i++) {
      if (e.facettes[i].champ === champ) {
        if (e.facettes[i].valeurs.indexOf(v) < 0) { e.facettes[i].valeurs.push(v); }
        return e;
      }
    }
    e.facettes.push({ champ: champ, valeurs: [v] });
    return e;
  }
  function retirerFacette(etat, champ) {
    var e = copierEtat(etat);
    e.facettes = e.facettes.filter(function (f) { return f.champ !== champ; });
    return e;
  }
  function basculerFiltre(etat, id) {
    var e = copierEtat(etat), i = e.filtres.indexOf(id);
    if (i >= 0) { e.filtres.splice(i, 1); } else { e.filtres.push(id); }
    return e;
  }
  function valeurChamp(def, champ, o) {
    if (champ === "tout") {
      return (def.champs || []).map(function (c) { return c.valeur(o); }).join(" ");
    }
    var c = trouver(def.champs, champ);
    return c ? c.valeur(o) : "";
  }
  function correspondFacette(def, f, o) {
    var texte = normaliser(valeurChamp(def, f.champ, o));
    var i;
    for (i = 0; i < f.valeurs.length; i++) {
      var v = normaliser(f.valeurs[i]);
      if (!v || texte.indexOf(v) >= 0) { return true; }
    }
    return false;
  }
  function filtrer(liste, def, etat, ctx) {
    etat = etat || etatVide();
    var groupes = {}, ordreGroupes = [];
    (etat.filtres || []).forEach(function (id) {
      var f = trouver(def.filtres, id);
      if (!f) { return; }
      var g = f.groupe || f.id;
      if (!groupes[g]) { groupes[g] = []; ordreGroupes.push(g); }
      groupes[g].push(f);
    });
    return (liste || []).filter(function (o) {
      var i, j, ok;
      for (i = 0; i < (etat.facettes || []).length; i++) {
        if (!correspondFacette(def, etat.facettes[i], o)) { return false; }
      }
      for (i = 0; i < ordreGroupes.length; i++) {
        ok = false;
        for (j = 0; j < groupes[ordreGroupes[i]].length; j++) {
          if (groupes[ordreGroupes[i]][j].test(o, ctx || {})) { ok = true; break; }
        }
        if (!ok) { return false; }
      }
      return true;
    });
  }
  function regrouper(liste, def, groupeId, ctx) {
    var g = trouver(def.regroupements, groupeId);
    if (!g) { return [{ cle: null, libelle: null, elements: (liste || []).slice() }]; }
    var paquets = {}, cles = [];
    (liste || []).forEach(function (o) {
      var k = String(g.cle(o, ctx || {}));
      if (!paquets[k]) { paquets[k] = []; cles.push(k); }
      paquets[k].push(o);
    });
    if (g.ordre) {
      cles.sort(function (a, b) {
        var ia = g.ordre.indexOf(a), ib = g.ordre.indexOf(b);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || (a < b ? -1 : a > b ? 1 : 0);
      });
    } else {
      cles.sort(function (a, b) { var na = normaliser(a), nb = normaliser(b); return na < nb ? -1 : na > nb ? 1 : 0; });
    }
    return cles.map(function (k) {
      return { cle: k, libelle: g.libelleCle ? g.libelleCle(k) : k, elements: paquets[k] };
    });
  }
  /* Propositions sous la barre de recherche : « Rechercher Client pour : … ». */
  function propositions(texte, def) {
    var t = String(texte == null ? "" : texte).replace(/^\s+|\s+$/g, "");
    if (!t) { return []; }
    var r = [{ champ: "tout", libelle: "Rechercher partout pour : " + t, valeur: t }];
    (def.champs || []).forEach(function (c) { r.push({ champ: c.id, libelle: "Rechercher " + c.libelle + " pour : " + t, valeur: t }); });
    return r;
  }
  /* Libellés des facettes affichées dans la barre. */
  function libellesFacettes(def, etat) {
    var r = [];
    (etat.facettes || []).forEach(function (f) {
      var c = f.champ === "tout" ? { libelle: "Partout" } : trouver(def.champs, f.champ);
      r.push({ type: "champ", cle: f.champ, titre: c ? c.libelle : f.champ, texte: f.valeurs.join(" ou ") });
    });
    if ((etat.filtres || []).length) {
      r.push({ type: "filtres", cle: "filtres", titre: "Filtres", texte: etat.filtres.map(function (id) { var f = trouver(def.filtres, id); return f ? f.libelle : id; }).join(" ou ") });
    }
    if (etat.groupe) {
      var g = trouver(def.regroupements, etat.groupe);
      r.push({ type: "groupe", cle: "groupe", titre: "Regroupé par", texte: g ? g.libelle : etat.groupe });
    }
    return r;
  }
  /* L'état tient dans l'adresse : ?f=retard,preparer&g=canal&q=client:karim|tout:tacos */
  function etatVersTexte(etat) {
    etat = etat || etatVide();
    var p = [];
    if (etat.filtres && etat.filtres.length) { p.push("f=" + etat.filtres.map(encodeURIComponent).join(",")); }
    if (etat.groupe) { p.push("g=" + encodeURIComponent(etat.groupe)); }
    if (etat.facettes && etat.facettes.length) {
      p.push("q=" + etat.facettes.map(function (f) {
        return encodeURIComponent(f.champ) + ":" + f.valeurs.map(function (x) { return encodeURIComponent(x).replace(/~/g, "%7E"); }).join("~");
      }).join("|"));
    }
    return p.join("&");
  }
  function texteVersEtat(texte) {
    var e = etatVide();
    String(texte || "").replace(/^\?/, "").split("&").forEach(function (morceau) {
      var i = morceau.indexOf("=");
      if (i < 1) { return; }
      var k = morceau.slice(0, i), v = morceau.slice(i + 1);
      try {
        if (k === "f" && v) { e.filtres = v.split(",").map(decodeURIComponent).filter(Boolean); }
        else if (k === "g" && v) { e.groupe = decodeURIComponent(v); }
        else if (k === "q" && v) {
          v.split("|").forEach(function (f) {
            var j = f.indexOf(":");
            if (j < 1) { return; }
            var valeurs = f.slice(j + 1).split("~").map(decodeURIComponent).filter(Boolean);
            if (valeurs.length) { e.facettes.push({ champ: decodeURIComponent(f.slice(0, j)), valeurs: valeurs }); }
          });
        }
      } catch (err) { /* adresse abîmée : on garde ce qui est lisible */ }
    });
    return e;
  }

  /* Tri stable d'une liste d'objets. */
  function trier(liste, valeur, sens) {
    var l = (liste || []).map(function (o, i) { return { o: o, i: i, v: valeur(o) }; });
    l.sort(function (a, b) {
      var va = a.v, vb = b.v, c;
      if (typeof va === "string" || typeof vb === "string") {
        va = normaliser(va); vb = normaliser(vb);
        c = va < vb ? -1 : va > vb ? 1 : 0;
      } else {
        c = (va == null ? -Infinity : va) - (vb == null ? -Infinity : vb);
      }
      return (sens === "desc" ? -c : c) || (a.i - b.i);
    });
    return l.map(function (x) { return x.o; });
  }

  /* ---------------------------------------------------------------------
     3. CSV (séparateur « ; » pour Excel en français, BOM UTF-8)
     ------------------------------------------------------------------- */
  function csvEchapper(valeur, separateur) {
    var s = valeur == null ? "" : String(valeur), sep = separateur || ";";
    /* Injection de formules : une cellule qui commence par = + @ (ou - suivi d'autre chose qu'un nombre)
       serait exécutée par le tableur. On la neutralise avec une apostrophe. */
    if (/^[=+@\t\r]/.test(s) || (/^-/.test(s) && !/^-\d+([.,]\d+)?$/.test(s))) { s = "'" + s; }
    if (s.indexOf(sep) >= 0 || /["\n\r]/.test(s)) { s = '"' + s.replace(/"/g, '""') + '"'; }
    return s;
  }
  function csvExporter(objets, colonnes, separateur) {
    var sep = separateur || ";";
    var lignes = [colonnes.map(function (c) { return csvEchapper(c.libelle, sep); }).join(sep)];
    (objets || []).forEach(function (o) {
      lignes.push(colonnes.map(function (c) { return csvEchapper(c.valeur(o), sep); }).join(sep));
    });
    return "﻿" + lignes.join("\r\n") + "\r\n";
  }
  function detecterSeparateur(texte) {
    var premiere = "", dans = false, i, ch;
    for (i = 0; i < texte.length; i++) {
      ch = texte.charAt(i);
      if (ch === '"') { dans = !dans; }
      if (!dans && (ch === "\n" || ch === "\r")) { break; }
      if (!dans) { premiere += ch; }
    }
    var n = { ";": premiere.split(";").length, ",": premiere.split(",").length, "\t": premiere.split("\t").length };
    if (n[";"] >= n[","] && n[";"] >= n["\t"] && n[";"] > 1) { return ";"; }
    if (n["\t"] > n[","]) { return "\t"; }
    return ",";
  }
  /* Lecture RFC 4180 : guillemets, guillemets doublés, retours à la ligne dans une cellule, CRLF. */
  function csvLire(texte, separateur) {
    var s = String(texte == null ? "" : texte).replace(/^﻿/, "");
    var sep = separateur || detecterSeparateur(s);
    var lignes = [], ligne = [], cellule = "", dans = false, i, ch;
    for (i = 0; i < s.length; i++) {
      ch = s.charAt(i);
      if (dans) {
        if (ch === '"') {
          if (s.charAt(i + 1) === '"') { cellule += '"'; i++; } else { dans = false; }
        } else { cellule += ch; }
      } else if (ch === '"') { dans = true; }
      else if (ch === sep) { ligne.push(cellule); cellule = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && s.charAt(i + 1) === "\n") { i++; }
        ligne.push(cellule); cellule = "";
        lignes.push(ligne); ligne = [];
      } else { cellule += ch; }
    }
    if (cellule !== "" || ligne.length) { ligne.push(cellule); lignes.push(ligne); }
    return lignes.filter(function (l) { return l.some(function (c) { return String(c).replace(/\s/g, "") !== ""; }); });
  }
  function sansApostrophe(v) { return String(v == null ? "" : v).replace(/^'(?=[=+@\-])/, ""); }

  /* Colonnes d'échange des commandes (export et import identiques : l'aller-retour fonctionne). */
  var COLONNES_COMMANDES = [
    { cle: "numero", libelle: "Numéro", valeur: function (c) { return c.num; } },
    { cle: "heure", libelle: "Heure", valeur: function (c) { return heure(c.heure); } },
    { cle: "client", libelle: "Client", valeur: function (c) { return c.clientNom; } },
    { cle: "canal", libelle: "Canal", valeur: function (c) { return c.canal; } },
    { cle: "mode", libelle: "Mode", valeur: function (c) { return c.mode; } },
    { cle: "articles", libelle: "Articles", valeur: function (c) { return resumeLignes(c.lignes); } },
    { cle: "total", libelle: "Total", valeur: function (c) { return (totalLignes(c.lignes) / 100).toFixed(2).replace(".", ","); } },
    { cle: "promise", libelle: "Heure promise", valeur: function (c) { return heure(c.promise); } },
    { cle: "statut", libelle: "Statut", valeur: function (c) { var s = statut(c.statut); return s ? s.libelle : c.statut; } }
  ];
  function exporterCommandes(commandes) { return csvExporter(commandes, COLONNES_COMMANDES); }

  /* "2 Tacos M + 1 Coca" -> lignes. Prix de la carte si tous les articles sont connus et que
     le total correspond ; sinon le total est réparti, au centime près (la dernière ligne est
     scindée si sa quantité ne divise pas le reste). */
  function lireArticles(texte, total, prix) {
    var morceaux = String(texte || "").split("+").map(function (m) { return m.replace(/^\s+|\s+$/g, ""); }).filter(Boolean);
    var lignes = morceaux.map(function (m) {
      var r = /^(\d{1,3})\s*(?:x|×)?\s+(.+)$/i.exec(m);
      return r ? { nom: r[2], qte: parseInt(r[1], 10), prix: 0 } : { nom: m, qte: 1, prix: 0 };
    });
    if (!lignes.length) { lignes = [{ nom: "Commande importée", qte: 1, prix: 0 }]; }
    if (prix && lignes.every(function (l) { return prix[l.nom] != null; })) {
      var connus = lignes.map(function (l) { return { nom: l.nom, qte: l.qte, prix: prix[l.nom] }; });
      if (totalLignes(connus) === total) { return connus; }
    }
    var n = nbArticles(lignes), reste = total, i, unite = Math.round(total / n);
    for (i = 0; i < lignes.length - 1; i++) {
      lignes[i].prix = unite;
      reste -= unite * lignes[i].qte;
    }
    var der = lignes[lignes.length - 1];
    der.prix = Math.floor(reste / der.qte);
    var ecart = reste - der.prix * der.qte;
    if (ecart && der.qte > 1) {
      der.qte -= 1;
      lignes.push({ nom: der.nom, qte: 1, prix: der.prix + ecart });
    } else if (ecart) {
      der.prix += ecart;
    }
    return lignes;
  }
  function statutDepuisLibelle(texte) {
    var n = normaliser(texte), i;
    if (!n) { return "preparer"; }
    for (i = 0; i < STATUTS.length; i++) {
      if (normaliser(STATUTS[i].libelle) === n || STATUTS[i].id === n) { return STATUTS[i].id; }
    }
    if (n === "pret") { return "prete"; }
    if (n === "livre") { return "livree"; }
    return null;
  }
  /* Import avec aperçu : rien n'est écrit, on rend ce qui serait créé et les erreurs ligne par ligne. */
  function importerCommandes(texte, options) {
    options = options || {};
    var tableau = csvLire(texte);
    var res = { valides: [], erreurs: [], total: 0, colonnes: [] };
    if (!tableau.length) { res.erreurs.push({ ligne: 0, message: "Le fichier est vide." }); return res; }
    var entetes = tableau[0].map(normaliser);
    function col(noms) {
      var i, j;
      for (i = 0; i < noms.length; i++) { j = entetes.indexOf(noms[i]); if (j >= 0) { return j; } }
      return -1;
    }
    var idx = {
      client: col(["client", "nom", "nom du client"]),
      total: col(["total", "montant", "total ttc"]),
      heure: col(["heure", "heure de commande"]),
      canal: col(["canal", "source"]),
      mode: col(["mode", "type"]),
      articles: col(["articles", "produits", "contenu"]),
      promise: col(["heure promise", "promise", "pour"]),
      statut: col(["statut", "etat"])
    };
    res.colonnes = Object.keys(idx).filter(function (k) { return idx[k] >= 0; });
    if (idx.client < 0 || idx.total < 0) {
      res.erreurs.push({ ligne: 1, message: "Colonnes obligatoires introuvables : « Client » et « Total »." });
      return res;
    }
    var num = options.prochainNum || 1, maintenant = options.maintenant || 0, max = options.max || 500;
    tableau.slice(1).forEach(function (l, i) {
      var n = i + 2;
      res.total++;
      if (res.valides.length >= max) { res.erreurs.push({ ligne: n, message: "Au-delà de " + max + " lignes : ignorée." }); return; }
      function v(k) { return idx[k] >= 0 ? sansApostrophe(l[idx[k]]).replace(/^\s+|\s+$/g, "") : ""; }
      var client = v("client");
      if (!client) { res.erreurs.push({ ligne: n, message: "Client manquant." }); return; }
      if (client.length > 80) { res.erreurs.push({ ligne: n, message: "Nom du client trop long (80 caractères au plus)." }); return; }
      var total = lireEuros(v("total"));
      if (total == null || total <= 0 || total > 100000) { res.erreurs.push({ ligne: n, message: "Total invalide : « " + v("total") + " » (entre 0,01 € et 1 000 €)." }); return; }
      var h = v("heure") ? lireHeure(v("heure")) : maintenant;
      if (h == null) { res.erreurs.push({ ligne: n, message: "Heure invalide : « " + v("heure") + " »." }); return; }
      var p = v("promise") && v("promise") !== "—" ? lireHeure(v("promise")) : h + 20;
      if (p == null) { res.erreurs.push({ ligne: n, message: "Heure promise invalide : « " + v("promise") + " »." }); return; }
      var st = statutDepuisLibelle(v("statut"));
      if (!st) { res.erreurs.push({ ligne: n, message: "Statut inconnu : « " + v("statut") + " »." }); return; }
      var canal = v("canal"), mode = v("mode");
      res.valides.push({
        num: num, id: "C-" + num, heure: h, promise: p, statut: st,
        clientNom: client, clientId: null,
        canal: CANAUX.indexOf(canal) >= 0 ? canal : (canal || "Comptoir"),
        mode: MODES.indexOf(mode) >= 0 ? mode : (mode || "À emporter"),
        lignes: lireArticles(v("articles"), total, options.prix), note: "", importee: true
      });
      num++;
    });
    return res;
  }

  /* ---------------------------------------------------------------------
     4. Statistiques : commandes par heure
     ------------------------------------------------------------------- */
  function parHeure(commandes, mesure, debut, fin) {
    debut = debut == null ? 11 : debut;
    fin = fin == null ? 23 : fin;
    var r = [], h;
    for (h = debut; h < fin; h++) { r.push({ heure: h, valeur: 0, nombre: 0 }); }
    (commandes || []).forEach(function (c) {
      var hh = Math.floor((c.heure || 0) / 60);
      if (hh < debut || hh >= fin) { return; }
      var b = r[hh - debut];
      b.nombre += 1;
      b.valeur += mesure === "montant" ? totalLignes(c.lignes) : 1;
    });
    return r;
  }
  function indicateurs(commandes, maintenant) {
    var r = { total: 0, preparer: 0, encours: 0, prete: 0, livree: 0, retard: 0, ca: 0, panier: 0 };
    (commandes || []).forEach(function (c) {
      r.total++;
      if (r[c.statut] != null) { r[c.statut]++; }
      if (enRetard(c, maintenant)) { r.retard++; }
      r.ca += totalLignes(c.lignes);
    });
    r.panier = r.total ? Math.round(r.ca / r.total) : 0;
    return r;
  }

  /* ---------------------------------------------------------------------
     5. Bibliothèque des modules (catalogue réel : PelyoCatalogue / PelyoModules)
     ------------------------------------------------------------------- */
  function chargeable(m) { return !!(m && m.ui && m.statut !== "bientot"); }
  /* installes = identifiants installés (réels pour les modules chargeables, mémorisés sinon). */
  function etatModule(m, installes) {
    if (!m) { return "inconnu"; }
    if (m.statut === "bientot") { return "pilotes"; }
    var ok = (installes || []).indexOf(m.id) >= 0;
    if (!ok) { return "disponible"; }
    return chargeable(m) ? "installe" : "configurer";
  }
  var LIBELLES_ETAT_MODULE = { installe: "Installé", configurer: "À configurer", disponible: "Disponible", pilotes: "Après les pilotes", inconnu: "Inconnu" };
  function indexManifestes(manifestes) {
    var idx = {};
    (manifestes || []).forEach(function (m) { idx[m.id] = m; });
    return idx;
  }
  function impactInstallation(id, manifestes, installes) {
    var idx = indexManifestes(manifestes), m = idx[id];
    var r = { requis: [], manquants: [], bloquants: [], possible: false };
    if (!m) { return r; }
    r.requis = (m.requiert || []).slice();
    r.manquants = r.requis.filter(function (d) { return (installes || []).indexOf(d) < 0; });
    r.bloquants = r.manquants.filter(function (d) { return !idx[d] || idx[d].statut === "bientot"; });
    r.possible = m.statut !== "bientot" && r.bloquants.length === 0;
    return r;
  }
  function impactRetrait(id, manifestes, installes) {
    var idx = indexManifestes(manifestes);
    return (installes || []).filter(function (x) {
      return x !== id && idx[x] && (idx[x].requiert || []).indexOf(id) >= 0;
    });
  }
  /* Ordre d'installation : les dépendances d'abord (sans boucle). */
  function ordreInstallation(id, manifestes, installes) {
    var idx = indexManifestes(manifestes), vus = {}, ordre = [];
    function visiter(x) {
      if (vus[x] || !idx[x]) { return; }
      vus[x] = true;
      (idx[x].requiert || []).forEach(visiter);
      if ((installes || []).indexOf(x) < 0) { ordre.push(x); }
    }
    visiter(id);
    return ordre;
  }
  function prixTexte(prix) {
    if (!prix || prix.mensuel_cents == null) { return null; }
    var t = euros(prix.mensuel_cents).replace(",00", "") + " par mois";
    if (prix.essai_jours) { t += " · " + prix.essai_jours + " jours offerts"; }
    if (prix.inclus) { t += " · " + prix.inclus; }
    return t;
  }

  /* ---------------------------------------------------------------------
     6. Clients et stock
     ------------------------------------------------------------------- */
  var SEGMENTS = [
    { id: "nouveau", libelle: "Nouveaux" },
    { id: "regulier", libelle: "Réguliers" },
    { id: "habitue", libelle: "Habitués" },
    { id: "relancer", libelle: "À relancer" }
  ];
  function segmentClient(c) {
    if (!c) { return "nouveau"; }
    if ((c.joursDepuis || 0) > 21 && (c.visites || 0) >= 2) { return "relancer"; }
    if ((c.visites || 0) <= 1) { return "nouveau"; }
    if ((c.visites || 0) >= 8) { return "habitue"; }
    return "regulier";
  }
  function etatStock(s) {
    if (!s) { return "ok"; }
    if ((s.quantite || 0) <= 0) { return "rupture"; }
    if (s.quantite <= s.seuil) { return "bas"; }
    return "ok";
  }

  /* ---------------------------------------------------------------------
     7. Réglages et validations
     ------------------------------------------------------------------- */
  function chercherReglages(requete, reglages) {
    var q = normaliser(requete);
    if (!q) { return (reglages || []).slice(); }
    var mots = q.split(" ");
    return (reglages || []).filter(function (r) {
      var t = normaliser([r.libelle, r.aide, r.section, (r.motsCles || []).join(" ")].join(" "));
      return mots.every(function (m) { return t.indexOf(m) >= 0; });
    });
  }
  function validerCourriel(t) { return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(t || "").replace(/^\s+|\s+$/g, "")); }
  function validerTelephone(t) { return /^(?:\+33\s?|0)[1-9](?:[\s.-]?\d{2}){4}$/.test(String(t || "").replace(/^\s+|\s+$/g, "")); }
  function borner(v, min, max) { return Math.max(min, Math.min(max, v)); }

  var API = {
    STATUTS: STATUTS, CANAUX: CANAUX, PLATEFORMES: PLATEFORMES, estPlateforme: estPlateforme, MODES: MODES, SEGMENTS: SEGMENTS,
    LIBELLES_ETAT_MODULE: LIBELLES_ETAT_MODULE, COLONNES_COMMANDES: COLONNES_COMMANDES,
    statut: statut, indexStatut: indexStatut, statutSuivant: statutSuivant,
    normaliser: normaliser, heure: heure, lireHeure: lireHeure, euros: euros, lireEuros: lireEuros,
    TYPES_ETABLISSEMENT: TYPES_ETABLISSEMENT, etapesDemarrage: etapesDemarrage, totalLignes: totalLignes, postes: postes, posteDe: posteDe, detailEnvoi: detailEnvoi, montantGeant: montantGeant, repartir: repartir, nbArticles: nbArticles, resumeLignes: resumeLignes, enRetard: enRetard,
    etatVide: etatVide, copierEtat: copierEtat, ajouterFacette: ajouterFacette, retirerFacette: retirerFacette,
    basculerFiltre: basculerFiltre, filtrer: filtrer, regrouper: regrouper, propositions: propositions,
    libellesFacettes: libellesFacettes, etatVersTexte: etatVersTexte, texteVersEtat: texteVersEtat, trier: trier,
    csvEchapper: csvEchapper, csvExporter: csvExporter, csvLire: csvLire, detecterSeparateur: detecterSeparateur,
    exporterCommandes: exporterCommandes, importerCommandes: importerCommandes, lireArticles: lireArticles,
    statutDepuisLibelle: statutDepuisLibelle,
    parHeure: parHeure, indicateurs: indicateurs,
    chargeable: chargeable, etatModule: etatModule, impactInstallation: impactInstallation, impactRetrait: impactRetrait,
    ordreInstallation: ordreInstallation, prixTexte: prixTexte,
    segmentClient: segmentClient, etatStock: etatStock,
    chercherReglages: chercherReglages, validerCourriel: validerCourriel, validerTelephone: validerTelephone, borner: borner
  };
  racine.PelyoBureauLogique = API;
  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
}(typeof window !== "undefined" ? window : this));
