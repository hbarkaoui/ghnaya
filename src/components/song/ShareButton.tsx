"use client";

import { Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/ui/Toast";

/** Partage natif du téléphone ; sinon, copie du lien et toast (spec § 6.2). Le partage annulé n'est pas une erreur. */
export function ShareButton({ title }: { title: string }) {
  const t = useTranslations("song");
  const toast = useToast();

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch {
        // Partage annulé par la personne : rien à signaler.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast(t("linkCopied"));
    } catch {
      // Presse-papiers refusé (page sans HTTPS, autorisation retirée) : le lien reste dans la barre d'adresse.
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      aria-label={t("share")}
      className="inline-flex size-12 shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink transition-colors duration-(--duration-fast) hover:bg-well"
    >
      <Share2 aria-hidden="true" className="size-5" />
    </button>
  );
}
