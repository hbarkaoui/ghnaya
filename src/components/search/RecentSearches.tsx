"use client";

import { History, X } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { readRecent, writeRecent } from "@/lib/search/recent";
import { searchHref } from "@/lib/search/searchParams";

/** Recherches récentes du navigateur (spec § 6.1) : lues après le montage, rien tant qu'il n'y en a pas. */
export function RecentSearches() {
  const t = useTranslations("search");
  const [list, setList] = useState<string[]>([]);

  useEffect(() => {
    // Le stockage n'existe qu'au navigateur : lecture après le montage, pas pendant le rendu serveur.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setList(readRecent());
  }, []);

  if (list.length === 0) return null;

  function remove(query: string) {
    const next = list.filter((item) => item !== query);
    setList(next);
    writeRecent(next);
  }

  return (
    <div className="mt-4">
      <p id="search-recent" className="text-sm text-ink-2">
        {t("recent")}
      </p>
      <ul aria-labelledby="search-recent" className="mt-2 flex flex-col">
        {list.map((query) => (
          <li key={query} className="flex items-center">
            <Link
              href={searchHref({ q: query })}
              className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-md px-1 text-ink hover:bg-well"
            >
              <History aria-hidden="true" className="size-4 shrink-0 text-ink-3" />
              {/* Le sens suit la requête, mais l'icône reste au début de la ligne, comme pour les autres lignes. */}
              <span dir="auto" className="truncate">
                {query}
              </span>
            </Link>
            <button
              type="button"
              onClick={() => remove(query)}
              aria-label={t("removeRecent", { query })}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-3 hover:bg-well hover:text-ink"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
