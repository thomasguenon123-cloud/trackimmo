/* LES INTÉRÊTS D'EMPRUNT DE LA DÉCLARATION FISCALE (THO-5, revu en v=117 — THO-168).

   La règle : on déduit ce qu'on SAIT, on dit ce qu'on ne sait pas. Jamais une
   estimation dans une déclaration.

   ⚠️ CE QUE CES GARDES EMPÊCHENT DE REVENIR, chaque point reproduit le 24/12/2026
   sur la v=116 :
     · les prêts lus une fois par session : 170 000 € puis 100 000 €, et toujours
       5 796 € d'intérêts jusqu'au rechargement ; une lecture en échec retenue de
       la même façon, sans le dire ;
     · sans date de première échéance, les intérêts de la première année déduits
       de n'importe quel exercice — 5 796 € en 2019 ;
     · des intérêts saisis en charge ajoutés à ceux du prêt : déduits deux fois ;
     · le 20 mars, trois mois de loyers face à douze mois d'intérêts ;
     · un exercice de SCI validé sans les intérêts, puis un écart annoncé aussitôt ;
     · l'onglet Performance dessiné dans la page Locataires (même conteneur).

   La déclaration se lit telle qu'elle s'affiche : mfSectionDeclaration, les deux
   exports, la fenêtre du bilan, et l'ouverture du Suivi financier en entier.
   Validé par mutation le 24/12/2026 (liste dans THO-168). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter, lire } = require('./charger-app');

const BIEN = { id: 'b1', titre: 'T2 Lyon', ville: 'Lyon', statut: 'Acheté', is_test: false, mode_detention: 'propre', prix_affiche: 160000 };
const SIM = { bien_id: 'b1', montant_emprunte: 170000, taux_interet: 3.45, duree_ans: 25 };
const loyers = (mois, bien_id = 'b1') => mois.map(m => ({ bien_id, annee: 2026, mois: m, statut: 'Payé', montant_encaisse: '900', date_encaissement: `2026-0${m}-05` }));
const TAXE = { bien_id: 'b1', date_charge: '2026-03-15', montant: '300', categorie: 'Taxe foncière', recuperable_locataire: false };
const INTERETS = { bien_id: 'b1', date_charge: '2026-12-01', montant: '5700', categorie: 'Intérêts emprunt', recuperable_locataire: false };
const NOEL = new Date(2026, 11, 24, 12);

/* Une base minimale : `base.sims` et `base.erreur` se changent en cours de route,
   comme un prêt modifié sur une autre page ou une connexion coupée. */
function brancher(ctx, base) {
  const appels = [];
  lire(ctx, 'db').from = table => {
    const ops = [];
    appels.push({ table, ops });
    const q = new Proxy({}, { get(_, prop) {
      if (prop === 'then') {
        const refus = base.erreur && table === 'simulations_credit';
        const ecrit = ops.some(o => ['insert', 'update', 'delete'].includes(o[0]));
        if (ecrit && table === 'bilans_comptables') {
          const valeur = ops.find(o => o[0] === 'insert' || o[0] === 'update')[1];
          base.bilans = [{ ...(base.bilans?.[0] || { id: 'bil1' }), ...JSON.parse(JSON.stringify(valeur)) }];
        }
        const data = refus ? null : { simulations_credit: base.sims, bilans_comptables: base.bilans, sci: base.sci,
          loyers_mensuels: base.loyers, charges_reelles: base.charges, locataires: [] }[table] || [];
        // Une copie, comme une vraie réponse : modifier la base ne change pas la page.
        return (res, rej) => Promise.resolve({ data: JSON.parse(JSON.stringify(data)), error: refus ? { message: 'réseau' } : null }).then(res, rej);
      }
      return (...args) => { ops.push([prop, ...args]); return q; };
    } });
    return q;
  };
  return appels;
}

function app({ bien = {}, biens, sims = [SIM], charges = [TAXE], mois = [1, 2], maintenant = NOEL, ...etat } = {}) {
  const ctx = charger({ maintenant });
  const base = { sims, bilans: etat.allBilans || [], sci: etat.allSCI || [], loyers: etat.allLoyers || loyers(mois), charges };
  injecter(ctx, {
    currentUser: { id: 'u1' }, currentProfile: { role: 'user' }, currentPage: 'module-financier',
    userPrefs: { notaire_pct: 7, duree_credit_ans: 20, assurance_mois: 33, seuil_rentabilite: 5 },
    allBiens: biens || [{ ...BIEN, ...bien }], sfBiensCharges: true, allSCI: [], allLocataires: [],
    allLoyers: base.loyers, allCharges: charges, allBilans: [], mfExercice: 2026, mfTab: 'performance', ...etat,
  });
  const notifs = [];
  ctx.showNotif = (m, erreur) => notifs.push({ m, erreur: !!erreur });
  return { ctx, base, notifs, appels: brancher(ctx, base) };
}

// Ce qu'on LIT : les bulles des « ? » retirées, les espaces insécables ordinaires.
const lisible = html => html.replace(/<span class="sf-lex__x"[^>]*>[\s\S]*?<\/span>/g, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const euros = (ctx, n) => ctx.sfEur(n).replace(/\s+/g, ' ');
const resultat = html => (lisible(html).match(/Résultat foncier(?: · [^+\-\d]+)? ([+-]?[\d ]+ €)/) || [])[1];
async function declaration(options = {}, annee = 2026) {
  const a = app(options);
  await a.ctx.mfLirePrets();
  const html = a.ctx.mfSectionDeclaration(annee);
  return { ...a, html, texte: lisible(html) };
}
// Les intérêts d'une année, pris au moteur (vérifié à part : pret-reel.test.js).
const reference = (ctx, date, annee = 2026, sim = SIM) => Math.round(ctx.sfPretInteretsAnnee(
  ctx.sfPretAmortissement({ montant: sim.montant_emprunte, taux: sim.taux_interet, duree: sim.duree_ans, datePremiereEcheance: date }), annee) * 100) / 100;

// Le Suivi financier ouvert pour de vrai : la page, puis son onglet Performance.
async function ouvrirSuivi(ctx) {
  const els = { content: { innerHTML: '' }, 'mf-content': { innerHTML: '' } };
  ctx.document.getElementById = id => els[id] || null;
  await ctx.renderModuleFinancier(els.content);
  return els;
}

// ─── Le prêt réel dans la 2044 ──────────────────────────────────────────────

test('les intérêts des échéances de l\'exercice se déduisent, ligne 250', async () => {
  const { ctx, texte, html, appels } = await declaration({ bien: { date_premiere_echeance: '2025-01-05' } });
  const ref = reference(ctx, '2025-01-05');
  assert.ok(ref > 5000, `témoin : ${ref} € d'intérêts en 2026`);
  assert.ok(texte.includes(`L.250 — Intérêts d'emprunt ? ${euros(ctx, -ref)}`), texte);
  assert.equal(resultat(html), euros(ctx, 1800 - 300 - ref), 'loyers − charges − intérêts');
  assert.ok(texte.includes(`T2 Lyon · aucun bail en cours · intérêts ${euros(ctx, ref)}`), 'le bien dit ses intérêts, hors de la colonne des montants');
  assert.match(html, /assurance emprunteur et les frais d’emprunt se déclarent sur la même ligne/, 'le « ? » dit ce que la ligne ne compte pas');
  assert.doesNotMatch(texte, /estimation|\(est\.\)/i, 'jamais une estimation dans une déclaration');
  assert.ok(!appels.some(a => a.ops.some(o => ['insert', 'update', 'delete'].includes(o[0]))), 'afficher n\'écrit rien');
});

test('un prêt qui commence en cours d\'année : seules ses échéances comptent ; un prêt soldé ne déclare rien', async () => {
  const { ctx, html } = await declaration({ bien: { date_premiere_echeance: '2026-03-10' } });
  const ref = reference(ctx, '2026-03-10');
  assert.ok(ref > 0 && ref < ctx.sfInteretsAnnee(170000, 3.45, 25, 1), 'témoin : une année incomplète');
  assert.equal(resultat(html), euros(ctx, 1500 - ref));
  const solde = await declaration({ bien: { date_premiere_echeance: '2018-06-05' }, sims: [{ ...SIM, duree_ans: 5 }] });
  assert.doesNotMatch(solde.texte, /L\.250|non disponible/i, 'zéro intérêt connu n\'est pas une donnée absente');
  assert.equal(resultat(solde.html), '+' + euros(solde.ctx, 1500));
});

test('en cours d\'année, les échéances à venir ne comptent pas encore — comme les loyers', async () => {
  const { ctx, texte, html } = await declaration({ bien: { date_premiere_echeance: '2025-01-05' }, maintenant: new Date(2026, 2, 20, 12) });
  const a = ctx.sfPretAmortissement({ montant: 170000, taux: 3.45, duree: 25, datePremiereEcheance: '2025-01-05' });
  const troisMois = a.tableau.filter(l => ['2026-01-05', '2026-02-05', '2026-03-05'].includes(l.date)).reduce((s, l) => s + l.interets, 0);
  assert.ok(troisMois > 1000 && troisMois < reference(ctx, '2025-01-05') / 3, 'témoin : trois échéances sur douze');
  assert.ok(texte.includes(`Intérêts d'emprunt ? ${euros(ctx, -troisMois)}`), texte);
  assert.match(html, /échéances de 2026 déjà passées/, 'le « ? » le dit');
});

// ─── Sans date, sans prêt lisible : dire, ne pas inventer ───────────────────

test('sans date de première échéance, rien n\'est déduit, quel que soit l\'exercice, et l\'écran propose de la saisir', async () => {
  for (const annee of [2019, 2026]) {
    const { ctx, texte, html } = await declaration({}, annee);
    const sansInterets = annee === 2026 ? 1500 : 0;
    assert.equal(resultat(html), `${sansInterets ? '+' : ''}${euros(ctx, sansInterets)}`, `${annee} : le résultat ne porte aucun intérêt inventé`);
    assert.match(texte, /L\.250 — Intérêts d'emprunt Non disponible/, `${annee}`);
    assert.match(texte, /Résultat foncier · hors intérêts d’emprunt/, 'le résultat dit ce qu\'il ne compte pas');
    assert.match(texte, /Les intérêts du prêt ne sont pas déduits pour T2 Lyon : la date de la première échéance reste à renseigner\. Renseigner la date/);
    assert.match(texte, /T2 Lyon · aucun bail en cours · intérêts non disponibles/);
    assert.match(html, /onclick="sfAllerPret\(&quot;b1&quot;\)">Renseigner la date</, 'le bouton mène à la date de CE prêt');
  }
});

test('une date absurde vaut une date absente : l\'an 2 n\'est pas un prêt soldé', async () => {
  for (const d of ['0002-05-01', '2026-02-31', '1902-05-01', '2126-01-05']) {
    const { texte } = await declaration({ bien: { date_premiere_echeance: d } });
    assert.match(texte, /la date de la première échéance reste à renseigner/, d);
  }
  const { ctx } = app();
  assert.equal(ctx.sfPretDateValide('2026-02-05'), true, 'témoin');
});

test('un crédit dont on ne connaît pas le prêt se dit, un bien sans crédit se tait', async () => {
  const sansSim = await declaration({ bien: { mensualite_credit: 900 }, sims: [] });
  assert.match(sansSim.texte, /T2 Lyon : aucune simulation de crédit n’est retenue\. Renseigner le prêt/);
  assert.match(sansSim.texte, /L\.250 — Intérêts d'emprunt Non disponible/);
  const incomplete = await declaration({ bien: { date_premiere_echeance: '2025-01-05' }, sims: [{ ...SIM, taux_interet: null }] });
  assert.match(incomplete.texte, /la simulation retenue est incomplète\. Compléter le prêt/, 'un taux absent n\'est pas un taux zéro');
  const comptant = await declaration({ sims: [] });
  assert.doesNotMatch(comptant.texte, /L\.250|ne sont pas déduits|hors intérêts|non disponible/i, 'acheté sans crédit : rien à dire');
  assert.equal(resultat(comptant.html), '+' + euros(comptant.ctx, 1500));
  const tauxZero = await declaration({ sims: [{ ...SIM, taux_interet: 0 }] });
  assert.doesNotMatch(tauxZero.texte, /L\.250|ne sont pas déduits/, 'un prêt à taux zéro n\'a pas d\'intérêts : sa date n\'y change rien');
});

test('plusieurs prêts : ce qui est connu se déduit, le reste se compte et se nomme', async () => {
  const biens = [{ ...BIEN, date_premiere_echeance: '2025-01-05' }, { ...BIEN, id: 'b2', titre: 'Studio <img src=x>' }, { ...BIEN, id: 'b3', titre: 'T3 Nice' }];
  const { ctx, texte, html } = await declaration({ biens, sims: ['b1', 'b2', 'b3'].map(bien_id => ({ ...SIM, bien_id })) });
  const ref = reference(ctx, '2025-01-05');
  assert.ok(texte.includes(`Intérêts d'emprunt ? ${euros(ctx, -ref)}`), 'les intérêts connus');
  assert.match(texte, /Résultat foncier · intérêts d’emprunt incomplets/);
  assert.match(texte, /Les intérêts de deux prêts ne sont pas déduits\. Studio/);
  assert.match(html, /sfAllerPret\(&quot;b2&quot;\)/, 'le bouton mène au premier des deux');
  assert.doesNotMatch(html, /<img src=x>/, 'le titre d\'un bien est échappé');
});

// ─── Le prêt change, la lecture échoue ──────────────────────────────────────

test('un prêt changé se voit à l\'ouverture suivante du Suivi financier', async () => {
  const { ctx, base, appels } = app({ bien: { date_premiere_echeance: '2025-01-05' } });
  const avant = await ouvrirSuivi(ctx);
  assert.ok(lisible(avant['mf-content'].innerHTML).includes(euros(ctx, -reference(ctx, '2025-01-05'))), 'témoin : le prêt de 170 000 €');
  base.sims = [{ ...SIM, montant_emprunte: 100000 }];
  const apres = lisible((await ouvrirSuivi(ctx))['mf-content'].innerHTML);
  assert.ok(apres.includes(euros(ctx, -reference(ctx, '2025-01-05', 2026, base.sims[0]))), 'le prêt de 100 000 €');
  assert.ok(!apres.includes(euros(ctx, -reference(ctx, '2025-01-05'))), 'et plus l\'ancien');
  const lectures = appels.filter(a => a.table === 'simulations_credit');
  assert.equal(lectures.length, 2, 'une lecture par ouverture');
  const ops = lectures[0].ops;
  assert.doesNotMatch(ops.find(o => o[0] === 'select')[1], /\*/, 'les colonnes utiles seulement');
  assert.deepEqual(ops.filter(o => o[0] === 'eq').map(o => o.slice(1)), [['retenue', true], ['user_id', 'u1']]);
});

test('une lecture en échec se dit, et ne se retient pas', async () => {
  const { ctx, base, notifs } = app({ bien: { date_premiere_echeance: '2025-01-05' } });
  base.erreur = true;
  const els = await ouvrirSuivi(ctx);
  let texte = lisible(els['mf-content'].innerHTML);
  assert.match(texte, /Vos prêts n’ont pas pu être lus\. Leurs intérêts ne sont pas déduits\. Réessayer/);
  assert.match(texte, /Résultat foncier · hors intérêts d’emprunt/);
  await ctx.mfRelirePrets();
  assert.ok(notifs.some(n => n.erreur && /pas pu être lus/.test(n.m)), 'un second échec se dit aussi');
  base.erreur = false;
  await ctx.mfRelirePrets();
  texte = lisible(els['mf-content'].innerHTML);
  assert.ok(texte.includes(euros(ctx, -reference(ctx, '2025-01-05'))), '« Réessayer » redessine avec les intérêts');
  assert.doesNotMatch(texte, /pas pu être lus/);
});

test('le Suivi financier ne se dessine jamais dans une autre page', async () => {
  const { ctx } = app({ bien: { date_premiere_echeance: '2025-01-05' } });
  const els = await ouvrirSuivi(ctx);
  assert.match(els['mf-content'].innerHTML, /Déclaration fiscale/, 'témoin : la page se dessine quand on y est');
  // La page Locataires utilise le même conteneur `mf-content`.
  injecter(ctx, { currentPage: 'locataires' });
  els['mf-content'].innerHTML = 'LOCATAIRES';
  await ctx.mfRelirePrets();
  assert.equal(els['mf-content'].innerHTML, 'LOCATAIRES', 'la relecture des prêts a remplacé la page Locataires');
  els.content.innerHTML = 'LOCATAIRES';
  injecter(ctx, { currentPage: 'module-financier' });
  const ouverture = ctx.renderModuleFinancier({ innerHTML: '' });
  injecter(ctx, { currentPage: 'locataires' });   // on part pendant le chargement
  await ouverture;
  assert.equal(els.content.innerHTML, 'LOCATAIRES', 'une ouverture périmée a remplacé la page suivante');
});

// ─── Les intérêts saisis en charge ──────────────────────────────────────────

test('des intérêts saisis en charge remplacent le calcul : jamais déduits deux fois', async () => {
  const { ctx, texte, html } = await declaration({ bien: { date_premiere_echeance: '2025-01-05' }, charges: [TAXE, INTERETS] });
  assert.equal(resultat(html), euros(ctx, 1500 - 5700));
  assert.equal((texte.match(/L\.250/g) || []).length, 1, 'une seule ligne 250');
  assert.match(html, /T2 Lyon : le montant est celui que vous avez saisi en charge/, 'le « ? » dit d\'où vient le chiffre');
  // Saisis, ils valent aussi sans date, sans simulation, et quand les prêts ne se lisent pas.
  const sansDate = await declaration({ charges: [INTERETS] });
  assert.doesNotMatch(sansDate.texte, /ne sont pas déduits|non disponible/i);
  // Ceux d'une autre année, ou récupérables, n'en tiennent pas lieu.
  for (const autre of [{ date_charge: '2025-12-01' }, { recuperable_locataire: true }]) {
    const { ctx: c2, texte: t2 } = await declaration({ bien: { date_premiere_echeance: '2025-01-05' }, charges: [{ ...INTERETS, ...autre }] });
    assert.ok(t2.includes(euros(c2, -reference(c2, '2025-01-05'))), JSON.stringify(autre));
  }
});

// ─── La SCI : le bilan dit la même chose que l'écran ────────────────────────

const SCI = { allSCI: [{ id: 'sc1', nom_sci: 'SCI Exemple' }] };
const BIEN_SCI = { mode_detention: 'sci', sci_id: 'sc1', date_premiere_echeance: '2025-01-05' };
const FENETRE = ['detail-titre', 'detail-content', 'modal-detail', 'bf-resultat'];

test('« Valider l\'exercice » d\'une SCI à l\'IR enregistre les intérêts : plus d\'écart aussitôt', async () => {
  const { ctx, base, appels } = app({ bien: BIEN_SCI, ...SCI });
  const els = await ouvrirSuivi(ctx);
  const ref = reference(ctx, '2025-01-05');
  assert.equal(resultat(els['mf-content'].innerHTML), euros(ctx, 1500 - ref), 'témoin : la page');
  FENETRE.forEach(id => { els[id] = { innerHTML: '', textContent: '', style: {}, classList: { add() {}, remove() {}, contains: () => false }, setAttribute() {}, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} }; });
  await ctx.mfOpenBilanFeedModal();
  const fenetre = lisible(els['detail-content'].innerHTML);
  assert.ok(fenetre.includes(`L.250 — Intérêts d'emprunt −${euros(ctx, ref)}`), fenetre);
  assert.ok(fenetre.includes(`Résultat foncier estimé ${euros(ctx, 1500 - ref)}`), 'le même résultat que la page');
  await ctx.mfBilanFeedWrite();
  const ecrit = appels.find(a => a.table === 'bilans_comptables' && a.ops.some(o => o[0] === 'insert')).ops.find(o => o[0] === 'insert')[1];
  assert.equal(ecrit.ir_charges_deductibles['250'], ref);
  assert.equal(lire(ctx, 'allBilans').length, 1, 'le bilan écrit se relit aussitôt : la page gardait l\'ancien jusqu\'au rechargement');
  // L'exercice validé : la page suit sans rechargement, et ne signale aucun écart.
  base.bilans[0].statut = 'Validé';
  await ctx.mfLoadBilans(); ctx.mfRedessinerPerformance();
  const page = lisible(els['mf-content'].innerHTML);
  assert.match(page, /Validé/, 'témoin : l\'exercice est figé');
  assert.doesNotMatch(page, /d'écart/, 'un écart de la valeur des intérêts est revenu');
});

test('la fenêtre du bilan dit les intérêts qui manquent, et un écart invérifiable ne se chiffre pas', async () => {
  const fige = { id: 'bil1', sci_id: 'sc1', exercice: 2026, regime: 'IR', statut: 'Validé', ir_loyers_percus: 1800, ir_charges_deductibles: { 227: 300, 250: 5644 } };
  const { ctx } = app({ bien: { ...BIEN_SCI, date_premiere_echeance: null }, ...SCI, allBilans: [fige] });
  const els = await ouvrirSuivi(ctx);
  assert.doesNotMatch(lisible(els['mf-content'].innerHTML), /d'écart/);
  FENETRE.forEach(id => { els[id] = { innerHTML: '', textContent: '', style: {}, classList: { add() {}, remove() {}, contains: () => false }, setAttribute() {}, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} }; });
  await ctx.mfOpenBilanFeedModal();
  assert.match(lisible(els['detail-content'].innerHTML), /ne sont pas déduits pour T2 Lyon/);
});

test('une SCI à l\'IS garde son compte de résultat, sans ligne 250', async () => {
  const { texte } = await declaration({ bien: { ...BIEN_SCI, mensualite_credit: 900 }, ...SCI, allBilans: [{ sci_id: 'sc1', exercice: 2026, regime: 'IS', statut: 'Brouillon' }] });
  assert.match(texte, /Compte de résultat/, 'témoin');
  assert.doesNotMatch(texte, /L\.250|ne sont pas déduits/);
});

// ─── Les exports suivent l'écran ────────────────────────────────────────────

async function csv(options, mode) {
  const a = app(options);
  await a.ctx.mfLirePrets();
  const fichiers = [];
  a.ctx.Blob = class { constructor(parts) { this.texte = parts.join(''); } };
  a.ctx.sfTelechargerFichier = (nom, blob) => fichiers.push(blob.texte);
  a.ctx.mfExportDeclaration('propre', 2026, mode);
  assert.equal(fichiers.length, 1);
  return { ctx: a.ctx, lignes: fichiers[0].split('\r\n').map(l => l.split(';')) };
}
const nombre = s => Number(String(s).replace(',', '.'));

test('les deux exports portent les mêmes intérêts et le même résultat que l\'écran', async () => {
  const cas = { bien: { date_premiere_echeance: '2025-01-05' } };
  const { ctx, lignes } = await csv(cas, 'synthese');
  const ref = reference(ctx, '2025-01-05');
  const l250 = lignes.filter(l => l[1] === 'L.250');
  assert.equal(l250.length, 1);
  assert.deepEqual([l250[0][0], nombre(l250[0][3])], ["Intérêts d'emprunt", -ref], 'au centime, comme un relevé');
  assert.equal(nombre(lignes.find(l => l[0] === 'Résultat foncier')[3]).toFixed(2), (1500 - ref).toFixed(2));
  const detail = (await csv(cas, 'detail')).lignes.filter(l => l[5] === 'L.250');
  assert.equal(detail.length, 1);
  assert.deepEqual([detail[0][1], nombre(detail[0][8])], ['T2 Lyon', -ref]);
  // Saisis en charge : une ligne, la charge.
  const saisis = (await csv({ ...cas, charges: [TAXE, INTERETS] }, 'detail')).lignes.filter(l => l[5] === 'L.250');
  assert.deepEqual(saisis.map(l => [l[0], nombre(l[8])]), [['Charge déductible', -5700]]);
});

test('un export dit ce qui manque par une case vide, jamais par un zéro', async () => {
  const { lignes } = await csv({}, 'synthese');
  const manque = lignes.find(l => l[1] === 'L.250');
  assert.match(manque[0], /non disponibles · T2 Lyon : la date de la première échéance/);
  assert.equal(manque[3], '');
  assert.ok(lignes.some(l => l[0] === 'Résultat foncier, hors intérêts non disponibles' && nombre(l[3]) === 1500));
  const detail = (await csv({}, 'detail')).lignes.find(l => l[5] === 'L.250');
  assert.deepEqual([detail[0], detail[1], detail[8]], ["Intérêts d'emprunt non disponibles", 'T2 Lyon', '']);
});
