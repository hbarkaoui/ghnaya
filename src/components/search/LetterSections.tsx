import type { ReactNode } from "react";
import { CARD_GRID } from "@/components/ui/styles";
import { letterSections } from "@/lib/catalog/sections";

/** Chansons triées, sous un intertitre par lettre. `render` rend une ligne (`SongResultItem`, avec sa clé). */
export function LetterSections<T extends { titleAr: string | null; titleLatin: string | null }>({
  items,
  locale,
  render,
}: {
  items: T[];
  locale: string;
  render: (item: T) => ReactNode;
}) {
  return letterSections(items, locale).map(({ letter, items }, i) => (
    <div key={`${letter}-${i}`}>
      <h3 className="mt-5 px-1 font-semibold text-ink-2">{letter}</h3>
      <ul className={`mt-2 ${CARD_GRID}`}>{items.map(render)}</ul>
    </div>
  ));
}
