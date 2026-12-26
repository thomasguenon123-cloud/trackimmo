/* LE COMPARATEUR FISCAL (v=108, règles de 2027 depuis la v=130) — un même bien,
   loué nu ou meublé, déclaré au micro ou au réel, détenu en propre (THO-6,
   demande de Thomas du 17/11/2026 ; THO-192, 26/12/2026).

   Ce qui est gardé ici :
   · les RÈGLES, relevées sur les sources officielles (notice 2044, brochure IR
     2026, BOFiP, code des impôts, budgets pour 2027) : elles vivent dans
     SF_FISCAL et seulement là ;
   · des CAS DE RÉFÉRENCE chiffrés à la main, régime par régime — dont le
     déficit foncier (imputé sur le revenu global, plafonné, ou reporté quand
     il vient des intérêts) et l'amortissement d'un meublé, qui ne crée jamais
     de déficit ;
   · « une donnée absente n'est jamais un chiffre » : sans tranche, sans loyer
     meublé, sans mobilier ou sans taux de crédit, le régime le dit au lieu de
     calculer sur un zéro ;
   · l'écran, RENDU (la fiche entière), et ce qui part en base : rien tant que
     les colonnes de la v=108 n'existent pas. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { charger, injecter, lire } = require('./charger-app');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const MASQUE = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');

const PREFS = { notaire_pct: 7, duree_credit_ans: 20, assurance_mois: 33, seuil_rentabilite: 5 };
const BIEN = {
  id: 'b1', titre: 'T2 Lyon', ville: 'Lyon', statut: '1ère offre - Envoyée', is_test: false,
  prix_affiche: 160000, frais_notaire: 11200, frais_agence: 5000, travaux: 3800, creation_sci: 200,
  loyer_en_etat: 700, charges_locataire_etat: 50, charge_copro: 100, assurance_logement: 15, taxe_fonciere: 70,
  mensualite_credit: 900, duree_credit_ans: 20,
};

function app(extra = {}) {
  const ctx = charger({ maintenant: new Date(2026, 10, 17, 12) });
  injecter(ctx, {
    currentUser: { id: 'u1' }, currentProfile: { role: 'user' }, userPrefs: { ...PREFS },
    allBiens: [], allSCI: [], allLocataires: [], allLoyers: [], allCharges: [], ...extra,
  });
  return ctx;
}

function dbEnregistreur(ctx, repondre = () => ({ data: [] })) {
  const appels = [];
  lire(ctx, 'db').from = (table) => {
    const ops = [];
    appels.push({ table, ops });
    const q = new Proxy({}, { get(_, prop) {
      if (prop === 'then') {
        const r = repondre(table, ops);
        return (res, rej) => Promise.resolve({ data: r.data, error: r.error || null }).then(res, rej);
      }
      return (...args) => { ops.push([prop, ...args]); return q; };
    } });
    return q;
  };
  return appels;
}
const ecritures = appels => appels.filter(a => a.ops.some(o => ['insert', 'update', 'delete'].includes(o[0])));
const proche = (a, b, msg, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${msg} : ${a} au lieu de ${b}`);
const regime = (calcul, cle) => calcul.regimes.find(r => r.cle === cle);
// Un texte de l'écran, ses espaces insécables remplacées par des ordinaires (typographie.test.js les garde).
const plat = t => t.replace(/[\u202f\u00a0]/g, ' ');

// Le cas de référence : 700 € en nu, 800 € en meublé, 30 % de tranche.
const ENTREE = {
  tmi: 30, loyerNu: 700, loyerMeuble: 800, mobilier: 5000, chargesLoc: 50, copro: 100, assurance: 15,
  taxeFonciere: 70, cout: 180000, travaux: 20000, mensualite: 900, interets: 5000, assuranceEmprunteur: 300,
};

// ─── Les règles ─────────────────────────────────────────────────────────────

test('les règles sont celles des textes officiels relus le 26/12/2026, et vivent à un seul endroit', () => {
  const F = lire(app(), 'SF_FISCAL');
  assert.equal(F.revenus, 2027, 'un bien acheté aujourd’hui ne se loue pas avant 2027');
  assert.deepEqual({ ...F.microFoncier }, { plafond: 15000, abattement: 0.30, optionReelAns: 3 }, 'micro-foncier : CGI art. 32, notice 2044');
  assert.deepEqual({ ...F.microBic }, { plafond: 83600, abattement: 0.50, abattementMin: 305 },
    'micro-BIC d’un meublé de longue durée, revenus 2026 à 2028 : CGI art. 50-0, BOFiP ACTU-2025-00127');
  assert.equal(F.loueurPro, 23000, 'loueur en meublé professionnel : CGI art. 155, IV');
  assert.equal(F.deficitGlobal, 10700, 'déficit foncier imputable sur le revenu global : CGI art. 156, I-3°');
  assert.equal(F.fraisGestionForfait, 20, 'frais de gestion forfaitaires : notice 2044, ligne 222');
  assert.deepEqual({ ...F.prelevements }, { nu: 0.172, meuble: 0.186 },
    'prélèvements sociaux : 17,2 % sur les revenus fonciers, 18,6 % sur un meublé (LFSS 2026)');
  assert.deepEqual(Array.from(F.tranches, t => t.taux), [0, 11, 30, 41, 45]);
  assert.deepEqual(Array.from(F.tranches, t => t.jusqua), [11855, 30230, 86438, 185919, null],
    'barème des revenus 2026 : loi de finances pour 2027, art. 2');
  assert.equal(F.bareme, 2026);
  assert.deepEqual({ ...F.amortissement }, { taux: 0.025, plafond: 10000, partTerrain: 0.20, mobilierEnPlus: false, dureeMobilier: 7 },
    'meublé au réel, loueur non professionnel : CGI art. 39 C, loi de finances pour 2027, art. 17');
  assert.deepEqual(JSON.parse(JSON.stringify(F.deficitEnergie)), { plafond: 21400, classes: ['E', 'F', 'G'], jusquAu: '2027-12-31' },
    'déficit foncier rehaussé pour des travaux d’énergie : CGI art. 156, I-3°');
  assert.equal(F.relance.partTravaux, 0.30, '« Relance logement » dans l’ancien : CGI art. 31, I, 1°, j');
  assert.equal(F.relance.ans, 9);
  assert.equal(F.relance.jusquAu, '2028-12-31');
  for (const s of F.sources) {
    const hote = new URL(s.url).hostname;
    assert.ok(['www.impots.gouv.fr', 'bofip.impots.gouv.fr', 'www.legifrance.gouv.fr'].includes(hote),
      `source non officielle : ${hote}`);
  }
  // La loi de finances : le texte adopté tant qu'elle n'est pas publiée ;
  // publiée, elle se cite chez Légifrance, avec sa date.
  assert.equal(new URL(F.loi.url).hostname, F.loi.publiee ? 'www.legifrance.gouv.fr' : 'www.assemblee-nationale.fr');
  if (F.loi.publiee) assert.match(F.loi.publiee, /^\d{4}-\d{2}-\d{2}$/);
  // Une règle écrite deux fois finit par diverger : les fonctions du
  // comparateur lisent SF_FISCAL, elles ne recopient aucun seuil ni aucun taux.
  const bloc = MASQUE.slice(MASQUE.indexOf('const SF_FISCAL = {'), MASQUE.indexOf('const SF_FISCAL_REGIMES'));
  const fonctions = [...MASQUE.matchAll(/^(?:async )?function sfFiscal[A-Za-z]*\s*\([\s\S]*?^\}/gm)].map(m => m[0]);
  assert.ok(fonctions.length >= 10, `témoin : ${fonctions.length} fonctions du comparateur lues`);
  for (const nombre of ['15000', '83600', '23000', '10700', '0.172', '0.186', '0.30', '0.50', '305',
    '0.025', '10000', '0.20', '21400', '2027-12-31', '2028-12-31', '11855', '185919']) {
    assert.ok(bloc.includes(nombre), `témoin : ${nombre} est bien dans SF_FISCAL`);
    const intrus = fonctions.filter(f => f.includes(nombre)).map(f => f.match(/function (\w+)/)[1]);
    assert.deepEqual(intrus, [], `${nombre} recopié hors de SF_FISCAL, dans ${intrus.join(', ')}`);
  }
});

// ─── Le crédit ──────────────────────────────────────────────────────────────

test('les intérêts d’une année : la part des mensualités qui ne rembourse pas le capital', () => {
  const ctx = app();
  // Référence indépendante : le tableau d'amortissement, mois par mois.
  const K = 200000, t = 3.6, d = 20, r = t / 100 / 12, n = d * 12;
  const M = K * r / (1 - Math.pow(1 + r, -n));
  let reste = K, an1 = 0, an2 = 0;
  for (let i = 1; i <= 24; i++) { const it = reste * r; if (i <= 12) an1 += it; else an2 += it; reste -= M - it; }
  proche(ctx.sfInteretsAnnee(K, t, d, 1), an1, 'intérêts de la première année');
  proche(ctx.sfInteretsAnnee(K, t, d, 2), an2, 'intérêts de la deuxième année');
  assert.ok(an1 > 7000 && an1 < 7200, `témoin : ${an1}`);
  let total = 0;
  for (let a = 1; a <= d; a++) total += ctx.sfInteretsAnnee(K, t, d, a);
  proche(total, ctx.sfSimCalcul({ montant: K, taux: t, duree: d }).interets, 'la somme des années fait le coût du crédit', 1);
  // Le capital d'une mensualité : l'inverse exact de calcMensualite.
  proche(ctx.sfCapitalDepuisMensualite(ctx.calcMensualite(K, t, d), t, d), K, 'capital retrouvé');
  proche(ctx.sfCapitalDepuisMensualite(1000, 0, 10), 120000, 'à taux nul');
  assert.equal(ctx.sfInteretsAnnee(0, 3, 20), null);
  assert.equal(ctx.sfCapitalDepuisMensualite(900, 3, 0), null);
});

test('le crédit pris en compte : la simulation retenue, sinon la fiche estimée, sinon aucun', () => {
  const ctx = app();
  const sim = { id: 's1', bien_id: 'b1', retenue: true, nom_simulation: 'Offre CA', montant_emprunte: 170000,
                taux_interet: 3.45, duree_ans: 25, assurance_mensuelle: 30 };
  const c1 = ctx.sfFiscalCredit(BIEN, [{ ...sim, retenue: false, id: 's0' }, sim], null);
  assert.equal(c1.origine, 'simulation');
  assert.equal(c1.nom, 'Offre CA');
  proche(c1.interets, ctx.sfInteretsAnnee(170000, 3.45, 25, 1), 'intérêts de la simulation retenue');
  assert.equal(c1.assurance, 360, 'l’assurance du prêt compte avec les intérêts');
  proche(c1.mensualite, ctx.sfSimCalcul({ montant: 170000, taux: 3.45, duree: 25, assurance: 30 }).mens, 'mensualité assurance comprise');

  const c2 = ctx.sfFiscalCredit(BIEN, [], { taux: 3.4, mention: 'Votre taux' });
  assert.equal(c2.origine, 'fiche');
  proche(c2.interets, ctx.sfInteretsAnnee(ctx.sfCapitalDepuisMensualite(900, 3.4, 20), 3.4, 20, 1), 'intérêts estimés de la fiche');
  assert.equal(c2.duree, 20);

  const c3 = ctx.sfFiscalCredit(BIEN, [], null);
  assert.equal(c3.interets, null, 'sans taux, les intérêts sont inconnus : jamais un intérêt inventé');
  assert.equal(c3.mensualite, 900);

  const c4 = ctx.sfFiscalCredit({ ...BIEN, mensualite_credit: null }, [], null);
  assert.deepEqual({ ...c4 }, { origine: 'aucun', mensualite: 0, interets: 0, assurance: 0 });
});

// ─── Le calcul ──────────────────────────────────────────────────────────────

test('cas de référence chiffré à la main : les quatre régimes et le plus favorable', () => {
  const ctx = app();
  const c = ctx.sfFiscalCalcul({ ...ENTREE });
  // Nu, micro-foncier : 8 400 € de loyers, abattement de 30 %.
  const nm = regime(c, 'nu-micro');
  proche(nm.base, 5880, 'base du micro-foncier');
  proche(nm.impotRevenu, 1764, 'impôt du micro-foncier');
  proche(nm.prelevements, 1011.36, 'prélèvements du micro-foncier (17,2 %)');
  proche(nm.cfAvantAn, -4020, 'cashflow avant impôt (même calcul que la fiche)');
  proche(nm.cfApresMois, -566.28, 'cashflow après impôt du micro-foncier');
  proche(nm.rendement, 2.2248, 'rendement après impôt du micro-foncier', 0.0001);
  // Nu, réel : 8 400 − 5 300 (intérêts et assurance) − 1 640 (charges + 20 €).
  const nr = regime(c, 'nu-reel');
  proche(nr.base, 1460, 'base du réel foncier');
  proche(nr.impot, 689.12, 'impôt et prélèvements du réel foncier');
  proche(nr.cfApresAn, -4709.12, 'cashflow après impôt du réel foncier');
  // Meublé, micro-BIC : 10 200 € de recettes — en meublé, les charges se
  // déclarent avec les loyers —, abattement de 50 %, prélèvements à 18,6 %.
  const mm = regime(c, 'meuble-micro');
  proche(mm.base, 5100, 'base du micro-BIC, charges comprises');
  proche(mm.impotRevenu, 1530, 'impôt du micro-BIC');
  proche(mm.prelevements, 948.6, 'prélèvements du micro-BIC (18,6 %)');
  proche(mm.cfApresAn, -5298.6, 'cashflow après impôt du micro-BIC');
  proche(mm.rendement, 2.97373, 'le mobilier entre dans le coût du meublé', 0.0001);
  // Meublé, réel : 10 200 € perçus − 2 220 € de charges − 5 300 € de crédit =
  // 2 680 € avant amortissement. L'amortissement, 2,5 % de 148 000 € (80 % de
  // 160 000 € et 20 000 € de travaux), soit 3 700 €, l'efface sans créer de
  // déficit, et ses 1 020 € de trop sont perdus : rien ne se reporte.
  const mr = regime(c, 'meuble-reel');
  assert.equal(mr.base, 0);
  assert.equal(mr.impot, 0);
  assert.equal(mr.reporte, 0, 'l’amortissement de trop ne se reporte plus (CGI art. 39 C, II, 3, b)');
  proche(mr.perdu, 1020, 'amortissement perdu');
  proche(mr.cfApresAn, -2820, 'cashflow après impôt du meublé au réel');
  assert.equal(c.meilleur, 'meuble-reel');
  for (const r of c.regimes) assert.equal(r.statut, 'ok', `${r.cle} : ${r.statut}`);
});

test('en meublé, tout ce qui est perçu se déclare, charges comprises ; en nu, les loyers seuls', () => {
  const ctx = app();
  // Le locataire paie 150 € de charges, la copropriété en coûte 100 : en nu,
  // les charges remboursées ne sont ni un revenu ni une dépense ; en meublé
  // au réel, 11 400 € perçus − 2 220 € payés − 5 300 € de crédit = 3 880 €.
  const c = ctx.sfFiscalCalcul({ ...ENTREE, chargesLoc: 150 });
  proche(regime(c, 'nu-micro').base, 5880, 'micro-foncier : loyers hors charges');
  proche(regime(c, 'meuble-micro').base, 5700, 'micro-BIC : 11 400 € de recettes, abattement de 50 %');
  proche(regime(c, 'meuble-reel').base, 3880 - 3700, 'meublé au réel : toutes les charges payées se déduisent');
  proche(regime(c, 'meuble-reel').impot, 180 * 0.486, 'et ce qui reste s’impose, prélèvements sociaux compris');
  proche(regime(c, 'nu-reel').base, 8400 - 5300 - (180 + 840) - 20, 'réel foncier : la copropriété remboursée ne se déduit pas');
});

test('location nue au réel : le déficit des charges s’impute (plafonné), celui des intérêts se reporte', () => {
  const ctx = app();
  // Les intérêts dépassent les loyers : toutes les autres charges s'imputent.
  const b = regime(ctx.sfFiscalCalcul({ ...ENTREE, tmi: 41, loyerNu: 400, chargesLoc: 0, mensualite: 600, interets: 9000,
    assuranceEmprunteur: 0, cout: 100000 }), 'nu-reel');
  proche(b.impute, 2240, 'charges imputées sur le revenu global');
  proche(b.reporte, 4200, 'déficit des intérêts reporté');
  proche(b.impotRevenu, -918.4, 'l’impôt baisse sur les autres revenus');
  assert.equal(b.prelevements, 0, 'les prélèvements sociaux ne se remboursent pas');
  proche(b.cfApresAn, -3701.6, 'cashflow après impôt');
  // Des charges au-delà du plafond : 10 700 € imputés, le reste reporté.
  const c = regime(ctx.sfFiscalCalcul({ ...ENTREE, loyerNu: 1000, chargesLoc: 0, copro: 2000, assurance: 0, taxeFonciere: 0,
    mensualite: 0, interets: 0, assuranceEmprunteur: 0 }), 'nu-reel');
  assert.equal(c.impute, 10700, 'plafond de 10 700 €');
  proche(c.reporte, 1320, 'au-delà du plafond, reporté');
  proche(c.impotRevenu, -3210, 'baisse d’impôt plafonnée');
});

/* LE MEUBLÉ AU RÉEL EN 2027 (THO-192) — chiffré à la main, puis recoupé avec les
   deux exemples que donnent les textes eux-mêmes. */
test('meublé au réel en 2027 : 2,5 % hors terrain, 10 000 € au plus, et le reste est perdu', () => {
  const ctx = app();
  const amort = (cout, travaux, mobilier = 5000) => ctx.sfFiscalAmortissement({ cout, travaux, mobilier });
  proche(amort(200000, 0), 4000, '2,5 % de 80 % de 200 000 €');
  proche(amort(200000, 50000), 4250, 'les travaux s’amortissent en entier : 2,5 % de (80 % de 150 000 € + 50 000 €)');
  // Le Gouvernement (amendement n° 1834) : un plafond de 10 000 € « permet
  // d'exclure les biens […] dont la valeur atteint jusqu'à 500 000 € ».
  proche(amort(500000, 0), 10000, 'le plafond se touche exactement à 500 000 €');
  assert.ok(amort(499000, 0) < 10000, 'témoin : en dessous, le plafond ne joue pas');
  assert.equal(amort(600000, 60000), 10000, 'au-delà, 10 000 € par an et pas un de plus');
  assert.equal(amort(100000, 900000), 2500, 'des travaux saisis au-delà du coût ne créent pas de valeur');

  // Le rapport de la commission des finances (n° 3291, tome II) : 200 000 €, 6 000 € de
  // frais, 11 040 € de loyers, 6 000 € de charges, tranche à 30 %. Il amortit 4 150 €
  // (les frais en entier) et trouve 433 € d'impôt ; ici le terrain pèse aussi sur les
  // frais : 4 120 €, donc 30 € de base et 14,58 € d'impôt de plus. Jamais moins.
  const rapport = regime(ctx.sfFiscalCalcul({ tmi: 30, loyerNu: 800, loyerMeuble: 920, mobilier: 5000, chargesLoc: 0, copro: 500,
    assurance: 0, taxeFonciere: 0, cout: 206000, travaux: 0, mensualite: 0, interets: 0, assuranceEmprunteur: 0 }), 'meuble-reel');
  proche(rapport.base, 920, 'base imposable : 890 € dans le rapport, plus 30 €');
  proche(rapport.impot, 447.12, 'impôt : 433 € dans le rapport, plus 14,58 €');
  assert.equal(rapport.perdu, 0, 'rien de perdu tant que les loyers suffisent');

  // Un immeuble au-dessus du plafond : 57 600 € perçus − 7 440 € − 18 000 € = 32 160 €.
  const immeuble = { tmi: 30, loyerNu: 4000, loyerMeuble: 4500, mobilier: 30000, chargesLoc: 300, copro: 0, assurance: 200,
    taxeFonciere: 420, cout: 708000, travaux: 60000, mensualite: 0, interets: 18000, assuranceEmprunteur: 0 };
  const im = regime(ctx.sfFiscalCalcul(immeuble), 'meuble-reel');
  proche(im.base, 22160, 'immeuble : 32 160 € − 10 000 €');
  proche(im.impot, 10769.76, 'immeuble : 48,6 % de la base');

  // Les charges et les intérêts dépassent les loyers : ce déficit-là se reporte dix
  // ans, l'amortissement n'y entre pas, il est perdu.
  const deficit = regime(ctx.sfFiscalCalcul({ ...ENTREE, interets: 9000 }), 'meuble-reel');
  assert.equal(deficit.base, 0);
  proche(deficit.reporte, 1320, 'déficit des charges et des intérêts : 11 520 € − 10 200 €');
  proche(deficit.perdu, 3700, 'l’amortissement ne creuse pas le déficit');
});

test('le mobilier d’un meublé : la lecture prudente, tant que l’administration n’a rien écrit', () => {
  const ctx = app();
  const impot = mobilier => regime(ctx.sfFiscalCalcul({ ...ENTREE, chargesLoc: 150, mobilier }), 'meuble-reel').impot;
  proche(impot(7000), impot(0), 'le mobilier baisse l’impôt sans que la loi le dise clairement');
  assert.match(ctx.sfFiscalAideRegime('meuble-reel'), /Pour le mobilier, rien n’est ajouté/, 'le choix n’est pas dit à l’écran');
  // L'autre lecture, en un seul mot à changer : le mobilier en plus, sur 7 ans.
  lire(ctx, 'SF_FISCAL').amortissement.mobilierEnPlus = true;
  proche(ctx.sfFiscalAmortissement({ cout: 500000, travaux: 0, mobilier: 7000 }), 11000, '10 000 € de logement et 1 000 € de mobilier');
  assert.match(ctx.sfFiscalAideRegime('meuble-reel'), /Le mobilier s’amortit en plus, sur 7 ans/);
});

test('ce que le tableau ne compte pas se dit, et seulement au bien concerné', () => {
  const ctx = app();
  // Ces lignes lisent la fiche : un nom de champ qui n'existe pas les ferait taire pour toujours
  // (`type` au lieu de `type_bien`, trouvé au banc le 26/12). Le registre des champs fait foi.
  const corps = MASQUE.slice(MASQUE.indexOf('function sfFiscalNotes('), MASQUE.indexOf('function sfFiscalSourcesHtml('));
  const lus = [...new Set([...corps.matchAll(/\bb\.([a-z_]+)/g)].map(m => m[1]))].sort();
  assert.deepEqual(lus, ['dpe_classe', 'prix_affiche', 'statut', 'type_bien'], 'les champs lus ont changé : les vérifier, puis cette liste');
  const connus = Array.from(lire(ctx, 'TI_BIENS').CHAMPS, c => c.k);
  for (const k of lus) assert.ok(connus.includes(k), `« ${k} » n’est pas un champ de la fiche`);
  const types = Array.from(lire(ctx, 'TI_BIENS').TOUS_LES_TYPES);
  for (const t of lire(ctx, 'SF_FISCAL').relance.types) assert.ok(types.includes(t), `« ${t} » n’est pas un type de bien`);
  const notes = (b = {}, e = {}) => ctx.sfFiscalNotes({ ...BIEN, type_bien: 'T2', ...b }, { ...ENTREE, travaux: b.travaux ?? BIEN.travaux, ...e }).map(plat).join('|');
  assert.equal(notes(), '', 'un bien ordinaire n’affiche rien de plus');
  // Loueur professionnel : plus de 23 000 € de recettes, charges comprises.
  assert.equal(notes({}, { loyerMeuble: 1860, chargesLoc: 50 }), '', '22 920 € : sous le seuil');
  assert.match(notes({}, { loyerMeuble: 1880, chargesLoc: 50 }), /au-delà de 23 000 € de recettes par an, vous devenez loueur professionnel si elles dépassent aussi/);
  assert.equal(notes({}, { loyerMeuble: null, chargesLoc: 3000 }), '', 'sans loyer meublé, rien à dire du meublé');
  // « Relance logement » : 30 % de travaux, dans un immeuble collectif, avant d'acheter.
  assert.equal(notes({ travaux: 47999 }), '', 'à peine sous 30 % du prix');
  assert.match(notes({ travaux: 48000 }), /dispositif « Relance logement », pas compté ici/);
  assert.match(notes({ travaux: 48000 }), /au moins 30 % du prix, 9 ans de location en résidence principale/);
  assert.match(notes({ travaux: 48000, type_bien: 'Immeuble' }), /Relance logement/);
  for (const type_bien of ['Maison', 'Parking', 'Autre', null]) assert.equal(notes({ travaux: 48000, type_bien }), '', `${type_bien} : pas un immeuble collectif`);
  assert.equal(notes({ travaux: 48000, statut: 'Acheté' }), '', 'le bien est acheté : la question ne se pose plus');
  // Travaux d'énergie : 21 400 € au lieu de 10 700 €, jusqu'à la fin de 2027.
  assert.match(notes({ dpe_classe: 'F' }), /de la classe F à D ou mieux avant la fin de 2027 portent à 21 400 € par an/);
  // Une règle affichée cite son article.
  assert.match(notes({}, { loyerMeuble: 1880, chargesLoc: 50 }), /article 155\)/);
  assert.match(notes({ travaux: 48000 }), /article 31\)/);
  assert.match(notes({ dpe_classe: 'F' }), /article 156\)/);
  assert.equal(notes({ dpe_classe: 'D' }), '', 'déjà D');
  assert.equal(notes({ dpe_classe: 'F', travaux: 0 }), '', 'sans travaux, rien à annoncer');
  // Ces deux règles ont une date de fin : après elle, elles ne se proposent plus.
  const tard = charger({ maintenant: new Date(2028, 0, 1, 12) });
  assert.equal(tard.sfFiscalNotes({ ...BIEN, type_bien: 'T2', dpe_classe: 'F' }, { ...ENTREE, travaux: 3800 }).length, 0, 'le 1er janvier 2028, 21 400 € n’existe plus');
  const apres = charger({ maintenant: new Date(2029, 0, 1, 12) });
  assert.equal(apres.sfFiscalNotes({ ...BIEN, type_bien: 'T2', travaux: 48000 }, { ...ENTREE, travaux: 48000 }).length, 0, '« Relance logement » s’arrête fin 2028');
});

test('les seuils des micro-régimes, et l’abattement minimal du micro-BIC', () => {
  const ctx = app();
  assert.equal(regime(ctx.sfFiscalCalcul({ ...ENTREE, loyerNu: 1250 }), 'nu-micro').statut, 'ok', '15 000 € pile : micro-foncier possible');
  const hors = regime(ctx.sfFiscalCalcul({ ...ENTREE, loyerNu: 1300 }), 'nu-micro');
  assert.equal(hors.statut, 'non-applicable');
  assert.match(hors.raison, /^loyers au-dessus de 15 000 € par an$/);
  // Le seuil du micro-BIC porte sur les loyers ET les charges : 6 950 € × 12 =
  // 83 400 € passe ; 6 970 € × 12 = 83 640 € ne passe pas.
  assert.equal(regime(ctx.sfFiscalCalcul({ ...ENTREE, loyerMeuble: 6900 }), 'meuble-micro').statut, 'ok');
  const horsBic = regime(ctx.sfFiscalCalcul({ ...ENTREE, loyerMeuble: 6920 }), 'meuble-micro');
  assert.equal(horsBic.statut, 'non-applicable', 'le seuil du micro-BIC compté sans les charges');
  assert.match(horsBic.raison, /^loyers et charges au-dessus de 83 600 € par an$/);
  const sansCharges = { ...ENTREE, chargesLoc: 0 };
  proche(regime(ctx.sfFiscalCalcul({ ...sansCharges, loyerMeuble: 40 }), 'meuble-micro').base, 175, 'abattement minimal de 305 €');
  assert.equal(regime(ctx.sfFiscalCalcul({ ...sansCharges, loyerMeuble: 20 }), 'meuble-micro').base, 0, 'jamais une base négative');
});

test('une donnée absente n’est jamais un chiffre : le régime dit ce qui manque', () => {
  const ctx = app();
  const sans = (modif, cle) => regime(ctx.sfFiscalCalcul({ ...ENTREE, ...modif }), cle);
  for (const cle of ['nu-micro', 'nu-reel', 'meuble-micro', 'meuble-reel']) {
    const r = sans({ tmi: null }, cle);
    assert.equal(r.statut, 'incomplet');
    assert.deepEqual(Array.from(r.manque), ['tmi'], `${cle} : sans tranche, pas d’impôt`);
    assert.equal(r.impot, undefined);
  }
  assert.deepEqual(Array.from(sans({ interets: null }, 'nu-reel').manque), ['credit'], 'intérêts inconnus : pas de réel');
  assert.equal(sans({ interets: null }, 'nu-micro').statut, 'ok', 'témoin : le micro n’a pas besoin des intérêts');
  assert.deepEqual(Array.from(sans({ loyerMeuble: null, mobilier: null }, 'meuble-micro').manque), ['loyer_meuble', 'mobilier']);
  assert.deepEqual(Array.from(sans({ loyerNu: 0 }, 'nu-micro').manque), ['loyer_nu'], 'un loyer à 0 n’est pas un loyer');
  const zero = sans({ mobilier: 0 }, 'meuble-reel');
  assert.equal(zero.statut, 'ok', 'un mobilier à 0 € est une saisie, pas une absence');
});

// ─── Ce que la fiche dit et garde ───────────────────────────────────────────

test('ce que la fiche dit au comparateur', () => {
  const ctx = app();
  const credit = { origine: 'fiche', mensualite: 900, interets: 4800, assurance: 0 };
  const e = ctx.sfFiscalEntree(BIEN, { credit, tmi: 30, saisies: null });
  assert.equal(e.loyerNu, 700, 'le loyer nu reprend le loyer estimé de la fiche');
  assert.equal(e.loyerMeuble, null);
  assert.equal(e.cout, 180000, 'en propre, la constitution d’une SCI ne compte pas dans le coût');
  assert.equal(e.travaux, 3800, 'les travaux, redits à part : ils s’amortissent sans terrain');
  assert.equal(e.interets, 4800);
  const e2 = ctx.sfFiscalEntree(BIEN, { credit, tmi: 25, saisies: { loyer_nu: 680, loyer_meuble: 820, mobilier: 0 } });
  assert.equal(e2.loyerNu, 680, 'une saisie l’emporte sur la proposition');
  assert.equal(e2.mobilier, 0);
  assert.equal(e2.tmi, null, 'une tranche qui n’existe pas n’est pas retenue');
  const e3 = ctx.sfFiscalEntree({ ...BIEN, loyer_en_etat: null, charge_copro: null }, { credit: null, tmi: 11 });
  assert.equal(e3.loyerNu, null, 'pas de loyer dans la fiche : pas de loyer nu');
  assert.equal(e3.copro, 0, 'une charge non renseignée compte pour 0, comme sur la fiche');
  assert.equal(e3.interets, null);
});

test('ce que la fiche garde pour le comparateur : trois montants, rien d’autre', () => {
  const ctx = app();
  const n = ctx.sfFiscalNormaliser({ loyer_nu: 700.555, loyer_meuble: -5, mobilier: 0, autre: 3, loyer_x: 'x' });
  assert.deepEqual({ ...n }, { loyer_nu: 700.56, mobilier: 0 });
  assert.deepEqual({ ...ctx.sfFiscalNormaliser({ loyer_nu: '700' }) }, {}, 'un texte n’est pas un montant');
  assert.deepEqual({ ...ctx.sfFiscalNormaliser([1, 2]) }, {});
  assert.deepEqual({ ...ctx.sfFiscalNormaliser(null) }, {});
  assert.deepEqual({ ...ctx.sfFiscalNormaliser({ mobilier: 1e9 }) }, {}, 'un montant démesuré ne passe pas');
});

// ─── L'écran ────────────────────────────────────────────────────────────────

test('la fiche rend le bloc « Après impôt » dans l’onglet Finances', async () => {
  const ctx = app({ allBiens: [{ ...BIEN, fiscalite: { loyer_meuble: 800, mobilier: 5000 } }], currentBienId: 'b1',
                    currentPage: 'bien-detail', bienDetailTab: 'finances', userPrefs: { ...PREFS, tmi: 30 } });
  const sim = { id: 's1', bien_id: 'b1', retenue: true, nom_simulation: '<img src=x onerror=alert(1)>', montant_emprunte: 170000,
                taux_interet: 3.45, duree_ans: 25, assurance_mensuelle: 30, created_at: '2026-10-01' };
  dbEnregistreur(ctx, table => ({ data: table === 'simulations_credit' ? [sim] : [] }));
  ctx.sfTauxParDefaut = async () => null;
  const el = { innerHTML: '' };
  await ctx.renderBienDetail(el);
  const html = el.innerHTML;
  const finances = html.slice(html.indexOf('data-pane="finances"'), html.indexOf('data-pane="visites"'));
  assert.ok(finances.length > 0, 'onglet Finances introuvable');
  assert.match(finances, /<h2 class="sff-block__t">Après impôt<span class="sf-lex sf-aide">/, 'le bloc et son « ? »');
  assert.match(finances, /id="sfcf-zone"/);
  // Les champs, hors de ce qui se recalcule ; chacun dit son unité et a sa place pour une erreur.
  const champs = finances.slice(finances.indexOf('sfcf-reglages'), finances.indexOf('id="sfcf-resultats"'));
  assert.equal((champs.match(/<input /g) || []).length, 3, 'les trois champs sont hors des résultats');
  assert.doesNotMatch(finances.slice(finances.indexOf('id="sfcf-resultats"')), /<input |sf-choix__o/, 'un champ se redessinerait à chaque saisie');
  assert.match(champs, /for="sfcf-loyer_meuble">Loyer meublé<span class="sf-sr-only"> en euros par mois<\/span><\/label>/);
  assert.match(champs, /aria-describedby="sfcf-mobilier-aide sfcf-mobilier-err"/);
  assert.match(champs, /<p class="sf-hint sf-hint--error" id="sfcf-mobilier-err" hidden><\/p>/);
  for (const lab of ['Location nue · micro-foncier', 'Location nue · réel', 'Meublé · micro-BIC', 'Meublé · réel']) {
    assert.ok(finances.includes(`<span class="sfcf-reg">${lab}</span>`), `régime absent : ${lab}`);
  }
  assert.equal((finances.match(/Le plus favorable/g) || []).length, 1, 'un seul régime est le plus favorable');
  assert.equal((finances.match(/class="sf-choix__o"/g) || []).length, 5, 'les cinq tranches');
  assert.match(finances, /data-v="30" aria-pressed="true"/, 'votre tranche est cochée');
  assert.match(finances, /<em class="sf-source">Règles fiscales des revenus 2027, vérifiées le 26 décembre 2026 : <a href="https:\/\/www\.(assemblee-nationale|legifrance\.gouv)\.fr\//, 'la loi, citée la première');
  assert.match(finances, /<a href="https:\/\/www\.impots\.gouv\.fr\//, 'les autres sources, citées à l’écran');
  assert.match(finances, /Estimation à valider avec un comptable/);
  // Chaque régime a son « ? », et aucun ne dit plus ce que la loi ne dit plus.
  for (const mots of ['70 % des loyers hors charges', 'jusqu’à 10 700 € par an se déduisent de vos autres revenus', '50 % de ce que verse le locataire',
    'limité à 2,5 % par an de la valeur du logement et des travaux, sans le terrain (compté à 20 % du prix et des frais), et à 10 000 € par an pour tous vos meublés', 'ce qui dépasse est perdu']) {
    assert.ok(plat(finances).includes(mots), `l’aide ne dit pas : ${mots}`);
  }
  assert.doesNotMatch(finances, /bâti sur|excédent/, 'une règle d’avant 2027 est encore à l’écran');
  assert.match(finances, /simulation retenue « &lt;img src=x onerror=alert\(1\)&gt; »/, 'le nom d’une simulation est échappé');
  assert.doesNotMatch(finances, /<img src=x/);
  assert.match(finances, /value="5 000"/, 'le mobilier gardé s’affiche comme il se saisit');
  assert.doesNotMatch(finances.slice(finances.indexOf('sfcf')), /sf-btn--primary/, 'le comparateur n’ajoute pas d’action principale');
  // Les montants passent par sfEur : espace fine insécable devant €.
  assert.doesNotMatch(finances, /\d €/, 'un montant écrit avec une espace ordinaire devant €');
  assert.equal(lire(ctx, 'sfFiscalCtx.bienId'), 'b1', 'le comparateur sait sur quel bien il se redessine');
});

test('un bien détenu via une SCI : un état vide complet, pas un calcul faux', () => {
  const ctx = app();
  const html = ctx.sfFiscalContenuHtml({ ...BIEN, mode_detention: 'sci' }, { sims: [] });
  for (const piece of ['sff-empty__ic', 'sff-empty__t', 'sf-lex sf-aide', 'sf-btn']) {
    assert.ok(html.includes(piece), `état vide incomplet : ${piece} manque`);
  }
  assert.doesNotMatch(html, /sfcf-row/, 'le calcul d’un bien détenu en propre s’affiche pour une SCI');
  assert.match(ctx.sfFiscalContenuHtml({ ...BIEN, mode_detention: 'propre' }, { sims: [] }), /sfcf-row/, 'témoin');
});

test('les lignes propres au bien se rendent sous le tableau, et nulle part ailleurs', () => {
  const ctx = app();
  const rendu = b => ctx.sfFiscalResultatsHtml({ ...BIEN, type_bien: 'Immeuble', ...b }, { sims: [] });
  assert.doesNotMatch(rendu({}), /sfcf-notes/, 'un bien ordinaire : aucune ligne, aucune liste vide');
  const html = rendu({ travaux: 60000, dpe_classe: 'G' });
  assert.ok(html.indexOf('<ul class="sfcf-notes"><li>') > html.lastIndexOf('sfcf-row'), 'les lignes ne sont pas sous le tableau');
  assert.equal((html.match(/<li>/g) || []).length, 2, '« Relance logement » et les travaux d’énergie');
});

test('tant que la loi n’est pas publiée, l’écran le dit ; publiée, il se tait', () => {
  const ctx = app();
  const pied = () => ctx.sfFiscalContenuHtml({ ...BIEN, mode_detention: 'propre' }, { sims: [] }).match(/<p class="sfcf-pied">[\s\S]*$/)[0];
  const F = lire(ctx, 'SF_FISCAL');
  F.loi.publiee = null;
  assert.match(pied(), /Le budget est adopté, pas encore publié : il peut encore changer\./);
  F.loi.publiee = '2026-12-31';
  assert.doesNotMatch(pied(), /pas encore publié/);
  assert.match(pied(), /Estimation à valider avec un comptable/, 'témoin');
});

// ─── Ce qui part en base ────────────────────────────────────────────────────

/* L'écran, réduit à ce que le comparateur touche : la zone des résultats, les
   cinq tranches, et un champ avec sa ligne d'erreur. La zone entière (champs
   compris) ne doit JAMAIS être redessinée : on perdrait le champ où l'on
   vient d'entrer, et au doigt le clavier se refermerait. */
function ecran(ctx) {
  const resultats = { innerHTML: '' };
  const tranches = [0, 11, 30, 41, 45].map(v => ({
    dataset: { v: String(v) }, attrs: {}, setAttribute(n, x) { this.attrs[n] = x; },
  }));
  const elements = {
    'sfcf-resultats': resultats,
    'sfcf-zone': { set innerHTML(v) { throw new Error('les champs du comparateur sont redessinés'); } },
  };
  const element = id => {
    if (!elements[id]) {
      elements[id] = id.endsWith('-err')
        ? { textContent: '', hidden: true }
        : { id, attrs: {}, classes: new Set(),
            classList: { toggle(c, on) { on ? elements[id].classes.add(c) : elements[id].classes.delete(c); } },
            setAttribute(n, x) { this.attrs[n] = x; }, removeAttribute(n) { delete this.attrs[n]; } };
    }
    return elements[id];
  };
  ctx.document.getElementById = id => (id ? element(id) : null);
  ctx.document.querySelectorAll = sel => (sel === '#sfcf-zone .sf-choix__o' ? tranches : []);
  // Un champ du comparateur, tel que l'écran le passe à sfFiscalSaisir.
  const champ = (k, value) => Object.assign(element(`sfcf-${k}`), { value, dataset: { k, bien: 'b1' } });
  const coche = () => tranches.filter(t => t.attrs['aria-pressed'] === 'true').map(t => Number(t.dataset.v));
  return { resultats, champ, coche, erreur: k => element(`sfcf-${k}-err`) };
}

test('votre tranche : gardée dans vos préférences si la colonne existe, en mémoire sinon', async () => {
  // Sans la colonne : rien n'est envoyé, le choix vaut pour la séance.
  const ctx = app({ allBiens: [{ ...BIEN }] });
  const appels = dbEnregistreur(ctx);
  const e = ecran(ctx);
  injecter(ctx, { sfFiscalCtx: { bienId: 'b1', sims: [], taux: null } });
  await ctx.sfFiscalChoisirTmi({ dataset: { v: '30' } });
  assert.equal(ecritures(appels).length, 0, 'une écriture part vers une colonne qui n’existe pas');
  assert.equal(ctx.sfFiscalTmi(), 30);
  assert.deepEqual(e.coche(), [30], 'la tranche se coche sur place');
  assert.match(e.resultats.innerHTML, /sfcf-row/, 'le tableau se recalcule');
  // Avec la colonne : la tranche part dans user_preferences, pour ce compte.
  const ctx2 = app({ allBiens: [{ ...BIEN }], userPrefs: { ...PREFS, tmi: null } });
  const appels2 = dbEnregistreur(ctx2);
  const e2 = ecran(ctx2);
  injecter(ctx2, { sfFiscalCtx: { bienId: 'b1', sims: [], taux: null } });
  await ctx2.sfFiscalChoisirTmi({ dataset: { v: '41' } });
  const w = ecritures(appels2);
  assert.equal(w.length, 1);
  assert.equal(w[0].table, 'user_preferences');
  assert.deepEqual({ ...w[0].ops.find(o => o[0] === 'update')[1] }, { tmi: 41 });
  assert.deepEqual(Array.from(w[0].ops.find(o => o[0] === 'eq')), ['eq', 'user_id', 'u1']);
  assert.deepEqual(e2.coche(), [41]);
  // Toucher le choix retenu le retire.
  await ctx2.sfFiscalChoisirTmi({ dataset: { v: '41' } });
  assert.equal(ctx2.sfFiscalTmi(), null);
  assert.deepEqual(e2.coche(), []);
  // Une tranche qui n'existe pas n'est jamais écrite.
  await ctx2.sfFiscalChoisirTmi({ dataset: { v: '25' } });
  assert.equal(ecritures(appels2).length, 2, 'une tranche hors barème est envoyée');
  // Un refus de la base se dit, et le choix précédent revient.
  const ctx3 = app({ allBiens: [{ ...BIEN }], userPrefs: { ...PREFS, tmi: 11 } });
  dbEnregistreur(ctx3, () => ({ data: null, error: { message: 'refus' } }));
  const e3 = ecran(ctx3);
  const notifs = [];
  ctx3.showNotif = (m, err) => notifs.push([m, !!err]);
  injecter(ctx3, { sfFiscalCtx: { bienId: 'b1', sims: [], taux: null } });
  await ctx3.sfFiscalChoisirTmi({ dataset: { v: '30' } });
  assert.equal(ctx3.sfFiscalTmi(), 11, 'un refus de la base laisse croire que la tranche est enregistrée');
  assert.deepEqual(e3.coche(), [11], 'l’écran revient à la tranche enregistrée');
  assert.equal(notifs.length, 1);
  assert.equal(notifs[0][1], true);
});

test('les saisies du bien : enregistrées si la colonne existe, refusées sous le champ si illisibles', async () => {
  const ctx = app({ allBiens: [{ ...BIEN, fiscalite: null }] });
  const appels = dbEnregistreur(ctx);
  const e = ecran(ctx);
  injecter(ctx, { sfFiscalCtx: { bienId: 'b1', sims: [], taux: null } });
  const notifs = [];
  ctx.showNotif = (m, err) => notifs.push([m, !!err]);
  const meuble = e.champ('loyer_meuble', '1 200,50');
  await ctx.sfFiscalSaisir(meuble);
  let w = ecritures(appels);
  assert.equal(w.length, 1);
  assert.equal(w[0].table, 'biens');
  assert.deepEqual(JSON.parse(JSON.stringify(w[0].ops.find(o => o[0] === 'update')[1])), { fiscalite: { loyer_meuble: 1200.5 } });
  assert.deepEqual(w[0].ops.filter(o => o[0] === 'eq').map(o => Array.from(o)), [['eq', 'id', 'b1'], ['eq', 'user_id', 'u1']]);
  assert.equal(meuble.value, '1 200,5', 'le montant s’affiche comme il se saisit');
  assert.match(e.resultats.innerHTML, /Meublé · micro-BIC/, 'le tableau se recalcule');
  // Illisible : refusé, en le disant sous le champ, et rien n'est envoyé.
  const mobilier = e.champ('mobilier', 'beaucoup');
  await ctx.sfFiscalSaisir(mobilier);
  assert.equal(ecritures(appels).length, 1, 'une saisie illisible est envoyée');
  assert.equal(e.erreur('mobilier').hidden, false, 'l’erreur ne se dit pas sous le champ');
  assert.equal(e.erreur('mobilier').textContent, '« beaucoup » n’est pas un nombre.');
  assert.equal(mobilier.attrs['aria-invalid'], 'true');
  assert.equal(mobilier.value, 'beaucoup', 'la saisie refusée reste là pour être corrigée');
  await ctx.sfFiscalSaisir(e.champ('mobilier', '-5'));
  assert.equal(e.erreur('mobilier').textContent, '« -5 » n’est pas un nombre.', 'un montant négatif passe');
  await ctx.sfFiscalSaisir(e.champ('mobilier', '20 000 000'));
  assert.equal(e.erreur('mobilier').textContent, 'Ce montant est trop élevé.');
  await ctx.sfFiscalSaisir(e.champ('mobilier', '0'));
  assert.equal(e.erreur('mobilier').hidden, true, 'une saisie corrigée efface l’erreur');
  assert.equal(mobilier.attrs['aria-invalid'], undefined);
  assert.equal(mobilier.value, '0', 'un mobilier à 0 € reste 0');
  assert.equal(ecritures(appels).length, 2);
  // Vidé : la valeur disparaît ; le loyer nu reprend alors celui de la fiche.
  await ctx.sfFiscalSaisir(e.champ('loyer_nu', '650'));
  const nu = e.champ('loyer_nu', '');
  await ctx.sfFiscalSaisir(nu);
  w = ecritures(appels);
  assert.deepEqual(JSON.parse(JSON.stringify(w.at(-1).ops.find(o => o[0] === 'update')[1])),
    { fiscalite: { loyer_meuble: 1200.5, mobilier: 0 } });
  assert.equal(nu.value, '700', 'le loyer nu vidé reprend le loyer de la fiche, à l’écran aussi');
  // Une valeur qui ne change rien ne part pas.
  const avant = ecritures(appels).length;
  await ctx.sfFiscalSaisir(e.champ('mobilier', '0'));
  assert.equal(ecritures(appels).length, avant, 'une saisie inchangée est envoyée');
  // Un champ inconnu n'est jamais écrit.
  await ctx.sfFiscalSaisir(e.champ('statut', 'Acheté'));
  assert.equal(ecritures(appels).length, avant);
  assert.equal(notifs.length, 0, 'rien ne s’annonce en bas d’écran : l’erreur est sous son champ');
  // Sans la colonne : en mémoire pour la séance, rien n'est envoyé.
  const ctx2 = app({ allBiens: [{ ...BIEN }] });
  const appels2 = dbEnregistreur(ctx2);
  const e2 = ecran(ctx2);
  injecter(ctx2, { sfFiscalCtx: { bienId: 'b1', sims: [], taux: null } });
  await ctx2.sfFiscalSaisir(e2.champ('mobilier', '4 000'));
  assert.equal(ecritures(appels2).length, 0, 'une écriture part vers une colonne qui n’existe pas');
  assert.deepEqual({ ...ctx2.sfFiscalSaisies(lire(ctx2, 'allBiens[0]')) }, { mobilier: 4000 });
  // Un refus de la base se dit, et le champ revient à ce qui est enregistré.
  const ctx3 = app({ allBiens: [{ ...BIEN, fiscalite: { mobilier: 3000 } }] });
  dbEnregistreur(ctx3, () => ({ data: null, error: { message: 'refus' } }));
  const e3 = ecran(ctx3);
  const notifs3 = [];
  ctx3.showNotif = (m, err) => notifs3.push([m, !!err]);
  injecter(ctx3, { sfFiscalCtx: { bienId: 'b1', sims: [], taux: null } });
  const mob3 = e3.champ('mobilier', '4 500');
  await ctx3.sfFiscalSaisir(mob3);
  assert.deepEqual({ ...ctx3.sfFiscalSaisies(lire(ctx3, 'allBiens[0]')) }, { mobilier: 3000 }, 'un refus laisse croire que la saisie est enregistrée');
  assert.equal(mob3.value, '3 000');
  assert.equal(notifs3.length, 1);
});

test('les envois partent l’un après l’autre : aucun ne se croise, aucune saisie n’est perdue', async () => {
  const ctx = app({ allBiens: [{ ...BIEN, fiscalite: {} }], userPrefs: { ...PREFS, tmi: null } });
  // Une base qui met du temps à répondre, et qui compte les envois en route.
  let enRoute = 0, auPlus = 0;
  const appels = [];
  lire(ctx, 'db').from = (table) => {
    const ops = [];
    appels.push({ table, ops });
    const q = new Proxy({}, { get(_, prop) {
      if (prop === 'then') {
        return (res, rej) => {
          enRoute++; auPlus = Math.max(auPlus, enRoute);
          return new Promise(r => setTimeout(r, 5)).then(() => { enRoute--; return { data: [], error: null }; }).then(res, rej);
        };
      }
      return (...args) => { ops.push([prop, ...args]); return q; };
    } });
    return q;
  };
  const e = ecran(ctx);
  injecter(ctx, { sfFiscalCtx: { bienId: 'b1', sims: [], taux: null } });
  await Promise.all([
    ctx.sfFiscalSaisir(e.champ('loyer_meuble', '850')),
    ctx.sfFiscalSaisir(e.champ('loyer_meuble', '850')),   // deux appuis : le second ne change rien
    ctx.sfFiscalSaisir(e.champ('mobilier', '4 000')),     // pendant l'envoi : attend son tour
    ctx.sfFiscalChoisirTmi({ dataset: { v: '30' } }),
  ]);
  const w = ecritures(appels);
  assert.equal(auPlus, 1, 'deux envois se croisent');
  assert.deepEqual(w.map(a => a.table), ['biens', 'biens', 'user_preferences'], 'une saisie est perdue, ou envoyée deux fois');
  assert.deepEqual(JSON.parse(JSON.stringify(w[1].ops.find(o => o[0] === 'update')[1])),
    { fiscalite: { loyer_meuble: 850, mobilier: 4000 } }, 'le second envoi part de ce que le premier a laissé');
  assert.equal(ctx.sfFiscalTmi(), 30, 'la tranche touchée pendant un envoi est perdue');
});

test('la fiche passe par le comparateur, et le comparateur par un seul calcul', () => {
  const corps = nom => {
    const debut = SRC.search(new RegExp('^(?:async )?function ' + nom + '\\s*\\(', 'm'));
    const suite = SRC.slice(debut + 1).search(/^(?:async )?function [A-Za-z0-9_$]+\s*\(/m);
    return SRC.slice(debut, debut + 1 + suite).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
  };
  assert.match(corps('renderBienDetail'), /\$\{sfFiscalBlocHtml\(b, \{ sims, taux: null \}\)\}/);
  assert.match(corps('renderBienDetail'), /sfFiscalPreparer\(b, sims\);\n\}/, 'le taux proposé n’est jamais lu pour le comparateur');
  assert.match(corps('sfFiscalResultatsHtml'), /const entree = sfFiscalEntree\(b, \{ credit, tmi, saisies \}\);\s*const calcul = sfFiscalCalcul\(entree\);/);
  assert.equal((MASQUE.match(/sfFiscalCalcul\(/g) || []).length, 2, 'un second calcul du comparateur');
});
