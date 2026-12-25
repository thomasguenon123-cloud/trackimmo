#!/usr/bin/env node
/* LA RÉVISION DU LOYER (THO-12), dans un vrai navigateur, à trois largeurs.
   La fiche du locataire : la clause ouvre l'indice et la date ; la liste des indices suit la
   date d'entrée, tapée au clavier, sans que le champ perde la main ; une date à moitié dite est
   refusée sur son champ, à l'écran ; ce qui part en base est ce qui est affiché ; un bail
   mobilité ne propose rien.
   Usage : node banc/revision.mjs [--captures=dossier]. Code 0 si tout passe. */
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
  await c.addInitScript(d => { window.__BANC = d; }, jeu({}));
  const p = await c.newPage();
  p.setDefaultTimeout(6000);
  p.on('pageerror', e => defauts.push('erreur de script : ' + e));
  const photo = nom => captures && p.screenshot({ path: path.join(captures, `revision-${width}-${nom}.png`) });
  const attendre = (vrai, quoi) => { if (!vrai) defauts.push(quoi); };
  const envois = () => p.evaluate(() => window.__BANC_ECRITURES.filter(e => e.table === 'locataires').map(e => e.valeur));
  const ouvrir = async () => { await p.evaluate(() => openLocataireModal('loc-1')); await p.waitForTimeout(300); };
  const libelle = id => p.evaluate(i => { const x = document.getElementById(i); return (x.closest('.sf-pick')?.querySelector('.sf-pick__val')?.textContent ?? x.selectedOptions[0].textContent).trim(); }, id);
  // Choisir comme un utilisateur : la liste habillée sur grand écran, le contrôle du système au doigt.
  const choisir = async (id, texte) => {
    const bouton = p.locator(`.sf-pick:has(#${id}) .sf-pick__btn`);
    if (!await bouton.count()) return p.selectOption('#' + id, { label: texte });
    // Un défilement referme la liste : il se fait avant, comme pour un utilisateur.
    await bouton.scrollIntoViewIfNeeded();
    for (let avant = null, ici; (ici = JSON.stringify(await bouton.boundingBox())) !== avant; avant = ici) await p.waitForTimeout(120);
    await bouton.click();
    await p.locator('.sf-pick__panel').getByText(texte, { exact: true }).click();
  };
  try {
    await p.goto(s.url + '/index.html');
    await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allLocataires.length > 0, null, { timeout: 20000 });
    await ouvrir();
    attendre(!await p.isVisible('#loc-irl') && !await p.locator('#loc-revision-detail').isVisible(), 'l’indice se demande avant la clause');
    await choisir('loc-type-bail', 'Bail mobilité');
    attendre(!await p.locator('#loc-revision').isVisible(), 'un bail mobilité propose une révision');
    await choisir('loc-type-bail', 'Vide');
    await p.locator('#loc-clause').getByRole('button', { name: 'Oui' }).click();
    attendre(await p.locator('#loc-revision-detail').isVisible(), 'la clause n’ouvre pas l’indice');
    await choisir('loc-irl', '1er trimestre 2025');

    // La date d'entrée change : le champ garde la main, l'indice choisi reste.
    await p.evaluate(() => { document.getElementById('loc-date-entree').__lui = true; });
    if (doigt) await p.fill('#loc-date-entree', '2025-07-07');
    else { await p.focus('#loc-date-entree'); for (const x of '07072025') { await p.keyboard.press(x); await p.waitForTimeout(40); } }
    const champ = await p.evaluate(() => { const x = document.getElementById('loc-date-entree'); return { v: x.value, lui: !!x.__lui, main: document.activeElement === x }; });
    attendre(champ.v === '2025-07-07' && champ.lui && champ.main, 'la date d’entrée se tape mal : ' + JSON.stringify(champ));
    attendre(await libelle('loc-irl') === '1er trimestre 2025', `l’indice choisi s’est perdu : « ${await libelle('loc-irl')} »`);
    attendre(await p.locator('#loc-irl option').nth(1).textContent() === '2e trimestre 2025', 'la liste des indices ne suit pas la date d’entrée');
    await choisir('loc-irl', '2e trimestre 2025');
    await choisir('loc-rev-jour', '1er');
    await p.locator('#loc-revision').scrollIntoViewIfNeeded();
    await photo('fiche');

    await p.click('#adm-modal-save');
    await p.waitForTimeout(200);
    attendre(!(await envois()).length, 'une date à moitié dite est partie en base');
    const erreur = await p.evaluate(() => { const e = document.getElementById('loc-rev-mois-err'), r = e.getBoundingClientRect(); return e.offsetHeight && r.top > 0 && r.bottom < innerHeight ? e.innerText : ''; });
    attendre(/le jour et le mois/.test(erreur), `l’erreur ne se voit pas : « ${erreur} »`);
    await photo('erreur');
    await choisir('loc-rev-mois', 'Janvier');
    attendre(!await p.locator('#loc-rev-mois-err').isVisible(), 'l’erreur reste après la correction');
    const debord = await p.evaluate(() => { const x = document.getElementById('adm-modal-body'); return x.scrollWidth - x.clientWidth; });
    attendre(debord <= 0, `la fenêtre déborde de ${debord} px`);
    await p.click('#adm-modal-save');
    await p.waitForFunction(() => window.__BANC_ECRITURES.some(e => e.table === 'locataires'), null, { timeout: 5000 });
    const [v] = await envois();
    const vu = JSON.stringify([v.clause_revision, v.irl_trimestre, v.irl_annee, v.revision_jour, v.date_entree, 'revisions' in v]);
    attendre(vu === JSON.stringify([true, 2, 2025, '01-01', '2025-07-07', false]), 'envoyé : ' + vu);

    // Rouverte, la fiche dit ce qui a été gardé ; « Non » vide le reste.
    await p.waitForTimeout(600);
    await ouvrir();
    attendre(await libelle('loc-irl') === '2e trimestre 2025' && await libelle('loc-rev-mois') === 'Janvier', 'la fiche rouverte ne dit pas ce qui a été gardé');
  } catch (e) { defauts.push('parcours interrompu : ' + String(e.message).split('\n').slice(0, 3).join(' ')); }
  if (defauts.length) { rouges++; await photo('defaut'); }
  console.log(`${defauts.length ? '✗' : '✓'} ${width} px : clause, indice et date de révision${defauts.map(d => '\n    ' + d).join('')}`);
  await c.close();
}));
await b.close(); await s.arreter();
console.log(rouges ? `${rouges} largeur(s) en défaut.` : 'La révision du loyer : aucun défaut.');
process.exit(rouges ? 1 : 0);
