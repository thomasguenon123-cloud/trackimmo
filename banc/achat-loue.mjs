#!/usr/bin/env node
/* ACHETER UN BIEN DÉJÀ LOUÉ (THO-197, v=139), dans un vrai navigateur, à trois largeurs, sur une base qui garde ce
   qu'on écrit. La question des loyers échus dans la fenêtre d'achat ; le mois de l'achat, dont seule la part de
   l'acheteur compte ; l'accueil qui ne réclame rien ; le montant de l'acte corrigé dans le Suivi mensuel ; un
   locataire venu d'un autre logement ; la même question depuis la fiche d'un nouveau locataire.
   Usage : node banc/achat-loue.mjs [--captures=dossier]. Code 0 si tout passe. */
import { createRequire } from 'node:module';
import path from 'node:path';
import { demarrer } from './serveur.mjs';
import { jeu } from './donnees.mjs';

const captures = (process.argv.find(a => a.startsWith('--captures=')) || '').slice(11);
const { chromium } = createRequire(import.meta.url)('playwright');
const s = await demarrer(), b = await chromium.launch();
// Vu en entier dans la partie de la fenêtre qui défile.
const visible = e => { const r = e.getBoundingClientRect(), c = e.closest('.bd-acq__corps').getBoundingClientRect(); return r.height > 0 && r.top >= c.top - 1 && r.bottom <= c.bottom + 1; };
const nu = t => String(t).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
let rouges = 0;
await Promise.all([[1280, 900, false], [820, 1180, true], [390, 844, true]].map(async ([width, height, doigt]) => {
  const defauts = [], c = await b.newContext({ viewport: { width, height }, hasTouch: doigt, isMobile: doigt, deviceScaleFactor: captures ? 2 : 1, colorScheme: 'dark' });
  await c.route(u => !u.href.startsWith(s.url), r => r.abort());
  const donnees = jeu({}), T = donnees.tables, modele = T.locataires[0];
  Object.assign(T.biens.find(x => x.id === 'bien-nice'), { statut: 'Compromis signé', titre: 'Studio Nice' });
  const bail = { ...modele, statut: 'Actif', bien_id: null, date_entree: '2023-03-15', date_sortie: null, date_conge_recu: null, loyer_bail_hc: 800, charges_bail: 60, jour_paiement: 5, revisions: null, documents: [] };
  T.locataires.push({ ...bail, id: 'loc-libre', prenom: 'Inès', nom: 'Libre' }, { ...bail, id: 'loc-ailleurs', prenom: 'Paul', nom: 'Ailleurs', bien_id: 'bien-t4', statut: 'Sorti' });
  await c.addInitScript(d => { window.__BANC = d; }, { ...donnees, vivante: true });
  const p = await c.newPage();
  await p.clock.setFixedTime(new Date('2026-12-27T10:00:00'));
  p.setDefaultTimeout(6000);
  p.on('pageerror', e => defauts.push('erreur de script : ' + e));
  const photo = async nom => { if (!captures) return; await p.evaluate(() => document.querySelectorAll('.notif').forEach(n => n.classList.remove('show')));
    await p.waitForTimeout(400); await p.screenshot({ path: path.join(captures, `loue-${width}-${nom}.png`) }); };
  const attendre = (vrai, quoi) => { if (!vrai) defauts.push(quoi); };
  const egal = (vu, attendu, quoi) => attendre(JSON.stringify(vu) === JSON.stringify(attendu), `${quoi} : ${JSON.stringify(vu)}`);
  const loyers = async bien => (await p.evaluate(async () => (await db.from('loyers_mensuels').select('*')).data)).filter(l => l.bien_id === bien).sort((x, y) => x.mois - y.mois)
    .map(l => [l.mois, l.statut, l.loyer_du, l.charges_dues, l.montant_encaisse ?? null]);
  const choisir = (id, v) => p.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]);
  const deborde = async ou => {
    const d = await p.evaluate(l => document.documentElement.scrollWidth - l, width); attendre(d <= 0, `${ou} dépasse de ${d} px`);
    const sort = await p.evaluate(l => [...document.querySelectorAll('.bd-acq, .mfs-popup, #sf-confirm .modal')].filter(m => m.checkVisibility()).flatMap(m => [...m.querySelectorAll('input, button, p, span, label, select')]
      .filter(e => e.checkVisibility() && !e.closest('.sf-sr-only, .sf-aide, .sf-lex') && e.getBoundingClientRect().right > Math.min(l, m.getBoundingClientRect().right) + 1).map(e => e.id || e.className)).slice(0, 3), width);
    attendre(!sort.length, `${ou} : sort de son cadre : ${sort}`); };
  const acq = p.locator('#modal-detail .bd-acq'), bloc = p.locator('#bd-acq-echus');
  const acheter = async (bien, prix, date) => {
    await p.evaluate(x => sfOuvrirFiche(x, 'finances'), bien); await p.locator('.sff-kpis').first().waitFor();
    await p.evaluate(x => bdDemarrerAcquisition(x), bien);
    await p.fill('#acq-prix', prix); await p.fill('#acq-date', date);
    await p.getByRole('button', { name: 'Oui, ce bien est acheté' }).click();
    await acq.locator('.bd-choix', { hasText: 'En nom propre' }).click(); await acq.locator('.bd-choix', { hasText: 'Un locataire existant' }).click();
  };
  try {
    await p.goto(s.url + '/index.html');
    await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allBiens.length > 0, null, { timeout: 20000 });

    // 1. La question arrive avec le locataire, à l'écran, et l'achat l'attend.
    await acheter('bien-long', '150 000', '2026-10-12');
    attendre(await p.locator('#mg-loc').evaluate(visible), 'la liste des locataires s’ouvre hors de l’écran');
    await choisir('mg-loc', 'loc-libre');
    await bloc.waitFor();
    attendre(/2 loyers de ce bail sont déjà échus \(octobre, novembre 2026\)\..*Votre part, à partir du 12, est de 555 €, charges comprises.*Les avez-vous encaissés \?/.test(nu(await bloc.innerText())), 'la question : ' + nu(await bloc.innerText()));
    attendre(await bloc.getByRole('button', { name: /Pas encore/ }).evaluate(visible), 'la réponse n’est pas à l’écran');
    attendre(await p.locator('#bd-acq-ok').isDisabled(), 'l’achat n’attend pas la réponse');
    await photo('1-question'); await deborde('la question');
    await bloc.getByRole('button', { name: /Oui, déjà encaissés/ }).click();
    attendre(await bloc.getByRole('button', { name: /Oui, déjà encaissés/ }).getAttribute('aria-pressed') === 'true', 'le choix ne se dit pas');
    await p.waitForTimeout(250);   // la bordure change en fondu
    const bords = await acq.locator('.bd-choix.est-choisi').evaluateAll(l => l.map(e => getComputedStyle(e).borderTopColor));
    attendre(bords.length === 3 && new Set(bords).size === 1, 'sous la souris, le choix retenu perd sa bordure : ' + bords);
    egal(await loyers('bien-long'), [], 'un loyer s’écrit avant l’achat');
    await photo('2-reponse');
    await p.click('#bd-acq-ok');
    await p.locator('.bd-succes__t').waitFor();
    egal(await loyers('bien-long'), [[10, 'Payé', 516, 39, 516], [11, 'Payé', 800, 60, 800], [12, 'En attente', 800, 60, null]], 'les loyers créés');
    await acq.getByRole('button', { name: 'Fermer' }).click();
    // Seul décembre n'est pas pointé : octobre et novembre, encaissés, ne se réclament pas.
    egal(await p.evaluate(() => sfLoyersDus().filter(x => x.bien.id === 'bien-long').map(x => [x.mois, x.reste, x.mot])), [[12, 860, 'non pointé']], 'ce que l’accueil réclame');

    // 2. L'acte dit autre chose : le mois se corrige, et rien ne reste à réclamer.
    await p.evaluate(() => { mfTab = 'suivi'; mfSuiviBienFilter = 'bien-long'; navigate('module-financier'); });
    await p.locator('.mfx-grille').waitFor();
    await p.evaluate(() => mfOpenEncaissementPopup({ clientX: innerWidth / 2, clientY: 300 }, 'bien-long', 10, 2026));
    attendre(/Votre part depuis l’achat : 20 jours sur 31\./.test(nu(await p.locator('#mfs-popup').innerText())), 'la part ne se dit pas');
    attendre(await p.locator('#mfs-popup').getByText('Quittance').count() === 0, 'une quittance se propose pour une part');
    await p.locator('#mfs-popup').getByText('Un autre montant, celui de l’acte de vente').click();
    await p.fill('#enc-montant', '500'); await p.fill('#enc-charges', '35');
    await photo('3-acte'); await deborde('l’encaissement');
    attendre(await p.locator('#mfs-popup').evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'la fenêtre d’encaissement sort de l’écran');
    await p.locator('#mfs-popup').getByRole('button', { name: 'Confirmer' }).click();
    await p.locator('#mfs-popup').waitFor({ state: 'detached' });
    egal((await loyers('bien-long'))[0], [10, 'Payé', 500, 35, 500], 'le montant de l’acte');

    // 3. Un locataire venu d'ailleurs : rien ne se crée avant que sa fiche soit relue.
    await acheter('bien-nice', '90 000', '2026-10-12');
    await p.evaluate(() => { allLocataires.find(l => l.id === 'loc-ailleurs').statut = 'Actif'; bdAcqRender(); });
    await choisir('mg-loc', 'loc-ailleurs');
    await acq.getByText('ceux de son autre logement').waitFor();
    attendre(await acq.getByText('ceux de son autre logement').evaluate(visible), 'la note du locataire venu d’ailleurs reste hors de l’écran');
    await photo('4-ailleurs'); await deborde('le locataire venu d’ailleurs');
    await p.click('#bd-acq-ok'); await p.locator('#sf-confirm').getByRole('button', { name: 'Déplacer' }).click();
    await acq.getByRole('button', { name: 'Ouvrir sa fiche' }).waitFor();
    egal(await loyers('bien-nice'), [], 'des loyers naissent d’un bail d’ailleurs');
    await photo('5-fiche-a-relire'); await deborde('les félicitations');
    // 4. Sa fiche relue et enregistrée, la même question vient d'elle, avec la même part.
    await acq.getByRole('button', { name: 'Ouvrir sa fiche' }).click();
    await p.locator('#loc-nom').waitFor();
    await p.click('#adm-modal-save');
    const boite = p.locator('#sf-confirm');
    await boite.getByText('Votre part, à partir du 12').waitFor();
    await photo('6-meme-question'); await deborde('la question de la fiche');
    await boite.getByRole('button', { name: 'Pas encore' }).click();
    await p.locator('#notif', { hasText: '3 loyers générés' }).waitFor();
    egal(await loyers('bien-nice'), [[10, 'En attente', 516, 39, null], [11, 'En attente', 800, 60, null], [12, 'En attente', 800, 60, null]], 'les loyers de la fiche');
  } catch (e) { defauts.push('arrêt : ' + String(e.message).split('\n').slice(0, 3).join(' ')); await photo('arret'); }
  console.log(defauts.length ? `✗ ${width} px\n  - ${defauts.join('\n  - ')}` : `✓ ${width} px`);
  rouges += defauts.length; await c.close();
}));
await b.close(); await s.arreter();
process.exit(rouges ? 1 : 0);
