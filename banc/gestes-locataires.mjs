#!/usr/bin/env node
/* LES GESTES SUR LES LOCATAIRES (THO-200, v=147), dans un vrai navigateur, à trois largeurs, sur une base qui garde ce
   qu'on écrit. Tout passe par les vrais champs et les vrais boutons : un successeur remplace l'occupant, un locataire
   change de logement, un départ s'annule depuis la fiche, un loyer oublié s'ajoute ensuite, un locataire parti doit
   encore ; et une coupure au milieu, une erreur de bien, une suppression, un achat avec un locataire en préavis ailleurs.
   Usage : node banc/gestes-locataires.mjs [--captures=dossier] [--cas=32,33]. Code 0 si tout passe. */
import { createRequire } from 'node:module';
import path from 'node:path';
import { demarrer } from './serveur.mjs';
import { jeu } from './donnees.mjs';

const option = nom => (process.argv.find(a => a.startsWith(`--${nom}=`)) || '').slice(nom.length + 3);
const captures = option('captures'), choisis = option('cas').split(',').filter(Boolean);
const { chromium } = createRequire(import.meta.url)('playwright');
const s = await demarrer(), b = await chromium.launch();
const nu = t => String(t).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
const LYON = 'bien-lyon', PARIS = 'bien-t4', RIEN = { statut: 'En attente', montant_encaisse: null, charges_encaissees: null, date_encaissement: null };
let rouges = 0;

/* Sacha Exemple loue le T3 de Lyon depuis 2024, 700 € et 50 € de charges, dus le 5. Le T4 de Paris est vide.
   `loyers` : ce que chaque mois de 2026 devient ; `null`, pas de ligne. Le reste est payé. */
function donnees({ bail = {}, loyers = {}, sans = false } = {}) {
  const d = jeu({}), T = d.tables;
  for (const l of T.loyers_mensuels) Object.assign(l, { statut: 'Payé', montant_encaisse: 830, charges_encaissees: 490 });
  Object.assign(T.locataires.find(l => l.id === 'loc-2'), { type_bail: 'Vide', date_entree: '2024-01-01', date_sortie: null, date_conge_recu: null, preavis_mois: null, preavis_motif: null, date_remise_cles: null,
    edl_sortie_conforme: null, depot_restitue_le: null, depot_retenue: null, loyer_bail_hc: 700, charges_bail: 50, depot_garantie: 700, jour_paiement: 5, clause_revision: false, irl_trimestre: null, irl_annee: null, documents: [], ...bail });
  if (sans) T.locataires = T.locataires.filter(l => l.id !== 'loc-2');
  else for (let mois = 1; mois <= 12; mois++) if (loyers[mois] !== null) T.loyers_mensuels.push({ id: 'd-' + mois, user_id: 'u1', bien_id: LYON, locataire_id: 'loc-2', annee: 2026, mois, loyer_du: 700, charges_dues: 50,
    statut: 'Payé', montant_encaisse: 700, charges_encaissees: 50, date_encaissement: `2026-${String(mois).padStart(2, '0')}-05`, notes: null, ...loyers[mois] });
  return { ...d, vivante: true };
}

const CAS = {
  // ─── 32. Un nouveau locataire remplace l'ancien, sans congé : entré le 1er novembre, saisi le 10 décembre ───
  32: [{ loyers: { 11: RIEN, 12: RIEN } }, async o => {
    await o.nouveau({ nom: 'Suivant', bien: 'T3 Lyon — Lyon', type: 'Vide', entree: '2026-11-01', loyer: '930', charges: '50', statut: 'Actif' });
    await o.enregistrer();
    const q = await o.question();
    o.attendre(/Marquer Sacha Exemple comme « Sorti » le 31\/10\/2026/.test(q), 'la succession : ' + q);
    o.attendre(/novembre, décembre 2026.*retirés/.test(q), 'elle ne dit pas ce que deviennent ses loyers : ' + q);
    await o.photo('1-succession'); await o.deborde('la question');
    await o.repondre('Marquer comme sorti'); await o.repondre('Pas encore', { siDemande: true }); await o.ferme();
    o.egal(await o.loyers(LYON, 10), ['10 Sacha 700+50 Payé', '11 Suivant 930+50 En attente', '12 Suivant 930+50 En attente'], 'les loyers du logement');
    o.egal((await o.bail('loc-2')).date_sortie, '2026-10-31', 'la sortie de l’ancien');
    await o.vue(/Suivant · novembre, décembre 2026/);
    const alerte = nu(await o.p.locator('.mfx-relance').innerText());
    o.attendre(/Deux loyers échus restent à encaisser — 1 960 € Suivant/.test(alerte) && !/Sacha/.test(alerte), 'ce que la page réclame : ' + alerte);
    // La quittance du nouveau : son mois pointé, elle se prépare.
    await o.p.evaluate(() => sfPointerLoyer('bien-lyon', 11, 2026)); await o.p.waitForFunction(() => window.__BANC.tables.loyers_mensuels.some(l => l.bien_id === 'bien-lyon' && l.mois === 11 && l.statut === 'Payé'));
    await o.locataires(); await o.carte('Suivant').getByRole('button', { name: 'Quittances' }).click(); await o.p.locator('.qt-mois').first().waitFor();
    const quittances = nu(await o.p.locator('#qt').innerText());
    o.attendre(/Novembre 2026 980,00 € reçus .*Préparer la quittance/.test(quittances), 'la quittance du nouveau : ' + quittances);
  }],

  // ─── 32 bis. Entré le 15 : le mois partagé reste dû par celui qui part ───
  '32b': [{ loyers: { 11: RIEN, 12: RIEN } }, async o => {
    await o.nouveau({ nom: 'Suivant', bien: 'T3 Lyon — Lyon', type: 'Vide', entree: '2026-11-15', loyer: '930', charges: '50', statut: 'Actif' });
    await o.enregistrer(); await o.repondre('Marquer comme sorti'); await o.repondre('Pas encore', { siDemande: true }); await o.ferme();
    o.egal(await o.loyers(LYON, 10), ['10 Sacha 700+50 Payé', '11 Sacha 327+23 En attente', '12 Suivant 930+50 En attente'], 'le mois partagé');
    await o.vue(/Sacha Exemple · novembre 2026/);
    o.attendre(/350 € dus/.test(nu(await o.carte('Sacha').innerText())), 'la carte de celui qui part : ' + nu(await o.carte('Sacha').innerText()));
    o.attendre(/980 € dus/.test(nu(await o.carte('Suivant').innerText())), 'la carte du nouveau : ' + nu(await o.carte('Suivant').innerText()));
  }],

  // ─── 33. Un locataire change de logement, le 15 novembre ; octobre était dû ───
  33: [{ loyers: { 10: RIEN, 11: RIEN, 12: RIEN } }, async o => {
    await o.ouvrir('Sacha'); await o.choisir('loc-bien', 'T4+ Paris 16e — Paris 16e'); await o.p.fill('#loc-date-entree', '2026-11-15'); await o.p.fill('#loc-loyer', '900'); await o.p.fill('#loc-charges', '60');
    await o.enregistrer(); await o.repondre('Pas encore', { siDemande: true }); await o.ferme();
    const dit = await o.notif(/Locataire mis à jour/);
    o.attendre(/^Locataire mis à jour · 2 loyers générés · 1 loyer d’après son départ de « T3 Lyon » retiré$/.test(dit), 'l’écran ne dit pas ce qu’il a retiré : ' + dit);
    await o.photo('2-demenagement', null, true);
    const quitte = ['10 Sacha 700+50 En attente', '11 Sacha 327+23 En attente'];
    o.egal(await o.loyers(LYON, 10), quitte, 'l’ancien logement'); o.egal(await o.loyers(PARIS), ['11 Sacha 480+32 En attente', '12 Sacha 900+60 En attente'], 'le nouveau');
    await o.vue(/2 572 € dus/); await o.deborde('Locataires');
    // Un téléphone corrigé ensuite, puis le loyer d'ici : ses dettes d'avant ne bougent pas.
    await o.ouvrir('Sacha'); await o.p.fill('#loc-tel', '0611223344'); await o.enregistrer(); await o.ferme();
    o.egal(await o.loyers(LYON, 10), quitte, 'après un téléphone corrigé');
    // La date du déménagement corrigée : l'ancien logement gagne cinq jours.
    await o.ouvrir('Sacha'); await o.p.fill('#loc-date-entree', '2026-11-20'); await o.enregistrer(); await o.ferme();
    o.egal(await o.loyers(LYON, 10), ['10 Sacha 700+50 En attente', '11 Sacha 443+32 En attente'], 'la date corrigée, ancien logement');
    o.egal(await o.loyers(PARIS), ['11 Sacha 330+22 En attente', '12 Sacha 900+60 En attente'], 'la date corrigée, nouveau logement');
  }],

  // ─── 33 bis. Le bien change, pas la date : la question se pose avant toute écriture ───
  '33b': [{ loyers: { 10: RIEN, 11: RIEN, 12: RIEN } }, async o => {
    await o.ouvrir('Sacha'); await o.choisir('loc-bien', 'T4+ Paris 16e — Paris 16e'); await o.enregistrer();
    const q = await o.question(); o.attendre(/T3 Lyon.*octobre, novembre, décembre 2026/.test(q), 'la question : ' + q);
    await o.photo('3-meme-date'); await o.deborde('la question de la date');
    await o.repondre('Corriger la date d’entrée');
    o.egal([await o.p.evaluate(() => document.activeElement?.id), (await o.bail('loc-2')).bien_id], ['loc-date-entree', LYON], 'corriger la date : retour au champ, rien d’écrit');
    await o.enregistrer(); await o.repondre('C’était une erreur de bien'); await o.repondre('Pas encore', { siDemande: true }); await o.ferme();
    o.egal(await o.loyers(LYON, 10), [], 'une erreur de bien ne laisse rien derrière elle');
    o.egal((await o.loyers(PARIS)).length, 12, 'ses loyers sont ici');
  }],

  // ─── 34. Un départ annulé en cochant « Actif » ───
  34: [{ bail: { statut: 'Préavis', date_conge_recu: '2026-06-30', preavis_mois: 3, date_sortie: '2026-09-30' }, loyers: { 10: null, 11: null, 12: null } }, async o => {
    await o.ouvrir('Sacha'); const sortie = () => o.p.locator('#loc-date-sortie').inputValue();
    await o.statut('Actif'); o.egal(await sortie(), '', 'la date de sortie se vide');
    o.attendre(/30 septembre 2026/.test(nu(await o.p.locator('#loc-sortie-dit').innerText({ timeout: 800 }).catch(() => ''))), 'l’écran ne dit pas ce qu’il a retiré');
    o.attendre(await o.p.locator('#loc-sortie-dit').evaluate(e => { const r = e.getBoundingClientRect(), c = document.querySelector('#adm-modal-body').getBoundingClientRect(); return r.height > 0 && r.top >= c.top && r.bottom <= c.bottom + 1; }, null, { timeout: 800 }).catch(() => false), 'la phrase de la date retirée reste hors de l’écran');
    await o.photo('4-sortie-videe'); await o.deborde('la fiche');
    await o.statut('Préavis'); o.egal(await sortie(), '2026-09-30', 'revenir au départ remet la date');
    await o.statut('Actif'); await o.enregistrer(); await o.ferme();
    o.egal(await o.p.locator('#sf-confirm').count(), 0, 'une question de trop');
    o.egal([(await o.bail('loc-2')).date_sortie, (await o.bail('loc-2')).date_conge_recu], [null, null], 'le départ, en base');
    o.egal(await o.loyers(LYON, 9), ['9 Sacha 700+50 Payé', '10 Sacha 700+50 En attente', '11 Sacha 700+50 En attente', '12 Sacha 700+50 En attente'], 'ses loyers reviennent');
    await o.vue(/2 250 € dus/);
  }],

  // ─── 35. Un locataire créé sans loyer ; le loyer arrive ensuite ───
  35: [{ sans: true }, async o => {
    await o.nouveau({ nom: 'Oubli', bien: 'T4+ Paris 16e — Paris 16e', type: 'Vide', entree: '2026-01-01', loyer: '', charges: '', statut: 'Actif' });
    await o.enregistrer(); await o.repondre('Oui, déjà encaissés', { siDemande: true }); await o.ferme();
    const dit = await o.notif(/Locataire créé/); o.attendre(/indiquez son loyer/.test(dit), 'l’écran ne dit pas quoi faire : ' + dit);
    o.egal(await o.loyers(PARIS), [], 'sans loyer connu, rien ne s’inscrit');
    await o.vue(/Oubli/); const carte = nu(await o.carte('Oubli').innerText());
    o.attendre(!/À jour/.test(carte) && /Indiquez son loyer/.test(carte), 'la carte sans loyer : ' + carte);
    await o.photo('5-sans-loyer', o.carte('Oubli')); await o.deborde('la carte sans loyer');
    // Le loyer ajouté : la question dit le montant avant la réponse.
    await o.ouvrir('Oubli'); await o.p.fill('#loc-loyer', '800'); await o.p.fill('#loc-charges', '60'); await o.enregistrer();
    const q = await o.question(); o.attendre(/11 loyers de 2026 sont déjà échus\. Chacun est de 860 €, charges comprises\./.test(q), 'la question : ' + q);
    await o.photo('6-montant'); await o.deborde('la question des loyers passés');
    await o.repondre('Oui, déjà encaissés'); await o.ferme();
    const l = await o.loyers(PARIS); o.egal([l.length, l[0], l[11]], [12, '1 Oubli 800+60 Payé', '12 Oubli 800+60 En attente'], 'ses loyers');
  }],

  // ─── 35 bis. Les onze mois à 0 € d'avant cette version se refont ───
  '35b': [{ bail: { loyer_bail_hc: 0, charges_bail: 0 }, loyers: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, { loyer_du: 0, charges_dues: 0, ...(i < 11 ? { montant_encaisse: 0, charges_encaissees: null, date_encaissement: null } : RIEN) }])) }, async o => {
    await o.ouvrir('Sacha'); await o.p.fill('#loc-loyer', '700'); await o.p.fill('#loc-charges', '50'); await o.enregistrer();
    const q = await o.question(); o.attendre(/Chacun est de 750 €/.test(q), 'la question : ' + q);
    await o.repondre('Oui, déjà encaissés', { siDemande: true }); await o.ferme();
    const l = await o.loyers(LYON); o.egal([l.length, l[0], l[10], l[11]], [12, '1 Sacha 700+50 Payé', '11 Sacha 700+50 Payé', '12 Sacha 700+50 En attente'], 'les mois à 0 €');
  }],

  // ─── 36. Parti fin novembre, il doit encore 1 300 € ───
  36: [{ bail: { statut: 'Sorti', date_sortie: '2026-11-30', date_remise_cles: '2026-11-30', edl_sortie_conforme: true }, loyers: { 10: { statut: 'Partiel', montant_encaisse: 200, charges_encaissees: 0 }, 11: RIEN, 12: null } }, async o => {
    const carte = nu(await o.carte('Sacha').innerText()); o.attendre(/1 300 € dus/.test(carte), 'la carte d’un « Sorti » : ' + carte);
    await o.photo('7-carte-sorti', o.carte('Sacha')); await o.deborde('la carte d’un « Sorti »');
    const fin = nu(await o.p.locator('.sfx-fin').first().innerText()), dette = /doit encore 1 300 € : octobre 2026 \(payé en partie\), novembre 2026 \(non pointé\)/;
    o.attendre(dette.test(fin), '« Baux qui se terminent » : ' + fin); await o.photo('8-fins', o.p.locator('.sfx-fins'));
    await o.p.getByRole('button', { name: 'Dépôt restitué' }).first().click(); await o.p.locator('#dp-ok').waitFor();
    const depot = nu(await o.p.locator('#detail-content').innerText());
    o.attendre(dette.test(depot) && /700 € rendus au locataire/.test(depot), 'la fenêtre du dépôt : ' + depot);
    o.egal(await o.p.locator('#dp-retenue').inputValue(), '0', 'la retenue ne se remplit jamais seule'); await o.photo('9-depot'); await o.deborde('la fenêtre du dépôt');
  }],

  // ─── Une coupure au milieu d'une succession : un second appui termine ───
  coupure: [{ loyers: { 11: RIEN, 12: RIEN } }, async o => {
    await o.nouveau({ nom: 'Suivant', bien: 'T3 Lyon — Lyon', type: 'Vide', entree: '2026-11-01', loyer: '930', charges: '50', statut: 'Actif' });
    await o.p.evaluate(() => { window.__BANC.refus = { loyers_mensuels: true }; });
    await o.enregistrer(); await o.repondre('Marquer comme sorti');
    o.attendre(/Enregistrez de nouveau/.test(await o.notif(/Erreur/)), 'le refus ne dit pas quoi faire');
    o.attendre(await o.p.evaluate(() => document.querySelector('#adm-modal-overlay').classList.contains('open') && !document.querySelector('#adm-modal-save').disabled), 'une écriture refusée ferme la fiche');
    await o.p.evaluate(() => { window.__BANC.refus = null; });
    await o.enregistrer(); await o.repondre('Marquer comme sorti', { siDemande: true }); await o.repondre('Pas encore', { siDemande: true }); await o.ferme();
    o.egal(await o.loyers(LYON, 10), ['10 Sacha 700+50 Payé', '11 Suivant 930+50 En attente', '12 Suivant 930+50 En attente'], 'le second appui termine');
    o.egal(await o.p.evaluate(() => window.__BANC.tables.locataires.filter(l => l.nom === 'Suivant').length), 1, 'un seul nouveau locataire');
  }],

  // ─── Supprimé avec un mois encaissé, un échu et un à venir ───
  suppression: [{ loyers: { 11: RIEN, 12: { ...RIEN, notes: 'à venir' } }, bail: { jour_paiement: 20 } }, async o => {
    await o.ouvrir('Sacha'); await o.p.locator('#adm-modal-del').click();
    const q = await o.question(); o.attendre(/à venir/.test(q), 'la question : ' + q);
    await o.repondre('Supprimer'); await o.ferme(); await o.p.waitForFunction(() => !window.__BANC.tables.locataires.some(l => l.id === 'loc-2'));
    o.egal((await o.loyers(LYON, 10)).map(x => x.split(' ')[0]), ['10', '11'], 'l’encaissé et l’échu restent, décembre part');
  }],

  // ─── Acheter un bien avec un locataire en préavis ailleurs ───
  achat: [{ bail: { statut: 'Préavis', date_conge_recu: '2026-08-31', preavis_mois: 3, date_sortie: '2026-11-30' }, loyers: { 12: null } }, async o => {
    await o.p.evaluate(() => { bdDemarrerAcquisition('bien-nice'); }); await o.p.fill('#acq-prix', '300 000'); await o.p.fill('#acq-date', '2026-11-20');
    await o.p.getByRole('button', { name: 'Oui, ce bien est acheté' }).click(); const acq = o.p.locator('#modal-detail .bd-acq');
    await acq.locator('.bd-choix', { hasText: 'En nom propre' }).click(); await acq.locator('.bd-choix', { hasText: 'Un locataire existant' }).click();
    await o.p.evaluate(() => { const e = document.getElementById('mg-loc'); e.value = 'loc-2'; e.dispatchEvent(new Event('change', { bubbles: true })); });
    await o.p.click('#bd-acq-ok'); await o.repondre('Déplacer'); await acq.getByRole('button', { name: 'Ouvrir sa fiche' }).click(); await o.p.locator('#loc-nom').waitFor();
    o.egal(await o.p.locator('#loc-date-sortie').inputValue(), '', 'il garde le départ de son autre logement');
    await o.p.fill('#loc-date-entree', '2026-12-01'); await o.p.fill('#loc-loyer', '1000'); await o.p.fill('#loc-charges', '0'); await o.enregistrer(); await o.ferme();
    o.egal(await o.loyers('bien-nice'), ['12 Sacha 1000+0 En attente'], 'ses loyers d’ici'); o.egal((await o.loyers(LYON, 11)), ['11 Sacha 700+50 Payé'], 'ceux d’avant');
  }],
};

await Promise.all([[1280, 900, false], [820, 1180, true], [390, 844, true]].map(async ([width, height, doigt]) => {
  const c = await b.newContext({ viewport: { width, height }, hasTouch: doigt, isMobile: doigt, deviceScaleFactor: captures ? 2 : 1, colorScheme: 'dark', locale: 'fr-FR' }), bilan = [];
  await c.route(u => !u.href.startsWith(s.url), r => r.abort());
  for (const [nom, [voulu, geste]] of Object.entries(CAS)) {
    if (choisis.length && !choisis.includes(nom)) continue;
    const defauts = [], p = await c.newPage(); p.setDefaultTimeout(5000);
    await p.addInitScript(d => { window.__BANC = d; }, donnees(voulu)); await p.clock.setFixedTime(new Date('2026-12-10T10:00:00'));
    p.on('pageerror', e => defauts.push('erreur de script : ' + e));
    const attendre = (vrai, quoi) => { if (!vrai) defauts.push(quoi); };
    const o = {
      p, width, attendre, egal: (vu, attendu, quoi) => attendre(JSON.stringify(vu) === JSON.stringify(attendu), `${quoi} : ${JSON.stringify(vu)}, attendu ${JSON.stringify(attendu)}`),
      photo: async (titre, ou, notif) => { if (!captures) return; if (!notif) await p.evaluate(() => document.querySelectorAll('.notif').forEach(n => n.classList.remove('show')));
        if (ou) await ou.first().evaluate(e => scrollTo(0, e.getBoundingClientRect().top + scrollY - 110)); await p.waitForTimeout(400); await p.screenshot({ path: path.join(captures, `locataires-${width}-${titre}.png`) }); },
      deborde: async ou => { const d = await p.evaluate(l => document.documentElement.scrollWidth - l, width); attendre(d <= 0, `${ou} dépasse de ${d} px`);
        const sort = await p.evaluate(l => [...document.querySelectorAll('#sf-confirm .modal, #modal-detail .bd-acq, .mfx-loccard, #adm-modal-body')].filter(m => m.checkVisibility()).flatMap(m => [...m.querySelectorAll('input, button, p, span, label, li')]
          .filter(e => e.checkVisibility() && !e.closest('.sf-sr-only, .sf-aide, .sf-lex, .mfk-board') && e.getBoundingClientRect().right > Math.min(l, m.getBoundingClientRect().right) + 1).map(e => e.id || e.className || e.innerText)).slice(0, 3), width);
        attendre(!sort.length, `${ou} : sort de son cadre : ${sort}`); },
      locataires: async () => { await p.evaluate(() => navigate('locataires')); await p.locator('.mfx-loccard').first().waitFor(); },
      carte: qui => p.locator('.mfx-loccard', { hasText: qui }),
      page: async () => nu(await p.locator('#mf-content').innerText()),
      // La page se redessine après la notification : on attend ses mots.
      vue: motif => p.waitForFunction(m => new RegExp(m).test(document.querySelector('#mf-content').innerText.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ')), motif.source).catch(async () => attendre(false, `la page ne dit pas ${motif} : ${(await o.page()).slice(0, 400)}`)),
      ouvrir: async qui => { await o.carte(qui).locator('.mfx-loccard__n').click(); await p.locator('#loc-nom').waitFor(); await p.waitForTimeout(100); },
      // Choisir comme un utilisateur : la liste habillée sur grand écran, le contrôle du système au doigt.
      choisir: async (id, texte) => { const bouton = p.locator(`.sf-pick:has(#${id}) .sf-pick__btn`); if (doigt) return p.selectOption('#' + id, { label: texte });
        await bouton.scrollIntoViewIfNeeded(); for (let avant = null, ici; (ici = JSON.stringify(await bouton.boundingBox())) !== avant; avant = ici) await p.waitForTimeout(120);
        await bouton.click(); await p.locator('.sf-pick__panel').getByText(texte, { exact: true }).click(); },
      statut: v => p.locator('.mf-statut-opt', { hasText: v }).click(),
      nouveau: async f => { await p.getByRole('button', { name: 'Ajouter un locataire' }).click(); await p.locator('#loc-nom').waitFor(); await p.fill('#loc-nom', f.nom); await o.choisir('loc-bien', f.bien); await o.choisir('loc-type-bail', f.type);
        await p.fill('#loc-date-entree', f.entree); await p.fill('#loc-loyer', f.loyer); await p.fill('#loc-charges', f.charges); await o.statut(f.statut); },
      enregistrer: async () => { await p.evaluate(() => { document.querySelector('#notif').textContent = ''; }); await p.locator('#adm-modal-save').click(); },
      question: async () => { await p.locator('#sf-confirm').waitFor(); return nu(await p.locator('#sf-confirm').innerText()); },
      repondre: async (bouton, { siDemande = false } = {}) => { const x = p.locator('#sf-confirm').getByRole('button', { name: bouton, exact: true });
        // `siDemande` : sur le code d'avant, la question ne vient pas ; on s'en passe dès que l'écran dit avoir fini.
        if (siDemande) await p.waitForFunction(() => document.querySelector('#sf-confirm') || document.querySelector('#notif').innerText.trim());
        if (siDemande && !await x.count()) return; await x.click(); await x.waitFor({ state: 'detached' }); },
      // Enregistré : la fiche est refermée, et l'écran l'a dit.
      ferme: () => p.waitForFunction(() => !document.querySelector('#adm-modal-overlay').classList.contains('open') && /Locataire/.test(document.querySelector('#notif').innerText)),
      notif: async motif => { await p.waitForFunction(m => new RegExp(m).test(document.querySelector('#notif').innerText.replace(/[\u00a0\u202f]/g, ' ')), motif.source); return nu(await p.locator('#notif').innerText()); },
      bail: id => p.evaluate(i => window.__BANC.tables.locataires.find(l => l.id === i), id),
      loyers: (bien, depuis = 1) => p.evaluate(([x, m]) => { const T = window.__BANC.tables, qui = l => { const q = T.locataires.find(y => y.id === l.locataire_id); return q ? (q.prenom || q.nom) : 'personne'; };
        return T.loyers_mensuels.filter(l => l.bien_id === x && l.mois >= m).sort((y, z) => y.annee * 12 + y.mois - z.annee * 12 - z.mois).map(l => `${l.mois} ${qui(l)} ${l.loyer_du}+${l.charges_dues} ${l.statut}`); }, [bien, depuis]),
    };
    try {
      await p.goto(s.url + '/index.html');
      await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allBiens.length > 0, null, { timeout: 20000 });
      await o.locataires(); await geste(o);
    } catch (e) { defauts.push('arrêt : ' + String(e.message).split('\n').slice(0, 3).join(' ')); await o.photo('arret-' + nom); }
    if (defauts.length) bilan.push(`  ✗ ${nom}\n      - ${defauts.join('\n      - ')}`);
    rouges += defauts.length; await p.close();
  }
  console.log(bilan.length ? `✗ ${width} px\n${bilan.join('\n')}` : `✓ ${width} px`);
  await c.close();
}));
await b.close(); await s.arreter();
process.exit(rouges ? 1 : 0);
