import { expect, type Page } from "@playwright/test";

/**
 * Connexion par lien magique, comme un utilisateur : le formulaire, « Vérifiez vos e-mails », puis le lien,
 * ouvert depuis l'aperçu de la boîte locale. Revient à `retour`.
 *
 * Chaque connexion part d'une adresse IP différente (`x-forwarded-for`) : la limite par IP (20 liens par heure)
 * serait sinon atteinte avant la fin de la suite, tous les parcours venant de la même machine.
 */
export async function signIn(page: Page, email: string, retour = "/"): Promise<void> {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}` });
  await page.goto(`/connexion?retour=${encodeURIComponent(retour)}`);
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Recevoir un lien de connexion" }).click();
  await expect(page.getByRole("heading", { name: "Vérifiez vos e-mails" })).toBeVisible();
  await page.getByRole("link", { name: "Ouvrir le lien reçu" }).click();
  await page.waitForURL((url) => `${url.pathname}${url.search}` === retour);
}
