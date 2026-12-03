"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Cover } from "@/components/ui/CoverArt";

/**
 * Barre compacte (spec § 6.2) : apparaît quand la rangée d'actions `#targetId` sort de l'écran par le haut.
 * Masquée, elle est `aria-hidden` et `inert` (ni focus, ni lecteur d'écran) ; elle ne prend jamais le focus.
 */
export function StickySongBar({
  targetId,
  title,
  subtitle,
  coverName,
  readHref,
  prefetchReader,
}: {
  targetId: string;
  title: string;
  subtitle: string;
  coverName: string;
  readHref: string;
  /** Faux pour un visiteur, que le lien mène à la connexion. */
  prefetchReader: boolean;
}) {
  const t = useTranslations("song");
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const target = document.getElementById(targetId);
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => {
      setShown(!entry.isIntersecting && entry.boundingClientRect.top < window.innerHeight / 2);
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [targetId]);

  return (
    <div
      aria-hidden={!shown}
      inert={!shown}
      className={`fixed inset-x-0 top-(--sub-header-top) z-30 border-b border-line-subtle bg-page/95 pt-(--sub-header-inset) backdrop-blur transition-[opacity,translate] duration-(--duration-fast) ${
        shown ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0"
      }`}
    >
      <div className="mx-auto flex max-w-content items-center gap-3 px-4 py-2">
        <Cover name={coverName} size="sm" />
        <div className="min-w-0 flex-1">
          <p dir="auto" className="truncate font-medium text-ink">
            {title}
          </p>
          <p dir="auto" className="truncate text-sm text-ink-2">
            {subtitle}
          </p>
        </div>
        <Link
          href={readHref}
          prefetch={prefetchReader ? undefined : false}
          tabIndex={shown ? 0 : -1}
          className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-accent px-5 font-medium text-accent-ink hover:bg-accent-hover"
        >
          {t("sing")}
        </Link>
      </div>
    </div>
  );
}
