// Sanctions des conditions d'utilisation : suspendre, rétablir ou fermer un compte, avec un motif envoyé au membre.
import "dotenv/config";
import { parseSanctionArgs } from "@/lib/account/sanctions";
import { closeAccount, liftAccount, suspendAccount, userIdByEmail } from "@/lib/admin/accounts";
import type { Actor } from "@/lib/admin/events";
import { db, pool } from "@/lib/db/client";
import { moderationEmail } from "@/lib/mail/moderationEmail";
import { mailTransport, sendMail } from "@/lib/mail/transport";

async function main(): Promise<void> {
  const args = parseSanctionArgs(process.argv.slice(2));
  if (!args.ok) throw new Error(args.error);
  const missing = new Error(`Aucun compte pour ${args.email}.`);
  const userId = await userIdByEmail(db, args.email);
  if (!userId) throw missing;
  const cli: Actor = { via: "cli" };
  // Sans SMTP, l'e-mail est seulement écrit dans `.outbox/` : le membre ne reçoit pas le motif.
  const mailed = mailTransport() === "smtp" ? "e-mail envoyé" : "e-mail écrit dans .outbox/, NON envoyé (SMTP absent)";

  if (args.action === "suspend") {
    const done = await suspendAccount(db, cli, userId, args.reason);
    if (!done.ok) throw missing;
    const { user } = done;
    await sendMail({ to: user.email, ...moderationEmail({ kind: "suspended", reason: args.reason }, user.locale) });
    console.log(`${user.email} : compte suspendu, sessions fermées, ${mailed}.`);
  } else if (args.action === "lift") {
    const done = await liftAccount(db, cli, userId);
    if (!done.ok) throw missing;
    const { user } = done;
    await sendMail({ to: user.email, ...moderationEmail({ kind: "lifted" }, user.locale) });
    console.log(`${user.email} : suspension levée, ${mailed}.`);
  } else {
    const done = await closeAccount(db, cli, userId, args.reason);
    if (!done.ok) {
      if (done.error !== "lastAnimator") throw missing;
      const clubs = done.clubs.map((c) => c.name).join(", ");
      throw new Error(`${args.email} est le seul animateur de : ${clubs}. Nommez un autre animateur d'abord.`);
    }
    const { user } = done;
    await sendMail({ to: user.email, ...moderationEmail({ kind: "closed", reason: args.reason }, user.locale) });
    console.log(`${user.email} : compte fermé, ${mailed}.`);
  }
}

main()
  .catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
