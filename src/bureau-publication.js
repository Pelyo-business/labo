/* =============================================================================
   PELYO BUREAU — publier le planning aux employés (17 déc. 2026).
   ES5 strict. Le patron publie : chaque employé reçoit un lien PRIVÉ vers « Mon planning » (planning.html) qui n'affiche que ses
   horaires. Ce module garde la clé de publication de l'espace et les liens (jetons) sur l'appareil du patron, calcule ce qui a changé
   depuis la dernière publication, parle à la fonction serveur « planning-employe », et dessine : la fenêtre « Publier », la page
   « Employés et liens » (copier le lien, QR code, WhatsApp, régénérer, couper, qui a vu et qui a bien reçu).
   Sécurité : le jeton n'est rendu qu'une fois par le serveur (qui n'en garde que l'empreinte) ; la clé de publication ne sert qu'à
   publier ; tout passe en HTTPS et sans cookie. Tant que le logiciel n'a pas de vraie connexion, la clé tient lieu de mot de passe.
   Expose window.PelyoPublication.
   ========================================================================== */
(function (racine) {
  "use strict";
  var doc = racine.document;
  var B = racine.PelyoBureau, bus = racine.PelyoBus, D = racine.PelyoBureauDonnees, S = racine.PelyoBureauService;
  var Log = racine.PelyoLogiciel, V = racine.PelyoVues, A = racine.PelyoApps;
  var el = Log.el, bouton = Log.bouton;
  var ROLES_PLANNING = ["livreur", "cuisine", "caisse", "gerant"];
  var JOURS = ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."], MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

  /* ---------------------------------------------------------------------
     1. Ce qui se publie : les horaires des semaines publiées, par salarié
     ------------------------------------------------------------------- */
  function aujourdhui() { return D.jour(); }
  function dateDe(jour) { var p = jour.split("-"); return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12); }
  function jourCourt(jour) { var d = dateDe(jour); return JOURS[(d.getDay() + 6) % 7] + " " + d.getDate() + " " + MOIS[d.getMonth()]; }
  function salaries() { return bus.tous("equipe").filter(function (m) { return m.actif !== false && ROLES_PLANNING.indexOf(m.role) >= 0; }); }
  function prenom(m) { return String(m.nom || "").replace(/^\s+|\s+$/g, "").split(/\s+/)[0] || "Employé"; }
  function lundisPublies() { var p = bus.meta.lire("service:publication", {}) || {}, r = [], k; for (k in p) { if (p.hasOwnProperty(k) && p[k]) { r.push(k); } } return r; }
  function marquerSemaine(lundi, oui) { var p = bus.meta.lire("service:publication", {}) || {}; p[lundi] = !!oui; bus.meta.ecrire("service:publication", p); }
  function poste(m) { var r = S.role(m.role); return r ? r.libelle : ""; }
  /* Les créneaux à venir d'un salarié dans les semaines données, sous la forme envoyée au serveur. */
  function creneauxDe(m, lundis) {
    var auj = aujourdhui();
    return bus.tous("planning").filter(function (c) { return c.membre === m.id && c.jour >= auj && lundis.indexOf(S.lundi(dateDe(c.jour), 0)) >= 0; })
      .map(function (c) { return { jour: c.jour, debut: c.debut, fin: c.fin, poste: poste(m), note: "" }; })
      .sort(function (a, b) { return a.jour === b.jour ? (a.debut < b.debut ? -1 : 1) : (a.jour < b.jour ? -1 : 1); });
  }
  function publieAvant(m) {
    var auj = aujourdhui(), tout = bus.meta.lire("planning:publie", {}) || {};
    return (tout[m.id] || null) && tout[m.id].filter(function (c) { return c.jour >= auj; });
  }
  /* Les éléments de a qui ne sont pas dans b, en comptant les doublons (deux horaires identiques le même jour). */
  function retirer(a, b) { var reste = b.slice(); return a.filter(function (x) { var i = reste.indexOf(x); if (i >= 0) { reste.splice(i, 1); return false; } return true; }); }
  /* Différences, écrites pour l'employé : « Dim. 20 déc. : 12:00–20:00 → 18:00–23:00 ». */
  function diff(avant, apres) {
    var jours = [], out = [];
    function inclure(l) { l.forEach(function (c) { if (jours.indexOf(c.jour) < 0) { jours.push(c.jour); } }); }
    inclure(avant); inclure(apres); jours.sort();
    jours.forEach(function (j) {
      var a = avant.filter(function (c) { return c.jour === j; }).map(function (c) { return c.debut + "–" + c.fin; }),
          b = apres.filter(function (c) { return c.jour === j; }).map(function (c) { return c.debut + "–" + c.fin; });
      var enMoins = retirer(a, b), enPlus = retirer(b, a);
      if (enMoins.length === 1 && enPlus.length === 1) { out.push(jourCourt(j) + " : " + enMoins[0] + " → " + enPlus[0]); return; }
      enPlus.forEach(function (x) { out.push(jourCourt(j) + " : ajouté " + x); });
      enMoins.forEach(function (x) { out.push(jourCourt(j) + " : supprimé " + x); });
    });
    return out;
  }
  /* Un plan de publication : pour chaque salarié, ses horaires, ce qui change, et s'il a un lien. */
  function plan(inclure) {
    var lundis = lundisPublies(); if (inclure && lundis.indexOf(inclure) < 0) { lundis.push(inclure); }
    var liens = bus.meta.lire("planning:liens", {}) || {};
    return salaries().map(function (m) {
      var apres = creneauxDe(m, lundis), avant = publieAvant(m), jamais = !avant;
      var ch = jamais ? (apres.length ? ["Votre premier planning est disponible"] : []) : diff(avant, apres);
      return { m: m, apres: apres, jamais: jamais, changements: ch, aLien: !!liens[m.id], aChange: ch.length > 0 };
    });
  }
  /* Nombre de salariés dont les horaires ont changé depuis la dernière publication (semaines déjà publiées). */
  function nonPubliees() { if (!lundisPublies().length) { return 0; } return plan().filter(function (p) { return !p.jamais && p.aChange; }).length; }

  /* ---------------------------------------------------------------------
     2. Les échanges avec le serveur (remplaçables dans les tests)
     ------------------------------------------------------------------- */
  var API = { appeler: null };
  function adresseApi() { return ((racine.PELYO_CONFIG && racine.PELYO_CONFIG.supabaseUrl) || "") + "/functions/v1/planning-employe"; }
  API.appeler = function (corps) {
    if (!racine.PELYO_CONFIG || !racine.PELYO_CONFIG.supabaseUrl) { return Promise.reject(new Error("Le serveur n'est pas configuré pour cet environnement.")); }
    return racine.fetch(adresseApi(), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corps), referrerPolicy: "no-referrer", cache: "no-store" })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok || !d || d.ok === false) { throw new Error((d && d.erreur) || "Le serveur n'a pas répondu."); } return d; }); });
  };
  function appeler(corps) { return API.appeler(corps); }
  function cleAleatoire() {
    var c = racine.crypto, o = new Uint8Array(24), s = "", i;
    if (!c || !c.getRandomValues) { throw new Error("Ce navigateur ne sait pas fabriquer de clé sûre."); }
    c.getRandomValues(o);
    for (i = 0; i < o.length; i++) { s += ("0" + o[i].toString(16)).slice(-2); }
    return s;
  }
  function espace() { return bus.meta.lire("planning:espace", null); }
  function assurerEspace() {
    var e = espace();
    if (e && e.id && e.cle) { return Promise.resolve(e); }
    var cle; try { cle = cleAleatoire(); } catch (x) { return Promise.reject(x); }
    return appeler({ action: "creer", cle: cle, nom: (D.RESTAURANT && D.RESTAURANT.nom) || "Mon restaurant" }).then(function (d) {
      var n = { id: d.espace, cle: cle }; bus.meta.ecrire("planning:espace", n); return n;
    });
  }
  function adressePlanning() { return racine.location.href.replace(/[#?].*$/, "").replace(/[^\/]*$/, "planning.html"); }
  function lienDe(m) { var j = (bus.meta.lire("planning:liens", {}) || {})[m.id]; return j ? adressePlanning() + "#k=" + j : null; }
  function genererLien(m) {
    return assurerEspace().then(function (e) {
      return appeler({ action: "jeton", espace: e.id, cle: e.cle, ext: m.id, prenom: prenom(m) });
    }).then(function (d) { var l = bus.meta.lire("planning:liens", {}) || {}; l[m.id] = d.jeton; bus.meta.ecrire("planning:liens", l); return lienDe(m); });
  }
  function couperLien(m) {
    var e = espace(); if (!e) { return Promise.resolve(); }
    return appeler({ action: "couper", espace: e.id, cle: e.cle, ext: m.id }).then(function () { var l = bus.meta.lire("planning:liens", {}) || {}; delete l[m.id]; bus.meta.ecrire("planning:liens", l); });
  }
  function etatServeur() {
    var e = espace(); if (!e) { return Promise.resolve({}); }
    return appeler({ action: "etat", espace: e.id, cle: e.cle }).then(function (d) { var r = {}; (d.employes || []).forEach(function (x) { r[x.ext] = x; }); return r; });
  }
  /* Publie : crée l'espace et les liens manquants, envoie les horaires, retient ce qui a été publié. */
  function publier(inclure) {
    var p = plan(inclure), concernes = p.filter(function (x) { return x.apres.length || !x.jamais || x.aLien; });
    return assurerEspace().then(function (e) {
      var sansLien = concernes.filter(function (x) { return !x.aLien && x.apres.length; });
      return Promise.all(sansLien.map(function (x) { return genererLien(x.m); })).then(function () {
        return appeler({ action: "publier", espace: e.id, cle: e.cle, employes: concernes.map(function (x) { return { ext: x.m.id, prenom: prenom(x.m), creneaux: x.apres, changements: x.changements }; }) });
      });
    }).then(function (d) {
      var snap = bus.meta.lire("planning:publie", {}) || {};
      concernes.forEach(function (x) { snap[x.m.id] = x.apres; });
      bus.meta.ecrire("planning:publie", snap); bus.meta.ecrire("planning:publie-le", Date.now());
      if (inclure) { marquerSemaine(inclure, true); }
      return { plan: concernes, versions: d.versions || {} };
    });
  }

  /* ---------------------------------------------------------------------
     3. Envoyer le lien : copier, message, WhatsApp, QR code
     ------------------------------------------------------------------- */
  function message(m) {
    var url = lienDe(m);
    return "Bonjour " + prenom(m) + ", voici ton planning chez " + ((D.RESTAURANT && D.RESTAURANT.nom) || "ton restaurant") + " : " + url + "\nC'est ton lien personnel : ne le transmets à personne. Ouvre-le, puis « Installer sur l'écran d'accueil » pour le retrouver comme une application.";
  }
  function copier(texte, ok) {
    function repli() {
      var t = el("textarea", { "aria-hidden": "true", style: { position: "fixed", opacity: "0" } }); t.value = texte; doc.body.appendChild(t); t.select();
      var bon = false; try { bon = doc.execCommand("copy"); } catch (e) { bon = false; } doc.body.removeChild(t);
      B.toast(bon ? ok : "Copie impossible : sélectionnez le lien à la main.", { type: bon ? "succes" : "alerte" });
    }
    if (racine.navigator.clipboard && racine.navigator.clipboard.writeText) { racine.navigator.clipboard.writeText(texte).then(function () { B.toast(ok, { type: "succes" }); }, repli); } else { repli(); }
  }
  function telWhatsApp(m) {
    var rh = (m.rh && m.rh.identite) || {}, n = String(rh.telephone || "").replace(/[^0-9+]/g, "");
    if (/^0\d{9}$/.test(n)) { return "33" + n.slice(1); }
    if (/^\+\d{8,15}$/.test(n)) { return n.slice(1); }
    return /^33\d{9}$/.test(n) ? n : "";
  }
  function ouvrirWhatsApp(m) { racine.open("https://wa.me/" + telWhatsApp(m) + "?text=" + encodeURIComponent(message(m)), "_blank", "noopener"); }
  function fenetreQr(m) {
    var url = lienDe(m); if (!url) { return; }
    var f = V.modale({ titre: "Lien de " + prenom(m), id: "qr-planning" });
    var svg = racine.PelyoQR ? racine.PelyoQR.svg(url, { ecc: "M", titre: "QR code du lien de planning de " + prenom(m) }) : "";
    f.corps.appendChild(el("p", { classe: "b-texte-doux", texte: "L'employé scanne ce code avec l'appareil photo de son téléphone : son planning s'ouvre. Ce code est personnel." }));
    f.corps.appendChild(el("div", { classe: "b-pub__qr", "data-b-qr": "", html: svg }));
    f.actions.appendChild(bouton("Copier le lien", { fn: function () { copier(url, "Lien copié."); } }));
    f.actions.appendChild(bouton("Fermer", { action: true, fn: function () { f.fermer(); } }));
  }
  /* Les actions d'envoi d'un salarié qui a un lien */
  function actionsEnvoi(m) {
    return [
      bouton("Copier le lien", { petit: true, test: "copier-lien-" + m.id, fn: function () { copier(lienDe(m), "Lien de " + prenom(m) + " copié."); } }),
      bouton("WhatsApp", { petit: true, test: "whatsapp-" + m.id, fn: function () { ouvrirWhatsApp(m); } }),
      bouton("QR code", { petit: true, test: "qr-" + m.id, fn: function () { fenetreQr(m); } })
    ];
  }

  /* ---------------------------------------------------------------------
     4. La fenêtre « Publier »
     ------------------------------------------------------------------- */
  function ouvrirPublier(inclure) {
    var p = plan(inclure), aVoir = p.filter(function (x) { return x.apres.length || x.aChange || x.aLien; });
    var f = V.modale({ titre: "Publier le planning aux employés", id: "publier-planning" });
    var avec = aVoir.filter(function (x) { return x.aChange; });
    f.corps.appendChild(el("p", { classe: "b-texte-doux", texte: avec.length
      ? "Chaque employé reçoit un lien privé vers son planning. Voici ce qui lui sera signalé :"
      : "Aucun changement depuis la dernière publication : rien à envoyer." }));
    var liste = el("ul", { classe: "b-pub__liste", "data-b-pub-liste": String(avec.length) });
    avec.forEach(function (x) {
      liste.appendChild(el("li", { "data-b-pub-employe": x.m.id }, [el("strong", { texte: x.m.nom }),
        el("span", { classe: "b-texte-doux", texte: x.jamais ? " · premier envoi" + (x.aLien ? "" : " · lien créé automatiquement") : "" }),
        el("ul", { classe: "b-rh__regles" }, x.changements.map(function (t) { return el("li", { texte: t }); }))]));
    });
    f.corps.appendChild(liste);
    var err = el("p", { classe: "b-champ__erreur", role: "alert", hidden: true });
    f.corps.appendChild(err);
    var annuler = bouton("Annuler", { test: "annuler-publication", fn: function () { f.fermer(); } });
    var ok = bouton("Publier", { action: true, test: "confirmer-publication", desactive: !avec.length, fn: function () {
      ok.disabled = true; ok.textContent = "Publication…"; err.hidden = true;
      publier(inclure).then(function (r) { resultat(f, r); }, function (e) { ok.disabled = false; ok.textContent = "Publier"; err.textContent = "Publication impossible : " + String(e && e.message ? e.message : "erreur inconnue").replace(/[.\s]+$/, "") + "."; err.hidden = false; });
    } });
    f.actions.appendChild(annuler); f.actions.appendChild(ok);
  }
  function resultat(f, r) {
    f.corps.textContent = ""; f.actions.textContent = "";
    var concernes = r.plan.filter(function (x) { return x.aChange || x.jamais; }).filter(function (x) { return x.apres.length; });
    f.corps.appendChild(el("p", { classe: "b-rh__ok", "data-b-pub-ok": "", texte: "Planning publié." }));
    f.corps.appendChild(el("p", { classe: "b-texte-doux", texte: "Prévenez maintenant chaque employé. Il ouvre son lien, voit les changements et touche « J'ai bien reçu »." }));
    f.corps.appendChild(el("ul", { classe: "b-pub__envois" }, concernes.map(function (x) {
      return el("li", { "data-b-envoi": x.m.id }, [el("strong", { texte: x.m.nom })].concat(lienDe(x.m) ? actionsEnvoi(x.m) : [el("span", { classe: "b-texte-doux", texte: "lien non créé" })]));
    })));
    f.actions.appendChild(bouton("Terminer", { action: true, test: "terminer-publication", fn: function () { f.fermer(); Log.rendre(); } }));
    Log.rendre();
  }

  /* ---------------------------------------------------------------------
     5. La page « Employés et liens »
     ------------------------------------------------------------------- */
  function quand(t) {
    if (!t) { return "—"; }
    var d = new Date(t), mn = Math.round((Date.now() - d.getTime()) / 60000);
    if (mn < 1) { return "à l'instant"; } if (mn < 60) { return "il y a " + mn + " min"; } if (mn < 1440) { return "il y a " + Math.round(mn / 60) + " h"; }
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  }
  function page(zone) {
    Log.poserFil([{ libelle: "Équipe", href: "#/equipe" }, { libelle: "Employés et liens" }]);
    zone.appendChild(A.entete("Employés et liens", "Chaque employé reçoit un lien privé vers « Mon planning », une petite page à mettre sur l'écran d'accueil : il y voit seulement ses horaires."));
    var np = nonPubliees(), nbSem = lundisPublies().length, derniere = bus.meta.lire("planning:publie-le", 0);
    zone.appendChild(el("section", { classe: "b-rh__section", "data-b-rh": "publication", "data-b-non-publiees": String(np) }, [
      el("div", { classe: "b-rh__section-tete" }, [el("h2", { classe: "b-rh__titre", texte: "Publication" }),
        el("p", { classe: "b-rh__aide b-texte-doux", texte: !nbSem ? "Aucune semaine publiée : publiez depuis le Planning, ou ici." : np ? np + " employé" + (np > 1 ? "s ont" : " a") + " des horaires modifiés depuis la dernière publication." : "Tout est à jour" + (derniere ? " (publié " + quand(derniere) + ")." : ".") })]),
      el("div", { classe: "b-rh__actions-bulletin" }, [bouton(np ? "Publier les modifications" : "Publier le planning", { action: true, test: "publier-maintenant", fn: function () { ouvrirPublier(null); } })])
    ]));
    var liens = bus.meta.lire("planning:liens", {}) || {};
    var tb = el("table", { classe: "b-tableau b-pub__table", "data-b-pub-table": "" });
    tb.appendChild(el("thead", {}, [el("tr", {}, ["Employé", "Lien", "Dernière ouverture", "Dernier planning reçu", "Envoyer"].map(function (x) { return el("th", { scope: "col", texte: x }); }))]));
    var cellules = {};
    tb.appendChild(el("tbody", {}, salaries().map(function (m) {
      var url = lienDe(m), ouv = el("td", { "data-b-ouverture": m.id, texte: "—" }), recu = el("td", { "data-b-recu": m.id, texte: "—" }), pas = el("span", { classe: "b-rh__etat " + (url ? "b-rh__etat--ok" : "b-rh__etat--info"), "data-b-lien-etat": m.id, texte: url ? "Actif" : "Aucun" });
      cellules[m.id] = { ouv: ouv, recu: recu, pas: pas };
      var actions = el("td", { classe: "b-rh__ligne-actions b-pub__actions" }, url ? actionsEnvoi(m) : []);
      actions.appendChild(bouton(url ? "Nouveau lien" : "Créer le lien", { petit: true, discret: true, test: "creer-lien-" + m.id, fn: function () {
        if (url && !racine.confirm("Un nouveau lien remplace l'ancien : le lien de " + prenom(m) + " cessera de marcher. Continuer ?")) { return; }
        genererLien(m).then(function () { B.toast("Lien de " + prenom(m) + " créé.", { type: "succes" }); Log.rendre(); }, function (e) { B.toast("Lien non créé : " + String(e && e.message ? e.message : "erreur").replace(/[.\s]+$/, "") + ".", { type: "alerte" }); });
      } }));
      if (url) { actions.appendChild(bouton("Couper", { petit: true, discret: true, test: "couper-lien-" + m.id, fn: function () {
        if (!racine.confirm("Couper le lien de " + prenom(m) + " ? Il ne verra plus son planning.")) { return; }
        couperLien(m).then(function () { B.toast("Lien de " + prenom(m) + " coupé.", { type: "succes" }); Log.rendre(); }, function (e) { B.toast("Lien non coupé : " + String(e && e.message ? e.message : "erreur").replace(/[.\s]+$/, "") + ".", { type: "alerte" }); });
      } })); }
      return el("tr", { "data-b-pub-ligne": m.id }, [el("th", { scope: "row", texte: m.nom }), el("td", {}, [pas]), ouv, recu, actions]);
    })));
    zone.appendChild(el("section", { classe: "b-rh__section", "data-b-rh": "liens" }, [el("h2", { classe: "b-rh__titre", texte: "Liens des employés" }), el("div", { classe: "b-svc-tableau-cadre" }, [tb])]));
    var info = el("p", { classe: "b-svc-faible", "data-b-pub-statut": "", texte: espace() ? "Lecture de l'état des liens…" : "Aucun lien créé pour l'instant." });
    zone.appendChild(info);
    zone.appendChild(el("section", { classe: "b-rh__section", "data-b-rh": "securite" }, [el("h2", { classe: "b-rh__titre", texte: "Sécurité" }), el("ul", { classe: "b-rh__regles" }, [
      "Le lien est personnel et secret (256 bits, impossible à deviner). La page est invisible des moteurs de recherche.",
      "Il ne donne accès qu'aux horaires de l'employé : jamais la paie, ni les coordonnées, ni les autres employés.",
      "Vous pouvez couper ou renouveler un lien à tout moment : l'ancien cesse de marcher aussitôt.",
      "Trop d'essais avec de faux liens bloquent l'adresse pendant quelques minutes. Un lien non ouvert pendant 90 jours expire.",
      "Le lien reste un secret partagé : si l'employé le transmet, la personne voit ses horaires. Il ne faut pas y mettre autre chose."
    ].map(function (t) { return el("li", { texte: t }); }))]));
    if (espace()) {
      etatServeur().then(function (e) {
        var vus = 0;
        salaries().forEach(function (m) {
          var x = e[m.id], c = cellules[m.id]; if (!x || !c || !c.ouv.isConnected) { return; }
          c.ouv.textContent = x.derniere_vue ? quand(x.derniere_vue) : "Pas encore ouvert";
          c.recu.textContent = x.recu_le && x.recu_version >= x.version && x.version > 0 ? "✓ Version " + x.version + " (" + quand(x.recu_le) + ")" : (x.version > 0 ? "En attente (version " + x.version + ")" : "—");
          c.recu.setAttribute("data-b-recu-etat", x.recu_version >= x.version && x.version > 0 ? "ok" : "attente");
          if (!x.actif && lienDe(m)) { c.pas.textContent = "Expiré ou coupé"; c.pas.className = "b-rh__etat b-rh__etat--alerte"; }
          if (x.derniere_vue) { vus++; }
        });
        if (info.isConnected) { info.textContent = vus + " employé" + (vus > 1 ? "s ont" : " a") + " déjà ouvert son lien."; }
      }, function () { if (info.isConnected) { info.textContent = "État des liens indisponible pour l'instant (pas de réseau ?)."; } });
    }
  }

  racine.PelyoPublication = { plan: plan, diff: diff, nonPubliees: nonPubliees, publier: publier, ouvrirPublier: ouvrirPublier, page: page, genererLien: genererLien, couperLien: couperLien, lienDe: lienDe, etatServeur: etatServeur, API: API, marquerSemaine: marquerSemaine, lundisPublies: lundisPublies, message: message, telWhatsApp: telWhatsApp };
}(typeof window !== "undefined" ? window : this));
