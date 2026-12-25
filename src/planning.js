/* =============================================================================
   PELYO — « Mon planning » : la web-app de l'employé (ES5 strict, sans dépendance).
   On y entre uniquement avec le lien personnel envoyé par le restaurant : le jeton est dans la partie du lien après #
   (jamais envoyée à un serveur), puis gardé sur le téléphone. La page ne parle qu'à la fonction « planning-employe » et
   n'affiche que les horaires de cette personne. Tout ce qui vient du serveur est écrit avec textContent, jamais en HTML.
   Elle montre une vue d'agenda (comme Google Agenda), prévient quand le planning a changé, garde la dernière version
   pour un usage sans réseau, propose « J'ai bien reçu » et l'ajout à l'agenda du téléphone (.ics).
   ========================================================================== */
(function () {
  "use strict";

  var CLE_JETON = "pelyo:planning:jeton", CLE_CACHE = "pelyo:planning:cache", CLE_RECU = "pelyo:planning:recu";
  var API = ((window.PELYO_CONFIG && window.PELYO_CONFIG.supabaseUrl) || "") + "/functions/v1/planning-employe";
  var NOMS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
  var MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  var racine = document.getElementById("p-racine");
  var etat = { chargement: true, donnees: null, hors: false, jeton: null, invite: null, accuse: false, envoi: false };

  /* ---------------------------------------------------------------- outils */
  function el(tag, attrs, enfants) {
    var n = document.createElement(tag), k;
    for (k in (attrs || {})) {
      if (!attrs.hasOwnProperty(k) || attrs[k] == null) { continue; }
      if (k === "texte") { n.textContent = attrs[k]; } else if (k === "classe") { n.className = attrs[k]; } else if (k === "on") { var e; for (e in attrs.on) { n.addEventListener(e, attrs.on[e]); } } else { n.setAttribute(k, attrs[k]); }
    }
    (enfants || []).forEach(function (c) { if (c) { n.appendChild(c); } });
    return n;
  }
  function stock(cle, valeur) { try { if (valeur === undefined) { return window.localStorage.getItem(cle); } if (valeur === null) { window.localStorage.removeItem(cle); } else { window.localStorage.setItem(cle, valeur); } } catch (e) { /* stockage refusé */ } return null; }
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function dateDe(jour) { var p = jour.split("-"); return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12); }
  function plus(jour, n) { var d = dateDe(jour); d.setDate(d.getDate() + n); return iso(d); }
  function lundiDe(jour) { var d = dateDe(jour); return plus(jour, -((d.getDay() + 6) % 7)); }
  function minutes(h) { var p = h.split(":"); return Number(p[0]) * 60 + Number(p[1]); }
  function duree(c) { var m = minutes(c.fin) - minutes(c.debut); return m <= 0 ? m + 1440 : m; }
  function heuresTexte(min) { var h = Math.floor(min / 60), r = min % 60; return h + " h" + (r ? " " + ("0" + r).slice(-2) : ""); }
  function jourLong(jour) { var d = dateDe(jour); return NOMS[(d.getDay() + 6) % 7] + " " + d.getDate() + " " + MOIS[d.getMonth()]; }

  /* ---------------------------------------------------------------- échanges */
  function appeler(corps) {
    return window.fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corps), referrerPolicy: "no-referrer", cache: "no-store" })
      .then(function (r) { return r.json().then(function (d) { return { statut: r.status, d: d }; }); });
  }
  function charger() {
    if (!etat.jeton) { return Promise.resolve(); }
    return appeler({ action: "lire", jeton: etat.jeton }).then(function (r) {
      if (r.statut === 404 || (r.d && r.d.ok === false && r.statut < 500 && r.statut !== 429)) {
        stock(CLE_JETON, null); stock(CLE_CACHE, null); etat.jeton = null; etat.donnees = null; etat.hors = false; return;
      }
      if (!r.d || r.d.ok !== true) { throw new Error("indisponible"); }
      etat.donnees = r.d; etat.hors = false;
      stock(CLE_CACHE, JSON.stringify({ d: r.d, t: Date.now(), k: etat.jeton.slice(0, 12) }));
    }).catch(function () {
      var c = null; try { c = JSON.parse(stock(CLE_CACHE) || "null"); } catch (e) { c = null; }
      if (c && c.d && c.k === etat.jeton.slice(0, 12)) { etat.donnees = c.d; etat.hors = c.t; }
    });
  }
  function accuser() {
    var d = etat.donnees;
    if (!d || etat.envoi) { return; }
    etat.envoi = true; dessiner();
    appeler({ action: "accuser", jeton: etat.jeton, version: d.version }).then(function (r) {
      etat.envoi = false;
      if (r.d && r.d.ok) { stock(CLE_RECU, String(d.version)); d.recu_version = d.version; }
      dessiner();
    }).catch(function () { etat.envoi = false; dessiner(); window.alert("Pas de réseau pour le moment. Réessayez dans un instant."); });
  }

  /* ---------------------------------------------------------------- agenda (.ics) */
  function ics(d, aujourdhui) {
    var l = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Pelyo//Mon planning//FR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    function dt(jour, h) { return jour.replace(/-/g, "") + "T" + h.replace(":", "") + "00"; }
    function nettoyer(t) { return String(t).replace(/[\\;,]/g, " ").replace(/[\r\n]+/g, " "); }
    d.creneaux.filter(function (c) { return c.jour >= aujourdhui; }).forEach(function (c) {
      var finJour = minutes(c.fin) <= minutes(c.debut) ? plus(c.jour, 1) : c.jour;
      l.push("BEGIN:VEVENT", "UID:" + c.jour + "-" + c.debut.replace(":", "") + "@pelyo-planning", "DTSTAMP:" + dt(aujourdhui, "00:00"),
        "DTSTART:" + dt(c.jour, c.debut), "DTEND:" + dt(finJour, c.fin), "SUMMARY:" + nettoyer("Service" + (c.poste ? " · " + c.poste : "") + " · " + d.resto),
        c.note ? "DESCRIPTION:" + nettoyer(c.note) : "", "END:VEVENT");
    });
    l.push("END:VCALENDAR");
    return l.filter(Boolean).join("\r\n") + "\r\n";
  }
  function telechargerAgenda() {
    var d = etat.donnees; if (!d) { return; }
    var blob = new window.Blob([ics(d, iso(new Date()))], { type: "text/calendar" }), url = window.URL.createObjectURL(blob);
    var a = el("a", { href: url, download: "planning-pelyo.ics" });
    document.body.appendChild(a); a.click();
    window.setTimeout(function () { document.body.removeChild(a); window.URL.revokeObjectURL(url); }, 1500);
  }

  /* ---------------------------------------------------------------- installation sur l'écran d'accueil */
  var installe = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
  var estIos = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); etat.invite = e; dessiner(); });
  function installer() {
    if (etat.invite) { etat.invite.prompt(); etat.invite = null; dessiner(); return; }
    var aide = document.getElementById("p-aide-install");
    if (aide) { aide.hidden = !aide.hidden; }
  }

  /* ---------------------------------------------------------------- dessin */
  function dessiner() {
    var d = etat.donnees, auj = iso(new Date());
    racine.textContent = "";
    if (etat.jeton && !d && etat.chargement) { racine.appendChild(el("p", { classe: "p-note", texte: "Chargement de votre planning…" })); return; }
    if (!etat.jeton || !d) {
      racine.appendChild(el("div", { classe: "p-vide" }, [el("h1", { texte: etat.jeton ? "Planning indisponible" : "Lien non valable" }),
        el("p", { texte: etat.jeton ? "Impossible de joindre le serveur pour l'instant. Réessayez dans un instant." : "Ouvrez le lien personnel que votre responsable vous a envoyé. S'il ne marche plus, demandez-en un nouveau." })]));
      return;
    }
    racine.appendChild(el("header", { classe: "p-tete" }, [el("img", { src: "assets/icone-planning-192.png", alt: "", width: "36", height: "36" }),
      el("div", {}, [el("p", { classe: "p-resto", texte: d.resto }), el("h1", { classe: "p-titre", texte: "Planning de " + d.prenom })])]));
    if (etat.hors) { racine.appendChild(el("p", { classe: "p-hors", "data-p-hors": "", texte: "Pas de réseau : voici le dernier planning reçu" + (typeof etat.hors === "number" ? " (" + new Date(etat.hors).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + ")" : "") + "." })); }

    /* Planning modifié : détail des changements et « J'ai bien reçu » */
    var recu = d.recu_version >= d.version || stock(CLE_RECU) === String(d.version);
    if (d.version > 0 && !recu) {
      var ch = (d.changements || []).slice(0, 8);
      racine.appendChild(el("section", { classe: "p-banniere", "data-p-nouveau": "", role: "status" }, [
        el("h2", { texte: "Ton planning a été mis à jour" }),
        ch.length ? el("ul", {}, ch.map(function (t) { return el("li", { texte: t }); })) : null,
        el("button", { type: "button", classe: "p-bouton", "data-p-recu": "", texte: etat.envoi ? "Envoi…" : "J'ai bien reçu", on: { click: accuser } })
      ]));
    } else if (d.version > 0) {
      racine.appendChild(el("p", { classe: "p-recu", "data-p-recu-ok": "", texte: "✓ Planning reçu" }));
    }

    var lundi = lundiDe(auj), semaine = [], i;
    var parJour = {};
    d.creneaux.forEach(function (c) { (parJour[c.jour] = parJour[c.jour] || []).push(c); });
    Object.keys(parJour).forEach(function (j) { parJour[j].sort(function (a, b) { return a.debut < b.debut ? -1 : 1; }); });
    var nav = el("nav", { classe: "p-semaine", "aria-label": "Cette semaine" });
    for (i = 0; i < 7; i++) {
      (function (jour) {
        nav.appendChild(el("button", { type: "button", classe: "p-jour-bouton", "data-aujourdhui": jour === auj ? "1" : "0", "data-service": parJour[jour] ? "1" : "0", "aria-label": jourLong(jour) + (parJour[jour] ? ", en service" : ", repos"),
          on: { click: function () { var c = document.getElementById("p-j-" + jour); if (c && c.scrollIntoView) { c.scrollIntoView({ behavior: "smooth", block: "start" }); } } } },
          [el("span", { classe: "p-jour-nom", texte: NOMS[(dateDe(jour).getDay() + 6) % 7].slice(0, 3) }), el("span", { classe: "p-jour-num", texte: String(dateDe(jour).getDate()) }), el("span", { classe: "p-jour-point" })]));
      }(plus(lundi, i)));
      semaine.push(plus(lundi, i));
    }
    racine.appendChild(nav);
    var minSem = 0, nbSem = 0;
    semaine.forEach(function (j) { (parJour[j] || []).forEach(function (c) { minSem += duree(c); }); if (parJour[j]) { nbSem++; } });
    racine.appendChild(el("p", { classe: "p-resume", "data-p-resume": "" }, [document.createTextNode("Cette semaine : "), el("strong", { texte: minSem ? heuresTexte(minSem) : "aucun service" }), document.createTextNode(minSem ? " sur " + nbSem + " jour" + (nbSem > 1 ? "s" : "") : "")]));

    /* Agenda : de lundi dernier jusqu'au dernier jour publié (cinq semaines au plus) */
    var dernier = auj, k;
    for (k in parJour) { if (parJour.hasOwnProperty(k) && k > dernier) { dernier = k; } }
    var fin = plus(lundi, 34); if (dernier > fin) { dernier = fin; }
    var liste = el("ol", { classe: "p-agenda", "data-p-agenda": "" }), j = lundi, sem = null;
    while (j <= plus(dernier, 6 - ((dateDe(dernier).getDay() + 6) % 7)) && j <= fin) {
      if (lundiDe(j) !== sem) { sem = lundiDe(j); liste.appendChild(el("li", { classe: "p-sem", texte: "Semaine du " + dateDe(sem).getDate() + " " + MOIS[dateDe(sem).getMonth()] })); }
      var dj = dateDe(j), cs = parJour[j] || [];
      liste.appendChild(el("li", { classe: "p-jour", id: "p-j-" + j, "data-aujourdhui": j === auj ? "1" : "0", "data-passe": j < auj ? "1" : "0", "data-jour": j }, [
        el("div", { classe: "p-jour-date" }, [el("b", { texte: String(dj.getDate()) }), el("span", { texte: NOMS[(dj.getDay() + 6) % 7].slice(0, 3) })]),
        el("div", {}, cs.length ? cs.map(function (c) {
          return el("div", { classe: "p-service", "data-p-service": "" }, [el("span", { classe: "p-service-heure", texte: c.debut + " – " + c.fin }),
            el("span", { classe: "p-service-detail", texte: heuresTexte(duree(c)) + (c.poste ? " · " + c.poste : "") + (c.note ? " · " + c.note : "") })]);
        }) : [el("p", { classe: "p-repos", texte: "Repos" })])
      ]));
      j = plus(j, 1);
    }
    racine.appendChild(liste);

    var pied = el("div", { classe: "p-pied" });
    if (d.creneaux.length) { pied.appendChild(el("button", { type: "button", classe: "p-bouton", "data-p-agenda-ajout": "", texte: "Ajouter à mon agenda", on: { click: telechargerAgenda } })); }
    if (!installe) {
      pied.appendChild(el("button", { type: "button", classe: "p-bouton", "data-p-installer": "", texte: "Installer sur l'écran d'accueil", on: { click: installer } }));
      pied.appendChild(el("div", { id: "p-aide-install", classe: "p-aide", hidden: "hidden" }, estIos
        ? [document.createTextNode("Sur iPhone, ouvrez cette page dans Safari puis :"), el("ol", {}, [el("li", { texte: "touchez le bouton Partager (le carré avec la flèche) ;" }), el("li", { texte: "choisissez « Sur l'écran d'accueil » ;" }), el("li", { texte: "touchez « Ajouter »." })])]
        : [document.createTextNode("Ouvrez le menu de votre navigateur (⋮) puis choisissez « Installer l'application » ou « Ajouter à l'écran d'accueil ».")]));
    }
    racine.appendChild(pied);
    racine.appendChild(el("p", { classe: "p-prive", texte: "Lien personnel : ne le transmettez à personne." }));
  }

  /* ---------------------------------------------------------------- démarrage */
  function demarrer() {
    var m = /[#&]k=([a-f0-9]{64})/.exec(window.location.hash || "");
    if (m) { stock(CLE_JETON, m[1]); }
    etat.jeton = m ? m[1] : stock(CLE_JETON);
    if (etat.jeton && !/^[a-f0-9]{64}$/.test(etat.jeton)) { etat.jeton = null; }
    var c = null; try { c = JSON.parse(stock(CLE_CACHE) || "null"); } catch (e) { c = null; }
    if (c && c.d && etat.jeton && c.k === etat.jeton.slice(0, 12)) { etat.donnees = c.d; }
    dessiner();
    charger().then(function () { etat.chargement = false; dessiner(); });
    var rafraichir = function () { if (!document.hidden) { charger().then(dessiner); } };
    document.addEventListener("visibilitychange", rafraichir);
    window.addEventListener("online", rafraichir);
    window.setInterval(rafraichir, 60000);
    if ("serviceWorker" in window.navigator && /^https?:$/.test(window.location.protocol)) { window.navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(function () { /* hors ligne non disponible */ }); }
  }
  demarrer();
}());
