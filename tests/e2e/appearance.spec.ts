import { expect, test } from "@playwright/test";
import { signIn } from "./support/signIn";

test("un visiteur choisit Sidi Bou Saïd en sombre, et le retrouve après rechargement", async ({ page }) => {
  await page.goto("/moi/apparence");
  await expect(page.locator("html")).toHaveAttribute("data-ambiance", "soleil");
  await page.getByRole("button", { name: /Sidi Bou Saïd/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-ambiance", "sidi_bou_said");
  await page.getByRole("button", { name: "Sombre" }).click();
  await expect(page.getByRole("button", { name: "Sombre" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  // Posés par le serveur : présents dès le HTML, sans attendre l'hydratation.
  await expect(page.locator("html")).toHaveAttribute("data-ambiance", "sidi_bou_said");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

// Adresse propre à ce test : la limite des liens magiques (5 par adresse et par 15 min) est presque atteinte par leila@example.com.
test("le choix d'un membre suit son compte sur un autre navigateur", async ({ page, browser }) => {
  await signIn(page, "apparence@example.com", "/moi/apparence");
  await page.getByRole("button", { name: /Sidi Bou Saïd/ }).click();
  await expect(page.getByRole("button", { name: /Sidi Bou Saïd/ })).toHaveAttribute("aria-pressed", "true");

  const other = await browser.newContext();
  const second = await other.newPage();
  await signIn(second, "apparence@example.com", "/");
  await expect(second.locator("html")).toHaveAttribute("data-ambiance", "sidi_bou_said");
  await other.close();
});

test("l'encart de découverte sur Moi ne s'affiche qu'une fois", async ({ page }) => {
  await signIn(page, "decouverte@example.com", "/moi");
  await expect(page.getByText("Nouvelle ambiance : Sidi Bou Saïd")).toBeVisible();
  await page.getByRole("button", { name: "Fermer" }).click();
  await expect(page.getByText("Nouvelle ambiance : Sidi Bou Saïd")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Nouvelle ambiance : Sidi Bou Saïd")).toHaveCount(0);
});
