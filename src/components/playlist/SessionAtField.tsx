"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { setSessionAtAction } from "@/app/actions/playlist";
import { FIELD, FIELD_HINT, LABEL } from "@/components/ui/styles";

/** `2026-12-04T19:30:00Z` → `2026-12-04T20:30` (heure locale), la valeur d'un <input type="datetime-local">. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Date de séance facultative (spec § 5.5) : enregistrée quand le champ change ou est effacé. */
export function SessionAtField({
  playlistId,
  sessionAt,
  onAnnounce,
}: {
  playlistId: string;
  sessionAt: string | null;
  onAnnounce: (text: string) => void;
}) {
  const t = useTranslations("playlistPage.editor");
  const id = useId();
  const [value, setValue] = useState(toLocalInput(sessionAt));
  const [error, setError] = useState(false);
  // Une date est enregistrée tant que le bouton ne l'a pas effacée, même si le champ est à moitié vidé.
  const [saved, setSaved] = useState(sessionAt !== null);

  async function save(next: string, explicitClear = false) {
    // Un champ à moitié vidé (un segment effacé) donne "" : ce n'est pas une demande d'effacement, seul le bouton efface.
    if (!next && !explicitClear) {
      setValue(next);
      return;
    }
    setValue(next);
    // new Date("2026-12-04T20:30") est lu dans le fuseau du téléphone : l'heure saisie est l'heure locale.
    // Saisie incomplète (champ en cours de remplissage) : valeur vide ou date invalide, rien à enregistrer.
    const date = next ? new Date(next) : null;
    if (date && Number.isNaN(date.getTime())) return;
    const result = await setSessionAtAction(playlistId, date ? date.toISOString() : "");
    setError(!result.ok);
    if (result.ok) setSaved(date !== null);
    if (result.ok) onAnnounce(t(next ? "sessionAtSaved" : "sessionAtCleared"));
  }

  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {t("sessionAt")} <span className="font-normal text-ink-2">{t("sessionAtOptional")}</span>
      </label>
      {/* Le champ date a une largeur minimale propre au navigateur : à 375 px, « Effacer la date » passe dessous. */}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <input
          id={id}
          type="datetime-local"
          value={value}
          onChange={(e) => void save(e.target.value)}
          aria-invalid={error || undefined}
          aria-describedby={`${id}-hint`}
          className={`${FIELD} min-w-0 flex-1 basis-60`}
        />
        {value || saved ? (
          <button type="button" onClick={() => void save("", true)} className="min-h-11 shrink-0 rounded-full px-4 text-sm font-medium text-link">
            {t("sessionAtClear")}
          </button>
        ) : null}
      </div>
      <p id={`${id}-hint`} className={error ? "mt-1.5 text-sm text-error" : FIELD_HINT}>
        {error ? t("sessionAtInvalid") : t("sessionAtHint")}
      </p>
    </div>
  );
}
