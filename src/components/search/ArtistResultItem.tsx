import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { artistDisplayName } from "@/components/song/artistName";
import { Cover } from "@/components/ui/CoverArt";
import type { ArtistHit } from "@/lib/search/types";

/** Un artiste trouvé : son nom (et l'autre écriture), son nombre de chansons. Toute la carte mène à sa page. */
export async function ArtistResultItem({ artist }: { artist: ArtistHit }) {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("artist")]);
  const { name, arabic } = artistDisplayName(artist, locale);
  const other = arabic ? artist.nameLatin : artist.nameAr;

  return (
    <li className="relative flex items-center gap-3 rounded-lg bg-card p-4 transition-colors duration-(--duration-fast) hover:bg-well">
      <Cover name={name} size="md" />
      <div className="min-w-0 flex-1">
        <Link href={`/artiste/${artist.id}`} className="block after:absolute after:inset-0 after:rounded-lg">
          <span className="block text-md font-medium">
            <span lang={arabic ? "ar" : undefined} dir={arabic ? "rtl" : "ltr"}>
              {name}
            </span>
          </span>
          {other && other !== name ? (
            <span className="block text-ink-2">
              <span lang={arabic ? undefined : "ar"} dir={arabic ? "ltr" : "rtl"}>
                {other}
              </span>
            </span>
          ) : null}
        </Link>
        <p className="mt-0.5 text-sm text-ink-2">{t("songCount", { count: artist.songCount, n: String(artist.songCount) })}</p>
      </div>
    </li>
  );
}
