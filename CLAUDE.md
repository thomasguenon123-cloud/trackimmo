# Stonefolio — consignes pour Claude Code

> Extrait durable de la mémoire locale de Thomas (`MEMORY.md` et ses fiches,
> sur son poste). Ce fichier vit au dépôt pour qu'une session cloud en dispose
> aussi. ⚠️ **Il est public** — le dépôt l'est, et GitHub Pages sert tout le
> dépôt : jamais de secret, d'adresse e-mail ni d'identité de testeur ici.
> Répondre à Thomas **en français**.

## Le projet

- **Stonefolio**, anciennement TrackImmo : suivi de patrimoine immobilier
  locatif (prospection, gestion, rentabilité). Cible : investisseurs de 24 à
  30 ans, premiers biens. Thomas développe seul.
- Le dépôt garde le nom **`trackimmo`** : le renommer changerait l'URL Pages
  (et le `REDIRECT_URL` du lien d'invitation). À faire d'un seul tenant, plus tard.
- **Production** : https://thomasguenon123-cloud.github.io/trackimmo/
- **Front 100 % statique**, sans framework. Depuis le 18/10 (v=104), publié
  par GitHub Actions : tests, puis version minifiée (voir Publication).
  `app.js` est un script unique (~19 000 lignes) ; CSS en couches :
  `tokens.css` → `components.css` → `styles.css` → `financier.css` → `tactile.css`.
- **Dépôt rangé** (v=103) : le site à la racine, `logos/` (v=116) et `loyers/` (v=129) compris ; `docs/` (audits, cadrages,
  `textes-officiels/`,
  notes) ; `supabase/sql/` (scripts joués à la main) ; `supabase/functions/` ;
  `maquettes/` (HTML de référence, non chargés par le site) ; `scripts/`.
- **Publication** (activée le 18/10, v=104) : Settings › Pages › Source est
  sur « GitHub Actions ». Chaque push sur `main` lance
  `.github/workflows/publication.yml` : `npm test` (rouge = rien ne part, le
  site reste celui d'avant), puis `scripts/construire.mjs`, qui copie dans
  `_site/` ce que le site charge, minifie app.js et les feuilles SANS renommer
  (les `onclick` appellent les fonctions par leur nom), revérifie les
  empreintes, et seul `_site/` part en ligne. Gain mesuré : 507 → 332 Ko à
  l'ouverture, Lighthouse 95 → 98 ; la construction affiche les tailles (app.js
  979 → 604 Ko au 18/10). Un fichier ajouté au site doit l'être au script
  (garde `publication.test.js`). Revenir en arrière : remettre la source sur
  « Deploy from a branch ». esbuild signale les erreurs CSS : les lire.
  **Les actions du workflow tournent sous Node.js 24** (18/10, après la v=105 :
  GitHub abandonne Node.js 20 et l'écrivait à chaque publication) et sont
  **épinglées par empreinte de commit**, la version en commentaire
  (`checkout` v7.0.1, `setup-node` v7.1.0, `configure-pages` v6.0.0,
  `upload-pages-artifact` v5.0.0, `deploy-pages` v5.0.1). Les monter : lire
  `runs.using` et les notes de version dans le dépôt officiel de l'action,
  remplacer l'empreinte ET le commentaire, puis une publication de contrôle
  dont on lit le journal. Cache de `setup-node` coupé, jeton non conservé par
  `checkout`. Garde : `publication.test.js`.
- **Bibliothèques hébergées dans `vendor/`** depuis la v=102 (supabase-js,
  Chart.js, pdf.js et son travailleur, html2canvas, jsPDF, pdf-lib, polices
  Montserrat et Noto Sans), versions exactes prises sur npm, licences jointes, empreintes
  dans `vendor/empreintes.json` et dans les `integrity` d'`index.html`.
  **Aucun CDN, aucune police Google.** Une politique de sécurité (CSP, balise
  meta d'`index.html`) refuse tout script venu d'ailleurs et liste les seuls
  services appelés. Monter de version : `npm pack`, remplacer le fichier, ses
  deux empreintes, passer au banc (garde `dependances.test.js`).
  **Depuis la v=103, seuls supabase-js et app.js se chargent au démarrage**
  (`defer`) : Chart.js, pdf.js, html2canvas, jsPDF et pdf-lib (1,2 Mo) se
  chargent à la première utilisation, une fois, AVEC leur empreinte
  (`SF_BIBLIOS`, `sfChargerBiblio()`). Leur seconde empreinte vit donc dans
  `SF_BIBLIOS`, plus dans `index.html`. **Un PDF en texte se fait avec jsPDF** (v=125), qui
  embarque Noto Sans (`SF_POLICE_PDF`, lue par `fetch` avec son empreinte) : les polices
  d'office d'un PDF n'écrivent pas « Nguyễn ». Mesuré : pas besoin de fontkit.
- **Supabase** (projet `immo-pipeline`, eu-west-1) : Postgres + RLS sur toutes
  les tables, Storage, Auth (mot de passe + Google restreint aux comptes
  connus), Edge Functions (`admin-invite-user`, `admin-delete-user`,
  `news-proxy`, `taux-credit`, `photo-annonce`, déployée le 24/12 pour la v=115, et
  `indice-loyer`, déployée le 25/12 pour la v=125) — sources dans `supabase/functions/`, seule
  source de vérité, testées hors ligne par `test/fonctions-serveur.mjs`.
- Le premier testeur extérieur est sur **iPad** : pas de survol, `title=`
  invisible, glisser-déposer au doigt.

## Méthode de travail — à respecter

1. **Incrémenter `?v=N` dans `index.html` AVANT de tester** toute modification
   de CSS ou de JS — sinon le navigateur mêle nouvel HTML et anciens assets.
2. Branche de travail → commit détaillé → fusion dans `main` → push →
   **attendre la fin du workflow « Publication »** (ses deux jobs, construire
   et publier) avant d'annoncer que c'est en ligne. En session cloud : suivre
   par l'API GitHub Actions, lire le journal de la construction (tailles,
   avertissements), puis contrôler la vraie page, ouverte depuis le 25/12 :
   `RACINE="$PWD" SORTIE=<dossier neuf> node scripts/construire.mjs`, et comparer
   chaque fichier à celui du site (`curl`, `cmp`). L'adresse Supabase du projet est ouverte depuis le 24/12 : une
   fonction en service se contrôle (sans jeton : 401 ; clé publique seule : 403 ; sa source, relue
   par `get_edge_function`, identique au fichier).
3. **`npm test` avant tout commit** (`node --test`, aucune dépendance).
4. ⚠️ **Toute garde de régression se valide PAR MUTATION** : réintroduire
   l'ancien code et vérifier que le test TOMBE. Vérifier d'abord que la
   mutation s'est bien appliquée. Une garde qui lit une donnée doit aussi
   exiger un **témoin positif** — sinon un rendu vide la fait passer.
5. **Base de données** : Thomas n'est pas à l'aise avec Supabase. Toute
   écriture DDL se fait **par lui**, guidée pas à pas (URL de l'éditeur SQL,
   bloc prêt à coller, ce qu'il doit voir, quoi faire en cas d'erreur, comment
   revenir en arrière), une étape à la fois — puis **vérifiée en lecture** de
   notre côté, sans le croire sur parole. Lecture SQL libre pour vérifier.
   Quand il délègue UN script (24/12, `MIGRATION-MAISON-ET-FRAIS.sql` ; 25/12,
   `MIGRATION-DPE-ET-REVISION.sql`, `MIGRATION-DOCUMENTS-BAIL.sql`, puis `MIGRATION-LOGEMENTS.sql`), la session le joue par `apply_migration`, sans
   ses `begin`/`commit` (l'outil les pose). Le connecteur demande alors à Thomas une confirmation, qui expire en
   moins de quatre minutes : le lancer quand il est devant l'application. Autour : relevé avant (empreinte des lignes),
   lecture après, en-tête du script en « JOUÉ ». L'accord vaut pour ce script-là.
   ⚠️ **Le connecteur MCP Supabase sert aussi TrackTrading** : le 18/10, Thomas
   l'a reconnecté au projet de TrackTrading. Avant toute requête, vérifier le
   projet visé (`get_project_url` doit rendre l'URL de Stonefolio, celle de la
   CSP d'`index.html`) ; sinon, ne rien lire ni écrire, et le dire à Thomas. Les
   outils demandent un `project_id` (25/12) : le prendre dans cette même adresse.
   Les connecteurs (Supabase, Linear) changent de nom d'une session à l'autre : les chercher par
   mot-clé, et vérifier si un appel coupé a eu lieu avant de le refaire.
6. **Jamais de chiffre recopié** d'une note précédente : on le re-mesure sur le
   code ou la base du jour, et on livre la méthode qui le produit. Plusieurs
   chiffres du backlog se sont révélés faux exactement de cette façon.
7. **Vérifier un « finding » contre le code avant de le ressortir** — une fiche
   a gardé « ouvert » un défaut corrigé depuis deux semaines.
8. L'authentification est fermée à l'assistant : on vérifie par le code, le
   DOM et les styles calculés (banc d'essai : Supabase stubbé **avant**
   `app.js`, données injectées). En cloud, Chromium + Playwright sont
   disponibles (`/opt/pw-browsers`). **C'est Thomas qui juge le rendu final.**
9. Messages de commit en français, sans accents dans le texte, détaillés :
   ce qui était cassé, pourquoi, ce qui a été décidé, comment c'est vérifié.
   Suffixe `(v=N)` quand la version change.
10. ⚠️ Ne pas utiliser perl/sed pour un remplacement contenant `${...}` (perl
    l'interprète). Sur le poste de Thomas les fichiers sont en **CRLF** : une
    recherche multi-ligne écrite avec `\n` y échoue en silence.

## Relais de session — ne jamais perdre le fil (consigne de Thomas, 23/12)

Thomas veut que la session **anticipe elle-même** sa fin, ouvre la suivante et
y reprenne le travail, sans qu'il ait à le demander. Deux fins possibles, et
elles ne se traitent pas pareil. Constat : le 11/11 et le 05/12, c'est la
**limite d'usage** qui a coupé le travail, pas le compactage — et le 05/12,
deux chantiers en cours n'étaient écrits nulle part ailleurs que dans la
transcription.

1. **Écrire au fil de l'eau**, pas à la fin : à chaque étape finie, un commit
   poussé sur la branche de travail et un commentaire sur le ticket Linear (où
   j'en suis, ce qui est prouvé, l'étape suivante). Toute demande de Thomas
   devient un ticket le jour même. Rien d'utile ne reste dans le seul dossier
   temporaire de la session. Un agent qui rend un résultat : l'écrire avant
   d'en lancer d'autres.
2. **Le contexte** se lit par `get_session` sans identifiant
   (`external_metadata.context_usage` et `autocompact_state.threshold`), au
   début d'un tour et entre deux étapes. La jauge peut retarder pendant un long
   tour : dans le doute, passer le relais plus tôt. **À 500 000 jetons, ou à
   55 % du seuil de compactage s'il est plus bas : finir l'étape en cours, ne
   pas en ouvrir d'autre, passer le relais.**
3. **Le relais** : (a) tests verts, commit, push ; (b) brief en mise à jour de
   l'initiative Stonefolio dans Linear — **jamais au dépôt, il est public** ;
   (c) `create_session` : titre « trackimmo · <sujet> », ce dépôt, le même
   environnement, `source_revision` = la branche poussée ; (d) la nouvelle
   session relit la Charte, ce fichier et le brief, puis redit en quelques
   lignes ce qu'elle a compris ; (e) l'ancienne compare à son brief, corrige
   les oublis, donne le lien à Thomas et **ne touche plus au dépôt** : jamais
   deux sessions sur la même branche.
4. **Le brief** contient : la demande de Thomas dans ses mots ; ce qui est
   fait, avec les preuves ; ce qui est en cours, au geste près ; les décisions
   prises et celles qui l'attendent ; les pistes écartées et pourquoi ;
   branche, commit, version, PR ouvertes ; l'étape suivante.
5. **La limite d'usage** (`rate_limit_info`, fenêtre de 5 heures) est commune
   à tout le compte : ouvrir une session n'y change rien. Avant une grosse
   vague d'agents, écrire l'état et programmer la reprise après
   l'heure de remise à zéro (`send_later`) ; lancer les agents par petites
   vagues, jamais tous à la fois.

## Règles produit — arbitrages de Thomas, ne pas rouvrir

- **Les quatre mots d'ordre** : la plateforme doit être **cohérente, uniforme,
  professionnelle et intuitive**.
- **Un indicateur dit CE QU'IL EST, jamais comment il est calculé.** Pas de
  glose de méthode (« réel quand il existe, estimé sinon »), pas de `≥`, phrase
  courte en français plein. Pas d'alerte permanente anxiogène.
- **Montants alignés à DROITE**, en-têtes comprises ; le texte reste à gauche.
  Espace fine insécable U+202F devant `€` et `%` → `sfEur()`, `sfPctNum()`.
  **Milliers séparés par l'espace insécable ordinaire U+00A0** (« 12 600 »,
  arbitrage du 17/10, v=103) : tout nombre passe par `sfNombre()` ; jamais
  `toLocaleString('fr-FR')` en direct, qui pose U+202F entre les milliers.
  Virgule décimale. `tabular-nums`. Garde : `typographie.test.js`.
- **Un montant se saisit comme il s'affiche** (v=103) : champ texte,
  `inputmode="decimal"`, classe `sf-montant` (aligné à droite), lu par
  `sfLireNombre()`, valeur initiale par `sfValeurChamp()` (0 reste 0). Vide :
  la valeur par défaut annoncée ; illisible : refusé, en le disant. Seuls trois
  entiers courts restent en `type="number"` (jour du mois, jours de rappel,
  année). Garde : `saisie-montants.test.js`.
- **Une donnée absente → « non disponible »**, jamais un 0 ou un chiffre inventé.
- **Un bien VACANT se compte** (son cashflow est connu) ; seul un bien loué
  sans loyers saisis est écarté.
- **Un loyer dû le 5 n'est en retard que le 6** (seuil sur `jour_paiement`) —
  toute lecture d'un retard passe par `sfLoyerEtat()`, jamais par le libellé.
- **« Turnover »** est maintenu par Thomas malgré l'objection de vocabulaire.
- **Règle de détention** : tout bien passé en « Acheté » déclare **en propre**
  ou **via une SCI**. Ne jamais présumer `'propre'`. « Acheté » n'est plus
  saisissable (`STATUTS_SAISISSABLES`) : on y entre par
  `bdDemarrerAcquisition()`, et rien n'est écrit avant la confirmation.
- **Frais de constitution de SCI** : seul le premier bien d'une SCI les porte
  (`sfFraisCreationSci`).
- **Charte** : sombre par défaut ; marque verte mais **bouton principal sans
  teinte** ; un seul vert lumineux (`--gain`), réservé aux valeurs positives ;
  la couleur ne porte jamais seule. Pas de plafond de largeur de page. États
  vides complets (icône, titre, explication, action), jamais une ligne seule —
  l'explication derrière le « ? » du titre depuis la v=100.
- **Iconographie** : un seul jeu, `SF_ACC_ICONS` via `sfAccIcon(cle, taille)`.
  Plus aucun emoji dans ce qui part en production (garde `emojis.test.js`).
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
- **Sur téléphone, ce qu'on choisit s'affiche** (v=98) : ce qui s'ouvre sous
  ce qui l'a fait choisir (onglets de la fiche, section des Paramètres sous
  leur sommaire) est amené à l'écran par `sfAmenerDansLeChamp()` ; une barre
  d'onglets qui défile en largeur garde l'onglet ouvert visible
  (`sfOngletDansLeChamp()`). Sur grand écran, rien ne bouge.
- **Saisie assistée** (v=97) : l'assistance ne remplace JAMAIS une saisie —
  elle remplit un champ vide ou propose. Le code postal donne la ville et
  inversement (geo.api.gouv.fr ; un service muet ne bloque personne) ; le titre
  se propose d'après type, ville et surface tant qu'on ne l'a pas écrit ; la
  source se déduit du domaine du lien ; charges de copropriété et taxe foncière
  se saisissent À L'ANNÉE (`annuel: true` dans `SFN_SECTIONS`) et se comptent
  par mois. « Coller l'annonce » lit le texte sur l'appareil (rien n'est envoyé)
  et ne remplit que les champs vides. Garde : `saisie-assistee.test.js`.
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
  loyers demandent un script ET une version, ensemble. Éprouvé par `bash test/sql/logements.sh`.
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
- **« Hors crédit »** (v=130, THO-195, choix de Thomas, 26/12) : un cashflow sans mensualité garde son chiffre et dit
  « hors crédit » à côté, partout (fiche, formulaire, Mes biens, accueil, Suivi financier, SCI, Marché, dossier
  banque) ; un total dit « dont 2 biens hors crédit ». Vrai aussi pour un achat au comptant : rien de plus à saisir.
  ⚠️ Un RÉEL qui retranche des intérêts saisis en charge ne l'est pas. Garde : `hors-credit.test.js`, un test par écran.
- **Portails immobiliers** (v=116, THO-173, demande du 24/12) : `SF_PORTAILS`, une
  carte par plateforme avec son LOGO, servi par le site (`logos/`, provenance dans
  son LISEZMOI) — jamais une image demandée à un tiers. Le favori est une carte de la
  même grille, au même format. Garde : `portails.test.js`.
- **Simulations de crédit** (v=99) : liste, lecture et saisie en PAGES
  (routes `simulateur` et `simulation`), à la charte. Une mensualité compte
  l'ASSURANCE EMPRUNTEUR quand elle est saisie, et le dit. L'endettement se juge
  à **35 %** (`SF_ENDETTEMENT_MAX`, HCSF), assurance comprise, sur les revenus +
  70 % du loyer : dans la limite = neutre, au-dessus = alerte (jamais de vert) ;
  sans revenus = « non disponible ». Une simulation peut être **retenue** pour
  son bien — une seule (index unique en base) : sa mensualité et sa durée
  passent sur la fiche, sur accord ; le dossier banque la présélectionne ;
  l'achat la rappelle. ⚠️ Le Suivi financier lit la mensualité de la FICHE, pas
  la simulation : quand elles diffèrent, l'écran le dit et propose « Mettre la
  fiche à jour ». **Le taux proposé** : le vôtre (Préférences métier), sinon le
  taux moyen officiel (fonction `taux-credit` : BCE, série Banque de France,
  mention en italique `.sf-source`), sinon celui de la dernière simulation,
  sinon rien. Le formulaire d'un bien PROPOSE une mensualité estimée
  (« Utiliser cette estimation »), il ne la pose jamais seul. Le PDF de la
  banque : voir « Import du PDF de la banque » (v=105).
  Tant que les colonnes de la v=99 n'existent pas (`sfsColonnesDispo`), ni
  assurance, ni « Retenir », ni taux personnel, et rien n'est envoyé pour eux.
  Garde : `simulateur.test.js`.
- **Import du PDF de la banque** (v=105, demande du 18/10 : « ces données sont
  sensibles… protégées et sécurisées avec une attention toute particulière »).
  Deux portes partout où l'on crée une simulation (page, état vide, fiche) :
  « Importer un PDF de la banque » (principal) et « Saisir une simulation »
  (`sfsBoutonsCreer`). L'import ouvre une fenêtre (`sfsImporter`) : déposer
  sur ordinateur, choisir dans Fichiers au doigt (iPhone, iPad), un PDF lâché
  n'importe où sur la fenêtre est lu. Le PDF est lu SUR L'APPAREIL, par motifs
  (aucune IA) : lignes reconstruites d'après la position des mots
  (`sfPdfLignes`), tableau des prêts puis libellés (`sfsLireOffre`) — jamais un
  TAEG pour le taux, ni une durée de validité ou de carence pour la durée ; la
  mensualité annoncée contrôle le calcul (±2 %). Le formulaire s'ouvre
  prérempli : un champ vide ou une valeur PROPOSÉE (`data-propose` : taux
  moyen, durée par défaut, coût du bien, revenus de la dernière simulation) se
  remplit, une SAISIE se garde et le PDF la propose (« Prendre les valeurs du
  PDF ») ; une valeur lue dans un premier PDF, pas retouchée, reste une
  proposition (un second PDF la remplace, nom et notes compris) ; un champ
  repris se dit « PDF » jusqu'à la première frappe ; un
  récapitulatif dit repris / non trouvés / gardés / plusieurs prêts / durée
  arrondie / mensualité discordante ; TAEG, mensualité annoncée et autres prêts
  vont dans des notes vides. **Sécurité** : signature `%PDF-`, 20 Mo
  (`SF_PDF_MAX` = limite du stockage), 40 pages, `isEvalSupported: false`,
  `disableFontFace`, travailleur libéré ; le TEXTE ne sort jamais de
  `sfsLirePdf` (ni journal — le nom d'une erreur seulement —, ni base, ni
  réseau : seuls des chiffres) ; rien n'est envoyé avant « Enregistrer », et
  seulement si « Garder ce PDF dans mon espace privé » (coché par défaut) ;
  envoi APRÈS la ligne, nom neutre (`SF_PDF_NOM`, jamais le nom du fichier de
  l'appareil), `cacheControl: '0'`, type imposé ; ouverture par un lien de 60 s
  sans cache (`TI_STORAGE.lienCourt`), fenêtre sans `opener` ; « Retirer le
  PDF » sur la lecture ; un PDF ne se duplique pas avec sa simulation. Bucket
  `simulations-pdf` privé, règle `storage_owns_path` + `compte_actif`, aucune
  règle administrateur (vérifié en base le 18/10). Garde : `import-pdf.test.js`.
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
- **Tendance des taux** (v=100, Simulations) : le taux moyen (Banque de
  France), sa courbe sur 24 mois et UNE phrase factuelle (« En baisse depuis
  5 mois · 4,02 % il y a un an »), l'OAT 10 ans et le taux de dépôt de la BCE.
  Elle dit d'où l'on vient, JAMAIS où l'on va : aucun conseil (« c'est le
  moment »…), aucune couleur de gain ou de perte. Chaque partie de la réponse
  serveur est facultative et vérifiée (`sfSerieValide`) ; une partie absente se
  tait. Garde : `simulateur.test.js`.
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
- **Intérêts d'emprunt saisis en charge** (v=118, THO-174) : ils servent la
  déclaration (ligne 250) et **ne se retranchent pas une seconde fois du cashflow**, la
  mensualité du crédit les contient déjà. Un bien SANS mensualité renseignée les garde :
  ils sont la seule trace de son crédit. Le rendement net, hors crédit, ne les compte
  jamais. Un total qui les laisse de côté le dit (« hors intérêts d'emprunt »), la ligne
  de la charge aussi (« déjà dans la mensualité »). Garde : `cashflow-interets.test.js`,
  un test par écran.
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
- **Mots de passe** : vérifiés contre Have I Been Pwned (5 caractères de
  l'empreinte, jamais le mot de passe) ; un service muet ne bloque personne.
  Les erreurs disent la vraie raison du refus d'un MOT DE PASSE
  (`authErrorToFr`). **12 caractères au moins** pour tout mot de passe choisi
  (`SF_MDP_MIN`, v=102 ; NIST SP 800-63B-4 en demande 15 sans second facteur).
- **Inscription libre** (arbitrage du 17/10, v=102) : elle reste ouverte.
  Donc : aucun message ne dit si une adresse a déjà un compte ; un compte non
  validé ou bloqué n'accède à AUCUNE donnée, en base (`sf_compte_actif()`,
  règle restrictive `compte_actif` sur 18 tables et le stockage,
  `GARDE-COMPTES-ACTIFS.sql`, jouée et éprouvée le 17/10) et aux
  fonctions serveur (`compteActif`) ; l'administrateur voit le nombre de
  comptes en attente sur l'icône « Utilisateurs » (`sfMajAttente`) et peut
  Valider / Refuser (en attente), Bloquer (actif), Réactiver / Supprimer
  (bloqué). Supprimer = fonction `admin-delete-user` : saisie de contrôle de
  l'adresse (`sfConfirmer({ saisie })`), jamais un administrateur ni soi-même,
  compte bloqué → fichiers effacés → compte supprimé (cascade). Garde :
  `comptes.test.js`, `fonctions-serveur.test.js`.
- **L'adresse personnelle du propriétaire n'est JAMAIS publique** (consigne du
  17/10) : ni dans le code, ni dans le dépôt, ni dans ce qu'un utilisateur
  reçoit. Le rôle admin se lit dans le profil ou le jeton (`app_metadata`),
  jamais par une adresse. Les exemples s'écrivent en `@exemple.fr`. Garde :
  `vie-privee.test.js` (aucune adresse d'un fournisseur personnel dans le dépôt).
- **Pas d'entrée « Bientôt »** : une section non construite n'est pas affichée
  (`sfParamPropose`) ; elle réapparaît quand son statut passe à `'ready'`.
- **Navigation** (v=103, arbitrage du 17/10) : un bandeau À PLAT — Accueil ·
  Mes biens · Suivi financier · Locataires · Administration — et un menu
  **Outils** (Simulations de crédit, Comptes rendus, Marché immobilier,
  Portails immobiliers). Le libellé d'une entrée est le TITRE de la page
  qu'elle ouvre. La page courante se dit (`active` + `aria-current="page"`),
  sous-pages comprises (`SF_NAV_PARENT` dans `navigate`). Les **Locataires**
  ont leur page (route `locataires`, `renderLocatairesPage`) ; l'ancien onglet
  du Suivi financier retombe sur Performance. Garde : `navigation.test.js`.
- **Une action mène là où elle se fait** (v=103) : « Pointer » ouvre le Suivi
  mensuel de l'exercice, « Saisir une charge » la fenêtre de saisie, « Ajouter
  un locataire » la fenêtre sur le bien concerné, « Compléter » la fiche sur
  l'onglet du champ manquant (plusieurs biens : la liste filtrée). Chaque
  destination est écrite une fois (`sfAller*`, `sfOuvrirFiche`,
  `sfOuvrirBiens`) ; un onglet demandé est une clé de `TAB_DEFS`.
- **Accueil** (v=103, v=104) : plus de bandeau « verdict ». Ordre : « Votre
  patrimoine » (SEULEMENT avec un bien acquis — avant, ses cartes disaient
  trois fois « non disponible » : le parcours dit ce qui les fera naître),
  « À traiter » (l'argent passe avant le démarrage), « Pour démarrer »,
  « Actions rapides », puis « Prochaines échéances » et « En prospection ».
  « Tout est à jour » ne se dit jamais pendant le démarrage ; le point « À
  traiter » qui promet le prochain geste du parcours s'efface devant lui.
  **Prochaines échéances** (v=104, ex-Agenda) : loyers attendus ET échéances
  administratives (`sci_echeances`, lues dans la vague du démarrage) des
  60 jours, de la plus proche à la plus lointaine, l'horizon dit en date
  (« d'ici le 17 décembre ») ; une échéance faite sort, dépassée elle reste
  « En retard » ; celle du générateur de test suit l'interrupteur des biens de
  test ; une échéance mène à Administration › Échéances (`sfAllerEcheances`),
  « Programmer une échéance » y ouvre la saisie ; « aucune » ne se dit que si
  elles ont été lues (`sfEcheancesLues`). **En prospection** : deux lignes par
  fiche (titre, puis statut et ville), un vrai bouton, « Tout voir dans Mes
  biens ». Le cashflow s'appelle « Cashflow réel » comme sur la fiche (plus
  « Ce que ça rapporte »). Gardes : `parcours.test.js`, `accueil.test.js`.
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
- **Mes biens sur tablette** (v=103) : sous 1 000 px, la liste s'ouvre en
  grille (le tableau demande 970 px) ; une vue CHOISIE est retenue sur
  l'appareil (`sf_vue_biens`, `sfVueParDefaut`).
- **Administration à la charte** (v=103) : titre + « ? » et onglets soulignés
  (`.mfx-top`, `.mfx-tabs`) ; les compteurs vivent dans les onglets, l'urgence
  des échéances en pastille d'alerte avec son libellé lu.
- **Paramètres** (v=103) : « Apparence » (une phrase) et « Mes SCI » (doublon
  d'Administration) sont retirées ; un ancien lien `#parametres/sci` mène à
  Administration. L'outil de migration base64 est retiré (plus rien à migrer,
  vérifié en base le 17/10). **Données propose l'export complet** : un JSON
  préparé sur l'appareil (`sfExporterDonnees`, `SF_EXPORT_TABLES`), chaque
  lecture filtrée sur le compte, le profil sans e-mail ni données
  d'administration, aucun fichier partiel sur une erreur. Toute table que
  l'application écrit doit y figurer (garde `export.test.js`).
- **Photos** (v=103) : réduites sur l'appareil avant l'envoi (1 600 px, JPEG,
  HEIC converti ; l'original part si la lecture échoue — `sfReduirePhoto`),
  liens signés en une requête (`TI_STORAGE.signedUrls`), images en
  `loading="lazy"`.
- **Démarrage** (v=103) : profil, préférences et données partent en UNE
  vague (`sfEntrer`) ; rien n'est gardé avant que le profil ait dit « actif ».
  L'écran se dessine avant le script (squelette, `sf-session` posé par un
  script en tête d'`index.html`). Garde : `demarrage.test.js`.
- **Ne jamais recopier une énumération en dur** : tout passe par `TI_BIENS`
  (statuts dérivés de `PHASE_MAP`).

## Sources uniques — appeler la fonction, ne jamais réécrire la règle

Une règle métier écrite deux fois finit par diverger : c'est la cause des trois
findings hauts de l'audit du 05/08 et des deux générateurs de loyers.

| Règle | Source unique |
|---|---|
| Affichage d'un cashflow (réel / attente / estimé) | `cfDisplayData()` — jamais `computeCF()` seul pour agréger |
| Ce cashflow est-il hors crédit ? · pour un total · le prévisionnel rappelé sous un réel | `sfHorsCredit()`, lu dans `cfDisplayData().horsCredit` et `.hors_credit` du réel · `sfMentionCredit()` · `sfRappelPrevisionnel()` |
| Charges d'un bien sur un mois (cashflow réel) · cette charge est-elle déjà dans la mensualité ? · libellé « Charges payées » | `mfChargesDuMois()` / `mfChargesMois()` · `mfChargeDansMensualite()` · `mfLibelleChargesPayees()` |
| État d'un loyer, retard, impayé | `sfLoyerEtat()` |
| Jour d'échéance d'un loyer pour un mois donné (un « 30 » tombe le 28 en février) | `sfJourEcheance()` — jamais un plafond fixe à 28 |
| Dû et encaissé (`charges_encaissees IS NULL` = « non suivi », pas zéro) | `sfDuEtEncaisse()` |
| Loyer du bail à une date, révisions comprises (`loyer_bail_hc` = le DERNIER loyer ; v=121) | `sfLoyerBail(loc, mois, annee)`, sans mois : aujourd'hui — jamais `loyer_bail_hc` en direct · ce qu'un mois doit : `sfProrataBail()` · ce que change un congé : `sfCongePlan()` |
| Prorata d'un loyer | `mfLoyerProrata()` |
| Génération des loyers | `autoGenerateLoyers()` |
| Détacher les biens d'une SCI avant de la supprimer | `sciDetacherBiens()` |
| Nom d'affichage du compte | `sfProfilNom()` |
| Échappement HTML | `esc()` · URL : `safeUrl()` · argument JS dans un `onclick` : `escJs()` |
| Montant d'un champ éditable | `ieEur()` (jamais la valeur *affichée* dans un `<input>`) |
| Couleur pour Chart.js | `sfToken()` (un canvas ne lit pas `var()`) |
| Un bien compte-t-il dans les chiffres ? | `sfBienCompte()` / `sfBiensComptes()` — seules `sfBienDeTest()` et elles lisent `is_test` |
| Rôle administrateur (côté client) | `sfEstAdmin()` |
| Montant saisi dans un champ (« 168 000 », « 1 200,50 ») | `sfLireNombre()` — jamais `parseFloat` sur une saisie |
| Rédaction d'un cashflow (libellé, valeur, sous-titre) | `sfResumeCashflow()` — fiche et formulaire |
| Champs de la fiche bien (ordre, sections) | `SFN_SECTIONS` ; libellés et types : `TI_BIENS.CHAMPS` |
| Critères de la grille de visite | `SF_GRILLE` ; ce qui entre en base : `sfGrilleNormaliser()` |
| Ligne d'un compte rendu (liste et onglet Comptes rendus de la fiche) | `sfcLigneHtml()` |
| Amener à l'écran ce qu'on vient d'ouvrir (téléphone) | `sfAmenerDansLeChamp()` · onglet ouvert dans sa barre : `sfOngletDansLeChamp()` |
| Lire le texte d'une annonce collée | `sfAnnonceLire()` |
| Arrivée du favori « Importer une annonce dans Stonefolio » | réserve : `sfEnvoyerReserve()` · consommation : `sfEnvoyerConsommer()` · accueil : `sfnAccueillirColler()` — lecteur : `envoyer-a-stonefolio.js` |
| Lire l'annonce remise par le favori | `sfPaquetLire()` · reçue : `sfPaquetValide()` · collée : `sfPaquetDepuisTexte()` · données structurées : `sfJsonLdLire()` · attendre la remise : `sfnAttendreAnnonce()` |
| Ville du bien dans un texte · son quartier ôté · page de résultats · lien gardé | `sfAnnonceLieu()` · `sfAnnonceSansQuartier()`, puis `sfnGeoVerifierVille()` · `sfPaquetEstListe()` · `sfPaquetLien()` |
| Séparer le bien des annonces voisines · écarter un montant invraisemblable | `sfAnnonceSansVoisines()` · `sfAnnonceVraisemblable()` |
| Frais de notaire et d'agence d'une annonce · nom du bien (maison ou non) | `sfAnnonceFrais()` · `sfAnnonceNom()` |
| Révision d'un loyer : possible ou refusée, et jusqu'à combien · laquelle demander, et quand · classé F ou G pendant ce bail ? | `sfRevisionCalcul()` (`SF_REVISION`) · `sfRevisionVisee()` · `sfRevisionPassoire()` |
| Révision : ce que la fenêtre montre et écrit · ce qu'elle change aux loyers inscrits · faut-il la rappeler (accueil, carte, échéancier) · dernier loyer convenu, dans cette fenêtre seulement | `sfReviserPlan()` · `sfRevisionReprise()` · `sfRevisionRappel()` · `sfLoyerConvenu()` |
| Indice de référence des loyers (Insee) : lu · vérifié | `sfIndicesLoyer()` · `sfIndicesValides()` |
| De l'argent a-t-il été reçu sur cette ligne de loyer ? · un loyer au centime quand il en a | `sfLigneEncaissee()` · `sfEurJuste()` |
| Un courrier : son contenu (révision, quittance) · en texte · à l'écran · en PDF · au nom de qui, en lignes | `sfLettreRevision()`, `sfQuittanceDocument()` · `sfCourrierTexte()` · `sfCourrierHtml()` · `sfCourrierPdf()` · `sfBailleur(bien, sci)`, `sfBailleurLignes()` |
| Ce qu'un courrier demande aux fiches (adresses, SIREN, greffe) : ce qui manque · le formulaire · l'écrire · bailleur inconnu | `sfMentions()` · `sfMentionsHtml()` · `sfMentionsEnregistrer()` · `sfSansBailleur()` |
| Adresse d'un logement en lignes · SIREN d'une société · nom d'un PDF remis · somme en toutes lettres · « d'avril 2026 » | `sfAdresseLogement()` · `sfSiren()` · `sfNomPdf()` · `sfSommeEnLettres()` · `sfDeMois()` |
| Quittance ou reçu : ce qu'un mois permet · avec les réponses de l'écran · ce que l'archive garde · vaut-elle pour ce bail ? | `sfQuittanceCalcul()` (`SF_QUITTANCE`) · `sfQuittanceComplete()` · `sfQuittanceValeurs()` · `sfQuitCadre()` |
| Ouvrir les quittances d'un locataire, sur un mois ou non · ses mois et leurs documents · le « Non » à l'aide se reprend-il, et de quel mois | `sfQuitDemarrer(locId, { cle: '2026-11' })` · `sfQuitMois()` · `sfQuitSansAide()` |
| Archiver un document du bail · relire son PDF, vérifié · préparer un exemplaire signé · ses fichiers avant de supprimer un locataire | `sfArchiver()` · `sfDocLirePdf()` · `sfDocSigne()` · `sfDocFichiers()`, appelée par `sfSupprimerLocataires()` |
| La fenêtre d'un acte du bail (dessiner, fermer) · aller compléter la fiche d'un locataire, et revenir | `sfFenetreBail()`, `sfFenetreBailFermer()` · `sfAllerLocataire(locId, champ, vers)` |
| Révision, ce que dit le bail : indices possibles d'après la date d'entrée · « 2e trimestre 2025 » · la saisie → ses quatre colonnes, ou son erreur | `sfRevisionTrimestres()` · `sfTrimestreLong()` · `sfRevisionSaisie()` |
| Texte exact d'un contrat type, de la notice, d'un article du bail | `docs/textes-officiels/` — jamais de mémoire |
| Règles du DPE (location, gel du loyer, validité, format du numéro, sources) | `SF_DPE` — jamais une date ni une classe recopiée · zone d'un code postal : `sfDpeZone()` |
| À partir de quand une classe ne se loue plus · la ligne de loi et sa source · validité d'un DPE | `sfDpeLocation()`, `sfDpeLocationTexte()` · `sfDpeLoiHtml()` · `sfDpeValidite()` |
| DPE saisi dans la fiche → ses colonnes · ce qui empêche de l'enregistrer · y mener | `sfnDpe()` · `sfnDpeErreurs()` · `sfAllerDpe()` |
| Classe énergie d'une annonce : texte · lettre dessinée, images, données de la page · tout réuni | `sfDpeIndices()`, `sfDpeConclure()` · `sfDpeDessinee()`, `sfDpeMarquee()`, `sfDpeDonnees()` · `sfPaquetDpe()` |
| Date, numéro et dépenses d'un DPE · étage, dans une annonce · étage saisi et affiché | `sfAnnonceDpeDetail()` · `sfAnnonceEtage()` · `sfLireEtage()`, `sfEtageTexte()` |
| Une colonne de `biens` existe-t-elle déjà en base ? | `sfBiensColonne()`, `sfVerifierBiensColonne()` — `sfBiensV114()`, `sfBiensV120()` |
| Texte sans accents, majuscules et signes gardés · date française → ISO · ISO → « 1er janvier 2028 » | `sfSansAccents()` · `sfDateFrancaise()` · `sfJourLong()` |
| Coût d'un bien, frais compris · frais d'agence qui s'ajoutent au prix | `mfMontantAcquisition()`, seule addition · `sfFraisAgenceEnPlus()` |
| Frais de notaire estimés · sont-ils une estimation ? | `sfNotaireCalcule()` · `sfNotaireAuto()` |
| Loyer de marché : au m² pour une surface · d'un ou de plusieurs logements · ce qui invite à la prudence · dans le formulaire | `sfMarcheM2()` · `sfMarcheCalcul()` · `sfMarchePrudence()` (`SF_MARCHE`) · `sfnMarcheMaj()` |
| Une résidence gérée ? (titre, texte) · ce qu'en dit l'écran, et ses sources | `sfResidenceGeree()` · `sfResidenceHtml()` (`SF_RESIDENCE`) |
| Commune d'une fiche et son code Insee, arrondissements compris · ses loyers sont-ils plafonnés ? | `sfCommuneFiche(cp, ville)` · `sfPlafond(code)` (`SF_PLAFOND`) |
| Source d'une annonce d'après son lien | `sfSourceDepuisLien()` (`SF_SOURCES_DOMAINES` ⊂ `TI_BIENS.SOURCES`) |
| Montant saisi à l'année, compté par mois | `sfnChampAnnuel()`, appliqué dans `getFormData()` |
| Calcul d'un crédit (mensualité assurance comprise, coût, endettement) | `sfSimCalcul()` · depuis une ligne en base : `sfSimDepuisLigne()` · jugement : `sfSimEndettement()` |
| Taux de crédit proposé | `sfTauxParDefaut()` · taux officiel : `sfTauxReference()` · sa mention : `sfTauxMention()` |
| Règles fiscales du comparateur (seuils, abattements, prélèvements, barème, hypothèses d'amortissement, sources citées) | `SF_FISCAL` — jamais un seuil ni un taux recopié |
| Ce qu'un bien rapporte après impôt, régime par régime | `sfFiscalCalcul()` · amortissement d'un meublé : `sfFiscalAmortissement()` · ce que la fiche lui dit : `sfFiscalEntree()` · valeur d'un champ : `sfFiscalValeur()` |
| Crédit du comparateur (intérêts de la 1re année, assurance) | `sfFiscalCredit()` · intérêts d'une année : `sfInteretsAnnee()` · capital d'une mensualité : `sfCapitalDepuisMensualite()` |
| Ce que la fiche garde pour le comparateur (`biens.fiscalite`) · ses envois | `sfFiscalNormaliser()` · `sfFiscalEnFile()` |
| Prêt réel d'un bien (fiche et déclaration) · amortissement · intérêts d'une année civile | `sfPretReel()` · `sfPretAmortissement()` · `sfPretInteretsAnnee()` |
| Intérêts d'emprunt d'un bien sur un exercice : saisis, calculés ou inconnus | `mfInteretsBien()`, additionnés par `mfBilanFeedCompute()` seulement · prêts lus à chaque ouverture : `mfLirePrets()` |
| Date de première échéance : la saisir · est-elle plausible ? · y mener | `sfPretSaisirEcheance()` · `sfPretDateValide()` · `sfAllerPret()` |
| Dates d'un départ (congé, préavis, clés, dépôt) : les saisir · un jour qui existe, dans une année plausible | `sfBailSaisirDate()` · `sfDateEntre()` |
| Redessiner une fenêtre sans remplacer le champ qu'on remplit | `sfRedessinerAutour()` |
| Redessiner l'onglet Performance après coup | `mfRedessinerPerformance()` — `mf-content` est aussi le conteneur de la page Locataires |
| Ligne d'une simulation (liste et Plan de financement de la fiche) | `sfsLigneHtml()` · simulation retenue d'un bien : `sfsCreditRetenu()` |
| Boutons pour créer une simulation (page, état vide, fiche) | `sfsBoutonsCreer(bienId)` |
| Lire le PDF de la banque (fichier → chiffres) · lignes d'une page · chiffres d'un texte | `sfsLirePdf()` · `sfPdfLignes()` · `sfsLireOffre()` — vérifier un fichier : `sfsVerifierPdf()` |
| Ce que le PDF change dans la saisie (vide ou proposé : rempli ; saisi : gardé) | `sfsPlanLecture()` · appliqué par `sfsAppliquerLecture()` |
| Envoyer le PDF gardé · l'ouvrir · le retirer | `sfsEnvoyerPdf()` · `openPdfSim()` · `sfsRetirerPdf()` |
| Lien d'un document sensible (60 s, sans cache) | `TI_STORAGE.lienCourt()` |
| Date du jour, date d'un objet `Date` (YYYY-MM-DD, heure locale) | `sfAujourdhuiIso()` · `sfDateIso()` |
| Une explication derrière un « ? » | `sfAide()` — jamais un `title=`, jamais une ligne grise sous la valeur |
| Un chiffre clé des pages à la charte (libellé, « ? », valeur, sous-ligne) | `sfKpi()` |
| Tendance d'une série de taux · série venue du réseau · « août 2026 » | `sfTendance()` · `sfSerieValide()` · `sfMoisLong()` |
| Lire une table qui grandit (loyers, charges) au-delà de 1 000 lignes | `sfLireTout()` — ordre total, l'id départage |
| Fichiers d'une SCI à effacer avec elle (ses documents ET tout son dossier `uid/<sci>/` ; lus AVANT, effacés APRÈS la ligne) | `sciFichiers()` |
| Erreur d'un lot d'écritures Supabase (qui ne lèvent pas) | `sfPremiereErreur()` |
| Ce que le générateur de données d'administration de test écrit, et la seule chose que sa purge reconnaît | `SF_TEST_ADMIN` |
| Un compte est-il actif ? (base · fonctions serveur) | `sf_compte_actif()` · `compteActif(req)` |
| Nombre de comptes en attente sur l'icône du bandeau | `sfMajAttente()` |
| Bouton de suppression définitive d'un compte | `btnSupprimer()` → `adminDeleteUser()` → fonction `admin-delete-user` |
| Longueur minimale d'un mot de passe choisi | `SF_MDP_MIN` |
| Bibliothèques et leurs empreintes | `vendor/` · `vendor/empreintes.json` · chargement à la demande : `SF_BIBLIOS`, `sfChargerBiblio()` |
| Mettre en forme un nombre (milliers U+00A0) | `sfNombre()` — `fmt()`, `sfEur()`, `sfPctNum()` passent par elle |
| Valeur initiale d'un champ de montant (0 reste 0) | `sfValeurChamp()` |
| Où mène une action (accueil et ailleurs) | `sfAllerPointer()`, `sfAllerSaisirCharge()`, `sfAllerAjouterLocataire()`, `sfAllerCompleter()`, `sfAllerMensualite()`, `sfAllerEcheances({ nouvelle })` · `sfOuvrirFiche(id, onglet)` · `sfOuvrirBiens({ onglet, etat })` |
| Prochaines échéances de l'accueil · échéances administratives proches | `sfAgenda60j()` · `sfEcheancesProches()` (`SF_AGENDA_JOURS`, `SF_MOIS_COURTS`) |
| Lire les échéances administratives (démarrage et Administration) | `sfLireEcheances()` / `sfPrendreEcheances()` · lues ? `sfEcheancesLues` |
| Distances de mise en page | `--sf-rythme-section`, `--sf-rythme-bloc`, `--sf-rythme-titre`, `--sf-pad-carte`, `--sf-pad-ligne-y/x` (tokens.css) |
| Valeur absente : chiffre clé · ligne de détail | règle « UNE VALEUR ABSENTE » (fin de styles.css, classes `--none`) · `sfAbsent()` |
| Espace des milliers en chasse fixe | `--sf-num-espace` (tokens.css), posé avec chaque `--sf-font-num` |
| Entrer dans l'application (une vague) | `sfEntrer()` · `sfChargerDonnees()` / `sfAppliquerDonnees()` |
| Liens signés de plusieurs fichiers · vignettes | `TI_STORAGE.signedUrls()` · `sfUrlsVignettes()` |
| Photos du bien dans l'annonce remise (jamais les voisines) · les reprendre · en demander une au relais · où elles en sont | `sfPaquetPhotos()` · `sfnReprendrePhotos()` · `sfPhotoDemander()` · `sfnPhotosDire()` |
| Deux adresses, une même annonce ? | `sfAdresseIds()` avec `sfIdsCompris()` — partager UN numéro ne suffit pas |
| Réduire une photo avant l'envoi | `sfReduirePhoto()` · `sfDimensionsReduites()` |
| Jours de calendrier jusqu'à une date | `sfJoursJusqua()` — jamais `(date - maintenant) / 86 400 000` |
| Vue de Mes biens à l'ouverture | `sfVueParDefaut()` |
| Export complet des données · remettre un fichier | `sfExporterDonnees()`, `SF_EXPORT_TABLES` · `sfTelechargerFichier()` |

## Pièges connus — chacun a coûté au moins une fois

- **Ne jamais compter des jours en millisecondes** (heure d'été : 830 € écrits
  803 €). Une borne de fin de mois va jusqu'à 23:59:59.999 (`finDeJournee`).
  Une date n'est pas un instant : la date du jour se lit en heure locale
  (`sfAujourdhuiIso`) — `toISOString().slice(0,10)` donne la veille entre
  minuit et 2 h l'été. Les treize lectures fautives sont corrigées depuis la
  v=99 (garde `dates.test.js`, qui se place à Paris à 0 h 30 l'été).
- **Une réponse réseau ne s'affiche jamais telle quelle** : du taux officiel,
  on ne garde qu'un nombre borné et une période au format vérifié ; le libellé
  est écrit côté client (`sfTauxReference`).
- **Une écriture Supabase ne LÈVE pas** : elle rend `{ error }`. Un
  `Promise.all` de suppressions passe donc toujours, et l'écran disait
  « supprimé » sur un refus (v=101). Lire chaque `error`, ou `sfPremiereErreur()`.
- **Une requête rend au plus 1 000 lignes, sans erreur** (plafond PostgREST) :
  au-delà, les plus anciennes sortent EN SILENCE des chiffres. Une table qui
  grandit se lit par `sfLireTout()`, dans un ordre total (v=101).
- **Une purge par motif emporte ce qu'elle ne vise pas** : `ilike('%test%')`
  attrape « attestation », `'%TEST%'` une SCI « Testard ». Une purge ne
  reconnaît que l'égalité exacte avec ce que son générateur écrit (v=101).
- **Le stockage ne suit pas les clés étrangères** : une cascade supprime les
  lignes, pas les fichiers qu'elles désignent (un PDF de SCI orphelin trouvé
  à l'audit du 16/10). Lire les chemins avant, effacer les fichiers après la
  ligne — jamais avant, ou un refus laisse des documents sans fichier.
  **Exception assumée, le PDF de la banque** (v=105) : supprimer la simulation
  ou « Retirer le PDF » efface le FICHIER d'abord, et son échec arrête tout. Un
  document qui porte revenus et adresse, orphelin, ne se voit plus ni ne
  s'efface ; l'inverse laisse au pire une simulation sans PDF, qu'on supprime
  de nouveau. `TI_STORAGE.remove()` rend son erreur depuis la v=105 (elle
  était seulement journalisée : l'échec passait pour un succès).
- **pdf.js transfère le tampon qu'on lui donne à son travailleur, et le
  laisse VIDE** : une copie du fichier à envoyer se prend AVANT
  `getDocument` (`sfsLirePdf`), sinon on enverrait un PDF de zéro octet.
- **Le texte d'un PDF n'est pas dans l'ordre de lecture** : pdf.js rend ses
  morceaux dans l'ordre du flux (souvent colonne par colonne). Les coller
  bout à bout rendait un tableau illisible — c'est pourquoi l'import « ne
  marchait plus ». Reconstruire les lignes par la position (`sfPdfLignes`).
- **`auth.admin.generateLink()` n'envoie RIEN** : il fabrique un lien pour qui
  expédie ses propres e-mails. Pour envoyer : `resetPasswordForEmail()`,
  `inviteUserByEmail()` (v=101, l'écran annonçait un mail jamais parti).
- **Une dépendance de CDN en version flottante (`@2`) est une mise en
  production sans test** : le 15/10, la production a pris une version de la
  veille. Toute bibliothèque est épinglée à une version exacte (garde
  `audit-101.test.js`) ; monter de version = un geste testé au banc. Une
  étiquette d'action GitHub (`@v4`, `@v7`) est la même faute : les actions du
  workflow sont épinglées par empreinte de commit (voir Publication).
- **ESLint `no-undef` voit ce que `node --check` ne voit pas** : « Grouper par
  type » levait une ReferenceError (`TYPES` disparu) depuis le passage au
  registre `TI_BIENS`. Lancer, sur une copie d'app.js :
  `/opt/node-tools/node_modules/.bin/eslint` avec `no-undef` et les globales
  du navigateur (méthode dans le rapport d'audit du 16/10). ⚠️ ESLint 10 n'a
  plus le format `unix` : demandé, il échoue sans rien compter, et « 0 erreur »
  ment. Toujours un témoin — une variable indéfinie plantée dans la copie.
- **Un jeton de connexion reste valable jusqu'à son expiration** (1 h), même
  après un blocage ou une révocation de session (documentation Supabase) : seul
  un contrôle du statut à CHAQUE requête coupe l'accès sur-le-champ —
  `sf_compte_actif()` en base, `compteActif()` dans les fonctions serveur.
- **Une fonction SECURITY DEFINER contourne TOUTES les règles RLS**, y compris
  `compte_actif` : elle s'exécute avec les droits de son propriétaire. Les
  `*_my_*` des préférences sont tenues par un DÉCLENCHEUR
  (`trg_preferences_compte_actif`, `GARDE-PROFILS-BORNES.sql`, joué et éprouvé
  le 17/10), qui s'applique quel que soit le chemin. Toute nouvelle fonction SECURITY DEFINER qui écrit : la même question.
- **La CSP liste chaque service appelé** (`connect-src`) : un nouveau `fetch`
  vers un nouvel hôte casse EN SILENCE tant qu'il n'y est pas ajouté (garde
  `dependances.test.js`, qui relit les hôtes des `fetch` d'app.js).
- **Le banc substitue un faux Supabase** : son serveur retire les `integrity`
  d'`index.html`, sinon le navigateur refuse — à juste titre — le fichier
  substitué. Le démarrage avec les VRAIS fichiers se vérifie à part
  (`sbjs-essai.js` du 17/10 : empreintes acceptées, un octet modifié refusé).
  Depuis la v=103, les bibliothèques chargées à la demande portent leur
  empreinte dans app.js : le banc doit servir les VRAIS fichiers de
  `vendor/` (ne plus substituer chart.js ni pdf.js), sinon elles sont refusées.
- **Un écran qu'aucun test ne REND casse en silence** (v=100) : deux
  ReferenceError — « Mes biens » et la lecture d'une simulation — n'ont été
  vues qu'au banc, aucun test ne rendant ces écrans. Une garde d'écran appelle
  la fonction de rendu, elle ne lit pas seulement le source.
- **app.js écrit U+202F (espace fine) devant `€` et `%`, et U+00A0 entre les
  milliers** (v=103) : une recherche avec une espace ordinaire échoue en
  silence. 55 lignes écrivaient `${fmt(x)} €` avec une espace ORDINAIRE (le
  « € » partait seul à la ligne) : corrigées, garde `typographie.test.js`. Et un script Python qui écrit
  du JS : `${...}` dans une chaîne non formatée part tel quel dans le code
  (« ${N} » a cassé une page en v=100) — garde `aides.test.js`.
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
- **Une sonde suppose des distances** : celle des grilles tolérait des écarts
  de 24 px au plus et a vu des « cases vides » quand le rythme les a portés à
  28 px. Lire l'écart calculé (`columnGap`), pas une constante.
- **`auto-fit` ne regarde pas combien d'éléments porte la grille** : 4 chiffres
  tombent en « 3 + 1 » et la case vide laisse voir le fond des séparateurs.
  Régler par le nombre (`:has(> :nth-child(4):last-child)`) ; une annulation
  doit avoir la même précision que ce qu'elle annule (`> :nth-child(n)`, pas
  `> *`).
- **Un pixel de texte qui dépasse sa cellule fait défiler un tableau** : sous
  Windows, une barre de défilement apparaît pour un pixel. `overflow-x:clip`
  sur la cellule (pas `hidden`, qui en ferait un conteneur de défilement).
- **`parseFloat(x) || défaut` remplace un 0 saisi par le défaut** : une
  assurance à 0 € devenait 33 €. Lire par `sfLireNombre()` et distinguer
  vide (`null`), illisible (`NaN`) et zéro.
- **Une garde contre le double envoi se pose AVANT le premier `await`** :
  posée après, deux appuis rapprochés passent tous les deux (v=96, trouvé au
  banc d'essai).
- **Un champ qu'on redessine perd le focus** (v=108) : `change` part quand on
  QUITTE un champ — le comparateur, qui redessinait alors toute sa zone,
  remplaçait le champ qu'on venait d'ouvrir (au doigt, le clavier se
  refermait). Ne redessiner que ce qui se calcule. Et sur une SAISIE, une garde
  « un seul envoi à la fois » perd la saisie suivante sans le dire : mettre les
  envois en file, pas les refuser. Trouvé au banc, au clavier, base lente.
- **Un champ de date annonce l'an 2 pendant qu'on tape 2026** (v=117) : `change` part à
  chaque chiffre dès que la date est valide (`0002-05-01`, `0020-…`, `0202-…`), et la valeur
  se VIDE quand on efface une case (`validity.badInput`). Enregistrer ou redessiner à
  chaque `change` rendait la date impossible à taper. N'enregistrer qu'une date complète et
  plausible, dire l'erreur au `blur`, ne pas redessiner le champ (`sfPretSaisirEcheance`).
  Et `new Date(2, 4, 1)` vaut 1902 : comparer la date relue à la chaîne saisie.
  Dans une fenêtre dont le reste dépend de la date (congé, sortie, dépôt, v=119) :
  redessiner AUTOUR du champ (`sfRedessinerAutour`), et ne garder AUCUNE date tant qu'elle
  est incomplète — la précédente partirait en base sans être à l'écran.
- **Redessiner une fenêtre au `change` d'un champ mange le clic qui suit** (v=119) :
  `change` part quand on appuie sur « Enregistrer », le bouton est remplacé sous le doigt, et
  le premier clic se perd sans un mot (retenue sur un dépôt). Ne mettre à jour que ce qui se
  calcule.
- **Une donnée lue « une fois par session » ment dès qu'elle change ailleurs** : prêts et
  bilans se relisent à chaque ouverture de la page qui les additionne (v=117). Et `null`
  (pas lu, ou en échec) n'est pas `[]` (aucun) : le second se compte, le premier se dit.
- **`allSCI` n'est remplie que par certaines pages** (v=125) : ailleurs elle est vide, et une SCI
  paraît absente. Une fenêtre qui en a besoin la lit en base, avec le bien (`sfReviserDemarrer`).
- **Une action référentielle est un chemin d'écriture** : lire les
  `ON DELETE` / `ON UPDATE` des clés étrangères, pas seulement les `update`.
- **Tout texte lu dans l'URL est hostile** (`error_description`, paramètres,
  hash) : un lien piégé suffit. `showAuthAlert` écrit du HTML — tout ce qui
  y entre passe par `esc()` (garde `authentification.test.js`).
- **Échappement** : un `<textarea>` EST du HTML généré ; un filtre
  `replace(/<[^>]+>/g,'')` ne protège pas (balise non fermée) ; une donnée
  tierce (NewsAPI, API publiques) est la plus exposée. Garde : `echappement.test.js`.
  Le 16/10, un balayage au banc avec TOUS les champs de texte libre piégés
  (`"><img onerror=…>`) et chaque élément cliquable de 56 écrans a trouvé la
  seule fuite qu'aucune lecture n'avait vue : la ville sur les cartes du kanban.
  Le rejouer après tout nouvel écran (méthode dans le rapport d'audit).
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
- **Une clé d'onglet inconnue retombe EN SILENCE sur « Le bien »**
  (`if(!TAB_DEFS[bienDetailTab])`) : `saveAction` demandait encore `'actions'`,
  renommé `'nego'` au passage à six onglets, et chaque échange renvoyait loin
  de la Négociation — depuis au moins le 14/08, plus ancien état du dépôt.
  Toute demande d'onglet est vérifiée contre `TAB_DEFS` (garde
  `comptes-rendus.test.js`).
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
- **`toLocaleString('fr-FR')` sépare les milliers par U+202F** : « 150 000 »
  affiché n'est pas « 150 000 » tapé. Comparer des montants par
  `sfLireNombre()`, jamais par chaîne (deux contrôles s'y sont trompés en v=97).
- **Un domaine se reconnaît par égalité ou par le suffixe `'.' + domaine`**,
  jamais par `endsWith(domaine)` : « faux-pap.fr » finit par « pap.fr ».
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
- **`tiNormTexte()` efface tout ce qui n'est ni lettre ni chiffre** : « -1 » y devient « 1 »
  (étage), et la casse se perd. Pour garder signes et majuscules : `sfSansAccents()` (v=120).
- **Assembler des textes APRÈS avoir coupé les voisines** (v=120, trouvé au banc) : le prix
  du titre, posé devant le menu, faisait prendre son « Annonces similaires » pour le début
  des annonces voisines ; tout le reste de la page disparaissait.
- **« NS » sur Bien'ici veut dire « Non soumis »**, même pour une maison de 76 m² dont le DPE
  est daté : c'est la parole de l'annonceur. Et une vraie annonce dit « classe F » avec
  « 1 kWh » : la lettre ne se déduit jamais des kWh (relevé du 24/12).
- **Une fiche officielle peut se tromper** : F2042 (service-public) donne « A à E » outre-mer
  pour 2028-2030, la loi dit « A à F ». Remonter à l'article, puis citer l'article.
  Légifrance refuse les lectures automatiques (403), mais sa base est en données ouvertes à la
  DILA (`echanges.dila.gouv.fr/OPENDATA/LEGI/`, ouvert le 25/12 ; méthode dans le LISEZMOI de
  `docs/textes-officiels/`). L'archive complète (1,2 Go) se prend en six morceaux (`curl -r`), lancés
  ensemble (une dizaine de minutes), pas d'un trait ; le code des impôts seul : `*LEGITEXT000006069577/article/*`. Pour un budget : textes adoptés, amendements, rapports et étude d'impact sur `questions.assemblee-nationale.fr`, dont les exemples chiffrés servent de contre-épreuve. ⚠️ **Lire aussi la date de FIN d'un article** :
  « en vigueur » aujourd'hui, toute la procédure d'impayés de la Caf (R824-1 et suivants) est
  remplacée au 01/01/2027. La Caf (`caf.fr`) est fermée au réseau des sessions. Sont aussi ouverts service-public, l'Insee,
  l'ANIL, le ministère de l'Écologie, les questions de l'Assemblée (25/12), data.gouv.fr, les observatoires
  des loyers et le service des communes (`geo.api.gouv.fr`, 26/12 ; le banc le remplace toujours). ⚠️ Vers data.gouv.fr
  et geo.api.gouv.fr, la connexion d'une session se coupe une fois sur deux, et le navigateur l'annonce à tort comme un
  refus « CORS » : réessayer avant de conclure. Une réponse
  ministérielle récente peut changer la règle : la chercher AVANT d'écrire le code (v=123).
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
- **`functions.invoke()` lit une réponse `image/*` comme du TEXTE** : la photo revient
  abîmée, sans erreur (supabase-js 2.117.3). Rendre `application/octet-stream`, et le
  vrai type dans un en-tête exposé (`X-Type-Image`).
- **Refaire une grille d'images à chaque ajout les fait toutes clignoter** : garder le
  nœud de chacune, n'insérer que la nouvelle (`refreshBienPhotos`, v=115).
- **La jauge de `get_session` ne bouge pas pendant un long tour** (24/12 : 327 947
  affichés, 494 044 réels). La vraie valeur : le dernier `usage` du fichier `.jsonl`
  sous `/root/.claude/projects/` (entrée + cache lu + cache écrit).
- **L'intitulé des annonces voisines change d'un portail à l'autre** (« Ces
  annonces peuvent vous intéresser » sur Leboncoin) : non reconnu, leurs prix
  rendent celui du bien ambigu, donc vide. L'ajouter à `SF_ANNONCE_VOISINES`.
- **En émulation iPhone, `innerWidth` grandit avec ce qui dépasse** : l'écart
  mesuré vaut toujours 0. Mesurer sur la largeur de l'appareil (banc du 05/12,
  aveugle à un débordement de 900 px jusqu'au 23/12).
- **Sans `<main>`, le premier `<article>` d'une page d'annonce est souvent une
  annonce VOISINE** : lire la page entière, puis couper (v=112).
- **Un champ absent de `TI_BIENS.CHAMPS` affichait son nom interne** (« DETENTION »,
  vu par Thomas) : `sfnChamp` lit le registre, puis le `lab` de `SFN_SECTIONS` (v=116).
- **Une notification recouvre ce qui est dessous** (v=126, en ligne depuis toujours) : sur téléphone,
  le bouton principal d'une fenêtre, et elle avalait la touche pendant trois secondes. Elle ne porte
  que du texte et laisse passer le doigt (garde `tactile.test.js`).
- **Un corps qui défile cache son débordement en largeur** (v=126) : `overflow-y:auto` rend aussi la
  largeur défilante, et le parent mesure 0. Au banc, mesurer `.bd-acq__corps` avec `#detail-content`.
- **Dans une fenêtre, `position:fixed` part du coin de la FENÊTRE**, pas de l'écran (corrigé en v=127) :
  un ancêtre transformé, ou au fond flouté, devient l'origine. Les bulles des « ? » y glissaient de
  toute la marge, presque hors de l'écran sur ordinateur. `sfLexPlacer()` pose, regarde où c'est
  tombé, et retire l'écart. Le banc ouvre désormais chaque « ? » de chaque écran. Et un `<b>`
  dans une aide est un mot de sa phrase ; en titre, seulement dans le lexique (`sfLex`).
- **Une phrase vraie dans le cas courant peut mentir dans un autre** (v=126) : avant d'ouvrir un écran
  juridique, relire CHAQUE phrase visible en se demandant quand elle serait fausse, et rejouer l'écran sur la
  forme des vraies données (lecture seule, sans nom). Quatre faux trouvés ainsi après 800 tests verts.
- **Un test qui pose lui-même sa donnée ne voit pas un nom de champ faux** (v=131) : `b.type` au lieu de
  `b.type_bien` passait tous les tests, et la ligne ne se serait jamais affichée. Vérifier chaque champ lu
  contre `TI_BIENS.CHAMPS`, puis les noms dans la vraie base.
- **Un regard en arrière dans un motif (`(?<!`, `(?<=`) empêche TOUT app.js de démarrer** sur un Safari d'avant
  mars 2023 (16.4), et le banc, sous Chromium, n'en voit rien (THO-196). Garde : `tactile.test.js`.
- **Un lien du BOFiP qui finit par une date mène à une VERSION, souvent remplacée** : prendre le permalien sans date, et
  lire « Version en vigueur ». De même, un article cité peut être abrogé à date fixe : le 261 D du CGI l'est au 01/01/2027.
- `node --check` ne voit pas une variable hors portée.
- Une couleur qui « ne prend pas » : chercher qui l'écrit en JS (style en ligne).
- Quand un affichage diffère selon l'écran : chercher un second mapping.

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
(d'une annonce sans loyer à son rendement). Une page ajoutée à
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

## Où trouver l'état du projet

- **Le backlog** est tenu dans Linear (initiative Stonefolio : sa fiche donne l'ordre des tickets). Ses
  chiffres se re-mesurent avant d'être cités.
- Au dépôt, dans `docs/` : `CARTOGRAPHIE-AVANT-TEST.md` (état détaillé avant
  ouverture au testeur), `AVANT-INVITATION.md`, `REVUE-2026-08-13.md` (dont
  les trois options sur le découpage d'`app.js`), `AUDIT-2026-08-0{3,5}.md` ;
  dans `supabase/sql/`, les `MIGRATION-*.sql` et `GARDE-*.sql` (chacun dit
  s'il a été joué). L'audit complet du 16/10/2026 et le rapport « vitesse et
  parcours » du 17/10 sont publiés en artefacts (liens dans le backlog).
  `docs/BRIEF-REPRISE.md` est **périmé** (v=61) : historique seulement.

### Décisions encore ouvertes, à poser à Thomas plutôt qu'à trancher

- Découper `app.js` : une étape de construction existe désormais (la
  publication minifiée, v=103) ; le découpage lui-même reste à décider.
- L'arbitrage fiscal des provisions de charges dans la déclaration (une garde
  de test empêche de le faire par réflexe).
- Les données d'ADMINISTRATION de test (SCI, contacts, échéances) n'ont pas
  de drapeau en base : elles restent visibles dans Administration.
- Vocabulaire Cerfa : `CERFA_MAPPING` suit la 2044 (personne physique), alors
  qu'une SCI à l'IR dépose une 2072 — à voir avec un comptable.
- Réécrire l'historique git pour en effacer l'adresse personnelle (force-push
  sur `main`, irréversible) et/ou passer le dépôt en privé (GitHub Pro pour
  garder Pages) — à décider par Thomas, guidé.
- CAPTCHA Cloudflare Turnstile sur inscription, connexion et mot de passe
  oublié : il faut d'abord le compte Cloudflare de Thomas (clé de site).
- Second facteur (TOTP) pour le compte administrateur — le compte qui peut
  tout ; à construire.
