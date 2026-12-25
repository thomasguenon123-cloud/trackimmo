/* LE DOCUMENT : QUITTANCE OU REÇU (THO-13, v=126).
   Il est signé, et il fait preuve. Ces gardes empêchent : une somme que le locataire n'a pas versée
   lui-même (l'aide au logement versée au bailleur) ; un logement conventionné sans son loyer
   maximal ; une réponse supposée ; un document qui changerait avec les fiches après coup ; un mot du
   modèle de l'ANIL ou de la loi retouché ; un PDF qui ne dirait pas ce que l'écran montre.
   Validées PAR MUTATION le 25/12/2026. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { charger, injecter, lire } = require('./charger-app.js');

const app = charger({ maintenant: new Date('2026-12-25T12:00:00') });
const json = x => JSON.parse(JSON.stringify(x));
const espaces = t => String(t).replace(/[\u00A0\u202F]/g, ' ');
const officiel = f => fs.readFileSync(path.join(__dirname, '../docs/textes-officiels', f), 'utf8');

const LOC = { id: 'l', prenom: 'Sacha', nom: 'Exemple', date_entree: '2025-07-20', date_sortie: null };
const BIEN = { id: 'b', adresse: '12 rue des Lilas, appartement 4', code_postal: '59410', ville: 'Anzin', mode_detention: 'propre' };
const SCI = { id: 's', nom_sci: 'SCI Exemple', siret: '12345678900019', adresse: '1 rue de l’Exemple, 75001 Paris', greffe_ville: 'Paris' };
const LIGNE = { locataire_id: 'l', mois: 11, annee: 2026, loyer_du: 600, charges_dues: 60, statut: 'Payé', montant_encaisse: 600, charges_encaissees: 60, date_encaissement: '2026-11-05' };
const NON = { aide: false, aideTexte: '', conv: false, maxTexte: '', accTexte: '' };
injecter(app, { currentProfile: { first_name: 'Alex', last_name: 'Modèle' }, userPrefs: { adresse_bailleur: '3 rue des Iris, 59000 Lille' } });

const complet = (rep = {}, ligne = {}) => json(app.sfQuittanceComplete(app.sfQuittanceCalcul({ ...LIGNE, ...ligne }, LOC), { ...NON, ...rep }));
function valeurs({ rep = {}, ligne = {}, loc = {}, bien = {}, sci = null, jour = '2026-12-25' } = {}) {
  const l = { ...LOC, ...loc }, r = { ...NON, ...rep }, q = app.sfQuittanceCalcul({ ...LIGNE, ...ligne }, l, jour), c = app.sfQuittanceComplete(q, r);
  assert.equal(c.pret, true, 'témoin : ce cas donne un document : ' + JSON.stringify([q, c]));
  return app.sfQuittanceValeurs(q, c, { loc: l, bien: { ...BIEN, ...bien }, sci, jour, conventionne: r.conv });
}
const doc = plus => app.sfQuittanceDocument(valeurs(plus));
const texte = plus => { const c = doc(plus); return espaces([...c.de, ...c.a, c.date, c.titre, ...c.corps.flatMap(p => Array.isArray(p) ? p.map(l => l.join(' : ')) : [p]), c.signature, c.pied].join('\n')); };
const PARTIEL = { statut: 'Partiel', montant_encaisse: 400, charges_encaissees: 0 };

test('OFFICIEL — les textes dont le document dépend disent toujours cela', () => {
  const cch = officiel('code-construction-habitation-extraits.txt');
  for (const phrase of ['elle est déduite, par les soins de celui qui reçoit le versement, du montant du loyer et des dépenses accessoires de logement',
    'Cette déduction doit être portée à la connaissance du bénéficiaire, locataire ou propriétaire du logement.',
    'Il porte cette déduction à la connaissance de l\'allocataire.',
    'Le bailleur précise sur la quittance le montant du loyer principal dû, des loyers accessoires s\'il y a lieu, des charges locatives et le cas échéant le montant de l\'aide personnalisée au logement',
    'La quittance doit comporter le montant du loyer maximal du logement.',
    // À qui va l'aide : ce qui permet de reprendre un « Non » d'un mois sur l'autre (THO-190), et ce qui peut y déroger.
    'L\'allocation de logement est versée, sur leur demande, au prêteur ou au bailleur.',
    'compris dans un patrimoine conventionné comportant moins de dix logements, l\'aide personnalisée est versée au bailleur ou au gestionnaire, s\'il en fait la demande. Faute d\'une telle demande, elle est versée au locataire.',
    'l\'organisme payeur demande au bailleur de lui indiquer s\'il souhaite être destinataire, en lieu et place du bénéficiaire, du versement de l\'aide personnelle au logement',
    'Dans le cas prévu à l\'article L. 824-3, le versement reprend au profit du bailleur']) assert.ok(cch.includes(phrase), phrase);
  // Où cette quittance vaut, et les deux mentions que Stonefolio ne distingue pas : l'écran les cite.
  const loi = officiel('loi-1989-extraits.txt'), article = n => loi.split(`===== Article ${n} `)[1].split('=====')[1];
  assert.match(article('25-3'), /Les articles 1er, 3, [\s\S]* 7-1, [\s\S]* 21, [\s\S]*sont applicables aux logements meublés\./);
  assert.match(article('25-12'), /Les articles 1er, [\s\S]* 7-1 [\s\S]* 21, [\s\S]*sont applicables au bail mobilité\./);
  assert.ok(article('7').includes('Il est inscrit sur l\'avis d\'échéance et porté sur la quittance remise au locataire.'));
  assert.ok(article('23-1').includes('est inscrite sur l\'avis d\'échéance et portée sur la quittance remise au locataire.'));
  const com = officiel('code-commerce-extraits.txt');
  for (const phrase of ['sur toutes correspondances et tous récépissés concernant son activité et signés par elle ou en son nom', 'La mention RCS suivie du nom de la ville où se trouve le greffe où elle est immatriculée']) assert.ok(com.includes(phrase), phrase);
});

test('la quittance reprend les mots du modèle de l’ANIL', () => {
  const t = texte();
  assert.equal(t, ['Alex Modèle', '3 rue des Iris', '59000 Lille', 'Sacha Exemple', '12 rue des Lilas, appartement 4', '59410 Anzin', 'Fait le 25 décembre 2026',
    'Quittance de loyer du mois de novembre 2026',
    'Adresse de la location : 12 rue des Lilas, appartement 4, 59410 Anzin',
    'Je soussigné(e) Alex Modèle, propriétaire du logement désigné ci-dessus, déclare avoir reçu de Sacha Exemple la somme de six cent soixante euros (660,00 €), au titre du paiement du loyer et des charges pour la période de location du 1er novembre 2026 au 30 novembre 2026 et lui en donne quittance, sous réserve de tous mes droits.',
    'Détail du règlement :', 'Loyer : 600,00 €', 'Charges : 60,00 €', 'Total : 660,00 €',
    'Date du dernier paiement : 5 novembre 2026.', 'Alex Modèle',
    'Cette quittance annule tous les reçus qui auraient pu être établis précédemment en cas de paiement partiel du montant du présent terme. Elle est à conserver pendant trois ans par le locataire (loi n° 89-462 du 6 juillet 1989 : art. 7-1).'].join('\n'));
});

test('un paiement partiel : un reçu, ce qui reste à recevoir, et la phrase de la loi, mot pour mot', () => {
  const t = texte({ ligne: PARTIEL });
  assert.match(t, /\nReçu pour un paiement partiel du loyer de novembre 2026\n/);
  assert.match(t, /déclare avoir reçu à ce jour de Sacha Exemple la somme de quatre cents euros \(400,00 €\), au titre d’un paiement partiel du loyer et des charges pour la période de location du 1er novembre 2026 au 30 novembre 2026, sous réserve de tous mes droits\.\n/);
  assert.match(t, /Loyer : 400,00 €\nCharges : 0,00 €\nTotal reçu à ce jour : 400,00 €\nReste à recevoir pour cette période : 260,00 €\.\nDate du dernier paiement : 5 novembre 2026\./);
  // La somme est cumulée : deux reçus d'affilée, 300 € puis 400 €, se liraient 700 € versés.
  assert.match(t, /\nCe reçu annule tous les reçus qui auraient pu être établis précédemment pour la même période\. «/);
  assert.doesNotMatch(t, /quittance/i, 'un reçu ne donne quittance de rien');
  const citation = t.match(/« (.+?) » \(loi n° 89-462 du 6 juillet 1989 : art\. 21\)\.$/)?.[1];
  assert.ok(citation && espaces(officiel('loi-1989-extraits.txt').split('===== Article 21 ')[1].split('=====')[1]).includes(citation), 'la loi citée n’est pas celle du dépôt : ' + citation);
  assert.doesNotMatch(texte(), /Reste|à ce jour/);
  // Le mois peut attendre une aide que la Caf verse au bailleur : rien ne dit que c'est le locataire qui doit.
  assert.doesNotMatch(t, /dû/);
});

test('une aide versée au bailleur : la somme est celle du locataire, et la déduction se voit', () => {
  const t = texte({ rep: { aide: true, aideTexte: '215,40' } });
  assert.match(t, /avoir reçu de Sacha Exemple la somme de quatre cent quarante-quatre euros et soixante centimes \(444,60 €\), au titre du paiement/);
  assert.match(t, /Total : 660,00 €\nAide au logement versée directement au bailleur, déduite : − 215,40 €\nSomme versée par le locataire : 444,60 €\n/);
  assert.match(texte({ ligne: PARTIEL, rep: { aide: true, aideTexte: '215,40' } }), /cent quatre-vingt-quatre euros et soixante centimes \(184,60 €\)[\s\S]*Total reçu à ce jour : 400,00 €\nAide [\s\S]*184,60 €\nReste à recevoir pour cette période : 260,00 €/);
  assert.doesNotMatch(texte(), /[Aa]ide/);
  // Au centime : 0,1 + 0,2 ne laisse pas de poussière.
  assert.equal(complet({ aide: true, aideTexte: '215,41' }, { loyer_du: 600.3, montant_encaisse: 600.3 }).verse, 444.89);
});

test('une aide impossible est refusée, et sa raison se dit', () => {
  const refus = (t, ligne) => { const c = complet({ aide: true, aideTexte: t }, ligne); assert.deepEqual([c.pret, c.aide, c.verse], [false, null, null], t); return espaces(c.erreurs.aide); };
  assert.match(refus(''), /Indiquez le montant/);
  for (const t of ['abc', '0', '-20']) assert.match(refus(t), /en chiffres/, t);
  assert.match(refus('660,01'), /C’est plus que les 660,00 € pointés/);
  assert.match(refus('660'), /le locataire n’a rien versé lui-même, et Stonefolio ne prépare pas ce document/);
  assert.match(refus('400', PARTIEL), /n’a rien versé lui-même/);
  assert.equal(complet({ aide: true, aideTexte: '659,99' }).verse, 0.01);
  assert.equal(complet({ aide: true, aideTexte: '1 00,5' }).aide, 100.5, 'un montant s’écrit comme il s’affiche');
});

test('rien n’est supposé : sans les deux réponses, pas de document', () => {
  assert.equal(complet({ aide: null }).pret, false);
  assert.equal(complet({ conv: null }).pret, false);
  assert.equal(complet().pret, true);
  assert.equal(complet({ conv: null }, PARTIEL).pret, true, 'le loyer maximal concerne la quittance, pas le reçu');
});

test('un logement conventionné : loyer principal, loyer accessoire et loyer maximal', () => {
  const t = texte({ rep: { conv: true, maxTexte: '712,50', accTexte: '45' } });
  assert.match(t, /Loyer principal : 555,00 €\nLoyer accessoire : 45,00 €\nCharges : 60,00 €\nTotal : 660,00 €\n/);
  assert.match(t, /\nLoyer maximal du logement : 712,50 € par mois\.\n/);
  assert.match(texte({ rep: { conv: true, maxTexte: '712,50' } }), /Loyer principal : 600,00 €\nCharges/, 'sans accessoire, aucune ligne vide');
  assert.doesNotMatch(texte(), /maximal|principal/);
  assert.doesNotMatch(texte({ ligne: PARTIEL, rep: { conv: true, maxTexte: '712,50' } }), /maximal/);
  // Un maximum plus bas que le loyer : on le signale, la quittance reste due.
  const max = (maxTexte, accTexte = '') => { const c = complet({ conv: true, maxTexte, accTexte }); return [c.pret, c.depasse]; };
  assert.deepEqual([max('599,99'), max('600'), max('560', '40'), max('559,99', '40')], [[true, true], [true, false], [true, false], [true, true]]);
  assert.equal(complet().depasse, false);
  const e = rep => { const c = complet({ conv: true, ...rep }); assert.equal(c.pret, false, JSON.stringify(rep)); return [c.erreurs.max, c.erreurs.acc].map(espaces); };
  assert.match(e({})[0], /il est écrit dans la convention/);
  for (const v of ['0', 'x']) assert.match(e({ maxTexte: v })[0], /en chiffres/);
  assert.match(e({ maxTexte: '700', accTexte: 'x' })[1], /en chiffres/);
  assert.match(e({ maxTexte: '700', accTexte: '600' })[1], /plus que le loyer de ce mois/);
});

test('au nom d’une société : son siège, son numéro, la ville de son greffe, et « ses droits »', () => {
  const t = texte({ bien: { mode_detention: 'sci' }, sci: SCI });
  assert.match(t, /^SCI Exemple\n1 rue de l’Exemple\n75001 Paris\nSIREN 123 456 789 RCS Paris\nSacha/);
  assert.match(t, /\nLa SCI Exemple, propriétaire du logement désigné ci-dessus, déclare [\s\S]* et lui en donne quittance, sous réserve de tous ses droits\./);
  assert.match(t, /\nPour la SCI Exemple\n/);
  assert.doesNotMatch(t, /soussigné|mes droits|Alex/);
  assert.match(texte({ bien: { mode_detention: 'sci' }, sci: { ...SCI, nom_sci: 'Les Tilleuls' } }), /\nLa société Les Tilleuls, propriétaire[\s\S]*\nPour Les Tilleuls\n/);
  assert.match(texte({ bien: { mode_detention: 'sci' }, sci: { ...SCI, nom_sci: 'Société des Iris' } }), /\nLa Société des Iris, propriétaire/);
});

test('la période, les élisions, et l’adresse d’un locataire parti', () => {
  const avril = texte({ ligne: { mois: 4, date_encaissement: '2026-04-05' } }), aout = texte({ ligne: { ...PARTIEL, mois: 8, date_encaissement: '2026-08-05' } });
  assert.match(avril, /Quittance de loyer du mois d’avril 2026[\s\S]*du 1er avril 2026 au 30 avril 2026/);
  assert.match(aout, /du loyer d’août 2026/);
  assert.match(texte({ ligne: { mois: 7, annee: 2025, date_encaissement: '2025-07-20' } }), /du 20 juillet 2025 au 31 juillet 2025/);
  const parti = doc({ loc: { date_sortie: '2026-11-12' } });
  assert.deepEqual(json(parti.a), ['Sacha Exemple'], 'il n’habite plus là');
  assert.match(texte({ loc: { date_sortie: '2026-11-12' } }), /Adresse de la location : 12 rue des Lilas[\s\S]*du 1er novembre 2026 au 12 novembre 2026/);
  assert.equal(doc({ loc: { date_sortie: '2026-12-25' } }).a.length, 3, 'le dernier jour, il y est encore');
});

test('le document ne dépend que de ce que l’archive garde', () => {
  const plus = { rep: { aide: true, aideTexte: '200', conv: true, maxTexte: '700' }, bien: { mode_detention: 'sci' }, sci: SCI }, v = valeurs(plus);
  assert.deepEqual(json(app.sfQuittanceDocument(json(v))), json(doc(plus)), 'relu en base, il ne dit plus la même chose');
  assert.deepEqual(Object.keys(json(v)).sort(), ['aide', 'bailleur', 'charges', 'convention', 'conventionne', 'date_paiement', 'jour', 'locataire', 'logement', 'loyer', 'periode', 'reste', 'total', 'type', 'verse']);
  assert.doesNotMatch(texte(plus), /undefined|null|NaN|\[object/);
  assert.equal(json(valeurs({ ligne: PARTIEL })).conventionne, null, 'non demandé pour un reçu, donc pas répondu');
  assert.deepEqual([v.conventionne, valeurs().conventionne], [true, false], 'la réponse se garde : la quittance suivante la reprend');
});

/* Un jsPDF de papier : il note ce qu'on lui fait écrire. */
function papier() {
  const vu = [];
  app.jspdf = { jsPDF: function () { return { addFileToVFS() {}, addFont() {}, setFont() {}, setFontSize() {}, setProperties: p => { vu.proprietes = p; }, setLanguage() {}, setDrawColor() {}, setLineWidth() {}, setTextColor() {}, line() {}, addPage() { vu.pages = 2; },
    getFont: () => ({ metadata: { characterToGlyph: () => 7 } }), getTextWidth: t => t.length * 1.9,
    splitTextToSize: (t, large) => { const l = ['']; for (const m of t.split(' ')) { if ((l[l.length - 1] + m).length * 1.9 > large) l.push(''); l[l.length - 1] += (l[l.length - 1] ? ' ' : '') + m; } return l; },
    text: (t, x, y) => vu.push(...[].concat(t).map((s, i) => [s, x, y + i * 3.5])), output: () => 'pdf' }; } };
  app.fetch = async () => ({ ok: true, arrayBuffer: async () => new Uint8Array(5).buffer });
  injecter(app, { sfPolicePromesse: null });
  return vu;
}

test('le PDF et l’aperçu disent les mêmes mots, le titre sans « Objet »', async () => {
  const mots = t => espaces(t).split(/\s+/).filter(Boolean).sort();
  for (const plus of [{}, { ligne: PARTIEL }, { rep: { aide: true, aideTexte: '200', conv: true, maxTexte: '700', accTexte: '30' }, bien: { mode_detention: 'sci' }, sci: SCI }]) {
    const vu = papier(), c = doc(plus);
    assert.equal(await app.sfCourrierPdf(c), 'pdf');
    const apercu = app.sfCourrierHtml(c).replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'");
    assert.deepEqual(mots(vu.map(x => x[0]).join(' ')), mots(apercu));
    assert.doesNotMatch(apercu, /Objet/);
    assert.equal(espaces(vu.proprietes.title), espaces(c.titre));
    assert.equal(vu.pages, undefined, 'une seule page');
    assert.ok(vu.every(([, x, y]) => x >= 20 && x <= 190 && y > 15 && y < 292), 'rien hors de la feuille : ' + Math.max(...vu.map(x => x[2])));
  }
});

test('des noms et des adresses piégés ne s’exécutent pas dans l’aperçu', () => {
  const p = '"><img src=x onerror=alert(1)>';
  injecter(app, { currentProfile: { first_name: p, last_name: p }, userPrefs: { adresse_bailleur: p } });
  try {
    const h = app.sfCourrierHtml(doc({ loc: { nom: p, prenom: p }, bien: { adresse: p, ville: p } }));
    assert.doesNotMatch(h, /<img/);
    assert.match(h, /&lt;img/, 'témoin');
  } finally { injecter(app, { currentProfile: { first_name: 'Alex', last_name: 'Modèle' }, userPrefs: { adresse_bailleur: '3 rue des Iris, 59000 Lille' } }); }
});
