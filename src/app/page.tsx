import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { JoinClubCard } from "@/components/home/JoinClubCard";
import { NewTile, PlaylistRail } from "@/components/home/PlaylistRail";
import { SessionHero } from "@/components/home/SessionHero";
import { VisitorHome } from "@/components/home/VisitorHome";
import { SearchBar } from "@/components/search/SearchBar";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { EmptyState } from "@/components/ui/EmptyState";
import { canEditPlaylist, clubsAnimatedBy } from "@/lib/auth/permissions";
import { readerPositionsOf } from "@/lib/catalog/read";
import { clubPlaylistsOf, personalPlaylistsOf } from "@/lib/playlist/queries";
import { featuredSession } from "@/lib/playlist/session";
import { getCurrentUser } from "@/lib/session";

/**
 * Accueil (spec § 5) : recherche, carte de la séance mise en avant (chanter en un toucher), rail « Autres séances »,
 * rail « Vos playlists ». Sans club : une invitation à la place de la carte. Visiteur : `VisitorHome`.
 */
export default async function HomePage() {
  const t = await getTranslations("home");
  const tClubs = await getTranslations("clubs.playlists");
  const user = await getCurrentUser();

  if (!user) return <VisitorHome />;

  const [sessions, personal] = await Promise.all([clubPlaylistsOf(user.clubSlugs), personalPlaylistsOf(user.id)]);
  // Chansons lisibles seulement : une chanson retirée n'est pas comptée (comme sur la page de la playlist).
  const all = [...sessions, ...personal];
  const sizes = await Promise.all(all.map(async (p) => (await readerPositionsOf(p)).size));
  const counts = new Map(all.map((p, i) => [p.id, sizes[i]]));

  // La page lit la session : elle est rendue à chaque requête, `new Date()` est bien l'heure de la visite.
  const featured = featuredSession(sessions, new Date());
  const others = sessions.filter((p) => p.id !== featured?.id);

  // « + Nouvelle séance » : il n'y a pas d'écran de création, une playlist de club se crée sur la page du club
  // (NewPlaylistForm, ancre #nouvelle-playlist). Le club de la séance mise en avant s'il l'anime, sinon le premier animé.
  const animated = clubsAnimatedBy(user);
  const newSessionClub = animated.find((c) => c.slug === featured?.club?.slug) ?? animated[0];
  const newSessionHref = newSessionClub ? `/clubs/${newSessionClub.slug}#nouvelle-playlist` : null;

  return (
    <>
      <PageHeader variant="root" />
      <PageMain>
        <h1 className="sr-only">{t("title")}</h1>
        <SearchBar />

        {user.clubs.length === 0 ? (
          <JoinClubCard isAnimator={user.isAnimator} />
        ) : featured ? (
          <SessionHero playlist={featured} count={counts.get(featured.id) ?? 0} canEdit={canEditPlaylist(user, featured)} />
        ) : (
          // Des clubs, mais aucune playlist encore : mêmes textes que la page du club.
          <div className="mt-6">
            <EmptyState
              title={tClubs("emptyTitle")}
              body={newSessionHref ? tClubs("emptyBodyAnimator") : tClubs("emptyBodyMember")}
              action={
                newSessionHref
                  ? { label: t("newSession"), href: newSessionHref, icon: <Plus aria-hidden="true" className="size-4" /> }
                  : undefined
              }
            />
          </div>
        )}

        {others.length > 0 || (featured && newSessionHref) ? (
          <PlaylistRail
            id="home-sessions"
            title={t("otherSessions")}
            playlists={others}
            counts={counts}
            seeAllHref="/clubs"
            leading={newSessionHref ? <NewTile href={newSessionHref} label={t("newSession")} /> : undefined}
          />
        ) : null}

        {/* Pas de tuile « + Nouvelle playlist » : une playlist personnelle se crée depuis une chanson
            (« Ajouter à une playlist »), il n'y a pas d'écran de création où la mener. */}
        {personal.length > 0 ? (
          <PlaylistRail id="home-playlists" title={t("playlists")} playlists={personal} counts={counts} seeAllHref="/playlists" />
        ) : null}
      </PageMain>
    </>
  );
}
