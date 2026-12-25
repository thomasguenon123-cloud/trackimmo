/* RÉVISER LE LOYER : LA FENÊTRE (THO-12, v=125).
   La règle a ses gardes (revision-loyer.test.js). Celles-ci empêchent la fenêtre de la trahir :
   un montant affiché avant les réponses, un loyer au-dessus du plafond, une révision déjà faite
   ailleurs, un loyer encaissé réécrit, un refus sans raison ni chemin, une coupure qui laisserait
   des loyers trop hauts. Validées PAR MUTATION le 25/12/2026. À l'écran : banc/reviser.mjs. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { charger, injecter, lire } = require('./charger-app.js');

const app = charger({ maintenant: new Date('2026-12-25T12:00:00') });
for (const f of ['showNotif', 'openModal', 'closeModal']) app[f] = () => {};   // le DOM des tests est inerte
const json = x => JSON.parse(JSON.stringify(x));
const net = h => String(h).replace(/<span class="sf-lex sf-aide">[\s\S]*?<\/span><\/span>/g, '').replace(/<[^>]+>/g, '').replace(/[\u00A0\u202F]/g, ' ').replace(/\s+/g, ' ').trim();
const source = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// L'exemple de service-public : 600 € le 20 juillet 2025, 606,91 € un an après.
const INDICES = { valeurs: { metropole: { '2025-T2': 146.68, '2026-T2': 148.37 } }, parutions: { metropole: { '2026-T2': '2026-07-16' } } };
const BIEN = { id: 'b', titre: 'T2 Lille', code_postal: '59410', type_bien: 'T2', dpe_classe: 'D', dpe_origine: 'dpe', dpe_date: '2023-05-10', dpe_numero: '2359E1234567A' };
const BAIL = { id: 'l', prenom: 'Sacha', nom: 'Exemple', bien_id: 'b', statut: 'Actif', type_bail: 'Vide', clause_revision: true, date_entree: '2025-07-20',
  irl_trimestre: 2, irl_annee: 2025, loyer_bail_hc: 600, charges_bail: 60, jour_paiement: 5, revisions: null };
const ligne = (mois, plus = {}) => ({ id: 'l' + mois, locataire_id: 'l', annee: 2026, mois, loyer_du: 600, charges_dues: 60, statut: 'En attente', montant_encaisse: null, ...plus });
const OUI = { passoire: false, ailleurs: false };

// Le brouillon tel que la fenêtre l'ouvre, et ce qu'elle en tire.
function plan(plus = {}, loc = {}, bien = {}) {
  injecter(app, { sfRev: { locId: 'l', vue: 'saisie', loc: { ...BAIL, ...loc }, bien: { ...BIEN, ...bien }, lignes: [], indices: INDICES,
    jour: '2026-12-25', demande: '2026-12-25', passoire: null, nonSoumis: null, ailleurs: null, enCours: false, ...plus } });
  return app.sfReviserPlan();
}

test('OFFICIEL — les deux réponses données, la fenêtre propose 606,91 € et garde de quoi le justifier', () => {
  const p = plan(OUI);
  assert.equal(p.pret, true);
  assert.equal(p.loyer, 606.91);
  assert.equal(app.sfLoyerConvenu(p.apres), 606.91);
  assert.deepEqual(json(p.apres.revisions), [{ date_revision: '2026-07-20', demande: '2026-12-25', enregistree_le: '2026-12-25', premier_mois: '2027-01', loyer_avant: 600, loyer_apres: 606.91, loyer_max: 606.91, charges: 60,
    indice: { zone: 'metropole', avant: { trimestre: '2025-T2', valeur: 146.68, paru: null }, apres: { trimestre: '2026-T2', valeur: 148.37, paru: '2026-07-16' }, maj: null },
    dpe: { classe: 'D', date: '2023-05-10', numero: '2359E1234567A' }, passoire: false }]);
  // La lettre porte le jour de l'enregistrement, jamais celui d'une demande plus ancienne.
  const tot = plan({ ...OUI, demande: '2026-09-09' }).apres.revisions[0];
  assert.deepEqual([tot.demande, tot.enregistree_le], ['2026-09-09', '2026-12-25']);
  assert.equal(plan(OUI, { charges_bail: null }).apres.revisions[0].charges, 0);
  // Une révision s'ajoute aux précédentes : le locataire a trois ans pour contester chacune.
  const une = { date_revision: '2025-07-01', premier_mois: '2025-07', loyer_avant: 590 };
  assert.deepEqual(json(plan(OUI, { revisions: [une] }).apres.revisions.map(r => r.date_revision)), ['2025-07-01', '2026-07-20']);
  // Ce que la règle relira : la même révision ne se refait pas, et décembre reste à l'ancien loyer.
  assert.equal(app.sfRevisionVisee(p.apres, '2026-12-25').refus, 'deja_revise');
  assert.deepEqual([app.sfLoyerBail(p.apres, 12, 2026), app.sfLoyerBail(p.apres, 1, 2027)], [600, 606.91]);
});

test('aucun montant avant les réponses, et une mauvaise réponse arrête tout', () => {
  const vu = plus => { const p = plan(plus); return net(p.refus ? app.sfReviserVueRefus(p).corps : app.sfReviserVueSaisie(p).corps); };
  assert.deepEqual(Array.from(plan().questions), ['passoire', 'ailleurs']);
  for (const manque of [{}, { passoire: false }, { ailleurs: false }]) {
    assert.equal(plan(manque).pret, false);
    assert.doesNotMatch(vu(manque), /€|146,68/, 'un montant avant les réponses');
  }
  assert.match(vu(OUI), /606,91 €/, 'témoin');
  assert.equal(plan({ ...OUI, passoire: true }).refus, 'bail_passoire');
  const ailleurs = plan({ passoire: false, ailleurs: true });
  assert.deepEqual([ailleurs.pret, 'loyer' in ailleurs], [false, false]);
  assert.match(vu({ passoire: false, ailleurs: true }), /rien à demander cette année\. Prochaine révision le 20 juillet 2027[\s\S]*Enregistrer cette réponse/);
});

test('un logement « non soumis au DPE » se confirme, ou se vérifie', () => {
  const bien = { dpe_non_soumis: true, dpe_classe: null, dpe_origine: null, dpe_date: null, dpe_numero: null };
  assert.deepEqual(Array.from(plan({}, {}, bien).questions), ['nonSoumis', 'ailleurs']);
  assert.equal(plan({ ailleurs: false }, {}, bien).pret, false, 'pas confirmé');
  assert.equal(plan({ ailleurs: false, nonSoumis: false }, {}, bien).refus, 'dpe_a_verifier');
  const p = plan({ ailleurs: false, nonSoumis: true }, {}, bien);
  assert.equal(p.pret, true);
  assert.deepEqual(json(p.apres.revisions[0].dpe), { non_soumis: true });
});

test('« déjà révisé ailleurs ? » : seulement quand Stonefolio n’a rien vu, et que la date est passée', () => {
  const faite = [{ date_revision: '2025-01-01', premier_mois: '2025-01', loyer_avant: 590, loyer_apres: 600, passoire: false, dpe: { numero: BIEN.dpe_numero, classe: 'D' } }];
  assert.deepEqual(Array.from(plan({}, { revisions: faite }).questions), [], 'l’historique répond aux deux');
  const avance = plan({}, { date_entree: '2026-02-10', irl_trimestre: 4, irl_annee: 2025 });
  assert.deepEqual([avance.c.dates.avance, avance.c.dates.date], [true, '2027-02-10']);
  assert.equal(avance.questions.includes('ailleurs'), false, 'sa date n’est pas venue');
});

test('le loyer demandé : au plus le plafond, plus que l’ancien, au centime', () => {
  const avec = loyer => plan({ ...OUI, loyer });
  assert.equal(avec(606.91).pret, true);
  assert.equal(avec(600.01).pret, true);
  for (const [loyer, motif] of [[606.92, /606,91.€ au plus/], [700, /au plus/], [600, /pas une hausse/], [550, /pas une hausse/], [null, /Indiquez/], [NaN, /en chiffres/]]) {
    const p = avec(loyer);
    assert.equal(p.pret, false, String(loyer));
    assert.match(p.erreur, motif);
    assert.equal('apres' in p, false, 'rien à écrire');
  }
});

test('une date de demande à corriger bloque l’enregistrement sans cacher le calcul', () => {
  for (const demande of ['2026-12-26', '2025-07-20', null]) {
    const p = plan({ ...OUI, demande });
    assert.deepEqual([p.dateOk, p.pret, p.c.loyerMax], [false, false, 606.91], String(demande));
  }
  assert.match(net(app.sfReviserVueSaisie(plan({ ...OUI, demande: '2026-12-26' })).corps), /pas être dans l’avenir/);
  assert.match(net(app.sfReviserVueSaisie(plan({ ...OUI, demande: '2025-07-20' })).corps), /trop ancienne/);
  const p = plan({ ...OUI, demande: '2026-09-09' });
  assert.equal(p.apres.revisions[0].premier_mois, '2026-10');
});

test('un indice qui baisse ou ne bouge pas : pas de hausse, et rien à enregistrer', () => {
  for (const v of [146.68, 145]) {
    const p = plan({ ...OUI, indices: { valeurs: { metropole: { '2025-T2': 146.68, '2026-T2': v } }, parutions: {} } });
    assert.equal(p.refus, 'sans_hausse');
    assert.match(net(app.sfReviserVueRefus(p).corps), /Le loyer reste à 600,00 €/);
  }
});

test('les loyers inscrits : ceux au montant du bail suivent, les autres jamais', () => {
  const lignes = [ligne(12), ligne(8, { statut: 'Payé', montant_encaisse: 600 }), ligne(9, { montant_encaisse: 200 }), ligne(10, { loyer_du: 580 }), ligne(11, { statut: 'Impayé' }), ligne(7)];
  const rep = plan({ ...OUI, demande: '2026-07-22', lignes }).reprise;   // premier loyer : août
  assert.deepEqual(json(rep.aChanger.map(x => [x.ligne.id, x.ancien, x.nouveau])), [['l11', 600, 606.91], ['l12', 600, 606.91]]);
  assert.deepEqual(json(rep.encaissees.map(l => l.id)), ['l8', 'l9'], 'un encaissement partiel sans libellé compte');
  assert.deepEqual(json(rep.autres.map(l => l.id)), ['l10']);
  const puces = net(app.sfReviserPuces(rep).join(' / '));
  assert.match(puces, /Deux loyers passent de 600,00 € à 606,91 € · novembre, décembre 2026/);
  assert.match(puces, /Deux loyers déjà encaissés gardent leur montant : à vérifier de votre côté · août, septembre 2026/);
  assert.match(puces, /Un loyer n’est pas au montant du bail : on n’y touche pas · octobre 2026/);
  // Déjà au nouveau montant : une reprise après coupure ne le recompte pas.
  const refaite = plan({ ...OUI, demande: '2026-07-22', lignes: [ligne(8, { loyer_du: 606.91 }), ligne(9, { loyer_du: 606.91, statut: 'Payé', montant_encaisse: 606.91 })] }).reprise;
  assert.deepEqual(json(refaite), { aChanger: [], encaissees: [], autres: [] });
  assert.match(net(app.sfReviserPuces(app.sfRevisionReprise([], BAIL, BAIL)).join(' ')), /Aucun loyer déjà inscrit ne change/);
});

test('le mois d’un départ suit au prorata, et se dit à part', () => {
  const loc = { ...BAIL, statut: 'Préavis', date_sortie: '2026-12-15' };
  const apres = app.sfRevisionAvec(loc, { date_revision: '2026-07-20', premier_mois: '2026-11', loyer_avant: 600 }, 620);
  const rep = app.sfRevisionReprise([ligne(12, { loyer_du: 290 }), ligne(11)], loc, apres);
  assert.deepEqual(json(rep.aChanger.map(x => [x.ligne.mois, x.ancien, x.nouveau])), [[11, 600, 620], [12, 290, 300]]);
  assert.equal(app.sfReviserPuces(rep).length, 2);
});

test('annuler rend le bail d’avant, et rien que la dernière révision', () => {
  const une = { date_revision: '2025-07-20', premier_mois: '2025-08', loyer_avant: 590, loyer_apres: 600 };
  const deux = { date_revision: '2026-07-20', premier_mois: '2026-08', loyer_avant: 600, loyer_apres: 606.91 };
  const loc = { ...BAIL, loyer_bail_hc: 606.91, revisions: [une, deux] };
  const avant = app.sfRevisionSansDerniere(loc);
  assert.equal(app.sfLoyerConvenu(avant), 600);
  assert.deepEqual(json(avant.revisions), [une]);
  assert.equal(loc.revisions.length, 2, 'le bail lu n’est pas touché');
  assert.equal(app.sfRevisionSansDerniere(BAIL), null);
  // Une réponse sans hausse s'efface sans toucher au loyer.
  const dite = app.sfRevisionSansDerniere({ ...BAIL, revisions: [{ date_revision: '2026-07-20', sans_hausse: 'renonce' }] });
  assert.deepEqual([app.sfLoyerConvenu(dite), dite.revisions.length], [600, 0]);
});

test('chaque refus dit sa raison, et mène à un champ qui existe', () => {
  const appJs = source('app.js'), refus = Array.from(lire(app, 'SF_REVISION.refus')).filter(r => !['demande', 'passoire_a_dire'].includes(r));
  assert.ok(refus.length >= 18, 'témoin');
  const muet = net(app.sfReviserRefus('raison inconnue', { c: { dates: {} }, r: { loc: BAIL, bien: BIEN } }).t);
  for (const r of [...refus, 'sans_hausse']) {
    const contexte = { c: { dates: { date: '2026-07-20', limite: '2027-07-19', prochaine: '2027-07-20' }, trimestres: { avant: '2025-T2', apres: '2026-T2' }, loyerAvant: 600,
      indiceAvant: { valeur: 148 }, indiceApres: { valeur: 147 } }, r: { loc: { ...BAIL, revisions: [{}] }, bien: BIEN, indices: null, jour: '2026-12-25' } };
    const x = app.sfReviserRefus(r, contexte);
    assert.notEqual(net(x.t), muet, `« ${r} » n’a pas de phrase`);
    assert.ok(net(x.t).length > 8 && net(x.x).length > 20 && !/undefined|NaN|\[object/.test(x.t + x.x), `« ${r} » : ${x.t} ${x.x}`);
    if (x.source) assert.match(x.source.url, /^https:\/\//);
    for (const a of [x.action, x.autre].filter(Boolean)) {
      const [, fn, arg] = /^(\w+)\('?([\w-]*)/.exec(a.fait);
      assert.equal(typeof app[fn], 'function', `« ${r} » mène à ${fn}`);
      if (fn === 'sfReviserCompleter') assert.ok(appJs.includes(`id="${arg}"`), `« ${r} » mène à un champ absent : ${arg}`);
    }
  }
  // Une interdiction légale porte sa source.
  for (const r of ['sans_clause', 'dpe_interdit', 'dpe_a_verifier', 'dpe_perime', 'bail_passoire'])
    assert.ok(app.sfReviserRefus(r, { c: { dates: {} }, r: { loc: BAIL, bien: BIEN } }).source, r);
});

test('un indice absent : pas encore paru, indisponible, ou pas lu', () => {
  const t = (indices, jour, loc = {}) => { const p = plan({ ...OUI, indices, jour, demande: jour }, loc); assert.equal(p.refus, 'indice_absent'); return net(app.sfReviserVueRefus(p).corps); };
  assert.match(t(null, '2026-12-25'), /n’a pas pu être lu[\s\S]*19 juillet 2027[\s\S]*Réessayer/);
  // Bail du 10 février 2025 sur le T4 : en décembre 2026, le T4 2026 paraît mi-janvier.
  const loc = { date_entree: '2025-02-10', irl_trimestre: 4, irl_annee: 2024, revisions: [{ date_revision: '2026-02-10', sans_hausse: 'renonce' }] };
  const parus = { valeurs: { metropole: { '2025-T4': 145.78, '2026-T3': 148.06 } }, parutions: {} };
  assert.match(t(parus, '2026-12-25', loc), /4e trimestre 2026 n’est pas encore paru[\s\S]*janvier 2027/);
  assert.match(t(parus, '2027-02-01', loc), /4e trimestre 2026 n’est pas disponible/);
  // C'est l'autre qui manque : on ne nomme pas le mauvais.
  assert.match(t({ valeurs: { metropole: { '2026-T2': 148.37 } }, parutions: {} }, '2026-12-25'), /2e trimestre 2025 n’est pas disponible/);
});

test('les indices venus du réseau : au format, plausibles, ou écartés', () => {
  const lu = x => { const r = app.sfIndicesValides(x); return r && json(r); };
  assert.deepEqual(lu({ series: { metropole: [{ trimestre: '2026-T2', valeur: 148.37, paru: '2026-07-12' }], corse: [{ trimestre: '2026-T2', valeur: '146.22' }] }, maj: '2026-10-15' }),
    { valeurs: { metropole: { '2026-T2': 148.37 }, corse: { '2026-T2': 146.22 } }, parutions: { metropole: { '2026-T2': '2026-07-12' } }, maj: '2026-10-15' });
  assert.equal(lu({ series: { metropole: [{ trimestre: '2026-T2', valeur: 148.37 }] }, maj: '<img>' }).maj, null);
  for (const x of [null, {}, { series: null }, { series: { metropole: 'x' } }, { series: { ailleurs: [{ trimestre: '2026-T2', valeur: 148 }] } },
    { series: { metropole: [{ trimestre: '2026-T5', valeur: 148 }, { trimestre: '2026-T1', valeur: 14.8 }, { trimestre: '2026-T1', valeur: 1480 }, { trimestre: '<img>', valeur: 148 }, null] } }])
    assert.equal(lu(x), null, JSON.stringify(x));
  assert.deepEqual(lu({ series: { metropole: [{ trimestre: '2026-T2', valeur: 148.37, paru: '2026-02-31' }] } }).parutions, {}, 'une date qui n’existe pas ne se cite pas');
});

test('de la vraie réponse de l’Insee au loyer révisé : la fonction serveur et la fenêtre se comprennent', async () => {
  let servir;
  const avant = [globalThis.Deno, globalThis.fetch, console.log];
  globalThis.Deno = { serve: h => { servir = h; }, env: { get: () => 'x' } };
  globalThis.fetch = async url => String(url).includes('/rest/v1/') ? { ok: true, json: async () => [{ status: 'active' }] } : new Response(source('test/irl-insee.xml'));
  console.log = () => {};
  try {
    await import('data:text/javascript;base64,' + Buffer.from(source('supabase/functions/indice-loyer/index.ts')).toString('base64'));
    const jeton = 'x.' + Buffer.from(JSON.stringify({ sub: '11111111-1111-1111-1111-111111111111' })).toString('base64url') + '.x';
    const rep = await servir(new Request('http://x/', { method: 'POST', headers: { Authorization: 'Bearer ' + jeton } }));
    const indices = app.sfIndicesValides(await rep.json());
    assert.equal(plan({ ...OUI, indices }).loyer, 606.91);
    assert.deepEqual(json(plan({ ...OUI, indices }).apres.revisions[0].indice), { zone: 'metropole', avant: { trimestre: '2025-T2', valeur: 146.68, paru: '2025-07-13' }, apres: { trimestre: '2026-T2', valeur: 148.37, paru: '2026-07-12' }, maj: '2026-10-15' });
    assert.match(net(app.sfReviserVueSaisie(plan({ ...OUI, indices })).corps), /France métropolitaine\. Source : Insee, mise à jour du 15 octobre 2026\./);
    // Trois mille euros en Corse, à La Réunion : chacun son indice.
    for (const [code_postal, attendu] of [['20000', 3034.45], ['97400', 3034.49]]) assert.equal(plan({ ...OUI, indices }, { loyer_bail_hc: 3000 }, { code_postal }).loyer, attendu, code_postal);
  } finally { [globalThis.Deno, globalThis.fetch, console.log] = avant; }
});

/* Une base qui note l'ordre des écritures, et peut refuser ou ne rien rendre. */
function base({ refus = {}, vide = {} } = {}) {
  const journal = [];
  lire(app, 'db').from = table => {
    const e = { table, op: 'select', filtres: [] };
    const q = { select: () => q, order: () => q, range: () => q, limit: () => q, maybeSingle: () => q,
      update(v) { e.op = 'update'; e.valeur = json(v); return q; }, eq(c, v) { e.filtres.push([c, v]); return q; }, in(c, v) { e.filtres.push([c, Array.from(v)]); return q; },
      then(ok, ko) {
        if (e.op === 'update') journal.push(e);
        const ids = (e.filtres.find(f => f[0] === 'id') || [])[1];
        return Promise.resolve(e.op !== 'update' ? { data: [], error: null } : refus[table] ? { data: null, error: { message: 'refus' } }
          : { data: vide[table] ? [] : [].concat(ids).map(id => ({ id })), error: null }).then(ok, ko);
      } };
    return q;
  };
  return journal;
}

test('à la hausse, le bail d’abord ; à la baisse, les loyers : une coupure ne laisse jamais un loyer trop haut', async () => {
  let j = base();
  const lignes = [ligne(12), ligne(11, { statut: 'Payé', montant_encaisse: 600 })];
  plan({ ...OUI, demande: '2026-07-22', lignes });
  await app.sfReviserEnregistrer();
  assert.deepEqual(j.map(e => e.table), ['locataires', 'loyers_mensuels']);
  assert.deepEqual(Object.keys(j[0].valeur), ['loyer_bail_hc', 'revisions'], 'rien d’autre de la fiche ne part');
  assert.deepEqual(j[0].filtres, [['id', 'l']]);
  assert.deepEqual([j[1].valeur, j[1].filtres], [{ loyer_du: 606.91 }, [['id', ['l12']], ['statut', ['En attente', 'En retard', 'Impayé']]]]);
  assert.deepEqual([lire(app, 'sfRev.vue'), lire(app, 'sfRev.resume.changes'), lire(app, 'sfRev.resume.garde')], ['succes', 1, 1]);

  j = base();
  const loc = { loyer_bail_hc: 606.91, revisions: [{ date_revision: '2026-07-20', premier_mois: '2026-08', loyer_avant: 600, loyer_apres: 606.91 }] };
  plan({ lignes: [ligne(12, { loyer_du: 606.91 })] }, loc);
  const demander = app.sfConfirmer; app.sfConfirmer = async () => true;
  await app.sfReviserAnnuler();
  app.sfConfirmer = demander;
  assert.deepEqual(j.map(e => [e.table, e.valeur]), [['loyers_mensuels', { loyer_du: 600 }], ['locataires', { loyer_bail_hc: 600, revisions: [] }]]);
});

test('un bail que la base ne modifie pas : aucun loyer touché, aucun succès annoncé', async () => {
  for (const panne of [{ refus: { locataires: true } }, { vide: { locataires: true } }]) {
    const j = base(panne), vus = [], avant = app.showNotif;
    app.showNotif = (t, e) => vus.push([t, e]);
    plan({ ...OUI, demande: '2026-07-22', lignes: [ligne(12)] });
    await app.sfReviserEnregistrer();
    app.showNotif = avant;
    assert.deepEqual(j.map(e => e.table), ['locataires'], 'les loyers attendent le bail');
    assert.ok(vus.some(([t, e]) => e && (panne.refus ? /Erreur : refus/ : /n’a pas pu être modifiée/).test(t)), JSON.stringify(vus));
    assert.notEqual(lire(app, 'sfRev && sfRev.vue'), 'succes');
  }
});

test('deux appuis n’écrivent qu’une fois, et une saisie refusée n’écrit rien', async () => {
  const j = base();
  plan({ ...OUI, lignes: [] });
  await Promise.all([app.sfReviserEnregistrer(), app.sfReviserEnregistrer()]);
  assert.equal(j.length, 1);
  for (const plus of [{ ...OUI, loyer: 700 }, { ...OUI, demande: '2026-12-26' }, { passoire: false }]) { plan(plus); await app.sfReviserEnregistrer(); }
  assert.equal(j.length, 1);
});

test('déjà révisé ailleurs, ou renoncé : la date se note, le loyer ne bouge pas, le rappel s’arrête', async () => {
  for (const motif of ['ailleurs', 'renonce']) {
    const j = base(), demander = app.sfConfirmer; let demandes = 0;
    app.sfConfirmer = async () => { demandes++; return true; };
    plan({ passoire: false, ailleurs: motif === 'ailleurs' });
    await app.sfReviserSansHausse(motif);
    app.sfConfirmer = demander;
    assert.deepEqual(j.map(e => [e.table, e.valeur]), [['locataires', { loyer_bail_hc: 600, revisions: [{ date_revision: '2026-07-20', sans_hausse: motif }] }]]);
    assert.equal(demandes, motif === 'renonce' ? 1 : 0, 'renoncer se confirme');
    assert.equal(app.sfRevisionOuverte({ ...BAIL, revisions: j[0].valeur.revisions }, BIEN), null);
  }
  const j = base(), demander = app.sfConfirmer;
  app.sfConfirmer = async () => false;
  plan(OUI); await app.sfReviserSansHausse('renonce');
  app.sfConfirmer = demander;
  assert.equal(j.length, 0, '« Revenir au calcul » ne note rien');
});

test('la carte : la date quand la révision est ouverte, le bouton quand ce bail peut se réviser', () => {
  const carte = (loc = {}, bien = {}, dispo = true) => {
    const b = { ...BIEN, ...bien };
    if (!dispo) delete b.dpe_classe;   // la base d'avant la migration
    injecter(app, { allBiens: [b], allLoyers: [] });
    return net(app.mfCarteLocataire({ ...BAIL, ...loc }));
  };
  assert.match(carte(), /Révision possible · jusqu’au 19 juillet 2027[\s\S]*Réviser le loyer/);
  assert.match(carte({ clause_revision: null }), /Révision à vérifier/, 'sans réponse sur la clause, on n’affirme pas');
  for (const [loc, bien] of [[{ clause_revision: false }], [{ revisions: [{ date_revision: '2026-07-20', sans_hausse: 'ailleurs' }] }], [{ date_entree: '2026-11-02' }], [{ type_bail: null }], [{}, { dpe_classe: 'G' }]]) {
    const t = carte(loc, bien || {});
    assert.doesNotMatch(t, /Révision (possible|à vérifier)/, JSON.stringify([loc, bien]));
    assert.match(t, /Réviser le loyer/, 'la fenêtre dit pourquoi');
  }
  for (const [loc, bien, dispo] of [[{ type_bail: 'Bail mobilité' }], [{}, { type_bien: 'Parking' }], [{ bien_id: 'x' }], [{ statut: 'Sorti', date_sortie: '2026-10-01' }], [{}, {}, false]])
    assert.doesNotMatch(carte(loc, bien || {}, dispo ?? true), /Réviser|Révision/, JSON.stringify([loc, bien, dispo]));
  assert.match(carte({ loyer_bail_hc: 606.91 }), /666,91 € par mois/, 'au centime : 667 € n’est pas ce qui est dû');
  assert.match(carte(), /660 € par mois/, 'témoin : pas de centimes inutiles');
});

test('la fiche dit d’où vient le loyer, et depuis quand', () => {
  const r = premier_mois => ({ date_revision: '2026-07-20', premier_mois, loyer_avant: 600, loyer_apres: 606.91 });
  assert.equal(net(app.locLoyerDit({ ...BAIL, revisions: [r('2026-08')] })), 'Révisé en août 2026. 600 € avant.');
  assert.equal(net(app.locLoyerDit({ ...BAIL, revisions: [r('2027-01')] })), 'Dès janvier 2027. 600 € jusque-là.');
  assert.equal(app.locLoyerDit(BAIL), '');
  assert.equal(app.locLoyerDit({ ...BAIL, revisions: [{ date_revision: '2026-07-20', sans_hausse: 'renonce' }] }), '');
});

test('un nom, un titre ou un historique piégés ne s’exécutent pas', () => {
  const P = '"><img src=x onerror=1>', loc = { nom: P, prenom: P }, bien = { titre: P };
  const vues = [app.sfReviserVueSaisie(plan(OUI, loc, bien)).corps, app.sfReviserVueRefus(plan({}, { ...loc, clause_revision: null }, bien)).corps,
    app.sfReviserHistoriqueHtml({ revisions: [{ date_revision: P, premier_mois: P, loyer_avant: P, loyer_apres: P, demande: P, sans_hausse: null, dpe: { classe: P }, indice: { avant: { trimestre: P, valeur: P }, apres: { trimestre: P, valeur: P } } }] })];
  plan(OUI, loc, bien); injecter(app, { sfRev: { ...lire(app, 'sfRev'), resume: { loyer: 606.91, avant: 600, premierMois: '2027-01', prochaine: '2027-07-20', changes: 1, garde: 1 } } });
  vues.push(app.sfReviserVueSucces().corps);
  for (const v of vues) assert.doesNotMatch(v, /<img/);
  assert.match(vues[0], /&lt;img/, 'témoin');
});

test('compléter une fiche ramène ici, et seulement elle', () => {
  const vus = [], demarrer = app.sfReviserDemarrer;
  app.sfReviserDemarrer = id => vus.push(id);
  const revenir = (retour, cle, id) => { injecter(app, { sfRevRetour: retour }); app.sfReviserRevenir(cle, id); assert.equal(lire(app, 'sfRevRetour'), null); };
  revenir({ locId: 'l' }, 'locId', 'autre'); revenir(null, 'locId', 'l'); revenir({ locId: 'l' }, 'bienId', undefined);
  assert.deepEqual(vus, []);
  revenir({ locId: 'l' }, 'locId', 'l'); revenir({ locId: 'l', bienId: 'b' }, 'bienId', 'b');
  app.sfReviserDemarrer = demarrer;
  assert.deepEqual(vus, ['l', 'l']);
  // Ouvrir une fiche autrement oublie ce retour.
  const src = source('app.js');
  assert.match(src, /function openLocataireModal\(id, presetBienId\) \{\s*sfRevRetour = null;/);
  assert.match(src, /sfRevRetour = null;\s*sfnEnAttente = b;/);
});

test('une fenêtre verrouillée cache sa croix', () => {
  assert.match(source('styles.css').replace(/\/\*[\s\S]*?\*\//g, ''), /\.btn-close\[hidden\]\{\s*display:none;\s*\}/);
});
