import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support/signIn";

const GOOGLE = /^https:\/\/([a-z-]+\.)*(youtube|youtube-nocookie|google|googleapis)\.com\//;

async function openSong(page: Page, query: string, name: RegExp) {
  await page.goto(`/recherche?q=${encodeURIComponent(query)}`);
  await page.getByRole("link", { name }).first().click();
  await expect(page.getByTestId("lyrics")).toBeVisible();
}

/** Rien ne sort vers Google : les requêtes sont notées et remplacées. */
async function interceptGoogle(page: Page): Promise<string[]> {
  const seen: string[] = [];
  await page.route(GOOGLE, (route) => {
    seen.push(route.request().url());
    return route.fulfill({ contentType: "text/html", body: "<p>video</p>" });
  });
  return seen;
}

test("un membre voit la vidéo après son accord, sans requête vers Google avant", async ({ page }) => {
  const google = await interceptGoogle(page);
  await signIn(page, "leila@example.com", "/");
  await openSong(page, "Ana Wel 3azab", /Ana Wel 3azab/);

  // Avec une vidéo possible, pas de lien de secours.
  const music = page.getByRole("link", { name: "Ouvrir dans YouTube Music" });
  await expect(page.getByRole("button", { name: "Écouter", exact: true })).toBeVisible();
  await expect(music).toHaveCount(0);
  await page.getByRole("button", { name: "Écouter", exact: true }).click();
  const accept = page.getByRole("button", { name: "Afficher la vidéo" });
  // Refuser l'accord ne prive pas d'écouter.
  await expect(music).toBeVisible();
  await expect(accept).toBeVisible();
  expect(google).toEqual([]);

  await accept.click();
  const frame = page.locator('iframe[title^="Vidéo YouTube"]');
  await expect(frame).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/fakeVideo01?enablejsapi=1");
  expect((await frame.boundingBox())!.height).toBeGreaterThanOrEqual(200);

  // Vidéo gardée en base : un visiteur la voit, et l'accord reste dans ce navigateur.
  await page.context().clearCookies();
  await page.reload();
  await page.getByRole("button", { name: "Écouter", exact: true }).click();
  await expect(frame).toBeVisible();

  await page.getByRole("button", { name: "Retirer mon accord" }).click();
  await expect(frame).toHaveCount(0);
  await page.getByRole("button", { name: "Écouter", exact: true }).click();
  await expect(accept).toBeVisible();
});

test("un visiteur n'a que le lien pour une chanson jamais cherchée", async ({ page }) => {
  const google = await interceptGoogle(page);
  await openSong(page, "انت عمري", /انت عمري/);
  await expect(page.getByRole("link", { name: "Ouvrir dans YouTube Music" })).toHaveAttribute(
    "href",
    /^https:\/\/music\.youtube\.com\/search\?q=/,
  );
  await expect(page.getByRole("button", { name: "Écouter", exact: true })).toHaveCount(0);
  expect(google).toEqual([]);
});
