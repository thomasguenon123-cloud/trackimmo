/* SANS MENSUALITÉ, UN CASHFLOW SE DIT « HORS CRÉDIT », PARTOUT (THO-195).

   ⚠️ CE QUE CES GARDES EMPÊCHENT DE REVENIR (constat du 26/12/2026) : un T2 à 99 000 €, loué 420 €,
   sans mensualité, affichait « +347 € par mois » dans le vert des gains, sans un mot sur le crédit.
   Le dossier remis à la banque écrivait même « Cashflow mensuel positif ».

   Un test par écran, avec deux TÉMOINS : une mensualité renseignée fait taire la mention, et des
   intérêts d'emprunt saisis en charge aussi, là où le chiffre les retranche (v=118). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter, lire } = require('./charger-app.js');
const { poser, IMMEUBLE, T3_LYON, T4_PARIS, EN_PROSPECTION, SCI_ID } = require('./donnees.js');

const texte = html => html.replace(/[\u202F\u00A0]/g, ' ');
const MENTION = /hors crédit/;
const INTERETS = { id: 'ch-int', bien_id: IMMEUBLE.id, date_charge: '2026-03-31', categorie: 'Intérêts emprunt',
  libelle: 'Relevé annuel', montant: 5700, frequence: 'Annuelle', recuperable_locataire: false, lissable: false };

// `sans` : les biens dont la mensualité n'est pas renseignée (0, la forme des vraies fiches).
function app(sans = [], charges = []) {
  const ctx = charger({ maintenant: new Date('2026-08-13T12:00:00') });
  const d = poser(injecter, ctx);
  injecter(ctx, {
    allBiens: d.allBiens.map(b => sans.includes(b.id) ? { ...b, mensualite_credit: 0 } : b),
    allCharges: [...d.allCharges, ...charges],
    currentUser: { id: 'u1' }, currentProfile: { role: 'user' }, mfExercice: 2026,
  });
  return ctx;
}
const bien = (ctx, id) => lire(ctx, 'allBiens').find(b => b.id === id);
const TOUS = [IMMEUBLE.id, T3_LYON.id, T4_PARIS.id];
function dans(ctx, id, dessiner) {
  const els = { [id]: { innerHTML: '', querySelector: () => null } };
  ctx.document.getElementById = x => els[x] || null;
  dessiner(els[id]);
  return texte(els[id].innerHTML);
}
async function fiche(ctx, id, onglet) {
  injecter(ctx, { currentBienId: id, currentPage: 'bien-detail', bienDetailTab: onglet });
  const el = { innerHTML: '' }; await ctx.renderBienDetail(el); return texte(el.innerHTML);
}
const morceau = (html, re) => { const m = html.match(re); assert.ok(m, `l'écran ne montre plus ${re}`); return m[0]; };
const kpis = (ctx, onglet) => { injecter(ctx, { bienOnglet: onglet }); return dans(ctx, 'sfb-kpis', () => ctx.renderBiensContent(lire(ctx, 'allBiens'))); };

/* Chaque écran, réduit au morceau qui porte le cashflow : la mention doit y être, pas ailleurs. */
const NICE = EN_PROSPECTION.id;
const ECRANS = {
  'tableau de Mes biens': [NICE, ctx => morceau(ctx.renderBiensTableau([bien(ctx, NICE)]), /<span class="sfb-cf__v[\s\S]*?<\/td>/)],
  'carte de Mes biens': [NICE, ctx => morceau(ctx.renderCard(bien(ctx, NICE)), /<div class="sfb-card__cf">[\s\S]*?<\/div>/)],
  'kanban': [NICE, ctx => morceau(ctx.renderKanbanCard(bien(ctx, NICE)), /<div class="kc-cf[\s\S]*?<\/div>/)],
  'total « Cashflow projeté »': [NICE, ctx => morceau(kpis(ctx, 'prospect'), /Cashflow projeté[\s\S]*?<\/div>/)],
  'en-tête de la fiche': [NICE, async ctx => morceau(await fiche(ctx, NICE, 'bien'), /<div class="sff-kpi sff-kpi--hi">[\s\S]*?<\/div>/)],
  'fiche › Finances': [NICE, async ctx => morceau(await fiche(ctx, NICE, 'finances'), /<span class="sff-solde__l">[\s\S]*?<\/div>/)],
  'fiche › Locatif, avant l’achat': [NICE, async ctx => morceau(await fiche(ctx, NICE, 'locatif'), /Projection locative[\s\S]*?Solde mensuel[\s\S]*?<\/div>/)],
  'fiche › Locatif, bien acquis': [IMMEUBLE.id, async ctx => morceau(await fiche(ctx, IMMEUBLE.id, 'locatif'), /<div class="sff-line sff-line--tot"><span class="sff-line__l"><span class="sf-lex">[\s\S]*?<\/div>/)],
  'accueil': [TOUS, ctx => { const el = { innerHTML: '' }; ctx.renderAccueil(el); return morceau(texte(el.innerHTML), /<span class="sf-kpi__sub">par mois[^<]*/); }],
  'Suivi financier, bandeau': [TOUS, ctx => morceau(dans(ctx, 'content', () => ctx.mfRenderShell()), /<span class="mfx-kpi__s">sur l’exercice[^<]*/)],
  'Portefeuille': [IMMEUBLE.id, ctx => morceau(ctx.mfCarteBien(bien(ctx, IMMEUBLE.id), 2026), /<div class="mfx-stat__s">[^<]*prévisionnel[^<]*/)],
  'Performance, le graphique': [IMMEUBLE.id, ctx => { injecter(ctx, { mfPerfBienId: IMMEUBLE.id });
    return morceau(dans(ctx, 'mf-content', el => ctx.renderMfPerformance(el)), /Cashflow consolidé par mois[\s\S]*?<\/p>/); }],
  'Performance, la composition': [IMMEUBLE.id, ctx => { injecter(ctx, { mfPerfBienId: IMMEUBLE.id });
    return morceau(dans(ctx, 'mf-content', el => ctx.renderMfPerformance(el)), /Composition du cashflow réel[\s\S]*?<\/p>/); }],
  'Suivi mensuel': [IMMEUBLE.id, ctx => { injecter(ctx, { mfSuiviBienFilter: IMMEUBLE.id });
    return morceau(dans(ctx, 'mf-content', el => ctx.renderMfSuivi(el)), /<span class="sff-line__l">Cashflow réel[\s\S]*?<\/div>/); }],
  'fiche › Finances, après travaux': [NICE, async ctx => { Object.assign(bien(ctx, NICE), { loyer_apres_travaux: 1300 });
    return morceau(await fiche(ctx, NICE, 'finances'), /Solde mensuel après travaux[^/]*/); }],
  'Marché, vos biens dans la commune': [NICE, ctx => { const el = { innerHTML: '' };
    ctx.renderMarcheResults(el, 'Nice', 'Alpes-Maritimes', '06088', '06000', {}, null, null);
    return morceau(texte(el.innerHTML), /<span class="cf [\s\S]*?<\/div>/); }],
  'carte d’une SCI': [IMMEUBLE.id, ctx => { const el = { innerHTML: '' }; ctx.renderAdmSCI(el);
    return morceau(texte(el.innerHTML), /Cashflow\/mois[^<]*/); }],
  'dossier banque': [NICE, ctx => morceau(texte(ctx.bkdocBuildPages(dossier(bien(ctx, NICE)))), /<div class="kpi-l">Cashflow[^<]*/)],
};
const dossier = b => ({ bien: b, preset: { nom: 'Banque' }, photoUrls: [], extraPhotos: [], profil: {} });
for (const [nom, [sans, rendre]] of Object.entries(ECRANS)) {
  test(`${nom} : « hors crédit » sans mensualité, et seulement alors`, async () => {
    assert.match(await rendre(app([].concat(sans))), MENTION);
    assert.doesNotMatch(await rendre(app()), MENTION, 'TÉMOIN — avec une mensualité, rien à dire');
  });
}

test('le constat : 99 000 €, 420 € de loyer, sans mensualité ; le formulaire dit la même chose que la fiche', () => {
  const ctx = app();
  const T2 = { statut: 'Renseignements Web', ville: 'Châtellerault', prix_affiche: 99000, loyer_en_etat: 420, charge_copro: 40, assurance_logement: 33 };
  for (const mensualite_credit of [undefined, null, 0, '0']) {
    const r = ctx.sfResumeCashflow(ctx.cfDisplayData({ ...T2, mensualite_credit }));
    assert.equal(texte(r.val), '+347 €', 'le chiffre reste');
    assert.equal(r.sub, 'par mois, hors crédit');
    assert.equal(r.court, 'Cashflow prévisionnel hors crédit', 'la barre du téléphone, qui n’a pas la seconde ligne');
  }
  const avec = ctx.sfResumeCashflow(ctx.cfDisplayData({ ...T2, mensualite_credit: 500 }));
  assert.equal(avec.sub, 'par mois');
  assert.equal(avec.court, 'Cashflow prévisionnel');
  // Sans chiffre, il n'y a rien à qualifier.
  const vide = ctx.cfDisplayData({ ...T2, loyer_en_etat: 0 });
  assert.equal(vide.horsCredit, false);
  assert.equal(ctx.sfResumeCashflow(vide).sub, '');
});

test('des intérêts saisis en charge comptent déjà : le réel n’est pas « hors crédit », le prévisionnel si', async () => {
  const ctx = app([IMMEUBLE.id], [INTERETS]), im = bien(ctx, IMMEUBLE.id);
  assert.equal(ctx.mfCashflowReel12M(im).hors_credit, false);
  assert.equal(ctx.mfReelExercice(im, 2026).hors_credit, false);
  const d = ctx.cfDisplayData(im);
  assert.equal(d.mode, 'reel');
  assert.equal(d.horsCredit, false);
  assert.match(texte(ctx.sfResumeCashflow(d).sub), /^par mois · prévisionnel \+[\d ]+ € hors crédit$/);
  for (const nom of ['fiche › Locatif, bien acquis', 'Performance, le graphique', 'Performance, la composition', 'Suivi mensuel']) {
    assert.doesNotMatch(await ECRANS[nom][1](app([IMMEUBLE.id], [INTERETS])), MENTION, nom);
  }
  // Les intérêts d'une autre année n'entrent pas dans l'exercice : son chiffre, lui, est hors crédit.
  const ancien = app([IMMEUBLE.id], [{ ...INTERETS, date_charge: '2024-03-31' }]);
  assert.equal(ancien.mfReelExercice(bien(ancien, IMMEUBLE.id), 2026).hors_credit, true, 'TÉMOIN');
});

test('un réel hors crédit le dit une fois, pas deux', () => {
  const ctx = app([IMMEUBLE.id]);
  assert.match(texte(ctx.sfResumeCashflow(ctx.cfDisplayData(bien(ctx, IMMEUBLE.id))).sub), /^par mois, hors crédit · prévisionnel \+[\d ]+ €$/);
});

test('un total dit combien de ses biens sont hors crédit', () => {
  const m = charger().sfMentionCredit;
  assert.deepEqual([[0, 3], [3, 3], [1, 1], [1, 3], [2, 3], [0, 0]].map(a => m(...a)),
    ['', 'hors crédit', 'hors crédit', 'dont 1 bien hors crédit', 'dont 2 biens hors crédit', '']);
  const un = app([T3_LYON.id]);
  assert.match(ECRANS['Suivi financier, bandeau'][1](un), /, dont 1 bien hors crédit$/);
  assert.match(ECRANS.accueil[1](un), /par mois, dont 1 bien hors crédit$/);
  assert.match(kpis(un, 'detenus'), /Cashflow mensuel[\s\S]*?dont 1 bien hors crédit/);
});

test('« À traiter » dit la même chose, et reste vrai avec des intérêts saisis', () => {
  const point = (...a) => Array.from(app(...a).sfPointsAttention()).find(p => p.cle === 'mensualite')?.enjeu;
  assert.equal(point([IMMEUBLE.id]), 'Son cashflow est affiché <strong>hors crédit</strong>.');
  assert.equal(point(TOUS), 'Leur cashflow est affiché <strong>hors crédit</strong>.');
  assert.equal(point([IMMEUBLE.id], [INTERETS]), 'Son cashflow ne compte pas la mensualité.');
  assert.equal(point(), undefined, 'TÉMOIN');
});

test('la fiche mène à la mensualité proposée, tant qu’elle manque', async () => {
  assert.match(await fiche(app([NICE]), NICE, 'finances'), /onclick="sfAllerCredit\([^)]*bien-nice[^)]*\)">Estimer la mensualité</);
  assert.doesNotMatch(await fiche(app(), NICE, 'finances'), /sfAllerCredit/);
  // La section visée existe, et c'est elle qui porte la mensualité.
  const ctx = app(); let ouvert;
  ctx.editBien = id => { ouvert = id; };
  ctx.sfAllerCredit(NICE);
  assert.equal(ouvert, NICE);
  const sec = lire(ctx, 'SFN_SECTIONS').find(s => s.id === lire(ctx, 'sfnVersSection'));
  assert.ok(sec.champs.some(c => c.k === 'mensualite_credit'));
});

test('le dossier remis à la banque ne présente pas un cashflow hors crédit comme un simple « positif »', () => {
  const ctx = app(), pages = b => texte(ctx.bkdocBuildPages(dossier(b)));
  const b = { ...bien(ctx, NICE), loyer_en_etat: 1600 };
  assert.match(pages(b), /Cashflow mensuel positif/, 'TÉMOIN — crédit compris');
  const sans = pages({ ...b, mensualite_credit: 0 });
  assert.doesNotMatch(sans, /Cashflow mensuel positif/);
  assert.equal(sans.match(/Cashflow mensuel hors crédit/g).length, 2, 'l’indicateur clé et la synthèse');
});

test('le lexique dit ce que « hors crédit » veut dire', () => {
  const l = lire(charger(), 'SF_LEXIQUE');
  for (const k of ['cashflow-reel', 'cashflow-previsionnel']) assert.match(l[k].texte, /« Hors crédit » : aucun crédit n'est compté/);
});
