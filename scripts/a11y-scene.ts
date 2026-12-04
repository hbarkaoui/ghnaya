// Plan 6, tâche 16 : audit clavier et texte à 200 % de la refonte « Scène » (revue .design/ghnaya/DESIGN_REVIEW_SCENE.md).
//
// Même préparation que scripts/screenshots-scene.ts (serveur local sur SCENE_BASE_URL, défaut http://localhost:3000,
// base remplie par pnpm seed:demo, MAIL_TRANSPORT=outbox ; limite des liens : voir l'en-tête de ce script-là).
// Comme lui, il date la séance mise en avant à ce soir 20 h 30 si DATABASE_URL est donnée (base locale seulement).
// Lancer avec : tsx scripts/a11y-scene.ts
//
// - Clavier (vraies frappes Tab, Entrée, flèches), en Coucher de soleil sombre à 375 px et clair à 1280 px, en français :
//   accueil, recherche, chanson, lecteur. Pour chaque arrêt : élément, nom, taille, anneau de focus. Est signalé
//   un arrêt sans anneau, ou plus petit que 24 × 24 px (un élément invisible qui prend le focus).
// - Texte à 200 % : simulé en doublant la taille de police racine (html { font-size: 200% }), ce que fait le réglage
//   « taille du texte » du navigateur, puisque les tailles sont en rem. Accueil et chanson, FR et AR, 375 px.
//   L'accueil visiteur, sans session, est parcouru au clavier (FR) et agrandi de même (FR et AR).
//   Est signalé un défilement horizontal ; les textes rognés sans points de suspension sont listés.
// - Captures à la taille de la fenêtre : .design/ghnaya/screenshots/scene-a11y-*.png.
// Code de sortie 1 s'il y a un problème.
import { join } from "node:path";
import { chromium, type Page } from "@playwright/test";
import { BASE, dateFeaturedSession, demoEmails, signIn } from "./scene/support";

const OUT = join(process.cwd(), ".design/ghnaya/screenshots");
const problems: string[] = [];

async function focusInfo(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return null;
    const cs = getComputedStyle(el);
    const ring = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0 ? `anneau ${cs.outlineWidth} ${cs.outlineColor}` : cs.boxShadow !== "none" ? "ombre" : null;
    const name = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
    const r = el.getBoundingClientRect();
    // Un champ réel caché derrière une étiquette (sélecteur segmenté) : l'anneau est porté par l'étiquette.
    const label = el.id ? document.querySelector<HTMLElement>(`label[for="${el.id}"]`) : el.closest("label");
    const box = r.width < 24 && label ? label.getBoundingClientRect() : r;
    return { tag: el.tagName.toLowerCase(), name, w: Math.round(box.width), h: Math.round(box.height), ring };
  });
}

async function tabWalk(page: Page, label: string, n: number) {
  console.log(`\n## ${label}`);
  for (let i = 0; i < n; i++) {
    await page.keyboard.press("Tab");
    const f = await focusInfo(page);
    if (!f) {
      console.log(`${i + 1}. (fin de page)`);
      continue;
    }
    console.log(`${i + 1}. ${f.tag} « ${f.name} » ${f.w}×${f.h} — ${f.ring ?? "SANS ANNEAU"}`);
    if (!f.ring) problems.push(`${label} : « ${f.name} » sans anneau de focus`);
    if (f.w < 24 || f.h < 24) problems.push(`${label} : « ${f.name} » prend le focus à ${f.w}×${f.h} px`);
  }
}

async function expectPath(page: Page, what: string, pattern: RegExp) {
  const path = new URL(page.url()).pathname + new URL(page.url()).search;
  console.log(`${what} → ${path}`);
  if (!pattern.test(path)) problems.push(`${what} : ${path} au lieu de ${pattern}`);
}

/** Texte à 200 % sur la page ouverte : textes rognés listés, défilement horizontal signalé. */
async function zoom200(page: Page, label: string) {
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await page.waitForTimeout(300);
  const info = await page.evaluate(() => {
    const clipped = [...document.querySelectorAll<HTMLElement>("body *")]
      .filter((el) => {
        const cs = getComputedStyle(el);
        // Les textes réservés aux lecteurs d'écran (sr-only : 1 × 1 px) ne comptent pas.
        return el.clientWidth > 1 && (cs.overflow === "hidden" || cs.overflowX === "hidden") && el.scrollWidth > el.clientWidth + 1 && el.textContent?.trim() && cs.textOverflow !== "ellipsis" && cs.webkitLineClamp === "none";
      })
      .map((el) => (el.textContent ?? "").trim().slice(0, 30));
    // Le contenu défile dans #contenu (PageMain) : un débordement n'y élargit pas le document.
    const scrollWidth = Math.max(document.documentElement.scrollWidth, document.querySelector("#contenu")?.scrollWidth ?? 0);
    return { scrollWidth, clipped: clipped.slice(0, 8) };
  });
  console.log(`\nTexte à 200 %, ${label} : largeur ${info.scrollWidth} px ; rognés sans « … » : ${JSON.stringify(info.clipped)}`);
  if (info.scrollWidth > 375) problems.push(`Texte à 200 %, ${label} : défilement horizontal (${info.scrollWidth} px)`);
}

async function main() {
  await dateFeaturedSession();
  const browser = await chromium.launch();
  const state = await signIn(browser, demoEmails().membre);

  for (const [mode, width] of [["dark", 375], ["light", 1280]] as const) {
    const ctx = await browser.newContext({ baseURL: BASE, storageState: state, viewport: { width, height: 812 }, reducedMotion: "reduce" });
    await ctx.addCookies([
      { name: "ghnaya-apparence", value: `soleil.${mode}`, url: BASE },
      { name: "locale", value: "fr", url: BASE },
    ]);
    await ctx.addInitScript(() => localStorage.setItem("ghnaya.reader.wakeHintDismissed", "1"));
    const page = await ctx.newPage();
    const shot = (name: string) => page.screenshot({ path: join(OUT, `scene-a11y-focus-${name}-fr-soleil-${mode}-${width}.png`) });

    // Accueil : parcours, puis Entrée sur « Chanter ».
    await page.goto("/");
    await tabWalk(page, `Accueil ${mode} ${width}`, 10);
    await page.getByRole("link", { name: "Chanter" }).first().focus();
    await shot("accueil-chanter");
    const sing = await page.getByRole("link", { name: "Chanter" }).first().getAttribute("href");
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/lecture\//);
    await expectPath(page, "Entrée sur « Chanter »", /^\/lecture\/[^/]+\/1$/);

    // Recherche : frappe, parcours des résultats, Entrée sur le premier.
    await page.goto("/recherche");
    await page.getByRole("searchbox").first().focus();
    await page.keyboard.type("sidi");
    await page.waitForURL(/q=sidi/);
    await expectPath(page, "Frappe « sidi »", /\?q=sidi$/);
    await page.locator('main a[href^="/chanson/"]').first().waitFor();
    await tabWalk(page, `Recherche, résultats ${mode} ${width}`, 3);
    await shot("recherche");
    await page.locator('main a[href^="/chanson/"]').first().focus();
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/chanson\//);
    await expectPath(page, "Entrée sur un résultat", /^\/chanson\/[^/]+$/);

    // Chanson : parcours jusqu'au sélecteur d'écriture, puis flèche droite.
    await tabWalk(page, `Chanson ${mode} ${width}`, 7);
    await shot("chanson");
    const radios = page.getByRole("radio");
    await radios.first().focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(600);
    const checked = await radios.nth(1).isChecked();
    console.log(`Flèche droite dans le sélecteur d'écriture → 2e option cochée : ${checked}`);
    if (!checked) problems.push("Chanson : la flèche droite ne change pas d'écriture");
    await shot("ecriture");

    // Lecteur : parcours des contrôles, puis flèches.
    await page.goto(sing!);
    await page.getByText(/^1 \/ \d+$/).first().waitFor();
    await tabWalk(page, `Lecteur ${mode} ${width}`, 9);
    await shot("lecteur");
    await page.getByTestId("lyrics").focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForURL(/\/2$/);
    await expectPath(page, "Flèche droite dans le lecteur", /\/2$/);
    await page.keyboard.press("ArrowLeft");
    await page.waitForURL(/\/1$/);
    await expectPath(page, "Flèche gauche dans le lecteur", /\/1$/);
    await ctx.close();
  }

  // Texte à 200 %.
  for (const locale of ["fr", "ar"] as const) {
    const ctx = await browser.newContext({ baseURL: BASE, storageState: state, viewport: { width: 375, height: 812 }, reducedMotion: "reduce" });
    await ctx.addCookies([
      { name: "ghnaya-apparence", value: "soleil.light", url: BASE },
      { name: "locale", value: locale, url: BASE },
    ]);
    const page = await ctx.newPage();
    await page.goto("/recherche?q=sidi");
    const song = await page.locator('main a[href^="/chanson/"]').first().getAttribute("href");
    for (const [name, path] of [["accueil", "/"], ["chanson", song!]] as const) {
      await page.goto(path);
      await zoom200(page, `${name} ${locale}`);
      // Chanson : la fenêtre montre la rangée d'actions (« Chanter », ajouter, partager), celle qui débordait.
      if (name === "chanson") await page.locator("main a[href$='/lecture']").first().evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: join(OUT, `scene-a11y-zoom200-${name}-${locale}-soleil-light-375.png`) });
    }
    await ctx.close();
  }

  // Accueil visiteur : sans session, clavier en français, puis texte à 200 %.
  for (const locale of ["fr", "ar"] as const) {
    const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 375, height: 812 }, reducedMotion: "reduce" });
    await ctx.addCookies([
      { name: "ghnaya-apparence", value: "soleil.light", url: BASE },
      { name: "locale", value: locale, url: BASE },
    ]);
    const page = await ctx.newPage();
    await page.goto("/");
    if (locale === "fr") {
      await tabWalk(page, "Accueil visiteur", 8);
      await page.goto("/"); // Page neuve : le parcours a pu la faire défiler.
    }
    await zoom200(page, `accueil visiteur ${locale}`);
    await page.screenshot({ path: join(OUT, `scene-a11y-zoom200-accueil-visiteur-${locale}-soleil-light-375.png`) });
    await ctx.close();
  }

  await browser.close();
  if (problems.length > 0) {
    console.log("\nProblèmes :");
    for (const p of problems) console.log(`- ${p}`);
    process.exitCode = 1;
  } else console.log("\nAucun problème.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
