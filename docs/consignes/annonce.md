# Importer une annonce

> À lire avant de toucher à : le favori, « Coller l'annonce », la lecture d'un portail, les photos d'une annonce, la page des portails.
> Dans le code : `sfAnnonce*`, `SF_ANNONCE*`, `SFN_ANNONCE*`, `sfnAnnonce*`, `sfPaquet*`, `sfEnvoyer*`, `SF_ENVOYER*`, `sfJsonLd*`, `SF_JSONLD*`, `sfPhoto*`, `SF_PHOTO*`, `sfnPhotos*`, `SF_PORTAILS*`, `SF_FAVORI*`, `envoyer-a-stonefolio.js`, `envoyer.html`, `logos/`, `supabase/functions/photo-annonce/`.
> Voir aussi : `bien.md`, `dpe.md`. Règles communes : `CLAUDE.md`. ⚠️ Ce fichier est public.

## Règles

- **Le favori « Importer une annonce dans Stonefolio »** (v=110 à v=116, THO-7
  phase 2 ; « Envoyer à Stonefolio » avant la v=116) : le navigateur le nomme d'après
  le texte du bouton d'`envoyer.html`, donc ce nom et rien d'autre. Les noms
  techniques gardent « envoyer » : les favoris installés mènent à `#envoyer-annonce`.
  Sur une page d'annonce, un clic ouvre Stonefolio sur une nouvelle fiche DÉJÀ
  REMPLIE. **Le favori ramasse, Stonefolio comprend** : un favori installé FIGE
  le code du jour, app.js est toujours à jour. Le lecteur
  (`envoyer-a-stonefolio.js`, SOURCE UNIQUE, `envoyer.html` en fabrique le
  favori) emporte tout ce que la page dit d'elle-même (tous les blocs JSON-LD,
  titres, og:, adresse et lien canonique, sélection, texte, adresses des photos)
  sans rien interpréter ; `sfPaquetLire()` choisit : données structurées, puis
  titres, puis texte. Le texte complète, il ne contredit jamais ; l'ambigu et
  l'invraisemblable restent vides ; une annonce voisine n'entre jamais dans la
  fiche ; ville et code postal vont ensemble. Seuls les champs vides se
  remplissent, la balise est toujours « Veille » (arbitrage de Thomas, 23/12),
  le bilan dit ce qui manque. Rien n'est enregistré avant « Ajouter le bien ».
  **Deux chemins, le même contenu** : la remise directe d'onglet à onglet
  (`postMessage`, `sfnAttendreAnnonce`), et le presse-papier, TOUJOURS rempli,
  quand un portail coupe le lien entre fenêtres (et pour le futur Raccourci
  iOS, qui n'aura que lui). **Copier, PUIS ouvrir**, pendant le geste : dès que
  le nouvel onglet s'ouvre, le navigateur refuse la copie. Le message reçu est
  HOSTILE : seulement l'onglet qui nous a ouverts, dont l'origine est celle de
  l'adresse annoncée ; types et tailles bornés. Depuis la version 4
  (v=120), il emporte aussi la classe énergie DESSINÉE (chaque lettre isolée et ce qui la
  distingue) et ce que les données de la page disent de l'énergie. Changer ce que RAMASSE le
  favori : augmenter `VERSION` (lecteur) et `SF_FAVORI_VERSION` (app.js),
  l'écran propose alors de le réinstaller — et le dire à Thomas. Rien ne part
  sur le réseau, une annonce à la fois (CPI L342-3 : pas d'aspiration côté
  serveur). Une demande en réserve (`sfEnvoyerReserve`, avant une connexion)
  vaut un quart d'heure et se consomme. Sur la page d'aide, le bouton du favori
  ne se clique pas, il se glisse. Pas encore : la tranche B (Raccourci iOS). **Portail par portail** (v=113, tranche C) : Bien'ici lu sur
  deux vraies pages entières, Leboncoin sur une (24/12 : 10 champs, 11 photos) ; des autres, seuls les titres, les adresses et des
  libellés réels, par la recherche web. Frais de notaire, total du projet et
  mensualité ne sont jamais le prix ; entre plusieurs montants, le prix au m²
  affiché désigne le bon. **Une note ne nomme pas un montant** (v=114, vraie
  annonce Leboncoin) : « (Honoraires inclus) » qualifie le prix, « (4,5 % du prix
  du bien…) » dit comment les honoraires se calculent, la « facture énergétique »
  rangée sous « Charges futures du bien » n'est pas une charge. Le prix du haut de
  page peut être hors de `<main>`, donc hors de la lecture : le bloc « Coût du
  projet » doit suffire. La ville du bien est la PREMIÈRE nommée (l'agence donne
  la sienne plus bas, parfois trois fois) ; son quartier s'enlève quand le code
  postal, l'adresse de la page ou le service des communes le confirme. Une page de
  résultats ne remplit rien et le dit. Le lien gardé ne porte ni jeton ni adresse
  de l'utilisateur (alertes Jinka). Ce que le favori copie peut contenir son nom,
  s'il est connecté au portail : ne jamais le recopier hors de la conversation. Le geste réel, sur la vraie barre des
  favoris : `banc/essais/barre-favoris.cjs`. Gardes : `envoyer-stonefolio.test.js`,
  `import-favori.test.js`, et l'essai de bout en bout `banc/favori.mjs`.
- **Photos de l'annonce** (v=115, THO-172, accord du 23/12 pour un relais) : au clic
  sur le favori, celles du bien arrivent dans « Photos et documents », à garder ou à
  retirer ; enregistrées seulement avec la fiche, qui attend celles en route. Le
  portail interdit de les lire : elles passent une à une par `photo-annonce` (compte
  actif, https, liste fermée des portails = `SF_SOURCES_DOMAINES`, redirections
  revérifiées, 10 Mo, 8 s, format lu dans le fichier, rien de gardé, aucune adresse
  journalisée). **Une photo d'annonce voisine n'entre jamais** : lien vers une autre
  annonce, intitulé des voisines, premier groupe de photos de la page seulement ; une
  galerie écrite dans la page (Leboncoin : 3 photos montrées sur 12) ne sert que si
  elle porte deux photos montrées et aucune voisine. Dans le doute, une photo de
  moins. Vingt au plus, et seulement si la fiche n'en a pas. Le relais dit son nom et
  n'imite pas un navigateur ; trois refus d'affilée : on arrête, sans insister. Le
  favori (depuis sa version 3) dit d'où vient chaque photo, `sfPaquetPhotos()` trie : un réglage
  du tri ne demande pas de le réinstaller. Prouvé sur Bien'ici et Leboncoin (24/12,
  23 photos sur 23) ; les autres portails restent à essayer. Garde : `photos-annonce.test.js`,
  `fonctions-serveur.test.js`, et à l'écran `banc/photos.mjs`.
- **Portails immobiliers** (v=116, THO-173, demande du 24/12) : `SF_PORTAILS`, une
  carte par plateforme avec son LOGO, servi par le site (`logos/`, provenance dans
  son LISEZMOI) — jamais une image demandée à un tiers. Le favori est une carte de la
  même grille, au même format. Garde : `portails.test.js`.

## Sources uniques

| Règle | Source unique |
|---|---|
| Lire le texte d'une annonce collée | `sfAnnonceLire()` |
| Arrivée du favori « Importer une annonce dans Stonefolio » | réserve : `sfEnvoyerReserve()` · consommation : `sfEnvoyerConsommer()` · accueil : `sfnAccueillirColler()` — lecteur : `envoyer-a-stonefolio.js` |
| Lire l'annonce remise par le favori | `sfPaquetLire()` · reçue : `sfPaquetValide()` · collée : `sfPaquetDepuisTexte()` · données structurées : `sfJsonLdLire()` · attendre la remise : `sfnAttendreAnnonce()` |
| Ville du bien dans un texte · son quartier ôté · page de résultats · lien gardé | `sfAnnonceLieu()` · `sfAnnonceSansQuartier()`, puis `sfnGeoVerifierVille()` · `sfPaquetEstListe()` · `sfPaquetLien()` |
| Séparer le bien des annonces voisines · écarter un montant invraisemblable | `sfAnnonceSansVoisines()` · `sfAnnonceVraisemblable()` |
| Frais de notaire et d'agence d'une annonce · nom du bien (maison ou non) | `sfAnnonceFrais()` · `sfAnnonceNom()` |
| Date, numéro et dépenses d'un DPE · étage, dans une annonce · étage saisi et affiché | `sfAnnonceDpeDetail()` · `sfAnnonceEtage()` · `sfLireEtage()`, `sfEtageTexte()` |
| Source d'une annonce d'après son lien | `sfSourceDepuisLien()` (`SF_SOURCES_DOMAINES` ⊂ `TI_BIENS.SOURCES`) |
| Photos du bien dans l'annonce remise (jamais les voisines) · les reprendre · en demander une au relais · où elles en sont | `sfPaquetPhotos()` · `sfnReprendrePhotos()` · `sfPhotoDemander()` · `sfnPhotosDire()` |
| Deux adresses, une même annonce ? | `sfAdresseIds()` avec `sfIdsCompris()` — partager UN numéro ne suffit pas |

## Pièges

- **Un domaine se reconnaît par égalité ou par le suffixe `'.' + domaine`**,
  jamais par `endsWith(domaine)` : « faux-pap.fr » finit par « pap.fr ».
- **`tiNormTexte()` efface tout ce qui n'est ni lettre ni chiffre** : « -1 » y devient « 1 »
  (étage), et la casse se perd. Pour garder signes et majuscules : `sfSansAccents()` (v=120).
- **Assembler des textes APRÈS avoir coupé les voisines** (v=120, trouvé au banc) : le prix
  du titre, posé devant le menu, faisait prendre son « Annonces similaires » pour le début
  des annonces voisines ; tout le reste de la page disparaissait.
- **« NS » sur Bien'ici veut dire « Non soumis »**, même pour une maison de 76 m² dont le DPE
  est daté : c'est la parole de l'annonceur. Et une vraie annonce dit « classe F » avec
  « 1 kWh » : la lettre ne se déduit jamais des kWh (relevé du 24/12).
- **Dans un motif, `\s` traverse les lignes** : « Lagny-sur-Marne 77400 » suivi, à
  la ligne, de « Frais de notaire » donnait la ville « Frais » (v=113). Sur le
  texte d'une page, écrire l'espace attendue, pas `\s`.
- **Un nombre à cinq chiffres dans une adresse d'annonce est un code postal**, pas
  un identifiant : deux annonces de la même ville passaient pour la même, avec le
  prix de la précédente (v=112, corrigé en v=113). Six chiffres au moins, ou un
  segment en lettres et chiffres.
- **Le numéro de l'agence est dans l'adresse de l'annonce** (Bien'ici, `ag750123-…`) :
  deux annonces de la même agence partagent un identifiant. Il faut TOUS ceux de la
  plus courte des deux adresses (v=115 ; avant, l'en-tête périmé de l'annonce
  précédente aurait donné son prix).
- **Refaire une grille d'images à chaque ajout les fait toutes clignoter** : garder le
  nœud de chacune, n'insérer que la nouvelle (`refreshBienPhotos`, v=115).
- **L'intitulé des annonces voisines change d'un portail à l'autre** (« Ces
  annonces peuvent vous intéresser » sur Leboncoin) : non reconnu, leurs prix
  rendent celui du bien ambigu, donc vide. L'ajouter à `SF_ANNONCE_VOISINES`.
- **Sans `<main>`, le premier `<article>` d'une page d'annonce est souvent une
  annonce VOISINE** : lire la page entière, puis couper (v=112).
