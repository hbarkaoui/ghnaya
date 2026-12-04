// Images de la page de présentation : public/landing/<écran>-<fr|ar>.png, et l'aperçu de partage partage-<fr|ar>.png.
// Préparation : voir scripts/screenshots-scene.ts (base locale, pnpm seed:demo, serveur de production), de préférence
// avec une base dédiée. DATABASE_URL est obligatoire ; SCENE_BASE_URL change l'adresse du serveur.
// `--partage` ne refait que les aperçus de partage, à partir des captures du lecteur déjà présentes (serveur de
// développement en https accepté : certificat local).
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { POSTER } from "@/components/landing/poster";
import { DENSITY, SCREENS, screenSrc, shareSrc, type ScreenName } from "@/components/landing/screens";
import fr from "../messages/fr.json";
import ar from "../messages/ar.json";
import { assertLocalReview, BASE, dateFeaturedSession, demoEmails, signIn, type SessionState } from "./scene/support";

const PUBLIC = join(process.cwd(), "public");
const LOCALES = ["fr", "ar"] as const;
type Locale = (typeof LOCALES)[number];
type Shot = { mode: "light" | "dark"; path: (playlist: string) => string; latin?: boolean; size?: number };

const SHOTS: Record<ScreenName, Shot> = {
  // Chanson courte : deux crans au-dessus du défaut, pour remplir l'écran.
  lecteur: { mode: "dark", path: (id) => `/lecture/${id}/2`, size: 5 },
  "accueil-android": { mode: "light", path: () => "/" },
  recherche: { mode: "light", path: () => `/recherche?q=${encodeURIComponent("يا ليل")}` },
  // 7e chanson : Chebbi, domaine public, translittération relue.
  "lecteur-latin": { mode: "dark", path: (id) => `/lecture/${id}/7`, latin: true },
  playlist: { mode: "light", path: (id) => `/playlists/${id}` },
  "accueil-pc": { mode: "dark", path: () => "/" },
};

async function contextFor(browser: Browser, state: SessionState, name: ScreenName, locale: Locale): Promise<BrowserContext> {
  const { mode, latin, size = 3 } = SHOTS[name];
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: SCREENS[name],
    deviceScaleFactor: DENSITY,
    reducedMotion: "reduce",
    colorScheme: mode,
    storageState: state,
  });
  await context.addCookies([
    { name: "locale", value: locale, url: BASE },
    { name: "ghnaya-apparence", value: `soleil.${mode}`, url: BASE },
  ]);
  await context.addInitScript(
    ([prefs]) => {
      localStorage.setItem("ghnaya.reader.wakeHintDismissed", "1");
      localStorage.setItem("ghnaya.reader.prefs", prefs);
    },
    [JSON.stringify({ size, theme: "dark", mode: latin ? "both" : "ar" })],
  );
  return context;
}

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.waitForTimeout(300);
}

async function main(): Promise<void> {
  assertLocalReview();
  mkdirSync(join(PUBLIC, "landing"), { recursive: true });
  if (process.argv.includes("--partage")) {
    const browser = await chromium.launch();
    for (const locale of LOCALES) await shareImage(browser, locale);
    await browser.close();
    return;
  }
  await dateFeaturedSession();
  const browser = await chromium.launch();
  const state = await signIn(browser, demoEmails().membre);

  const probe = await contextFor(browser, state, "accueil-android", "fr");
  const home = await probe.newPage();
  await home.goto("/");
  const href = await home.getByRole("link", { name: "Chanter" }).first().getAttribute("href");
  const playlist = href?.match(/^\/lecture\/([^/]+)\//)?.[1];
  await probe.close();
  if (!playlist) throw new Error("Playlist de la séance introuvable : lancez pnpm seed:demo.");

  for (const locale of LOCALES) {
    for (const name of Object.keys(SHOTS) as ScreenName[]) {
      const context = await contextFor(browser, state, name, locale);
      const page = await context.newPage();
      const response = await page.goto(SHOTS[name].path(playlist));
      if (!response?.ok()) throw new Error(`${name} ${locale} : statut ${response?.status()}`);
      if (name.startsWith("lecteur")) await page.getByTestId("lyrics").first().waitFor();
      if (name === "lecteur-latin") await page.locator('[lang="ar-Latn"]').first().waitFor();
      await settle(page);
      if (name === "recherche" && (await page.locator('main a[href^="/chanson/"]').count()) < 3) {
        throw new Error("La recherche montre moins de 3 résultats : l'image ne convaincrait pas.");
      }
      await page.screenshot({ path: join(PUBLIC, screenSrc(name, locale)) });
      await context.close();
    }
    await shareImage(browser, locale);
  }
  await browser.close();
}

/**
 * Aperçu de partage (1200 × 630), aux couleurs de l'affiche (spec § 10) : « غناية » en rouge, la promesse à l'encre
 * (en capitales en français), le lecteur dans un iPhone devant un soleil ; les polices sont celles déjà chargées par l'app.
 */
async function shareImage(browser: Browser, locale: Locale): Promise<void> {
  const context = await browser.newContext({ baseURL: BASE, ignoreHTTPSErrors: true, viewport: { width: 1200, height: 630 } });
  await context.addCookies([{ name: "locale", value: locale, url: BASE }]);
  const page = await context.newPage();
  await page.goto("/");
  await settle(page);
  const title = (locale === "ar" ? ar : fr).home.visitorTitle;
  const image = `data:image/png;base64,${readFileSync(join(PUBLIC, screenSrc("lecteur", locale))).toString("base64")}`;
  await page.evaluate(
    ({ title, image, arabic, poster }) => {
      const box = document.createElement("div");
      box.style.cssText =
        `position:fixed;inset:0;z-index:99999;display:flex;align-items:center;gap:40px;padding:0 70px;overflow:hidden;` +
        `background:${poster.paper};color:${poster.ink};font-family:var(--font-family-body)`;
      const sun = document.createElement("div");
      sun.style.cssText =
        `position:absolute;inset-inline-end:-70px;top:70px;width:560px;height:560px;border-radius:50%;background:${poster.sun}`;
      const text = document.createElement("div");
      text.style.cssText = `position:relative;flex:1;font-weight:700;font-size:${arabic ? 66 : 62}px;line-height:${arabic ? 1.35 : 1.02};` +
        (arabic ? "" : "text-transform:uppercase;");
      const word = document.createElement("div");
      word.textContent = "غناية";
      word.style.cssText = `font-family:var(--font-family-graphic);font-size:150px;line-height:1.25;color:${poster.red};width:max-content`;
      text.append(word, title);
      const img = document.createElement("img");
      img.src = image;
      img.style.cssText =
        "position:relative;width:300px;align-self:flex-start;margin-top:60px;border:10px solid #2b2930;border-radius:44px;" +
        "box-shadow:0 24px 60px rgba(23,21,28,0.35)";
      box.append(sun, text, img);
      document.body.append(box);
    },
    { title, image, arabic: locale === "ar", poster: POSTER },
  );
  await settle(page);
  await page.screenshot({ path: join(PUBLIC, shareSrc(locale)) });
  await context.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
