/* THO-5 · TRANCHE C — LES INTÉRÊTS D'EMPRUNT DU PRÊT RÉEL DANS LA 2044.

   Ce que ces tests garantissent :
     · la déclaration 2044 affiche la ligne L.250 — Intérêts d'emprunt, avec les
       intérêts RÉELS de l'exercice quand la date de première échéance est
       connue (somme des échéances de l'année civile, moteur des tranches A/B) ;
     · sans date, l'estimation « 1re année du prêt » s'affiche COMME UNE
       estimation — jamais présentée comme le chiffre à déclarer ;
     · sans crédit retenu, ou avec une simulation incomplète : pas de ligne, et
       le résultat foncier ne bouge pas — une donnée absente n'est jamais un
       chiffre ;
     · un prêt soldé avant l'exercice ne affiche rien (zéro d'intérêts cette
       année-là, pas de ligne à déclarer) ;
     · le résultat foncier de l'écran ET des deux exports CSV tient compte des
       intérêts ; à l'IS (PCG) la ligne n'apparaît pas ;
     · la lecture des simulations retenues ne sélectionne que le nécessaire et
       NE écrit RIEN en base.

   Scénario testé : la section Déclaration fiscale du Suivi financier rendue
   par mfSectionDeclaration, sur un bien acheté en propre — le cas de Thomas.

   Validé par mutation le 12/12/2026 (voir la preuve dans THO-5) : la condition
   `total > 0` retirée de l'affichage (rouge : la ligne L.250 apparaissait pour
   un prêt soldé), le retrait des intérêts du résultat retiré (rouge : le
   résultat foncier ne descendait plus des intérêts). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter, lire } = require('./charger-app');

const BIEN = {
  id: 'b1', titre: 'T2 Lyon', ville: 'Lyon', statut: 'Acheté', is_test: false,
  mode_detention: 'propre', prix_affiche: 160000,
};
const SIM = { bien_id: 'b1', retenue: true, nom_simulation: 'Offre Crédit Mutuel',
              montant_emprunte: 170000, taux_interet: 3.45, duree_ans: 25 };
const LOYERS = [
  { bien_id: 'b1', annee: 2026, mois: 1, statut: 'Payé', montant_encaisse: '900', date_encaissement: '2026-01-05' },
  { bien_id: 'b1', annee: 2026, mois: 2, statut: 'Payé', montant_encaisse: '900', date_encaissement: '2026-02-05' },
];
const CHARGES = [
  { bien_id: 'b1', date_charge: '2026-03-15', montant: '300', categorie: 'Taxe foncière', recuperable_locataire: false },
];

function app(extra = {}) {
  const ctx = charger({ maintenant: new Date(2026, 11, 12, 12) });
  injecter(ctx, {
    currentUser: { id: 'u1' }, currentProfile: { role: 'user' },
    userPrefs: { notaire_pct: 7, duree_credit_ans: 20, assurance_mois: 33, seuil_rentabilite: 5 },
    allBiens: [{ ...BIEN, ...extra.bien }], allSCI: [], allLocataires: [],
    allLoyers: LOYERS, allCharges: CHARGES, allBilans: [],
    ...extra.etat,
  });
  ctx.showNotif = () => {};   // la notification touche le DOM : doublée
  return ctx;
}

// Client Supabase enregistreur (même procédé que pret-reel-ecran.test.js).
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

// Rend la section déclaration, après avoir laissé le chargement des crédits aboutir.
async function declaration(extra = {}, sim = SIM) {
  const ctx = app(extra);
  const sims = sim ? [sim] : [];
  const appels = dbEnregistreur(ctx, table => ({ data: table === 'simulations_credit' ? sims : [] }));
  await lire(ctx, 'mfPretChargerCredits()');   // le premier rendu kick la lecture
  const html = ctx.mfSectionDeclaration(2026);
  return { ctx, html, appels };
}

// La valeur attendue des intérêts 2026, prise au moteur validé en tranche A.
function refInterets(ctx, bien = {}) {
  return ctx.sfPretInteretsAnnee(
    ctx.sfPretAmortissement({ montant: SIM.montant_emprunte, taux: SIM.taux_interet,
                              duree: SIM.duree_ans, ...bien }),
    2026);
}

// ─── La ligne L.250 et le résultat foncier ─────────────────────────────────

test('la 2044 affiche les intérêts réels de l exercice et les déduit du résultat', async () => {
  const { ctx, html, appels } = await declaration({ bien: { date_premiere_echeance: '2025-01-05' } });
  const ref = refInterets(ctx, { datePremiereEcheance: '2025-01-05' });
  assert.ok(ref > 0, `témoin : les intérêts 2026 du prêt (${ref} €)`);
  // NB : le libellé Cerfa passe par esc() — l'apostrophe ressort &#39;.
  assert.match(html, /L\.250 — Intérêts d(?:'|&#39;)emprunt/);
  assert.match(html, new RegExp(ctx.sfEur(-ref).replaceAll('.', '\\.').replace(/[€]/g, '€')),
    'le montant affiché est la somme réelle des échéances de l exercice');
  assert.match(html, /prêt réel, exercice 2026/, 'la source du chiffre est dite');
  // Le résultat foncier tient compte des intérêts : 1 800 de loyers − 300 de charges − les intérêts.
  const attendu = ctx.sfEur(1800 - 300 - ref);
  assert.match(html, new RegExp(`Résultat foncier[\\s\\S]{0,200}${attendu.replaceAll('.', '\\.')}`),
    'le résultat foncier descend des intérêts d emprunt');
  // Une lecture de plus dans la session, jamais une écriture.
  assert.equal(ecritures(appels).length, 0, 'aucune écriture en base');
});

test('sans date de première échéance : l estimation année 1 est dite comme telle', async () => {
  const { ctx, html } = await declaration({});
  const est = ctx.sfInteretsAnnee(SIM.montant_emprunte, SIM.taux_interet, SIM.duree_ans, 1);
  assert.ok(est > 0, `témoin : l'estimation année 1 (${est} €)`);
  assert.match(html, /L\.250 — Intérêts d(?:'|&#39;)emprunt/);
  assert.match(html, new RegExp(ctx.sfEur(-est).replaceAll('.', '\\.')));
  assert.match(html, /estimation/, 'le chiffre approximé ne se présente pas comme le chiffre réel');
  assert.match(html, /1re échéance/, 'on dit comment passer à l exercice réel');
  assert.doesNotMatch(html, /prêt réel, exercice 2026/);
});

test('sans crédit retenu : pas de ligne L.250 et résultat inchangé', async () => {
  const { ctx, html } = await declaration({}, null);
  assert.doesNotMatch(html, /L\.250/);
  assert.doesNotMatch(html, /Intérêts d'emprunt/, 'aucune trace d intérêts sans crédit');
  const attendu = ctx.sfEur(1800 - 300);
  assert.match(html, new RegExp(`Résultat foncier[\\s\\S]{0,200}${attendu.replaceAll('.', '\\.')}`),
    'le résultat reste loyers − charges');
});

test('un prêt soldé avant l exercice n affiche rien', async () => {
  const { ctx, html } = await declaration({ bien: { date_premiere_echeance: '2020-06-05' } },
    { ...SIM, montant_emprunte: 80000, taux_interet: 3, duree_ans: 5 });
  const zero = ctx.sfPretInteretsAnnee(
    ctx.sfPretAmortissement({ montant: 80000, taux: 3, duree: 5, datePremiereEcheance: '2020-06-05' }), 2026);
  assert.equal(zero, 0, 'témoin : le prêt est terminé avant 2026');
  assert.doesNotMatch(html, /L\.250/, 'une ligne à 0 ne déclare rien — pas de bruit');
});

test('un prêt qui démarre en cours d exercice : seules ses échéances comptent', async () => {
  const { ctx, html } = await declaration({ bien: { date_premiere_echeance: '2026-03-10' } });
  const ref = refInterets(ctx, { datePremiereEcheance: '2026-03-10' });
  const anneeComplete = ctx.sfInteretsAnnee(SIM.montant_emprunte, SIM.taux_interet, SIM.duree_ans, 1);
  assert.ok(ref > 0 && ref < anneeComplete,
    `témoin : une année incomplète (${ref} € < année type ${anneeComplete} €)`);
  assert.match(html, new RegExp(ctx.sfEur(-ref).replaceAll('.', '\\.')));
});

test('une simulation retenue incomplète n est jamais chiffrée', async () => {
  const { html } = await declaration({}, { ...SIM, taux_interet: null });
  assert.doesNotMatch(html, /L\.250/, 'un taux absent ne devient pas un taux zéro');
});

// ─── Le régime : la 2044 oui, l'IS non ─────────────────────────────────────

test('une SCI à l IS (compte de résultat) ne montre pas la ligne 250', async () => {
  const { html } = await declaration({
    bien: { mode_detention: 'sci', sci_id: 'sc1' },
    etat: { allSCI: [{ id: 'sc1', nom_sci: 'SCI du Nord' }],
            allBilans: [{ sci_id: 'sc1', exercice: 2026, regime: 'IS', statut: 'Brouillon' }] },
  });
  assert.doesNotMatch(html, /L\.250/, 'à l IS, la ligne 250 de la 2044 n a rien à faire ici');
  assert.match(html, /Compte de résultat/);
});

test('une SCI à l IR (déclaration 2044) montre la ligne 250', async () => {
  const { ctx, html } = await declaration({
    bien: { mode_detention: 'sci', sci_id: 'sc1', date_premiere_echeance: '2025-01-05' },
    etat: { allSCI: [{ id: 'sc1', nom_sci: 'SCI du Nord' }],
            allBilans: [{ sci_id: 'sc1', exercice: 2026, regime: 'IR', statut: 'Brouillon' }] },
  });
  const ref = refInterets(ctx, { datePremiereEcheance: '2025-01-05' });
  assert.match(html, /L\.250 — Intérêts d(?:'|&#39;)emprunt/);
  assert.match(html, new RegExp(ctx.sfEur(-ref).replaceAll('.', '\\.')));
});

// ─── Les exports CSV suivent l'écran ───────────────────────────────────────

function bancExport(ctx) {
  const fichiers = [];
  ctx.Blob = class { constructor(parts) { this.texte = parts.join(''); } };
  ctx.sfTelechargerFichier = (nom, blob) => fichiers.push({ nom, texte: blob.texte });
  return fichiers;
}

test('l export synthèse embarque la ligne L.250 et le résultat la prend en compte', async () => {
  const { ctx } = await declaration({ bien: { date_premiere_echeance: '2025-01-05' } });
  const fichiers = bancExport(ctx);
  ctx.mfExportDeclaration('propre', 2026, 'synthese');
  assert.equal(fichiers.length, 1);
  const csv = fichiers[0].texte;
  const ref = refInterets(ctx, { datePremiereEcheance: '2025-01-05' });
  assert.match(csv, /Intérêts d'emprunt;L\.250/, 'la ligne Cerfa 250 sort dans le CSV');
  assert.ok(csv.includes((-ref).toString().replace('.', ',')),
    `le montant exact des intérêts (${ref} €) sort dans le CSV`);
  const ligneResultat = csv.split('\r\n').find(l => l.startsWith('Résultat foncier'));
  assert.ok(ligneResultat, 'la ligne résultat existe');
  assert.equal(ligneResultat, `Résultat foncier;;;${(1800 - 300 - ref).toString().replace('.', ',')}`,
    'le résultat exporté tient compte des intérêts d emprunt');
});

test('l export détail emporte les intérêts par bien, avec leur source', async () => {
  const { ctx } = await declaration({ bien: { date_premiere_echeance: '2025-01-05' } });
  const fichiers = bancExport(ctx);
  ctx.mfExportDeclaration('propre', 2026, 'detail');
  assert.equal(fichiers.length, 1);
  const csv = fichiers[0].texte;
  assert.match(csv, /Intérêts d'emprunt \(L\.250\)/);
  assert.match(csv, /T2 Lyon/, 'la ligne intérêts est rattachée à son bien');
  assert.match(csv, /Exercice 2026 — prêt réel/, 'la source est dite dans le justificatif');
});

test('l export détail sans intérêts reste celui d avant', async () => {
  const { ctx } = await declaration({}, null);
  const fichiers = bancExport(ctx);
  ctx.mfExportDeclaration('propre', 2026, 'detail');
  assert.equal(fichiers.length, 1);
  assert.doesNotMatch(fichiers[0].texte, /Intérêts d'emprunt/);
});

// ─── La lecture des crédits : une fois, en lecture seule ───────────────────

test('mfPretChargerCredits ne lit que les colonnes utiles, retenue uniquement, une seule fois', async () => {
  const ctx = app({});
  const appels = dbEnregistreur(ctx, table => ({ data: table === 'simulations_credit' ? [SIM] : [] }));
  const p1 = lire(ctx, 'mfPretChargerCredits()');
  const p2 = lire(ctx, 'mfPretChargerCredits()');
  assert.equal(p1, p2, 'deux appuis ne relancent pas deux lectures');
  await p1;
  const lectures = appels.filter(a => !ecritures(appels).includes(a));
  assert.equal(lectures.length, 1, 'une seule lecture en base');
  const sel = lectures[0].ops.find(o => o[0] === 'select')[1];
  assert.match(sel, /bien_id/);
  assert.doesNotMatch(sel, /\*/, 'pas de select * : les colonnes nommées, rien d autre');
  assert.deepEqual(lectures[0].ops.find(o => o[0] === 'eq'), ['eq', 'retenue', true],
    'seules les simulations retenues alimentent la déclaration');
});

test('premier rendu sans les crédits puis re-rendu : rien ne casse', async () => {
  const ctx = app({ bien: { date_premiere_echeance: '2025-01-05' } });
  dbEnregistreur(ctx, table => ({ data: table === 'simulations_credit' ? [SIM] : [] }));
  const froid = ctx.mfSectionDeclaration(2026);   // kick la lecture, cache vide
  assert.ok(froid.includes('Résultat foncier'), 'la section se rend quand même');
  await lire(ctx, 'mfPretChargerCredits()');
  const chaud = ctx.mfSectionDeclaration(2026);
  assert.match(chaud, /L\.250 — Intérêts d(?:'|&#39;)emprunt/, 'après chargement, la ligne apparaît');
});
