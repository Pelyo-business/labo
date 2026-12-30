/* =============================================================================
   PELYO BUREAU — composants interactifs (étape C, 5 déc. 2026)
   ES5 strict, aucune dépendance. Expose window.PelyoBureau.
   Composants : thème, toast, palette Ctrl+K, menu contextuel, volets
   redimensionnables, fenêtre déplaçable, tableau triable, onglets, squelette,
   état vide, confirmation, bandeau d'erreur.
   Les fonctions pures (recherche tolérante, tri, bornes) sont dans
   PelyoBureau.outils et se testent sans navigateur (outils/tests/bureau.test.js).
   Documentation : docs/DESIGN-SYSTEM-BUREAU.md
   ========================================================================== */
(function (racine) {
  "use strict";

  var VERSION = "0.1.0";
  var doc = racine.document;

  /* ---------------------------------------------------------------------
     1. Outils purs (testables dans Node)
     ------------------------------------------------------------------- */
  var ACCENTS = { "à":"a","â":"a","ä":"a","á":"a","ã":"a","ç":"c","é":"e","è":"e","ê":"e","ë":"e","î":"i","ï":"i","í":"i","ô":"o","ö":"o","ó":"o","õ":"o","ù":"u","û":"u","ü":"u","ú":"u","ÿ":"y","ñ":"n","œ":"oe","æ":"ae" };

  function normaliser(texte) {
    var s = String(texte == null ? "" : texte).toLowerCase();
    if (typeof s.normalize === "function") {
      s = s.normalize("NFD").replace(/[̀-ͯ]/g, "");
    }
    s = s.replace(/[^\u0000-~]/g, function (c) { return ACCENTS[c] || c; });
    return s.replace(/[^a-z0-9]+/g, " ").replace(/^\s+|\s+$/g, "");
  }

  /* Distance d'édition avec transposition (Damerau, alignement optimal). */
  function distance(a, b) {
    var i, j, la = a.length, lb = b.length, d = [];
    if (!la) { return lb; }
    if (!lb) { return la; }
    for (i = 0; i <= la; i++) { d[i] = [i]; }
    for (j = 0; j <= lb; j++) { d[0][j] = j; }
    for (i = 1; i <= la; i++) {
      for (j = 1; j <= lb; j++) {
        var cout = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cout);
        if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) {
          d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
      }
    }
    return d[la][lb];
  }

  function tolerance(longueur) {
    if (longueur <= 3) { return 0; }
    if (longueur <= 6) { return 1; }
    return 2;
  }

  function estSousSuite(petit, grand) {
    var i = 0, j = 0;
    while (i < petit.length && j < grand.length) {
      if (petit.charAt(i) === grand.charAt(j)) { i++; }
      j++;
    }
    return i === petit.length;
  }

  /* Score d'un morceau de requête contre un mot. 0 = aucun rapport. */
  function scoreMot(morceau, mot) {
    if (mot === morceau) { return 4; }
    if (mot.indexOf(morceau) === 0) { return 3; }
    if (morceau.length >= 3 && mot.indexOf(morceau) > 0) { return 2; }
    var tol = tolerance(morceau.length);
    if (tol > 0) {
      if (distance(morceau, mot) <= tol) { return 1.8; }
      var k, prefixe;
      for (k = -1; k <= 1; k++) {
        prefixe = mot.slice(0, morceau.length + k);
        if (prefixe.length >= 3 && distance(morceau, prefixe) <= tol) { return 1.5; }
      }
    }
    return 0;
  }

  /* Score d'une commande { libelle, motsCles, groupe } pour une requête. */
  function score(requete, commande) {
    var q = normaliser(requete);
    if (!q) { return 1; }
    var libelle = normaliser(commande.libelle);
    var texte = normaliser([commande.libelle, (commande.motsCles || []).join(" "), commande.groupe || ""].join(" "));
    var mots = texte.split(" ");
    var morceaux = q.split(" ");
    var total = 0, i, j, meilleur, s;
    for (i = 0; i < morceaux.length; i++) {
      meilleur = 0;
      for (j = 0; j < mots.length; j++) {
        s = scoreMot(morceaux[i], mots[j]);
        if (s > meilleur) { meilleur = s; }
      }
      if (!meilleur && morceaux[i].length >= 2) {
        /* Abréviation (« cmd » pour « commande ») : lettres dans l'ordre, dans un seul mot, qui commence pareil. */
        for (j = 0; j < mots.length; j++) {
          if (mots[j].charAt(0) === morceaux[i].charAt(0) && mots[j].length <= morceaux[i].length * 3 && estSousSuite(morceaux[i], mots[j])) { meilleur = 0.6; break; }
        }
      }
      if (!meilleur) { return 0; }
      total += meilleur;
    }
    if (libelle.indexOf(q) === 0) { total += 3; }
    else if (libelle.indexOf(q) > 0) { total += 1; }
    return total;
  }

  /* Filtre et classe une liste de commandes ; ordre d'origine si égalité. */
  function chercher(requete, commandes) {
    var res = [], i, s;
    for (i = 0; i < commandes.length; i++) {
      s = score(requete, commandes[i]);
      if (s > 0) { res.push({ c: commandes[i], s: s, i: i }); }
    }
    res.sort(function (a, b) { return (b.s - a.s) || (a.i - b.i); });
    return res.map(function (r) { return r.c; });
  }

  /* Valeur triable d'une cellule selon son type. */
  function valeurTri(texte, type) {
    var s = String(texte == null ? "" : texte).replace(/ | /g, " ").replace(/^\s+|\s+$/g, "");
    var m;
    if (type === "nombre" || type === "montant") {
      s = s.replace(/[^0-9,.\-]/g, "").replace(",", ".");
      var n = parseFloat(s);
      return isNaN(n) ? -Infinity : n;
    }
    if (type === "heure") {
      m = s.match(/(\d{1,2})\s*(?:h|:)\s*(\d{0,2})/i);
      return m ? parseInt(m[1], 10) * 60 + (parseInt(m[2] || "0", 10)) : -Infinity;
    }
    return normaliser(s);
  }

  function comparer(a, b, type) {
    var va = valeurTri(a, type), vb = valeurTri(b, type);
    if (typeof va === "string") { return va < vb ? -1 : (va > vb ? 1 : 0); }
    return va - vb;
  }

  function borner(valeur, min, max) {
    return Math.max(min, Math.min(max, valeur));
  }

  /* Analyse "Ctrl+Maj+K" -> { ctrl, maj, alt, touche } */
  function lireRaccourci(texte) {
    var r = { ctrl: false, maj: false, alt: false, touche: "" };
    String(texte || "").split("+").forEach(function (p) {
      var t = p.replace(/^\s+|\s+$/g, "").toLowerCase();
      if (t === "ctrl" || t === "cmd" || t === "mod") { r.ctrl = true; }
      else if (t === "maj" || t === "shift") { r.maj = true; }
      else if (t === "alt" || t === "option") { r.alt = true; }
      else if (t) { r.touche = t; }
    });
    return r;
  }

  function correspond(evt, texte) {
    var r = lireRaccourci(texte);
    var ctrl = !!(evt.ctrlKey || evt.metaKey);
    var touche = String(evt.key || "").toLowerCase();
    return r.touche !== "" && ctrl === r.ctrl && !!evt.shiftKey === r.maj && !!evt.altKey === r.alt && touche === r.touche;
  }

  /* Contraste WCAG entre deux couleurs #rrggbb. */
  function luminance(hex) {
    var h = String(hex).replace("#", "");
    if (h.length === 3) { h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2); }
    var c = [0, 2, 4].map(function (i) {
      var v = parseInt(h.substr(i, 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contraste(a, b) {
    var la = luminance(a), lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  var outils = {
    normaliser: normaliser, distance: distance, tolerance: tolerance, score: score, chercher: chercher,
    valeurTri: valeurTri, comparer: comparer, borner: borner, lireRaccourci: lireRaccourci,
    correspond: correspond, luminance: luminance, contraste: contraste
  };

  var API = { version: VERSION, outils: outils };

  /* Hors navigateur (tests Node) : seulement les outils. */
  if (!doc) {
    racine.PelyoBureau = API;
    if (typeof module !== "undefined" && module.exports) { module.exports = API; }
    return;
  }

  /* ---------------------------------------------------------------------
     2. Petits utilitaires DOM
     ------------------------------------------------------------------- */
  var MAC = /Mac|iPhone|iPad/.test(racine.navigator.platform || racine.navigator.userAgent || "");
  var compteurId = 0;

  function el(balise, attributs, enfants) {
    var n = doc.createElement(balise), k;
    attributs = attributs || {};
    for (k in attributs) {
      if (!attributs.hasOwnProperty(k) || attributs[k] == null || attributs[k] === false) { continue; }
      if (k === "texte") { n.textContent = attributs[k]; }
      else if (k === "html") { n.innerHTML = attributs[k]; }
      else if (k === "classe") { n.className = attributs[k]; }
      else { n.setAttribute(k, attributs[k] === true ? "" : attributs[k]); }
    }
    (enfants || []).forEach(function (e) { if (e) { n.appendChild(typeof e === "string" ? doc.createTextNode(e) : e); } });
    return n;
  }
  function id(prefixe) { compteurId += 1; return "b-" + prefixe + "-" + compteurId; }
  function tous(sel, dans) { return Array.prototype.slice.call((dans || doc).querySelectorAll(sel)); }
  function lireStockage(cle) { try { return racine.localStorage.getItem(cle); } catch (e) { return null; } }
  function ecrireStockage(cle, v) { try { racine.localStorage.setItem(cle, v); } catch (e) { /* navigation privée : on ignore */ } }
  function mouvementReduit() {
    return doc.documentElement.getAttribute("data-b-mouvement") === "reduit" ||
      !!(racine.matchMedia && racine.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  function enSaisie(cible) {
    if (!cible || !cible.tagName) { return false; }
    var t = cible.tagName.toLowerCase();
    return t === "input" || t === "textarea" || t === "select" || cible.isContentEditable;
  }
  function protege(nom, fn) {
    return function () {
      try { return fn.apply(this, arguments); }
      catch (e) { signalerErreur(e, nom); }
    };
  }

  /* Affiche un raccourci pour la plateforme : "Ctrl+K" -> touches. */
  function touchesRaccourci(texte) {
    var frag = doc.createDocumentFragment();
    String(texte || "").split("+").forEach(function (p) {
      var t = p.replace(/^\s+|\s+$/g, "");
      var aff = t;
      if (/^(ctrl|mod|cmd)$/i.test(t)) { aff = MAC ? "⌘" : "Ctrl"; }
      else if (/^(maj|shift)$/i.test(t)) { aff = MAC ? "⇧" : "Maj"; }
      else if (/^alt$/i.test(t)) { aff = MAC ? "⌥" : "Alt"; }
      else if (/^entree$/i.test(t)) { aff = "↵"; }
      else if (t.length === 1) { aff = t.toUpperCase(); }
      frag.appendChild(el("kbd", { classe: "b-kbd", texte: aff }));
    });
    return frag;
  }

  /* ---------------------------------------------------------------------
     3. Bandeau d'erreur discret
     ------------------------------------------------------------------- */
  var bandeau = null, nbErreurs = 0;
  function signalerErreur(erreur, origine) {
    nbErreurs += 1;
    var message = erreur && erreur.message ? erreur.message : String(erreur);
    if (racine.console && racine.console.error) { racine.console.error("[Pelyo bureau]", origine || "", erreur); }
    if (!doc.body) { return; }
    if (!bandeau) {
      bandeau = el("div", { classe: "b-bandeau-erreur", role: "alert", "data-b-bandeau": "" });
      var texte = el("span", { classe: "b-bandeau-erreur__texte" });
      var details = el("details", {}, [el("summary", { texte: "Détails" }), el("code", {})]);
      var fermer = el("button", { classe: "b-bouton b-bouton--petit b-bouton--discret", type: "button", texte: "Fermer" });
      fermer.addEventListener("click", function () { bandeau.hidden = true; });
      bandeau.appendChild(texte); bandeau.appendChild(details); bandeau.appendChild(fermer);
      doc.body.appendChild(bandeau);
    }
    bandeau.querySelector(".b-bandeau-erreur__texte").textContent = nbErreurs > 1 ?
      nbErreurs + " problèmes sur cette page. Le reste du logiciel fonctionne." :
      "Un élément de cette page a rencontré un problème. Le reste du logiciel fonctionne.";
    bandeau.querySelector("code").textContent = (origine ? origine + " : " : "") + message;
    bandeau.hidden = false;
  }

  function installerCaptureErreurs() {
    racine.addEventListener("error", function (e) {
      if (e && e.target && e.target !== racine && e.target.tagName) {
        signalerErreur("Ressource introuvable : " + (e.target.src || e.target.href || e.target.tagName), "chargement");
        return;
      }
      signalerErreur(e.error || e.message, "script");
    }, true);
    racine.addEventListener("unhandledrejection", function (e) { signalerErreur(e.reason || "Promesse rejetée", "promesse"); });
    /* Erreurs survenues avant le chargement de ce fichier (capturées par le script de tête). */
    var file = racine.__bErreurs || [];
    racine.__bErreurs = { push: function (x) { signalerErreur(x.erreur, x.origine); } };
    file.forEach(function (x) { signalerErreur(x.erreur, x.origine); });
  }

  /* ---------------------------------------------------------------------
     4. Thème clair / sombre
     ------------------------------------------------------------------- */
  var CLE_THEME = "pelyo.bureau.theme";
  var theme = {
    lire: function () { return doc.documentElement.getAttribute("data-b-theme") === "clair" ? "clair" : "sombre"; },
    poser: function (valeur) {
      var v = valeur === "clair" ? "clair" : "sombre";
      doc.documentElement.setAttribute("data-b-theme", v);
      ecrireStockage(CLE_THEME, v);
      tous("[data-b-theme-bascule]").forEach(function (b) {
        b.setAttribute("aria-pressed", v === "clair" ? "true" : "false");
        b.setAttribute("aria-label", v === "clair" ? "Passer en thème sombre" : "Passer en thème clair");
      });
      var evt; try { evt = new racine.CustomEvent("b:theme", { detail: v }); racine.dispatchEvent(evt); } catch (e) { /* vieux navigateur */ }
      return v;
    },
    basculer: function () { return theme.poser(theme.lire() === "clair" ? "sombre" : "clair"); }
  };

  /* ---------------------------------------------------------------------
     5. Toasts
     ------------------------------------------------------------------- */
  var zoneToasts = null;
  function toast(message, options) {
    options = options || {};
    if (!zoneToasts) {
      zoneToasts = el("div", { classe: "b-toasts", role: "status", "aria-live": "polite" });
      doc.body.appendChild(zoneToasts);
    }
    var t = el("div", { classe: "b-toast b-toast--" + (options.type || "neutre") });
    t.appendChild(el("span", { classe: "b-toast__texte", texte: message }));
    var fini = false, minuterie;
    function fermer() {
      if (fini) { return; }
      fini = true; racine.clearTimeout(minuterie);
      if (mouvementReduit()) { t.parentNode && t.parentNode.removeChild(t); return; }
      t.className += " b-sort";
      racine.setTimeout(function () { if (t.parentNode) { t.parentNode.removeChild(t); } }, 200);
    }
    if (options.action) {
      var b = el("button", { classe: "b-bouton b-bouton--petit b-bouton--action", type: "button", texte: options.action.libelle });
      b.addEventListener("click", function () { fermer(); if (options.action.fn) { options.action.fn(); } });
      t.appendChild(b);
    }
    var x = el("button", { classe: "b-bouton b-bouton--petit b-bouton--discret b-bouton--icone", type: "button", "aria-label": "Fermer la notification", texte: "×" });
    x.addEventListener("click", fermer);
    t.appendChild(x);
    zoneToasts.appendChild(t);
    while (zoneToasts.children.length > 3) { zoneToasts.removeChild(zoneToasts.firstChild); }
    minuterie = racine.setTimeout(fermer, options.duree || 5000);
    t.addEventListener("mouseenter", function () { racine.clearTimeout(minuterie); });
    t.addEventListener("mouseleave", function () { if (!fini) { minuterie = racine.setTimeout(fermer, 2500); } });
    return { fermer: fermer, element: t };
  }

  /* ---------------------------------------------------------------------
     6. Voile + piège du focus (palette, confirmation)
     ------------------------------------------------------------------- */
  function pieger(conteneur, evt) {
    if (evt.key !== "Tab") { return; }
    var f = tous("button:not([disabled]), input:not([disabled]), [tabindex='0'], a[href], select", conteneur);
    if (!f.length) { return; }
    var premier = f[0], dernier = f[f.length - 1];
    if (evt.shiftKey && doc.activeElement === premier) { evt.preventDefault(); dernier.focus(); }
    else if (!evt.shiftKey && doc.activeElement === dernier) { evt.preventDefault(); premier.focus(); }
  }

  /* ---------------------------------------------------------------------
     7. Palette de commandes (Ctrl/Cmd+K)
     ------------------------------------------------------------------- */
  var ICONE_LOUPE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>';
  var ICONE_FLECHE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  var commandes = [];
  var recents = [];
  var etatPalette = null;

  function enregistrerCommandes(liste) {
    (liste || []).forEach(function (c) {
      if (!c || !c.id || !c.libelle) { return; }
      var i;
      for (i = 0; i < commandes.length; i++) { if (commandes[i].id === c.id) { commandes.splice(i, 1); break; } }
      commandes.push(c);
    });
    return commandes.length;
  }

  function surligner(libelle, requete) {
    var frag = doc.createDocumentFragment();
    var q = normaliser(requete);
    var n = normaliser(libelle);
    var pos = q ? n.indexOf(q) : -1;
    /* normaliser() garde la longueur pour les lettres courantes : on surligne la même plage. */
    if (pos < 0 || n.length !== libelle.length) { frag.appendChild(doc.createTextNode(libelle)); return frag; }
    frag.appendChild(doc.createTextNode(libelle.slice(0, pos)));
    frag.appendChild(el("mark", { texte: libelle.slice(pos, pos + q.length) }));
    frag.appendChild(doc.createTextNode(libelle.slice(pos + q.length)));
    return frag;
  }

  function ouvrirPalette(options) {
    options = options || {};
    if (etatPalette) { etatPalette.champ.focus(); return; }
    var retour = doc.activeElement;
    var voile = el("div", { classe: "b-voile", "data-b-voile": "" });
    var idListe = id("palette-liste");
    var champ = el("input", {
      classe: "b-palette__champ", type: "text", role: "combobox", autocomplete: "off", spellcheck: "false",
      "aria-expanded": "true", "aria-controls": idListe, "aria-autocomplete": "list",
      "aria-label": "Rechercher une commande, une app ou un réglage",
      placeholder: "Rechercher une commande, une app, un réglage…"
    });
    var liste = el("ul", { classe: "b-palette__liste", id: idListe, role: "listbox", "aria-label": "Résultats" });
    var annonce = el("span", { classe: "b-masque", "aria-live": "polite" });
    var pied = el("div", { classe: "b-palette__pied", "aria-hidden": "true" });
    function aide(t, txt) { var s = el("span"); s.appendChild(touchesRaccourci(t)); s.appendChild(doc.createTextNode(" " + txt)); pied.appendChild(s); }
    aide("↑", ""); pied.lastChild.appendChild(touchesRaccourci("↓")); pied.lastChild.appendChild(doc.createTextNode(" naviguer"));
    aide("Entree", "ouvrir"); aide("Échap", "fermer");
    var tete = el("div", { classe: "b-palette__tete", html: ICONE_LOUPE });
    tete.appendChild(champ);
    var boite = el("div", { classe: "b-palette", role: "dialog", "aria-modal": "true", "aria-label": "Palette de commandes", "data-b-palette": "" }, [tete, liste, pied, annonce]);
    if (options.instant) { boite.className += " b-instant"; voile.className += " b-instant"; }
    doc.body.appendChild(voile);
    doc.body.appendChild(boite);

    var resultats = [], actif = 0;

    function rendre() {
      var q = champ.value;
      liste.innerHTML = "";
      if (q.replace(/\s/g, "")) {
        resultats = chercher(q, commandes).slice(0, 30);
      } else {
        var vus = {}, r = [];
        recents.forEach(function (rid) { commandes.forEach(function (c) { if (c.id === rid && !vus[rid]) { vus[rid] = 1; r.push(c); } }); });
        commandes.forEach(function (c) { if (!vus[c.id]) { r.push(c); } });
        resultats = r;
      }
      if (!resultats.length) {
        var vide = el("li", { classe: "b-palette__vide", role: "presentation" });
        vide.textContent = "Rien pour « " + q + " ». Essayez un autre mot : commande, stock, thème…";
        liste.appendChild(vide);
        champ.removeAttribute("aria-activedescendant");
        annonce.textContent = "Aucun résultat";
        return;
      }
      var groupeCourant = null;
      resultats.forEach(function (c, i) {
        var g = (!q.replace(/\s/g, "") && recents.indexOf(c.id) >= 0) ? "Récents" : (c.groupe || "Commandes");
        if (g !== groupeCourant) {
          groupeCourant = g;
          liste.appendChild(el("li", { classe: "b-palette__groupe", role: "presentation", texte: g }));
        }
        var opt = el("li", { classe: "b-palette__option", role: "option", id: idListe + "-" + i, "aria-selected": "false", "data-index": String(i) });
        opt.appendChild(el("span", { classe: "b-palette__puce", "aria-hidden": "true", html: c.icone || ICONE_FLECHE }));
        var lib = el("span", { classe: "b-palette__libelle" });
        lib.appendChild(surligner(c.libelle, q));
        opt.appendChild(lib);
        if (c.type) { opt.appendChild(el("span", { classe: "b-palette__type", texte: c.type })); }
        if (c.raccourci) { var k = el("span", { "aria-label": "Raccourci " + c.raccourci }); k.appendChild(touchesRaccourci(c.raccourci)); opt.appendChild(k); }
        liste.appendChild(opt);
      });
      annonce.textContent = resultats.length + (resultats.length > 1 ? " résultats" : " résultat");
      activer(0);
    }

    function activer(i) {
      if (!resultats.length) { return; }
      actif = (i + resultats.length) % resultats.length;
      tous(".b-palette__option", liste).forEach(function (o) { o.setAttribute("aria-selected", o.getAttribute("data-index") === String(actif) ? "true" : "false"); });
      var cible = doc.getElementById(idListe + "-" + actif);
      if (cible) {
        champ.setAttribute("aria-activedescendant", cible.id);
        if (cible.scrollIntoView) { cible.scrollIntoView({ block: "nearest" }); }
      }
    }

    function executer(i) {
      var c = resultats[i];
      if (!c) { return; }
      recents = [c.id].concat(recents.filter(function (r) { return r !== c.id; })).slice(0, 4);
      fermerPalette();
      if (typeof c.action === "function") { protege("commande " + c.id, c.action)(); }
    }

    champ.addEventListener("input", protege("palette", rendre));
    champ.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); activer(actif + 1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); activer(actif - 1); }
      else if (e.key === "Home" && e.ctrlKey) { e.preventDefault(); activer(0); }
      else if (e.key === "End" && e.ctrlKey) { e.preventDefault(); activer(resultats.length - 1); }
      else if (e.key === "Enter") { e.preventDefault(); executer(actif); }
      else if (e.key === "Escape") { e.preventDefault(); fermerPalette(); }
      else if (e.key === "Tab") { e.preventDefault(); }
    });
    liste.addEventListener("mousemove", function (e) {
      var o = e.target.closest ? e.target.closest(".b-palette__option") : null;
      if (o && o.getAttribute("aria-selected") !== "true") { activer(parseInt(o.getAttribute("data-index"), 10)); }
    });
    liste.addEventListener("click", function (e) {
      var o = e.target.closest ? e.target.closest(".b-palette__option") : null;
      if (o) { executer(parseInt(o.getAttribute("data-index"), 10)); }
    });
    voile.addEventListener("mousedown", function (e) { e.preventDefault(); fermerPalette(); });

    etatPalette = { voile: voile, boite: boite, champ: champ, retour: retour };
    champ.value = options.requete || "";
    rendre();
    champ.focus();
  }

  function fermerPalette() {
    if (!etatPalette) { return; }
    var e = etatPalette;
    etatPalette = null;
    if (e.voile.parentNode) { e.voile.parentNode.removeChild(e.voile); }
    if (e.boite.parentNode) { e.boite.parentNode.removeChild(e.boite); }
    if (e.retour && e.retour.focus && doc.contains(e.retour)) { e.retour.focus(); }
  }

  var palette = {
    ouvrir: ouvrirPalette,
    fermer: fermerPalette,
    estOuverte: function () { return !!etatPalette; },
    enregistrer: enregistrerCommandes,
    commandes: function () { return commandes.slice(); },
    chercher: function (q) { return chercher(q, commandes); }
  };

  /* Raccourcis globaux : Ctrl/Cmd+K et les raccourcis des commandes. */
  function installerClavier() {
    doc.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && String(e.key).toLowerCase() === "k") {
        e.preventDefault();
        if (etatPalette) { fermerPalette(); } else { ouvrirPalette({ instant: true }); }
        return;
      }
      if (etatPalette || doc.querySelector("[data-b-modale]")) { return; }
      if (enSaisie(e.target) && !(e.ctrlKey || e.metaKey)) { return; }
      var i;
      for (i = 0; i < commandes.length; i++) {
        if (commandes[i].raccourci && correspond(e, commandes[i].raccourci)) {
          e.preventDefault();
          protege("raccourci " + commandes[i].id, commandes[i].action)();
          return;
        }
      }
    });
  }

  /* ---------------------------------------------------------------------
     8. Menu contextuel (clic droit, Maj+F10, touche Menu)
     ------------------------------------------------------------------- */
  var menuOuvert = null;
  function fermerMenu(rendreFocus) {
    if (!menuOuvert) { return; }
    var m = menuOuvert;
    menuOuvert = null;
    if (m.element.parentNode) { m.element.parentNode.removeChild(m.element); }
    doc.removeEventListener("mousedown", m.dehors, true);
    racine.removeEventListener("resize", m.fermer);
    racine.removeEventListener("blur", m.fermer);
    doc.removeEventListener("scroll", m.defile, true);
    if (rendreFocus !== false && m.retour && m.retour.focus) { m.retour.focus(); }
  }

  function ouvrirMenu(x, y, elements, retour) {
    fermerMenu(false);
    var menu = el("div", { classe: "b-menu", role: "menu", "aria-label": "Actions", "data-b-menu": "" });
    var items = [];
    elements.forEach(function (it) {
      if (it.separateur) { menu.appendChild(el("div", { classe: "b-menu__sep", role: "separator" })); return; }
      var b = el("button", {
        classe: "b-menu__item" + (it.danger ? " b-menu__item--danger" : ""), type: "button", role: "menuitem", tabindex: "-1",
        "aria-disabled": it.desactive ? "true" : null
      });
      b.appendChild(el("span", { classe: "b-menu__libelle", texte: it.libelle }));
      if (it.raccourci) { b.appendChild(touchesRaccourci(it.raccourci)); }
      b.addEventListener("click", function () {
        if (it.desactive) { return; }
        fermerMenu();
        if (it.action) { protege("menu " + it.libelle, it.action)(); }
      });
      items.push(b);
      menu.appendChild(b);
    });
    menu.addEventListener("keydown", function (e) {
      var actifs = items.filter(function (b) { return b.getAttribute("aria-disabled") !== "true"; });
      var i = actifs.indexOf(doc.activeElement);
      if (e.key === "ArrowDown") { e.preventDefault(); actifs[(i + 1) % actifs.length].focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); actifs[(i - 1 + actifs.length) % actifs.length].focus(); }
      else if (e.key === "Home") { e.preventDefault(); actifs[0].focus(); }
      else if (e.key === "End") { e.preventDefault(); actifs[actifs.length - 1].focus(); }
      else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); fermerMenu(); }
      else if (e.key.length === 1) {
        var l = e.key.toLowerCase(), j;
        for (j = 1; j <= actifs.length; j++) {
          var b = actifs[(i + j) % actifs.length];
          if (b.textContent.toLowerCase().charAt(0) === l) { b.focus(); break; }
        }
      }
    });
    doc.body.appendChild(menu);
    var w = menu.offsetWidth, h = menu.offsetHeight;
    var vw = racine.innerWidth, vh = racine.innerHeight;
    var px = x + w > vw - 8 ? Math.max(8, x - w) : x;
    var py = y + h > vh - 8 ? Math.max(8, y - h) : y;
    menu.style.left = px + "px";
    menu.style.top = py + "px";
    if (px < x) { menu.style.transformOrigin = (py < y ? "bottom" : "top") + " right"; }
    var m = {
      element: menu, retour: retour,
      dehors: function (e) { if (!menu.contains(e.target)) { fermerMenu(false); } },
      fermer: function () { fermerMenu(false); },
      ouvertA: Date.now()
    };
    /* Un défilement en cours (défilement doux, focus) ne doit pas refermer le menu qui vient de s'ouvrir. */
    m.defile = function (e) { if (Date.now() - m.ouvertA > 250 && !menu.contains(e.target)) { fermerMenu(false); } };
    menuOuvert = m;
    doc.addEventListener("mousedown", m.dehors, true);
    racine.addEventListener("resize", m.fermer);
    racine.addEventListener("blur", m.fermer);
    doc.addEventListener("scroll", m.defile, true);
    var premier = items.filter(function (b) { return b.getAttribute("aria-disabled") !== "true"; })[0];
    if (premier) { premier.focus(); }
    return menu;
  }

  /* menuContextuel(cible, fournir) : fournir(evt, elementVise) renvoie la liste des actions. */
  function menuContextuel(cible, fournir, selecteur) {
    function viser(t) { return selecteur ? (t.closest ? t.closest(selecteur) : null) : cible; }
    cible.addEventListener("contextmenu", protege("menu contextuel", function (e) {
      var vise = viser(e.target);
      if (!vise) { return; }
      var elements = fournir(e, vise);
      if (!elements || !elements.length) { return; }
      e.preventDefault();
      ouvrirMenu(e.clientX, e.clientY, elements, vise.focus ? vise : cible);
    }));
    cible.addEventListener("keydown", protege("menu contextuel", function (e) {
      if (!((e.key === "F10" && e.shiftKey) || e.key === "ContextMenu")) { return; }
      var vise = viser(e.target);
      if (!vise) { return; }
      var elements = fournir(e, vise);
      if (!elements || !elements.length) { return; }
      e.preventDefault();
      var r = vise.getBoundingClientRect();
      ouvrirMenu(r.left + 16, r.top + Math.min(r.height, 40), elements, vise);
    }));
  }

  /* ---------------------------------------------------------------------
     9. Volets redimensionnables
     ------------------------------------------------------------------- */
  function volets(conteneur, options) {
    options = options || {};
    var sep = conteneur.querySelector(".b-separateur");
    if (!sep) { return null; }
    var min = options.min || parseInt(conteneur.getAttribute("data-b-min"), 10) || 220;
    var maxRatio = options.maxRatio || 0.7;
    var defaut = options.defaut || parseInt(conteneur.getAttribute("data-b-defaut"), 10) || 340;
    var cle = options.cle || conteneur.getAttribute("data-b-cle");
    var largeur = parseInt(cle ? lireStockage("pelyo.bureau.volet." + cle) : "", 10) || defaut;

    function max() { return Math.max(min, Math.round(conteneur.clientWidth * maxRatio)); }
    function poser(v, garder) {
      largeur = borner(Math.round(v), min, max());
      conteneur.style.setProperty("--b-volet-gauche", largeur + "px");
      sep.setAttribute("aria-valuenow", String(largeur));
      sep.setAttribute("aria-valuemin", String(min));
      sep.setAttribute("aria-valuemax", String(max()));
      sep.setAttribute("aria-valuetext", largeur + " pixels");
      if (garder && cle) { ecrireStockage("pelyo.bureau.volet." + cle, String(largeur)); }
    }
    sep.setAttribute("role", "separator");
    sep.setAttribute("aria-orientation", "vertical");
    sep.setAttribute("tabindex", "0");
    if (!sep.getAttribute("aria-label")) { sep.setAttribute("aria-label", "Redimensionner les volets"); }
    poser(largeur, false);

    var depart = null;
    sep.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) { return; }
      e.preventDefault();
      depart = { x: e.clientX, l: largeur };
      if (sep.setPointerCapture) { sep.setPointerCapture(e.pointerId); }
      sep.className += " b-actif";
      doc.documentElement.className += " b-glisse";
    });
    sep.addEventListener("pointermove", function (e) {
      if (!depart) { return; }
      poser(depart.l + (e.clientX - depart.x), false);
    });
    function fin() {
      if (!depart) { return; }
      depart = null;
      sep.className = sep.className.replace(/\s*b-actif/g, "");
      doc.documentElement.className = doc.documentElement.className.replace(/\s*b-glisse/g, "");
      poser(largeur, true);
    }
    sep.addEventListener("pointerup", fin);
    sep.addEventListener("pointercancel", fin);
    sep.addEventListener("dblclick", function () { poser(defaut, true); });
    sep.addEventListener("keydown", function (e) {
      var pas = e.shiftKey ? 64 : 16;
      if (e.key === "ArrowLeft") { e.preventDefault(); poser(largeur - pas, true); }
      else if (e.key === "ArrowRight") { e.preventDefault(); poser(largeur + pas, true); }
      else if (e.key === "Home") { e.preventDefault(); poser(min, true); }
      else if (e.key === "End") { e.preventDefault(); poser(max(), true); }
      else if (e.key === "Enter") { e.preventDefault(); poser(defaut, true); }
    });
    racine.addEventListener("resize", function () { poser(largeur, false); });
    return { poser: function (v) { poser(v, true); }, largeur: function () { return largeur; } };
  }

  /* ---------------------------------------------------------------------
     10. Fenêtre / panneau déplaçable
     ------------------------------------------------------------------- */
  var planFenetre = 20;
  function deplacable(fenetre, options) {
    options = options || {};
    var poignee = options.poignee || fenetre.querySelector("[data-b-poignee]") || fenetre;
    var zone = options.zone || fenetre.offsetParent || doc.body;
    var x = 0, y = 0, depart = null;

    function bornes() {
      var zr = zone.getBoundingClientRect();
      var base = { l: fenetre.offsetLeft, t: fenetre.offsetTop };
      return {
        minX: -base.l, minY: -base.t,
        maxX: Math.max(-base.l, zr.width - fenetre.offsetWidth - base.l),
        maxY: Math.max(-base.t, zr.height - fenetre.offsetHeight - base.t)
      };
    }
    function poser(nx, ny) {
      var b = bornes();
      x = borner(nx, b.minX, b.maxX);
      y = borner(ny, b.minY, b.maxY);
      fenetre.style.transform = "translate(" + x + "px, " + y + "px)";
      fenetre.style.setProperty("--b-x", x + "px");
      fenetre.style.setProperty("--b-y", y + "px");
    }
    function devant() { planFenetre += 1; fenetre.style.zIndex = String(planFenetre); }
    if (!poignee.hasAttribute("tabindex")) { poignee.setAttribute("tabindex", "0"); }
    if (!poignee.getAttribute("aria-label")) { poignee.setAttribute("aria-label", "Déplacer la fenêtre (flèches du clavier)"); }
    fenetre.addEventListener("pointerdown", devant);
    poignee.addEventListener("pointerdown", function (e) {
      if (e.button !== 0 || (e.target.closest && e.target.closest("button"))) { return; }
      e.preventDefault();
      depart = { px: e.clientX, py: e.clientY, x: x, y: y };
      if (poignee.setPointerCapture) { poignee.setPointerCapture(e.pointerId); }
      fenetre.className += " b-souleve";
    });
    poignee.addEventListener("pointermove", function (e) {
      if (!depart) { return; }
      poser(depart.x + e.clientX - depart.px, depart.y + e.clientY - depart.py);
    });
    function fin() { if (depart) { depart = null; fenetre.className = fenetre.className.replace(/\s*b-souleve/g, ""); } }
    poignee.addEventListener("pointerup", fin);
    poignee.addEventListener("pointercancel", fin);
    poignee.addEventListener("keydown", function (e) {
      var pas = e.shiftKey ? 40 : 10;
      if (e.target !== poignee) { return; }
      if (e.key === "ArrowLeft") { e.preventDefault(); poser(x - pas, y); }
      else if (e.key === "ArrowRight") { e.preventDefault(); poser(x + pas, y); }
      else if (e.key === "ArrowUp") { e.preventDefault(); poser(x, y - pas); }
      else if (e.key === "ArrowDown") { e.preventDefault(); poser(x, y + pas); }
    });
    return { poser: poser, position: function () { return { x: x, y: y }; }, devant: devant };
  }

  /* ---------------------------------------------------------------------
     11. Tableau triable et sélection au clavier
     ------------------------------------------------------------------- */
  function tableau(table, options) {
    options = options || {};
    var corps = table.tBodies[0];
    if (!corps) { return null; }
    var entetes = tous("thead th", table);
    var etat = { colonne: -1, sens: "ascending" };
    var annonce = el("span", { classe: "b-masque", "aria-live": "polite" });
    table.parentNode.insertBefore(annonce, table.nextSibling);

    function trier(index, sens) {
      var th = entetes[index];
      var type = th.getAttribute("data-type") || "texte";
      var lignes = Array.prototype.slice.call(corps.rows).map(function (r, i) { return { r: r, i: i }; });
      lignes.sort(function (a, b) {
        var ca = a.r.cells[index], cb = b.r.cells[index];
        var va = ca.getAttribute("data-valeur") || ca.textContent;
        var vb = cb.getAttribute("data-valeur") || cb.textContent;
        var c = comparer(va, vb, type);
        return (sens === "descending" ? -c : c) || (a.i - b.i);
      });
      lignes.forEach(function (l) { corps.appendChild(l.r); });
      entetes.forEach(function (h, i) { if (i === index) { h.setAttribute("aria-sort", sens); } else if (h.hasAttribute("aria-sort")) { h.setAttribute("aria-sort", "none"); } });
      etat.colonne = index; etat.sens = sens;
      annonce.textContent = "Trié par " + th.textContent.replace(/^\s+|\s+$/g, "") + (sens === "ascending" ? ", ordre croissant" : ", ordre décroissant");
    }

    entetes.forEach(function (th, i) {
      if (th.hasAttribute("data-sans-tri")) { return; }
      var texte = th.textContent;
      th.textContent = "";
      var b = el("button", { classe: "b-tri", type: "button", texte: texte });
      th.appendChild(b);
      th.setAttribute("aria-sort", "none");
      b.addEventListener("click", function () {
        trier(i, etat.colonne === i && etat.sens === "ascending" ? "descending" : "ascending");
      });
    });

    /* Sélection : un seul arrêt de tabulation (tabindex mobile) sur les lignes. */
    function selectionner(ligne, focus) {
      Array.prototype.forEach.call(corps.rows, function (r) { r.setAttribute("aria-selected", r === ligne ? "true" : "false"); r.setAttribute("tabindex", r === ligne ? "0" : "-1"); });
      if (focus) { ligne.focus(); }
      if (options.surSelection) { options.surSelection(ligne); }
    }
    table.setAttribute("aria-multiselectable", "false");
    Array.prototype.forEach.call(corps.rows, function (r, i) { r.setAttribute("tabindex", i === 0 ? "0" : "-1"); r.setAttribute("aria-selected", "false"); });
    corps.addEventListener("click", function (e) { var r = e.target.closest ? e.target.closest("tr") : null; if (r) { selectionner(r, true); } });
    corps.addEventListener("contextmenu", function (e) { var r = e.target.closest ? e.target.closest("tr") : null; if (r) { selectionner(r, false); } });
    corps.addEventListener("keydown", function (e) {
      var r = e.target.closest ? e.target.closest("tr") : null;
      if (!r) { return; }
      var lignes = Array.prototype.slice.call(corps.rows), i = lignes.indexOf(r);
      if (e.key === "ArrowDown" && i < lignes.length - 1) { e.preventDefault(); selectionner(lignes[i + 1], true); }
      else if (e.key === "ArrowUp" && i > 0) { e.preventDefault(); selectionner(lignes[i - 1], true); }
      else if (e.key === "Home") { e.preventDefault(); selectionner(lignes[0], true); }
      else if (e.key === "End") { e.preventDefault(); selectionner(lignes[lignes.length - 1], true); }
      else if (e.key === " " || e.key === "Enter") { e.preventDefault(); selectionner(r, true); }
    });
    return { trier: trier, etat: function () { return { colonne: etat.colonne, sens: etat.sens }; }, selectionner: selectionner };
  }

  /* ---------------------------------------------------------------------
     12. Onglets (activation automatique, flèches, Début/Fin)
     ------------------------------------------------------------------- */
  function onglets(liste) {
    var tabs = tous("[role='tab']", liste);
    if (!tabs.length) { return null; }
    var indicateur = el("span", { classe: "b-onglets__indicateur", "aria-hidden": "true" });
    liste.appendChild(indicateur);
    function placer(tab) {
      indicateur.style.transform = "translateX(" + tab.offsetLeft + "px) scaleX(" + tab.offsetWidth + ")";
    }
    function choisir(tab, focus) {
      tabs.forEach(function (t) {
        var oui = t === tab;
        t.setAttribute("aria-selected", oui ? "true" : "false");
        t.setAttribute("tabindex", oui ? "0" : "-1");
        var p = doc.getElementById(t.getAttribute("aria-controls"));
        if (p) { p.hidden = !oui; }
      });
      placer(tab);
      if (focus) { tab.focus(); }
    }
    tabs.forEach(function (t) {
      t.addEventListener("click", function () { choisir(t, true); });
      t.addEventListener("keydown", function (e) {
        var i = tabs.indexOf(t);
        if (e.key === "ArrowRight") { e.preventDefault(); choisir(tabs[(i + 1) % tabs.length], true); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); choisir(tabs[(i - 1 + tabs.length) % tabs.length], true); }
        else if (e.key === "Home") { e.preventDefault(); choisir(tabs[0], true); }
        else if (e.key === "End") { e.preventDefault(); choisir(tabs[tabs.length - 1], true); }
      });
    });
    var initial = tabs.filter(function (t) { return t.getAttribute("aria-selected") === "true"; })[0] || tabs[0];
    choisir(initial, false);
    racine.addEventListener("resize", function () { var a = tabs.filter(function (t) { return t.getAttribute("aria-selected") === "true"; })[0]; if (a) { placer(a); } });
    if (doc.fonts && doc.fonts.ready) { doc.fonts.ready.then(function () { var a = tabs.filter(function (t) { return t.getAttribute("aria-selected") === "true"; })[0]; if (a) { placer(a); } }); }
    return { choisir: function (i) { choisir(tabs[i], false); } };
  }

  /* ---------------------------------------------------------------------
     13. Squelette de chargement : rien avant 300 ms, au moins 400 ms ensuite
     ------------------------------------------------------------------- */
  function squelette(conteneur, charger, options) {
    options = options || {};
    var delai = options.delai == null ? 300 : options.delai;
    var minimum = options.minimum == null ? 400 : options.minimum;
    var lignes = options.lignes || 6;
    var montreA = 0, fini = false, couche = null;
    conteneur.setAttribute("aria-busy", "true");
    var montrer = racine.setTimeout(function () {
      if (fini) { return; }
      couche = el("div", { classe: "b-squelette", "aria-hidden": "true", "data-b-squelette": "" });
      var i, l;
      for (i = 0; i < lignes; i++) {
        l = el("div", { classe: "b-squelette__ligne" });
        l.appendChild(el("span", { classe: "b-squelette__bloc", style: "width:48px" }));
        l.appendChild(el("span", { classe: "b-squelette__bloc", style: "width:" + (30 + ((i * 17) % 35)) + "%" }));
        l.appendChild(el("span", { classe: "b-squelette__bloc", style: "width:80px;margin-left:auto" }));
        couche.appendChild(l);
      }
      conteneur.insertBefore(couche, conteneur.firstChild);
      montreA = Date.now();
    }, delai);
    function terminer() {
      if (fini) { return; }
      fini = true;
      racine.clearTimeout(montrer);
      var reste = couche ? Math.max(0, minimum - (Date.now() - montreA)) : 0;
      racine.setTimeout(function () {
        if (couche && couche.parentNode) { couche.parentNode.removeChild(couche); }
        conteneur.removeAttribute("aria-busy");
        if (options.surFin) { options.surFin(); }
      }, reste);
    }
    try { charger(terminer); } catch (e) { terminer(); signalerErreur(e, "chargement"); }
    return { terminer: terminer };
  }

  /* ---------------------------------------------------------------------
     14. État vide
     ------------------------------------------------------------------- */
  var PICTOS = {
    caisse: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16l-1.4 10.2a1 1 0 0 1-1 .8H6.4a1 1 0 0 1-1-.8z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/></svg>',
    recherche: ICONE_LOUPE.replace("<svg", "<svg"),
    personnes: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 19a6 6 0 0 1 12 0"/><path d="M16 5.2a3.2 3.2 0 0 1 0 5.6"/><path d="M18 14a5.5 5.5 0 0 1 3 5"/></svg>',
    boite: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 8 12 4l8.5 4v8L12 20l-8.5-4z"/><path d="M3.5 8 12 12l8.5-4"/><path d="M12 12v8"/></svg>',
    livraison: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/></svg>',
    graphique: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/></svg>',
    servi: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17h18"/><path d="M5 17a7 7 0 0 1 14 0"/><path d="M12 7V5"/><path d="M8.5 13.5l2.2 2 4.8-4.5"/></svg>'
  };
  /* Aperçu fantôme : à quoi ressemblera la vue une fois remplie (flou, décoratif, jamais lu ni cliquable). */
  function fantome(genre) {
    var f = el("div", { classe: "b-fantome b-fantome--" + genre, "aria-hidden": "true" });
    var i, j, ligne;
    if (genre === "cartes") {
      for (i = 0; i < 6; i++) { f.appendChild(el("div", { classe: "b-fantome__carte" }, [el("span", { classe: "b-fantome__trait b-fantome__trait--titre" }), el("span", { classe: "b-fantome__trait" }), el("span", { classe: "b-fantome__trait b-fantome__trait--court" })])); }
    } else if (genre === "barres") {
      for (i = 1; i <= 7; i++) { f.appendChild(el("span", { classe: "b-fantome__barre b-fantome__barre--" + i })); }
    } else {
      for (i = 0; i < 6; i++) {
        ligne = el("div", { classe: "b-fantome__ligne" });
        for (j = 0; j < 4; j++) { ligne.appendChild(el("span", { classe: "b-fantome__trait" + (j === 0 ? " b-fantome__trait--titre" : "") })); }
        f.appendChild(ligne);
      }
    }
    return f;
  }

  function etatVide(conteneur, options) {
    options = options || {};
    var bloc = el("div", { classe: "b-vide" + (options.reussite ? " b-vide--reussite" : "") + (options.fantome ? " b-vide--fantome" : ""), role: "status" });
    if (options.fantome) { bloc.appendChild(fantome(options.fantome)); }
    bloc.appendChild(el("div", { classe: "b-vide__picto", html: PICTOS[options.picto] || PICTOS.caisse }));
    bloc.appendChild(el("p", { classe: "b-vide__titre", texte: options.titre || "Rien à afficher pour l'instant" }));
    if (options.texte) { bloc.appendChild(el("p", { classe: "b-vide__texte", texte: options.texte })); }
    if (options.actions && options.actions.length) {
      var zone = el("div", { classe: "b-vide__actions" });
      options.actions.forEach(function (a, i) {
        var b = el("button", { classe: "b-bouton" + (i === 0 ? " b-bouton--action" : ""), type: "button", texte: a.libelle });
        b.addEventListener("click", protege("état vide", a.fn || function () {}));
        zone.appendChild(b);
      });
      bloc.appendChild(zone);
    }
    conteneur.innerHTML = "";
    conteneur.appendChild(bloc);
    return bloc;
  }

  /* ---------------------------------------------------------------------
     15. Confirmation (actions destructrices)
     ------------------------------------------------------------------- */
  function confirmer(options) {
    options = options || {};
    var retour = doc.activeElement;
    var idTitre = id("modale-titre");
    var voile = el("div", { classe: "b-voile" });
    var boite = el("div", { classe: "b-modale", role: "alertdialog", "aria-modal": "true", "aria-labelledby": idTitre, "data-b-modale": "" });
    boite.appendChild(el("h2", { classe: "b-modale__titre", id: idTitre, texte: options.titre || "Confirmer ?" }));
    if (options.texte) { boite.appendChild(el("p", { classe: "b-modale__texte", texte: options.texte })); }
    var actions = el("div", { classe: "b-modale__actions" });
    var non = el("button", { classe: "b-bouton", type: "button", texte: options.annuler || "Annuler" });
    var oui = el("button", { classe: "b-bouton " + (options.danger ? "b-bouton--danger" : "b-bouton--action"), type: "button", texte: options.confirmer || "Confirmer" });
    actions.appendChild(non); actions.appendChild(oui);
    boite.appendChild(actions);
    function fermer(resultat) {
      if (voile.parentNode) { voile.parentNode.removeChild(voile); }
      if (boite.parentNode) { boite.parentNode.removeChild(boite); }
      if (retour && retour.focus) { retour.focus(); }
      if (resultat && options.surOui) { protege("confirmation", options.surOui)(); }
      if (!resultat && options.surNon) { options.surNon(); }
    }
    non.addEventListener("click", function () { fermer(false); });
    oui.addEventListener("click", function () { fermer(true); });
    voile.addEventListener("mousedown", function () { fermer(false); });
    boite.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); fermer(false); }
      pieger(boite, e);
    });
    doc.body.appendChild(voile);
    doc.body.appendChild(boite);
    non.focus(); /* le choix sûr a le focus par défaut */
    return { fermer: fermer };
  }

  /* ---------------------------------------------------------------------
     16. Initialisation automatique par attributs data-b-*
     ------------------------------------------------------------------- */
  function init(dans) {
    dans = dans || doc;
    var rech = doc.getElementById("etat-recherche");
    if (rech && MAC) { rech.textContent = "⌘ K pour tout chercher"; }
    tous("[data-b-onglets]", dans).forEach(protege("onglets", function (n) { if (!n.__b) { n.__b = onglets(n); } }));
    tous("table[data-b-tableau]", dans).forEach(protege("tableau", function (n) { if (!n.__b) { n.__b = tableau(n); } }));
    tous("[data-b-volets]", dans).forEach(protege("volets", function (n) { if (!n.__b) { n.__b = volets(n); } }));
    tous("[data-b-deplacable]", dans).forEach(protege("fenêtre", function (n) { if (!n.__b) { n.__b = deplacable(n); } }));
    tous("[data-b-theme-bascule]", dans).forEach(function (b) {
      if (b.__b) { return; }
      b.__b = true;
      b.addEventListener("click", function () { theme.basculer(); });
    });
    tous("[data-b-palette-ouvrir]", dans).forEach(function (b) {
      if (b.__b) { return; }
      b.__b = true;
      b.addEventListener("click", function () { ouvrirPalette(); });
    });
    theme.poser(theme.lire());
  }

  API.theme = theme;
  API.toast = toast;
  API.palette = palette;
  API.menuContextuel = menuContextuel;
  API.ouvrirMenu = ouvrirMenu;
  API.fermerMenu = fermerMenu;
  API.volets = volets;
  API.deplacable = deplacable;
  API.tableau = tableau;
  API.onglets = onglets;
  API.squelette = squelette;
  API.etatVide = etatVide;
  API.confirmer = confirmer;
  API.signalerErreur = signalerErreur;
  API.touchesRaccourci = touchesRaccourci;
  API.init = init;
  API.erreurs = function () { return nbErreurs; };

  installerCaptureErreurs();
  installerClavier();
  racine.PelyoBureau = API;
}(typeof window !== "undefined" ? window : this));
