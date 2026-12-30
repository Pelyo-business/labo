/* =============================================================================
   PELYO BUREAU — bus d'événements navigateur + magasin de données partagé
   (étape D/F, 8 déc. 2026). ES5 strict, aucune dépendance.
   Expose window.PelyoBus.
   - Bus : on(type, fn) -> désabonnement ; emettre(type, detail). « * » reçoit tout.
     Un écouteur qui plante n'empêche pas les autres (erreur signalée, pas d'écran blanc).
   - Magasin : collections (commandes, clients, stock…) gardées en mémoire et
     persistées dans localStorage sous « pelyo:bureau:<collection> ». Chaque
     écriture émet « <collection>.cree / .modifie / .supprime » et « magasin.change » ;
     un changement de statut de commande émet aussi « commande.statut ».
     Les objets qui ont un « historique » reçoivent une ligne lisible à chaque changement.
   - Défaire : les 20 dernières écritures peuvent être annulées (toast « Annuler »).
   - Onglets : une écriture dans un autre onglet arrive par l'événement « storage ».
   - Stockage indisponible ou plein : on continue en mémoire et on le signale.
   Dans Node (tests), PelyoBus.creer({ stockage }) donne une instance isolée.
   ========================================================================== */
(function (racine) {
  "use strict";

  var PREFIXE = "pelyo:bureau:";

  function memoire() {
    var d = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; },
      setItem: function (k, v) { d[k] = String(v); },
      removeItem: function (k) { delete d[k]; },
      key: function (i) { return Object.keys(d)[i] || null; },
      get length() { return Object.keys(d).length; } // garde-es5: toléré (accesseur ES5)
    };
  }
  function copie(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }

  function creer(options) {
    options = options || {};
    var stockage = options.stockage || null;
    var stockageOk = true;
    if (!stockage) {
      try { stockage = racine.localStorage; stockage.setItem(PREFIXE + "test", "1"); stockage.removeItem(PREFIXE + "test"); }
      catch (e) { stockage = memoire(); stockageOk = false; }
    }
    var signaler = options.signaler || function (e, origine) {
      if (racine.PelyoBureau && racine.PelyoBureau.signalerErreur) { racine.PelyoBureau.signalerErreur(e, origine); }
      else if (racine.console) { racine.console.error("[Pelyo bus]", origine, e); }
    };
    var ecouteurs = {}, journal = [], pile = [], cache = {}, nbEvenements = 0;

    /* --- Bus --------------------------------------------------------- */
    function on(type, fn) {
      if (!ecouteurs[type]) { ecouteurs[type] = []; }
      ecouteurs[type].push(fn);
      return function () {
        var l = ecouteurs[type] || [], i = l.indexOf(fn);
        if (i >= 0) { l.splice(i, 1); }
      };
    }
    function emettre(type, detail) {
      nbEvenements++;
      journal.push({ t: Date.now(), type: type });
      if (journal.length > 60) { journal.shift(); }
      var liste = (ecouteurs[type] || []).concat(ecouteurs["*"] || []);
      liste.forEach(function (fn) {
        try { fn(detail, type); } catch (e) { signaler(e, "écouteur " + type); }
      });
    }

    /* --- Stockage ---------------------------------------------------- */
    function ecrireBrut(cle, valeur) {
      try { stockage.setItem(PREFIXE + cle, JSON.stringify(valeur)); return true; }
      catch (e) {
        if (stockageOk) { stockageOk = false; emettre("magasin.erreur", { cle: cle, message: "Stockage plein ou refusé : les changements restent en mémoire jusqu'à la fermeture." }); }
        return false;
      }
    }
    function lireBrut(cle, defaut) {
      var v = null;
      try { v = stockage.getItem(PREFIXE + cle); } catch (e) { v = null; }
      if (v == null) { return defaut; }
      try { return JSON.parse(v); } catch (e2) { return defaut; }
    }

    /* --- Collections ------------------------------------------------- */
    function charger(col) {
      if (!cache[col]) {
        var l = lireBrut(col, []);
        cache[col] = Array.isArray(l) ? l : [];
      }
      return cache[col];
    }
    function indice(col, id) {
      var l = charger(col), i;
      for (i = 0; i < l.length; i++) { if (l[i].id === id) { return i; } }
      return -1;
    }
    function tous(col) { return charger(col).map(copie); }
    function obtenir(col, id) { var i = indice(col, id); return i >= 0 ? copie(charger(col)[i]) : null; }
    function persister(col) { ecrireBrut(col, charger(col)); }
    function empiler(op) { pile.push(op); if (pile.length > 20) { pile.shift(); } }
    function ligneHistorique(texte, auteur) { return { t: Date.now(), texte: texte, auteur: auteur || "Vous" }; }

    function ajouter(col, obj, options) {
      options = options || {};
      var o = copie(obj);
      if (o.historique && options.texte !== false) { o.historique.unshift(ligneHistorique(options.texte || "Créée", options.auteur)); }
      charger(col).push(o);
      persister(col);
      if (!options.sansDefaire) { empiler({ col: col, id: o.id, avant: null }); }
      emettre(col + ".cree", { col: col, id: o.id, objet: copie(o) });
      emettre("magasin.change", { col: col, id: o.id, type: "cree" });
      return copie(o);
    }
    /* libelles : { champ: "Libellé lisible" } pour l'historique ; formats : { champ: fn(valeur) } */
    function modifier(col, id, champs, options) {
      options = options || {};
      var i = indice(col, id);
      if (i < 0) { return null; }
      var o = charger(col)[i], avant = copie(o), change = [], k;
      for (k in champs) {
        if (!champs.hasOwnProperty(k)) { continue; }
        if (JSON.stringify(o[k]) !== JSON.stringify(champs[k])) { change.push(k); o[k] = copie(champs[k]); }
      }
      if (!change.length) { return copie(o); }
      if (o.historique && !options.silencieux) {
        var libelles = options.libelles || {}, formats = options.formats || {};
        var morceaux = change.filter(function (c) { return libelles[c]; }).map(function (c) {
          var f = formats[c] || function (v) { return v == null || v === "" ? "vide" : String(v); };
          return libelles[c] + " : " + f(avant[c]) + " → " + f(o[c]);
        });
        if (options.texte || morceaux.length) { o.historique.unshift(ligneHistorique(options.texte || morceaux.join(" · "), options.auteur)); }
      }
      persister(col);
      if (!options.sansDefaire) { empiler({ col: col, id: id, avant: avant }); }
      var detail = { col: col, id: id, champs: change, avant: avant, apres: copie(o) };
      emettre(col + ".modifie", detail);
      if (col === "commandes" && change.indexOf("statut") >= 0) {
        emettre("commande.statut", { id: id, de: avant.statut, vers: o.statut, objet: copie(o) });
      }
      emettre("magasin.change", { col: col, id: id, type: "modifie", champs: change });
      return copie(o);
    }
    function supprimer(col, id, options) {
      options = options || {};
      var i = indice(col, id);
      if (i < 0) { return false; }
      var avant = copie(charger(col)[i]);
      charger(col).splice(i, 1);
      persister(col);
      if (!options.sansDefaire) { empiler({ col: col, id: id, avant: avant, supprime: true }); }
      emettre(col + ".supprime", { col: col, id: id, avant: avant });
      emettre("magasin.change", { col: col, id: id, type: "supprime" });
      return true;
    }
    function historiser(col, id, texte, auteur) {
      var i = indice(col, id);
      if (i < 0 || !texte) { return null; }
      var o = charger(col)[i];
      if (!o.historique) { o.historique = []; }
      o.historique.unshift(ligneHistorique(texte, auteur));
      persister(col);
      emettre(col + ".modifie", { col: col, id: id, champs: ["historique"], apres: copie(o) });
      emettre("magasin.change", { col: col, id: id, type: "modifie", champs: ["historique"] });
      return copie(o);
    }
    function remplacer(col, liste, options) {
      cache[col] = copie(liste || []);
      persister(col);
      if (!(options && options.silencieux)) { emettre("magasin.change", { col: col, type: "remplace" }); }
    }
    /* Défaire la dernière écriture (ou les n dernières d'un lot). */
    function defaire(n) {
      n = n || 1;
      var faits = 0;
      while (n-- > 0 && pile.length) {
        var op = pile.pop(), i = indice(op.col, op.id);
        if (op.avant === null) {
          if (i >= 0) { charger(op.col).splice(i, 1); }
        } else if (op.supprime || i < 0) {
          charger(op.col).push(copie(op.avant));
        } else {
          var de = charger(op.col)[i].statut;
          charger(op.col)[i] = copie(op.avant);
          if (op.col === "commandes" && de !== op.avant.statut) {
            emettre("commande.statut", { id: op.id, de: de, vers: op.avant.statut, objet: copie(op.avant), defait: true });
          }
        }
        persister(op.col);
        emettre("magasin.change", { col: op.col, id: op.id, type: "defait" });
        faits++;
      }
      return faits;
    }

    /* --- Préférences -------------------------------------------------- */
    var prefs = {
      lire: function (cle, defaut) { var v = lireBrut("pref:" + cle, null); return v == null ? defaut : v; },
      ecrire: function (cle, valeur) {
        ecrireBrut("pref:" + cle, valeur);
        emettre("pref.change", { cle: cle, valeur: valeur });
        return valeur;
      }
    };

    /* --- Divers ------------------------------------------------------ */
    function cles() {
      var r = [], i, k;
      try {
        for (i = 0; i < stockage.length; i++) { k = stockage.key(i); if (k && k.indexOf(PREFIXE) === 0) { r.push(k); } }
      } catch (e) { /* stockage illisible */ }
      return r;
    }
    function taille() {
      return cles().reduce(function (t, k) { try { return t + k.length + (stockage.getItem(k) || "").length; } catch (e) { return t; } }, 0);
    }
    function vider() {
      cles().forEach(function (k) { try { stockage.removeItem(k); } catch (e) { /* rien */ } });
      cache = {}; pile = [];
      emettre("magasin.change", { type: "vide" });
    }
    /* Un autre onglet a écrit : on relit et on prévient. */
    function surStockage(e) {
      if (!e || !e.key || e.key.indexOf(PREFIXE) !== 0) { return; }
      var nom = e.key.slice(PREFIXE.length);
      if (nom.indexOf("pref:") === 0) { emettre("pref.change", { cle: nom.slice(5), valeur: lireBrut(nom, null), distant: true }); return; }
      delete cache[nom];
      emettre("magasin.change", { col: nom, type: "distant", distant: true });
    }

    return {
      PREFIXE: PREFIXE,
      on: on, emettre: emettre,
      tous: tous, obtenir: obtenir, ajouter: ajouter, modifier: modifier, supprimer: supprimer,
      historiser: historiser, remplacer: remplacer, defaire: defaire,
      peutDefaire: function () { return pile.length > 0; },
      meta: { lire: function (c, d) { return lireBrut("meta:" + c, d); }, ecrire: function (c, v) { return ecrireBrut("meta:" + c, v); } },
      prefs: prefs, cles: cles, taille: taille, vider: vider, surStockage: surStockage,
      journal: function () { return journal.slice(); },
      nbEvenements: function () { return nbEvenements; },
      stockageOk: function () { return stockageOk; },
      nbEcouteurs: function (type) { return (ecouteurs[type] || []).length; }
    };
  }

  var bus = creer();
  bus.creer = creer;
  bus.memoire = memoire;
  if (racine.addEventListener) { racine.addEventListener("storage", function (e) { bus.surStockage(e); }); }
  racine.PelyoBus = bus;
  if (typeof module !== "undefined" && module.exports) { module.exports = bus; }
}(typeof window !== "undefined" ? window : this));
