/* L'ANNONCE REMISE PAR LE FAVORI, CÔTÉ STONEFOLIO (THO-7, v=112).

   Sur la vraie annonce de Thomas (23/12), 3 champs remplis sur 10. Ces gardes
   retiennent ce que la lecture choisit, dans quel ordre, et ce qu'elle refuse :
     · données structurées, puis titres, puis texte ; le texte complète, il ne
       contredit jamais ; l'ambigu reste vide ;
     · une annonce voisine n'entre jamais dans la fiche ;
     · le passage direct et le presse-papier donnent la même fiche ;
     · un message venu d'ailleurs, mal formé ou démesuré ne fait rien.
   Le chemin entier, dans un vrai navigateur : banc/favori.mjs. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { charger, injecter, lire } = require('./charger-app');

const lireFichier = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ADRESSE = 'https://www.bienici.com/annonce/vente/villeparisis/maison/agence-14349560';
const BIEN = { '@type': 'Accommodation', address: { addressLocality: 'Villeparisis', postalCode: '77270' }, numberOfRooms: 6, floorSize: { value: 114.95 } };
const NOM = { '@type': 'Product', name: 'Achat maison 6 pièces 115 m², Villeparisis - 299 000 €' };
const paquet = (o = {}) => ({ sf: 'annonce', favori: 2, adresse: ADRESSE + '?q=recherche#photos', canonique: ADRESSE, titre: NOM.name, h1: ['La clé API n\'est pas valide.'],
  og: {}, photos: [], selection: '', texte: '299 000 €\nCharges de copropriété : 919 € par an', ...o, jsonld: (o.jsonld || [NOM, BIEN]).map(b => typeof b === 'string' ? b : JSON.stringify(b)) });
const app = () => { const c = charger(); c.showNotif = () => {}; return c; };
const lu = (o, ctx = app()) => JSON.parse(JSON.stringify(ctx.sfPaquetLire(ctx.sfPaquetValide(paquet(o)))));
const VOISINES = '\nAnnonces similaires\nMaison 7 pièces 160 m²\nMeaux (77100)\n415 000 €\nCharges de copropriété : 4 800 €/an';

test('la vraie annonce de Thomas : dix champs, plus trois', () => {
  assert.deepEqual(lu(), { prix_affiche: 299000, surface_m2: 114.95, type_bien: 'T4+', ville: 'Villeparisis', code_postal: '77270',
    loyer_en_etat: null, charges_annuelles: 919, taxe_annuelle: null, frais_agence: null, lien_annonce: ADRESSE, source: "Bien'ici",
    titre: 'Maison 6 pièces 115 m², Villeparisis', balise: 'Veille' });
});

test('une annonce voisine n\'entre jamais dans la fiche', () => {
  const r = lu({ texte: paquet().texte + VOISINES });
  assert.deepEqual([r.prix_affiche, r.charges_annuelles, r.ville], [299000, 919, 'Villeparisis']);
  // Même sans données structurées ni titre utile : le texte s'arrête à leur intitulé…
  const nu = { jsonld: [], titre: 'Bien\'ici', texte: 'Acheter  Annonces similaires  Aide\nMaison 6 pièces 115 m²\nVilleparisis (77270)\n299 000 €' };
  assert.equal(lu({ ...nu, texte: nu.texte + VOISINES }).prix_affiche, 299000);
  assert.equal(lu({ ...nu, texte: nu.texte + VOISINES }).ville, 'Villeparisis');
  // … et sans intitulé pour les séparer, deux prix ne se départagent pas : vide.
  assert.equal(lu({ ...nu, texte: nu.texte + VOISINES.replace('Annonces similaires', '') }).prix_affiche, null, 'un prix ambigu ne se devine pas');
  // Prix hors honoraires et prix affiché : un seul bien, un seul prix.
  assert.equal(lu({ ...nu, texte: nu.texte + '\nSoit 285 000 € hors honoraires' }).prix_affiche, 299000);
});

test('coller toute la page à la main : même barrière', () => {
  const ctx = app();
  const r = ctx.sfAnnonceLire('Annonces similaires\nMaison 6 pièces 115 m² Villeparisis (77270)\n299 000 €\nHonoraires à la charge du vendeur\n275 000 €' + VOISINES);
  assert.equal(r.prix_affiche, 299000);
  assert.equal(r.charges_annuelles, null, '« à la charge du vendeur » n\'est pas une charge de copropriété');
  assert.equal(ctx.sfAnnonceLire('Prix 299 000 €. Honoraires à la charge du vendeur : 9 000 €').charges_annuelles, null);
  // Prix non dit, long descriptif : le prix des voisines n'est pas le sien.
  assert.equal(ctx.sfAnnonceLire('Prix sur demande. ' + 'Belle maison familiale au calme. '.repeat(15) + VOISINES).prix_affiche, null);
  assert.equal(ctx.sfAnnonceLire('Prix 100 000 €. Charges : 60 000 €').charges_annuelles, null, 'un montant invraisemblable n\'est pas repris');
  assert.equal(ctx.sfAnnonceLire('Charges : 100 € par mois\nTaxe foncière : 980 €').taxe_annuelle, 980, 'le « par mois » des charges a été pris pour celui de la taxe');
});

test('l\'adresse de l\'agence et les annonces déclarées à côté ne sont pas le bien', () => {
  const agence = { '@type': 'RealEstateAgent', name: 'Agence', address: { addressLocality: 'Paris', postalCode: '75008' } };
  const liste = { '@type': 'ItemList', itemListElement: [{ '@type': 'Product', name: 'Villa', offers: { price: 990000 } }] };
  const r = lu({ jsonld: [agence, liste, { ...BIEN, offers: { price: '301000.00', priceCurrency: 'EUR', seller: agence } }], titre: 'x' });
  assert.deepEqual([r.ville, r.code_postal, r.prix_affiche], ['Villeparisis', '77270', 301000]);
  // Un vendeur sans type déclaré reste un vendeur.
  assert.equal(lu({ jsonld: [{ ...BIEN, seller: { address: { addressLocality: 'Paris', postalCode: '75008' } } }], titre: 'x', texte: '' }).ville, 'Villeparisis');
  // Deux biens déclarés sans que le titre tranche : ni l'un ni l'autre.
  const deux = lu({ jsonld: [{ '@type': 'Product', offers: { price: 200000 } }, { '@type': 'Product', offers: { price: 400000 } }], titre: 'x', texte: '' });
  assert.equal(deux.prix_affiche, null);
  // Le titre tranche.
  assert.equal(lu({ jsonld: [{ offers: { price: 299000 } }, { offers: { price: 400000 } }] }).prix_affiche, 299000);
});

test('ville et code postal vont ensemble : jamais la ville de l\'un avec le code de l\'autre', () => {
  const r = lu({ jsonld: [{ address: { addressLocality: 'VILLEPARISIS' } }], titre: 'Maison 6 pièces', texte: 'Meaux (77100)' });
  assert.deepEqual([r.ville, r.code_postal], ['Villeparisis', null]);
  const ctx = app();
  for (const [brut, net] of [['BRON', 'Bron'], ['Lyon 3ème Arrondissement (69003)', 'Lyon'], ['AIX-EN-PROVENCE', 'Aix-en-Provence'], ['<img>', null], ['x', null]]) {
  assert.equal(ctx.sfPaquetVille(brut), net, brut);
  }
});

test('les données d\'une annonce quittée sans recharger la page ne servent pas', () => {
  const r = lu({ canonique: 'https://www.bienici.com/annonce/vente/meaux/maison/agence-99999999', jsonld: [{ ...BIEN, address: { addressLocality: 'Meaux', postalCode: '77100' } }] });
  assert.notEqual(r.ville, 'Meaux');
  assert.equal(r.lien_annonce, ADRESSE, 'le lien est celui de la page ouverte');
  // Un autre intitulé, le même identifiant : c'est la même annonce.
  assert.equal(lu({ canonique: 'https://www.bienici.com/a/14349560' }).ville, 'Villeparisis');
});

test('le lien est propre, sans perdre ce qui désigne l\'annonce', () => {
  const lien = adresse => lu({ adresse, canonique: '' }).lien_annonce;
  assert.equal(lien('https://www.pap.fr/annonces/r445566778?utm_source=a#b'), 'https://www.pap.fr/annonces/r445566778');
  assert.equal(lien('https://www.jinka.fr/alert_result?ad=987654&utm_source=mail'), 'https://www.jinka.fr/alert_result?ad=987654');
});

test('le titre : sans verbe, ni prix, ni portail ; à défaut la fiche propose le sien', () => {
  const ctx = app();
  const t = (c, v) => ctx.sfPaquetTitre([].concat(c), v);
  assert.equal(t('Vente appartement 3 pièces 62 m² Lyon (69003) | De Particulier à Particulier', 'Lyon'), 'Appartement 3 pièces 62 m² Lyon');
  assert.equal(t('À vendre : T2 45 m² - 168 000 € - SeLoger', null), 'T2 45 m²');
  assert.equal(t(['Maison 6 pièces', 'Maison 6 pièces, Bron'], 'Bron'), 'Maison 6 pièces, Bron', 'celui qui nomme la ville');
  assert.equal(t('La clé API n\'est pas valide.', null), null);
  assert.equal(t('Maison 6 pièces<img src=x>', null), null);
});

test('une location n\'a pas de prix d\'achat', () => {
  assert.equal(lu({ adresse: 'https://www.pap.fr/annonces/location-lyon-123456', canonique: '', titre: 'Location appartement 2 pièces', jsonld: [{ offers: { price: 1200 } }], texte: '' }).prix_affiche, null);
});

test('un texte sélectionné remplace celui de la page', () => {
  const r = lu({ jsonld: [], titre: 'x', h1: [], selection: 'Appartement 2 pièces 40 m², Lyon (69004), 168 000 €', texte: 'Autre 500 000 €' });
  assert.deepEqual([r.prix_affiche, r.ville], [168000, 'Lyon']);
  assert.equal(lu({ jsonld: [], titre: 'x', selection: 'maison', texte: 'Prix 500 000 €' }).prix_affiche, 500000, 'un mot sélectionné par mégarde ne compte pas');
});

test('un paquet mal formé ou démesuré ne lève rien', () => {
  const ctx = app();
  for (const x of [null, 'x', 42, {}, { sf: 'annonce' }, { sf: 'annonce', adresse: 'javascript:alert(1)' }, { sf: 'annonce', adresse: 'data:text/html,x' }]) {
  assert.equal(ctx.sfPaquetValide(x), null, JSON.stringify(x));
  }
  const p = ctx.sfPaquetValide({ sf: 'annonce', adresse: ADRESSE, titre: { toString: 1 }, h1: 'x', og: null, jsonld: [1, 'x'.repeat(1e6), ...Array(50).fill('{}')], texte: 'y'.repeat(1e6) });
  assert.equal(p.jsonld.length <= 20 && p.jsonld[0].length <= 60000 && p.texte.length === 20000 && p.titre === '', true);
  const noms = Array.from({ length: 20 }, (_, i) => JSON.stringify(Array.from({ length: 2500 }, (_, j) => ({ name: `n${i}-${j}` }))));
  assert.ok(ctx.sfJsonLdLire(noms).noms.length <= 3000, 'une page hostile fige l\'écran');
  let profond = '{"price":200000}'; for (let i = 0; i < 5000; i++) profond = `{"a":${profond}}`;
  assert.doesNotThrow(() => ctx.sfPaquetLire(ctx.sfPaquetValide(paquet({ jsonld: [profond, '{ illisible', JSON.stringify(Array(20000).fill({ price: 1 }))] }))));
});

test('le presse-papier donne la même annonce que la remise directe', () => {
  const ctx = app(), p = paquet();
  const { texte, ...donnees } = p;
  const colle = `Annonce pour Stonefolio · favori 2\n${JSON.stringify(donnees)}\n\n${texte}`;
  for (const t of [colle, colle.replace(/\n/g, '\r\n')]) {
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.sfPaquetDepuisTexte(t))), JSON.parse(JSON.stringify(ctx.sfPaquetValide(p))));
  }
  assert.equal(ctx.sfPaquetDepuisTexte('Appartement 2 pièces, 168 000 €'), null);
  assert.equal(ctx.sfPaquetDepuisTexte('Annonce pour Stonefolio · favori 2\n{ coupé'), null);
  const favori = lireFichier('envoyer-a-stonefolio.js');
  assert.ok(favori.includes(`'${lire(ctx, 'SF_PAQUET_MARQUE')}'`), 'la marque est la même des deux côtés');
  assert.ok(favori.includes(`var VERSION = ${lire(ctx, 'SF_FAVORI_VERSION')};`), 'la version aussi');
  const { BALISES } = { BALISES: Array.from(lire(ctx, 'TI_BIENS.BALISES.map(b => b.v)')) };
  assert.ok(BALISES.includes(lire(ctx, 'SF_BALISE_IMPORT')), 'la balise posée existe');
});

/* ─── LA REMISE DIRECTE ─────────────────────────────────────────────────── */

function accueil() {
  const ctx = app(), els = {}, ecoutes = [], envois = [], notifs = [];
  let tic = null;
  const el = id => (els[id] ??= { id, value: '', innerHTML: '', dataset: {}, tagName: 'INPUT', classList: { contains: () => false, toggle() {}, add() {}, remove() {} },
    setAttribute() {}, removeAttribute() {}, focus() {}, scrollIntoView() {}, closest: () => null });
  const opener = { postMessage: (m, o) => envois.push([m, o]) };
  ctx.document.getElementById = el;
  ctx.showNotif = m => notifs.push(m);
  ctx.opener = opener;
  ctx.addEventListener = (t, f) => { if (t === 'message') ecoutes.push(f); };
  ctx.removeEventListener = (t, f) => { const i = ecoutes.indexOf(f); if (i >= 0) ecoutes.splice(i, 1); };
  ctx.setInterval = f => { tic = f; return 1; }; ctx.clearInterval = () => { tic = null; };
  ctx.sfnMaj = () => {};
  injecter(ctx, { currentPage: 'nouveau', allSCI: [], editingId: null, sciOui: false, sfnCollerDemande: true });
  let heure = 0; ctx.Date = class extends Date { static now() { return heure; } };
  const dire = (data, o = {}) => ecoutes.slice().forEach(f => f({ source: opener, origin: 'https://www.bienici.com', data, ...o }));
  return { ctx, els, ecoutes, envois, notifs, dire, avancer: ms => { heure += ms; tic?.(); }, tic: () => tic };
}

test('l\'annonce remise remplit la fiche seule, une fois', () => {
  const a = accueil();
  a.ctx.sfnAccueillirColler();
  assert.deepEqual(a.envois.map(([m]) => m.sf), ['pret'], 'Stonefolio se dit prêt');
  a.dire(paquet());
  assert.equal(a.els['f-ville'].value, 'Villeparisis');
  assert.equal(a.els['f-balise'].value, 'Veille');
  assert.match(a.notifs.join(), /Annonce reçue/);
  assert.equal(a.ecoutes.length, 0, 'aucun écouteur ne reste'); assert.equal(a.tic(), null);
});

test('un message d\'un autre onglet, ou qui se fait passer pour un portail, ne remplit rien', () => {
  const a = accueil();
  a.ctx.sfnAccueillirColler();
  a.dire(paquet(), { source: {} });
  a.dire(paquet(), { origin: 'https://pirate.example' });
  a.dire({ sf: 'autre' }); a.dire(null);
  assert.equal(a.els['f-ville']?.value || '', '');
  a.dire(paquet());
  assert.equal(a.els['f-ville'].value, 'Villeparisis', 'témoin : le vrai message passe encore');
});

test('rien n\'arrive : on dit de coller, puis on cesse d\'attendre ; page quittée : rien ne s\'écrit', () => {
  const a = accueil();
  a.ctx.sfnAccueillirColler();
  a.avancer(1000); assert.equal(a.notifs.length, 0, 'pas de consigne inutile pendant l\'attente');
  a.avancer(2000); a.avancer(300);
  assert.equal(a.notifs.length, 1); assert.match(a.notifs[0], /Collez/);
  a.avancer(20000); assert.equal(a.ecoutes.length, 0, 'l\'attente finit');
  const b = accueil();
  b.ctx.sfnAccueillirColler();
  injecter(b.ctx, { currentPage: 'biens' });
  b.dire(paquet());
  assert.equal(b.els['f-ville']?.value || '', '');
});

test('une saisie se garde, un titre seulement proposé se remplace, l\'ancien favori se signale', () => {
  const a = accueil();
  a.ctx.sfnAccueillirColler();
  a.ctx.document.getElementById('f-ville').value = 'Meaux';
  Object.assign(a.ctx.document.getElementById('f-titre'), { value: 'T4+ Meaux', dataset: { auto: '1' } });
  a.dire(paquet());
  assert.equal(a.els['f-ville'].value, 'Meaux', 'la saisie gagne toujours');
  assert.equal(a.els['f-titre'].value, 'Maison 6 pièces 115 m², Villeparisis');
  assert.match(a.els['sfn-annonce-bilan'].innerHTML, /Absents de l'annonce : Loyer/);
  assert.doesNotMatch(a.els['sfn-annonce-bilan'].innerHTML, /ancienne version/);
  const b = accueil();
  b.ctx.sfnAccueillirColler();
  b.ctx.document.getElementById('sfn-annonce-texte').value = NOM.name;
  b.ctx.sfnRemplirDepuisAnnonce();
  assert.match(b.els['sfn-annonce-bilan'].innerHTML, /ancienne version[\s\S]*envoyer\.html/);
  assert.equal(b.els['f-balise'].value, 'Veille');
});

test('coller une annonce à la main, sans favori, ne pose pas de balise', () => {
  const a = accueil();
  a.ctx.document.getElementById('sfn-annonce-texte').value = NOM.name;
  a.ctx.sfnRemplirDepuisAnnonce();
  assert.equal(a.els['f-balise']?.value || '', '');
  assert.equal(a.els['f-prix'].value.replace(/\D/g, ''), '299000', 'témoin');
});

test('« Détention » ne porte qu\'un seul « ? »', () => {
  const html = app().sfnChamp({ k: 'detention', id: 'f-sci-id', aide: 'Obligatoire pour un bien acheté.' }, null);
  assert.equal((html.match(/>\?<\/button>/g) || []).length, 1);
  assert.match(html, /régime fiscal[\s\S]*Obligatoire pour un bien acheté/, 'les deux explications y sont');
});

/* ─── PORTAIL PAR PORTAIL (v=113, THO-7 tranche C) ───────────────────────────
   Titres et libellés ont la FORME relevée le 23/12 sur les vrais portails ; les
   biens et les montants sont inventés. Les pages : banc/annonces.mjs. */

test('les frais de notaire, le total du projet et la mensualité ne sont pas le prix', () => {
  const ctx = app(), prix = t => ctx.sfAnnonceLireDetail(t);
  const sous = prix('189 000 €\nÀ partir de 1 030 €/mois\nFrais de notaire estimés (8%)\n15 120 €\nTotal du projet\n204 120 €');
  assert.deepEqual([sous.r.prix_affiche, Array.from(sous.prix, p => p.v)], [189000, [189000]]);
  // Sans intitulé reconnu, le total se trahit par son compte : prix + frais.
  assert.equal(prix('200 000 €\nFrais de notaire 16 000 €\nSoit\n216 000 €').r.prix_affiche, 200000);
  assert.equal(prix('265.000 €\nPrix + Frais de notaire (indicatif) : 286.200 €').r.prix_affiche, 265000);
  assert.equal(prix('300 000 €\nMontant total du projet : 330 000 €').r.prix_affiche, 300000);
  assert.equal(prix('Vente à partir de 1 030 €/mois\n189 000 €').r.prix_affiche, 189000, 'une mensualité prise pour le prix');
  // Ce qui QUALIFIE le prix ne l'écarte pas.
  for (const t of ['Prix hors frais de notaire : 300 000 €', '300 000 € hors frais de notaire', 'Prix total : 300 000 €', 'Frais de notaire réduits, 300 000 €']) assert.equal(prix(t).r.prix_affiche, 300000, t);
  // Honoraires à l'acquéreur : le prix affiché, et les honoraires à leur place.
  const hono = lu({ jsonld: [], titre: 'x', h1: [], texte: '490 000 €\nPrix hors honoraires : 470 000 €\nHonoraires : 20 000 €' });
  assert.deepEqual([hono.prix_affiche, hono.frais_agence], [490000, 20000]);
  for (const texte of ['285 000 € hors honoraires\n299 000 €', '299 000 €\n285 000 € net vendeur']) assert.equal(lu({ jsonld: [], titre: 'x', h1: [], texte }).prix_affiche, 299000, texte);
});

test('un compte de pièces devant la surface ne la rattache pas à une pièce', () => {
  const s = t => app().sfAnnonceSurface(t);
  assert.deepEqual(['Appartement 1 pièce 24 m²', '2 pièces\n1 chambre\n45 m²', 'T3 · 2 chambres · 62 m²', 'Appartement 1 pièce de 20 m²'].map(s), [24, 45, 62, 20]);
  assert.deepEqual(['Chambre 1 : 12 m²', '2 chambres de 12 m²', 'Séjour 30 m²'].map(s), [null, null, null], 'une vraie pièce reste une pièce');
});

test('la ville et son code postal tiennent sur une ligne ; l\'arrondissement le donne', () => {
  const l = t => { const r = app().sfAnnonceLieu(t); return [r.ville, r.code_postal]; };
  assert.deepEqual(l('Lagny-sur-Marne 77400\nFrais de notaire'), ['Lagny-sur-Marne', '77400']);
  assert.deepEqual(l('Vente appartement 58 m² Lyon 6E (69006)'), ['Lyon', '69006']);
  assert.deepEqual(l('Lyon 6E (69006)\nAgence Exemple, Paris (75008)'), ['Lyon', '69006'], 'l\'adresse suivante a pris sa place');
  assert.deepEqual(l('Lyon 3e Arrondissement (69003)'), ['Lyon', '69003']);
  assert.deepEqual(l('Vente appartement 2 pièces Paris 10E - 48 m²'), ['Paris', '75010']);
  assert.deepEqual(l('Marseille 1er'), ['Marseille', '13001']);
  assert.deepEqual(l('Paris 21e'), [null, null], 'un arrondissement qui n\'existe pas');
});

test('le quartier collé devant la ville s\'enlève quand une autre source confirme la ville', () => {
  const v = o => lu({ jsonld: [], h1: [], texte: '', canonique: '', ...o }).ville;
  const titre = 'Achat Appartement 3 pièces 58 m² 171500 € Jean Exemple Saint-Cyr-l\'École (78210)';
  assert.equal(v({ titre, adresse: 'https://www.logic-immo.com/detail-annonce/vente/yvelines-78/saint-cyr-l-ecole-78210/26ZZ' }), 'Saint-Cyr-l\'École');
  assert.equal(v({ titre, adresse: 'https://www.logic-immo.com/detail-annonce/26ZZ', texte: 'Saint-Cyr-l\'École (78210)' }), 'Saint-Cyr-l\'École');
  assert.equal(v({ titre: 'Appartement 45 m² Les Tilleuls Paris (75015)', adresse: 'https://www.seloger.com/annonce/26ZZ' }), 'Paris');
  // Rien ne confirme : on ne coupe pas au hasard. Une autre commune ne confirme rien.
  assert.equal(v({ titre, adresse: 'https://www.logic-immo.com/detail-annonce/26ZZ', texte: 'École (75001)' }), 'Jean Exemple Saint-Cyr-l\'École');
  assert.equal(v({ titre: 'Maison 90 m² La Madeleine (59110)', adresse: 'https://www.pap.fr/annonces/maison-la-madeleine-59110-r1' }), 'La Madeleine');
});

test('sinon, les communes du code postal tranchent, sans écraser une retouche', async () => {
  const essai = async (communes, retouche) => {
    const a = accueil();
    a.ctx.sfnAccueillirColler();
    let lacher; a.ctx.sfGeoCommunes = () => new Promise(r => { lacher = () => r(communes); });
    a.dire(paquet({ jsonld: [], h1: [], canonique: '', texte: '', adresse: 'https://www.bienici.com/annonce/x1', titre: 'Appartement T4 79 m² Les Vignes - Nord Besançon (25000)' }));
    assert.equal(a.els['f-ville'].value, 'Les Vignes - Nord Besançon', 'témoin : lu avec son quartier');
    if (retouche) a.els['f-ville'].value = retouche;
    lacher(); await new Promise(r => setImmediate(r));
    return a.els['f-ville'].value;
  };
  const B = [{ nom: 'Besançon', codesPostaux: ['25000'] }];
  assert.equal(await essai(B), 'Besançon');
  assert.equal(await essai(B, 'Dole'), 'Dole', 'la saisie gagne');
  assert.equal(await essai(null), 'Les Vignes - Nord Besançon', 'service muet');
  assert.equal(await essai([{ nom: 'Dole', codesPostaux: ['25000'] }]), 'Les Vignes - Nord Besançon', 'aucune commune ne correspond');
});

test('une page de résultats ne remplit rien, et le dit', () => {
  const ctx = app(), liste = titre => ctx.sfPaquetEstListe(ctx.sfPaquetValide(paquet({ titre })));
  for (const t of ['412 annonces appartements 3 pièces ou T3 à vendre Lyon à partir de 121 000€, Seloger.com', 'Appartements 3 pièces ou T3 à vendre Lyon 69000 , Seloger.com',
    'Vente appartement Lyon (69000) - Toutes les annonces de vente', 'Ventes immobilières Appartement 3 pièces - leboncoin', 'Achat Appartement - 276350 biens disponibles - leboncoin',
    'Ventes Appartements Lyon 3e - Page 3', '68151 Luxury properties for sale in France - Belles Demeures']) assert.equal(liste(t), true, t);
  for (const t of [NOM.name, 'Appartement 3 pièces 51 m² - Ventes immobilières', 'Petites annonces immobilières', 'Vente appartement 3 pièces 58 m² Lyon 6E (69006) - 58 m² - 265.000 €',
    'Immeuble de rapport 4 appartements', '2 appartements à vendre', 'Maisons de rapport à vendre']) assert.equal(liste(t), false, t);
  const a = accueil();
  a.ctx.sfnAccueillirColler();
  a.dire(paquet({ titre: '412 annonces appartements à vendre Lyon' }));
  assert.equal(a.els['f-prix']?.value || '', '');
  assert.match(a.els['sfn-annonce-bilan'].innerHTML, /plusieurs annonces/);
  assert.doesNotMatch(a.notifs.join(), /Annonce reçue/, 'rien n\'a été repris');
  // Le texte sélectionné dit de quel bien on parle.
  assert.equal(lu({ titre: '412 annonces appartements à vendre Lyon', h1: [], jsonld: [], selection: 'Appartement 2 pièces 40 m², Bron (69500), 168 000 €' }).prix_affiche, 168000);
});

test('deux adresses pour la même annonce : le titre de l\'onglet confirme ses données', () => {
  const c = 'https://www.exemple.fr/detail/26ABCDEF';
  assert.equal(lu({ canonique: c, og: { title: NOM.name }, texte: '', titre: NOM.name + ' - Portail' }).code_postal, '77270');
  assert.equal(lu({ canonique: c, og: { title: 'Achat maison 4 pièces 80 m², Meaux' }, texte: '' }).code_postal, null, 'les données d\'une autre annonce restent écartées');
});

test('le titre garde le bien, sans « à vendre », rubrique ni surface répétée', () => {
  const t = x => app().sfPaquetTitre([x], null);
  assert.equal(t('Appartement 3 pièces 51 m² - Ventes immobilières'), 'Appartement 3 pièces 51 m²');
  assert.equal(t('Vente appartement 3 pièces 58 m² Lyon 6E (69006) - 58 m² - 265.000 €'), 'Appartement 3 pièces 58 m² Lyon 6E');
  assert.equal(t('Appartement à vendre T2/F2 47.25 m² 189000 € Bron (69500)'), 'Appartement T2/F2 47,25 m²');
});
