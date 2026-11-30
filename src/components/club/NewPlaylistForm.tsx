"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { createContext, useActionState, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { createClubPlaylistAction, type FormState, type NameError } from "@/app/actions/clubs";
import { useActionGuard } from "@/components/system/useActionGuard";
import { CLUB_NAME_MAX } from "@/lib/clubs/name";
import { StatusNotice } from "@/components/ui/StatusNotice";
import { BUTTON_PRIMARY, BUTTON_SECONDARY, FIELD, FIELD_ERROR, LABEL } from "@/components/ui/styles";
import { nameErrorMessage } from "./nameError";

const ANCHOR = "nouvelle-playlist";
const FORM_ID = "nouvelle-playlist-formulaire";

const subscribeHash = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

type Panel = { open: boolean; setOpen: (open: boolean) => void };
const NewPlaylistContext = createContext<Panel>({ open: false, setOpen: () => {} });

/**
 * « Nouvelle playlist » d'un club, pour son animateur : la tuile « + Nouvelle » du rail des séances
 * (`NewPlaylistTile`) ouvre un petit formulaire (le nom, `NewPlaylistForm`), affiché au-dessus du rail.
 * Le fournisseur relie les deux, rendus à deux endroits de la page. La playlist créée apparaît en tête du rail.
 * Ancre `#nouvelle-playlist` : la tuile « + Nouvelle séance » de l'accueil y mène, et le formulaire s'ouvre.
 */
export function NewPlaylistProvider({ children }: { children: ReactNode }) {
  // Arrivée depuis l'accueil (« + Nouvelle séance », adresse en #nouvelle-playlist) : le formulaire est ouvert,
  // jusqu'à ce que l'animateur l'ouvre ou le ferme lui-même. Faux au rendu serveur et à l'hydratation.
  const fromHash = useSyncExternalStore(subscribeHash, () => window.location.hash === `#${ANCHOR}`, () => false);
  const [choice, setOpen] = useState<boolean | null>(null);
  const open = choice ?? fromHash;
  return <NewPlaylistContext.Provider value={{ open, setOpen }}>{children}</NewPlaylistContext.Provider>;
}

/** Tuile de tête du rail : pochette en pointillés, comme `NewTile`, mais c'est un bouton qui ouvre le formulaire. */
export function NewPlaylistTile({ className }: { className: string }) {
  const t = useTranslations("clubs");
  const { open, setOpen } = useContext(NewPlaylistContext);
  return (
    <li id={ANCHOR} className={`scroll-mt-20 ${className}`}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls={open ? FORM_ID : undefined}
        className="group block w-full rounded-lg text-start"
      >
        <span
          aria-hidden="true"
          className="flex aspect-square w-full items-center justify-center rounded-[18px] border-2 border-dashed border-line bg-card text-ink-2 group-hover:bg-well"
        >
          <Plus className="size-8" />
        </span>
        <span className="mt-2 block text-sm font-medium">{t("playlists.new")}</span>
      </button>
    </li>
  );
}

export function NewPlaylistForm({ slug }: { slug: string }) {
  const t = useTranslations("clubs");
  const { open, setOpen } = useContext(NewPlaylistContext);
  const { guardState } = useActionGuard();
  const [state, action, pending] = useActionState(
    guardState(async (prev: FormState, formData: FormData) => {
      const result = await createClubPlaylistAction(slug, prev, formData);
      if (result?.done) setOpen(false);
      return result;
    }),
    null,
  );
  const error = state?.error as NameError | undefined;

  if (!open) {
    return state?.done ? <StatusNotice>{t("playlists.created", { name: state.done })}</StatusNotice> : null;
  }

  return (
    <form id={FORM_ID} action={action} className="flex scroll-mt-20 flex-col gap-3 rounded-lg bg-card p-4">
      <label htmlFor="playlist-name" className={LABEL}>
        {t("playlists.nameLabel")}
      </label>
      <input
        id="playlist-name"
        name="name"
        type="text"
        dir="auto"
        required
        autoFocus
        maxLength={CLUB_NAME_MAX}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "playlist-name-error" : undefined}
        className={FIELD}
      />
      {error ? (
        <p id="playlist-name-error" className={FIELD_ERROR}>
          {nameErrorMessage(t, error)}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={BUTTON_PRIMARY}>
          {t("playlists.create")}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={BUTTON_SECONDARY}>
          {t("playlists.cancel")}
        </button>
      </div>
    </form>
  );
}
