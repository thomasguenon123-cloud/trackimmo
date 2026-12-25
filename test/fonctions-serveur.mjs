/* BANC DES FONCTIONS SERVEUR (v=102) — exécuté par fonctions-serveur.test.js.
   Chaque fonction de supabase/functions/ est chargée telle quelle, Supabase et
   fetch simulés : aucun réseau, aucune clé. Validé par mutation le 17/10/2026 (6 sur 6). */
// Essai hors ligne des fonctions serveur de la v=102 : Supabase et fetch simulés.
import fs from 'node:fs';
const R = process.argv[2];
const charger = async (fichier, remplacements) => {
  let src = fs.readFileSync(R + '/supabase/functions/' + fichier, 'utf8');
  for (const [a, b] of remplacements) src = src.replace(a, b);
  let handler;
  globalThis.Deno = { serve: (h) => { handler = h; }, env: { get: (k) => ({ SUPABASE_URL: 'https://projet.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'cle-service', NEWSAPI_KEY: 'cle-news' })[k] } };
  globalThis.__serve = (h) => { handler = h; };
  await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64') + '#' + Math.random());
  return handler;
};
const jwt = (sub) => 'xx.' + Buffer.from(JSON.stringify({ sub, role: 'authenticated' })).toString('base64url') + '.sig';
const ACTIF = '11111111-1111-1111-1111-111111111111', ATTENTE = '22222222-2222-2222-2222-222222222222';
const STATUTS = { [ACTIF]: 'active', [ATTENTE]: 'pending' };
let ok = 0, ko = 0;
const verifie = (cond, lib) => { if (cond) ok++; else { ko++; console.log('ÉCHEC :', lib); } };

// ── 1. news-proxy et taux-credit : compte actif seulement ──
globalThis.fetch = async (url, opt = {}) => {
  url = String(url);
  if (url.includes('/rest/v1/profiles')) {
    const sub = (url.match(/user_id=eq\.([0-9a-f-]+)/) || [])[1];
    if (opt.headers?.apikey !== 'cle-service') return { ok: false, status: 401, json: async () => ({}) };
    return { ok: true, json: async () => (STATUTS[sub] ? [{ status: STATUTS[sub] }] : []) };
  }
  if (url.includes('newsapi.org')) return { ok: true, json: async () => ({ totalResults: 1, articles: [{ title: 'Poitiers', description: 'x', url: 'https://a.fr' }] }) };
  if (url.includes('data-api.ecb.europa.eu')) return { ok: true, text: async () => 'KEY,FREQ,TIME_PERIOD,OBS_VALUE\n' + Array.from({ length: 24 }, (_, i) => `X,M,${2024 + Math.floor((8 + i) / 12)}-${String((8 + i) % 12 + 1).padStart(2, '0')},3.5`).join('\n') };
  return { ok: false, status: 404 };
};
const news = await charger('news-proxy/index.ts', [["import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';", 'const serve = globalThis.__serve;']]);
const appelNews = (auth) => news(new Request('http://x/', { method: 'POST', headers: auth ? { Authorization: auth, 'content-type': 'application/json' } : {}, body: JSON.stringify({ q: 'Poitiers' }) }));
verifie((await appelNews('Bearer ' + jwt(ACTIF))).status === 200, 'news : un compte actif obtient les actualités');
verifie((await appelNews('Bearer ' + jwt(ATTENTE))).status === 403, 'news : un compte en attente est refusé');
verifie((await appelNews(null)).status === 403, 'news : sans jeton, refusé');
verifie((await appelNews('Bearer ' + jwt('33333333-3333-3333-3333-333333333333'))).status === 403, 'news : un compte sans profil est refusé');
const taux = await charger('taux-credit/index.ts', []);
const appelTaux = (sub) => taux(new Request('http://x/', { method: 'POST', headers: { Authorization: 'Bearer ' + jwt(sub) } }));
verifie((await appelTaux(ATTENTE)).status === 403, 'taux : un compte en attente est refusé (même avec un cache vide)');
const rt = await appelTaux(ACTIF); const jt = await rt.json();
verifie(rt.status === 200 && jt.taux === 3.5, 'taux : un compte actif obtient le taux');
verifie((await appelTaux(ATTENTE)).status === 403, 'taux : refusé AVANT le cache (le cache est maintenant plein)');

// ── 2. admin-delete-user ──
function faireSupabase(etat) {
  const table = (nom) => {
    let filtres = [], op = 'select';
    const q = {
      select() { return q; }, eq(c, v) { filtres.push([c, v]); return q; },
      delete() { op = 'delete'; return q; },
      single() { return q.maybeSingle(); },
      maybeSingle() { const l = etat[nom].filter(r => filtres.every(([c, v]) => r[c] === v)); return Promise.resolve({ data: l[0] || null, error: null }); },
      then(res) { if (op === 'delete') { const avant = etat[nom].length; etat[nom] = etat[nom].filter(r => !filtres.every(([c, v]) => r[c] === v)); etat.journal.push(`delete ${nom} ${avant - etat[nom].length}`); } return Promise.resolve({ data: null, error: null }).then(res); },
    };
    return q;
  };
  return {
    from: table,
    auth: {
      getUser: async (j) => { const u = etat.users.find(x => x.jeton === j); return { data: { user: u || null }, error: u ? null : { message: 'invalid' } }; },
      admin: {
        updateUserById: async (id, opt) => { etat.journal.push(`ban ${id} ${opt.ban_duration}`); return { error: null }; },
        deleteUser: async (id) => { etat.journal.push(`deleteUser ${id}`); etat.profiles = etat.profiles.filter(p => p.user_id !== id); return { error: null }; },
      },
    },
    storage: { from: (espace) => ({
      list: async (dossier) => {
        const enfants = new Map();
        for (const f of etat.fichiers.filter(f => f.espace === espace && f.chemin.startsWith(dossier + '/'))) {
          const reste = f.chemin.slice(dossier.length + 1); const nom = reste.split('/')[0];
          enfants.set(nom, reste.includes('/') ? { name: nom, id: null, metadata: null } : { name: nom, id: 'f', metadata: {} });
        }
        return { data: [...enfants.values()], error: null };
      },
      remove: async (chemins) => { etat.fichiers = etat.fichiers.filter(f => !(f.espace === espace && chemins.includes(f.chemin))); etat.journal.push(`remove ${espace} ${chemins.length}`); return { error: null }; },
    }) },
  };
}
const ADMIN = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', CIBLE = 'cccccccc-cccc-cccc-cccc-cccccccccccc', AUTRE = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
const etatInitial = () => ({
  journal: [],
  users: [{ id: ADMIN, jeton: 'j-admin', app_metadata: { role: 'admin' } }, { id: AUTRE, jeton: 'j-user', app_metadata: {} }],
  profiles: [
    { id: 'p0000000-0000-0000-0000-000000000000'.replace('p', 'a'), user_id: ADMIN, email: 'admin@exemple.fr', role: 'admin', status: 'active' },
    { id: 'b1111111-1111-1111-1111-111111111111', user_id: CIBLE, email: 'Suspect@Exemple.fr', role: 'user', status: 'pending' },
    { id: 'b2222222-2222-2222-2222-222222222222', user_id: AUTRE, email: 'autre@exemple.fr', role: 'user', status: 'active' },
    { id: 'b3333333-3333-3333-3333-333333333333', user_id: 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', email: 'admin2@exemple.fr', role: 'admin', status: 'active' },
  ],
  fichiers: [
    { espace: 'biens-photos', chemin: `${CIBLE}/bien1/a.jpg` }, { espace: 'biens-photos', chemin: `${CIBLE}/bien1/b.jpg` },
    { espace: 'sci-documents', chemin: `${CIBLE}/sci1/statuts.pdf` }, { espace: 'biens-photos', chemin: `${AUTRE}/bien9/c.jpg` },
  ],
});
let etat = etatInitial();
globalThis.__supabase = () => faireSupabase(etat);
const suppr = await charger('admin-delete-user/index.ts', [["import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'", 'const createClient = (...a) => globalThis.__supabase(...a);']]);
const appelSuppr = (jeton, corps) => suppr(new Request('http://x/', { method: 'POST', headers: { Authorization: 'Bearer ' + jeton }, body: JSON.stringify(corps) }));
let r = await appelSuppr('j-user', { profileId: 'b1111111-1111-1111-1111-111111111111', confirmation: 'suspect@exemple.fr' });
verifie(r.status === 403 && etat.journal.length === 0, 'suppression : un non-admin est refusé, rien ne bouge');
r = await appelSuppr('j-admin', { profileId: 'b1111111-1111-1111-1111-111111111111', confirmation: 'mauvaise@exemple.fr' });
verifie(r.status === 400 && etat.journal.length === 0, 'suppression : une confirmation fausse ne supprime rien');
r = await appelSuppr('j-admin', { profileId: etat.profiles[0].id, confirmation: 'admin@exemple.fr' });
verifie(r.status === 403, 'suppression : on ne se supprime pas soi-même');
r = await appelSuppr('j-admin', { profileId: 'b3333333-3333-3333-3333-333333333333', confirmation: 'admin2@exemple.fr' });
verifie(r.status === 403 && etat.journal.length === 0, 'suppression : un AUTRE administrateur ne se supprime pas');
r = await appelSuppr('j-admin', { profileId: 'pas-un-uuid', confirmation: 'x' });
verifie(r.status === 400, 'suppression : identifiant illisible refusé');
r = await appelSuppr('j-admin', { profileId: 'b1111111-1111-1111-1111-111111111111', confirmation: '  suspect@exemple.FR ' });
const jr = await r.json();
verifie(r.status === 200 && jr.fichiers === 3, 'suppression : réussie, 3 fichiers effacés (casse et espaces ignorés) ' + JSON.stringify(jr));
verifie(etat.journal[0].startsWith(`ban ${CIBLE}`), 'suppression : le compte est bloqué AVANT tout effacement');
const iFichiers = etat.journal.findIndex(l => l.startsWith('remove')), iCompte = etat.journal.indexOf(`deleteUser ${CIBLE}`);
verifie(iFichiers > 0 && iCompte > iFichiers, 'suppression : fichiers avant le compte');
verifie(etat.fichiers.length === 1 && etat.fichiers[0].chemin.startsWith(AUTRE), 'suppression : les fichiers d\'un AUTRE compte restent');
verifie(!etat.profiles.some(p => p.user_id === CIBLE) && etat.profiles.length === 3, 'suppression : le profil est parti, les autres restent');

// ── 3. admin-invite-user : un compte bloqué ne se réactive pas par une invitation ──
etat = etatInitial(); etat.profiles[2].status = 'disabled';
const fauxInvite = () => ({ ...faireSupabase(etat), auth: { getUser: async () => ({ data: { user: { id: ADMIN, app_metadata: { role: 'admin' } } }, error: null }),
  admin: { listUsers: async () => ({ data: { users: [{ id: AUTRE, email: 'autre@exemple.fr' }] } }), inviteUserByEmail: async () => { throw new Error('ne doit pas inviter'); } },
  resetPasswordForEmail: async () => { etat.journal.push('reset'); return { error: null }; } } });
globalThis.__supabase = fauxInvite;
const invite = await charger('admin-invite-user/index.ts', [["import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'", 'const createClient = (...a) => globalThis.__supabase(...a);'], ['(req: Request)', '(req)'], ['let userId: string', 'let userId']]);
r = await invite(new Request('http://x/', { method: 'POST', headers: { Authorization: 'Bearer j-admin' }, body: JSON.stringify({ email: 'autre@exemple.fr', firstName: 'A', lastName: 'B' }) }));
const ji = await r.json();
verifie(r.status === 400 && /bloqué/.test(ji.error) && !etat.journal.includes('reset'), 'invitation : un compte bloqué n\'est ni réactivé ni relancé ' + JSON.stringify(ji));
// ── 4. photo-annonce (v=115) : une photo, d'un portail connu, pour un compte actif ──
{
  const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);
  const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 9, 9, 9, 9, 0x57, 0x45, 0x42, 0x50, 1]);
  const vers = (l) => new Response(null, { status: 302, headers: { location: l } });
  const demandes = [], journal = [];
  let web = {};
  globalThis.fetch = async (url, opt = {}) => {
    url = String(url);
    if (url.includes('/rest/v1/profiles')) {
      const sub = (url.match(/user_id=eq\.([0-9a-f-]+)/) || [])[1];
      return { ok: true, json: async () => (STATUTS[sub] ? [{ status: STATUTS[sub] }] : []) };
    }
    demandes.push({ url, opt });
    const rep = web[url];
    if (typeof rep === 'function') return rep(opt);
    return rep || new Response('absente', { status: 404 });
  };
  const photo = await charger('photo-annonce/index.ts', []);
  const consoleLog = console.log;
  const demander = async (adresse, sub = ACTIF, corps = JSON.stringify({ adresse })) => {
    demandes.length = 0;
    console.log = (...a) => journal.push(a.join(' '));
    try {
      const r = await photo(new Request('http://x/', { method: 'POST', headers: sub ? { Authorization: 'Bearer ' + jwt(sub) } : {}, body: corps }));
      const octets = new Uint8Array(await r.arrayBuffer());
      return { statut: r.status, type: r.headers.get('content-type'), image: r.headers.get('x-type-image'), expose: r.headers.get('access-control-expose-headers'), octets, code: r.status === 200 ? null : JSON.parse(new TextDecoder().decode(octets)).error, vus: demandes.map(d => d.url) };
    } finally { console.log = consoleLog; }
  };
  const P = 'https://img.leboncoin.fr/api/v1/a/b.jpg?rule=ad-large';
  web = { [P]: () => new Response(JPEG, { headers: { 'content-type': 'text/html' } }) };
  let r = await demander(P);
  verifie(r.statut === 200 && r.type === 'application/octet-stream' && Buffer.from(JPEG).equals(Buffer.from(r.octets)), 'photo : un compte actif reçoit la photo intacte, octet pour octet');
  verifie(r.image === 'image/jpeg' && r.expose === 'x-type-image', 'photo : son vrai type voyage à part, lisible par le navigateur');
  verifie(demandes[0].opt.redirect === 'manual' && !Object.keys(demandes[0].opt.headers).some(h => /referer|cookie|authorization|apikey/i.test(h)) && /Stonefolio/.test(demandes[0].opt.headers['User-Agent']), 'photo : le relais dit son nom, sans rien transmettre de l\'utilisateur');
  for (const [sub, qui] of [[ATTENTE, 'en attente'], ['33333333-3333-3333-3333-333333333333', 'sans profil'], [null, 'sans jeton']]) {
    r = await demander(P, sub);
    verifie(r.statut === 403 && r.vus.length === 0, `photo : un compte ${qui} est refusé, rien n'est demandé au portail`);
  }
  for (const mauvaise of ['http://img.leboncoin.fr/a.jpg', 'https://exemple.fr/a.jpg', 'https://faux-pap.fr/a.jpg', 'https://pap.fr.exemple.fr/a.jpg', 'https://169.254.169.254/latest', 'https://localhost/a',
    'https://img.leboncoin.fr:8443/a.jpg', 'https://moi:mdp@img.leboncoin.fr/a.jpg', 'https://img.leboncoin.fr@exemple.fr/a.jpg', 'https://storage.gra.cloud.ovh.net/v1/a.jpg', 'file:///etc/passwd', 'a.jpg', '', null, 12, 'https://img.leboncoin.fr/' + 'a'.repeat(1000)]) {
    r = await demander(mauvaise);
    verifie(r.statut === 400 && r.vus.length === 0, 'photo : adresse refusée sans être demandée : ' + String(mauvaise).slice(0, 60));
  }
  r = await demander('', ACTIF, 'pas du JSON');
  verifie(r.statut === 400, 'photo : un corps illisible est refusé');
  const B = 'https://file.bienici.com/photo/1.jpg', O = 'https://storage.gra.cloud.ovh.net/v1/1.jpg';
  web = { [B]: () => vers(O), [O]: () => new Response(WEBP) };
  r = await demander(B);
  verifie(r.statut === 200 && r.image === 'image/webp' && r.octets.length === WEBP.length && r.vus.join() === [B, O].join(), 'photo : la redirection de Bien\'ici vers son stockage est suivie');
  for (const ailleurs of ['https://exemple.fr/1.jpg', 'http://file.bienici.com/2.jpg', 'https://10.0.0.1/', '']) {
    web = { [B]: () => vers(ailleurs) };
    r = await demander(B);
    verifie(r.statut >= 400 && r.vus.every(u => u === B), 'photo : une redirection vers ailleurs n\'est pas suivie : ' + ailleurs);
  }
  web = { [B]: () => vers('/photo/1.jpg') };
  r = await demander(B);
  verifie(r.code === 'redirections' && r.vus.length === 4, 'photo : une boucle de redirections s\'arrête');
  web = { [P]: () => new Response('<html>Vérifiez que vous êtes humain</html>') };
  r = await demander(P);
  verifie(r.statut === 415 && r.code === 'format', 'photo : une page n\'est pas une image, quoi qu\'en dise le portail');
  web = { [P]: () => new Response('non', { status: 403 }) };
  r = await demander(P);
  verifie(r.statut === 502 && r.code === 'portail' && r.vus.length === 1, 'photo : un refus du portail est un refus, sans insister');
  web = { [P]: () => { throw new TypeError('réseau'); } };
  r = await demander(P);
  verifie(r.statut === 502 && r.code === 'portail', 'photo : une panne se dit');
  web = { [P]: () => new Response(JPEG, { headers: { 'content-length': String(11 * 1024 * 1024) } }) };
  r = await demander(P);
  verifie(r.statut === 413, 'photo : trop lourde d\'après sa taille annoncée');
  let servis = 0;
  web = { [P]: () => new Response(new ReadableStream({ pull(c) { servis++; const m = new Uint8Array(1024 * 1024); m.set(JPEG); c.enqueue(m); if (servis >= 40) c.close(); } })) };
  r = await demander(P);
  verifie(r.statut === 413 && servis < 15, `photo : trop lourde sans le dire, la lecture s'arrête (${servis} Mo servis)`);
  const minuterie = globalThis.setTimeout;
  globalThis.setTimeout = (f, ms, ...a) => minuterie(f, ms === 8000 ? 20 : ms, ...a);
  web = { [P]: (opt) => new Promise((_, ko) => opt.signal.addEventListener('abort', () => ko(new DOMException('x', 'AbortError')))) };
  r = await demander(P);
  globalThis.setTimeout = minuterie;
  verifie(r.statut === 504 && r.code === 'delai', 'photo : un portail muet ne retient personne');
  verifie(journal.length > 5 && !journal.some(l => /https?:|leboncoin|bienici|exemple/.test(l)), 'photo : les journaux disent la raison, jamais l\'adresse');
  verifie((await photo(new Request('http://x/', { method: 'OPTIONS' }))).status === 200 && (await photo(new Request('http://x/'))).status === 405, 'photo : méthodes');
}
// ── 5. indice-loyer (v=125) : l'indice des loyers, définitif et plausible, ou rien ──
{
  // La vraie réponse de l'Insee, relevée le 25/12/2026 (Licence Ouverte, source : Insee).
  const VRAIE = fs.readFileSync(R + '/test/irl-insee.xml', 'utf8');
  const demandes = [], journal = [], consoleLog = console.log, horloge = Date.now;
  let insee = () => new Response(VRAIE);
  globalThis.fetch = async (url, opt = {}) => {
    url = String(url);
    if (url.includes('/rest/v1/profiles')) {
      const sub = (url.match(/user_id=eq\.([0-9a-f-]+)/) || [])[1];
      return { ok: true, json: async () => (STATUTS[sub] ? [{ status: STATUTS[sub] }] : []) };
    }
    demandes.push({ url, opt });
    return insee(opt);
  };
  // Une fonction neuve à chaque cas : son cache est vide.
  const neuve = () => charger('indice-loyer/index.ts', []);
  const appeler = async (fonction, sub = ACTIF) => {
    demandes.length = 0;
    console.log = (...a) => journal.push(a.join(' '));
    try {
      const r = await fonction(new Request('http://x/', { method: 'POST', headers: sub ? { Authorization: 'Bearer ' + jwt(sub) } : {} }));
      return { statut: r.status, ...(await r.json()), demandes: demandes.length };
    } finally { console.log = consoleLog; }
  };
  const avec = async (xml) => { insee = () => new Response(xml); const r = await appeler(await neuve()); insee = () => new Response(VRAIE); return r; };
  const de = (r, zone, t) => (r.series?.[zone] || []).find(p => p.trimestre === t);

  let f = await neuve();
  verifie((await appeler(f, ATTENTE)).statut === 403 && demandes.length === 0, 'indice : un compte en attente est refusé, rien n\'est demandé');
  verifie((await appeler(f, null)).statut === 403, 'indice : sans jeton, refusé');
  let r = await appeler(f);
  verifie(r.statut === 200 && JSON.stringify(de(r, 'metropole', '2026-T2')) === '{"trimestre":"2026-T2","valeur":148.37,"paru":"2026-07-12"}', 'indice : la valeur officielle ' + JSON.stringify(de(r, 'metropole', '2026-T2')));
  verifie(de(r, 'metropole', '2025-T2').valeur === 146.68 && de(r, 'corse', '2026-T3').valeur === 143.8 && de(r, 'outremer', '2026-T2').valeur === 146.94, 'indice : chaque zone a le sien, zéros tombés compris');
  verifie(r.series.metropole.length === 20 && r.series.metropole[0].trimestre === '2021-T4' && r.series.metropole[19].trimestre === '2026-T3' && r.maj === '2026-10-15', 'indice : vingt trimestres, dans l\'ordre, et leur mise à jour');
  verifie(de(r, 'corse', '2022-T2').paru === null, 'indice : une parution absente se dit absente');
  verifie(demandes[0].url === 'https://bdm.insee.fr/series/sdmx/data/SERIES_BDM/001515333+010760507+010760509?lastNObservations=20'
    && !JSON.stringify(demandes[0].opt.headers).match(/authorization|apikey|1111/i), 'indice : rien sur l\'utilisateur ne part à l\'Insee');
  r = await appeler(f);
  verifie(r.statut === 200 && r.demandes === 0, 'indice : gardé en mémoire, l\'Insee n\'est pas redemandé');
  verifie((await appeler(f, ATTENTE)).statut === 403, 'indice : refusé AVANT la mémoire');

  // L'Insee se tait : une valeur définitive d'hier reste juste, et on ne le harcèle pas.
  insee = () => { throw new TypeError('réseau'); };
  Date.now = () => horloge() + 7 * 3600 * 1000;
  r = await appeler(f);
  verifie(r.statut === 200 && de(r, 'metropole', '2026-T2').valeur === 148.37 && r.demandes === 1, 'indice : l\'Insee muet, les valeurs connues restent servies');
  verifie((await appeler(f)).demandes === 0, 'indice : après un silence, on attend avant de redemander');
  Date.now = horloge;
  r = await appeler(await neuve());
  verifie(r.statut === 502 && !r.series, 'indice : sans mémoire, un silence se dit');
  insee = () => new Response(VRAIE, { status: 503 });
  verifie((await appeler(await neuve())).statut === 502, 'indice : une erreur de l\'Insee aussi');
  const minuterie = globalThis.setTimeout;
  globalThis.setTimeout = (g, ms, ...a) => minuterie(g, ms === 8000 ? 20 : ms, ...a);
  insee = (opt) => new Promise((_, non) => opt.signal.addEventListener('abort', () => non(new DOMException('x', 'AbortError'))));
  verifie((await appeler(await neuve())).statut === 502, 'indice : un service qui ne répond pas ne retient personne');
  globalThis.setTimeout = minuterie;

  // Une valeur provisoire n'entre pas ; une valeur folle écarte sa série, et elle seule.
  const T2 = 'TIME_PERIOD="2026-Q2" OBS_VALUE="148.37" OBS_STATUS="A" OBS_QUAL="DEF"';
  verifie(VRAIE.split(T2).length === 2, 'témoin : la valeur à abîmer');
  r = await avec(VRAIE.replace(T2, T2.replace('DEF', 'P')));
  verifie(!de(r, 'metropole', '2026-T2') && de(r, 'metropole', '2026-T3').valeur === 148.06, 'indice : une valeur provisoire est écartée, pas ses voisines');
  for (const [faux, quoi] of [['184.37', 'deux chiffres inversés'], ['139.37', 'une chute de six pour cent']]) {
    r = await avec(VRAIE.replace(T2, T2.replace('148.37', faux)));
    verifie(!r.series.metropole && r.series.corse.length === 20, 'indice : ' + quoi + ', la série part en entier et les autres restent');
  }
  for (const faux of ['1483.7', '14.837', 'NaN', '', '-148.37']) {
    r = await avec(VRAIE.replace(T2, T2.replace('148.37', faux)));
    verifie(!de(r, 'metropole', '2026-T2'), 'indice : valeur refusée : « ' + faux + ' »');
  }
  r = await avec(VRAIE.replace('TIME_PERIOD="2026-Q1" OBS_VALUE="146.6"', 'TIME_PERIOD="2026-Q2" OBS_VALUE="146.6"'));
  verifie(!r.series.metropole, 'indice : deux valeurs pour un trimestre, aucune n\'est choisie');
  r = await avec(VRAIE.replace('IDBANK="001515333"', 'IDBANK="001515334"'));
  verifie(Object.keys(r.series).sort().join() === 'corse,outremer', 'indice : une autre série ne prend pas la place');
  const [une, ...suite] = VRAIE.split('</Series>');
  r = await avec([une.replaceAll('"DEF"', '"P"'), ...suite].join('</Series>'));
  verifie(r.statut === 200 && Object.keys(r.series).sort().join() === 'corse,outremer', 'indice : une série sans valeur définitive se tait, les autres restent');
  r = await avec(VRAIE.replace('DATE_JO="2026-10-16"', 'DATE_JO="bientôt"'));
  verifie(de(r, 'metropole', '2026-T3').paru === null, 'indice : une date de parution illisible ne se cite pas');
  for (const illisible of ['', '<html>maintenance</html>', '{"series":1}']) verifie((await avec(illisible)).statut === 502, 'indice : réponse illisible : ' + illisible.slice(0, 20));
  f = await neuve();
  verifie((await f(new Request('http://x/', { method: 'OPTIONS' }))).status === 200 && (await f(new Request('http://x/', { method: 'DELETE' }))).status === 405, 'indice : méthodes');
  verifie(journal.length > 5 && !journal.some(l => /1111|2222|Bearer|https?:/.test(l)), 'indice : les journaux ne disent rien de l\'utilisateur');
}
console.log(`${ok} vérifications passées, ${ko} en échec`);
process.exit(ko ? 1 : 0);
