import { describe, expect, it } from "vitest";
import { moderationEmail } from "@/lib/mail/moderationEmail";
import { SUPPORT_EMAIL } from "@/lib/support";

describe("moderationEmail", () => {
  it("donne le motif et le moyen de contester une suspension", () => {
    const mail = moderationEmail({ kind: "suspended", reason: "Spam <répété>." }, "fr");
    expect(mail.subject).toBe("Votre compte Ghnaya est suspendu");
    expect(mail.text).toContain("Motif : Spam <répété>.");
    expect(mail.text).toContain(SUPPORT_EMAIL);
    expect(mail.html).toContain("Spam &lt;répété&gt;.");
    expect(mail.html).toContain(`<span dir="ltr">${SUPPORT_EMAIL}</span>`);
  });

  it("nomme la chanson retirée, en arabe de droite à gauche", () => {
    const mail = moderationEmail({ kind: "songRemoved", reason: "حقوق المؤلّف.", title: "لاموني" }, "ar");
    expect(mail.html).toContain('dir="rtl"');
    expect(mail.text).toContain("لاموني");
    expect(mail.text).toContain("حقوق المؤلّف.");
  });

  it("une levée de suspension n'a ni motif ni recours", () => {
    const mail = moderationEmail({ kind: "lifted" }, "fr");
    expect(mail.text).not.toContain("Motif");
    expect(mail.text).not.toContain(SUPPORT_EMAIL);
  });
});
