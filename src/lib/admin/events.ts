// Journal d'administration (spec 2026-12-04 § 4.4). Pas de `server-only` : les commandes en ligne
// (`user:role`, `user:suspend`, `songs:remove`) y écrivent aussi.
import { desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db, Executor } from "@/lib/db/client";
import { adminEvents, artists, songs, users } from "@/lib/db/schema";
import type { AdminAction, AdminTarget } from "@/types/admin";

export { ADMIN_ACTIONS, ADMIN_TARGETS, type AdminAction, type AdminTarget } from "@/types/admin";

export const ADMIN_PAGE_SIZE = 50;

export type Actor = { via: "dashboard"; actorId: string } | { via: "cli" };

export interface AdminEventInput {
  action: AdminAction;
  targetType: AdminTarget;
  targetId: string | null;
  details?: Record<string, unknown>;
}

/** À appeler avec la transaction de l'action : pas d'action sans trace, ni de trace sans action. */
export async function logAdminEvent(db: Executor, actor: Actor, event: AdminEventInput): Promise<void> {
  await db
    .insert(adminEvents)
    .values({ ...event, via: actor.via, actorId: actor.via === "dashboard" ? actor.actorId : null });
}

export interface AdminEventRow {
  id: string;
  createdAt: Date;
  via: "dashboard" | "cli";
  /** Nul : ligne de commande, ou compte supprimé. */
  actorName: string | null;
  action: AdminAction;
  targetType: AdminTarget;
  targetId: string | null;
  /** Nom du compte ou de l'artiste, ou titre de la chanson, lu à l'affichage ; nul s'il n'existe plus. */
  targetName: string | null;
  details: Record<string, unknown>;
}

const actors = alias(users, "actors");

/** Une page du journal, du plus récent au plus ancien. */
export async function listAdminEvents(
  db: Db,
  filter: { targetType: AdminTarget | null; page: number },
): Promise<{ items: AdminEventRow[]; total: number; lastPage: number }> {
  const where = filter.targetType ? eq(adminEvents.targetType, filter.targetType) : undefined;
  const total = await db.$count(adminEvents, where);
  const items = await db
    .select({
      id: adminEvents.id,
      createdAt: adminEvents.createdAt,
      via: adminEvents.via,
      actorName: actors.name,
      action: adminEvents.action,
      targetType: adminEvents.targetType,
      targetId: adminEvents.targetId,
      // Les identifiants sont des UUID : une cible ne peut correspondre qu'à la table de son type.
      targetName: sql<string | null>`coalesce(${users.name}, ${songs.titleAr}, ${songs.titleLatin}, ${artists.nameAr}, ${artists.nameLatin})`,
      details: adminEvents.details,
    })
    .from(adminEvents)
    .leftJoin(actors, eq(actors.id, adminEvents.actorId))
    .leftJoin(users, eq(users.id, adminEvents.targetId))
    .leftJoin(songs, eq(songs.id, adminEvents.targetId))
    .leftJoin(artists, eq(artists.id, adminEvents.targetId))
    .where(where)
    .orderBy(desc(adminEvents.createdAt), desc(adminEvents.id))
    .limit(ADMIN_PAGE_SIZE)
    .offset((filter.page - 1) * ADMIN_PAGE_SIZE);
  return { items, total, lastPage: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)) };
}
