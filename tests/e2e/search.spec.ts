// Plan 1, tâche 14 (adaptée à l'interface construite) : parcours sur un écran de téléphone (Pixel 7),
// contre la base de test remplie avec le catalogue fictif.
import { expect, test } from "@playwright/test";
import { signIn } from "./support/signIn";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

test("chercher en arabizi depuis l'accueil, ouvrir la chanson, puis l'artiste", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Chercher une chanson" }).click();
  await expect(page).toHaveURL(/\/recherche$/);
  await page.getByRole("searchbox").fill("sidi mansur");
  await page.getByRole("searchbox").press("Enter");
  await expect(page).toHaveURL(/\/recherche\?q=sidi\+mansur/);

  // La chanson vient de la base : son adresse porte un UUID, pas l'identifiant fictif.
  // Le nom du lien de la chanson commence par le titre ; « Ajouter « Sidi Mansour » à une playlist » est un autre lien.
  await page.getByRole("link", { name: /^سيدي منصور Sidi Mansour/ }).click();
  await expect(page).toHaveURL(new RegExp(`/chanson/${UUID}$`));
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toContainText("سيدي منصور");
  await expect(title).toContainText("Sidi Mansour");
  const lyrics = page.getByTestId("lyrics");
  await expect(lyrics).toHaveAttribute("dir", "rtl");
  await expect(lyrics).toContainText("خلّي الغناية تكمّل");

  await page.getByRole("link", { name: "Saber Rebai" }).click();
  await expect(page).toHaveURL(new RegExp(`/artiste/${UUID}$`));
  await expect(page.getByRole("heading", { level: 1 })).toContainText("صابر الرباعي");
  await expect(page.getByRole("link", { name: "على نار", exact: true })).toBeVisible();
});

test("les résultats arrivent pendant la frappe, sans valider", async ({ page }) => {
  await page.goto("/recherche");
  await page.getByRole("searchbox").pressSequentially("habay", { delay: 50 });
  await expect(page).toHaveURL(/\?q=habay/);
  await expect(page.getByRole("link", { name: /Habaytak/ }).first()).toBeVisible();
});

test("cliquer sur un exemple remplit le champ", async ({ page }) => {
  await page.goto("/recherche");
  await page.getByRole("link", { name: "3la nar" }).first().click();
  await expect(page).toHaveURL(/\?q=3la\+nar/);
  await expect(page.getByRole("searchbox")).toHaveValue("3la nar");
});

test("une recherche validée apparaît dans les récentes", async ({ page }) => {
  await page.goto("/recherche");
  await page.getByRole("searchbox").fill("3la nar");
  await page.getByRole("searchbox").press("Enter");
  await page.goto("/recherche");
  await expect(page.getByRole("list", { name: "Récentes" }).getByRole("link", { name: "3la nar" })).toBeVisible();
});

test("chercher un passage des paroles affiche l'extrait, passage surligné", async ({ page }) => {
  await page.goto("/recherche?q=" + encodeURIComponent("يستجيب القدر"));
  await expect(page.getByText("Dans les paroles :")).toBeAttached();
  await expect(page.locator("mark", { hasText: "يستجيب القدر" })).toBeVisible();
});

test("une requête trop courte est expliquée", async ({ page }) => {
  await page.goto("/recherche?q=a");
  await expect(page.getByText("Tapez au moins 2 lettres pour lancer la recherche.")).toBeVisible();
});

test("basculer en arabe met l'interface de droite à gauche", async ({ page }) => {
  await signIn(page, "langue@example.com", "/moi");
  await page.getByRole("button", { name: "العربية" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  // Les libellés de la page passent en arabe (me.rights), pas seulement le sens d'écriture.
  await expect(page.getByRole("link", { name: "حقوق المؤلّف وسحب المحتوى" })).toBeVisible();
  await page.getByRole("button", { name: "Français" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("une chanson inconnue renvoie 404 avec un message clair", async ({ page }) => {
  const res = await page.goto("/chanson/6f1c2a7e-8a7b-4c1d-9e2f-0a1b2c3d4e5f");
  expect(res?.status()).toBe(404);
  await expect(page.getByText("introuvable ou a été retirée")).toBeVisible();
});

test("seule la recherche de l'accueil ouvre le clavier : ni la loupe ni l'onglet Chercher, ni le retour d'une chanson", async ({ page }) => {
  // Un champ de saisie focalisé, visible ou non, c'est un clavier ouvert sur un téléphone.
  const focusedInputs = () => page.evaluate(() => (document.activeElement?.tagName === "INPUT" ? 1 : 0));
  const magnifier = page.getByRole("banner").getByRole("link", { name: "Chercher" });

  await page.goto("/");
  await page.getByRole("link", { name: "Chercher une chanson" }).click();
  await expect(page.getByRole("searchbox")).toBeFocused();

  await page.getByRole("searchbox").blur();
  await magnifier.click();
  expect(await focusedInputs()).toBe(0);

  await page.goto("/a-propos/droits");
  await magnifier.click();
  await expect(page.getByRole("searchbox")).toBeVisible();
  expect(await focusedInputs()).toBe(0);

  await page.goto("/recherche?q=habaytak");
  await page.getByRole("link", { name: /^حبيتك بالصيف/ }).first().click();
  await expect(page).toHaveURL(/\/chanson\//);
  await page.getByRole("link", { name: "Retour" }).click();
  await expect(page).toHaveURL(/\?q=habaytak/);
  await expect(page.getByRole("searchbox")).toBeVisible();
  expect(await focusedInputs()).toBe(0);

  // L'onglet « Chercher » d'un membre, depuis une autre page, n'ouvre pas le clavier non plus.
  await signIn(page, "clavier@example.com", "/moi");
  await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Chercher" }).click();
  await expect(page.getByRole("searchbox")).toBeVisible();
  expect(await focusedInputs()).toBe(0);
});

test("le filtre « Artiste » liste des artistes, qui mènent à leur page", async ({ page }) => {
  await page.goto("/recherche?q=saber+rebai");
  await page.getByRole("navigation", { name: "Chercher dans" }).getByRole("link", { name: "Artiste" }).click();
  await page.waitForURL(/champ=artiste/);
  await page.getByRole("main").getByRole("link", { name: /Saber Rebai/ }).click();
  await page.waitForURL("**/artiste/**");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Saber Rebai");
});
