#!/usr/bin/env node
/* LE DPE, DE LA FICHE VIDE AU DPE VÉRIFIÉ (THO-11), dans un vrai navigateur, à trois
   largeurs. Ce que les tests sans écran ne voient pas : la section demandée est-elle à
   l'écran, la date se tape-t-elle au clavier, l'erreur mène-t-elle à son champ, ce qui part
   en base est-il ce qui est affiché.
   Le parcours : « Renseigner le DPE » mène à sa section ; la classe F dit sa règle de
   location ; « Vérifié sur le DPE » sans date ni numéro est refusé, sur le bon champ ;
   complété, il s'enregistre et la fiche le dit ; « Non soumis » vide le reste.
   Usage : node banc/dpe.mjs [--captures=dossier]. Code 0 si tout passe. */
import { createRequire } from 'node:module';
import path from 'node:path';
import { demarrer } from './serveur.mjs';
import { jeu } from './donnees.mjs';

const captures = (process.argv.find(a => a.startsWith('--captures=')) || '').slice(11);
const { chromium } = createRequire(import.meta.url)('playwright');
// Le 5 mai : jour et mois s'échangent sans dommage, quel que soit l'ordre du navigateur.
const DATE = '2025-05-05', FRAPPE = '05052025', NUMERO = '2475 E 0000000 A';
const s = await demarrer(), b = await chromium.launch();
let rouges = 0;
await Promise.all([[1280, 900, false], [820, 1180, true], [390, 844, true]].map(async ([width, height, doigt]) => {
  const defauts = [], c = await b.newContext({ viewport: { width, height }, hasTouch: doigt, isMobile: doigt, deviceScaleFactor: captures ? 2 : 1, colorScheme: 'dark' });
  await c.route(u => !u.href.startsWith(s.url), r => r.abort());
  await c.addInitScript(d => { window.__BANC = d; }, jeu({}));
  const p = await c.newPage();
  p.on('pageerror', e => defauts.push('erreur de script : ' + e));
  const photo = nom => captures && p.screenshot({ path: path.join(captures, `dpe-${width}-${nom}.png`) });
  const texte = sel => p.evaluate(q => (document.querySelector(q)?.innerText || '').replace(/[\s\u00a0\u202f]+/g, ' ').replace(/’/g, "'"), sel);
  const dit = async (sel, re, quoi) => { const t = await texte(sel); if (!re.test(t)) defauts.push(`${quoi} : « ${t.slice(0, 160)} »`); };
  // L'élément est-il à l'écran, entre le bandeau et la barre d'enregistrement ?
  const visible = sel => p.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(), bas = document.querySelector('.sfn-barre')?.getBoundingClientRect().top ?? innerHeight; return r.top >= 60 && r.top < Math.min(bas, innerHeight) - 30; }, sel);
  // Ce que la fiche a envoyé, DPE seulement ; les fichiers partent dans une seconde écriture.
  const envois = () => p.evaluate(() => window.__BANC_ECRITURES.filter(e => e.table === 'biens' && 'dpe_classe' in e.valeur).map(e => Object.fromEntries(Object.entries(e.valeur).filter(([k]) => /^(dpe_|ges_|etage)/.test(k)))));
  const ouvrir = async bouton => {
    await p.evaluate(() => openDetail('bien-immeuble'));
    await p.locator('#sf-dpe').getByRole('button', { name: bouton }).click();
    await p.waitForSelector('#f-dpe', { state: 'attached', timeout: 8000 });
    await p.waitForTimeout(250);
  };

  await p.goto(s.url + '/index.html');
  await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allBiens.length > 0, null, { timeout: 20000 });
  await ouvrir('Renseigner le DPE');
  if (!await visible('.sfn-sec[data-sec="logement"]')) defauts.push('la section du DPE s\'ouvre hors de l\'écran');
  await p.selectOption('#f-dpe', 'F');
  await dit('#f-dpe-loi', /Location interdite à partir du 1er janvier 2028.*Source : loi du 6 juillet 1989, article 6, vérifiée le/, 'la règle de location ne se dit pas');
  await photo('classe');

  await p.check('#f-dpe-verifie');
  await p.click('#btn-save');
  await p.waitForTimeout(200);
  if ((await envois()).length) defauts.push('« Vérifié » est parti sans date ni numéro');
  await dit('#f-dpe-date-err', /recopiez sa date/, 'la date manquante ne se dit pas');
  await dit('#f-dpe-numero-err', /recopiez son numéro ADEME/, 'le numéro manquant ne se dit pas');
  if (await p.evaluate(() => document.activeElement?.id) !== 'f-dpe-date' || !await visible('#f-dpe-date')) defauts.push('l\'erreur ne mène pas au premier champ manquant');
  await photo('refus');

  if (doigt) { await p.fill('#f-dpe-date', DATE); await p.fill('#f-dpe-numero', NUMERO); }
  else {
    for (const chiffre of FRAPPE) { await p.keyboard.press(chiffre); await p.waitForTimeout(40); }
    await p.click('#f-dpe-numero');
    await p.keyboard.type(NUMERO);
  }
  if (await p.inputValue('#f-dpe-date') !== DATE) defauts.push(`après la frappe, la date dit « ${await p.inputValue('#f-dpe-date')} »`);
  await p.click('#btn-save');
  await p.waitForSelector('#sf-dpe', { timeout: 8000 });
  const [verifie] = await envois();
  const attendu = { etage: null, dpe_classe: 'F', dpe_non_soumis: null, ges_classe: null, dpe_date: DATE, dpe_numero: '2475E0000000A', dpe_depense_min: null, dpe_depense_max: null, dpe_prix_energie: null, dpe_origine: 'dpe' };
  if (JSON.stringify(verifie) !== JSON.stringify(attendu)) defauts.push('envoyé : ' + JSON.stringify(verifie));
  await dit('#sf-dpe', /F énergie.*consommation énergétique excessive.*5 mai 2025 valable jusqu'au 5 mai 2035.*Vérifié sur le DPE n° 2475E0000000A.*Location interdite à partir du 1er janvier 2028/, 'la fiche ne dit pas le DPE');
  await photo('fiche');

  await ouvrir('Modifier');
  await p.selectOption('#f-dpe', 'NS');
  await p.waitForTimeout(100);
  if (await p.locator('#f-dpe-date').isVisible() || await p.locator('#f-dpe-verifie').isVisible()) defauts.push('« Non soumis » garde la date et la coche à l\'écran');
  await p.click('#btn-save');
  await p.waitForSelector('#sf-dpe', { timeout: 8000 });
  const nonSoumis = (await envois()).at(-1);
  if (nonSoumis.dpe_non_soumis !== true || Object.entries(nonSoumis).some(([k, v]) => k !== 'dpe_non_soumis' && v !== null)) defauts.push('« Non soumis » a envoyé : ' + JSON.stringify(nonSoumis));
  await dit('#sf-dpe', /Non soumis au DPE/, 'la fiche ne dit pas « Non soumis »');
  const debord = await p.evaluate(w => document.documentElement.scrollWidth - w, width);
  if (debord > 0) defauts.push(`la page déborde de ${debord} px`);
  if (defauts.length) rouges++;
  console.log(`${defauts.length ? '✗' : '✓'} ${width} px : DPE ${doigt ? 'choisi' : 'tapé'}, vérifié, puis non soumis${defauts.map(d => '\n    ' + d).join('')}`);
  await c.close();
}));
await b.close(); await s.arreter();
console.log(rouges ? `${rouges} largeur(s) en défaut.` : 'Le DPE : aucun défaut.');
process.exit(rouges ? 1 : 0);
