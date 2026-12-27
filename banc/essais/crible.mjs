/* LES SCÉNARIOS DU CRIBLE (THO-197, 26/12/2026) : chaque constat du ticket, rejoué dans un vrai Chromium
   sur une base fictive qui garde ce qu'on écrit. Le numéro est celui du constat dans Linear.
   Il MONTRE, il ne juge pas : la sortie dit ce que l'écran et la base contiennent après le geste. Quand un
   point est corrigé, son scénario devient un vrai test (test/) ou un banc, validé par mutation, et sort d'ici.
   Corrigés, donc sortis d'ici : 2, 3, 5 à 9 (v=132, test/donnees-qui-suivent.test.js), 1 et 4 (v=133,
   test/achat-et-charges.test.js), à l'écran dans banc/suite.mjs ; 10 à 16 (v=135, test/deja-su.test.js), à
   l'écran dans banc/deja-su.mjs ; 17 à 21 (v=137, test/suite-du-geste.test.js), à l'écran dans
   banc/suite-du-geste.mjs. Le 27/12, un premier regard sur les GESTES (banc/essais/qui-ecrit.mjs dit qui écrit
   quoi) en a donné trois autres, sur les loyers : 23 à 25, ci-dessous, pas corrigés.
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
const QUAND = { 23: '2027-01-03T10:00:00', 24: '2026-12-27T10:00:00', 25: '2026-12-27T10:00:00' };
const S = {
 '23 au 1er janvier, les loyers de l annee sont a generer a la main': `
   sfAllerPointer(); await att(300);
   return { lignes2027: allLoyers.filter(l => l.annee === 2027).length, bouton: [...document.querySelectorAll('#content button')].map(b => b.innerText.trim()).filter(x => /énérer/.test(x)), cases: document.querySelectorAll('[title*="ligne à générer"]').length };`,
 '24 mois sans ligne : un geste a l accueil, deux au Suivi mensuel': `
   const loc = allLocataires.find(l => l.statut === 'Actif' && l.bien_id), i = allLoyers.findIndex(l => l.bien_id === loc.bien_id && l.mois === 12 && l.annee === 2026);
   if (i >= 0) { await db.from('loyers_mensuels').delete().eq('id', allLoyers[i].id); allLoyers.splice(i, 1); }
   await mfCreateLoyerLine(loc.bien_id, loc.id, 12, 2026); return { apres_le_premier_geste: mfFindLoyer(loc.bien_id, 12, 2026)?.statut };`,
 '25 cocher puis decocher un loyer paye en partie efface ce qui etait recu': `
   const l = allLoyers.find(x => x.loyer_du > 0 && x.annee === 2026), avant = { statut: 'Partiel', montant_encaisse: 400, charges_encaissees: 0, date_encaissement: '2026-12-05' };
   await db.from('loyers_mensuels').update(avant).eq('id', l.id); Object.assign(l, avant);
   for (const _ of [1, 2]) await sfPointerLoyer(l.bien_id, l.mois, l.annee, null);
   return { avant: ['Partiel', 400], apres: [l.statut, l.montant_encaisse, l.date_encaissement] };`,
};
const s = await demarrer(), n = await chromium.launch(), f = process.argv[2];
await Promise.all(Object.entries(S).filter(([k]) => !f || f.split(',').some(x => k.startsWith(x + ' '))).map(async ([k, code]) => {
  const c = await n.newContext({ viewport: { width: 1280, height: 900 } }), p = await c.newPage(), err = [];
  p.on('pageerror', e => err.push(e.message.slice(0, 140)));
  await p.route(u => !u.href.startsWith(s.url + '/'), r => r.abort());
  if (QUAND[parseInt(k)]) await p.clock.setFixedTime(new Date(QUAND[parseInt(k)]));
  await p.addInitScript(d => { window.__BANC = d; }, { ...jeu(), vivante: true });
  await p.goto(s.url + '/index.html'); await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allBiens.length > 0);
  let r; try { r = await Promise.race([p.evaluate(`(async()=>{${aide}\n${code}})()`), new Promise((_, x) => setTimeout(() => x(new Error('délai dépassé')), 14000))]); } catch (e) { r = 'ECHEC ' + String(e.message).slice(0, 220); }
  console.log(`\n## ${k}\n${JSON.stringify(r)}${err.length ? '\nERR ' + err.join(' ; ') : ''}`); await c.close();
}));
await n.close(); await s.arreter();
