#!/usr/bin/env node
/* LA VÉRIFICATION AVANT LIVRAISON — une seule commande, la même partout :
   avant chaque push (garde de Claude Code, scripts/garde-push.mjs), sur
   chaque branche et chaque PR (workflow « Vérification »), et avant chaque
   publication (workflow « Publication »).

     node scripts/verifier.mjs            tests + version + variables indéfinies
     node scripts/verifier.mjs --rapide   tests + version (avant un push : ~3 s)
     node scripts/verifier.mjs --banc     + banc d'essai (écrans réels, 3 largeurs, textes piégés)
     options : --base=<ref git>  (défaut : origin/main, sinon le commit précédent)

   Chaque étape dit ce qu'elle a vérifié et ce qui est cassé. Code de sortie :
   0 si tout passe, 1 sinon. Les règles viennent de CLAUDE.md (Méthode de
   travail 1, 3, 4) et de docs/consignes/tests.md (ESLint no-undef, banc). */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rappel } from './consignes.mjs';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const ESLINT_VERSION = '10.1.0';
const resultats = [];
const etape = (nom, fn) => {
  const t0 = Date.now();
  let ok, detail;
  try { [ok, detail] = fn(); } catch (e) { ok = false; detail = String(e.message || e).split('\n').slice(0, 12).join('\n'); }
  resultats.push({ nom, ok, detail, ms: Date.now() - t0 });
  console.log(`${ok ? '✓' : '✗'} ${nom} (${((Date.now() - t0) / 1000).toFixed(1)} s)${detail ? '\n    ' + String(detail).replace(/\n/g, '\n    ') : ''}`);
};
const git = (...a) => execFileSync('git', a, { cwd: RACINE, encoding: 'utf8' }).trim();

// ── 1. Les tests ──────────────────────────────────────────────────────────
etape('npm test', () => {
  // `npm test` lui-même : la commande des tests reste écrite une fois (package.json).
  const r = spawnSync('npm', ['test', '--silent'], { cwd: RACINE, encoding: 'utf8' });
  const n = (cle) => (r.stdout.match(new RegExp(`^# ${cle} (\\d+)`, 'm')) || [])[1];
  const tombes = r.stdout.split('\n').filter(l => /^not ok /.test(l)).slice(0, 10).join('\n');
  return [r.status === 0, `${n('pass') ?? '?'} réussis, ${n('fail') ?? '?'} en échec${tombes ? '\n' + tombes : ''}`];
});

// ── 2. La version (CLAUDE.md, méthode 1) ─────────────────────────────────
// Un changement d'app.js ou d'une feuille sans nouvelle ?v= : le navigateur
// mêle nouvel HTML et anciens fichiers. Et toutes les ?v= disent la même.
etape('version ?v= d’index.html', () => {
  const versions = html => [...html.matchAll(/\?v=(\d+)/g)].map(m => Number(m[1]));
  const ici = versions(fs.readFileSync(path.join(RACINE, 'index.html'), 'utf8'));
  const uniques = [...new Set(ici)];
  if (uniques.length !== 1) return [false, `plusieurs versions dans index.html : ${uniques.join(', ')}`];
  let base = args.base;
  if (!base) {
    try { git('rev-parse', '--verify', '--quiet', 'origin/main'); base = 'origin/main'; } catch { base = 'HEAD~1'; }
  }
  let fusion;
  try { fusion = git('merge-base', 'HEAD', base); } catch { return [true, `v=${uniques[0]} (aucune base « ${base} » lisible : comparaison sautée)`]; }
  const changes = git('diff', '--name-only', fusion).split('\n').filter(Boolean);
  const touche = changes.filter(f => f === 'app.js' || /^[^/]+\.css$/.test(f));
  if (!touche.length) return [true, `v=${uniques[0]} ; ni app.js ni feuille changés depuis ${base}`];
  let avant;
  try { avant = Math.max(...versions(git('show', `${fusion}:index.html`))); } catch { return [true, `v=${uniques[0]} (index.html absent de la base)`]; }
  return uniques[0] > avant
    ? [true, `v=${avant} → v=${uniques[0]} (${touche.join(', ')} changé)`]
    : [false, `${touche.join(', ')} changé depuis ${base}, mais index.html reste en v=${uniques[0]} : passer à v=${avant + 1}`];
});

// ── Les fiches de consignes concernées : un rappel, jamais un refus ───────
etape('consignes concernées (rappel)', () => {
  try { return [true, rappel(args.base)]; } catch (e) { return [true, `rappel impossible : ${String(e.message || e).split('\n')[0]}`]; }
});

// ── 3. Les variables indéfinies (docs/consignes/tests.md : ESLint no-undef) ─
// Toujours avec un TÉMOIN : ESLint 10 a perdu le format « unix », et un
// format absent donnait « 0 erreur » sans rien avoir lu.
if (!args.rapide) etape('variables indéfinies (ESLint no-undef, avec témoin)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-eslint-'));
  try {
    const globales = JSON.parse(fs.readFileSync(path.join(RACINE, 'scripts', 'globales-navigateur.json'), 'utf8'));
    for (const n of ['supabase', 'Chart', 'pdfjsLib', 'html2canvas', 'jspdf', 'PDFLib']) globales.push(n);
    fs.writeFileSync(path.join(tmp, 'eslint.config.mjs'),
      `export default [{ files: ['*.js'], languageOptions: { ecmaVersion: 2024, sourceType: 'script', globals: ${JSON.stringify(Object.fromEntries(globales.map(g => [g, 'readonly'])))} }, rules: { 'no-undef': 'error' } }];\n`);
    const src = fs.readFileSync(path.join(RACINE, 'app.js'), 'utf8');
    fs.writeFileSync(path.join(tmp, 'app.js'), src);
    fs.writeFileSync(path.join(tmp, 'temoin.js'), src + '\nfunction sfTemoinDuVerificateur() { return variableIndefinieDuTemoin; }\n');
    const local = '/opt/node-tools/node_modules/.bin/eslint';
    const cmd = fs.existsSync(local) ? [local] : ['npx', '--yes', `eslint@${ESLINT_VERSION}`];
    const lancer = f => spawnSync(cmd[0], [...cmd.slice(1), '--no-config-lookup', '-c', 'eslint.config.mjs', f], { cwd: tmp, encoding: 'utf8' });
    const indefinies = r => [...(r.stdout || '').matchAll(/^\s*(\d+):\d+\s+error\s+'([^']+)' is not defined\s+no-undef/gm)].map(m => `app.js:${m[1]} ${m[2]}`);
    const temoin = indefinies(lancer('temoin.js'));
    if (!temoin.some(t => t.endsWith('variableIndefinieDuTemoin'))) {
      return [false, `le témoin n'est pas vu : ESLint n'a rien lu (${(lancer('temoin.js').stderr || '').split('\n')[0]})`];
    }
    const trouvees = indefinies(lancer('app.js'));
    return [trouvees.length === 0, trouvees.length ? trouvees.slice(0, 15).join('\n') : 'aucune ; le témoin planté est bien vu'];
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

// ── 4. Le banc d'essai (écrans réels) ─────────────────────────────────────
for (const options of args.banc ? [[], ['--piege']] : []) etape(`banc d’essai (écrans, 3 largeurs${options.length ? ', textes piégés' : ''})`, () => {
  const r = spawnSync(process.execPath, [path.join(RACINE, 'banc', 'banc.mjs'), ...options], { cwd: RACINE, encoding: 'utf8' });
  return [r.status === 0, ((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(0, 20).join('\n')];
});

const ko = resultats.filter(r => !r.ok);
console.log(ko.length ? `\n${ko.length} vérification(s) en échec : rien ne doit partir.` : '\nTout est vert.');
process.exit(ko.length ? 1 : 0);
