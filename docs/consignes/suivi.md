# Suivi financier

> À lire avant de toucher à : un cashflow, un loyer dû ou reçu, un retard, une charge, un total.
> Dans le code : `mf*`, `MF_*`, `cf*`, `computeCF*`, `sfLoyer*`, `sfCharge*`, `sfPossede*`, `sfMensualiteMois*`, `sfPoserCharges*`, `sfHorsCredit*`, `sfMentionCredit*`, `sfProrata*`, `autoGenerate*`, `sfInscrire*`, `sfPointer*`, `sfPastille*`, `sfFicheSuivre*`, `sfRetirer*`, `sfReprendreLoyers*`, `sfDette*`, `sfVeille*`.
> Voir aussi : `loyers.md`, `impots.md`. Règles communes : `CLAUDE.md`. ⚠️ Ce fichier est public.

## Règles

- **Un bien VACANT se compte** (son cashflow est connu) ; seul un bien loué
  sans loyers saisis est écarté.
- **Un loyer dû le 5 n'est en retard que le 6** (seuil sur `jour_paiement`) —
  toute lecture d'un retard passe par `sfLoyerEtat()`, jamais par le libellé.
- **Un loyer qui manque se dit sous son vrai nom, partout le même** (v=142, THO-198) : non pointé, en retard, payé en partie,
  impayé (`sfLoyerNom()`). « Non pointé » ne se dit que d'un mois sur lequel personne ne s'est prononcé, mois en cours compris.
  **Un « Impayé définitif » reste signalé sur l'accueil** (Thomas, 27/12), sans rouge, et sort de l'agenda : on ne l'attend plus.
  Un mois manquant se compte **charges comprises** dès que rien n'en est rentré ; un mois payé dont les charges n'étaient pas
  suivies ne réclame toujours rien. **Le 1er janvier n'efface rien** : accueil et Locataires lisent `sfLoyersDus()`, toutes
  années, dans la limite des trois ans où un loyer se réclame (loi de 1989, art. 7-1) ; le bouton ouvre l'année du plus ancien.
  Un acompte versé avant l'échéance est « à venir », pas échu. Garde : `loyers-dus.test.js`, et `banc/loyers-dus.mjs`.
- **L'année s'inscrit toute seule** (v=144, THO-199) : au démarrage, au Suivi financier et sur la page Locataires, les loyers qui
  manquent aux baux en cours se créent « En attente », sans geste ni question ; le bouton « Générer » n'existe plus. **Un seul
  prédicat décide de créer ET de réclamer**, `sfLoyerSuivi()` : le mois en cours ; sinon ce bail (même locataire, même bien) a une
  ligne plus ancienne, et ce mois est de l'année en cours ou rien n'est plus récent. Un mois isolé d'une année passée n'en appelle
  donc aucun autre. Rien pour un bail jamais suivi, ni pour un locataire venu d'un autre logement tant que sa date d'entrée est
  encore celle de l'autre. ⚠️ Rien tant que les loyers n'ont pas été LUS (`sfLoyersLus`) : une lecture en échec rend une liste
  vide, et tout paraîtrait manquer.
- **Pointer est un geste, l'annuler rend ce qui était là** (v=144). `sfPointerLoyer()` est le seul, à l'accueil comme dans la grille.
  L'état d'avant se garde le temps de la session ; quand il n'est plus connu, ou que la ligne a changé, Stonefolio dit la somme et la
  date qui vont s'effacer, et demande. Repointer ne reprend l'ancienne date que le même jour. Une ligne qu'un autre appareil vient
  d'inscrire se montre, elle ne s'écrase pas.
- **La pastille d'un bien parle comme l'accueil** (v=144) : « Loyer non pointé » (neutre), « Loyer payé en partie », « 2 loyers en
  retard » (rouge), « Loyer impayé » (sans rouge), « 3 loyers manquants » s'ils diffèrent. Un seul rendu, pour la carte, la grille et la fiche.
- **Qui doit quoi** (v=144) : un « Candidat » n'a pas de bail, donc pas de dette, et ne masque pas l'occupant ; « Sorti » demande sa date
  de sortie. ⚠️ **« Sorti » ne veut pas dire parti** : enregistrer le successeur marque le partant « Sorti » d'avance, et il doit ses loyers
  jusqu'à sa date (`sfEncoreLa()`) ; ils s'inscrivent et s'attendent comme les autres. Un loyer garde le nom qu'il porte : la fenêtre
  d'encaissement ne le donne pas à l'occupant du mois. L'échéancier des Locataires lit les loyers attendus de l'accueil : il passe le
  31 décembre. Garde de ces quatre règles :
  `gestes-loyers.test.js`, et à l'écran `banc/gestes-loyers.mjs`.
- **La fiche corrigée, les loyers déjà inscrits suivent** (v=145, THO-199, accord de Thomas du 28/12). Les loyers à venir prennent le
  nouveau loyer ou les nouvelles charges ; s'il en reste d'échus et pas payés, une question, « Depuis quand ? » : depuis le début (une
  erreur) ou à partir du prochain, comme pour une charge. ⚠️ **Un loyer encaissé, même en partie, ne bouge jamais.** Une date corrigée
  refait le prorata de son mois, sans question. La fiche s'écrit d'abord ; si les loyers ne suivent pas, elle reste ouverte et
  l'enregistrer de nouveau reprend tout. Garde : `gestes-loyers.test.js`, et à l'écran `banc/gestes-loyers.mjs`.
- **Un bail qui finit ou qui déménage emporte ses loyers** (v=147, THO-200). Sans lui derrière, un loyer que personne n'a payé n'a pas
  lieu d'être : resté là, il était réclamé au mauvais nom, au mauvais montant, et barrait la route au bail suivant. Le geste qui
  finit le bail le retire, et le DIT ; l'enregistrer de nouveau répare une fiche d'avant. ⚠️ **Un loyer encaissé, même en partie, se
  signale, il ne bouge pas.** ⚠️ **Un loyer échu d'avant l'entrée RESTE** : un bail renouvelé saisi avec sa nouvelle date effacerait
  de vrais arriérés. Dans un AUTRE logement que le sien, un locataire doit tout jusqu'à la veille de son entrée ici, plus rien
  ensuite. L'inscription automatique, elle, ne réécrit et ne retire toujours rien.
- **Un loyer se réclame à celui qu'il nomme**, si son bail couvre ce mois (v=147) : le mois d'un changement se collait au successeur.
- **Un loyer libre passe au bail qui suit** (v=147) : « En attente », rien de reçu, sans nom ou au nom d'un bail qui ne le couvre plus.
  ⚠️ Un nom INCONNU ici n'est pas libre : ce locataire a pu naître sur un autre appareil. La note écrite à la main reste.
- **Sans loyer connu, aucune échéance** (v=147) : ni ligne, ni réclamation, charges comprises, et la carte dit « Indiquez son loyer ».
  Un oubli inscrivait onze mois « payés » à 0 €, intouchables ensuite ; ces mois-là se refont au loyer enfin indiqué, sauf le mois de
  l'achat, où 0 € peut être la réponse de l'acte. Effacer le loyer d'un occupant est refusé. Une location saisonnière n'a pas de
  loyer au mois : rien ne lui manque, et la case de la grille ouvre la fenêtre d'encaissement. La question des loyers passés dit
  leur montant AVANT la réponse. Garde de ces quatre règles : `gestes-locataires.test.js`, et à l'écran `banc/gestes-locataires.mjs`.
- **« Turnover »** est maintenu par Thomas malgré l'objection de vocabulaire. Il compte les BAUX, pas les lignes de loyer (v=144).
- **« Hors crédit »** (v=130, THO-195, choix de Thomas, 26/12) : un cashflow sans mensualité garde son chiffre et dit
  « hors crédit » à côté, partout (fiche, formulaire, Mes biens, accueil, Suivi financier, SCI, Marché, dossier
  banque) ; un total dit « dont 2 biens hors crédit ». Vrai aussi pour un achat au comptant : rien de plus à saisir.
  ⚠️ Un RÉEL qui retranche des intérêts saisis en charge ne l'est pas. Garde : `hors-credit.test.js`, un test par écran.
- **La date d'achat borne les chiffres** (v=133, THO-197). Un bien acheté il y a deux mois portait douze mensualités et une
  moyenne divisée par douze. Date connue : rien ne compte avant le mois de l'achat (mensualités, part lissée, loyers dus ou à
  générer d'un locataire déjà en place), les moyennes se divisent par les mois détenus, et la mensualité commence à la première
  échéance si on la connaît. **Sans date, tout compte comme avant.** Une charge payée avant l'achat (un diagnostic) compte.
  **Un loyer d'avant l'achat était celui du vendeur** (v=134) : sa ligne s'écarte au chargement (`sfLoyersAVous()`), donc du
  cashflow, de la déclaration, des exports et des quittances ; rien n'est effacé. Un geste qui change la date relit les loyers.
- **Le mois de l'achat se partage avec le vendeur** (v=139, THO-197). Le loyer dû AVANT le jour de l'achat lui a été payé : seule
  la part de l'acheteur compte, du jour de la vente à la fin du mois (code civil, 584, 586 et 1614, relus dans LEGI le 27/12). Dû ce
  jour-là ou après, il est payé à l'acheteur, en entier. Une seule fonction le dit, `sfProrataBail()`, donc tous les écrans ; pas de
  quittance pour une part. L'acte dit autre chose : « Un autre montant, celui de l'acte de vente » solde le mois. Les lignes déjà
  encaissées ne bougent pas. Garde : `achat-loue.test.js`.
- **À l'achat d'un bien déjà loué, on demande si les loyers échus ont été encaissés** (Thomas, 27/12 ; v=139), DANS la fenêtre
  d'achat, avec les mots de la fiche du locataire (`sfLoyersPassesTexte()`). Un locataire venu d'un autre logement ne crée rien : son
  bail d'ailleurs ne dit rien de celui d'ici, on l'envoie relire sa fiche. À l'écran : `banc/achat-loue.mjs`.
- **Une charge mensuelle ou trimestrielle revient seule**, jusqu'à sa `date_fin` (v=133). Une **annuelle ne se répète jamais en
  silence** : à sa date, l'accueil propose le montant de l'an dernier, à confirmer ou à corriger, ou « Elle ne revient plus ».
  Les intérêts d'emprunt ne se répètent pas. Un montant qui change demande depuis quand : à partir d'une date, l'ancienne ligne
  s'arrête la veille et le passé ne bouge pas ; depuis le début, on corrige. ⚠️ `allChargesSaisies` : les lignes de la base,
  celles qu'on modifie ; `allCharges` : les paiements échus, ceux qu'on additionne, plusieurs au même `id`. Jamais remplir
  l'une sans l'autre (`sfPoserCharges()`). À l'écran, une charge tient sur une ligne ; l'export en garde une par paiement.
  Garde des deux règles : `achat-et-charges.test.js`, et à l'écran `banc/suite.mjs`.
- **Une charge neuve propose ce que la fiche compte** (v=135, THO-197) : copropriété, taxe foncière et assurance, à la fréquence
  d'usage ou à celle qu'on a choisie. Un bouton, jamais un montant posé seul : une charge réelle entre dans la déclaration. Reprise, elle
  vient avec sa fréquence. Rien pour une charge qui revient déjà toute seule sur ce bien.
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
| Ce bien était-il à vous ce mois-là ? · la mensualité prélevée ce mois-là | `sfPossede()` · `sfMensualiteMois()` — jamais `mensualite_credit` × 12 |
| Remplir les charges · retrouver celle qu'on modifie · après une écriture | `sfPoserCharges()` · `sfChargeLigne()` · `mfChargesEcrites()` |
| Paiements d'une charge à ce jour · regroupés par charge · « 126 € par mois depuis… » · annuelles à confirmer | `sfChargePaiements()` · `sfChargesParLigne()` · `sfChargeRythme()` · `sfChargesARenouveler()` |
| Ce que la fiche du bien sait d'une charge, à une fréquence donnée | `sfChargeDeLaFiche()` (`MF_CHARGE_FICHE`) |
| État d'un loyer, retard, impayé · l'échéance est-elle passée ? · son nom quand il manque | `sfLoyerEtat()` · `sfEcheancePassee()` · `sfLoyerNom()` |
| Loyers échus qui manquent : toutes années, tous les biens ou un seul · un exercice (Suivi financier) · ce qui reste d'un mois, avec ou sans ligne | `sfLoyersDus(bienId)` · `mfLoyersNonSoldes()` · `sfResteDuMois()` |
| Jour d'échéance d'un loyer pour un mois donné (un « 30 » tombe le 28 en février) | `sfJourEcheance()` — jamais un plafond fixe à 28 |
| Dû et encaissé (`charges_encaissees IS NULL` = « non suivi », pas zéro, sauf si rien n'est rentré) | `sfDuEtEncaisse()` |
| Loyer du bail à une date, révisions comprises (`loyer_bail_hc` = le DERNIER loyer ; v=121) | `sfLoyerBail(loc, mois, annee)`, sans mois : aujourd'hui — jamais `loyer_bail_hc` en direct · ce qu'un mois doit : `sfProrataBail()` · ce que change un congé : `sfCongePlan()` |
| Loyer RÉEL d'un bien, à proposer à la place de l'estimé (null pour un immeuble, un saisonnier, un bien sans bail) | `sfLoyerDuBail(b)` |
| Prorata d'un loyer · le mois de l'achat se partage-t-il ? · cette ligne n'est-elle qu'une part ? | `mfLoyerProrata()` · `sfPartAchat()` · `sfLignePartagee()` |
| Loyers échus qu'un bail va créer · la question à poser | `sfLoyersEchus()` · `sfLoyersPassesTexte()`, dite par `sfDemanderLoyersPasses()` et `bdAcqEchusHtml()` |
| Génération des loyers : à l'enregistrement d'un bail · toute seule, d'une année à l'autre · l'écriture commune | `autoGenerateLoyers()` · `sfInscrireLoyers()`, d'après `sfLoyersAInscrire()` · `sfEcrireLoyers()` |
| Loyers inscrits qui suivent la fiche corrigée · la question posée · ce qui change, ligne par ligne (révision comprise) | `sfFicheSuivre()` · `sfDemanderDepuisQuand()` · `sfRevisionReprise()` |
| Ce loyer a-t-il encore un bail derrière lui ? · un autre logement : est-ce d'avant son entrée ici ? · le retirer | `sfLoyerHorsBail(l, loc)` · `sfAvantEntree()` · `sfRetirerLoyers()`, par identifiant et statut |
| Le logement qu'un locataire quitte : prorata du départ, mois qui manquent · la veille d'une date | `sfLogementQuitte()` · `sfVeille()` |
| Un loyer que le bail suivant peut prendre · l'écrire, notes gardées (à l'achat aussi) · un occupant sans loyer indiqué | `sfLoyerLibre()` · `sfReprendreLoyers()` · `sfSansLoyer()` |
| Ce qu'un locataire doit encore, parti ou non : total, mois, phrase · les mois d'une alerte, par mot | `sfDetteDe(loc)` · `sfMoisParMot()` |
| Un mois sans ligne est-il suivi ? · pointer ou annuler · loyers attendus, jusqu'à une date | `sfLoyerSuivi()` · `sfPointerLoyer()` · `sfLoyersAttendus(jusqua)` |
| Pastille d'un bien : ce qu'elle dit · son dessin · était-il loué ce mois-là ? | `mfStatutOccupation()` · `sfPastilleOccupation()` · `sfMoisLoue()` |
| Habite-t-il encore le logement à cette date, même marqué « Sorti » ? · son bail a-t-il commencé ? | `sfEncoreLa(loc, jour)` · `sfBailCommence()` |
| De l'argent a-t-il été reçu sur cette ligne de loyer ? · un loyer au centime quand il en a | `sfLigneEncaissee()` · `sfEurJuste()` |
| Redessiner l'onglet Performance après coup | `mfRedessinerPerformance()` — `mf-content` est aussi le conteneur de la page Locataires |
