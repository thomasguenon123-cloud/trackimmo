/* LA RÉVISION DU LOYER DANS LA FICHE DU LOCATAIRE (THO-12, v=124).
   Ce que le bail dit : la clause, son indice, sa date. Ces gardes empêchent : un indice
   impossible, une clause présumée, une colonne à moitié remplie que la base refuserait,
   un historique effacé par l'enregistrement, un envoi avant que les colonnes existent.
   Validées PAR MUTATION le 25/12/2026. À l'écran : banc/revision.mjs. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter, lire } = require('./charger-app.js');

const CSS = f => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const json = x => JSON.parse(JSON.stringify(x));
const app = charger({ maintenant: new Date('2026-12-25T12:00:00') });
const VIDE = { clause_revision: null, irl_trimestre: null, irl_annee: null, revision_jour: null };
const SAISIE = { type: 'Vide', clause: true, indice: '2025-T2', jour: '', mois: '', entree: '2025-07-20' };
const saisie = (plus = {}) => json(app.sfRevisionSaisie({ ...SAISIE, ...plus }));

test('la liste ne propose que les indices que la règle accepte, le plus récent d’abord', () => {
  assert.deepEqual(json(app.sfRevisionTrimestres('2025-07-20')), ['2025-T2', '2025-T1', '2024-T4', '2024-T3', '2024-T2', '2024-T1']);
  // Le trimestre qui finit le jour même de l'entrée n'était pas paru.
  assert.equal(json(app.sfRevisionTrimestres('2025-06-30'))[0], '2025-T1');
  assert.equal(json(app.sfRevisionTrimestres('2026-01-02'))[0], '2025-T4');
  for (const non of ['', null, '0202-07-20', '2025-02-30']) assert.deepEqual(json(app.sfRevisionTrimestres(non)), []);
  assert.equal(app.sfTrimestreLong('2025-T1'), '1er trimestre 2025');
  assert.equal(app.sfTrimestreLong('2025-T2'), '2e trimestre 2025');
});

test('une clause, son indice et sa date deviennent leurs quatre colonnes', () => {
  assert.deepEqual(saisie(), { valeurs: { clause_revision: true, irl_trimestre: 2, irl_annee: 2025, revision_jour: null } });
  assert.equal(saisie({ jour: '1', mois: '1' }).valeurs.revision_jour, '01-01');
  assert.equal(saisie({ jour: '29', mois: '2' }).valeurs.revision_jour, '02-29');
  assert.equal(saisie({ jour: '20', mois: '7' }).valeurs.revision_jour, null, 'l’anniversaire ne s’écrit pas');
  assert.deepEqual(saisie({ indice: '' }).valeurs, { ...VIDE, clause_revision: true }, 'on peut répondre à la clause seule');
});

test('sans réponse, rien n’est présumé ; sans clause, ni indice ni date', () => {
  assert.deepEqual(saisie({ clause: null, jour: '1', mois: '1' }), { valeurs: VIDE });
  assert.deepEqual(saisie({ clause: false, jour: '1', mois: '1' }), { valeurs: { ...VIDE, clause_revision: false } });
  for (const type of ['Bail mobilité', 'Saisonnier']) assert.deepEqual(saisie({ type }), { valeurs: VIDE }, type);
  assert.equal(saisie({ type: 'Meublé' }).valeurs.clause_revision, true);
  assert.equal(saisie({ type: '' }).valeurs.clause_revision, true, 'type pas encore dit : la réponse se garde');
});

test('une saisie incohérente est refusée, sur son champ', () => {
  const champ = plus => { const r = saisie(plus); assert.equal('valeurs' in r, false); assert.ok(r.erreur.message.length > 20); return r.erreur.champ; };
  assert.equal(champ({ entree: '2028-01-10' }), 'loc-irl');
  assert.equal(champ({ indice: '2025-T3' }), 'loc-irl');
  assert.equal(champ({ indice: 'n’importe quoi' }), 'loc-irl');
  assert.equal(champ({ jour: '1' }), 'loc-rev-mois');
  assert.equal(champ({ mois: '1' }), 'loc-rev-jour');
  assert.equal(champ({ jour: '31', mois: '4' }), 'loc-rev-jour');
});

test('la fiche montre ce que le bail dit, et rien tant que les colonnes n’existent pas', () => {
  const l = { clause_revision: true, date_entree: '2025-07-20', irl_trimestre: 1, irl_annee: 2025, revision_jour: '01-15' };
  injecter(app, { allBiens: [{ id: 'b' }] });
  assert.equal(app.locRevisionHtml(l), '');
  injecter(app, { allBiens: [{ id: 'b', dpe_classe: null }] });
  const h = app.locRevisionHtml(l);
  assert.match(h, /data-v="oui" aria-pressed="true"/);
  assert.match(h, /data-v="non" aria-pressed="false"/);
  assert.match(h, /<option value="2025-T1" selected>1er trimestre 2025</);
  assert.match(h, /<option value="15" selected>15</);
  assert.match(h, /<option value="1" selected>Janvier</);
  const vierge = app.locRevisionHtml(null);
  assert.doesNotMatch(vierge, /aria-pressed="true"| selected>/, 'aucune réponse présumée');
  assert.match(vierge, /Indiquez d’abord la date d’entrée/);
  // Un indice gardé qui ne va plus avec la date reste visible : c'est l'enregistrement qui le refuse.
  assert.match(app.locRevisionOptions('2028-01-10', '2025-T1'), /value="2025-T1" selected/);
});

// L'enregistrement réel, sur un faux formulaire et une fausse base.
async function enregistrer(champs, { colonnes = true, avant = null } = {}) {
  const ctx = charger({ maintenant: new Date('2026-12-25T12:00:00') });
  const v = { 'loc-nom': 'Martin', 'loc-type-bail': 'Vide', 'loc-date-entree': '2025-07-20', 'loc-loyer': '606,91', 'loc-bien': 'b', 'loc-irl': '2025-T2', 'loc-rev-jour': '', 'loc-rev-mois': '', ...champs };
  const els = {};
  const el = id => (els[id] ??= { ...ctx.document.createElement('div'), id, value: v[id] ?? '' });
  ctx.document.getElementById = id => (id === 'loc-revision' && !colonnes ? null : el(id));
  ctx.document.querySelector = q => q.includes('loc-statut') ? { value: 'Actif' } : q.includes('#loc-clause') ? { dataset: { v: 'oui' } } : null;
  const envois = [], generes = [];
  const faire = valeur => ({ eq() { return this; }, select() { return this; }, single: async () => ({ data: { ...valeur, id: 'l' }, error: null }) });
  lire(ctx, 'db').from = () => ({ select: () => ({ eq() { return this; }, then: ok => ok({ data: [], error: null }) }), update: x => { envois.push(x); return faire(x); }, insert: x => { envois.push(x); return faire(x); } });
  injecter(ctx, { allBiens: [{ id: 'b', dpe_classe: null }], allLocataires: avant ? [avant] : [], editingLocataireId: avant?.id || null, currentUser: { id: 'u' }, locataireDocsPending: [] });
  for (const f of ['loadLocataires', 'loadMfFinancialData', 'navigate', 'closeAdmModal', 'showNotif']) ctx[f] = () => {};
  ctx.sfDemanderLoyersPasses = async () => 'En attente';
  ctx.sfAccorderLoyers = async (biens, { loc }) => { generes.push(loc); return { nb: 0, ajoutes: [] }; };
  await ctx.saveLocataire().catch(e => { if (!envois.length) throw e; });
  return { envois: json(envois), generes: json(generes) };
}

test('l’enregistrement envoie les quatre colonnes, jamais l’historique', async () => {
  const revisions = [{ date_revision: '2026-07-20', premier_mois: '2026-08', loyer_avant: 600 }];
  const { envois, generes } = await enregistrer({}, { avant: { id: 'l', nom: 'Martin', statut: 'Actif', bien_id: 'b', date_entree: '2025-07-20', revisions } });
  assert.equal(envois.length, 1);
  assert.equal(envois[0].clause_revision, true);
  assert.deepEqual([envois[0].irl_trimestre, envois[0].irl_annee, envois[0].revision_jour], [2, 2025, null]);
  assert.equal('revisions' in envois[0], false);
  // Sans l'historique, un mois d'avant la révision se créerait au loyer d'après.
  assert.deepEqual(generes[0].revisions, revisions);
  assert.equal(app.sfLoyerBail(generes[0], 3, 2026), 600);
});

test('une erreur, ou une colonne inconnue, n’envoie rien de faux', async () => {
  assert.equal((await enregistrer({ 'loc-rev-jour': '1' })).envois.length, 0);
  assert.equal((await enregistrer({ 'loc-date-entree': '0202-07-20', 'loc-irl': '' })).envois.length, 0);
  const { envois } = await enregistrer({}, { colonnes: false });
  assert.equal(envois.length, 1, 'témoin');
  assert.equal(Object.keys(envois[0]).some(k => k in VIDE || k === 'revisions'), false);
});

test('une liste ouverte passe devant la fenêtre qui la contient', () => {
  const jeton = n => Number(CSS('tokens.css').match(new RegExp(`--sf-z-${n}:\\s*(\\d+)`))[1]);
  const m = CSS('components.css').match(/\.sf-pick__panel\{[^}]*z-index:calc\(var\(--sf-z-(\w+)\) ([+-]) (\d+)\)/);
  assert.ok(m, 'témoin : le plan du panneau');
  const plan = jeton(m[1]) + Number(m[2] + m[3]);
  const fenetres = [...CSS('styles.css').matchAll(/\.(?:adm|sci)-modal-overlay\{[^}]*z-index:(\d+)/g)].map(x => Number(x[1]));
  assert.equal(fenetres.length, 2, 'témoin : les fenêtres du locataire et d’une SCI');
  for (const z of fenetres) assert.ok(plan > z, `liste au plan ${plan}, fenêtre au plan ${z}`);
  assert.ok(plan < jeton('confirm'), 'une confirmation reste devant');
});
