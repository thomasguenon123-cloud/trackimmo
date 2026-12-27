# Accueil, navigation et autres pages

> À lire avant de toucher à : l'accueil, le menu, Mes biens, Administration, Paramètres, l'export, le démarrage.
> Dans le code : `navigate*`, `sfAller*`, `sfOuvrir*`, `sfParcours*`, `sfAgenda*`, `sfEcheance*`, `sfParam*`, `sfExport*`, `SF_EXPORT*`, `sfEntrer*`, `sfCharger*`, `sfVue*`, `renderAdm*`, `renderBiens*`, `renderKanban*`, `kanban*`, `sci*`, `tiCsv*`, `TI_CSV*`, `sfPointsAttention*`, `renderAccueil*`, `genTestData*`, `purge*`.
> Voir aussi : `interface.md`. Règles communes : `CLAUDE.md`. ⚠️ Ce fichier est public.

## Règles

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
  Les loyers qui manquent y tiennent en trois points au plus (`sfPointsLoyers()`, v=142) ; leurs règles : `suivi.md`.
  « Tout est à jour » ne se dit jamais pendant le démarrage ; le point « À
  traiter » qui promet le prochain geste du parcours s'efface devant lui.
  **Prochaines échéances** (v=104, ex-Agenda) : loyers attendus ET échéances
  administratives (`sci_echeances`, lues dans la vague du démarrage) des
  60 jours, de la plus proche à la plus lointaine, l'horizon dit en date
  (« d'ici le 17 décembre ») ; une échéance faite sort, dépassée elle reste
  « En retard » ; celle du générateur de test suit l'interrupteur des biens de
  test ; une échéance mène à Administration › Échéances (`sfAllerEcheances`),
  « Programmer une échéance » y ouvre la saisie ; « aucune » ne se dit que si
  elles ont été lues (`sfEcheancesLues`). **« Rappel (jours avant) »** (v=132) : à partir de ce jour, l'échéance
  est « À traiter » (accueil, compteur et pastille d'Administration) ; le calendrier garde ses 60 jours.
  **Une échéance qui se répète, une fois cochée, crée la suivante** et le dit ; cocher deux fois n'en crée qu'une ;
  modifier une échéance ne touche jamais à « faite ». **En prospection** : deux lignes par
  fiche (titre, puis statut et ville), un vrai bouton, « Tout voir dans Mes
  biens ». Le cashflow s'appelle « Cashflow réel » comme sur la fiche (plus
  « Ce que ça rapporte »). Gardes : `parcours.test.js`, `accueil.test.js`.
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

## Sources uniques

| Règle | Source unique |
|---|---|
| Où mène une action (accueil et ailleurs) | `sfAllerPointer(annee)`, `sfAllerSaisirCharge()`, `sfAllerAjouterLocataire()`, `sfAllerCompleter()`, `sfAllerMensualite()`, `sfAllerEcheances({ nouvelle })` · `sfOuvrirFiche(id, onglet)` · `sfOuvrirBiens({ onglet, etat })` |
| Prochaines échéances de l'accueil · échéances administratives proches | `sfAgenda60j()` · `sfEcheancesProches()` (`SF_AGENDA_JOURS`, `SF_MOIS_COURTS`) |
| Échéance entrée dans son rappel · la suivante d'une échéance qui se répète, et sa création | `sfEcheanceARappeler()` (`SF_RAPPEL_JOURS`) · `sfEcheanceSuivante()`, `sfEcheanceReconduire()` |
| Contacts d'une SCI · SCI d'un contact | `admContactsDeSci()` · `admSciDuContact()` |
| Lire les échéances administratives (démarrage et Administration) | `sfLireEcheances()` / `sfPrendreEcheances()` · lues ? `sfEcheancesLues` |
| Entrer dans l'application (une vague) | `sfEntrer()` · `sfChargerDonnees()` / `sfAppliquerDonnees()` |
| Liens signés de plusieurs fichiers · vignettes | `TI_STORAGE.signedUrls()` · `sfUrlsVignettes()` |
| Réduire une photo avant l'envoi | `sfReduirePhoto()` · `sfDimensionsReduites()` |
| Vue de Mes biens à l'ouverture | `sfVueParDefaut()` |
| Export complet des données · remettre un fichier | `sfExporterDonnees()`, `SF_EXPORT_TABLES` · `sfTelechargerFichier()` |

## Pièges

- **Une clé d'onglet inconnue retombe EN SILENCE sur « Le bien »**
  (`if(!TAB_DEFS[bienDetailTab])`) : `saveAction` demandait encore `'actions'`,
  renommé `'nego'` au passage à six onglets, et chaque échange renvoyait loin
  de la Négociation — depuis au moins le 14/08, plus ancien état du dépôt.
  Toute demande d'onglet est vérifiée contre `TAB_DEFS` (garde
  `comptes-rendus.test.js`).
