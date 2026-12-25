/* FAUX SUPABASE DU BANC D'ESSAI — remplace vendor/supabase-js le temps du banc.
   Il lit ses données dans window.__BANC (posé avant tout script par le banc) et
   consigne chaque écriture dans window.__BANC_ECRITURES. Aucun réseau : les
   fonctions serveur et le stockage répondent « indisponible », comme un service
   muet, et l'application doit le supporter sans erreur. Ce fichier n'est jamais
   publié (scripts/construire.mjs ne copie que ce que le site charge). */
(function () {
  const B = window.__BANC || { tables: {} };
  window.__BANC_ECRITURES = [];
  const user = {
    id: 'u1', email: 'banc@exemple.fr',
    app_metadata: B.profil && B.profil.role === 'admin' ? { role: 'admin' } : {}, user_metadata: {},
  };
  const session = { user, access_token: 'banc', expires_at: Math.floor(Date.now() / 1000) + 3600 };
  const copie = v => JSON.parse(JSON.stringify(v ?? null));
  // Une seule ligne de préférences, celle que rend get_my_preferences : la modifier se relit.
  if (B.prefs) B.tables.user_preferences = [B.prefs];
  const egal = (r, [c, v, op]) => op === 'in' ? v.includes(r[c]) : r[c] === v;
  function executer(e) {
    if (e.op !== 'select') {
      window.__BANC_ECRITURES.push({ table: e.table, op: e.op, valeur: copie(e.valeur), filtres: e.filtres });
      if (B.refus && B.refus[e.table]) return { data: null, error: { message: 'refus du banc' } };
      // Comme la vraie base : `.select()` après une modification rend les lignes TOUCHÉES, aucune si rien ne passe.
      const touchees = e.op === 'update' ? (B.tables[e.table] || []).filter(r => e.filtres.every(f => egal(r, f))) : [];
      touchees.forEach(r => Object.assign(r, copie(e.valeur)));
      return { data: e.op === 'insert' ? copie([].concat(e.valeur)) : e.op === 'update' && e.rendre ? copie(touchees) : null, error: null };
    }
    let rows = (B.tables[e.table] || []).filter(r => e.filtres.every(f => !(f[0] in r) || egal(r, f)));
    if (e.range) rows = rows.slice(e.range[0], e.range[1] + 1);
    rows = copie(rows);
    if (e.single) return rows[0] ? { data: rows[0], error: null } : { data: null, error: { message: 'aucune ligne' } };
    if (e.maybe) return { data: rows[0] || null, error: null };
    return { data: rows, error: null, count: rows.length };
  }
  function requete(table) {
    const e = { table, op: 'select', filtres: [], valeur: null, single: false, maybe: false, range: null };
    const q = {
      select() { e.rendre = e.op !== 'select'; return q; }, in(c, v) { e.filtres.push([c, v, 'in']); return q; }, insert(v) { e.op = 'insert'; e.valeur = v; return q; },
      update(v) { e.op = 'update'; e.valeur = v; return q; }, upsert(v) { e.op = 'upsert'; e.valeur = v; return q; },
      delete() { e.op = 'delete'; return q; }, eq(c, v) { e.filtres.push([c, v]); return q; },
      range(a, b) { e.range = [a, b]; return q; }, single() { e.single = true; return q; },
      maybeSingle() { e.maybe = true; return q; },
      then(res, rej) { return new Promise(r => setTimeout(r, B.latence || 0)).then(() => executer(e)).then(res, rej); },
    };
    for (const m of ['neq', 'gte', 'lte', 'gt', 'lt', 'is', 'not', 'or', 'ilike', 'like', 'filter', 'match',
      'contains', 'order', 'limit', 'abortSignal', 'returns', 'csv']) q[m] = () => q;
    return q;
  }
  const indisponible = async () => ({ data: null, error: { message: 'service indisponible (banc)' } });
  const client = {
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      getUser: async () => ({ data: { user }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({ error: null }),
      refreshSession: async () => ({ data: { session }, error: null }),
      updateUser: indisponible, resetPasswordForEmail: indisponible,
    },
    from: requete,
    rpc: async nom => ({
      data: nom === 'get_my_profile' ? copie(B.profil) : nom === 'get_my_preferences' ? copie(B.prefs) : null,
      error: null,
    }),
    storage: { from: () => ({
      createSignedUrl: indisponible,
      createSignedUrls: async () => ({ data: [], error: null }),
      upload: indisponible,
      remove: async () => ({ data: [], error: null }),
      list: async () => ({ data: [], error: null }),
      getPublicUrl: () => ({ data: { publicUrl: '' } }),
    }) },
    /* L'indice des loyers (indice-loyer), quand le jeu de données en porte un.
       Le relais des photos (photo-annonce), quand le banc le demande : une vraie image,
       plus grande que ce que l'application garde. Les adresses demandées se relisent. */
    functions: { invoke: async (nom, { body } = {}) => {
      if (nom === 'indice-loyer' && B.indices) return { data: copie(B.indices), error: null };
      if (nom !== 'photo-annonce' || !B.relais) return indisponible();
      (window.__BANC_PHOTOS = window.__BANC_PHOTOS || []).push(body.adresse);
      const c = document.createElement('canvas'); c.width = 2000; c.height = 1200;
      const g = c.getContext('2d'); g.fillStyle = `hsl(${window.__BANC_PHOTOS.length * 40} 60% 50%)`; g.fillRect(0, 0, 2000, 1200);
      const data = await new Promise(ok => c.toBlob(b => ok(new Blob([b], { type: 'application/octet-stream' })), 'image/png'));
      return { data, error: null, response: { headers: new Headers({ 'x-type-image': 'image/png' }) } };
    } },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }),
    removeChannel() {},
  };
  window.supabase = { createClient: () => client };
})();
