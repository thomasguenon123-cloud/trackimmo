/* LA PAGE « PORTAILS IMMOBILIERS » (THO-173, v=116) — demande de Thomas du
   24/12/2026 : les logos des plateformes dans leur carte, le favori nommé
   « Importer une annonce dans Stonefolio », et sa carte au format des autres.

   CE QUE GARDENT CES TESTS.
   · Un logo est servi par le site : jamais une image demandée à un tiers, qui
     recevrait l'adresse de chaque visiteur (Google, retiré en v=103).
   · Un logo annoncé existe, est une vraie image assez grande, dit d'où il vient,
     et part avec la publication.
   · Le favori porte un seul nom : le navigateur le lit dans le texte du bouton.
   Chacun a été validé par mutation le 24/12/2026. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { charger, lire } = require('./charger-app');

const RACINE = path.resolve(__dirname, '..');
const fichier = f => fs.readFileSync(path.join(RACINE, f), 'utf8');
const NOM = 'Importer une annonce dans Stonefolio';
const LECTEUR = 'envoyer-a-stonefolio.js';

const rendre = () => { const el = {}; charger().renderPortails(el); return el.innerHTML; };
const cartes = html => [...html.matchAll(/<a class="portail-card"[\s\S]*?<\/a>/g)].map(m => m[0]);
const nomDe = carte => /portail-name">([^<]*)</.exec(carte)[1].replace(/&#39;|&#x27;/g, "'");

test('chaque carte porte une image du site, jamais demandée à un tiers', () => {
  const toutes = cartes(rendre());
  assert.ok(toutes.length >= 10, `les cartes se dessinent (${toutes.length})`);
  for (const c of toutes) {
    const src = /<img class="portail-logo[^"]*" src="([^"]+)"/.exec(c)?.[1];
    assert.ok(src, `${nomDe(c)} : un logo, pas des initiales`);
    assert.ok(!/^(?:[a-z]+:)?\/\//i.test(src), `${nomDe(c)} : servi par le site (${src})`);
    // Le nom est écrit à côté : lu deux fois, il encombrerait un lecteur d'écran.
    assert.match(c, /<img [^>]*alt=""/);
  }
});

test('chaque logo existe, est assez grand, dit sa provenance et part avec la publication', () => {
  const provenance = fichier('logos/LISEZMOI.md');
  const logos = Array.from(lire(charger(), 'SF_PORTAILS')).flatMap(g => Array.from(g.items)).map(p => p.logo).filter(l => l !== 'favicon.svg');
  assert.ok(logos.length >= 9, `les logos sont déclarés (${logos.length})`);
  assert.equal(new Set(logos).size, logos.length, 'une plateforme, un logo');
  for (const l of logos) {
    const octets = fs.readFileSync(path.join(RACINE, l));
    assert.equal(octets.subarray(1, 4).toString('latin1'), 'PNG', `${l} est une image PNG`);
    const [largeur, hauteur] = [octets.readUInt32BE(16), octets.readUInt32BE(20)];
    // Affiché sur 44 px : 88 au moins, pour rester net sur un écran à haute densité.
    assert.ok(largeur >= 88 && hauteur >= 88, `${l} : ${largeur} × ${hauteur}`);
    assert.equal(largeur, hauteur, `${l} est carré`);
    assert.ok(octets.length < 40000, `${l} reste léger (${octets.length} octets)`);
    assert.ok(provenance.includes(path.basename(l)), `${l} : provenance dite dans logos/LISEZMOI.md`);
  }
  const dossiers = /const DOSSIERS = (\[[^\]]*\])/.exec(fichier('scripts/construire.mjs'))[1];
  assert.ok(JSON.parse(dossiers.replace(/'/g, '"')).includes('logos'), 'logos/ part avec la publication');
});

test('sans logo, la carte garde les initiales de la plateforme', () => {
  const c = charger().sfPortailCarte({ name: "Bien'ici", url: 'https://www.bienici.com', desc: '', tag: 'aggr' });
  assert.match(c, /portail-logo--initiales" aria-hidden="true">Bi</);
  assert.doesNotMatch(c, /<img/);
});

test('la carte du favori est une carte de la grille, à la suite des portails', () => {
  const html = rendre();
  const premiere = html.indexOf('class="portails-grid"');
  assert.ok(premiere > 0, 'témoin : une grille existe');
  assert.ok(!html.slice(0, premiere).includes('portail-card'), 'aucune carte hors de la grille, sur toute la largeur');
  const section = html.slice(premiere, html.indexOf('</section>', premiere));
  const noms = cartes(section).map(nomDe);
  assert.equal(noms.at(-1), NOM);
  assert.ok(noms.length > 1, 'elle partage sa rangée avec les portails');
  const favori = cartes(section).at(-1);
  assert.match(favori, /href="envoyer\.html"/);
  assert.match(favori, /src="favicon\.svg"/);
});

test('le favori porte un seul nom, sur la page, dans l\'aide et dans ses messages', () => {
  const aide = fichier('envoyer.html');
  assert.equal(/<title>([^<]*) — /.exec(aide)[1], NOM);
  assert.equal(/<h1>([^<]*)<\/h1>/.exec(aide)[1], NOM);
  // Le navigateur nomme le favori d'après ce texte : le nom exact, sans flèche ni espace.
  assert.equal(/<a class="favori"[^>]*>([^<]*)<\/a>/.exec(aide)[1], NOM);
  assert.ok(aide.includes(`cliquez le favori <strong>${NOM}</strong>`));
  assert.equal(fichier(LECTEUR).split(`relancez « ${NOM} »`).length - 1, 2, 'les deux messages du favori');
  for (const f of ['app.js', 'index.html', 'envoyer.html', LECTEUR]) {
    assert.ok(!fichier(f).includes('Envoyer à Stonefolio'), `l'ancien nom a disparu de ${f}`);
  }
});

test('le nouveau nom ne change pas où mène un favori déjà installé', () => {
  assert.match(fichier(LECTEUR), /var CIBLE = '[^']*\/#envoyer-annonce';/);
});

test('un champ du formulaire montre son libellé, jamais son nom interne', () => {
  const ctx = charger();
  const champs = Array.from(lire(ctx, 'SFN_SECTIONS')).flatMap(s => Array.from(s.champs || []));
  assert.ok(champs.length > 15, `témoin : les champs sont lus (${champs.length})`);
  for (const c of champs) {
    const lab = /<label[^>]*>([^<]*)/.exec(ctx.sfnChamp(c, null))?.[1].trim();
    assert.ok(lab && lab !== c.k, `${c.k} : « ${lab} »`);
  }
  assert.match(ctx.sfnChamp(champs.find(c => c.k === 'detention'), null), />Détention</);
});

test('un bouton de retour porte le nom de la page où il mène', () => {
  const ctx = charger();
  const noms = lire(ctx, 'PAGE_LABELS');
  assert.equal(noms.accueil, /id="nav-accueil"[^>]*>([^<]+)</.exec(fichier('index.html'))[1]);
  assert.ok(rendre().includes(`class="page-title">${noms.portails}<`));
});
