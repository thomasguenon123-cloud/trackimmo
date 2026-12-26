#!/usr/bin/env node
/* UNE DONNÉE SAISIE SE RETROUVE LÀ OÙ ON L'ATTEND (THO-197), dans un vrai navigateur, à trois
   largeurs, sur une base qui garde ce qu'on écrit. Le locataire dont on donne la date d'entrée
   devient « Actif », ses loyers naissent, le comparateur et la simulation prennent son loyer ;
   une échéance cochée a sa suivante, une note ne la remet pas à faire, son rappel se voit à
   l'accueil ; un contact rattaché à une SCI se voit des deux côtés.
   Usage : node banc/suite.mjs [--captures=dossier]. Code 0 si tout passe. */
import { createRequire } from 'node:module';
import path from 'node:path';
import { demarrer } from './serveur.mjs';
import { jeu } from './donnees.mjs';

const captures = (process.argv.find(a => a.startsWith('--captures=')) || '').slice(11);
const { chromium } = createRequire(import.meta.url)('playwright');
const s = await demarrer(), b = await chromium.launch();
let rouges = 0;
await Promise.all([[1280, 900, false], [820, 1180, true], [390, 844, true]].map(async ([width, height, doigt]) => {
  const defauts = [], c = await b.newContext({ viewport: { width, height }, hasTouch: doigt, isMobile: doigt, deviceScaleFactor: captures ? 2 : 1, colorScheme: 'dark' });
  await c.route(u => !u.href.startsWith(s.url), r => r.abort());
  await c.addInitScript(d => { window.__BANC = d; }, { ...jeu({}), vivante: true });
  const p = await c.newPage();
  p.setDefaultTimeout(6000);
  p.on('pageerror', e => defauts.push('erreur de script : ' + e));
  const photo = nom => captures && p.screenshot({ path: path.join(captures, `suite-${width}-${nom}.png`) });
  const attendre = (vrai, quoi) => { if (!vrai) defauts.push(quoi); };
  const lignes = t => p.evaluate(async t => (await db.from(t).select('*')).data, t);
  const deborde = async ou => { const d = await p.evaluate(l => document.documentElement.scrollWidth - l, width); attendre(d <= 0, `${ou} dépasse de ${d} px`); };
  const statut = () => p.evaluate(() => document.querySelector('#loc-statut-radio input:checked').value + '/' + document.querySelector('#loc-statut-radio .active').innerText.trim());
  // Le 11 novembre s'écrit pareil jour d'abord ou mois d'abord. La date se tape au clavier : un champ redessiné, ou un statut qui bouge à chaque chiffre, se verrait.
  const date = async (id, iso) => {
    if (doigt) return p.fill('#' + id, iso);
    await p.focus('#' + id);
    for (const x of iso.split('-').reverse().join('')) { await p.keyboard.press(x); await p.waitForTimeout(30); }
  };
  try {
    await p.goto(s.url + '/index.html');
    await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allLocataires.length > 0, null, { timeout: 20000 });

    // 1. Le locataire.
    await p.evaluate(() => openLocataireModal(null, 'bien-t4'));
    attendre(await statut() === 'Candidat/Candidat', 'une fiche vide n’est pas « Candidat » : ' + await statut());
    await p.fill('#loc-nom', 'Essai');
    await date('loc-date-entree', '2026-11-11');
    attendre(await p.inputValue('#loc-date-entree') === '2026-11-11', 'la date d’entrée se tape mal');
    attendre(await statut() === 'Actif/Actif', 'le statut ne suit pas : ' + await statut());
    attendre(await p.locator('#loc-statut-dit').isVisible(), 'l’écran ne dit pas pourquoi « Actif »');
    await p.locator('#loc-statut-radio').scrollIntoViewIfNeeded();
    await photo('1-statut');
    await p.locator('#loc-statut-radio label', { hasText: 'Candidat' }).click();
    await p.locator('#loc-date-entree').focus(); await p.locator('#loc-nom').focus();
    attendre(await statut() === 'Candidat/Candidat' && !await p.locator('#loc-statut-dit').isVisible(), 'un statut choisi a bougé');
    await p.locator('#loc-statut-radio label', { hasText: 'Actif' }).click();
    await p.fill('#loc-loyer', '1500'); await p.fill('#loc-charges', '100');
    await p.click('#adm-modal-save');
    await p.getByRole('button', { name: 'Oui, déjà encaissés' }).click();
    await p.waitForFunction(() => allLocataires.some(l => l.nom === 'Essai'));
    const loc = (await lignes('locataires')).find(l => l.nom === 'Essai');
    attendre(loc.statut === 'Actif' && (await lignes('loyers_mensuels')).filter(l => l.locataire_id === loc.id).length === 2, 'les loyers de novembre et décembre manquent');

    // 2. Son loyer remplace l'estimé.
    await p.evaluate(() => sfOuvrirFiche('bien-t4', 'finances'));
    await p.locator('#sfcf-loyer_nu').scrollIntoViewIfNeeded();
    attendre(/^1\s?500$/.test(await p.inputValue('#sfcf-loyer_nu')), 'le comparateur garde ' + await p.inputValue('#sfcf-loyer_nu'));
    await photo('2-comparateur'); await deborde('la fiche');
    const pre = await p.evaluate(async () => (await sfsPreremplir('bien-t4')).s.loyer_exige_banque);
    attendre(pre === 1500, 'la simulation propose ' + pre);

    // 3. L'échéance : son rappel, sa suivante, sa note. (Au banc : le 20 décembre 2026, rappel 15 jours.)
    await p.evaluate(() => { allEcheances[0].date_echeance = sfAujourdhuiIso(); navigate('accueil'); });
    await p.getByText('Assemblée générale annuelle').first().waitFor();
    attendre(await p.evaluate(() => sfPointsAttention().some(x => x.titre === 'Assemblée générale annuelle')), 'le rappel ne se voit pas à l’accueil');
    await p.getByText('Assemblée générale annuelle').first().scrollIntoViewIfNeeded();
    await photo('3-accueil'); await deborde('l’accueil');
    await p.evaluate(() => sfAllerEcheances());
    await p.locator('.ech-check').first().click();
    await p.waitForFunction(() => document.querySelectorAll('.ech-item').length === 2);
    await photo('4-echeances'); await deborde('les échéances');
    await p.locator('.ech-item-done').click();
    await p.fill('#ech-notes', 'Fait chez le notaire');
    await p.click('#adm-modal-save');
    await p.waitForFunction(() => allEcheances.some(e => e.notes === 'Fait chez le notaire'));
    const ech = await lignes('sci_echeances');
    attendre(ech.length === 2 && ech.find(e => e.id === 'ech-1').est_faite === true, 'une note a changé « faite », ou ajouté une échéance');
    attendre(ech.find(e => e.id !== 'ech-1')?.date_echeance === '2027-12-20', 'la suivante est mal datée');

    // 4. Le contact et sa SCI.
    await p.evaluate(() => switchAdminTab('annuaire'));
    await p.locator('.contact-card').click();
    await p.locator('.ct-sci-case').check();
    await p.click('#adm-modal-save');
    await p.locator('.contact-card', { hasText: 'SCI Exemple' }).waitFor();
    await photo('5-annuaire'); await deborde('l’annuaire');
    await p.evaluate(() => switchAdminTab('sci'));
    attendre(await p.locator('.sci-card', { hasText: 'Notaire · Lou Durand' }).count() === 1, 'la SCI ne montre pas son contact');
    await photo('6-sci'); await deborde('les SCI');
  } catch (e) { defauts.push('interrompu : ' + String(e.message).split('\n').slice(0, 3).join(' ')); await photo('echec'); }
  console.log(`${width} px : ${defauts.length ? 'ROUGE\n  - ' + defauts.join('\n  - ') : 'vert'}`);
  rouges += defauts.length; await c.close();
}));
await b.close(); await s.arreter();
process.exit(rouges ? 1 : 0);
