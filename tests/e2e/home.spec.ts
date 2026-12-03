import { expect, test } from "@playwright/test";
import { signIn } from "./support/signIn";

// Amira est membre des Jasmins (DEMO_MEMBERSHIPS), et aucun autre parcours ne touche à son compte ni aux playlists
// des Jasmins avant celui-ci. Leïla ne convient pas : clubs.spec.ts, lancé avant, la fait passer à Malouf Sfax.
// Sans date de séance dans la démonstration, la séance mise en avant est la plus récemment modifiée des Jasmins :
// « Séance du jeudi », 12 chansons.
test("un membre chante la séance mise en avant en un toucher", async ({ page }) => {
  await signIn(page, "amira@example.com", "/");
  // La carte est une région étiquetée par le nom de la playlist (aria-labelledby).
  const hero = page.getByRole("region", { name: "Séance du jeudi" });
  await expect(hero).toBeVisible();
  // Membre : « Voir la playlist », pas « Modifier ».
  await expect(hero.getByRole("link", { name: "Voir la playlist" })).toBeVisible();
  await expect(hero.getByRole("link", { name: "Modifier" })).toHaveCount(0);
  // Les autres séances du club, en pochettes.
  await expect(page.getByRole("region", { name: "Autres séances" }).getByRole("link", { name: /Soirée de printemps/ })).toBeVisible();

  await hero.getByRole("link", { name: "Chanter" }).click();
  await expect(page.getByText(/^1 \/ \d+$/)).toBeVisible();
});

test("un animateur modifie la séance mise en avant et peut en créer une", async ({ page }) => {
  await signIn(page, "sami@example.com", "/");
  const hero = page.getByRole("region", { name: "Séance du jeudi" });
  await expect(hero.getByRole("link", { name: "Modifier" })).toHaveAttribute("href", /^\/playlists\/[0-9a-f-]+\?edition=1$/);
  await expect(page.getByRole("link", { name: "Nouvelle séance" })).toHaveAttribute("href", "/clubs/les-jasmins#nouvelle-playlist");
});

test("la tuile « + Nouvelle séance » ouvre le formulaire de création sur la page du club, sans rechargement", async ({ page }) => {
  await signIn(page, "sami@example.com", "/");
  // Une marque posée sur la fenêtre disparaîtrait avec un rechargement complet : elle prouve la navigation côté client.
  await page.evaluate(() => Object.assign(window, { __sansRechargement: true }));
  await page.getByRole("link", { name: "Nouvelle séance" }).click();
  await page.waitForURL("**/clubs/les-jasmins#nouvelle-playlist");
  await expect(page.getByLabel("Nom de la playlist")).toBeVisible();
  expect(await page.evaluate(() => (window as { __sansRechargement?: boolean }).__sansRechargement)).toBe(true);
});

test("un visiteur voit la recherche et l'invitation à se connecter", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Les paroles pour chanter ensemble" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Cherchez en arabe ou en arabizi" })).toBeVisible();
  await expect(page.getByTestId("visitor-footer").getByRole("link", { name: "Se connecter" })).toHaveAttribute("href", "/connexion?retour=/");
});
