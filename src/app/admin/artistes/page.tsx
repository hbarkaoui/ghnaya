import { Search } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminTabs } from "@/components/admin/AdminTabs";
import { DuplicatesLink } from "@/components/admin/DuplicatesLink";
import { ArtistTable } from "@/components/admin/ArtistTable";
import { TextField } from "@/components/form/TextField";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { BUTTON_PRIMARY } from "@/components/ui/styles";
import { adminArtistsHref, parseArtistFilters } from "@/lib/admin/artistFilters";
import { listAdminArtists } from "@/lib/admin/artistQueries";
import { requireAdmin } from "@/lib/admin/gate";
import { db } from "@/lib/db/client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("title"), robots: { index: false } };
}

/** Artistes (spec 2026-12-04 § 3) : recherche sur noms et alias dans l'adresse, 50 par page. Réservé aux admins. */
export default async function AdminArtistsPage({ searchParams }: PageProps<"/admin/artistes">) {
  const filters = parseArtistFilters(await searchParams);
  await requireAdmin(adminArtistsHref(filters));
  const [t, { items, total, lastPage }] = await Promise.all([getTranslations("admin"), listAdminArtists(db, filters)]);

  return (
    <>
      <PageHeader variant="sub" title={t("title")} backHref="/moi" wide />
      <PageMain width="wide">
        <AdminTabs />
        {/* Le comptage parcourt tout le catalogue : la page n'attend pas. */}
        <Suspense fallback={null}>
          <DuplicatesLink />
        </Suspense>
        <form
          // Champ non contrôlé : il repart de l'adresse quand elle change (« Effacer la recherche »).
          key={adminArtistsHref(filters)}
          action="/admin/artistes"
          role="search"
          aria-label={t("artists.search.label")}
          className="mt-6 grid gap-3 md:grid-cols-[1fr_auto] md:items-end"
        >
          <TextField label={t("artists.search.field")} type="search" name="q" dir="auto" defaultValue={filters.q} />
          <button type="submit" className={`${BUTTON_PRIMARY} min-h-12`}>
            <Search aria-hidden="true" className="size-4" />
            {t("artists.search.submit")}
          </button>
        </form>
        <div className="mt-6">
          {items.length === 0 ? (
            <EmptyState
              title={t("artists.empty.title")}
              body={t("artists.empty.body")}
              action={{ label: t("artists.empty.action"), href: "/admin/artistes" }}
            />
          ) : (
            <>
              <p className="text-ink-2">{t("artists.count", { count: total, n: String(total) })}</p>
              <ArtistTable artists={items} />
              <Pagination page={filters.page} lastPage={lastPage} hrefFor={(page) => adminArtistsHref({ ...filters, page })} />
            </>
          )}
        </div>
      </PageMain>
    </>
  );
}
