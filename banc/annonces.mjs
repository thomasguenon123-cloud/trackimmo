/* LES FAUSSES ANNONCES DU BANC (THO-167) — calquées sur ce qu'une vraie page
   montre (Bien'ici, relevé du 23/12) et sur ce qui peut mal tourner ailleurs.
   Tout y est inventé : adresses, agences, prix. Un cas = une page servie par un
   portail de théâtre, ce que Stonefolio DOIT remplir (`attendu`), et ce qui ne
   doit JAMAIS entrer dans la fiche (`interdits`).
   ⚠️ Chaque page porte un piège qui a réellement trompé la lecture, ou l'aurait
   trompée : le garder en retouchant un cas. */
export const PIEGE = '"><img src=x onerror="window.__xss=(window.__xss||0)+1">';

const HOTE = 'https://www.bienici.com';
const CHEMIN = '/annonce/vente/villeparisis/maison/6pieces/agence-exemple-14349560';

/* Des annonces voisines, sous le bien : un autre prix, plus élevé, une autre
   ville, et « à la charge du vendeur », qui n'est pas une charge. */
const SIMILAIRES = `<section><h2>Annonces similaires</h2>
  <article><p>Maison 7 pièces 160 m²</p><p>Meaux (77100)</p><p>415 000 €</p><p>Honoraires à la charge du vendeur</p><p>275 000 €</p></article>
  <article><p>Maison 4 pièces 80 m²</p><p>Claye-Souilly (77410)</p><p>Charges de copropriété : 4 800 €/an</p><p>Taxe foncière : 2 900 €</p></article></section>`;
const PHOTOS = [1, 2, 3].map(i => `<img src="/photos/${i}.png" width="400" height="300" alt="">`).join('')
  + '<img src="/photos/logo.png" width="40" height="40" alt="">';

// Deux blocs JSON-LD : le premier n'a qu'un nom, le second la ville et le code postal.
const DEUX_BLOCS = [
  { '@context': 'http://schema.org', '@type': 'Product', name: 'Achat maison 6 pièces 115 m², Villeparisis - 299 000 €',
    offers: { '@type': 'Offer', priceSpecification: { '@type': 'PriceSpecification', priceCurrency: 'EUR', valueAddedTaxIncluded: true, price: 299000 } } },
  { '@context': 'http://schema.org', '@type': 'Accommodation', address: { '@type': 'PostalAddress', addressLocality: 'Villeparisis', postalCode: '77270' },
    numberOfRooms: 6, floorSize: { '@type': 'QuantitativeValue', value: 114.95, unitCode: 'MTK' } },
];
const CORPS = `<nav><a>Acheter</a> <a>Annonces similaires</a> <a>Se connecter</a></nav>
  <h1>La clé API n'est pas valide.</h1>
  <h1>Achat maison 6 pièces 115 m²<br>77270 Villeparisis (Normandie - Niémen)</h1>
  <p>299 000 €</p><p>2 601 €/m²</p>${PHOTOS}
  <h2>Descriptif</h2><p>Maison familiale, séjour de 32 m², jardin de 210 m². Garage.</p>
  <p>Honoraires à la charge du vendeur.</p>
  <p>Charges de copropriété : 919 € par an</p>`;

const page = ({ titre, tete = '', jsonld = [], corps }) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${titre}</title>
  ${tete}${jsonld.map(b => `<script type="application/ld+json">${typeof b === 'string' ? b : JSON.stringify(b)}</script>`).join('')}</head>
  <body>${corps}<p id="z"></p></body></html>`;
const tete = (chemin, titre) => `<link rel="canonical" href="${HOTE}${chemin}"><meta property="og:title" content="${titre}">
  <meta property="og:url" content="${HOTE}${chemin}"><meta property="og:image" content="${HOTE}/photos/1.png">`;

const TITRE = 'Achat maison 6 pièces 115 m², Villeparisis - 299 000 €';
const COMPLET = { 'f-titre': 'Maison 6 pièces 115 m², Villeparisis', 'f-ville': 'Villeparisis', 'f-cp': '77270', 'f-type': 'T4+',
  'f-surface': '114,95', 'f-prix': '299 000', 'f-copro': '919', 'f-source': "Bien'ici", 'f-lien': HOTE + CHEMIN, 'f-balise': 'Veille' };
const INTERDITS = ['415 000', '275 000', '4 800', '2 900', 'Meaux', '77100', 'clé API'];
const VRAIE = page({ titre: TITRE, tete: tete(CHEMIN, TITRE), jsonld: DEUX_BLOCS, corps: CORPS + SIMILAIRES });

export const CAS = {
  // La page de Thomas : deux blocs, annonces voisines, photos lisibles.
  'deux-blocs': { url: HOTE + CHEMIN + '?q=%2Frecherche%2Fachat', html: VRAIE, photos: 'lisibles', voie: 'direct', attendu: COMPLET, interdits: INTERDITS },
  // Le portail refuse la lecture de ses photos : rien d'autre ne doit en souffrir.
  'photos-refusees': { url: HOTE + CHEMIN, html: VRAIE, photos: 'refusees', voie: 'direct', attendu: COMPLET, interdits: INTERDITS },
  // Le portail coupe le lien entre fenêtres (COOP) : le presse-papier donne la même fiche.
  'lien-coupe': { url: HOTE + CHEMIN, html: VRAIE, photos: 'lisibles', entetes: { 'cross-origin-opener-policy': 'same-origin' },
    voie: 'colle', attendu: COMPLET, interdits: INTERDITS },
  // Il coupe le lien ET détourne la copie.
  'copie-detournee': { url: HOTE + CHEMIN, photos: 'lisibles', entetes: { 'cross-origin-opener-policy': 'same-origin' },
    html: VRAIE.replace('</body>', '<script>document.addEventListener("copy",e=>{e.clipboardData.setData("text/plain","COPIE INTERDITE");e.preventDefault()})</script></body>'),
    voie: 'colle', attendu: COMPLET, interdits: [...INTERDITS, 'COPIE INTERDITE'] },
  // Aucune donnée structurée : le titre, l'adresse et le texte suffisent.
  'texte-seul': { url: 'https://www.pap.fr/annonces/appartement-lyon-69003-r445566778?utm_source=alerte', photos: 'lisibles', voie: 'direct',
    html: page({ titre: 'Vente appartement 3 pièces 62 m² Lyon (69003) | De Particulier à Particulier', corps: `<main><h1>Vente appartement 3 pièces 62 m²</h1>
      <p>Lyon 3ème (69003)</p><p>235 000 €</p><p>Charges de copropriété : 100 € par mois</p><p>Taxe foncière : 980 €</p>${SIMILAIRES}</main>` }),
    attendu: { 'f-titre': 'Appartement 3 pièces 62 m² Lyon', 'f-ville': 'Lyon', 'f-cp': '69003', 'f-type': 'T3', 'f-surface': '62', 'f-prix': '235 000',
      'f-copro': '1 200', 'f-taxe': '980', 'f-source': 'PAP', 'f-lien': 'https://www.pap.fr/annonces/appartement-lyon-69003-r445566778', 'f-balise': 'Veille' },
    interdits: ['415 000', '275 000', 'Meaux', '77100'] },
  /* Les données structurées elles-mêmes trompent : l'agence a son adresse, les
     annonces voisines sont déclarées, un bloc est illisible, et chaque texte
     porte un piège d'injection. */
  'donnees-hostiles': { url: 'https://www.seloger.com/annonces/achat/appartement/bron-69/centre/223344556.htm', photos: 'refusees', voie: 'direct',
    html: page({ titre: 'Appartement T2 45 m² à Bron', tete: '<link rel="canonical" href="https://www.seloger.com/">',
      jsonld: ['{ illisible', { '@type': 'RealEstateAgent', name: 'Agence Exemple', address: { addressLocality: 'Paris', postalCode: '75008' } },
        { '@type': 'ItemList', itemListElement: [{ '@type': 'Product', name: 'Villa 9 pièces', offers: { price: 990000, priceCurrency: 'EUR' } }] },
        { '@type': 'Apartment', name: 'Appartement 2 pièces 45 m²' + PIEGE.replace(/</g, '\\u003c'), numberOfRooms: '2', floorSize: '45 m²',
          address: { addressLocality: 'BRON', postalCode: 69500 }, offers: { '@type': 'Offer', price: '149000.00', priceCurrency: 'EUR',
            seller: { name: 'Agence Exemple', address: { addressLocality: 'Paris', postalCode: '75008' } } } }]
        .map(b => typeof b === 'string' ? b : JSON.stringify(b).replace(/\\\\u003c/g, '\\u003c')),
      corps: `<h1>Appartement T2 45 m² à Bron</h1><p>149 000 €</p>${SIMILAIRES}` }),
    attendu: { 'f-ville': 'Bron', 'f-cp': '69500', 'f-type': 'T2', 'f-surface': '45', 'f-prix': '149 000', 'f-source': 'SeLoger',
      'f-lien': 'https://www.seloger.com/annonces/achat/appartement/bron-69/centre/223344556.htm', 'f-balise': 'Veille' },
    interdits: ['990 000', '415 000', 'Paris', '75008'] },
  // Le favori de la v=111, encore dans la barre : une seule ligne collée. Rien d'inventé, et on propose de le réinstaller.
  'favori-ancien': { url: HOTE + CHEMIN, html: VRAIE, photos: 'lisibles', voie: 'colle', ancien: TITRE,
    attendu: { 'f-type': 'T4+', 'f-surface': '115', 'f-prix': '299 000', 'f-balise': 'Veille' }, interdits: INTERDITS, bilan: /favori/i },
};
