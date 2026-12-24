/* LES PHOTOS DE L'ANNONCE (THO-172, v=115).

   Le portail affiche ses photos mais interdit à Stonefolio de les lire : elles
   passent une à une par la fonction serveur photo-annonce, qui n'en garde rien.
   Ces gardes retiennent :
     · ⚠️ UNE PHOTO D'ANNONCE VOISINE N'ENTRE JAMAIS — lien vers une autre annonce,
       intitulé des annonces voisines, galerie douteuse : dans le doute, une photo
       de moins ;
     · seules partent les adresses des portails connus, les mêmes que le relais ;
     · un portail qui refuse n'est pas harcelé, un relais absent se dit une fois ;
     · les photos gardent l'ordre de l'annonce, s'ajoutent à une fiche SANS photo,
       et ne partent au stockage qu'avec la fiche, qui les attend. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { charger, injecter, lire } = require('./charger-app');

const LBC = 'https://www.leboncoin.fr/ad/ventes_immobilieres/';
const IMG = 'https://img.leboncoin.fr/api/v1/lbcpb1/images/';
const large = n => `${IMG}${n}.jpg?rule=ad-large`, vue = n => `${IMG}${n}.jpg?rule=classified`;
const photo = (u, o = {}) => ({ u, grande: '', lien: '', rang: 0, alt: '', l: 800, ...o });
// La page de Leboncoin, d'après les captures : 3 photos montrées sur 12, puis deux blocs d'annonces voisines.
const page = (o = {}) => ({ sf: 'annonce', favori: 3, adresse: LBC + '1000000001', canonique: '', titre: 'Maison 5 pièces 124 m²', h1: [], og: {}, jsonld: [], selection: '',
  texte: 'Maison 5 pièces 124 m²\n248 640 €', titres: ['Maison 5 pièces 124 m²', 'Description', 'Les annonces de ce pro'],
  photos: [photo(vue(1)), photo(vue(2)), photo(vue(3)), photo(vue(91), { rang: 3, lien: LBC + '1000000091' }), photo(vue(92), { rang: 3, lien: LBC + '1000000092' })],
  galeries: [], ...o });
const app = () => { const c = charger(); c.showNotif = () => {}; return c; };
const copie = x => JSON.parse(JSON.stringify(x));
const trier = (o, ctx = app()) => copie(ctx.sfPaquetPhotos(ctx.sfPaquetValide(page(o))));
const adresses = r => r.photos.map(p => p.adresses[0]);
const DOUZE = Array.from({ length: 12 }, (_, i) => i + 1);

/* ─── LE TRI ───────────────────────────────────────────────────────────── */

test('la galerie écrite dans la page donne les douze photos, dans son ordre, en grand', () => {
  const r = trier({ galeries: [{ cle: 'urls_thumb', objets: false, l: DOUZE.map(n => `${IMG}${n}.jpg?rule=ad-thumb`) }, { cle: 'urls_large', objets: false, l: DOUZE.map(large) },
    { cle: 'urls', objets: false, l: DOUZE.map(n => `${IMG}${n}.jpg?rule=ad-image`) }] });
  assert.deepEqual(adresses(r), DOUZE.map(large));
  assert.equal(r.total, 12);
  // Une photo montrée garde l'adresse affichée en secours : celle-là, on sait qu'elle existe.
  assert.deepEqual(r.photos[0].adresses, [large(1), vue(1)]);
  assert.deepEqual(r.photos[11].adresses, [large(12)]);
});

test('la galerie la plus complète l\'emporte ; un bandeau seul en tête de page ne remplace pas les photos', () => {
  assert.deepEqual(adresses(trier({ galeries: [{ cle: 'large', objets: false, l: [1, 2, 3].map(large) }, { cle: 'urls', objets: false, l: DOUZE.map(vue) }] })), DOUZE.map(vue));
  assert.deepEqual(adresses(trier({ photos: [photo(vue(80)), photo(vue(1), { rang: 1 }), photo(vue(2), { rang: 1 })] })), [vue(1), vue(2)]);
});

test('sans galerie, les photos montrées, et elles seules', () => {
  assert.deepEqual(adresses(trier()), [vue(1), vue(2), vue(3)]);
  assert.deepEqual(trier({ photos: [] }), { photos: [], total: 0 });
});

test('RÈGLE — une photo d\'annonce voisine n\'entre jamais', () => {
  const siennes = [photo(vue(1)), photo(vue(2))];
  const reste = (voisines, o = {}) => adresses(trier({ titres: ['Maison', 'Un intitulé inconnu'], photos: [...siennes, ...voisines], ...o }));
  const deux = [vue(1), vue(2)];
  // Par son lien, même juste à côté des photos du bien.
  assert.deepEqual(reste([photo(vue(91), { lien: LBC + '1000000091' })]), deux, 'lien vers une autre annonce');
  assert.deepEqual(reste([photo(vue(91), { lien: 'https://www.leboncoin.fr/boutique/123' })]), deux, 'lien vers l\'agence');
  // Sans lien (une carte cliquable), par l'intitulé qui la précède.
  assert.deepEqual(reste([photo(vue(91), { rang: 2 })], { titres: ['Maison', 'Ces annonces peuvent vous intéresser'] }), deux, 'intitulé des voisines');
  // Ni lien ni intitulé reconnu : seul le premier groupe de photos est celui du bien.
  assert.deepEqual(reste([photo(vue(91), { rang: 2 }), photo(vue(92), { rang: 2 }), photo(vue(93), { rang: 2 })]), deux, 'intitulé inconnu');
  // Une seule photo du bien, plusieurs voisines : le nombre ne fait pas le bien.
  assert.deepEqual(reste([], { titres: ['Maison', 'Annonces similaires'], photos: [photo(vue(1), { rang: 1 }), photo(vue(91), { rang: 2 }), photo(vue(92), { rang: 2 })] }), [vue(1)], 'voisines plus nombreuses');
  // Un titre vide compte dans le rang : l'intitulé des voisines ne se décale pas.
  assert.deepEqual(reste([photo(vue(91), { rang: 0 })], { titres: ['', 'Annonces similaires'], photos: [photo(vue(1), { rang: 1 }), photo(vue(2), { rang: 1 }), photo(vue(91), { rang: 2 })] }), deux, 'titre vide');
  // Une page de résultats n'a pas de bien.
  assert.deepEqual(trier({ titre: '412 annonces appartements à vendre Lyon' }).photos, []);
});

test('les liens qui restent sur l\'annonce ne l\'en font pas sortir', () => {
  const lien = (l, adresse = LBC + '1000000001') => trier({ adresse, titres: [], photos: [photo(vue(1), { lien: l })] }).photos.length;
  for (const l of ['', LBC + '1000000001#photos', LBC + '1000000001/photos', LBC + '1000000001?photo=2', 'javascript:void(0)', large(1)]) assert.equal(lien(l), 1, l || 'sans lien');
  assert.equal(lien(LBC + '1000000002'), 0, 'témoin');
  /* Bien'ici : le numéro de l'AGENCE est dans l'identifiant. Deux annonces de la
     même agence le partagent ; il faut tous les numéros de l'annonce. */
  const B = 'https://www.bienici.com/annonce/vente/chelles/maison/6pieces/ag750123-', agence = B.replace('annonce/vente/chelles/maison/6pieces/ag750123-', 'agence/750123');
  assert.equal(lien(B + '304567890', B + '304567890'), 1);
  assert.equal(lien(B + '309999999', B + '304567890'), 0, 'même agence, autre annonce');
  assert.equal(lien(agence, B + '304567890'), 0, 'la page de l\'agence');
  // Jinka : la même page pour toutes les annonces, seul le paramètre change.
  const J = 'https://www.jinka.fr/alert_result?ad=';
  assert.equal(lien(J + '98765432', J + '98765432'), 1);
  assert.equal(lien(J + '11111111', J + '98765432'), 0, 'même page, autre annonce');
});

test('une galerie douteuse ne sert pas', () => {
  const g = (galerie, o = {}) => adresses(trier({ galeries: [{ objets: false, cle: 'images', ...galerie }], ...o }));
  const trois = [vue(1), vue(2), vue(3)];
  assert.deepEqual(g({ l: [large(50), large(51)] }), trois, 'aucune photo du bien dedans');
  assert.deepEqual(g({ l: [large(1), large(50), large(51)] }), trois, 'une seule des trois : trop peu');
  assert.deepEqual(g({ l: [large(1), large(2), large(3), large(91)] }), trois, 'elle contient une voisine montrée');
  // Une seule photo montrée : une liste d'annonces la contient aussi. Une simple liste d'adresses, non.
  const une = { photos: [photo(vue(1))], titres: [] };
  assert.deepEqual(g({ cle: 'ads.image', objets: true, l: [large(1), large(50), large(51)] }, une), [vue(1)], 'liste d\'annonces');
  assert.deepEqual(g({ l: [large(1), large(2)] }, une), [large(1), large(2)], 'témoin : liste d\'adresses');
  assert.deepEqual(g({ cle: 'photos.url', objets: true, l: [large(1), large(2), large(3), large(4)] }), [1, 2, 3, 4].map(large), 'témoin : trois photos du bien dans une liste d\'objets');
});

test('ni logo, ni dessin, ni adresse d\'ailleurs ; la même photo une seule fois', () => {
  const garde = (...photos) => adresses(trier({ titres: [], photos }));
  assert.deepEqual(garde(photo('https://www.bienici.com/static/logo.svg'), photo(vue(1)), photo(vue(2), { alt: 'Logo de l\'agence' }), photo(IMG + 'logo-agence.png'), photo(vue(3), { alt: 'Séjour' })), [vue(1), vue(3)]);
  assert.deepEqual(garde(photo('https://exemple.fr/1.jpg'), photo('http://img.leboncoin.fr/2.jpg'), photo('https://faux-pap.fr/3.jpg'), photo(vue(1))), [vue(1)], 'le relais les refuserait : elles ne partent pas');
  assert.deepEqual(garde(photo(IMG + '600x400/a.jpg'), photo(IMG + '1200x800/a.jpg'), photo(IMG + '600x400/b.jpg')), [IMG + '600x400/a.jpg', IMG + '600x400/b.jpg']);
});

test('la photo la plus grande d\'abord, celle qu\'on a vue en secours', () => {
  const r = trier({ titres: [], photos: [photo(vue(1), { grande: large(1) })] });
  assert.deepEqual(r.photos[0].adresses, [large(1), vue(1)]);
  // Bien'ici : l'adresse affichée demande 600 × 370 ; sans la taille, la photo entière.
  const F = 'https://file.bienici.com/photo/ag-1_a.jpg';
  assert.deepEqual(trier({ titres: [], photos: [photo(F + '?width=600&height=370&fit=cover')] }).photos[0].adresses, [F, F + '?width=600&height=370&fit=cover']);
  // Leboncoin a besoin de sa règle : on n'y touche pas.
  assert.deepEqual(trier({ titres: [], photos: [photo(vue(1))] }).photos[0].adresses, [vue(1)]);
});

test('vingt photos au plus, et on sait combien il y en avait', () => {
  const r = trier({ galeries: [{ cle: 'urls', objets: false, l: Array.from({ length: 31 }, (_, i) => large(i + 1)) }] });
  assert.deepEqual([r.photos.length, r.total, adresses(r)[19]], [20, 31, large(20)]);
});

test('ce qui arrive de la page est hostile : types, tailles, https', () => {
  const ctx = app(), v = o => copie(ctx.sfPaquetValide(page(o)));
  for (const x of [null, 'x', 12, {}, [null, 1, 'https://img.leboncoin.fr/1.jpg', { u: 5 }, { u: 'javascript:alert(1)' }, { u: 'https://' + 'a'.repeat(2000) }]]) {
    assert.deepEqual(v({ photos: x }).photos, []);
    assert.deepEqual(v({ galeries: x }).galeries, []);
  }
  const p = v({ photos: Array(500).fill(photo(vue(1), { alt: 'x'.repeat(9999), rang: '3', grande: 'data:x' })), titres: Array(500).fill('t'.repeat(9999)), haut: 'h'.repeat(99999),
    galeries: Array(500).fill({ cle: 'c'.repeat(999), objets: 'oui', l: Array(500).fill(large(1)) }) });
  assert.deepEqual([p.photos.length, p.photos[0].alt.length, p.photos[0].rang, p.photos[0].grande], [40, 120, 0, '']);
  assert.deepEqual([p.titres.length, p.titres[0].length, p.haut.length], [60, 120, 4000]);
  assert.deepEqual([p.galeries.length, p.galeries[0].l.length, p.galeries[0].objets, p.galeries[0].cle.length], [12, 40, true, 60]);
  // Un ancien favori ne donnait que des adresses : rien pour écarter les voisines, donc aucune photo.
  assert.deepEqual(v({ favori: 2, photos: [vue(1), vue(2)] }).photos, []);
});

test('l\'application et le relais connaissent les mêmes portails', () => {
  const relais = fs.readFileSync(path.join(__dirname, '../supabase/functions/photo-annonce/index.ts'), 'utf8');
  const liste = [.../const HEBERGEURS = \[([^\]]+)\]/.exec(relais)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.ok(liste.length >= 6, 'témoin');
  assert.deepEqual(liste.sort(), copie(lire(app(), 'SF_SOURCES_DOMAINES')).map(([d]) => d).sort());
});

/* ─── LA REPRISE ───────────────────────────────────────────────────────── */

// Une fiche ouverte, un relais de théâtre. `repondre(adresse, n)` rend { type } ou { statut }.
function fiche(repondre, o = {}) {
  const ctx = app(), els = {}, demandes = [], etat = { ensemble: 0, max: 0 }, sec = { open: false, getBoundingClientRect: () => ({ top: 0 }) };
  const el = id => (els[id] ??= { id, value: '', innerHTML: '', textContent: '', dataset: {}, tagName: 'INPUT', classList: { contains: () => false, toggle() {}, add() {}, remove() {} },
    setAttribute() {}, removeAttribute() {}, focus() {}, scrollIntoView() {}, closest: () => null });
  ctx.document.getElementById = el;
  ctx.document.querySelector = q => (/fichiers/.test(q) ? sec : null);
  ctx.sfnMaj = () => {};
  ctx.File = class { constructor(p, name, { type }) { Object.assign(this, { name, type, size: 9, de: p[0].de }); } };
  ctx.sfReduirePhoto = async f => f;
  ctx.refreshBienPhotos = () => { etat.rendus = (etat.rendus || 0) + 1; };   // le vrai rendu : banc/photos.mjs
  ctx.sfLireDataUrl = async f => 'data:' + f.de;
  injecter(ctx, { currentPage: 'nouveau', allSCI: [], editingId: null, sciOui: false, bienPhotos: [], sfnPhotos: null, ...o });
  lire(ctx, 'db').functions = { invoke: async (nom, { body }) => {
    assert.equal(nom, 'photo-annonce');
    demandes.push(body.adresse);
    etat.max = Math.max(etat.max, ++etat.ensemble);
    const r = await repondre(body.adresse, demandes.length);
    etat.ensemble--;
    if (r.type) return { data: { size: 9, de: body.adresse }, error: null, response: { headers: { get: h => (h === 'x-type-image' ? r.type : null) } } };
    return { data: null, error: { name: 'x', context: r.statut ? { status: r.statut } : new Error('réseau') } };
  } };
  const photos = () => copie(lire(ctx, 'bienPhotos').map(p => p.data.slice(5)));
  const dit = () => el('sfn-annonce-photos').innerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return { ctx, els, demandes, etat, sec, photos, dit, remplir: (p = page()) => ctx.sfnRemplirDepuisAnnonce(ctx.sfPaquetValide(p)), fin: () => lire(ctx, 'sfnPhotos')?.promesse };
}
const JPEG = async () => ({ type: 'image/jpeg' });
const avecGalerie = (n = 12) => page({ galeries: [{ cle: 'urls_large', objets: false, l: Array.from({ length: n }, (_, i) => large(i + 1)) }] });

test('les photos arrivent dans la fiche, dans l\'ordre de l\'annonce, quel que soit l\'ordre des réponses', async () => {
  const f = fiche(async (a, n) => { for (let i = 0; i < (13 - n) * 3; i++) await null; return { type: 'image/webp' }; });
  f.remplir(avecGalerie());
  assert.equal(f.els['f-ville'] !== undefined, true, 'témoin : les champs se remplissent sans attendre les photos');
  assert.match(f.dit(), /Reprise des photos/);
  await f.fin();
  assert.deepEqual(f.photos(), DOUZE.map(large));
  assert.ok(f.etat.max > 1 && f.etat.max <= 4, 'quelques-unes à la fois : ' + f.etat.max);
  assert.match(f.dit(), /^12 photos reprises/);
  assert.match(f.els['sfn-annonce-photos'].innerHTML, /sfnVoirPhotos\(\)/, 'on peut aller les voir');
  assert.equal(f.sec.open, true, 'leur section s\'ouvre');
  assert.equal(lire(f.ctx, 'sfnModifie'), true);
  assert.equal(f.etat.rendus, 12, 'chacune se montre dès qu\'elle arrive');
  const p = lire(f.ctx, 'bienPhotos')[0];
  assert.deepEqual([p.kind, p.name, p._file.type], ['b64', 'annonce-1.webp', 'image/webp'], 'prêtes pour l\'enregistrement, sous un nom neutre');
});

test('une photo refusée retente l\'adresse affichée, puis manque, et cela se dit', async () => {
  const f = fiche(async a => (/ad-large/.test(a) && /[/]2\.jpg/.test(a) ? { statut: 502 } : /[/]5\.jpg/.test(a) ? { statut: 415 } : { type: 'image/jpeg' }));
  f.remplir(avecGalerie(6));
  await f.fin();
  assert.deepEqual(f.photos(), [large(1), vue(2), large(3), large(4), large(6)]);
  assert.match(f.dit(), /^5 photos reprises sur 6/);
});

test('un portail qui refuse n\'est pas harcelé, un relais absent non plus', async () => {
  const refus = fiche(async () => ({ statut: 502 }));
  refus.remplir(avecGalerie());
  await refus.fin();
  assert.deepEqual(refus.demandes, [large(1), vue(1), large(2), vue(2), large(3), vue(3)], 'trois photos essayées, une à la fois');
  assert.equal(refus.etat.max, 1);
  assert.match(refus.dit(), /n'ont pas pu être reprises/);
  assert.deepEqual(refus.photos(), []);
  assert.equal(refus.sec.open, false);
  // Relais absent, compte refusé, réseau coupé : la première réponse suffit.
  for (const r of [{ statut: 404 }, { statut: 403 }, {}]) {
    const f = fiche(async () => r);
    f.remplir(avecGalerie());
    await f.fin();
    assert.equal(f.demandes.length, 1);
    assert.match(f.dit(), /n'ont pas pu être reprises/);
  }
  // Mais une photo manquante au début n'arrête pas les autres.
  const f = fiche(async a => (/[/][12]\.jpg/.test(a) ? { statut: 502 } : { type: 'image/jpeg' }));
  f.remplir(avecGalerie());
  await f.fin();
  assert.equal(f.photos().length, 10);
});

test('un portail trop lent : passé le délai, plus rien ne part, et ce qui est là reste', async () => {
  let heure = 0;
  const f = fiche(async () => { heure += 8000; return { type: 'image/jpeg' }; });
  f.ctx.Date = class extends Date { static now() { return heure; } };
  f.remplir(avecGalerie());
  await f.fin();
  assert.ok(f.demandes.length >= 4 && f.demandes.length <= 8, `${f.demandes.length} demandes`);
  assert.match(f.dit(), new RegExp(`^${f.demandes.length} photos reprises sur 12`));
});

test('ce que rend le relais est vérifié : un type inconnu n\'entre pas', async () => {
  const f = fiche(async () => ({ type: 'image/svg+xml' }));
  f.remplir(avecGalerie(3));
  await f.fin();
  assert.deepEqual(f.photos(), []);
});

test('une fiche qui a déjà des photos les garde ; la page sans photo le dit ; un ancien favori aussi', async () => {
  const f = fiche(JPEG, { bienPhotos: [{ kind: 'b64', data: 'data:la mienne', name: 'a.jpg' }] });
  f.remplir();
  assert.equal(f.demandes.length, 0);
  assert.deepEqual(f.photos(), ['la mienne']);
  assert.match(f.els['sfn-annonce-bilan'].innerHTML, /laissés tels quels : Photos/);
  const sans = fiche(JPEG);
  sans.remplir(page({ photos: [] }));
  assert.match(sans.dit(), /Aucune photo/);
  const ancien = fiche(JPEG);
  ancien.remplir(page({ favori: 2, photos: [vue(1)] }));
  assert.equal(ancien.dit(), '', 'c\'est la réinstallation qui est proposée');
  assert.match(ancien.els['sfn-annonce-bilan'].innerHTML, /photos[^<]*<a href="envoyer\.html"/);
});

test('remplir deux fois ne demande pas deux fois les photos', async () => {
  const f = fiche(JPEG);
  f.remplir(); f.remplir();
  assert.match(f.dit(), /Reprise des photos/, 'l\'avancement reste affiché');
  await f.fin();
  assert.equal(f.demandes.length, 3);
  assert.equal(f.photos().length, 3);
});

test('la fiche quittée pendant la reprise : rien n\'entre dans une autre', async () => {
  let ouvrir; const porte = new Promise(r => { ouvrir = r; });
  const f = fiche(async () => { await porte; return { type: 'image/jpeg' }; });
  f.remplir(avecGalerie());
  const fin = f.fin();
  injecter(f.ctx, { sfnJeton: 99, bienPhotos: [], sfnPhotos: null });
  ouvrir();
  await fin;
  assert.deepEqual(f.photos(), []);
  assert.equal(f.demandes.length, 1, 'les suivantes ne partent plus');
});

test('une photo ajoutée à la main ou retirée pendant la reprise reste comme on l\'a mise', async () => {
  let ouvrir; const porte = new Promise(r => { ouvrir = r; });
  const f = fiche(async a => { if (!/[/][1]\.jpg/.test(a)) await porte; return { type: 'image/jpeg' }; });
  f.remplir();
  for (let i = 0; i < 20; i++) await null;
  assert.equal(f.photos().length, 1, 'témoin : la première est là');
  f.ctx.removeBienPhoto(0);
  lire(f.ctx, 'bienPhotos').push({ kind: 'b64', data: 'data:la mienne', name: 'm.jpg' });
  ouvrir();
  await f.fin();
  assert.deepEqual(f.photos(), ['la mienne', vue(2), vue(3)]);
});

test('une panne de lecture sur l\'appareil n\'empêche ni les autres photos ni l\'enregistrement', async () => {
  const f = fiche(JPEG);
  let n = 0;
  f.ctx.sfLireDataUrl = async x => { if (++n === 1) throw new Error('illisible'); return 'data:' + x.de; };
  f.remplir();
  await assert.doesNotReject(f.fin());
  assert.equal(f.photos().length, 2);
  assert.match(f.dit(), /^2 photos reprises sur 3/);
});

test('« Ajouter le bien » attend les photos encore en route', async () => {
  let ouvrir; const porte = new Promise(r => { ouvrir = r; });
  const f = fiche(async () => { await porte; return { type: 'image/jpeg' }; });
  f.ctx.sfnValider = () => []; f.ctx.getFormData = () => ({ titre: 'Maison', statut: 'Renseignements Web' });
  f.ctx.loadBiens = async () => {}; f.ctx.sfnAller = () => {};
  f.ctx.document.querySelectorAll = () => [];
  const envoyees = [];
  lire(f.ctx, 'TI_STORAGE').upload = async (b, id, fichier) => { envoyees.push(fichier.de); return { path: 'p/' + envoyees.length, name: fichier.name }; };
  let ranges = null;
  lire(f.ctx, 'db').from = () => { const q = { insert: () => q, select: () => q, single: async () => ({ data: { id: 'b1' }, error: null }),
    update: v => { ranges = v.photos_paths; return q; }, eq: async () => ({ error: null }) }; return q; };
  f.remplir();
  const enregistre = f.ctx.saveBien();
  for (let i = 0; i < 50; i++) await null;
  assert.equal(envoyees.length, 0, 'témoin : elles sont encore en route');
  assert.match(f.els['btn-save'].innerHTML, /Photos de l.annonce/);
  ouvrir();
  await enregistre;
  assert.deepEqual(envoyees, [vue(1), vue(2), vue(3)]);
  assert.equal(ranges.length, 3, 'rangées avec la fiche');
});

/* ─── CE QUE LA VERSION 3 DU FAVORI PERMET AUSSI ───────────────────────── */

test('le prix au-dessus de `main` sert quand rien d\'autre ne le dit', () => {
  const prix = o => { const c = app(); return c.sfPaquetLire(c.sfPaquetValide(page({ texte: 'Description\nMaison de plain-pied', titre: 'Maison 5 pièces 124 m²', ...o }))).prix_affiche; };
  assert.equal(prix({}), null, 'témoin');
  assert.equal(prix({ haut: 'Accueil\nMaison · 124 m² · 5 pièces\n248 640 €\n2 005 € / m²' }), 248640);
  assert.equal(prix({ haut: '199 000 €', texte: 'Prix : 248 640 €' }), 248640, 'il complète, il ne contredit pas');
  assert.equal(prix({ haut: '199 000 €\n248 640 €' }), null, 'deux prix : aucun');
  const deux = 'Prix : 248 640 €\nPrix : 262 000 €';
  assert.equal(prix({ texte: deux }), null, 'témoin : le texte seul hésite');
  assert.equal(prix({ texte: deux, haut: '248 640 €' }), 248640, 'il départage');
  assert.equal(prix({ texte: deux, haut: '199 000 €' }), null, 'il ne départage pas avec un troisième');
});

test('RÉGRESSION — deux annonces de la même agence ne sont pas la même annonce', () => {
  const B = 'https://www.bienici.com/annonce/vente/chelles/maison/6pieces/ag750123-';
  const ajour = (adresse, canonique) => { const c = app(); return c.sfPaquetEnteteAJour(c.sfPaquetValide(page({ adresse, canonique, titre: 'x' }))); };
  assert.equal(ajour(B + '304567890', B + '304567890'), true, 'témoin');
  assert.equal(ajour(B + '304567890', B + '309999999'), false, 'l\'en-tête de l\'annonce précédente, avec son prix');
  assert.equal(ajour(B + '304567890', 'https://www.bienici.com/annonce/304567890'), true, 'une adresse plus courte de la même annonce');
});
