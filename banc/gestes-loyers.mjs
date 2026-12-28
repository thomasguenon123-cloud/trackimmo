#!/usr/bin/env node
/* LES GESTES SUR LES LOYERS (THO-199, v=144), dans un vrai navigateur, à trois largeurs, sur une base qui garde ce
   qu'on écrit. L'année s'inscrit seule ; un mois se pointe en un geste et s'annule sans rien perdre ; la pastille d'un
   bien dit la même chose partout ; l'échéancier passe le 31 décembre ; « Sorti » demande sa date.
   Usage : node banc/gestes-loyers.mjs [--captures=dossier]. Code 0 si tout passe. */
import { createRequire } from 'node:module';
import path from 'node:path';
import { demarrer } from './serveur.mjs';
import { jeu } from './donnees.mjs';

const captures = (process.argv.find(a => a.startsWith('--captures=')) || '').slice(11);
const { chromium } = createRequire(import.meta.url)('playwright');
const s = await demarrer(), b = await chromium.launch();
const nu = t => String(t).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
let rouges = 0;

// Un bail de 600 € et 60 € suivi toute l'année 2026 ; décembre payé en partie le 5. L'autre locataire est à jour.
function donnees() {
  const d = jeu({}), T = d.tables, loc = T.locataires.find(l => l.id === 'loc-2');
  for (const l of T.loyers_mensuels) Object.assign(l, { statut: 'Payé', montant_encaisse: 830, charges_encaissees: 490 });
  for (let mois = 1; mois <= 12; mois++) T.loyers_mensuels.push({ id: 'd-' + mois, user_id: 'u1', bien_id: loc.bien_id, locataire_id: loc.id, annee: 2026, mois,
    loyer_du: 600, charges_dues: 60, statut: 'Payé', montant_encaisse: 600, charges_encaissees: 60, date_encaissement: `2026-${String(mois).padStart(2, '0')}-05`, notes: null,
    ...(mois === 12 ? { statut: 'Partiel', montant_encaisse: 400, charges_encaissees: 0 } : {}) });
  return { ...d, vivante: true };
}

await Promise.all([[1280, 900, false], [820, 1180, true], [390, 844, true]].map(async ([width, height, doigt]) => {
  const defauts = [], c = await b.newContext({ viewport: { width, height }, hasTouch: doigt, isMobile: doigt, deviceScaleFactor: captures ? 2 : 1, colorScheme: 'dark' });
  await c.route(u => !u.href.startsWith(s.url), r => r.abort());
  await c.addInitScript(d => { window.__BANC = d; }, donnees());
  const attendre = (vrai, quoi) => { if (!vrai) defauts.push(quoi); };
  const ouvrir = async jour => {
    const p = await c.newPage(); await p.clock.setFixedTime(new Date(jour)); p.setDefaultTimeout(6000);
    p.on('pageerror', e => defauts.push('erreur de script : ' + e));
    await p.goto(s.url + '/index.html');
    await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allBiens.length > 0, null, { timeout: 20000 });
    return p;
  };
  let p;
  const photo = async (nom, ou) => { if (!captures) return; await p.evaluate(() => document.querySelectorAll('.notif').forEach(n => n.classList.remove('show')));
    if (ou) await ou.first().evaluate(e => scrollTo(0, e.getBoundingClientRect().top + scrollY - 110)); await p.waitForTimeout(400); await p.screenshot({ path: path.join(captures, `gestes-${width}-${nom}.png`) }); };
  const deborde = async ou => { const d = await p.evaluate(l => document.documentElement.scrollWidth - l, width); attendre(d <= 0, `${ou} dépasse de ${d} px`); };
  const base = (mois, annee) => p.evaluate(([m, a]) => { const l = window.__BANC.tables.loyers_mensuels.find(x => x.locataire_id === 'loc-2' && x.mois === m && x.annee === a); return l ? [l.statut, l.montant_encaisse, l.charges_encaissees, l.date_encaissement].join('|') : 'aucune'; }, [mois, annee]);
  const est = async (mois, annee, voulu, quand) => { const vu = await base(mois, annee); attendre(vu === voulu, `${quand} : la base dit ${vu}, attendu ${voulu}`); };
  const bien = () => p.evaluate(() => allLocataires.find(l => l.id === 'loc-2').bien_id);
  const caseDu = async titre => p.locator(`tr[data-bien-id="${await bien()}"] td.mfx-cell[title^="${titre}"]:not(.mfx-cell--charge)`);
  // Dans la ligne de CE bien : un autre porte les mêmes mots, et l'attente n'attendrait rien.
  const vue = async titre => (await caseDu(titre)).waitFor();
  const toucher = async (titre, suite) => { await (await caseDu(titre)).click({ position: { x: 12, y: 12 } }); await vue(suite); };
  const suivi = async annee => { await p.evaluate(a => { mfExercice = a; mfTab = 'suivi'; navigate('module-financier'); }, annee); await p.locator('.mfx-grille').waitFor(); };
  try {
    // ─── Le 27 décembre ───
    p = await ouvrir('2026-12-27T10:00:00');
    // 1. Cocher puis décocher un loyer payé en partie, à l'accueil.
    const ligneAgenda = () => p.locator('.sf-agenda input[type=checkbox]').first();
    attendre(/Payé en partie/i.test(nu(await p.locator('.sf-agenda').innerText())), 'l’agenda ne dit pas le paiement partiel');
    await ligneAgenda().evaluate(e => e.click());
    await p.waitForFunction(() => allLoyers.find(l => l.id === 'd-12').statut === 'Payé'); await est(12, 2026, 'Payé|600|60|2026-12-27', 'coché');
    await suivi(2026); await toucher('Décembre 2026', 'Décembre 2026 : payé en partie');
    await est(12, 2026, 'Partiel|400|0|2026-12-05', 'décoché ailleurs'); attendre(await p.locator('#sf-confirm').count() === 0, 'une question pour un pointage du jour');
    // 2. Un pointage d'un autre jour : la somme et la date se disent, « Garder » ne touche à rien.
    await (await caseDu('Novembre 2026')).click({ position: { x: 12, y: 12 } }); await p.locator('#sf-confirm').waitFor();
    const question = nu(await p.locator('#sf-confirm').innerText());
    attendre(/loyer de novembre 2026 redevient « non pointé »\. 660 € enregistrés comme reçus le 5 novembre 2026 seront effacés\./.test(question), 'la question : ' + question);
    await photo('1-question'); await deborde('la question');
    await p.locator('#sf-confirm').getByRole('button', { name: 'Garder' }).click(); await p.locator('#sf-confirm').waitFor({ state: 'detached' });
    await est(11, 2026, 'Payé|600|60|2026-11-05', 'gardé');
    // 3. La grille ne revient pas à janvier après un pointage.
    const g = await p.evaluate(() => { const t = document.querySelector('.mfx-tw'); t.scrollLeft = 9999; return t.scrollLeft; });
    await (await caseDu('Novembre 2026')).click({ position: { x: 12, y: 12 } }); await p.locator('#sf-confirm').getByRole('button', { name: 'Annuler le pointage' }).click();
    await vue('Novembre 2026 : échu, non pointé'); await est(11, 2026, 'En attente|||', 'annulé');
    attendre(width > 1000 || g > 0, 'témoin : la grille ne défile pas'); attendre(Math.abs(await p.evaluate(() => document.querySelector('.mfx-tw').scrollLeft) - g) < 2, 'la grille a perdu sa position');
    // 4. La même pastille sur la grille, la carte et la fiche.
    const id = await bien(), voulu = '2 loyers manquants', dit = async (sel, ou) => { const t = nu(await p.locator(sel).first().innerText()); attendre(t === voulu, `${ou} : « ${t} »`); };
    await dit(`tr[data-bien-id="${id}"] .mfx-bien-cell .sf-pill`, 'la grille'); await photo('2-grille', p.locator('.mfx-grille')); await deborde('la grille');
    await p.evaluate(() => switchMfTab('portefeuille')); await dit(`.mfx-card[onclick*="${id}"] .mfx-card__h .sf-pill`, 'la carte'); await photo('3-carte', p.locator(`.mfx-card[onclick*="${id}"]`)); await deborde('la carte');
    attendre(/Loyer manquant 1/.test(nu(await p.locator('.mfx-pills').innerText())), 'le filtre : ' + nu(await p.locator('.mfx-pills').innerText()));
    await p.evaluate(i => { sfOuvrirFiche(i, 'locatif'); }, id); await p.waitForTimeout(300);
    if (!await p.locator('.bd-loc').count()) await p.evaluate(() => { const k = Object.keys(TAB_DEFS); for (const x of k) { bienDetailTab = x; bdRefresh(); if (document.querySelector('.bd-loc')) break; } });
    await p.locator('.bd-loc').waitFor(); await dit('.bd-loc .sf-pill', 'la fiche'); await photo('4-fiche', p.locator('.bd-loc')); await deborde('la fiche');
    const nom = await p.locator('.bd-loc-name').evaluate(e => e.getBoundingClientRect().width); attendre(nom >= 60, `sur la fiche, le nom du locataire n’a que ${Math.round(nom)} px`);
    // 5. L'échéancier passe le 31 décembre.
    await p.evaluate(() => navigate('locataires')); await p.locator('.mfp-mois').first().waitFor();
    const mois = (await p.locator('.mfp-mois').allInnerTexts()).map(nu);
    attendre(mois.length === 3 && /janvier 2027.*660 €/i.test(mois[1]) && /février 2027.*660 €/i.test(mois[2]), 'l’échéancier : ' + mois.join(' | '));
    await photo('5-echeancier', p.locator('.mfp-mois')); await deborde('Locataires');
    // 6. « Sorti » demande sa date.
    await p.evaluate(() => openLocataireModal('loc-2')); await p.locator('input[name="loc-statut"][value="Sorti"]').evaluate(e => e.click());
    await p.locator('#adm-modal-save').click(); await p.waitForTimeout(200);
    attendre(await p.evaluate(() => document.activeElement?.id) === 'loc-date-sortie' && await p.evaluate(() => window.__BANC.tables.locataires.find(l => l.id === 'loc-2').statut) === 'Actif', '« Sorti » passe sans date de sortie');
    await photo('6-sorti'); await p.evaluate(() => closeAdmModal());
    // 6 bis. Il part le 31 janvier, son successeur est déjà enregistré : janvier reste attendu de lui, puis s'inscrira.
    await p.evaluate(async () => { await db.from('locataires').update({ statut: 'Préavis', date_sortie: '2027-01-31', date_conge_recu: '2026-12-20', preavis_mois: 1 }).eq('id', 'loc-2');
      await loadLocataires(); openLocataireModal(null, allLocataires.find(l => l.id === 'loc-2').bien_id); });
    await p.locator('#loc-nom').fill('Suivant'); await p.locator('#loc-date-entree').fill('2027-02-01');
    await p.locator('input[name="loc-statut"][value="Actif"]').evaluate(e => e.click()); await p.locator('#adm-modal-save').click();
    await p.locator('#sf-confirm').waitFor(); const succession = nu(await p.locator('#sf-confirm').innerText());
    attendre(/Marquer Sacha Exemple comme « Sorti » le 31\/01\/2027/.test(succession), 'la succession : ' + succession);
    await p.locator('#sf-confirm').getByRole('button', { name: 'Marquer comme sorti' }).click(); await p.waitForFunction(() => !document.querySelector('#adm-modal-overlay').classList.contains('open'));
    await p.waitForFunction(() => /ses loyers commenceront en février 2027/.test(document.body.innerText));
    await p.locator('.mfp-mois', { hasText: 'Suivant' }).waitFor();   // la page se redessine juste après la notification
    const suite = (await p.locator('.mfp-mois').allInnerTexts()).map(nu);
    attendre(/Sacha Exemple.*660 €/.test(suite[1]) && /Suivant.*660 €/.test(suite[2]) && !/Sacha Exemple T3 Lyon/.test(suite[2]), 'l’échéancier du départ : ' + suite.join(' | ')); await photo('6b-succession', p.locator('.mfp-mois'));
    // 7. La nuit passe, la page est restée ouverte : le Suivi financier inscrit l'année, et le dit au bon endroit.
    await est(1, 2027, 'aucune', 'témoin, en décembre');
    await p.clock.setFixedTime(new Date('2027-01-08T10:00:00')); await suivi(2027); await est(1, 2027, 'En attente|||', 'le 8 janvier, sans geste');
    const siens = await p.evaluate(() => window.__BANC.tables.loyers_mensuels.filter(l => l.annee === 2027 && l.bien_id === allLocataires.find(x => x.id === 'loc-2').bien_id).map(l => `${l.locataire_id === 'loc-2' ? 'ancien' : 'suivant'} ${l.mois}`).join(', '));
    attendre(siens === 'ancien 1, ' + Array.from({ length: 11 }, (_, i) => `suivant ${i + 2}`).join(', '), 'l’année du bien : ' + siens);
    attendre(await p.getByRole('button', { name: /Générer/ }).count() === 0, 'le bouton « Générer » est encore là');
    await toucher('Janvier 2027', 'Janvier 2027 : encaissé'); await est(1, 2027, 'Payé|600|60|2027-01-08', 'pointé en un geste');
    await toucher('Janvier 2027', 'Janvier 2027 : échu, non pointé'); await est(1, 2027, 'En attente|||', 'annulé en un geste');
    await photo('7-janvier', p.locator('.mfx-grille')); await p.close();

    // ─── Ouvrir Stonefolio en janvier : l'accueil suffit ───
    p = await ouvrir('2027-01-08T10:00:00');
    await p.waitForFunction(() => window.__BANC.tables.loyers_mensuels.filter(l => l.annee === 2027).length === 24);
    const poses = await p.evaluate(() => window.__BANC_ECRITURES.filter(e => e.table === 'loyers_mensuels').length); attendre(poses === 1, `${poses} écritures pour inscrire l’année`);
    attendre(await p.locator('.notif.show').count() === 0, 'une notification que personne n’a demandée');
    attendre(/3 loyers|2 loyers/.test(nu(await p.locator('#content').innerText())), 'l’accueil ne dit pas les loyers de janvier'); await photo('8-accueil', p.locator('.acc-sec', { hasText: 'À traiter' }));
    await p.close();

    // ─── La fiche corrigée, les loyers inscrits suivent (v=145) : novembre échu et pas payé, décembre payé en partie ───
    p = await ouvrir('2026-12-27T10:00:00');
    await p.evaluate(async () => { await db.from('loyers_mensuels').update({ statut: 'En attente', montant_encaisse: null, charges_encaissees: null, date_encaissement: null }).eq('id', 'd-11'); navigate('locataires'); });
    await p.locator('.mfp-mois').first().waitFor();
    const dus = () => p.evaluate(() => { const l = window.__BANC.tables.loyers_mensuels.filter(x => x.locataire_id === 'loc-2' && x.annee === 2026), n = m => { const x = l.find(y => y.mois === m); return `${x.loyer_du}+${x.charges_dues}`; }; return [n(10), n(11), n(12)].join(' '); });
    const corriger = async (champ, valeur, reponse) => { await p.evaluate(() => document.querySelector('#adm-modal-overlay').classList.contains('open') || openLocataireModal('loc-2')); await p.locator(champ).fill(valeur);
      await p.locator('#adm-modal-save').click(); await p.locator('#sf-confirm').waitFor(); const q = nu(await p.locator('#sf-confirm').innerText());
      if (reponse === 'Depuis le début') { await photo('9-depuis-quand'); await deborde('« Depuis quand ? »'); }
      await p.locator('#sf-confirm').getByRole('button', { name: reponse }).click(); return q; };
    const ferme = () => p.waitForFunction(() => !document.querySelector('#adm-modal-overlay').classList.contains('open'));
    await p.evaluate(() => { window.__BANC.refus = { loyers_mensuels: true }; });
    await corriger('#loc-loyer', '650', 'Depuis le début'); await p.waitForFunction(() => /n’ont pas suivi/.test(document.querySelector('#notif').innerText));
    attendre(await dus() === '600+60 600+60 600+60' && await p.evaluate(() => document.querySelector('#adm-modal-overlay').classList.contains('open') && !document.querySelector('#adm-modal-save').disabled), 'une écriture refusée ferme la fiche');
    await p.evaluate(() => { window.__BANC.refus = null; });
    const q1 = await corriger('#loc-loyer', '650', 'Depuis le début'); await ferme(); await p.waitForFunction(() => /1 loyer déjà inscrit suit, 11 encaissés gardent leur montant/.test(document.querySelector('#notif').innerText.replace(/\u00a0/g, ' ')));
    attendre(/Le loyer passe de 600 € à 650 €\. Depuis quand \? Un loyer échu n’est pas payé : novembre 2026\./.test(q1), 'la question du loyer : ' + q1);
    attendre(await dus() === '600+60 650+60 600+60', 'depuis le début : ' + await dus());
    await p.locator('.mfp-mois', { hasText: '710' }).first().waitFor();
    const q2 = await corriger('#loc-charges', '80', 'À partir du prochain'); await ferme(); await p.locator('.mfp-mois', { hasText: '730' }).first().waitFor();
    attendre(/Les charges passent de 60 € à 80 €/.test(q2), 'la question des charges : ' + q2); attendre(await dus() === '600+60 650+60 600+60', 'à partir du prochain : ' + await dus());
  } catch (e) { defauts.push('arrêt : ' + String(e.message).split('\n').slice(0, 3).join(' ')); await photo('arret'); }
  console.log(defauts.length ? `✗ ${width} px\n  - ${defauts.join('\n  - ')}` : `✓ ${width} px`);
  rouges += defauts.length; await c.close();
}));
await b.close(); await s.arreter();
process.exit(rouges ? 1 : 0);
