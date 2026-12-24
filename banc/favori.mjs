#!/usr/bin/env node
/* L'ESSAI DE L'IMPORT, DE BOUT EN BOUT (THO-7, THO-167) : la vraie page d'aide
   fabrique le favori, il lit une fausse annonce (banc/annonces.mjs), le vrai
   Stonefolio (faux Supabase) reçoit et remplit la fiche. Chaque champ est
   comparé à ce qu'on attend ; ce qui vient d'une annonce voisine est refusé.

   ⚠️ En FENÊTRE VISIBLE : sans fenêtre, un refus du presse-papier ne se voit
   pas (v=110 : 10 copies sur 10 sans fenêtre, 0 sur 10 avec). Le script ouvre
   lui-même un écran virtuel par cas (xvfb-run) : les cas tournent en parallèle
   sans partager leur presse-papier.

   Usage : node banc/favori.mjs [--cas=deux-blocs,lien-coupe] [--captures=dossier]
   Code de sortie : 0 si tout passe, 1 sinon. Aucun accès au réseau. */
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { demarrer } from './serveur.mjs';
import { jeu } from './donnees.mjs';
import { CAS, photosDe } from './annonces.mjs';

const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const SITE = 'https://thomasguenon123-cloud.github.io/trackimmo/';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
// Les espaces insécables que Stonefolio pose ne comptent pas dans la comparaison.
const plat = s => String(s).replace(/[\u00a0\u202f]/g, ' ');

async function essayer(nom) {
  const cas = CAS[nom];
  const { chromium } = createRequire(import.meta.url)('playwright');
  const s = await demarrer();
  const b = await chromium.launch({ headless: false,
    // Un vrai portail ne doit même pas voir une connexion d'avance : tout nom d'hôte est coupé.
    args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  const defauts = [];
  try {
    const c = await b.newContext({ viewport: { width: 1280, height: 900 } });
    const messages = [], erreurs = [], requetes = [];
    let favoriClique = false;
    c.on('page', p => {
      p.on('dialog', d => { messages.push(d.message()); d.dismiss().catch(() => {}); });
      p.on('pageerror', e => erreurs.push(String(e)));
    });
    const portail = new URL(cas.url).origin;
    await c.route('**/*', async r => {
      const q = r.request(), u = new URL(q.url());
      if (u.href.startsWith(SITE)) {
        const rep = await fetch(s.url + u.pathname.replace('/trackimmo', ''));
        return r.fulfill({ status: rep.status, contentType: rep.headers.get('content-type') || 'text/plain', body: Buffer.from(await rep.arrayBuffer()) });
      }
      if (favoriClique && q.frame().page() === annonce) requetes.push(u.href);
      if (u.origin === portail && u.pathname.startsWith('/photos/')) {
        return r.fulfill({ contentType: 'image/png', headers: cas.photos === 'lisibles' ? { 'access-control-allow-origin': '*' } : {}, body: PNG });
      }
      // Le service des communes (geo.api.gouv.fr) : muet, sauf si le cas donne sa réponse.
      if (cas.communes && u.hostname === 'geo.api.gouv.fr') return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(cas.communes) });
      if (u.href === cas.url) return r.fulfill({ contentType: 'text/html; charset=utf-8', headers: cas.entetes || {}, body: cas.html });
      return r.abort();
    });
    await c.addInitScript(d => { window.__BANC = d; }, { ...jeu({}), relais: true });

    // 1. La vraie page d'aide fabrique le favori.
    const aide = await c.newPage();
    await aide.goto(SITE + 'envoyer.html');
    await aide.waitForFunction(() => document.getElementById('favori').href.startsWith('javascript:'));
    let code = await aide.evaluate(() => document.getElementById('favori').getAttribute('href'));
    if (cas.ancien) code = 'javascript:' + encodeURIComponent(`(function(){var z=document.createElement('textarea');z.value=${JSON.stringify(cas.ancien)};document.body.appendChild(z);z.select();document.execCommand('copy');z.remove();window.open('${SITE}#envoyer-annonce','_blank')})()`);

    // 2. Le favori, sur l'annonce.
    var annonce = await c.newPage();
    await annonce.goto(cas.url);
    await annonce.evaluate(h => { const a = document.createElement('a'); a.href = h; a.id = 'fav'; a.textContent = 'favori'; document.getElementById('z').append(a); }, code);
    favoriClique = true;
    const [sf] = await Promise.all([c.waitForEvent('page', { timeout: 15000 }), annonce.click('#fav')]);

    // 3. Stonefolio : l'annonce arrive seule, ou se colle quand le portail coupe le lien.
    await sf.waitForSelector('#sfn-annonce-texte', { state: 'visible', timeout: 20000 });
    const arrivee = () => sf.waitForFunction(() => /rempli|plusieurs annonces/.test(document.getElementById('sfn-annonce-bilan').textContent), null, { timeout: 5000 }).then(() => true, () => false);
    const seule = await arrivee();
    if (seule !== (cas.voie === 'direct')) defauts.push(seule ? "l'annonce est arrivée seule alors que le lien est coupé" : "l'annonce n'est pas arrivée seule");
    if (!seule) {
      await sf.click('#sfn-annonce-texte');
      await sf.keyboard.press('Control+V');
      await sf.click('button[onclick*="sfnRemplirDepuisAnnonce"]');
      if (!await arrivee()) defauts.push('rien de rempli après le collage');
    }
    await sf.waitForTimeout(300);
    // Les photos arrivent après les champs, une à une.
    await sf.waitForFunction(() => !sfnPhotos || sfnPhotos.finie, null, { timeout: 15000 }).catch(() => defauts.push('la reprise des photos ne finit pas'));
    // Une image s'affiche un instant après son arrivée : l'attendre, puis juger.
    await sf.evaluate(() => { if (sfnPhotos?.recues) sfnVoirPhotos(); });
    await sf.waitForFunction(() => [...document.querySelectorAll('#bien-photos-grid img')].every(i => i.complete && i.naturalWidth), null, { timeout: 5000 }).catch(() => {});
    if (args.captures) await sf.screenshot({ path: path.join(String(args.captures), nom + '.png'), fullPage: true });
    const vu = await sf.evaluate(() => ({
      champs: { ...Object.fromEntries([...document.querySelectorAll('.sfn input[id^="f-"], .sfn select[id^="f-"]')].map(e => [e.id, e.type === 'checkbox' ? (e.checked ? 'oui' : 'non') : e.value])) },
      cout: document.getElementById('sfn-cout-val').textContent,
      bilan: document.getElementById('sfn-annonce-bilan').innerText, xss: window.__xss || 0,
      biens: (window.__BANC?.tables?.biens || []).length,
      demandees: window.__BANC_PHOTOS || [], photos: bienPhotos.map(p => [p.name, p._file.type, p.data.length]),
      vignettes: [...document.querySelectorAll('#bien-photos-grid img')].filter(i => i.naturalWidth === 1600).length, dit: document.getElementById('sfn-annonce-photos')?.innerText || '',
    }));
    // Le coût total affiché : ce que l'annonce appelle « montant du projet ».
    const lu = id => plat((id === 'cout-total' ? vu.cout : vu.champs[id]) ?? '');
    for (const [id, v] of Object.entries(cas.attendu)) {
      if (lu(id) !== v) defauts.push(`${id} : « ${lu(id)} » au lieu de « ${v} »`);
    }
    // `sansBilan` : le bilan dit ce que l'annonce portait, le champ ce qu'on en garde.
    const tout = plat(Object.values(vu.champs).join('\n') + (cas.sansBilan ? '' : '\n' + vu.bilan));
    for (const i of cas.interdits) if (tout.includes(i)) defauts.push(`« ${i} » est entré dans la fiche`);
    if (cas.bilan && !cas.bilan.test(vu.bilan)) defauts.push(`le bilan ne dit pas ${cas.bilan}`);
    const photos = photosDe(cas);
    if (vu.demandees.map(u => u.replace(portail, '')).join('\n') !== photos.join('\n')) defauts.push(`photos demandées : ${vu.demandees.join(', ') || 'aucune'} au lieu de ${photos.join(', ') || 'aucune'}`);
    if (vu.photos.length !== photos.length || vu.vignettes !== photos.length) defauts.push(`${vu.photos.length} photos dans la fiche, ${vu.vignettes} vignettes réduites, au lieu de ${photos.length}`);
    if (vu.photos.some(([nom, type], i) => nom !== `annonce-${i + 1}.jpg` || type !== 'image/jpeg')) defauts.push('photos mal rangées : ' + vu.photos.join(' ; '));
    if (photos.length && !vu.dit.startsWith(`${photos.length} photos reprises`)) defauts.push(`le bilan dit « ${vu.dit} »`);
    if (vu.xss) defauts.push('injection exécutée');
    if (vu.biens !== jeu({}).tables.biens.length) defauts.push('un bien a été enregistré sans accord');
    if (requetes.length) defauts.push('le favori appelle le réseau : ' + requetes.join(', '));
    if (messages.length) defauts.push('message inattendu : ' + messages.join(' / '));
    if (erreurs.length) defauts.push('erreur de script : ' + erreurs.join(' / '));
    const n = Object.keys(cas.attendu).filter(id => lu(id) === cas.attendu[id]).length;
    console.log(`${defauts.length ? '✗' : '✓'} ${nom} : ${n}/${Object.keys(cas.attendu).length} champs, ${vu.photos.length} photos (${seule ? 'arrivée directe' : 'collé'})${defauts.map(d => '\n    ' + d).join('')}`);
  } finally { await b.close(); }
  process.exit(defauts.length ? 1 : 0);
}

if (args.seul) {
  essayer(String(args.seul)).catch(e => { console.log(`✗ ${args.seul} : interrompu, ${String(e).slice(0, 400)}`); process.exit(1); });
} else {
  const noms = args.cas ? String(args.cas).split(',') : Object.keys(CAS);
  const inconnus = noms.filter(n => !CAS[n]);
  if (inconnus.length) { console.error('Cas inconnu : ' + inconnus.join(', ')); process.exit(2); }
  const ICI = fileURLToPath(import.meta.url), file = noms.map((n, i) => [n, i]);
  let rouges = 0;
  const ouvrier = async () => {
    for (let x; (x = file.shift());) {
      const [n, i] = x;
      // Un numéro d'écran par cas : `xvfb-run -a` se trompe quand plusieurs partent ensemble.
      const p = spawn('xvfb-run', ['-n', String(120 + (process.pid % 400) * 10 + i), '-s', '-screen 0 1400x1000x24', process.execPath, ICI, '--seul=' + n,
        ...(args.captures ? ['--captures=' + args.captures] : [])], { stdio: ['ignore', 'pipe', 'pipe'] });
      let sortie = '';
      p.stdout.on('data', d => { sortie += d; }); p.stderr.on('data', d => { sortie += d; });
      const code = await new Promise(ok => { p.on('close', ok); p.on('error', e => { sortie += e.message; ok(1); }); });
      if (code) rouges++;
      console.log(sortie.trim() || `✗ ${n} : aucune sortie (code ${code})`);
    }
  };
  await Promise.all(Array.from({ length: Math.max(2, Math.min(4, os.cpus().length)) }, ouvrier));
  console.log(`Import d'annonce : ${noms.length - rouges}/${noms.length} cas sans défaut.`);
  process.exit(rouges ? 1 : 0);
}
