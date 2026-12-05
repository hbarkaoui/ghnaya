import { ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ArtistAliases } from "@/components/admin/ArtistAliases";
import { ArtistMerge } from "@/components/admin/ArtistMerge";
import { ArtistRename } from "@/components/admin/ArtistRename";
import { TextField } from "@/components/form/TextField";
import { DoneToast } from "@/components/moderation/DoneToast";
import { SongTitles } from "@/components/moderation/parts";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { BUTTON_PRIMARY } from "@/components/ui/styles";
import { parseArtistFilters } from "@/lib/admin/artistFilters";
import { type AdminArtistRow, getAdminArtist, listAdminArtists } from "@/lib/admin/artistQueries";
import { probableDuplicates } from "@/lib/admin/duplicates";
import { requireAdmin } from "@/lib/admin/gate";
import { adminSongsHref, NO_SONG_FILTERS } from "@/lib/admin/songFilters";
import { first } from "@/lib/admin/userFilters";
import { artistHref } from "@/lib/artist/routes";
import { db } from "@/lib/db/client";
import { isolate } from "@/lib/text/isolate";

/** Artistes proposés à l'absorption : au-delà, la recherche est à préciser. */
const CANDIDATES_MAX = 10;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("title"), robots: { index: false } };
}

/**
 * Fiche d'un artiste (spec 2026-12-04 § 3 et § 6) : ses noms, le renommage, les alias, ses chansons, les doublons
 * probables s'il y en a, puis la fusion (recherche `?doublon=`, confirmation `?absorber=`). Réservé aux admins.
 */
export default async function AdminArtistPage({ params, searchParams }: PageProps<"/admin/artistes/[id]">) {
  const { id } = await params;
  await requireAdmin(`/admin/artistes/${id}`);
  const artist = await getAdminArtist(db, id);
  if (!artist) notFound();
  const query = await searchParams;
  const search = parseArtistFilters({ q: query.doublon }).q;
  const absorber = first(query.absorber);
  const [t, duplicates, found, other] = await Promise.all([
    getTranslations("admin"),
    probableDuplicates(db, artist.id),
    search ? listAdminArtists(db, { q: search, page: 1 }) : null,
    absorber ? getAdminArtist(db, absorber) : null,
  ]);
  const candidates = found?.items.filter((candidate) => candidate.id !== artist.id) ?? null;
  // Un `absorber` inconnu ou égal à l'artiste est ignoré.
  const merged = other && other.id !== artist.id ? other : null;

  return (
    <>
      <PageHeader variant="sub" title={t("title")} backHref="/admin/artistes" wide />
      <PageMain width="wide">
        <DoneToast message={first(query.statut) === "merged" ? t("artists.done.merged") : null} />
        <SongTitles titleAr={artist.nameAr} titleLatin={artist.nameLatin} as="h2" size="lg" />

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
          {/* `key` : la fiche d'un autre artiste repart sans le résultat de celle-ci. */}
          <ArtistRename key={`noms-${artist.id}`} artistId={artist.id} nameAr={artist.nameAr} nameLatin={artist.nameLatin} />
          <ArtistAliases key={`alias-${artist.id}`} artistId={artist.id} aliases={artist.aliases} />

          <Section id="artist-songs" title={t("artists.page.songs")}>
            <p className="mt-2 text-ink-2">{t("artists.songCount", { count: artist.songCount, n: String(artist.songCount) })}</p>
            <div className="flex flex-col items-start">
              <More href={adminSongsHref({ ...NO_SONG_FILTERS, artistId: artist.id })}>{t("artists.page.seeSongs")}</More>
              {artist.hasPublishedSong ? <More href={artistHref(artist.id)}>{t("artists.page.publicPage")}</More> : null}
            </div>
          </Section>
        </div>

        {duplicates.length > 0 ? (
          <section aria-labelledby="artist-duplicates" className="mt-8">
            <h3 id="artist-duplicates" className="text-lg font-medium">
              {t("artists.page.duplicates")}
            </h3>
            <p className="mt-1 text-ink-2">{t("artists.page.duplicatesHint")}</p>
            <ul className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 md:items-start">
              {duplicates.map((group) => (
                <li key={group[0].id} className="rounded-lg bg-card px-4 py-3">
                  <p className="text-sm text-ink-2">{t(`songs.sources.${group[0].source}`)}</p>
                  <ul className="divide-y divide-line-subtle">
                    {group.map((song) => (
                      <li key={song.id}>
                        <Link
                          href={`/admin/chansons/${song.id}`}
                          className="flex min-h-11 flex-col items-start justify-center py-2 text-link underline-offset-4 wrap-anywhere hover:underline"
                        >
                          <SongTitles titleAr={song.titleAr} titleLatin={song.titleLatin} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <ArtistMerge
          key={artist.id}
          keepId={artist.id}
          confirmation={
            merged
              ? {
                  mergedId: merged.id,
                  mergedNames: <SongTitles titleAr={merged.nameAr} titleLatin={merged.nameLatin} />,
                  keptNames: <SongTitles titleAr={artist.nameAr} titleLatin={artist.nameLatin} />,
                  songCount: merged.songCount,
                }
              : null
          }
        >
          <form
            // Champ non contrôlé : il repart de l'adresse quand elle change.
            key={search}
            action={`/admin/artistes/${artist.id}#artist-merge`}
            role="search"
            aria-labelledby="artist-merge-title"
            className="mt-3 grid gap-3 md:grid-cols-[1fr_auto] md:items-end"
          >
            <TextField label={t("artists.merge.field")} type="search" name="doublon" dir="auto" defaultValue={search} />
            <button type="submit" className={`${BUTTON_PRIMARY} min-h-12`}>
              <Search aria-hidden="true" className="size-4" />
              {t("artists.merge.search")}
            </button>
          </form>
          {candidates ? <Candidates artists={candidates} /> : null}
        </ArtistMerge>
      </PageMain>
    </>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-lg bg-card px-4 py-3">
      <h3 id={id} className="text-lg font-medium">
        {title}
      </h3>
      {children}
    </section>
  );
}

async function Candidates({ artists }: { artists: AdminArtistRow[] }) {
  const t = await getTranslations("admin.artists");
  if (artists.length === 0) return <p className="mt-3 text-ink-2">{t("merge.none")}</p>;
  return (
    <>
      <ul className="mt-3 divide-y divide-line-subtle">
        {artists.slice(0, CANDIDATES_MAX).map((candidate) => (
          <li key={candidate.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0 wrap-anywhere">
              <SongTitles titleAr={candidate.nameAr} titleLatin={candidate.nameLatin} />
              <p className="text-sm text-ink-2">{t("songCount", { count: candidate.songCount, n: String(candidate.songCount) })}</p>
            </div>
            <More
              href={`?absorber=${candidate.id}`}
              label={t("merge.chooseNamed", { artist: isolate(candidate.nameLatin ?? candidate.nameAr ?? "") })}
            >
              {t("merge.choose")}
            </More>
          </li>
        ))}
      </ul>
      {artists.length > CANDIDATES_MAX ? <p className="mt-2 text-sm text-ink-2">{t("merge.more")}</p> : null}
    </>
  );
}

function More({ href, label, children }: { href: string; label?: string; children: ReactNode }) {
  return (
    <Link href={href} aria-label={label} className="-mx-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 font-medium text-link hover:bg-well">
      {children}
      <ChevronRight aria-hidden="true" className="size-4 rtl:-scale-x-100" />
    </Link>
  );
}
