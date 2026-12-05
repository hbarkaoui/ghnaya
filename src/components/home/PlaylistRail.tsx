import { Plus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { Bidi } from "@/components/ui/Bidi";
import { Cover } from "@/components/ui/CoverArt";
import { playlistName } from "@/lib/playlist/name";
import type { Playlist } from "@/types/catalog";
import { SessionWhenLabel } from "./SessionWhenLabel";

/** Tuiles affichées par rail ; « Tout voir » au-delà. */
export const RAIL_MAX = 5;

/** Une tuile du rail : même largeur en défilement, une case de la grille à partir de 768 px. */
export const RAIL_TILE = "w-28 shrink-0 snap-start md:w-auto";

/**
 * Rail de pochettes (spec § 5.1, § 5.4) : défilement horizontal en mobile, grille qui passe à la ligne à partir
 * de 768 px. « Tout voir » au-delà de `max` (`RAIL_MAX`, 5). `leading` : une tuile en tête (`NewTile`, « + Nouvelle séance »).
 * Sous la tuile : le club (ou « Personnelle »), le nombre de chansons, et la date de séance s'il y en a une (§ 5.5).
 */
export async function PlaylistRail({
  id,
  title,
  playlists,
  counts,
  seeAllHref,
  leading,
  max = RAIL_MAX,
  className = "mt-8",
  showClub = true,
}: {
  id: string;
  title: string;
  playlists: Playlist[];
  counts: Map<string, number>;
  seeAllHref?: string;
  leading?: ReactNode;
  max?: number;
  className?: string;
  /** false sur la page d'un club : le nom du club y serait répété sous chaque tuile. */
  showClub?: boolean;
}) {
  const t = await getTranslations();
  return (
    <section aria-labelledby={id} className={className}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {seeAllHref && playlists.length > max ? (
          // Cible de 44 px (marges négatives : la ligne du titre garde sa hauteur).
          <Link
            href={seeAllHref}
            className="-my-2.5 -me-2 inline-flex min-h-11 items-center rounded-full px-2 text-sm font-medium text-link underline-offset-4 hover:underline"
          >
            {t("home.seeAll")}
          </Link>
        ) : null}
      </div>
      <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:px-0 lg:grid-cols-6">
        {leading}
        {playlists.slice(0, max).map((p) => {
          const count = counts.get(p.id) ?? 0;
          const name = playlistName(p, t("favorites.name"));
          return (
            <li key={p.id} className={RAIL_TILE}>
              <Link href={`/playlists/${p.id}`} className="group block rounded-lg">
                <Cover name={name} size="lg" className="aspect-square h-auto! w-full! transition-transform duration-(--duration-fast) group-hover:scale-[1.02] motion-reduce:transition-none" />
                <span className="mt-2 line-clamp-2 block text-sm font-medium">
                  <Bidi>{name}</Bidi>
                </span>
                <span className="block text-xs text-ink-2">
                  {showClub ? (
                    <>
                      {p.club ? <Bidi>{p.club.name}</Bidi> : t("playlists.personal")}{" "}
                      {/* Le séparateur reste collé au nombre : la ligne se coupe avant « · », jamais après. */}
                      <span className="whitespace-nowrap">
                        <span aria-hidden="true">·</span> {t("playlists.songCount", { count, n: String(count) })}
                      </span>
                    </>
                  ) : (
                    t("playlists.songCount", { count, n: String(count) })
                  )}
                </span>
                {p.sessionAt ? (
                  <span className="block text-xs text-ink-2">
                    <SessionWhenLabel iso={p.sessionAt} fallback="" />
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Tuile de tête « + … » : pochette en pointillés, même taille que les autres. */
export function NewTile({ href, label }: { href: string; label: string }) {
  return (
    <li className={RAIL_TILE}>
      <Link href={href} className="group block rounded-lg">
        <span
          aria-hidden="true"
          className="flex aspect-square w-full items-center justify-center rounded-[18px] border-2 border-dashed border-line bg-card text-ink-2 group-hover:bg-well"
        >
          <Plus className="size-8" />
        </span>
        <span className="mt-2 block text-sm font-medium">{label}</span>
      </Link>
    </li>
  );
}
