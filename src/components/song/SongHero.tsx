import { Play } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AddToPlaylistButton, FavoriteButton } from "@/components/playlist/AddToPlaylist";
import { AddToPlaylistScope } from "@/components/playlist/AddToPlaylistScope";
import { Badge } from "@/components/ui/Badge";
import { coverStyle } from "@/components/ui/cover";
import type { Song } from "@/types/catalog";
import { ArtistNames } from "./ArtistNames";
import { ShareButton } from "./ShareButton";
import { SongMenu } from "./SongMenu";
import { songDisplayTitle } from "./songTitle";

/** Id de la rangée d'actions : la barre compacte observe cet élément. */
export const SONG_ACTIONS_ID = "song-actions";

/**
 * En-tête en pochette de la fiche chanson (spec § 6.2) : le dégradé de la chanson sous un voile sombre
 * (texte blanc ≥ 4,5:1 même sur les pochettes claires), qui se fond dans la page en bas. Le titre arabe est
 * dans la pochette ; le titre latin est posé en dessous, sur la couleur de la page. Une chanson sans titre arabe
 * montre le titre latin seul, en grand, dans la pochette. Puis artistes, dialecte et actions.
 */
export async function SongHero({
  song,
  locale,
  readHref,
  prefetchReader,
}: {
  song: Song;
  locale: string;
  readHref: string;
  /** Faux pour un visiteur, que le lien mène à la connexion. */
  prefetchReader: boolean;
}) {
  const t = await getTranslations();
  const { titleAr, titleLatin } = song;
  const gradient = coverStyle(songDisplayTitle(song, locale)).gradient;

  return (
    <>
      <div className="relative">
        <h1 className="-mx-4 -mt-6 grid lg:mx-0 lg:mt-0">
          {/* Fond : dégradé de la chanson, voile sombre (--hero-scrim), puis fondu vers la couleur de la page. */}
          <span
            aria-hidden="true"
            className="relative col-start-1 row-start-1 overflow-hidden rounded-b-xl lg:rounded-t-xl"
            style={{ backgroundImage: `var(--hero-scrim), var(--cover-${gradient})` }}
          >
            <span className="absolute inset-x-0 bottom-0 h-16 bg-linear-to-b from-transparent to-page" />
          </span>
          {titleAr ? (
            <>
              <span
                lang="ar"
                dir="rtl"
                className="relative col-start-1 row-start-1 flex min-h-56 items-end px-4 pt-20 pb-20 font-graphic text-5xl leading-[1.3] text-white"
              >
                {titleAr}
              </span>
              {titleLatin ? (
                // Le bloc garde le sens de la page (aligné à droite en arabe) ; seul le titre latin est isolé en LTR.
                <span className="col-start-1 row-start-2 px-4 lg:px-0 pt-1 text-2xl font-bold text-ink">
                  <bdi dir="ltr">{titleLatin}</bdi>
                </span>
              ) : null}
            </>
          ) : (
            <span className="relative col-start-1 row-start-1 flex min-h-56 items-end px-4 pt-20 pb-20 text-3xl font-bold text-white">
              <bdi dir="ltr">{titleLatin}</bdi>
            </span>
          )}
        </h1>
        <div className="absolute end-0 top-3 lg:end-3">
          <SongMenu songId={song.id} />
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <ArtistNames artists={song.artists} linked />
        <Badge>
          <span className="sr-only">{t("song.dialectLabel")} </span>
          {t(`dialects.${song.dialect}`)}
        </Badge>
      </div>

      {/* flex-wrap : avec un texte agrandi à 200 %, les boutons ronds passent sous « Chanter » au lieu de déborder. */}
      <div id={SONG_ACTIONS_ID} className="mt-4 flex flex-wrap items-center gap-3">
        <Link
          href={readHref}
          prefetch={prefetchReader ? undefined : false}
          className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-accent px-5 font-medium text-accent-ink transition-colors duration-(--duration-fast) hover:bg-accent-hover"
        >
          <Play aria-hidden="true" className="size-5 rtl:-scale-x-100" />
          {t("song.sing")}
        </Link>
        <AddToPlaylistScope returnTo={`/chanson/${song.id}`}>
          <FavoriteButton variant="icon" song={{ id: song.id, titleAr, titleLatin }} />
          <AddToPlaylistButton variant="icon" song={{ id: song.id, titleAr, titleLatin }} />
        </AddToPlaylistScope>
        <ShareButton title={songDisplayTitle(song, locale)} />
      </div>
    </>
  );
}
