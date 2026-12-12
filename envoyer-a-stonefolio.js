/* ═══════════════════════════════════════════════════════════════════════════
   ENVOYER À STONEFOLIO — le lecteur de page d'annonce (THO-7, phase 2).

   CE FICHIER EST LA SOURCE UNIQUE du lecteur. La page d'aide (envoyer.html)
   le charge pour fabriquer le favori ; le Raccourci iOS (tranche B du ticket)
   reprendra le même code. Ne jamais en recopier le contenu ailleurs : deux
   copies finissent toujours par diverger.

   CE QU'IL FAIT — sur la page d'annonce ouverte dans le navigateur :
     1. le texte SÉLECTIONNÉ par l'utilisateur d'abord : c'est ce qu'il regarde ;
     2. sinon les DONNÉES STRUCTURÉES de la page (JSON-LD, schema.org) : la
        description de l'annonce, propre, sans les menus du portail ;
     3. sinon le TEXTE DU CORPS de la page (main, article, corps entier).
   Puis il copie ce texte dans le PRESSE-PAPIER et ouvre Stonefolio sur une
   nouvelle fiche, dont le bloc « Coller l'annonce » est ouvert. La lecture
   des montants reste ENTIÈREMENT dans app.js (sfAnnonceLire, v=97) : ce
   lecteur ne déduit rien, il ne fait que lire et copier.

   LES RÈGLES (cadre du ticket) :
   · une annonce à la fois, dans la session de l'utilisateur : ce lecteur
     s'exécute sur la page ouverte par l'utilisateur, sur son geste ;
   · RIEN NE PART SUR LE RÉSEAU : pas de fetch, pas de XMLHttpRequest, pas de
     beacon — le texte ne quitte l'appareil que par le presse-papier du
     navigateur, pour finir dans la fiche que l'utilisateur collera ;
   · aucune aspiration côté serveur n'existe ni n'est souhaitée (étude du
     14/10, CPI L342-3) : une annonce, un clic, chez l'utilisateur.

   ⚠️ LA FENÊTRE S'OUVRE AVANT TOUTE OPÉRATION ASYNCHRONE : un bloqueur de
   fenêtres surgissantes ne laisse passer qu'un appel lancé PENDANT le geste
   qui a déclenché le favori. La copie du presse-papier, elle, est asynchrone
   — d'où cet ordre, et le test qui le garde (envoyer-stonefolio.test.js).
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var CIBLE = 'https://thomasguenon123-cloud.github.io/trackimmo/#envoyer-annonce';
  // La même limite que la lecture côté Stonefolio (sfAnnonceLire) : au-delà,
  // le texte copié serait coupé de toute façon — autant ne pas l'écrire.
  var MAX = 20000;

  // 1. La sélection de l'utilisateur d'abord.
  function texteSelection() {
    try {
      return String(window.getSelection ? window.getSelection().toString() : '').trim();
    } catch (e) { return ''; }
  }

  // 2. Les données structurées JSON-LD : la description de l'annonce, telle
  //    que le portail la déclare aux moteurs de recherche. On ne retient que
  //    les textes utiles (description, nom) ; les prix structurés sont
  //    ignorés : c'est le lecteur de Stonefolio qui classera les montants.
  function textesJsonLd() {
    var morceaux = [];
    var balises = document.querySelectorAll('script[type="application/ld+json"]');
    for (var i = 0; i < balises.length; i++) {
      try { visiterJson(JSON.parse(balises[i].textContent), morceaux); } catch (e) { /* un bloc illisible ne bloque pas les autres */ }
    }
    return morceaux.join('\n').trim();
  }

  function visiterJson(noeud, morceaux) {
    if (!noeud || typeof noeud !== 'object') return;
    if (Array.isArray(noeud)) {
      for (var i = 0; i < noeud.length; i++) visiterJson(noeud[i], morceaux);
      return;
    }
    var description = typeof noeud.description === 'string' ? noeud.description.trim() : '';
    var nom = typeof noeud.name === 'string' ? noeud.name.trim() : '';
    if (description.length > 30) morceaux.push(description);
    if (nom) morceaux.push(nom);
    for (var cle in noeud) {
      if (cle === 'description' || cle === 'name') continue;
      visiterJson(noeud[cle], morceaux);
    }
  }

  // 3. Le texte du corps de page, en dernier recours. main/article évitent
  //    menus et pieds de page quand le portail en propose.
  function texteCorps() {
    var zone = document.querySelector('main') || document.querySelector('article') || document.body;
    if (!zone) return '';
    var texte = '';
    try { texte = zone.innerText || ''; } catch (e) { /* certains contextes refusent innerText */ }
    return texte.replace(/\n{3,}/g, '\n\n').trim();
  }

  function copier(texte) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(texte).catch(function () {
        return copierEnSecours(texte) ? Promise.resolve() : Promise.reject(new Error('copie'));
      });
    }
    return copierEnSecours(texte) ? Promise.resolve() : Promise.reject(new Error('copie'));
  }

  /* Le recours : une zone de texte hors écran et l'ancienne commande de copie.
     Dépréciée mais universelle, et elle marche pendant un geste utilisateur
     là où l'API du presse-papier peut se voir refuser la permission. */
  function copierEnSecours(texte) {
    var zone = document.createElement('textarea');
    zone.value = texte;
    zone.setAttribute('readonly', '');
    zone.style.position = 'fixed';
    zone.style.left = '-9999px';
    document.body.appendChild(zone);
    zone.select();
    var fait = false;
    try { fait = document.execCommand('copy'); } catch (e) { /* rien de mieux à tenter */ }
    document.body.removeChild(zone);
    return fait;
  }

  function dire(message) {
    try { window.alert(message); } catch (e) { /* ne jamais lever depuis un favori */ }
  }

  // ─── Le chemin, dans l'ordre où il doit se dérouler ───
  var texte = texteSelection() || textesJsonLd() || texteCorps();
  if (!texte) {
    dire("Rien à lire sur cette page. Sélectionnez le texte de l'annonce, puis relancez « Envoyer à Stonefolio ».");
    return;
  }
  texte = texte.slice(0, MAX);

  // ⚠️ Synchrone, PENDANT le geste : voir l'avertissement en tête de fichier.
  var fenetre = window.open(CIBLE, '_blank');
  if (!fenetre) {
    dire("Le navigateur a bloqué la fenêtre Stonefolio. Autorisez les fenêtres surgissantes pour ce site, puis relancez « Envoyer à Stonefolio ».");
    return;
  }
  copier(texte).catch(function () {
    dire("Le texte de l'annonce n'a pas pu être copié automatiquement. Copiez-le à la main, puis collez-le dans Stonefolio.");
  });
})();
