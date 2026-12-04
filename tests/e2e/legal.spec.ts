// Plan 5, tâche 8 : pages juridiques publiques, demandées par Google pour publier la connexion Google.
import { expect, test } from "@playwright/test";
import { signIn } from "./support/signIn";

// Les deux pages sont définitives depuis le 29/11/2026 : plus de point « À valider », plus de mention
// « provisoire ». Un nouveau point ouvert (`ToValidate`) doit aussi rendre la page provisoire.
const PAGES = [
  { path: "/a-propos/confidentialite", title: "Politique de confidentialité", date: "4 décembre 2026" },
  { path: "/a-propos/conditions", title: "Conditions d'utilisation", date: "29 novembre 2026" },
];

for (const { path, title, date } of PAGES) {
  test(`${path} s'ouvre sans compte, avec son titre, en version définitive`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(new RegExp(title));
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.locator("[data-a-valider]")).toHaveCount(0);
    await expect(page.getByText(/Version provisoire/)).toHaveCount(0);
    await expect(page.getByText(`Version du ${date}.`)).toBeVisible();
  });
}

test("Moi mène aux deux pages", async ({ page }) => {
  await signIn(page, "legal@example.com", "/moi");
  await page.getByRole("link", { name: "Politique de confidentialité" }).click();
  await expect(page).toHaveURL(/\/a-propos\/confidentialite$/);
  await page.goto("/moi");
  await page.getByRole("link", { name: "Conditions d'utilisation" }).click();
  await expect(page).toHaveURL(/\/a-propos\/conditions$/);
});

test("la connexion annonce l'acceptation des conditions, avec les deux liens", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByRole("link", { name: "conditions d'utilisation" }).click();
  await expect(page).toHaveURL(/\/a-propos\/conditions$/);
  await page.goto("/connexion");
  await page.getByRole("link", { name: "politique de confidentialité" }).click();
  await expect(page).toHaveURL(/\/a-propos\/confidentialite$/);
});

const PAGES_AR = [
  { path: "/a-propos/confidentialite", title: "سياسة الخصوصية" },
  { path: "/a-propos/conditions", title: "شروط الاستخدام" },
];

for (const { path, title } of PAGES_AR) {
  test(`${path} s'affiche en arabe, de droite à gauche`, async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "locale", value: "ar", url: baseURL! }]);
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page).toHaveTitle(new RegExp(title));
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    // L'adresse de contact garde son ordre de gauche à droite dans la phrase arabe.
    await expect(page.getByRole("link", { name: "ghnaya-support@googlegroups.com" }).first()).toHaveAttribute("dir", "ltr");
    await expect(page.getByText(/نسخة مؤقّتة/)).toHaveCount(0);
  });
}
