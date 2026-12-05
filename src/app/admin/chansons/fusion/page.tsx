import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SongMergeChoice } from "@/components/admin/SongMergeChoice";
import { LyricsBlock } from "@/components/moderation/DiffView";
import { SongTitles } from "@/components/moderation/parts";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { EmptyState } from "@/components/ui/EmptyState";
import { duplicatesHref, mergeHref } from "@/lib/admin/duplicateHrefs";
import { songsToCompare } from "@/lib/admin/duplicates";
import { requireAdmin } from "@/lib/admin/gate";
import { first, parsePage } from "@/lib/admin/userFilters";
import { db } from "@/lib/db/client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("title"), robots: { index: false } };
}

/**
 * Comparer et fusionner (spec 2026-12-05 § 1.2) : les versions d'un groupe de doublons côte à côte (empilées sur
 * téléphone), et « Garder celle-ci » sous chacune. Réservé aux admins.
 */
export default async function SongMergePage({ searchParams }: PageProps<"/admin/chansons/fusion">) {
  const query = await searchParams;
  const ids = (first(query.ids) ?? "").split(",").filter(Boolean);
  const page = query.page === undefined ? null : parsePage(query.page);
  await requireAdmin(mergeHref(ids, page));
  const [t, tDialects, compared] = await Promise.all([
    getTranslations("admin"),
    getTranslations("dialects"),
    songsToCompare(db, ids),
  ]);
  const back = page === null && compared ? `/admin/artistes/${compared.artist.id}` : duplicatesHref(page ?? 1);

  return (
    <>
      <PageHeader variant="sub" title={t("title")} backHref={back} wide />
      <PageMain width="wide">
        <h2 className="text-lg font-medium">{t("songs.merge.title")}</h2>
        {!compared ? (
          <div className="mt-4">
            <EmptyState
              title={t("songs.merge.gone.title")}
              body={t("songs.merge.gone.body")}
              action={{ label: t("songs.merge.gone.action"), href: duplicatesHref(1) }}
            />
          </div>
        ) : (
          <>
            <Link
              href={`/admin/artistes/${compared.artist.id}`}
              className="flex min-h-11 flex-col items-start justify-center text-link underline-offset-4 wrap-anywhere hover:underline"
            >
              <SongTitles titleAr={compared.artist.nameAr} titleLatin={compared.artist.nameLatin} />
            </Link>
            <p className="mt-1 text-ink-2">{t("songs.merge.hint")}</p>
            <div className={`mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 ${compared.songs.length > 2 ? "xl:grid-cols-3" : ""}`}>
              {compared.songs.map((song, index) => {
                const version = String(index + 1);
                return (
                  <section
                    key={song.id}
                    aria-labelledby={`version-${version}`}
                    className="flex min-w-0 flex-col gap-3 rounded-lg border border-line-subtle p-3 wrap-anywhere"
                  >
                    <h3 id={`version-${version}`} className="font-medium">
                      {t("songs.merge.version", { n: version })}
                    </h3>
                    <SongTitles titleAr={song.titleAr} titleLatin={song.titleLatin} />
                    <ul className="text-sm text-ink-2">
                      <li>{tDialects(song.dialect)}</li>
                      <li>{t(`songs.sources.${song.source}`)}</li>
                      <li>{t("songs.merge.lines", { count: song.lineCount, n: String(song.lineCount) })}</li>
                      <li>{t("songs.merge.playlists", { count: song.playlistCount, n: String(song.playlistCount) })}</li>
                    </ul>
                    <Link
                      href={`/admin/chansons/${song.id}`}
                      aria-label={t("songs.merge.openNamed", { n: version })}
                      className="inline-flex min-h-11 items-center self-start text-link underline underline-offset-4"
                    >
                      {t("songs.merge.open")}
                    </Link>
                    <LyricsBlock text={song.lyrics} />
                    <div className="mt-auto">
                      <SongMergeChoice
                        keepId={song.id}
                        otherIds={compared.songs.filter((other) => other.id !== song.id).map((other) => other.id)}
                        page={page}
                        version={version}
                      />
                    </div>
                  </section>
                );
              })}
            </div>
          </>
        )}
      </PageMain>
    </>
  );
}
