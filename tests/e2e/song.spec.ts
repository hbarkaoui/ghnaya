import { expect, test } from "@playwright/test";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("la page chanson montre Plein écran, copie le lien, et la barre compacte apparaît au défilement", async ({ page }) => {
  // Fenêtre basse : même une chanson courte fait sortir la rangée d'actions de l'écran en défilant.
  await page.setViewportSize({ width: 412, height: 400 });
  await page.goto("/recherche?q=habaytak");
  // Le lien de la chanson (son nom commence par les titres ; « Ajouter « … » à une playlist » est un autre lien).
  await page.getByRole("link", { name: /^حبيتك بالصيف/ }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Habaytak Bel Saif");

  // En haut de page, la barre compacte est masquée (aria-hidden) : un seul « Plein écran » est exposé.
  const sing = page.getByRole("link", { name: "Plein écran" });
  await expect(sing).toHaveCount(1);
  await expect(sing).toBeVisible();

  // Sans partage natif (ordinateur), le lien est copié et un toast le dit.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
  });
  await page.getByRole("button", { name: "Partager" }).click();
  await expect(page.getByText("Lien copié.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());

  // La rangée d'actions sort de l'écran : la barre compacte devient exposée, avec son « Plein écran » visible.
  const content = page.locator("#contenu");
  await content.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(sing).toHaveCount(2);
  await expect(sing.first()).not.toBeInViewport();
  await expect(sing.last()).toBeInViewport();
  await expect(sing.last()).toBeVisible();
});

test("seul le contenu défile, et le retour retrouve sa position", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 400 });
  await page.goto("/recherche?q=habaytak");
  await page.getByRole("link", { name: /^حبيتك بالصيف/ }).first().click();
  await expect(page).toHaveURL(/\/chanson\//);
  const content = page.locator("#contenu");
  // L'événement `scroll`, qui note la position, part à l'image suivante : on l'attend avant de quitter la page.
  await content.evaluate(
    (el) =>
      new Promise<void>((resolve) => {
        el.addEventListener("scroll", () => resolve(), { once: true });
        el.scrollTo(0, 120);
      }),
  );
  await expect.poll(() => content.evaluate((el) => el.scrollTop)).toBe(120);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  // Pas de clic ordinaire : Playwright ferait défiler jusqu'au lien, et la position mémorisée ne serait plus 120.
  await page.getByRole("link", { name: "Signaler" }).dispatchEvent("click");
  await expect(page).toHaveURL(/\/signaler\//);
  await page.goBack();
  await expect(page).toHaveURL(/\/chanson\//);
  await expect.poll(() => content.evaluate((el) => el.scrollTop)).toBe(120);
});
