// Filtres de la liste des chansons, gardés dans l'adresse (spec 2026-12-04 § 5.1). Sans accès à la base.
import { isUuid } from "@/lib/db/uuid";
import { DIALECTS, type Dialect, SONG_SOURCES, type SongSource } from "@/types/catalog";
import { first, parsePage } from "./userFilters";

export interface AdminSongFilters {
  q: string;
  state: "published" | "removed" | null;
  dialect: Dialect | null;
  source: SongSource | null;
  artistId: string | null; // UUID, sinon ignoré
  page: number;
}

export const NO_SONG_FILTERS: AdminSongFilters = {
  q: "",
  state: null,
  dialect: null,
  source: null,
  artistId: null,
  page: 1,
};

/** Paramètres `q`, `etat` (`publiee` ou `retiree`), `dialecte`, `source`, `artiste` et `page` ; une valeur inconnue est ignorée. */
export function parseSongFilters(raw: Record<string, string | string[] | undefined>): AdminSongFilters {
  const state = first(raw.etat);
  const artistId = first(raw.artiste) ?? "";
  return {
    // PostgreSQL refuse l'octet nul.
    q: (first(raw.q) ?? "").replaceAll("\u0000", "").trim(),
    state: state === "publiee" ? "published" : state === "retiree" ? "removed" : null,
    dialect: DIALECTS.find((dialect) => dialect === first(raw.dialecte)) ?? null,
    source: SONG_SOURCES.find((source) => source === first(raw.source)) ?? null,
    artistId: isUuid(artistId) ? artistId : null,
    page: parsePage(raw.page),
  };
}

export function adminSongsHref({ q, state, dialect, source, artistId, page }: AdminSongFilters): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (state) params.set("etat", state === "published" ? "publiee" : "retiree");
  if (dialect) params.set("dialecte", dialect);
  if (source) params.set("source", source);
  if (artistId) params.set("artiste", artistId);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `/admin/chansons?${params}` : "/admin/chansons";
}
