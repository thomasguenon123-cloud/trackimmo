#!/usr/bin/env node
/* LES FICHES DE CONSIGNES (docs/consignes/, THO-178). CLAUDE.md ne garde que ce
   qui vaut pour tous les sujets ; le détail vit dans une fiche par sujet. Une
   fiche oubliée est une règle perdue : ce script nomme celles qu'il faut lire.

     node scripts/consignes.mjs                 celles que les changements en cours concernent
     node scripts/consignes.mjs quittance       celles qui parlent de ce mot ou de cette fonction
     node scripts/consignes.mjs --depuis=<ref>  les règles de <ref> qu'on ne retrouve plus mot pour mot

   Il rappelle, il ne bloque pas. Chaque fiche dit elle-même ce qu'elle couvre,
   sur sa ligne « Dans le code » : ajouter une fiche ne demande rien ici. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DOSSIER = 'docs/consignes';
const lire = f => fs.readFileSync(path.join(RACINE, f), 'utf8').replace(/\r\n/g, '\n');
const git = (...a) => execFileSync('git', a, { cwd: RACINE, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
const entreAccents = t => [...t.matchAll(/`([^`\n]+)`/g)].map(m => m[1]);

export function lireFiches() {
  return fs.readdirSync(path.join(RACINE, DOSSIER)).filter(f => f.endsWith('.md')).sort().map(f => {
    const texte = lire(`${DOSSIER}/${f}`);
    const ligne = debut => (texte.match(new RegExp(`^> ${debut} : (.*)$`, 'm')) || [])[1] || '';
    return { nom: f, texte, quand: ligne('À lire avant de toucher à').replace(/\.$/, ''), code: entreAccents(ligne('Dans le code')),
      noms: new Set(entreAccents(texte).flatMap(c => c.match(/[A-Za-z_]\w{4,}/g) || [])) };
  });
}

/* Les déclarations de premier niveau d'app.js, avec leur ligne. */
export function declarations(source) {
  return source.split('\n').flatMap((l, i) => {
    const m = l.match(/^(?:async\s+)?function\s*\*?\s*(\w+)|^(?:const|let|var|class)\s+(\w+)/);
    return m ? [{ nom: m[1] || m[2], ligne: i + 1 }] : [];
  });
}

const estChemin = m => /[/.]/.test(m);
const debutDe = m => m.replace(/\*$/, '');

/* noms : fonctions modifiées ; fichiers : chemins modifiés → Map(fiche → raisons). */
export function fichesPour({ noms = [], fichiers = [] }, fiches = lireFiches()) {
  const res = new Map();
  const ajouter = (f, raison) => res.set(f.nom, [...new Set([...(res.get(f.nom) || []), raison])]);
  for (const n of noms) {
    // Citée par une fiche : c'est elle. Sinon, la famille de noms la plus précise.
    let trouvees = fiches.filter(f => f.noms.has(n));
    if (!trouvees.length) {
      const familles = fiches.flatMap(f => f.code.filter(m => !estChemin(m) && n.startsWith(debutDe(m))).map(m => [debutDe(m).length, f]));
      const max = Math.max(0, ...familles.map(x => x[0]));
      trouvees = familles.filter(x => x[0] === max).map(x => x[1]);
    }
    trouvees.forEach(f => ajouter(f, n));
  }
  for (const c of fichiers) {
    const base = path.posix.basename(c);
    for (const f of fiches) {
      const couvre = f.code.some(m => estChemin(m) && (m.endsWith('/') ? c.startsWith(m) : c === m));
      const cite = /\.(test\.js|mjs|sql)$/.test(base) && f.texte.includes(`${base}\``);
      if (couvre || cite) ajouter(f, base);
    }
  }
  return new Map([...res].sort((a, b) => b[1].length - a[1].length));
}

/* Ce qui a changé depuis la dernière version envoyée (ou depuis `base`). */
export function changements(base) {
  const essais = [() => base && git('rev-parse', '--verify', `${base}^{commit}`), () => git('merge-base', 'HEAD', '@{upstream}'),
    () => git('merge-base', 'HEAD', 'origin/main'), () => git('rev-parse', 'HEAD~1')];
  let depuis = '';
  for (const e of essais) { try { depuis = (e() || '').trim(); } catch { /* référence absente : la suivante */ } if (depuis) break; }
  if (!depuis) return { noms: [], fichiers: [] };
  const fichiers = new Set(git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean)), noms = new Set();
  let decl = null;
  for (const l of git('diff', '-U0', '--no-color', '--no-ext-diff', depuis).split('\n')) {
    const f = l.match(/^(?:\+\+\+ b|--- a)\/(.+)$/), h = l.match(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/);
    if (f) { fichiers.add(f[1]); decl = f[1] === 'app.js' ? declarations(lire('app.js')) : null; }
    if (h && decl) {
      const a = Number(h[1]), b = a + Math.max(1, Number(h[2] ?? 1)) - 1;
      decl.forEach((d, i) => { if (d.ligne <= b && (decl[i + 1]?.ligne ?? Infinity) > a) noms.add(d.nom); });
    }
  }
  return { noms: [...noms], fichiers: [...fichiers] };
}

export function rappel(base) {
  const r = fichesPour(changements(base));
  if (!r.size) return 'aucune fiche concernée par les changements en cours';
  return 'à lire (ou relire) avant d’envoyer :\n' + [...r].map(([f, x]) => `${DOSSIER}/${f} : ${x.slice(0, 4).join(', ')}${x.length > 4 ? ` et ${x.length - 4} autres` : ''}`).join('\n');
}

/* Un bloc : une puce, une ligne de tableau, un point numéroté, un paragraphe. */
export const blocs = texte => texte.replace(/\r\n/g, '\n').split(/^(?=- |\| |\d+\. )|\n\s*\n/m)
  .map(b => b.trim()).filter(b => b && !/^\|(---| Règle \| Source)/.test(b));
export const perdues = (avant, apres) => blocs(avant).filter(b => !apres.includes(b));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = process.argv[2] || '';
  if (arg.startsWith('--depuis=')) {
    const ref = arg.slice(9);
    const avant = ['CLAUDE.md', ...git('ls-tree', '--name-only', ref, `${DOSSIER}/`).split('\n').filter(f => f.endsWith('.md'))].map(f => git('show', `${ref}:${f}`)).join('\n\n');
    const p = perdues(avant, [lire('CLAUDE.md'), ...lireFiches().map(f => f.texte)].join('\n\n'));
    console.log(`${blocs(avant).length} règles et paragraphes dans ${ref}, ${p.length} introuvable(s) mot pour mot`);
    p.forEach(b => console.log(`  · ${b.replace(/\s+/g, ' ').slice(0, 110)}`));
    process.exit(p.length ? 1 : 0);
  } else if (arg && !arg.startsWith('--')) {
    const mot = arg.toLowerCase(), f = lireFiches().map(x => [x.nom, x.texte.toLowerCase().split(mot).length - 1]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
    console.log(f.length ? f.map(([n, k]) => `${DOSSIER}/${n} (${k} fois)`).join('\n') : `aucune fiche ne parle de « ${arg} »`);
  } else console.log(rappel(arg.startsWith('--base=') ? arg.slice(7) : ''));
}
