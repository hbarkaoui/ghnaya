// Écritures sur les comptes (spec 2026-12-04 § 4.2 et § 4.4), partagées par `/admin` et la ligne de commande :
// la garde, l'action et sa ligne de journal tiennent dans une seule transaction. Pas de `server-only` (scripts).
import { eq } from "drizzle-orm";
import { type RoleChange, setUserRoles } from "@/lib/account/roles";
import { closeUser, liftSuspension, type SanctionedUser, suspendUser } from "@/lib/account/sanctions";
import type { GlobalRole } from "@/lib/auth/types";
import type { ClubRef } from "@/lib/clubs/types";
import type { Db, Executor, Tx } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { type Actor, logAdminEvent } from "./events";

export type AccountError = "notFound" | "isAdmin";
export interface RoleState {
  globalRole: GlobalRole;
  isAnimator: boolean;
}

type Refused = { ok: false; error: AccountError };

export async function userIdByEmail(db: Executor, email: string): Promise<string | null> {
  const [row] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  return row?.id ?? null;
}

/** Verrouille le compte visé. Depuis `/admin`, un compte admin est intouchable (spec § 4.2). */
async function lockTarget(tx: Tx, actor: Actor, userId: string) {
  const [row] = await tx
    .select({
      email: users.email,
      globalRole: users.globalRole,
      isAnimator: users.isAnimator,
      suspendedAt: users.suspendedAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (!row) return { ok: false as const, error: "notFound" as const };
  if (actor.via === "dashboard" && row.globalRole === "admin") return { ok: false as const, error: "isAdmin" as const };
  return { ok: true as const, row };
}

export function changeRoles(
  db: Db,
  actor: Actor,
  userId: string,
  change: RoleChange,
): Promise<{ ok: true; email: string; before: RoleState; after: RoleState } | Refused> {
  return db.transaction(async (tx) => {
    const target = await lockTarget(tx, actor, userId);
    if (!target.ok) return target;
    // Le rôle admin ne s'attribue qu'en ligne de commande.
    if (actor.via === "dashboard" && change.globalRole === "admin") return { ok: false as const, error: "isAdmin" as const };
    const { email, globalRole: previousRole, isAnimator: wasAnimator } = target.row;
    const before: RoleState = { globalRole: previousRole, isAnimator: wasAnimator };
    // La ligne est verrouillée : elle existe forcément.
    const { globalRole, isAnimator } = (await setUserRoles(tx, email, change))!;
    const after = { globalRole, isAnimator };
    if (before.globalRole !== globalRole || before.isAnimator !== isAnimator) {
      await logAdminEvent(tx, actor, { action: "roles_changed", targetType: "user", targetId: userId, details: { before, after } });
    }
    return { ok: true as const, email, before, after };
  });
}

export function suspendAccount(
  db: Db,
  actor: Actor,
  userId: string,
  reason: string,
): Promise<{ ok: true; user: SanctionedUser } | Refused | { ok: false; error: "alreadySuspended" }> {
  return db.transaction(async (tx) => {
    const target = await lockTarget(tx, actor, userId);
    if (!target.ok) return target;
    // Depuis `/admin` (page périmée, double envoi), rien à refaire ; la ligne de commande peut changer le motif.
    if (actor.via === "dashboard" && target.row.suspendedAt) return { ok: false as const, error: "alreadySuspended" as const };
    const user = (await suspendUser(tx, target.row.email, reason))!;
    await logAdminEvent(tx, actor, { action: "user_suspended", targetType: "user", targetId: userId, details: { reason } });
    return { ok: true as const, user };
  });
}

export function liftAccount(
  db: Db,
  actor: Actor,
  userId: string,
): Promise<{ ok: true; user: SanctionedUser } | Refused | { ok: false; error: "notSuspended" }> {
  return db.transaction(async (tx) => {
    const target = await lockTarget(tx, actor, userId);
    if (!target.ok) return target;
    if (actor.via === "dashboard" && !target.row.suspendedAt) return { ok: false as const, error: "notSuspended" as const };
    const user = (await liftSuspension(tx, target.row.email))!;
    await logAdminEvent(tx, actor, { action: "user_unsuspended", targetType: "user", targetId: userId });
    return { ok: true as const, user };
  });
}

export function closeAccount(
  db: Db,
  actor: Actor,
  userId: string,
  reason: string,
): Promise<{ ok: true; user: SanctionedUser } | Refused | { ok: false; error: "lastAnimator"; clubs: ClubRef[] }> {
  return db.transaction(async (tx) => {
    const target = await lockTarget(tx, actor, userId);
    if (!target.ok) return target;
    const { user, result } = (await closeUser(tx, target.row.email))!;
    if (!result.ok) return { ok: false as const, error: "lastAnimator" as const, clubs: result.clubs };
    // Seule ligne qui garde une adresse : le compte n'existe plus, et sa fermeture peut être contestée.
    await logAdminEvent(tx, actor, {
      action: "user_closed",
      targetType: "user",
      targetId: userId,
      details: { reason, email: user.email },
    });
    return { ok: true as const, user };
  });
}
