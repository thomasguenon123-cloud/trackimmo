/* DANS UNE RÉSIDENCE GÉRÉE, LE LOYER EST CELUI DU BAIL DE L'EXPLOITANT (THO-196).

   ⚠️ CE QUE CES GARDES EMPÊCHENT : proposer sans un mot le loyer de marché d'un logement loué vide
   pour une chambre d'EHPAD ou un studio de résidence étudiante (constat du 26/12/2026). Et, tout
   autant, prévenir à tort : « résidence calme », « proche d'un EHPAD ». */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, lire } = require('./charger-app.js');
const ctx = charger();
const titre = (t, type) => ctx.sfResidenceGeree({ titres: [t], type });
const texte = (t, type) => ctx.sfResidenceGeree({ texte: t, type });

test('le titre suffit à dire la résidence', () => {
  const cas = {
    'Résidence étudiante': ['Studio meublé résidence étudiante - Lille', 'T1 en résidence pour étudiants', 'STUDIO RÉSIDENCE ÉTUDIANTE À 5 MIN DU MÉTRO', 'Résidence étudiante proche métro', 'Résidence étudiante 18 m² à Lille', 'Studio entre gare et centre, en résidence étudiante', 'Studio 18 m² résidence étudiante à 5 min en tram du campus', 'Studio dans future résidence étudiante', 'T1 proche métro en résidence étudiante'],
    'Résidence de tourisme': ['T2 Résidence de tourisme Les Arcs', 'Studio résidence hôtelière', "T1 résidence d'affaires"],
    'EHPAD': ['Chambre EHPAD Angers', 'LMNP Ehpad 4,5 %', 'Chambre en maison de retraite'],
    'Résidence services': ['T2 résidence services seniors', 'T2 Résidence-services', 'T2 résidence avec services', 'T3 résidence senior Nantes', 'T2 RSS Bordeaux', 'Studio résidence gérée', 'T2 résidence pour personnes âgées'],
  };
  for (const [genre, titres] of Object.entries(cas)) for (const t of titres) assert.equal(titre(t), genre, t);
});

test('« résidence » seul, ou celle du quartier, ne déclenche rien', () => {
  for (const t of ['T2 résidence calme', 'T3 résidence sécurisée avec piscine', 'Résidence récente, T2 lumineux', 'Résidence principale ou investissement',
    "T2 proche d'un EHPAD", 'T2 proche EHPAD', "Studio à côté d'une résidence étudiante", 'Studio face à la résidence étudiante', 'T2 à 200 m de la résidence étudiante',
    'T2 près de la résidence services seniors', 'Studio, résidence étudiante à 200 m', 'Studio Lille, résidence étudiante voisine', 'Studio Lille, résidence étudiante en face', 'T2 résidences étudiantes à proximité', 'T2 entre gare et résidence étudiante',
    'T3 dans ancienne maison de retraite', 'Immeuble à transformer en résidence étudiante', 'T2 résidence avec service de gardiennage', 'T2 résidence gérée par un syndic bénévole',
    'Fil rss', 'T2 quartier résidence étudiante', 'T3 rue de la maison de retraite', 'T2 à côté de la future résidence étudiante', 'Terrain pour résidence étudiante', 'Immeuble idéal résidence étudiante', 'Lot § 12, T2 calme', 'T2 à la Résidence des Services Publics', 'T2 dans résidence avec services et commerces à deux pas', '']) assert.equal(titre(t), '', t);
});

test('dans le texte, il faut une tournure qui désigne le bien', () => {
  const oui = {
    'Résidence étudiante': ['Vente d’un studio meublé en résidence étudiante, loué toute l’année.', 'Situé dans une belle résidence étudiante récente.', 'Cette résidence étudiante dispose d’une laverie.', 'Proche du métro. Studio de 18 m²\ndans une résidence étudiante'],
    'EHPAD': ['Nous vous proposons une chambre d’EHPAD de 22 m².', 'Au sein d’un EHPAD de 80 lits', 'Investissez dans un EHPAD'],
    'Résidence services': ['Appartement au sein d’une résidence services seniors.', 'T2 en RSS, rentabilité 4 %'],
    'Résidence de tourisme': ['Studio dans la résidence de tourisme du Lac'],
  };
  for (const [genre, l] of Object.entries(oui)) for (const t of l) assert.equal(texte(t), genre, t);
  for (const t of ['Quartier calme, à proximité immédiate d’un EHPAD et des écoles.', 'Résidence étudiante\nÉcole primaire\nPharmacie', 'Dans une résidence calme et sécurisée, proche d’un EHPAD.',
    'Dans une rue proche de la résidence étudiante', 'La résidence étudiante voisine assure une demande locative forte.', 'Vue sur jardin dans la résidence étudiante d’en face', 'Immeuble à transformer en résidence étudiante', 'Situé à 5 minutes de la résidence services Les Lilas',
    'Idéal étudiant, dans une petite résidence bien tenue', 'Copropriété de 20 lots dans une résidence avec gardien', 'S’abonner au flux RSS', 'Appartement dans une ancienne maison de retraite réhabilitée']) assert.equal(texte(t), '', t);
});

test('un bail commercial nommé suffit, sauf celui d’une boutique ou celui qu’on n’a pas', () => {
  for (const t of ['Studio vendu avec bail commercial en cours', 'Loué sous bail commercial jusqu’en 2031', 'Un bail commercial de 9 ans lie le propriétaire à la société', 'Bail commercial en cours avec le gestionnaire']) assert.equal(texte(t, 'Studio'), 'Bail commercial', t);
  for (const t of ['Vendu libre de tout bail commercial', 'Sans aucun bail commercial', 'Local commercial en rez-de-chaussée, loué avec bail commercial', 'Bail commercial\nVente\nLocation', 'Bail d’habitation de trois ans',
    'Ce logement n’est pas sous bail commercial', 'Possibilité de signer un bail commercial de 9 ans', 'Libre, sans l’obligation d’un bail commercial en cours', 'Notre agence est spécialiste du bail commercial et de la gestion',
    'Appartement à l’étage : le rez-de-chaussée est loué sous bail commercial'])
    assert.equal(texte(t, 'T2'), '', t);
  assert.equal(texte('Loué sous bail commercial jusqu’en 2031', 'Immeuble'), '', 'un immeuble : c’est celui de la boutique');
});

test('une annonce collée, ou remise par le favori, le dit à la fiche', () => {
  assert.equal(ctx.sfAnnonceLire('Studio résidence étudiante 18 m²\nLille 59000\n72 000 €').residence, 'Résidence étudiante');
  assert.equal(ctx.sfAnnonceLire('Résidence étudiante, 18 m²\nLille 59000\n72 000 €').residence, 'Résidence étudiante', 'la première ligne est un titre');
  assert.equal(ctx.sfAnnonceLire('Studio 18 m²\nLille 59000\n72 000 €\nProche d’une résidence étudiante.').residence, null);
  // Une annonce voisine ne parle pas de ce bien.
  assert.equal(ctx.sfAnnonceLire('Studio 18 m²\nLille 59000\n72 000 €\nAnnonces similaires\nStudio en résidence étudiante 65 000 €').residence, null);
});

test('l’écran prévient, cite deux sources officielles datées, et rien sans raison', () => {
  assert.equal(ctx.sfResidenceHtml(''), '');
  const h = ctx.sfResidenceHtml('EHPAD');
  assert.match(h, /EHPAD : ce loyer de marché ne s’y applique sans doute pas\./);
  assert.match(h, /En général, le propriétaire loue à l’exploitant par un bail commercial/, '« en général » : tous n’y sont pas');
  assert.match(h, /questions\.assemblee-nationale\.fr/); assert.match(h, /bofip\.impots\.gouv\.fr/); assert.match(h, /vérifiées le 26 décembre 2026/);
  assert.doesNotMatch(ctx.sfResidenceHtml('Bail commercial'), /exploitant/, 'l’annonce n’a nommé que le bail');
  assert.equal(lire(ctx, 'SF_RESIDENCE').sources.length, 2);
});

test('ce que l’annonce disait se garde dans les Notes, et s’y relit à la fiche rouverte', () => {
  for (const genre of [...Array.from(lire(ctx, 'SF_RESIDENCE').genres, g => g[0]), 'Bail commercial']) {
    const note = lire(ctx, 'sfResidenceNote')(genre);
    assert.match(note, /, d’après l’annonce\.$/);
    assert.equal(texte(note, 'Studio'), genre, note);
  }
});

test('une page démesurée ne bloque pas la lecture', () => {
  const debut = Date.now();
  for (const mot of ['ehpad ', 'entre et ', 'en belle ', 'residence services a ', 'bail commercial de 9 ans ']) texte(mot.repeat(20000 / mot.length), 'T2');
  assert.ok(Date.now() - debut < 1500, `${Date.now() - debut} ms`);
});
