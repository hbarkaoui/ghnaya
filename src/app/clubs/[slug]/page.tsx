import { UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { NewPlaylistForm, NewPlaylistProvider, NewPlaylistTile } from "@/components/club/NewPlaylistForm";
import { PlaylistRail, RAIL_TILE } from "@/components/home/PlaylistRail";
import { PlaylistCard } from "@/components/playlist/PlaylistCard";
import { Avatar } from "@/components/ui/Avatar";
import { Bidi } from "@/components/ui/Bidi";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusNotice } from "@/components/ui/StatusNotice";
import { CARD_GRID_2 } from "@/components/ui/styles";
import { readerPositionsOf } from "@/lib/catalog/read";
import { clubHref } from "@/lib/clubs/href";
import { membersOf } from "@/lib/clubs/queries";
import { clubPlaylistsOf } from "@/lib/playlist/queries";
import { waitDemoLatency } from "@/mocks/demoPreviewsServer";
import { loadClub } from "./loadClub";

/** Au-delà de 10 playlists, les plus anciennes sont regroupées dans une section repliée (IA, croissance). */
const VISIBLE = 10;
/** Avatars montrés en tête de page, avant le compteur « +n » (spec § 8). */
const FACES = 3;

export async function generateMetadata({ params }: PageProps<"/clubs/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { club } = await loadClub(slug);
  return { title: club.name, robots: { index: false } };
}

/**
 * Sous-onglet Playlists (spec § 8) : les avatars des membres (3 et un compteur, vers l'onglet Membres), les séances
 * en rail, de la plus récemment modifiée à la plus ancienne, avec la tuile « + Nouvelle playlist » pour l'animateur,
 * puis, pour lui, « Inviter des membres » (le lien d'invitation est sur l'onglet Membres).
 */
export default async function ClubPlaylistsPage({ params, searchParams }: PageProps<"/clubs/[slug]">) {
  await waitDemoLatency(); // MAQUETTE : délai d'aperçu (/apercu/etats), nul en production.
  const { slug } = await params;
  const { statut } = await searchParams;
  const { club, role } = await loadClub(slug);
  const [t, tHome, locale] = await Promise.all([getTranslations("clubs"), getTranslations("home"), getLocale()]);
  const [playlists, members] = await Promise.all([clubPlaylistsOf([club.slug]), membersOf(club.id, locale)]);
  // Chansons lisibles seulement : une chanson retirée n'est pas comptée (comme sur la page de la playlist).
  const visible = playlists.slice(0, VISIBLE);
  const sizes = await Promise.all(visible.map(async (p) => (await readerPositionsOf(p)).size));
  const counts = new Map(visible.map((p, i) => [p.id, sizes[i]]));
  const bdi = (chunks: React.ReactNode) => <Bidi>{chunks}</Bidi>;
  const animator = role === "animator";
  const extra = members.length - FACES;

  const content = (
    <div className="flex flex-col gap-4">
      {statut === "rejoint" ? <StatusNotice>{t.rich("status.joined", { name: club.name, club: bdi })}</StatusNotice> : null}
      {statut === "cree" ? <StatusNotice>{t.rich("status.created", { name: club.name, club: bdi })}</StatusNotice> : null}

      <Link
        href={clubHref(club.slug, "membres")}
        aria-label={t("members.seeAll", { count: members.length, n: String(members.length) })}
        className="inline-flex min-h-11 items-center self-start rounded-full pe-1"
      >
        <span aria-hidden="true" className="flex -space-x-2">
          {members.slice(0, FACES).map((member) => (
            <span key={member.id} className="rounded-full ring-2 ring-page">
              <Avatar name={member.name} />
            </span>
          ))}
          {extra > 0 ? (
            <span className="inline-flex size-11 items-center justify-center rounded-full bg-card text-sm font-semibold text-ink-2 ring-2 ring-page">
              +{extra}
            </span>
          ) : null}
        </span>
      </Link>

      {animator ? <NewPlaylistForm slug={club.slug} /> : null}

      {playlists.length > 0 || animator ? (
        <PlaylistRail
          id="club-sessions"
          title={tHome("sessions")}
          playlists={visible}
          counts={counts}
          max={VISIBLE}
          className="mt-2"
          showClub={false}
          leading={animator ? <NewPlaylistTile className={RAIL_TILE} /> : undefined}
        />
      ) : null}

      {playlists.length === 0 ? (
        <EmptyState
          title={t("playlists.emptyTitle")}
          body={animator ? t("playlists.emptyBodyAnimator") : t("playlists.emptyBodyMember")}
        />
      ) : null}

      {playlists.length > VISIBLE ? (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium text-link">
            {t("playlists.older", { n: String(playlists.length - VISIBLE) })}
          </summary>
          <ul className={`mt-3 ${CARD_GRID_2}`}>
            {playlists.slice(VISIBLE).map((playlist) => (
              <PlaylistCard key={playlist.id} playlist={playlist} />
            ))}
          </ul>
        </details>
      ) : null}

      {animator ? (
        <Link
          href={clubHref(club.slug, "membres")}
          className="mt-2 inline-flex min-h-11 items-center gap-2 self-start rounded-full bg-card px-5 font-semibold text-ink transition-colors duration-(--duration-fast) hover:bg-well"
        >
          <UserPlus aria-hidden="true" className="size-4" />
          {t("members.inviteTitle")}
        </Link>
      ) : null}
    </div>
  );

  return animator ? <NewPlaylistProvider>{content}</NewPlaylistProvider> : content;
}
