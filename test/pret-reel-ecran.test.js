/* L'ÉCRAN « PRÊT RÉEL » DE L'ONGLET FINANCES (THO-5, refait en v=117 — THO-168).

   Le prêt réel EST la simulation retenue du bien, située dans le temps par la
   date de sa première échéance — son seul champ propre.

   ⚠️ CE QUE CES GARDES EMPÊCHENT DE REVENIR (constats du 24/12/2026, v=116) :
     · LA DATE NE POUVAIT PAS SE TAPER AU CLAVIER : un champ de date passe par
       l'an 2 avant 2026 ; chaque étape s'enregistrait et redessinait la fiche,
       le champ perdait le focus au premier chiffre de l'année et `0002-05-01`
       partait en base (vrai navigateur ; le geste entier : banc/pret.mjs) ;
     · « 2072 » affiché pour un bien en propre, qui relève de la 2044 ;
     · une mensualité hors assurance sous le même nom que celle de la fiche ;
     · des tirets au lieu de « Non disponible », des explications en toutes
       lettres au lieu du « ? », « Migration SQL non jouée » dit à l'utilisateur.

   Rendu testé : la FICHE ENTIÈRE (renderBienDetail), onglet Finances.
   Validé par mutation le 24/12/2026 (liste dans THO-168). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { charger, injecter, lire } = require('./charger-app');

const BIEN = {
  id: 'b1', titre: 'T2 Lyon', ville: 'Lyon', statut: 'Acheté', is_test: false, mode_detention: 'propre',
  prix_affiche: 160000, frais_notaire: 11200, travaux: 3800, loyer_en_etat: 700, mensualite_credit: 876, duree_credit_ans: 25,
};
const SIM = { id: 's1', bien_id: 'b1', retenue: true, nom_simulation: 'Offre Crédit Mutuel',
              montant_emprunte: 170000, taux_interet: 3.45, duree_ans: 25, assurance_mensuelle: 30 };
const forme = x => JSON.parse(JSON.stringify(x));   // un objet du contexte VM porte un autre prototype

function brancher(ctx, sims, etat = {}) {
  const ecritures = [];
  lire(ctx, 'db').from = table => {
    const ops = [];
    const q = new Proxy({}, { get(_, prop) {
      if (prop === 'then') {
        const maj = ops.find(o => o[0] === 'update');
        if (maj) ecritures.push({ table, valeur: forme(maj[1]), filtres: ops.filter(o => o[0] === 'eq').map(o => o.slice(1)) });
        const refus = maj && etat.refus;
        return (res, rej) => Promise.resolve({ data: table === 'simulations_credit' ? sims : [], error: refus ? { message: 'réseau' } : null }).then(res, rej);
      }
      return (...args) => { ops.push([prop, ...args]); return q; };
    } });
    return q;
  };
  return ecritures;
}

async function fiche(sims = [SIM], bien = {}) {
  const ctx = charger({ maintenant: new Date(2026, 11, 24, 12) });
  injecter(ctx, {
    currentUser: { id: 'u1' }, currentProfile: { role: 'user' }, userPrefs: { notaire_pct: 7, duree_credit_ans: 20, assurance_mois: 33, seuil_rentabilite: 5 },
    allBiens: [{ ...BIEN, ...bien }], allSCI: [{ id: 'sc1', nom_sci: 'SCI Exemple' }], allLocataires: [], allLoyers: [], allCharges: [],
    currentBienId: 'b1', currentPage: 'bien-detail', bienDetailTab: 'finances',
  });
  const notifs = [];
  ctx.showNotif = (m, erreur) => notifs.push({ m, erreur: !!erreur });
  const etat = {};
  const ecritures = brancher(ctx, sims, etat);
  const el = { innerHTML: '' };
  await ctx.renderBienDetail(el);
  const h = el.innerHTML;
  const finances = h.slice(h.indexOf('data-pane="finances"'), h.indexOf('data-pane="visites"'));
  assert.ok(finances.length > 500, 'onglet Finances introuvable');
  const debut = finances.indexOf('id="sf-pret-reel"');
  const bloc = debut < 0 ? '' : finances.slice(debut, finances.indexOf('class="sff-block sfcf"'));
  return { ctx, finances, bloc, notifs, etat, ecritures };
}
const lisible = html => html.replace(/<span class="sf-lex__x"[^>]*>[\s\S]*?<\/span>/g, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const euros = (ctx, n) => ctx.sfEur(n).replace(/\s+/g, ' ');
const DATE = { date_premiere_echeance: '2025-01-05' };

// ─── Le bloc ────────────────────────────────────────────────────────────────

test('le bloc dit le prêt : mensualité assurance comprise, fin, intérêts de l\'année et du prêt', async () => {
  const { ctx, bloc } = await fiche([SIM], DATE);
  const a = ctx.sfPretAmortissement({ montant: 170000, taux: 3.45, duree: 25, datePremiereEcheance: '2025-01-05' });
  const t = lisible(bloc);
  assert.match(t, /Simulation retenue « Offre Crédit Mutuel »/);
  assert.ok(t.includes(`Mensualité ${euros(ctx, a.mensualiteHorsAssurance + 30)} assurance comprise`), t.slice(0, 400));
  assert.ok(t.includes('Fin du prêt 5 déc. 2049 300 échéances'), t.slice(0, 400));
  assert.ok(t.includes(`Intérêts 2026 ? ${euros(ctx, ctx.sfPretInteretsAnnee(a, 2026))} sur l’année entière`));
  assert.ok(t.includes(`Intérêts du prêt ${euros(ctx, a.totalInterets)} sur toute la durée`));
  assert.match(bloc, /<details class="sfn-sec sfp-details">/, 'le tableau est replié');
  const corps = bloc.slice(bloc.indexOf('<tbody>'), bloc.indexOf('</tbody>'));
  assert.equal((corps.match(/<tr>/g) || []).length, 300, 'une ligne par échéance');
  assert.match(lisible(corps), /^1 5 janv\. 2025 /);
  const sansAssurance = await fiche([{ ...SIM, assurance_mensuelle: null }], DATE);
  assert.ok(lisible(sansAssurance.bloc).includes(`Mensualité ${euros(ctx, a.mensualiteHorsAssurance)} hors assurance`), 'une assurance inconnue se dit');
});

test('aucun formulaire fiscal n\'est nommé à tort : la 2044 en propre, rien via une SCI, jamais la 2072', async () => {
  const propre = await fiche([SIM], DATE);
  assert.match(propre.bloc, /ligne 250 de la déclaration 2044/);
  const sci = await fiche([SIM], { ...DATE, mode_detention: 'sci', sci_id: 'sc1' });
  assert.ok(sci.bloc.length > 500, 'témoin : le bloc est rendu');
  // « 2044 » tout court est aussi une année du tableau.
  assert.doesNotMatch(sci.bloc, /déclaration 2044|ligne 250/);
  for (const { bloc } of [propre, sci]) assert.doesNotMatch(bloc, /2072/);
});

test('sans date : « Non disponible », pas un tiret, et pas de colonne de dates vides', async () => {
  const { bloc } = await fiche();
  assert.equal((bloc.match(/sff-kpi__v sff-kpi__v--none">Non disponible</g) || []).length, 2, 'la fin du prêt et les intérêts de l\'année');
  assert.match(bloc, /Elle se calcule dès que la date de la première échéance est renseignée/, 'le « ? » dit ce qui manque');
  assert.doesNotMatch(bloc, /—/, 'un tiret est revenu');
  assert.doesNotMatch(bloc, /<th[^>]*>Date</);
  assert.match(bloc, /<th[^>]*>Restant dû</, 'témoin : le tableau reste, ses montants sont justes');
  const { ctx, finances } = await fiche([SIM], { date_premiere_echeance: '0002-05-01' });
  assert.match(lisible(finances), /Fin du prêt \? Non disponible/, 'une date absurde vaut une date absente');
  assert.equal(ctx.sfPretDateValide('0002-05-01'), false);
});

test('les explications sont derrière les « ? », et rien ne parle de migration', async () => {
  for (const { bloc } of [await fiche(), await fiche([SIM], DATE)]) {
    const t = lisible(bloc);
    assert.doesNotMatch(t, /banque prélève|elle ne rembourse pas|solde exactement|donnée absente/i);
    assert.match(bloc, /banque prélève la première mensualité/, 'témoin : l\'explication existe, dans sa bulle');
    assert.doesNotMatch(bloc, /migration|SQL/i);
    assert.match(bloc, /<label class="sf-label" for="sf-pret-echeance">Date de la première échéance<\/label><span class="sf-lex sf-aide">/, 'le « ? » à côté du libellé, pas dedans');
    assert.doesNotMatch(bloc, /<summary[^>]*>[\s\S]*?sf-aide[\s\S]*?<\/summary>/, 'pas de « ? » dans un <summary>');
  }
});

test('sans simulation retenue, ou retenue incomplète : un état vide qui mène au geste', async () => {
  const une = await fiche([{ ...SIM, retenue: false }]);
  assert.match(lisible(une.bloc), /Aucune simulation retenue \? Ouvrir la simulation/);
  assert.match(une.bloc, /openReadSimulation\(&quot;s1&quot;\)/);
  const deux = await fiche([{ ...SIM, retenue: false }, { ...SIM, id: 's2', retenue: false }]);
  assert.match(lisible(deux.bloc), /Choisir une simulation/);
  assert.match(deux.finances, /id="sf-financement"/, 'la liste où le bouton mène');
  const incomplete = await fiche([{ ...SIM, taux_interet: null }], DATE);
  assert.match(lisible(incomplete.bloc), /Simulation retenue incomplète \? Compléter la simulation/);
  for (const { bloc } of [une, deux, incomplete]) assert.doesNotMatch(bloc, /<table|sf-pret-echeance"/, 'ni tableau ni date sans prêt établi');
  assert.equal((await fiche([])).bloc, '', 'sans simulation, le plan de financement invite déjà à en créer une');
});

test('le nom d\'une simulation est échappé', async () => {
  const { bloc } = await fiche([{ ...SIM, nom_simulation: '<img src=x onerror=alert(1)>' }]);
  assert.match(bloc, /« &lt;img src=x onerror=alert\(1\)&gt; »/);
  assert.doesNotMatch(bloc, /<img src=x/);
});

// ─── La date se saisit ──────────────────────────────────────────────────────

/* Le champ tel que le navigateur le montre à l'application : une valeur vide et
   `badInput` tant que la date est incomplète. La page porte ses deux zones
   recalculées ; si la fiche entière se redessinait, `content` changerait. */
function champ(ctx, valeur = '') {
  const els = {};
  for (const id of ['content', 'sf-pret-chiffres', 'sf-pret-tableau', 'sf-pret-echeance', 'sf-pret-echeance-err']) {
    els[id] = { id, innerHTML: 'AVANT', textContent: '', hidden: true, classList: { toggle() {} }, setAttribute() {}, removeAttribute() {} };
  }
  ctx.document.getElementById = id => els[id] || null;
  const input = Object.assign(els['sf-pret-echeance'], { value: valeur, dataset: { bien: 'b1' }, validity: { badInput: false } });
  ctx.document.activeElement = input;
  const taper = (v, badInput = false, quitte = false) => { input.value = v; input.validity = { badInput }; return ctx.sfPretSaisirEcheance(input, quitte); };
  return { els, input, taper };
}

test('taper 05/02/2026 au clavier : une seule écriture, la bonne, et le champ ne se redessine pas', async () => {
  const { ctx, ecritures, notifs } = await fiche();
  const { els, taper } = champ(ctx);
  // Ce que Chromium annonce pendant la frappe (banc du 24/12).
  for (const v of ['0002-02-05', '0020-02-05', '0202-02-05', '2026-02-05']) await taper(v);
  assert.deepEqual(ecritures, [{ table: 'biens', valeur: { date_premiere_echeance: '2026-02-05' }, filtres: [['id', 'b1'], ['user_id', 'u1']] }]);
  assert.equal(els.content.innerHTML, 'AVANT', 'la fiche s\'est redessinée : le champ perd le focus en pleine frappe');
  assert.match(lisible(els['sf-pret-chiffres'].innerHTML), /Fin du prêt 5 janv\. 2051/, 'les chiffres suivent');
  assert.match(els['sf-pret-tableau'].innerHTML, /<th[^>]*>Date</, 'le tableau aussi');
  assert.equal(lire(ctx, 'allBiens')[0].date_premiere_echeance, '2026-02-05', 'la déclaration lira la même date');
  assert.deepEqual(notifs.map(n => n.erreur), [false]);
  await taper('2026-02-05', false, true);
  assert.equal(ecritures.length, 1, 'quitter le champ sans rien changer n\'écrit pas');
});

test('une date à moitié effacée ne retire rien ; un champ vidé, si', async () => {
  const { ctx, ecritures } = await fiche([SIM], DATE);
  const { els, taper } = champ(ctx, '2025-01-05');
  await taper('', true);
  assert.equal(els['sf-pret-echeance-err'].hidden, true, 'pas d\'erreur pendant la frappe');
  await taper('', true, true);
  assert.equal(els['sf-pret-echeance-err'].textContent, 'Cette date est incomplète.');
  assert.equal(ecritures.length, 0, 'effacer le jour pour le corriger retirait la date de la base');
  await taper('0202-01-05', false, true);
  assert.match(els['sf-pret-echeance-err'].textContent, /entre 1980 et 2036/);
  await taper('2125-01-05', false, true);
  assert.equal(ecritures.length, 0);
  await taper('');
  assert.deepEqual(ecritures.map(e => e.valeur), [{ date_premiere_echeance: null }]);
  assert.equal(els['sf-pret-echeance-err'].hidden, true, 'l\'erreur s\'efface');
});

test('un refus de la base se dit, et l\'écran revient à ce qui est enregistré', async () => {
  const { ctx, etat, notifs } = await fiche([SIM], DATE);
  const { els, input, taper } = champ(ctx, '2025-01-05');
  etat.refus = true;
  ctx.document.activeElement = null;   // on a quitté le champ
  await taper('2027-03-10');
  assert.equal(lire(ctx, 'allBiens')[0].date_premiere_echeance, '2025-01-05');
  assert.equal(input.value, '2025-01-05');
  assert.match(lisible(els['sf-pret-chiffres'].innerHTML), /5 déc\. 2049/);
  assert.deepEqual(notifs, [{ m: 'La date n’a pas pu être enregistrée. Réessayez.', erreur: true }]);
});

test('la déclaration mène au champ, amené à l\'écran', async () => {
  const { ctx } = await fiche();
  const { els } = champ(ctx);
  const gestes = [];
  els['sf-pret-echeance'].scrollIntoView = o => gestes.push(['défile', o.block]);
  els['sf-pret-echeance'].focus = () => gestes.push(['focus']);
  let page = null;
  ctx.navigate = p => { page = p; };
  ctx.sfAllerPret('b1');
  assert.equal(page, 'bien-detail');
  assert.equal(lire(ctx, 'bienDetailTab'), 'finances');
  await ctx.renderBienDetail({ innerHTML: '' });
  assert.deepEqual(gestes, [['défile', 'center'], ['focus']]);
  await ctx.renderBienDetail({ innerHTML: '' });
  assert.equal(gestes.length, 2, 'rouvrir la fiche ensuite ne défile plus');
});

test('retenir une autre simulation dit que la date, elle, ne change pas', async () => {
  const { ctx } = await fiche([SIM], DATE);
  let detail = '';
  ctx.sfConfirmer = async o => { detail = o.detail; return false; };
  injecter(ctx, { sfsSimulation: { ...SIM, id: 's2', retenue: false, montant_emprunte: 100000 } });
  await ctx.sfsRetenir('s2');
  assert.match(detail, /La date de la première échéance, le 5 janv\. 2025, ne change pas/);
  const sans = await fiche();
  sans.ctx.sfConfirmer = async o => { detail = o.detail; return false; };
  injecter(sans.ctx, { sfsSimulation: { ...SIM, id: 's2', retenue: false } });
  await sans.ctx.sfsRetenir('s2');
  assert.match(detail, /cesse de l’être\.$/, 'sans date, rien à dire');
});
