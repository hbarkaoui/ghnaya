import type { ReactNode } from "react";

/** Texte et appareil côte à côte à partir de 768 px ; `flip` alterne les côtés (miroir automatique en arabe). */
export function FeatureSection({ id, title, body, device, flip = false, children }: {
  id: string; title: string; body: string; device: ReactNode; flip?: boolean; children?: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="mt-16 grid grid-cols-1 items-center gap-8 md:mt-24 md:grid-cols-2 md:gap-12">
      <div className={flip ? "md:order-last" : undefined}>
        <h2 id={id} className="text-2xl font-bold text-balance md:text-3xl">{title}</h2>
        <p className="mt-3 text-md leading-relaxed text-ink-2 text-pretty">{body}</p>
        {children}
      </div>
      <div className="flex justify-center">{device}</div>
    </section>
  );
}
