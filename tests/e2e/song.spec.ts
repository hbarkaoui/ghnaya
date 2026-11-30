import { expect, test } from "@playwright/test";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("la page chanson montre Chanter, copie le lien, et la barre compacte apparaît au défilement", async ({ page }) => {
  // Fenêtre basse : même une chanson courte fait sortir la rangée d'actions de l'écran en défilant.
  await page.setViewportSize({ width: 412, height: 400 });
  await page.goto("/recherche?q=habaytak");
  // Le lien de la chanson (son nom commence par les titres ; « Ajouter « … » à une playlist » est un autre lien).
  await page.getByRole("link", { name: /^حبيتك بالصيف/ }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Habaytak Bel Saif");

  // En haut de page, la barre compacte est masquée (aria-hidden) : un seul « Chanter » est exposé.
  const sing = page.getByRole("link", { name: "Chanter" });
  await expect(sing).toHaveCount(1);
  await expect(sing).toBeVisible();

  // Sans partage natif (ordinateur), le lien est copié et un toast le dit.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
  });
  await page.getByRole("button", { name: "Partager" }).click();
  await expect(page.getByText("Lien copié.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());

  // La rangée d'actions sort de l'écran : la barre compacte devient exposée, avec son « Chanter » visible.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(sing).toHaveCount(2);
  await expect(sing.first()).not.toBeInViewport();
  await expect(sing.last()).toBeInViewport();
  await expect(sing.last()).toBeVisible();
});
