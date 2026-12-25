/* =============================================================================
   PELYO BUREAU — fabrique de PDF et de ZIP, sans dépendance (17 déc. 2026).
   ES5 strict, sans DOM pour la fabrication (testable avec Node). Les bulletins de paie
   se téléchargent en vrais fichiers PDF (texte, tableaux, mentions) : un seul, ou tous
   d'un coup dans une archive ZIP (un PDF par salarié).
   Polices standard du PDF (Helvetica et Helvetica gras), accents français compris.
   Expose window.PelyoPdf.
   ========================================================================== */
(function (racine) {
  "use strict";

  /* Largeurs des caractères Windows-1252 de 32 à 255 (millièmes de corps), Helvetica et Helvetica gras. */
  var LARG = {
    n: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,0,744,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,0,737,333,400,549,333,333,333,576,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,549,611,556,556,556,556,500,556,500],
    b: [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,0,744,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,0,737,333,400,549,333,333,333,576,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,611,611,611,611,611,611,611,549,611,611,611,611,611,556,611,556]
  };
  var SPECIAL = { 8364: 128, 8218: 130, 402: 131, 8222: 132, 8230: 133, 8224: 134, 8225: 135, 710: 136, 8240: 137, 352: 138, 8249: 139, 338: 140, 381: 142, 8216: 145, 8217: 146, 8220: 147, 8221: 148, 8226: 149, 8211: 150, 8212: 151, 732: 152, 8482: 153, 353: 154, 8250: 155, 339: 156, 382: 158, 376: 159, 8722: 45, 8239: 32, 160: 160 };
  function code(c) {
    var u = c.charCodeAt(0);
    if (SPECIAL[u] != null) { return SPECIAL[u]; }
    return u < 256 ? u : 63;
  }
  function largeur(s, taille, gras) {
    var t = gras ? LARG.b : LARG.n, w = 0, i, k;
    s = String(s);
    for (i = 0; i < s.length; i++) { k = code(s.charAt(i)); w += k >= 32 ? t[k - 32] || 0 : 0; }
    return w * taille / 1000;
  }
  function echapper(s) {
    var r = "", i, k;
    s = String(s);
    for (i = 0; i < s.length; i++) {
      k = code(s.charAt(i));
      if (k === 40 || k === 41 || k === 92) { r += "\\" + String.fromCharCode(k); } else if (k < 32) { r += " "; } else { r += String.fromCharCode(k); }
    }
    return r;
  }
  function nb(x) { return (Math.round(x * 100) / 100).toString(); }

  /* ---------------------------------------------------------------------
     1. Le document : pages, texte, traits, rectangles (y compté depuis le haut de la page)
     ------------------------------------------------------------------- */
  function creer(titre) {
    var L = 595.28, H = 841.89, pages = [];
    var doc = { largeur: L, hauteur: H, pages: pages };
    doc.page = function () {
      var flux = [];
      var p = {
        flux: flux,
        texte: function (x, y, s, o) {
          o = o || {};
          var taille = o.taille || 9, gras = !!o.gras, w = largeur(s, taille, gras), px = x;
          if (o.align === "droite") { px = x - w; } else if (o.align === "centre") { px = x - w / 2; }
          flux.push((o.rvb ? nb(o.rvb[0]) + " " + nb(o.rvb[1]) + " " + nb(o.rvb[2]) + " rg " : (o.gris != null ? nb(o.gris) + " g " : "0 g ")) + "BT /" + (gras ? "F2" : "F1") + " " + nb(taille) + " Tf " + nb(px) + " " + nb(H - y) + " Td (" + echapper(s) + ") Tj ET");
          return w;
        },
        ligne: function (x1, y1, x2, y2, ep, gris, rvb) { flux.push((rvb ? nb(rvb[0]) + " " + nb(rvb[1]) + " " + nb(rvb[2]) + " RG " : nb(gris != null ? gris : 0) + " G ") + nb(ep || 0.5) + " w " + nb(x1) + " " + nb(H - y1) + " m " + nb(x2) + " " + nb(H - y2) + " l S"); },
        rect: function (x, y, w, h, gris) { flux.push(nb(gris) + " g " + nb(x) + " " + nb(H - y - h) + " " + nb(w) + " " + nb(h) + " re f 0 g"); },
        rectC: function (x, y, w, h, rvb) { flux.push(nb(rvb[0]) + " " + nb(rvb[1]) + " " + nb(rvb[2]) + " rg " + nb(x) + " " + nb(H - y - h) + " " + nb(w) + " " + nb(h) + " re f 0 g"); },
        cadre: function (x, y, w, h, ep, gris, rvb) { flux.push((rvb ? nb(rvb[0]) + " " + nb(rvb[1]) + " " + nb(rvb[2]) + " RG " : nb(gris != null ? gris : 0) + " G ") + nb(ep || 0.5) + " w " + nb(x) + " " + nb(H - y - h) + " " + nb(w) + " " + nb(h) + " re S"); }
      };
      pages.push(p);
      return p;
    };
    doc.octets = function () {
      var objets = [], n = pages.length, i;
      /* 1 catalogue, 2 pages, 3 police normale, 4 police grasse, puis pour chaque page : contenu puis page */
      objets[1] = "<< /Type /Catalog /Pages 2 0 R >>";
      var kids = [];
      for (i = 0; i < n; i++) { kids.push((6 + i * 2) + " 0 R"); }
      objets[2] = "<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + n + " >>";
      objets[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
      objets[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
      objets[5] = "<< /Title (" + echapper(titre || "Document") + ") /Producer (Pelyo) /Creator (Pelyo) >>";
      for (i = 0; i < n; i++) {
        var contenu = pages[i].flux.join("\n");
        objets[5 + i * 2 + 1] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + nb(L) + " " + nb(H) + "] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + (7 + i * 2) + " 0 R >>";
        objets[5 + i * 2 + 2] = "<< /Length " + contenu.length + " >>\nstream\n" + contenu + "\nendstream";
      }
      var sortie = "%PDF-1.4\n%âãÏÓ\n", offsets = [], k;
      for (k = 1; k < objets.length; k++) { offsets[k] = sortie.length; sortie += k + " 0 obj\n" + objets[k] + "\nendobj\n"; }
      var xref = sortie.length;
      sortie += "xref\n0 " + objets.length + "\n0000000000 65535 f \n";
      for (k = 1; k < objets.length; k++) { sortie += ("0000000000" + offsets[k]).slice(-10) + " 00000 n \n"; }
      sortie += "trailer\n<< /Size " + objets.length + " /Root 1 0 R /Info 5 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
      var oct = new Uint8Array(sortie.length);
      for (k = 0; k < sortie.length; k++) { oct[k] = sortie.charCodeAt(k) & 255; }
      return oct;
    };
    return doc;
  }

  /* ---------------------------------------------------------------------
     2. Le bulletin de paie en PDF (modèle clarifié, mêmes mentions que l'écran)
     d = { soc:{nom,adresse,siret,naf,urssaf,convention}, sal:{nom,civilite,adresse,ss,emploi,entree}, periode:{debut,fin,paiement}, res, cumuls, cpPris, controle, majPar:"…" }
     ------------------------------------------------------------------- */
  function euros(n) {
    var s = Math.abs(n).toFixed(2).replace(".", ","), a = s.split(","), ent = a[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return (n < 0 ? "-" : "") + ent + "," + a[1] + " €";
  }
  function pc(n) { return n == null ? "" : String(n).replace(".", ",") + " %"; }
  function casser(texte, maxLarg, taille, gras) {
    var mots = String(texte).split(" "), lignes = [], cur = "", i;
    for (i = 0; i < mots.length; i++) {
      var essai = cur ? cur + " " + mots[i] : mots[i];
      if (largeur(essai, taille, gras) <= maxLarg || !cur) { cur = essai; } else { lignes.push(cur); cur = mots[i]; }
    }
    if (cur) { lignes.push(cur); }
    return lignes;
  }
  function dessinerBulletin(pdf, d) {
    /* Mise en page au modèle d'un bulletin français courant : cadres employeur et salarié, bandeaux bleus,
       colonnes Base / Taux / Montant / Part employeur, net social, impôt, cadre « Net payé », congés et cumuls, page n/N. */
    var M = 26, W = pdf.largeur - 2 * M, p = pdf.page(), y = M, res = d.res, t = res.totaux;
    var BLEU = [0.07, 0.23, 0.5], CIEL = [0.86, 0.91, 0.97], TEXTE = 7, LH = 9.2;
    function pied(page) { page.texte(M, pdf.hauteur - 18, "Dans votre intérêt et pour vous aider à faire valoir vos droits, conservez ce bulletin de paie sans limitation de durée.", { taille: 6.5, gris: 0.3 }); }
    function nouvelle() { pied(p); p = pdf.page(); y = M; }
    function assurer(h) { if (y + h > pdf.hauteur - 30) { nouvelle(); } }
    function etiquette(x, yy, libelle, valeur, wmax) {
      p.texte(x, yy, libelle, { taille: 6, rvb: BLEU, gras: true });
      var l = casser(valeur == null ? "" : String(valeur), wmax, 7.2, false), k;
      for (k = 0; k < l.length; k++) { p.texte(x + 52, yy + k * 8.5, l[k], { taille: 7.2 }); }
      return Math.max(1, l.length) * 8.5;
    }
    /* Bloc 1 : employeur à gauche, titre et références à droite */
    var hb = 60;
    p.cadre(M, y, 262, hb, 0.6, 0.45);
    p.texte(M + 6, y + 12, d.soc.nom, { taille: 9, gras: true });
    var yy = y + 23;
    casser(d.soc.adresse || "Adresse à renseigner", 248, 7.2, false).forEach(function (l) { p.texte(M + 6, yy, l, { taille: 7.2 }); yy += 8.5; });
    p.texte(M + 6, yy, "SIRET : " + (d.soc.siret || "à renseigner") + "     APE : " + (d.soc.naf || ""), { taille: 7 }); yy += 8.5;
    if (d.soc.urssaf) { casser("Urssaf : " + d.soc.urssaf, 248, 7, false).forEach(function (l) { p.texte(M + 6, yy, l, { taille: 7 }); yy += 8.5; }); }
    var xr = M + 290;
    p.texte(xr, y + 11, "BULLETIN DE SALAIRE", { taille: 12, gras: true });
    p.texte(xr, y + 24, d.periode.debut + "  –  " + d.periode.fin, { taille: 8, gras: true });
    var colR = [["Date de paie", d.periode.paiement], ["N° salarié", d.sal.matricule || ""], ["Période", d.periode.debut.slice(3)]];
    p.ligne(xr, y + 44, M + W, y + 44, 0.8, 0, BLEU);
    colR.forEach(function (c, i) { var x = xr + i * 84; p.texte(x, y + 41, c[0], { taille: 6.5, rvb: BLEU, gras: true }); p.texte(x, y + 54, c[1], { taille: 7.5 }); });
    y += hb + 8;
    /* Bloc 2 : salarié et contrat */
    var h2 = 50;
    p.cadre(M, y, 262, h2, 0.6, 0.45);
    var iy = y + 10;
    iy += etiquette(M + 6, iy, "N° Séc. Soc.", d.sal.ss || "à renseigner", 190);
    iy += etiquette(M + 6, iy, "Emploi", d.sal.emploi, 190);
    iy += etiquette(M + 6, iy, "Contrat", d.sal.entree, 190);
    p.cadre(xr, y, M + W - xr, h2, 0.6, 0.45);
    p.texte(xr + 8, y + 14, (d.sal.civilite ? d.sal.civilite + " " : "") + d.sal.nom, { taille: 9, gras: true });
    var ay = y + 26;
    casser(d.sal.adresse || "Adresse à renseigner", M + W - xr - 16, 7.2, false).forEach(function (l) { p.texte(xr + 8, ay, l, { taille: 7.2 }); ay += 8.5; });
    y += h2 + 8;
    casser("CONVENTION COLLECTIVE : " + (d.soc.convention || "à renseigner").toUpperCase(), W, 6.8, false).forEach(function (l) { p.texte(M, y + 6, l, { taille: 6.8 }); y += 8.5; });
    y += 6;
    /* Tableaux */
    function bandeau(colonnes) {
      p.rectC(M, y, W, 11, BLEU);
      colonnes.forEach(function (c) { if (c.titre) { p.texte(c.align === "droite" ? c.x + c.w - 4 : c.x + 4, y + 8, c.titre, { taille: 6.8, gras: true, rvb: [1, 1, 1], align: c.align }); } });
      y += 11;
    }
    function titreSection(titre) { assurer(30); p.rectC(M, y, W, 10, CIEL); p.texte(M + 4, y + 7.5, titre, { taille: 7, gras: true, rvb: BLEU }); y += 10; }
    function ligneTab(colonnes, l) {
      var morceaux = casser(l.c[0] == null ? "" : l.c[0], colonnes[0].w - 10, TEXTE, !!l.gras), hl = LH + (morceaux.length - 1) * 8.5;
      if (y + hl > pdf.hauteur - 30) { nouvelle(); bandeau(colonnes); }
      morceaux.forEach(function (m1, k) { p.texte(M + 4, y + 7 + k * 8.5, m1, { taille: TEXTE, gras: !!l.gras }); });
      colonnes.forEach(function (c, i) { var v = l.c[i]; if (i === 0 || v == null || v === "") { return; } p.texte(c.align === "droite" ? c.x + c.w - 4 : c.x + 4, y + 7, v, { taille: TEXTE, align: c.align, gras: !!l.gras }); });
      y += hl;
    }
    function total(colonnes, libelle, valeurs) {
      assurer(16);
      p.ligne(M, y + 1, M + W, y + 1, 0.7, 0, BLEU);
      p.texte(M + W - 4 - colonnes.reduce(function (a, c, i) { return i === 0 ? a : a + c.w; }, 0) + 0, y + 10, libelle, { taille: 7.2, gras: true, align: "droite" });
      colonnes.forEach(function (c, i) { var v = valeurs[i]; if (v) { p.texte(c.x + c.w - 4, y + 10, v, { taille: 7.4, gras: true, align: "droite" }); } });
      y += 14;
    }
    var c4 = [{ titre: "", x: M, w: W - 270 }, { titre: "Base", x: M + W - 270, w: 90, align: "droite" }, { titre: "Taux", x: M + W - 180, w: 90, align: "droite" }, { titre: "Montant", x: M + W - 90, w: 90, align: "droite" }];
    assurer(60); bandeau(c4); titreSection("ÉLÉMENTS DE REVENU BRUT");
    var remun = res.remuneration.map(function (l) { return { c: [l.libelle, l.nombre != null ? String(l.nombre).replace(".", ",") : "", l.taux != null ? String(l.taux).replace(".", ",") : "", euros(l.montant)] }; });
    if (res.avantage && res.avantage.montant) { remun.push({ c: ["Avantage en nature : repas (" + res.avantage.repas + " × " + euros(res.avantage.valeurRepas) + ")", String(res.avantage.repas), String(res.avantage.valeurRepas).replace(".", ","), euros(res.avantage.montant)] }); }
    remun.forEach(function (l) { ligneTab(c4, l); });
    var heures = 0; res.remuneration.forEach(function (l) { if (l.nombre != null) { heures += Number(l.nombre) || 0; } });
    if (heures) { p.texte(M + 4, y + 8, "Heures payées : " + (Math.round(heures * 100) / 100).toString().replace(".", ","), { taille: 6.5, gris: 0.3 }); y += 10; }
    total(c4, "SALAIRE BRUT :", ["", "", "", euros(res.brut)]);
    var c6 = [{ titre: "", x: M, w: W - 282 }, { titre: "Base", x: M + W - 282, w: 62, align: "droite" }, { titre: "Taux", x: M + W - 220, w: 44, align: "droite" }, { titre: "Montant", x: M + W - 176, w: 62, align: "droite" }, { titre: "Taux empl.", x: M + W - 114, w: 48, align: "droite" }, { titre: "Part employeur", x: M + W - 66, w: 66, align: "droite" }];
    assurer(60); bandeau(c6); titreSection("COTISATIONS SOCIALES");
    if (d.plafond) { p.texte(M + 4, y + 7.5, "Plafond SS : " + euros(d.plafond), { taille: 6.3, gris: 0.35 }); y += 9; }
    var rub = [], par = {};
    res.cotisations.forEach(function (c) { if (!par[c.rubrique]) { par[c.rubrique] = []; rub.push(c.rubrique); } par[c.rubrique].push(c); });
    function rubrique(nom) { assurer(24); p.texte(M + 4, y + 7.5, nom, { taille: 7, gras: true, rvb: BLEU }); y += 9.5; }
    rub.forEach(function (r) {
      rubrique(r);
      par[r].forEach(function (c) { ligneTab(c6, { c: [c.libelle, c.base != null ? euros(c.base) : "", c.tauxSal != null ? pc(c.tauxSal) : "", c.montantSal ? euros(c.montantSal) : "", c.tauxPat != null ? pc(c.tauxPat) : "", c.montantPat ? euros(c.montantPat) : ""] }); });
    });
    rubrique("CSG et CRDS");
    ligneTab(c6, { c: ["CSG déductible de l'impôt sur le revenu", euros(res.csg.base), pc(d.csg.deductible), euros(res.csg.deductible), "", ""] });
    ligneTab(c6, { c: ["CSG non déductible de l'impôt sur le revenu", euros(res.csg.base), pc(d.csg.nonDeductible), euros(res.csg.nonDeductible), "", ""] });
    ligneTab(c6, { c: ["CRDS", euros(res.csg.base), pc(d.csg.crds), euros(res.csg.crds), "", ""] });
    if (res.reductionHsSalariale || t.rgdu || t.deductionHsPatronale) { rubrique("Exonérations et allègements de cotisations"); }
    if (res.reductionHsSalariale) { ligneTab(c6, { c: ["Réduction de cotisations salariales sur heures supplémentaires", "", "", "-" + euros(res.reductionHsSalariale), "", ""] }); }
    if (t.rgdu) { ligneTab(c6, { c: ["Réduction générale dégressive unique (RGDU), coefficient " + String(t.coefficientRgdu).replace(".", ","), "", "", "", "", "-" + euros(t.rgdu)] }); }
    if (t.deductionHsPatronale) { ligneTab(c6, { c: ["Déduction forfaitaire patronale sur heures supplémentaires", "", "", "", "", "-" + euros(t.deductionHsPatronale)] }); }
    assurer(16);
    p.ligne(M, y + 1, M + W, y + 1, 0.7, 0, BLEU);
    p.texte(M + W - 176 - 66 + 0, y + 10, "TOTAL COTISATIONS :", { taille: 7.2, gras: true, align: "droite" });
    p.texte(c6[3].x + c6[3].w - 4, y + 10, euros(t.cotisationsSalariales + t.csgCrds), { taille: 7.4, gras: true, align: "droite" });
    p.texte(c6[5].x + c6[5].w - 4, y + 10, euros(t.chargesApresReductions), { taille: 7.4, gras: true, align: "droite" });
    y += 16;
    /* Éléments non soumis */
    if (t.transport) {
      assurer(30); titreSection("AUTRES ÉLÉMENTS NON SOUMIS");
      ligneTab(c4, { c: ["Remboursement de transport (50 %)", "", "", euros(t.transport)] });
      y += 4;
    }
    /* Net */
    assurer(110);
    var avantIr = t.netAPayer + t.pas;
    var gx = M + W - 90;
    function ligneNet(libelle, val, gras) { p.texte(M + 4, y + 8, libelle, { taille: 7.6, gras: gras }); p.texte(M + 340, y + 8, val, { taille: 7.6, gras: gras, align: "droite" }); y += 11; }
    var yNet = y;
    ligneNet("Net social", euros(t.netAvantImpot), true);
    if (res.avantage && res.avantage.montant) { ligneNet("Retenue repas en nature", "-" + euros(res.avantage.montant), false); }
    if (t.transport) { ligneNet("Remboursement de transport (non soumis)", euros(t.transport), false); }
    ligneNet("Net à payer avant impôt sur le revenu", euros(avantIr), true);
    p.rectC(M, y + 2, 350, 10, CIEL);
    p.texte(M + 4, y + 9.5, "Impôt sur le revenu", { taille: 7, gras: true, rvb: BLEU });
    p.texte(M + 150, y + 9.5, "Base", { taille: 6.5, gras: true, rvb: BLEU, align: "droite" }); p.texte(M + 215, y + 9.5, "Taux", { taille: 6.5, gras: true, rvb: BLEU, align: "droite" }); p.texte(M + 346, y + 9.5, "Montant", { taille: 6.5, gras: true, rvb: BLEU, align: "droite" });
    y += 14;
    p.texte(M + 4, y + 7, "Prélèvement à la source", { taille: 7 });
    p.texte(M + 150, y + 7, euros(Math.max(0, t.netImposable)), { taille: 7, align: "droite" }); p.texte(M + 215, y + 7, pc(t.pasTaux), { taille: 7, align: "droite" }); p.texte(M + 346, y + 7, (t.pas ? "-" : "") + euros(t.pas), { taille: 7, align: "droite" });
    y += 12;
    p.texte(M + 4, y + 7, "Net imposable : " + euros(t.netImposable), { taille: 7, gris: 0.2 });
    /* Cadre Net payé à droite */
    p.cadre(M + 372, yNet, W - 372, 46, 1.2, 0, BLEU);
    p.texte(M + 380, yNet + 14, "NET PAYÉ", { taille: 8, gras: true, rvb: BLEU });
    p.texte(M + W - 8, yNet + 36, euros(t.netAPayer), { taille: 15, gras: true, align: "droite" });
    y += 16;
    /* Congés et cumuls */
    assurer(70);
    var cu = d.cumuls, hsMois = t.heuresSup || 0;
    var gw = 250, cw2 = W - gw - 10, x2 = M + gw + 10;
    p.rectC(M, y, gw, 10, BLEU); p.texte(M + 4, y + 7.3, "CONGÉS PAYÉS", { taille: 6.8, gras: true, rvb: [1, 1, 1] }); p.texte(M + gw - 4, y + 7.3, "Mois", { taille: 6.8, gras: true, rvb: [1, 1, 1], align: "droite" });
    p.cadre(M, y, gw, 38, 0.5, 0.45);
    p.texte(M + 4, y + 20, "Acquis", { taille: 7 }); p.texte(M + gw - 4, y + 20, "2,5 jours", { taille: 7, align: "droite" });
    p.texte(M + 4, y + 32, "Pris", { taille: 7 }); p.texte(M + gw - 4, y + 32, (d.cpPris || 0) + " jour(s)", { taille: 7, align: "droite" });
    var cols = ["Brut", "Net imposable", "H. suppl."], cl = cw2 / 3;
    p.rectC(x2, y, cw2, 10, BLEU);
    cols.forEach(function (c, i) { p.texte(x2 + (i + 1) * cl - 4, y + 7.3, c, { taille: 6.8, gras: true, rvb: [1, 1, 1], align: "droite" }); });
    p.cadre(x2, y, cw2, 38, 0.5, 0.45);
    function hs(n) { return String(Math.round(n * 100) / 100).replace(".", ",") + " h"; }
    p.texte(x2 + 4, y + 20, "Bulletin", { taille: 7 });
    [euros(res.brut), euros(t.netImposable), hs(hsMois)].forEach(function (v, i) { p.texte(x2 + (i + 1) * cl - 4, y + 20, v, { taille: 7, align: "droite" }); });
    p.texte(x2 + 4, y + 32, "Cumul", { taille: 7, gras: true });
    [euros(cu.brut + res.brut), euros(cu.netImposable + t.netImposable), hs(cu.heuresSup + hsMois)].forEach(function (v, i) { p.texte(x2 + (i + 1) * cl - 4, y + 32, v, { taille: 7, gras: true, align: "droite" }); });
    y += 48;
    p.texte(M, y + 6, "Paiement par VIREMENT, payé le " + d.periode.paiement + "     ·     Coût global pour l'employeur : " + euros(t.coutTotalEmployeur), { taille: 7 });
    y += 14;
    (d.mentions || []).forEach(function (m) { casser(m, W, 6.5, false).forEach(function (l) { assurer(10); p.texte(M, y + 6, l, { taille: 6.5, gris: 0.35 }); y += 8.5; }); });
    pied(p);
    pdf.pages.forEach(function (pg, i) { pg.texte(M + W, pdf.hauteur - 18, (i + 1) + "/" + pdf.pages.length, { taille: 7, align: "droite" }); });
  }
  function bulletin(d) {
    var pdf = creer("Bulletin de paie " + d.sal.nom + " " + (d.periode ? d.periode.debut : ""));
    dessinerBulletin(pdf, d);
    return pdf.octets();
  }

  /* ---------------------------------------------------------------------
     3. Archive ZIP (sans compression) : un PDF par salarié
     ------------------------------------------------------------------- */
  var TABLE_CRC = (function () { var t = [], n, c, k; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) { c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; } t[n] = c >>> 0; } return t; }());
  function crc32(oct) { var c = 0xFFFFFFFF, i; for (i = 0; i < oct.length; i++) { c = TABLE_CRC[(c ^ oct[i]) & 255] ^ (c >>> 8); } return (c ^ 0xFFFFFFFF) >>> 0; }
  function u8(chaine) { var o = new Uint8Array(chaine.length), i; for (i = 0; i < chaine.length; i++) { o[i] = chaine.charCodeAt(i) & 255; } return o; }
  function utf8(s) {
    var o = [], i, c;
    for (i = 0; i < s.length; i++) { c = s.charCodeAt(i); if (c < 128) { o.push(c); } else if (c < 2048) { o.push(192 | (c >> 6), 128 | (c & 63)); } else { o.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63)); } }
    return new Uint8Array(o);
  }
  function zip(fichiers) {
    var morceaux = [], central = [], offset = 0, total = 0;
    function w16(n) { return [n & 255, (n >> 8) & 255]; }
    function w32(n) { return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]; }
    var d = new Date(), heure = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    fichiers.forEach(function (f) {
      var nom = utf8(f.nom), crc = crc32(f.octets), taille = f.octets.length;
      var local = [].concat([0x50, 0x4b, 0x03, 0x04], w16(20), w16(0x0800), w16(0), w16(heure), w16(date), w32(crc), w32(taille), w32(taille), w16(nom.length), w16(0));
      morceaux.push(new Uint8Array(local), nom, f.octets);
      central.push({ crc: crc, taille: taille, nom: nom, offset: offset });
      offset += local.length + nom.length + taille;
    });
    var debutCentral = offset;
    central.forEach(function (c) {
      var e = [].concat([0x50, 0x4b, 0x01, 0x02], w16(20), w16(20), w16(0x0800), w16(0), w16(heure), w16(date), w32(c.crc), w32(c.taille), w32(c.taille), w16(c.nom.length), w16(0), w16(0), w16(0), w16(0), w32(0), w32(c.offset));
      morceaux.push(new Uint8Array(e), c.nom); offset += e.length + c.nom.length;
    });
    var fin = [].concat([0x50, 0x4b, 0x05, 0x06], w16(0), w16(0), w16(central.length), w16(central.length), w32(offset - debutCentral), w32(debutCentral), w16(0));
    morceaux.push(new Uint8Array(fin));
    morceaux.forEach(function (m) { total += m.length; });
    var sortie = new Uint8Array(total), pos = 0;
    morceaux.forEach(function (m) { sortie.set(m, pos); pos += m.length; });
    return sortie;
  }

  /* Télécharge un fichier (navigateur). */
  function telecharger(nom, octets, mime) {
    var doc = racine.document, blob = new racine.Blob([octets], { type: mime || "application/octet-stream" });
    var url = racine.URL.createObjectURL(blob), a = doc.createElement("a");
    a.href = url; a.download = nom; a.style.display = "none"; doc.body.appendChild(a); a.click();
    racine.setTimeout(function () { doc.body.removeChild(a); racine.URL.revokeObjectURL(url); }, 1500);
  }
  function nomFichier(s) { return String(s).normalize ? String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "") : String(s).replace(/[^A-Za-z0-9._-]+/g, "_"); }

  var API = { creer: creer, bulletin: bulletin, dessinerBulletin: dessinerBulletin, zip: zip, crc32: crc32, largeur: largeur, telecharger: telecharger, nomFichier: nomFichier, euros: euros };
  racine.PelyoPdf = API;
  if (typeof module !== "undefined" && module.exports) { module.exports = API; }
}(typeof window !== "undefined" ? window : this));
