/* LE BANC D'ESSAI ET LE WORKFLOW « VÉRIFICATION » (THO-167).

   Le banc rend les écrans dans un vrai navigateur ; il ne sert à rien s'il
   oublie un écran, ou si personne ne le lance. Ces gardes retiennent :
     · chaque page que navigate() sait ouvrir figure au banc ;
     · les fausses annonces gardent leurs pièges : sans eux, l'essai d'import
       passerait sur un lecteur qui prend le prix du voisin ;
     · le workflow tourne sur les branches et les PR, en lecture seule, avec
       des actions épinglées et Playwright à une version exacte.
   Le banc lui-même se valide par mutation (une erreur, un débordement, un
   texte non échappé plantés dans app.js le font tomber) : fait le 23/12/2026. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RACINE = path.join(__dirname, '..');
const lire = f => fs.readFileSync(path.join(RACINE, f), 'utf8');
const sansCommentaires = s => s.split('\n').filter(l => !/^\s*#/.test(l)).join('\n');
const FLUX = sansCommentaires(lire('.github/workflows/verification.yml'));

test('chaque page de l\'application passe au banc', () => {
  const app = lire('app.js'), banc = lire('banc/banc.mjs');
  const pages = new Set([...app.matchAll(/(?:else )?if\(page==='([a-z-]+)'\)/g)].map(m => m[1]));
  assert.ok(pages.size >= 12, `témoin : ${pages.size} pages relevées dans navigate()`);
  // Ces pages s'ouvrent par une fonction, avec l'objet à montrer ; la dernière est un alias.
  const PAR = { 'bien-detail': 'sfOuvrirFiche(', simulation: 'sfsOuvrir(', 'compte-rendu': 'sfcOuvrir(', 'admin-users': "navigate('admin')" };
  const oubliees = [...pages].filter(p => !banc.includes(PAR[p] || `navigate('${p}')`));
  assert.deepEqual(oubliees, [], 'aucun navigateur ne rend ces pages avant la production : ' + oubliees.join(', '));
});

test('le débordement se mesure sur la largeur de l\'appareil', () => {
  // En émulation iPhone, innerWidth grandit avec ce qui dépasse : 0 px d'écart, toujours.
  const code = lire('banc/banc.mjs').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(code, /scrollWidth - largeur/);
  assert.doesNotMatch(code, /innerWidth/);
});

test('les fausses annonces gardent leurs pièges', async () => {
  const { CAS } = await import('../banc/annonces.mjs');
  const cas = Object.values(CAS);
  assert.ok(cas.length >= 7, `témoin : ${cas.length} cas`);
  for (const [nom, c] of Object.entries(CAS)) {
    assert.ok(Object.keys(c.attendu).length >= 4, `${nom} : dire ce que la fiche doit recevoir`);
    assert.ok(c.interdits.length >= 3, `${nom} : dire ce qui ne doit jamais y entrer`);
    // Un interdit absent de la page ne prouve rien.
    assert.ok(c.interdits.some(i => c.html.includes(i)), `${nom} : aucun interdit ne figure dans la page`);
  }
  const { html } = CAS['deux-blocs'];
  assert.equal((html.match(/application\/ld\+json/g) || []).length, 2, 'la vraie page a deux blocs de données');
  assert.ok(html.indexOf('Annonces similaires') < html.indexOf('312 000 €</p>'), '« Annonces similaires » figure aussi au menu, avant le prix');
  assert.ok(cas.some(c => c.photos === 'refusees') && cas.some(c => c.photos === 'lisibles'), 'photos lisibles et refusées');
  assert.ok(cas.some(c => c.entetes?.['cross-origin-opener-policy']), 'un portail qui coupe le lien entre fenêtres');
  assert.ok(cas.some(c => c.html.includes('onerror')), 'une annonce qui tente une injection');
  assert.match(lire('banc/favori.mjs'), /headless: false/, 'sans fenêtre, un refus du presse-papier ne se voit pas');
});

test('les titres d\'étape restent du YAML (THO-201)', () => {
  // « name: Un loyer oublié : il suit » n'en est plus : GitHub refuse alors TOUT le fichier, et rien ne tourne (29/12/2026).
  const titres = fs.readdirSync(path.join(RACINE, '.github/workflows')).flatMap(f => lire('.github/workflows/' + f).split('\n')
    .map((l, i) => ({ ou: `${f}:${i + 1}`, titre: /^\s*(?:- )?name:\s+(.*?)\s*$/.exec(l)?.[1] })).filter(x => x.titre));
  assert.ok(titres.length >= 20, `témoin : ${titres.length} titres relevés`);
  assert.deepEqual(titres.filter(x => !/^['"]/.test(x.titre) && /:(\s|$)|\s#/.test(x.titre)).map(x => x.ou), [], 'mettre ce titre entre guillemets, ou retirer le deux-points');
});

test('le workflow « Vérification » tourne sur les branches et les PR, en lecture seule', () => {
  assert.match(FLUX, /\non:\s*\n\s+push:\s*\n\s+branches-ignore: \[main\]\s*\n\s+pull_request:/, 'chaque branche et chaque PR');
  assert.doesNotMatch(FLUX, /pull_request_target/, 'le code d\'une PR ne doit jamais tourner avec les droits du dépôt');
  assert.deepEqual([...FLUX.matchAll(/^\s*([a-z-]+): (?:read|write)\s*$/gm)].map(m => m[0].trim()), ['contents: read'], 'lecture seule');
  assert.doesNotMatch(FLUX, /secrets\./);
  assert.doesNotMatch(FLUX, /continue-on-error|\|\| true/, 'un échec doit rester un échec');
  for (const commande of ['node scripts/verifier.mjs --base=origin/main', 'node banc/banc.mjs', 'node banc/banc.mjs --piege', 'node banc/favori.mjs', 'node banc/photos.mjs', 'node banc/pret.mjs', 'node banc/dates-locataire.mjs', 'node banc/dpe.mjs']) {
    assert.match(FLUX, new RegExp(`run: ${commande.replace(/[.]/g, '\\.')}$`, 'm'), `absent : ${commande}`);
  }
  assert.match(FLUX, /playwright@\d+\.\d+\.\d+\b/, 'Playwright à une version exacte');
  // Un banc que personne ne lance ne prouve rien : chacun, et pas seulement ceux qu'on a pensé à nommer ici.
  const bancs = fs.readdirSync(path.join(RACINE, 'banc')).filter(f => /\.mjs$/.test(f) && lire('banc/' + f).startsWith('#!'));
  assert.ok(bancs.length >= 9, `témoin : ${bancs.length} bancs`);
  for (const f of bancs) assert.match(FLUX, new RegExp(`run: node banc/${f.replace('.', '\\.')}$`, 'm'), `jamais lancé : ${f}`);
});

test('ses actions sont celles de « Publication », épinglées par empreinte', () => {
  const usages = f => f.split('\n').filter(l => /\buses:/.test(l)).map(l => l.replace(/^[\s-]*uses:\s*/, '').trim());
  const ici = usages(FLUX), publication = usages(lire('.github/workflows/publication.yml'));
  assert.ok(ici.length >= 4, `témoin : ${ici.length} actions`);
  for (const u of ici) {
    assert.match(u, /@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, `étiquette flottante : ${u}`);
    assert.ok(publication.includes(u), `${u} diffère de « Publication » : monter les deux ensemble`);
  }
  assert.equal((FLUX.match(/persist-credentials: false/g) || []).length, (FLUX.match(/actions\/checkout@/g) || []).length);
});
