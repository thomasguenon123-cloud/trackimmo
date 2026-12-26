/* LE COÛT D'UN BIEN, COMPTÉ UNE FOIS (v=114, THO-170 et THO-171).

   Un prix affiché par une agence comprend déjà ses honoraires. La fiche les
   ajoutait partout : une annonce à 490 000 €, dont 20 000 € d'honoraires, coûtait
   510 000 € — dans la mensualité estimée, le dossier banque et le comparateur
   fiscal. Ces gardes retiennent :
     · un seul endroit additionne le coût d'un bien ;
     · des frais « compris dans le prix » se lisent, sans s'ajouter ;
     · une fiche d'avant garde son total : rien ne change tout seul ;
     · les frais de notaire suivent le prix tant que personne ne les a dits ;
     · rien n'est envoyé ni proposé avant la migration jouée par Thomas. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { charger, injecter, lire } = require('./charger-app');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
const PREFS = { notaire_pct: 7, duree_credit_ans: 20, assurance_mois: 33, seuil_rentabilite: 5 };
const BIEN = { id: 'b1', prix_affiche: 248640, frais_notaire: 18944, frais_agence: 11840, travaux: 1000, creation_sci: 200, frais_agence_inclus: true };
const AVANT = [{ id: 'b0' }], APRES = [{ id: 'b0', frais_agence_inclus: null }];
const app = (biens = APRES) => { const c = charger(); injecter(c, { userPrefs: PREFS, allBiens: biens }); c.showNotif = () => {}; return c; };

// Un formulaire de théâtre : les champs donnés existent, les autres non.
function formulaire(ctx, champs) {
  const els = Object.fromEntries(Object.entries(champs).map(([id, v]) => [id,
    { id, dataset: {}, style: {}, setAttribute() {}, removeAttribute() {}, classList: { contains: () => id !== 'f-titre', toggle() {} }, ...(v && typeof v === 'object' ? v : { value: v }) }]));
  ctx.document.getElementById = id => els[id] || null;
  return els;
}

test('un seul endroit additionne le coût d\'un bien', () => {
  // Deux postes additionnés ailleurs que dans la source unique : par leur colonne
  // (« b.travaux||0) + (b.frais_agence »), ou par les variables qui les portent.
  const POSTE = "(?:\\.|\\(')(?:frais_notaire|frais_agence|travaux|creation_sci)\\b";
  const somme = new RegExp(`${POSTE}[^;+]{0,20}\\+[^;+]{0,30}${POSTE}|\\bnotaire\\s*\\+\\s*travaux|\\btravaux\\s*\\+\\s*agence`, 'g');
  const debut = CODE.indexOf('function mfMontantAcquisition('), fin = CODE.indexOf('}', debut);
  assert.ok(debut > 0 && somme.test('(d.frais_notaire || 0) + (d.travaux || 0)') && CODE.slice(debut, fin).includes('sfFraisAgenceEnPlus(b)'), 'témoin : la garde reconnaît l\'addition de la source unique');
  somme.lastIndex = 0;
  const ailleurs = [...(CODE.slice(0, debut) + CODE.slice(fin)).matchAll(somme)].map(m => m[0].trim().slice(0, 90));
  assert.deepEqual(ailleurs, [], 'le coût s\'additionne ailleurs que dans mfMontantAcquisition()');
  assert.ok((CODE.match(/mfMontantAcquisition\(/g) || []).length >= 10, 'témoin : la source unique est appelée');
});

test('compris dans le prix : lus, jamais ajoutés ; une fiche d\'avant garde son total', () => {
  const ctx = app(), total = b => ctx.mfMontantAcquisition(b);
  assert.equal(total(BIEN), 248640 + 18944 + 1000 + 200, 'les honoraires sont comptés deux fois');
  assert.equal(total({ ...BIEN, frais_agence_inclus: false }), 248640 + 18944 + 1000 + 200 + 11840);
  assert.equal(total({ ...BIEN, frais_agence_inclus: null }), 248640 + 18944 + 1000 + 200 + 11840, 'une fiche d\'avant ne change pas de total toute seule');
  const { frais_agence_inclus, ...ancien } = BIEN;
  assert.equal(total(ancien), 248640 + 18944 + 1000 + 200 + 11840, 'colonne absente : comme avant');
  // Le comparateur fiscal, en propre : le même coût, sans la constitution d'une SCI.
  assert.equal(ctx.sfFiscalEntree(BIEN).cout, 248640 + 18944 + 1000);
});

test('les frais de notaire suivent le prix, sauf s\'ils ont été dits', () => {
  const ctx = app();
  // Estimés : le calcul. Dits par l'annonce, ou saisis : gardés.
  formulaire(ctx, { 'f-prix': '248 640', 'f-notaire': { value: '17 405', dataset: { auto: '1' } } });
  assert.equal(ctx.getFormData().frais_notaire, 17405);
  formulaire(ctx, { 'f-prix': '200 000', 'f-notaire': { value: '17 405', dataset: { auto: '1' } } });
  assert.equal(ctx.getFormData().frais_notaire, 14000, 'une estimation suit le prix');
  formulaire(ctx, { 'f-prix': '248 640', 'f-notaire': '18 944' });
  assert.equal(ctx.getFormData().frais_notaire, 18944, 'le montant de l\'annonce est remplacé par le calcul');
  // Au rouvrir, on reconnaît une estimation à ce qu'elle est le calcul.
  assert.equal(ctx.sfNotaireAuto({ prix_affiche: 200000, frais_notaire: 14000 }), true);
  assert.equal(ctx.sfNotaireAuto({ prix_affiche: 200000, frais_notaire: 0 }), true);
  assert.equal(ctx.sfNotaireAuto(null), true, 'une nouvelle fiche');
  assert.equal(ctx.sfNotaireAuto(BIEN), false);
});

test('le champ montre l\'estimation, la suit, et ne s\'écrit pas sous les doigts', () => {
  const ctx = app();
  const els = formulaire(ctx, { 'f-prix': '200 000', 'f-notaire': { value: '', dataset: { auto: '1' } }, 'f-notaire-mois': { textContent: '' } });
  ctx.document.querySelectorAll = () => [];
  ctx.sfnMaj();
  assert.equal(ctx.sfLireNombre(els['f-notaire'].value), 14000);
  assert.match(els['f-notaire-mois'].textContent, /^Soit 7.% du prix affiché\.$/);
  // On vide le champ pour y écrire : rien ne revient avant de l'avoir quitté.
  els['f-notaire'].value = '';
  ctx.document.activeElement = els['f-notaire'];
  ctx.sfnMaj();
  assert.equal(els['f-notaire'].value, '');
  ctx.document.activeElement = null;
  ctx.sfnMaj();
  assert.equal(ctx.sfLireNombre(els['f-notaire'].value), 14000, 'vidé puis quitté : retour à l\'estimation');
  const ferme = { target: { id: 'f-notaire', type: 'text', value: '18 944', dataset: { auto: '1' } }, type: 'input' };
  ctx.sfnSaisie(ferme);
  assert.equal(ferme.target.dataset.auto, '', 'écrire son montant arrête l\'estimation');
});

test('changer le prix sur la fiche : l\'estimation suit, un montant dit se garde', async () => {
  const envoyer = async bien => {
    const ctx = app([{ frais_agence_inclus: null, ...bien }]);
    injecter(ctx, { currentUser: { id: 'u' } });
    let patch = null;
    lire(ctx, 'db').from = () => { const q = { update: v => { patch = v; return q; }, eq: () => q, then: (ok, ko) => Promise.resolve({ error: null }).then(ok, ko) }; return q; };
    await ctx.inlineSaveBienField({ dataset: { id: bien.id, field: 'prix_affiche', type: 'number' }, classList: { add() {}, remove() {} } }, '210000');
    return JSON.parse(JSON.stringify(patch));
  };
  assert.deepEqual(await envoyer({ id: 'b1', prix_affiche: 200000, frais_notaire: 14000 }), { prix_affiche: 210000, frais_notaire: 14700 });
  assert.deepEqual(await envoyer({ id: 'b1', prix_affiche: 248640, frais_notaire: 18944 }), { prix_affiche: 210000 });
});

test('la case « Compris dans le prix affiché » : cochée par défaut, sauf sur une fiche qui les ajoutait', () => {
  const ctx = app(), champ = b => ctx.sfnChamp({ k: 'frais_agence', id: 'f-agence' }, b);
  const cochee = b => /id="f-agence-inclus" checked/.test(champ(b));
  assert.equal(cochee(null), true, 'nouvelle fiche');
  assert.equal(cochee({ frais_agence: 0, frais_agence_inclus: null }), true);
  assert.equal(cochee(BIEN), true);
  assert.equal(cochee({ ...BIEN, frais_agence_inclus: false }), false);
  assert.equal(cochee({ ...BIEN, frais_agence_inclus: null }), false, 'une fiche d\'avant : ses frais s\'ajoutaient, elle continue');
  const enregistre = (frais, checked) => { formulaire(ctx, { 'f-prix': '248 640', 'f-agence': frais, 'f-agence-inclus': { checked } }); return ctx.getFormData().frais_agence_inclus; };
  assert.deepEqual([enregistre('11 840', true), enregistre('11 840', false), enregistre('', true)], [true, false, null]);
});

test('avant la migration : ni « Maison », ni case, ni colonne envoyée ; les frais compris se disent sans se compter', () => {
  const ctx = app(AVANT);
  assert.ok(!Array.from(lire(ctx, 'TI_BIENS').TYPES).includes('Maison'), 'la base refuserait l\'enregistrement');
  assert.doesNotMatch(ctx.sfnChamp({ k: 'frais_agence', id: 'f-agence' }, null), /f-agence-inclus/);
  formulaire(ctx, { 'f-prix': '248 640', 'f-agence': '11 840' });
  assert.ok(!('frais_agence_inclus' in ctx.getFormData()), 'une colonne absente ferait échouer tout l\'enregistrement');
  const colle = biens => {
    const c = app(biens);
    const els = formulaire(c, { 'sfn-annonce-texte': 'Prix : 210 000 € honoraires inclus. Prix hors honoraires : 200 000 €', 'sfn-annonce-bilan': { innerHTML: '' },
      'f-prix': '', 'f-agence': '', 'f-agence-inclus': { checked: false } });
    c.document.querySelectorAll = () => [];
    c.sfnRemplirDepuisAnnonce();
    return { agence: c.sfLireNombre(els['f-agence'].value), coche: els['f-agence-inclus'].checked, bilan: els['sfn-annonce-bilan'].innerHTML };
  };
  const avant = colle(AVANT), apres = colle(APRES);
  assert.equal(avant.agence, null, 'remplis, ils s\'ajouteraient au prix qui les comprend déjà');
  assert.match(avant.bilan, /Frais d'agence annoncés : 10.000.€, déjà compris dans le prix/);
  assert.deepEqual([apres.agence, apres.coche], [10000, true]);
  assert.match(apres.bilan, /10.000.€, compris dans le prix/);
  // Après elle, « Maison » se propose partout où le type se choisit.
  assert.ok(Array.from(lire(app(), 'TI_BIENS').TYPES).includes('Maison'));
});

test('l\'annonce remplit les frais de notaire à la place de l\'estimation', () => {
  const ctx = app();
  const els = formulaire(ctx, { 'sfn-annonce-texte': 'Prix : 189 000 €\nFrais de notaire estimés (8%)\n15 120 €', 'sfn-annonce-bilan': { innerHTML: '' },
    'f-prix': '', 'f-notaire': { value: '', dataset: { auto: '1' } } });
  ctx.document.querySelectorAll = () => [];
  ctx.sfnRemplirDepuisAnnonce();
  assert.equal(ctx.sfLireNombre(els['f-notaire'].value), 15120);
  assert.equal(ctx.getFormData().frais_notaire, 15120, 'enregistré, le montant redevenait une estimation');
  assert.match(els['sfn-annonce-bilan'].innerHTML, /<span>Frais de notaire<\/span><b>15.120.€<\/b>/);
});

test('la fiche : compris, ils se lisent sans entrer dans le total ni dans les parts', async () => {
  const rendre = async inclus => {
    const ctx = app([{ ...BIEN, titre: 'Maison', statut: 'Renseignements Web', travaux: 0, creation_sci: 0, frais_agence_inclus: inclus }]);
    injecter(ctx, { currentUser: { id: 'u' }, currentProfile: { role: 'user' }, sfBiensCharges: true, currentBienId: 'b1', currentPage: 'bien-detail', bienDetailTab: 'finances' });
    ctx.sfTauxParDefaut = async () => null;
    const el = { innerHTML: '' };
    await ctx.renderBienDetail(el);
    const html = el.innerHTML.replace(/[\u00a0\u202f]/g, ' ');
    const ligne = html.slice(html.indexOf("Frais d'agence"), html.indexOf('Constitution de la SCI'));
    assert.ok(ligne.includes('11 840 €'), 'témoin : le montant se lit');
    const barre = [...html.matchAll(/class="sff-split__s" style="width:([\d.]+)%/g)].reduce((s, m) => s + Number(m[1]), 0);
    assert.ok(Math.abs(barre - 100) < 0.01, `les parts font ${barre} %`);
    return { barre: [...html.matchAll(/class="sff-split__s"[^>]*title="([^"]*)"/g)].map(m => m[1]), total: /Coût total de l'opération<\/span>\s*<span[^>]*>([^<]+)</.exec(html)[1], ligne };
  };
  const compris = await rendre(true), enPlus = await rendre(false);
  assert.deepEqual([compris.total, enPlus.total], ['267 584 €', '279 424 €']);
  assert.ok(!compris.barre.some(t => t.includes('agence')) && enPlus.barre.some(t => t.includes('agence')), 'la barre montre un poste qui n\'entre pas dans le total');
  assert.match(compris.ligne, /compris dans le prix affiché[\s\S]*sff-line__p">—</);
  assert.doesNotMatch(enPlus.ligne, /compris dans le prix/);
  assert.match(enPlus.ligne, /sff-line__p">4 %/);
  assert.doesNotMatch(CODE, /Frais de notaire \(7/, 'un taux écrit en dur, faux dès que le montant est dit');
});

test('le dossier banque et l\'export disent le même coût que la fiche', () => {
  const ctx = app(), bien = { ...BIEN, titre: 'Maison', type_bien: 'Maison', ville: 'Pont-Audemer', surface_m2: 124 };
  const dossier = b => Array.from(ctx.bkdocBuildPages({ bien: b, preset: { nom: 'Banque Exemple', couleur_primaire: '#000', couleur_secondaire: '#000', couleur_accent: '#000' }, profil: {}, photoUrls: [], extraPhotos: 0 })).join('').replace(/[\u00a0\u202f]/g, ' ');
  const html = dossier(bien);
  assert.match(html, /Maison située à Pont-Audemer[^.]*, destinée à la location/);
  assert.match(dossier({ ...bien, type_bien: 'T3' }), /T3 situé à Pont-Audemer[^.]*, destiné à la location/);
  assert.match(html, /Frais d'agence \(compris dans le prix\)<\/span><b>11 840 €/);
  assert.match(html, /Total acquisition<\/span><b>268 784 €/);
  assert.match(dossier({ ...bien, frais_agence_inclus: null }), /Frais d'agence<\/span>[\s\S]*Total acquisition<\/span><b>280 624 €/);
  let csv = '';
  ctx.tiTelechargerCsv = (nom, contenu) => { csv = contenu; return nom; };
  ctx.exportBiensCSV([bien]);
  const [entetes, ligne] = csv.trim().split(/\r?\n/).map(l => l.split(';'));
  assert.match(entetes.at(-1), /Coût total de l'opération/, 'en dernier : aucune colonne ne se déplace');
  assert.equal(ligne.at(-1), '268784');
});

test('un compte sans aucun bien pose la question à la base, une seule fois', async () => {
  for (const [error, attendu] of [[null, true], [{ message: 'column does not exist' }, false]]) {
    const ctx = app([]);
    let demandes = 0;
    lire(ctx, 'db').from = () => { demandes++; const q = { select: () => q, limit: () => Promise.resolve({ error }) }; return q; };
    assert.equal(ctx.sfBiensV114(), false, 'sans réponse, rien ne se propose');
    await ctx.sfVerifierBiensColonne('frais_agence_inclus'); await ctx.sfVerifierBiensColonne('frais_agence_inclus');
    assert.deepEqual([ctx.sfBiensV114(), demandes], [attendu, 1]);
  }
  assert.match(CODE, /async function renderNouveau[\s\S]{0,400}await Promise\.all\(\['frais_agence_inclus', 'dpe_classe', 'date_achat'\]\.map\(sfVerifierBiensColonne\)\);/, 'demandé avant de dessiner la fiche');
});

test('le script joué par Thomas : le type et la colonne ensemble, et rien d\'autre', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase/sql/MIGRATION-MAISON-ET-FRAIS.sql'), 'utf8');
  const code = sql.replace(/^\s*--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const types = [.../type_bien = any \(array\[([^\]]+)\]/i.exec(code)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.deepEqual(types, Array.from(lire(app(), 'TI_BIENS').TOUS_LES_TYPES), 'la base et l\'application ne disent pas les mêmes types');
  assert.match(code, /add column if not exists frais_agence_inclus boolean/i);
  assert.match(code, /^\s*begin;[\s\S]*commit;/im, 'tout, ou rien');
  assert.doesNotMatch(code, /\b(?:update|delete|truncate|drop table|drop column)\b/i, 'aucune ligne n\'est touchée');
});
