import { InlineLink, LegalPage, List, Section, SupportEmail } from "@/components/legal/LegalParts";

/** Titre et description de la page, en français (la version qui fait foi). */
export const PRIVACY_META_FR = {
  title: "Politique de confidentialité",
  description: "Les données que Ghnaya enregistre, pourquoi, chez qui, combien de temps, et vos droits.",
};

/**
 * Politique de confidentialité, tirée de ce que fait le code (schéma `lib/db/schema`, Better Auth,
 * limites de requêtes, suppression de compte) et du guide de mise en production, puis relue par une
 * juriste le 27/11/2026. Points « À valider » réglés et version arabe relue le 29/11/2026 : version définitive.
 * Journal et espace d'administration ajoutés le 04/12/2026, complétés le même jour pour les chansons puis les
 * artistes gérés depuis cet espace.
 * Favoris et fusion des chansons en double ajoutés le 05/12/2026.
 * Vidéos YouTube ajoutées le 07/12/2026, non relues par une juriste.

 */
export function PrivacyFr() {
  return (
    <LegalPage
      title="Politique de confidentialité"
      updated="Version du 7 décembre 2026."
      lead={
        <p>
          Ghnaya aide les clubs de chant à lire des paroles en séance. Cette page dit quelles données le site
          enregistre, pourquoi, chez quels prestataires, combien de temps, et comment exercer vos droits.
          Ghnaya n&rsquo;affiche pas de publicité, ne mesure pas l&rsquo;audience et ne vend aucune donnée.
        </p>
      }
    >
      <Section id="conf-responsable" title="Qui est responsable de vos données">
        <p>
          Le responsable du traitement est la personne qui édite Ghnaya, un particulier agissant à titre non
          professionnel (voir les{" "}
          <InlineLink href="/a-propos/conditions#cond-editeur">mentions légales</InlineLink>). Pour toute
          question sur vos données, écrivez à <SupportEmail />. Ghnaya n&rsquo;a pas désigné de délégué à la
          protection des données : il n&rsquo;y est pas tenu.
        </p>
        {/*
          Écart assumé (décision de l'éditeur, 27/11/2026) : le RGPD (art. 13, 1, a) demande le nom du
          responsable du traitement ; l'éditeur, particulier, garde l'anonymat que permet la LCEN (art. 6, III, 2).
        */}
        {/* Groupe Google vérifié par l'éditeur le 29/11/2026 : archives lisibles par ses seuls gestionnaires. */}
      </Section>

      <Section id="conf-donnees" title="Les données enregistrées">
        <p>Sans compte, vous pouvez chercher et lire les chansons publiées. Avec un compte, Ghnaya enregistre :</p>
        <List>
          <li>
            <strong className="font-medium">votre compte</strong> : votre adresse e-mail, votre nom affiché
            (tiré de votre adresse si vous n&rsquo;en donnez pas, modifiable dans Compte), la langue de
            l&rsquo;interface, votre rôle (membre, animateur, modérateur ou admin) et les dates de création
            et de modification ;
          </li>
          <li>
            <strong className="font-medium">si vous vous connectez avec Google</strong> : l&rsquo;identifiant
            de votre compte Google, votre nom, votre adresse e-mail et l&rsquo;adresse de votre photo de profil.
            Les jetons que Google remet à la connexion ne sont pas conservés ;
          </li>
          <li>
            <strong className="font-medium">vos sessions</strong> : pour chaque appareil connecté, un jeton de
            session, sa date d&rsquo;expiration, l&rsquo;adresse IP et le navigateur utilisés ;
          </li>
          <li>
            <strong className="font-medium">la connexion par lien e-mail</strong> : le temps de sa validité,
            le lien envoyé, sous forme hachée, et l&rsquo;adresse à laquelle il est parti ;
          </li>
          <li>
            <strong className="font-medium">vos propositions</strong> : les titres, artistes, dialecte, paroles
            et translittération proposés, votre déclaration de droits, leur statut et la note du modérateur ;
          </li>
          <li>
            <strong className="font-medium">votre club et vos playlists</strong> : le club dont vous êtes
            membre et votre rôle dans ce club, vos playlists personnelles, dont vos favoris,
            et, pour un animateur, les clubs,
            les playlists de club et les notes qu&rsquo;il crée.
          </li>
        </List>
        <p>Pour tout le monde, avec ou sans compte :</p>
        <List>
          <li>
            <strong className="font-medium">les signalements</strong> : le motif, les détails écrits, et
            l&rsquo;adresse e-mail de contact (obligatoire sans compte), ou votre compte si vous êtes connecté ;
          </li>
          <li>
            <strong className="font-medium">les limites de requêtes</strong>, qui protègent le site des abus :
            des compteurs liés à votre adresse IP (recherche, demande de lien de connexion, signalement), à
            votre adresse e-mail (demande de lien) ou à votre compte (propositions, suggestions
            d&rsquo;artistes) ;
          </li>
          <li>
            <strong className="font-medium">les journaux techniques</strong> : en cas d&rsquo;erreur, le serveur
            note la page en cause, sans les paramètres de l&rsquo;adresse, sans adresse e-mail ni message
            saisi. L&rsquo;hébergeur journalise aussi chaque requête (adresse IP, page demandée).
          </li>
        </List>
        <p>
          Certains gestes d&rsquo;administration sont notés dans un journal : le changement des rôles d&rsquo;un
          compte, sa suspension, son rétablissement et sa fermeture ; le retrait et le rétablissement de
          chansons depuis l&rsquo;espace d&rsquo;administration ou en ligne de commande, ainsi que le changement de
          dialecte de plusieurs chansons à la fois ; la fusion de chansons en double ; le renommage, les alias et la
          fusion d&rsquo;artistes. Le
          journal garde le geste, sa date, le compte, les chansons ou l&rsquo;artiste concernés, le motif quand il
          y en a un, et l&rsquo;administrateur qui l&rsquo;a fait (pour un geste lancé en ligne de commande, il note
          seulement ce mode, sans nom). Pour un artiste, il garde aussi ses noms avant et après un renommage,
          l&rsquo;alias ajouté ou retiré et, pour une fusion, le nom de l&rsquo;artiste absorbé et les chansons
          déplacées. Pour une fusion de chansons en double, il garde les versions retirées et le nombre de playlists
          mises à jour : dans les playlists, favoris compris, la version gardée remplace les autres.
        </p>
        <p>
          Enfin, votre navigateur garde dans son stockage local vos préférences du lecteur (taille du texte, mode
          sombre, affichage) et, si vous l&rsquo;avez donné, votre accord pour afficher les vidéos YouTube : ils
          ne sont pas envoyés à Ghnaya.
        </p>
      </Section>

      <Section id="conf-finalites" title="Pourquoi, et sur quelle base">
        <List>
          <li>
            <strong className="font-medium">fournir le service que vous demandez</strong> (exécution des
            conditions d&rsquo;utilisation) : vous connecter et garder votre session ouverte, afficher votre nom
            à votre club, tenir vos playlists et vos propositions, vous envoyer le lien de connexion ;
          </li>
          <li>
            <strong className="font-medium">modérer le catalogue</strong> (intérêt légitime de Ghnaya à
            publier des paroles exactes et licites) : relire les propositions, traiter les signalements et garder la
            trace, dans le journal d&rsquo;administration, des retraits, rétablissements, fusions et
            changements de dialecte, et des changements sur les artistes ;
          </li>
          <li>
            <strong className="font-medium">traiter les signalements de contenus illicites</strong>, y compris
            pour droits d&rsquo;auteur, et répondre à la personne qui signale (obligation légale de
            l&rsquo;hébergeur) ;
          </li>
          <li>
            <strong className="font-medium">administrer les comptes</strong> (intérêt légitime de Ghnaya à faire
            respecter ses conditions et à pouvoir répondre à une contestation) : attribuer les rôles, suspendre,
            rétablir ou fermer un compte, et garder la trace de ces gestes dans le journal
            d&rsquo;administration ;
          </li>
          <li>
            <strong className="font-medium">protéger le site</strong> (intérêt légitime) : limiter les abus
            (envois répétés, recherche automatisée) et corriger les erreurs.
          </li>
        </List>
        <p>
          Ghnaya n&rsquo;envoie ni lettre d&rsquo;information ni publicité. Les seuls e-mails envoyés par le site
          sont le lien de connexion et des avis sur votre compte (inactivité, suspension, rétablissement,
          fermeture) ou sur le retrait d&rsquo;une chanson que vous avez proposée ou corrigée.
        </p>
      </Section>

      <Section id="conf-visibilite" title="Qui voit quoi">
        <List>
          <li>Les membres de votre club voient votre nom et votre rôle dans le club. Les clubs sont privés.</li>
          <li>Vos playlists personnelles, dont vos favoris, ne sont visibles que de vous.</li>
          <li>
            Les modérateurs voient le nom de l&rsquo;auteur d&rsquo;une proposition, et l&rsquo;auteur ou
            l&rsquo;adresse de contact d&rsquo;un signalement. Les paroles publiées ne portent pas votre nom.
          </li>
          <li>
            Votre adresse e-mail vous est affichée dans Compte. Les autres membres et les modérateurs ne voient
            pas l&rsquo;adresse de votre compte.
          </li>
          <li>
            Les administrateurs voient, dans l&rsquo;espace d&rsquo;administration, chaque compte : nom, adresse
            e-mail, rôles, état (avec le motif d&rsquo;une suspension), dates de création et de dernière
            activité, clubs, nombre de propositions et de signalements. Ils y consultent aussi le journal
            d&rsquo;administration.
          </li>
        </List>
      </Section>

      <Section id="conf-prestataires" title="Les prestataires">
        <p>
          Ghnaya s&rsquo;appuie sur des prestataires techniques, qui traitent des données pour son compte et
          selon ses instructions :
        </p>
        <List>
          <li>
            <strong className="font-medium">Vercel</strong> héberge le site ; ses fonctions s&rsquo;exécutent à
            Francfort ;
          </li>
          <li>
            <strong className="font-medium">Neon</strong> héberge la base de données à Francfort et en garde
            des sauvegardes ;
          </li>
          <li>
            <strong className="font-medium">Resend</strong> envoie les e-mails du site depuis l&rsquo;Irlande :
            il reçoit votre adresse e-mail et le message (lien de connexion, ou avis sur votre compte
            ou sur vos propositions) ;
          </li>
          <li>
            <strong className="font-medium">Anthropic</strong> génère la translittération automatique : il
            reçoit les paroles de la chanson et son dialecte, sans aucune donnée de votre compte ;
          </li>
          <li>
            <strong className="font-medium">Google</strong> reçoit les messages écrits à l&rsquo;adresse de
            contact, et, si vous choisissez de vous connecter avec Google, les données de cette connexion ;
          </li>
          <li>
            <strong className="font-medium">GitHub</strong> lance chaque semaine une copie de sauvegarde de la
            base, déposée chez <strong className="font-medium">Cloudflare</strong>, dans un espace de stockage
            situé en Europe de l&rsquo;Ouest.
          </li>
        </List>
        <p>
          Plusieurs de ces sociétés sont établies aux États-Unis. Quand des données y sont transférées, le
          transfert est encadré par le cadre de protection des données UE–États-Unis (Data Privacy Framework)
          auquel la société adhère, ou à défaut par les clauses contractuelles types de la Commission
          européenne.
        </p>
        {/*
          Relevés du 29/11/2026. Régions : Resend eu-west-1 (Irlande), Neon AWS eu-central-1 (Francfort),
          bucket R2 « ghnaya-backups » en WEUR (emplacement indicatif, sans la juridiction UE de R2).
          Liste officielle dataprivacyframework.gov, EU-U.S. DPF : Vercel Inc., Cloudflare, Inc., Google LLC,
          GitHub et Databricks, Inc. (entité couverte : Neon, LLC) actifs ; Resend actif, recertification en
          cours d'examen. Anthropic n'y figure pas : elle ne reçoit aucune donnée personnelle (paroles et
          dialecte seulement). À revérifier chaque année ou en cas de changement de prestataire.
        */}
      </Section>

      <Section id="conf-youtube" title="Les vidéos YouTube">
        <p>
          La fiche d&rsquo;une chanson peut afficher une vidéo avec le lecteur de YouTube, un service de Google.
          Ghnaya utilise pour cela les services d&rsquo;API de YouTube.
        </p>
        <List>
          <li>
            pour trouver la vidéo, le serveur envoie à Google le titre de la chanson et le nom de
            l&rsquo;artiste, sans aucune donnée de votre compte ;
          </li>
          <li>
            rien n&rsquo;est chargé depuis YouTube avant votre accord. Ensuite, votre navigateur contacte
            YouTube, qui reçoit votre adresse IP et des informations sur votre appareil, et peut déposer des
            cookies ou utiliser le stockage du navigateur ;
          </li>
          <li>cet affichage repose sur votre consentement, que vous pouvez retirer sous la vidéo.</li>
        </List>
        <p>
          Google traite ces données pour son propre compte, selon ses{" "}
          <InlineLink href="https://policies.google.com/privacy">règles de confidentialité</InlineLink>. Son
          lecteur peut afficher de la publicité, que Ghnaya ne choisit pas et dont il ne tire aucun revenu.
        </p>
      </Section>

      <Section id="conf-duree" title="Combien de temps">
        <List>
          <li>
            votre compte et ce qui s&rsquo;y rattache : jusqu&rsquo;à ce que vous le supprimiez, ou après 3 ans
            sans connexion. Dans ce cas, un e-mail vous prévient un mois avant : il suffit de vous connecter
            pour garder votre compte. Le compte du seul animateur d&rsquo;un club n&rsquo;est pas supprimé
            automatiquement ;
          </li>
          <li>
            une session : 7 jours, prolongés tant que vous utilisez le site ; une session expirée est effacée
            dans la nuit ;
          </li>
          <li>un lien de connexion : 15 minutes, puis effacé dans la nuit ;</li>
          <li>les compteurs des limites de requêtes : effacés après un jour environ ;</li>
          <li>l&rsquo;adresse de contact d&rsquo;un signalement : effacée un an après sa clôture ;</li>
          <li>le journal d&rsquo;administration (rôles, suspension, rétablissement et fermeture d&rsquo;un compte ; retrait et rétablissement de chansons depuis l&rsquo;espace d&rsquo;administration ou en ligne de commande, ainsi que changement de dialecte de plusieurs chansons à la fois ; fusion de chansons en double ; renommage, alias et fusion d&rsquo;artistes) : un an ; après la fermeture d&rsquo;un compte par un administrateur, il en garde l&rsquo;adresse pendant ce délai, pour répondre à une contestation ;</li>
          <li>
            vos propositions et vos signalements : conservés après la suppression de votre compte, mais sans
            lien avec vous ;
          </li>
          <li>les copies de sauvegarde de la base : 30 jours ;</li>
          <li>l&rsquo;historique de la base chez Neon, qui permet de la restaurer à un instant passé : 6 heures ;</li>
          <li>les journaux de l&rsquo;hébergeur (adresse IP, page demandée) : 1 heure.</li>
        </List>
        {/*
          1 heure : offre Hobby de Vercel (relevé du 28/11/2026). 6 heures : offre gratuite de Neon (relevé du
          29/11/2026). À revoir en cas de passage à une offre payante chez l'un ou l'autre.
        */}
      </Section>

      <Section id="conf-suppression" title="Supprimer votre compte">
        <p>
          Depuis <InlineLink href="/moi/compte">Compte</InlineLink>, vous pouvez supprimer votre compte. Partent
          avec lui : votre adresse, votre nom, vos sessions, votre liaison avec Google, vos playlists
          personnelles (favoris compris) et votre place dans votre club. Restent, sans votre nom : vos propositions, vos
          signalements, et les clubs et playlists de club que vous avez créés en tant qu&rsquo;animateur.
        </p>
        <p>
          Les lignes du journal d&rsquo;administration qui concernent votre compte restent aussi, jusqu&rsquo;à leur
          effacement un an après le geste : elles vous désignent par un identifiant, sans votre nom ni votre
          adresse.
        </p>
        <p>
          Si vous êtes le seul animateur d&rsquo;un club, désignez d&rsquo;abord un autre animateur ou supprimez
          le club.
        </p>
      </Section>

      <Section id="conf-droits" title="Vos droits">
        <p>
          Vous pouvez demander à accéder à vos données, à les corriger, à les effacer ou à les recevoir dans un
          format lisible, et vous opposer à un traitement fondé sur l&rsquo;intérêt légitime ou demander sa
          limitation. Vous pouvez aussi définir des directives sur le sort de vos données après votre décès.
        </p>
        <p>
          Votre nom se corrige et votre compte se supprime directement dans Compte. Pour le reste, y compris
          changer d&rsquo;adresse e-mail, écrivez à <SupportEmail /> depuis l&rsquo;adresse de votre compte :
          c&rsquo;est ainsi que nous vérifions que la demande vient de vous. Nous répondons dans un délai
          d&rsquo;un mois, prolongeable de deux mois si la demande est complexe ; nous vous le dirions alors.
        </p>
        <p>
          Si vous estimez que vos droits ne sont pas respectés, vous pouvez adresser une réclamation à la
          Commission nationale de l&rsquo;informatique et des libertés (CNIL, cnil.fr).
        </p>
      </Section>

      <Section id="conf-cookies" title="Cookies">
        <p>
          Ghnaya ne pose que des cookies nécessaires au fonctionnement du site ou à un choix que vous avez fait,
          sans traceur ni mesure d&rsquo;audience : ils ne demandent donc pas votre consentement. Le lecteur
          vidéo de YouTube, chargé seulement après votre accord, peut en déposer d&rsquo;autres (voir « Les
          vidéos YouTube »). Les cookies de Ghnaya sont :
        </p>
        <List>
          <li>
            <strong className="font-medium">la session</strong> (nom commençant par « better-auth »), qui
            vous garde connecté, 7 jours prolongés à l&rsquo;usage ;
          </li>
          <li>pendant une connexion avec Google, un cookie de vérification, 5 minutes ;</li>
          <li>
            après une demande de lien, l&rsquo;adresse à laquelle il est parti, pour l&rsquo;afficher sur
            « Vérifiez vos e-mails », 15 minutes, limité aux pages de connexion ;
          </li>
          <li>
            <strong className="font-medium">la langue</strong> choisie (« locale »), 1 an.
          </li>
        </List>
      </Section>

      <Section id="conf-modifications" title="Modifications">
        <p>
          Si cette politique change de façon importante, les membres en sont prévenus dans le site avant la date
          d&rsquo;effet, indiquée en haut de cette page.
        </p>
        <p>
          Les conditions d&rsquo;utilisation sont sur{" "}
          <InlineLink href="/a-propos/conditions">une page à part</InlineLink>, la procédure de retrait sur{" "}
          <InlineLink href="/a-propos/droits">Droits d&rsquo;auteur et retrait de contenus</InlineLink>.
        </p>
      </Section>
    </LegalPage>
  );
}
