import { createTranslator } from "next-intl";
import ar from "../../../messages/ar.json";
import fr from "../../../messages/fr.json";
import { SUPPORT_EMAIL } from "@/lib/support";

const MESSAGES = { fr, ar } as const;

const escapeHtml = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export type ModerationNotice =
  | { kind: "suspended"; reason: string }
  | { kind: "lifted" }
  | { kind: "closed"; reason: string }
  | { kind: "songRemoved"; reason: string; title: string };

/**
 * Décisions de modération annoncées à la personne concernée, avec leur motif et le moyen de les contester
 * (conditions d'utilisation, « Signalements, retraits et recours » ; règlement sur les services numériques,
 * art. 17). Dans la langue du compte.
 */
export function moderationEmail(notice: ModerationNotice, locale: "fr" | "ar") {
  const t = createTranslator({ locale, messages: MESSAGES[locale], namespace: "mail.moderation" });
  const dir = locale === "ar" ? "rtl" : "ltr";
  const body = notice.kind === "songRemoved" ? t("songRemoved.body", { title: notice.title }) : t(`${notice.kind}.body`);
  const reason = "reason" in notice ? notice.reason : null;
  const contest = reason === null ? null : t("contest", { email: SUPPORT_EMAIL });

  const text = [
    t("greeting"),
    "",
    body,
    ...(reason === null ? [] : ["", `${t("reasonLabel")} ${reason}`, "", contest]),
  ].join("\n");
  const html = `<!doctype html>
<html lang="${locale}" dir="${dir}">
<body style="font-family: system-ui, sans-serif; line-height: 1.5; color: #1b1f3a;">
  <p>${escapeHtml(t("greeting"))}</p>
  <p>${escapeHtml(body)}</p>${
    reason === null
      ? ""
      : `
  <p><strong>${escapeHtml(t("reasonLabel"))}</strong> ${escapeHtml(reason)}</p>
  <p>${escapeHtml(contest!).replace(SUPPORT_EMAIL, `<span dir="ltr">${SUPPORT_EMAIL}</span>`)}</p>`
  }
</body>
</html>`;
  return { subject: t(`${notice.kind}.subject`), text, html };
}
