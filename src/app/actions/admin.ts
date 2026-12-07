"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { notFound, redirect, RedirectType } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { REASON_MAX, type SanctionedUser } from "@/lib/account/sanctions";
import { type AccountError, changeRoles, closeAccount, liftAccount, suspendAccount } from "@/lib/admin/accounts";
import type { Actor } from "@/lib/admin/events";
import { requireAdmin } from "@/lib/admin/gate";
import { getAdminUser } from "@/lib/admin/queries";
import { isRecentSignIn } from "@/lib/admin/recentSignIn";
import { getAuth } from "@/lib/auth/auth";
import { signInHref } from "@/lib/auth/returnPath";
import type { ClubRef } from "@/lib/clubs/types";
import { normalizeMultiline } from "@/lib/contribution/validate";
import { db } from "@/lib/db/client";
import { type ModerationNotice, moderationEmail } from "@/lib/mail/moderationEmail";
import { sendMail } from "@/lib/mail/transport";
import { sessionStartedAt } from "@/lib/session";
import { isolate } from "@/lib/text/isolate";

/**
 * Actions de `/admin/comptes/[id]` (spec 2026-12-04 § 4.2 et § 4.3). Une action serveur s'appelle directement,
 * avec n'importe quels arguments : chacune revérifie le droit, la connexion récente et ses entrées.
 */
export interface AdminFormState {
  /** Messages déjà traduits. */
  error: string | null;
  done: string | null;
  /** Connexion de plus d'une heure : rien n'a été écrit, l'écran propose « Me reconnecter ». */
  reauth: boolean;
  /** Numéro de l'essai (focus, annonce). */
  attempt: number;
}

/** Le droit, la cible, puis l'âge de la session, avant de lire le formulaire. */
async function openAccount(userId: string, previous: AdminFormState) {
  const admin = await requireAdmin(`/admin/comptes/${userId}`);
  const target = typeof userId === "string" ? await getAdminUser(db, userId) : null;
  if (!target) notFound();
  const actor: Actor = { via: "dashboard", actorId: admin.id };
  const state: AdminFormState = {
    error: null,
    done: null,
    reauth: !isRecentSignIn(await sessionStartedAt()),
    attempt: (Number(previous?.attempt) || 0) + 1,
  };
  return { actor, target, state };
}

async function refused(
  state: AdminFormState,
  error: AccountError | "alreadySuspended" | "notSuspended" | "reasonRequired" | "reasonTooLong" | "emailMismatch",
): Promise<AdminFormState> {
  // Compte supprimé entre la lecture et l'écriture.
  if (error === "notFound") notFound();
  const t = await getTranslations("admin.errors");
  return { ...state, error: t(error, { max: String(REASON_MAX) }) };
}

/** Motif envoyé au membre : obligatoire, nettoyé comme une note de modération. */
function readReason(formData: FormData) {
  const raw = formData.get("reason");
  const reason = typeof raw === "string" ? normalizeMultiline(raw).trim() : "";
  if (!reason) return { ok: false as const, error: "reasonRequired" as const };
  if (reason.length > REASON_MAX) return { ok: false as const, error: "reasonTooLong" as const };
  return { ok: true as const, reason };
}

/** Un e-mail qui ne part pas n'annule pas l'action (spec § 4.2) : faux, et l'écran le dit. */
async function notify(user: SanctionedUser, notice: ModerationNotice): Promise<boolean> {
  try {
    await sendMail({ to: user.email, ...moderationEmail(notice, user.locale) });
    return true;
  } catch {
    console.error(JSON.stringify({ event: "admin_mail_failed", userId: user.id }));
    return false;
  }
}

async function sanctioned(state: AdminFormState, done: "suspended" | "lifted", mailed: boolean): Promise<AdminFormState> {
  revalidatePath("/", "layout");
  const t = await getTranslations("admin.done");
  return { ...state, done: mailed ? t(done) : `${t(done)} ${t("mailFailed")}` };
}

const clubNames = async (clubs: ClubRef[]) =>
  new Intl.ListFormat(await getLocale(), { type: "conjunction" }).format(clubs.map((club) => isolate(club.name)));

/** Cases « moderator » et « animator » : cochées, le rôle est donné ; sinon, retiré. */
export async function setRolesAction(userId: string, previous: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const { actor, target, state } = await openAccount(userId, previous);
  if (state.reauth) return state;
  const result = await changeRoles(db, actor, target.id, {
    globalRole: formData.has("moderator") ? "moderator" : "member",
    isAnimator: formData.has("animator"),
  });
  if (!result.ok) return refused(state, result.error);
  revalidatePath("/", "layout");

  const t = await getTranslations("admin.done");
  const done = [t("rolesSaved")];
  if (result.before.isAnimator && !result.after.isAnimator && target.clubs.length > 1) {
    done.push(t("animatorClubs", { count: String(target.clubs.length), clubs: await clubNames(target.clubs) }));
  }
  return { ...state, done: done.join(" ") };
}

export async function suspendAction(userId: string, previous: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const { actor, target, state } = await openAccount(userId, previous);
  if (state.reauth) return state;
  const input = readReason(formData);
  if (!input.ok) return refused(state, input.error);
  const result = await suspendAccount(db, actor, target.id, input.reason);
  if (!result.ok) return refused(state, result.error);
  return sanctioned(state, "suspended", await notify(result.user, { kind: "suspended", reason: input.reason }));
}

// `useActionState` passe aussi le formulaire, sans champ à lire ici.
export async function liftAction(userId: string, previous: AdminFormState, formData: FormData): Promise<AdminFormState> {
  void formData;
  const { actor, target, state } = await openAccount(userId, previous);
  if (state.reauth) return state;
  const result = await liftAccount(db, actor, target.id);
  if (!result.ok) return refused(state, result.error);
  return sanctioned(state, "lifted", await notify(result.user, { kind: "lifted" }));
}

/** Fermer (supprimer) le compte : le motif, et son adresse retapée. Réussie, elle revient à la liste. */
export async function closeAction(userId: string, previous: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const { actor, target, state } = await openAccount(userId, previous);
  if (state.reauth) return state;
  const input = readReason(formData);
  if (!input.ok) return refused(state, input.error);
  const typed = formData.get("email");
  if (typeof typed !== "string" || typed.trim().toLowerCase() !== target.email.toLowerCase()) {
    return refused(state, "emailMismatch");
  }
  const result = await closeAccount(db, actor, target.id, input.reason);
  if (!result.ok) {
    if (result.error !== "lastAnimator") return refused(state, result.error);
    const t = await getTranslations("admin.errors");
    return { ...state, error: t("lastAnimator", { clubs: await clubNames(result.clubs) }) };
  }
  const mailed = await notify(result.user, { kind: "closed", reason: input.reason });
  revalidatePath("/", "layout");
  redirect(`/admin/comptes?statut=${mailed ? "closed" : "closedNoMail"}`, RedirectType.replace);
}

/** « Me reconnecter » (spec § 4.3) : déconnexion, puis connexion avec retour à la page. */
export async function reconnectAction(retour: string): Promise<void> {
  await requireAdmin(retour);
  await getAuth().api.signOut({ headers: await headers() });
  revalidatePath("/", "layout");
  redirect(signInHref(retour));
}
