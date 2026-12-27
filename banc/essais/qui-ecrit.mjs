/* QUI ÉCRIT QUOI (THO-197, 27/12/2026) : pour chaque table, les fonctions d'app.js qui y écrivent. Deux fonctions
   qui écrivent la même donnée sont deux gestes à comparer à l'écran : même résultat, même nombre d'appuis ?
   Il MONTRE, il ne juge pas : plusieurs chemins sont souvent voulus. Usage : node banc/essais/qui-ecrit.mjs [table] */
import fs from 'node:fs';
const net = fs.readFileSync(new URL('../../app.js', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/(^|[\s;{}(),])\/\/[^\n]*/gm, '$1');
const T = {}; let fn = '(hors fonction)';
for (const m of net.matchAll(/^(?:async )?function (\w+)|\.from\(\s*['"`](\w+)['"`]\s*\)\s*\.\s*(insert|update|upsert|delete)\s*\(/gm)) {
  if (m[1]) { fn = m[1]; continue; }
  ((T[m[2]] ??= {})[m[3]] ??= new Set()).add(fn);
}
for (const t of Object.keys(T).sort().filter(x => !process.argv[2] || x === process.argv[2]))
  console.log(t + '\n' + Object.entries(T[t]).map(([o, f]) => `  ${o} : ${[...f].join(', ')}`).join('\n'));
