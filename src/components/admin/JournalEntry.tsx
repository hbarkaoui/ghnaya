import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { person, personLabel } from "@/components/moderation/parts";
import { Bidi } from "@/components/ui/Bidi";
import type { RoleState } from "@/lib/admin/accounts";
import type { AdminEventRow } from "@/lib/admin/events";
import { formatDateTime } from "@/lib/moderation/age";
import { DIALECTS } from "@/types/catalog";

const text = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);

/** Les noms d'un artiste notés dans `details`, joints ; nul s'il n'y en a pas de lisible. */
function artistNames(value: unknown): string | null {
  if (typeof value !== "object" || value === null) return null;
  const { nameAr, nameLatin } = value as { nameAr?: unknown; nameLatin?: unknown };
  return [text(nameAr), text(nameLatin)].filter(Boolean).join(" · ") || null;
}

/** Une ligne du journal : quand et par qui, puis l'action, sa cible et ce que `details` en dit. */
export async function JournalEntry({ event, locale }: { event: AdminEventRow; locale: string }) {
  const [t, tDialects] = await Promise.all([getTranslations("admin"), getTranslations("dialects")]);
  const iso = event.createdAt.toISOString();
  const actor = event.via === "cli" ? t("journal.cli") : await personLabel(event.actorName);
  const reason = text(event.details.reason);
  const dialect = DIALECTS.find((value) => value === event.details.dialect);
  // `before` et `after` portent des rôles ou des noms d'artiste, selon l'action.
  const { before, after } =
    event.action === "roles_changed" ? (event.details as { before?: RoleState; after?: RoleState }) : {};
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
        <ArtistDetails event={event} />
        <SongMergeDetails event={event} />
        {reason ? <p className="whitespace-pre-line">{t.rich("journal.reason", { reason, person })}</p> : null}
      </div>
    </li>
  );
}

/** Renommage, alias ou fusion : les noms, les chansons déplacées et les doublons probables. */
async function ArtistDetails({ event }: { event: AdminEventRow }) {
  if (event.targetType !== "artist") return null;
  const t = await getTranslations("admin.journal");
  const { details } = event;
  const before = artistNames(details.before);
  const after = artistNames(details.after);
  const alias = text(details.alias);
  const absorbed = text(details.mergedName);
  const moved = Number(details.count) || 0;
  const duplicates = Array.isArray(details.collisions) ? details.collisions.length : 0;

  return (
    <>
      {before && after ? <p>{t.rich("renamed", { before, after, person })}</p> : null}
      {alias ? <p>{t.rich("alias", { alias, person })}</p> : null}
      {event.action === "artists_merged" ? (
        <>
          {absorbed ? <p>{t.rich("absorbed", { name: absorbed, person })}</p> : null}
          <p>{t("moved", { count: moved, n: String(moved) })}</p>
        </>
      ) : null}
      {duplicates > 0 ? <p>{t("duplicates", { count: duplicates, n: String(duplicates) })}</p> : null}
    </>
  );
}

/** Fusion de doublons : les versions retirées et les playlists qui sont passées sur la version gardée. */
async function SongMergeDetails({ event }: { event: AdminEventRow }) {
  if (event.action !== "songs_merged") return null;
  const t = await getTranslations("admin.journal");
  const removed = Array.isArray(event.details.songIds) ? event.details.songIds.filter((id) => typeof id === "string") : [];
  const playlists = Number(event.details.playlists) || 0;
  return (
    <>
      <ul className="flex flex-wrap gap-x-4">
        {removed.map((id, index) => (
          <li key={id}>
            <Link href={`/admin/chansons/${id}`} className="inline-flex min-h-11 items-center text-link underline-offset-4 hover:underline">
              {t("removedVersion", { n: String(index + 1) })}
            </Link>
          </li>
        ))}
      </ul>
      <p>{t("playlistsUpdated", { count: playlists, n: String(playlists) })}</p>
    </>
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
  if (event.targetName !== null) {
    const base = { user: "/admin/comptes", song: "/admin/chansons", artist: "/admin/artistes" }[event.targetType];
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
  if (event.targetType !== "user") return <p>{t("missing")}</p>;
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
