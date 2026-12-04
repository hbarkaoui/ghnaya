import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { AdminArtistRow } from "@/lib/admin/artistQueries";

const COLUMNS = ["nameAr", "nameLatin", "aliases", "songs"] as const;
const CELL = "md:table-cell md:px-2 md:py-2 md:align-middle lg:px-3";
const NAME_CELL = `max-md:w-full md:w-1/3 ${CELL}`;
const NAME_LINK =
  "flex min-h-11 flex-col items-start justify-center font-medium text-link underline-offset-4 wrap-anywhere hover:underline";

/**
 * Artistes : un tableau à partir de 768 px, une carte par ligne en dessous (rôles ARIA écrits, en-têtes masqués à
 * l'écran seulement, comme `SongTable`). Chaque nom mène à la fiche ; sur une carte, les nombres disent ce qu'ils
 * comptent.
 */
export async function ArtistTable({ artists }: { artists: AdminArtistRow[] }) {
  const t = await getTranslations("admin");

  return (
    <div className="mt-3 md:rounded-lg md:bg-card md:px-1">
      <table role="table" aria-label={t("tabs.artists")} className="block w-full md:table md:border-collapse md:text-sm lg:text-base">
        <thead role="rowgroup" className="max-md:sr-only md:table-header-group">
          <tr role="row">
            {COLUMNS.map((column) => (
              <th key={column} role="columnheader" scope="col" className="px-2 py-3 text-start text-sm font-medium text-ink-2 lg:px-3">
                {t(`artists.columns.${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="flex flex-col gap-3 md:table-row-group">
          {artists.map((artist) => (
            <tr
              key={artist.id}
              role="row"
              className="flex flex-wrap gap-x-4 rounded-lg bg-card px-4 py-3 md:table-row md:rounded-none md:border-t md:border-line-subtle md:bg-transparent"
            >
              {/* `items-start` : chaque nom, quelle que soit son écriture, reste du côté du début de la ligne. */}
              <td role="cell" className={NAME_CELL}>
                {artist.nameAr ? (
                  <Link href={`/admin/artistes/${artist.id}`} className={NAME_LINK}>
                    <span lang="ar" dir="rtl">
                      {artist.nameAr}
                    </span>
                  </Link>
                ) : null}
              </td>
              <td role="cell" className={NAME_CELL}>
                {artist.nameLatin ? (
                  <Link href={`/admin/artistes/${artist.id}`} className={NAME_LINK}>
                    <span dir="ltr">{artist.nameLatin}</span>
                  </Link>
                ) : null}
              </td>
              <td role="cell" className={`text-ink-2 ${CELL}`}>
                <span className="md:hidden">{t("artists.aliasCount", { count: artist.aliasCount, n: String(artist.aliasCount) })}</span>
                <span className="max-md:hidden">{artist.aliasCount}</span>
              </td>
              <td role="cell" className={`text-ink-2 ${CELL}`}>
                <span className="md:hidden">{t("artists.songCount", { count: artist.songCount, n: String(artist.songCount) })}</span>
                <span className="max-md:hidden">{artist.songCount}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
