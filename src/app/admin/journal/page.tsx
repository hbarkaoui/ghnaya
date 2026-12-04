import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { AdminTabs } from "@/components/admin/AdminTabs";
import { JournalEntry } from "@/components/admin/JournalEntry";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { listAdminEvents } from "@/lib/admin/events";
import { requireAdmin } from "@/lib/admin/gate";
import { adminJournalHref, parseJournalFilters } from "@/lib/admin/journalFilters";
import { db } from "@/lib/db/client";
import { ADMIN_TARGETS } from "@/types/admin";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("title"), robots: { index: false } };
}

/** Journal (spec 2026-12-04 § 4.4) : du plus récent au plus ancien, 50 par page, en lecture seule. Réservé aux admins. */
export default async function AdminJournalPage({ searchParams }: PageProps<"/admin/journal">) {
  const filters = parseJournalFilters(await searchParams);
  await requireAdmin(adminJournalHref(filters));
  const [t, locale, { items, lastPage }] = await Promise.all([
    getTranslations("admin"),
    getLocale(),
    listAdminEvents(db, filters),
  ]);

  return (
    <>
      <PageHeader variant="sub" title={t("title")} backHref="/moi" wide />
      <PageMain width="wide">
        <AdminTabs />
        <nav aria-label={t("journal.filters.label")} className="mt-6">
          <ul className="flex flex-wrap gap-2">
            {[null, ...ADMIN_TARGETS].map((targetType) => {
              const current = targetType === filters.targetType;
              return (
                <li key={targetType ?? "all"}>
                  {/* Le filtre actif porte une coche : il ne se lit pas à la couleur seule (WCAG 1.4.1). */}
                  <Link
                    href={adminJournalHref({ targetType, page: 1 })}
                    aria-current={current ? "page" : undefined}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-4 text-sm font-medium text-ink hover:bg-well aria-[current=page]:border-focus aria-[current=page]:bg-selected"
                  >
                    {current ? <Check aria-hidden="true" className="-ms-1 size-4 shrink-0" /> : null}
                    {t(`journal.filters.${targetType ?? "all"}`)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="mt-6">
          {items.length === 0 ? (
            <EmptyState
              title={t("journal.empty.title")}
              body={t("journal.empty.body")}
              action={
                filters.targetType || filters.page > 1
                  ? { label: t("journal.empty.action"), href: "/admin/journal" }
                  : undefined
              }
            />
          ) : (
            <>
              <ul aria-label={t("tabs.journal")} className="flex flex-col gap-3">
                {items.map((event) => (
                  <JournalEntry key={event.id} event={event} locale={locale} />
                ))}
              </ul>
              <Pagination page={filters.page} lastPage={lastPage} hrefFor={(page) => adminJournalHref({ ...filters, page })} />
            </>
          )}
        </div>
      </PageMain>
    </>
  );
}
