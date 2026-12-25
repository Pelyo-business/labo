/* =============================================================================
   PELYO BUREAU — coque du logiciel (étapes D et F, 8 déc. 2026). ES5 strict.
   Barre d'apps à gauche, menu de l'app ouverte, fil d'Ariane, palette Ctrl+K,
   routage par #adresse (retour arrière, liens directs), dernière app mémorisée,
   thème et densité, barre d'état (connexion, données, erreurs), raccourcis Alt
   (schéma Odoo : Alt+H accueil, Alt+1…9 apps, Alt+N nouveau, Alt+B retour ;
   maintenir Alt affiche les raccourcis), filet d'erreur par app (carte
   « Réessayer », jamais d'écran blanc), mode santé (?sante=1 ou #/sante).
   Les apps s'enregistrent avec PelyoLogiciel.app({ id, rendre, menu, … }).
   Expose window.PelyoLogiciel.
   ========================================================================== */
(function (racine) {
  "use strict";
  var doc = racine.document;
  var B = racine.PelyoBureau, bus = racine.PelyoBus, L = racine.PelyoBureauLogique, D = racine.PelyoBureauDonnees;
  var VERSION = "0.1.0";

  /* ---------------------------------------------------------------------
     1. Apps du plan (pictogrammes pleins dessinés pour Pelyo, 24 × 24)
     ------------------------------------------------------------------- */
  /* Identité « atelier » : glyphes pleins et épais en plans superposés (clair, moyen, sombre), orange métallisé sur tuile noire.
     Chaque icône est une pile de formes [chemin, ton] ; le ton « s » (sombre) fait les recouvrements, comme les icônes d'Odoo en à-plats. */
  var FAMILLES = { "Service": { teinte: "#ff6a1a", motif: "service" }, "Gestion": { teinte: "#ff6a1a", motif: "gestion" }, "Noyau": { teinte: "#ff6a1a", motif: "noyau" } };
  var APPS = [
    { id: "accueil", nom: "Accueil", famille: "Noyau", c: [["M2.800 11.800 12 3.600l9.200 8.200-1.600 1.800L12 6.900 4.400 13.600z", "c"], ["M5.500 12.500 12 7l6.500 5.500V20h-13z", "m"], ["M10 20v-5.500a2 2 0 0 1 4 0V20z", "s"]] },
    { id: "ia", nom: "Assistant IA", famille: "Service", c: [["M5 8h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z", "m"], ["M7.500 11.500H10.500V15H7.500zM13.500 11.500H16.500V15H13.500z", "s"], ["M11 4.200h2V8h-2zM9.500 2h5v2.200h-5z", "c"]] },
    { id: "commandes", nom: "Commandes", famille: "Service", c: [["M6 3h12v18l-2.500-1.600L13 21l-1-.8-1 .8-2.500-1.600L6 21z", "m"], ["M9 7.500h6v1.800H9zM9 11.500h6v1.800H9z", "s"], ["M9 15.500h3.500v1.800H9z", "c"]] },
    { id: "cuisine", nom: "Cuisine", famille: "Service", c: [["M6.500 14.500A4 4 0 0 1 6.800 6.600a5 5 0 0 1 10.400 0 4 4 0 0 1 .3 7.900z", "c"], ["M7 14.500h10V20a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1z", "m"], ["M7 17h10v1.800H7z", "s"]] },
    { id: "clients", nom: "Clients", famille: "Gestion", c: [["M16 4.800a3 3 0 1 1 0 6 3 3 0 0 1 0-6z", "s"], ["M13.500 20.500c0-3 1.200-5.300 4-5.800 2 .3 3.500 2.100 3.500 4.300v1.500z", "s"], ["M9 4.500a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7z", "c"], ["M2.500 20.500c0-3.700 2.800-6 6.500-6s6.500 2.300 6.500 6z", "m"]] },
    { id: "livraison", nom: "Livraison", famille: "Service", c: [["M6.500 14.200a3.300 3.300 0 1 1 0 6.600 3.300 3.300 0 0 1 0-6.600zM18 14.200a3.300 3.300 0 1 1 0 6.600 3.300 3.300 0 0 1 0-6.600z", "s"], ["M7.500 15.500c0-1.700 1-3 2.500-3h4.500L13 7h3.200l3.300 8.500v1.300H7.500z", "m"], ["M2.500 4h9.500v8H2.500z", "c"], ["M2.500 7.300h9.500V9H2.500z", "s"], ["M6.500 16.200a1.200 1.200 0 1 1 0 2.400 1.200 1.200 0 0 1 0-2.400zM18 16.200a1.200 1.200 0 1 1 0 2.400 1.200 1.200 0 0 1 0-2.400z", "c"]] },
    { id: "stock", nom: "Stock", famille: "Gestion", c: [["M12 3l8 4.500-8 4.500-8-4.500z", "c"], ["M4 8.500 11 12.500V21L4 17z", "m"], ["M20 8.500 13 12.500V21l7-4z", "s"]] },
    { id: "equipe", nom: "Équipe", famille: "Gestion", c: [["M3 5.500A1.500 1.500 0 0 1 4.500 4h15A1.500 1.500 0 0 1 21 5.500v13a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 18.500z", "m"], ["M9 8.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5zM4.500 18.500c.5-2.500 2.200-3.800 4.500-3.800s4 1.300 4.500 3.800z", "c"], ["M15 9h4v1.800h-4zM15 13h4v1.800h-4z", "s"]] },
    { id: "finance", nom: "Finance", famille: "Gestion", c: [["M2.500 6h19v12h-19z", "m"], ["M2.500 6h5a5 5 0 0 1-5 5zM21.500 18h-5a5 5 0 0 1 5-5z", "s"], ["M12 8.200a3.800 3.800 0 1 1 0 7.600 3.800 3.800 0 0 1 0-7.600z", "c"], ["M12 10.500a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3z", "s"]] },
    { id: "telephone", nom: "Téléphone IA", famille: "Service", c: [["M6 3.500h3l1.500 4-2 1.500a11 11 0 0 0 5.500 5.500l1.500-2 4 1.500v3A2 2 0 0 1 17.500 19C10 19 4 13 4 5.500A2 2 0 0 1 6 3.500z", "m"], ["M14 2.500h7.500v6H18l-2.500 2.200V8.500H14z", "c"], ["M16 4.500h3.500v1.500H16z", "s"]] },
    { id: "marketing", nom: "Marketing", famille: "Gestion", c: [["M3 9.500h4l8-4.500v14l-8-4.500H3z", "m"], ["M6 14.500h3l1 5H7.500z", "s"], ["M17.500 8.500a5 5 0 0 1 0 7l-1.400-1.400a3 3 0 0 0 0-4.200z", "c"]] },
    { id: "bibliotheque", nom: "Bibliothèque", famille: "Noyau", c: [["M3.500 4h4v16h-4z", "m"], ["M9 4h4v16H9z", "c"], ["M14.500 6l3.800-1 3.700 14-3.800 1z", "s"], ["M3.500 8h4v1.600h-4zM9 15h4v1.600H9z", "s"]] },
    { id: "reglages", nom: "Réglages", famille: "Noyau", c: [["M3 6h18v2H3zM3 11h18v2H3zM3 16h18v2H3z", "m"], ["M8 3.800a3.200 3.200 0 1 1 0 6.400 3.200 3.200 0 0 1 0-6.400zM16 8.800a3.200 3.200 0 1 1 0 6.400 3.200 3.200 0 0 1 0-6.400zM10 13.800a3.200 3.200 0 1 1 0 6.400 3.200 3.200 0 0 1 0-6.400z", "c"], ["M8 5.800a1.200 1.200 0 1 1 0 2.400 1.200 1.200 0 0 1 0-2.400zM16 10.800a1.200 1.200 0 1 1 0 2.400 1.200 1.200 0 0 1 0-2.400zM10 15.800a1.200 1.200 0 1 1 0 2.400 1.200 1.200 0 0 1 0-2.400z", "s"]] }
  ];
  APPS.forEach(function (a) { a.teinte = FAMILLES[a.famille].teinte; a.motif = FAMILLES[a.famille].motif; });
  /* Cuisine vit dans l'icône Commandes : une seule entrée pour tout le service. */
  APPS.forEach(function (a) { if (a.id === "commandes") { a.c = APPS.filter(function (x) { return x.id === "cuisine"; })[0].c; } });
  var RAIL = APPS.filter(function (a) { return a.id !== "cuisine"; });
  var SANTE = { id: "sante", nom: "État du logiciel", teinte: FAMILLES.Noyau.teinte, motif: "noyau", famille: "Noyau", cache: true, c: APPS.filter(function (x) { return x.id === "bibliotheque"; })[0].c };

  /* ---------------------------------------------------------------------
     2. Utilitaires DOM
     ------------------------------------------------------------------- */
  function protege(nom, fn) {
    return function () {
      try { return fn.apply(this, arguments); }
      catch (e) { noterIncident(e, nom); if (B && B.signalerErreur) { B.signalerErreur(e, nom); } }
    };
  }
  /* el("div", { classe, texte, html (SVG constant uniquement), on: { click: fn } , autres attributs }, [enfants]) */
  function el(balise, attributs, enfants) {
    var n = doc.createElement(balise), k;
    attributs = attributs || {};
    for (k in attributs) {
      if (!attributs.hasOwnProperty(k) || attributs[k] == null || attributs[k] === false) { continue; }
      if (k === "texte") { n.textContent = attributs[k]; }
      else if (k === "html") { n.innerHTML = attributs[k]; }
      else if (k === "classe") { n.className = attributs[k]; }
      else if (k === "on") {
        (function (evts) {
          var t;
          for (t in evts) { if (evts.hasOwnProperty(t)) { n.addEventListener(t, protege(t + " " + balise, evts[t])); } }
        }(attributs.on));
      }
      else if (k === "style" && typeof attributs[k] === "object") {
        (function (st) { var p; for (p in st) { if (st.hasOwnProperty(p)) { n.style.setProperty(p, st[p]); } } }(attributs[k]));
      }
      else { n.setAttribute(k, attributs[k] === true ? "" : attributs[k]); }
    }
    (enfants || []).forEach(function (e) {
      if (e == null || e === false) { return; }
      n.appendChild(typeof e === "string" || typeof e === "number" ? doc.createTextNode(String(e)) : e);
    });
    return n;
  }
  function $(id) { return doc.getElementById(id); }
  function vider(n) { while (n && n.firstChild) { n.removeChild(n.firstChild); } return n; }
  function svgApp(a) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + a.c.map(function (f) { return '<path class="b-g-' + f[1] + '" fill="url(#b-metal-' + f[1] + ')" d="' + f[0] + '"/>'; }).join("") + '</svg>';
  }
  function icone(a, taille, badge) {
    var s = el("span", { classe: "b-icone b-icone--" + (a.motif || "noyau") + (taille ? " b-icone--" + taille : ""), html: svgApp(a) });
    s.style.setProperty("--teinte", a.teinte);
    if (badge) { s.appendChild(el("span", { classe: "b-icone__badge", "aria-hidden": "true", texte: String(badge) })); }
    return s;
  }
  var PICTOS = {
    liste: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
    kanban: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4" width="5" height="16" rx="1.2"/><rect x="9.5" y="4" width="5" height="11" rx="1.2"/><rect x="15.5" y="4" width="5" height="7" rx="1.2"/></svg>',
    graphique: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3"/></svg>',
    formulaire: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    moins: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
    soleil: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/></svg>',
    lune: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
    loupe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>',
    aide: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 0 1 4.8.8c0 1.7-2.4 2-2.4 3.6"/><path d="M12 16.8v.2"/></svg>',
    export: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg>',
    import: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5M4 20h16"/></svg>',
    etoile: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>',
    filtre: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16l-6 7.5V19l-4-2v-4.5z"/></svg>',
    fleche: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    gauche: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
    croix: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    attention: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4M12 17v.1"/></svg>',
    horloge: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    imprimer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V4h10v5M7 17H5a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 5 9h14a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 19 17h-2"/><rect x="7" y="13.5" width="10" height="6.5" rx="1"/></svg>',
    copier: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/></svg>',
    poubelle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/></svg>'
  };
  function picto(nom) { return PICTOS[nom] || PICTOS.fleche; }
  function bouton(libelle, options) {
    options = options || {};
    var b = el("button", {
      classe: "b-bouton" + (options.action ? " b-bouton--action" : "") + (options.discret ? " b-bouton--discret" : "") + (options.danger ? " b-bouton--danger" : "") + (options.petit ? " b-bouton--petit" : "") + (options.icone && !libelle ? " b-bouton--icone" : "") + (options.classe ? " " + options.classe : ""),
      type: "button", title: options.titre || null, "aria-label": options.aria || (!libelle ? options.titre : null),
      "data-b-alt": options.alt || null, disabled: options.desactive ? true : null, "aria-pressed": options.presse == null ? null : String(!!options.presse),
      "data-test": options.test || null
    });
    if (options.icone) { b.insertAdjacentHTML("beforeend", picto(options.icone)); }
    if (libelle) { b.appendChild(el("span", { texte: libelle })); }
    if (options.fn) { b.addEventListener("click", protege("bouton " + (libelle || options.titre || ""), options.fn)); }
    return b;
  }
  function lien(libelle, href, classe) { return el("a", { classe: classe || "b-lien", href: href, texte: libelle }); }
  function heureReelle(t) { var d = new Date(t); return (d.getHours() < 10 ? "0" : "") + d.getHours() + ":" + (d.getMinutes() < 10 ? "0" : "") + d.getMinutes(); }
  function quand(t) {
    var ecart = Date.now() - t;
    if (ecart < 60000) { return "à l'instant"; }
    if (ecart < 3600000) { return "il y a " + Math.round(ecart / 60000) + " min"; }
    if (ecart < 86400000 && new Date(t).getDate() === new Date().getDate()) { return "aujourd'hui à " + heureReelle(t); }
    var j = Math.max(1, Math.round(ecart / 86400000));
    return "il y a " + j + " jour" + (j > 1 ? "s" : "");
  }
  function telecharger(nom, contenu, type) {
    var blob = new racine.Blob([contenu], { type: type || "text/csv;charset=utf-8" });
    var url = racine.URL.createObjectURL(blob);
    var a = el("a", { href: url, download: nom, style: { display: "none" } });
    doc.body.appendChild(a);
    a.click();
    racine.setTimeout(function () { racine.URL.revokeObjectURL(url); if (a.parentNode) { a.parentNode.removeChild(a); } }, 1000);
    Log.dernierTelechargement = { nom: nom, taille: contenu.length, contenu: contenu };
    return Log.dernierTelechargement;
  }

  /* ---------------------------------------------------------------------
     3. Incidents (filet d'erreur, mode santé)
     ------------------------------------------------------------------- */
  var incidents = [];
  function noterIncident(e, origine) {
    incidents.unshift({ t: Date.now(), origine: origine || "", message: e && e.message ? e.message : String(e) });
    if (incidents.length > 30) { incidents.pop(); }
    majBarreEtat();
  }

  /* ---------------------------------------------------------------------
     4. Registre des apps et routage
     ------------------------------------------------------------------- */
  var registre = {}, route = null, routePrecedente = null, pannes = {}, gardeSortie = null, ignorerProchain = false;

  function definition(id) {
    var i;
    if (id === "sante") { return SANTE; }
    for (i = 0; i < APPS.length; i++) { if (APPS[i].id === id) { return APPS[i]; } }
    return null;
  }
  function app(def) { registre[def.id] = def; return def; }

  function lireRoute(hash) {
    var h = String(hash || "").replace(/^#\/?/, "");
    var i = h.indexOf("?"), requete = "";
    if (i >= 0) { requete = h.slice(i + 1); h = h.slice(0, i); }
    var morceaux = h.split("/").filter(Boolean).map(function (m) { try { return decodeURIComponent(m); } catch (e) { return m; } });
    return { app: morceaux[0] || "accueil", chemin: morceaux.slice(1), requete: requete, hash: "#/" + h + (requete ? "?" + requete : "") };
  }
  function adresse(appId, chemin, requete) {
    return "#/" + [appId].concat((chemin || []).map(encodeURIComponent)).join("/") + (requete ? "?" + requete : "");
  }
  function naviguer(hash, options) {
    options = options || {};
    if (options.remplacer && racine.history && racine.history.replaceState) {
      racine.history.replaceState(null, "", hash);
      surChangementAdresse();
    } else if (racine.location.hash === hash) {
      surChangementAdresse();
    } else {
      racine.location.hash = hash;
    }
  }

  function surChangementAdresse() {
    if (ignorerProchain) { ignorerProchain = false; return; }
    var cible = lireRoute(racine.location.hash);
    /* Garde des formulaires non enregistrés. */
    if (gardeSortie && route && cible.hash !== route.hash) {
      var message = gardeSortie(cible);
      if (message) {
        var retour = route.hash;
        ignorerProchain = true;
        racine.history.replaceState(null, "", retour);
        ignorerProchain = false;
        B.confirmer({
          titre: "Quitter sans enregistrer ?", texte: message, confirmer: "Quitter sans enregistrer", annuler: "Rester ici", danger: true,
          surOui: function () { gardeSortie = null; naviguer(cible.hash); }
        });
        return;
      }
    }
    gardeSortie = null;
    routePrecedente = route;
    route = cible;
    if (route.app !== "sante") { bus.meta.ecrire("derniere-route", route.hash); }
    rendre();
  }

  /* ---------------------------------------------------------------------
     5. Rendu de la coque
     ------------------------------------------------------------------- */
  var filActuel = [];
  function poserFil(segments) {
    filActuel = segments || [];
    var f = $("fil");
    if (!f) { return; }
    vider(f);
    filActuel.forEach(function (s, i) {
      if (i) { f.appendChild(el("span", { classe: "b-fil__sep", "aria-hidden": "true", texte: "/" })); }
      if (i < filActuel.length - 1 && s.href) { f.appendChild(el("a", { classe: "b-fil__lien", href: s.href, texte: s.libelle })); }
      else { f.appendChild(el("strong", { "aria-current": "page", texte: s.libelle })); }
    });
    var a = definition(route && route.app);
    doc.title = (filActuel.length ? filActuel[filActuel.length - 1].libelle + " · " : "") + (a && a.id !== "accueil" ? a.nom + " · " : "") + "Pelyo";
  }

  function rendreRail() {
    var zone = $("rail-apps");
    if (!zone) { return; }
    var actif = route ? route.app : "accueil";
    if (actif === "cuisine") { actif = "commandes"; }
    if (actif === "accueil" && route && route.chemin && route.chemin[0] === "ia") { actif = "ia"; }
    var existants = zone.querySelectorAll(".b-rail__app");
    if (existants.length !== RAIL.length) {
      vider(zone);
      RAIL.forEach(function (a, i) {
        var b = el("a", { classe: "b-rail__app", href: a.id === "ia" ? "#/accueil/ia" : adresse(a.id === "commandes" ? "cuisine" : a.id), "data-b-nom": a.nom, "data-app": a.id, "data-b-alt": i === 0 ? "H" : (i <= 9 ? String(i) : null) });
        zone.appendChild(b);
      });
      existants = zone.querySelectorAll(".b-rail__app");
    }
    Array.prototype.forEach.call(existants, function (b) {
      var a = definition(b.getAttribute("data-app"));
      var n = badge(a.id);
      vider(b).appendChild(icone(a, 32, n));
      b.setAttribute("aria-label", a.nom + (n ? ", " + n + " à traiter" : "") + (a.bientot ? ", bientôt" : ""));
      if (a.id === actif) { b.setAttribute("aria-current", "page"); } else { b.removeAttribute("aria-current"); }
    });
  }
  function badge(appId) {
    var r = registre[appId];
    if (!r || !r.badge) { return 0; }
    try { return r.badge() || 0; } catch (e) { return 0; }
  }

  function rendreNav() {
    var nav = $("nav");
    if (!nav) { return; }
    var a = definition(route.app) || APPS[0];
    if (a.id === "cuisine") { a = definition("commandes"); }
    var r = registre[a.id];
    vider(nav);
    var tete = el("div", { classe: "b-nav__tete" }, [icone(a, 32), el("div", { classe: "b-nav__tete-texte" }, [
      el("p", { classe: "b-nav__titre", texte: a.id === "commandes" ? "Cuisine et commandes" : a.nom }),
      el("span", { classe: "b-nav__sous", texte: D.RESTAURANT.nom })
    ])]);
    var corps = el("div", { classe: "b-nav__corps", role: "navigation", "aria-label": "Menu de " + a.nom });
    var elements = [];
    try { elements = r && r.menu ? r.menu(route) : []; } catch (e) { noterIncident(e, "menu " + a.id); elements = []; }
    if (a.id === "commandes" && registre.cuisine && registre.cuisine.menu) {
      try { elements = registre.cuisine.menu(route).concat(elements); } catch (e2) { noterIncident(e2, "menu cuisine"); }
    }
    if (!elements.length && a.bientot) { elements = [{ groupe: a.nom }, { libelle: "Présentation", href: adresse(a.id), actif: true }]; }
    elements.forEach(function (it) {
      if (it.groupe) { corps.appendChild(el("p", { classe: "b-nav__groupe", texte: it.groupe })); return; }
      var lienNav = el("a", { classe: "b-nav__lien", href: it.href, "aria-current": it.actif ? "true" : null, "data-test": it.test || null }, [
        el("span", { classe: "b-nav__libelle", texte: it.libelle }),
        it.compteur != null ? el("span", { classe: "b-nav__compte" + (it.alerte ? " b-nav__compte--alerte" : ""), texte: String(it.compteur) }) : null
      ]);
      corps.appendChild(lienNav);
    });
    nav.appendChild(tete);
    nav.appendChild(corps);
    if (a.id !== "reglages" && a.id !== "sante") {
      nav.appendChild(el("div", { classe: "b-nav__pied" }, [lien("Régler cette app", "#/reglages/" + (a.id === "accueil" ? "apparence" : "restaurant"), "b-nav__lien b-nav__lien--pied")]));
    }
  }

  function carteErreur(zone, appDef, e) {
    vider(zone);
    var carte = el("div", { classe: "b-carte b-erreur-app", role: "alert", "data-b-erreur-app": appDef.id }, [
      el("div", { classe: "b-erreur-app__picto", html: PICTOS.attention }),
      el("h2", { classe: "b-erreur-app__titre", texte: appDef.nom + " n'a pas pu s'afficher" }),
      el("p", { classe: "b-erreur-app__texte", texte: "Le reste du logiciel fonctionne et vos données sont intactes. Réessayez ; si le problème revient, l'état du logiciel garde la trace de l'incident." }),
      el("div", { classe: "b-erreur-app__actions" }, [
        bouton("Réessayer", { action: true, test: "reessayer", fn: function () { rendre(); } }),
        lien("Retour à l'accueil", "#/accueil", "b-bouton"),
        lien("État du logiciel", "#/sante", "b-bouton b-bouton--discret")
      ]),
      el("details", { classe: "b-erreur-app__details" }, [el("summary", { texte: "Détails techniques" }), el("code", { texte: e && e.message ? e.message : String(e) })])
    ]);
    zone.appendChild(carte);
  }

  /* Transition de page : « app » (autre app : glisse selon la place dans le rail), « vue » (même app, autre page),
     « entree » (premier affichage), « aucune » (rafraîchissement de la même page : jamais d'animation). L'attribut
     est posé sur <html> avant le rendu et retiré après l'animation ; le CSS fait le reste (bureau-transitions.css). */
  var minuteurTransition = null;
  function placeApp(id) { var i; for (i = 0; i < APPS.length; i++) { if (APPS[i].id === id) { return i; } } return APPS.length; }
  function annoncerTransition(travail, memeVue) {
    var h = doc.documentElement, avant = travail.getAttribute("data-app");
    var type = memeVue ? "aucune" : (!avant ? "entree" : (avant !== route.app ? "app" : "vue"));
    h.setAttribute("data-b-trans", type);
    h.setAttribute("data-b-sens", avant && placeApp(route.app) < placeApp(avant) ? "haut" : "bas");
    travail.setAttribute("data-app", route.app);
    if (minuteurTransition) { racine.clearTimeout(minuteurTransition); }
    minuteurTransition = racine.setTimeout(function () { h.removeAttribute("data-b-trans"); minuteurTransition = null; }, 900);
  }

  var dernierRendu = 0;
  function rendre() {
    if (!route) { route = lireRoute(racine.location.hash); }
    var a = definition(route.app);
    var zone = $("vue");
    if (!zone) { return; }
    var travail = $("travail");
    var memeVue = travail.getAttribute("data-vue") === route.hash;
    var defilement = memeVue ? travail.scrollTop : 0;
    var focusCle = memeVue && doc.activeElement ? doc.activeElement.getAttribute("data-focus") : null;
    annoncerTransition(travail, memeVue);
    rendreRail();
    try { rendreNav(); } catch (e0) { noterIncident(e0, "menu"); }
    vider(zone);
    if (!a) {
      poserFil([{ libelle: "Page introuvable" }]);
      B.etatVide(zone, { picto: "recherche", titre: "Cette page n'existe pas", texte: "L'adresse « " + route.hash + " » ne correspond à aucune app. Elle a peut-être été déplacée.", actions: [{ libelle: "Retour à l'accueil", fn: function () { naviguer("#/accueil"); } }] });
      zone.firstChild.setAttribute("data-b-introuvable", "");
      finRendu(travail, 0);
      return;
    }
    var r = registre[a.id];
    try {
      if (pannes[a.id]) { delete pannes[a.id]; throw new Error("Panne simulée de l'app " + a.nom + " (test du filet d'erreur)."); }
      if (r && r.rendre) { r.rendre(zone, route); }
      else if (a.bientot) { rendreBientot(zone, a); }
      else { throw new Error("L'app " + a.nom + " n'est pas chargée."); }
    } catch (e) {
      noterIncident(e, "app " + a.id);
      if (B && B.signalerErreur) { B.signalerErreur(e, "app " + a.nom); }
      poserFil([{ libelle: a.nom }]);
      carteErreur(zone, a, e);
    }
    travail.setAttribute("data-vue", route.hash);
    finRendu(travail, defilement);
    if (focusCle) {
      var f = zone.querySelector('[data-focus="' + focusCle + '"]');
      if (f && f.focus) { f.focus(); }
    }
  }
  function finRendu(travail, defilement) {
    travail.scrollTop = defilement;
    var demarrage = $("demarrage");
    if (demarrage && demarrage.parentNode) { demarrage.parentNode.removeChild(demarrage); }
    doc.documentElement.setAttribute("data-b-pret", "");
    dernierRendu = Date.now();
    majBarreEtat();
  }

  /* Écran « bientôt » soigné : ce que fera l'app, et l'écran réel existant s'il y en a un. */
  function rendreBientot(zone, a) {
    poserFil([{ libelle: a.nom }]);
    var b = a.bientot;
    zone.appendChild(el("div", { classe: "b-bientot", "data-b-bientot": a.id }, [
      el("div", { classe: "b-bientot__tete" }, [icone(a), el("div", {}, [
        el("p", { classe: "b-bientot__sur", texte: "Bientôt dans le logiciel" }),
        el("h1", { classe: "b-entete__titre", texte: a.nom }),
        el("p", { classe: "b-entete__texte", texte: b.phrase })
      ])]),
      el("div", { classe: "b-carte b-bientot__carte" }, [
        el("h2", { classe: "b-carte__titre", texte: "Ce que fera l'app" }),
        el("ul", { classe: "b-bientot__liste" }, b.fera.map(function (f) { return el("li", { texte: f }); })),
        el("p", { classe: "b-carte__texte", texte: b.lien ? "En attendant, l'écran qui existe déjà :" : "En attendant, ces réglages se font avec nous lors de l'installation." }),
        el("div", { classe: "b-bientot__actions" }, [
          b.lien ? el("a", { classe: "b-bouton b-bouton--action", href: b.lien.href, texte: b.lien.libelle }) : null,
          lien("Voir la Bibliothèque", "#/bibliotheque", "b-bouton"),
          lien("Retour à l'accueil", "#/accueil", "b-bouton b-bouton--discret")
        ])
      ])
    ]));
  }

  /* ---------------------------------------------------------------------
     6. Barre d'état (connexion, données, erreurs, version)
     ------------------------------------------------------------------- */
  function majBarreEtat() {
    var z = $("barre-etat");
    if (!z) { return; }
    var enLigne = racine.navigator.onLine !== false;
    var co = $("etat-connexion");
    if (co) {
      co.setAttribute("data-etat", enLigne ? "en-ligne" : "hors-ligne");
      co.textContent = enLigne ? "En ligne" : "Hors ligne : vos changements restent sur cet appareil";
    }
    var donnees = $("etat-donnees");
    if (donnees) { donnees.textContent = bus.stockageOk() ? "Données de démonstration, gardées sur cet appareil" : "Stockage indisponible : données en mémoire seulement"; }
    var err = $("etat-erreurs");
    if (err) {
      var n = incidents.length;
      err.hidden = !n;
      err.textContent = n + (n > 1 ? " incidents" : " incident");
    }
    var v = $("etat-version");
    if (v) { v.textContent = racine.PELYO_ENV && racine.PELYO_ENV.detail ? "Pelyo " + racine.PELYO_ENV.detail : "Pelyo bureau " + VERSION; }
  }

  /* ---------------------------------------------------------------------
     7. Mode santé : état des fichiers, du stockage, des incidents
     ------------------------------------------------------------------- */
  function etatFichiers() {
    var css = "";
    try { css = racine.getComputedStyle(doc.documentElement).getPropertyValue("--b-rail"); } catch (e) { css = ""; }
    var cssApp = "";
    try { cssApp = racine.getComputedStyle(doc.documentElement).getPropertyValue("--b-etat-hauteur"); } catch (e2) { cssApp = ""; }
    return [
      { fichier: "src/bureau.css", role: "Design system (jetons, composants)", ok: !!String(css).replace(/\s/g, "") },
      { fichier: "src/bureau-app.css", role: "Mise en page du logiciel", ok: !!String(cssApp).replace(/\s/g, "") },
      { fichier: "src/bureau.js", role: "Composants interactifs", ok: !!(racine.PelyoBureau && racine.PelyoBureau.init) },
      { fichier: "src/bureau-logique.js", role: "Logique (recherche, CSV, filtres)", ok: !!racine.PelyoBureauLogique },
      { fichier: "src/bureau-bus.js", role: "Bus d'événements et magasin", ok: !!racine.PelyoBus },
      { fichier: "src/bureau-donnees.js", role: "Données de démonstration", ok: !!racine.PelyoBureauDonnees },
      { fichier: "src/modules/catalogue.js", role: "Catalogue réel des modules", ok: !!(racine.PelyoCatalogue && racine.PelyoCatalogue.modules) },
      { fichier: "src/modules.js", role: "Chargeur de modules", ok: !!racine.PelyoModules },
      { fichier: "src/bureau-coque.js", role: "Coque, routage, filet d'erreur", ok: !!racine.PelyoLogiciel },
      { fichier: "src/bureau-vues.js", role: "Vues liste, kanban, formulaire, graphique", ok: !!racine.PelyoVues },
      { fichier: "src/bureau-apps.js", role: "Apps Accueil et Commandes", ok: !!(registre.commandes && racine.PelyoApps) },
      { fichier: "src/bureau-apps-gestion.js", role: "Apps Clients, Stock, Bibliothèque, Réglages", ok: !!(registre.reglages && racine.PelyoAppsGestion) },
      { fichier: "src/bureau-service.js", role: "Logique Cuisine, Livraison, Équipe, Finance, Téléphone IA", ok: !!racine.PelyoBureauService },
      { fichier: "src/bureau-apps-service.js", role: "Apps Cuisine, Livraison, Équipe, Finance, Téléphone IA", ok: !!(registre.cuisine && registre.telephone && racine.PelyoAppsService) }
    ];
  }
  function rendreSante(zone) {
    poserFil([{ libelle: "État du logiciel" }]);
    var fichiers = etatFichiers();
    var ko = (racine.__bRessourcesKO || []);
    var tous = fichiers.every(function (f) { return f.ok; }) && !ko.length;
    zone.appendChild(el("div", { classe: "b-entete" }, [el("div", {}, [
      el("h1", { classe: "b-entete__titre", texte: "État du logiciel" }),
      el("p", { classe: "b-entete__texte", texte: tous ? "Tout est chargé. Cette page aide à comprendre un problème : fichiers, stockage, incidents récents." : "Un ou plusieurs fichiers manquent : certaines apps peuvent afficher une carte d'erreur." })
    ]), el("span", { classe: "b-pastille " + (tous ? "b-pastille--prete" : "b-pastille--retard"), "data-b-sante-global": tous ? "ok" : "ko", texte: tous ? "Tout fonctionne" : "À vérifier" })]));

    var corps = el("tbody");
    fichiers.forEach(function (f) {
      corps.appendChild(el("tr", { "data-fichier": f.fichier, "data-ok": f.ok ? "1" : "0" }, [
        el("td", {}, [el("code", { texte: f.fichier })]), el("td", { texte: f.role }),
        el("td", {}, [el("span", { classe: "b-pastille " + (f.ok ? "b-pastille--prete" : "b-pastille--retard"), texte: f.ok ? "Chargé" : "Absent" })])
      ]));
    });
    ko.forEach(function (src) {
      corps.appendChild(el("tr", { "data-ok": "0" }, [el("td", {}, [el("code", { texte: src })]), el("td", { texte: "Ressource demandée par la page" }), el("td", {}, [el("span", { classe: "b-pastille b-pastille--retard", texte: "Introuvable" })])]));
    });
    zone.appendChild(el("h2", { classe: "b-sous-titre", texte: "Fichiers et scripts" }));
    zone.appendChild(el("div", { classe: "b-tableau-cadre b-tableau-cadre--libre" }, [el("table", { classe: "b-tableau", "data-b-sante": "" }, [
      el("thead", {}, [el("tr", {}, [el("th", { texte: "Fichier" }), el("th", { texte: "Rôle" }), el("th", { texte: "État" })])]), corps
    ])]));

    var largeur = racine.innerWidth, hauteur = racine.innerHeight;
    var infos = [
      ["Version", racine.PELYO_ENV && racine.PELYO_ENV.detail ? racine.PELYO_ENV.detail : "bureau " + VERSION + " (local)"],
      ["Connexion", racine.navigator.onLine !== false ? "En ligne" : "Hors ligne"],
      ["Stockage de l'appareil", bus.stockageOk() ? "Disponible · " + bus.cles().length + " clés pelyo:bureau:* · " + Math.round(bus.taille() / 1024) + " Ko" : "Indisponible (navigation privée ?) : données en mémoire"],
      ["Écran", largeur + " × " + hauteur + " px · densité " + (doc.documentElement.getAttribute("data-b-densite") || "confortable") + " · zoom " + Math.round((racine.devicePixelRatio || 1) * 100) + " %"],
      ["Thème", B.theme.lire() === "clair" ? "Clair" : "Sombre"],
      ["Modules actifs (catalogue réel)", racine.PelyoModules ? (racine.PelyoModules.actifs().join(", ") || "aucun") : "chargeur absent"],
      ["Événements du bus depuis l'ouverture", String(bus.nbEvenements())],
      ["Dernier affichage", dernierRendu ? heureReelle(dernierRendu) : "—"]
    ];
    zone.appendChild(el("h2", { classe: "b-sous-titre", texte: "Environnement" }));
    zone.appendChild(el("dl", { classe: "b-carte b-definitions" }, infos.reduce(function (acc, i) {
      acc.push(el("dt", { texte: i[0] })); acc.push(el("dd", { texte: i[1] })); return acc;
    }, [])));

    zone.appendChild(el("h2", { classe: "b-sous-titre", texte: "Incidents récents" }));
    var inc = el("div", { classe: "b-carte", "data-b-incidents": String(incidents.length) });
    if (!incidents.length) { inc.appendChild(el("p", { classe: "b-carte__texte", texte: "Aucun incident depuis l'ouverture du logiciel." })); }
    else {
      inc.appendChild(el("ul", { classe: "b-journal" }, incidents.map(function (i) {
        return el("li", { classe: "b-journal__ligne" }, [el("span", { classe: "b-journal__quand", texte: heureReelle(i.t) }), el("span", { texte: i.origine + " : " + i.message })]);
      })));
    }
    zone.appendChild(inc);
    zone.appendChild(el("div", { classe: "b-ligne-outils b-ligne-outils--haut" }, [
      bouton("Revenir au logiciel", { action: true, fn: function () { naviguer(bus.meta.lire("derniere-route", "#/accueil")); } }),
      bouton("Tester le filet d'erreur sur Commandes", { fn: function () { pannes.commandes = true; naviguer("#/commandes"); } })
    ]));
  }
  app({ id: "sante", rendre: rendreSante, menu: function () { return [{ groupe: "Diagnostic" }, { libelle: "État du logiciel", href: "#/sante", actif: true }]; } });

  /* ---------------------------------------------------------------------
     8. Palette : apps et actions générales ; raccourcis Alt
     ------------------------------------------------------------------- */
  var ICONE_PUCE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  function enregistrerPalette() {
    var liste = RAIL.map(function (a, i) {
      return {
        id: "app-" + a.id, libelle: a.nom, groupe: "Apps", type: a.bientot ? "Bientôt" : "App",
        motsCles: ["ouvrir", "aller", a.famille], raccourci: i === 0 ? "Alt+H" : (i <= 9 ? "Alt+" + i : null),
        icone: ICONE_PUCE, action: function () { naviguer(adresse(a.id)); }
      };
    });
    liste.push({ id: "act-theme", libelle: "Basculer le thème clair / sombre", groupe: "Actions", type: "Apparence", motsCles: ["theme", "sombre", "clair", "nuit"], raccourci: "Ctrl+Maj+L", action: function () { B.theme.basculer(); } });
    liste.push({ id: "act-sante", libelle: "État du logiciel", groupe: "Actions", type: "Diagnostic", motsCles: ["sante", "diagnostic", "erreur", "fichiers"], action: function () { naviguer("#/sante"); } });
    liste.push({ id: "act-retour", libelle: "Revenir à l'écran précédent", groupe: "Actions", type: "Navigation", motsCles: ["retour", "precedent"], raccourci: "Alt+B", action: function () { racine.history.back(); } });
    /* Les raccourcis Alt sont gérés plus bas (code de touche) : on les retire de la détection par lettre de bureau.js. */
    B.palette.enregistrer(liste.map(function (c) {
      if (c.raccourci && /^Alt\+/.test(c.raccourci)) { c.affiche = c.raccourci; }
      return c;
    }));
  }
  var ALT_APPS = { KeyH: 0, Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Digit5: 5, Digit6: 6, Digit7: 7, Digit8: 8, Digit9: 9 };
  function indicesAlt(montrer) {
    doc.documentElement.classList.toggle("b-alt", !!montrer);
    Array.prototype.forEach.call(doc.querySelectorAll(".b-alt-indice"), function (n) { n.parentNode.removeChild(n); });
    if (!montrer) { return; }
    Array.prototype.forEach.call(doc.querySelectorAll("[data-b-alt]"), function (n) {
      var r = n.getBoundingClientRect();
      if (!r.width) { return; }
      var i = el("span", { classe: "b-alt-indice", "aria-hidden": "true", texte: n.getAttribute("data-b-alt") });
      i.style.left = Math.round(r.left + r.width - 12) + "px";
      i.style.top = Math.round(r.top - 6) + "px";
      doc.body.appendChild(i);
    });
  }
  function installerClavier() {
    racine.addEventListener("keydown", function (e) {
      if (e.key === "Alt" && !e.ctrlKey && !e.metaKey) { indicesAlt(true); return; }
      if (!e.altKey || e.ctrlKey || e.metaKey) { return; }
      if (B.palette.estOuverte() || doc.querySelector("[data-b-modale]")) { return; }
      var code = e.code || "";
      var action = null;
      if (ALT_APPS.hasOwnProperty(code)) { action = function () { naviguer(RAIL[ALT_APPS[code]].id === "ia" ? "#/accueil/ia" : adresse(RAIL[ALT_APPS[code]].id)); }; }
      else if (code === "KeyB") { action = function () { racine.history.back(); }; }
      else if (code === "KeyN" || code === "KeyC") {
        var r = registre[route && route.app];
        if (r && r.creer) { action = function () { r.creer(route); }; }
      } else if (code === "KeyK") { action = function () { B.palette.ouvrir({ instant: true }); }; }
      if (action) {
        e.preventDefault();
        e.stopPropagation();
        indicesAlt(false);
        protege("raccourci Alt", action)();
      }
    }, true);
    racine.addEventListener("keyup", function (e) { if (e.key === "Alt") { indicesAlt(false); } });
    racine.addEventListener("blur", function () { indicesAlt(false); });
    /* « / » place le curseur dans la recherche de la vue (comme dans Odoo). */
    doc.addEventListener("keydown", function (e) {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) { return; }
      var t = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
      if (t === "input" || t === "textarea" || t === "select" || B.palette.estOuverte()) { return; }
      var champ = doc.querySelector("[data-b-recherche-vue]");
      if (champ) { e.preventDefault(); champ.focus(); }
    });
  }

  /* ---------------------------------------------------------------------
     9. Démarrage
     ------------------------------------------------------------------- */
  var attente = null;
  function rafraichir() {
    if (attente) { return; }
    attente = racine.setTimeout(function () { attente = null; if (!rendrePartiel()) { rendre(); } }, 16);
  }
  /* Une app peut déclarer « partiel » : elle met sa page à jour sur place (sans vider la zone, sans animation, sans perdre le défilement ni le focus). */
  function rendrePartiel() {
    var a = route && registre[route.app], zone = $("vue");
    if (!a || !a.partiel || !zone) { return false; }
    try { if (!a.partiel(zone, route)) { return false; } } catch (e) { noterIncident(e, "mise à jour partielle " + route.app); return false; }
    rendreRail(); majBarreEtat();
    return true;
  }
  function rafraichirMaintenant() { if (attente) { racine.clearTimeout(attente); attente = null; } rendre(); }

  function demarrer() {
    B.init();
    var champ = doc.querySelector("[data-b-palette-ouvrir] .b-recherche__touches");
    if (champ) { vider(champ).appendChild(B.touchesRaccourci("Ctrl+K")); }
    if (!B.palette.commandes().some(function (c) { return c.id === "act-theme"; })) { enregistrerPalette(); }
    D.initialiser(bus);
    installerClavier();
    bus.on("magasin.change", function () { rafraichir(); });
    bus.on("pref.change", function () { rafraichir(); });
    bus.on("magasin.erreur", function (d) { B.toast(d.message, { type: "alerte", duree: 8000 }); majBarreEtat(); });
    racine.addEventListener("hashchange", protege("navigation", surChangementAdresse));
    racine.addEventListener("online", majBarreEtat);
    racine.addEventListener("offline", majBarreEtat);
    racine.addEventListener("b:theme", function () { rafraichir(); });
    /* Taille de fenêtre : on re-mesure (densité) sans recharger. */
    racine.addEventListener("resize", function () { if (racine.__bMesurer) { racine.__bMesurer(); } });
    var sante = /[?&]sante=1/.test(racine.location.search);
    var pannesUrl = /[?&]panne=([a-z]+)/.exec(racine.location.search);
    if (pannesUrl) { pannes[pannesUrl[1]] = true; }
    if (sante) {
      ignorerProchain = false;
      if (racine.location.hash !== "#/sante") { racine.history.replaceState(null, "", "#/sante"); }
    } else if (!racine.location.hash || racine.location.hash === "#" || racine.location.hash === "#/") {
      racine.history.replaceState(null, "", bus.meta.lire("derniere-route", "#/accueil") || "#/accueil");
    }
    route = lireRoute(racine.location.hash);
    rendre();
    majBarreEtat();
  }

  var Log = {
    version: VERSION, APPS: APPS, PICTOS: PICTOS,
    app: app, apps: function () { return APPS.slice(); }, definition: definition,
    route: function () { return route; }, routePrecedente: function () { return routePrecedente; },
    naviguer: naviguer, adresse: adresse, lireRoute: lireRoute,
    rendre: rafraichirMaintenant, rafraichir: rafraichir, rendreRail: rendreRail,
    poserFil: poserFil, fil: function () { return filActuel.slice(); },
    el: el, vider: vider, icone: icone, picto: picto, bouton: bouton, lien: lien,
    quand: quand, heureReelle: heureReelle, telecharger: telecharger, protege: protege,
    incidents: function () { return incidents.slice(); }, noterIncident: noterIncident,
    panne: function (appId) { pannes[appId] = true; },
    gardeSortie: function (fn) { gardeSortie = fn; },
    etatFichiers: etatFichiers, majBarreEtat: majBarreEtat,
    demarrer: demarrer
  };
  racine.PelyoLogiciel = Log;
}(window));
