import { Maximize, MessageSquareText, PencilLine, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { SessionWhenLabel } from "@/components/home/SessionWhenLabel";
import { CopyPlaylistButton } from "@/components/playlist/CopyPlaylistButton";
import { PlaylistEditor, type EditorRow } from "@/components/playlist/PlaylistEditor";
import { ShareButton } from "@/components/song/ShareButton";
import { PlaylistRow } from "@/components/playlist/PlaylistRow";
import { PlaylistSongLabel } from "@/components/playlist/PlaylistSongLabel";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { songDisplayTitle } from "@/components/song/songTitle";
import { Bidi } from "@/components/ui/Bidi";
import { Cover, CoverBackdrop } from "@/components/ui/CoverArt";
import { EmptyState } from "@/components/ui/EmptyState";
import { canCopyPlaylist, canEditPlaylist, canViewPlaylist } from "@/lib/auth/permissions";
import { signInHref } from "@/lib/auth/returnPath";
import { songLabelsOf } from "@/lib/catalog/queries";
import { readerPositionsOf } from "@/lib/catalog/read";
import { playlistName } from "@/lib/playlist/name";
import { getPlaylist } from "@/lib/playlist/queries";
import { getCurrentUser } from "@/lib/session";
import { waitDemoLatency } from "@/mocks/demoPreviewsServer";

/**
 * Une playlist n'est visible que par les membres de son club, ou par son propriétaire (spec §10).
 * Un visiteur passe d'abord par la connexion, qui le ramène ici.
 */
async function findVisiblePlaylist(id: string) {
  const user = await getCurrentUser();
  if (!user) redirect(signInHref(`/playlists/${encodeURIComponent(id)}`));
  const playlist = await getPlaylist(id);
  return playlist && canViewPlaylist(user, playlist) ? { playlist, user } : null;
}

export async function generateMetadata({ params }: PageProps<"/playlists/[id]">): Promise<Metadata> {
  const { id } = await params;
  const found = await findVisiblePlaylist(id);
  const t = await getTranslations();
  const title = found ? playlistName(found.playlist, t("favorites.name")) : t("playlistPage.metaNotFound");
  return { title, robots: { index: false } };
}

const SECONDARY =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-4 font-medium text-ink hover:bg-well";

/**
 * Playlist, personnelle ou de club (IA, « Playlist ») : le nom, le club ou « Personnelle », le nombre de
 * chansons ; « Plein écran » (le lecteur depuis le début) ; la liste numérotée avec les notes, où chaque chanson
 * ouvre sa fiche, d'où le lecteur reprend à cette position. `?edition=1` ouvre le mode édition, pour qui peut modifier la playlist ;
 * un membre qui lit la playlist de son club peut la copier dans ses playlists.
 * Une playlist d'un autre club, ou personnelle d'un autre, est introuvable (not-found.tsx).
 */
export default async function PlaylistPage({ params, searchParams }: PageProps<"/playlists/[id]">) {
  await waitDemoLatency(); // MAQUETTE : délai d'aperçu (/apercu/etats), nul en production.
  const [{ id }, { edition }] = await Promise.all([params, searchParams]);
  const found = await findVisiblePlaylist(id);
  if (!found) notFound();
  const { playlist, user } = found;

  const [t, locale] = await Promise.all([getTranslations(), getLocale()]);
  const name = playlistName(playlist, t("favorites.name"));
  const canEdit = canEditPlaylist(user, playlist);
  const editing = canEdit && edition === "1";
  const viewHref = `/playlists/${playlist.id}`;
  const addSongsHref = `/recherche?playlist=${encodeURIComponent(playlist.id)}`;
  const backHref = playlist.club ? `/clubs/${playlist.club.slug}` : "/playlists";

  const positions = await readerPositionsOf(playlist);
  const items = [...playlist.items].sort((a, b) => a.position - b.position);
  const songLabels = await songLabelsOf(items.map((i) => i.songId));
  const rows = items.map((item) => ({
    ...item,
    song: songLabels.get(item.songId)?.song ?? null,
    number: positions.get(item.songId) ?? null,
  }));

  if (editing) {
    const labels: Record<string, ReactNode> = {};
    const editorRows: EditorRow[] = rows.map(({ songId, position, note, song, number }) => {
      labels[songId] = <PlaylistSongLabel song={song} removed={number === null} />;
      const title = song ? songDisplayTitle(song, locale) : "";
      return { songId, position, note, removed: number === null, title: title || t("playlistPage.removed") };
    });
    return (
      <>
        <PageHeader variant="sub" split title={t("playlistPage.editor.title")} backHref={viewHref} backReplace />
        <PageMain width="split">
          <PlaylistEditor
            playlistId={playlist.id}
            name={name}
            isFavorites={playlist.isFavorites}
            rows={editorRows}
            labels={labels}
            addSongsHref={addSongsHref}
            viewHref={viewHref}
            isClub={playlist.club !== null}
            sessionAt={playlist.sessionAt}
          />
        </PageMain>
      </>
    );
  }

  const count = positions.size;
  // Copier une playlist vide n'apporterait rien.
  const canCopy = canCopyPlaylist(user, playlist) && rows.length > 0;

  return (
    <>
      <PageHeader variant="sub" backHref={backHref} wide />
      <PageMain width="wide">
        {/* Le voile uniforme --hero-scrim tient le contraste du texte blanc sur tous les dégradés ; la hauteur est sur ce bloc, pas sur la pochette. */}
        <CoverBackdrop name={name} className="rounded-xl">
          <div className="flex min-h-40 w-full min-w-0 items-end p-4" style={{ backgroundImage: "var(--hero-scrim)" }}>
            <div className="min-w-0">
              {/* Le sens d'écriture est sur le fragment : le titre reste aligné sur l'interface (à droite en arabe). */}
              <h1 className="font-display text-2xl leading-snug font-bold text-balance break-words">
                <Bidi>{name}</Bidi>
              </h1>
              <p className="mt-1 text-sm font-medium">
                <Bidi>{playlist.club ? playlist.club.name : t("playlists.personal")}</Bidi>
                {/* Date après l'hydratation seulement (fuseau du téléphone), séparateur compris. */}
                {playlist.club && playlist.sessionAt ? (
                  <SessionWhenLabel iso={playlist.sessionAt} fallback="" before={<span aria-hidden="true"> · </span>} />
                ) : null}
                <span aria-hidden="true"> · </span>
                {t("playlists.songCount", { count, n: String(count) })}
              </p>
            </div>
          </div>
        </CoverBackdrop>

        {count > 0 || canEdit || canCopy ? (
          <div className="mt-5 flex flex-col gap-3">
            {count > 0 ? (
              <Link
                href={`/lecture/${playlist.id}/1`}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-accent px-5 font-semibold text-accent-ink transition-colors duration-(--duration-fast) hover:bg-accent-hover md:min-w-64 md:self-start"
              >
                <Maximize aria-hidden="true" className="size-5" />
                {t("home.sing")}
              </Link>
            ) : null}
            {/* Actions secondaires sur une même ligne : le bouton rond « Partager » ne reste pas seul sur la sienne. */}
            <div className="flex flex-wrap items-start gap-3">
              {canEdit ? (
                <Link href={`${viewHref}?edition=1`} replace scroll={false} className={SECONDARY}>
                  <PencilLine aria-hidden="true" className="size-4" />
                  {t("playlistPage.edit")}
                </Link>
              ) : null}
              {canCopy ? <CopyPlaylistButton playlistId={playlist.id} /> : null}
              <ShareButton title={name} />
            </div>
          </div>
        ) : null}

        <section aria-labelledby="playlist-songs" className="mt-6">
          <h2 id="playlist-songs" className="sr-only">
            {t("playlistPage.songsTitle")}
          </h2>
          {rows.length === 0 ? (
            canEdit ? (
              <EmptyState
                title={t("playlistPage.emptyEditableTitle")}
                body={t("playlistPage.emptyEditableBody")}
                action={{ label: t("playlistPage.addSongs"), href: addSongsHref, icon: <Plus aria-hidden="true" className="size-4" /> }}
              />
            ) : (
              <EmptyState title={t("playlistPage.emptyTitle")} body={t("playlistPage.emptyBody")} />
            )
          ) : (
            <ol className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {rows.map(({ songId, note, song, number }) => (
                <PlaylistRow
                  key={songId}
                  number={number}
                  href={number === null ? undefined : `/chanson/${songId}?liste=${playlist.id}`}
                  label={
                    <span className="flex items-center gap-3">
                      {song ? <Cover name={songDisplayTitle(song, locale) || songId} size="sm" className={number === null ? "opacity-50" : ""} /> : null}
                      <span className="block min-w-0">
                        <PlaylistSongLabel song={song} removed={number === null} />
                      </span>
                    </span>
                  }
                  note={
                    note && number !== null ? (
                      <p className="flex items-start gap-1.5 text-sm font-medium text-link">
                        <MessageSquareText aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                        <span>
                          <span className="sr-only">{t("playlistPage.noteLabel")} </span>
                          <Bidi>{note}</Bidi>
                        </span>
                      </p>
                    ) : undefined
                  }
                />
              ))}
            </ol>
          )}
        </section>
      </PageMain>
    </>
  );
}
