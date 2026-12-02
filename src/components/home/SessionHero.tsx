import { Pencil, Play } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Bidi } from "@/components/ui/Bidi";
import type { Playlist } from "@/types/catalog";
import { SessionWhenLabel } from "./SessionWhenLabel";

// #17151C en dur : texte d'un bouton blanc posé sur le dégradé, identique dans les deux ambiances et les deux modes
// (hors des tokens, comme l'encart de découverte de Moi).
const PRIMARY = "inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-white px-4 font-semibold text-[#17151C]";
// Secondaire : un filet blanc, sans fond (un fond blanc translucide éclaircirait le voile sous le texte).
const SECONDARY =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 font-medium ring-1 ring-white/70 ring-inset hover:ring-2 hover:ring-white";
// « Chanter » désactivé (playlist vide) : texte blanc plein (le voile tient le contraste), filet en tirets, sans fond.
const DISABLED =
  "inline-flex min-h-11 cursor-not-allowed items-center justify-center gap-2 rounded-full border border-dashed border-white/70 px-4 font-medium";

/**
 * Carte de la séance mise en avant (spec § 5.1) : dégradé de l'ambiance, filigrane « غناية », club et date,
 * Chanter (lecteur, position 1) et Voir la playlist, ou Modifier pour qui peut la modifier.
 * Pour une playlist vide, « Chanter » est désactivé et le bouton secondaire devient l'action principale (spec § 5.2).
 * --hero-scrim, en première couche, couvre toute la carte : c'est lui qui tient le contraste du blanc (spec § 12).
 */
export async function SessionHero({ playlist, count, canEdit }: { playlist: Playlist; count: number; canEdit: boolean }) {
  const t = await getTranslations();
  const format = await getFormatter();
  const club = playlist.club?.name ?? "";
  const updated = t("home.updatedAgo", { when: format.relativeTime(new Date(playlist.updatedAt)) });

  return (
    <section
      aria-labelledby="session-title"
      className="relative mt-6 flex min-h-52 flex-col overflow-hidden rounded-xl p-4 text-white md:min-h-64 md:p-6"
      style={{ backgroundImage: "var(--hero-scrim), var(--gradient-hero)" }}
    >
      <span aria-hidden="true" className="pointer-events-none absolute end-3 top-0 font-graphic text-7xl leading-[1.3] opacity-20 md:text-8xl">
        غناية
      </span>
      <p className="relative text-sm font-semibold">
        <Bidi>{club}</Bidi>
        <span aria-hidden="true"> · </span>
        {playlist.sessionAt ? <SessionWhenLabel iso={playlist.sessionAt} fallback={updated} /> : updated}
      </p>
      <div className="mt-auto pt-10">
        {/* Lien étiré : le titre mène à la playlist et son ::after couvre toute la carte (la section est le repère).
            Les boutons, positionnés, restent au-dessus. */}
        <h2 id="session-title" className="text-2xl leading-tight font-bold break-words md:text-3xl">
          <Link href={`/playlists/${playlist.id}`} className="rounded-sm underline-offset-4 after:absolute after:inset-0 after:content-[''] hover:underline">
            <Bidi>{playlist.name}</Bidi>
          </Link>
        </h2>
        <p className="mt-1 text-sm">
          {t("playlists.songCount", { count, n: String(count) })}
          {playlist.createdByName ? (
            <>
              <span aria-hidden="true"> · </span>
              {t("home.preparedBy", { name: playlist.createdByName })}
            </>
          ) : null}
        </p>
        <div className="relative mt-4 flex flex-wrap gap-2 md:max-w-md">
          {count > 0 ? (
            <Link href={`/lecture/${playlist.id}/1`} className={PRIMARY}>
              <Play aria-hidden="true" className="size-4 rtl:-scale-x-100" />
              {t("home.sing")}
            </Link>
          ) : (
            <button type="button" disabled aria-disabled="true" className={DISABLED}>
              <Play aria-hidden="true" className="size-4 rtl:-scale-x-100" />
              {t("home.sing")}
            </button>
          )}
          <Link
            href={`/playlists/${playlist.id}${canEdit ? "?edition=1" : ""}`}
            className={count > 0 ? SECONDARY : PRIMARY}
          >
            {canEdit ? <Pencil aria-hidden="true" className="size-4" /> : null}
            {canEdit ? t("home.edit") : t("home.program")}
          </Link>
        </div>
      </div>
    </section>
  );
}
