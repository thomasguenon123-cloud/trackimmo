/* LES FAUSSES ANNONCES DU BANC (THO-167) — calquées sur ce qu'une vraie page
   montre (Bien'ici, relevé du 23/12) et sur ce qui peut mal tourner ailleurs.
   Tout y est inventé : adresses, agences, prix. Un cas = une page servie par un
   portail de théâtre, ce que Stonefolio DOIT remplir (`attendu`), et ce qui ne
   doit JAMAIS entrer dans la fiche (`interdits`).
   ⚠️ Chaque page porte un piège qui a réellement trompé la lecture, ou l'aurait
   trompée : le garder en retouchant un cas. */
export const PIEGE = '"><img src=x onerror="window.__xss=(window.__xss||0)+1">';

const HOTE = 'https://www.bienici.com';
const CHEMIN = '/annonce/vente/chelles/maison/6pieces/agence-exemple-10000001';

/* LA CLASSE ÉNERGIE (THO-11), calquée sur la vraie page de Bien'ici (24/12) : fermée,
   elle ne montre que la bonne lettre ; ouverte, les sept, et le texte ne dit plus laquelle.
   Une annonce voisine montre aussi la sienne : elle ne doit jamais entrer. */
const LIGNE = (sorte, l, active, detail) => `<div class="${sorte}-line${active ? ' active' : ''}">${active ? detail : ''}<div class="${sorte}-line__classification"><span${active ? ' style="font-size:45px"' : ''}>${l}</span></div></div>`;
const ECHELLES = (energie, climat, ouverte) => ['dpe', 'ges'].map((sorte, i) => {
  const bonne = i ? climat : energie, lettres = ouverte ? 'ABCDEFG'.split('') : [bonne];
  const detail = i ? '' : '<div>Consommation<br><i>(énergie primaire)</i></div><b>217</b> kWh/m<sup>2</sup>.an<div>Émissions</div><b>47*</b> kgCO<sub>2</sub>/m<sup>2</sup>.an';
  return `<p>Performance ${i ? 'climatique' : 'énergétique'}</p>${i ? '<p>* Dont émissions de gaz à effet de serre</p>' : ''}${lettres.map(l => LIGNE(sorte, l, l === bonne, detail)).join('')}`;
}).join('');
const DPE = (energie, climat, ouverte = false) => `<h2>Diagnostic de Performance Énergétique</h2><p>Date de réalisation du DPE : 30 mai 2025</p>${ECHELLES(energie, climat, ouverte)}
  <p>Diagnostic réalisé après le 1er juillet 2021 (${ouverte ? 'afficher juste les valeurs' : 'afficher le schéma complet'})</p>
  <p>Montant estimé des dépenses annuelles d’énergie pour un usage standard :</p><p>Entre 970 € et 1 380 € par an</p><p>Prix moyens des énergies indexés au 30 mai 2025 (abonnement compris)</p>`;
const LU_DPE = { 'f-dpe': 'D', 'f-ges': 'B', 'f-dpe-date': '2025-05-30', 'f-dpe-min': '970', 'f-dpe-max': '1 380', 'f-dpe-prix': '30 mai 2025', 'f-dpe-verifie': 'non' };
// Une échelle sans classe parlante : `marque` distingue la bonne lettre, ou rien ne le fait.
const ECHELLE_NUE = (titre, bonne, marque) => `<p>${titre}</p><div style="display:flex">${'ABCDEFG'.split('').map(l => `<span class="x1${l === bonne ? ' ' + marque : ''}">${l}</span>`).join('')}</div>`;

/* Des annonces voisines, sous le bien : un autre prix, plus élevé, une autre
   ville, et « à la charge du vendeur », qui n'est pas une charge. */
const SIMILAIRES = `<section><h2>Annonces similaires</h2>
  <article><a href="/annonce/vente/meaux/maison/agence-exemple-20000002"><img src="/photos/voisine-1.png" width="400" height="300" alt=""></a><p>Maison 7 pièces 160 m²</p><p>Meaux (77100)</p><p>415 000 €</p><p>Honoraires à la charge du vendeur</p><p>275 000 €</p><p>DPE : G</p>${ECHELLES('G', 'F', true)}</article>
  <article><img src="/photos/voisine-2.png" width="400" height="300" alt=""><img src="/photos/voisine-3.png" width="400" height="300" alt=""><p>Maison 4 pièces 80 m²</p><p>Claye-Souilly (77410)</p><p>Charges de copropriété : 4 800 €/an</p><p>Taxe foncière : 2 900 €</p></article></section>`;
// Le même bloc, sous l'intitulé que lui donne chaque portail.
const voisines = intitule => SIMILAIRES.replace('Annonces similaires', intitule);
// Les photos du bien : trois montrées ; et l'agence, qui a les siennes sur la même page.
const PHOTOS = [1, 2, 3].map(i => `<img src="/photos/${i}.png" width="400" height="300" alt="">`).join('')
  + '<img src="/photos/logo.png" width="40" height="40" alt="">';

// Deux blocs JSON-LD : le premier n'a qu'un nom, le second la ville et le code postal.
const DEUX_BLOCS = [
  { '@context': 'http://schema.org', '@type': 'Product', name: 'Achat maison 6 pièces 118 m², Chelles - 312 000 €',
    offers: { '@type': 'Offer', priceSpecification: { '@type': 'PriceSpecification', priceCurrency: 'EUR', valueAddedTaxIncluded: true, price: 312000 } } },
  { '@context': 'http://schema.org', '@type': 'Accommodation', address: { '@type': 'PostalAddress', addressLocality: 'Chelles', postalCode: '77500' },
    numberOfRooms: 6, floorSize: { '@type': 'QuantitativeValue', value: 118.4, unitCode: 'MTK' } },
];
const CORPS = `<nav><a>Acheter</a> <a>Annonces similaires</a> <a>Se connecter</a></nav>
  <h1>La clé API n'est pas valide.</h1>
  <h1>Achat maison 6 pièces 118 m²<br>77500 Chelles (Quartier Exemple)</h1>
  <p>312 000 €</p><p>2 635 €/m²</p>${PHOTOS}
  <h2>Descriptif</h2><p>Maison familiale, séjour de 32 m², jardin de 210 m². Garage.</p>
  <p>Honoraires à la charge du vendeur.</p>
  <p>Charges de copropriété : 940 € par an</p>${DPE('D', 'B')}`;

const page = ({ titre, tete = '', jsonld = [], corps }) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${titre}</title>
  ${tete}${jsonld.map(b => `<script type="application/ld+json">${typeof b === 'string' ? b : JSON.stringify(b)}</script>`).join('')}</head>
  <body>${corps}<p id="z"></p></body></html>`;
const tete = (chemin, titre) => `<link rel="canonical" href="${HOTE}${chemin}"><meta property="og:title" content="${titre}">
  <meta property="og:url" content="${HOTE}${chemin}"><meta property="og:image" content="${HOTE}/photos/1.png">`;

const TITRE = 'Achat maison 6 pièces 118 m², Chelles - 312 000 €';
const COMPLET = { 'f-titre': 'Maison 6 pièces 118 m², Chelles', 'f-ville': 'Chelles', 'f-cp': '77500', 'f-type': 'Maison',
  'f-surface': '118,4', 'f-prix': '312 000', 'f-copro': '940', 'f-source': "Bien'ici", 'f-lien': HOTE + CHEMIN, 'f-balise': 'Veille', ...LU_DPE, 'f-etage': '' };
const INTERDITS = ['415 000', '275 000', '4 800', '2 900', 'Meaux', '77100', 'clé API'];
const VRAIE = page({ titre: TITRE, tete: tete(CHEMIN, TITRE), jsonld: DEUX_BLOCS, corps: CORPS + SIMILAIRES });

/* Une maison vendue par une agence sur Leboncoin : l'ordre et les intitulés sont
   ceux des captures, le bien et les montants sont inventés. */
const LEBONCOIN_MAISON = `<nav><a>Accueil</a> <a>Ventes immobilières</a> <a>Eure</a> <a>Pont-Audemer 27500</a></nav>
  <section>${[1, 2, 3].map(i => `<img src="/photos/${i}.png?rule=vue" width="400" height="300" alt="">`).join('')}<p>Maison · 124 m² · 5 pièces</p><p>248\u202f640 €</p><p>2\u202f005 € / m²</p><a>Voir le détail du prix</a> <a>Simuler mon prêt</a></section>
  <main><h2>Description</h2><p>Maison 5 pièces 124 m²</p><p>Maison de plain-pied sur une parcelle d'environ 900 m2, garage indépendant d'environ 30 m2.</p>
    <p>Montant estimé des dépenses annuelles d'énergie pour un usage standard : entre 1 760 € et 2 530 € sur les années 2021, 2022 et 2023 (abonnements compris).</p>
    <h2>Les informations clés</h2><p>Type de bien</p><p>Maison</p><p>Surface habitable</p><p>124 m²</p><p>Surface totale du terrain</p><p>900 m²</p>
    ${ECHELLE_NUE('Classe énergie', '', '')}${ECHELLE_NUE('GES', '', '')}
    <h2>Localisation</h2><p>Pont-Audemer (27500)</p>
    <h2>Coût du projet</h2><p>Prix du bien <span>(Honoraires inclus)</span></p><p>248\u202f640 €</p><p>2\u202f005 € / m²</p><p>Les honoraires sont à la charge de l'acheteur.</p>
    <p>Prix hors honoraires</p><p>236\u202f800 €</p><p>Honoraires TTC à la charge de l'acheteur (5% du prix du bien hors honoraires)</p><p>11\u202f840 €</p>
    <p>Frais de notaire estimés</p><p>18\u202f944 €</p><p>Montant estimé du projet</p><p>267\u202f584 €</p>
    <h2>Charges futures du bien</h2><p>Estimation de la facture énergétique</p><p>entre 1760 et 2\u202f530 € / an</p>
    <h2>Simuler mon prêt</h2><p>Prix du bien</p><input value="248640"><p>€</p><p>Apport personnel</p><input value="24864"><p>€</p><p>10 % du prix total recommandé</p>
    <p>Mensualités :</p><p>1\u202f521 € / mois*</p><p>Montant de l'emprunt :</p><p>243\u202f667 €</p><p>Coût des intérêts :</p><p>121\u202f500 €</p><p>(taux d'intérêt annuel moyen : 4,25 %)</p>
    <p>Frais de notaire :</p><p>19\u202f891 €</p><p>(8 % du prix de vente dans l'ancien)</p>
    <h2>Les annonces de ce pro</h2><article><p>Maison 3 pièces 45 m²</p><p>205\u202f500 €</p><p>Honfleur 14600</p></article>${voisines('Ces annonces peuvent vous intéresser')}</main>`;

export const CAS = {
  // La page de Thomas : deux blocs, annonces voisines, photos lisibles.
  'deux-blocs': { url: HOTE + CHEMIN + '?q=%2Frecherche%2Fachat', html: VRAIE, photos: 'lisibles', voie: 'direct', attendu: COMPLET, interdits: INTERDITS },
  // La même, son échelle énergie ouverte : seul le dessin dit la bonne lettre.
  'echelle-ouverte': { url: HOTE + CHEMIN, html: VRAIE.replace(DPE('D', 'B'), DPE('D', 'B', true)), photos: 'lisibles', voie: 'direct', attendu: COMPLET, interdits: INTERDITS },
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
      'f-copro': '1 200', 'f-taxe': '980', 'f-source': 'PAP', 'f-lien': 'https://www.pap.fr/annonces/appartement-lyon-69003-r445566778', 'f-balise': 'Veille', 'f-dpe': '', 'f-etage': '' },
    interdits: ['415 000', '275 000', 'Meaux', '77100'], bilan: /ne donne pas la classe énergie/ },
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
      corps: `<h1>Appartement T2 45 m² à Bron</h1><p>149 000 €</p><p>DPE</p><b class="${PIEGE.replace(/"/g, '&quot;')}">B</b><img alt="Classe énergie ${PIEGE.replace(/"/g, '&quot;')}" src="/photos/dpe-b.png">${SIMILAIRES}` }),
    attendu: { 'f-ville': 'Bron', 'f-cp': '69500', 'f-type': 'T2', 'f-surface': '45', 'f-prix': '149 000', 'f-source': 'SeLoger',
      'f-lien': 'https://www.seloger.com/annonces/achat/appartement/bron-69/centre/223344556.htm', 'f-balise': 'Veille' },
    interdits: ['990 000', '415 000', 'Paris', '75008'] },
  /* ─── CALQUÉS SUR LES VRAIS LIBELLÉS (relevé du 23/12, recherche web) ───
     Les intitulés et la forme des titres sont ceux des portails ; les biens,
     les rues et les montants sont inventés. La PAGE elle-même n'a pas été lue :
     l'ordre des blocs reste une supposition. */
  // SeLoger : un quartier collé à la ville dans le titre, « 1 chambre » juste
  // avant la surface, les frais de notaire et le total du projet sous le prix.
  'seloger-titre': { url: 'https://www.seloger.com/annonce/26ZZ00EXEMPL', photos: 'refusees', voie: 'direct',
    html: page({ titre: 'Appartement à vendre T2/F2 47.25 m² 189000 € Les Tilleuls - Gare Pantin (93500)', corps: `<h1>Appartement à vendre</h1>
      <p>189 000 €</p><p>4 000 €/m²</p><p>À partir de 1 030 €/mois</p><p>2 pièces</p><p>1 chambre</p><p>47,25 m²</p><p>Les Tilleuls - Gare, Pantin (93500)</p>
      <h2>Prix</h2><p>Prix du bien</p><p>189 000 €</p><p>Frais de notaire estimés (8%)</p><p>15 120 €</p><p>Total du projet</p><p>204 120 €</p>${ECHELLE_NUE('Diagnostic de performance énergétique (DPE)', 'C', '_2wKHz')}${ECHELLE_NUE("Indice d'émission de gaz à effet de serre (GES)", 'A', '_2wKHz')}<p>Situé au 3ème étage d'un immeuble de 6 étages</p>${voisines("Plus d'annonces à proximité")}` }),
    attendu: { 'f-titre': 'Appartement T2/F2 47,25 m²', 'f-ville': 'Pantin', 'f-cp': '93500', 'f-type': 'T2', 'f-surface': '47,25', 'f-prix': '189 000', 'f-notaire': '15 120', 'f-dpe': 'C', 'f-ges': 'A', 'f-etage': '3',
      'f-source': 'SeLoger', 'f-lien': 'https://www.seloger.com/annonce/26ZZ00EXEMPL', 'f-balise': 'Veille' }, interdits: ['204 120', 'Tilleuls', '415 000', 'Meaux'] },
  // SeLoger encore : un titre qui ne dit rien, tout est dans le texte ; honoraires à l'acquéreur.
  'seloger-muet': { url: 'https://www.seloger.com/annonce/achat/ile-de-france/hauts-de-seine-92/clichy-92110/26ZZ01EXEMPL', photos: 'refusees', voie: 'direct',
    html: page({ titre: 'Petites annonces immobilières', corps: `<h1>Appartement à vendre</h1><p>490 000 €</p><p>4 pièces</p><p>1 chambre</p><p>78,25 m²</p>
      <p>Les Moulins, Clichy (92110)</p><p>Prix hors honoraires : 470 000 €</p><p>Honoraires : 20 000 €</p><p>Frais de notaire estimés (8%)</p><p>39 200 €</p><p>Coût total</p><p>529 200 €</p>` }),
    attendu: { 'f-ville': 'Clichy', 'f-cp': '92110', 'f-type': 'T4+', 'f-surface': '78,25', 'f-prix': '490 000', 'f-agence': '20 000', 'f-agence-inclus': 'oui', 'f-notaire': '39 200',
      'cout-total': '529 200 €', 'f-source': 'SeLoger' }, interdits: ['529 200', '470 000', '510 000'] },
  // Leboncoin : le code postal APRÈS la ville et « Frais » à la ligne suivante ; le
  // prix n'est que dans le texte, à côté de celui du garage ; un agent d'une autre ville signe la description ;
  // les voisines s'annoncent par « Ces annonces peuvent vous intéresser ».
  'leboncoin': { url: 'https://www.leboncoin.fr/ad/ventes_immobilieres/1000000001', photos: 'lisibles', voie: 'direct',
    html: page({ titre: 'Appartement 4 pièces 88 m² - Ventes immobilières', corps: `<main><h1>Appartement 4 pièces 88 m²</h1><p>246 400 €</p><p>2 800 € par mètres carrés</p>
      <p>Lagny-sur-Marne 77400</p><p>Frais de notaire estimés</p><p>19 712 €</p><p>Montant total du projet</p><p>266 112 €</p><h2>Charges futures du bien</h2>
      <p>Taxe foncière</p><p>1 650 € par an</p><p>Charges annuelles de copropriété</p><p>2 400 € par an</p><p>Un studio indépendant peut se créer. Prix du garage en sus : 15 000 €. Agent Exemple, Paris (75008)</p>${voisines('Ces annonces peuvent vous intéresser')}</main>` }),
    attendu: { 'f-titre': 'Appartement 4 pièces 88 m²', 'f-ville': 'Lagny-sur-Marne', 'f-cp': '77400', 'f-type': 'T4+', 'f-surface': '88', 'f-prix': '246 400', 'f-notaire': '19 712',
      'f-copro': '2 400', 'f-taxe': '1 650', 'f-source': 'LeBonCoin' }, interdits: ['266 112', '15 000', '415 000', 'Paris', '75008', 'Studio'] },
  /* Leboncoin, d'après les captures de Thomas (23/12, une maison d'agence) : le prix
     du haut est HORS de <main>, donc hors de ce que lit le favori. Il ne reste que le
     bloc « Coût du projet », où « Honoraires inclus » colle au prix, où la note
     « % du prix du bien hors honoraires » colle aux honoraires, où la facture
     d'énergie est rangée sous « Charges futures du bien », puis le simulateur de
     prêt et « Les annonces de ce pro ». La v=113 y lisait 2 530 € de charges et
     aucun prix. */
  'leboncoin-cout-du-projet': { url: 'https://www.leboncoin.fr/ad/ventes_immobilieres/1000000002', photos: 'lisibles', voie: 'direct',
    // La page n'affiche que trois photos : les douze sont dans ses données, avec celles des voisines.
    photosAttendues: Array.from({ length: 12 }, (_, i) => `/photos/${i + 1}.png?rule=large`),
    html: page({ titre: 'Maison 5 pièces 124 m² - Ventes immobilières', corps: LEBONCOIN_MAISON, tete: `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: {
      ad: { list_id: 1000000002, attributes: [{ key: 'energy_rate', value: 'e', key_label: 'Classe énergie', value_label: 'E' }, { key: 'ges', value: 'c', key_label: 'GES', value_label: 'C' }], images: Object.fromEntries(['thumb', 'large'].map(t => ['urls_' + t, Array.from({ length: 12 }, (_, i) => `https://www.leboncoin.fr/photos/${i + 1}.png?rule=${t}`)])) },
      proches: [1, 2].map(n => ({ list_id: 2000000000 + n, attributes: [{ key: 'energy_rate', value: 'g', key_label: 'Classe énergie', value_label: 'G' }], images: { urls_large: [1, 2, 3].map(i => `https://www.leboncoin.fr/photos/voisine-${n}${i}.png?rule=large`) } })) } } })}</script>` }),
    attendu: { 'f-titre': 'Maison 5 pièces 124 m²', 'f-ville': 'Pont-Audemer', 'f-cp': '27500', 'f-type': 'Maison', 'f-surface': '124', 'f-prix': '248 640',
      'f-notaire': '18 944', 'f-agence': '11 840', 'f-agence-inclus': 'oui', 'cout-total': '267 584 €', 'f-copro': '', 'f-taxe': '', 'f-source': 'LeBonCoin',
      'f-lien': 'https://www.leboncoin.fr/ad/ventes_immobilieres/1000000002', 'f-balise': 'Veille',
      // La facture d'énergie va avec le DPE, jamais dans les charges.
      'f-dpe': 'E', 'f-ges': 'C', 'f-dpe-min': '1 760', 'f-dpe-max': '2 530', 'f-dpe-prix': '2021, 2022 et 2023', 'f-dpe-date': '' },
    interdits: ['267 584', 'copropriété', '236 800', '19 891', '243 667', '121 500', '1 521', '205 500', '415 000', 'Honfleur', 'Meaux'] },
  // PAP : l'arrondissement en capitale, le point des milliers, « Prix + Frais de notaire ».
  'pap-arrondissement': { url: 'https://www.pap.fr/annonces/appartement-lyon-6e-69006-r100000001', photos: 'lisibles', voie: 'direct',
    html: page({ titre: 'Vente appartement 3 pièces 58 m² Lyon 6E (69006) - 58 m² - 265.000 €', corps: `<h1>Vente appartement 3 pièces 58 m² Lyon 6E (69006)</h1><p>265.000 €</p>
      <p>À partir de 1.290 €/mois</p><p>Taxe foncière : 1.120 €</p><p>Charges annuelles : 1.480 €</p><p>Prix du bien : 265.000 €</p><p>Prix + Frais de notaire (indicatif) : 286.200 €</p><p>Classe énergie : F - Classe climat : B</p><p>Logement à consommation énergétique excessive</p>` }),
    attendu: { 'f-titre': 'Appartement 3 pièces 58 m² Lyon 6E', 'f-ville': 'Lyon', 'f-cp': '69006', 'f-type': 'T3', 'f-surface': '58', 'f-prix': '265 000', 'f-notaire': '21 200',
      'f-copro': '1 480', 'f-taxe': '1 120', 'f-source': 'PAP', 'f-dpe': 'F', 'f-ges': 'B' }, interdits: ['286 200', '1 290', 'À partir'], bilan: /Classe F : location interdite à partir du 1er janvier 2028/ },
  // Logic-Immo : le quartier, sans séparateur, devant la ville ; l'adresse de la page dit où il finit.
  'logic-immo': { url: 'https://www.logic-immo.com/detail-annonce/vente/ile-de-france/yvelines-78/saint-cyr-l-ecole-78210/26ZZ02EXEMPL', photos: 'refusees', voie: 'direct',
    html: page({ titre: "Achat Appartement 3 pièces 58 m² 171500 € Jean Exemple Saint-Cyr-l'École (78210)", corps: `<h1>Appartement 3 pièces 58 m²</h1><p>171 500 €</p>
      <p>Frais de notaire estimés (8%) 13 720 €</p><p>Mensualité estimée à 930 €/mois</p><p>Charges de copropriété prévisionnelles 2024 : 2 760 euros par an.</p>${ECHELLE_NUE('Classe énergie', '', '')}` }),
    attendu: { 'f-titre': 'Appartement 3 pièces 58 m²', 'f-ville': "Saint-Cyr-l'École", 'f-cp': '78210', 'f-type': 'T3', 'f-surface': '58', 'f-prix': '171 500', 'f-notaire': '13 720',
      'f-copro': '2 760', 'f-source': 'Logic-Immo', 'f-dpe': '' }, interdits: ['Jean Exemple', '930', '185 220'], bilan: /la classe n’a pas pu être lue/ },
  // Rien sur la page ne dit où finit le quartier : le service des communes tranche.
  'quartier-inconnu': { url: 'https://www.seloger.com/annonce/26ZZ03EXEMPL', photos: 'refusees', voie: 'direct', communes: [{ nom: 'Besançon', codesPostaux: ['25000'] }],
    html: page({ titre: 'Appartement à vendre T4/F4 79 m² 172000 € Les Vignes - Nord Besançon (25000)', corps: '<h1>Appartement à vendre</h1><p>172 000 €</p><p>4 pièces</p><p>79 m²</p><p>Chauffage neuf, DPE : C</p><p>Classe énergie : E</p>' }),
    attendu: { 'f-titre': 'Appartement T4/F4 79 m²', 'f-ville': 'Besançon', 'f-cp': '25000', 'f-type': 'T4+', 'f-surface': '79', 'f-prix': '172 000', 'f-source': 'SeLoger', 'f-dpe': '' },
    interdits: ['Vignes', 'Nord', 'à vendre'], sansBilan: true, bilan: /se contredit sur la classe énergie \(C et E\)/ },
  // Jinka, depuis une alerte : l'adresse porte le jeton de l'utilisateur, il ne va pas
  // sur la fiche. « 1 pièce 24 m² » : la pièce n'est pas une annexe.
  'jinka': { url: 'https://www.jinka.fr/alert_result?token=9f8e7d6c5b4a39281706f5e4d3c2b1a0&ad=98765432&utm_source=mail', photos: 'refusees', voie: 'direct',
    html: page({ titre: 'Appartement 1 pièce 24 m² à vendre - Bron (69500) - 94 800 €', corps: '<h1>Appartement 1 pièce 24 m² à vendre</h1><p>94 800 €</p><p>3 950 €/m²</p><p>DPE A VENIR</p>' }),
    attendu: { 'f-titre': 'Appartement 1 pièce 24 m² - Bron', 'f-ville': 'Bron', 'f-cp': '69500', 'f-type': 'T1', 'f-surface': '24', 'f-prix': '94 800', 'f-source': 'Jinka',
      'f-lien': 'https://www.jinka.fr/alert_result?ad=98765432', 'f-dpe': '' }, interdits: ['9f8e7d6c', '3 950', '€/m²', 'à vendre'], bilan: /DPE en cours, d’après l’annonce/ },
  // Le favori cliqué sur une page de RÉSULTATS : aucun bien n'est « le bien ».
  'page-de-resultats': { url: 'https://www.seloger.com/immobilier/achat/immo-lyon-3eme-69/bien-appartement/type-3-pieces/', photos: 'refusees', voie: 'direct',
    html: page({ titre: '412 annonces appartements 3 pièces ou T3 à vendre Lyon 3ème arrondissement 69003 à partir de 121 000€, Seloger.com', corps: `<h1>Appartements 3 pièces à vendre Lyon 3ème</h1><img src="/photos/voisine-7.png" width="400" height="300" alt=""><img src="/photos/voisine-8.png" width="400" height="300" alt="">
      <p>121 000 €</p><p>3 pièces 71 m²</p><p>Lyon 3ème (69003)</p><p>275 000 €</p><p>3 pièces 58 m²</p>` }),
    attendu: { 'f-prix': '', 'f-surface': '', 'f-ville': '', 'f-titre': '', 'f-type': '', 'f-dpe': '' }, interdits: ['121 000', '275 000', '69003'], bilan: /plusieurs annonces/i },
  // Le favori de la v=111, encore dans la barre : une seule ligne collée. Rien d'inventé, et on propose de le réinstaller.
  'favori-ancien': { url: HOTE + CHEMIN, html: VRAIE, photos: 'lisibles', voie: 'colle', ancien: TITRE,
    attendu: { 'f-type': 'Maison', 'f-surface': '118', 'f-prix': '312 000', 'f-balise': 'Veille' }, interdits: INTERDITS, bilan: /favori/i },
};
// Les photos que la fiche doit demander, dans l'ordre : celles du bien, jamais les voisines.
export const photosDe = cas => cas.photosAttendues ?? (cas.html.includes(PHOTOS) && !cas.ancien ? [1, 2, 3].map(i => `/photos/${i}.png`) : []);
