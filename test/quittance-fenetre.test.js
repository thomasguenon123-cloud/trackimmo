/* LA FENÊTRE DES QUITTANCES ET L'ARCHIVE (THO-13 et THO-181, v=126).
   Ces gardes empêchent : un mois payé qui ne proposerait rien, ou un mois impayé qui proposerait une
   quittance ; un document tiré d'un pointage périmé ; un PDF sans sa ligne, ou une ligne sans son PDF ;
   deux quittances pour un même mois ; un fichier changé remis au locataire ; un e-mail sans son
   accord ; un fichier effacé avant la ligne qui le désigne. Le faux Supabase est celui du banc, avec
   les règles de MIGRATION-DOCUMENTS-BAIL.sql. Validées PAR MUTATION le 25/12/2026. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash, webcrypto } = require('node:crypto');
const { charger, injecter, lire } = require('./charger-app.js');

const FAUX = fs.readFileSync(path.join(__dirname, '../banc/faux-supabase.js'), 'utf8'), SOURCE = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const json = x => JSON.parse(JSON.stringify(x));
const espaces = t => String(t).replace(/[\u00A0\u202F]/g, ' ');
const net = h => espaces(String(h).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const PDF = '%PDF-1.7 un vrai document';
const empreinte = t => createHash('sha256').update(t).digest('hex');

const LOC = { id: 'l', user_id: 'u1', prenom: 'Sacha', nom: 'Exemple', email: 'sacha@exemple.fr', bien_id: 'b', statut: 'Actif', type_bail: 'Vide', date_entree: '2025-07-20', date_sortie: null, quittance_email_le: null, documents: [] };
const BIEN = { id: 'b', user_id: 'u1', titre: 'T2 Anzin', adresse: '12 rue des Lilas', code_postal: '59410', ville: 'Anzin', mode_detention: 'propre', sci_id: null };
const loyer = (mois, plus = {}) => ({ id: 'm' + mois, user_id: 'u1', bien_id: 'b', locataire_id: 'l', annee: 2026, mois, loyer_du: 600, charges_dues: 60, statut: 'Payé', montant_encaisse: 600, charges_encaissees: 60, date_encaissement: `2026-${String(mois).padStart(2, '0')}-05`, ...plus });

/* L'application, sur une base qui vit. `tables` : ce qu'on y change. Le journal garde l'ordre des
   écritures, des fichiers et des messages. */
function monter({ tables = {}, prefs = {}, banc = {} } = {}) {
  const app = charger({ maintenant: new Date('2026-12-25T12:00:00') }), journal = [], ouvert = { contains: () => true, add() {}, remove() {}, toggle() {} };
  Object.assign(app, { crypto: webcrypto, Blob, File, URL: { createObjectURL: () => 'blob:lien', revokeObjectURL() {} }, Uint8Array, setTimeout: (f, ms) => ms > 50 ? 0 : setTimeout(f, ms) });
  app.__BANC = { vivante: true, prefs: { user_id: 'u1', adresse_bailleur: '3 rue des Iris, 59000 Lille', ...prefs },
    tables: json({ locataires: [LOC], biens: [BIEN], sci: [], loyers_mensuels: [loyer(11)], documents_bail: [], ...tables }), ...banc };
  vm.runInContext(FAUX, app);
  const db = lire(app, 'db'), faux = app.supabase.createClient(), espace = faux.storage.from();
  db.from = t => { const q = faux.from(t); for (const op of ['insert', 'update', 'delete', 'upsert']) { const f = q[op]; q[op] = (...a) => { journal.push(`${op} ${t}`); return f(...a); }; } return q; };
  db.storage = { from: seau => ({ ...espace, upload: (c, ...a) => { journal.push(`envoi ${seau} ${c}`); return espace.upload(c, ...a); }, remove: c => { journal.push(`efface ${Array.from(c).join(' ')}`); return espace.remove(c); } }) };
  const messages = [], remis = [];
  Object.assign(app, { showNotif: (t, e) => messages.push([espaces(t), !!e]), openModal() {}, closeModal() {}, sfTelechargerFichier: (n, b) => remis.push([n, b]), sfCourrierPdf: async () => new Blob([PDF], { type: 'application/pdf' }), sfConfirmer: async q => { messages.push(['? ' + espaces(q.question), !!q.danger]); return app.__oui !== false; } });
  injecter(app, { currentUser: { id: 'u1' }, currentProfile: { first_name: 'Alex', last_name: 'Modèle' }, userPrefs: app.__BANC.prefs, allLocataires: json(app.__BANC.tables.locataires), allBiens: json(app.__BANC.tables.biens), allLoyers: json(app.__BANC.tables.loyers_mensuels), currentPage: 'locataires' });
  app.document.getElementById = id => id === 'modal-detail' ? { classList: ouvert, dataset: {}, querySelector: () => null } : null;
  const t = app.__BANC.tables;
  return { app, t, journal, messages, remis, fichiers: () => app.__BANC_FICHIERS, r: () => lire(app, 'sfQuit'),
    ouvrir: (opts = {}) => app.sfQuitDemarrer('l', opts), mois: () => app.sfQuitVueMois(), preparer: () => app.sfQuitVuePreparer(), document: () => app.sfQuitVueDocument(), docs: () => t.documents_bail = app.__BANC.tables.documents_bail };
}
// Un mois préparé, ses deux réponses données : prêt à enregistrer.
async function pret(m, cle = '2026-11') {
  await m.ouvrir({ cle });
  // Une réponse reprise est déjà donnée : la toucher la retirerait.
  for (const q of ['aide', 'conv']) if (m.r().rep?.[q] === null) m.app.sfQuitRepondre(q, false);
}
async function enregistre(m, cle) { await pret(m, cle); await m.app.sfQuitEnregistrer(); assert.equal(m.r().vue, 'document', JSON.stringify(m.messages)); }

test('chaque mois dit ce qu’il permet, le dernier d’abord ; l’avenir et ce qui n’est pas dû n’y sont pas', async () => {
  const m = monter({ tables: { loyers_mensuels: [loyer(11), loyer(10, { statut: 'Partiel', montant_encaisse: 400, charges_encaissees: 0 }), loyer(9, { charges_encaissees: null }), loyer(8, { statut: 'Partiel', montant_encaisse: 660, charges_encaissees: 0 }),
    loyer(7, { date_encaissement: null }), loyer(6, { montant_encaisse: 590 }), loyer(12, { statut: 'En attente', montant_encaisse: null, charges_encaissees: null, date_encaissement: null }),
    loyer(5, { loyer_du: 0, charges_dues: 0 }), { ...loyer(1, { statut: 'En attente', montant_encaisse: null, charges_encaissees: null, date_encaissement: null }), id: 'futur', annee: 2027 }, { ...loyer(1), id: 'avant', annee: 2025 }] } });
  await m.ouvrir();
  const lignes = m.mois().corps.match(/<li class="qt-mois">[\s\S]*?<\/li>/g).map(net);
  assert.deepEqual(lignes, ['Décembre 2026 Aucun paiement pointé. Pointer', 'Novembre 2026 660,00 € reçus · 5 novembre 2026 Préparer la quittance', 'Octobre 2026 400,00 € reçus sur 660,00 € · 5 octobre 2026 Préparer le reçu',
    'Septembre 2026 Il manque les charges reçues. Pointer', 'Août 2026 Le total y est, mais mal réparti entre le loyer et les charges. Pointer', 'Juillet 2026 Il manque la date du paiement. Pointer', 'Juin 2026 Les montants pointés ne disent pas tout ce qui a été reçu. Pointer']);
});

test('chaque refus et chaque question ont leur phrase', () => {
  const { app } = monter(), q = lire(app, 'SF_QUITTANCE'), attendus = [...q.refus, ...q.questions];
  assert.ok(attendus.length >= 9, 'témoin');
  assert.deepEqual(Object.keys(q.dits).sort(), attendus.sort());
  for (const [cle, dit] of Object.entries(q.dits)) assert.match(dit, /^[A-ZÀ-Ü].{15,}\.$/, cle);
});

test('un mois que deux locataires se partagent : rien ne s’attribue au hasard', async () => {
  const autre = { ...LOC, id: 'x', nom: 'Autre', date_entree: '2025-01-01', date_sortie: '2026-11-10' };
  const dit = async ligne => {
    const m = monter({ tables: { locataires: [autre, { ...LOC, date_entree: '2026-11-15' }], loyers_mensuels: [ligne] } });
    await m.ouvrir();
    return net(m.mois().corps);
  };
  for (const ligne of [loyer(11, { locataire_id: 'x' }), loyer(11, { locataire_id: null }), loyer(11, { charges_encaissees: null })]) {
    const t = await dit(ligne);
    assert.match(t, /partagé avec un autre locataire : Stonefolio ne garde qu’un loyer par mois et par bien\./);
    assert.doesNotMatch(t, /Préparer|Pointer/);
  }
  assert.match(await dit(loyer(11)), /Préparer la quittance/, 'pointé à son nom, il est à lui');
  // Présents tous les deux le mois entier : sans nom, le loyer n'est ni au premier trouvé, ni au second.
  for (const id of ['l', 'x']) {
    const m = monter({ tables: { locataires: [{ ...autre, date_sortie: null }, LOC], loyers_mensuels: [loyer(11, { locataire_id: null }), loyer(10), loyer(9, { locataire_id: 'x' })] } });
    await m.app.sfQuitDemarrer(id);
    const t = net(m.mois().corps);
    assert.match(t, /Novembre 2026 Ce mois est partagé/, id);
    assert.equal((t.match(/Préparer la quittance/g) || []).length, 1, `${id} : le mois à son nom, et lui seul`);
  }
  // Ni le locataire d'un autre bien, ni un ancien parti avant ne partagent ce mois : sans nom, il est à lui.
  for (const ailleurs of [{ ...autre, bien_id: 'b2', date_sortie: null }, { ...autre, date_sortie: '2026-10-31' }]) {
    const m = monter({ tables: { locataires: [LOC, ailleurs], loyers_mensuels: [loyer(11, { locataire_id: null })] } });
    await m.ouvrir();
    assert.match(net(m.mois().corps), /Préparer la quittance/);
  }
  // À son nom mais pas encore pointé : « Pointer » ne le retirerait pas à celui qu'il porte.
  const m = monter({ tables: { locataires: [{ ...autre, date_sortie: null }, LOC], loyers_mensuels: [loyer(11, { charges_encaissees: null })] } });
  await m.app.sfQuitDemarrer('l');
  assert.doesNotMatch(net(m.mois().corps), /Pointer/);
});

test('les mois du locataire précédent ne sont pas dans la fenêtre du suivant', async () => {
  const m = monter({ tables: { locataires: [{ ...LOC, id: 'x', nom: 'Autre', date_entree: '2024-01-01', date_sortie: '2026-08-31' }, { ...LOC, date_entree: '2026-10-01' }],
    loyers_mensuels: [loyer(11), loyer(10), loyer(9, { locataire_id: null, statut: 'En attente', montant_encaisse: null }), loyer(8, { locataire_id: 'x' }), loyer(7, { locataire_id: 'x' })] } });
  const mois = async id => { await m.app.sfQuitDemarrer(id); return Array.from(m.mois().corps.matchAll(/qt-mois__t">(\S+ \d{4})/g), x => x[1]); };
  assert.deepEqual([await mois('l'), await mois('x')], [['Novembre 2026', 'Octobre 2026'], ['Août 2026', 'Juillet 2026']]);
});

test('douze mois, puis les autres à la demande ; sans loyer ni bien, un chemin', async () => {
  const m = monter({ tables: { locataires: [{ ...LOC, date_entree: '2025-01-01' }], loyers_mensuels: Array.from({ length: 18 }, (_, i) => ({ ...loyer(i % 12 + 1), id: 'k' + i, annee: i < 12 ? 2025 : 2026, date_encaissement: `${i < 12 ? 2025 : 2026}-${String(i % 12 + 1).padStart(2, '0')}-05` })) } });
  await m.ouvrir();
  const compte = () => (m.mois().corps.match(/<li class="qt-mois">/g) || []).length;
  assert.equal(compte(), 12);
  assert.match(m.mois().corps, /Voir les mois précédents/);
  m.r().tout = true;
  assert.equal(compte(), 18);
  assert.doesNotMatch(m.mois().corps, /Voir les mois précédents/);
  const vide = monter({ tables: { loyers_mensuels: [] } }); await vide.ouvrir();
  assert.match(net(vide.mois().corps), /Aucun loyer inscrit pour ce bail/);
  assert.match(vide.mois().pied, /sfAllerPointer\(\)/);
});

test('cette quittance vaut pour un logement loué vide, meublé ou en bail mobilité : ailleurs, on le dit', async () => {
  const cas = async (loc, bien = {}, docs = []) => { const m = monter({ tables: { locataires: [{ ...LOC, ...loc }], biens: [{ ...BIEN, ...bien }], documents_bail: docs } }); await m.ouvrir(); return m; };
  for (const type_bail of ['Vide', 'Meublé', 'Bail mobilité']) assert.match((await cas({ type_bail })).mois().corps, /Préparer la quittance/, type_bail);
  for (const [loc, bien, dit, champ] of [[{ type_bail: 'Saisonnier' }, {}, /Ce bail suit son contrat[\s\S]*pas pour une location saisonnière\. Source : loi du 6 juillet 1989, articles 2, 25-3 et 25-12/], [{}, { type_bien: 'Parking' }, /Un parking suit son contrat[\s\S]*pas pour un parking loué seul\./],
    [{ type_bail: null }, {}, /Quel est le type de ce bail/, 'loc-type-bail'], [{ date_entree: null }, {}, /Il manque la date d’entrée/, 'loc-date-entree'], [{ bien_id: null }, {}, /rattaché à aucun bien/, 'loc-bien']]) {
    const m = await cas(loc, bien), v = m.mois();
    assert.match(net(v.corps), dit);
    assert.doesNotMatch(v.corps, /Préparer|qt-liste/);
    assert.equal(/sfQuitCompleter\('([\w-]+)'\)/.exec(v.pied)?.[1], champ, 'le chemin pour répondre');
    if (champ) assert.ok(SOURCE.includes(`id="${champ}"`), `${champ} n’est pas dans la fiche du locataire`);
  }
  // Un document déjà fait se retrouve, mais aucun autre ne se prépare.
  const doc = monter(); await enregistre(doc);
  const m = await cas({ type_bail: 'Saisonnier' }, {}, json(doc.docs()));
  assert.match(net(m.mois().corps), /Quittance du 25 décembre 2026/);
  m.t.documents_bail.length = 0; m.r().docs = [json(doc.docs()[0])]; m.r().docs[0].periode_debut = '2026-10-01';
  m.app.sfQuitOuvrir('2026-11');
  assert.match(m.preparer().corps, /Ce bail suit son contrat/);
  assert.doesNotMatch(m.preparer().corps, /qt-aide/);
});

test('revenir : des adresses qu’on corrige au document ; du document à ses mois', async () => {
  const m = monter(); await pret(m);
  m.r().adresses = m.app.sfMentions(m.r().bien, m.r().sci, true);
  assert.match(m.preparer().corps, /value="3 rue des Iris, 59000 Lille"/, 'témoin');
  m.app.sfQuitRetour();
  assert.deepEqual([m.r().vue, m.r().adresses, m.r().rep.aide], ['preparer', null, false], 'les réponses restent');
  m.app.sfQuitRetour();
  assert.equal(m.r().vue, 'mois');
  // Il manque une adresse : pas de document à montrer, on revient aux mois.
  const sans = monter({ prefs: { adresse_bailleur: null } }); await sans.ouvrir({ cle: '2026-11' }); sans.app.sfQuitRetour();
  assert.deepEqual([sans.r().vue, sans.r().adresses], ['mois', null]);
});

test('une lecture refusée se dit et ferme ; jamais une liste vide à la place', async () => {
  const m = monter(), faux = lire(m.app, 'db').from;
  lire(m.app, 'db').from = t => t === 'documents_bail' ? { select() { return this; }, eq() { return this; }, in() { return this; }, order() { return this; }, then: ok => ok({ data: null, error: { message: 'refus' } }) } : faux(t);
  await m.ouvrir();
  assert.deepEqual([m.messages.at(-1), m.r()], [['Lecture impossible : refus', true], null]);
});

test('rien ne s’affiche ni ne s’enregistre avant les réponses ; le mois suivant, elles se reprennent', async () => {
  const m = monter({ tables: { loyers_mensuels: [loyer(10), loyer(11)] } });
  await m.ouvrir({ cle: '2026-10' });
  const { corps, pied } = m.preparer();
  assert.match(net(corps), /600,00 € de loyer et 60,00 € de charges\. Dernier versement : 5 octobre 2026 \.[\s\S]*une partie de ces 660,00 €[\s\S]*Ce logement est-il conventionné/);
  assert.doesNotMatch(corps, /qt-doc|aria-pressed="true"/);
  assert.match(pied, /id="qt-ok"[^>]*disabled/);
  await m.app.sfQuitEnregistrer();
  assert.deepEqual(m.journal, []);
  m.app.sfQuitRepondre('aide', false); m.app.sfQuitRepondre('conv', true);
  assert.match(m.preparer().corps, /id="qt-max"[\s\S]*id="qt-acc"/);
  Object.assign(m.r().rep, { maxTexte: '700', accTexte: '40' });
  assert.match(m.preparer().corps, /id="qt-doc"/);
  assert.match(m.preparer().corps, /l’assurance<\/b>[\s\S]*article\u00A07\)[\s\S]*article\u00A023-1\)[\s\S]*ajoutez-les à la main/, 'ce que Stonefolio ne distingue pas se dit');
  assert.doesNotMatch(m.preparer().corps, /dépasse ce maximum/);
  m.r().rep.maxTexte = '70'; assert.match(net(m.preparer().corps), /Le loyer de ce mois dépasse ce maximum/); m.r().rep.maxTexte = '700';
  assert.doesNotMatch(m.preparer().pied, /id="qt-ok"[^>]*disabled/);
  await m.app.sfQuitEnregistrer();
  m.app.sfQuitOuvrir('2026-11');
  assert.deepEqual(json(m.r().rep), { aide: false, aideTexte: '', conv: true, maxTexte: '700', accTexte: '40', vus: {}, repris: { conv: '2026-10', aide: '2026-10' } });
  m.app.sfQuitRepondre('conv', true);
  assert.equal(m.r().rep.conv, null, 'toucher le choix retenu le retire');
});

/* THO-190 (v=127) : le « Non » à l'aide se reprend de la dernière quittance. Une aide tue ferait signer
   une somme que le locataire n'a pas versée : la reprise se voit, se change, et ne vaut que là où elle
   est sûre. Partout ailleurs, la question se pose. */
const REPRIS = /id="qt-aide-non" aria-pressed="true"[\s\S]*id="qt-aide-repris">Réponse reprise de la quittance d’octobre 2026\.</;
const aidee = async (m, cle, montant) => { await m.ouvrir({ cle }); if (m.r().rep.aide !== true) m.app.sfQuitRepondre('aide', true); m.r().rep.aideTexte = montant; if (m.r().rep.conv === null) m.app.sfQuitRepondre('conv', false);
  await m.app.sfQuitEnregistrer(); assert.equal(m.r().vue, 'document', JSON.stringify(m.messages)); };

test('« Non » à l’aide : repris de la dernière quittance, dit à l’écran, et il se change', async () => {
  const m = monter({ tables: { loyers_mensuels: [loyer(10), loyer(11)] } });
  await m.ouvrir({ cle: '2026-10' }); assert.doesNotMatch(m.preparer().corps, /repris/, 'témoin : une première quittance n’a rien à reprendre');
  await enregistre(m, '2026-10');
  const ecrit = m.journal.length;
  await m.ouvrir({ cle: '2026-11' });
  const { corps, pied } = m.preparer();
  assert.match(corps, REPRIS);
  assert.match(corps, /aria-labelledby="qt-aide-q" aria-describedby="qt-aide-repris"/, 'un lecteur d’écran l’apprend avec la question');
  assert.match(corps, /id="qt-conv-repris">Réponse reprise de la quittance d’octobre 2026\./);
  assert.match(corps, /id="qt-doc"/, 'le document est prêt');
  assert.doesNotMatch(pied, /id="qt-ok"[^>]*disabled/);
  assert.equal(m.journal.length, ecrit, 'et rien n’est écrit avant « Enregistrer »');
  // Le « ? » dit pourquoi c'est sûr, avec ses articles, et ce qui peut le rendre faux.
  assert.match(net(corps), /Sans demande de votre part, elle va en principe au locataire \(code de la construction et de l’habitation, articles L842-1 et D832-2\) ; des impayés, un surendettement ou au moins dix logements conventionnés peuvent changer la règle\. Un « Non » se reprend d’une quittance à l’autre, sauf si ce mois a déjà eu un reçu ; un « Oui » se redemande chaque mois\./);
  assert.doesNotMatch(net(corps), /reste à recevoir/);
  // « Oui » : la mention s'en va, et le document attend le montant.
  m.app.sfQuitRepondre('aide', true);
  assert.doesNotMatch(m.preparer().corps, /qt-aide-repris|id="qt-doc"/);
  assert.match(m.preparer().corps, /qt-conv-repris/, 'l’autre réponse garde la sienne');
  m.r().rep.aideTexte = '215,40'; assert.match(net(m.preparer().corps), /Somme versée par le locataire 444,60 €/);
  // Redonné à la main, « Non » n'est plus une reprise ; touché une seconde fois, il se retire.
  m.app.sfQuitRepondre('aide', false); assert.doesNotMatch(m.preparer().corps, /qt-aide-repris/); assert.equal(m.r().rep.aide, false);
  m.app.sfQuitRepondre('aide', false); assert.equal(m.r().rep.aide, null);
});

test('« Oui » se redemande chaque mois : le montant d’une aide change', async () => {
  const m = monter({ tables: { loyers_mensuels: [loyer(10), loyer(11), loyer(12)] } });
  await aidee(m, '2026-10', '215,40');
  await m.ouvrir({ cle: '2026-11' });
  assert.deepEqual(json([m.r().rep.aide, m.r().rep.aideTexte, m.r().rep.repris]), [null, '', { conv: '2026-10', aide: null }]);
  assert.doesNotMatch(m.preparer().corps, /qt-aide-repris|id="qt-doc"/);
  // Et le « Non » qui suit vaut de nouveau pour le mois d'après.
  await enregistre(m, '2026-11'); await m.ouvrir({ cle: '2026-12' });
  assert.deepEqual(json([m.r().rep.aide, m.r().rep.repris.aide]), [false, '2026-11']);
});

test('la dernière quittance est celle du mois le plus récent, pas la dernière écrite', async () => {
  const mois = { loyers_mensuels: [loyer(9), loyer(11), loyer(12)] };
  // Novembre avec une aide, puis septembre rattrapé, sans : décembre redemande.
  const oui = monter({ tables: mois }); await aidee(oui, '2026-11', '215,40'); await enregistre(oui, '2026-09');
  await oui.ouvrir({ cle: '2026-12' }); assert.equal(oui.r().rep.aide, null);
  // L'inverse : septembre, avec une aide, est rattrapé après novembre, sans.
  const non = monter({ tables: mois }); await enregistre(non, '2026-11'); await aidee(non, '2026-09', '215,40');
  await non.ouvrir({ cle: '2026-12' }); assert.deepEqual(json([non.r().rep.aide, non.r().rep.repris.aide]), [false, '2026-11']);
});

test('un paiement partiel redemande toujours : ce qui manquait peut être l’aide elle-même', async () => {
  const m = monter({ tables: { loyers_mensuels: [loyer(9), loyer(10, { statut: 'Partiel', montant_encaisse: 384.6 }), loyer(11)] } });
  await enregistre(m, '2026-09');
  await m.ouvrir({ cle: '2026-11' }); assert.equal(m.r().rep.aide, false, 'témoin : un mois entier la reprend');
  // Le reçu d'octobre, puis sa quittance quand le reste arrive : la question se pose les deux fois.
  await m.ouvrir({ cle: '2026-10' }); assert.deepEqual([m.r().q.type, m.r().rep.aide], ['recu', null]);
  assert.match(net(m.preparer().corps), /elle va en principe au locataire[\s\S]*elle compte dans ce qui reste à recevoir/); assert.doesNotMatch(net(m.preparer().corps), /se reprend/, 'un reçu ne reprend rien : il ne le promet pas');
  await enregistre(m, '2026-10');
  Object.assign(m.t.loyers_mensuels[1], { statut: 'Payé', montant_encaisse: 600, date_encaissement: '2026-10-20' });
  await m.ouvrir({ cle: '2026-10' }); assert.deepEqual([m.r().q.type, m.r().rep.aide], ['quittance', null]);
  assert.doesNotMatch(m.preparer().corps, /qt-aide-repris|id="qt-doc"/);
  // Un reçu ne dit rien pour le mois d'après : seul, il ne se reprend pas.
  const seul = monter({ tables: { loyers_mensuels: [loyer(10, { statut: 'Partiel', montant_encaisse: 384.6 }), loyer(11)] } });
  await enregistre(seul, '2026-10'); assert.equal(seul.docs()[0].valeurs.aide, 0, 'témoin : ce reçu dit « Non »');
  await seul.ouvrir({ cle: '2026-11' }); assert.equal(seul.r().rep.aide, null);
});

test('le pointage change pendant qu’on prépare : une réponse reprise se rejuge, une réponse donnée se garde', async () => {
  const partiel = { statut: 'Partiel', montant_encaisse: 384.6 }, m = monter({ tables: { loyers_mensuels: [loyer(10), loyer(11)] } });
  await enregistre(m, '2026-10');
  await m.ouvrir({ cle: '2026-11' }); assert.equal(m.r().rep.repris.aide, '2026-10', 'témoin');
  await m.ouvrir({ cle: '2026-11' }); assert.deepEqual(json([m.r().rep.aide, m.r().rep.repris.aide]), [false, '2026-10'], 'rien n’a changé : elle reste, et le dit encore');
  Object.assign(m.t.loyers_mensuels[1], partiel);
  await m.ouvrir({ cle: '2026-11' }); assert.deepEqual(json([m.r().q.type, m.r().rep.aide, m.r().rep.repris.aide]), ['recu', null, null]);
  m.app.sfQuitRepondre('aide', false);
  Object.assign(m.t.loyers_mensuels[1], { montant_encaisse: 400 });
  await m.ouvrir({ cle: '2026-11' }); assert.deepEqual(json([m.r().q.type, m.r().rep.aide]), ['recu', false]);
});

test('une aide que l’archive ne dit pas, ou celle d’un autre locataire, ne se reprend pas', async () => {
  const doc = aide => ({ id: 'd', user_id: 'u1', locataire_id: 'l', bien_id: 'b', type: 'quittance', date_document: '2026-11-01', periode_debut: '2026-10-01', periode_fin: '2026-10-31', modele: 'x', pdf_path: 'u1/d/document.pdf', pdf_empreinte: 'e', valeurs: { type: 'quittance', loyer: 600, charges: 60, total: 660, date_paiement: '2026-10-05', conventionne: false, ...aide } });
  const rep = async aide => { const m = monter({ tables: { documents_bail: [doc(aide)] } }); await m.ouvrir({ cle: '2026-11' }); return m.r().rep.aide; };
  assert.deepEqual([await rep({ aide: 0 }), await rep({}), await rep({ aide: null }), await rep({ aide: 215.4 })], [false, null, null, null]);
  const deux = monter({ tables: { locataires: [LOC, { ...LOC, id: 'x', bien_id: 'b2' }], biens: [BIEN, { ...BIEN, id: 'b2' }], loyers_mensuels: [loyer(10), { ...loyer(11), id: 'x11', bien_id: 'b2', locataire_id: 'x' }] } });
  await enregistre(deux, '2026-10');
  await deux.app.sfQuitDemarrer('x', { cle: '2026-11' });
  assert.deepEqual([deux.r().loc.id, deux.r().vue, deux.r().rep.aide], ['x', 'preparer', null]);
});

test('une erreur de montant reste visible quand le reste se redessine', async () => {
  const m = monter(); await m.ouvrir({ cle: '2026-11' });
  m.app.sfQuitRepondre('aide', true);
  const champ = { id: 'qt-aide', value: '900' };
  m.app.sfQuitSaisir('aide', champ);
  assert.match(m.preparer().corps, /id="qt-aide-err" hidden/, 'pas pendant la frappe');
  m.app.sfQuitSaisir('aide', champ, true);
  m.app.sfQuitRepondre('conv', false);
  assert.match(espaces(m.preparer().corps), /sf-input--invalid" id="qt-aide"[\s\S]*id="qt-aide-err">C’est plus que les 660,00 € pointés/);
});

test('ce qui manque au bailleur se demande avant le document', async () => {
  const sans = monter({ prefs: { adresse_bailleur: null } }); await sans.ouvrir({ cle: '2026-11' });
  assert.match(sans.preparer().corps, /id="rv-ad-bailleur"[\s\S]*oninput="sfQuit\.adresses\.logement = this\.value"/);
  assert.doesNotMatch(sans.preparer().corps, /qt-aide/);
  sans.r().adresses.bailleur = '3 rue des Iris, 59000 Lille';
  await sans.app.sfQuitMentions();
  assert.deepEqual([sans.journal, sans.app.__BANC.prefs.adresse_bailleur], [['update user_preferences'], '3 rue des Iris, 59000 Lille']);
  assert.match(sans.preparer().corps, /qt-aide/);
  const inconnu = monter({ tables: { biens: [{ ...BIEN, mode_detention: null }] } }); await inconnu.ouvrir({ cle: '2026-11' });
  assert.match(inconnu.preparer().corps + inconnu.preparer().pied, /Au nom de qui est ce bien[\s\S]*sfQuitBien\(\)/);
  const sci = monter({ tables: { biens: [{ ...BIEN, mode_detention: 'sci', sci_id: 's' }], sci: [{ id: 's', nom_sci: 'SCI Exemple', siret: '123456789', adresse: '1 rue de l’Exemple, 75001 Paris', greffe_ville: null }] } }); await sci.ouvrir({ cle: '2026-11' });
  assert.match(sci.preparer().corps, /id="rv-ad-greffe"[\s\S]*R123-237/);
});

test('l’archive : la ligne d’abord, puis le fichier, au chemin annoncé, avec son empreinte', async () => {
  const m = monter(); await enregistre(m, '2026-11');
  const [d] = m.docs(), f = m.fichiers();
  assert.deepEqual(m.journal, ['insert documents_bail', `envoi locataires-documents ${d.pdf_path}`]);
  assert.match(d.id, /^[0-9a-f-]{36}$/);
  assert.equal(d.pdf_path, `u1/${d.id}/document.pdf`, 'ni nom ni date dans le nom du fichier');
  assert.ok(d.pdf_path.length - 2 + 36 >= 75, 'la base refuse un chemin plus court');
  assert.equal(d.pdf_empreinte, empreinte(PDF));
  assert.deepEqual([d.type, d.locataire_id, d.bien_id, d.user_id, d.date_document, d.periode_debut, d.periode_fin], ['quittance', 'l', 'b', 'u1', '2026-12-25', '2026-11-01', '2026-11-30']);
  assert.ok(d.modele.length > 0 && d.modele.length <= 80);
  assert.deepEqual([d.valeurs.verse, d.valeurs.date_paiement, d.valeurs.conventionne, d.valeurs.bailleur.nom], [660, '2026-11-05', false, 'Alex Modèle']);
  assert.deepEqual([f[d.pdf_path].type, f[d.pdf_path].cache], ['application/pdf', '0'], 'aucune copie en cache');
  assert.deepEqual(m.messages, [['Quittance enregistrée', false]]);
  for (const modele of Object.values(json(lire(m.app, 'SF_QUITTANCE.modeles')))) assert.ok(modele.length <= 80);
});

test('l’envoi du fichier échoue : la ligne repart, et rien n’est dit enregistré', async () => {
  const m = monter({ banc: { refusEnvoi: true } }); await pret(m); await m.app.sfQuitEnregistrer();
  assert.deepEqual([m.journal.map(x => x.split(' ').slice(0, 2).join(' ').replace(/ u1.*/, '')), m.docs().length], [['insert documents_bail', 'envoi locataires-documents', 'delete documents_bail', 'efface'], 0]);
  assert.deepEqual(m.messages, [['Le PDF n’a pas pu être envoyé : rien n’est enregistré. Réessayez', true]]);
  assert.deepEqual([m.r().vue, m.r().enCours, m.r().rep.aide], ['preparer', null, false], 'les réponses restent');
  // La ligne ne repart pas non plus : on le dit, et la liste relue la montre.
  const pire = monter({ banc: { refusEnvoi: true } }), de = lire(pire.app, 'db').from;
  lire(pire.app, 'db').from = t => { const q = de(t); if (t === 'documents_bail') q.delete = () => ({ eq: () => Promise.resolve({ error: { message: 'non' } }) }); return q; };
  await pret(pire); await pire.app.sfQuitEnregistrer(); await new Promise(ok => setTimeout(ok, 40));
  assert.match(pire.messages[0][0], /sa ligne n’a pas pu être retirée : supprimez ce document, puis refaites-le/);
  assert.equal(pire.r().vue, 'document');
});

test('deux appuis : une quittance ; une quittance déjà là : elle s’ouvre', async () => {
  const m = monter(); await pret(m);
  await Promise.all([m.app.sfQuitEnregistrer(), m.app.sfQuitEnregistrer()]);
  assert.deepEqual([m.docs().length, m.journal.filter(x => x.startsWith('insert')).length], [1, 1], 'deux envois sont partis');
  // Enregistrée entre-temps depuis un autre appareil.
  const n = monter(); await pret(n);
  n.t.documents_bail.push({ ...json(m.docs()[0]), created_at: '2026-12-25T10:00:00Z' });
  await n.app.sfQuitEnregistrer(); await new Promise(ok => setTimeout(ok, 40));
  assert.deepEqual([n.docs().length, n.messages[0], n.r().vue, n.r().doc.id], [1, ['Une quittance existe déjà pour ce mois : la voici', true], 'document', m.docs()[0].id]);
});

test('le pointage a changé pendant qu’on lisait : rien ne s’écrit, le mois se relit', async () => {
  const m = monter(); await pret(m);
  m.t.loyers_mensuels[0].montant_encaisse = 400; m.t.loyers_mensuels[0].statut = 'Partiel';
  await m.app.sfQuitEnregistrer(); await new Promise(ok => setTimeout(ok, 40));
  assert.deepEqual([m.journal, m.docs().length], [[], 0]);
  assert.match(m.messages[0][0], /pointage de ce mois vient de changer/);
  assert.deepEqual([m.r().vue, m.r().q.type], ['preparer', 'recu']);
});

test('un document fait se retrouve ; un reçu laisse place à la quittance ; un pointage modifié se voit', async () => {
  const m = monter({ tables: { loyers_mensuels: [loyer(11, { statut: 'Partiel', montant_encaisse: 400, charges_encaissees: 0 })] } });
  await enregistre(m, '2026-11'); m.app.sfQuitRetour();
  assert.match(net(m.mois().corps), /Novembre 2026 Enregistré Reçu du 25 décembre 2026 · 400,00 € Ouvrir/);
  Object.assign(m.t.loyers_mensuels[0], { statut: 'Payé', montant_encaisse: 600, charges_encaissees: 60 });
  await enregistre(m, '2026-11'); m.app.sfQuitRetour();
  assert.deepEqual(m.docs().map(d => d.type), ['recu', 'quittance']);
  assert.match(net(m.mois().corps), /Quittance du 25 décembre 2026 · 660,00 € Reçu du 25 décembre 2026, 400,00 € Ouvrir/);
  assert.doesNotMatch(m.mois().corps, /Pointage modifié/);
  // Toujours payé en entier, mais autrement : les charges, le loyer, puis la date.
  for (const autre of [{ charges_dues: 70, charges_encaissees: 70 }, { loyer_du: 610, montant_encaisse: 610 }, { date_encaissement: '2026-11-08' }]) {
    const avant = { ...m.t.loyers_mensuels[0] };
    Object.assign(m.t.loyers_mensuels[0], autre); await m.ouvrir();
    assert.match(net(m.mois().corps), /Pointage modifié/, JSON.stringify(autre));
    Object.assign(m.t.loyers_mensuels[0], avant);
  }
  m.t.loyers_mensuels[0].charges_encaissees = 50; m.t.loyers_mensuels[0].statut = 'Partiel';
  await m.ouvrir();
  assert.match(net(m.mois().corps), /Pointage modifié/);
  assert.doesNotMatch(m.mois().corps, /Préparer/, 'une seule quittance par mois : on ouvre celle-ci');
  m.app.sfQuitOuvrir('2026-11');
  assert.match(net(m.document().corps), /Le pointage de ce mois a changé depuis/);
  m.app.sfQuitDocument(m.docs()[0].id);
  assert.equal(m.r().doc.type, 'recu', 'témoin');
  assert.doesNotMatch(net(m.document().corps), /a changé depuis/, 'le reçu du même mois, lui, reste vrai');
  // Le loyer supprimé avec le bien : le document reste, sans fausse alerte.
  m.t.loyers_mensuels.length = 0; await m.ouvrir();
  assert.match(net(m.mois().corps), /Quittance du 25 décembre 2026/);
  assert.doesNotMatch(m.mois().corps, /Pointage modifié/);
  m.t.documents_bail.splice(1); await m.ouvrir();
  assert.match(net(m.mois().corps), /Reçu du 25 décembre 2026 · 400,00 € Ouvrir/, 'un reçu aussi se retrouve');
});

test('le PDF remis est celui qui a été enregistré, sinon il ne sort pas', async () => {
  const m = monter(); await enregistre(m); const [d] = m.docs();
  await m.app.sfQuitTelecharger();
  assert.deepEqual([m.remis.length, m.remis[0][0]], [1, '20261225_Quittance_novembre_2026_Exemple.pdf']);
  m.fichiers()[d.pdf_path].blob = new Blob(['%PDF un autre']);
  await m.ouvrir({ cle: '2026-11' }); await m.app.sfQuitTelecharger();
  assert.equal(m.remis.length, 1, 'un fichier changé est remis');
  assert.match(m.messages.at(-1)[0], /n’est plus celui qui a été enregistré : ne le remettez pas/);
  delete m.fichiers()[d.pdf_path];
  await m.ouvrir({ cle: '2026-11' }); await m.app.sfQuitTelecharger();
  assert.match(m.messages.at(-1)[0], /Ce document n’a pas de PDF : supprimez-le, puis refaites-le/);
  const st = lire(m.app, 'db').storage, de = st.from;
  st.from = s => ({ ...de(s), download: async () => ({ data: null, error: { message: 'Failed to fetch' } }) });
  await m.app.sfQuitTelecharger();
  assert.match(m.messages.at(-1)[0], /n’a pas pu être lu\. Vérifiez votre connexion/);
  assert.deepEqual([m.remis.length, m.r().enCours], [1, null]);
});

const scan = (contenu = '%PDF-1.4 signé', type = 'application/pdf') => ({ files: [new File([contenu], 'IMG de Sacha.pdf', { type })] });
test('l’exemplaire signé : rangé à part, remplacé sans reste, jamais « signé » sans lui', async () => {
  const m = monter(); await enregistre(m); const id = m.docs()[0].id; m.journal.length = 0;
  assert.doesNotMatch(m.document().corps, /id="qt-signe"/, 'pas de date de signature sans exemplaire');
  await m.app.sfQuitScan(scan());
  const premier = m.docs()[0].scan_path;
  assert.match(premier, new RegExp(`^u1/${id}/signe-[0-9a-f-]{36}\\.pdf$`));
  assert.deepEqual(m.journal, [`envoi locataires-documents ${premier}`, 'update documents_bail']);
  await m.app.sfQuitScan(scan(Buffer.from([0xFF, 0xD8, 0xFF, 1, 2]), 'image/jpeg'));
  const second = m.docs()[0].scan_path;
  assert.match(second, /\.jpg$/);
  assert.equal(m.fichiers()[second].type, 'image/jpeg');
  assert.deepEqual([m.journal.at(-1), Object.keys(m.fichiers()).length], [`efface ${premier}`, 2], 'l’ancien exemplaire reste dans l’espace privé');
  m.app.sfQuitRetour();
  assert.match(net(m.mois().corps), /Novembre 2026 Signé/);
  m.app.sfQuitOuvrir('2026-11');
  await m.app.sfQuitSigneLe({ id: 'qt-signe', value: '2026-12-25' }, true);
  assert.equal(m.docs()[0].signe_le, '2026-12-25', 'témoin');
  await m.app.sfQuitRetirerScan();
  assert.deepEqual([m.docs()[0].scan_path, m.docs()[0].scan_ajoute_le, m.docs()[0].signe_le, m.journal.slice(-2)], [null, null, null, ['update documents_bail', `efface ${second}`]]);
});

test('un exemplaire refusé : trop lourd, ni PDF ni photo, ou base muette — et rien ne traîne', async () => {
  const m = monter(); await enregistre(m); m.journal.length = 0;
  await m.app.sfQuitScan(scan('<html>', 'image/jpeg'));
  assert.match(m.messages.at(-1)[0], /ni un PDF ni une photo lisible/);
  await m.app.sfQuitScan({ files: [{ size: 21 * 1024 * 1024 }] });
  assert.match(m.messages.at(-1)[0], /dépasse 20 Mo/);
  await m.app.sfQuitScan({ files: [] });
  assert.deepEqual(m.journal, []);
  m.app.__BANC.refus = { documents_bail: true };
  await m.app.sfQuitScan(scan());
  assert.match(m.messages.at(-1)[0], /Exemplaire signé non ajouté/);
  assert.equal(Object.keys(m.fichiers()).length, 1, 'le fichier sans ligne est retiré');
  assert.equal(m.r().doc.scan_path, null);
});

test('la date de signature : un jour possible, enregistré en quittant le champ', async () => {
  const m = monter(); await enregistre(m); await m.app.sfQuitScan(scan()); m.journal.length = 0;
  const champ = { id: 'qt-signe', value: '2026-12-25', validity: {} }, dire = async v => { champ.value = v; m.app.sfQuitSigneLe(champ); await m.app.sfQuitSigneLe(champ, true); };
  for (const v of ['0002-12-25', '2026-12-24', '2026-12-26']) { await dire(v); assert.equal(m.docs()[0].signe_le, null, v); }
  champ.validity.badInput = true; await dire(''); champ.validity.badInput = false;
  assert.deepEqual(m.journal, []);
  champ.value = '2026-12-25'; m.app.sfQuitSigneLe(champ);
  assert.deepEqual(m.journal, [], 'pas pendant la frappe');
  await dire('2026-12-25'); await dire('2026-12-25');
  assert.deepEqual([m.docs()[0].signe_le, m.journal], ['2026-12-25', ['update documents_bail']]);
  champ.validity.badInput = true; await dire(''); champ.validity.badInput = false;
  assert.equal(m.docs()[0].signe_le, '2026-12-25', 'une date à moitié tapée n’efface pas la précédente');
  m.app.__BANC.refus = { documents_bail: true }; await dire('');
  assert.deepEqual([m.r().doc.signe_le, m.messages.at(-1)[1]], ['2026-12-25', true], 'refusée, l’ancienne date revient');
  // Deux changements d'affilée, tous deux refusés : celle de la base revient, pas la première saisie.
  m.r().doc.date_document = '2026-12-01'; const deux = [];
  for (const v of ['2026-12-10', '2026-12-11']) { champ.value = v; deux.push(m.app.sfQuitSigneLe(champ, true)); }
  await Promise.all(deux);
  assert.equal(m.r().doc.signe_le, '2026-12-25');
});

test('par e-mail, seulement avec l’accord exprès du locataire', async () => {
  const m = monter(), liens = []; await enregistre(m);
  m.app.document.createElement = () => ({ click() { liens.push(this.href); }, style: {}, remove() {} }); m.app.document.body.appendChild = () => {};
  assert.match(net(m.document().corps), /Il faut l’accord exprès du locataire\. Sans lui, remettez le document sur papier\./);
  assert.doesNotMatch(m.document().corps, /sfQuitEnvoyer/);
  await m.app.sfQuitEnvoyer();
  assert.deepEqual([liens, m.remis], [[], []], 'un e-mail est parti sans accord');
  const champ = { id: 'qt-accord', value: '2026-12-26', validity: {} };
  m.app.sfQuitAccordDate(champ, true); assert.equal(m.r().accord, '', 'un accord dans l’avenir');
  champ.value = '2026-12-01'; m.app.sfQuitAccordDate(champ);
  await m.app.sfQuitAccord(m.r().accord);
  assert.equal(m.t.locataires[0].quittance_email_le, '2026-12-01');
  assert.match(net(m.document().corps), /a donné son accord le 1er décembre 2026\. Le PDF, sans signature , se télécharge et votre messagerie s’ouvre : joignez-le au message avant de l’envoyer\./);
  await m.app.sfQuitEnvoyer();
  assert.equal(m.remis[0][0], '20261225_Quittance_novembre_2026_Exemple.pdf');
  assert.match(liens[0], /^mailto:sacha@exemple\.fr\?/, 'l’arobase reste lisible pour la messagerie');
  assert.match(decodeURIComponent(liens[0]), /\?subject=Quittance de loyer de novembre 2026&body=Bonjour,\r\n\r\nVous trouverez ci-joint votre quittance de loyer de novembre 2026\.\r\n\r\nCordialement,\r\nAlex Modèle$/);
  await m.app.sfQuitScan(scan(Buffer.from([0x89, 0x50, 0x4E, 0x47]), 'image/png'));
  assert.match(net(m.document().corps), /L’exemplaire signé se télécharge et votre messagerie s’ouvre : joignez-le au message avant de l’envoyer\./);
  await m.app.sfQuitEnvoyer();
  assert.deepEqual([m.remis[1][0], (await m.remis[1][1].arrayBuffer()).byteLength], ['20261225_Quittance_novembre_2026_Exemple.png', 4], 'c’est l’exemplaire signé qui part');
  await m.app.sfQuitAccord(null);
  assert.equal(m.t.locataires[0].quittance_email_le, null);
  await m.app.sfQuitEnvoyer();
  assert.equal(m.remis.length, 2);
});

test('d’un mois à l’autre, c’est l’exemplaire de ce mois-là qui part', async () => {
  const m = monter({ tables: { locataires: [{ ...LOC, quittance_email_le: '2026-12-01' }], loyers_mensuels: [loyer(10), loyer(11)] } });
  m.app.document.createElement = () => ({ click() {}, remove() {} }); m.app.document.body.appendChild = () => {};
  for (const [cle, t] of [['2026-10', '%PDF-1 octobre'], ['2026-11', '%PDF-1 novembre']]) { await enregistre(m, cle); await m.app.sfQuitScan(scan(t)); m.app.sfQuitRetour(); }
  for (const [cle, t] of [['2026-10', '%PDF-1 octobre'], ['2026-11', '%PDF-1 novembre']]) {
    m.app.sfQuitOuvrir(cle); await m.app.sfQuitEnvoyer();
    assert.equal(await m.remis.at(-1)[1].text(), t);
    m.app.sfQuitRetour();
  }
});

// Un ordinateur qui sait partager, un téléphone qui ne sait pas : le fichier se télécharge, et l'écran le dit.
test('l’écran dit qui joint le fichier, selon l’appareil', async () => {
  for (const [doigt, sait, seul] of [[true, true, true], [true, false, false], [false, true, false], [false, false, false]]) {
    const m = monter({ tables: { locataires: [{ ...LOC, quittance_email_le: '2026-12-01' }] } }), partages = []; await enregistre(m);
    m.app.document.createElement = () => ({ click() {}, remove() {} }); m.app.document.body.appendChild = () => {};
    m.app.matchMedia = () => ({ matches: doigt });
    Object.assign(m.app.navigator, { canShare: d => sait && d.files[0].type === 'application/pdf', share: async d => { partages.push(d); } });
    assert.equal(/part avec le message/.test(m.document().corps), seul, `doigt ${doigt}, partage ${sait}`);
    assert.equal(/joignez-le au message/.test(m.document().corps), !seul);
    await m.app.sfQuitEnvoyer();
    assert.deepEqual([partages.length, m.remis.length], seul ? [1, 0] : [0, 1], `doigt ${doigt}, partage ${sait}`);
  }
});

test('au doigt, la feuille de partage reçoit le fichier ; la refermer n’est pas une erreur', async () => {
  const m = monter({ tables: { locataires: [{ ...LOC, quittance_email_le: '2026-12-01' }] } }), partages = []; await enregistre(m);
  m.app.matchMedia = () => ({ matches: true });
  Object.assign(m.app.navigator, { canShare: d => d.files.length === 1, share: async d => { partages.push(d); if (partages.length === 2) throw Object.assign(new Error(), { name: 'AbortError' }); if (partages.length === 3) throw Object.assign(new Error(), { name: 'NotAllowedError' }); } });
  // Rouvert, l'exemplaire signé se lit d'avance : le partage n'attend pas le réseau.
  await m.app.sfQuitScan(scan(Buffer.from([0x89, 0x50, 0x4E, 0x47]), 'image/png')); await m.ouvrir({ cle: '2026-11' }); await new Promise(ok => setTimeout(ok, 20));
  assert.equal(m.r().scan?.chemin, m.docs()[0].scan_path);
  assert.match(net(m.document().corps), /L’exemplaire signé part avec le message\./);
  await m.app.sfQuitRetirerScan();
  assert.match(net(m.document().corps), /Le PDF part avec le message, sans signature \./);
  m.messages.length = 0;
  await m.app.sfQuitEnvoyer(); await m.app.sfQuitEnvoyer();
  assert.deepEqual([partages[0].files[0].name, partages[0].files[0].type, m.remis, m.messages], ['20261225_Quittance_novembre_2026_Exemple.pdf', 'application/pdf', [], []]);
  await m.app.sfQuitEnvoyer();
  assert.match(m.messages[0][0], /appuyez de nouveau/);
});

test('supprimer : la ligne d’abord, ses deux fichiers ensuite ; un refus n’efface rien', async () => {
  const m = monter(); await enregistre(m); await m.app.sfQuitScan(scan()); const [d] = json(m.docs()); m.journal.length = 0;
  m.app.__oui = false; await m.app.sfQuitSupprimer(); assert.deepEqual(m.journal, []); m.app.__oui = true;
  m.app.__BANC.refus = { documents_bail: true }; await m.app.sfQuitSupprimer();
  assert.deepEqual([m.journal, Object.keys(m.fichiers()).length, m.r().vue], [['delete documents_bail'], 2, 'document']);
  m.app.__BANC.refus = null; m.journal.length = 0; await m.app.sfQuitSupprimer();
  assert.deepEqual(m.journal, ['delete documents_bail', `efface ${d.pdf_path} ${d.scan_path}`]);
  assert.deepEqual([m.docs().length, Object.keys(m.fichiers()).length, m.r().vue], [0, 0, 'mois']);
  assert.match(net(m.mois().corps), /Préparer la quittance/, 'le mois peut se refaire');
});

test('supprimer le locataire efface aussi les fichiers de ses quittances, après sa ligne', async () => {
  const m = monter({ tables: { locataires: [{ ...LOC, documents: [{ storage_path: 'u1/l/bail.pdf' }] }] } }); await enregistre(m); const [d] = json(m.docs()); m.journal.length = 0;
  injecter(m.app, { editingLocataireId: 'l' });
  Object.assign(m.app, { closeAdmModal() {}, loadLocataires: async () => {} });
  m.app.__BANC.refus = { locataires: true }; await m.app.deleteLocataire();
  assert.deepEqual([m.journal, m.messages.at(-1)], [['delete locataires'], ['Erreur : refus du banc', true]], 'un refus n’efface aucun fichier');
  m.app.__BANC.refus = null; m.journal.length = 0; await m.app.deleteLocataire();
  assert.deepEqual(m.journal, ['delete locataires', `efface u1/l/bail.pdf ${d.pdf_path}`]);
});

test('la fenêtre s’ouvre de la carte et de l’encaissement ; pointer y ramène, sur la bonne page', async () => {
  const m = monter(), { app } = m;
  for (const [statut, attendu] of [['Actif', true], ['Préavis', true], ['Sorti', true], ['Candidat', false]]) assert.equal(/sfQuitDemarrer\('l'\)/.test(app.mfCarteLocataire({ ...LOC, statut })), attendu, statut);
  const popup = {}, champs = {};
  app.document.createElement = () => Object.assign(popup, { style: {}, dataset: {}, classList: { add() {} }, appendChild() {}, getBoundingClientRect: () => ({}) });
  app.document.body.appendChild = () => {};
  const ouvrirPopup = ligne => { injecter(app, { allLoyers: [ligne] }); app.mfOpenEncaissementPopup(null, 'b', 11, 2026); return popup.innerHTML; };
  assert.match(ouvrirPopup(loyer(11)), /sfQuitDemarrer\('l', \{ cle: '2026-11' \}\)/);
  for (const sans of [{ statut: 'En attente', montant_encaisse: null }, { locataire_id: null }]) assert.doesNotMatch(ouvrirPopup(loyer(11, sans)), /sfQuitDemarrer/);
  // Payé sans date : on ne propose pas celle du jour, la quittance la recopierait.
  assert.match(ouvrirPopup(loyer(11, { date_encaissement: null })), /id="enc-date" value=""/);
  assert.match(ouvrirPopup(loyer(11, { statut: 'En attente', montant_encaisse: null, date_encaissement: null })), /id="enc-date" value="2026-12-25"/);
  // Solder un paiement partiel, c'est un nouveau versement : la date du premier ne reste pas.
  assert.match(ouvrirPopup(loyer(11)), /Date d'encaissement · dernier versement/);
  const change = (ligne, statuts, tapee) => {
    ouvrirPopup(ligne);
    const date = { value: tapee ?? ligne.date_encaissement }, avant = app.document.getElementById;
    app.document.getElementById = id => ({ 'mfs-popup': { ...popup, querySelectorAll: () => [] }, 'enc-date': date, 'enc-montant-row': { style: {} }, 'enc-date-row': { style: {} } })[id] || null;
    for (const value of statuts) app.mfPopupStatutChange({ value, closest: () => ({ classList: { add() {} } }) });
    app.document.getElementById = avant;
    return date.value;
  };
  const partiel = loyer(11, { statut: 'Partiel', montant_encaisse: 300, charges_encaissees: 0 });
  assert.deepEqual([change(partiel, ['Payé']), change(partiel, ['Payé', 'En retard', 'Partiel']), change(loyer(11), ['Partiel', 'Payé'])], ['2026-12-25', '2026-11-05', '2026-11-05']);
  // Une date tapée à la main reste, celle du jour comprise.
  for (const tapee of ['2026-11-20', '2026-12-25']) assert.equal(change(partiel, ['Payé', 'Partiel'], tapee), tapee);
  // Confirmer, la fenêtre ouverte dessous : elle se relit sur ce mois, et la page reste la sienne.
  m.t.loyers_mensuels[0].charges_encaissees = null; await m.ouvrir();
  const rendus = [], el = { classList: { contains: () => true, remove() {}, add() {} }, dataset: {}, querySelector: () => null };
  Object.assign(app, { mfCloseEncaissementPopup() {}, mfMajBadges() {}, renderMfLocataires: () => rendus.push('locataires'), renderMfSuivi: () => rendus.push('suivi') });
  app.document.getElementById = id => ({ 'mfs-popup': { dataset: { bienId: 'b', mois: '11', annee: '2026', loyerId: 'm11' }, querySelector: () => ({ value: 'Payé' }) }, 'enc-date': { value: '2026-11-05' }, 'mf-content': {}, qt: {}, 'modal-detail': el })[id] || null;
  await app.mfPopupConfirm(); await new Promise(ok => setTimeout(ok, 40));
  assert.deepEqual([rendus, m.t.loyers_mensuels[0].charges_encaissees, m.r().vue, m.r().cle], [['locataires'], 60, 'preparer', '2026-11']);
});

/* Un loyer pointé d'un geste (Suivi mensuel, accueil) porte la date du geste, pas celle du paiement :
   elle se corrige d'ici, sans redonner ses réponses. */
test('la date du paiement se corrige sur place, et les réponses déjà données restent', async () => {
  const m = monter({ tables: { loyers_mensuels: [loyer(11, { date_encaissement: '2026-12-24' }), loyer(10)] } });
  await m.ouvrir({ cle: '2026-11' });
  const v = m.preparer().corps;
  assert.match(net(v), /Dernier versement : 24 décembre 2026 ?\. Corriger ce pointage/);
  assert.match(v, /onclick="sfQuitPointer\('2026-11'\)"/);
  assert.match(espaces(v), /porte la <b>date du jour où vous l’avez pointé<\/b>/);
  m.app.sfQuitRepondre('aide', true); m.r().rep.aideTexte = '215,40'; m.app.sfQuitRepondre('conv', false);
  assert.match(net(m.preparer().corps), /Date du dernier paiement : 24 décembre 2026\./, 'témoin');
  m.t.loyers_mensuels[0].date_encaissement = '2026-11-05';
  await m.ouvrir({ cle: '2026-11' });
  assert.deepEqual(json([m.r().rep.aide, m.r().rep.aideTexte, m.r().rep.conv]), [true, '215,40', false]);
  assert.match(net(m.preparer().corps), /Dernier versement : 5 novembre 2026 ?\.[\s\S]*Somme versée par le locataire 444,60 €[\s\S]*Date du dernier paiement : 5 novembre 2026\./);
  assert.doesNotMatch(m.preparer().corps, /reste à recevoir/);
  // Un reçu : l'aide d'un mois arrive après lui. Elle reste « à recevoir », le locataire ne la doit pas.
  const recu = monter({ tables: { loyers_mensuels: [loyer(11, { statut: 'Partiel', montant_encaisse: 384.6 })] } }); await pret(recu);
  assert.match(net(recu.preparer().corps), /Pas encore reçue ou pas encore pointée, elle compte dans ce qui reste à recevoir[\s\S]*Reste à recevoir pour cette période : 215,40 €\./);
  // Un autre mois n'hérite de rien, même après un passage par la liste.
  await m.ouvrir({ cle: '2026-10' }); assert.deepEqual([m.r().cle, m.r().rep.aide, m.r().rep.aideTexte], ['2026-10', null, '']);
  m.app.sfQuitRepondre('aide', false);
  Object.assign(m.t.loyers_mensuels[1], { statut: 'En retard', montant_encaisse: null, charges_encaissees: null });
  await m.ouvrir({ cle: '2026-10' }); assert.equal(m.r().vue, 'mois');
  m.app.sfQuitOuvrir('2026-11'); assert.equal(m.r().rep.aide, null);
  // Fermée d'une croix, la fenêtre garde son brouillon : un autre locataire, au même mois, n'en hérite pas.
  const deux = monter({ tables: { locataires: [LOC, { ...LOC, id: 'x', bien_id: 'b2' }], biens: [BIEN, { ...BIEN, id: 'b2' }], loyers_mensuels: [loyer(11), { ...loyer(11), id: 'x11', bien_id: 'b2', locataire_id: 'x' }] } });
  await pret(deux); assert.equal(deux.r().rep.aide, false, 'témoin');
  await deux.app.sfQuitDemarrer('x', { cle: '2026-11' });
  assert.deepEqual([deux.r().loc.id, deux.r().vue, deux.r().rep.aide, deux.r().rep.conv], ['x', 'preparer', null, null]);
});

test('des textes piégés ne s’exécutent dans aucune des trois vues', async () => {
  const p = '"><img src=x onerror=alert(1)>', m = monter({ prefs: { adresse_bailleur: p }, tables: { locataires: [{ ...LOC, nom: p, prenom: p, quittance_email_le: '2026-12-01' }], biens: [{ ...BIEN, adresse: p, ville: p, titre: p }] } });
  await pret(m); const vues = [m.preparer()]; await m.app.sfQuitEnregistrer(); vues.push(m.document()); m.app.sfQuitRetour(); vues.push(m.mois());
  m.app.sfQuitOuvrir('2026-11'); m.r().rep = null;
  for (const v of vues) assert.doesNotMatch(v.corps + v.pied, /<img/);
  assert.match(vues[0].corps, /&lt;img/, 'témoin');
});
