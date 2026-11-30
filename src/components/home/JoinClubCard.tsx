import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/ui/EmptyState";

/**
 * À la place de la carte de séance, pour qui n'a pas de club (spec § 5.3) : une invitation à rejoindre le sien
 * (« J'ai un lien d'invitation » → /clubs), et « Créer un club » en secondaire pour un animateur.
 * Sur une carte unie et non sur le dégradé : elle porte un paragraphe (spec § 12).
 */
export async function JoinClubCard({ isAnimator }: { isAnimator: boolean }) {
  const t = await getTranslations("home");
  return (
    <div className="mt-6">
      <EmptyState
        glyph="غناية"
        title={t("noClubTitle")}
        body={isAnimator ? t("noClubBodyAnimator") : t("noClubBody")}
        action={{ label: t("haveInvite"), href: "/clubs" }}
        secondary={
          isAnimator
            ? { label: t("createClub"), href: "/clubs/nouveau", icon: <Plus aria-hidden="true" className="size-4" /> }
            : undefined
        }
      />
    </div>
  );
}
