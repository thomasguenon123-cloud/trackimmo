# La fiche d'un bien

> À lire avant de toucher à : le formulaire ou la fiche d'un bien, les frais d'achat, le loyer de marché, la détention, les biens de test, un compte rendu de visite.
> Dans le code : `sfn*`, `SFN_*`, `bdAcq*`, `bd*`, `sfMarche*`, `SF_MARCHE*`, `sfResidence*`, `SF_RESIDENCE*`, `sfFrais*`, `sfNotaire*`, `sfPlafond*`, `SF_PLAFOND*`, `sfCommune*`, `sfGeo*`, `sfc*`, `sfCr*`, `SF_CR*`, `sfGrille*`, `SF_GRILLE*`, `renderBien*`, `loyers/`, `tiNormalize*`, `tiResolve*`, `handleBien*`, `refreshBien*`, `saveBien*`, `openAction*`, `saveAction*`, `sfInter*`, `sfMemeContact*`, `sfContact*`, `sfAssurerContacts*`.
> Voir aussi : `dpe.md`, `annonce.md`, `interface.md`. Règles communes : `CLAUDE.md`. ⚠️ Ce fichier est public.

## Règles

- **Règle de détention** : tout bien passé en « Acheté » déclare **en propre**
  ou **via une SCI**. Ne jamais présumer `'propre'`. « Acheté » n'est plus
  saisissable (`STATUTS_SAISISSABLES`) : on y entre par
  `bdDemarrerAcquisition()`, et rien n'est écrit avant la confirmation.
- **Frais de constitution de SCI** : seul le premier bien d'une SCI les porte
  (`sfFraisCreationSci`).
- **Prix négocié, puis payé, et date d'achat** (v=133, THO-197 ; Thomas, 26/12 : « Garder les deux prix »). `prix_achat` se
  propose dès que la négociation est ouverte (« Prix négocié »), l'achat le demande (« Prix payé »), prérempli ; dès qu'il
  est dit, il prend la place du prix affiché PARTOUT (`sfPrix()`), et le prix affiché reste lisible sur la fiche.
  `prix_affiche` ne se lit seul que pour dire le prix de l'annonce. La date de l'acte se demande vide, jamais à venir ;
  ce qu'elle change aux chiffres : `suivi.md`. Remis en prospection, un bien perd sa date et garde son prix convenu.
  Les colonnes viennent de `MIGRATION-ACHAT-ET-CHARGES.sql` (joué le 26/12) : sans elles (`sfBiensV133()`), rien ne se propose
  ni ne s'envoie. Garde : `achat-et-charges.test.js`.
- **Biens de test** (v=94) : ils restent dans la LISTE des biens, marqués
  « Test », et sortent de tout ce qui agrège, gère ou déclare — avec leurs
  loyers, charges et locataires, filtrés au chargement. Seul un administrateur
  les réintègre (« Inclure les biens de test », Maintenance) ; un rappel reste
  alors dans le bandeau. Seul un administrateur en fabrique (écran, code, et
  déclencheur `biens_garde_is_test` en base). Une écriture (frais de SCI) ne
  dépend jamais de l'interrupteur. Garde : `biens-test.test.js`.
- **Formulaire d'un bien** (v=95) : l'essentiel d'abord (titre, ville, type,
  surface, prix, loyer, statut, détention), le reste en sections repliables
  qui résument leur contenu. Il ne calcule rien lui-même : sa synthèse passe
  par les fonctions de la fiche. Montants en champ texte au clavier numérique,
  alignés à droite, unité dans le champ. Une seule action principale, en barre
  collante ; quitter une saisie se confirme. Garde : `nouvelle-fiche.test.js`.
- **Comptes rendus de visite** (v=96) : liste, lecture et saisie en PAGES
  (route `compte-rendu`), plus dans `modal-detail`. Une visite d'achat se
  remplit avec la grille validée le 14/10 (le bien, la copropriété, le
  quartier, le verdict), rangée dans `visites.grille` (jsonb) et vidée hors
  visite d'achat. Tant que la colonne n'existe pas (`sfcGrilleDispo`), la
  grille ne s'affiche pas et rien n'est envoyé pour elle. Les comptes rendus
  des biens de test sortent des chiffres ; la note moyenne ne porte que sur les
  visites notées. Un enregistrement ouvre la lecture, « ← » ramène d'où l'on
  venait (fiche sur l'onglet Comptes rendus, Suivi financier, liste).
  **Un seul point d'entrée** (v=98) : la Négociation ne propose plus
  « Visite » (`ACTION_TYPES`) ; une visite tapée dans « Autre… » mène à son
  compte rendu, date et commentaire repris (`sfEstUneVisite`) — refuser laisse
  la fenêtre telle quelle ; son rappel « Rédiger un compte rendu » reprend la
  même saisie (`actVersCompteRendu`). L'onglet de la fiche s'appelle « Comptes rendus »,
  comme le menu. **Revenir sur un onglet, c'est le voir** : après un compte
  rendu ou un échange, la fiche descend jusqu'à sa barre d'onglets quand elle
  est hors de l'écran (`bdVersOnglets`), et l'onglet ouvert est ramené dans la
  barre qui défile. Garde : `comptes-rendus.test.js`.
- **La visite et la fiche se parlent** (v=135, THO-197 ; v=120 pour la classe énergie). La fiche fait foi. La saisie reprend son
  adresse et RAPPELLE, sans les remplir, sa classe énergie, ses travaux et ses charges. À l'enregistrement, ce que la visite vient
  de relever se propose à la fiche ; ce qui l'a déjà été ne se redemande pas ; le bouton « Mettre la fiche à jour » de la lecture
  reste tant qu'un écart existe. ⚠️ Une classe énergie déjà notée ne se remplace jamais d'un geste : on mène à la fiche. La ville se
  retire d'une adresse seulement derrière une virgule ou un code postal (« 12 rue de Lyon », à Lyon). Garde : `deja-su.test.js`.
- **La suite d'un geste** (v=137, THO-197, lot 3). « Offre envoyée » dans un échange propose « 1ère offre - Envoyée », ou « Contre
  offre - Envoyée » après un refus ; « Abandonner » dans une visite propose « Abandonné », et accepté, la fiche ne demande plus rien
  d'autre. Refusé, ou pas encore fait, le geste reste en bouton sur la lecture du compte rendu. À l'achat, « Via une SCI » n'est
  jamais grisé : sans SCI, il la crée ; la mensualité du crédit retenu se prend d'un bouton et s'écrit avec l'achat. La « Source »
  se lit et se corrige sur la fiche. Garde : `suite-du-geste.test.js`, et à l'écran `banc/suite-du-geste.mjs`.
- **L'intermédiaire et l'annuaire** (v=135) : sous « Intermédiaire », vos contacts et vos autres fiches se proposent ; un nom choisi
  remplit le téléphone et le mail vides, un nom inconnu retire ce qui venait du précédent. L'annuaire montre les intermédiaires
  joignables de vos fiches. Même téléphone ou même mail : même personne ; même nom aussi, sauf si les téléphones se contredisent.
- **Saisie assistée** (v=97) : l'assistance ne remplace JAMAIS une saisie —
  elle remplit un champ vide ou propose. Le code postal donne la ville et
  inversement (geo.api.gouv.fr ; un service muet ne bloque personne) ; le titre
  se propose d'après type, ville et surface tant qu'on ne l'a pas écrit ; la
  source se déduit du domaine du lien ; charges de copropriété et taxe foncière
  se saisissent À L'ANNÉE (`annuel: true` dans `SFN_SECTIONS`) et se comptent
  par mois. « Coller l'annonce » lit le texte sur l'appareil (rien n'est envoyé)
  et ne remplit que les champs vides. Garde : `saisie-assistee.test.js`.
- **Frais de notaire et d'agence** (v=114, demande du 23/12) : ceux de l'annonce
  remplissent la fiche. Un prix affiché par une agence COMPREND ses honoraires :
  `biens.frais_agence_inclus` (vrai : lus, jamais ajoutés ; faux ou vide : en plus,
  comme avant — aucun total n'a changé seul), case « Compris dans le prix
  affiché ». Les frais de notaire s'estiment au taux du compte tant que personne
  ne les a dits ; un montant de l'annonce ou saisi se garde quand le prix change ;
  champ vidé : retour à l'estimation. **Type « Maison »** : le nom du bien l'emporte
  sur son nombre de pièces. Les deux arrivent par le même script
  (`MIGRATION-MAISON-ET-FRAIS.sql`, joué le 24/12) : sans lui, rien ne se propose ni
  ne s'envoie (`sfBiensV114()`). Garde : `frais-acquisition.test.js`.
- **Loyer de marché** (v=129, THO-10, arbitrages du 26/12) : une fiche sans loyer en PROPOSE un, d'après la
  Carte des loyers de l'ANIL (`loyers/`, un fichier par département), avec sa fourchette, sa période et la
  mention obligatoire de la source. Ces loyers sont CHARGES COMPRISES et pour un logement loué VIDE : les
  charges se demandent à côté, puis les deux cases se remplissent ; le meublé n'a pas de chiffre, et l'écran
  le dit. ⚠️ **Le prix au m² d'un logement type ne se multiplie pas par une autre surface** (19 % de trop à
  52 m²) : la courbe passe par les chiffres publiés, et un immeuble se compte logement par logement. Sous
  30 annonces, ou si la source se dit peu précise : « à prendre avec prudence ». Les communes à loyers
  plafonnés vivent dans `SF_PLAFOND` (neuf décrets, jusqu'au 24/11/2028 ; une commune peut en sortir avant).
  **Résidence gérée** (v=130, THO-196 : services, étudiante, tourisme, EHPAD) : le loyer y est en général celui du bail
  commercial de l'exploitant. La fiche prévient SANS cacher la proposition. Le titre suffit ; dans le texte, il faut une
  tournure qui désigne le bien (« en résidence étudiante »), jamais « résidence calme » ni « proche d'un EHPAD ». L'annonce ne
  se garde pas : ce qu'elle en dit va dans des Notes vides, où la fiche rouverte le relit.
  Garde : `residence-geree.test.js`.
  L'édition suivante paraît en décembre : la méthode, ses preuves et la marche à suivre sont dans
  `loyers/LISEZMOI.md`. Garde : `loyer-marche.test.js`, et à l'écran `banc/loyer.mjs`.

## Sources uniques

| Règle | Source unique |
|---|---|
| Rédaction d'un cashflow (libellé, valeur, sous-titre) | `sfResumeCashflow()` — fiche et formulaire |
| Champs de la fiche bien (ordre, sections) | `SFN_SECTIONS` ; libellés et types : `TI_BIENS.CHAMPS` |
| Critères de la grille de visite | `SF_GRILLE` ; ce qui entre en base : `sfGrilleNormaliser()` |
| Ligne d'un compte rendu (liste et onglet Comptes rendus de la fiche) | `sfcLigneHtml()` |
| Le prix qui compte (payé, sinon annoncé) · son nom à l'écran · faut-il demander le prix convenu ? | `sfPrix()` · `sfPrixNom()`, `sfPrixConvenuNom()` · `sfPrixConvenuUtile()` |
| Une date d'achat plausible, et son erreur | `sfAchatDateValide()` · `sfAchatDateErreur()` |
| Coût d'un bien, frais compris · frais d'agence qui s'ajoutent au prix | `mfMontantAcquisition()`, seule addition · `sfFraisAgenceEnPlus()` |
| Frais de notaire estimés · sont-ils une estimation ? | `sfNotaireCalcule()` · `sfNotaireAuto()` |
| Loyer de marché : au m² pour une surface · d'un ou de plusieurs logements · ce qui invite à la prudence · dans le formulaire | `sfMarcheM2()` · `sfMarcheCalcul()` · `sfMarchePrudence()` (`SF_MARCHE`) · `sfnMarcheMaj()` |
| Une résidence gérée ? (titre, texte) · ce qu'en dit l'écran, et ses sources | `sfResidenceGeree()` · `sfResidenceHtml()` (`SF_RESIDENCE`) |
| Commune d'une fiche et son code Insee, arrondissements compris · ses loyers sont-ils plafonnés ? | `sfCommuneFiche(cp, ville)` · `sfPlafond(code)` (`SF_PLAFOND`) |
| Montant saisi à l'année, compté par mois | formulaire : `sfnChampAnnuel()`, appliqué dans `getFormData()` · fiche : `ieParAn()`, `sfParAn()` |
| Statut qu'une offre envoyée propose (null : rien à demander) · écrire un statut · le proposer | `sfStatutApresOffre()` · `sfPasserStatut()`, jamais « Acheté » · `sfProposerOffre()`, `sfcAbandonner()` |
| Créer une SCI sans quitter l'achat ni le formulaire · la société que cette fenêtre vient d'écrire, même si son document n'est pas parti | `sfCreerSci(suite)` · `sciCreee` (v=139, `sci-une-fois.test.js`) ; pendant l'enregistrement, sa fenêtre ne se quitte pas : `sciOccupee()` (v=140) |
| Ce que la visite dit et que la fiche ne dit pas · le reporter, d'un accord · une adresse sans sa ville | `sfcEcarts()` · `sfcReporter()` · `sfcRue()` |
| Les intermédiaires de vos fiches, et leur contact · est-ce la même personne ? · les proposer sous un champ | `sfIntermediaires()` · `sfMemeContact()` · `sfInterProposer()` |

## Pièges

- **Un champ absent de `TI_BIENS.CHAMPS` affichait son nom interne** (« DETENTION »,
  vu par Thomas) : `sfnChamp` lit le registre, puis le `lab` de `SFN_SECTIONS` (v=116).
