// Dashboard d'administration, lot 2 (spec 2026-12-04 § 5) : une chanson de bout en bout sur PC (ajout, modification,
// retrait, rétablissement, actions en lot, journal), puis la liste et la fiche en arabe sur un téléphone.
import { execSync } from "node:child_process";
import { devices, expect, test, type Page } from "@playwright/test";
import { Client } from "pg";
import { signIn } from "./support/signIn";

test.use({ ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } });

const DATABASE_URL = process.env.DATABASE_URL_TEST ?? "postgres://ghanni:ghanni@localhost:5433/ghanni_test";
const EMAIL = "paroles-e2e@example.com";

async function query(text: string, values: unknown[]) {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(text, values)).rows;
  } finally {
    await client.end();
  }
}

/** La zone qui défile (main) ne déborde pas en largeur. */
async function expectNoSideScroll(page: Page) {
  expect(await page.locator("main").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
}

// `admin.spec.ts`, lancé après ce fichier, attend un journal sans chanson.
test.afterAll(async () => {
  await query("DELETE FROM admin_events WHERE actor_id = (SELECT id FROM users WHERE email = $1)", [EMAIL]);
});

// Une seule connexion, avec un compte qu'aucun autre parcours n'ouvre (5 liens par adresse et par quart d'heure).
test("un admin ajoute, modifie, retire et rétablit une chanson, agit en lot et le retrouve au journal ; l'arabe tient sur un téléphone", async ({ page }) => {
  await signIn(page, EMAIL, "/");
  execSync(`pnpm user:role ${EMAIL} --role admin`, { env: { ...process.env, DATABASE_URL } });
  const main = page.getByRole("main");
  const done = (text: string) => main.getByRole("status").filter({ hasText: text });
  const title = `Parcours Paroles ${Date.now()}`;

  // Ajout : la chanson est publiée dès l'envoi.
  await page.goto("/admin/chansons");
  await page.getByRole("link", { name: "Ajouter une chanson" }).click();
  await expect(page).toHaveURL(/\/admin\/chansons\/nouvelle$/);
  await page.getByLabel("Titre en lettres latines").fill(title);
  await page.getByRole("combobox", { name: "Artiste 1" }).fill("hedi jou");
  await page.getByRole("option", { name: /Hedi Jouini/ }).click();
  await page.getByLabel("Paroles", { exact: true }).fill("يا ليل الصبّ متى غده\nأقيام الساعة موعده");
  await page.getByLabel("Dialecte").selectOption({ label: "Maghreb" });
  await page.getByRole("checkbox", { name: /domaine public/ }).check();
  await page.getByRole("button", { name: "Publier la chanson" }).click();
  await expect(page).toHaveURL(/\/admin\/chansons\/[0-9a-f-]{36}/);
  await expect(page.getByText("Chanson publiée.")).toBeVisible();
  const fiche = new URL(page.url()).pathname;
  const id = fiche.split("/").at(-1)!;
  const publicPath = `/chanson/${id}`;

  await page.getByRole("link", { name: "Voir la chanson" }).click();
  await expect(page).toHaveURL(new RegExp(`${publicPath}$`));
  await expect(page.getByRole("heading", { level: 1 })).toContainText(title);
  await expect(page.getByTestId("lyrics")).toContainText("يا ليل الصبّ متى غده");
  await expect(page.getByRole("link", { name: "Hedi Jouini" })).toBeVisible();

  // Modification, publiée dès l'envoi elle aussi.
  await page.goto(fiche);
  await page.getByLabel("Paroles", { exact: true }).fill("رقد السمّار وأرّقه\nأسف للبين يردّده");
  await page.getByRole("checkbox", { name: /domaine public/ }).check();
  await page.getByRole("button", { name: "Enregistrer et publier" }).click();
  await expect(page.getByText("Chanson enregistrée et publiée.")).toBeVisible();
  await page.goto(publicPath);
  await expect(page.getByTestId("lyrics")).toContainText("رقد السمّار وأرّقه");

  // Retrait : la page publique disparaît. Rétablissement : elle revient.
  await page.goto(fiche);
  await page.getByRole("textbox", { name: "Motif" }).fill("Paroles à vérifier.");
  await page.getByRole("button", { name: "Retirer la chanson" }).click();
  await expect(done("Chanson retirée.")).toBeVisible();
  await expect(main.getByText("Cette chanson est retirée")).toBeVisible();
  expect((await page.goto(publicPath))?.status()).toBe(404);
  await expect(page.getByText("introuvable ou a été retirée")).toBeVisible();
  await page.goto(fiche);
  await page.getByRole("button", { name: "Rétablir la chanson" }).click();
  await expect(done("Chanson rétablie.")).toBeVisible();
  expect((await page.goto(publicPath))?.status()).toBe(200);

  // Lot, depuis la liste filtrée sur son titre : le dialecte.
  await page.goto("/admin/chansons");
  await page.getByRole("searchbox", { name: "Titre ou artiste" }).fill(title);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/[?&]q=Parcours/);
  const rows = page.getByRole("table", { name: "Chansons" }).getByRole("row");
  // La ligne des en-têtes, puis la seule chanson trouvée.
  await expect(rows).toHaveCount(2);
  await expectNoSideScroll(page);
  const box = page.getByRole("checkbox", { name: new RegExp(title) });
  const proceed = page.getByRole("button", { name: "Continuer" });
  const confirm = page.getByRole("button", { name: "Confirmer" });
  const dialect = async () => (await query("SELECT dialect FROM songs WHERE id = $1", [id]))[0].dialect;
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") sent.push(request.url());
  });
  await box.check();
  await page.getByLabel("Action", { exact: true }).selectOption({ label: "Changer le dialecte" });
  await page.getByLabel("Nouveau dialecte").selectOption({ label: "Tunisien" });
  // « Entrée » sur une case n'envoie rien, avant comme pendant la confirmation.
  await box.press("Enter");
  await proceed.click();
  await expect(page.getByRole("heading", { name: "Changer le dialecte de 1 chanson ?" })).toBeVisible();
  await box.press("Enter");
  await expect(box).toBeChecked();
  expect(await dialect()).toBe("maghreb_other");
  // Deux clics dans le même tour, avant que « Confirmer » soit désactivé.
  await confirm.evaluate((button: HTMLElement) => {
    button.click();
    button.click();
  });
  await expect(done("1 chanson modifiée, aucune ignorée.")).toBeVisible();
  // Un seul envoi.
  expect(sent).toHaveLength(1);
  expect(await dialect()).toBe("tn");
  await expect(rows.nth(1)).toContainText("Tunisien");

  // Lot : le retrait. La chanson ne reste pas publiée après le parcours.
  await expect(box).not.toBeChecked();
  // Sans le message du lot précédent, identique à celui attendu.
  await page.reload({ waitUntil: "networkidle" });
  await box.check();
  await page.getByLabel("Action", { exact: true }).selectOption({ label: "Retirer" });
  // Motif manquant : refus, puis un nouvel envoi reste possible.
  await proceed.click();
  await confirm.click();
  await expect(main.getByRole("alert").filter({ hasText: "Écrivez un motif" })).toBeVisible();
  await page.getByRole("textbox", { name: "Motif commun" }).fill("Fin du parcours.");
  await proceed.click();
  // Réseau coupé : la confirmation reste, et « Confirmer » renvoie.
  await page.context().setOffline(true);
  await confirm.click();
  await expect(page.getByText("Connexion impossible.")).toBeVisible();
  await page.context().setOffline(false);
  await confirm.click();
  await expect(done("1 chanson modifiée, aucune ignorée.")).toBeVisible();
  await expect(rows.nth(1)).toContainText("Retirée");
  expect((await page.goto(publicPath))?.status()).toBe(404);

  // Le journal : retraits, rétablissement et lot, le plus récent en premier ; ni l'ajout ni la modification.
  await page.goto("/admin/journal?cible=song");
  const entries = page.getByRole("list", { name: "Journal" }).getByRole("listitem").filter({ hasText: "paroles-e2e" });
  await expect(entries).toHaveCount(4);
  await expect(entries.nth(0)).toContainText("Chansons retirées");
  await expect(entries.nth(0)).toContainText("1 chanson");
  await expect(entries.nth(0)).toContainText("Fin du parcours.");
  await expect(entries.nth(1)).toContainText("Dialecte changé");
  await expect(entries.nth(1)).toContainText("Dialecte : Tunisien");
  await expect(entries.nth(2)).toContainText("Chansons rétablies");
  await expect(entries.nth(2).getByRole("link", { name: title })).toHaveAttribute("href", fiche);
  await expect(entries.nth(3)).toContainText("Chansons retirées");
  await expect(entries.nth(3)).toContainText("Paroles à vérifier.");
  await expectNoSideScroll(page);

  // En arabe, sur un téléphone : la liste, la fiche d'une chanson retirée et celle d'une chanson publiée.
  await page.setViewportSize({ width: 375, height: 800 });
  await page.context().addCookies([{ name: "locale", value: "ar", url: new URL("/", page.url()).href }]);
  await page.goto("/admin/chansons");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("table", { name: "الأغاني" }).getByRole("row").nth(1)).toBeVisible();
  await expectNoSideScroll(page);
  await page.goto(fiche);
  await expect(page.getByRole("button", { name: "إعادة نشر الأغنية" })).toBeVisible();
  await expectNoSideScroll(page);
  await page.goto("/admin/chansons?etat=publiee");
  await page.getByRole("table").getByRole("row").nth(1).locator('a[href^="/admin/chansons/"]:not([href*="?"])').click();
  await expect(page.getByRole("button", { name: "حفظ ونشر" })).toBeVisible();
  await expect(page.getByRole("button", { name: "سحب الأغنية" })).toBeVisible();
  await expectNoSideScroll(page);
});
