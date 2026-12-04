// Filtre et page du journal, gardés dans l'adresse (spec 2026-12-04 § 4.4). Sans accès à la base.
import { ADMIN_TARGETS, type AdminTarget } from "@/types/admin";
import { first, parsePage } from "./userFilters";

export interface AdminJournalFilters {
  targetType: AdminTarget | null;
  page: number;
}

/** Paramètres `cible` (`user`, `song` ou `artist`) et `page` ; une valeur inconnue est ignorée. */
export function parseJournalFilters(raw: Record<string, string | string[] | undefined>): AdminJournalFilters {
  return { targetType: ADMIN_TARGETS.find((target) => target === first(raw.cible)) ?? null, page: parsePage(raw.page) };
}

export function adminJournalHref({ targetType, page }: AdminJournalFilters): string {
  const params = new URLSearchParams();
  if (targetType) params.set("cible", targetType);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `/admin/journal?${params}` : "/admin/journal";
}
