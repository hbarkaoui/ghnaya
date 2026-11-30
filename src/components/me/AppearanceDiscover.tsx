"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { useLocalStorage } from "@/lib/useLocalStorage";

const KEY = "ghnaya.appearance.discoverDismissed";

/** Faux au rendu serveur et à l'hydratation, vrai ensuite. */
const useMounted = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

/** Une seule fois : l'ambiance Sidi Bou Saïd existe (spec § 4.4). Rien n'est rendu côté serveur, ni après fermeture. */
export function AppearanceDiscover() {
  const t = useTranslations("me");
  const [dismissed, setDismissed] = useLocalStorage(KEY);
  // `null` au rendu serveur et à l'hydratation (contrat de useLocalStorage), puis la valeur lue : on attend
  // le montage pour ne pas confondre « pas encore lu » et « jamais fermé ».
  const mounted = useMounted();
  if (!mounted || dismissed === "1") return null;
  return (
    <aside data-ambiance="sidi_bou_said" className="relative overflow-hidden rounded-lg bg-(image:--gradient-hero) p-4 text-white">
      <p className="font-semibold">{t("appearanceDiscoverTitle")}</p>
      <p className="mt-1 text-sm">{t("appearanceDiscoverBody")}</p>
      <div className="mt-3 flex gap-2">
        {/* #0A1024 en dur : texte d'un bouton blanc posé sur un dégradé, hors des tokens (seule exception). */}
        <Link href="/moi/apparence" className="inline-flex min-h-11 items-center rounded-full bg-white px-4 font-semibold text-[#0A1024]">
          {t("appearanceDiscoverAction")}
        </Link>
        <button type="button" onClick={() => setDismissed("1")} className="min-h-11 rounded-full px-4 font-medium">
          {t("appearanceDiscoverDismiss")}
        </button>
      </div>
    </aside>
  );
}
