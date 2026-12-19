/* =============================================================================
   PELYO BUREAU — onglet « Assistant IA » de l'accueil (18-19 déc. 2026).
   ES5 strict. La page répond aux questions du gérant dans l'ordre où il se les pose :
   1. Travaille-t-elle ?           → la mascotte au centre, son état, l'interrupteur, ses chiffres du jour ;
   2. Qu'est-ce qu'elle dit ?      → voix, annonce et consignes modifiables sur place (enregistrées aussitôt) ;
   3. Quand et sur quoi ?          → jours d'ouverture d'un clic, modules avec leur effet écrit en toutes lettres ;
   4. Est-ce bien réglé ?          → « Entendez-la répondre » : des appels joués avec SES réglages ;
   5. Qu'a-t-elle fait ?           → ses derniers appels, cliquables.
   Les réglages sont ceux de l'app Téléphone IA (bus.prefs « ia:… »). Expose window.PelyoIA.
   ========================================================================== */
(function (racine) {
  "use strict";
  var doc = racine.document;
  var B = racine.PelyoBureau, bus = racine.PelyoBus, S = racine.PelyoBureauService, A = racine.PelyoApps, L = racine.PelyoBureauLogique;
  var Log = racine.PelyoLogiciel, el = Log.el, lien = Log.lien, protege = Log.protege;

  /* Modules : « autorisable » = l'IA peut s'en servir (interrupteur). Chaque module dit ce qui change quand on le coupe. */
  var ICONES = {
    carte: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM8 8h7M8 12h7",
    ruptures: "M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9",
    clients: "M12 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM5 20c.500-4 3-6 7-6s6.500 2 7 6",
    livraison: "M6 19a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM18 19a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM8.500 16.500H14l2-6h-3M6 14l2-6h3",
    transfert: "M5 4h4l1.500 4-2 1.500a11 11 0 0 0 6 6l1.500-2 4 1.500v4a2 2 0 0 1-2 2C10 21 3 14 3 6a2 2 0 0 1 2-2z"
  };
  var MODULES = [
    { id: "carte", nom: "Carte du restaurant", on: "Elle connaît vos plats, vos prix et vos options.", off: "Elle ne connaît plus la carte : elle note la commande telle quelle.", etat: "ok", autorisable: true, href: "#/cuisine/carte" },
    { id: "ruptures", nom: "Ruptures de stock", on: "Elle refuse un plat en rupture et en propose un autre.", off: "Elle prendrait aussi les plats en rupture.", etat: "ok", autorisable: true, href: "#/stock/alertes" },
    { id: "clients", nom: "Fiches clients", on: "Elle reconnaît le client qui rappelle et ses habitudes.", off: "Chaque appel est traité comme un nouveau client.", etat: "ok", autorisable: true, href: "#/clients" },
    { id: "livraison", nom: "Livraison", on: "Elle vérifie l'adresse, annonce les frais et le délai.", off: "Elle ne prend plus les commandes en livraison.", etat: "ok", autorisable: true, href: "#/livraison" },
    { id: "transfert", nom: "Passage au gérant", on: "Elle peut vous passer l'appel quand le client le demande.", off: "Elle prend un message au lieu de vous passer l'appel.", etat: "ok", autorisable: true },
    { id: "ligne", nom: "Ligne téléphonique", aide: "Le numéro du restaurant renvoyé vers elle quand personne ne décroche.", etatTexte: "À brancher", etat: "info", autorisable: false },
    { id: "sms", nom: "SMS de confirmation", aide: "Envoie au client la confirmation de sa commande.", etatTexte: "À brancher", etat: "info", autorisable: false },
    { id: "paiement", nom: "Paiement par lien", aide: "Un lien de paiement sécurisé envoyé pendant l'appel.", etatTexte: "Après la création de la société", etat: "info", autorisable: false },
    { id: "plateformes", nom: "Plateformes de livraison", aide: "Les commandes Uber Eats, Deliveroo et Just Eat dans le même flux.", etatTexte: "Bientôt", etat: "info", autorisable: false },
    { id: "cameras", nom: "Caméras de la salle", aide: "Tables vides ou pleines, fin de repas : elle prévient les serveurs.", etatTexte: "Bientôt", etat: "info", autorisable: false }
  ];
  function autorises() { return bus.prefs.lire("ia:modules", {}) || {}; }
  function autorise(id) { return autorises()[id] !== false; }
  function reglerModule(id, oui) { var m = autorises(); m[id] = !!oui; bus.prefs.ecrire("ia:modules", m); }
  function actifIA() { return bus.prefs.lire("ia:actif", true) !== false; }
  function aPart(liste, v) { return liste.filter(function (x) { return x.id === v; })[0]; }
  function court(t, n) { t = String(t || "").replace(/\s+/g, " ").replace(/^ | $/g, ""); return t.length > n ? t.slice(0, n - 1) + "…" : t; }
  function svg(d, classe) {
    var ns = "http://www.w3.org/2000/svg", s = doc.createElementNS(ns, "svg"), p = doc.createElementNS(ns, "path");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", classe || "b-ia__icone");
    p.setAttribute("d", d); s.appendChild(p); return s;
  }
  var VOIX_TRAIT = { lea: "chaleureuse", hugo: "posé", nora: "dynamique" };
  function prenomVoix() { var v = aPart(S.VOIX, bus.prefs.lire("ia:voix", "lea")); return v ? v.libelle.split(" — ")[0] : "Léa"; }

  /* ---------------------------------------------------------------------
     1. Les données utiles aux scénarios
     ------------------------------------------------------------------- */
  function delaiMinutes() {
    var cmd = bus.tous("commandes"), carte = bus.tous("carte"), r = bus.prefs.lire("restaurant", null) || {}, base = Number(r.delaiEmporter) || 20;
    var total = 0; try { total = S.chargePostes(cmd, carte).reduce(function (t, x) { return t + x.charge; }, 0); } catch (e) { total = 0; }
    return S.delaiAnnonce(base, bus.prefs.lire("cuisine:rythme", "normal"), total).minutes;
  }
  function ouvertAujourdhui() {
    var h = bus.prefs.lire("ia:heures", null) || S.HEURES_DEFAUT, j = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"][new Date().getDay()];
    return h.filter(function (x) { return x.jour.toLowerCase() === j; })[0] || null;
  }
  function plats() {
    var carte = bus.tous("carte"), ok = carte.filter(function (p) { return p.dispo !== false; });
    return { ok: ok[0] || carte[0] || { nom: "un menu", prix: 0 }, deux: ok[1] || ok[0] || carte[0] || { nom: "une boisson", prix: 0 }, rupture: carte.filter(function (p) { return p.dispo === false; })[0] || null };
  }
  /* Un scénario = un appel joué avec les réglages actuels. warn = ce qui se passe parce qu'un module est coupé. */
  function scenario(id) {
    var P = plats(), min = delaiMinutes(), accueil = bus.prefs.lire("ia:annonce", S.ANNONCE_DEFAUT), tel = bus.prefs.lire("ia:transfert", "06 12 34 56 78"), r = [];
    var ia = function (t) { r.push({ qui: "ia", t: t }); }, cl = function (t) { r.push({ qui: "client", t: t }); }, avert = null;
    ia(accueil);
    if (id === "commande") {
      cl("Bonjour, je voudrais " + P.ok.nom.toLowerCase() + " et " + P.deux.nom.toLowerCase() + ", à emporter.");
      ia(autorise("carte") ? "Très bien : " + P.ok.nom + " et " + P.deux.nom + ", soit " + L.euros((P.ok.prix || 0) + (P.deux.prix || 0)) + ". Prêt dans environ " + min + " minutes. C'est à quel prénom ?" : "Très bien, je note : " + P.ok.nom.toLowerCase() + " et " + P.deux.nom.toLowerCase() + ". C'est à quel prénom ?");
      if (!autorise("carte")) { avert = "« Carte du restaurant » est coupé : elle ne connaît plus les prix ni le délai."; }
    } else if (id === "rupture") {
      var rp = P.rupture ? P.rupture.nom : P.ok.nom;
      cl("Je voudrais " + rp.toLowerCase() + ".");
      if (autorise("ruptures") && P.rupture) { ia("Désolée, " + rp.toLowerCase() + " n'est plus disponible ce soir. Je vous propose " + P.ok.nom.toLowerCase() + " ?"); }
      else if (autorise("ruptures")) { ia("Très bien, " + rp.toLowerCase() + ". (Aucun plat n'est en rupture en ce moment.)"); }
      else { ia("Très bien, " + rp.toLowerCase() + "."); avert = "« Ruptures de stock » est coupé : elle prend aussi les plats indisponibles."; }
    } else if (id === "allergie") {
      cl("Je suis allergique aux arachides, est-ce possible ?");
      ia("C'est noté : allergie aux arachides. Je préviens la cuisine sur la commande.");
    } else if (id === "gerant") {
      cl("Je voudrais parler au gérant.");
      if (autorise("transfert")) { ia("Bien sûr, je vous passe le gérant au " + tel + "."); }
      else { ia("Le gérant n'est pas disponible. Puis-je prendre votre nom et votre numéro pour qu'il vous rappelle ?"); avert = "« Passage au gérant » est coupé : elle prend un message à la place."; }
    } else {
      var o = ouvertAujourdhui();
      cl("Vous êtes ouverts ce soir ?");
      ia(o && o.ouvert ? "Oui, nous sommes ouverts aujourd'hui de " + o.debut + " à " + o.fin + "." : "Non, nous sommes fermés aujourd'hui. Vous pouvez commander demain dès l'ouverture.");
    }
    return { lignes: r, avert: avert };
  }
  var SCENARIOS = [["commande", "Une commande"], ["rupture", "Plat en rupture"], ["allergie", "Allergie"], ["gerant", "Le gérant"], ["horaires", "Horaires"]];

  /* ---------------------------------------------------------------------
     2. La mascotte et son état
     ------------------------------------------------------------------- */
  function chiffre(id, v, l) { return el("div", { classe: "b-ia__chiffre", "data-b-ia-chiffre": id }, [el("strong", { classe: "b-chiffres", texte: String(v) }), el("span", { classe: "b-texte-doux", texte: l })]); }
  function mascotteCentrale(bulle) {
    var actif = actifIA(), st = S.statsAppels(bus.tous("appels")), prenom = prenomVoix();
    var m = A.mascotte(); m.classList.add("b-ia__mascotte"); if (!actif) { m.classList.add("b-mascotte--dort"); }
    m.addEventListener("click", function () { if (!actifIA()) { B.toast("Elle dort : réveillez-la avec l'interrupteur juste en dessous.", { type: "info" }); } });
    var inter = el("input", { type: "checkbox", role: "switch", "aria-label": "Assistant IA actif", "data-reglage": "ia-actif-accueil" });
    inter.checked = actif;
    inter.addEventListener("change", protege("assistant actif", function () {
      bus.prefs.ecrire("ia:actif", inter.checked);
      B.toast(inter.checked ? prenom + " est réveillée : elle décroche les appels." : prenom + " dort : les appels sonnent chez vous.", { type: inter.checked ? "succes" : "info" });
      Log.rendre();
    }));
    var phrase = actif ? (st.appels ? prenom + " a décroché " + st.appels + " appel" + (st.appels > 1 ? "s" : "") + " et pris " + st.commandes + " commande" + (st.commandes > 1 ? "s" : "") + " aujourd'hui." : prenom + " est au poste : aucun appel pour l'instant.") : prenom + " dort. Les appels sonnent chez vous.";
    return el("div", { classe: "b-ia__heros", "data-b-ia-statut": actif ? "actif" : "inactif" }, [
      bulle,
      el("div", { classe: "b-ia__scene-mascotte" }, [el("span", { classe: "b-ia__halo", "aria-hidden": "true" }), m, actif ? null : el("span", { classe: "b-ia__zzz", "aria-hidden": "true", texte: "z z z" })]),
      el("p", { classe: "b-ia__nom" }, [el("strong", { texte: prenom }), el("span", { classe: "b-texte-doux", texte: " · assistante téléphonique" })]),
      el("label", { classe: "b-ia__interrupteur" }, [inter, el("span", { classe: "b-rh__etat " + (actif ? "b-rh__etat--ok" : "b-rh__etat--info"), "data-b-ia-etat": "", texte: actif ? "Au poste" : "Endormie" })]),
      el("p", { classe: "b-ia__phrase", "data-b-ia-phrase": "", texte: phrase }),
      el("div", { classe: "b-ia__chiffres" }, [chiffre("appels", st.appels, "appels"), chiffre("commandes", st.commandes, "commandes"), chiffre("taux", st.taux + " %", "réussite"), chiffre("rappeler", st.arappeler, "à rappeler")])
    ]);
  }

  /* ---------------------------------------------------------------------
     3. Colonne de gauche : ce qu'elle dit, quand, ses consignes — modifiables sur place, enregistrés aussitôt
     ------------------------------------------------------------------- */
  function enregistrer(cle, valeur, message) { bus.prefs.ecrire(cle, valeur); if (message) { B.toast(message, { type: "succes" }); } }
  function carte(id, titre, aide, enfants) {
    return el("section", { classe: "b-ia__carte", "data-b-ia-carte": id, "data-b-ia-aide": aide }, [el("h2", { classe: "b-ia__carte-titre", texte: titre })].concat(enfants));
  }
  function carteVoix() {
    var voix = bus.prefs.lire("ia:voix", "lea"), texte = bus.prefs.lire("ia:annonce", S.ANNONCE_DEFAUT);
    var choix = el("div", { classe: "b-ia__voix", role: "radiogroup", "aria-label": "Voix de l'assistante" }, S.VOIX.map(function (v) {
      var b = el("button", { type: "button", classe: "b-ia__voix-choix", role: "radio", "aria-checked": v.id === voix ? "true" : "false", "data-b-ia-voix": v.id }, [el("strong", { texte: v.libelle.split(" — ")[0] }), el("span", { classe: "b-texte-doux", texte: VOIX_TRAIT[v.id] || "" })]);
      b.addEventListener("click", function () { if (v.id !== voix) { enregistrer("ia:voix", v.id, "Voix : " + v.libelle.split(" — ")[0] + "."); Log.rendre(); } });
      return b;
    }));
    var zone = el("textarea", { classe: "b-saisie b-ia__annonce", rows: "4", maxlength: "300", "aria-label": "Annonce d'accueil", "data-b-ia-annonce": "" });
    zone.value = texte;
    var compte = el("span", { classe: "b-texte-doux b-ia__compte", texte: texte.length + " / 300" });
    var erreur = el("p", { classe: "b-champ__erreur", role: "alert", hidden: true });
    zone.addEventListener("input", function () { compte.textContent = zone.value.length + " / 300"; var b = doc.querySelector("[data-b-ia-bulle]"); if (b) { b.textContent = "« " + court(zone.value, 110) + " »"; } });
    zone.addEventListener("change", function () {
      if (zone.value.replace(/\s/g, "").length < 10) { erreur.textContent = "Écrivez au moins une phrase (10 caractères)."; erreur.hidden = false; return; }
      erreur.hidden = true; enregistrer("ia:annonce", zone.value, "Annonce enregistrée."); Log.rendre();
    });
    return carte("voix", "Sa voix et son annonce", "Voilà ce que je dis en décrochant, avec la voix que vous avez choisie.", [choix, zone, el("div", { classe: "b-ia__pied" }, [erreur, compte])]);
  }
  var JOURS_COURTS = ["L", "M", "M", "J", "V", "S", "D"];
  function carteQuand() {
    var heures = bus.prefs.lire("ia:heures", null) || S.HEURES_DEFAUT, aujd = ouvertAujourdhui();
    var jours = el("div", { classe: "b-ia__jours", role: "group", "aria-label": "Jours où elle décroche" }, heures.map(function (h, i) {
      var b = el("button", { type: "button", classe: "b-ia__jour" + (h.ouvert ? " b-ia__jour--on" : "") + (aujd && aujd.jour === h.jour ? " b-ia__jour--auj" : ""), "aria-pressed": h.ouvert ? "true" : "false", "aria-label": h.jour, title: h.jour + (h.ouvert ? " : " + h.debut + "–" + h.fin : " : fermé"), "data-b-ia-jour": String(i), texte: JOURS_COURTS[i] || h.jour.charAt(0) });
      b.addEventListener("click", function () {
        var copie = heures.map(function (x) { var c = {}; Object.keys(x).forEach(function (k) { c[k] = x[k]; }); return c; });
        copie[i].ouvert = !copie[i].ouvert; if (copie[i].ouvert && !copie[i].debut) { copie[i].debut = "11:00"; copie[i].fin = "22:00"; }
        enregistrer("ia:heures", copie, copie[i].jour + (copie[i].ouvert ? " : elle décroche." : " : fermé, elle ne décroche pas.")); Log.rendre();
      });
      return b;
    }));
    var ouverts = heures.filter(function (h) { return h.ouvert; });
    var resume = !ouverts.length ? "Elle ne décroche jamais." : (aujd && aujd.ouvert ? "Aujourd'hui, elle décroche de " + aujd.debut + " à " + aujd.fin + "." : "Aujourd'hui, c'est fermé.");
    var plus = Log.bouton("Régler les heures", { petit: true, discret: true, test: "ia-heures", fn: function () {
      var f = racine.PelyoVues.modale({ titre: "Heures de l'assistante", id: "ia-horaires" });
      racine.PelyoAppsService.horairesVue(f.corps, true, "horaires");
      f.actions.appendChild(Log.bouton("Terminer", { action: true, test: "terminer-ia-horaires", fn: function () { f.fermer(); Log.rendre(); } }));
    } });
    return carte("quand", "Quand elle décroche", "Je ne décroche que les jours allumés, pendant les heures indiquées.", [jours, el("p", { classe: "b-texte-doux b-ia__resume", "data-b-ia-resume": "", texte: resume }), el("div", { classe: "b-ligne-outils" }, [plus])]);
  }
  function carteConsignes() {
    var consignes = bus.prefs.lire("ia:consignes", S.CONSIGNES_DEFAUT), tel = bus.prefs.lire("ia:transfert", "06 12 34 56 78");
    var z = el("textarea", { classe: "b-saisie b-ia__annonce", rows: "4", maxlength: "600", "aria-label": "Consignes à l'assistante", "data-b-ia-consignes": "" }); z.value = consignes;
    var n = el("input", { classe: "b-saisie", type: "text", maxlength: "20", "aria-label": "Numéro de transfert", "data-b-ia-transfert": "" }); n.value = tel;
    var e1 = el("p", { classe: "b-champ__erreur", role: "alert", hidden: true }), e2 = el("p", { classe: "b-champ__erreur", role: "alert", hidden: true });
    z.addEventListener("change", function () { if (z.value.replace(/\s/g, "").length < 10) { e1.textContent = "Écrivez au moins une consigne."; e1.hidden = false; return; } e1.hidden = true; enregistrer("ia:consignes", z.value, "Consignes enregistrées."); });
    n.addEventListener("change", function () { if (!L.validerTelephone(n.value)) { e2.textContent = "Ce numéro n'est pas valide."; e2.hidden = false; return; } e2.hidden = true; enregistrer("ia:transfert", n.value, "Numéro de transfert enregistré."); Log.rendre(); });
    return carte("consignes", "Ses consignes", "Ce sont mes règles de travail : je les suis à chaque appel.", [z, e1, el("label", { classe: "b-ia__etiquette", texte: "Si on demande le gérant, je passe l'appel au" }, [n]), e2]);
  }

  /* ---------------------------------------------------------------------
     4. Colonne de droite : ce qu'elle sait faire, avec l'effet écrit en clair
     ------------------------------------------------------------------- */
  function noeudModule(m) {
    var on = autorise(m.id), inter = el("input", { type: "checkbox", role: "switch", "aria-label": m.nom + " : autorisé à l'assistante", "data-b-ia-autorise": m.id });
    inter.checked = on;
    inter.addEventListener("change", protege("module IA", function () { reglerModule(m.id, inter.checked); B.toast(m.nom + (inter.checked ? " : elle peut s'en servir." : " : elle n'y a plus accès."), { type: inter.checked ? "succes" : "info" }); Log.rendre(); }));
    var titre = m.href ? lien(m.nom, m.href, "b-ia__noeud-titre b-ia__lien") : el("strong", { classe: "b-ia__noeud-titre", texte: m.nom });
    return el("div", { classe: "b-ia__noeud b-ia__noeud--module" + (on ? "" : " b-ia__noeud--coupe"), "data-b-ia-module": m.id, "data-b-ia-actif": on ? "oui" : "non", "data-b-ia-aide": on ? m.on : m.off }, [
      el("span", { classe: "b-ia__noeud-tete" }, [svg(ICONES[m.id]), titre, inter]),
      el("span", { classe: "b-ia__noeud-apercu", "data-b-ia-effet": "", texte: on ? m.on : m.off })
    ]);
  }

  /* ---------------------------------------------------------------------
     5. « Entendez-la répondre » et « Ses derniers appels »
     ------------------------------------------------------------------- */
  function simulateur() {
    var etat = { id: "commande", temps: [] };
    var transcript = el("div", { classe: "b-ia__dialogue", "aria-live": "polite", "data-b-ia-dialogue": "" }), alerte = el("p", { classe: "b-svc-note b-svc-note--alerte b-ia__avert", role: "status", hidden: true, "data-b-ia-avert": "" });
    var puces = el("div", { classe: "b-ia__scenarios", role: "group", "aria-label": "Situations" });
    var reduit = racine.matchMedia && racine.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function jouer(id) {
      etat.id = id; etat.temps.forEach(function (t) { racine.clearTimeout(t); }); etat.temps = [];
      transcript.textContent = ""; alerte.hidden = true;
      var sc = scenario(id);
      sc.lignes.forEach(function (l, i) {
        function poser() { var b = el("p", { classe: "b-ia__repli b-ia__repli--" + l.qui }, [el("span", { classe: "b-ia__repli-qui", texte: l.qui === "ia" ? prenomVoix() : "Client" }), el("span", { texte: l.t })]); transcript.appendChild(b); transcript.scrollTop = transcript.scrollHeight; if (i === sc.lignes.length - 1 && sc.avert) { alerte.textContent = sc.avert; alerte.hidden = false; } }
        if (reduit || i === 0) { poser(); } else { etat.temps.push(racine.setTimeout(poser, 700 * i)); }
      });
      Array.prototype.forEach.call(puces.children, function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-b-ia-scenario") === id ? "true" : "false"); });
    }
    SCENARIOS.forEach(function (s) {
      var b = el("button", { type: "button", classe: "b-ia__scenario", "aria-pressed": "false", "data-b-ia-scenario": s[0], texte: s[1] });
      b.addEventListener("click", function () { jouer(s[0]); });
      puces.appendChild(b);
    });
    var c = carte("simulateur", "Entendez-la répondre", "Ces appels sont joués avec mes vrais réglages : changez-en un, rejouez.", [el("p", { classe: "b-texte-doux", texte: "Choisissez une situation : elle répond avec vos réglages actuels." }), puces, transcript, alerte]);
    jouer("commande");
    return c;
  }
  function derniersAppels() {
    var liste = bus.tous("appels").slice().sort(function (a, b) { return (b.minute || 0) - (a.minute || 0); }).slice(0, 5);
    var corps = liste.length ? el("ul", { classe: "b-ia__appels", "data-b-ia-appels": String(liste.length) }, liste.map(function (a) {
      var i = S.issue(a.issue);
      return el("li", {}, [lien("", "#/telephone/appels/" + a.id, "b-ia__appel")]);
    })) : el("p", { classe: "b-texte-doux", texte: "Aucun appel pour l'instant." });
    if (liste.length) {
      corps.textContent = "";
      liste.forEach(function (a) {
        var i = S.issue(a.issue), rappele = a.issue === "perdu" && a.rappele;
        var l = lien("", "#/telephone/appels/" + a.id, "b-ia__appel");
        l.appendChild(el("span", { classe: "b-chiffres b-texte-doux", texte: L.heure(a.minute) }));
        l.appendChild(el("span", { classe: "b-ia__appel-texte" }, [el("strong", { texte: a.clientNom }), el("span", { classe: "b-texte-doux", texte: court(a.resume, 60) })]));
        l.appendChild(el("span", { classe: "b-pastille" + (i.pastille !== "neutre" && !rappele ? " b-pastille--" + i.pastille : ""), texte: rappele ? "Rappelé" : i.libelle }));
        corps.appendChild(el("li", {}, [l]));
      });
    }
    return carte("appels", "Ses derniers appels", "Voilà ce que j'ai fait aujourd'hui. Cliquez sur un appel pour le revoir en détail.", [corps, el("div", { classe: "b-ligne-outils" }, [lien("Tous les appels", "#/telephone", "b-lien")])]);
  }

  /* ---------------------------------------------------------------------
     6. La page
     ------------------------------------------------------------------- */
  var onglet = { id: "reglages" };
  function page(zone, route, onglets) {
    Log.poserFil([{ libelle: "Accueil", href: "#/accueil" }, { libelle: "Assistant IA" }]);
    var X = racine.PelyoAppsService; if (X && X.assurer) { X.assurer(); }
    zone.appendChild(A.entete("Assistant IA", "Votre assistante téléphonique : son état, ce qu'elle dit et ce qu'elle sait faire."));
    if (onglets) { zone.appendChild(onglets); }
    var defaut = actifIA() ? "« " + court(bus.prefs.lire("ia:annonce", S.ANNONCE_DEFAUT), 110) + " »" : "Zzz… Je suis éteinte : les appels sonnent chez vous.";
    var bulle = el("p", { classe: "b-ia__bulle", "data-b-ia-bulle": "", "aria-live": "polite", texte: defaut });
    var panneaux = {
      reglages: el("div", { classe: "b-ia__grille3" }, [carteVoix(), carteQuand(), carteConsignes()]),
      modules: el("div", {}, [
        el("div", { classe: "b-ia__grille2", "data-b-ia-modules": String(MODULES.length) }, MODULES.filter(function (m) { return m.autorisable; }).map(noeudModule)),
        el("div", { classe: "b-ia__abrancher" }, [el("p", { classe: "b-ia__col-titre", texte: "À brancher à la mise en service" }), el("div", { classe: "b-ia__puces" }, MODULES.filter(function (m) { return !m.autorisable; }).map(function (m) {
          return el("div", { classe: "b-ia__puce", "data-b-ia-module": m.id, title: m.aide }, [el("strong", { texte: m.nom }), el("span", { classe: "b-texte-doux", texte: m.etatTexte })]);
        }))])
      ]),
      essai: simulateur(),
      appels: derniersAppels()
    };
    var NOMS = [["reglages", "Réglages"], ["modules", "Modules"], ["essai", "Essai"], ["appels", "Appels"]];
    var courant = onglet.id;
    var barre = el("div", { classe: "b-ia__onglets", role: "tablist", "aria-label": "Sections de l'assistant" }, NOMS.map(function (n) {
      var b = el("button", { type: "button", role: "tab", classe: "b-ia__onglet" + (n[0] === courant ? " b-ia__onglet--actif" : ""), "aria-selected": n[0] === courant ? "true" : "false", "data-b-ia-onglet": n[0], texte: n[1] });
      b.addEventListener("click", function () { onglet.id = n[0]; Log.rendre(); });
      return b;
    }));
    var scene = el("div", { classe: "b-ia__salle" }, [mascotteCentrale(bulle), barre]);
    NOMS.forEach(function (n) { var p = panneaux[n[0]]; p.setAttribute("role", "tabpanel"); p.setAttribute("data-b-ia-panneau", n[0]); if (n[0] !== courant) { p.hidden = true; } scene.appendChild(p); });
    /* La bulle de la mascotte explique l'élément survolé ou ciblé au clavier ; elle revient à l'annonce ensuite. */
    function expliquer(e) { var c = e.target.closest ? e.target.closest("[data-b-ia-aide]") : null; if (c) { bulle.textContent = c.getAttribute("data-b-ia-aide"); bulle.classList.add("b-ia__bulle--aide"); } }
    function relacher() { bulle.textContent = defaut; bulle.classList.remove("b-ia__bulle--aide"); }
    scene.addEventListener("mouseover", expliquer); scene.addEventListener("focusin", expliquer);
    scene.addEventListener("mouseleave", relacher); scene.addEventListener("focusout", relacher);
    zone.appendChild(scene);
  }
  racine.PelyoIA = { page: page, MODULES: MODULES, autorise: autorise, scenario: scenario };
}(window));
