/* LES SCÉNARIOS DU CRIBLE (THO-197, 26/12/2026) : chaque constat du ticket, rejoué dans un vrai Chromium
   sur une base fictive qui garde ce qu'on écrit. Le numéro est celui du constat dans Linear.
   Il MONTRE, il ne juge pas : la sortie dit ce que l'écran et la base contiennent après le geste. Quand un
   point est corrigé, son scénario devient un vrai test (test/) ou un banc, validé par mutation, et sort d'ici.
   Corrigés, donc sortis d'ici : 2, 3, 5 à 9 (v=132, test/donnees-qui-suivent.test.js), 1 et 4 (v=133,
   test/achat-et-charges.test.js), à l'écran dans banc/suite.mjs ; 10 à 16 (v=135, test/deja-su.test.js), à
   l'écran dans banc/deja-su.mjs. Pas de scénario pour 21 : il se lit dans test/carte-donnees.test.js.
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
const S = {
 '20 copropriété : par mois, par an': `const b=allBiens.find(x=>x.id==='bien-long'); sfOuvrirFiche('bien-long','finances'); await att(600); const s=document.querySelector('[data-field="charge_copro"]'); const bloc=s?.closest('.sff-block,section,.bd-carte')?.innerText.replace(/\\s+/g,' ').slice(0,200); s?.click(); await att(300); const inp=document.querySelector('[data-field="charge_copro"] input, input.ie-input, .ie input'); const enLigne=inp?{valeur:inp.value, aide:inp.getAttribute('aria-label')||inp.title||''}:null; navigate('nouveau', b); await att(700); let f=document.getElementById('f-copro'); if(!f||!f.value){ await renderNouveau(document.getElementById('content'), b); await att(500); f=document.getElementById('f-copro'); } return {enBase:b.charge_copro, bloc, enLigne, formulaire:f?.value, page:currentPage, libelle:f&&(f.labels?.[0]?.innerText||f.getAttribute('aria-label'))}`,
 '19 achat : écart de mensualité': `await bdDemarrerAcquisition('bien-long'); await att(500); return {dit:/tant que la fiche n.est pas mise à jour/.test(txt('.bd-acq')), boutons:[...document.querySelectorAll('.bd-acq button, .bd-acq a')].map(b=>b.innerText.trim())}`,
 '18 échange « Offre envoyée »': `const b=allBiens.find(x=>x.id==='bien-1')||allBiens.find(x=>!['Acheté'].includes(x.statut)&&x.id!=='bien-long'); sfOuvrirFiche(b.id,'nego'); await att(400); const s0=b.statut; await openActionModal(b.id); await att(300); mets('act-type','Offre envoyée'); const c=document.querySelector('#modal-detail textarea, .modal textarea, textarea[placeholder^="Détails"]'); if(c) c.value='Offre à 150 000 euros'; await saveAction(b.id); await att(600);
   return {avant:s0, apres:allBiens.find(x=>x.id===b.id).statut, actions:(await lis('actions',x=>x.bien_id===b.id)).map(x=>x.type_action), statuts:TI_BIENS.STATUTS_SAISISSABLES, notifs}`,
 '18b visite : « Abandonner »': `sfcOuvrir({bienId:'bien-long',mode:'saisie'}); await att(600); const b=[...document.querySelectorAll('.sf-choix button')].find(x=>/Abandonner/.test(x.innerText)); b.click(); const t=[...document.querySelectorAll('input.sf-montant, input[inputmode=decimal]')].filter(e=>e.checkVisibility())[0]; if(t){t.value='25 000'; t.dispatchEvent(new Event('input',{bubbles:true}));} await saveVisite(); await att(800); const x=allBiens.find(x=>x.id==='bien-long'); return {statut:x.statut, travauxFiche:x.travaux, ecran:txt('#content').slice(0,420), notifs}`,
 '17 achat, « En créer une »': `allSCI=[]; await bdDemarrerAcquisition('bien-long'); bdAcqVersGestion(); await att(200); allSCI=[]; bdAcqSetDetention('sci'); await att(200); const l=document.querySelector('.bd-acq__lien'); const dit=l?.closest('p')?.innerText; l?.click(); await att(700); return {dit, page:currentPage, fenetre:!!document.querySelector('.bd-acq')?.checkVisibility(), acquisitionGardee:!!(typeof bdAcq!=='undefined'&&bdAcq), ecran:txt('#content').slice(0,160)}`,
};
const s = await demarrer(), n = await chromium.launch(), f = process.argv[2];
await Promise.all(Object.entries(S).filter(([k]) => !f || f.split(',').some(x => k.startsWith(x + ' '))).map(async ([k, code]) => {
  const c = await n.newContext({ viewport: { width: 1280, height: 900 } }), p = await c.newPage(), err = [];
  p.on('pageerror', e => err.push(e.message.slice(0, 140)));
  await p.route(u => !u.href.startsWith(s.url + '/'), r => r.abort());
  await p.addInitScript(d => { window.__BANC = d; }, { ...jeu(), vivante: true });
  await p.goto(s.url + '/index.html'); await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allBiens.length > 0);
  let r; try { r = await Promise.race([p.evaluate(`(async()=>{${aide}\n${code}})()`), new Promise((_, x) => setTimeout(() => x(new Error('délai dépassé')), 14000))]); } catch (e) { r = 'ECHEC ' + String(e.message).slice(0, 220); }
  console.log(`\n## ${k}\n${JSON.stringify(r)}${err.length ? '\nERR ' + err.join(' ; ') : ''}`); await c.close();
}));
await n.close(); await s.arreter();
