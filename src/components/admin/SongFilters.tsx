import { Search } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Select } from "@/components/form/Select";
import { TextField } from "@/components/form/TextField";
import { BUTTON_PRIMARY } from "@/components/ui/styles";
import { type AdminSongFilters, adminSongsHref } from "@/lib/admin/songFilters";
import { DIALECTS, SONG_SOURCES } from "@/types/catalog";

/** Recherche et filtres de la liste, envoyés dans l'adresse (formulaire GET) : un nouvel envoi revient à la page 1. */
export async function SongFilters({ filters }: { filters: AdminSongFilters }) {
  const [t, tDialects] = await Promise.all([getTranslations("admin.songs"), getTranslations("dialects")]);

  return (
    <form
      // Champs non contrôlés : ils repartent de l'adresse quand elle change (« Effacer les filtres »).
      key={adminSongsHref(filters)}
      action="/admin/chansons"
      role="search"
      aria-label={t("filters.label")}
      className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto] md:items-end lg:grid-cols-[2fr_1fr_1fr_1fr_auto]"
    >
      <TextField
        className="md:col-span-4 lg:col-span-1"
        label={t("filters.search")}
        type="search"
        name="q"
        dir="auto"
        defaultValue={filters.q}
      />
      <Select
        label={t("filters.state")}
        name="etat"
        defaultValue={filters.state === "published" ? "publiee" : filters.state === "removed" ? "retiree" : ""}
        placeholder={t("filters.allStates")}
        options={[
          { value: "publiee", label: t("states.published") },
          { value: "retiree", label: t("states.removed") },
        ]}
      />
      <Select
        label={t("filters.dialect")}
        name="dialecte"
        defaultValue={filters.dialect ?? ""}
        placeholder={t("filters.allDialects")}
        options={DIALECTS.map((dialect) => ({ value: dialect, label: tDialects(dialect) }))}
      />
      <Select
        label={t("filters.source")}
        name="source"
        defaultValue={filters.source ?? ""}
        placeholder={t("filters.allSources")}
        options={SONG_SOURCES.map((source) => ({ value: source, label: t(`sources.${source}`) }))}
      />
      {/* L'artiste se choisit dans le tableau : un nouvel envoi du formulaire le garde. */}
      {filters.artistId ? <input type="hidden" name="artiste" value={filters.artistId} /> : null}
      <button type="submit" className={`${BUTTON_PRIMARY} min-h-12`}>
        <Search aria-hidden="true" className="size-4" />
        {t("filters.submit")}
      </button>
    </form>
  );
}
