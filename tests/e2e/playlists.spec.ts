import { expect, test } from "@playwright/test";
import { signIn } from "./support/signIn";

// L'heure saisie par l'animateur et celle que lit le membre sont dans le même fuseau.
test.use({ timezoneId: "Africa/Tunis" });

test("ajouter une chanson à une playlist de club, ouvrir le lecteur et naviguer (spec §13, parcours a)", async ({ page }) => {
  await signIn(page, "sami@example.com", "/recherche?q=habaytak");
  await page.getByRole("button", { name: /Ajouter .*Habaytak Bel Saif.* à une playlist/ }).click();
  await page.getByRole("button", { name: /Classiques égyptiens/ }).click();
  await expect(page.getByText(/Ajoutée à «\s.*Classiques égyptiens.*\s»/)).toBeVisible();

  await page.goto("/clubs/malouf-sfax");
  await page.getByRole("link", { name: /Classiques égyptiens/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Classiques égyptiens" })).toBeVisible();
  // \s : le nombre et « chansons » sont séparés par une espace insécable (playlists.songCount).
  await expect(page.getByText(/Malouf Sfax · 5\schansons/)).toBeVisible();
  // La ligne ouvre la fiche ; de là, « Plein écran » reprend la playlist à cette chanson.
  await page.getByRole("link", { name: /Habaytak/ }).click();
  await expect(page).toHaveURL(/\/chanson\/.+\?liste=/);
  await page.getByRole("link", { name: "Plein écran" }).click();
  await expect(page.getByText("5 / 5")).toBeVisible();
  await expect(page.getByTestId("lyrics")).toContainText("على البحر كنا نغنّي");
  // Dernière chanson : pas de carte « À suivre ».
  await expect(page.getByRole("button", { name: /À suivre/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Chanson précédente" }).click();
  await expect(page.getByText("4 / 5")).toBeVisible();
  await expect(page.getByRole("button", { name: /À suivre · 5 \/ 5/ })).toBeVisible();
});

test("un membre lit la playlist de son club et la copie dans ses playlists", async ({ page }) => {
  await signIn(page, "rania@example.com", "/");
  await page.getByRole("link", { name: /Séance du jeudi/ }).first().click();
  // Attendre la page de la playlist : sur l'accueil, l'absence de « Modifier » ne prouverait rien.
  await expect(page.getByRole("heading", { level: 1, name: "Séance du jeudi" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Modifier" })).toHaveCount(0);
  await page.getByRole("button", { name: "Copier dans mes playlists" }).click();
  // Attendre la fin de la copie avant de quitter la page (playlistPage.copied).
  await expect(page.getByText("Copiée dans vos playlists.")).toBeVisible();
  await page.goto("/playlists");
  await expect(page.getByRole("link", { name: "Séance du jeudi", exact: true })).toBeVisible();
});

// Amira (et non Leïla, que clubs.spec.ts, lancé avant, fait passer à Malouf Sfax) est membre des Jasmins.
test("l'animateur date la séance, et la date apparaît sur l'accueil d'un membre", async ({ page, browser }) => {
  await signIn(page, "sami@example.com", "/");
  await page.getByRole("link", { name: /Séance du jeudi/ }).first().click();
  // Attendre la page de la playlist avant « Modifier » : sinon, la navigation encore en cours, le clic part du
  // « Modifier » de la séance mise en avant sur l'accueil (une autre playlist), qui reçoit alors la date.
  await expect(page.getByRole("heading", { level: 1, name: "Séance du jeudi" })).toBeVisible();
  await page.getByRole("link", { name: "Modifier" }).click();
  // Demain à Tunis, quel que soit le fuseau de la machine qui lance le test (en-CA : AAAA-MM-JJ).
  const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis" }).format(new Date(Date.now() + 24 * 60 * 60 * 1000));
  await page.getByLabel(/Date de la séance/).fill(`${tomorrow}T20:30`);
  await expect(page.getByText("Date de la séance enregistrée.")).toBeAttached();
  // Vider le champ à la main n'efface pas la date : seul le bouton le fait.
  await page.getByLabel(/Date de la séance/).fill("");
  await expect(page.getByRole("button", { name: "Effacer la date" })).toBeVisible();
  await expect(page.getByText("Date de la séance effacée.")).toHaveCount(0);

  const other = await browser.newContext({ timezoneId: "Africa/Tunis" });
  const member = await other.newPage();
  await signIn(member, "amira@example.com", "/");
  // « 20 h 30 » (spec § 5.1), espaces insécables. Le libellé est calculé après l'hydratation : délai large,
  // un premier lancement à froid a déjà dépassé les 5 s par défaut.
  await expect(member.getByText(/Demain · 20\sh\s30/)).toBeVisible({ timeout: 15_000 });
  await other.close();
});
