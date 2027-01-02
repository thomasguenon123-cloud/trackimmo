# Documents du bail, logement, immeuble

> À lire avant de toucher à : un courrier, un document archivé, le bail, l'état des lieux, un logement, un immeuble, le départ d'un locataire.
> Dans le code : `sfCourrier*`, `sfMentions*`, `sfBailleur*`, `sfArchiver*`, `sfDoc*`, `sfConge*`, `sfSortie*`, `sfDepot*`, `sfBail*`, `sfLoc*`, `loc*`, `sfFenetreBail*`, `docs/textes-officiels/`.
> Voir aussi : `loyers.md`, `droit.md`, `serveur.md`. Règles communes : `CLAUDE.md`. ⚠️ Ce fichier est public.

## Règles

- **Archive des documents du bail** (v=126, THO-181) : table `documents_bail`, fichiers dans l'espace
  privé `locataires-documents`, sous `<compte>/<document>/`, nom neutre. **La ligne d'abord, avec son
  chemin choisi d'avance, puis le fichier** ; l'envoi échoue, la ligne repart. Empreinte vérifiée avant
  de remettre un PDF. En base, seuls bougent l'exemplaire signé et sa date ; une seule quittance par
  locataire et par période (`23505` : ouvrir celle qui existe). Le document se tire de `valeurs`, et de
  rien d'autre.
- **Documents du bail** (demande du 25/12, THO-180 ; cadrage dans Linear ; restent le bail et l'état
  des lieux ; signature sur papier, puis scan) : ⚠️ **Un texte légal se COPIE, il ne s'écrit jamais** : les
  textes exacts sont dans `docs/textes-officiels/`, verrouillés par `textes-officiels.test.js`.
  Un bail suit la version en vigueur le jour où il est CONCLU OU RENOUVELÉ (contrat type du
  01/10/2026, notice du 18/10/2026 ; un modèle trouvé sur Internet peut être périmé). Chaque
  règle se vérifie deux fois, dans le texte puis chez service-public ou à l'ANIL. Ce qui manque
  se dit ; un document définitif ne bouge plus ; tout se fabrique sur l'appareil (la brique existe :
  `sfCourrierPdf()`). L'inventaire
  appartient au LOGEMENT, jamais au modèle. Une SCI familiale a un bail vide de trois ans, pas
  six : `mfEcheancesBail` se trompe encore (THO-185).
  **Décidé par Thomas les 25 et 26/12** : le logement, le bail, l'immeuble, puis l'inventaire et l'état des
  lieux (la loi les place à la remise des clés, art. 25-5), le tout après les outils d'achat ; **aucune mention « Projet » sur le PDF**, le rappel se dit à l'écran ;
  la fonction reste réservée à son compte jusqu'à la relecture par une ADIL, qu'il demande lui-même.
  ⚠️ Le contrat type décrit entre crochets la clause de solidarité et les autres motifs de résiliation, il ne
  les rédige pas : leur texte se cherche à une source officielle.
- **Le logement et l'immeuble** (THO-182, THO-186 ; en base depuis le 25/12, aucun écran encore) : Thomas vise
  un immeuble de plusieurs lots. Table `logements` : un appartement en a un, un immeuble en a plusieurs. Ce qui vaut
  pour tout l'immeuble est sur `biens` (`habitat`, `regime_juridique`, `periode_construction`, `parties_communes`,
  `acces_tic`), dit une seule fois. **NULL : pas répondu ; texte vide : « aucun »**, et c'est une réponse. DPE : celui
  du logement dans un immeuble, celui du bien sinon. `locataires.logement_id` suit le bien (changer de bien le
  vide) ; `cotitulaires` : les autres signataires ; `bail` : les réponses en attendant le document.
  ⚠️ **Un bien n'a toujours qu'un loyer par mois** (contrainte UNIQUE, et l'application s'appuie dessus) : plusieurs
  loyers demandent un script ET une version, ensemble. Script et essai : sur la branche de travail, pas encore ici.

- **Un nouveau bail reprend ce qu'on sait** (v=135, THO-197) : le loyer et les charges du dernier bail de ce logement (en cours,
  sinon précédent), sinon ceux de la fiche, le loyer meublé d'« Après impôt » pour un bail meublé. Rien pour un immeuble. ⚠️ Le
  dépôt permis par la loi se PROPOSE, il ne se pose pas : un mois de loyer hors charges en vide (art. 22), deux en meublé (art. 25-6),
  interdit en bail mobilité (art. 25-17). Au-dessus, l'écran le dit pour un NOUVEAU bail seulement : celui d'un bail en cours ne se
  révise pas, même si le loyer a baissé. Garde : `deja-su.test.js`.

- **Un successeur fait sortir l'occupant la VEILLE de son entrée** (v=147, THO-200), pas « aujourd'hui » : saisi en retard, il laissait
  deux baux se chevaucher, et ses premiers loyers au nom de l'ancien. La question dit que ses loyers d'après passent au nouveau bail ;
  une date de sortie déjà posée ne change pas ; entré avant l'occupant, c'est refusé. ⚠️ L'ordre : sa fiche, ses loyers, puis la
  MÉMOIRE, puis le nouveau. Une coupure laisse l'ancien « en place » à l'écran, et un second appui reprend tout.
- **Changer de logement garde les dettes de l'ancien** (v=147) : le mois du départ est une part du loyer qu'il payait LÀ-BAS, lu sur la ligne
  entière la plus proche, écartées comprises ; aucune : rien ne se calcule, et l'écran le dit. Les mois d'après s'écartent, et un
  déménagement enregistré d'avance inscrit ceux jusqu'à la veille. ⚠️ **La fiche oublie l'ancien bail** : au changement de bien, les loyers
  qu'il ne couvrait pas reçoivent la marque « Hors du bail » dans leur note, et le mois d'un congé « Fin du bail ». Elles ne comptent plus
  s'il revient dans ce logement.
- **Un congé n'efface plus les loyers d'après** (v=147) : il les écarte, comme la fiche, par les mêmes fonctions. Annulé, ils reviennent.
- **Annuler un départ depuis la fiche fait ce que fait « Annuler le congé »** (v=147) : la date de sortie se vide sous les yeux, une phrase
  le dit, revenir au départ la remet, une date retapée se garde. À l'achat, un locataire en préavis AILLEURS perd ce départ-là ;
  depuis la fiche, une sortie d'avant l'entrée est refusée.
- **Le dépôt se rend en sachant ce qui reste dû** (v=147) : la fenêtre et « Baux qui se terminent » le disent, avec les mots de l'alerte.
  La retenue ne se remplit jamais seule. Un préavis ne le redit pas : « restent à encaisser » compte déjà ses arriérés.
- **Supprimer un locataire garde l'encaissé et l'échu, sans son nom** (v=147), et retire, avant sa fiche, ses loyers à venir et ceux que son
  bail ne couvrait plus. La question dit la somme qu'il doit encore, et conseille « Sorti ». Garde de ces règles : `gestes-locataires.test.js`, et à l'écran `banc/gestes-locataires.mjs`.

## Sources uniques

| Règle | Source unique |
|---|---|
| Loyer et charges d'un nouveau bail, et d'où ils viennent · dépôt de garantie permis par la loi | `sfLoyerAttendu()` · `sfDepotMax()` (`SF_DEPOT`) |
| Un courrier : son contenu (révision, quittance) · en texte · à l'écran · en PDF · au nom de qui, en lignes | `sfLettreRevision()`, `sfQuittanceDocument()` · `sfCourrierTexte()` · `sfCourrierHtml()` · `sfCourrierPdf()` · `sfBailleur(bien, sci)`, `sfBailleurLignes()` |
| Ce qu'un courrier demande aux fiches (adresses, SIREN, greffe) : ce qui manque · le formulaire · l'écrire · bailleur inconnu | `sfMentions()` · `sfMentionsHtml()` · `sfMentionsEnregistrer()` · `sfSansBailleur()` |
| Adresse d'un logement en lignes · SIREN d'une société · nom d'un PDF remis · somme en toutes lettres · « d'avril 2026 » | `sfAdresseLogement()` · `sfSiren()` · `sfNomPdf()` · `sfSommeEnLettres()` · `sfDeMois()` |
| Archiver un document du bail · relire son PDF, vérifié · préparer un exemplaire signé · ses fichiers avant de supprimer un locataire | `sfArchiver()` · `sfDocLirePdf()` · `sfDocSigne()` · `sfDocFichiers()`, appelée par `sfSupprimerLocataires()` |
| La fenêtre d'un acte du bail (dessiner, fermer) · aller compléter la fiche d'un locataire, et revenir | `sfFenetreBail()`, `sfFenetreBailFermer()` · `sfAllerLocataire(locId, champ, vers)` |
| Texte exact d'un contrat type, de la notice, d'un article du bail | `docs/textes-officiels/` — jamais de mémoire |
| Ce que deviennent les loyers de celui qui part, avant de répondre · des loyers échus vont se taire · la phrase d'après | `sfSuccessionDite()` · `sfDemanderLoyersTus()` · `sfSuivisDits()` |
| Dates d'un départ (congé, préavis, clés, dépôt) : les saisir · un jour qui existe, dans une année plausible | `sfBailSaisirDate()` · `sfDateEntre()` |
