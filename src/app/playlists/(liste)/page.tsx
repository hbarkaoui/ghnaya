import { Search } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PlaylistCard } from "@/components/playlist/PlaylistCard";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { EmptyState } from "@/components/ui/EmptyState";
import { CARD_GRID } from "@/components/ui/styles";
import { requireUser } from "@/lib/auth/gate";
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
  const playlists = await personalPlaylistsOf(user.id);

  return (
    <>
      <PageHeader variant="sub" title={t("title")} backHref="/moi" wide />
      <PageMain width="wide">
        {playlists.length === 0 ? (
          <EmptyState
            title={t("emptyTitle")}
            body={t("emptyBody")}
            action={{ label: t("emptyAction"), href: "/recherche", icon: <Search aria-hidden="true" className="size-4" /> }}
          />
        ) : (
          <>
            <p className="mb-4 text-ink-2">{t("intro")}</p>
            <ul className={CARD_GRID}>
              {playlists.map((playlist) => (
                <PlaylistCard key={playlist.id} playlist={playlist} />
              ))}
            </ul>
          </>
        )}
      </PageMain>
    </>
  );
}
