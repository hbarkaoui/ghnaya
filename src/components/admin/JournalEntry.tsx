import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { person, personLabel } from "@/components/moderation/parts";
import { Bidi } from "@/components/ui/Bidi";
import type { RoleState } from "@/lib/admin/accounts";
import type { AdminEventRow } from "@/lib/admin/events";
import { formatDateTime } from "@/lib/moderation/age";
import { DIALECTS } from "@/types/catalog";

const text = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);

/** Une ligne du journal : quand et par qui, puis l'action, sa cible, le motif, les rôles ou le dialecte. */
export async function JournalEntry({ event, locale }: { event: AdminEventRow; locale: string }) {
  const [t, tDialects] = await Promise.all([getTranslations("admin"), getTranslations("dialects")]);
  const iso = event.createdAt.toISOString();
  const actor = event.via === "cli" ? t("journal.cli") : await personLabel(event.actorName);
  const reason = text(event.details.reason);
  const dialect = DIALECTS.find((value) => value === event.details.dialect);
  const { before, after } = event.details as { before?: RoleState; after?: RoleState };
  const roles = (state: RoleState) =>
    [t(`roles.${state.globalRole}`), ...(state.isAnimator ? [t("roles.animator")] : [])].join(" · ");

  return (
    <li className="grid gap-x-6 gap-y-1 rounded-lg bg-card px-4 py-3 wrap-anywhere md:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="text-sm text-ink-2">
        <p>
          <time dateTime={iso}>{formatDateTime(iso, locale)}</time>
        </p>
        <p>{t.rich("journal.by", { name: actor, person })}</p>
      </div>
      <div>
        <p className="font-medium">{t(`journal.actions.${event.action}`)}</p>
        <Target event={event} />
        {dialect ? <p>{t("journal.dialect", { dialect: tDialects(dialect) })}</p> : null}
        {before && after ? <p>{t("journal.roleChange", { before: roles(before), after: roles(after) })}</p> : null}
        {reason ? <p className="whitespace-pre-line">{t.rich("journal.reason", { reason, person })}</p> : null}
      </div>
    </li>
  );
}

/** Cible, nommée à l'affichage. Seule la fermeture d'un compte garde son adresse dans le journal. */
async function Target({ event }: { event: AdminEventRow }) {
  const t = await getTranslations("admin.journal");

  // Retrait ou rétablissement en masse : pas de cible unique.
  if (event.targetId === null) {
    const count = Number(event.details.count) || 0;
    return <p>{t("songs", { count, n: String(count) })}</p>;
  }
  if (event.targetName !== null && event.targetType !== "artist") {
    const base = event.targetType === "user" ? "/admin/comptes" : "/admin/chansons";
    return (
      <p>
        <Link
          href={`${base}/${event.targetId}`}
          className="inline-flex min-h-11 min-w-11 items-center text-link underline-offset-4 hover:underline"
        >
          <Bidi>{event.targetName}</Bidi>
        </Link>
      </p>
    );
  }
  if (event.targetType !== "user") return <p>{event.targetName === null ? t("missing") : <Bidi>{event.targetName}</Bidi>}</p>;
  const email = event.action === "user_closed" ? text(event.details.email) : null;
  return (
    <p>
      {await personLabel(null)}
      {email ? (
        <>
          <span aria-hidden="true"> · </span>
          <Bidi>{email}</Bidi>
        </>
      ) : null}
    </p>
  );
}
