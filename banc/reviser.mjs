#!/usr/bin/env node
/* RÉVISER LE LOYER (THO-12), la fenêtre, dans un vrai navigateur, à trois largeurs.
   De la carte du locataire au loyer changé, puis retour en arrière : rien ne s'affiche avant les
   réponses ; le montant et la date se tapent au clavier sans perdre la main ; un montant trop haut
   est refusé sur son champ ; un clic donné en quittant un champ compte ; ce qui part en base est ce
   qui est à l'écran, et rien d'autre ; une coupure au milieu se répare ; une fiche complétée ramène ici.
   Puis la lettre : les adresses une fois, le texte copié, et le vrai PDF, relu par un lecteur de PDF.
   L'horloge est figée au 25/12/2026 : l'exemple est celui de service-public (600 €, puis 606,91 €).
   Usage : node banc/reviser.mjs [--captures=dossier]. Code 0 si tout passe. */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { demarrer } from './serveur.mjs';
import { jeu } from './donnees.mjs';

const captures = (process.argv.find(a => a.startsWith('--captures=')) || '').slice(11);
const { chromium } = createRequire(import.meta.url)('playwright');
const s = await demarrer(), b = await chromium.launch();
let rouges = 0;
await Promise.all([[1280, 900, false], [820, 1180, true], [390, 844, true]].map(async ([width, height, doigt]) => {
  const defauts = [], c = await b.newContext({ viewport: { width, height }, hasTouch: doigt, isMobile: doigt, deviceScaleFactor: captures ? 2 : 1, colorScheme: 'dark', locale: 'fr-FR', permissions: ['clipboard-read', 'clipboard-write'] });
  await c.route(u => !u.href.startsWith(s.url), r => r.abort());
  const d = jeu({}), bail = d.tables.locataires.find(l => l.id === 'loc-2');
  Object.assign(bail, { date_entree: '2025-07-20', irl_trimestre: 2, irl_annee: 2025, jour_paiement: 5 });
  Object.assign(d.tables.biens.find(x => x.id === bail.bien_id), { mode_detention: 'propre', sci_id: null });
  // Quatre loyers encaissés, décembre en attente, et octobre noté à un autre montant puis payé.
  for (const mois of [8, 9, 10, 11, 12]) d.tables.loyers_mensuels.push({ id: 'r-' + mois, user_id: 'u1', bien_id: bail.bien_id, locataire_id: 'loc-2', annee: 2026, mois,
    loyer_du: 600, charges_dues: 60, statut: mois < 12 ? 'Payé' : 'En attente', montant_encaisse: mois < 12 ? 600 : null, charges_encaissees: mois < 12 ? 60 : null });
  await c.addInitScript(x => { window.__BANC = x; }, d);
  const p = await c.newPage();
  await p.clock.setFixedTime(new Date('2026-12-25T10:00:00'));
  p.setDefaultTimeout(5000);
  p.on('pageerror', e => defauts.push('erreur de script : ' + e));
  const photo = nom => captures && p.screenshot({ path: path.join(captures, `reviser-${width}-${nom}.png`) });
  const attendre = (vrai, quoi) => { if (!vrai) defauts.push(quoi); };
  const fenetre = p.locator('#modal-detail .bd-acq'), texte = async () => (await fenetre.innerText()).replace(/[\u00A0\u202F]/g, ' ');
  const dit = async (motif, quoi) => { const t = await texte(); attendre(motif.test(t), `${quoi} : « ${t.replace(/\s+/g, ' ').slice(0, 260)} »`); };
  const base = () => p.evaluate(() => { const l = window.__BANC.tables.locataires.find(x => x.id === 'loc-2');
    return { loyer: l.loyer_bail_hc, revisions: l.revisions, lignes: window.__BANC.tables.loyers_mensuels.filter(x => x.locataire_id === 'loc-2').map(x => x.loyer_du) }; });
  const bouton = nom => fenetre.getByRole('button', { name: nom, exact: true });
  const deborde = async ou => { const x = await p.evaluate(() => { return Math.max(...[...document.querySelectorAll('#detail-content, #detail-content .bd-acq__corps')].map(z => z.scrollWidth - z.clientWidth)); }); attendre(x <= 0, `${ou} déborde de ${x} px`); };
  const carte = p.locator('.mfx-loccard', { hasText: 'Sacha' });
  const ouvrir = async () => { await carte.getByRole('button', { name: 'Réviser le loyer' }).click(); await p.waitForSelector('#modal-detail .bd-step-pied'); await p.waitForFunction(() => sfRev?.vue !== 'lecture'); };
  // Un PDF relu par pdf.js, celui du site : ses mots dans l'ordre, ses pages, ses polices.
  const lirePdf = octets => p.evaluate(async b64 => {
    await sfChargerBiblio('pdfjs');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdfjs-3.11.174/pdf.worker.min.js';
    const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(b64), x => x.charCodeAt(0)), isEvalSupported: false }).promise;
    const t = []; for (let i = 1; i <= doc.numPages; i++) t.push(...(await (await doc.getPage(i)).getTextContent()).items.map(x => x.str));
    return { pages: doc.numPages, texte: t.join(' ') };
  }, octets.toString('base64'));
  const mots = t => t.normalize('NFKC').split(/\s+/).filter(m => m && m !== ':').sort().join(' ');
  const taper = async (id, touches) => { await p.locator(id).scrollIntoViewIfNeeded(); await p.focus(id); for (const x of touches) await p.keyboard.press(x); };
  try {
    await p.goto(s.url + '/index.html');
    await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allLocataires.length > 1, null, { timeout: 20000 });
    // L'accueil la signale et y mène. L'échéancier dit le dernier jour quand il approche.
    const aTraiter = p.locator('.sf-alert', { hasText: '1 loyer peut être révisé' });
    attendre(/Sacha Exemple : la hausse se demande jusqu’au 19 juillet 2027/.test((await aTraiter.innerText()).replace(/[\u00A0\u202F]/g, ' ')), 'l’accueil ne dit pas qui, ni jusqu’à quand : ' + await aTraiter.innerText());
    await aTraiter.scrollIntoViewIfNeeded(); await photo('accueil');
    await aTraiter.getByRole('button', { name: 'Réviser' }).click();
    await p.waitForSelector('#rv-passoire-non');
    await bouton('Annuler').click();
    await p.evaluate(() => navigate('locataires'));
    await p.waitForSelector('.mfx-loccard');
    await p.evaluate(() => { allLocataires.find(l => l.id === 'loc-2').date_entree = '2025-02-10'; renderMfLocataires(document.getElementById('mf-content')); });
    const echeance = p.locator('.mfp-jour--revision');
    attendre(await echeance.count() === 1 && /Dernier jour pour réviser le loyer — Sacha Exemple/.test(await echeance.innerText()), 'l’échéancier ne dit pas le dernier jour');
    if (await echeance.count()) { await echeance.scrollIntoViewIfNeeded(); await photo('echeancier'); attendre(await echeance.getByRole('button', { name: 'Réviser' }).isVisible(), 'l’échéancier ne mène pas à la révision'); }
    await p.evaluate(() => { allLocataires.find(l => l.id === 'loc-2').date_entree = '2025-07-20'; renderMfLocataires(document.getElementById('mf-content')); });
    attendre(/Révision possible · jusqu’au 19 juillet 2027/.test(await carte.innerText()), 'la carte ne dit pas que la révision est possible : ' + (await carte.innerText()).replace(/\s+/g, ' '));

    // Rien ne s'affiche ni ne s'enregistre avant les deux réponses.
    await ouvrir();
    attendre(!/€/.test(await texte()) && await bouton('Enregistrer la révision').isDisabled(), 'un montant s’affiche avant les réponses');
    attendre(!await p.locator('#modal-detail .btn-close').isVisible(), 'la fenêtre verrouillée montre sa croix');
    await photo('questions');
    await p.click('#rv-ailleurs-non');
    attendre(await p.evaluate(() => document.activeElement?.id) === 'rv-ailleurs-non', 'la réponse donnée perd la main');
    attendre(!/€/.test(await texte()), 'un montant s’affiche avant la seconde réponse');
    await p.click('#rv-passoire-non');
    await dit(/600,00 €[\s\S]*146,68[\s\S]*148,37[\s\S]*606,91 €/, 'le calcul officiel');
    const vu = await p.evaluate(() => document.getElementById('rv-montants').getBoundingClientRect().top < innerHeight * 0.9);
    attendre(vu, 'le calcul s’ouvre hors de l’écran');
    await photo('calcul');

    // Un montant au-dessus du plafond : refusé en quittant le champ, pas pendant la frappe.
    await p.evaluate(() => { document.getElementById('rv-loyer').__lui = true; });
    await p.fill('#rv-loyer', '');
    await taper('#rv-loyer', '700');
    attendre(!await p.locator('#rv-loyer-err').isVisible(), 'l’erreur se dit pendant la frappe');
    attendre(await p.evaluate(() => document.activeElement?.__lui === true), 'le champ du loyer perd la main');
    await p.locator('#rv-loyer').blur();
    attendre(/606,91\s€ au plus/.test(await p.locator('#rv-loyer-err').innerText()) && await bouton('Enregistrer la révision').isDisabled(), 'un loyer trop haut passe');
    await photo('trop-haut');

    // La demande, tapée au clavier : le champ garde la main, les loyers suivent. Le 9 septembre :
    // l'ordre du jour et du mois dépend de la langue du navigateur, et le loyer du 5 est passé.
    await p.evaluate(() => { document.getElementById('rv-demande').__lui = true; });
    if (doigt) await p.fill('#rv-demande', '2026-09-09'); else await taper('#rv-demande', '09092026');
    const champ = await p.evaluate(() => { const x = document.getElementById('rv-demande'); return JSON.stringify([x.value, !!x.__lui]); });
    attendre(champ === '["2026-09-09",true]', 'la date se tape mal : ' + champ);
    await p.fill('#rv-loyer', '605');
    await dit(/Premier loyer au nouveau montant : octobre 2026/, 'le premier loyer concerné');
    await dit(/5,00 € de plus par mois/, 'la hausse en clair');
    await dit(/Un loyer passe de 600,00 € à 605,00 € · décembre 2026/, 'le loyer en attente suit');
    await dit(/Deux loyers déjà encaissés gardent leur montant : à vérifier de votre côté · octobre, novembre 2026/, 'les loyers encaissés sont signalés');
    await p.locator('#rv-ok').scrollIntoViewIfNeeded(); await deborde('la saisie'); await photo('loyers');

    // Le clic donné en quittant le champ n'est pas perdu.
    await p.focus('#rv-loyer');
    attendre((await base()).loyer === 600, 'quelque chose est parti avant « Enregistrer »');
    await bouton('Enregistrer la révision').click();
    await p.waitForSelector('#modal-detail .bd-succes__t');
    await dit(/605,00 € hors charges, dès octobre 2026/, 'la révision enregistrée');
    await dit(/Un loyer déjà inscrit est passé[\s\S]*Deux loyers encaissés/, 'le compte de ce qui a été écrit');
    await photo('succes');
    const apres = await base(), r = apres.revisions?.[0] || {};
    attendre(JSON.stringify([apres.loyer, apres.lignes, apres.revisions?.length]) === '[605,[600,600,600,600,605],1]', 'en base : ' + JSON.stringify(apres));
    attendre(JSON.stringify([r.date_revision, r.demande, r.premier_mois, r.loyer_avant, r.loyer_apres, r.loyer_max, r.passoire, r.dpe?.numero, r.indice?.apres])
      === '["2026-07-20","2026-09-09","2026-10",600,605,606.91,false,"2369E0000000A",{"trimestre":"2026-T2","valeur":148.37,"paru":"2026-07-12"}]', 'l’historique : ' + JSON.stringify(r));

    // La lettre. Deux adresses à donner, une fois : vides, elles sont réclamées sur leur champ.
    await bouton('Préparer la lettre').click();
    await bouton('Voir la lettre').click();
    attendre(await p.evaluate(() => document.activeElement?.id) === 'rv-ad-bailleur' && await p.locator('#rv-ad-bailleur-err').isVisible(), 'l’adresse manquante n’est pas réclamée sur son champ');
    await photo('adresses');
    await taper('#rv-ad-bailleur', '3 rue des Iris, 59000 Lille'); await taper('#rv-ad-logement', '12 rue des Lilas, appartement 4');
    await bouton('Voir la lettre').click();
    await p.waitForSelector('#rv-lettre');
    const gardees = await p.evaluate(() => [window.__BANC.prefs.adresse_bailleur, window.__BANC.tables.biens.find(x => x.id === sfRev.bien.id).adresse]);
    attendre(JSON.stringify(gardees) === '["3 rue des Iris, 59000 Lille","12 rue des Lilas, appartement 4"]', 'les adresses gardées : ' + JSON.stringify(gardees));
    // La demande date du 9 septembre : la lettre porte le jour où elle est écrite, et la rappelle.
    await dit(/Le 25 décembre 2026[\s\S]*12 rue des Lilas, appartement 4, 69007 Lyon[\s\S]*je vous ai demandé le 9 septembre 2026 la révision prévue au 20 juillet 2026[\s\S]*Loyer maximum \(600,00 × 148,37 ÷ 146,68\) : 606,91 €[\s\S]*Loyer demandé, hors charges : 605,00 €[\s\S]*665,00 € à régler[\s\S]*Banc Essai[\s\S]*3 rue des Iris/, 'la lettre');
    await deborde('la lettre'); await photo('lettre');
    const pied = await p.locator('#modal-detail .bd-step-pied .sf-btn').evaluateAll(x => x.map(b => { const q = b.getBoundingClientRect(); return q.bottom <= innerHeight && q.right <= innerWidth && q.height >= 40; }));
    attendre(pied.length === 3 && pied.every(Boolean), 'un bouton de la lettre est hors de l’écran ou trop petit : ' + pied);
    await bouton('Copier le texte').click();
    const [copie, affiche] = await p.evaluate(async () => [await navigator.clipboard.readText(), document.getElementById('rv-lettre').innerText]);
    attendre(copie.length > 900 && copie.trim() === affiche.trim(), 'le texte copié n’est pas celui qu’on lit');
    const [remis] = await Promise.all([p.waitForEvent('download'), bouton('Télécharger le PDF').click()]);
    const octets = fs.readFileSync(await remis.path());
    if (captures) fs.writeFileSync(path.join(captures, `reviser-${width}-lettre.pdf`), octets);
    attendre(remis.suggestedFilename() === '20261225_Revision_du_loyer_Exemple.pdf', 'le nom du PDF : ' + remis.suggestedFilename());
    const lu = await lirePdf(octets);
    attendre(lu.pages === 1 && octets.length < 120000, `le PDF : ${lu.pages} page(s), ${octets.length} octets`);
    attendre(mots(lu.texte) === mots(copie + ' Banc Essai Sacha Exemple 12 rue des Lilas, appartement 4 69007 Lyon'), 'le PDF ne dit pas la même chose que le texte : ' + lu.texte);
    // Des noms que les polices d'office d'un PDF n'écrivent pas ; un autre qu'aucune des nôtres n'écrit.
    const noms = await p.evaluate(async () => {
      const c = { ...sfReviserCourrier(), a: ['Nguyễn Thị Hồng', 'Łukasz Kovačević', 'Đorđe Şahin'] }, b = new Uint8Array(await (await sfCourrierPdf(c)).arrayBuffer());
      const refus = await sfCourrierPdf({ ...c, a: ['李 小龙'] }).then(() => 'accepté', e => e.dit);
      return [btoa(b.reduce((s, x) => s + String.fromCharCode(x), '')), refus];
    });
    attendre(/Nguyễn Thị Hồng Łukasz Kovačević Đorđe Şahin/.test((await lirePdf(Buffer.from(noms[0], 'base64'))).texte.replace(/\s+/g, ' ')), 'des noms sont abîmés dans le PDF');
    attendre(/ne s’écrit pas en PDF/.test(noms[1]), 'un nom illisible passe : ' + noms[1]);
    await bouton('Fermer').click();
    await p.waitForTimeout(500);
    attendre(/665 €/.test((await carte.innerText()).replace(/[\u00A0\u202F]/g, ' ')) && !/Révision possible/.test(await carte.innerText()), 'la carte ne suit pas : ' + await carte.innerText());

    // Rouverte : déjà révisé, l'historique, et le retour en arrière.
    await ouvrir();
    await dit(/Loyer déjà révisé[\s\S]*20 juillet 2027[\s\S]*605,00 € dès octobre 2026, au lieu de 600,00 €/, 'la révision faite');
    await deborde('l’historique');
    // La lettre se retrouve ici, sans redemander les adresses. Au nom d'une SCI, elle dit « nous ».
    await bouton('Lettre au locataire').click();
    await p.waitForSelector('#rv-lettre');
    await bouton('Modifier les adresses').click();
    attendre(await p.inputValue('#rv-ad-bailleur') === '3 rue des Iris, 59000 Lille', 'l’adresse gardée n’est pas reprise');
    await bouton('Fermer').click();
    await p.evaluate(() => { Object.assign(window.__BANC.tables.biens.find(x => x.id === 'bien-lyon') || {}, { mode_detention: 'sci', sci_id: window.__BANC.tables.sci[0].id }); return sfReviserDemarrer('loc-2'); });
    await bouton('Lettre au locataire').click();
    // Il manque la ville de son greffe : elle se demande une fois, le reste est repris.
    attendre(await p.inputValue('#rv-ad-siren') === '12345678900019' && await p.inputValue('#rv-ad-greffe') === '', 'les mentions de la SCI ne sont pas demandées');
    await deborde('les mentions d’une SCI'); await photo('mentions-sci');
    await p.fill('#rv-ad-greffe', 'Paris'); await bouton('Voir la lettre').click();
    await p.waitForSelector('#rv-lettre');
    attendre(await p.evaluate(() => window.__BANC.tables.sci[0].greffe_ville) === 'Paris', 'la ville du greffe n’est pas gardée');
    await dit(/nous vous avons demandé[\s\S]*Pour la SCI Exemple\s1 rue de l’Exemple\s75001 Paris\sSIREN 123 456 789 RCS Paris/, 'la lettre d’une SCI');
    await deborde('la lettre d’une SCI'); await photo('lettre-sci');
    await bouton('Fermer').click();
    await p.evaluate(() => sfReviserDemarrer('loc-2'));
    await bouton('Annuler la dernière révision').click();
    const question = p.locator('#sf-confirm');
    attendre(/Revenir à 600,00/.test(await question.innerText()), 'la confirmation ne dit pas le loyer qui revient');
    await photo('annuler');
    await question.locator('[data-rep="oui"]').click();
    await p.waitForSelector('#rv-passoire-non');
    const retour = await base();
    attendre(JSON.stringify([retour.loyer, retour.lignes, retour.revisions]) === '[600,[600,600,600,600,600],[]]', 'l’annulation : ' + JSON.stringify(retour));

    // Une coupure entre le bail et les loyers : la fenêtre le retrouve et propose de finir.
    await p.evaluate(() => { window.__BANC.refus = { loyers_mensuels: true }; });
    await p.click('#rv-passoire-non'); await p.click('#rv-ailleurs-non');
    await p.fill('#rv-demande', '2026-12-01');
    await bouton('Enregistrer la révision').click();
    await p.waitForFunction(() => /restés à l’ancien montant/.test(document.getElementById('detail-content').innerText));
    await dit(/Un loyer est à 600,00 € au lieu de 606,91 € · décembre 2026/, 'ce qui reste à faire');
    await photo('coupure');
    await p.evaluate(() => { window.__BANC.refus = null; });
    await bouton('Mettre ces loyers à jour').click();
    await p.waitForFunction(() => !/restés à l’ancien montant/.test(document.getElementById('detail-content').innerText));
    const fini = await base();
    attendre(JSON.stringify([fini.loyer, fini.lignes, fini.revisions.length]) === '[606.91,[600,600,600,600,606.91],1]', 'la reprise : ' + JSON.stringify(fini));
    await bouton('Fermer').click();

    // Une fiche incomplète : on y va, on la complète, on revient.
    await p.locator('.mfx-loccard', { hasText: 'Camille' }).getByRole('button', { name: 'Réviser le loyer' }).click();
    await p.waitForFunction(() => /type de ce bail/.test(document.getElementById('detail-content').innerText));
    await photo('refus');
    await bouton('Compléter la fiche du locataire').click();
    const main = await p.evaluate(() => { const x = document.activeElement; return x?.id === 'loc-type-bail' || !!x?.closest('.sf-pick')?.querySelector('#loc-type-bail'); });
    attendre(main, 'la fiche ne s’ouvre pas sur le type de bail');
    await p.evaluate(() => { const x = document.getElementById('loc-type-bail'); x.value = 'Vide'; x.dispatchEvent(new Event('change')); });
    await p.click('#adm-modal-save');
    await p.waitForFunction(() => /Que dit le bail/.test(document.getElementById('detail-content').innerText));
    // Le bail dit, il manque le DPE : le bien, sa section, puis retour au calcul.
    await p.evaluate(() => { sfReviserFermer(); Object.assign(window.__BANC.tables.locataires.find(x => x.id === 'loc-1'), { clause_revision: true, irl_trimestre: 1, irl_annee: 2025 }); return sfReviserDemarrer('loc-1'); });
    await dit(/Il faut d’abord le DPE/, 'le DPE manquant');
    await bouton('Renseigner le DPE').click();
    await p.waitForSelector('#f-dpe', { state: 'attached' });
    await p.waitForTimeout(250);
    await p.selectOption('#f-dpe', 'D');
    await p.check('#f-dpe-verifie');
    await p.fill('#f-dpe-date', '2025-05-05'); await p.fill('#f-dpe-numero', '2475E0000000A');
    await p.click('#btn-save');
    await p.waitForSelector('#rv-passoire-non');
    attendre(await p.evaluate(() => currentPage) === 'bien-detail', 'le bien enregistré n’est pas affiché derrière la fenêtre');
    await photo('retour-dpe');
    await bouton('Annuler').click();
    // Une fenêtre fermée reste dans la page, transparente : c'est sa classe qui le dit.
    attendre(!await p.evaluate(() => document.getElementById('modal-detail').classList.contains('open')), '« Annuler » ne ferme pas');
  } catch (e) { defauts.push('parcours interrompu : ' + String(e.message).split('\n').slice(0, 3).join(' ')); }
  if (defauts.length) { rouges++; await photo('defaut'); }
  console.log(`${defauts.length ? '✗' : '✓'} ${width} px : réviser, annuler, finir${defauts.map(x => '\n    ' + x).join('')}`);
  await c.close();
}));
await b.close(); await s.arreter();
console.log(rouges ? `${rouges} largeur(s) en défaut.` : 'Réviser le loyer : aucun défaut.');
process.exit(rouges ? 1 : 0);
