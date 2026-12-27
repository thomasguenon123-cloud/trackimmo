#!/usr/bin/env node
/* CE QUI MANQUE, SOUS SON VRAI NOM (THO-198, v=142), dans un vrai navigateur, à trois largeurs, sur une base qui garde
   ce qu'on écrit. Un loyer impayé, un payé en partie, un non pointé : l'accueil, le Suivi mensuel, Performance et
   Locataires disent la même chose ; un pointage efface son point ; le 1er janvier n'efface rien.
   Usage : node banc/loyers-dus.mjs [--captures=dossier]. Code 0 si tout passe. */
import { createRequire } from 'node:module';
import path from 'node:path';
import { demarrer } from './serveur.mjs';
import { jeu } from './donnees.mjs';

const captures = (process.argv.find(a => a.startsWith('--captures=')) || '').slice(11);
const { chromium } = createRequire(import.meta.url)('playwright');
const s = await demarrer(), b = await chromium.launch();
const nu = t => String(t).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
let rouges = 0;
await Promise.all([[1280, 900, false], [820, 1180, true], [390, 844, true]].map(async ([width, height, doigt]) => {
  const defauts = [], c = await b.newContext({ viewport: { width, height }, hasTouch: doigt, isMobile: doigt, deviceScaleFactor: captures ? 2 : 1, colorScheme: 'dark' });
  await c.route(u => !u.href.startsWith(s.url), r => r.abort());
  const donnees = jeu({}), T = donnees.tables, loc = T.locataires.find(l => l.id === 'loc-2'), rien = { montant_encaisse: null, charges_encaissees: null, date_encaissement: null };
  const etats = { 10: { statut: 'Impayé', ...rien }, 11: { statut: 'Partiel', montant_encaisse: 400, charges_encaissees: 0 }, 12: { statut: 'En attente', ...rien } };
  Object.assign(T.loyers_mensuels.find(l => l.mois === 2), { statut: 'Payé', montant_encaisse: 830, charges_encaissees: 490 });
  Object.assign(T.loyers_mensuels.find(l => l.mois === 12), { statut: 'Payé', montant_encaisse: 830, charges_encaissees: 490 });
  for (let mois = 1; mois <= 12; mois++) T.loyers_mensuels.push({ id: 'd-' + mois, user_id: 'u1', bien_id: loc.bien_id, locataire_id: loc.id, annee: 2026, mois, loyer_du: 600, charges_dues: 60,
    statut: 'Payé', montant_encaisse: 600, charges_encaissees: 60, date_encaissement: `2026-${String(mois).padStart(2, '0')}-05`, ...etats[mois] });
  await c.addInitScript(d => { window.__BANC = d; }, { ...donnees, vivante: true });
  const p = await c.newPage();
  await p.clock.setFixedTime(new Date('2026-12-27T10:00:00'));
  p.setDefaultTimeout(6000);
  p.on('pageerror', e => defauts.push('erreur de script : ' + e));
  const attendre = (vrai, quoi) => { if (!vrai) defauts.push(quoi); };
  const photo = async (nom, ou) => { if (!captures) return; await p.evaluate(() => document.querySelectorAll('.notif').forEach(n => n.classList.remove('show')));
    if (ou) await ou.first().evaluate(e => scrollTo(0, e.getBoundingClientRect().top + scrollY - 110)); await p.waitForTimeout(400); await p.screenshot({ path: path.join(captures, `dus-${width}-${nom}.png`) }); };
  const deborde = async ou => { const d = await p.evaluate(l => document.documentElement.scrollWidth - l, width); attendre(d <= 0, `${ou} dépasse de ${d} px`); };
  const points = async () => (await p.locator('.sf-alert').allInnerTexts()).map(nu).filter(t => /^\d+ loyers? (payé|échu|impayé|en retard)/.test(t));
  const contient = async (liste, quand) => { const vus = await points();
    for (const [i, motif] of liste.entries()) attendre(motif.test(vus[i] || ''), `${quand}, point ${i + 1} : ${vus[i]}`);
    attendre(vus.length === liste.length, `${quand} : ${vus.join(' | ')}`); };
  const accueil = async () => { await p.evaluate(() => navigate('accueil')); await p.locator('.sf-alert').first().waitFor(); };
  try {
    await p.goto(s.url + '/index.html');
    await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allBiens.length > 0, null, { timeout: 20000 });

    // 1. Trois loyers, trois gestes, chacun sous son nom et avec ce qui manque.
    await accueil();
    await contient([/^1 loyer payé en partie Il manque 260 € pour novembre 2026, charges comprises\. Voir$/, /^1 loyer échu non pointé 660 € attendus pour décembre 2026, charges comprises\. Pointer$/,
      /^1 loyer impayé 660 € non reçus pour octobre 2026, charges comprises\. Voir$/], 'en décembre');
    await photo('1-accueil', p.locator('.acc-sec', { hasText: 'À traiter' })); await deborde('l’accueil');
    const agenda = nu(await p.locator('.sf-agenda').innerText());
    attendre(/Non pointé · échu le 5 déc 660 €/.test(agenda), 'l’agenda : ' + agenda);
    await photo('2-agenda', p.locator('.acc-sec', { hasText: 'Prochaines' }));

    // 2. Les autres pages disent le même total et les mêmes mots.
    await p.evaluate(() => navigate('locataires')); await p.locator('.mfx-relance').waitFor();
    const relance = nu(await p.locator('.mfx-relance').innerText());
    attendre(/1 580 €/.test(relance) && /octobre 2026 \(impayé\), novembre 2026 \(payé en partie\), décembre 2026 \(non pointé\)/.test(relance), 'Locataires : ' + relance);
    attendre(/1 580 € dus · 3 mois échus/.test(nu(await p.locator('#mf-content').innerText())), 'la carte du locataire ne dit pas ce qu’il doit');
    await photo('3-locataires', p.locator('.mfx-relance')); await deborde('Locataires');
    await p.evaluate(() => { mfTab = 'performance'; navigate('module-financier'); }); await p.locator('.mfx-imp').first().waitFor();
    const imp = (await p.locator('.mfx-imp').allInnerTexts()).map(nu);
    attendre(imp.length === 3 && ['Impayé', 'Payé en partie', 'Non pointé'].every((m, i) => imp[i].includes(m)), 'Performance : ' + imp.join(' | '));
    await photo('4-performance', p.locator('.sff-block', { hasText: 'Loyers non soldés' })); await deborde('Performance');

    // 3. Le point mène au Suivi mensuel ; soldé, il disparaît.
    await accueil(); await p.locator('.sf-alert', { hasText: 'payé en partie' }).getByRole('button', { name: 'Voir' }).click();
    await p.locator('.mfx-grille').waitFor();
    attendre(/Loyers échus non soldés · 3 mois, charges comprises 1 580 €/.test(nu(await p.locator('#mf-content').innerText())), 'le Suivi mensuel ne dit pas le même total');
    await photo('5-suivi', p.locator('.sff-block', { hasText: 'Totaux de l' })); await deborde('le Suivi mensuel');
    await p.evaluate(() => mfOpenEncaissementPopup({ clientX: innerWidth / 2, clientY: 300 }, allLoyers.find(l => l.id === 'd-11').bien_id, 11, 2026));
    await p.locator('#mfs-popup').getByText('Payé intégralement').click(); await p.locator('#mfs-popup').getByRole('button', { name: 'Confirmer' }).click();
    await p.locator('#mfs-popup').waitFor({ state: 'detached' });
    await accueil();
    await contient([/^1 loyer échu non pointé 660 €/, /^1 loyer impayé 660 €/], 'novembre soldé');

    // 4. Le 3 janvier, rien n'a disparu, et le bouton ouvre l'année du loyer.
    await p.clock.setFixedTime(new Date('2027-01-03T10:00:00')); await accueil();
    await contient([/^1 loyer échu non pointé 660 € attendus pour décembre 2026/, /^1 loyer impayé 660 € non reçus pour octobre 2026/], 'le 3 janvier');
    await photo('6-janvier', p.locator('.acc-sec', { hasText: 'À traiter' }));
    await p.locator('.sf-alert', { hasText: 'non pointé' }).getByRole('button', { name: 'Pointer' }).click();
    await p.locator('.mfx-grille').waitFor();
    attendre(await p.evaluate(() => mfExercice) === 2026 && await p.locator('.mfx-grille th[title="Décembre 2026"]').count() === 1, 'le bouton ouvre une autre année que celle du loyer');
  } catch (e) { defauts.push('arrêt : ' + String(e.message).split('\n').slice(0, 3).join(' ')); await photo('arret'); }
  console.log(defauts.length ? `✗ ${width} px\n  - ${defauts.join('\n  - ')}` : `✓ ${width} px`);
  rouges += defauts.length; await c.close();
}));
await b.close(); await s.arreter();
process.exit(rouges ? 1 : 0);
