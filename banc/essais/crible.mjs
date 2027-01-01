/* LES SCÉNARIOS DU CRIBLE (THO-197, 26/12/2026) : chaque constat du ticket, rejoué dans un vrai Chromium
   sur une base fictive qui garde ce qu'on écrit. Le numéro est celui du constat dans Linear.
   Il MONTRE, il ne juge pas : la sortie dit ce que l'écran et la base contiennent après le geste. Quand un
   point est corrigé, son scénario devient un vrai test (test/) ou un banc, validé par mutation, et sort d'ici.
   Corrigés, donc sortis d'ici : 2, 3, 5 à 9 (v=132, test/donnees-qui-suivent.test.js), 1 et 4 (v=133,
   test/achat-et-charges.test.js), à l'écran dans banc/suite.mjs ; 10 à 16 (v=135, test/deja-su.test.js), à
   l'écran dans banc/deja-su.mjs ; 17 à 21 (v=137, test/suite-du-geste.test.js), à l'écran dans
   banc/suite-du-geste.mjs ; 23 à 31, sur les gestes des loyers (v=144 et v=145, test/gestes-loyers.test.js), à l'écran
   dans banc/gestes-loyers.mjs ; 32 à 36, sur les gestes des locataires (v=147, test/gestes-locataires.test.js), à l'écran dans
   banc/gestes-locataires.mjs. Vide aujourd'hui : il attend les gestes sur les biens et les bilans (banc/essais/qui-ecrit.mjs dit
   qui écrit quoi).
   Usage : node banc/essais/crible.mjs [numéros séparés par des virgules], par exemple 17,18b */
import { createRequire } from 'node:module';
import { demarrer } from '../serveur.mjs';
import { jeu } from '../donnees.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const aide = `
 window.att = ms => new Promise(r => setTimeout(r, ms));
 window.v = id => { const e = document.getElementById(id); return e ? (e.type==='checkbox'?e.checked:e.value) : '(absent)'; };
 window.mets = (id, x) => { const e = document.getElementById(id); if(!e) return id+' absent'; e.value = x; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); return e.value; };
 window.lis = async (t, f) => { const r = await db.from(t).select('*'); return (r.data||[]).filter(f||(()=>true)); };
 window.notifs = []; const _n = window.showNotif; window.showNotif = (...a) => { notifs.push(String(a[0]).slice(0,170)); return _n && _n(...a); };
 window.txt = (sel) => (document.querySelector(sel)?.innerText||'').replace(/\\s+/g,' ').slice(0, 700);
`;
// Un scénario : 'numéro et titre': `code joué dans la page, qui rend ce qu'il a vu`. Sa date, s'il en faut une : QUAND.
const QUAND = {};
const S = {
};
const s = await demarrer(), n = await chromium.launch(), f = process.argv[2];
await Promise.all(Object.entries(S).filter(([k]) => !f || f.split(',').some(x => k.startsWith(x + ' '))).map(async ([k, code]) => {
  const c = await n.newContext({ viewport: { width: 1280, height: 900 } }), p = await c.newPage(), err = [];
  p.on('pageerror', e => err.push(e.message.slice(0, 140)));
  await p.route(u => !u.href.startsWith(s.url + '/'), r => r.abort());
  if (QUAND[parseInt(k)]) await p.clock.setFixedTime(new Date(QUAND[parseInt(k)]));
  await p.addInitScript(d => { window.__BANC = d; }, { ...jeu(), vivante: true });
  await p.goto(s.url + '/index.html'); await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allBiens.length > 0);
  let r, garde; try { r = await Promise.race([p.evaluate(`(async()=>{${aide}\n${code}})()`), new Promise((_, x) => { garde = setTimeout(() => x(new Error('délai dépassé')), 14000); })]); } catch (e) { r = 'ECHEC ' + String(e.message).slice(0, 220); }
  clearTimeout(garde);   // sans quoi le programme attend ces quatorze secondes après le dernier scénario
  console.log(`\n## ${k}\n${JSON.stringify(r)}${err.length ? '\nERR ' + err.join(' ; ') : ''}`); await c.close();
}));
await n.close(); await s.arreter();
