"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { manageVideo } from "@/app/actions/video";
import { TextField } from "@/components/form/TextField";
import { BUTTON_SECONDARY } from "@/components/ui/styles";
import type { VideoFormStatus } from "@/lib/video/types";

/** « Gérer la vidéo », affiché aux seuls modérateurs ; l'action revérifie le droit. */
export function VideoModeration({ songId }: { songId: string }) {
  const t = useTranslations("listen");
  const [state, action, pending] = useActionState(manageVideo.bind(null, songId), {
    status: "idle" as VideoFormStatus,
  });

  return (
    <details className="mt-1">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-ink-2">{t("manage")}</summary>
      <form action={action} className="mt-2 flex flex-col gap-3">
        <TextField label={t("linkLabel")} name="link" type="url" inputMode="url" dir="ltr" />
        <div className="flex flex-wrap gap-2">
          {(["save", "disable", "auto"] as const).map((intent) => (
            <button key={intent} type="submit" name="intent" value={intent} disabled={pending} className={BUTTON_SECONDARY}>
              {t(intent)}
            </button>
          ))}
        </div>
        <p role="status" className="text-sm text-ink-2">
          {state.status === "idle" ? "" : t(state.status)}
        </p>
      </form>
    </details>
  );
}
