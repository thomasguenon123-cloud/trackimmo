/* OUVRIR UNE VRAIE ANNONCE, UNE FOIS, ET DIRE CE QUE LE FAVORI PEUT Y LIRE
   (THO-7, tranche C : la vérification portail par portail). À lancer à la main,
   jamais en boucle ni en CI : une annonce, un essai. Le portail doit être
   autorisé dans l'environnement de la session. Aucune donnée n'est enregistrée.
   Usage : xvfb-run -a node banc/essais/annonce-reelle.cjs <adresse de l'annonce> [fichier]
   [fichier] : y garder ce que le favori a copié, pour l'étudier sans rouvrir la page.
   HORS du dépôt, qui est public. */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const RACINE = path.resolve(__dirname, '../..'), adresse = process.argv[2];
if (!/^https:\/\//.test(adresse || '')) { console.error("Il faut l'adresse de l'annonce."); process.exit(2); }
(async () => {
  const b = await chromium.launch({ headless: false });
  const contexte = await b.newContext({ locale: 'fr-FR', viewport: { width: 1400, height: 950 } });
  // Les services tiers que le réseau de la session refuse : sans réponse, la
  // page de Bien'ici rend son écran d'erreur (23/12). On leur répond « rien ».
  // ⚠️ Pas la carte (mapici) : sans elle, la même erreur.
  await contexte.route(u => /googletagmanager|google\.com|gvt1|watcher|analytics|privacy-center|account\./.test(u.hostname),
    r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  const p = await contexte.newPage();
  const r = await p.goto(adresse, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await p.waitForFunction(() => document.body.innerText.length > 1500, null, { timeout: 22000 }).catch(() => console.log('(rendu incomplet)'));
  await p.waitForTimeout(2500);
  const h = r.headers();
  const d = await p.evaluate(async lecteur => {
    let copie = null; const ouvrir = window.open, poser = DataTransfer.prototype.setData;
    window.open = () => ({}); DataTransfer.prototype.setData = function (t, v) { copie = v; return poser.call(this, t, v); };
    try { (0, eval)(lecteur); } catch (e) { copie = 'ERREUR ' + e; }
    window.open = ouvrir; DataTransfer.prototype.setData = poser;
    const photos = [...document.images].filter(i => i.naturalWidth >= 300 && i.src.startsWith('http')).map(i => i.currentSrc || i.src);
    const lisibles = await Promise.all(photos.slice(0, 5).map(u => fetch(u).then(x => x.blob()).then(x => x.size > 0).catch(() => false)));
    return { copie, titre: document.title, h1: document.querySelector('h1')?.innerText, canonique: document.querySelector('link[rel=canonical]')?.href,
      metas: [...document.querySelectorAll('meta[property^="og:"],meta[name=description]')].map(m => [m.getAttribute('property') || m.name, m.content.slice(0, 160)]),
      jsonld: [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => s.textContent.slice(0, 900)),
      photos: photos.length, hotes: [...new Set(photos.map(u => new URL(u).hostname))], lisibles: lisibles.filter(Boolean).length + '/' + lisibles.length,
      texte: document.body.innerText };
  }, fs.readFileSync(path.join(RACINE, 'envoyer-a-stonefolio.js'), 'utf8'));
  const { charger } = require(path.join(RACINE, 'test/charger-app'));
  const lu = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null));
  const { texte, ...reste } = d;
  if (process.argv[3]) fs.writeFileSync(process.argv[3], String(d.copie));
  // Les photos que Stonefolio garderait, et celles que le favori a vues (v=115).
  const app = charger(), paquet = app.sfPaquetDepuisTexte(d.copie);
  const tri = paquet && { retenues: app.sfPaquetPhotos(paquet), titres: paquet.titres, galeries: paquet.galeries.map(g => [g.cle, g.objets, g.l.length]),
    vues: paquet.photos.map(x => [x.rang, x.alt.slice(0, 40), x.lien.slice(0, 90), x.u.slice(0, 140)]) };
  console.log(JSON.stringify({ statut: r.status(), coop: h['cross-origin-opener-policy'] || null, csp: h['content-security-policy']?.slice(0, 300) || null, ...reste,
    longueurCopie: d.copie?.length, copie: String(d.copie).slice(0, 300), luDansLaCopie: lu(((c, p) => p ? c.sfPaquetLire(p) : c.sfAnnonceLire(d.copie))(charger(), charger().sfPaquetDepuisTexte(d.copie))),
    luDansToutLeTexte: lu(charger().sfAnnonceLire(texte)), tri }, null, 1));
  await b.close(); process.exit(0);
})().catch(e => { console.log('ECHEC', String(e).slice(0, 300)); process.exit(1); });
