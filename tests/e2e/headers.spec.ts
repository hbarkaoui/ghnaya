// Plan 5, tâche 4 : en-têtes de sécurité et indexation fermée, sur le build de production.
import { expect, test } from "@playwright/test";

test("l'accueil porte les en-têtes de sécurité et n'est pas indexable", async ({ request }) => {
  const response = await request.get("/");
  expect(response.status()).toBe(200);
  const headers = response.headers();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-robots-tag"]).toBe("noindex, nofollow");
  expect(headers["permissions-policy"]).not.toContain("screen-wake-lock");
  // Ne pas annoncer le framework : cela aide à cibler ses failles connues.
  expect(headers["x-powered-by"]).toBeUndefined();
});

test("robots.txt interdit tout tant que le site n'est pas ouvert", async ({ request }) => {
  const response = await request.get("/robots.txt");
  expect(response.status()).toBe(200);
  expect(await response.text()).toMatch(/Disallow: \/\s*$/m);
});

test("chaque page reçoit un nonce neuf, porté par tous ses scripts", async ({ request }) => {
  const nonces: string[] = [];
  for (const path of ["/", "/", "/nexiste-pas"]) {
    const response = await request.get(path);
    const nonce = /'nonce-([^']+)'/.exec(response.headers()["content-security-policy"])?.[1];
    expect(nonce, path).toBeTruthy();
    const scripts = (await response.text()).match(/<script\b[^>]*>/g) ?? [];
    expect(scripts.length, path).toBeGreaterThan(0);
    for (const script of scripts) expect(script, path).toContain(`nonce="${nonce}"`);
    nonces.push(nonce!);
  }
  expect(new Set(nonces).size).toBe(nonces.length);
});

test("la CSP ne bloque rien sur les pages publiques", async ({ page }) => {
  const violations: string[] = [];
  await page.exposeFunction("cspViolation", (violation: string) => violations.push(violation));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      const report = (window as unknown as { cspViolation: (v: string) => void }).cspViolation;
      report(`${location.pathname} : ${event.effectiveDirective} bloque ${event.blockedURI}`);
    });
  });
  for (const path of ["/", "/recherche", "/connexion", "/a-propos/droits", "/nexiste-pas"]) {
    await page.goto(path, { waitUntil: "networkidle" });
  }
  expect(violations).toEqual([]);

  // Une injection HTML (XSS) ne s'exécute pas, et le détecteur ci-dessus la voit.
  await page.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<img src="data:," onerror="window.xss = true">'));
  await expect.poll(() => violations).toContainEqual(expect.stringContaining("script-src-attr"));
  expect(await page.evaluate(() => "xss" in window)).toBe(false);
});
