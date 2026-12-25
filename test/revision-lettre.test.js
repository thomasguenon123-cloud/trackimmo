/* LA LETTRE DE RÉVISION (THO-12, v=125).
   Un courrier que le locataire peut contester pendant trois ans. Ces gardes empêchent : un montant
   ou une date qui ne seraient pas ceux enregistrés ; une lettre antidatée ; un bailleur deviné ; une
   affirmation que les fiches ne portent pas ; une adresse perdue sans le dire ; deux textes qui
   divergent entre l'e-mail et le PDF. Validées PAR MUTATION le 25/12/2026. Le vrai PDF, relu par un
   vrai lecteur, dans un vrai navigateur : banc/reviser.mjs. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter, lire } = require('./charger-app.js');

const app = charger({ maintenant: new Date('2026-12-25T12:00:00') });
for (const f of ['showNotif', 'openModal', 'closeModal']) app[f] = () => {};   // le DOM des tests est inerte
const json = x => JSON.parse(JSON.stringify(x));
const espaces = t => t.replace(/[\u00A0\u202F]/g, ' ');
const net = h => espaces(String(h).replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

const REVISION = { date_revision: '2026-07-20', demande: '2026-12-25', enregistree_le: '2026-12-25', premier_mois: '2027-01', loyer_avant: 600, loyer_apres: 606.91, loyer_max: 606.91, charges: 60,
  indice: { zone: 'metropole', avant: { trimestre: '2025-T2', valeur: 146.68, paru: '2025-07-13' }, apres: { trimestre: '2026-T2', valeur: 148.37, paru: '2026-07-12' }, maj: '2026-10-15' },
  dpe: { classe: 'D', date: '2023-05-10', numero: '2359E1234567A' }, passoire: false };
const BAIL = { id: 'l', prenom: 'Sacha', nom: 'Exemple', bien_id: 'b', statut: 'Actif', type_bail: 'Vide', date_entree: '2025-07-20', loyer_bail_hc: 606.91, charges_bail: 60, revisions: [REVISION] };
const BIEN = { id: 'b', titre: 'T2 Anzin', adresse: '12 rue des Lilas, appartement 4', code_postal: '59410', ville: 'Anzin', mode_detention: 'propre', sci_id: null };
const SCI = { id: 's', nom_sci: 'SCI Exemple', siret: '12345678900019', adresse: '1 rue de l’Exemple, 75001 Paris', greffe_ville: 'Paris' };

// La fenêtre ouverte sur la lettre. `r` : ce qui change dans la révision.
function poser({ r = {}, loc = {}, bien = {}, sci = null, adresse = '3 rue des Iris, 59000 Lille', profil = { first_name: 'Alex', last_name: 'Modèle' }, jour = '2026-12-25' } = {}) {
  const b = { ...BIEN, ...bien };
  injecter(app, { currentProfile: profil, userPrefs: { adresse_bailleur: adresse }, currentUser: { id: 'u' }, allBiens: [{ ...b }], currentPage: 'locataires',
    sfRev: { locId: 'l', vue: 'succes', loc: { ...BAIL, ...loc, revisions: [{ ...REVISION, ...r }] }, bien: b, sci, lignes: [], jour, enCours: false } });
  app.sfReviserLettre();
}
const lettre = plus => { poser(plus); return lire(app, 'sfReviserCourrier()'); };
const texte = plus => espaces(app.sfCourrierTexte(lettre(plus)));
const vue = plus => { if (plus) poser(plus); return app.sfReviserVueLettre(); };

test('OFFICIEL — ce que l’ANIL demande d’y rappeler, aux valeurs enregistrées', () => {
  const c = lettre(), t = texte();
  assert.deepEqual(json([c.de, c.a, c.signature]).map(x => [].concat(x).map(espaces)), [['Alex Modèle', '3 rue des Iris', '59000 Lille'], ['Sacha Exemple', '12 rue des Lilas, appartement 4', '59410 Anzin'], ['Alex Modèle']]);
  for (const motif of [/^Le 25 décembre 2026\n\nObjet : révision annuelle du loyer\n\nMadame, Monsieur,/,
    /Vous louez depuis le 20 juillet 2025 le logement situé 12 rue des Lilas, appartement 4, 59410 Anzin\./,
    /Votre bail prévoit une révision du loyer chaque année, d’après l’indice de référence des loyers \(IRL\) du 2e trimestre, publié par l’Insee\./,
    /de l’article 17-1 de la loi du 6 juillet 1989, je vous demande la révision prévue au 20 juillet 2026\./,
    /Loyer avant révision, hors charges : 600,00 €\nIRL du 2e trimestre 2025 \(Journal officiel du 13 juillet 2025\) : 146,68\nIRL du 2e trimestre 2026 \(Journal officiel du 12 juillet 2026\) : 148,37\nCalcul : 600,00 × 148,37 ÷ 146,68\nNouveau loyer, hors charges : 606,91 €/,
    /à partir du loyer dû en janvier 2027\. Les charges restent à 60,00 € par mois : vous aurez donc 666,91 € à régler chaque mois\./,
    /classé D par le diagnostic de performance énergétique \(DPE\) n° 2359E1234567A du 10 mai 2023\./,
    /mes salutations distinguées\.\n\nAlex Modèle\n3 rue des Iris\n59000 Lille\n\nSource des indices : Insee, mise à jour du 15 octobre 2026\.$/]) assert.match(t, motif);
  // Rien d'indéfini, et rien que les fiches ne sachent pas : la date de signature, une pièce jointe.
  assert.doesNotMatch(t, /undefined|null|NaN|\[object|signé le|ci-joint/);
  assert.doesNotMatch(app.sfCourrierTexte(c), /\u202F/, 'l’espace fine s’affiche mal dans certaines messageries');
});

test('une lettre ne s’antidate pas : une demande déjà faite s’y rappelle', () => {
  const t = texte({ r: { demande: '2026-09-09', premier_mois: '2026-10' } });
  assert.match(t, /^Le 25 décembre 2026\n/);
  assert.match(t, /je vous ai demandé le 9 septembre 2026 la révision prévue au 20 juillet 2026/);
  assert.match(t, /dû en octobre 2026/);
  assert.doesNotMatch(texte(), /je vous ai demandé/);
  assert.match(texte({ r: { demande: '2026-12-20', enregistree_le: '2026-12-20' } }), /^Le 20 décembre 2026\n[\s\S]*je vous demande la révision/, 'refaite plus tard, elle ne change pas de jour');
  // Rouverte plus tard, elle garde sa date, et l'écran dit ce que ça implique.
  const tard = vue({ jour: '2027-01-08' }).corps;
  assert.match(net(tard), /Elle porte la date du 25 décembre 2026\. Si vous ne l’avez pas envoyée ce jour-là, annulez la révision et refaites-la/);
  assert.match(net(tard), /Le 25 décembre 2026 Objet/);
  assert.doesNotMatch(net(vue({ r: { demande: '2026-09-09' }, jour: '2027-01-08' }).corps), /Elle porte la date/, 'la demande est déjà partie');
  assert.doesNotMatch(net(vue({}).corps), /Elle porte la date/);
});

test('le meublé cite son article ; la Corse et l’outre-mer, leur indice ; un logement non soumis le dit', () => {
  assert.match(texte({ loc: { type_bail: 'Meublé' } }), /des articles 17-1 et 25-9 de la loi du 6 juillet 1989/);
  assert.doesNotMatch(texte(), /25-9/);
  assert.match(texte({ r: { indice: { ...REVISION.indice, zone: 'corse' } } }), /publié par l’Insee pour la Corse\./);
  assert.match(texte({ r: { indice: { ...REVISION.indice, zone: 'outremer' } } }), /publié par l’Insee pour l’outre-mer\./);
  const sans = texte({ r: { dpe: { non_soumis: true } } });
  assert.match(sans, /Ce logement n’est pas soumis au diagnostic de performance énergétique \(DPE\)\./);
  assert.doesNotMatch(sans, /classé/);
});

test('une hausse plus basse que le plafond : les deux montants se disent ; sans charges, rien n’est dit d’elles', () => {
  const t = texte({ r: { loyer_apres: 605 } });
  assert.match(t, /Loyer maximum \(600,00 × 148,37 ÷ 146,68\) : 606,91 €\nLoyer demandé, hors charges : 605,00 €/);
  assert.match(t, /vous aurez donc 665,00 € à régler/);
  assert.doesNotMatch(texte({ r: { charges: 0 } }), /charges restent|à régler/);
  // Une date de publication inconnue ne s'invente pas.
  const { avant, apres } = REVISION.indice;
  assert.match(texte({ r: { indice: { zone: 'metropole', avant: { ...avant, paru: null }, apres, maj: null } } }), /IRL du 2e trimestre 2025 : 146,68[\s\S]*Source des indices : Insee\.$/);
});

test('la dernière révision, pas une autre', () => {
  poser();
  injecter(app, { sfRev: { ...lire(app, 'sfRev'), loc: { ...BAIL, revisions: [{ ...REVISION, loyer_avant: 590, loyer_apres: 600, date_revision: '2025-07-20' }, REVISION] } } });
  assert.match(espaces(app.sfCourrierTexte(lire(app, 'sfReviserCourrier()'))), /prévue au 20 juillet 2026[\s\S]*606,91 €/);
});

test('au nom d’une SCI : son siège, son numéro, la ville de son greffe, et « nous »', () => {
  const sci = { mode_detention: 'sci', sci_id: 's' }, t = texte({ bien: sci, sci: SCI, adresse: '' });
  assert.match(t, /nous vous demandons la révision[\s\S]*nos salutations distinguées\.\n\nPour la SCI Exemple\n1 rue de l’Exemple\n75001 Paris\nSIREN 123 456 789 RCS Paris\n/);
  assert.doesNotMatch(t, /\b(je|mes)\b|Alex/);
  assert.match(texte({ bien: sci, sci: SCI, r: { demande: '2026-09-09' } }), /nous vous avons demandé le 9 septembre 2026/);
  assert.match(texte({ bien: sci, sci: { ...SCI, nom_sci: 'Les Tilleuls' } }), /\n\nPour Les Tilleuls\n/);
  // Le code de commerce veut les trois : ce qui manque se demande, avec sa source, et rien ne s'invente.
  for (const [plus, vide] of [[{ greffe_ville: null }, 'greffe'], [{ siret: '1234' }, 'siren'], [{ siret: null }, 'siren'], [{ adresse: null }, 'bailleur']]) {
    const f = vue({ bien: sci, sci: { ...SCI, ...plus } }).corps;
    assert.doesNotMatch(f, /id="rv-lettre"/, `sans ${vide}, la lettre s’affiche`);
    assert.match(f, new RegExp(`id="rv-ad-${vide}"`));
    assert.match(net(f), /Source : code de commerce, article R123-237\./);
  }
  assert.doesNotMatch(vue({ adresse: '' }).corps, /rv-ad-(greffe|siren)|R123-237/, 'une personne n’a ni greffe ni SIREN');
  assert.doesNotMatch(net(vue({ bien: sci, sci: SCI }).corps), /à la main/);
});

test('sans savoir au nom de qui écrire, pas de lettre : on demande', () => {
  const ou = plus => { const v = vue(plus); assert.doesNotMatch(v.corps, /rv-lettre|rv-ad-/); return v.corps; };
  assert.match(ou({ bien: { mode_detention: null } }), /Au nom de qui est ce bien[\s\S]*onclick="sfReviserBien\(\)"/);
  assert.match(ou({ bien: { mode_detention: 'sci', sci_id: 's' }, sci: null }), /Au nom de qui est ce bien/);
  assert.match(ou({ bien: { mode_detention: null, sci_id: 's' }, sci: SCI }), /Au nom de qui est ce bien/, 'une SCI rattachée ne dit pas qui détient');
  assert.match(ou({ profil: { first_name: ' ', last_name: null } }), /Il manque votre nom[\s\S]*sfGoParam\('compte'\)/);
});

test('une adresse manque : elle se demande une fois ; les deux se corrigent ensuite', () => {
  const form = plus => vue(plus).corps;
  for (const plus of [{ adresse: '' }, { bien: { adresse: null } }]) {
    const f = form(plus);
    assert.match(f, /id="rv-ad-bailleur"[\s\S]*id="rv-ad-logement"[\s\S]*Voir la lettre/);
    assert.doesNotMatch(f, /id="rv-lettre"/);
  }
  assert.match(form({ adresse: '' }), /Votre adresse, avec le code postal et la ville[\s\S]*value="12 rue des Lilas, appartement 4"/, 'ce qui est connu est repris');
  assert.match(form({ bien: { mode_detention: 'sci', adresse: null }, sci: SCI }), /Siège social de la société[\s\S]*value="1 rue de l’Exemple, 75001 Paris"/);
  poser();
  assert.match(app.sfReviserVueLettre().corps, /id="rv-lettre"/);
  app.sfReviserLettre(true);
  assert.match(app.sfReviserVueLettre().corps, /value="3 rue des Iris, 59000 Lille"[\s\S]*value="12 rue des Lilas, appartement 4"/);
});

/* Une base qui note chaque écriture, et peut refuser ou ne rien rendre. */
function base({ refus = {}, vide = {} } = {}) {
  const journal = [];
  lire(app, 'db').from = table => {
    const e = { table }, q = { select: () => q, update(v) { e.valeur = json(v); return q; }, eq(c, v) { e.filtre = [c, v]; return q; },
      then(ok, ko) { journal.push(e); return Promise.resolve(refus[table] ? { data: null, error: { message: 'refus' } } : { data: vide[table] ? [] : [{ id: 1 }], error: null }).then(ok, ko); } };
    return q;
  };
  return journal;
}
const saisir = (bailleur, logement) => Object.assign(lire(app, 'sfRev.adresses'), { bailleur, logement });

test('chaque adresse s’écrit là où elle vit, et seulement si elle change', async () => {
  let j = base();
  poser({ adresse: '', bien: { adresse: null } });
  saisir('  3 rue  des Iris, 59000 Lille ', '12 rue des Lilas');
  await app.sfReviserAdresses();
  assert.deepEqual(json(j), [{ table: 'user_preferences', valeur: { adresse_bailleur: '3 rue des Iris, 59000 Lille' }, filtre: ['user_id', 'u'] },
    { table: 'biens', valeur: { adresse: '12 rue des Lilas' }, filtre: ['id', 'b'] }]);
  assert.match(app.sfReviserVueLettre().corps, /id="rv-lettre"/, 'la lettre s’affiche');
  assert.match(espaces(app.sfCourrierTexte(lire(app, 'sfReviserCourrier()'))), /12 rue des Lilas, 59410 Anzin[\s\S]*3 rue des Iris\n59000 Lille/);
  assert.deepEqual([lire(app, 'userPrefs.adresse_bailleur'), lire(app, 'allBiens[0].adresse')], ['3 rue des Iris, 59000 Lille', '12 rue des Lilas'], 'le reste de l’application suit');

  j = base();
  poser({ bien: { mode_detention: 'sci', adresse: null }, sci: { ...SCI }, adresse: '' });
  saisir('5 quai Neuf, 69002 Lyon', '12 rue des Lilas');
  await app.sfReviserAdresses();
  assert.deepEqual(json(j).map(e => [e.table, e.valeur, e.filtre]), [['sci', { adresse: '5 quai Neuf, 69002 Lyon' }, ['id', 's']], ['biens', { adresse: '12 rue des Lilas' }, ['id', 'b']]]);

  // Le numéro et le greffe d'une SCI : un numéro impossible est refusé, le reste s'écrit d'un coup.
  j = base();
  poser({ bien: { mode_detention: 'sci' }, sci: { ...SCI, siret: null, greffe_ville: null } });
  Object.assign(lire(app, 'sfRev.adresses'), { siren: '12345', greffe: 'Lyon' });
  await app.sfReviserAdresses();
  assert.equal(j.length, 0, 'un SIREN de cinq chiffres passe');
  Object.assign(lire(app, 'sfRev.adresses'), { siren: '123 456 789', greffe: ' Lyon ' });
  await app.sfReviserAdresses();
  assert.deepEqual(json(j).map(e => [e.table, e.valeur]), [['sci', { siret: '123 456 789', greffe_ville: 'Lyon' }]]);
  assert.match(espaces(app.sfCourrierTexte(lire(app, 'sfReviserCourrier()'))), /SIREN 123 456 789 RCS Lyon/);

  j = base();
  poser(); app.sfReviserLettre(true);
  await app.sfReviserAdresses();
  assert.equal(j.length, 0, 'rien n’a changé, rien ne part');
});

test('une adresse vide, refusée ou envoyée deux fois : jamais une lettre bancale, jamais une saisie perdue', async () => {
  let j = base();
  poser({ adresse: '', bien: { adresse: null } });
  for (const [a, b] of [['', '12 rue'], ['3 rue', '  ']]) { saisir(a, b); await app.sfReviserAdresses(); }
  assert.equal(j.length, 0);
  for (const panne of [{ refus: { biens: true } }, { vide: { user_preferences: true } }]) {
    const vus = [], avant = app.showNotif;
    app.showNotif = (t, e) => vus.push([t, e]);
    base(panne);
    poser({ adresse: '', bien: { adresse: null } }); saisir('3 rue des Iris, 59000 Lille', '12 rue des Lilas');
    await app.sfReviserAdresses();
    app.showNotif = avant;
    assert.match(app.sfReviserVueLettre().corps, /value="3 rue des Iris, 59000 Lille"[\s\S]*value="12 rue des Lilas"/, 'ce qui a été tapé reste');
    assert.deepEqual(vus, [[`Adresses non enregistrées : ${panne.refus ? 'refus' : 'la fiche n’a pas pu être modifiée'}`, true]]);
    assert.equal(lire(app, 'sfRev.enCours'), false);
  }
  j = base();
  poser({ adresse: '', bien: { adresse: null } }); saisir('3 rue des Iris, 59000 Lille', '12 rue des Lilas');
  await Promise.all([app.sfReviserAdresses(), app.sfReviserAdresses()]);
  assert.equal(j.length, 2, 'deux appuis, un seul envoi de chaque');
});

/* Un jsPDF de papier : il note ce qu'on lui fait écrire. */
function papier({ sans = '' } = {}) {
  const vu = { textes: [], polices: [], fichiers: [] };
  app.jspdf = { jsPDF: function () {
    return { addFileToVFS: (n, f) => vu.polices.push(f), addFont() {}, setFont(n) { vu.police = n; }, setFontSize() {}, setProperties() {}, setLanguage() {}, setDrawColor() {}, setLineWidth() {}, setTextColor() {}, line() {},
      addPage() { vu.pages = (vu.pages || 1) + 1; }, getFont: () => ({ metadata: { characterToGlyph: x => sans.includes(String.fromCodePoint(x)) ? 0 : 7 } }), getTextWidth: t => t.length * 1.9,
      splitTextToSize: (t, large) => { const l = ['']; for (const m of t.split(' ')) { if ((l[l.length - 1] + m).length * 1.9 > large) l.push(''); l[l.length - 1] += (l[l.length - 1] ? ' ' : '') + m; } return l; },
      text: (t, x, y) => vu.textes.push(...[].concat(t).map(s => [s, x, y])), output: () => 'pdf' };
  } };
  app.fetch = async (u, o) => { vu.lu = [u, o?.integrity]; vu.lectures = (vu.lectures || 0) + 1; return { ok: true, arrayBuffer: async () => new Uint8Array([0, 1, 0, 0, 65]).buffer }; };
  app.sfTelechargerFichier = (nom, contenu) => vu.fichiers.push([nom, contenu]);
  injecter(app, { sfPolicePromesse: null });
  return vu;
}

test('le PDF dit les mêmes mots que le texte, dans sa propre police', async () => {
  const vu = papier();
  poser();
  assert.equal(vu.lectures, 1, 'la police attend déjà quand la lettre s’affiche');
  await app.sfReviserPdf();
  assert.deepEqual(json(vu.fichiers), [['20261225_Revision_du_loyer_Exemple.pdf', 'pdf']]);
  const mots = t => espaces(t).split(/\s+/).filter(m => m && m !== ':').sort();
  const c = lire(app, 'sfReviserCourrier()'), entete = [...c.de.slice(0, 1), ...c.a].join(' ');
  assert.deepEqual(mots(vu.textes.map(x => x[0]).join(' ')), mots(app.sfCourrierTexte(c) + ' ' + entete), 'un mot diffère entre le PDF et le texte');
  assert.equal(vu.polices[0], '\0\x01\0\0A', 'la police arrive en octets');
  assert.deepEqual(vu.lu, [lire(app, 'SF_POLICE_PDF.src'), lire(app, 'SF_POLICE_PDF.integrity')], 'lue avec son empreinte');
  assert.equal(vu.lectures, 1, 'chargée d’avance, une seule fois');
  assert.equal(vu.pages, undefined, 'une seule page');
  assert.ok(vu.textes.every(([, x, y]) => x >= 20 && x <= 190 && y > 15 && y < 290), 'rien hors de la feuille');
  assert.equal(lire(app, 'sfRev.enCours'), false);
  // Une adresse interminable passe à la page suivante, elle ne sort pas de la feuille.
  poser({ bien: { adresse: 'Résidence des Tilleuls '.repeat(13) }, adresse: 'Lieu-dit '.repeat(33) });
  await app.sfReviserPdf();
  assert.ok(vu.pages > 1 && vu.textes.every(([, , y]) => y < 290));
});

test('un nom que la police n’écrit pas, une panne, deux appuis : jamais un PDF illisible, jamais muet', async () => {
  const vus = [], avant = app.showNotif;
  app.showNotif = (t, e) => vus.push([t, e]);
  try {
    let vu = papier({ sans: '李' });
    poser({ loc: { nom: '李' } });
    await app.sfReviserPdf();
    assert.deepEqual([vu.fichiers.length, vus.pop()], [0, ['Un caractère de cette lettre ne s’écrit pas en PDF : copiez plutôt le texte.', true]]);
    vu = papier();
    const lecture = app.fetch;
    app.fetch = async () => ({ ok: false, arrayBuffer: async () => new Uint8Array(9).buffer });   // une page d'erreur n'est pas une police
    poser();
    await app.sfReviserPdf();
    assert.deepEqual([vu.fichiers.length, lire(app, 'sfRev.enCours')], [0, false]);
    assert.match(vus.pop()[0], /Le PDF n’a pas pu être préparé/);
    app.fetch = lecture;                             // la panne passée, la police se relit
    await Promise.all([app.sfReviserPdf(), app.sfReviserPdf()]);
    assert.equal(vu.fichiers.length, 1);
  } finally { app.showNotif = avant; }
});

test('copier donne le texte affiché ; refusée, la copie le dit', async () => {
  const vus = [], avant = app.showNotif, copies = [];
  app.showNotif = (t, e) => vus.push([t, !!e]);
  try {
    poser();
    app.navigator.clipboard.writeText = async t => { copies.push(t); };
    await app.sfReviserCopier();
    assert.equal(copies[0], app.sfCourrierTexte(lire(app, 'sfReviserCourrier()')));
    assert.equal(net(app.sfReviserVueLettre().corps).includes(net(copies[0])), true, 'ce qui se copie est ce qui se voit');
    assert.match(vus.pop()[0], /Texte copié/);
    app.navigator.clipboard.writeText = async () => { throw new Error('non'); };
    app.getSelection = () => ({ selectAllChildren() {} });
    await app.sfReviserCopier();
    assert.deepEqual(vus.pop(), ['Votre navigateur refuse la copie : le texte est sélectionné, copiez-le', true]);
  } finally { app.showNotif = avant; }
});

test('la lettre s’ouvre du succès et de l’historique, jamais d’une révision sans hausse', () => {
  poser();
  injecter(app, { sfRev: { ...lire(app, 'sfRev'), resume: { loyer: 606.91, avant: 600, premierMois: '2027-01', prochaine: '2027-07-20', changes: 0, garde: 0 } } });
  assert.match(app.sfReviserVueSucces().corps, /onclick="sfReviserLettre\(\)"/);
  assert.match(app.sfReviserHistoriqueBloc({ ...BAIL }), /onclick="sfReviserLettre\(\)"[\s\S]*Annuler la dernière révision/);
  const sans = app.sfReviserHistoriqueBloc({ ...BAIL, revisions: [REVISION, { date_revision: '2027-07-20', sans_hausse: 'renonce' }] });
  assert.doesNotMatch(sans, /sfReviserLettre/);
  assert.match(sans, /Revenir sur ce choix/);
});

test('un DPE plus récent que le bail : le joindre', () => {
  assert.doesNotMatch(net(vue({}).corps), /joignez-le/);
  assert.match(net(vue({ r: { dpe: { ...REVISION.dpe, date: '2026-03-01' } } }).corps), /plus récent que le bail : joignez-le/);
  assert.match(net(vue({}).corps), /en recommandé avec avis de réception\. Source : ANIL\./);
});

test('une adresse ou un nom piégés ne s’exécutent pas', () => {
  const piege = '"><img src=x onerror=alert(1)>';
  for (const plus of [{ adresse: piege, bien: { adresse: piege, ville: piege }, loc: { nom: piege }, profil: { first_name: piege, last_name: piege } }, { adresse: '', bien: { adresse: piege, ville: piege } },
    { bien: { mode_detention: 'sci', adresse: piege }, sci: { ...SCI, nom_sci: piege, adresse: piege } }]) {
    assert.doesNotMatch(vue(plus).corps, /<img/);
  }
});

test('les adresses en lignes, le numéro d’une société, le nom d’un fichier', () => {
  const lignes = t => Array.from(lire(app, 'sfAdresseLignes')(t)).map(espaces);
  assert.deepEqual(lignes('3 rue des Lilas, 59000 Lille'), ['3 rue des Lilas', '59000 Lille']);
  assert.deepEqual(lignes('3 rue des Lilas 59000 Lille Cedex 9'), ['3 rue des Lilas', '59000 Lille Cedex 9']);
  assert.deepEqual(lignes('Bâtiment B, 3 rue des Lilas'), ['Bâtiment B, 3 rue des Lilas']);
  assert.deepEqual(lignes('Lot 12345 Les Pins, 59000 Lille'), ['Lot 12345 Les Pins', '59000 Lille']);
  assert.deepEqual(lignes('10 Downing Street, London SW1A 2AA'), ['10 Downing Street, London SW1A 2AA']);
  const logement = b => Array.from(app.sfAdresseLogement({ ...BIEN, ...b })).map(espaces);
  assert.deepEqual(logement({ adresse: '12 rue des Lilas 59410 Anzin' }), ['12 rue des Lilas', '59410 Anzin'], 'la ville une seule fois');
  assert.deepEqual(['12345678900019', '123 456 789', '1234', null].map(x => espaces(app.sfSiren(x))), ['123 456 789', '123 456 789', '', '']);
  assert.equal(app.sfNomPdf('2026-12-25', 'Révision du loyer', 'Nguyễn / ../Łukasz'), '20261225_Revision_du_loyer_Nguyen_Łukasz.pdf');
  assert.equal(app.bkdocFilename('T2 lumineux, 59 m² (Anzin)'), '20261225_Demande_de_financement_T2_lumineux_59_m_Anzin.pdf', 'le dossier banque suit la même règle');
});
