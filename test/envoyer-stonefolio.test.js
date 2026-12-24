/* LE FAVORI « Importer une annonce dans Stonefolio » — THO-7, phase 2, tranche A.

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

/* UN NAVIGATEUR QUI SE CONDUIT COMME UN VRAI SUR LE POINT QUI COMPTE : dès que
   window.open a ouvert le nouvel onglet, la page de l'annonce n'est plus active
   et la copie y est refusée. Mesuré le 23/12 dans Chromium, fenêtre visible : le
   lecteur de la v=110, qui ouvrait avant de copier, faisait la course avec le
   nouvel onglet — 0 copie sur 10 dans un montage, 4 sur 5 dans un autre. Sans
   fenêtre (mode headless), le défaut ne se voit pas : 10 sur 10. Ce navigateur
   de test prend le cas défavorable, à chaque fois. */
function pageAnnonce({ execCopie = true, presse = true, popup = true, copieParLaPage = null, copieEnCapture = null, page = {} } = {}) {
  const etat = { active: true, collable: null, ouvertures: [], messages: [], journal: [], remis: [], ecoutes: [] };
  const onglet = { postMessage: (m, o) => etat.remis.push([m, o]) };
  etat.onglet = onglet;
  // Comme dans un navigateur : la capture d'abord, dans l'ordre de pose.
  const capture = copieEnCapture ? [copieEnCapture] : [], bulle = copieParLaPage ? [copieParLaPage] : [];
  const zone = { style: {}, value: '', setAttribute() {}, select() {} };
  const document = {
    title: page.titre || '',
    // Une page dessinée (`arbre`, voir PAGE_DPE) : ses textes dans l'ordre, ses titres, ses images.
    createTreeWalker: page.arbre && (() => { const t = textes(page.arbre); return { nextNode: () => t.shift() || null }; }),
    querySelectorAll: q => (page.arbre && (q === 'h1,h2,h3,h4,h5,h6' || q === '[aria-label],[alt],[title],img[src]') ? elements(page.arbre).filter(e => q[0] === 'h' ? /^H\d$/.test(e.tagName) : ['aria-label', 'alt', 'title', 'src'].some(a => e.getAttribute(a)))
      : q === 'script:not([src])' ? page.scripts || [] : { h1: page.h1, 'h1,h2,h3,h4,h5,h6,img,[style*="background-image"]': page.photos, 'script[type="application/json"],script[type="application/ld+json"]': page.donnees, 'script[type="application/ld+json"]': page.jsonld, 'meta[property^="og:"]': page.og }[q] || []),
    querySelector: q => (q === 'main' ? (page.main === null ? null : { innerText: page.main ?? 'Appartement 45 m² à Lyon, 168 000 €' })
      : q === 'article' && page.article ? { innerText: page.article }
      : q === 'link[rel="canonical"]' && page.canonique ? { href: page.canonique } : null),
    createElement: () => zone,
    body: { appendChild() {}, removeChild() {}, innerText: page.corps || '' },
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
    location: { href: page.adresse || 'https://www.pap.fr/annonces/r445566778' },
    setTimeout: () => 0,
    getComputedStyle: e => ({ backgroundImage: e.fond || 'none', fontSize: (e.t || 14) + 'px', opacity: String(e.o ?? 1), visibility: e.cache || 'visible' }),
    getSelection: () => ({ toString: () => page.selection || '' }),
    open(url) { etat.journal.push('open'); if (!popup) return null; etat.ouvertures.push(url); etat.active = false; return onglet; },
    alert: m => etat.messages.push(m),
    addEventListener: (type, f, enCapture) => { if (type === 'message') etat.ecoutes.push(f); if (type === 'copy') (enCapture ? capture : bulle).push(f); },
    removeEventListener: (type, f, enCapture) => { const l = type === 'message' ? etat.ecoutes : enCapture ? capture : bulle, i = l.indexOf(f); if (i >= 0) l.splice(i, 1); },
  };
  const navigator = presse ? { clipboard: { writeText(t) {
    etat.journal.push('writeText');
    if (!etat.active || presse === 'refuse') return Promise.reject(new Error('Document is not focused'));
    etat.collable = t; return Promise.resolve();
  } } } : {};
  return { etat, capture, bulle, contexte: vm.createContext({ window, document, navigator, Promise, Error, String, JSON }) };
}
/* Un petit arbre de page : E(balise, attributs, enfants, mesures). Juste ce que le
   favori en lit : l'ordre, qui contient qui, les attributs, les tailles. */
let numero = 0;
function E(balise, attributs = {}, enfants = [], mesures = {}) {
  const e = { tagName: balise.toUpperCase(), attributes: Object.entries(attributs).map(([name, value]) => ({ name, value })), parentElement: null, offsetHeight: 20, offsetWidth: 100, vu: true, ...mesures,
    getAttribute: a => attributs[a] ?? null, getClientRects: () => (e.vu ? [{}] : []) };
  e.enfants = [].concat(enfants).map(x => { if (typeof x === 'string') return { nodeValue: x, parentElement: e }; x.parentElement = e; return x; });
  e.contains = x => { for (let y = x; y; y = y.parentElement) if (y === e) return true; return false; };
  e.compareDocumentPosition = x => { const l = elements(racine(e)); return l.indexOf(x) > l.indexOf(e) ? 4 : 2; };
  return e;
}
const racine = e => { while (e.parentElement) e = e.parentElement; return e; };
const elements = e => [e, ...e.enfants.filter(x => x.tagName).flatMap(elements)];
const textes = e => e.enfants.flatMap(x => (x.tagName ? textes(x) : [x]));

async function lancer(options) {
  const p = pageAnnonce(options);
  vm.runInContext(lecteur, p.contexte, { filename: 'envoyer-a-stonefolio.js' });
  for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
  return p;
}
const ANNONCE = 'Appartement 45 m² à Lyon, 168 000 €';
// Ce que porte le presse-papier, relu : la marque, les données, puis le texte.
function relire(colle) {
  const [marque, donnees, vide, ...texte] = String(colle).split('\n');
  assert.match(marque, /^Annonce pour Stonefolio · favori \d+$/, 'le presse-papier ne porte pas l\'annonce : ' + String(colle).slice(0, 60));
  assert.equal(vide, '');
  return { ...JSON.parse(donnees), texte: texte.join('\n') };
}

test('l\'annonce est COPIÉE avant l\'ouverture de Stonefolio, sinon le navigateur refuse la copie', async () => {
  const { etat, capture, bulle } = await lancer();
  assert.equal(relire(etat.collable).texte, ANNONCE, 'le texte de l\'annonce est bien dans le presse-papier');
  assert.deepEqual(etat.ouvertures, [ORIGINE + MARQUEUR], 'Stonefolio s\'ouvre une fois, sur sa marque');
  assert.deepEqual(etat.messages, [], 'rien à dire quand tout va bien');
  assert.ok(etat.journal.indexOf('execCommand') < etat.journal.indexOf('open'), 'copier, PUIS ouvrir');
  assert.equal(capture.length + bulle.length, 0, 'aucun écouteur ne reste sur la page de l\'annonce');
});

test('copie directe refusée : le presse-papier moderne prend le relais, lui aussi avant l\'ouverture', async () => {
  const { etat } = await lancer({ execCopie: false });
  assert.equal(relire(etat.collable).texte, ANNONCE);
  assert.equal(etat.ouvertures.length, 1);
  assert.ok(etat.journal.indexOf('writeText') < etat.journal.indexOf('open'), 'demandé pendant le geste, avant d\'ouvrir');
});

test('un site qui détourne la copie n\'y change rien', async () => {
  // Certains portails remplacent le texte copié, ou l'interdisent.
  const detourne = e => { e.clipboardData.setData('text/plain', 'Copie interdite'); e.preventDefault(); };
  const { etat } = await lancer({ copieParLaPage: detourne });
  assert.equal(relire(etat.collable).texte, ANNONCE, 'c\'est l\'annonce qui est copiée, pas le texte du site');
  // Le cas extrême : un écouteur posé AVANT le nôtre, qui arrête tout. La copie
  // directe se croit réussie ; seul le presse-papier moderne rattrape.
  const bloque = await lancer({ copieEnCapture: e => { detourne(e); e.stopImmediatePropagation(); } });
  assert.equal(relire(bloque.etat.collable).texte, ANNONCE, 'le relais remplace le texte du site par l\'annonce');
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
  assert.equal(relire(etat.collable).texte, ANNONCE);
  assert.equal(etat.messages.length, 1);
  assert.match(etat.messages[0], /est copié/);
  assert.match(etat.messages[0], /bloqué la fenêtre/);
});

/* ─── CE QUE LE FAVORI RAMASSE, ET À QUI IL LE REMET (v=112) ───────────── */

const IMG = (src, { lien = null, naturalWidth = 800, offsetWidth = 0, srcset = '', sources = null, alt = '', dataSrc = null, fond = null } = {}) => ({ tagName: fond ? 'DIV' : 'IMG',
  naturalWidth: fond ? undefined : naturalWidth, offsetWidth, src: fond ? undefined : src, srcset, alt, fond, getAttribute: a => (a === 'data-src' ? dataSrc : null),
  closest: q => (q === 'a[href]' ? (lien ? { href: lien } : null) : sources ? { querySelectorAll: () => sources.map(s => ({ srcset: s })) } : null) });
const PAGE = {
  adresse: 'https://www.bienici.com/annonce/10000001?q=x', canonique: 'https://www.bienici.com/annonce/10000001', titre: 'Maison 6 pièces',
  h1: [{ innerText: 'Erreur de carte' }, { innerText: 'Maison 6 pièces\n77500 Chelles' }],
  jsonld: [{ textContent: '{"name":"un"}' }, { textContent: '{"name":"deux"}' }, { textContent: 'x'.repeat(60001) }],
  og: [{ getAttribute: () => 'og:title', content: 'Titre og' }, { getAttribute: () => 'og:image', content: 'https://x/p.jpg' }],
  photos: [{ tagName: 'H1', innerText: 'Maison 6 pièces' }, IMG('https://x/1.jpg'), IMG('https://x/1.jpg'), IMG('https://x/logo.png', { naturalWidth: 40 }), IMG('data:x'),
    IMG('https://x/2.jpg?w=400', { srcset: 'https://x/2.jpg?w=400 400w, https://x/2.jpg?w=1600 1600w, https://x/2.jpg?w=800 800w' }),
    { tagName: 'H2', innerText: 'Annonces similaires' }, IMG('https://x/9.jpg', { lien: 'https://x/annonce/2' })],
};

test('le favori emporte TOUT ce que la page dit d\'elle-même, pas la première source venue', async () => {
  const { etat } = await lancer({ page: PAGE });
  const p = relire(etat.collable);
  assert.deepEqual(p.jsonld, ['{"name":"un"}', '{"name":"deux"}'], 'tous les blocs — la v=111 n\'en gardait que des morceaux ; un bloc trop long ne part pas coupé');
  assert.deepEqual([p.adresse, p.canonique, p.titre], [PAGE.adresse, PAGE.canonique, PAGE.titre]);
  assert.equal(p.h1.length, 2);
  assert.deepEqual(p.og, { title: 'Titre og' });
  assert.deepEqual(p.photos, [
    { u: 'https://x/1.jpg', grande: '', lien: '', rang: 1, alt: '', l: 800 },
    { u: 'https://x/2.jpg?w=400', grande: 'https://x/2.jpg?w=1600', lien: '', rang: 1, alt: '', l: 800 },
    { u: 'https://x/9.jpg', grande: '', lien: 'https://x/annonce/2', rang: 2, alt: '', l: 800 }],
    'l\'adresse des vraies photos, sans doublon ni icône, avec de quoi reconnaître celles d\'une annonce voisine');
  assert.deepEqual(p.titres, ['Maison 6 pièces', 'Annonces similaires']);
  assert.equal(p.texte, ANNONCE);
});

test('les galeries écrites dans les données de la page partent avec l\'annonce', async () => {
  const large = n => `https://x/${n}.jpg?rule=large`;
  const donnees = [{ textContent: '{ illisible' }, { textContent: JSON.stringify({ ad: { images: { urls: [large(1), large(2), large(3)] }, seule: ['https://x/z.jpg'] },
    menu: ['https://x/a', 'https://x/b'], plans: [['https://x/p1.png', 'https://x/p2.png']], voisines: [{ img: 'https://x/v1.jpg' }, { img: 'https://x/v2.jpg' }] }) }];
  const p = relire((await lancer({ page: { ...PAGE, donnees } })).etat.collable);
  assert.deepEqual(p.galeries, [{ cle: 'urls', objets: false, l: [large(1), large(2), large(3)] }, { cle: 'voisines.img', objets: true, l: ['https://x/v1.jpg', 'https://x/v2.jpg'] },
    { cle: 'plans', objets: false, l: ['https://x/p1.png', 'https://x/p2.png'] }],
    'celle qui porte les photos affichées d\'abord, avec son nom ; ni une image seule, ni une liste de liens');
  // Démesurées, elles ne font ni planter ni enfler le presse-papier.
  const enorme = Array.from({ length: 50 }, (_, i) => Array.from({ length: i ? 60 : 3 }, (_, j) => `https://x/${i}-${j}.jpg?${'y'.repeat(300)}`));
  const q = relire((await lancer({ page: { ...PAGE, donnees: [{ textContent: JSON.stringify(enorme) }, { textContent: '['.repeat(50000) }] } })).etat.collable);
  assert.ok(q.galeries.length >= 3 && q.galeries.length <= 12 && JSON.stringify(q.galeries).length < 45000, 'bornées : ' + JSON.stringify(q.galeries).length);
  assert.ok(q.galeries.every(g => g.l.length <= 40));
  assert.ok(q.galeries.some(g => g.l.length === 3), 'une galerie trop lourde n\'empêche pas une petite de partir');
  const nombreuses = Array.from({ length: 50 }, (_, i) => [large(i), large(i + 100)]);
  assert.equal(relire((await lancer({ page: { ...PAGE, donnees: [{ textContent: JSON.stringify(nombreuses) }] } })).etat.collable).galeries.length, 12);
});

test('une photo pas encore chargée, ou posée en fond, part aussi ; une icône, jamais', async () => {
  const p = relire((await lancer({ page: { ...PAGE, photos: [
    IMG('https://x/tard.jpg', { naturalWidth: 0, offsetWidth: 400, alt: 'Photo 2' }), IMG('data:image/gif;base64,R0', { naturalWidth: 1, offsetWidth: 400, dataSrc: 'https://x/attente.jpg' }),
    IMG('', { fond: 'url("https://x/fond.jpg?w=900")', offsetWidth: 600 }), IMG('', { fond: 'none', offsetWidth: 600 }), IMG('https://x/icone.png', { naturalWidth: 64, offsetWidth: 32 }), IMG('', { fond: 'url("https://x/puce.png")', offsetWidth: 20 })] } })).etat.collable);
  assert.deepEqual(p.photos.map(x => [x.u, x.l, x.alt]), [['https://x/tard.jpg', 0, 'Photo 2'], ['https://x/attente.jpg', 1, ''], ['https://x/fond.jpg?w=900', 0, '']]);
});

test('la plus grande version se lit aussi dans <picture>', async () => {
  const p = relire((await lancer({ page: { ...PAGE, photos: [IMG('https://x/1.jpg', { sources: ['https://x/1-400.webp 1x, https://x/1-1600.webp 2x'] })] } })).etat.collable);
  assert.equal(p.photos[0].grande, 'https://x/1-1600.webp');
});

test('le texte au-dessus de `main` part à part : certains portails y mettent le prix', async () => {
  const p = relire((await lancer({ page: { main: 'Description\nMaison de plain-pied', corps: 'Accueil\n248 640 €\n\nDescription\nMaison de plain-pied\nMentions' } })).etat.collable);
  assert.deepEqual([p.haut, p.texte], ['Accueil\n248 640 €', 'Description\nMaison de plain-pied']);
  assert.equal(relire((await lancer({ page: { main: null, corps: 'Tout' } })).etat.collable).haut, '', 'sans `main`, tout est déjà dans le texte');
});

/* ─── LA CLASSE ÉNERGIE (v=120, THO-11) ───────────────────────────────────
   Le texte d'une échelle ne dit pas la bonne lettre. Le favori emporte ce qui la
   distingue, sans conclure : app.js décide (dpe-annonce.test.js). La page est
   calquée sur une vraie, Bien'ici, échelle ouverte (24/12). */
const barre = (l, active) => E('div', { class: 'dpe-line' + (active ? ' active' : '') }, [
  ...(active ? [E('div', { class: 'dpe-line__detail' }, ['(énergie primaire)', E('span', {}, ['217']), 'kWh/m2.an'])] : []),
  E('div', { class: 'dpe-line__classification', style: 'background:red' }, [E('span', {}, [l], { t: active ? 45 : 24 })])], { offsetHeight: active ? 50 : 29 });
const PAGE_DPE = () => E('body', {}, [E('h1', {}, ['Appartement 3 pièces']), E('p', {}, ['RER A à 5 minutes']), E('script', {}, ['Classe énergie']), E('script', {}, ['D']),
  E('section', {}, [E('h2', {}, ['Diagnostics']), E('p', {}, ['Performance énergétique']), E('div', { class: 'dpe' }, 'ABCDEFG'.split('').map(l => barre(l, l === 'D')))]),
  E('img', { alt: 'Classe climat B', src: 'https://x/i/ges_b.svg?v=2' }), E('img', { alt: 'Plan', src: 'https://x/images/plan.png' }), E('img', { alt: '', src: 'data:image/png;base64,dpe' }),
  E('h2', {}, ['Annonces similaires']), E('p', {}, ['DPE']), E('b', { 'data-note': 'x y' }, ['G'], { vu: false })]);

test('la classe énergie dessinée : chaque lettre part avec ce qui la distingue', async () => {
  const { lettres, mentions } = relire((await lancer({ page: { arbre: PAGE_DPE() } })).etat.collable);
  assert.equal(lettres.map(x => x.l).join(''), 'ABCDEFGG', 'ni « RER A », ni ce qu\'un script écrit');
  const d = lettres[3], c = lettres[2];
  assert.deepEqual([d.dit, d.h, d.t, d.rang, d.vue], ['dpe-line__classification dpe-line active', 50, 45, 2, true]);
  assert.deepEqual([c.dit, c.h, c.t], ['dpe-line__classification dpe-line', 29, 24], 'le cadre s\'arrête avant l\'échelle entière');
  assert.match(c.libelle, /Performance énergétique$/);
  assert.match(d.libelle, /Performance énergétique \| \(énergie primaire\)$/, 'les derniers libellés, pas seulement le dernier');
  assert.deepEqual([c.loin, d.loin], [1, 3], 'combien de textes séparent la lettre de son libellé, ou de la précédente');
  // La voisine part aussi, avec son rang : c'est Stonefolio qui l'écarte.
  assert.deepEqual([lettres[7].rang, lettres[7].vue, lettres[7].dit], [3, false, 'data-note=x-y']);
  assert.deepEqual(mentions, [{ m: 'Classe climat B', image: false, rang: 2 }, { m: 'ges_b.svg', image: true, rang: 2 }], 'le nom du fichier seulement, jamais l\'adresse ; ni « images », ni une image en ligne');
});

test('ce que les données de la page disent de l\'énergie et de l\'étage, avec leur annonce', async () => {
  const donnees = [{ textContent: '{ illisible dpe' }, { textContent: JSON.stringify({ ad: { list_id: 1000000002, subject: 'Maison', price: [248640], attributes: [{ key: 'energy_rate', value: 'd', key_label: 'Classe énergie' }, { key: 'square', value: '124' }, { key: 'floor_number', value: '2' }] },
    images: { pages: 3 }, proches: [{ list_id: 2000000001, energyClass: 'G' }] }) }];
  const scripts = [{ textContent: 'window.__X = {"dpeClasse":"E","images":12,\\"energyValue\\":\\"436\\",ges:1}' }, { type: 'text/template', textContent: '"dpe":"A"' }];
  const p = relire((await lancer({ page: { ...PAGE, donnees, scripts } })).etat.collable);
  const cle = x => JSON.stringify([x.ids, x.c, x.libre]);
  assert.deepEqual(p.donnees.map(cle).sort(), [
    { ids: ['1000000002'], c: { key: 'energy_rate', value: 'd', key_label: 'Classe énergie' }, libre: false },
    { ids: ['1000000002'], c: { key: 'floor_number', value: '2' }, libre: false },
    { ids: ['2000000001'], c: { energyClass: 'G' }, libre: false },
    { ids: [], c: { dpeClasse: 'E' }, libre: true }, { ids: [], c: { energyValue: '436' }, libre: true }].map(cle).sort(), 'ni le prix, ni les images, ni un gabarit');
  // Démesurées, elles restent bornées.
  const enorme = JSON.stringify(Array.from({ length: 3000 }, (_, i) => ({ id: 100000 + i, dpe: 'x'.repeat(70) })));
  const q = relire((await lancer({ page: { ...PAGE, donnees: [{ textContent: enorme }] } })).etat.collable);
  assert.ok(q.donnees.length <= 60 && JSON.stringify(q.donnees).length < 16000, `${q.donnees.length} objets`);
});

test('une page qui refuse une lecture n\'empêche pas les autres', async () => {
  const arbre = PAGE_DPE();
  arbre.enfants[0].compareDocumentPosition = () => { throw new Error('interdit'); };
  const p = relire((await lancer({ page: { ...PAGE, arbre } })).etat.collable);
  assert.deepEqual([p.lettres, p.mentions], [[], []]);
  assert.equal(p.texte, ANNONCE, 'l\'annonce part quand même');
});

test('sans `main`, le texte est celui de la page, jamais celui du premier article', async () => {
  const { etat } = await lancer({ page: { main: null, article: 'Annonce voisine 415 000 €', corps: 'Le bien, 312 000 €' } });
  assert.equal(relire(etat.collable).texte, 'Le bien, 312 000 €');
});

test('les tailles sont bornées, comme la lecture côté Stonefolio', async () => {
  const { etat } = await lancer({ page: { main: 'x'.repeat(30000), selection: 'y'.repeat(30000), titre: 'z'.repeat(9000) } });
  const p = relire(etat.collable);
  assert.deepEqual([p.texte.length, p.selection.length, p.titre.length], [20000, 20000, 500]);
});

test('l\'annonce n\'est remise qu\'à Stonefolio, dans l\'onglet ouvert ici, une seule fois', async () => {
  const { etat } = await lancer({ page: PAGE });
  const SF = 'https://thomasguenon123-cloud.github.io';
  assert.equal(etat.ecoutes.length, 1, 'témoin : le favori attend la demande');
  const dire = (source, origin, data) => etat.ecoutes.slice().forEach(f => f({ source, origin, data }));
  dire(etat.onglet, 'https://pirate.example', { sf: 'pret' });
  dire({ postMessage() { throw new Error('mauvais onglet'); } }, SF, { sf: 'pret' });
  dire(etat.onglet, SF, { sf: 'autre' });
  dire(etat.onglet, SF, null);
  assert.equal(etat.remis.length, 0, 'une autre origine, un autre onglet ou un autre message n\'obtiennent rien');
  dire(etat.onglet, SF, { sf: 'pret' });
  dire(etat.onglet, SF, { sf: 'pret' });
  assert.equal(etat.remis.length, 1, 'une seule remise');
  assert.equal(etat.remis[0][1], SF, 'à l\'origine exacte, jamais « * »');
  assert.equal(etat.ecoutes.length, 0, 'aucun écouteur ne reste');
  // Le presse-papier porte la même chose que la remise directe : un portail
  // coupe le lien, et le Raccourci iOS (tranche B) n'aura que lui.
  assert.deepEqual(relire(etat.collable), JSON.parse(JSON.stringify(etat.remis[0][0])));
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
   bouton « Importer une annonce dans Stonefolio » de la page d'aide avait été CLIQUÉ. Sans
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
  const el = {};
  charger().renderPortails(el);
  assert.match(el.innerHTML, /<a [^>]*href="envoyer\.html"/, 'le favori a sa carte sur la page Portails');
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
