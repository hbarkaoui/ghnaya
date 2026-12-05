import { Search } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PlaylistCard } from "@/components/playlist/PlaylistCard";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { EmptyState } from "@/components/ui/EmptyState";
import { CARD_GRID } from "@/components/ui/styles";
import { requireUser } from "@/lib/auth/gate";
import { db } from "@/lib/db/client";
import { ensureFavorites } from "@/lib/playlist/favorites";
import { personalPlaylistsOf } from "@/lib/playlist/queries";
import { waitDemoLatency } from "@/mocks/demoPreviewsServer";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("myPlaylists");
  return { title: t("title") };
}

/** Mes playlists : les playlists personnelles, de la plus récemment modifiée à la plus ancienne. */
export default async function MyPlaylistsPage() {
  await waitDemoLatency(); // MAQUETTE : délai d'aperçu (/apercu/etats), nul en production.
  const user = await requireUser("/playlists");
  const t = await getTranslations("myPlaylists");
  let playlists = await personalPlaylistsOf(user.id);
  // La playlist de favoris est créée à l'inscription ; si elle manque, elle revient ici.
  if (!playlists.some((p) => p.isFavorites)) {
    await ensureFavorites(db, user.id);
    playlists = await personalPlaylistsOf(user.id);
  }

  return (
    <>
      <PageHeader variant="sub" title={t("title")} backHref="/moi" wide />
      <PageMain width="wide">
        <p className="mb-4 text-ink-2">{t("intro")}</p>
        <ul className={CARD_GRID}>
          {playlists.map((playlist) => (
            <PlaylistCard key={playlist.id} playlist={playlist} />
          ))}
        </ul>
        {/* Avec les seuls favoris : l'invitation à composer sa première playlist reste. */}
        {playlists.every((p) => p.isFavorites) ? (
          <div className="mt-6">
            <EmptyState
              title={t("emptyTitle")}
              body={t("emptyBody")}
              action={{ label: t("emptyAction"), href: "/recherche", icon: <Search aria-hidden="true" className="size-4" /> }}
            />
          </div>
        ) : null}
      </PageMain>
    </>
  );
}
