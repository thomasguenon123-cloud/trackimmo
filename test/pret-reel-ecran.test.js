/* THO-5 · TRANCHE B — L'ÉCRAN « PRÊT RÉEL » DE L'ONGLET FINANCES.

   Ce que ces tests garantissent :
     · le bloc « Prêt réel » ne s'affiche QUE s'il existe des simulations : il
       est la simulation retenue, pas une seconde source du crédit ;
     · les chiffres affichés sont ceux du moteur validé en tranche A (test/
       pret-reel.test.js) : mensualité hors assurance, échéances, restant dû ;
     · l'assurance n'amortit pas : elle se lit sur la mensualité PRÉLEVÉE,
       jamais dans le tableau ;
     · sans date de première échéance, un « — » s'affiche là où une date
       manquerait — une donnée absente n'est jamais un chiffre ni un zéro ;
     · la date s'enregistre dans LE bien de l'utilisateur, par un patch d'une
       colonne, et le cache local suit ; une valeur illisible retire la date ;
     · tant que la migration SQL n'est pas jouée, le champ est désactivé, le
       bloc l'explique, et RIEN ne part en base (aucune écriture sur une
       colonne absente) ;
     · le nom d'une simulation est échappé : un <img> dans son nom ne passe pas.

   Rendu testé : la FICHE ENTIÈRE (renderBienDetail), onglet Finances — le bloc
   vit dans une page réelle, pas dans une maquette.

   Validé par mutation le 11/12/2026 : la condition sims.length retirée du
   rendu (rouge : le bloc apparaissait sans simulation), le garde colonneOk de
   sfPretSetEcheance retiré (rouge : une écriture partait malgré tout). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter, lire } = require('./charger-app');

const PREFS = { notaire_pct: 7, duree_credit_ans: 20, assurance_mois: 33, seuil_rentabilite: 5 };
const BIEN = {
  id: 'b1', titre: 'T2 Lyon', ville: 'Lyon', statut: 'Acheté', is_test: false,
  prix_affiche: 160000, frais_notaire: 11200, travaux: 3800,
  loyer_en_etat: 700, mensualite_credit: 900, duree_credit_ans: 25,
};

function app(extra = {}) {
  const ctx = charger({ maintenant: new Date(2026, 11, 11, 12) });
  injecter(ctx, {
    currentUser: { id: 'u1' }, currentProfile: { role: 'user' }, userPrefs: { ...PREFS },
    allBiens: [], allSCI: [], allLocataires: [], allLoyers: [], allCharges: [], ...extra,
  });
  ctx.showNotif = () => {};   // la notification touche le DOM : doublée comme
                              // dans simulateur.test.js
  return ctx;
}

// Client Supabase qui enregistre les appels (même procédé que comparateur-fiscal.test.js).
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
/* Les objets créés DANS le contexte VM portent le prototype d'un autre royaume
   JS : deepStrictEqual les refuse à prototypes égaux. On repasse par JSON pour
   comparer la STRUCTURE du patch, qui est tout ce qui nous intéresse. */
const forme = x => JSON.parse(JSON.stringify(x));

const SIM = { id: 's1', bien_id: 'b1', retenue: true, nom_simulation: 'Offre Crédit Mutuel',
              montant_emprunte: 170000, taux_interet: 3.45, duree_ans: 25, assurance_mensuelle: 30 };

// Rend la fiche, onglet Finances, et rend l'extrait de l'onglet.
async function fiche(extra = {}, sim = SIM, bien = {}) {
  const ctx = app({ allBiens: [{ ...BIEN, ...bien }], currentBienId: 'b1',
                    currentPage: 'bien-detail', bienDetailTab: 'finances', ...extra });
  const sims = sim ? [sim] : [];
  dbEnregistreur(ctx, table => ({ data: table === 'simulations_credit' ? sims : [] }));
  const el = { innerHTML: '' };
  await ctx.renderBienDetail(el);
  const html = el.innerHTML;
  const finances = html.slice(html.indexOf('data-pane="finances"'), html.indexOf('data-pane="visites"'));
  assert.ok(finances.length > 0, 'onglet Finances introuvable');
  return { ctx, finances };
}

// ─── Le bloc rendu ──────────────────────────────────────────────────────────

test('le bloc « Prêt réel » affiche la simulation retenue, son tableau et sa date', async () => {
  const { ctx, finances } = await fiche({}, SIM, { date_premiere_echeance: '2025-01-05' });
  assert.match(finances, /<p class="sff-block__t">Prêt réel<\/p>/);
  assert.match(finances, /simulation retenue « Offre Crédit Mutuel »/);
  // La mensualité du moteur (hors assurance) et la mensualité prélèvée, à part.
  const horsAss = ctx.sfEur(ctx.sfPretAmortissement({ montant: 170000, taux: 3.45, duree: 25 }).mensualiteHorsAssurance);
  assert.match(finances, new RegExp(horsAss.replaceAll('.', '\\.')));
  assert.match(finances, /prélevée : .* assurance comprise/, 'la mensualité prélèvée se distingue de celle du tableau');
  // La date saisie se retrouve dans le champ et situe le prêt.
  assert.match(finances, /id="sf-pret-echeance"[\s\S]*?value="2025-01-05"/);
  assert.match(finances, /Fin du prêt</, 'l\'échéance de fin est affichée');
  assert.doesNotMatch(finances, /Fin du prêt<\/div>\s*<div class="sff-kpi__v">—</, 'la date de fin n\'est pas un tiret quand elle est connue');
  assert.match(finances, /300 échéances/, '25 ans = 300 échéances');
  // Le tableau : 300 lignes + l'en-tête, repliées dans un <details>.
  assert.match(finances, /<details class="sff-block sfp-details">/);
  assert.match(finances, /Tableau d'amortissement — 300 échéances</);
  const tableau = finances.slice(finances.indexOf('<tbody>'), finances.indexOf('</tbody>'));
  assert.equal((tableau.match(/<tr>/g) || []).length, 300, 'une ligne par échéance, pas une de plus');
  assert.match(finances, /<th scope="col">Restant dû<\/th>/, 'le capital restant dû a sa colonne');
  // L'assurance ne figure nulle part dans le tableau.
  assert.doesNotMatch(tableau, /assurance/i);
  // L'année fiscale : le prêt a commencé en 2025, les intérêts de 2026 s'affichent.
  assert.match(finances, /Intérêts en 2026</);
  assert.match(finances, /déclarables en frais réels \(2072\)/);
  assert.doesNotMatch(finances, /Migration SQL non jouée/, 'la migration est jouée : pas d’avertissement');
  assert.match(finances, /Hors assurance emprunteuse : elle se prélève, elle n'amortit pas/);
});

test('sans date de première échéance : des tirets, jamais un zéro ni une date inventée', async () => {
  const { finances } = await fiche({}, SIM, {});
  assert.match(finances, /id="sf-pret-echeance"[\s\S]*?value=""/);
  assert.match(finances, /Fin du prêt<\/div>\s*<div class="sff-kpi__v">—</);
  assert.match(finances, /choisissez la date de première échéance/);
  const tableau = finances.slice(finances.indexOf('<tbody>'), finances.indexOf('</tbody>'));
  assert.equal((tableau.match(/<td>—<\/td>/g) || []).length, 300, 'chaque échéance est sans date');
});

test('des simulations sans retenue : un bloc qui explique, pas un calcul faux', async () => {
  const { finances } = await fiche({}, { ...SIM, retenue: false });
  assert.match(finances, /Aucune simulation retenue/);
  assert.match(finances, /elle devient le prêt réel du bien/);
  assert.doesNotMatch(finances, /sfp-t/, 'pas de tableau sans simulation retenue');
  assert.doesNotMatch(finances, /id="sf-pret-echeance"/, 'pas de date à saisir sans prêt réel');
});

test('aucune simulation : pas de bloc « Prêt réel » du tout', async () => {
  const { finances } = await fiche({}, null);
  assert.doesNotMatch(finances, /Prêt réel/, 'deux états vides empilés ne feraient que du bruit');
});

test('le nom d une simulation est échappé', async () => {
  const { finances } = await fiche({}, { ...SIM, nom_simulation: '<img src=x onerror=alert(1)>' });
  assert.match(finances, /« &lt;img src=x onerror=alert\(1\)&gt; »/);
  assert.doesNotMatch(finances, /<img src=x/);
});

test('la simulation retenue est incomplète : le bloc le dit, sans chiffrer', async () => {
  const { finances } = await fiche({}, { ...SIM, taux_interet: null });
  assert.match(finances, /La simulation retenue est incomplète/);
  assert.doesNotMatch(finances, /sff-kpi/, 'pas de KPI sur des données incomplètes');
});

// ─── La migration non jouée : on dégrade, on n'écrit pas ───────────────────

test('migration non jouée : champ désactivé, avertissement, écran quand même', async () => {
  const ctx = app({ allBiens: [{ ...BIEN, date_premiere_echeance: '2025-01-05' }], currentBienId: 'b1',
                    currentPage: 'bien-detail', bienDetailTab: 'finances' });
  dbEnregistreur(ctx, table => table === 'biens'
    ? { data: null, error: { message: 'column biens.date_premiere_echeance does not exist' } }
    : { data: [SIM] });
  const el = { innerHTML: '' };
  await ctx.renderBienDetail(el);
  const html = el.innerHTML;
  const finances = html.slice(html.indexOf('data-pane="finances"'), html.indexOf('data-pane="visites"'));
  assert.match(finances, /id="sf-pret-echeance"[\s\S]*?disabled/, 'le champ de date est désactivé');
  assert.doesNotMatch(finances, /onchange="sfPretSetEcheance/, 'aucun déclencheur d écriture');
  assert.match(finances, /Migration SQL non jouée \(MIGRATION-PRET-REEL\.sql\)/);
  assert.match(finances, /Le reste du prêt réel fonctionne déjà/, 'on dégrade, on ne cache pas le bloc');
});

// ─── Ce qui part en base ────────────────────────────────────────────────────

test('sfPretSetEcheance écrit la date sur LE bien de l utilisateur, et le cache suit', async () => {
  const ctx = app({ allBiens: [{ ...BIEN }], currentBienId: 'b1', currentPage: 'bien-detail' });
  const appels = dbEnregistreur(ctx);
  await ctx.sfPretSetEcheance('b1', '2027-03-10');
  const maj = ecritures(appels);
  assert.equal(maj.length, 1, 'une seule écriture');
  // L'appel commence par la vérification de colonne (select) : l'update est
  // repéré par son op, pas par sa place.
  const upd = maj[0].ops.find(o => o[0] === 'update');
  assert.deepEqual(forme(upd[1]), { date_premiere_echeance: '2027-03-10' }, 'un patch d une colonne, rien d autre');
  assert.deepEqual(maj[0].ops.filter(o => o[0] === 'eq'), [['eq', 'id', 'b1'], ['eq', 'user_id', 'u1']],
    'borne au bien ET à l utilisateur');
  assert.equal(lire(ctx, 'allBiens')[0].date_premiere_echeance, '2027-03-10', 'le cache local suit la base');
});

test('une valeur illisible retire la date (null), jamais une chaîne parasite', async () => {
  const ctx = app({ allBiens: [{ ...BIEN, date_premiere_echeance: '2025-01-05' }], currentBienId: 'b1' });
  const appels = dbEnregistreur(ctx);
  const patch = (maj) => maj[0].ops.find(o => o[0] === 'update')[1];
  await ctx.sfPretSetEcheance('b1', 'pas-une-date');
  assert.deepEqual(forme(patch(ecritures(appels))), { date_premiere_echeance: null });
  await ctx.sfPretSetEcheance('b1', '');
  assert.deepEqual(forme(patch(ecritures(appels))), { date_premiere_echeance: null }, 'vider le champ retire la date');
});

test('sans colonne (migration non jouée) : rien ne part en base', async () => {
  const ctx = app({ allBiens: [{ ...BIEN }] });
  const appels = dbEnregistreur(ctx, table => table === 'biens'
    ? { data: null, error: { message: 'column does not exist' } } : { data: [] });
  await ctx.sfPretSetEcheance('b1', '2027-03-10');
  assert.equal(ecritures(appels).length, 0, 'aucune écriture sur une colonne absente');
  assert.equal(lire(ctx, 'allBiens')[0].date_premiere_echeance, undefined, 'le cache local ne ment pas non plus');
});
