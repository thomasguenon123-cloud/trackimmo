/* LES SCÉNARIOS DU CRIBLE (THO-197, 26/12/2026) : chaque constat du ticket, rejoué dans un vrai Chromium
   sur une base fictive qui garde ce qu'on écrit. Le numéro est celui du constat dans Linear.
   Il MONTRE, il ne juge pas : la sortie dit ce que l'écran et la base contiennent après le geste. Quand un
   point est corrigé, son scénario devient un vrai test (test/) ou un banc, validé par mutation, et sort d'ici.
   Corrigés, donc sortis d'ici : 2, 3, 5 à 9 (v=132, test/donnees-qui-suivent.test.js), 1 et 4 (v=133,
   test/achat-et-charges.test.js), à l'écran dans banc/suite.mjs ; 10 à 16 (v=135, test/deja-su.test.js), à
   l'écran dans banc/deja-su.mjs ; 17 à 21 (v=137, test/suite-du-geste.test.js), à l'écran dans
   banc/suite-du-geste.mjs. Le 27/12, un premier regard sur les GESTES (banc/essais/qui-ecrit.mjs dit qui écrit
   quoi) en a donné neuf autres, sur les loyers : 23 à 31, ci-dessous, pas corrigés (THO-199, où la conception est écrite).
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
const QUAND = { 23: '2027-01-03T10:00:00', 24: '2026-12-27T10:00:00', 25: '2026-12-27T10:00:00', 26: '2026-12-27T10:00:00',
  27: '2026-06-20T10:00:00', 28: '2026-12-27T10:00:00', 29: '2026-03-20T10:00:00', 30: '2026-12-27T10:00:00', 31: '2026-12-27T10:00:00' };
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
 '26 en decembre, l echeancier des Locataires dit qu il n y a rien en janvier': `
   navigate('locataires'); for (let i = 0; i < 40 && !document.querySelector('.mfk-board, .mfp-mois'); i++) await att(100);
   const colonnes = [...document.querySelectorAll('.mfp-mois')].map(c => c.innerText.replace(/\\s+/g, ' ').slice(0, 90));
   return { echeancier: colonnes, agenda: sfLoyersAttendus().map(a => [a.mois, a.annee, a.montant]) };`,
 '27 corriger le loyer dans la fiche ne corrige pas les loyers deja inscrits': `
   const loc = allLocataires.find(l => l.statut === 'Actif' && l.bien_id), lignes = () => allLoyers.filter(l => l.locataire_id === loc.id && l.annee === 2026 && l.mois >= 6).map(l => [l.mois, l.statut, l.loyer_du, l.charges_dues]);
   const avant = [loc.loyer_bail_hc, loc.charges_bail], l0 = lignes();
   openLocataireModal(loc.id); await att(300);
   mets('loc-loyer', String((loc.loyer_bail_hc || 0) + 100)); mets('loc-charges', String((loc.charges_bail || 0) + 30));
   saveLocataire(); await att(900);
   const n = allLocataires.find(l => l.id === loc.id);
   return { bail_avant: avant, bail_apres: [n.loyer_bail_hc, n.charges_bail], lignes_avant: l0, lignes_apres: lignes(), dit: notifs };`,
 '28 un candidat avec une date d entree se voit reclamer un loyer': `
   const libre = allBiens.find(b => b.statut === 'Acheté' && !sfLocataireEnPlace(b.id));
   allLocataires.push({ id: 'cand', nom: 'Essai', prenom: 'Candidat', bien_id: libre.id, statut: 'Candidat', date_entree: '2026-12-01', loyer_bail_hc: 640, charges_bail: 40, jour_paiement: 5 });
   return { dus: sfLoyersDus().filter(x => x.locataire?.id === 'cand').map(x => [x.mois, x.annee, x.reste, x.mot]), accueil: sfPointsLoyers().map(p => p.titre) };`,
 '29 un bien loue depuis 2024, inscrit cette annee, compte comme vide avant janvier': `
   const loc = allLocataires.find(l => l.statut === 'Actif' && l.bien_id); loc.date_entree = '2024-01-01';
   allBiens.splice(0, allBiens.length, allBiens.find(b => b.id === loc.bien_id)); allBiens[0].date_achat = null;
   for (const l of allLoyers) await db.from('loyers_mensuels').delete().eq('id', l.id);
   allLoyers.splice(0, allLoyers.length); await autoGenerateLoyers(loc, 'Payé'); navigate('accueil'); await att(300);
   const carte = [...document.querySelectorAll('#content .acc-kpis > *')].map(x => x.innerText.replace(/\\s+/g, ' ')).filter(x => /lou|occup|%/i.test(x));
   return { lignes: allLoyers.length, carte };`,
 '30 pointer un seul mois d une annee jamais suivie fait reclamer les autres': `
   const loc = allLocataires.find(l => l.statut === 'Actif' && l.bien_id); loc.date_entree = '2024-01-01';
   const b = allBiens.find(x => x.id === loc.bien_id); b.date_achat = null;
   for (let i = allLoyers.length - 1; i >= 0; i--) if (allLoyers[i].bien_id === b.id && allLoyers[i].annee < 2026) allLoyers.splice(i, 1);
   const dus = () => sfLoyersDus().filter(x => x.bien.id === b.id && x.annee === 2025).length, avant = dus();
   await sfPointerLoyer(b.id, 3, 2025, null);
   return { dus_2025_avant: avant, dus_2025_apres: dus(), accueil: sfPointsLoyers().map(p => p.titre) };`,
 '31 un locataire « Sorti » sans date de sortie doit un loyer tous les mois': `
   const loc = allLocataires.find(l => l.statut === 'Actif' && l.bien_id);
   openLocataireModal(loc.id); await att(300);
   const radios = [...document.querySelectorAll('input[name="loc-statut"]')], choix = radios.filter(r => !r.disabled).map(r => r.value);
   radios.find(r => r.value === 'Sorti').click(); mets('loc-date-sortie', '');
   saveLocataire(); await att(900);
   const n = allLocataires.find(l => l.id === loc.id);
   return { statuts_proposes: choix, fiche: [n.statut, n.date_sortie], dus: sfLoyersDus().filter(x => x.locataire?.id === loc.id).map(x => [x.mois, x.annee, x.mot]), dit: notifs };`,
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
