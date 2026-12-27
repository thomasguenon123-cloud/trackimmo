/* CE QUI MANQUE, SOUS SON VRAI NOM (THO-198, v=142).
   L'accueil refaisait son propre compte des loyers : un mois payé en partie y était « non pointé » pour son montant
   entier, un « Impayé définitif » aussi, et tout disparaissait le 1er janvier.
   Un bail à 700 € et 150 € de charges, dû le 5. Validé par mutation. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter } = require('./charger-app.js');

const BIEN = { id: 'b', titre: 'T2 Lyon', ville: 'Lyon', statut: 'Acheté', mode_detention: 'propre', mensualite_credit: 500 };
const LOC = { id: 'l', nom: 'Durand', prenom: 'Camille', bien_id: 'b', statut: 'Actif', date_entree: '2026-01-01', date_sortie: null,
  loyer_bail_hc: 700, charges_bail: 150, jour_paiement: 5 };
const RIEN = { montant_encaisse: null, charges_encaissees: null };
const PARTIEL = { statut: 'Partiel', montant_encaisse: 400, charges_encaissees: 0 };
const ligne = (mois, plus = {}, annee = 2026) => ({ id: `${annee}-${mois}`, bien_id: 'b', locataire_id: 'l', mois, annee, loyer_du: 700, charges_dues: 150,
  statut: 'Payé', montant_encaisse: 700, charges_encaissees: 150, ...plus });
// Une année payée, sauf les mois donnés ; décembre 2026 payé d'office.
const annee = (sauf = {}) => Array.from({ length: 12 }, (_, i) => ligne(i + 1, sauf[i + 1]));

function app(lignes, { jour = '2026-12-27', loc = {}, bien = {}, ...plus } = {}) {
  const ctx = charger({ maintenant: new Date(`${jour}T12:00:00`) });
  injecter(ctx, { allBiens: [{ ...BIEN, ...bien }], allLocataires: [{ ...LOC, ...loc }], allLoyers: lignes, allCharges: [], allSCI: [], allBilans: [], allEcheances: [],
    sfEcheancesLues: true, currentUser: { id: 'u' }, userPrefs: {}, mfExercice: 2026, ...plus });
  return ctx;
}
const net = s => String(s).replace(/<[^>]+>/g, '').replace(/[\u00A0\u202F]/g, ' ').trim();
const points = ctx => Array.from(ctx.sfPointsLoyers(), p => [net(p.titre), net(p.enjeu), p.cible]);
const dit = (sauf, opt) => points(app(annee(sauf), opt));

test('chaque mois dit ce qui manque vraiment, sous son vrai nom', () => {
  const v = 'sfAllerPointer(2026)';
  assert.deepEqual(dit({ 11: PARTIEL }), [['1 loyer payé en partie', 'Il manque 450 € pour novembre 2026, charges comprises.', v]]);
  assert.deepEqual(dit({ 11: { statut: 'Partiel', charges_encaissees: 0 } }), [['1 loyer payé en partie', 'Il manque 150 € pour novembre 2026, charges comprises.', v]]);
  assert.deepEqual(dit({ 11: { statut: 'Impayé', ...RIEN } }), [['1 loyer impayé', '850 € non reçus pour novembre 2026, charges comprises.', v]]);
  assert.deepEqual(dit({ 11: { statut: 'En retard', ...RIEN } }), [['1 loyer en retard', 'Il manque 850 € pour novembre 2026, charges comprises.', v]]);
  assert.deepEqual(dit({ 11: { statut: 'En attente', ...RIEN } }), [['1 loyer échu non pointé', '850 € attendus pour novembre 2026, charges comprises.', v]]);
  assert.deepEqual(dit({}), [], 'tout est payé');
});

test('le mois en cours suit la même règle, et l’accueil complet la porte', () => {
  assert.deepEqual(dit({ 12: PARTIEL })[0].slice(0, 2), ['1 loyer payé en partie', 'Il manque 450 € pour décembre 2026, charges comprises.']);
  assert.deepEqual(dit({ 12: { statut: 'En attente', ...RIEN } })[0][0], '1 loyer échu non pointé');
  // Dû le 5 : rien à dire le 5, même avec un acompte.
  for (const l of [PARTIEL, { statut: 'En attente', ...RIEN }]) assert.deepEqual(dit({ 12: l }, { jour: '2026-12-05' }), []);
  const pts = Array.from(app(annee({ 12: PARTIEL })).sfPointsAttention(), p => net(p.titre));
  assert.ok(pts.includes('1 loyer payé en partie'), pts.join(' | '));
});

test('le 1er janvier n’efface aucun loyer dû', () => {
  for (const [l, titre] of [[PARTIEL, '2 loyers payés en partie'], [{ statut: 'Impayé', ...RIEN }, '2 loyers impayés'],
    [{ statut: 'En retard', ...RIEN }, '2 loyers en retard'], [{ statut: 'En attente', ...RIEN }, '2 loyers échus non pointés']]) {
    const avant = dit({ 11: l, 12: l }, { jour: '2026-12-31' }), apres = dit({ 11: l, 12: l }, { jour: '2027-01-03' });
    assert.equal(avant[0][0], titre);
    assert.deepEqual(apres, avant, titre);
    assert.match(apres[0][1], /Le plus ancien : novembre 2026\.$/);
    assert.equal(apres[0][2], 'sfAllerPointer(2026)', 'le bouton ouvre l’exercice du plus ancien');
  }
});

test('un loyer se rappelle trois ans, pas davantage (loi de 1989, art. 7-1)', () => {
  const vieux = [ligne(11, { statut: 'Impayé', ...RIEN }, 2023), ligne(12, {}, 2023)], loc = { date_entree: '2023-11-01', date_sortie: '2023-12-31', statut: 'Sorti' };
  assert.equal(points(app(vieux, { jour: '2026-11-20', loc })).length, 1, 'un locataire parti doit toujours');
  assert.equal(points(app(vieux, { jour: '2026-12-01', loc })).length, 0);
});

test('un mois sans ligne se dit, une année jamais suivie ne se réclame pas', () => {
  // Rien ne crée les lignes de janvier : l'année 2027 est vide, et le loyer du 5 est dû.
  assert.deepEqual(points(app(annee(), { jour: '2027-02-10' })).map(p => p.slice(0, 2)),
    [['2 loyers échus non pointés', '1 700 € attendus, charges comprises. Le plus ancien : janvier 2027.']]);
  // Un bail de 2024 suivi depuis 2026 seulement : 2024 et 2025 ne sont pas des impayés.
  assert.deepEqual(dit({}, { loc: { date_entree: '2024-01-01' } }), []);
});

test('« charges comprises » ne se dit que si elles sont comptées', () => {
  assert.equal(dit({ 11: { ...PARTIEL, charges_encaissees: null } })[0][1], 'Il manque 300 € pour novembre 2026.', 'charges jamais suivies : rien n’est réclamé');
  assert.equal(dit({ 11: { statut: 'Impayé', charges_dues: 0, ...RIEN } })[0][1], '700 € non reçus pour novembre 2026.');
});

test('trois gestes, trois points au plus, et l’impayé définitif reste calme', () => {
  const pts = Array.from(app(annee({ 8: { statut: 'Impayé', ...RIEN }, 9: PARTIEL, 10: { statut: 'En retard', ...RIEN }, 11: { statut: 'En attente', ...RIEN } })).sfPointsLoyers());
  assert.deepEqual(pts.map(p => [p.titre, p.type, p.action, p.cle]), [
    ['2 loyers en retard, dont 1 payé en partie', 'loss', 'Voir', undefined],
    ['1 loyer échu non pointé', '', 'Pointer', 'loyer'],
    ['1 loyer impayé', 'info', 'Voir', undefined]]);
  assert.deepEqual(pts.map(p => p.rang).slice().sort((a, b) => a - b), pts.map(p => p.rang));
});

test('un paiement partiel qui solde le mois ne manque plus nulle part', () => {
  const solde = { statut: 'Partiel', montant_encaisse: 700, charges_encaissees: 150 };
  const ctx = app(annee({ 12: solde }));
  assert.deepEqual(points(ctx), []);
  assert.equal(ctx.sfLoyersAttendus().some(a => a.mois === 12), false, 'l’agenda ne le dit pas en retard');
  assert.equal(ctx.sfLoyerPointe(ligne(12, PARTIEL)), false, 'témoin');
});

test('l’agenda dit le même mot et le même montant, et n’attend plus un impayé', () => {
  const dec = l => app(annee({ 12: l })).sfLoyersAttendus().find(a => a.mois === 12);
  assert.deepEqual([dec(PARTIEL).montant, dec(PARTIEL).mot, dec(PARTIEL).enRetard], [450, 'payé en partie', true]);
  assert.deepEqual([dec({ statut: 'En attente', ...RIEN }).montant, dec({ statut: 'En attente', ...RIEN }).mot], [850, 'non pointé']);
  assert.equal(dec({ statut: 'Impayé', ...RIEN }), undefined);
});

function ecran(ctx, rendre) {
  const contenu = { innerHTML: '' };
  ctx.document.getElementById = id => (id === 'mf-content' || id === 'content' ? contenu : null);
  rendre(contenu);
  return net(contenu.innerHTML).replace(/\s+/g, ' ');
}

test('accueil, Suivi mensuel, Performance et Locataires disent le même total et les mêmes mots', () => {
  const sauf = { 10: { statut: 'Impayé', ...RIEN }, 11: PARTIEL };
  const ctx = app(annee(sauf));
  assert.match(ecran(ctx, el => ctx.renderAccueil(el)), /1 loyer payé en partie.*Il manque 450 €.*1 loyer impayé.*850 € non reçus/);
  assert.match(ecran(ctx, el => ctx.renderMfSuivi(el)), /Loyers échus non soldés · 2 mois, charges comprises ?1 300 €/);
  const perf = ecran(ctx, el => ctx.renderMfPerformance(el));
  assert.match(perf, /Octobre 2026.*Impayé.*−?-?850 €.*Novembre 2026.*Payé en partie.*450 €/);
  assert.match(perf, /13 % du dû/, '1 300 € sur 12 × 850 €');
  const loc = ecran(ctx, el => ctx.renderMfLocataires(el));
  assert.match(loc, /restent à encaisser — 1 300 €.*octobre 2026 \(impayé\), novembre 2026 \(payé en partie\)/);
  assert.match(loc, /1 300 € dus · 2 mois échus/);
  // Janvier : la page Locataires n'oublie pas, et son bouton ouvre 2026.
  const janv = app(annee(sauf), { jour: '2027-01-03', mfExercice: 2027 });
  let html = '';
  const texte = ecran(janv, el => { janv.renderMfLocataires(el); html = el.innerHTML; });
  assert.match(texte, /1 300 € dus · 2 mois échus/);
  assert.match(html, /sfAllerPointer\(2026\)/);
  janv.navigate = () => {};
  janv.sfAllerPointer(2026);
  assert.equal(require('./charger-app.js').lire(janv, 'mfExercice'), 2026);
});

test('un acompte versé avant l’échéance est « à venir », pas échu', () => {
  const ctx = app(annee({ 12: PARTIEL }), { jour: '2026-12-03' });
  assert.equal(ctx.mfLoyersNonSoldes(2026).length, 0);
  assert.match(ecran(ctx, el => ctx.renderMfSuivi(el)), /Loyers à venir · 1 mois, charges comprises ?450 €/);
});
