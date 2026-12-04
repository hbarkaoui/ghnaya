import type { ReactNode } from "react";

/** Bandes de l'affiche (spec § 10) : couleur de la bande (`[data-band]` dans globals.css) et du cercle derrière l'appareil. */
const CIRCLE = {
  red: "bg-(--poster-sun)",
  ink: "bg-(--poster-red)",
  sun: "bg-(--poster-paper)",
} as const;

/**
 * Bande pleine largeur : mot arabe décoratif, titre, texte, et un appareil devant un cercle, coupés par le bas de la
 * bande. Côte à côte à partir de 768 px ; `flip` met l'appareil en premier (miroir automatique en arabe).
 * Le cercle est centré sous l'appareil (left et translate : symétriques, valables dans les deux sens d'écriture) ;
 * plus large que la colonne sur un téléphone, il est coupé par la bande. Sur un téléphone, cercle et hauteur de la
 * colonne sont en px, comme le téléphone (208 px) : le texte agrandi ne change pas la composition. À partir de 768 px, il déborde de la colonne
 * d'au plus la moitié de l'espace entre les colonnes : jamais sous le texte.
 */
export function FeatureSection({ id, tone, word, title, titleClass, body, device, flip = false, children }: {
  id: string; tone: keyof typeof CIRCLE; word: string; title: string; titleClass: string; body: string;
  device: ReactNode; flip?: boolean; children?: ReactNode;
}) {
  return (
    <section aria-labelledby={id} data-band={tone} className="overflow-hidden bg-page text-ink">
      <div className="mx-auto grid max-w-wide grid-cols-1 px-5 md:grid-cols-2 md:gap-12 md:px-8">
        <div className={`pt-8 md:py-20 ${flip ? "md:order-last" : ""}`}>
          <span aria-hidden="true" lang="ar" className="block font-graphic text-[min(4rem,17vw)] leading-[1.4] md:text-[min(7rem,9vw)] md:leading-[1.35]">{word}</span>
          <h2 id={id} className={`text-[min(2.125rem,9.5vw)] font-bold text-balance md:text-[min(3.125rem,4.4vw)] ${titleClass}`}>{title}</h2>
          <p className="mt-3 text-md leading-relaxed text-ink-2 text-pretty md:mt-4 md:text-lg">{body}</p>
          {children}
        </div>
        <div className="relative mt-6 h-[352px] md:mt-0 md:h-[33rem] md:pt-14">
          <div aria-hidden="true" className={`absolute top-[72px] left-1/2 aspect-square w-[336px] -translate-x-1/2 rounded-full md:top-[4.4rem] md:w-[min(37.5rem,calc(100%+3rem))] ${CIRCLE[tone]}`} />
          {device}
        </div>
      </div>
    </section>
  );
}
