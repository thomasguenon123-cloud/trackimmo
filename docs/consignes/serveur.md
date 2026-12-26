# Comptes, base de données, fonctions serveur

> À lire avant de toucher à : une table, une règle d'accès, un fichier stocké, une fonction serveur, un compte, un mot de passe.
> Dans le code : `supabase/`, `auth*`, `admin*`, `SF_MDP*`, `sfMaj*`, `TI_STORAGE*`, `doLogin*`, `doSignup*`, `doReset*`, `doSetNewPwd*`, `sfMotDePasse*`, `checkPwd*`, `loadProfile*`.
> Voir aussi : le point 5 de la méthode, dans `CLAUDE.md`. Règles communes : `CLAUDE.md`. ⚠️ Ce fichier est public.

## Règles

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

## Sources uniques

| Règle | Source unique |
|---|---|
| Détacher les biens d'une SCI avant de la supprimer | `sciDetacherBiens()` |
| Nom d'affichage du compte | `sfProfilNom()` |
| Une colonne de `biens` existe-t-elle déjà en base ? | `sfBiensColonne()`, `sfVerifierBiensColonne()` — `sfBiensV114()`, `sfBiensV120()`, `sfBiensV133()` · celle d'une charge (`date_fin`) : `sfChargeFinDispo()` |
| Fichiers d'une SCI à effacer avec elle (ses documents ET tout son dossier `uid/<sci>/` ; lus AVANT, effacés APRÈS la ligne) | `sciFichiers()` |
| Ce que le générateur de données d'administration de test écrit, et la seule chose que sa purge reconnaît | `SF_TEST_ADMIN` |
| Un compte est-il actif ? (base · fonctions serveur) | `sf_compte_actif()` · `compteActif(req)` |
| Nombre de comptes en attente sur l'icône du bandeau | `sfMajAttente()` |
| Bouton de suppression définitive d'un compte | `btnSupprimer()` → `adminDeleteUser()` → fonction `admin-delete-user` |
| Longueur minimale d'un mot de passe choisi | `SF_MDP_MIN` |

## Pièges

- **Une réponse réseau ne s'affiche jamais telle quelle** : du taux officiel,
  on ne garde qu'un nombre borné et une période au format vérifié ; le libellé
  est écrit côté client (`sfTauxReference`).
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
- **`auth.admin.generateLink()` n'envoie RIEN** : il fabrique un lien pour qui
  expédie ses propres e-mails. Pour envoyer : `resetPasswordForEmail()`,
  `inviteUserByEmail()` (v=101, l'écran annonçait un mail jamais parti).
- **Un jeton de connexion reste valable jusqu'à son expiration** (1 h), même
  après un blocage ou une révocation de session (documentation Supabase) : seul
  un contrôle du statut à CHAQUE requête coupe l'accès sur-le-champ —
  `sf_compte_actif()` en base, `compteActif()` dans les fonctions serveur.
- **Une fonction SECURITY DEFINER contourne TOUTES les règles RLS**, y compris
  `compte_actif` : elle s'exécute avec les droits de son propriétaire. Les
  `*_my_*` des préférences sont tenues par un DÉCLENCHEUR
  (`trg_preferences_compte_actif`, `GARDE-PROFILS-BORNES.sql`, joué et éprouvé
  le 17/10), qui s'applique quel que soit le chemin. Toute nouvelle fonction SECURITY DEFINER qui écrit : la même question.
- **Une action référentielle est un chemin d'écriture** : lire les
  `ON DELETE` / `ON UPDATE` des clés étrangères, pas seulement les `update`.
- **Tout texte lu dans l'URL est hostile** (`error_description`, paramètres,
  hash) : un lien piégé suffit. `showAuthAlert` écrit du HTML — tout ce qui
  y entre passe par `esc()` (garde `authentification.test.js`).
- **`functions.invoke()` lit une réponse `image/*` comme du TEXTE** : la photo revient
  abîmée, sans erreur (supabase-js 2.117.3). Rendre `application/octet-stream`, et le
  vrai type dans un en-tête exposé (`X-Type-Image`).
