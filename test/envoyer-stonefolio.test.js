/* LE FAVORI « Envoyer à Stonefolio » — THO-7, phase 2, tranche A.

   Le chemin voulu : sur une page d'annonce d'un portail, le favori (ou plus
   tard le Raccourci iOS) lit la page, copie son texte dans le presse-papier et
   ouvre Stonefolio sur une NOUVELLE FICHE dont le bloc « Coller l'annonce »
   est ouvert, le champ focalisé. Toute l'intelligence d'extraction reste dans
   app.js (sfAnnonceLire, v=97) : le lecteur du portail ne fait que LIRE et
   COPIER. Aucune donnée ne transite par l'URL, rien ne part sur le réseau.

   Gardes de cette famille :
   · envoyer-a-stonefolio.js est la SOURCE UNIQUE du lecteur : ni la page
     d'aide ni le futur Raccourci ne portent une copie du code ;
   · le lecteur ne parle à personne : pas de réseau, une seule adresse (celle
     de Stonefolio), une annonce à la fois, dans la session de l'utilisateur ;
   · l'arrivée consomme sa marque (#envoyer-annonce) : un rafraîchissement ne
     rouvre pas le formulaire, et une demande mise en réserve avant connexion
     expire — elle ne saute pas au visage des jours plus tard ;
   · la publication emporte les deux fichiers (garde publication.test.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const { charger, injecter, lire } = require('./charger-app');

const RACINE = path.join(__dirname, '..');
const MARQUEUR = '#envoyer-annonce';
const ORIGINE = 'https://thomasguenon123-cloud.github.io/trackimmo/';
const CLE = 'sf-envoyer-annonce';
const lireFichier = f => fs.readFileSync(path.join(RACINE, f), 'utf8');
// ⚠️ Le code sans ses commentaires : ils citent volontiers le défaut qu'ils
// documentent (« pas de fetch… ») — une garde qui lit le texte brut
// s'accuse elle-même (piège documenté dans test/LISEZMOI.md).
const masquer = src => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
const lecteur = lireFichier('envoyer-a-stonefolio.js');
const lecteurCode = masquer(lecteur);
const aide = lireFichier('envoyer.html');
const app = lireFichier('app.js');

function corps(nom) {
  const i = app.search(new RegExp(`(?:async )?function ${nom}\\(`));
  assert.ok(i >= 0, `${nom} introuvable dans app.js`);
  const j = app.indexOf('\n}\n', i);
  return app.slice(i, j + 2);
}

// Un navigateur de test qui enregistre ce qu'on lui demande.
function navigateur() {
  const reserve = {};
  const remplacements = [];
  const stockage = {
    getItem: k => (k in reserve ? reserve[k] : null),
    setItem: (k, v) => { reserve[k] = String(v); },
    removeItem: k => { delete reserve[k]; },
  };
  const historique = {
    replaceState(...a) { remplacements.push(a); },
    pushState() {},
  };
  return { reserve, remplacements, stockage, historique };
}

/* ─── LE LECTEUR (envoyer-a-stonefolio.js) ─────────────────────────────── */

test('le lecteur existe, se compile, et ne connaît qu\'une adresse : celle de Stonefolio', () => {
  assert.ok(fs.existsSync(path.join(RACINE, 'envoyer-a-stonefolio.js')), 'le fichier du lecteur est absent');
  execFileSync(process.execPath, ['--check', path.join(RACINE, 'envoyer-a-stonefolio.js')]);
  const adresses = [...lecteurCode.matchAll(/https?:\/\/[^\s'"`)]+/g)].map(m => m[0]);
  assert.deepEqual(adresses, [ORIGINE + MARQUEUR],
    'le lecteur ne doit contenir QUE l\'adresse de Stonefolio : ' + adresses.join(', '));
  assert.ok(!/\bfetch\s*\(/.test(lecteurCode), 'le lecteur ne doit pas faire de fetch');
  assert.ok(!/XMLHttpRequest/.test(lecteurCode), 'le lecteur ne doit pas faire de XMLHttpRequest');
  assert.ok(!/sendBeacon|WebSocket/.test(lecteurCode), 'le lecteur ne doit rien émettre vers le réseau');
});

test('le lecteur lit la sélection, puis les données structurées, puis le corps de page', () => {
  const iSelection = lecteur.indexOf('getSelection');
  const iJsonLd = lecteur.indexOf('ld+json');
  const iCorps = lecteur.indexOf('innerText');
  assert.ok(iSelection >= 0, 'la sélection de l\'utilisateur doit être lue d\'abord');
  assert.ok(iJsonLd >= 0, 'les données structurées JSON-LD doivent être lues ensuite');
  assert.ok(iCorps >= 0, 'le texte du corps de page doit servir en dernier recours');
  assert.ok(iSelection < iJsonLd && iJsonLd < iCorps,
    'l\'ordre de lecture doit être : sélection, JSON-LD, corps de page');
});

/* UN NAVIGATEUR QUI SE CONDUIT COMME UN VRAI SUR LE POINT QUI COMPTE : dès que
   window.open a ouvert le nouvel onglet, la page de l'annonce n'est plus active
   et la copie y est refusée. Mesuré le 23/12 dans Chromium, fenêtre visible : le
   lecteur de la v=110, qui ouvrait avant de copier, faisait la course avec le
   nouvel onglet — 0 copie sur 10 dans un montage, 4 sur 5 dans un autre. Sans
   fenêtre (mode headless), le défaut ne se voit pas : 10 sur 10. Ce navigateur
   de test prend le cas défavorable, à chaque fois. */
function pageAnnonce({ execCopie = true, presse = true, popup = true, copieParLaPage = null, copieEnCapture = null } = {}) {
  const etat = { active: true, collable: null, ouvertures: [], messages: [], journal: [] };
  // Comme dans un navigateur : la capture d'abord, dans l'ordre de pose.
  const capture = copieEnCapture ? [copieEnCapture] : [], bulle = copieParLaPage ? [copieParLaPage] : [];
  const zone = { style: {}, value: '', setAttribute() {}, select() {} };
  const document = {
    querySelectorAll: () => [],
    querySelector: q => (q === 'main' ? { innerText: 'Appartement 45 m² à Lyon, 168 000 €' } : null),
    createElement: () => zone,
    body: { appendChild() {}, removeChild() {} },
    execCommand(cmd) {
      etat.journal.push('execCommand');
      if (cmd !== 'copy' || !etat.active || !execCopie) return false;
      let donnees = null, prevenu = false, arrete = false;
      const e = { clipboardData: { setData: (t, v) => { donnees = v; } },
                  preventDefault() { prevenu = true; }, stopImmediatePropagation() { arrete = true; } };
      for (const f of [...capture, ...bulle]) { f(e); if (arrete) break; }
      etat.collable = prevenu ? donnees : zone.value;
      return true;
    },
  };
  const window = {
    getSelection: () => ({ toString: () => '' }),
    open(url) { etat.journal.push('open'); if (!popup) return null; etat.ouvertures.push(url); etat.active = false; return {}; },
    alert: m => etat.messages.push(m),
    addEventListener: (type, f, enCapture) => { if (type === 'copy') (enCapture ? capture : bulle).push(f); },
    removeEventListener: (type, f, enCapture) => { const l = enCapture ? capture : bulle, i = l.indexOf(f); if (i >= 0) l.splice(i, 1); },
  };
  const navigator = presse ? { clipboard: { writeText(t) {
    etat.journal.push('writeText');
    if (!etat.active || presse === 'refuse') return Promise.reject(new Error('Document is not focused'));
    etat.collable = t; return Promise.resolve();
  } } } : {};
  return { etat, capture, bulle, contexte: vm.createContext({ window, document, navigator, Promise, Error, String, JSON }) };
}
async function lancer(options) {
  const p = pageAnnonce(options);
  vm.runInContext(lecteur, p.contexte, { filename: 'envoyer-a-stonefolio.js' });
  for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
  return p;
}
const ANNONCE = 'Appartement 45 m² à Lyon, 168 000 €';

test('l\'annonce est COPIÉE avant l\'ouverture de Stonefolio, sinon le navigateur refuse la copie', async () => {
  const { etat, capture, bulle } = await lancer();
  assert.equal(etat.collable, ANNONCE, 'le texte de l\'annonce est bien dans le presse-papier');
  assert.deepEqual(etat.ouvertures, [ORIGINE + MARQUEUR], 'Stonefolio s\'ouvre une fois, sur sa marque');
  assert.deepEqual(etat.messages, [], 'rien à dire quand tout va bien');
  assert.ok(etat.journal.indexOf('execCommand') < etat.journal.indexOf('open'), 'copier, PUIS ouvrir');
  assert.equal(capture.length + bulle.length, 0, 'aucun écouteur ne reste sur la page de l\'annonce');
});

test('copie directe refusée : le presse-papier moderne prend le relais, lui aussi avant l\'ouverture', async () => {
  const { etat } = await lancer({ execCopie: false });
  assert.equal(etat.collable, ANNONCE);
  assert.equal(etat.ouvertures.length, 1);
  assert.ok(etat.journal.indexOf('writeText') < etat.journal.indexOf('open'), 'demandé pendant le geste, avant d\'ouvrir');
});

test('un site qui détourne la copie n\'y change rien', async () => {
  // Certains portails remplacent le texte copié, ou l'interdisent.
  const detourne = e => { e.clipboardData.setData('text/plain', 'Copie interdite'); e.preventDefault(); };
  const { etat } = await lancer({ copieParLaPage: detourne });
  assert.equal(etat.collable, ANNONCE, 'c\'est l\'annonce qui est copiée, pas le texte du site');
  // Le cas extrême : un écouteur posé AVANT le nôtre, qui arrête tout. La copie
  // directe se croit réussie ; seul le presse-papier moderne rattrape.
  const bloque = await lancer({ copieEnCapture: e => { detourne(e); e.stopImmediatePropagation(); } });
  assert.equal(bloque.etat.collable, ANNONCE, 'le relais remplace le texte du site par l\'annonce');
});

test('une copie impossible se dit, et ne promet jamais une annonce copiée', async () => {
  const sansRien = await lancer({ execCopie: false, presse: false });
  assert.equal(sansRien.etat.messages.length, 1, 'l\'échec se dit');
  assert.match(sansRien.etat.messages[0], /pas pu être copié/);
  assert.equal(sansRien.etat.ouvertures.length, 0, 'inutile d\'ouvrir une fiche où il n\'y a rien à coller');
  const refuse = await lancer({ execCopie: false, presse: 'refuse' });
  assert.equal(refuse.etat.messages.length, 1, 'un refus différé se dit aussi');
  assert.match(refuse.etat.messages[0], /pas pu être copié/);
});

test('fenêtre bloquée : le texte est copié, et le message le dit', async () => {
  const { etat } = await lancer({ popup: false });
  assert.equal(etat.collable, ANNONCE);
  assert.equal(etat.messages.length, 1);
  assert.match(etat.messages[0], /est copié/);
  assert.match(etat.messages[0], /bloqué la fenêtre/);
});

test('le texte est plafonné à 20 000 caractères, comme la lecture côté Stonefolio', () => {
  assert.match(lecteurCode, /var MAX = 20000;/);
  assert.match(lecteurCode, /texte\.slice\(0, MAX\)/);
});

/* ─── LA PAGE D'AIDE (envoyer.html) ────────────────────────────────────── */

test('la page d\'aide installe le favori depuis la source unique, sans en porter une copie', () => {
  assert.ok(aide.includes('envoyer-a-stonefolio.js'), 'la page charge le lecteur depuis le fichier servi par le site');
  assert.ok(!aide.includes('getSelection'), 'la page ne doit PAS porter une seconde copie du code du lecteur');
  assert.ok(aide.includes('javascript:'), 'la page fabrique bien un favori (adresse javascript:)');
  assert.ok(/favori/i.test(aide), 'les instructions parlent du favori');
  assert.ok(/gliss/i.test(aide), 'les instructions disent de glisser le favori dans la barre');
  assert.ok(/presser|presse-papier|presse.papier/i.test(aide), 'la page dit où va le texte : le presse-papier');
  const sources = [...aide.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(sources, [], 'la page d\'aide ne charge aucun script externe');
  assert.ok(aide.includes('Content-Security-Policy'), 'la page d\'aide porte sa propre politique de sécurité');
  assert.ok(aide.includes("connect-src 'self'"), 'seul le site lui-même peut être interrogé (le code du lecteur)');
});

/* Le défaut rapporté par Thomas (annonce Bien'ici, Belcaire) : le lien de la
   page d'aide avait été posé en favori comme une page ordinaire, puis le
   bouton « Envoyer à Stonefolio » de la page d'aide avait été CLIQUÉ. Sans
   garde, le clic exécutait le lecteur dans le contexte de la page d'aide : il
   lisait cette page, en copiait le texte, et Stonefolio s'ouvrait sur une
   fiche sans annonce. Sur la page d'aide, le bouton ne se clique pas : il se
   GLISSE dans la barre des favoris. */
test('sur la page d\'aide, cliquer le bouton du favori n\'exécute pas le lecteur', async () => {
  const inline = aide.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(inline, 'la page d\'aide porte son script dans la page');
  function element() {
    return {
      href: '#', disabled: true, textContent: '', className: '', listeners: {},
      addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
    };
  }
  const etat = element(); const favori = element(); const bouton = element();
  const appels = []; const reglages = [];
  const contexte = vm.createContext({
    document: { getElementById: id => ({ etat, favori, 'copier-code': bouton }[id]) },
    fetch: (url, options) => { appels.push(url); reglages.push(options && options.cache); return Promise.resolve({ ok: true, text: () => Promise.resolve(lecteur) }); },
    navigator: {},
  });
  vm.runInContext(inline[1], contexte, { filename: 'envoyer.html' });
  for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
  assert.deepEqual(appels, ['envoyer-a-stonefolio.js'], 'le code du favori vient de la source unique');
  // Le favori fige le code du jour où on l'installe : une copie en cache
  // réinstallerait l'ancien lecteur juste après une correction.
  assert.deepEqual(reglages, ['no-cache'], 'le code est redemandé au site, jamais pris tel quel dans le cache');
  assert.ok(/^javascript:/.test(favori.href), 'une fois chargé, le lien porte le code du favori');
  // Le geste fautif : un CLIC sur le bouton, au lieu d'un glisser.
  const empeches = [];
  const clic = { preventDefault() { empeches.push(true); } };
  for (const fn of favori.listeners.click || []) fn(clic);
  assert.equal(empeches.length, 1, 'le clic est intercepté : l\'exécution du javascript: est annulée (preventDefault)');
  assert.match(etat.textContent, /gliss/i, 'le message dit quoi faire à la place : glisser le favori');
  assert.match(etat.className, /erreur/, 'le message s\'affiche comme une erreur, pas comme une réussite');
});

test('« Retour à l\'application » reste dans le dossier du site', () => {
  // Le site vit sous /trackimmo/ : un lien vers « / » mène à la racine de
  // github.io, où il n'y a rien (v=110).
  const liens = [...aide.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map(m => m[1]).filter(h => h !== '#');
  assert.ok(liens.length >= 1, 'témoin : la page porte bien un lien de retour');
  for (const h of liens) {
    assert.ok(new URL(h, ORIGINE + 'envoyer.html').href.startsWith(ORIGINE), `ce lien sort du site : ${h}`);
  }
});

test('la page d\'aide dit clairement que le bouton se glisse et ne se clique pas', () => {
  // ⚠️ Texte VISIBLE seulement : le script cite volontiers le défaut qu'il
  // corrige — une garde qui lit le texte brut serait rassurée par le commentaire
  // ou par le message d'erreur au lieu des instructions (piège documenté).
  const visible = aide.replace(/<script>[\s\S]*?<\/script>/g, '');
  assert.ok(/ne se clique/i.test(visible),
    'les instructions visibles disent que le bouton ne se clique pas sur la page d\'aide');
  assert.ok(/Restez sur la page de l'annonce/.test(visible),
    'le favori se clique depuis la page de l\'ANNONCE');
  assert.ok(/pas sur la page d'aide/.test(visible),
    'les instructions disent de NE PAS cliquer depuis la page d\'aide');
});

/* ─── L'ARRIVÉE DANS STONEFOLIO (app.js) ───────────────────────────────── */

test('la marque d\'arrivée est la même dans le lecteur et dans app.js', () => {
  assert.ok(app.includes(`const SF_ENVOYER_HASH = '${MARQUEUR}'`), 'app.js définit la marque d\'arrivée');
  assert.ok(lecteur.includes(MARQUEUR), 'le lecteur ouvre Stonefolio sur la même marque');
});

test('sfEnvoyerConsommer lit le hash, le nettoie et pose la demande', () => {
  const nav = navigateur();
  const ctx = charger();
  injecter(ctx, { localStorage: nav.stockage, history: nav.historique });
  injecter(ctx, { location: { hash: MARQUEUR, pathname: '/', href: '', search: '', reload() {} } });
  assert.equal(lire(ctx, 'sfEnvoyerConsommer()'), true, 'la marque d\'arrivée est reconnue');
  assert.equal(lire(ctx, 'sfnCollerDemande'), true, 'la demande d\'ouverture du bloc est posée');
  assert.equal(nav.remplacements.length, 1, 'le hash est nettoyé (history.replaceState)');
  assert.equal(nav.remplacements[0][2], '/', 'le hash est remplacé par le chemin nu');
  // Consommée, elle ne se représente pas : un rafraîchissement ne rouvre pas
  // la nouvelle fiche.
  injecter(ctx, { location: { hash: '', pathname: '/', href: '', search: '', reload() {} } });
  assert.equal(lire(ctx, 'sfEnvoyerConsommer()'), false, 'une marque déjà consommée ne réouvre rien');
  assert.equal(lire(ctx, 'sfnCollerDemande'), false);
});

test('la réserve d\'arrivée vaut un quart d\'heure, puis expire', () => {
  const t = Date.parse('2026-12-15T12:00:00Z');
  const nav = navigateur();
  const ctx = charger({ maintenant: new Date(t) });
  injecter(ctx, { localStorage: nav.stockage, history: nav.historique });
  injecter(ctx, { location: { hash: '', pathname: '/', href: '', search: '', reload() {} } });

  // Sans marque d'arrivée, rien ne se met en réserve.
  lire(ctx, 'sfEnvoyerReserve()');
  assert.equal(nav.reserve[CLE], undefined, 'pas de réserve sans marque');

  // La marque pose une réserve horodatée — une connexion Google repart par une
  // redirection qui perd le hash : la réserve survit à la redirection.
  injecter(ctx, { location: { hash: MARQUEUR, pathname: '/', href: '', search: '', reload() {} } });
  lire(ctx, 'sfEnvoyerReserve()');
  assert.equal(nav.reserve[CLE], String(t), 'la réserve porte l\'heure de l\'arrivée');

  // Une réserve fraîche est honorée, puis consommée.
  injecter(ctx, { location: { hash: '', pathname: '/', href: '', search: '', reload() {} } });
  nav.reserve[CLE] = String(t - 60 * 1000);
  assert.equal(lire(ctx, 'sfEnvoyerConsommer()'), true, 'une réserve d\'une minute est honorée');
  assert.equal(nav.reserve[CLE], undefined, 'la réserve honorée est effacée');
  assert.equal(lire(ctx, 'sfEnvoyerConsommer()'), false, 'une réserve consommée ne réouvre rien');

  // Une réserve expirée est ignorée : la demande ne saute pas au visage des
  // jours plus tard.
  nav.reserve[CLE] = String(t - 16 * 60 * 1000);
  assert.equal(lire(ctx, 'sfEnvoyerConsommer()'), false, 'une réserve de plus d\'un quart d\'heure est ignorée');
});

test('le démarrage réserve l\'arrivée puis route vers la nouvelle fiche', () => {
  const initiation = corps('init');
  assert.ok(initiation.includes('sfEnvoyerReserve()'), 'init pose la réserve AVANT tout (connexion Google = redirection)');
  const demarrage = corps('loadAndStart');
  assert.ok(demarrage.includes('sfEnvoyerConsommer()'), 'le démarrage consomme l\'arrivée');
  assert.ok(/sfEnvoyerConsommer\(\)[\s\S]{0,200}navigate\('nouveau'\)/.test(demarrage),
    'une arrivée reconnue ouvre la page « nouveau »');
});

test('la nouvelle fiche accueille l\'annonce : bloc ouvert, champ focalisé', () => {
  // ⚠️ Test de COMPORTEMENT, pas de source : l'écran qui s'ouvre doit réellement
  // ouvrir le bloc et focaliser le champ (un écran qu'aucun test ne rend casse
  // en silence). Les éléments sont de vrais enregistreurs.
  const focus = []; const defilement = [];
  const bloc = { open: false };
  const zone = { focus() { focus.push('sfn-annonce-texte'); }, scrollIntoView(o) { defilement.push(o); } };
  const ctx = charger();
  injecter(ctx, {
    document: {
      // Les autres éléments (la notification…) sont inertes, pas absents :
      // showNotif doit pouvoir écrire dedans sans lever.
      getElementById: id => (id === 'sfn-annonce-bloc' ? bloc : id === 'sfn-annonce-texte' ? zone
        : { innerHTML: '', className: '', classList: { remove() {} } }),
    },
  });
  const notifs = [];
  ctx.showNotif = m => notifs.push(m);
  injecter(ctx, { sfnCollerDemande: true });
  lire(ctx, 'sfnAccueillirColler()');
  assert.equal(bloc.open, true, 'le bloc « Coller l\'annonce » est ouvert');
  assert.deepEqual(focus, ['sfn-annonce-texte'], 'le champ du texte prend le focus');
  assert.equal(defilement.length, 1, 'le champ est amené à l\'écran');
  // Stonefolio ne peut pas savoir si la copie a réussi : il dit quoi faire,
  // il n'annonce pas « Annonce copiée ».
  assert.equal(notifs.length, 1); assert.doesNotMatch(notifs[0], /copiée/i); assert.match(notifs[0], /collez/i);
  assert.equal(lire(ctx, 'sfnCollerDemande'), false, 'la demande est consommée : elle ne se représente pas');
  assert.ok(app.includes('id="sfn-annonce-bloc"'), 'le bloc « Coller l\'annonce » porte l\'id attendu');
  const rendu = corps('renderNouveau');
  // C'est renderNouveau qui conditionne l'accueil à la demande : un rendu
  // ordinaire de la fiche (modification d'un bien, navigation manuelle) ne
  // doit rien ouvrir ni rien focaliser.
  assert.ok(rendu.includes("sfnCollerDemande) sfnAccueillirColler()"),
    'renderNouveau n\'appelle l\'accueil que sur demande, pour une NOUVELLE fiche');
});

test('la page Portails mène à la page d\'aide du favori', () => {
  assert.ok(corps('renderPortails').includes('envoyer.html'), 'un lien « Envoyer à Stonefolio » existe sur la page Portails');
});

/* ─── LA PUBLICATION ───────────────────────────────────────────────────── */

test('la publication emporte le lecteur et la page d\'aide', () => {
  const script = lireFichier('scripts/construire.mjs');
  const m = script.match(/const FICHIERS = (\[[^\]]*\])/);
  assert.ok(m, 'la liste FICHIERS de construire.mjs est trouvée');
  const fichiers = JSON.parse(m[1].replace(/'/g, '"'));
  assert.ok(fichiers.includes('envoyer-a-stonefolio.js'), 'le lecteur part dans la publication');
  assert.ok(fichiers.includes('envoyer.html'), 'la page d\'aide part dans la publication');
});
