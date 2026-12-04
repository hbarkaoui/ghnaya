import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { SongTitles } from "@/components/moderation/parts";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { Badge } from "@/components/ui/Badge";
import { Bidi } from "@/components/ui/Bidi";
import { getAdminArtist, probableDuplicates } from "@/lib/admin/artistQueries";
import { requireAdmin } from "@/lib/admin/gate";
import { adminSongsHref, NO_SONG_FILTERS } from "@/lib/admin/songFilters";
import { artistHref } from "@/lib/artist/routes";
import { db } from "@/lib/db/client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("title"), robots: { index: false } };
}

/**
 * Fiche d'un artiste (spec 2026-12-04 § 3 et § 6.4) : ses noms, ses alias, ses chansons, puis les doublons probables
 * s'il y en a. Réservé aux admins.
 */
export default async function AdminArtistPage({ params }: PageProps<"/admin/artistes/[id]">) {
  const { id } = await params;
  await requireAdmin(`/admin/artistes/${id}`);
  const artist = await getAdminArtist(db, id);
  if (!artist) notFound();
  const [t, duplicates] = await Promise.all([getTranslations("admin"), probableDuplicates(db, artist.id)]);

  return (
    <>
      <PageHeader variant="sub" title={t("title")} backHref="/admin/artistes" wide />
      <PageMain width="wide">
        <SongTitles titleAr={artist.nameAr} titleLatin={artist.nameLatin} as="h2" size="lg" />

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
          <Section id="artist-aliases" title={t("artists.page.aliases")}>
            {artist.aliases.length === 0 ? (
              <p className="mt-2 text-ink-2">{t("artists.aliasCount", { count: 0, n: "0" })}</p>
            ) : (
              <ul className="mt-2 divide-y divide-line-subtle">
                {artist.aliases.map((alias) => (
                  <li key={alias.name} className="flex flex-wrap items-center justify-between gap-2 py-2 wrap-anywhere">
                    <Bidi>{alias.name}</Bidi>
                    {alias.fromMerge ? <Badge>{t("artists.page.fromMerge")}</Badge> : null}
                  </li>
                ))}
              </ul>
            )}
          </Section>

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

function More({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="-mx-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 font-medium text-link hover:bg-well">
      {children}
      <ChevronRight aria-hidden="true" className="size-4 rtl:-scale-x-100" />
    </Link>
  );
}
