import { eq } from "drizzle-orm";
import { checkEmail } from "@/lib/auth/email";
import type { Db, Executor } from "@/lib/db/client";
import { sessions, users } from "@/lib/db/schema";
import { type DeleteAccountResult, deleteUserAccount } from "./write";

/**
 * Sanctions des conditions d'utilisation (« Signalements, retraits et recours ») : suspendre, rétablir ou
 * fermer le compte d'un membre, toujours avec un motif qui lui est envoyé. Lancées par un admin en ligne de
 * commande (`pnpm user:suspend`), comme l'attribution des rôles : la spec ne prévoit pas de page d'administration.
 */
export type SanctionArgs =
  | { ok: true; email: string; action: "suspend" | "close"; reason: string }
  | { ok: true; email: string; action: "lift" }
  | { ok: false; error: string };

export const REASON_MAX = 1000;

const USAGE =
  'Usage : pnpm user:suspend <email> --motif "…" | <email> --lever | <email> --fermer --motif "…"';

export function parseSanctionArgs(argv: string[]): SanctionArgs {
  const [rawEmail, ...flags] = argv;
  const email = checkEmail(rawEmail);
  if (!email.ok) return { ok: false, error: USAGE };

  let action: "suspend" | "close" | "lift" = "suspend";
  let reason: string | undefined;
  for (let i = 0; i < flags.length; i += 1) {
    const flag = flags[i];
    if (flag === "--lever") action = "lift";
    else if (flag === "--fermer") action = "close";
    else if (flag === "--motif" && flags[i + 1] !== undefined) {
      reason = flags[i + 1].trim();
      i += 1;
    } else return { ok: false, error: USAGE };
  }
  if (action === "lift") {
    return reason === undefined ? { ok: true, email: email.email, action } : { ok: false, error: USAGE };
  }
  // Le motif est envoyé au membre : obligatoire (art. 17 du règlement sur les services numériques).
  if (!reason) return { ok: false, error: `Motif obligatoire. ${USAGE}` };
  if (reason.length > REASON_MAX) return { ok: false, error: `Motif trop long (${REASON_MAX} caractères au plus).` };
  return { ok: true, email: email.email, action, reason };
}

export interface SanctionedUser {
  id: string;
  email: string;
  locale: "fr" | "ar";
}

const target = { id: users.id, email: users.email, locale: users.locale };

/** Suspend le compte et ferme ses sessions ouvertes. Nul si aucun compte n'a cette adresse. */
export function suspendUser(db: Executor, email: string, reason: string): Promise<SanctionedUser | null> {
  return db.transaction(async (tx) => {
    const [user] = await tx
      .update(users)
      .set({ suspendedAt: new Date(), suspensionReason: reason, updatedAt: new Date() })
      .where(eq(users.email, email))
      .returning(target);
    if (!user) return null;
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
    return user;
  });
}

export async function liftSuspension(db: Executor, email: string): Promise<SanctionedUser | null> {
  const [user] = await db
    .update(users)
    .set({ suspendedAt: null, suspensionReason: null, updatedAt: new Date() })
    .where(eq(users.email, email))
    .returning(target);
  return user ?? null;
}

/** Ferme (supprime) le compte, avec les mêmes règles qu'une suppression par son titulaire. */
export async function closeUser(
  db: Executor,
  email: string,
): Promise<{ user: SanctionedUser; result: DeleteAccountResult } | null> {
  const [user] = await db.select(target).from(users).where(eq(users.email, email));
  if (!user) return null;
  return { user, result: await deleteUserAccount(db, user.id) };
}

export async function isSuspended(db: Db, userId: string): Promise<boolean> {
  const [row] = await db.select({ suspendedAt: users.suspendedAt }).from(users).where(eq(users.id, userId));
  return Boolean(row?.suspendedAt);
}
