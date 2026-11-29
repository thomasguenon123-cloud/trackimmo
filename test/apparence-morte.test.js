/* LA SURFACE MORTE DE L'APPARENCE — THO-35.

   ⚠️ POURQUOI CE FICHIER EXISTE. L'arbitrage « DA unique » du 01/08/2026 a
   retiré la section « Apparence » des Paramètres (v=103), mais l'appel RPC
   `update_my_appearance` survivait via `persistAppearance()`, posé à la
   première connexion d'un compte dont `accent_color` est vide. Tant que cet
   appel vivait, supprimer la fonction RPC ou ses cinq colonnes en base
   aurait cassé la première connexion de tout compte neuf.

   La garde verrouille l'étape 1 du ticket : le code client ne doit plus
   référencer ni la fonction ni la RPC — l'étape 2 (suppression SQL jouée
   par Thomas) peut alors se faire sans risque. Si la RPC revient côté
   client, le test tombe AVANT que la base ne soit allégée.

   Garde validée par mutation le 29/11/2026 : réintroduire `persistAppearance`
   ou un appel `db.rpc('update_my_appearance', …)` fait tomber le test. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RACINE = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(RACINE, 'app.js'), 'utf8');

test('plus aucun appel à la RPC update_my_appearance dans le client', () => {
  assert.doesNotMatch(SRC, /update_my_appearance/,
    'la RPC update_my_appearance est référencée côté client : la suppression SQL de l’étape 2 (THO-35) casserait la première connexion');
});

test('persistAppearance n’existe plus dans le client', () => {
  assert.doesNotMatch(SRC, /persistAppearance/,
    'persistAppearance est de retour : la RPC update_my_appearance serait rappelée à la première connexion d’un compte neuf');
});
