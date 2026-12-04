import { expect, test } from "@playwright/test";
import { signIn } from "./support/signIn";

test("rejoindre un club par son lien d'invitation (spec §13, parcours c)", async ({ page }) => {
  await page.goto("/rejoindre/nghw5ntz7a");
  await expect(page.getByRole("heading", { level: 1, name: "Nghanniw" })).toBeVisible();
  // « Se connecter » du pied de page ramène aussi à l'invitation.
  await expect(page.getByTestId("visitor-footer").getByRole("link", { name: "Se connecter", exact: true })).toHaveAttribute("href", "/connexion?retour=/rejoindre/nghw5ntz7a");
  await page.getByRole("link", { name: "Se connecter pour rejoindre" }).click();

  await page.getByLabel("Adresse e-mail").fill("nour@example.com");
  await page.getByRole("button", { name: "Recevoir un lien de connexion" }).click();
  await page.getByRole("link", { name: "Ouvrir le lien reçu" }).click();
  await expect(page).toHaveURL(/\/rejoindre\/nghw5ntz7a$/);

  await page.getByRole("button", { name: "Rejoindre" }).click();
  // `StatusNotice` retire `?statut=rejoint` de l'adresse une fois le message affiché : on vérifie le message.
  await expect(page).toHaveURL(/\/clubs\/nghanniw(\?statut=rejoint)?$/);
  await expect(page.getByRole("status").filter({ hasText: /Vous avez rejoint .*Nghanniw/ })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Nghanniw" })).toBeVisible();
});

test("un membre qui change de club doit confirmer, et quitte le premier", async ({ page }) => {
  await signIn(page, "leila@example.com", "/rejoindre/h4ttzr8wpc");
  await expect(page.getByText(/Rejoindre .*Malouf Sfax.* vous fera quitter .*Les Jasmins/)).toBeVisible();
  await page.getByRole("button", { name: "Changer de club" }).click();
  await expect(page).toHaveURL(/\/clubs\/malouf-sfax(\?statut=rejoint)?$/);
  await expect(page.getByRole("status").filter({ hasText: /Vous avez rejoint .*Malouf Sfax/ })).toBeVisible();

  // Leïla n'est plus membre des Jasmins : le club lui est caché (clubs.notFound.title).
  await page.goto("/clubs/les-jasmins");
  await expect(page.getByRole("heading", { name: "Ce club est introuvable" })).toBeVisible();
});

test("la page du club : en-tête en pochette, membres, séances en rail et « Nouvelle playlist » pour l'animateur (spec § 8)", async ({ page }) => {
  await signIn(page, "sami@example.com", "/clubs/les-jasmins");
  await expect(page.getByRole("heading", { level: 1, name: "Les Jasmins" })).toBeVisible();
  await expect(page.getByText(/^Club · \d+\smembres$/)).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Membres", exact: true })).toHaveAttribute("href", "/clubs/les-jasmins/membres");
  await expect(page.getByRole("link", { name: /^Voir les \d+ membres$/ })).toHaveAttribute("href", "/clubs/les-jasmins/membres");

  const rail = page.getByRole("region", { name: "Vos séances" });
  await expect(rail.getByRole("link", { name: /Séance du jeudi/ })).toBeVisible();
  // La tuile ouvre le formulaire, sans rien créer (les autres parcours lisent les playlists des Jasmins).
  await rail.getByRole("button", { name: "Nouvelle playlist" }).click();
  await expect(page.getByLabel("Nom de la playlist")).toBeFocused();
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(page.getByLabel("Nom de la playlist")).toHaveCount(0);

  await expect(page.getByRole("link", { name: "Inviter des membres" })).toHaveAttribute("href", "/clubs/les-jasmins/membres");

  // Depuis la tuile « + Nouvelle séance » de l'accueil : le formulaire est déjà ouvert.
  await page.goto("/");
  await page.goto("/clubs/les-jasmins#nouvelle-playlist");
  await expect(page.getByLabel("Nom de la playlist")).toBeVisible();
});
