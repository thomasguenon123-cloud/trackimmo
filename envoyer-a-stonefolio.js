/* ═══════════════════════════════════════════════════════════════════════════
   ENVOYER À STONEFOLIO — le lecteur de page d'annonce (THO-7, phase 2).

   CE FICHIER EST LA SOURCE UNIQUE du lecteur. La page d'aide (envoyer.html)
   le charge pour fabriquer le favori ; le Raccourci iOS (tranche B du ticket)
   reprendra le même code. Ne jamais en recopier le contenu ailleurs : deux
   copies finissent toujours par diverger.

   LE FAVORI RAMASSE, STONEFOLIO COMPREND (v=112). Un favori garde le code du
   jour où il a été posé ; app.js, lui, est toujours à jour. Donc ici, aucune
   interprétation : ce lecteur emporte TOUT ce que la page dit d'elle-même, et
   app.js (sfPaquetLire) choisit, champ par champ. La v=111 s'arrêtait à la
   première source non vide : sur une vraie annonce, une seule ligne partait,
   et trois champs sur dix se remplissaient.

   CE QU'IL RAMASSE : l'adresse de la page et son lien canonique, son titre, ses
   h1, ses balises og:, tous ses blocs JSON-LD, le texte sélectionné, le texte de
   la page, et l'ADRESSE des photos affichées (jamais les photos elles-mêmes).

   LES PHOTOS (v=115, THO-172). Une page d'annonce montre aussi les photos des
   annonces VOISINES : chacune part donc avec le lien qui l'entoure et sa place
   parmi les titres de la page, et c'est app.js (sfPaquetPhotos) qui trie. La
   page n'en affiche souvent que quelques-unes : les galeries écrites dans ses
   données (listes d'adresses d'images) partent avec. De même le texte au-dessus
   de `main`, où certains portails mettent le prix.

   COMMENT ÇA VOYAGE : copié dans le PRESSE-PAPIER, toujours, puis remis
   directement à l'onglet Stonefolio qu'il vient d'ouvrir (postMessage), quand
   celui-ci dit qu'il est prêt. Certains portails coupent le lien entre
   fenêtres : le presse-papier porte alors la même chose, il suffit de coller.

   LES RÈGLES (cadre du ticket) :
   · une annonce à la fois, dans la session de l'utilisateur : ce lecteur
     s'exécute sur la page ouverte par l'utilisateur, sur son geste ;
   · RIEN NE PART SUR LE RÉSEAU : pas de fetch, pas de XMLHttpRequest, pas de
     beacon — l'annonce passe d'un onglet à l'autre, sur l'appareil. Elle n'est
     remise qu'à l'origine EXACTE de Stonefolio, dans l'onglet ouvert ici ;
   · aucune aspiration côté serveur (étude du 14/10, CPI L342-3) : une annonce,
     un clic, chez l'utilisateur. Seules ses photos passent ensuite par un
     relais, une à une, demandées par Stonefolio et non par ce lecteur (accord
     de Thomas du 23/12).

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

  // À augmenter quand ce que ramasse le favori change : Stonefolio propose alors
  // de le réinstaller (SF_FAVORI_VERSION, app.js).
  var VERSION = 3;
  var CIBLE = 'https://thomasguenon123-cloud.github.io/trackimmo/#envoyer-annonce';
  var ORIGINE = CIBLE.split('/').slice(0, 3).join('/');
  // Les limites de la lecture côté Stonefolio : inutile d'emporter plus.
  var MAX = 20000, MAX_BLOC = 60000, MAX_BLOCS = 20, MAX_PHOTOS = 40, MAX_TITRES = 60;
  var MAX_DONNEES = 3000000, MAX_NOEUDS = 200000, MAX_GALERIES = 12, MAX_GALERIES_TEXTE = 40000, MAX_HAUT = 4000;
  var ATTENTE = 15 * 60 * 1000;
  var COPIE_IMPOSSIBLE = "Le texte de l'annonce n'a pas pu être copié. Sélectionnez-le et copiez-le à la main (Ctrl+C), puis collez-le dans Stonefolio.";

  // Une lecture qui échoue n'empêche pas les autres.
  function essai(lire, defaut) { try { return lire() || defaut; } catch (e) { return defaut; } }
  function tous(selecteur) { return essai(function () { return Array.prototype.slice.call(document.querySelectorAll(selecteur)); }, []); }
  function court(v) { return String(v || '').trim().slice(0, 500); }

  function texteCorps() {
    // `main` évite menus et pieds de page. Jamais `article` : quand il y en a,
    // le premier est souvent une annonce voisine (v=112, essai d'import).
    var zone = document.querySelector('main') || document.body;
    return String((zone && zone.innerText) || '').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX);
  }

  function blocsJsonLd() {
    return tous('script[type="application/ld+json"]').map(function (b) { return String(b.textContent || ''); })
      // Un bloc coupé ne se lirait plus : trop long, il reste sur place.
      .filter(function (t) { return t && t.length <= MAX_BLOC; }).slice(0, MAX_BLOCS);
  }

  function balisesOg() {
    var og = {};
    tous('meta[property^="og:"]').forEach(function (m) {
      var cle = String(m.getAttribute('property')).slice(3);
      if (/^(title|description|url)$/.test(cle) && !og[cle]) og[cle] = court(m.content);
    });
    return og;
  }

  // Le texte de la page qui précède `main`, quand il y en a un : son en-tête.
  function texteAuDessus() {
    var zone = document.querySelector('main'), page = String(document.body.innerText || '');
    var debut = zone ? String(zone.innerText || '').trim().slice(0, 60) : '';
    var i = debut ? page.indexOf(debut) : -1;
    return i > 0 ? page.slice(0, i).trim().slice(-MAX_HAUT) : '';
  }

  function adresseImage(u) { return typeof u === 'string' && /^https?:\/\//.test(u) && u.length <= 1000; }
  function sansParametres(u) { return u.split(/[?#]/)[0]; }

  // La plus grande version que la page déclare elle-même pour cette image.
  function plusGrande(i) {
    var cadre = i.closest && i.closest('picture'), listes = [i.srcset || ''], grande = '', taille = 0;
    if (cadre) Array.prototype.slice.call(cadre.querySelectorAll('source')).forEach(function (s) { listes.push(s.srcset || ''); });
    listes.join(', ').split(/,\s+/).forEach(function (c) {
      var m = /^(\S+)\s+([\d.]+)[wx]$/.exec(c.trim());
      if (m && adresseImage(m[1]) && Number(m[2]) > taille) { grande = m[1]; taille = Number(m[2]); }
    });
    return grande;
  }

  // L'adresse d'une photo : l'image elle-même, celle qui attend son tour (data-src),
  // ou celle qui sert de fond à un cadre.
  function adressePhoto(e) {
    var fond = /^img$/i.test(e.tagName) ? null : essai(function () { return /url\(["']?(https?:[^"')]+)/.exec(window.getComputedStyle(e).backgroundImage); }, null);
    return [e.currentSrc, e.src, e.getAttribute && e.getAttribute('data-src'), fond && fond[1]].filter(adresseImage)[0];
  }

  /* Les titres de la page et ses photos, dans l'ordre de la page. Une photo est
     grande en elle-même ou sur l'écran : une icône n'est ni l'un ni l'autre, et une
     photo pas encore chargée n'a que sa place à l'écran. `rang` : combien de titres
     la précèdent. */
  function photosEtTitres() {
    var vues = [], titres = [], photos = [];
    tous('h1,h2,h3,h4,h5,h6,img,[style*="background-image"]').forEach(function (e) {
      if (/^h\d$/i.test(e.tagName)) { if (titres.length < MAX_TITRES) titres.push(court(e.innerText || e.textContent).slice(0, 120)); return; }
      if (!(e.naturalWidth >= 300 || e.offsetWidth >= 200)) return;
      var u = adressePhoto(e);
      if (!u || vues.indexOf(u) >= 0 || photos.length >= MAX_PHOTOS) return;
      vues.push(u);
      var lien = e.closest && e.closest('a[href]');
      photos.push({ u: u, grande: essai(function () { return plusGrande(e); }, ''), lien: lien ? String(lien.href).slice(0, 1000) : '',
        rang: titres.length, alt: court(e.alt).slice(0, 120), l: e.naturalWidth || 0 });
    });
    return { titres: titres, photos: photos };
  }

  /* Les galeries écrites dans les données de la page : toute liste d'au moins deux
     adresses d'images, avec le nom que la page lui donne. `objets` : les adresses
     viennent d'une liste d'objets, qui peut être une liste d'ANNONCES. Celles qui
     contiennent le plus de photos affichées passent devant. */
  function galeries(photos) {
    var affichees = photos.map(function (p) { return sansParametres(p.u); }), listes = [], vus = 0;
    function noter(cle, objets, l) {
      l = l.filter(function (u) { return adresseImage(u) && /\.(?:jpe?g|png|webp|avif)(?:[?#]|$)|image|photo|picture|img|media/i.test(u); }).slice(0, MAX_PHOTOS);
      if (l.length > 1) listes.push({ cle: String(cle).slice(0, 60), objets: objets, l: l, n: l.filter(function (u) { return affichees.indexOf(sansParametres(u)) >= 0; }).length });
    }
    tous('script[type="application/json"],script[type="application/ld+json"]').forEach(function (s) {
      var t = String(s.textContent || '');
      if (t.length > MAX_DONNEES) return;
      var pile = [['', essai(function () { return JSON.parse(t); }, null)]];
      while (pile.length && vus++ < MAX_NOEUDS) {
        var x = pile.pop(), cle = x[0], v = x[1];
        if (!v || typeof v !== 'object') continue;
        if (Array.isArray(v)) {
          noter(cle, false, v);
          var cles = v[0] && typeof v[0] === 'object' ? Object.keys(v[0]).slice(0, 40) : [];
          cles.forEach(function (c) { noter(cle + '.' + c, true, v.map(function (o) { return o && o[c]; })); });
        }
        for (var k in v) pile.push([Array.isArray(v) ? cle : k, v[k]]);
      }
    });
    var place = MAX_GALERIES_TEXTE;
    return listes.sort(function (a, b) { return b.n - a.n; }).filter(function (x) {
      var poids = x.l.join('').length;
      if (poids > place) return false;
      place -= poids;
      return true;
    }).slice(0, MAX_GALERIES).map(function (x) { return { cle: x.cle, objets: x.objets, l: x.l }; });
  }

  function ramasser() {
    var vu = essai(photosEtTitres, { titres: [], photos: [] });
    return {
      sf: 'annonce',
      favori: VERSION,
      adresse: essai(function () { return String(window.location.href).slice(0, 2000); }, ''),
      canonique: essai(function () { return String(document.querySelector('link[rel="canonical"]').href).slice(0, 2000); }, ''),
      titre: essai(function () { return court(document.title); }, ''),
      h1: tous('h1').map(function (h) { return court(h.innerText || h.textContent); }).filter(Boolean).slice(0, 5),
      og: essai(balisesOg, {}),
      jsonld: essai(blocsJsonLd, []),
      photos: vu.photos,
      titres: vu.titres,
      galeries: essai(function () { return galeries(vu.photos); }, []),
      haut: essai(texteAuDessus, ''),
      selection: essai(function () { return window.getSelection().toString().trim().slice(0, MAX); }, ''),
      texte: essai(texteCorps, '')
    };
  }

  /* Ce que porte le presse-papier : une ligne qui dit ce que c'est, les données
     de la page sur une seule ligne, puis le texte, lisible. sfPaquetDepuisTexte
     (app.js) relit exactement cette forme. */
  function enTexte(p) {
    var donnees = {};
    for (var cle in p) if (cle !== 'texte') donnees[cle] = p[cle];
    return 'Annonce pour Stonefolio · favori ' + VERSION + '\n' + JSON.stringify(donnees) + '\n\n' + p.texte;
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

  /* La remise directe : Stonefolio dit « prêt », l'annonce part, une seule
     fois. Rien ne part tant que ce n'est pas lui — la bonne origine ET l'onglet
     ouvert ici — qui la demande. */
  function remettreDirectement(paquet) {
    var onglet = null;
    function repondre(e) {
      if (!onglet || e.source !== onglet || e.origin !== ORIGINE || !e.data || e.data.sf !== 'pret') return;
      arreter();
      onglet.postMessage(paquet, ORIGINE);
    }
    function arreter() { window.removeEventListener('message', repondre); }
    window.addEventListener('message', repondre);
    window.setTimeout(arreter, ATTENTE);
    return { onglet: function (o) { if (o) onglet = o; else arreter(); } };
  }

  // ─── Le chemin, dans l'ordre où il doit se dérouler ───
  var paquet = ramasser();
  if (!paquet.selection && !paquet.jsonld.length && !paquet.texte) {
    dire("Rien à lire sur cette page. Sélectionnez le texte de l'annonce, puis relancez « Importer une annonce dans Stonefolio ».");
    return;
  }
  var texte = enTexte(paquet);

  // ⚠️ COPIER, PUIS OUVRIR — voir l'avertissement en tête de fichier.
  var copieEnAttente = null;
  if (!copierPendantLeGeste(texte)) {
    if (!navigator.clipboard || !navigator.clipboard.writeText) { dire(COPIE_IMPOSSIBLE); return; }
    copieEnAttente = navigator.clipboard.writeText(texte);
    copieEnAttente.catch(function () { dire(COPIE_IMPOSSIBLE); });
  }
  var remise = remettreDirectement(paquet);
  var stonefolio = window.open(CIBLE, '_blank');
  remise.onglet(stonefolio);
  if (!stonefolio) {
    dire(copieEnAttente
      ? "Le navigateur a bloqué la fenêtre Stonefolio. Autorisez les fenêtres surgissantes pour ce site, puis relancez « Importer une annonce dans Stonefolio »."
      : "Le texte de l'annonce est copié, mais le navigateur a bloqué la fenêtre Stonefolio. Autorisez les fenêtres surgissantes pour ce site, ou ouvrez Stonefolio et collez le texte dans « Coller l'annonce ».");
  }
})();
