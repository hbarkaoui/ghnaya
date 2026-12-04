// Dashboard d'administration, lot 1 (spec 2026-12-04) : un compte et le journal de bout en bout sur PC, puis les
// listes en arabe sur un téléphone.
import { execSync } from "node:child_process";
import { devices, expect, test, type Page } from "@playwright/test";
import { Client } from "pg";
import { signIn } from "./support/signIn";

test.use({ ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } });

const DATABASE_URL = process.env.DATABASE_URL_TEST ?? "postgres://ghanni:ghanni@localhost:5433/ghanni_test";

/**
 * Les lignes de journal que ce parcours ne produit pas : une chanson, un retrait en masse et une fermeture de
 * compte, de la plus ancienne à la plus récente. Renvoie le titre de la chanson.
 */
async function insertOtherEvents(): Promise<string> {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  const song = (await client.query("SELECT id, title_latin FROM songs WHERE title_latin IS NOT NULL AND title_ar IS NULL LIMIT 1")).rows[0];
  await client.query(
    "INSERT INTO admin_events (via, action, target_type, target_id, created_at) VALUES ('dashboard', 'songs_removed', 'song', $1, now() - interval '1 second')",
    [song.id],
  );
  await client.query(
    `INSERT INTO admin_events (via, action, target_type, target_id, details, created_at) VALUES
       ('cli', 'songs_removed', 'song', NULL, $1, now()),
       ('dashboard', 'user_closed', 'user', gen_random_uuid(), $2, now())`,
    [
      { reason: "Source retirée.", count: 3 },
      { reason: `<b>Contenus illicites.</b> ${"x".repeat(120)}`, email: "compte.ferme.avec.une.longue.adresse@example.com" },
    ],
  );
  await client.end();
  return song.title_latin;
}

/** La zone qui défile (main) ne déborde pas en largeur. */
async function expectNoSideScroll(page: Page) {
  expect(await page.locator("main").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
}

// Une seule connexion, avec un compte qu'aucun autre parcours n'ouvre (5 liens par adresse et par quart d'heure).
test("un admin gère un compte depuis « Administration » et le retrouve au journal ; les listes tiennent en arabe", async ({ page }) => {
  await signIn(page, "admin-e2e@example.com", "/");
  // Un compte qui n'est pas admin ne voit rien.
  expect((await page.goto("/admin/journal"))?.status()).toBe(404);
  expect((await page.goto("/admin"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Cette page est introuvable" })).toBeVisible();

  execSync("pnpm user:role admin-e2e@example.com --role admin", { env: { ...process.env, DATABASE_URL } });
  await page.goto("/moi");
  await page.getByRole("link", { name: "Administration" }).click();
  await expect(page).toHaveURL(/\/admin\/comptes$/);

  await page.getByRole("searchbox", { name: "Nom ou adresse" }).fill("hedi@example.com");
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/[?&]q=hedi%40example\.com/);
  const rows = page.getByRole("table", { name: "Comptes" }).getByRole("row");
  // La ligne des en-têtes, puis le seul compte trouvé.
  await expect(rows).toHaveCount(2);
  await expectNoSideScroll(page);

  await rows.nth(1).getByRole("link").click();
  await expect(page).toHaveURL(/\/admin\/comptes\/[0-9a-f-]{36}$/);
  const main = page.getByRole("main");
  const facts = main.locator("dl");
  await expect(facts.getByText("hedi@example.com")).toBeVisible();

  const moderator = page.getByRole("checkbox", { name: "Modérateur" });
  const saved = main.getByRole("status").filter({ hasText: "Rôles enregistrés." });
  await moderator.check();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(saved).toBeVisible();
  await expect(facts.getByText("Modérateur", { exact: true })).toBeVisible();

  // Sans motif, rien n'est fait.
  await page.getByRole("button", { name: "Suspendre", exact: true }).click();
  await expect(main.getByRole("alert")).toContainText("Écrivez un motif");
  await page.getByRole("textbox", { name: "Motif" }).fill("Propos injurieux répétés.");
  await page.getByRole("button", { name: "Suspendre", exact: true }).click();
  await expect(main.getByRole("status").filter({ hasText: "Compte suspendu." })).toBeVisible();
  await expect(facts.getByText("Suspendu", { exact: true })).toBeVisible();
  await expect(facts.getByText("Propos injurieux répétés.")).toBeVisible();

  await page.getByRole("button", { name: "Rétablir", exact: true }).click();
  await expect(main.getByRole("status").filter({ hasText: "Compte rétabli." })).toBeVisible();
  await expect(facts.getByText("Suspendu", { exact: true })).toHaveCount(0);

  // La fermeture se déplie, refuse une adresse mal retapée, et « Annuler » rend le focus au bouton.
  const open = page.getByRole("button", { name: "Fermer le compte" });
  await open.click();
  const closing = page.getByRole("group", { name: "Fermer ce compte ?" });
  await closing.getByRole("textbox", { name: "Motif" }).fill("Essai.");
  await closing.getByRole("textbox", { name: "Adresse du compte, à retaper" }).fill("autre@example.com");
  await closing.getByRole("button", { name: "Fermer définitivement" }).click();
  await expect(closing.getByRole("alert")).toContainText("n'est pas celle du compte");
  await closing.getByRole("button", { name: "Annuler" }).click();
  await expect(open).toBeFocused();

  // Le compte revient comme au départ.
  await moderator.uncheck();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(facts.getByText("Modérateur", { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(moderator).not.toBeChecked();
  await expectNoSideScroll(page);

  // Le journal : les gestes ci-dessus, le plus récent en premier.
  const fiche = new URL(page.url()).pathname;
  await page.goto("/admin/comptes");
  await page.getByRole("link", { name: "Journal", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/journal$/);
  const entries = page.getByRole("list", { name: "Journal" }).getByRole("listitem");
  await expect(entries.nth(0)).toContainText("Rôles modifiés");
  await expect(entries.nth(0)).toContainText("Modérateur → Membre");
  await expect(entries.nth(1)).toContainText("Compte rétabli");
  await expect(entries.nth(2)).toContainText("Compte suspendu");
  await expect(entries.nth(2)).toContainText("Propos injurieux répétés.");
  await expect(entries.nth(2)).toContainText("admin-e2e");
  await expect(entries.nth(2).getByRole("link", { name: "Hédi Jaziri" })).toHaveAttribute("href", fiche);
  await expect(entries.nth(3)).toContainText("Membre → Modérateur");
  // La commande `user:role` du début.
  await expect(entries.nth(4)).toContainText("Ligne de commande");
  await expect(entries.nth(4)).toContainText("Membre → Admin");

  const filter = page.getByRole("navigation", { name: "Filtrer le journal" });
  await filter.getByRole("link", { name: "Chansons" }).click();
  await expect(page).toHaveURL(/\/admin\/journal\?cible=song$/);
  await expect(page.getByRole("heading", { name: "Rien au journal" })).toBeVisible();

  const title = await insertOtherEvents();
  await page.reload();
  await expect(entries).toHaveCount(2);
  await expect(entries.first()).toContainText("3 chansons");
  await expect(entries.nth(1)).toContainText(title);
  await filter.getByRole("link", { name: "Comptes" }).click();
  await expect(page).toHaveURL(/\/admin\/journal\?cible=user$/);
  await expect(entries.first()).toContainText("un compte supprimé");
  await expect(entries.first()).toContainText("compte.ferme.avec.une.longue.adresse@example.com");
  // Un motif reste du texte, balises comprises.
  await expect(entries.first()).toContainText("<b>Contenus illicites.</b>");
  // Des paramètres absurdes valent la première page, sans filtre.
  expect((await page.goto("/admin/journal?cible=rien&page=-1.5"))?.status()).toBe(200);
  await expect(entries.first()).toBeVisible();
  await expectNoSideScroll(page);

  await page.setViewportSize({ width: 375, height: 800 });
  await page.context().addCookies([{ name: "locale", value: "ar", url: new URL("/", page.url()).href }]);
  await page.goto("/admin/comptes");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("table").getByRole("row").nth(1)).toBeVisible();
  await expectNoSideScroll(page);
  await page.goto("/admin/journal");
  await expect(page.getByRole("list", { name: "السجلّ" }).getByRole("listitem").first()).toBeVisible();
  await expectNoSideScroll(page);
});
