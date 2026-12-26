#!/usr/bin/env node
/* FABRIQUER LES LOYERS DE MARCHÉ (loyers/<année>/<département>.json) — THO-10.

     node scripts/loyers.mjs <dossier des quatre CSV>             fabrique
     node scripts/loyers.mjs <dossier des quatre CSV> --verifier  compare, n'écrit rien

   LA SOURCE : « Carte des loyers, indicateurs de loyers d'annonce par commune »,
   ministère du Logement, calculée par l'ANIL. Quatre fichiers d'environ 5 Mo, un
   par logement type. Où les prendre, leurs empreintes, ce qu'ils disent et ce
   qu'ils ne disent pas : loyers/LISEZMOI.md.

   POURQUOI DES FICHIERS À NOUS. La fiche n'a besoin que d'une commune : un petit
   fichier par département (une trentaine de Ko), servi par le site et chargé une
   fois, plutôt qu'un appel à un service tiers à chaque fiche.

   CE QUE LE SCRIPT REFUSE. Un en-tête inattendu, une commune absente d'un des
   quatre fichiers ou en double, un loyer hors de sa fourchette, une valeur
   illisible : il s'arrête sans rien écrire. Une nouvelle édition se lit AVANT de
   se fabriquer : ses logements types peuvent changer (note méthodologique).

   LE FORMAT. Une ligne par commune, vingt entiers : pour chacun des quatre
   logements types, dans l'ordre de TYPES, loyer, bas et haut de la fourchette (en
   centimes par m², charges comprises), nombre d'annonces dans la commune, et R²
   (en centièmes, arrondi en dessous : 0,496 reste sous le seuil de 0,5). Lu par
   sfMarcheTypes(), dans app.js. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EDITION = 2025;
// L'ordre du format. Les surfaces : celles du logement type (note, tableau 11).
const TYPES = [
  { fichier: 'pred-app12-mef-dhup.csv', surface: 37, sha256: '363baef0ce893ad920bf8751214ca77b9ff14422ea412c44716055937992d4bf' },
  { fichier: 'pred-app-mef-dhup.csv',   surface: 52, sha256: 'eda84e03a269faff3335f7ab6061d1f1e9f45adc89c0a4c32632df20a5de4010' },
  { fichier: 'pred-app3-mef-dhup.csv',  surface: 72, sha256: 'fb35d4238de2e6a72d1a0890aaee56f372e6519410be3a21c2333f52e1fc91dc' },
  { fichier: 'pred-mai-mef-dhup.csv',   surface: 92, sha256: 'fd4f5e33ec1d7c8d97deeb024bab4b4a76466f2822f83a3739d1777c3b7bd72b' },
];
const COLONNES = ['id_zone', 'INSEE_C', 'LIBGEO', 'EPCI', 'DEP', 'REG', 'loypredm2', 'lwr.IPm2', 'upr.IPm2', 'TYPPRED', 'nbobs_com', 'nbobs_mail', 'R2_adj'];

const stop = m => { console.error('✗ ' + m); process.exit(1); };
const [dossier, option] = process.argv.slice(2);
if (!dossier) stop('Donnez le dossier des quatre CSV (loyers/LISEZMOI.md dit où les prendre).');

// Un nombre tel que le CSV l'écrit, virgule décimale. Rien d'autre ne passe.
const nombre = (t, ou) => /^\d+(?:,\d+)?(?:[eE][+-]?\d+)?$/.test(t) ? Number(t.replace(',', '.')) : stop(`nombre illisible « ${t} » (${ou})`);

function lire({ fichier, sha256 }) {
  const brut = fs.readFileSync(path.join(dossier, fichier));
  const vue = crypto.createHash('sha256').update(brut).digest('hex');
  if (vue !== sha256) stop(`${fichier} n'est pas le fichier attendu (empreinte ${vue.slice(0, 16)}…) : nouvelle édition ? Lire sa note avant de changer l'empreinte.`);
  const lignes = new TextDecoder('windows-1252').decode(brut).split(/\r?\n/).filter(Boolean)
    .map(l => l.split(';').map(c => c.replace(/^"|"$/g, '')));
  const tete = lignes.shift();
  if (tete.join() !== COLONNES.join()) stop(`${fichier} : colonnes inattendues (${tete.join(', ')})`);
  const communes = new Map();
  for (const l of lignes) {
    if (l.length !== COLONNES.length) stop(`${fichier} : ligne de ${l.length} colonnes (${l.join(';').slice(0, 80)})`);
    const code = l[1], ou = `${fichier}, ${code}`;
    if (!/^(?:\d{2}|2[AB])\d{3}$/.test(code)) stop(`code commune inattendu (${ou})`);
    if (communes.has(code)) stop(`commune en double (${ou})`);
    const [loyer, bas, haut, annonces, r2] = [6, 7, 8, 10, 12].map(i => nombre(l[i], ou));
    if (!(bas > 2 && bas < loyer && loyer < haut && haut < 90)) stop(`loyer hors de sa fourchette (${ou})`);
    if (!Number.isInteger(annonces) || !(r2 > 0 && r2 <= 1)) stop(`nombre d'annonces ou R² invraisemblable (${ou})`);
    /* Ce que l'écran affirme (« communes voisines », sous 30 annonces) doit être
       vrai partout : le chiffre n'est jamais celui de la commune seule. */
    if (annonces < 30 && l[9].toLowerCase() === 'commune') stop(`peu d'annonces, et pourtant estimée seule (${ou})`);
    communes.set(code, [...[loyer, bas, haut].map(x => Math.round(x * 100)), annonces, Math.floor(r2 * 100)]);
  }
  return communes;
}

const tables = TYPES.map(lire);
const codes = [...tables[0].keys()].sort();
for (const [i, t] of tables.entries()) {
  if (t.size !== codes.length || codes.some(c => !t.has(c))) stop(`${TYPES[i].fichier} ne porte pas les mêmes communes que ${TYPES[0].fichier}`);
}
const departement = code => code.slice(0, code.startsWith('97') ? 3 : 2);
const fichiers = new Map();
for (const c of codes) {
  const d = departement(c);
  if (!fichiers.has(d)) fichiers.set(d, []);
  fichiers.get(d).push(`"${c}":[${tables.flatMap(t => t.get(c)).join(',')}]`);
}

const sortie = path.join(RACINE, 'loyers', String(EDITION));
const contenu = d => `{"edition":${EDITION},"departement":"${d}","communes":{\n${fichiers.get(d).join(',\n')}\n}}\n`;
if (option === '--verifier') {
  const presents = fs.readdirSync(sortie).sort().join(), attendus = [...fichiers.keys()].map(d => d + '.json').sort().join();
  if (presents !== attendus) stop('la liste des fichiers ne correspond pas à la source');
  for (const d of fichiers.keys()) if (fs.readFileSync(path.join(sortie, d + '.json'), 'utf8') !== contenu(d)) stop(`${d}.json ne correspond pas à la source`);
  console.log(`✓ ${codes.length} communes, ${fichiers.size} départements : identiques à la source`);
} else {
  fs.rmSync(sortie, { recursive: true, force: true });
  fs.mkdirSync(sortie, { recursive: true });
  let total = 0, max = 0;
  for (const d of fichiers.keys()) { const t = contenu(d); fs.writeFileSync(path.join(sortie, d + '.json'), t); total += t.length; max = Math.max(max, t.length); }
  console.log(`${codes.length} communes, ${fichiers.size} fichiers, ${(total / 1e6).toFixed(1)} Mo en tout, ${(max / 1024).toFixed(0)} Ko au plus`);
}
