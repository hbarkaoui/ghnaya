# Écouter une chanson depuis sa fiche (YouTube) — Design

- **Date** : 2026-12-07
- **Statut** : validé le 07/12/2026. Rien n'est codé.
- **Remplace** : la ligne « Pas de lecture audio » du § 12 (risques) de `2026-11-29-refonte-design-scene-design.md`. Le reste de cette ligne tient : pas de pochettes d'album, vocabulaire de la séance.

## 1. Objectif

Depuis la fiche d'une chanson, écouter une version dans le lecteur officiel de YouTube, gratuitement et dans les règles de YouTube.

**Essai du 07/12/2026**, sur 20 chansons du catalogue avec la recherche de l'API : 18 bonnes vidéos (jugées sur le titre et la chaîne, sans les regarder), 1 fausse, 1 sans résultat. Environ un tiers des bonnes viennent de chaînes qui ne semblent pas officielles.

## 2. Décisions

| Sujet | Décision |
|---|---|
| Lecteur | Iframe `youtube-nocookie.com`, rien n'est chargé depuis Google avant un clic et un accord |
| Quand chercher | À la demande, au premier clic. Aucun remplissage en masse |
| Qui déclenche une recherche | Un compte à l'adresse vérifiée, comme pour la translittération |
| Qui voit une vidéo déjà trouvée | Tout le monde, visiteur compris |
| Conservation | Une vidéo trouvée par l'API est effacée avant 30 jours, puis recherchée à nouveau au clic suivant |
| Choix d'un modérateur | Gardé sans limite, jamais écrasé par une recherche |
| Repli | Un lien « Ouvrir dans YouTube Music » (recherche titre et artiste), en secours seulement : sans vidéo, en cas d'échec, dans la demande d'accord, ou sous une vidéo que le lecteur refuse (révisé le 2026-12-07) |
| Vidéos « conçues pour les enfants » | Écartées, pour ne pas avoir à gérer leurs obligations de suivi |

## 3. Sur la fiche chanson

Une section « Écouter » entre l'en-tête et les paroles.

| État de la chanson | Visiteur | Membre |
|---|---|---|
| Vidéo connue | Bouton « Écouter » et lien | Bouton et lien |
| Jamais cherchée | Lien seul | Bouton et lien |
| Rien trouvé, ou vidéo désactivée | Lien seul | Lien seul |

Au clic sur « Écouter » :

1. **La première fois**, un encart dit que la vidéo vient de YouTube et que Google reçoit alors des données du navigateur. Il lie les conditions de YouTube, les règles de confidentialité de Google et celles de Ghnaya. Bouton « Afficher la vidéo ». L'accord est gardé dans le stockage local ; les clics suivants passent directement à l'étape 2.
2. Si la vidéo n'est pas connue, le serveur la cherche, avec un indicateur d'attente.
3. Le lecteur remplace le bouton. Pas de lecture automatique.

Le lecteur fait au moins 200 px de haut, y compris à 320 px de large (minimum de YouTube ; un simple rapport 16/9 donnerait moins). L'iframe a un titre accessible qui nomme la chanson. Rien n'est posé par-dessus.

Sous le lecteur, « Retirer mon accord » efface l'accord et ferme la vidéo : il doit pouvoir se retirer aussi facilement qu'il se donne.

Si la recherche ne donne rien, échoue ou dépasse un plafond, un message court le dit et le lien YouTube Music reste. En cas d'échec, « Réessayer ».

## 4. Données

Nouvelle table `song_videos`, une ligne au plus par chanson :

| Colonne | Rôle |
|---|---|
| `song_id` | Clé primaire, vers `songs`, suppression en cascade |
| `video_id` | Identifiant YouTube, ou nul : rien trouvé, ou désactivée |
| `manual` | Vrai : choix d'un modérateur |
| `fetched_at` | Date de la recherche ou de la saisie |

- Pas de ligne : jamais cherchée.
- La lecture ignore une ligne non manuelle de plus de 30 jours, même si la tâche de nuit a échoué.
- La tâche `GET /api/taches/conservation` efface les lignes non manuelles de plus de 29 jours (elle tourne une fois par jour).
- Un « rien trouvé » est aussi enregistré, pour ne pas dépenser le quota à chaque clic.

## 5. Recherche

Module `src/lib/video/`, sur le modèle de `src/lib/translit/`.

1. `search.list` : `q` = titre (arabe, sinon latin) et premier artiste, `type=video`, `videoEmbeddable=true`, 5 résultats.
2. `videos.list` (`part=status`) sur ces 5 identifiants, pour une unité de quota.
3. On garde le premier résultat intégrable et non « conçu pour les enfants ».
4. Écriture qui ne remplace jamais une ligne manuelle.

**Plafonds**

- 10 recherches par compte et par jour (`hitRateLimit`), pour qu'un seul compte n'épuise pas le quota.
- Le quota de Google (100 recherches par jour, remise à zéro à minuit, heure du Pacifique) n'est pas recompté chez nous : sa réponse « quota dépassé » est traitée comme un plafond atteint.

Délai maximal de 8 secondes. Une erreur ou un plafond n'écrit rien. La clé est envoyée en en-tête, jamais dans l'adresse, et n'apparaît pas dans les journaux. Deux clics simultanés sur la même chanson peuvent coûter deux recherches : accepté, sans verrou.

**Configuration**

- `VIDEO_PROVIDER` : `youtube`, `fake` ou `none`. Vide : `youtube` si `YOUTUBE_API_KEY` est là, sinon `fake` hors production et `none` en production.
- `fake` est refusé en production hors de localhost (`productionEnv.ts`).
- Avec `none`, seul le lien YouTube Music s'affiche.

## 6. Modération

Sur la fiche, pour un modérateur (`canModerate`), un bloc replié « Gérer la vidéo » :

- **Coller un lien** (`youtube.com/watch`, `youtu.be`, `music.youtube.com`) : seul l'identifiant de 11 caractères est gardé ; la vidéo est vérifiée (existe, intégrable, pas « conçue pour les enfants ») avant l'enregistrement.
- **Désactiver** : plus de lecteur pour cette chanson.
- **Revenir à la recherche automatique** : la ligne est effacée.

Les actions serveur revérifient le droit. Pour signaler une mauvaise vidéo ou un problème de droits, le formulaire « Signaler » actuel suffit (motif « Autre » ou « Droits d'auteur ») ; le modérateur ouvre la fiche depuis le signalement.

## 7. Sécurité

La politique de sécurité du contenu gagne une seule ligne : `frame-src https://www.youtube-nocookie.com`. Les scripts ne changent pas. Aucun script de YouTube n'est chargé dans nos pages.

## 8. Pages juridiques (français et arabe)

- **Conditions** : utiliser le lecteur vaut acceptation des [conditions de YouTube](https://www.youtube.com/t/terms).
- **Confidentialité** : Ghnaya utilise les services d'API de YouTube ; lien vers les [règles de Google](https://policies.google.com/privacy) ; le serveur envoie à Google le titre et l'artiste, sans donnée de compte ; à l'affichage d'une vidéo, Google reçoit l'adresse IP et des données du navigateur et peut déposer des cookies ou du stockage ; l'accord est gardé dans le stockage local.
- La section « Cookies » ne peut plus dire « sans traceur » sans cette réserve.
- Nouvelle date de version.

## 9. Tests

- **Unités** : lecture d'un lien collé (formes acceptées et refusées) ; choix de la vidéo parmi les résultats.
- **Avec la base** : états de la table ; une recherche ne remplace pas un choix manuel ; plafond et quota dépassé ; effacement par la tâche de nuit.
- **En-têtes** : la nouvelle directive.
- **Bout en bout** (`VIDEO_PROVIDER=fake`, requêtes vers YouTube interceptées) : accord puis iframe ; aucune requête vers Google avant l'accord ; visiteur sans bouton pour une chanson jamais cherchée.

## 10. Mise en ligne

1. Migration de la base.
2. `YOUTUBE_API_KEY` dans Vercel (projet Google `ghnaya`, clé limitée à YouTube Data API v3), et `.env.example` et le guide d'exploitation à jour.
3. Le code et les pages juridiques partent ensemble.

## 11. Hors périmètre

- Remplir le catalogue à l'avance, ou demander plus de quota.
- Lecteur dans le plein écran (« Chanter »).
- Lecteur qui reste à l'écran quand on fait défiler les paroles. À partir de 1024 px il est au-dessus des paroles, dans la colonne de droite : dans la colonne collante, il était coupé à 1280 × 720.
- Reprendre la vidéo d'une chanson absorbée par une fusion de doublons.
- Motif de signalement propre à la vidéo.
- Autres services (Deezer, Spotify, etc.).

## 12. À valider

1. **Vidéos non officielles.** Le lecteur officiel est autorisé, mais une mise en ligne peut elle-même enfreindre des droits. On compte sur le signalement et la désactivation.
2. **Sauvegardes.** Une copie de la base garde les identifiants jusqu'à 30 jours de plus. Proposé : l'accepter, ils n'y sont pas utilisés.
3. **Prévenir les membres.** La politique de confidentialité promet une annonce avant un changement important. Proposé : l'encart d'accord en tient lieu, puisque rien ne part vers Google avant. À confirmer avec la juriste, qui relit aussi les textes du § 8.
4. **Lecture des règles.** Les règles de marque de YouTube n'ont pas été lues ; à faire avant la mise en ligne.
