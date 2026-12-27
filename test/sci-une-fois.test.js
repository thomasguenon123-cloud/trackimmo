/* UNE SCI NE SE CRÉE QU'UNE FOIS (THO-197, v=139).
   Trouvé en relisant le lot 3 : la société est écrite, puis l'envoi d'un document échoue ; la fenêtre reste
   ouverte, et un second « Enregistrer » en insérait une deuxième. L'achat via une SCI neuve rendait ce chemin
   courant. Validé PAR MUTATION. À l'écran : banc/suite-du-geste.mjs. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter, lire } = require('./charger-app.js');

const json = x => JSON.parse(JSON.stringify(x));
const IDS = ['sci-modal-overlay', 'sci-modal-title', 'sci-btn-delete', 'sci-btn-save', 'sci-nom', 'sci-siret', 'sci-adresse', 'sci-capital', 'sci-notes', 'sci-docs-list'];
const el = () => ({ value: '', innerHTML: '', textContent: '', disabled: false, style: {}, classList: { add() {}, remove() {} }, focus() {}, setAttribute() {} });

// `pannes` : combien d'envois de fichier échouent avant que le réseau revienne.
function app({ pannes = 0, sci = [] } = {}) {
  const ctx = charger({ maintenant: new Date(2026, 11, 27, 12) }), ecrits = [], notifs = [], vu = [], envois = [];
  injecter(ctx, { currentUser: { id: 'u' }, allSCI: sci, allBiens: [] });
  lire(ctx, 'db').from = table => {
    let geste = null;
    const q = new Proxy(function () {}, { get: (_, p) => p === 'then'
      ? res => Promise.resolve({ data: geste === 'insert' && table === 'sci' ? { id: 'neuve' } : [], error: null }).then(res)
      : (...a) => { if (['insert', 'update'].includes(p)) { geste = p; ecrits.push([p, table, json(a[0])]); } return q; } });
    return q;
  };
  const els = Object.fromEntries(IDS.map(k => [k, el()]));
  ctx.document.getElementById = id => els[id] || null;
  ctx.showNotif = (m, e) => notifs.push([m, !!e]);
  ctx.loadAdminData = async () => vu.push('relecture'); ctx.switchAdminTab = t => vu.push(t);
  lire(ctx, 'TI_STORAGE').uploadDataURL = async (b, id, d, nom) => {
    envois.push([id, nom]);
    if (pannes-- > 0) throw new Error('réseau');
    return { path: `u/${id}/${nom}` };
  };
  const joindre = (...noms) => injecter(ctx, { sciDocsPending: noms.map(nom => ({ nom, type: 'application/pdf', type_doc: 'Statuts', data: 'data:,x' })) });
  const lignes = (geste, table) => ecrits.filter(e => e[0] === geste && e[1] === table);
  return { ctx, els, notifs, vu, envois, joindre, lignes, noms: () => Array.from(lire(ctx, 'allSCI'), s => s.nom_sci) };
}

test('l’envoi d’un document échoue : le second appui modifie la société, il n’en crée pas une deuxième', async () => {
  const a = app({ pannes: 1 }), rendus = [];
  a.ctx.sfCreerSci(id => rendus.push([id, a.noms()]));
  a.els['sci-nom'].value = 'SCI Neuve'; a.joindre('statuts.pdf');
  await a.ctx.saveSCI();
  assert.equal(a.lignes('insert', 'sci').length, 1, 'témoin : la société est écrite');
  assert.deepEqual(a.notifs, [['La SCI est créée, mais « statuts.pdf » n’a pas pu être envoyé. Réessayez, ou retirez-le de la liste.', true]]);
  assert.deepEqual([rendus, lire(a.ctx, 'sciDocsPending').length, a.els['sci-btn-save'].disabled], [[], 1, false], 'la fenêtre attend, son document aussi');
  a.els['sci-nom'].value = 'SCI Neuve et fils';
  await a.ctx.saveSCI();
  assert.deepEqual([a.lignes('insert', 'sci').length, a.lignes('update', 'sci').length, a.lignes('insert', 'sci_documents').length], [1, 1, 1]);
  assert.equal(a.notifs.at(-1)[0], 'SCI créée', 'personne n’a rien « mis à jour »');
  assert.deepEqual(rendus.map(r => r[0]), ['neuve'], 'l’achat la reçoit une fois');
  assert.deepEqual(a.vu, ['relecture'], 'et l’on ne part pas dans Administration');
});

test('un document déjà envoyé ne repart pas avec les suivants', async () => {
  const a = app({ sci: [{ id: 's1', nom_sci: 'SCI Exemple' }] });
  a.ctx.loadSCIExistingDocs = async () => {};
  a.ctx.openSCIModal('s1');
  a.joindre('statuts.pdf', 'kbis.pdf');
  const storage = lire(a.ctx, 'TI_STORAGE'), normal = storage.uploadDataURL;
  storage.uploadDataURL = async (...x) => { if (x[3] === 'kbis.pdf') throw new Error('réseau'); return normal(...x); };
  await a.ctx.saveSCI();
  assert.match(a.notifs.at(-1)[0], /^La SCI est enregistrée, mais « kbis\.pdf »/);
  assert.match(a.els['sci-docs-list'].innerHTML, /kbis\.pdf/);
  assert.doesNotMatch(a.els['sci-docs-list'].innerHTML, /statuts\.pdf/);
  storage.uploadDataURL = normal;
  await a.ctx.saveSCI();
  assert.deepEqual(a.lignes('insert', 'sci_documents').map(e => e[2].nom), ['statuts.pdf', 'kbis.pdf']);
  assert.deepEqual([a.lignes('insert', 'sci').length, a.notifs.at(-1)[0], a.vu], [0, 'SCI mise à jour', ['relecture', 'sci']]);
});

test('quittée après l’échec, la société existe : l’achat la reçoit, Administration la montre', async () => {
  for (const depuisAchat of [true, false]) {
    const a = app({ pannes: 1 }), rendus = [];
    if (depuisAchat) a.ctx.sfCreerSci(id => rendus.push(id)); else a.ctx.openSCIModal(null);
    a.els['sci-nom'].value = 'SCI Neuve'; a.joindre('statuts.pdf');
    await a.ctx.saveSCI();
    a.ctx.renderSCIDocsList();
    assert.match(a.els['sci-docs-list'].innerHTML, /statuts/, 'témoin');
    a.ctx.closeSCIModal(); a.ctx.closeSCIModal();   // deux appuis : une seule fois
    assert.deepEqual([rendus, a.vu, a.noms()], depuisAchat ? [['neuve'], [], ['SCI Neuve']] : [[], ['sci'], ['SCI Neuve']]);
    // Et la fenêtre suivante repart de zéro, liste des documents comprise.
    a.ctx.openSCIModal(null);
    assert.deepEqual([lire(a.ctx, 'currentSCIId'), lire(a.ctx, 'sciCreee'), a.els['sci-docs-list'].innerHTML], [null, null, '']);
    a.ctx.closeSCIModal();
    assert.equal(rendus.length + a.vu.length, 1, 'quittée sans rien enregistrer, elle ne rend rien');
  }
  const b = app({ pannes: 1 });
  b.ctx.openSCIModal(null); b.els['sci-nom'].value = 'SCI Neuve'; b.joindre('statuts.pdf');
  await b.ctx.saveSCI();
  b.ctx.openSCIModal(null);
  assert.equal(lire(b.ctx, 'sciCreee'), null, 'une ouverture oublie la précédente');
});

test('pendant l’envoi, la fenêtre ne se quitte pas : deux sociétés ne mêlent pas leurs documents (v=140)', async () => {
  /* Fermée en plein envoi, puis rouverte pour une autre société : le document de la seconde partait dans le
     dossier de la première, et ceux qui restaient à la première disparaissaient, sans un mot. */
  const a = app(), rendus = [], portes = [], demandes = [], storage = lire(a.ctx, 'TI_STORAGE'), normal = storage.uploadDataURL;
  const tour = () => new Promise(r => setTimeout(r, 0)), occupee = ['Enregistrement en cours, un instant.', false];
  storage.uploadDataURL = (...x) => new Promise(r => portes.push(() => r(normal(...x))));
  a.ctx.sfConfirmer = async q => { demandes.push(q); return true; };
  a.ctx.sfCreerSci(id => rendus.push(id));
  a.els['sci-nom'].value = 'SCI Un'; a.joindre('statuts.pdf', 'kbis.pdf');
  const fini = a.ctx.saveSCI(); await tour();
  assert.equal(portes.length, 1, 'témoin : un envoi est en route');
  a.ctx.closeSCIModal();
  await a.ctx.deleteSCI();
  assert.deepEqual([rendus, demandes, lire(a.ctx, 'currentSCIId'), a.notifs], [[], [], 'neuve', [occupee, occupee]], 'ni quittée, ni supprimée');
  while (portes.length) { portes.shift()(); await tour(); }
  await fini;
  assert.deepEqual([a.envois, rendus], [[['neuve', 'statuts.pdf'], ['neuve', 'kbis.pdf']], ['neuve']], 'tout part au bon endroit, et l’achat la reçoit');
  // Et la main est rendue : la fenêtre suivante s'ouvre, se quitte et s'enregistre.
  a.ctx.openSCIModal(null); a.ctx.closeSCIModal();
  assert.deepEqual([lire(a.ctx, 'currentSCIId'), a.notifs.at(-1)[0]], [null, 'SCI créée']);
});
