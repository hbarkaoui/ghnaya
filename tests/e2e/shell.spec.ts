// Coque et session : changement de session dans un autre onglet, fermeture du lecteur, en-tête de page.
import { expect, test, type Page } from "@playwright/test";
import { expectMemberShell, expectVisitorShell } from "./support/shell";
import { signIn } from "./support/signIn";

/** Adresse d'une chanson du catalogue fictif. */
async function songPath(page: Page): Promise<string> {
  await page.goto("/recherche?q=habaytak");
  return (await page.locator('main a[href^="/chanson/"]').first().getAttribute("href"))!;
}

/** Chemins demandés au serveur par le routeur (navigations et rafraîchissements, sans les préchargements). */
function routerRequests(page: Page): string[] {
  const paths: string[] = [];
  page.on("request", (request) => {
    const headers = request.headers();
    if (headers.rsc && !headers["next-router-prefetch"] && !headers["next-router-segment-prefetch"]) {
      paths.push(new URL(request.url()).pathname);
    }
  });
  return paths;
}

test("connexion dans un autre onglet : la navigation suivante montre la barre d'onglets, sans boucle", async ({ page, context }) => {
  await page.goto("/");
  await expectVisitorShell(page);
  await signIn(await context.newPage(), "autre-onglet@example.com", "/");

  await page.bringToFront();
  const requests = routerRequests(page);
  await page.getByRole("banner").getByRole("link", { name: "Chercher" }).click();
  await page.waitForURL("**/recherche");
  await expectMemberShell(page);
  await page.waitForTimeout(1500);
  expect(requests.length, requests.join(" ")).toBeLessThanOrEqual(3);
});

test("déconnexion dans un autre onglet : le retour à l'accueil retire la barre d'onglets, sans boucle", async ({ page, context }) => {
  await signIn(page, "autre-onglet@example.com", "/moi");
  await expectMemberShell(page);
  await context.clearCookies();

  const requests = routerRequests(page);
  await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Accueil" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { level: 1, name: "Les paroles pour chanter ensemble" })).toBeVisible();
  await expectVisitorShell(page);
  await page.waitForTimeout(1500);
  expect(requests.length, requests.join(" ")).toBeLessThanOrEqual(3);
});

test("session inchangée : ni la connexion ni le lecteur ne se rafraîchissent", async ({ page }) => {
  const song = await songPath(page);
  const requests = routerRequests(page);
  await page.goto("/connexion");
  await signIn(page, "lecteur-calme@example.com", `${song}/lecture`);
  await page.waitForTimeout(1500);
  expect(requests.filter((path) => path === "/connexion" || path.endsWith("/lecture"))).toEqual([]);
});

test("après une connexion, fermer le plein écran mène à la chanson", async ({ page }) => {
  const song = await songPath(page);
  await signIn(page, "fermer-entree@example.com", `${song}/lecture`);
  await page.getByRole("button", { name: "Fermer le lecteur" }).click();
  await page.waitForURL((url) => url.pathname === song);
  await expect(page.getByTestId("lyrics")).toBeVisible();

  // Rouvert depuis la chanson : la fermeture revient en arrière, sans empiler l'historique.
  await page.getByRole("link", { name: "Plein écran" }).click();
  await page.waitForURL("**/lecture");
  const length = await page.evaluate(() => history.length);
  await page.getByRole("button", { name: "Fermer le lecteur" }).click();
  await page.waitForURL((url) => url.pathname === song);
  expect(await page.evaluate(() => history.length)).toBe(length);
});

test("une playlist lue depuis l'accueil y revient, même rechargée ; ouverte par un lien direct, elle mène à la playlist", async ({ page }) => {
  await signIn(page, "amira@example.com", "/");
  const sing = page.getByRole("main").getByRole("link", { name: "Plein écran" }).first();
  const close = page.getByRole("button", { name: "Fermer le lecteur" });
  for (const reload of [false, true]) {
    await sing.click();
    await page.waitForURL("**/lecture/**");
    if (reload) await page.reload();
    await close.click();
    await page.waitForURL((url) => url.pathname === "/");
  }

  // Lien direct : changer de chanson remplace l'adresse, ce n'est pas une page de l'app visitée avant.
  const href = (await sing.getAttribute("href"))!;
  await page.goto(href);
  await page.getByRole("button", { name: "Chanson suivante" }).click();
  await page.waitForURL("**/2");
  await close.click();
  await page.waitForURL((url) => url.pathname === `/playlists/${href.split("/")[2]}`);
});

test("« Plein écran » se précharge pour un membre, jamais pour un visiteur", async ({ page }) => {
  const song = await songPath(page);
  const prefetched: string[] = [];
  page.on("request", (request) => {
    if (request.headers().rsc && request.url().includes("lecture")) prefetched.push(request.url());
  });
  await page.goto(song);
  await page.waitForTimeout(1500);
  expect(prefetched).toEqual([]);

  await signIn(page, "precharge@example.com", song);
  await expect.poll(() => prefetched.length).toBeGreaterThan(0);
});

test("un seul en-tête de bannière pour un visiteur sur une page de second niveau", async ({ page }) => {
  await page.goto(await songPath(page));
  await expect(page.getByRole("banner")).toHaveCount(1);
});
