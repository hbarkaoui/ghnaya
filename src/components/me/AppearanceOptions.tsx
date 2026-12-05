"use client";

import { useTranslations } from "next-intl";
import { setAppearance } from "@/app/actions/appearance";
import { SPLIT } from "@/components/ui/styles";
import { AMBIANCES, appearanceAttributes, COLOR_MODES, type Appearance } from "@/lib/appearance/appearance";

/** Applique le choix à <html> avant la réponse du serveur : le changement est immédiat (spec § 4.1). */
function applyNow(next: Appearance) {
  const html = document.documentElement;
  const attrs = appearanceAttributes(next);
  html.dataset.ambiance = attrs["data-ambiance"];
  if (attrs["data-theme"]) html.dataset.theme = attrs["data-theme"];
  else delete html.dataset.theme;
}

export function AppearanceOptions({ current }: { current: Appearance }) {
  const t = useTranslations("appearance");
  return (
    <form action={setAppearance} className={`flex flex-col gap-6 ${SPLIT}`}>
      <fieldset>
        <legend className="mb-3 text-xs font-semibold tracking-wide text-ink-2 uppercase">{t("ambiance")}</legend>
        <div className="grid grid-cols-2 gap-3">
          {AMBIANCES.map((ambiance) => (
            <button
              key={ambiance}
              type="submit"
              name="ambiance"
              value={ambiance}
              aria-pressed={current.ambiance === ambiance}
              onClick={() => applyNow({ ...current, ambiance })}
              className="rounded-lg border-2 border-transparent bg-card p-2 text-start aria-pressed:border-accent"
            >
              <span
                aria-hidden="true"
                data-ambiance={ambiance}
                className="relative block h-24 overflow-hidden rounded-md bg-(image:--gradient-hero)"
              >
                <span className="absolute end-2 top-0 font-graphic text-4xl leading-[1.3] text-white opacity-30">غناية</span>
              </span>
              <span className="mt-2 block px-1 text-sm font-semibold">{t(ambiance)}</span>
              <span className="block px-1 text-xs text-ink-2">{t(`${ambiance}Hint`)}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-3 text-xs font-semibold tracking-wide text-ink-2 uppercase">{t("mode")}</legend>
        <div className="flex rounded-full bg-card p-1">
          {COLOR_MODES.map((mode) => (
            <button
              key={mode}
              type="submit"
              name="mode"
              value={mode}
              aria-pressed={current.mode === mode}
              onClick={() => applyNow({ ...current, mode })}
              className="min-h-11 flex-1 rounded-full text-sm font-medium text-ink-2 aria-pressed:bg-inverse aria-pressed:text-ink-inverse"
            >
              {t(mode)}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-ink-2">{t("systemHint")}</p>
      </fieldset>
    </form>
  );
}
