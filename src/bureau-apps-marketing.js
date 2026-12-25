/* =============================================================================
   PELYO BUREAU — app « Marketing » (version de base, 24 déc. 2026).
   ES5 strict. Le logiciel se sert de ce qu'il sait déjà (carte, prix, ventes, clients) pour :
   1. « Idées pour vous » : des suggestions calculées sur les ventes et les clients, chacune avec son bouton « Créer l'affiche » ;
   2. « Affiches et prospectus » : un générateur d'affiches A4 (carte, offre, carte de fidélité) avec QR code de commande,
      aperçu en direct, impression ou PDF par le navigateur.
   Rien n'est envoyé nulle part : les SMS et les relances viennent avec l'extension « Relance des habitués ».
   Le brouillon de l'affiche est gardé sur l'appareil (bus.meta « marketing:brouillon », qui ne relance pas l'affichage).
   ========================================================================== */
(function (racine) {
  "use strict";
  var doc = racine.document;
  var B = racine.PelyoBureau, bus = racine.PelyoBus, L = racine.PelyoBureauLogique, S = racine.PelyoBureauService, A = racine.PelyoApps;
  var Log = racine.PelyoLogiciel, el = Log.el, lien = Log.lien, bouton = Log.bouton, protege = Log.protege;

  var MODELES = [["carte", "Notre carte"], ["offre", "Une offre"], ["fidelite", "Carte de fidélité"]];
  var MAX_PLATS = 8;

  function enService(fn) {
    return function () {
      if (racine.PelyoAppsService && racine.PelyoAppsService.assurer) { racine.PelyoAppsService.assurer(); }
      return fn.apply(null, arguments);
    };
  }
  function nomResto() { var r = bus.prefs.lire("restaurant", null) || {}; return r.nom || "Snack Le Comptoir"; }
  function adresseResto() { var r = bus.prefs.lire("restaurant", null) || {}; return r.adresse || "12 rue Garibaldi, 69007 Lyon"; }
  function telResto() { var r = bus.prefs.lire("restaurant", null) || {}; return r.telephone || "04 78 00 00 12"; }
  function carte() { return bus.tous("carte").filter(function (p) { return p.dispo !== false; }); }
  function prixTexte(c) { return L.euros(c); }

  /* Les campagnes restent sur cet appareil dans la démonstration. Aucun envoi réel. */
  var PUBLICS = [["tous", "Tous les clients"], ["habitue", "Habitués"], ["regulier", "Réguliers"], ["nouveau", "Nouveaux"], ["relancer", "À relancer"]];
  var CANAUX = [["affiche", "Affiche en restaurant"], ["sac", "Carte dans les sacs"], ["sms", "SMS · à brancher"]];
  var ETATS = [["brouillon", "Brouillon"], ["prete", "Prête"], ["terminee", "Terminée"]];
  var VISUELS = [
    { id: "vedette", objectif: "ventes", nom: "Plat vedette", accroche: "Le favori du moment", photo: "burger-2.jpg", modele: "offre" },
    { id: "promo", objectif: "ventes", nom: "Offre du midi", accroche: "La pause gourmande", photo: "pizza-2.jpg", modele: "offre" },
    { id: "fidelite", objectif: "fidelite", nom: "Carte fidélité", accroche: "Votre prochain cadeau", photo: "tacos.jpg", modele: "fidelite" },
    { id: "carte", objectif: "carte", nom: "Carte à emporter", accroche: "Découvrez notre carte", photo: "kebab-3.jpg", modele: "carte" }
  ];
  var PHOTOS = [["burger-2.jpg", "Burger"], ["tacos.jpg", "Tacos"], ["pizza-2.jpg", "Pizza"], ["kebab-3.jpg", "Kebab"], ["frites-2.jpg", "Frites"], ["dessert-2.jpg", "Dessert"]];
  function photoValide(nom) { return PHOTOS.some(function (p) { return p[0] === nom; }); }
  function visuelDe(id) { return VISUELS.filter(function (v) { return v.id === id; })[0] || VISUELS[0]; }
  function photoUrl(nom) { return "assets/plats/" + nom; }
  function photoProduit(nom, defaut) {
    var n = String(nom || "").toLowerCase();
    if (/tacos/.test(n)) { return "tacos.jpg"; }
    if (/burger/.test(n)) { return "burger-2.jpg"; }
    if (/pizza/.test(n)) { return "pizza-2.jpg"; }
    if (/kebab/.test(n)) { return "kebab-3.jpg"; }
    if (/frites/.test(n)) { return "frites-2.jpg"; }
    if (/poulet/.test(n)) { return "poulet-2.jpg"; }
    if (/dessert|tiramisu/.test(n)) { return "dessert-2.jpg"; }
    return defaut;
  }
  function choisirVisuel(v) {
    var produits = carte(), b = {
      modele: v.modele, habillage: v.id, titre: v.accroche, sousTitre: nomResto(),
      offre: v.id === "fidelite" ? "La 10e offerte" : v.id === "promo" ? "Votre offre du midi" : "",
      plats: produits.slice(0, MAX_PLATS).map(function (p) { return p.nom; })
    };
    if (v.id === "vedette" && ventesParPlat().length) {
      b.titre = ventesParPlat()[0].nom;
      b.plats = [b.titre];
      b.photo = photoProduit(b.titre, v.photo);
    }
    enregistrer(b);
    Log.naviguer("#/marketing/affiches/rapide");
  }
  function vignette(v) {
    return el("div", { classe: "b-mk-visuel b-mk-visuel--" + v.id, "aria-hidden": "true" }, [
      el("img", { classe: "b-mk-visuel__photo", src: photoUrl(v.photo), alt: "" }),
      el("div", { classe: "b-mk-visuel__texte" }, [
        el("span", { classe: "b-mk-visuel__marque", texte: "PELYO / STUDIO" }),
        el("strong", { texte: v.accroche }),
        el("span", { classe: "b-mk-visuel__trait" })
      ])
    ]);
  }
  function libelleDe(liste, id) {
    var trouve = liste.filter(function (x) { return x[0] === id; })[0];
    return trouve ? trouve[1] : "Non renseigné";
  }
  function publicDe(id) {
    return bus.tous("clients").filter(function (c) { return id === "tous" || L.segmentClient(c) === id; });
  }
  function campagnes() { return bus.meta.lire("marketing:campagnes", []) || []; }
  function sauverCampagnes(liste) { return bus.meta.ecrire("marketing:campagnes", liste); }
  function dateLocale() {
    var d = new Date();
    return d.getFullYear() + "-" + (d.getMonth() < 9 ? "0" : "") + (d.getMonth() + 1) + "-" + (d.getDate() < 10 ? "0" : "") + d.getDate();
  }
  function campagneNeuve() {
    return { id: "", nom: "", objectif: "", public: "tous", canal: "affiche", debut: dateLocale(), fin: "", message: "", etat: "brouillon", cout: "", retours: "" };
  }
  function sauverCampagne(c) {
    var liste = campagnes(), i;
    if (!c.id) {
      do { c.id = "MK-" + Date.now() + "-" + Math.floor(Math.random() * 100000); }
      while (liste.some(function (x) { return x.id === c.id; }));
    }
    for (i = 0; i < liste.length; i++) { if (liste[i].id === c.id) { liste[i] = c; break; } }
    if (i === liste.length) { liste.push(c); }
    return sauverCampagnes(liste);
  }
  function erreursCampagne(c) {
    var erreurs = [];
    if (!String(c.nom || "").trim()) { erreurs.push("Indiquez un nom de campagne."); }
    if (c.debut && c.fin && c.fin < c.debut) { erreurs.push("La fin doit suivre le début."); }
    if (c.cout !== "" && (!/^\d+(?:[.,]\d{1,2})?$/.test(c.cout) || Number(c.cout.replace(",", ".")) > 1000000)) { erreurs.push("Indiquez un coût positif en euros, avec deux décimales au maximum."); }
    if (c.retours !== "" && (!/^\d+$/.test(c.retours) || Number(c.retours) > 1000000)) { erreurs.push("Indiquez un nombre entier de retours."); }
    if (c.etat !== "brouillon" && (!c.debut || !String(c.message || "").trim())) { erreurs.push("Ajoutez une date de début et un message avant de préparer la campagne."); }
    if (c.etat === "terminee" && !c.fin) { erreurs.push("Indiquez la date de fin avant de terminer."); }
    return erreurs;
  }

  /* ---------------------------------------------------------------------
     1. Ce que disent les chiffres
     ------------------------------------------------------------------- */
  function ventesParPlat() {
    var t = {};
    bus.tous("commandes").forEach(function (c) { (c.lignes || []).forEach(function (l) { t[l.nom] = (t[l.nom] || 0) + (Number(l.qte) || 1); }); });
    return Object.keys(t).map(function (n) { return { nom: n, n: t[n] }; }).sort(function (a, b) { return b.n - a.n; });
  }
  function creneauCalme() {
    var h, compte = {}, creneaux = [11, 12, 13, 18, 19, 20, 21], r = null;
    bus.tous("commandes").forEach(function (c) { var k = Math.floor((c.heure || 0) / 60); compte[k] = (compte[k] || 0) + 1; });
    creneaux.forEach(function (k) { var n = compte[k] || 0; if (!r || n < r.n) { r = { h: k, n: n }; } });
    h = r ? r.h : 15;
    return { debut: h, fin: h + 1, n: r ? r.n : 0 };
  }
  function idees() {
    var v = ventesParPlat(), out = [], top = v[0], calme = creneauCalme();
    var clients = bus.tous("clients");
    var absents = clients.filter(function (k) { return k.joursDepuis >= 21; });
    var habitues = clients.filter(function (k) { return k.visites >= 5; });
    if (top) {
      var p = carte().filter(function (x) { return x.nom === top.nom; })[0];
      out.push({
        id: "star", titre: "Mettez « " + top.nom + " » en avant",
        texte: "C'est votre plat le plus commandé dans les commandes disponibles : " + top.n + " fois" + (p ? ", à " + prixTexte(p.prix) : "") + ". Une affiche peut le mettre en avant.",
        preset: { modele: "offre", titre: top.nom, sousTitre: "Le plat que tout le monde commande", offre: "À essayer d'urgence", plats: [top.nom].concat(v.slice(1, 3).map(function (x) { return x.nom; })) }
      });
    }
    out.push({
      id: "creux", titre: "Remplissez le créneau de " + calme.debut + " h à " + calme.fin + " h",
      texte: "C'est le moment le plus calme du service (" + calme.n + " commande" + (calme.n > 1 ? "s" : "") + "). Une offre limitée à ce créneau attire du monde quand la cuisine a de la place.",
      preset: { modele: "offre", titre: "-15 % de " + calme.debut + " h à " + calme.fin + " h", sousTitre: "Sur toute la carte, sur place ou à emporter", offre: "Offre valable de " + calme.debut + " h à " + calme.fin + " h, du lundi au jeudi", plats: carte().slice(0, 3).map(function (x) { return x.nom; }) }
    });
    if (absents.length) {
      out.push({
        id: "retour", titre: A.nombre(absents.length, "client") + " ne sont pas revenus depuis 3 semaines",
        texte: "Un petit mot d'accueil avec un avantage les fait revenir. L'envoi par SMS arrivera avec l'extension « Relance des habitués » ; en attendant, vous pouvez imprimer l'offre et la glisser dans les sacs.",
        preset: { modele: "offre", titre: "Ça fait longtemps !", sousTitre: "Votre prochain repas, on vous le rend plus doux", offre: "-10 % sur votre prochaine commande, sur présentation de cette affiche", plats: [] }
      });
    }
    if (habitues.length) {
      out.push({
        id: "fidele", titre: "Récompensez vos " + habitues.length + " habitués",
        texte: "Une carte de fidélité (la 10e offerte) donne une raison de plus de revenir chez vous plutôt qu'ailleurs.",
        preset: { modele: "fidelite", titre: "Votre carte de fidélité", sousTitre: "Un tampon à chaque commande", offre: "La 10e offerte", plats: [] }
      });
    }
    return out;
  }

  /* ---------------------------------------------------------------------
     2. L'affiche (A4). Couleurs propres à l'affiche : elle doit être belle imprimée, quel que soit le thème du logiciel.
     ------------------------------------------------------------------- */
  function brouillon() {
    var b = bus.meta.lire("marketing:brouillon", null);
    if (!b || typeof b !== "object") {
      b = { modele: "carte", titre: "Notre carte", sousTitre: nomResto(), offre: "", plats: carte().slice(0, MAX_PLATS).map(function (p) { return p.nom; }) };
    }
    return b;
  }
  function enregistrer(b) { bus.meta.ecrire("marketing:brouillon", b); }
  function lienCommande() {
    try { return new racine.URL("commander.html", racine.location.href).href; } catch (e) { return "https://pelyo-business.github.io/labo/commander.html"; }
  }
  function qrNoeud() {
    var s = racine.PelyoQR ? racine.PelyoQR.svg(lienCommande(), { ecc: "M", titre: "QR code pour commander chez " + nomResto() }) : "";
    var n = el("div", { classe: "b-mk-aff__qr", "data-b-mk-qr": s ? "oui" : "non" });
    n.innerHTML = s;
    return n;
  }
  var POLICES = [["inter", "Inter"], ["serif", "Sérif"], ["impact", "Titres épais"], ["mono", "Monospace"], ["cursive", "Manuscrite"]];
  var FAMILLES = { inter: "Inter, sans-serif", serif: "Georgia, serif", impact: "Impact, Arial, sans-serif", mono: "monospace", cursive: "cursive" };
  var selectionLibre = "";
  var outilOuvert = "modeles";
  function identCalque() { return "calque-" + Date.now() + "-" + Math.floor(Math.random() * 100000); }
  function calqueTexte(texte, x, y, taille) {
    return { id: identCalque(), type: "texte", texte: texte, x: x, y: y, largeur: 84, taille: taille, police: "inter", couleur: "#2a1a10", gras: false, italique: false, alignement: "left", rotation: 0 };
  }
  /* Modèles natifs : les compositions restent entièrement modifiables dans le studio. */
  var COLLECTION = [
    ["midi", "Offre du midi", "Offres", "burger-2.jpg", "#fffaf3", "#ad390c", "photo"],
    ["reduction", "Réduction flash", "Offres", "pizza-2.jpg", "#28180f", "#ff7629", "prix"],
    ["duo", "Menu duo", "Offres", "tacos.jpg", "#f9e8d0", "#803513", "ticket"],
    ["heure", "Happy hour", "Offres", "frites-2.jpg", "#32221a", "#ff944d", "prix"],
    ["vedette", "Plat vedette", "Produits", "burger-2.jpg", "#f6efe5", "#a84014", "plein"],
    ["tacos", "Spécial tacos", "Produits", "tacos.jpg", "#fff4df", "#853515", "plein"],
    ["pizza", "Pizza du moment", "Produits", "pizza-2.jpg", "#f9ece0", "#a83b14", "split"],
    ["dessert", "Pause dessert", "Produits", "dessert-2.jpg", "#f7e3d7", "#793f2c", "prix"],
    ["carte", "Carte à emporter", "Cartes", "kebab-3.jpg", "#fffaf3", "#a83b14", "liste"],
    ["fidelite", "Fidélité", "Cartes", "burger-2.jpg", "#fff0dc", "#8f3810", "fidelite"],
    ["decouverte", "À découvrir", "Cartes", "tacos.jpg", "#e9dcc6", "#65341c", "split"],
    ["maison", "Sélection maison", "Cartes", "dessert-2.jpg", "#291d16", "#ff9b55", "liste"]
  ];
  var bibliothequeExterne = racine.PelyoStudioBibliotheque || { modeles: [], icones: [] };
  var iconesStudio = {};
  bibliothequeExterne.icones.forEach(function (i) { iconesStudio[i.id] = i; });
  function rechercheStudio(s) {
    return String(s || "").toLowerCase().replace(/[àâä]/g, "a").replace(/[éèêë]/g, "e").replace(/[îï]/g, "i").replace(/[ôö]/g, "o").replace(/[ùûü]/g, "u").replace(/ç/g, "c");
  }
  function couleurContraste(hex) {
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 > 145 ? "#28180f" : "#fffaf3";
  }
  function categorieExterne(m) {
    if (/menu|restaurant|food|cafe|bakery|pizza|brunch|dinner|lunch|bar|bistro|burger|coffee|meal|dining|recipe|cuisine/i.test(m.id)) { return "Produits"; }
    if (/sale|discount|offer|promo|deal|flash|launch|special|coupon|clearance|happy|sale|price/i.test(m.id)) { return "Offres"; }
    return "Cartes";
  }
  function composerExterne(m, variante) {
    var produits = carte(), calques = [], style = m.style || {};
    var palette = variante ? { accent: "#ad390c", accent2: "#ffb27b", paper: "#fffaf3", ink: "#2a1a10" } : style;
    var fond = couleurValide(palette.paper, "#fffaf3"), encre = couleurValide(palette.ink, couleurContraste(fond));
    function couleur(v, defaut) {
      var table = { "var(--accent)": palette.accent, "var(--accent2)": palette.accent2, "var(--accent-2)": palette.accent2, "var(--paper)": fond, "var(--ink)": encre, "var(--on-accent)": couleurContraste(couleurValide(palette.accent, "#ad390c")), "var(--line)": palette.accent2 };
      return couleurValide(table[v] || v, defaut);
    }
    function police(v) {
      return /serif|fraunces|playfair|garamond|baskerville/i.test(v || "") && !/sans/i.test(v || "") ? "serif" : /mono|courier/i.test(v || "") ? "mono" : /bebas|oswald|unbounded|impact/i.test(v || "") ? "impact" : "inter";
    }
    function texteLie(lien, i) {
      var p = produits[i % Math.max(1, produits.length)], nom = p ? p.nom : "Notre spécialité", prix = p ? prixTexte(p.prix) : "Votre prix";
      var indice = /areas\.(\d+)\.items\.(\d+)/.exec(lien) || /(?:items|stats|steps)\.(\d+)/.exec(lien);
      if (indice && produits.length) {
        var rang = indice.length > 2 ? Number(indice[1]) * 2 + Number(indice[2]) : Number(indice[1]);
        p = produits[rang % produits.length]; nom = p.nom; prix = prixTexte(p.prix);
      }
      if (/brand\.role/i.test(lien)) { return "Sur place ou à emporter"; }
      if (/brand|company|business/i.test(lien)) { return nomResto(); }
      if (/areasTitle|stepsTitle/i.test(lien)) { return "À la carte"; }
      if (/areas\.\d+\.title/i.test(lien)) { return /areas\.0\./i.test(lien) ? "Nos spécialités" : "Notre sélection"; }
      if (/headline|title|heading/i.test(lien)) { return /accent/i.test(lien) ? "à emporter" : m.nom; }
      if (/phone|tel/i.test(lien)) { return telResto(); }
      if (/address|place|location|website/i.test(lien)) { return adresseResto(); }
      if (/price|value|amount/i.test(lien)) { return prix; }
      if (/items|product|stat/i.test(lien)) { return /body|description/i.test(lien) ? prix : nom; }
      if (/cta|button/i.test(lien)) { return "Commander"; }
      if (/badge|tag/i.test(lien)) { return "Offre du moment"; }
      return "Sur place ou à emporter";
    }
    (m.calques || []).forEach(function (source, i) {
      var b = source.box || {}, st = source.style || {}, h = m.hauteur || 1500;
      if (!isFinite(b.x) || !isFinite(b.y) || !(b.w > 0) || !(b.h > 0)) { return; }
      var l = { id: identCalque(), x: borne(b.x / 12, 0, 98, 0), y: borne(b.y / h * 100, 0, 98, 0),
        largeur: borne(b.w / 12, 3, 100, 20), hauteur: borne(b.h / h * 100, 0.2, 100, 10), rotation: 0, opacite: 100 };
      if (source.t === "forme") {
        if (l.largeur > 98 && l.hauteur > 98) { fond = couleur(st.fill, fond); return; }
        l.type = "forme"; l.bord = !st.fill || st.fill === "none"; l.couleur = couleur(l.bord ? st.stroke : st.fill, "#ad390c");
        l.arrondi = borne((Number(st.radius) || 0) / 3, 0, 20, 0); l.figure = source.forme || "rect";
      } else if (source.t === "texte") {
        l.type = "texte"; l.texte = source.binding ? texteLie(source.binding, i) : (Number(st.size) >= 60 ? m.nom : "Sur place ou à emporter");
        var tailleSource = Number(st.size) || 30, longueur = String(l.texte).length;
        while (tailleSource > 23 && Math.ceil(longueur / Math.max(1, b.w / (tailleSource * 0.54))) * tailleSource * 1.15 > b.h) { tailleSource -= 2; }
        l.taille = borne(tailleSource * 0.35, 8, 100, 15);
        l.police = police(l.taille >= 23 ? style.headingFont : style.bodyFont);
        l.couleur = couleur(st.color, encre); l.gras = Number(st.weight) >= 600; l.alignement = ["left", "center", "right"].indexOf(st.align) >= 0 ? st.align : "left";
      } else if (source.t === "image") {
        var recherchePhoto = /pizza|burger|tacos|kebab|frites|dessert|poulet/i.exec(m.nom);
        var produitPhoto = recherchePhoto ? produits.filter(function (p) { return rechercheStudio(p.nom).indexOf(rechercheStudio(recherchePhoto[0])) >= 0; })[0] : produits[0];
        l.type = "image"; l.source = photoUrl(photoProduit(produitPhoto ? produitPhoto.nom : "", "burger-2.jpg")); l.arrondi = source.masque === "rounded" ? 5 : 0;
      } else if (source.t === "qr") { l.type = "qr"; }
      else if (source.t === "icone") { l.type = "icone"; l.icone = iconesStudio[source.icone] ? source.icone : "sparkles"; l.couleur = couleur(st.color, "#ad390c"); }
      else { return; }
      calques.push(l);
    });
    return { fond: fond, calques: calques };
  }
  var modelesStudio = COLLECTION.map(function (m) { return { id: m[0], nom: m[1], categorie: m[2], natif: m }; });
  /* Seules les compositions utiles à un snack sont gardées (offres, plats, cartes, fidélité, fêtes de commerce),
     en palette Pelyo uniquement : pas de doublon « Original » ni de modèles sans rapport (yoga, immobilier, mariage…). */
  var utilesRestauration = {
    "flyer-bistro": "Snack de quartier", "flyer-menu": "Carte du snack", "flyer-brunch-menu": "Formule petit-déjeuner",
    "flyer-catering": "Traiteur et commandes groupées", "flyer-dessert-special": "Dessert du moment", "flyer-flash-sale": "Vente flash",
    "flyer-food-truck": "Food truck", "flyer-grand-opening": "Grande ouverture", "flyer-happy-hour": "Happy hour",
    "flyer-loyalty-program": "Programme de fidélité", "flyer-pizza-night": "Soirée pizza", "flyer-sale": "Promotion",
    "flyer-summer-sale": "Promotions d’été", "flyer-black-friday": "Black Friday", "flyer-christmas": "Menu de Noël",
    "flyer-valentines": "Menu Saint-Valentin", "flyer-thank-you": "Merci à nos clients", "flyer-eid": "Menu de l’Aïd",
    "flyer-ramadan": "Menu du Ramadan", "post-chef-special": "Spécialité du chef", "post-coffee-day": "Café du jour",
    "post-daily-special": "Plat du jour", "post-discount-code": "Code de réduction", "post-lunch-deal": "Formule midi",
    "post-new-arrival": "Nouveauté à la carte", "post-price-drop": "Prix en baisse", "post-milestone": "Nos chiffres",
    "post-feature": "Notre spécialité", "post-behind-scenes": "Dans la cuisine", "post-halloween": "Menu Halloween",
    "post-fathers-day": "Fête des pères", "post-mothers-day": "Fête des mères", "post-cyber-monday": "Cyber Monday",
    "story-todays-special": "Plat du jour (story)", "story-new-drop": "Nouveau produit (story)", "story-sale-countdown": "Compte à rebours promo (story)",
    "story-new-year": "Bonne année (story)", "story-party": "Soirée (story)"
  };
  bibliothequeExterne.modeles.filter(function (m) { return utilesRestauration[m.id]; }).forEach(function (m) {
    var copie = {}; Object.keys(m).forEach(function (k) { copie[k] = m[k]; }); copie.nom = utilesRestauration[m.id];
    modelesStudio.push({ id: m.id + "-pelyo", nom: copie.nom, categorie: categorieExterne(m), externe: copie, variante: true });
  });
  // Les premiers résultats présentent des mises en page adaptées à la restauration.
  var favorisStudio = ["flyer-bistro", "flyer-menu", "flyer-pizza-night", "flyer-brunch-menu", "flyer-daily-special", "flyer-lunch-deal"];
  modelesStudio.sort(function (a, b) {
    function rang(m) {
      if (m.natif) { return 40; }
      var n = favorisStudio.indexOf(m.externe.id);
      if (n >= 0) { return n + (m.variante ? 20 : 0); }
      return 200;
    }
    return rang(a) - rang(b);
  });
  function composerDepuisStudio(m) { return m.natif ? composerModele(m.natif) : composerExterne(m.externe, m.variante); }
  function noeudIconeStudio(id) {
    var n = el("span", { classe: "b-mk-decor-svg", "aria-hidden": "true" });
    if (iconesStudio[id]) { n.innerHTML = iconesStudio[id].svg; }
    return n;
  }
  function composerModele(m) {
    var produits = carte(), p = produits[0], sombre = m[4] === "#28180f" || m[4] === "#32221a" || m[4] === "#291d16";
    var texte = sombre ? "#fffaf3" : "#2a1a10", calques = [];
    var nomRecherche = { "tacos.jpg": "tacos", "pizza-2.jpg": "pizza", "dessert-2.jpg": "dessert", "burger-2.jpg": "burger", "frites-2.jpg": "frites", "kebab-3.jpg": "kebab" }[m[3]];
    function contraste(hex) {
      var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
      return (r * 299 + g * 587 + b * 114) / 1000 > 145 ? "#28180f" : "#fffaf3";
    }
    if (nomRecherche) { p = produits.filter(function (x) { return x.nom.toLowerCase().indexOf(nomRecherche) >= 0 || (nomRecherche === "dessert" && /tiramisu/i.test(x.nom)); })[0] || p; }
    var photoModele = p ? photoProduit(p.nom, m[3]) : m[3];
    var titreModele = (m[0] === "pizza" || m[0] === "dessert") && p && nomRecherche && p.nom.toLowerCase().indexOf(nomRecherche) < 0 && !(nomRecherche === "dessert" && /tiramisu/i.test(p.nom)) ? "À découvrir" : m[1];
    function forme(x, y, largeur, hauteur, couleur, arrondi, bord) {
      calques.push({ id: identCalque(), type: "forme", x: x, y: y, largeur: largeur, hauteur: hauteur, couleur: couleur, arrondi: arrondi, bord: bord || false, rotation: 0, opacite: 100 });
    }
    function titre(t, x, y, taille, couleur, gras) {
      var l = calqueTexte(t, x, y, taille); l.couleur = couleur; l.gras = gras; calques.push(l); return l;
    }
    function image(y, h, large, x, arrondi) { calques.push({ id: identCalque(), type: "image", source: photoUrl(photoModele), x: x == null ? 8 : x, y: y, largeur: large || 84, hauteur: h, arrondi: arrondi || 0, rotation: 0, opacite: 100 }); }
    function bandeau(t) {
      forme(8, 4, 7, 0.6, m[5], 0);
      var marque = titre(nomResto().toUpperCase(), 18, 3.2, 13, m[5], true); marque.largeur = 74;
      marque.police = "mono"; marque.majuscules = true;
      if (t) { forme(8, 96, 84, 0.35, m[5], 0); }
    }
    bandeau(true);
    if (m[6] === "split") {
      forme(8, 12, 45, 39, m[5], 5); image(13, 37, 43, 9, 4);
      titre(titreModele, 57, 20, 29, texte, true).largeur = 35;
      titre(p ? prixTexte(p.prix) : "Votre prix", 57, 39, 21, m[5], true).largeur = 35;
    } else if (m[6] === "ticket") {
      image(11, 28, 84, 8, 3);
      forme(8, 42, 84, 32, m[5], 5);
      titre(titreModele, 11, 44, 32, contraste(m[5]), true).police = "serif";
      titre(p ? p.nom + "  ·  " + prixTexte(p.prix) : "Votre offre", 11, 58, 19, contraste(m[5]), true).largeur = 78;
    } else if (m[6] === "plein") {
      if (m[0] === "tacos") {
        forme(8, 12, 84, 41, m[5], 5); image(13, 39, 80, 10, 4);
      } else { image(10, 42, 100, 0, 0); }
      titre(titreModele, 8, 54, 38, texte, true).police = "impact";
    }
    else if (m[6] === "prix") {
      titre(titreModele, 8, 13, 39, m[5], true).police = "impact";
      image(26, 29, 84, 8, 2);
      forme(8, 59, 84, 18, m[5], 3);
      if (p && m[0] === "reduction") {
        titre(p.nom + "  ·  −20 %", 11, 60, 16, contraste(m[5]), true).largeur = 78;
        titre(prixTexte(Math.round(p.prix * 0.8)), 11, 66, 27, contraste(m[5]), true).largeur = 43;
        titre(prixTexte(p.prix), 57, 68, 16, contraste(m[5]), false).barre = true;
      } else {
        titre(p ? p.nom : "Votre offre", 11, 60, 16, contraste(m[5]), true).largeur = 78;
        titre(p ? prixTexte(p.prix) : "Votre prix", 11, 66, 27, contraste(m[5]), true).largeur = 78;
      }
    } else {
      if (m[0] === "duo" || m[0] === "decouverte") {
        forme(8, 10, 84, 30, m[5], 4); image(11, 28, 80, 10, 3);
      } else { image(11, m[6] === "fidelite" ? 20 : 26, 84, 8, 3); }
      titre(titreModele, 8, m[6] === "fidelite" ? 35 : 40, 34, texte, true).police = "serif";
    }
    if (m[6] === "split") {
      forme(8, 55, 84, 0.4, m[5], 0);
      titre("À découvrir sur notre carte", 8, 60, 23, texte, true).police = "serif";
      titre("Sur place ou à emporter", 8, 70, 15, texte, false);
    } else if (m[6] === "ticket") {
      titre("Sur place ou à emporter", 8, 76, 15, texte, false);
    } else if (m[6] === "fidelite") {
      titre("Un tampon à chaque commande", 8, 49, 18, texte, false);
      forme(8, 58, 84, 14, m[5], 3, true);
      titre("○   ○   ○   ○   ○\n○   ○   ○   ○   ◎", 11, 59, 25, m[5], true);
      titre("La 10e offerte", 8, 76, 20, texte, true);
    } else if (m[6] === "liste") {
      forme(8, 55, 84, 0.4, m[5], 0);
      titre(produits.slice(0, 5).map(function (x) { return x.nom + "  ·  " + prixTexte(x.prix); }).join("\n") || "Ajoutez vos produits", 8, 57, 16, texte, false);
    } else if (m[6] !== "prix") {
      var ligne = m[6] === "plein" ? 64 : 55;
      forme(8, ligne, 84, 0.4, m[5], 0);
      titre(p ? p.nom : "Votre produit", 8, ligne + 4, 21, texte, true).largeur = 62;
      if (p) { titre(prixTexte(p.prix), 68, ligne + 4, 22, m[5], true).largeur = 24; }
      titre("Sur place ou à emporter", 8, ligne + 12, 15, texte, false);
    }
    var invitation = titre("Scannez pour commander", 8, 82, 16, texte, true); invitation.largeur = 64;
    var coord = titre(telResto() + " · " + adresseResto(), 8, 89, 11, texte, false); coord.largeur = 62;
    calques.push({ id: identCalque(), type: "qr", x: 76, y: 82, largeur: 16, hauteur: 11, rotation: 0 });
    return { fond: m[4], calques: calques };
  }
  function composition(b) {
    if (b.composition && Array.isArray(b.composition.calques)) { return b.composition; }
    var titre = calqueTexte(b.titre || "Votre titre", 8, 39, 36);
    titre.gras = true;
    var calques = [calqueTexte(nomResto(), 8, 5, 15), titre];
    calques[0].couleur = "#b3470e"; calques[0].gras = true;
    if (b.sousTitre) { calques.push(calqueTexte(b.sousTitre, 8, 48, 18)); }
    if (b.offre) { calques.push(calqueTexte(b.offre, 8, 58, 18)); }
    if (b.habillage) {
      var photo = photoValide(b.photo) ? b.photo : photoProduit(b.titre, visuelDe(b.habillage).photo);
      calques.unshift({ id: identCalque(), type: "image", source: photoUrl(photo), x: 8, y: 12, largeur: 84, hauteur: 24, rotation: 0, opacite: 100 });
    }
    var lignes = (b.plats || []).slice(0, MAX_PLATS).map(function (n) {
      var p = carte().filter(function (x) { return x.nom === n; })[0];
      return p ? n + "   " + prixTexte(p.prix) : "";
    }).filter(Boolean);
    if (lignes.length && b.modele !== "fidelite") { calques.push(calqueTexte(lignes.join("\n"), 8, 62, 13)); }
    if (b.modele === "fidelite") { calques.push(calqueTexte("○   ○   ○   ○   ○\n○   ○   ○   ○   ◎", 8, 68, 25)); }
    calques.push({ id: identCalque(), type: "qr", x: 76, y: 82, largeur: 16, hauteur: 11, rotation: 0 });
    var coord = calqueTexte(telResto() + " · " + adresseResto(), 8, 89, 11); coord.largeur = 62; calques.push(coord);
    b.composition = { fond: "#fffaf3", calques: calques };
    return b.composition;
  }
  function borne(n, min, max, defaut) {
    var v = Number(n);
    return isFinite(v) ? Math.max(min, Math.min(max, v)) : defaut;
  }
  function nouveauTexte(c) {
    var candidats = [15, 25, 35, 52, 58, 75, 91], y = 55;
    candidats.some(function (position) {
      var libre = !c.calques.some(function (l) {
        var hauteur = l.type === "texte" ? Math.max(4, String(l.texte || "").split("\n").length * (Number(l.taille) || 18) * 1.3 / 5.94) : Number(l.hauteur) || 15;
        return position < Number(l.y) + hauteur + 1 && position + 5 > Number(l.y) - 1;
      });
      if (libre) { y = position; }
      return libre;
    });
    return calqueTexte("Votre texte", 8, y, 22);
  }
  function couleurValide(v, defaut) { return /^#[0-9a-f]{6}$/i.test(String(v)) ? v : defaut; }
  function sourceImageValide(s) {
    return /^assets\/plats\/[a-z0-9-]+\.jpg$/i.test(s || "") ||
      /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(s || "") || !!urlImage(s);
  }
  function urlImage(s) {
    try {
      var u = new racine.URL(String(s || "").trim());
      if (u.protocol !== "https:" || u.username || u.password || !u.hostname || u.hostname === "localhost" ||
          /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(u.hostname) || /[:\[\]]/.test(u.hostname) || /\.local$/i.test(u.hostname)) { return ""; }
      return u.href;
    } catch (e) { return ""; }
  }
  function afficheLibre(c) {
    var poster = el("div", { classe: "b-mk-aff b-mk-libre", "data-b-mk-affiche": "libre", style: { "background-color": couleurValide(c.fond, "#fffaf3") } });
    (c.calques || []).forEach(function (l) {
      if (l.masque) { return; }
      var st = { left: borne(l.x, 0, 98, 8) + "%", top: borne(l.y, 0, 98, 8) + "%",
        width: borne(l.largeur, 3, 100, 84) + "%", transform: "rotate(" + borne(l.rotation, -180, 180, 0) + "deg)" };
      var contenu = [];
      st.opacity = String(borne(l.opacite, 10, 100, 100) / 100);
      if (l.type === "texte") {
        st.color = couleurValide(l.couleur, "#2a1a10");
        st["font-family"] = FAMILLES[l.police] || FAMILLES.inter;
        st["font-size"] = (borne(l.taille, 8, 100, 18) / 4.2) + "cqw";
        st["font-weight"] = l.gras ? "700" : "400";
        st["font-style"] = l.italique ? "italic" : "normal";
        st["text-align"] = ["left", "center", "right"].indexOf(l.alignement) >= 0 ? l.alignement : "left";
        st["text-decoration"] = l.souligne ? "underline" : "none";
        if (l.barre) { st["text-decoration"] = "line-through"; }
        st["text-transform"] = l.majuscules ? "uppercase" : "none";
        st["letter-spacing"] = borne(l.espacement, -2, 12, 0) / 100 + "em";
        st["line-height"] = String(borne(l.interligne, 0.8, 2.5, 1.15));
        if (l.ombre) { st["text-shadow"] = "0.06em 0.08em 0.12em #00000066"; }
        if (l.fondTexte) { st["background-color"] = couleurValide(l.fondTexte, "transparent"); st.padding = "0.12em 0.25em"; }
        contenu.push(el("span", { texte: l.texte || "Texte" }));
      } else if (l.type === "forme") {
        st.height = borne(l.hauteur, 0.2, 100, 10) + "%";
        st["background-color"] = l.bord ? "transparent" : couleurValide(l.couleur, "#ad390c");
        st["border-radius"] = borne(l.arrondi, 0, 20, 0) + "px";
        if (l.bord) { st.border = borne(l.epaisseur, 1, 12, 2) + "px solid " + couleurValide(l.couleur, "#ad390c"); }
        if (l.figure === "ellipse" || l.figure === "circle") { st["border-radius"] = "50%"; }
        if (l.figure === "triangle") { st["clip-path"] = "polygon(50% 0,100% 100%,0 100%)"; }
        if (l.figure === "diamond") { st["clip-path"] = "polygon(50% 0,100% 50%,50% 100%,0 50%)"; }
        st.opacity = String(borne(l.opacite, 10, 100, 100) / 100);
      } else if (l.type === "image" || l.type === "qr" || l.type === "icone") {
        st.height = borne(l.hauteur, 3, 100, 24) + "%";
        if (l.arrondi) { st["border-radius"] = borne(l.arrondi, 0, 20, 0) + "px"; st.overflow = "hidden"; }
        st.opacity = String(borne(l.opacite, 10, 100, 100) / 100);
        st["--b-mk-ajustement"] = l.ajustement === "contain" ? "contain" : "cover";
        if (l.type === "qr") { contenu.push(qrNoeud()); }
        else if (l.type === "icone") { st.color = couleurValide(l.couleur, "#ad390c"); contenu.push(noeudIconeStudio(l.icone)); }
        else if (sourceImageValide(l.source)) {
          var img = el("img", { src: l.source, alt: "", referrerpolicy: "no-referrer" });
          img.style.transform = "scale(" + (l.miroirX ? -1 : 1) + "," + (l.miroirY ? -1 : 1) + ")";
          img.style.filter = "grayscale(" + (l.gris ? 1 : 0) + ") brightness(" + borne(l.luminosite, 50, 150, 100) + "%) contrast(" + borne(l.contraste, 50, 150, 100) + "%)";
          contenu.push(img);
        }
      }
      poster.appendChild(el("div", { classe: "b-mk-calque", "data-b-mk-calque": l.id, "data-b-mk-verrou": l.verrou ? "oui" : null, "data-b-mk-cadre": l.type === "forme" && l.bord ? "oui" : null, style: st }, contenu));
    });
    return poster;
  }
  function affiche(b) {
    if (b.composition) { return afficheLibre(b.composition); }
    var prix = {}, plats = (b.plats || []).slice(0, MAX_PLATS), corps;
    carte().forEach(function (p) { prix[p.nom] = p.prix; });
    function listePlats() {
      return el("ul", { classe: "b-mk-aff__plats" }, plats.filter(function (n) { return prix[n] != null; }).map(function (n) {
        return el("li", {}, [el("span", { texte: n }), el("strong", { texte: prixTexte(prix[n]) })]);
      }));
    }
    if (b.modele === "fidelite") {
      var tampons = [], i;
      for (i = 1; i <= 10; i++) { tampons.push(el("span", { classe: "b-mk-aff__tampon" + (i === 10 ? " b-mk-aff__tampon--cadeau" : ""), texte: i === 10 ? "Offert" : String(i) })); }
      corps = [el("div", { classe: "b-mk-aff__tampons" }, tampons), el("p", { classe: "b-mk-aff__offre", texte: b.offre || "La 10e offerte" })];
    } else if (b.modele === "offre") {
      corps = [b.offre ? el("p", { classe: "b-mk-aff__offre b-mk-aff__offre--grande", texte: b.offre }) : null, plats.length ? listePlats() : null];
    } else {
      corps = [listePlats(), b.offre ? el("p", { classe: "b-mk-aff__offre", texte: b.offre }) : null];
    }
    var visuel = b.habillage ? visuelDe(b.habillage) : null;
    var photo = visuel ? (photoValide(b.photo) ? b.photo : photoProduit(b.titre, visuel.photo)) : null;
    return el("div", { classe: "b-mk-aff b-mk-aff--" + (b.modele || "carte") + (visuel ? " b-mk-aff--studio b-mk-aff--" + visuel.id : ""), "data-b-mk-affiche": b.modele || "carte" }, [
      el("div", { classe: "b-mk-aff__haut" }, [el("p", { classe: "b-mk-aff__resto", texte: nomResto() })]),
      photo ? el("img", { classe: "b-mk-aff__photo", src: photoUrl(photo), alt: "" }) : null,
      el("h2", { classe: "b-mk-aff__titre", texte: b.titre || " " }),
      b.sousTitre ? el("p", { classe: "b-mk-aff__sous", texte: b.sousTitre }) : null,
      el("div", { classe: "b-mk-aff__corps" }, corps),
      el("div", { classe: "b-mk-aff__bas" }, [
        el("div", {}, [el("p", { classe: "b-mk-aff__invite", texte: "Commandez en scannant" }), el("p", { classe: "b-mk-aff__coord", texte: telResto() + " · " + adresseResto() })]),
        qrNoeud()
      ])
    ]);
  }
  function imprimer(noeud, titre) {
    var w = racine.open("", "_blank");
    if (!w) { B.toast("Le navigateur a bloqué la fenêtre d'impression : autorisez-la pour ce site.", { type: "alerte" }); return; }
    var d = w.document;
    d.title = titre;
    Array.prototype.slice.call(doc.querySelectorAll('link[rel="stylesheet"]')).forEach(function (l) {
      var c = d.createElement("link"); c.rel = "stylesheet"; c.href = l.href; d.head.appendChild(c);
    });
    var st = d.createElement("style"); st.textContent = "html,body{background:#fff;margin:0}body{padding:0}@page{size:A4;margin:0}.b-mk-aff{width:210mm;height:297mm;box-shadow:none;border-radius:0}.b-mk-calque{outline:none!important}"; d.head.appendChild(st);
    var copie = d.importNode(noeud, true);
    Array.prototype.forEach.call(copie.querySelectorAll("[data-b-selection]"), function (n) { n.removeAttribute("data-b-selection"); n.removeAttribute("tabindex"); });
    d.body.appendChild(copie);
    function pret() {
      var images = Array.prototype.slice.call(d.images), debut = Date.now();
      function attendreImages() {
        if (images.every(function (i) { return i.complete; }) || Date.now() - debut > 8000) {
          if (images.some(function (i) { return !i.naturalWidth; })) {
            B.toast("Une image n'a pas chargé. Vérifiez le visuel avant de l'imprimer.", { type: "alerte" });
            w.close(); return;
          }
          try { w.focus(); w.print(); } catch (e) { /* fenêtre fermée */ }
        } else { racine.setTimeout(attendreImages, 150); }
      }
      racine.setTimeout(attendreImages, 700);
    }
    pret();
  }

  /* ---------------------------------------------------------------------
     3. Pages
     ------------------------------------------------------------------- */
  function pageIdees(zone) {
    Log.poserFil([{ libelle: "Marketing", href: "#/marketing" }, { libelle: "Atelier" }]);
    var liste = idees(), filtre = "tous", galerie = el("div", { classe: "b-mk-galerie", "data-b-mk-galerie": "" });
    var filtres = el("div", { classe: "b-mk-filtres", role: "group", "aria-label": "Objectif des visuels" });
    function remplir() {
      galerie.textContent = "";
      VISUELS.filter(function (v) { return filtre === "tous" || v.objectif === filtre; }).forEach(function (v) {
        var carteVisuelle = el("button", { type: "button", classe: "b-mk-modele", "data-b-mk-modele": v.id, "aria-label": "Personnaliser " + v.nom }, [
          vignette(v), el("span", { classe: "b-mk-modele__bas" }, [el("strong", { texte: v.nom }), el("span", { texte: "Personnaliser →" })])
        ]);
        carteVisuelle.addEventListener("click", protege("modèle marketing", function () { choisirVisuel(v); }));
        galerie.appendChild(carteVisuelle);
      });
      Array.prototype.forEach.call(filtres.children, function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-valeur") === filtre ? "true" : "false"); });
    }
    [["tous", "Tous"], ["ventes", "Mettre un plat en avant"], ["fidelite", "Fidéliser"], ["carte", "Présenter la carte"]].forEach(function (f) {
      var b = el("button", { type: "button", "data-valeur": f[0], texte: f[1] });
      b.addEventListener("click", function () { filtre = f[0]; remplir(); });
      filtres.appendChild(b);
    });
    zone.appendChild(A.entete("Marketing", "Votre atelier pour attirer et fidéliser vos clients."));
    zone.appendChild(el("section", { classe: "b-mk-hero" }, [
      el("div", { classe: "b-mk-hero__photo", "aria-hidden": "true" }),
      el("div", { classe: "b-mk-hero__contenu" }, [
        el("span", { classe: "b-mk-hero__sur", texte: "PELYO STUDIO  /  MARKETING" }),
        el("h2", { texte: "Donnez faim à vos clients." }),
        el("p", { texte: "Créez un visuel pour votre restaurant à partir de votre carte." }),
        bouton("Créer un visuel", { action: true, test: "mk-studio", fn: function () { choisirVisuel(VISUELS[0]); } }),
        bouton("Voir les campagnes", { fn: function () { Log.naviguer("#/marketing/campagnes"); } })
      ]),
      el("span", { classe: "b-mk-hero__signature", "aria-hidden": "true", texte: "STUDIO / 01" })
    ]));
    zone.appendChild(el("div", { classe: "b-mk-section-titre" }, [
      el("h2", { texte: "Bibliothèque de visuels" }), el("p", { classe: "b-texte-doux", texte: "Choisissez un modèle, puis personnalisez-le dans l'atelier." })
    ]));
    zone.appendChild(filtres);
    zone.appendChild(galerie);
    remplir();
    zone.appendChild(el("div", { classe: "b-mk-section-titre" }, [
      el("h2", { texte: "Suggestions pour votre restaurant" }), el("p", { classe: "b-texte-doux", texte: "À partir des commandes et des clients disponibles." })
    ]));
    zone.appendChild(el("div", { classe: "b-mk-idees", "data-b-mk-idees": String(liste.length) }, liste.map(function (i) {
      return el("section", { classe: "b-carte b-mk-idee", "data-b-mk-idee": i.id }, [
        el("h2", { classe: "b-carte__titre", texte: i.titre }),
        el("p", { classe: "b-carte__texte", texte: i.texte }),
          el("div", { classe: "b-ligne-outils" }, [bouton("Créer l'affiche", { action: true, petit: true, test: "mk-creer-" + i.id, fn: function () {
          enregistrer(i.preset); Log.naviguer("#/marketing/affiches/rapide");
        } }), bouton("Préparer une campagne", { petit: true, fn: function () {
          bus.meta.ecrire("marketing:depart", { nom: i.titre, message: i.preset.offre || i.texte, public: i.id === "retour" ? "relancer" : i.id === "fidele" ? "habitue" : "tous" });
          ouvrirCampagne();
        } })])
      ]);
    })));
    zone.appendChild(el("p", { classe: "b-svc-note", texte: "Données de démonstration. Les SMS de relance restent à brancher." }));
  }

  function pageLibre(zone, b) {
    var c = composition(b), passe = [], futur = [], panneau = el("div", { classe: "b-mk-libre-panneau" });
    var outilActif = outilOuvert; outilOuvert = "modeles";
    var apercu = el("div", { classe: "b-mk-apercu b-mk-libre-apercu", "data-b-mk-apercu": "" });
    var barre = el("div", { classe: "b-mk-barre", role: "toolbar", "aria-label": "Outils de l’affiche" });
    var bibliotheque, observateur, zoom = 100;
    if (!c.calques.some(function (l) { return l.id === selectionLibre; })) {
      var textes = c.calques.filter(function (l) { return l.type === "texte"; }).sort(function (a, b) { return b.taille - a.taille; });
      selectionLibre = textes.length ? textes[0].id : c.calques.length ? c.calques[0].id : "";
    }
    function actif() { return c.calques.filter(function (l) { return l.id === selectionLibre && !l.verrou && !l.masque; })[0]; }
    function sauvegarde() {
      if (!bus.meta.ecrire("marketing:brouillon", b)) { B.toast("Stockage local plein. Votre dernière modification reste à l'écran.", { type: "alerte" }); }
    }
    function nomCalque(l) {
      return !l ? "Aucune sélection" : l.type === "texte" ? "Texte" : l.type === "icone" ? "Décor" : l.type === "qr" ? "Code QR" : l.type === "forme" ? (l.bord ? "Cadre" : "Bandeau") : "Image";
    }
    function dupliquerCalque(l) {
      if (!l) { return; }
      var copie = JSON.parse(JSON.stringify(l)); copie.id = identCalque();
      copie.x = Math.min(100 - copie.largeur, copie.x + 3);
      copie.y = Math.min(100 - (copie.hauteur || 5), copie.y + 3);
      ajouter(copie);
    }
    function icone(nom) {
      var chemins = {
        "Dupliquer": "M8 8h12v12H8z M4 16V4h12", "Supprimer": "M4 7h16 M9 7V4h6v3 M7 7l1 13h8l1-13 M10 10v7 M14 10v7",
        "Devant": "M4 8h11v11H4z M9 4h11v11h-5", "Derrière": "M4 8h11v11H4z M9 4h11v11h-5",
        "Annuler": "M9 5l-5 5 5 5 M4 10h10a5 5 0 0 1 0 10", "Rétablir": "M15 5l5 5-5 5 M20 10H10a5 5 0 0 0 0 10",
        "Imprimer / PDF": "M7 8V3h10v5 M7 17H4V9h16v8h-3 M7 14h10v7H7z",
        "Modèles": "M3 4h8v7H3z M14 4h7v11h-7z M3 14h8v6H3z M14 18h7v2h-7z",
        "Éléments": "M12 3l9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5",
        "Texte": "M4 5h16 M12 5v15 M8 20h8", "Images": "M3 4h18v16H3z M3 16l5-5 4 4 4-6 5 7 M8 8h.1",
        "Offres": "M3 5h9l9 9-7 7-11-11z M8 8h.1", "Décors": "M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z"
      };
      var svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg"), p = doc.createElementNS("http://www.w3.org/2000/svg", "path");
      svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("class", "b-mk-icone");
      p.setAttribute("d", chemins[nom] || ""); svg.appendChild(p); return svg;
    }
    function barreAfficher() {
      var l = actif();
      barre.textContent = "";
      function action(nom, fn, test, disponible) {
        var bt = bouton(nom, { petit: true, test: test, fn: fn });
        bt.insertBefore(icone(nom), bt.firstChild);
        if (disponible === false) { bt.disabled = true; }
        barre.appendChild(bt);
      }
      function transformer(cle, valeur) { if (l) { appliquer(function () { l[cle] = valeur; }, true); } }
      function nombreBarre(nom, cle, min, max, unite) {
        var inp = el("input", { type: "number", min: min, max: max, "aria-label": nom, value: l ? l[cle] : "" });
        inp.disabled = !l;
        inp.addEventListener("change", function () { if (l) { transformer(cle, borne(inp.value, min, max, l[cle])); } });
        return el("label", { classe: "b-mk-barre-champ" }, [el("span", { texte: nom }), inp, el("span", { texte: unite })]);
      }
      barre.appendChild(el("span", { classe: "b-mk-barre-selection", texte: nomCalque(l) }));
      barre.appendChild(nombreBarre("Largeur", "largeur", 3, 100, "%"));
      barre.appendChild(nombreBarre("Rotation", "rotation", -180, 180, "°"));
      action("Dupliquer", function () { dupliquerCalque(l); }, "mk-barre-dupliquer", !!l);
      action("Supprimer", function () { if (l) { appliquer(function () { c.calques.splice(c.calques.indexOf(l), 1); selectionLibre = c.calques.length ? c.calques[c.calques.length - 1].id : ""; }, true); } }, "mk-barre-supprimer", !!l);
      action("Devant", function () { if (l) { appliquer(function () { c.calques.splice(c.calques.indexOf(l), 1); c.calques.push(l); }, true); } }, "mk-barre-devant", !!l);
      action("Derrière", function () { if (l) { appliquer(function () { c.calques.splice(c.calques.indexOf(l), 1); c.calques.unshift(l); }, true); } }, "mk-barre-derriere", !!l);
      action("Annuler", function () { restaurer(passe, futur); }, "mk-barre-annuler", !passe.length ? false : true);
      action("Rétablir", function () { restaurer(futur, passe); }, "mk-barre-retablir", !futur.length ? false : true);
      var choixZoom = el("select", { classe: "b-selection", "aria-label": "Zoom de l’affiche" }, [50, 75, 100, 125, 150, 200].map(function (z) { return el("option", { value: z, texte: z + " %" }); }));
      choixZoom.value = String(zoom);
      choixZoom.addEventListener("change", function () { zoom = Number(choixZoom.value); apercu.style.setProperty("--b-mk-echelle", String(zoom / 100)); photoApercu(); });
      barre.appendChild(choixZoom);
      action("Imprimer / PDF", function () { imprimer(apercu.querySelector(".b-mk-libre"), "Affiche Pelyo"); }, "mk-imprimer", true);
    }
    function poignees(poster, cadre) {
      var contour = el("div", { classe: "b-mk-selection-cadre", "aria-hidden": "true" });
      cadre.appendChild(contour);
      function ajuster() {
        var n = poster.querySelector("[data-b-mk-calque='" + selectionLibre + "']"), l = actif();
        contour.hidden = !n || !l;
        if (!n || !l) { return; }
        contour.setAttribute("data-b-mk-type", l.type);
        contour.style.left = n.offsetLeft + "px"; contour.style.top = n.offsetTop + "px";
        contour.style.width = n.offsetWidth + "px"; contour.style.height = n.offsetHeight + "px";
        contour.style.transform = "rotate(" + (l.rotation || 0) + "deg)";
      }
      function repeindre(n, l) {
        n.style.left = l.x + "%"; n.style.top = l.y + "%"; n.style.width = l.largeur + "%";
        n.style.transform = "rotate(" + (l.rotation || 0) + "deg)";
        if (l.type === "texte") { n.style.fontSize = (l.taille / 4.2) + "cqw"; }
        else { n.style.height = l.hauteur + "%"; }
        ajuster();
      }
      [["nw", -1, -1], ["ne", 1, -1], ["sw", -1, 1], ["se", 1, 1], ["n", 0, -1], ["s", 0, 1], ["w", -1, 0], ["e", 1, 0], ["rotation", 0, 0]].forEach(function (coin) {
        var h = el("button", { type: "button", tabindex: "-1", classe: "b-mk-poignee b-mk-poignee--" + coin[0],
          title: coin[0] === "rotation" ? "Glisser pour tourner" : "Glisser pour redimensionner", "data-b-mk-poignee": coin[0] });
        var depart;
        h.addEventListener("pointerdown", function (e) {
          var l = actif(), n = poster.querySelector("[data-b-mk-calque='" + selectionLibre + "']");
          if (!l || !n || e.button !== 0) { return; }
          e.preventDefault(); e.stopPropagation();
          var r = poster.getBoundingClientRect(), angle = (l.rotation || 0) * Math.PI / 180;
          var w = n.offsetWidth, ht = n.offsetHeight, cx = r.left + n.offsetLeft + w / 2, cy = r.top + n.offsetTop + ht / 2;
          depart = { x: e.clientX, y: e.clientY, l: JSON.parse(JSON.stringify(l)), avant: JSON.stringify(c), n: n, r: r,
            w: w, h: ht, cx: cx, cy: cy, cos: Math.cos(angle), sin: Math.sin(angle), angle: Math.atan2(e.clientY - cy, e.clientX - cx) };
          h.setPointerCapture(e.pointerId);
        });
        h.addEventListener("pointermove", function (e) {
          if (!depart) { return; }
          var d = depart, l = actif(), dx = e.clientX - d.x, dy = e.clientY - d.y;
          if (!l) { return; }
          if (coin[0] === "rotation") {
            var deg = (d.l.rotation || 0) + (Math.atan2(e.clientY - d.cy, e.clientX - d.cx) - d.angle) * 180 / Math.PI;
            if (e.shiftKey) { deg = Math.round(deg / 15) * 15; }
            l.rotation = Math.round(((deg + 540) % 360) - 180);
          } else {
            var localX = dx * d.cos + dy * d.sin, localY = -dx * d.sin + dy * d.cos;
            var w = d.w + coin[1] * localX, ht = d.h + coin[2] * localY;
            if (coin[1] && coin[2] && (l.type === "texte" || ((l.type === "image" || l.type === "qr" || l.type === "icone") && !e.shiftKey))) {
              var facteur = 1 + (localX * coin[1] * d.w + localY * coin[2] * d.h) / Math.max(1, d.w * d.w + d.h * d.h);
              var minimum = l.type === "texte" ? Math.max(3 * d.r.width / 100 / d.w, 8 / d.l.taille) : Math.max(3 * d.r.width / 100 / d.w, 3 * d.r.height / 100 / d.h);
              var maximum = Math.min(d.r.width / d.w, d.r.height / d.h, l.type === "texte" ? 100 / d.l.taille : 100);
              facteur = borne(facteur, minimum, maximum, 1); w = d.w * facteur; ht = d.h * facteur;
              if (l.type === "texte") { l.taille = Math.round(d.l.taille * facteur * 10) / 10; }
            } else {
              w = borne(w, d.r.width * 0.03, d.r.width, d.w);
              ht = borne(ht, d.r.height * (l.type === "forme" ? 0.002 : 0.03), d.r.height, d.h);
            }
            var dcx = coin[1] * (w - d.w) / 2, dcy = coin[2] * (ht - d.h) / 2;
            var gauche = d.cx + dcx * d.cos - dcy * d.sin - w / 2 - d.r.left;
            var haut = d.cy + dcx * d.sin + dcy * d.cos - ht / 2 - d.r.top;
            l.largeur = Math.round(w / d.r.width * 1000) / 10;
            if (l.type !== "texte") { l.hauteur = Math.round(ht / d.r.height * 1000) / 10; }
            l.x = Math.round(borne(gauche / d.r.width * 100, 0, 100 - l.largeur, 0) * 10) / 10;
            l.y = Math.round(borne(haut / d.r.height * 100, 0, 98, 0) * 10) / 10;
          }
          repeindre(d.n, l);
        });
        function terminer() {
          if (!depart) { return; }
          if (depart.avant !== JSON.stringify(c)) { passe.push(depart.avant); if (passe.length > 30) { passe.shift(); } futur = []; sauvegarde(); }
          depart = null; panneauAfficher(); photoApercu();
        }
        h.addEventListener("pointerup", terminer); h.addEventListener("pointercancel", terminer);
        contour.appendChild(h);
      });
      ajuster();
      return ajuster;
    }
    function photoApercu() {
      if (observateur) { observateur.disconnect(); }
      apercu.textContent = "";
      var poster = afficheLibre(c), cadre = el("div", { classe: "b-mk-canevas" });
      cadre.appendChild(poster); apercu.appendChild(cadre);
      var ajuster = poignees(poster, cadre);
      if (racine.ResizeObserver) {
        observateur = new racine.ResizeObserver(ajuster); observateur.observe(poster);
        var selection = poster.querySelector("[data-b-mk-calque='" + selectionLibre + "']");
        if (selection) { observateur.observe(selection); }
      }
      barreAfficher();
      Array.prototype.forEach.call(poster.querySelectorAll("[data-b-mk-calque]"), function (n) {
        var id = n.getAttribute("data-b-mk-calque"), l = c.calques.filter(function (x) { return x.id === id; })[0], depart;
        if (!l) { return; }
        if (l.verrou) { n.setAttribute("aria-label", "Élément verrouillé"); return; }
        n.setAttribute("tabindex", "0");
        n.setAttribute("aria-label", l.type === "texte" ? "Texte : " + l.texte : l.type === "qr" ? "Code QR" : l.type === "forme" ? (l.bord ? "Cadre" : "Bandeau") : "Image");
        if (id === selectionLibre) { n.setAttribute("data-b-selection", "true"); }
        n.addEventListener("pointerdown", function (e) {
          if (e.button !== 0) { return; }
          e.preventDefault();
          selectionLibre = id; outilActif = "composition";
          n.focus({ preventScroll: true });
          var rect = poster.getBoundingClientRect();
          depart = { x: e.clientX, y: e.clientY, gauche: l.x, haut: l.y, avant: JSON.stringify(c), rect: rect };
          n.setPointerCapture(e.pointerId);
          panneauAfficher();
          Array.prototype.forEach.call(poster.querySelectorAll("[data-b-selection]"), function (x) { x.removeAttribute("data-b-selection"); });
          n.setAttribute("data-b-selection", "true");
          ajuster(); barreAfficher(); if (observateur) { observateur.observe(n); }
        });
        n.addEventListener("pointermove", function (e) {
          if (!depart) { return; }
          l.x = borne(depart.gauche + (e.clientX - depart.x) / depart.rect.width * 100, 0, 100 - l.largeur, 0);
          l.y = borne(depart.haut + (e.clientY - depart.y) / depart.rect.height * 100, 0, 97, 0);
          n.style.left = l.x + "%"; n.style.top = l.y + "%";
          ajuster();
        });
        function fin() {
          if (!depart) { return; }
          var modifie = depart.avant !== JSON.stringify(c);
          if (modifie) { passe.push(depart.avant); if (passe.length > 30) { passe.shift(); } futur = []; sauvegarde(); }
          depart = null;
          if (modifie) { panneauAfficher(); photoApercu(); }
        }
        n.addEventListener("pointerup", fin); n.addEventListener("pointercancel", fin);
        if (l.type === "texte") {
          n.addEventListener("dblclick", function () {
            selectionLibre = id; outilActif = "texte"; panneauAfficher();
            var saisie = panneau.querySelector('[aria-label="Texte"]'); if (saisie) { saisie.focus(); saisie.select(); }
          });
        }
        n.addEventListener("keydown", function (e) {
          var directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }, d = directions[e.key];
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
            e.preventDefault(); if (e.shiftKey) { restaurer(futur, passe); } else { restaurer(passe, futur); }
          } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
            e.preventDefault(); dupliquerCalque(l);
          } else if (d) {
            e.preventDefault(); selectionLibre = id;
            appliquer(function () { l.x = borne(l.x + d[0] * (e.shiftKey ? 5 : 1), 0, 100 - l.largeur, 0); l.y = borne(l.y + d[1] * (e.shiftKey ? 5 : 1), 0, 97, 0); }, true);
            var cible = apercu.querySelector('[data-b-mk-calque="' + id + '"]'); if (cible) { cible.focus(); }
          } else if (e.key === "Delete" || e.key === "Backspace") {
            e.preventDefault(); selectionLibre = id; appliquer(function () { c.calques.splice(c.calques.indexOf(l), 1); selectionLibre = c.calques.length ? c.calques[c.calques.length - 1].id : ""; }, true);
          } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectionLibre = id; panneauAfficher(); photoApercu(); }
        });
      });
    }
    function appliquer(fn, refaire) {
      var avant = JSON.stringify(c);
      fn();
      if (avant !== JSON.stringify(c)) { passe.push(avant); if (passe.length > 30) { passe.shift(); } futur = []; sauvegarde(); }
      photoApercu();
      if (refaire) { panneauAfficher(); }
    }
    function restaurer(depuis, vers) {
      if (!depuis.length) { return; }
      vers.push(JSON.stringify(c));
      var ancien = JSON.parse(depuis.pop());
      c.fond = ancien.fond; c.calques = ancien.calques;
      selectionLibre = c.calques.length ? c.calques[c.calques.length - 1].id : "";
      sauvegarde(); panneauAfficher(); photoApercu();
    }
    function ajouter(l) {
      outilActif = "composition";
      appliquer(function () { c.calques.push(l); selectionLibre = l.id; }, true);
      if (panneau.parentNode) { panneau.parentNode.scrollTop = 0; }
    }
    function ajouterImage(src) {
      var image = new racine.Image();
      image.referrerPolicy = "no-referrer";
      image.onload = function () {
        ajouter({ id: identCalque(), type: "image", source: src, x: 10, y: 30, largeur: 55, hauteur: 28, rotation: 0, opacite: 100 });
      };
      image.onerror = function () { B.toast("Impossible de charger cette image. Vérifiez le fichier ou l’adresse.", { type: "alerte" }); };
      image.src = src;
    }
    function champLibre(libelle, type, valeur, fn, options) {
      var input, avantSaisie = null;
      if (type === "select") {
        input = el("select", { classe: "b-selection", "aria-label": libelle }, options.map(function (o) { return el("option", { value: o[0], texte: o[1] }); }));
      } else if (type === "textarea") { input = el("textarea", { classe: "b-saisie", maxlength: "500", "aria-label": libelle }); }
      else { input = el("input", { classe: "b-saisie", type: type, "aria-label": libelle }); }
      input.value = valeur == null ? "" : String(valeur);
      if (type !== "select") {
        input.addEventListener("input", protege(libelle, function () {
          if (avantSaisie === null) { avantSaisie = JSON.stringify(c); }
          fn(input.value); photoApercu();
        }));
      }
      input.addEventListener("change", protege(libelle, function () {
        if (avantSaisie !== null) {
          if (avantSaisie !== JSON.stringify(c)) { passe.push(avantSaisie); if (passe.length > 30) { passe.shift(); } futur = []; sauvegarde(); }
          avantSaisie = null; photoApercu();
        } else { appliquer(function () { fn(input.value); }, false); }
      }));
      return el("label", { classe: "b-mk-libre-champ" }, [el("span", { texte: libelle }), input]);
    }
    function galerieModeles() {
      var details = el("details", { classe: "b-mk-galerie-studio" }), filtres = el("div", { classe: "b-mk-filtres", role: "group", "aria-label": "Catégories de modèles" });
      var grille = el("div", { classe: "b-mk-modeles-studio" }), filtre = "Tous", limite = 24;
      var recherche = el("input", { classe: "b-saisie", type: "search", placeholder: "Rechercher un modèle", "aria-label": "Rechercher un modèle" });
      var statut = el("p", { classe: "b-texte-doux", "aria-live": "polite" });
      var suite = el("button", { type: "button", classe: "b-mk-charger-suite", texte: "Afficher plus de modèles" });
      details.open = true;
      function remplir() {
        var terme = rechercheStudio(recherche.value);
        var choix = modelesStudio.filter(function (m) {
          return (filtre === "Tous" || m.categorie === filtre) && (!terme || rechercheStudio(m.nom + " " + m.categorie + " " + (m.variante ? "Pelyo" : "")).indexOf(terme) >= 0);
        });
        grille.textContent = "";
        choix.slice(0, limite).forEach(function (m) {
          var bt = el("button", { type: "button", classe: "b-mk-modele-studio", "aria-label": "Utiliser le modèle " + m.nom + (m.variante ? " · Pelyo" : ""), "data-b-mk-collection": m.id }, [
            el("span", { classe: "b-mk-miniature", "aria-hidden": "true" }, [afficheLibre(composerDepuisStudio(m))]),
            el("strong", { texte: m.nom }), el("small", { texte: m.categorie + (m.externe ? (m.variante ? " · Pelyo" : " · Original") : " · Pelyo") })
          ]);
          bt.addEventListener("click", function () {
            outilActif = "composition";
            appliquer(function () {
              var nouveau = composerDepuisStudio(m);
              c.fond = nouveau.fond; c.calques = nouveau.calques;
              var premier = c.calques.filter(function (l) { return l.type === "texte" && l.taille >= 29; })[0] || c.calques[0];
              selectionLibre = premier ? premier.id : "";
            }, true);
            if (panneau.parentNode) { panneau.parentNode.scrollTop = 0; }
            B.toast("Modèle chargé. Vous pouvez annuler ce changement.");
          });
          grille.appendChild(bt);
        });
        statut.textContent = choix.length ? Math.min(limite, choix.length) + " sur " + choix.length + " modèles" : "Aucun modèle ne correspond.";
        suite.hidden = limite >= choix.length;
        Array.prototype.forEach.call(filtres.children, function (x) { x.setAttribute("aria-pressed", x.textContent === filtre ? "true" : "false"); });
      }
      ["Tous", "Offres", "Produits", "Cartes"].forEach(function (nom) {
        var bt = el("button", { type: "button", texte: nom });
        bt.addEventListener("click", function () { filtre = nom; limite = 24; remplir(); }); filtres.appendChild(bt);
      });
      recherche.addEventListener("input", function () { limite = 24; remplir(); });
      suite.addEventListener("click", function () { limite += 24; remplir(); });
      details.appendChild(el("summary", { texte: "Bibliothèque de modèles · " + modelesStudio.length + " visuels" }));
      details.appendChild(el("p", { classe: "b-texte-doux", texte: "Modèles choisis pour un snack, en palette Pelyo. Choisir un modèle remplace le visuel ; Annuler le restaure." }));
      details.appendChild(recherche); details.appendChild(filtres); details.appendChild(statut); details.appendChild(grille); details.appendChild(suite);
      details.appendChild(el("p", { classe: "b-svc-note", texte: "Compositions adaptées de Paperlume et pictogrammes Tabler Icons, sous licence MIT." }));
      remplir(); return details;
    }
    function galerieDecors() {
      var section = el("section", { classe: "b-carte b-svc-bloc", "data-b-mk-outil": "decors" });
      var recherche = el("input", { classe: "b-saisie", type: "search", placeholder: "Rechercher un décor", "aria-label": "Rechercher un décor" });
      var groupe = el("select", { classe: "b-selection", "aria-label": "Catégorie de décors" }, ["Tous", "Cuisine", "Promotions", "Décoration", "Cadres et formes", "Services", "Fêtes"].map(function (g) {
        return el("option", { value: g, texte: g });
      }));
      var grille = el("div", { classe: "b-mk-decors" }), statut = el("p", { classe: "b-texte-doux", "aria-live": "polite" });
      var suite = el("button", { type: "button", classe: "b-mk-charger-suite", texte: "Afficher plus de décors" }), limite = 36;
      var noms = { burger: "Burger", pizza: "Pizza", soup: "Soupe", coffee: "Café", cake: "Gâteau", heart: "Cœur", star: "Étoile", sparkles: "Étincelles", gift: "Cadeau", flame: "Flamme", bolt: "Éclair", flower: "Fleur", leaf: "Feuille", tag: "Étiquette", ticket: "Ticket", crown: "Couronne", diamond: "Diamant", circle: "Cercle", square: "Carré", "chef-hat": "Toque", "tools-kitchen-2": "Ustensiles", "map-pin": "Lieu", phone: "Téléphone", clock: "Horloge", calendar: "Calendrier", wine: "Vin", beer: "Bière", bread: "Pain", egg: "Œuf", fish: "Poisson" };
      var mots = { apple: "Pomme", avocado: "Avocat", banana: "Banane", bowl: "Bol", candy: "Bonbon", carrot: "Carotte", cherry: "Cerise", cookie: "Cookie", cup: "Tasse", egg: "Œuf", grape: "Raisin", lemon: "Citron", milk: "Lait", mushroom: "Champignon", pepper: "Poivre", salad: "Salade", sushi: "Sushi", steak: "Steak", pasta: "Pâtes", grill: "Grill", meat: "Viande", tea: "Thé", mug: "Mug", glass: "Verre", full: "Plein", cocktail: "Cocktail", utensils: "Ustensiles", basket: "Panier", cash: "Espèces", coin: "Pièce", receipt: "Reçu", discount: "Réduction", percentage: "Pourcentage", shopping: "Achats", sale: "Promotion", award: "Récompense", rosette: "Rosette", confetti: "Confettis", fireworks: "Feu d’artifice", flower: "Fleur", plant: "Plante", sun: "Soleil", moon: "Lune", triangle: "Triangle", rectangle: "Rectangle", oval: "Ovale", frame: "Cadre", border: "Bordure", shape: "Forme", line: "Ligne", polygon: "Polygone", minus: "Moins", plus: "Plus", truck: "Camion", bike: "Vélo", delivery: "Livraison", map: "Carte", pin: "Repère", calendar: "Calendrier", time: "Heure", building: "Bâtiment", store: "Boutique", table: "Table", parking: "Parking", users: "Personnes", gift: "Cadeau", party: "Fête", candle: "Bougie", music: "Musique", stars: "Étoiles", sparkle: "Éclat", bit: "Détail", check: "Validation", cancel: "Annulation", off: "Désactivé", rate: "Rythme", search: "Recherche", share: "Partage", broken: "Brisé", down: "Bas", up: "Haut", bitcoin: "Bitcoin", banknote: "Billet", key: "Clé", heart: "Cœur", star: "Étoile", bolt: "Éclair", leaf: "Feuille", flower: "Fleur" };
      function nomDecor(i) {
        if (noms[i.id]) { return noms[i.id]; }
        return i.id.split("-").map(function (mot) { return mots[mot] || mot; }).join(" · ");
      }
      function remplir() {
        var terme = rechercheStudio(recherche.value);
        var choix = bibliothequeExterne.icones.filter(function (i) {
          return (groupe.value === "Tous" || i.groupe === groupe.value) && (!terme || rechercheStudio(nomDecor(i) + " " + i.nom + " " + i.groupe).indexOf(terme) >= 0);
        });
        grille.textContent = "";
        choix.slice(0, limite).forEach(function (i) {
          var bt = el("button", { type: "button", title: nomDecor(i), "aria-label": "Ajouter le décor " + nomDecor(i), "data-b-mk-decor": i.id }, [
            noeudIconeStudio(i.id), el("small", { texte: nomDecor(i) })
          ]);
          bt.addEventListener("click", function () {
            ajouter({ id: identCalque(), type: "icone", icone: i.id, couleur: "#ad390c", x: 38, y: 40, largeur: 24, hauteur: 17, rotation: 0, opacite: 100 });
          }); grille.appendChild(bt);
        });
        statut.textContent = choix.length ? Math.min(limite, choix.length) + " sur " + choix.length + " décors" : "Aucun décor ne correspond.";
        suite.hidden = limite >= choix.length;
      }
      recherche.addEventListener("input", function () { limite = 36; remplir(); });
      groupe.addEventListener("change", function () { limite = 36; remplir(); });
      suite.addEventListener("click", function () { limite += 36; remplir(); });
      section.appendChild(el("h2", { classe: "b-carte__titre", texte: "Décors et pictogrammes" }));
      section.appendChild(recherche); section.appendChild(groupe); section.appendChild(statut); section.appendChild(grille); section.appendChild(suite);
      remplir(); return section;
    }
    function outilOffre() {
      var produits = carte(), choix = el("select", { classe: "b-selection", "aria-label": "Produit de l’offre" }, produits.map(function (p, i) {
        return el("option", { value: String(i), texte: p.nom + " · " + prixTexte(p.prix) });
      }));
      var remise = el("input", { classe: "b-saisie", type: "number", min: "1", max: "99", value: "20", "aria-label": "Réduction en pourcentage" });
      var resultat = el("p", { classe: "b-texte-doux", "aria-live": "polite" });
      function calculer() {
        var p = produits[Number(choix.value)], pourcent = Number(remise.value);
        if (!p || !isFinite(pourcent) || pourcent < 1 || pourcent > 99 || Math.floor(pourcent) !== pourcent) { return null; }
        return { produit: p, taux: pourcent, prix: Math.round(p.prix * (100 - pourcent) / 100) };
      }
      function apercuOffre() { var r = calculer(); resultat.textContent = r ? prixTexte(r.produit.prix) + " → " + prixTexte(r.prix) : "Choisissez un produit et une réduction de 1 à 99 %."; }
      choix.addEventListener("change", apercuOffre); remise.addEventListener("input", apercuOffre); apercuOffre();
      return el("section", { classe: "b-carte b-svc-bloc b-mk-outil-offre" }, [
        el("h2", { classe: "b-carte__titre", texte: "Créer une offre" }),
        el("label", { classe: "b-mk-libre-champ" }, [el("span", { texte: "Produit de la carte" }), choix]),
        el("label", { classe: "b-mk-libre-champ" }, [el("span", { texte: "Réduction (%)" }), remise]), resultat,
        bouton("Ajouter l’offre au visuel", { petit: true, test: "mk-ajouter-offre", fn: function () {
          var r = calculer();
          if (!r) { B.toast("Indiquez une réduction valide.", { type: "alerte" }); return; }
          outilActif = "composition";
          appliquer(function () {
            var l = nouveauTexte(c), ancien = calqueTexte("Au lieu de " + prixTexte(r.produit.prix), 8, Math.min(87, l.y + 6), 15);
            l.texte = r.produit.nom + " · −" + r.taux + " %\n" + prixTexte(r.prix);
            l.y = Math.min(80, l.y); ancien.y = l.y + 11; ancien.barre = true;
            l.taille = 22; l.gras = true; l.couleur = "#ad390c"; c.calques.push(l, ancien); selectionLibre = l.id;
          }, true);
        } })
      ]);
    }
    var decorsBibliotheque = null;
    function panneauAfficher() {
      panneau.textContent = "";
      var l = actif();
      function boutonLibre(nom, fn, test, action) { return bouton(nom, { petit: true, action: !!action, test: test, fn: fn }); }
      var navigation = el("div", { classe: "b-mk-outils-studio", role: "group", "aria-label": "Outils du studio" });
      panneau.appendChild(navigation);
      [["modeles", "Modèles"], ["decors", "Décors"], ["composition", "Éléments"], ["texte", "Texte"], ["images", "Images"], ["offres", "Offres"]].forEach(function (o) {
        var bt = el("button", { type: "button", "aria-pressed": outilActif === o[0] ? "true" : "false", "data-b-mk-onglet": o[0], texte: o[1] });
        bt.insertBefore(icone(o[1]), bt.firstChild);
        bt.addEventListener("click", function () { outilActif = o[0]; panneauAfficher(); if (panneau.parentNode) { panneau.parentNode.scrollTop = 0; } }); navigation.appendChild(bt);
      });
      function filtrerOutils() {
        Array.prototype.forEach.call(panneau.querySelectorAll("[data-b-mk-outil]"), function (n) {
          n.hidden = n.getAttribute("data-b-mk-outil").split(" ").indexOf(outilActif) < 0;
        });
      }
      if (!bibliotheque) { bibliotheque = galerieModeles(); }
      panneau.appendChild(el("section", { classe: "b-mk-bibliotheque-laterale", "data-b-mk-outil": "modeles" }, [el("h2", { texte: "Bibliothèque de modèles" }), bibliotheque]));
      if (!decorsBibliotheque) { decorsBibliotheque = galerieDecors(); }
      panneau.appendChild(decorsBibliotheque);
      panneau.appendChild(el("section", { classe: "b-carte b-svc-bloc", "data-b-mk-outil": "texte" }, [
        el("h2", { classe: "b-carte__titre", texte: "Ajouter du texte" }),
        el("div", { classe: "b-mk-styles" }, [["Titre", 36], ["Sous-titre", 22], ["Corps de texte", 16]].map(function (s) {
          return boutonLibre(s[0], function () { var t = nouveauTexte(c); t.texte = s[0]; t.taille = s[1]; t.gras = s[1] > 20; ajouter(t); }, "mk-texte-" + s[1]);
        }))
      ]));
      panneau.appendChild(el("section", { classe: "b-carte b-svc-bloc", "data-b-mk-outil": "composition" }, [
        el("h2", { classe: "b-carte__titre", texte: "Composition" }),
        el("div", { classe: "b-ligne-outils" }, [
          boutonLibre("Ajouter une zone de texte", function () { ajouter(nouveauTexte(c)); }, "mk-ajouter-texte", true),
          boutonLibre("Ajouter un QR code", function () { ajouter({ id: identCalque(), type: "qr", x: 70, y: 80, largeur: 20, hauteur: 14, rotation: 0, opacite: 100 }); }, "mk-ajouter-qr"),
          boutonLibre("Ajouter un bandeau", function () { ajouter({ id: identCalque(), type: "forme", x: 8, y: 72, largeur: 84, hauteur: 8, couleur: "#ad390c", arrondi: 3, rotation: 0, opacite: 100 }); }, "mk-ajouter-bandeau"),
          boutonLibre("Ajouter un cadre", function () { ajouter({ id: identCalque(), type: "forme", x: 5, y: 3, largeur: 90, hauteur: 94, couleur: "#ad390c", arrondi: 3, bord: true, rotation: 0, opacite: 100 }); }, "mk-ajouter-cadre"),
          boutonLibre("Annuler", function () { restaurer(passe, futur); }, "mk-annuler"),
          boutonLibre("Rétablir", function () { restaurer(futur, passe); }, "mk-retablir")
        ]),
        champLibre("Couleur du fond", "color", c.fond, function (v) { c.fond = v; })
      ]));
      var offre = outilOffre(); offre.setAttribute("data-b-mk-outil", "offres"); panneau.appendChild(offre);
      var fichier = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp", "aria-label": "Importer une image", "data-b-mk-fichier": "" });
      fichier.addEventListener("change", function () {
        var f = fichier.files && fichier.files[0];
        if (!f) { return; }
        if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 1500000) { B.toast("Choisissez une image PNG, JPEG ou WebP de moins de 1,5 Mo.", { type: "alerte" }); return; }
        var lecteur = new racine.FileReader();
        lecteur.onload = function () {
          var src = String(lecteur.result || "");
          if (!sourceImageValide(src) || JSON.stringify(c).length + src.length > 4000000) { B.toast("Image trop volumineuse pour le stockage local.", { type: "alerte" }); return; }
          ajouterImage(src);
        };
        lecteur.onerror = function () { B.toast("Impossible de lire cette image.", { type: "alerte" }); };
        lecteur.readAsDataURL(f);
      });
      var url = el("input", { classe: "b-saisie", type: "url", placeholder: "https://…", "aria-label": "Adresse de l'image" });
      var sectionImage = el("section", { classe: "b-carte b-svc-bloc", "data-b-mk-outil": "images" }, [
        el("h2", { classe: "b-carte__titre", texte: "Ajouter une image" }),
        el("div", { classe: "b-mk-photos", role: "group", "aria-label": "Photos de la bibliothèque" }, PHOTOS.map(function (p) {
          var bt = el("button", { type: "button", "aria-label": "Ajouter " + p[1], title: p[1] }, [el("img", { src: photoUrl(p[0]), alt: "" })]);
          bt.addEventListener("click", function () { ajouterImage(photoUrl(p[0])); });
          return bt;
        })), fichier,
        el("p", { classe: "b-svc-note", texte: "Une adresse externe charge l'image depuis le site indiqué. Le navigateur lui enverra une requête." }),
        url, boutonLibre("Charger depuis l’adresse", function () {
          var src = urlImage(url.value);
          if (!src) { B.toast("Indiquez une adresse HTTPS publique valide.", { type: "alerte" }); return; }
          ajouterImage(src);
        }, "mk-image-url")
      ]);
      panneau.appendChild(sectionImage);
      var liste = el("div", { classe: "b-mk-calques", role: "group", "aria-label": "Éléments du visuel" });
      c.calques.slice().reverse().forEach(function (x) {
        var nom = x.type === "texte" ? (x.texte || "Texte").slice(0, 35) : x.type === "icone" ? "Décor · " + x.icone : x.type === "qr" ? "Code QR" : x.type === "forme" ? (x.bord ? "Cadre" : "Bandeau") : "Image";
        var bt = el("button", { type: "button", "aria-pressed": x.id === selectionLibre ? "true" : "false", texte: nom, "data-b-mk-calque-choix": x.id });
        bt.disabled = !!x.verrou || !!x.masque;
        bt.addEventListener("click", function () { selectionLibre = x.id; panneauAfficher(); photoApercu(); });
        var visible = el("button", { type: "button", "data-b-mk-visibilite": x.id, "aria-label": (x.masque ? "Afficher " : "Masquer ") + nom, title: x.masque ? "Afficher" : "Masquer", texte: x.masque ? "Afficher" : "Masquer" });
        var verrou = el("button", { type: "button", "data-b-mk-verrouiller": x.id, "aria-label": (x.verrou ? "Déverrouiller " : "Verrouiller ") + nom, title: x.verrou ? "Déverrouiller" : "Verrouiller", texte: x.verrou ? "Ouvrir" : "Bloquer" });
        visible.addEventListener("click", function () {
          appliquer(function () { x.masque = !x.masque; if (selectionLibre === x.id && x.masque) { selectionLibre = ""; } }, true);
        });
        verrou.addEventListener("click", function () {
          appliquer(function () { x.verrou = !x.verrou; if (selectionLibre === x.id && x.verrou) { selectionLibre = ""; } }, true);
        });
        liste.appendChild(el("div", { classe: "b-mk-calque-ligne" }, [bt, visible, verrou]));
      });
      var sectionListe = el("section", { classe: "b-carte b-svc-bloc", "data-b-mk-outil": "composition" }, [el("h2", { classe: "b-carte__titre", texte: "Éléments" }), liste]);
      panneau.appendChild(sectionListe);
      panneau.insertBefore(sectionListe, sectionImage);
      if (!l) { filtrerOutils(); return; }
      var reglages = el("section", { classe: "b-carte b-svc-bloc", "data-b-mk-outil": l.type === "texte" ? "composition texte" : "composition" }, [el("h2", { classe: "b-carte__titre", texte: "Réglages de l’élément" })]);
      function mod(cle) { return function (v) { l[cle] = v; }; }
      function nombre(cle, libelle, min, max) {
        var ch = champLibre(libelle, "number", l[cle], function (v) { l[cle] = borne(v, min, max, l[cle]); });
        var inp = ch.querySelector("input"); inp.min = min; inp.max = max;
        return ch;
      }
      if (l.type === "texte") {
        reglages.appendChild(el("div", { classe: "b-mk-styles", role: "group", "aria-label": "Styles d’écriture" }, [
          ["Titre", 36, true, "impact"], ["Sous-titre", 22, true, "inter"], ["Prix", 28, true, "inter"], ["Texte", 16, false, "serif"]
        ].map(function (s) {
          return boutonLibre(s[0], function () {
            appliquer(function () { l.taille = s[1]; l.gras = s[2]; l.police = s[3]; }, true);
          }, "mk-style-" + s[0].toLowerCase());
        })));
        reglages.appendChild(champLibre("Texte", "textarea", l.texte, mod("texte")));
        reglages.appendChild(champLibre("Police", "select", l.police, mod("police"), POLICES));
        reglages.appendChild(champLibre("Couleur du texte", "color", l.couleur, mod("couleur")));
        reglages.appendChild(el("div", { classe: "b-mk-palette", role: "group", "aria-label": "Couleurs rapides" }, [
          ["#2a1a10", "Brun"], ["#b3470e", "Orange"], ["#ffffff", "Blanc"], ["#111111", "Noir"]
        ].map(function (p) {
          var bt = el("button", { type: "button", title: p[1], "aria-label": p[1], style: { "background-color": p[0] } });
          bt.addEventListener("click", function () { appliquer(function () { l.couleur = p[0]; }, true); });
          return bt;
        })));
        var fondTexte = el("input", { type: "checkbox" }); fondTexte.checked = !!l.fondTexte;
        fondTexte.addEventListener("change", function () {
          appliquer(function () { l.fondTexte = fondTexte.checked ? "#fffaf3" : ""; }, true);
        });
        reglages.appendChild(el("label", { classe: "b-mk-plat" }, [fondTexte, el("span", { texte: "Fond du texte" })]));
        if (l.fondTexte) { reglages.appendChild(champLibre("Couleur du fond du texte", "color", l.fondTexte, mod("fondTexte"))); }
        reglages.appendChild(nombre("taille", "Taille du texte", 8, 100));
        reglages.appendChild(nombre("espacement", "Espacement des lettres", -2, 12));
        reglages.appendChild(nombre("interligne", "Interligne", 0.8, 2.5));
        reglages.appendChild(champLibre("Alignement", "select", l.alignement, mod("alignement"), [["left", "Gauche"], ["center", "Centre"], ["right", "Droite"]]));
        [["gras", "Gras"], ["italique", "Italique"], ["souligne", "Souligné"], ["barre", "Barré"], ["majuscules", "Majuscules"], ["ombre", "Ombre"]].forEach(function (o) {
          var cb = el("input", { type: "checkbox" }); cb.checked = !!l[o[0]];
          cb.addEventListener("change", function () { appliquer(function () { l[o[0]] = cb.checked; }, false); });
          reglages.appendChild(el("label", { classe: "b-mk-plat" }, [cb, el("span", { texte: o[1] })]));
        });
      } else {
        reglages.appendChild(nombre("hauteur", "Hauteur (%)", l.type === "forme" ? 0.2 : 3, 100));

        if (l.type === "forme") {
          reglages.appendChild(champLibre("Couleur de la forme", "color", l.couleur, mod("couleur")));
          reglages.appendChild(champLibre("Forme", "select", l.figure || "rect", mod("figure"), [["rect", "Rectangle"], ["ellipse", "Ellipse"], ["triangle", "Triangle"], ["diamond", "Losange"]]));
          reglages.appendChild(nombre("epaisseur", "Épaisseur du contour", 1, 12));
          var bord = el("input", { type: "checkbox" }); bord.checked = !!l.bord;
          bord.addEventListener("change", function () { appliquer(function () { l.bord = bord.checked; }, false); });
          reglages.appendChild(el("label", { classe: "b-mk-plat" }, [bord, el("span", { texte: "Contour uniquement" })]));
        }
        if (l.type === "icone") { reglages.appendChild(champLibre("Couleur du décor", "color", l.couleur, mod("couleur"))); }
        if (l.type === "image") {
          reglages.appendChild(nombre("luminosite", "Luminosité (%)", 50, 150));
          reglages.appendChild(nombre("contraste", "Contraste (%)", 50, 150));
          [["miroirX", "Miroir horizontal"], ["miroirY", "Miroir vertical"], ["gris", "Niveaux de gris"]].forEach(function (o) {
            var cb = el("input", { type: "checkbox" }); cb.checked = !!l[o[0]];
            cb.addEventListener("change", function () { appliquer(function () { l[o[0]] = cb.checked; }, false); });
            reglages.appendChild(el("label", { classe: "b-mk-plat" }, [cb, el("span", { texte: o[1] })]));
          });
          reglages.appendChild(champLibre("Ajustement", "select", l.ajustement || "cover", mod("ajustement"), [["cover", "Remplir"], ["contain", "Image entière"]]));
        }
        if (l.type === "forme" || l.type === "image") { reglages.appendChild(nombre("arrondi", "Arrondi (px)", 0, 20)); }
      }
      reglages.appendChild(nombre("opacite", "Opacité (%)", 10, 100));
      reglages.appendChild(nombre("largeur", "Largeur (%)", 3, 100));
      reglages.appendChild(nombre("rotation", "Rotation (°)", -180, 180));
      reglages.appendChild(nombre("x", "Position horizontale (%)", 0, 98));
      reglages.appendChild(nombre("y", "Position verticale (%)", 0, 98));
      function aligner(direction) {
        var n = apercu.querySelector(".b-mk-canevas [data-b-mk-calque='" + l.id + "']"), papier = apercu.querySelector(".b-mk-canevas");
        var hauteur = n && papier && papier.offsetHeight ? n.offsetHeight / papier.offsetHeight * 100 : Number(l.hauteur) || 5;
        appliquer(function () {
          if (direction === "gauche") { l.x = 0; }
          if (direction === "centre") { l.x = (100 - l.largeur) / 2; }
          if (direction === "droite") { l.x = 100 - l.largeur; }
          if (direction === "haut") { l.y = 0; }
          if (direction === "milieu") { l.y = borne((100 - hauteur) / 2, 0, 98, 0); }
          if (direction === "bas") { l.y = borne(100 - hauteur, 0, 98, 0); }
        }, true);
      }
      reglages.appendChild(el("div", { classe: "b-mk-styles", role: "group", "aria-label": "Aligner sur l’affiche" }, [
        ["gauche", "À gauche"], ["centre", "Au centre"], ["droite", "À droite"], ["haut", "En haut"], ["milieu", "Au milieu"], ["bas", "En bas"]
      ].map(function (a) {
        return boutonLibre(a[1], function () { aligner(a[0]); }, "mk-aligner-" + a[0]);
      })));
      reglages.appendChild(el("div", { classe: "b-ligne-outils" }, [
        boutonLibre("Dupliquer", function () { dupliquerCalque(l); }, "mk-dupliquer"),
        boutonLibre("Devant", function () { appliquer(function () { c.calques.splice(c.calques.indexOf(l), 1); c.calques.push(l); }, true); }, "mk-devant"),
        boutonLibre("Derrière", function () { appliquer(function () { c.calques.splice(c.calques.indexOf(l), 1); c.calques.unshift(l); }, true); }, "mk-derriere"),
        boutonLibre("Supprimer", function () { appliquer(function () { c.calques.splice(c.calques.indexOf(l), 1); selectionLibre = c.calques.length ? c.calques[c.calques.length - 1].id : ""; }, true); }, "mk-supprimer")
      ]));
      panneau.insertBefore(reglages, sectionListe);
      filtrerOutils();
    }
    Log.poserFil([{ libelle: "Marketing", href: "#/marketing" }, { libelle: "Affiches et prospectus" }]);
    zone.appendChild(A.entete("Studio de prospectus", "Sélectionnez un élément sur l’affiche pour le déplacer, le redimensionner ou le tourner."));
    zone.appendChild(el("div", { classe: "b-mk-espace-editeur" }, [
      barre, el("div", { classe: "b-mk-espace-travail" }, [el("aside", { classe: "b-mk-volet", "aria-label": "Bibliothèque et réglages" }, [panneau]), apercu])
    ]));
    panneauAfficher(); photoApercu();
  }
  function pageAffiches(zone, rapide) {
    Log.poserFil([{ libelle: "Marketing", href: "#/marketing" }, { libelle: "Affiches et prospectus" }]);
    var b = brouillon(), apercu = el("div", { classe: "b-mk-apercu", "data-b-mk-apercu": "" });
    if (!rapide && !b.composition) {
      if (!bus.meta.lire("marketing:brouillon", null)) { b.composition = composerModele(COLLECTION[0]); }
      else { composition(b); }
    }
    if (b.composition) { pageLibre(zone, b); return; }
    function maj(sansEcrire) { if (!sansEcrire) { enregistrer(b); } apercu.innerHTML = ""; apercu.appendChild(affiche(b)); }
    function champ(libelle, cle, max, test) {
      var inp = el("input", { classe: "b-saisie", type: "text", maxlength: String(max), "aria-label": libelle, "data-b-mk-champ": test });
      inp.value = b[cle] || "";
      inp.addEventListener("input", protege("affiche " + cle, function () { b[cle] = inp.value; maj(); }));
      return el("div", { classe: "b-fiche__champ" }, [el("label", { classe: "b-fiche__libelle", texte: libelle }), el("div", { classe: "b-fiche__valeur" }, [inp])]);
    }
    var modeles = el("div", { classe: "b-segments", role: "group", "aria-label": "Modèle d'affiche", "data-b-mk-modeles": "" }, MODELES.map(function (m) {
      var bt = el("button", { type: "button", "aria-pressed": b.modele === m[0] ? "true" : "false", "data-valeur": m[0], texte: m[1] });
      bt.addEventListener("click", protege("modèle d'affiche", function () {
        b.modele = m[0];
        if (m[0] === "fidelite" && (!b.titre || b.titre === "Notre carte")) { b.titre = "Votre carte de fidélité"; b.sousTitre = "Un tampon à chaque commande"; b.offre = "La 10e offerte"; }
        if (m[0] === "carte" && !b.titre) { b.titre = "Notre carte"; }
        enregistrer(b); Log.rendre();
      }));
      return bt;
    }));
    var styles = el("div", { classe: "b-mk-styles", role: "group", "aria-label": "Habillage du visuel" });
    [["", "Classique"]].concat(VISUELS.map(function (v) { return [v.id, v.nom]; })).forEach(function (s) {
      var bt = el("button", { type: "button", "data-b-mk-style": s[0], "aria-pressed": (b.habillage || "") === s[0] ? "true" : "false", texte: s[1] });
      bt.addEventListener("click", protege("habillage", function () {
        b.habillage = s[0];
        if (s[0]) { b.photo = visuelDe(s[0]).photo; }
        Array.prototype.forEach.call(styles.children, function (x) { x.setAttribute("aria-pressed", x === bt ? "true" : "false"); });
        actualiserPhotos();
        maj();
      }));
      styles.appendChild(bt);
    });
    var photos = el("div", { classe: "b-mk-photos", role: "group", "aria-label": "Photo du visuel" });
    function actualiserPhotos() {
      var active = b.habillage ? (photoValide(b.photo) ? b.photo : photoProduit(b.titre, visuelDe(b.habillage).photo)) : "";
      Array.prototype.forEach.call(photos.children, function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-b-mk-photo") === active ? "true" : "false"); });
    }
    PHOTOS.forEach(function (p) {
      var bt = el("button", { type: "button", "data-b-mk-photo": p[0], "aria-label": p[1], title: p[1] }, [el("img", { src: photoUrl(p[0]), alt: "" })]);
      bt.addEventListener("click", protege("photo", function () {
        b.photo = p[0];
        if (!b.habillage) { b.habillage = "vedette"; }
        Array.prototype.forEach.call(styles.children, function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-b-mk-style") === b.habillage ? "true" : "false"); });
        actualiserPhotos(); maj();
      }));
      photos.appendChild(bt);
    });
    actualiserPhotos();
    var choix = el("div", { classe: "b-mk-plats", "data-b-mk-plats": "" }, carte().map(function (p) {
      var cb = el("input", { type: "checkbox", "data-b-mk-plat": p.nom, "aria-label": p.nom });
      cb.checked = (b.plats || []).indexOf(p.nom) >= 0;
      cb.addEventListener("change", protege("plat d'affiche", function () {
        var l = (b.plats || []).filter(function (n) { return n !== p.nom; });
        if (cb.checked) { if (l.length >= MAX_PLATS) { cb.checked = false; B.toast("Huit plats au maximum sur une affiche.", { type: "alerte" }); return; } l.push(p.nom); }
        b.plats = l; maj();
      }));
      return el("label", { classe: "b-mk-plat" }, [cb, el("span", { texte: p.nom }), el("span", { classe: "b-texte-doux", texte: prixTexte(p.prix) })]);
    }));
    zone.appendChild(A.entete("Affiches et prospectus", "Une affiche A4 avec votre carte, vos prix et un QR code pour commander. Elle se met à jour sous vos yeux."));
    zone.appendChild(el("div", { classe: "b-mk-atelier" }, [
      el("div", { classe: "b-mk-reglages" }, [
        el("section", { classe: "b-carte b-svc-bloc" }, [el("h2", { classe: "b-carte__titre", texte: "Personnalisation libre" }),
          bouton("Ouvrir la bibliothèque de prospectus", { action: true, test: "mk-studio-modeles", fn: function () {
            outilOuvert = "modeles"; composition(b); enregistrer(b); Log.rendre();
          } }),
          bouton("Ajouter une zone de texte", { action: true, test: "mk-libre-texte", fn: function () {
            var c = composition(b), l = nouveauTexte(c); c.calques.push(l); selectionLibre = l.id; outilOuvert = "composition"; enregistrer(b); Log.rendre();
          } }),
          bouton("Ajouter une image", { test: "mk-libre-image", fn: function () {
            outilOuvert = "images"; composition(b); enregistrer(b); Log.rendre();
            racine.setTimeout(function () { var f = doc.querySelector("[data-b-mk-fichier]"); if (f) { f.focus(); } }, 100);
          } }),
          bouton("Ouvrir l’éditeur libre", { test: "mk-libre", fn: function () { composition(b); enregistrer(b); Log.rendre(); } })]),
        el("section", { classe: "b-carte b-svc-bloc" }, [el("h2", { classe: "b-carte__titre", texte: "Modèle" }), modeles]),
        el("section", { classe: "b-carte b-svc-bloc" }, [el("h2", { classe: "b-carte__titre", texte: "Habillage Studio" }), styles, photos]),
        el("section", { classe: "b-carte b-svc-bloc" }, [el("h2", { classe: "b-carte__titre", texte: "Textes" }), el("div", { classe: "b-fiche__grille" }, [
          champ("Titre", "titre", 40, "titre"), champ("Sous-titre", "sousTitre", 70, "sous-titre"), champ("Offre ou message", "offre", 90, "offre")
        ])]),
        b.modele === "fidelite" ? null : el("section", { classe: "b-carte b-svc-bloc" }, [el("h2", { classe: "b-carte__titre", texte: "Plats à montrer" }), el("p", { classe: "b-texte-doux", texte: "Les prix viennent de votre carte : ils ne se retapent jamais." }), choix]),
        el("div", { classe: "b-ligne-outils" }, [bouton("Imprimer ou enregistrer en PDF", { action: true, test: "mk-imprimer", fn: function () { imprimer(apercu.firstChild, "Affiche - " + (b.titre || "Pelyo")); } })])
      ]),
      apercu
    ]));
    maj(true);
  }

  function choixChamp(libelle, liste, valeur, changer, test) {
    var select = el("select", { classe: "b-selection", "aria-label": libelle, "data-b-mk-select": test }, liste.map(function (o) {
      return el("option", { value: o[0], texte: o[1] });
    }));
    select.value = valeur;
    select.addEventListener("change", protege(libelle, function () { changer(select.value); }));
    return el("label", { classe: "b-fiche__champ" }, [el("span", { classe: "b-fiche__libelle", texte: libelle }), select]);
  }
  function champCampagne(c, cle, libelle, type, max) {
    var attrs = { classe: "b-saisie", "aria-label": libelle, "data-b-mk-camp-champ": cle };
    if (type !== "textarea") { attrs.type = type; }
    if (max) { attrs.maxlength = String(max); }
    var inp = el(type === "textarea" ? "textarea" : "input", attrs);
    inp.value = c[cle] || "";
    inp.addEventListener("input", protege(libelle, function () { c[cle] = inp.value; }));
    return el("label", { classe: "b-fiche__champ" }, [el("span", { classe: "b-fiche__libelle", texte: libelle }), inp]);
  }
  function ouvrirCampagne(id) { Log.naviguer("#/marketing/campagne/" + (id || "nouvelle")); }
  function pageCampagnes(zone) {
    var liste = campagnes(), filtre = "tous";
    Log.poserFil([{ libelle: "Marketing", href: "#/marketing" }, { libelle: "Campagnes" }]);
    zone.appendChild(A.entete("Campagnes", "Préparez vos opérations et suivez leur avancement."));
    var bande = el("div", { classe: "b-mk-stats" }, ETATS.map(function (e) {
      var n = liste.filter(function (c) { return c.etat === e[0]; }).length;
      return el("div", { classe: "b-carte b-mk-stat" }, [el("span", { classe: "b-texte-doux", texte: e[1] }), el("strong", { texte: String(n) })]);
    }));
    var contenu = el("div", { classe: "b-mk-camp-list", "data-b-mk-camp-list": "" });
    function afficher() {
      contenu.textContent = "";
      var visibles = liste.filter(function (c) { return filtre === "tous" || c.etat === filtre; });
      if (!visibles.length) {
        B.etatVide(contenu, { picto: "recherche", titre: "Aucune campagne", texte: "Créez une campagne ou changez le filtre.",
          actions: [{ libelle: "Nouvelle campagne", fn: function () { ouvrirCampagne(); } }] });
        return;
      }
      visibles.slice().sort(function (a, b) { return (b.debut || "").localeCompare(a.debut || ""); }).forEach(function (c) {
        contenu.appendChild(el("div", { classe: "b-carte b-mk-camp-ligne", "data-b-mk-campagne": c.id }, [
          el("div", {}, [el("strong", { texte: c.nom }), el("p", { classe: "b-texte-doux", texte: libelleDe(PUBLICS, c.public) + " · " + libelleDe(CANAUX, c.canal) }),
            el("p", { classe: "b-texte-doux", texte: (c.debut || "Date à définir") + (c.fin ? " → " + c.fin : "") }),
            (c.cout !== "" || c.retours !== "") ? el("p", { classe: "b-texte-doux", texte: "Coût saisi : " + (c.cout !== "" ? c.cout + " €" : "non renseigné") + " · Retours saisis : " + (c.retours !== "" ? c.retours : "non renseignés") }) : null]),
          el("span", { classe: "b-pastille", texte: libelleDe(ETATS, c.etat) }),
          bouton("Ouvrir", { petit: true, fn: function () { ouvrirCampagne(c.id); } })
        ]));
      });
    }
    zone.appendChild(bande);
    zone.appendChild(el("div", { classe: "b-ligne-outils" }, [
      choixChamp("État", [["tous", "Tous les états"]].concat(ETATS), filtre, function (v) { filtre = v; afficher(); }, "filtre"),
      bouton("Nouvelle campagne", { action: true, test: "mk-nouvelle", fn: function () { ouvrirCampagne(); } })
    ]));
    zone.appendChild(contenu);
    afficher();
    zone.appendChild(el("p", { classe: "b-svc-note", texte: "Suivi de démonstration enregistré sur cet appareil. Aucun message n'est envoyé automatiquement." }));
  }
  function pageCampagne(zone, id) {
    var c = id === "nouvelle" ? campagneNeuve() : campagnes().filter(function (x) { return x.id === id; })[0];
    if (id === "nouvelle") {
      var depart = bus.meta.lire("marketing:depart", null);
      if (depart) {
        c.nom = depart.nom || ""; c.message = depart.message || ""; c.public = depart.public || "tous";
        bus.meta.ecrire("marketing:depart", null);
      }
    }
    Log.poserFil([{ libelle: "Marketing", href: "#/marketing" }, { libelle: "Campagnes", href: "#/marketing/campagnes" }, { libelle: c && c.nom ? c.nom : "Nouvelle campagne" }]);
    if (!c) { B.etatVide(zone, { titre: "Campagne introuvable", actions: [{ libelle: "Voir les campagnes", fn: function () { Log.naviguer("#/marketing/campagnes"); } }] }); return; }
    var resume = el("div", { classe: "b-mk-resume", "aria-live": "polite", "data-b-mk-resume": "" });
    function majResume() {
      resume.textContent = "";
      resume.appendChild(el("strong", { texte: A.nombre(publicDe(c.public).length, "client") + " dans ce public" }));
      resume.appendChild(el("p", { classe: "b-texte-doux", texte: libelleDe(CANAUX, c.canal) + ". Vérifiez le consentement avant toute communication directe." }));
    }
    var erreurs = el("p", { classe: "b-champ__erreur", role: "alert", "data-b-mk-erreur": "" });
    function sauver() {
      var e = erreursCampagne(c);
      erreurs.textContent = e.join(" ");
      if (e.length) { return; }
      if (!sauverCampagne(c)) { erreurs.textContent = "Le stockage local est indisponible."; return; }
      B.toast("Campagne enregistrée sur cet appareil.", { type: "info" });
      Log.naviguer("#/marketing/campagnes");
    }
    zone.appendChild(A.entete(c.id ? "Modifier la campagne" : "Nouvelle campagne", "Préparez le message, le public et les dates."));
    zone.appendChild(el("div", { classe: "b-mk-atelier b-mk-camp-atelier" }, [
      el("section", { classe: "b-carte b-svc-bloc" }, [
        el("h2", { classe: "b-carte__titre", texte: "Préparation" }),
        champCampagne(c, "nom", "Nom de la campagne", "text", 70),
        champCampagne(c, "objectif", "Objectif", "text", 100),
        choixChamp("Public", PUBLICS, c.public, function (v) { c.public = v; majResume(); }, "public"),
        choixChamp("Support", CANAUX, c.canal, function (v) { c.canal = v; majResume(); }, "canal"),
        champCampagne(c, "message", "Message", "textarea", 500),
        el("div", { classe: "b-fiche__grille" }, [champCampagne(c, "debut", "Début", "date"), champCampagne(c, "fin", "Fin", "date")]),
        choixChamp("État", ETATS, c.etat, function (v) { c.etat = v; }, "etat"),
        erreurs,
        el("div", { classe: "b-ligne-outils" }, [bouton("Enregistrer", { action: true, test: "mk-sauver", fn: sauver }),
          bouton("Retour", { fn: function () { Log.naviguer("#/marketing/campagnes"); } })])
      ]),
      el("section", { classe: "b-carte b-svc-bloc" }, [el("h2", { classe: "b-carte__titre", texte: "Public et résultats" }), resume,
        champCampagne(c, "cout", "Coût constaté (€)", "text", 12), champCampagne(c, "retours", "Retours constatés", "text", 7),
        el("p", { classe: "b-svc-note", texte: "Saisie manuelle. Les résultats ne sont pas attribués automatiquement à la campagne." })])
    ]));
    majResume();
  }
  function pagePublics(zone) {
    var choisi = "relancer", contenu = el("div", { classe: "b-mk-camp-list", "data-b-mk-publics": "" });
    Log.poserFil([{ libelle: "Marketing", href: "#/marketing" }, { libelle: "Publics" }]);
    function afficher() {
      var clients = publicDe(choisi);
      contenu.textContent = "";
      contenu.appendChild(el("p", { classe: "b-texte-doux", texte: A.nombre(clients.length, "client") + " dans ce public." }));
      clients.forEach(function (c) {
        contenu.appendChild(el("div", { classe: "b-carte b-mk-camp-ligne" }, [
          el("div", {}, [el("strong", { texte: c.nom }), el("p", { classe: "b-texte-doux", texte: A.nombre(c.visites || 0, "commande") + " · Dernière visite il y a " + (c.joursDepuis == null ? "?" : c.joursDepuis) + " j" })]),
          lien("Voir la fiche", "#/clients/" + c.id, "b-bouton b-bouton--petit")
        ]));
      });
    }
    zone.appendChild(A.entete("Publics", "Explorez les segments de clients déjà présents dans le logiciel."));
    zone.appendChild(choixChamp("Segment", PUBLICS, choisi, function (v) { choisi = v; afficher(); }, "segment"));
    zone.appendChild(contenu);
    zone.appendChild(el("p", { classe: "b-svc-note", texte: "Un segment ne vaut pas consentement aux messages commerciaux." }));
    afficher();
  }

  Log.app({
    id: "marketing",
    menu: enService(function (route) {
      var vue = route.chemin[0] || "idees";
      return [{ groupe: "Marketing" }, { libelle: "Idées pour vous", href: "#/marketing", actif: vue === "idees" || !route.chemin.length, compteur: idees().length },
        { libelle: "Campagnes", href: "#/marketing/campagnes", actif: vue === "campagnes" || vue === "campagne" },
        { libelle: "Publics", href: "#/marketing/publics", actif: vue === "publics" },
        { libelle: "Affiches et prospectus", href: "#/marketing/affiches", actif: vue === "affiches" }];
    }),
    rendre: enService(function (zone, route) {
      var vue = route.chemin[0] || "idees";
      if (vue === "affiches") { pageAffiches(zone, route.chemin[1] === "rapide"); }
      else if (vue === "campagnes") { pageCampagnes(zone); }
      else if (vue === "campagne") { pageCampagne(zone, route.chemin[1]); }
      else if (vue === "publics") { pagePublics(zone); }
      else { pageIdees(zone); }
    })
  });

  racine.PelyoMarketing = { idees: idees, affiche: affiche, erreursCampagne: erreursCampagne, publicDe: publicDe };
}(window));
