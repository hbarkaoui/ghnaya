import { Maximize } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ComponentProps } from "react";
import { AddToPlaylistButton, FavoriteButton } from "@/components/playlist/AddToPlaylist";
import { AddToPlaylistScope } from "@/components/playlist/AddToPlaylistScope";
import { BackLink } from "@/components/shell/BackLink";
import { Badge } from "@/components/ui/Badge";
import { coverStyle } from "@/components/ui/cover";
import { videoKey } from "@/lib/video/types";
import type { Song } from "@/types/catalog";
import { ArtistNames } from "./ArtistNames";
import { ShareButton } from "./ShareButton";
import { SongListen } from "./SongListen";
import { SongMenu } from "./SongMenu";
import { songDisplayTitle } from "./songTitle";

/** Id du bouton « Plein écran » : la barre compacte observe cet élément. */
export const SONG_ACTIONS_ID = "song-actions";

/**
 * En-tête en pochette de la fiche chanson : le dégradé de la chanson sous un voile sombre (texte blanc ≥ 4,5:1
 * même sur les pochettes claires), avec Retour, le menu ⋯ et les titres. Puis artistes, dialecte, « Plein écran »
 * et la rangée Écouter, Favori, Playlist, Partager.
 */
export async function SongHero({
  song,
  locale,
  readHref,
  prefetchReader,
  listen,
}: {
  song: Song;
  locale: string;
  readHref: string;
  /** Faux pour un visiteur, que le lien mène à la connexion. */
  prefetchReader: boolean;
  listen: Pick<ComponentProps<typeof SongListen>, "musicUrl" | "video" | "enabled" | "canSearch">;
}) {
  const t = await getTranslations();
  const { titleAr, titleLatin } = song;
  const title = songDisplayTitle(song, locale);
  const ref = { id: song.id, titleAr, titleLatin };

  return (
    <>
      <div
        className="-mx-4 -mt-6 flex min-h-56 flex-col justify-between gap-4 rounded-b-xl px-3 pt-[calc(var(--sub-header-inset)+0.625rem)] pb-4 text-white lg:mx-0 lg:mt-0 lg:rounded-t-xl"
        style={{ backgroundImage: `var(--hero-scrim), var(--cover-${coverStyle(title).gradient})` }}
      >
        <div className="flex items-start justify-between">
          <BackLink
            fallbackHref="/recherche"
            label={t("nav.back")}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/55"
          />
          <SongMenu songId={song.id} />
        </div>
        <h1 className="px-1">
          {titleAr ? (
            <span lang="ar" dir="rtl" className="block font-graphic text-4xl leading-[1.3]">
              {titleAr}
            </span>
          ) : null}
          {titleLatin ? (
            // Le bloc garde le sens de la page (aligné à droite en arabe) ; seul le titre latin est isolé en LTR.
            <span className={`block font-bold ${titleAr ? "text-xl" : "text-3xl"}`}>
              <bdi dir="ltr">{titleLatin}</bdi>
            </span>
          ) : null}
        </h1>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <ArtistNames artists={song.artists} linked />
        <Badge>
          <span className="sr-only">{t("song.dialectLabel")} </span>
          {t(`dialects.${song.dialect}`)}
        </Badge>
      </div>

      <div id={SONG_ACTIONS_ID} className="mt-2 flex">
        <Link
          href={readHref}
          prefetch={prefetchReader ? undefined : false}
          className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-accent px-5 font-medium text-accent-ink transition-colors duration-(--duration-fast) hover:bg-accent-hover"
        >
          <Maximize aria-hidden="true" className="size-5" />
          {t("song.sing")}
        </Link>
      </div>

      <AddToPlaylistScope returnTo={`/chanson/${song.id}`}>
        <SongListen key={videoKey(listen.video)} songId={song.id} title={title} {...listen}>
          <FavoriteButton variant="tile" song={ref} />
          <AddToPlaylistButton variant="tile" song={ref} />
          <ShareButton title={title} variant="tile" />
        </SongListen>
      </AddToPlaylistScope>
    </>
  );
}
