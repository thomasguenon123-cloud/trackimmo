#!/usr/bin/env node
/* UNE DONNÉE SAISIE SE RETROUVE LÀ OÙ ON L'ATTEND (THO-197), dans un vrai navigateur, à trois
   largeurs, sur une base qui garde ce qu'on écrit. Le locataire dont on donne la date d'entrée
   devient « Actif », ses loyers naissent, le comparateur et la simulation prennent son loyer ;
   une échéance cochée a sa suivante, une note ne la remet pas à faire, son rappel se voit à
   l'accueil ; un contact rattaché à une SCI se voit des deux côtés. L'achat demande le prix payé et
   la date, et les chiffres les suivent ; une charge mensuelle compte chaque mois, et son montant
   change sans toucher au passé (v=133).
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
  // La date se fige : en janvier, aucun loyer de l'année n'est encore échu, et la question attendue ne se pose pas (THO-201).
  const p = await c.newPage(); await p.clock.setFixedTime(new Date('2026-12-26T10:00:00'));
  p.setDefaultTimeout(6000);
  p.on('pageerror', e => defauts.push('erreur de script : ' + e));
  const photo = nom => captures && p.screenshot({ path: path.join(captures, `suite-${width}-${nom}.png`) });
  const attendre = (vrai, quoi) => { if (!vrai) defauts.push(quoi); };
  const lignes = t => p.evaluate(async t => (await db.from(t).select('*')).data, t);
  const deborde = async ou => { const d = await p.evaluate(l => document.documentElement.scrollWidth - l, width); attendre(d <= 0, `${ou} dépasse de ${d} px`);
    const sort = await p.evaluate(() => { const m = document.querySelector('.modal-overlay.open .modal'), c = document.getElementById('detail-content'); return m ? Math.round(c.getBoundingClientRect().bottom - m.getBoundingClientRect().bottom) : 0; });
    attendre(sort <= 0, `${ou} : le contenu sort du cadre de ${sort} px`); };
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
    await p.getByRole('button', { name: 'Oui, déjà encaissé', exact: true }).click();   // un seul loyer échu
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

    // 5. L'achat : le prix payé et la date.
    await p.evaluate(() => { sfOuvrirFiche('bien-long', 'finances'); });
    await p.locator('.sff-kpis').first().waitFor();
    await p.evaluate(() => bdDemarrerAcquisition('bien-long'));
    await p.locator('#acq-prix').waitFor();
    attendre(/^160\s000$/.test(await p.inputValue('#acq-prix')), 'le prix affiché n’est pas repris : ' + await p.inputValue('#acq-prix'));
    await p.getByRole('button', { name: 'Oui, ce bien est acheté' }).click();
    attendre(await p.locator('#acq-date-err').isVisible(), 'une date oubliée ne se dit pas');
    await p.fill('#acq-prix', '150 000');
    await date('acq-date', '2026-11-11');
    attendre(await p.inputValue('#acq-date') === '2026-11-11', 'la date d’achat se tape mal');
    await photo('7-achat'); await deborde('l’achat');
    await p.getByRole('button', { name: 'Oui, ce bien est acheté' }).click();
    await p.locator('.bd-choix', { hasText: 'En nom propre' }).click();
    await p.locator('.bd-choix', { hasText: 'Pas de locataire' }).click();
    await p.click('#bd-acq-ok');
    await p.locator('.bd-succes__t').waitFor();
    await photo('8-achete');
    const achete = (await lignes('biens')).find(b => b.id === 'bien-long');
    attendre(achete.prix_achat === 150000 && achete.date_achat === '2026-11-11' && achete.prix_affiche === 160000 && achete.frais_notaire === 10500, 'l’achat s’écrit mal : ' + JSON.stringify([achete.prix_achat, achete.date_achat, achete.prix_affiche, achete.frais_notaire]));
    await p.locator('.bd-acq').getByRole('button', { name: 'Fermer' }).click();
    await p.evaluate(() => sfOuvrirFiche('bien-long', 'finances'));
    await p.locator('.sff-kpi', { hasText: 'Prix payé' }).getByText(/annoncé 160\s000/).waitFor();
    await photo('9-fiche');
    await p.locator('.bd-date-achat').scrollIntoViewIfNeeded();
    await photo('10-cout'); await deborde('la fiche d’un bien acheté');
    // La date se corrige sur place, au clavier.
    await p.locator('[data-field="date_achat"]').click();
    await p.locator('[data-field="date_achat"] input').fill('2026-10-10');
    await p.keyboard.press('Enter');
    await p.locator('[data-field="date_achat"]', { hasText: '10 oct. 2026' }).waitFor();

    // 6. La charge mensuelle, puis son montant qui change.
    await p.evaluate(() => { mfTab = 'suivi'; mfSuiviBienFilter = 'bien-t4'; navigate('module-financier'); });
    await p.locator('.mfx-grille').waitFor();
    await p.evaluate(() => mfOpenChargeModal({ bien_id: 'bien-t4' }));
    const choisir = (id, v) => p.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]);
    await choisir('charge-categorie', 'Honoraires gestion');
    attendre(!await p.locator('#charge-bloc-rythme').isVisible(), 'une charge ponctuelle parle de fin');
    await p.fill('#charge-libelle', 'Agence du coin'); await p.fill('#charge-montant', '126'); await date('charge-date', '2026-03-03');
    await choisir('charge-frequence', 'Mensuelle');
    attendre(await p.locator('#charge-fin').isVisible() && !await p.locator('#charge-lissable').isVisible(), 'la fenêtre ne suit pas la fréquence');
    await p.locator('#charge-rythme').scrollIntoViewIfNeeded();
    await photo('11-charge'); await deborde('la fenêtre d’une charge');
    await p.click('#charge-ok');
    await p.locator('.mfx-charge', { hasText: 'Agence du coin' }).getByText(/126\s€ par mois depuis le 3 mars 2026/).waitFor();
    attendre(/1\s260\s€/.test(await p.locator('.mfx-charge', { hasText: 'Agence du coin' }).innerText()), 'dix mois à 126 € ne font pas 1 260 €');
    await p.locator('.mfx-charge', { hasText: 'Agence du coin' }).scrollIntoViewIfNeeded();
    await photo('12-suivi'); await deborde('le suivi');
    await p.locator('.mfx-charge', { hasText: 'Agence du coin' }).getByRole('button', { name: 'Modifier' }).click();
    attendre(!await p.locator('#charge-bloc-suite').isVisible(), 'rien n’a changé, et l’écran demande depuis quand');
    await p.fill('#charge-montant', '140');
    attendre(await p.locator('#charge-des').isVisible() && await p.inputValue('#charge-des') === await p.evaluate(() => sfChargeProchain(allChargesSaisies.find(c => c.libelle === 'Agence du coin'))), 'le prochain paiement n’est pas proposé');
    await p.fill('#charge-des', '2026-11-03');
    await p.locator('#charge-bloc-suite').scrollIntoViewIfNeeded();
    await photo('13-change'); await deborde('le changement de montant');
    await p.click('#charge-ok');
    await p.waitForFunction(() => document.querySelectorAll('.mfx-charge').length === 2);
    const mois = await p.evaluate(() => [2, 3, 10, 11, 12].map(m => mfChargesMois(allBiens.find(b => b.id === 'bien-t4'), m, 2026)));
    attendre(JSON.stringify(mois) === '[0,126,126,140,140]', 'le passé a bougé : ' + mois);
    await photo('14-suite');

    // 7. La taxe de l'an dernier se confirme depuis l'accueil.
    await p.evaluate(async () => {
      const { data } = await db.from('charges_reelles').insert({ user_id: 'u1', bien_id: 'bien-t4', categorie: 'Taxe foncière', libelle: 'Taxe foncière', montant: 1240, frequence: 'Annuelle', date_charge: '2025-10-15', date_fin: null, lissable: true, recuperable_locataire: false }).select().maybeSingle();
      mfChargesEcrites([data]); navigate('accueil');
    });
    const point = p.locator('.sf-alert', { hasText: 'à confirmer pour' });
    await point.scrollIntoViewIfNeeded(); await photo('15-accueil'); await deborde('l’accueil');
    await point.getByRole('button', { name: 'Confirmer' }).click();
    await p.fill('#charge-montant', '1 268');
    await photo('16-confirmer'); await deborde('la confirmation d’une charge annuelle');
    attendre(!await p.locator('#charge-fin').isVisible(), 'une charge annuelle demande une fin');
    await p.click('#charge-ok');
    await p.waitForFunction(() => !document.querySelector('.sf-alert')?.closest('section')?.innerText.includes('à confirmer pour'));
    attendre((await lignes('charges_reelles')).filter(c => c.categorie === 'Taxe foncière').map(c => c.montant).join() === '1240,1268', 'la taxe confirmée remplace l’ancienne');

    // 8. Une date d'achat donnée après coup : les loyers du vendeur sortent des chiffres, et reviennent si on l'efface (v=134).
    const loyersDuBien = () => p.evaluate(() => allLoyers.filter(l => l.bien_id === 'bien-immeuble').length);
    await p.evaluate(() => sfOuvrirFiche('bien-immeuble', 'finances'));
    await p.locator('[data-field="date_achat"]').click();
    attendre(await loyersDuBien() === 12, 'témoin : douze loyers avant la date');
    await p.locator('[data-field="date_achat"] input').fill('2026-10-10');
    await p.keyboard.press('Enter');
    await p.locator('[data-field="date_achat"]', { hasText: '10 oct. 2026' }).waitFor();
    attendre(await loyersDuBien() === 3, 'les loyers d’avant l’achat comptent encore : ' + await loyersDuBien());
    await p.evaluate(() => { mfTab = 'suivi'; mfSuiviBienFilter = 'bien-immeuble'; navigate('module-financier'); });
    await p.locator('.mfx-grille').waitFor();
    attendre(await p.locator('td[title*="avant votre achat"]').count() === 9, 'la grille ne dit pas « avant votre achat »');
    await photo('17-avant-achat'); await deborde('le suivi d’un bien récent');
    await p.evaluate(() => editBien('bien-immeuble'));
    await p.locator('#f-date-achat').waitFor();
    attendre(await p.inputValue('#f-date-achat') === '2026-10-10', 'le formulaire ne reprend pas la date');
    // Le statut d'un bien acheté est grisé : la liste d'origine se lisait en double derrière son bouton.
    if (!doigt) await p.locator('.sf-pick:has(#f-statut-affiche) .sf-pick__btn').waitFor();
    const statuts = await p.evaluate(() => { const s = document.getElementById('f-statut-affiche'), b = s.closest('.sf-pick')?.querySelector('.sf-pick__btn');
      return [s, b].filter(e => e && e.checkVisibility() && getComputedStyle(e).opacity !== '0').length; });
    attendre(statuts === 1, `le statut grisé se lit ${statuts} fois`);
    await p.locator('#f-date-achat').scrollIntoViewIfNeeded(); await photo('18-formulaire'); await deborde('le formulaire');
    await p.fill('#f-date-achat', '');
    await p.click('#btn-save');
    await p.waitForFunction(() => currentPage === 'bien-detail' && allLoyers.filter(l => l.bien_id === 'bien-immeuble').length === 12);
    attendre((await lignes('loyers_mensuels')).filter(l => l.bien_id === 'bien-immeuble').length === 12, 'un loyer a été effacé en base');
  } catch (e) { defauts.push('interrompu : ' + String(e.message).split('\n').slice(0, 3).join(' ')); await photo('echec'); }
  console.log(`${width} px : ${defauts.length ? 'ROUGE\n  - ' + defauts.join('\n  - ') : 'vert'}`);
  rouges += defauts.length; await c.close();
}));
await b.close(); await s.arreter();
process.exit(rouges ? 1 : 0);
