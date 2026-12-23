/* PROTOTYPE du 23/12 (THO-7, tranche C) — à supprimer une fois repris dans le
   code. L'annonce passe d'onglet à onglet (postMessage), photos comprises, le
   presse-papier restant en secours. Mesuré dans Chromium, fenêtre visible :
   « cors » 12 photos de 1 Mo en 1 s (3/3, et 1/1 avec une page lente de 4 s) ;
   « sans-cors » les champs passent, les 12 photos sont refusées (3/3) ;
   « coop » le lien est coupé par le portail, le presse-papier marche (3/3).
   Usage : xvfb-run -a node transfert-direct.cjs cors|sans-cors|coop [délai ms],
   dans un dossier qui contient p0.jpg à p11.jpg. */
const {chromium}=require('playwright'),http=require('http'),fs=require('fs');
const [,,cas,lenteur='0']=process.argv; const cors=cas!=='sans-cors', coop=cas==='coop';
const serv=(f,hote)=>new Promise(ok=>{const s=http.createServer(f).listen(0,hote,()=>ok({s,u:`http://${hote==='127.0.0.1'?'127.0.0.1':'localhost'}:${s.address().port}`}))});
(async()=>{
 const cdn=await serv((q,r)=>{const f=q.url.slice(1);r.writeHead(200,{'content-type':'image/jpeg',...(cors?{'access-control-allow-origin':'*'}:{})});r.end(fs.readFileSync(f))},'127.0.0.1');
 const sf=await serv((q,r)=>{setTimeout(()=>{r.setHeader('content-type','text/html; charset=utf-8');r.end(`<textarea id=t></textarea><script>
  window.recu=null;window.t0=performance.now();
  addEventListener('message',async e=>{ if(e.source!==window.opener||!e.data||e.data.sf!=='annonce'||window.recu) return; window.recu={champs:e.data.champs,photos:0,refus:e.data.refus};
   for(const b of e.data.photos){ if(!(b instanceof Blob)||!/^image\\/(jpeg|png|webp|avif)$/.test(b.type)) continue; const im=await createImageBitmap(b),k=Math.min(1,1600/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);const o=await new Promise(z=>c.toBlob(z,'image/jpeg',.82));if(o&&o.size)window.recu.photos++; }
   window.recu.ms=Math.round(performance.now()-window.t0); window.recu.fini=true; });
  if(window.opener){const i=setInterval(()=>{if(window.recu)return clearInterval(i);window.opener.postMessage({sf:'pret'},'*')},250)} else window.coupe=true;
 </script>`)},+lenteur)},'localhost');
 const portail=await serv((q,r)=>{r.writeHead(200,{'content-type':'text/html; charset=utf-8',...(coop?{'cross-origin-opener-policy':'same-origin'}:{})});r.end('<h1>Maison</h1><p id=z></p>'+[...Array(12)].map((_,i)=>`<img src="${cdn.u}/p${i}.jpg" width=200>`).join(''))},'127.0.0.1');
 const fav=`(function(){var SF=${JSON.stringify(sf.u)},w;function copie(e){e.clipboardData.setData('text/plain','ANNONCE DE SECOURS');e.preventDefault()}addEventListener('copy',copie,true);var z=document.createElement('textarea');z.value='x';document.body.appendChild(z);z.select();document.execCommand('copy');removeEventListener('copy',copie,true);z.remove();
 var refus=0;var lot=Promise.all([].map.call(document.images,function(i){return fetch(i.currentSrc||i.src).then(function(r){return r.blob()}).catch(function(){refus++;return null})}));
 addEventListener('message',function(e){if(e.origin!==SF||e.source!==w||!e.data||e.data.sf!=='pret'||w.__fait)return;lot.then(function(p){if(fait)return;fait=true;w.postMessage({sf:'annonce',champs:{titre:document.querySelector('h1').textContent,lien:location.href},photos:p.filter(Boolean),refus:refus},SF)})});var fait=false;w=window.open(SF+'/#envoyer-annonce','_blank')})()`.replace("||w.__fait",'');
 const b=await chromium.launch({headless:false}),c=await b.newContext(),p=await c.newPage();
 await p.goto(portail.u); await p.waitForFunction(()=>[...document.images].every(i=>i.complete));
 await p.evaluate(h=>{const a=document.createElement('a');a.href=h;a.id='fav';a.textContent='favori';document.getElementById('z').append(a)},'javascript:'+encodeURIComponent(fav));
 const [w]=await Promise.all([c.waitForEvent('page',{timeout:20000}),p.click('#fav')]); await w.waitForLoadState();
 await w.waitForFunction(()=>window.coupe||(window.recu&&window.recu.fini),null,{timeout:15000}).catch(()=>{});
 const r=await w.evaluate(()=>({recu:window.recu,coupe:!!window.coupe})); await w.click('#t'); await w.keyboard.press('Control+V'); const secours=await w.inputValue('#t');
 console.log(cas,lenteur,JSON.stringify({...r,secours:secours==='ANNONCE DE SECOURS'})); await b.close(); process.exit(0);
})().catch(e=>{console.log(cas,'ECHEC',String(e).slice(0,160));process.exit(1)});
