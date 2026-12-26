/* UNE DONNÉE SAISIE SERT LÀ OÙ ON L'ATTEND (THO-197, lot 1, v=132).
   Le crible du 26/12/2026 a trouvé des chiffres et des promesses faux : un bail connu et le loyer
   estimé gardé, une société datée du jour de sa fiche, une échéance faite remise « à faire » par une
   note, une « Annuelle » sans suivante, un « Rappel » jamais lu, un locataire laissé « Candidat »
   sans un mot, un contact dont la SCI ne se voyait nulle part.
   Validé PAR MUTATION. À l'écran : banc/suite.mjs. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter, lire } = require('./charger-app.js');

const json = x => JSON.parse(JSON.stringify(x));
const JOUR = new Date(2026, 11, 26, 12);
const BIEN = { id: 'b', titre: 'T2 Rennes', statut: 'Acheté', mode_detention: 'propre', type_bien: 'T2', prix_affiche: 150000,
  loyer_en_etat: 900, charges_locataire_etat: 40, charge_copro: 90, is_test: false };
const BAIL = { id: 'l', bien_id: 'b', nom: 'Exemple', statut: 'Actif', type_bail: 'Vide', date_entree: '2026-01-01', loyer_bail_hc: 750, charges_bail: 60 };
const ECH = { id: 'e', titre: 'Assurance PNO', type_echeance: 'Assurance', sci_id: 's', date_echeance: '2026-12-20', rappel_j_avant: 15,
  recurrence: 'Annuelle', est_faite: false, notes: 'Contrat 12' };

// Une base qui garde la trace de ce qu'on lui envoie, et des champs de formulaire remplis.
function app({ champs = {}, echeances = [], lecture = {} } = {}) {
  const ctx = charger({ maintenant: JOUR }), ecrits = [], notifs = [];
  injecter(ctx, { currentUser: { id: 'u' }, currentProfile: { role: 'user' }, sfBiensCharges: true, allBiens: [{ ...BIEN }], allLocataires: [], allLoyers: [],
    allCharges: [], allSCI: [{ id: 's', nom_sci: 'SCI Lumière' }, { id: 's2', nom_sci: 'SCI Voisine' }], allContacts: [], allEcheances: echeances, sfEcheancesLues: true });
  lire(ctx, 'db').from = table => {
    let ecrit = false;
    const q = new Proxy(function () {}, { get: (_, p) => {
      if (p === 'then') return res => Promise.resolve({ data: ecrit ? null : lecture[table] || [], error: null }).then(res);
      return (...a) => { if (p === 'insert' || p === 'update') { ecrit = true; ecrits.push([p, table, json(a[0])]); } return q; };
    } });
    return q;
  };
  const inerte = () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} }, value: '', setAttribute() {}, removeAttribute() {} });
  const els = Object.fromEntries(Object.entries(champs).map(([k, value]) => [k, { ...inerte(), value }]));
  ctx.document.getElementById = id => els[id] || (id === 'adm-modal-save' || id === 'adm-modal-overlay' ? inerte() : null);
  ctx.showNotif = m => notifs.push(m);
  ctx.closeAdmModal = ctx.switchAdminTab = () => {};
  return { ctx, ecrits, notifs, els };
}

test('le loyer du bail prend la place de l’estimé, sans remplacer une saisie', async () => {
  const { ctx } = app();
  const e = (saisies = null) => ctx.sfFiscalEntree(lire(ctx, 'allBiens')[0], { tmi: 30, saisies });
  const avec = plus => injecter(ctx, { allLocataires: plus ? [{ ...BAIL, ...plus }] : [] });
  const vu = x => [x.loyerNu, x.loyerMeuble, x.chargesLoc];
  assert.deepEqual(vu(e()), [900, null, 40], 'témoin : sans bail, la fiche');
  avec({});
  assert.deepEqual(vu(e()), [750, null, 60]);
  assert.equal(e({ loyer_nu: 680 }).loyerNu, 680, 'une saisie se garde');
  assert.equal((await ctx.sfsPreremplir('b')).s.loyer_exige_banque, 750);
  avec({ type_bail: 'Meublé' });
  assert.deepEqual(vu(e()), [900, 750, 60], 'un bail meublé ne dit rien du loyer nu');
  avec({ charges_bail: 0 });
  assert.equal(e().chargesLoc, 40, 'des charges pas dites au bail ne sont pas zéro');
  for (const non of [{ statut: 'Sorti' }, { statut: 'Candidat' }, { loyer_bail_hc: 0 }, { type_bail: 'Saisonnier' }]) {
    avec(non);
    assert.deepEqual(vu(e()), [900, null, 40], JSON.stringify(non));
  }
  // Une hausse déjà notée, mais pas encore due : le loyer d'aujourd'hui.
  avec({ loyer_bail_hc: 765, revisions: [{ premier_mois: '2027-01', date_revision: '2027-01-01', loyer_avant: 750 }] });
  assert.equal(e().loyerNu, 750);
  avec({});
  injecter(ctx, { allBiens: [{ ...BIEN, type_bien: 'Immeuble' }] });
  assert.deepEqual(vu(e()), [900, null, 40], 'le bail d’un logement ne dit pas le loyer de l’immeuble');
  assert.equal((await ctx.sfsPreremplir('b')).s.loyer_exige_banque, 900);
});

test('l’écran du comparateur dit d’où vient le loyer proposé', () => {
  const { ctx } = app();
  const h = () => ctx.sfFiscalContenuHtml(lire(ctx, 'allBiens')[0]);
  assert.match(h(), /Repris du loyer estimé de la fiche/);
  assert.doesNotMatch(h(), /Repris du bail/);
  injecter(ctx, { allLocataires: [{ ...BAIL }] });
  assert.match(h(), /Repris du bail en cours/);
  assert.doesNotMatch(h(), /Repris du loyer estimé/);
  assert.match(h(), /id="sfcf-loyer_nu"[^>]*value="750"/);
});

test('le dossier banque ne date pas une société du jour où sa fiche est née', () => {
  const { ctx } = app();
  const P = { nom: 'Banque', couleur_primaire: '#000', couleur_secondaire: '#000', couleur_accent: '#000' };
  const pages = siret => Array.from(ctx.bkdocBuildPages({ bien: BIEN, preset: P, profil: {}, photoUrls: [], extraPhotos: 0,
    sci: { nom_sci: 'SCI Lumière', siret, created_at: '2026-09-01T10:00:00Z' } })).join('');
  assert.match(pages('12345678900019'), /SCI Lumière/, 'témoin');
  assert.doesNotMatch(pages('12345678900019'), /Créée le|septembre 2026/);
  assert.match(pages('12345678900019'), /SIREN 123\u00A0456\u00A0789/);
  assert.doesNotMatch(pages(null), /SIREN/, 'sans SIRET, rien n’est inventé');
});

const FORM = { 'ech-titre': 'Assurance PNO', 'ech-date': '2026-12-20', 'ech-sci': 's', 'ech-rappel': '15', 'ech-rec': 'Annuelle', 'ech-type': 'Assurance', 'ech-notes': 'Fait' };

test('modifier une échéance ne touche pas à « faite » ; en ajouter une la dit à faire', async () => {
  const a = app({ champs: FORM, echeances: [{ ...ECH, est_faite: true }] });
  injecter(a.ctx, { editingEcheanceId: 'e' });
  await a.ctx.saveEcheance();
  assert.equal(a.ecrits.length, 1, 'une note n’ajoute pas d’échéance');
  assert.equal(a.ecrits[0][2].notes, 'Fait', 'témoin');
  assert.equal('est_faite' in a.ecrits[0][2], false);
  // Rendue répétitive alors qu'elle est faite : elle a une suivante, elle aussi.
  const c = app({ champs: FORM, echeances: [{ ...ECH, est_faite: true, recurrence: 'Aucune' }] });
  injecter(c.ctx, { editingEcheanceId: 'e' });
  await c.ctx.saveEcheance();
  assert.deepEqual(c.ecrits.map(x => [x[0], x[2].date_echeance]), [['update', '2026-12-20'], ['insert', '2027-12-20']]);
  const n = app({ champs: { ...FORM, 'ech-rappel': '0' } });
  injecter(n.ctx, { editingEcheanceId: null });
  await n.ctx.saveEcheance();
  assert.deepEqual([n.ecrits[0][0], n.ecrits[0][2].est_faite, n.ecrits[0][2].rappel_j_avant], ['insert', false, 0], '0 : le jour même');
});

test('une échéance qui se répète a une suivante, et une seule', async () => {
  const { ctx, ecrits, notifs } = app({ echeances: [{ ...ECH }] });
  await Promise.all([ctx.toggleEcheance('e', true), ctx.toggleEcheance('e', true)]);
  assert.deepEqual(ecrits[0], ['update', 'sci_echeances', { est_faite: true }]);
  assert.deepEqual(ecrits.slice(1), [['insert', 'sci_echeances', { titre: 'Assurance PNO', type_echeance: 'Assurance', sci_id: 's',
    date_echeance: '2027-12-20', rappel_j_avant: 15, recurrence: 'Annuelle', notes: 'Contrat 12', est_faite: false, user_id: 'u' }]]);
  assert.match(notifs[0], /la suivante est le 20 décembre 2027/);
  for (const [plus, val] of [[{ recurrence: 'Aucune' }, true], [{}, false]]) {
    const x = app({ echeances: [{ ...ECH, ...plus }] });
    await x.ctx.toggleEcheance('e', val);
    assert.equal(x.ecrits.length, 1, 'ni sans répétition, ni en décochant');
  }
});

/* Ce que la base accepte, relevé en lecture le 26/12/2026 (contraintes CHECK). Une liste de l'écran
   qui en sort propose un choix que l'enregistrement refuse. Changer la base : changer ici aussi. */
const BASE = {
  'ech-type': ['Assurance', 'Dépôt bilan', 'Déclaration fiscale', 'Renouvellement contrat', 'Paiement', 'Autre'],
  'ech-rec': ['Aucune', 'Annuelle', 'Semestrielle', 'Trimestrielle', 'Mensuelle'],
  'ct-role': ['Notaire', 'Avocat', 'Expert-comptable', 'Banquier', 'Agent immobilier', 'Gestionnaire locatif', 'Artisan', 'Syndic', 'Associé', 'Autre'],
  'charge-categorie': ['Copropriété', 'Assurance PNO', 'Taxe foncière', 'Travaux entretien', 'Travaux amélioration', 'Honoraires gestion',
    'Honoraires comptable', 'Frais bancaires', 'CFE', 'Intérêts emprunt', 'Autre'],
  'charge-frequence': ['Ponctuelle', 'Mensuelle', 'Trimestrielle', 'Annuelle'],
};
test('chaque choix proposé par l’écran est accepté par la base', async () => {
  const { ctx, els } = app({ champs: { 'adm-modal-title': '', 'adm-modal-del': '', 'adm-modal-body': '', 'detail-titre': '', 'detail-content': '', 'modal-detail': '' } });
  ctx.setTimeout = () => 0;
  let html = '';
  ctx.openEcheanceModal(null); html += els['adm-modal-body'].innerHTML;
  await ctx.openContactModal(null); html += els['adm-modal-body'].innerHTML;
  await ctx.mfOpenChargeModal({ bien_id: 'b' }); html += els['detail-content'].innerHTML;
  for (const [id, admis] of Object.entries(BASE)) {
    const liste = html.match(new RegExp(`<select[^>]*id="${id}"[\\s\\S]*?</select>`))[0];
    const choix = [...liste.matchAll(/<option value="([^"]*)"/g)].map(m => m[1]).filter(Boolean);
    assert.deepEqual([...choix].sort(), [...admis].sort(), id);
  }
  const dessins = lire(ctx, 'SF_ACC_ICONS');
  for (const cle of Object.values(lire(ctx, 'SF_ECHEANCE_TYPES'))) assert.ok(cle in dessins, `dessin inconnu : ${cle}`);
  assert.deepEqual(json(lire(ctx, 'LOC_STATUTS')), ['Candidat', 'Actif', 'Préavis', 'Sorti']);
  assert.deepEqual(json(lire(ctx, 'TYPES_BAIL')), ['Vide', 'Meublé', 'Saisonnier', 'Bail mobilité']);
});

test('la date suivante : jamais déjà passée, jamais en double, le même jour du mois', () => {
  const suite = (plus, autres = []) => {
    const e = { ...ECH, ...plus }, { ctx } = app({ echeances: [e, ...autres] });
    return ctx.sfEcheanceSuivante(e)?.date_echeance ?? null;
  };
  assert.equal(suite({ recurrence: 'Mensuelle' }), '2027-01-20');
  assert.equal(suite({ recurrence: 'Trimestrielle' }), '2027-03-20');
  assert.equal(suite({ recurrence: 'Semestrielle' }), '2027-06-20');
  assert.equal(suite({ date_echeance: '2024-03-01' }), '2027-03-01', 'cochée en retard : pas une suivante déjà passée');
  assert.equal(suite({ date_echeance: '2028-02-29' }), '2029-02-28');
  assert.equal(suite({ recurrence: 'Mensuelle', date_echeance: '2027-01-31' }), '2027-02-28');
  const janvier = { ...ECH, id: 'j', date_echeance: '2027-01-31' };
  assert.equal(suite({ recurrence: 'Mensuelle', date_echeance: '2027-02-28' }, [janvier]), '2027-03-31', 'le 31 ne se perd pas en février');
  assert.equal(suite({ recurrence: 'Mensuelle', date_echeance: '2027-02-28' }), '2027-03-28', 'un vrai 28 reste un 28');
  assert.equal(suite({}, [{ ...ECH, id: 'x', date_echeance: '2027-12-20' }]), null, 'la suivante existe déjà');
  assert.equal(suite({}, [{ ...ECH, id: 'x', date_echeance: '2027-12-20', sci_id: 's2' }]), '2027-12-20', 'celle d’une autre SCI ne compte pas');
  assert.equal(suite({ recurrence: null }), null);
});

test('le rappel décide du jour où l’échéance est à traiter', () => {
  const dans = (j, r, plus = {}) => {
    const d = new Date(2026, 11, 26 + j), iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const { ctx } = app({ echeances: [{ ...ECH, titre: 'A & <b>', date_echeance: iso, rappel_j_avant: r, ...plus }] });
    return ctx.sfPointsAttention().filter(p => p.icone === 'agenda');
  };
  assert.equal(dans(50, 5).length, 0);
  assert.equal(dans(5, 5).length, 1);
  assert.equal(dans(6, 5).length, 0);
  assert.equal(dans(70, 90).length, 1, 'un rappel long prévient avant le calendrier de 60 jours');
  assert.equal(dans(0, 0).length, 1);
  assert.equal(dans(30, null).length, 1, 'sans rappel dit : 30 jours');
  assert.equal(dans(31, null).length, 0);
  assert.equal(dans(5, 5, { est_faite: true }).length, 0);
  assert.equal(dans(5, 5, { notes: lire(app().ctx, 'SF_TEST_ADMIN').echeance }).length, 0, 'celle du générateur de test');
  assert.match(dans(5, 5)[0].titre, /A &amp; &lt;b&gt;/, 'un titre saisi est échappé');
  assert.match(dans(5, 5)[0].enjeu, /Prévue le <strong>31 décembre 2026/);
  assert.match(dans(-3, 5)[0].enjeu, /En retard/);
});

test('le statut du locataire suit la saisie tant qu’on n’y touche pas', () => {
  const champs = { 'loc-bien': 'b', 'loc-date-entree': '2027-01-01' };
  const { ctx } = app();
  const vu = (saisie, { choisi = false, locataires = [] } = {}) => {
    const radios = ['Candidat', 'Actif'].map(value => ({ value, checked: value === 'Candidat', closest: () => ({ classList: { toggle() {} } }) })), dit = { hidden: true };
    ctx.document.getElementById = id => id === 'loc-statut-dit' ? dit : id in saisie ? { value: saisie[id] } : null;
    ctx.document.querySelectorAll = () => radios;
    injecter(ctx, { locStatutChoisi: choisi, allLocataires: locataires });
    ctx.locStatutSuivre();
    return [radios.find(r => r.checked).value, dit.hidden];
  };
  assert.deepEqual(vu(champs), ['Actif', false], 'et l’écran le dit');
  assert.deepEqual(vu({ ...champs, 'loc-date-entree': '' }), ['Candidat', true]);
  assert.deepEqual(vu({ ...champs, 'loc-date-entree': '0202-01-01' }), ['Candidat', true], 'une année en cours de frappe');
  assert.deepEqual(vu({ ...champs, 'loc-bien': '' }), ['Candidat', true]);
  assert.deepEqual(vu(champs, { choisi: true }), ['Candidat', true], 'un choix ne bouge plus');
  assert.deepEqual(vu(champs, { locataires: [{ ...BAIL }] }), ['Candidat', true], 'le bien est occupé');
});

test('le contact d’une SCI se voit dans l’annuaire et sur la SCI', async () => {
  const contacts = [{ id: 'c', nom: 'Durand', prenom: 'Lou', role: 'Autre', role_detail: 'Courtier <i>' }, { id: 'c2', nom: 'Seul', role: 'Notaire' }];
  const { ctx } = app({ lecture: { sci: [{ id: 's', nom_sci: 'SCI Lumière' }, { id: 's2', nom_sci: 'SCI Voisine' }], contacts, sci_contacts: [{ sci_id: 's', contact_id: 'c' }] } });
  await ctx.loadAdminData();
  const page = f => { const el = { innerHTML: '' }; ctx[f](el); return el.innerHTML; };
  const annuaire = page('renderAdmAnnuaire'), sci = page('renderAdmSCI');
  assert.equal((annuaire.match(/SCI Lumière/g) || []).length, 1);
  assert.doesNotMatch(annuaire, /SCI Voisine/);
  assert.match(annuaire, /Courtier &lt;i&gt;/, 'la précision du rôle se lit');
  assert.match(sci, /Courtier &lt;i&gt; · Lou Durand/);
  assert.equal((sci.match(/Contacts rattachés/g) || []).length, 1, 'rien sur la SCI sans contact');
  assert.doesNotMatch(sci, /Seul/);
});
