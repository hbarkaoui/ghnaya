import { Plus } from "lucide-react";
import type { Metadata, Viewport } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { JoinClubCard } from "@/components/home/JoinClubCard";
import { NewTile, PlaylistRail, RAIL_MAX } from "@/components/home/PlaylistRail";
import { SessionHero } from "@/components/home/SessionHero";
import { LandingHome } from "@/components/landing/LandingHome";
import { POSTER } from "@/components/landing/poster";
import { shareSrc } from "@/components/landing/screens";
import { SearchBar } from "@/components/search/SearchBar";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { EmptyState } from "@/components/ui/EmptyState";
import { canEditPlaylist, clubsAnimatedBy } from "@/lib/auth/permissions";
import { readerCountsOf } from "@/lib/catalog/read";
import { clubPlaylistsOf, personalPlaylistsOf } from "@/lib/playlist/queries";
import { featuredSession } from "@/lib/playlist/session";
import { getCurrentUser } from "@/lib/session";

/** Visiteur : titre, description et aperçu de partage de la présentation. Un membre garde le titre du site. */
export async function generateMetadata(): Promise<Metadata> {
  if (await getCurrentUser()) return {};
  const [t, locale] = await Promise.all([getTranslations("landing"), getLocale()]);
  const title = t("metaTitle");
  const description = t("heroBody");
  const images = [{ url: shareSrc(locale), width: 1200, height: 630, alt: t("alt.reader") }];
  return {
    title: { absolute: title },
    description,
    openGraph: { type: "website", siteName: "Ghnaya", url: "/", title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

/** Visiteur : barre d'état du téléphone au papier de l'affiche (spec § 10). Un membre garde celle du layout. */
export async function generateViewport(): Promise<Viewport> {
  return (await getCurrentUser()) ? {} : { themeColor: POSTER.paper };
}

/**
 * Accueil (spec § 5) : recherche, carte de la séance mise en avant (chanter en un toucher), rail « Autres séances »,
 * rail « Vos playlists ». Sans club : une invitation à la place de la carte. Visiteur : `LandingHome`.
 */
export default async function HomePage({ searchParams }: PageProps<"/">) {
  const t = await getTranslations("home");
  const tClubs = await getTranslations("clubs.playlists");
  const user = await getCurrentUser();

  if (!user) return <LandingHome accountDeleted={(await searchParams).compte === "supprime"} />;

  const [sessions, own] = await Promise.all([clubPlaylistsOf(user.clubSlugs), personalPlaylistsOf(user.id)]);
  // Les favoris n'apparaissent sur l'accueil qu'à partir d'une chanson.
  const personal = own.filter((p) => !p.isFavorites || p.items.length > 0);

  // La page lit la session : elle est rendue à chaque requête, `new Date()` est bien l'heure de la visite.
  const featured = featuredSession(sessions, new Date());
  const others = sessions.filter((p) => p.id !== featured?.id);

  // Chansons lisibles seulement : une chanson retirée n'est pas comptée (comme sur la page de la playlist).
  // Seules les playlists affichées (la séance mise en avant et les premières tuiles de chaque rail), en une requête.
  const shown = [...(featured ? [featured] : []), ...others.slice(0, RAIL_MAX), ...personal.slice(0, RAIL_MAX)];
  const counts = await readerCountsOf(shown);

  // « + Nouvelle séance » : il n'y a pas d'écran de création, une playlist de club se crée sur la page du club
  // (NewPlaylistForm, ancre #nouvelle-playlist). Le club de la séance mise en avant s'il l'anime, sinon le premier animé.
  const animated = clubsAnimatedBy(user);
  const newSessionClub = animated.find((c) => c.slug === featured?.club?.slug) ?? animated[0];
  const newSessionHref = newSessionClub ? `/clubs/${newSessionClub.slug}#nouvelle-playlist` : null;

  return (
    <>
      <PageHeader variant="root" />
      <PageMain width="wide">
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
