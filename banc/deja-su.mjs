#!/usr/bin/env node
/* CE QUE STONEFOLIO SAIT DÉJÀ NE SE REDEMANDE PAS (THO-197, lot 2, v=135), dans un vrai navigateur, à
   trois largeurs, sur une base qui garde ce qu'on écrit. Un locataire part du loyer de la fiche ; une
   visite rappelle la fiche et y reporte ce qu'elle a relevé ; une charge connue se reprend d'un geste ;
   l'annuaire montre l'agence d'une fiche ; choisir un bien remplit la simulation, et l'apport suit le
   montant ; le dossier banque présente l'emprunteur et se souvient de lui.
   Usage : node banc/deja-su.mjs [--captures=dossier]. Code 0 si tout passe. */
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
  const defauts = [], c = await b.newContext({ viewport: { width, height }, hasTouch: doigt, isMobile: doigt, deviceScaleFactor: captures ? 2 : 1, colorScheme: 'dark', acceptDownloads: true });
  await c.route(u => !u.href.startsWith(s.url), r => r.abort());
  const donnees = jeu({});
  donnees.tables.bank_presets = [{ key: 'credit-agricole', nom: 'Banque Exemple', actif: true, ordre: 1, couleur_primaire: '#0a6b4e', couleur_secondaire: '#12a072', couleur_accent: '#f0b429' }];
  Object.assign(donnees.tables.biens.find(x => x.id === 'bien-t4'), { loyer_en_etat: 2800, charges_locataire_etat: 120, fiscalite: { loyer_meuble: 3100 } });
  Object.assign(donnees.tables.sci[0].associes[0], { revenus_mensuels: 3500 });
  await c.addInitScript(d => { window.__BANC = d; }, { ...donnees, vivante: true });
  const p = await c.newPage();
  p.setDefaultTimeout(6000);
  p.on('pageerror', e => defauts.push('erreur de script : ' + e));
  // Une capture se prend au repos : ni notification du geste d'avant, ni fenêtre en train d'apparaître.
  const photo = async nom => { if (!captures) return; await p.waitForTimeout(300); await p.evaluate(() => document.querySelectorAll('.notif').forEach(n => n.classList.remove('show')));
    await p.waitForTimeout(250); await p.screenshot({ path: path.join(captures, `deja-su-${width}-${nom}.png`) }); };
  const attendre = (vrai, quoi) => { if (!vrai) defauts.push(quoi); };
  const egal = (vu, attendu, quoi) => attendre(JSON.stringify(vu) === JSON.stringify(attendu), `${quoi} : ${JSON.stringify(vu)}`);
  const lignes = t => p.evaluate(async t => (await db.from(t).select('*')).data, t);
  const valeur = async id => nu(await p.inputValue('#' + id));
  const dit = async id => await p.locator('#' + id).isVisible() ? nu(await p.locator('#' + id).innerText()) : null;
  // La liste d'origine : sur ordinateur, elle est habillée ; son `change` est celui que l'application écoute.
  const choisir = (id, v) => p.evaluate(([i, x]) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]);
  const frapper = async (id, texte) => { await p.locator('#' + id).click(); await p.locator('#' + id).fill(''); await p.locator('#' + id).pressSequentially(texte, { delay: 15 }); };
  const deborde = async ou => { const d = await p.evaluate(l => document.documentElement.scrollWidth - l, width); attendre(d <= 0, `${ou} dépasse de ${d} px`);
    const sort = await p.evaluate(() => [...document.querySelectorAll('.adm-modal, .modal-overlay.open .modal')].filter(m => m.checkVisibility()).flatMap(m => [...m.querySelectorAll('input, select, button, p, span, label')]
      .filter(e => e.checkVisibility() && !e.closest('.sf-sr-only') && e.getBoundingClientRect().right > m.getBoundingClientRect().right + 1).map(e => e.id || e.className)).slice(0, 3));
    attendre(!sort.length, `${ou} : sort de sa fenêtre : ${sort}`); };
  try {
    await p.goto(s.url + '/index.html');
    await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allLocataires.length > 0, null, { timeout: 20000 });

    // 1. Un nouveau locataire part de la fiche du bien.
    await p.evaluate(() => openLocataireModal(null));
    egal(await valeur('loc-loyer'), '', 'sans bien, un loyer apparaît');
    await choisir('loc-bien', 'bien-t4');
    egal([await valeur('loc-loyer'), await valeur('loc-charges'), await dit('loc-loyer-dit')], ['2 800', '120', 'D’après la fiche du bien'], 'le loyer de la fiche');
    await choisir('loc-type-bail', 'Meublé');
    egal([await valeur('loc-loyer'), await dit('loc-loyer-dit'), await dit('loc-charges-dit')], ['3 100', 'Le loyer meublé de la fiche du bien', 'D’après la fiche du bien'], 'le loyer meublé');
    attendre(/Au plus deux mois de loyer hors charges : 6 200 €/.test(await dit('loc-depot-max')), 'le dépôt d’un meublé : ' + await dit('loc-depot-max'));
    await choisir('loc-type-bail', 'Vide');
    await frapper('loc-loyer', '2750');
    egal(await dit('loc-loyer-dit'), null, 'une saisie se dit encore « d’après la fiche »');
    attendre(/Au plus un mois de loyer hors charges : 2 750 €.*article 22/.test(await dit('loc-depot-max')), 'le dépôt ne suit pas le loyer écrit : ' + await dit('loc-depot-max'));
    await p.locator('#loc-depot').scrollIntoViewIfNeeded(); await photo('1-locataire'); await deborde('le nouveau locataire');
    await p.locator('#loc-depot-max button').click();
    egal([await valeur('loc-depot'), await dit('loc-depot-max')], ['2 750', null], 'le dépôt repris');
    await choisir('loc-type-bail', 'Meublé');
    egal(await valeur('loc-loyer'), '2750', 'changer de bail remplace une saisie');
    attendre(!await p.locator('#loc-profession').isVisible(), 'le dossier du candidat est ouvert');
    await p.locator('#loc-dossier summary').click();
    await p.fill('#loc-profession', 'Infirmière'); await p.fill('#loc-revenus', '2 450');
    await photo('2-dossier'); await deborde('le dossier du candidat');
    await p.locator('#loc-dossier summary').click();
    egal(await dit('loc-dossier-dit'), 'Infirmière · 2 450 € par mois', 'le dossier replié ne dit pas ce qu’il garde');
    await p.fill('#loc-nom', 'Essai');
    await p.click('#adm-modal-save');
    await p.waitForFunction(() => allLocataires.some(l => l.nom === 'Essai'));
    const loc = (await lignes('locataires')).find(l => l.nom === 'Essai');
    egal([loc.loyer_bail_hc, loc.charges_bail, loc.depot_garantie, loc.profession, loc.revenus_mensuels], [2750, 120, 2750, 'Infirmière', 2450], 'le locataire s’écrit mal');

    // 2. La visite : la fiche se rappelle, ce qu'on relève s'y reporte, une ligne se décoche.
    await p.evaluate(() => openNouvelleVisite('bien-long'));
    await p.locator('#v-adresse').waitFor();
    egal([await valeur('v-adresse'), await dit('g-travaux-fiche'), await dit('g-charges_annuelles-fiche')], ['', 'Sur la fiche : 3 800 €.', 'Sur la fiche : 1 200 € par an.'], 'ce que la fiche sait');
    await p.fill('#v-adresse', '4 rue de l’Exemple, 69004 Lyon');
    await p.fill('#g-travaux', '25 000'); await p.fill('#g-charges_annuelles', '1 800');
    await p.locator('#g-travaux').scrollIntoViewIfNeeded(); await photo('3-visite'); await deborde('la saisie d’une visite');
    await p.click('#v-enregistrer');
    const boite = p.locator('#sf-confirm');
    await boite.waitFor();
    egal((await boite.locator('.sfc-report').allInnerTexts()).map(nu), ['Adresse : 4 rue de l’Exemple', 'Travaux : 3 800 € → 25 000 €', 'Charges de copropriété, par an : 1 200 € → 1 800 €'], 'ce que la visite propose');
    await photo('4-reporter'); await deborde('le report sur la fiche');
    await boite.locator('.sfc-report', { hasText: 'Charges' }).click();
    await boite.getByRole('button', { name: 'Mettre la fiche à jour' }).click();
    await p.locator('.sff-kpi', { hasText: 'Travaux à prévoir' }).waitFor();
    await p.waitForFunction(() => !document.getElementById('sf-confirm'));
    const fiche = (await lignes('biens')).find(x => x.id === 'bien-long');
    egal([fiche.adresse, fiche.travaux, fiche.charge_copro], ['4 rue de l’Exemple', 25000, 100], 'la fiche après la visite');
    // Ce qu'on a décoché reste à un geste, seul, en une phrase.
    await p.getByRole('button', { name: 'Mettre la fiche à jour' }).click();
    attendre(/Compter 1 800 € de copropriété par an/.test(nu(await boite.innerText())), 'une seule information : ' + nu(await boite.innerText()));
    await boite.getByRole('button', { name: 'Remplacer' }).click();
    await p.waitForFunction(() => !document.querySelector('[onclick="sfcReporterIci()"]'));
    await photo('5-lecture'); await deborde('la lecture d’une visite');
    // Une seconde visite reprend l'adresse, et ne repropose rien.
    await p.evaluate(() => openNouvelleVisite('bien-long'));
    await p.locator('#v-adresse').waitFor();
    egal([await valeur('v-adresse'), await dit('v-adresse-dit')], ['4 rue de l’Exemple', 'D’après la fiche du bien'], 'l’adresse reprise');
    await p.click('#v-enregistrer');
    await p.locator('.sff-kpis').waitFor(); await p.waitForTimeout(250);
    attendre(!await boite.isVisible(), 'une visite qui n’apprend rien pose une question');

    // 3. La charge : le montant de la fiche, à sa fréquence.
    await p.evaluate(() => { mfTab = 'suivi'; mfSuiviBienFilter = 'bien-immeuble'; navigate('module-financier'); });
    await p.locator('.mfx-grille').waitFor();
    await p.evaluate(() => mfOpenChargeModal({ bien_id: 'bien-immeuble' }));
    await choisir('charge-categorie', 'Copropriété');
    egal(await dit('charge-fiche'), 'La fiche du bien compte 378 € par trimestre. Reprendre ce montant', 'la copropriété');
    await choisir('charge-categorie', 'Taxe foncière');
    await p.locator('#charge-fiche').scrollIntoViewIfNeeded(); await photo('6-charge'); await deborde('la charge proposée');
    await p.locator('#charge-fiche button').click();
    egal([await valeur('charge-montant'), await p.inputValue('#charge-frequence'), await p.isChecked('#charge-lissable'), await dit('charge-fiche')], ['2 016', 'Annuelle', true, null], 'la taxe reprise');
    if (!doigt) egal(nu(await p.locator('.sf-pick:has(#charge-frequence) .sf-pick__btn').innerText()), 'Annuelle', 'la liste affiche');
    await p.click('#charge-ok');
    await p.locator('.mfx-charge', { hasText: 'Taxe foncière' }).waitFor();
    egal((await lignes('charges_reelles')).filter(x => x.categorie === 'Taxe foncière').map(x => [x.montant, x.frequence, x.lissable]), [[2016, 'Annuelle', true]], 'la taxe en base');

    // 4. L'agence : de la fiche à l'annuaire, puis de l'annuaire à une autre fiche.
    await p.evaluate(() => editBien('bien-long'));
    await p.locator('[data-sec="annonce"] summary').click();
    await p.fill('#f-inter', 'Agence du Parc'); await p.fill('#f-tel', '04 78 00 00 01');
    await p.click('#btn-save');
    await p.waitForFunction(() => currentPage === 'bien-detail');
    await p.evaluate(() => { navigate('administration'); }); await p.locator('#adm-onglets').waitFor();
    await p.waitForFunction(() => allSCI.length); await p.evaluate(() => switchAdminTab('annuaire'));
    const carte = p.locator('.contact-card', { hasText: 'Agence du Parc' });
    attendre(/04 78 00 00 01.*T2 lumineux/.test(nu(await carte.innerText())), 'la carte de l’agence : ' + nu(await carte.innerText()));
    egal((await lignes('contacts')).length, 1, 'l’annuaire recopie sans qu’on le demande');
    await photo('7-annuaire'); await deborde('l’annuaire');
    await carte.click();
    egal([await valeur('ct-nom'), await valeur('ct-tel'), await p.inputValue('#ct-role')], ['Agence du Parc', '04 78 00 00 01', 'Agent immobilier'], 'le contact prérempli');
    await p.fill('#ct-prenom', 'Noa'); await p.fill('#ct-email', 'noa@exemple.fr');
    await p.click('#adm-modal-save');
    await p.waitForFunction(() => allContacts.length === 2);
    egal(await p.locator('.contact-card', { hasText: 'Agence du Parc' }).count(), 1, 'l’agence en double');
    await p.evaluate(() => editBien('bien-t4'));
    await p.locator('[data-sec="annonce"] summary').click();
    await p.locator('#f-inter').click();
    await p.waitForFunction(() => document.querySelectorAll('#sf-inter-liste option').length > 1);
    await p.fill('#f-inter', 'Noa Agence du Parc');
    egal([await valeur('f-tel'), await valeur('f-mail'), await dit('f-mail-dit')], ['04 78 00 00 01', 'noa@exemple.fr', 'D’après votre annuaire'], 'le contact choisi');
    await p.locator('#f-inter').scrollIntoViewIfNeeded(); await photo('8-intermediaire'); await deborde('l’intermédiaire');
    await p.evaluate(() => { sfnModifie = false; });
    // En ligne, sur la fiche : le nom choisi apporte le téléphone et le mail.
    const t3 = await p.evaluate(() => allBiens.find(x => x.titre.startsWith('T3')).id);
    await p.evaluate(id => sfOuvrirFiche(id, 'nego'), t3);
    await p.locator('[data-field="intermediaire"]').click();
    const enLigne = p.locator('[data-field="intermediaire"] input');
    await p.waitForFunction(() => document.querySelector('[data-field="intermediaire"] input')?.getAttribute('list') === 'sf-inter-liste');
    await enLigne.fill('Noa Agence du Parc'); await enLigne.press('Enter');
    await p.locator('[data-field="telephone"]', { hasText: '04 78 00 00 01' }).waitFor();
    const t3Fiche = (await lignes('biens')).find(x => x.id === t3);
    egal([t3Fiche.intermediaire, t3Fiche.telephone, t3Fiche.mail], ['Noa Agence du Parc', '04 78 00 00 01', 'noa@exemple.fr'], 'la fiche éditée en ligne');

    // 5. La simulation : choisir le bien, puis l'apport tapé au clavier.
    await p.evaluate(() => openNouvelleSimulation());
    await p.locator('#s-montant').waitFor();
    attendre(!await p.locator('#sfs-apport').isVisible(), 'un apport sans bien');
    await choisir('s-bien', 'bien-immeuble');
    await p.waitForFunction(() => document.getElementById('s-montant').value !== '');
    egal([await dit('sfs-cout'), await valeur('s-montant'), await valeur('s-revenus'), await dit('s-revenus-dit'), await dit('s-loyer-banque-dit')],
      ['Coût de l’opération : 728 200 €, frais et travaux compris, d’après la fiche du bien.', '728 200', '3 500', 'D’après l’associé de SCI Exemple', 'D’après la fiche du bien'], 'ce que la fiche apporte');
    await frapper('s-apport', '30000');
    egal([await valeur('s-montant'), nu(await p.locator(width > 1000 ? '#sfs-r-mens' : '#sfs-barre-mens').innerText())].map((x, i) => i ? /\d/.test(x) : x), ['698 200', true], 'le montant ne suit pas l’apport');
    await p.locator('#s-apport').scrollIntoViewIfNeeded(); await photo('9-apport'); await deborde('la simulation');
    await frapper('s-montant', '700000');
    egal(await valeur('s-apport'), '28 200', 'l’apport ne suit pas le montant');
    await p.fill('#s-taux', '3,4');
    await p.click('#sfs-enregistrer');
    await p.locator('.sfs-lines').first().waitFor();
    attendre(/Coût de l’opération 728 200 € Votre apport 28 200 € Montant emprunté 700 000 €/.test(nu(await p.locator('.sfs-lines').first().innerText())), 'la lecture : ' + nu(await p.locator('.sfs-lines').first().innerText()).slice(0, 120));
    await p.locator('.sfs-lines').first().scrollIntoViewIfNeeded(); await photo('10-lecture'); await deborde('la lecture d’une simulation');
    const sim = (await lignes('simulations_credit')).find(x => x.montant_emprunte === 700000);
    egal([sim?.revenus_mensuels, sim?.loyer_exige_banque, 'apport' in (sim || {})], [3500, 4200, false], 'la simulation en base');

    // Une offre importée sans bien (le cas réel) : choisir le bien apporte le loyer, ses chiffres restent.
    await p.evaluate(async () => { await db.from('simulations_credit').insert({ id: 'sim-seule', user_id: 'u1', bien_id: null, nom_simulation: 'Offre importée', montant_emprunte: 160000, taux_interet: 3.3, duree_ans: 25, revenus_mensuels: 0, loyer_exige_banque: 0, retenue: false }); openEditSimulation('sim-seule'); });
    await p.locator('#s-montant').waitFor(); await p.waitForFunction(() => document.getElementById('s-montant').value !== '');
    await choisir('s-bien', 'bien-long');
    await p.waitForFunction(() => document.getElementById('s-loyer-banque').value !== '');
    egal([await valeur('s-nom'), await valeur('s-montant'), await valeur('s-duree'), await valeur('s-loyer-banque'), await dit('s-loyer-banque-dit')], ['Offre importée', '160 000', '25', '700', 'D’après la fiche du bien'], 'une offre importée sans bien');
    await p.evaluate(() => { sfsModifie = false; });

    // 6. Le dossier banque en nom propre : la situation se demande, se garde, et ne concerne pas une SCI.
    await p.evaluate(() => { currentProfile.phone = '06 00 00 00 00'; sfOuvrirFiche('bien-t4', 'finances'); return openDossierModal('bien-t4'); });
    await p.locator('#bkdoc-emprunteur').waitFor();
    await p.fill('#bkdoc-profession', 'Infirmière'); await choisir('bkdoc-type_contrat', 'CDI');
    await photo('11-dossier'); await deborde('la fenêtre du dossier banque');
    const sciId = await p.evaluate(() => allBiens.find(x => x.id === 'bien-immeuble').sci_id);
    await choisir('bkdoc-sci', sciId);
    attendre(!await p.locator('#bkdoc-emprunteur').isVisible(), 'une SCI emprunte, et on demande votre situation');
    await choisir('bkdoc-sci', '');
    if (width > 1000) {   // le PDF entier, une fois : ses pages, et ce qui se garde
      const [pdf] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.click('#adm-modal-save')]);
      attendre(/Demande_de_financement/.test(pdf.suggestedFilename()), 'le nom du dossier : ' + pdf.suggestedFilename());
      egal((await lignes('user_preferences'))[0].emprunteur, { profession: 'Infirmière', employeur: '', type_contrat: 'CDI' }, 'la situation gardée');
      await p.evaluate(() => openDossierModal('bien-t4')); await p.locator('#bkdoc-emprunteur').waitFor();
      egal([await valeur('bkdoc-profession'), await p.inputValue('#bkdoc-type_contrat')], ['Infirmière', 'CDI'], 'le dossier suivant la redemande');
    }
  } catch (e) { defauts.push('interrompu : ' + String(e.message).split('\n').slice(0, 3).join(' ')); await photo('echec'); }
  console.log(`${width} px : ${defauts.length ? 'ROUGE\n  - ' + defauts.join('\n  - ') : 'vert'}`);
  rouges += defauts.length; await c.close();
}));
await b.close(); await s.arreter();
process.exit(rouges ? 1 : 0);
