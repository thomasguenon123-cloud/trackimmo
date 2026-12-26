# Réviser un loyer, faire une quittance

> À lire avant de toucher à : la révision du loyer, sa lettre, l'indice, une quittance ou un reçu.
> Dans le code : `sfRevision*`, `SF_REVISION*`, `sfReviser*`, `locRevision*`, `sfIndices*`, `sfQuit*`, `SF_QUIT*`, `supabase/functions/indice-loyer/`.
> Voir aussi : `bail.md` pour les courriers et l'archive, `dpe.md`, `droit.md`. Règles communes : `CLAUDE.md`. ⚠️ Ce fichier est public.

## Règles

- **Révision du loyer, la règle** (v=122 et v=123, THO-12) : une fois
  par an, au jour convenu au bail (qui peut tomber avant un an) ou à son anniversaire ; un an
  pour la demander, rien en arrière ; l'écrire avant la date est permis, la hausse attend la
  date. ⚠️ **L'indice est celui ÉCRIT AU BAIL, avancé d'un an à chaque révision** : ni
  « l'année de la révision », ni le dernier paru (exemple officiel : révision du 1er janvier
  2027 sur le T2 2026). Une demande tardive n'en change pas, une révision perdue ne se rattrape
  pas. F et G refusés pour tous les baux. ⚠️ **Un logement classé F ou G PENDANT ce bail reste
  bloqué, même sorti de ces classes**, jusqu'à un renouvellement SIGNÉ (ministère du Logement,
  question 12551, 11/08/2026) : `sfRevisionPassoire()` dit quand le demander au bailleur.
  **DPE périmé : refusé** (Thomas, 25/12, « si c'est une obligation légale » : la loi ne parle
  pas de validité, l'ANIL et le ministère exigent un DPE valide pour justifier la classe).
  Chaque entrée de `revisions` porte `date_revision` (la date visée, « AAAA-MM-JJ »),
  `premier_mois`, `loyer_avant`, `passoire` et `dpe: { numero, classe }` ; et, pour répondre à
  une contestation pendant trois ans, `demande`, `enregistree_le`, `loyer_apres`, `loyer_max`,
  `charges` et les deux indices avec leur parution. Garde : `revision-loyer.test.js`. **Dans la fiche du locataire** (v=124) : ce que dit le
  BAIL et rien d'autre (la clause, son indice, sa date si elle n'est pas l'anniversaire). Une
  clause n'est jamais présumée ; la liste des indices suit la date d'entrée et ne propose que
  ceux que la règle accepte ; `revisions` ne part jamais de cette fiche. Garde :
  `revision-fiche.test.js`, et au clavier `banc/revision.mjs`.
- **Réviser le loyer : fenêtre, rappels, lettre** (v=125, THO-12), sur le patron du congé :
  la fenêtre collecte, « Enregistrer la révision » écrit d'un bloc. Ce que Stonefolio ne peut pas
  savoir se demande AVANT tout montant (classé F ou G pendant ce bail, non soumis au DPE, déjà
  révisé ailleurs). Jamais au-dessus du plafond ; chaque refus dit sa raison, sa source et où y
  répondre. **Un loyer encaissé, ou à un autre montant que celui du bail, est signalé, jamais
  touché.** Deux tables sans transaction : à la hausse le bail d'abord, à la baisse les loyers
  d'abord ; une coupure laisse des loyers trop bas, jamais trop hauts, et la fenêtre propose de
  finir. Renoncer, ou « déjà révisé ailleurs », se note (`sans_hausse`) et arrête le rappel.
  ⚠️ Sans la fonction `indice-loyer` (en service depuis le 25/12), la fenêtre dit que l'indice n'a
  pas pu être lu et ne calcule rien : lire ses journaux avant le code. **La lettre** se tire de la révision
  ENREGISTRÉE : un seul contenu, un texte à copier et un PDF à signer. Elle n'affirme que ce que
  les fiches savent ; elle ne s'antidate pas (elle porte le jour de l'enregistrement, et rappelle
  une demande plus ancienne) ; le bailleur ne se suppose pas. Les adresses se demandent une fois et
  s'écrivent là où elles vivent. Un courrier de société, récépissé compris, porte son SIREN, son siège
  et « RCS » suivi de la ville du greffe (code de commerce, R123-237) : ils se demandent avec les
  adresses (`sci.greffe_ville`, v=126). Gardes : `revision-fenetre.test.js`, `revision-rappels.test.js`,
  `revision-lettre.test.js`, et à l'écran `banc/reviser.mjs`, qui relit le vrai PDF.
- **Quittances** (v=126, THO-13) : bouton « Quittances » sur la carte du locataire, « Quittance »
  dans l'encaissement d'un mois payé. **Les montants reçus décident, jamais le libellé** : quittance
  si loyer ET charges sont entièrement reçus, sinon un reçu ; ce qui manque au pointage se pointe
  par-dessus la fenêtre, qui revient sur ce mois. ⚠️ **Un mois ne garde qu'une somme CUMULÉE et une
  date, celle du dernier versement** : le document dit « à ce jour », « dernier paiement », et un reçu
  annule les précédents (300 € puis 400 € se liraient 700 €). Un reçu dit « reste à recevoir », jamais
  « dû » : l'aide d'un mois peut arriver après lui, et le locataire ne la doit pas. **Un loyer pointé d'un geste porte la date
  du geste**, pas celle du paiement : « Corriger ce pointage » est à côté de la date, et corriger garde
  les réponses déjà données. ⚠️ **Deux choses se demandent avant le document** :
  une aide au logement versée directement au bailleur (elle se déduit et se dit, CCH L832-2 et
  L842-1 ; la somme écrite est celle que le locataire a versée LUI-MÊME) et un logement conventionné
  (loyer maximal et accessoire, D321-28). **Une réponse reprise de la dernière quittance le dit à
  l'écran, avec son mois, et se change** (v=127, THO-190, Thomas : « Oui, retenir mon Non »). Pour
  l'aide, seul un « Non » se reprend : un « Oui » se redemande chaque mois, avec son montant ; un reçu,
  et la quittance d'un mois qui en a eu un, redemandent aussi (l'argent qui manquait peut être l'aide).
  Sans demande du bailleur, l'aide va au locataire (L842-1, D832-2) ; impayés, surendettement ou dix
  logements conventionnés peuvent y déroger : l'écran le dit, il n'écrit jamais « toujours ».
  Les mots sont ceux du modèle de l'ANIL ; le reçu cite l'article 21. Elle vaut pour un bail vide,
  meublé ou mobilité : ni saisonnier, ni parking seul. Pas distingués, et l'écran le dit : l'assurance
  prise pour le locataire (art. 7), la contribution aux économies d'énergie (art. 23-1). Une aide qui
  couvre tout : aucun document. **Enregistrée, elle ne bouge plus** : on la supprime et on la refait ;
  un pointage modifié ensuite se signale. « Signé » seulement avec l'exemplaire signé. E-mail
  seulement avec l'accord exprès du locataire (`locataires.quittance_email_le`) ; sur un ordinateur, un
  lien `mailto:` ne joint rien, et l'écran le dit avant. Un mois que deux
  locataires se partagent ne s'attribue pas (THO-186), ni un loyer sans nom (locataire supprimé) sur un mois
  que ce bail ne couvre pas en entier ; les mois du locataire précédent n'apparaissent pas. Gardes : `quittance.test.js`,
  `quittance-document.test.js`, `quittance-fenetre.test.js`, et à l'écran `banc/quittance.mjs`.

## Sources uniques

| Règle | Source unique |
|---|---|
| Révision d'un loyer : possible ou refusée, et jusqu'à combien · laquelle demander, et quand · classé F ou G pendant ce bail ? | `sfRevisionCalcul()` (`SF_REVISION`) · `sfRevisionVisee()` · `sfRevisionPassoire()` |
| Révision : ce que la fenêtre montre et écrit · ce qu'elle change aux loyers inscrits · faut-il la rappeler (accueil, carte, échéancier) · dernier loyer convenu, dans cette fenêtre seulement | `sfReviserPlan()` · `sfRevisionReprise()` · `sfRevisionRappel()` · `sfLoyerConvenu()` |
| Indice de référence des loyers (Insee) : lu · vérifié | `sfIndicesLoyer()` · `sfIndicesValides()` |
| Quittance ou reçu : ce qu'un mois permet · avec les réponses de l'écran · ce que l'archive garde · vaut-elle pour ce bail ? | `sfQuittanceCalcul()` (`SF_QUITTANCE`) · `sfQuittanceComplete()` · `sfQuittanceValeurs()` · `sfQuitCadre()` |
| Ouvrir les quittances d'un locataire, sur un mois ou non · ses mois et leurs documents · le « Non » à l'aide se reprend-il, et de quel mois | `sfQuitDemarrer(locId, { cle: '2026-11' })` · `sfQuitMois()` · `sfQuitSansAide()` |
| Révision, ce que dit le bail : indices possibles d'après la date d'entrée · « 2e trimestre 2025 » · la saisie → ses quatre colonnes, ou son erreur | `sfRevisionTrimestres()` · `sfTrimestreLong()` · `sfRevisionSaisie()` |

## Pièges

- **`allSCI` n'est remplie que par certaines pages** (v=125) : ailleurs elle est vide, et une SCI
  paraît absente. Une fenêtre qui en a besoin la lit en base, avec le bien (`sfReviserDemarrer`).
