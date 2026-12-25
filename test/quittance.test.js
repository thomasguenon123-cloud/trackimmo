/* LA QUITTANCE DE LOYER, LA RÈGLE (THO-13, v=126).
   Une quittance signée prouve que le loyer est payé : la délivrer à tort coûte de l'argent au
   bailleur, la refuser à tort est puni par la loi. Ces gardes empêchent : une quittance sur un
   paiement partiel ; des charges « non suivies » prises pour reçues, ou pour nulles ; un « Payé »
   cru sur parole ; une date de paiement inventée ; une période qui déborde du bail.
   Validées PAR MUTATION le 25/12/2026. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { charger, lire } = require('./charger-app.js');

const app = charger({ maintenant: new Date('2026-12-25T12:00:00') });
const json = x => JSON.parse(JSON.stringify(x));
const LOC = { id: 'l', date_entree: '2025-07-20', date_sortie: null };
const LIGNE = { locataire_id: 'l', mois: 11, annee: 2026, loyer_du: 600, charges_dues: 60, statut: 'Payé',
  montant_encaisse: 600, charges_encaissees: 60, date_encaissement: '2026-11-05' };
const calcul = (ligne = {}, loc = {}, jour) => json(app.sfQuittanceCalcul(ligne && { ...LIGNE, ...ligne }, loc && { ...LOC, ...loc }, jour));
const NOVEMBRE = { debut: '2026-11-01', fin: '2026-11-30' };

test('OFFICIEL — l’article 21 dit toujours ce que la règle applique', () => {
  const loi = fs.readFileSync(path.join(__dirname, '../docs/textes-officiels/loi-1989-extraits.txt'), 'utf8');
  const article = loi.split('===== Article 21 ')[1].split('=====')[1];
  for (const phrase of ['tenu de transmettre gratuitement une quittance au locataire qui en fait la demande',
    'La quittance porte le détail des sommes versées par le locataire en distinguant le loyer et les charges.',
    'Aucuns frais liés à la gestion de l\'avis d\'échéance ou de la quittance ne peuvent être facturés au locataire.',
    'Avec l\'accord exprès du locataire, le bailleur peut procéder à la transmission dématérialisée de la quittance.',
    'Si le locataire effectue un paiement partiel, le bailleur est tenu de délivrer un reçu.']) assert.ok(article.includes(phrase), phrase);
});

test('loyer et charges entièrement reçus : une quittance, qui les distingue', () => {
  assert.deepEqual(calcul(), { type: 'quittance', periode: NOVEMBRE, date: '2026-11-05', loyer: 600, charges: 60, total: 660, reste: 0, surplus: 0 });
  // Les montants de la base arrivent parfois en texte ; un bail sans charges n'en suit pas.
  assert.equal(calcul({ loyer_du: '606.91', montant_encaisse: '606.91' }).total, 666.91);
  assert.deepEqual([calcul({ charges_dues: 0, charges_encaissees: null })].map(q => [q.type, q.charges, q.total]), [['quittance', 0, 600]]);
  // 0,1 + 0,2 : au centime, pas en virgule flottante.
  assert.equal(calcul({ loyer_du: 0.1 + 0.2, montant_encaisse: 0.3, charges_dues: 0, charges_encaissees: null }).type, 'quittance');
});

test('un paiement partiel : un reçu de la somme versée, jamais une quittance', () => {
  assert.deepEqual(calcul({ statut: 'Partiel', montant_encaisse: 400, charges_encaissees: 0 }),
    { type: 'recu', periode: NOVEMBRE, date: '2026-11-05', loyer: 400, charges: 0, total: 400, reste: 260, surplus: 0 });
  assert.equal(calcul({ statut: 'Partiel', charges_encaissees: 59.99 }).type, 'recu', 'un centime manque');
  assert.equal(calcul({ statut: 'Partiel', charges_encaissees: 59.99 }).reste, 0.01);
  assert.equal(calcul({ statut: 'En retard', montant_encaisse: 100, charges_encaissees: 0 }).type, 'recu', 'l’argent reçu compte, quel que soit le libellé');
  assert.equal(calcul({ statut: 'Partiel' }).type, 'quittance', 'tout est là : le libellé ne prive pas de quittance');
});

test('charges non suivies : on le demande, on ne suppose ni zéro ni « tout est rentré »', () => {
  for (const statut of ['Payé', 'Partiel']) assert.deepEqual(calcul({ statut, charges_encaissees: null }), { question: 'charges' });
});

// Supprimer un locataire détache ses loyers (ON DELETE SET NULL) : le suivant n'a pas payé pour lui.
test('un loyer sans nom, sur un mois que ce bail ne couvre pas en entier : à qui est-il ?', () => {
  const sans = { locataire_id: null };
  assert.deepEqual(calcul(sans, { date_entree: '2026-11-15' }), { question: 'locataire' });
  assert.deepEqual(calcul(sans, { date_sortie: '2026-11-29' }), { question: 'locataire' });
  for (const loc of [{}, { date_entree: '2026-11-01' }, { date_sortie: '2026-11-30' }]) assert.equal(calcul(sans, loc).type, 'quittance', 'le mois entier est à lui');
  assert.equal(calcul({}, { date_entree: '2026-11-15' }).type, 'quittance', 'à son nom, il est à lui');
  assert.deepEqual(calcul({ ...sans, statut: 'En attente', montant_encaisse: null, charges_encaissees: null }, { date_entree: '2026-11-15' }), { refus: 'rien_recu' });
});

test('« Payé » ne se croit pas sur parole', () => {
  assert.deepEqual(calcul({ montant_encaisse: 590 }), { question: 'montant' });
  assert.deepEqual(calcul({ montant_encaisse: null }), { question: 'montant' });
  assert.deepEqual(calcul({ montant_encaisse: 0, charges_encaissees: 0 }), { question: 'montant' });
  assert.deepEqual(calcul({ montant_encaisse: -600 }), { question: 'montant' });
  assert.deepEqual(calcul({ loyer_du: null }), { question: 'montant' });
});

test('le compte y est, mal réparti : on demande la répartition ; versé en plus : on le dit, sans l’attribuer', () => {
  assert.deepEqual(calcul({ statut: 'Partiel', montant_encaisse: 660, charges_encaissees: 0 }), { question: 'repartition' });
  const plus = calcul({ statut: 'Partiel', montant_encaisse: 800 });
  assert.deepEqual([plus.type, plus.loyer, plus.charges, plus.total, plus.surplus], ['quittance', 600, 60, 660, 200]);
});

test('une date de paiement ne s’invente pas', () => {
  for (const d of [null, '', '2026-02-30', '0202-11-05', '2026-12-26']) assert.deepEqual(calcul({ date_encaissement: d }), { question: 'date' }, String(d));
  assert.equal(calcul({ date_encaissement: '2026-12-25' }).type, 'quittance', 'reçu aujourd’hui');
});

test('rien à délivrer : rien de reçu, rien de dû, un autre locataire, un mois hors du bail', () => {
  for (const [ligne, refus] of [[{ statut: 'En attente', montant_encaisse: null, charges_encaissees: null, date_encaissement: null }, 'rien_recu'],
    [{ statut: 'Impayé', montant_encaisse: 0, charges_encaissees: 0 }, 'rien_recu'], [{ loyer_du: 0, charges_dues: 0 }, 'rien_du'],
    [{ locataire_id: 'x' }, 'autre_locataire'], [{ mois: 6, annee: 2025 }, 'hors_bail'], [null, 'pas_de_ligne']]) assert.deepEqual(calcul(ligne), { refus });
  assert.deepEqual(calcul({}, null), { refus: 'pas_de_ligne' });
  assert.deepEqual(calcul({}, { date_entree: null }), { refus: 'hors_bail' }, 'sans date d’entrée, la période ne se suppose pas');
});

test('la période suit le bail : mois d’entrée, mois de sortie, février', () => {
  assert.deepEqual(calcul({ mois: 7, annee: 2025 }).periode, { debut: '2025-07-20', fin: '2025-07-31' });
  assert.deepEqual(calcul({}, { date_sortie: '2026-11-12' }).periode, { debut: '2026-11-01', fin: '2026-11-12' });
  assert.deepEqual(calcul({ mois: 2, annee: 2028 }, {}, '2028-03-01').periode, { debut: '2028-02-01', fin: '2028-02-29' });
});

test('chaque refus et chaque question rendus sont déclarés : l’écran devra tous les dire', () => {
  const regle = lire(app, 'SF_QUITTANCE'), source = String(app.sfQuittanceCalcul);
  for (const [mot, liste] of [['refus', regle.refus], ['question', regle.questions]]) {
    const rendus = [...new Set([...source.matchAll(new RegExp(`${mot}: '(\\w+)'`, 'g'))].map(m => m[1]))].sort();
    assert.ok(rendus.length > 3, 'témoin');
    assert.deepEqual(rendus, Array.from(liste).sort());
  }
});

test('la somme en toutes lettres, comme sur le modèle de l’ANIL', () => {
  for (const [v, t] of [[0, 'zéro euro'], [1, 'un euro'], [21, 'vingt et un euros'], [70, 'soixante-dix euros'], [71, 'soixante et onze euros'], [77, 'soixante-dix-sept euros'],
    [80, 'quatre-vingts euros'], [81, 'quatre-vingt-un euros'], [91, 'quatre-vingt-onze euros'], [99, 'quatre-vingt-dix-neuf euros'], [100, 'cent euros'], [200, 'deux cents euros'],
    [201, 'deux cent un euros'], [280, 'deux cent quatre-vingts euros'], [660, 'six cent soixante euros'], [666.91, 'six cent soixante-six euros et quatre-vingt-onze centimes'],
    [1000, 'mille euros'], [1101.01, 'mille cent un euros et un centime'], [2000, 'deux mille euros'], [80000, 'quatre-vingt mille euros'], [200000, 'deux cent mille euros'],
    [999999.99, 'neuf cent quatre-vingt-dix-neuf mille neuf cent quatre-vingt-dix-neuf euros et quatre-vingt-dix-neuf centimes']]) assert.equal(app.sfSommeEnLettres(v), t);
  for (const v of [null, '', 'abc', -5, 1e6, NaN]) assert.equal(app.sfSommeEnLettres(v), '');
});
