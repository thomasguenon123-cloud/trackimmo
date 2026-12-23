#!/usr/bin/env node
/* GARDE DE CLAUDE CODE AVANT UN COMMIT OU UN PUSH (crochet PreToolUse, voir
   .claude/settings.json). Claude Code lui passe sur l'entrée standard la
   commande Bash qu'il s'apprête à lancer :
   · `git commit …` → node scripts/verifier.mjs --rapide (tests + version, ~3 s) ;
   · `git push …`   → node scripts/verifier.mjs (+ variables indéfinies, ~5 s).
   Un échec BLOQUE la commande (code 2) et renvoie le détail à Claude, qui doit
   corriger avant de recommencer. Toute autre commande passe sans rien lancer.
   Une erreur de la garde elle-même ne bloque rien (code 0) : elle ne doit
   jamais empêcher de travailler pour une raison qui n'est pas un défaut. */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = process.env.CLAUDE_PROJECT_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let entree = '';
process.stdin.on('data', d => { entree += d; });
process.stdin.on('end', () => {
  let commande = '';
  try { commande = String(JSON.parse(entree)?.tool_input?.command || ''); } catch { process.exit(0); }
  // « git … push » ou « git … commit », même après -C, -c ou un && : chaque
  // morceau de la ligne est examiné.
  const morceaux = commande.split(/&&|\|\||;|\n/);
  const veut = cle => morceaux.some(m => new RegExp(`(^|\\s)git(\\s+-[Cc]\\s+\\S+|\\s+--?[\\w-]+(=\\S+)?)*\\s+${cle}(\\s|$)`).test(m.trim()));
  const push = veut('push'), commit = veut('commit');
  if (!push && !commit) process.exit(0);
  const r = spawnSync(process.execPath, [path.join(RACINE, 'scripts', 'verifier.mjs'), ...(push ? [] : ['--rapide'])],
    { cwd: RACINE, encoding: 'utf8', timeout: 110000 });
  if (r.error) process.exit(0);
  if (r.status === 0) process.exit(0);
  process.stderr.write(`${push ? 'Push' : 'Commit'} bloqué : la vérification avant livraison a échoué (node scripts/verifier.mjs).\n` +
    `Corriger, puis relancer la commande.\n\n${(r.stdout || '') + (r.stderr || '')}`);
  process.exit(2);
});
