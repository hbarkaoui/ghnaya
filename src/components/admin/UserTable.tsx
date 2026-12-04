import { Ban } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/Badge";
import { Bidi } from "@/components/ui/Bidi";
import type { AdminUserRow } from "@/lib/admin/queries";
import { formatProposalDate } from "@/lib/moderation/age";

export async function RoleBadges({ user }: { user: Pick<AdminUserRow, "globalRole" | "isAnimator"> }) {
  const t = await getTranslations("admin.roles");
  return (
    <span className="flex flex-wrap gap-1.5">
      <Badge tone={user.globalRole === "member" ? "neutral" : "info"}>{t(user.globalRole)}</Badge>
      {user.isAnimator ? <Badge tone="info">{t("animator")}</Badge> : null}
    </span>
  );
}

export async function AccountState({ suspendedAt }: Pick<AdminUserRow, "suspendedAt">) {
  const t = await getTranslations("admin.states");
  return suspendedAt ? (
    <Badge tone="error" icon={<Ban aria-hidden="true" className="size-3.5" />}>
      {t("suspended")}
    </Badge>
  ) : (
    <span className="text-ink-2">{t("active")}</span>
  );
}

/** Date dans la langue de l'interface. */
export async function AccountDate({ date }: { date: Date }) {
  const iso = date.toISOString();
  return <time dateTime={iso}>{formatProposalDate(iso, await getLocale())}</time>;
}

const COLUMNS = ["name", "email", "roles", "state", "lastActive"] as const;
const CELL = "md:table-cell md:px-2 md:py-2 md:align-middle lg:px-3";

/**
 * Comptes : un tableau à partir de 768 px, une carte par ligne en dessous. Les lignes passant en `block`/`flex`,
 * les rôles ARIA sont écrits pour que le tableau reste un tableau pour les lecteurs d'écran ; les en-têtes sont
 * alors masqués à l'écran seulement.
 */
export async function UserTable({ users }: { users: AdminUserRow[] }) {
  const t = await getTranslations("admin");

  return (
    <div className="mt-3 md:rounded-lg md:bg-card md:px-1">
      <table role="table" aria-label={t("tabs.users")} className="block w-full md:table md:border-collapse md:text-sm lg:text-base">
        <thead role="rowgroup" className="max-md:sr-only md:table-header-group">
          <tr role="row">
            {COLUMNS.map((column) => (
              <th
                key={column}
                role="columnheader"
                scope="col"
                // La largeur du nom est réservée : sinon une longue adresse l'écrase, les deux pouvant se couper partout.
                className={`px-2 py-3 text-start text-sm font-medium text-ink-2 lg:px-3 ${column === "name" ? "md:w-1/5" : ""}`}
              >
                {t(`users.columns.${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="flex flex-col gap-3 md:table-row-group">
          {users.map((user) => (
            <tr
              key={user.id}
              role="row"
              className="flex flex-col gap-1.5 rounded-lg bg-card px-4 py-3 md:table-row md:rounded-none md:border-t md:border-line-subtle md:bg-transparent"
            >
              <td role="cell" className={CELL}>
                <Link
                  href={`/admin/comptes/${user.id}`}
                  className="inline-flex min-h-11 min-w-11 items-center font-medium text-link underline-offset-4 wrap-anywhere hover:underline"
                >
                  <Bidi>{user.name}</Bidi>
                </Link>
              </td>
              <td role="cell" className={`wrap-anywhere ${CELL}`}>
                <span dir="ltr">{user.email}</span>
              </td>
              <td role="cell" className={CELL}>
                <RoleBadges user={user} />
              </td>
              <td role="cell" className={CELL}>
                <AccountState suspendedAt={user.suspendedAt} />
              </td>
              <td role="cell" className={`text-sm text-ink-2 md:whitespace-nowrap ${CELL}`}>
                {/* En carte, sans en-tête visible : le libellé de la colonne précède la date. */}
                <span aria-hidden="true" className="me-1.5 md:hidden">
                  {t("users.columns.lastActive")}
                </span>
                <AccountDate date={user.lastActiveAt} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
