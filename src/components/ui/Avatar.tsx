import type { CSSProperties } from "react";
import { coverStyle } from "./cover";
import { initials } from "./initials";

const ARABIC = /\p{Script=Arabic}/u;

const SIZES = {
  sm: "size-8 text-xs",
  md: "size-11 text-sm",
  lg: "size-16 text-xl",
} as const;

/**
 * Avatar à initiales (spec § 8) : rond, sur le dégradé de pochette choisi par le nom (comme `Cover`), initiales
 * en blanc, en Readex Pro 600 (pas en Reem Kufi : ce sont des lettres à lire, pas un ornement).
 * Décoratif : le nom est toujours affiché à côté. `marked` entoure l'avatar d'un filet (animateur), toujours
 * doublé d'un libellé de rôle.
 */
export function Avatar({ name, size = "md", marked = false }: { name: string; size?: keyof typeof SIZES; marked?: boolean }) {
  const letters = initials(name);
  const arabic = ARABIC.test(letters);
  // Le voile --hero-scrim, sous les lettres, assombrit le dégradé comme pour les autres textes blancs posés dessus.
  const style: CSSProperties = { backgroundImage: `var(--hero-scrim), var(--cover-${coverStyle(name).gradient})` };
  return (
    <span
      aria-hidden="true"
      style={style}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-sans font-semibold text-white ${SIZES[size]} ${
        marked ? "ring-2 ring-ornament ring-offset-2 ring-offset-card" : ""
      }`}
    >
      <span lang={arabic ? "ar" : undefined} dir={arabic ? "rtl" : "ltr"} className={arabic && size !== "lg" ? "text-base" : undefined}>
        {letters}
      </span>
    </span>
  );
}
