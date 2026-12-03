// Outils communs aux scripts de revue de la refonte « Scène » : scripts/screenshots-scene.ts et scripts/a11y-scene.ts.
import { Pool } from "pg";
import type { Browser, BrowserContext } from "@playwright/test";
import { isLocalDatabaseUrl } from "./localDatabase";
import { DEMO_CLUBS, DEMO_MEMBERSHIPS, DEMO_PEOPLE, DEMO_PLAYLISTS } from "../demo/demoData";

export const BASE = process.env.SCENE_BASE_URL ?? "http://localhost:3000";

export type Account = "membre" | "animateur" | "sansClub" | "moderatrice";
export type SessionState = Awaited<ReturnType<BrowserContext["storageState"]>>;

/**
 * Les quatre comptes de revue, lus dans les données de démonstration plutôt qu'écrits en dur :
 * la modératrice (rôle global), le premier animateur, la personne sans club, et le premier membre simple d'un club.
 */
export function demoEmails(): Record<Account, string> {
  const inClub = new Set(DEMO_MEMBERSHIPS.map((m) => m.person));
  const pick = (label: string, ok: (p: (typeof DEMO_PEOPLE)[number]) => boolean) => {
    const person = DEMO_PEOPLE.find(ok);
    if (!person) throw new Error(`Données de démonstration : aucun compte « ${label} » dans scripts/demo/demoData.ts.`);
    return person.email;
  };
  return {
    moderatrice: pick("modératrice", (p) => p.globalRole === "moderator"),
    animateur: pick("animateur", (p) => p.isAnimator === true && inClub.has(p.key)),
    sansClub: pick("sans club", (p) => !inClub.has(p.key)),
    membre: pick("membre", (p) => !p.isAnimator && !p.globalRole && inClub.has(p.key)),
  };
}

/**
 * Connexion par lien magique, comme tests/e2e/support/signIn.ts ; renvoie l'état (cookies) de la session.
 * La limite des liens (table `rate_limits` : 5 par adresse en 15 min, 20 par IP en une heure) donne une erreur
 * explicite au lieu d'une attente sans fin.
 */
export async function signIn(browser: Browser, email: string): Promise<SessionState> {
  const context = await browser.newContext({ baseURL: BASE });
  await context.addCookies([{ name: "locale", value: "fr", url: BASE }]);
  const page = await context.newPage();
  await page.goto("/connexion?retour=%2F");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Recevoir un lien de connexion" }).click();
  const sent = page.getByRole("heading", { name: "Vérifiez vos e-mails" });
  const limited = page.getByText(/Trop de demandes pour cette adresse/);
  await sent.or(limited).first().waitFor();
  if (await limited.isVisible()) {
    await context.close();
    throw new Error(
      `Connexion de ${email} refusée : limite des liens de connexion atteinte (table rate_limits). ` +
        "Attendez une heure, ou videz la table de la base locale : psql \"$DATABASE_URL\" -c \"delete from rate_limits where key like 'magic-link%'\".",
    );
  }
  await page.getByRole("link", { name: "Ouvrir le lien reçu" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  const state = await context.storageState();
  await context.close();
  return state;
}

export async function signInAll(browser: Browser): Promise<Map<Account, SessionState>> {
  const states = new Map<Account, SessionState>();
  for (const [account, email] of Object.entries(demoEmails()) as [Account, string][]) {
    states.set(account, await signIn(browser, email));
  }
  return states;
}

/** Refuse une base ou un serveur hors du poste : les images publiées ne montrent que la démonstration. */
export function assertLocalReview(): void {
  if (!isLocalDatabaseUrl(process.env.DATABASE_URL ?? "")) throw new Error("DATABASE_URL doit viser une base locale.");
  if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) throw new Error("SCENE_BASE_URL doit viser localhost.");
}

/**
 * Date la première playlist de club de la démonstration (« Séance du jeudi », Les Jasmins) à ce soir 20 h 30,
 * heure de Tunis, pour que l'accueil montre « Ce soir · 20 h 30 ». Sans DATABASE_URL, on le signale et l'accueil
 * montre « modifiée … ». Une DATABASE_URL dont l'hôte n'est pas local (localhost, 127.0.0.1, ::1) est refusée.
 */
export async function dateFeaturedSession(): Promise<void> {
  const url = process.env.DATABASE_URL ?? "";
  if (!url) {
    console.warn("DATABASE_URL absente : la séance mise en avant n'est pas datée.");
    return;
  }
  if (!isLocalDatabaseUrl(url)) {
    throw new Error("DATABASE_URL ne vise pas une base locale (localhost, 127.0.0.1 ou ::1) : refus de dater la séance.");
  }
  const playlist = DEMO_PLAYLISTS.find((p) => p.club !== null);
  const club = DEMO_CLUBS.find((c) => c.slug === playlist?.club);
  if (!playlist || !club) throw new Error("Données de démonstration : aucune playlist de club.");
  const pool = new Pool({ connectionString: url });
  try {
    const { rowCount } = await pool.query(
      `update playlists p
          set session_at = (date_trunc('day', now() at time zone 'Africa/Tunis') + interval '20 hours 30 minutes')
                           at time zone 'Africa/Tunis'
         from clubs c
        where p.club_id = c.id and c.slug = $1 and p.name = $2`,
      [club.slug, playlist.name],
    );
    if (!rowCount) throw new Error(`« ${playlist.name} » introuvable dans ${club.name} : lancez d'abord pnpm seed:demo.`);
  } finally {
    await pool.end();
  }
}
