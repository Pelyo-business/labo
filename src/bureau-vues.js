/* =============================================================================
   PELYO BUREAU — vues réutilisables façon Odoo (étape F/G, 8 déc. 2026). ES5.
   - panneauControle : titre, « Nouveau », recherche à facettes (propositions
     « Rechercher Client pour : … », pastilles supprimables, Retour arrière),
     panneau Filtres / Regrouper par / Favoris, compteur, bascule de vue.
   - liste : tableau dense, tri, cases à cocher, actions groupées, groupes repliables.
   - kanban : colonnes à compteur et barre de progression, glisser-déposer
     (pointeur, souris ou doigt), Maj+flèches au clavier, menu contextuel,
     création rapide en haut de colonne.
   - barreEtapes, boutonsIntelligents, historique (zone de discussion),
     graphiqueBarres (SVG maison), modale, pager.
   Les données passent par PelyoBus : ces vues ne stockent rien elles-mêmes
   (sauf la sélection et les groupes repliés, en mémoire).
   Expose window.PelyoVues.
   ========================================================================== */
(function (racine) {
  "use strict";
  var doc = racine.document;
  var B = racine.PelyoBureau, bus = racine.PelyoBus, L = racine.PelyoBureauLogique, Log = racine.PelyoLogiciel;
  var el = Log.el, vider = Log.vider, bouton = Log.bouton, picto = Log.picto, protege = Log.protege;

  /* ---------------------------------------------------------------------
     1. Panneau de contrôle et recherche à facettes
     ------------------------------------------------------------------- */
  var panneauOuvert = null;
  function fermerPanneaux() {
    if (panneauOuvert) { panneauOuvert(); panneauOuvert = null; }
  }
  doc.addEventListener("mousedown", function (e) {
    if (panneauOuvert && !(e.target.closest && e.target.closest("[data-b-facettes-zone]"))) { fermerPanneaux(); }
  });

  function lireFavoris(cle) { return bus.prefs.lire("favoris:" + cle, []) || []; }
  function ecrireFavoris(cle, l) { bus.prefs.ecrire("favoris:" + cle, l); }

  /* options : { titre, def, etat, surChange(etat), cleFavoris, nouveau:{libelle, fn}, actions:[noeuds],
                 vues:[{id, libelle, icone, href, actif}], compteur:"38 commandes", placeholder } */
  function panneauControle(options) {
    var def = options.def, etat = L.copierEtat(options.etat);
    function changer(e) { fermerPanneaux(); options.surChange(e); }

    var ligne1 = el("div", { classe: "b-pc__ligne" }, [
      el("h1", { classe: "b-pc__titre", texte: options.titre }),
      options.nouveau ? bouton(options.nouveau.libelle || "Nouveau", { action: true, icone: "plus", alt: "N", test: "nouveau", fn: options.nouveau.fn }) : null,
      el("div", { classe: "b-pc__actions" }, options.actions || [])
    ]);

    /* Zone de recherche */
    var zone = el("div", { classe: "b-facettes", "data-b-facettes-zone": "" });
    var boite = el("div", { classe: "b-facettes__boite", role: "search" });
    boite.insertAdjacentHTML("beforeend", '<span class="b-facettes__loupe" aria-hidden="true">' + picto("loupe") + "</span>");
    L.libellesFacettes(def, etat).forEach(function (f) {
      var p = el("span", { classe: "b-facette b-facette--" + f.type, "data-facette": f.cle }, [
        el("span", { classe: "b-facette__titre", texte: f.titre }),
        el("span", { classe: "b-facette__texte", texte: f.texte })
      ]);
      p.appendChild(bouton("", { petit: true, discret: true, icone: "croix", aria: "Retirer " + f.titre + " : " + f.texte, classe: "b-facette__retirer", fn: function () {
        var e = L.copierEtat(etat);
        if (f.type === "champ") { e = L.retirerFacette(e, f.cle); }
        else if (f.type === "filtres") { e.filtres = []; }
        else { e.groupe = null; }
        changer(e);
      } }));
      boite.appendChild(p);
    });
    var idListe = "b-propositions-" + Math.floor(Math.random() * 1e6);
    var champ = el("input", {
      classe: "b-facettes__champ", type: "search", autocomplete: "off", spellcheck: "false",
      placeholder: options.placeholder || "Rechercher…", "aria-label": "Rechercher dans " + options.titre,
      role: "combobox", "aria-expanded": "false", "aria-controls": idListe, "aria-autocomplete": "list",
      "data-b-recherche-vue": "", "data-focus": "recherche-" + (options.cleFavoris || "vue")
    });
    boite.appendChild(champ);
    var basculer = bouton("", { petit: true, discret: true, icone: "filtre", aria: "Filtres, regroupements et favoris", titre: "Filtres, regroupements et favoris", test: "ouvrir-filtres", classe: "b-facettes__bascule" });
    basculer.setAttribute("aria-expanded", "false");
    boite.appendChild(basculer);
    zone.appendChild(boite);

    var propositions = el("ul", { classe: "b-propositions", id: idListe, role: "listbox", hidden: true, "aria-label": "Propositions de recherche" });
    zone.appendChild(propositions);
    var choix = [], actif = 0;
    function majPropositions() {
      choix = L.propositions(champ.value, def);
      vider(propositions);
      if (!choix.length) { propositions.hidden = true; champ.setAttribute("aria-expanded", "false"); return; }
      choix.forEach(function (c, i) {
        var li = el("li", { classe: "b-propositions__option", role: "option", id: idListe + "-" + i, "aria-selected": i === actif ? "true" : "false", "data-champ": c.champ });
        var morceaux = c.libelle.split(" pour : ");
        li.appendChild(el("span", { texte: morceaux[0] + " pour : " }));
        li.appendChild(el("strong", { texte: morceaux.slice(1).join(" pour : ") }));
        li.addEventListener("mousedown", function (e) { e.preventDefault(); ajouter(i); });
        propositions.appendChild(li);
      });
      propositions.hidden = false;
      champ.setAttribute("aria-expanded", "true");
      champ.setAttribute("aria-activedescendant", idListe + "-" + actif);
    }
    function ajouter(i) {
      var c = choix[i];
      if (!c) { return; }
      changer(L.ajouterFacette(etat, c.champ, c.valeur));
    }
    champ.addEventListener("input", protege("recherche", function () { actif = 0; majPropositions(); }));
    champ.addEventListener("keydown", protege("recherche", function (e) {
      if (e.key === "ArrowDown" && choix.length) { e.preventDefault(); actif = (actif + 1) % choix.length; majPropositions(); }
      else if (e.key === "ArrowUp" && choix.length) { e.preventDefault(); actif = (actif - 1 + choix.length) % choix.length; majPropositions(); }
      else if (e.key === "Enter") { e.preventDefault(); if (choix.length) { ajouter(actif); } }
      else if (e.key === "Escape") { if (!propositions.hidden) { e.preventDefault(); champ.value = ""; majPropositions(); } else { champ.blur(); } }
      else if (e.key === "Backspace" && !champ.value) {
        var f = L.libellesFacettes(def, etat);
        if (f.length) {
          var der = f[f.length - 1], n = L.copierEtat(etat);
          if (der.type === "champ") { n = L.retirerFacette(n, der.cle); } else if (der.type === "filtres") { n.filtres = []; } else { n.groupe = null; }
          changer(n);
        }
      }
    }));
    champ.addEventListener("blur", function () { racine.setTimeout(function () { propositions.hidden = true; champ.setAttribute("aria-expanded", "false"); }, 120); });

    /* Panneau Filtres / Regrouper par / Favoris */
    var panneau = el("div", { classe: "b-filtres", hidden: true, "data-b-panneau-filtres": "" });
    function colonne(titre, picte, enfants) {
      var c = el("div", { classe: "b-filtres__colonne" });
      var t = el("p", { classe: "b-filtres__titre" });
      t.insertAdjacentHTML("beforeend", picto(picte));
      t.appendChild(el("span", { texte: titre }));
      c.appendChild(t);
      enfants.forEach(function (x) { if (x) { c.appendChild(x); } });
      return c;
    }
    var groupePrec = null, filtresNoeuds = [];
    (def.filtres || []).forEach(function (f) {
      if (f.cache && etat.filtres.indexOf(f.id) < 0) { return; }
      if (groupePrec !== null && f.groupe !== groupePrec) { filtresNoeuds.push(el("div", { classe: "b-filtres__sep", role: "separator" })); }
      groupePrec = f.groupe;
      var on = etat.filtres.indexOf(f.id) >= 0;
      filtresNoeuds.push(el("button", { classe: "b-filtres__item", type: "button", role: "menuitemcheckbox", "aria-checked": on ? "true" : "false", "data-filtre": f.id, texte: f.libelle,
        on: { click: function () { changer(L.basculerFiltre(etat, f.id)); } } }));
    });
    var groupesNoeuds = (def.regroupements || []).map(function (g) {
      var on = etat.groupe === g.id;
      return el("button", { classe: "b-filtres__item", type: "button", role: "menuitemradio", "aria-checked": on ? "true" : "false", "data-groupe": g.id, texte: g.libelle,
        on: { click: function () { var n = L.copierEtat(etat); n.groupe = on ? null : g.id; changer(n); } } });
    });
    var favoris = options.cleFavoris ? lireFavoris(options.cleFavoris) : [];
    var nomFavori = el("input", { classe: "b-saisie b-saisie--petite", type: "text", maxlength: "40", placeholder: "Nom du favori", "aria-label": "Nom de la recherche à enregistrer", "data-test": "nom-favori" });
    var favorisNoeuds = favoris.map(function (f, i) {
      return el("div", { classe: "b-filtres__favori" }, [
        el("button", { classe: "b-filtres__item", type: "button", "data-favori": f.nom, texte: f.nom, on: { click: function () { changer(L.copierEtat(f.etat)); } } }),
        bouton("", { petit: true, discret: true, icone: "croix", aria: "Supprimer le favori " + f.nom, fn: function () {
          var l = lireFavoris(options.cleFavoris); l.splice(i, 1); ecrireFavoris(options.cleFavoris, l);
          B.toast("Favori « " + f.nom + " » supprimé.", { type: "info" });
        } })
      ]);
    });
    if (options.cleFavoris) {
      favorisNoeuds.push(el("div", { classe: "b-filtres__enregistrer" }, [nomFavori, bouton("Enregistrer", { petit: true, action: true, test: "enregistrer-favori", fn: function () {
        var nom = nomFavori.value.replace(/^\s+|\s+$/g, "");
        if (!nom) { nomFavori.setAttribute("aria-invalid", "true"); nomFavori.focus(); return; }
        var l = lireFavoris(options.cleFavoris).filter(function (f) { return f.nom !== nom; });
        l.push({ nom: nom, etat: L.copierEtat(etat) });
        ecrireFavoris(options.cleFavoris, l.slice(-12));
        B.toast("Recherche « " + nom + " » enregistrée dans les favoris.", { type: "succes" });
      } })]));
    }
    panneau.appendChild(colonne("Filtres", "filtre", filtresNoeuds));
    panneau.appendChild(colonne("Regrouper par", "liste", groupesNoeuds));
    if (options.cleFavoris) { panneau.appendChild(colonne("Favoris", "etoile", favorisNoeuds.length ? favorisNoeuds : [el("p", { classe: "b-filtres__vide", texte: "Aucun favori." })])); }
    zone.appendChild(panneau);
    basculer.addEventListener("click", protege("filtres", function () {
      if (!panneau.hidden) { fermerPanneaux(); return; }
      fermerPanneaux();
      panneau.hidden = false;
      basculer.setAttribute("aria-expanded", "true");
      panneauOuvert = function () { panneau.hidden = true; basculer.setAttribute("aria-expanded", "false"); };
      var premier = panneau.querySelector("button");
      if (premier) { premier.focus(); }
    }));
    panneau.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); fermerPanneaux(); basculer.focus(); } });

    /* Bascule de vue en un clic */
    var vues = null;
    if (options.vues && options.vues.length) {
      vues = el("div", { classe: "b-segments b-vues", role: "group", "aria-label": "Changer de vue" });
      options.vues.forEach(function (v) {
        var a = el("a", { classe: "b-vues__bouton", href: v.href, title: v.libelle, "aria-label": v.libelle, "aria-pressed": v.actif ? "true" : "false", "data-vue": v.id });
        a.insertAdjacentHTML("beforeend", picto(v.icone));
        vues.appendChild(a);
      });
    }
    var ligne2 = el("div", { classe: "b-pc__ligne b-pc__ligne--recherche" }, [
      zone,
      el("div", { classe: "b-pc__fin" }, [
        options.compteur ? el("span", { classe: "b-pc__compteur b-chiffres", "data-b-compteur": "", texte: options.compteur }) : null,
        vues
      ])
    ]);
    return el("div", { classe: "b-pc" }, [ligne1, ligne2]);
  }

  /* ---------------------------------------------------------------------
     2. Liste dense (tri, sélection, actions groupées, groupes repliables)
     ------------------------------------------------------------------- */
  var selections = {}, replies = {};
  function selection(cle) { if (!selections[cle]) { selections[cle] = {}; } return selections[cle]; }
  function idsSelection(cle) { return Object.keys(selection(cle)).filter(function (k) { return selection(cle)[k]; }); }

  /* options : { cle, colonnes:[{id, libelle, type, valeur(o), rendu(o), classe}], groupes:[{cle, libelle, elements}],
                 id(o), surOuvrir(o), tri:{col, sens}, surTri(tri), actionsGroupees:[{libelle, fn(ids), danger, action}],
                 totalGroupe(elements) -> texte, piedTableau: noeud, vide: {titre, texte} } */
  function liste(options) {
    var cle = options.cle, sel = selection(cle);
    var tous = [];
    options.groupes.forEach(function (g) { tous = tous.concat(g.elements); });
    var idsVisibles = tous.map(options.id);
    Object.keys(sel).forEach(function (k) { if (idsVisibles.indexOf(k) < 0) { delete sel[k]; } });
    var nbSel = idsSelection(cle).length;
    var cadre = el("div", { classe: "b-liste-vue", "data-b-liste": cle });

    if (nbSel) {
      var barre = el("div", { classe: "b-lot", role: "region", "aria-label": "Actions sur la sélection", "data-b-selection": String(nbSel) }, [
        el("span", { classe: "b-lot__compte b-chiffres", texte: nbSel + (nbSel > 1 ? " sélectionnées" : " sélectionnée") })
      ]);
      (options.actionsGroupees || []).forEach(function (a) {
        barre.appendChild(bouton(a.libelle, { petit: true, action: a.action, danger: a.danger, test: a.test, fn: function () { a.fn(idsSelection(cle)); } }));
      });
      barre.appendChild(bouton("Tout désélectionner", { petit: true, discret: true, fn: function () { selections[cle] = {}; Log.rendre(); } }));
      cadre.appendChild(barre);
    }

    if (!tous.length) {
      var vide = el("div", { classe: "b-carte" });
      B.etatVide(vide, { picto: (options.vide && options.vide.picto) || "recherche", fantome: (options.vide && options.vide.fantome) || "liste", titre: (options.vide && options.vide.titre) || "Aucun résultat", texte: (options.vide && options.vide.texte) || "Retirez un filtre ou cherchez autre chose.", actions: options.vide && options.vide.actions });
      cadre.appendChild(vide);
      return cadre;
    }

    var table = el("table", { classe: "b-tableau b-tableau--liste", "aria-rowcount": String(tous.length + 1) });
    var tete = el("tr");
    var tout = el("input", { type: "checkbox", "aria-label": "Tout sélectionner", "data-test": "tout-selectionner" });
    tout.checked = nbSel > 0 && nbSel === tous.length;
    tout.indeterminate = nbSel > 0 && nbSel < tous.length;
    tout.addEventListener("change", protege("sélection", function () {
      if (tout.checked) { idsVisibles.forEach(function (i) { sel[i] = true; }); } else { selections[cle] = {}; }
      Log.rendre();
    }));
    tete.appendChild(el("th", { classe: "b-col-case", scope: "col" }, [el("label", { classe: "b-case" }, [tout])]));
    options.colonnes.forEach(function (c) {
      var tri = options.tri && options.tri.col === c.id ? (options.tri.sens === "desc" ? "descending" : "ascending") : "none";
      var th = el("th", { scope: "col", classe: (c.type === "nombre" || c.type === "montant" ? "b-num " : "") + (c.classe || ""), "aria-sort": c.sansTri ? null : tri });
      if (c.sansTri) { th.textContent = c.libelle; }
      else {
        th.appendChild(el("button", { classe: "b-tri", type: "button", texte: c.libelle, "data-tri": c.id, on: { click: function () {
          var sens = options.tri && options.tri.col === c.id && options.tri.sens === "asc" ? "desc" : "asc";
          options.surTri({ col: c.id, sens: sens });
        } } }));
      }
      tete.appendChild(th);
    });
    table.appendChild(el("thead", {}, [tete]));
    var corps = el("tbody");
    options.groupes.forEach(function (g) {
      var cleGroupe = cle + "|" + g.cle;
      if (g.libelle != null) {
        var replie = !!replies[cleGroupe];
        var ligneG = el("tr", { classe: "b-groupe", "data-groupe": g.cle, "aria-expanded": replie ? "false" : "true", tabindex: "0" }, [
          el("td", { colspan: String(options.colonnes.length + 1) }, [
            el("span", { classe: "b-groupe__fleche", "aria-hidden": "true", html: picto("fleche") }),
            el("span", { classe: "b-groupe__libelle", texte: g.libelle }),
            el("span", { classe: "b-groupe__compte b-chiffres", texte: "(" + g.elements.length + ")" }),
            options.totalGroupe ? el("span", { classe: "b-groupe__total b-chiffres", texte: options.totalGroupe(g.elements) }) : null
          ])
        ]);
        var basculerGroupe = function () { replies[cleGroupe] = !replies[cleGroupe]; Log.rendre(); };
        ligneG.addEventListener("click", protege("groupe", basculerGroupe));
        ligneG.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); basculerGroupe(); } });
        corps.appendChild(ligneG);
        if (replie) { return; }
      }
      g.elements.forEach(function (o) {
        var id = options.id(o);
        var tr = el("tr", { "data-id": id, tabindex: "0", "aria-selected": sel[id] ? "true" : "false", classe: options.classeLigne ? options.classeLigne(o) : null, "data-focus": "ligne-" + id });
        var c = el("input", { type: "checkbox", "aria-label": "Sélectionner " + id });
        c.checked = !!sel[id];
        c.addEventListener("click", function (e) { e.stopPropagation(); });
        c.addEventListener("change", protege("sélection", function () { sel[id] = c.checked; Log.rendre(); }));
        tr.appendChild(el("td", { classe: "b-col-case" }, [el("label", { classe: "b-case", on: { click: function (e) { e.stopPropagation(); } } }, [c])]));
        options.colonnes.forEach(function (col) {
          var td = el("td", { classe: (col.type === "nombre" || col.type === "montant" ? "b-num " : "") + (col.classe || "") });
          var r = col.rendu ? col.rendu(o) : col.valeur(o);
          if (r != null && typeof r === "object") { td.appendChild(r); } else { td.textContent = r == null ? "" : String(r); }
          tr.appendChild(td);
        });
        tr.addEventListener("click", protege("ouvrir", function (e) {
          if (e.target.closest && e.target.closest("button, a, input, label")) { return; }
          options.surOuvrir(o);
        }));
        tr.addEventListener("keydown", protege("ligne", function (e) {
          if (e.target !== tr) { return; }
          if (e.key === "Enter") { e.preventDefault(); options.surOuvrir(o); }
          else if (e.key === " ") { e.preventDefault(); sel[id] = !sel[id]; Log.rendre(); }
          else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            var l = Array.prototype.slice.call(corps.querySelectorAll("tr[tabindex]"));
            var cible = l[l.indexOf(tr) + (e.key === "ArrowDown" ? 1 : -1)];
            if (cible) { cible.focus(); }
          }
        }));
        corps.appendChild(tr);
      });
    });
    table.appendChild(corps);
    cadre.appendChild(el("div", { classe: "b-tableau-cadre b-tableau-cadre--libre" }, [table]));
    if (options.piedTableau) { cadre.appendChild(options.piedTableau); }
    return cadre;
  }

  /* ---------------------------------------------------------------------
     3. Kanban (colonnes, glisser-déposer, création rapide)
     ------------------------------------------------------------------- */
  var glisse = null, clicIgnore = false;
  function colonneSous(x, y) {
    var n = doc.elementFromPoint(x, y);
    return n && n.closest ? n.closest("[data-colonne]") : null;
  }
  function finGlisse(e, annuler) {
    if (!glisse) { return; }
    var g = glisse;
    glisse = null;
    doc.removeEventListener("pointermove", surDeplacement);
    doc.removeEventListener("pointerup", surRelache);
    doc.removeEventListener("pointercancel", surAnnule);
    doc.documentElement.classList.remove("b-glisse-carte");
    Array.prototype.forEach.call(doc.querySelectorAll(".b-kcolonne--cible"), function (c) { c.classList.remove("b-kcolonne--cible"); });
    if (g.fantome && g.fantome.parentNode) { g.fantome.parentNode.removeChild(g.fantome); }
    if (g.carte) { g.carte.classList.remove("b-kcarte--source"); }
    if (!g.actif) { return; }
    clicIgnore = true;
    racine.setTimeout(function () { clicIgnore = false; }, 0);
    if (annuler) { return; }
    var col = colonneSous(e.clientX, e.clientY);
    if (col && col.getAttribute("data-colonne") !== g.depart) {
      protege("glisser-déposer", g.surDeplacer)(g.objet, col.getAttribute("data-colonne"));
    }
  }
  function surDeplacement(e) {
    if (!glisse) { return; }
    var dx = e.clientX - glisse.x, dy = e.clientY - glisse.y;
    if (!glisse.actif) {
      if (Math.abs(dx) + Math.abs(dy) < 6) { return; }
      glisse.actif = true;
      var r = glisse.carte.getBoundingClientRect();
      glisse.decalage = { x: glisse.x - r.left, y: glisse.y - r.top };
      var f = glisse.carte.cloneNode(true);
      f.removeAttribute("id");
      f.className += " b-kcarte--fantome";
      f.setAttribute("aria-hidden", "true");
      f.style.width = r.width + "px";
      doc.body.appendChild(f);
      glisse.fantome = f;
      glisse.carte.classList.add("b-kcarte--source");
      doc.documentElement.classList.add("b-glisse-carte");
    }
    glisse.fantome.style.transform = "translate(" + (e.clientX - glisse.decalage.x) + "px," + (e.clientY - glisse.decalage.y) + "px) rotate(1.5deg)";
    var col = colonneSous(e.clientX, e.clientY);
    Array.prototype.forEach.call(doc.querySelectorAll(".b-kcolonne--cible"), function (c) { if (c !== col) { c.classList.remove("b-kcolonne--cible"); } });
    if (col && col.getAttribute("data-colonne") !== glisse.depart) { col.classList.add("b-kcolonne--cible"); }
  }
  function surRelache(e) { finGlisse(e, false); }
  function surAnnule(e) { finGlisse(e, true); }

  /* options : { cle, colonnes:[{id, libelle, pastille}], elements, colonneDe(o), id(o), carte(o) -> noeud,
                 surDeplacer(o, colId), surOuvrir(o), creation:{champs:[{id, libelle, placeholder}], surCreer(colId, valeurs) -> erreur|null},
                 progression(elements) -> {alerte:n}, menu(o) -> [{libelle, action}] } */
  var creationOuverte = {};
  function kanban(options) {
    var cadre = el("div", { classe: "b-kanban", "data-b-kanban": options.cle });
    options.colonnes.forEach(function (c, ic) {
      var elements = options.elements.filter(function (o) { return options.colonneDe(o) === c.id; });
      var prog = options.progression ? options.progression(elements) : { alerte: 0 };
      var col = el("section", { classe: "b-kcolonne", "data-colonne": c.id, "aria-label": c.libelle + ", " + elements.length });
      var tete = el("header", { classe: "b-kcolonne__tete" }, [
        el("h2", { classe: "b-kcolonne__titre" }, [el("span", { classe: "b-point b-point--" + (c.pastille || "neutre"), "aria-hidden": "true" }), el("span", { texte: c.libelle })]),
        el("span", { classe: "b-kcolonne__compte b-chiffres", "data-compte": c.id, texte: String(elements.length) }),
        options.creation ? bouton("", { petit: true, discret: true, icone: "plus", aria: "Création rapide dans " + c.libelle, titre: "Création rapide", test: "creer-" + c.id, fn: function () { creationOuverte[options.cle] = creationOuverte[options.cle] === c.id ? null : c.id; Log.rendre(); } }) : null
      ]);
      col.appendChild(tete);
      var total = elements.length || 1;
      var barre = el("div", { classe: "b-kcolonne__progression", role: "img", "aria-label": prog.alerte ? prog.alerte + " en retard sur " + elements.length : "Aucun retard" }, [
        el("span", { classe: "b-kcolonne__part b-kcolonne__part--ok", style: { flex: String(elements.length - prog.alerte) } }),
        el("span", { classe: "b-kcolonne__part b-kcolonne__part--alerte", style: { flex: String(prog.alerte) } })
      ]);
      if (!elements.length) { barre.classList.add("b-kcolonne__progression--vide"); }
      col.appendChild(barre);
      var corps = el("div", { classe: "b-kcolonne__corps" });
      if (options.creation && creationOuverte[options.cle] === c.id) {
        corps.appendChild(formCreation(options, c));
      }
      elements.forEach(function (o) {
        var carte = options.carte(o);
        var id = options.id(o);
        carte.classList.add("b-kcarte");
        carte.setAttribute("tabindex", "0");
        carte.setAttribute("data-id", id);
        carte.setAttribute("data-focus", "kcarte-" + id);
        carte.setAttribute("aria-roledescription", "carte déplaçable");
        if (options.deplacable === false) { carte.removeAttribute("aria-roledescription"); }
        carte.addEventListener("pointerdown", function (e) {
          if (options.deplacable === false) { return; }
          if (e.button !== 0 || (e.target.closest && e.target.closest("button, a, input"))) { return; }
          e.preventDefault();
          glisse = { carte: carte, objet: o, depart: c.id, x: e.clientX, y: e.clientY, actif: false, surDeplacer: options.surDeplacer };
          doc.addEventListener("pointermove", surDeplacement);
          doc.addEventListener("pointerup", surRelache);
          doc.addEventListener("pointercancel", surAnnule);
        });
        carte.addEventListener("click", protege("carte", function (e) {
          if (clicIgnore || (e.target.closest && e.target.closest("button, a, input"))) { return; }
          options.surOuvrir(o);
        }));
        carte.addEventListener("keydown", protege("carte", function (e) {
          if (e.target !== carte) { return; }
          if (e.key === "Enter") { e.preventDefault(); options.surOuvrir(o); }
          else if (options.deplacable !== false && e.shiftKey && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
            e.preventDefault();
            var cible = options.colonnes[ic + (e.key === "ArrowRight" ? 1 : -1)];
            if (cible) { options.surDeplacer(o, cible.id); }
          } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            var l = Array.prototype.slice.call(corps.querySelectorAll(".b-kcarte"));
            var n = l[l.indexOf(carte) + (e.key === "ArrowDown" ? 1 : -1)];
            if (n) { n.focus(); }
          }
        }));
        corps.appendChild(carte);
      });
      if (!elements.length && !(options.creation && creationOuverte[options.cle] === c.id)) {
        corps.appendChild(el("p", { classe: "b-kcolonne__vide", texte: c.vide || "Rien ici. Glissez une carte pour la déplacer." }));
      }
      col.appendChild(corps);
      cadre.appendChild(col);
    });
    if (options.menu) {
      B.menuContextuel(cadre, function (e, cible) {
        var id = cible.getAttribute("data-id");
        var o = options.elements.filter(function (x) { return options.id(x) === id; })[0];
        return o ? options.menu(o) : null;
      }, ".b-kcarte");
    }
    return cadre;
  }
  function formCreation(options, c) {
    var champs = {}, erreur = el("p", { classe: "b-champ__erreur", role: "alert", hidden: true });
    var form = el("form", { classe: "b-kcreation", "data-b-creation": c.id, novalidate: true });
    options.creation.champs.forEach(function (ch, i) {
      var input = el("input", { classe: "b-saisie b-saisie--petite", type: "text", name: ch.id, placeholder: ch.placeholder || "", "aria-label": ch.libelle, autocomplete: "off", maxlength: "120", "data-focus": "creation-" + ch.id });
      champs[ch.id] = input;
      form.appendChild(input);
      if (i === 0) { racine.setTimeout(function () { input.focus(); }, 0); }
    });
    form.appendChild(erreur);
    form.appendChild(el("div", { classe: "b-kcreation__actions" }, [
      el("button", { classe: "b-bouton b-bouton--petit b-bouton--action", type: "submit", texte: "Ajouter", "data-test": "valider-creation" }),
      bouton("Annuler", { petit: true, discret: true, fn: function () { creationOuverte[options.cle] = null; Log.rendre(); } })
    ]));
    form.addEventListener("submit", protege("création rapide", function (e) {
      e.preventDefault();
      var v = {}, k;
      for (k in champs) { if (champs.hasOwnProperty(k)) { v[k] = champs[k].value; } }
      var message = options.creation.surCreer(c.id, v);
      if (message) { erreur.textContent = message; erreur.hidden = false; return; }
      creationOuverte[options.cle] = null;
    }));
    form.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); creationOuverte[options.cle] = null; Log.rendre(); } });
    return form;
  }

  /* ---------------------------------------------------------------------
     4. Formulaire : barre d'étapes, boutons intelligents, historique
     ------------------------------------------------------------------- */
  function barreEtapes(options) {
    var nav = el("div", { classe: "b-etapes", role: "group", "aria-label": options.aria || "Étapes" });
    var iActuelle = -1;
    options.etapes.forEach(function (e, i) { if (e.id === options.actuelle) { iActuelle = i; } });
    options.etapes.forEach(function (e, i) {
      nav.appendChild(el("button", {
        classe: "b-etapes__etape" + (i < iActuelle ? " b-etapes__etape--faite" : ""), type: "button",
        "aria-current": e.id === options.actuelle ? "step" : null, "data-etape": e.id, texte: e.libelle,
        disabled: options.lectureSeule ? true : null,
        on: { click: function () { if (e.id !== options.actuelle) { options.surChoisir(e.id); } } }
      }));
    });
    return nav;
  }
  function boutonsIntelligents(liste) {
    return el("div", { classe: "b-intelligents" }, liste.filter(Boolean).map(function (b) {
      var contenu = [
        b.icone ? el("span", { classe: "b-intelligent__picto", "aria-hidden": "true", html: picto(b.icone) }) : null,
        el("span", { classe: "b-intelligent__texte" }, [el("strong", { classe: "b-chiffres", texte: String(b.valeur) }), el("span", { texte: b.libelle })])
      ];
      if (b.href) { return el("a", { classe: "b-intelligent", href: b.href, "data-intelligent": b.id || null }, contenu); }
      return el("button", { classe: "b-intelligent", type: "button", "data-intelligent": b.id || null, on: { click: b.fn } }, contenu);
    }));
  }
  function historique(options) {
    var zone = el("section", { classe: "b-historique", "aria-label": "Historique et notes", id: "historique" });
    zone.appendChild(el("h2", { classe: "b-historique__titre", texte: "Historique" }));
    var saisie = el("textarea", { classe: "b-saisie b-historique__saisie", rows: "2", maxlength: "500", placeholder: "Ajouter une note (visible par l'équipe)…", "aria-label": "Ajouter une note", "data-focus": "note-historique" });
    var envoyer = bouton("Ajouter la note", { petit: true, action: true, test: "ajouter-note", fn: function () {
      var t = saisie.value.replace(/^\s+|\s+$/g, "");
      if (!t) { saisie.focus(); return; }
      options.surAjouter(t);
    } });
    saisie.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); envoyer.click(); } });
    zone.appendChild(el("div", { classe: "b-historique__ecrire" }, [saisie, envoyer]));
    var l = el("ol", { classe: "b-historique__liste", "data-b-historique": String((options.lignes || []).length) });
    (options.lignes || []).forEach(function (h) {
      l.appendChild(el("li", { classe: "b-historique__ligne" }, [
        avatar(h.auteur, true),
        el("div", {}, [
          el("p", { classe: "b-historique__meta" }, [el("strong", { texte: h.auteur || "Vous" }), el("span", { texte: " · " + Log.quand(h.t) })]),
          el("p", { classe: "b-historique__texte", texte: h.texte })
        ])
      ]));
    });
    zone.appendChild(l);
    return zone;
  }
  /* Teinte d'avatar : une des 8 nuances douces, stable pour un même nom (décor, jamais un état ni une action). */
  function teinte(nom) {
    var h = 0, t = String(nom || "?");
    for (var i = 0; i < t.length; i++) { h = (h * 31 + t.charCodeAt(i)) % 997; }
    return 1 + (h % 8);
  }
  function avatar(nom, petit) {
    return el("span", { classe: "b-avatar" + (petit ? " b-avatar--petit" : ""), "data-t": String(teinte(nom)), "aria-hidden": "true", texte: initiales(nom) });
  }
  function initiales(nom) {
    return String(nom || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(function (m) { return m.charAt(0).toUpperCase(); }).join("");
  }
  function pager(options) {
    var i = options.index, n = options.total;
    return el("div", { classe: "b-pager", role: "group", "aria-label": "Fiche précédente ou suivante" }, [
      el("span", { classe: "b-pager__texte b-chiffres", texte: (i + 1) + " / " + n }),
      bouton("", { petit: true, icone: "gauche", aria: "Fiche précédente", desactive: n < 2, test: "precedent", fn: function () { options.aller((i - 1 + n) % n); } }),
      bouton("", { petit: true, icone: "fleche", aria: "Fiche suivante", desactive: n < 2, test: "suivant", fn: function () { options.aller((i + 1) % n); } })
    ]);
  }

  /* ---------------------------------------------------------------------
     5. Graphique en barres (SVG maison)
     ------------------------------------------------------------------- */
  var SVGNS = "http://www.w3.org/2000/svg";
  function svg(nom, attrs) {
    var n = doc.createElementNS(SVGNS, nom), k;
    for (k in attrs) { if (attrs.hasOwnProperty(k)) { n.setAttribute(k, attrs[k]); } }
    return n;
  }
  /* options : { donnees:[{libelle, valeur, titre}], format(v), surClic(d), legende } */
  function graphiqueBarres(options) {
    var d = options.donnees, largeur = 900, hauteur = 300, marge = { h: 16, b: 34, g: 48, d: 12 };
    var max = Math.max(1, d.reduce(function (m, x) { return Math.max(m, x.valeur); }, 0));
    var pas = Math.pow(10, Math.floor(Math.log(max) / Math.LN10));
    var haut = Math.ceil(max / pas) * pas;
    if (haut / pas <= 2) { pas = pas / 2; }
    if (options.pasEntier && pas < 1) { pas = 1; haut = Math.max(haut, 1); }
    var zoneL = largeur - marge.g - marge.d, zoneH = hauteur - marge.h - marge.b;
    var s = svg("svg", { viewBox: "0 0 " + largeur + " " + hauteur, classe: "", role: "group", "aria-label": options.legende || "Graphique", "data-b-graphique": String(d.length) });
    s.setAttribute("class", "b-graphique__svg");
    var v;
    for (v = 0; v <= haut + 1e-9; v += pas) {
      var y = marge.h + zoneH - (v / haut) * zoneH;
      s.appendChild(svg("line", { x1: marge.g, x2: largeur - marge.d, y1: y, y2: y, "class": "b-graphique__grille" }));
      var t = svg("text", { x: marge.g - 8, y: y + 4, "text-anchor": "end", "class": "b-graphique__axe" });
      t.textContent = options.formatAxe ? options.formatAxe(v) : String(Math.round(v));
      s.appendChild(t);
    }
    var bande = zoneL / Math.max(1, d.length), lb = Math.max(6, Math.min(44, bande * 0.62));
    d.forEach(function (x, i) {
      var hBarre = (x.valeur / haut) * zoneH;
      var cx = marge.g + bande * i + bande / 2;
      var g = svg("g", { "class": "b-graphique__barre", tabindex: "0", role: "button", "data-index": String(i), "aria-label": x.titre || (x.libelle + " : " + x.valeur) });
      var titre = svg("title", {}); titre.textContent = x.titre || (x.libelle + " : " + x.valeur); g.appendChild(titre);
      g.appendChild(svg("rect", { x: cx - bande / 2, y: marge.h, width: bande, height: zoneH, "class": "b-graphique__zone" }));
      g.appendChild(svg("rect", { x: cx - lb / 2, y: marge.h + zoneH - Math.max(x.actuel ? 3 : 0, hBarre), width: lb, height: Math.max(x.actuel ? 3 : 0, hBarre), rx: 4, "class": "b-graphique__rect" + (x.actuel ? " b-graphique__rect--actuel" : "") }));
      if (x.valeur || x.actuel) {
        var val = svg("text", { x: cx, y: marge.h + zoneH - Math.max(x.actuel ? 3 : 0, hBarre) - 6, "text-anchor": "middle", "class": "b-graphique__valeur" });
        val.textContent = options.format ? options.format(x.valeur) : String(x.valeur);
        g.appendChild(val);
      }
      var lab = svg("text", { x: cx, y: hauteur - 12, "text-anchor": "middle", "class": "b-graphique__axe" });
      lab.textContent = x.libelle;
      g.appendChild(lab);
      if (options.surClic) {
        g.addEventListener("click", protege("graphique", function () { options.surClic(x); }));
        g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); options.surClic(x); } });
      }
      s.appendChild(g);
    });
    return el("div", { classe: "b-carte b-graphique" }, [s]);
  }

  /* Courbe lissée avec période précédente en pointillés : survol ou focus d'un point = bulle d'information. */
  function courbe(options) {
    var d = options.donnees, W = 900, H = 320, m = { h: 24, b: 36, g: 60, d: 20 }, i;
    var max = Math.max(1, d.reduce(function (t, x) { return Math.max(t, x.valeur, x.precedent || 0); }, 0));
    var pas = Math.pow(10, Math.floor(Math.log(max) / Math.LN10)), haut = Math.ceil(max / pas) * pas;
    if (haut / pas <= 2) { pas = pas / 2; }
    var zl = W - m.g - m.d, zh = H - m.h - m.b;
    function X(k) { return m.g + (d.length < 2 ? zl / 2 : k * zl / (d.length - 1)); }
    function Y(v) { return m.h + zh - (v / haut) * zh; }
    function chemin(vals) {
      return vals.map(function (v, k) {
        if (!k) { return "M" + X(0).toFixed(1) + " " + Y(v).toFixed(1); }
        var cx = (X(k - 1) + X(k)) / 2;
        return "C" + cx.toFixed(1) + " " + Y(vals[k - 1]).toFixed(1) + " " + cx.toFixed(1) + " " + Y(v).toFixed(1) + " " + X(k).toFixed(1) + " " + Y(v).toFixed(1);
      }).join(" ");
    }
    var s = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "group", "aria-label": options.legende || "Courbe", "data-b-courbe": String(d.length) });
    s.setAttribute("class", "b-courbe__svg");
    var v, t;
    for (v = 0; v <= haut + 1e-9; v += pas) {
      s.appendChild(svg("line", { x1: m.g, x2: W - m.d, y1: Y(v), y2: Y(v), "class": "b-graphique__grille" }));
      t = svg("text", { x: m.g - 10, y: Y(v) + 4, "text-anchor": "end", "class": "b-graphique__axe" });
      t.textContent = options.formatAxe ? options.formatAxe(v) : String(Math.round(v));
      s.appendChild(t);
    }
    var defs = svg("defs", {}), grad = svg("linearGradient", { id: "b-courbe-grad", x1: "0", y1: "0", x2: "0", y2: "1" });
    grad.appendChild(svg("stop", { offset: "0", "stop-color": "currentColor", "stop-opacity": ".30" })); grad.appendChild(svg("stop", { offset: "1", "stop-color": "currentColor", "stop-opacity": "0" }));
    defs.appendChild(grad); s.appendChild(defs);
    var vals = d.map(function (x) { return x.valeur; });
    if (d.length > 1) {
      s.appendChild(svg("path", { d: chemin(vals) + " L" + X(d.length - 1).toFixed(1) + " " + Y(0).toFixed(1) + " L" + X(0).toFixed(1) + " " + Y(0).toFixed(1) + "Z", "class": "b-courbe__aire", fill: "url(#b-courbe-grad)" }));
      if (d.every(function (x) { return x.precedent != null; })) { s.appendChild(svg("path", { d: chemin(d.map(function (x) { return x.precedent; })), "class": "b-courbe__avant", fill: "none" })); }
      s.appendChild(svg("path", { d: chemin(vals), "class": "b-courbe__ligne", fill: "none" }));
    }
    var saut = Math.max(1, Math.ceil(d.length / 8)), bande = d.length < 2 ? zl : zl / (d.length - 1);
    d.forEach(function (x, k) {
      var g = svg("g", { "class": "b-courbe__pt" + (x.actuel ? " b-courbe__pt--actuel" : ""), tabindex: "0", role: "img", "data-index": String(k), "aria-label": x.titre || (x.libelle + " : " + x.valeur) });
      g.appendChild(svg("rect", { x: X(k) - bande / 2, y: m.h, width: bande, height: zh, "class": "b-graphique__zone" }));
      g.appendChild(svg("line", { x1: X(k), x2: X(k), y1: m.h, y2: m.h + zh, "class": "b-courbe__repere" }));
      g.appendChild(svg("circle", { cx: X(k), cy: Y(x.valeur), r: x.actuel ? 5.5 : 3.5, "class": "b-courbe__point" }));
      var ligne1 = x.libelle, ligne2 = options.format ? options.format(x.valeur) : String(x.valeur), ligne3 = x.precedent != null ? "avant : " + (options.format ? options.format(x.precedent) : String(x.precedent)) : "";
      var bw = 132, bh = ligne3 ? 62 : 46, bx = Math.max(m.g, Math.min(W - m.d - bw, X(k) - bw / 2)), by = Math.max(2, Y(x.valeur) - bh - 12);
      var info = svg("g", { "class": "b-courbe__info", "aria-hidden": "true" });
      info.appendChild(svg("rect", { x: bx, y: by, width: bw, height: bh, rx: 8, "class": "b-courbe__bulle" }));
      [ligne1, ligne2, ligne3].forEach(function (tx, n) { if (!tx) { return; } var tt = svg("text", { x: bx + 10, y: by + 18 + n * 16, "class": n === 1 ? "b-courbe__bulle-valeur" : "b-courbe__bulle-texte" }); tt.textContent = tx; info.appendChild(tt); });
      g.appendChild(info);
      if (k % saut === 0 || k === d.length - 1) { var lab = svg("text", { x: X(k), y: H - 12, "text-anchor": "middle", "class": "b-graphique__axe" }); lab.textContent = x.libelle; g.appendChild(lab); }
      s.appendChild(g);
    });
    return el("div", { classe: "b-carte b-graphique b-courbe" }, [s]);
  }

  /* ---------------------------------------------------------------------
     6. Modale (import CSV…)
     ------------------------------------------------------------------- */
  function modale(options) {
    var retour = doc.activeElement;
    var voile = el("div", { classe: "b-voile" });
    var idT = "b-modale-titre-" + Math.floor(Math.random() * 1e6);
    var corps = el("div", { classe: "b-fenetre-modale__corps" });
    var actions = el("div", { classe: "b-modale__actions" });
    var boite = el("div", { classe: "b-fenetre-modale", role: "dialog", "aria-modal": "true", "aria-labelledby": idT, "data-b-modale": "", "data-b-fenetre": options.id || "" }, [
      el("div", { classe: "b-fenetre-modale__tete" }, [el("h2", { classe: "b-modale__titre", id: idT, texte: options.titre }), bouton("", { petit: true, discret: true, icone: "croix", aria: "Fermer", fn: function () { fermer(); } })]),
      corps, actions
    ]);
    function fermer() {
      if (voile.parentNode) { voile.parentNode.removeChild(voile); }
      if (boite.parentNode) { boite.parentNode.removeChild(boite); }
      if (retour && retour.focus && doc.contains(retour)) { retour.focus(); }
      if (options.surFermer) { options.surFermer(); }
    }
    voile.addEventListener("mousedown", fermer);
    boite.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); fermer(); return; }
      if (e.key !== "Tab") { return; }
      var f = Array.prototype.slice.call(boite.querySelectorAll("button:not([disabled]), input:not([disabled]), textarea, select, a[href]"));
      if (!f.length) { return; }
      if (e.shiftKey && doc.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && doc.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    doc.body.appendChild(voile);
    doc.body.appendChild(boite);
    return { boite: boite, corps: corps, actions: actions, fermer: fermer };
  }

  /* ---------------------------------------------------------------------
     Bandeau d'indicateurs qui filtrent (lot 2, inspiré des tuiles d'Odoo Achats)
     Chaque tuile applique les filtres rapides de la liste ; le chiffre est calculé avec ces mêmes filtres
     sur toutes les données (donc toujours égal au nombre de lignes obtenu en cliquant).
     options : { libelle, def, donnees, ctx, etat, surChange(etat), tuiles:[{id, libelle, filtres:[ids], aide(n)->texte, ton, valeur(n)->texte}] }
     ------------------------------------------------------------------- */
  var FLECHES = {
    hausse: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 10V2M2.5 5.5 6 2l3.5 3.5"/></svg>',
    baisse: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2v8M2.5 6.5 6 10l3.5-3.5"/></svg>',
    stable: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6h8"/></svg>'
  };
  /* Évolution par rapport à une période précédente : { pct (nombre ou null), libelle } */
  function tendance(o) {
    var pct = o.pct == null || isNaN(o.pct) ? null : o.pct;
    if (pct == null) { return null; }
    var sens = pct == null || pct === 0 ? "stable" : pct > 0 ? "hausse" : "baisse";
    var valeur = pct == null ? "—" : (pct > 0 ? "+" : pct < 0 ? "−" : "") + String(Math.abs(pct)).replace(".", ",") + " %";
    var dit = pct == null ? "évolution non calculable " + o.libelle : (sens === "hausse" ? "en hausse de " : sens === "baisse" ? "en baisse de " : "stable : ") + String(Math.abs(pct)).replace(".", ",") + " % " + o.libelle;
    return el("span", { classe: "b-tendance b-tendance--" + sens, "data-b-tendance": sens, title: dit }, [
      el("span", { classe: "b-tendance__fleche", html: FLECHES[sens] }),
      el("span", { classe: "b-tendance__valeur b-chiffres", texte: valeur }),
      el("span", { classe: "b-tendance__ref", texte: o.libelle })
    ]);
  }
  function memesFiltres(a, b, connus) {
    var i;
    a = a.filter(function (x) { return !connus || connus.indexOf(x) >= 0; });
    if (a.length !== b.length) { return false; }
    for (i = 0; i < a.length; i++) { if (b.indexOf(a[i]) < 0) { return false; } }
    return true;
  }
  /* Petite célébration pour un premier succès (inspirée du « rainbow man » d'Odoo) : anneau orange et coche, quelques secondes, jamais bloquante. */
  var celebrationEnCours = null;
  function celebrer(titre, texte) {
    if (celebrationEnCours && celebrationEnCours.parentNode) { celebrationEnCours.parentNode.removeChild(celebrationEnCours); }
    var c = el("div", { classe: "b-celebre", role: "status", "data-b-celebre": "" }, [
      el("div", { classe: "b-celebre__rond", "aria-hidden": "true", html: '<svg viewBox="0 0 24 24"><path d="M5.5 12.5l4.2 4.2L18.5 8"/></svg>' }),
      el("p", { classe: "b-celebre__titre", texte: titre }),
      texte ? el("p", { classe: "b-celebre__texte", texte: texte }) : null
    ]);
    function fermer() { if (c.parentNode) { c.parentNode.removeChild(c); } if (celebrationEnCours === c) { celebrationEnCours = null; } }
    doc.body.appendChild(c);
    celebrationEnCours = c;
    setTimeout(fermer, 3200);
    c.fermer = fermer;
    return c;
  }
  var bandeauFocus = null;   /* tuile à re-focaliser après le rendu qui suit un clic (clavier, lecteur d'écran) */
  function bandeau(options) {
    var etat = options.etat || L.etatVide();
    var conteneur = el("div", { classe: "b-bandeau", role: "group", "aria-label": options.libelle || "Indicateurs" });
    var connus = options.def.filtres.map(function (f) { return f.id; });
    var rendreFocus = bandeauFocus;
    bandeauFocus = null;
    options.tuiles.forEach(function (t) {
      var n = L.filtrer(options.donnees, options.def, { facettes: etat.facettes || [], filtres: t.filtres, groupe: null }, options.ctx || {}).length;
      var actif = memesFiltres(etat.filtres, t.filtres, connus);
      var ton = typeof t.ton === "function" ? t.ton(n) : t.ton;
      var b = el("button", { type: "button", classe: "b-bandeau__tuile" + (actif ? " b-bandeau__tuile--actif" : "") + (ton ? " b-bandeau__tuile--" + ton : ""), "aria-pressed": actif ? "true" : "false", "data-b-tuile": t.id, "data-b-valeur": String(n) }, [
        el("span", { classe: "b-bandeau__libelle", texte: t.libelle }),
        el("strong", { classe: "b-bandeau__valeur b-chiffres", texte: t.valeur ? t.valeur(n) : String(n) }),
        t.aide ? el("span", { classe: "b-bandeau__aide", texte: t.aide(n) }) : null
      ]);
      if (rendreFocus === t.id) { setTimeout(function () { if (doc.contains(b)) { b.focus(); } }, 0); }
      b.addEventListener("click", protege("indicateur", function () {
        bandeauFocus = t.id;
        var e = L.copierEtat(etat);
        e.filtres = actif ? [] : t.filtres.slice();
        options.surChange(e);
      }));
      conteneur.appendChild(b);
    });
    return conteneur;
  }

  racine.PelyoVues = {
    panneauControle: panneauControle, fermerPanneaux: fermerPanneaux,
    liste: liste, selection: function (cle) { return idsSelection(cle); }, viderSelection: function (cle) { selections[cle] = {}; },
    selectionner: function (cle, ids) { var s = selection(cle); ids.forEach(function (i) { s[i] = true; }); },
    kanban: kanban, barreEtapes: barreEtapes, boutonsIntelligents: boutonsIntelligents, historique: historique,
    pager: pager, graphiqueBarres: graphiqueBarres, courbe: courbe, modale: modale, initiales: initiales, avatar: avatar, teinte: teinte, bandeau: bandeau, tendance: tendance, celebrer: celebrer
  };
}(window));
