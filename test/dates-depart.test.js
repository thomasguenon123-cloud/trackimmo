/* LES QUATRE DATES D'UN DÉPART (THO-175, v=119) : réception du congé, fin du
   préavis, remise des clés, restitution du dépôt.

   ⚠️ CE QUE CES GARDES EMPÊCHENT DE REVENIR (constats du 24/12/2026, v=118) :
     · LA DATE NE POUVAIT PAS SE TAPER AU CLAVIER : un champ de date annonce
       l'an 2, l'an 20 et l'an 202 avant 2026 ; chaque annonce redessinait la
       fenêtre et le champ perdait la main ;
     · une date effacée laissait la précédente partir en base ;
     · après avoir tapé une retenue, le premier clic sur « Enregistrer la
       restitution » se perdait : le bouton était remplacé sous le doigt.
   Le geste entier, dans un vrai navigateur : banc/dates-locataire.mjs — lui seul
   voit que le champ n'est pas remplacé. Validé par mutation le 24/12/2026. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { charger, injecter, lire } = require('./charger-app');

const LOC = { id: 'l1', nom: 'Martin', prenom: 'Camille', bien_id: 'b1', type_bail: 'Vide', depot_garantie: 830, date_entree: '2025-06-11' };
const CAS = [
  { fn: 'sfCongeSetDate', id: 'cg-recu', etat: 'sfConge', cle: 'dateConge', brouillon: { vue: 'conge', mois: 3, dateConge: '2026-12-01', dateSortie: '2027-03-01', lignes: [] } },
  { fn: 'sfCongeSetSortie', id: 'cg-sortie', etat: 'sfConge', cle: 'dateSortie', brouillon: { vue: 'conge', mois: 3, dateConge: '2026-12-01', dateSortie: '2027-03-01', lignes: [] } },
  { fn: 'sfSortieSetCles', id: 'so-cles', etat: 'sfSortie', cle: 'dateCles', brouillon: { vue: 'sortie', dateCles: '2026-12-01', conforme: true } },
  { fn: 'sfDepotSetDate', id: 'dp-date', etat: 'sfDepot', cle: 'date', brouillon: { vue: 'depot', date: '2026-12-01', retenue: 0, echeance: null } },
];

function fenetre(cas, brouillon = {}) {
  const ctx = charger({ maintenant: new Date(2026, 11, 24, 12) });
  injecter(ctx, { currentUser: { id: 'u1' }, allBiens: [{ id: 'b1', titre: 'T2 Lyon' }], allLocataires: [{ ...LOC }],
    [cas.etat]: { locId: 'l1', enCours: false, ...cas.brouillon, ...brouillon } });
  const dessins = [], erreurs = [], notifs = [], noeuds = {};
  ctx.document.getElementById = id => (noeuds[id] ??= { ...ctx.document.createElement('div'), id, classList: { add(){}, remove(){}, toggle(){} } });
  ctx.sfRedessinerAutour = (_, html, garde) => dessins.push({ html, garde });
  ctx.sfnErreur = (id, message) => erreurs.push({ id, message });
  ctx.showNotif = m => notifs.push(m);
  const champ = { id: cas.id, value: '', validity: { badInput: false } };
  const annoncer = (value, { quitte = false, incomplete = false } = {}) => {
    champ.value = value; champ.validity.badInput = incomplete;
    quitte ? ctx[cas.fn](champ, true) : ctx[cas.fn](champ);
  };
  return { ctx, champ, annoncer, dessins, erreurs, notifs, noeuds, date: () => lire(ctx, cas.etat)[cas.cle] };
}

for (const cas of CAS) {
  test(`${cas.id} : tapée au clavier, seule la date complète est retenue, sans toucher au champ`, () => {
    const f = fenetre(cas);
    for (const v of ['0002-05-05', '0020-05-05', '0202-05-05']) {
      f.annoncer(v);
      assert.equal(f.date(), null, `${v} n'est pas une date`);
    }
    assert.ok(f.erreurs.every(e => !e.message), 'aucune erreur pendant la frappe');
    f.annoncer('2026-05-05');
    assert.equal(f.date(), '2026-05-05');
    assert.ok(f.dessins.length >= 2, 'témoin : la fenêtre suit');
    assert.ok(f.dessins.every(d => d.garde === f.champ), 'la fenêtre se redessine autour du champ, sans le remplacer');
    assert.ok(f.dessins.at(-1).html.includes(`id="${cas.id}" value="2026-05-05"`), 'témoin : la vraie fenêtre est dessinée');
    const n = f.dessins.length;
    f.annoncer('2026-05-05', { quitte: true });
    assert.equal(f.dessins.length, n, 'quitter le champ ne redessine rien : le clic en cours se perdrait');
  });

  test(`${cas.id} : une date incomplète ou invraisemblable se dit en quittant, et n'en garde aucune`, () => {
    const f = fenetre(cas);
    f.annoncer('', { incomplete: true });
    assert.equal(f.date(), null, 'la date précédente ne doit pas partir en base');
    assert.equal(f.erreurs.length, 0, 'pas pendant la frappe');
    f.annoncer('', { incomplete: true, quitte: true });
    assert.deepEqual(f.erreurs.at(-1), { id: cas.id, message: 'Cette date est incomplète.' });
    f.annoncer('2062-05-05', { quitte: true });
    assert.equal(f.date(), null);
    assert.match(f.erreurs.at(-1).message, /entre 1980 et 2028/);
    f.annoncer('2028-12-31');
    assert.equal(f.date(), '2028-12-31');
    assert.equal(f.erreurs.at(-1).message, '', 'l\'erreur s\'efface dès que la date est bonne');
    assert.ok(f.dessins.at(-1).html.includes(`id="${cas.id}-err"`), 'la place de l\'erreur existe sous le champ');
  });
}

test('la réception fixe la fin du préavis ; la repasser telle quelle ne défait pas une fin choisie', () => {
  const f = fenetre(CAS[0]);
  f.annoncer('2026-05-05');
  assert.equal(lire(f.ctx, 'sfConge').dateSortie, '2026-08-05');
  lire(f.ctx, 'sfConge').dateSortie = '2026-07-15';
  f.annoncer('2026-05-05', { quitte: true });
  assert.equal(lire(f.ctx, 'sfConge').dateSortie, '2026-07-15');
});

test('sans fin de préavis, la fenêtre ne prétend pas qu\'aucun loyer n\'est à reprendre', () => {
  const f = fenetre(CAS[0]);
  f.annoncer('', { incomplete: true });
  assert.match(f.dessins.at(-1).html, /Indiquez la fin du préavis pour voir les loyers à reprendre/);
  assert.doesNotMatch(f.dessins.at(-1).html, /Aucune échéance à reprendre/);
  f.annoncer('2026-05-05');
  assert.match(f.dessins.at(-1).html, /Aucune échéance à reprendre/, 'témoin');
});

test('la retenue met à jour le partage, jamais la fenêtre : le bouton resterait sous le doigt', () => {
  const f = fenetre(CAS[3]);
  f.ctx.sfDepotSetRetenue('150');
  assert.equal(f.dessins.length, 0);
  const partage = f.noeuds['dp-partage'].innerHTML;
  assert.ok(partage.includes(f.ctx.sfEur(150)) && partage.includes(f.ctx.sfEur(680)), partage);
});

test('aucun champ de date ne redessine sa page à chaque annonce : le champ se passe lui-même, et se vérifie au blur', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const champs = [...app.matchAll(/<input\b(?:[^>]|(?<==)>)*?type="date"[^>]*>/g)].map(m => m[0]);
  assert.ok(champs.length >= 14, `témoin : ${champs.length} champs de date`);
  const suivis = champs.filter(c => /onchange=|oninput=/.test(c));
  assert.equal(suivis.length, 9, 'témoin : l\'entrée, les quatre dates d\'un départ, celle du prêt, celle d\'une révision, et les deux d\'une quittance');
  for (const c of suivis) {
    assert.match(c, /onchange="(\w+)\(this\)" onblur="\1\(this, true\)"/, c);
    assert.match(c, /min="[^"]+" max="[^"]+"/, c);
  }
});
