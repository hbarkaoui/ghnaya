"use client";

import { Heart, ListPlus } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { createContext, useContext, useState, type ReactNode } from "react";
import { setFavoriteAction } from "@/app/actions/addToPlaylist";
import { songDisplayTitle } from "@/components/song/songTitle";
import { ACTION_FAILED, useActionGuard } from "@/components/system/useActionGuard";
import { TILE } from "@/components/ui/styles";
import { useToast } from "@/components/ui/Toast";
import type { AddTarget } from "@/lib/playlist/addToPlaylist";
import { isolate } from "@/lib/text/isolate";
import { AddToPlaylistSheet, useSignInRedirect, type ClubRef, type SheetSong } from "./AddToPlaylistSheet";

type Scope =
  | { signedIn: false; signInHref: string }
  | { signedIn: true; targets: AddTarget[]; clubs: ClubRef[] };

type ContextValue =
  | { signedIn: false; signInHref: string }
  | {
      signedIn: true;
      openFor: (song: SheetSong, trigger: HTMLElement) => void;
      /** La playlist « Favoris » du compte : les cœurs et la feuille lisent la même. */
      favorites: AddTarget | undefined;
      updateTarget: (target: AddTarget) => void;
    };

const AddToPlaylistContext = createContext<ContextValue | null>(null);

/** L'ordre du serveur : les favoris, puis de la plus récemment modifiée à la plus ancienne. */
const bySheetOrder = (a: AddTarget, b: AddTarget) =>
  Number(b.isFavorites) - Number(a.isFavorites) || b.updatedAt.localeCompare(a.updatedAt);

/**
 * Portée de la feuille « Ajouter à une playlist » : une seule feuille pour toute une liste de résultats.
 * Rendue par AddToPlaylistScope (serveur), qui fournit les playlists modifiables de l'utilisateur, ou,
 * pour un visiteur, le lien vers la connexion.
 */
export function AddToPlaylistProvider({ children, ...scope }: Scope & { children: ReactNode }) {
  const serverTargets = scope.signedIn ? scope.targets : null;
  const [targets, setTargets] = useState<AddTarget[]>(serverTargets ?? []);
  // Un nouveau rendu serveur (navigation, rafraîchissement) fait foi : il contient déjà nos ajouts.
  const [lastServerTargets, setLastServerTargets] = useState(serverTargets);
  if (serverTargets !== lastServerTargets) {
    setLastServerTargets(serverTargets);
    setTargets(serverTargets ?? []);
  }

  const [active, setActive] = useState<{ song: SheetSong; trigger: HTMLElement } | null>(null);
  const [open, setOpen] = useState(false);

  const updateTarget = (target: AddTarget) =>
    setTargets((current) => [target, ...current.filter((t) => t.id !== target.id)].sort(bySheetOrder));

  const value: ContextValue = scope.signedIn
    ? {
        signedIn: true,
        openFor: (song, trigger) => {
          setActive({ song, trigger });
          setOpen(true);
        },
        favorites: targets.find((t) => t.isFavorites),
        updateTarget,
      }
    : { signedIn: false, signInHref: scope.signInHref };

  return (
    <AddToPlaylistContext value={value}>
      {children}
      {scope.signedIn && active ? (
        <AddToPlaylistSheet
          open={open}
          onClose={() => setOpen(false)}
          song={active.song}
          returnFocus={active.trigger}
          targets={targets}
          clubs={scope.clubs}
          onTargetChange={updateTarget}
        />
      ) : null}
    </AddToPlaylistContext>
  );
}

// Rond dans une liste de chansons ; case à libellé sur la fiche chanson.
const STYLES = {
  compact:
    "inline-flex size-11 items-center justify-center rounded-full border border-line-subtle bg-card text-ink transition-colors duration-(--duration-fast) hover:bg-well",
  tile: TILE,
};

/**
 * « Ajouter à une playlist » : ouvre la feuille ; pour un visiteur, mène à la connexion, qui ramène
 * ensuite à la page courante (`/connexion?retour=`).
 */
export function AddToPlaylistButton({ song, variant }: { song: SheetSong; variant: keyof typeof STYLES }) {
  const scope = useContext(AddToPlaylistContext);
  if (!scope) throw new Error("AddToPlaylistButton doit être rendu sous AddToPlaylistScope.");
  const t = useTranslations("addToPlaylist");
  const locale = useLocale();

  // Le nom accessible précise la chanson et la cible (et contient le libellé visible de la case).
  const ariaLabel = t("buttonNamed", { title: isolate(songDisplayTitle(song, locale)) });
  const content = (
    <>
      <ListPlus aria-hidden="true" className="size-5 rtl:-scale-x-100" />
      {variant === "tile" ? t("short") : null}
    </>
  );

  if (!scope.signedIn) {
    return (
      <Link href={scope.signInHref} aria-label={ariaLabel} className={STYLES[variant]}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-haspopup="dialog"
      onClick={(event) => scope.openFor(song, event.currentTarget)}
      className={STYLES[variant]}
    >
      {content}
    </button>
  );
}

const HEART_STYLES = { compact: STYLES.compact, tile: TILE };

/**
 * Le cœur : met la chanson dans les favoris ou l'en retire, d'un toucher. Son nom accessible dit le geste (et, dans
 * une liste, la chanson). Un visiteur est mené à la connexion, comme pour « Ajouter à une playlist ».
 */
export function FavoriteButton({ song, variant }: { song: SheetSong; variant: keyof typeof HEART_STYLES }) {
  const scope = useContext(AddToPlaylistContext);
  if (!scope) throw new Error("FavoriteButton doit être rendu sous AddToPlaylistScope.");
  const t = useTranslations("favorites");
  const locale = useLocale();
  const toast = useToast();
  const { guard } = useActionGuard();
  const redirectToSignIn = useSignInRedirect();
  // L'état demandé, le temps de la réponse : le cœur suit le toucher.
  const [pending, setPending] = useState<boolean | null>(null);

  const on = pending ?? (scope.signedIn && (scope.favorites?.songIds.includes(song.id) ?? false));
  const label =
    variant === "compact"
      ? t(on ? "removeNamed" : "addNamed", { title: isolate(songDisplayTitle(song, locale)) })
      : t(on ? "remove" : "add");
  const heart = (
    <>
      <Heart aria-hidden="true" className={`size-5 ${on ? "fill-current text-link" : ""}`} />
      {variant === "tile" ? t("short") : null}
    </>
  );

  if (!scope.signedIn) {
    return (
      <Link href={scope.signInHref} aria-label={label} className={HEART_STYLES[variant]}>
        {heart}
      </Link>
    );
  }
  const { updateTarget } = scope;

  async function toggle() {
    if (pending !== null) return;
    const next = !on;
    setPending(next);
    try {
      const result = await guard(setFavoriteAction(song.id, next));
      if (result === ACTION_FAILED) return;
      if (result.status === "signedOut") return redirectToSignIn();
      if (result.status !== "ok") return toast(t("toast.failed"), "error");
      updateTarget(result.target);
      toast(t(next ? "toast.added" : "toast.removed"), "success");
    } finally {
      setPending(null);
    }
  }

  return (
    <button
      type="button"
      aria-label={label}
      // aria-disabled plutôt que disabled : le bouton touché garde le focus pendant l'envoi.
      aria-disabled={pending !== null}
      onClick={toggle}
      className={HEART_STYLES[variant]}
    >
      {heart}
    </button>
  );
}

/** Les actions d'une chanson dans une liste (recherche, page d'un artiste) : « Ajouter à une playlist » puis le cœur, côte à côte. */
export function SongListActions({ song }: { song: SheetSong }) {
  return (
    <div className="flex gap-2">
      <AddToPlaylistButton variant="compact" song={song} />
      <FavoriteButton variant="compact" song={song} />
    </div>
  );
}
