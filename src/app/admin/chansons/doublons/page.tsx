import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { DuplicateGroups } from "@/components/admin/DuplicateGroups";
import { DoneToast } from "@/components/moderation/DoneToast";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { duplicatesHref } from "@/lib/admin/duplicateHrefs";
import { allDuplicates } from "@/lib/admin/duplicates";
import { requireAdmin } from "@/lib/admin/gate";
import { first, parsePage } from "@/lib/admin/userFilters";
import { db } from "@/lib/db/client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("title"), robots: { index: false } };
}

/** Les doublons probables de tous les artistes (spec 2026-12-05 § 1.2), 50 groupes par page. Réservé aux admins. */
export default async function AdminDuplicatesPage({ searchParams }: PageProps<"/admin/chansons/doublons">) {
  const query = await searchParams;
  const page = parsePage(query.page);
  const statut = first(query.statut);
  await requireAdmin(duplicatesHref(page));
  const [t, { groups, total, lastPage }] = await Promise.all([getTranslations("admin"), allDuplicates(db, page)]);
  // La dernière fusion d'une page la vide : on revient à la précédente.
  if (page > lastPage) redirect(duplicatesHref(lastPage, statut));

  return (
    <>
      <PageHeader variant="sub" title={t("title")} backHref="/admin/chansons" wide />
      <PageMain width="wide">
        <DoneToast message={statut === "songs-merged" ? t("songs.merge.done") : null} />
        <h2 className="text-lg font-medium">{t("songs.merge.allTitle")}</h2>
        {total === 0 ? (
          <div className="mt-4">
            <EmptyState
              title={t("songs.merge.empty.title")}
              body={t("songs.merge.empty.body")}
              action={{ label: t("songs.merge.empty.action"), href: "/admin/chansons" }}
            />
          </div>
        ) : (
          <>
            <p className="mt-1 text-ink-2">{t("songs.merge.allHint")}</p>
            <p className="mt-4 text-ink-2">{t("songs.merge.count", { count: total, n: String(total) })}</p>
            <DuplicateGroups groups={groups} page={page} />
            <Pagination page={page} lastPage={lastPage} hrefFor={(p) => duplicatesHref(p)} />
          </>
        )}
      </PageMain>
    </>
  );
}
