#!/usr/bin/env node
/* LES PHOTOS DE L'ANNONCE, À L'ÉCRAN (THO-172) : la reprise dans un vrai navigateur,
   en trois largeurs, sur un faux relais. Ce que les essais sans écran ne voient pas :
   les vignettes ne se redessinent pas quand une autre arrive (elles clignotaient),
   retirer enlève la bonne, rien ne dépasse, les boutons se touchent au doigt.
   Usage : node banc/photos.mjs [--captures=dossier]. Code 0 si tout passe. */
import { createRequire } from 'node:module';
import path from 'node:path';
import { demarrer } from './serveur.mjs';
import { jeu } from './donnees.mjs';

const captures = (process.argv.find(a => a.startsWith('--captures=')) || '').slice(11);
const { chromium } = createRequire(import.meta.url)('playwright');
const P = 'https://www.leboncoin.fr/photos/', LIEN = 'https://www.leboncoin.fr/ad/ventes_immobilieres/1000000002';
const paquet = { sf: 'annonce', favori: 3, adresse: LIEN, titre: 'Maison 5 pièces 124 m²', texte: 'Maison 5 pièces 124 m²\nPont-Audemer (27500)\n248 640 €', titres: ['Maison'],
  photos: [1, 2].map(i => ({ u: `${P}${i}.png`, rang: 1 })), galeries: [{ cle: 'urls', objets: false, l: Array.from({ length: 23 }, (_, i) => `${P}${i + 1}.png`) }] };
const s = await demarrer(), b = await chromium.launch();
let rouges = 0;
await Promise.all([[1280, 900, false], [820, 1180, true], [390, 844, true]].map(async ([width, height, doigt]) => {
  const defauts = [], c = await b.newContext({ viewport: { width, height }, hasTouch: doigt, isMobile: doigt, deviceScaleFactor: captures ? 2 : 1 });
  await c.route(u => !u.href.startsWith(s.url), r => r.abort());
  await c.addInitScript(d => { window.__BANC = d; }, { ...jeu({}), relais: true });
  const p = await c.newPage();
  p.on('pageerror', e => defauts.push('erreur de script : ' + e));
  await p.goto(s.url + '/index.html');
  await p.waitForFunction(() => typeof navigate === 'function' && currentPage && document.getElementById('content')?.textContent.trim(), null, { timeout: 15000 }).catch(() => {});
  await p.evaluate(() => navigate('nouveau'));
  await p.waitForSelector('#sfn-annonce-bloc', { state: 'attached', timeout: 15000 });
  const vu = await p.evaluate(async paquet => {
    document.getElementById('sfn-annonce-bloc').open = true;
    let posees = 0, enCours = '';
    const grille = document.getElementById('bien-photos-grid');
    new MutationObserver(l => l.forEach(m => { posees += [...m.addedNodes].filter(n => n.matches?.('.sfn-vignette')).length; })).observe(grille, { childList: true });
    sfnRemplirDepuisAnnonce(sfPaquetValide(paquet));
    const dit = () => document.getElementById('sfn-annonce-photos').innerText.replace(/\s+/g, ' ');
    enCours = dit();
    await sfnPhotos.promesse;
    await new Promise(r => setTimeout(r, 200));
    const noms = () => [...grille.querySelectorAll('img')].map(i => i.alt);
    const avant = noms(), fini = dit();
    grille.querySelectorAll('.sfn-retirer')[2].click();
    await new Promise(r => setTimeout(r, 50));
    const apres = noms(), garde = bienPhotos.map(x => x.name);
    grille.querySelectorAll('.sfn-retirer')[18].click();   // la dernière : les rangs ont suivi
    await new Promise(r => setTimeout(r, 50));
    return { posees, enCours, fini, avant, apres, garde, derniere: noms().slice(-1)[0], resume: document.getElementById('sfn-resume-fichiers').textContent };
  }, paquet);
  const N = Array.from({ length: 20 }, (_, i) => `annonce-${i + 1}.jpg`);
  if (vu.avant.join() !== N.join()) defauts.push('ordre : ' + vu.avant.join());
  if (vu.posees !== 20) defauts.push(`${vu.posees} vignettes posées pour 20 photos : la grille se redessine`);
  if (vu.apres.join() !== N.filter((_, i) => i !== 2).join() || vu.garde.join() !== vu.apres.join()) defauts.push('retirer la 3e : ' + vu.apres.join());
  if (vu.derniere !== 'annonce-19.jpg') defauts.push('retirer la dernière : reste ' + vu.derniere);
  if (!/^Reprise des photos… 0 sur 20$/.test(vu.enCours) || !/^20 photos reprises sur 23/.test(vu.fini)) defauts.push(`dit « ${vu.enCours} », puis « ${vu.fini} »`);
  if (!/^18 photos/.test(vu.resume)) defauts.push('résumé de la section : ' + vu.resume);
  // Aller les voir : la section vient à l'écran. Rien ne dépasse, tout se touche.
  await p.click('#sfn-annonce-photos button');
  await p.waitForTimeout(400);
  const mesure = await p.evaluate(largeur => {
    const r = q => document.querySelector(q).getBoundingClientRect(), g = r('.sfn-sec[data-sec="fichiers"] summary'), nav = Math.max(...[...document.querySelectorAll('nav, header')].map(n => n.getBoundingClientRect()).filter(n => n.top <= 0 && n.height < 200).map(n => n.bottom), 0), v = r('#sfn-annonce-photos button'), x = r('.sfn-vignette .sfn-retirer');
    document.documentElement.style.overflowX = document.body.style.overflowX = 'visible';
    return { haut: Math.round(g.top), nav: Math.round(nav), voir: Math.round(v.height), retirer: Math.round(Math.min(x.width, x.height)), large: document.documentElement.scrollWidth - largeur };
  }, width);
  if (!mesure.nav || mesure.haut < mesure.nav || mesure.haut > height * 0.9) defauts.push(`« Voir les photos » laisse le titre de la section à ${mesure.haut} px, sous un bandeau de ${mesure.nav} px`);
  if (mesure.large > 0) defauts.push(`la page dépasse de ${mesure.large} px`);
  if (doigt && (mesure.voir < 40 || mesure.retirer < 32)) defauts.push(`cibles trop petites : ${mesure.voir} et ${mesure.retirer} px`);
  if (captures) {
    await p.screenshot({ path: path.join(captures, `photos-${width}-grille.png`) });
    await (await p.$('#sfn-annonce-bilan')).screenshot({ path: path.join(captures, `photos-${width}-bilan.png`) });
  }
  if (defauts.length) rouges++;
  console.log(`${defauts.length ? '✗' : '✓'} ${width} px : 20 photos, ${vu.posees} vignettes posées, bouton ${mesure.voir} px, retirer ${mesure.retirer} px${defauts.map(d => '\n    ' + d).join('')}`);
  await c.close();
}));
await b.close();
console.log(rouges ? `${rouges} largeur(s) en défaut.` : 'Photos de l\'annonce : aucun défaut.');
process.exit(rouges ? 1 : 0);
