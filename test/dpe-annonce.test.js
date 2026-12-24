/* LA CLASSE ÉNERGIE D'UNE ANNONCE (THO-11, v=120).

   Elle est obligatoire dans une annonce, et décide de la location et du loyer : se
   tromper d'une lettre coûte cher. RÈGLE UNIQUE : JAMAIS UNE CLASSE DEVINÉE.
   Un cas par façon de se tromper, relevé sur de vraies pages Bien'ici (24/12/2026) ou
   sur les libellés des portails : l'échelle sans lettre marquée, deux classes
   différentes, une annonce voisine, l'énergie et le climat confondus, « DPE A VENIR ».
   Le favori, qui ramasse les lettres dessinées : envoyer-stonefolio.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter, lire } = require('./charger-app');

const NOEL = new Date(2026, 11, 24, 12);
const app = () => { const c = charger({ maintenant: NOEL }); c.showNotif = () => {}; return c; };
const ctx = app();
const json = x => JSON.parse(JSON.stringify(x));
const plat = s => String(s).replace(/[\u00a0\u202f]/g, ' ').replace(/’/g, "'");
// « énergie/climat », ou « ? » quand la lecture a un doute à dire.
const classes = texte => { const r = ctx.sfDpeConclure(ctx.sfDpeIndices(texte)); return r.dpe_doute ? '?' : `${r.dpe_classe ?? '-'}/${r.ges_classe ?? '-'}`; };
const doute = texte => plat(ctx.sfDpeConclure(ctx.sfDpeIndices(texte)).dpe_doute || '');

/* La partie énergie d'une vraie page Bien'ici, dans l'ordre exact de son texte ;
   les valeurs sont inventées. */
const BIENICI = (l = 'F', g = 'C') => `2ème étage
Date de réalisation du DPE : 30 mai 2025
DIAGNOSTIC DE PERFORMANCE ÉNERGÉTIQUE

Performance énergétique

Consommation
(énergie primaire)
436
kWh/m2.an
Émissions
17*
kgCO2/m2.an
${l}
${'FG'.includes(l) ? 'passoire\nénergétique\n' : ''}
Performance climatique

* Dont émissions de gaz à effet de serre
${g}
17
kgCO2/m2.an
Diagnostic réalisé après le 1er juillet 2021 (afficher le schéma complet)
${'FG'.includes(l) ? `\nLogement à consommation énergétique excessive : classe ${l}\n` : ''}
Montant estimé des dépenses annuelles d’énergie pour un usage standard :

Entre 1 020 € et 1 430 € par an

Prix moyens des énergies indexés au 30 mai 2025 (abonnement compris)
SERVICES PARTENAIRES`;

// ─── Le texte ──────────────────────────────────────────────────────────────

test('la classe énergie et la classe climat, comme les annonces les écrivent', () => {
  for (const [texte, attendu] of [
    ['Classe énergie : E - Classe climat : B', 'E/B'], ['CLASSE ENERGIE : F CLASSE CLIMAT : C', 'F/C'], ['Étiquette énergie E, étiquette climat A', 'E/A'],
    ['DPE : D', 'D/-'], ['DPE classe D', 'D/-'], ['DPE D GES B', 'D/B'], ['DPE: E (245 kWh/m²/an), GES: C (30 kg)', 'E/C'], ['DPE (D) – GES (B)', 'D/B'],
    ['Diagnostic de performance énergétique (DPE) : D', 'D/-'], ['Classe énergie\nD\nGES\nB', 'D/B'], ['Énergie : C / Climat : A', 'C/A'],
    ['DPE/GES : D/B', 'D/B'], ['DPE - GES : D - B', 'D/B'], ['Classes énergie et climat : D et B', 'D/B'],
    ['Classe énergie : A (45 kWh)', 'A/-'], ['DPE A, chauffage neuf', 'A/-'],
    // « A0 » (01/01/2027) : une mention sur l'étiquette d'un logement classé A, pas une classe de plus.
    ['DPE : A0', 'A/-'],
  ]) assert.equal(classes(texte), attendu, texte);
  assert.equal(classes(BIENICI('F', 'C')), 'F/C', 'la vraie page');
  assert.equal(classes(BIENICI('D', 'B')), 'D/B');
});

test('RÈGLE — une échelle, ou deux lettres pour un seul mot, ne sont pas une classe', () => {
  const echelle = 'A\nB\nC\nD\nE\nF\nG';
  for (const t of [`Classe énergie\n${echelle}\nGES\n${echelle}`, 'Classe énergie : A B C D E F G', 'DPE de A à G', 'DPE : D/B', 'DPE D ou E', 'DPE A, B, C']) assert.equal(classes(t), '?', t);
  assert.match(doute(`Classe énergie\n${echelle}`), /n'a pas pu être lue : reportez-la vous-même/);
  // L'échelle du climat seule ne dit rien de l'énergie, et n'invente pas de climat.
  assert.equal(classes(`DPE : D\nGES\n${echelle}`), 'D/-');
});

test('RÈGLE — l\'énergie et le climat ne se prennent jamais l\'un pour l\'autre', () => {
  assert.equal(classes('GES : B'), '-/B', 'le climat seul ne donne pas l\'énergie');
  assert.equal(classes('Performance climatique\n\n* Dont émissions de gaz à effet de serre\nC\n17'), '-/C');
  assert.equal(classes('Classe climat : A\nClasse énergie : G'), 'G/A');
  assert.equal(classes('Émissions de gaz à effet de serre : F. DPE : C'), 'C/F');
});

test('RÈGLE — « A » est aussi une préposition, et une promesse n\'est pas une classe', () => {
  for (const t of ['DPE A RENOUVELER', 'DPE A PROXIMITE DU METRO', "Classe énergie d'un logement", 'classe énergie des immeubles', "C'est un DPE C'est tout", 'DPE : d', 'classé D au DPE',
    'DPE projeté : C', 'DPE C après travaux', 'Après travaux, DPE C', 'DPE B potentiel', 'pour atteindre un DPE C', 'Appartement T3, bus C, bâtiment A', 'Chauffage au gaz, énergie solaire']) assert.equal(classes(t), '-/-', t);
  assert.equal(classes('DPE actuel : F, DPE projeté après travaux : C'), 'F/-');
  assert.equal(classes('DPE F (D après travaux)'), 'F/-');
  for (const t of ['DPE A VENIR', 'DPE A REFAIRE', 'DPE EN COURS', 'DPE en cours de réalisation']) assert.match(doute(t), /DPE en cours, d'après l'annonce/, t);
  assert.match(doute('DPE vierge'), /DPE vierge[\s\S]*n'est plus valable/);
});

test('RÈGLE — ce qui se contredit ne se tranche pas, et se dit', () => {
  assert.match(doute('DPE : C. Plus bas : DPE : E'), /se contredit sur la classe énergie \(C et E\)/);
  assert.match(doute('DPE : C. Non soumis au DPE.'), /\(« non soumis » et C\)/);
  assert.match(doute('DPE : C. Logement à consommation énergétique excessive'), /C et « consommation énergétique excessive », réservée aux classes F et G/);
  assert.match(doute('Logement à consommation énergétique excessive'), /est classé F ou G\. Demandez laquelle/);
  assert.equal(classes('DPE : G. Logement à consommation énergétique excessive.'), 'G/-', 'témoin');
  assert.equal(classes('DPE : D. Classe énergie : D'), 'D/-', 'deux fois la même');
  // Les kWh ne font pas la classe : une vraie annonce dit « F » et « 1 kWh ».
  assert.equal(classes('DPE : F (1 kWh/m²/an)'), 'F/-');
  assert.equal(classes('Consommation : 534 kWh/m²/an'), '-/-');
});

test('« non soumis » est une réponse, celle de l\'annonceur', () => {
  for (const t of ['Non soumis au DPE', 'DPE : non soumis', 'DPE : NS', 'DPE non requis', 'Performance énergétique\n\nNon soumis\n\nPerformance climatique\n\nNon soumis']) assert.equal(classes(t), 'NS/-', t);
});

test('la date, le numéro, les dépenses et l\'année de leurs prix', () => {
  const d = t => json(ctx.sfAnnonceDpeDetail(t));
  assert.deepEqual(d(BIENICI()), { dpe_date: '2025-05-30', dpe_numero: null, dpe_depense_min: 1020, dpe_depense_max: 1430, dpe_prix_energie: '30 mai 2025' });
  assert.equal(d('DPE réalisé le 30/05/2025').dpe_date, '2025-05-30');
  for (const t of ['Diagnostic réalisé après le 1er juillet 2021', 'DPE valable jusqu\'au 30/05/2035', 'DPE du 12 mars 2023. DPE du 14 avril 2024', 'DPE du 30/05/2031', 'Annonce publiée le 12/03/2026'])
    assert.equal(d(t).dpe_date, null, t);
  assert.equal(d('DPE n° 2369E0123456A').dpe_numero, '2369E0123456A');
  assert.equal(d('DPE 2369E0123456A, DPE 2369E0123457B').dpe_numero, null, 'deux numéros');
  const sous = t => { const x = d(t); return [x.dpe_depense_min, x.dpe_depense_max, x.dpe_prix_energie]; };
  assert.deepEqual(sous("Montant estimé des dépenses annuelles d'énergie pour un usage standard : entre 1 760 € et 2 530 € sur les années 2021, 2022 et 2023 (abonnements compris)."), [1760, 2530, '2021, 2022 et 2023']);
  assert.deepEqual(sous("Montant moyen estimé des dépenses annuelles d'énergie pour un usage standard, établi à partir des prix de l'énergie de l'année 2021 : 1230 € à 1720 €"), [1230, 1720, '2021']);
  assert.deepEqual(sous('Estimation de la facture énergétique\nentre 1760 et 2\u202f530 € / an'), [1760, 2530, null]);
  assert.deepEqual(sous("dépenses annuelles d'énergie : 1 870 € par an"), [1870, 1870, null]);
  assert.deepEqual(sous('Taxe foncière 980 €, charges annuelles 1 200 €'), [null, null, null]);
  assert.deepEqual(sous("Dépenses annuelles d'énergie : 90 € à 48 000 €"), [null, null, null], 'invraisemblable');
});

test('l\'étage du logement, jamais celui de l\'immeuble, du parking ni d\'une maison', () => {
  for (const [t, type, attendu] of [['au 3ème étage sur 5', 'T2', 3], ['2e étage', 'T2', 2], ['au 4e et dernier étage', 'T3', 4], ['Étage : 2/5', 'T2', 2], ['Étage\n3', 'T2', 3], ['premier étage sans ascenseur', 'T1', 1],
    ['Rez-de-chaussée', 'T2', 0], ['appartement situé au rez-de-chaussée', 'T2', 0], ['parking au 1er étage, appartement au 2e étage', 'T2', 2],
    ['immeuble de 5 étages', 'T2', null], ['Étages : 5', 'T2', null], ['commerces en rez-de-chaussée', 'T2', null], ['maison, chambre au 2e étage', 'Maison', null], ['à l\'étage, 3 chambres', 'T4+', null],
    ['au 2e étage. Duplex, chambre au 3e étage', 'T3', null]]) assert.equal(ctx.sfAnnonceEtage(t, type), attendu, t);
});

// ─── La page entière, remise par le favori ─────────────────────────────────

const ADRESSE = 'https://www.leboncoin.fr/ad/ventes_immobilieres/1000000001';
const paquet = (o = {}) => ctx.sfPaquetValide({ sf: 'annonce', favori: 4, adresse: ADRESSE, canonique: ADRESSE, titre: 'Appartement 3 pièces 62 m² Lyon (69003)', h1: [], og: {}, jsonld: [], photos: [], titres: [], galeries: [], haut: '', selection: '',
  texte: '235 000 €', lettres: [], mentions: [], donnees: [], ...o });
const lu = o => { const r = ctx.sfPaquetLire(paquet(o)); return r.dpe_doute ? '? ' + plat(r.dpe_doute) : `${r.dpe_classe ?? '-'}/${r.ges_classe ?? '-'}`; };

/* Une échelle dessinée, telle que le favori la remet. `marque(lettre)` : ce qui distingue
   la bonne. Les autres sont identiques entre elles. */
const echelle = (libelle, bonne, marque = {}, o = {}) => 'ABCDEFG'.split('').map((l, i) => ({ l, libelle, loin: i ? 1 : 2, rang: 1, dit: `barre dpe-${l.toLowerCase()}`, h: 30, w: 100, t: 14, o: 1, vue: true, ...o, ...(l === bonne ? marque : {}) }));

test('l\'échelle dessinée : la lettre que la page met en valeur, de quatre façons', () => {
  const E = 'Classe énergie', C = 'GES';
  for (const [nom, marque] of [['une classe « active »', { dit: 'barre dpe-d active' }], ['un aria', { dit: 'barre dpe-d aria-current=true' }], ['une classe au nom illisible', { dit: 'barre _2wKHz' }],
    ['plus haute', { h: 50 }], ['écrite plus gros', { t: 24 }]])
    assert.equal(lu({ lettres: [...echelle(E, 'D', marque), ...echelle(C, 'B', { ...marque, dit: marque.dit?.replace('dpe-d', 'dpe-b') ?? 'barre dpe-b' })] }), 'D/B', nom);
  assert.equal(lu({ lettres: [...echelle(E, 'D', { o: 1 }).map(x => x.l === 'D' ? x : { ...x, o: 0.3 })] }), 'D/-', 'seule opaque');
  // Le portail n'affiche que la bonne, ou garde les autres cachées.
  assert.equal(lu({ lettres: echelle(E, 'D').filter(x => x.l === 'D') }), 'D/-');
  assert.equal(lu({ lettres: echelle(E, 'D').map(x => ({ ...x, vue: x.l === 'D' })) }), 'D/-');
  // Bien'ici, échelle ouverte (vraie page) : les barres s'allongent, et des textes s'intercalent.
  const bienici = echelle('Performance énergétique', 'D', { dit: 'dpe-line__classification dpe-line active', h: 50, t: 45, loin: 12 }).map((x, i) => ({ ...x, dit: x.dit.replace(/barre dpe-./, 'dpe-line__classification dpe-line'), w: 256 + i * 18, libelle: i > 2 ? 'Performance énergétique | (énergie primaire)' : 'Performance énergétique' }));
  assert.equal(lu({ lettres: bienici, texte: '235 000 €\nPerformance énergétique\nA\nB\nC\n217\nD\nE\nF\nG' }), 'D/-');
});

test('RÈGLE — une échelle où rien ne se détache, ou dont les signes se contredisent, ne donne rien', () => {
  const E = 'Classe énergie';
  assert.equal(lu({ lettres: echelle(E, '') }), '-/-');
  assert.equal(lu({ lettres: echelle(E, '').map((x, i) => ({ ...x, w: 60 + i * 20 })) }), '-/-', 'une échelle en escalier : la plus large n\'est pas la bonne');
  assert.equal(lu({ lettres: echelle(E, 'D', { dit: 'barre active' }).map(x => x.l === 'F' ? { ...x, h: 60 } : x) }), '-/-', 'deux signes, deux lettres');
  assert.equal(lu({ lettres: echelle(E, 'D', { dit: 'barre active' }).map(x => x.l === 'E' ? { ...x, dit: 'barre active' } : x) }), '-/-', 'deux lettres actives');
  // Des lettres sans libellé d'énergie, ou loin de lui : le RER, le bâtiment, la note d'un hôtel.
  assert.equal(lu({ lettres: [{ ...echelle('', 'A')[0] }] }), '-/-');
  assert.equal(lu({ lettres: [{ ...echelle(E, 'A')[0], loin: 40 }] }), '-/-');
});

test('RÈGLE — une annonce voisine n\'entre jamais : ni son échelle, ni son image, ni ses données', () => {
  const E = 'Classe énergie', voisine = { rang: 3 };
  const titres = ['Appartement', 'Diagnostics', 'Annonces similaires'];
  assert.equal(lu({ titres, lettres: [...echelle(E, 'D', { h: 50 }), ...echelle(E, 'G', { h: 50 }, voisine)] }), 'D/-');
  assert.equal(lu({ titres, lettres: echelle(E, 'G', { h: 50 }, voisine) }), '-/-', 'la voisine seule ne remplit rien');
  assert.equal(lu({ titres, mentions: [{ m: 'Classe énergie G', image: false, rang: 3 }] }), '-/-');
  assert.equal(lu({ texte: '235 000 €\nDPE : C\nAnnonces similaires\nMaison 415 000 €\nDPE : G' }), 'C/-');
  // Le même intitulé au MENU, sous un titre qui porte un prix : il ne cache pas l'annonce.
  const menu = json(ctx.sfPaquetLire(paquet({ titre: 'Appartement 3 pièces 62 m² Lyon (69003) - 235 000 €', texte: 'Acheter Annonces similaires Se connecter\n235 000 €\n' + BIENICI('D', 'B') + '\nAnnonces similaires\nDPE : G' })));
  assert.deepEqual([menu.dpe_classe, menu.dpe_date, menu.dpe_depense_min], ['D', '2025-05-30', 1020]);
  // Dans les données, chaque annonce porte son identifiant.
  const annonce = (id, l) => ({ ids: [id], libre: false, c: { key: 'energy_rate', value: l, key_label: 'Classe énergie' } });
  assert.equal(lu({ donnees: [annonce('2000000001', 'g'), annonce('1000000001', 'c'), annonce('2000000002', 'f')] }), 'C/-');
  assert.equal(lu({ donnees: [annonce('2000000001', 'g'), annonce('2000000002', 'f')] }), '-/-', 'aucune n\'est celle de la page, et elles ne s\'accordent pas');
});

test('les données de la page, sous les noms que les portails leur donnent', () => {
  const d = (...c) => ({ donnees: c.map(x => ({ ids: [], libre: false, c: x })) });
  assert.equal(lu(d({ energyClassification: 'D', greenhouseGazClassification: 'B' })), 'D/B');
  assert.equal(lu(d({ key: 'energy_rate', value: 'd', value_label: 'D' }, { key: 'ges', value: 'b' })), 'D/B', 'Leboncoin');
  assert.equal(lu(d({ label: 'Classe énergie', value: 'E' }, { label: 'Classe climat', value: 'A' })), 'E/A');
  assert.equal(lu(d({ epcRating: 'C' })), 'C/-');
  assert.equal(lu(d({ energyValue: '436', energy: 'electric', pages: 'A', message: 'B', dpe_date: '2025-05-30' })), '-/-', 'une valeur, un autre mot, une autre clé');
  assert.equal(ctx.sfPaquetLire(paquet(d({ key: 'floor_number', value: '2' }))).etage, 2);
  assert.equal(ctx.sfPaquetLire(paquet({ ...d({ key: 'floor_number', value: '2' }), texte: '235 000 €, au 5e étage' })).etage, null, 'deux étages différents');
  // La description d'une image, ou son nom ; une série d'images décrit l'échelle.
  assert.equal(lu({ mentions: [{ m: 'Classe énergie D', image: false, rang: 0 }] }), 'D/-');
  assert.equal(lu({ mentions: [{ m: 'dpe-d.svg', image: true, rang: 0 }, { m: 'ges_b.png', image: true, rang: 0 }] }), 'D/B');
  assert.equal(lu({ mentions: 'abcdefg'.split('').map(l => ({ m: `dpe-${l}.svg`, image: true, rang: 0 })) }), '-/-');
});

test('RÈGLE — le texte, le dessin et les données doivent s\'accorder', () => {
  const E = 'Classe énergie', donnees = [{ ids: ['1000000001'], libre: false, c: { key: 'energy_rate', value: 'd' } }];
  assert.equal(lu({ texte: '235 000 €\nDPE : D', lettres: echelle(E, 'D', { h: 50 }), donnees }), 'D/-');
  assert.match(lu({ texte: '235 000 €\nDPE : D', lettres: echelle(E, 'C', { h: 50 }), donnees }), /^\? L'annonce se contredit/);
  // Un texte qui ne montre que l'échelle est éclairé par le dessin : plus de doute.
  assert.equal(lu({ texte: '235 000 €\nClasse énergie\nA\nB\nC\nD\nE\nF\nG', lettres: echelle(E, 'D', { h: 50 }) }), 'D/-');
});

test('ce qui arrive de la page est hostile : types, tailles, contenu', () => {
  const v = o => json(paquet(o));
  assert.deepEqual([v({ lettres: 'x', mentions: 3, donnees: null }).lettres, v({ mentions: 3 }).mentions, v({ donnees: null }).donnees], [[], [], []]);
  const lettres = v({ lettres: [{ l: 'H' }, { l: '<img>' }, null, 5, { l: 'D', libelle: 'x'.repeat(5000), dit: {}, h: 'grand', vue: 'oui' }, ...Array(200).fill({ l: 'A' })] }).lettres;
  assert.ok(lettres.length <= 90 && lettres[0].l === 'D' && lettres[0].libelle.length === 320 && lettres[0].dit === '' && lettres[0].h === 0 && lettres[0].vue === false);
  const donnees = v({ donnees: Array(300).fill({ ids: Array(50).fill('1000000001'), c: Object.fromEntries(Array.from({ length: 90 }, (_, i) => ['k' + i, 'v'.repeat(500)])) }) }).donnees;
  assert.ok(donnees.length === 60 && donnees[0].ids.length === 4 && donnees[0].c.length === 20 && donnees[0].c[0][1].length === 80);
  assert.doesNotThrow(() => ctx.sfPaquetLire(paquet({ donnees: [{ ids: [], c: { key: {}, value: [] } }, { ids: [], c: { __proto__: { dpe: 'G' } } }], lettres: [{ l: 'A' }] })));
  // Un ancien favori, sans ces champs, se lit toujours.
  assert.equal(ctx.sfPaquetLire(ctx.sfPaquetValide({ sf: 'annonce', favori: 3, adresse: ADRESSE, titre: 'T2', texte: 'DPE : D' })).dpe_classe, 'D');
});

// ─── La fiche qui se remplit ───────────────────────────────────────────────

const VIDE = { adresse: null, etage: null, dpe_classe: null };
function fiche({ colonnes = VIDE, valeurs = {} } = {}) {
  const c = app(), els = {};
  injecter(c, { currentUser: { id: 'u1' }, allBiens: [{ id: 'b0', frais_agence_inclus: null, ...colonnes }], bienPhotos: [], bienDocs: [] });
  const fabrique = (id, o = {}) => (els[id] = { id, value: '', innerHTML: '', textContent: '', hidden: false, checked: false, dataset: {}, style: {}, tagName: 'INPUT', classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
    setAttribute() {}, removeAttribute() {}, closest: () => null, focus() {}, scrollIntoView() {}, ...o });
  for (const s of Array.from(lire(c, 'SFN_SECTIONS'))) for (const f of Array.from(s.champs)) if (!s.v120 || 'dpe_classe' in colonnes) fabrique(f.id);
  for (const id of ['sfn-annonce-bilan', 'sfn-annonce-texte', 'f-dpe-verifie', 'f-dpe-loi', 'sfn-resume-logement']) fabrique(id);
  for (const [id, v] of Object.entries(valeurs)) els[id][typeof v === 'boolean' ? 'checked' : 'value'] = v;
  c.document.getElementById = id => els[id] || null;
  c.document.querySelectorAll = () => [];
  const remplir = o => c.sfnRemplirDepuisAnnonce(paquet({ texte: '235 000 €\n' + BIENICI('F', 'C'), ...o }));
  return { c, els, remplir, v: id => els[id].value, bilan: () => plat(els['sfn-annonce-bilan'].innerHTML.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ')) };
}

test('l\'annonce remplit le DPE entier, et la fiche sait qu\'il vient d\'elle', () => {
  const f = fiche();
  f.remplir();
  assert.deepEqual(['f-dpe', 'f-ges', 'f-dpe-date', 'f-dpe-min', 'f-dpe-max', 'f-dpe-prix', 'f-etage'].map(f.v).map(plat), ['F', 'C', '2025-05-30', '1 020', '1 430', '30 mai 2025', '2']);
  assert.equal(f.els['f-dpe'].dataset.origine, 'annonce');
  assert.equal(f.els['f-dpe-verifie'].checked, false, 'une annonce ne vérifie rien');
  assert.equal(f.c.sfnDpe().dpe_origine, 'annonce');
  assert.match(f.bilan(), /Classe énergie F[\s\S]*Date du DPE 30 mai 2025[\s\S]*Dépenses d'énergie 1 020 € à 1 430 € par an[\s\S]*Étage 2e étage/);
  assert.match(f.bilan(), /Classe F : location interdite à partir du 1er janvier 2028\./, 'dite dès la prospection');
});

test('RÈGLE — un DPE est un tout : celui de l\'annonce ne se mêle pas à un autre', () => {
  const autre = fiche({ valeurs: { 'f-dpe': 'D' } });
  autre.remplir();
  assert.deepEqual(['f-dpe', 'f-ges', 'f-dpe-date', 'f-dpe-min'].map(autre.v), ['D', '', '', ''], 'la date et les dépenses d\'un logement classé F, sous une classe D');
  assert.match(autre.bilan(), /laissés tels quels : Classe énergie, Classe climat, Date du DPE, Dépenses d'énergie/);
  assert.equal(autre.v('f-etage'), '2', 'l\'étage, lui, n\'en dépend pas');
  const verifie = fiche({ valeurs: { 'f-dpe': 'F', 'f-dpe-verifie': true } });
  verifie.remplir();
  assert.equal(verifie.v('f-dpe-min'), '', 'vérifié sur le document : l\'annonce n\'y touche plus');
  const meme = fiche({ valeurs: { 'f-dpe': 'F' } });
  meme.remplir();
  assert.equal(meme.v('f-dpe-date'), '2025-05-30', 'la même classe : le reste complète');
});

test('le bilan dit un doute, une absence, et se tait quand il n\'a rien à dire', () => {
  const dit = (o, options) => { const f = fiche(options); f.remplir(o); return f.bilan(); };
  assert.match(dit({ texte: '235 000 €\nDPE : C\nDPE : E' }), /se contredit sur la classe énergie/);
  assert.match(dit({ texte: '235 000 €' }), /ne donne pas la classe énergie\. Elle est obligatoire pour un logement soumis au DPE : demandez-la au vendeur/);
  assert.doesNotMatch(dit({ texte: '235 000 €\nDPE : D' }), /classe énergie\. Elle|interdite/);
  assert.doesNotMatch(dit({ titre: 'Parking à vendre', texte: 'Parking 12 000 €' }), /classe énergie\. Elle/, 'un parking n\'a pas de DPE');
  assert.match(dit({ texte: '235 000 €\nNon soumis au DPE' }), /Classe énergie non soumis au DPE/);
  // Avant le script SQL : rien à garder, donc rien à en dire.
  assert.doesNotMatch(dit({ texte: '235 000 €\nDPE : F' }, { colonnes: {} }), /DPE|énergie/);
  // Un texte collé à la main n'est peut-être qu'un morceau de l'annonce : on n'accuse pas.
  const colle = fiche();
  colle.els['sfn-annonce-texte'].value = 'Appartement 3 pièces 62 m², 235 000 €';
  colle.c.sfnRemplirDepuisAnnonce();
  assert.doesNotMatch(colle.bilan(), /ne donne pas la classe/);
});

test('le favori d\'avant se dit, avec ce qu\'il manque', () => {
  const dit = favori => { const f = fiche(); f.remplir({ favori }); return f.bilan(); };
  assert.match(dit(3), /ne voit pas la classe énergie quand elle est dessinée/);
  assert.match(dit(2), /ne reprend pas les photos/);
  assert.doesNotMatch(dit(4), /ancienne version/);
});
