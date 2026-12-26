#!/usr/bin/env node
/* COMMENT LE LOYER AU M² BAISSE QUAND LA SURFACE GRANDIT (THO-10).

     node scripts/loyers-surface.mjs <Base_OP_AAAA_Nationale.csv> [d'autres années…]

   La Carte des loyers publie quatre logements types (37, 52 et 72 m², maison de
   92 m²). Entre 37 et 72 m², la fiche passe par ces chiffres publiés. Au-delà, et
   pour une maison, il faut savoir de combien le prix au m² baisse avec la surface :
   ce script le mesure sur les loyers CONSTATÉS par les observatoires locaux des
   loyers, agglomération par agglomération. Ses médianes sont les pentes de
   SF_MARCHE, dans app.js. À relancer à chaque nouvelle édition (loyers/LISEZMOI.md).

   Une « pente » de -0,45 : une surface doublée fait baisser le loyer au m² de 27 %
   (2 puissance -0,45 = 0,73). */
import fs from 'node:fs';

const fichiers = process.argv.slice(2);
if (!fichiers.length) { console.error('Donnez au moins un fichier national des observatoires des loyers.'); process.exit(1); }
const nombre = t => t && t !== 'NA' ? Number(t.replace(',', '.')) : null;
const mediane = v => { const t = [...v].sort((a, b) => a - b), m = t.length >> 1; return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2; };
const rang = (v, p) => [...v].sort((a, b) => a - b)[Math.floor(p * (v.length - 1))];
const PAIRES = [['Appart 1P', 'Appart 2P'], ['Appart 2P', 'Appart 3P'], ['Appart 3P', 'Appart 4P+'], ['Maison 1-3P', 'Maison 4P+']];

for (const f of fichiers) {
  const [tete, ...lignes] = new TextDecoder('windows-1252').decode(fs.readFileSync(f)).split(/\r?\n/).filter(Boolean).map(l => l.split(';'));
  const col = Object.fromEntries(tete.map((c, i) => [c, i]));
  const zones = new Map();
  for (const l of lignes) {
    const v = c => l[col[c]];
    // L'agglomération entière, toutes époques et tous baux ; trente loyers relevés au moins.
    if (v('Zone_complementaire') || v('epoque_construction_homogene') || v('anciennete_locataire_homogene')) continue;
    const m2 = nombre(v('loyer_median')), surface = nombre(v('surface_moyenne'));
    if (!m2 || !surface || !(nombre(v('nombre_observations')) >= 30)) continue;
    const z = zones.get(v('agglomeration')) || {};
    z[v('nombre_pieces_homogene')] = { m2, surface };
    zones.set(v('agglomeration'), z);
  }
  console.log(`\n${f.split('/').pop()} : ${zones.size} agglomérations`);
  for (const [a, b] of PAIRES) {
    const p = z => Math.log(z[b].m2 / z[a].m2) / Math.log(z[b].surface / z[a].surface);
    const la = [...zones.values()].filter(z => z[a] && z[b] && z[a].surface !== z[b].surface);
    const v = la.map(p), paris = zones.get('Paris intra-muros');
    console.log(`  ${a} → ${b}`.padEnd(29) + `${Math.round(mediane(la.map(z => z[a].surface)))} → ${Math.round(mediane(la.map(z => z[b].surface)))} m²`.padEnd(14)
      + `pente ${mediane(v).toFixed(2)} (de ${rang(v, 0.1).toFixed(2)} à ${rang(v, 0.9).toFixed(2)}, ${v.length} agglomérations)`
      + (paris?.[a] && paris?.[b] ? ` ; Paris ${p(paris).toFixed(2)}` : ''));
  }
}
