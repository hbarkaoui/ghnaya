import { createTranslator } from "next-intl";
import ar from "../../../messages/ar.json";
import fr from "../../../messages/fr.json";

const MESSAGES = { fr, ar } as const;

const escapeHtml = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/**
 * E-mail du lien magique, dans la langue de l'interface au moment de la demande. Toujours aux couleurs de
 * Coucher de soleil (spec § 4.3), en clair : texte #17151C, bouton corail #C93F22 avec texte blanc (5,0:1),
 * mention secondaire #5A5662 (sur blanc, 7,1:1).
 */
export function magicLinkEmail({ url, locale }: { url: string; locale: "fr" | "ar" }) {
  const t = createTranslator({ locale, messages: MESSAGES[locale], namespace: "mail.magicLink" });
  const dir = locale === "ar" ? "rtl" : "ltr";
  const href = escapeHtml(url);

  const text = [t("greeting"), "", t("body"), "", url, "", t("ignore")].join("\n");
  const html = `<!doctype html>
<html lang="${locale}" dir="${dir}">
<body style="font-family: system-ui, sans-serif; line-height: 1.5; color: #17151C;">
  <p>${escapeHtml(t("greeting"))}</p>
  <p>${escapeHtml(t("body"))}</p>
  <p><a href="${href}" style="display: inline-block; padding: 12px 20px; border-radius: 8px; background: #C93F22; color: #FFFFFF; text-decoration: none;">${escapeHtml(t("button"))}</a></p>
  <p>${escapeHtml(t("fallback"))}<br><span dir="ltr" style="word-break: break-all;">${href}</span></p>
  <p style="color: #5A5662;">${escapeHtml(t("ignore"))}</p>
</body>
</html>`;
  return { subject: t("subject"), text, html };
}
