import { useId } from "react";
import { BRAND_GRADIENT, linesFor, MUTED_OPACITY } from "./logo-geometry";

type MarkProps = {
  size?: number;
  /** gradient : lignes en dégradé (en-têtes) ; tile : tuile en dégradé, lignes blanches (illustrations) ; mono : currentColor. */
  variant?: "gradient" | "tile" | "mono";
  title?: string;
  className?: string;
};

/**
 * Signe « La ligne qu'on chante » (spec § 3.6). En dessous de 28 px, la version à trois lignes.
 * Identifiants de dégradé uniques par instance (useId) : un logo masqué (display: none) qui porterait le même id
 * ferait résoudre url(#…) vers un dégradé non peint, et le signe visible disparaîtrait.
 */
export function LogoMark({ size = 32, variant = "gradient", title, className }: MarkProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const markId = `ghnaya-mark-${uid}`;
  const tileId = `ghnaya-tile-${uid}`;
  const lines = linesFor(size);
  const fill = variant === "mono" ? "currentColor" : variant === "tile" ? "#FFFFFF" : `url(#${markId})`;
  return (
    <svg
      viewBox={variant === "tile" ? "0 0 100 100" : "12 12 76 76"}
      width={size}
      height={size}
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <defs>
        {/* Dégradé continu d'une ligne à l'autre (unités de la grille), sans l'extrémité nuit, invisible sur fond sombre. */}
        <linearGradient id={markId} gradientUnits="userSpaceOnUse" x1="18" y1="0" x2="82" y2="0">
          {BRAND_GRADIENT.slice(0, 3).map((s, i) => (
            <stop key={s.color} offset={i / 2} stopColor={s.color} />
          ))}
        </linearGradient>
        <radialGradient id={tileId} cx="1" cy="0" r="1.35">
          {BRAND_GRADIENT.map((s) => (
            <stop key={s.color} offset={s.offset} stopColor={s.color} />
          ))}
        </radialGradient>
      </defs>
      {variant === "tile" ? <rect width="100" height="100" rx="22" fill={`url(#${tileId})`} /> : null}
      {lines.map((l) => (
        <rect key={l.y} x={50 - l.w / 2} y={l.y} width={l.w} height={l.h} rx={l.h / 2} fill={fill} opacity={l.sung ? 1 : MUTED_OPACITY} />
      ))}
    </svg>
  );
}

/**
 * Nom du logo, dans la langue de l'interface (spec § 3.6) : « ghnaya » en français, « غناية » en arabe. Les deux
 * noms sont dans le DOM ; le sens de <html> choisit lequel s'affiche, ce qui marche aussi dans la page d'erreur
 * globale (composant client, sans next-intl). Décoratif : le lien parent porte le nom.
 */
export function LogoName() {
  return (
    <>
      <span lang="fr" dir="ltr" className="text-xl font-bold tracking-tight rtl:hidden">
        ghnaya
      </span>
      <span lang="ar" dir="rtl" className="font-graphic text-2xl leading-[1.3] ltr:hidden">
        غناية
      </span>
    </>
  );
}

/** Logo complet : le signe, puis le nom. Décoratif : le lien parent porte le nom. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span aria-hidden="true" className="inline-flex items-center gap-2 text-ink">
      <LogoMark size={size} />
      <LogoName />
    </span>
  );
}
