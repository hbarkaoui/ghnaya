"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useSyncExternalStore, type ReactNode } from "react";
import { capitalizeFirst, frenchClock, sessionWhen } from "@/lib/playlist/session";

/** Faux au rendu serveur et à l'hydratation, vrai ensuite. */
const useMounted = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

/**
 * Date de séance relative, dans le fuseau du téléphone (spec § 5.5) : « Ce soir · 20 h 30 », « Demain · 20 h 30 »,
 * « Jeudi · 20 h 30 », puis « 12 déc. · 20 h 30 ». Calculée après l'hydratation seulement : le serveur ne connaît
 * ni ce fuseau ni l'heure du téléphone. Avant, `fallback` occupe la place (sans date : un texte neutre, ou rien).
 * Pour une séance passée, `fallback`, ou à défaut la date courte. `before` (un séparateur) n'est rendu qu'avec un texte.
 */
export function SessionWhenLabel({ iso, fallback, before }: { iso: string; fallback: string; before?: ReactNode }) {
  const t = useTranslations("home");
  const format = useFormatter();
  const locale = useLocale();
  const mounted = useMounted();
  const text = mounted ? label() : fallback;
  return text ? (
    <>
      {before}
      {text}
    </>
  ) : null;

  function label(): string {
    // Fuseau explicite : sans lui, next-intl formaterait dans celui du serveur, transmis au fournisseur client.
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const at = new Date(iso);
    const when = sessionWhen(at, new Date());
    const time = locale === "fr" ? frenchClock(at, timeZone) : format.dateTime(at, { hour: "2-digit", minute: "2-digit", timeZone });
    const shortDate = format.dateTime(at, { day: "numeric", month: "short", timeZone });

    switch (when.kind) {
      case "live":
        return t("live");
      case "today":
        // « Ce soir » à partir de 17 h, « Aujourd'hui » avant.
        return t(at.getHours() >= 17 ? "tonight" : "today", { time });
      case "tomorrow":
        return t("tomorrow", { time });
      case "weekday":
        return t("weekday", { day: capitalizeFirst(format.dateTime(at, { weekday: "long", timeZone }), locale), time });
      case "date":
        return t("weekday", { day: shortDate, time });
      default:
        return fallback || shortDate;
    }
  }
}
