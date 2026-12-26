/* LES CONSIGNES RESTENT LÉGÈRES, ENTIÈRES ET JUSTES (THO-178).
   CLAUDE.md se recharge en entier à chaque session et à chaque modification :
   il était passé de 79 à 100 Ko en une journée. Le détail vit dans
   docs/consignes/, une fiche par sujet, et scripts/consignes.mjs nomme celles
   qu'un changement concerne. Chaque garde a été validée par mutation. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RACINE = path.join(__dirname, '..');
const lire = f => fs.readFileSync(path.join(RACINE, f), 'utf8').replace(/\r\n/g, '\n');
const outil = () => import('../scripts/consignes.mjs');
const POIDS_MAX = 26000; // octets ; 22 723 le jour du découpage

test('CLAUDE.md reste court : une règle nouvelle va dans sa fiche', () => {
  const poids = Buffer.byteLength(lire('CLAUDE.md'));
  assert.ok(poids > 10000, 'témoin : CLAUDE.md est bien lu');
  assert.ok(poids <= POIDS_MAX, `CLAUDE.md pèse ${poids} octets, ${POIDS_MAX} au plus. Il se recharge en entier à chaque session : `
    + 'écrire la règle dans la fiche de son sujet (docs/consignes/).');
});

test('le sommaire et les fiches disent la même chose, dans les deux sens', async () => {
  const { lireFiches } = await outil();
  const sommaire = new Map([...lire('CLAUDE.md').matchAll(/^\| (.+) \| `([\w-]+\.md)` \|$/gm)].map(m => [m[2], m[1]]));
  const fiches = lireFiches();
  assert.ok(fiches.length >= 14, `témoin : ${fiches.length} fiches lues`);
  assert.deepEqual([...sommaire.keys()].sort(), fiches.map(f => f.nom).sort(), 'une fiche absente du sommaire ne sera jamais lue');
  for (const f of fiches) {
    assert.equal(sommaire.get(f.nom), f.quand, `${f.nom} : le sommaire et la fiche n'annoncent pas le même sujet`);
    assert.ok(f.code.length, `${f.nom} : la ligne « Dans le code » est vide, aucun changement ne la rappellera`);
  }
});

test('une règle n’est écrite qu’une fois', async () => {
  const { lireFiches, blocs } = await outil();
  const vus = new Map();
  let n = 0;
  for (const [nom, texte] of [['CLAUDE.md', lire('CLAUDE.md')], ...lireFiches().map(f => [f.nom, f.texte])]) {
    for (const b of blocs(texte)) {
      const cle = (b.match(/^- \*\*(.+?)\*\*/s) || b.match(/^\| (.+?) \| .*`/) || [])[1];
      if (!cle || /`[\w-]+\.md` \|$/.test(b)) continue;
      n += 1;
      assert.ok(!vus.has(cle), `« ${cle.replace(/\s+/g, ' ')} » est écrit dans ${vus.get(cle)} et dans ${nom} : les deux finiront par diverger`);
      vus.set(cle, nom);
    }
  }
  assert.ok(n > 200, `témoin : ${n} règles comparées`);
});

test('chaque fonction et chaque famille citée existe dans le code', async () => {
  const { lireFiches, declarations } = await outil();
  const app = lire('app.js'), noms = declarations(app).map(d => d.nom);
  assert.ok(noms.length > 1000, `témoin : ${noms.length} déclarations lues`);
  const code = app + lire('envoyer-a-stonefolio.js') + lire('index.html')
    + fs.readdirSync(path.join(RACINE, 'supabase/sql')).filter(f => f.endsWith('.sql')).map(f => lire(`supabase/sql/${f}`)).join('\n');
  let n = 0;
  for (const [nom, texte] of [['CLAUDE.md', lire('CLAUDE.md')], ...lireFiches().map(f => [f.nom, f.texte])]) {
    for (const m of texte.matchAll(/`((?:sf|mf|SF_|TI_|SFN_|bd|sci)\w{3,})(?:\([^`]*\))?`/g)) {
      n += 1;
      assert.ok(new RegExp(`\\b${m[1]}\\b`).test(code), `${nom} cite ${m[1]}, qui n'existe plus : mettre la règle à jour`);
    }
  }
  assert.ok(n > 150, `témoin : ${n} noms vérifiés`);
  for (const f of lireFiches()) for (const m of f.code) {
    if (/[/.]/.test(m)) assert.ok(fs.existsSync(path.join(RACINE, m)), `${f.nom} : ${m} n'existe plus`);
    else assert.ok(noms.some(x => x.startsWith(m.replace(/\*$/, ''))), `${f.nom} : aucune fonction ne commence par ${m}`);
  }
});

test('un changement rappelle la bonne fiche', async () => {
  const { fichesPour } = await outil();
  const de = x => [...fichesPour(x).keys()];
  assert.deepEqual(de({ noms: ['sfQuittanceCalcul'] }), ['loyers.md']);
  assert.deepEqual(de({ noms: ['sfnDpeErreurs'] }), ['dpe.md'], 'citée par sa fiche');
  assert.deepEqual(de({ noms: ['sfnDpeNouvelle'] }), ['dpe.md'], 'pas encore citée : la famille la plus précise, pas sfn*');
  assert.deepEqual(de({ noms: ['sfnChampNouveau'] }), ['bien.md']);
  assert.deepEqual(de({ noms: ['sfCapitalDepuisMensualite'] }), ['impots.md'], 'citée par une fiche, sans famille de noms : la citation suffit');
  assert.deepEqual(de({ fichiers: ['styles.css'] }), ['interface.md']);
  assert.ok(de({ fichiers: ['supabase/sql/NOUVEAU.sql'] }).includes('serveur.md'));
  assert.deepEqual(de({ fichiers: ['supabase/functions/photo-annonce/index.ts'] }).sort(), ['annonce.md', 'serveur.md']);
  assert.ok(de({ fichiers: ['test/quittance.test.js'] }).includes('loyers.md'), 'la garde citée par la fiche');
  assert.deepEqual(de({ noms: ['nomSansFamille'], fichiers: ['README.md'] }), []);
});

test('une règle retirée ou modifiée se voit', async () => {
  const { perdues, blocs } = await outil();
  const avant = '## Titre\n\n- **Un** : garder.\n  Suite.\n- **Deux** : dix mots.\n\n| Règle | Source unique |\n|---|---|\n| A | `sfA()` |\n';
  assert.equal(blocs(avant).length, 4);
  assert.deepEqual(perdues(avant, avant), []);
  assert.deepEqual(perdues(avant, avant.replace('dix mots', 'neuf mots')), ['- **Deux** : dix mots.']);
  assert.deepEqual(perdues(avant, avant.replace('| A | `sfA()` |\n', '')), ['| A | `sfA()` |']);
});
