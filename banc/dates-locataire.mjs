#!/usr/bin/env node
/* LES QUATRE DATES D'UN DÉPART, TAPÉES AU CLAVIER (THO-175), dans un vrai navigateur, en
   trois largeurs : réception du congé, fin du préavis, remise des clés, restitution du dépôt.
   Ce que les tests sans écran ne voient pas : un champ de date annonce l'an 2, l'an 20 et
   l'an 202 pendant qu'on tape 2026. Jusqu'à la v=118, chaque annonce redessinait la fenêtre
   et le champ perdait la main au premier chiffre de l'année.
   Pour chacune : on tape (au doigt : on choisit), le champ garde la main, ce qui dépend de la
   date suit ; une case effacée se dit, et rien ne s'enregistre tant que la date manque ; la
   date retapée est celle qui part en base.
   Usage : node banc/dates-locataire.mjs [--captures=dossier]. Code 0 si tout passe. */
import { createRequire } from 'node:module';
import path from 'node:path';
import { demarrer } from './serveur.mjs';
import { jeu } from './donnees.mjs';

const captures = (process.argv.find(a => a.startsWith('--captures=')) || '').slice(11);
const { chromium } = createRequire(import.meta.url)('playwright');
// Le jour et le mois sont égaux : ils s'échangent sans dommage, quel que soit l'ordre du navigateur.
const an = new Date().getFullYear() + 1, DATE = `${an}-05-05`, FRAPPE = `0505${an}`;
const PREAVIS = { statut: 'Préavis', date_conge_recu: `${an}-01-05`, preavis_mois: 3, date_sortie: `${an}-04-05` };
const CHAMPS = [
  { nom: 'réception du congé', id: 'cg-recu', ouvrir: 'sfCongeDemarrer', bouton: '#cg-ok', colonne: 'date_conge_recu',
    loc: {}, suit: () => document.getElementById('cg-sortie').value, attendu: `${an}-08-05` },
  { nom: 'fin du préavis', id: 'cg-sortie', ouvrir: 'sfCongeDemarrer', bouton: '#cg-ok', colonne: 'date_sortie',
    loc: {}, suit: () => document.getElementById('cg-sortie').parentNode.innerText, attendu: /Dans .+ jours\./ },
  { nom: 'remise des clés', id: 'so-cles', ouvrir: 'sfSortieDemarrer', bouton: '#so-ok', colonne: 'date_remise_cles',
    loc: PREAVIS, suit: () => document.getElementById('detail-content').innerText, attendu: new RegExp(`avant le 05/06/${an}`) },
  { nom: 'restitution du dépôt', id: 'dp-date', ouvrir: 'sfDepotRendu', bouton: '#dp-ok', colonne: 'depot_restitue_le',
    loc: { ...PREAVIS, statut: 'Sorti', date_remise_cles: `${an}-04-04`, edl_sortie_conforme: true },
    suit: () => document.getElementById('dp-date').parentNode.innerText, attendu: /Après l'échéance/ },
];

const s = await demarrer(), b = await chromium.launch();
let rouges = 0;
await Promise.all([[1280, 900, false], [820, 1180, true], [390, 844, true]].map(async ([width, height, doigt]) => {
  for (const f of CHAMPS) {
    const defauts = [], c = await b.newContext({ viewport: { width, height }, hasTouch: doigt, isMobile: doigt, deviceScaleFactor: captures ? 2 : 1, colorScheme: 'dark' });
    await c.route(u => !u.href.startsWith(s.url), r => r.abort());
    const donnees = jeu({}), champ = '#' + f.id;
    Object.assign(donnees.tables.locataires[0], { type_bail: 'Vide', depot_garantie: 830, depot_restitue_le: null, depot_retenue: null }, f.loc);
    await c.addInitScript(d => { window.__BANC = d; }, donnees);
    const p = await c.newPage();
    p.on('pageerror', e => defauts.push('erreur de script : ' + e));
    const ecritures = () => p.evaluate(() => window.__BANC_ECRITURES.filter(e => e.table === 'locataires').map(e => e.valeur));
    const taper = async () => {
      if (doigt) return p.fill(champ, DATE);
      for (const chiffre of FRAPPE) { await p.keyboard.press(chiffre); await p.waitForTimeout(40); }
    };
    const photo = nom => captures && p.screenshot({ path: path.join(captures, `${f.id}-${width}-${nom}.png`) });
    try {
      await p.goto(s.url + '/index.html');
      await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allLocataires.length > 0, null, { timeout: 20000 });
      await p.evaluate(([fn, id]) => window[fn](id), [f.ouvrir, donnees.tables.locataires[0].id]);
      await p.waitForSelector(champ, { state: 'visible', timeout: 8000 });
      await p.evaluate(id => { document.getElementById(id).__lui = true; }, f.id);
      await p.focus(champ);
      await taper();
      const etat = () => p.evaluate(id => { const i = document.getElementById(id); return { valeur: i.value, meme: !!i.__lui, focus: document.activeElement === i, seul: document.querySelectorAll('#' + id).length === 1 && document.querySelectorAll('#detail-content .bd-step-pied').length === 1 }; }, f.id);
      const apres = await etat();
      if (apres.valeur !== DATE) defauts.push(`après la frappe, le champ dit « ${apres.valeur} »`);
      if (!apres.meme || !apres.focus) defauts.push('le champ s\'est redessiné, ou a perdu la main');
      if (!apres.seul) defauts.push('la fenêtre s\'est dessinée deux fois');
      const suite = await p.evaluate(f.suit);
      if (typeof f.attendu === 'string' ? suite !== f.attendu : !f.attendu.test(suite)) defauts.push(`ce qui dépend de la date ne suit pas : ${suite.slice(0, 120)}`);
      await photo('tapee');

      // Une case effacée : la date manque, l'écran le dit, et rien ne s'enregistre.
      if (doigt) await p.fill(champ, `${an + 40}-05-05`); else await p.keyboard.press('Backspace');
      await p.locator('#detail-content .bd-acq__intro').click();
      const erreur = await p.evaluate(id => { const e = document.getElementById(id + '-err'); return e.offsetHeight ? e.innerText : ''; }, f.id);
      if (!(doigt ? /Vérifiez l.année/ : /incomplète/).test(erreur)) defauts.push(`une date ${doigt ? 'invraisemblable' : 'incomplète'} ne se dit pas : « ${erreur} »`);
      await photo('erreur');
      if (await p.isEnabled(f.bouton)) await p.click(f.bouton);
      await p.waitForTimeout(100);
      if ((await ecritures()).length) defauts.push('une date absente s\'est enregistrée : ' + JSON.stringify(await ecritures()));

      // Retapée, elle part en base telle qu'elle est écrite.
      await p.focus(champ);
      if (!doigt) for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowLeft');
      await taper();
      if (await p.evaluate(id => !document.getElementById(id + '-err').hidden, f.id)) defauts.push('l\'erreur reste après correction');
      // Le premier clic compte, même juste après avoir tapé une retenue.
      if (f.id === 'dp-date') await p.fill('#dp-retenue', '150');
      await p.click(f.bouton);
      await p.waitForTimeout(300);
      const parti = (await ecritures()).map(e => e[f.colonne]);
      if (parti.join() !== DATE) defauts.push(`en base : ${parti.join(' ; ') || 'rien'}`);
    } catch (e) { defauts.push(String(e).split('\n')[0]); }
    if (defauts.length) rouges++;
    console.log(`${defauts.length ? '✗' : '✓'} ${width} px, ${f.nom} : ${doigt ? 'choisie' : 'tapée'}${defauts.map(d => '\n    ' + d).join('')}`);
    await c.close();
  }
}));
await b.close(); await s.arreter();
console.log(rouges ? `${rouges} essai(s) en défaut.` : 'Les dates d\'un départ : aucun défaut.');
process.exit(rouges ? 1 : 0);
