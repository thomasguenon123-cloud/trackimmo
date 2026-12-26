# Impôts

> À lire avant de toucher à : le comparateur « Après impôt », la déclaration, le prêt réel et ses intérêts.
> Dans le code : `sfFiscal*`, `SF_FISCAL*`, `sfPret*`, `sfInterets*`, `mfInterets*`, `mfBilan*`, `CERFA*`.
> Voir aussi : `droit.md` avant de changer une règle, `credit.md`. Règles communes : `CLAUDE.md`. ⚠️ Ce fichier est public.

## Règles

- **Comparateur après impôt** (v=108, THO-6, demande du 17/11 : « sans la SCI
  pour commencer ») : fiche › Finances, bloc « Après impôt », un bien détenu EN
  PROPRE, loué nu (micro-foncier ou réel) ou meublé (micro-BIC ou réel), sur
  une année type (la première année pleine). Les règles vivent dans
  `SF_FISCAL` et seulement là, relevées sur les sources officielles (notice
  2044, brochure IR 2026, BOFiP, Légifrance), citées à l'écran en italique,
  avec « Estimation à valider avec un comptable ». En nu, les loyers HORS
  charges ; en meublé, tout ce qui est perçu, CHARGES COMPRISES (seuil et
  abattement du micro-BIC compris ; impots.gouv.fr). Le crédit compte pour
  ses intérêts de la première année et son assurance : la simulation retenue,
  sinon la mensualité de la fiche au taux proposé (`sfTauxParDefaut`), sinon
  « Intérêts non disponibles » — jamais un intérêt inventé. Un déficit foncier
  hors intérêts s'impute (10 700 €), le reste se reporte et ne se compte pas.
  **Meublé au réel, règles de 2027** (v=131, THO-192 ; CGI 39 C, loi de finances
  pour 2027, art. 17) : l'amortissement ne dépasse ni 2,5 % par an de la valeur
  hors terrain (20 % du prix et des frais ; les travaux comptent en entier), ni
  10 000 € par an pour tout le foyer, ni ce qui reste des loyers. Ce qui dépasse
  est PERDU, il ne se reporte plus. ⚠️ Le mobilier n'est pas tranché par le texte
  (« ces locaux ») : lecture prudente, rien en plus (`mobilierEnPlus` ; Thomas, 26/12).
  ⚠️ `SF_FISCAL.loi.publiee` vaut `null` tant que la loi n'est pas au Journal
  officiel, et l'écran le dit : relire les articles 2, 17 et 23 publiés avant de
  la dater. Un « ? » par régime ; ce que le tableau ne compte pas (loueur
  professionnel, « Relance logement », déficit porté à 21 400 €) se dit sous lui,
  au bien concerné seulement (`sfFiscalNotes`). Sans tranche, loyer,
  mobilier ou intérêts, le régime dit ce qui manque ; au-delà d'un seuil,
  « Non applicable » et pourquoi. « Le plus favorable » (pastille, sans vert)
  désigne le meilleur cashflow après impôt dès deux régimes chiffrés. Votre
  tranche : `user_preferences.tmi` ; loyer nu, loyer meublé, mobilier :
  `biens.fiscalite` (jsonb, trois clés). Tant que ces colonnes n'existent pas
  (`sfFiscalColonneTmi`, `sfFiscalColonneBien` ;
  `MIGRATION-COMPARATEUR-FISCAL.sql`), les saisies valent pour la séance et
  rien n'est envoyé. **Les champs ne se redessinent jamais** : seuls le
  crédit et le tableau se recalculent (`sfFiscalResultatsHtml`), les tranches
  se cochent sur place. Les envois partent **l'un après l'autre**
  (`sfFiscalEnFile`) : une saisie faite pendant un envoi attend son tour, une
  valeur inchangée ne part pas, une saisie illisible se dit sous son champ.
  Un bien via une SCI : état vide qui mène à l'onglet SCI. Gardes :
  `comparateur-fiscal.test.js`, et `comparateur-contre-calcul.test.js`, qui refait
  les quatre régimes d'après les textes : une loi change, on change les DEUX.
- **Prêt réel et intérêts déclarés** (v=109, refait en v=117, THO-168) : le prêt
  réel d'un bien EST sa simulation retenue, située dans le temps par la date de sa
  première échéance (`biens.date_premiere_echeance`), son seul champ propre. La
  déclaration **déduit ce qu'elle sait et dit ce qu'elle ne sait pas, jamais une
  estimation** : sans date, sans simulation retenue ou incomplète, ou prêts non lus,
  la ligne 250 dit « Non disponible », le résultat dit « hors intérêts d'emprunt »,
  et un bouton mène là où l'on répond (`sfAllerPret`, « Réessayer »). Un prêt à taux
  zéro ne demande rien. Des intérêts **saisis en charge** (« Intérêts emprunt », même
  ligne 250) remplacent le calcul, ils ne s'y ajoutent pas. Seules les échéances déjà
  passées comptent, comme les loyers encaissés ; la fiche, elle, montre l'année
  entière et le dit. Une seule addition, `mfBilanFeedCompute()`, sert l'écran, les deux
  exports et le bilan d'une SCI à l'IR (à l'IS : rien, comme en v=109). Assurance
  emprunteur et frais d'emprunt : même ligne, pas encore comptés, le « ? » le dit.
  Garde : `pret-reel-2044.test.js`, `pret-reel-ecran.test.js`, et au clavier
  `banc/pret.mjs`.

## Sources uniques

| Règle | Source unique |
|---|---|
| Règles fiscales du comparateur (seuils, abattements, prélèvements, barème, hypothèses d'amortissement, sources citées) | `SF_FISCAL` — jamais un seuil ni un taux recopié |
| Ce qu'un bien rapporte après impôt, régime par régime | `sfFiscalCalcul()` · amortissement d'un meublé : `sfFiscalAmortissement()` · ce que la fiche lui dit : `sfFiscalEntree()` · ce qu'il propose tant que rien n'est saisi (bail en cours, sinon estimé) : `sfFiscalPropose()` · valeur d'un champ : `sfFiscalValeur()` |
| Crédit du comparateur (intérêts de la 1re année, assurance) | `sfFiscalCredit()` · intérêts d'une année : `sfInteretsAnnee()` · capital d'une mensualité : `sfCapitalDepuisMensualite()` |
| Ce que la fiche garde pour le comparateur (`biens.fiscalite`) · ses envois | `sfFiscalNormaliser()` · `sfFiscalEnFile()` |
| Prêt réel d'un bien (fiche et déclaration) · amortissement · intérêts d'une année civile | `sfPretReel()` · `sfPretAmortissement()` · `sfPretInteretsAnnee()` |
| Intérêts d'emprunt d'un bien sur un exercice : saisis, calculés ou inconnus | `mfInteretsBien()`, additionnés par `mfBilanFeedCompute()` seulement · prêts lus à chaque ouverture : `mfLirePrets()` |
| Date de première échéance : la saisir · est-elle plausible ? · y mener | `sfPretSaisirEcheance()` · `sfPretDateValide()` · `sfAllerPret()` |
