import { expect, test } from "@playwright/test";
import { signIn } from "./support/signIn";

test("« Retour » revient à la page précédente, y compris autour de l'édition d'une playlist", async ({ page }) => {
  // Mohamed anime Malouf Sfax ; peu de parcours ouvrent son compte (5 liens par adresse et par quart d'heure).
  await signIn(page, "mohamed@example.com", "/clubs/malouf-sfax");
  const main = page.getByRole("main");
  const back = page.getByRole("link", { name: "Retour" });
  const title = page.getByRole("heading", { level: 1, name: "Répétition malouf" });

  await main.getByRole("link", { name: /Répétition malouf/ }).first().click();
  await expect(title).toBeVisible();
  const playlist = new URL(page.url()).pathname;

  await page.getByRole("link", { name: "Modifier" }).click();
  await page.waitForURL("**?edition=1");
  await back.click();
  await page.waitForURL((url) => url.pathname === playlist && url.search === "");

  await main.getByRole("listitem").first().getByRole("link").click();
  await page.waitForURL("**/chanson/**");
  await back.click();
  await page.waitForURL((url) => url.pathname === playlist);

  await back.click();
  await page.waitForURL((url) => url.pathname === "/clubs/malouf-sfax");
});

test("une chanson ouverte par un lien direct ramène à la recherche, pas hors de l'app", async ({ page }) => {
  await page.goto("/recherche?q=habaytak");
  const href = await page.getByRole("link", { name: /^حبيتك بالصيف/ }).first().getAttribute("href");
  await page.goto("about:blank");
  await page.goto(href!);
  await page.getByRole("link", { name: "Retour" }).click();
  await page.waitForURL((url) => url.pathname === "/recherche");
});
