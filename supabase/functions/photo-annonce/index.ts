// photo-annonce (v=115, THO-172) : rapporte UNE photo d'une annonce a la fiche
// que l'utilisateur est en train de remplir.
//
// Pourquoi un relais : le portail affiche ses photos mais interdit a une autre
// page de les lire (0 sur 15 sur une vraie annonce, 23/12/2026). Accord de
// Thomas du 23/12/2026. Ce n'est PAS un aspirateur : une photo par appel, sur
// le geste d'un compte actif, jamais une page d'annonce, rien de garde ici.
//
// CE QU'ELLE REFUSE, et pourquoi elle ne peut pas servir a autre chose :
//   - un compte non actif (compteActif, comme news-proxy) ;
//   - tout ce qui n'est pas https sur un hebergeur de la liste FERMEE. Le
//     domaine se compare par egalite ou suffixe « .domaine » ;
//   - une redirection vers ailleurs : chaque saut est revérifié avant d'etre
//     suivi (redirect: 'manual') ;
//   - plus de 10 Mo, plus de 8 secondes, ou un fichier dont les premiers octets
//     ne sont pas ceux d'une image acceptee par le stockage (biens-photos).
// Elle se presente sous son nom et n'imite ni navigateur ni page d'origine : un
// portail qui refuse est un refus, pas un obstacle a contourner.
// Les journaux disent la raison d'un refus, JAMAIS l'adresse demandee.
// @ts-nocheck

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Expose-Headers': 'x-type-image',
};

// Les portails que Stonefolio reconnait (SF_SOURCES_DOMAINES, app.js) : une
// photo servie par le portail lui-meme.
const HEBERGEURS = ['seloger.com', 'leboncoin.fr', 'pap.fr', 'logic-immo.com', 'bienici.com', 'jinka.fr'];
// Un stockage loue, partage avec d'autres clients : accepte seulement quand un
// hebergeur ci-dessus y renvoie, jamais demande directement (Bien'ici).
const RELAIS = ['storage.gra.cloud.ovh.net'];

const TAILLE_MAX = 10 * 1024 * 1024;   // limite du bucket biens-photos
const DELAI_MS = 8000;
const SAUTS_MAX = 3;

class Refus extends Error {
  constructor(code, statut) { super(code); this.code = code; this.statut = statut; }
}

function adressePermise(texte, base, redirigee) {
  let u;
  try { u = new URL(texte, base); } catch { throw new Refus('adresse', 400); }
  if (u.protocol !== 'https:' || u.port || u.username || u.password) throw new Refus('adresse', 400);
  const hote = u.hostname;
  const ok = HEBERGEURS.some((d) => hote === d || hote.endsWith('.' + d)) || (redirigee && RELAIS.includes(hote));
  if (!ok) throw new Refus('hebergeur', 400);
  return u;
}

// Le type se lit dans le fichier, pas dans ce que le serveur en dit.
function typeImage(o) {
  const debut = (...octets) => octets.every((x, i) => o[i] === x);
  if (debut(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (debut(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (debut(0x47, 0x49, 0x46, 0x38)) return 'image/gif';
  if (debut(0x52, 0x49, 0x46, 0x46) && o[8] === 0x57 && o[9] === 0x45 && o[10] === 0x42 && o[11] === 0x50) return 'image/webp';
  return null;
}

// Lit au plus TAILLE_MAX octets : la taille annoncee peut mentir.
async function lireBorne(rep) {
  if (Number(rep.headers.get('content-length')) > TAILLE_MAX) { await rep.body?.cancel(); throw new Refus('taille', 413); }
  const morceaux = [];
  let total = 0;
  const lecteur = rep.body.getReader();
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    total += value.length;
    if (total > TAILLE_MAX) { await lecteur.cancel(); throw new Refus('taille', 413); }
    morceaux.push(value);
  }
  const tout = new Uint8Array(total);
  let i = 0;
  for (const m of morceaux) { tout.set(m, i); i += m.length; }
  return tout;
}

async function chercher(adresse) {
  let u = adressePermise(adresse, undefined, false);
  const ctrl = new AbortController();
  const minuteur = setTimeout(() => ctrl.abort(), DELAI_MS);   // pour TOUT le trajet, lecture comprise
  try {
    for (let saut = 0; ; saut++) {
      const rep = await fetch(u.href, {
        redirect: 'manual', signal: ctrl.signal,
        headers: { 'Accept': 'image/jpeg,image/png,image/webp', 'User-Agent': 'Stonefolio/1.0 (Edge Function)' },
      });
      if (rep.status >= 300 && rep.status < 400) {
        await rep.body?.cancel();
        if (saut >= SAUTS_MAX) throw new Refus('redirections', 502);
        u = adressePermise(rep.headers.get('location') || '', u, true);
        continue;
      }
      if (!rep.ok || !rep.body) { await rep.body?.cancel(); throw new Refus('portail', 502); }
      return await lireBorne(rep);
    }
  } catch (e) {
    if (e instanceof Refus) throw e;
    throw new Refus(ctrl.signal.aborted ? 'delai' : 'portail', ctrl.signal.aborted ? 504 : 502);
  } finally { clearTimeout(minuteur); }
}

// Un compte actif seulement : meme lecture que news-proxy et taux-credit.
async function compteActif(req) {
  const jeton = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const url = Deno.env.get('SUPABASE_URL'), cle = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!jeton || !url || !cle) return false;
  try {
    const charge = jeton.split('.')[1] || '';
    const sub = JSON.parse(atob(charge.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(charge.length / 4) * 4, '=')))?.sub;
    if (!/^[0-9a-f-]{36}$/i.test(String(sub || ''))) return false;
    const r = await fetch(`${url}/rest/v1/profiles?select=status&user_id=eq.${sub}`, {
      headers: { apikey: cle, Authorization: `Bearer ${cle}` },
    });
    if (!r.ok) return false;
    const lignes = await r.json();
    return Array.isArray(lignes) && lignes.length === 1 && lignes[0]?.status === 'active';
  } catch {
    return false;
  }
}

const refuser = (code, statut) => new Response(JSON.stringify({ error: code }), {
  status: statut, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return refuser('methode', 405);
  if (!(await compteActif(req))) return refuser('compte', 403);
  try {
    let corps;
    try { corps = await req.json(); } catch { throw new Refus('adresse', 400); }
    const adresse = corps?.adresse;
    if (typeof adresse !== 'string' || adresse.length > 1000) throw new Refus('adresse', 400);
    const octets = await chercher(adresse);
    const type = typeImage(octets);
    if (!type) throw new Refus('format', 415);
    // « octet-stream » a dessein : supabase-js rend alors le fichier intact. Un
    // type image/* serait lu comme du texte, et la photo perdue. Le vrai type,
    // lu dans le fichier, voyage a part (X-Type-Image).
    return new Response(octets, { status: 200, headers: {
      ...corsHeaders, 'Content-Type': 'application/octet-stream', 'X-Type-Image': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    } });
  } catch (e) {
    const refus = e instanceof Refus ? e : new Refus('interne', 500);
    console.log(`photo refusee : ${refus.code}`);
    return refuser(refus.code, refus.statut);
  }
});
