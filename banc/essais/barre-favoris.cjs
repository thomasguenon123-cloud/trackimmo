/* LE FAVORI, CLIQUÉ DANS LA VRAIE BARRE DE CHROMIUM (THO-7, v=113), sur une page
   de théâtre à la politique stricte. Le banc (banc/favori.mjs) clique un lien
   posé dans la page, que la CSP de la page peut bloquer ; un favori de la barre
   n'y est pas soumis. À lancer à la main, il faut xdotool.
   Usage : xvfb-run -a -s '-screen 0 1200x900x24' node banc/essais/barre-favoris.cjs <politique>
   Politiques : nue, csp, csp-nonce, trusted-types, copie-refusee, coop, sandbox.
   Attendu : « colle » partout, « direct » partout sauf coop ; rien avec sandbox. */
const {chromium}=require('playwright'),fs=require('fs'),http=require('http'),{execSync}=require('child_process'),os=require('os'),path=require('path');
const quoi=process.argv[2]||'nue';
const T=`<!doctype html><title>Appartement 3 pièces 62 m² Lyon (69003) - 235 000 €</title><body><h1>Appartement 3 pièces</h1><p>235 000 €</p></body>`;
const P={
 nue:{},
 csp:{'content-security-policy':"default-src 'none'; script-src 'none'; style-src 'none'; connect-src 'none'; img-src 'none'; frame-src 'none'; form-action 'none'"},
 'csp-nonce':{'content-security-policy':"default-src 'self'; script-src 'self' 'nonce-abc' 'strict-dynamic'; object-src 'none'; base-uri 'none'"},
 'trusted-types':{'content-security-policy':"require-trusted-types-for 'script'; trusted-types 'none'; script-src 'self'"},
 'copie-refusee':{'permissions-policy':'clipboard-write=(), clipboard-read=()'},
 coop:{'cross-origin-opener-policy':'same-origin','cross-origin-embedder-policy':'require-corp','content-security-policy':"script-src 'self'"},
 sandbox:{'content-security-policy':"sandbox allow-scripts allow-same-origin"}};
if(!P[quoi]){console.error('Politique inconnue');process.exit(2)}
(async()=>{
 // Origine de Stonefolio simulée : un second port ; il dit « pret » et note ce qui arrive.
 const sf=http.createServer((q,r)=>{r.setHeader('content-type','text/html');r.end(`<title>SF</title><body><textarea id=t></textarea><script>addEventListener('message',e=>{if(e.data&&e.data.sf==='annonce')window.recu=e.data});let n=0;const i=setInterval(()=>{if(opener)opener.postMessage({sf:'pret'},'*');if(++n>20)clearInterval(i)},100)</script>`)}).listen(0);
 const site=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/html; charset=utf-8',...P[quoi]});r.end(T)}).listen(0);
 const A=`http://localhost:${sf.address().port}/`,B=`http://127.0.0.1:${site.address().port}/annonce/12345`;
 const code='javascript:'+encodeURIComponent(fs.readFileSync(path.join(__dirname,'../../envoyer-a-stonefolio.js'),'utf8').replace('https://thomasguenon123-cloud.github.io/trackimmo/',A));
 const prof=fs.mkdtempSync(path.join(os.tmpdir(),'prof-'));fs.mkdirSync(prof+'/Default');
 fs.writeFileSync(prof+'/Default/Bookmarks',JSON.stringify({roots:{bookmark_bar:{children:[{id:'5',name:'ENVOYER',type:'url',url:code}],id:'1',name:'b',type:'folder'},other:{children:[],id:'2',name:'o',type:'folder'},synced:{children:[],id:'3',name:'s',type:'folder'}},version:1}));
 fs.writeFileSync(prof+'/Default/Preferences',JSON.stringify({bookmark_bar:{show_on_all_tabs:true}}));
 const c=await chromium.launchPersistentContext(prof,{headless:false,viewport:null,args:['--no-proxy-server','--window-position=0,0','--window-size=1200,900'],ignoreDefaultArgs:['--enable-automation','--disable-popup-blocking']});
 const p=c.pages()[0]||await c.newPage();const msg=[];c.on('page',x=>x.on('dialog',d=>{msg.push(d.message());d.dismiss()}));p.on('dialog',d=>{msg.push(d.message());d.dismiss()});
 await p.goto(B);await p.waitForTimeout(700);
 const g=await p.evaluate(()=>({h:outerHeight-innerHeight}));
 const attendre=c.waitForEvent('page',{timeout:6000}).catch(()=>null);
 execSync(`xdotool mousemove 60 ${g.h-18} click 1`);
 const n=await attendre;let res={barre:g.h,onglet:!!n};
 if(n){await n.waitForLoadState();await n.waitForTimeout(1200);res.direct=await n.evaluate(()=>!!window.recu&&window.recu.titre);await n.click('#t');await n.keyboard.press('Control+V');await n.waitForTimeout(200);res.colle=(await n.inputValue('#t')).slice(0,34)}
 res.messages=msg;console.log(quoi.padEnd(14),JSON.stringify(res));await c.close();process.exit(0)
})().catch(e=>{console.log(quoi,'ECHEC',String(e).slice(0,300));process.exit(1)});
