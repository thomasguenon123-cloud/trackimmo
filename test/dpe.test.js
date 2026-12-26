/* LE DPE : CE QUE LA LOI EN FAIT, ET CE QUE LA FICHE EN DIT (THO-11, v=120).

   ⚠️ UNE LOI CHANGE. Les dates figées ici ont été relues le 24/12/2026 sur Légifrance
   (loi du 6 juillet 1989, art. 6 et 17-1) et service-public (F16096, F2042). Un
   assouplissement est en discussion au Parlement (THO-177) : ce test DOIT tomber le
   jour où l'on corrige SF_DPE, et se corriger avec lui, source en main.

   Ce que ces gardes empêchent :
   · annoncer une interdiction fausse, ou la mauvaise date outre-mer ;
   · dire « valable » d'un DPE d'avant la réforme de 2021 ;
   · laisser passer « vérifié sur le DPE » sans sa classe, sa date et son numéro :
     c'est ce qui autorisera une hausse de loyer (THO-12) ;
   · mêler deux diagnostics dans une même fiche ;
   · proposer ou envoyer quoi que ce soit avant que la base ne le connaisse. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { charger, injecter, lire } = require('./charger-app');

const LE = (a, m, j) => new Date(a, m - 1, j, 12);
const NOEL = LE(2026, 12, 24);
const plat = s => String(s).replace(/[\u00a0\u202f]/g, ' ').replace(/’/g, "'");
const json = x => JSON.parse(JSON.stringify(x));

// Une base qui connaît le DPE, ou pas encore.
const COLONNES = { adresse: null, etage: null, dpe_classe: null, ges_classe: null, dpe_date: null, dpe_numero: null, dpe_depense_min: null,
  dpe_depense_max: null, dpe_prix_energie: null, dpe_origine: null, dpe_non_soumis: null };
const BIEN = { id: 'b1', titre: 'T2 Lyon', ville: 'Lyon', code_postal: '69003', type_bien: 'T2', statut: 'Renseignements Web', frais_agence_inclus: null };
function app({ bien = { ...BIEN, ...COLONNES }, maintenant = NOEL } = {}) {
  const ctx = charger({ maintenant });
  ctx.notifs = [];
  ctx.showNotif = (m, erreur) => ctx.notifs.push([m, !!erreur]);
  injecter(ctx, { currentUser: { id: 'u1' }, currentProfile: { role: 'user' }, allBiens: [bien], allSCI: [], editingId: null, sciOui: false });
  return ctx;
}

// ─── La loi ────────────────────────────────────────────────────────────────

test('RÈGLE — à partir de quand un logement ne se loue plus, en métropole et outre-mer', () => {
  const ctx = app();
  const dit = (classe, cp) => { const t = ctx.sfDpeLocationTexte(classe, cp); return t && plat(t.fait); };
  assert.equal(dit('G', '69003'), 'Location interdite depuis le 1er janvier 2025');
  assert.equal(dit('F', '69003'), 'Location interdite à partir du 1er janvier 2028');
  assert.equal(dit('E', '69003'), 'Location interdite à partir du 1er janvier 2034');
  for (const c of ['A', 'B', 'C', 'D']) assert.equal(dit(c, '69003'), null, `aucune date pour la classe ${c}`);
  // Guadeloupe, Martinique, Guyane, La Réunion, Mayotte : un autre calendrier, sans la classe E.
  for (const cp of ['97110', '97200', '97300', '97400', '97600']) {
    assert.deepEqual([dit('G', cp), dit('F', cp), dit('E', cp)],
      ['Location interdite à partir du 1er janvier 2028', 'Location interdite à partir du 1er janvier 2031', null], cp);
  }
  assert.equal(dit('G', '20000'), 'Location interdite depuis le 1er janvier 2025', 'la Corse suit la métropole');
  // Saint-Martin, Saint-Barthélemy, Nouvelle-Calédonie : la loi ne les nomme pas, on ne dit rien.
  for (const cp of ['97150', '97133', '98800', '97500']) assert.equal(dit('G', cp), null, cp);
  assert.match(plat(ctx.sfDpeLoiHtml('G', '97150')), /ne sont pas suivies par Stonefolio/);
  // Sans code postal, on dit de quel calendrier on parle.
  assert.equal(dit('G', ''), 'Location interdite en métropole depuis le 1er janvier 2025');
});

test('l\'interdiction suit le jour : à venir la veille, en vigueur le jour même', () => {
  const dit = (jour, classe) => plat(app({ maintenant: jour }).sfDpeLocationTexte(classe, '69003').fait);
  assert.equal(dit(LE(2027, 12, 31), 'F'), 'Location interdite à partir du 1er janvier 2028');
  assert.equal(dit(LE(2028, 1, 1), 'F'), 'Location interdite depuis le 1er janvier 2028');
  assert.match(plat(app({ maintenant: LE(2028, 1, 1) }).sfDpeLocationTexte('F', '69003').detail), /ne peut plus être signé, renouvelé ni reconduit/);
  assert.match(plat(app().sfDpeLocationTexte('F', '69003').detail), /ne pourra plus être signé, renouvelé ni reconduit/);
});

test('RÈGLE — chaque affirmation cite sa source et le jour où elle a été vérifiée', () => {
  const ctx = app(), R = lire(ctx, 'SF_DPE');
  assert.equal(R.verifie, '2026-12-24', 'règles relues : mettez aussi à jour les dates figées dans ce fichier');
  for (const c of ['A', 'E', 'F', 'G']) {
    const html = plat(ctx.sfDpeLoiHtml(c, '69003'));
    assert.match(html, /sf-source[^>]*>Source : <a href="https:\/\/www\.legifrance\.gouv\.fr\/[^"]+"[^>]*>loi du 6 juillet 1989, article 6<\/a>, vérifiée le 24 décembre 2026/, c);
  }
  assert.match(plat(ctx.sfDpeLoiHtml('D', '69003')), /ne prévoit pas d'interdiction de louer pour cette classe/);
  assert.equal(ctx.sfDpeLoiHtml('', '69003'), '');
  assert.equal(ctx.sfDpeLoiHtml('<img>', '69003'), '', 'une classe inconnue ne s\'affiche pas');
  // La hausse de loyer (THO-12) : mêmes classes, deux dates de départ.
  assert.deepEqual(json(R.gel), { classes: ['F', 'G'], metropole: '2022-08-24', outremer: '2024-07-01' });
  // Une seule écriture de ces dates dans l'application.
  const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const d of ['2025-01-01', '2028-01-01', '2031-01-01', '2034-01-01']) assert.ok(src.split(`'${d}'`).length - 1 <= 2 && src.includes(`'${d}'`), `${d} recopiée hors de SF_DPE`);
});

test('RÈGLE — un DPE vaut dix ans, sauf ceux d\'avant juillet 2021, déjà périmés', () => {
  const ctx = app(), v = d => json(ctx.sfDpeValidite(d));
  assert.deepEqual(v('2025-05-30'), { jusquau: '2035-05-30', fini: '2035-05-31', valable: true });
  assert.deepEqual(v('2021-07-01'), { jusquau: '2031-07-01', fini: '2031-07-02', valable: true });
  assert.deepEqual(v('2021-06-30'), { jusquau: '2024-12-31', fini: '2025-01-01', valable: false });
  assert.deepEqual(v('2017-12-31'), { jusquau: '2022-12-31', fini: '2023-01-01', valable: false });
  assert.deepEqual(v('2010-03-15'), { jusquau: '2020-03-15', fini: '2020-03-16', valable: false }, 'dix ans d\'abord');
  assert.equal(v('2024-02-29').jusquau, '2034-02-28', 'un 29 février');
  for (const d of [null, '', '0002-05-01', '2025-02-31', '2027-01-01', '2005-01-01', 'x']) assert.equal(v(d), null, String(d));
  assert.equal(json(app({ maintenant: LE(2035, 5, 30) }).sfDpeValidite('2025-05-30')).valable, true, 'le dernier jour compte');
  assert.equal(json(app({ maintenant: LE(2035, 5, 31) }).sfDpeValidite('2025-05-30')).valable, false);
});

test('le numéro ADEME et l\'étage se lisent comme on les écrit', () => {
  const ctx = app();
  assert.deepEqual(['2375E1234567A', ' 2375 e 1234 567 a ', '242AE1234567B', ''].map(ctx.sfDpeNumero), ['2375E1234567A', '2375E1234567A', '242AE1234567B', null]);
  for (const n of ['2375E123456A', '2375E12345678', 'E2375E1234567A', '12345']) assert.ok(Number.isNaN(ctx.sfDpeNumero(n)), n);
  assert.deepEqual(['2', '2e', '3ème étage', '1er', 'RDC', 'Rez-de-chaussée', '-1', '', '0'].map(ctx.sfLireEtage), [2, 2, 3, 1, 0, 0, -1, null, 0]);
  for (const n of ['haut', '200', '2/5']) assert.ok(Number.isNaN(ctx.sfLireEtage(n)), n);
  assert.deepEqual([0, 1, 2, -1, null, ''].map(ctx.sfEtageTexte), ['Rez-de-chaussée', '1er étage', '2e étage', 'Sous-sol', '', '']);
});

// ─── Le formulaire ─────────────────────────────────────────────────────────

function formulaire(ctx, valeurs = {}) {
  const els = {};
  const fabrique = (id, value) => (els[id] = { id, value, hidden: false, checked: value === true, textContent: '', innerHTML: '', className: '', dataset: {}, style: {}, tagName: 'INPUT',
    classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, setAttribute() {}, removeAttribute() {}, closest: () => null, focus() {}, scrollIntoView() {} });
  for (const id of ['f-dpe', 'f-ges', 'f-dpe-date', 'f-dpe-numero', 'f-dpe-min', 'f-dpe-max', 'f-dpe-prix', 'f-etage', 'f-adresse']) fabrique(id, '');
  fabrique('f-dpe-verifie', false);
  for (const [id, v] of Object.entries(valeurs)) fabrique(id, v);
  ctx.document.getElementById = id => els[id] || null;
  return els;
}
const VERIFIE = { 'f-dpe': 'D', 'f-ges': 'B', 'f-dpe-date': '2023-06-11', 'f-dpe-numero': '2369 E 0000000 A', 'f-dpe-min': '970', 'f-dpe-max': '1 380', 'f-dpe-prix': '2021', 'f-etage': '2e', 'f-dpe-verifie': true };

test('la fiche garde ce qui est saisi, et dit ce que vaut la classe', () => {
  const ctx = app();
  formulaire(ctx, VERIFIE);
  assert.deepEqual(json(ctx.sfnDpe()), { adresse: null, etage: 2, dpe_classe: 'D', dpe_non_soumis: null, ges_classe: 'B', dpe_date: '2023-06-11', dpe_numero: '2369E0000000A',
    dpe_depense_min: 970, dpe_depense_max: 1380, dpe_prix_energie: '2021', dpe_origine: 'dpe' });
  assert.deepEqual(json(ctx.sfnDpeErreurs()), []);
  // Lue dans une annonce et pas retouchée ; puis saisie sans qu'on sache d'où.
  const els = formulaire(ctx, { 'f-dpe': 'F' });
  els['f-dpe'].dataset.origine = 'annonce';
  assert.equal(ctx.sfnDpe().dpe_origine, 'annonce');
  ctx.sfnMaj = () => {};
  ctx.sfnSaisie({ target: els['f-dpe'], type: 'change' });
  assert.equal(ctx.sfnDpe().dpe_origine, null, 'une classe retouchée n\'est plus celle de l\'annonce');
  // Un seul montant de dépenses vaut des deux côtés ; l'étage 0 n'est pas « rien ».
  formulaire(ctx, { 'f-dpe': 'C', 'f-dpe-max': '1 870', 'f-etage': 'RDC' });
  assert.deepEqual([ctx.sfnDpe().dpe_depense_min, ctx.sfnDpe().dpe_depense_max, ctx.sfnDpe().etage], [1870, 1870, 0]);
  // Sans classe, rien n'a d'origine.
  formulaire(ctx, { 'f-dpe-date': '2023-06-11', 'f-dpe-verifie': false });
  assert.equal(ctx.sfnDpe().dpe_origine, null);
});

test('RÈGLE — un logement « non soumis » n\'a ni classe, ni date, ni numéro, et ne se dit jamais vérifié tout seul', () => {
  const ctx = app();
  const els = formulaire(ctx, { ...VERIFIE, 'f-dpe': 'NS', 'f-dpe-numero': 'illisible' });
  const d = json(ctx.sfnDpe());
  assert.deepEqual([d.dpe_non_soumis, d.dpe_classe, d.ges_classe, d.dpe_date, d.dpe_numero, d.dpe_depense_min, d.dpe_depense_max, d.dpe_prix_energie], [true, null, null, null, null, null, null, null],
    'la base refuserait toute la fiche');
  assert.equal(d.etage, 2, 'l\'étage reste');
  assert.equal(d.dpe_origine, null, 'une ancienne coche « Vérifié », cachée, ne vaut rien ici');
  assert.deepEqual(json(ctx.sfnDpeErreurs()), [], 'un champ caché ne bloque pas l\'enregistrement');
  els['f-dpe'].dataset.origine = 'annonce';
  assert.equal(ctx.sfnDpe().dpe_origine, 'annonce');
});

test('RÈGLE — « Vérifié sur le DPE » exige la classe, la date et le numéro', () => {
  const ctx = app(), erreurs = v => { formulaire(ctx, { ...VERIFIE, ...v }); return json(ctx.sfnDpeErreurs()).map(e => e[0]); };
  assert.deepEqual(erreurs({}), [], 'témoin');
  assert.deepEqual(erreurs({ 'f-dpe': '' }), ['f-dpe']);
  assert.deepEqual(erreurs({ 'f-dpe-date': '' }), ['f-dpe-date']);
  assert.deepEqual(erreurs({ 'f-dpe-numero': '' }), ['f-dpe-numero']);
  // Sans la coche, ces champs restent facultatifs.
  assert.deepEqual(erreurs({ 'f-dpe-verifie': false, 'f-dpe-date': '', 'f-dpe-numero': '' }), []);
  // Et ce qui est écrit doit se lire.
  assert.deepEqual(erreurs({ 'f-dpe-numero': '1234' }), ['f-dpe-numero']);
  assert.deepEqual(erreurs({ 'f-dpe-date': '2027-01-15' }), ['f-dpe-date'], 'un DPE ne se fait pas demain');
  assert.deepEqual(erreurs({ 'f-dpe-min': '1 500', 'f-dpe-max': '900' }), ['f-dpe-max']);
  assert.deepEqual(erreurs({ 'f-etage': 'haut' }), ['f-etage']);
  // Une date en cours de frappe n'est pas une date.
  const els = formulaire(ctx, { ...VERIFIE, 'f-dpe-date': '' });
  els['f-dpe-date'].validity = { badInput: true };
  assert.deepEqual(json(ctx.sfnDpeErreurs()), [['f-dpe-date', 'Cette date est incomplète.']]);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8'), /function sfnValider\(\) \{[\s\S]{0,900}erreurs\.push\(\.\.\.sfnDpeErreurs\(\)\);/, 'le formulaire ne vérifie plus le DPE avant d\'enregistrer');
});

// ─── Avant et après le script ──────────────────────────────────────────────

const rendu = async (ctx, bien) => {
  const el = { innerHTML: '', querySelector: () => ({ addEventListener() {} }) };
  injecter(ctx, { currentPage: 'nouveau' });
  ctx.loadSCIList = async () => {};
  ctx.sfnMaj = () => {}; ctx.refreshBienPhotos = () => {}; ctx.refreshBienDocs = () => {};
  await ctx.renderNouveau(el, bien, 'biens');
  return el.innerHTML;
};

test('avant le script, rien ne se propose et rien n\'est envoyé ; après, tout', async () => {
  for (const [bien, connu] of [[{ ...BIEN }, false], [{ ...BIEN, ...COLONNES }, true]]) {
    const ctx = app({ bien });
    assert.equal(ctx.sfBiensV120(), connu);
    const html = await rendu(ctx, null);
    assert.equal(/id="f-dpe"/.test(html), connu, 'la section du formulaire');
    assert.equal(ctx.sfDpeBlocHtml(bien) !== '', connu, 'le bloc de la fiche');
    const vraie = app({ bien });
    formulaire(vraie, VERIFIE);
    assert.equal('dpe_classe' in vraie.getFormData(), connu, 'une colonne inconnue ferait échouer tout l\'enregistrement');
    assert.equal(Array.from(lire(ctx, 'TI_BIENS').CHAMPS_CONNUS).some(c => c.k === 'dpe_classe'), connu, 'l\'export');
  }
});

test('les valeurs enregistrées reviennent dans le formulaire', async () => {
  const bien = { ...BIEN, ...COLONNES, etage: 0, dpe_classe: 'D', ges_classe: 'B', dpe_date: '2023-06-11', dpe_numero: '2369E0000000A', dpe_origine: 'dpe', adresse: '12 rue "des Lilas"' };
  const html = await rendu(app({ bien }), bien);
  assert.match(html, /id="f-dpe"[\s\S]{0,400}<option value="D" selected>/);
  assert.match(html, /id="f-ges"[\s\S]{0,400}<option value="B" selected>/);
  assert.match(html, /id="f-dpe-date" type="date"[^>]*value="2023-06-11"/);
  assert.match(html, /id="f-dpe-verifie" checked/);
  assert.match(html, /id="f-etage"[^>]*value="RDC"/, 'l\'étage 0 se perdait comme un champ vide');
  assert.match(html, /value="12 rue &quot;des Lilas&quot;"/);
  const ns = { ...BIEN, ...COLONNES, dpe_non_soumis: true };
  assert.match(await rendu(app({ bien: ns }), ns), /<option value="NS" selected>Non soumis au DPE/);
});

// ─── La fiche ──────────────────────────────────────────────────────────────

test('la fiche dit la classe, d\'où elle vient, jusqu\'à quand elle vaut, et ce que la loi en fait', () => {
  const ctx = app(), bloc = o => plat(ctx.sfDpeBlocHtml({ ...BIEN, ...COLONNES, ...o }));
  const f = bloc({ dpe_classe: 'F', ges_classe: 'C', dpe_date: '2025-05-30', dpe_depense_min: 1020, dpe_depense_max: 1430, dpe_prix_energie: '30 mai 2025', dpe_origine: 'annonce' });
  for (const re of [/>F<\/span>énergie/, />C<\/span>climat/, /consommation énergétique excessive/, /30 mai 2025[\s\S]*valable jusqu'au 30 mai 2035/, /1 020 € à 1 430 € par an[\s\S]*prix de l'énergie : 30 mai 2025/,
    /L'annonce[\s\S]*à vérifier sur le DPE/, /Location interdite à partir du 1er janvier 2028/]) assert.match(f, re);
  const verifie = bloc({ dpe_classe: 'D', dpe_date: '2023-06-11', dpe_numero: '2369E0000000A', dpe_origine: 'dpe' });
  assert.match(verifie, /Vérifié sur le DPE[\s\S]*n° 2369E0000000A/);
  assert.match(verifie, /climat non renseigné/);
  assert.doesNotMatch(verifie, /excessive|à vérifier/);
  assert.match(bloc({ dpe_classe: 'E', dpe_date: '2020-03-02' }), /n'est plus valable depuis le 1er janvier 2025/);
  assert.match(bloc({ dpe_classe: 'E' }), /Votre saisie[\s\S]*à vérifier sur le DPE/);
  // Non soumis : une réponse, pas un manque ; celle d'une annonce se vérifie.
  assert.match(bloc({ dpe_non_soumis: true }), /Non soumis au DPE/);
  assert.doesNotMatch(bloc({ dpe_non_soumis: true }), /annonce/);
  assert.match(bloc({ dpe_non_soumis: true, dpe_origine: 'annonce' }), /d'après l'annonce, à vérifier/);
  // Rien : un état vide complet, avec son action.
  assert.match(bloc({}), /Aucune classe énergie[\s\S]*sfAllerDpe\([\s\S]*Renseigner le DPE/);
  assert.equal(ctx.sfDpeBlocHtml({ ...BIEN, ...COLONNES, type_bien: 'Parking' }), '', 'un parking n\'a pas de DPE');
  // Ce qui vient de la base s'échappe.
  const piege = '"><img src=x onerror=1>';
  assert.doesNotMatch(ctx.sfDpeBlocHtml({ ...BIEN, ...COLONNES, dpe_classe: 'F', ges_classe: piege, dpe_numero: piege, dpe_prix_energie: piege, dpe_depense_min: 900 }), /<img/);
});

test('l\'export dit « Non soumis », et la date comme en France', () => {
  const ctx = app(), champ = k => lire(ctx, 'TI_BIENS').champ(k);
  assert.equal(ctx.tiCsvChamp({ dpe_non_soumis: true }, champ('dpe_classe')), 'Non soumis');
  assert.equal(ctx.tiCsvChamp({ dpe_classe: 'E' }, champ('dpe_classe')), 'E');
  assert.equal(ctx.tiCsvChamp({ dpe_date: '2025-05-30' }, champ('dpe_date')), '30/05/2025');
  assert.equal(ctx.tiCsvChamp({ etage: 0 }, champ('etage')), 0, 'le rez-de-chaussée n\'est pas une case vide');
  const cles = Array.from(lire(ctx, 'TI_BIENS').CHAMPS, c => c.k);
  assert.equal(cles.at(-1), 'notes', 'les notes restent la dernière colonne');
});

// ─── La visite et la fiche ─────────────────────────────────────────────────

test('la classe relevée en visite se propose à la fiche, sans jamais la remplacer d\'un geste', async () => {
  const essai = async (bien, reponse = true) => {
    const b = { ...BIEN, ...COLONNES, ...bien }, ctx = app({ bien: b }), questions = [], ecrits = [], menes = [];
    ctx.sfConfirmer = async q => { questions.push(plat(q.question)); return reponse; };
    ctx.sfAllerDpe = id => menes.push(id);
    const rendu = { eq: () => rendu, select: async () => ({ data: [{ id: 'b1' }], error: null }) };
    lire(ctx, 'db').from = () => ({ update: v => { ecrits.push(json(v)); return rendu; } });
    await ctx.sfcApresEnregistrement({ bien_id: 'b1', type_visite: 'achat', grille: { dpe: 'E' } }, ['dpe'], {});
    return { questions, ecrits, menes, classe: b.dpe_classe };
  };
  assert.deepEqual(await essai({}), { questions: ['Noter la classe E sur la fiche du bien ?'], ecrits: [{ dpe_classe: 'E' }], menes: [], classe: 'E' });
  assert.deepEqual((await essai({}, false)).ecrits, [], 'refusée, rien ne s\'écrit');
  assert.deepEqual(await essai({ dpe_classe: 'D', dpe_origine: 'annonce' }), { questions: ['Votre visite dit E, la fiche dit D.'], ecrits: [], menes: ['b1'], classe: 'D' });
  for (const deja of [{ dpe_classe: 'E' }, { dpe_classe: 'D', dpe_origine: 'dpe' }, { dpe_non_soumis: true, dpe_origine: 'dpe' }]) assert.deepEqual((await essai(deja)).questions, [], JSON.stringify(deja));
});

// ─── Le script SQL ─────────────────────────────────────────────────────────

test('le script : les mêmes classes et le même numéro que l\'application, tout ou rien, aucune ligne touchée', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase/sql/MIGRATION-DPE-ET-REVISION.sql'), 'utf8');
  const code = sql.replace(/^\s*--.*$/gm, ''), R = lire(app(), 'SF_DPE');
  for (const c of ['dpe_classe', 'ges_classe']) {
    const liste = [...new RegExp(`${c} = any \\(array\\[([^\\]]+)\\]`).exec(code)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
    assert.deepEqual(liste, Array.from(R.classes), c);
  }
  const format = new RegExp(/dpe_numero ~ '([^']+)'/.exec(code)[1]);
  for (const n of ['2375E1234567A', '242AE1234567B', '2375E123456A', '2375e1234567a', '']) assert.equal(format.test(n), R.numero.test(n), n);
  // Chaque colonne que le formulaire envoie existe dans le script, et l'inverse.
  const ctx = app();
  formulaire(ctx, VERIFIE);
  const bloc = /alter table public\.biens\s+add column[\s\S]*?;/.exec(code)[0];
  assert.deepEqual([...bloc.matchAll(/add column if not exists (\w+)/g)].map(m => m[1]).sort(), Object.keys(json(ctx.sfnDpe())).sort());
  assert.match(code, /^\s*begin;[\s\S]*commit;\s*$/i);
  assert.doesNotMatch(code, /\b(?:update|delete|truncate|insert|drop table|drop column)\b/i);
  assert.match(code, /biens_dpe_verifie_complet[\s\S]{0,260}dpe_classe is not null and dpe_date is not null and dpe_numero is not null/, '« vérifié » autorise une hausse de loyer : la base l\'exige aussi');
});
