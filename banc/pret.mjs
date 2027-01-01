#!/usr/bin/env node
/* LA DATE DU PRÊT, DE LA DÉCLARATION À LA FICHE ET RETOUR (THO-168), dans un vrai
   navigateur, en trois largeurs. Ce que les tests sans écran ne voient pas : un champ de
   date annonce l'an 2, l'an 20 et l'an 202 pendant qu'on tape 2026. La v=116 enregistrait
   le premier et redessinait la fiche : la date ne pouvait pas se taper.
   Le parcours : la déclaration dit que les intérêts manquent, son bouton mène au champ,
   visible à l'écran ; on tape la date (au doigt : on la choisit) ; une seule écriture part ;
   de retour, les intérêts sont déduits.
   Usage : node banc/pret.mjs [--captures=dossier]. Code 0 si tout passe. */
import { createRequire } from 'node:module';
import path from 'node:path';
import { demarrer } from './serveur.mjs';
import { jeu } from './donnees.mjs';

const captures = (process.argv.find(a => a.startsWith('--captures=')) || '').slice(11);
const { chromium } = createRequire(import.meta.url)('playwright');
// Le 5 mai : jour et mois s'échangent sans dommage, quel que soit l'ordre du navigateur.
// La date se fige : en janvier, aucune échéance n'est encore tombée dans l'année, et rien ne se déduit (THO-201).
const JOUR = '2026-12-26T10:00:00', DATE = '2025-05-05', FRAPPE = '05052025';
const s = await demarrer(), b = await chromium.launch();
let rouges = 0;
await Promise.all([[1280, 900, false], [820, 1180, true], [390, 844, true]].map(async ([width, height, doigt]) => {
  const defauts = [], c = await b.newContext({ viewport: { width, height }, hasTouch: doigt, isMobile: doigt, deviceScaleFactor: captures ? 2 : 1, colorScheme: 'dark' });
  await c.route(u => !u.href.startsWith(s.url), r => r.abort());
  await c.addInitScript(d => { window.__BANC = d; }, jeu({}));
  const p = await c.newPage(); await p.clock.setFixedTime(new Date(JOUR));
  p.on('pageerror', e => defauts.push('erreur de script : ' + e));
  const ecritures = () => p.evaluate(() => window.__BANC_ECRITURES.filter(e => e.table === 'biens').map(e => JSON.stringify(e.valeur)));
  const photo = nom => captures && p.screenshot({ path: path.join(captures, `pret-${width}-${nom}.png`) });
  const declaration = async () => {
    await p.evaluate(() => { mfTab = 'performance'; mfDeclarantId = 'propre'; navigate('module-financier'); });
    await p.waitForFunction(() => /Résultat foncier/.test(document.getElementById('content').innerText), null, { timeout: 8000 });
    return p.evaluate(() => document.getElementById('content').innerText.replace(/\s+/g, ' '));
  };
  await p.goto(s.url + '/index.html');
  await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allBiens.length > 0, null, { timeout: 20000 });

  const avant = await declaration();
  if (!/Intérêts d.emprunt Non disponible/.test(avant) || !/hors intérêts d.emprunt/.test(avant)) defauts.push('la déclaration ne dit pas que les intérêts manquent');
  await p.getByRole('button', { name: 'Renseigner la date' }).click();
  await p.waitForSelector('#sf-pret-echeance', { timeout: 8000 });
  await p.waitForTimeout(400);
  const place = await p.evaluate(() => { const r = document.getElementById('sf-pret-echeance').getBoundingClientRect(); return { haut: Math.round(r.top), bas: Math.round(r.bottom), h: Math.round(r.height) }; });
  if (place.haut < 60 || place.bas > height) defauts.push(`le champ est hors de l'écran (${place.haut} à ${place.bas} px)`);
  if (doigt && place.h < 40) defauts.push(`champ trop petit pour un doigt : ${place.h} px`);
  await photo('champ');
  await p.evaluate(() => { document.getElementById('sf-pret-echeance').__lui = true; });
  if (doigt) await p.fill('#sf-pret-echeance', DATE);
  else {
    // Le champ a déjà le focus, sur sa première case : on tape, chiffre par chiffre.
    for (const chiffre of FRAPPE) { await p.keyboard.press(chiffre); await p.waitForTimeout(60); }
  }
  await p.waitForTimeout(300);
  const apres = await p.evaluate(() => { const i = document.getElementById('sf-pret-echeance'); return { valeur: i.value, meme: !!i.__lui, focus: document.activeElement === i, fin: document.getElementById('sf-pret-chiffres').innerText.replace(/\s+/g, ' ') }; });
  if (apres.valeur !== DATE) defauts.push(`après la frappe, le champ dit « ${apres.valeur} »`);
  if (!apres.meme || !apres.focus) defauts.push('le champ s\'est redessiné, ou a perdu le focus');
  if (/Non disponible/.test(apres.fin)) defauts.push('les chiffres du prêt ne suivent pas : ' + apres.fin);
  let ecrit = await ecritures();
  if (ecrit.join() !== JSON.stringify({ date_premiere_echeance: DATE })) defauts.push('écritures : ' + (ecrit.join(' ; ') || 'aucune'));
  if (!doigt) {
    // Effacer une case pour la corriger ne retire pas la date ; quitter ainsi le dit.
    await p.keyboard.press('Backspace');
    await p.waitForTimeout(150);
    ecrit = await ecritures();
    if (ecrit.length !== 1) defauts.push('effacer une case a écrit : ' + ecrit.slice(1).join(' ; '));
    await p.locator('#sf-pret-reel h2').click();
    if (!/incomplète/.test(await p.evaluate(() => document.getElementById('sf-pret-echeance-err').innerText))) defauts.push('une date incomplète ne se dit pas');
  }
  await photo('fiche');
  const retour = await declaration();
  const interets = (retour.match(/Intérêts d.emprunt \? (-[\d ]+)/) || [])[1];
  if (!interets || /ne sont pas déduits|Résultat foncier · hors intérêts/.test(retour)) defauts.push('de retour, la déclaration ne déduit pas les intérêts');
  await photo('declaration');
  if (defauts.length) rouges++;
  console.log(`${defauts.length ? '✗' : '✓'} ${width} px : date ${doigt ? 'choisie' : 'tapée'}, ${ecrit.length} écriture, intérêts déduits : ${interets ? interets.trim() + ' €' : 'aucun'}${defauts.map(d => '\n    ' + d).join('')}`);
  await c.close();
}));
await b.close(); await s.arreter();
console.log(rouges ? `${rouges} largeur(s) en défaut.` : 'La date du prêt : aucun défaut.');
process.exit(rouges ? 1 : 0);
