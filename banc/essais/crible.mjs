/* LES SCÉNARIOS DU CRIBLE (THO-197, 26/12/2026) : chaque constat du ticket, rejoué dans un vrai Chromium
   sur une base fictive qui garde ce qu'on écrit. Le numéro est celui du constat dans Linear.
   Il MONTRE, il ne juge pas : la sortie dit ce que l'écran et la base contiennent après le geste. Quand un
   point est corrigé, son scénario devient un vrai test (test/) ou un banc, validé par mutation, et sort d'ici.
   Corrigés, donc sortis d'ici : 2, 3, 5 à 9 (v=132, test/donnees-qui-suivent.test.js), 1 et 4 (v=133,
   test/achat-et-charges.test.js), à l'écran dans banc/suite.mjs ; 10 à 16 (v=135, test/deja-su.test.js), à
   l'écran dans banc/deja-su.mjs ; 17 à 21 (v=137, test/suite-du-geste.test.js), à l'écran dans
   banc/suite-du-geste.mjs ; 23 à 26 et 28 à 31, sur les gestes des loyers (v=144, test/gestes-loyers.test.js), à
   l'écran dans banc/gestes-loyers.mjs. Reste le 27, trouvé avec eux le 27/12 (banc/essais/qui-ecrit.mjs dit qui écrit quoi) :
   la décision est à Thomas (THO-199).
   Usage : node banc/essais/crible.mjs [numéros séparés par des virgules], par exemple 27 */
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
const QUAND = { 27: '2026-06-20T10:00:00' };
const S = {
 '27 corriger le loyer dans la fiche ne corrige pas les loyers deja inscrits': `
   const loc = allLocataires.find(l => l.statut === 'Actif' && l.bien_id), lignes = () => allLoyers.filter(l => l.locataire_id === loc.id && l.annee === 2026 && l.mois >= 6).map(l => [l.mois, l.statut, l.loyer_du, l.charges_dues]);
   const avant = [loc.loyer_bail_hc, loc.charges_bail], l0 = lignes();
   openLocataireModal(loc.id); await att(300);
   mets('loc-loyer', String((loc.loyer_bail_hc || 0) + 100)); mets('loc-charges', String((loc.charges_bail || 0) + 30));
   saveLocataire(); await att(900);
   const n = allLocataires.find(l => l.id === loc.id);
   return { bail_avant: avant, bail_apres: [n.loyer_bail_hc, n.charges_bail], lignes_avant: l0, lignes_apres: lignes(), dit: notifs };`,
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
