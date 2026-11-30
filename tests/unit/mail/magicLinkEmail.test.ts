import { describe, expect, it } from "vitest";
import { magicLinkEmail } from "@/lib/mail/magicLinkEmail";

const url = "https://ghnaya.example/api/auth/magic-link/verify?token=abc&callbackURL=%2F";

describe("magicLinkEmail", () => {
  it("donne le lien en texte et en HTML, en français", () => {
    const mail = magicLinkEmail({ url, locale: "fr" });
    expect(mail.subject).toContain("Ghnaya");
    expect(mail.text).toContain(url);
    expect(mail.html).toContain('lang="fr"');
    expect(mail.html).toContain(url.replaceAll("&", "&amp;"));
  });

  it("écrit l'e-mail arabe de droite à gauche", () => {
    const mail = magicLinkEmail({ url, locale: "ar" });
    expect(mail.html).toContain('dir="rtl"');
    expect(mail.html).toContain('lang="ar"');
    expect(mail.text).toContain(url);
  });

  it("garde les couleurs de Coucher de soleil, quelle que soit l'ambiance choisie (spec § 4.3)", () => {
    const { html } = magicLinkEmail({ url, locale: "fr" });
    expect(html).toContain("color: #17151C"); // texte principal
    expect(html).toContain("background: #C93F22; color: #FFFFFF"); // bouton : blanc sur corail, 5,0:1
    expect(html).not.toMatch(/#1b1f3a|#5b5f7a/i); // plus rien de l'ancienne palette indigo
  });

  it("échappe le HTML de l'adresse", () => {
    const mail = magicLinkEmail({ url: 'https://x/"><script>', locale: "fr" });
    expect(mail.html).not.toContain("<script>");
  });
});
