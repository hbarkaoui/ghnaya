// Filtres de la liste des comptes, gardés dans l'adresse (spec 2026-12-04 § 4.1). Sans accès à la base.
import { GLOBAL_ROLES } from "@/lib/auth/types";

const ROLES = [...GLOBAL_ROLES, "animator"] as const;

export interface AdminUserFilters {
  q: string;
  role: (typeof ROLES)[number] | null;
  state: "active" | "suspended" | null;
  page: number;
}

export const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/** Numéro de page lu dans l'adresse : un entier d'au moins 1, sinon la première page. */
export function parsePage(value: string | string[] | undefined): number {
  const page = Number(first(value));
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

/** Paramètres `q`, `role`, `etat` (`actif` ou `suspendu`) et `page` ; une valeur inconnue est ignorée. */
export function parseUserFilters(raw: Record<string, string | string[] | undefined>): AdminUserFilters {
  const state = first(raw.etat);
  return {
    // PostgreSQL refuse l'octet nul.
    q: (first(raw.q) ?? "").replaceAll("\u0000", "").trim(),
    role: ROLES.find((role) => role === first(raw.role)) ?? null,
    state: state === "actif" ? "active" : state === "suspendu" ? "suspended" : null,
    page: parsePage(raw.page),
  };
}

export function adminUsersHref({ q, role, state, page }: AdminUserFilters): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (role) params.set("role", role);
  if (state) params.set("etat", state === "active" ? "actif" : "suspendu");
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `/admin/comptes?${params}` : "/admin/comptes";
}
