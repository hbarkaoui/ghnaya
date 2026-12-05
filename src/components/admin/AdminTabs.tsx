import { getTranslations } from "next-intl/server";
import { SubTabs } from "@/components/ui/SubTabs";

/** Sous-onglets de l'administration. */
export async function AdminTabs() {
  const t = await getTranslations("admin.tabs");
  return (
    <SubTabs
      label={t("label")}
      items={[
        { href: "/admin/comptes", label: t("users") },
        { href: "/admin/journal", label: t("journal") },
        { href: "/admin/chansons", label: t("songs") },
        { href: "/admin/artistes", label: t("artists") },
      ]}
    />
  );
}
