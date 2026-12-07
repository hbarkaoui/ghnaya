// Sections par lettre des listes de chansons. L'ordre vient du serveur (`titleOrder`) ; ici on ne fait que couper.
type Titles = { titleAr: string | null; titleLatin: string | null };

/** Lettre d'un titre, sans accent ni hamza ; « # » pour un chiffre. */
export function sectionLetter(title: string): string {
  const first = /[\p{L}\p{N}]/u.exec(title)?.[0];
  if (!first || /\p{N}/u.test(first)) return "#";
  return first.normalize("NFD")[0].replace("ٱ", "ا").toUpperCase();
}

/** Découpe une liste déjà triée : une section par suite de la même lettre, dans le titre de la langue d'interface. */
export function letterSections<T extends Titles>(items: T[], locale: string): { letter: string; items: T[] }[] {
  const sections: { letter: string; items: T[] }[] = [];
  for (const item of items) {
    const title = locale === "ar" ? (item.titleAr ?? item.titleLatin) : (item.titleLatin ?? item.titleAr);
    const letter = sectionLetter(title ?? "");
    const last = sections.at(-1);
    if (last?.letter === letter) last.items.push(item);
    else sections.push({ letter, items: [item] });
  }
  return sections;
}
