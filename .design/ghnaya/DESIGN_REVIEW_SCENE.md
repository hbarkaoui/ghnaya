# Revue de design : la refonte « Scène » de Ghnaya (غناية)

- **Comparée à** : la spec `docs/superpowers/specs/2026-11-29-refonte-design-scene-design.md` (elle remplace `DESIGN_BRIEF.md`), les tokens `src/app/design-tokens.css` et les arbitrages « Ruling » du plan 6 (`.superpowers/sdd/2026-11-29-plan-6-refonte-scene/progress.md`).
- **Direction** : B « Scène », ambiances B1 « Coucher de soleil » (défaut) et B2 « Sidi Bou Saïd », modes clair et sombre.
- **Date** : 30/11/2026.
- **Code revu** : branche `claude/scene-implementation-6b1f27` après les tâches 1 à 15 du plan 6, build de production (`pnpm build && pnpm start -p 3000`) sur la base `ghanni_test_plan6` remplie par `pnpm seed:demo`.

## Synthèse

La refonte tient sa promesse. L'accueil d'un membre s'ouvre sur la carte de séance (« Ce soir · 20 h 30 », « Chanter » en blanc sur le dégradé) : on chante en un toucher. Les deux ambiances ont chacune leur caractère, en clair comme en sombre, sans couleur en dur hors des exceptions commentées. Le miroir arabe reste soigné et le lecteur garde ses paroles en grand avec, en plus, la progression et « À suivre ».

Le seul défaut bloquant était l'**édition de playlist à 375 px** : le champ de date et « Effacer la date » débordaient, et toute la page défilait à l'horizontale (421 px en français, 399 en arabe). Il est corrigé, comme cinq écarts plus petits trouvés sur les captures et au clavier, et les quatre retouches demandées par l'orchestrateur. Le reste relève du polissage et des vérifications à faire sur de vrais téléphones.

## Méthode

- **Captures scriptées** : `tsx scripts/screenshots-scene.ts` (Playwright, Chromium sans interface). Le script se connecte par lien magique avec les comptes de démonstration, lus dans `scripts/demo/demoData.ts` (Leïla membre, Sami animateur, Nour sans club, Rania modératrice), comme `tests/e2e/support/signIn.ts` ; code commun dans `scripts/scene/support.ts`. Il pose ensuite les cookies `locale` et `ghnaya-apparence` (`<ambiance>.<mode>`) avant chaque navigation.
  - 17 écrans × FR/AR × 2 ambiances × clair/sombre × 375 et 1280 px = **272 captures**, à hauteur d'écran (Ruling R21), `prefers-reduced-motion: reduce`.
  - Nom : `screenshots/scene-<écran>-<fr|ar>-<soleil|sidi_bou_said>-<light|dark>-<375|1280>.png`.
  - Contrôle automatique sur chaque capture : statut HTTP, erreurs JavaScript, `scrollWidth` ≤ largeur. Seule l'édition à 375 px a échoué (C1) ; après correction, les 272 captures passent.
  - Préparation : les commandes exactes (base, `pnpm seed:demo`, build, serveur) sont dans l'en-tête du script. Avec `DATABASE_URL` sur localhost, le script date lui-même « Séance du jeudi » (Les Jasmins) à ce soir 20 h 30, heure de Tunis, pour montrer « Ce soir · 20 h 30 ». Il donne l'astuce de mise en veille du lecteur pour lue (Chromium sans interface n'a pas de Wake Lock) et pose deux recherches récentes.
  - Limite des liens de connexion (table `rate_limits` : 5 par adresse en 15 min, 20 par IP en une heure, vite atteinte après un passage des tests e2e) : le script s'arrête avec un message qui cite la table. Il ne la vide jamais ; la commande pour le faire à la main est dans son message et son en-tête.
- **Clavier et texte à 200 %** : `tsx scripts/a11y-scene.ts`, même préparation. Vraies frappes (Tab, Entrée, flèches) sur l'accueil, la recherche, la chanson et le lecteur, en Coucher de soleil sombre à 375 px et clair à 1280 px ; pour chaque arrêt, l'élément, sa taille et son anneau. Le script échoue sur un arrêt sans anneau ou de moins de 24 × 24 px, sur une navigation au clavier qui n'aboutit pas, et sur un défilement horizontal à 200 %.
  - Le **zoom du texte à 200 % est simulé** en doublant la taille de police racine (`html { font-size: 200% }`). C'est l'effet du réglage « taille du texte » du navigateur, puisque les tailles sont en rem ; ce n'est pas le zoom de page.
  - Captures à la taille de la fenêtre, prises après toutes les corrections.
- **Code** : recherche des couleurs en dur, des couleurs Tailwind brutes, des variantes `max-*`, de Reem Kufi en petit.
- **Hors de portée de l'agent** (Ruling R5) : VoiceOver sur iPhone et les vrais téléphones. Voir « À faire à la main ».

## Suivi des corrections (30/11/2026)

Numérotation : **C** pour les constats corrigés pendant cette revue, **E** pour « à corriger ensuite », **P** pour « possible ». Les renvois « constat n du 20/11 » visent `DESIGN_REVIEW.md`.

| N° | Constat | Statut | Changement |
|---|---|---|---|
| C1 | Édition de playlist : la page déborde à 375 px | **Corrigé** | `SessionAtField.tsx` : rangée `flex-wrap`, champ `min-w-0 flex-1 basis-60`. « Effacer la date » passe sous le champ. |
| C2 | Recherche en arabe : l'indication du champ vide est calée à gauche, « … » en tête | **Corrigé** | `LiveSearchField.tsx` : `dir="auto"` seulement quand le champ est rempli. Vide, il garde le sens de la page. |
| C3 | Recherches récentes : une requête arabe retourne toute la ligne (icône à droite en français) | **Corrigé** | `RecentSearches.tsx` : `dir="auto"` sur le texte seul. |
| C4 | Recherche au clavier : Tab s'arrête sur le bouton « Chercher » invisible (1 × 1 px) | **Corrigé** | `tabIndex={-1}` sur ce bouton `sr-only`. Entrée dans le champ suffit, et le formulaire marche toujours sans JavaScript. |
| C5 | Chanson en arabe : le titre latin sous la pochette est aligné à gauche | **Corrigé** | `SongHero.tsx` : le bloc garde le sens de la page, seul le titre est isolé (`<bdi dir="ltr">`). Idem pour une chanson sans titre arabe. |
| C6 | Chanson avec le texte à 200 % : « Chanter » et les deux boutons ronds débordent (531 px) | **Corrigé** | `SongHero.tsx` : rangée d'actions en `flex-wrap`. |
| C7 | Tuiles des rails : « Les Jasmins · » se coupe après le point, et sur la page du club le nom du club est répété sous chaque tuile (constat 6 du 20/11) | **Corrigé** | `PlaylistRail.tsx` : « · n chansons » insécable ; option `showClub={false}` passée par `clubs/[slug]/page.tsx`. |
| C8 | Playlist : le bouton rond « Partager » reste seul sur sa ligne | **Corrigé** | `playlists/[id]/page.tsx` : « Modifier », « Copier dans mes playlists » et « Partager » sur une même ligne qui passe à la ligne. |
| C9 | Connexion : la tuile du logo manque au-dessus de « غناية » (spec § 3.6, Ruling R20) | **Corrigé** | `SignInLayout.tsx` : `<LogoMark size={64} variant="tile" />` puis le mot en dégradé, tous deux décoratifs. |
| C10 | Club : le lien des avatars s'appelle « Membres », comme le sous-onglet | **Corrigé** | Nouvelle clé `clubs.members.seeAll` (« Voir les {n} membres » / « عرض الأعضاء ({n}) », au pluriel ICU). `tests/e2e/clubs.spec.ts` : plus de `.first()`, et le nouveau nom est vérifié. |
| C11 | `tokenContrast.test.ts` parle de lignes « barrées » dans le diff | **Corrigé** | Commentaire : lignes signées « + » ou « − » et nommées par un libellé. |
| C12 | « + Nouvelle séance » n'était vérifiée que par son `href` | **Test ajouté** | `tests/e2e/home.spec.ts` : depuis `/`, Sami touche la tuile ; la page du club s'ouvre avec « Nom de la playlist » visible, sans rechargement (marque posée sur `window`). |

## À corriger (Must fix)

Tous traités, voir le suivi : C1 (débordement de l'édition), C4 et C6 (clavier et texte à 200 %), C9 (tuile de la connexion). Preuves après correction : `scene-edition-{fr,ar}-*-375.png`, `scene-connexion-*.png`, `scene-a11y-focus-recherche-*.png` (C4), `scene-a11y-zoom200-chanson-{fr,ar}-soleil-light-375.png` (C6).

## À corriger ensuite (Should fix)

E1. **La barre d'onglets marque « Moi » sur la playlist d'un club.** Constat 3 du 20/11, toujours vrai : `TabBar` décide d'après le chemin seul. Preuve : `scene-playlist-fr-soleil-light-375.png`, `scene-edition-*-375.png`. Hors du périmètre de la refonte (la spec garde la navigation), mais visible à chaque séance.
E2. **« préparée par » n'apparaît jamais sur la carte de séance.** Le composant l'affiche (`SessionHero.tsx:56`), mais `pnpm seed:demo` ne renseigne pas le créateur des playlists (`createdByName` vaut `null`, déjà noté au rapport de la tâche 10). Corriger les données de démonstration pour que la revue et les démonstrations montrent la spec § 5.1 en entier.
E3. **Recherche vide : deux aides qui disent presque la même chose.** « Titre, artiste ou paroles, en arabe ou en lettres latines » puis « Arabe ou arabizi, avec ou sans voyelles : écrivez comme vous voulez ». Garder la seconde (texte de la spec § 6.1). Preuve : `scene-recherche-vide-*-375.png`.
E4. **Le passage trouvé n'est pas surligné dans le titre des résultats** (spec § 6.1 : « son titre avec le passage trouvé surligné »). Seul l'extrait de paroles l'est. La correspondance passe par une clé de consonnes, il faut donc retrouver le passage dans le titre affiché. Preuve : `scene-recherche-resultats-*.png`.
E5. *(Obsolète depuis le 2026-12-03 : la page de présentation n'a plus ce champ.)* **Accueil visiteur à 375 px : l'indication du champ est coupée** (« Cherchez en arabe ou en ar… »). Raccourcir le texte (« Arabe ou arabizi ») ou le laisser passer sur deux lignes. Preuve : `scene-accueil-visiteur-fr-*-375.png`.
E6. **Texte à 200 % : les libellés de la barre d'onglets se touchent** (« AccueilChercher », « الرئيسيةابحث ») et « Mon club » passe sur deux lignes. La page ne défile plus à l'horizontale après C6, mais la barre d'onglets mériterait de passer aux icônes seules, ou d'espacer ses libellés, au-delà d'une certaine taille. Preuves : `scene-a11y-zoom200-*.png`.
E7. **Édition : « Ajouter des chansons » passe sur deux lignes à côté de « Terminer »** à 375 px (constat 5 du 20/11, toujours vrai). Preuve : `scene-edition-fr-*-375.png`.

## Améliorations possibles (Could improve)

P1. **Le voile des cartes en dégradé ternit les couleurs.** Le `--hero-scrim` (noir à 50 %) couvre toute la carte de séance, l'en-tête de la chanson et celui de la playlist. Le contraste est sûr partout (le blanc reste au-dessus de 5:1 même sur le coin or de Sidi Bou Saïd), mais l'ambre et l'or virent au brun. Piste : un voile en dégradé, plein en bas à gauche (zone du texte, spec § 12) et nul dans le coin éclairé. À revérifier avec le test de contraste si on y touche. Preuves : `scene-accueil-membre-fr-soleil-light-1280.png`, `scene-chanson-fr-sidi_bou_said-light-375.png`.
P2. **Lettre des mini-pochettes en dessous de 24 px.** Les pochettes `xs` et `sm` (32 et 40 px : listes, « À suivre », promesses du visiteur) portent leur lettre en Reem Kufi à 14 et 18 px, sous le seuil de la spec § 3.1. Elle est décorative (`aria-hidden`), mais « أ » s'y lit comme un « i » latin dans « À suivre ». Piste : pas de lettre en dessous de 48 px, ou Readex Pro à ces tailles. Preuve : `scene-lecteur-fr-soleil-light-375.png`.
P3. **Pas de tuile « + Nouvelle playlist » sur l'accueil sans club** (spec § 5.3). C'est voulu : une playlist personnelle se crée depuis une chanson, aucun écran de création ne l'accueillerait (commentaire de `src/app/page.tsx`). Si un tel écran arrive, ajouter la tuile.
P4. **Le bouton « Chanter » de la page playlist n'a pas l'icône ▷** que portent ceux de l'accueil et de la chanson. Détail de cohérence. Preuve : `scene-playlist-*.png`.

P5. **Relecture arabophone à faire.**
   - Le nouveau libellé du lien des avatars, « عرض الأعضاء ({n}) » et ses formes « عرض العضو » / « عرض العضوين » (`clubs.members.seeAll`).
   - Le rendu bidi des tuiles en arabe : « Les Jasmins · 12 أغنية », nom latin puis « · » puis le nombre arabe. Le point est entre deux écritures et sa place dépend de l'algorithme bidi (`scene-club-ar-*`, `scene-accueil-membre-ar-*`). À confirmer qu'il se lit bien comme un séparateur.

## Accessibilité

### Fait dans Chromium

Rejouable avec `tsx scripts/a11y-scene.ts` (voir « Méthode ») ; dernier passage le 30/11/2026, après toutes les corrections : « Aucun problème ».

- **Clavier, accueil** : « Aller au contenu », les onglets, le logo, l'avatar, le champ de recherche (lien vers `/recherche`), le titre de la séance, « Chanter », « Voir la playlist ». Entrée sur « Chanter » ouvre `/lecture/<id>/1`. Anneau de 3 px partout, de la couleur du focus de la combinaison ; blanc sur la carte en dégradé, foncé sur le bouton blanc. Preuves : `scene-a11y-focus-accueil-chanter-*.png`.
- **Clavier, recherche** : la frappe met l'adresse à jour (`?q=sidi`) ; Tab mène au filtre de dialecte, au résultat puis à « Ajouter ». Après C4, plus aucun arrêt sur le bouton invisible. Entrée sur un résultat ouvre la chanson. Preuves : `scene-a11y-focus-recherche-*.png` (focus sur « Ajouter »).
- **Clavier, chanson** : retour, menu ⋯, artiste, « Chanter », ajouter, partager, puis le sélecteur d'écriture (108 à 197 px de large selon la largeur). La flèche droite y coche la 2e option et les paroles suivent ; l'anneau entoure l'option. Preuves : `scene-a11y-focus-chanson-*.png`, `scene-a11y-focus-ecriture-*.png`.
- **Clavier, lecteur** : fermer, note, zone des paroles, « À suivre », A−, affichage, thème, A+, suivant, tous de 48 px avec anneau. Flèche droite passe à la position 2 et flèche gauche revient à 1. Preuves : `scene-a11y-focus-lecteur-*.png`.
- **Texte à 200 %** (simulé par la taille de police racine, voir « Méthode ») : ni l'accueil ni la chanson ne défilent à l'horizontale, en français comme en arabe. Avant C6, la chanson s'étendait à 531 px ; les deux boutons ronds passent maintenant sous « Chanter ». Le seul texte rogné relevé est le lien d'évitement « Aller au contenu », caché hors de l'écran tant qu'il n'a pas le focus (attendu). Reste E6 (libellés de la barre d'onglets qui se touchent). Preuves, à la taille de la fenêtre : `scene-a11y-zoom200-accueil-{fr,ar}-soleil-light-375.png`, `scene-a11y-zoom200-chanson-{fr,ar}-soleil-light-375.png` (fenêtre centrée sur la rangée d'actions).
- **Contrastes** : couverts par `tests/unit/a11y/tokenContrast.test.ts` pour les 4 combinaisons et le lecteur (spec § 10), qui passe.

### À faire à la main (Ruling R5)

Procédure : sur le Mac, `pnpm dev:https` avec `BETTER_AUTH_URL` réglé sur l'adresse https affichée (mémoire du projet : le partage et le presse-papiers exigent https). Ouvrir cette adresse sur le téléphone, du même Wi-Fi, et se connecter avec un compte de démonstration (lien dans la boîte locale).

**VoiceOver sur iPhone**

- Accueil : l'ordre de lecture (logo « Ghnaya », recherche, carte de séance nommée par la playlist, puis ses boutons) ; le filigrane « غناية » et les lettres des pochettes ne sont pas lus ; « Ce soir · 20 h 30 » est lu en entier ; les rails sont des régions nommées.
- Apparence : chaque carte d'ambiance annonce son nom, sa description et son état choisi ; le sélecteur de mode annonce Système / Clair / Sombre et l'option cochée ; le changement s'applique sans rechargement et sans perte du focus.

**iPhone (Safari) et Android (Chrome)**

- Reem Kufi en dégradé (« غناية » de l'accueil visiteur et de la connexion, « ؟ » de la recherche sans résultat, « يعيشك » de fin de séance) : le dégradé remplit les lettres, sans rectangle coloré à la place du texte.
- Readex Pro en arabe : interface en Readex Pro, paroles en Noto Naskh ; aucune lettre dans une police de secours.
- Partage natif : « Partager » de la chanson et de la playlist ouvre la feuille du système ; sans elle, le lien est copié avec un toast.
- Aucun flash d'ambiance au chargement : régler Sidi Bou Saïd en sombre, recharger, ouvrir une page à froid ; rien ne doit passer par Coucher de soleil ni par le clair.

## Ce qui marche bien

- **La carte de séance fait le travail.** Étiquette du club et de la date, titre en grand, « Chanter » en blanc plein et l'action secondaire en filet : la hiérarchie se lit d'un coup d'œil, dans les 4 combinaisons et en arabe (`scene-accueil-membre-*.png`). L'animateur voit « Modifier » et la tuile « + Nouvelle séance » (`scene-accueil-animateur-*.png`).
- **Deux ambiances, une seule marque.** Le logo et la tuile restent en Coucher de soleil dans Sidi Bou Saïd (spec § 4.3), alors que les actions, les pochettes et le lecteur prennent le cobalt et l'or (`scene-apparence-*.png`, `scene-lecteur-*-sidi_bou_said-*.png`).
- **Les modes sombres sont voulus.** Surfaces plus claires au lieu d'ombres, texte foncé sur les boutons d'action (global : `#17151C` en B1, `#0A1024` en B2), pas de noir pur.
- **Le lecteur gagne sans rien perdre.** Segments de progression en accent, carte « À suivre », bouton suivant plein, paroles en Noto Naskh ; en arabe, suivant passe à gauche (`scene-lecteur-ar-*.png`).
- **La page chanson est claire.** Titre arabe en Reem Kufi blanc sur la pochette, titre latin dessous, « Chanter » dominant, sélecteur à trois positions en pilule (`scene-chanson-*.png`).
- **Les états vides parlent la langue de la marque.** « ؟ » en dégradé et « Proposer cette chanson » pour la recherche sans résultat, invitation au club pour Nour (`scene-recherche-sans-resultat-*.png`, `scene-accueil-sans-club-*.png`).
- **La modération reste sobre et lisible.** Diff sur deux colonnes à 1280 px, « + » et « − » en plus de la couleur (`scene-moderation-diff-*-1280.png`).
- **Discipline des tokens.** Hors des tokens, seules restent des exceptions commentées : le blanc des boutons posés sur un dégradé (`SessionHero.tsx`, `AppearanceDiscover.tsx`), le logo Google, le QR code et `themeColor`. Aucune variante `max-*`.
- **Aucun défilement horizontal** à 375 et 1280 px sur les 272 captures, en français comme en arabe.

## Captures réalisées

> Dans `.design/ghnaya/screenshots/`. Fenêtres de 375 × 812 et 1280 × 800, à hauteur d'écran. Chaque écran existe en `fr` et `ar`, `soleil` et `sidi_bou_said`, `light` et `dark`, 375 et 1280 : 16 fichiers par écran.

| Écran (`scene-…`) | Compte | Adresse |
|---|---|---|
| `accueil-membre` | Leïla | `/` (séance de ce soir mise en avant) |
| `accueil-animateur` | Sami | `/` |
| `accueil-sans-club` | Nour | `/` |
| `accueil-visiteur` | aucun | `/` |
| `recherche-vide` | Leïla | `/recherche` (deux recherches récentes) |
| `recherche-resultats` | Leïla | `/recherche?q=sidi` |
| `recherche-sans-resultat` | Leïla | `/recherche?q=zzqqxx` |
| `chanson` | Leïla | `/chanson/<Sidi Mansour>` |
| `lecteur` | Leïla | `/lecture/<Séance du jeudi>/2` |
| `club` | Sami | `/clubs/les-jasmins` |
| `playlist` | Leïla | `/playlists/<Séance du jeudi>` |
| `edition` | Sami | `/playlists/<Séance du jeudi>?edition=1` |
| `moi` | Leïla | `/moi` (encart de découverte visible) |
| `apparence` | Leïla | `/moi/apparence` |
| `moderation` | Rania | `/moderation` |
| `moderation-diff` | Rania | `/moderation/<première proposition>` |
| `connexion` | aucun | `/connexion` |

Captures d'accessibilité (`scene-a11y-…`, `tsx scripts/a11y-scene.ts`, Coucher de soleil, à la taille de la fenêtre, après toutes les corrections) :

| Fichier | Ce qu'il montre |
|---|---|
| `a11y-focus-accueil-chanter-fr-soleil-{dark-375,light-1280}` | focus sur « Chanter » de la carte de séance |
| `a11y-focus-recherche-fr-soleil-{dark-375,light-1280}` | focus sur « Ajouter » d'un résultat (C4 : plus d'arrêt invisible avant) |
| `a11y-focus-chanson-fr-soleil-{dark-375,light-1280}` | 7e arrêt de Tab sur la chanson : le sélecteur d'écriture |
| `a11y-focus-ecriture-fr-soleil-{dark-375,light-1280}` | sélecteur d'écriture après la flèche droite : « Arabe + latin » coché, anneau visible |
| `a11y-focus-lecteur-fr-soleil-{dark-375,light-1280}` | focus sur « Chanson suivante » dans le lecteur |
| `a11y-zoom200-accueil-{fr,ar}-soleil-light-375` | accueil avec le texte à 200 % |
| `a11y-zoom200-chanson-{fr,ar}-soleil-light-375` | chanson avec le texte à 200 %, rangée d'actions (C6) |
