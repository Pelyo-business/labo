/* =============================================================================
   PELYO BUREAU — données de démonstration (8 déc. 2026). ES5 strict.
   Un restaurant fictif cohérent : « Snack Le Comptoir », Lyon 7e (le même que
   la démonstration de l'espace gérant). Le service du jour est généré autour
   de l'heure réelle : les commandes ont entre 0 et 3 heures, leur statut suit
   leur âge, quelques-unes sont en retard. Générateur déterministe (graine) :
   mêmes données pour une même heure, ce qui rend les tests reproductibles.
   Rien ici n'est branché à la base : ce sont des données de démonstration,
   gardées sur cet appareil (pelyo:bureau:*), et c'est affiché dans le logiciel.
   Expose window.PelyoBureauDonnees.
   ========================================================================== */
(function (racine) {
  "use strict";

  var RESTAURANT = { nom: "Snack Le Comptoir", adresse: "12 rue Garibaldi, 69007 Lyon", telephone: "04 78 00 00 12", gerant: "Inès Morel" };

  var CARTE = [
    { nom: "Tacos M", prix: 950 }, { nom: "Tacos L", prix: 1150 }, { nom: "Tacos XL", prix: 1390 },
    { nom: "Burger Comptoir", prix: 1090 }, { nom: "Cheese burger", prix: 890 }, { nom: "Kebab galette", prix: 850 },
    { nom: "Assiette kebab", prix: 1290 }, { nom: "Frites", prix: 350 }, { nom: "Coca 33 cl", prix: 250 },
    { nom: "Eau 50 cl", prix: 180 }, { nom: "Tiramisu", prix: 390 }, { nom: "Menu enfant", prix: 750 }
  ];

  var CLIENTS = [
    ["Karim Benali", 14, 3, "", "Comme d'hab : Tacos L poulet, sauce algérienne."],
    ["Lucas Martin", 6, 5, "", ""],
    ["Sarah Haddad", 9, 2, "Arachides", "Toujours sans oignons."],
    ["Mehdi Bouzid", 3, 30, "", ""],
    ["Julie Fontaine", 1, 1, "", ""],
    ["Yanis Cherif", 22, 1, "", "Livraison au 3e étage, digicode 4512."],
    ["Camille Roux", 4, 26, "Gluten", ""],
    ["Nadia Belkacem", 11, 6, "", ""],
    ["Thomas Girard", 2, 40, "", ""],
    ["Amina Diallo", 8, 9, "", "Préfère être appelée plutôt qu'un SMS."],
    ["Hugo Lefèvre", 1, 0, "", ""],
    ["Léa Chevalier", 5, 12, "Lactose", ""],
    ["Rayan Saidi", 17, 2, "", ""],
    ["Chloé Mercier", 3, 23, "", ""],
    ["Bilal Amrani", 10, 4, "", "Paie toujours en carte."],
    ["Manon Perrin", 2, 8, "", ""],
    ["Sofiane Kaci", 7, 15, "", ""],
    ["Emma Garnier", 1, 2, "", ""],
    ["Nassim Ferhat", 12, 33, "", ""],
    ["Zoé Lambert", 4, 7, "Arachides", ""],
    ["Adam Rahmani", 9, 1, "", ""],
    ["Clara Dubois", 2, 52, "", ""],
    ["Ilyes Moreau", 6, 3, "", ""],
    ["Inès Petit", 1, 4, "", ""]
  ];

  var STOCK = [
    ["Galettes de tacos", "Pains et galettes", 120, 60, "pièces", "Boulangerie Saint-Jean"],
    ["Pains burger", "Pains et galettes", 18, 30, "pièces", "Boulangerie Saint-Jean"],
    ["Pain galette kebab", "Pains et galettes", 45, 40, "pièces", "Boulangerie Saint-Jean"],
    ["Poulet mariné", "Viandes", 9.5, 6, "kg", "Metro"],
    ["Viande kebab", "Viandes", 4, 5, "kg", "Metro"],
    ["Steaks hachés 120 g", "Viandes", 64, 40, "pièces", "Transgourmet"],
    ["Cheddar en tranches", "Frais", 0, 50, "tranches", "Metro"],
    ["Sauce fromagère", "Frais", 3.5, 2, "litres", "Promocash"],
    ["Salade iceberg", "Frais", 6, 4, "pièces", "Promocash"],
    ["Tomates", "Frais", 2, 3, "kg", "Promocash"],
    ["Oignons", "Frais", 7, 3, "kg", "Promocash"],
    ["Frites surgelées", "Surgelés", 22, 15, "kg", "Transgourmet"],
    ["Coca 33 cl", "Boissons", 96, 48, "canettes", "Promocash"],
    ["Eau 50 cl", "Boissons", 20, 24, "bouteilles", "Promocash"],
    ["Tiramisu", "Desserts", 14, 8, "pots", "Promocash"],
    ["Huile de friture", "Hygiène et entretien", 25, 10, "litres", "Metro"],
    ["Boîtes à tacos", "Emballages", 180, 150, "pièces", "Transgourmet"],
    ["Sacs de livraison", "Emballages", 35, 50, "pièces", "Transgourmet"]
  ];

  /* Générateur pseudo-aléatoire déterministe (mulberry32). */
  function hasard(graine) {
    var a = graine >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul ? Math.imul(t ^ (t >>> 15), t | 1) : (t ^ (t >>> 15)) * (t | 1);
      t ^= t + (Math.imul ? Math.imul(t ^ (t >>> 7), t | 61) : (t ^ (t >>> 7)) * (t | 61));
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function choisir(r, liste) { return liste[Math.floor(r() * liste.length)]; }
  function deux(n) { return (n < 10 ? "0" : "") + n; }

  function maintenant(date) {
    var d = date || new Date();
    return d.getHours() * 60 + d.getMinutes();
  }
  function jour(date) {
    var d = date || new Date();
    return d.getFullYear() + "-" + deux(d.getMonth() + 1) + "-" + deux(d.getDate());
  }

  function telephone(r) {
    return "06 " + deux(10 + Math.floor(r() * 89)) + " •• •• " + deux(10 + Math.floor(r() * 89));
  }

  function genererClients(r, t0) {
    return CLIENTS.map(function (c, i) {
      var prenom = c[0].split(" ")[0].toLowerCase().replace(/[éè]/g, "e").replace(/ï/g, "i");
      return {
        id: "K-" + deux(i + 1),
        nom: c[0], telephone: telephone(r), courriel: prenom + "." + (i + 1) + "@exemple.fr",
        visites: c[1], joursDepuis: c[2], depense: c[1] * (1100 + Math.floor(r() * 900)),
        allergies: c[3], note: c[4],
        historique: [{ t: t0 - (c[2] + 1) * 86400000, texte: "Client enregistré (" + c[1] + " commande" + (c[1] > 1 ? "s" : "") + ")", auteur: "Pelyo" }]
      };
    });
  }

  function genererStock(t0) {
    return STOCK.map(function (s, i) {
      return {
        id: "S-" + deux(i + 1), nom: s[0], categorie: s[1], quantite: s[2], seuil: s[3], unite: s[4], fournisseur: s[5],
        historique: [{ t: t0 - 3600000 * 5, texte: "Inventaire du matin : " + s[2] + " " + s[4], auteur: "Inès Morel" }]
      };
    });
  }

  function genererCommandes(r, clients, mtn, t0) {
    var liste = [], n = 38, i, num = 1001;
    var canaux = ["Téléphone IA", "Téléphone IA", "Téléphone IA", "Comptoir", "Comptoir", "Lien QR", "Uber Eats", "Deliveroo"];
    for (i = 0; i < n; i++) {
      /* Plus de commandes vers la fin (le rush arrive), entre 175 et 2 minutes avant maintenant. */
      var age = Math.round(175 * Math.pow(1 - i / n, 1.25)) + 2;
      var h = mtn - age;
      var canal = choisir(r, canaux);
      if (canal === "Deliveroo" && i % 2 === 1) { canal = "Just Eat"; }
      /* Les dernières commandes sont des plateformes encore en cours : la page Plateformes a toujours de quoi montrer. */
      var forcee = { 1: "Uber Eats", 2: "Just Eat", 4: "Deliveroo", 7: "Uber Eats" }[n - i];
      if (forcee) { canal = forcee; }
      var mode = canal === "Uber Eats" || canal === "Deliveroo" || canal === "Just Eat" ? "Livraison" : (canal === "Comptoir" ? choisir(r, ["Sur place", "À emporter"]) : choisir(r, ["À emporter", "À emporter", "Livraison"]));
      var client = r() < 0.75 ? choisir(r, clients) : null;
      var nbLignes = 1 + Math.floor(r() * 3), lignes = [], k, deja = {};
      for (k = 0; k < nbLignes; k++) {
        var p = choisir(r, CARTE);
        if (deja[p.nom]) { deja[p.nom].qte += 1; continue; }
        deja[p.nom] = { nom: p.nom, qte: 1 + (r() < 0.2 ? 1 : 0), prix: p.prix };
        lignes.push(deja[p.nom]);
      }
      var delai = mode === "Livraison" ? 30 + Math.floor(r() * 10) : 15 + Math.floor(r() * 8);
      var st = age > 50 ? "livree" : age > 30 ? (r() < 0.5 ? "prete" : "livree") : age > 12 ? (r() < 0.7 ? "encours" : "prete") : (r() < 0.75 ? "preparer" : "encours");
      /* Deux commandes en retard, pour que le tableau de bord ait quelque chose à dire. */
      if (i === n - 9 || i === n - 6) { st = "encours"; delai = Math.max(5, age - 6); }
      var c = {
        id: "C-" + num, num: num, heure: h, promise: h + delai, statut: st, canal: canal, mode: mode,
        clientId: client ? client.id : null, clientNom: client ? client.nom : "Client de passage",
        lignes: lignes, note: client && client.allergies ? "Allergie : " + client.allergies.toLowerCase() : (r() < 0.15 ? "Sans oignons" : ""),
        historique: []
      };
      c.historique.push({ t: t0 - age * 60000, texte: "Reçue par " + canal.toLowerCase().replace("téléphone ia", "le téléphone IA"), auteur: canal === "Téléphone IA" ? "Pelyo IA" : "Pelyo" });
      if (st !== "preparer") { c.historique.unshift({ t: t0 - (age - 3) * 60000, texte: "Statut : À préparer → En cours", auteur: "Cuisine" }); }
      if (st === "prete" || st === "livree") { c.historique.unshift({ t: t0 - Math.max(1, age - 15) * 60000, texte: "Statut : En cours → Prête", auteur: "Cuisine" }); }
      if (st === "livree") { c.historique.unshift({ t: t0 - Math.max(1, age - 25) * 60000, texte: "Statut : Prête → Livrée", auteur: mode === "Livraison" ? "Livreur" : "Comptoir" }); }
      liste.push(c);
      num++;
    }
    return liste;
  }

  function generer(mtn, graine, t0) {
    var r = hasard(graine == null ? 20261208 : graine);
    var debut = t0 || Date.now();
    var clients = genererClients(r, debut);
    return {
      clients: clients,
      stock: genererStock(debut),
      commandes: genererCommandes(r, clients, mtn == null ? 12 * 60 + 40 : mtn, debut)
    };
  }

  /* Pose les données du jour si le magasin est vide ou d'un autre jour. */
  function initialiser(bus, options) {
    options = options || {};
    var aujourdhui = options.jour || jour();
    if (!options.forcer && bus.meta.lire("jour", null) === aujourdhui && bus.tous("commandes").length) { return false; }
    var d = generer(options.maintenant == null ? maintenant() : options.maintenant, options.graine, options.t0);
    bus.remplacer("clients", d.clients, { silencieux: true });
    bus.remplacer("stock", d.stock, { silencieux: true });
    bus.remplacer("commandes", d.commandes, { silencieux: true });
    bus.meta.ecrire("jour", aujourdhui);
    bus.emettre("magasin.change", { type: "initialise" });
    return true;
  }

  var API = {
    RESTAURANT: RESTAURANT, CARTE: CARTE,
    generer: generer, initialiser: initialiser, maintenant: maintenant, jour: jour, hasard: hasard
  };
  racine.PelyoBureauDonnees = API;
  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
}(typeof window !== "undefined" ? window : this));
