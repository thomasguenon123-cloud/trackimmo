// indice-loyer (v=125) : l'indice de référence des loyers (IRL), lu sur la banque de
// données de l'Insee. Aucune clé : données publiques (Licence Ouverte 2.0, à citer
// « Source : Insee » avec leur date de mise à jour). Réservée aux comptes actifs
// (verify_jwt, puis compteActif), comme taux-credit.
//
// Une hausse de loyer se calcule dessus. Seules les valeurs DÉFINITIVES sortent d'ici, au
// bon format, dans des bornes plausibles, sans saut d'un trimestre à l'autre. Une série
// douteuse est écartée EN ENTIER, sans priver des autres : dans le doute, pas d'indice.
//
//   { series: { metropole: [{ trimestre: '2026-T2', valeur: 148.37, paru: '2026-07-12' }, …],
//               corse: […], outremer: […] }, maj: '2026-10-15' }
//   `paru` : sa publication au Journal officiel, null quand l'Insee ne la donne pas.
//   `maj`  : la dernière mise à jour des séries.
// @ts-nocheck

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

// Les trois indices de la loi : la Corse et les cinq départements d'outre-mer ont le leur.
const SERIES = { '001515333': 'metropole', '010760507': 'corse', '010760509': 'outremer' };
// Cinq ans : l'indice d'un bail a dix-huit mois au plus à la signature, et une révision se
// demande dans l'année.
const ADRESSE = `https://bdm.insee.fr/series/sdmx/data/SERIES_BDM/${Object.keys(SERIES).join('+')}?lastNObservations=20`;
const MIN = 90, MAX = 400;
// D'un trimestre à l'autre, l'indice bouge de 1 % environ. Au-delà de 5 %, c'est une erreur.
const SAUT_MAX = 0.05;
const JOUR = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const DUREE_CACHE_MS = 6 * 60 * 60 * 1000;
let cache = null; // { donnees, a }

const attributs = (balise) => Object.fromEntries([...balise.matchAll(/([A-Z_]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));

function lireSeries(xml) {
  const series = {};
  let maj = null;
  for (const [, tete, corps] of xml.matchAll(/<Series\b([^>]*)>([\s\S]*?)<\/Series>/g)) {
    const serie = attributs(tete), zone = SERIES[serie.IDBANK];
    if (!zone) continue;
    const points = [];
    for (const [, balise] of corps.matchAll(/<Obs\b([^>]*)\/>/g)) {
      const o = attributs(balise), valeur = Number(o.OBS_VALUE), t = /^(\d{4})-Q([1-4])$/.exec(o.TIME_PERIOD || '');
      // DEF : définitive. Une valeur provisoire ne fixe pas un loyer.
      if (o.OBS_QUAL !== 'DEF' || !t || !(valeur >= MIN && valeur <= MAX)) continue;
      points.push({ trimestre: `${t[1]}-T${t[2]}`, valeur: Math.round(valeur * 100) / 100, paru: JOUR.test(o.DATE_JO || '') ? o.DATE_JO : null });
    }
    points.sort((a, b) => a.trimestre < b.trimestre ? -1 : 1);
    const double = new Set(points.map(p => p.trimestre)).size !== points.length;
    const saut = points.some((p, i) => i > 0 && Math.abs(p.valeur / points[i - 1].valeur - 1) > SAUT_MAX);
    if (!points.length || double || saut) { console.log(`serie ${zone} : ${double ? 'trimestre en double' : saut ? 'saut invraisemblable' : 'aucune valeur retenue'}`); continue; }
    series[zone] = points;
    if (JOUR.test(serie.LAST_UPDATE || '') && serie.LAST_UPDATE > (maj || '')) maj = serie.LAST_UPDATE;
  }
  return Object.keys(series).length ? { series, maj } : null;
}

async function lireInsee() {
  const ctrl = new AbortController();
  const minuteur = setTimeout(() => ctrl.abort(), 8000);
  try {
    const rep = await fetch(ADRESSE, { signal: ctrl.signal, headers: { 'Accept': 'application/xml', 'User-Agent': 'Stonefolio/1.0 (Edge Function)' } });
    if (!rep.ok) { console.log(`insee : HTTP ${rep.status}`); return null; }
    const donnees = lireSeries(await rep.text());
    console.log(donnees ? `indices lus, ${Object.entries(donnees.series).map(([z, p]) => `${z} ${p[p.length - 1].trimestre}`).join(', ')}` : 'insee : aucune serie lisible');
    return donnees;
  } catch (e) {
    console.log(`insee : ${e && e.name === 'AbortError' ? 'delai depasse' : 'erreur reseau'}`);
    return null;
  } finally {
    clearTimeout(minuteur);
  }
}

function reponse(corps, statut = 200, extra = {}) {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', ...extra },
  });
}


// v=102 : réservé aux comptes ACTIFS. verify_jwt prouve seulement que
// l'appelant est connecté — une inscription pas encore validée, ou un compte
// bloqué dont le jeton court encore (jusqu'à une heure), l'est aussi. Le
// statut se lit en base à chaque appel. La signature du jeton est déjà
// vérifiée par la passerelle (verify_jwt) : on n'en lit que l'identifiant.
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'GET' && req.method !== 'POST') return reponse({ error: 'Methode non autorisee' }, 405);
  if (!(await compteActif(req))) return reponse({ error: 'Compte non actif' }, 403);

  if (!cache || Date.now() - cache.a >= DUREE_CACHE_MS) {
    const donnees = await lireInsee();
    if (donnees) cache = { donnees, a: Date.now() };
    else if (cache) cache.a = Date.now() - DUREE_CACHE_MS + 10 * 60 * 1000; // on redemande dans dix minutes
  }
  // Une valeur définitive ne change plus : si l'Insee se tait, celles d'hier restent justes.
  return cache ? reponse(cache.donnees, 200, { 'Cache-Control': 'private, max-age=21600' }) : reponse({ error: 'Source indisponible' }, 502);
});
