// Sanctions des conditions d'utilisation : suspendre, rétablir ou fermer un compte, avec un motif envoyé au membre.
import "dotenv/config";
import { closeUser, liftSuspension, parseSanctionArgs, suspendUser } from "@/lib/account/sanctions";
import { db, pool } from "@/lib/db/client";
import { moderationEmail } from "@/lib/mail/moderationEmail";
import { mailTransport, sendMail } from "@/lib/mail/transport";

async function main(): Promise<void> {
  const args = parseSanctionArgs(process.argv.slice(2));
  if (!args.ok) throw new Error(args.error);
  const missing = new Error(`Aucun compte pour ${args.email}.`);
  // Sans SMTP, l'e-mail est seulement écrit dans `.outbox/` : le membre ne reçoit pas le motif.
  const mailed = mailTransport() === "smtp" ? "e-mail envoyé" : "e-mail écrit dans .outbox/, NON envoyé (SMTP absent)";

  if (args.action === "suspend") {
    const user = await suspendUser(db, args.email, args.reason);
    if (!user) throw missing;
    await sendMail({ to: user.email, ...moderationEmail({ kind: "suspended", reason: args.reason }, user.locale) });
    console.log(`${user.email} : compte suspendu, sessions fermées, ${mailed}.`);
  } else if (args.action === "lift") {
    const user = await liftSuspension(db, args.email);
    if (!user) throw missing;
    await sendMail({ to: user.email, ...moderationEmail({ kind: "lifted" }, user.locale) });
    console.log(`${user.email} : suspension levée, ${mailed}.`);
  } else {
    const closed = await closeUser(db, args.email);
    if (!closed) throw missing;
    if (!closed.result.ok) {
      const clubs = closed.result.clubs.map((c) => c.name).join(", ");
      throw new Error(`${args.email} est le seul animateur de : ${clubs}. Nommez un autre animateur d'abord.`);
    }
    await sendMail({ to: closed.user.email, ...moderationEmail({ kind: "closed", reason: args.reason }, closed.user.locale) });
    console.log(`${closed.user.email} : compte fermé, ${mailed}.`);
  }
}

main()
  .catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
