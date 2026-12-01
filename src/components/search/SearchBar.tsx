import { Search } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { SearchLink } from "./SearchLink";

/**
 * Barre de l'accueil : un lien stylé en champ vers /recherche, où le champ en direct (LiveSearchField)
 * reçoit le focus. `label` remplace le texte d'invite par défaut (accueil visiteur).
 */
export async function SearchBar({ label }: { label?: string }) {
  const t = await getTranslations("search");

  return (
    <SearchLink
      className="flex h-14 items-center gap-3 rounded-md bg-card px-4 text-ink-3 hover:bg-well"
    >
      <Search aria-hidden="true" className="size-5 shrink-0" />
      <span className="truncate text-lg leading-normal">{label ?? t("placeholder")}</span>
    </SearchLink>
  );
}
