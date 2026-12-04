# Dashboard d'administration — Design

- **Date** : 2026-12-04
- **Statut** : validée le 04/12/2026 ; lots 1 et 2 implémentés.
- **Remplace** : au § 4.3 de `2026-11-18-plateforme-paroles-design.md`, la décision du 22/11/2026 « sans page d'administration ».

## 1. Objectif

Un admin gère les comptes, la base des paroles et les artistes depuis l'application, sans accès à la base ni ligne de commande pour les gestes courants.

**Critères de réussite**

- Attribuer un rôle, suspendre, rétablir ou fermer un compte se fait entièrement depuis `/admin`.
- Ajouter, corriger, retirer ou rétablir une chanson se fait depuis `/admin`, et un nouvel import ne défait aucune de ces décisions.
- Après la fusion ou le renommage d'un artiste, un nouvel import ne recrée ni l'ancien artiste ni des doublons de ses chansons.
- Chaque action d'administration laisse une trace : qui, quand, quoi.
- Un non-admin ne peut ni ouvrir les pages ni déclencher une action.

## 2. Décisions

| Sujet | Décision |
|---|---|
| Accès | Admins seulement. Les modérateurs gardent `/moderation`, sans changement |
| Rôles | `/admin` donne ou retire « modérateur » et « animateur ». Le rôle « admin » reste en ligne de commande |
| Comptes admin | Visibles dans la liste, sans aucune action possible depuis `/admin` (le sien compris) |
| Comptes | Liste, fiche, rôles, suspension et rétablissement, fermeture |
| Paroles | Liste filtrable, ajout et modification publiés directement avec une trace, retrait réversible |
| Lots | Dialecte, retrait, rétablissement, sur les lignes cochées seulement (50 au plus) |
| Artistes | Renommer, gérer les alias, fusionner. L'import reconnaît les alias gérés ici |
| Journal | Consultable dans `/admin`, gardé 12 mois |
| Sécurité | Connexion de moins d'une heure pour les actions sensibles |
| Écrans | PC d'abord, utilisable sur téléphone, en français et en arabe |
| Livraison | Trois lots, une PR chacun : comptes, paroles, artistes |

**Hors périmètre** : invitation de comptes, modification du nom ou de l'adresse d'un membre, gestion des clubs, effacement définitif d'une chanson, historique des versions avec retour arrière, actions sur tout un résultat filtré, double facteur, nouveau rôle, e-mail à chaque changement de rôle.

## 3. Accès et pages

`requireAdmin(retour)` (`lib/admin/gate`), sur le modèle de `requireModerator` : un visiteur passe par la connexion, un non-admin voit une page introuvable. Chaque page et chaque Server Action l'appelle elle-même ; aucune mise en page ne s'en charge. La règle « qui peut agir sur qui » vit dans `lib/auth/permissions`.

Entrée : un lien « Administration » dans « Moi », pour les admins. `/admin` est exclu de `robots.txt`.

| Route | Lot | Contenu |
|---|---|---|
| `/admin` | 1 | Renvoie vers `/admin/comptes` ; onglets Comptes, Journal, puis Chansons et Artistes |
| `/admin/comptes`, `/admin/comptes/[id]` | 1 | Liste et fiche d'un compte |
| `/admin/journal` | 1 | Journal des actions |
| `/admin/chansons`, `/admin/chansons/nouvelle`, `/admin/chansons/[id]` | 2 | Liste, ajout, modification et retrait |
| `/admin/artistes`, `/admin/artistes/[id]` | 3 | Liste, renommage, alias, fusion |

**Mise en page** : `PageMain width="wide"`, tableaux à partir de 768 px, cartes en dessous. Filtres et page dans l'adresse (pour les comptes, `?q=&role=&etat=&page=` ; `statut` y est réservé aux messages de confirmation), 50 lignes par page. Textes dans `messages/fr.json` et `ar.json`.

## 4. Lot 1 — Comptes, journal, connexion récente

### 4.1 Liste et fiche

- Recherche par nom ou adresse ; filtres par rôle (membre, modérateur, admin, animateur) et par état (actif, suspendu).
- Colonnes : nom, adresse, rôles, état, dernière activité.
- Fiche : les mêmes, plus date de création, clubs, nombre de propositions et de signalements, motif de suspension.

### 4.2 Actions

| Action | Entrée | Effet |
|---|---|---|
| Modérateur oui/non, animateur oui/non | — | `setUserRoles`. Retirer « animateur » à un membre de plusieurs clubs affiche l'avertissement de `noAnimatorWarning` |
| Suspendre | motif | `suspendUser` : sessions fermées, e-mail avec le motif |
| Rétablir | — | `liftSuspension`, e-mail |
| Fermer | motif, adresse à retaper | `closeUser`, e-mail. Refusé pour le seul animateur d'un club, avec la liste des clubs |

Les règles et les e-mails sont ceux des commandes actuelles (`lib/account`), réutilisés tels quels. La cible ne doit pas être un admin : la condition est dans l'écriture elle-même, pas seulement à l'écran. Un e-mail qui ne part pas n'annule pas l'action ; l'écran le dit.

### 4.3 Connexion récente

Rôles, suspension, rétablissement, fermeture et (lot 3) fusion exigent une session **ouverte depuis moins d'une heure** (date de création de la session ; sa prolongation à l'usage ne compte pas). Sinon l'action est refusée sans rien écrire, et l'écran propose « Me reconnecter » : déconnexion, puis `/connexion?retour=<la page>`. La limite actuelle des liens de connexion s'applique.

### 4.4 Journal

Nouvelle table :

```text
admin_events(id, actor_id null (ON DELETE SET NULL), via: dashboard|cli,
  action, target_type: user|song|artist, target_id, details jsonb, created_at)
```

- L'écriture du journal est dans la même transaction que l'action.
- Les commandes `user:role`, `user:suspend` et `songs:remove`, qui restent disponibles, écrivent aussi dans le journal (`via = cli`, sans acteur).
- **Minimisation** : le journal garde des identifiants, et les noms sont lus à l'affichage. Un compte supprimé s'affiche « un compte supprimé ». Seule exception : la fermeture d'un compte par un admin garde l'adresse dans `details`, pour répondre à une contestation.
- `details` porte le motif, les anciennes et nouvelles valeurs, et pour un lot la liste des identifiants touchés.
- Conservation : 365 jours, purge par la tâche nocturne (`lib/retention`).
- La page de confidentialité (`fr.tsx` et `ar.tsx`) annonce le journal et sa durée.
- `/admin/journal` : du plus récent au plus ancien, filtre par type de cible, lecture seule.

## 5. Lot 2 — Paroles

### 5.1 Liste

Recherche sur les titres et les artistes (mêmes colonnes et même normalisation que la recherche publique), chansons retirées comprises. Filtres : statut (publiée, retirée), dialecte, source, artiste. Colonnes : titres, artistes, dialecte, source, statut. Le filtre artiste se choisit en cliquant un nom dans la liste.

### 5.2 Ajout et modification

- Le formulaire et la validation de la proposition (`ContributionForm`, `validateProposal`), déclaration des droits et « existe peut-être déjà » comprises.
- À l'enregistrement : une proposition est créée puis approuvée au nom de l'admin, **dans une seule transaction**. On réutilise `approveRevision` : colonnes de recherche, `import_locked`, translittération remise à vide si les paroles changent.
- La trace est la ligne `song_revisions` : elle apparaît dans « Mes contributions » de l'admin. La limite de 10 propositions par jour ne s'applique pas.
- **Modification concurrente** : le formulaire renvoie la date de dernière mise à jour lue ; si la chanson a changé depuis, rien n'est écrit et l'écran le dit.
- Une chanson retirée ne se modifie pas : il faut d'abord la rétablir.
- Si l'admin a déjà une proposition en attente sur cette chanson, l'enregistrement est refusé avec un lien vers elle.

### 5.3 Retrait et rétablissement

- Retrait : motif obligatoire, `status = removed`, `import_locked`, `removed_by_bulk = false` (`songs:remove --restore` n'y touche pas). Les contributeurs sont prévenus (`notifySongRemoved`).
- Les signalements ouverts sur la chanson restent dans la file ; ils ne peuvent plus qu'être classés, comme aujourd'hui.
- Rétablissement : `restoreSong`. Le verrou d'import reste posé.

### 5.4 Lots

Cases à cocher sur la page affichée. Actions : changer le dialecte, retirer (motif commun), rétablir. Une confirmation affiche le nombre. Tout se fait dans une transaction ; les chansons dont le statut ne convient plus sont ignorées, et le résultat annonce « n modifiées, m ignorées ». Un changement de dialecte ne touche que les chansons publiées (une chanson déjà dans ce dialecte compte comme ignorée) et pose `import_locked`. Le serveur refuse plus de 50 identifiants.

### 5.5 Journal

Le journal garde les retraits, les rétablissements et les lots, faits depuis `/admin/chansons` ou `songs:remove` ; depuis la page d'un signalement, rien n'est écrit au journal. Par exception au § 4.4, un lot de dialecte note le nouveau dialecte, pas les anciens. L'ajout et la modification n'y écrivent rien : ils sont tracés par la proposition (§ 5.2).

## 6. Lot 3 — Artistes

### 6.1 Redirections

L'import et l'approbation reconnaissent aujourd'hui un artiste à sa seule clé d'identité. Nouvelle table :

```text
artist_redirects(identity_key primary key, artist_id (ON DELETE CASCADE), old_artist_id null)
```

`upsertArtist` cherche d'abord un artiste portant la clé, puis une redirection ; dans ce second cas il renvoie l'artiste visé sans modifier ses noms. Une redirection ne peut pas porter la clé d'un artiste existant, ni viser deux artistes. Elle est créée par le renommage, la fusion et l'ajout d'un alias dans `/admin`. Les alias déjà en base ne sont pas repris : ceux de l'import restent résolus par `artist-aliases.yaml`.

### 6.2 Renommer et gérer les alias

- Noms arabe et latin (au moins un). Si la nouvelle clé appartient à un autre artiste, le renommage est refusé et la fusion proposée.
- L'ancien nom devient un alias, avec sa redirection.
- Ajouter ou retirer un alias met à jour les redirections. Retirer un alias issu d'une fusion prévient que l'import pourra recréer l'ancien artiste.

### 6.3 Fusionner B dans A

Connexion récente exigée. La confirmation affiche le nombre de chansons déplacées et rappelle que la fusion ne s'annule pas. Dans une transaction :

1. les chansons de B passent à A ; une chanson qui citait les deux ne cite plus que A, avec le rôle principal si l'un des deux l'avait ;
2. les noms et alias de B deviennent des alias de A ; les redirections de B, et sa propre clé, visent A, avec `old_artist_id = B` ;
3. les propositions en attente qui citent B citent A ;
4. B est supprimé ;
5. le journal garde les identifiants des chansons déplacées.

`/artiste/<ancien id>` redirige vers A.

### 6.4 Clés de dédoublonnage

Après un renommage ou une fusion, les colonnes de recherche des chansons touchées sont recalculées, ainsi que `dedupe_key` quand l'artiste en est l'artiste principal.

**Collision** (même titre, même source) : la chanson déplacée garde son ancienne clé, **les deux chansons sont verrouillées** contre l'import, et l'écran de résultat les liste comme doublons probables, à retirer à la main. Sans ce verrou, un import écraserait l'une avec les paroles de l'autre.

## 7. Tests

- **Unitaires** : permissions (qui agit sur qui), âge de la session, validation des motifs et des filtres.
- **Intégration**, par action : refus pour un non-admin, refus sur un compte admin, refus sans connexion récente, effet et ligne de journal ; purge à 365 jours.
- **Intégration, lot 2** : publication directe en une transaction (rien d'écrit en cas d'échec), modification concurrente, lot de plus de 50 refusé.
- **Intégration, lot 3** : renommage puis import, fusion puis import, collision de titres, chanson citant les deux artistes, proposition en attente, fusions en chaîne.
- **Bout en bout**, à 1280 px : un parcours par lot ; un passage en arabe et à largeur de téléphone.

## 8. Risques

- **Fusion** : irréversible et capable de toucher des centaines de chansons. D'où la confirmation chiffrée, la connexion récente et la liste des identifiants au journal. Elle vient en dernier.
- **Données personnelles** : `/admin/comptes` affiche toutes les adresses. L'accès est limité aux admins, et rien n'est exporté.
- **Charge** : environ 48 000 chansons. Les requêtes de liste sont à mesurer sur un volume réel avant la mise en production du lot 2.

## 9. Documents à mettre à jour

La spec principale (§ 4.3 rôles, § 4.4 pages, § 5 tables, § 9 retraits) avec le lot qui apporte chaque changement, et les pages de confidentialité au lot 1.
