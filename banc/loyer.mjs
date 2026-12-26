#!/usr/bin/env node
/* LE LOYER DE MARCHÉ, DE L'ANNONCE SANS LOYER AU RENDEMENT (THO-10), dans un vrai navigateur, à trois
   largeurs, avec les vrais fichiers de loyers/. Ce que les tests sans écran ne voient pas : la
   proposition est-elle à l'écran quand on y mène, garde-t-on le focus en tapant, le premier clic
   compte-t-il, ce qui part en base est-il ce qui est affiché.
   Trois parcours : une annonce collée, sans loyer, jusqu'à son rendement ; une fiche sans loyer, depuis
   ses Finances, jusqu'à l'enregistrement ; un immeuble dont le code postal couvre deux communes.
   Le service des communes est remplacé : aucun réseau.
   Usage : node banc/loyer.mjs [--captures=dossier]. Code 0 si tout passe. */
import { createRequire } from 'node:module';
import path from 'node:path';
import { demarrer } from './serveur.mjs';
import { jeu } from './donnees.mjs';

const captures = (process.argv.find(a => a.startsWith('--captures=')) || '').slice(11);
const { chromium } = createRequire(import.meta.url)('playwright');
const COMMUNES = { 86100: [['Antran', '86007'], ['Châtellerault', '86066'], ['Senillé-Saint-Sauveur', '86245']], 38000: [['Grenoble', '38185']], 26790: [['Rochegude', '26275'], ['Tulette', '26357']] };
const ANNONCE = `Appartement 2 pièces 46 m²
Châtellerault (86100)
99 000 €
Proche du centre, au premier étage. Charges de copropriété : 480 € par an. Taxe foncière : 720 €.`;
const s = await demarrer(), b = await chromium.launch();
let rouges = 0;
await Promise.all([[1280, 900, false], [820, 1180, true], [390, 844, true]].map(async ([width, height, doigt]) => {
  const defauts = [], c = await b.newContext({ viewport: { width, height }, hasTouch: doigt, isMobile: doigt, deviceScaleFactor: captures ? 2 : 1, colorScheme: 'dark' });
  await c.route(u => !u.href.startsWith(s.url), r => {
    const u = new URL(r.request().url()), cp = u.searchParams.get('codePostal');
    if (u.hostname !== 'geo.api.gouv.fr' || !cp) return r.abort();
    return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify((COMMUNES[cp] || []).map(([nom, code]) => ({ nom, code, codesPostaux: [cp] }))) });
  });
  // Un T2 en prospection à qui il manque son loyer : la forme des vraies fiches (0 en base).
  const donnees = jeu({});
  Object.assign(donnees.tables.biens.find(x => x.id === 'bien-long'), { ville: 'Châtellerault', code_postal: '86100', surface_m2: 46, prix_affiche: 99000, loyer_en_etat: 0, charges_locataire_etat: 0, dpe_classe: null, dpe_date: null });
  await c.addInitScript(d => { window.__BANC = d; }, donnees);
  const p = await c.newPage();
  p.on('pageerror', e => defauts.push('erreur de script : ' + e));
  p.on('console', m => { if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) defauts.push('CSP : ' + m.text().slice(0, 160)); });
  const photo = nom => captures && p.screenshot({ path: path.join(captures, `loyer-${width}-${nom}.png`) });
  const texte = sel => p.evaluate(q => (document.querySelector(q)?.innerText || '').replace(/[\s\u00a0\u202f]+/g, ' ').replace(/’/g, "'").trim(), sel);
  const dit = async (sel, re, quoi) => { const t = await texte(sel); if (!re.test(t)) defauts.push(`${quoi} : « ${t.slice(0, 220)} »`); };
  // À l'écran, entre le bandeau et la barre d'enregistrement ?
  const visible = sel => p.evaluate(q => { const r = document.querySelector(q)?.getBoundingClientRect(), bas = document.querySelector('.sfn-barre')?.getBoundingClientRect().top ?? innerHeight; return !!r && r.height > 0 && r.top >= 60 && r.top < Math.min(bas, innerHeight) - 30; }, sel);
  const toucher = async sel => { const l = p.locator(sel); await (doigt ? l.tap() : l.click()); };
  const taper = async (sel, v) => { await toucher(sel); for (const t of v) { await p.keyboard.press(t); await p.waitForTimeout(25); } };
  const pret = () => p.waitForFunction(() => document.querySelector('#f-marche-acte')?.hidden === false, null, { timeout: 5000 }).catch(() => defauts.push('aucun loyer proposé'));
  // Un champ fait au moins 44 px de haut au doigt, un petit bouton 40 (tactile.css) ; rien ne déborde.
  const mesurer = async ou => {
    const m = await p.evaluate(([w, d]) => ({ debord: document.documentElement.scrollWidth - w,
      petits: d ? [...document.querySelectorAll('#f-marche input, #f-marche button:not(.sf-lex__b)')].filter(e => e.offsetHeight && e.offsetHeight < (e.tagName === 'INPUT' ? 44 : 40)).map(e => `${e.id || e.innerText} (${e.offsetHeight} px)`) : [],
      sortis: [...document.querySelectorAll('#f-marche *')].filter(e => e.getClientRects().length && e.getBoundingClientRect().right > document.querySelector('#f-marche').getBoundingClientRect().right + 1 && !e.closest('.sf-lex__x')).map(e => e.className || e.tagName) }), [width, doigt]);
    if (m.debord > 0) defauts.push(`${ou} : la page déborde de ${m.debord} px`);
    if (m.petits.length) defauts.push(`${ou} : trop petit pour le doigt : ${m.petits.join(', ')}`);
    if (m.sortis.length) defauts.push(`${ou} : sort de son cadre : ${m.sortis.slice(0, 3).join(', ')}`);
    const bulles = await p.evaluate(w => [...document.querySelectorAll('#f-marche .sf-lex__b')].filter(b => b.offsetHeight).map(b => { sfLexOuvrir(b); const x = b.nextElementSibling.getBoundingClientRect(); sfLexOuvrir(b); return x.left < 0 || x.right > w || x.top < 0; }), width);
    if (!bulles.length || bulles.some(Boolean)) defauts.push(`${ou} : un « ? » manque ou s'ouvre hors de l'écran`);
  };

  await p.goto(s.url + '/index.html');
  await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allBiens.length > 0, null, { timeout: 20000 });

  // 1. Une annonce collée, sans loyer : la fiche en propose un, et le rendement suit.
  await p.evaluate(() => navigate('nouveau'));
  await p.waitForSelector('#sfn-annonce-texte', { state: 'attached' });
  if (await p.locator('#f-marche').isVisible()) defauts.push('une fiche vide montre un cadre vide');
  await p.evaluate(() => { document.getElementById('sfn-annonce-bloc').open = true; });
  await p.fill('#sfn-annonce-texte', ANNONCE);
  await toucher('text=Remplir les champs vides');
  await pret();
  await dit('#sfn-annonce-loyer', /^Loyer de marché proposé : environ 480 € par mois Voir$/, "le bilan de l'annonce ne dit pas le loyer");
  await dit('#sfn-rdt-val', /^Non disponible$/, 'un rendement sans loyer accepté');
  await toucher('#sfn-annonce-loyer button');
  await p.waitForTimeout(700);
  if (!await visible('#f-marche')) defauts.push('« Voir » ne mène pas à la proposition');
  await dit('#f-marche', /^Loyer de marché · Châtellerault \? Environ 480 € par mois, charges comprises, pour un logement loué vide Fourchette : de 370 € à 620 €/i, 'la proposition');
  await photo('annonce');
  await toucher('text=Utiliser ce loyer');
  await dit('#f-marche-charges-err', /^Indiquez les charges payées avec le loyer, ou 0 s'il n'y en a pas\.$/, 'les charges manquantes ne se disent pas');
  if (await p.evaluate(() => document.activeElement?.id) !== 'f-marche-charges') defauts.push("l'erreur ne mène pas aux charges");
  await taper('#f-marche-charges', '60');
  if (await p.inputValue('#f-marche-charges') !== '60') defauts.push(`les charges tapées : « ${await p.inputValue('#f-marche-charges')} »`);
  await dit('#f-marche-net', /^Soit 420 € hors charges$/, 'le loyer hors charges');
  await mesurer('annonce'); await photo('charges');
  // Un seul appui, le champ encore actif : le clic ne doit pas se perdre.
  await toucher('text=Utiliser ce loyer');
  if (await p.inputValue('#f-loyer') !== '420' || await p.inputValue('#f-charges-loc') !== '60') defauts.push(`accepté, la fiche porte ${await p.inputValue('#f-loyer')} € et ${await p.inputValue('#f-charges-loc')} € de charges`);
  await dit('#f-marche', /^Loyer de marché repris : 480 € charges comprises pour 46 m², moins 60 € de charges\.$/, 'ce qui a été repris ne se dit pas');
  await dit('#sfn-rdt-val', /^5,1 %$/, "le rendement n'apparaît pas");
  // Aucune mensualité encore : le chiffre se dit hors crédit (THO-195).
  await dit('#sfn-cf-sub', /^par mois, hors crédit$/, 'un cashflow sans mensualité ne le dit pas');
  if (doigt && await p.evaluate(() => document.activeElement?.tagName) === 'INPUT') defauts.push('le clavier reste ouvert après « Utiliser »');
  await photo('repris');

  // 2. Une fiche sans loyer : ses Finances mènent au loyer de marché, et l'enregistrement le garde.
  await p.evaluate(() => { sfnModifie = false; sfOuvrirFiche('bien-long', 'finances'); });
  await toucher('text=Proposer un loyer de marché');
  await pret();
  await p.waitForTimeout(300);
  if (!await visible('#f-loyer') || !await visible('#f-marche')) defauts.push('la fiche ne mène pas au loyer');
  await photo('fiche');
  await taper('#f-marche-charges', '45,50');
  await toucher('text=Utiliser ce loyer');
  await toucher('#btn-save');
  await p.waitForFunction(() => currentPage === 'bien-detail', null, { timeout: 8000 }).catch(() => defauts.push('la fiche ne s’enregistre pas'));
  const envoi = await p.evaluate(() => window.__BANC_ECRITURES.filter(e => e.table === 'biens' && 'loyer_en_etat' in e.valeur).map(e => [e.valeur.loyer_en_etat, e.valeur.charges_locataire_etat]).at(-1));
  if (JSON.stringify(envoi) !== '[434.5,45.5]') defauts.push('envoyé en base : ' + JSON.stringify(envoi));

  // 2 bis. La même fiche sans mensualité : « hors crédit », puis la mensualité proposée, et la mention s'en va (THO-195).
  await p.evaluate(() => { allBiens.find(x => x.id === 'bien-long').mensualite_credit = 0; sfOuvrirFiche('bien-long', 'finances'); });
  await toucher('text=Estimer la mensualité');
  await p.waitForSelector('#f-mensualite-estim button', { timeout: 5000 }).catch(() => defauts.push('aucune mensualité proposée'));
  await p.waitForTimeout(300);
  if (!await visible('#f-mensualite')) defauts.push('« Estimer la mensualité » n’amène pas la mensualité à l’écran');
  await dit('#sfn-cf-sub', /^par mois, hors crédit$/, 'la fiche sans mensualité');
  await photo('hors-credit');
  await toucher('text=Utiliser cette estimation');
  await dit('#sfn-cf-sub', /^par mois$/, 'la mensualité acceptée, la mention reste');

  // 3. Un immeuble : la commune se choisit, puis chaque logement se tape.
  await p.evaluate(() => { sfnModifie = false; navigate('nouveau'); });
  await p.waitForSelector('#f-type', { state: 'attached' });
  await p.evaluate(() => { for (const [id, v] of [['f-type', 'Immeuble'], ['f-prix', '240 000'], ['f-ville', 'Quelque part'], ['f-cp', '26790']]) sfnPoser(id, v); });
  await p.waitForSelector('#f-marche .sf-choix__o', { timeout: 5000 });
  await p.evaluate(() => sfnVoirLoyer('instant'));
  await photo('commune');
  await toucher('#f-marche .sf-choix__o >> text=Tulette');
  await p.waitForSelector('#f-marche-lot-0', { timeout: 5000 }).catch(() => defauts.push('la commune choisie ne mène à rien'));
  if (await p.inputValue('#f-ville') !== 'Tulette') defauts.push(`la ville dit « ${await p.inputValue('#f-ville')} »`);
  if (await p.getByText('Utiliser ce loyer').isVisible()) defauts.push('« Utiliser ce loyer » se montre avant tout loyer');
  await taper('#f-marche-lot-0', '45');
  await taper('#f-marche-lot-1', '62,5');
  await toucher('text=Ajouter un logement');
  if (await p.evaluate(() => document.activeElement?.id) !== 'f-marche-lot-2') defauts.push("le nouveau logement n'a pas le focus");
  await p.keyboard.type('25');
  if (await p.evaluate(() => [0, 1, 2].map(i => document.getElementById('f-marche-lot-' + i)?.value).join(' ')) !== '45 62,5 25') defauts.push('une surface tapée a disparu');
  await dit('#f-marche-res', /^Environ 1 \d{3} € par mois, charges comprises, pour 3 logements loués vides \(132,5 m² en tout\) Fourchette : de (?:1 )?\d{3} € à 1 \d{3} €$/, "le loyer de l'immeuble");
  await mesurer('immeuble'); await photo('immeuble');

  // Une ville plafonnée le dit, là où l'on décide.
  await p.evaluate(() => { sfnPoser('f-ville', 'Grenoble'); sfnPoser('f-cp', '38000'); });
  await p.waitForFunction(() => /plafonnés/.test(document.querySelector('#f-marche-notes')?.innerText || ''), null, { timeout: 5000 }).catch(() => defauts.push('Grenoble ne dit pas son plafond'));
  await mesurer('ville plafonnée'); await photo('plafond');

  // 4. Une résidence gérée : la fiche prévient, la proposition reste, même acceptée (THO-196).
  await p.evaluate(() => { sfnModifie = false; navigate('nouveau'); });
  await p.waitForSelector('#sfn-annonce-texte', { state: 'attached' });
  await p.evaluate(() => { document.getElementById('sfn-annonce-bloc').open = true; });
  await p.fill('#sfn-annonce-texte', ANNONCE.replace('Proche du centre', 'Logement en résidence services seniors, proche du centre'));
  await toucher('text=Remplir les champs vides');
  await pret();
  await p.evaluate(() => sfnVoirLoyer('instant'));
  await dit('#f-marche-res', /^Environ 480 €/, 'en résidence gérée, la proposition a disparu');
  await dit('#f-marche-notes', /^Résidence services : ce loyer de marché ne s'y applique sans doute pas\. En général/, 'la résidence gérée ne se dit pas');
  await mesurer('résidence gérée'); await photo('residence');
  await taper('#f-marche-charges', '60');
  await toucher('text=Utiliser ce loyer');
  await dit('#f-marche', /^Loyer de marché repris .* Résidence services : ce loyer/, "accepté, l'avertissement disparaît");
  await photo('residence-repris');

  if (defauts.length) rouges++;
  console.log(`${defauts.length ? '✗' : '✓'} ${width} px : de l'annonce au rendement, de la fiche à la base, un immeuble, une résidence gérée${defauts.map(d => '\n    ' + d).join('')}`);
  await c.close();
}));
await b.close(); await s.arreter();
console.log(rouges ? `${rouges} largeur(s) en défaut.` : 'Le loyer de marché : aucun défaut.');
process.exit(rouges ? 1 : 0);
