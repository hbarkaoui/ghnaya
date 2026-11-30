"use client";

import { Ellipsis, Flag, PencilLine } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

const ITEM =
  "flex min-h-11 items-center gap-3 rounded-md px-3 text-ink hover:bg-well";

/** Menu ⋯ de l'en-tête (spec § 6.2) : Proposer une correction et Signaler. Se ferme à Échap et au clic à côté. */
export function SongMenu({ songId }: { songId: string }) {
  const t = useTranslations("song");
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = () => ref.current?.removeAttribute("open");
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && ref.current?.open) {
        close();
        ref.current.querySelector("summary")?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(event.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, []);

  return (
    <details ref={ref} className="relative">
      <summary
        aria-label={t("more")}
        className="inline-flex size-11 cursor-pointer list-none items-center justify-center rounded-full bg-black/40 text-white marker:hidden hover:bg-black/55 [&::-webkit-details-marker]:hidden"
      >
        <Ellipsis aria-hidden="true" className="size-6" />
      </summary>
      <div className="absolute end-0 top-full z-10 mt-2 w-64 rounded-lg border border-line-subtle bg-card p-1 shadow-md">
        <Link href={`/contribuer/${songId}`} className={ITEM}>
          <PencilLine aria-hidden="true" className="size-5 shrink-0" />
          {t("suggestCorrection")}
        </Link>
        <Link href={`/signaler/${songId}`} className={ITEM}>
          <Flag aria-hidden="true" className="size-5 shrink-0" />
          {t("report")}
        </Link>
      </div>
    </details>
  );
}
