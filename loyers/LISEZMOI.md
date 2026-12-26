# Loyers de marché (THO-10)

Un petit fichier par département, lu par la fiche d'un bien quand son loyer manque.
Fabriqués, jamais écrits à la main : `node scripts/loyers.mjs <dossier des CSV>`.

## La source

**« Carte des loyers », indicateurs de loyers d'annonce par commune, édition 2025** : ministère du
Logement, calculée par l'ANIL, publiée le 11/12/2025 sur
[data.gouv.fr](https://www.data.gouv.fr/datasets/carte-des-loyers-indicateurs-de-loyers-dannonce-par-commune-en-2025)
(licence ouverte). 34 900 communes, toute la France sauf Mayotte.

⚠️ **Mention obligatoire**, à l'écran, mot pour mot : « Estimations ANIL, à partir des données du
Groupe SeLoger et de leboncoin ».

| Fichier | Logement type | Empreinte (SHA-256, début) |
|---|---|---|
| `pred-app12-mef-dhup.csv` | appartement d'une ou deux pièces, 37 m² | `363baef0ce893ad9` |
| `pred-app-mef-dhup.csv` | appartement, 52 m² | `eda84e03a269faff` |
| `pred-app3-mef-dhup.csv` | appartement de trois pièces ou plus, 72 m² | `fb35d4238de2e6a7` |
| `pred-mai-mef-dhup.csv` | maison, 92 m² | `fd4f5e33ec1d7c8d` |

## Ce que ces chiffres disent, et ne disent pas

Relevé dans la note méthodologique et le dictionnaire des variables (décembre 2025), lus en entier.

- Un loyer **d'annonce**, **charges comprises**, pour un logement **loué vide** proposé au 3e trimestre
  2025. Les charges ne sont pas isolables : l'ANIL ne les connaît pas pour toutes les annonces.
- Les annonces **meublées sont exclues** : aucun chiffre pour le meublé.
- Bas et haut : l'intervalle de prédiction à 95 %, donc la plage où l'on attend 95 logements
  comparables sur 100.
- **Prudence**, dit la source, sous 30 annonces dans la commune, ou si le R² est sous 0,5, ou si
  l'intervalle est très large (sans dire à partir de combien : la fiche montre toujours la fourchette).
  Sous 100 annonces, le chiffre est estimé avec des communes voisines.
- Ni l'étage, ni l'état, ni la classe énergie ne sont pris en compte.
- On ne compare pas deux éditions : la carte ne dit pas une évolution.
- ⚠️ Paris, Lyon et Marseille n'existent que **par arrondissement**.

## La surface

⚠️ **Multiplier le prix au m² d'un logement type par n'importe quelle surface est faux.** Un T2 de
52 m² au prix du T1-T2 (37 m²) sort 19 % au-dessus de ce que la carte publie elle-même pour 52 m²
(médiane des 34 900 communes). Le loyer au m² baisse quand la surface grandit.

- **Appartement, de 37 à 72 m²** : on passe par les trois chiffres publiés, et entre deux on suit la
  ligne qui les relie (en échelle logarithmique).
- **Au-delà, et pour une maison** : la baisse constatée par les observatoires locaux des loyers
  ([données ouvertes](https://www.data.gouv.fr/datasets/resultats-nationaux-des-observatoires-locaux-des-loyers),
  loyers 2025, 57 agglomérations), mesurée par `node scripts/loyers-surface.mjs <fichier>` : pente de
  -0,45 sous 37 m², -0,33 au-dessus de 72 m², -0,23 pour une maison. Paris a les siennes, bien plus
  douces : -0,26 et -0,06. Mêmes résultats sur 2023 et 2024, à 0,02 près (0,05 à Paris).
- **Contre-épreuve**, sur une vingtaine de villes-centres : cette courbe reste au-dessus des loyers
  constatés, hors charges, d'un écart presque égal pour toutes les tailles (17 % pour une et deux
  pièces, 21 % pour trois, 22 % pour quatre et plus), celui des charges et du loyer d'annonce. Au prix
  simple du m², cet écart irait de 1 % à 30 % selon la taille.
- **Limites** : de 10 à 300 m² pour un appartement, de 20 à 300 m² pour une maison, comme les
  annonces retenues par la source. Au-dehors, rien n'est proposé.

## Le format

Une ligne par commune (code Insee au 1er janvier 2025), vingt entiers : pour chacun des quatre
logements types, dans l'ordre du tableau, le loyer, le bas et le haut en centimes par m², le nombre
d'annonces dans la commune, le R² en centièmes.

## Chaque année

L'édition suivante paraît en décembre. Lire sa note **avant** de la fabriquer : les logements types
ont déjà changé. Puis : l'année, les empreintes et les surfaces dans `scripts/loyers.mjs` ; la
fabrication, puis `--verifier` ; `scripts/loyers-surface.mjs` sur la nouvelle année des observatoires ;
`SF_MARCHE` dans `app.js` ; les tests, qui portent des chiffres de l'édition ; ce fichier.
