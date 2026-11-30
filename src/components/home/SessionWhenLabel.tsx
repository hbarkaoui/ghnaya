"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { sessionWhen } from "@/lib/playlist/session";

/** Faux au rendu serveur et à l'hydratation, vrai ensuite. */
const useMounted = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

/**
 * Date de séance relative, dans le fuseau du téléphone (spec § 5.5). Calculée après l'hydratation : le serveur
 * ne connaît ni ce fuseau ni l'heure du téléphone. Avant, et pour une séance passée, `fallback` occupe la place.
 */
export function SessionWhenLabel({ iso, fallback }: { iso: string; fallback: string }) {
  const t = useTranslations("home");
  const format = useFormatter();
  const mounted = useMounted();
  if (!mounted) return <>{fallback}</>;

  // Fuseau explicite : sans lui, next-intl formaterait dans celui du serveur, transmis au fournisseur client.
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const at = new Date(iso);
  const when = sessionWhen(at, new Date());
  const time = format.dateTime(at, { hour: "2-digit", minute: "2-digit", timeZone });

  switch (when.kind) {
    case "live":
      return <>{t("live")}</>;
    case "today":
      // « Ce soir » à partir de 17 h, « Aujourd'hui » avant.
      return <>{t(at.getHours() >= 17 ? "tonight" : "today", { time })}</>;
    case "tomorrow":
      return <>{t("tomorrow", { time })}</>;
    case "weekday":
      return <>{t("weekday", { day: format.dateTime(at, { weekday: "long", timeZone }), time })}</>;
    case "date":
      return <>{format.dateTime(at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone })}</>;
    default:
      return <>{fallback}</>;
  }
}
