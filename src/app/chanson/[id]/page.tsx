import { Flag, PencilLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { artistsLine } from "@/components/song/artistName";
import { SONG_ACTIONS_ID, SongHero } from "@/components/song/SongHero";
import { SongListen } from "@/components/song/SongListen";
import { SongLyrics } from "@/components/song/SongLyrics";
import { StickySongBar } from "@/components/song/StickySongBar";
import { songDisplayTitle } from "@/components/song/songTitle";
import { VideoModeration } from "@/components/song/VideoModeration";
import { SPLIT } from "@/components/ui/styles";
import { canModerate, canSearchVideo } from "@/lib/auth/permissions";
import { signInHref } from "@/lib/auth/returnPath";
import { mergedTargetOf } from "@/lib/catalog/queries";
import { getSong } from "@/lib/catalog/read";
import { getCurrentUser } from "@/lib/session";
import { videoEnabled } from "@/lib/video/config";
import { videoQuery, youTubeMusicUrl } from "@/lib/video/link";
import { readVideo } from "@/lib/video/store";
import { videoKey } from "@/lib/video/types";

// Plan 5, tâche 3 : l'action de translittération appelée depuis cette page peut durer 30 s (génération) ou
// 35 s (attente d'une génération en cours). Valable pour toutes les actions serveur de la page.
export const maxDuration = 60;

export async function generateMetadata({ params }: PageProps<"/chanson/[id]">): Promise<Metadata> {
  const { id } = await params;
  const song = await getSong(id);
  const [locale, t] = await Promise.all([getLocale(), getTranslations("song")]);
  if (!song) return { title: t("notFoundMeta") };
  return { title: songDisplayTitle(song, locale), description: artistsLine(song.artists, locale) };
}

const SECONDARY_ACTION =
  "inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-ink-2 transition-colors duration-(--duration-fast) hover:bg-well hover:text-ink";

/**
 * Fiche chanson (IA, « Chanson ») : en-tête en pochette (titres, artistes, dialecte), Chanter / + / Partager et barre
 * compacte au défilement ; paroles avec la bascule de mode ; source ; puis Proposer une correction et Signaler.
 * « Chanter » (plein écran) est réservé aux comptes : un visiteur est mené à la création de compte.
 * Une chanson inconnue ou retirée renvoie la 404 du segment (not-found.tsx).
 */
export default async function SongPage({ params }: PageProps<"/chanson/[id]">) {
  const { id } = await params;
  const song = await getSong(id);
  if (!song) {
    // Retirée par une fusion de doublons. Pas permanente : la rétablir défait le renvoi.
    const target = await mergedTargetOf(id);
    if (target) redirect(`/chanson/${target}`);
    notFound();
  }

  const [locale, t, user, video] = await Promise.all([getLocale(), getTranslations(), getCurrentUser(), readVideo(song.id)]);
  const listenEnabled = videoEnabled();
  const readerPath = `/chanson/${song.id}/lecture`;
  const readHref = user ? readerPath : signInHref(readerPath, "start", { isNew: true });
  const { lyrics, lyricsTranslit, translitStatus } = song;

  return (
    <>
      <PageHeader variant="sub" split backHref="/recherche" backToHistory />
      <PageMain width="split">
        <div className={SPLIT}>
          {/* L'en-tête et « Chanter » restent à l'écran pendant qu'on lit les paroles. */}
          <div className="lg:sticky lg:top-6">
            <SongHero song={song} locale={locale} readHref={readHref} prefetchReader={user !== null} />
            <StickySongBar
              targetId={SONG_ACTIONS_ID}
              title={songDisplayTitle(song, locale)}
              subtitle={artistsLine(song.artists, locale)}
              coverName={songDisplayTitle(song, locale)}
              readHref={readHref}
              prefetchReader={user !== null}
            />
          </div>
          <div className="min-w-0">
            {/* Hors de la colonne collante : avec la vidéo, elle dépasserait la hauteur d'un écran de portable. */}
            <SongListen
              key={videoKey(video)}
              songId={song.id}
              title={songDisplayTitle(song, locale)}
              musicUrl={youTubeMusicUrl(videoQuery(song))}
              video={video}
              enabled={listenEnabled}
              canSearch={canSearchVideo(user)}
            />
            <section aria-labelledby="lyrics-title" className="mt-8">
              <h2 id="lyrics-title" className="mb-3 text-lg font-medium">
                {t("lyrics.title")}
              </h2>
              <SongLyrics song={{ id: song.id, lyrics, lyricsTranslit, translitStatus }} />
              <p className="mt-8 text-sm text-ink-2">
                {t("song.sourceLabel")} <span dir="auto">{t(`song.sources.${song.source}`)}</span>
              </p>
            </section>

            <div className="mt-4 border-t border-line-subtle pt-3">
              {/* Le retrait négatif aligne le texte des actions sur la colonne, leur fond au survol déborde. */}
              <div className="-mx-3 flex flex-wrap gap-x-2">
                <Link href={`/contribuer/${song.id}`} className={SECONDARY_ACTION}>
                  <PencilLine aria-hidden="true" className="size-5" />
                  {t("song.suggestCorrection")}
                </Link>
                <Link href={`/signaler/${song.id}`} className={SECONDARY_ACTION}>
                  <Flag aria-hidden="true" className="size-5" />
                  {t("song.report")}
                </Link>
              </div>
              {listenEnabled && canModerate(user) ? <VideoModeration songId={song.id} /> : null}
            </div>
          </div>
        </div>
      </PageMain>
    </>
  );
}
