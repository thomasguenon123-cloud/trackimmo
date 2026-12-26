/* LE COMPARATEUR FISCAL, RECALCULÉ À PART (v=131, THO-192) — « Aucune erreur ne peut
   être tolérée sur quelque chose d'aussi important » (Thomas, 26/12/2026).

   Les quatre régimes sont réécrits ici d'après les TEXTES, sans rien lire
   d'app.js ni de SF_FISCAL, puis comparés au calcul du site sur 4 000 biens tirés
   au hasard, toujours les mêmes. Une règle changée d'un seul côté se voit aussitôt :
   quand la loi change, on change les DEUX, chacun d'après le texte. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter } = require('./charger-app');

// Un hasard qui se répète : même graine, mêmes biens.
let graine = 20261226;
const hasard = () => { graine = (graine + 0x6D2B79F5) | 0; let t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const entre = (min, max, pas = 1) => min + pas * Math.floor(hasard() * ((max - min) / pas));
const parmi = liste => liste[Math.floor(hasard() * liste.length)];

function unBien() {
  const travaux = hasard() < 0.66 ? 0 : entre(0, 250000, 500);
  return { tmi: parmi([0, 11, 30, 41, 45]), loyerNu: entre(100, 6000, 5), loyerMeuble: entre(100, 8000, 5), mobilier: parmi([0, 5000, 30000]),
    chargesLoc: entre(0, 600, 5), copro: entre(0, 700, 5), assurance: entre(0, 120), taxeFonciere: entre(0, 500),
    cout: entre(40000, 900000, 500) + entre(0, 80000, 100) + travaux, travaux,
    mensualite: entre(0, 5000, 10), interets: entre(0, 40000, 50), assuranceEmprunteur: entre(0, 1500, 10) };
}

// L'impôt d'une année, régime par régime ; `null` au-delà du seuil d'un micro-régime.
function dApresLesTextes(b) {
  const tmi = b.tmi / 100, NU = tmi + 0.172, MEUBLE = tmi + 0.186;
  const payees = 12 * (b.copro + b.assurance + b.taxeFonciere), pret = b.interets + b.assuranceEmprunteur;
  const impots = {};
  // CGI art. 32 : loyers hors charges, 15 000 € au plus, imposés pour 70 %.
  const loyers = 12 * b.loyerNu;
  impots['nu-micro'] = loyers > 15000 ? null : loyers * 0.7 * NU;
  // CGI art. 31 et 156, I-3° : le loyer couvre d'abord les intérêts ; le déficit des autres
  // charges (20 € de gestion compris) s'impute sur les autres revenus, 10 700 € au plus.
  const autres = Math.max(0, 12 * (b.copro - b.chargesLoc)) + 12 * (b.assurance + b.taxeFonciere) + 20;
  const net = loyers - pret - autres;
  impots['nu-reel'] = net >= 0 ? net * NU : -Math.min(Math.min(autres, -net), 10700) * tmi;
  // CGI art. 50-0 : charges comprises, 83 600 € au plus, abattement de moitié, 305 € au moins.
  const recettes = 12 * (b.loyerMeuble + b.chargesLoc);
  impots['meuble-micro'] = recettes > 83600 ? null : Math.max(0, recettes - Math.max(recettes / 2, 305)) * MEUBLE;
  // CGI art. 39 C, loi de finances pour 2027 : 2,5 % hors terrain (un cinquième du prix et des
  // frais), 10 000 € au plus, et jamais au-delà de ce que les loyers laissent.
  const reste = recettes - payees - pret;
  const amortissement = Math.min(10000, ((b.cout - b.travaux) * 4 / 5 + b.travaux) / 40);
  impots['meuble-reel'] = Math.max(0, reste - amortissement) * MEUBLE;
  const tresorerie = loyer => 12 * (loyer + b.chargesLoc - b.mensualite) - payees;
  return Object.fromEntries(Object.entries(impots).map(([cle, impot]) =>
    [cle, impot === null ? null : { impot, reste: tresorerie(cle.startsWith('nu') ? b.loyerNu : b.loyerMeuble) - impot }]));
}

test('4 000 biens au hasard : le site et les textes trouvent le même impôt, au centime', () => {
  const ctx = charger({ maintenant: new Date(2026, 11, 26, 12) });
  injecter(ctx, { currentUser: { id: 'u1' }, userPrefs: {} });
  const vus = { compares: 0, horsSeuil: 0, plafond: 0, deficit: 0, perdu: 0 };
  for (let i = 0; i < 4000; i++) {
    const b = unBien(), attendu = dApresLesTextes(b), { regimes, meilleur } = ctx.sfFiscalCalcul(b);
    if (ctx.sfFiscalAmortissement(b) === 10000) vus.plafond++;
    for (const r of regimes) {
      const a = attendu[r.cle], ou = `${r.cle}, bien n° ${i} : ${JSON.stringify(b)}`;
      if (a === null) { vus.horsSeuil++; assert.equal(r.statut, 'non-applicable', ou); continue; }
      assert.equal(r.statut, 'ok', ou);
      assert.ok(Math.abs(r.impot - a.impot) < 0.005, `impôt ${r.impot} au lieu de ${a.impot} — ${ou}`);
      assert.ok(Math.abs(r.cfApresAn - a.reste) < 0.005, `cashflow ${r.cfApresAn} au lieu de ${a.reste} — ${ou}`);
      vus.compares++;
      if (r.impute > 0) vus.deficit++;
      if (r.perdu > 0) vus.perdu++;
    }
    const ordre = Object.entries(attendu).filter(([, a]) => a).sort((x, y) => y[1].reste - x[1].reste);
    if (ordre[0][1].reste - ordre[1][1].reste > 0.01) assert.equal(meilleur, ordre[0][0], `le plus favorable, bien n° ${i}`);
  }
  // Témoins : chaque situation délicate a bien été rencontrée, et souvent.
  for (const [quoi, n] of Object.entries(vus)) assert.ok(n > 300, `témoin « ${quoi} » : ${n} seulement`);
});
