# Accueil visiteur et navigation sans compte — Design

- **Date** : 2026-12-03
- **Statut** : design validé partie par partie, en attente de relecture de ce document.
- **Remplace** : le § 5.3 (accueil visiteur) de `2026-11-29-refonte-design-scene-design.md`, et les droits du visiteur décrits dans `.design/ghnaya/INFORMATION_ARCHITECTURE.md`.
- **Maquettes** (non versionnées) : `.superpowers/brainstorm/88104-1796252721/content/`, `hero-layout.html` (option A) et `devices-scene.html` (option A).

## 1. Objectif

Un nouveau visiteur arrive sur une page qui **présente le projet**, montre l'app sur iPhone, Android, iPad et PC, et l'amène à créer un compte. La barre d'onglets et les fonctions de l'app apparaissent une fois connecté. Sans compte, il cherche des chansons et lit leurs paroles.

**Critères de réussite**

- Depuis l'accueil, « Créer un compte » est visible sans défiler, de 320 à 1440 px de large.
- Aucune page n'affiche la barre d'onglets à un visiteur.
- Un visiteur renvoyé vers la connexion retrouve la page demandée après s'être connecté.
- LCP de l'accueil visiteur sous 2,5 s sur mobile (Lighthouse, profil mobile, build de production).

## 2. Décisions

| Sujet | Décision |
|---|---|
| Accès sans compte | Recherche, chanson et artiste. Le plein écran demande un compte |
| Public visé | Le chanteur, avec ou sans club. Le club vient en complément |
| Rôle de la page | Présenter le projet ; la recherche est secondaire |
| Navigation visiteur | En-tête en haut, pied de page, rien en bas de l'écran |
| Récit | Six sections (§ 5) |
| Haut de page | Texte et deux téléphones qui se chevauchent |
| Multi-écrans | Une scène : PC au fond, iPad, iPhone et Android devant |
| Images | Captures générées par script, cadres en CSS |

Contexte : seul un admin attribue le rôle d'animateur. La page ne promet donc pas de créer un club.

## 3. Coque selon la session

`src/app/layout.tsx` connaît déjà l'utilisateur. Il pose `data-shell="visitor"` ou `"member"` sur `<body>` et fournit la même valeur par un contexte client (`ShellProvider`).

- **member** : `TabBar`, sans changement. Le rôle `visitor` disparaît de `TabBarRole`.
- **visitor** : `VisitorHeader`, au même emplacement que `TabBar` (avant le contenu, lien d'évitement compris).

`VisitorHeader` est masqué sur `/connexion*` et `/lecture*` (règle `isTabBarHidden` actuelle). Il est collant en haut, tient compte de la zone de sécurité et contient :

| Élément | < 768 px | ≥ 768 px |
|---|---|---|
| Logo, vers `/` | oui | oui |
| Loupe, vers `/recherche` | oui | oui |
| « Se connecter » | non | oui |
| « Créer un compte » | oui | oui |

À 320 px et en texte à 200 %, le nom du logo se masque avant que le bouton ne passe à la ligne ; le symbole et son nom accessible restent.

`PageHeader variant="root"` ne rend rien pour un visiteur, car `VisitorHeader` le remplace. `variant="sub"` reste sous l'en-tête : `SUB_HEADER_CLASS` utilise la hauteur de l'en-tête visiteur, exposée par une variable CSS selon `data-shell`.

`PageMain` est la seule zone qui défile. Donc :
- sa marge basse (`--size-tabbar`) vaut 0 chez le visiteur, par la même variable CSS ;
- elle rend `VisitorFooter` en fin de contenu ; ce composant client lit le contexte et ne rend rien pour un membre ;
- `PageMain` accepte `width="wide"` (token existant `--max-width-wide`, 1024 px) pour la page de présentation ; la valeur par défaut reste 640 px.

`VisitorFooter` contient la bascule de langue, l'apparence, les conditions, la confidentialité, les droits et « Se connecter ». `Toast` ne réserve la place de la barre du bas que pour un membre.

Les pages 404 et d'erreur suivent la coque de la session. `global-error`, qui remplace la mise en page racine, reste sans coque.

## 4. Accès

| Adresse | Sans compte |
|---|---|
| `/` | page de présentation |
| `/recherche`, `/chanson/[id]`, `/artiste/[id]` | ouvertes, inchangées |
| `/chanson/[id]/lecture` | connexion, puis retour au plein écran |
| `/clubs`, `/playlists`, `/moi`, `/moi/compte` | connexion, puis retour |
| `/moi/apparence` | ouverte ; le retour mène à `/` |
| `/rejoindre/[code]`, `/signaler/[songId]`, `/a-propos/*` | ouvertes ; un lien de retour vers `/moi` mène à `/` |
| Autres pages déjà réservées | inchangées |

- Les renvois utilisent `requireUser(retour)` dans la page, jamais dans une mise en page. Dans `/chanson/[id]/lecture`, une chanson introuvable reste une 404, vérifiée avant la session.
- Ce contrôle réserve le plein écran. Il ne protège pas les paroles, publiques sur la page chanson.
- **Page chanson** : l'action plein écran reste visible. Pour un visiteur, elle mène à `/connexion?retour=/chanson/<id>/lecture&nouveau=1`.
- **Création de compte** : `signInHref(retour, step, { isNew: true })` ajoute `&nouveau=1`. `/connexion?nouveau=1` change le titre de l'onglet, le `h1` et l'introduction (« Créez votre compte »). Formulaire et règles sont identiques : le compte naît à la première connexion. Toute autre valeur de `nouveau` est ignorée.
- Les liens de l'en-tête et du pied de page ramènent à la page courante, requête comprise ; depuis `/`, à `/`.
- **Compte supprimé** : `deleteAccount` redirige vers `/?compte=supprime`, et l'accueil visiteur affiche le message (`role="status"`) sous l'en-tête.
- Les vues visiteur de `/clubs`, `/playlists`, `/moi` et `/moi/compte`, devenues inaccessibles, sont supprimées avec leurs textes et `SignInInvite` s'il n'est plus utilisé.
- `robots.txt` et le sitemap ne changent pas. L'indexation reste pilotée par `SITE_INDEXABLE`.

Conséquence acceptée : un chanteur sans compte qui ouvre un lien vers le plein écran doit se connecter.

## 5. Contenu

Une colonne sous 768 px. Au-delà, texte et appareil côte à côte, côtés alternés, en miroir en arabe. Couleurs, polices et quatre thèmes existants.

| # | Titre | Texte | Image |
|---|---|---|---|
| 1 | Les paroles pour chanter ensemble | « Ghnaya » veut dire « chanson » en tunisien. Trouvez une chanson en arabe ou en arabizi, préparez vos playlists, chantez en plein écran. | iPhone E1 et Android E2 |
| 2 | Écrivez-la comme vous la dites | La recherche comprend l'arabe, l'arabizi et l'arabe sans voyelles. | Android E3 |
| 3 | De grandes lettres, rien autour | L'écran reste allumé, vous réglez la taille du texte, et vous pouvez afficher les paroles en lettres latines. | iPhone E4 |
| 4 | Vos playlists, et celles de votre club | Préparez votre liste. Si votre club utilise Ghnaya, sa séance vous attend : un toucher, et vous chantez. | iPad E5 |
| 5 | iPhone, Android, iPad, PC | Dans le navigateur, rien à installer. | scène : PC E6, iPad E5, iPhone E1, Android E3 |
| 6 | Né pour les clubs de chant | Fini les photocopies et les captures d'écran perdues dans WhatsApp : Ghnaya réunit les paroles arabes et tunisiennes au même endroit, et chacun peut proposer une chanson manquante. | aucune |

- Section 1 : « غناية » en dégradé (décoratif), « Créer un compte » (principal) et « Chercher une chanson » (secondaire).
- Section 2 : « sidi mansour », « 3la nar » et « سيدي منصور » sont des liens vers la recherche.
- Section 6 : « Créer un compte », puis « Vous avez reçu un lien de club ? Ouvrez-le pour le rejoindre. »
- Sur téléphone, la scène place le PC au-dessus des trois autres appareils.
- Les textes arabes sont écrits pour l'arabe, pas traduits mot à mot, et relus par le responsable du projet avant la fusion.

Composants serveur, dans `src/components/landing/` :

- `DeviceFrame` : cadre CSS `iphone`, `android`, `ipad` ou `pc`, sans logo de marque, aux proportions fixes ;
- `DeviceScene` : la scène de la section 5 ;
- `FeatureSection` : un `h2`, un texte, un appareil ;
- `LandingHome` : assemble la page et remplace `VisitorHome`.

Ni carrousel, ni bibliothèque d'animation, ni JavaScript client propre à la présentation.

## 6. Images

`scripts/screenshots-landing.ts` produit six écrans en français et en arabe, soit **12 PNG** : `public/landing/<écran>-<fr|ar>.png`.

| Écran | Contenu | Compte | Mode | Taille CSS |
|---|---|---|---|---|
| E1 `lecteur` | plein écran d'une séance | membre | sombre | 390 × 844 |
| E2 `accueil-android` | accueil membre | membre | clair | 412 × 915 |
| E3 `recherche` | résultats de recherche | membre | clair | 412 × 915 |
| E4 `lecteur-latin` | plein écran avec lettres latines | membre | sombre | 390 × 844 |
| E5 `playlist` | playlist de club | membre | clair | 820 × 1180 |
| E6 `accueil-pc` | accueil membre | membre | sombre | 1440 × 900 |

- Densité 2, ambiance « Coucher de soleil ». Le script réutilise `scripts/scene/support.ts` et, comme `screenshots-scene.ts`, date la séance à ce soir.
- Données de démonstration seulement. Paroles inventées ou du domaine public ; E3 et E4 doivent avoir des données convaincantes, quitte à compléter la démonstration (plusieurs résultats, une translittération relue).
- Le script exige `DATABASE_URL`, refuse une base hors de localhost, et refuse `SCENE_BASE_URL` hors de localhost.
- `next/image` sert du WebP à la bonne taille. E1 et E2 sont préchargées sur l'accueil, les autres chargées au défilement.
- Une image manquante laisse le cadre à ses dimensions, sans décalage.
- `public/` n'existe pas encore ; le `Dockerfile` le copie déjà.

## 7. Accessibilité et partage

- Un `h1`, un `h2` par section, lien d'évitement dans `VisitorHeader`, cibles de 44 px au moins.
- Description de chaque image dans la langue de la page ; une seule description pour la scène (ses images sont décoratives).
- Contrastes AA dans les quatre thèmes, texte à 200 % entier, aucun défilement horizontal à 320 px.
- Accueil visiteur : titre, description et balises Open Graph propres, avec une image 1200 × 630 générée (promesse et appareil). L'adresse du site vient de `BETTER_AUTH_URL`. Un membre garde le titre actuel.
- Aucun outil de mesure d'audience.

## 8. Tests

**Unitaires** : coque selon la session ; `signInHref` avec et sans `isNew`, retour invalide compris ; mêmes clés dans `fr.json` et `ar.json` ; les 12 images existent avec les bonnes dimensions.

**Intégration** : `deleteAccount` redirige vers `/?compte=supprime`.

**E2E**
- accueil visiteur en français et en arabe, sans barre d'onglets ;
- `/clubs`, `/playlists`, `/moi` et `/chanson/[id]/lecture` : connexion, puis retour à la page ;
- page chanson sans compte : paroles visibles, action plein écran vers la création de compte ;
- `/rejoindre/[code]`, `/signaler/[songId]` et les pages légales ouvertes sans compte ;
- barre d'onglets après connexion ; message après suppression du compte ;
- tests existants qui supposent la barre visiteur ou le plein écran libre : adaptés.

**Visuels** : page à 320, 390, 820 et 1440 px, en français et en arabe, clair et sombre, dans les deux ambiances ; audit clavier et texte à 200 % avec `scripts/a11y-scene.ts`.

## 9. Livraison

Une seule PR, dans cet ordre de commits : coque et accès ; script et images ; page et textes ; partage, accessibilité et vérification. `INFORMATION_ARCHITECTURE.md` et le README sont mis à jour avec elle.

**Hors périmètre** : demande du rôle d'animateur, mesure d'audience, page « À propos » séparée, témoignages, vidéo.
