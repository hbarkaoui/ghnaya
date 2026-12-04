import { Ban } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { artistDisplayName } from "@/components/song/artistName";
import { Badge } from "@/components/ui/Badge";
import { type AdminSongFilters, adminSongsHref } from "@/lib/admin/songFilters";
import type { AdminSongRow } from "@/lib/admin/songQueries";

const COLUMNS = ["titles", "artists", "dialect", "source", "state"] as const;
const CELL = "md:table-cell md:px-2 md:py-2 md:align-middle lg:px-3";

/**
 * Chansons : un tableau à partir de 768 px, une carte par ligne en dessous. Les lignes passant en `block`/`flex`,
 * les rôles ARIA sont écrits pour que le tableau reste un tableau pour les lecteurs d'écran ; les en-têtes sont
 * alors masqués à l'écran seulement. Un titre mène à la chanson ; un nom d'artiste filtre la liste sur cet artiste.
 */
export async function SongTable({ songs, filters }: { songs: AdminSongRow[]; filters: AdminSongFilters }) {
  const [t, tDialects, locale] = await Promise.all([getTranslations("admin"), getTranslations("dialects"), getLocale()]);

  return (
    <div className="mt-3 md:rounded-lg md:bg-card md:px-1">
      <table role="table" aria-label={t("tabs.songs")} className="block w-full md:table md:border-collapse md:text-sm lg:text-base">
        <thead role="rowgroup" className="max-md:sr-only md:table-header-group">
          <tr role="row">
            {COLUMNS.map((column) => (
              <th
                key={column}
                role="columnheader"
                scope="col"
                className={`px-2 py-3 text-start text-sm font-medium text-ink-2 lg:px-3 ${column === "titles" ? "md:w-1/3" : ""}`}
              >
                {t(`songs.columns.${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="flex flex-col gap-3 md:table-row-group">
          {songs.map((song) => (
            <tr
              key={song.id}
              role="row"
              className="flex flex-col gap-1.5 rounded-lg bg-card px-4 py-3 md:table-row md:rounded-none md:border-t md:border-line-subtle md:bg-transparent"
            >
              <td role="cell" className={CELL}>
                {/* `items-start` : chaque titre, quelle que soit son écriture, reste du côté du début de la ligne. */}
                <Link
                  href={`/admin/chansons/${song.id}`}
                  className="flex min-h-11 flex-col items-start justify-center font-medium text-link underline-offset-4 wrap-anywhere hover:underline"
                >
                  {song.titleAr ? (
                    <span lang="ar" dir="rtl">
                      {song.titleAr}
                    </span>
                  ) : null}
                  {song.titleLatin ? <span dir="ltr">{song.titleLatin}</span> : null}
                </Link>
              </td>
              <td role="cell" className={CELL}>
                <span className="flex flex-wrap gap-x-3">
                  {song.artists.map((artist) => {
                    const { name, arabic } = artistDisplayName(artist, locale);
                    return (
                      <Link
                        key={artist.id}
                        href={adminSongsHref({ ...filters, artistId: artist.id, page: 1 })}
                        lang={arabic ? "ar" : undefined}
                        dir={arabic ? "rtl" : "ltr"}
                        className="inline-flex min-h-11 min-w-11 items-center text-link underline-offset-4 wrap-anywhere hover:underline"
                      >
                        {name}
                      </Link>
                    );
                  })}
                </span>
              </td>
              <td role="cell" className={CELL}>
                {tDialects(song.dialect)}
              </td>
              <td role="cell" className={`text-ink-2 ${CELL}`}>
                {t(`songs.sources.${song.source}`)}
              </td>
              <td role="cell" className={CELL}>
                <SongState status={song.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export async function SongState({ status }: { status: AdminSongRow["status"] }) {
  const t = await getTranslations("admin.songs.states");
  return status === "removed" ? (
    <Badge tone="error" icon={<Ban aria-hidden="true" className="size-3.5" />}>
      {t("removed")}
    </Badge>
  ) : (
    <span className="text-ink-2">{t("published")}</span>
  );
}
