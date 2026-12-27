# Simulations de crédit

> À lire avant de toucher à : une simulation, le taux proposé, la tendance des taux, le PDF de la banque, le dossier banque.
> Dans le code : `sfs*`, `sfSim*`, `sfPdf*`, `SF_PDF*`, `sfTaux*`, `SF_TAUX*`, `sfTendance*`, `supabase/functions/taux-credit/`, `bkdoc*`, `BKDOC_*`, `sfEmprunteur*`, `sfRevenusAssocies*`, `SF_SITUATION*`, `SF_CONTRATS*`.
> Voir aussi : `impots.md` pour le prêt réel et ses intérêts. Règles communes : `CLAUDE.md`. ⚠️ Ce fichier est public.

## Règles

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
- **Tendance des taux** (v=100, Simulations) : le taux moyen (Banque de
  France), sa courbe sur 24 mois et UNE phrase factuelle (« En baisse depuis
  5 mois · 4,02 % il y a un an »), l'OAT 10 ans et le taux de dépôt de la BCE.
  Elle dit d'où l'on vient, JAMAIS où l'on va : aucun conseil (« c'est le
  moment »…), aucune couleur de gain ou de perte. Chaque partie de la réponse
  serveur est facultative et vérifiée (`sfSerieValide`) ; une partie absente se
  tait. Garde : `simulateur.test.js`.

- **L'apport** (v=135, THO-197) : le coût de l'opération se lit au-dessus, l'apport et le montant emprunté sont ses deux parts, et
  écrire l'un change l'autre. L'apport n'est PAS en base : il se déduit (`sfSimApport()`), donc le plan remis à la banque tombe
  toujours juste. Un prêt plus grand que le coût (garantie, frais de dossier) : apport nul, jamais négatif. Sans bien ou sans prix, il
  ne se demande pas. Choisir le bien dans la liste vaut venir de sa fiche (`sfsSuivreBien()`) : ce qui est vide se remplit, les
  chiffres enregistrés restent (une offre importée sans bien reçoit ainsi son loyer). Pour un bien en SCI, les revenus proposés sont ceux des associés, et l'écran dit s'il en manque.
- **Le dossier banque présente l'emprunteur** (v=135) : les associés d'une SCI, ou vous en nom propre, avec la même carte
  (`bkdocPersonne()`). Ce qui n'est pas dit n'y figure pas ; sans rien à dire, pas de page. Votre situation (profession, employeur,
  contrat) se demande dans la fenêtre du dossier et se garde dans `user_preferences.emprunteur`, que vous seul lisez : pas dans
  `profiles`, qu'un administrateur lit. La colonne vient de
  `MIGRATION-EMPRUNTEUR.sql` (joué le 27/12/2026) : sans elle, rien ne se demande.
  Garde : `deja-su.test.js`, et à l'écran `banc/deja-su.mjs`.

## Sources uniques

| Règle | Source unique |
|---|---|
| L'apport d'un financement (coût moins montant emprunté) · l'écran des deux champs | `sfSimApport()` · `sfsApportMaj()` |
| Revenus des associés d'une SCI, et ceux qui manquent | `sfRevenusAssocies()` |
| La situation de l'emprunteur en nom propre : la lire (gardée, sinon connue d'une SCI) · la garder | `sfEmprunteur()` · `sfEmprunteurGarder()` |
| Calcul d'un crédit (mensualité assurance comprise, coût, endettement) | `sfSimCalcul()` · depuis une ligne en base : `sfSimDepuisLigne()` · jugement : `sfSimEndettement()` |
| Taux de crédit proposé | `sfTauxParDefaut()` · taux officiel : `sfTauxReference()` · sa mention : `sfTauxMention()` |
| Ligne d'une simulation (liste et Plan de financement de la fiche) | `sfsLigneHtml()` · simulation retenue d'un bien : `sfsCreditRetenu()` |
| Boutons pour créer une simulation (page, état vide, fiche) | `sfsBoutonsCreer(bienId)` |
| Lire le PDF de la banque (fichier → chiffres) · lignes d'une page · chiffres d'un texte | `sfsLirePdf()` · `sfPdfLignes()` · `sfsLireOffre()` — vérifier un fichier : `sfsVerifierPdf()` |
| Ce que le PDF change dans la saisie (vide ou proposé : rempli ; saisi : gardé) | `sfsPlanLecture()` · appliqué par `sfsAppliquerLecture()` |
| Envoyer le PDF gardé · l'ouvrir · le retirer | `sfsEnvoyerPdf()` · `openPdfSim()` · `sfsRetirerPdf()` |
| Lien d'un document sensible (60 s, sans cache) | `TI_STORAGE.lienCourt()` |
| Tendance d'une série de taux · série venue du réseau · « août 2026 » | `sfTendance()` · `sfSerieValide()` · `sfMoisLong()` |

## Pièges

- **pdf.js transfère le tampon qu'on lui donne à son travailleur, et le
  laisse VIDE** : une copie du fichier à envoyer se prend AVANT
  `getDocument` (`sfsLirePdf`), sinon on enverrait un PDF de zéro octet.
- **Le texte d'un PDF n'est pas dans l'ordre de lecture** : pdf.js rend ses
  morceaux dans l'ordre du flux (souvent colonne par colonne). Les coller
  bout à bout rendait un tableau illisible — c'est pourquoi l'import « ne
  marchait plus ». Reconstruire les lignes par la position (`sfPdfLignes`).
