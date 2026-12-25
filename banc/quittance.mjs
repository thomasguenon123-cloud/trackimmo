#!/usr/bin/env node
/* LES QUITTANCES (THO-13), de la carte du locataire au document signé, dans un vrai navigateur, à
   trois largeurs. Les adresses et l'aide au logement se tapent au clavier sans perdre la main ; le vrai
   PDF, relu par un lecteur de PDF, dit ce que l'aperçu montrait, et son empreinte est celle de la base ;
   une photo de l'exemplaire signé part réduite ; pointer un mois par-dessus la fenêtre y ramène ; une
   coupure à l'envoi ne laisse rien ; supprimer rend le mois à refaire. Un « Non » à l'aide se reprend de
   la dernière quittance, en le disant ; un « Oui », et un reçu, redemandent (THO-190).
   L'horloge est figée au 25/12/2026. Usage : node banc/quittance.mjs [--captures=dossier]. */
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { demarrer } from './serveur.mjs';
import { jeu } from './donnees.mjs';

const captures = (process.argv.find(a => a.startsWith('--captures=')) || '').slice(11);
const { chromium } = createRequire(import.meta.url)('playwright');
const s = await demarrer(), b = await chromium.launch();
let rouges = 0;
await Promise.all([[1280, 900, false], [820, 1180, true], [390, 844, true]].map(async ([width, height, doigt]) => {
  const defauts = [], c = await b.newContext({ viewport: { width, height }, hasTouch: doigt, isMobile: doigt, deviceScaleFactor: captures ? 2 : 1, colorScheme: 'dark', locale: 'fr-FR' });
  await c.route(u => !u.href.startsWith(s.url), r => r.abort());
  const d = jeu({}), bail = d.tables.locataires.find(l => l.id === 'loc-2');
  d.vivante = true;
  d.tables.documents_bail = [];
  Object.assign(bail, { date_entree: '2025-07-20' });
  Object.assign(d.tables.biens.find(x => x.id === bail.bien_id), { mode_detention: 'propre', sci_id: null });
  // Novembre et août payés, octobre en partie, septembre sans ses charges, décembre attendu.
  for (const [mois, statut, loyer, charges] of [[8, 'Payé', 600, 60], [9, 'Payé', 600, null], [10, 'Partiel', 400, 0], [11, 'Payé', 600, 60], [12, 'En attente', null, null]])
    d.tables.loyers_mensuels.push({ id: 'q-' + mois, user_id: 'u1', bien_id: bail.bien_id, locataire_id: 'loc-2', annee: 2026, mois, loyer_du: 600, charges_dues: 60, statut, montant_encaisse: loyer, charges_encaissees: charges, date_encaissement: loyer ? `2026-${String(mois).padStart(2, '0')}-05` : null });
  await c.addInitScript(x => {
    window.__BANC = x.d; window.__liens = []; window.__partages = [];
    const clic = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (this.href.startsWith('mailto:')) window.__liens.push(decodeURIComponent(this.href)); else clic.call(this); };
    if (x.doigt) { navigator.canShare = () => true; navigator.share = async q => { window.__partages.push([q.title, q.files[0].name, q.files[0].type]); }; }
  }, { d, doigt });
  const p = await c.newPage();
  await p.clock.setFixedTime(new Date('2026-12-25T10:00:00'));
  p.setDefaultTimeout(5000);
  p.on('pageerror', e => defauts.push('erreur de script : ' + e));
  const photo = nom => captures && p.screenshot({ path: path.join(captures, `quittance-${width}-${nom}.png`) });
  const attendre = (vrai, quoi) => { if (!vrai) defauts.push(quoi); };
  const net = t => t.replace(/[\u00A0\u202F]/g, ' ').replace(/\s+/g, ' ').trim();
  const fenetre = p.locator('#qt'), texte = async () => net(await fenetre.innerText());
  const dit = async (motif, quoi) => { const t = await texte(); attendre(motif.test(t), `${quoi} : « ${t.slice(0, 300)} »`); };
  const bouton = nom => fenetre.getByRole('button', { name: nom, exact: true });
  const mois = nom => p.locator('.qt-mois', { hasText: nom });
  const docs = () => p.evaluate(() => window.__BANC.tables.documents_bail || []);
  const fichier = async chemin => { const x = await p.evaluate(async q => { const f = window.__BANC_FICHIERS[q]; if (!f) return null; const o = new Uint8Array(await f.blob.arrayBuffer()); let t = ''; for (const n of o) t += String.fromCharCode(n); return [btoa(t), f.type, f.cache]; }, chemin); return x && { octets: Buffer.from(x[0], 'base64'), type: x[1], cache: x[2] }; };
  const deborde = async ou => { const x = await p.evaluate(() => { return Math.max(...[...document.querySelectorAll('#detail-content, #detail-content .bd-acq__corps')].map(z => z.scrollWidth - z.clientWidth)); }); attendre(x <= 0, `${ou} déborde de ${x} px`); };
  const cibles = async ou => { const x = await fenetre.locator('.sf-btn, .sf-choix__o').evaluateAll(l => l.filter(e => e.offsetParent).map(e => [e.innerText.trim(), Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 40)); if (doigt) attendre(!x.length, `${ou}, trop petit pour le doigt : ${JSON.stringify(x)}`); };
  const taper = async (id, touches) => { await p.locator(id).scrollIntoViewIfNeeded(); await p.focus(id); for (const x of touches) await p.keyboard.press(x === ' ' ? 'Space' : x); };
  const lirePdf = octets => p.evaluate(async b64 => {
    await sfChargerBiblio('pdfjs');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdfjs-3.11.174/pdf.worker.min.js';
    const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(b64), x => x.charCodeAt(0)), isEvalSupported: false }).promise;
    const t = []; for (let i = 1; i <= doc.numPages; i++) t.push(...(await (await doc.getPage(i)).getTextContent()).items.map(x => x.str));
    return { pages: doc.numPages, texte: t.join(' ') };
  }, octets.toString('base64'));
  const mots = t => t.normalize('NFKC').split(/\s+/).filter(Boolean).sort().join(' ');
  try {
    await p.goto(s.url + '/index.html');
    await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allLocataires.length > 1, null, { timeout: 20000 });
    await p.evaluate(() => navigate('locataires'));
    const carte = p.locator('.mfx-loccard', { hasText: 'Sacha' });
    await carte.getByRole('button', { name: 'Quittances' }).click();
    await p.waitForSelector('.qt-mois');
    await dit(/Décembre 2026 Aucun paiement pointé\. Pointer Novembre 2026 660,00 € reçus · 5 novembre 2026 Préparer la quittance Octobre 2026 400,00 € reçus sur 660,00 € · 5 octobre 2026 Préparer le reçu Septembre 2026 Il manque les charges reçues\. Pointer Août 2026/, 'les mois');
    attendre(!await p.locator('#adm-modal.open, #loc-nom').first().isVisible().catch(() => false), 'la carte a aussi ouvert sa fiche');
    await deborde('la liste'); await cibles('la liste'); await photo('mois');

    // Les adresses, une fois : vides, elles sont réclamées sur leur champ.
    await mois('Novembre').getByRole('button').click();
    await bouton('Continuer').click();
    attendre(await p.evaluate(() => document.activeElement?.id) === 'rv-ad-bailleur' && await p.locator('#rv-ad-bailleur-err').isVisible(), 'l’adresse manquante n’est pas réclamée sur son champ');
    await taper('#rv-ad-bailleur', '3 rue des Iris, 59000 Lille'); await taper('#rv-ad-logement', '12 rue des Lilas, appartement 4');
    await photo('adresses');
    await bouton('Continuer').click();
    await p.waitForSelector('#qt-aide-oui');

    // Rien ne s'affiche ni ne s'enregistre avant les réponses. L'aide se tape sans perdre la main.
    attendre(!await p.locator('#qt-doc').isVisible() && await bouton('Enregistrer la quittance').isDisabled(), 'le document s’affiche avant les réponses');
    await p.click('#qt-conv-non');
    attendre(await p.evaluate(() => document.activeElement?.id) === 'qt-conv-non', 'la réponse donnée perd la main');
    await p.click('#qt-aide-oui');
    await p.evaluate(() => { document.getElementById('qt-aide').__lui = true; });
    await taper('#qt-aide', '900');
    attendre(await p.evaluate(() => document.activeElement?.__lui === true), 'le champ de l’aide perd la main');
    attendre(!await p.locator('#qt-aide-err').isVisible(), 'l’erreur se dit pendant la frappe');
    await p.locator('#qt-aide').blur();
    attendre(/C’est plus que les 660,00 €/.test(net(await p.locator('#qt-aide-err').innerText())) && !await p.locator('#qt-doc').isVisible(), 'une aide plus grande que le loyer passe');
    await photo('aide-trop-grande');
    await p.fill('#qt-aide', '');
    await taper('#qt-aide', '215,40');
    await p.waitForSelector('#qt-doc');
    await dit(/avoir reçu de Sacha Exemple la somme de quatre cent quarante-quatre euros et soixante centimes \(444,60 €\), au titre du paiement du loyer et des charges pour la période de location du 1er novembre 2026 au 30 novembre 2026 et lui en donne quittance[\s\S]*déduite − 215,40 € Somme versée par le locataire 444,60 €/, 'le document');
    await deborde('le document'); await cibles('le document');
    await p.locator('#qt-doc').scrollIntoViewIfNeeded(); await photo('document');
    const apercu = await p.locator('#qt-doc').innerText();

    // Le réseau coupe à l'envoi : rien ne reste, et on recommence sans rien ressaisir.
    await p.evaluate(() => { window.__BANC.refusEnvoi = true; });
    await bouton('Enregistrer la quittance').click();
    await p.waitForFunction(() => /rien n’est enregistré/.test(document.getElementById('notif').innerText) && !sfQuit.enCours);
    attendre(!(await docs()).length, 'une ligne reste sans son PDF');
    await p.evaluate(() => { window.__BANC.refusEnvoi = false; });
    // Le clic donné en quittant un champ n'est pas perdu.
    await p.focus('#qt-aide');
    await bouton('Enregistrer la quittance').click();
    await p.waitForSelector('#qt-pdf');
    const [q] = await docs(), garde = await fichier(q?.pdf_path);
    attendre(q && garde?.type === 'application/pdf' && garde.cache === '0' && q.pdf_empreinte === createHash('sha256').update(garde.octets).digest('hex'), 'le PDF gardé et son empreinte : ' + JSON.stringify([q?.pdf_path, q?.pdf_empreinte, garde?.type]));
    attendre(q?.valeurs.verse === 444.6 && q.valeurs.aide === 215.4 && q.periode_debut === '2026-11-01' && q.date_document === '2026-12-25', 'ce qui est gardé : ' + JSON.stringify(q?.valeurs));
    const lu = await lirePdf(garde.octets);
    attendre(lu.pages === 1 && garde.octets.length < 120000, `le PDF : ${lu.pages} page(s), ${garde.octets.length} octets`);
    attendre(mots(lu.texte) === mots(apercu), 'le PDF ne dit pas ce que l’aperçu montrait : ' + lu.texte);
    if (captures) fs.writeFileSync(path.join(captures, `quittance-${width}.pdf`), garde.octets);
    await dit(/444,60 € versés par le locataire, après 215,40 € d’aide au logement/, 'le document enregistré');
    await deborde('le document enregistré'); await cibles('le document enregistré'); await photo('enregistre');
    const [remis] = await Promise.all([p.waitForEvent('download'), bouton('Télécharger le PDF').click()]);
    attendre(remis.suggestedFilename() === '20261225_Quittance_novembre_2026_Exemple.pdf' && fs.readFileSync(await remis.path()).equals(garde.octets), 'le PDF remis : ' + remis.suggestedFilename());

    // Une grande photo de l'exemplaire signé : réduite, rangée à part, ouverte dans un autre onglet.
    const grande = Buffer.from(await p.evaluate(async () => {
      const t = document.createElement('canvas'); t.width = 2400; t.height = 3200; const g = t.getContext('2d');
      for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${i * 7} 60% 60%)`; g.fillRect(i * 37 % 2400, i * 91 % 3200, 300, 200); }
      const o = new Uint8Array(await (await new Promise(ok => t.toBlob(ok, 'image/png'))).arrayBuffer()); let x = ''; for (const n of o) x += String.fromCharCode(n); return btoa(x);
    }), 'base64');
    await p.setInputFiles('#qt-scan', { name: 'IMG_0042.png', mimeType: 'image/png', buffer: grande });
    await p.waitForSelector('#qt-signe', { timeout: 20000 });   // réduire 7,7 millions de points : long sur une machine chargée
    const signe = (await docs())[0], image = await fichier(signe.scan_path);
    attendre(/\/signe-[0-9a-f-]{36}\.jpg$/.test(signe.scan_path) && image.type === 'image/jpeg' && image.octets.length < grande.length && signe.scan_ajoute_le, 'l’exemplaire signé : ' + signe.scan_path);
    const [onglet] = await Promise.all([p.waitForEvent('popup'), bouton('Ouvrir').click()]);
    await onglet.waitForURL(/^blob:/); await onglet.close();
    await p.fill('#qt-signe', '2026-12-25'); await p.locator('#qt-signe').blur();
    await p.waitForFunction(() => window.__BANC.tables.documents_bail[0].signe_le === '2026-12-25');

    // L'accord du locataire, tapé au clavier. Le 9 septembre : l'ordre du jour et du mois dépend du navigateur.
    attendre(!await bouton('Envoyer par e-mail').isVisible(), 'un e-mail se propose sans accord');
    await p.evaluate(() => { document.getElementById('qt-accord').__lui = true; });
    if (doigt) await p.fill('#qt-accord', '2026-09-09'); else await taper('#qt-accord', '09092026');
    attendre(await p.evaluate(() => { const x = document.getElementById('qt-accord'); return x.value === '2026-09-09' && x.__lui; }), 'la date de l’accord se tape mal');
    await bouton('Enregistrer son accord').click();
    await p.waitForSelector('#qt-b-envoi');
    await dit(doigt ? /a donné son accord le 9 septembre 2026\. L’exemplaire signé part avec le message\./ : /a donné son accord le 9 septembre 2026\. L’exemplaire signé se télécharge et votre messagerie s’ouvre : joignez-le au message avant de l’envoyer\./, 'l’accord');
    await deborde('l’exemplaire signé'); await cibles('l’exemplaire signé'); await photo('signe');
    const attendu = '20261225_Quittance_novembre_2026_Exemple.jpg';
    if (doigt) { await bouton('Envoyer par e-mail').click(); await p.waitForFunction(() => window.__partages.length); attendre(JSON.stringify(await p.evaluate(() => window.__partages[0])) === JSON.stringify(['Quittance de loyer de novembre 2026', attendu, 'image/jpeg']), 'le partage : ' + JSON.stringify(await p.evaluate(() => window.__partages))); }
    else { const [joint] = await Promise.all([p.waitForEvent('download'), bouton('Envoyer par e-mail').click()]); const lien = await p.evaluate(() => window.__liens[0]); attendre(joint.suggestedFilename() === attendu && /^mailto:sacha@exemple\.fr\?subject=Quittance de loyer de novembre 2026&body=Bonjour,/.test(lien), 'le message : ' + joint.suggestedFilename() + ' ' + lien); }
    await bouton('Toutes ses quittances').click();
    await dit(/Novembre 2026 Signé Quittance du 25 décembre 2026 · 444,60 € Ouvrir/, 'le mois fait');

    // Pointer par-dessus la fenêtre : au premier plan, puis droit sur la quittance de ce mois.
    await mois('Septembre').getByRole('button', { name: 'Pointer' }).click();
    await p.waitForSelector('#mfs-popup.open'); await p.waitForTimeout(250);
    const devant = await p.evaluate(() => { const r = document.querySelector('#mfs-popup .sf-btn--primary').getBoundingClientRect(); return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('#mfs-popup'); });
    attendre(devant, 'l’encaissement s’ouvre derrière la fenêtre, ou une notification couvre son bouton'); await photo('pointer');
    await p.locator('#mfs-popup').getByRole('button', { name: 'Confirmer' }).click();
    await p.waitForSelector('#qt-aide-non');
    await dit(/60,00 € de charges\. Dernier versement : 5 septembre 2026\./, 'le mois pointé');
    attendre(await p.evaluate(() => currentPage === 'locataires' && !!document.querySelector('.mfx-loccard')), 'la page derrière n’est plus celle des locataires');
    attendre(await p.getAttribute('#qt-conv-non', 'aria-pressed') === 'true' && await p.getAttribute('#qt-aide-non', 'aria-pressed') === 'false', 'la convention ne se reprend pas, ou l’aide se suppose après un « Oui »');
    attendre(!await p.locator('#qt-aide-repris').isVisible() && net(await p.locator('#qt-conv-repris').innerText()) === 'Réponse reprise de la quittance de novembre 2026.', 'la réponse reprise ne dit pas d’où elle vient');
    // Pointé d'un geste, un loyer porte la date du geste : elle se corrige d'ici, et la réponse donnée reste.
    await p.click('#qt-aide-non');
    await bouton('Corriger ce pointage').click();
    await p.waitForSelector('#mfs-popup.open'); await p.waitForTimeout(250);
    attendre(await p.inputValue('#enc-date') === '2026-09-05' && !await p.locator('#mfs-popup').getByRole('button', { name: 'Quittance' }).isVisible(), 'le pointage à corriger');
    await p.fill('#enc-date', '2026-09-08'); await photo('corriger');
    await p.locator('#mfs-popup').getByRole('button', { name: 'Confirmer' }).click();
    await p.waitForFunction(() => /8 septembre 2026/.test(document.querySelector('#qt .bd-acq__intro')?.innerText));
    await dit(/Dernier versement : 8 septembre 2026\. Corriger ce pointage[\s\S]*Date du dernier paiement : 8 septembre 2026\./, 'la date corrigée');
    attendre(await p.getAttribute('#qt-aide-non', 'aria-pressed') === 'true', 'corriger la date fait redonner les réponses');
    await deborde('la date corrigée'); await cibles('la date corrigée'); await photo('date-corrigee');
    await bouton('Enregistrer la quittance').click(); await p.waitForSelector('#qt-pdf');
    await bouton('Toutes ses quittances').click(); await p.waitForSelector('.qt-mois');

    // Un reçu, puis la quittance quand le reste arrive.
    // Ouvert d'une liste défilée, il se lit depuis son début (fenêtre serrée, pour que tout défile).
    const serre = await p.addStyleTag({ content: '.bd-acq__corps{ max-height:110px !important; }' }), haut = () => p.evaluate(() => document.querySelector('.bd-acq__corps').scrollTop);
    await mois('Octobre').getByRole('button', { name: 'Préparer le reçu' }).scrollIntoViewIfNeeded();
    const avant = await haut();
    await mois('Octobre').getByRole('button', { name: 'Préparer le reçu' }).click();
    attendre(avant > 60 && await haut() === 0, `un document s’ouvre au milieu : ${avant}, puis ${await haut()}`);
    await serre.evaluate(e => e.remove());
    attendre(!await p.locator('#qt-conv-oui').isVisible(), 'le reçu demande le loyer maximal');
    await p.click('#qt-aide-non');
    await dit(/Reçu pour un paiement partiel du loyer d’octobre 2026[\s\S]*Total reçu à ce jour 400,00 € Reste à recevoir pour cette période : 260,00 €\.[\s\S]*Ce reçu annule tous les reçus/, 'le reçu');
    await bouton('Enregistrer le reçu').click(); await p.waitForSelector('#qt-pdf');
    await p.evaluate(() => { Object.assign(window.__BANC.tables.loyers_mensuels.find(x => x.id === 'q-10'), { statut: 'Payé', montant_encaisse: 600, charges_encaissees: 60, date_encaissement: '2026-10-20' }); return sfQuitDemarrer('loc-2'); });
    const octobre = net(await mois('Octobre').innerText());
    attendre(/660,00 € reçus · 20 octobre 2026 Reçu du 25 décembre 2026, 400,00 € Préparer la quittance/.test(octobre), 'le reçu ne laisse pas place à la quittance : ' + octobre);
    await photo('mois-apres');

    // Supprimer : la question, puis plus rien, ni ligne ni fichier.
    await mois('Novembre').getByRole('button', { name: 'Ouvrir' }).click();
    await bouton('Supprimer ce document').click();
    const question = p.locator('#sf-confirm');
    attendre(/Supprimer cette quittance de novembre 2026[\s\S]*son exemplaire signé s’effacent/.test(net(await question.innerText())), 'la question : ' + await question.innerText());
    await question.locator('[data-rep="oui"]').click();
    await p.waitForSelector('.qt-mois');
    const restent = await docs();
    attendre(restent.length === 2 && !restent.some(x => x.id === q.id) && !(await fichier(q.pdf_path)) && !(await fichier(signe.scan_path)), 'il reste un fichier, ou la ligne');
    attendre(/Préparer la quittance/.test(await mois('Novembre').innerText()), 'le mois ne se refait pas');

    // Septembre, la dernière quittance qui reste, disait « Non ». Octobre a eu un reçu : il redemande quand même.
    await mois('Octobre').getByRole('button', { name: 'Préparer la quittance' }).click();
    await p.waitForSelector('#qt-aide-non');
    attendre(await p.getAttribute('#qt-aide-non', 'aria-pressed') === 'false' && !await p.locator('#qt-aide-repris').isVisible() && !await p.locator('#qt-doc').isVisible(), 'un mois qui a eu un reçu reprend un « Non »');
    await bouton('Retour').click();

    // Du Suivi mensuel : la fenêtre d'encaissement d'un mois payé y mène.
    await bouton('Fermer').click();
    await p.evaluate(() => { mfTab = 'suivi'; mfExercice = 2026; navigate('module-financier'); });
    await p.evaluate(bien => mfOpenEncaissementPopup(null, bien, 8, 2026), bail.bien_id);
    await p.waitForSelector('#mfs-popup.open'); await p.waitForTimeout(250); await photo('encaissement');
    const boite = await p.evaluate(() => { const x = document.getElementById('mfs-popup'); return x.scrollWidth - x.clientWidth; });
    attendre(boite <= 0, `l’encaissement déborde de ${boite} px`);
    await p.locator('#mfs-popup').getByRole('button', { name: 'Quittance' }).click();
    await p.waitForSelector('#qt-aide-non');
    attendre(/Quittance d’août 2026/.test(await p.innerText('#detail-titre')), 'l’encaissement ne mène pas à son mois');

    // Août, payé en une fois, reprend le « Non » de septembre, et le document est prêt.
    await dit(/versé directement une partie de ces 660,00 € \? ?.*Oui Non Réponse reprise de la quittance de septembre 2026\.[\s\S]*Quittance de loyer du mois d’août 2026/, 'le « Non » repris');
    attendre(await p.getAttribute('#qt-aide-non', 'aria-pressed') === 'true' && await bouton('Enregistrer la quittance').isEnabled(), 'un « Non » repris ne suffit pas à préparer le document');
    await deborde('le « Non » repris'); await cibles('le « Non » repris'); await photo('non-repris');
    // Il se change : la mention s'en va, et rien ne s'enregistre avant le montant.
    await p.click('#qt-aide-oui');
    attendre(!await p.locator('#qt-aide-repris').isVisible() && !await p.locator('#qt-doc').isVisible() && await bouton('Enregistrer la quittance').isDisabled(), 'un « Oui » garde la mention, ou le document');
    await taper('#qt-aide', '215,40'); await p.waitForSelector('#qt-doc');
    await dit(/Somme versée par le locataire 444,60 €/, 'le « Non » changé en « Oui »');
    await photo('repris-change');
  } catch (e) { defauts.push('parcours interrompu : ' + String(e.message).split('\n').slice(0, 3).join(' ')); }
  if (defauts.length) { rouges++; await photo('defaut'); }
  console.log(`${defauts.length ? '✗' : '✓'} ${width} px : préparer, enregistrer, signer, envoyer, supprimer${defauts.map(x => '\n    ' + x).join('')}`);
  await c.close();
}));
await b.close(); await s.arreter();
console.log(rouges ? `${rouges} largeur(s) en défaut.` : 'Les quittances : aucun défaut.');
process.exit(rouges ? 1 : 0);
