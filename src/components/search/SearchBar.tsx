import { Search } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

/**
 * Barre de l'accueil : un lien stylé en champ vers /recherche, où le champ en direct (LiveSearchField)
 * reçoit le focus.
 */
export async function SearchBar() {
  const t = await getTranslations("search");

  return (
    <Link
      href="/recherche"
      data-open-keyboard
      className="flex h-14 items-center gap-3 rounded-md bg-card px-4 text-ink-3 hover:bg-well"
    >
      <Search aria-hidden="true" className="size-5 shrink-0" />
      <span className="truncate text-lg leading-normal">{t("placeholder")}</span>
    </Link>
  );
}
