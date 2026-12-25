/* LES RAPPELS DE LA RÉVISION DU LOYER (THO-12, v=125) : la carte, l'échéancier, l'accueil.
   Jusqu'à la v=124, un bail meublé n'était jamais rappelé, et un bail vide sautait à l'année
   suivante le jour même où la révision s'ouvrait : la hausse se perdait sans un mot. Ces gardes
   empêchent aussi l'inverse, un rappel sur un bail qui ne se révise pas, déjà révisé, ou dont on
   ne sait rien. Validées PAR MUTATION le 25/12/2026. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter } = require('./charger-app.js');

const json = x => JSON.parse(JSON.stringify(x));
const net = h => String(h).replace(/<[^>]+>/g, '').replace(/[\u00A0\u202F]/g, ' ').replace(/\s+/g, ' ').trim();
const BIEN = { id: 'b', titre: 'T2 Lille', statut: 'Acheté', mode_detention: 'propre', code_postal: '59410', type_bien: 'T2', dpe_classe: 'D', dpe_origine: 'dpe', dpe_date: '2023-05-10', dpe_numero: '2359E1234567A' };
const BAIL = { id: 'l', prenom: 'Sacha', nom: 'Exemple', bien_id: 'b', statut: 'Actif', type_bail: 'Vide', clause_revision: true, date_entree: '2025-07-20',
  irl_trimestre: 2, irl_annee: 2025, loyer_bail_hc: 600, charges_bail: 60, jour_paiement: 5, revisions: null };

// L'application un jour donné, avec ses baux. Chaque bail a son bien.
function leJour(jour, ...baux) {
  const app = charger({ maintenant: new Date(jour + 'T12:00:00') });
  const locs = (baux.length ? baux : [[]]).map(([loc, bien], i) => ({ loc: { ...BAIL, id: 'l' + i, bien_id: 'b' + i, ...loc }, bien: { ...BIEN, id: 'b' + i, ...bien } }));
  injecter(app, { allBiens: locs.map(x => x.bien), allLocataires: locs.map(x => x.loc), allLoyers: [], allCharges: [], allEcheances: [], currentUser: { id: 'u' }, userPrefs: {} });
  const point = () => app.sfPointsAttention().find(p => /révis/i.test(p.titre));
  const sonBien = locs.map(x => x.bien).find(b => b.id === locs[0].loc.bien_id) || null;   // comme la page Locataires
  const dates = () => json(app.mfEcheancesBail(locs[0].loc, sonBien).filter(e => e.type === 'revision').map(e => [app.sfDateIso(e.d), e.libelle.split(' — ')[0], e.detail]));
  return { app, point, dates, agenda: () => app.sfAgenda60j().filter(a => a.type === 'revision') };
}

test('RÉGRESSION — un bail meublé est rappelé, même le jour de sa reconduction', () => {
  const { app } = leJour('2026-05-02');
  const loc = { ...BAIL, type_bail: 'Meublé' }, e = app.mfEcheancesBail(loc, BIEN);
  assert.deepEqual(json(e.map(x => [x.type, app.sfDateIso(x.d)])), [['bail', '2026-07-20'], ['revision', '2026-07-20']]);
});

test('RÉGRESSION — ouverte, la révision ne saute pas à l’année suivante : le calendrier donne le dernier jour', () => {
  assert.deepEqual(leJour('2026-07-19').dates(), [['2026-07-20', 'Révision du loyer', 'Anniversaire du bail']]);
  for (const jour of ['2026-07-20', '2026-12-25', '2027-07-19'])
    assert.deepEqual(leJour(jour).dates(), [['2027-07-19', 'Dernier jour pour réviser le loyer', 'Une hausse non demandée est perdue']], jour);
  assert.deepEqual(leJour('2026-05-02', [{ revision_jour: '01-01' }]).dates(), [['2026-12-31', 'Dernier jour pour réviser le loyer', 'Une hausse non demandée est perdue']]);
  assert.deepEqual(leJour('2025-10-01', [{ revision_jour: '01-01' }]).dates(), [['2026-01-01', 'Révision du loyer', 'Date fixée par le bail']]);
});

test('faite ou refusée pour l’année, elle laisse la place à la suivante', () => {
  for (const r of [{ date_revision: '2026-07-20', premier_mois: '2026-08', loyer_avant: 590 }, { date_revision: '2026-07-20', sans_hausse: 'renonce' }]) {
    const x = leJour('2026-12-25', [{ revisions: [r] }]);
    assert.deepEqual(x.dates(), [['2027-07-20', 'Révision du loyer', 'Anniversaire du bail']]);
    assert.equal(x.point(), undefined);
  }
});

test('aucun rappel, nulle part, pour un bail qui ne se révise pas', () => {
  const cas = [[{ clause_revision: false }], [{ type_bail: 'Bail mobilité' }], [{ type_bail: 'Saisonnier' }], [{ type_bail: null }], [{ statut: 'Préavis', date_sortie: '2027-09-30' }],
    [{ statut: 'Sorti', date_sortie: '2026-11-30' }], [{ statut: 'Candidat' }], [{ date_entree: null }], [{}, { dpe_classe: 'F' }], [{}, { type_bien: 'Parking' }], [{ bien_id: 'x' }]];
  for (const [loc, bien] of cas) for (const jour of ['2026-12-25', '2027-07-01', '2026-06-20']) {
    const x = leJour(jour, [loc, bien]);
    assert.deepEqual([x.dates(), x.point(), x.agenda().length], [[], undefined, 0], jour + JSON.stringify([loc, bien]));
  }
  for (const faux of [{ date_entree: null }, { revision_jour: '02-31' }]) assert.equal(leJour('2026-12-25').app.sfRevisionEcheance({ ...BAIL, ...faux }, BIEN), null, 'aucune date, donc aucun rappel');
  // La base d'avant la migration : la fenêtre ne pourrait rien faire.
  const { app } = leJour('2026-12-25'), sans = { ...BIEN }; delete sans.dpe_classe;
  injecter(app, { allBiens: [sans] });
  assert.equal(app.sfRevisionEcheance(BAIL, sans), null);
  assert.equal(app.sfRevisionOuverte(BAIL, sans), null);
});

test('l’accueil : la révision ouverte est à traiter, avec son nom et son dernier jour', () => {
  const x = leJour('2026-12-25').point();
  assert.deepEqual([x.titre, net(x.enjeu), x.action, x.cible, x.chiffre], ['1 loyer peut être révisé', 'Sacha Exemple : la hausse se demande jusqu’au 19 juillet 2027.', 'Réviser', 'sfReviserDemarrer(&quot;l0&quot;)', true]);
  assert.equal(leJour('2026-07-19').point(), undefined, 'avant sa date, elle est dans les échéances');
  assert.ok(leJour('2026-07-20').point(), 'dès sa date');
});

test('l’accueil : plusieurs baux, le plus pressé d’abord ; un bail muet ne passe pas pour sûr', () => {
  const muet = { clause_revision: null, nom: 'Muet' }, presse = { date_entree: '2025-02-01', irl_trimestre: 4, irl_annee: 2024 };
  const deux = leJour('2026-12-25', [], [presse]).point();
  assert.deepEqual([deux.titre, net(deux.enjeu), deux.action, deux.cible], ['2 loyers peuvent être révisés', 'Le premier se demande jusqu’au 31 janvier 2027.', 'Voir', "navigate('locataires')"]);
  const mele = leJour('2026-12-25', [], [muet]).point();
  assert.match(mele.titre + net(mele.enjeu), /1 loyer peut être révisé.*Sacha Exemple/);
  const seul = leJour('2026-12-25', [muet]).point();
  assert.deepEqual([seul.titre, net(seul.enjeu), seul.action], ['1 révision de loyer à vérifier', 'Le bail de Sacha Muet la prévoit-il ? Elle se demande jusqu’au 19 juillet 2027.', 'Vérifier']);
  assert.deepEqual(leJour('2026-12-25', [muet]).dates()[0][2], 'Si le bail la prévoit');
});

test('les prochaines échéances : une révision qui s’ouvre dans les soixante jours, pas plus loin', () => {
  const a = leJour('2026-05-21').agenda();
  assert.deepEqual(json(a.map(x => [x.id, x.jour, x.moisCourt, x.titre, x.meta])), [['l0', 20, 'juil', 'Révision du loyer', 'Sacha Exemple · T2 Lille']]);
  assert.equal(leJour('2026-05-20').agenda().length, 0, 'soixante et un jours');
  for (const jour of ['2026-07-20', '2027-07-01']) assert.equal(leJour(jour).agenda().length, 0, 'ouverte : elle est à traiter');
  assert.match(leJour('2026-06-20', [{ clause_revision: null }]).agenda()[0].meta, /si le bail la prévoit$/);
});

test('un nom ou un titre piégés ne s’exécutent pas dans les rappels', () => {
  const P = '"><img src=x onerror=1>', loc = { nom: P, prenom: null };
  assert.doesNotMatch(leJour('2026-12-25', [loc]).point().enjeu, /<img/);
  const a = leJour('2026-06-20', [loc, { titre: P }]).agenda()[0];
  assert.doesNotMatch(a.meta, /<img/);
  assert.match(a.meta, /&lt;img/, 'témoin');
});
