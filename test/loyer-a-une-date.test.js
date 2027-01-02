/* LE LOYER DU BAIL À UNE DATE (THO-12, v=121) — `sfLoyerBail`.

   Un bail révisé a plusieurs loyers dans le temps. Un mois se calcule au loyer
   en vigueur CE mois-là, qu'il s'agisse d'un impayé, d'une ligne à créer, de
   l'agenda ou d'un congé. Sans révision, rien ne change : premier test.

   Validées PAR MUTATION le 24/12/2026. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { charger, injecter, lire } = require('./charger-app.js');
const { poser, IMMEUBLE, LOCATAIRE } = require('./donnees.js');

const app = charger({ maintenant: new Date('2026-08-13T12:00:00') });

// 800 € jusqu'en juin 2026, 815 € de juillet à septembre, 830 € ensuite.
// Rangées à l'envers : l'ordre de la base ne décide de rien.
const REVISIONS = [
  { premier_mois: '2026-10', loyer_avant: 815, loyer_apres: 830 },
  { premier_mois: '2026-07', loyer_avant: 800, loyer_apres: 815 },
];
const REVISE = { ...LOCATAIRE, revisions: REVISIONS };

test('sans révision, le loyer du bail vaut pour tous les mois', () => {
  for (const revisions of [undefined, null, []]) {
    const loc = { ...LOCATAIRE, revisions };
    assert.equal(app.sfLoyerBail(loc, 1, 2025), 830);
    assert.equal(app.sfLoyerBail(loc, 12, 2027), 830);
    assert.equal(app.sfLoyerBail(loc), 830);
  }
  assert.equal(app.sfLoyerBail({ loyer_bail_hc: '812.57' }, 1, 2026), 812.57, 'les centimes restent');
  assert.equal(app.sfLoyerBail(null, 1, 2026), 0);
  assert.equal(app.sfLoyerBail({}, 1, 2026), 0);
});

test('chaque mois prend le loyer en vigueur ce mois-là', () => {
  const l = (m, a) => app.sfLoyerBail(REVISE, m, a);
  assert.equal(l(12, 2025), 800, 'l’année d’avant');
  assert.equal(l(6, 2026), 800, 'la veille de la première révision');
  assert.equal(l(7, 2026), 815, 'le premier mois appliqué porte déjà le nouveau loyer');
  assert.equal(l(9, 2026), 815, 'septembre passe avant octobre : 09 et 10 se comparent sur deux chiffres');
  assert.equal(l(10, 2026), 830);
  assert.equal(l(1, 2027), 830);
  assert.equal(REVISIONS[0].premier_mois, '2026-10', 'l’historique n’est pas réordonné sur place');
});

test('sans mois demandé, c’est le loyer d’aujourd’hui — pas celui d’une révision à venir', () => {
  assert.equal(app.sfLoyerBail(REVISE), 815);
});

test('une révision illisible ne décide d’aucun montant', () => {
  const mauvaises = [null, {}, 'x', { premier_mois: '2026-13', loyer_avant: 1 }, { premier_mois: '2027-1', loyer_avant: 1 },
    { premier_mois: '2027-01' }, { premier_mois: '2027-01', loyer_avant: 0 }, { premier_mois: '2027-01', loyer_avant: 'abc' }];
  assert.equal(app.sfLoyerBail({ ...LOCATAIRE, revisions: mauvaises }, 1, 2026), 830);
  assert.equal(app.sfLoyerBail({ ...LOCATAIRE, revisions: { premier_mois: '2027-01', loyer_avant: 1 } }, 1, 2026), 830);
  assert.equal(app.sfLoyerBail({ ...LOCATAIRE, revisions: [...mauvaises, ...REVISIONS] }, 6, 2026), 800, 'témoin : les bonnes comptent toujours');
});

test('le prorata part du loyer du mois : l’entrée se calcule à l’ancien loyer', () => {
  // Entré le 11 juin 2025 : 20 jours sur 30.
  assert.equal(app.sfProrataBail(REVISE, 6, 2025).loyer, Math.round(800 * 20 / 30));
  assert.equal(app.sfProrataBail(REVISE, 6, 2025).charges, Math.round(490 * 20 / 30), 'les charges ne se révisent pas');
});

test('les impayés sans ligne réclament le loyer de leur mois', () => {
  // Une ligne payée en janvier : le bien est dans l'exercice, les autres mois manquent.
  const janvier = { id: 'y1', bien_id: IMMEUBLE.id, locataire_id: LOCATAIRE.id, annee: 2026, mois: 1, loyer_du: 800, montant_encaisse: 800, statut: 'Payé' };
  poser(injecter, app, { allLoyers: [janvier], allLocataires: [{ ...REVISE }] });
  const reste = Object.fromEntries(Array.from(app.mfLoyersNonSoldes(2026), x => [x.mois, x.reste]));
  // Charges comprises (v=142).
  assert.equal(reste[6], 800 + 490);
  assert.equal(reste[7], 815 + 490);
});

test('la génération des loyers et la cellule « à générer » suivent la même règle', () => {
  const lignes = Array.from(app.sfLignesAGenerer(REVISE, 2026, 1, 'En attente'), l => l.loyer_du);
  assert.deepEqual(lignes, [800, 800, 800, 800, 800, 800, 815, 815, 815, 830, 830, 830]);
  poser(injecter, app, { allLoyers: [], allLocataires: [{ ...REVISE }] });
  const cellule = m => app.mfSuiviCelluleLoyer({ ...IMMEUBLE }, m, 2026);
  assert.match(cellule(6), />800</);
  assert.match(cellule(7), />815</);
  assert.match(cellule(11), />830</);
});

test('l’agenda annonce chaque loyer à son montant', () => {
  poser(injecter, app, { allLoyers: [], allLocataires: [{ ...REVISE }], sfEcheancesLues: true, allEcheances: [] });
  const parMois = Object.fromEntries(Array.from(app.sfAgenda60j()).filter(a => a.mois).map(a => [a.mois, a.montant]));
  // Le virement attendu, charges comprises (v=142).
  assert.equal(parMois[9], 815 + 490);
  assert.equal(parMois[10], 830 + 490);
});

test('le congé calcule le mois de sortie au loyer de ce mois-là', () => {
  const plan = (dateSortie, mois, plus) => {
    injecter(app, { sfConge: { dateSortie, lignes: [{ id: 'x', annee: 2026, mois, loyer_du: mois === 9 ? 815 : 830, charges_dues: 490, statut: 'En attente', ...plus }] } });
    return app.sfCongePlan(REVISE);
  };
  assert.equal(plan('2026-09-15', 9).prorata.nouveau, Math.round(815 * 15 / 30));
  assert.equal(plan('2026-10-15', 10).prorata.nouveau, Math.round(830 * 15 / 31));
  // Une part sans aucun mois entier à côté : le loyer du bail, ce mois-là. À un autre montant que le bail : une part du sien (v=147).
  assert.equal(plan('2026-09-20', 9, { loyer_du: 408, charges_dues: 245, notes: 'Prorata loi 1989 : 15/30 jours' }).prorata.nouveau, Math.round(815 * 20 / 30));
  assert.equal(plan('2026-09-15', 9, { loyer_du: 700 }).prorata.nouveau, 350);
  assert.equal(plan(null, 9).prorata, null, 'sans date, rien ne se calcule');
  injecter(app, { sfConge: null });
});

test('un mois sans occupation ne crée aucune ligne', async () => {
  poser(injecter, app, { allLoyers: [], allLocataires: [{ ...LOCATAIRE }] });
  const vus = [];
  const avant = app.showNotif;
  app.showNotif = t => vus.push(t);
  await app.sfPointerLoyer(IMMEUBLE.id, 5, 2025);
  app.showNotif = avant;
  assert.deepEqual(vus, ['Aucun bail actif sur ce mois']);
  assert.equal(lire(app, 'allLoyers').length, 0);
});

test('GARDE — `loyer_bail_hc` ne se lit que dans `sfLoyerBail`, et au formulaire qui le saisit', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8')
    // Un « /* » de code (« image/* ») n'ouvre pas un commentaire : seul un début de ligne compte.
    .replace(/^[ \t]*\/\*[\s\S]*?\*\//gm, c => c.replace(/[^\n]/g, ' '))
    .replace(/^\s*\/\/.*$/gm, '');
  const lignes = src.split('\n').filter(l => l.includes('loyer_bail_hc')).map(l => l.trim());
  const permises = [
    /^return parseFloat\(suivante \? suivante\.loyer_avant : loc\?\.loyer_bail_hc\)/,   // la règle
    /^const p = sfProrataBail\(\{ loyer_bail_hc: e\?\.loyer \|\| loyerHc,/, /^const sfPartDe = \(bail, l, entier\) => sfProrataBail\(\{ \.\.\.bail, revisions: \[\], loyer_bail_hc: entier\.loyer,/,                              // le congé, loyer déjà daté
    /id="loc-loyer"/, /^loyer_bail_hc:  num\('loc-loyer'\)/, /\['loyer_bail_hc', 'loc-loyer', 'Loyer'\]/,
    /^function sfLoyerConvenu\(loc\) \{ return parseFloat\(loc\?\.loyer_bail_hc\) \|\| 0; \}$/,   // le dernier convenu, pour l'écrire
    /^return \{ \.\.\.loc, loyer_bail_hc: loyer, revisions:/, /^return r \? \{ \.\.\.loc, loyer_bail_hc: parseFloat\(r\.loyer_avant\) \|\| sfLoyerConvenu\(loc\), revisions:/,
    /^\.update\(\{ loyer_bail_hc: sfLoyerConvenu\(apres\), revisions: apres\.revisions \}\)/,
  ];
  for (const p of permises) assert.ok(lignes.some(l => p.test(l)), `témoin absent : ${p}`);
  assert.deepEqual(lignes.filter(l => !permises.some(p => p.test(l))), [],
    'une lecture directe du loyer ignore les révisions : passer par sfLoyerBail(loc, mois, annee)');
  // Le dernier loyer convenu peut ne valoir que le mois prochain : seule la fenêtre de révision s'en sert.
  const debut = src.indexOf('let sfRev = null;'), fin = src.indexOf('function sfDepotColonnesPretes');
  assert.ok(debut > 0 && fin > debut, 'témoin : la fenêtre de révision');
  // La fiche aussi le compare, avant et après, pour que les loyers inscrits la suivent (THO-199, v=145).
  const fiche = src.indexOf('async function sfFicheSuivre('), apres = src.indexOf('async function sfAccorderLoyers(');
  assert.ok(fin < fiche && fiche < apres, 'témoin : la reprise de la fiche est là');
  const ailleurs = (src.slice(0, debut) + src.slice(fin, fiche) + src.slice(apres)).split('\n').filter(l => l.includes('sfLoyerConvenu('));
  assert.equal(ailleurs.length, 1, 'hors de cette fenêtre et de la fiche, seule sa définition : ' + ailleurs.join(' | '));
});
