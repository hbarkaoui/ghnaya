// Lectures de `/admin/comptes` (spec 2026-12-04 § 4.1). Elles rendent des adresses : l'appelant vérifie le droit
// (`requireAdmin`) avant.
import "server-only";
import { and, asc, eq, ilike, isNotNull, isNull, or } from "drizzle-orm";
import type { ClubMembershipRef, GlobalRole } from "@/lib/auth/types";
import { membershipsOf } from "@/lib/clubs/queries";
import type { Db } from "@/lib/db/client";
import { reports, songRevisions, users } from "@/lib/db/schema";
import { isUuid } from "@/lib/db/uuid";
import { ADMIN_PAGE_SIZE } from "./events";
import type { AdminUserFilters } from "./userFilters";

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  globalRole: GlobalRole;
  isAnimator: boolean;
  suspendedAt: Date | null;
  lastActiveAt: Date;
}

const ROW = {
  id: users.id,
  name: users.name,
  email: users.email,
  globalRole: users.globalRole,
  isAnimator: users.isAnimator,
  suspendedAt: users.suspendedAt,
  lastActiveAt: users.lastActiveAt,
};

/** Une page de comptes, triés par nom puis adresse. */
export async function listUsers(
  db: Db,
  { q, role, state, page }: AdminUserFilters,
): Promise<{ items: AdminUserRow[]; total: number; lastPage: number }> {
  // `%`, `_` et `\` saisis sont cherchés tels quels.
  const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const where = and(
    q ? or(ilike(users.name, pattern), ilike(users.email, pattern)) : undefined,
    role === "animator" ? eq(users.isAnimator, true) : role ? eq(users.globalRole, role) : undefined,
    state === "suspended" ? isNotNull(users.suspendedAt) : state === "active" ? isNull(users.suspendedAt) : undefined,
  );
  const total = await db.$count(users, where);
  const items = await db
    .select(ROW)
    .from(users)
    .where(where)
    .orderBy(asc(users.name), asc(users.email))
    .limit(ADMIN_PAGE_SIZE)
    .offset((page - 1) * ADMIN_PAGE_SIZE);
  return { items, total, lastPage: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)) };
}

export interface AdminUserDetail extends AdminUserRow {
  createdAt: Date;
  suspensionReason: string | null;
  clubs: ClubMembershipRef[];
  revisionCount: number;
  reportCount: number;
}

/** La fiche d'un compte ; nul si l'identifiant est mal formé ou inconnu. */
export async function getAdminUser(db: Db, id: string): Promise<AdminUserDetail | null> {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select({ ...ROW, createdAt: users.createdAt, suspensionReason: users.suspensionReason })
    .from(users)
    .where(eq(users.id, id));
  if (!row) return null;
  const [clubs, revisionCount, reportCount] = await Promise.all([
    membershipsOf(id),
    db.$count(songRevisions, eq(songRevisions.authorId, id)),
    db.$count(reports, eq(reports.reporterId, id)),
  ]);
  return { ...row, clubs, revisionCount, reportCount };
}
