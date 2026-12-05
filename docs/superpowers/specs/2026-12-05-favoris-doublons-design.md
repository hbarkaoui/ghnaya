# Fusion des doublons et favoris

Validé le 05/12/2026. Complète la spec du dashboard (`2026-12-04-dashboard-admin-design.md` § 6, doublons probables).

## 1. Fusion des chansons en double

### 1.1 Détection (inchangée)

Un groupe de doublons : des chansons publiées, hors contributions, de même premier artiste, de même source et dont la
partie « titre » de `dedupe_key` est identique.

### 1.2 Écrans

- Fiche d'un artiste : chaque carte de « Doublons probables » a un bouton « Comparer et fusionner ».
- `/admin/chansons/doublons` : les groupes de tous les artistes, avec le nom de l'artiste, par pages de 50. Un lien
  avec le nombre de groupes l'ouvre depuis les onglets « Chansons » et « Artistes ».
- `/admin/chansons/fusion?ids=…` : les versions côte à côte (empilées sur téléphone) avec titres, dialecte, nombre de
  lignes, nombre de playlists et paroles ; « Garder celle-ci » sous chacune, puis une confirmation. Après la fusion,
  retour à la liste d'origine.
- Réservé aux admins. Pas de reconnexion récente : la chanson retirée reste récupérable.

### 1.3 Effet

| Élément | Effet |
|---|---|
| Version gardée | paroles inchangées ; titre arabe ou latin manquant repris d'une autre ; translittération manquante reprise seulement si les paroles sont identiques ; protégée des imports |
| Autres versions | retirées, motif « Fusionnée avec … », protégées des imports, `merged_into_id` = version gardée |
| Playlists (favoris compris) | la version gardée prend la place ; si la playlist l'avait déjà, l'autre ligne disparaît ; les notes sont conservées |
| `/chanson/<id retiré>` et son lecteur | redirection temporaire vers la version gardée |
| Journal | `songs_merged` sur la version gardée : versions retirées et nombre de playlists mises à jour |

- Refusé : chanson qui n'est pas du même groupe ; version à retirer avec une proposition en attente.
- Les signalements ouverts restent à traiter.
- Rétablir une version retirée efface `merged_into_id` ; les playlists gardent la version gardée.
- La version gardée est toujours protégée des imports : sans cela, un import pourrait lui donner la référence d'une
  version retirée, et s'arrêter sur la contrainte d'unicité.

Hors périmètre : retouche des paroles pendant la fusion, « ce ne sont pas des doublons », comparaison des contributions.

## 2. Favoris

- Chaque compte a une playlist « Favoris » (`playlists.is_favorites`, une seule par compte) : créée à l'inscription,
  ajoutée aux comptes existants par la migration, et créée à la demande si elle manque.
- Cœur sur la fiche chanson (à côté de « Chanter ») et sur les cartes de la recherche et de la page d'un artiste.
  Plein si la chanson est en favori. Un visiteur est mené à la connexion puis revient.
- Toujours en tête de « Mes playlists », même vide ; sur l'accueil seulement à partir d'une chanson.
- Lecture, ordre, notes et retrait comme une autre playlist ; ni renommée, ni supprimée, ni partagée avec un club.
- Nom affiché selon la langue : « Favoris » / « المفضلة ». Une playlist ordinaire nommée « Favoris » le reste.
- Supprimée avec le compte.

## 3. Données

Migration `0013` : `playlists.is_favorites` (index unique partiel, contrainte « personnelle »), `songs.merged_into_id`,
valeur `songs_merged` du journal, et une playlist de favoris pour chaque compte existant. À appliquer à la production
avant la fusion de la PR.

La politique de confidentialité mentionne les favoris et la fusion de chansons (texte à valider).
