/* LES GESTES SUR LES LOCATAIRES (THO-200, v=147) : constats 32 à 36 du crible.
   Un départ, un déménagement ou un loyer oublié ne faussent plus les loyers : ceux que le bail ne couvre plus s'écartent sans
   s'effacer, le bail qui couvre un mois a le sien, et ce qu'un locataire parti doit encore se voit. Un loyer encaissé ne bouge jamais. La fiche est la vraie,
   ses champs sont lus dans le HTML qu'elle dessine, et la base est celle du banc, qui garde ce qu'on écrit.
   Validé PAR MUTATION. À l'écran : banc/gestes-locataires.mjs. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const { charger, injecter, lire } = require('./charger-app.js');

const FAUX = fs.readFileSync(path.join(__dirname, '../banc/faux-supabase.js'), 'utf8');
const json = x => JSON.parse(JSON.stringify(x));
const net = h => String(h).replace(/<[^>]+>/g, ' ').replace(/[\u00A0\u202F]|&nbsp;/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,)])/g, '$1').trim();

const BIEN = { id: 'b', titre: 'T2 Lyon', ville: 'Lyon', type_bien: 'T2', statut: 'Acheté', mode_detention: 'propre', mensualite_credit: 500, date_achat: null };
const AUTRE = { ...BIEN, id: 'x', titre: 'T3 Paris', ville: 'Paris' };
const LOC = { id: 'l', nom: 'Durand', prenom: 'Camille', bien_id: 'b', statut: 'Actif', type_bail: 'Vide', date_entree: '2024-01-01', date_sortie: null, date_conge_recu: null, preavis_mois: null,
  loyer_bail_hc: 700, charges_bail: 50, depot_garantie: 700, jour_paiement: 5, documents: [], depot_restitue_le: null, depot_retenue: null };
const RIEN = { statut: 'En attente', montant_encaisse: null, charges_encaissees: null };
const ligne = (mois, annee = 2026, plus = {}) => ({ id: `${annee}-${mois}`, bien_id: 'b', locataire_id: 'l', mois, annee, loyer_du: 700, charges_dues: 50, statut: 'Payé', montant_encaisse: 700, charges_encaissees: 50,
  date_encaissement: null, notes: null, ...plus });
// 2026, payé jusqu'à `n` ; la suite attend.
const an = (n = 12, plus = {}) => Array.from({ length: 12 }, (_, i) => ligne(i + 1, 2026, { ...(i < n ? {} : RIEN), ...plus[i + 1] }));

/* L'application, sa fiche et sa base. Le document garde les champs du HTML qu'on lui donne, avec leur vraie valeur. */
function monter({ jour = '2026-12-10', biens = [BIEN, AUTRE], locataires = [LOC], loyers = an(9) } = {}) {
  const ctx = charger({ maintenant: new Date(`${jour}T12:00:00`) }), els = {}, notifs = [], questions = [], reponses = [], ecrits = [];
  let radios = [], lectures = 0, coupe = 0, n = 0;
  const attr = (balise, k) => new RegExp(`\\s${k}="([^"]*)"`).exec(balise)?.[1];
  const el = (id, value = '') => { let h = ''; return { id, value, checked: false, hidden: false, disabled: false, textContent: '', style: {}, dataset: {}, options: [], classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    focus() { els.foyer = id; }, closest: () => null, querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, removeAttribute() {}, addEventListener() {}, dispatchEvent() {},
    get innerHTML() { return h; }, set innerHTML(x) { h = String(x); poser(h); } }; };
  function poser(h) {
    for (const [tout, , dedans] of h.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/g)) { const id = attr(tout, 'id'), choix = [...dedans.matchAll(/<option\b([^>]*)>/g)].map(m => m[1]); if (id) els[id] = el(id, attr(choix.find(c => /\bselected\b/.test(c)) || choix[0] || '', 'value') || ''); }
    for (const [tout] of h.matchAll(/<(?:input|p|em|div|textarea|details|span)\b[^>]*>/g)) { const id = attr(tout, 'id');
      if (attr(tout, 'name') === 'loc-statut') { if (radios.length === 4) radios = []; radios.push({ value: attr(tout, 'value'), checked: /\bchecked\b/.test(tout), disabled: /\bdisabled\b/.test(tout), closest: () => el('') }); }
      else if (id) els[id] = Object.assign(el(id, attr(tout, 'value') || ''), { hidden: /\shidden\b/.test(tout) }); }
  }
  for (const id of ['mf-content', 'detail-titre', 'detail-content', 'modal-detail', 'adm-modal-title', 'adm-modal-del', 'adm-modal-save', 'adm-modal-body', 'adm-modal-overlay']) els[id] = el(id);
  ctx.document.getElementById = id => els[id] || null;
  ctx.document.querySelector = s => s === 'input[name="loc-statut"]:checked' ? radios.find(r => r.checked) || null : null;
  Object.assign(ctx, { crypto: webcrypto, Event: class {}, setTimeout: (f, ms) => ms > 50 ? 0 : setTimeout(f, ms) });
  ctx.__BANC = { vivante: true, tables: json({ biens, locataires, loyers_mensuels: loyers, sci: [], charges_reelles: [], documents_bail: [] }) };
  for (const t of Object.values(ctx.__BANC.tables)) t.forEach(r => { r.user_id = 'u1'; });
  vm.runInContext(FAUX, ctx);
  const faux = ctx.supabase.createClient(), T = ctx.__BANC.tables;
  // `coupe` : la réponse de la énième écriture ne vient pas. `lectures` : les loyers relus en base.
  lire(ctx, 'db').from = t => { const q = faux.from(t); for (const op of ['insert', 'update', 'delete', 'upsert']) { const f = q[op]; q[op] = (...a) => { n++; ecrits.push(`${op} ${t}`); ctx.__BANC.refus = n === coupe ? { [t]: true } : null; return f(...a); }; }
    const eq = q.eq; q.eq = (c, v) => { if (t === 'loyers_mensuels' && c === 'locataire_id') lectures++; return eq(c, v); }; return q; };
  const vrai = lire(ctx, 'db').from; lire(ctx, 'db').from = t => { if (n === coupe) ctx.__BANC.refus = null; return vrai(t); };
  ctx.showNotif = (m, e) => notifs.push([net(m), !!e]);
  ctx.sfConfirmer = async q => { const r = reponses.length ? reponses.shift() : true; questions.push(net(`${q.question} ${q.detail || ''}`)); await a.pendant?.(); return r; };
  Object.assign(ctx, { openModal() {}, closeModal() {}, sfRafraichirAccueil() {}, bdRefresh() {}, bdAcqRender() {}, locRevisionMontrer() {}, locRevisionLire: () => null });
  const memoire = () => { const c = x => json(T[x]); injecter(ctx, { allBiens: c('biens'), allLocataires: c('locataires'), allLoyers: c('loyers_mensuels') }); };
  injecter(ctx, { currentUser: { id: 'u1' }, currentProfile: { role: 'user' }, userPrefs: {}, currentPage: 'locataires', allCharges: [], allChargesSaisies: [], allSCI: [], allEcheances: [], sfLoyersLus: true, sfBiensAchat: true, sfBiensCharges: true, mfExercice: 2026 });
  memoire();
  const a = {
    ctx, T, els, notifs, questions, reponses, ecrits, memoire, lectures: () => lectures, couper: k => { n = 0; coupe = k; },
    ouvrir: (id, bien) => ctx.openLocataireModal(id, bien), remplir: champs => { for (const [k, v] of Object.entries(champs)) { assert.ok(els['loc-' + k], 'champ absent : ' + k); els['loc-' + k].value = v; } },
    statut: v => { const r = radios.find(x => x.value === v); assert.ok(r && !r.disabled, 'statut fermé : ' + v); radios.forEach(x => { x.checked = x === r; }); ctx.locStatutChoix(); },
    // Ouvre la fiche, la remplit, l'enregistre. `rep` : les réponses aux questions, dans l'ordre.
    fiche: async (id, champs = {}, { statut, rep = [], bien } = {}) => { notifs.length = questions.length = reponses.length = ecrits.length = lectures = 0; reponses.push(...rep); a.ouvrir(id, bien); a.remplir(champs); if (statut) a.statut(statut); await ctx.saveLocataire(); return notifs.map(x => x[0]).join(' | '); },
    loc: nom => T.locataires.find(l => l.nom === nom || l.id === nom), carte: id => net(ctx.mfCarteLocataire(lire(ctx, 'allLocataires').find(l => l.id === id || l.nom === id))),
    // « 11 l 327+23 · » : le mois, son locataire, ce qui est dû ; « € » : encaissé. L'année ne se dit que si ce n'est pas 2026.
    loyers: (bien = 'b', depuis = 10) => T.loyers_mensuels.filter(l => l.bien_id === bien && (l.annee > 2026 || l.mois >= depuis)).sort((p, q) => p.annee * 12 + p.mois - q.annee * 12 - q.mois)
      .map(l => `${l.mois}${l.annee === 2026 ? '' : '/' + l.annee} ${T.locataires.find(x => x.id === l.locataire_id)?.nom[0] || l.locataire_id || '?'} ${l.loyer_du}+${l.charges_dues}${l.statut === 'Payé' ? ' €' : l.statut === 'En attente' ? '' : ' ' + l.statut}`),
    dus: () => Array.from(ctx.sfLoyersDus(), d => `${d.bien.id} ${d.mois}/${d.annee} ${d.locataire?.nom || '?'} ${d.reste}`),
    attendus: () => Array.from(ctx.sfLoyersAttendus(), e => `${e.bienId} ${e.mois} ${lire(ctx, 'allLocataires').find(l => l.id === e.locataireId).nom} ${e.montant}`),
  };
  return a;
}
const PARIS = { bien: 'x', 'date-entree': '2026-11-15' };
const SUIVANT = { nom: 'Morel', 'type-bail': 'Vide', 'date-entree': '2026-11-01', loyer: '980', charges: '0' };
const succession = (a, champs = {}, rep = [true, false]) => a.fiche(null, { ...SUIVANT, ...champs }, { statut: 'Actif', rep, bien: 'b' });

// ─── Qui doit quoi ─────────────────────────────────────────────────────────

test('un locataire qui a déménagé doit ses loyers d’avant dans l’ancien logement, et plus rien après', () => {
  const la = [ligne(10, 2026, RIEN), ligne(11, 2026, { ...RIEN, loyer_du: 327, charges_dues: 23 }), ligne(12, 2026, RIEN)], ici = [ligne(12, 2026, { ...RIEN, id: 'i12', bien_id: 'x' })];
  const a = monter({ locataires: [{ ...LOC, bien_id: 'x', date_entree: '2026-11-15' }], loyers: [...la, ...ici] });
  assert.deepEqual(a.dus(), ['b 10/2026 Durand 750', 'b 11/2026 Durand 350', 'x 12/2026 Durand 750']);
  assert.equal(a.ctx.mfReelExercice({ ...BIEN }, 2026).loyer_du, 1027, 'et le rendement du logement quitté les compte');
  // Entré un 1er du mois : la veille est du mois d'avant.
  const net1 = monter({ locataires: [{ ...LOC, bien_id: 'x', date_entree: '2026-11-01' }], loyers: [...la, ...ici] });
  assert.deepEqual(net1.dus(), ['b 10/2026 Durand 750', 'x 12/2026 Durand 750']);
  // Tout juste rattaché par un achat, avec la date de l'autre logement : on ne tait pas ses dettes là-dessus.
  const achat = monter({ locataires: [{ ...LOC, bien_id: 'x' }], loyers: la });
  assert.deepEqual(achat.dus().filter(d => d.startsWith('b')), ['b 10/2026 Durand 750', 'b 11/2026 Durand 350', 'b 12/2026 Durand 750']);
});

test('un mois partagé se réclame à celui que le loyer nomme, jamais à son successeur', () => {
  const part = { ...LOC, statut: 'Sorti', date_sortie: '2026-12-02' }, entre = { ...LOC, id: 'n', nom: 'Morel', date_entree: '2026-12-03', loyer_bail_hc: 980 };
  // Le plus récent d'abord, comme la base les rend.
  const a = monter({ locataires: [entre, part], loyers: an(11, { 12: { loyer_du: 45, charges_dues: 3 } }) });
  assert.deepEqual(a.dus(), ['b 12/2026 Durand 48']);
  assert.deepEqual(a.attendus()[0], 'b 12 Durand 48');
  assert.match(a.carte('l'), /48 € dus · 1 mois échu/);
  assert.match(a.carte('n'), /À jour de ses loyers/);
  // Personne ne couvre ce mois : il garde le nom qu'il porte. Sans nom : celui de l'occupant s'il était là tout le mois ; sinon,
  // c'est la part d'un locataire supprimé, pas la sienne.
  assert.equal(a.ctx.sfLocataireDuLoyer({ locataire_id: null }, 'b', 12, 2026), null);
  assert.equal(a.ctx.sfLocataireDuLoyer({ locataire_id: null }, 'b', 11, 2026).id, 'l');
  assert.equal(monter({ locataires: [{ ...part, date_sortie: '2026-06-30' }] }).ctx.sfLocataireDuLoyer(ligne(12), 'b', 12, 2026).id, 'l');
});

test('ce qui reste à encaisser d’ici un départ parle de ce logement ; l’ancien se lit sur la carte', () => {
  const x = (m, plus) => ligne(m, 2026, { ...RIEN, id: 'x' + m, bien_id: 'x', ...plus });
  const a = monter({ locataires: [{ ...LOC, bien_id: 'x', date_entree: '2026-11-15', statut: 'Préavis', date_sortie: '2026-12-31' }],
    loyers: [ligne(10, 2026, RIEN), ligne(11, 2026, { ...RIEN, loyer_du: 327, charges_dues: 23 }), x(11, { loyer_du: 373, charges_dues: 27 }), x(12)] });
  assert.equal(a.ctx.sfResteAEncaisser(lire(a.ctx, 'allLocataires')[0]), 400 + 750);
  assert.match(a.carte('l'), /2 250 € dus · 3 mois échus/, 'novembre, dans deux logements, est un seul mois');
});

// ─── Un bail qui finit emporte ses loyers à venir ──────────────────────────

test('une sortie avancée écarte les loyers d’après sans les effacer, refait le mois du départ, et ne touche pas à un loyer encaissé', async () => {
  const a = monter({ loyers: an(9, { 12: { statut: 'Payé', montant_encaisse: 700, charges_encaissees: 50 } }) });
  assert.equal(await a.fiche('l', { 'date-sortie': '2026-10-15' }, { statut: 'Sorti' }),
    'Locataire mis à jour · 1 loyer déjà inscrit suit · hors de ce bail, décembre 2026 reste encaissé : vérifiez-le');
  assert.match(a.questions[0], /^D’après cette fiche, Camille Durand ne doit plus un loyer échu : novembre 2026, soit 750 €\. Est-ce bien ça \?/);
  assert.deepEqual(a.loyers(), ['10 D 339+24', '11 D 700+50', '12 D 700+50 €']);
  assert.deepEqual(a.dus(), ['b 10/2026 Durand 363'], 'novembre reste en base, et ne se réclame pas');
  // « Corriger » : rien n'est écrit, et on revient à la date.
  const c = monter(); await c.fiche('l', { 'date-sortie': '2026-10-15' }, { statut: 'Sorti', rep: [false] });
  assert.deepEqual([c.ecrits, c.els.foyer, c.dus().length], [[], 'loc-date-sortie', 3]);
});

test('une date d’entrée retardée : les loyers échus d’avant se demandent, restent en base, et la date remise les rend', async () => {
  const a = monter({ jour: '2027-01-10', loyers: an(10) });
  await a.fiche('l', { 'date-entree': '2027-01-01' });
  assert.match(a.questions[0], /ne doit plus 2 loyers échus : novembre, décembre 2026, soit 1 500 €\. .*Pour un bail renouvelé, gardez sa première date d’entrée/);
  assert.deepEqual([a.loyers().slice(0, 3), a.dus()], [['10 D 700+50 €', '11 D 700+50', '12 D 700+50'], ['b 1/2027 Durand 750']]);
  await a.fiche('l', { 'date-entree': '2024-01-01' });
  assert.deepEqual([a.dus(), a.questions.length], [['b 11/2026 Durand 750', 'b 12/2026 Durand 750', 'b 1/2027 Durand 750'], 0], 'la date remise, ils sont réclamés de nouveau');
  // Témoin : pas encore échu, un mois d'avant l'entrée s'écarte sans question.
  const t = monter({ jour: '2026-10-20', loyers: an(10) });
  await t.fiche('l', { 'date-entree': '2026-12-01' });
  assert.deepEqual([t.questions, t.loyers(), t.attendus().map(x => x.split(' ')[1])], [[], ['10 D 700+50 €', '11 D 700+50', '12 D 700+50'], ['12']]);
});

test('un départ d’avant cette version se lit juste sans rien écrire ; un téléphone corrigé ne lit même pas la base', async () => {
  const a = monter({ locataires: [{ ...LOC, statut: 'Sorti', date_sortie: '2026-10-31' }], loyers: an(9) });
  a.ctx.sfRangerLoyers();
  assert.deepEqual([a.dus(), a.loyers().length], [['b 10/2026 Durand 750'], 3]);
  for (const x of [a, monter({ loyers: an(10) })]) {
    await x.fiche('l', { tel: '0600000000' });
    assert.deepEqual([x.lectures(), x.ecrits], [0, ['update locataires']]);
  }
});

test('une date corrigée deux fois : le loyer qui revient dans le bail reprend le montant du bail', async () => {
  const a = monter({ locataires: [{ ...LOC, date_entree: '2026-11-01' }], loyers: [ligne(11, 2026, RIEN), ligne(12, 2026, RIEN)] });
  await a.fiche('l', { 'date-entree': '2026-12-05' });
  assert.deepEqual(a.loyers(), ['11 D 700+50', '12 D 610+44'], 'novembre, échu, reste tel quel');
  await a.fiche('l', { 'date-entree': '2026-11-15' });
  assert.deepEqual(a.loyers(), ['11 D 373+27', '12 D 700+50']);
});

// ─── Un déménagement ───────────────────────────────────────────────────────

test('déménager : le mois du départ au prorata de l’ANCIEN loyer, les suivants écartés, les dettes d’avant gardées', async () => {
  const a = monter(), la = () => { a.ctx.sfRangerLoyers(); return Array.from(lire(a.ctx, 'allLoyers').filter(l => l.bien_id === 'b' && l.mois >= 10).sort((p, q) => p.mois - q.mois), l => `${l.mois} D ${l.loyer_du}+${l.charges_dues}`); };
  assert.equal(await a.fiche('l', { ...PARIS, loyer: '980' }, { rep: [true, false] }), 'Locataire mis à jour · 2 loyers générés');
  assert.match(a.questions[0], /ne doit plus un loyer échu de « T2 Lyon » : décembre 2026/);
  assert.deepEqual([a.loyers('b'), a.loyers('x')], [['10 D 700+50', '11 D 327+23', '12 D 700+50'], ['11 D 523+27', '12 D 980+50']]);
  assert.equal(a.T.loyers_mensuels.find(l => l.bien_id === 'b' && l.mois === 11).notes, 'Prorata loi 1989 : 14/30 jours');
  // Chaque correction ensuite garde octobre dû, une seule fois, et le prorata de là-bas au loyer de là-bas.
  const etapes = [[{ tel: '0611' }, ['10 D 700+50', '11 D 327+23']], [{ loyer: '990' }, ['10 D 700+50', '11 D 327+23']], [{ 'date-entree': '2026-11-20' }, ['10 D 700+50', '11 D 443+32']],
    [{ 'date-entree': '2026-11-01' }, ['10 D 700+50']], [{ 'date-entree': '2026-12-05' }, ['10 D 700+50', '11 D 700+50', '12 D 90+6']], [{ 'date-entree': '2026-11-15' }, ['10 D 700+50', '11 D 327+23']]];
  for (const [champs, attendu] of etapes) { await a.fiche('l', champs, { rep: [true, true] }); assert.deepEqual(la(), attendu, JSON.stringify(champs)); assert.equal(a.dus().filter(d => d === 'b 10/2026 Durand 750').length, 1); }
});

test('déménagement enregistré d’avance : l’ancien logement jusqu’à la veille, le nouveau l’année venue', async () => {
  const a = monter({ loyers: an(12) });
  assert.equal(await a.fiche('l', { bien: 'x', 'date-entree': '2027-02-15' }), 'Locataire mis à jour · ses loyers commenceront en février 2027 · 2 loyers ajoutés pour « T2 Lyon », jusqu’au départ');
  assert.deepEqual(a.loyers('b', 12), ['12 D 700+50 €', '1/2027 D 700+50', '2/2027 D 350+25']);
  const b = monter({ jour: '2027-03-10', locataires: a.T.locataires, loyers: a.T.loyers_mensuels });
  assert.equal(await b.ctx.sfInscrireLoyers(), 11);
  assert.deepEqual(b.dus(), ['b 1/2027 Durand 750', 'b 2/2027 Durand 375', 'x 2/2027 Durand 375', 'x 3/2027 Durand 750']);
  // En janvier, l'ancien loyer s'attend encore de lui.
  const c = monter({ jour: '2027-01-02', locataires: a.T.locataires, loyers: a.T.loyers_mensuels });
  assert.deepEqual(c.attendus().slice(0, 3).sort(), ['b 1 Durand 750', 'b 2 Durand 375', 'x 2 Durand 375']);
});

test('un congé déjà enregistré dans l’ancien logement ne se prolonge pas jusqu’à l’entrée dans le nouveau', async () => {
  const a = monter({ locataires: [{ ...LOC, statut: 'Préavis', date_conge_recu: '2026-10-01', preavis_mois: 3, date_sortie: '2026-12-31' }], loyers: an(12) });
  await a.fiche('l', { bien: 'x', 'date-entree': '2027-02-01' }, { statut: 'Actif' });
  assert.deepEqual(a.loyers('b', 12), ['12 D 700+50 €']);
});

test('parti avant d’être entré : refusé, rien n’est écrit', async () => {
  // Le préavis de l'ancien logement, gardé en changeant de bien : aucun loyer d'ici ne se serait inscrit.
  const a = monter({ locataires: [{ ...LOC, statut: 'Préavis', date_sortie: '2026-11-30' }], loyers: an(11).slice(0, 11) });
  assert.match(await a.fiche('l', { bien: 'x', 'date-entree': '2026-12-01' }), /^La date de sortie est avant la date d’entrée : corrigez l’une des deux$/);
  assert.deepEqual([a.ecrits, a.els.foyer], [[], 'loc-date-sortie']);
  assert.match(await a.fiche('l', { bien: 'x', 'date-entree': '2026-12-01' }, { statut: 'Actif' }), /1 loyer généré/, 'témoin : le départ retiré, tout s’inscrit');
});

test('l’ancien occupé par un autre depuis : rien ne s’inscrit à sa place', async () => {
  const a = monter({ loyers: an(12) });
  a.T.loyers_mensuels.push({ ...ligne(1, 2027, RIEN), locataire_id: 'n', user_id: 'u1' }); a.memoire();
  await a.fiche('l', { bien: 'x', 'date-entree': '2027-02-01' });
  assert.deepEqual(a.loyers('b', 12), ['12 D 700+50 €', '1/2027 n 700+50']);
});

test('de retour le lendemain dans l’ancien logement : tout revient, dette comprise', async () => {
  const a = monter();
  await a.fiche('l', PARIS, { rep: [true, false] });
  await a.fiche('l', { bien: 'b', 'date-entree': '2024-01-01' }, { rep: [true] });
  assert.match(a.questions[0], /ne doit plus 2 loyers échus de « T3 Paris »/);
  assert.deepEqual([a.loyers('b'), a.dus()], [['10 D 700+50', '11 D 700+50', '12 D 700+50'], ['b 10/2026 Durand 750', 'b 11/2026 Durand 750', 'b 12/2026 Durand 750']]);
});

test('détaché de tout bien : les loyers à venir s’écartent pour de bon, ce qui est échu reste dû', async () => {
  const a = monter({ jour: '2026-11-20' });
  assert.equal(await a.fiche('l', { bien: '' }), 'Locataire mis à jour');
  const dus = ['b 10/2026 Durand 750', 'b 11/2026 Durand 750'];
  assert.deepEqual([a.loyers().length, a.dus(), a.T.loyers_mensuels.find(l => l.mois === 12).notes], [3, dus, 'Hors du bail']);
  const tard = monter({ jour: '2027-01-20', locataires: a.T.locataires, loyers: a.T.loyers_mensuels }); tard.ctx.sfRangerLoyers();
  assert.deepEqual(tard.dus(), dus, 'décembre venu, il ne se réclame toujours pas');
  // Rattaché de nouveau : la marque s'efface, et décembre revient.
  await a.fiche('l', { bien: 'b' });
  assert.equal(a.T.loyers_mensuels.find(l => l.mois === 12).notes, null);
});

test('le bien change, pas la date : la question se pose avant toute écriture, si des loyers échus allaient se taire', async () => {
  const a = monter();
  await a.fiche('l', { bien: 'x' }, { rep: [false] });
  assert.match(a.questions[0], /^D’après cette fiche, Camille Durand ne doit plus 3 loyers échus de « T2 Lyon » : octobre, novembre, décembre 2026, soit 2 250 €\. .*Pour un déménagement, indiquez le jour de son arrivée/);
  assert.deepEqual([a.ecrits, a.els.foyer, a.loyers().length], [[], 'loc-date-entree', 3], '« Corriger » : on revient à la date, rien n’est écrit');
  await a.fiche('l', { bien: 'x' }, { rep: [true, false] });
  assert.deepEqual([a.loyers('b', 1).length, a.loyers('x', 1).length, a.dus().filter(d => d[0] === 'b')], [12, 12, []], 'erreur de bien : tout reste en base, rien ne s’y réclame plus');
  // Un reste dû compte aussi ; rien de dû, aucune question.
  const p = monter({ loyers: an(12, { 11: { statut: 'Partiel', montant_encaisse: 400, charges_encaissees: 0 } }) });
  await p.fiche('l', { bien: 'x' }, { rep: [false] }); assert.match(p.questions[0], /ne doit plus un loyer échu de « T2 Lyon » : novembre 2026, soit 350 €/);
  const s = monter({ loyers: an(12) }); await s.fiche('l', { bien: 'x' }, { rep: [false] }); assert.doesNotMatch(s.questions.join(), /ne doit plus/);
});

// ─── Un successeur ─────────────────────────────────────────────────────────

test('le successeur a ses loyers, à son nom et à son montant ; l’ancien sort la veille', async () => {
  const a = monter();
  assert.equal(await succession(a), 'Locataire créé · 2 loyers générés');
  assert.match(a.questions[0], /^Marquer Camille Durand comme « Sorti » le 31\/10\/2026, pour activer ce nouveau locataire \? .* Ses loyers d’après \(novembre, décembre 2026\), pas encore encaissés, passent au nouveau bail, à son nom et à son montant\.$/);
  assert.deepEqual([a.loc('l').statut, a.loc('l').date_sortie, a.loyers()], ['Sorti', '2026-10-31', ['10 D 700+50', '11 M 980+0', '12 M 980+0']]);
  assert.deepEqual(a.dus(), ['b 10/2026 Durand 750', 'b 11/2026 Morel 980', 'b 12/2026 Morel 980']);
  // Une date de sortie déjà posée ne change pas.
  const d = monter({ locataires: [{ ...LOC, statut: 'Préavis', date_sortie: '2026-10-20' }] });
  await succession(d); assert.match(d.questions[0], /le 20\/10\/2026/); assert.equal(d.loc('l').date_sortie, '2026-10-20');
});

test('entré au milieu du mois, ou un mois déjà encaissé : l’ancien garde son loyer, et la question le dit', async () => {
  const a = monter({ loyers: an(10) });
  await succession(a, { 'date-entree': '2026-11-15' });
  assert.deepEqual(a.loyers(), ['10 D 700+50 €', '11 D 327+23', '12 M 980+0']);
  assert.match(a.questions[0], /Le mois du changement \(novembre 2026\) reste à son nom, jusqu’à sa sortie : un bien n’a qu’un loyer par mois/);
  const p = monter({ loyers: an(11) });
  assert.match(await succession(p), /hors de ce bail, novembre 2026 reste encaissé : vérifiez-le$/);
  assert.match(p.questions[0], /Déjà encaissé à son nom : novembre 2026\./);
  assert.deepEqual(p.loyers(), ['10 D 700+50 €', '11 D 700+50 €', '12 M 980+0']);
});

test('entré le même jour que l’occupant, ou avant : refusé, rien n’est écrit', async () => {
  for (const entree of ['2024-01-01', '2023-05-01']) {
    const a = monter();
    assert.match(await succession(a, { 'date-entree': entree }), /^Camille Durand occupe ce bien depuis le 01\/01\/2024/);
    assert.deepEqual([a.ecrits, a.els.foyer, a.questions], [[], 'loc-date-entree', []]);
  }
  const sans = monter({ locataires: [{ ...LOC, date_entree: null }] });
  await succession(sans); assert.equal(sans.loc('l').date_sortie, '2026-10-31', 'sans date d’entrée, on ne peut pas refuser');
});

test('une coupure à n’importe quelle étape de la succession : un second appui termine, sans doublon', async () => {
  const fin = ['10 D 700+50 €', '11 M 980+0', '12 M 980+0'];
  // 1 : la sortie de l'ancien ; 2 : la fiche du nouveau ; 3 et 4 : ses loyers, la fenêtre est alors refermée.
  for (let k = 1; k <= 4; k++) {
    const a = monter({ loyers: an(10) }); console.error = () => {};
    a.ouvrir(null, 'b'); a.remplir(SUIVANT); a.statut('Actif'); a.reponses.push(true, false); a.couper(k);
    await a.ctx.saveLocataire();
    assert.ok(a.notifs[0][1] && a.els['adm-modal-save'].disabled === false, `étape ${k} : ${a.notifs[0][0]}`);
    if (k > 1) assert.match(a.notifs[0][0], /enregistrez de nouveau/);
    a.couper(0); a.reponses.length = 0; a.reponses.push(...(k < 2 ? [true, false] : [false]));
    if (k < 3) await a.ctx.saveLocataire(); else await a.fiche(a.loc('Morel').id, {}, { rep: [false] });
    assert.deepEqual([a.loyers(), a.T.locataires.length, a.loc('l').date_sortie], [fin, 2, '2026-10-31'], `étape ${k}`);
  }
  // Deux appuis pendant la question : un seul nouveau locataire.
  const d = monter({ loyers: an(10) }); d.ouvrir(null, 'b'); d.remplir(SUIVANT); d.statut('Actif'); d.reponses.push(true, true, false, false);
  await Promise.all([d.ctx.saveLocataire(), d.ctx.saveLocataire()]);
  assert.deepEqual([d.loyers(), d.T.locataires.length], [fin, 2]);
});

test('l’inscription automatique ne change rien aux loyers qu’un geste vient d’écarter', async () => {
  // Elle tourne pendant la question des loyers passés, avant que les locataires soient relus.
  const a = monter(); a.pendant = () => a.ctx.sfInscrireLoyers();
  await a.fiche('l', PARIS, { rep: [true, false] });
  assert.deepEqual([a.loyers('b'), a.dus().filter(d => d[0] === 'b')], [['10 D 700+50', '11 D 327+23', '12 D 700+50'], ['b 10/2026 Durand 750', 'b 11/2026 Durand 350']]);
  // Elle court déjà quand on enregistre : on l'attend, et ce qu'elle a posé s'écarte.
  const b = monter({ jour: '2027-01-10', loyers: an(12) }); b.ouvrir('l'); b.remplir({ 'date-sortie': '2026-12-31' }); b.statut('Sorti');
  b.ctx.__BANC.latence = 40; const encours = b.ctx.sfInscrireLoyers(); await new Promise(ok => setImmediate(ok)); b.ctx.__BANC.latence = 0;   // sa réponse tarde
  await b.ctx.saveLocataire(); await encours; await b.ctx.sfInscrireLoyers();
  b.ctx.sfRangerLoyers();
  assert.deepEqual([b.dus(), b.attendus()], [[], []]);
});

// ─── Un loyer que plus aucun bail ne porte ─────────────────────────────────

test('un loyer sans nom passe au bail qui couvre tout le mois ; pas celui d’un inconnu, ni de l’argent reçu, ni un loyer pointé ailleurs', async () => {
  const sans = (plus, locataires = []) => monter({ locataires, loyers: an(10, { 11: { locataire_id: null, ...plus }, 12: { locataire_id: null } }) });
  const libre = sans({ notes: 'Promis lundi' });
  assert.equal(await succession(libre, {}, [true]), 'Locataire créé · 2 loyers générés');
  assert.match(libre.questions[0], /1 loyer de 2026 est déjà échu/, 'et il se demande, comme les autres');
  assert.deepEqual(libre.loyers().slice(1), ['11 M 980+0 €', '12 M 980+0']);
  assert.match(libre.T.loyers_mensuels.find(l => l.mois === 11).notes, /^Promis lundi · Encaissé avant/);
  // Laissé par un départ d'avant cette version.
  const reste = sans({ locataire_id: 'l' }, [{ ...LOC, statut: 'Sorti', date_sortie: '2026-10-31' }]);
  await succession(reste, {}, [false]); assert.equal(reste.loyers()[1], '11 M 980+0');
  for (const [plus, attendu] of [[{ locataire_id: 'inconnu' }, '11 inconnu 700+50'], [{ statut: 'Impayé' }, '11 M 980+0 €'], [{ montant_encaisse: 200 }, '11 ? 700+50']]) {
    const a = sans(plus); await succession(a, {}, [true]);
    assert.deepEqual(a.loyers().slice(1), [attendu, '12 M 980+0'], JSON.stringify(plus));
  }
  // Couvert en partie seulement : c'est la part du locataire supprimé, elle se réclame sans son nom, et pas au nouveau.
  const part = sans({}); await succession(part, { 'date-entree': '2026-11-15' }, [false]);
  assert.deepEqual([part.loyers().slice(1), part.dus()], [['11 ? 700+50', '12 M 980+0'], ['b 11/2026 ? 750', 'b 12/2026 Morel 980']]);
  // Pointé sur un autre appareil depuis l'ouverture de la page : il ne bouge pas, et le nombre annoncé est juste.
  const p = sans({}); Object.assign(p.T.loyers_mensuels.find(l => l.mois === 11), { statut: 'Payé', montant_encaisse: 700 });
  assert.equal(await succession(p, {}, [true]), 'Locataire créé · 1 loyer généré');
  assert.equal(p.loyers()[1], '11 ? 700+50 €');
});

test('supprimer un locataire garde l’encaissé et l’échu, et emporte ses loyers à venir', async () => {
  const a = monter({ locataires: [{ ...LOC, jour_paiement: 20 }], loyers: an(10) });
  a.ouvrir('l'); await a.ctx.deleteLocataire();
  assert.match(a.questions[0], /Camille Durand doit encore 750 € : novembre 2026 \(non pointé\)\. Ce qu’il doit restera réclamé, mais sans son nom\. Pour garder son nom, indiquez plutôt qu’il est « Sorti »/);
  assert.deepEqual([a.loyers().map(l => l.split(' ')[0]), a.T.locataires.length, a.dus()], [['10', '11'], 0, ['b 11/2026 ? 750']]);
  assert.deepEqual(a.ecrits, ['delete loyers_mensuels', 'delete locataires'], 'les loyers d’abord');
  // Ce que son bail ne couvrait plus part aussi : sans nom, il se réclamerait à un inconnu. À jour, la question ne parle pas de dette.
  const s = monter({ locataires: [{ ...LOC, statut: 'Sorti', date_sortie: '2026-10-31' }], loyers: an(10) }); s.ctx.sfRangerLoyers();
  s.ouvrir('l'); await s.ctx.deleteLocataire();
  assert.deepEqual([s.loyers(), s.dus()], [['10 ? 700+50 €'], []]);
  assert.doesNotMatch(s.questions[0], /doit encore/);
});

// ─── Annuler un départ depuis la fiche ─────────────────────────────────────

const PREAVIS = { ...LOC, statut: 'Préavis', date_conge_recu: '2026-08-15', preavis_mois: 3, date_sortie: '2026-11-15' };

test('d’un départ vers « Actif », la date de sortie se vide à l’écran ; revenir la remet ; une date retapée se garde', () => {
  const a = monter({ locataires: [PREAVIS] }), vu = () => [a.els['loc-date-sortie'].value, a.els['loc-sortie-dit'].hidden];
  a.ouvrir('l'); assert.deepEqual(vu(), ['2026-11-15', true]);
  a.statut('Actif'); assert.deepEqual(vu(), ['', false]);
  assert.match(net(a.els['loc-sortie-dit'].textContent), /^La date de sortie, le 15 novembre 2026, est retirée : le bail continue, ses loyers aussi\./);
  a.statut('Sorti'); assert.deepEqual(vu(), ['2026-11-15', true]);
  a.statut('Candidat'); a.remplir({ 'date-sortie': '2027-06-30' }); a.statut('Préavis'); assert.equal(vu()[0], '2027-06-30');
  // La fiche suivante n'hérite de rien, et un « Actif » qui connaît sa sortie la garde.
  a.statut('Actif'); injecter(a.ctx, { allLocataires: [{ ...LOC, date_sortie: '2027-06-30' }] }); a.ouvrir('l');
  a.statut('Candidat'); assert.deepEqual(vu(), ['2027-06-30', true]);
});

test('annuler un départ par la fiche fait exactement ce que fait le bouton, même en janvier, et sans question', async () => {
  const loyers = [...an(10).slice(0, 10), ligne(11, 2026, { ...RIEN, loyer_du: 350, charges_dues: 25, notes: 'Prorata loi 1989 : 15/30 jours' })];
  for (const [jour, nb] of [['2026-12-10', 3], ['2027-01-10', 15]]) {
    const bouton = monter({ jour, locataires: [PREAVIS], loyers }); await bouton.ctx.sfCongeRevoquer('l');
    const fiche = monter({ jour, locataires: [PREAVIS], loyers }); await fiche.fiche('l', {}, { statut: 'Actif', rep: [false] });
    assert.deepEqual([fiche.questions, fiche.loyers().length], [[], nb], jour);
    assert.deepEqual([fiche.loyers(), fiche.dus()], [bouton.loyers(), bouton.dus()], jour);
    for (const k of ['statut', 'date_sortie', 'date_conge_recu', 'preavis_mois']) assert.equal(fiche.loc('l')[k], bouton.loc('l')[k], k);
  }
  // Un ancien locataire noté pour mémoire, sans aucun loyer : la question des loyers passés se pose, elle.
  const m = monter({ locataires: [{ ...LOC, statut: 'Sorti', date_entree: '2026-03-01', date_sortie: '2026-08-31' }], loyers: [] });
  await m.fiche('l', {}, { statut: 'Actif', rep: [true] });
  assert.match(m.questions[0], /9 loyers de 2026 sont déjà échus/);
});

// ─── Un loyer oublié ───────────────────────────────────────────────────────

test('sans loyer connu, rien ne s’inscrit ni ne se réclame, et l’écran dit quoi faire', async () => {
  for (const charges of ['', '60']) {
    const a = monter({ locataires: [], loyers: [] });
    assert.equal(await succession(a, { 'date-entree': '2026-01-01', loyer: '', charges }), 'Locataire créé · indiquez son loyer pour que ses échéances s’inscrivent');
    assert.deepEqual([a.T.loyers_mensuels, a.questions, a.dus(), a.attendus(), await a.ctx.sfInscrireLoyers()], [[], [], [], [], 0], `charges « ${charges} »`);
    assert.match(a.carte('Morel'), /Indiquez son loyer pour suivre ses échéances/); assert.doesNotMatch(a.carte('Morel'), /À jour|par mois/);
    const cellule = a.ctx.mfSuiviCelluleLoyer(lire(a.ctx, 'allBiens')[0], 11, 2026);
    assert.match(cellule, />—<\/td>$/); assert.match(cellule, /onclick="mfOpenEncaissementPopup\(event,'b',11,2026\)"/);
    await a.ctx.sfPointerLoyer('b', 12, 2026);
    assert.deepEqual([a.notifs.at(-1), a.T.loyers_mensuels.length], [['Indiquez d’abord son loyer sur sa fiche', true], 0], 'pointer inscrirait « payé 0 € »');
  }
  assert.match(monter().carte('l'), /750 € par mois, charges comprises/, 'témoin');
});

test('le loyer ajouté ensuite : la question dit le montant, et les mois se créent à ce montant', async () => {
  const a = monter({ locataires: [{ ...LOC, loyer_bail_hc: 0, charges_bail: 0 }], loyers: [] });
  assert.equal(await a.fiche('l', { loyer: '800', charges: '60' }), 'Locataire mis à jour · 12 loyers générés');
  assert.match(a.questions[0], /11 loyers de 2026 sont déjà échus\. Chacun est de 860 €, charges comprises\. Les avez-vous encaissés \?/);
  assert.deepEqual([a.questions.length, a.loyers('b', 11)], [1, ['11 D 800+60 €', '12 D 800+60']]);
});

test('effacer le loyer d’un occupant est refusé ; une location saisonnière n’en a pas besoin', async () => {
  const a = monter();
  assert.match(await a.fiche('l', { loyer: '' }), /^Indiquez son loyer : sans lui, ses échéances s’arrêtent\./);
  assert.deepEqual([a.ecrits, a.els.foyer, a.questions], [[], 'loc-loyer', []]);
  const s = monter({ locataires: [{ ...LOC, type_bail: 'Saisonnier', loyer_bail_hc: 0, charges_bail: 0 }], loyers: [] });
  assert.equal(await s.fiche('l', { tel: '06' }), 'Locataire mis à jour · aucun nouveau loyer à générer');
  assert.doesNotMatch(s.carte('l'), /Indiquez son loyer|À jour/);
});

test('« Payé intégralement » d’un loyer inconnu est refusé ; la recette se note en « Partiel »', async () => {
  const a = monter({ locataires: [{ ...LOC, type_bail: 'Saisonnier', loyer_bail_hc: 0, charges_bail: 0 }], loyers: [] });
  const confirmer = async (statut, montant) => {
    Object.assign(a.els, { 'mfs-popup': { dataset: { bienId: 'b', mois: '12', annee: '2026', loyerId: '' }, querySelector: () => ({ value: statut }), classList: { remove() {} } }, 'enc-montant': { value: montant }, 'enc-date': { value: '2026-12-08' }, 'enc-notes': { value: '' } });
    await a.ctx.mfPopupConfirm(); return a.notifs.at(-1);
  };
  assert.deepEqual([await confirmer('Payé', ''), a.T.loyers_mensuels.length], [['Son loyer n’est pas connu : choisissez « Partiel » et indiquez la somme reçue', true], 0]);
  await confirmer('Partiel', '860');
  assert.deepEqual([a.T.loyers_mensuels[0].montant_encaisse, a.dus(), a.ctx.mfReelExercice(BIEN, 2026).loyer_encaisse], [860, [], 860]);
});

test('la question des loyers passés dit le montant avant la réponse', () => {
  const { ctx } = monter(), dit = (sommes, bien = BIEN) => net(ctx.sfLoyersPassesTexte(LOC, sommes.map(([l, c], i) => ({ mois: i + 1, annee: 2026, loyer_du: l, charges_dues: c })), bien).question).replace(/^.*?échus?( \(.*?\))?\. /, '');
  assert.equal(dit([[800, 60], [800, 60]]), 'Chacun est de 860 €, charges comprises.');
  assert.equal(dit([[800, 0], [800, 0]]), 'Chacun est de 800 €, sans charges.');
  assert.equal(dit([[800, 60]]), 'Il est de 860 €, charges comprises.');
  assert.equal(dit([[413.5, 31], [800, 60]]), 'Ils font 1 304,50 € en tout, charges comprises.');
  assert.equal(dit([[516, 39], [800, 60]], { ...BIEN, date_achat: '2026-01-12' }), 'Ils font 1 415 € en tout, charges comprises.');
});

// ─── Ce qu'un locataire parti doit encore ──────────────────────────────────

test('un locataire sorti qui doit encore : sa carte, « Baux qui se terminent » et la fenêtre de son dépôt le disent', () => {
  const parti = { ...LOC, statut: 'Sorti', date_sortie: '2026-11-30', date_remise_cles: '2026-11-30', edl_sortie_conforme: true };
  const loyers = [...an(9).slice(0, 9), ligne(10, 2026, { statut: 'Partiel', montant_encaisse: 200, charges_encaissees: 0 }), ligne(11, 2026, RIEN)];
  const dette = /Camille Durand doit encore 1 300 € : octobre 2026 \(payé en partie\), novembre 2026 \(non pointé\)\./;
  const a = monter({ locataires: [parti], loyers });
  assert.match(a.carte('l'), /1 300 € dus · 2 mois échus/);
  const page = () => { const e = { innerHTML: '' }; a.ctx.renderMfLocataires(e); return net(/<ul class="sfx-fins">[\s\S]*?<\/ul>/.exec(e.innerHTML)[0]); };
  assert.match(page(), dette);
  a.ctx.sfDepotRendu('l');
  const depot = net(a.els['detail-content'].innerHTML);
  assert.match(depot, dette); assert.match(depot, /Retenu : 0 € 700 € rendus au locataire/, 'dit, jamais retenu d’office');
  // Un préavis compte déjà ses arriérés ; à jour, rien ne se dit.
  injecter(a.ctx, { allLocataires: [{ ...parti, statut: 'Préavis', date_sortie: '2026-12-31' }] });
  assert.match(page(), /1 300 € restent|2 050 € restent/); assert.doesNotMatch(page(), /doit encore/);
  const ok = monter({ locataires: [parti], loyers: an(11).slice(0, 11) });
  ok.ctx.sfDepotRendu('l'); assert.doesNotMatch(net(ok.els['detail-content'].innerHTML), /doit encore/); assert.doesNotMatch(ok.carte('l'), /dus|À jour/);
});

// ─── À l'achat ─────────────────────────────────────────────────────────────

test('acheter avec un locataire en préavis ailleurs : ce départ était celui de l’autre logement', async () => {
  const PRO = { ...AUTRE, statut: 'Compromis signé', mode_detention: null };
  const acheter = async a => { injecter(a.ctx, { bdAcq: { mode: 'acquisition', bienId: 'x', vue: 'gestion', detention: 'propre', prix: 1e5, date: '2026-12-01', locChoix: 'existant', locId: 'l', passes: null } }); await a.ctx.bdAcqConfirmer(); return net(a.ctx.bdAcqVueSucces(lire(a.ctx, 'allBiens').find(b => b.id === 'x')).corps); };
  const a = monter({ biens: [BIEN, PRO], locataires: [{ ...PREAVIS, date_sortie: '2026-11-30' }], loyers: an(9).slice(0, 11) });
  await acheter(a);
  assert.deepEqual(['statut', 'date_sortie', 'date_conge_recu', 'preavis_mois'].map(k => a.loc('l')[k]), ['Actif', null, null, null]);
  await a.fiche('l', { 'date-entree': '2026-12-01' });
  assert.deepEqual([a.loyers('x'), a.dus()], [['12 D 700+50'], ['b 10/2026 Durand 750', 'b 11/2026 Durand 750', 'x 12/2026 Durand 750']]);
  // Sans loyer : rien ne s'inscrit, et la fenêtre envoie vers sa fiche.
  const s = monter({ biens: [BIEN, PRO], locataires: [{ ...LOC, bien_id: null, loyer_bail_hc: 0, charges_bail: 0 }], loyers: [] });
  assert.match(await acheter(s), /Le loyer de ce locataire n’est pas indiqué : renseignez-le .* Ouvrir sa fiche$/);
  assert.deepEqual(s.T.loyers_mensuels, []);
});
