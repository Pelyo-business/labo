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
          flux.push((o.gris != null ? nb(o.gris) + " g " : "0 g ") + "BT /" + (gras ? "F2" : "F1") + " " + nb(taille) + " Tf " + nb(px) + " " + nb(H - y) + " Td (" + echapper(s) + ") Tj ET");
          return w;
        },
        ligne: function (x1, y1, x2, y2, ep, gris) { flux.push(nb(gris != null ? gris : 0) + " G " + nb(ep || 0.5) + " w " + nb(x1) + " " + nb(H - y1) + " m " + nb(x2) + " " + nb(H - y2) + " l S"); },
        rect: function (x, y, w, h, gris) { flux.push(nb(gris) + " g " + nb(x) + " " + nb(H - y - h) + " " + nb(w) + " " + nb(h) + " re f 0 g"); },
        cadre: function (x, y, w, h, ep, gris) { flux.push(nb(gris != null ? gris : 0) + " G " + nb(ep || 0.5) + " w " + nb(x) + " " + nb(H - y - h) + " " + nb(w) + " " + nb(h) + " re S"); }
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
    var M = 36, W = pdf.largeur - 2 * M, p = pdf.page(), y = M, res = d.res, t = res.totaux;
    var GRIS = 0.93, TEXTE = 8.5, LH = 12.5;
    function pied(page) {
      page.ligne(M, pdf.hauteur - 40, pdf.largeur - M, pdf.hauteur - 40, 0.4, 0.6);
      page.texte(M, pdf.hauteur - 28, "Dans votre intérêt et pour vous aider à faire valoir vos droits, conservez ce bulletin de paie sans limitation de durée.", { taille: 7, gris: 0.35 });
    }
    function nouvelle() { pied(p); p = pdf.page(); y = M; }
    function assurer(h) { if (y + h > pdf.hauteur - 52) { nouvelle(); } }
    /* En-tête : titre, employeur, salarié */
    p.texte(M, y + 14, "Bulletin de paie", { taille: 18, gras: true });
    p.texte(M, y + 30, "Période du " + d.periode.debut + " au " + d.periode.fin, { taille: 8.5 });
    p.texte(M, y + 42, "Paiement par virement le " + d.periode.paiement, { taille: 8.5 });
    var cx = M + 175, cw = 170, sx = M + 355, sw = W - 355, hauteur = 0;
    function bloc(x, w, titre, nom, lignes) {
      var yy = y + 6;
      p.texte(x, yy + 3, titre, { taille: 6.5, gras: true, gris: 0.4 }); yy += 13;
      p.texte(x, yy, nom, { taille: 10, gras: true }); yy += 12;
      lignes.forEach(function (l) { casser(l, w, 8, false).forEach(function (m) { p.texte(x, yy, m, { taille: 8 }); yy += 10.5; }); });
      hauteur = Math.max(hauteur, yy - y);
    }
    bloc(cx, cw, "EMPLOYEUR", d.soc.nom, [d.soc.adresse || "Adresse à renseigner", "SIRET : " + (d.soc.siret || "à renseigner"), "Code NAF : " + d.soc.naf + (d.soc.urssaf ? " · N° Urssaf : " + d.soc.urssaf : ""), "Convention collective : " + d.soc.convention]);
    bloc(sx, sw, "SALARIÉ", (d.sal.civilite ? d.sal.civilite + " " : "") + d.sal.nom, [d.sal.adresse || "Adresse à renseigner", "N° de sécurité sociale : " + (d.sal.ss || "à renseigner"), "Emploi : " + d.sal.emploi, d.sal.entree]);
    y += Math.max(hauteur, 56) + 8;
    p.ligne(M, y, M + W, y, 1.4, 0.1); y += 12;
    /* Tableau générique */
    function tableau(titre, colonnes, lignes, total) {
      assurer(60);
      p.rect(M, y, W, 15, GRIS); p.texte(M + 5, y + 10.5, titre, { taille: 9, gras: true }); y += 15;
      function entete() {
        colonnes.forEach(function (c) { p.texte(c.align === "droite" ? c.x + c.w - 4 : c.x + 4, y + 9, c.titre, { taille: 7, gras: true, gris: 0.35, align: c.align }); });
        p.ligne(M, y + 13, M + W, y + 13, 0.5, 0.55); y += 15;
      }
      entete();
      lignes.forEach(function (l) {
        if (y + LH > pdf.hauteur - 56) { nouvelle(); entete(); }
        if (l.rubrique) { p.texte(M + 4, y + 9, l.rubrique.toUpperCase(), { taille: 7, gras: true, gris: 0.3 }); p.ligne(M, y + 12, M + W, y + 12, 0.3, 0.75); y += 14; return; }
        var morceaux = casser(l.c[0] == null ? "" : l.c[0], colonnes[0].w - 10, TEXTE, !!l.gras), hl = LH + (morceaux.length - 1) * 10;
        if (y + hl > pdf.hauteur - 56) { nouvelle(); entete(); }
        morceaux.forEach(function (m1, k) { p.texte(M + 4, y + 9 + k * 10, m1, { taille: TEXTE, gras: !!l.gras }); });
        colonnes.forEach(function (c, i) {
          var v = l.c[i]; if (i === 0 || v == null || v === "") { return; }
          p.texte(c.align === "droite" ? c.x + c.w - 4 : c.x + 4, y + 9, v, { taille: TEXTE, align: c.align, gras: !!l.gras });
        });
        p.ligne(M, y + hl - 1, M + W, y + hl - 1, 0.25, 0.85); y += hl;
      });
      if (total) {
        assurer(20);
        p.ligne(M, y + 1, M + W, y + 1, 0.9, 0.1);
        colonnes.forEach(function (c, i) { var v = total[i]; if (v) { p.texte(c.align === "droite" ? c.x + c.w - 4 : c.x + 4, y + 11, v, { taille: 8.5, gras: true, align: c.align }); } });
        y += 18;
      }
      y += 8;
    }
    var c4 = [{ titre: "Désignation", x: M, w: W - 270 }, { titre: "Nombre", x: M + W - 270, w: 80, align: "droite" }, { titre: "Taux", x: M + W - 190, w: 90, align: "droite" }, { titre: "Montant", x: M + W - 100, w: 100, align: "droite" }];
    var remun = res.remuneration.map(function (l) { return { c: [l.libelle, l.nombre != null ? String(l.nombre).replace(".", ",") : "", l.taux != null ? euros(l.taux) : "", euros(l.montant)] }; });
    if (res.avantage && res.avantage.montant) { remun.push({ c: ["Avantage en nature : repas (" + res.avantage.repas + " × " + euros(res.avantage.valeurRepas) + ")", String(res.avantage.repas), euros(res.avantage.valeurRepas), euros(res.avantage.montant)] }); }
    tableau("Éléments de rémunération", c4, remun, ["Salaire brut", "", "", euros(res.brut)]);
    var c6 = [{ titre: "Désignation", x: M, w: W - 290 }, { titre: "Base", x: M + W - 290, w: 62, align: "droite" }, { titre: "Taux sal.", x: M + W - 228, w: 44, align: "droite" }, { titre: "Part salarié", x: M + W - 184, w: 60, align: "droite" }, { titre: "Taux empl.", x: M + W - 124, w: 50, align: "droite" }, { titre: "Part employeur", x: M + W - 74, w: 74, align: "droite" }];
    var rub = [], par = {}, cot = [];
    res.cotisations.forEach(function (c) { if (!par[c.rubrique]) { par[c.rubrique] = []; rub.push(c.rubrique); } par[c.rubrique].push(c); });
    rub.forEach(function (r) {
      cot.push({ rubrique: r });
      par[r].forEach(function (c) { cot.push({ c: [c.libelle, c.base != null ? euros(c.base) : "", c.tauxSal != null ? pc(c.tauxSal) : "", c.montantSal ? euros(c.montantSal) : "", c.tauxPat != null ? pc(c.tauxPat) : "", c.montantPat ? euros(c.montantPat) : ""] }); });
    });
    cot.push({ rubrique: "CSG et CRDS" });
    cot.push({ c: ["CSG déductible de l'impôt sur le revenu", euros(res.csg.base), pc(d.csg.deductible), euros(res.csg.deductible), "", ""] });
    cot.push({ c: ["CSG non déductible de l'impôt sur le revenu", euros(res.csg.base), pc(d.csg.nonDeductible), euros(res.csg.nonDeductible), "", ""] });
    cot.push({ c: ["CRDS", euros(res.csg.base), pc(d.csg.crds), euros(res.csg.crds), "", ""] });
    if (res.reductionHsSalariale || t.rgdu || t.deductionHsPatronale) { cot.push({ rubrique: "Exonérations" }); }
    if (res.reductionHsSalariale) { cot.push({ c: ["Réduction de cotisations salariales sur heures supplémentaires", "", "", "-" + euros(res.reductionHsSalariale), "", ""] }); }
    if (t.rgdu) { cot.push({ c: ["Réduction générale dégressive unique (RGDU), coefficient " + String(t.coefficientRgdu).replace(".", ","), "", "", "", "", "-" + euros(t.rgdu)] }); }
    if (t.deductionHsPatronale) { cot.push({ c: ["Déduction forfaitaire patronale sur heures supplémentaires", "", "", "", "", "-" + euros(t.deductionHsPatronale)] }); }
    tableau("Cotisations et contributions sociales", c6, cot, ["Total des cotisations et contributions", "", "", euros(t.cotisationsSalariales + t.csgCrds), "", euros(t.chargesApresReductions)]);
    /* Net */
    assurer(110);
    p.rect(M, y, W, 15, GRIS); p.texte(M + 5, y + 10.5, "Net", { taille: 9, gras: true }); y += 17;
    function ligneNet(libelle, mid, val, gras) { p.texte(M + 4, y + 9, libelle, { taille: TEXTE, gras: gras }); if (mid) { p.texte(M + W - 110, y + 9, mid, { taille: TEXTE, align: "droite" }); } p.texte(M + W - 4, y + 9, val, { taille: TEXTE, gras: gras, align: "droite" }); p.ligne(M, y + LH - 1, M + W, y + LH - 1, 0.25, 0.85); y += LH; }
    ligneNet("Net social avant impôt", "", euros(t.netAvantImpot));
    ligneNet("Net imposable", "", euros(t.netImposable));
    ligneNet("Impôt sur le revenu prélevé à la source (taux " + pc(t.pasTaux) + ")", euros(Math.max(0, t.netImposable)), (t.pas ? "-" : "") + euros(t.pas));
    if (res.avantage && res.avantage.montant) { ligneNet("Retenue repas en nature", "", "-" + euros(res.avantage.montant)); }
    if (t.transport) { ligneNet("Remboursement de transport (50 %)", "", euros(t.transport)); }
    y += 3;
    p.rect(M, y, W, 22, 0.9); p.ligne(M, y, M + W, y, 1.4, 0.1); p.ligne(M, y + 22, M + W, y + 22, 1.4, 0.1);
    p.texte(M + 6, y + 15, "NET À PAYER", { taille: 12, gras: true }); p.texte(M + W - 6, y + 15, euros(t.netAPayer), { taille: 13, gras: true, align: "droite" });
    y += 36;
    /* Pied : coût employeur, cumuls, congés */
    assurer(70);
    p.ligne(M, y, M + W, y, 0.5, 0.6); y += 12;
    var colw = W / 3;
    function mini(i, titre, lignes) { var x = M + i * colw, yy = y; p.texte(x, yy, titre, { taille: 6.5, gras: true, gris: 0.4 }); yy += 12; lignes.forEach(function (l, k) { p.texte(x, yy, l, { taille: k === 0 && i === 0 ? 11 : 8, gras: k === 0 && i === 0 }); yy += k === 0 && i === 0 ? 13 : 10.5; }); }
    mini(0, "COÛT GLOBAL POUR L'EMPLOYEUR", [euros(t.coutTotalEmployeur), "Rémunération brute et avantages : " + euros(res.brut + (res.avantage ? res.avantage.montant : 0)), "Cotisations patronales après réductions : " + euros(t.chargesApresReductions)]);
    mini(1, "CUMULS DE L'ANNÉE (AVANT CE MOIS)", ["Brut : " + euros(d.cumuls.brut), "Net imposable : " + euros(d.cumuls.netImposable), "Heures supplémentaires : " + String(Math.round(d.cumuls.heuresSup * 100) / 100).replace(".", ",") + " h"]);
    mini(2, "CONGÉS PAYÉS", ["Acquis : 2,5 jours par mois", "Pris sur la période : " + (d.cpPris || 0) + " jour(s)"]);
    y += 52;
    (d.mentions || []).forEach(function (m) { casser(m, W, 7, false).forEach(function (l) { assurer(10); p.texte(M, y, l, { taille: 7, gris: 0.35 }); y += 9.5; }); });
    pied(p);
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
