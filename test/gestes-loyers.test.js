/* LES GESTES SUR LES LOYERS (THO-199, v=144).
   Qui doit quoi : ni un candidat, ni un mois jamais suivi. L'année s'inscrit seule. Pointer est un geste, l'annuler
   rend ce qui était là. Un bail à 700 € et 150 € de charges, dû le 5. Validé par mutation. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter, lire } = require('./charger-app.js');

const BIEN = { id: 'b', titre: 'T2 Lyon', ville: 'Lyon', statut: 'Acheté', mode_detention: 'propre', mensualite_credit: 500 };
const LOC = { id: 'l', nom: 'Durand', prenom: 'Camille', bien_id: 'b', statut: 'Actif', date_entree: '2024-01-01', date_sortie: null,
  loyer_bail_hc: 700, charges_bail: 150, jour_paiement: 5 };
const RIEN = { statut: 'En attente', montant_encaisse: null, charges_encaissees: null, date_encaissement: null };
const ligne = (mois, annee = 2026, plus = {}) => ({ id: `${annee}-${mois}`, bien_id: 'b', locataire_id: 'l', mois, annee, loyer_du: 700, charges_dues: 150,
  statut: 'Payé', montant_encaisse: 700, charges_encaissees: 150, date_encaissement: null, ...plus });
const an = (annee, plus) => Array.from({ length: 12 }, (_, i) => ligne(i + 1, annee, plus));

function app(lignes, { jour = '2026-12-27', loc = {}, bien = {}, ...plus } = {}) {
  const ctx = charger({ maintenant: new Date(`${jour}T12:00:00`) });
  injecter(ctx, { allBiens: [{ ...BIEN, ...bien }], allLocataires: loc ? [{ ...LOC, ...loc }] : [], allLoyers: lignes, allCharges: [], allSCI: [], allBilans: [], allEcheances: [],
    sfEcheancesLues: true, currentUser: { id: 'u' }, userPrefs: {}, mfExercice: 2026, ...plus });
  return ctx;
}
const dus = ctx => Array.from(ctx.sfLoyersDus(), x => `${x.mois}/${x.annee}`);
const net = s => String(s).replace(/<[^>]+>/g, ' ').replace(/[\u00A0\u202F]/g, ' ').replace(/\s+/g, ' ').trim();

test('pointer un seul mois d’une année jamais suivie ne réclame pas les autres', () => {
  assert.deepEqual(dus(app(an(2026))), [], 'témoin : 2025 n’a jamais été suivie');
  assert.deepEqual(dus(app([ligne(3, 2025), ...an(2026)])), []);
  // Un trou de l'année en cours se dit toujours, et une année qui s'est arrêtée net aussi.
  assert.deepEqual(dus(app(an(2026).filter(l => l.mois !== 6))), ['6/2026']);
  assert.deepEqual(dus(app(an(2026).filter(l => l.mois < 11), { jour: '2027-01-03' })), ['11/2026', '12/2026']);
  // Commencer à suivre en juin ne fait pas réclamer janvier.
  assert.deepEqual(dus(app(an(2026).filter(l => l.mois >= 6))), []);
});

test('une ligne d’un autre logement ne dit rien de celui-ci', () => {
  const ailleurs = an(2026).slice(0, 10).map(l => ({ ...l, bien_id: 'autre' }));
  assert.deepEqual(dus(app(ailleurs)), ['12/2026'], 'le mois en cours seulement');
});

test('un candidat ne doit rien, même avec une date d’entrée passée', () => {
  const loc = { date_entree: '2026-12-01' };
  assert.deepEqual(dus(app([], { loc })), ['12/2026'], 'témoin : actif, il doit décembre');
  assert.deepEqual(dus(app([], { loc: { ...loc, statut: 'Candidat' } })), []);
  assert.deepEqual(dus(app([ligne(12, 2026, RIEN)], { loc: { ...loc, statut: 'Candidat' } })), [], 'même si une ligne est restée');
  // Le prochain, déjà candidat, ne prend pas la place de celui qui habite là.
  const ctx = app(an(2026));
  injecter(ctx, { allLocataires: [{ ...LOC, ...loc, id: 'c', statut: 'Candidat' }, LOC] });
  assert.equal(ctx.mfLocataireForBienMonth('b', 12, 2026).id, 'l');
});

test('parti sans date de sortie : plus aucun mois sans ligne ne lui est réclamé', () => {
  const lignes = an(2026).filter(l => l.mois < 11);
  assert.deepEqual(dus(app(lignes)), ['11/2026', '12/2026'], 'témoin');
  assert.deepEqual(dus(app(lignes, { loc: { statut: 'Sorti' } })), []);
  assert.deepEqual(dus(app(lignes, { loc: { statut: 'Sorti', date_sortie: '2026-11-30' } })), ['11/2026'], 'avec sa date, son dernier mois reste dû');
});

test('le turnover compte les baux, pas les lignes de loyer', () => {
  const carte = (lignes, opt) => {
    const ctx = app(lignes, { jour: '2026-03-20', ...opt }), el = { innerHTML: '' };
    ctx.renderAccueil(el);
    return /(\d+) mois loués sur (\d+)/.exec(net(el.innerHTML))?.slice(1).join('/');
  };
  assert.equal(carte(an(2026)), '12/12', 'loué depuis 2024, suivi depuis janvier');
  assert.equal(carte([], { loc: { date_entree: '2026-01-10' } }), '3/12');
  assert.equal(carte([], { loc: null }), '0/12');
  // Un locataire supprimé laisse ses loyers, sans nom : reçus, ils disent que le bien était loué.
  assert.equal(carte([ligne(1), ligne(2, 2026, RIEN)], { loc: { statut: 'Sorti', date_sortie: '2025-06-30' } }), '4/12', 'avril à juin 2025, et janvier reçu après la sortie');
  assert.equal(carte([ligne(1, 2026, { locataire_id: null }), ligne(2, 2026, { locataire_id: null, ...RIEN })], { loc: null }), '1/12');
});

test('un mois jamais suivi n’est pas peint en rouge dans la grille', () => {
  const ctx = app(an(2026)), bien = lire(ctx, 'allBiens')[0], rouge = /mfx-cell--ko/;
  assert.doesNotMatch(ctx.mfSuiviCelluleLoyer(bien, 6, 2025), rouge);
  const trou = app(an(2026).filter(l => l.mois !== 6));
  assert.match(trou.mfSuiviCelluleLoyer(bien, 6, 2026), rouge, 'témoin : celui-là est réclamé');
});

// ─── L'année s'inscrit toute seule ─────────────────────────────────────────

// Une table de loyers qui garde ce qu'on écrit, et se tient à une ligne par bien et par mois. `panne` : elle refuse.
function base(ctx, lignes = [], { panne = {}, pause } = {}) {
  const t = lignes.map(l => ({ user_id: 'u', ...l })), ecrits = [], notifs = [];
  lire(ctx, 'db').from = table => {
    const e = { op: 'select', filtres: [], opt: {} };
    const jouer = async () => {
      if (pause) await pause();
      if (table !== 'loyers_mensuels') return { data: [], error: null };
      if (e.op !== 'select') ecrits.push([e.op, JSON.parse(JSON.stringify(e.v ?? null))]);
      if (panne[e.op]) return { data: null, error: { message: 'panne' } };
      const vises = t.filter(r => e.filtres.every(([k, v]) => [].concat(v).includes(r[k]))), rend = l => ({ data: e.un ? l[0] || null : l.map(x => ({ ...x })), error: null });
      if (e.op === 'select') return rend(vises);
      if (e.op === 'update') { vises.forEach(r => Object.assign(r, e.v)); return rend(vises); }
      if (e.op === 'delete') { vises.forEach(r => t.splice(t.indexOf(r), 1)); return rend(vises); }
      const poses = [];
      for (const v of [].concat(e.v)) {
        const la = t.find(r => r.bien_id === v.bien_id && r.mois === v.mois && r.annee === v.annee);
        if (la) { if (!e.opt.ignoreDuplicates) { Object.assign(la, v); poses.push(la); } continue; }
        t.push({ id: `n-${v.annee}-${v.mois}`, ...v }); poses.push(t[t.length - 1]);
      }
      return rend(poses);
    };
    const q = new Proxy(function () {}, { get: (_, p) => {
      if (p === 'then') return (ok, ko) => jouer().then(ok, ko);
      return (...a) => {
        if (['update', 'upsert', 'insert', 'delete'].includes(p)) Object.assign(e, { op: p, v: a[0], opt: a[1] || {} });
        else if (p === 'eq' || p === 'in') e.filtres.push(a); else if (p === 'maybeSingle' || p === 'single') e.un = true;
        return q;
      };
    } });
    return q;
  };
  ctx.showNotif = (m, rouge) => notifs.push([m, !!rouge]);
  injecter(ctx, { sfLoyersLus: true, sfBiensCharges: true });
  return { t, ecrits, notifs };
}
const aInscrire = ctx => Array.from(ctx.sfLoyersAInscrire(), r => `${r.mois}/${r.annee}`);
const DOUZE = a => Array.from({ length: 12 }, (_, i) => `${i + 1}/${a}`);

test('en janvier, les loyers de l’année s’inscrivent seuls, une seule fois', async () => {
  const ctx = app(an(2026), { jour: '2027-01-03' }), b = base(ctx, an(2026));
  // Deux pages s'ouvrent ensemble : une seule écriture.
  assert.deepEqual(await Promise.all([ctx.sfInscrireLoyers(), ctx.sfInscrireLoyers()]), [12, 12]);
  const nees = b.t.filter(l => l.annee === 2027);
  assert.deepEqual(nees.map(l => [l.mois, l.locataire_id, l.loyer_du, l.charges_dues, l.statut, l.montant_encaisse])[0], [1, 'l', 700, 150, 'En attente', null]);
  assert.equal(nees.length, 12);
  assert.equal(b.ecrits.length, 1);
  assert.equal(lire(ctx, 'allLoyers').length, 24, 'elles sont en mémoire');
  assert.equal(await ctx.sfInscrireLoyers(), 0);
  assert.equal(b.ecrits.length, 1, 'rien à refaire');
  assert.deepEqual(b.notifs, [], 'personne n’a rien demandé');
});

test('ce qui s’inscrit : ni une année jamais suivie, ni un mois isolé, ni un bail sans suivi', () => {
  const j = (lignes, opt) => aInscrire(app(lignes, { jour: '2027-01-03', ...opt }));
  assert.deepEqual(j(an(2026)), DOUZE(2027), 'témoin');
  assert.deepEqual(j([ligne(3, 2024), ...an(2026)]), DOUZE(2027), 'un mois isolé de 2024 n’en appelle aucun autre');
  assert.deepEqual(j(an(2025)), [...DOUZE(2026), ...DOUZE(2027)], 'une année entière sans ouvrir Stonefolio');
  assert.deepEqual(j([]), [], 'jamais suivi');
  assert.deepEqual(j([], { loc: { date_entree: '2027-02-15' } }), DOUZE(2027).slice(1), 'enregistré avant son début');
  assert.deepEqual(j([ligne(2, 2027)], { loc: { date_entree: '2027-01-01' }, jour: '2027-02-08' }), DOUZE(2027).filter(m => m !== '2/2027'), 'février pointé d’avance n’efface pas janvier');
  // Venu d'un autre logement : ses loyers de là-bas sont d'avant cette entrée, la date est bien celle d'ici (THO-200, v=147).
  assert.deepEqual(j(an(2026).map(l => ({ ...l, bien_id: 'autre' })), { loc: { date_entree: '2027-02-15' } }), DOUZE(2027).slice(1), 'un déménagement enregistré d’avance');
  assert.deepEqual(j(an(2026).map(l => ({ ...l, bien_id: 'autre' }))), [], 'sa fiche pas encore relue : la date est celle de l’autre logement');
  assert.deepEqual(j(an(2027).map(l => ({ ...l, bien_id: 'autre' })), { loc: { date_entree: '2027-01-01' } }), [], 'même entrée cette année');
  assert.deepEqual(j(an(2026), { loc: { statut: 'Sorti', date_sortie: '2027-03-31' } }), DOUZE(2027).slice(0, 3), 'marqué « Sorti » d’avance');
  assert.deepEqual(j(an(2026).slice(0, 11), { loc: { statut: 'Sorti', date_sortie: '2026-12-31' } }), [], 'parti l’an dernier : son histoire ne bouge pas');
  assert.deepEqual(j([], { loc: { statut: 'Sorti', date_entree: '2027-01-01', date_sortie: '2027-01-31' } }), [], 'un ancien locataire inscrit pour mémoire');
  assert.deepEqual(j(an(2026), { loc: { statut: 'Préavis', date_sortie: '2027-02-10' } }), ['1/2027', '2/2027'], 'jusqu’à son départ');
  assert.deepEqual(j(an(2026), { bien: { statut: 'Compromis signé' } }), []);
  assert.deepEqual(j(an(2026), { bien: { is_test: true } }), [], 'un bien de test ne compte pas');
  assert.deepEqual(j([ligne(3, 2027)], { bien: { date_achat: '2027-03-20' } }), DOUZE(2027).slice(3), 'rien d’avant l’achat');
});

test('rien ne s’inscrit sur une lecture en échec, et un refus reste discret', async () => {
  const ctx = app(an(2026), { jour: '2027-01-03' }), b = base(ctx, an(2026));
  ctx.sfPrendreFinances({ data: null, error: { message: 'panne' } }, { data: [], error: null });
  injecter(ctx, { allLoyers: an(2026) });
  assert.equal(await ctx.sfInscrireLoyers(), 0);
  assert.equal(b.ecrits.length, 0);
  ctx.sfPrendreFinances({ data: an(2026), error: null }, { data: [], error: null });
  assert.equal(await ctx.sfInscrireLoyers(), 12, 'témoin : relus, ils s’inscrivent');

  const non = app(an(2026), { jour: '2027-01-03' }), n = base(non, an(2026), { panne: { upsert: true } });
  non.console = { error() {}, warn() {} };
  const vrai = console.error; console.error = () => {};
  try { assert.equal(await non.sfInscrireLoyers(), 0); } finally { console.error = vrai; }
  assert.deepEqual(n.notifs, []);
  assert.deepEqual(dus(app(an(2026), { jour: '2027-02-10' })), ['1/2027', '2/2027'], 'et l’écran dit quand même ce qui est dû');
});

test('un autre appareil est passé avant : rien n’est réécrit, on relit', async () => {
  const faits = an(2027, { ...RIEN }); Object.assign(faits[0], { statut: 'Payé', montant_encaisse: 700, charges_encaissees: 150 });
  const ctx = app(an(2026), { jour: '2027-01-08' }), b = base(ctx, [...an(2026), ...faits]);
  await ctx.sfInscrireLoyers();
  assert.equal(b.t.length, 24);
  const janvier = lire(ctx, 'allLoyers').find(l => l.annee === 2027 && l.mois === 1);
  assert.deepEqual([janvier.statut, janvier.montant_encaisse], ['Payé', 700]);
});

test('une révision enregistrée d’avance : chaque mois naît à son loyer, et une révision ultérieure les rattrape', () => {
  const avance = { loyer_bail_hc: 720, revisions: [{ premier_mois: '2027-03', date_revision: '2027-03-01', loyer_avant: 700 }] };
  const ctx = app(an(2026), { jour: '2027-01-03', loc: avance });
  assert.deepEqual(Array.from(ctx.sfLoyersAInscrire(), r => r.loyer_du).slice(0, 4), [700, 700, 720, 720]);
  // Révisé après coup : les lignes nées en janvier à l'ancien loyer suivent.
  const sans = app(an(2026), { jour: '2027-01-03' }), lignes = Array.from(sans.sfLoyersAInscrire());
  const p = sans.sfRevisionReprise(lignes, LOC, { ...LOC, ...avance });
  assert.deepEqual(Array.from(p.aChanger, x => [x.ligne.mois, x.nouveau])[0], [3, 720]);
  assert.equal(p.aChanger.length, 10);
});

test('annuler en janvier un congé de l’an passé rend aussi les mois de l’an passé', async () => {
  const lignes = an(2026).filter(l => l.mois < 11), ctx = app(lignes, { jour: '2027-01-10', loc: { statut: 'Préavis', date_sortie: '2026-10-31' } }), b = base(ctx, lignes);
  ctx.sfConfirmer = async () => true; ctx.loadLocataires = async () => {};
  await ctx.sfCongeRevoquer('l');
  assert.deepEqual(b.t.filter(l => l.annee === 2026).length, 12);
  assert.deepEqual(b.t.filter(l => l.annee === 2027).length, 12);
});

// ─── Un geste, et son contraire ────────────────────────────────────────────

const PARTIEL = { statut: 'Partiel', montant_encaisse: 400, charges_encaissees: 0, date_encaissement: '2026-12-05' };
const etat = l => [l.statut, l.montant_encaisse, l.charges_encaissees, l.date_encaissement];
function pointage(lignes, opt, plus) {
  const ctx = app(lignes, opt), b = base(ctx, lignes, plus), questions = [];
  injecter(ctx, { allLoyers: b.t.map(l => ({ ...l })) });
  ctx.sfConfirmer = async q => { questions.push(q); return ctx.reponse; };
  return { ctx, ...b, questions, ligne: (mois = 12, annee = 2026) => b.t.find(l => l.mois === mois && l.annee === annee),
    memoire: (mois = 12, annee = 2026) => ctx.mfFindLoyer('b', mois, annee) };
}
const avecDec = plus => [...an(2026).slice(0, 11), ligne(12, 2026, plus)];

test('un mois sans ligne se pointe en un geste, et s’annule', async () => {
  const p = pointage(an(2026).slice(0, 11));
  await p.ctx.sfPointerLoyer('b', 12, 2026);
  assert.deepEqual(etat(p.ligne()), ['Payé', 700, 150, '2026-12-27']);
  assert.deepEqual(etat(p.memoire()), ['Payé', 700, 150, '2026-12-27']);
  await p.ctx.sfPointerLoyer('b', 12, 2026);
  assert.deepEqual(etat(p.ligne()), ['En attente', null, null, null]);
  assert.equal(p.questions.length, 0, 'il vient d’être pointé : rien à demander');
  assert.deepEqual(p.notifs.map(n => n[0]), ['Loyer pointé', 'Pointage annulé']);
});

test('cocher puis décocher un loyer payé en partie rend les 400 € et leur date', async () => {
  const p = pointage(avecDec(PARTIEL));
  await p.ctx.sfPointerLoyer('b', 12, 2026);
  assert.deepEqual(etat(p.ligne()), ['Payé', 700, 150, '2026-12-27'], 'témoin : le mois entier');
  await p.ctx.sfPointerLoyer('b', 12, 2026);
  assert.deepEqual(etat(p.ligne()), ['Partiel', 400, 0, '2026-12-05']);
  assert.equal(net(p.notifs[1][0]), 'Pointage annulé · 400 € déjà reçus, conservés');
  assert.equal(p.questions.length, 0);
});

test('un pointage d’un autre jour : il dit ce qui va s’effacer, et demande', async () => {
  const paye = { date_encaissement: '2026-12-06' }, p = pointage(avecDec(paye));
  const boite = { checked: false, disabled: false };
  p.ctx.reponse = false;
  await p.ctx.sfPointerLoyer('b', 12, 2026, boite);
  assert.deepEqual(etat(p.ligne()), ['Payé', 700, 150, '2026-12-06'], 'refuser ne change rien');
  assert.deepEqual([boite.checked, boite.disabled, p.ecrits.length], [true, false, 0], 'et la case se recoche');
  assert.match(net(p.questions[0].question + ' ' + p.questions[0].detail), /de décembre 2026 .* 850 € enregistrés comme reçus le 6 décembre 2026 seront effacés/);
  assert.equal(p.questions[0].danger, true);
  p.ctx.reponse = true;
  await p.ctx.sfPointerLoyer('b', 12, 2026);
  assert.deepEqual(etat(p.ligne()), ['En attente', null, null, null]);
  // Repointer le jour même : c'était une erreur, la vraie date revient.
  await p.ctx.sfPointerLoyer('b', 12, 2026);
  assert.deepEqual(etat(p.ligne()), ['Payé', 700, 150, '2026-12-06']);
  assert.equal(p.questions.length, 2);
});

test('repointer le lendemain porte la date du lendemain', async () => {
  const p = pointage(avecDec({ date_encaissement: '2026-12-06' }));
  p.ctx.reponse = true;
  await p.ctx.sfPointerLoyer('b', 12, 2026);
  p.ctx.sfAujourdhuiIso = () => '2026-12-28';
  await p.ctx.sfPointerLoyer('b', 12, 2026);
  assert.deepEqual(etat(p.ligne()), ['Payé', 700, 150, '2026-12-28']);
});

test('modifié entre-temps dans la fenêtre : la mémoire ne vaut plus, on demande', async () => {
  const p = pointage(avecDec(PARTIEL));
  await p.ctx.sfPointerLoyer('b', 12, 2026);
  Object.assign(p.memoire(), { date_encaissement: '2026-12-20' });
  p.ctx.reponse = false;
  await p.ctx.sfPointerLoyer('b', 12, 2026);
  assert.equal(p.questions.length, 1);
  assert.equal(p.ligne().statut, 'Payé');
});

test('un double appui ne pointe qu’une fois, et un refus de la base rend la case', async () => {
  const p = pointage(an(2026).slice(0, 11));
  await Promise.all([p.ctx.sfPointerLoyer('b', 12, 2026), p.ctx.sfPointerLoyer('b', 12, 2026)]);
  assert.equal(p.ligne().statut, 'Payé');
  assert.deepEqual(p.notifs, [['Loyer pointé', false]]);
  const r = pointage(avecDec(RIEN), {}, { panne: { update: true } }), boite = { checked: true, disabled: false };
  await r.ctx.sfPointerLoyer('b', 12, 2026, boite);
  assert.deepEqual([boite.checked, boite.disabled, r.notifs[0]], [false, false, ['Erreur : panne', true]]);
  assert.equal(r.memoire().statut, 'En attente');
  await r.ctx.sfPointerLoyer('b', 12, 2026, boite);
  assert.equal(r.notifs.length, 2, 'on peut réessayer');
});

test('déjà inscrit sur un autre appareil : on montre, on n’écrase pas ses 400 €', async () => {
  const p = pointage(avecDec(PARTIEL));
  injecter(p.ctx, { allLoyers: an(2026).slice(0, 11) });
  await p.ctx.sfPointerLoyer('b', 12, 2026);
  assert.deepEqual(etat(p.ligne()), etat({ ...PARTIEL }));
  assert.equal(p.memoire().statut, 'Partiel', 'relu');
  assert.match(p.notifs[0][0], /autre appareil/);
});

test('la grille : un geste pour payé et en attente, la fenêtre pour le reste, et des mots justes', async () => {
  const p = pointage(avecDec(RIEN)), bien = lire(p.ctx, 'allBiens')[0], ouvertes = [], titre = () => net(/title="([^"]*)"/.exec(p.ctx.mfSuiviCelluleLoyer(bien, 12, 2026))[1]);
  p.ctx.mfOpenEncaissementPopup = (_, ...a) => ouvertes.push(a);
  assert.match(titre(), /échu, non pointé — toucher pour le marquer payé/);
  await p.ctx.mfQuickToggleLoyer(null, p.memoire().id);
  assert.equal(p.ligne().statut, 'Payé');
  assert.match(titre(), /encaissé — toucher pour annuler le pointage/);
  Object.assign(p.memoire(), PARTIEL);
  assert.match(titre(), /payé en partie — toucher pour modifier son encaissement/);
  await p.ctx.mfQuickToggleLoyer(null, p.memoire().id);
  assert.deepEqual([ouvertes, p.ligne().statut], [[['b', 12, 2026]], 'Payé']);
  const sans = app(an(2026).slice(0, 11));
  assert.match(sans.mfSuiviCelluleLoyer(bien, 12, 2026), /onclick="sfPointerLoyer\('b',12,2026\)"/);
  assert.match(sans.mfSuiviCelluleLoyer(bien, 6, 2025), /pas suivi dans Stonefolio/);
});

// ─── La même pastille partout, et l'échéancier ─────────────────────────────

test('la pastille d’un bien dit les mots et le ton de l’accueil', () => {
  const IMPAYE = { ...RIEN, statut: 'Impayé' }, RETARD = { ...RIEN, statut: 'En retard' };
  const dit = (sauf, opt) => { const o = app(an(2026).map(l => ({ ...l, ...sauf[l.mois] })), opt).mfStatutOccupation('b'); return [o.type, net(o.label), o.ton]; };
  assert.deepEqual(dit({}), ['occup', 'Loué', 'gain']);
  assert.deepEqual(dit({}, { loc: null }), ['vacant', 'Vacant', 'alert']);
  assert.deepEqual(dit({ 12: RIEN }), ['impaye', 'Loyer non pointé', '']);
  assert.deepEqual(dit({ 11: RIEN, 12: RIEN }), ['impaye', '2 loyers non pointés', '']);
  assert.deepEqual(dit({ 12: PARTIEL }), ['impaye', 'Loyer payé en partie', 'loss']);
  assert.deepEqual(dit({ 11: PARTIEL, 12: PARTIEL })[1], '2 loyers payés en partie');
  assert.deepEqual(dit({ 11: RETARD, 12: RETARD }), ['impaye', '2 loyers en retard', 'loss']);
  assert.deepEqual(dit({ 3: IMPAYE }), ['impaye', 'Loyer impayé', 'info'], 'au-delà de trois mois, et sans rouge');
  assert.deepEqual(dit({ 3: IMPAYE, 12: RIEN }), ['impaye', '2 loyers manquants', '']);
  assert.deepEqual(dit({ 3: IMPAYE, 11: PARTIEL, 12: RIEN }), ['impaye', '3 loyers manquants', 'loss']);
});

test('un seul rendu : la carte et la grille montrent cette pastille, et elle seule', () => {
  const ctx = app(an(2026).map(l => l.mois === 12 ? { ...l, ...PARTIEL } : l)), bien = lire(ctx, 'allBiens')[0];
  for (const html of [ctx.mfCarteBien(bien, 2026), ctx.mfSuiviLignesBien(bien, 2026)]) {
    assert.match(html, /<span class="sf-pill sf-pill--loss"><span class="sf-dot"><\/span>Loyer payé en partie<\/span>/);
    assert.equal(html.match(/class="sf-pill/g).length, 1);
  }
});

test('la dette de l’ancien locataire ne se colle pas au nouveau', () => {
  const ctx = app([...an(2026).slice(0, 5), ligne(6, 2026, { ...RIEN, statut: 'Impayé' }), ...an(2026).slice(6).map(l => ({ ...l, locataire_id: 'n' }))]);
  injecter(ctx, { allLocataires: [{ ...LOC, statut: 'Sorti', date_sortie: '2026-06-30' }, { ...LOC, id: 'n', date_entree: '2026-07-01' }] });
  assert.deepEqual(dus(ctx), ['6/2026'], 'témoin : elle existe toujours');
  assert.equal(ctx.mfStatutOccupation('b').label, 'Loué');
  // Ni celle qu'il a laissée dans un autre de vos logements, avant d'entrer ici.
  injecter(ctx, { allBiens: [BIEN, { ...BIEN, id: 'x' }], allLocataires: [{ ...LOC, date_entree: '2026-07-01' }], allLoyers: [...an(2026).slice(6), { ...ligne(6, 2026, RIEN), id: 'x6', bien_id: 'x' }] });
  assert.deepEqual([dus(ctx), ctx.mfStatutOccupation('b').label], [['6/2026'], 'Loué']);
  // D'après son entrée ici, ce n'est pas une dette : personne n'y habitait plus (THO-200, v=147).
  injecter(ctx, { allLocataires: [LOC], allLoyers: [...an(2026), { ...ligne(6, 2026, RIEN), id: 'x6', bien_id: 'x' }] });
  assert.deepEqual(dus(ctx), []);
});

test('en décembre, l’échéancier des Locataires montre janvier et février, comme l’accueil', () => {
  const lire2 = (lignes, opt) => { const ctx = app(lignes, opt), el = { innerHTML: '' }; ctx.renderMfLocataires(el); return net(el.innerHTML); };
  const texte = lire2(an(2026));
  assert.match(texte, /janvier.*850 € attendus.*février.*850 € attendus/i);
  // Trois mois pleins, pas soixante jours : le 2 novembre, le loyer du 5 janvier y est.
  assert.match(lire2(an(2026).slice(0, 11), { jour: '2026-11-02' }), /janvier 2027.*850 € attendus/i);
  // Un acompte déjà versé se retranche ; un loyer reçu d'avance ne s'attend plus.
  assert.match(lire2([...an(2026), ligne(1, 2027, { ...PARTIEL })]), /janvier.*450 €/i);
  assert.doesNotMatch(lire2([...an(2026), ligne(1, 2027), ligne(2, 2027)]), /850 € attendus/);
  // Un loyer échu est « à réclamer », pas « attendu ».
  assert.match(lire2(an(2026).slice(0, 11)), /décembre 2026 Aucune échéance ce mois-ci/i);
});

// ─── Celui qui part, et celui qui le suit ──────────────────────────────────

const PARTANT = { ...LOC, statut: 'Sorti', date_sortie: '2027-01-31' };
const SUIVANT = { ...LOC, id: 'n', nom: 'Morel', date_entree: '2027-02-01', loyer_bail_hc: 750 };
const deux = (lignes, jour, partant = PARTANT, suivant = SUIVANT) => { const ctx = app(lignes, { jour }); injecter(ctx, { allLocataires: [suivant, partant] }); return ctx; };

test('marqué « Sorti » d’avance, il doit encore ses loyers : inscrits, attendus, dans l’échéancier', () => {
  const ctx = deux(an(2026), '2027-01-03'), attendus = c => Array.from(c.sfLoyersAttendus(), x => [x.locataireId, x.mois, x.montant]);
  assert.deepEqual(Array.from(ctx.sfLoyersAInscrire(), r => [r.locataire_id, r.mois, r.loyer_du]).slice(0, 3), [['l', 1, 700], ['n', 2, 750], ['n', 3, 750]]);
  assert.deepEqual(attendus(ctx), [['l', 1, 850], ['n', 2, 900]]);
  const el = { innerHTML: '' };
  ctx.renderMfLocataires(el);
  assert.match(net(el.innerHTML), /janvier 2027 05 Camille Durand .*? 850 € attendus.*février 2027 05 Camille Morel/i);
  // Sorti pour de bon : plus rien à attendre de lui, son mois passé reste réclamé.
  const parti = deux(an(2026), '2027-02-03');
  assert.deepEqual(attendus(parti).map(x => x.slice(0, 2)), [['n', 2], ['n', 3]]);
  assert.deepEqual(dus(parti), ['1/2027']);
  // Parti dans le mois : son dernier loyer est « à traiter », il n'est plus « attendu ».
  const mois = deux(an(2026), '2027-01-20', { ...PARTANT, date_sortie: '2027-01-10' });
  assert.deepEqual([attendus(mois).map(x => x[0]), dus(mois)], [['n', 'n'], ['1/2027']]);
});

test('encore là : jusqu’au soir de sa date de sortie', () => {
  const { sfEncoreLa } = app([]), vu = (loc, jour) => sfEncoreLa(loc, jour);
  assert.deepEqual([vu(PARTANT, '2027-01-31'), vu(PARTANT, '2027-02-01'), vu({ statut: 'Sorti', date_sortie: null }, '2027-01-01'),
    vu({ statut: 'Candidat' }, '2027-01-01'), vu({ statut: 'Préavis', date_sortie: '2026-12-31' }, '2027-01-01'), vu(null, '2027-01-01')],
    [true, false, false, false, true, false]);
});

test('un mois que deux locataires se partagent n’a qu’un loyer, au nom de celui qui part', () => {
  const ctx = deux(an(2026), '2027-01-03', { ...PARTANT, date_sortie: '2027-01-10' }, { ...SUIVANT, date_entree: '2027-01-15' });
  const rows = Array.from(ctx.sfLoyersAInscrire());
  assert.deepEqual([rows.length, rows[0].locataire_id, rows[0].loyer_du], [12, 'l', Math.round(700 * 10 / 31)]);
  assert.deepEqual(Array.from(ctx.sfLoyersAttendus(), x => x.mois), [1, 2], 'et l’agenda ne le montre qu’une fois');
});

test('« Sorti » sans date, d’avant la v=144 : ses loyers gardent son nom', () => {
  const ctx = app(an(2026), { loc: { statut: 'Sorti' } });
  assert.equal(ctx.mfLocataireForBienMonth('b', 6, 2026).id, 'l');
  assert.equal(ctx.mfLocataireForBienMonth('b', 6, 2025), undefined, 'un mois sans son nom n’est plus le sien');
  assert.equal(ctx.mfLoueSurExercice(BIEN, 2026), true, 'le bien était loué cette année-là');
});

test('la fenêtre d’encaissement ne change pas le nom que porte un loyer', async () => {
  const corriger = async (lignes, locs, mois) => {
    const ctx = app(lignes), b = base(ctx, lignes), l = lignes.find(x => x.mois === mois);
    injecter(ctx, { allLocataires: locs });
    const el = v => ({ value: v }), champs = { 'enc-notes': el(''), 'enc-date': el('2026-12-10') };
    champs['mfs-popup'] = { dataset: { bienId: 'b', mois: String(mois), annee: '2026', loyerId: l.id }, querySelector: () => el('Payé'), classList: { remove() {} } };
    ctx.document.getElementById = id => champs[id] || null;
    await ctx.mfPopupConfirm();
    const e = b.ecrits.at(-1);
    return [e[0], e[1].locataire_id, e[1].statut];
  };
  // Hors du bail : personne n'occupait ce mois-là, le loyer reste celui de Camille Durand.
  assert.deepEqual(await corriger(an(2026), [{ ...LOC, statut: 'Sorti', date_sortie: '2026-10-31' }], 12), ['upsert', 'l', 'Payé']);
  // Un mois partagé : l'occupant retenu en est un autre.
  assert.deepEqual(await corriger(an(2026), [{ ...SUIVANT, date_entree: '2026-12-15' }, { ...LOC, statut: 'Sorti', date_sortie: '2026-12-10' }], 12), ['upsert', 'l', 'Payé']);
  // Un loyer sans nom prend celui de l'occupant, comme avant.
  assert.deepEqual(await corriger([ligne(12, 2026, { locataire_id: null })], [LOC], 12), ['upsert', 'l', 'Payé']);
});

// ─── La fiche corrigée, les loyers inscrits suivent (constat 27, v=145) ────

/* Juin : janvier à avril encaissés, mai échu et pas payé, juin échu payé en partie, le reste à venir. */
const JUIN = () => [1, 2, 3, 4].map(m => ligne(m)).concat(ligne(5, 2026, RIEN), ligne(6, 2026, { ...PARTIEL, date_encaissement: null }), [7, 8, 9, 10, 11, 12].map(m => ligne(m, 2026, RIEN)));
async function corriger(apres, { reponse = true, lignes = JUIN(), avant = {}, panne } = {}) {
  const ctx = app(lignes, { jour: '2026-06-20', loc: avant }), b = base(ctx, lignes, { panne }), questions = [];
  ctx.sfConfirmer = async q => { questions.push(q); return reponse; };
  const loc = { ...LOC, ...avant }, r = await ctx.sfFicheSuivre(loc, { ...loc, ...apres });
  const du = Object.fromEntries(b.t.map(l => [l.mois, `${l.loyer_du}+${l.charges_dues}`]));
  return { r, du, questions: questions.map(q => net(q.question + ' ' + q.detail)), ecrits: b.ecrits, t: b.t };
}
const mois = (du, voulu) => Object.keys(du).filter(m => du[m] === voulu).join(',');

test('les loyers à venir suivent la fiche ; les échus pas payés posent la question ; un encaissé ne bouge jamais', async () => {
  const oui = await corriger({ loyer_bail_hc: 750 });
  assert.deepEqual([oui.questions.length, mois(oui.du, '750+150'), mois(oui.du, '700+150')], [1, '5,7,8,9,10,11,12', '1,2,3,4,6']);
  assert.match(oui.questions[0], /^Le loyer passe de 700 € à 750 €\. Depuis quand \? Un loyer échu n’est pas payé : mai 2026\./);
  assert.deepEqual([oui.r.n, oui.r.encaisses, oui.r.montants], [7, 5, true]);
  assert.equal(oui.ecrits.length, 1, 'une seule écriture pour un même montant');
  const non = await corriger({ loyer_bail_hc: 750 }, { reponse: false });
  assert.deepEqual([mois(non.du, '750+150'), mois(non.du, '700+150')], ['7,8,9,10,11,12', '1,2,3,4,5,6'], 'à partir du prochain, ou Échap');
});

test('les charges suivent comme le loyer, et la question nomme ce qui change', async () => {
  const c = await corriger({ charges_bail: 170 });
  assert.equal(mois(c.du, '700+170'), '5,7,8,9,10,11,12');
  assert.match(c.questions[0], /^Les charges passent de 150 € à 170 €\. Depuis quand \?/);
  const deux = await corriger({ loyer_bail_hc: 750, charges_bail: 100 });
  assert.equal(mois(deux.du, '750+100'), '5,7,8,9,10,11,12', 'même total, autre répartition');
  assert.match(deux.questions[0], /^Le loyer passe de 700 € à 750 €, et les charges de 150 € à 100 €\./);
});

test('rien à demander, rien à écrire', async () => {
  assert.equal((await corriger({ telephone: '0600000000' })).r, null, 'un numéro de téléphone ne lit même pas les loyers');
  // Un autre logement, même date d'entrée : une erreur de bien. Rien ne change ici, rien ne s'efface ; l'encaissé se signale (THO-200, v=147).
  const ailleurs = await corriger({ loyer_bail_hc: 750, bien_id: 'autre' });
  assert.deepEqual([ailleurs.questions.length, ailleurs.r.n, ailleurs.r.gardes.length, mois(ailleurs.du, '700+150')], [0, 0, 5, '1,2,3,4,5,6,7,8,9,10,11,12'], 'aucun ne change de montant');
  assert.equal((await corriger({ loyer_bail_hc: 750, statut: 'Candidat' })).r, null);
  const sansEchu = await corriger({ loyer_bail_hc: 750 }, { lignes: JUIN().filter(l => l.mois !== 5) });
  assert.deepEqual([sansEchu.questions.length, sansEchu.r.n], [0, 6], 'aucun échu à payer : aucune question');
});

test('une date corrigée refait le prorata de son mois, sans question, et ne crée pas de loyer à zéro', async () => {
  const lignes = [ligne(5, 2026, { ...RIEN, loyer_du: Math.round(700 * 17 / 31), charges_dues: Math.round(150 * 17 / 31), notes: 'Prorata loi 1989 : 17/31 jours' }), ligne(6, 2026, RIEN)], avant = { date_entree: '2026-05-15' };
  const tot = await corriger({ date_entree: '2026-05-10' }, { lignes, avant });
  assert.equal(tot.t[0].notes, 'Prorata loi 1989 : 22/31 jours', 'la note suit le montant');
  const plein = await corriger({ date_entree: '2026-05-01' }, { lignes, avant });
  assert.deepEqual([plein.du[5], plein.t[0].notes], ['700+150', null], 'un mois entier n’a plus de note');
  const main = await corriger({ date_entree: '2026-05-10' }, { lignes: [{ ...lignes[0], notes: 'Arrangement avec Camille' }], avant });
  assert.equal(main.t[0].notes, 'Arrangement avec Camille · Prorata loi 1989 : 22/31 jours', 'écrite à la main : elle reste, et la part se note après elle');
  assert.deepEqual([tot.du[5], tot.questions.length], [`${Math.round(700 * 22 / 31)}+${Math.round(150 * 22 / 31)}`, 0]);
  const tard = await corriger({ date_entree: '2026-06-01' }, { lignes, avant });
  assert.equal(tard.du[5], `${Math.round(700 * 17 / 31)}+${Math.round(150 * 17 / 31)}`, 'mai n’est plus dans le bail : la ligne ne change pas, et n’est plus réclamée');
});

test('un loyer d’avant la dernière révision garde le sien', async () => {
  const revisions = [{ premier_mois: '2026-08', date_revision: '2026-08-01', loyer_avant: 700 }];
  const lignes = JUIN().map(l => l.mois >= 8 ? { ...l, loyer_du: 720 } : l), r = await corriger({ loyer_bail_hc: 725 }, { lignes, avant: { loyer_bail_hc: 720, revisions } });
  assert.deepEqual([mois(r.du, '725+150'), r.questions.length], ['8,9,10,11,12', 0]);
});

test('corriger la fiche entre deux pointages : le second compte le nouveau montant', async () => {
  const p = pointage(avecDec({ date_encaissement: '2026-12-06' }));
  p.ctx.reponse = true;
  await p.ctx.sfPointerLoyer('b', 12, 2026);
  for (const l of [p.ligne(), p.memoire()]) l.loyer_du = 750;
  await p.ctx.sfPointerLoyer('b', 12, 2026);
  assert.deepEqual(etat(p.ligne()), ['Payé', 750, 150, '2026-12-27']);
});

test('la fiche : les loyers suivent avant l’envoi des documents, qu’un second essai doublerait', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'app.js'), 'utf8'), corps = src.slice(src.indexOf('async function saveLocataire('), src.indexOf('async function deleteLocataire('));
  const ou = ['locataires\').update(data)', 'await sfFicheSuivre(avantFiche', 'uploadDataURL(\'locataires-documents\'', 'closeAdmModal();'].map(x => corps.indexOf(x));
  assert.ok(ou.every((x, i) => x > (ou[i - 1] ?? 0)), ou.join(' '));
});
