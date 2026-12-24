/* DES INTÉRÊTS D'EMPRUNT SAISIS EN CHARGE NE COMPTENT PAS DEUX FOIS (THO-174, v=118).

   La catégorie « Intérêts emprunt » sert la déclaration : on y reprend le relevé
   annuel de la banque. Cet argent est déjà sorti avec la mensualité du crédit.

   ⚠️ CE QUE CES GARDES EMPÊCHENT DE REVENIR (constats du 24/12/2026, v=117) :
     · le cashflow réel le retranchait une seconde fois, sur TOUS les écrans qui
       additionnent des charges : +288 € devenait −5 412 € ;
     · le rendement net, défini HORS crédit, baissait lui aussi ;
     · l'accueil cessait de dire « Aucune charge saisie », alors que le cashflow
       n'en comptait toujours aucune.

   Un test par écran, avec le même TÉMOIN : une charge ordinaire du même montant,
   elle, change le chiffre. Sans lui, un écran vide passerait.
   Validé par mutation le 24/12/2026 (liste dans THO-174). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter, lire } = require('./charger-app.js');
const { poser, IMMEUBLE, T3_LYON } = require('./donnees.js');

const INTERETS = { id: 'ch-int', bien_id: IMMEUBLE.id, date_charge: '2026-03-31', categorie: 'Intérêts emprunt',
  libelle: 'Relevé annuel', montant: 5700, frequence: 'Annuelle', recuperable_locataire: false, lissable: false };
const TRAVAUX = { ...INTERETS, id: 'ch-trav', categorie: 'Travaux entretien', libelle: 'Chaudière' };

const texte = html => html.replace(/[\u202F\u00A0]/g, ' ');

// Le 13 août 2026 : huit mois écoulés, 3 320 € encaissés, 55 € de charges.
function app(charge, bien = {}) {
  const ctx = charger({ maintenant: new Date('2026-08-13T12:00:00') });
  const d = poser(injecter, ctx);
  injecter(ctx, {
    allBiens: d.allBiens.map(b => b.id === IMMEUBLE.id ? { ...b, ...bien } : b),
    allCharges: charge ? [...d.allCharges, charge] : d.allCharges,
    currentUser: { id: 'u1' }, currentProfile: { role: 'user' }, mfExercice: 2026,
  });
  return ctx;
}
const immeuble = ctx => lire(ctx, 'allBiens').find(b => b.id === IMMEUBLE.id);

function dans(ctx, id, dessiner) {
  const els = { [id]: { innerHTML: '', querySelector: () => null } };
  ctx.document.getElementById = x => els[x] || null;
  dessiner(els[id]);
  return texte(els[id].innerHTML);
}
const ECRANS = {
  'bandeau du Suivi financier': { juste: '54 735 €', double: '60 435 €',
    rendre: ctx => dans(ctx, 'content', () => ctx.mfRenderShell()) },
  'Performance': { juste: '19 135 €', double: '24 835 €',
    rendre: ctx => { injecter(ctx, { mfPerfBienId: IMMEUBLE.id }); return dans(ctx, 'mf-content', el => ctx.renderMfPerformance(el)); } },
  'Portefeuille': { juste: '19 135 €', double: '24 835 €',
    rendre: ctx => dans(ctx, 'mf-content', el => ctx.renderMfPortefeuille(el)) },
  'Suivi mensuel': { juste: '19 135 €', double: '24 835 €',
    rendre: ctx => { injecter(ctx, { mfSuiviBienFilter: IMMEUBLE.id }); return dans(ctx, 'mf-content', el => ctx.renderMfSuivi(el)); } },
  // Fenêtre glissante de 12 mois : 3 320 − 55 − 33 600.
  'fiche › Locatif': { juste: '30 335 €', double: '36 035 €', rendre: async ctx => {
    injecter(ctx, { currentBienId: IMMEUBLE.id, currentPage: 'bien-detail', bienDetailTab: 'locatif' });
    const el = { innerHTML: '' }; await ctx.renderBienDetail(el); return texte(el.innerHTML); } },
  // Les trois biens acquis, par mois : (3 320 − 55 − 87 000) / 12.
  'accueil': { juste: '6 978 €', double: '7 453 €',
    rendre: ctx => { const el = { innerHTML: '' }; ctx.renderAccueil(el); return texte(el.innerHTML); } },
};

for (const [nom, e] of Object.entries(ECRANS)) {
  test(`${nom} : saisir ses intérêts ne change pas le cashflow réel`, async () => {
    assert.ok((await e.rendre(app())).includes(e.juste), `sans rien saisir : ${e.juste}`);
    const avec = await e.rendre(app(INTERETS));
    assert.ok(avec.includes(e.juste), `avec 5 700 € d’intérêts : toujours ${e.juste}`);
    assert.ok(!avec.includes(e.double), `jamais ${e.double}, où ils comptent deux fois`);
    assert.ok((await e.rendre(app(TRAVAUX))).includes(e.double), `TÉMOIN — 5 700 € de travaux donnent ${e.double}`);
  });
}

test('« Mes biens » et l’en-tête de la fiche : le même cashflow, avec ou sans ces intérêts', () => {
  const valeur = ch => { const ctx = app(ch); return ctx.cfDisplayData(immeuble(ctx)).value; };
  assert.equal(valeur(INTERETS), valeur());
  assert.ok(valeur(TRAVAUX) < valeur(), 'TÉMOIN — des travaux, eux, comptent');
});

test('mois par mois : le graphique d’une carte ne montre pas de trou en mars', () => {
  const mars = ch => { const ctx = app(ch); return ctx.mfCashflowMensuelExercice(immeuble(ctx), 2026)[2].cashflow; };
  assert.equal(mars(INTERETS), 830 - 2800);
  assert.equal(mars(TRAVAUX), 830 - 2800 - 5700, 'TÉMOIN');
  // Les barres et les courbes de Performance ont leur propre addition.
  const barre = ch => ECRANS.Performance.rendre(app(ch)).match(/title="Mars : \D?([\d ]+) €"/)[1];
  assert.equal(barre(INTERETS), '1 970');
  assert.equal(barre(TRAVAUX), '7 670', 'TÉMOIN');
});

test('lissés sur l’année, ils ne reviennent pas par fractions', () => {
  const cf = ch => { const ctx = app(ch); return ctx.mfReelExercice(immeuble(ctx), 2026).cashflow; };
  assert.equal(cf({ ...INTERETS, lissable: true }), -19135);
  assert.equal(cf({ ...TRAVAUX, lissable: true }), -19135 - 5700 / 12 * 8, 'TÉMOIN');
});

test('sans mensualité renseignée, ils sont la seule trace du crédit : ils comptent, une fois', () => {
  const ctx = app(INTERETS, { mensualite_credit: null });
  assert.equal(ctx.mfReelExercice(immeuble(ctx), 2026).cashflow, 3320 - 55 - 5700);
  assert.equal(ctx.mfCashflowReel12M(immeuble(ctx)).cashflow, 3320 - 55 - 5700);
});

test('le rendement net reste hors crédit, avec ou sans mensualité', () => {
  for (const bien of [{}, { mensualite_credit: null }]) {
    const rn = ch => { const ctx = app(ch, bien); return ctx.mfRendementNet(immeuble(ctx), 2026); };
    assert.equal(rn(INTERETS), rn());
    assert.ok(rn(TRAVAUX) < rn(), 'TÉMOIN — des travaux, eux, le baissent');
  }
  // Son « ? » disait « les loyers encaissés » : il porte sur les loyers dus.
  assert.match(ECRANS['bandeau du Suivi financier'].rendre(app()), /Les loyers dus moins les charges, hors crédit/);
});

test('la déclaration, elle, les déduit toujours', () => {
  for (const bien of [{}, { mensualite_credit: null }]) {
    const ctx = app(INTERETS, bien);
    const d = ctx.mfBilanFeedCompute([immeuble(ctx)], 2026, 'IR');
    assert.equal(d.parLigne['250'], 5700);
    assert.equal(d.chargesTotal, 5755);
    assert.equal(d.interets[0].etat, 'saisis');
  }
});

test('ce qui est laissé de côté se dit, là où l’on additionne et là où l’on liste', async () => {
  // La déclaration, sous Performance, a sa propre note : on lit la ligne des charges.
  const NOTE = /(Charges payées <small>· |enregistrées?, )hors intérêts d’emprunt/, MARQUE = 'déjà dans la mensualité';
  for (const nom of ['Performance', 'Portefeuille', 'Suivi mensuel', 'fiche › Locatif']) {
    const rendre = ECRANS[nom].rendre;
    assert.ok(NOTE.test(await rendre(app(INTERETS))), `${nom} : la note`);
    assert.ok(!NOTE.test(await rendre(app(TRAVAUX))), `${nom} : rien à dire sans intérêts saisis`);
    assert.ok(!NOTE.test(await rendre(app(INTERETS, { mensualite_credit: null }))), `${nom} : rien à dire quand ils comptent`);
  }
  for (const nom of ['Suivi mensuel', 'fiche › Locatif']) {
    assert.ok((await ECRANS[nom].rendre(app(INTERETS))).includes(MARQUE), `${nom} : la ligne de la charge`);
    assert.ok(!(await ECRANS[nom].rendre(app(TRAVAUX))).includes(MARQUE), nom);
  }
  // Le compte d'une carte suit son montant : 55 €, une charge.
  assert.match(await ECRANS.Portefeuille.rendre(app(INTERETS)), /1 charge enregistrée, hors intérêts d’emprunt/);
});

test('l’accueil ne prend pas des intérêts pour des charges', () => {
  const point = charges => {
    const ctx = app(); injecter(ctx, { allCharges: charges });
    return Array.from(ctx.sfPointsAttention()).find(p => p.cle === 'charge')?.titre;
  };
  assert.equal(point([]), 'Aucune charge saisie en 2026');
  assert.equal(point([INTERETS]), 'Aucune charge saisie en 2026, hors intérêts d’emprunt');
  assert.equal(point([TRAVAUX]), undefined, 'TÉMOIN — une vraie charge éteint le point');
  assert.equal(point([{ ...INTERETS, bien_id: T3_LYON.id }]), 'Aucune charge saisie en 2026, hors intérêts d’emprunt');
});

test('la saisie dit ce que cette catégorie fait, et elle seule', () => {
  const info = cat => {
    const ctx = app(), els = { 'charge-categorie': { value: cat }, 'charge-cerfa-info': { innerHTML: '' } };
    ctx.document.getElementById = id => els[id] || null;
    ctx.mfUpdateCerfaInfo();
    return els['charge-cerfa-info'].innerHTML;
  };
  assert.match(info('Intérêts emprunt'), /la mensualité du crédit les contient déjà/);
  assert.match(info('Taxe foncière'), /L\.227/);
  assert.doesNotMatch(info('Taxe foncière'), /mensualité/);
});
