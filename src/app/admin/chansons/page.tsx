import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminTabs } from "@/components/admin/AdminTabs";
import { DuplicatesLink } from "@/components/admin/DuplicatesLink";
import { SongBulk } from "@/components/admin/SongBulk";
import { SongFilters } from "@/components/admin/SongFilters";
import { SongTable } from "@/components/admin/SongTable";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { artistDisplayName } from "@/components/song/artistName";
import { Bidi } from "@/components/ui/Bidi";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { BUTTON_PRIMARY } from "@/components/ui/styles";
import { requireAdmin } from "@/lib/admin/gate";
import { adminSongsHref, parseSongFilters } from "@/lib/admin/songFilters";
import { listAdminSongs } from "@/lib/admin/songQueries";
import { db } from "@/lib/db/client";
import { NOTE_MAX } from "@/lib/moderation/review";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("title"), robots: { index: false } };
}

/** Chansons (spec 2026-12-04 § 5.1 et § 5.4) : recherche et filtres dans l'adresse, 50 par page, actions en lot. Réservé aux admins. */
export default async function AdminSongsPage({ searchParams }: PageProps<"/admin/chansons">) {
  const filters = parseSongFilters(await searchParams);
  await requireAdmin(adminSongsHref(filters));
  const [t, locale, { items, total, lastPage, tooShort, artist }] = await Promise.all([
    getTranslations("admin"),
    getLocale(),
    listAdminSongs(db, filters),
  ]);

  return (
    <>
      <PageHeader variant="sub" title={t("title")} backHref="/moi" wide />
      <PageMain width="wide">
        <AdminTabs />
        {/* Le comptage parcourt tout le catalogue : la page n'attend pas. */}
        <Suspense fallback={null}>
          <DuplicatesLink />
        </Suspense>
        <Link href="/admin/chansons/nouvelle" className={`mt-6 ${BUTTON_PRIMARY}`}>
          <Plus aria-hidden="true" className="size-5" />
          {t("songs.add")}
        </Link>
        <div className="mt-6">
          <SongFilters filters={filters} />
        </div>
        {artist ? (
          <p className="mt-4 flex flex-wrap items-center gap-x-4">
            <span>
              {t.rich("songs.artist", {
                name: artistDisplayName(artist, locale).name,
                person: (chunks) => <Bidi>{chunks}</Bidi>,
              })}
            </span>
            <Link
              href={adminSongsHref({ ...filters, artistId: null, page: 1 })}
              className="inline-flex min-h-11 items-center text-link underline underline-offset-4"
            >
              {t("songs.clearArtist")}
            </Link>
          </p>
        ) : null}
        <div className="mt-6">
          {tooShort ? (
            <p className="text-ink-2">{t("songs.tooShort")}</p>
          ) : (
            <>
              {/* Toujours là, liste vide comprise : le résultat d'une action reste affiché. La sélection ne suit
                  pas un changement de filtre ou de page. */}
              <SongBulk key={adminSongsHref(filters)} rows={items.length} reasonMax={NOTE_MAX}>
                {items.length === 0 ? (
                  <EmptyState
                    title={t("songs.empty.title")}
                    body={t("songs.empty.body")}
                    action={{ label: t("songs.empty.action"), href: "/admin/chansons" }}
                  />
                ) : (
                  <>
                    <p className="text-ink-2">{t("songs.count", { count: total, n: String(total) })}</p>
                    <SongTable songs={items} filters={filters} selectable />
                  </>
                )}
              </SongBulk>
              {items.length === 0 ? null : (
                <Pagination page={filters.page} lastPage={lastPage} hrefFor={(page) => adminSongsHref({ ...filters, page })} />
              )}
            </>
          )}
        </div>
      </PageMain>
    </>
  );
}
