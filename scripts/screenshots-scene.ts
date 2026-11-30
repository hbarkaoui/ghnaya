// Plan 6, tâche 16 : captures de revue de la refonte « Scène » (spec § 10), à hauteur d'écran.
// Chaque écran clé, en français et en arabe, à 375 et 1280 px, dans les 4 combinaisons (2 ambiances × clair/sombre),
// rangé dans .design/ghnaya/screenshots/scene-<écran>-<fr|ar>-<ambiance>-<mode>-<largeur>.png.
//
// Prérequis : un serveur local (build de production ou `pnpm dev`) sur SCENE_BASE_URL (défaut http://localhost:3000),
// avec MAIL_TRANSPORT=outbox (connexion par l'aperçu « Ouvrir le lien reçu ») et la base remplie par `pnpm seed:demo`.
// Lancer avec : tsx scripts/screenshots-scene.ts   (SCENE_ONLY=chanson,lecteur pour ne refaire que certains écrans)
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";

const BASE = process.env.SCENE_BASE_URL ?? "http://localhost:3000";
const OUT = join(process.cwd(), ".design/ghnaya/screenshots");
const ONLY = process.env.SCENE_ONLY?.split(",").filter(Boolean);

const LOCALES = ["fr", "ar"] as const;
const AMBIANCES = ["soleil", "sidi_bou_said"] as const;
const MODES = ["light", "dark"] as const;
const WIDTHS = [
  { width: 375, height: 812 },
  { width: 1280, height: 800 },
] as const;

type Account = "membre" | "animateur" | "sansClub" | "moderatrice" | null;
const EMAILS: Record<Exclude<Account, null>, string> = {
  membre: "leila@example.com",
  animateur: "sami@example.com",
  sansClub: "nour@example.com",
  moderatrice: "rania@example.com",
};

/** Adresses découvertes une fois (identifiants de la base) avant les captures. */
interface Ids {
  playlist: string;
  song: string;
  revision: string;
}

interface Screen {
  name: string;
  account: Account;
  path: (ids: Ids) => string;
  /** Attente propre à l'écran, après le chargement. */
  ready?: (page: Page) => Promise<void>;
}

const SCREENS: Screen[] = [
  { name: "accueil-membre", account: "membre", path: () => "/" },
  { name: "accueil-animateur", account: "animateur", path: () => "/" },
  { name: "accueil-sans-club", account: "sansClub", path: () => "/" },
  { name: "accueil-visiteur", account: null, path: () => "/" },
  { name: "recherche-vide", account: "membre", path: () => "/recherche" },
  { name: "recherche-resultats", account: "membre", path: () => "/recherche?q=sidi" },
  { name: "recherche-sans-resultat", account: "membre", path: () => "/recherche?q=zzqqxx" },
  { name: "chanson", account: "membre", path: (ids) => `/chanson/${ids.song}` },
  {
    name: "lecteur",
    account: "membre",
    path: (ids) => `/lecture/${ids.playlist}/2`,
    ready: async (page) => {
      await page.getByText(/^2 \/ \d+$/).first().waitFor();
    },
  },
  { name: "club", account: "animateur", path: () => "/clubs/les-jasmins" },
  { name: "playlist", account: "membre", path: (ids) => `/playlists/${ids.playlist}` },
  { name: "edition", account: "animateur", path: (ids) => `/playlists/${ids.playlist}?edition=1` },
  { name: "moi", account: "membre", path: () => "/moi" },
  { name: "apparence", account: "membre", path: () => "/moi/apparence" },
  { name: "moderation", account: "moderatrice", path: () => "/moderation" },
  { name: "moderation-diff", account: "moderatrice", path: (ids) => `/moderation/${ids.revision}` },
  { name: "connexion", account: null, path: () => "/connexion" },
];

/** Connexion par lien magique, comme tests/e2e/support/signIn.ts ; renvoie l'état (cookies) de la session. */
async function signIn(browser: Browser, email: string) {
  const context = await browser.newContext({ baseURL: BASE });
  await context.addCookies([{ name: "locale", value: "fr", url: BASE }]);
  const page = await context.newPage();
  await page.goto("/connexion?retour=%2F");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Recevoir un lien de connexion" }).click();
  await page.getByRole("heading", { name: "Vérifiez vos e-mails" }).waitFor();
  await page.getByRole("link", { name: "Ouvrir le lien reçu" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  const state = await context.storageState();
  await context.close();
  return state;
}

async function discoverIds(browser: Browser, states: Map<Account, Awaited<ReturnType<typeof signIn>>>): Promise<Ids> {
  const member = await browser.newContext({ baseURL: BASE, storageState: states.get("membre") });
  const page = await member.newPage();
  await page.goto("/");
  const sing = await page.getByRole("link", { name: "Chanter" }).first().getAttribute("href");
  const playlist = sing?.match(/^\/lecture\/([^/]+)\//)?.[1];
  await page.goto("/recherche?q=sidi");
  const songHref = await page.locator('main a[href^="/chanson/"]').first().getAttribute("href");
  const song = songHref?.split("/")[2];
  await member.close();

  const moderator = await browser.newContext({ baseURL: BASE, storageState: states.get("moderatrice") });
  const modPage = await moderator.newPage();
  await modPage.goto("/moderation");
  const revHref = await modPage.locator('main a[href^="/moderation/"]:not([href^="/moderation/signalements"])').first().getAttribute("href");
  const revision = revHref?.split("/")[2];
  await moderator.close();

  if (!playlist || !song || !revision) throw new Error(`Identifiants introuvables : ${JSON.stringify({ playlist, song, revision })}`);
  return { playlist, song, revision };
}

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  // Une image par cadre : laisse le temps aux transitions déjà raccourcies (prefers-reduced-motion) de finir.
  await page.waitForTimeout(250);
}

async function capture(context: BrowserContext, screen: Screen, ids: Ids, file: string, width: number): Promise<string[]> {
  const page = await context.newPage();
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(`erreur JS : ${error.message}`));
  const response = await page.goto(screen.path(ids));
  if (!response || response.status() >= 400) problems.push(`statut ${response?.status()}`);
  await screen.ready?.(page);
  await settle(page);
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  if (scrollWidth > width) problems.push(`défilement horizontal (${scrollWidth} px)`);
  await page.screenshot({ path: file });
  await page.close();
  return problems;
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const states = new Map<Account, Awaited<ReturnType<typeof signIn>>>();
  for (const account of Object.keys(EMAILS) as Exclude<Account, null>[]) {
    states.set(account, await signIn(browser, EMAILS[account]));
  }
  const ids = await discoverIds(browser, states);
  const screens = ONLY ? SCREENS.filter((s) => ONLY.includes(s.name)) : SCREENS;

  let count = 0;
  const report: string[] = [];
  for (const screen of screens) {
    for (const locale of LOCALES) {
      for (const ambiance of AMBIANCES) {
        for (const mode of MODES) {
          for (const viewport of WIDTHS) {
            const context = await browser.newContext({
              baseURL: BASE,
              viewport,
              deviceScaleFactor: 1,
              reducedMotion: "reduce",
              // Le mode est forcé par le cookie ; le système est aligné pour que rien ne dépende de la machine.
              colorScheme: mode,
              storageState: screen.account ? states.get(screen.account) : undefined,
            });
            await context.addCookies([
              { name: "locale", value: locale, url: BASE },
              { name: "ghnaya-apparence", value: `${ambiance}.${mode}`, url: BASE },
            ]);
            // Navigateur sans interface : pas de Wake Lock, d'où l'astuce de mise en veille du lecteur, qui cacherait
            // « À suivre ». On la donne pour lue, et on pose deux recherches récentes pour montrer le champ vide (spec § 6.1).
            await context.addInitScript(() => {
              localStorage.setItem("ghnaya.reader.wakeHintDismissed", "1");
              if (!localStorage.getItem("ghnaya.search.recent")) {
                localStorage.setItem("ghnaya.search.recent", JSON.stringify(["sidi mansour", "على نار"]));
              }
            });
            const file = join(OUT, `scene-${screen.name}-${locale}-${ambiance}-${mode}-${viewport.width}.png`);
            const problems = await capture(context, screen, ids, file, viewport.width);
            await context.close();
            count += 1;
            if (problems.length > 0) report.push(`${file} : ${problems.join(" ; ")}`);
          }
        }
      }
    }
    console.log(`${screen.name} : 16 captures`);
  }
  await browser.close();
  console.log(`${count} captures dans ${OUT}`);
  if (report.length > 0) {
    console.log("Problèmes :");
    for (const line of report) console.log(`- ${line}`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
