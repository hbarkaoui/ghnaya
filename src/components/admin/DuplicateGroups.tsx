import { Merge } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SongTitles } from "@/components/moderation/parts";
import { BUTTON_SECONDARY } from "@/components/ui/styles";
import type { DuplicateArtist, DuplicateSong } from "@/lib/admin/duplicates";
import { mergeHref } from "@/lib/admin/duplicateHrefs";
import { isolate } from "@/lib/text/isolate";

/**
 * Les groupes de doublons probables, d'un artiste ou de tous : leurs versions, et « Comparer et fusionner ». `page` : la
 * page de la liste globale, où revenir après la fusion.
 */
export async function DuplicateGroups({
  groups,
  page = null,
}: {
  groups: { artist?: DuplicateArtist; songs: DuplicateSong[] }[];
  page?: number | null;
}) {
  const t = await getTranslations("admin.songs");
  return (
    <ul className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 md:items-start">
      {groups.map(({ artist, songs }) => (
        <li key={songs[0].id} className="rounded-lg bg-card px-4 py-3">
          {artist ? (
            <Link
              href={`/admin/artistes/${artist.id}`}
              className="flex min-h-11 flex-col items-start justify-center font-medium underline-offset-4 wrap-anywhere hover:underline"
            >
              <SongTitles titleAr={artist.nameAr} titleLatin={artist.nameLatin} />
            </Link>
          ) : null}
          <p className="text-sm text-ink-2">{t(`sources.${songs[0].source}`)}</p>
          <ul className="divide-y divide-line-subtle">
            {songs.map((song) => (
              <li key={song.id}>
                <Link
                  href={`/admin/chansons/${song.id}`}
                  className="flex min-h-11 flex-col items-start justify-center py-2 text-link underline-offset-4 wrap-anywhere hover:underline"
                >
                  <SongTitles titleAr={song.titleAr} titleLatin={song.titleLatin} />
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href={mergeHref(songs.map((song) => song.id), page)}
            aria-label={t("merge.compareNamed", { title: isolate(songs[0].titleLatin ?? songs[0].titleAr ?? "") })}
            className={`mt-2 ${BUTTON_SECONDARY}`}
          >
            <Merge aria-hidden="true" className="size-4" />
            {t("merge.compare")}
          </Link>
        </li>
      ))}
    </ul>
  );
}
