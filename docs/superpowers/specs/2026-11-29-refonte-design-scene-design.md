# Refonte du design de Ghnaya : direction « Scène » — Design

- **Date** : 2026-11-29
- **Statut** : design validé section par section, en attente de relecture de ce document.
- **Remplace** : la direction « médina contemporaine » de `.design/ghnaya/DESIGN_BRIEF.md` et ses tokens. Ces documents restent comme historique.
- **Maquettes** : `.superpowers/brainstorm/64416-1795978199/content/` (non versionnées), en particulier `section1-systeme.html` à `section6-autres-ecrans.html`.

## 1. Contexte et objectifs

Le design actuel fonctionne et passe l'audit d'accessibilité, mais il est jugé **fade et générique** : des cartes identiques avec chacune un bouton « Lire », peu de hiérarchie, une identité patrimoniale trop discrète pour se remarquer. Deux parcours gênent aussi à l'usage : **l'accueil** et **la recherche avec la page chanson**.

Objectifs :

1. Donner à Ghnaya une identité **moderne, festive, avec un ancrage tunisien léger**.
2. Repenser l'accueil pour qu'on **chante en un toucher** avant une séance.
3. Rendre la recherche plus directe (résultats pendant la frappe) et la page chanson plus claire.
4. Proposer **deux ambiances** au choix de l'utilisateur.
5. Garder tout ce qui marche : RTL et bascule FR/AR, lecteur de séance, accessibilité WCAG 2.2 AA.

**Critères de réussite**

- Depuis l'accueil, un membre ouvre le lecteur sur la séance du jour en **un toucher**.
- Tous les couples texte/fond des 4 combinaisons (2 ambiances × clair/sombre) et du lecteur passent le test de contraste automatique (§ 9).
- Aucune régression des parcours existants : les tests e2e actuels passent, adaptés aux nouveaux libellés et sélecteurs.
- La page s'affiche directement dans l'ambiance et le mode choisis, sans flash au chargement.

## 2. Décisions prises

| Sujet | Décision |
|---|---|
| Direction | B « Scène » : dégradés chauds servant de pochettes générées, typographie ronde et grasse, grande carte de séance, rails horizontaux |
| Ambiances | **B1 « Coucher de soleil »** par défaut (corail, ambre, violet) ; **B2 « Sidi Bou Saïd »** en option (cobalt, turquoise, or jasmin) |
| Modes | Système (défaut), Clair, Sombre, indépendants de l'ambiance |
| Interface | Readex Pro (arabe et latin dans un même dessin) |
| Police graphique | Reem Kufi 700, colorée par un dégradé CSS de l'ambiance. Pas Reem Kufi Ink (couleurs figées sur Safari, voir § 3.2) |
| Paroles | Noto Naskh Arabic, inchangée ; translittération en IBM Plex Sans, inchangée |
| Date de séance | Champ facultatif `session_at` sur les playlists de club, saisi par l'animateur |
| Logo | « La ligne qu'on chante » : cinq lignes de paroles centrées qui dessinent une onde de voix, celle du milieu pleine. Le nom à côté suit la langue : « ghnaya » en français, « غناية » en arabe (§ 3.6) |
| Lecteur | Fonctionnement inchangé ; habillage, progression et « À suivre » ajoutés |

## 3. Système visuel

### 3.1 Typographie

| Rôle | Police | Graisses | Usage |
|---|---|---|---|
| Interface | Readex Pro | 400, 500, 600, 700 | Tout le texte de l'interface, en arabe comme en latin. Titres 700, libellés 500 à 600, corps 400 |
| Graphique | Reem Kufi | 700 | Uniquement en grand (≥ 24 px) : filigrane de la carte de séance, lettre des pochettes, titre arabe de la page chanson, mot des états vides et de l'écran de fin. Jamais pour du texte courant |
| Paroles | Noto Naskh Arabic | 400, 500 | Paroles (page chanson et lecteur), inchangé |
| Translittération | IBM Plex Sans | 400, 500 | Ligne latine sous les paroles, inchangé |
| Code | IBM Plex Mono | 400 | Inchangé |

Règles conservées : une seule police web dans la pile de l'interface (la police de secours de `next/font` intercepterait sinon les lettres arabes), `letter-spacing: 0` en arabe, interligne 1,7 pour le corps arabe et 1,9 pour les paroles.

### 3.2 Texte en dégradé (Reem Kufi)

Une classe utilitaire `.text-gradient` applique `background: var(--gradient-text)` avec `background-clip: text` et `color: transparent`. Chaque ambiance définit `--gradient-text`.

Le texte en dégradé est **décoratif** : il est soit doublé d'un texte lisible (titre latin, libellé), soit marqué `aria-hidden`. Sur les pochettes et la carte de séance, les grandes lettres arabes sont en blanc translucide (opacité 0,2 à 0,3), jamais porteuses d'information seules.

Pourquoi pas Reem Kufi Ink : c'est une police couleur. Google Fonts sert du COLRv1 à Chrome et Firefox (palette recolorable avec `font-palette`) mais de l'OT-SVG aux couleurs figées (noir et rouge) à Safari, donc à tous les iPhone. `next/font` n'enregistre en plus qu'une seule des deux versions.

### 3.3 Couleurs

Les rôles sémantiques actuels sont conservés (`--color-bg-primary`, `--color-text-secondary`, `--color-accent-primary`, `--color-on-accent`, etc.). Seules leurs valeurs changent, et elles dépendent de l'ambiance et du mode.

**B1 « Coucher de soleil »**

| Rôle | Sombre | Clair |
|---|---|---|
| Page | `#0E0D12` | `#FAF7F2` |
| Cartes, champs | `#1A1920` | `#EFEAE3` |
| Texte | `#F4F1EA` (17,2:1) | `#17151C` (16,9:1) |
| Texte secondaire | `#C2BECB` (10,6:1) | `#48444F` (8,9:1) |
| Séparateurs | `#2A2830` | `#E4DED5` |
| Action | `#FF6B4A` | `#C93F22` (4,7:1 sur la page) |
| Texte sur action | `#17151C` (6,4:1) | `#FFFFFF` (5,0:1) |
| Dégradé principal | `radial-gradient(120% 90% at 100% 0%, #FFB547 0%, #FF6B4A 35%, #8A2BE2 75%, #2A1B4D 100%)` | idem |
| Texte en dégradé | `linear-gradient(100deg, #FFB547, #FF6B4A 45%, #8A2BE2)` | idem |

**B2 « Sidi Bou Saïd »**

| Rôle | Sombre | Clair |
|---|---|---|
| Page | `#0A1024` | `#F6F8FB` |
| Cartes, champs | `#141C38` | `#E8EDF5` |
| Texte | `#F4F1EA` (16,7:1) | `#17151C` (17,0:1) |
| Texte secondaire | `#C3C8DA` (11,3:1) | `#444957` (8,5:1) |
| Séparateurs | `#222B4A` | `#DCE3EE` |
| Action | `#4C8DFF` | `#1F5FBF` (5,7:1 sur la page) |
| Texte sur action | `#0A1024` (5,9:1) | `#FFFFFF` (6,1:1) |
| Accent secondaire | or jasmin `#F5D58A` (13,3:1 sur la page) | — |
| Dégradé principal | `radial-gradient(120% 90% at 100% 0%, #F5D58A 0%, #3FA9D9 30%, #1F5FBF 62%, #0B1E4D 100%)` | idem |
| Texte en dégradé | `linear-gradient(100deg, #F5D58A, #3FA9D9 45%, #1F5FBF)` | idem |

**Règle découverte en calculant les contrastes :** le blanc sur `#FF6B4A` ne fait que 2,8:1, et sur `#4C8DFF` 3,2:1. En sombre, les boutons d'action portent donc un **texte foncé**. Le blanc n'est utilisé sur l'action qu'en mode clair, où l'action est plus foncée.

Le texte secondaire atteint 7:1 sur la page, car il colore aussi la ligne latine des paroles sur la fiche chanson (exigence « paroles ≥ 7:1 » du test existant). La palette complète, rôle par rôle (fonds tertiaire et sélectionné, texte tertiaire, liens, bords, focus, survol, statuts, voile), est fixée dans le plan d'implémentation et vérifiée par le test de contrastes.

Les couleurs de statut (succès, avertissement, erreur, info) gardent leurs rôles. Leurs valeurs sont revérifiées dans les 4 combinaisons par le test du § 9. Le vert n'apparaît que dans les statuts, jamais comme couleur d'ambiance.

### 3.4 Pochettes générées

Chaque playlist, club et chanson reçoit une pochette : un dégradé à 135° choisi dans une gamme de 5 dégradés propre à l'ambiance, et la première lettre arabe du nom (ou du titre) en Reem Kufi blanc.

- Le choix du dégradé est déterministe : un hachage du nom, comme les couvertures actuelles (`src/components/club/cover.ts`).
- Si le nom n'a pas de lettre arabe, on prend sa première lettre latine.
- Gammes : B1 `#FF6B4A→#8A2BE2`, `#FFB547→#C8452D`, `#B57BFF→#5B2BB8`, `#FF8A66→#6B2BD9`, `#FFC266→#E0453A` ; B2 `#3FA9D9→#0B1E4D`, `#F5D58A→#1F5FBF`, `#8FD3E8→#2F6BFF`, `#5EC2E6→#163A8C`, `#E9C46A→#2A4FA8`.
- La lettre est décorative (`aria-hidden`). Le nom figure toujours à côté, en texte lisible.
- Conséquence assumée : une même pochette peut différer d'un membre à l'autre selon son ambiance.

Les couvertures zellige (`ClubCover`, `ZelligeMotif`) sont retirées.

### 3.5 Formes, ombres, mouvement

| Élément | Rayon |
|---|---|
| Boutons, pastilles, sélecteurs segmentés | pilule (`9999px`) |
| Champs | 16 px |
| Cartes de liste | 20 px |
| Carte de séance, en-têtes en pochette | 24 px |
| Pochettes | 16 à 18 px selon la taille |
| Actions icônes | ronds de 44 px (48 px dans le lecteur) |

Ombres : aucune en sombre (la profondeur vient des surfaces plus claires), ombres douces en clair. Le mouvement garde les durées et courbes actuelles, sans rebond, et le respect de `prefers-reduced-motion`. Cibles tactiles de 44 px minimum.

### 3.6 Logo « La ligne qu'on chante »

Choisi le 29/11/2026 après trois tours de pistes (maquettes `logo-pistes`, `logo-bulles`, `logo-chant`, `logo-onde` et `logo-ligne-chantee`). La bulle de parole a été écartée parce qu'elle évoque une messagerie, et les notes seules parce qu'elles ressemblent aux icônes des apps de streaming.

- **Le signe** : cinq lignes arrondies, centrées, de longueurs 22, 46, 64, 40 et 18 (sur une grille de 100), qui dessinent une onde de voix. De près, ce sont des vers. La ligne du milieu est pleine et les autres atténuées (opacité 0,6), comme la ligne chantée dans le lecteur.
- **En petit** (moins de 28 px) : trois lignes plus épaisses (34, 66, 34), celle du milieu pleine.
- **Icône d'app** : le signe en blanc sur une tuile au dégradé de Coucher de soleil (`--gradient-hero` de B1). Elle ne suit pas l'ambiance (§ 4.3). La même tuile sert au favicon (32 px, version petite), au manifeste (192 et 512), à l'icône Apple (180, carré plein) et à l'icône « maskable » (512, signe réduit dans la zone de sécurité).
- **Dans l'interface** : le signe aux lignes remplies d'un dégradé linéaire de B1 (ambre, corail, violet), à côté du nom. Dans les grandes illustrations (connexion, lecteur vide, erreur globale), la tuile.
- **Une couleur** : le signe en `currentColor`, pour les e-mails et l'impression.
- **Le nom suit la langue de l'interface** : « ghnaya » en Readex Pro 700 en français, « غناية » en Reem Kufi 700 en arabe. Le signe reste le même et se place au début de la ligne (à droite en arabe).
- Les couleurs du logo sont fixes : il garde le visage de Coucher de soleil dans les deux ambiances. Logos et icônes ne sont pas soumis aux exigences de contraste, mais le nom reste en `text-ink`.

## 4. Ambiances et réglages

### 4.1 Écran « Apparence »

Nouvel écran `/moi/apparence`, accessible depuis Moi :

- **Ambiance** : deux cartes avec un aperçu (dégradé principal et filigrane « غناية »), un nom et une courte description. Coucher de soleil est marquée « par défaut ».
- **Mode** : sélecteur segmenté Système, Clair, Sombre. Aide : « Système suit le réglage du téléphone. »
- **Lecteur de séance** : un texte rappelle que le lecteur reste sombre par défaut, garde son propre bouton clair/sombre et prend les accents de l'ambiance.

Le changement s'applique immédiatement, sans rechargement, en mettant à jour les attributs de `<html>`.

Le sélecteur de langue (`LocaleSwitcher`) quitte l'en-tête. La langue se règle depuis l'entrée « Langue » de Moi, qui existe déjà.

### 4.2 Enregistrement

- **Colonnes** ajoutées à `users`, facultatives : `ambiance` (enum `soleil | sidi_bou_said`) et `color_mode` (enum `system | light | dark`). `NULL` veut dire « jamais choisi ».
- **Cookie** `ghnaya-apparence` (valeur `<ambiance>.<mode>`, un an, `SameSite=Lax`), lu par `src/app/layout.tsx` côté serveur pour poser `data-ambiance` et, si le mode n'est pas « système », `data-theme` sur `<html>`.
- **Connecté** : le choix est écrit dans le compte et dans le cookie. À l'affichage, chaque réglage vaut celui du compte s'il est renseigné, sinon celui du cookie, sinon la valeur par défaut. Un choix fait avant la connexion est donc gardé tant que le compte n'en a pas.
- **Visiteur** : cookie seul.
- Un cookie absent ou invalide revient aux valeurs par défaut.
- Les mêmes valeurs servent partout : `soleil` / `sidi_bou_said` pour l'ambiance (enum, cookie, `data-ambiance`) et `system` / `light` / `dark` pour le mode (enum et cookie ; `data-theme` vaut `light` ou `dark`, et il est absent en mode système).

### 4.3 Ce qui ne suit pas l'ambiance

Logo, icône d'app (`icon.tsx`, `apple-icon.tsx`), manifeste, e-mails et images de partage restent en Coucher de soleil, pour que la marque garde un seul visage.

### 4.4 Découverte

Un encart sur Moi, affiché une seule fois (fermeture mémorisée dans le `localStorage`), signale que l'ambiance Sidi Bou Saïd existe et mène à Apparence. Rien n'est imposé à l'inscription.

## 5. Accueil

### 5.1 Membre

De haut en bas :

1. **En-tête** : logo (signe et nom) et avatar (lien vers Moi).
2. **Champ de recherche** : un toucher ouvre `/recherche` avec le clavier ouvert.
3. **Carte de séance** (dégradé principal, filigrane « غناية ») :
   - étiquette : club et date relative (« Ce soir · 20 h 30 », « Demain », « Jeudi », « Dans 5 jours ») ou, sans date, « modifiée hier » ;
   - nom de la playlist, nombre de chansons, « préparée par » ;
   - boutons **Chanter** (lecteur sur la position 1) et **Programme** (page de la playlist).
4. **Rail « Autres séances »** : les autres playlists de ses clubs, en pochettes, avec « Tout voir » au-delà de 5.
5. **Rail « Vos playlists »** : ses playlists personnelles, avec « Tout voir » au-delà de 5.

### 5.2 Choix de la séance mise en avant

Parmi les playlists des clubs de la personne :

1. la playlist datée dont `session_at` est la plus proche dans le futur, ou dans le passé de moins de 3 h (« En cours ») ;
2. à défaut, la playlist la plus récemment modifiée (`updated_at`).

Une playlist vide peut être mise en avant ; « Chanter » est alors désactivé et « Programme » devient l'action principale.

### 5.3 Autres situations

- **Animateur** : « Modifier » remplace « Programme » sur la carte de séance ; une tuile « + Nouvelle séance » ouvre le rail.
- **Sans club** : la carte de séance devient une invitation (« Rejoignez votre club », « J'ai un lien d'invitation » → `/clubs`) ; pour un animateur, le bouton secondaire « Créer un club » s'ajoute. Rail « Vos playlists » avec une tuile « + Nouvelle playlist ».
- **Visiteur** : « غناية » en Reem Kufi dégradé, l'accroche « Les paroles pour chanter ensemble » et le sens du nom, le champ de recherche, trois promesses courtes, et « Se connecter » dans l'en-tête.

### 5.4 Écran large

*(Modifié le 04/12/2026.)* À partir de 768 px, les pages de listes remplissent l'écran (1 280 px max, barre du haut alignée) :

- accueil : carte de séance pleine largeur, rails en 4 colonnes, 6 à partir de 1 024 px (de même sur la page d'un club) ;
- recherche, artiste, mes playlists, clubs : cartes sur 2 colonnes, 3 à partir de 1 024 px ;
- playlist (consultation), playlists plus anciennes d'un club, mes contributions, files de modération : 2 colonnes, dans le sens de lecture.

*(Modifié le 05/12/2026.)* À partir de 1 024 px, les fiches, les formulaires et les réglages passent sur deux colonnes dans la même largeur ; en dessous, ils gardent la colonne de 640 px :

- fiche chanson : en-tête et « Chanter » (qui restent à l'écran) à côté des paroles ;
- proposer, corriger, ajouter ou modifier une chanson : titres et artistes à côté des paroles ;
- signaler, traiter un signalement : le contenu à côté du formulaire ;
- « Moi », compte, apparence, membres et réglages d'un club, édition d'une playlist ;
- relire une proposition : les différences sur toute la largeur.

La connexion, les pages légales, la création et l'invitation d'un club, les états vides et d'erreur, les feuilles et les toasts gardent une colonne étroite ; le lecteur garde ses 720 px.

### 5.5 Date de séance

- Migration : `playlists.session_at timestamptz NULL`. Le champ n'a de sens que pour une playlist de club ; il est ignoré et masqué pour une playlist personnelle.
- Saisie dans l'édition de la playlist (animateur) : « Date de la séance (facultatif) », jour et heure, avec une aide sur son affichage, et un moyen de l'effacer.
- Affichage relatif dans le fuseau du téléphone : « Ce soir » / « Aujourd'hui », « Demain », le nom du jour dans les 6 jours, sinon la date courte. Même logique en arabe.
- La date apparaît aussi en tête de la page de la playlist et sous la tuile dans les rails.

## 6. Recherche et page chanson

### 6.1 Recherche

- **Résultats pendant la frappe** : la liste se met à jour environ 300 ms après la dernière frappe, sans validation. L'adresse (`?q=`) suit, en remplaçant l'entrée d'historique, pour que le retour arrière et le partage marchent. Sans JavaScript, le formulaire actuel (validation explicite) continue de fonctionner. La limite de requêtes actuelle s'applique.
- **Champ vide** : l'aide « Arabe ou arabizi, avec ou sans voyelles : écrivez comme vous voulez », les **recherches récentes** (les 5 dernières, gardées dans le `localStorage`, chacune supprimable) et les exemples actuels en pastilles.
- **Résultats** : nombre de chansons, filtre de dialecte (pastille actuelle), puis pour chaque chanson sa pochette, son titre avec le passage trouvé surligné, ses artistes et son dialecte, l'extrait de paroles s'il y a lieu, et un bouton « + » qui ouvre la feuille « Ajouter à une playlist » actuelle. La pagination actuelle est conservée.
- **Aucun résultat** : « ؟ » en Reem Kufi dégradé, « Pas encore dans Ghnaya », un conseil, puis **Proposer cette chanson** (`/contribuer?titre=<requête>`, déjà géré) et, si un dialecte filtre la liste, « Effacer le filtre ».
- **Honnêteté** : l'interface ne prétend pas convertir l'arabizi en arabe. Le moteur compare une clé de consonnes commune aux deux écritures, sans traduire la requête.

### 6.2 Page chanson

- **En-tête en pochette** (dégradé de l'ambiance qui se fond dans la page) : retour, menu ⋯, titre arabe en Reem Kufi blanc, titre latin en Readex Pro 700. Une chanson sans titre arabe montre le titre latin seul, en grand.
- Sous l'en-tête : artistes (liens) et pastille de dialecte.
- **Actions** : **Chanter** (lecteur), **+** (ajouter à une playlist), **↗ Partager** (nouveau : `navigator.share`, sinon copie du lien avec un toast).
- **Écriture des paroles** : sélecteur segmenté à 3 positions, عربي / Arabe + latin / Latin, qui reprend la logique de `TranslitToggle` (génération, état « en cours », invitation à se connecter pour un visiteur). La mention « Translittération automatique, peut contenir des erreurs » reste sous les paroles.
- **Barre compacte** : quand l'en-tête sort de l'écran, une barre fixe en haut montre la mini-pochette, le titre, l'artiste et « Chanter ».
- **Pied** : source, « Proposer une correction », « Signaler » (inchangés). Le menu ⋯ donne aussi accès à ces deux actions.

## 7. Lecteur de séance

Tout le fonctionnement actuel de `ReaderShell` est conservé :

- glissement et boutons précédent / suivant ;
- écran maintenu allumé (`useWakeLock`) ;
- contrôles qui s'effacent ;
- tailles A− / A+ (6 crans) ;
- mode d'écriture ;
- thème clair / sombre propre au lecteur ;
- note de l'animateur repliable ;
- adresse qui suit la position ;
- écran de fin ;
- annonces pour lecteurs d'écran.

Changements :

- **Couleurs** : fond `#120F18` en B1 et `#0A1633` en B2 ; accent `#FF8A66` en B1 et or jasmin `#F5D58A` en B2. Le thème clair du lecteur suit le mode clair de l'ambiance. Contraste des paroles : 16,5:1 en B1, 15,6:1 en B2.
- **Lueur d'ambiance** : un dégradé radial discret dans le coin haut, hors de la zone des paroles.
- **Progression** : un segment par chanson sous la barre du haut, les segments lus en accent. Au-delà de 20 chansons, une barre continue.
- **À suivre** : une carte au-dessus des contrôles, avec la mini-pochette, le titre et la position de la chanson suivante ; la toucher passe à la suivante. Absente pour une chanson seule et sur la dernière. Elle s'efface avec les contrôles.
- **Écran de fin** : « يعيشك » en Reem Kufi dégradé, « Séance terminée », « Recommencer » et « Fermer ».
- Bouton suivant en accent plein, les autres contrôles en surface translucide.

## 8. Autres écrans

Les parcours ne changent pas. Les écrans prennent le nouveau style par les composants partagés et quelques ajustements :

- **Club** : la pochette du club en en-tête, les avatars des membres (3 plus un compteur), les séances en rail avec « + Nouvelle » pour l'animateur, le lien d'invitation.
- **Playlist** : un en-tête en pochette avec la date de séance, « Chanter », « Copier dans mes playlists », « Partager », puis la liste numérotée avec les mini-pochettes et les notes de l'animateur en couleur d'accent.
- **Édition de playlist** : le champ de date (§ 5.5). L'ordre ▲▼, les notes et le retrait ne changent pas.
- **Moi** : le menu regroupé en cartes (contenus ; Apparence, Langue, Compte ; droits, déconnexion), et l'encart de découverte (§ 4.4).
- **Connexion** : « غناية » en dégradé. Le lien par e-mail et Google ne changent pas.
- **Modération** : mêmes écrans ; la comparaison reste sur 2 colonnes en écran large. Ajouts et suppressions restent signalés par un barré ou un libellé, pas seulement par une couleur.
- **États vides, erreurs, 404** : une grande lettre ou un mot en Reem Kufi dégradé remplace le motif zellige.
- **Pastilles de statut** : toujours un libellé en plus de la couleur.
- **Navigation** : barre d'onglets en bas sur mobile, barre du haut en écran large, comme aujourd'hui. Libellés inchangés (« Mon club » pour un membre, « Clubs » pour un animateur).
- Composants restylés : `Badge`, `Sheet`, `Toast`, `EmptyState`, `SubTabs`, `Pagination`, `Skeleton`, `StatusNotice`, `Avatar`, champs de `src/components/form/`, `PageHeader`, `TabBar`, `PlaylistCard` (devient une tuile de rail), `SongResultItem`, `PlaylistRow`.

## 9. Mise en œuvre

### 9.1 Architecture

- **Tokens** (`src/app/design-tokens.css`) : un bloc par combinaison, sélectionné par `[data-ambiance]` et `[data-theme]` sur `<html>`. Le mode Système reprend la même logique `prefers-color-scheme` qu'aujourd'hui. Nouveaux tokens : `--gradient-hero`, `--gradient-text`, `--gradient-glow`, `--cover-1` à `--cover-5`, et les rayons. Les tokens du lecteur (`[data-reader]`) dérivent de l'ambiance.
- **Polices** (`src/app/fonts.ts`) : Readex Pro (sous-ensembles arabe, latin, latin-ext ; 400 à 700) remplace IBM Plex Sans Arabic ; Reem Kufi passe en 700. Les noms de variables CSS sont mis à jour dans les tokens.
- **Préférences** : un module `src/lib/appearance/` (lecture et validation du cookie, valeurs par défaut, action serveur d'écriture) et un composant client qui applique le choix immédiatement.
- **Pochettes** : un composant `GradientCover` (taille, nom, type) remplace `ClubCover`, avec un hachage partagé dans `src/lib/`.
- **Avant d'écrire du code** : lire dans `node_modules/next/dist/docs/` les guides utiles (cookies, `layout`, actions serveur, `next/font`), comme le demande `AGENTS.md`.

### 9.2 Ordre des travaux

Des tranches verticales, chacune livrable et testée :

1. Tokens B1, polices, logo « La ligne qu'on chante » et icônes : toute l'app prend le style « Scène ».
2. Pochettes générées, états vides, écrans d'erreur.
3. Écran Apparence, ambiance B2, enregistrement (colonnes, cookie, layout), langue déplacée dans Moi, encart de découverte.
4. Accueil : carte de séance, rails, migration `session_at` et champ d'édition, situations sans club et visiteur.
5. Recherche en direct, recherches récentes, écran sans résultat.
6. Page chanson : en-tête en pochette, sélecteur d'écriture, barre compacte, partage.
7. Lecteur : couleurs d'ambiance, lueur, progression, « À suivre », écran de fin.
8. Écrans restants, écran large, finitions.
9. Revue de design et audit d'accessibilité complets, mise à jour de `.design/`.

## 10. Tests et vérification

- **Contrastes (test unitaire)** : il lit les valeurs des tokens pour les 4 combinaisons et le lecteur (2 ambiances × 2 thèmes), et vérifie chaque couple déclaré texte/fond : texte ≥ 4,5:1, éléments graphiques et bords de champs ≥ 3:1, paroles ≥ 7:1.
- **Unitaires** : choix de la séance mise en avant (§ 5.2), date relative en FR et en AR, lecture du cookie d'apparence, choix du dégradé des pochettes, recherches récentes.
- **Intégration** : migration et lecture / écriture de `session_at`, des colonnes d'apparence, et de la préférence à la connexion.
- **E2E (Playwright)** : les tests actuels, adaptés ; nouveaux tests pour le changement d'ambiance (persistance après rechargement, sans flash), la date de séance (saisie par l'animateur, affichage sur l'accueil d'un membre), la recherche en direct, et le partage.
- **Captures de revue** : les écrans clés dans les 4 combinaisons, en FR et en AR, à 375 et 1280 px, rangées dans `.design/ghnaya/screenshots/`.
- **Manuel** : sur un vrai iPhone (Safari) et un Android, vérifier le rendu de Reem Kufi en dégradé, les polices arabes, le partage natif et l'absence de flash (procédure https de la mémoire projet).

## 11. Hors périmètre

- Nouvelles fonctions au-delà de la date de séance, du partage, de la recherche en direct et des recherches récentes : pas d'historique d'écoute, pas de popularité, pas de recherche d'artistes séparée.
- Une ambiance par club, ou plus de deux ambiances.

## 12. Risques et parades

| Risque | Parade |
|---|---|
| Ressemblance avec les apps de streaming | Pas de lecture audio, pas de pochettes d'album réelles. Le vocabulaire reste celui de la séance (« Chanter », « Programme », « À suivre » dans un lecteur de paroles) |
| Contrastes cassés par une nouvelle couleur | Test unitaire de contrastes obligatoire en CI |
| Flash de la mauvaise ambiance au chargement | Attributs posés côté serveur depuis le cookie, avant tout rendu |
| Les dégradés coûtent en lisibilité | Sur un dégradé, le texte blanc (étiquette, titre, nombre de chansons) se place dans la zone sombre (en bas à gauche, extrémité violette ou bleu nuit, ≥ 5,9:1 avec le blanc) ; le test de contraste vérifie ces couleurs d'extrémité. Aucun paragraphe sur un dégradé |
| Coût de vérification doublé (4 combinaisons) | Tokens seuls responsables des couleurs, test automatique, captures scriptées |
| Date de séance oubliée ou fausse | Champ facultatif, repli sur la playlist modifiée le plus récemment, date effaçable |
