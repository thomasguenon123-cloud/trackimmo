/* LE PRIX PAYÉ, LA DATE D'ACHAT, ET LES CHARGES QUI SE RÉPÈTENT (THO-197, points 1 et 4, v=133).
   Le crible du 26/12/2026 : un bien négocié gardait le coût de l'annonce, un bien acheté il y a
   deux mois portait douze mensualités, et 126 € par mois depuis mars valaient 126 € sur l'année.
   Les attendus se comptent à la main. Validé PAR MUTATION. À l'écran : banc/suite.mjs. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter, lire } = require('./charger-app.js');

const json = x => JSON.parse(JSON.stringify(x));
const BIEN = { id: 'b', titre: 'T2 Rennes', statut: 'Acheté', mode_detention: 'propre', type_bien: 'T2', surface_m2: 40, ville: 'Rennes', prix_affiche: 168000,
  frais_notaire: 11760, loyer_en_etat: 900, mensualite_credit: 700, is_test: false, prix_achat: null, date_achat: null, date_premiere_echeance: null };
const BAIL = { id: 'l', bien_id: 'b', nom: 'Exemple', statut: 'Actif', type_bail: 'Vide', date_entree: '2020-05-01', loyer_bail_hc: 900, charges_bail: 0, jour_paiement: 5 };
const loyer = (mois, statut = 'Payé') => ({ id: 'l' + mois, bien_id: 'b', locataire_id: 'l', annee: 2026, mois, loyer_du: 900, charges_dues: 0, statut, montant_encaisse: statut === 'Payé' ? 900 : null });
const CHARGE = { id: 'c', user_id: 'u', bien_id: 'b', categorie: 'Honoraires gestion', libelle: 'Agence', montant: 126, frequence: 'Mensuelle',
  date_charge: '2026-03-15', date_fin: null, lissable: false, recuperable_locataire: false, notes: null };

// Une base qui garde ce qu'on écrit, peut refuser une écriture, et des champs de formulaire remplis.
function app({ bien = {}, loyers = [], locataires = [], charges = [], champs = {}, refuse = () => false, jour = new Date(2026, 11, 26, 12) } = {}) {
  const ctx = charger({ maintenant: jour }), ecrits = [], notifs = [];
  injecter(ctx, { currentUser: { id: 'u' }, currentProfile: { role: 'user' }, sfBiensCharges: true, allBiens: [{ ...BIEN, ...bien }], allLocataires: locataires, allLoyers: loyers,
    allSCI: [], allContacts: [], allEcheances: [], sfEcheancesLues: true, userPrefs: { seuil_rentabilite: 5, notaire_pct: 7 }, mfExercice: 2026 });
  ctx.sfPoserCharges(charges.map(c => ({ ...c })));
  lire(ctx, 'db').from = table => {
    let op = null, val = null;
    const q = new Proxy(function () {}, { get: (_, p) => {
      if (p === 'then') return res => Promise.resolve((() => {
        if (!op) return { data: [], error: null };
        ecrits.push([op, table, json(val)]);
        return refuse(op, table) ? { data: null, error: { message: 'refus' } } : { data: op === 'delete' ? null : { ...CHARGE, id: op === 'insert' ? 'neuve' : 'c', ...json(val) }, error: null };
      })()).then(res);
      return (...a) => { if (['insert', 'update', 'delete'].includes(p)) { op = p; val = a[0] ?? null; } return q; };
    } });
    return q;
  };
  const els = {};
  const el = value => ({ value, hidden: false, textContent: '', innerHTML: '', style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute() {}, removeAttribute() {}, querySelector: () => null, querySelectorAll: () => [], focus() {} });
  for (const [k, v] of Object.entries(champs)) els[k] = el(v);
  ctx.document.getElementById = id => els[id] || null;
  ctx.showNotif = m => notifs.push(m);
  ctx.openModal = ctx.closeModal = () => {};
  ctx.setTimeout = () => 0;
  return { ctx, ecrits, notifs, els, bien: () => lire(ctx, 'allBiens')[0] };
}

test('le prix payé prend la place du prix affiché, partout, et le prix affiché se garde', () => {
  const { ctx } = app(), b = { ...BIEN, prix_achat: 155000 };
  assert.equal(ctx.sfPrix(BIEN), 168000, 'témoin : sans prix payé, celui de l’annonce');
  assert.equal(ctx.sfPrix(b), 155000);
  assert.equal(ctx.mfMontantAcquisition(b), 155000 + 11760);
  assert.equal(ctx.mfMontantAcquisition(BIEN), 168000 + 11760);
  assert.equal(Math.round(lire(ctx, 'sfRendement')(b) * 100), Math.round(900 * 12 / 155000 * 10000));
  assert.equal(ctx.sfNotaireAuto({ ...b, frais_notaire: 10850 }), true, '7 % de 155 000 : une estimation');
  assert.equal(ctx.sfNotaireAuto({ ...b, frais_notaire: 11760 }), false);
  assert.equal(ctx.sfManquants({ ...b, prix_affiche: null }).length, 0, 'le prix payé suffit à une fiche complète');
  const pages = x => Array.from(ctx.bkdocBuildPages({ bien: x, preset: { nom: 'B', couleur_primaire: '#000', couleur_secondaire: '#000', couleur_accent: '#000' }, profil: {}, photoUrls: [], extraPhotos: 0 })).join('');
  assert.match(pages(b), /Prix payé<\/span><b class="big">155/);
  assert.doesNotMatch(pages(b), /Prix affiché/);
  assert.match(pages({ ...b, statut: 'Compromis signé' }), /Prix négocié/);
  assert.match(pages(BIEN), /Prix affiché/);
});

test('le prix négocié ne se demande qu’une fois la négociation ouverte, et si la base le connaît', () => {
  const { ctx } = app();
  const utile = statut => ctx.sfPrixConvenuUtile({ statut });
  assert.deepEqual(['Renseignements Web', '1ère offre - Envoyée', 'Compromis signé', 'Acheté', 'Abandonné'].map(utile), [false, true, true, true, false]);
  const { prix_achat, date_achat, ...sans } = BIEN;
  injecter(ctx, { allBiens: [sans] });
  assert.equal(utile('Acheté'), false);
  assert.equal(Array.from(lire(ctx, 'TI_BIENS').CHAMPS_CONNUS, c => c.k).includes('prix_achat'), false);
  assert.equal(Array.from(lire(ctx, 'sfnSections')()).some(s => s.champs.some(c => c.v133)), false);
});

test('un bien récent ne porte que ses mois : mensualités, moyenne, exercice', () => {
  const loyers = [loyer(10, 'En attente'), loyer(11), loyer(12)];
  const val = bien => { const a = app({ bien, loyers, locataires: [{ ...BAIL }] }), r = a.ctx.mfCashflowReel12M(a.bien()); return [r.mois, r.mensualites_credit, Math.round(a.ctx.cfDisplayData(a.bien()).value)]; };
  assert.deepEqual(val({}), [12, 8400, -550], 'témoin : sans date, comme avant');
  assert.deepEqual(val({ date_premiere_echeance: '2026-11-05' }), [12, 8400, -550], 'une première échéance seule ne dit pas l’achat');
  assert.deepEqual(val({ date_achat: '2026-10-12' }), [3, 2100, -100]);
  assert.deepEqual(val({ date_achat: '2026-10-12', date_premiere_echeance: '2026-11-05' }), [3, 1400, 133], 'la banque n’a prélevé que deux fois');
  assert.deepEqual(val({ date_achat: '2019-04-02' }), [12, 8400, -550], 'un achat ancien ne change rien');

  const a = app({ bien: { date_achat: '2026-10-12' }, loyers, locataires: [{ ...BAIL }] }), b = a.bien();
  const r = a.ctx.mfReelExercice(b, 2026);
  assert.deepEqual([r.mois, r.detenus, r.mensualites_credit, r.loyer_du], [12, 3, 2100, 2700]);
  assert.equal(a.ctx.mfRendementNet(b, 2026).toFixed(3), (2700 * 4 / (168000 + 11760) * 100).toFixed(3), 'annualisé sur trois mois');
  assert.equal(a.ctx.mfConsolide(2026).previsionnel, (900 - 700) * 3);
  assert.equal(a.ctx.mfDansLePerimetre(b, 2025), false, 'pas encore à vous en 2025');
  assert.equal(a.ctx.mfDansLePerimetre({ ...b, date_achat: null }, 2026), true);
  assert.deepEqual(Array.from(a.ctx.mfCashflowMensuelExercice(b, 2026), m => m.cashflow), [...Array(9).fill(null), -700, 200, 200]);
});

test('une charge lissée ne compte pas pour les mois du vendeur, une charge payée compte toujours', () => {
  const taxe = { ...CHARGE, categorie: 'Taxe foncière', frequence: 'Annuelle', montant: 1200, lissable: true, date_charge: '2026-10-15' };
  const diag = { ...CHARGE, id: 'd', frequence: 'Ponctuelle', montant: 300, date_charge: '2026-09-20' };
  const total = bien => { const a = app({ bien, charges: [taxe, diag] }); return Math.round(a.ctx.mfReelExercice(a.bien(), 2026).charges_payees); };
  assert.equal(total({}), 1500);
  assert.equal(total({ date_achat: '2026-10-12' }), 300 + 300);
});

test('un bien acheté avec son locataire : rien d’avant l’achat n’est dû, ni généré', () => {
  const a = app({ bien: { date_achat: '2026-10-12' }, loyers: [loyer(11, 'En attente')], locataires: [{ ...BAIL }] });
  assert.equal(a.ctx.sfMoisDebutGeneration(BAIL), 10);
  assert.equal(a.ctx.sfMoisDebutGeneration(BAIL, 2025), null);
  assert.deepEqual(Array.from(a.ctx.mfLoyersNonSoldes(2026), x => x.mois), [10, 11, 12]);
  assert.match(a.ctx.mfSuiviCelluleLoyer(a.bien(), 9, 2026), /avant votre achat/);
  assert.doesNotMatch(a.ctx.mfSuiviCelluleLoyer(a.bien(), 10, 2026), /avant votre achat/);
  const sans = app({ loyers: [loyer(11, 'En attente')], locataires: [{ ...BAIL }] });
  assert.equal(sans.ctx.sfMoisDebutGeneration(BAIL), 1, 'témoin : sans date d’achat, toute l’année');
  assert.equal(sans.ctx.mfLoyersNonSoldes(2026).length, 12);
});

test('l’achat demande le prix et la date, refuse une date à venir, et écrit tout d’un bloc', async () => {
  const lancer = async (prix, date, bien = {}) => {
    const a = app({ bien: { statut: 'Compromis signé', mode_detention: null, ...bien }, champs: { 'acq-prix': prix, 'acq-date': date, 'acq-prix-err': '', 'acq-date-err': '' } });
    a.ctx.bdAcqRender = () => {}; a.ctx.loadBiens = async () => {};
    injecter(a.ctx, { bdAcq: { bienId: 'b', mode: 'acquisition', vue: 'confirmation', detention: 'propre', locChoix: 'aucun' } });
    a.html = a.ctx.bdAcqPrixHtml(a.bien());
    a.ctx.bdAcqVersGestion();
    if (lire(a.ctx, 'bdAcq').vue === 'gestion') await a.ctx.bdAcqConfirmer();
    return a;
  };
  const ok = await lancer('155 000', '2026-10-12');
  assert.match(ok.html, /id="acq-prix"[^>]*value="168/, 'prérempli par le prix de l’annonce');
  assert.match(ok.html, /id="acq-date"[^>]*value=""/, 'la date ne se devine pas');
  const [, , p] = ok.ecrits.find(e => e[1] === 'biens');
  assert.deepEqual([p.statut, p.prix_achat, p.date_achat, p.frais_notaire], ['Acheté', 155000, '2026-10-12', 10850], 'les frais estimés suivent');
  assert.equal(ok.ecrits.find(e => e[1] === 'biens')[2].prix_affiche, undefined, 'le prix affiché ne bouge pas');
  assert.equal('frais_notaire' in (await lancer('155 000', '2026-10-12', { frais_notaire: 9000 })).ecrits.find(e => e[1] === 'biens')[2], false, 'un montant dit se garde');
  for (const [prix, date, champ] of [['', '2026-10-12', 'acq-prix'], ['0', '2026-10-12', 'acq-prix'], ['abc', '2026-10-12', 'acq-prix'], ['155 000', '', 'acq-date'], ['155 000', '2026-12-27', 'acq-date'], ['155 000', '0026-10-12', 'acq-date']]) {
    const non = await lancer(prix, date);
    assert.equal(non.ecrits.length, 0, `${prix} / ${date} : refusé`);
    assert.ok(non.els[champ + '-err'].textContent, `${prix} / ${date} : la raison se dit`);
  }
  // Une base sans les colonnes : la fenêtre d'avant.
  const { prix_achat, date_achat, ...vieux } = BIEN;
  const v = app(); injecter(v.ctx, { allBiens: [vieux], bdAcq: { bienId: 'b', mode: 'acquisition' } });
  assert.equal(v.ctx.bdAcqPrixHtml(vieux), '');
});

test('une charge mensuelle ou trimestrielle compte à chaque échéance, jusqu’à sa fin', () => {
  const { ctx } = app();
  const jours = c => Array.from(ctx.sfChargePaiements({ ...CHARGE, ...c }), x => x.date_charge);
  assert.equal(jours({}).length, 10, 'de mars à décembre');
  assert.deepEqual(jours({ date_fin: '2026-06-14' }), ['2026-03-15', '2026-04-15', '2026-05-15']);
  assert.equal(jours({ date_fin: '2026-06-15' }).length, 4, 'le dernier jour compte');
  assert.deepEqual(jours({ frequence: 'Trimestrielle', date_charge: '2026-01-31' }), ['2026-01-31', '2026-04-30', '2026-07-31', '2026-10-31']);
  assert.equal(jours({ date_charge: '2026-11-26' }).length, 2, 'le jour même compte');
  assert.equal(jours({ date_charge: '2026-11-27' }).length, 1, 'le lendemain, pas encore');
  for (const non of [{ frequence: 'Ponctuelle' }, { frequence: 'Annuelle' }, { categorie: 'Intérêts emprunt' }, { date_charge: '2027-02-01' }]) assert.equal(jours(non).length, 1, JSON.stringify(non));
  const { date_fin, ...ancienne } = CHARGE;
  assert.equal(ctx.sfChargePaiements(ancienne).length, 1, 'une base sans date de fin : comme avant');
});

test('cashflow, déclaration, export et compteurs suivent les paiements ; la liste garde une ligne', () => {
  const a = app({ charges: [CHARGE] }), b = a.bien();
  assert.deepEqual([1, 2, 3, 12].map(m => a.ctx.mfChargesMois(b, m, 2026)), [0, 0, 126, 126]);
  assert.equal(a.ctx.mfReelExercice(b, 2026).charges_payees, 1260);
  assert.equal(a.ctx.mfBilanFeedCompute([b], 2026).chargesTotal, 1260);
  let csv = null;
  a.ctx.tiTelechargerCsv = (n, c) => { csv = c; return n; };
  a.ctx.exportChargesCSV(2026);
  assert.equal(csv.match(/Agence/g).length, 10, 'l’export : une ligne par paiement');
  const lignes = Array.from(a.ctx.sfChargesParLigne(lire(a.ctx, 'allCharges')));
  assert.deepEqual([lignes.length, lignes[0].n, lignes[0].total, lignes[0].dernier], [1, 10, 1260, '2026-12-15']);
  const h = a.ctx.mfSuiviCharge(lignes[0].ligne, lignes[0]);
  assert.match(h, /126\s€ par mois depuis le 15 mars 2026/);
  assert.match(h, /1\s260\s€/);
  const el = { innerHTML: '', querySelector: () => null };
  a.ctx.renderMfSuivi(el);
  assert.equal((el.innerHTML.match(/class="mfx-charge"/g) || []).length, 1);
  assert.match(el.innerHTML, /1 charge · 1\s260\s€/);
});

const FORM = { 'charge-bien': 'b', 'charge-categorie': 'Honoraires gestion', 'charge-date': '2026-03-15', 'charge-libelle': 'Agence', 'charge-montant': '140', 'charge-frequence': 'Mensuelle',
  'charge-lissable': '', 'charge-recuperable': '', 'charge-notes': '', 'charge-bloc-rythme': '', 'charge-fin': '', 'charge-des': '2027-01-15' };
const modifier = async (plus = {}, options = {}, suite = true) => {
  const a = app({ charges: [CHARGE], champs: { ...FORM, ...plus }, ...options });
  injecter(a.ctx, { mfChargeEdition: { ligne: lire(a.ctx, 'allChargesSaisies')[0], suite } });
  await a.ctx.mfSaveCharge('c');
  return a;
};

test('un montant qui change : la suite prend la relève, le passé ne bouge pas', async () => {
  const a = await modifier({ 'charge-des': '2026-10-15' });
  assert.deepEqual(a.ecrits.map(e => [e[0], e[2].montant, e[2].date_charge, e[2].date_fin]), [['insert', 140, '2026-10-15', null], ['update', undefined, undefined, '2026-10-14']], 'la nouvelle d’abord');
  const b = a.bien();
  assert.deepEqual([9, 10, 12].map(m => a.ctx.mfChargesMois(b, m, 2026)), [126, 140, 140]);
  const tout = await modifier({}, {}, false);
  assert.deepEqual(tout.ecrits.map(e => [e[0], e[2].montant, e[2].date_charge]), [['update', 140, '2026-03-15']], 'depuis le début : on s’était trompé');
  assert.equal(tout.ctx.mfReelExercice(tout.bien(), 2026).charges_payees, 1400);
  const note = await modifier({ 'charge-montant': '126', 'charge-notes': 'Contrat 12' });
  assert.deepEqual(note.ecrits.map(e => e[0]), ['update'], 'une note ne coupe pas la charge en deux');
  assert.equal((await modifier({ 'charge-des': '2026-03-15' })).ecrits.length, 0, 'avant le premier paiement : refusé');
  assert.equal((await modifier({ 'charge-fin': '2026-02-01', 'charge-montant': '126' })).ecrits.length, 0, 'une fin avant le début : refusée');
});

test('un arrêt refusé par la base ne laisse pas la charge comptée deux fois', async () => {
  const a = await modifier({ 'charge-des': '2026-10-15' }, { refuse: op => op === 'update' });
  assert.deepEqual(a.ecrits.map(e => e[0]), ['insert', 'update', 'delete']);
  assert.match(a.notifs[0], /^Erreur/);
  assert.equal(a.ctx.mfReelExercice(a.bien(), 2026).charges_payees, 1260);
  const pire = await modifier({ 'charge-des': '2026-10-15' }, { refuse: op => op !== 'insert' });
  assert.match(pire.notifs[0], /compte deux fois/);
});

test('deux appuis n’ajoutent pas deux charges ; sans la colonne, elle ne s’envoie pas', async () => {
  const a = app({ champs: FORM });
  injecter(a.ctx, { mfChargeEdition: { ligne: null, suite: true } });
  await Promise.all([a.ctx.mfSaveCharge(''), a.ctx.mfSaveCharge('')]);
  assert.equal(a.ecrits.length, 1);
  assert.equal(a.ecrits[0][2].date_fin, null);
  assert.match(a.notifs[0], /10 paiements comptés/);
  const { 'charge-bloc-rythme': _, ...sans } = FORM;
  const v = app({ champs: sans });
  await v.ctx.mfSaveCharge('');
  assert.equal('date_fin' in v.ecrits[0][2], false);
});

test('une charge annuelle se propose à sa date, jamais en silence, et une seule fois', async () => {
  const taxe = { ...CHARGE, categorie: 'Taxe foncière', libelle: 'Taxe foncière', frequence: 'Annuelle', montant: 1240, date_charge: '2025-10-15' };
  const dues = (charges, bien) => { const a = app({ charges, bien }); return Array.from(a.ctx.sfChargesARenouveler(), x => [x.ligne.id, x.date]); };
  assert.deepEqual(dues([taxe]), [['c', '2026-10-15']]);
  assert.equal(app({ charges: [taxe] }).ctx.mfReelExercice(BIEN, 2026).charges_payees, 0, 'rien ne compte avant qu’on ait confirmé');
  assert.deepEqual(dues([{ ...taxe, date_charge: '2025-12-27' }]), [], 'pas avant sa date');
  assert.deepEqual(dues([{ ...taxe, date_charge: '2023-10-15' }]), [['c', '2026-10-15']], 'une seule question, la plus récente');
  assert.deepEqual(dues([taxe, { ...taxe, id: 'n', date_charge: '2026-10-08', frequence: 'Ponctuelle' }]), [], 'déjà saisie, une semaine plus tôt');
  assert.deepEqual(dues([taxe, { ...taxe, id: 'n', libelle: 'TF 2026', date_charge: '2026-10-15' }]), [], 'déjà saisie, sous un autre libellé');
  assert.deepEqual(dues([{ ...taxe, date_fin: '2025-10-15' }]), [], 'elle ne revient plus');
  assert.deepEqual(dues([{ ...taxe, categorie: 'Intérêts emprunt' }]), []);
  assert.deepEqual(dues([taxe], { statut: 'Compromis signé' }), []);
  const gli = { ...taxe, id: 'g', categorie: 'Assurance PNO', libelle: 'Loyers impayés', date_charge: '2025-09-01' }, pno = { ...gli, id: 'p', libelle: 'Murs' };
  assert.deepEqual(dues([gli, pno, { ...gli, id: 'g2', date_charge: '2026-09-01' }]), [['p', '2026-09-01']], 'deux assurances ne se confondent pas');

  const a = app({ charges: [{ ...taxe, libelle: 'Taxe <b>' }] });
  const pt = a.ctx.sfPointsAttention().find(p => /mfRenouvelerCharge/.test(p.cible));
  assert.match(pt.titre, /^Taxe &lt;b&gt; : à confirmer pour 2026$/);
  assert.match(pt.enjeu, /1\s240\s€/);
  a.els['detail-titre'] = { textContent: '' }; a.els['detail-content'] = { innerHTML: '' };
  await a.ctx.mfRenouvelerCharge('c');
  assert.match(a.els['detail-content'].innerHTML, /id="charge-date" value="2026-10-15"/);
  assert.match(a.els['detail-content'].innerHTML, /id="charge-montant" value="1\s240"/);
  assert.match(a.els['detail-content'].innerHTML, /mfSaveCharge\(''\)/, 'une nouvelle charge, pas l’ancienne modifiée');
  await a.ctx.mfChargeNeRevientPlus();
  assert.deepEqual(a.ecrits, [['update', 'charges_reelles', { date_fin: '2025-10-15' }]]);
});

/* LES LOYERS DU VENDEUR (v=134). Un locataire en place, ses loyers inscrits « déjà encaissés », puis la
   date d'achat : +2 600 € par mois au lieu de −100 €, et neuf mois du vendeur dans la déclaration. */
test('un loyer inscrit avant l’achat ne compte nulle part, et revient si la date se corrige', () => {
  const lignes = [...Array.from({ length: 11 }, (_, i) => loyer(i + 1)), { ...loyer(3), id: 'x', bien_id: 'autre' }];
  const lu = bien => { const a = app({ bien, locataires: [{ ...BAIL }] }); a.ctx.sfPrendreFinances({ data: json(lignes) }, { data: [] }); return a; };
  const a = lu({ date_achat: '2026-10-12' }), b = a.bien();
  assert.deepEqual(Array.from(lire(a.ctx, 'allLoyers'), l => [l.bien_id, l.mois]), [['b', 10], ['b', 11], ['autre', 3]], 'le mois de l’achat est à vous ; un autre bien n’est pas touché');
  assert.equal(Math.round(a.ctx.cfDisplayData(b).value), Math.round((2 * 900 - 3 * 700) / 3));
  assert.equal(a.ctx.mfReelExercice(b, 2026).loyer_encaisse, 1800);
  assert.equal(a.ctx.mfBilanFeedCompute([b], 2026).loyers, 1800, 'la déclaration non plus');
  const sans = lu({});
  assert.equal(lire(sans.ctx, 'allLoyers').length, 12, 'témoin : sans date, rien ne s’écarte');
  assert.equal(sans.ctx.mfBilanFeedCompute([sans.bien()], 2026).loyers, 9900);
});

test('chaque geste qui change la date d’achat relit les loyers, et lui seul', async () => {
  const pose = (bien = {}, champs = {}) => { const a = app({ bien, champs }); a.relus = 0; a.ctx.loadMfFinancialData = async () => { a.relus++; }; a.ctx.loadBiens = async () => {}; a.ctx.bdAcqRender = () => {}; return a; };
  const span = (field, type) => ({ dataset: { id: 'b', field, type }, classList: { add() {}, remove() {} } });
  // La fiche, sur place.
  let a = pose();
  assert.equal(await a.ctx.inlineSaveBienField(span('date_achat', 'date'), '2026-10-12'), true);
  assert.deepEqual([a.relus, a.bien().date_achat], [1, '2026-10-12']);
  await a.ctx.inlineSaveBienField(span('travaux', 'number'), '5000');
  assert.equal(a.relus, 1, 'un autre champ ne relit rien');
  assert.equal(await a.ctx.inlineSaveBienField(span('date_achat', 'date'), '2027-01-01'), false, 'une date à venir est refusée');
  assert.equal(a.bien().date_achat, '2026-10-12');
  // L'achat.
  a = pose({ statut: 'Compromis signé', mode_detention: null });
  injecter(a.ctx, { bdAcq: { bienId: 'b', mode: 'acquisition', vue: 'gestion', detention: 'propre', locChoix: 'aucun', prix: 155000, date: '2026-10-12' } });
  await a.ctx.bdAcqConfirmer();
  assert.equal(a.relus, 1);
  // Le retour en prospection : la date part, le prix convenu reste.
  for (const [date, attendu] of [['2026-10-12', 1], [null, 0]]) {
    a = pose({ date_achat: date, prix_achat: 155000 });
    a.ctx.sfConfirmer = async () => true;
    await a.ctx.bdRemettreEnProspection('b');
    assert.deepEqual([a.relus, a.bien().date_achat, a.bien().prix_achat, a.bien().statut], [attendu, null, 155000, 'Compromis signé']);
  }
  // Le formulaire.
  for (const [avant, apres, attendu] of [[null, '2026-10-12', 1], ['2026-10-12', null, 1], ['2026-10-12', '2026-10-12', 0]]) {
    a = pose({ date_achat: avant }, { 'btn-save': '' });
    injecter(a.ctx, { editingId: 'b', bienPhotos: [], bienDocs: [], sfnPhotos: null, sfnEnvoi: false });
    a.ctx.sfnValider = () => []; a.ctx.sfnAller = a.ctx.sfReviserRevenir = () => {};
    a.ctx.getFormData = () => ({ titre: 'T2 Rennes', statut: 'Acheté', mode_detention: 'propre', date_achat: apres });
    await a.ctx.saveBien();
    assert.ok(a.ecrits.length >= 2, 'témoin : la fiche s’enregistre');
    assert.equal(a.relus, attendu, `${avant} → ${apres}`);
  }
});

test('pas de quittance pour un mois où le bien n’était pas à vous', () => {
  const mois = bien => {
    const a = app({ bien, locataires: [{ ...BAIL }] });
    injecter(a.ctx, { sfQuit: { loc: { ...BAIL }, bien: a.bien(), lignes: [loyer(9), loyer(10)], docs: [], jour: '2026-12-26' } });
    return Array.from(a.ctx.sfQuitMois(), x => x.cle);
  };
  assert.deepEqual(mois({ date_achat: '2026-10-12' }), ['2026-10']);
  assert.deepEqual(mois({}), ['2026-10', '2026-09'], 'témoin');
});

test('une charge déjà arrêtée se corrige, elle ne prend pas de suite', async () => {
  const finie = { ...CHARGE, date_fin: '2026-10-14' };
  const a = app({ charges: [finie], champs: { ...FORM, 'charge-fin': '2026-10-14' } });
  injecter(a.ctx, { mfChargeEdition: { ligne: lire(a.ctx, 'allChargesSaisies')[0], suite: true } });
  await a.ctx.mfSaveCharge('c');
  assert.deepEqual(a.ecrits.map(e => [e[0], e[2].montant, e[2].date_fin]), [['update', 140, '2026-10-14']]);
});

test('le bandeau du Suivi financier divise par les mois où l’on possédait un bien', () => {
  const bandeau = biens => {
    const a = app({ loyers: [loyer(11), loyer(12)], locataires: [{ ...BAIL }] });
    injecter(a.ctx, { allBiens: biens });
    a.els.content = { innerHTML: '' };
    a.ctx.mfRenderShell();
    return [a.ctx.mfConsolide(2026).detenus, a.els.content.innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')];
  };
  const recent = { ...BIEN, date_achat: '2026-10-12' };
  const [n, h] = bandeau([recent]);
  assert.equal(n, 3);
  assert.match(h, /depuis l’achat · soit -100 € par mois/);
  assert.match(h, /sur les 3 mois écoulés depuis l’achat/);
  const ancien = { ...BIEN, id: 'ancien', mensualite_credit: 0 };
  assert.equal(bandeau([ancien, recent])[0], 12, 'l’ordre des biens n’y change rien');
  const [m, g] = bandeau([recent, ancien]);
  assert.equal(m, 12);
  assert.match(g, /sur l’exercice · soit/);
});
