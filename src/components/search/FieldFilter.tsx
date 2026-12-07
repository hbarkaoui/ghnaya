import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SEARCH_FIELDS, type SearchField } from "@/lib/search/types";

/** Où chercher (?champ=) : partout, le titre, l'artiste ou les paroles. Des liens : marche sans JavaScript. */
export async function FieldFilter({ current, hrefFor }: { current?: SearchField; hrefFor: (field?: SearchField) => string }) {
  const t = await getTranslations("search.field");
  return (
    <nav aria-label={t("label")} className="mt-3">
      <ul className="flex flex-wrap gap-2">
        {[undefined, ...SEARCH_FIELDS].map((field) => (
          <li key={field ?? "tout"}>
            <Link
              href={hrefFor(field)}
              replace
              scroll={false}
              aria-current={field === current ? "true" : undefined}
              className="inline-flex min-h-11 items-center rounded-full border border-line px-3 text-sm font-medium text-ink hover:bg-well aria-[current]:border-transparent aria-[current]:bg-inverse aria-[current]:text-ink-inverse"
            >
              {t(field ?? "tout")}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
