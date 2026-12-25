/* LES TEXTES OFFICIELS NE SE RETOUCHENT PAS (THO-180, 25/12/2026).

   `docs/textes-officiels/` porte la copie mot pour mot des modèles de bail, de la notice et
   des textes de loi dont Stonefolio tirera ses documents. Une lettre changée par mégarde, et
   c'est un bail non conforme qui sortirait. Chaque fichier garde donc l'empreinte écrite dans
   le LISEZMOI ; un texte remplacé par sa nouvelle version change les deux ensemble.

   Validée PAR MUTATION le 25/12/2026. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const DOSSIER = path.join(__dirname, '..', 'docs', 'textes-officiels');
const LISEZMOI = fs.readFileSync(path.join(DOSSIER, 'LISEZMOI.md'), 'utf8');
const LIGNES = [...LISEZMOI.matchAll(/^\| `([\w-]+\.txt)` \|.*\| `([0-9a-f]{16})` \|\r?$/gm)].map(m => [m[1], m[2]]);

test('chaque texte officiel est resté tel qu’il a été copié', () => {
  assert.ok(LIGNES.length >= 7, `témoin : ${LIGNES.length} textes décrits`);
  assert.deepEqual(fs.readdirSync(DOSSIER).filter(f => f.endsWith('.txt')).sort(), LIGNES.map(l => l[0]).sort(),
    'un texte sans provenance, ou une provenance sans texte');
  for (const [nom, attendue] of LIGNES) {
    // Le poste de Thomas écrit les fins de ligne en CRLF : elles ne comptent pas.
    const texte = fs.readFileSync(path.join(DOSSIER, nom), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(createHash('sha256').update(texte).digest('hex').slice(0, 16), attendue, `${nom} a changé`);
  }
});

test('les deux contrats types sont ceux en vigueur depuis le 1er octobre 2026, la notice celle du 18', () => {
  const lire = f => fs.readFileSync(path.join(DOSSIER, f), 'utf8');
  for (const f of ['contrat-type-vide.txt', 'contrat-type-meuble.txt']) {
    assert.match(lire(f), /en vigueur depuis le 01\/10\/2026/);
    assert.match(lire(f), /six semaines après la date d'un commandement de payer demeuré infructueux/, `${f} : clause résolutoire`);
  }
  assert.match(lire('notice-information.txt'), /en vigueur depuis le 18\/10\/2026/);
});
