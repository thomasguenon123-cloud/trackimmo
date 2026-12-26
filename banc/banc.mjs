#!/usr/bin/env node
/* LE BANC D'ESSAI — rend chaque écran de l'application dans un vrai Chromium,
   à trois largeurs (ordinateur, iPad, iPhone), avec un faux Supabase et des
   données fictives, et refuse :
   · une ERREUR de script (pageerror : ReferenceError d'un écran qu'aucun test
     ne rend — deux en v=100, vues seulement au banc) ;
   · un refus de la politique de sécurité (CSP) : un nouvel hôte appelé sans
     être déclaré casse EN SILENCE en production ;
   · un écran VIDE (témoin positif : un rendu vide ferait passer le reste) ;
   · un DÉBORDEMENT horizontal (Safari sur iPhone dézoome toute l'application
     pour un seul élément trop large) — mesuré en neutralisant le filet
     `overflow-x:clip`, sinon il masque ce qu'on cherche (sans --piege) ;
   · une EXPLICATION illisible : chaque « ? » de l'écran s'ouvre, et sa bulle
     doit se poser contre lui, dans la largeur de l'appareil (sans --piege) ;
   · une INJECTION : avec --piege, chaque texte libre porte un
     `"><img onerror=…>` ; s'il s'exécute, window.__xss le compte.
   Aucun réseau : tout ce qui ne vient pas du serveur local est coupé.

   Les deux passages se complètent : sans --piege, puis avec.
   Usage : node banc/banc.mjs [--piege] [--vues=bureau,ipad,iphone]
           [--ecrans=accueil,fiche-…] [--json=chemin]
   Code de sortie : 0 si tout passe, 1 sinon. Demande Playwright (installé dans
   les sessions cloud ; en CI : npm i --no-save playwright@<version épinglée>). */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { demarrer } from './serveur.mjs';
import { jeu, revision } from './donnees.mjs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v ?? true];
}));

const VUES = {
  bureau: { viewport: { width: 1280, height: 900 } },
  ipad: { viewport: { width: 820, height: 1180 }, hasTouch: true },
  iphone: { ...devices['iPhone 13'] },
};

// Chaque écran : comment y aller (évalué dans la page), et s'il demande un administrateur.
const fiche = (id, onglet) => ({ nom: `fiche-${id}-${onglet}`, aller: `sfOuvrirFiche('${id}', '${onglet}')` });
const ECRANS = [
  { nom: 'accueil', aller: `navigate('accueil')` },
  { nom: 'biens', aller: `navigate('biens')` },
  ...['tableau', 'grille', 'kanban'].map(v => ({ nom: `biens-prospection-${v}`, aller: `navigate('biens'); sfSetOnglet('prospect'); setView('${v}')` })),
  ...['tableau', 'grille'].map(v => ({ nom: `biens-detenus-${v}`, aller: `navigate('biens'); sfSetOnglet('detenus'); setView('${v}')` })),
  ...['bien', 'finances', 'visites', 'nego', 'locatif', 'sci'].map(o => fiche('bien-immeuble', o)),
  ...['bien', 'finances', 'visites', 'nego'].map(o => fiche('bien-long', o)),
  fiche('bien-t4', 'finances'),
  { nom: 'fiche-tableau-du-pret', aller: `sfOuvrirFiche('bien-immeuble', 'finances'); (async () => {
      while (!document.querySelector('.sfp-details')) await new Promise(r => setTimeout(r, 30));
      document.querySelector('.sfp-details').open = true; })()` },
  { nom: 'suivi-performance', aller: `mfTab = 'performance'; navigate('module-financier')` },
  { nom: 'suivi-declaration-en-propre', aller: `mfTab = 'performance'; mfDeclarantId = 'propre'; navigate('module-financier')` },
  { nom: 'suivi-mensuel', aller: `mfTab = 'suivi'; navigate('module-financier')` },
  { nom: 'locataires', aller: `navigate('locataires')` },
  { nom: 'locataire-formulaire', aller: `navigate('locataires'); openLocataireModal('loc-1')` },
  { nom: 'locataire-revision', aller: `navigate('locataires'); closeAdmModal(); (async () => { await sfReviserDemarrer('loc-2');
      sfReviserRepondre('passoire', false); sfReviserRepondre('ailleurs', false); })()` },
  { nom: 'locataire-revision-refusee', aller: `navigate('locataires'); sfReviserDemarrer('loc-1')` },
  // La lettre, d'une révision enregistrée : ses adresses, puis elle-même.
  ...['lettre', 'adresses'].map(vue => ({ nom: 'locataire-revision-' + vue, aller: `navigate('locataires'); (async () => { await sfReviserDemarrer('loc-2');
      sfRev.loc = sfRevisionAvec(sfRev.loc, ${JSON.stringify(revision(!!args.piege))}, 606.91); sfRev.bien.adresse ||= '12 rue de l’Exemple'; sfReviserLettre(${vue === 'adresses'}); })()` })),
  // Les quittances : ses mois, les mentions d'une SCI, le document à enregistrer, puis enregistré et signé.
  { nom: 'locataire-quittances', aller: `navigate('locataires'); sfQuitDemarrer('loc-1')` },
  { nom: 'locataire-quittance-cadre', aller: `navigate('locataires'); sfQuitDemarrer('loc-1', { cle: '2026-10' })` },
  { nom: 'locataire-quittance-mentions', aller: `navigate('locataires'); (async () => { await sfQuitDemarrer('loc-1', { cle: '2026-10' }); sfQuit.loc.type_bail = 'Meublé'; sfQuitRendre(); })()` },
  { nom: 'locataire-quittance-document', aller: `navigate('locataires'); (async () => { await sfQuitDemarrer('loc-1', { cle: '2026-10' });
      sfQuit.adresses = null; sfQuit.loc.type_bail = 'Vide'; Object.assign(sfQuit.rep, { aide: true, aideTexte: '215,40', conv: true, maxTexte: '900', accTexte: '45' }); sfQuitRendre(); })()` },
  { nom: 'locataire-quittance-enregistree', aller: `navigate('locataires'); sfQuitDemarrer('loc-1', { cle: '2026-11' })` },
  ...['sci', 'annuaire', 'echeances', 'bilans'].map(t => ({ nom: `administration-${t}`, aller: `adminTab = '${t}'; navigate('administration')` })),
  { nom: 'simulations', aller: `navigate('simulateur')` },
  { nom: 'simulation-lecture', aller: `sfsOuvrir({ id: 'sim-1', mode: 'lecture' })` },
  { nom: 'comptes-rendus', aller: `navigate('visites')` },
  { nom: 'compte-rendu-lecture', aller: `sfcOuvrir({ id: 'vis-1', mode: 'lecture' })` },
  { nom: 'portails', aller: `navigate('portails')` },
  { nom: 'marche', aller: `navigate('marche-recherche')` },
  { nom: 'parametres', aller: `navigate('parametres')` },
  { nom: 'utilisateurs', aller: `navigate('admin')`, admin: true },
  { nom: 'nouveau-bien', aller: `navigate('nouveau')` },
  // Le comparateur après impôt avec ses trois lignes propres au bien : gros travaux, classe G, recettes
  // de loueur professionnel. En dernier : il change la fiche.
  { nom: 'fiche-apres-impot-complete', aller: `Object.assign(allBiens.find(b => b.id === 'bien-long'), { type_bien: 'Immeuble', travaux: 60000,
      fiscalite: { loyer_meuble: 2600, mobilier: 12000 } }); sfOuvrirFiche('bien-long', 'finances')` },
];

async function ouvrir(navigateur, base, vue, { admin, piege }) {
  const ctx = await navigateur.newContext({ ...VUES[vue], colorScheme: 'dark' });
  const page = await ctx.newPage();
  const journal = { erreurs: [], csp: [] };
  page.on('pageerror', e => journal.erreurs.push(String(e.message || e).slice(0, 300)));
  page.on('console', m => {
    if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) journal.csp.push(m.text().slice(0, 300));
  });
  await page.route(u => !u.href.startsWith(base + '/'), r => r.abort());
  await page.addInitScript(d => { window.__BANC = d; }, jeu({ admin, piege }));
  await page.goto(base + '/index.html');
  await page.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && allBiens.length > 0, null, { timeout: 20000 });
  return { ctx, page, journal };
}

/* ⚠️ La largeur est celle de l'APPAREIL, jamais `window.innerWidth` : en
   émulation iPhone, la fenêtre s'élargit avec ce qui dépasse (c'est le dézoom
   de Safari), et l'écart valait toujours 0. Trouvé par mutation le 23/12. */
async function mesurer(page, largeur) {
  return page.evaluate(largeur => {
    const st = document.createElement('style');
    st.textContent = 'html,body{overflow-x:visible!important}';
    document.head.appendChild(st);
    const debord = document.documentElement.scrollWidth - largeur;
    let fautif = '';
    if (debord > 1) {
      for (const e of document.querySelectorAll('body *')) {
        const r = e.getBoundingClientRect();
        if (r.width && r.right > largeur + 1 && getComputedStyle(e).position !== 'fixed') {
          fautif = `${e.tagName.toLowerCase()}.${String(e.className).split(' ').slice(0, 2).join('.')}`; break;
        }
      }
    }
    st.remove();
    const contenu = (document.getElementById('content')?.innerText || '').trim().length;
    return { debord, fautif, contenu, xss: (window.__xss || 0) + document.querySelectorAll('img[src="x"]').length };
  }, largeur);
}

/* Dans une fenêtre, la bulle d'un « ? » partait à droite de toute la marge de la fenêtre : coupée sur
   iPad, presque hors de l'écran sur ordinateur (trouvé le 25/12, v=127). Un écran sans « ? » ne prouve
   rien : `vues` les compte, et le banc en exige au total. */
async function bulles(page, largeur) {
  return page.evaluate(largeur => {
    const defauts = []; let vues = 0;
    for (const b of document.querySelectorAll('.sf-lex__b')) {
      const r = b.getBoundingClientRect();
      // Une fenêtre fermée garde sa place, transparente : ses « ? » ne se touchent pas.
      if (!r.width || r.left < 0 || r.right > largeur || !b.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      sfLexOuvrir(b);
      const x = b.nextElementSibling.getBoundingClientRect(), nom = (b.getAttribute('aria-label') || '').slice(0, 60);
      vues++;
      if (x.left < 0 || x.right > largeur) defauts.push(`« ${nom} » sort de l'écran (${Math.round(x.left)} à ${Math.round(x.right)} px)`);
      else if (Math.min(Math.abs(x.top - r.bottom - 8), Math.abs(r.top - 8 - x.bottom)) > 2) defauts.push(`« ${nom} » loin de son bouton`);
      sfLexOuvrir(b);
    }
    return { vues, defauts };
  }, largeur);
}

async function main() {
  const vues = String(args.vues || 'bureau,ipad,iphone').split(',');
  const filtre = args.ecrans ? String(args.ecrans).split(',') : null;
  const piege = !!args.piege;
  const serveur = await demarrer();
  const navigateur = await chromium.launch();
  const echecs = [], bilan = [];
  try {
    // Les largeurs tournent en parallèle, chacune dans son contexte.
    await Promise.all(vues.map(async vue => {
      for (const admin of [false, true]) {
        const ecrans = ECRANS.filter(e => !!e.admin === admin && (!filtre || filtre.includes(e.nom)));
        if (!ecrans.length) continue;
        const { ctx, page, journal } = await ouvrir(navigateur, serveur.url, vue, { admin, piege });
        for (const ecran of ecrans) {
          const avant = { erreurs: journal.erreurs.length, csp: journal.csp.length };
          let echec = null;
          try {
            await page.evaluate(code => (0, eval)(code), ecran.aller);
            await page.waitForFunction(() => (document.getElementById('content')?.innerText || '').trim().length > 30, null, { timeout: 8000 }).catch(() => {});
            await page.waitForTimeout(400);
          } catch (e) { echec = `navigation impossible : ${String(e.message).split('\n')[0]}`; }
          const m = await mesurer(page, VUES[vue].viewport.width);
          const probl = [];
          if (echec) probl.push(echec);
          journal.erreurs.slice(avant.erreurs).forEach(e => probl.push(`erreur de script : ${e}`));
          journal.csp.slice(avant.csp).forEach(e => probl.push(`refus CSP : ${e}`));
          if (m.contenu <= 30) probl.push('écran vide');
          // Un texte piégé fait 60 caractères d'un seul tenant : la mise en page se juge sans lui.
          if (!piege && m.debord > 1) probl.push(`débordement horizontal de ${m.debord} px (${m.fautif})`);
          if (m.xss) probl.push(`injection exécutée (${m.xss})`);
          const aides = piege ? { vues: 0, defauts: [] } : await bulles(page, VUES[vue].viewport.width);
          if (aides.defauts.length) probl.push(`${aides.defauts.length} aide(s) sur ${aides.vues} : ${aides.defauts[0]}`);
          bilan.push({ vue, ecran: ecran.nom, ...m, aides: aides.vues, ok: !probl.length });
          probl.forEach(p => echecs.push(`[${vue}] ${ecran.nom} : ${p}`));
          // Une injection compte une fois : on remet le compteur à zéro.
          await page.evaluate(() => { window.__xss = 0; document.querySelectorAll('img[src="x"]').forEach(i => i.remove()); });
        }
        await ctx.close();
      }
    }));
  } finally {
    await navigateur.close();
    await serveur.arreter();
  }
  if (args.json) fs.writeFileSync(String(args.json), JSON.stringify({ piege, bilan, echecs }, null, 2));
  const ok = bilan.filter(b => b.ok).length;
  const ouvertes = bilan.reduce((n, b) => n + b.aides, 0);
  if (!piege && !filtre && !ouvertes) echecs.push('aucun « ? » trouvé : la sonde des aides ne regarde plus rien');
  console.log(`Banc${piege ? ' (textes piégés)' : ''} : ${ok}/${bilan.length} écrans sans défaut, ${vues.length} largeur(s)${piege ? '' : `, ${ouvertes} aides ouvertes`}.`);
  if (echecs.length) { console.log(echecs.map(e => '  ✗ ' + e).join('\n')); process.exit(1); }
}

main().catch(e => { console.error('Banc interrompu :', e); process.exit(2); });
