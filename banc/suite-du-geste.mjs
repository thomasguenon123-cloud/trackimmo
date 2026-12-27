#!/usr/bin/env node
/* UN PARCOURS NE SE COUPE PLUS, UN GESTE PROPOSE SA SUITE (THO-197, lot 3, v=137), dans un vrai navigateur, à
   trois largeurs, sur une base qui garde ce qu'on écrit. L'achat via une SCI qui n'existe pas encore ; l'écart de
   mensualité corrigé sur place ; la copropriété à l'année sur la fiche ; la source ; l'offre envoyée et
   « Abandonner » qui proposent le statut ; un bail saisonnier sans loyer au mois.
   Usage : node banc/suite-du-geste.mjs [--captures=dossier]. Code 0 si tout passe. */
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
  const donnees = jeu({}), T = donnees.tables;
  T.sci = []; T.biens.forEach(x => { if (x.sci_id) Object.assign(x, { sci_id: null, mode_detention: 'propre' }); });
  Object.assign(T.biens.find(x => x.id === 'bien-nice'), { statut: 'Vendeur contacté (1ère)', source: 'Réseau agence' });
  await c.addInitScript(d => { window.__BANC = d; }, { ...donnees, vivante: true });
  const p = await c.newPage();
  p.setDefaultTimeout(6000);
  p.on('pageerror', e => defauts.push('erreur de script : ' + e));
  const photo = async nom => { if (!captures) return; await p.waitForTimeout(300); await p.evaluate(() => document.querySelectorAll('.notif').forEach(n => n.classList.remove('show')));
    await p.waitForTimeout(250); await p.screenshot({ path: path.join(captures, `geste-${width}-${nom}.png`) }); };
  const attendre = (vrai, quoi) => { if (!vrai) defauts.push(quoi); };
  const egal = (vu, attendu, quoi) => attendre(JSON.stringify(vu) === JSON.stringify(attendu), `${quoi} : ${JSON.stringify(vu)}`);
  const bien = async id => (await p.evaluate(async () => (await db.from('biens').select('*')).data)).find(x => x.id === id);
  const choisir = (id, v) => p.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]);
  const deborde = async ou => {
    const d = await p.evaluate(l => document.documentElement.scrollWidth - l, width); attendre(d <= 0, `${ou} dépasse de ${d} px`);
    const sort = await p.evaluate(l => [...document.querySelectorAll('.bd-acq, .sci-modal, .sff-lines, #sf-confirm .modal')].filter(m => m.checkVisibility()).flatMap(m => [...m.querySelectorAll('input, button, p, span')]
      .filter(e => e.checkVisibility() && !e.closest('.sf-sr-only, .sf-aide, .sf-lex') && e.getBoundingClientRect().right > Math.min(l, m.getBoundingClientRect().right) + 1).map(e => e.id || e.className)).slice(0, 3), width);
    attendre(!sort.length, `${ou} : sort de son cadre : ${sort}`); };
  const boite = p.locator('#sf-confirm'), acq = p.locator('#modal-detail .bd-acq');
  try {
    await p.goto(s.url + '/index.html');
    await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allBiens.length > 0, null, { timeout: 20000 });

    // 1. L'achat : l'écart de mensualité se corrige sans perdre la saisie, et rien ne s'écrit encore.
    await p.evaluate(() => sfOuvrirFiche('bien-long', 'finances'));
    await p.locator('.sff-kpis').first().waitFor();
    const avant = await bien('bien-long');
    await p.evaluate(() => bdDemarrerAcquisition('bien-long'));
    await p.fill('#acq-prix', '150 000'); await p.fill('#acq-date', '2026-11-11');
    await photo('1-ecart'); await deborde('l’écart de mensualité');
    await p.locator('#bd-acq-credit button').click();
    attendre(/L’achat confirmé, .* compteront \d+ € par mois, au lieu de 900 €/.test(nu(await p.locator('#bd-acq-credit').innerText())), 'le choix ne se dit pas');
    egal([nu(await p.inputValue('#acq-prix')), await p.inputValue('#acq-date')], ['150 000', '2026-11-11'], 'la saisie est perdue');
    egal((await bien('bien-long')).mensualite_credit, avant.mensualite_credit, 'la fiche s’écrit avant l’achat');
    await photo('2-corrige');

    // 2. La SCI n'existe pas : elle se crée par-dessus, et l'achat reprend.
    await p.getByRole('button', { name: 'Oui, ce bien est acheté' }).click();
    await acq.locator('.bd-choix', { hasText: 'Pas de locataire' }).click();
    await photo('3-detention'); await deborde('la détention');
    await acq.locator('.bd-choix', { hasText: 'Via une SCI' }).click();
    egal(await p.evaluate(() => document.activeElement.id), 'sci-nom', 'le nom de la SCI n’a pas le focus');
    await p.locator('#sci-modal-overlay').getByRole('button', { name: 'Annuler' }).click();
    attendre(await acq.isVisible() && await acq.locator('.est-choisi', { hasText: 'Pas de locataire' }).count() === 1, 'annuler la SCI abandonne l’achat');
    await p.waitForTimeout(250);
    await acq.locator('.bd-choix', { hasText: 'Via une SCI' }).click();
    await p.fill('#sci-nom', 'SCI Neuve');
    await photo('4-sci'); await deborde('la fenêtre de la SCI');
    // Son document ne part pas : la fenêtre reste, le dit, et un second appui ne crée pas une deuxième société.
    await p.setInputFiles('#sci-doc-file', { name: 'statuts.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
    await p.locator('#sci-docs-list', { hasText: 'statuts.pdf' }).waitFor();
    await p.evaluate(() => { const envoi = TI_STORAGE.uploadDataURL; TI_STORAGE.uploadDataURL = async () => { TI_STORAGE.uploadDataURL = envoi; throw new Error('réseau'); }; });
    await p.click('#sci-btn-save');
    await p.locator('#notif', { hasText: 'La SCI est créée, mais « statuts.pdf » n’a pas pu être envoyé' }).waitFor();
    await p.waitForFunction(() => !document.getElementById('sci-btn-save').disabled);
    await p.click('#sci-btn-save');
    await acq.locator('.est-choisi', { hasText: 'Via une SCI' }).waitFor();
    egal(await p.evaluate(() => [allSCI.find(x => x.id === bdAcq.sciId)?.nom_sci, currentPage, document.getElementById('mg-sci').selectedOptions[0].text]), ['SCI Neuve', 'bien-detail', 'SCI Neuve'], 'la SCI créée n’est pas choisie');
    egal(await p.evaluate(async () => [(await db.from('sci').select('*')).data.length, (await db.from('sci_documents').select('*')).data.map(d => d.nom)]), [1, ['statuts.pdf']], 'une panne d’envoi change le nombre de sociétés ou de documents');
    await p.waitForTimeout(250); await photo('5-retour'); await deborde('le retour à l’achat');
    await p.click('#bd-acq-ok');
    await p.locator('.bd-succes__t').waitFor();
    const achete = await bien('bien-long');
    attendre(achete.statut === 'Acheté' && achete.mode_detention === 'sci' && achete.sci_id && achete.prix_achat === 150000 && achete.date_achat === '2026-11-11' && achete.mensualite_credit !== 900 && achete.mensualite_credit > 0,
      'l’achat s’écrit mal : ' + JSON.stringify([achete.statut, achete.mode_detention, achete.prix_achat, achete.mensualite_credit]));
    await acq.getByRole('button', { name: 'Fermer' }).click();

    // 3. La copropriété se touche à l'année ; la part du mois suit.
    await p.evaluate(() => sfOuvrirFiche('bien-long', 'finances'));
    const copro = p.locator('.sff-line', { has: p.locator('[data-field="charge_copro"]') });
    await copro.scrollIntoViewIfNeeded();
    egal(nu(await copro.innerText()), 'Charges de copropriété 1 200 € par an 100 €', 'la ligne de copropriété');
    // Le crayon, dessiné après le texte, ne touche pas le montant du mois.
    const ecart = await copro.evaluate(l => { const e = l.querySelector('.inline-edit'), a = getComputedStyle(e, '::after');
      const bas = e.getBoundingClientRect(), v = l.querySelector('.sff-line__v').getBoundingClientRect();
      const crayon = bas.right + (a.position === 'absolute' ? Math.max(0, -parseFloat(a.right) || 0) : 0); return Math.round(v.left - crayon); });
    attendre(ecart >= 4, `le crayon est à ${ecart} px du montant`);
    await photo('6-copro'); await deborde('les charges de la fiche');
    await copro.locator('.inline-edit').click();
    egal([nu(await copro.locator('input').inputValue()), nu(await copro.locator('.ie-unite').innerText())], ['1 200', '€/an'], 'l’unité pendant la saisie');
    await photo('7-copro-saisie'); await deborde('la saisie de la copropriété');
    await copro.locator('input').fill('1 500'); await p.keyboard.press('Enter');
    await p.waitForFunction(() => /1.500.€ par an/.test(document.querySelector('[data-field="charge_copro"]')?.innerText || ''));
    egal([(await bien('bien-long')).charge_copro, nu(await copro.innerText())], [125, 'Charges de copropriété 1 500 € par an 125 €'], 'la copropriété');

    // 4. La source, puis l'offre envoyée qui propose le statut.
    await p.evaluate(() => sfOuvrirFiche('bien-nice', 'bien'));
    const source = p.locator('[data-field="source"]');
    egal(nu(await source.innerText()), 'Réseau agence', 'la source');
    await source.scrollIntoViewIfNeeded(); await photo('8-source');
    // « Faire une offre », pendant la visite, est une intention : aucune question, un bouton sur la lecture.
    await p.evaluate(() => openNouvelleVisite('bien-nice', { type: 'achat' }));
    await p.locator('[data-grille="suite"] button', { hasText: 'Faire une offre' }).click();
    await p.click('#v-enregistrer');
    const noter = p.locator('.sff-acts button', { hasText: 'Noter l’offre envoyée' });
    await noter.waitFor(); await p.waitForTimeout(250);
    attendre(await boite.count() === 0, 'une intention pose une question');
    await photo('8b-offre-a-noter'); await deborde('la lecture d’une visite à suivre d’une offre');
    await noter.click();
    egal(await p.inputValue('#act-type'), 'Offre envoyée', 'l’échange n’est pas déjà choisi');
    await p.click('#adm-modal-save');
    await boite.waitFor();
    attendre(/Passer ce bien en « 1ère offre - Envoyée »/.test(nu(await boite.innerText())), 'le statut proposé : ' + nu(await boite.innerText()));
    await photo('9-offre'); await deborde('le statut proposé');
    await boite.getByRole('button', { name: 'Changer le statut' }).click();
    await p.waitForFunction(() => /1ère offre - Envoyée/.test(document.querySelector('.sff-rail .statut-pill')?.innerText || ''));
    egal((await bien('bien-nice')).statut, '1ère offre - Envoyée', 'le statut en base');

    // 5. Une visite qui dit « Abandonner » : refusé, le geste reste sur la lecture ; accepté, il s'en va.
    await p.evaluate(() => openNouvelleVisite('bien-nice', { type: 'achat' }));
    await p.locator('[data-grille="suite"] button', { hasText: 'Abandonner' }).click();
    await p.click('#v-enregistrer');
    await boite.waitFor(); await photo('10-abandonner'); await deborde('« Abandonner »');
    await boite.getByRole('button', { name: 'Garder le statut' }).click();
    const geste = p.locator('.sff-acts button', { hasText: 'Abandonner ce bien' });
    await geste.waitFor(); await photo('11-lecture'); await deborde('la lecture');
    await geste.click();
    await boite.getByRole('button', { name: 'Abandonner ce bien' }).click();
    await geste.waitFor({ state: 'detached' });
    egal((await bien('bien-nice')).statut, 'Abandonné', 'l’abandon en base');

    // 6. Le formulaire : une SCI créée sans perdre la saisie.
    await p.evaluate(() => navigate('nouveau'));
    await p.fill('#f-titre', 'Studio de l’essai');
    await p.locator('.sfn-f[data-k="detention"] .bd-acq__lien').click();
    await p.fill('#sci-nom', 'SCI Seconde'); await p.click('#sci-btn-save');
    await p.waitForFunction(() => document.getElementById('f-sci-id')?.selectedOptions[0]?.text === 'Via SCI Seconde');
    attendre(/Via SCI Seconde/.test(await p.locator('.sfn-f[data-k="detention"]').innerText()) || doigt, 'la liste habillée ne montre pas la SCI créée');
    egal(await p.inputValue('#f-titre'), 'Studio de l’essai', 'la saisie du formulaire');
    await p.waitForTimeout(250); await p.locator('#f-titre').scrollIntoViewIfNeeded(); await photo('12-formulaire'); await deborde('le formulaire');
    await p.evaluate(() => { sfnModifie = false; }).catch(() => {});

    // 7. Un bail saisonnier ne reprend pas un loyer au mois.
    await p.evaluate(() => openLocataireModal(null));
    await choisir('loc-bien', 'bien-t4');
    attendre(await p.inputValue('#loc-loyer') !== '', 'témoin : le loyer de la fiche ne se reprend plus');
    await choisir('loc-type-bail', 'Saisonnier');
    egal([await p.inputValue('#loc-loyer'), await p.locator('#loc-loyer-dit').isVisible()], ['', false], 'le saisonnier reprend un loyer');
  } catch (e) { defauts.push('arrêt : ' + String(e.message).split('\n').slice(0, 3).join(' ')); await photo('arret'); }
  console.log(defauts.length ? `✗ ${width} px\n  - ${defauts.join('\n  - ')}` : `✓ ${width} px`);
  rouges += defauts.length; await c.close();
}));
await b.close(); await s.arreter();
process.exit(rouges ? 1 : 0);
