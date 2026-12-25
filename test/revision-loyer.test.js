/* LA RÉVISION ANNUELLE DU LOYER : LA RÈGLE (THO-12, v=122 et v=123).

   Relue le 25/12/2026 sur service-public (F36511, F13723), insee.fr (information/1300612),
   anil.org (« Indice de référence des loyers », à jour au 16 octobre 2026) et deux réponses
   du ministère du Logement (questions n° 9946 du 3 février 2026, n° 12551 du 11 août 2026).
   Les montants et les dates nommés « officiel » viennent de ces pages, pas de nous.

   Ce que ces gardes empêchent : une hausse au-dessus du plafond légal, deux
   hausses la même année, une hausse interdite (classe F ou G, aujourd'hui ou plus tôt
   dans le bail, DPE périmé, bail mobilité, pas de clause), un montant calculé sur une
   donnée supposée.

   Validées PAR MUTATION le 25/12/2026. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, lire } = require('./charger-app.js');

const app = charger({ maintenant: new Date('2026-12-25T12:00:00') });
const json = x => JSON.parse(JSON.stringify(x));

// Valeurs de l'Insee, relevées le 24/12/2026.
const INDICES = {
  metropole: { '2022-T1': 133.93, '2023-T1': 138.61, '2025-T2': 146.68, '2025-T3': 145.77, '2025-T4': 145.78, '2026-T1': 146.60, '2026-T2': 148.37, '2026-T3': 148.06 },
  corse: { '2025-T2': 144.56, '2026-T2': 146.22 },
  outremer: { '2025-T2': 145.27, '2026-T2': 146.94 },
};
const BIEN = { id: 'b', code_postal: '59410', type_bien: 'T2', dpe_classe: 'D', dpe_origine: 'dpe', dpe_date: '2023-05-10', dpe_numero: '2359E1234567A' };
const BAIL = { id: 'l', statut: 'Actif', type_bail: 'Vide', clause_revision: true, date_entree: '2025-07-20', irl_trimestre: 2, irl_annee: 2025,
  loyer_bail_hc: 600, jour_paiement: 5 };
// `passoire: false` : le bailleur a dit que le logement n'a pas été classé F ou G pendant ce bail.
const calcul = (loc = {}, bien = {}, jour = '2026-07-20', indices = INDICES, plus = {}) =>
  json(app.sfRevisionCalcul({ ...BAIL, ...loc }, { ...BIEN, ...bien }, { indices, jour, passoire: false, ...plus }));
const refus = (...a) => { const r = calcul(...a); assert.equal(r.possible, false); assert.equal('loyerMax' in r, false, 'un refus ne porte aucun montant'); return r.refus; };

test('OFFICIEL — 600 € signé le 20 juillet 2025 : 606,91 € le 20 juillet 2026', () => {
  const r = calcul();
  assert.equal(r.possible, true);
  assert.equal(r.loyerMax, 606.91);
  assert.equal(r.loyerAvant, 600);
  assert.deepEqual(r.indiceAvant, { trimestre: '2025-T2', valeur: 146.68 });
  assert.deepEqual(r.indiceApres, { trimestre: '2026-T2', valeur: 148.37 });
  assert.equal(r.nonSoumis, false);
});

test('OFFICIEL — un jour convenu ouvre la révision avant un an, sur l’indice du bail avancé d’un an', () => {
  // Bail du 3 mars 2026, révisé chaque 1er janvier sur le T2 : en 2027, T2 2026 ÷ T2 2025.
  const bail = { date_entree: '2026-03-03', revision_jour: '01-01' };
  assert.equal(refus(bail, {}, '2026-10-31'), 'trop_tot');
  const r = calcul(bail, {}, '2027-01-01');
  assert.equal(r.dates.date, '2027-01-01');
  assert.equal(r.indiceApres.trimestre, '2026-T2', 'pas l’indice de l’année en cours, qui n’existe pas');
  assert.equal(r.loyerMax, 606.91);
});

test('OFFICIEL — bail du 1er mars : le T4 de l’année précédente, chaque année', () => {
  const bail = { ...BAIL, date_entree: '2025-03-01', irl_trimestre: 4, irl_annee: 2024 };
  const t = rang => json(app.sfRevisionIndices(bail, rang));
  assert.deepEqual(t(1), { avant: '2024-T4', apres: '2025-T4' });
  assert.deepEqual(t(2), { avant: '2025-T4', apres: '2026-T4' });
});

test('OFFICIEL — un an pour la demander : du 13 mars 2026 au 12 mars 2027', () => {
  const d = jour => json(app.sfRevisionDates({ date_entree: '2025-03-13' }, jour));
  assert.deepEqual(d('2026-03-12'), { rang: 0, date: null, limite: null, precedente: null, prochaine: '2026-03-13' });
  assert.deepEqual(d('2026-03-13'), { rang: 1, date: '2026-03-13', limite: '2027-03-12', precedente: '2025-03-13', prochaine: '2027-03-13' });
  assert.equal(d('2027-03-12').rang, 1);
  assert.equal(d('2027-03-13').rang, 2, 'le lendemain, la révision de 2026 est perdue');
});

test('OFFICIEL — la demande : avant la date elle attend, après elle ne remonte pas (ANIL)', () => {
  // Bail du 1er juin 2022 à 500 €, IRL du 1er trimestre : 517,47 € au 1er juin 2023.
  const bail = { date_entree: '2022-06-01', irl_trimestre: 1, irl_annee: 2022, loyer_bail_hc: 500 };
  const mai = calcul(bail, { dpe_date: '2022-05-10' }, '2023-05-15');
  assert.equal(mai.loyerMax, 517.47);
  assert.deepEqual([mai.dates.avance, mai.effet, mai.premierMois], [true, '2023-06-01', '2023-06']);
  const septembre = calcul(bail, { dpe_date: '2022-05-10' }, '2023-09-01');
  assert.deepEqual([septembre.dates.avance, septembre.effet, septembre.premierMois], [false, '2023-09-01', '2023-09']);
  assert.equal(septembre.loyerMax, 517.47);
  assert.equal(app.sfRevisionVisee({ date_entree: '2022-06-01' }, '2024-05-31').date, '2023-06-01', 'le dernier jour');
  assert.equal(app.sfRevisionVisee({ date_entree: '2022-06-01' }, '2024-06-01').date, '2024-06-01', 'celle de 2023 est perdue');
});

test('la révision à demander : celle qui est ouverte, puis la suivante deux mois avant', () => {
  const v = (jour, ...revisions) => { const x = json(app.sfRevisionVisee({ date_entree: '2025-07-20', revisions }, jour)); return [x.date, x.refus, x.prochaine, x.avance]; };
  const r = date_revision => ({ date_revision, premier_mois: '2026-08', loyer_avant: 600 });
  assert.deepEqual(v('2026-05-20'), [null, 'trop_tot', '2026-07-20', undefined]);
  assert.deepEqual(v('2026-05-21'), ['2026-07-20', undefined, '2027-07-20', true], 'soixante jours avant');
  assert.deepEqual(v('2026-06-01', r('2026-07-20')), ['2026-07-20', 'deja_revise', '2027-07-20', undefined], 'déjà écrite en avance');
  assert.deepEqual(v('2027-05-20', r('2026-07-20')), ['2026-07-20', 'deja_revise', '2027-07-20', undefined]);
  assert.deepEqual(v('2027-05-21', r('2026-07-20')), ['2027-07-20', undefined, '2028-07-20', true]);
  assert.deepEqual(v('2027-07-10'), ['2026-07-20', undefined, '2027-07-20', false], 'celle qui expire passe avant');
  assert.equal(app.sfRevisionVisee({}, '2026-07-20').refus, 'dates');
});

test('la date de la demande : ni dans l’avenir, ni d’avant la révision précédente', () => {
  const le = (demande, jour = '2026-12-13') => calcul({}, {}, jour, INDICES, { demande });
  assert.deepEqual([le('2026-09-03').effet, le('2026-09-03').premierMois], ['2026-09-03', '2026-09'], 'écrite en septembre, enregistrée en décembre');
  assert.deepEqual([le('2026-07-01').effet, le('2026-07-01').premierMois], ['2026-07-20', '2026-08'], 'écrite en avance : à la date');
  for (const d of ['2026-12-14', '2025-07-20', '2025-07-19', '2026-09-31', '0002-05-01', '']) assert.equal(le(d).refus, 'demande', d);
  const convenu = { date_entree: '2026-03-03', revision_jour: '01-01' };
  assert.equal(calcul(convenu, {}, '2027-01-05', INDICES, { demande: '2026-02-01' }).refus, 'demande', 'avant l’entrée');
  assert.equal(calcul(convenu, {}, '2027-01-05', INDICES, { demande: '2026-03-03' }).effet, '2027-01-01', 'témoin');
});

test('MINISTÈRE — classé F ou G pendant ce bail : plus de révision, même s’il ne l’est plus', () => {
  assert.equal(calcul({}, { dpe_classe: 'D' }, '2026-07-20', INDICES, { passoire: true }).refus, 'bail_passoire');
  assert.equal(calcul({}, {}, '2026-07-20', INDICES, { passoire: null }).refus, 'passoire_a_dire', 'sans réponse, rien ne se calcule');
  assert.equal(app.sfRevisionCalcul(BAIL, BIEN, { indices: INDICES, jour: '2026-07-20' }).refus, 'passoire_a_dire');
  const p = (loc, bien) => app.sfRevisionPassoire({ ...BAIL, ...loc }, { ...BIEN, ...bien });
  assert.equal(p({ date_entree: '2026-03-03' }, { dpe_date: '2026-02-01' }), false, 'le DPE du bail, et aucune attestation possible');
  assert.equal(p({ date_entree: '2026-02-01' }, { dpe_date: '2026-02-01' }), false);
  assert.equal(p({ date_entree: '2026-03-03' }, { dpe_date: '2025-12-31' }), null, 'une attestation a pu changer sa classe');
  assert.equal(p({ date_entree: '2026-03-03' }, { dpe_date: '2026-06-01' }), null, 'DPE refait depuis l’entrée');
  assert.equal(p({}, { dpe_non_soumis: true }), false);
  const deja = plus => ({ revisions: [{ passoire: false, dpe: { numero: BIEN.dpe_numero, classe: 'D' }, ...plus }] });
  assert.equal(p(deja(), {}), false, 'déjà répondu pour ce DPE');
  assert.equal(p(deja({ passoire: true }), {}), null);
  assert.equal(p(deja(), { dpe_classe: 'C' }), null, 'même numéro, autre classe : une attestation');
  assert.equal(p(deja(), { dpe_numero: '2659E7654321B' }), null);
  // Quand le DPE répond seul, la question ne se pose pas.
  const sur = app.sfRevisionCalcul({ ...BAIL, date_entree: '2026-03-03', revision_jour: '01-01' }, { ...BIEN, dpe_date: '2026-02-01' }, { indices: INDICES, jour: '2027-01-01' });
  assert.equal(sur.possible, true);
});

test('deux révisions appliquées au même loyer : l’ancien loyer reste celui d’avant les deux', () => {
  const r = (date_revision, loyer_avant) => ({ date_revision, premier_mois: '2027-08', loyer_avant });
  for (const revisions of [[r('2026-07-20', 600), r('2027-07-20', 606.91)], [r('2027-07-20', 606.91), r('2026-07-20', 600)]]) {
    const loc = { ...BAIL, loyer_bail_hc: 615, revisions };
    assert.equal(app.sfLoyerBail(loc, 7, 2027), 600);
    assert.equal(app.sfLoyerBail(loc, 8, 2027), 615);
  }
});

test('une demande tardive garde l’indice de sa révision, et ne change que les loyers dus ensuite', () => {
  const r = calcul({}, {}, '2026-12-13');
  assert.equal(r.loyerMax, 606.91, 'le T3 2026 est paru : il ne sert pas');
  assert.equal(r.premierMois, '2027-01');
});

test('une révision perdue ne se rattrape pas : un an d’indice, jamais deux', () => {
  const r = calcul({ date_entree: '2024-07-20', irl_annee: 2024 });
  assert.equal(r.dates.rang, 2);
  assert.equal(r.indiceAvant.trimestre, '2025-T2');
  assert.equal(r.loyerMax, 606.91);
});

test('le premier loyer qui change est le premier dû à partir de la demande', () => {
  const p = (jour, jour_paiement = 5) => app.sfRevisionPremierMois({ jour_paiement }, jour);
  assert.equal(p('2026-08-04'), '2026-08');
  assert.equal(p('2026-08-05'), '2026-08', 'dû le jour même');
  assert.equal(p('2026-08-06'), '2026-09');
  assert.equal(p('2026-12-06'), '2027-01', 'd’une année à l’autre');
  assert.equal(p('2026-02-28', 30), '2026-02', 'un « 30 » tombe le 28 en février');
});

test('jour de révision : anniversaire, jour convenu, 29 février', () => {
  const d = (loc, jour) => json(app.sfRevisionDates(loc, jour));
  assert.equal(d({ date_entree: '2026-03-03', revision_jour: '03-03' }, '2026-12-25').prochaine, '2027-03-03', 'jamais le jour même de l’entrée');
  assert.equal(d({ date_entree: '2026-03-03', revision_jour: '04-01' }, '2026-12-25').date, '2026-04-01');
  const bissextile = { date_entree: '2024-02-29' };
  assert.equal(d(bissextile, '2025-02-28').date, null);
  assert.equal(d(bissextile, '2025-03-01').date, '2025-03-01');
  assert.equal(d(bissextile, '2028-02-29').rang, 4);
  for (const loc of [{}, { date_entree: '0002-05-01' }, { date_entree: '2025-02-30' }, { date_entree: '2025-07-20', revision_jour: '02-30' }]) {
    assert.equal(d(loc, '2026-12-25'), null);
  }
  assert.equal(refus({ date_entree: null }), 'dates');
});

test('une seule révision par an', () => {
  const avec = (...revisions) => ({ revisions });
  const faite = { date_revision: '2026-07-20', premier_mois: '2026-08', loyer_avant: 590 };
  assert.equal(refus(avec(faite), {}, '2026-12-01'), 'deja_revise');
  assert.equal(refus(avec({ ...faite, date_revision: '2026-07-18' }), {}, '2026-12-01'), 'deja_revise', 'le jour corrigé depuis n’en ouvre pas une seconde');
  assert.equal(refus(avec({ premier_mois: '2026-08', loyer_avant: 590 }), {}, '2026-12-01'), 'deja_revise', 'sans date de révision, le mois décide');
  assert.equal(calcul(avec({ premier_mois: '2025-08', loyer_avant: 590 })).possible, true);
  // Révision de 2026 demandée au dernier moment : celle de 2027 s'ouvre quand même à sa date.
  const tardive = { date_revision: '2026-07-20', premier_mois: '2027-08', loyer_avant: 600 };
  const r = calcul({ loyer_bail_hc: 606.91, ...avec(tardive) }, {}, '2027-07-25', { metropole: { '2026-T2': 148.37, '2027-T2': 150 } });
  assert.equal(r.possible, true);
  assert.equal(r.loyerAvant, 606.91, 'la hausse part du loyer en vigueur au premier mois changé');
});

test('le bail : occupé, clause écrite, type qui se révise', () => {
  assert.equal(refus({ clause_revision: false }), 'sans_clause');
  for (const c of [null, undefined, 'oui']) assert.equal(refus({ clause_revision: c }), 'clause_inconnue');
  for (const t of ['Bail mobilité', 'Saisonnier']) assert.equal(refus({ type_bail: t }), 'bail_non_revisable');
  assert.equal(refus({ type_bail: null }), 'type_bail');
  assert.equal(calcul({ type_bail: 'Meublé' }).loyerMax, 606.91);
  for (const s of ['Candidat', 'Sorti']) assert.equal(refus({ statut: s }), 'bail_fini');
  assert.equal(calcul({ statut: 'Préavis', date_sortie: '2026-08-31' }).possible, true, 'le bail court jusqu’au départ');
  assert.equal(refus({ statut: 'Préavis', date_sortie: '2026-07-31' }), 'bail_fini', 'plus aucun loyer à venir');
  assert.equal(refus({}, { type_bien: 'Parking' }), 'hors_loi');
  assert.equal(refus({ loyer_bail_hc: null }), 'loyer');
});

test('le DPE : F et G jamais, et rien sur une classe non vérifiée', () => {
  for (const c of ['F', 'G']) for (const o of ['dpe', 'annonce', null]) assert.equal(refus({}, { dpe_classe: c, dpe_origine: o }), 'dpe_interdit');
  assert.equal(refus({ date_entree: '2020-07-20', irl_annee: 2020 }, { dpe_classe: 'G' }), 'dpe_interdit', 'même un bail d’avant le gel');
  for (const b of [{ dpe_origine: 'annonce' }, { dpe_origine: null }, { dpe_classe: null }, { dpe_date: null }, { dpe_numero: null }, { dpe_numero: 'X' }]) {
    assert.equal(refus({}, b), 'dpe_a_verifier', JSON.stringify(b));
  }
  assert.equal(refus({}, { dpe_date: '2020-01-10' }), 'dpe_perime');
  const dixAns = { dpe_date: '2021-07-25' };   // valable jusqu’en juillet 2031
  assert.equal(calcul({ date_entree: '2030-07-20', irl_annee: 2030 }, dixAns, '2031-07-20', { metropole: { '2030-T2': 160, '2031-T2': 162 } }).possible, true);
  assert.equal(refus({ date_entree: '2030-07-20', irl_annee: 2030 }, dixAns, '2031-07-30'), 'dpe_perime', 'jugé au jour de la hausse');
  assert.equal(refus({ date_entree: '2030-07-20', irl_annee: 2030 }, { dpe_date: '2021-07-10' }, '2031-07-01'), 'dpe_perime', 'valable à la demande, plus à la hausse');
  assert.equal(refus({}, { dpe_classe: 'F' }, '2026-01-10'), 'dpe_interdit', 'une interdiction se dit même avant la date');
  assert.equal(refus({}, { dpe_date: null }, '2026-01-10'), 'trop_tot', 'un DPE à compléter attend que la révision approche');
  for (const c of ['A', 'B', 'C', 'D', 'E']) assert.equal(calcul({}, { dpe_classe: c }).possible, true);
  const nonSoumis = calcul({}, { dpe_classe: null, dpe_origine: null, dpe_date: null, dpe_numero: null, dpe_non_soumis: true });
  assert.equal(nonSoumis.possible, true);
  assert.equal(nonSoumis.nonSoumis, true, 'la fenêtre doit le faire confirmer');
});

test('l’indice : la série du logement, ou rien', () => {
  assert.equal(calcul({}, { code_postal: '20000' }).loyerMax, app.sfRevisionMontant(600, 144.56, 146.22));
  assert.equal(calcul({}, { code_postal: '20000' }).zone, 'corse');
  assert.equal(calcul({}, { code_postal: '97400' }).loyerMax, app.sfRevisionMontant(600, 145.27, 146.94));
  for (const cp of [null, '', '97150', '98800']) assert.equal(refus({}, { code_postal: cp }), 'zone');
  // Le trimestre à venir n'est pas remplacé par un autre.
  const r = calcul({}, {}, '2026-07-20', { metropole: { '2025-T2': 146.68, '2026-T1': 146.60 } });
  assert.equal(r.refus, 'indice_absent');
  assert.equal(r.trimestres.apres, '2026-T2', 'l’écran pourra dire lequel on attend');
  for (const v of [0, null, 'abc', -1]) assert.equal(refus({}, {}, '2026-07-20', { metropole: { '2025-T2': 146.68, '2026-T2': v } }), 'indice_absent');
  assert.equal(app.sfRevisionCalcul(BAIL, BIEN, { jour: '2026-07-20', passoire: false }).refus, 'indice_absent', 'aucun indice lu');
  assert.equal(app.sfRevisionCalcul(BAIL, BIEN, { jour: '2026-07-20', passoire: false, indices: null }).refus, 'indice_absent');
});

test('l’indice du bail : dit, et plausible', () => {
  assert.equal(refus({ irl_trimestre: null, irl_annee: null }), 'indice_du_bail');
  assert.equal(refus({ irl_trimestre: 5 }), 'indice_du_bail');
  assert.equal(refus({ irl_trimestre: 3, irl_annee: 2025 }), 'indice_incoherent', 'pas encore paru à l’entrée');
  assert.equal(refus({ irl_annee: 2023 }), 'indice_incoherent', 'trop ancien');
});

test('le montant : au centime le plus proche, à la hausse comme à la baisse', () => {
  const m = app.sfRevisionMontant;
  assert.equal(m(600, 146.68, 148.37), 606.91);
  assert.equal(m(800, 145.77, 148.06), 812.57);
  assert.equal(m(100, 200, 200.01), 100.01, 'un demi-centime monte');
  assert.equal(m('812.57', 100, 100), 812.57);
  assert.equal(m(600, 148.37, 146.68), 593.17, 'un indice en baisse n’est pas masqué');
  for (const a of [[0, 1, 1], [600, 0, 1], [600, 1, 0], [600, undefined, 1], [NaN, 1, 1]]) assert.equal(m(...a), null);
});

test('chaque refus rendu est annoncé dans SF_REVISION.refus', () => {
  const liste = json(lire(app, 'SF_REVISION').refus);
  const src = ['sfRevisionCalcul', 'sfRevisionDpe', 'sfRevisionIndices', 'sfRevisionVisee'].map(f => String(app[f])).join('\n');
  const rendus = new Set([...src.matchAll(/'([a-z_]+)'/g)].map(x => x[1]).filter(x => !['outremer', 'dpe'].includes(x)));
  assert.ok(rendus.size > 10, 'témoin');
  assert.deepEqual([...rendus].sort(), [...liste].sort());
});
