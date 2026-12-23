/* ESSAI DU FAVORI, DE BOUT EN BOUT (THO-7, écrit le 23/12 pour la v=111) : la
   vraie page d'aide fabrique le favori, il lit une fausse annonce, le vrai
   Stonefolio (faux Supabase) reçoit le texte et remplit la fiche.
   ⚠️ En FENÊTRE VISIBLE seulement : sans fenêtre, un refus du presse-papier ne
   se voit pas. Usage : xvfb-run -a node banc/favori.mjs [lecteur.js] [hostile] [capture.png]
   EN COURS (THO-167) : à refondre avec un faux portail (annonces similaires,
   photos lisibles ou refusées, portail qui coupe le lien entre fenêtres). */
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs';
import { demarrer } from './serveur.mjs'; import { jeu } from './donnees.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const lecteurForce = process.argv[2] || null, hostile = process.argv[3] === 'hostile';
const SITE='https://thomasguenon123-cloud.github.io/trackimmo/';
const s = await demarrer();
const TEXTE = `Appartement 3 pièces 62 m² à Lyon (69003)\nPrix : 235 000 €\nCharges de copropriété : 1 200 € par an\nTaxe foncière : 980 €`;
const portail = http.createServer((q,r)=>{r.setHeader('content-type','text/html; charset=utf-8');r.end('<nav>Menu du portail</nav><main>'+TEXTE.replace(/\n/g,'<br>')+'</main><p id=z></p>'+(hostile?'<script>document.addEventListener("copy",e=>{e.clipboardData.setData("text/plain","COPIE INTERDITE");e.preventDefault()})</script>':''))}).listen(0,'127.0.0.1');
await new Promise(r=>portail.on('listening',r));
const b = await chromium.launch({ headless:false });
const c = await b.newContext(); const messages=[], erreurs=[];
c.on('page', p=>{ p.on('dialog',d=>{messages.push(d.message());d.dismiss().catch(()=>{})}); p.on('pageerror',e=>erreurs.push(String(e))); });
await c.route(u=>u.href.startsWith(SITE), async r=>{ const p=new URL(r.request().url()).pathname.replace('/trackimmo',''); const rep=await fetch(s.url+p); r.fulfill({status:rep.status, contentType:rep.headers.get('content-type')||'text/plain', body:Buffer.from(await rep.arrayBuffer())}); });
await c.route(u=>/geo\.api|supabase\.co|pwned/.test(u.href), r=>r.abort());
await c.addInitScript(d=>{ window.__BANC=d; }, jeu({}));
// 1. la vraie page d'aide fabrique le favori
const aide = await c.newPage(); await aide.goto(SITE+'envoyer.html');
await aide.waitForFunction(()=>document.getElementById('favori').href.startsWith('javascript:'));
let code = await aide.evaluate(()=>document.getElementById('favori').getAttribute('href'));
if (lecteurForce) code='javascript:'+encodeURIComponent(fs.readFileSync(lecteurForce,'utf8').trim());
await aide.click('#favori'); const etat=await aide.textContent('#etat');
const retour=await aide.evaluate(()=>document.querySelector('a.lien-texte').href);
// 2. le favori, sur l'annonce
const p = await c.newPage(); await p.goto(`http://127.0.0.1:${portail.address().port}/annonce`);
await p.evaluate(h=>{const a=document.createElement('a');a.href=h;a.id='fav';a.textContent='favori';document.getElementById('z').append(a)},code);
const [sf] = await Promise.all([c.waitForEvent('page',{timeout:15000}), p.click('#fav')]);
// 3. Stonefolio
await sf.waitForSelector('#sfn-annonce-texte',{state:'visible',timeout:20000}); await sf.waitForTimeout(300);
const focus = await sf.evaluate(()=>document.activeElement.id);
await sf.keyboard.press('Control+V'); const colle = await sf.inputValue('#sfn-annonce-texte');
await sf.click('button[onclick*="sfnRemplirDepuisAnnonce"]'); await sf.waitForTimeout(300);
const champs = await sf.evaluate(()=>Object.fromEntries([...document.querySelectorAll('#content input,#content select')].filter(e=>e.value&&(e.id||e.name)).map(e=>[e.id||e.name,e.value])));
if (process.argv[4]) await sf.screenshot({path:process.argv[4]});
console.log(JSON.stringify({ok:colle.includes('235 000'),colle:colle.slice(0,45),focus,messages,erreurs,etat,retour,champs}));
await b.close(); portail.closeAllConnections(); portail.close(); await s.arreter(); process.exit(0);
