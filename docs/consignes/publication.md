# Publier, bibliothèques

> À lire avant de toucher à : la publication, ses actions, une bibliothèque de `vendor/`, un nouveau service appelé, un fichier ajouté au site.
> Dans le code : `.github/`, `vendor/`, `scripts/construire.mjs`, `SF_BIBLIOS*`, `sfChargerBiblio*`, `sfPolice*`, `SF_POLICE*`.
> Voir aussi : le point 2 de la méthode, dans `CLAUDE.md`. Règles communes : `CLAUDE.md`. ⚠️ Ce fichier est public.

## Règles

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

## Sources uniques

| Règle | Source unique |
|---|---|
| Bibliothèques et leurs empreintes | `vendor/` · `vendor/empreintes.json` · chargement à la demande : `SF_BIBLIOS`, `sfChargerBiblio()` |

## Pièges

- **Une dépendance de CDN en version flottante (`@2`) est une mise en
  production sans test** : le 15/10, la production a pris une version de la
  veille. Toute bibliothèque est épinglée à une version exacte (garde
  `audit-101.test.js`) ; monter de version = un geste testé au banc. Une
  étiquette d'action GitHub (`@v4`, `@v7`) est la même faute : les actions du
  workflow sont épinglées par empreinte de commit (voir Publication).
- **La CSP liste chaque service appelé** (`connect-src`) : un nouveau `fetch`
  vers un nouvel hôte casse EN SILENCE tant qu'il n'y est pas ajouté (garde
  `dependances.test.js`, qui relit les hôtes des `fetch` d'app.js).
