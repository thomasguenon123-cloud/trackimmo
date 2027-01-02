# Les données, de la saisie à l'écran

> À lire avant de toucher à : un champ qu'on ajoute ou qu'on retire, un formulaire qui s'ouvre depuis une fiche, une donnée affichée à deux endroits, la fin d'un parcours.
> Dans le code : `getFormData*`, `getLocataire*`, `saveLocataire*`, `openLocataire*`, `saveContact*`, `openContact*`, `saveEcheance*`, `openEcheance*`, `toggleEcheance*`, `saveSCI*`, `openSCI*`, `saveVisite*`, `saveSim*`, `mfSaveCharge*`, `mfOpenCharge*`, `sfReprendre*`, `sfFaireSienne*`, `sfCreerSci*`, `sfStatut*`, `sfPasserStatut*`, `sfProposerOffre*`, `test/carte-donnees.test.js`, `test/deja-su.test.js`.
> Voir aussi : la fiche du sujet, `interface.md`, `pages.md`. Règles communes : `CLAUDE.md`. ⚠️ Ce fichier est public.

## Règles

Consigne de Thomas (26/12, THO-197) : que la donnée « soit pertinente et navigue intelligemment […] où elle est attendue », et
que les erreurs trouvées par le crible ne se refassent pas. Chaque règle vient d'un défaut constaté à l'écran ce jour-là.

- **Une donnée demandée a un lecteur.** Avant d'ajouter un champ, nommer l'écran, le calcul ou le document qui s'en sert. Sinon, ne
  pas le demander. Trouvé : sept champs du locataire (garant, employeur…) que rien ne relit. Thomas les garde (26/12) :
  « facultatives et repliées », dans le « Dossier du candidat » de sa fenêtre, rien d'effacé. Garde : `carte-donnees.test.js`, où
  chaque champ enregistré nomme son lecteur ; sa liste de dettes ne fait que raccourcir.
- **Un choix proposé agit.** Un réglage qui ne change rien ment, et peut fausser un chiffre. Trouvé : une charge « Mensuelle »
  comptée une seule fois (corrigé en v=133), un « Rappel » jamais lu, une échéance « Annuelle » sans suivante (v=132).
- **Un choix proposé est un choix que la base accepte.** Trouvé le 26/12 : trois types d'échéance sur six, refusés à l'enregistrement
  depuis toujours. Le banc et les tests, sur une fausse base, n'en voyaient rien. Lire les contraintes `CHECK` en base, et tenir la
  liste `BASE` de `donnees-qui-suivent.test.js`.
- **Se mettre à la place d'un investisseur qui débute** (Thomas, 26/12, « pour chaque action et dev ») : avant de choisir une structure,
  dérouler ce qu'il vit (l'appel de charges, la taxe d'octobre, le prix négocié) et prendre ce qui lui évite une manipulation ET un
  chiffre faux. Une décision de ce genre se prend, s'explique et se note ; elle ne lui revient que si deux réponses se valent.
- **Un formulaire part de ce qu'on sait déjà.** Ouvert depuis un bien, un locataire ou une SCI, il en reprend les valeurs, dit d'où
  elles viennent, et les laisse modifiables. Il ne remplace jamais une saisie. Trouvé : le loyer et les charges de la fiche
  redemandés pour le locataire ; l'adresse, le DPE et les travaux redemandés pour une visite. Corrigé en v=135 par UN mécanisme :
  `sfReprendre(id, valeur, origine)` remplit un champ vide ou encore proposé, écrit l'origine dans `#<id>-dit`, et la première
  frappe la fait sienne. Choisir le bien dans une liste vaut venir de sa fiche : le même appel, au `change`.
- **Reprendre, rappeler ou proposer : trois gestes, selon la donnée.** Une donnée CONNUE se reprend dans le champ (l'adresse, le
  loyer de la fiche). Un CONSTAT se rappelle à côté du champ vide (les travaux, pendant une visite) : rempli d'avance, il passerait
  pour vérifié. Un montant qui ENGAGE se propose avec un bouton (une charge réelle, qui entre dans la déclaration ; un dépôt de
  garantie). Jamais à l'ouverture d'une fiche existante : l'enregistrer pour un téléphone y écrirait ce que personne n'a dit.
- **Une donnée relevée ailleurs remonte.** Ce qui s'apprend sur place se PROPOSE à la fiche, sans rien remplacer d'un geste
  (`sfcReporter()`, v=135 : une information seule en une phrase, plusieurs en liste, l'ancienne valeur montrée, chacune décochable).
- **Une donnée qui se déduit ne se garde pas** (v=135). L'apport est le coût moins le montant emprunté (`sfSimApport()`) : enregistré à
  part, il ne s'accorderait plus avec eux au premier prix négocié. Avant de demander une colonne, chercher si deux nombres la donnent déjà.
- **Montrer plutôt que recopier** (v=135). L'annuaire montre les agences des fiches sans créer de contact (`sfIntermediaires()`) :
  une copie en base vieillirait seule.
- **Le réel prend la place de l'estimé dès qu'il existe**, et une seule fonction le dit. Trouvé : un loyer de bail connu, et le
  comparateur qui gardait le loyer estimé (v=132, `sfLoyerDuBail()`) ; un prix négocié que l'achat ne demandait pas
  (v=133, `sfPrix()`).
- **Un écart signalé vient avec le bouton qui le corrige.** Trouvé : deux mensualités comparées à l'achat, sans rien à toucher.
  Corrigé en v=137 : le bouton NOTE le choix, qui s'écrit avec l'achat ; la fenêtre n'écrit rien avant sa confirmation.
- **Un parcours commencé ne se perd pas.** S'il manque quelque chose (une SCI, une adresse), on va le créer et on revient où l'on en
  était, saisies comprises (le modèle : `sfAllerLocataire()`). Trouvé : « En créer une » abandonnait l'achat.
  Depuis la v=137, `sfCreerSci(suite)` ouvre la fenêtre de la SCI PAR-DESSUS ce qu'on faisait et rend son identifiant.
- **Un geste qui change la situation propose la suite.** « Abandonner » dans une visite, « Offre envoyée » dans un échange : le
  statut du bien se propose, il ne se devine pas et ne se ressaisit pas. Il ne se propose que s'il change quelque chose, et une seule
  fois ; une intention (« Faire une offre ») ne pose pas de question : elle laisse un bouton sur la lecture, pour le jour venu (v=137).
- **Deux écrans qui se suivent disent la même chose.** Si l'un annonce que la date et le loyer suffisent, le choix par défaut du
  suivant ne peut pas l'empêcher. Trouvé : un locataire laissé « Candidat », et aucun loyer créé, sans un mot.
  Depuis la v=132 le statut suit la saisie (bien et date d'entrée : « Actif »), l'écran le dit, et un statut CHOISI ne bouge plus.
- **Une donnée se saisit partout dans la même unité.** Trouvé : la copropriété par an dans le formulaire, par mois sur la fiche.
  Depuis la v=137, l'année se touche et se lit partout ; la fiche montre à côté la part du mois, qui, elle, ne se touche pas.
- **Une donnée qui finit met de côté ce qu'elle avait fait naître, elle ne l'efface pas** (v=147). Trouvé : un bail se terminait, ses
  loyers à venir restaient, et barraient la route à ceux du suivant. Effacés, une date corrigée ne les rendait plus. Pour chaque geste
  qui ferme ou déplace, suivre ce qui a été créé d'avance : il s'écarte, et revient si l'on se ravise.
- **Un état se déduit des données, jamais de l'ordre des gestes** (v=147). Le même résultat par un autre chemin doit donner la même base.
- **Une valeur qui manque n'est pas zéro** (v=147). Trouvé : un loyer oublié donnait onze mois « payés » à 0 €. On n'écrit rien tant qu'on
  ne sait pas, et l'écran demande ce qui manque.
- **Une date technique n'est pas un fait.** `created_at` dit quand une ligne est née dans Stonefolio, rien d'autre. Trouvé : le
  dossier banque l'écrivait comme date de création de la société.
- **Une modification n'emporte que ce qu'on a changé.** Trouvé : ajouter une note à une échéance faite la remettait « à faire »,
  parce que l'ajout et la modification partageaient le même lot de valeurs.

Corrigé en v=132 et v=133 (lot 1) : `donnees-qui-suivent.test.js`, `achat-et-charges.test.js`, et à l'écran `banc/suite.mjs` ;
en v=135 (lot 2) : `deja-su.test.js`, et à l'écran `banc/deja-su.mjs`. en v=137 (lot 3) : `suite-du-geste.test.js`, et à l'écran
`banc/suite-du-geste.mjs`. Tous les constats du 26/12 sont corrigés. Le 27/12, un premier
regard sur les GESTES en a donné neuf autres, sur les loyers : huit corrigés en v=144, le
27 en v=145 (`gestes-loyers.test.js`, `suivi.md`, THO-199). Les cinq des locataires, 32 à 36, en v=147
(`gestes-locataires.test.js`, `suivi.md` et `bail.md`, THO-200). Restent les gestes sur les biens et les
bilans : `node banc/essais/qui-ecrit.mjs` dit qui écrit quoi.

## Avant de livrer un écran

Le jouer sur une base qui garde ce qu'on écrit (`vivante`, au banc), et répondre à cinq questions :

1. Chaque champ : qui le lit ? Et si je le laisse vide, qu'est-ce qui manque, et où ?
2. Chaque champ vide : une autre fiche connaît-elle déjà la réponse ?
3. Chaque choix : que se passe-t-il de différent, option par option ?
4. Après l'enregistrement : que dit l'écran, et quelle est la suite ?
5. Chaque chiffre affiché ailleurs à partir de cette donnée : a-t-il changé ?

## Pièges

- **Un nom de champ ne dit pas qui le lit** : `employeur` est lu dans le dossier banque, mais c'est celui d'un associé. Suivre la
  donnée jusqu'à l'écran, pas seulement chercher le mot.
- **« Personne ne lit ce champ » se vérifie aussi** : le loyer après travaux semblait inutile, il sert au cashflow après travaux.
- **Une fenêtre fermée pendant son envoi laisse sa liste à la suivante** (v=140, trouvé en relisant la v=139) : `saveSCI()` parcourait
  `sciDocsPending`, commune à toutes les ouvertures ; le document d'une seconde société partait dans le dossier de la première. Tant
  que l'enregistrement court, la fenêtre ne se quitte pas, et elle le dit.
