import type { Playlist } from "@/types/catalog";

/** Une séance reste « en cours » 3 h après son début (spec § 5.2). */
export const SESSION_LIVE_HOURS = 3;
const LIVE_MS = SESSION_LIVE_HOURS * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const time = (iso: string) => new Date(iso).getTime();

/**
 * Séance mise en avant sur l'accueil (spec § 5.2) : la playlist datée la plus proche dans le futur, ou commencée
 * depuis moins de 3 h ; à défaut, la plus récemment modifiée.
 */
export function featuredSession(playlists: Playlist[], now: Date): Playlist | null {
  const upcoming = playlists
    .filter((p) => p.sessionAt !== null && time(p.sessionAt) >= now.getTime() - LIVE_MS)
    .sort((a, b) => time(a.sessionAt!) - time(b.sessionAt!));
  if (upcoming.length > 0) return upcoming[0];
  const byUpdate = [...playlists].sort((a, b) => time(b.updatedAt) - time(a.updatedAt));
  return byUpdate[0] ?? null;
}

export type SessionWhen =
  | { kind: "live" }
  | { kind: "today" | "tomorrow" | "weekday" | "date"; time: Date }
  | { kind: "past" };

/** Minuit du jour local de `date`. */
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** Quand a lieu la séance, par rapport à maintenant, dans le fuseau local (spec § 5.5). */
export function sessionWhen(sessionAt: Date, now: Date): SessionWhen {
  const delta = sessionAt.getTime() - now.getTime();
  if (delta < -LIVE_MS) return { kind: "past" };
  if (delta <= 0) return { kind: "live" };
  const days = Math.round((startOfDay(sessionAt) - startOfDay(now)) / DAY_MS);
  if (days === 0) return { kind: "today", time: sessionAt };
  if (days === 1) return { kind: "tomorrow", time: sessionAt };
  if (days <= 6) return { kind: "weekday", time: sessionAt };
  return { kind: "date", time: sessionAt };
}

/** Heure d'une séance à la française (spec § 5.1) : « 20 h 30 », « 9 h 05 », avec des espaces insécables. */
export function frenchClock(at: Date, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("fr", { hour: "numeric", minute: "2-digit", hourCycle: "h23", timeZone }).formatToParts(at);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("hour")} h ${part("minute")}`;
}

/** Majuscule à la première lettre (le jour en tête de ligne : « Jeudi · 20 h 30 ») ; sans effet sur l'arabe. */
export const capitalizeFirst = (text: string, locale: string): string =>
  text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
