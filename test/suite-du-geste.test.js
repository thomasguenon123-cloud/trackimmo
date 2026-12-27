/* UN PARCOURS NE SE COUPE PLUS, UN GESTE PROPOSE SA SUITE (THO-197, lot 3, v=137).
   Le crible du 26/12/2026 a trouvé : l'achat perdu dès qu'il fallait créer une SCI ; « Abandonner » et
   « Offre envoyée » sans effet sur le statut ; un écart de mensualité signalé sans bouton ; la copropriété par
   an ici, par mois là ; une « Source » que rien n'affichait. Et un bail saisonnier qui reprenait un loyer
   mensuel. Validé PAR MUTATION. À l'écran : banc/suite-du-geste.mjs. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { charger, injecter, lire } = require('./charger-app.js');

const json = x => JSON.parse(JSON.stringify(x));
const plat = h => String(h).replace(/<[^>]+>/g, ' ').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
const BIEN = { id: 'b', titre: 'T2 Rennes', ville: 'Rennes', code_postal: '35000', statut: 'Vendeur contacté (1ère)', mode_detention: null, sci_id: null, type_bien: 'T2',
  prix_affiche: 150000, frais_notaire: 10500, mensualite_credit: 900, duree_credit_ans: 20, loyer_en_etat: 900, charges_locataire_etat: 40, charge_copro: 100, taxe_fonciere: 70,
  date_achat: null, prix_achat: null, source: null, lien_annonce: null, is_test: false };
const CREDIT = { id: 's', nom_simulation: 'Offre CA', montant_emprunte: 170000, taux_interet: 3.45, duree_ans: 25, assurance_mensuelle: 30 };
function el(value = '') {
  return { value, hidden: false, dataset: {}, style: {}, textContent: '', innerHTML: '', outerHTML: '', classList: { add() {}, remove() {}, toggle() {} },
    focus() {}, setAttribute() {}, removeAttribute() {}, appendChild(o) { (this.options = this.options || []).push(o); },
    dispatchEvent(e) { (this.evenements = this.evenements || []).push(e.type); }, querySelector: () => null, querySelectorAll: () => [], closest: () => null };
}
function app({ bien = {}, locataires = [], sci = [], champs = {}, refus = false } = {}) {
  const ctx = charger({ maintenant: new Date(2026, 11, 27, 12) }), ecrits = [], notifs = [], questions = [], vu = [];
  ctx.Event = class { constructor(type) { this.type = type; } };
  injecter(ctx, { currentUser: { id: 'u' }, currentProfile: { role: 'user' }, sfBiensAchat: true, allBiens: [{ ...BIEN, ...bien }], allLocataires: locataires, allSCI: sci, allLoyers: [], allCharges: [], allChargesSaisies: [] });
  lire(ctx, 'db').from = table => {
    let ecrit = null;
    const q = new Proxy(function () {}, { get: (_, p) => {
      if (p === 'then') return res => Promise.resolve(refus && ecrit ? { data: null, error: { message: 'refus' } }
        : { data: ecrit ? (ecrit === 'insert' && table === 'sci' ? { id: 'neuve' } : [{ id: 'b' }]) : [], error: null }).then(res);
      return (...a) => { if (['insert', 'update'].includes(p)) { ecrit = p; ecrits.push([p, table, json(a[0])]); } return q; };
    } });
    return q;
  };
  const els = Object.fromEntries(Object.entries(champs).map(([k, v]) => [k, el(v)]));
  ctx.document.getElementById = id => els[id] || null;
  ctx.showNotif = (m, e) => notifs.push([m, !!e]);
  ctx.sfConfirmer = async q => { questions.push(q); return ctx.reponse ?? true; };
  ctx.bdRefresh = () => vu.push('fiche'); ctx.navigate = p => vu.push(p); ctx.switchAdminTab = t => vu.push('onglet ' + t);
  ctx.loadBiens = async () => {}; ctx.loadMfFinancialData = async () => {};
  return { ctx, els, ecrits, notifs, questions, vu, bien: () => lire(ctx, 'allBiens')[0] };
}

// ─── 17. La SCI se crée sans quitter l'achat ───────────────────────────────

const FORM_SCI = { 'sci-modal-overlay': '', 'sci-modal-title': '', 'sci-btn-delete': '', 'sci-btn-save': '', 'sci-nom': '', 'sci-siret': '', 'sci-adresse': '', 'sci-capital': '', 'sci-notes': '' };
const ACHAT = { bienId: 'b', mode: 'acquisition', vue: 'gestion', prix: 145000, date: '2026-12-01', detention: null, sciId: null, locChoix: 'aucun' };

test('sans SCI, « Via une SCI » reste ouvert et mène à sa création, sans quitter l’achat', () => {
  const { ctx, bien } = app();
  injecter(ctx, { bdAcq: { ...ACHAT } });
  const h = ctx.bdAcqVueGestion(bien()).corps;
  assert.match(h, /onclick="bdAcqCreerSci\(\)">\s*<span class="bd-choix__t">Via une SCI/);
  assert.doesNotMatch(h, /navigate\('administration'\)/);
  const avec = app({ sci: [{ id: 's1', nom_sci: 'SCI Exemple' }] });
  injecter(avec.ctx, { bdAcq: { ...ACHAT, detention: 'sci', sciId: 's1' } });
  const g = avec.ctx.bdAcqVueGestion(avec.bien()).corps;
  assert.match(g, /bdAcqSetDetention\('sci'\)/);
  assert.match(g, /bdAcqCreerSci\(\)">Créer une autre SCI/);
});

test('la SCI enregistrée revient dans l’achat, choisie, et le reste de la saisie est intact', async () => {
  const a = app({ champs: FORM_SCI });
  let rendus = 0; a.ctx.bdAcqRender = () => rendus++;
  a.ctx.loadAdminData = async () => {};   // même si la relecture échoue
  injecter(a.ctx, { bdAcq: { ...ACHAT } });
  a.ctx.bdAcqCreerSci();
  a.els['sci-nom'].value = 'SCI Neuve';
  await a.ctx.saveSCI();
  assert.deepEqual(json(lire(a.ctx, 'bdAcq')), { ...ACHAT, detention: 'sci', sciId: 'neuve' });
  assert.equal(rendus, 1);
  assert.deepEqual(Array.from(lire(a.ctx, 'allSCI'), s => s.nom_sci), ['SCI Neuve']);
  assert.deepEqual(a.vu, [], 'on ne part pas dans Administration');
});

test('quittée sans enregistrer, ou ouverte d’Administration, une SCI ne touche pas à l’achat', async () => {
  const a = app({ champs: FORM_SCI });
  a.ctx.bdAcqRender = () => {}; a.ctx.loadAdminData = async () => {};
  injecter(a.ctx, { bdAcq: { ...ACHAT } });
  a.ctx.bdAcqCreerSci(); a.ctx.closeSCIModal();
  assert.equal(lire(a.ctx, 'sciSuite'), null);
  a.ctx.bdAcqCreerSci();
  a.ctx.openSCIModal(null);
  a.els['sci-nom'].value = 'SCI Autre';
  await a.ctx.saveSCI();
  assert.deepEqual(json(lire(a.ctx, 'bdAcq')), ACHAT);
  assert.deepEqual(a.vu, ['onglet sci']);
});

test('le formulaire d’un bien aussi : la SCI créée s’ajoute à la liste et y est choisie', async () => {
  const a = app({ champs: { ...FORM_SCI, 'f-sci-id': '' } });
  a.ctx.loadAdminData = async () => {};
  a.ctx.document.createElement = () => el();
  a.ctx.sfnCreerSci();
  a.els['sci-nom'].value = 'SCI <b>Neuve';
  await a.ctx.saveSCI();
  const s = a.els['f-sci-id'];
  assert.deepEqual([s.value, s.options.map(o => o.textContent), s.evenements], ['neuve', ['Via SCI <b>Neuve'], ['input', 'change']]);
});

// ─── 18. Le statut se propose ──────────────────────────────────────────────

test('une offre envoyée ne propose un statut que s’il change quelque chose', () => {
  const { ctx } = app(), s = x => ctx.sfStatutApresOffre({ statut: x });
  for (const x of ['Renseignements Web', 'Vendeur contacté (3ème)', 'Abandonné', null]) assert.equal(s(x), '1ère offre - Envoyée', x);
  for (const x of ['1ère offre - Refusée', 'Contre offre - Refusée']) assert.equal(s(x), 'Contre offre - Envoyée', x);
  for (const x of ['1ère offre - Envoyée', '1ère offre - Acceptée', 'Contre offre - Envoyée', 'Accord trouvé !', 'Compromis signé', 'Acheté']) assert.equal(s(x), null, x);
  for (const x of ['1ère offre - Envoyée', 'Contre offre - Envoyée']) assert.ok(lire(ctx, 'TI_BIENS').STATUTS_SAISISSABLES.includes(x), 'un statut que la liste connaît');
});

test('l’échange « Offre envoyée » demande, puis écrit ; refuser ou réenregistrer n’écrit rien', async () => {
  const noter = async ({ type = 'Offre envoyée', avant = null, reponse = true, ...plus } = {}) => {
    const a = app({ champs: { 'act-type': type, 'act-date': '2026-12-27', 'act-comment': '', 'adm-modal-save': '' }, ...plus });
    a.ctx.reponse = reponse; a.ctx.openDetail = () => {}; a.ctx.closeAdmModal = () => {};
    injecter(a.ctx, { actionModalBienId: 'b', editingActionId: avant ? 'a' : null, actionTypeAvant: avant, currentBienId: 'b' });
    await a.ctx.saveAction(); await new Promise(r => setImmediate(r));
    a.statuts = a.ecrits.filter(e => e[1] === 'biens').map(e => e[2]);
    return a;
  };
  const oui = await noter();
  assert.match(oui.questions[0].question, /« 1ère offre - Envoyée »/);
  assert.match(oui.questions[0].detail, /Vendeur contacté/);
  assert.deepEqual([oui.statuts, oui.bien().statut], [[{ statut: '1ère offre - Envoyée' }], '1ère offre - Envoyée']);
  const non = await noter({ reponse: false });
  assert.deepEqual([non.questions.length, non.statuts, non.bien().statut], [1, [], BIEN.statut]);
  for (const cas of [{ type: 'Relance' }, { avant: 'Offre envoyée' }, { bien: { statut: 'Accord trouvé !' } }]) {
    const x = await noter(cas);
    assert.deepEqual([x.questions.length, x.statuts.length], [0, 0], JSON.stringify(cas));
  }
  const refus = app({ refus: true });
  assert.equal(await refus.ctx.sfPasserStatut(refus.bien(), 'Abandonné'), false);
  assert.deepEqual([refus.bien().statut, refus.notifs[0][1]], [BIEN.statut, true], 'un refus de la base se dit et ne change rien');
});

test('on n’achète pas et on ne quitte pas « Acheté » par ce chemin', async () => {
  const a = app(), d = app({ bien: { statut: 'Acheté' } });
  assert.equal(await a.ctx.sfPasserStatut(a.bien(), 'Acheté'), false);
  assert.equal(await d.ctx.sfPasserStatut(d.bien(), 'Abandonné'), false);
  assert.deepEqual([a.ecrits, d.ecrits], [[], []]);
});

const VISITE = { bien_id: 'b', type_visite: 'achat', grille: { suite: 'abandonner', travaux: 5000 } };
test('« Abandonner » après une visite se propose une fois ; accepté, la fiche ne demande plus rien', async () => {
  const oui = app();
  await oui.ctx.sfcApresEnregistrement(VISITE, ['suite', 'travaux'], {});
  assert.deepEqual([oui.questions.length, oui.bien().statut, oui.ecrits.length], [1, 'Abandonné', 1]);
  const non = app(); non.ctx.reponse = false;
  await non.ctx.sfcApresEnregistrement(VISITE, ['suite', 'travaux'], {});
  assert.deepEqual([non.questions.length, non.bien().statut], [2, BIEN.statut], 'refusé : les travaux se proposent encore');
  for (const [v, neufs] of [[VISITE, []], [{ ...VISITE, grille: { suite: 'attendre' } }, ['suite']]]) {
    const x = app(); await x.ctx.sfcApresEnregistrement(v, neufs, {});
    assert.equal(x.questions.length, 0);
  }
});

test('la lecture d’un compte rendu garde le geste tant qu’il reste à faire', () => {
  const { ctx } = app(), b = (suite, statut, type_visite = 'achat') => plat(ctx.sfcSuiteBouton({ type_visite, grille: { suite } }, { ...BIEN, statut }));
  assert.equal(b('offre', BIEN.statut), 'Noter l’offre envoyée');
  assert.equal(b('abandonner', BIEN.statut), 'Abandonner ce bien');
  for (const [s, st, t] of [['offre', '1ère offre - Envoyée'], ['abandonner', 'Abandonné'], ['abandonner', 'Acheté'], ['attendre', BIEN.statut], ['offre', BIEN.statut, 'location']]) assert.equal(b(s, st, t), '', `${s} ${st}`);
  assert.equal(ctx.sfcSuiteBouton({ type_visite: 'achat', grille: { suite: 'offre' } }, null), '');
});

// ─── 19. L'écart de mensualité se corrige sur place ────────────────────────

test('l’écart vient avec son bouton ; il se note, et ne s’écrit qu’avec l’achat', async () => {
  const a = app({ champs: { 'bd-acq-credit': '' } });
  a.ctx.bdAcqRender = () => {};
  injecter(a.ctx, { bdAcq: { ...ACHAT, detention: 'propre', credit: CREDIT } });
  assert.match(plat(a.ctx.bdAcqCreditHtml(a.bien())), /compte encore 900 € par mois.*Compter 877 € par mois$/);
  a.ctx.bdAcqPrendreCredit(true);
  assert.match(plat(a.els['bd-acq-credit'].outerHTML), /compteront 877 € par mois, au lieu de 900 €.*Garder 900 €$/);
  assert.deepEqual([a.ecrits, a.bien().mensualite_credit], [[], 900], 'noté, pas écrit');
  await a.ctx.bdAcqConfirmer();
  assert.deepEqual([a.ecrits[0][2].mensualite_credit, a.ecrits[0][2].duree_credit_ans, a.ecrits[0][2].statut], [877, 25, 'Acheté']);
  for (const creditPris of [undefined, false]) {
    const n = app(); n.ctx.bdAcqRender = () => {};
    injecter(n.ctx, { bdAcq: { ...ACHAT, detention: 'propre', credit: CREDIT, creditPris } });
    await n.ctx.bdAcqConfirmer();
    assert.ok(n.ecrits[0][2].statut === 'Acheté' && !('mensualite_credit' in n.ecrits[0][2]), 'sans ce geste, la fiche garde sa mensualité');
  }
  assert.doesNotMatch(a.ctx.bdAcqCreditHtml({ ...BIEN, mensualite_credit: 877 }), /<button/, 'pas d’écart, pas de bouton');
});

// ─── 20. Par an partout ────────────────────────────────────────────────────

test('copropriété et taxe foncière se touchent à l’année sur la fiche, comme dans le formulaire', async () => {
  const a = app(), h = a.ctx.ieParAn(a.bien(), 'charge_copro');
  assert.equal(plat(h), '1 200 € par an');
  assert.match(h, /data-type="annuel" data-value="1.200"/);
  assert.equal(plat(a.ctx.ieParAn({ id: 'b' }, 'taxe_fonciere')), 'Montant annuel');
  const span = { dataset: { id: 'b', field: 'charge_copro', type: 'annuel' }, classList: { add() {}, remove() {} } };
  assert.equal(await a.ctx.inlineSaveBienField(span, '1 500'), true);
  assert.deepEqual(a.ecrits.at(-1)[2], { charge_copro: 125 });
  assert.equal(await a.ctx.inlineSaveBienField(span, ''), true);
  assert.deepEqual(a.ecrits.at(-1)[2], { charge_copro: null });
  const n = a.ecrits.length;
  for (const faux of ['abc', '-20']) assert.equal(await a.ctx.inlineSaveBienField(span, faux), false);
  assert.equal(a.ecrits.length, n);
});

test('chaque champ annuel du formulaire l’est aussi sur la fiche, et la source s’y lit', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const annuels = Array.from(lire(app().ctx, 'SFN_SECTIONS')).flatMap(s => Array.from(s.champs)).filter(c => c.annuel).map(c => c.k);
  assert.deepEqual(annuels.sort(), ['charge_copro', 'taxe_fonciere'], 'témoin');
  for (const k of annuels) {
    assert.match(src, new RegExp(`ligneAnnuelle\\('[^']+','${k}'\\)`), k);
    assert.doesNotMatch(src, new RegExp(`lignePlate\\('[^']+','${k}'`), k);
  }
  assert.match(src, /ie\(b\.id,'source',b\.source \|\| sfSourceDepuisLien\(b\.lien_annonce\),'select-source'\)/);
});

// ─── Le bail saisonnier ────────────────────────────────────────────────────

test('un bail saisonnier ne reprend pas un loyer au mois, et un bail d’un autre genre le dit', () => {
  const l = (type_bail, statut = 'Sorti') => ({ id: 'l', bien_id: 'b', statut, type_bail, loyer_bail_hc: 750, charges_bail: 60, date_entree: '2025-01-01', date_sortie: statut === 'Sorti' ? '2026-06-30' : null });
  const vu = (locataires, type) => { const a = app({ locataires }); return a.ctx.sfLoyerAttendu(a.bien(), null, type); };
  assert.equal(vu([l('Vide')], 'Saisonnier'), null);
  assert.equal(vu([], 'Saisonnier'), null);
  assert.equal(vu([], 'Vide').loyer, 900, 'témoin');
  assert.equal(vu([l('Meublé')], 'Vide').origine, 'Comme le bail précédent, qui était meublé');
  assert.equal(vu([l('Vide', 'Actif')], 'Meublé').origine, 'Comme le bail en cours, qui est vide');
  for (const [x, y] of [['Vide', 'Vide'], ['Meublé', 'Bail mobilité'], ['Meublé', '']]) assert.equal(vu([l(x)], y).origine, 'Comme le bail précédent', `${x} ${y}`);
});
