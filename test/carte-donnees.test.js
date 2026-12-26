/* LA CARTE DES DONNÉES (THO-197) : une donnée ne se demande que si quelqu'un la lit.
   Le crible du 26/12/2026 a trouvé des champs saisis et jamais relus (le garant, l'employeur
   du locataire), et des choix sans effet (« Rappel », « Fréquence »). Rien ne le signalait :
   le champ s'affiche, s'enregistre, et tous les tests passent.
   Ici, chaque clé qu'un formulaire enregistre NOMME la fonction qui s'en sert. Un champ
   nouveau sans lecteur fait tomber le test : lui trouver son usage, ou ne pas le demander.
   ⚠️ Le lecteur se choisit à la main, il ne se devine pas : `employeur` est lu dans le dossier
   banque, mais c'est celui d'un ASSOCIÉ, pas celui du locataire. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8').replace(/\r\n/g, '\n');
const lignes = SRC.split('\n');

// Le corps d'une fonction de premier niveau, sans ses commentaires.
function corps(nom) {
  const i = lignes.findIndex(l => new RegExp(`^(async )?function ${nom}\\(`).test(l));
  if (i < 0) return null;
  const j = lignes[i].endsWith('}') && !lignes[i].endsWith('{') ? i : lignes.findIndex((l, k) => k > i && l === '}');
  return lignes.slice(i, j + 1).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
}

// Les clés du plus grand objet écrit d'un bloc dans la fonction : ce qui part en base.
function clesEcrites(nom) {
  const c = corps(nom);
  assert.ok(c, `${nom} n'existe plus : la carte doit suivre`);
  let meilleures = [];
  for (const m of c.matchAll(/(?:return|(?:const|let) \w+ =) \{/g)) {
    let prof = 0, plat = '';
    for (let k = m.index + m[0].length; k < c.length && prof >= 0; k++) {
      if ('{(['.includes(c[k])) prof++;
      else if ('})]'.includes(c[k])) prof--;
      else if (prof === 0) plat += c[k];
    }
    const cles = [...plat.matchAll(/(?:^|,)\s*(\w+)\s*(?=[:,]|$)/g)].map(x => x[1]);
    if (cles.length > meilleures.length) meilleures = cles;
  }
  return [...new Set(meilleures)].filter(k => k !== 'user_id' && k !== 'is_test');
}

const tous = (lecteur, cles) => Object.fromEntries(cles.split(' ').map(k => [k, lecteur]));
// Un pense-bête n'a pas d'autre usage que d'être relu dans sa propre fenêtre. Rien d'autre n'y a droit.
const PENSE_BETE = ['notes', 'adresse'];
// Aucun calcul ne les lit, et Thomas les garde (26/12/2026) : « facultatives et repliées ». Ces sept-là, dans
// le « Dossier du candidat », et rien d'autre. Un champ neuf n'y entre pas sans sa décision.
const FACULTATIF = 'facultatif';
// Saisie sans usage, connue et attendue dans THO-197. Cette liste ne fait que RACCOURCIR.
const DETTE = 'dette';
const DETTES_MAX = 1;

const CARTE = {
  getFormData: { duree_credit_ans: 'sfsPreremplir', source: DETTE, ...tous('renderBienDetail', 'titre ville code_postal type_bien surface_m2 prix_affiche lien_annonce statut balise '
    + 'frais_notaire travaux frais_agence creation_sci mensualite_credit charge_copro assurance_logement taxe_fonciere '
    + 'loyer_en_etat charges_locataire_etat loyer_apres_travaux charges_locataire_travaux intermediaire telephone mail notes') },
  sfnAchat: { prix_achat: 'sfPrix', date_achat: 'sfPossede' },
  getLocataireFormData: {
    ...tous('mfCarteLocataire', 'nom prenom email telephone type_bail charges_bail depot_garantie documents statut'), notes: 'openLocataireModal',
    bien_id: 'mfLocataireForBienMonth', date_entree: 'sfProrataBail', date_sortie: 'sfProrataBail', loyer_bail_hc: 'sfLoyerBail', jour_paiement: 'sfJourEcheance',
    ...tous(FACULTATIF, 'date_naissance profession employeur revenus_mensuels garant_nom garant_lien garant_revenus'),
  },
  mfSaveCharge: { ...tous('mfSuiviCharge', 'libelle categorie montant date_charge recuperable_locataire'), notes: 'mfOpenChargeModal', bien_id: 'mfChargesDuMois', lissable: 'mfChargesDuMois', frequence: 'sfChargePas' },
  sfcCompteRenduDepuisEcran: { ...tous('sfcRenderLecture', 'date_visite type_visite adresse bien_id locataire_id conforme note_sur_5 notes') },
  saveAction: tous('renderBienDetail', 'bien_id type_action date_action commentaire'),
  saveSim: { ...tous('sfsRenderLecture', 'nom_simulation bien_id date_document revenus_mensuels loyer_exige_banque notes'),
    ...tous('sfSimDepuisLigne', 'montant_emprunte taux_interet duree_ans'), ...tous('bkdocBuildPages', 'mensualite_calculee taux_endettement') },
  saveSCI: { ...tous('renderAdmSCI', 'nom_sci siret capital_social associes'), adresse: 'sfBailleur', notes: 'openSCIModal' },
  saveContact: { ...tous('renderAdmAnnuaire', 'nom prenom role societe telephone email'), adresse: 'openContactModal', notes: 'openContactModal', role_detail: 'renderAdmAnnuaire' },
  saveEcheance: { ...tous('renderAdmEcheances', 'titre date_echeance type_echeance sci_id recurrence'), notes: 'openEcheanceModal', rappel_j_avant: 'sfEcheanceARappeler' },
};

test('chaque champ enregistré par un formulaire est sur la carte', () => {
  let n = 0;
  for (const [ecrivain, carte] of Object.entries(CARTE)) {
    const cles = clesEcrites(ecrivain);
    n += cles.length;
    assert.deepEqual(cles.filter(k => !carte[k]), [], `${ecrivain} : champ demandé sans dire à quoi il sert. `
      + 'Nommer ici la fonction qui le lit, ou ne pas le demander (docs/consignes/donnees.md)');
    assert.deepEqual(Object.keys(carte).filter(k => !cles.includes(k)), [], `${ecrivain} : la carte cite un champ que le formulaire n'enregistre plus`);
  }
  assert.ok(n >= 90, `témoin : ${n} champs lus`);
});

test('chaque lecteur nommé se sert vraiment du champ', () => {
  let n = 0;
  for (const [ecrivain, carte] of Object.entries(CARTE)) for (const [cle, lecteur] of Object.entries(carte)) {
    if (lecteur === DETTE || lecteur === FACULTATIF) continue;
    assert.ok(!(lecteur in CARTE), `${ecrivain}.${cle} : un formulaire ne compte pas comme lecteur`);
    if (/^(open|mfOpen)/.test(lecteur)) assert.ok(PENSE_BETE.includes(cle), `${ecrivain}.${cle} : se relire dans son propre formulaire n'est pas un usage`);
    const c = corps(lecteur);
    assert.ok(c, `${ecrivain}.${cle} : ${lecteur} n'existe plus`);
    assert.match(c, new RegExp(`\\b${cle}\\b`), `${ecrivain}.${cle} : ${lecteur} ne s'en sert pas`);
    n++;
  }
  assert.ok(n >= 80, `témoin : ${n} lecteurs vérifiés`);
});

test('les informations facultatives du candidat sont celles de sa section repliée, une pour une', () => {
  const cles = Object.entries(CARTE).flatMap(([e, c]) => Object.keys(c).filter(k => c[k] === FACULTATIF).map(k => `${e}.${k}`));
  const ids = [...SRC.match(/const LOC_DOSSIER = \[([^\]]+)\]/)[1].matchAll(/'loc-([\w-]+)'/g)].map(m => m[1]);
  const lus = [...corps('getLocataireFormData').matchAll(/(\w+):\s+(?:v|num)\('loc-([\w-]+)'\)/g)].filter(m => ids.includes(m[2])).map(m => `getLocataireFormData.${m[1]}`);
  assert.equal(ids.length, 7, 'témoin');
  assert.deepEqual(cles.sort(), lus.sort());
});

test('la dette des saisies sans usage ne fait que raccourcir', () => {
  const dettes = Object.entries(CARTE).flatMap(([e, c]) => Object.keys(c).filter(k => c[k] === DETTE).map(k => `${e}.${k}`));
  assert.ok(dettes.length <= DETTES_MAX, `${dettes.length} saisies sans usage, ${DETTES_MAX} au plus : ${dettes.join(', ')}`);
});
