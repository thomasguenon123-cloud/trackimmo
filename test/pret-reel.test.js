/* THO-5 · TRANCHE A — LE MOTEUR D'AMORTISSEMENT DU PRÊT RÉEL.

   Ce que ces tests garantissent :
     · le tableau d'amortissement est exact, échéance par échéance, contre un
       calcul de référence écrit ICI, indépendamment d'app.js (mensualité par
       exp/log1p, boucle de capitalisation différente, pas le même code) ;
     · la mensualité du prêt réel est LA MÊME que celle du simulateur
       (calcMensualite) : le simulateur et le prêt réel ne peuvent pas diverger ;
     · la somme des capitaux remboursés égale le montant emprunté, et le capital
       restant dû vaut zéro à la dernière échéance ;
     · les intérêts d'une année civile (pour préremplir la 2072) sont la somme
       des échéances de cette année, et valent zéro hors du prêt ;
     · un prêt à taux zéro se rembourse par parts égales, intérêts nulles ;
     · les dates suivent le calendrier : 31 janvier → 28 février, et la date de
       fin est la première échéance + (n − 1) mois ;
     · sans date de première échéance, le moteur calcule quand même (montants
       justes, dates à null) ;
     · des entrées absurdes (montant nul, durée nulle, taux négatif) rendent
       calculable:false — jamais un tableau mensonger.

   Validé par mutation le 11/12/2026 : taux mensuel t/100/12 remplacé par t/12
   (rouge), dernière échéance non ajustée (rouge), clamp de fin de mois retiré
   (rouge). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger } = require('./charger-app');

const ctx = charger({ maintenant: new Date(2026, 11, 11, 12) });

// ── Calcul de référence, écrit INDÉPENDAMMENT d'app.js ──────────────────────
// Mensualité par exp/log1p (app.js utilise Math.pow(1+tm,-n)), capitalisation
// ligne à ligne avec ajustement de la dernière échéance, tolérance au centime.
function reference(montant, tauxAnnuel, dureeAns) {
  const n = Math.round(dureeAns * 12);
  const tm = tauxAnnuel / 100 / 12;
  const mens = tm === 0 ? montant / n
    : montant * tm / (1 - Math.exp(-n * Math.log1p(tm)));
  let crd = montant;
  const lignes = [];
  for (let i = 1; i <= n; i++) {
    const interets = crd * tm;
    let capital = mens - interets;
    let paye = mens;
    if (i === n) { capital = crd; paye = crd + interets; }
    crd = Math.max(0, crd - capital);
    lignes.push({ i, interets, capital, total: paye, crd });
  }
  return { mens, lignes };
}

const pres = (x) => assert.ok(Math.abs(x) < 0.005, `écart de ${x} dépasse le demi-centime`);
const presEur = (x) => assert.ok(Math.abs(x) < 0.005, `écart de ${x} € dépasse le demi-centime`);

// ── Cas nominal : 200 000 € à 3,5 % sur 20 ans ──────────────────────────────
test('tableau d amortissement exact contre le calcul de reference', () => {
  const a = ctx.sfPretAmortissement({ montant: 200000, taux: 3.5, duree: 20, datePremiereEcheance: '2027-01-05' });
  assert.equal(a.calculable, true);
  assert.equal(a.n, 240);
  const r = reference(200000, 3.5, 20);
  pres(a.mensualiteHorsAssurance - r.mens);
  assert.equal(a.tableau.length, 240);
  a.tableau.forEach((ligne, k) => {
    pres(ligne.interets - r.lignes[k].interets);
    pres(ligne.capital - r.lignes[k].capital);
    presEur(ligne.total - r.lignes[k].total);
    presEur(ligne.crd - r.lignes[k].crd);
  });
});

test('la mensualite du pret reel est celle du simulateur (calcMensualite)', () => {
  const a = ctx.sfPretAmortissement({ montant: 200000, taux: 3.5, duree: 20 });
  assert.equal(a.mensualiteHorsAssurance, ctx.calcMensualite(200000, 3.5, 20));
});

test('somme des capitaux egale au montant emprunte, capital restant du final a zero', () => {
  const a = ctx.sfPretAmortissement({ montant: 200000, taux: 3.5, duree: 20 });
  const sommeCapitaux = a.tableau.reduce((s, l) => s + l.capital, 0);
  presEur(sommeCapitaux - 200000);
  // Zéro EXACT, pas « presque zéro » : la dernière échéance est ajustée pour
  // solder le restant dû au centime près. Sans cet ajustement, un résidu de
  // quelques milliardièmes d'euro subsisterait (tolérance du demi-centime le
  // cacherait — d'où l'égalité stricte, piquée par mutation le 11/12/2026).
  assert.equal(a.tableau[a.tableau.length - 1].crd, 0,
    'le capital restant du final doit être exactement zéro (dernière échéance ajustée)');
  // La dernière échéance est ajustée : son capital éteint exactement le
  // restant dû d'avant (le crd stocké est celui APRÈS paiement, donc zéro).
  const derniere = a.tableau[a.tableau.length - 1];
  presEur(a.tableau[a.n - 2].crd - derniere.capital);
});

test('la date de fin est la premiere echeance plus n moins un mois', () => {
  const a = ctx.sfPretAmortissement({ montant: 200000, taux: 3.5, duree: 20, datePremiereEcheance: '2027-01-05' });
  assert.equal(a.dateFin, '2046-12-05');
  assert.equal(a.tableau[0].date, '2027-01-05');
  assert.equal(a.tableau[1].date, '2027-02-05');
});

test('les dates suivent le calendrier : 31 janvier donne 28 fevrier', () => {
  const a = ctx.sfPretAmortissement({ montant: 12000, taux: 3.5, duree: 1, datePremiereEcheance: '2027-01-31' });
  assert.equal(a.tableau[0].date, '2027-01-31');
  assert.equal(a.tableau[1].date, '2027-02-28');
  assert.equal(a.tableau[11].date, '2027-12-31');
  assert.equal(a.dateFin, '2027-12-31');
});

// ── Intérêts de l'année civile (préremplissage de la 2072) ──────────────────
test('interets de l annee : cas verifiable a la main (12 000 EUR a 12 % sur 1 an)', () => {
  // tm = 1 % ; première échéance 2027-01-05. Intérêts de janvier = 12 000 × 1 % = 120.
  const a = ctx.sfPretAmortissement({ montant: 12000, taux: 12, duree: 1, datePremiereEcheance: '2027-01-05' });
  presEur(ctx.sfPretInteretsAnnee(a, 2027) - a.tableau.reduce((s, l) => s + l.interets, 0));
  presEur(a.tableau[0].interets - 120);
  // Tout le prêt tient sur l'année 2027 : rien en 2026 ni en 2028.
  presEur(ctx.sfPretInteretsAnnee(a, 2026));
  presEur(ctx.sfPretInteretsAnnee(a, 2028));
});

test('interets de l annee a cheval sur plusieurs annees civiles', () => {
  // Prêt de 2 ans commencé en juillet 2027 : il court jusqu'en juin 2029,
  // donc trois années civiles se partagent le tableau, et la somme des
  // intérêts de ces trois années fait le total des intérêts du prêt.
  const a = ctx.sfPretAmortissement({ montant: 50000, taux: 4, duree: 2, datePremiereEcheance: '2027-07-05' });
  const total = a.tableau.reduce((s, l) => s + l.interets, 0);
  presEur(ctx.sfPretInteretsAnnee(a, 2027) + ctx.sfPretInteretsAnnee(a, 2028)
        + ctx.sfPretInteretsAnnee(a, 2029) - total);
  presEur(ctx.sfPretInteretsAnnee(a, 2026));
  presEur(ctx.sfPretInteretsAnnee(a, 2030));
});

// ── Prêt à taux zéro ────────────────────────────────────────────────────────
test('pret a taux zero : parts egales, interets nulles', () => {
  const a = ctx.sfPretAmortissement({ montant: 24000, taux: 0, duree: 2, datePremiereEcheance: '2027-03-10' });
  assert.equal(a.calculable, true);
  presEur(a.mensualiteHorsAssurance - 1000);
  a.tableau.forEach((l) => { presEur(l.interets); presEur(l.capital - 1000); });
  presEur(a.tableau[23].crd);
});

// ── Sans date de première échéance ──────────────────────────────────────────
test('sans date de premiere echeance : montants justes, dates a null', () => {
  const a = ctx.sfPretAmortissement({ montant: 200000, taux: 3.5, duree: 20 });
  assert.equal(a.calculable, true);
  const r = reference(200000, 3.5, 20);
  pres(a.mensualiteHorsAssurance - r.mens);
  assert.equal(a.tableau.length, 240);
  a.tableau.forEach((l) => assert.equal(l.date, null));
  assert.equal(a.dateFin, null);
});

test('date de premiere echeance illisible : traitee comme absente', () => {
  const a = ctx.sfPretAmortissement({ montant: 12000, taux: 12, duree: 1, datePremiereEcheance: 'pas-une-date' });
  assert.equal(a.calculable, true);
  assert.equal(a.tableau[0].date, null);
  assert.equal(a.dateFin, null);
});

// ── Entrées absurdes ────────────────────────────────────────────────────────
test('entrees absurdes : calculable false, pas de tableau mensonger', () => {
  for (const cas of [
    { montant: 0, taux: 3.5, duree: 20 },
    { montant: -5000, taux: 3.5, duree: 20 },
    { montant: 200000, taux: -1, duree: 20 },
    { montant: 200000, taux: 3.5, duree: 0 },
    { montant: 200000, taux: 3.5, duree: -5 },
    {},
  ]) {
    const a = ctx.sfPretAmortissement(cas);
    assert.equal(a.calculable, false, `devrait refuser ${JSON.stringify(cas)}`);
    assert.equal(a.tableau, undefined);
  }
});
