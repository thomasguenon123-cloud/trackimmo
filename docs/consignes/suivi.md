# Suivi financier

> À lire avant de toucher à : un cashflow, un loyer dû ou reçu, un retard, une charge, un total.
> Dans le code : `mf*`, `MF_*`, `cf*`, `computeCF*`, `sfLoyer*`, `sfHorsCredit*`, `sfMentionCredit*`, `sfProrata*`, `autoGenerate*`.
> Voir aussi : `loyers.md`, `impots.md`. Règles communes : `CLAUDE.md`. ⚠️ Ce fichier est public.

## Règles

- **Un bien VACANT se compte** (son cashflow est connu) ; seul un bien loué
  sans loyers saisis est écarté.
- **Un loyer dû le 5 n'est en retard que le 6** (seuil sur `jour_paiement`) —
  toute lecture d'un retard passe par `sfLoyerEtat()`, jamais par le libellé.
- **« Turnover »** est maintenu par Thomas malgré l'objection de vocabulaire.
- **« Hors crédit »** (v=130, THO-195, choix de Thomas, 26/12) : un cashflow sans mensualité garde son chiffre et dit
  « hors crédit » à côté, partout (fiche, formulaire, Mes biens, accueil, Suivi financier, SCI, Marché, dossier
  banque) ; un total dit « dont 2 biens hors crédit ». Vrai aussi pour un achat au comptant : rien de plus à saisir.
  ⚠️ Un RÉEL qui retranche des intérêts saisis en charge ne l'est pas. Garde : `hors-credit.test.js`, un test par écran.
- **Intérêts d'emprunt saisis en charge** (v=118, THO-174) : ils servent la
  déclaration (ligne 250) et **ne se retranchent pas une seconde fois du cashflow**, la
  mensualité du crédit les contient déjà. Un bien SANS mensualité renseignée les garde :
  ils sont la seule trace de son crédit. Le rendement net, hors crédit, ne les compte
  jamais. Un total qui les laisse de côté le dit (« hors intérêts d'emprunt »), la ligne
  de la charge aussi (« déjà dans la mensualité »). Garde : `cashflow-interets.test.js`,
  un test par écran.

## Sources uniques

| Règle | Source unique |
|---|---|
| Ce cashflow est-il hors crédit ? · pour un total · le prévisionnel rappelé sous un réel | `sfHorsCredit()`, lu dans `cfDisplayData().horsCredit` et `.hors_credit` du réel · `sfMentionCredit()` · `sfRappelPrevisionnel()` |
| Charges d'un bien sur un mois (cashflow réel) · cette charge est-elle déjà dans la mensualité ? · libellé « Charges payées » | `mfChargesDuMois()` / `mfChargesMois()` · `mfChargeDansMensualite()` · `mfLibelleChargesPayees()` |
| État d'un loyer, retard, impayé | `sfLoyerEtat()` |
| Jour d'échéance d'un loyer pour un mois donné (un « 30 » tombe le 28 en février) | `sfJourEcheance()` — jamais un plafond fixe à 28 |
| Dû et encaissé (`charges_encaissees IS NULL` = « non suivi », pas zéro) | `sfDuEtEncaisse()` |
| Loyer du bail à une date, révisions comprises (`loyer_bail_hc` = le DERNIER loyer ; v=121) | `sfLoyerBail(loc, mois, annee)`, sans mois : aujourd'hui — jamais `loyer_bail_hc` en direct · ce qu'un mois doit : `sfProrataBail()` · ce que change un congé : `sfCongePlan()` |
| Loyer RÉEL d'un bien, à proposer à la place de l'estimé (null pour un immeuble, un saisonnier, un bien sans bail) | `sfLoyerDuBail(b)` |
| Prorata d'un loyer | `mfLoyerProrata()` |
| Génération des loyers | `autoGenerateLoyers()` |
| De l'argent a-t-il été reçu sur cette ligne de loyer ? · un loyer au centime quand il en a | `sfLigneEncaissee()` · `sfEurJuste()` |
| Redessiner l'onglet Performance après coup | `mfRedessinerPerformance()` — `mf-content` est aussi le conteneur de la page Locataires |
