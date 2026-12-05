import { Ban, ChevronRight, Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { SongRemoval } from "@/components/admin/SongRemoval";
import { SongState } from "@/components/admin/SongTable";
import { ContributionForm } from "@/components/contribute/ContributionForm";
import { SongTitles } from "@/components/moderation/parts";
import { DoneToast } from "@/components/moderation/DoneToast";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { ArtistNames } from "@/components/song/ArtistNames";
import { Bidi } from "@/components/ui/Bidi";
import { requireAdmin } from "@/lib/admin/gate";
import { getAdminSong } from "@/lib/admin/songQueries";
import { formValuesFromSong } from "@/lib/contribution/correction";
import { db } from "@/lib/db/client";
import { pendingRevisionIdOf } from "@/lib/moderation/queries";
import { NOTE_MAX } from "@/lib/moderation/review";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.songs.edit");
  return { title: t("title"), robots: { index: false } };
}

/**
 * Fiche d'une chanson (spec 2026-12-04 § 5.2 et § 5.3) : son identité, le formulaire de modification, puis le retrait
 * ou le rétablissement. Pas de formulaire de modification pour une chanson retirée, ni tant que l'admin a une
 * proposition en attente sur elle. Réservé aux admins.
 */
export default async function AdminSongPage({ params, searchParams }: PageProps<"/admin/chansons/[id]">) {
  const { id } = await params;
  const admin = await requireAdmin(`/admin/chansons/${id}`);
  const song = await getAdminSong(db, id);
  if (!song) notFound();
  const published = song.status === "published";
  const [{ statut }, t, tDialects, locale, pendingId] = await Promise.all([
    searchParams,
    getTranslations("admin"),
    getTranslations("dialects"),
    getLocale(),
    published ? pendingRevisionIdOf(admin.id, song.id) : null,
  ]);
  // Retour d'un enregistrement.
  const done = statut === "saved" || statut === "created" ? t(`songs.done.${statut}`) : null;

  return (
    <>
      <PageHeader variant="sub" split title={t("songs.edit.title")} backHref="/admin/chansons" />
      <PageMain width="split">
        {/* `key` : un second enregistrement sur la même page répète le message. */}
        <DoneToast key={song.updatedAt} message={done} />
        <SongTitles titleAr={song.titleAr} titleLatin={song.titleLatin} as="h2" size="lg" />
        <ArtistNames artists={song.artists} className="mt-1 block text-ink-2" />
        <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-3">
          <Fact label={t("songs.columns.state")}>
            <SongState status={song.status} />
          </Fact>
          <Fact label={t("songs.columns.source")}>{t(`songs.sources.${song.source}`)}</Fact>
          <Fact label={t("songs.columns.dialect")}>{tDialects(song.dialect)}</Fact>
        </dl>
        {published ? (
          <Link
            href={`/chanson/${song.id}`}
            className="-mx-2 mt-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 font-medium text-link hover:bg-well"
          >
            {t("songs.edit.seeSong")}
            <ChevronRight aria-hidden="true" className="size-4 rtl:-scale-x-100" />
          </Link>
        ) : null}

        <div className="mt-6">
          {!published ? (
            <div className="flex items-start gap-3 rounded-lg bg-warning-soft p-4">
              <Ban aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
              <div className="min-w-0">
                <p className="font-medium text-warning">{t("songs.edit.removedTitle")}</p>
                {song.removedReason ? (
                  <p className="mt-1 whitespace-pre-line text-ink wrap-anywhere">
                    {t.rich("journal.reason", { reason: song.removedReason, person: (chunks) => <Bidi>{chunks}</Bidi> })}
                  </p>
                ) : null}
              </div>
            </div>
          ) : pendingId ? (
            <div role="status" className="flex items-start gap-3 rounded-lg bg-warning-soft p-4">
              <Clock aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
              <div>
                <p className="font-medium text-warning">{t("songs.edit.pendingTitle")}</p>
                <p className="mt-1 text-ink">{t("songs.edit.pendingBody")}</p>
                <Link
                  href={`/moderation/${pendingId}`}
                  className="mt-2 inline-flex min-h-11 items-center font-medium text-link underline underline-offset-4"
                >
                  {t("songs.edit.pendingAction")}
                </Link>
              </div>
            </div>
          ) : (
            // `key` : après un enregistrement, le formulaire repart de la chanson telle qu'elle est écrite.
            <ContributionForm
              key={song.updatedAt}
              songId={song.id}
              initial={formValuesFromSong(song, locale)}
              admin={{ readAt: song.updatedAt }}
            />
          )}
        </div>

        {/* Hors du bloc qui change et sans `key` : le message du résultat reste après le retrait ou le rétablissement. */}
        <div className="mt-6 lg:max-w-content">
          <SongRemoval songId={song.id} removed={!published} reasonMax={NOTE_MAX} />
        </div>
      </PageMain>
    </>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
