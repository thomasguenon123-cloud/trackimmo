/* SERVEUR DU BANC — sert le dépôt sur 127.0.0.1, sauf :
   · index.html, dont les empreintes `integrity` sont retirées (le faux
     Supabase n'a pas celle du vrai — le navigateur le refuserait, à juste
     titre) ;
   · le supabase.js de vendor/ (supabase-js), remplacé par banc/faux-supabase.js.
   Les autres bibliothèques de vendor/ sont les VRAIES : app.js vérifie leur
   empreinte quand il les charge (SF_BIBLIOS). Usage :
     import { demarrer } from './serveur.mjs'; const s = await demarrer();
     … s.url … ; await s.arreter(); */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RACINE = path.resolve(ICI, '..');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
  '.json': 'application/json', '.ttf': 'font/ttf',
};

export function demarrer({ port = 0 } = {}) {
  const serveur = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://banc');
    let p = decodeURIComponent(u.pathname);
    if (p === '/') p = '/index.html';
    if (/^\/vendor\/supabase-js-[^/]+\/supabase\.js$/.test(p)) {
      res.writeHead(200, { 'content-type': TYPES['.js'] });
      return res.end(fs.readFileSync(path.join(ICI, 'faux-supabase.js')));
    }
    const f = path.join(RACINE, path.normalize(p));
    if (!f.startsWith(RACINE + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      res.writeHead(404); return res.end();
    }
    let corps = fs.readFileSync(f);
    if (p === '/index.html') corps = corps.toString('utf8').replace(/\s+integrity="[^"]*"/g, '');
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    res.end(corps);
  });
  return new Promise(ok => serveur.listen(port, '127.0.0.1', () => ok({
    url: `http://127.0.0.1:${serveur.address().port}`,
    arreter: () => new Promise(r => serveur.close(r)),
  })));
}
