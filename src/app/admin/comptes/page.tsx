import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminTabs } from "@/components/admin/AdminTabs";
import { UserFilters } from "@/components/admin/UserFilters";
import { UserTable } from "@/components/admin/UserTable";
import { DoneToast } from "@/components/moderation/DoneToast";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { requireAdmin } from "@/lib/admin/gate";
import { listUsers } from "@/lib/admin/queries";
import { adminUsersHref, parseUserFilters } from "@/lib/admin/userFilters";
import { db } from "@/lib/db/client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("title"), robots: { index: false } };
}

/** Comptes (spec 2026-12-04 § 4.1) : recherche et filtres dans l'adresse, 50 par page. Réservé aux admins. */
export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/comptes">) {
  const raw = await searchParams;
  const filters = parseUserFilters(raw);
  await requireAdmin(adminUsersHref(filters));
  const [t, { items, total, lastPage }] = await Promise.all([getTranslations("admin"), listUsers(db, filters)]);
  // Retour d'une fermeture de compte.
  const done = raw.statut === "closed" || raw.statut === "closedNoMail" ? t(`done.${raw.statut}`) : null;

  return (
    <>
      <PageHeader variant="sub" title={t("title")} backHref="/moi" wide />
      <PageMain width="wide">
        <DoneToast message={done} />
        <AdminTabs />
        <div className="mt-6">
          <UserFilters filters={filters} />
        </div>
        <div className="mt-6">
          {items.length === 0 ? (
            <EmptyState
              title={t("users.empty.title")}
              body={t("users.empty.body")}
              action={{ label: t("users.empty.action"), href: "/admin/comptes" }}
            />
          ) : (
            <>
              <p className="text-ink-2">{t("users.count", { count: total, n: String(total) })}</p>
              <UserTable users={items} />
              <Pagination page={filters.page} lastPage={lastPage} hrefFor={(page) => adminUsersHref({ ...filters, page })} />
            </>
          )}
        </div>
      </PageMain>
    </>
  );
}
