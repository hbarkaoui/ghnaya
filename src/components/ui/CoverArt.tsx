import type { CSSProperties, ReactNode } from "react";
import { coverStyle } from "./cover";

type Size = "xs" | "sm" | "md" | "lg";

const SIZES: Record<Size, string> = {
  xs: "size-8 rounded-[10px] text-sm",
  sm: "size-10 rounded-[12px] text-lg",
  md: "size-12 rounded-[16px] text-xl",
  lg: "size-24 rounded-[18px] text-3xl",
};

const background = (name: string): CSSProperties => ({ backgroundImage: `var(--cover-${coverStyle(name).gradient})` });

/**
 * Pochette générée (spec § 3.4) : dégradé de l'ambiance choisi par hachage du nom, première lettre en Reem Kufi.
 * Sans `label`, elle est décorative : le nom est toujours affiché à côté.
 */
export function Cover({ name, size = "md", label, className = "" }: { name: string; size?: Size; label?: string; className?: string }) {
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true as const };
  return (
    <span
      {...a11y}
      className={`inline-flex shrink-0 items-end overflow-hidden p-[0.25em] font-graphic leading-[1.2] text-white ring-1 ring-(color:--cover-ring) ring-inset ${SIZES[size]} ${className}`}
      style={background(name)}
    >
      <span dir="auto" aria-hidden="true">
        {coverStyle(name).initial}
      </span>
    </span>
  );
}

/**
 * Fond en dégradé de la pochette, pour les en-têtes de club et de playlist. Le texte posé dessus est blanc, sur un voile
 * sombre (--cover-scrim) qui tient le contraste. Sans `children`, une simple bannière (aperçu du club, invitation).
 */
export function CoverBackdrop({ name, className = "", children }: { name: string; className?: string; children?: ReactNode }) {
  return (
    <div className={`relative overflow-hidden text-white ${className}`} style={background(name)}>
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-4 end-3 font-graphic text-8xl leading-[1.3] opacity-25">
        {coverStyle(name).initial}
      </span>
      <span aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ backgroundImage: "var(--cover-scrim)" }} />
      {children ? <div className="relative flex h-full items-end">{children}</div> : null}
    </div>
  );
}
