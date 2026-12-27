# Écrans et mise en page

> À lire avant de toucher à : un écran, une fenêtre, un champ, une aide « ? », une feuille CSS.
> Dans le code : `sfAide*`, `sfLex*`, `sfBulle*`, `sfSelect*`, `sfConfirmer*`, `sfAmener*`, `sfOnglet*`, `sfKpi*`, `sfAbsent*`, `tokens.css`, `components.css`, `styles.css`, `financier.css`, `tactile.css`.
> Voir aussi : `pages.md`. Règles communes : `CLAUDE.md`. ⚠️ Ce fichier est public.

## Règles

- **Sur téléphone, ce qu'on choisit s'affiche** (v=98) : ce qui s'ouvre sous
  ce qui l'a fait choisir (onglets de la fiche, section des Paramètres sous
  leur sommaire) est amené à l'écran par `sfAmenerDansLeChamp()` ; une barre
  d'onglets qui défile en largeur garde l'onglet ouvert visible
  (`sfOngletDansLeChamp()`). Sur grand écran, rien ne bouge. Dans une fenêtre qui défile, on montre d'un minimum de
  mouvement, sans cacher le choix qu'on vient de faire (`bdAcqMontrer()`, v=140, gardé par `banc/achat-loue.mjs`).
- **Chiffres clés sur téléphone** (v=99) : deux colonnes sous 560 px
  (`.sff-kpis`, `.sfb-kpis`, `.mfx-kpis`, `.acc-kpis`), le dernier impair sur
  toute la largeur. Garde : `mise-en-page.test.js`.
- **Les aides « ? »** (v=100, arbitrage du 16/10) : l'interface reste épurée.
  Derrière un « ? » (`sfAide(html, sujet, id)`), les EXPLICATIONS : pourquoi un
  chiffre manque, ce qu'il couvre, à quoi sert une page, un champ, une section,
  l'explication d'un état vide. Restent VISIBLES : les chiffres, leur unité ou
  leur période quand elle en change le sens (« par mois », « assurance
  comprise », « frais et travaux compris »), les données (ville, surface,
  dates, « sur 6 200 € dus »), les jugements qui doublent une couleur (« en
  dessous de votre seuil »), les sources citées (mention en italique), les
  messages d'erreur et les retours d'action. Le sous-titre descriptif d'une
  page passe derrière un « ? » accolé au titre ; les actions rapides de
  l'accueil n'ont plus de sous-ligne. ⚠️ Un « ? » ne vit JAMAIS dans un
  `<button>`, un lien, un `<label>` ou un `<summary>` : à côté du libellé, dans
  `.sf-tete`. Dans un chiffre clé, il se tient en haut à droite de la carte.
  Une aide de champ garde son id (`aria-describedby`). Échap referme la bulle.
  Une information qui évite une erreur de saisie va dans le LIBELLÉ lui-même
  (« Date de sortie · dernier jour du bail »). Garde : `aides.test.js`.
- **Choix segmenté** : `.sf-choix` (components.css) — des boutons
  `aria-pressed` pour quelques valeurs visibles ; toucher le choix retenu le
  retire. Le choix retenu se dit par la bordure, le fond ET une pastille.
- **Confirmation** : `sfConfirmer({...})`, jamais `confirm()` natif (garde
  `impasses.test.js`). Elle a sa propre fenêtre, au-dessus de tout
  (`--sf-z-confirm`). ⚠️ son `question` est échappé, son `detail` ne l'est PAS.
  Sur un acte destructeur (`danger: true`), le focus va à « Annuler ». Un acte
  IRRÉVERSIBLE ajoute `saisie: { attendu, libelle }` : le bouton reste fermé
  tant que le texte attendu n'est pas tapé (v=102).
- **Ligne à pastille** (numéro ou icône + titre, `.acc-pas`, `.sf-alert`) :
  centrée (`align-items: center`). Depuis que l'explication passe derrière le
  « ? », un titre est souvent seul : aligné en haut, il restait 4 à 8 px
  au-dessus du centre de sa pastille (capture du 17/10). Mesuré sur 56 écrans
  par la sonde d'alignement du banc ; garde `mise-en-page.test.js`.
- **Écran tactile** : un `title` ne s'affiche jamais au doigt. Toucher un
  élément NON interactif titré l'affiche dans une bulle (`sfBulleCible`) ; une
  information indispensable doit rester visible, pas seulement titrée.
- **Pas d'entrée « Bientôt »** : une section non construite n'est pas affichée
  (`sfParamPropose`) ; elle réapparaît quand son statut passe à `'ready'`.
- **Laisser de l'air** (v=104, demande du 18/10) : cinq distances dans
  `tokens.css`, qui grandissent avec l'écran — `--sf-rythme-section` (entre
  sections titrées, 36-56 px), `--sf-rythme-bloc` (entre cartes, empilées ou
  voisines, 20-28 px), `--sf-rythme-titre` (titre → contenu), `--sf-pad-carte`
  (intérieur d'une carte, d'un chiffre clé), `--sf-pad-ligne-y/x` (une ligne
  de liste). Un bloc qui structure une page les emploie, jamais une distance
  brute. Mesuré au banc (sonde d'espacement, 55 écrans) : lignes 12 → 15,5 px,
  cartes voisines 12 → 23 px, hauteur des pages + 4 à 7 %. Garde :
  `mise-en-page.test.js`.
- **Une valeur absente se dit, calmement** (v=104) : dans un chiffre clé, une
  PASTILLE « Non disponible » (dessin des pastilles de statut, 12 px, centrée
  sur la ligne qu'occuperait le chiffre grâce à `--sf-v-taille`), par UNE règle
  commune en fin de styles.css, à double classe, APRÈS les tailles qu'elle doit
  battre ; dans une ligne de détail, `sfAbsent()` (texte calme, police de
  l'interface). « Non disponible » toujours avec sa majuscule en valeur.
  Garde : `mise-en-page.test.js`, `aides.test.js`.
- **Chasse fixe et milliers** (v=104) : toute règle en `--sf-font-num` pose
  `word-spacing:var(--sf-num-espace)` (-0,3 em) — l'espace U+00A0 y valait la
  largeur d'un chiffre (« 168  000 € ») — et seulement elle : ailleurs, il
  écrase les espaces. Un sous-titre en texte (« 5 fiches sur 5 », « d'ici
  le… ») est en police d'interface, sans `sf-num`. Garde : `typographie.test.js`.
- **L'action principale vit dans l'en-tête de la page** (Mes biens « Ajouter
  un bien », v=104, comme Simulations et Comptes rendus) : en fin de barre
  d'outils, elle tombait seule sur une seconde ligne.
- **Chiffres clés sans case vide** (v=103) : `.acc-kpis`, `.sfb-kpis`,
  `.sff-kpis`, `.mfx-kpis` se règlent sur leur NOMBRE (`:has`) : 4 → deux par
  deux puis une ligne dès 900 px ; 5 → « 3 + 2 » puis une ligne dès 1 180 px.
  Vérifié par la sonde des grilles du banc (58 écrans, 15 largeurs).

## Sources uniques

| Règle | Source unique |
|---|---|
| Couleur pour Chart.js | `sfToken()` (un canvas ne lit pas `var()`) |
| Amener à l'écran ce qu'on vient d'ouvrir (téléphone) | `sfAmenerDansLeChamp()` · onglet ouvert dans sa barre : `sfOngletDansLeChamp()` |
| Distances de mise en page | `--sf-rythme-section`, `--sf-rythme-bloc`, `--sf-rythme-titre`, `--sf-pad-carte`, `--sf-pad-ligne-y/x` (tokens.css) |
| Espace des milliers en chasse fixe | `--sf-num-espace` (tokens.css), posé avec chaque `--sf-font-num` |

## Pièges

- **Retirer une ligne d'une liste de sélecteurs CSS peut emporter sa
  déclaration** (v=103) : la liste restante se recolle EN SILENCE à la règle
  suivante — le « ? » des états vides a pris la taille d'un titre de page. Et
  un bloc sans sélecteur (`{display:flex…}`) traînait depuis des mois. Garde :
  `mise-en-page.test.js` (liste interrompue, bloc sans sélecteur).
- **Un astérisque collé à une barre oblique FERME un commentaire** (CSS comme
  JS) : un commentaire de styles.css énumérait des classes à joker
  (`.bd-step` + astérisque + barre + `.bd-link`) ; la suite, lue comme du CSS,
  s'est collée au sélecteur de `.bd-link{…}`, qui a disparu en entier — depuis
  des mois, jusqu'à ce qu'esbuild le signale à la première publication
  construite (v=104). Le même piège a fermé deux commentaires en l'écrivant.
  Garde : `mise-en-page.test.js` (tout « fin de commentaire » ferme un
  commentaire ouvert).
- **Une règle de taille plus loin dans la feuille écrase un modificateur**
  (v=104) : les règles `--none` (16 px) de chaque famille perdaient contre les
  tailles de la v=100, posées plus bas à précision égale — « non disponible »
  s'affichait à 30-42 px. Un modificateur qui doit gagner se place APRÈS, ou
  porte une classe de plus ; le vérifier dans un vrai navigateur.
- **`word-spacing` négatif hors chasse fixe efface les espaces** (« 5fichessur5 »,
  v=104, une classe `sf-num` restée sur un texte passé en police d'interface).
- **`auto-fit` ne regarde pas combien d'éléments porte la grille** : 4 chiffres
  tombent en « 3 + 1 » et la case vide laisse voir le fond des séparateurs.
  Régler par le nombre (`:has(> :nth-child(4):last-child)`) ; une annulation
  doit avoir la même précision que ce qu'elle annule (`> :nth-child(n)`, pas
  `> *`).
- **Un pixel de texte qui dépasse sa cellule fait défiler un tableau** : sous
  Windows, une barre de défilement apparaît pour un pixel. `overflow-x:clip`
  sur la cellule (pas `hidden`, qui en ferait un conteneur de défilement).
- **Un champ de date annonce l'an 2 pendant qu'on tape 2026** (v=117) : `change` part à
  chaque chiffre dès que la date est valide (`0002-05-01`, `0020-…`, `0202-…`), et la valeur
  se VIDE quand on efface une case (`validity.badInput`). Enregistrer ou redessiner à
  chaque `change` rendait la date impossible à taper. N'enregistrer qu'une date complète et
  plausible, dire l'erreur au `blur`, ne pas redessiner le champ (`sfPretSaisirEcheance`).
  Et `new Date(2, 4, 1)` vaut 1902 : comparer la date relue à la chaîne saisie.
  Dans une fenêtre dont le reste dépend de la date (congé, sortie, dépôt, v=119) :
  redessiner AUTOUR du champ (`sfRedessinerAutour`), et ne garder AUCUNE date tant qu'elle
  est incomplète — la précédente partirait en base sans être à l'écran.
- **`.sf-pick`** déplace le `<select>` 30 ms après son insertion → focus perdu
  sans `blur`. Créer un select pour interagir ⇒ `sfSelectHabillerMaintenant()`.
  Son panneau est téléporté dans `<body>` : tout garde global teste
  `.sf-pick, .sf-pick__panel`. Tester sur une liste qui **défile**.
- Migration emoji → SVG : `textContent` affiche le SVG en toutes lettres ; une
  `<option>` n'accepte que du texte ; certaines chaînes ne sont pas des gabarits.
- `roleColors` reste en hexadécimal 6 chiffres (`${couleur}22`).
- `.sff-line` fait **5 colonnes** dans `styles.css` : surcharger, jamais
  réutiliser tel quel. Toujours `minmax(0,1fr)`, jamais `1fr` seul.
- **Safari sur iPhone cadre la page sur ce qui DÉPASSE** (v=98) : un seul
  élément plus large que l'écran et toute l'application s'affiche dézoomée,
  serrée à gauche. Trois causes trouvées : une grille en `1fr` nu (un titre
  long élargit sa colonne), des onglets `nowrap` en ligne, et un élément
  `fixed` caché par `opacity:0` + `transform` (sa boîte reste dans la page).
  Donc : `minmax(0,1fr)` partout (garde `mise-en-page.test.js`) ; un élément
  caché se cache par `display:none` ; `html, body{overflow-x:clip}` n'est
  qu'un filet — jamais `hidden`, qui casse le `position:sticky`.
- **Au doigt, AUCUN `<select>` n'est habillé** (`sfAmeliorerSelects` s'arrête
  sous `SF_SEUIL_MOBILE`) : un select sans classe garde le dessin du système,
  clair sur la charte sombre. Toujours une classe (`sf-input sf-select` à
  défaut). Les contrôles natifs suivent le thème par `color-scheme` (tokens.css).
- **Contraste** : `--sf-text-3` retombe sous AA dès qu'il quitte `--sf-bg` →
  `--sf-text-2`. Les `--sf-*-wash` sont en `rgba()` : compositer la pile de fonds.
- **Ordre de chargement CSS** : `components.css` est chargé AVANT `styles.css`.
  À spécificité égale, `styles.css` gagne — une règle `.sf-x` de components.css
  peut perdre contre `.modal-overlay` de styles.css. Vérifier dans un vrai
  navigateur, pas seulement que la règle existe.
- **Une liste habillée s'ouvrait DERRIÈRE la fenêtre** (v=124, en ligne depuis le 15/10 au
  moins) : son panneau, téléporté dans `<body>`, était à 500, les fenêtres du locataire et
  d'une SCI à 2000-2001. Il est à `--sf-z-confirm` moins un. Au doigt, rien ne se voyait (liste
  du système) : une liste s'essaie à la souris, à 1 280 px, dans la fenêtre où elle vit.
- **Plans de superposition** : les fenêtres d'ancienne charte sont à 2000-2001,
  les popups jusqu'à 9999, `modal-detail` à 200. Rien d'interactif ne doit
  s'ouvrir depuis l'une d'elles dans une couche plus basse.
- **Vérifier qu'une classe n'existe pas avant de la créer.** Mesurer la MISE EN
  PAGE (ordonnées, pistes à 0 px), pas seulement le contenu du DOM.
- Jamais de commentaire HTML `<!-- -->` contenant un accent grave dans un gabarit.
- **`type="number"`** refuse « 168 000 » tel qu'une annonce l'écrit et fait
  dépendre la virgule du navigateur ; `parseFloat('168 000')` vaut 168. Champ
  texte + `inputmode="decimal"` + `sfLireNombre()`.
- **`<summary>`** : Safari a longtemps ignoré `display:flex` dessus, et il
  n'admet que du contenu phrasé. Le flex va sur un `<span>` intérieur.
- **`hidden` perd contre une classe qui pose `display`** (`.sff-block`,
  `.form-group`, `.sfn-f`, `.btn-close`…) : ajouter la règle `[hidden]{display:none}`.
- **Une notification recouvre ce qui est dessous** (v=126, en ligne depuis toujours) : sur téléphone,
  le bouton principal d'une fenêtre, et elle avalait la touche pendant trois secondes. Elle ne porte
  que du texte et laisse passer le doigt (garde `tactile.test.js`).
- **Un corps qui défile cache son débordement en largeur** (v=126) : `overflow-y:auto` rend aussi la
  largeur défilante, et le parent mesure 0. Au banc, mesurer `.bd-acq__corps` avec `#detail-content`.
- **Une fenêtre à la hauteur plafonnée, sans défilement propre, laisse son contenu sortir du cadre** (corrigé en v=133 ;
  sur téléphone, le bas d'un formulaire long flottait sur la page). C'est le fond (`.modal-overlay`) qui défile : `.modal` grandit.
- **Dans une fenêtre, `position:fixed` part du coin de la FENÊTRE**, pas de l'écran (corrigé en v=127) :
  un ancêtre transformé, ou au fond flouté, devient l'origine. Les bulles des « ? » y glissaient de
  toute la marge, presque hors de l'écran sur ordinateur. `sfLexPlacer()` pose, regarde où c'est
  tombé, et retire l'écart. Le banc ouvre désormais chaque « ? » de chaque écran. Et un `<b>`
  dans une aide est un mot de sa phrase ; en titre, seulement dans le lexique (`sfLex`).
