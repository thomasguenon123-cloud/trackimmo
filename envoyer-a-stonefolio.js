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

   ⚠️ COPIER, PUIS OUVRIR, le tout pendant le geste (v=111). Dès que le nouvel
   onglet s'ouvre, la page de l'annonce n'est plus active et le navigateur
   refuse la copie. La v=110, qui ouvrait d'abord, faisait la course avec cet
   onglet : 0 copie réussie sur 10 dans un montage, 4 sur 5 dans un autre
   (Chromium, fenêtre visible ; sans fenêtre, l'échec ne se voit jamais).
   Et un bloqueur de fenêtres ne laisse passer qu'une ouverture
   lancée PENDANT le geste : ne rien attendre entre les deux. Garde :
   test/envoyer-stonefolio.test.js.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var CIBLE = 'https://thomasguenon123-cloud.github.io/trackimmo/#envoyer-annonce';
  // La même limite que la lecture côté Stonefolio (sfAnnonceLire) : au-delà,
  // le texte copié serait coupé de toute façon — autant ne pas l'écrire.
  var MAX = 20000;
  var COPIE_IMPOSSIBLE = "Le texte de l'annonce n'a pas pu être copié. Sélectionnez-le et copiez-le à la main (Ctrl+C), puis collez-le dans Stonefolio.";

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

  /* La copie, PENDANT le geste : une zone de texte hors écran et la commande
     de copie du navigateur. Dépréciée mais universelle — et synchrone, ce que
     l'API moderne n'est pas. L'écouteur, posé en capture, passe avant ceux du
     portail : un site qui remplace ou interdit le texte copié n'y change rien.
     Rend vrai seulement si NOTRE texte a été remis au presse-papier. */
  function copierPendantLeGeste(texte) {
    var remis = false;
    function remettre(e) {
      if (!e.clipboardData) return;
      e.clipboardData.setData('text/plain', texte);
      e.preventDefault();
      e.stopImmediatePropagation();
      remis = true;
    }
    var zone = document.createElement('textarea');
    zone.value = texte;
    zone.setAttribute('readonly', '');
    zone.style.position = 'fixed';
    zone.style.left = '-9999px';
    document.body.appendChild(zone);
    zone.select();
    window.addEventListener('copy', remettre, true);
    var fait = false;
    try { fait = document.execCommand('copy'); } catch (e) { /* le presse-papier moderne prendra le relais */ }
    window.removeEventListener('copy', remettre, true);
    document.body.removeChild(zone);
    return fait && remis;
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

  // ⚠️ COPIER, PUIS OUVRIR — voir l'avertissement en tête de fichier.
  var copieEnAttente = null;
  if (!copierPendantLeGeste(texte)) {
    if (!navigator.clipboard || !navigator.clipboard.writeText) { dire(COPIE_IMPOSSIBLE); return; }
    copieEnAttente = navigator.clipboard.writeText(texte);
    copieEnAttente.catch(function () { dire(COPIE_IMPOSSIBLE); });
  }
  if (!window.open(CIBLE, '_blank')) {
    dire(copieEnAttente
      ? "Le navigateur a bloqué la fenêtre Stonefolio. Autorisez les fenêtres surgissantes pour ce site, puis relancez « Envoyer à Stonefolio »."
      : "Le texte de l'annonce est copié, mais le navigateur a bloqué la fenêtre Stonefolio. Autorisez les fenêtres surgissantes pour ce site, ou ouvrez Stonefolio et collez le texte dans « Coller l'annonce ».");
  }
})();
