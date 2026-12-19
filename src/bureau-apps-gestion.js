/* =============================================================================
   PELYO BUREAU — apps de gestion : Clients, Stock, Bibliothèque, Réglages
   (étapes E/G, 8 déc. 2026). ES5 strict. Mêmes codes que Commandes (Odoo) :
   panneau de recherche à facettes, vues liste / kanban / formulaire, boutons
   intelligents, historique. La Bibliothèque lit le catalogue RÉEL des modules
   (PelyoCatalogue) et installe les modules chargeables avec PelyoModules
   (activer / desactiver, liste partagée « pelyo:modules:actifs ») ; les
   intégrations qui demandent une connexion passent « à configurer » (mémorisé
   sur cet appareil). Réglages : libellé + aide + contrôle à droite, effet
   immédiat, barre « modifications non enregistrées » pour les gros formulaires.
   ========================================================================== */
(function (racine) {
  "use strict";
  var doc = racine.document;
  var B = racine.PelyoBureau, bus = racine.PelyoBus, L = racine.PelyoBureauLogique, D = racine.PelyoBureauDonnees;
  var Log = racine.PelyoLogiciel, V = racine.PelyoVues, A = racine.PelyoApps;
  var el = Log.el, bouton = Log.bouton, lien = Log.lien, protege = Log.protege, vider = Log.vider;

  /* ---------------------------------------------------------------------
     1. Clients
     ------------------------------------------------------------------- */
  var DEF_CLIENTS = {
    champs: [
      { id: "nom", libelle: "Nom", valeur: function (k) { return k.nom; } },
      { id: "telephone", libelle: "Téléphone", valeur: function (k) { return k.telephone; } },
      { id: "courriel", libelle: "Courriel", valeur: function (k) { return k.courriel; } }
    ],
    filtres: [
      { id: "habitues", libelle: "Habitués", groupe: "segment", test: function (k) { return L.segmentClient(k) === "habitue"; } },
      { id: "reguliers", libelle: "Réguliers", groupe: "segment", test: function (k) { return L.segmentClient(k) === "regulier"; } },
      { id: "nouveaux", libelle: "Nouveaux", groupe: "segment", test: function (k) { return L.segmentClient(k) === "nouveau"; } },
      { id: "relancer", libelle: "À relancer", groupe: "segment", test: function (k) { return L.segmentClient(k) === "relancer"; } },
      { id: "allergies", libelle: "Avec une allergie", groupe: "allergie", test: function (k) { return !!k.allergies; } }
    ],
    regroupements: [
      { id: "segment", libelle: "Segment", cle: function (k) { return L.segmentClient(k); }, libelleCle: function (s) { var x = L.SEGMENTS.filter(function (g) { return g.id === s; })[0]; return x ? x.libelle : s; }, ordre: L.SEGMENTS.map(function (s) { return s.id; }) },
      { id: "allergie", libelle: "Allergie", cle: function (k) { return k.allergies || "Aucune"; } }
    ]
  };
  function libelleSegment(id) { var x = L.SEGMENTS.filter(function (g) { return g.id === id; })[0]; return x ? x.libelle : id; }
  function joursTexte(j) { return j === 0 ? "aujourd'hui" : j === 1 ? "hier" : "il y a " + j + " jours"; }
  var COLONNES_CLIENTS = [
    { id: "nom", libelle: "Nom", valeur: function (k) { return k.nom; }, rendu: function (k) { return el("span", { classe: "b-svc-personne" }, [V.avatar(k.nom, true), el("strong", { texte: k.nom })]); } },
    { id: "telephone", libelle: "Téléphone", valeur: function (k) { return k.telephone; } },
    { id: "visites", libelle: "Commandes", type: "nombre", valeur: function (k) { return k.visites; } },
    { id: "depense", libelle: "Dépensé", type: "montant", valeur: function (k) { return k.depense; }, rendu: function (k) { return L.euros(k.depense); } },
    { id: "derniere", libelle: "Dernière visite", type: "nombre", valeur: function (k) { return -k.joursDepuis; }, rendu: function (k) { return joursTexte(k.joursDepuis); } },
    { id: "segment", libelle: "Segment", valeur: function (k) { return L.segmentClient(k); }, rendu: function (k) { return A.etiquette(libelleSegment(L.segmentClient(k))); } },
    { id: "allergies", libelle: "Allergies", valeur: function (k) { return k.allergies || ""; }, rendu: function (k) { return k.allergies ? el("span", { classe: "b-allergie", texte: "⚠ " + k.allergies }) : el("span", { classe: "b-texte-doux", texte: "—" }); } }
  ];
  function nouveauClient() {
    var max = bus.tous("clients").reduce(function (m, k) { return Math.max(m, parseInt(String(k.id).replace(/\D/g, ""), 10) || 0); }, 0) + 1;
    var id = "K-" + (max < 10 ? "0" : "") + max;
    bus.ajouter("clients", { id: id, nom: "Nouveau client", telephone: "", courriel: "", visites: 0, joursDepuis: 0, depense: 0, allergies: "", note: "", historique: [] }, { texte: "Fiche créée depuis le bureau" });
    Log.naviguer("#/clients/" + id);
    racine.setTimeout(function () { var c = doc.querySelector('[data-champ="nom"]'); if (c) { c.focus(); c.select(); } }, 30);
  }
  var FORMAT_CLIENT = { libelles: { nom: "Nom", telephone: "Téléphone", courriel: "Courriel", allergies: "Allergies", note: "Note" } };
  function bandeauClients(etat, vue) {
    return V.bandeau({
      libelle: "Indicateurs des clients, cliquez pour filtrer", def: DEF_CLIENTS, donnees: bus.tous("clients"), etat: etat,
      surChange: function (e) { Log.naviguer(Log.adresse("clients", vue === "liste" ? [] : [vue], L.etatVersTexte(e))); },
      tuiles: [
        { id: "tous", libelle: "Tous", filtres: [], aide: function () { return "clients connus"; } },
        { id: "habitues", libelle: "Habitués", filtres: ["habitues"], aide: function () { return "reviennent souvent"; } },
        { id: "reguliers", libelle: "Réguliers", filtres: ["reguliers"], aide: function () { return "de temps en temps"; } },
        { id: "relancer", libelle: "À relancer", filtres: ["relancer"], aide: function () { return "absents 3 semaines"; } },
        { id: "nouveaux", libelle: "Nouveaux", filtres: ["nouveaux"], aide: function () { return "première visite"; } },
        { id: "allergies", libelle: "Allergies", filtres: ["allergies"], ton: function (n) { return n ? "alerte" : null; }, aide: function () { return "à signaler en cuisine"; } }
      ]
    });
  }
  function pilulesSegments(etat, vue) {
    var tous = bus.tous("clients");
    var defs = [["habitues", "Habitués"], ["relancer", "À relancer"], ["allergies", "Avec une allergie"]];
    return el("div", { classe: "b-pilules", role: "group", "aria-label": "Segments de clients", "data-b-pilules": "clients" }, defs.map(function (d) {
      var f = DEF_CLIENTS.filtres.filter(function (x) { return x.id === d[0]; })[0], n = tous.filter(function (k) { return f.test(k); }).length;
      var on = etat.filtres.length === 1 && etat.filtres[0] === d[0];
      var b = el("button", { type: "button", classe: "b-pilule" + (on ? " b-pilule--on" : "") + (d[0] === "allergies" && n ? " b-pilule--alerte" : ""), "aria-pressed": on ? "true" : "false", "data-b-pilule": d[0] }, [el("span", { texte: d[1] }), el("strong", { classe: "b-chiffres", texte: String(n) })]);
      b.addEventListener("click", function () { var e = L.texteVersEtat(""); e.filtres = on ? [] : [d[0]]; Log.naviguer(Log.adresse("clients", vue === "liste" ? [] : [vue], L.etatVersTexte(e))); });
      return b;
    }));
  }
  function panneauClients(vue, etat, liste) {
    return V.panneauControle({
      titre: "Clients", def: DEF_CLIENTS, etat: etat, cleFavoris: "clients", placeholder: "Rechercher un nom, un téléphone…",
      surChange: function (e) { Log.naviguer(Log.adresse("clients", vue === "liste" ? [] : [vue], L.etatVersTexte(e))); },
      nouveau: { libelle: "Nouveau client", fn: nouveauClient },
      actions: [bouton("Exporter", { icone: "export", petit: true, fn: function () {
        var csv = L.csvExporter(liste, [{ libelle: "Nom", valeur: function (k) { return k.nom; } }, { libelle: "Téléphone", valeur: function (k) { return k.telephone; } }, { libelle: "Courriel", valeur: function (k) { return k.courriel; } }, { libelle: "Commandes", valeur: function (k) { return k.visites; } }, { libelle: "Allergies", valeur: function (k) { return k.allergies; } }]);
        Log.telecharger("clients-" + D.jour() + ".csv", csv);
        B.toast(A.nombre(liste.length, "client") + " exporté" + (liste.length > 1 ? "s" : "") + ".", { type: "succes" });
      } })],
      compteur: A.nombre(liste.length, "client"),
      vues: A.vuesDe("clients", vue, L.etatVersTexte(etat), [["liste", "Vue liste", "liste"], ["kanban", "Vue kanban", "kanban"], ["graphique", "Vue graphique", "graphique"]])
    });
  }
  function ficheClient(zone, id) {
    var k = bus.obtenir("clients", id);
    if (!k) { Log.poserFil([{ libelle: "Clients", href: "#/clients" }, { libelle: "Introuvable" }]); B.etatVide(zone, { picto: "recherche", titre: "Ce client n'existe pas (ou plus)", actions: [{ libelle: "Voir les clients", fn: function () { Log.naviguer("#/clients"); } }] }); return; }
    Log.poserFil([{ libelle: "Clients", href: "#/clients" }, { libelle: k.nom }]);
    var duJour = bus.tous("commandes").filter(function (c) { return c.clientId === k.id; });
    function maj(champs) { bus.modifier("clients", k.id, champs, FORMAT_CLIENT); }
    var tous = bus.tous("clients"), index = 0;
    tous.forEach(function (x, i) { if (x.id === k.id) { index = i; } });
    var tete = el("div", { classe: "b-fiche__tete" }, [
      el("div", { classe: "b-fiche__titre" }, [
        el("p", { classe: "b-fiche__sur", texte: "Client · " + libelleSegment(L.segmentClient(k)) }),
        el("h1", { classe: "b-entete__titre", texte: k.nom }),
        k.allergies ? el("p", { classe: "b-allergie", texte: "⚠ Allergie : " + k.allergies }) : null
      ]),
      V.boutonsIntelligents([
        { id: "commandes-jour", valeur: duJour.length, libelle: duJour.length > 1 ? "commandes aujourd'hui" : "commande aujourd'hui", icone: "liste", href: "#/commandes?" + L.etatVersTexte(L.ajouterFacette(L.etatVide(), "client", k.nom)) },
        { id: "visites", valeur: k.visites, libelle: "commandes en tout", icone: "etoile", href: "#/clients?f=" + ({ habitue: "habitues", regulier: "reguliers", nouveau: "nouveaux", relancer: "relancer" }[L.segmentClient(k)]) },
        { id: "depense", valeur: L.euros(k.depense), libelle: "dépensés", icone: "graphique", fn: function () { B.toast("Panier moyen de " + k.nom + " : " + L.euros(k.visites ? Math.round(k.depense / k.visites) : 0) + ".", { type: "info" }); } }
      ])
    ]);
    var grille = el("div", { classe: "b-fiche__grille" }, [
      A.champEdition("Nom", { cle: "nom", valeur: k.nom, max: 80, valider: function (v) { return v.replace(/\s/g, "").length < 2 ? "Le nom doit faire au moins 2 lettres." : null; }, surChange: function (v) { maj({ nom: v.replace(/^\s+|\s+$/g, "") }); } }),
      A.champEdition("Téléphone", { cle: "telephone", valeur: k.telephone, max: 20, inputmode: "tel", valider: function (v) { return !v || /•/.test(v) || L.validerTelephone(v) ? null : "Numéro français attendu, par exemple 06 12 34 56 78."; }, surChange: function (v) { maj({ telephone: v.replace(/^\s+|\s+$/g, "") }); } }),
      A.champEdition("Courriel", { cle: "courriel", valeur: k.courriel, max: 120, type: "email", valider: function (v) { return !v || L.validerCourriel(v) ? null : "Adresse invalide, par exemple prenom@exemple.fr."; }, surChange: function (v) { maj({ courriel: v.replace(/^\s+|\s+$/g, "") }); } }),
      A.champEdition("Allergies", { cle: "allergies", valeur: k.allergies, max: 80, surChange: function (v) { maj({ allergies: v.replace(/^\s+|\s+$/g, "") }); } }),
      A.champLecture("Dernière visite", joursTexte(k.joursDepuis)),
      A.champLecture("Segment", libelleSegment(L.segmentClient(k))),
      el("div", { classe: "b-fiche__champ b-fiche__champ--large" }, [A.champEdition("Note", { cle: "note", type: "textarea", max: 300, valeur: k.note, surChange: function (v) { maj({ note: v }); } })])
    ]);
    zone.appendChild(el("div", { classe: "b-form" }, [
      el("div", { classe: "b-form__entete" }, [lien("Clients", "#/clients", "b-bouton b-bouton--petit b-bouton--discret"), V.pager({ index: index, total: tous.length, aller: function (i) { Log.naviguer("#/clients/" + tous[i].id); } })]),
      el("div", { classe: "b-form__barre" }, [el("div", { classe: "b-form__actions" }, [
        lien("Nouvelle commande pour ce client", "#/commandes/nouvelle", "b-bouton b-bouton--action"),
        bouton("Supprimer la fiche", { danger: true, icone: "poubelle", test: "supprimer-client", fn: function () {
          B.confirmer({ titre: "Supprimer la fiche de " + k.nom + " ?", texte: "Ses commandes du jour restent, mais elles ne seront plus reliées à une fiche. Vous pourrez annuler juste après.", confirmer: "Supprimer", annuler: "Garder", danger: true,
            surOui: function () { bus.supprimer("clients", k.id); Log.naviguer("#/clients"); B.toast("Fiche de " + k.nom + " supprimée.", { type: "info", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } }); } });
        } })
      ])]),
      el("div", { classe: "b-carte b-fiche" }, [tete, grille]),
      V.historique({ lignes: k.historique, surAjouter: function (t) { bus.historiser("clients", k.id, t); } })
    ]));
  }
  Log.app({
    id: "clients",
    creer: nouveauClient,
    menu: function (route) {
      var tous = bus.tous("clients"), etat = L.texteVersEtat(route.requete), vue = route.chemin[0] || "liste";
      function n(id) { var f = DEF_CLIENTS.filtres.filter(function (x) { return x.id === id; })[0]; return tous.filter(function (k) { return f.test(k); }).length; }
      function seul(id) { return etat.filtres.length === 1 && etat.filtres[0] === id; }
      return [{ groupe: "Vues" },
        { libelle: "Tous les clients", href: "#/clients", actif: vue === "liste" && !etat.filtres.length && !etat.facettes.length, compteur: tous.length },
        { libelle: "Kanban par segment", href: "#/clients/kanban", actif: vue === "kanban" },
        { libelle: "Graphique par segment", href: "#/clients/graphique", actif: vue === "graphique" }];
    },
    rendre: function (zone, route) {
      var etat = L.texteVersEtat(route.requete), vue = route.chemin[0] || "liste";
      if (vue !== "liste" && vue !== "kanban" && vue !== "graphique") { ficheClient(zone, vue); return; }
      var liste = L.filtrer(bus.tous("clients"), DEF_CLIENTS, etat, {});
      if (vue === "graphique") {
        Log.poserFil([{ libelle: "Clients", href: "#/clients" }, { libelle: "Graphique" }]);
        zone.appendChild(panneauClients("graphique", etat, liste));
        zone.appendChild(pilulesSegments(etat, "graphique"));
        zone.appendChild(bandeauClients(etat, "graphique"));
        if (!bus.tous("clients").length) {
          var vv = el("div", { classe: "b-carte" });
          B.etatVide(vv, { picto: "personnes", fantome: "barres", titre: "Aucun client pour l'instant", texte: "Le graphique répartira vos clients entre nouveaux, réguliers, habitués et à relancer. Chargez un exemple pour le voir.", actions: [{ libelle: "Charger les données d'exemple", fn: A.chargerExemple }] });
          zone.appendChild(vv);
          return;
        }
        if (!liste.length) { vueFiltreVide(zone, "clients", "graphique", "Aucun client ne correspond"); return; }
        var mesure = bus.prefs.lire("graphique:clients", "nombre");
        var bascule = el("div", { classe: "b-segments", role: "group", "aria-label": "Mesure" }, [["nombre", "Nombre de clients"], ["depense", "Dépenses cumulées"]].map(function (m) {
          return el("button", { type: "button", "aria-pressed": mesure === m[0] ? "true" : "false", "data-mesure": m[0], texte: m[1], on: { click: function () { bus.prefs.ecrire("graphique:clients", m[0]); } } });
        }));
        var FILTRE_SEG = { nouveau: "nouveaux", regulier: "reguliers", habitue: "habitues", relancer: "relancer" };
        var donneesC = L.SEGMENTS.map(function (sg) {
          var membres = liste.filter(function (k) { return L.segmentClient(k) === sg.id; });
          var depense = membres.reduce(function (t, k) { return t + (k.depense || 0); }, 0);
          return { libelle: sg.libelle, id: sg.id, valeur: mesure === "depense" ? depense : membres.length, actuel: sg.id === "relancer",
            titre: sg.libelle + " : " + A.nombre(membres.length, "client") + ", " + L.euros(depense) + " dépensés" };
        });
        zone.appendChild(el("div", { classe: "b-ligne-outils" }, [bascule, el("span", { classe: "b-ligne-outils__fin b-texte-doux", texte: A.nombre(liste.length, "client") })]));
        zone.appendChild(V.graphiqueBarres({
          donnees: donneesC, legende: (mesure === "depense" ? "Dépenses cumulées" : "Clients") + " par segment",
          format: mesure === "depense" ? function (v) { return L.euros(v); } : null, formatAxe: mesure === "depense" ? function (v) { return Math.round(v / 100) + " €"; } : null,
          surClic: function (d) { var e = L.copierEtat(etat); e.filtres = [FILTRE_SEG[d.id]]; Log.naviguer(Log.adresse("clients", [], L.etatVersTexte(e))); }
        }));
        zone.appendChild(el("p", { classe: "b-aide-bas", texte: "Cliquez une barre pour voir la liste de ces clients. La barre orange est le segment à relancer." }));
        return;
      }
      if (vue === "kanban") {
        Log.poserFil([{ libelle: "Clients", href: "#/clients" }, { libelle: "Kanban" }]);
        zone.appendChild(panneauClients("kanban", etat, liste));
        zone.appendChild(pilulesSegments(etat, "kanban"));
        zone.appendChild(bandeauClients(etat, "kanban"));
        zone.appendChild(V.kanban({
          cle: "clients", elements: L.trier(liste, function (k) { return -k.visites; }), id: function (k) { return k.id; }, deplacable: false,
          colonnes: L.SEGMENTS.map(function (s) { return { id: s.id, libelle: s.libelle, pastille: "neutre", vide: "Personne dans ce segment." }; }),
          colonneDe: function (k) { return L.segmentClient(k); },
          carte: function (k) {
            return el("article", { classe: "b-kcarte" }, [
              el("p", { classe: "b-kcarte__titre", texte: k.nom }),
              el("p", { classe: "b-kcarte__texte", texte: A.nombre(k.visites, "commande") + " · " + L.euros(k.depense) + " · " + joursTexte(k.joursDepuis) }),
              k.allergies ? el("p", { classe: "b-allergie b-kcarte__note", texte: "⚠ " + k.allergies }) : null
            ]);
          },
          surDeplacer: function () {}, surOuvrir: function (k) { Log.naviguer("#/clients/" + k.id); },
          progression: function () { return { alerte: 0 }; }
        }));
        zone.appendChild(el("p", { classe: "b-aide-bas", texte: "Les segments se calculent seuls : nombre de commandes et date de la dernière visite." }));
        return;
      }
      var tri = bus.prefs.lire("tri:clients", { col: "visites", sens: "desc" });
      var col = COLONNES_CLIENTS.filter(function (c) { return c.id === tri.col; })[0] || COLONNES_CLIENTS[2];
      Log.poserFil([{ libelle: "Clients", href: "#/clients" }, { libelle: etat.filtres.length || etat.facettes.length ? "Recherche" : "Tous" }]);
      zone.appendChild(panneauClients("liste", etat, liste));
        zone.appendChild(pilulesSegments(etat, "liste"));
      zone.appendChild(bandeauClients(etat, "liste"));
      zone.appendChild(V.liste({
        cle: "clients", colonnes: COLONNES_CLIENTS, id: function (k) { return k.id; },
        groupes: L.regrouper(L.trier(liste, col.valeur, tri.sens), DEF_CLIENTS, etat.groupe, {}),
        tri: tri, surTri: function (t) { bus.prefs.ecrire("tri:clients", t); },
        surOuvrir: function (k) { Log.naviguer("#/clients/" + k.id); },
        actionsGroupees: [{ libelle: "Préparer une relance (SMS)", action: true, fn: function (ids) {
          ids.forEach(function (id) { bus.historiser("clients", id, "Relance préparée (SMS de démonstration, non envoyé)"); });
          V.viderSelection("clients");
          B.toast(A.nombre(ids.length, "relance") + " préparée" + (ids.length > 1 ? "s" : "") + ". En démonstration, aucun SMS ne part.", { type: "info" });
        } }],
        vide: A.videListe("clients", { titre: "Aucun client ne correspond", texte: "Retirez un filtre ou une recherche pour revoir tous les clients.", actions: [{ libelle: "Tout afficher", fn: function () { Log.naviguer("#/clients"); } }] },
          { picto: "personnes", titre: "Aucun client pour l'instant", texte: "Chaque client qui commande (salle, téléphone, livraison) est ajouté ici avec ses visites et ses allergies. Chargez un exemple pour voir une fiche remplie." })
      }));
    }
  });

  /* ---------------------------------------------------------------------
     2. Stock
     ------------------------------------------------------------------- */
  var DEF_STOCK = {
    champs: [
      { id: "nom", libelle: "Ingrédient", valeur: function (s) { return s.nom; } },
      { id: "fournisseur", libelle: "Fournisseur", valeur: function (s) { return s.fournisseur; } },
      { id: "categorie", libelle: "Catégorie", valeur: function (s) { return s.categorie; } }
    ],
    filtres: [
      { id: "bas", libelle: "Sous le seuil", groupe: "etat", test: function (s) { return L.etatStock(s) !== "ok"; } },
      { id: "rupture", libelle: "En rupture", groupe: "etat", test: function (s) { return L.etatStock(s) === "rupture"; } },
      { id: "commande", libelle: "Commandé au fournisseur", groupe: "commande", test: function (s) { return !!s.commande; } }
    ],
    regroupements: [
      { id: "categorie", libelle: "Catégorie", cle: function (s) { return s.categorie; } },
      { id: "fournisseur", libelle: "Fournisseur", cle: function (s) { return s.fournisseur; } },
      { id: "etat", libelle: "État", cle: function (s) { return L.etatStock(s); }, libelleCle: function (k) { return { ok: "Suffisant", bas: "Sous le seuil", rupture: "En rupture" }[k] || k; }, ordre: ["rupture", "bas", "ok"] }
    ]
  };
  function nbTexte(v) { return String(Math.round(v * 10) / 10).replace(".", ","); }
  function pastilleStock(s) {
    var e = L.etatStock(s);
    if (s.commande && e !== "ok") { return el("span", { classe: "b-pastille b-pastille--encours", texte: "Commandé" }); }
    if (e === "rupture") { return el("span", { classe: "b-pastille b-pastille--retard", texte: "Rupture" }); }
    if (e === "bas") { return el("span", { classe: "b-pastille b-pastille--preparer", texte: "Sous le seuil" }); }
    return el("span", { classe: "b-pastille b-pastille--prete", texte: "Suffisant" });
  }
  function ajuster(s, delta) {
    var q = Math.max(0, Math.round((s.quantite + delta) * 10) / 10);
    var champs = { quantite: q };
    if (L.etatStock({ quantite: q, seuil: s.seuil }) === "ok") { champs.commande = false; }
    bus.modifier("stock", s.id, champs, { libelles: { quantite: "Quantité" }, formats: { quantite: function (v) { return nbTexte(v) + " " + s.unite; } } });
  }
  function commander(s) {
    var besoin = Math.max(1, Math.ceil(s.seuil * 2 - s.quantite));
    bus.modifier("stock", s.id, { commande: besoin }, { texte: "Réapprovisionnement demandé à " + s.fournisseur + " : " + besoin + " " + s.unite + " (démonstration, rien n'est envoyé)" });
    B.toast(s.nom + " : " + besoin + " " + s.unite + " notés pour " + s.fournisseur + ".", { type: "info", action: { libelle: "Annuler", fn: function () { bus.defaire(); } } });
  }
  function recevoir(s) {
    var q = s.quantite + (s.commande || 0);
    bus.modifier("stock", s.id, { quantite: q, commande: false }, { texte: "Livraison reçue : +" + nbTexte(s.commande || 0) + " " + s.unite });
    B.toast(s.nom + " : livraison reçue, " + nbTexte(q) + " " + s.unite + " en stock.", { type: "succes" });
  }
  var COLONNES_STOCK = [
    { id: "nom", libelle: "Ingrédient", valeur: function (s) { return s.nom; }, rendu: function (s) { return el("strong", { texte: s.nom }); } },
    { id: "categorie", libelle: "Catégorie", valeur: function (s) { return s.categorie; } },
    { id: "quantite", libelle: "Quantité", type: "nombre", valeur: function (s) { return s.quantite; }, rendu: function (s) {
      var pas = s.unite === "kg" || s.unite === "litres" ? 0.5 : 1;
      return el("span", { classe: "b-ajusteur" }, [
        bouton("−", { petit: true, discret: true, aria: "Retirer " + pas + " " + s.unite + " de " + s.nom, test: "moins-" + s.id, fn: function () { ajuster(s, -pas); } }),
        el("span", { classe: "b-chiffres b-ajusteur__valeur", "data-quantite": s.id, texte: nbTexte(s.quantite) + " " + s.unite }),
        bouton("+", { petit: true, discret: true, aria: "Ajouter " + pas + " " + s.unite + " à " + s.nom, test: "plus-" + s.id, fn: function () { ajuster(s, pas); } })
      ]);
    } },
    { id: "seuil", libelle: "Seuil d'alerte", type: "nombre", valeur: function (s) { return s.seuil; }, rendu: function (s) { return nbTexte(s.seuil) + " " + s.unite; } },
    { id: "fournisseur", libelle: "Fournisseur", valeur: function (s) { return s.fournisseur; } },
    { id: "etat", libelle: "État", valeur: function (s) { return ["rupture", "bas", "ok"].indexOf(L.etatStock(s)); }, rendu: pastilleStock }
  ];
  function alertes(zone) {
    var bas = L.trier(bus.tous("stock").filter(function (s) { return L.etatStock(s) !== "ok"; }), function (s) { return s.quantite / (s.seuil || 1); }, "asc");
    Log.poserFil([{ libelle: "Stock", href: "#/stock" }, { libelle: "Alertes" }]);
    zone.appendChild(A.entete("Alertes de stock", bas.length ? A.nombre(bas.length, "ingrédient") + " sous le seuil. Notez la commande au fournisseur, puis marquez la livraison reçue : l'alerte disparaît d'elle-même." : null));
    if (!bas.length) { var v = el("div", { classe: "b-carte" }); B.etatVide(v, { picto: "servi", reussite: true, titre: "Aucune alerte", texte: "Tous les ingrédients sont au-dessus de leur seuil.", actions: [{ libelle: "Voir tout le stock", fn: function () { Log.naviguer("#/stock"); } }] }); zone.appendChild(v); return; }
    zone.appendChild(el("div", { classe: "b-alertes", "data-b-alertes": String(bas.length) }, bas.map(function (s) {
      return el("article", { classe: "b-carte b-alerte-stock", "data-id": s.id }, [
        el("div", { classe: "b-alerte-stock__tete" }, [el("a", { classe: "b-carte__titre b-lien-titre", href: "#/stock/" + s.id, texte: s.nom }), pastilleStock(s)]),
        el("p", { classe: "b-carte__texte" }, [el("span", { classe: "b-chiffres", texte: nbTexte(s.quantite) + " " + s.unite }), " en stock pour un seuil de ", el("span", { classe: "b-chiffres", texte: nbTexte(s.seuil) }), " · " + s.fournisseur]),
        el("div", { classe: "b-jauge", role: "img", "aria-label": Math.round(Math.min(1, s.quantite / (s.seuil * 2)) * 100) + " % du stock conseillé" }, [el("span", { classe: "b-jauge__plein" + (L.etatStock(s) === "rupture" ? " b-jauge__plein--alerte" : ""), style: { width: Math.round(Math.min(1, s.quantite / (s.seuil * 2)) * 100) + "%" } })]),
        el("div", { classe: "b-ligne-outils" }, [s.commande ? bouton("Marquer la livraison reçue", { action: true, petit: true, test: "recu-" + s.id, fn: function () { recevoir(s); } }) : bouton("Commander " + Math.max(1, Math.ceil(s.seuil * 2 - s.quantite)) + " " + s.unite, { action: true, petit: true, test: "commander-" + s.id, fn: function () { commander(s); } })])
      ]);
    })));
  }
  function ficheStock(zone, id) {
    var s = bus.obtenir("stock", id);
    if (!s) { Log.poserFil([{ libelle: "Stock", href: "#/stock" }, { libelle: "Introuvable" }]); B.etatVide(zone, { picto: "recherche", titre: "Cet ingrédient n'existe pas" }); return; }
    Log.poserFil([{ libelle: "Stock", href: "#/stock" }, { libelle: s.nom }]);
    function nombreValide(v, max) { var n = Number(String(v).replace(",", ".")); return isNaN(n) || n < 0 || n > max ? "Nombre entre 0 et " + max + "." : null; }
    var triS = bus.prefs.lire("tri:stock", { col: "etat", sens: "asc" }), colS = COLONNES_STOCK.filter(function (c) { return c.id === triS.col; })[0] || COLONNES_STOCK[5];
    var tousS = L.trier(bus.tous("stock"), colS.valeur, triS.sens), indexS = 0;   /* même ordre que la liste */
    tousS.forEach(function (x, i) { if (x.id === s.id) { indexS = i; } });
    zone.appendChild(el("div", { classe: "b-form" }, [
      el("div", { classe: "b-form__entete" }, [lien("Stock", "#/stock", "b-bouton b-bouton--petit b-bouton--discret"), V.pager({ index: indexS, total: tousS.length, aller: function (i) { Log.naviguer("#/stock/" + tousS[i].id); } })]),
      el("div", { classe: "b-form__barre" }, [el("div", { classe: "b-form__actions" }, [
        L.etatStock(s) !== "ok" && !s.commande ? bouton("Commander au fournisseur", { action: true, fn: function () { commander(s); } }) : null,
        s.commande ? bouton("Marquer la livraison reçue", { action: true, fn: function () { recevoir(s); } }) : null
      ])]),
      el("div", { classe: "b-carte b-fiche" }, [
        el("div", { classe: "b-fiche__tete" }, [el("div", { classe: "b-fiche__titre" }, [el("p", { classe: "b-fiche__sur", texte: "Ingrédient · " + s.categorie }), el("h1", { classe: "b-entete__titre", texte: s.nom }), el("div", { classe: "b-fiche__etat" }, [pastilleStock(s)])]),
          V.boutonsIntelligents([{ id: "fournisseur", valeur: bus.tous("stock").filter(function (x) { return x.fournisseur === s.fournisseur; }).length, libelle: "ingrédients chez " + s.fournisseur, icone: "liste", href: "#/stock?" + L.etatVersTexte(L.ajouterFacette(L.etatVide(), "fournisseur", s.fournisseur)) }])]),
        el("div", { classe: "b-fiche__grille" }, [
          A.champEdition("Quantité (" + s.unite + ")", { cle: "quantite", type: "number", min: 0, borneMax: 100000, valeur: s.quantite, valider: function (v) { return nombreValide(v, 100000); }, surChange: function (v) { ajuster(s, Number(String(v).replace(",", ".")) - s.quantite); } }),
          A.champEdition("Seuil d'alerte (" + s.unite + ")", { cle: "seuil", type: "number", min: 0, borneMax: 10000, valeur: s.seuil, valider: function (v) { return nombreValide(v, 10000); }, surChange: function (v) { bus.modifier("stock", s.id, { seuil: Number(String(v).replace(",", ".")) }, { libelles: { seuil: "Seuil" } }); } }),
          A.champEdition("Fournisseur", { cle: "fournisseur", valeur: s.fournisseur, max: 60, valider: function (v) { return v.replace(/\s/g, "") ? null : "Indiquez un fournisseur."; }, surChange: function (v) { bus.modifier("stock", s.id, { fournisseur: v.replace(/^\s+|\s+$/g, "") }, { libelles: { fournisseur: "Fournisseur" } }); } }),
          A.champLecture("Catégorie", s.categorie)
        ])
      ]),
      V.historique({ lignes: s.historique, surAjouter: function (t) { bus.historiser("stock", s.id, t); } })
    ]));
  }
  var VUES_STOCK = [["liste", "Vue liste", "liste"], ["kanban", "Vue kanban", "kanban"], ["graphique", "Vue graphique", "graphique"]];
  function panneauStock(vue, etat, liste) {
    return V.panneauControle({
      titre: "Stock", def: DEF_STOCK, etat: etat, cleFavoris: "stock", placeholder: "Rechercher un ingrédient, un fournisseur…",
      surChange: function (e) { Log.naviguer(Log.adresse("stock", vue === "liste" ? [] : [vue], L.etatVersTexte(e))); },
      actions: [lien("Voir les alertes", "#/stock/alertes", "b-bouton b-bouton--petit")],
      compteur: A.nombre(liste.length, "ingrédient"),
      vues: A.vuesDe("stock", vue, L.etatVersTexte(etat), VUES_STOCK)
    });
  }
  function bandeauStock(etat, vue) {
    return V.bandeau({
      libelle: "Indicateurs du stock, cliquez pour filtrer", def: DEF_STOCK, donnees: bus.tous("stock"), etat: etat,
      surChange: function (e) { Log.naviguer(Log.adresse("stock", vue === "liste" ? [] : [vue], L.etatVersTexte(e))); },
      tuiles: [
        { id: "tous", libelle: "Tous", filtres: [], aide: function () { return "ingrédients suivis"; } },
        { id: "bas", libelle: "À commander", filtres: ["bas"], ton: function (n) { return n ? "alerte" : null; }, aide: function (n) { return n ? "rupture ou sous le seuil" : "tout est bon"; } },
        { id: "rupture", libelle: "En rupture", filtres: ["rupture"], ton: function (n) { return n ? "alerte" : null; }, aide: function (n) { return n ? "plus rien en réserve" : "aucune rupture"; } },
        { id: "commande", libelle: "Commandés", filtres: ["commande"], aide: function () { return "en attente du fournisseur"; } }
      ]
    });
  }
  function vueFiltreVide(zone, app, vue, titre) {
    var v = el("div", { classe: "b-carte" });
    B.etatVide(v, { picto: "recherche", fantome: vue === "kanban" ? "cartes" : "barres", titre: titre, texte: "Retirez un filtre ou une recherche pour revoir toute la liste.", actions: [{ libelle: "Tout afficher", fn: function () { Log.naviguer("#/" + app + (vue === "liste" ? "" : "/" + vue)); } }] });
    zone.appendChild(v);
  }
  function libelleCourt(nom) {
    if (nom.length <= 9) { return nom; }
    var mots = nom.split(" ");
    if (mots.length > 1 && mots[0].length >= 4 && mots[0].length <= 9 && !/^(pains?|eau|sacs?|bo[iî]tes?)$/i.test(mots[0])) { return mots[0]; }
    return nom.slice(0, 8) + "…";
  }
  /* Mêmes ingrédients, autres angles : colonnes par état (kanban) et niveau de réserve par rapport au seuil (graphique). */
  function vuesStock(zone, vue, etat) {
    var liste = L.filtrer(bus.tous("stock"), DEF_STOCK, etat, {});
    Log.poserFil([{ libelle: "Stock", href: "#/stock" }, { libelle: vue === "kanban" ? "Kanban" : "Graphique" }]);
    zone.appendChild(panneauStock(vue, etat, liste));
    zone.appendChild(bandeauStock(etat, vue));
    if (!bus.tous("stock").length) {
      var v = el("div", { classe: "b-carte" });
      B.etatVide(v, { picto: "boite", fantome: vue === "kanban" ? "cartes" : "barres", titre: "Aucun ingrédient pour l'instant", texte: "Les ingrédients se rangeront ici selon leur niveau de réserve. Chargez un exemple pour voir les alertes de rupture.", actions: [{ libelle: "Charger les données d'exemple", fn: A.chargerExemple }] });
      zone.appendChild(v);
      return;
    }
    if (vue === "kanban") {
      zone.appendChild(V.kanban({
        cle: "stock", elements: L.trier(liste, function (x) { return x.quantite / (x.seuil || 1); }), id: function (x) { return x.id; }, deplacable: false,
        colonnes: [{ id: "rupture", libelle: "En rupture", pastille: "retard", vide: "Aucune rupture." }, { id: "bas", libelle: "Sous le seuil", pastille: "preparer", vide: "Rien sous le seuil." }, { id: "ok", libelle: "Suffisant", pastille: "prete", vide: "Aucun ingrédient ici." }],
        colonneDe: function (x) { return L.etatStock(x); },
        carte: function (x) {
          return el("article", { classe: "b-kcarte" + (L.etatStock(x) === "rupture" ? " b-kcarte--retard" : ""), "aria-label": x.nom }, [
            el("p", { classe: "b-kcarte__titre", texte: x.nom }),
            el("p", { classe: "b-kcarte__texte b-chiffres", texte: x.quantite + " " + x.unite + " en réserve · seuil " + x.seuil }),
            el("div", { classe: "b-kcarte__bas" }, [el("span", { classe: "b-etiquette", texte: x.fournisseur }), x.commande ? el("span", { classe: "b-pastille b-pastille--encours", texte: "Commandé" }) : null])
          ]);
        },
        surDeplacer: function () {}, surOuvrir: function (x) { Log.naviguer("#/stock/" + x.id); },
        progression: function (els) { return { alerte: els.filter(function (x) { return L.etatStock(x) === "rupture"; }).length }; }
      }));
      zone.appendChild(el("p", { classe: "b-aide-bas", texte: "Les colonnes se calculent seules d'après la quantité et le seuil de chaque ingrédient. Ouvrez une carte pour ajuster ou commander." }));
      return;
    }
    if (!liste.length) { vueFiltreVide(zone, "stock", vue, "Aucun ingrédient ne correspond"); return; }
    var donnees = L.trier(liste, function (x) { return x.quantite / (x.seuil || 1); }).map(function (x) {
      var pct = x.seuil ? Math.round(x.quantite / x.seuil * 100) : (x.quantite > 0 ? 100 : 0);
      return { libelle: libelleCourt(x.nom), valeur: pct, actuel: L.etatStock(x) !== "ok", id: x.id,
        titre: x.nom + " : " + x.quantite + " " + x.unite + " pour un seuil de " + x.seuil + " (" + pct + " % du seuil)" };
    });
    zone.appendChild(el("div", { classe: "b-ligne-outils" }, [el("span", { classe: "b-ligne-outils__fin b-texte-doux", texte: "Réserve en % du seuil d'alerte · sous 100 %, il faut commander" })]));
    zone.appendChild(V.graphiqueBarres({
      donnees: donnees, legende: "Niveau de réserve de chaque ingrédient, en pourcentage du seuil d'alerte",
      pasEntier: true, format: function (v) { return v + " %"; }, formatAxe: function (v) { return Math.round(v) + " %"; },
      surClic: function (d) { Log.naviguer("#/stock/" + d.id); }
    }));
    zone.appendChild(el("p", { classe: "b-aide-bas", texte: "Les barres orange sont sous le seuil. Cliquez une barre pour ouvrir l'ingrédient." }));
  }
  Log.app({
    id: "stock",
    badge: function () { return bus.tous("stock").filter(function (s) { return L.etatStock(s) !== "ok"; }).length; },
    menu: function (route) {
      var tous = bus.tous("stock"), vue = route.chemin[0] || "liste";
      var bas = tous.filter(function (s) { return L.etatStock(s) !== "ok"; }).length;
      return [{ groupe: "Stock" }, { libelle: "Tous les ingrédients", href: "#/stock", actif: (vue === "liste" || vue === "kanban" || vue === "graphique") && !route.requete, compteur: tous.length },
        { libelle: "Alertes", href: "#/stock/alertes", actif: vue === "alertes", compteur: bas, alerte: bas > 0, test: "nav-alertes" },
        { groupe: "Regrouper" }, { libelle: "Par fournisseur", href: "#/stock?g=fournisseur", actif: route.requete === "g=fournisseur" }, { libelle: "Par catégorie", href: "#/stock?g=categorie", actif: route.requete === "g=categorie" }];
    },
    rendre: function (zone, route) {
      var vue = route.chemin[0] || "liste";
      if (vue === "alertes") { alertes(zone); return; }
      if (vue === "kanban" || vue === "graphique") { vuesStock(zone, vue, L.texteVersEtat(route.requete)); return; }
      if (vue !== "liste") { ficheStock(zone, vue); return; }
      var etat = L.texteVersEtat(route.requete);
      var liste = L.filtrer(bus.tous("stock"), DEF_STOCK, etat, {});
      var tri = bus.prefs.lire("tri:stock", { col: "etat", sens: "asc" });
      var col = COLONNES_STOCK.filter(function (c) { return c.id === tri.col; })[0] || COLONNES_STOCK[5];
      Log.poserFil([{ libelle: "Stock", href: "#/stock" }, { libelle: "Ingrédients" }]);
      zone.appendChild(panneauStock("liste", etat, liste));
      zone.appendChild(bandeauStock(etat, "liste"));
      zone.appendChild(V.liste({
        cle: "stock", colonnes: COLONNES_STOCK, id: function (s) { return s.id; },
        groupes: L.regrouper(L.trier(liste, col.valeur, tri.sens), DEF_STOCK, etat.groupe, {}),
        tri: tri, surTri: function (t) { bus.prefs.ecrire("tri:stock", t); },
        surOuvrir: function (s) { Log.naviguer("#/stock/" + s.id); },
        classeLigne: function (s) { return L.etatStock(s) === "rupture" ? "b-ligne--retard" : null; },
        actionsGroupees: [{ libelle: "Commander au fournisseur", action: true, fn: function (ids) {
          var n = 0;
          ids.forEach(function (id) { var s = bus.obtenir("stock", id); if (s && !s.commande) { commander(s); n++; } });
          V.viderSelection("stock");
          Log.rendre();
        } }],
        vide: A.videListe("stock", { titre: "Aucun ingrédient ne correspond", texte: "Retirez un filtre ou une recherche pour revoir tout le stock.", actions: [{ libelle: "Tout afficher", fn: function () { Log.naviguer("#/stock"); } }] },
          { picto: "boite", titre: "Aucun ingrédient pour l'instant", texte: "Le stock affiche les quantités, les seuils et les fournisseurs. Chargez un exemple pour voir les alertes de rupture à l'œuvre." })
      }));
    }
  });

  /* ---------------------------------------------------------------------
     3. Bibliothèque (schéma du menu Apps d'Odoo, avec le catalogue réel)
     ------------------------------------------------------------------- */
  var TEINTES_FAMILLE = { canaux: "#c2a965", plateformes: "#c2a965", equipement: "#c2a965", modules: "#c2a965" };
  var CLE_LOCAUX = "modules-installes";
  function PM() { return racine.PelyoModules; }
  function manifestes() { return PM() ? PM().manifestes() : []; }
  function installes() {
    var reels = PM() ? PM().actifs() : [];
    var locaux = bus.prefs.lire(CLE_LOCAUX, []) || [];
    return reels.concat(locaux.filter(function (x) { return reels.indexOf(x) < 0; }));
  }
  function manifeste(id) { return PM() ? PM().manifeste(id) : null; }
  function iconeModule(m, taille) {
    var s = el("span", { classe: "b-icone b-icone--trait b-icone--gestion" + (taille ? " b-icone--" + taille : ""), html: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + String((m.presentation && m.presentation.icone) || "M5 5h14v14H5z").replace(/[^MmLlHhVvCcSsQqTtAaZz0-9.,\s-]/g, "") + '"/></svg>' });
    s.style.setProperty("--teinte", TEINTES_FAMILLE[m.famille] || "#c2a965");
    /* Les plateformes ont leur propre repère (carré, rond, losange) et leurs initiales : plus trois sacs identiques. */
    var rep = { uber_eats: ["carre", "UE"], deliveroo: ["rond", "D"], just_eat: ["losange", "JE"] }[m.id];
    if (rep) {
      var forme = rep[0] === "rond" ? '<circle cx="12" cy="12" r="8.5"/>' : (rep[0] === "losange" ? '<path d="M12 3l9 9-9 9-9-9z"/>' : '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/>');
      s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + forme + '<text x="12" y="15.2" text-anchor="middle" class="b-g-init">' + rep[1] + '</text></svg>';
    }
    return s;
  }
  function pastilleModule(etat) {
    var c = { installe: "b-pastille--prete", configurer: "b-pastille--preparer", disponible: "", pilotes: "" }[etat] || "";
    return el("span", { classe: "b-pastille " + c, "data-etat-module": etat, texte: L.LIBELLES_ETAT_MODULE[etat] });
  }
  function permissionsTexte(m) {
    var P = (racine.PelyoCatalogue && racine.PelyoCatalogue.permissions) || {};
    return (m.permissions || []).map(function (p) { return P[p] ? P[p].description : p; });
  }
  function slotsTexte(m) {
    var S = (racine.PelyoCatalogue && racine.PelyoCatalogue.slots) || {};
    return (m.slots || []).map(function (s) { return S[s] ? S[s].description : s; });
  }
  function installer(id) {
    var ordre = L.ordreInstallation(id, manifestes(), installes()), faits = [];
    var i, x, mx, r;
    for (i = 0; i < ordre.length; i++) {
      x = ordre[i]; mx = manifeste(x);
      if (!mx || mx.statut === "bientot") { return { ok: false, raison: "« " + (mx ? mx.nom : x) + " » arrive après les pilotes." }; }
      if (L.chargeable(mx)) {
        r = PM().activer(x);
        if (!r.ok) { return { ok: false, raison: "Le chargeur a refusé « " + mx.nom + " » (" + r.raison + ")." }; }
      } else {
        var l = bus.prefs.lire(CLE_LOCAUX, []) || [];
        if (l.indexOf(x) < 0) { l.push(x); bus.prefs.ecrire(CLE_LOCAUX, l); }
      }
      faits.push(x);
    }
    bus.emettre("module.installe", { id: id, avec: faits });
    return { ok: true, faits: faits };
  }
  function desinstaller(id) {
    var dependants = L.impactRetrait(id, manifestes(), installes());
    dependants.concat([id]).forEach(function (x) {
      var mx = manifeste(x);
      if (mx && L.chargeable(mx)) { PM().desactiver(x, true); }
      var l = (bus.prefs.lire(CLE_LOCAUX, []) || []).filter(function (y) { return y !== x; });
      bus.prefs.ecrire(CLE_LOCAUX, l);
    });
    bus.emettre("module.desinstalle", { id: id, avec: dependants });
    return dependants;
  }
  function liste(titre, items, vide) {
    return el("div", { classe: "b-touche" }, [el("h3", { classe: "b-touche__titre", texte: titre }), items.length ? el("ul", { classe: "b-touche__liste" }, items.map(function (t) { return el("li", {}, [typeof t === "string" ? t : t]); })) : el("p", { classe: "b-carte__texte", texte: vide })]);
  }
  /* Fenêtre « ce que ça touche » avant d'installer ou de retirer. */
  function fenetreImpact(m, mode) {
    var inst = installes();
    var fen = V.modale({ titre: (mode === "installer" ? "Installer « " : "Désinstaller « ") + m.nom + " »", id: "impact-" + mode });
    fen.boite.classList.add("b-fenetre-modale--etroite");
    if (mode === "installer") {
      var ordre = L.ordreInstallation(m.id, manifestes(), inst);
      var avec = ordre.filter(function (x) { return x !== m.id; }).map(function (x) { var y = manifeste(x); return y ? y.nom : x; });
      fen.corps.appendChild(el("p", { classe: "b-carte__texte", texte: m.accroche }));
      fen.corps.appendChild(liste("Installé en même temps", avec, "Rien d'autre : ce module ne dépend d'aucun autre."));
      fen.corps.appendChild(liste("Données qu'il pourra lire ou utiliser", permissionsTexte(m), "Aucune donnée du restaurant."));
      fen.corps.appendChild(liste("Où il apparaît", slotsTexte(m).concat(m.presentation && m.presentation.ou ? ["Espace gérant : " + m.presentation.ou] : []), L.chargeable(m) ? "Aucun écran ajouté." : "Une connexion à configurer avec nous (pas d'écran ajouté)."));
      fen.corps.appendChild(liste("Prix", [L.prixTexte(m.prix) || "Pas de prix indiqué dans le catalogue pour ce module."], ""));
      fen.actions.appendChild(bouton("Annuler", { fn: function () { fen.fermer(); } }));
      fen.actions.appendChild(bouton("Installer", { action: true, test: "confirmer-installation", fn: function () {
        var r = installer(m.id);
        fen.fermer();
        if (!r.ok) { B.toast(r.raison, { type: "alerte" }); return; }
        B.toast("« " + m.nom + " » " + (L.chargeable(m) ? "est installé : il est actif tout de suite, ici et dans l'espace gérant." : "est ajouté. Il reste à le configurer (connexion) avec nous."), { type: "succes" });
        Log.rendre();
      } }));
    } else {
      var dep = L.impactRetrait(m.id, manifestes(), inst).map(function (x) { var y = manifeste(x); return y ? y.nom : x; });
      fen.corps.appendChild(el("p", { classe: "b-alerte-texte", texte: dep.length ? "Ces modules dépendent de « " + m.nom + " » et seront retirés aussi." : "Aucun autre module n'en dépend." }));
      fen.corps.appendChild(liste("Retirés avec lui", dep, "Aucun."));
      fen.corps.appendChild(liste("Vos données", [m.desinstallation === "garder_reglages" ? "Vos réglages et votre historique sont gardés : le réinstaller reprend où vous en étiez." : "Les données propres au module sont gardées 30 jours."], ""));
      fen.actions.appendChild(bouton("Garder", { fn: function () { fen.fermer(); } }));
      fen.actions.appendChild(bouton("Désinstaller", { danger: true, test: "confirmer-desinstallation", fn: function () {
        var d = desinstaller(m.id);
        fen.fermer();
        B.toast("« " + m.nom + " » désinstallé" + (d.length ? " avec " + A.nombre(d.length, "module dépendant", "modules dépendants") : "") + ".", { type: "info" });
        Log.rendre();
      } }));
    }
    var b = fen.boite.querySelector(".b-modale__actions .b-bouton");
    if (b) { b.focus(); }
  }
  function prevenir(m) {
    var l = bus.prefs.lire("modules-prevenir", []) || [];
    if (l.indexOf(m.id) < 0) { l.push(m.id); bus.prefs.ecrire("modules-prevenir", l); }
    B.toast("Noté : « " + m.nom + " » apparaîtra en tête de la Bibliothèque dès son ouverture.", { type: "info" });
  }
  function boutonPrincipal(m, etat) {
    if (etat === "pilotes") {
      var deja = (bus.prefs.lire("modules-prevenir", []) || []).indexOf(m.id) >= 0;
      return bouton(deja ? "Vous serez prévenu" : "Être prévenu", { petit: true, desactive: deja, test: "prevenir-" + m.id, fn: function () { prevenir(m); } });
    }
    if (etat === "disponible") { return bouton("Installer", { petit: true, action: true, test: "installer-" + m.id, fn: function () { fenetreImpact(m, "installer"); } }); }
    if (etat === "configurer") { return el("a", { classe: "b-bouton b-bouton--petit b-bouton--action", href: "demo.html", texte: "Configurer" }); }
    return lien("Ouvrir la fiche", "#/bibliotheque/" + m.id, "b-bouton b-bouton--petit");
  }
  function ficheModule(zone, m) {
    var etat = L.etatModule(m, installes());
    Log.poserFil([{ libelle: "Bibliothèque", href: "#/bibliotheque" }, { libelle: m.nom }]);
    var famille = ((racine.PelyoCatalogue && racine.PelyoCatalogue.familles) || []).filter(function (f) { return f.id === m.famille; })[0];
    var p = m.presentation || {};
    var ce = (p.etapes || []).slice();
    if (!ce.length && p.integration) { ce = ["Les commandes " + p.integration.nom + " arrivent directement en cuisine, sans tablette en plus.", "Passe par un intermédiaire : " + (p.integration.intermediaires || []).join(", ") + "."]; }
    if (!ce.length) { ce = [m.accroche]; }
    var deps = (m.requiert || []).map(function (d) { var x = manifeste(d); return el("span", {}, [lien(x ? x.nom : d, "#/bibliotheque/" + d), " · ", pastilleModule(L.etatModule(x, installes()))]); });
    var reco = (m.recommande || []).map(function (d) { var x = manifeste(d); return lien(x ? x.nom : d, "#/bibliotheque/" + d); });
    var actions = el("div", { classe: "b-ligne-outils" }, [
      etat === "disponible" ? bouton("Installer", { action: true, test: "fiche-installer", fn: function () { fenetreImpact(m, "installer"); } }) : null,
      etat === "installe" || etat === "configurer" ? bouton("Désinstaller", { danger: true, test: "fiche-desinstaller", fn: function () { fenetreImpact(m, "desinstaller"); } }) : null,
      etat === "configurer" ? el("a", { classe: "b-bouton b-bouton--action", href: "demo.html", texte: "Configurer dans l'espace gérant" }) : null,
      etat === "pilotes" ? boutonPrincipal(m, etat) : null,
      lien("Retour à la Bibliothèque", "#/bibliotheque", "b-bouton b-bouton--discret")
    ]);
    zone.appendChild(el("div", { classe: "b-module", "data-module": m.id, "data-etat": etat }, [
      el("div", { classe: "b-module__tete" }, [iconeModule(m), el("div", {}, [
        el("p", { classe: "b-fiche__sur", texte: (famille ? famille.libelle : m.famille) + " · version " + m.version }),
        el("h1", { classe: "b-entete__titre", texte: m.nom }),
        el("p", { classe: "b-entete__texte", texte: m.accroche }),
        el("div", { classe: "b-fiche__etat" }, [pastilleModule(etat)])
      ])]),
      actions,
      el("div", { classe: "b-module__grille" }, [
        el("section", { classe: "b-carte" }, [el("h2", { classe: "b-carte__titre", texte: "Ce que ça fait pour votre restaurant" }), el("ol", { classe: "b-module__etapes" }, ce.map(function (t) { return el("li", { texte: t }); })),
          p.gain ? el("p", { classe: "b-carte__texte", texte: "Ordre de grandeur annoncé : " + p.gain.nb + " " + p.gain.quoi + " par mois (≈ " + p.gain.eur + " €), selon notre estimation." }) : null]),
        el("section", { classe: "b-carte" }, [el("h2", { classe: "b-carte__titre", texte: "Prix" }), el("p", { classe: "b-carte__texte", "data-b-prix": "", texte: L.prixTexte(m.prix) || (m.statut === "bientot" ? "Annoncé à l'ouverture, après les pilotes." : "Pas de prix indiqué dans le catalogue pour ce module.") })]),
        el("section", { classe: "b-carte" }, [liste("Données partagées", permissionsTexte(m), "Aucune donnée du restaurant.")]),
        el("section", { classe: "b-carte" }, [liste("Dépendances", deps, "Aucune : il s'installe seul."), reco.length ? liste("Recommandé avec", reco, "") : null]),
        el("section", { classe: "b-carte" }, [liste("Où il se branche", slotsTexte(m).concat(p.ou ? ["Espace gérant : " + p.ou] : []), "Aucun écran : il travaille en arrière-plan.")]),
        p.integration ? el("section", { classe: "b-carte" }, [el("h2", { classe: "b-carte__titre", texte: "Comment ça se branche" }), el("p", { classe: "b-carte__texte", texte: p.integration.accord })]) : null
      ])
    ]));
  }
  function carteApp(a) {
    return el("a", { classe: "b-carte b-biblio__carte", href: "#/" + a.id, "data-carte": a.id }, [
      el("div", { classe: "b-biblio__haut" }, [Log.icone(a, 40), pastilleModule(a.bientot ? "pilotes" : "installe")]),
      el("h3", { classe: "b-biblio__nom", texte: a.nom }),
      el("p", { classe: "b-biblio__texte", texte: a.bientot ? a.bientot.phrase : "App du logiciel, incluse dans votre forfait." })
    ]);
  }
  function bibliotheque(zone, route) {
    var q = {};
    String(route.requete || "").split("&").forEach(function (m) { var i = m.indexOf("="); if (i > 0) { try { q[m.slice(0, i)] = decodeURIComponent(m.slice(i + 1)); } catch (e) { /* ignoré */ } } });
    var onglet = q.t === "apps" ? "apps" : "extensions", filtre = q.e || "tous", famille = q.fam || "";
    function adresseB(changes) {
      var o = { t: onglet, e: filtre, fam: famille }, k;
      for (k in changes) { if (changes.hasOwnProperty(k)) { o[k] = changes[k]; } }
      var p = [];
      if (o.t !== "extensions") { p.push("t=" + o.t); }
      if (o.e !== "tous") { p.push("e=" + o.e); }
      if (o.fam) { p.push("fam=" + encodeURIComponent(o.fam)); }
      return "#/bibliotheque" + (p.length ? "?" + p.join("&") : "");
    }
    Log.poserFil([{ libelle: "Bibliothèque", href: "#/bibliotheque" }, { libelle: onglet === "apps" ? "Apps" : "Extensions" }]);
    var inst = installes();
    var champ = el("input", { classe: "b-saisie b-biblio__recherche", type: "search", placeholder: "Rechercher un module, une plateforme…", "aria-label": "Rechercher dans la Bibliothèque", "data-b-recherche-vue": "", "data-focus": "recherche-biblio" });
    zone.appendChild(el("div", { classe: "b-pc" }, [
      el("div", { classe: "b-pc__ligne" }, [el("h1", { classe: "b-pc__titre", texte: "Bibliothèque" }), el("p", { classe: "b-pc__sous b-texte-doux", texte: "Les apps du logiciel et les modules à ajouter. Avant chaque installation, une fenêtre montre ce que ça touche." })]),
      el("div", { classe: "b-pc__ligne b-pc__ligne--recherche" }, [
        el("div", { classe: "b-segments", role: "group", "aria-label": "Type" }, [["apps", "Apps"], ["extensions", "Extensions"]].map(function (o) { return el("a", { classe: "b-segments__lien", href: adresseB({ t: o[0], fam: "" }), "aria-pressed": onglet === o[0] ? "true" : "false", "data-onglet": o[0], texte: o[1] }); })),
        el("div", { classe: "b-segments", role: "group", "aria-label": "État" }, [["tous", "Tous"], ["installe", "Installés"], ["non", "Non installés"]].map(function (o) { return el("a", { classe: "b-segments__lien", href: adresseB({ e: o[0] }), "aria-pressed": filtre === o[0] ? "true" : "false", "data-filtre-etat": o[0], texte: o[1] }); })),
        champ
      ])
    ]));
    var grille = el("div", { classe: "b-biblio", "data-b-biblio": onglet });
    var cartes = [];
    if (onglet === "apps") {
      Log.apps().forEach(function (a) {
        var ok = !a.bientot;
        if ((filtre === "installe" && !ok) || (filtre === "non" && ok)) { return; }
        var c = carteApp(a);
        cartes.push({ n: c, texte: L.normaliser(a.nom + " " + (a.bientot ? a.bientot.phrase : "")) });
      });
    } else {
      var familles = (racine.PelyoCatalogue && racine.PelyoCatalogue.familles) || [];
      zone.appendChild(el("div", { classe: "b-puces", role: "group", "aria-label": "Familles" }, [el("a", { classe: "b-puce", href: adresseB({ fam: "" }), "aria-pressed": !famille ? "true" : "false", texte: "Toutes" })].concat(familles.map(function (f) {
        return el("a", { classe: "b-puce", href: adresseB({ fam: f.id }), "aria-pressed": famille === f.id ? "true" : "false", "data-famille": f.id, texte: f.libelle });
      }))));
      var prevenir2 = bus.prefs.lire("modules-prevenir", []) || [];
      L.trier(manifestes(), function (m) { return (m.statut === "bientot" ? 1000 : 0) + (m.ordre || 0); }).forEach(function (m) {
        var etat = L.etatModule(m, inst), estInst = etat === "installe" || etat === "configurer";
        if ((filtre === "installe" && !estInst) || (filtre === "non" && estInst)) { return; }
        if (famille && m.famille !== famille) { return; }
        var c = el("article", { classe: "b-carte b-biblio__carte", "data-carte": m.id, "data-etat": etat }, [
          el("div", { classe: "b-biblio__haut" }, [iconeModule(m, 40), pastilleModule(etat)]),
          el("h3", { classe: "b-biblio__nom" }, [el("a", { classe: "b-lien-titre", href: "#/bibliotheque/" + m.id, texte: m.nom })]),
          el("p", { classe: "b-biblio__texte", texte: m.accroche }),
          el("div", { classe: "b-biblio__bas" }, [el("span", { classe: "b-biblio__prix b-texte-doux", texte: L.prixTexte(m.prix) ? L.prixTexte(m.prix).split(" · ")[0] : (prevenir2.indexOf(m.id) >= 0 ? "Vous serez prévenu" : "") }), boutonPrincipal(m, etat)])
        ]);
        c.addEventListener("click", protege("carte module", function (e) { if (e.target.closest && e.target.closest("a, button")) { return; } Log.naviguer("#/bibliotheque/" + m.id); }));
        cartes.push({ n: c, texte: L.normaliser(m.id.replace(/_|-/g, " ") + " " + m.nom + " " + m.accroche + " " + m.famille) });
      });
    }
    var vide = el("p", { classe: "b-biblio__vide b-texte-doux", hidden: true, texte: "Rien ne correspond. Essayez « livraison », « avis » ou « SMS »." });
    cartes.forEach(function (c) { grille.appendChild(c.n); });
    zone.appendChild(grille);
    zone.appendChild(vide);
    if (!cartes.length) { vide.hidden = false; vide.textContent = filtre === "installe" ? "Aucun module installé pour l'instant." : "Tout est déjà installé."; }
    /* Recherche en place (sans recharger la vue : le curseur reste dans le champ). */
    champ.value = q.q || "";
    function filtrerCartes() {
      var t = L.normaliser(champ.value), n = 0;
      cartes.forEach(function (c) { var ok = !t || t.split(" ").every(function (m) { return c.texte.indexOf(m) >= 0; }); c.n.hidden = !ok; if (ok) { n++; } });
      vide.hidden = n > 0 || !cartes.length;
      grille.setAttribute("data-visibles", String(n));
    }
    champ.addEventListener("input", protege("recherche bibliothèque", filtrerCartes));
    filtrerCartes();
  }
  Log.app({
    id: "bibliotheque",
    menu: function (route) {
      var inst = installes(), ms = manifestes();
      var familles = (racine.PelyoCatalogue && racine.PelyoCatalogue.familles) || [];
      var r = [{ groupe: "Bibliothèque" },
        { libelle: "Extensions", href: "#/bibliotheque", actif: !route.chemin.length && !/t=apps/.test(route.requete) && !/e=/.test(route.requete), compteur: ms.length },
        { libelle: "Apps du logiciel", href: "#/bibliotheque?t=apps", actif: /t=apps/.test(route.requete), compteur: Log.apps().length },
        { libelle: "Installés", href: "#/bibliotheque?e=installe", actif: /e=installe/.test(route.requete), compteur: inst.filter(function (x) { return !!manifeste(x); }).length },
        { groupe: "Familles" }];
      familles.forEach(function (f) { r.push({ libelle: f.libelle, href: "#/bibliotheque?fam=" + f.id, actif: route.requete === "fam=" + f.id, compteur: ms.filter(function (m) { return m.famille === f.id; }).length }); });
      return r;
    },
    rendre: function (zone, route) {
      if (route.chemin[0]) {
        var m = manifeste(route.chemin[0]);
        if (!m) { Log.poserFil([{ libelle: "Bibliothèque", href: "#/bibliotheque" }, { libelle: "Introuvable" }]); B.etatVide(zone, { picto: "recherche", titre: "Ce module n'existe pas dans le catalogue", actions: [{ libelle: "Voir la Bibliothèque", fn: function () { Log.naviguer("#/bibliotheque"); } }] }); return; }
        ficheModule(zone, m);
        return;
      }
      if (!PM()) { throw new Error("Le chargeur de modules (modules.js) n'est pas chargé."); }
      bibliotheque(zone, route);
    }
  });

  /* ---------------------------------------------------------------------
     4. Réglages
     ------------------------------------------------------------------- */
  var SECTIONS = [
    { id: "compte", libelle: "Compte", texte: "Votre profil. Ces champs s'enregistrent ensemble." },
    { id: "restaurant", libelle: "Restaurant", texte: "Ce que voient vos clients et ce que l'IA leur annonce." },
    { id: "apparence", libelle: "Apparence", texte: "Effet immédiat, gardé sur cet appareil." },
    { id: "clavier", libelle: "Clavier", texte: "Tout le logiciel se pilote au clavier." },
    { id: "notifications", libelle: "Notifications", texte: "Ce qui vous prévient, et quand." },
    { id: "donnees", libelle: "Données et diagnostic", texte: "Démonstration, sauvegarde de vos réglages, état du logiciel." }
  ];
  var DEFAUT_COMPTE = { nom: D.RESTAURANT.gerant, courriel: "ines.morel@exemple.fr", telephone: "06 12 34 56 78" };
  var DEFAUT_RESTO = { nom: D.RESTAURANT.nom, adresse: D.RESTAURANT.adresse, telephone: D.RESTAURANT.telephone, delaiEmporter: 20, delaiLivraison: 35, tva: "10 %" };
  var brouillon = null;

  function segments(nom, choix, valeur, surChoix) {
    return el("div", { classe: "b-segments", role: "group", "aria-label": nom, "data-reglage-segments": nom }, choix.map(function (c) {
      return el("button", { type: "button", "aria-pressed": c[0] === valeur ? "true" : "false", "data-valeur": c[0], texte: c[1], on: { click: function () { if (c[0] !== valeur) { surChoix(c[0]); } } } });
    }));
  }
  function interrupteur(nom, cle, defaut) {
    var v = !!bus.prefs.lire(cle, defaut);
    var i = el("input", { type: "checkbox", role: "switch", "aria-label": nom, "data-reglage": cle });
    i.checked = v;
    i.addEventListener("change", protege("réglage " + cle, function () {
      var avant = v;
      bus.prefs.ecrire(cle, i.checked);
      B.toast(nom + (i.checked ? " : activé." : " : désactivé."), { type: "info", action: { libelle: "Annuler", fn: function () { bus.prefs.ecrire(cle, avant); } } });
    }));
    return el("label", { classe: "b-interrupteur" }, [i, el("span", { classe: "b-interrupteur__piste" })]);
  }
  function appliquerApparence() {
    var h = doc.documentElement;
    var dens = bus.prefs.lire("densite", "auto");
    h.setAttribute("data-b-densite", dens === "auto" ? (racine.innerHeight < 800 ? "compacte" : "confortable") : dens);
    if (bus.prefs.lire("mouvement", "auto") === "reduit") { h.setAttribute("data-b-mouvement", "reduit"); } else { h.removeAttribute("data-b-mouvement"); }
  }
  racine.__bMesurer = appliquerApparence;
  bus.on("pref.change", function (d) { if (d && (d.cle === "densite" || d.cle === "mouvement")) { appliquerApparence(); } });

  /* Chaque ligne : { section, id, libelle, aide, motsCles, controle() } */
  function lignesReglages() {
    var l = [];
    function ajouter(section, id, libelle, aide, motsCles, controle) { l.push({ section: section, id: id, libelle: libelle, aide: aide, motsCles: motsCles || [], controle: controle }); }
    /* Apparence */
    ajouter("apparence", "theme", "Thème", "Sombre par défaut, plus reposant en cuisine. Clair pour une salle très lumineuse.", ["sombre", "clair", "nuit", "couleur"], function () {
      return segments("Thème", [["sombre", "Sombre"], ["clair", "Clair"]], B.theme.lire(), function (v) { var avant = B.theme.lire(); B.theme.poser(v); B.toast("Thème " + v + ".", { type: "info", action: { libelle: "Annuler", fn: function () { B.theme.poser(avant); } } }); });
    });
    ajouter("apparence", "densite", "Densité des listes", "Compacte : plus de lignes à l'écran. Automatique : compacte sur les écrans de moins de 800 px de haut.", ["compacte", "confortable", "lignes", "taille"], function () {
      return segments("Densité", [["auto", "Automatique"], ["confortable", "Confortable"], ["compacte", "Compacte"]], bus.prefs.lire("densite", "auto"), function (v) { var avant = bus.prefs.lire("densite", "auto"); bus.prefs.ecrire("densite", v); B.toast("Densité : " + v + ".", { type: "info", action: { libelle: "Annuler", fn: function () { bus.prefs.ecrire("densite", avant); } } }); });
    });
    ajouter("apparence", "mouvement", "Animations", "Réduites : aucune animation de déplacement (le réglage du système est toujours respecté).", ["animation", "mouvement", "accessibilite"], function () {
      return segments("Animations", [["auto", "Complètes"], ["reduit", "Réduites"]], bus.prefs.lire("mouvement", "auto"), function (v) { bus.prefs.ecrire("mouvement", v); });
    });
    /* Notifications */
    ajouter("notifications", "notif-nouvelle", "Nouvelle commande", "Un message en bas à droite quand une commande arrive.", ["alerte", "commande", "message"], function () { return interrupteur("Nouvelle commande", "notif-nouvelle", true); });
    ajouter("notifications", "notif-retard", "Commande en retard", "Prévenir dès qu'une commande dépasse l'heure promise.", ["retard", "alerte"], function () { return interrupteur("Commande en retard", "notif-retard", true); });
    ajouter("notifications", "notif-stock", "Stock sous le seuil", "Prévenir quand un ingrédient passe sous son seuil d'alerte.", ["stock", "ingredient", "rupture"], function () { return interrupteur("Stock sous le seuil", "notif-stock", true); });
    ajouter("notifications", "son", "Son", "Un son court avec chaque notification (pas pendant les heures de silence).", ["son", "bip", "volume"], function () { return interrupteur("Son", "son", false); });
    ajouter("notifications", "marge-retard", "Marge avant « en retard »", "Minutes de tolérance après l'heure promise avant d'afficher une commande en rouge (0 à 15). Effet immédiat sur le tableau de bord et les listes.", ["retard", "tolerance", "minutes", "marge"], function () {
      var v = Number(bus.prefs.lire("marge-retard", 0)) || 0;
      var n = el("input", { classe: "b-saisie b-saisie--nombre", type: "number", min: "0", max: "15", step: "1", value: String(v), "aria-label": "Marge avant retard, en minutes", "data-reglage": "marge-retard" });
      var err = el("span", { classe: "b-champ__erreur", hidden: true });
      n.addEventListener("change", protege("marge", function () {
        var x = Number(n.value);
        if (!(x >= 0 && x <= 15) || Math.round(x) !== x) { n.setAttribute("aria-invalid", "true"); err.textContent = "Entre 0 et 15 minutes."; err.hidden = false; return; }
        bus.prefs.ecrire("marge-retard", x);
        B.toast("Marge avant retard : " + x + " min.", { type: "info", action: { libelle: "Annuler", fn: function () { bus.prefs.ecrire("marge-retard", v); } } });
      }));
      return el("span", { classe: "b-reglage__nombre" }, [n, el("span", { classe: "b-texte-doux", texte: "min" }), err]);
    });
    ajouter("notifications", "silence", "Heures de silence", "Aucun son entre ces deux heures (les messages restent affichés).", ["silence", "nuit", "son"], function () {
      var s = bus.prefs.lire("silence", { de: "23:30", a: "10:00" });
      function champHeure(cle, lib) {
        var n = el("input", { classe: "b-saisie b-saisie--heure", type: "text", maxlength: "5", value: s[cle], "aria-label": lib, "data-reglage": "silence-" + cle });
        n.addEventListener("change", protege("silence", function () {
          var h = L.lireHeure(n.value);
          if (h == null) { n.setAttribute("aria-invalid", "true"); B.toast("Heure invalide : écrivez par exemple 23:30.", { type: "alerte" }); return; }
          var o = { de: s.de, a: s.a }; o[cle] = L.heure(h);
          bus.prefs.ecrire("silence", o);
        }));
        return n;
      }
      return el("span", { classe: "b-reglage__nombre" }, [champHeure("de", "Début du silence"), el("span", { classe: "b-texte-doux", texte: "à" }), champHeure("a", "Fin du silence")]);
    });
    /* Clavier */
    ajouter("clavier", "raccourcis", "Raccourcis", "Maintenez Alt pour voir les raccourcis à l'écran. Ctrl+K (⌘K sur Mac) trouve n'importe quelle action, commande, client ou réglage.", ["raccourci", "touche", "clavier", "alt"], function () {
      var t = [["Ctrl+K", "Tout chercher (palette)"], ["Alt+H", "Accueil"], ["Alt+1 … Alt+9", "Ouvrir l'app n° 1 à 9 de la barre"], ["Alt+N", "Nouveau (dans l'app ouverte)"], ["Alt+B", "Revenir en arrière"], ["/", "Aller dans la recherche de la vue"], ["Ctrl+Maj+L", "Thème clair / sombre"], ["Maj+flèche", "Déplacer une carte kanban de colonne"], ["Maj+F10", "Menu contextuel"], ["Entrée / Espace", "Ouvrir / sélectionner une ligne"], ["Échap", "Fermer"]];
      return el("table", { classe: "b-tableau b-tableau--raccourcis", "data-b-raccourcis": String(t.length) }, [el("tbody", {}, t.map(function (r) {
        var k = el("td", { classe: "b-touches" }); r[0].split(" … ").forEach(function (p, i) { if (i) { k.appendChild(doc.createTextNode(" … ")); } if (/^[A-Za-z]/.test(p) && p.indexOf("+") > 0) { k.appendChild(B.touchesRaccourci(p)); } else { k.appendChild(el("kbd", { classe: "b-kbd", texte: p })); } });
        return el("tr", {}, [k, el("td", { texte: r[1] })]);
      }))]);
    });
    /* Données */
    ajouter("donnees", "reinitialiser", "Données de démonstration", "Remet les commandes, clients et stock du jour à zéro (vos réglages et favoris sont gardés).", ["reinitialiser", "demo", "zero", "effacer"], function () {
      return bouton("Réinitialiser", { danger: true, petit: true, test: "reinitialiser", fn: function () {
        B.confirmer({ titre: "Réinitialiser les données de démonstration ?", texte: "Les commandes, clients et stock reviennent à leur état de départ. Ce n'est pas annulable. Vos réglages sont gardés.", confirmer: "Réinitialiser", annuler: "Annuler", danger: true,
          surOui: function () { D.initialiser(bus, { forcer: true }); B.toast("Données de démonstration remises à zéro.", { type: "succes" }); } });
      } });
    });
    ajouter("donnees", "sauvegarde", "Sauvegarder mes réglages", "Télécharge un fichier JSON avec vos réglages et favoris (aucune donnée client).", ["export", "sauvegarde", "json"], function () {
      return bouton("Télécharger", { petit: true, test: "sauvegarde", fn: function () {
        var o = {};
        bus.cles().filter(function (k) { return k.indexOf(bus.PREFIXE + "pref:") === 0; }).forEach(function (k) { try { o[k.slice(bus.PREFIXE.length + 5)] = JSON.parse(racine.localStorage.getItem(k)); } catch (e) { /* ignorée */ } });
        o.theme = B.theme.lire();
        Log.telecharger("pelyo-reglages-" + D.jour() + ".json", JSON.stringify(o, null, 2), "application/json");
        B.toast("Réglages téléchargés.", { type: "succes" });
      } });
    });
    ajouter("donnees", "sante", "État du logiciel", "Fichiers chargés, stockage, incidents récents. Utile si quelque chose ne s'affiche pas.", ["sante", "diagnostic", "erreur", "version"], function () { return lien("Ouvrir", "#/sante", "b-bouton b-bouton--petit"); });
    return l;
  }

  /* Gros formulaires (Compte, Restaurant) : brouillon + barre « modifications non enregistrées ». */
  var FORMULAIRES = {
    compte: { cle: "compte", defaut: DEFAUT_COMPTE, champs: [
      { id: "nom", libelle: "Nom complet", aide: "Affiché dans l'historique et en haut de l'accueil.", valider: function (v) { return v.replace(/\s/g, "").length < 2 ? "Au moins 2 lettres." : null; } },
      { id: "courriel", libelle: "Courriel", aide: "Pour les reçus et la récupération du compte.", type: "email", valider: function (v) { return L.validerCourriel(v) ? null : "Adresse invalide, par exemple prenom@exemple.fr."; } },
      { id: "telephone", libelle: "Téléphone", aide: "Pour qu'on vous joigne en cas de souci pendant le service.", valider: function (v) { return L.validerTelephone(v) ? null : "Numéro français attendu, par exemple 06 12 34 56 78."; } }
    ] },
    restaurant: { cle: "restaurant", defaut: DEFAUT_RESTO, champs: [
      { id: "nom", libelle: "Nom du restaurant", aide: "Celui que l'IA dit au téléphone.", valider: function (v) { return v.replace(/\s/g, "").length < 2 ? "Au moins 2 lettres." : null; } },
      { id: "adresse", libelle: "Adresse", aide: "Pour le retrait et le calcul des zones de livraison.", valider: function (v) { return v.replace(/\s/g, "").length < 6 ? "Adresse trop courte." : null; } },
      { id: "telephone", libelle: "Téléphone du restaurant", aide: "Le numéro que vos clients appellent.", valider: function (v) { return L.validerTelephone(v) ? null : "Numéro français attendu."; } },
      { id: "delaiEmporter", libelle: "Délai à emporter (minutes)", aide: "Annoncé aux clients hors rush. Entre 5 et 90.", type: "number", min: 5, max: 90, valider: function (v) { var n = Number(v); return n >= 5 && n <= 90 && Math.round(n) === n ? null : "Entre 5 et 90 minutes."; } },
      { id: "delaiLivraison", libelle: "Délai de livraison (minutes)", aide: "Annoncé aux clients hors rush. Entre 10 et 120.", type: "number", min: 10, max: 120, valider: function (v) { var n = Number(v); return n >= 10 && n <= 120 && Math.round(n) === n ? null : "Entre 10 et 120 minutes."; } },
      { id: "tva", libelle: "TVA à emporter", aide: "10 % pour la plupart des plats préparés à consommer tout de suite.", type: "select", choix: ["5,5 %", "10 %", "20 %"] }
    ] }
  };
  function formulaireReglages(section) {
    var F = FORMULAIRES[section];
    var enregistre = bus.prefs.lire(F.cle, null) || {};
    var valeurs = {}, k;
    for (k in F.defaut) { if (F.defaut.hasOwnProperty(k)) { valeurs[k] = enregistre[k] != null ? enregistre[k] : F.defaut[k]; } }
    if (!brouillon || brouillon.section !== section) { brouillon = { section: section, valeurs: JSON.parse(JSON.stringify(valeurs)), sale: false }; }
    var barre = el("div", { classe: "b-non-enregistre", role: "region", "aria-label": "Modifications non enregistrées", hidden: !brouillon.sale, "data-b-non-enregistre": "" });
    var champs = {};
    function majSale() {
      var sale = false, c;
      for (c in valeurs) { if (valeurs.hasOwnProperty(c) && String(brouillon.valeurs[c]) !== String(valeurs[c])) { sale = true; } }
      brouillon.sale = sale;
      barre.hidden = !sale;
      Log.gardeSortie(sale ? function () { return "Vos modifications de « " + (section === "compte" ? "Compte" : "Restaurant") + " » ne sont pas enregistrées."; } : null);
    }
    var lignes = F.champs.map(function (c) {
      var n = c.type === "select" ? el("select", { classe: "b-selection b-selection--reglage" }, c.choix.map(function (x) { return el("option", { value: x, texte: x }); }))
        : el("input", { classe: "b-saisie b-saisie--reglage", type: c.type || "text", min: c.min != null ? String(c.min) : null, max: c.max != null ? String(c.max) : null, maxlength: c.type === "number" ? null : "120" });
      n.value = String(brouillon.valeurs[c.id]);
      n.setAttribute("data-reglage", section + "-" + c.id);
      n.setAttribute("data-focus", "reglage-" + section + "-" + c.id);
      n.setAttribute("aria-label", c.libelle);
      var err = el("span", { classe: "b-champ__erreur", hidden: true });
      champs[c.id] = { n: n, err: err, def: c };
      n.addEventListener("input", function () { brouillon.valeurs[c.id] = n.type === "number" ? n.value : n.value; n.removeAttribute("aria-invalid"); err.hidden = true; majSale(); });
      n.addEventListener("change", function () { brouillon.valeurs[c.id] = n.value; majSale(); });
      return el("div", { classe: "b-reglage", "data-ligne-reglage": section + "-" + c.id }, [
        el("div", { classe: "b-reglage__texte" }, [el("p", { classe: "b-reglage__libelle", texte: c.libelle }), el("p", { classe: "b-reglage__aide", texte: c.aide }), err]),
        n
      ]);
    });
    function enregistrer() {
      var erreurs = 0, c;
      for (c in champs) {
        if (!champs.hasOwnProperty(c)) { continue; }
        var x = champs[c], m = x.def.valider ? x.def.valider(String(brouillon.valeurs[c])) : null;
        if (m) { erreurs++; x.n.setAttribute("aria-invalid", "true"); x.err.textContent = m; x.err.hidden = false; }
      }
      if (erreurs) { B.toast(A.nombre(erreurs, "champ") + " à corriger avant d'enregistrer.", { type: "alerte" }); var p = barre.parentNode.querySelector("[aria-invalid=true]"); if (p) { p.focus(); } return; }
      var o = {};
      for (c in brouillon.valeurs) { if (brouillon.valeurs.hasOwnProperty(c)) { o[c] = champs[c] && champs[c].def.type === "number" ? Number(brouillon.valeurs[c]) : String(brouillon.valeurs[c]).replace(/^\s+|\s+$/g, ""); } }
      brouillon = null;
      Log.gardeSortie(null);
      bus.prefs.ecrire(F.cle, o);
      B.toast("Modifications enregistrées.", { type: "succes" });
    }
    barre.appendChild(el("span", { classe: "b-non-enregistre__texte", texte: "Modifications non enregistrées" }));
    barre.appendChild(bouton("Annuler", { petit: true, test: "annuler-modifs", fn: function () { brouillon = null; Log.gardeSortie(null); Log.rendre(); } }));
    barre.appendChild(bouton("Enregistrer", { petit: true, action: true, test: "enregistrer-modifs", fn: enregistrer }));
    majSale();
    var extra = section === "compte" ? el("div", { classe: "b-reglage" }, [
      el("div", { classe: "b-reglage__texte" }, [el("p", { classe: "b-reglage__libelle", texte: "Sessions ouvertes" }), el("p", { classe: "b-reglage__aide", texte: "Cet appareil (navigateur actuel). Déconnecter partout ferme aussi les tablettes de cuisine." })]),
      bouton("Déconnecter partout", { petit: true, danger: true, fn: function () { B.confirmer({ titre: "Déconnecter tous les appareils ?", texte: "En démonstration, rien n'est réellement déconnecté. Sur un vrai compte, chaque appareil redemandera le mot de passe.", confirmer: "Déconnecter partout", danger: true, surOui: function () { B.toast("Demande prise en compte (démonstration : aucun appareil réel).", { type: "info" }); } }); } })
    ]) : null;
    return el("div", { classe: "b-reglages__formulaire" }, [el("div", { classe: "b-carte b-reglages__bloc" }, lignes.concat([extra])), barre]);
  }

  function reglages(zone, route) {
    var section = route.chemin[0] || "apparence";
    var q = /(?:^|&)q=([^&]*)/.exec(route.requete || "");
    var requete = q ? decodeURIComponent(q[1]) : "";
    var S = SECTIONS.filter(function (s) { return s.id === section; })[0] || SECTIONS[2];
    Log.poserFil([{ libelle: "Réglages", href: "#/reglages" }, { libelle: requete ? "Recherche" : S.libelle }]);
    var champ = el("input", { classe: "b-saisie b-reglages__recherche", type: "search", placeholder: "Rechercher un réglage (thème, retard, TVA…)", "aria-label": "Rechercher un réglage", value: requete, "data-b-recherche-vue": "", "data-focus": "recherche-reglages" });
    var resultats = el("div", { classe: "b-reglages__resultats" });
    zone.appendChild(el("div", { classe: "b-reglages__tete" }, [el("h1", { classe: "b-entete__titre", texte: "Réglages" }), champ]));
    zone.appendChild(resultats);
    var toutes = lignesReglages();
    var formulaires = [];
    Object.keys(FORMULAIRES).forEach(function (s) { FORMULAIRES[s].champs.forEach(function (c) { formulaires.push({ section: s, id: s + "-" + c.id, libelle: c.libelle, aide: c.aide, motsCles: [] }); }); });
    function afficher() {
      vider(resultats);
      var t = champ.value.replace(/^\s+|\s+$/g, "");
      if (!t) {
        resultats.appendChild(el("div", { classe: "b-reglages__section", "data-section": S.id }, [el("h2", { classe: "b-section__titre", texte: S.libelle }), el("p", { classe: "b-section__texte", texte: S.texte })]));
        if (FORMULAIRES[S.id]) { resultats.appendChild(formulaireReglages(S.id)); return; }
        resultats.appendChild(el("div", { classe: "b-carte b-reglages__bloc" }, toutes.filter(function (r) { return r.section === S.id; }).map(ligne)));
        return;
      }
      var trouves = L.chercherReglages(t, toutes.concat(formulaires));
      resultats.setAttribute("data-trouves", String(trouves.length));
      if (!trouves.length) { resultats.appendChild(el("p", { classe: "b-texte-doux b-reglages__vide", texte: "Aucun réglage pour « " + t + " ». Essayez « thème », « retard » ou « TVA »." })); return; }
      SECTIONS.forEach(function (s) {
        var ici = trouves.filter(function (r) { return r.section === s.id; });
        if (!ici.length) { return; }
        resultats.appendChild(el("h2", { classe: "b-sous-titre", texte: s.libelle }));
        resultats.appendChild(el("div", { classe: "b-carte b-reglages__bloc" }, ici.map(function (r) {
          if (r.controle) { return ligne(r); }
          return el("div", { classe: "b-reglage b-reglage--trouve", "data-ligne-reglage": r.id }, [el("div", { classe: "b-reglage__texte" }, [el("p", { classe: "b-reglage__libelle", texte: r.libelle }), el("p", { classe: "b-reglage__aide", texte: r.aide })]), lien("Modifier", "#/reglages/" + s.id, "b-bouton b-bouton--petit")]);
        })));
      });
    }
    function ligne(r) {
      return el("div", { classe: "b-reglage" + (r.id === "raccourcis" ? " b-reglage--large" : ""), "data-ligne-reglage": r.id }, [
        el("div", { classe: "b-reglage__texte" }, [el("p", { classe: "b-reglage__libelle", texte: r.libelle }), el("p", { classe: "b-reglage__aide", texte: r.aide })]),
        r.controle()
      ]);
    }
    champ.addEventListener("input", protege("recherche réglages", function () {
      afficher();
      var adr = "#/reglages/" + S.id + (champ.value ? "?q=" + encodeURIComponent(champ.value) : "");
      if (racine.history.replaceState) { racine.history.replaceState(null, "", adr); }
    }));
    afficher();
  }
  Log.app({
    id: "reglages",
    menu: function (route) {
      var s = route.chemin[0] || "apparence";
      return [{ groupe: "Réglages" }].concat(SECTIONS.map(function (x) { return { libelle: x.libelle, href: "#/reglages/" + x.id, actif: x.id === s }; }));
    },
    rendre: reglages
  });

  /* Palette : clients, stock, modules, réglages. */
  var PUCE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  A.paletteFournisseur(function () {
    var r = [];
    bus.tous("clients").forEach(function (k) { r.push({ id: "donnee-" + k.id, libelle: k.nom, groupe: "Clients", type: libelleSegment(L.segmentClient(k)), motsCles: ["client", k.telephone], icone: PUCE, action: function () { Log.naviguer("#/clients/" + k.id); } }); });
    bus.tous("stock").forEach(function (s) { r.push({ id: "donnee-" + s.id, libelle: s.nom, groupe: "Stock", type: L.etatStock(s) === "ok" ? "Stock" : "Sous le seuil", motsCles: ["stock", "ingredient", s.fournisseur], icone: PUCE, action: function () { Log.naviguer("#/stock/" + s.id); } }); });
    r.push({ id: "stock-alertes", libelle: "Alertes de stock", groupe: "Actions", type: "Stock", motsCles: ["rupture", "commander", "fournisseur"], action: function () { Log.naviguer("#/stock/alertes"); } });
    r.push({ id: "premiers-pas", libelle: "Réafficher les premiers pas", groupe: "Actions", type: "Accueil", motsCles: ["demarrage", "bienvenue", "aide", "checklist"], action: function () { bus.prefs.ecrire("premiers-pas:masque", false); Log.naviguer("#/accueil"); Log.rendre(); } });
    r.push({ id: "client-nouveau", libelle: "Nouveau client", groupe: "Actions", type: "Clients", motsCles: ["creer", "fiche"], action: nouveauClient });
    manifestes().forEach(function (m) { r.push({ id: "module-" + m.id, libelle: m.nom, groupe: "Bibliothèque", type: L.LIBELLES_ETAT_MODULE[L.etatModule(m, installes())], motsCles: ["module", "installer", m.famille], icone: PUCE, action: function () { Log.naviguer("#/bibliotheque/" + m.id); } }); });
    lignesReglages().forEach(function (x) { r.push({ id: "reglage-" + x.id, libelle: x.libelle, groupe: "Réglages", type: "Réglage", motsCles: x.motsCles.concat(["reglage", "parametre"]), icone: PUCE, action: function () { Log.naviguer("#/reglages/" + x.section); } }); });
    Object.keys(FORMULAIRES).forEach(function (s) { FORMULAIRES[s].champs.forEach(function (c) { r.push({ id: "reglage-" + s + "-" + c.id, libelle: c.libelle, groupe: "Réglages", type: "Réglage", motsCles: ["reglage", s], icone: PUCE, action: function () { Log.naviguer("#/reglages/" + s); } }); }); });
    return r;
  });
  bus.on("module.installe", function () { A.enregistrerPalette(); });
  bus.on("module.desinstalle", function () { A.enregistrerPalette(); });

  /* Notifications vivantes : nouvelle commande, retard, stock (selon les réglages). */
  var retardsVus = {};
  bus.on("commandes.cree", function (d) {
    if (bus.prefs.lire("notif-nouvelle", true) && d.objet && /téléphone|lien|uber|deliveroo|just eat/i.test(d.objet.canal || "") ) {
      B.toast("Nouvelle commande " + d.objet.num + " (" + d.objet.canal + ").", { type: "info" });
    }
  });
  bus.on("stock.modifie", function (d) {
    if (!bus.prefs.lire("notif-stock", true) || !d.avant || !d.apres) { return; }
    if (L.etatStock(d.avant) === "ok" && L.etatStock(d.apres) !== "ok") { B.toast(d.apres.nom + " passe sous le seuil d'alerte.", { type: "alerte", action: { libelle: "Voir", fn: function () { Log.naviguer("#/stock/alertes"); } } }); }
  });
  racine.setInterval(function () {
    if (!bus.prefs.lire("notif-retard", true)) { return; }
    var m = A.ctx().maintenant, nouveaux = bus.tous("commandes").filter(function (c) { return L.enRetard(c, m) && !retardsVus[c.id]; });
    nouveaux.forEach(function (c) { retardsVus[c.id] = true; });
    if (nouveaux.length && retardsVus.__init) { B.toast(A.nombre(nouveaux.length, "commande") + " vient de passer en retard.", { type: "alerte", action: { libelle: "Voir", fn: function () { Log.naviguer("#/commandes?f=retard"); } } }); Log.rafraichir(); }
    retardsVus.__init = true;
  }, 30000);

  racine.PelyoAppsGestion = { installer: installer, desinstaller: desinstaller, installes: installes, appliquerApparence: appliquerApparence, DEF_CLIENTS: DEF_CLIENTS, DEF_STOCK: DEF_STOCK };
}(window));
