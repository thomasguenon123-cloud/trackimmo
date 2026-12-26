# Le DPE

> À lire avant de toucher à : la classe énergie, sa validité, l'interdiction de louer.
> Dans le code : `sfDpe*`, `SF_DPE*`, `sfnDpe*`, `sfPaquetDpe*`, `sfAnnonceDpe*`.
> Voir aussi : `bien.md`, `loyers.md`, `droit.md`. Règles communes : `CLAUDE.md`. ⚠️ Ce fichier est public.

## Règles

- **DPE d'un bien** (v=120, THO-11, décisions du 24/12) : la classe énergie décide de la
  location et de la hausse du loyer. **Jamais une classe devinée** : dans le doute, rien,
  et on le dit. Une classe lue dans une annonce est « l'annonce, à vérifier » : elle
  renseigne, elle n'autorise rien. « Vérifié sur le DPE » exige la classe, la date ET le
  numéro ADEME, à l'écran comme en base. « Non soumis » est une réponse, pas un manque.
  Un DPE est un tout : ce que dit l'annonce ne complète pas une autre classe. La règle de
  location se dit dès la prospection, avec sa source et le jour où elle a été relue.
  ⚠️ **Les règles vivent dans `SF_DPE` et nulle part ailleurs** : la loi de 1989 (art. 6 et
  17-1), et un calendrier à part pour cinq départements d'outre-mer. Un assouplissement
  est au Parlement au 24/12/2026 (THO-177) : ne pas le devancer, relire dès sa
  promulgation. « A0 » (01/01/2027) est une mention sur l'étiquette d'un logement classé
  A, pas une classe. Pas de couleurs d'étiquette énergie (charte). La visite propose sa
  classe à la fiche, elle ne la remplace jamais d'un geste. Les colonnes viennent de
  `MIGRATION-DPE-ET-REVISION.sql` (joué le 25/12) : sans elles, rien ne se propose ni ne
  s'envoie (`sfBiensV120()`). Garde : `dpe.test.js`, `dpe-annonce.test.js`, et `banc/dpe.mjs`.

## Sources uniques

| Règle | Source unique |
|---|---|
| Règles du DPE (location, gel du loyer, validité, format du numéro, sources) | `SF_DPE` — jamais une date ni une classe recopiée · zone d'un code postal : `sfDpeZone()` |
| À partir de quand une classe ne se loue plus · la ligne de loi et sa source · validité d'un DPE | `sfDpeLocation()`, `sfDpeLocationTexte()` · `sfDpeLoiHtml()` · `sfDpeValidite()` |
| DPE saisi dans la fiche → ses colonnes · ce qui empêche de l'enregistrer · y mener | `sfnDpe()` · `sfnDpeErreurs()` · `sfAllerDpe()` |
| Classe énergie d'une annonce : texte · lettre dessinée, images, données de la page · tout réuni | `sfDpeIndices()`, `sfDpeConclure()` · `sfDpeDessinee()`, `sfDpeMarquee()`, `sfDpeDonnees()` · `sfPaquetDpe()` |
