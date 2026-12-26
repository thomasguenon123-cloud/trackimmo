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
11. **Ne pas revenir sur ce qui est déjà fait** (consigne de Thomas, 26/12). Avant de concevoir : lire la
    fiche du sujet, chercher dans le code et dans les tickets terminés de Linear ce qui existe, et le
    prolonger au lieu de le doubler. Défaire un choix passé se demande à Thomas, en lui rappelant ce choix.

## Les fiches — à lire AVANT de toucher à un sujet

Le détail de chaque sujet vit dans `docs/consignes/`. Lire la fiche ENTIÈRE avant de concevoir, de
modifier ou d'affirmer quoi que ce soit sur son sujet ; deux sujets, deux fiches ; dans le doute, la
lire ; après un compactage, la relire. `node scripts/consignes.mjs` nomme celles que les changements en
cours concernent. **Une règle nouvelle s'écrit dans sa fiche**, pas ici, sauf si elle vaut pour tous les
sujets : ce fichier se recharge en entier à chaque fois qu'il change (garde `consignes.test.js`).

| Avant de toucher à… | Lire |
|---|---|
| le formulaire ou la fiche d'un bien, les frais d'achat, le loyer de marché, la détention, les biens de test, un compte rendu de visite | `bien.md` |
| le favori, « Coller l'annonce », la lecture d'un portail, les photos d'une annonce, la page des portails | `annonce.md` |
| la classe énergie, sa validité, l'interdiction de louer | `dpe.md` |
| une simulation, le taux proposé, la tendance des taux, le PDF de la banque, le dossier banque | `credit.md` |
| le comparateur « Après impôt », la déclaration, le prêt réel et ses intérêts | `impots.md` |
| un cashflow, un loyer dû ou reçu, un retard, une charge, un total | `suivi.md` |
| la révision du loyer, sa lettre, l'indice, une quittance ou un reçu | `loyers.md` |
| un courrier, un document archivé, le bail, l'état des lieux, un logement, un immeuble, le départ d'un locataire | `bail.md` |
| un champ qu'on ajoute ou qu'on retire, un formulaire qui s'ouvre depuis une fiche, une donnée affichée à deux endroits, la fin d'un parcours | `donnees.md` |
| un écran, une fenêtre, un champ, une aide « ? », une feuille CSS | `interface.md` |
| l'accueil, le menu, Mes biens, Administration, Paramètres, l'export, le démarrage | `pages.md` |
| une table, une règle d'accès, un fichier stocké, une fonction serveur, un compte, un mot de passe | `serveur.md` |
| la publication, ses actions, une bibliothèque de `vendor/`, un nouveau service appelé, un fichier ajouté au site | `publication.md` |
| un test, le banc d'essai, un bilan de santé, un audit | `tests.md` |
| une règle de droit ou d'impôt, sa source, une phrase juridique à l'écran | `droit.md` |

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
- **Rien d'inutile à faire** (Thomas, 26/12 : « intuitive », sans « manips ou d'actions inutiles », « que les data
  flow correctement sans perdre le end user ») : une donnée se saisit une fois, là où elle vit, et suit partout ;
  ce que Stonefolio sait ne se redemande pas ; une question ne se pose que si sa réponse change quelque chose ;
  après un geste, l'écran dit où l'on en est et quelle est la suite. Les règles et la carte des données : `donnees.md`.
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
- **Charte** : sombre par défaut ; marque verte mais **bouton principal sans
  teinte** ; un seul vert lumineux (`--gain`), réservé aux valeurs positives ;
  la couleur ne porte jamais seule. Pas de plafond de largeur de page. États
  vides complets (icône, titre, explication, action), jamais une ligne seule —
  l'explication derrière le « ? » du titre depuis la v=100.
- **Iconographie** : un seul jeu, `SF_ACC_ICONS` via `sfAccIcon(cle, taille)`.
  Plus aucun emoji dans ce qui part en production (garde `emojis.test.js`).
- **L'adresse personnelle du propriétaire n'est JAMAIS publique** (consigne du
  17/10) : ni dans le code, ni dans le dépôt, ni dans ce qu'un utilisateur
  reçoit. Le rôle admin se lit dans le profil ou le jeton (`app_metadata`),
  jamais par une adresse. Les exemples s'écrivent en `@exemple.fr`. Garde :
  `vie-privee.test.js` (aucune adresse d'un fournisseur personnel dans le dépôt).
- **Ne jamais recopier une énumération en dur** : tout passe par `TI_BIENS`
  (statuts dérivés de `PHASE_MAP`).

## Sources uniques — appeler la fonction, ne jamais réécrire la règle

Une règle métier écrite deux fois finit par diverger : c'est la cause des trois
findings hauts de l'audit du 05/08 et des deux générateurs de loyers.

| Règle | Source unique |
|---|---|
| Affichage d'un cashflow (réel / attente / estimé) | `cfDisplayData()` — jamais `computeCF()` seul pour agréger |
| Échappement HTML | `esc()` · URL : `safeUrl()` · argument JS dans un `onclick` : `escJs()` |
| Montant d'un champ éditable | `ieEur()` (jamais la valeur *affichée* dans un `<input>`) |
| Un bien compte-t-il dans les chiffres ? | `sfBienCompte()` / `sfBiensComptes()` — seules `sfBienDeTest()` et elles lisent `is_test` |
| Rôle administrateur (côté client) | `sfEstAdmin()` |
| Montant saisi dans un champ (« 168 000 », « 1 200,50 ») | `sfLireNombre()` — jamais `parseFloat` sur une saisie |
| Texte sans accents, majuscules et signes gardés · date française → ISO · ISO → « 1er janvier 2028 » | `sfSansAccents()` · `sfDateFrancaise()` · `sfJourLong()` |
| Redessiner une fenêtre sans remplacer le champ qu'on remplit | `sfRedessinerAutour()` |
| Remplir un champ avec ce qu'une autre fiche sait, en disant d'où ça vient | `sfReprendre()` — jamais par-dessus une saisie |
| Date du jour, date d'un objet `Date` (YYYY-MM-DD, heure locale) | `sfAujourdhuiIso()` · `sfDateIso()` |
| Une explication derrière un « ? » | `sfAide()` — jamais un `title=`, jamais une ligne grise sous la valeur |
| Un chiffre clé des pages à la charte (libellé, « ? », valeur, sous-ligne) | `sfKpi()` |
| Lire une table qui grandit (loyers, charges) au-delà de 1 000 lignes | `sfLireTout()` — ordre total, l'id départage |
| Erreur d'un lot d'écritures Supabase (qui ne lèvent pas) | `sfPremiereErreur()` |
| Mettre en forme un nombre (milliers U+00A0) | `sfNombre()` — `fmt()`, `sfEur()`, `sfPctNum()` passent par elle |
| Valeur initiale d'un champ de montant (0 reste 0) | `sfValeurChamp()` |
| Valeur absente : chiffre clé · ligne de détail | règle « UNE VALEUR ABSENTE » (fin de styles.css, classes `--none`) · `sfAbsent()` |
| Jours de calendrier jusqu'à une date | `sfJoursJusqua()` — jamais `(date - maintenant) / 86 400 000` |

## Pièges connus — chacun a coûté au moins une fois

- **Ne jamais compter des jours en millisecondes** (heure d'été : 830 € écrits
  803 €). Une borne de fin de mois va jusqu'à 23:59:59.999 (`finDeJournee`).
  Une date n'est pas un instant : la date du jour se lit en heure locale
  (`sfAujourdhuiIso`) — `toISOString().slice(0,10)` donne la veille entre
  minuit et 2 h l'été. Les treize lectures fautives sont corrigées depuis la
  v=99 (garde `dates.test.js`, qui se place à Paris à 0 h 30 l'été).
- **Une écriture Supabase ne LÈVE pas** : elle rend `{ error }`. Un
  `Promise.all` de suppressions passe donc toujours, et l'écran disait
  « supprimé » sur un refus (v=101). Lire chaque `error`, ou `sfPremiereErreur()`.
- **Une requête rend au plus 1 000 lignes, sans erreur** (plafond PostgREST) :
  au-delà, les plus anciennes sortent EN SILENCE des chiffres. Une table qui
  grandit se lit par `sfLireTout()`, dans un ordre total (v=101).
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
- **Redessiner une fenêtre au `change` d'un champ mange le clic qui suit** (v=119) :
  `change` part quand on appuie sur « Enregistrer », le bouton est remplacé sous le doigt, et
  le premier clic se perd sans un mot (retenue sur un dépôt). Ne mettre à jour que ce qui se
  calcule.
- **Une donnée lue « une fois par session » ment dès qu'elle change ailleurs** : prêts et
  bilans se relisent à chaque ouverture de la page qui les additionne (v=117). Et `null`
  (pas lu, ou en échec) n'est pas `[]` (aucun) : le second se compte, le premier se dit.
- **Échappement** : un `<textarea>` EST du HTML généré ; un filtre
  `replace(/<[^>]+>/g,'')` ne protège pas (balise non fermée) ; une donnée
  tierce (NewsAPI, API publiques) est la plus exposée. Garde : `echappement.test.js`.
  Le 16/10, un balayage au banc avec TOUS les champs de texte libre piégés
  (`"><img onerror=…>`) et chaque élément cliquable de 56 écrans a trouvé la
  seule fuite qu'aucune lecture n'avait vue : la ville sur les cartes du kanban.
  Le rejouer après tout nouvel écran (méthode dans le rapport d'audit).
- **`toLocaleString('fr-FR')` sépare les milliers par U+202F** : « 150 000 »
  affiché n'est pas « 150 000 » tapé. Comparer des montants par
  `sfLireNombre()`, jamais par chaîne (deux contrôles s'y sont trompés en v=97).
- **La jauge de `get_session` ne bouge pas pendant un long tour** (24/12 : 327 947
  affichés, 494 044 réels). La vraie valeur : le dernier `usage` du fichier `.jsonl`
  sous `/root/.claude/projects/` (entrée + cache lu + cache écrit).
- **Un test qui pose lui-même sa donnée ne voit pas un nom de champ faux** (v=131) : `b.type` au lieu de
  `b.type_bien` passait tous les tests, et la ligne ne se serait jamais affichée. Vérifier chaque champ lu
  contre `TI_BIENS.CHAMPS`, puis les noms dans la vraie base.
- **Un regard en arrière dans un motif (`(?<!`, `(?<=`) empêche TOUT app.js de démarrer** sur un Safari d'avant
  mars 2023 (16.4), et le banc, sous Chromium, n'en voit rien (THO-196). Garde : `tactile.test.js`.
- `node --check` ne voit pas une variable hors portée.
- Une couleur qui « ne prend pas » : chercher qui l'écrit en JS (style en ligne).
- Quand un affichage diffère selon l'écran : chercher un second mapping.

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
