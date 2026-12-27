/* LES GESTES SUR LES LOYERS (THO-199, v=144).
   Qui doit quoi : ni un candidat, ni un mois jamais suivi. L'année s'inscrit seule. Pointer est un geste, l'annuler
   rend ce qui était là. Un bail à 700 € et 150 € de charges, dû le 5. Validé par mutation. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter, lire } = require('./charger-app.js');

const BIEN = { id: 'b', titre: 'T2 Lyon', ville: 'Lyon', statut: 'Acheté', mode_detention: 'propre', mensualite_credit: 500 };
const LOC = { id: 'l', nom: 'Durand', prenom: 'Camille', bien_id: 'b', statut: 'Actif', date_entree: '2024-01-01', date_sortie: null,
  loyer_bail_hc: 700, charges_bail: 150, jour_paiement: 5 };
const RIEN = { statut: 'En attente', montant_encaisse: null, charges_encaissees: null, date_encaissement: null };
const ligne = (mois, annee = 2026, plus = {}) => ({ id: `${annee}-${mois}`, bien_id: 'b', locataire_id: 'l', mois, annee, loyer_du: 700, charges_dues: 150,
  statut: 'Payé', montant_encaisse: 700, charges_encaissees: 150, date_encaissement: null, ...plus });
const an = (annee, plus) => Array.from({ length: 12 }, (_, i) => ligne(i + 1, annee, plus));

function app(lignes, { jour = '2026-12-27', loc = {}, bien = {}, ...plus } = {}) {
  const ctx = charger({ maintenant: new Date(`${jour}T12:00:00`) });
  injecter(ctx, { allBiens: [{ ...BIEN, ...bien }], allLocataires: loc ? [{ ...LOC, ...loc }] : [], allLoyers: lignes, allCharges: [], allSCI: [], allBilans: [], allEcheances: [],
    sfEcheancesLues: true, currentUser: { id: 'u' }, userPrefs: {}, mfExercice: 2026, ...plus });
  return ctx;
}
const dus = ctx => Array.from(ctx.sfLoyersDus(), x => `${x.mois}/${x.annee}`);
const net = s => String(s).replace(/<[^>]+>/g, ' ').replace(/[\u00A0\u202F]/g, ' ').replace(/\s+/g, ' ').trim();

test('pointer un seul mois d’une année jamais suivie ne réclame pas les autres', () => {
  assert.deepEqual(dus(app(an(2026))), [], 'témoin : 2025 n’a jamais été suivie');
  assert.deepEqual(dus(app([ligne(3, 2025), ...an(2026)])), []);
  // Un trou de l'année en cours se dit toujours, et une année qui s'est arrêtée net aussi.
  assert.deepEqual(dus(app(an(2026).filter(l => l.mois !== 6))), ['6/2026']);
  assert.deepEqual(dus(app(an(2026).filter(l => l.mois < 11), { jour: '2027-01-03' })), ['11/2026', '12/2026']);
  // Commencer à suivre en juin ne fait pas réclamer janvier.
  assert.deepEqual(dus(app(an(2026).filter(l => l.mois >= 6))), []);
});

test('une ligne d’un autre logement ne dit rien de celui-ci', () => {
  const ailleurs = an(2026).slice(0, 10).map(l => ({ ...l, bien_id: 'autre' }));
  assert.deepEqual(dus(app(ailleurs)), ['12/2026'], 'le mois en cours seulement');
});

test('un candidat ne doit rien, même avec une date d’entrée passée', () => {
  const loc = { date_entree: '2026-12-01' };
  assert.deepEqual(dus(app([], { loc })), ['12/2026'], 'témoin : actif, il doit décembre');
  assert.deepEqual(dus(app([], { loc: { ...loc, statut: 'Candidat' } })), []);
  assert.deepEqual(dus(app([ligne(12, 2026, RIEN)], { loc: { ...loc, statut: 'Candidat' } })), [], 'même si une ligne est restée');
  // Le prochain, déjà candidat, ne prend pas la place de celui qui habite là.
  const ctx = app(an(2026));
  injecter(ctx, { allLocataires: [{ ...LOC, ...loc, id: 'c', statut: 'Candidat' }, LOC] });
  assert.equal(ctx.mfLocataireForBienMonth('b', 12, 2026).id, 'l');
});

test('parti sans date de sortie : plus aucun mois sans ligne ne lui est réclamé', () => {
  const lignes = an(2026).filter(l => l.mois < 11);
  assert.deepEqual(dus(app(lignes)), ['11/2026', '12/2026'], 'témoin');
  assert.deepEqual(dus(app(lignes, { loc: { statut: 'Sorti' } })), []);
  assert.deepEqual(dus(app(lignes, { loc: { statut: 'Sorti', date_sortie: '2026-11-30' } })), ['11/2026'], 'avec sa date, son dernier mois reste dû');
});

test('le turnover compte les baux, pas les lignes de loyer', () => {
  const carte = (lignes, opt) => {
    const ctx = app(lignes, { jour: '2026-03-20', ...opt }), el = { innerHTML: '' };
    ctx.renderAccueil(el);
    return /(\d+) mois loués sur (\d+)/.exec(net(el.innerHTML))?.slice(1).join('/');
  };
  assert.equal(carte(an(2026)), '12/12', 'loué depuis 2024, suivi depuis janvier');
  assert.equal(carte([], { loc: { date_entree: '2026-01-10' } }), '3/12');
  assert.equal(carte([], { loc: null }), '0/12');
  // Un locataire supprimé laisse ses loyers, sans nom : reçus, ils disent que le bien était loué.
  assert.equal(carte([ligne(1, 2026, { locataire_id: null }), ligne(2, 2026, { locataire_id: null, ...RIEN })], { loc: null }), '1/12');
});

test('un mois jamais suivi n’est pas peint en rouge dans la grille', () => {
  const ctx = app(an(2026)), bien = lire(ctx, 'allBiens')[0], rouge = /mfx-cell--ko/;
  assert.doesNotMatch(ctx.mfSuiviCelluleLoyer(bien, 6, 2025), rouge);
  const trou = app(an(2026).filter(l => l.mois !== 6));
  assert.match(trou.mfSuiviCelluleLoyer(bien, 6, 2026), rouge, 'témoin : celui-là est réclamé');
});
