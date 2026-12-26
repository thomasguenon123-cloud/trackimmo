/* LE LOYER DE MARCHÉ (v=129, THO-10) — la Carte des loyers de l'ANIL, proposée quand
   une fiche n'a pas de loyer.

   ⚠️ CE QUE CES GARDES EMPÊCHENT :
     · un prix au m² multiplié par n'importe quelle surface : un T2 de 52 m² sortait 19 % au-dessus de
       ce que la source publie pour 52 m² ;
     · un immeuble compté d'un bloc, alors que ses petits logements se louent plus cher au m² ;
     · un loyer charges comprises rangé dans le loyer hors charges, ou des charges devinées ;
     · une proposition qui remplace une saisie, ou qui se pose toute seule ;
     · un chiffre fragile, une ville plafonnée ou une classe interdite qui ne le diraient pas ;
     · une commune prise pour une autre ; Paris, Lyon et Marseille sans leurs arrondissements ;
     · un service muet qui ferait croire qu'il n'y a pas de loyer.

   Les chiffres de référence sont recopiés des fichiers officiels (empreintes dans loyers/LISEZMOI.md),
   avec toutes leurs décimales utiles : le calcul de l'application se compare à un autre calcul, écrit
   ici d'après la méthode. Validées PAR MUTATION le 26/12/2026. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { charger, injecter, lire } = require('./charger-app');

const RACINE = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(RACINE, 'app.js'), 'utf8');
const json = x => JSON.parse(JSON.stringify(x));
const net = h => String(h).replace(/<span class="sf-lex__x"[\s\S]*?<\/span><\/span>/g, '').replace(/<[^>]+>/g, ' ').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const aides = h => [...String(h).matchAll(/role="tooltip"[^>]*>([\s\S]*?)<\/span><\/span>/g)].map(m => m[1]);

/* Relevé dans les quatre fichiers de l'édition 2025 : loyer, bas et haut par m², annonces dans la
   commune, R² — pour 37, 52, 72 m², puis une maison de 92 m². */
const OFFICIEL = {
  '86066': [[11.871456, 9.240535, 15.251441, 3130, 0.529759], [9.736951, 7.586384, 12.497156, 5690, 0.712231], [8.438449, 6.619489, 10.757239, 2569, 0.579298], [8.225267, 6.63762, 10.192662, 1630, 0.710461]], // Châtellerault
  '86194': [[13.980711, 11.339711, 17.236794, 21578, 0.738339], [12.176527, 9.833985, 15.077084, 29862, 0.86182], [11.03698, 8.75839, 13.908369, 8296, 0.754604], [9.905876, 7.833108, 12.527132, 2928, 0.776944]], // Poitiers
  '75111': [[33.277529, 26.434501, 41.891995, 14088, 0.84838], [31.720824, 25.169625, 39.977183, 17411, 0.916904], [30.416995, 24.392636, 37.929217, 3306, 0.837303], [24.79404, 14.115783, 43.550148, 33, 0.700717]], // Paris 11e
  '69381': [[19.67233, 14.681313, 26.36008, 5174, 0.676343], [17.064378, 12.657025, 23.006435, 7396, 0.836583], [15.512681, 11.86344, 20.284442, 2150, 0.772229], [14.625539, 9.597314, 22.288151, 5, 0.797584]], // Lyon 1er
  '13201': [[17.008216, 13.101517, 22.07984, 6585, 0.610078], [14.670219, 11.154623, 19.293824, 10197, 0.792964], [13.298725, 9.840301, 17.972631, 3638, 0.634971], [14.06881, 10.345992, 19.131216, 50, 0.789509]], // Marseille 1er
  '2A004': [[18.971628, 15.332633, 23.474291, 3879, 0.650872], [15.215186, 11.976855, 19.329106, 7460, 0.795397], [15.484183, 11.563249, 20.734651, 3623, 0.619968], [16.011186, 10.509087, 24.393944, 278, 0.74075]], // Ajaccio
  '97411': [[17.111742, 13.386155, 21.87422, 8878, 0.719269], [15.09272, 11.467006, 19.864836, 14748, 0.836976], [14.143971, 10.330281, 19.365584, 5924, 0.632584], [14.923755, 10.141834, 21.960373, 2880, 0.743667]], // Saint-Denis (Réunion)
  '86006': [[9.899452, 7.869932, 12.452349, 0, 0.521346], [7.865807, 6.188474, 9.997766, 7, 0.707248], [6.034449, 4.643759, 7.841616, 7, 0.651447], [6.878274, 5.343478, 8.853908, 17, 0.68944]], // Antigny
  '26357': [[12.019379, 9.46863, 15.257273, 136, 0.444686], [10.135384, 8.228022, 12.484898, 242, 0.796637], [8.556336, 6.766022, 10.820374, 109, 0.498737], [9.260509, 6.9259, 12.382077, 114, 0.653308]], // Tulette
};
const departement = c => c.slice(0, c.startsWith('97') ? 3 : 2);
const fichier = d => JSON.parse(fs.readFileSync(path.join(RACINE, 'loyers/2025', d + '.json'), 'utf8'));

/* Les communes que service-public nomme (fiche F1314, vérifiée le 24/11/2026), les mêmes que les
   neuf décrets de périmètre, avec leur code Insee. */
const PLAFONNEES = {
  F36219: { Bagnolet: 93006, Bobigny: 93008, Bondy: 93010, 'Le Pré-Saint-Gervais': 93061, 'Les Lilas': 93045, Montreuil: 93048, 'Noisy-le-Sec': 93053, Pantin: 93055, Romainville: 93063 },
  F35761: { Aubervilliers: 93001, 'La Courneuve': 93027, 'Épinay-sur-Seine': 93031, "L'Île-Saint-Denis": 93039, 'Saint-Denis': 93066, 'Saint-Ouen-sur-Seine': 93070, Stains: 93072, Villetaneuse: 93079 },
  F36487: { Bordeaux: 33063 }, F34408: { Lille: 59350 }, F36437: { Montpellier: 34172 },
  F36218: { Villeurbanne: 69266, ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`Lyon ${i + 1}`, 69381 + i])) },
  F34407: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`Paris ${i + 1}`, 75101 + i])),
  F39137: { Bresson: 38057, Claix: 38111, Domène: 38150, Eybens: 38158, 'Le Fontanil-Cornillon': 38170, Gières: 38179, Meylan: 38229, Murianette: 38271, Poisat: 38309, 'La Tronche': 38516, Seyssins: 38486, 'Varces-Allières-et-Risset': 38524, Venon: 38533 },
  'F39137 partie': { Échirolles: 38151, Fontaine: 38169, Grenoble: 38185, 'Le Pont-de-Claix': 38317, 'Saint-Égrève': 38382, "Saint-Martin-d'Hères": 38421, Sassenage: 38474, 'Seyssinet-Pariset': 38485 },
  F38659: { Ahetze: 64009, Anglet: 64024, Arbonne: 64035, Arcangues: 64038, Ascain: 64065, Bassussarry: 64100, Bayonne: 64102, Biarritz: 64122, Bidart: 64125, Biriatou: 64130, Boucau: 64140, Ciboure: 64189, Guéthary: 64249, Hendaye: 64260, Jatxou: 64282, Lahonce: 64304, Larressore: 64317, Mouguerre: 64407, 'Saint-Jean-de-Luz': 64483, "Saint-Pierre-d'Irube": 64496, Urcuit: 64540, Urrugne: 64545, Ustaritz: 64547, Villefranque: 64558 },
};

/* Un petit écran : un innerHTML posé fait naître ses éléments à identifiant, et disparaître ceux
   qu'il remplace, comme dans un navigateur. */
function ecran(ctx, valeurs = {}) {
  const els = {};
  const oter = el => { for (const id of el.enfants) { oter(els[id]); delete els[id]; } el.enfants = []; };
  const creer = (id, attrs = '') => {
    let html = '';
    const lu = n => (attrs.match(new RegExp(`\\b${n}="([^"]*)"`)) || [])[1];
    const el = { id, enfants: [], value: lu('value') || '', hidden: /\shidden(?=[\s>]|$)/.test(attrs), textContent: '', className: '', dataset: {}, style: {}, isConnected: true,
      classList: { contains: c => (' ' + (lu('class') || (id.startsWith('f-') && !id.startsWith('f-marche') ? 'sfn-nombre' : '')) + ' ').includes(` ${c} `), toggle() {}, add() {}, remove() {} },
      attributs: {}, setAttribute(k, v) { this.attributs[k] = v; }, removeAttribute(k) { delete this.attributs[k]; }, closest() { return this; }, focus() { ctx.document.activeElement = this; }, scrollIntoView(o) { ctx.vers = [id, o]; } };
    Object.defineProperty(el, 'innerHTML', { get: () => html, set(v) {
      oter(el); html = String(v); el.poses = (el.poses || 0) + 1;
      for (const m of html.matchAll(/<\w+([^>]*\sid="([^"]+)"[^>]*)>/g)) { els[m[2]] = creer(m[2], m[1]); el.enfants.push(m[2]); }
    } });
    return el;
  };
  for (const id of ['f-titre', 'f-ville', 'f-cp', 'f-type', 'f-surface', 'f-prix', 'f-loyer', 'f-charges-loc', 'f-dpe', 'f-marche', 'sfn-annonce-loyer']) els[id] = creer(id);
  els['f-marche'].hidden = true;
  for (const [id, v] of Object.entries(valeurs)) els[id].value = v;
  ctx.document.getElementById = id => els[id] || null;
  ctx.document.querySelectorAll = () => [];
  return els;
}

const COMMUNES = {
  86100: [['Antran', '86007'], ['Châtellerault', '86066'], ['Senillé-Saint-Sauveur', '86245']], 86000: [['Poitiers', '86194']], 38000: [['Grenoble', '38185']], 26790: [['Tulette', '26357'], ['Rochegude', '26275']],
  86310: [['Antigny', '86006'], ['Saint-Germain', '86223'], ['Saint-Savin', '86246']], 97600: [['Mamoudzou', '97611']], 42000: [['Saint-Étienne', '42218']],
  59260: [['Lezennes', '59346'], ['Lille', '59350']], 54000: [['Nancy', '54395']], 99999: [],
};
/* L'application, un service des communes et les VRAIS fichiers du site. `muet` : ce qui ne répond pas. */
function app({ muet = {}, jour = new Date(2026, 11, 26, 12), communes = COMMUNES } = {}) {
  const ctx = charger({ maintenant: jour });
  ctx.appels = [];
  ctx.fetch = async url => {
    ctx.appels.push(url);
    const cp = (/codePostal=(\d+)/.exec(url) || [])[1];
    if (cp) { if (muet.communes) throw new Error('muet'); return { ok: true, status: 200, json: async () => (communes[cp] || []).map(([nom, code]) => ({ nom, code, codesPostaux: [cp] })) }; }
    if (muet.loyers) throw new Error('muet');
    const f = path.join(RACINE, url);
    return fs.existsSync(f) ? { ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(f, 'utf8')) } : { ok: false, status: 404, json: async () => ({}) };
  };
  Object.assign(ctx, { showNotif() {}, navigate() {} });
  injecter(ctx, { currentUser: { id: 'u1' }, currentPage: 'nouveau', allBiens: [], allSCI: [], allLoyers: [], editingId: null, sciOui: false, bienPhotos: [], bienDocs: [], sfnModifie: false });
  return ctx;
}
// Une fiche saisie, une fois la commune et ses loyers arrivés.
async function fiche(valeurs, options) {
  const ctx = app(options), els = ecran(ctx, valeurs);
  const maj = async () => { ctx.sfnMaj(); await lire(ctx, 'sfnMarche.recherche'); await null; };
  await maj();
  return { ctx, els, maj, bloc: () => net(els['f-marche'].hidden ? '' : [els['f-marche'].innerHTML, ...Object.keys(els).filter(id => id.startsWith('f-marche-')).map(id => els[id].innerHTML || els[id].textContent)].join(' ')),
    html: id => els[id]?.innerHTML || '' };
}
const T2 = { 'f-type': 'T2', 'f-surface': '46', 'f-prix': '199 199', 'f-ville': 'Châtellerault', 'f-cp': '86100' };
const types = (ctx, code) => json(ctx.sfMarcheTypes(fichier(departement(code)).communes[code]));

// ─── Les fichiers ──────────────────────────────────────────────────────────

test('les fichiers portent les 34 900 communes de la source, et ses chiffres', () => {
  const ctx = app(), noms = fs.readdirSync(path.join(RACINE, 'loyers/2025'));
  assert.equal(noms.length, 100, 'un fichier par département, Mayotte n’y est pas');
  const toutes = new Set();
  for (const n of noms) {
    const f = fichier(n.replace('.json', ''));
    assert.deepEqual([f.edition, f.departement], [lire(ctx, 'SF_MARCHE.edition'), n.replace('.json', '')]);
    for (const [code, ligne] of Object.entries(f.communes)) {
      assert.equal(departement(code), f.departement, `${code} est dans le mauvais fichier`);
      if (!ctx.sfMarcheTypes(ligne)) assert.fail(`${code} : ligne illisible`);
      toutes.add(code);
    }
  }
  assert.equal(toutes.size, 34900);
  for (const c of ['75056', '69123', '13055', '97611']) assert.ok(!toutes.has(c), `${c} n’est pas dans la source`);
  for (const [code, lignes] of Object.entries(OFFICIEL)) {
    types(ctx, code).forEach((t, i) => {
      const [loyer, bas, haut, annonces, r2] = lignes[i];
      for (const [vu, vrai] of [[t.loyer, loyer], [t.bas, bas], [t.haut, haut]]) assert.ok(Math.abs(vu - vrai) <= 0.00501, `${code} : ${vu} au lieu de ${vrai}`);
      assert.deepEqual([t.surface, t.annonces, t.r2], [[37, 52, 72, 92][i], annonces, Math.floor(r2 * 100)], code);
    });
  }
});

test('le script de fabrication, l’application et le LISEZMOI parlent de la même édition', () => {
  const script = fs.readFileSync(path.join(RACINE, 'scripts/loyers.mjs'), 'utf8'), lisez = fs.readFileSync(path.join(RACINE, 'loyers/LISEZMOI.md'), 'utf8').replace(/\s+/g, ' '), ctx = app();
  assert.equal(Number(/const EDITION = (\d+)/.exec(script)[1]), lire(ctx, 'SF_MARCHE.edition'));
  assert.deepEqual([...script.matchAll(/surface: (\d+)/g)].map(m => Number(m[1])), json(lire(ctx, 'SF_MARCHE.surfaces')));
  const empreintes = [...script.matchAll(/sha256: '([0-9a-f]{64})'/g)].map(m => m[1]);
  assert.equal(empreintes.length, 4, 'témoin');
  for (const e of empreintes) assert.ok(lisez.includes(e.slice(0, 16)), 'le LISEZMOI donne une autre empreinte');
  assert.ok(lisez.includes(`« ${lire(ctx, 'SF_MARCHE.mention')} »`), 'la mention obligatoire n’est pas la même à l’écran');
  assert.ok(lisez.includes(`édition ${lire(ctx, 'SF_MARCHE.edition')}`));
  // « Peu d'annonces, le chiffre s'appuie sur des communes voisines » : le script le vérifie commune par commune.
  assert.match(script, /annonces < 30 && l\[9\]\.toLowerCase\(\) === 'commune'\) stop/);
});

// ─── Le calcul ─────────────────────────────────────────────────────────────

// Le même calcul, écrit à part : en logarithmes, d'après la méthode de loyers/LISEZMOI.md.
function attendu(code, surface, maison = false) {
  const l = OFFICIEL[code], paris = code.startsWith('75'), ln = Math.log;
  const droite = (x, [x1, y1], [x2, y2]) => y1 + (y2 - y1) * (x - x1) / (x2 - x1);
  return [0, 1, 2].map(k => {
    if (maison) return surface * Math.exp(ln(l[3][k]) - 0.23 * ln(surface / 92));
    const p = [37, 52, 72].map((s, i) => [ln(s), ln(l[i][k])]), x = ln(surface);
    const y = surface <= 37 ? p[0][1] - (paris ? 0.26 : 0.45) * (x - p[0][0]) : surface >= 72 ? p[2][1] - (paris ? 0.06 : 0.33) * (x - p[2][0])
      : surface <= 52 ? droite(x, p[0], p[1]) : droite(x, p[1], p[2]);
    return surface * Math.exp(y);
  });
}
const SURFACES = [10, 18, 25, 36.5, 37, 40, 46, 52, 55, 65, 72, 80, 115, 180, 300];

test('le loyer d’un logement, contre un calcul écrit à part', () => {
  const ctx = app();
  let vus = 0;
  for (const code of Object.keys(OFFICIEL)) for (const maison of [false, true]) for (const s of SURFACES.filter(s => !maison || s >= 20)) {
    const m = json(ctx.sfMarcheM2(types(ctx, code), s, { maison, paris: code.startsWith('75') }));
    attendu(code, s, maison).forEach((vrai, k) => {
      const vu = s * [m.loyer, m.bas, m.haut][k];
      assert.ok(Math.abs(vu - vrai) <= vrai * 0.0012, `${code}, ${maison ? 'maison' : 'appartement'} de ${s} m² : ${vu} au lieu de ${vrai}`);
      vus++;
    });
  }
  assert.ok(vus > 700, 'témoin');
});

test('aux tailles publiées, c’est le chiffre publié ; entre deux, rien ne saute', () => {
  const ctx = app(), t = types(ctx, '86066');
  for (const [i, s] of [[0, 37], [1, 52], [2, 72]]) assert.ok(Math.abs(ctx.sfMarcheM2(t, s).loyer - t[i].loyer) < 1e-9, `${s} m²`);
  assert.ok(Math.abs(ctx.sfMarcheM2(t, 92, { maison: true }).loyer - t[3].loyer) < 1e-9);
  for (const s of [37, 52, 72]) for (const k of ['loyer', 'bas', 'haut']) {
    const avant = ctx.sfMarcheM2(t, s - 0.001)[k], apres = ctx.sfMarcheM2(t, s + 0.001)[k];
    assert.ok(Math.abs(avant - apres) < 0.002, `${k} saute à ${s} m²`);
  }
  // La faute d'origine : 52 m² au prix du T1-T2, 617 € au lieu de 506.
  assert.equal(json(ctx.sfMarcheCalcul(t, [52])).loyer, 510);
  assert.equal(Math.round(52 * t[0].loyer), 617, 'témoin : le simple prix au m² sortait bien au-dessus');
});

test('l’exemple donné à Thomas : un T2 de 46 m² à Châtellerault', () => {
  const ctx = app();
  assert.deepEqual(json(ctx.sfMarcheCalcul(types(ctx, '86066'), [46])), { loyer: 480, bas: 370, haut: 620, annonces: 3130, r2: 52 });
  // Refait à la main : 11,87 € à 37 m², 9,74 € à 52 m² ; à 46 m², 10,46 € le m², soit 481 €.
  assert.ok(Math.abs(ctx.sfMarcheM2(types(ctx, '86066'), 46).loyer - 10.46) < 0.01);
});

test('un immeuble se compte logement par logement', () => {
  const ctx = app(), t = types(ctx, '86066'), loyer = s => json(ctx.sfMarcheCalcul(t, s)).loyer;
  assert.equal(loyer([45, 65, 25]), Math.round([45, 65, 25].reduce((x, s) => x + attendu('86066', s)[0], 0) / 10) * 10);
  assert.equal(loyer([25, 65, 45]), loyer([45, 65, 25]), 'l’ordre n’y change rien');
  // 200 m² ne valent pas la même chose en huit studios qu'en deux grands logements.
  assert.ok(loyer(Array(8).fill(25)) > loyer([50, 50, 50, 50]) && loyer([50, 50, 50, 50]) > loyer([100, 100]));
  assert.ok(loyer(Array(8).fill(25)) / loyer([100, 100]) > 1.8, 'l’écart est du simple au double');
  // Le plus fragile des logements décide de la prudence.
  assert.equal(json(ctx.sfMarcheCalcul(types(ctx, '86006'), [30, 60])).annonces, 0);
});

test('hors de ce que la source couvre, rien', () => {
  const ctx = app(), t = types(ctx, '86066'), bon = (s, o) => !!ctx.sfMarcheM2(t, s, o);
  assert.deepEqual([9.9, 10, 300, 300.1].map(s => bon(s)), [false, true, true, false]);
  assert.deepEqual([19.9, 20, 300, 300.1].map(s => bon(s, { maison: true })), [false, true, true, false]);
  for (const s of [0, -5, NaN, null, undefined]) assert.equal(bon(s), false, String(s));
  assert.equal(ctx.sfMarcheCalcul(t, []), null);
  assert.equal(ctx.sfMarcheCalcul(t, [45, 9]), null, 'un seul logement hors limites : pas de total amputé');
  for (const l of [null, 'x', [], [1, 2, 3], Array(20).fill('9'), Array(20).fill(1000), [...Array(19).fill(1000), 0.5]]) assert.equal(ctx.sfMarcheTypes(l), null, JSON.stringify(l));
});

test('les pentes au-delà des chiffres publiés : le loyer au m² baisse, moins vite à Paris', () => {
  const ctx = app(), t = types(ctx, '86066'), m2 = (s, o) => ctx.sfMarcheM2(t, s, o).loyer;
  assert.ok(m2(20) > m2(30) && m2(30) > m2(37) && m2(72) > m2(100) && m2(100) > m2(150));
  assert.ok(m2(60, { maison: true }) > m2(92, { maison: true }) && m2(92, { maison: true }) > m2(140, { maison: true }));
  assert.ok(m2(20, { paris: true }) < m2(20) && m2(150, { paris: true }) > m2(150));
  assert.equal(m2(46, { paris: true }), m2(46), 'entre deux chiffres publiés, Paris n’a pas de règle à part');
  // Un grand logement ne coûte jamais moins cher au total qu'un plus petit, hors des chiffres publiés.
  for (const [a, b] of [[10, 20], [20, 37], [72, 110], [110, 300]]) assert.ok(b * m2(b) > a * m2(a), `${a} et ${b} m²`);
});

// ─── La commune ────────────────────────────────────────────────────────────

test('la commune : arrondissements, accents, abréviations, codes postaux partagés', async () => {
  const ctx = app(), lieu = async (cp, v) => json(await ctx.sfCommuneFiche(cp, v));
  assert.deepEqual(await lieu('75011', 'Paris'), { code: '75111', nom: 'Paris 11e' });
  assert.deepEqual(await lieu('75001', ''), { code: '75101', nom: 'Paris 1er' });
  assert.deepEqual(await lieu('75116', 'Paris'), { code: '75116', nom: 'Paris 16e' });
  assert.deepEqual(await lieu('69001', 'Lyon'), { code: '69381', nom: 'Lyon 1er' });
  assert.deepEqual(await lieu('69009', 'Lyon'), { code: '69389', nom: 'Lyon 9e' });
  assert.deepEqual(await lieu('13016', 'Marseille'), { code: '13216', nom: 'Marseille 16e' });
  assert.equal(ctx.appels.length, 0, 'un arrondissement se lit sans demander à personne');
  for (const [cp, v] of [['75000', 'Paris'], ['69000', 'Lyon'], ['13000', 'Marseille']]) assert.deepEqual(await lieu(cp, v), { arrondissement: v });
  assert.equal((await lieu('86100', 'Chätellerault')).code, '86066', 'un accent de travers, vu dans la vraie base, ne gêne pas');
  assert.equal((await lieu('54000', 'Nancy centre')).code, '54395', 'une seule commune pour ce code postal : c’est elle');
  assert.equal((await lieu('26790', 'TULETTE')).code, '26357');
  assert.equal((await lieu('86310', 'St Savin')).code, '86246');
  assert.deepEqual(await lieu('59260', 'Hellemmes'), { choix: ['Lezennes', 'Lille'] });
  assert.deepEqual(await lieu('99999', ''), { inconnu: true });
  assert.equal(await app({ muet: { communes: true } }).sfCommuneFiche('86100', ''), null);
});

test('le fichier d’un département se lit une fois ; un échec se redemande', async () => {
  const ctx = app();
  await Promise.all([ctx.sfMarcheDepartement('86066'), ctx.sfMarcheDepartement('86194')]);
  assert.deepEqual(json(ctx.appels), ['loyers/2025/86.json']);
  await ctx.sfMarcheDepartement('2A004'); await ctx.sfMarcheDepartement('97411');
  assert.deepEqual(json(ctx.appels.slice(1)), ['loyers/2025/2A.json', 'loyers/2025/974.json']);
  assert.deepEqual(json(await ctx.sfMarcheDepartement('97611')), { communes: {} }, 'Mayotte n’est pas couverte : ce n’est pas une panne');
  const vrai = ctx.fetch;
  for (const panne of [async () => { throw new Error('réseau'); }, async () => ({ ok: false, status: 500 }), async () => ({ ok: true, json: async () => ({ edition: 2019, communes: {} }) }), async () => ({ ok: true, json: async () => { throw new Error('abîmé'); } })]) {
    ctx.fetch = panne;
    assert.equal(await ctx.sfMarcheDepartement('79191'), null);
  }
  ctx.fetch = vrai;
  assert.ok((await ctx.sfMarcheDepartement('79191')).communes['79191'], 'après une panne, la question se repose');
});

test('deux lecteurs du même code postal ne font qu’un appel, et une réponse douteuse ne passe pas', async () => {
  const ctx = app({ communes: { 86100: [['Châtellerault', '86066'], ['Piège', '<b>'], ['Autre', null]] } });
  await Promise.all([ctx.sfCommuneFiche('86100', ''), ctx.sfCommuneFiche('86100', ''), ctx.sfGeoCommunes({ codePostal: '86100' })]);
  assert.equal(ctx.appels.length, 1);
  assert.equal((await ctx.sfCommuneFiche('86100', '')).code, '86066', 'un code illisible n’est pas une commune : il n’en reste qu’une');
});

// ─── Le formulaire ─────────────────────────────────────────────────────────

test('sans loyer, la fiche en propose un ; elle ne le pose jamais seule', async () => {
  const f = await fiche(T2);
  assert.equal(f.els['f-marche'].hidden, false, 'témoin : la proposition s’affiche');
  assert.match(f.bloc(), /Environ 480 € par mois, charges comprises, pour un logement loué vide Fourchette : de 370 € à 620 €/);
  assert.equal(f.els['f-marche-lieu'].textContent, ' · Châtellerault', 'la commune comptée se lit');
  assert.match(f.bloc(), /Estimations ANIL, à partir des données du Groupe SeLoger et de leboncoin , 3e trimestre 2025 ; adaptées à la surface par Stonefolio\./);
  assert.deepEqual([f.els['f-loyer'].value, f.els['f-charges-loc'].value], ['', ''], 'rien ne s’écrit sans un geste');
  assert.equal(net(f.html('sfn-annonce-loyer')), 'Loyer de marché proposé : environ 480 € par mois Voir');
  const a = aides(f.html('f-marche')).join(' ');
  for (const mot of ['95 logements comparables sur 100', 'meublées ne sont pas couvertes', 'classe énergie', 'loyer de son bail', 'Écrivez 0']) assert.ok(a.includes(mot), `le « ? » ne dit plus : ${mot}`);
  // Une saisie, même illisible, ne reçoit aucune proposition et ne bouge pas.
  for (const v of ['650', '12 a']) {
    f.els['f-loyer'].value = v; await f.maj();
    assert.equal(f.els['f-marche'].hidden, true, v);
    assert.equal(f.els['f-loyer'].value, v);
    assert.equal(f.html('sfn-annonce-loyer'), '');
  }
  f.els['f-loyer'].value = ''; await f.maj();
  assert.match(f.bloc(), /Environ 480 €/, 'le champ vidé, la proposition revient');
});

test('un studio à Paris, une maison : chacun suit sa propre règle', async () => {
  const euros = n => `Environ ${String(Math.round(n / 10) * 10).replace(/(\d)(\d{3})$/, '$1 $2')} € par mois`;
  const paris = await fiche({ ...T2, 'f-type': 'Studio', 'f-surface': '18', 'f-cp': '75011', 'f-ville': 'Paris' });
  assert.ok(paris.bloc().includes(euros(attendu('75111', 18)[0])), paris.bloc());
  assert.equal(paris.els['f-marche-lieu'].textContent, ' · Paris 11e');
  const maison = await fiche({ ...T2, 'f-type': 'Maison', 'f-surface': '120' });
  assert.ok(maison.bloc().includes(euros(attendu('86066', 120, true)[0])), maison.bloc());
});

test('ce que la carte ne loge pas ne reçoit rien, et ce qui manque se dit', async () => {
  for (const type of ['', 'Parking', 'Autre']) assert.equal((await fiche({ ...T2, 'f-type': type })).els['f-marche'].hidden, true, type || 'sans type');
  const dit = async v => (await fiche(v)).bloc();
  assert.equal(await dit({ 'f-type': 'T2' }), 'Pour vous proposer un loyer de marché, il manque la surface et le code postal.');
  assert.equal(await dit({ ...T2, 'f-surface': '' }), 'Pour vous proposer un loyer de marché, il manque la surface.');
  assert.equal(await dit({ ...T2, 'f-cp': '8610' }), 'Pour vous proposer un loyer de marché, il manque le code postal.');
  assert.equal(await dit({ ...T2, 'f-cp': '26790', 'f-ville': '' }), 'Pour vous proposer un loyer de marché, il manque la ville.');
  assert.match(await dit({ ...T2, 'f-cp': '75000', 'f-ville': 'Paris' }), /écrivez le code postal de l’arrondissement : à Paris, le loyer en dépend\.$/);
  assert.equal(await dit({ ...T2, 'f-cp': '97600', 'f-ville': 'Mamoudzou' }), 'Loyer de marché non disponible pour Mamoudzou.');
  assert.equal(await dit({ ...T2, 'f-cp': '98999', 'f-ville': 'Nulle part' }), 'Loyer de marché non disponible : vérifiez le code postal.');
  assert.match(await dit({ ...T2, 'f-surface': '8' }), /La Carte des loyers couvre des appartements de 10 à 300 m² : vérifiez la surface\./);
  assert.match(await dit({ ...T2, 'f-type': 'Maison', 'f-surface': '12' }), /couvre des maisons de 20 à 300 m²/);
});

test('un service muet se dit, et se redemande', async () => {
  for (const muet of [{ communes: true }, { loyers: true }]) {
    const f = await fiche(T2, { muet });
    assert.equal(f.bloc(), 'Loyer de marché non disponible pour le moment. Réessayer');
    delete muet.communes; delete muet.loyers;
    f.ctx.sfnMarcheReessayer(); await lire(f.ctx, 'sfnMarche.recherche');
    assert.match(f.bloc(), /Environ 480 €/);
  }
});

test('plusieurs communes pour un code postal : on demande, on ne choisit pas', async () => {
  const f = await fiche({ ...T2, 'f-cp': '26790', 'f-ville': 'Nulle part' });
  assert.equal(f.bloc(), 'Plusieurs communes ont ce code postal. Laquelle ? Tulette Rochegude');
  await f.ctx.sfnMarcheChoisir({ dataset: { v: 'Tulette' } });
  await f.maj();
  assert.equal(f.els['f-ville'].value, 'Tulette');
  assert.equal(f.els['f-marche-lieu'].textContent, ' · Tulette');
  // Un code postal rural couvre parfois plus de quarante communes : aucune ne se tait.
  const rural = await fiche({ ...T2, 'f-cp': '26790', 'f-ville': 'x' }, { communes: { 26790: Array.from({ length: 46 }, (_, i) => [`Commune ${i}`, String(26001 + i)]) } });
  assert.equal((rural.html('f-marche').match(/<button/g) || []).length, 46);
  // Un nom venu du réseau reste du texte.
  const piege = await fiche({ ...T2, 'f-cp': '26790', 'f-ville': 'x' }, { communes: { 26790: [['"><img src=x onerror=alert(1)>', '26357'], ['B', '26275']] } });
  assert.match(piege.html('f-marche'), /&lt;img src=x/, 'témoin : le nom est bien affiché');
  assert.doesNotMatch(piege.html('f-marche'), /<img/);
});

test('une réponse arrivée trop tard n’écrit rien', async () => {
  const ctx = app(), els = ecran(ctx, T2), vraie = ctx.fetch; let lacher;
  ctx.fetch = url => /86100/.test(url) ? new Promise(r => { lacher = () => r(vraie(url)); }) : vraie(url);
  ctx.sfnMaj();
  const ancienne = lire(ctx, 'sfnMarche.recherche');
  els['f-cp'].value = '86000'; els['f-ville'].value = 'Poitiers';
  ctx.sfnMaj(); await lire(ctx, 'sfnMarche.recherche');
  assert.equal(els['f-marche-lieu'].textContent, ' · Poitiers', 'témoin');
  lacher(); await ancienne;
  assert.equal(els['f-marche-lieu'].textContent, ' · Poitiers', 'Châtellerault a remplacé Poitiers');
  // La fiche quittée, plus rien ne se dessine.
  els['f-cp'].value = '38000'; els['f-ville'].value = 'Grenoble'; ctx.sfnMaj();
  const poses = els['f-marche'].poses; injecter(ctx, { currentPage: 'accueil' });
  await lire(ctx, 'sfnMarche.recherche');
  assert.equal(els['f-marche'].poses, poses);
});

test('« Utiliser ce loyer » demande les charges, puis remplit les deux cases', async () => {
  const f = await fiche(T2), net_ = () => net(f.html('f-marche-net')), erreur = () => f.els['f-marche-charges-err'];
  const cases = () => [f.els['f-loyer'].value, f.els['f-charges-loc'].value];
  assert.equal(net_(), 'Indiquez-les : la fiche garde le loyer hors charges.');
  for (const [saisie, dit] of [['', /^Indiquez les charges payées avec le loyer, ou 0 s’il n’y en a pas\.$/], ['12 a', /« 12 a » n'est pas un nombre/], ['480', /dépassent le loyer/], ['900', /dépassent le loyer/]]) {
    f.els['f-marche-charges'].value = saisie; await f.maj();
    f.ctx.sfnMarcheUtiliser();
    assert.match(erreur().textContent, dit, saisie || 'vide');
    assert.equal(erreur().hidden, false);
    assert.deepEqual(cases(), ['', ''], `« ${saisie} » a rempli la fiche`);
    assert.equal(f.ctx.document.activeElement?.id, 'f-marche-charges', 'l’erreur mène à son champ');
  }
  f.els['f-marche-charges'].value = '60'; await f.maj();
  assert.equal(net_(), 'Soit 420 € hors charges');
  f.ctx.sfnMarcheUtiliser();
  assert.deepEqual(cases(), ['420', '60']);
  assert.equal(f.bloc(), 'Loyer de marché repris : 480 € charges comprises pour 46 m², moins 60 € de charges.');
  assert.equal(f.ctx.document.activeElement?.id, 'f-marche-repris');
  assert.equal(lire(f.ctx, 'sfnModifie'), true, 'quitter la fiche doit demander confirmation');
  const d = f.ctx.getFormData();
  assert.deepEqual([d.loyer_en_etat, d.charges_locataire_etat], [420, 60], 'ce qui partira en base');
  assert.equal(d.loyer_en_etat + d.charges_locataire_etat, 480, 'le total reste le loyer de marché');
  assert.equal(lire(f.ctx, 'sfRendement')(d).toFixed(2), '2.53', 'le rendement se compte hors charges');
  // Retouché, le loyer n'est plus celui du marché.
  f.els['f-loyer'].value = '450'; await f.maj();
  assert.equal(f.els['f-marche'].hidden, true);
});

test('sans charges : le loyer entier, et la fiche le dit', async () => {
  const f = await fiche(T2);
  f.els['f-marche-charges'].value = '0'; await f.maj();
  assert.equal(net(f.html('f-marche-net')), 'Soit 480 € hors charges');
  f.ctx.sfnMarcheUtiliser();
  assert.deepEqual([f.els['f-loyer'].value, f.els['f-charges-loc'].value], ['480', '']);
  assert.match(f.bloc(), /480 € charges comprises pour 46 m², sans charges\.$/);
});

test('les charges déjà dites dans la fiche se reprennent, sans effacer celles qu’on écrit ici', async () => {
  const f = await fiche({ ...T2, 'f-charges-loc': '55' });
  assert.equal(f.els['f-marche-charges'].value, '55');
  f.els['f-marche-charges'].value = '70'; await f.maj(); await f.maj();
  assert.equal(f.els['f-marche-charges'].value, '70');
  f.els['f-marche-charges'].value = ''; await f.maj();
  assert.equal(f.els['f-marche-charges'].value, '', 'un champ vidé reste vide');
});

test('un immeuble : la surface de chaque logement, puis leur total', async () => {
  const f = await fiche({ ...T2, 'f-type': 'Immeuble', 'f-surface': '200' });
  assert.match(f.bloc(), /Surface de chaque logement/);
  assert.doesNotMatch(f.bloc(), /Environ/, 'la surface totale ne suffit pas');
  assert.equal(f.els['f-marche-acte'].hidden, true);
  assert.equal(net(f.html('sfn-annonce-loyer')), 'Loyer de marché : il faut la surface de chaque logement Voir');
  assert.match(f.html('f-marche'), />Charges payées par les locataires</);
  f.els['f-marche-lot-0'].value = '45'; f.els['f-marche-lot-1'].value = '65'; await f.maj();
  f.ctx.sfnMarcheAjouterLot();
  assert.deepEqual([0, 1, 2].map(i => f.els['f-marche-lot-' + i].value), ['45', '65', ''], 'ajouter un logement n’efface pas les autres');
  assert.equal(f.ctx.document.activeElement.id, 'f-marche-lot-2');
  f.els['f-marche-lot-2'].value = '25'; await f.maj();
  const total = Math.round([45, 65, 25].reduce((x, s) => x + attendu('86066', s)[0], 0) / 10) * 10;
  assert.match(f.bloc(), new RegExp(`Environ ${String(total).replace(/(\d)(\d{3})$/, '$1 $2')} € par mois, charges comprises, pour 3 logements loués vides \\(135 m² en tout\\)`));
  f.els['f-marche-charges'].value = '90'; f.ctx.sfnMarcheUtiliser();
  assert.equal(f.ctx.getFormData().loyer_en_etat, total - 90);
  assert.match(f.bloc(), /pour 3 logements, moins 90 € de charges\.$/);
  const g = await fiche({ ...T2, 'f-type': 'Immeuble' });
  g.els['f-marche-lot-0'].value = '45'; g.els['f-marche-lot-1'].value = '6 x'; await g.maj();
  assert.match(g.bloc(), /« 6 x » n’est pas une surface\./);
  assert.doesNotMatch(g.bloc(), /Environ/, 'un total amputé ne se montre pas');
});

test('⚠️ une saisie ne remplace que ce qui change : ni le champ qu’on remplit, ni le bouton qu’on touche', async () => {
  const f = await fiche({ ...T2, 'f-type': 'Immeuble' });
  f.els['f-marche-lot-0'].value = '45'; await f.maj();
  const avant = ['f-marche-lot-0', 'f-marche-charges', 'f-marche-acte', 'f-marche-res'].map(id => f.els[id]), poses = f.els['f-marche-notes'].poses;
  f.els['f-marche-charges'].value = '30'; await f.maj(); await f.maj();
  ['f-marche-lot-0', 'f-marche-charges', 'f-marche-acte', 'f-marche-res'].forEach((id, i) => assert.equal(f.els[id], avant[i], `${id} a été remplacé`));
  assert.equal(f.els['f-marche-notes'].poses, poses, 'un lien inchangé ne se redessine pas sous le doigt');
  const q = await fiche({ ...T2, 'f-cp': '26790', 'f-ville': 'x' }), n = q.els['f-marche'].poses;
  await q.maj(); await q.maj();
  assert.equal(q.els['f-marche'].poses, n, 'les choix de commune se redessinent à chaque frappe : le clic se perdrait');
});

// ─── La prudence et la loi ─────────────────────────────────────────────────

test('un chiffre fragile le dit, un chiffre solide ne s’en excuse pas', async () => {
  const ctx = app(), p = (annonces, r2) => ctx.sfMarchePrudence({ annonces, r2 });
  assert.match(p(0, 80), /^À prendre avec prudence : aucune annonce comparable dans cette commune, le chiffre s’appuie sur des communes voisines\.$/);
  assert.match(p(29, 80), /moins de 30 annonces comparables dans cette commune, le chiffre s’appuie sur des communes voisines\.$/);
  assert.match(p(30, 49), /l’estimation de l’ANIL est peu précise dans ce secteur\.$/);
  assert.equal(p(30, 50), '');
  assert.match((await fiche({ ...T2, 'f-cp': '86310', 'f-ville': 'Antigny' })).bloc(), /aucune annonce comparable/);
  assert.match((await fiche({ ...T2, 'f-cp': '26790', 'f-ville': 'Tulette', 'f-surface': '30' })).bloc(), /peu précise/);
  assert.doesNotMatch((await fiche(T2)).bloc(), /prudence/);
});

test('les villes plafonnées : toutes celles de la loi, et elles seules', async () => {
  const ctx = app(), vus = new Set(), sfPlafond = lire(ctx, 'sfPlafond');
  for (const [cle, communes] of Object.entries(PLAFONNEES)) for (const [nom, code] of Object.entries(communes)) {
    const [fiche_, partie] = cle.split(' '), t = json(sfPlafond(String(code)));
    assert.equal(t?.fiche, fiche_, nom);
    assert.equal(!!t.partie, !!partie, nom);
    assert.ok(fichier(departement(String(code))).communes[code], `${nom} (${code}) n’est pas dans la carte : code faux ?`);
    vus.add(String(code));
  }
  const listees = json(lire(ctx, 'SF_PLAFOND.territoires')).flatMap(t => t.communes);
  assert.equal(new Set(listees).size, listees.length, 'une commune est écrite deux fois');
  assert.deepEqual([...listees].sort(), [...vus].sort());
  assert.equal(sfPlafond('86066'), null);
  assert.equal(ctx.sfPlafondHtml('86066'), '');
});

test('une ville plafonnée le dit, avec sa source, et sans l’affirmer après le terme', async () => {
  const g = await fiche({ ...T2, 'f-cp': '38000', 'f-ville': 'Grenoble' });
  assert.match(g.bloc(), /Loyers plafonnés dans une partie de cette commune\. Le préfet fixe chaque année un plafond au loyer hors charges : il peut être plus bas que ce loyer de marché\. Vérifier le plafond Source : loi du 23 novembre 2018, article 140 , vérifiée le 26 décembre 2026\./);
  assert.match(g.html('f-marche-notes'), /href="https:\/\/www\.service-public\.gouv\.fr\/particuliers\/vosdroits\/F39137"/);
  const lyon = { ...T2, 'f-cp': '69001', 'f-ville': 'Lyon' };
  assert.match((await fiche(lyon)).bloc(), /Loyers plafonnés dans cette commune\./);
  assert.match((await fiche(lyon, { jour: new Date(2028, 10, 24, 12) })).bloc(), /Loyers plafonnés dans cette commune\./, 'le dernier jour compte encore');
  const apres = (await fiche(lyon, { jour: new Date(2028, 10, 25, 12) })).bloc();
  assert.match(apres, /étaient plafonnés jusqu’au 24 novembre 2028\. Vérifiez si la règle a été prolongée\./);
  assert.doesNotMatch(apres, /Le préfet fixe/);
  assert.doesNotMatch((await fiche(T2)).bloc(), /plafonn/, 'Châtellerault n’est pas plafonnée');
});

test('un logement qu’on ne peut plus louer ne reçoit pas un loyer sans le dire', async () => {
  const dit = async (dpe, cp = '86100', ville = 'Châtellerault') => {
    const ctx = app(), els = ecran(ctx, { ...T2, 'f-cp': cp, 'f-ville': ville, 'f-dpe': dpe });
    ctx.sfBiensV120 = () => true;
    ctx.sfnMaj(); await lire(ctx, 'sfnMarche.recherche');
    return net(els['f-marche-notes'].innerHTML);
  };
  assert.match(await dit('G'), /^Classe G : location interdite depuis le 1er janvier 2025\./);
  for (const c of ['F', 'E', 'A', '']) assert.doesNotMatch(await dit(c), /interdite/, c);
});

// ─── D'où l'on vient ───────────────────────────────────────────────────────

test('la fiche d’un bien sans loyer mène à la proposition ; avec un loyer, rien', () => {
  const debut = SRC.indexOf("${lignePlate('Charges refacturées au locataire','charges_locataire_etat')}");
  assert.match(SRC.slice(debut, debut + 420), /!loyerHC && sfMarcheGenre\(b\.type_bien\) \? [\s\S]*?sfAllerLoyerMarche\(\$\{escJs\(b\.id\)\}\)">Proposer un loyer de marché/);
  const ctx = app(); let ouvert = null;
  ctx.editBien = id => { ouvert = id; };
  ctx.sfAllerLoyerMarche('b1');
  assert.deepEqual([ouvert, lire(ctx, 'sfnVersLoyer')], ['b1', true]);
  const els = ecran(ctx); ctx.sfnVoirLoyer('instant');
  assert.deepEqual(json(ctx.vers), ['f-loyer', { block: 'start', behavior: 'instant' }]);
  assert.ok(els['f-loyer']);
  assert.match(SRC, /if \(sfnVersLoyer\) sfnVoirLoyer\('instant'\);\s*sfnVersLoyer = false;/, 'l’arrivée se consomme');
});

test('un nouveau formulaire repart de zéro', () => {
  const debut = SRC.search(/^async function renderNouveau\(/m);
  assert.match(SRC.slice(debut, debut + 400), /sfnMarche = sfnMarcheNeuf\(\);/, 'les logements d’un immeuble passeraient d’une fiche à l’autre');
});

test('une résidence gérée prévient sans cacher la proposition, et jusqu’après l’avoir acceptée (THO-196)', async () => {
  const f = await fiche({ ...T2, 'f-titre': 'T2 résidence services seniors' });
  assert.match(net(f.html('f-marche-notes')), /^Résidence services : ce loyer de marché ne s’y applique sans doute pas\. En général/);
  assert.match(f.bloc(), /Environ 480 € par mois/, 'la proposition reste');
  f.els['f-marche-charges'].value = '60'; await f.maj();
  f.ctx.sfnMarcheUtiliser();
  assert.match(f.bloc(), /^Loyer de marché repris : .* Résidence services : ce loyer de marché ne s’y applique sans doute pas\./);
  // TÉMOIN : la même fiche, dans une résidence ordinaire.
  assert.doesNotMatch((await fiche({ ...T2, 'f-titre': 'T2 résidence calme, proche d’un EHPAD' })).bloc(), /ne s’y applique/);
});

test('ce que l’annonce lue dit de la résidence reste sur la fiche, même si son titre n’en dit rien', async () => {
  for (const [annonce, attendu] of [['Studio 46 m²\nVendu en résidence étudiante, 72 000 €', /Résidence étudiante : ce loyer/], ['Studio 46 m²\nProche d’une résidence étudiante, 72 000 €', null]]) {
    const f = await fiche({ ...T2, 'f-titre': 'Studio 46 m²' });
    const notes = f.els['f-notes'] = { id: 'f-notes', value: '', dataset: {}, style: {}, setAttribute() {}, removeAttribute() {} };
    f.els['sfn-annonce-texte'] = { value: annonce };
    f.ctx.sfnRemplirDepuisAnnonce(); await f.maj();
    assert.equal(notes.value, attendu ? 'En résidence étudiante, d’après l’annonce.' : '');
    // Des notes déjà écrites se gardent, et la fiche prévient quand même.
    notes.value = 'Rappeler lundi'; f.ctx.sfnRemplirDepuisAnnonce(); await f.maj();
    assert.equal(notes.value, 'Rappeler lundi');
    assert.match(f.bloc(), /Environ 480 €/, 'témoin');
    if (attendu) assert.match(f.bloc(), attendu); else assert.doesNotMatch(f.bloc(), /ne s’y applique/);
  }
});

test('la fiche rouverte relit dans ses Notes ce que l’annonce disait (THO-196)', async () => {
  const f = await fiche({ ...T2, 'f-titre': 'Studio 46 m²' });
  assert.doesNotMatch(f.bloc(), /ne s’y applique/, 'témoin');
  f.els['f-notes'] = { id: 'f-notes', value: lire(f.ctx, 'sfResidenceNote')('EHPAD') };
  await f.maj();
  assert.match(f.bloc(), /EHPAD : ce loyer de marché ne s’y applique sans doute pas/);
});
