# Vérifier une règle de droit ou d'impôt

> À lire avant de toucher à : une règle de droit ou d'impôt, sa source, une phrase juridique à l'écran.
> Dans le code : `docs/textes-officiels/`.
> Voir aussi : `impots.md`, `bail.md`, `dpe.md`, `loyers.md`. Règles communes : `CLAUDE.md`. ⚠️ Ce fichier est public.

## Pièges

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
- **Une phrase vraie dans le cas courant peut mentir dans un autre** (v=126) : avant d'ouvrir un écran
  juridique, relire CHAQUE phrase visible en se demandant quand elle serait fausse, et rejouer l'écran sur la
  forme des vraies données (lecture seule, sans nom). Quatre faux trouvés ainsi après 800 tests verts.
- **Un lien du BOFiP qui finit par une date mène à une VERSION, souvent remplacée** : prendre le permalien sans date, et
  lire « Version en vigueur ». De même, un article cité peut être abrogé à date fixe : le 261 D du CGI l'est au 01/01/2027.
