/* CE QUE STONEFOLIO SAIT DÉJÀ NE SE REDEMANDE PAS (THO-197, lot 2, v=135).
   Le crible du 26/12/2026 a trouvé des formulaires qui partaient de zéro : le loyer de la fiche pour un
   locataire, l'adresse et les travaux pour une visite, la taxe foncière pour une charge, l'agence pour
   l'annuaire, les revenus des associés et l'apport pour un crédit. Et sept informations sur le candidat
   que rien ne lit. Validé PAR MUTATION. À l'écran : banc/deja-su.mjs. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { charger, injecter, lire } = require('./charger-app.js');

const json = x => JSON.parse(JSON.stringify(x));
const plat = h => String(h).replace(/<[^>]+>/g, ' ').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,])/g, '$1').trim();
const JOUR = new Date(2026, 11, 26, 12);
const BIEN = { id: 'b', titre: 'T2 Rennes', ville: 'Rennes', code_postal: '35000', statut: 'Acheté', mode_detention: 'propre', sci_id: null, type_bien: 'T2',
  prix_affiche: 150000, frais_notaire: 10500, travaux: 3800, loyer_en_etat: 900, charges_locataire_etat: 40, charge_copro: 100, taxe_fonciere: 70, assurance_logement: 15,
  adresse: null, dpe_classe: null, dpe_non_soumis: null, dpe_origine: null, date_achat: null, prix_achat: null, intermediaire: null, telephone: null, mail: null, is_test: false };
const BAIL = { id: 'l', bien_id: 'b', nom: 'Exemple', statut: 'Actif', type_bail: 'Vide', date_entree: '2026-01-01', loyer_bail_hc: 750, charges_bail: 60 };

// Un faux élément : ce que le code en lit et en change, rien de plus.
function el(value = '', plus = {}) {
  return { value, checked: false, hidden: false, isConnected: true, dataset: {}, style: {}, textContent: '', innerHTML: '', attributs: {}, classList: { add() {}, remove() {}, toggle() {} },
    setAttribute(k, v) { this.attributs[k] = v; }, removeAttribute(k) { delete this.attributs[k]; }, focus() { this.foyer = true; }, closest: () => null,
    querySelectorAll: () => [], querySelector: () => null, addEventListener() {}, dispatchEvent(e) { (this.evenements = this.evenements || []).push(e.type); }, appendChild() {}, ...plus };
}
function app({ biens = [BIEN], locataires = [], champs = {}, lecture = {}, plus = {}, refus = false } = {}) {
  const ctx = charger({ maintenant: JOUR }), ecrits = [], notifs = [], questions = [];
  ctx.Event = class { constructor(type) { this.type = type; } };
  injecter(ctx, { currentUser: { id: 'u', email: 'moi@exemple.fr' }, currentProfile: { role: 'user', first_name: 'Alex', last_name: 'Exemple' }, sfBiensCharges: true,
    allBiens: biens.map(b => ({ ...b })), allLocataires: locataires, allLoyers: [], allCharges: [], allChargesSaisies: [], allSCI: [], allContacts: [], sfContactsLus: true, ...plus });
  lire(ctx, 'db').from = table => {
    let ecrit = null;
    const q = new Proxy(function () {}, { get: (_, p) => {
      if (p === 'then') return res => Promise.resolve(ecrit && refus ? { data: null, error: { message: 'refus' } }
        : { data: ecrit ? [{ id: 'x', user_id: 'u' }] : lecture[table] ?? [], error: null }).then(res);
      return (...a) => { if (['insert', 'update'].includes(p)) { ecrit = p; ecrits.push([p, table, json(a[0])]); } return q; };
    } });
    return q;
  };
  const els = Object.fromEntries(Object.entries(champs).map(([k, v]) => [k, typeof v === 'object' ? el('', v) : el(v)]));
  ctx.document.getElementById = id => els[id] || null;
  ctx.showNotif = (m, e) => notifs.push([m, !!e]);
  ctx.sfConfirmer = async q => { questions.push(q); return ctx.reponse ?? true; };
  return { ctx, els, ecrits, notifs, questions, bien: () => lire(ctx, 'allBiens')[0] };
}

// ─── Le mécanisme commun ───────────────────────────────────────────────────

test('une valeur connue remplit un champ vide et dit d’où elle vient ; une saisie ne bouge plus', () => {
  const { ctx, els } = app({ champs: { c: '', 'c-dit': { hidden: true } } });
  assert.equal(ctx.sfReprendre('c', 1900, 'D’après la fiche'), true);
  assert.deepEqual([els.c.value, els.c.dataset.propose, els['c-dit'].hidden, els['c-dit'].textContent], ['1\u00a0900', '1', false, 'D’après la fiche']);
  ctx.sfReprendre('c', 1750, 'Une autre fiche');
  assert.equal(els.c.value, '1\u00a0750', 'une proposition en remplace une autre');
  ctx.sfReprendre('c', 0, 'Rien');
  assert.deepEqual([els.c.value, els.c.dataset.propose, els['c-dit'].hidden], ['', undefined, true], 'on ne sait plus rien : la proposition s’en va');
  // Une frappe la fait sienne : la mention disparaît, plus rien ne la remplace.
  ctx.sfReprendre('c', 900, 'D’après la fiche');
  els.c.value = '920';
  ctx.sfFaireSienne({ ...els.c, id: 'c', dataset: els.c.dataset });
  assert.equal(els['c-dit'].hidden, true);
  assert.equal(ctx.sfReprendre('c', 900, 'D’après la fiche'), false);
  assert.equal(els.c.value, '920', 'la saisie a été remplacée');
  assert.equal(ctx.sfReprendre('absent', 1, ''), false, 'un champ absent ne casse rien');
  // L'écouteur est posé en capture : les pages lisent le champ après lui.
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8'), /document\.addEventListener\('input', e => sfFaireSienne\(e\.target\), true\);/);
});

// ─── 10. Un nouveau locataire ──────────────────────────────────────────────

test('un nouveau bail reprend le dernier loyer connu du logement, et dit lequel', () => {
  const { ctx } = app();
  const vu = (bien = {}, locs = [], sauf = null, type = '') => { injecter(ctx, { allLocataires: locs }); const r = ctx.sfLoyerAttendu({ ...BIEN, ...bien }, sauf, type); return r && [r.loyer, r.charges, r.origine]; };
  assert.deepEqual(vu(), [900, 40, 'D’après la fiche du bien']);
  assert.deepEqual(vu({}, [BAIL]), [750, 60, 'Comme le bail en cours']);
  assert.deepEqual(vu({}, [BAIL], 'l'), [900, 40, 'D’après la fiche du bien'], 'un locataire ne se copie pas lui-même');
  const parti = { ...BAIL, id: 'p', statut: 'Sorti', date_sortie: '2026-06-30', loyer_bail_hc: 720 };
  assert.deepEqual(vu({}, [{ ...parti, id: 'vieux', date_sortie: '2024-06-30', loyer_bail_hc: 600 }, parti]), [720, 60, 'Comme le bail précédent'], 'le dernier parti');
  assert.deepEqual(vu({}, [parti, BAIL])[0], 750, 'celui qui y est encore d’abord');
  for (const non of [{ statut: 'Candidat' }, { type_bail: 'Saisonnier' }, { loyer_bail_hc: 0 }]) assert.equal(vu({}, [{ ...BAIL, ...non }])[0], 900, JSON.stringify(non));
  // Le loyer meublé chiffré dans « Après impôt » vaut pour un bail meublé, et lui seul.
  const avec = { fiscalite: { loyer_meuble: 1050 } };
  assert.deepEqual(vu(avec, [], null, 'Meublé'), [1050, 40, 'Le loyer meublé de la fiche du bien']);
  assert.equal(vu(avec, [], null, 'Vide')[0], 900);
  assert.equal(vu({}, [], null, 'Meublé')[0], 900, 'sans loyer meublé, celui de la fiche');
  assert.equal(vu(avec, [BAIL], null, 'Meublé')[0], 1050, 'un bail vide ne dit pas le loyer du meublé qu’on a chiffré');
  assert.equal(vu(avec, [{ ...BAIL, type_bail: 'Meublé' }], null, 'Meublé')[0], 750, 'un bail meublé, si');
  assert.equal(vu({}, [BAIL], null, 'Meublé')[0], 750, 'rien de chiffré : le dernier bail');
  assert.equal(vu({ type_bien: 'Immeuble' }), null, 'la fiche d’un immeuble porte le loyer de tous ses logements');
  assert.equal(vu({ loyer_en_etat: 0 }), null);
  assert.equal(ctx.sfLoyerAttendu(undefined), null);
});

const FENETRE = { 'adm-modal-title': {}, 'adm-modal-del': {}, 'adm-modal-save': {}, 'adm-modal-body': {}, 'adm-modal-overlay': {}, 'loc-bien': 'b', 'loc-type-bail': 'Vide',
  'loc-loyer': '', 'loc-loyer-dit': {}, 'loc-charges': '', 'loc-charges-dit': {}, 'loc-depot': '', 'loc-depot-max': {}, 'loc-dossier-dit': {} };

test('la fenêtre reprend loyer et charges pour un nouveau locataire, jamais en ouvrant une fiche existante', () => {
  const neuf = app({ champs: FENETRE });
  neuf.ctx.openLocataireModal(null, 'b');
  assert.deepEqual([neuf.els['loc-loyer'].value, neuf.els['loc-charges'].value, neuf.els['loc-loyer-dit'].textContent], ['900', '40', 'D’après la fiche du bien']);
  // Un téléphone à corriger sur un bail sans loyer : l'enregistrer n'écrit pas un loyer que personne n'a dit.
  const existant = app({ champs: FENETRE, locataires: [{ ...BAIL, loyer_bail_hc: 0, charges_bail: 0 }] });
  existant.ctx.openLocataireModal('l');
  assert.deepEqual([existant.els['loc-loyer'].value, existant.els['loc-charges'].value], ['', '']);
  // Un bail meublé change l'origine du loyer, pas celle des charges.
  injecter(neuf.ctx, { allBiens: [{ ...BIEN, fiscalite: { loyer_meuble: 1050 } }] }); neuf.els['loc-type-bail'].value = 'Meublé';
  neuf.ctx.locReprendre();
  assert.deepEqual([neuf.els['loc-loyer-dit'].textContent, neuf.els['loc-charges-dit'].textContent], ['Le loyer meublé de la fiche du bien', 'D’après la fiche du bien']);
  injecter(neuf.ctx, { allLocataires: [{ ...BAIL, type_bail: 'Meublé' }] }); neuf.ctx.locReprendre();
  assert.deepEqual([neuf.els['loc-loyer-dit'].textContent, neuf.els['loc-charges-dit'].textContent], ['Comme le bail en cours', 'Comme le bail en cours']);
  const html = neuf.els['adm-modal-body'].innerHTML;
  assert.match(html, /id="loc-bien" onchange="locStatutSuivre\(\);locReprendre\(\)"/, 'choisir le bien ne reprend rien');
  assert.match(html, /id="loc-type-bail" onchange="locRevisionMontrer\(\);locReprendre\(\)"/);
  assert.match(existant.els['adm-modal-body'].innerHTML, /id="loc-type-bail" onchange="locRevisionMontrer\(\);locDepotMaj\(\)"/, 'changer de bail réécrirait le loyer d’un locataire en place');
});

test('le dépôt de garantie : ce que la loi permet, proposé, jamais posé', () => {
  const { ctx, els } = app({ champs: FENETRE, locataires: [BAIL, { ...BAIL, id: 'c', statut: 'Candidat' }] });
  const max = (t, l) => { const m = ctx.sfDepotMax(t, l); return m && [m.mois, m.montant, m.article]; };
  assert.deepEqual(max('Vide', 750), [1, 750, '22']);
  assert.deepEqual(max('Meublé', 750.5), [2, 1501, '25-6']);
  assert.deepEqual(max('Bail mobilité', 750), [0, 0, '25-17']);
  assert.deepEqual(max('Bail mobilité', null), [0, 0, '25-17'], 'interdit, loyer connu ou non');
  for (const [t, l] of [['Saisonnier', 750], ['', 750], ['Vide', null], ['Vide', NaN], ['Meublé', 0]]) assert.equal(max(t, l), null, `${t} ${l}`);
  // La loi, telle que le dépôt la garde.
  const loi = fs.readFileSync(path.join(__dirname, '..', 'docs/textes-officiels/loi-1989-extraits.txt'), 'utf8');
  const article = n => loi.split(`===== Article ${n} `)[1].split('=====')[1];
  assert.match(article('22'), /ne peut être supérieur à un mois de loyer en principal/);
  assert.match(article('25-6'), /limité à deux mois de loyer en principal/);

  const dit = (type, loyer, depot, id = null) => { injecter(ctx, { editingLocataireId: id }); els['loc-type-bail'].value = type; els['loc-loyer'].value = loyer; els['loc-depot'].value = depot;
    ctx.locDepotMaj(); return els['loc-depot-max'].hidden ? null : plat(els['loc-depot-max'].innerHTML); };
  assert.match(dit('Vide', '750', ''), /^Au plus un mois de loyer hors charges : 750 €\. Mettre ce montant Sources : loi du 6 juillet 1989, article 22 ; service-public\.gouv\.fr\.$/);
  assert.match(dit('Meublé', '750', ''), /^Au plus deux mois de loyer hors charges : 1 500 €/);
  assert.match(dit('Bail mobilité', '750', ''), /^Pas de dépôt de garantie pour un bail mobilité : la loi l’interdit\. Sources : loi du 6 juillet 1989, article 25-17/);
  assert.equal(els['loc-depot'].value, '', 'le montant s’est posé tout seul');
  assert.equal(dit('Vide', '750', '750'), null, 'dit, et permis : rien à ajouter');
  assert.match(dit('Vide', '750', '1 500'), /La loi permet au plus un mois de loyer hors charges : 750 €/);
  for (const depot of ['900', '']) assert.equal(dit('Vide', '750', depot, 'l'), null, 'un bail en cours a fixé son dépôt à la signature, et le loyer a pu bouger depuis');
  assert.match(dit('Vide', '750', '', 'c'), /^Au plus un mois/, 'un candidat n’a pas encore de bail');
  dit('Meublé', '750', '');
  ctx.locDepotPrendre();
  assert.equal(els['loc-depot'].value, '1\u00a0500');
});

// ─── 16. Le dossier du candidat ────────────────────────────────────────────

test('les sept informations du candidat sont repliées, facultatives, et disent ce qu’elles gardent', () => {
  const { ctx, els } = app({ champs: FENETRE, locataires: [{ ...BAIL, profession: 'Infirmière' }] });
  ctx.openLocataireModal('l');
  const html = els['adm-modal-body'].innerHTML, [avant, reste] = html.split('<details'), dossier = reste.split('</details>')[0];
  const sept = Array.from(lire(ctx, 'LOC_DOSSIER'));
  assert.equal(sept.length, 7);
  for (const id of sept) {
    assert.ok(dossier.includes(`id="${id}"`), `${id} n’est plus dans le dossier`);
    assert.equal(html.split(`id="${id}"`).length, 2, `${id} est demandé deux fois, ou hors du dossier`);
  }
  assert.match(html, /<details class="locf-plus" id="loc-dossier" oninput="locDossierResume\(\)" onchange="locDossierResume\(\)">/, 'fermé à l’ouverture, sa ligne suit la saisie');
  assert.match(dossier, /value="Infirmière"/, 'rien n’est effacé');
  assert.match(avant, /id="loc-loyer"/, 'témoin : l’essentiel vient avant');

  const resume = vals => { for (const id of sept) els[id] = el(vals[id] || ''); ctx.locDossierResume(); return plat(els['loc-dossier-dit'].textContent); };
  assert.equal(resume({}), 'Facultatif');
  assert.equal(resume({ 'loc-profession': 'Infirmière', 'loc-revenus': '2450', 'loc-garant-nom': 'Claude Exemple' }), 'Infirmière · 2 450 € par mois · garant : Claude Exemple');
  assert.equal(resume({ 'loc-garant-lien': 'Parent' }), 'garant : Parent');
  assert.equal(resume({ 'loc-employeur': 'Hôpital' }), 'Renseigné en partie');
});

test('un revenu illisible, dans la section fermée, se montre', async () => {
  const details = { setAttribute(k) { this.ouvert = k; } };
  const { ctx, els, ecrits } = app({ champs: { ...FENETRE, 'loc-nom': 'Essai', 'loc-revenus': { value: 'abc', closest: s => s === 'details' ? details : null } } });
  ctx.document.querySelector = () => ({ value: 'Candidat' });
  await ctx.saveLocataire();
  assert.deepEqual([details.ouvert, els['loc-revenus'].foyer, ecrits.length], ['open', true, 0]);
});

test('« Sorti » demande sa date de sortie, comme « Préavis » (THO-199, v=144)', async () => {
  for (const statut of ['Sorti', 'Préavis']) {
    const { ctx, els, ecrits } = app({ champs: { ...FENETRE, 'loc-nom': 'Essai', 'loc-bien': '', 'loc-date-sortie': '' } }), dits = [];
    ctx.document.querySelector = () => ({ value: statut });
    ctx.showNotif = t => dits.push(t);
    await ctx.saveLocataire();
    assert.deepEqual([els['loc-date-sortie'].foyer, ecrits.length], [true, 0], statut);
    assert.match(dits[0], /^Renseignez la date de sortie/);
  }
});

test('un bail qui commence l’an prochain dit quand ses loyers commencent (THO-199, v=144)', async () => {
  const dit = async entree => {
    const { ctx, notifs } = app({ champs: { ...FENETRE, 'loc-nom': 'Essai', 'loc-date-entree': entree, 'loc-loyer': '750' } });
    ctx.document.querySelector = () => ({ value: 'Actif' }); ctx.loadLocataires = async () => {};
    ctx.sfAccorderLoyers = async () => ({ nb: 0, ajoutes: [] });
    await ctx.saveLocataire();
    return notifs.map(n => n[0]).join(' | ');
  };
  const an = JOUR.getFullYear();   // celle de la date figée, jamais l’année du jour : le 1er janvier, ce test bloquait la publication
  assert.match(await dit(`${an + 1}-02-01`), new RegExp(`ses loyers commenceront en février ${an + 1}$`));
  assert.match(await dit(`${an}-01-01`), /aucun nouveau loyer à générer$/);
});

test('le nouveau montant se dit, même quand aucun loyer inscrit ne change (THO-199, v=145)', async () => {
  const dit = async (suivis, statut = 'Actif') => {
    const { ctx, notifs } = app({ champs: { ...FENETRE, 'loc-nom': 'Essai', 'loc-date-entree': '2026-01-01', 'loc-loyer': '760', 'loc-date-sortie': statut === 'Sorti' ? '2026-06-30' : '' }, locataires: [{ ...BAIL }] });
    ctx.document.querySelector = () => ({ value: statut });
    Object.assign(ctx, { loadLocataires: async () => {}, loadMfFinancialData: async () => {}, sfAccorderLoyers: async () => ({ nb: 0, ajoutes: [] }), sfFicheSuivre: async () => suivis });
    injecter(ctx, { editingLocataireId: BAIL.id });
    await ctx.saveLocataire();
    return notifs.map(n => n[0]).join(' | ');
  };
  assert.match(await dit({ n: 0, encaisses: 12, montants: true }), /à jour · les prochains loyers prendront le nouveau montant, 12 encaissés gardent leur montant$/);
  assert.match(await dit({ n: 1, encaisses: 1, montants: true }), /· 1 loyer déjà inscrit suit, 1 encaissé garde son montant$/);
  assert.match(await dit({ n: 3, encaisses: 0, montants: false }), /· 3 loyers déjà inscrits suivent$/);
  assert.match(await dit(null), /aucun nouveau loyer à générer$/, 'témoin : rien n’a changé');
  assert.doesNotMatch(await dit({ n: 0, encaisses: 1, montants: false }), /nouveau montant/, 'une date corrigée n’est pas un nouveau montant');
  assert.doesNotMatch(await dit({ n: 0, encaisses: 2, montants: true }, 'Sorti'), /prochains loyers/, 'parti, il n’en a plus');
});

// ─── 11. La visite et la fiche ─────────────────────────────────────────────

test('la ville retirée d’une adresse, jamais un nom de rue', () => {
  const { ctx } = app(), rue = (a, ville = 'Lyon') => ctx.sfcRue(a, { ville });
  for (const [a, attendu] of [['4 rue de l’Exemple, Lyon', '4 rue de l’Exemple'], ['4 rue de l’Exemple, 69004 Lyon', '4 rue de l’Exemple'], ['4 rue de l’Exemple 69004 LYON', '4 rue de l’Exemple'],
    ['12 rue de Lyon', '12 rue de Lyon'], ['12 rue de Lyon, Lyon', '12 rue de Lyon'], ['12 Grande Rue, Villeurbanne', '12 Grande Rue, Villeurbanne'], ['  4 rue A ', '4 rue A'], [null, '']]) assert.equal(rue(a), attendu, String(a));
  assert.equal(rue('5 rue X, 75016 Paris', 'Paris 16e'), '5 rue X');
  assert.equal(rue('5 rue X, Évreux', 'Evreux'), '5 rue X');
  assert.equal(rue('5 rue X, Lyon', ''), '5 rue X, Lyon', 'sans ville sur la fiche, rien ne se retire');
});

const VISITE = { bien_id: 'b', type_visite: 'achat', adresse: '4 rue de l’Exemple, Rennes', grille: { dpe: 'F', travaux: 25000, charges_annuelles: 1800, etat: 'travaux' } };

test('ce que la visite dit et que la fiche ne dit pas', () => {
  const { ctx } = app(), ecarts = (v = {}, b = {}) => Array.from(ctx.sfcEcarts({ ...VISITE, ...v }, { ...BIEN, ...b }), e => [e.cle, plat(e.avant), plat(e.dit), json(e.patch)]);
  assert.deepEqual(ecarts(), [['adresse', '', '4 rue de l’Exemple', { adresse: '4 rue de l’Exemple' }], ['dpe', '', 'F', { dpe_classe: 'F' }],
    ['travaux', '3 800 €', '25 000 €', { travaux: 25000 }], ['charges_annuelles', '1 200 €', '1 800 €', { charge_copro: 150 }]]);
  const cles = (v, b) => ecarts(v, b).map(e => e[0]).join();
  assert.equal(cles({}, { adresse: '4, RUE de l\'exemple', dpe_classe: 'F', travaux: 25000, charge_copro: 150 }), '', 'la même chose, écrite autrement');
  assert.equal(cles({}, { dpe_classe: 'D' }), 'adresse,travaux,charges_annuelles', 'une autre classe ne se remplace pas d’un geste');
  assert.equal(cles({}, { dpe_non_soumis: true }), 'adresse,travaux,charges_annuelles');
  assert.equal(cles({ adresse: null, grille: null }), '', 'une visite sans grille ne propose rien');
  assert.equal(cles({ type_visite: 'edl_entree', grille: null }), 'adresse', 'l’adresse d’un état des lieux remonte aussi');
  assert.deepEqual(Array.from(ctx.sfcEcarts(VISITE, undefined)), []);
});

test('plusieurs informations se listent et se décochent ; une seule se demande en une phrase', async () => {
  const cases = coches => { let lues = null; return { querySelectorAll: s => { lues = s; return coches.map(value => ({ value })); }, lues: () => lues }; };
  const a = app({ champs: { 'sf-confirm': cases(['adresse', 'charges_annuelles']) } });
  assert.equal(await a.ctx.sfcReporter(VISITE), true);
  assert.deepEqual(a.ecrits, [['update', 'biens', { adresse: '4 rue de l’Exemple', charge_copro: 150 }]], 'une ligne décochée est partie');
  assert.equal(a.bien().travaux, 3800);
  assert.equal(a.bien().adresse, '4 rue de l’Exemple', 'l’écran garde l’ancienne fiche');
  assert.match(a.questions[0].question, /Reporter sur la fiche ce que la visite a relevé/);
  assert.match(plat(a.questions[0].detail), /Travaux : 3 800 € → 25 000 €/);
  assert.match(plat(a.questions[0].detail), /Classe F : location interdite/);
  const une = app();
  await une.ctx.sfcReporter(VISITE, ['travaux']);
  assert.deepEqual(une.ecrits, [['update', 'biens', { travaux: 25000 }]]);
  assert.deepEqual([plat(une.questions[0].question), plat(une.questions[0].detail), une.questions[0].ok], ['Compter 25 000 € de travaux sur la fiche du bien ?', 'La fiche dit : 3 800 €.', 'Remplacer']);
  const non = app(); non.ctx.reponse = false;
  assert.equal(await non.ctx.sfcReporter(VISITE, ['travaux']), false);
  assert.deepEqual(non.ecrits, [], 'refusée, rien ne s’écrit');
  const rien = app();
  assert.equal(await rien.ctx.sfcReporter(VISITE, []), false);
  assert.equal(rien.questions.length, 0, 'rien de neuf, et pourtant une question');
  const echec = app({ refus: true });
  assert.equal(await echec.ctx.sfcReporter(VISITE, ['travaux']), false);
  assert.equal(echec.bien().travaux, 3800, 'la base a refusé, l’écran dit le contraire');
  assert.equal(echec.notifs[0][1], true);
  // Ce qui vient d'un texte libre s'échappe dans la fenêtre.
  const piege = app({ champs: { 'sf-confirm': cases([]) } });
  await piege.ctx.sfcReporter({ ...VISITE, adresse: '"><img src=x onerror=1>' });
  assert.doesNotMatch(piege.questions[0].detail, /<img/);
});

test('l’enregistrement ne propose que ce qu’il vient de changer', async () => {
  const essai = async (avant) => {
    const { ctx } = app({ lecture: { visites: { id: 'v' } } }), propose = [];
    injecter(ctx, { sfcEtat: { id: avant ? 'v' : null, mode: 'saisie', retour: {} }, sfcVisite: avant, sfcGrilleDispo: true, currentPage: 'compte-rendu', visitPhotos: [] });
    ctx.sfcCompteRenduDepuisEcran = () => ({ payload: { ...VISITE, date_visite: '2026-12-26' }, erreurs: [] });
    ctx.navigate = () => {};
    ctx.sfcApresEnregistrement = (v, neufs) => propose.push(Array.from(neufs).join());
    await ctx.saveVisite();
    return propose[0];
  };
  assert.equal(await essai(null), 'adresse,dpe,travaux,charges_annuelles');
  assert.equal(await essai({ ...VISITE, id: 'v' }), '', 'déjà proposé une fois');
  assert.equal(await essai({ ...VISITE, id: 'v', adresse: null, grille: { ...VISITE.grille, travaux: 9000 } }), 'adresse,travaux');
  assert.equal(await essai({ ...VISITE, id: 'v', bien_id: 'autre' }), 'adresse,dpe,travaux,charges_annuelles', 'un autre bien n’a rien reçu');
});

test('la saisie d’une visite reprend l’adresse, et rappelle le reste sans le remplir', () => {
  const champs = { 'v-bien': 'b', 'v-adresse': '', 'v-adresse-dit': {}, 'g-dpe-fiche': {}, 'g-travaux-fiche': {}, 'g-charges_annuelles-fiche': {} };
  const { ctx, els } = app({ biens: [{ ...BIEN, adresse: '9 quai de l’Exemple', dpe_classe: 'G', dpe_origine: 'annonce' }], champs });
  ctx.sfcDeLaFiche();
  assert.deepEqual([els['v-adresse'].value, els['v-adresse-dit'].textContent], ['9 quai de l’Exemple', 'D’après la fiche du bien']);
  assert.deepEqual(['dpe', 'travaux', 'charges_annuelles'].map(k => plat(els[`g-${k}-fiche`].textContent)),
    ['Sur la fiche : DPE G, d’après l’annonce.', 'Sur la fiche : 3 800 €.', 'Sur la fiche : 1 200 € par an.']);
  els['v-bien'].value = '';
  ctx.sfcDeLaFiche();
  assert.deepEqual([els['v-adresse'].value, els['g-travaux-fiche'].hidden], ['', true], 'sans bien, plus rien de lui');
});

test('la lecture d’une visite montre l’écart avec la fiche, et le bouton qui le corrige', async () => {
  const page = async (v, b = {}) => { const { ctx } = app({ biens: [{ ...BIEN, ...b }] }), cible = { innerHTML: '' }; injecter(ctx, { currentPage: 'compte-rendu', sfcEtat: { retour: { page: 'visites' } } });
    await ctx.sfcRenderLecture(cible, { id: 'v', date_visite: '2026-12-20', ...v }, true, lire(ctx, 'sfcJeton')); return cible.innerHTML; };
  const h = await page(VISITE);
  assert.match(h, /onclick="sfcReporterIci\(\)"[^>]*>[\s\S]*?Mettre la fiche à jour/);
  assert.match(plat(h), /Travaux à prévoir[^€]*25 000 €[^€]*sur la fiche : 3 800 €/i);
  const pareil = await page(VISITE, { adresse: '4 rue de l’Exemple', dpe_classe: 'F', travaux: 25000, charge_copro: 150 });
  assert.doesNotMatch(pareil, /sfcReporterIci|sur la fiche :/, 'rien ne diffère, rien à dire');
  assert.match(plat(await page({ ...VISITE, adresse: null }, { adresse: '9 quai de l’Exemple' })), /2026 · 9 quai de l’Exemple/, 'l’adresse de la fiche se lit sur la visite');
});

// ─── 12. Une charge ────────────────────────────────────────────────────────

test('la charge propose ce que la fiche compte, à la bonne fréquence', () => {
  const { ctx } = app(), dit = (cat, freq, b = {}) => { const p = ctx.sfChargeDeLaFiche({ ...BIEN, ...b }, cat, freq); return p && [p.montant, p.frequence, p.par]; };
  assert.deepEqual(dit('Taxe foncière'), [840, 'Annuelle', 'an']);
  assert.deepEqual(dit('Copropriété'), [300, 'Trimestrielle', 'trimestre']);
  assert.deepEqual(dit('Assurance PNO'), [15, 'Mensuelle', 'mois']);
  assert.deepEqual(dit('Copropriété', 'Mensuelle'), [100, 'Mensuelle', 'mois'], 'la fréquence choisie l’emporte');
  assert.deepEqual(dit('Copropriété', 'Ponctuelle'), [300, 'Trimestrielle', 'trimestre'], 'un appel ponctuel est celui d’un trimestre');
  assert.deepEqual(dit('Taxe foncière', null, { taxe_fonciere: 1000 / 12 }), [1000, 'Annuelle', 'an'], 'au centime');
  for (const c of ['CFE', 'Autre', '', 'Travaux entretien']) assert.equal(dit(c), null, c);
  assert.equal(dit('Taxe foncière', null, { taxe_fonciere: 0 }), null);
  assert.equal(ctx.sfChargeDeLaFiche(undefined, 'Taxe foncière'), null);
  injecter(ctx, { allChargesSaisies: [{ id: 'c', bien_id: 'b', categorie: 'Copropriété', frequence: 'Trimestrielle', date_fin: null, date_charge: '2026-03-01' }] });
  assert.equal(dit('Copropriété'), null, 'elle revient déjà toute seule : la compter deux fois');
  assert.ok(dit('Taxe foncière'), 'témoin : une autre catégorie');
  injecter(ctx, { allChargesSaisies: [{ id: 'c', bien_id: 'b', categorie: 'Copropriété', frequence: 'Trimestrielle', date_fin: '2026-06-30', date_charge: '2026-03-01' }] });
  assert.ok(dit('Copropriété'), 'arrêtée, elle peut reprendre');
  injecter(ctx, { allChargesSaisies: [{ id: 'c', bien_id: 'b', categorie: 'Copropriété', frequence: 'Trimestrielle', date_fin: '2027-06-30', date_charge: '2026-03-01' }] });
  assert.equal(dit('Copropriété'), null, 'une fin à venir : elle court encore');
});

test('le montant connu se propose pour une charge neuve et vide, et vient avec sa fréquence', () => {
  const champs = { 'charge-bien': 'b', 'charge-categorie': 'Taxe foncière', 'charge-frequence': 'Ponctuelle', 'charge-montant': '', 'charge-lissable': {}, 'charge-fiche': {} };
  const essai = (edition, plus = {}) => { const a = app({ champs: { ...champs, ...plus } }); injecter(a.ctx, { mfChargeEdition: { ligne: null, renouvelle: null, suite: true, ...edition } }); a.ctx.mfChargeMaj(); return a; };
  const a = essai({});
  assert.match(plat(a.els['charge-fiche'].innerHTML), /^La fiche du bien compte 840 € par an\. Reprendre ce montant$/);
  assert.equal(a.els['charge-montant'].value, '', 'un montant réel ne se pose jamais seul');
  a.ctx.mfChargeReprendre();
  assert.deepEqual([a.els['charge-montant'].value, a.els['charge-frequence'].value, a.els['charge-lissable'].checked, a.els['charge-fiche'].hidden], ['840', 'Annuelle', true, true]);
  // Une fréquence choisie ne bouge pas.
  const b = essai({ rythmeChoisi: true }, { 'charge-categorie': 'Copropriété' });
  b.ctx.mfChargeReprendre();
  assert.deepEqual([b.els['charge-montant'].value, b.els['charge-frequence'].value, b.els['charge-lissable'].checked], ['300', 'Ponctuelle', false]);
  for (const [e, p] of [[{ ligne: { id: 'c' } }, {}], [{ renouvelle: 'c' }, {}], [{}, { 'charge-montant': '812' }], [{}, { 'charge-bien': '' }]]) assert.equal(essai(e, p).els['charge-fiche'].hidden, true, JSON.stringify([e, p]));
});

// ─── 13. L'agence et l'annuaire ────────────────────────────────────────────

const LOU = { id: 'ct', nom: 'Durand', prenom: 'Lou', societe: 'Agence du Parc', role: 'Agent immobilier', telephone: '04 78 00 00 01', email: 'lou@exemple.fr' };

test('la même personne : un téléphone, un mail, ou un nom que rien ne contredit', () => {
  const { ctx } = app(), meme = x => ctx.sfMemeContact(LOU, { nom: '', telephone: '', email: '', ...x });
  for (const oui of [{ telephone: '0478000001' }, { telephone: '+33 4 78 00 00 01' }, { email: 'LOU@exemple.fr ' }, { nom: 'agence du parc' }, { nom: 'Lou Durand' }, { nom: 'Durand' }, { nom: 'Lou Durand, Agence du Parc' }]) assert.ok(meme(oui), JSON.stringify(oui));
  for (const non of [{}, { telephone: '01' }, { nom: 'Agence du Lac' }, { nom: 'Agence du Parc', telephone: '0600000000' }, { email: 'autre@exemple.fr' }]) assert.ok(!meme(non), JSON.stringify(non));
});

test('l’annuaire montre les intermédiaires des fiches, sans rien recopier', () => {
  const biens = [{ ...BIEN, id: 'b1', titre: 'T2 Rennes', intermediaire: 'Agence du Lac', telephone: '0299000001' },
    { ...BIEN, id: 'b2', titre: 'T3 Brest', intermediaire: 'Agence du Lac', mail: 'lac@exemple.fr' },
    { ...BIEN, id: 'b3', titre: 'T4 Lyon', intermediaire: 'Lou Durand', telephone: '0478000001' },
    { ...BIEN, id: 'b4', titre: 'Sans contact', intermediaire: 'Agence muette' }, { ...BIEN, id: 'b5', titre: 'Sans nom', telephone: '0299000009' },
    { ...BIEN, id: 'b6', titre: 'P1', intermediaire: 'Particulier', telephone: '0611111111' }, { ...BIEN, id: 'b7', titre: 'P2', intermediaire: 'Particulier', telephone: '0622222222' },
    { ...BIEN, id: 'b8', titre: 'Essai', intermediaire: 'Agence d’essai', telephone: '0299000002', is_test: true }];
  const { ctx } = app({ biens, plus: { allContacts: [LOU], allSciContacts: [] } });
  const i = Array.from(ctx.sfIntermediaires(), x => [x.nom, x.telephone, x.email, !!x.contact, Array.from(x.biens, b => b.id).join()]);
  assert.deepEqual(i, [['Agence du Lac', '0299000001', 'lac@exemple.fr', false, 'b1,b2'], ['Lou Durand', '0478000001', '', true, 'b3'],
    ['Particulier', '0611111111', '', false, 'b6'], ['Particulier', '0622222222', '', false, 'b7']]);
  const c = { innerHTML: '' };
  ctx.renderAdmAnnuaire(c);
  assert.match(plat(c.innerHTML), /^1 contact · 3 sur vos fiches/);
  assert.match(c.innerHTML, /admContactDepuisFiche\([^)]*b1[^)]*\)/);
  assert.match(plat(c.innerHTML.split('Agence du Parc')[1]), /T4 Lyon/, 'le contact ne dit pas de quel bien il s’occupe');
  assert.match(plat(c.innerHTML), /T2 Rennes, T3 Brest/);
  assert.deepEqual([2, 3, 5].map(n => lire(ctx, 'sfTitresBiens')(Array.from({ length: n }, (_, k) => ({ titre: 'B' + (k + 1) })))), ['B1, B2', 'B1, B2 et 1 autre', 'B1, B2 et 3 autres']);
  injecter(ctx, { allBiens: [], allContacts: [] });
  ctx.renderAdmAnnuaire(c);
  assert.match(plat(c.innerHTML), /Aucun contact/, 'témoin : sans rien, l’état vide');
});

test('la toucher ouvre un contact déjà rempli', async () => {
  const champs = Object.fromEntries(['adm-modal-overlay', 'adm-modal-title', 'adm-modal-del', 'adm-modal-save', 'adm-modal-body'].map(k => [k, {}]));
  const { ctx, els } = app({ biens: [{ ...BIEN, intermediaire: 'Agence du Lac', telephone: '0299000001', mail: 'lac@exemple.fr' }], champs });
  await ctx.admContactDepuisFiche('b');
  const h = els['adm-modal-body'].innerHTML;
  for (const [id, v] of [['ct-nom', 'Agence du Lac'], ['ct-tel', '0299000001'], ['ct-email', 'lac@exemple.fr']]) assert.match(h, new RegExp(`id="${id}"[^>]*value="${v}"`));
  assert.match(h, /<option value="Agent immobilier" selected>/);
  assert.equal(lire(ctx, 'editingContactId'), null, 'il serait enregistré par-dessus un autre');
});

test('un intermédiaire connu remplit le téléphone et le mail ; un inconnu les retire', async () => {
  const biens = [{ ...BIEN, id: 'b1', intermediaire: 'Agence du Lac', telephone: '0299000001' }];
  const { ctx, els } = app({ biens, plus: { allContacts: [LOU] }, champs: { 'sf-inter-liste': {}, 'f-tel': '', 'f-tel-dit': {}, 'f-mail': '', 'f-mail-dit': {} } });
  const champ = el();
  await ctx.sfInterProposer(champ);
  assert.equal(champ.attributs.list, 'sf-inter-liste');
  assert.deepEqual([...els['sf-inter-liste'].innerHTML.matchAll(/value="([^"]+)"/g)].map(m => m[1]), ['Lou Durand, Agence du Parc', 'Agence du Lac']);
  const choisir = v => { champ.value = v; ctx.sfnInterChoisi(champ); return [els['f-tel'].value, els['f-mail'].value, els['f-tel-dit'].hidden ? null : els['f-tel-dit'].textContent]; };
  assert.deepEqual(choisir('Lou Durand, Agence du Parc'), ['04 78 00 00 01', 'lou@exemple.fr', 'D’après votre annuaire']);
  assert.deepEqual(choisir('Agence du Lac'), ['0299000001', '', 'D’après une autre fiche']);
  assert.deepEqual(choisir('Une autre'), ['', '', null], 'ce serait le téléphone d’un autre');
  els['f-tel'].value = '0600000000';
  assert.equal(choisir('Agence du Lac')[0], '0600000000', 'une saisie se garde');
});

test('en ligne sur la fiche, le contact choisi apporte ce qui manque, sans rien remplacer', async () => {
  const essai = async (b = {}) => { const a = app({ biens: [{ ...BIEN, ...b }], plus: { sfInterConnus: new Map([['Agence du Lac', { telephone: '0299000001', email: 'lac@exemple.fr' }]]) } });
    a.ctx.bdRefresh = () => { a.redessine = true; };
    await a.ctx.inlineSaveBienField(el('', { dataset: { id: 'b', field: 'intermediaire', type: 'text' } }), 'Agence du Lac'); return [a.ecrits[0][2], !!a.redessine]; };
  assert.deepEqual(await essai(), [{ intermediaire: 'Agence du Lac', telephone: '0299000001', mail: 'lac@exemple.fr' }, true]);
  assert.deepEqual(await essai({ telephone: '0600000000', mail: 'moi@exemple.fr' }), [{ intermediaire: 'Agence du Lac' }, false]);
});

// ─── 14 et 15. Les revenus, l'apport, l'emprunteur ─────────────────────────

test('l’apport se déduit : le coût moins le montant emprunté', () => {
  const { ctx } = app(), a = (m, b = BIEN) => { const r = ctx.sfSimApport(m, b); return r && [r.cout, r.apport]; };
  assert.deepEqual(a(144300), [164300, 20000]);
  assert.deepEqual(a(144300, { ...BIEN, prix_achat: 140000 }), [154300, 10000], 'le prix négocié change l’apport, jamais l’équilibre');
  assert.deepEqual(a(170000), [164300, 0], 'un prêt plus grand que le coût n’est pas un apport négatif');
  for (const [m, b] of [[0, BIEN], [null, BIEN], [100000, null], [100000, { ...BIEN, prix_affiche: 0, frais_notaire: 0, travaux: 0 }]]) assert.equal(a(m, b), null);
});

test('écrire l’apport change le montant, écrire le montant change l’apport', () => {
  const champs = { 's-bien': 'b', 's-apport': '', 's-montant': '164300', 'sfs-cout': {}, 'sfs-apport': {}, 's-apport-err': {} };
  const { ctx, els } = app({ champs }), vu = () => [els['s-apport'].value, els['s-montant'].value, els['s-apport-err'].textContent].map(x => plat(x));
  ctx.sfsApportMaj();
  assert.deepEqual(vu(), ['', '164300', '']);
  assert.match(plat(els['sfs-cout'].innerHTML), /^Coût de l’opération : 164 300 €, frais et travaux compris/);
  els['s-apport'].value = '20 000'; ctx.sfsApportMaj('s-apport');
  assert.deepEqual(vu(), ['20 000', '144 300', '']);
  els['s-montant'].value = '150000'; ctx.sfsApportMaj('s-montant');
  assert.deepEqual(vu(), ['14 300', '150000', '']);
  els['s-apport'].value = '999999'; ctx.sfsApportMaj('s-apport');
  assert.deepEqual(vu(), ['999999', '150000', 'Votre apport dépasse le coût de l’opération.']);
  els['s-apport'].value = ''; ctx.sfsApportMaj('s-apport');
  assert.deepEqual(vu(), ['', '164 300', ''], 'effacer l’apport, c’est tout emprunter');
  els['s-bien'].value = ''; ctx.sfsApportMaj();
  assert.deepEqual([els['sfs-apport'].hidden, els['sfs-cout'].hidden, vu()[1]], [true, true, '164 300'], 'sans bien, le montant reste');
});

test('les revenus d’une SCI sont ceux de ses associés, et ceux qui manquent se disent', async () => {
  const { ctx } = app(), r = (...revenus) => { const x = ctx.sfRevenusAssocies({ nom_sci: 'SCI Lumière', associes: revenus.map(revenus_mensuels => ({ revenus_mensuels })) }); return x && [x.total, x.origine]; };
  assert.deepEqual(r(3500, '2100.5'), [5600.5, 'D’après les 2 associés de SCI Lumière']);
  assert.deepEqual(r(3500), [3500, 'D’après l’associé de SCI Lumière']);
  assert.deepEqual(r(3500, null), [3500, 'D’après 1 associé de SCI Lumière sur 2 : les autres revenus manquent']);
  assert.equal(r(null, 0, ''), null);
  assert.equal(ctx.sfRevenusAssocies(null), null);
  const pre = async (bien, lecture) => { const a = app({ biens: [{ ...BIEN, ...bien }], lecture }); a.ctx.sfTauxParDefaut = async () => null; const { s, origines } = await a.ctx.sfsPreremplir('b'); return [s.revenus_mensuels, origines.revenus, s.loyer_exige_banque, origines.loyer]; };
  const sci = { nom_sci: 'SCI Lumière', associes: [{ revenus_mensuels: 3500 }] }, sims = [{ revenus_mensuels: 4200 }];
  assert.deepEqual(await pre({ mode_detention: 'sci', sci_id: 's' }, { sci, simulations_credit: sims }), [3500, 'D’après l’associé de SCI Lumière', 900, 'D’après la fiche du bien']);
  assert.deepEqual((await pre({}, { sci, simulations_credit: sims })).slice(0, 2), [4200, 'Comme votre dernière simulation'], 'en nom propre, les siens');
  assert.deepEqual((await pre({ mode_detention: 'sci', sci_id: 's' }, { sci: { associes: [] }, simulations_credit: sims })).slice(0, 2), [4200, 'Comme votre dernière simulation']);
  assert.deepEqual((await pre({}, {})).slice(0, 2), [undefined, undefined]);
});

test('choisir le bien dans la liste vaut venir de sa fiche', async () => {
  const champs = { 's-bien': 'b', 's-nom': '', 's-montant': '', 's-duree': '20', 's-revenus': '', 's-revenus-dit': {}, 's-loyer-banque': '', 's-loyer-banque-dit': {}, 's-apport': '', 'sfs-cout': {}, 'sfs-apport': {} };
  const vu = els => ['s-nom', 's-montant', 's-loyer-banque', 's-apport'].map(k => plat(els[k].value));
  const a = app({ champs }); a.ctx.sfTauxParDefaut = async () => null; a.ctx.sfsMaj = () => {}; injecter(a.ctx, { sfsSimulation: { bien_id: null } });
  await a.ctx.sfsSuivreBien();
  assert.deepEqual(vu(a.els), ['Crédit — T2 Rennes', '164 300', '900', '']);
  // Un apport écrit suit le bien d'après ; un montant enregistré ne bouge pas.
  a.els['s-apport'].value = '20 000'; delete a.els['s-apport'].dataset.propose;
  injecter(a.ctx, { allBiens: [{ ...BIEN, id: 'b2', titre: 'T3', prix_affiche: 200000 }] }); a.els['s-bien'].value = 'b2';
  await a.ctx.sfsSuivreBien();
  assert.deepEqual(vu(a.els), ['Crédit — T3', '194 300', '900', '20 000']);
  // Le nom lu dans le PDF de la banque reste, même s'il n'a pas été tapé.
  a.els['sfs-lecture'] = el(); a.els['s-nom'].value = 'Banque Exemple · 180 000 €';
  await a.ctx.sfsSuivreBien();
  assert.equal(a.els['s-nom'].value, 'Banque Exemple · 180 000 €');
  const e = app({ champs: { ...champs, 's-nom': 'Mon offre', 's-montant': '150000' } }); e.ctx.sfsMaj = () => {}; e.ctx.sfTauxParDefaut = async () => null; injecter(e.ctx, { sfsSimulation: { id: 'sim', bien_id: null } });
  await e.ctx.sfsSuivreBien();
  // Une offre importée sans bien : ses chiffres restent, le loyer qui lui manquait arrive, l'apport se déduit.
  assert.deepEqual(vu(e.els), ['Mon offre', '150000', '900', '14 300']);
  assert.equal(e.els['s-loyer-banque-dit'].textContent, 'D’après la fiche du bien');
});

test('l’apport ne part pas en base : il se recalcule toujours', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8'), save = src.slice(src.indexOf('async function saveSim()'), src.indexOf('async function sfsEnvoyerPdf('));
  assert.match(save, /montant_emprunte: e\.montant/, 'témoin');
  assert.doesNotMatch(save, /apport/);
});

const PRESET = { nom: 'Banque', couleur_primaire: '#000', couleur_secondaire: '#000', couleur_accent: '#000' };
const SIM = { montant_emprunte: 144300, taux_interet: 3.4, duree_ans: 20, revenus_mensuels: 4200 };

test('le dossier banque : le plan s’équilibre, et l’emprunteur en nom propre est présenté', () => {
  const { ctx } = app(), pages = d => plat(ctx.bkdocBuildPages({ bien: BIEN, preset: PRESET, profil: { first_name: 'Alex', last_name: 'Exemple', phone: '0600000000', email: 'alex@exemple.fr' }, photoUrls: [], ...d }));
  const situation = { profession: 'Infirmière', employeur: 'Hôpital', type_contrat: 'CDI' };
  assert.match(pages({ sim: SIM }), /Coût de l’opération 164 300 € Apport · 12 % du coût 20 000 € Montant emprunté 144 300 €/);
  assert.doesNotMatch(pages({ sim: { ...SIM, montant_emprunte: 170000 } }), /Apport/, 'sans apport, rien à montrer');
  assert.match(pages({ sim: SIM, emprunteur: situation }), /Présentation de l’emprunteur.*AE Alex Exemple Emprunteur en nom propre Tél\. 0600000000 Email alex@exemple\.fr Profession Infirmière Employeur \/ Entreprise Hôpital Type de contrat CDI Revenus mensuels pris en compte 4 200 €/);
  assert.match(pages({ sim: SIM }), /Emprunteur en nom propre.*Revenus mensuels pris en compte 4 200 €/, 'sans la colonne, ce qu’on sait déjà');
  assert.doesNotMatch(pages({}), /Présentation de l’emprunteur/, 'rien à dire : pas de page vide');
  assert.doesNotMatch(pages({ emprunteur: { profession: '', employeur: '', type_contrat: '' } }), /Présentation de l’emprunteur/);
  const sci = { nom_sci: 'SCI Lumière', associes: [{ prenom: 'Sam', nom: 'Martin', parts_pct: 50, profession: 'Menuisier', revenus_mensuels: 2100 }] };
  assert.match(pages({ sci, sim: SIM, emprunteur: situation }), /Présentation de la société.*SM Sam Martin Associé · 50 % des parts Profession Menuisier Revenus mensuels nets 2 100 €/);
  assert.doesNotMatch(pages({ sci, sim: SIM, emprunteur: situation }), /Infirmière|en nom propre/, 'une SCI emprunte : ses associés, pas vous');
  const piege = Array.from(ctx.bkdocBuildPages({ bien: BIEN, preset: PRESET, profil: { first_name: '<img src=x>', last_name: '<b>' }, photoUrls: [], sim: SIM, emprunteur: { profession: '<img src=x onerror=1>' } })).join('');
  assert.doesNotMatch(piege, /<img src=x/);
});

test('la situation de l’emprunteur se demande une fois, et se garde', async () => {
  const champs = { 'bkdoc-sci': '', 'bkdoc-emprunteur': {}, 'bkdoc-profession': ' Infirmière ', 'bkdoc-employeur': '', 'bkdoc-type_contrat': 'CDI' };
  const dite = { profession: 'Infirmière', employeur: '', type_contrat: 'CDI' };
  const a = app({ champs, plus: { userPrefs: { emprunteur: null } } });
  assert.deepEqual(json(a.ctx.bkdocLireEmprunteur()), dite);
  await a.ctx.sfEmprunteurGarder(a.ctx.bkdocLireEmprunteur());
  assert.deepEqual(a.ecrits, [['update', 'user_preferences', { emprunteur: dite }]]);
  await a.ctx.sfEmprunteurGarder(dite);
  assert.equal(a.ecrits.length, 1, 'inchangée, elle se réécrit');
  assert.deepEqual(json(a.ctx.sfEmprunteur([])), dite, 'le dossier suivant la reprend');
  // Avec une SCI, elle ne se demande pas ; sans la colonne, non plus.
  a.els['bkdoc-sci'].value = 's'; a.ctx.bkdocMajEmprunteur();
  assert.equal(a.els['bkdoc-emprunteur'].hidden, true);
  assert.equal(a.ctx.bkdocLireEmprunteur(), null);
  const sans = app({ plus: { userPrefs: { tmi: 30 } } });
  assert.equal(lire(sans.ctx, 'sfEmprunteurDispo()'), false);
  await sans.ctx.sfEmprunteurGarder(dite);
  assert.deepEqual(sans.ecrits, [], 'envoyée à une base qui n’a pas la colonne');
  // Une SCI la connaît déjà : par le mail, ou par le nom.
  const moi = { prenom: 'ALEX', nom: 'Exemple', profession: 'Comptable', type_contrat: 'CDD' };
  assert.deepEqual(json(sans.ctx.sfEmprunteur([{ associes: [{ nom: 'Autre', profession: 'X' }, moi] }])), { profession: 'Comptable', employeur: '', type_contrat: 'CDD' });
  assert.equal(sans.ctx.sfEmprunteur([{ associes: [{ email: 'MOI@exemple.fr', profession: 'Y' }] }]).profession, 'Y');
  assert.deepEqual(json(sans.ctx.sfEmprunteur([{ associes: [{ nom: 'Autre', profession: 'X' }] }])), {}, 'la situation d’un autre');
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8'), /const emprunteur = sci \? null : bkdocLireEmprunteur\(\) \|\| sfEmprunteur\(bkdocCtx\.scis\);/, 'sans la colonne, le dossier oublie ce qu’une SCI sait');
  const refus = app({ refus: true, plus: { userPrefs: { emprunteur: null } } });
  await refus.ctx.sfEmprunteurGarder(dite);
  assert.deepEqual([lire(refus.ctx, 'userPrefs').emprunteur, refus.notifs[0][1]], [null, true], 'un refus passe pour un succès');
});

test('un associé repris du profil reprend aussi sa situation, sans écraser la sienne', () => {
  const { ctx } = app({ plus: { userPrefs: { emprunteur: { profession: 'Infirmière', type_contrat: 'CDI' } }, sciAssocies: [{ profession: 'Cadre' }, {}] } });
  ctx.fillAssocieFromProfile(0); ctx.fillAssocieFromProfile(1);
  assert.deepEqual(Array.from(lire(ctx, 'sciAssocies'), a => [a.profession, a.type_contrat]), [['Cadre', 'CDI'], ['Infirmière', 'CDI']]);
});

test('le script : les mêmes noms que l’application, rien d’autre ne change', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase/sql/MIGRATION-EMPRUNTEUR.sql'), 'utf8'), code = sql.replace(/^\s*--.*$/gm, '');
  assert.match(code, /^\s*begin;[\s\S]*commit;\s*$/, 'tout, ou rien');
  assert.match(code, /alter table public\.user_preferences add column if not exists emprunteur jsonb/);
  assert.doesNotMatch(code, /\b(update|delete|insert|drop column|drop table|grant|policy)\b/i);
  for (const k of lire(app().ctx, 'SF_SITUATION')) assert.ok(sql.includes(k), k);
});
