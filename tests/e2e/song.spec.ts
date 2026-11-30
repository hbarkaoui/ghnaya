import { expect, test } from "@playwright/test";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("la page chanson montre Chanter, garde l'action en défilant, et copie le lien", async ({ page }) => {
  await page.goto("/recherche?q=sidi+mansur");
  await page.getByRole("link", { name: /^سيدي منصور Sidi Mansour/ }).click();
  await expect(page.getByRole("link", { name: "Chanter" })).toBeVisible();

  // Sans partage natif (ordinateur), le lien est copié et un toast le dit.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
  });
  await page.getByRole("button", { name: "Partager" }).click();
  await expect(page.getByText("Lien copié.")).toBeVisible();

  // En défilant, « Chanter » reste à portée : la rangée d'actions, ou la barre compacte quand elle sort de l'écran
  // (cette chanson est courte, la page peut ne pas défiler assez pour la faire apparaître).
  await page.mouse.wheel(0, 2000);
  await expect(page.getByRole("link", { name: "Chanter" }).last()).toBeInViewport();
});
