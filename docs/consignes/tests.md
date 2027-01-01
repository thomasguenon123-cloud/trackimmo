# Tests, banc d'essai, audit

> À lire avant de toucher à : un test, le banc d'essai, un bilan de santé, un audit.
> Dans le code : `banc/`, `test/`, `scripts/verifier.mjs`, `scripts/garde-push.mjs`.
> Voir aussi : `test/LISEZMOI.md`. Règles communes : `CLAUDE.md`. ⚠️ Ce fichier est public.

## Pièges

- **ESLint `no-undef` voit ce que `node --check` ne voit pas** : « Grouper par
  type » levait une ReferenceError (`TYPES` disparu) depuis le passage au
  registre `TI_BIENS`. Lancer, sur une copie d'app.js :
  `/opt/node-tools/node_modules/.bin/eslint` avec `no-undef` et les globales
  du navigateur (méthode dans le rapport d'audit du 16/10). ⚠️ ESLint 10 n'a
  plus le format `unix` : demandé, il échoue sans rien compter, et « 0 erreur »
  ment. Toujours un témoin — une variable indéfinie plantée dans la copie.
- **Le banc substitue un faux Supabase** : son serveur retire les `integrity`
  d'`index.html`, sinon le navigateur refuse — à juste titre — le fichier
  substitué. Le démarrage avec les VRAIS fichiers se vérifie à part
  (`sbjs-essai.js` du 17/10 : empreintes acceptées, un octet modifié refusé).
  Depuis la v=103, les bibliothèques chargées à la demande portent leur
  empreinte dans app.js : le banc doit servir les VRAIS fichiers de
  `vendor/` (ne plus substituer chart.js ni pdf.js), sinon elles sont refusées.
- **Une sonde suppose des distances** : celle des grilles tolérait des écarts
  de 24 px au plus et a vu des « cases vides » quand le rythme les a portés à
  28 px. Lire l'écart calculé (`columnGap`), pas une constante.
- **Le mode sans fenêtre (headless) ne perd jamais le focus** : un refus du
  presse-papier, une fenêtre passée derrière une autre ne s'y voient pas (le
  favori de la v=110 : 10 copies sur 10 sans fenêtre, 0 sur 10 avec). Ce qui
  touche au presse-papier ou à une nouvelle fenêtre s'essaie avec
  `headless: false` sous `xvfb-run -a`, et plusieurs fois.
- **Banc Playwright** : une capture `fullPage` coupe l'émulation tactile ;
  mesurer les cibles AVANT toute capture, une page neuve par vue. L'émulation
  iPhone (`isMobile: true`) reproduit le dézoom de Safari : mesurer
  `scrollWidth` en NEUTRALISANT le filet `overflow-x:clip`, sinon il masque
  le débordement qu'on cherche. Données longues (titre de 76 caractères).
- **Sous Windows, deux bancs échouent sans que l'application y soit pour rien** (29/12) : `banc/reviser.mjs` sur « le texte copié »
  (le presse-papier rend des retours CRLF), `banc/favori.mjs` faute de `xvfb-run` (le lancer cas par cas, `--seul=<cas>`).
- **En émulation iPhone, `innerWidth` grandit avec ce qui dépasse** : l'écart
  mesuré vaut toujours 0. Mesurer sur la largeur de l'appareil (banc du 05/12,
  aveugle à un débordement de 900 px jusqu'au 23/12).

## Tests

**Le banc d'essai est au dépôt** (THO-167, 23/12), dans un vrai Chromium, sur un
faux Supabase, sans réseau : `node banc/banc.mjs` (chaque écran, trois largeurs :
erreurs, CSP, écran vide, débordement, aide « ? » mal posée), le même avec `--piege` (injections), et
`node banc/favori.mjs` (l'import d'une annonce de bout en bout, en fenêtre
visible, sur les fausses annonces de `banc/annonces.mjs`) et `node banc/photos.mjs`
(les photos de l'annonce, à l'écran, trois largeurs) et `node banc/pret.mjs` (la date du
prêt tapée au clavier, de la déclaration à la fiche et retour) et `node banc/revision.mjs` (la
révision dans la fiche du locataire) et `node banc/reviser.mjs` (réviser, annuler, finir après une
coupure, puis la lettre et son PDF, relu) et `node banc/quittance.mjs` (de la carte au document signé,
son PDF relu, sur une base qui garde ce qu'on écrit : `vivante` dans le faux Supabase) et `node banc/dates-locataire.mjs` (les quatre
dates d'un départ, tapées) et `node banc/dpe.mjs` (de la fiche vide au DPE vérifié) et `node banc/loyer.mjs`
(d'une annonce sans loyer à son rendement) et `node banc/suite.mjs` (une donnée saisie se retrouve là où on l'attend) et
`node banc/deja-su.mjs` (ce qu'on sait déjà ne se redemande pas, PDF du dossier banque compris) et
`node banc/suite-du-geste.mjs` (un parcours ne se coupe plus, un geste propose le statut) et
`node banc/achat-loue.mjs` (les loyers échus et le mois de l'achat, demandés à l'achat d'un bien loué) et
`node banc/loyers-dus.mjs` (les loyers qui manquent, le même mot partout, et en janvier) et
`node banc/gestes-loyers.mjs` (pointer, annuler, l'année qui s'inscrit seule, la pastille, l'échéancier, la fiche corrigée que les loyers suivent) et
`node banc/gestes-locataires.mjs` (un successeur, un déménagement, un départ annulé, un loyer oublié, un dépôt à rendre). Une page ajoutée à
`navigate()` s'ajoute au banc, un banc nouveau au workflow (garde `verification.test.js`). Le banc
général se lance en trois commandes à la fois : `--vues=bureau`, `ipad`, `iphone`. Un portail qui
trompe la lecture devient un cas de `annonces.mjs` AVANT d'être corrigé. Le
workflow « Vérification » lance tout, avec `scripts/verifier.mjs`, sur chaque
branche et chaque PR.

`npm test` → `test/*.test.js`, chargés par `test/charger-app.js` dans un
contexte `node:vm`. Trois pièges (détail dans `test/LISEZMOI.md`) :
- le temps doit être figé : `charger({ maintenant })` ;
- les `let` d'`app.js` ne sont pas des propriétés du contexte → `injecter()` / `lire()` ;
- un tableau venu du contexte échoue en `deepStrictEqual` → `Array.from()`.

Les commentaires du dépôt citent volontiers le défaut qu'ils corrigent : une
garde qui lit le texte brut s'accuse elle-même. Masquer les commentaires — et
garder le canari qui vérifie que le masquage n'efface pas de code.

## Faux positifs documentés — ne pas re-signaler

- `bank_presets_read` en `USING(true)` : catalogue partagé, voulu.
- L'advisor « SECURITY DEFINER exécutable par authenticated » sur les
  fonctions `admin_*` et `*_my_*` : la garde de rôle est à l'intérieur (en
  `IS DISTINCT FROM` depuis le 27/09) ; les `*_my_*` sont scopées par `auth.uid()`.
- Les « index inutilisés » de l'advisor : normal à ce volume. Ne rien supprimer.
- L'id `bf-resultat` dupliqué : branches IR/IS exclusives.
- Les couleurs TrackImmo trouvées dans des **commentaires** qui documentent leur suppression.
- Les colonnes `is_test` de `locataires`, `loyers_mensuels`, `charges_reelles`
  divergent de celles de leur bien (28 loyers au 16/10) : elles ne sont lues
  NULLE PART, un loyer suit son bien (`sfLignesComptees`, `GARDE-BIENS-TEST.sql`).
- `update_my_appearance` est morte côté client depuis le 29/11 (THO-35) :
  l'unique appel `persistAppearance()` a été retiré du code (garde
  `test/apparence-morte.test.js`). La suppression SQL — la RPC et les cinq
  colonnes `accent_color*` / `dash_show_*` — reste à jouer par Thomas
  (étape 2 du ticket, migration guidée).
- Les 401 sur `/auth/v1/health` des journaux : ils ne viennent pas d'app.js
  (aucun appel à cette route).
