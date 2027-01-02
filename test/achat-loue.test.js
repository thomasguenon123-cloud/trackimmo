/* ACHETER UN BIEN DÉJÀ LOUÉ (THO-197, v=139 ; Thomas, 27/12/2026 : « ok je suis ta reco »).
   Le locataire rattaché pendant l'achat recevait ses loyers passés « En attente », et l'accueil réclamait des
   loyers déjà encaissés. La question se pose maintenant dans la fenêtre d'achat ; le mois de l'achat ne compte que
   la part de l'acheteur ; un locataire venu d'un autre logement ne crée rien avant que son bail soit relu.
   Validé PAR MUTATION. À l'écran : banc/achat-loue.mjs. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter, lire } = require('./charger-app.js');

const json = x => JSON.parse(JSON.stringify(x));
const plat = h => String(h).replace(/<[^>]+>/g, ' ').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
const BIEN = { id: 'b', titre: 'T2 Rennes', statut: 'Compromis signé', prix_affiche: 150000, mode_detention: null, sci_id: null, date_achat: null, prix_achat: null, is_test: false };
const LOC = { id: 'l', nom: 'Martin', prenom: 'Lou', statut: 'Actif', bien_id: null, date_entree: '2023-03-15', date_sortie: null, loyer_bail_hc: 800, charges_bail: 60, jour_paiement: 5, revisions: null };
const ACHAT = { bienId: 'b', mode: 'acquisition', vue: 'gestion', prix: 145000, date: '2026-10-12', detention: 'propre', sciId: null, locChoix: 'existant', locId: 'l' };

function app({ bien = {}, loc = {}, loyers = [], achat = {}, jour = [2026, 11, 27, 12] } = {}) {
  const ctx = charger({ maintenant: new Date(...jour) }), ecrits = [], notifs = [], questions = [];
  injecter(ctx, { currentUser: { id: 'u' }, currentProfile: { role: 'user' }, sfBiensAchat: true, allSCI: [], allLoyers: loyers, allCharges: [], allChargesSaisies: [],
    allBiens: [{ ...BIEN, ...bien }, { ...BIEN, id: 'autre', titre: 'Studio', statut: 'Acheté' }], allLocataires: [{ ...LOC, ...loc }], bdAcq: { ...ACHAT, ...achat } });
  lire(ctx, 'db').from = table => {
    let geste = null, corps = null;
    const q = new Proxy(function () {}, { get: (_, p) => p === 'then'
      ? res => Promise.resolve({ data: geste === 'upsert' ? corps.map((r, i) => ({ id: 'n' + i, ...r })) : [], error: null }).then(res)
      : (...a) => { if (['update', 'upsert', 'insert'].includes(p)) { geste = p; corps = json(a[0]); ecrits.push([p, table, corps]); } if (p === 'eq' && geste === 'update') ecrits.at(-1)[3] = a[1]; return q; } });
    return q;
  };
  ctx.document.getElementById = () => null;
  ctx.showNotif = (m, e) => notifs.push([m, !!e]);
  ctx.sfConfirmer = async q => { questions.push(q); return ctx.reponse ?? true; };
  ctx.bdAcqRender = ctx.bdRefresh = () => {}; ctx.loadBiens = ctx.loadMfFinancialData = async () => {};
  const b = () => lire(ctx, 'allBiens')[0], acq = () => lire(ctx, 'bdAcq');
  return { ctx, ecrits, notifs, questions, b, acq, vue: () => ctx.bdAcqVueGestion(b()).corps, crees: () => ecrits.filter(e => e[0] === 'upsert').flatMap(e => e[2]) };
}
// Les loyers échus que la fiche de ce locataire va inscrire : ceux sur lesquels porte la question.
const passes = (a, loc) => { injecter(a.ctx, { allLocataires: [loc] }); return a.ctx.sfLoyersAccorder('b', { loc, statutPasses: 'Payé' }).demander; };
const court = l => [l.mois, l.statut, l.loyer_du, l.charges_dues, l.montant_encaisse ?? null, l.charges_encaissees ?? null];

test('la fenêtre pose la question, dit le mois partagé et sa source, et attend la réponse', async () => {
  const a = app(), h = plat(a.vue());
  assert.match(h, /Votre achat date du 12\/10\/2026 : 2 loyers de ce bail sont déjà échus \(octobre, novembre 2026\)\..* Les avez-vous encaissés \?/);
  assert.match(h, /Le loyer d’octobre 2026 était dû avant votre achat : il se partage avec le vendeur\. Votre part, à partir du 12, est de 555 € , charges comprises\./);
  assert.match(a.vue(), /<em class="sf-source">Code civil, articles 584, 586 et 1614/);
  assert.match(a.vue(), /id="bd-acq-ok" disabled/);
  await a.ctx.bdAcqConfirmer();
  assert.deepEqual([a.ecrits, a.notifs], [[], [['Dites si les loyers déjà échus ont été encaissés', true]]], 'sans réponse, rien ne s’écrit');
  a.ctx.bdAcqSetPasses('En attente');
  assert.doesNotMatch(a.vue(), /id="bd-acq-ok" disabled/);
  assert.deepEqual([...a.vue().matchAll(/aria-pressed="(\w+)"/g)].map(m => m[1]), ['false', 'true']);
  assert.deepEqual(a.ecrits, [], 'la fenêtre collecte, elle n’écrit pas');
});

test('« Oui » et « Pas encore » : octobre à votre part, novembre entier, décembre à encaisser', async () => {
  for (const [passes, paye] of [['Payé', true], ['En attente', false]]) {
    const a = app({ achat: { passes } });
    await a.ctx.bdAcqConfirmer();
    const e = (m, l, c, ok) => [m, ok ? 'Payé' : 'En attente', l, c, ok ? l : null, ok ? c : null];
    assert.deepEqual(a.crees().map(court), [e(10, 516, 39, paye), e(11, 800, 60, paye), e(12, 800, 60, false)], passes);
    assert.match(a.crees()[0].notes, /^Votre part depuis l’achat : 20\/31 jours/);
    assert.equal(a.crees()[0].date_encaissement, null, 'une date ne s’invente pas');
    assert.equal(a.questions.length, 0, 'une seule fenêtre');
  }
});

test('acheté ce mois-ci : seul le loyer dû avant l’achat est déjà échu', () => {
  const vu = (date, loc = {}) => { const a = app({ achat: { date }, loc }); return json(a.ctx.bdAcqEchus(a.b()).map(court)); };
  assert.deepEqual(vu('2026-12-12'), [[12, 'Payé', 516, 39, 516, 39]]);
  assert.match(plat(app({ achat: { date: '2026-12-12' } }).vue()), /du 12\/12\/2026 : un loyer de ce bail est déjà échu \(décembre 2026\)\..* L’avez-vous encaissé \?.*Oui, déjà encaissé .*L’accueil vous le signalera/);
  for (const [date, loc] of [['2026-12-03'], ['2026-12-05'], ['2026-12-01'], ['2026-12-12', { jour_paiement: 20 }]])
    assert.deepEqual(vu(date, loc), [], `${date} ${JSON.stringify(loc)} : payé à l’acheteur, ou pas encore dû`);
  const sans = app({ achat: { date: '2026-12-03' } });
  assert.doesNotMatch(sans.vue(), /bd-acq-echus|id="bd-acq-ok" disabled/, 'rien d’échu : aucune question');
});

test('le mois de l’achat, partout le même montant : dû avant, votre part ; dû après, le loyer entier', () => {
  const { ctx } = app(), p = (date_achat, loc = {}, m = 10) => { const r = ctx.sfProrataBail({ ...LOC, ...loc, bien_id: 'b' }, m, 2026, { ...BIEN, date_achat }); return [r.loyer, r.charges, r.jours, r.part]; };
  assert.deepEqual(p('2026-10-12'), [516, 39, 20, '2026-10-12']);
  assert.deepEqual(p('2026-10-06'), [671, 50, 26, '2026-10-06'], 'dû la veille');
  assert.deepEqual(p('2026-10-05'), [800, 60, 31, null], 'dû le jour de l’achat');
  assert.deepEqual(p('2026-10-12', {}, 11), [800, 60, 30, null], 'un autre mois');
  assert.deepEqual(p(null), [800, 60, 31, null], 'sans date d’achat, tout compte comme avant');
  assert.deepEqual(p('2026-10-12', { date_entree: '2026-10-20' }), [310, 23, 12, null], 'entré après l’achat : le prorata du bail');
  assert.deepEqual(p('2026-10-12', { date_entree: '2026-10-02' }), [516, 39, 20, '2026-10-12'], 'entré juste avant');
  assert.deepEqual(p('2026-10-12', { date_sortie: '2026-10-21' }), [258, 19, 10, '2026-10-12'], 'et parti dans le mois');
  assert.equal(ctx.sfNoteProrata({ prorata: true, jours: 12, joursMois: 31, part: null }), 'Prorata loi 1989 : 12/31 jours');
  injecter(ctx, { allBiens: [{ ...BIEN, date_achat: '2026-10-12' }] });
  assert.equal(ctx.sfProrataBail({ ...LOC, bien_id: 'b' }, 10, 2026).loyer, 516, 'le bien se retrouve par le locataire');
});

test('la fiche d’un locataire pose la même question, avec la même part', async () => {
  const a = app({ bien: { statut: 'Acheté', date_achat: '2026-10-12' } }), loc = { ...LOC, bien_id: 'b' };
  assert.equal(await a.ctx.sfDemanderLoyersPasses(loc, passes(a, loc)), 'Payé');
  assert.match(plat(a.questions[0].question), /^Votre achat date du 12\/10\/2026 : 2 loyers/);
  assert.match(plat(a.questions[0].detail), /Votre part, à partir du 12, est de 555 €.*Les avez-vous encaissés.*Le mois en cours reste à encaisser/);
  const d = app({ bien: { statut: 'Acheté', date_achat: '2026-12-12' } });
  await d.ctx.sfDemanderLoyersPasses(loc, passes(d, loc));
  assert.doesNotMatch(d.questions[0].detail, /Le mois en cours reste/, 'ce mois-ci est celui dont on parle');
  // Un seul loyer se dit au singulier jusqu'au bout, bouton compris ; plusieurs, au pluriel (v=140).
  assert.match(plat(d.questions[0].detail), /L’avez-vous encaissé&nbsp;\? Oui — il est enregistré comme payé.*Pas encore — il reste à encaisser, et l’accueil vous le signalera\./);
  assert.match(plat(a.questions[0].detail), /Oui — ils sont enregistrés comme payés.*Pas encore — ils restent à encaisser, et l’accueil vous les signalera\./);
  assert.deepEqual([d.questions[0].ok, a.questions[0].ok], ['Oui, déjà encaissé', 'Oui, déjà encaissés']);
  assert.match(a.questions[0].question, /2\u00a0loyers/, 'un nombre ne quitte pas son nom en fin de ligne');
  assert.match(a.questions[0].detail, /<\/em><br>Les avez-vous/, 'une seule ligne vide derrière la source');
  // Acheté une année d'avant, sans date, ou entré après l'achat : la question d'origine, sans vendeur.
  for (const [date_achat, date_entree, attendu] of [['2024-05-02', '2023-03-15', /^Ce bail court depuis le 15\/03\/2023 : 11 loyers de 2026/], [null, '2023-03-15', /^Ce bail court depuis le 15\/03\/2023 : 11/], ['2026-02-10', '2026-04-01', /^Ce bail court depuis le 01\/04\/2026 : 8/]]) {
    const x = app({ bien: { statut: 'Acheté', date_achat } }), l = { ...loc, date_entree };
    await x.ctx.sfDemanderLoyersPasses(l, passes(x, l));
    assert.match(plat(x.questions[0].question), attendu);
    assert.doesNotMatch(x.questions[0].detail, /vendeur/);
  }
});

test('un loyer inscrit avant l’achat et jamais pointé suit la réponse ; un loyer reçu ne bouge pas', async () => {
  const l = (id, mois, x = {}) => ({ id, bien_id: 'b', locataire_id: 'l', mois, annee: 2026, loyer_du: 800, charges_dues: 60, statut: 'En attente', montant_encaisse: null, ...x });
  const a = app({ loc: { bien_id: 'b' }, achat: { passes: 'Payé' }, loyers: [l('sept', 9), l('oct', 10), l('nov', 11, { statut: 'Payé', montant_encaisse: 800 }), l('dec', 12)] });
  await a.ctx.bdAcqConfirmer();
  const maj = a.ecrits.filter(e => e[0] === 'update' && e[1] === 'loyers_mensuels');
  assert.deepEqual(maj.map(e => [e[3], ...court({ mois: 10, ...e[2] })]), [['oct', 10, 'Payé', 516, 39, 516, 39]]);
  // Une note écrite à la main survit à la reprise ; celle d'un ancien prorata ne contredit pas la nouvelle (v=140).
  const notes = async (passes, note) => {
    const x = app({ loc: { bien_id: 'b' }, achat: { passes }, loyers: [l('oct', 10, { notes: note }), l('nov', 11, { notes: note })] });
    await x.ctx.bdAcqConfirmer();
    return x.ecrits.filter(e => e[0] === 'update' && e[1] === 'loyers_mensuels').map(e => e[2].notes);
  };
  const part = 'Votre part depuis l’achat : 20/31 jours';
  assert.deepEqual(await notes('En attente', 'Chèque promis'), [`Chèque promis · ${part}`, 'Chèque promis']);
  assert.deepEqual(await notes('En attente', 'Prorata loi 1989 : 30/31 jours'), [part, null]);
  assert.match((await notes('Payé', 'Chèque promis'))[1], /^Chèque promis · Encaissé avant la mise en service/);
  // En reprise, le bien était déjà à vous : ses loyers en attente restent ce qu'ils sont.
  const r = app({ bien: { statut: 'Acheté' }, loc: { bien_id: 'b' }, achat: { mode: 'reprise', date: undefined }, loyers: Array.from({ length: 12 }, (_, i) => l('m' + i, i + 1)) });
  assert.equal(r.ctx.bdAcqEchus(r.b()).length, 0);
});

test('un locataire venu d’un autre logement : ni question, ni loyer, sa fiche d’abord', async () => {
  const a = app({ loc: { bien_id: 'autre' } });
  assert.match(plat(a.vue()), /Sa date d’entrée et son loyer sont ceux de son autre logement : vous les vérifierez juste après\./);
  assert.doesNotMatch(a.vue(), /bd-acq-echus|id="bd-acq-ok" disabled/);
  await a.ctx.bdAcqConfirmer();
  assert.deepEqual([a.questions[0].titre, a.crees(), lire(a.ctx, 'allLocataires')[0].bien_id], ['Déplacer le locataire', [], 'b']);
  const s = a.ctx.bdAcqVueSucces(a.b()).corps;
  assert.match(plat(s), /encore ceux de son autre logement : vérifiez-les.*Ouvrir sa fiche$/);
  assert.match(s, /openLocataireModal\('l'\)/);
  const sans = app({ loc: { date_entree: null } });
  assert.doesNotMatch(sans.vue(), /id="bd-acq-ok" disabled/);
  await sans.ctx.bdAcqConfirmer();
  assert.match(plat(sans.ctx.bdAcqVueSucces(sans.b()).corps), /n'a pas de date d'entrée.*Ouvrir sa fiche$/);
  const normal = app({ achat: { passes: 'Payé' } }); await normal.ctx.bdAcqConfirmer();
  assert.match(plat(normal.ctx.bdAcqVueSucces(normal.b()).corps), /Ouvrir le suivi mensuel$/);
});

test('changer de locataire ou de choix oublie la réponse', () => {
  const a = app({ achat: { passes: 'Payé' } });
  a.ctx.bdAcqSetLocId('l'); assert.equal(a.acq().passes, null);
  a.ctx.bdAcqSetPasses('Payé'); a.ctx.bdAcqSetLoc('aucun');
  assert.deepEqual([a.acq().passes, a.acq().locId], [null, null]);
});

test('pas de quittance pour une part : le loyer entier a été réglé au vendeur', () => {
  const vu = loyer_du => {
    const a = app({ bien: { statut: 'Acheté', date_achat: '2026-10-12' }, loc: { bien_id: 'b' } }), loc = lire(a.ctx, 'allLocataires')[0];
    const l = (mois, du) => ({ id: 'm' + mois, bien_id: 'b', locataire_id: 'l', mois, annee: 2026, loyer_du: du, charges_dues: 60, statut: 'Payé', montant_encaisse: du, charges_encaissees: 60, date_encaissement: `2026-${mois}-13` });
    injecter(a.ctx, { sfQuit: { loc, bien: a.b(), lignes: [l(10, loyer_du), l(11, 800)], docs: [], jour: '2026-12-27' } });
    return Array.from(a.ctx.sfQuitMois(), m => m.cle);
  };
  assert.deepEqual(vu(516), ['2026-11']);
  assert.deepEqual(vu(800), ['2026-11', '2026-10'], 'reçu en entier du locataire : la quittance est à vous');
});

test('le congé donné le mois de l’achat garde votre part', () => {
  const { ctx } = app(); injecter(ctx, { allBiens: [{ ...BIEN, date_achat: '2026-10-12' }] });
  const r = ctx.sfCongeReprise([{ id: 'x', bien_id: 'b', mois: 10, annee: 2026, loyer_du: 516, charges_dues: 39, statut: 'En attente' }], '2026-10-21', 800, '2023-03-15', 60, 5);
  assert.deepEqual([r.prorata.nouveau, r.prorata.jours], [258, 10]);
  injecter(ctx, { allBiens: [{ ...BIEN, date_achat: '2026-10-04' }] });
  const t = jour => ctx.sfCongeReprise([{ id: 'x', bien_id: 'b', mois: 10, annee: 2026, loyer_du: 800, charges_dues: 60, statut: 'En attente' }], '2026-10-21', 800, '2023-03-15', 60, jour).prorata.jours;
  assert.deepEqual([t(3), t(5)], [18, 21], 'c’est le jour de paiement du bail qui décide');
});

test('un autre montant, celui de l’acte, solde le mois : rien ne reste à réclamer', async () => {
  const pointer = async (date_achat, loyer, charges, statut = 'Partiel') => {
    const ligne = { id: 'x', bien_id: 'b', locataire_id: 'l', mois: 10, annee: 2026, loyer_du: 516, charges_dues: 39, statut: 'En attente' };
    const a = app({ bien: { statut: 'Acheté', date_achat }, loc: { bien_id: 'b' }, loyers: [ligne] });
    const els = { 'mfs-popup': { dataset: { bienId: 'b', mois: '10', annee: '2026', loyerId: 'x' }, querySelector: () => ({ value: statut }) },
      'enc-montant': { value: loyer }, 'enc-charges': { value: charges }, 'enc-date': { value: '2026-10-12' }, 'enc-notes': { value: '' } };
    a.ctx.document.getElementById = id => els[id] || null;
    a.ctx.mfCloseEncaissementPopup = a.ctx.mfMajBadges = () => {};
    await a.ctx.mfPopupConfirm();
    const e = a.ecrits.at(-1)?.[2];
    return e ? [e.statut, e.loyer_du, e.charges_dues, e.montant_encaisse, e.charges_encaissees] : a.notifs.at(-1)[0];
  };
  assert.deepEqual(await pointer('2026-10-12', '500', '35'), ['Payé', 500, 35, 500, 35]);
  assert.deepEqual(await pointer('2026-10-12', '600', '60'), ['Payé', 600, 60, 600, 60], 'plus que la part');
  assert.deepEqual(await pointer('2026-10-12', '0', '0'), ['Payé', 0, 0, 0, 0], 'l’acte laisse tout au vendeur');
  assert.equal(await pointer('2026-10-12', '', ''), 'Saisir un montant reçu', 'vide n’est pas zéro');
  assert.deepEqual(await pointer('2026-10-12', '', '', 'Payé'), ['Payé', 516, 39, 516, 39]);
  assert.deepEqual(await pointer('2026-10-03', '500', '35'), ['Partiel', 516, 39, 500, 35], 'un mois entier garde ses acomptes');
});
