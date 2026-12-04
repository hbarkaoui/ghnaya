import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { CloseForm, RolesForm, SuspensionForm } from "@/components/admin/AccountForms";
import { AccountDate, AccountState, RoleBadges } from "@/components/admin/UserTable";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { Bidi } from "@/components/ui/Bidi";
import { REASON_MAX } from "@/lib/account/sanctions";
import { requireAdmin } from "@/lib/admin/gate";
import { getAdminUser } from "@/lib/admin/queries";
import { canActOnAccount } from "@/lib/auth/permissions";
import { db } from "@/lib/db/client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("title"), robots: { index: false } };
}

/**
 * Fiche d'un compte (spec 2026-12-04 § 4.1 et § 4.2) : ses informations, puis les actions. Un compte admin n'en
 * a aucune (le sien compris). Réservé aux admins.
 */
export default async function AdminUserPage({ params }: PageProps<"/admin/comptes/[id]">) {
  const { id } = await params;
  const admin = await requireAdmin(`/admin/comptes/${id}`);
  const user = await getAdminUser(db, id);
  if (!user) notFound();
  const [t, tClubs] = await Promise.all([getTranslations("admin"), getTranslations("clubs.roles")]);

  return (
    <>
      <PageHeader variant="sub" title={t("title")} backHref="/admin/comptes" wide />
      <PageMain width="wide">
        <h2 className="text-2xl font-medium wrap-anywhere">
          <Bidi>{user.name}</Bidi>
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
          <section aria-label={t("user.info")}>
            <dl className="divide-y divide-line-subtle rounded-lg bg-card">
              <Fact label={t("user.email")}>
                <span dir="ltr">{user.email}</span>
              </Fact>
              <Fact label={t("user.roles")}>
                <RoleBadges user={user} />
              </Fact>
              <Fact label={t("user.state")}>
                <AccountState suspendedAt={user.suspendedAt} />
              </Fact>
              {user.suspendedAt && user.suspensionReason ? (
                <Fact label={t("user.suspensionReason")}>
                  <span dir="auto" className="block whitespace-pre-line">
                    {user.suspensionReason}
                  </span>
                </Fact>
              ) : null}
              <Fact label={t("user.created")}>
                <AccountDate date={user.createdAt} />
              </Fact>
              <Fact label={t("user.lastActive")}>
                <AccountDate date={user.lastActiveAt} />
              </Fact>
              <Fact label={t("user.clubs")}>
                {user.clubs.length === 0 ? (
                  t("user.noClub")
                ) : (
                  <ul>
                    {user.clubs.map((club) => (
                      <li key={club.slug}>
                        <Bidi>{club.name}</Bidi>
                        <span className="text-ink-2"> · {tClubs(club.role)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Fact>
              <Fact label={t("user.revisions")}>{user.revisionCount}</Fact>
              <Fact label={t("user.reports")}>{user.reportCount}</Fact>
            </dl>
          </section>

          {canActOnAccount(admin, user) ? (
            <div className="flex flex-col gap-4">
              <RolesForm userId={user.id} moderator={user.globalRole === "moderator"} animator={user.isAnimator} />
              <SuspensionForm userId={user.id} suspended={user.suspendedAt !== null} reasonMax={REASON_MAX} />
              <CloseForm userId={user.id} reasonMax={REASON_MAX} />
            </div>
          ) : (
            <p className="rounded-lg bg-info-soft p-4 text-info">{t("errors.isAdmin")}</p>
          )}
        </div>
      </PageMain>
    </>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="px-4 py-3">
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="wrap-anywhere">{children}</dd>
    </div>
  );
}
